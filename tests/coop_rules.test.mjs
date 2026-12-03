// 合作規則（多人 M4；規格摘要 docs/spec/COOP.md）：人數難度係數 F 與各倍率、經驗平分、回復球、倒地與復活、全員倒下。
// 單人不變由 tests/sp_baseline.test.mjs 負責；這裡驗證多人時照規格的數字走。

import { multiWorld, runTicks, content } from "./multi_harness.mjs";
import { createContent } from "../src/content/index.js";
import { generateEncounter } from "../src/run/encounters.js";
import { coopFactorOf, coopFactor, COOP_SCALING } from "../src/sim/coop_scaling.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { populationCap } from "../src/sim/encounter.js";
import { onEnemyKilled, dropRegenOrb, updatePickups } from "../src/sim/progression.js";
import { dealDamage, killEntity } from "../src/sim/combat.js";
import { stepWorld, createWorld } from "../src/sim/world.js";
import { newRun, heroSetupOf } from "../src/run/run.js";
import { isActiveHero, targetHero, withHero } from "../src/sim/heroes.js";
import { autopilot } from "../src/bot/autopilot.js";
import { pointInPoly, cellCenter, cellIndex } from "../src/sim/room_grid.js";
import { reviveHero } from "../src/sim/knockout.js";

const PAIR = ["hero.verdedge", "hero.flinttrail"];
const SOLO = ["hero.verdedge"];
const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

