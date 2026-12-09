// 熔脊（Zone_LavaLand，主題 "lavaland"）的 HD-2D 場景主題（issue #41）：玄武岩的火山脊。
//   景物：先照規格包碰撞物件的擺放資料放（src/content/scene_placements/kilnridge.js：大片的玄武岩堆、玄武岩尖柱、燒焦的枯樹、焦枯的火棘叢、商人房的木桶木箱），
//         再在土坡與中間的土丘上補滿一層（玄武岩塊、尖柱、偶爾一棵枯樹；避開已經放了東西的地方）。
//         規格包的岩堆很大（SlicedRocksGath_B8 約 38×18 單位）：佔地切成 3.2 單位見方的幾塊（tiled），每塊一顆石頭、大約五塊一塊換成尖柱（不切的話只有南緣一排、後面一片空）。
//         熔溝底（腳底高度 < −1）的規格物件不放（被霧糊成浮在熔岩上的灰團）。
//   規格的地標（zone_briefs.json zone.0001）：起點房出生點旁的冷灰舊窯、商人房商人旁的鐵鉤燈箱（發暖光）、首領房圍著場地一圈低矮的破爐環（斷續；南邊鏡頭那一段不放）；
//         地標先放，旁邊（佔地 2.2 單位內）的規格岩石、尖柱、枯樹讓開（不然藏在石頭後面）。
//   地形貼圖：土坡＝暗玄武岩夾灰燼、偶爾一道細橙裂紋；斷崖＝熔溝（冷卻的黑殼、壓低亮度的暗橙熔流，邊上一點暖色）；外圍深處更暗。
//   地面小物：焦枯草叢（舊畫面主題的顏色）＋地板外那一圈的玄武岩小石。光：鐵鉤燈箱；霧＝壓暗的暖灰。
// 呼叫者：zone_lavaland.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md。

import { hash2, valueNoise, createVisualRng } from "../pixel.js";
import { placeObjects } from "../hd2d/placed.js";
import { fillScenery } from "../hd2d/scenery_fill.js";
import { paintRock } from "../sprites/scenery_kit.js";
import { paintColdKiln, paintHookLantern, paintFurnaceSegment } from "./zone_lavaland_theme.js";
import { paintSpire, paintDeadTree, paintEmberShrub, paintBarrel, paintCrate, paintPebble, padded, KR_KIT } from "./zone_lavaland_scene_sprites.js";
import PLACEMENTS from "../../content/scene_placements/kilnridge.js";
import { PITCH } from "../hd2d/camera.js";

/** 掛在高處的東西（底部離地板超過這個高度的石筍）：俯視的新畫面沒有洞頂，不畫（同礦潮穴）。 */
const HANGING_B = 2.5;
/** 大的岩堆切成幾塊的大小（單位）。 */
const TILE = 3.2;
/** 離地板超過這個距離的岩堆切塊只留一部分。 */
const DEEP = 5;
/** 地標（破爐環的每一段、舊窯、燈箱）離規格物件的佔地不到這麼遠，那個物件就不放。 */
const CLEAR = 2.2;
const LANTERN_LIGHT = { r: 3, color: [1, 0.66, 0.36], intensity: 0.6, lift: 2.2 };

const ROCK = { kind: "rock", key: "kr|rock", paint: (w, h, v) => paintRock(w, h, v, KR_KIT), maxPiece: TILE, minW: 0.8, maxW: 3.6, minH: 0.6, maxH: 2.6, top: 0.5 };
const SMALL_ROCK = { ...ROCK, maxW: 2.6, maxH: 2 };
const SPIRE = { kind: "spire", key: "kr|spire", paint: (w, h, v) => paintSpire(w, h, v), maxPiece: 3, minW: 0.8, maxW: 3, minH: 1.2, maxH: 4.5, top: 0.2, center: true };
const DEAD_TREE = { kind: "tree", key: "kr|deadtree", paint: (w, h, v) => paintDeadTree(w, h, v), maxPiece: 99, minW: 2.5, maxW: 4.5, minH: 3.5, maxH: 6, top: 0.1, center: true };
const SHRUB = { kind: "shrub", key: "kr|shrub", paint: (w, h, v) => paintEmberShrub(w, h, v), maxPiece: 99, minW: 1.5, maxW: 3.2, minH: 1.4, maxH: 2.6, top: 0.2, center: true };

