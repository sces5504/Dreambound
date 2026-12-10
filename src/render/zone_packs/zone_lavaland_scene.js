// 熔脊（Zone_LavaLand，主題 "lavaland"）的 HD-2D 場景主題（issue #41；2026-12-09 照 #60／#63 的新做法重做）：炭黑的玄武岩火山脊。
// 呼叫者：zone_lavaland.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md、施工筆記 docs/hd2d/R5_KILNRIDGE.md。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「src/render/zone_packs/zone_lavaland_scene.js」。

import { hash2, valueNoise, createVisualRng } from "../pixel.js";
import { placeObjects, dropUnfit, nearSlope, arenaRing } from "../hd2d/placed.js";
import { fillScenery, rimFill } from "../hd2d/scenery_fill.js";
import { slantBlockPixel } from "../hd2d/scene_theme.js";
import { paintHookLantern } from "./zone_lavaland_theme.js";
import { paintBasaltRock, paintSpire, paintDeadTree, paintEmberShrub, paintCharStump, paintBarrel, paintCrate, paintPebble, paintFurnaceRuin, paintColdKilnHd, paintKilnGrowth } from "./zone_lavaland_scene_sprites.js";
import PLACEMENTS from "../../content/scene_placements/kilnridge.js";
import SURFACES from "../../content/scene_surfaces/kilnridge.js";
import { PITCH } from "../hd2d/camera.js";
import { placedStamps, shelfMasses, surfacesOf, stampRule, splitBig, vertexAt } from "../hd2d/relief_kit.js";
import { CLS } from "../hd2d/surface_codec.js";
import { visualOf } from "../hd2d/visual_data.js";

/** 掛在高處的東西（底部離地板超過這個高度的石筍）：俯視的新畫面沒有洞頂，不畫（同礦潮穴）。 */
const HANGING_B = 2.5;
/** 地標（破爐環的每一段、舊窯、燈箱）離規格物件的佔地不到這麼遠，那個物件就不放。 */
const CLEAR = 2.2;
const LANTERN_LIGHT = { r: 3, color: [1, 0.66, 0.36], intensity: 0.6, lift: 2.2 };

/** 壓進地形的大岩：岩石類、佔地長邊 ≥ 3、高 ≥ 0.8（小的照舊是立牌；整個在地板下的 B1、S8 不壓）；高出所在地形 1.2–5.5。 */
const stampOf = stampRule({ kinds: ["rock", "cliff", "wall"], long: 3, high: 0.8, clamp: [1.2, 5.5] });

const ROCK = { kind: "rock", key: "kr|rock", paint: (w, h, v) => paintBasaltRock(w, h, v), maxPiece: 3.2, minW: 0.8, maxW: 3.4, minH: 0.6, maxH: 2.4, top: 0.5 };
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

/** 擺放資料的一個物件 → 怎麼畫（placed.js 的 look；null＝不畫：橋與階梯（熔脊沒有）、太矮的、掛在高處的、壓進地形的大岩、看不出是什麼的）。 */
function look(o) {
  if (o.k === "bridge" || o.k === "stairs") return null;
  if (o.h < 0.5) return null; // 平貼在地上的碎石（lava_s_rock_*）、矮凳
  const name = o.n;
  if (o.k === "stalactite") return o.b > HANGING_B ? null : SPIRE;
  if (o.k === "tree" || /^SM_DT\d/i.test(name)) return DEAD_TREE; // TRUNK、PT_Fruit_Tree_01_dead、SM_DT5／DT9（枯樹，跟 TRUNK 擺在同幾間房）
  if (o.k === "bush") return SHRUB; // Plant
  if (o.k === "structure") {
    if (/barrel/i.test(name)) return { kind: "barrel", key: "kr|barrel", paint: (w, h) => paintBarrel(w, h), variants: 1, maxPiece: 1.2, minW: 0.6, maxW: 1.2, minH: 0.7, maxH: 1.3, top: 0.3, center: true };
    if (/crate|wagon/i.test(name)) return { kind: "crate", key: "kr|crate", paint: (w, h) => paintCrate(w, h), variants: 1, maxPiece: 1.5, minW: 0.8, maxW: 1.5, minH: 0.6, maxH: 1.3, top: 0.35, center: true };
    return null;
  }
  if (name === "7") return SMALL_ROCK; // 只有編號的小物件（2 單位見方、1–2.5 高，擺在火棘叢旁）：畫成小石頭
  if (o.k === "rock" || o.k === "wall" || o.k === "cliff") return stampOf(o) ? null : ROCK; // 大的壓進地形（relief 的 stamps）
  return null; // other：Distortion（熔溝上的熱氣扭曲體積）…
}

/**
 * 首領房：場地外圍一圈低矮的破爐環（規格「首領房用低矮破爐環」）——站在升高的岩脊上、離可走格 1.8–4 單位，每 4 段缺一段；
 * 那個方向沒有岩脊（熔溝、往下的崖）就退一步站在地板外那一圈平地上；南邊那一段（鏡頭那一側、入口走道）不放。
 */
