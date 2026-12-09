// 熔脊（Zone_LavaLand，主題 "lavaland"）的 HD-2D 場景主題（issue #41；2026-12-09 照 #60／#63 的新做法重做）：炭黑的玄武岩火山脊。
//   地形（relief）：逐邊表面分類（地形補充包 V2，src/content/scene_surfaces/kilnridge.js）——往上的牆＝柱狀節理的炭黑岩脊（比地板明顯高）；
//         「沒支撐的邊」＝熔溝（一道岩殼崖面往下到一片平的熔岩面：冷卻的黑殼夾壓低亮度的暗橙熔流；決定 26 的區域特色，只在補充包有這種邊的地方）；
//         往下的崖＝鏡頭那一側往下一層架子（塞滿頂端接近地板的岩塊與玄武岩柱）、其他方向＝低一層的玄武岩碎石地（枯樹與岩柱從那裡長上來；沒有熔岩）；
//         低障礙＝一圈矮岩；沒判定照決定 24–26（北、東、西高起來，南邊架子）。基準面（往下的崖、內外量到同一個低的面）這一區很少，當沒判定（BASE_PLANE）。
//         規格包的大岩堆（SlicedRocksGath…）壓進地形變成粗塊面的 3D（很大的切成幾塊、高低不一）；熔脊沒有橋與階梯（擺放資料裡沒有），所以沒有構件。
//   景物：照規格包碰撞物件的擺放資料放（src/content/scene_placements/kilnridge.js：小岩石、玄武岩柱（規格的石筍 Stal*）、燒焦的枯樹、火棘叢、商人房的木桶木箱），
//         再在岩脊上、低一層的地面、架子上補滿（玄武岩塊、岩柱、熔脊自己的植物：枯樹、火棘叢、燒焦的樹樁）。熔溝裡不種東西。
//   規格的地標（zone_briefs.json zone.0001）：起點房出生點旁的冷灰舊窯、商人房商人旁的鐵鉤燈箱（發暖光）、首領房圍著場地一圈低矮的破爐環（斷續；南邊鏡頭那一段不放）；
//         地標先放，旁邊（佔地 2.2 單位內）的規格岩石、岩柱、枯樹讓開；找不到岩脊就站在熔溝邊的平地上（不站進熔溝）。
//   地面小物：焦枯草叢（舊畫面主題的顏色）＋地板外那一圈的玄武岩小石。光：只有鐵鉤燈箱；霧＝壓暗的暖灰（熔溝的蒸氣，規格「暖色蒸氣只在邊緣，壓低亮度」）。
// 呼叫者：zone_lavaland.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md、施工筆記 docs/hd2d/R5_KILNRIDGE.md。

import { hash2, valueNoise, createVisualRng } from "../pixel.js";
import { placeObjects } from "../hd2d/placed.js";
import { fillScenery, SCENERY_LEAN } from "../hd2d/scenery_fill.js";
import { paintHookLantern } from "./zone_lavaland_theme.js";
import { paintBasaltRock, paintSpire, paintDeadTree, paintEmberShrub, paintCharStump, paintBarrel, paintCrate, paintPebble, paintFurnaceRuin, paintColdKilnHd } from "./zone_lavaland_scene_sprites.js";
import PLACEMENTS from "../../content/scene_placements/kilnridge.js";
import SURFACES from "../../content/scene_surfaces/kilnridge.js";
import { PITCH } from "../hd2d/camera.js";
import { placedStamps, shelfMasses, surfacesOf } from "../hd2d/relief_kit.js";
import { CLS } from "../hd2d/surface_codec.js";

/** 掛在高處的東西（底部離地板超過這個高度的石筍）：俯視的新畫面沒有洞頂，不畫（同礦潮穴）。 */
const HANGING_B = 2.5;
/** 地標（破爐環的每一段、舊窯、燈箱）離規格物件的佔地不到這麼遠，那個物件就不放。 */
const CLEAR = 2.2;
const LANTERN_LIGHT = { r: 3, color: [1, 0.66, 0.36], intensity: 0.6, lift: 2.2 };

