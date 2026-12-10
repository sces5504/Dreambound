// 礦潮穴（Zone_DarkCave，主題 "darkcave"）的 HD-2D 場景主題（issue #40；2026-12-09 照 #60／#63 的新做法重做）：濕冷的礦坑。
// 呼叫者：zone_darkcave.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md、施工筆記 docs/hd2d/R3_DARKCAVE.md。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「src/render/zone_packs/zone_darkcave_scene.js」。

import { hash2, createVisualRng } from "../pixel.js";
import { placeObjects, dropUnfit, dropFloating, nearSlope, arenaRing } from "../hd2d/placed.js";
import { fillScenery, rimFill } from "../hd2d/scenery_fill.js";
import { slantBlockPixel } from "../hd2d/scene_theme.js";
import { paintStele } from "../sprites/scenery_kit.js";
import {
  paintStalagmite, paintCrystal, paintCaveRock, paintFungus, paintOreRack, paintCage, paintShaftGate, paintRockColumn, paintLadder, paintGravel, paintMineShed, paintBrassScale,
  CRYSTAL_PALS, DC_KIT, paintCaveGrowth,
} from "./zone_darkcave_scene_sprites.js";
import PLACEMENTS from "../../content/scene_placements/darkcave.js";
import SURFACES from "../../content/scene_surfaces/darkcave.js";
import { PITCH } from "../hd2d/camera.js";
import { structures } from "../hd2d/structures.js";
import { dropHints, lowNear, placedStamps, shelfMasses, surfacesOf, stampRule, vertexAt } from "../hd2d/relief_kit.js";
import { SURF } from "../hd2d/surface_field.js";

/** 掛在洞頂的東西（底部離地板超過這個高度的石筍＝鐘乳石）：俯視的新畫面沒有洞頂，不畫。 */
const HANGING_B = 2.5;

const CRYSTAL_LIGHT = { blue: [0.45, 0.9, 1], purple: [0.7, 0.55, 1], white: [0.8, 0.95, 1] };
const LAMP_LIGHT = { r: 3, color: [1, 0.78, 0.45], intensity: 0.55, lift: 1.4 };

/** 名字 → 礦晶的顏色。 */
function crystalPal(name) {
  if (/blue/i.test(name)) return "blue";
  if (/purple/i.test(name)) return "purple";
  if (/white/i.test(name)) return "white";
  if (/obsidian/i.test(name)) return "obsidian";
  if (/metal/i.test(name)) return "metal";
  return "mineral";
}

/** 能走的鷹架（規格的 Scaffolding_01：高 0、底 −3.6，中心在可走格上＝玩家走在木板上）。 */
const isScaffold = (o) => /scaffold/i.test(o.n);
/** 壓進地形的大石：岩石類、佔地長邊 ≥ 3、高 ≥ 0.8（小的照舊是立牌）；高出所在地形 1.2–5.5。 */
const stampOf = stampRule({ kinds: ["rock", "cliff", "wall", "ice"], long: 3, high: 0.8, clamp: [1.2, 5.5] });

const STALAG = { kind: "stalagmite", key: "dc|stalag", paint: (w, h, v) => paintStalagmite(w, h, v), maxPiece: 3, minW: 0.8, maxW: 3, minH: 1.2, maxH: 4.5, top: 0.2, center: true };
const ROCK = { kind: "rock", key: "dc|caverock", paint: (w, h, v) => paintCaveRock(w, h, v), maxPiece: 3.5, minW: 0.8, maxW: 3.5, minH: 0.6, maxH: 2.6, top: 0.55 };

