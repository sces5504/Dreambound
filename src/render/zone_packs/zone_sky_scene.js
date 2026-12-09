// 風桅群島（Zone_Sky，區域檔名 windmast，主題 "sky"）的 HD-2D 場景主題（issue #43；2026-12-09 照新做法重做：docs/hd2d/R6_WINDMAST.md，舊做法 E4_WINDMAST.md）：浮在雲上的島。
//   地形（#60 高起來的邊緣＋#63 地形補充包 V2 的逐邊分類）：往上的牆＝一層層灰藍岩層、帶斜裂面的島岩壁（比地板明顯高）；往下的崖＝低一層的島台（「基準面」照往下，basePlane "down"），
//         鏡頭那一側往下一層架子、塞滿頂端接近地板的島底岩塊與高的風剪松；沒支撐的邊＝雲海的空隙（往下沉進淡藍的霧、只在深處飄幾朵雲）；
//         規格的大岩（Rock_00x、Cliff_Formation）壓進地形變成 3D 的島岩。土坡頂是被風吹斜的草皮（不是石板，樹才不會像長在磚牆上）。
//   景物：照擺放資料放（src/content/scene_placements/windmast.js：拱廊石柱整根、擋路的球＝星石、貼地的高柱＝風蝕立石；浮在半空的碎石不畫），
//         再補滿這一區自己的植物（風剪松、風穗草、雲苔墊）與小島岩；遠處的雲堤；規格的地標：首領房外圍一圈斷桅掛破帆、起點房的短風旗與風燈。
//   地面小物：草叢用舊畫面主題的高地青草＋地板外那一圈平地的碎石與帆布屑。光：風燈發暖光；霧＝天空的淡藍；架子上的東西不糊（景深）。
// 呼叫者：zone_sky.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md。

import { hash2, createVisualRng } from "../pixel.js";
import { placeObjects } from "../hd2d/placed.js";
import { fillScenery, SCENERY_LEAN, PIT_SHADE } from "../hd2d/scenery_fill.js";
import {
  paintKrummholz, paintPlumeGrass, paintCushion, paintIsleRock, paintArcadeColumn, paintWindStone, paintOrb,
  paintBossMast, paintStartFlag, paintUnderCloud, paintChip,
} from "./zone_sky_scene_sprites.js";
import { paintWindLamp } from "./zone_sky_props.js";
import PLACEMENTS from "../../content/scene_placements/windmast.js";
import SURFACES from "../../content/scene_surfaces/windmast.js";
import { PITCH } from "../hd2d/camera.js";
import { placedStamps, shelfMasses, surfacesOf } from "../hd2d/relief_kit.js";
import { SURF } from "../hd2d/surface_field.js";

/** 底部離地板超過這個高度、又不是拱廊石柱的物件＝浮在半空的碎石、月亮、扭曲（規格的浮空裝飾）：立牌的腳底一定貼地，畫出來會是插在地上的細長石片，不畫。 */
export const FLOATING_B = 1;
/** 離地板多遠以外是雲堤（遠處的土坡與低一層的島台：島的高處沒進雲裡）；以內才種植物與岩石。 */
export const CLOUD_BANK_DIST = 10;
/** 雲海（沒支撐的邊）的雲頂端最高在地板下面多少（空隙要看得出來，雲只在深處）。 */
const GAP_CLOUD_TOP = -1.8;

const vtx = (ter, x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);
const surfAt = (ter, x, y) => ter.surf?.[vtx(ter, x, y)] ?? SURF.NONE;
const distAt = (ter, x, y) => ter.dist[vtx(ter, x, y)] ?? 0;

// ---------------------------------------------------------------- 擺放資料 → 立牌

const ROCK = { kind: "rock", key: "sky|rock", paint: (w, h, v) => paintIsleRock(w, h, v), maxPiece: 2.6, minW: 0.8, maxW: 2.6, minH: 0.5, maxH: 2.4, top: 0.45 };
const COLUMN = { kind: "column", key: "sky|column", paint: (w, h, v) => paintArcadeColumn(w, h, v), variants: 2, minW: 1.2, maxW: 1.6, minH: 1, maxH: 6.5, top: 0.12, center: true };
const ORB = { kind: "orb", key: "sky|orb", minW: 0.6, maxW: 2.5, top: 0, center: true };
const STONE = { kind: "stone", key: "sky|windstone", paint: (w, h, v) => paintWindStone(w, h, v), variants: 2, minW: 1.4, maxW: 2.2, minH: 3, maxH: 4.4, top: 0.15, center: true };

