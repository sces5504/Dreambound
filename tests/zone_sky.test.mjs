// 風桅群島（區域包 zone_sky，docs/zones/sky.md）：每種敵人在房間裡打 20 秒會出招、首領兩個招式池與轉相、規格關鍵數值、planZones 抽得到（tier 2）。
import { createContent } from "../src/content/index.js";
import { newRun, planZones } from "../src/run/run.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { curve } from "../src/sim/batches/zone_sky_kit.js";
import { PAINTERS } from "../src/render/draw_world.js";

const content = createContent();
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });
const REGULAR = ["enemy.prismrunner", "enemy.lumenhulk", "enemy.vinehulk", "enemy.gustling", "enemy.starseed"];

/** 英雄站在風桅群島房間裡，對上指定敵人。 */
function arena(enemyId, { boss = false, hard = false, miniBoss = false } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const encounter = boss
    ? { kind: "boss", boss: enemyId, scale: { hp: 1, damage: 0.5, hardBoss: hard, specialSkill: 1 }, initialDelay: 0.1 }
    : { kind: "waves", scale: { hp: 1, damage: 0.3 }, initialDelay: 0.1, waves: [{ enemies: [{ id: enemyId, miniBoss }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] };
  const w = createWorld({ content, roomId: boss ? "room.sky_mastring" : "room.sky_dock", roomSeed: 7, nodeType: boss ? "boss" : "combat", depth: 1, encounter, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
  w.eventLog = [];
  return w;
}
const actionsOf = (w, filter = () => true) => new Set(w.eventLog.filter((e) => e.kind === "enemy.action" && filter(e)).map((e) => e.action));

const tests = {
  "planZones：風桅群島是 tier 2（與靛痕庭二選一），換種子抽得到"(t) {
    const z = content.get("zone.windmast");
    t.eq([z.params.tier, z.params.specOrder, z.params.specName], [2, 1, "Zone_Sky"]);
    const tier2 = new Set();
    for (let seed = 1; seed <= 40; seed++) tier2.add(planZones(content, seed).find((id) => content.get(id).params.tier === 2));
    t.ok(tier2.has("zone.windmast") && tier2.has("zone.inkcourt"), `tier 2 抽到：${[...tier2].join("、")}`);
    t.eq(z.params.world.numOfNodes.x, 28);
    t.ok(z.params.roomPools.combat.length >= 4 && z.params.roomPools.start.length && z.params.roomPools.merchant.length && z.params.roomPools.boss.length, "起點／≥4 戰鬥／商人／首領房");
    t.eq(z.params.encounters.boss.bosses, ["enemy.duskweaver"]);
  },
  "規格數值：生命、攻擊、係數（spec/enemies/Mon_Sky_*.md、portable/SKY_*.md、NYX_*.md）"(t) {
    const p = (id) => content.get(id).params;
    t.eq(REGULAR.map((id) => p(id).hp), [250, 500, 400, 60, 185]);
    t.eq(REGULAR.map((id) => p(id).ad), [37, 50, 50, 15, 40]);
    t.eq(REGULAR.map((id) => p(id).cost), [1, 1.5, 1.5, 0.35, 1]);
    t.eq([p("enemy.prismrunner").moves.teleport.coef, p("enemy.prismrunner").moves.teleport.radius, p("enemy.prismrunner").moves.teleport.chance], [1.2, 2.5, 0.7]);
    t.eq([p("enemy.vinehulk").moves.root.radius, p("enemy.vinehulk").moves.root.coef, p("enemy.vinehulk").moves.root.root, p("enemy.vinehulk").moves.flee.disable, p("enemy.lumenhulk").moves.flee.disable], [3.8, 0.7, 1.5, 2.5, 1.5]);
    t.eq([p("enemy.gustling").moves.attack.count, p("enemy.gustling").moves.attack.coef, p("enemy.gustling").moves.attack.radius], [12, 0.3, 0.35]);
    t.eq([p("enemy.starseed").moves.attack.radius, p("enemy.starseed").moves.selfDestruct.count, p("enemy.starseed").moves.selfDestruct.coef, p("enemy.starseed").canSelfDestruct], [3, 10, 1.6, false]);
    const n = p("enemy.duskweaver");
    t.eq([n.hp, n.ad, n.ap], [10400, 46, 46]);
    t.eq([n.moves.pillar.firstCoef, n.moves.pillar.tickCoef, n.moves.pillar.ticks, n.moves.swipe.coef, n.moves.starfall.coef, n.moves.phaseChange.coef, n.moves.lineAtk.coef, n.moves.pullAtk.afterCoef, n.moves.blackhole.explodeRatio], [1.3, 0.4, 10, 1.6, 0.8, 3, 2, 2.3, 0.55]);
    // 光束曲線：0 → 1、1 → 15（Hermite，不是直線）
    const beam = p("enemy.lumenhulk").moves.beam.curve;
    t.eq([curve(beam, 0), curve(beam, 1)], [1, 15]);
    t.ok(curve(beam, 0.5) < 8, "前端先慢後快（不是線性 8）");
  },
  "素材：每種敵人都有 sky 前綴的繪製器、主題外觀"(t) {
    for (const name of ["skyPrismrunner", "skyLumenhulk", "skyVinehulk", "skyGustling", "skyStarseed", "skyDuskweaver"]) t.ok(typeof PAINTERS[name] === "function", `${name} 已登記`);
    t.ok(typeof PAINTERS.littleBaam === "function", "英雄召喚物芒童的繪製器沒被蓋掉");
  },
  "逐風幼影：出生召喚 2 隻同型、召喚物人口 0、不再召喚"(t) {
    const w = arena("enemy.gustling");
    for (let i = 0; i < 120; i++) stepWorld(w, idle({ my: i < 40 ? -1 : 0 }));
    const all = w.entities.filter((e) => e.alive && e.contentId === "enemy.gustling");
    t.eq(all.length, 3);
    t.eq(all.filter((e) => e.ai.isSummoned).map((e) => e.params.cost), [0, 0]);
    t.eq(content.get("enemy.gustling").params.cost, 0.35, "共用資料沒被改");
  },
  "墜星核心：一般配置不自毀；啟用 canSelfDestruct 後 6 秒自毀放 10 道星片並死亡"(t) {
    const w = arena("enemy.starseed");
    for (let i = 0; i < 60 * 9; i++) { stepWorld(w, idle({ my: i < 40 ? -1 : 0 })); w.hero.hp = w.hero.maxHp; }
    t.ok(!actionsOf(w).has("selfDestruct"), "一般墜星核心不自毀");
    const s = createEnemy(w, "enemy.starseed", 10, 8, { scale: { hp: 1, damage: 0.3 }, mirage: false });
    s.ai.canSelfDestruct = true;
    w.eventLog = [];
    for (let i = 0; i < 60 * 10; i++) { stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; }
    t.ok(actionsOf(w, (e) => e.entityId === s.id).has("selfDestruct"), "自毀");
    t.eq(w.eventLog.filter((e) => e.kind === "projectile.spawn" && e.team === "enemy").length, 10);
    t.ok(!s.alive, "自毀後死亡");
  },
  "首領（普通）：pool 0 招式、受傷 <2/3 轉相（無敵、清場），爆發後 phase 1 才開放星雨／布種星核"(t) {
    const w = arena("enemy.duskweaver", { boss: true });
    for (let i = 0; i < 300; i++) { stepWorld(w, idle({ my: i < 40 ? -1 : 0 })); w.hero.hp = w.hero.maxHp; }
    const b = w.entities.find((e) => e.boss);
    t.ok(b?.alive, "出場");
    t.eq([b.ai.phase, b.ai.ch.starfall.n, b.ai.cfg.starfall.max, b.ai.cfg.blackhole.max], [0, 0, 0, 0], "階段 0：星雨、吞星渦關閉");
    for (let i = 0; i < 60 * 12; i++) { stepWorld(w, idle({ mx: Math.sin(i / 60) })); w.hero.hp = w.hero.maxHp; }
    b.invulnUntil = 0;
    dealDamage(w, { source: w.hero, target: b, base: b.maxHp * 0.4, type: "true" });
    for (let i = 0; i < 30; i++) stepWorld(w, idle());
    t.eq([b.ai.beforeChange, b.ai.phase], [1, 0], "受傷當下 beforeChange=1，phase 要等爆發");
    t.ok(b.invulnUntil > w.tick, "轉相中無敵");
    for (let i = 0; i < 60 * 6; i++) { stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; }
    t.eq(b.ai.phase, 1, "爆發後 phase 1");
    t.eq([b.ai.cfg.starfall.max, b.ai.cfg.swipe.max, b.ai.cfg.teleport.max], [1, 2, 2]);
    t.ok(Math.abs(b.ai.cfg.teleport.cooldown - 10 * 2 / 3) < 1e-6, "越身移星冷卻 ×2/3");
    for (let i = 0; i < 60 * 30; i++) { stepWorld(w, idle({ mx: Math.sin(i / 70), my: Math.cos(i / 90) * 0.6 })); w.hero.hp = w.hero.maxHp; }
    const used = actionsOf(w, (e) => e.entityId === b.id);
    for (const name of ["pillar", "teleport", "phaseChange"]) t.ok(used.has(name), `用了 ${name}（全部：${[...used].join("、")}）`);
    t.ok(["starfall", "createSeeds", "swipe", "stellarDash"].filter((n) => used.has(n)).length >= 2, `pool 0 招式：${[...used].join("、")}`);
    t.ok(w.eventLog.some((e) => e.kind === "hit" && e.targetTeam === "hero"), "打到英雄");
  },
  "首領：一次大傷害直接 beforeChange=2，但轉相只讓 phase +1；之後 <1/3 不再轉相，吞星渦要 phase 2"(t) {
    const w = arena("enemy.duskweaver", { boss: true });
    for (let i = 0; i < 300; i++) stepWorld(w, idle({ my: i < 40 ? -1 : 0 }));
    const b = w.entities.find((e) => e.boss);
    b.invulnUntil = 0;
    dealDamage(w, { source: w.hero, target: b, base: b.maxHp * 0.7, type: "true" });
    for (let i = 0; i < 60 * 7; i++) { stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; }
    t.eq([b.ai.beforeChange, b.ai.phase, b.ai.starfallChance, b.ai.cfg.blackhole.max], [2, 1, 1, 0]);
  },
  "首領：兩次轉相到 phase 2 → 吞星渦（隱身、吸引、百分比傷害）"(t) {
    const w = arena("enemy.duskweaver", { boss: true });
    for (let i = 0; i < 300; i++) stepWorld(w, idle({ my: i < 40 ? -1 : 0 }));
    const b = w.entities.find((e) => e.boss);
    const hit = (frac) => { b.invulnUntil = 0; b.shields = []; dealDamage(w, { source: w.hero, target: b, base: b.maxHp * frac, type: "true" }); for (let i = 0; i < 60 * 7; i++) { stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; } };
    hit(0.4); hit(0.3);
    t.eq([b.ai.beforeChange, b.ai.phase, b.ai.cfg.blackhole.max, b.ai.lineCount], [2, 2, 1, 12]);
    let hidden = false;
    for (let i = 0; i < 60 * 14; i++) { stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; if (b.hidden && b.ai.hole) { hidden = true; w.hero.x = b.x + 1; w.hero.y = b.y + 1; } } // 英雄站在黑洞中心旁
    t.ok(actionsOf(w, (e) => e.entityId === b.id).has("blackhole"), "放了吞星渦");
    t.ok(hidden, "黑洞期間隱身");
    t.ok(w.eventLog.some((e) => e.kind === "hit" && e.tag === "nyxHole"), "黑洞持續傷害");
    t.ok(w.eventLog.some((e) => e.kind === "hit" && e.tag === "nyxHoleBurst"), "結尾 4 格爆炸打得到（最後 0.35 秒不跳持續傷害）");
  },
  "首領（困難）：pool 1 招式（巡行星束、星躍放射、交織引星、連躍星扇…），不再用星柱點名"(t) {
    const w = arena("enemy.duskweaver", { boss: true, hard: true });
    for (let i = 0; i < 60 * 60; i++) {
      stepWorld(w, idle({ my: i < 40 ? -1 : Math.cos(i / 90) * 0.6, mx: Math.sin(i / 50) }));
      w.hero.hp = w.hero.maxHp;
      const b = w.entities.find((e) => e.boss);
      if (i === 60 * 20 && b) { b.invulnUntil = 0; dealDamage(w, { source: w.hero, target: b, base: b.maxHp * 0.4, type: "true" }); }
    }
    const used = actionsOf(w, (e) => w.entities.find((x) => x.id === e.entityId)?.boss);
    const pool1 = ["laser", "lineAtk", "pullAtk", "altTeleport", "starBuff"].filter((n) => used.has(n));
    t.ok(pool1.length >= 3, `pool 1：${pool1.join("、")}（全部：${[...used].join("、")}）`);
    t.ok(!used.has("pillar"), "不用 pool 0 普攻");
  },
  "小頭目：奔影 3 充能瞬移、巨軀三發光束、核心移速 +100%"(t) {
    for (const id of ["enemy.prismrunner", "enemy.lumenhulk", "enemy.starseed"]) {
      const w = arena(id, { miniBoss: true });
      for (let i = 0; i < 60 * 8; i++) { stepWorld(w, idle({ my: i < 40 ? -1 : 0 })); w.hero.hp = w.hero.maxHp; }
      const e = w.entities.find((x) => x.contentId === id);
      t.ok(e?.miniBoss, `${id} 小頭目`);
      if (id === "enemy.prismrunner") t.eq(e.ai.cfg.teleport.max, 3);
      if (id === "enemy.starseed") t.eq(e.speed, 16);
      if (id === "enemy.lumenhulk") t.eq(e.mods.beamCount, 3);
    }
  },
};

// 每種一般敵人：放進房間打 20 秒，要出招、打到英雄、不出錯
for (const id of REGULAR) {
  tests[`${id}：20 秒內會出招並打到英雄`] = (t) => {
    const w = arena(id);
    for (let i = 0; i < 60 * 20; i++) { stepWorld(w, idle({ my: i < 40 ? -1 : Math.sin(i / 40) * 0.5 })); w.hero.hp = w.hero.maxHp; for (const e of w.entities) if (e.type === "enemy") e.hp = e.maxHp; }
    const actions = actionsOf(w);
    t.ok(actions.size > 0, `${id} 有出招：${[...actions].join("、")}`);
    t.ok(w.eventLog.some((e) => e.kind === "hit" && e.targetTeam === "hero"), `${id} 打到英雄`);
  };
}

export default tests;
