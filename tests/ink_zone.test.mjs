// 靛痕庭（第二區，docs/spec/INK_ZONE.md）：區域順序、每種敵人能打一陣子不出錯、首領相位、雙首領條件、靛痕庭修飾器。
import { createContent } from "../src/content/index.js";
import { newRun, advanceZone, roomSetup, prayAnitya, planZones } from "../src/run/run.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { autopilot } from "../src/bot/autopilot.js";

const content = createContent();
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });

/** 英雄站在靛痕庭房間裡，對上指定敵人（不死）。 */
function arena(enemyId, { boss = false, mods = [], hard = false } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const encounter = boss
    ? { kind: "boss", boss: enemyId, scale: { hp: 1, damage: 0.5, hardBoss: hard }, initialDelay: 0.1 }
    : { kind: "waves", scale: { hp: 1, damage: 0.3 }, initialDelay: 0.1, waves: [{ enemies: [{ id: enemyId }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] };
  const w = createWorld({ content, roomId: boss ? "room.ink_throne" : "room.ink_cloister", roomSeed: 7, nodeType: boss ? "boss" : "combat", depth: 1, encounter, mods, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
  w.eventLog = [];
  return w;
}

/** 測試用：路線固定成「暮穗林 → 靛痕庭」（一般局是每個 tier 抽一區）。 */
function inkRun(seed) {
  const run = newRun(content, { seed, heroId: "hero.verdedge" });
  run.zonePlan = ["zone.duskhusk", "zone.inkcourt"];
  return run;
}

const tests = {
  "區域路線：tier 0→1→2→3 每層一區、暮穗林開頭、靛痕庭在 tier 2（與風桅群島二選一）"(t) {
    const tierOf = (id) => content.get(id).params.tier;
    const seen = new Set();
    for (let seed = 1; seed <= 40; seed++) {
      const plan = planZones(content, seed);
      t.eq(plan[0], "zone.duskhusk");
      const tiers = plan.map(tierOf);
      t.ok(tiers.every((x, i) => i === 0 || x > tiers[i - 1]), `tier 遞增：${tiers}`);
      plan.forEach((z) => seen.add(z));
    }
    t.ok(seen.has("zone.inkcourt"), "40 個種子內抽得到靛痕庭");
    const p0 = newRun(content, { seed: 4, heroId: "hero.verdedge" });
    t.eq(p0.zonePlan, planZones(content, 4), "新局存下區域路線");
  },
  "進靛痕庭後換地圖（規格 28 節點，生成演算法會修剪，至少 22）、2 商人"(t) {
    const run = inkRun(4);
    t.eq(run.zoneId, "zone.duskhusk");
    t.ok(advanceZone(content, run), "有下一區");
    t.eq(run.zoneId, "zone.inkcourt");
    t.ok(run.map.nodes.length >= 22, `節點數 ${run.map.nodes.length}`);
    t.eq(run.map.nodes.filter((n) => n.type === "merchant").length, 2);
  },
  "首領相位：65% 進相位並解鎖大招、35% 狂暴（護甲 +35），之後才會死"(t) {
    for (const id of ["enemy.flintseal", "enemy.foldedge"]) {
      const w = arena(id, { boss: true });
      for (let i = 0; i < 260; i++) stepWorld(w, idle({ my: i < 40 ? -1 : 0 })); // 含首領登場演出（3.2 秒＋0.7 秒恢復 AI）
      const b = w.entities.find((e) => e.contentId === id);
      t.ok(b && b.alive, `${id} 出場`);
      b.spawning = false;
      const hit = (base) => { b.invulnUntil = 0; dealDamage(w, { source: w.hero, target: b, base, type: "true" }); for (let i = 0; i < 20; i++) stepWorld(w, idle()); };
      hit(b.maxHp * 0.5);
      t.eq(b.ai.phase, 1, `${id} 第一相位`);
      t.ok(b.hp >= b.maxHp * 0.64, "多出的傷害作廢（補回 65%）");
      for (let i = 0; i < 260; i++) stepWorld(w, idle());
      hit(b.maxHp * 0.5);
      t.eq(b.ai.phase, 2, `${id} 狂暴相位`);
      t.ok(b.alive, "死亡攔截");
      for (let i = 0; i < 260; i++) stepWorld(w, idle());
      t.ok(b.raging && b.armor >= 35, "狂暴：護甲 +35");
      hit(b.maxHp * 2);
      t.ok(!b.alive && w.flags.bossDefeated, `${id} 倒下`);
    }
  },
  "困難難度：首領改用 pool 1 招式（燧光步、煙返扇…／雙鋒迴手、背切影…），狂暴後也正常"(t) {
    const pool1 = { "enemy.flintseal": ["lightSpear", "smokeFan", "unionFist", "flintRush"], "enemy.foldedge": ["twinReturn", "shadowShift", "backCut", "spearMark"] };
    for (const id of Object.keys(pool1)) {
      const w = arena(id, { boss: true, hard: true });
      for (let i = 0; i < 60 * 50; i++) {
        stepWorld(w, idle({ my: i < 40 ? -1 : 0, mx: Math.sin(i / 50) }));
        w.hero.hp = w.hero.maxHp;
        const b = w.entities.find((e) => e.boss);
        if (i === 60 * 25 && b) { b.invulnUntil = 0; b.hp = b.maxHp * 0.3; } // 推進到狂暴
      }
      const used = new Set(w.eventLog.filter((e) => e.kind === "enemy.action").map((e) => e.action));
      const hits = pool1[id].filter((n) => used.has(n));
      t.ok(hits.length >= 2, `${id} 用了 pool 1：${hits.join("、")}（全部：${[...used].join("、")}）`);
      t.ok(!used.has(id === "enemy.flintseal" ? "stepArc" : "slantStep"), "不再用 pool 0 普攻");
    }
  },
  "祈願祠：累計祈禱 5 次 → 靛痕庭首領房改為雙首領"(t) {
    const run = inkRun(4);
    advanceZone(content, run);
    for (let i = 0; i < 5; i++) {
      run.roomProps = { [run.currentNode]: [{ kind: "anitya", x: 1, y: 1, used: false }] };
      t.ok(prayAnitya(content, run, 0).ok);
    }
    t.eq(run.anityaPrayers, 5);
    const boss = run.map.nodes.find((n) => n.type === "boss");
    run.phase = "room"; run.currentNode = boss.index;
    run.roomEntry = { nodeIndex: boss.index, roomSeed: 99, hp: 250 };
    const setup = roomSetup(content, run);
    t.eq([setup.encounter.boss, setup.encounter.dual], ["enemy.flintseal", "enemy.foldedge"]);
  },
  "黑雨：元素傷害 −50%、無元素傷害 +50%"(t) {
    const w = arena("enemy.hookspear", { mods: ["roommod.black_rain"] });
    const h = w.hero, src = { team: "enemy", stats: { critChance: 0 }, x: h.x, y: h.y - 1 };
    h.armor = 0;
    let hp = h.hp; h.invulnUntil = 0; dealDamage(w, { source: src, target: h, base: 20, type: "magic" }); const plain = hp - h.hp;
    hp = h.hp; h.invulnUntil = 0; dealDamage(w, { source: src, target: h, base: 20, type: "magic", element: "dark" }); const elem = hp - h.hp;
    t.eq([plain, elem], [30, 10]);
  },
};

// 每種一般敵人：放進房間跟機器人打 15 秒，要出招、不出錯
for (const id of ["enemy.hangblade", "enemy.rentsleeve", "enemy.hookspear", "enemy.inkeave", "enemy.emberhorn"]) {
  tests[`${id}：會出招並打到英雄`] = (t) => {
    const w = arena(id);
    for (let i = 0; i < 60 * 15; i++) { stepWorld(w, i < 40 ? idle({ my: -1 }) : idle()); w.hero.hp = w.hero.maxHp; for (const e of w.entities) if (e.type === "enemy") e.hp = e.maxHp; }
    const actions = new Set(w.eventLog.filter((e) => e.kind === "enemy.action").map((e) => e.action));
    t.ok(actions.size > 0, `${id} 有出招：${[...actions].join("、")}`);
    t.ok(w.eventLog.some((e) => e.kind === "hit" && e.targetTeam === "hero"), `${id} 打到英雄`);
  };
}
void autopilot;

export default tests;
