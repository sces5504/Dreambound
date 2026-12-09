// 風桅群島（Zone_Sky，區域檔名 windmast，主題 "sky"）的 HD-2D 場景主題（issue #43）：浮在雲上的島。
//   景物：先照規格包碰撞物件的擺放資料放（src/content/scene_placements/windmast.js：崖岩、大石、拱廊石柱、擋路的球＝星石、貼地的高柱＝立著的石板；浮在半空的碎石、拱頂、月亮不畫），
//         再補滿三層：①離地板近的土坡（灰白島岩、被風吹斜的高地樹、立著的石板、偶爾一根斷桅）②土坡深處的雲堤（舊畫面邊界的雲）③鏡頭那一側往下看的雲海（斷崖底下的雲）；
//         規格的地標：首領房外圍一圈斷桅掛破帆、起點房出生點北邊的短風旗與風燈。
//   地形貼圖：土坡＝青苔夾灰白石板；斷崖＝浮台的岩壁（板岩藍的一層層岩層）；往下的霧是淡藍的天色——看下去是島的岩壁沒進天空與雲裡。
//   地面小物：草叢用舊畫面主題的高地青草（不另給）＋地板外那一圈平地的灰白碎石與帆布屑。光：風燈發暖光；霧＝天空的淡藍。
// 呼叫者：zone_sky.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/E4_WINDMAST.md。

import { hash2, createVisualRng } from "../pixel.js";
import { placeObjects } from "../hd2d/placed.js";
import { fillScenery } from "../hd2d/scenery_fill.js";
import { paintCrag, paintSlab, paintOrb, paintBrokenColumn, paintWindTree, paintSkyMast, paintBossMast, paintStartFlag, paintUnderCloud, paintChip } from "./zone_sky_scene_sprites.js";
import { paintWindLamp } from "./zone_sky_props.js";
import PLACEMENTS from "../../content/scene_placements/windmast.js";
import { PITCH } from "../hd2d/camera.js";

/** 底部離地板超過這個高度的物件＝浮在半空的碎石與拱頂（規格的浮空裝飾）：立牌的腳底一定貼地，畫出來會是插在地上的細長石片，不畫。 */
export const FLOATING_B = 1;
/** 土坡離地板多遠以外改種雲堤（以內是島上的岩石、樹）。 */
export const CLOUD_BANK_DIST = 7;
/** 雲海離地板至少多遠（崖邊先露出一段岩壁，再沒進雲裡）。 */
const UNDER_DIST = 4;

const CRAG = { kind: "rock", key: "sky|crag", paint: (w, h, v) => paintCrag(w, h, v), maxPiece: 3.5, minW: 1, maxW: 3.5, minH: 0.6, maxH: 3, top: 0.45 };
const COLUMN = { kind: "column", key: "sky|column", paint: (w, h, v) => paintBrokenColumn(w, h, v), minW: 0.9, maxW: 1.6, minH: 1.4, maxH: 4, top: 0.15, center: true };

const ORB = { kind: "orb", key: "sky|orb", minW: 0.6, maxW: 2.5, top: 0, center: true };
const OBELISK = { kind: "slab", key: "sky|obelisk", paint: (w, h, v) => paintSlab(w, h, v), variants: 2, minW: 1.2, maxW: 2.2, minH: 2.5, maxH: 4, top: 0.2, center: true };