function furnaceRing(ctx) {
  const ter = ctx.terrain; // 原版佈局的首領場地 { at: [x, y], r }（熔脊的 r＝23）
  return arenaRing(ctx, { count: 32 }, (x, y, k) => {
    if (ter.walk[k] || ter.low[k]) return null;
    if (ter.heights[k] === 0 && ter.dist[k] >= 1 && ter.dist[k] <= 1.4) return "rim";
    if (!ter.rise[k] || ter.dist[k] < 1.8 || ter.heights[k] < 0.3) return null;
    return ter.dist[k] <= 4 ? "here" : "stop";
  }).map(({ i, x, y }) => ({ k: "furnace", n: "FurnaceSegment", v: i % 3, x, y, w: 3.4, d: 0.9, a: 0, h: 1.4, b: 0 }));
}
const FURNACE = [0, 1, 2].map((v) => ({ kind: "furnace", fixed: { key: `kr|furnaceruin|${v}`, paint: () => paintFurnaceRuin(v) } })); // HD-2D 自己的畫法（舊畫面照舊用 zone_lavaland_theme.js 的 paintFurnaceSegment）

/** 地標放在 (ax, ay) 附近（placed.js nearSlope）：岩脊上離地板 lo–hi 單位的點；遠很多就站在平地上（幾乎整圈都是熔溝的商人房）。熔溝裡不放。 */
const landmarkSpot = (ter, ax, ay, lo, hi) => nearSlope(ter, ax, ay, lo, hi, { skip: (k) => ter.walk[k] || ter.low[k] });
/** 起點房的冷灰舊窯（出生點旁）、商人房的鐵鉤燈箱（商人站在 room.altar，src/run/session.js 的 loot.merchant）。 */
function landmarks(ctx) {
  const { room, terrain: ter } = ctx;
  if (room.type === "rest" && room.heroSpawn && !room.specRoom?.endsWith("a")) {
    const p = landmarkSpot(ter, room.heroSpawn.x, room.heroSpawn.y, 2.2, 3.5);
    if (p) return [{ k: "kiln", n: "ColdKiln", x: p.x, y: p.y, w: 2.6, d: 1.6, a: 0, h: 2.4, b: 0 }];
  }
  if (room.type === "merchant" && room.altar) {
    const p = landmarkSpot(ter, room.altar.x, room.altar.y, 1.2, 2.5);
    if (p) return [{ k: "lantern", n: "HookLantern", x: p.x, y: p.y, w: 1, d: 0.6, a: 0, h: 3.2, b: 0 }];
  }
  return [];
}
const KILN = { kind: "kiln", fixed: { key: "kr|coldkilnhd", paint: () => paintColdKilnHd() } }; // HD-2D 自己的畫法（舊畫面照舊用 paintColdKiln）
const LANTERN = { kind: "lantern", fixed: { key: "kr|hooklantern", paint: () => paintHookLantern() }, light: LANTERN_LIGHT };

/**
 * 補滿用的立牌（照雜湊平均挑，所以種類的比例＝列的個數：岩塊與岩柱多、枯樹與火棘叢少；架子上挑頂端最接近地板的那一種）：
 * 岩柱含 5–6.5 單位高的（架子 −5 與低一層的地面要高的才冒得到地板邊）、枯樹兩種大小、火棘叢、燒焦的樹樁。
 */
const FILL = [
  ...[[40, 32, 0], [56, 40, 1], [28, 24, 2], [44, 36, 3]].map(([w, h, v]) => ({ key: `kr|rock|${w}x${h}|${v}`, paint: () => paintBasaltRock(w, h, v), kind: "rock" })),
  ...[[24, 56, 0], [16, 40, 1], [32, 64, 2], [20, 84, 4], [30, 96, 5], [24, 104, 6]].map(([w, h, v]) => ({ key: `kr|spire|${w}x${h}|${v}`, paint: () => paintSpire(w, h, v), kind: "spire" })),
  ...[[56, 80, 1], [64, 96, 2]].map(([w, h, v]) => ({ key: `kr|deadtree|${w}x${h}|${v}`, paint: () => paintDeadTree(w, h, v), kind: "tree" })),
  ...[[40, 34, 0], [28, 24, 1]].map(([w, h, v]) => ({ key: `kr|shrub|${w}x${h}|${v}`, paint: () => paintEmberShrub(w, h, v), kind: "shrub" })),
  { key: "kr|stump|22x20|0", paint: () => paintCharStump(22, 20, 0), kind: "stump" },
];

/** 形狀（要換樣子只改這一段）：岩脊比預設高一點點；熔溝的熔岩面 −2.4；南邊架子上一片頂端接近地板的岩塊。 */
const KR_RELIEF = {
  lip: 2.6, climb: 2.4, step: 0.8, drop: 2.2, shelf: 5, pool: 2.4,
  shelfMasses: { step: 2.6, size: [2.2, 4.4], top: [-0.2, -0.85], density: 0.75 },
  ragged: { reach: 2.5, far: 2 }, // 離地板遠的岩脊與熔溝的交界照雜訊長出參差的岩塊，不是一條直線（terrain_relief.js；審查修正 R9 #9）
};
/**
 * 補充包的「往下的崖」裡內外量到同一個低的面（基準面）在熔脊很少（多數房間 0–8%；0037 八成、0038 三成多、0039 一成多），其他房間怎麼選畫面幾乎一樣。
 * 使用者 2026-12-10 決定照補充包往下（同暮穗林）：0037、0038 北邊是低一層的碎石地；換成 "unresolved" 就是一道高起來的岩脊（對照 docs/img/hd2d/r41/r41_ab_*）。
 * 沒支撐的邊＝熔溝。
 */
