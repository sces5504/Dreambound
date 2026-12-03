// 驗收 1、2：起始配裝、移動攻擊施放迴避、牆與封門、敵招差異、首領預警、可打斷蓄力、出口條件。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld, drainEvents } from "../src/sim/world.js";
import { newRun, enterNode, roomSetup } from "../src/run/run.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { dealDamage } from "../src/sim/combat.js";
import { applyStatus } from "../src/sim/statuses.js";
import { autopilot } from "../src/bot/autopilot.js";

const content = createContent();
const idle = (extra = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...extra });
/** 測試用配裝：picks 依角色 slots 候選的索引。 */
function equipmentOf(hero, i = 0) {
  const r = newRun(content, { seed: 1, heroId: hero.id, picks: { q: hero.slots.q[i] ?? hero.slots.q[0], r: hero.slots.r[i], identity: hero.slots.identity[i] } });
  return r.equipment;
}

function makeWorld({ roomId = "room.grove_crossing", nodeType = "combat", waves = [], loadout = 0, boss = null, difficulty = "normal" } = {}) {
  const hero = content.get("hero.verdedge");
  const encounter = boss
    ? { kind: "boss", boss, scale: { hp: 1, damage: 1, hardBoss: difficulty === "hard" }, difficulty } // 困難招式池看 scale.hardBoss（src/run/loop.js 選的困難首領區域）
    : { kind: "waves", waves: waves.map((w) => ({ nextAtPopulation: 0, timeout: 999, spawnInterval: 0.2, ...w })), scale: { hp: 1, damage: 1 }, difficulty };
  const w = createWorld({ content, roomId, roomSeed: 1234, nodeType, depth: 1, encounter, heroSetup: { heroId: hero.id, equipment: equipmentOf(hero, loadout), hp: null } });
  w.eventLog = [];
  return w;
}
const run = (w, n, cmd = () => idle()) => { for (let i = 0; i < n; i++) stepWorld(w, typeof cmd === "function" ? cmd(w, i) : cmd); drainEvents(w); };
const kinds = (w, kind) => w.eventLog.filter((e) => e.kind === kind);

/** 每次首領命中前都要有 ≥0.4 秒預警。 */
function checkTelegraphs(t, w) {
  const tele = new Map(kinds(w, "telegraph").map((e) => [e.areaId, e]));
  const hits = kinds(w, "area.hit").filter((e) => e.style === "boss");
  t.ok(hits.length > 20, `首領出了很多招（${hits.length}）`);
  for (const h of hits) {
    const tg = tele.get(h.areaId);
    t.ok(tg, `命中 ${h.tag} 有預警`);
    t.ok(tg.hitTick - tg.startTick >= 24, `${h.tag} 預警至少 0.4 秒（實際 ${tg.hitTick - tg.startTick} tick）`);
  }
}