/** 擺放資料的一個物件 → 怎麼畫（placed.js 的 look；null＝不畫）。 */
function look(o) {
  if (o.h < 0.5 && !/Sphere/.test(o.n)) return null; // 平貼在地上（或整個在地板下）的
  if (o.k === "other") {
    // UniverseSphere／Sphere：擋路的球（導航網格為它挖了洞：地板邊上的缺口、地板中間的小洞），不畫會變成「被看不見的東西擋住」。
    // 畫成貼地的星石，大小照球的直徑（底部高度不管：浮空的球也畫在地上，才蓋得住地板上的洞）。
    if (/Sphere/.test(o.n)) { const d = Math.min(2.5, Math.max(0.6, o.w)); return { ...ORB, minH: d * 0.9, maxH: d * 0.9, paint: (w, h, v) => paintOrb(w, h, v) }; }
    if (/^galaxyProp/.test(o.n) && o.b <= FLOATING_B) return OBELISK; // 貼地的高柱（埋在地下的那截不算）：立著的石板
    return null; // 浮空的 galaxyProp、月亮、扭曲
  }
  if (o.k === "bush") return null; // 31 單位高的藤（碰撞膠囊）
  if (o.b > FLOATING_B) return null; // 浮在半空的碎石、拱頂
  if (o.k === "pillar") return COLUMN; // 拱廊柱（拱已經斷了）、矮柱
  return CRAG; // 崖岩（Cliff_Formation）、大石（Rock_00x）、貼地的碎石
}

// ---------------------------------------------------------------- 補滿

const CRAGS = [[40, 32, 0], [56, 40, 1], [32, 24, 2], [48, 48, 3]].map(([w, h, v]) => ({ key: `sky|crag|${w}x${h}|${v}`, paint: () => paintCrag(w, h, v), kind: "rock" }));
const TREES = [0, 1, 2].map((v) => ({ key: `sky|tree|${v}`, paint: () => paintWindTree(v), kind: "tree" }));
const SLABS = [[16, 32, 0], [24, 24, 1], [16, 40, 2]].map(([w, h, v]) => ({ key: `sky|slab|${w}x${h}|${v}`, paint: () => paintSlab(w, h, v), kind: "slab" }));
const MAST = { key: "sky|mast|0", paint: () => paintSkyMast(0), kind: "mast" };
/** 離地板近的土坡：樹與岩石多、立著的石板少一點、斷桅偶爾。 */
const FILL_NEAR = [CRAGS[0], CRAGS[1], CRAGS[2], ...TREES, ...TREES, ...SLABS, MAST];
/** 首領房不補斷桅（外圍那一圈斷桅是地標，別的斷桅會把它沖淡）。 */
const FILL_NEAR_BOSS = FILL_NEAR.filter((c) => c !== MAST);
/** 土坡深處的雲堤。 */
const FILL_BANK = [36, 42, 48].map((s, v) => ({ key: `sky|bank|${s}|${v}`, paint: () => paintUnderCloud(s, v + 20), kind: "cloud" }));
/** 鏡頭那一側往下看的雲海。 */
const FILL_UNDER = [30, 38, 46].map((s, v) => ({ key: `sky|under|${s}|${v}`, paint: () => paintUnderCloud(s, v + 40), kind: "cloud" }));

const vertex = (ter, x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);

// ---------------------------------------------------------------- 規格的地標

/** 首領房：場地外圍一圈斷桅（規格「首領房環繞斷桅」）；站在已經升高的土坡上、離可走格 1.6–4 單位，每 4 根缺 1 根（南邊鏡頭那一側沒有土坡，自然缺）。 */
function bossMasts(ctx) {
  const { room, terrain: ter } = ctx;
  const arena = room.layout?.arena;
  if (room.type !== "boss" || !arena) return [];
  const [cx, cy] = arena.at, out = [];
  const R = arena.r ?? Math.min(room.w, room.h) * 0.4;
  for (let i = 0; i < 20; i++) {
    if (i % 4 === 3) continue;
    const a = (i / 20) * Math.PI * 2;
    for (let r = R * 0.6; r < R * 1.8; r += 0.5) {
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, k = vertex(ter, x, y);
      if (k < 0 || k >= ter.dist.length || !ter.rise[k] || ter.dist[k] < 1.6 || ter.heightAt(x, y) < 0.3) continue;
      if (ter.dist[k] > 4) break;
      out.push({ k: "mast", n: "BrokenMast", x, y, w: 1, d: 1, a: 0, h: 5, b: 0 });
      break;
    }
  }
  return out;
}
const BOSS_MAST = { kind: "mast", fixed: { key: "sky|bossmast", paint: () => paintBossMast(0) } };