/** 壓進地形的大岩：岩石類、佔地長邊 ≥ 3、高 ≥ 0.8（小的照舊是立牌；整個在地板下的 B1、S8 不壓）；高出所在地形 1.2–5.5。 */
const stampOf = (o) => (!["rock", "cliff", "wall"].includes(o.k) || Math.max(o.w, o.d) < 3 || o.h < 0.8 ? null : { h: Math.min(Math.max(o.h, 1.2), 5.5) });
/** 很大的岩堆（長邊 > BIG）切成約 PIECE 單位見方的幾塊，每塊高低不一（不然一整塊像一顆巨大的蛋）。 */
const BIG = 8, PIECE = 5;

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

/** 很大的岩堆切成幾塊（沿佔地自己的方向，每塊放大一點點互相疊著、高度照雜湊 0.45–1 倍）；其他照原樣。 */
function splitBig(objects) {
  const out = [];
  for (const o of objects) {
    if (!stampOf(o) || Math.max(o.w, o.d) <= BIG) { out.push(o); continue; }
    const nx = Math.max(1, Math.round(o.w / PIECE)), ny = Math.max(1, Math.round(o.d / PIECE)), ux = Math.cos(o.a), uy = Math.sin(o.a);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const s = ((i + 0.5) / nx - 0.5) * o.w, t = ((j + 0.5) / ny - 0.5) * o.d, x = o.x + ux * s - uy * t, y = o.y + uy * s + ux * t;
      const k = hash2(Math.round(x * 4), Math.round(y * 4), 141);
      out.push({ ...o, x, y, w: (o.w / nx) * (1.1 + k * 0.25), d: (o.d / ny) * (1.1 + hash2(Math.round(x * 4), Math.round(y * 4), 142) * 0.25), h: Math.max(1.2, o.h * (0.45 + k * 0.55)) });
    }
  }
  return out;
}

/** 這一點的地形格。 */
const cellOf = (ter, x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);

/**
 * 首領房：場地外圍一圈低矮的破爐環（規格「首領房用低矮破爐環」）——站在升高的岩脊上、離可走格 1.8–4 單位，每 4 段缺一段；
 * 那個方向沒有岩脊（熔溝、往下的崖）就退一步站在地板外那一圈平地上；南邊那一段（鏡頭那一側、入口走道）不放。
 */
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
    let spot = null, rim = null;
    for (let r = R * 0.6; r < R * 1.6; r += 0.5) { // 從場地往外找第一個「升高的岩脊上、離地板夠遠」的點
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, k = cellOf(ter, x, y);
      if (k < 0 || k >= ter.dist.length || ter.walk[k] || ter.low[k]) continue;
      if (!rim && ter.heights[k] === 0 && ter.dist[k] >= 1 && ter.dist[k] <= 1.4) rim = { x, y };
      if (!ter.rise[k] || ter.dist[k] < 1.8 || ter.heights[k] < 0.3) continue;
      if (ter.dist[k] <= 4) spot = { x, y };
      break;
    }
    const p = spot ?? rim;
    if (p) out.push({ k: "furnace", n: "FurnaceSegment", v: i % 3, x: p.x, y: p.y, w: 3.4, d: 0.9, a: 0, h: 1.4, b: 0 });
  }
  return out;
}
const FURNACE = [0, 1, 2].map((v) => ({ kind: "furnace", fixed: { key: `kr|furnaceruin|${v}`, paint: () => paintFurnaceRuin(v) } })); // HD-2D 自己的畫法（舊畫面照舊用 zone_lavaland_theme.js 的 paintFurnaceSegment）

/**
 * 地標放在 (ax, ay) 附近：最近的「升高的岩脊上（高 ≥ 0.3）、離地板 lo–hi 單位」的點（北邊優先：南邊是鏡頭那一側，算遠一點）；
 * 岩脊比地板外那一圈平地（離地板 0.6–1.4、高 0）遠很多就放在平地上（幾乎整圈都是熔溝的商人房）。熔溝裡不放。
 */