/** 壓進地形的大岩（issue #60）：規格的崖岩 Cliff_Formation、大岩 Rock_00x（佔地長邊 ≥ 2.2、高 ≥ 0.6）；高度 0.9–5（再高的照 5：島岩壁本來就高）。 */
const stampOf = (o) => (!["rock", "cliff"].includes(o.k) || /^rock_001/.test(o.n) || Math.max(o.w, o.d) < 2.2 || o.h < 0.6 ? null : { h: Math.min(Math.max(o.h, 0.9), 5) });

/**
 * 拱廊石柱：規格的柱子是一節節疊起來的碰撞器（Column_Arch_Alley_01 底 −0.3／1.9／5.8、_03 是 5.7 的柱頭），很多位置只剩上面幾節有碰撞器。
 * 同一個位置（1 單位內）的幾節合成一根從地面立起來的整根柱子（高＝最高那一節的頂，最高 6.5）；回傳 { columns, rest }。
 */
function groupColumns(objects) {
  const columns = [], rest = [];
  for (const o of objects) {
    if (o.k !== "pillar") { rest.push(o); continue; }
    const c = columns.find((s) => Math.hypot(s.x - o.x, s.y - o.y) < 1);
    if (c) { c.h = Math.max(c.h, o.h); c.b = Math.min(c.b, o.b); } else columns.push({ ...o, k: "column", w: Math.min(o.w, 1.7), d: Math.min(o.d, 1.7), b: o.b });
  }
  return { columns, rest };
}

/** 擺放資料的一個物件 → 怎麼畫（placed.js 的 look；null＝不畫）。 */
function look(o) {
  if (o.k === "column") return COLUMN; // 整根的拱廊石柱（groupColumns）
  if (o.k === "other") {
    // UniverseSphere／Sphere：擋路的球（導航網格為它挖了洞：地板邊上的缺口、地板中間的小洞），不畫會變成「被看不見的東西擋住」。
    // 畫成貼地的星石，大小照球的直徑（底部高度不管：浮空的球也畫在地上，才蓋得住地板上的洞）。
    if (/Sphere/.test(o.n)) { const d = Math.min(2.5, Math.max(0.6, o.w)); return { ...ORB, minH: d * 0.9, maxH: d * 0.9, paint: (w, h, v) => paintOrb(w, h, v) }; }
    if (/^galaxyProp/.test(o.n) && o.b <= FLOATING_B) return STONE; // 貼地的高柱（埋在地下的那截不算）：風蝕的立石
    return null; // 浮空的 galaxyProp、月亮、扭曲
  }
  if (o.h < 0.5) return null; // 平貼在地上（或整個在地板下）的
  if (o.k === "bush") return null; // 31 單位高的藤（碰撞膠囊）
  if (o.b > FLOATING_B) return null; // 浮在半空的碎石
  if (stampOf(o)) return null; // 大岩壓進地形
  return ROCK; // 貼地的小岩
}

// ---------------------------------------------------------------- 補滿

