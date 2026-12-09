// 礦潮穴（Zone_DarkCave，主題 "darkcave"）的 HD-2D 場景主題（issue #40；2026-12-09 照 #60／#63 的新做法重做）：濕冷的礦坑。
//   地形（relief）：逐邊表面分類（地形補充包 V2，src/content/scene_surfaces/darkcave.js）——往上的牆＝冷色岩層的岩壁；往下的崖裡內外量到同一個低的面（基準面，約七成）當沒判定（BASE_PLANE）、
//         其餘往下的崖＝低一層的洞底（石筍從那裡長上來）、
//         「沒支撐的邊」＝深坑（往下＋霧，不種東西；規格「黑色深坑」，決定 26 的區域特色）、低障礙＝一圈矮岩；沒判定照決定 24–26（北、東、西高起來，南邊架子上塞岩塊與石筍）。
//         大的規格岩石（ShattRocks、Cliff Cave…）壓進地形變成粗塊面的 3D；能走的鷹架（Scaffolding）與橋是木板的構件，下面是坑底。
//   景物：照規格包碰撞物件的擺放資料放（src/content/scene_placements/darkcave.js：石筍、礦晶簇、小岩石、礦架、鐵籠、岩柱、木梯），再在岩壁上、洞底、架子上補滿（石筍、濕石、穴菇、不發光的晶簇）。
//   規格的地標（zone_briefs.json zone.0002）：起點房出生點旁的採掘棚、商人房的黃銅秤、首領房外圍一圈「塌陷礦井」（斷掉的坑道支架與高岩柱，斷續；南邊鏡頭那一段不放）。
//   光：青、紫、白的礦晶發冷光（稀疏的礦光）、採掘棚與黃銅秤的銅燈發暖光；霧＝壓暗的青灰。
// 呼叫者：zone_darkcave.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md、施工筆記 docs/hd2d/R3_DARKCAVE.md。

import { hash2, createVisualRng } from "../pixel.js";
import { placeObjects } from "../hd2d/placed.js";
import { fillScenery, SCENERY_LEAN } from "../hd2d/scenery_fill.js";
import { paintStele } from "../sprites/scenery_kit.js";
import {
  paintStalagmite, paintCrystal, paintCaveRock, paintFungus, paintOreRack, paintCage, paintShoring, paintRockColumn, paintLadder, paintGravel, paintMineShed, paintBrassScale,
  CRYSTAL_PALS, DC_KIT,
} from "./zone_darkcave_scene_sprites.js";
import PLACEMENTS from "../../content/scene_placements/darkcave.js";
import SURFACES from "../../content/scene_surfaces/darkcave.js";
import { PITCH } from "../hd2d/camera.js";
import { structures } from "../hd2d/structures.js";
import { dropHints, lowNear, placedStamps, shelfMasses, surfacesOf } from "../hd2d/relief_kit.js";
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
const stampOf = (o) => (!["rock", "cliff", "wall", "ice"].includes(o.k) || Math.max(o.w, o.d) < 3 || o.h < 0.8 ? null : { h: Math.min(Math.max(o.h, 1.2), 5.5) });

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

/** 這一點的地形格。 */
const cellOf = (ter, x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);