/** 擺放資料的一個物件 → 怎麼畫（placed.js 的 look；null＝不畫：橋與鷹架是構件、太矮的、掛在洞頂的、壓進地形的大石、看不出是什麼的）。 */
function look(o) {
  if (o.k === "bridge" || isScaffold(o)) return null; // 構件（structures.js）
  const name = o.n;
  if (o.k === "stairs") return /stepladder/i.test(name) ? { kind: "ladder", key: "dc|ladder", paint: (w, h, v) => paintLadder(w, h, v), variants: 1, maxPiece: 2.4, minW: 1.4, maxW: 2.2, minH: 3, maxH: 4.5, top: 0.1, center: true } : null; // 規格的折梯
  if (o.h < 0.5) return null; // 平貼在地上的碎石
  if (o.k === "stalactite") return o.b > HANGING_B ? null : STALAG;
  if (o.k === "crystal") {
    const pal = crystalPal(name), glow = CRYSTAL_LIGHT[pal];
    return {
      kind: "crystal", key: `dc|crystal|${pal}`, paint: (w, h, v) => paintCrystal(w, h, v, CRYSTAL_PALS[pal]), maxPiece: 3.2, minW: 0.8, maxW: 3.2, minH: 0.8, maxH: 3.5, top: 0.3, center: true,
      ...(glow && o.h >= 1 ? { light: { r: 2 + Math.min(1.5, o.w * 0.4), color: glow, intensity: 0.4, lift: 0.8 } } : {}),
    };
  }
  if (/bookshelf/i.test(name)) return { kind: "rack", key: "dc|rack", paint: (w, h, v) => paintOreRack(w, h, v), maxPiece: 3, minW: 1.5, maxW: 3, minH: 3, maxH: 5, top: 0.15 };
  if (/cage/i.test(name)) return { kind: "cage", key: "dc|cage", paint: (w, h, v) => paintCage(w, h, v), variants: 2, maxPiece: 2.6, minW: 1.2, maxW: 2.6, minH: 1.2, maxH: 2.4, top: 0.4, center: true };
  if (/altar/i.test(name)) return { kind: "stele", key: "dc|altar", paint: (w, h, v) => paintStele(w, h, v, DC_KIT, "flat"), minW: 1.2, maxW: 2.4, minH: 1, maxH: 1.8, top: 0.4 };
  if (o.k === "pillar") return { kind: "pillar", key: "dc|column", paint: (w, h, v) => paintRockColumn(w, h, v), variants: 2, minW: 1, maxW: 2, minH: 3, maxH: 6, top: 0.15, center: true };
  if (["rock", "cliff", "wall", "ice"].includes(o.k)) return stampOf(o) ? null : ROCK; // 大的壓進地形（relief 的 stamps）
  return null; // other：MESH、木板、書堆（擺在礦架上的）…
}

/** 首領房：場地外圍一圈「塌陷礦井」的輪廓（規格「首領房用塌陷礦井作輪廓」）——斷掉的坑道支架與高岩柱輪流，站在升高的岩壁上、離可走格 1.8–4 單位，每 4 個缺一個；南邊那一段（鏡頭那一側）不放；外面是深坑的那幾段退一步站在坑邊（地板外那一圈平地）。 */
function bossShaft(ctx) {
  const ter = ctx.terrain;
  return arenaRing(ctx, { count: 28 }, (x, y, k) => {
    if (!ter.rise[k]) return null;
    if (ter.heights[k] === 0 && ter.dist[k] >= 1 && ter.dist[k] <= 1.4) return "rim";
    if (ter.dist[k] < 1.8 || ter.heights[k] < 0.3) return null;
    return ter.dist[k] <= 4 ? "here" : "stop";
  }).map(({ i, x, y }) => (i % 2 ? { k: "shaftColumn", n: "ShaftColumn", x, y, w: 1.4, d: 1.4, a: 0, h: 4 + hash2(i, 5, 78) * 1.5, b: 0 } : { k: "shaftFrame", n: "ShaftFrame", x, y, w: 2.6, d: 0.6, a: 0, h: 3 + hash2(i, 6, 78) * 0.8, b: 0 }));
}
const SHAFT_LOOK = (o) => (o.k === "shaftColumn"
  ? { kind: "pillar", key: "dc|shaftcol", paint: (w, h, v) => paintRockColumn(w, h, v), variants: 2, minW: 1.2, maxW: 1.6, minH: 4, maxH: 5.5, top: 0.15, center: true }
  : { kind: "shoring", key: "dc|shaftgate", paint: (w, h, v) => paintShaftGate(w, h, v), variants: 3, maxPiece: 3, minW: 2.6, maxW: 3, minH: 3, maxH: 4, top: 0.1, center: true }); // 塌陷的礦井口（第六輪：原本斷掉的支架只有幾根細木條，站在岩坡上像貼紙）

/** 地標放在 (ax, ay) 附近（placed.js nearSlope）：岩壁上離地板 lo–hi 單位的點；遠很多就站在坑邊的平地上（不比錨點南邊 1 單位以上：四周都是深坑的商人房）。 */
const landmarkSpot = (ter, ax, ay, lo, hi) => nearSlope(ter, ax, ay, lo, hi, { flat: (k, x, y) => ter.heights[k] === 0 && ter.dist[k] >= 0.6 && ter.dist[k] <= 1.4 && y <= ay + 1 });
/** 起點房的採掘棚（出生點旁）、商人房的黃銅秤（商人旁）。 */
function landmarks(ctx) {
  const { room, terrain: ter } = ctx;
  if (room.type === "rest" && room.heroSpawn && !room.specRoom?.endsWith("a")) {
    const p = landmarkSpot(ter, room.heroSpawn.x, room.heroSpawn.y, 2.2, 3.5);
    if (p) return [{ k: "shed", n: "MineShed", x: p.x, y: p.y, w: 3.4, d: 1.8, a: 0, h: 2.5, b: 0 }];
  }
  if (room.type === "merchant" && room.altar) {
    const p = landmarkSpot(ter, room.altar.x, room.altar.y, 1.2, 2.5);
    if (p) return [{ k: "scale", n: "BrassScale", x: p.x, y: p.y, w: 1.4, d: 0.8, a: 0, h: 1.8, b: 0 }];
  }
  return [];
}
const SHED = { kind: "shed", fixed: { key: "dc|mineshed", paint: () => paintMineShed({ w: 3, h: 1.4 }) }, light: LAMP_LIGHT };
const SCALE = { kind: "scale", fixed: { key: "dc|brassscale", paint: () => paintBrassScale({ w: 1.6 }) }, light: { ...LAMP_LIGHT, r: 2.4, intensity: 0.45 } };