const PINES = (size, vs) => vs.map((v) => ({ key: `sky|pine|${size}|${v}`, paint: () => paintKrummholz(v, size), kind: "tree" }));
const PINE_S = PINES(0, [0, 1, 2]), PINE_M = PINES(1, [0, 1, 2]), PINE_L = PINES(2, [0, 1, 2]);
const GRASS = [[16, 0], [22, 1], [18, 2]].map(([w, v]) => ({ key: `sky|plume|${w}|${v}`, paint: () => paintPlumeGrass(v, w), kind: "grass" }));
const CUSHIONS = [[20, 0], [28, 1]].map(([w, v]) => ({ key: `sky|cushion|${w}|${v}`, paint: () => paintCushion(v, w), kind: "shrub" }));
const ROCKS = [[40, 32, 0], [32, 24, 2], [24, 20, 1]].map(([w, h, v]) => ({ key: `sky|rock|fill|${w}x${h}|${v}`, paint: () => paintIsleRock(w, h, v), kind: "rock" }));
/** 高起來的土坡（往上的牆、沒判定的北東西）：風剪松（矮、中）、風穗草、雲苔墊、小島岩。斷桅只在首領房那一圈（地標；土坡上到處是斷桅會把它沖淡）。 */
const FILL_UP = [...PINE_S, ...PINE_M, ...PINE_S, PINE_M[1], GRASS[0], GRASS[1], ...CUSHIONS, ...ROCKS.slice(0, 2)];
/** 低一層的島台（往下的崖、非鏡頭那一側）：根在地板下面 2.5 單位，要中、高的風剪松樹冠才冒得上來。 */
const FILL_LOW = [...PINE_M, ...PINE_L, ...PINE_L];
/** 鏡頭那一側的架子（scenery_fill.js 的 shelf：挑頂端接近地板的那一種）：高的風剪松。 */
const FILL_SHELF = [...PINE_L, ...PINE_M];

/** 雲：空隙裡的雲海、遠處的雲堤（雲不描外框，同舊畫面的雲堤）。 */
const GAP_CLOUDS = [30, 38, 46].map((s, v) => ({ key: `sky|under|${s}|${v}`, paint: () => paintUnderCloud(s, v + 40) }));
const BANK_CLOUDS = [40, 48].map((s, v) => ({ key: `sky|bank|${s}|${v}`, paint: () => paintUnderCloud(s, v + 20) }));

/**
 * 雲直接放（不經過 fillScenery：它的土坡規則要地形高過 0.3，北邊的空隙種不到）：每 step 單位一個候選，雜湊決定放不放、哪一朵。
 * where(x, y, k)＝這一點可不可以放；top＝雲頂最高多高（null＝不限）；回傳放了幾朵。
 */
function plantClouds(ctx, cells, { step, keep, cluster = 0, where, top = null, shade = 1, idPrefix, salt }) {
  const { terrain: ter, seed, atlas, trees, frames, px: PX } = ctx;
  const fs = cells.map((c) => { const f = atlas.cell(c.key, c.paint); frames.set(f.key, { w: f.w, h: f.h, ax: f.ax, ay: f.ay }); return f; });
  const cos = Math.cos((SCENERY_LEAN * Math.PI) / 180);
  let n = 0;
  for (let gy = ter.y0 + 2, j = 0; gy < ter.y0 + (ter.rows - 1) * ter.cell - 2; gy += step, j++) for (let gx = ter.x0 + 2, i = 0; gx < ter.x0 + (ter.cols - 1) * ter.cell - 2; gx += step, i++) {
    if (hash2(i, j, seed + salt) > keep || hash2(i >> 1, j >> 1, seed + salt + 9) < cluster) continue; // cluster：每 2×2 個候選一起留或一起拿掉（雲一團一團，中間的空隙看得到）
    const x = gx + (hash2(i, j, seed + salt + 1) - 0.5) * step * 0.8, y = gy + (hash2(i, j, seed + salt + 2) - 0.5) * step * 0.8, k = vtx(ter, x, y);
    if (k < 0 || k >= ter.dist.length || !where(x, y, k)) continue;
    const f = fs[Math.floor(hash2(i, j, seed + salt + 3) * fs.length)], footH = ter.heightAt(x, y);
    if (top != null && footH + (f.ay / PX) * cos > top) continue;
    trees.push({ id: `${idPrefix}:${n++}`, kind: "cloud", frame: f.key, foot: { x, y }, footH, size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h }, flipX: hash2(i, j, seed + salt + 4) > 0.5, lean: SCENERY_LEAN, fade: 1, shade, sortY: y });
  }
  return n;
}

// ---------------------------------------------------------------- 規格的地標

/** 這一點站得住（地標用）：不在地板上、不在鏡頭那一側、不在空隙裡、不在大岩上，高度不在地板以下（升高的土坡或地板外那一圈平地）。 */
function standable(ter, x, y) {
  const k = vtx(ter, x, y);
  return k >= 0 && k < ter.dist.length && ter.rise[k] && !ter.walk[k] && !ter.mat[k] && ter.surf?.[k] !== SURF.FOG && ter.heightAt(x, y) >= -0.05;
}