function nearSlope(ter, ax, ay, lo, hi) {
  let best = null, flat = null;
  for (let k = 0; k < ter.dist.length; k++) {
    if (ter.walk[k] || ter.low[k]) continue;
    const x = ter.x0 + (k % ter.cols) * ter.cell, y = ter.y0 + Math.floor(k / ter.cols) * ter.cell;
    const d = Math.hypot(x - ax, (y - ay) * (y > ay ? 2 : 1));
    if (ter.rise[k] && ter.heights[k] >= 0.3 && ter.dist[k] >= lo && ter.dist[k] <= hi) { if (!best || d < best.d) best = { x, y, d }; }
    else if (ter.heights[k] === 0 && ter.dist[k] >= 0.6 && ter.dist[k] <= 1.4) { if (!flat || d < flat.d) flat = { x, y, d }; }
  }
  return best && (!flat || best.d <= flat.d + 2) ? best : flat ?? best;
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
};
/**
 * 補充包的「往下的崖」裡內外量到同一個低的面（基準面）在熔脊很少（多數房間 0–8%；0037 八成、0038 三成多、0039 一成多），其他房間怎麼選畫面幾乎一樣。
 * 看過 0037、0038 兩種畫法的對照（docs/img/hd2d/r41/r41_ab_*）：照往下畫時北邊是低一層的碎石地、地板跟北邊分不太出來；當沒判定（決定 24）是一道高起來的岩脊——選後者。
 * 真的落差（不是基準面的往下的崖）照補充包往下、沒支撐的邊＝熔溝。改回往下只換這一個字（"down"）。
 */
const BASE_PLANE = "unresolved";

function kilnRelief(room) {
  const objects = PLACEMENTS[room.specRoom?.slice(5)] ?? [];
  const placed = placedStamps(splitBig(objects), stampOf);
  const seed = Math.round(room.w * 41 + room.h);
  return {
    ...KR_RELIEF, surfaces: surfacesOf(SURFACES, room), basePlane: BASE_PLANE, open: "pool",
    stamps: (m) => {
      const inTrench = (s) => { // 中心落在熔溝那一側的大岩不壓（不然一大塊岩堆把補充包說的熔溝填掉）
        const k = Math.round((s.y - m.y0) / m.cell) * m.cols + Math.round((s.x - m.x0) / m.cell);
        return k >= 0 && k < m.dist.length && m.field && m.field.far[k] - 1 === CLS.unsupported_edge && !(m.field.band[k] && m.field.bandD[k] <= m.field.farD[k]);
      };
      return [...placed.filter((s) => !inTrench(s)), ...shelfMasses(m, { ...KR_RELIEF.shelfMasses, seed })];
    },
  };
}

/**
 * 照擺放資料放的立牌：腳底在熔溝裡的拿掉（決定 26：熔溝不種東西）；鏡頭那一側頂端往北推了後仰那一段、平面上落在地板或平的那一圈上的也拿掉（共用規則 tests/hd2d_zone_rules.mjs）。
 * from＝這一批從 ctx.trees 的第幾個開始。
 */
function dropBad(ctx, from) {
  const ter = ctx.terrain, keep = ctx.trees.slice(0, from);
  for (const b of ctx.trees.slice(from)) {
    const k = cellOf(ter, b.foot.x, b.foot.y);
    if (ter.low[k]) continue;
    if (!ter.rise[k] && !ter.walk[k]) {
      const up = b.size.h * b.anchor.y, rad = (b.lean * Math.PI) / 180, kt = cellOf(ter, b.foot.x, b.foot.y - up * Math.sin(rad));
      if (ter.walk[kt] || ter.dist[kt] <= 1.5) continue;
    }
    keep.push(b);
  }
  ctx.trees.length = 0;
  ctx.trees.push(...keep);
}