const BASE_PLANE = "down";

function kilnRelief(room) {
  const objects = PLACEMENTS[room.specRoom?.slice(5)] ?? [];
  const placed = placedStamps(splitBig(objects, stampOf), stampOf);
  const seed = Math.round(room.w * 41 + room.h);
  return {
    ...KR_RELIEF, surfaces: surfacesOf(SURFACES, room), basePlane: BASE_PLANE, open: "pool",
    stamps: (m) => {
      const inTrench = (s) => { // 中心落在熔溝那一側的大岩不壓（不然一大塊岩堆把補充包說的熔溝填掉）
        const k = vertexAt(m, s.x, s.y);
        return k >= 0 && k < m.dist.length && m.field && m.field.far[k] - 1 === CLS.unsupported_edge && !(m.field.band[k] && m.field.bandD[k] <= m.field.farD[k]);
      };
      return [...placed.filter((s) => !inTrench(s)), ...shelfMasses(m, { ...KR_RELIEF.shelfMasses, seed })];
    },
  };
}

/** 熔溝邊上的小東西（矮的火棘叢、燒焦的樹樁、矮岩柱、小石；scenery_fill.js rimFill）：外面是熔溝的那幾段邊，地板外那一圈平地稀稀地長一點（同礦潮穴的深坑邊）。 */
const RIM_PAINT = { shrub: paintEmberShrub, stump: paintCharStump, spire: paintSpire, rock: paintBasaltRock };
const RIM = [[20, 18, 2, "shrub"], [18, 16, 1, "stump"], [14, 30, 3, "spire"], [20, 16, 4, "rock"]].map(([w, h, v, kind]) => ({ key: `kr|${kind}|${w}x${h}|${v}`, paint: () => RIM_PAINT[kind](w, h, v), kind }));

/** 柱狀玄武岩的崖面（岩脊、熔溝壁）：直的六角柱一根根（每根 6–9 像素寬、受光的左緣、背光的右緣）、很少的橫斷口（每根錯開，不像磚）、偶爾一小段暗橙的裂光、灰。x＝沿著崖、y＝往下。 */
const FACE = [[22, 17, 22], [36, 28, 34], [52, 41, 46], [72, 57, 60], [96, 78, 78]];
function facePixel(x, y) {
  let col = 0, x0 = 0;
  while (x0 + 6 + Math.floor(hash2(col, 0, 401) * 4) <= x) { x0 += 6 + Math.floor(hash2(col, 0, 401) * 4); col++; } // 柱的寬照雜湊（64 像素內幾根）
  const cw = 6 + Math.floor(hash2(col, 0, 401) * 4), rx = x - x0, tone = 1 + Math.floor(hash2(col, 1, 401) * 2);
  if (x0 + cw > 64 && rx >= 64 - x0) return FACE[0]; // 最後一根被 64 切掉：縫
  const yy = y + Math.floor(hash2(col, 2, 401) * 32), seg = Math.floor(yy / 32), jy = yy % 32; // 橫的斷口：每根錯開、32 像素才一道、有的不斷（直的長柱，不像磚）
  const brk = jy === 0 && hash2(col, seg, 402) > 0.35;
  if (rx === 0) return FACE[0]; // 柱與柱的縫
  if (brk) return hash2(col, seg, 403) > 0.8 ? [118, 52, 34] : FACE[0]; // 斷口；偶爾透一點暗橙（少量暖色裂光）
  if (jy === 1 && hash2(col, seg, 402) > 0.35) return FACE[Math.min(4, tone + 1)]; // 斷口下緣受光
  if (rx === 2 && (yy >> 3) % 3 === 0 && hash2(col, yy >> 3, 404) > 0.6) return FACE[Math.max(0, tone - 1)]; // 柱面上細細的節理
  if (rx === 1) return FACE[Math.min(4, tone + 1)]; // 受光的左緣
  if (rx === cw - 1) return FACE[Math.max(0, tone - 1)]; // 背光的右緣
  if (hash2(x, y, 405) > 0.985) return [88, 82, 86]; // 灰
  return hash2(x >> 1, y >> 1, 407) > 0.9 ? FACE[Math.max(0, tone - 1)] : FACE[tone];
}

/** 大岩的側面：斜斜碎開的岩塊（跟岩脊的直柱分開）、縫裡一點灰（scene_theme.js slantBlockPixel）。 */
const ROCKFACE = [[26, 20, 25], [42, 33, 38], [60, 47, 51], [86, 68, 70]];
const rockfacePixel = (x, y) => slantBlockPixel(ROCKFACE, x, y, { toneSalt: 323, fleckSalt: 325, seam: (sx, sy) => (hash2(sx, sy, 321) > 0.85 ? [70, 64, 68] : ROCKFACE[0]) });

