// HD-2D 地形補充包 V2 的逐邊表面分類（issue #63；施工筆記 docs/hd2d/R2_SURFACE_CLASSES.md）：
//   1. 資料（src/content/scene_surfaces/<區>.js，tools/hd2d/surface_classes.mjs 產生）：暮穗林、靛痕庭每一間房（房間池＋首領前廳）都有、
//      每一段邊都落在模擬可走格的邊上（裡面可走、外面不可走），解出來的分類數量跟補充包一樣；
//   2. 地形照分類長（往上的牆高起來、往下的崖照落差往下、沒支撐的邊＝墨池、低障礙＝一階、同高不可走＝平的、沒判定＝第五輪決定 24–26）；
//   3. 橋、階梯畫出來（橋面蓋在可走的橋上、欄杆、橋墩往下到水面；跨層的高橋照實際高度，壓在視線下面）；
//   4. 建景物不碰模擬（世界的狀態、亂數一個位元組都不變）。
// 紅燈時：訊息寫哪一間房、哪一段邊或哪一個構件。

import { CLASSES, CLS, DIRS, decodeRuns, FLAG_BASE } from "../src/render/hd2d/surface_codec.js";
import DUSK from "../src/content/scene_surfaces/duskhusk.js";
import INK from "../src/content/scene_surfaces/inkcourt.js";
import { buildTerrain } from "../src/render/hd2d/terrain.js";
import { sceneOf, reliefOf } from "../src/render/hd2d/scene_theme.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { MATS } from "../src/render/hd2d/structures.js";
import { onFloor } from "../src/render/hd2d/placed.js";
import PLACEMENTS from "../src/content/scene_placements/inkcourt.js";
import { nextU32 } from "../src/sim/rng.js";
import { sharedContent, emptyRoom, zoneArena, advance, idle } from "./arena.mjs";
import { zoneRoomIds } from "./hd2d_zone_rules.mjs";

const content = sharedContent();
const DATA = { "zone.duskhusk": DUSK, "zone.inkcourt": INK };

/** 這間房照它的場景主題建的地形（同 scenery.js）＋世界。 */
function terrainOf(id, seed = 4100) {
  const world = emptyRoom({ room: id, seed, encounter: "none" });
  return { world, ter: buildTerrain(world.room, world.roomSeed >>> 0, reliefOf(sceneOf(world.room.theme), world.room)) };
}

/**
 * 每一段邊往外 out 單位那一點（從可走格的中心沿 outward 量）的地形高度，照分類分組：{ 分類名: [{ h, low, rise, cap, e }] }。
 */
function samplesByClass(id, out = 2.5) {
  const { world, ter } = terrainOf(id), g = world.room.grid, by = {};
  const at = (x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);
  for (const e of decodeRuns((DUSK.rooms[id] ?? INK.rooms[id]).runs)) {
    const x = (e.c + 0.5) * g.cell + DIRS[e.dir][0] * out, y = (e.r + 0.5) * g.cell + DIRS[e.dir][1] * out, k = at(x, y);
    (by[CLASSES[e.cls]] ??= []).push({ h: ter.heightAt(x, y), low: ter.low[k], mat: ter.mat[k], rise: ter.rise[k], cap: ter.cap[k], dist: ter.dist[k], e });
  }
  return by;
}
const share = (list, f) => list.filter(f).length / Math.max(1, list.length);

