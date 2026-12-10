// 靛痕庭（Zone_Ink，主題 "ink"）的 HD-2D 場景主題（issue #39）：夜色的石庭。
// 呼叫者：zone_ink.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「src/render/zone_packs/zone_ink_scene.js」。

import { hash2, createVisualRng, PixelBuffer } from "../pixel.js";
import { slantBlockPixel, rockTopPixel } from "../hd2d/scene_theme.js";
import { placeObjects, arenaRing } from "../hd2d/placed.js";
import { fillScenery } from "../hd2d/scenery_fill.js";
import { paintRock, paintStele, paintColumn, paintFence } from "../sprites/scenery_kit.js";
import { paintPine, paintSakura, paintDeadTree, paintStoneLantern, paintPagoda, paintStatue, paintBasin, paintInkGrowth, INK_KIT, INK_PILLAR_KIT, INK_STONE, INK_OUTLINE } from "./zone_ink_scene_sprites.js";
import PLACEMENTS from "../../content/scene_placements/inkcourt.js";
import { PITCH } from "../hd2d/camera.js";
import { structures } from "../hd2d/structures.js";
import { dropHints, lowNear, placedStamps, shelfMasses, surfacesOf, stampRule, vertexAt } from "../hd2d/relief_kit.js";
import SURFACES from "../../content/scene_surfaces/inkcourt.js";

const PINES = [0, 1, 2].map((v) => ({ key: `ink|pine|${v}`, paint: () => paintPine(v), kind: "tree" }));
const SAKURAS = [0, 1].map((v) => ({ key: `ink|sakura|${v}`, paint: () => paintSakura(v), kind: "tree" }));
const DEAD = { key: "ink|deadtree|0", paint: () => paintDeadTree(0), kind: "tree" };
const FILL_ROCKS = [[30, 26, 2]].map(([w, h, v]) => ({ key: `ink|rock|${w}x${h}|${v}`, paint: () => paintRock(w, h, v, INK_KIT), kind: "rock" })); // 小石頭（大的岩塊壓進地形：relief 的 stamps，issue #60）
/** 補滿用的立牌（照雜湊平均挑：松多、櫻與小石頭少一點）。 */
const FILL = [...PINES, PINES[0], ...SAKURAS, ...FILL_ROCKS];
const LANTERN_LIGHT = { r: 3.2, color: [1, 0.72, 0.42], intensity: 0.55, lift: 1.4 };