/** 起點房：英雄出生點北邊的短風旗與一盞風燈（規格「起點繫短風旗」）：離出生點最近的「已經升高的土坡、離地板 1.2–2.6 單位」的點（北邊優先）。 */
function startFlag(ctx) {
  const { room, terrain: ter } = ctx;
  if (room.type !== "rest" || !room.heroSpawn || room.specRoom?.endsWith("a")) return [];
  let best = null;
  for (let k = 0; k < ter.dist.length; k++) {
    if (!ter.rise[k] || ter.dist[k] < 1.2 || ter.dist[k] > 2.6) continue;
    const x = ter.x0 + (k % ter.cols) * ter.cell, y = ter.y0 + Math.floor(k / ter.cols) * ter.cell;
    if (ter.heightAt(x, y) < 0.3 || ter.heightAt(x, y + 0.5) < 0.3 || ter.heightAt(x - 1.2, y) < 0.3) continue;
    const d = Math.hypot((x - room.heroSpawn.x) * 1.4, (y - room.heroSpawn.y) * (y > room.heroSpawn.y ? 2 : 1));
    if (!best || d < best.d) best = { x, y, d };
  }
  if (!best) return [];
  return [
    { k: "flag", n: "WindFlag", x: best.x, y: best.y, w: 1, d: 1, a: 0, h: 2.2, b: 0 },
    { k: "lamp", n: "WindLamp", x: best.x - 1.2, y: best.y + 0.2, w: 1, d: 1, a: 0, h: 2, b: 0 },
  ];
}
const LAMP_LIGHT = { r: 3, color: [1, 0.82, 0.5], intensity: 0.5, lift: 1.6 };
const FLAG = { kind: "flag", fixed: { key: "sky|flag", paint: () => paintStartFlag(1) } };
const LAMP = { kind: "lamp", fixed: { key: "sky|lamp", paint: () => paintWindLamp() }, light: LAMP_LIGHT };

// ---------------------------------------------------------------- 地形與地面小物

/** 地形貼圖（scene_theme.js 的 terrainPixel）：土坡＝青苔夾灰白石板；斷崖＝浮台的岩壁（板岩藍的岩層）；外圍深處＝暗的天色。T＝zone_sky_props.js 的 sky 主題。 */
function terrainPixel(T, kind, x, y) {
  const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "moss") { // 青苔夾一塊塊錯開的灰白石板（8 像素一排、每排錯開；石板之間是苔的接縫，有的石板整塊被苔蓋住）
    const row = y >> 3, off = (row * 7) & 15, col = ((x + off) & 63) >> 4;
    const slab = hash2(col, row, 17) > 0.58, seam = ((x + off) & 15) === 0 || (y & 7) === 0;
    if (slab && !seam) { const k = 0.9 + fine * 0.1 - (hash2(col, row, 21) > 0.7 ? 0.08 : 0); return [86 * k, 98 * k, 98 * k]; }
    const k = 0.8 + n * 0.16 + fine * 0.08 - (seam && slab ? 0.12 : 0);
    return [50 * k, 72 * k, 60 * k];
  }
  if (kind === "cliff") { // 浮台的岩壁：橫的一層層岩層（亮暗交替、帶一點起伏），偶爾一道直的裂縫
    const band = ((y + Math.round(hash2(x >> 3, 1, 19) * 3)) >> 2) % 3;
    const crack = hash2(x >> 1, y >> 4, 23) > 0.93;
    if (crack) return [26, 32, 48];
    const k = (band === 0 ? 1.18 : band === 1 ? 1 : 0.84) * (0.88 + fine * 0.12);
    return [50 * k, 62 * k, 86 * k];
  }
  const k = 0.7 + fine * 0.15;
  return [40 * k, 52 * k, 72 * k];
}