/** 熔溝邊上的小東西（矮的火棘叢、燒焦的樹樁、矮岩柱、小石）：外面是熔溝的那幾段邊，地板外那一圈平地（北、東、西：鏡頭那一側不放）稀稀地長一點——幾乎整圈都是熔溝的房間才不會是一塊光禿禿的島（同礦潮穴的深坑邊）。 */
const RIM = [[20, 18, 2, "shrub"], [18, 16, 1, "stump"], [14, 30, 3, "spire"], [20, 16, 4, "rock"]];
const RIM_PAINT = { shrub: paintEmberShrub, stump: paintCharStump, spire: paintSpire, rock: paintBasaltRock };
function rimFill(ctx, avoid) {
  const { terrain: ter, atlas, trees, frames, px: PX, seed } = ctx;
  const cells = RIM.map(([w, h, v, kind]) => {
    const f = atlas.cell(`kr|${kind}|${w}x${h}|${v}`, () => RIM_PAINT[kind](w, h, v));
    frames.set(f.key, { w: f.w, h: f.h, ax: f.ax, ay: f.ay });
    return { f, kind };
  });
  const { cols, rows, cell } = ter, reach = Math.round(3 / cell);
  const nearPool = (c, r) => { for (const [dc, dr] of [[1, 0], [-1, 0], [0, -1], [1, -1], [-1, -1], [1, 1], [-1, 1]]) { const cc = c + dc * reach, rr = r + dr * reach; if (cc >= 0 && rr >= 0 && cc < cols && rr < rows && ter.low[rr * cols + cc]) return true; } return false; };
  let n = 0;
  for (let r = 0; r < rows; r += 2) for (let c = 0; c < cols; c += 2) {
    const k = r * cols + c;
    if (ter.walk[k] || !ter.rise[k] || ter.heights[k] !== 0 || ter.dist[k] < 0.8 || ter.dist[k] > 1.4) continue;
    if (hash2(c, r, seed + 71) > 0.3 || !nearPool(c, r)) continue;
    const x = ter.x0 + c * cell + (hash2(c, r, seed + 72) - 0.5) * cell, y = ter.y0 + r * cell + (hash2(c, r, seed + 73) - 0.5) * cell;
    const { f, kind } = cells[Math.floor(hash2(c, r, seed + 74) * cells.length)];
    if (avoid(x, y, f.w / PX / 2) || ter.walk[cellOf(ter, x, y)] || ter.low[cellOf(ter, x, y)]) continue;
    trees.push({ id: `rim:${n++}`, kind, frame: f.key, foot: { x, y }, footH: ter.heightAt(x, y), size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h }, flipX: hash2(c, r, seed + 75) > 0.5, lean: SCENERY_LEAN, fade: 1, shade: 1, sortY: y });
  }
}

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

/** 大岩的側面：斜斜碎開的岩塊（跟岩脊的直柱分開）、縫裡一點灰。 */
const ROCKFACE = [[26, 20, 25], [42, 33, 38], [60, 47, 51], [86, 68, 70]];
function rockfacePixel(x, y) {
  const band = y >> 3, ry = y & 7, u = (x + band * 5 + (ry >> 1) + 64) & 63, bx = u >> 4, rx = u & 15; // 一層 8 像素、一塊 16 像素，塊的縫斜斜的（64 像素接得起來）
  if (ry === 0 || rx === 0) return hash2(x, y, 321) > 0.85 ? [70, 64, 68] : ROCKFACE[0];
  const tone = 1 + Math.floor(hash2(bx, band, 323) * 2);
  if (ry === 1) return ROCKFACE[Math.min(3, tone + 1)];
  if (ry === 7) return ROCKFACE[Math.max(0, tone - 1)];
  return hash2(x >> 1, y >> 1, 325) > 0.93 ? ROCKFACE[3] : ROCKFACE[tone];
}

/**
 * 地形貼圖（scene_theme.js 的 terrainPixel）：T＝zone_lavaland_theme.js 的 lavaland 主題（dirt＝暗玄武岩）。
 *   face＝岩脊、熔溝壁的崖面（柱狀玄武岩）；rockface／rock＝大岩的側面與頂面；pool＝熔溝的熔岩面（冷卻的黑殼、殼縫裡壓低亮度的暗橙熔流）；
 *   moss＝升高的岩脊頂（暗玄武岩夾灰燼、很少的細橙裂紋）；cliff＝低一層的地面與架子（炭黑的碎石地、沒有熔流）；deep＝外圍深處。
 */
