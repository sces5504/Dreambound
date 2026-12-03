// 原版房間佈局（docs/ROOM_LAYOUTS.md）：轉換資料完整、錨點都在可走格上、從出生點走得到出口與每個戰鬥區段（含傳送祭壇）、
// 房門關上真的隔開區段；英雄走不出可走區；敵人會繞過障礙追到英雄；整間房（多個區段）由機器人清完並按 F 離開。

import { createContent } from "../src/content/index.js";
import { LAYOUTS_BY_ZONE } from "../src/content/room_layouts/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { buildRoomLayout } from "../src/sim/room_build.js";
import { createRng } from "../src/sim/rng.js";
import { cellIndex, openCell, isWalkable, cellCenter } from "../src/sim/room_grid.js";
import { lineOfSight, pathSteps, reachableSpot } from "../src/sim/room_path.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { newRun } from "../src/run/run.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { autopilot } from "../src/bot/autopilot.js";

const content = createContent();
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });
const specRooms = () => content.all("room").filter((r) => r.params.layout);
const build = (id) => buildRoomLayout({ rng: createRng(1) }, content.get(id));

/** 從 (x, y) 出發能走到的格（4 方向；踩到傳送祭壇就跳到對面）。 */
function reachable(room, x, y) {
  const g = room.grid, seen = new Uint8Array(g.walk.length), q = [];
  const push = (i) => { if (i >= 0 && openCell(g, i) && !seen[i]) { seen[i] = 1; q.push(i); } };
  push(cellIndex(g, x, y));
  const linkFrom = room.links.map((l) => ({ i: cellIndex(g, l.from.x, l.from.y), to: cellIndex(g, l.to.x, l.to.y) }));
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    push(i + 1); push(i - 1); push(i + g.cols); push(i - g.cols);
    for (const l of linkFrom) if (l.i === i) push(l.to);
  }
  return (p) => seen[cellIndex(g, p.x, p.y)] === 1;
}

const world = (roomId, encounter = { kind: "none", scale: { hp: 1, damage: 1 } }, nodeType = "combat") => createWorld({
  content, roomId, roomSeed: 3, nodeType, encounter,
  heroSetup: { heroId: "hero.verdedge", equipment: newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment, hp: null },
});

