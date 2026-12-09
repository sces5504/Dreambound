// HD-2D 地形補充包 V2 的逐邊表面分類（issue #63；施工筆記 docs/hd2d/R2_SURFACE_CLASSES.md）（各項見下面的規則與細節）。
// 紅燈時：訊息寫哪一間房、哪一段邊或哪一個構件。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「tests/hd2d_surfaces.test.mjs」。

import { CLASSES, CLS, DIRS, decodeRuns, FLAG_BASE } from "../src/render/hd2d/surface_codec.js";
import DUSK from "../src/content/scene_surfaces/duskhusk.js";
import INK from "../src/content/scene_surfaces/inkcourt.js";
import { buildTerrain } from "../src/render/hd2d/terrain.js";
import { sceneOf, reliefOf } from "../src/render/hd2d/scene_theme.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { MATS, structurePixel } from "../src/render/hd2d/structures.js";
import { onFloor } from "../src/render/hd2d/placed.js";
import { vertexAt } from "../src/render/hd2d/relief_kit.js";
import { SURF } from "../src/render/hd2d/surface_field.js";
import PLACEMENTS from "../src/content/scene_placements/inkcourt.js";
import { nextU32 } from "../src/sim/rng.js";
import { sharedContent, emptyRoom, zoneArena, advance, idle } from "./arena.mjs";
import { zoneRoomIds, zoneScenery } from "./hd2d_zone_rules.mjs";
import { INK_SCENE } from "../src/render/zone_packs/zone_ink_scene.js";

const content = sharedContent();
const DATA = { "zone.duskhusk": DUSK, "zone.inkcourt": INK };
/** 八區的逐邊分類檔名（src/content/scene_surfaces/<檔名>.js）。 */
const ALL_SURFACES = { "zone.duskhusk": "duskhusk", "zone.inkcourt": "inkcourt", "zone.darkcave": "darkcave", "zone.kilnridge": "kilnridge", "zone.frostflint": "frostflint", "zone.windmast": "windmast", "zone.hushbell": "hushbell", "zone.pivotlight": "pivotlight" };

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
  const at = (x, y) => vertexAt(ter, x, y);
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

  "往上的牆的崖面在補充包量到的實際牆面（sampledFaceAnchor，p）：牆面離格邊遠的，格邊到牆面之間是平的、過了牆面才升高（SURFACE_RULES「牆面真正在哪裡」；審查修正 R9 #3）": async (t) => {
    let far = 0;
    const bad = [];
    for (const [zoneId, file] of Object.entries(ALL_SURFACES)) {
      const data = (await import(`../src/content/scene_surfaces/${file}.js`)).default;
      for (const id of zoneRoomIds(zoneId)) {
        const sf = data.rooms[id];
        if (!sf) continue;
        const edges = decodeRuns(sf.runs), pAt = new Map(edges.map((e) => [`${e.dir}|${e.c}|${e.r}`, e.cls === CLS.upward_wall ? e.p : -1]));
        // 牆面離格邊 ≥ 2 單位、前後各兩條邊也是（不是轉角、最近的邊就是這一段）
        const picks = edges.filter((e) => e.cls === CLS.upward_wall && e.p >= 200 && [-2, -1, 1, 2].every((k) => (pAt.get(`${e.dir}|${e.c + (e.dir % 2 === 0 ? k : 0)}|${e.r + (e.dir % 2 === 0 ? 0 : k)}`) ?? -1) >= 175));
        if (!picks.length) continue;
        const { world, ter } = terrainOf(id), g = world.room.grid;
        for (const e of picks) {
          const off = e.p / 100, [ox, oy] = DIRS[e.dir], cx = (e.c + 0.5) * g.cell, cy = (e.r + 0.5) * g.cell;
          const at = (u) => ({ x: cx + ox * (g.cell / 2 + u), y: cy + oy * (g.cell / 2 + u) });
          const inStrip = at(Math.max(1.4, Math.min(off, 3.2) - 0.5)), past = at(Math.min(off, 3.2) + 1.2), ks = vertexAt(ter, inStrip.x, inStrip.y), kp = vertexAt(ter, past.x, past.y);
          if (ter.surf[ks] !== SURF.UP || ter.surf[kp] !== SURF.UP || ter.mat[ks] || ter.mat[kp]) continue; // 那一點不是這一段的牆（被別的分類、大石蓋過）就不算
          far++;
          const hs = ter.heightAt(inStrip.x, inStrip.y), hp = ter.heightAt(past.x, past.y);
          if (hs > 0.3 || hp < 0.8) bad.push(`${id} 邊 (${e.c}, ${e.r}) 方向 ${e.dir}、牆面在格邊外 ${off}：牆面前 ${hs.toFixed(2)}、牆面後 ${hp.toFixed(2)}`);
        }
      }
    }
    t.ok(far >= 12, `取樣到 ${far} 條牆面離格邊遠的往上的牆`);
    t.ok(bad.length <= far * 0.1, `${bad.length}/${far} 條的牆沒在實際牆面：\n    ${bad.slice(0, 8).join("\n    ")}`);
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

  "橋的扶手看得出來：扶手用亮一階的木頭（MATS.rail），從上面看跟橋面分得開（平均亮度高一截）；每段有欄杆的橋兩側都有扶手（審查修正 R9 #7，0008 的橋只看到橋面）": (t) => {
    const lum = (m) => { let s = 0; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const c = structurePixel(INK_SCENE.structureColors, m, x, y); s += 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; } return s / 4096; };
    t.ok(MATS.rail != null, "有扶手的材質");
    t.ok(lum(MATS.rail) > lum(MATS.deck) * 1.25, `扶手 ${lum(MATS.rail).toFixed(1)}、橋面 ${lum(MATS.deck).toFixed(1)}`);
    const sc = zoneScenery("room.spec_0008", 4100).sc, rails = sc.structures.filter((b) => b.mat === MATS.rail);
    const railed = PLACEMENTS["0008"].filter((o) => o.k === "bridge" && o.h >= 0.5);
    t.ok(rails.length >= railed.length * 2 - 2, `0008 扶手 ${rails.length} 條（有欄杆的橋 ${railed.length} 段）`);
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

  "建景物只改畫面：同一個種子、同樣的輸入跑一段戰鬥，中間建一次景物結果跟沒建一樣（補充包 ACCEPTANCE 第 2、7 條；每一區、每間房建景物前後世界不變的檢查在共用規則 tests/hd2d_zone_rules.mjs，八區＋五間特殊首領房都跑）": (t) => {
    // 同一個種子跑一段戰鬥：中間建一次景物，結果跟沒建一樣
    const run = (build) => { const w = zoneArena("zone.inkcourt", { room: "room.spec_0009", seed: 77 }); if (build) buildScenery(w, { atlas: createAtlas() }); advance(w, 240, () => idle({ mx: 0.5, ax: w.hero.x + 3, ay: w.hero.y })); return JSON.stringify({ hero: [w.hero.x, w.hero.y, w.hero.hp], foes: w.entities.map((e) => [e.id, e.x, e.y, e.hp]), r: nextU32(w.rng) }); };
    t.eq(run(true), run(false), "同一個種子、同樣的輸入：建不建景物結果一樣");
  },
};