/** 地標旁邊要讓開的（自然的大東西）。 */
const NATURAL = new Set([ROCK, SMALL_ROCK, SPIRE, DEAD_TREE, SHRUB]);
/** (x, y) 離物件 o 的佔地不到 margin 單位嗎（佔地照自己的方向）。 */
function near(o, x, y, margin) {
  const ux = Math.cos(o.a), uy = Math.sin(o.a), dx = x - o.x, dy = y - o.y;
  return Math.abs(dx * ux + dy * uy) <= o.w / 2 + margin && Math.abs(-dx * uy + dy * ux) <= o.d / 2 + margin;
}

/** 擺放資料的一個物件 → 怎麼畫（placed.js 的 look；null＝不畫）。 */
function look(o) {
  if (o.k === "bridge" || o.k === "stairs") return null;
  if (o.h < 0.5) return null; // 平貼在地上的碎石（lava_s_rock_*）、矮凳
  const name = o.n;
  if (o.as === "spire" || o.k === "stalactite") return o.b > HANGING_B ? null : SPIRE; // as＝岩堆切塊時換成尖柱的那幾塊（tiled）
  if (o.k === "tree" || /^SM_DT\d/i.test(name)) return DEAD_TREE; // TRUNK、PT_Fruit_Tree_01_dead、SM_DT5／DT9（枯樹，跟 TRUNK 擺在同幾間房）
  if (o.k === "bush") return SHRUB; // Plant
  if (o.k === "structure") {
    if (/barrel/i.test(name)) return { kind: "barrel", key: "kr|barrel", paint: (w, h) => paintBarrel(w, h), variants: 1, maxPiece: 1.2, minW: 0.6, maxW: 1.2, minH: 0.7, maxH: 1.3, top: 0.3, center: true };
    if (/crate|wagon/i.test(name)) return { kind: "crate", key: "kr|crate", paint: (w, h) => paintCrate(w, h), variants: 1, maxPiece: 1.5, minW: 0.8, maxW: 1.5, minH: 0.6, maxH: 1.3, top: 0.35, center: true };
    return null;
  }
  if (name === "7") return SMALL_ROCK; // 只有編號的小物件（2 單位見方、1–2.5 高，擺在火棘叢旁）：畫成小石頭
  if (o.k === "rock" || o.k === "wall" || o.k === "cliff") return ROCK;
  return null; // other：Distortion（熔溝上的熱氣扭曲體積）…
}

/**
 * 大的佔地切成 TILE 見方的幾塊（沿佔地自己的方向），每塊高度照雜湊抖一點：一大片岩堆變成一叢高低不一的石頭。
 * 為了不變成一整片一樣的石頭：五塊裡大約一塊畫成玄武岩尖柱；離地板超過 DEEP 單位的塊只留四成（其餘交給補滿：尖柱、岩塊、枯樹混著種，也比較省）。
 */
function tiled(objects, ter) {
  const out = [];
  for (const o of objects) {
    if (look(o) !== ROCK || (o.w <= TILE * 1.2 && o.d <= TILE * 1.2)) { out.push(o); continue; }
    const nx = Math.ceil(o.w / TILE), ny = Math.ceil(o.d / TILE), ux = Math.cos(o.a), uy = Math.sin(o.a);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const s = ((i + 0.5) / nx - 0.5) * o.w, t = ((j + 0.5) / ny - 0.5) * o.d;
      const x = o.x + ux * s - uy * t, y = o.y + uy * s + ux * t, hx = Math.round(x * 4), hy = Math.round(y * 4);
      const c = Math.round((x - ter.x0) / ter.cell), r = Math.round((y - ter.y0) / ter.cell);
      const dist = c >= 0 && r >= 0 && c < ter.cols && r < ter.rows ? ter.dist[r * ter.cols + c] : Infinity;
      if (dist > DEEP && hash2(hx, hy, 143) > 0.4) continue;
      const h = Math.max(0.6, o.h * (0.35 + hash2(hx, hy, 141) * 0.65));
      out.push(hash2(hx, hy, 142) < 0.2 ? { ...o, x, y, w: TILE * 0.7, d: TILE * 0.7, h: Math.max(2, h), as: "spire" } : { ...o, x, y, w: o.w / nx, d: o.d / ny, h });
    }
  }
  return out;
}