/** 灰白碎石與帆布屑（地面小物）：地板外那一圈平地上，自己的種子（不插進 planGround 那一串）。 */
function chips({ seed, terrain: ter, atlas, px: PX }) {
  const { next: rng } = createVisualRng((seed ^ 0x3c1a7) >>> 0), out = [];
  const cells = [0, 1, 2].map((v) => atlas.cell(`sky|chip|${v}`, () => paintChip(v)));
  const { cell, x0, y0, cols, rows } = ter;
  for (let r = 0; r < rows; r += 2) for (let c = 0; c < cols; c += 2) {
    const k = r * cols + c;
    if (ter.walk[k] || ter.heights[k] !== 0 || ter.dist[k] < 0.6) continue;
    if (rng() > 0.18) continue;
    const x = x0 + c * cell + (rng() - 0.5) * cell, y = y0 + r * cell + (rng() - 0.5) * cell, f = cells[rng() < 0.2 ? 2 : Math.floor(rng() * 2)];
    out.push({ id: `chip:${out.length}`, kind: "chip", frame: f.key, foot: { x, y }, footH: ter.heightAt(x, y), size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h }, lean: PITCH, sortY: y });
  }
  return out;
}

export const SKY_SCENE = {
  // 給人看的說明（演示頁 /demos/hd2d_zones/ 與截圖集讀；#62）
  about: {
    title: "風桅群島",
    text: "浮在雲上的島：灰白島岩、青苔、被風吹斜的高地樹、斷桅。鏡頭那一側是島的岩壁沒進雲海，遠處的坡也慢慢變成雲堤。",
    notes: [
      "原本的資料幾乎沒有東西，樣子主要靠地形、霧、雲與自己加的景物。",
      "擋路的大圓球畫成貼地的星石（不畫的話地板上會有看不見的牆）；浮在半空的石片不畫。",
      "風從西邊吹：樹冠、旗子都往東偏。首領房外圍一圈掛破帆的斷桅；起點加風旗與風燈。",
    ],
  },
  plant(ctx) {
    const ter = ctx.terrain;
    const objects = [...(PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? []), ...bossMasts(ctx)];
    const placed = placeObjects(ctx, objects, (o) => (o.k === "mast" ? BOSS_MAST : look(o)));
    const marks = placeObjects(ctx, startFlag(ctx), (o) => (o.k === "lamp" ? LAMP : FLAG), { idPrefix: "flag" });
    const taken = (x, y, half) => placed.avoid(x, y, half) || marks.avoid(x, y, half);
    const distAt = (x, y) => ter.dist[vertex(ter, x, y)] ?? 0;
    // ①離地板近的土坡：島上的岩石、樹（斷崖底下不種：鏡頭那一側是天空）
    fillScenery(ctx, ctx.room.type === "boss" ? FILL_NEAR_BOSS : FILL_NEAR, { avoid: (x, y, half) => distAt(x, y) >= CLOUD_BANK_DIST || taken(x, y, half), pit: false });
    // ②土坡深處：雲堤（島的高處沒進雲裡）
    fillScenery(ctx, FILL_BANK, { avoid: (x, y, half) => distAt(x, y) < CLOUD_BANK_DIST || hash2(Math.round(x * 2), Math.round(y * 2), 431) > 0.35 || taken(x, y, half), pit: false, idPrefix: "bank" }); // 雲很大：留三分之一就蓋滿了
    // ③鏡頭那一側往下看：斷崖底下的雲海（只種斷崖底，土坡跳過）
    fillScenery(ctx, FILL_UNDER, { avoid: (x, y) => ter.rise[vertex(ter, x, y)] === 1 || distAt(x, y) < UNDER_DIST, idPrefix: "under" });
    for (const b of ctx.trees) if (b.kind === "tree" || b.kind === "flag") b.flipX = false; // 風從西邊吹：樹冠與風旗一律往東（不照雜湊翻）
  },
  terrainPixel,
  clutter: { extra: chips },
  light: { fog: { color: [0.42, 0.52, 0.62], max: 0.35, belowMax: 0.9 } },
  snapshot: { room: "room.spec_0065", seed: 4143 },
};