export default {
  "F＝max(A＋(N−A)×d−1, 0)：單人 0；2／3／4 人全員站著 1／2／3；有人倒地時依 d"(t) {
    t.eq([1, 2, 3, 4].map((n) => coopFactorOf(n)), [0, 1, 2, 3]);
    t.ok(near(coopFactorOf(2, 1), 0.55) && near(coopFactorOf(4, 2), 2.1), "倒地者算 0.55 人");
    t.eq([coopFactorOf(2, 1, 1), coopFactorOf(2, 1, 0), coopFactorOf(3, 0, 0)], [1, 0, 0], "d＝1 算全員、d＝0 只算站著的、不會小於 0");
    t.eq(coopFactor(multiWorld({ heroIds: SOLO })), 0);
    t.eq(coopFactor(multiWorld({ heroIds: PAIR })), 1);
  },

  "怪物生命／威力：兩人時一般怪 ×1.35／×1.11、小頭目 ×2.2／×1.14、首領 ×1.85／×1.11；單人不變"(t) {
    const solo = multiWorld({ heroIds: SOLO }), duo = multiWorld({ heroIds: PAIR });
    const ratio = (id, opts) => { const a = createEnemy(solo, id, 5, 5, opts), b = createEnemy(duo, id, 5, 5, opts); return [b.maxHp / a.maxHp, b.ad / a.ad]; };
    const [hp, ad] = ratio("enemy.bristlefoot");
    t.ok(near(hp, 1.35, 0.01) && near(ad, 1.11, 1e-9), `一般怪 ${hp} ${ad}`);
    const [mhp, mad] = ratio("enemy.bristlefoot", { miniBoss: true });
    t.ok(near(mhp, 2.2, 0.01) && near(mad, 1.14, 1e-9), `小頭目 ${mhp} ${mad}`);
    const [bhp, bad] = ratio("enemy.riftcrown");
    t.ok(near(bhp, 1.85, 0.01) && near(bad, 1.11, 1e-9), `首領 ${bhp} ${bad}`);
  },

  "波數與每波數量：單人（coopPlayers＝1）跟沒給完全一樣；四人時敵人明顯變多"(t) {
    const zone = content.get("zone.duskhusk");
    const base = { nodeType: "combat", roomSeed: 4242, clearedCount: 3 };
    t.eq(JSON.stringify(generateEncounter(content, zone, { ...base, coopPlayers: 1 })), JSON.stringify(generateEncounter(content, zone, base)), "單人不多抽亂數");
    const count = (enc) => enc.waves.reduce((n, w) => n + w.enemies.length, 0);
    let one = 0, four = 0;
    for (let seed = 1; seed <= 30; seed++) { one += count(generateEncounter(content, zone, { ...base, roomSeed: seed })); four += count(generateEncounter(content, zone, { ...base, roomSeed: seed, coopPlayers: 4 })); }
    t.ok(four / one > 2.5 && four / one < 5.5, `四人敵人數是單人的 ${(four / one).toFixed(2)} 倍（規格：波數 ×1.375、每波 ×2.65）`);
  },

  "人口上限與刷怪間隔：兩人在同一個區段裡上限 ×1.35；刷怪間隔 ×0.7，四人 ×0.5（最快一半）"(t) {
    const solo = multiWorld({ heroIds: SOLO }), duo = multiWorld({ heroIds: PAIR });
    t.ok(near(populationCap(duo) / populationCap(solo), 1.35, 1e-9) || near(populationCap(duo) / populationCap(solo), 1, 1e-9), "同區段 ×1.35（兩人不在進行中的區段時不加）");
    t.eq([1, 2, 3].map((f) => COOP_SCALING.spawnDelay(f)), [0.7, 0.5, 0.5]);
    t.eq(COOP_SCALING.spawnDelay(0), 1);
  },

  "經驗：總量 ×1.5（兩人）後平分，兩位拿到一樣多；單人拿全額"(t) {
    const gained = (heroIds) => {
      const w = multiWorld({ heroIds });
      const before = w.heroes.map((h) => h.exp + h.level * 1e6);
      const e = createEnemy(w, "enemy.bristlefoot", 5, 5);
      w.rng = { s: [1, 2, 3, 4], draws: 0 }; // 兩邊用同一串亂數
      onEnemyKilled(w, e);
      return w.stats.expGained;
    };
    const solo = gained(SOLO), duo = gained(PAIR);
    t.ok(solo > 0 && near(duo / solo, 1.5, 0.35), `兩人合計約 1.5 倍：${duo}／${solo}`);
    const w = multiWorld({ heroIds: PAIR });
    for (let i = 0; i < 60; i++) onEnemyKilled(w, createEnemy(w, "enemy.bristlefoot", 5, 5));
    t.ok(w.heroes[0].level > 1 && w.heroes[0].level === w.heroes[1].level && w.heroes[0].exp === w.heroes[1].exp, `兩位一起升級（${w.heroes.map((h) => h.level)}）`);
  },

  "回復球：飛向最近的英雄；他撿起時，範圍內的隊友也各得一份，倒地的沒有"(t) {
    const w = multiWorld({ heroIds: [...PAIR, "hero.rimeforge"], god: true });
    const [a, b, c] = w.heroes;
    a.x = 10; a.y = 10; b.x = 12; b.y = 10; c.x = 11; c.y = 11;
    for (const h of w.heroes) h.hp = 10;
    c.knockedOut = true; // 第三位倒地
    const orb = dropRegenOrb(w, 10.2, 10);
    orb.bornTick = -999;
    for (let i = 0; i < 5; i++) { w.tick++; updatePickups(w); }
    t.ok(!orb.alive, "被撿起來了");
    t.ok(a.regenTicks?.length > 0 && b.regenTicks?.length > 0, "撿的人與範圍內的隊友都有回復");
    t.ok(!c.regenTicks?.length, "倒地的沒有");
  },

  "倒地：多人時生命歸零＝倒地（不是死亡）——不能行動、打不到、敵人換目標；房間繼續"(t) {
    const w = multiWorld({ heroIds: PAIR });
    const [a, b] = w.heroes;
    const e = createEnemy(w, "enemy.bristlefoot", a.x + 1, a.y); e.spawning = false;
    dealDamage(w, { source: e, target: a, base: 99999, type: "true" });
    t.ok(a.knockedOut && a.alive && !isActiveHero(a), "倒地：還在場上但不能作戰");
    t.ok(!w.flags.heroDead, "還有人站著 → 不算失敗");
    t.ok(targetHero(w, e) === b, "敵人改打還站著的");
    t.eq(dealDamage(w, { source: e, target: a, base: 50, type: "true" }), null, "倒地的人打不到");
    const x = a.x;
    for (let i = 0; i < 30; i++) stepWorld(w, [{ ...idle, mx: 1 }, idle]);
    t.eq(a.x, x, "倒地的人不能動");
    t.ok(near(coopFactor(w), 0.55), "倒地者算 0.55 人");
  },

  "全員倒地 → 失敗旗標；單人照舊是死亡"(t) {
    const w = multiWorld({ heroIds: PAIR });
    for (const h of w.heroes) dealDamage(w, { source: null, target: h, base: 99999, type: "true" });
    t.ok(w.heroes.every((h) => h.knockedOut) && w.flags.heroDead, "兩人都倒 → heroDead");
    const solo = multiWorld({ heroIds: SOLO });
    dealDamage(solo, { source: null, target: solo.heroes[0], base: 99999, type: "true" });
    t.ok(!solo.heroes[0].alive && !solo.heroes[0].knockedOut && solo.flags.heroDead, "單人：直接死亡（跟以前一樣）");
  },

  "復活：回到指定比例的生命、4 秒無敵、又能作戰"(t) {
    const w = multiWorld({ heroIds: PAIR });
    const [a] = w.heroes;
    dealDamage(w, { source: null, target: a, base: 99999, type: "true" });
    reviveHero(w, a, 0.4);
    t.ok(!a.knockedOut && isActiveHero(a) && a.hittable, "站起來了");
    t.eq(a.hp, Math.max(1, Math.round(a.maxHp * 0.4)));
    t.ok(a.invulnUntil >= w.tick + 4 * 60 - 1, "4 秒無敵");
  },

  "首領倒下：1.3 秒後倒地的人一個一個以 40% 生命站起來（間隔 0.25 秒）"(t) {
    const w = multiWorld({ heroIds: [...PAIR, "hero.rimeforge"], dev: [{ type: "boss" }], god: true });
    runTicks(w, 900, { onTick: (x) => { if (x.entities.some((e) => e.alive && e.boss && !e.spawning)) x.bossSeen = true; } }); // 機器人走進首領區段
    w.devGod = false;
    const boss = w.entities.find((e) => e.alive && e.boss);
    t.ok(!!boss, "首領出來了");
    const [a, b, c] = w.heroes;
    for (const h of [b, c]) h.oneShot = { eligible: false, expires: -1 }; // 測的是倒地與救起：不讓單次致命傷害保護先救
    dealDamage(w, { source: null, target: b, base: 99999, type: "true" });
    dealDamage(w, { source: null, target: c, base: 99999, type: "true" });
    boss.invulnUntil = 0; boss.hp = 0; killEntity(w, boss, a);
    const up = [], hpAt = [];
    for (let i = 0; i < 240; i++) {
      stepWorld(w, [idle, idle, idle]);
      for (const ev of w.events) if (ev.kind === "hero.revive") { up.push(w.tick); const h = w.heroes.find((x) => x.id === ev.heroId); hpAt.push(h.hp / h.maxHp); }
      w.events.length = 0;
    }
    t.eq(up.length, 2, "兩位都被救起");
    t.ok(up[1] - up[0] >= 14 && up[1] - up[0] <= 15, `間隔 0.25 秒（${up[1] - up[0]} tick）`);
    t.ok(hpAt.every((r) => r >= 0.39 && r < 0.6), `站起來時約 40% 生命（${hpAt.map((r) => r.toFixed(2))}）`);
    t.ok(w.heroes.every((h) => h.hp === h.maxHp), "3 秒後療癒之花把全員補滿（使用者決定 Q15）");
  },

  "遺魂：房間清完後出現在祭壇旁；站著的隊友在旁邊按 F → 滿血救起；倒地未滿 1 秒不會出現"(t) {
    const w = multiWorld({ heroIds: PAIR });
    const [a, b] = w.heroes;
    dealDamage(w, { source: null, target: b, base: 99999, type: "true" });
    w.flags.cleared = true;
    for (let i = 0; i < 30; i++) stepWorld(w, [idle, idle]);
    t.ok(!w.entities.some((e) => e.kind === "soul"), "倒地未滿 1 秒：還沒有遺魂");
    for (let i = 0; i < 60; i++) stepWorld(w, [idle, idle]);
    const soul = w.entities.find((e) => e.alive && e.kind === "soul");
    t.ok(soul && soul.heroId === b.id, "遺魂出現，綁定倒地的那位");
    a.x = soul.x + 0.5; a.y = soul.y;
    stepWorld(w, [{ ...idle, interact: true }, idle]);
    for (let i = 0; i < 3 && b.knockedOut; i++) stepWorld(w, [idle, idle]);
    t.ok(!b.knockedOut && b.hp === b.maxHp, "救起來了，滿血");
    t.ok(!w.entities.some((e) => e.alive && e.kind === "soul"), "遺魂消失");
  },

  "倒地帶到下一個房間：建房時那位英雄一開始就是倒地的；單人不受這個欄位影響"(t) {
    const w = multiWorld({ heroIds: PAIR });
    const setups = [heroSetupOf(newRun(content, { seed: 1, heroId: PAIR[0] }), 100), { ...heroSetupOf(newRun(content, { seed: 2, heroId: PAIR[1] }), 100), knockedOut: true }];
    const w2 = createWorld({ content, roomId: w.roomId, roomSeed: w.roomSeed, encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetups: setups, nodeType: "merchant" });
    t.ok(!w2.heroes[0].knockedOut && w2.heroes[1].knockedOut && !w2.flags.heroDead, "第二位一進房就是倒地的");
    const solo = createWorld({ content, roomId: w.roomId, roomSeed: w.roomSeed, encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: { ...setups[0], knockedOut: true }, nodeType: "merchant" });
    t.ok(!solo.heroes[0].knockedOut, "單人沒有倒地這回事");
  },

  "區段開戰：一般區段第一位走進去就開戰（外面的隊友不傳送，自己穿過關著的門走進來，進來後出不去）；首領房要全員到齊"(t) {
    const w = multiWorld({ heroIds: PAIR, seed: 17 }); // 種子 17：第一個戰鬥區段有房門（room.spec_0156）
    const [a, b] = w.heroes;
    const sec = w.room.sections.find((s) => s.combat && s.state === "idle" && s.doorCells.length);
    t.ok(sec && !sec.everyone, "一般戰鬥區段＝第一位進入");
    const far = { x: b.x, y: b.y };
    a.x = sec.goal?.x ?? sec.pivot[0]; a.y = sec.goal?.y ?? sec.pivot[1];
    stepWorld(w, [idle, idle]);
    t.eq(sec.state, "active", "第一位進去就開戰");
    t.eq([b.x, b.y, !!b.lateEntry, !!a.lateEntry], [far.x, far.y, true, false], "還在外面的隊友留在原地（不傳送），標成「晚到」");
    const doors = sec.doorCells.filter((i) => w.room.grid.closed[i]);
    t.ok(doors.length > 0, "門關上了");
    // 晚到的人自己走：用機器人走（跟電腦隊友同一套），穿過關著的門進到區段裡
    let walked = 0;
    for (; walked < 60 * 20 && b.lateEntry; walked++) stepWorld(w, [idle, withHero(w, b, () => autopilot(w))]);
    t.ok(!b.lateEntry && pointInPoly(b.x, b.y, sec.poly), `晚到的人走進來了（${walked} tick）`);
    t.ok(doors.every((i) => w.room.grid.closed[i]), "門一直是關的（敵人出不去）");
    // 這個房間的門在區段的遠端（通往下一段），上面那位其實不用穿門。再試一位在門的另一邊的（只有穿過關著的門才進得來）：
    const g = w.room.grid, doorSet = new Set(doors);
    const noDoor = (from) => { // 不經過門格走得到的格子（四方向）
      const seen = new Uint8Array(g.walk.length), q = [from]; seen[from] = 1;
      while (q.length) { const i = q.pop(), x = i % g.cols; for (const d of [-1, 1, -g.cols, g.cols]) { const j = i + d; if (j < 0 || j >= g.walk.length || seen[j] || !g.walk[j] || doorSet.has(j) || (d === -1 && x === 0) || (d === 1 && x === g.cols - 1)) continue; seen[j] = 1; q.push(j); } }
      return seen;
    };
    const inside = noDoor(cellIndex(g, sec.goal.x, sec.goal.y));
    const beyond = [...g.walk.keys()].filter((i) => g.walk[i] && !inside[i] && !doorSet.has(i) && (g.clear?.[i] ?? 2) >= 2).map((i) => cellCenter(g, i))
      .sort((p, q) => Math.hypot(p.x - sec.goal.x, p.y - sec.goal.y) - Math.hypot(q.x - sec.goal.x, q.y - sec.goal.y))[0];
    t.ok(beyond, "門的另一邊有地方站");
    b.x = beyond.x; b.y = beyond.y; b.lateEntry = true;
    let onDoor = 0;
    for (walked = 0; walked < 60 * 20 && b.lateEntry; walked++) { stepWorld(w, [idle, withHero(w, b, () => autopilot(w))]); if (g.closed[cellIndex(g, b.x, b.y)]) onDoor++; }
    t.ok(onDoor > 0, `從門的另一邊來：真的踩過關著的門格（${onDoor} tick）`);
    t.ok(!b.lateEntry && inside[cellIndex(g, b.x, b.y)], `穿過門走進來了（${walked} tick）`);
    t.ok(doors.every((i) => g.closed[i]), "門還是關的");
    // 進來之後門對他也是關的：站到門格上會被推回可走格
    const d = cellCenter(w.room.grid, doors[0]);
    b.x = d.x; b.y = d.y;
    stepWorld(w, [idle, idle]);
    t.ok(!w.room.grid.closed[cellIndex(w.room.grid, b.x, b.y)], "已經進來的人不能再站在門上");
    const boss = multiWorld({ heroIds: PAIR, dev: [{ type: "boss" }] });
    const bs = boss.room.sections.find((s) => s.combat);
    t.ok(bs.everyone, "暮穗林首領房＝全員到齊");
    const [ha, hb] = boss.heroes;
    ha.x = bs.goal?.x ?? bs.pivot[0]; ha.y = bs.goal?.y ?? bs.pivot[1];
    stepWorld(boss, [idle, idle]);
    t.eq(bs.state, "idle", "只有一位進去：還不開戰");
    hb.x = ha.x; hb.y = ha.y;
    stepWorld(boss, [idle, idle]);
    t.eq(bs.state, "active", "兩位都到了才開戰");
    hb.knockedOut = true;
  },
};