/** 首領房：場地外圍一圈低矮的破爐環（規格「首領房用低矮破爐環」）——站在土坡上、離可走格 1.8–4 單位，每 4 段缺一段；南邊那一段（鏡頭那一側、入口走道）不放。 */
function furnaceRing(ctx) {
  const { room, terrain: ter } = ctx;
  const arena = room.layout?.arena; // 原版佈局的首領場地 { at: [x, y], r }（熔脊的 r＝23）
  if (room.type !== "boss" || !arena) return [];
  const [cx, cy] = arena.at, out = [];
  const R = arena.r ?? Math.min(room.w, room.h) * 0.4;
  for (let i = 0; i < 32; i++) {
    if (i % 4 === 3) continue; // 斷續
    const a = (i / 32) * Math.PI * 2;
    if (Math.sin(a) > 0.45) continue; // 南邊那一段不放
    for (let r = R * 0.6; r < R * 1.6; r += 0.5) { // 從場地往外找第一個「土坡上、離地板夠遠」的點
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      const c = Math.round((x - ter.x0) / ter.cell), rr = Math.round((y - ter.y0) / ter.cell), k = rr * ter.cols + c;
      if (k < 0 || k >= ter.dist.length || !ter.rise[k] || ter.dist[k] < 1.8) continue;
      if (ter.dist[k] > 4) break;
      out.push({ k: "furnace", n: "FurnaceSegment", v: i % 3, x, y, w: 3.4, d: 0.9, a: 0, h: 1.4, b: 0 });
      break;
    }
  }
  return out;
}
const FURNACE = [0, 1, 2].map((v) => ({ kind: "furnace", fixed: { key: `kr|furnace|${v}`, paint: () => padded(paintFurnaceSegment({ w: 3.4, h: 0.9, variant: v })) } }));

/** 地標放在 (ax, ay) 附近：最近的「土坡上、離地板 lo–hi 單位」的點（北邊優先：南邊是鏡頭那一側，算遠一點）。 */
function nearSlope(ter, ax, ay, lo, hi) {
  let best = null;
  for (let k = 0; k < ter.dist.length; k++) {
    if (!ter.rise[k] || ter.dist[k] < lo || ter.dist[k] > hi) continue;
    const x = ter.x0 + (k % ter.cols) * ter.cell, y = ter.y0 + Math.floor(k / ter.cols) * ter.cell;
    const d = Math.hypot(x - ax, (y - ay) * (y > ay ? 2 : 1));
    if (!best || d < best.d) best = { x, y, d };
  }
  return best;
}
/** 起點房的冷灰舊窯（出生點旁）、商人房的鐵鉤燈箱（商人站在 room.altar，src/run/session.js 的 loot.merchant）。 */
function landmarks(ctx) {
  const { room, terrain: ter } = ctx;
  if (room.type === "rest" && room.heroSpawn && !room.specRoom?.endsWith("a")) {
    const p = nearSlope(ter, room.heroSpawn.x, room.heroSpawn.y, 2.2, 3.5);
    if (p) return [{ k: "kiln", n: "ColdKiln", x: p.x, y: p.y, w: 2.6, d: 1.6, a: 0, h: 2.4, b: 0 }];
  }
  if (room.type === "merchant" && room.altar) {
    const p = nearSlope(ter, room.altar.x, room.altar.y, 1.2, 2.5);
    if (p) return [{ k: "lantern", n: "HookLantern", x: p.x, y: p.y, w: 1, d: 0.6, a: 0, h: 3.2, b: 0 }];
  }
  return [];
}
const KILN = { kind: "kiln", fixed: { key: "kr|coldkiln", paint: () => padded(paintColdKiln({ w: 2.6, h: 1.4 })) } };
const LANTERN = { kind: "lantern", fixed: { key: "kr|hooklantern", paint: () => paintHookLantern() }, light: LANTERN_LIGHT };

/** 補滿用的立牌（照雜湊平均挑：玄武岩塊與尖柱多、枯樹少）。 */
const FILL = [
  ...[[40, 32, 0], [56, 40, 1], [28, 24, 2], [44, 36, 3]].map(([w, h, v]) => ({ key: `kr|rock|${w}x${h}|${v}`, paint: () => paintRock(w, h, v, KR_KIT), kind: "rock" })),
  ...[[24, 56, 0], [16, 40, 1], [32, 64, 2]].map(([w, h, v]) => ({ key: `kr|spire|${w}x${h}|${v}`, paint: () => paintSpire(w, h, v), kind: "spire" })),
  { key: "kr|deadtree|56x80|1", paint: () => paintDeadTree(56, 80, 1), kind: "tree" },
];