/** 擺放資料的一個物件 → 怎麼畫（placed.js 的 look；null＝不畫：橋與階梯能走、太矮的平石、沒分類的）。 */
function look(o) {
  if (o.k === "bridge" || o.k === "stairs" || o.k === "structure") return null; // 橋、階梯、船：構件（structures.js，issue #63）
  if (o.k === "other") return otherLook(o);
  if (o.h < 0.5) return null; // 平貼在地上的踏石、落葉面
  const name = o.n;
  if (o.k === "tree") {
    if (/log|trunkup/i.test(name)) return { kind: "post", key: "ink|post", paint: (w, h, v) => paintColumn(w, h, v, { ...INK_KIT, pal: ["#120e16", ...INK_KIT.wood.slice(1)] }), minW: 0.5, maxW: 0.8, minH: 1.5, maxH: 3, top: 0.2, center: true };
    const pick = /sakura/i.test(name) ? SAKURAS : /dead/i.test(name) ? [DEAD] : PINES;
    return { kind: "tree", fixed: pick[Math.floor(hash2(Math.round(o.x * 4), Math.round(o.y * 4), 31) * pick.length)] };
  }
  if (o.k === "lantern") return { kind: "lantern", key: "ink|lantern", paint: (w, h, v) => paintStoneLantern(w, h, v), variants: 2, minW: 1.2, maxW: 1.6, minH: 2, maxH: 3.2, top: 0.15, center: true, light: LANTERN_LIGHT };
  if (o.k === "statue") {
    if (/pagoda/i.test(name)) return { kind: "pagoda", key: "ink|pagoda", paint: (w, h, v) => paintPagoda(w, h, v), variants: 2, minW: 2.5, maxW: 4.5, minH: 4, maxH: 8, top: 0.2, center: true };
    if (/komainu|haetae/i.test(name)) return { kind: "statue", key: "ink|beast", paint: (w, h, v) => paintStatue(w, h, v, true), variants: 2, minW: 1.4, maxW: 2.4, minH: 1.4, maxH: 2.6, top: 0.3, center: true };
    if (/tomb|stele|inari/i.test(name)) return { kind: "stele", key: "ink|stele", paint: (w, h, v) => paintStele(w, h, v, INK_KIT), minW: 0.8, maxW: 2.4, minH: 1, maxH: 3.2, top: 0.25 };
    return { kind: "statue", key: "ink|statue", paint: (w, h, v) => paintStatue(w, h, v, false), variants: 2, minW: 1.2, maxW: 2.2, minH: 2, maxH: 4.5, top: 0.25, center: true };
  }
  if (o.k === "pillar") {
    if (/menhir/i.test(name)) return { kind: "stele", key: "ink|menhir", paint: (w, h, v) => paintStele(w, h, v, INK_KIT, "point"), minW: 0.8, maxW: 2, minH: 1.2, maxH: 3, top: 0.25 };
    return { kind: "pillar", key: "ink|column", paint: (w, h, v) => paintColumn(w, h, v, INK_PILLAR_KIT, v === 2), minW: 0.7, maxW: 1.4, minH: 2.5, maxH: 5, top: 0.15, center: true };
  }
  if (o.k === "fence") return { kind: "fence", key: "ink|fence", paint: (w, h, v) => paintFence(w, h, v, INK_KIT), maxPiece: 2.2, minW: 1, maxW: 2.4, minH: 0.9, maxH: 1.3, top: 0.1 };
  if (stampOf(o)) return null; // 大石壓進地形（relief 的 stamps；issue #60）
  // 岩石（含 rock、cliff、wall、其他石頭類）：小的照舊是立牌
  return { kind: "rock", key: "ink|rock", paint: (w, h, v) => paintRock(w, h, v, INK_KIT), maxPiece: 5, minW: 0.8, maxW: 5.5, minH: 0.6, maxH: 4, top: 0.55 };
}

/** 之前不畫的「other」（issue #63）：枯樹（SM_DT*，同熔脊的判斷）、祠堂（Sadang）畫成小石塔；細木樁是構件；其他（浮空的柱、整片的落葉面、看不見的擋牆）不畫。 */
function otherLook(o) {
  if (o.b > 1) return null; // 浮在半空
  if (/^SM_DT/i.test(o.n)) return { kind: "tree", fixed: DEAD };
  if (/sadang/i.test(o.n) && o.b > -3) return { kind: "pagoda", key: "ink|shrine", paint: (w, h, v) => paintPagoda(w, h, v), variants: 2, minW: 2.4, maxW: 3.4, minH: 3, maxH: 4.5, top: 0.2, center: true };
  return null;
}

/** 構件（橋、欄杆、木樁、船、階梯）的顏色：深色的漆木＋靛灰的石（低飽和，同這一區的景物）。 */
const STRUCTURE_COLORS = {
  wood: [[30, 22, 30], [54, 38, 46], [82, 58, 62], [112, 84, 82]],
  stone: [[28, 27, 46], [52, 50, 76], [78, 75, 104], [112, 108, 138]],
};

/**
 * 高起來的邊緣（issue #60）的資料：哪些規格物件是「落差的跡象」、哪些岩石壓進地形、架子上的岩塊、崖面與水面的顏色。要換樣子只改這一段。
 * 落差的跡象（假設：規格包沒有水面物件，用船、橋、底部沉到地板下 4 單位以下的大岩代替；docs/hd2d/R1_RAISED_TERRAIN.md）。
 */