/** 首領房：場地外圍一圈「塌陷礦井」的輪廓（規格「首領房用塌陷礦井作輪廓」）——斷掉的坑道支架與高岩柱輪流，站在升高的岩壁上、離可走格 1.8–4 單位，每 4 個缺一個；南邊那一段（鏡頭那一側）不放。 */
function bossShaft(ctx) {
  const { room, terrain: ter } = ctx;
  const arena = room.layout?.arena; // 原版佈局的首領場地 { at: [x, y], r }（礦潮穴的 r 是 null）
  if (room.type !== "boss" || !arena) return [];
  const [cx, cy] = arena.at, out = [];
  const R = arena.r ?? Math.min(room.w, room.h) * 0.4;
  for (let i = 0; i < 28; i++) {
    if (i % 4 === 3) continue; // 斷續
    const a = (i / 28) * Math.PI * 2;
    if (Math.sin(a) > 0.45) continue; // 南邊那一段（鏡頭那一側、入口走道）不放：高的支架會擋住場地
    let spot = null, rim = null;
    for (let r = R * 0.6; r < R * 1.6; r += 0.5) { // 從場地往外找第一個「升高的岩壁上、離地板夠遠」的點；外面是深坑的那幾段退一步站在坑邊（地板外那一圈平地）
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, k = cellOf(ter, x, y);
      if (k < 0 || k >= ter.dist.length || !ter.rise[k]) continue;
      if (!rim && ter.heights[k] === 0 && ter.dist[k] >= 1 && ter.dist[k] <= 1.4) rim = { x, y };
      if (ter.dist[k] < 1.8 || ter.heights[k] < 0.3) continue;
      if (ter.dist[k] <= 4) spot = { x, y };
      break;
    }
    const p = spot ?? rim;
    if (p) out.push(i % 2 ? { k: "shaftColumn", n: "ShaftColumn", x: p.x, y: p.y, w: 1.4, d: 1.4, a: 0, h: 4 + hash2(i, 5, 78) * 1.5, b: 0 } : { k: "shaftFrame", n: "ShaftFrame", x: p.x, y: p.y, w: 2.6, d: 0.6, a: 0, h: 3 + hash2(i, 6, 78) * 0.8, b: 0 });
  }
  return out;
}
const SHAFT_LOOK = (o) => (o.k === "shaftColumn"
  ? { kind: "pillar", key: "dc|shaftcol", paint: (w, h, v) => paintRockColumn(w, h, v), variants: 2, minW: 1.2, maxW: 1.6, minH: 4, maxH: 5.5, top: 0.15, center: true }
  : { kind: "shoring", key: "dc|shaftframe", paint: (w, h, v) => paintShoring(w, h, v, true), variants: 3, maxPiece: 3, minW: 2.4, maxW: 2.8, minH: 3, maxH: 4, top: 0.1, center: true });

/**
 * 地標放在 (ax, ay) 附近：最近的「升高的岩壁上（高 ≥ 0.3）、離地板 lo–hi 單位」的點（北邊優先：南邊是鏡頭那一側，算遠一點）；
 * 岩壁比地板外那一圈平地（離地板 0.6–1.4、高 0）遠很多就放在平地上（四周都是深坑的商人房、商人旁邊沒有岩壁的）。
 */