/** 地形貼圖（scene_theme.js 的 terrainPixel）：土坡＝暗玄武岩夾灰燼與細橙裂紋；斷崖＝熔溝；外圍深處更暗。T＝zone_lavaland_theme.js 的 lavaland 主題。 */
function terrainPixel(T, kind, x, y) {
  const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "moss") { // 暗玄武岩：主題的石色＋灰燼點＋偶爾一小段細橙裂紋
    const crack = Math.abs(((x * 0.8 + y + hash2(x >> 4, y >> 4, 23) * 26) % 24) - 12) < 0.6 && hash2(x >> 3, y >> 3, 29) > 0.8;
    if (crack) return fine > 0.5 ? [150, 74, 46] : [96, 44, 30];
    if (fine > 0.93) return [92, 82, 84]; // 灰燼
    const b = T.dirt[Math.min(4, Math.floor(n * 2.4 + fine * 0.6))];
    return [b[0] * 0.82, b[1] * 0.82, b[2] * 0.82];
  }
  if (kind === "cliff") { // 熔溝：冷卻的黑殼為主，殼的縫裡彎彎的暗橙熔流（壓低亮度）
    const v = Math.abs(valueNoise(x / 9, y / 5, 37) - 0.5);
    if (v < 0.035) return [176, 78, 32];
    if (v < 0.08) return [112, 40, 20];
    const k = 0.75 + n * 0.25;
    return [30 * k, 20 * k, 20 * k];
  }
  const k = 0.55 + fine * 0.15;
  return [18 * k, 13 * k, 16 * k];
}

/** 玄武岩小石（地面小物）：地板外那一圈平地上，自己的種子（不插進 planGround 那一串）。 */
function pebbles({ seed, terrain: ter, atlas, px: PX }) {
  const { next: rng } = createVisualRng((seed ^ 0x4b17e) >>> 0), out = [];
  const cells = [0, 1, 2].map((v) => atlas.cell(`kr|pebble|${v}`, () => paintPebble(v)));
  const { cell, x0, y0, cols, rows } = ter;
  for (let r = 0; r < rows; r += 2) for (let c = 0; c < cols; c += 2) {
    const k = r * cols + c;
    if (ter.walk[k] || ter.heights[k] !== 0 || ter.dist[k] < 0.6) continue;
    if (rng() > 0.25) continue;
    const x = x0 + c * cell + (rng() - 0.5) * cell, y = y0 + r * cell + (rng() - 0.5) * cell, f = cells[Math.floor(rng() * cells.length)];
    out.push({ id: `pebble:${out.length}`, kind: "pebble", frame: f.key, foot: { x, y }, footH: ter.heightAt(x, y), size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h }, lean: PITCH, sortY: y });
  }
  return out;
}

export const LAVALAND_SCENE = {
  // 給人看的說明（演示頁 /demos/hd2d_zones/ 與截圖集讀；#62）
  about: {
    title: "熔脊",
    text: "玄武岩與熔溝：深色岩堆、尖柱、燒焦的枯樹與火棘叢。鏡頭那一側是冷卻的黑殼，縫裡有彎彎的暗橙熔流，霧帶一點暖色。",
    notes: [
      "很大的岩堆切成一塊塊 3 格寬的石頭，避免看起來像巨大的蛋。",
      "只有商人房的鐵鉤燈箱發光；起點的舊窯是熄的，戰鬥房沒有發光的景物。",
      "首領房外圍一圈破爐環殘段，南邊那一段不放。",
    ],
  },
  plant(ctx) {
    const segs = furnaceRing(ctx), spots = landmarks(ctx);
    const ring = placeObjects(ctx, segs, (o) => FURNACE[o.v], { idPrefix: "furnace" });
    const marks = placeObjects(ctx, spots, (o) => (o.k === "kiln" ? KILN : LANTERN), { idPrefix: "landmark" });
    const mine = [...segs, ...spots];
    const objs = tiled(PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? [], ctx.terrain).filter((o) => !NATURAL.has(look(o)) || !mine.some((s) => near(o, s.x, s.y, CLEAR))); // 地標旁邊的規格岩石、尖柱、枯樹讓開（不然藏在石頭後面；木桶木箱留著）
    const from = ctx.trees.length, placed = placeObjects(ctx, objs, look);
    for (let i = ctx.trees.length - 1; i >= from; i--) if (ctx.trees[i].footH < -1) ctx.trees.splice(i, 1); // 熔溝底不放（規格那幾塊是溝壁，新畫面的斷崖本身就是壁；放在溝底的石頭被霧與景深糊成浮在熔岩上的灰團）
    const avoid = (x, y, half) => placed.avoid(x, y, half) || ring.avoid(x, y, half) || marks.avoid(x, y, half);
    fillScenery(ctx, FILL, { avoid, pit: false }); // 鏡頭那一側是熔溝：不種東西
  },
  terrainPixel,
  clutter: { extra: pebbles }, // 草叢照舊畫面的主題顏色（焦枯草，zone_lavaland_theme.js 的 tufts）
  light: { fog: { color: [0.1, 0.055, 0.042], max: 0.5, belowMax: 0.8 } }, // 霧帶一點暖色：熔溝上的蒸氣（規格「暖色蒸氣只在邊緣，壓低亮度」）
  snapshot: { room: "room.spec_0027", seed: 4141 },
};