const BRIDGE_SIGN = (o) => (/boat/i.test(o.n) || o.k === "bridge" ? "inner" : null);
const DROP_SIGN = (o) => (/boat/i.test(o.n) || o.k === "bridge" ? "inner" : /darkrock/i.test(o.n) && o.b <= -4 ? "edge" : null);
/** 壓進地形的大石：岩石類、佔地長邊 ≥ 2.2、高 ≥ 0.5（小的照舊是立牌）；高度 0.9–5.5。 */
const stampOf = stampRule({ kinds: ["rock", "cliff", "wall"], long: 2.2, high: 0.5, clamp: [0.9, 5.5] });
const INK_RELIEF = {
  lip: 2.6, climb: 2.2, step: 0.8, drop: 1.8, shelf: 4.6, pool: 1.6,
  drown: true, // 四周全是墨池的一小塊高起來的地形沉進墨池（terrain_relief.js drownIslands；審查修正 R9 #13）
  colors: {
    face: [[23, 22, 42], [39, 38, 62], [61, 59, 87], [90, 87, 115]], // 靛灰的石壁（INK_STONE）
    rockface: [[23, 22, 42], [45, 43, 70], [72, 69, 100], [110, 106, 136]],
    rock: [[52, 50, 78], [74, 71, 102], [100, 96, 126]],
    pool: [[14, 12, 28], [52, 46, 86]], // 墨池：近黑的靛色＋淡淡的波光
    moss: [44, 48, 82],
  },
  shelfMasses: { step: 2.4, size: [2.4, 4.4], top: [-0.2, -0.8], density: 0.85 }, // 鏡頭那一側的架子：一片頂端接近地板的岩塊
};

/**
 * 這間房的 relief：逐邊表面分類（issue #63，地形補充包 V2）決定哪裡高、哪裡低——「沒支撐的邊」（外面 24 單位內量不到地面＝水面）就是墨池（open: "pool"）；
 * 橋、船的兩邊也是墨池（決定 26 的落差跡象；補充包把橋邊判成沒判定、欄杆判成低障礙）；沒有逐邊資料的房間（手做的舊房間）照 #60 的「落差的跡象」（船、橋、深的大岩）猜墨池。
 * 規格物件 → 大石；架子上補岩塊。
 */
function inkRelief(room) {
  const objects = PLACEMENTS[room.specRoom?.slice(5)] ?? [];
  const surfaces = surfacesOf(SURFACES, room);
  const low = lowNear(dropHints(objects, surfaces ? BRIDGE_SIGN : DROP_SIGN)); // 有逐邊分類：只留橋、船兩邊（補充包把橋邊判成沒判定／低障礙）；墨池本身照「沒支撐的邊」
  const placed = placedStamps(objects, stampOf);
  return { ...INK_RELIEF, surfaces, open: "pool", low, stamps: (m) => [...placed, ...shelfMasses(m, { ...INK_RELIEF.shelfMasses, seed: Math.round(room.w * 31 + room.h), low })] };
}

/** 首領房：場地外圍立一圈斷續的墨柱（規格「首領房用斷續的墨柱框住中心」）；站在土坡上、離可走格 1.8–4 單位，每隔一段缺一根（#63：首領房整圈是墨池，墨柱立在水裡）。 */
function bossPillars(ctx) {
  const ter = ctx.terrain;
  return arenaRing(ctx, { count: 28, south: null, from: 0.8 }, (x, y, k) => (!ter.rise[k] || ter.dist[k] < 1.8 ? null : ter.dist[k] > 4 ? "stop" : "here"))
    .map(({ i, x, y }) => ({ k: "pillar", n: "InkPillar", x, y, w: 1.1, d: 1.1, a: 0, h: 3.2 + hash2(i, 5, 77) * 1.6, b: 0 }));
}

/** 起點房：英雄出生點旁的清洗石盆（規格「起點使用清洗石盆」）：離出生點最近的「土坡上、離地板 1.2–2.5 單位」的點（北邊優先）。 */
function startBasin(ctx) {
  const { room, terrain: ter } = ctx;
  if (room.type !== "rest" || !room.heroSpawn || room.specRoom?.endsWith("a")) return [];
  let best = null;
  for (let k = 0; k < ter.dist.length; k++) {
    if (!ter.rise[k] || ter.dist[k] < 1.2 || ter.dist[k] > 2.5 || ter.heights[k] < 0) continue;
    const x = ter.x0 + (k % ter.cols) * ter.cell, y = ter.y0 + Math.floor(k / ter.cols) * ter.cell;
    const d = Math.hypot(x - room.heroSpawn.x, (y - room.heroSpawn.y) * (y > room.heroSpawn.y ? 2 : 1)); // 南邊（鏡頭那一側）算遠一點
    if (!best || d < best.d) best = { x, y, d };
  }
  return best ? [{ k: "basin", n: "WashingBasin", x: best.x, y: best.y, w: 1.8, d: 1.2, a: 0, h: 0.8, b: 0 }] : [];
}
const BASIN = { kind: "basin", key: "ink|basin", paint: (w, h, v) => paintBasin(w, h, v), variants: 1, minW: 1.8, maxW: 1.8, minH: 0.8, maxH: 0.8, top: 0.6, center: true };