export default {
  "新局選角：每槽的起始技能各自生效，W、E 開局是空的"(t) {
    const hero = content.get("hero.verdedge");
    for (const [i, expect] of [[0, ["skill.lunge", "skill.resolve", "skill.guardedge"]], [1, ["skill.fleche", "skill.riposte", "skill.vanguard"]]]) {
      const r = newRun(content, { seed: 3, heroId: hero.id, picks: { q: hero.slots.q[i], r: hero.slots.r[i], identity: hero.slots.identity[i] } });
      const setup = enterNode(content, r, r.map.nodes[r.currentNode].edges[0]);
      const w = createWorld(setup);
      t.eq([w.hero.skills.q.id, w.hero.skills.r.id, w.hero.skills.identity.id], expect);
      t.ok(!w.hero.skills.w && !w.hero.skills.e, "W、E 空");
    }
    t.throws(() => newRun(content, { seed: 3, heroId: hero.id, picks: { q: "skill.resolve" } }), /q 槽沒有/);
  },

  "移動、普攻、施放、迴避都產生模擬事件"(t) {
    const w = makeWorld({ waves: [{ enemies: [{ id: "enemy.buttonback" }] }] });
    const y0 = w.hero.y;
    run(w, 30, idle({ my: -1 }));
    t.ok(w.hero.y < y0 - 2, "往上走了");
    run(w, 20, idle({ attack: true, ax: w.hero.x, ay: w.hero.y - 3 }));
    t.ok(kinds(w, "swing").length >= 1, "普攻揮刀");
    run(w, 1, idle({ q: true, ax: w.hero.x + 4, ay: w.hero.y }));
    run(w, 40);
    t.ok(kinds(w, "cast").some((e) => e.skill === "lunge") && kinds(w, "thrust").length <= 1, "躍刺"); // 規格：落地 r3.5 內沒敵人就不刺（2026-11-30 A 組）
    run(w, 1, idle({ r: true, ax: w.hero.x, ay: w.hero.y - 3 }));
    run(w, 30);
    t.ok(kinds(w, "cast").some((e) => e.skill === "resolve"), "凜決");
    run(w, 1, idle({ dodge: true, mx: 1 }));
    run(w, 20);
    t.ok(kinds(w, "dodge").length === 1, "迴避");
  },

  "牆與封門阻擋通行，出口未開前不能離開"(t) {
    const w = makeWorld({ waves: [{ enemies: [{ id: "enemy.buttonback" }] }] });
    run(w, 400, idle({ mx: -1 }));
    t.ok(w.hero.x >= w.hero.r - 0.01, `左牆擋住（x=${w.hero.x.toFixed(2)}）`);
    // 走進房間觸發封門，再試著從入口走出去
    w.hero.x = w.room.w / 2;
    run(w, 60, idle({ my: -1 }));
    t.ok(w.flags.sealed, "已封門");
    run(w, 400, idle({ my: 1 }));
    t.ok(w.hero.y <= w.room.h, `封門擋住入口（y=${w.hero.y.toFixed(2)}）`);
    run(w, 600, idle({ my: -1 }));
    t.ok(w.hero.y >= -0.2 && !w.flags.exitReached, "出口未開不能離開");
  },

  "普通敵人照規格出招（五種各不相同）"(t) {
    const seen = {};
    for (const id of ["enemy.bristlefoot", "enemy.buttonback", "enemy.mossbladder", "enemy.slatepincer", "enemy.burlmaul"]) {
      const w = makeWorld({ roomId: "room.thorn_court" });
      w.hero.maxHp = w.hero.hp = 99999;
      createEnemy(w, id, w.hero.x, w.hero.y - (id === "enemy.buttonback" ? 4 : 9), { spawnTime: 0.02 });
      run(w, 60 * 40, (world) => idle({ mx: Math.sin(world.tick / 50) * 0.8, my: Math.cos(world.tick / 70) * 0.5, ax: world.hero.x, ay: world.hero.y - 1 }));
      seen[id] = [...new Set(kinds(w, "enemy.action").map((e) => e.action))].sort();
    }
    t.ok(seen["enemy.bristlefoot"].includes("bite") && seen["enemy.bristlefoot"].includes("charge"), `棘足：${seen["enemy.bristlefoot"]}`);
    t.ok(seen["enemy.buttonback"].includes("nip"), `鈕甲：${seen["enemy.buttonback"]}`);
    t.ok(seen["enemy.mossbladder"].includes("spit"), `苔囊：${seen["enemy.mossbladder"]}`);
    t.ok(seen["enemy.slatepincer"].includes("lunge") && seen["enemy.slatepincer"].includes("jump"), `磐鉗：${seen["enemy.slatepincer"]}`);
    t.ok(seen["enemy.burlmaul"].includes("swipe") && seen["enemy.burlmaul"].includes("powerBomb") && seen["enemy.burlmaul"].includes("rage"), `榆槌：${seen["enemy.burlmaul"]}`);
  },

  "規格數值：棘足 185 生命、撲咬 1 AP×區域倍率"(t) {
    const w = makeWorld({ roomId: "room.thorn_court" });
    const e = createEnemy(w, "enemy.bristlefoot", w.hero.x, w.hero.y - 3, { scale: { hp: 1, damage: 0.917 }, spawnTime: 0.02 });
    t.eq(e.maxHp, 185);
    t.ok(Math.abs(e.ap - 36 * 0.917) < 1e-9, "AP 36 × 0.917");
    w.hero.armor = 0;
    let hit = null;
    for (let i = 0; i < 60 * 10 && !hit; i++) { stepWorld(w, idle()); hit = w.eventLog.find((x) => x.kind === "hit" && x.targetTeam === "hero"); }
    t.ok(hit, "被咬到");
    t.ok([33, 25].includes(hit.amount), `撲咬 33（或衝鋒 25）：實際 ${hit.amount}`);
  },

  "首領（普通難度）：只用普通池，每次命中都有足夠早的預警"(t) {
    const w = makeWorld({ roomId: "room.riftcrown_clearing", nodeType: "boss", boss: "enemy.riftcrown" });
    w.hero.maxHp = w.hero.hp = 9999999;
    run(w, 60 * 120, (world, i) => idle({ my: i < 60 ? -1 : 0, mx: Math.sin(world.tick / 50), ax: world.hero.x, ay: world.hero.y - 1 }));
    const boss = w.entities.find((e) => e.boss);
    t.eq(boss.maxHp, 8000, "首領 8000 生命");
    const moves = new Set(kinds(w, "enemy.action").filter((e) => e.entityId === boss.id).map((e) => e.action));
    for (const m of ["dashAttack", "blink", "missiles", "stomp"]) t.ok(moves.has(m), `用過 ${m}（${[...moves]}）`);
    for (const m of ["spawn", "lines", "trackingStomp", "specialAttack"]) t.ok(!moves.has(m), `普通難度不該出現 ${m}`);
    checkTelegraphs(t, w);
  },

  "首領（困難難度）：困難池（召喚、直線波、追蹤踩踏、低血特殊攻擊）"(t) {
    const w = makeWorld({ roomId: "room.riftcrown_clearing", nodeType: "boss", boss: "enemy.riftcrown", difficulty: "hard" });
    w.hero.maxHp = w.hero.hp = 9999999;
    run(w, 60 * 60, (world, i) => idle({ my: i < 60 ? -1 : 0, mx: Math.sin(world.tick / 50), ax: world.hero.x, ay: world.hero.y - 1 }));
    const boss = w.entities.find((e) => e.boss);
    boss.hp = boss.maxHp * 0.5;
    boss.moves = { ...boss.moves, specialAttack: { ...boss.moves.specialAttack, chancePerSecond: 1 } }; // 每秒 0.2 的機率只在兩次衝撞之間擲，測試裡拉高，只看「困難池有這招」
    // 英雄留在首領附近（低血特殊攻擊的距離 15 格；沒有受擊無敵後英雄常被衝撞連續擊退到很遠）
    const near = (world) => { const h = world.hero, d = Math.hypot(boss.x - h.x, boss.y - h.y); return d > 8 ? { mx: (boss.x - h.x) / d, my: (boss.y - h.y) / d } : { mx: Math.sin(world.tick / 50) }; };
    run(w, 60 * 90, (world) => idle({ ...near(world), ax: world.hero.x, ay: world.hero.y - 1 }));
    const moves = new Set(kinds(w, "enemy.action").filter((e) => e.entityId === boss.id).map((e) => e.action));
    for (const m of ["spawn", "lines", "trackingStomp", "specialAttack"]) t.ok(moves.has(m), `用過 ${m}（${[...moves]}）`);
    t.ok(!moves.has("missiles") && !moves.has("stomp"), "困難池沒有主招");
    checkTelegraphs(t, w);
  },

  "榆槌與首領不可阻擋：暈眩與擊退無效"(t) {
    const w = makeWorld({ roomId: "room.thorn_court" });
    const e = createEnemy(w, "enemy.burlmaul", w.hero.x, w.hero.y - 6, { spawnTime: 0.02 });
    run(w, 3);
    const x0 = e.x, y0 = e.y;
    dealDamage(w, { source: w.hero, target: e, base: 5, type: "true", knockback: { dist: 5 } });
    applyStatus(w, e, "stun", { duration: 3 });
    t.ok(!e.statuses.stun, "沒有被暈眩");
    t.ok(!e.knock, "沒有被擊退");
    void x0; void y0;
  },

  "戰鬥出口：清完所有波次後才開啟（祭壇可用可不用）"(t) {
    const w = makeWorld({ waves: [{ enemies: [{ id: "enemy.buttonback" }, { id: "enemy.buttonback" }] }, { enemies: [{ id: "enemy.bristlefoot" }] }] });
    let sawEnemiesWhileClosed = false;
    for (let i = 0; i < 60 * 60 && !w.flags.cleared; i++) {
      stepWorld(w, autopilot(w));
      if (w.entities.some((e) => e.alive && e.type === "enemy")) { sawEnemiesWhileClosed ||= !w.flags.exitOpen; t.ok(!w.flags.exitOpen, "有敵人時出口關閉"); }
    }
    t.ok(sawEnemiesWhileClosed && w.flags.cleared, "清房");
    run(w, 90);
    t.ok(w.flags.exitOpen && kinds(w, "exit.open").length === 1, "清房後出口開啟");
  },
};