/** 首領房：場地外圍一圈斷桅（規格「首領房環繞斷桅」）：從場地中心往外找第一個「站得住、離地板 1.1–4 單位」的點，每 4 根缺 1 根；南邊鏡頭那一側沒有。 */
function bossMasts(ctx) {
  const { room, terrain: ter } = ctx;
  const arena = room.layout?.arena;
  if (room.type !== "boss" || !arena) return [];
  const [cx, cy] = arena.at, out = [];
  const R = arena.r ?? Math.min(room.w, room.h) * 0.4; // 規格的場地沒有半徑：照房間大小估
  for (let i = 0; i < 20; i++) {
    if (i % 4 === 3) continue;
    const a = (i / 20) * Math.PI * 2;
    for (let r = R * 0.5; r < R * 1.8; r += 0.25) {
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, k = vtx(ter, x, y);
      if (k < 0 || k >= ter.dist.length || ter.dist[k] < 1.1 || !standable(ter, x, y)) continue;
      if (ter.dist[k] > 4) break;
      out.push({ k: "mast", n: "BrokenMast", x, y, w: 1, d: 1, a: 0, h: 5, b: 0 });
      break;
    }
  }
  return out;
}
const BOSS_MAST = { kind: "mast", fixed: { key: "sky|bossmast", paint: () => paintBossMast(0) } };