/**
 * 補滿用的立牌（照雜湊平均挑；架子上挑頂端最接近地板的那一種）：石筍（含 5–6.5 單位高的：架子 −5 與低一層的洞底要高的才冒得到地板邊）、濕石、穴菇、
 * 不發光的金礦與黑曜小晶簇（青紫白的發光晶簇只照擺放資料放：稀疏的礦光）。
 */
const FILL = [
  ...[[24, 56, 0], [16, 40, 1], [32, 64, 2], [20, 48, 3], [28, 92, 4], [36, 104, 5], [22, 84, 6]].map(([w, h, v]) => ({ key: `dc|stalag|${w}x${h}|${v}`, paint: () => paintStalagmite(w, h, v), kind: "stalagmite" })),
  ...[[40, 32, 0], [56, 40, 1], [28, 24, 2]].map(([w, h, v]) => ({ key: `dc|caverock|${w}x${h}|${v}`, paint: () => paintCaveRock(w, h, v), kind: "rock" })),
  ...[[22, 22, 0], [30, 26, 1]].map(([w, h, v]) => ({ key: `dc|fungus|${w}x${h}|${v}`, paint: () => paintFungus(w, h, v), kind: "fungus" })),
  { key: "dc|crystal|mineral|24x32|0", paint: () => paintCrystal(24, 32, 0, CRYSTAL_PALS.mineral), kind: "crystal" },
  { key: "dc|crystal|obsidian|24x24|1", paint: () => paintCrystal(24, 24, 1, CRYSTAL_PALS.obsidian), kind: "crystal" },
];

/** 形狀與顏色（要換樣子只改這一段）：岩壁比預設高一點（洞壁）；坑底（橋、鷹架下面）−3.2；南邊架子上一片頂端接近地板的岩塊。 */
const DC_RELIEF = {
  lip: 2.8, climb: 2.6, step: 0.8, drop: 2.2, shelf: 5, pool: 3.2,
  shelfMasses: { step: 2.6, size: [2.2, 4.2], top: [-0.2, -0.85], density: 0.75 },
};
/**
 * 補充包把礦潮穴一半的邊判成「往下的崖」，其中七成以上是內外量到同一個低的面（基準面：鷹架走道、岩棚底下的洞底）。
 * 使用者 2026-12-10 決定照補充包往下（basePlane "down"，同暮穗林）：基準面那些邊是低一層的洞底；沒支撐的邊＝深坑。
 * 換成 "unresolved" 就是北、東、西高起來的岩層洞壁（對照圖 docs/img/hd2d/r40/r40_ab_*）。
 */
const BASE_PLANE = "down";
/** 能走的橋與鷹架兩邊是坑底（補充包把橋邊判成沒判定、欄杆判成低障礙；決定 26 的落差跡象）。 */
const DECK_SIGN = (o) => (o.k === "bridge" || isScaffold(o) ? "inner" : null);

function darkcaveRelief(room) {
  const objects = PLACEMENTS[room.specRoom?.slice(5)] ?? [];
  const low = lowNear(dropHints(objects, DECK_SIGN), { edgeR: 3, innerR: 2.5 });
  const placed = placedStamps(objects, stampOf);
  return {
    ...DC_RELIEF, surfaces: surfacesOf(SURFACES, room), basePlane: BASE_PLANE, low,
    stamps: (m) => [...placed, ...shelfMasses(m, { ...DC_RELIEF.shelfMasses, seed: Math.round(room.w * 37 + room.h), low })],
  };
}

/** 深坑邊上的小東西（穴菇、小晶簇、矮石筍；scenery_fill.js rimFill）：外面是深坑的那幾段邊，地板外那一圈平地稀稀地長一點。 */
const RIM = [[16, 16, 0, "fungus"], [20, 18, 1, "fungus"], [14, 30, 2, "stalagmite"], [16, 18, 3, "crystal"]].map(([w, h, v, kind]) => (kind === "fungus"
  ? { key: `dc|fungus|${w}x${h}|${v}`, paint: () => paintFungus(w, h, v), kind }
  : kind === "crystal" ? { key: `dc|crystal|obsidian|${w}x${h}|${v}`, paint: () => paintCrystal(w, h, v, CRYSTAL_PALS.obsidian), kind } : { key: `dc|stalag|${w}x${h}|${v}`, paint: () => paintStalagmite(w, h, v), kind }));