function nearSlope(ter, ax, ay, lo, hi) {
  let best = null, flat = null;
  for (let k = 0; k < ter.dist.length; k++) {
    if (ter.walk[k]) continue;
    const x = ter.x0 + (k % ter.cols) * ter.cell, y = ter.y0 + Math.floor(k / ter.cols) * ter.cell;
    const d = Math.hypot(x - ax, (y - ay) * (y > ay ? 2 : 1));
    if (ter.rise[k] && ter.heights[k] >= 0.3 && ter.dist[k] >= lo && ter.dist[k] <= hi) { if (!best || d < best.d) best = { x, y, d }; }
    else if (ter.heights[k] === 0 && ter.dist[k] >= 0.6 && ter.dist[k] <= 1.4 && y <= ay + 1) { if (!flat || d < flat.d) flat = { x, y, d }; }
  }
  return best && (!flat || best.d <= flat.d + 2) ? best : flat ?? best; // 岩壁上的點遠很多（> 坑邊的點 + 2）就站在坑邊
}
/** 起點房的採掘棚（出生點旁）、商人房的黃銅秤（商人旁）。 */
function landmarks(ctx) {
  const { room, terrain: ter } = ctx;
  if (room.type === "rest" && room.heroSpawn && !room.specRoom?.endsWith("a")) {
    const p = nearSlope(ter, room.heroSpawn.x, room.heroSpawn.y, 2.2, 3.5);
    if (p) return [{ k: "shed", n: "MineShed", x: p.x, y: p.y, w: 3.4, d: 1.8, a: 0, h: 2.5, b: 0 }];
  }
  if (room.type === "merchant" && room.altar) {
    const p = nearSlope(ter, room.altar.x, room.altar.y, 1.2, 2.5);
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
 * 這一區照決定 24 當沒判定（basePlane "unresolved"）：北、東、西是高起來的岩層洞壁（看截圖選的：照往下畫時大半的邊是暗的洞底、地板跟牆分不出來，
 * 對照圖 docs/img/hd2d/r40/r40_ab_*）；真的落差（不是基準面的往下的崖、沒支撐的邊＝深坑）照補充包往下（決定 26：礦潮穴的深坑）。改回 "down" 只換這一個字。
 */
const BASE_PLANE = "unresolved";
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

/**
 * 鏡頭那一側（往下掉的地方）照擺放資料放的立牌：頂端往北推了後仰那一段，平面上落在地板或平的那一圈上的拿掉（共用規則 tests/hd2d_zone_rules.mjs；
 * 礦潮穴的岩棚很窄，規格的石筍、小石頭常站在崖邊，高一點的頂端會蓋到地板邊）；腳底在深坑裡的也拿掉（決定 26：深坑不種東西）。from＝這一批從 ctx.trees 的第幾個開始。
 */
function dropOverFloor(ctx, from) {
  const ter = ctx.terrain, keep = ctx.trees.slice(0, from);
  for (const b of ctx.trees.slice(from)) {
    const k = cellOf(ter, b.foot.x, b.foot.y);
    if (ter.surf?.[k] === SURF.FOG) continue; // 深坑裡不放（規格的石筍、礦晶站在坑壁的岩棚上：新畫面的坑壁是一道崖面，沒有岩棚）
    if (!ter.rise[k] && !ter.walk[k]) {
      const up = b.size.h * b.anchor.y, rad = (b.lean * Math.PI) / 180, kt = cellOf(ter, b.foot.x, b.foot.y - up * Math.sin(rad));
      if (ter.walk[kt] || ter.dist[kt] <= 1.5) continue;
    }
    keep.push(b);
  }
  ctx.trees.length = 0;
  ctx.trees.push(...keep);
}

/** 深坑邊上的小東西（穴菇、小晶簇、矮石筍）：外面是深坑的那幾段邊，地板外那一圈平地（北、東、西：鏡頭那一側不放）稀稀地長一點——四周都是深坑的房間才不會是一塊光禿禿的島。 */
const RIM = [[16, 16, 0, "fungus"], [20, 18, 1, "fungus"], [14, 30, 2, "stalagmite"], [16, 18, 3, "crystal"]];
function rimFill(ctx, avoid) {
  const { terrain: ter, atlas, trees, frames, px: PX, seed } = ctx;
  const cells = RIM.map(([w, h, v, kind]) => {
    const f = kind === "fungus" ? atlas.cell(`dc|fungus|${w}x${h}|${v}`, () => paintFungus(w, h, v)) : kind === "crystal" ? atlas.cell(`dc|crystal|obsidian|${w}x${h}|${v}`, () => paintCrystal(w, h, v, CRYSTAL_PALS.obsidian)) : atlas.cell(`dc|stalag|${w}x${h}|${v}`, () => paintStalagmite(w, h, v));
    frames.set(f.key, { w: f.w, h: f.h, ax: f.ax, ay: f.ay });
    return { f, kind };
  });
  const { cols, rows, cell } = ter, reach = Math.round(3 / cell);
  const nearPit = (c, r) => { for (const [dc, dr] of [[1, 0], [-1, 0], [0, -1], [1, -1], [-1, -1], [1, 1], [-1, 1]]) { const cc = c + dc * reach, rr = r + dr * reach; if (cc >= 0 && rr >= 0 && cc < cols && rr < rows && ter.surf?.[rr * cols + cc] === SURF.FOG) return true; } return false; };
  let n = 0;
  for (let r = 0; r < rows; r += 2) for (let c = 0; c < cols; c += 2) {
    const k = r * cols + c;
    if (ter.walk[k] || !ter.rise[k] || ter.heights[k] !== 0 || ter.dist[k] < 0.8 || ter.dist[k] > 1.4) continue;
    if (hash2(c, r, seed + 71) > 0.3 || !nearPit(c, r)) continue;
    const x = ter.x0 + c * cell + (hash2(c, r, seed + 72) - 0.5) * cell, y = ter.y0 + r * cell + (hash2(c, r, seed + 73) - 0.5) * cell;
    const { f, kind } = cells[Math.floor(hash2(c, r, seed + 74) * cells.length)];
    if (avoid(x, y, f.w / PX / 2) || ter.walk[cellOf(ter, x, y)]) continue;
    trees.push({ id: `rim:${n++}`, kind, frame: f.key, foot: { x, y }, footH: ter.heightAt(x, y), size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h }, flipX: hash2(c, r, seed + 75) > 0.5, lean: SCENERY_LEAN, fade: 1, shade: 1, sortY: y });
  }
}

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

/** 大石的側面：斜斜碎開的岩塊（跟洞壁的橫岩層分開）。 */
function rockfacePixel(x, y) {
  const band = y >> 3, ry = y & 7, u = (x + band * 5 + (ry >> 1) + 64) & 63, bx = u >> 4, rx = u & 15; // 一層 8 像素、一塊 16 像素，塊的縫斜斜的（64 像素接得起來）
  if (ry === 0 || rx === 0) return ROCKFACE[0];
  const tone = 1 + Math.floor(hash2(bx, band, 321) * 2);
  if (ry === 1) return ROCKFACE[Math.min(3, tone + 1)];
  if (ry === 7) return ROCKFACE[Math.max(0, tone - 1)];
  return hash2(x >> 1, y >> 1, 323) > 0.93 ? ROCKFACE[3] : ROCKFACE[tone];
}

/**
 * 地形貼圖（scene_theme.js 的 terrainPixel）：T＝zone_darkcave.js 的 darkcave 主題（floor＝深石、dirt＝可走的濕石）。
 *   face＝岩壁的崖面（冷色岩層）；rockface／rock＝大石的側面與頂面；pool＝橋、鷹架下面的坑底；moss＝升高的岩壁頂（濕石夾淺礦脈）；
 *   cliff＝往下的地方（低一層的洞底、南邊的架子、深坑；比地板暗但看得出碎石，不是一片黑：深的地方由霧壓暗）；deep＝外圍深處。
 */
function terrainPixel(T, kind, x, y) {
  if (kind === "face") return strataPixel(x, y);
  if (kind === "rockface") return rockfacePixel(x, y);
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

export const DARKCAVE_SCENE = {
  // 給人看的說明（演示頁 /demos/hd2d_zones/ 與截圖集讀；#62）
  about: {
    title: "礦潮穴",
    text: "濕冷的礦坑。地板照地形補充包：北、東、西多半是一層一層冷色岩層的岩壁（比地板明顯高），真的往下的地方是低一層的洞底、石筍從那裡長上來；外面量不到地面的地方是深坑（往下沉進暗霧、不種東西）。鏡頭那一側往下一層架子，塞滿頂端接近地板的岩塊與石筍。大的岩石是粗塊面的 3D，能走的鷹架與橋是木板，下面是坑底。",
    notes: [
      "補充包把一半的邊判成「往下的崖」，大多是內外量到同一個低的面（基準面）：這一區當沒判定，照決定 24 畫成高起來的岩壁；真的落差與深坑照補充包往下。改成往下只要把 BASE_PLANE 換成 \"down\"（對照圖 docs/img/hd2d/r40/r40_ab_*）。",
      "石筍、礦晶、岩石、岩柱、坑道支架、礦架、鐵籠重畫：滴水環、晶面與亮稜、岩層紋、鐵片與鏽；洞窟自己的植物是灰藍的穴菇叢（不發光）。只有青、紫、白的礦晶發冷光。",
      "首領房與前廳原本的書架畫成礦架、籠子畫成鐵籠、折梯畫成木梯；從洞頂垂下來的鐘乳石不畫。",
      "首領房外圍一圈塌陷礦井（斷掉的支架、高岩柱），南邊入口那一段不放；起點加採掘棚、商人旁加黃銅秤（四周都是深坑的商人房放在地板邊）。",
    ],
  },
  plant(ctx) {
    const objects = PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? [];
    structures(ctx.terrain, deckObjects(objects), ctx.structures, { pool: -DC_RELIEF.pool }); // 橋、鷹架（issue #63 的構件）
    const from = ctx.trees.length, placed = placeObjects(ctx, objects, look);
    dropOverFloor(ctx, from);
    const shaft = placeObjects(ctx, bossShaft(ctx), SHAFT_LOOK, { idPrefix: "shaft" });
    const marks = placeObjects(ctx, landmarks(ctx), (o) => (o.k === "shed" ? SHED : SCALE), { idPrefix: "landmark" });
    const ter = ctx.terrain;
    const blocked = (x, y) => { const k = cellOf(ter, x, y); return ter.mat?.[k] === 1 || ter.low?.[k] === 1 || ter.surf?.[k] === SURF.FOG; }; // 大石上、坑底、深坑裡不種
    const avoid = (x, y, half) => placed.avoid(x, y, half) || shaft.avoid(x, y, half) || marks.avoid(x, y, half) || blocked(x, y);
    fillScenery(ctx, FILL, { avoid, shelf: true });
    rimFill(ctx, avoid);
  },
  terrainPixel,
  relief: darkcaveRelief,
  structureColors: STRUCTURE_COLORS,
  clutter: { extra: gravel }, // 草叢照舊畫面的主題顏色（暗青苔，zone_darkcave.js 的 tufts）
  light: { fog: { color: [0.065, 0.085, 0.115], max: 0.5, belowMax: 0.8 }, dof: { pitNear: 3, pitFar: 10 } }, // dof：架子上的岩塊頂端接近地板，不糊（issue #60）
  snapshot: { room: "room.spec_0117", seed: 4140 },
};