/** 起點房：英雄出生點旁的短風旗與一盞風燈（規格「起點繫短風旗」）：離出生點最近、站得住（左邊放風燈的地方也站得住）的點，北邊優先。起點 0086 四周是低一層的島台，旗子站在地板外那一圈平地上。 */
function startFlag(ctx) {
  const { room, terrain: ter } = ctx;
  if (room.type !== "rest" || !room.heroSpawn || room.specRoom?.endsWith("a")) return [];
  let best = null;
  for (let k = 0; k < ter.dist.length; k++) {
    if (ter.dist[k] < 0.9 || ter.dist[k] > 2.6) continue;
    const x = ter.x0 + (k % ter.cols) * ter.cell, y = ter.y0 + Math.floor(k / ter.cols) * ter.cell;
    if (!standable(ter, x, y) || !standable(ter, x - 1.2, y + 0.2)) continue;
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

/**
 * 擺放資料放下去的立牌，拿掉不合新地形的（從 from 開始）：腳底在空隙裡的（雲海裡沒有地）、鏡頭那一側頂端往北推了後仰那一段在平面上落在地板上的（#60 的共用規則）。
 */
function dropUnfit(ctx, from) {
  const ter = ctx.terrain, keep = ctx.trees.slice(0, from);
  for (const b of ctx.trees.slice(from)) {
    const k = vtx(ter, b.foot.x, b.foot.y);
    if (ter.surf?.[k] === SURF.FOG && b.kind !== "orb") continue;
    if (!ter.rise[k] && !ter.walk[k]) {
      const up = b.size.h * b.anchor.y, rad = (b.lean * Math.PI) / 180, kt = vtx(ter, b.foot.x, b.foot.y - up * Math.sin(rad));
      if (ter.walk[kt] || ter.dist[kt] <= 1.6) continue;
    }
    keep.push(b);
  }
  ctx.trees.length = 0;
  ctx.trees.push(...keep);
}

// ---------------------------------------------------------------- 地形

/**
 * 高起來的邊緣（issue #60）＋逐邊表面分類（issue #63，地形補充包 V2）：要換樣子只改這一段。
 *   往上的牆＝島岩壁（明顯高、一層層岩層＋斜的裂面）；往下的崖＝低一層的島台（basePlane "down"：補充包說這一區的「基準面」比地板低 2.5，
 *   起點與 0059–0063、0083 四周都是；換成 "unresolved" 就是北、東、西一律高起來）；鏡頭那一側往下一層架子塞島底的岩塊與高的風剪松；
 *   沒支撐的邊＝雲海的空隙（不給 open：往下到霧裡）；沒判定照決定 24–26。
 */
const SKY_RELIEF = {
  lip: 2.4, climb: 2.2, step: 0.8, drop: 2.2, shelf: 5,
  colors: {
    rock: [[66, 76, 88], [88, 100, 110], [112, 122, 128]], // 大岩的頂面：灰藍的岩、夾地衣（moss）；比地板暗（架子上的岩塊不搶戰場）
    moss: [60, 90, 76],
  },
  shelfMasses: { step: 2.6, size: [2.2, 4.2], top: [-0.2, -0.85], density: 0.7 }, // 架子上島底的岩塊（風剪松種在空隙）
};
export const BASE_PLANE = "down";

function skyRelief(room) {
  const objects = PLACEMENTS[room.specRoom?.slice(5)] ?? [];
  const placed = placedStamps(objects, stampOf);
  return { ...SKY_RELIEF, surfaces: surfacesOf(SURFACES, room), basePlane: BASE_PLANE, stamps: (m) => [...placed, ...shelfMasses(m, { ...SKY_RELIEF.shelfMasses, seed: Math.round(room.w * 31 + room.h) })] };
}

/**
 * 地形貼圖（scene_theme.js 的 terrainPixel）。T＝zone_sky_props.js 的 sky 主題。
 *   moss＝土坡頂：被西風吹斜的草皮（往東斜的短草紋、偶爾一顆灰藍小石、一點米白的風穗）——沒有石板的格子；
 *   face＝島岩壁：高低不一的橫岩層（每層上緣受光、下緣暗），隨機幾道斜的裂面；rockface＝大岩與架子上岩塊的側面：大塊不規則的斷面（不是砌的磚）；
 *   cliff＝低一層的島台、架子、空隙底：比土坡暗的草地夾碎石；deep＝暗的天色。
 */
function terrainPixel(T, kind, x, y) {
  const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "moss") return turfPixel(x, y, n, fine, 1);
  if (kind === "cliff") return turfPixel(x, y, n, fine, 0.74);
  if (kind === "face") return strataPixel(x, y, FACE, 0);
  if (kind === "rockface") return facetPixel(x, y, ROCKFACE, 5);
  const k = 0.7 + fine * 0.15;
  return [34 * k, 44 * k, 62 * k];
}

/** 草皮：往東斜的短草（每根 3–4 像素、斜 1 像素），亮暗兩層交錯；稀稀的灰藍小石與米白的穗。k＝整體亮度。 */
function turfPixel(x, y, n, fine, k) {
  const sx = (x + Math.floor(hash2(y >> 3, 1, 87) * 8)) & 63, cell = hash2(sx >> 3, y >> 3, 81), u = sx & 7, v = y & 7;
  const stone = cell > 0.965 && (u - 4) ** 2 + ((v - 4) * 1.6) ** 2 < 6 + cell * 10; // 稀稀的小圓石（每排錯開，不成格子）
  if (stone) return (u + v < 7 ? [118, 130, 142] : [78, 88, 102]).map((c) => c * k);
  const blade = (x - (y >> 2) + hash2(y >> 2, x >> 3, 83) * 4) & 3; // 斜的草紋
  const tuft = hash2(x >> 2, y >> 1, 85);
  if (tuft > 0.985) return [212 * k, 204 * k, 168 * k]; // 風穗
  const t = blade === 0 ? 1.12 : blade === 3 ? 0.86 : 1;
  const m = (0.78 + n * 0.22 + fine * 0.06) * t * k;
  return [56 * m, 82 * m, 70 * m];
}

/** 岩壁的色階（暗 → 亮）。 */
const FACE = [[30, 36, 50], [50, 60, 78], [74, 86, 104], [104, 118, 132], [138, 150, 158]];
const ROCKFACE = [[34, 38, 48], [56, 62, 74], [82, 90, 102], [112, 122, 130], [146, 154, 158]];
/**
 * 島岩壁的岩層（64×64 重複；x＝沿著崖、y＝往下）：五層高低不一的岩層，層線是起伏的（不是一格一格錯開的磚），層線上緣斷斷續續受光、下緣一排暗；
 * 每層裡面扭過的不規則深淺斑塊；兩道長長的斜裂縫穿過好幾層（裂縫左邊亮一排，四分之一的層沒有）；層線上偶爾一點地衣。
 */
const STRATA = [0, 11, 24, 38, 51];
const FACE_CRACKS = [[6, 0, 0.45], [37, 0, -0.35]]; // [起點 x, y, 每往下一排往右幾像素]
function strataPixel(x, y, P, salt) {
  const wave = (k) => Math.round(Math.sin(((x + k * 13) / 64) * Math.PI * 2 * (1 + (k % 2)) + k) * 2); // 層線的起伏（整數倍頻率：64 像素接得起來）
  let band = 0, ry = 0;
  for (let k = STRATA.length - 1; k >= 0; k--) { const b0 = STRATA[k] + wave(k); const d = (y - b0 + 64) & 63; if (k === STRATA.length - 1 || d < (STRATA[k + 1] ?? 64) - STRATA[k]) { band = k; ry = d; } }
  for (const [cx, , slope] of FACE_CRACKS) {
    const at = Math.round((((cx + y * slope) % 64) + 64) % 64), dx = ((x - at + 96) % 64) - 32;
    if (hash2(band, cx, salt + 73) > 0.25) { if (dx === 0) return P[0]; if (dx === -1) return P[3]; }
  }
  const bh = (STRATA[band + 1] ?? 64) - STRATA[band];
  if (ry === 0) return hash2(x >> 1, band, salt + 75) > 0.7 ? [70, 100, 84] : P[1]; // 層線（偶爾長地衣）
  if (ry === 1) return hash2(x >> 2, band, salt + 76) > 0.45 ? P[3] : P[2]; // 層線上緣：斷斷續續受光（整排亮會像砌的石）
  if (ry >= bh - 1) return P[1];
  const wx = x + Math.round(Math.sin(y * 0.7 + band) * 2), wy = y + Math.round(Math.sin(x * 0.45 + band * 3) * 2); // 深淺的斑塊扭一下，不是方塊
  const blot = (hash2((wx + band * 11) >> 3, (wy >> 3) + band, salt + 77) + hash2(wx >> 2, wy >> 2, salt + 78)) / 2, tone = blot > 0.6 ? 3 : blot > 0.28 ? 2 : 1;
  return hash2(x >> 1, y >> 1, salt + 79) > 0.9 ? P[Math.max(1, tone - 1)] : P[tone];
}

/**
 * 大岩與架子上岩塊的側面（64×64 重複）：幾塊大的斷面（32 像素一格、點抖動），每塊照「朝哪邊」一個明暗（面向左上的亮），
 * 塊與塊之間一道淡淡的折線（不是灰縫）；面上細的斜紋。碎開的岩，不是砌的石。
 */
function facetPixel(x, y, P, salt) {
  const S = 32, gx = x >> 5, gy = y >> 5;
  let d1 = 1e9, d2 = 1e9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = (gx + i + 2) & 1, cy = (gy + j + 2) & 1; // 64 像素重複（2×2 格）
    const px = (gx + i) * S + hash2(cx, cy, salt + 91) * S, py = (gy + j) * S + hash2(cx, cy, salt + 93) * S;
    const d = Math.hypot(x - px, (y - py) * 1.2);
    if (d < d1) { d2 = d1; d1 = d; id = cx * 2 + cy; } else if (d < d2) d2 = d;
  }
  const tone = [3, 2, 4, 1][id] ?? 2;
  if (d2 - d1 < 1) return P[Math.max(0, tone - 2)];
  const streak = ((x + y * 2 + id * 7) % 9) === 0 && hash2(x >> 2, y >> 2, salt + 95) > 0.5;
  return streak ? P[Math.max(0, tone - 1)] : hash2(x >> 1, y >> 1, salt + 97) > 0.9 ? P[Math.min(4, tone + 1)] : P[tone];
}