/** 能走的橋與鷹架 → 構件（鷹架照「平的橋」畫：木板面貼著地板、往兩邊延伸到地形掉下去的地方、下面插木柱）。 */
const deckObjects = (objects) => objects.filter((o) => o.k === "bridge" || isScaffold(o)).map((o) => (isScaffold(o) ? { ...o, k: "bridge", h: 0 } : o));

/** 構件的顏色：礦坑的舊木頭＋濕石。 */
const STRUCTURE_COLORS = {
  wood: [[26, 21, 19], [48, 38, 32], [74, 58, 46], [102, 82, 64]],
  stone: [[24, 31, 40], [42, 54, 64], [62, 80, 88], [96, 116, 118]],
};

/** 崖面的岩層：每一層的上緣（像素，加起來 64 才接得起來）。 */
const STRATA = [0, 5, 12, 16, 23, 29, 34, 41, 46, 52, 58, 64];
const FACE = [[18, 24, 33], [30, 40, 52], [44, 58, 69], [64, 84, 91], [104, 122, 122]];
const ROCKFACE = [[22, 29, 38], [38, 50, 61], [56, 73, 82], [86, 106, 108]];
const VEIN = [[124, 104, 72], [176, 150, 102]];

/** 冷色岩層（天然的洞壁：一層一層橫的、上緣受光、偶爾斷開的縫與細的直裂、有礦的那幾層夾淺金的點、濕亮點）。x＝沿著崖、y＝往下。 */
function strataPixel(x, y) {
  const wave = Math.round(Math.sin((x * Math.PI * 2) / 64) * 2 + Math.sin((x * Math.PI * 4) / 64 + 1) * 1);
  const yy = (y + wave + 64) % 64;
  let b = 0;
  while (STRATA[b + 1] <= yy) b++;
  const ry = yy - STRATA[b], th = STRATA[b + 1] - STRATA[b];
  const tone = hash2(b, 0, 301) > 0.82 ? 3 : 1 + Math.floor(hash2(b, 1, 301) * 2);
  if (ry === 0 && hash2(x >> 2, b, 303) < 0.85) return FACE[0]; // 層與層的縫（偶爾斷開）
  if (x % 11 === 0 && hash2(Math.floor(x / 11), b, 305) > 0.6) return FACE[Math.max(0, tone - 1)]; // 細的直裂
  if (hash2(b, 2, 307) > 0.8 && hash2(x, y, 309) > 0.92) return VEIN[hash2(x, y, 310) > 0.5 ? 1 : 0]; // 有礦的那一層
  if (hash2(x, y, 311) > 0.988) return FACE[4]; // 濕亮點
  if (ry === 1) return FACE[Math.min(4, tone + 1)]; // 上緣受光
  if (ry === th - 1) return FACE[Math.max(0, tone - 1)]; // 下緣的影
  return hash2(x >> 1, y >> 1, 313) > 0.9 ? FACE[Math.max(0, tone - 1)] : FACE[tone];
}

/** 大石的側面：斜斜碎開的岩塊（跟洞壁的橫岩層分開；scene_theme.js slantBlockPixel）。 */
const rockfacePixel = (x, y) => slantBlockPixel(ROCKFACE, x, y, { toneSalt: 321, fleckSalt: 323 });

/**
 * 地形貼圖（scene_theme.js 的 terrainPixel）：T＝zone_darkcave.js 的 darkcave 主題（floor＝深石、dirt＝可走的濕石）。
 *   face＝岩壁的崖面（冷色岩層）；rockface／rock＝大石的側面與頂面；pool＝橋、鷹架下面的坑底；moss＝升高的岩壁頂（濕石夾淺礦脈）；
 *   cliff＝往下的地方（低一層的洞底、南邊的架子、深坑；比地板暗但看得出碎石，不是一片黑：深的地方由霧壓暗）；deep＝外圍深處。
 */