/** 地形貼圖（scene_theme.js 的 terrainPixel）：土坡＝靛色苔地夾灰白碎石；斷崖＝墨池；外圍深處更暗。T＝ground.js 的 ink 主題。 */
function terrainPixel(T, kind, x, y) {
  if (kind.startsWith("m-")) return measuredPixel(T, kind, x, y);
  const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "moss") { // 靛色苔地，偶爾一小塊灰白碎石（一塊 2×2 像素、成群出現）
    const patch = hash2(x >> 4, y >> 4, 19);
    if (patch > 0.7 && fine > 0.8) return [96, 92, 118];
    return T.floor[Math.min(3, 1 + Math.floor(n * 2 + fine * 0.5))];
  }
  if (kind === "cliff") { // 墨池：近黑的靛色＋一條條淡淡的波光
    const wave = Math.sin(x * 0.35 + Math.sin(y * 0.5) * 1.6 + y * 0.12);
    if (wave > 0.93 && fine > 0.4) return [52, 46, 86];
    const k = 0.75 + n * 0.25;
    return [16 * k, 14 * k, 30 * k];
  }
  const k = 0.6 + fine * 0.15;
  return [12 * k, 11 * k, 22 * k];
}

// ───────────── 第六輪：量測地形的圖樣（three_measured.js 照 INK_SCENE.measured 的 kind 名字要；舊房間的 relief 與 terrainPixel 不用這幾種） ─────────────

const TAU = Math.PI * 2;
/** 石壁的四階石色（暗 → 亮）：低飽和、偏靛的灰（INK_STONE；規格「低飽和淺灰色石上有靛痕」）。 */
const M_FACE = [[32, 30, 53], [45, 43, 69], [58, 55, 84], [76, 72, 102]]; // 縫與石面的對比壓低（大片岩坡上一層一層的縫不會太搶眼）
/** 大石頂面的三階石色＋苔。 */
const M_ROCK = [[50, 48, 76], [64, 61, 92], [82, 78, 110]], M_MOSS = [38, 42, 70];
/** 靛痕（往下流的墨跡、石縫）。 */
const M_TRACE = [36, 31, 66], M_TRACE_DARK = [26, 22, 50];

/**
 * 量測地形的五種圖樣（x、y＝圖樣裡的像素 0–63，64 一圈接得起來）：
 *   m-face＝陡坡（45° 的岩坡）：一層一層斜碎開的靛灰石塊，石面上一條一條往下流的墨痕（不是一片平的雜點）；
 *   m-rock＝岩塊（地標壓進來的大石）頂面：三階的石面夾幾塊苔、偶爾一道墨色的裂；
 *   m-ground＝平緩的地面：暗的靛色苔地，低對比、沒有亮的碎石點（大片平地上不會看出 64 像素一格的重複）；
 *   m-pool＝低處（比地板低 1.2 以上的淺窪，原作是一片墨水的池面；量不到的不明地面也是）：近黑的靛色水面，一段一段斷開的細波紋、偶爾一點月光；
 *   m-deep＝很深的地方（地形底面、深坑，往下 4.5 單位以上）：墨色的深淵，細碎的墨色濃淡、偶爾一點月光——比霧亮一點，看得出形狀，不是一片黑。
 */