/** 灰藍碎石與帆布屑（地面小物）：地板外那一圈平地上，自己的種子（不插進 planGround 那一串）。 */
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
    text: "浮在雲上的島：不能走的邊緣照地形補充包長——往上是一層層灰藍岩層、帶斜裂面的島岩壁，往下是低一層的島台，鏡頭那一側往下一層架子塞滿島底的岩塊與風剪松；補充包「沒支撐的邊」是雲海的空隙，往下沉進淡藍的霧裡，只在深處飄幾朵雲。大岩壓進地形變成 3D。植物是這一區自己的：被西風削成旗形的風剪松、銀白的風穗草、青藍的雲苔墊；土坡頂是被風吹斜的草皮。",
    notes: [
      "補充包說這一區很多「往下的崖」內外量到同一個低的面（基準面，比地板低 2.5）：照往下畫成低一層的島台（basePlane \"down\"）；換成 \"unresolved\" 就是北、東、西都高起來。",
      "拱廊石柱照規格是一節節疊的，很多位置只剩上面幾節有碰撞器：同一個位置合成一根從地面立起的整根柱子（之前只畫貼地那幾節）。浮在半空的碎石照舊不畫。",
      "擋路的大圓球畫成貼地的星石（不畫的話地板上會有看不見的牆）；貼地的高柱畫成風蝕的立石。",
      "風從西邊吹：樹冠、草穗、旗子都往東。首領房外圍一圈掛破帆的斷桅；起點加風旗與風燈（站在地板外那一圈平地上）。",
    ],
  },
  plant(ctx) {
    const ter = ctx.terrain, from = ctx.trees.length;
    const { columns, rest } = groupColumns(PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? []);
    const placed = placeObjects(ctx, [...rest, ...columns, ...bossMasts(ctx)], (o) => (o.k === "mast" ? BOSS_MAST : look(o)));
    const marks = placeObjects(ctx, startFlag(ctx), (o) => (o.k === "lamp" ? LAMP : FLAG), { idPrefix: "flag" });
    dropUnfit(ctx, from);
    const taken = (x, y, half) => placed.avoid(x, y, half) || marks.avoid(x, y, half);
    const bare = (x, y) => { const k = vtx(ter, x, y); return ter.mat?.[k] === 1 || ter.surf?.[k] === SURF.FOG; }; // 大岩上、空隙裡不種
    const near = (x, y) => distAt(ter, x, y) < CLOUD_BANK_DIST;
    // ①高起來的土坡（往上的牆、沒判定、被包住的土丘）
    let n = fillScenery(ctx, FILL_UP, { avoid: (x, y, half) => !near(x, y) || surfAt(ter, x, y) === SURF.FLOOR_LOW || bare(x, y) || taken(x, y, half), pit: false });
    // ②低一層的島台：高的風剪松從下面長上來
    n = fillScenery(ctx, FILL_LOW, { avoid: (x, y, half) => !near(x, y) || surfAt(ter, x, y) !== SURF.FLOOR_LOW || bare(x, y) || taken(x, y, half), pit: false, start: n });
    // ③鏡頭那一側的架子：頂端接近地板的風剪松（岩塊在地形裡，relief 的 shelfMasses）
    fillScenery(ctx, FILL_SHELF, { avoid: (x, y, half) => surfAt(ter, x, y) !== SURF.SHELF || bare(x, y) || taken(x, y, half), shelf: true, start: n });
    for (const b of ctx.trees) if (b.kind === "tree" || b.kind === "flag" || b.kind === "grass") b.flipX = false; // 風從西邊吹：樹冠、草穗、風旗一律往東（不照雜湊翻）
    // ④雲海的空隙（沒支撐的邊）：只在深處飄幾朵雲；⑤遠處的雲堤（島的高處與低一層的島台沒進雲裡）
    plantClouds(ctx, GAP_CLOUDS, { step: 3, keep: 0.6, cluster: 0.62, where: (x, y, k) => ter.surf?.[k] === SURF.FOG && ter.dist[k] >= 3, top: GAP_CLOUD_TOP, shade: PIT_SHADE, idPrefix: "under", salt: 431 });
    plantClouds(ctx, BANK_CLOUDS, { step: 3.5, keep: 0.55, cluster: 0.55, where: (x, y, k) => ter.rise[k] && ter.dist[k] >= CLOUD_BANK_DIST + 1 && ter.surf?.[k] !== SURF.FOG, idPrefix: "bank", salt: 437 });
  },
  terrainPixel,
  relief: skyRelief,
  clutter: { extra: chips },
  light: { fog: { color: [0.42, 0.52, 0.64], max: 0.32, belowMax: 0.78 }, dof: { pitNear: 3, pitFar: 10 } }, // dof：架子上的岩塊與風剪松頂端接近地板，不糊（issue #60）
  snapshot: { room: "room.spec_0065", seed: 4143 },
};