function terrainPixel(T, kind, x, y) {
  if (kind === "face") return strataPixel(x, y);
  if (kind === "rockface") return rockfacePixel(x, y);
  if (kind.startsWith("m-")) return measuredPixel(T, kind, x, y);
  const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "rock") { // 大石的頂面：濕石、幾個亮點
    if (fine > 0.97) return [104, 124, 124];
    return [[44, 58, 68], [58, 76, 84], [74, 94, 100]][Math.min(2, Math.floor(n * 2 + fine * 0.8))];
  }
  if (kind === "pool") { // 坑底：近黑、零星的礦晶反光
    if (hash2(x, y, 31) > 0.994) return [70, 120, 130];
    const k = 0.7 + n * 0.3;
    return [10 * k, 13 * k, 18 * k];
  }
  if (kind === "moss") { // 岩壁頂的濕石：主題的深石色＋偶爾一小段斜斜的淺礦脈＋濕亮點
    const vein = Math.abs(((x + y * 0.6 + hash2(x >> 4, y >> 4, 23) * 30) % 22) - 11) < 0.7 && hash2(x >> 3, y >> 3, 29) > 0.72;
    if (vein) return fine > 0.5 ? [148, 126, 86] : [110, 96, 70];
    if (fine > 0.96) return [70, 92, 100];
    return T.floor[Math.min(4, 2 + Math.floor(n * 2 + fine * 0.6))];
  }
  if (kind === "cliff") { // 洞底：深石色的碎石地（一顆一顆的小石頭：亮的上緣）
    const pebble = hash2(x >> 2, y >> 2, 41) > 0.78, edge = pebble && !(hash2(x >> 2, (y - 1) >> 2, 41) > 0.78);
    if (edge) return [62, 80, 88];
    if (pebble) return [40, 52, 62];
    const b = T.floor[Math.min(3, 1 + Math.floor(n * 2 + fine * 0.5))];
    return [b[0] * 0.95, b[1] * 0.95, b[2] * 0.95];
  }
  const k = 0.55 + fine * 0.15;
  return [10 * k, 13 * k, 19 * k];
}

// ───────────── 第六輪：量測地形的圖樣（three_measured.js 照 DARKCAVE_SCENE.measured 的 kind 名字要；舊房間的 relief 不用這幾種） ─────────────

/** 岩塊頂面的石色（暗 → 亮）：大塊的明暗、低對比（規格：地表低對比、不要均勻的雜點）。 */
const SLAB = [[22, 29, 38], [34, 44, 55], [44, 57, 67], [55, 71, 80], [72, 90, 96], [98, 116, 116]];
const CRACK = [12, 16, 22];

/**
 * 一塊一塊的岩板（照 period 像素一圈接起來的格子（預設 64），每格 size 像素、中心抖動）：回傳 { tone（這一塊的明暗 0–1）, edge（離縫多近：0＝縫上）, ux, uy（離中心的方向，算受光的斜邊） }。
 * 礦潮穴量測地形的岩塊頂面、地形底面都用它（不同大小與種子）。
 */
function slabCell(x, y, size, salt, period = 64) {
  const n = period / size, gx = Math.floor(x / size), gy = Math.floor(y / size);
  let d1 = 1e9, d2 = 1e9, best = null;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = gx + i, cy = gy + j, wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n;
    const px = (cx + 0.2 + hash2(wx, wy, salt) * 0.6) * size, py = (cy + 0.2 + hash2(wy, wx, salt + 1) * 0.6) * size;
    const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
    if (d < d1) { d2 = d1; d1 = d; best = { wx, wy, px, py }; } else if (d < d2) d2 = d;
  }
  return { tone: hash2(best.wx, best.wy, salt + 2), edge: d2 - d1, ux: (x + 0.5 - best.px) / size, uy: (y + 0.5 - best.py) / size };
}

/**
 * 量測地形的四種圖樣（x、y＝圖樣裡的像素 0–63）：
 *   m-rock＝岩塊（地標壓進來的、陡一點的岩坡）的頂面：大塊的岩板、板與板之間暗的縫、受光的左上斜邊，偶爾一點淺金礦脈（不是一片藍色雜點）；
 *   m-ground＝平緩的地面與量不到的地方：深石色的碎石地，幾大片明暗（比岩塊暗、比地板暗）；
 *   m-low＝低一層的洞底：同 m-ground 再暗一點、碎石多；
 *   m-deep＝很深的地方（地形的底面）：暗的大岩板＋零星的冷光點——比霧亮一點，看得出是往下很深的洞底，不是一片黑。
 */