function measuredPixel(T, kind, x, y) {
  const fine = hash2(x >> 1, y >> 1, 501);
  if (kind === "m-face") {
    const c = x >> 1, start = Math.floor(hash2(c, 4, 503) * 64), len = 10 + Math.floor(hash2(c, 5, 503) * 34), along = (y - start + 64) & 63;
    if (hash2(c, 3, 503) > 0.8 && along < len) return along < len * 0.6 ? M_TRACE_DARK : M_TRACE; // 墨痕：兩像素寬、往下流、尾巴淡
    return slantBlockPixel(M_FACE, x, y, { toneSalt: 505, fleckSalt: 507 });
  }
  if (kind === "m-rock") {
    if (hash2(x >> 2, y >> 2, 511) > 0.94 && ((x + y) & 3) === 0) return M_TRACE; // 墨色的裂（斷斷續續的斜點）
    return rockTopPixel(M_ROCK, x, y, M_MOSS);
  }
  if (kind === "m-pool") {
    const k = 0.82 + hash2(x >> 4, y >> 4, 521) * 0.12 + hash2((x + 8) >> 3, (y + 8) >> 3, 523) * 0.08;
    const ripple = (y + 2.5 * Math.sin((x / 32) * TAU + hash2(y >> 4, 0, 525) * TAU) + 64) % 16;
    if (ripple < 1 && hash2(x >> 3, y >> 4, 527) > 0.45) return hash2(x, y, 529) > 0.96 ? [104, 96, 150] : [56, 51, 96]; // 斷開的細波紋、偶爾一點月光
    return [28 * k, 25 * k, 52 * k];
  }
  if (kind === "m-deep") {
    // 墨色的濃淡：8 像素與 4 像素兩層的斑（低對比、沒有一整格大小的圓斑：大片墨淵上看不出 64 像素一格的重複）
    const v = hash2(x >> 3, y >> 3, 543) * 0.5 + hash2(x >> 2, (y + (x >> 3)) >> 2, 545) * 0.3 + fine * 0.2;
    if (hash2(x, y, 541) > 0.996) return [92, 84, 136]; // 很遠的一點月光
    return v > 0.68 ? [42, 38, 72] : v > 0.45 ? [36, 32, 63] : v > 0.25 ? [31, 28, 55] : [27, 24, 48];
  }
  // m-ground：暗的靛色苔地（兩三階、低對比）、零星的暗碎石
  const n = (hash2(x >> 3, y >> 3, 531) + hash2(x >> 2, y >> 2, 533)) / 2;
  if (hash2(x >> 1, y >> 1, 535) > 0.975) return [48, 47, 70];
  return T.floor[Math.min(3, 1 + Math.floor(n * 1.6 + fine * 0.5))];
}

/** 量測地形「往下很深的墨淵」從這麼低（單位，跟地板比）開始、離地板至少這麼遠才立墨柱；每 DEEP_STEP 單位一個候選點。 */
const DEEP_BELOW = -6, DEEP_DIST = 3, DEEP_STEP = 4;
/**
 * 量測地形的墨淵（地形底面）：照雜湊稀稀立幾根從墨裡伸出來的墨柱（14%）——擺放資料的物件格式（placeObjects 用）。
 * 只是裝飾：不碰模擬、不改地形；離地板 DEEP_DIST 以上（頂端蓋進地板的由 scenery.js 的決定 41 拿掉）。
 */
function deepPillars(ter, seed) {
  const out = [], { cell, x0, y0, cols, rows } = ter;
  for (let gy = y0 + 1, j = 0; gy < y0 + (rows - 1) * cell - 1; gy += DEEP_STEP, j++) for (let gx = x0 + 1, i = 0; gx < x0 + (cols - 1) * cell - 1; gx += DEEP_STEP, i++) {
    const x = gx + (hash2(i, j, seed + 81) - 0.5) * DEEP_STEP * 0.8, y = gy + (hash2(i, j, seed + 82) - 0.5) * DEEP_STEP * 0.8, k = vertexAt(ter, x, y);
    if (k < 0 || ter.walk[k] || ter.heights[k] > DEEP_BELOW || ter.dist[k] < DEEP_DIST || hash2(i, j, seed + 83) > 0.14) continue;
    out.push({ k: "pillar", n: "DeepInkPillar", x, y, w: 1 + hash2(j, i, seed + 84) * 0.6, d: 1, a: 0, h: 4 + hash2(i, j, seed + 85) * 6, b: 0 });
  }
  return out;
}
/** 墨淵的墨柱：同首領房的漆黑墨柱（自己的鍵，舊房間的格不變）。 */
const DEEP_PILLAR = { kind: "pillar", key: "ink|m-deepcol", paint: (w, h, v) => paintColumn(w, h, v, INK_PILLAR_KIT, v === 2), variants: 3, minW: 0.9, maxW: 1.6, minH: 3, maxH: 10, top: 0.15, center: true };