export default {
  "資料：暮穗林、靛痕庭每一間房（房間池＋首領前廳）都有逐邊分類，每一段都在模擬可走格的邊上，數量對得上補充包": (t) => {
    for (const [zoneId, data] of Object.entries(DATA)) {
      const ids = zoneRoomIds(zoneId, content);
      t.ok(ids.length >= 25, `${zoneId}：${ids.length} 間`);
      t.ok(ids.some((id) => id.endsWith("a")), `${zoneId}：有首領前廳`);
      for (const id of ids) {
        const entry = data.rooms[id];
        if (!entry) { t.ok(false, `${zoneId}：${id} 沒有資料`); continue; }
        const g = emptyRoom({ room: id, seed: 1, encounter: "none" }).room.grid;
        const edges = decodeRuns(entry.runs);
        t.eq(edges.length, entry.n, `${id}：解出來的邊數`);
        const walk = (c, r) => c >= 0 && r >= 0 && c < g.cols && r < g.rows && g.walk[r * g.cols + c] === 1;
        const bad = edges.filter((e) => !walk(e.c, e.r) || walk(e.c + DIRS[e.dir][0], e.r + DIRS[e.dir][1]));
        t.ok(!bad.length, `${id}：${bad.length} 段不在可走格的邊上（例：${JSON.stringify(bad[0])}）`);
        const counts = {};
        for (const e of edges) counts[CLASSES[e.cls]] = (counts[CLASSES[e.cls]] ?? 0) + 1;
        t.eq(JSON.stringify(Object.entries(counts).sort()), JSON.stringify(Object.entries(entry.counts).sort()), `${id}：分類數量照補充包（含覆寫）`);
      }
    }
  },

  "資料：往下的崖記著落差，「內側也量到同一個低的面」的另外標出來（證據比較弱，主題可以選照沒判定處理）": (t) => {
    const e = decodeRuns(DUSK.rooms["room.spec_0156"].runs).filter((x) => x.cls === CLS.downward_cliff);
    t.ok(e.length > 200, `0156 往下的崖 ${e.length} 段`);
    t.ok(e.every((x) => x.p > 0), "每一段都有落差");
    t.ok(e.filter((x) => x.f & FLAG_BASE).length > e.length * 0.5, "大多數是內側也量到同一個低的面（基準面）");
    t.ok(e.some((x) => !(x.f & FLAG_BASE)), "也有真的落差");
  },

  "地形照分類（SURFACE_RULES.md）：往上的牆高起來、往下的崖照落差往下、沒支撐的邊＝墨池、低障礙一階、同高不可走是平的": (t) => {
    const dusk = samplesByClass("room.spec_0156");
    const down = dusk.downward_cliff.filter((s) => s.dist > 2.2);
    t.ok(share(down, (s) => s.h <= -0.8) >= 0.9, `暮穗林 0156 往下的崖外面低於地板 0.8：${Math.round(share(down, (s) => s.h <= -0.8) * 100)}%`);
    const up = dusk.upward_wall.filter((s) => s.rise && s.cap >= 2.4 && s.dist > 2.2);
    t.ok(up.length > 0 && share(up, (s) => s.h >= 1.6) >= 0.8, `暮穗林 0156 往上的牆外面高到 1.6：${Math.round(share(up, (s) => s.h >= 1.6) * 100)}%（${up.length} 處）`);

    const ink = samplesByClass("room.spec_0005");
    const open = ink.unsupported_edge.filter((s) => s.dist > 2.2);
    t.ok(share(open, (s) => s.low === 1) >= 0.85, `靛痕庭 0005 沒支撐的邊外面是墨池：${Math.round(share(open, (s) => s.low === 1) * 100)}%`);
    const inkUp = ink.upward_wall.filter((s) => s.rise && s.cap >= 2.4 && s.dist > 2.2);
    t.ok(inkUp.length > 0 && share(inkUp, (s) => s.h >= 1.6) >= 0.8, `靛痕庭 0005 往上的牆：${Math.round(share(inkUp, (s) => s.h >= 1.6) * 100)}%（${inkUp.length} 處）`);
    const near = ["room.spec_0005", "room.spec_0009", "room.spec_0004", "room.spec_0016"].map((id) => samplesByClass(id, 2.25));
    const rim = near.flatMap((b) => b.low_obstacle ?? []).filter((s) => s.dist > 2 && !s.low); // 橋邊的欄杆（橋兩邊是墨池，決定 26）不算
    t.ok(rim.length > 0 && share(rim, (s) => s.h >= 0.4 && s.h <= 1.7) >= 0.7, `靛痕庭 低障礙是一階矮岩緣：${Math.round(share(rim, (s) => s.h >= 0.4 && s.h <= 1.7) * 100)}%（${rim.length} 處）`);
    const flat = near.flatMap((b) => b.flat_nonwalkable ?? []).filter((s) => s.dist > 2 && !s.mat); // 規格的大石壓在上面的不算
    t.ok(flat.length > 0 && share(flat, (s) => Math.abs(s.h) < 0.05) >= 0.7, `靛痕庭 同高不可走是平的：${Math.round(share(flat, (s) => Math.abs(s.h) < 0.05) * 100)}%（${flat.length} 處）`);
  },

  "沒判定的邊照使用者的決定 24–26（不是補充包的低岩緣）：非鏡頭那一側高起來、鏡頭那一側往下塞量體": (t) => {
    let up = [], cam = [];
    for (const id of ["room.spec_0005", "room.spec_0009", "room.spec_0183", "room.spec_0013", "room.spec_0003", "room.spec_0016", "room.spec_0021"]) {
      const s = samplesByClass(id).unresolved ?? [];
      up = up.concat(s.filter((q) => q.rise && q.cap >= 2.4 && q.dist > 2.2 && !q.low)); // 橋兩邊的墨池（決定 26 的落差跡象）不算
      cam = cam.concat(s.filter((q) => !q.rise && q.dist > 2.2 && !q.low));
    }
    t.ok(up.length >= 12 && share(up, (s) => s.h >= 1.2) >= 0.7, `非鏡頭那一側高起來：${Math.round(share(up, (s) => s.h >= 1.2) * 100)}%（${up.length} 處）`);
    const sunk = (s) => s.h < -0.3 || (s.mat && s.h < 0); // 往下，或架子上頂端接近地板的岩塊（決定 25）
    t.ok(cam.length > 5 && share(cam, sunk) >= 0.8, `鏡頭那一側往下：${Math.round(share(cam, sunk) * 100)}%（${cam.length} 處）`);
  },

  "橋畫出來：可走的橋＝橋面貼著地板、兩側欄杆、橋墩往下到墨池的水面；不在可走格上的拱橋另一層、切在視線上限以下": (t) => {
    const near = (b, o) => Math.hypot(b.x - o.x, b.y - o.y) < 0.05;
    const world = emptyRoom({ room: "room.spec_0005", seed: 4100, encounter: "none" }), sc = buildScenery(world, { atlas: createAtlas() }), ter = sc.terrain;
    const bridges = PLACEMENTS["0005"].filter((o) => o.k === "bridge");
    t.ok(bridges.length >= 9, `0005 的橋 ${bridges.length} 段`);
    for (const o of bridges) {
      const deck = sc.structures.find((b) => b.mat === MATS.deck && (near(b, o) || near({ x: b.cx, y: b.cy }, o)));
      t.ok(deck, `0005 橋 (${o.x}, ${o.y}) 有橋面`);
      if (onFloor(ter, o.x, o.y)) t.ok(Math.abs(deck.z1 - 0.06) < 1e-6, `可走的橋面貼著地板（${deck.z1}）`);
    }
    const rails = sc.structures.filter((b) => b.mat === MATS.wood && b.z0 >= 0 && b.z1 >= 0.6);
    t.ok(rails.length >= bridges.length * 2, `欄杆與欄杆柱 ${rails.length} 個`);
    const piers = sc.structures.filter((b) => b.shadeLow && b.z0 < -1.4);
    t.ok(piers.length >= 4, `橋墩往下到水面 ${piers.length} 個`);

    const w7 = emptyRoom({ room: "room.spec_0007", seed: 4100, encounter: "none" }), s7 = buildScenery(w7, { atlas: createAtlas() }), t7 = s7.terrain;
    const arch = PLACEMENTS["0007"].filter((o) => o.k === "bridge" && o.h > 3).map((o) => s7.structures.find((b) => b.mat === MATS.deck && near(b, o))).filter(Boolean);
    t.ok(arch.length >= 3, `0007 墨池上的拱橋 ${arch.length} 段`);
    for (const b of arch) {
      const k = Math.round((b.y - t7.y0) / t7.cell) * t7.cols + Math.round((b.x - t7.x0) / t7.cell);
      t.ok(b.z1 > 0.15, `拱橋的橋面在地板以上（${b.z1.toFixed(2)}）`);
      if (!t7.rise[k]) t.ok(b.z1 <= Math.max(0.2, t7.cap[k]) + 1e-6, `鏡頭那一側切在視線上限以下（${b.z1.toFixed(2)} ≤ ${t7.cap[k].toFixed(2)}）`);
    }
  },

  "階梯畫出來：首領前廳可走的階梯是平的踏面邊（模擬沒有坡）；首領房外面的階梯一階一階往下": (t) => {
    const ante = buildScenery(emptyRoom({ room: "room.spec_0183a", seed: 4100, encounter: "none" }), { atlas: createAtlas() });
    const flat = ante.structures.filter((b) => b.mat === MATS.step || b.mat === MATS.stone);
    t.ok(flat.length >= 9, `前廳的踏面 ${flat.length} 條`);
    t.ok(flat.every((b) => b.z1 <= 0.03 && b.z0 >= -0.03), "前廳的階梯貼著地板");
    const boss = buildScenery(emptyRoom({ room: "room.spec_0183", seed: 4100, encounter: "none" }), { atlas: createAtlas() });
    const steps = boss.structures.filter((b) => b.mat === MATS.step);
    t.ok(steps.length >= 3, `首領房外面的階梯 ${steps.length} 階`);
    const tops = [...new Set(steps.map((b) => b.z1.toFixed(3)))];
    t.ok(tops.length >= 3 && steps.every((b) => b.z1 <= 0), `一階一階往下（${tops.join("、")}）`);
  },

  "建景物只改畫面：同一間房建景物前後，模擬的世界（可走格、碰撞、門、出口、出生點、亂數）一個位元組都不變（補充包 ACCEPTANCE 第 2、7 條）": (t) => {
    const snap = (w) => JSON.stringify({ rng: w.rng, walk: [...w.room.grid.walk], room: { ...w.room, grid: undefined }, hero: [w.hero.x, w.hero.y], tick: w.tick });
    for (const id of ["room.spec_0156", "room.spec_0005", "room.spec_0183", "room.spec_0183a"]) {
      const w = emptyRoom({ room: id, seed: 4321, encounter: "none" }), before = snap(w), r0 = nextU32(w.rng);
      const w2 = emptyRoom({ room: id, seed: 4321, encounter: "none" });
      const sc = buildScenery(w2, { atlas: createAtlas() });
      t.ok(sc.terrain && sc.trees.length > 0, `${id} 建得出景物`);
      t.eq(snap(w2), before, `${id}：建景物前後的世界一樣`);
      t.eq(nextU32(w2.rng), r0, `${id}：模擬的亂數沒被動到`);
    }
    // 同一個種子跑一段戰鬥：中間建一次景物，結果跟沒建一樣
    const run = (build) => { const w = zoneArena("zone.inkcourt", { room: "room.spec_0009", seed: 77 }); if (build) buildScenery(w, { atlas: createAtlas() }); advance(w, 240, () => idle({ mx: 0.5, ax: w.hero.x + 3, ay: w.hero.y })); return JSON.stringify({ hero: [w.hero.x, w.hero.y, w.hero.hp], foes: w.entities.map((e) => [e.id, e.x, e.y, e.hp]), r: nextU32(w.rng) }); };
    t.eq(run(true), run(false), "同一個種子、同樣的輸入：建不建景物結果一樣");
  },
};