function measuredPixel(T, kind, x, y) {
  const fine = hash2(x >> 1, y >> 1, 401);
  const T64 = (Math.PI * 2) / 64, wx = x + 2.5 * Math.sin(y * T64 * 2 + 1) + 1.5 * Math.sin(y * T64 * 5), wy = y + 2.5 * Math.sin(x * T64 * 3 + 2) + 1.5 * Math.sin(x * T64 * 7); // 縫彎彎曲曲（天然的裂，不是鋪石）
  const W = (v) => ((v % 64) + 64) % 64;
  if (kind === "m-rock") {
    const c = slabCell(W(wx), W(wy), 16, 403);
    if (c.edge < 1.1) return CRACK; // 縫
    let t = 1 + Math.floor(c.tone * 2.6); // 1–3
    if (c.edge < 2.4 && c.ux + c.uy < -0.05) t += 1; // 受光的左上斜邊
    else if (c.edge < 2.4 && c.ux + c.uy > 0.15) t -= 1; // 背光的右下斜邊
    if (fine > 0.995) return SLAB[5]; // 濕亮點
    const vein = Math.abs(((x + y * 0.5) % 32) - 16) < 0.6 && hash2(x >> 3, y >> 3, 407) > 0.93;
    if (vein) return [124, 106, 74];
    return SLAB[Math.max(0, Math.min(4, t))];
  }
  if (kind === "m-deep") {
    const c = slabCell(W(wx), W(wy), 16, 411);
    if (hash2(x, y, 413) > 0.996) return [80, 140, 150]; // 很遠的礦晶反光
    if (c.edge < 1.2) return [14, 18, 25];
    const t = c.tone * 0.6 + (c.ux + c.uy < 0 && c.edge < 2.5 ? 0.3 : 0) + fine * 0.1;
    return t > 0.75 ? [44, 56, 68] : t > 0.45 ? [36, 46, 58] : [28, 37, 48];
  }
  // m-ground／m-low：碎石地（一顆一顆的小石頭有亮的上緣）＋幾大片明暗
  const low = kind === "m-low", patch = hash2(x >> 4, y >> 4, 421) * 0.6 + hash2((x + 8) >> 3, (y + 8) >> 3, 423) * 0.4;
  const p = slabCell(W(wx), W(wy), 8, 425), pebble = p.tone > (low ? 0.62 : 0.74) && p.edge > 1.2; // 小石頭：不規則的小塊（不是排成格子的方點）
  if (pebble && p.uy < -0.18) return low ? [58, 74, 82] : [66, 84, 92]; // 石頭的上緣受光
  if (pebble) return low ? [34, 44, 54] : [40, 52, 62];
  const b = T.floor[Math.min(3, 1 + Math.floor(patch * 2.4 + fine * 0.3))], m = low ? 0.82 : 0.95;
  return [b[0] * m, b[1] * m, b[2] * m];
}

/** 量測地形「往下很深的洞底」從這麼低（單位，跟地板比）開始、離地板至少這麼遠才長東西；每格 DEEP_STEP 單位一個候選點。發光的礦晶一間房最多 DEEP_LIGHTS 個。 */
const DEEP_BELOW = -6, DEEP_DIST = 3, DEEP_STEP = 3, DEEP_LIGHTS = 8;
/**
 * 量測地形的深處（地形底面、低一層很深的洞底）：照雜湊稀稀放石筍（2 成）與發光的礦晶（6%，最多 DEEP_LIGHTS 個）——擺放資料的物件格式（placeObjects 用）。
 * 只是裝飾：不碰模擬、不改地形；離地板 DEEP_DIST 以上（頂端蓋進地板的由 scenery.js 的決定 41 拿掉）。
 */
function deepGrowth(ter, seed) {
  const out = [], { cell, x0, y0, cols, rows } = ter;
  let lights = 0;
  for (let gy = y0 + 1, j = 0; gy < y0 + (rows - 1) * cell - 1; gy += DEEP_STEP, j++) for (let gx = x0 + 1, i = 0; gx < x0 + (cols - 1) * cell - 1; gx += DEEP_STEP, i++) {
    const x = gx + (hash2(i, j, seed + 71) - 0.5) * DEEP_STEP * 0.8, y = gy + (hash2(i, j, seed + 72) - 0.5) * DEEP_STEP * 0.8, k = vertexAt(ter, x, y);
    if (k < 0 || ter.walk[k] || ter.heights[k] > DEEP_BELOW || ter.dist[k] < DEEP_DIST) continue;
    const r = hash2(i, j, seed + 73);
    if (r < 0.2) out.push({ k: "stalactite", n: "DeepStal", x, y, w: 1.2 + hash2(j, i, seed + 74) * 1.6, d: 1, a: 0, h: 2.5 + hash2(i, j, seed + 75) * 3, b: 0 });
    else if (r < 0.26 && lights < DEEP_LIGHTS) { lights++; out.push({ k: "crystal", n: r < 0.23 ? "DeepCrystalBlue" : "DeepCrystalPurple", x, y, w: 1.2 + hash2(j, i, seed + 76), d: 1, a: 0, h: 1.4 + hash2(i, j, seed + 77) * 1.2, b: 0 }); }
  }
  return out;
}
/** 深處的石筍照擺放資料的石筍畫；礦晶照名字的顏色、發冷光（look 的規則，h ≥ 1 才發光）。 */
const DEEP_LOOK = (o) => look(o);

/** 地板的明暗圖（量測地形的 measured.floorTile）：256 像素（16 單位）一圈。 */
const FLOOR_TILE = 256;
let floorTileCache = null;
/**
 * 量測地形的地板乘上的明暗（three_measured.js）：舊畫面的地面圖是一片藍色的雲斑，這裡加上一大塊一大塊的岩板（約 2.5 單位）——
 * 板與板之間細的暗縫（縫的右下多一像素的影）、每塊板稍微亮暗不同、幾片濕的暗斑。低對比（0.82–1.04），角色與預警照樣清楚。
 */