/**
 * 地形貼圖（scene_theme.js 的 terrainPixel）：T＝zone_lavaland_theme.js 的 lavaland 主題（dirt＝暗玄武岩）。
 *   face＝岩脊、熔溝壁的崖面（柱狀玄武岩）；rockface／rock＝大岩的側面與頂面；pool＝熔溝的熔岩面（冷卻的黑殼、殼縫裡壓低亮度的暗橙熔流）；
 *   moss＝升高的岩脊頂（暗玄武岩夾灰燼、很少的細橙裂紋）；cliff＝低一層的地面與架子（炭黑的碎石地、沒有熔流）；deep＝外圍深處。
 */
function terrainPixel(T, kind, x, y) {
  if (kind === "face") return facePixel(x, y);
  if (kind === "rockface") return rockfacePixel(x, y);
  if (kind.startsWith("m-")) return measuredPixel(kind, x, y);
  const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "pool") { // 熔溝：冷卻的黑殼為主（一塊塊的殼、殼緣亮一點），只有一部分殼縫透出壓低亮度的暗橙熔流（亮度壓在預警以下）
    const v = Math.abs(valueNoise(x / 9, y / 5, 37) - 0.5), hot = valueNoise(x / 22, y / 14, 43); // hot：這一帶的殼縫有沒有熔流（大約四成的地方有）
    if (v < 0.028 && hot > 0.48) return hot > 0.66 ? [150, 64, 28] : [112, 44, 22];
    if (v < 0.05) return hot > 0.45 ? [70, 30, 20] : [16, 11, 13]; // 殼縫：有熱的透一點暗紅，冷的是黑的
    if (v < 0.065) return [50, 38, 40]; // 殼緣受光
    const k = 0.72 + n * 0.28;
    return [30 * k, 22 * k, 24 * k];
  }
  if (kind === "rock") { // 大岩的頂面：炭黑、積灰
    if (fine > 0.95) return [92, 84, 88];
    return [[46, 36, 41], [60, 47, 51], [76, 60, 63]][Math.min(2, Math.floor(n * 2 + fine * 0.8))];
  }
  if (kind === "moss") { // 岩脊頂：主題的暗玄武岩＋灰燼點＋很少的一小段細橙裂紋
    const crack = Math.abs(((x * 0.8 + y + hash2(x >> 4, y >> 4, 23) * 26) % 24) - 12) < 0.6 && hash2(x >> 3, y >> 3, 29) > 0.93;
    if (crack) return fine > 0.5 ? [132, 64, 40] : [86, 40, 28];
    if (fine > 0.93) return [92, 82, 84]; // 灰燼
    const b = T.dirt[Math.min(4, Math.floor(n * 2.4 + fine * 0.6))];
    return [b[0] * 0.85, b[1] * 0.85, b[2] * 0.85];
  }
  if (kind === "cliff") { // 低一層的地面、架子：炭黑的碎石地（一顆一顆的小石頭，亮的上緣），沒有熔流
    const pebble = hash2(x >> 2, y >> 2, 41) > 0.76, edge = pebble && !(hash2(x >> 2, (y - 1) >> 2, 41) > 0.76);
    if (edge) return [70, 58, 62];
    if (pebble) return [44, 35, 40];
    if (fine > 0.95) return [64, 58, 62]; // 灰
    const k = 0.75 + n * 0.2;
    return [34 * k, 27 * k, 31 * k];
  }
  const k = 0.55 + fine * 0.15;
  return [18 * k, 13 * k, 16 * k];
}

// ───────────── 第六輪：量測地形的圖樣（three_measured.js 照 LAVALAND_SCENE.measured 的 kind 名字要；舊房間的 relief 不用這幾種） ─────────────

/** 64 像素一圈接起來的平滑雜訊（n×n 格、格點照雜湊、smoothstep 內插）：圖樣重複鋪的時候接縫看不出來。 */
function wrapNoise(x, y, n, salt) {
  const s = 64 / n, fx = x / s, fy = y / s, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  const g = (a, b) => hash2(((a % n) + n) % n, ((b % n) + n) % n, salt);
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  return (g(i, j) * (1 - su) + g(i + 1, j) * su) * (1 - sv) + (g(i, j + 1) * (1 - su) + g(i + 1, j + 1) * su) * sv;
}

/**
 * 一格一格的柱頂（蜂巢狀：n 列、每隔一列錯開半格、中心抖動，64 像素一圈接起來；n 要是偶數）：回傳 { tone（這一格 0–1）, edge（離縫多近：0＝縫上）, ux, uy（離中心的方向） }。
 * 柱狀玄武岩從上面看就是一格一格多邊形的柱頂；冷掉的熔岩殼也用它（格大一點、抖動大一點）。
 */