/** 光與霧：dof＝架子上的岩塊頂端接近地板，不糊（issue #60）。舊房間（手做的 ink_*）照這一組。 */
const LIGHT = { fog: { color: [0.075, 0.07, 0.14], max: 0.5, belowMax: 0.82 }, dof: { pitNear: 3, pitFar: 10 } };
/**
 * 量測地形的房間（原版房間）：往下很深的地方（0019、0024、0025、0189 低到 −14 以下）原本被 0.82 的近黑霧整片吃掉＝一大片黑（規格：不能用大面積黑暗蓋住地形）。
 * 霧偏靛紫（墨色的霧氣）、亮一點、往下最多 0.6：墨淵的濃淡與墨柱看得出來，越深越朦朧；遠處的霧只到 0.3（北邊高起來的石壁不會整片泛白）。
 */
const MEASURED_LIGHT = { fog: { color: [0.15, 0.13, 0.27], max: 0.3, belowMax: 0.6 }, dof: { pitNear: 3, pitFar: 10 } };

/** 草叢的顏色（4 組 × 3 階：暗、中、亮；第 4 組是陽光下）：夜裡的靛紫草。 */
const TUFTS = [
  ["#191b30", "#272c4a", "#3b4268"],
  ["#1f1a33", "#322a50", "#4b4072"],
  ["#172129", "#24343f", "#38505a"],
  ["#36305a", "#564c88", "#857ab8"],
];

/** 小石子（地面小物）：地板外那一圈平地上，自己的種子（不插進 planGround 那一串）。 */
function pebbles({ room, seed, terrain: ter, atlas, px: PX }) {
  const { next: rng } = createVisualRng((seed ^ 0x5eb1e) >>> 0), out = [];
  const cells = [0, 1, 2].map((v) => atlas.cell(`ink|pebble|${v}`, () => paintPebble(v)));
  const { cell, x0, y0, cols, rows } = ter;
  for (let r = 0; r < rows; r += 2) for (let c = 0; c < cols; c += 2) {
    const k = r * cols + c;
    if (ter.walk[k] || ter.heights[k] !== 0 || ter.dist[k] < 0.6) continue;
    if (rng() > 0.22) continue;
    const x = x0 + c * cell + (rng() - 0.5) * cell, y = y0 + r * cell + (rng() - 0.5) * cell, f = cells[Math.floor(rng() * cells.length)];
    out.push({ id: `pebble:${out.length}`, kind: "pebble", frame: f.key, foot: { x, y }, footH: ter.heightAt(x, y), size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h }, lean: PITCH, sortY: y });
  }
  return out;
}
function paintPebble(v) {
  const w = 5 + v * 2, h = 3 + v, b = new PixelBuffer(w + 2, h + 2);
  b.ellipse(1 + w / 2, 1 + h / 2, w / 2, h / 2, INK_STONE[3], (dx, dy) => (dx + dy < -0.4 ? INK_STONE[5] : dx + dy < 0.3 ? INK_STONE[4] : INK_STONE[2]));
  b.outline(INK_OUTLINE);
  return { buf: b, ax: Math.round(1 + w / 2), ay: h + 1 };
}