function floorTile() {
  if (floorTileCache) return floorTileCache;
  const S = FLOOR_TILE, mul = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const T = (Math.PI * 2) / S, wx = x + 4 * Math.sin(y * T * 3 + 1) + 2 * Math.sin(y * T * 11), wy = y + 4 * Math.sin(x * T * 4 + 2) + 2 * Math.sin(x * T * 9); // 縫彎彎曲曲（不是鋪好的地磚）
    const c = slabCell(((wx % S) + S) % S, ((wy % S) + S) % S, 40, 431, S);
    const damp = hash2(x >> 5, y >> 5, 433) * 0.5 + hash2((x + 16) >> 4, (y + 16) >> 4, 435) * 0.5; // 濕的暗斑（大的、軟的）
    let m = 0.96 + c.tone * 0.08 - (damp > 0.78 ? 0.05 : 0);
    if (c.edge < 1) m = 0.82; // 縫
    else if (c.edge < 2 && c.ux + c.uy < 0) m *= 0.92; // 縫的影（板的左上那一邊，光從左上來）
    mul[y * S + x] = m;
  }
  return (floorTileCache = { size: S, mul });
}

/** 小碎石（地面小物）：地板外那一圈平地上，自己的種子（不插進 planGround 那一串）。 */
function gravel({ seed, terrain: ter, atlas, px: PX }) {
  const { next: rng } = createVisualRng((seed ^ 0xdca7e) >>> 0), out = [];
  const cells = [0, 1, 2].map((v) => atlas.cell(`dc|gravel|${v}`, () => paintGravel(v)));
  const { cell, x0, y0, cols, rows } = ter;
  for (let r = 0; r < rows; r += 2) for (let c = 0; c < cols; c += 2) {
    const k = r * cols + c;
    if (ter.walk[k] || ter.heights[k] !== 0 || ter.dist[k] < 0.6) continue;
    if (rng() > 0.25) continue;
    const x = x0 + c * cell + (rng() - 0.5) * cell, y = y0 + r * cell + (rng() - 0.5) * cell, f = cells[Math.floor(rng() * cells.length)];
    out.push({ id: `gravel:${out.length}`, kind: "pebble", frame: f.key, foot: { x, y }, footH: ter.heightAt(x, y), size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h }, lean: PITCH, sortY: y });
  }
  return out;
}

/** 光與霧：dof＝架子上的岩塊頂端接近地板，不糊（issue #60）。舊房間（手做的 cave_*）照這一組。 */
const LIGHT = { fog: { color: [0.065, 0.085, 0.115], max: 0.5, belowMax: 0.8 }, dof: { pitNear: 3, pitFar: 10 } };
/**
 * 量測地形的房間（原版房間）：往下很深的地方（地形底面，0045 北邊低 40、0123 低 40）原本被 0.8 的近黑霧整片吃掉＝一大片黑（規格：不能用大面積黑暗蓋住地形）。
 * 霧偏藍、亮一點、往下最多 0.55：洞底的岩板與礦晶反光看得出來，越深越朦朧。
 */
const MEASURED_LIGHT = { fog: { color: [0.075, 0.1, 0.14], max: 0.45, belowMax: 0.55 }, dof: { pitNear: 3, pitFar: 10 } };