function basaltCell(x, y, n, salt, jitter = 0.18, ny = n) {
  const s = 64 / n, sy = 64 / ny, r0 = Math.floor(y / sy); // ny＝列數（不給＝n；格高 64/ny，比格寬大＝直的長格）
  let d1 = 1e9, d2 = 1e9, best = null;
  for (let r = r0 - 1; r <= r0 + 1; r++) {
    const wr = ((r % ny) + ny) % ny, off = wr & 1 ? s / 2 : 0, c0 = Math.floor((x - off) / s);
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      const wc = ((c % n) + n) % n;
      const px = (c + 0.5) * s + off + (hash2(wc, wr, salt) - 0.5) * 2 * jitter * s, py = (r + 0.5) * sy + (hash2(wr, wc, salt + 1) - 0.5) * 2 * jitter * sy;
      const d = Math.hypot(x + 0.5 - px, (y + 0.5 - py) * (s / sy)); // 照格的長寬比算距離：縫的粗細上下左右一樣
      if (d < d1) { d2 = d1; d1 = d; best = { wc, wr, px, py }; } else if (d < d2) d2 = d;
    }
  }
  return { tone: hash2(best.wc, best.wr, salt + 2), edge: d2 - d1, ux: (x + 0.5 - best.px) / s, uy: (y + 0.5 - best.py) / sy };
}

/** 柱頂的石色（暗 → 亮；規格包的崖色是偏灰的 0.31／0.29／0.29）、柱與柱的縫、積灰（規格包地表那一層的灰白 0.67）。 */
const CAP = [[34, 27, 31], [44, 36, 40], [54, 45, 48], [64, 54, 56], [80, 69, 70]];
const JOINT = [24, 18, 21], ASHC = [88, 82, 84];
/** 地面：規格包的暗栗色泥土（0.22／0.13／0.13）與灰（偏灰的白）一大片一大片混著。 */
const DIRT = [50, 37, 39], ASHG = [64, 59, 61];

/**
 * 量測地形的四種圖樣（x、y＝圖樣裡的像素 0–63；1 單位 16 像素）：
 *   m-rock＝岩塊（地標壓進來的、陡一點的岩坡）的頂面：一格一格的玄武岩柱頂（約 0.7 單位）、暗的縫、受光的左上斜邊、背光的右下、有的柱頂斷得低一點（暗）、一片片積灰（不是一片灰色雜點）；
 *   m-ground＝平緩的地面：暗栗色的泥土與灰一大片一大片混著、一顆顆小石頭（亮的上緣）；
 *   m-low＝低一層的地面：同 m-ground 暗一點、碎石多、灰少；
 *   m-deep＝很深的地方（地形的底面）：冷掉的熔岩殼——大塊的黑殼、殼緣受光，只有很少的殼縫透一點壓低亮度的暗橙（規格：不要把降低處都填成熔岩）。
 */
function measuredPixel(kind, x, y) {
  const fine = hash2(x >> 1, y >> 1, 501);
  if (kind === "m-rock") {
    const T64 = (Math.PI * 2) / 64, wx = x + 1.5 * Math.sin(y * T64 * 3 + 1), wy = y + 1.5 * Math.sin(x * T64 * 2 + 2); // 柱頂的邊稍微歪（天然的節理，不是鋪好的六角磚）
    const c = basaltCell(((wx % 64) + 64) % 64, ((wy % 64) + 64) % 64, 4, 503, 0.22);
    if (c.edge < 0.9) return hash2(x, y, 505) > 0.99 && wrapNoise(x, y, 2, 507) > 0.62 ? [104, 44, 26] : JOINT; // 縫（極少數透一點暗橙）
    let t = c.tone < 0.22 ? 0 : 1 + Math.floor((c.tone - 0.22) * 3.2); // 每根柱頂高低不同＝明暗不同；斷得低的暗
    const lit = c.ux + c.uy;
    if (c.edge < 1.9 && lit < -0.1) t += 1; // 柱頂受光的左上緣
    else if (c.edge < 1.9 && lit > 0.1) t -= 1; // 背光的右下緣
    else if (c.uy > 0.12 && c.tone > 0.5) t -= 1; // 高的柱頂下半稍暗（平的頂面也有一點明暗，不是一塊塊一樣的磚）
    if (wrapNoise(x, y, 4, 509) > 0.78 && fine > 0.55) return ASHC; // 幾小片積灰（不是滿地的灰點）
    return CAP[Math.max(0, Math.min(4, t))];
  }
  if (kind === "m-face") { // 量測地形的岩坡（崖面）：一截一截直的玄武岩柱段（約 0.5 單位寬、1 單位高、錯開），不是連續的長直線——斜坡朝東西的地方圖樣會轉 90°，長直線會變成人字紋
    const c = basaltCell(x, y, 8, 531, 0.2, 4);
    if (c.edge < 0.9) return hash2(x, y, 533) > 0.99 && wrapNoise(x, y, 2, 535) > 0.62 ? [118, 52, 34] : Math.abs(c.uy) > 0.3 ? FACE[1] : FACE[0]; // 縫：柱與柱之間（直的）暗、柱身的橫斷口淡一點（極少數透一點暗橙）
    let t = 1 + Math.floor(c.tone * 2);
    if (c.edge < 1.8 && c.ux < -0.2) t += 1; // 受光的左緣
    else if (c.edge < 1.8 && c.ux > 0.25) t -= 1; // 背光的右緣
    else if (c.edge < 1.8 && c.uy < -0.3) t += 1; // 斷口下緣受光
    if (fine > 0.985) return [88, 82, 86]; // 灰
    return FACE[Math.max(0, Math.min(4, t))];
  }
  if (kind === "m-deep") {
    const c = basaltCell(x, y, 4, 511, 0.32), hot = wrapNoise(x, y, 4, 513);
    if (c.edge < 1.2) return hot > 0.72 && c.edge < 0.6 ? [140, 58, 28] : hot > 0.64 ? [84, 34, 20] : [17, 12, 14]; // 殼縫：熱的那一小帶透一點暗橙（最亮同舊的熔溝，壓在預警以下）
    if (c.edge < 2.4 && c.ux + c.uy < -0.05) return [64, 51, 52]; // 殼緣受光
    const k = 0.84 + c.tone * 0.24 + fine * 0.06;
    return [42 * k, 32 * k, 34 * k];
  }
  // m-ground／m-low
  const low = kind === "m-low", mixA = wrapNoise(x, y, 4, 521) * 0.7 + wrapNoise(x, y, 8, 523) * 0.3;
  const p = basaltCell(x, y, 8, 525, 0.3), pebble = p.tone > (low ? 0.66 : 0.8) && p.edge > 1.2;
  if (pebble && p.uy < -0.16) return low ? [58, 50, 52] : [66, 58, 59]; // 小石頭的上緣受光（低對比：高起來的台地離鏡頭近、被景深糊開也不會變成一片亮點）
  if (pebble) return low ? [34, 28, 31] : [40, 33, 36];
  const a = Math.min(1, Math.max(0, (mixA - (low ? 0.6 : 0.45)) * 3)); // 灰的比例（低處灰少）
  const m = (low ? 0.76 : 0.84) * (0.92 + fine * 0.14); // 比岩塊的柱頂暗一點（高起來的岩塊看得出來）
  return [0, 1, 2].map((i) => (DIRT[i] * (1 - a) + ASHG[i] * a) * m);
}