export const INK_SCENE = {
  // 給人看的說明（演示頁 /demos/hd2d_zones/ 與截圖集讀；#62）
  // 量測擺件（第六輪 measured_props.js）的色盤：葉暗 → 亮、亮邊、樹皮、外框、花、岩、菇傘；painter＝視覺包的樹畫成庭園的松（雲朵狀的松針墊）、灌木與矮的小樹畫成修剪過的圓矮灌木（不是雪松、也不是一顆一顆的圓球）；
  // landmarkTreeMax＝視覺包地標裡外框超過 24 單位的「樹」不放（上百單位的合併網格，不是一棵樹：0005–0008、0024）
  plants: Object.freeze({ style: "conifer", leaf: ["#0d0b1a", "#17142c", "#231e40", "#332b57", "#463b70", "#5e5288"], rim: ["#b58b9c", "#dbb2ac"], bark: ["#1a1420", "#2b2030", "#3f2f40", "#56424f", "#715a62"], outline: "#07060e", flower: ["#dbb2ac", "#f1d8cf", "#8a6584"], rock: ["#27263e", "#3d3b57", "#5a5773", "#aeaabd"], cap: ["#332e57", "#5a3c5b", "#dbb2ac"], painter: paintInkGrowth, landmarkTreeMax: 24 }),
  about: {
    title: "靛痕庭",
    text: "夜色的石庭：靛灰的石頭、靛紫的松、粉色的櫻、枯樹，石燈籠發暖光。過了地板是一道靛灰石壁、往裡升高成台地，大石壓進地形變成粗塊面的 3D；鏡頭那一側往下一層架子，塞滿頂端接近地板的岩塊與松、櫻。",
    notes: [
      "黑色的墨池照地形補充包：「沒支撐的邊」（外面量不到地面）與橋、船兩邊是一片平的墨水＋石砌的岸；首領房整圈都是墨池。",
      "補充包的「往上的牆」是石壁、「低障礙」是一圈矮石、「沒判定」照決定 24–26（北、東、西高起來，南邊架子上的岩塊）。",
      "橋是木板橋面＋欄杆＋插進墨池的橋墩；不能走的拱橋畫在半空、鏡頭那一側壓低不擋視線；首領前廳的階梯是貼地的石階。",
      "首領房外圍加了一圈斷斷續續的墨柱（立在墨池裡）；起點房加了清洗石盆。",
      "量測地形的房間（第六輪）：45° 的岩坡貼一層一層的靛灰石壁、石面上有往下流的墨痕；淺窪是墨水的池面（細波紋、月光），往下很深的地方是墨淵（細碎的墨色濃淡、靛紫的霧、稀稀幾根墨柱），不再是一片黑；視覺包寬的樹畫成庭園的松（雲朵狀的松針墊），高瘦的照舊是針葉松，灌木與矮的小樹是一叢一叢的矮灌木；上百單位大的合併網格不當成樹。",
    ],
  },
  plant(ctx) {
    const objects = [...(PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? []), ...bossPillars(ctx)];
    const placed = placeObjects(ctx, objects, look);
    structures(ctx.terrain, objects, ctx.structures, { pool: -INK_RELIEF.pool }); // 橋、階梯、木樁、船（issue #63）
    const basin = placeObjects(ctx, startBasin(ctx), () => BASIN, { idPrefix: "basin" });
    const deep = ctx.terrain.measured ? placeObjects(ctx, deepPillars(ctx.terrain, ctx.seed), () => DEEP_PILLAR, { idPrefix: "fill" }) : null; // 量測地形：墨淵裡稀稀立幾根墨柱（看得出深度與形狀，不是一片黑）
    const onRock = (x, y) => { const t = ctx.terrain, k = vertexAt(t, x, y); return t.mat?.[k] === 1 || t.low?.[k] === 1; }; // 大石上、墨池裡不種
    fillScenery(ctx, FILL, { avoid: (x, y, half) => placed.avoid(x, y, half) || basin.avoid(x, y, half) || !!deep?.avoid(x, y, half) || onRock(x, y), shelf: true }); // 鏡頭那一側：岩塊之間的空隙種頂端接近地板的松與櫻
  },
  terrainPixel,
  // 量測地形（three_measured.js）：45° 的岩坡也貼石壁的圖樣（原本 52° 以上才貼，岩坡都是一片平的雜點）；每種頂點用靛痕庭自己的圖樣（m-…，舊房間的 relief 不變）；
  // 低處（淺窪＝原作的墨池）是墨水的池面、往下 4.5 單位以上是墨淵
  measured: { faceNy: 0.8, kinds: { ground: "m-ground", rock: "m-rock", low: "m-pool", deep: "m-deep", face: "m-face" }, deepBelow: 4.5 },
  relief: inkRelief,
  structureColors: STRUCTURE_COLORS,
  clutter: { tufts: TUFTS, extra: pebbles },
  light: (room) => (room.specRoom ? MEASURED_LIGHT : LIGHT),
  snapshot: { room: "room.spec_0009", seed: 4139 },
};