export const DARKCAVE_SCENE = {
  // 給人看的說明（演示頁 /demos/hd2d_zones/ 與截圖集讀；#62）
  // 量測擺件（第六輪 measured_props.js）的色盤：葉暗 → 亮、亮邊、樹皮、外框、花、岩、菇傘；painter＝視覺包的樹、灌木、菇畫成穴菇（不是森林的圓樹冠）；
  // landmarkTreeMax＝視覺包地標裡外框超過 24 單位的「樹」不放（上百單位的洞窟網格，不是一棵樹：0045、0123、0124）
  plants: Object.freeze({ leaf: ["#0f1a1c", "#16262a", "#20363a", "#2c4a4c", "#3e6260", "#5e8a82"], rim: ["#6f9a96", "#a9c6bc"], bark: ["#2a1f18", "#46342a", "#6a503c", "#8a6c50", "#a08466"], outline: "#080b10", flower: ["#b89a5e", "#d7b779", "#5fb4ba"], rock: ["#18202b", "#2e3c4a", "#3e5160", "#6b8a8b"], cap: ["#2a4048", "#41646a", "#a9c6bc"], painter: paintCaveGrowth, landmarkTreeMax: 24 }),
  // 量測地形（three_measured.js）：45° 的岩坡也貼岩層（地板旁邊最陡 45°，原本 52° 以上才貼，岩坡都是一片平的雜點）；每種頂點用礦潮穴自己的圖樣（m-…，舊房間的 relief 不變）
  measured: { faceNy: 0.8, kinds: { ground: "m-ground", rock: "m-rock", low: "m-low", deep: "m-deep", face: "face" }, deepBelow: 7, floorTile },
  about: {
    title: "礦潮穴",
    text: "濕冷的礦坑。地板照地形補充包：北、東、西多半是一層一層冷色岩層的岩壁（比地板明顯高），真的往下的地方是低一層的洞底、石筍從那裡長上來；外面量不到地面的地方是深坑（往下沉進暗霧、不種東西）。鏡頭那一側往下一層架子，塞滿頂端接近地板的岩塊與石筍。大的岩石是粗塊面的 3D，能走的鷹架與橋是木板，下面是坑底。",
    notes: [
      "補充包把一半的邊判成「往下的崖」，大多是內外量到同一個低的面（基準面）：照補充包往下，畫成低一層的洞底；往上的牆、真的深坑也照補充包。改成北、東、西高起來只要把 BASE_PLANE 換成 \"unresolved\"（對照圖 docs/img/hd2d/r40/r40_ab_*）。",
      "石筍、礦晶、岩石、岩柱、坑道支架、礦架、鐵籠重畫：滴水環、晶面與亮稜、岩層紋、鐵片與鏽；洞窟自己的植物是灰藍的穴菇叢（不發光）。只有青、紫、白的礦晶發冷光。",
      "首領房與前廳原本的書架畫成礦架、籠子畫成鐵籠、折梯畫成木梯；從洞頂垂下來的鐘乳石不畫。",
      "首領房外圍一圈塌陷礦井（被崩落的岩塊堵住的礦井口、高岩柱），南邊入口那一段不放；起點加採掘棚、商人旁加黃銅秤（四周都是深坑的商人房放在地板邊）。",
      "量測地形的房間（第六輪）：岩坡貼岩層、岩塊頂面是一塊一塊有縫的岩板、地板加上大塊岩板的細縫；往下很深的地方（地形的底面）是藍色的霧裡看得到的洞底岩板、石筍與幾顆發光的礦晶，不再是一片黑；視覺包的樹與灌木畫成巨大的穴菇與小穴菇叢，上百單位大的洞窟網格不當成樹。",
    ],
  },
  plant(ctx) {
    const objects = PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? [];
    structures(ctx.terrain, deckObjects(objects), ctx.structures, { pool: -DC_RELIEF.pool }); // 橋、鷹架（issue #63 的構件）
    const from = ctx.trees.length, placed = placeObjects(ctx, objects, look);
    dropFloating(ctx, from, { kinds: ["rack", "ladder", "cage"] }); // 礦架、木梯、鐵籠的底邊不能浮在崖邊外（審查修正 R9 #10）
    dropUnfit(ctx, from, { skip: (b, k) => ctx.terrain.surf?.[k] === SURF.FOG }); // 深坑裡不放（規格的石筍、礦晶站在坑壁的岩棚上：新畫面的坑壁是一道崖面）；礦潮穴的岩棚很窄，頂端蓋到地板邊的也拿掉
    const shaft = placeObjects(ctx, bossShaft(ctx), SHAFT_LOOK, { idPrefix: "shaft" });
    const marks = placeObjects(ctx, landmarks(ctx), (o) => (o.k === "shed" ? SHED : SCALE), { idPrefix: "landmark" });
    const ter = ctx.terrain;
    const deep = ter.measured ? placeObjects(ctx, deepGrowth(ter, ctx.seed), DEEP_LOOK, { idPrefix: "fill" }) : null; // 量測地形：往下很深的洞底稀稀長石筍與發光的礦晶（看得出深度與形狀，不是一片黑）
    // 大石上、坑底、深坑裡不種；量測地形的岩塊（地標壓進來的大片岩石，0045 東北那一大塊）上面照樣長石筍與岩塊（不然是一片光禿的平台）
    const blocked = (x, y) => { const k = vertexAt(ter, x, y); return (!ter.measured && ter.mat?.[k] === 1) || ter.low?.[k] === 1 || ter.surf?.[k] === SURF.FOG; };
    const avoid = (x, y, half) => placed.avoid(x, y, half) || shaft.avoid(x, y, half) || marks.avoid(x, y, half) || !!deep?.avoid(x, y, half) || blocked(x, y);
    fillScenery(ctx, FILL, { avoid, shelf: true });
    rimFill(ctx, avoid, { cells: RIM, edge: (k) => ter.surf?.[k] === SURF.FOG });
  },
  terrainPixel,
  relief: darkcaveRelief,
  structureColors: STRUCTURE_COLORS,
  clutter: { extra: gravel }, // 草叢照舊畫面的主題顏色（暗青苔，zone_darkcave.js 的 tufts）
  light: (room) => (room.specRoom ? MEASURED_LIGHT : LIGHT),
  snapshot: { room: "room.spec_0117", seed: 4140 },
};