/** 量測地形的岩塊上補滿的範圍：離地板 reach 單位內、照雜湊留 keep 的候選點（其他照補滿的規則）。 */
const ROCK_FILL = { reach: 7, keep: 0.4 };

/** 量測地形「往下很深的地方」從這麼低（單位，跟地板比）開始、離地板至少這麼遠才長東西；每格 DEEP_STEP 單位一個候選點。 */
const DEEP_BELOW = -6, DEEP_DIST = 3, DEEP_STEP = 3.2;
/**
 * 量測地形的深處（地形底面）：照雜湊稀稀放玄武岩柱（約 2 成）與岩塊（約 1 成）——擺放資料的物件格式（look 照石筍與岩石畫）。看得出深度與形狀，不是一片黑。
 * 只是裝飾：不碰模擬、不改地形、不發光（熔脊的戰鬥房沒有發光的景物）；離地板 DEEP_DIST 以上（頂端蓋進地板的由 scenery.js 的決定 41 拿掉）。
 */
function deepGrowth(ter, seed, packNear) {
  const out = [], { cell, x0, y0, cols, rows } = ter;
  for (let gy = y0 + 1, j = 0; gy < y0 + (rows - 1) * cell - 1; gy += DEEP_STEP, j++) for (let gx = x0 + 1, i = 0; gx < x0 + (cols - 1) * cell - 1; gx += DEEP_STEP, i++) {
    const x = gx + (hash2(i, j, seed + 81) - 0.5) * DEEP_STEP * 0.8, y = gy + (hash2(i, j, seed + 82) - 0.5) * DEEP_STEP * 0.8, k = vertexAt(ter, x, y);
    if (k < 0 || k >= ter.heights.length || ter.walk[k] || ter.heights[k] > DEEP_BELOW || ter.dist[k] < DEEP_DIST) continue;
    if ([[-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5]].some(([dx, dy]) => { const q = vertexAt(ter, x + dx, y + dy); return q < 0 || q >= ter.heights.length || ter.heights[q] > DEEP_BELOW; })) continue; // 四周 1.5 單位也是深處（不貼著岩壁的腳）
    if (packNear?.(x, y, 1.2)) continue; // 視覺包的植物站的地方讓給它
    const r = hash2(i, j, seed + 83), [w, h] = r < 0.2 ? DEEP_SPIRES[Math.floor(hash2(j, i, seed + 84) * DEEP_SPIRES.length)] : DEEP_ROCKS[Math.floor(hash2(j, i, seed + 86) * DEEP_ROCKS.length)];
    if (r < 0.2) out.push({ k: "stalactite", n: "DeepSpire", x, y, w, d: 1, a: 0, h, b: 0 });
    else if (r < 0.3) out.push({ k: "rock", n: "DeepRock", x, y, w, d: 1, a: 0, h, b: 0 });
  }
  return out;
}
/** 深處的岩柱與岩塊只用這幾種大小（寬、高；單位）：同一種大小共用貼圖集的格（連續的大小一根一格）。 */
const DEEP_SPIRES = [[1.2, 3], [1.6, 4.5], [2.4, 3.5], [2.8, 5.5]], DEEP_ROCKS = [[1.4, 0.9], [2.2, 1.3]];