export default {
  "七個一般區域都有原版房間（起點 1、首領 1、商人 ≥4、戰鬥 ≥12），區域房間池用的是它們"(t) {
    for (const [zoneId, rooms] of Object.entries(LAYOUTS_BY_ZONE)) {
      if (zoneId === "zone.pivotlight") continue; // 樞光庭（終局區）只有起點、門廊、首領三間：tests/pivotlight_rooms.test.mjs
      const roles = { start: 0, combat: 0, merchant: 0, boss: 0 };
      for (const l of Object.values(rooms)) roles[l.role]++;
      t.ok(roles.start === 1 && roles.boss === 1 && roles.merchant >= 4 && roles.combat >= 12, `${zoneId} ${JSON.stringify(roles)}`);
      const pools = content.get(zoneId).params.roomPools;
      t.eq([pools.start.length, pools.combat.length, pools.merchant.length, pools.boss.length], [roles.start, roles.combat, roles.merchant, roles.boss], `${zoneId} 房間池`);
      for (const id of Object.values(pools).flat()) t.ok(content.get(id).params.layout, `${id} 是原版房間`);
    }
    t.ok(specRooms().length >= 170, `共 ${specRooms().length} 間`);
    t.ok(content.has("room.grove_crossing") && content.has("room.ink_throne"), "舊房間還在（舊存檔）");
  },

  "每間房：出生點、出口、祭壇、攤位、區段目標都在可走格；走得到出口與每個戰鬥區段"(t) {
    for (const def of specRooms()) {
      const room = build(def.id), g = room.grid;
      const on = (p, what) => t.ok(isWalkable(g, p.x, p.y), `${def.id} ${what} (${p.x},${p.y}) 在可走格`);
      on(room.heroSpawn, "出生點"); on(room.exitAt, "出口"); on(room.altar, "祭壇");
      for (const st of def.params.shopStands ?? []) on(st, "攤位");
      const can = reachable(room, room.heroSpawn.x, room.heroSpawn.y);
      t.ok(can(room.exitAt), `${def.id} 出生點走得到出口`);
      t.ok(can(room.altar), `${def.id} 走得到祭壇`);
      const combat = room.sections.filter((s) => s.combat);
      t.eq(combat.length, def.params.combatSections, `${def.id} 戰鬥區段數`);
      if (["combat", "boss"].includes(def.params.type) && !def.params.disableRewards) t.ok(combat.length > 0, `${def.id} 至少一個戰鬥區段`); // 樞光庭門廊沒有刷怪（規格 combatAreaSettings 2）
      for (const s of combat) { on(s.goal, `區段 ${s.name}`); t.ok(can(s.goal), `${def.id} 走得到區段 ${s.name}`); }
      t.ok(room.w * room.h < 200 * 200, `${def.id} 大小合理 ${room.w}×${room.h}`);
    }
  },

  "房門關上會把區段和外面隔開（從區段裡走不到出生點或出口）"(t) {
    let checked = 0;
    for (const def of specRooms()) {
      const room = build(def.id), g = room.grid;
      for (const s of room.sections.filter((x) => x.doorCells.length)) {
        for (const i of s.doorCells) g.closed[i] = 1;
        const can = reachable(room, s.goal.x, s.goal.y);
        const inside = new Set(s.cells);
        const outside = [room.heroSpawn, room.exitAt].filter((p) => !inside.has(cellIndex(g, p.x, p.y)));
        if (outside.length) { t.ok(outside.some((p) => !can(p)), `${def.id} 區段 ${s.name} 關門後隔開`); checked++; }
        for (const i of s.doorCells) g.closed[i] = 0;
      }
    }
    t.ok(checked >= 30, `檢查了 ${checked} 道門`);
  },

  "英雄走不出可走區（一直往牆走、衝刺也一樣）"(t) {
    for (const id of ["room.spec_0156", "room.spec_0129", "room.spec_0026"]) {
      const w = world(id);
      for (let i = 0; i < 60 * 8; i++) {
        const a = Math.floor(i / 60) * 0.8;
        stepWorld(w, idle({ mx: Math.cos(a), my: Math.sin(a), dodge: i % 45 === 0, ax: w.hero.x + Math.cos(a), ay: w.hero.y + Math.sin(a) }));
        if (!isWalkable(w.room.grid, w.hero.x, w.hero.y)) { t.ok(false, `${id} tick ${i} 英雄在 (${w.hero.x.toFixed(2)}, ${w.hero.y.toFixed(2)}) 不可走`); return; }
      }
    }
  },

  "敵人會繞過障礙追到英雄（直線被擋住時沿流場走）"(t) {
    const w = world("room.spec_0156");
    const g = w.room.grid;
    // 英雄站在第二區（右邊），敵人放在第一區：中間有大石塊，直線看不到
    const [a, b] = w.room.sections;
    w.hero.x = b.goal.x; w.hero.y = b.goal.y;
    let start = null;
    for (const i of a.cells) {
      const c = { x: ((i % g.cols) + 0.5) * g.cell, y: (((i / g.cols) | 0) + 0.5) * g.cell };
      if (g.clear[i] >= 3 && !lineOfSight(g, c.x, c.y, w.hero.x, w.hero.y)) { start = c; break; }
    }
    t.ok(start, "找得到看不到英雄的起點");
    const e = createEnemy(w, "enemy.buttonback", start.x, start.y, { scale: { hp: 50, damage: 0 } });
    const d0 = Math.hypot(e.x - w.hero.x, e.y - w.hero.y);
    let best = d0;
    for (let i = 0; i < 60 * 25 && best > 3; i++) {
      stepWorld(w, idle({ ax: w.hero.x, ay: w.hero.y - 1 }));
      w.hero.x = b.goal.x; w.hero.y = b.goal.y; w.hero.hp = w.hero.maxHp;
      if (e.alive) best = Math.min(best, Math.hypot(e.x - w.hero.x, e.y - w.hero.y));
    }
    t.ok(best <= 3, `敵人追到英雄附近（${d0.toFixed(1)} → ${best.toFixed(1)}）`);
  },

  "區段戰鬥：走進區段才開戰、關門；清完開門；全部區段清完才清房；出口要按 F"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 16, heroId: "hero.verdedge" });
    const start = s.run.map.nodes[s.run.currentNode];
    const idx = start.edges.find((i) => s.run.map.nodes[i].type === "combat");
    s.run.map.nodes[idx].roomId = "room.spec_0156"; // 兩個戰鬥區段、第一區有房門
    s.run.map.nodes[idx].mods = [];
    s.chooseNode(idx);
    const w = s.world;
    t.eq(w.room.sections.map((x) => x.state), ["idle", "idle"], "一進房還沒開戰");
    t.ok(w.encounter.sectionWaves?.length === 2, "run 層給每個戰鬥區段一組波次");
    t.ok(!w.flags.sealed, "沒封門");
    const log = [];
    let sawClosed = false, sawFirstOnly = false;
    for (let i = 0; i < 60 * 240 && s.view === "room"; i++) {
      s.step(autopilot(s.world));
      for (const ev of s.world?.events ?? []) log.push(ev.kind);
      if (s.world && s.world.room.activeSection?.index === 0 && s.world.room.grid.closed.some((v) => v)) sawClosed = true;
      if (s.world && s.world.room.sections[0].state === "cleared" && s.world.room.sections[1].state === "idle" && !s.world.flags.cleared) sawFirstOnly = true;
    }
    t.ok(sawClosed, "第一區開戰時房門關上");
    t.ok(sawFirstOnly, "第一區清完、第二區還沒打時不算清房");
    t.eq(s.view, "map", "清完後機器人按 F 從出口離開");
    t.ok(s.run.cleared.includes(idx), "房間記為已清");
    t.ok(s.log.some((l) => l.type === "exit"), "有離開紀錄");
  },

  "被關在門外的敵人會被拉回戰鬥區（傳送類招式穿過門，例：幽晶碎核）；傳送落點檢查 reachableSpot 不會給門另一邊的點"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 16, heroId: "hero.verdedge" });
    const idx = s.run.map.nodes[s.run.currentNode].edges.find((i) => s.run.map.nodes[i].type === "combat");
    s.run.map.nodes[idx].roomId = "room.spec_0156"; // 兩個戰鬥區段、第一區有房門
    s.run.map.nodes[idx].mods = [];
    s.chooseNode(idx);
    const w = s.world;
    w.devGod = true;
    for (let i = 0; i < 60 * 60 && !(w.flags.sealed && w.entities.some((e) => e.type === "enemy" && e.alive && !e.spawning)); i++) s.step(autopilot(w));
    const section = w.room.sections.find((x) => x.state === "active"), g = w.room.grid;
    t.ok(section?.doorCells.length && w.flags.sealed, "第一區開戰、門關著");
    const foe = w.entities.find((e) => e.type === "enemy" && e.alive && !e.spawning);
    // 門外的一個點：關門後從敵人這邊走不到的可走格
    let out = null;
    for (let i = 0; i < g.walk.length && !out; i++) { if (!openCell(g, i)) continue; const p = cellCenter(g, i); if (pathSteps(w, foe.x, foe.y, p.x, p.y) < 0) out = p; }
    t.ok(out, "關門後有走不到的可走格（門外）");
    const spot = reachableSpot(w, foe.x, foe.y, out.x, out.y);
    t.ok(pathSteps(w, foe.x, foe.y, spot.x, spot.y) >= 0, "reachableSpot 換成走得到的點");
    foe.action = null; foe.x = out.x; foe.y = out.y; // 模擬傳送落到門外
    const stuck = () => { foe.action = null; foe.cooldowns = Object.fromEntries(Object.keys(foe.cooldowns ?? {}).map((k) => [k, Infinity])); }; // 這個案例裡牠不會自己走回來
    for (let i = 0; i < 60; i++) { stuck(); stepWorld(w, idle()); }
    t.ok(!new Set(section.cells).has(cellIndex(g, foe.x, foe.y)), "1 秒：還沒拉（會自己回來的敵人先不管）");
    for (let i = 0; i < 60 * 3; i++) { stuck(); stepWorld(w, idle()); }
    t.ok(new Set(section.cells).has(cellIndex(g, foe.x, foe.y)), `連續 3 秒走不回來 → 拉回區段：${foe.x.toFixed(1)},${foe.y.toFixed(1)}`);
  },

  "林火修飾器在原版房間也有樹可以燒（邊界上的樹 room.edgeTrees），燃燒的樹都在可走區旁邊"(t) {
    const w = createWorld({
      content, roomId: "room.spec_0156", roomSeed: 3, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, mods: ["roommod.engulfed_in_flame"],
      heroSetup: { heroId: "hero.verdedge", equipment: newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment, hp: null },
    });
    t.ok(w.room.edgeTrees.length >= 10, `邊界樹 ${w.room.edgeTrees.length}`);
    t.ok((w.burningTrees ?? []).length >= 3, `燃燒的樹 ${w.burningTrees?.length}`);
    const g = w.room.grid;
    for (const tr of w.burningTrees) t.ok(!isWalkable(g, tr.x, tr.y) && g.walk.some((v, i) => v && Math.hypot(((i % g.cols) + 0.5) * g.cell - tr.x, (((i / g.cols) | 0) + 0.5) * g.cell - tr.y) < 2.2), "樹在邊界上、靠近可走區");
  },

  "沒有走進區段就不會刷怪；出口沒開時按 F 不會離開"(t) {
    const w = world("room.spec_0156", { kind: "waves", scale: { hp: 1, damage: 1 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }], nextAtPopulation: 0, timeout: 99, spawnInterval: 0.1 }] });
    for (let i = 0; i < 120; i++) stepWorld(w, idle({ interact: i % 10 === 0 }));
    t.eq(w.entities.filter((e) => e.type === "enemy").length, 0, "站在出生點不刷怪");
    w.hero.x = w.room.exitAt.x; w.hero.y = w.room.exitAt.y;
    stepWorld(w, idle({ interact: true }));
    t.ok(!w.flags.exitReached, "出口沒開：按 F 沒反應");
  },
};
