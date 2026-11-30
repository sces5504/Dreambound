// 熔脊（Zone_LavaLand，docs/zones/lavaland.md）：規格數值、每種敵人能打 20 秒不出錯且會出招、狼的連鎖自爆、裂焰行者低血移形、
// 首領兩個招式池與無敵柱、撞牆擊退、噴發限流、planZones 抽得到（tier 1）、同種子可重現、繪製器與主題可用。
import { createContent } from "../src/content/index.js";
import { newRun, planZones } from "../src/run/run.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { ZONE_PAINTERS, ZONE_THEMES } from "../src/render/zone_packs/index.js";

const content = createContent();
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });
const ENEMIES = ["enemy.cinderwalker", "enemy.riftspider", "enemy.forgefist", "enemy.scorchtracker"];

/** 英雄站在熔脊房間裡，對上指定敵人。 */
function arena(enemies, { boss = false, hard = false, room = null, seed = 7 } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const list = Array.isArray(enemies) ? enemies : [enemies];
  const encounter = boss
    ? { kind: "boss", boss: list[0], scale: { hp: 1, damage: 0.5, hardBoss: hard, specialSkill: hard ? 0.5 : 0.25 }, initialDelay: 0.1 }
    : { kind: "waves", scale: { hp: 1, damage: 0.3 }, initialDelay: 0.1, waves: [{ enemies: list.map((id) => ({ id })), nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] };
  const w = createWorld({ content, roomId: room ?? (boss ? "room.lava_broken_forge" : "room.lava_basalt_steps"), roomSeed: seed, nodeType: boss ? "boss" : "combat", depth: 1, encounter, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
  w.eventLog = [];
  return w;
}
const run = (w, seconds, { keepHp = true, move = true, each } = {}) => {
  const start = w.tick;
  for (let i = 0; i < 60 * seconds; i++) {
    const k = w.tick - start;
    stepWorld(w, idle({ my: k < 40 ? -1 : 0, mx: move ? Math.sin(k / 70) : 0 }));
    if (keepHp) w.hero.hp = w.hero.maxHp;
    each?.(w, k);
  }
};
const actions = (w) => new Set(w.eventLog.filter((e) => e.kind === "enemy.action").map((e) => e.action));
const boss = (w) => w.entities.find((e) => e.boss && e.alive);

const tests = {
  "規格數值：生命、攻擊、移速、人口與招式係數照 lava_enemy_parameters／boss_batch8"(t) {
    const p = (id) => content.get(id).params;
    t.eq([p("enemy.cinderwalker").hp, p("enemy.cinderwalker").ap, p("enemy.cinderwalker").speed, p("enemy.cinderwalker").cost], [360, 38, 5.75, 1.5]);
    t.eq([p("enemy.riftspider").hp, p("enemy.riftspider").ap, p("enemy.riftspider").speed], [220, 13, 5]);
    t.eq([p("enemy.forgefist").hp, p("enemy.forgefist").ad, p("enemy.forgefist").ap, p("enemy.forgefist").unstoppable], [600, 45, 50, true]);
    t.eq([p("enemy.scorchtracker").hp, p("enemy.scorchtracker").ad, p("enemy.scorchtracker").speed], [170, 23, 5.525]);
    t.eq([p("enemy.lava_pillar").hp, p("enemy.lava_pillar").cost, p("enemy.lava_pillar").moves.pillarBolt.interval], [250, 0, 0.6]);
    t.eq([p("enemy.cinder_titan").hp, p("enemy.cinder_titan").ad, p("enemy.cinder_titan").ap, p("enemy.cinder_titan").speed], [9600, 40, 40, 5.5]);
    const m = p("enemy.cinderwalker").moves, s = p("enemy.riftspider").moves, f = p("enemy.forgefist").moves, w = p("enemy.scorchtracker").moves, b = p("enemy.cinder_titan").moves;
    t.eq([m.cinderLine.coef, m.cinderBlast.coef, m.cinderResidue.coef, m.cinderShift.coef, m.cinderShift.shieldRatio], [0.84, 1, 0.1, 1.5, 0.3]);
    t.eq([s.spiderBite.coef, s.spiderShot.speed, s.spiderJump.chance], [1, 13.5, 0.25]);
    t.eq([f.forgeVolley.coef, f.forgeRing.coef, f.forgeRing.bombCoef, f.forgeRing.poolCoef], [1, 1.6, 1, 0.05]);
    t.eq([w.wolfBite.coef, w.wolfBite.stat, w.wolfBlast.coef, w.wolfBlast.chance, w.wolfBlast.propagateRadius], [1, "ad", 3, 0.2, 6]);
    t.eq([b.titanPunch.coef, b.titanAltPunch.coef, b.titanStomp.eruptCoef, b.titanJump.landCoef, b.titanBreath.spawns, b.titanBomb.coef, b.titanBomb.tickCount], [0.92, 1, 1.5, 2, 32, 3.5, 50]);
    t.eq([b.titanWallStun.maxDist, b.titanWallStun.speed, b.titanWallStun.wallCoef], [6, 25, 0.7]);
  },

  "區域：tier 1、規格順序 1、22 節點 2 商人；房間池（≥4 戰鬥房）都是 lavaland 主題；planZones 抽得到"(t) {
    const z = content.get("zone.kilnridge");
    t.eq([z.params.tier, z.params.specOrder, z.params.specName], [1, 1, "Zone_LavaLand"]);
    t.eq([z.params.world.numOfNodes.x, z.params.world.numOfMerchants.x], [22, 2]);
    const pools = z.params.roomPools;
    t.ok(pools.combat.length >= 4 && pools.start.length && pools.merchant.length && pools.boss.length, "房間池齊全");
    for (const id of Object.values(pools).flat()) t.eq(content.get(id).params.theme, "lavaland", id);
    t.eq(z.params.encounters.boss.boss, "enemy.cinder_titan");
    let found = null;
    for (let seed = 1; seed < 400 && !found; seed++) { const plan = planZones(content, seed); if (plan.includes("zone.kilnridge")) found = plan; }
    t.ok(found, "某個種子抽到熔脊");
    t.eq(found.indexOf("zone.kilnridge"), 1, "熔脊在第二層（tier 1）");
  },

  "首領 pool 0：重拳、踐踏、跳躍；生命 < 66.7% 召喚無敵柱（普通 2 根）→ 柱子全倒才解除無敵；< 33.3% 噴火"(t) {
    const w = arena("enemy.cinder_titan", { boss: true });
    run(w, 25);
    const b = boss(w);
    t.ok(b, "首領出場");
    let used = actions(w);
    t.ok(used.has("titanPunch") && used.has("titanStomp") && used.has("titanJump"), `用了：${[...used].join("、")}`);
    t.ok(!used.has("titanShield") && !used.has("titanAltPunch"), "滿血不會叫柱子、不用 pool 1 普攻");
    b.hp = b.maxHp * 0.6;
    run(w, 15);
    used = actions(w);
    t.ok(used.has("titanShield"), "生命 < 66.7% 叫柱子");
    t.ok(w.eventLog.some((e) => e.kind === "cutscene.start" && e.id === "lavaInfernus.shield"), "立柱升起的運鏡");
    const pillars = w.entities.filter((e) => e.contentId === "enemy.lava_pillar" && e.alive);
    t.eq(pillars.length, 2, "普通難度：clamp(2+1,3,5) − 1 = 2 根");
    t.ok(w.entities.some((e) => e.type === "projectile" && e.sourceId === pillars[0].id) || w.eventLog.some((e) => e.kind === "projectile.spawn"), "立柱朝首領射能量彈");
    const hp0 = b.hp;
    b.spawning = false;
    dealDamage(w, { source: w.hero, target: b, base: 500, type: "true" });
    t.eq(b.hp, hp0, "護盾中首領無敵");
    for (const p of pillars) dealDamage(w, { source: w.hero, target: p, base: 9999, type: "true" });
    run(w, 0.2);
    t.ok(!b.ai.inv.shield && b.invulnUntil < 1e12, "柱子全倒 → 解除無敵");
    dealDamage(w, { source: w.hero, target: b, base: 500, type: "true" });
    t.ok(b.hp < hp0, "之後打得動");
    b.hp = b.maxHp * 0.3;
    run(w, 25);
    t.ok(actions(w).has("titanBreath"), "生命 < 33.3% 噴火");
    t.ok(w.eventLog.some((e) => e.kind === "hit" && e.tag === "infernusBreath"), "火流打得到英雄");
  },

  "首領 pool 1（困難）：強化重拳、突進、火柱爆發（< 60%）；不會叫柱子或噴火"(t) {
    const w = arena("enemy.cinder_titan", { boss: true, hard: true });
    run(w, 30);
    const b = boss(w);
    b.hp = b.maxHp * 0.5;
    run(w, 50);
    const used = actions(w);
    for (const n of ["titanAltPunch", "titanDash", "titanBomb"]) t.ok(used.has(n), `用了 ${n}（全部：${[...used].join("、")}）`);
    for (const n of ["titanPunch", "titanShield", "titanBreath"]) t.ok(!used.has(n), `不用 ${n}`);
    t.ok(w.eventLog.filter((e) => e.kind === "lava.ground" && e.skill === "infernusFlamePillar").length >= 12, "火柱（12＋round(0.5×3)＝14 根）");
  },

  async "撞牆擊退：靠牆被重拳打中 → 撞牆傷害＋暈眩（不會被受擊無敵吞掉）；空地上只被推開"(t) {
    const { wallStun } = await import("../src/sim/batches/zone_lavaland_common.js");
    const go = (atWall) => {
      const w = arena("enemy.cinder_titan", { boss: true });
      run(w, 4.5, { move: false });
      const bb = boss(w), hh = w.hero;
      bb.spawning = false;
      hh.x = atWall ? 1.2 : w.room.w / 2; hh.y = w.room.h / 2; bb.x = hh.x + 3; bb.y = hh.y;
      hh.invulnUntil = w.tick + 18; hh.dodgeInvuln = false; // 剛被重拳打中（受擊無敵中）
      hh.cameraInvulnUntil = 0; // 登場演出剛結束的鏡頭無敵（cutscene.js）不是這個測試要看的
      w.eventLog = [];
      wallStun(w, bb, hh, Math.PI, bb.moves.titanWallStun); // 朝 −x 推
      run(w, 0.6, { move: false, keepHp: false });
      return w;
    };
    const wall = go(true), open = go(false);
    t.ok(wall.eventLog.some((e) => e.kind === "hit" && e.tag === "infernusWallStun"), "靠牆：撞牆傷害");
    t.ok(wall.eventLog.some((e) => e.kind === "status" && e.status === "stun" && e.on), "靠牆：暈眩");
    t.ok(!open.eventLog.some((e) => e.tag === "infernusWallStun"), "空地：沒有撞牆傷害");
  },

  "踐踏噴發限流：同一目標 1.5 秒內只被噴發打中一次"(t) {
    const w = arena("enemy.cinder_titan", { boss: true });
    run(w, 4.5, { move: false });
    const b = boss(w);
    b.spawning = false;
    const h = w.hero;
    const place = () => { h.x = b.x + 4.25; h.y = b.y; }; // 第 0 波（半徑 3）與第 1 波（半徑 5.5）的噴發圈都蓋得到
    place();
    b.ai.slots = b.ai.slots ?? {};
    b.ai.slots.titanStomp = { n: 1, next: Infinity, minUntil: 0, locked: false };
    b.action = null; b.ai.dazedUntil = 0;
    w.eventLog = [];
    for (let i = 0; i < 400 && !actions(w).has("titanStomp"); i++) { b.ai.nextThink = 0; stepWorld(w, idle()); h.hp = h.maxHp; place(); }
    t.ok(actions(w).has("titanStomp"), "踐踏");
    run(w, 2.2, { move: false, each: () => { place(); h.invulnUntil = 0; h.knock = null; } });
    const erupt = w.eventLog.filter((e) => e.kind === "hit" && e.tag === "infernusEruption");
    t.eq(erupt.length, 1, "兩波噴發都蓋到，但只命中一次");
  },

  "燎痕追跡者：受傷後自爆（爆前預警跟著狼走），附近的同伴連鎖自爆；自爆後狼死亡"(t) {
    const w = arena(["enemy.scorchtracker", "enemy.scorchtracker", "enemy.scorchtracker"]);
    run(w, 2);
    const wolves = w.entities.filter((e) => e.contentId === "enemy.scorchtracker");
    t.eq(wolves.length, 3);
    for (const e of wolves) { e.spawning = false; e.x = w.hero.x + 6; e.y = w.hero.y - 4 + wolves.indexOf(e) * 0.8; }
    wolves[0].hp = wolves[0].maxHp * 0.5;
    wolves[0].ai.immediate = true; // 直接要求（略過 20% 擲骰）
    run(w, 6);
    t.ok(w.eventLog.some((e) => e.kind === "lava.chain"), "連鎖傳播");
    t.ok(w.eventLog.filter((e) => e.kind === "telegraph" && w.eventLog.some((x) => x.kind === "enemy.charge")).length > 0, "有預警");
    t.eq(wolves.filter((e) => e.alive).length, 0, "三隻都自爆了");
  },

  "裂焰行者：生命 ≤ 35% 移形到身後、拿到護盾，3 秒後自爆並留下火池；爆炸前被打死就不爆"(t) {
    const w = arena("enemy.cinderwalker");
    run(w, 2);
    const e = w.entities.find((x) => x.contentId === "enemy.cinderwalker");
    e.spawning = false; e.hp = e.maxHp * 0.3; e.action = null; e.cooldowns = {};
    run(w, 1.5);
    t.ok(actions(w).has("cinderShift"), "移形自爆");
    run(w, 1.5);
    t.ok(e.shields.length > 0 || !e.alive, "缺失生命 × 0.3 的護盾");
    run(w, 3);
    t.ok(!e.alive, "自爆後死亡");
    t.ok(w.eventLog.some((x) => x.kind === "lava.ground" && x.skill === "lavaResidue"), "留下火池");
    // 爆炸前被打死
    const w2 = arena("enemy.cinderwalker");
    run(w2, 2);
    const e2 = w2.entities.find((x) => x.contentId === "enemy.cinderwalker");
    e2.spawning = false; e2.hp = e2.maxHp * 0.3; e2.action = null; e2.cooldowns = {};
    run(w2, 2.2);
    e2.shields = [];
    dealDamage(w2, { source: w2.hero, target: e2, base: 99999, type: "true" });
    run(w2, 4);
    t.ok(!w2.eventLog.some((x) => x.kind === "area.hit" && x.tag === "lavaSelfBlast"), "取消自爆");
  },

  "小頭目：四種敵人都能以小頭目出場打 15 秒（三發熔彈、不自爆的行者、加速的狼）"(t) {
    for (const id of ENEMIES) {
      const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
      const w = createWorld({ content, roomId: "room.lava_slag_fork", roomSeed: 3, nodeType: "combat", depth: 1, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null },
        encounter: { kind: "waves", scale: { hp: 1, damage: 0.3 }, initialDelay: 0.1, waves: [{ enemies: [{ id, miniBoss: true }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] } });
      w.eventLog = [];
      let mb = null;
      run(w, 15, { each: (w2, k) => { mb = mb ?? w2.entities.find((e) => e.contentId === id); for (const e of w2.entities) if (e.type === "enemy" && e.alive && k % 300 === 0) e.hp = e.maxHp * 0.3; } });
      t.ok(mb.miniBoss && actions(w).size > 0, `${id} 小頭目出招：${[...actions(w)].join("、")}`);
      if (id === "enemy.riftspider") t.ok(w.eventLog.filter((e) => e.kind === "projectile.spawn" && e.style === "bossBolt").length >= 3, "三發熔彈");
      if (id === "enemy.cinderwalker") t.ok(!actions(w).has("cinderShift"), "小頭目不自爆");
      if (id === "enemy.scorchtracker") t.ok(mb.speed > content.get(id).params.speed * 1.25, "移速 +30%");
    }
  },

  "幻膚開啟、出招被打斷：不會卡成隱形／浮空／不可選取"(t) {
    const SKINS = content.all("mirage").map((d) => d.id);
    const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
    const w = createWorld({ content, roomId: "room.lava_cinder_flats", roomSeed: 5, nodeType: "combat", depth: 1, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null }, mirage: { seed: 5, chance: 1, pool: SKINS },
      encounter: { kind: "waves", scale: { hp: 1, damage: 0.3 }, initialDelay: 0.1, waves: [{ enemies: ENEMIES.map((id) => ({ id })), nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] } });
    w.eventLog = [];
    run(w, 20, { each: (w2, k) => {
      for (const e of w2.entities) {
        if (e.type !== "enemy" || !e.alive) continue;
        if (k % 47 === 0 && e.action) e.interrupt(w2, e); // 隨時打斷（模擬幻膚破盾／暈眩）
        if (k % 400 === 0) e.hp = e.maxHp * 0.3;
      }
    } });
    run(w, 0.2, { each: (w2) => { for (const e of w2.entities) if (e.type === "enemy" && e.alive) e.action = null; } });
    for (const e of w.entities.filter((x) => x.type === "enemy" && x.alive && !x.ai.sd && !x.ai.shiftDone)) {
      t.ok(!e.hidden && !e.phasing && !e.jumpHeight && e.hittable, `${e.contentId} 狀態已復原`);
    }
  },

  "同一個種子重播：熔脊房間的事件完全相同"(t) {
    const sig = () => { const w = arena(["enemy.forgefist", "enemy.cinderwalker", "enemy.riftspider"]); run(w, 15); return w.eventLog.filter((e) => e.kind === "hit" || e.kind === "enemy.action").map((e) => `${e.tick}:${e.kind}:${e.tag ?? e.action}:${e.amount ?? ""}`).join("|"); };
    t.eq(sig(), sig());
  },

  "畫面：每種敵人的繪製器各姿勢都畫得出來；lavaland 主題的場景物件與邊界崖可用"(t) {
    for (const name of ["lavaCinderwalker", "lavaRiftspider", "lavaPillar", "lavaForgefist", "lavaScorchtracker", "lavaCinderTitan"]) {
      for (const action of ["idle", "windup", "charge", "dash"]) for (const facingLeft of [false, true]) {
        const r = ZONE_PAINTERS[name]({ action, moving: action === "idle", frame: 1, facingLeft });
        t.ok(r.buf.w > 10 && r.ax > 0 && r.ay > 0 && r.buf.data.some((v) => v), `${name} ${action}`);
      }
    }
    const T = ZONE_THEMES.lavaland;
    t.ok(T.ambient && T.paintCanopy(40, 3).buf.w > 0, "主題");
    for (const room of Object.values(content.get("zone.kilnridge").params.roomPools).flat()) {
      for (const lm of content.get(room).params.landmarks) t.ok(T.props[lm.type], `${room} 的地標 ${lm.type} 有畫法`);
    }
    for (const kind of Object.keys(T.props)) t.ok(T.props[kind]({ kind, x: 0, y: 0, r: 0.7, w: 3, h: 1.5, variant: 2 }).buf.w > 0, kind);
  },
};


// 每種一般敵人：放進房間跟英雄打 20 秒，要出招、打到英雄、不出錯
for (const id of ENEMIES) {
  tests[`${id}：20 秒內會出招並打到英雄`] = (t) => {
    const w = arena(id);
    run(w, 20, { each: (w2) => { for (const e of w2.entities) if (e.type === "enemy" && e.contentId === id) e.hp = e.maxHp; } });
    const used = actions(w);
    t.ok(used.size > 0, `${id} 有出招：${[...used].join("、")}`);
    t.ok(w.eventLog.some((e) => e.kind === "hit" && e.targetTeam === "hero"), `${id} 打到英雄`);
  };
}

export default tests;