function terrainPixel(T, kind, x, y) {
  if (kind === "face") return facePixel(x, y);
  if (kind === "rockface") return rockfacePixel(x, y);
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
    text: "炭黑的玄武岩火山脊。地板照地形補充包：北、東、西多半是一根根柱狀節理的岩脊（比地板明顯高）；外面量不到地面的地方是熔溝——一道岩殼崖面往下到冷卻的黑殼，殼縫裡有壓低亮度的暗橙熔流；真的往下的地方是低一層的碎石地，枯樹與岩柱從那裡長上來。鏡頭那一側往下一層架子，塞滿頂端接近地板的岩塊。大岩堆是粗塊面的 3D，霧帶一點暖色。",
    notes: [
      "補充包的「往下的崖」裡內外量到同一個低的面（基準面）這一區很少：當沒判定，照決定 24 畫成高起來的岩脊（只有 0037、0038、0039 看得出差別）。改成往下只要把 BASE_PLANE 換成 \"down\"（對照圖 docs/img/hd2d/r41/r41_ab_*）。",
      "熔岩只畫在補充包「沒支撐的邊」（熔溝）；低一層的地面與架子是碎石，沒有熔流，地形也不發光（亮度在預警以下）。",
      "很大的岩堆壓進地形、切成幾塊高低不一的 3D 岩塊；小岩石、玄武岩柱（規格的石筍）、燒焦的枯樹、火棘叢重畫；熔脊自己的植物是枯樹、火棘叢與燒焦的樹樁。",
      "只有商人房的鐵鉤燈箱發光；起點的舊窯是熄的，戰鬥房沒有發光的景物。熔脊沒有橋與階梯。",
      "首領房外圍一圈破爐環殘段，南邊那一段不放；沒有岩脊的方向站在熔溝邊的平地上。",
    ],
  },
  plant(ctx) {
    const segs = furnaceRing(ctx), spots = landmarks(ctx);
    const ring = placeObjects(ctx, segs, (o) => FURNACE[o.v], { idPrefix: "furnace" });
    const marks = placeObjects(ctx, spots, (o) => (o.k === "kiln" ? KILN : LANTERN), { idPrefix: "landmark" });
    const mine = [...segs, ...spots];
    const objs = (PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? []).filter((o) => !NATURAL.has(look(o)) || !mine.some((s) => near(o, s.x, s.y, CLEAR))); // 地標旁邊的規格岩石、岩柱、枯樹讓開（木桶木箱留著）
    const from = ctx.trees.length, placed = placeObjects(ctx, objs, look);
    dropBad(ctx, from);
    const ter = ctx.terrain;
    const lowAt = (x, y) => { const k = cellOf(ter, x, y); return k >= 0 && k < ter.low.length && ter.low[k] === 1; };
    const blocked = (x, y) => ter.mat?.[cellOf(ter, x, y)] === 1 || lowAt(x, y) || lowAt(x - 1.2, y) || lowAt(x + 1.2, y) || lowAt(x, y - 1.2) || lowAt(x, y + 1.2); // 大岩上、熔溝裡、熔溝邊 1.2 單位內（窄窄的岩脊尖上）不種
    const avoid = (x, y, half) => placed.avoid(x, y, half) || ring.avoid(x, y, half) || marks.avoid(x, y, half) || blocked(x, y);
    fillScenery(ctx, FILL, { avoid, shelf: true });
    rimFill(ctx, (x, y, half) => placed.avoid(x, y, half) || ring.avoid(x, y, half) || marks.avoid(x, y, half) || ter.mat?.[cellOf(ter, x, y)] === 1);
  },
  terrainPixel,
  relief: kilnRelief,
  clutter: { extra: pebbles }, // 草叢照舊畫面的主題顏色（焦枯草，zone_lavaland_theme.js 的 tufts）
  light: { fog: { color: [0.1, 0.055, 0.042], max: 0.5, belowMax: 0.8 }, dof: { pitNear: 3, pitFar: 10 } }, // 霧帶一點暖色：熔溝上的蒸氣；dof：架子上的岩塊頂端接近地板，不糊（issue #60）
  snapshot: { room: "room.spec_0027", seed: 4141 },
};