/**
 * 量測地形：視覺包的植物（高 1 以上，和地標裡的樹）站的地方——(x, y) 半寬 half 的東西放在這裡會不會佔走它（同 measured_props.js 的 taken：區域主題先放的東西會讓視覺包的植物不放）。
 * 區域主題補滿的岩柱、岩塊與深處的東西讓給視覺包（決定 36：視覺包的植物照放）；照擺放資料放的物件與地標不讓。沒有視覺資料＝null。
 */
function packSpots(ctx) {
  const vis = ctx.terrain.measured ? visualOf(ctx.world.roomId) : null;
  if (!vis) return null;
  const S = 2, grid = new Map(), add = (x, y, w) => { const k = `${Math.floor(x / S)},${Math.floor(y / S)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push([x, y, w]); };
  for (const p of vis.instances) { const P = vis.protoOf(p.proto); if (P && P.h * p.hs >= 1) add(p.x, p.y, Math.max(P.w, P.d) * p.ws); }
  for (const l of vis.landmarks) if (l.k === "tree" && !l.f) { const [ax, ay, bx, by] = l.b; add((ax + bx) / 2, (ay + by) / 2, Math.min(6, Math.max(bx - ax, by - ay))); }
  return (x, y, half) => {
    const gx = Math.floor(x / S), gy = Math.floor(y / S);
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) for (const [px, py, w] of grid.get(`${gx + i},${gy + j}`) ?? []) if (Math.hypot(px - x, py - y) < Math.max(0.8, (2 * half + w) * 0.3) + 0.3) return true;
    return false;
  };
}

/** 深處的岩柱照擺放資料的石筍畫；岩塊照小岩石畫、腳底在中心（不往南挪到旁邊的岩壁上）。 */
const DEEP_LOOK = (o) => (o.n === "DeepRock" ? { ...SMALL_ROCK, center: true } : look(o));

/** 光與霧：dof＝架子上的岩塊頂端接近地板，不糊（issue #60）。舊房間照這一組（霧帶一點暖色：熔溝上的蒸氣）。 */
const LIGHT = { fog: { color: [0.1, 0.055, 0.042], max: 0.5, belowMax: 0.8 }, dof: { pitNear: 3, pitFar: 10 } };
/**
 * 量測地形的房間（原版房間）：往下很深的地方（地形底面，0032、0035 四成的頂點低 7 以上、0026a 八成）原本被 0.8 的近黑霧整片吃掉＝一大片黑（規格：不能用大面積黑暗蓋住地形）。
 * 霧暖一點、亮一點、往下最多 0.55：冷掉的熔岩殼與深處的玄武岩柱看得出來，越深越朦朧。
 */
const MEASURED_LIGHT = { fog: { color: [0.18, 0.1, 0.075], max: 0.42, belowMax: 0.55 }, dof: { pitNear: 3, pitFar: 10 } };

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
  // 量測擺件（第六輪 measured_props.js）的色盤：葉暗 → 亮、亮邊、樹皮、外框、花、岩、菇傘；painter＝視覺包的樹、灌木、小岩石畫成燒焦的枯樹、火棘叢、玄武岩塊（同照擺放資料放的；原本是棕色的 Y 字樹幹與橘色圓球）；
  // 葉色＋亮邊＝視覺包的草（預設的草叢畫法）：焦枯的草（同舊畫面主題的草叢顏色），不是橘紅色
  plants: Object.freeze({ style: "bare", leaf: ["#24191a", "#33241f", "#4e3a34", "#664a40", "#7a5a48", "#8a6450"], rim: ["#a07858", "#c08a60"], bark: ["#2a1d18", "#45302a", "#644538", "#86604a", "#a07858"], outline: "#0c0809", flower: ["#e0803a", "#f0b060", "#a04030"], rock: ["#1e1618", "#2c2224", "#3d3032", "#54423f"], cap: ["#3d3032", "#6b2a22", "#a85232"], painter: paintKilnGrowth }),
  // 量測地形（three_measured.js）：45° 的岩坡也貼柱狀玄武岩的崖面（地板旁邊最陡 45°，原本 52° 以上才貼，岩坡都是一片平的雜點）；每種頂點用熔脊自己的圖樣（m-…，舊房間的 relief 不變）
  measured: { faceNy: 0.8, kinds: { ground: "m-ground", rock: "m-rock", low: "m-low", deep: "m-deep", face: "m-face" }, deepBelow: 7 },
  about: {
    title: "熔脊",
    text: "炭黑的玄武岩火山脊。地板照地形補充包：北、東、西多半是一根根柱狀節理的岩脊（比地板明顯高）；外面量不到地面的地方是熔溝——一道岩殼崖面往下到冷卻的黑殼，殼縫裡有壓低亮度的暗橙熔流；真的往下的地方是低一層的碎石地，枯樹與岩柱從那裡長上來。鏡頭那一側往下一層架子，塞滿頂端接近地板的岩塊。大岩堆是粗塊面的 3D，霧帶一點暖色。",
    notes: [
      "補充包的「往下的崖」裡內外量到同一個低的面（基準面）這一區很少：照補充包往下畫成低一層的碎石地（只有 0037、0038、0039 看得出差別）。改成高起來只要把 BASE_PLANE 換成 \"unresolved\"（對照圖 docs/img/hd2d/r41/r41_ab_*）。",
      "熔岩只畫在補充包「沒支撐的邊」（熔溝）；低一層的地面與架子是碎石，沒有熔流，地形也不發光（亮度在預警以下）。",
      "很大的岩堆壓進地形、切成幾塊高低不一的 3D 岩塊；小岩石、玄武岩柱（規格的石筍）、燒焦的枯樹、火棘叢重畫；熔脊自己的植物是枯樹、火棘叢與燒焦的樹樁。",
      "只有商人房的鐵鉤燈箱發光；起點的舊窯是熄的，戰鬥房沒有發光的景物。熔脊沒有橋與階梯。",
      "首領房外圍一圈破爐環殘段，南邊那一段不放；沒有岩脊的方向站在熔溝邊的平地上。",
      "量測地形的房間（第六輪）：岩坡貼柱狀玄武岩的崖面、岩塊頂面是一格一格的玄武岩柱頂（有縫、受光的斜邊、一片片積灰）、地面是暗栗色泥土夾灰；往下很深的地方是暖色的霧裡看得到的冷熔岩殼與稀稀的玄武岩柱，不再是一片黑；視覺包的樹與灌木畫成燒焦的枯樹與火棘叢、草是焦枯的草。",
    ],
  },
  plant(ctx) {
    const segs = furnaceRing(ctx), spots = landmarks(ctx);
    const ring = placeObjects(ctx, segs, (o) => FURNACE[o.v], { idPrefix: "furnace" });
    const marks = placeObjects(ctx, spots, (o) => (o.k === "kiln" ? KILN : LANTERN), { idPrefix: "landmark" });
    const mine = [...segs, ...spots];
    const objs = (PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? []).filter((o) => !NATURAL.has(look(o)) || !mine.some((s) => near(o, s.x, s.y, CLEAR))); // 地標旁邊的規格岩石、岩柱、枯樹讓開（木桶木箱留著）
    const from = ctx.trees.length, placed = placeObjects(ctx, objs, look);
    const ter = ctx.terrain;
    dropUnfit(ctx, from, { skip: (b, k) => ter.low[k] }); // 熔溝裡不種東西（決定 26）
    const lowAt = (x, y) => { const k = vertexAt(ter, x, y); return k >= 0 && k < ter.low.length && ter.low[k] === 1; };
    const packNear = packSpots(ctx); // 量測地形：視覺包的植物站的地方（補滿的東西讓開）
    const deep = ter.measured ? placeObjects(ctx, deepGrowth(ter, ctx.seed, packNear), DEEP_LOOK, { idPrefix: "fill" }) : null; // 量測地形：往下很深的地方稀稀長玄武岩柱與岩塊（看得出深度與形狀，不是一片黑）
    // 大岩上、熔溝裡、熔溝邊 1.2 單位內（窄窄的岩脊尖上）不種；量測地形的岩塊（地標壓進來的大片玄武岩，0043、0050 七成的頂點）上面離地板 ROCK_FILL.reach 單位內稀稀長岩柱與岩塊
    // （不然是一片光禿的平台；全部照補滿的密度種，首領房 0026 會多出五百多個立牌）
    const rockBare = (x, y) => { const k = vertexAt(ter, x, y); return ter.mat?.[k] === 1 && (!ter.measured || ter.dist[k] > ROCK_FILL.reach || hash2(Math.round(x * 2), Math.round(y * 2), 611) > ROCK_FILL.keep); };
    const blocked = (x, y) => rockBare(x, y) || lowAt(x, y) || lowAt(x - 1.2, y) || lowAt(x + 1.2, y) || lowAt(x, y - 1.2) || lowAt(x, y + 1.2);
    const avoid = (x, y, half) => placed.avoid(x, y, half) || ring.avoid(x, y, half) || marks.avoid(x, y, half) || !!deep?.avoid(x, y, half) || blocked(x, y) || !!packNear?.(x, y, half);
    fillScenery(ctx, FILL, { avoid, shelf: true });
    rimFill(ctx, (x, y, half) => placed.avoid(x, y, half) || ring.avoid(x, y, half) || marks.avoid(x, y, half) || ter.mat?.[vertexAt(ter, x, y)] === 1 || !!packNear?.(x, y, half), { cells: RIM, edge: (k) => ter.low[k], skip: (k) => ter.low[k] });
  },
  terrainPixel,
  relief: kilnRelief,
  clutter: { extra: pebbles }, // 草叢照舊畫面的主題顏色（焦枯草，zone_lavaland_theme.js 的 tufts）
  light: (room) => (room.specRoom ? MEASURED_LIGHT : LIGHT),
  snapshot: { room: "room.spec_0027", seed: 4141 },
};
