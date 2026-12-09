// 靛痕庭（Zone_Ink，主題 "ink"）的 HD-2D 場景主題（issue #39）：夜色的石庭。
//   景物：先照規格包碰撞物件的擺放資料放（src/content/scene_placements/inkcourt.js：岩石、松與櫻、石燈籠、石塔、石像、石碑、柱、柵欄），
//         再在土坡與中間的土丘上補滿一層（松、櫻、岩石；避開已經放了東西的地方）；首領房另外在場地外圍立一圈斷續的墨柱（規格的地標描述）。
//   地形貼圖：土坡＝靛色苔地夾灰白碎石；斷崖＝墨池（近黑的靛色，淡淡的波光）；外圍深處更暗。
//   地面小物：靛紫色的草叢（只給新畫面）＋地板邊上的小石子。光：石燈籠發暖光；霧＝壓低亮度的靛色（「霧光壓低亮度」）。
// 呼叫者：zone_ink.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md。

import { hash2, createVisualRng, PixelBuffer } from "../pixel.js";
import { placeObjects } from "../hd2d/placed.js";
import { fillScenery } from "../hd2d/scenery_fill.js";
import { paintRock, paintStele, paintColumn, paintFence } from "../sprites/scenery_kit.js";
import { paintPine, paintSakura, paintDeadTree, paintStoneLantern, paintPagoda, paintStatue, paintBasin, INK_KIT, INK_PILLAR_KIT, INK_STONE, INK_OUTLINE } from "./zone_ink_scene_sprites.js";
import PLACEMENTS from "../../content/scene_placements/inkcourt.js";
import { PITCH } from "../hd2d/camera.js";
import { structures } from "../hd2d/structures.js";
import { dropHints, lowNear, placedStamps, shelfMasses, surfacesOf } from "../hd2d/relief_kit.js";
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
const stampOf = (o) => (!["rock", "cliff", "wall"].includes(o.k) || Math.max(o.w, o.d) < 2.2 || o.h < 0.5 ? null : { h: Math.min(Math.max(o.h, 0.9), 5.5) });
const INK_RELIEF = {
  lip: 2.6, climb: 2.2, step: 0.8, drop: 1.8, shelf: 4.6, pool: 1.6,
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

/** 首領房：場地外圍立一圈斷續的墨柱（規格「首領房用斷續的墨柱框住中心」）；站在土坡上、離可走格 1.8–4 單位，每隔一段缺一根。 */
function bossPillars(ctx) {
  const { room, terrain: ter } = ctx;
  const arena = room.layout?.arena; // 原版佈局的首領場地 { at: [x, y], r }
  if (room.type !== "boss" || !arena) return [];
  const [cx, cy] = arena.at, out = [];
  const R = arena.r ?? Math.min(room.w, room.h) * 0.4;
  for (let i = 0; i < 28; i++) {
    if (i % 4 === 3) continue; // 斷續
    const a = (i / 28) * Math.PI * 2;
    for (let r = R * 0.8; r < R * 1.6; r += 0.5) { // 從場地往外找第一個「土坡上、離地板夠遠」的點
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      const c = Math.round((x - ter.x0) / ter.cell), rr = Math.round((y - ter.y0) / ter.cell), k = rr * ter.cols + c;
      if (k < 0 || k >= ter.dist.length || !ter.rise[k] || ter.dist[k] < 1.8) continue; // 土坡上，或墨池裡（#63：首領房整圈是墨池，墨柱立在水裡）
      if (ter.dist[k] > 4) break;
      out.push({ k: "pillar", n: "InkPillar", x, y, w: 1.1, d: 1.1, a: 0, h: 3.2 + hash2(i, 5, 77) * 1.6, b: 0 });
      break;
    }
  }
  return out;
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
  about: {
    title: "靛痕庭",
    text: "夜色的石庭：靛灰的石頭、靛紫的松、粉色的櫻、枯樹，石燈籠發暖光。過了地板是一道靛灰石壁、往裡升高成台地，大石壓進地形變成粗塊面的 3D；鏡頭那一側往下一層架子，塞滿頂端接近地板的岩塊與松、櫻。",
    notes: [
      "黑色的墨池照地形補充包：「沒支撐的邊」（外面量不到地面）與橋、船兩邊是一片平的墨水＋石砌的岸；首領房整圈都是墨池。",
      "補充包的「往上的牆」是石壁、「低障礙」是一圈矮石、「沒判定」照決定 24–26（北、東、西高起來，南邊架子上的岩塊）。",
      "橋是木板橋面＋欄杆＋插進墨池的橋墩；不能走的拱橋畫在半空、鏡頭那一側壓低不擋視線；首領前廳的階梯是貼地的石階。",
      "首領房外圍加了一圈斷斷續續的墨柱（立在墨池裡）；起點房加了清洗石盆。",
    ],
  },
  plant(ctx) {
    const objects = [...(PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? []), ...bossPillars(ctx)];
    const placed = placeObjects(ctx, objects, look);
    structures(ctx.terrain, objects, ctx.structures, { pool: -INK_RELIEF.pool }); // 橋、階梯、木樁、船（issue #63）
    const basin = placeObjects(ctx, startBasin(ctx), () => BASIN, { idPrefix: "basin" });
    const onRock = (x, y) => { const t = ctx.terrain, k = Math.round((y - t.y0) / t.cell) * t.cols + Math.round((x - t.x0) / t.cell); return t.mat?.[k] === 1 || t.low?.[k] === 1; }; // 大石上、墨池裡不種
    fillScenery(ctx, FILL, { avoid: (x, y, half) => placed.avoid(x, y, half) || basin.avoid(x, y, half) || onRock(x, y), shelf: true }); // 鏡頭那一側：岩塊之間的空隙種頂端接近地板的松與櫻
  },
  terrainPixel,
  relief: inkRelief,
  structureColors: STRUCTURE_COLORS,
  clutter: { tufts: TUFTS, extra: pebbles },
  light: { fog: { color: [0.075, 0.07, 0.14], max: 0.5, belowMax: 0.82 }, dof: { pitNear: 3, pitFar: 10 } }, // dof：架子上的岩塊頂端接近地板，不糊（issue #60）
  snapshot: { room: "room.spec_0009", seed: 4139 },
};
