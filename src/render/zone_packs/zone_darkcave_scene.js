// 礦潮穴（Zone_DarkCave，主題 "darkcave"）的 HD-2D 場景主題（issue #40）：濕冷的礦坑。
//   景物：先照規格包碰撞物件的擺放資料放（src/content/scene_placements/darkcave.js：石筍、礦晶簇、岩石與岩壁、礦架、鐵籠、岩柱），
//         再在土坡與中間的土丘上補滿一層（石筍、礦石塊、不發光的金礦與黑曜小晶簇；避開已經放了東西的地方）。
//   規格的地標（zone_briefs.json zone.0002）：起點房出生點旁的採掘棚、商人房的黃銅秤、首領房外圍一圈「塌陷礦井」（斷掉的坑道支架與高岩柱，斷續；南邊鏡頭那一段不放）。
//   地形貼圖：土坡＝濕石夾一小段一小段的淺礦脈；斷崖＝黑色深坑（近黑、偶爾一點礦晶的反光）；外圍深處更暗。
//   地面小物：暗青苔的草叢（同舊畫面的主題）＋地板外那一圈的小碎石。光：青、紫、白的礦晶發冷光、採掘棚與黃銅秤的銅燈發暖光；霧＝壓暗的青灰。
// 呼叫者：zone_darkcave.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md。

import { hash2, createVisualRng } from "../pixel.js";
import { placeObjects } from "../hd2d/placed.js";
import { fillScenery } from "../hd2d/scenery_fill.js";
import { paintRock, paintStele } from "../sprites/scenery_kit.js";
import {
  paintStalagmite, paintCrystal, paintOreRack, paintCage, paintShoring, paintRockColumn, paintGravel, paintMineShed, paintBrassScale,
  CRYSTAL_PALS, DC_KIT,
} from "./zone_darkcave_scene_sprites.js";
import PLACEMENTS from "../../content/scene_placements/darkcave.js";
import { PITCH } from "../hd2d/camera.js";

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

const STALAG = { kind: "stalagmite", key: "dc|stalag", paint: (w, h, v) => paintStalagmite(w, h, v), maxPiece: 3, minW: 0.8, maxW: 3, minH: 1.2, maxH: 4.5, top: 0.2, center: true };
const ROCK = { kind: "rock", key: "dc|rock", paint: (w, h, v) => paintRock(w, h, v, DC_KIT), maxPiece: 5, minW: 0.8, maxW: 5.5, minH: 0.6, maxH: 4.5, top: 0.55 };

/** 擺放資料的一個物件 → 怎麼畫（placed.js 的 look；null＝不畫：橋、梯子、太矮的、掛在洞頂的、看不出是什麼的）。 */
function look(o) {
  if (o.k === "bridge" || o.k === "stairs") return null;
  if (o.h < 0.5) return null; // 平貼在地上的碎石、鷹架的地板
  const name = o.n;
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
  if (/scaffold/i.test(name)) return { kind: "shoring", key: "dc|shoring", paint: (w, h, v) => paintShoring(w, h, v), maxPiece: 3, minW: 2, maxW: 3, minH: 2.5, maxH: 4, top: 0.1 };
  if (/altar/i.test(name)) return { kind: "stele", key: "dc|altar", paint: (w, h, v) => paintStele(w, h, v, DC_KIT, "flat"), minW: 1.2, maxW: 2.4, minH: 1, maxH: 1.8, top: 0.4 };
  if (o.k === "pillar") return { kind: "pillar", key: "dc|column", paint: (w, h, v) => paintRockColumn(w, h, v), variants: 2, minW: 1, maxW: 2, minH: 3, maxH: 6, top: 0.15, center: true };
  if (o.k === "rock" || o.k === "cliff" || o.k === "wall" || o.k === "ice") return ROCK;
  return null; // other：MESH、木板、書堆（擺在礦架上的）…
}

/** 首領房：場地外圍一圈「塌陷礦井」的輪廓（規格「首領房用塌陷礦井作輪廓」）——斷掉的坑道支架與高岩柱輪流，站在土坡上、離可走格 1.8–4 單位，每 4 個缺一個；南邊那一段（鏡頭那一側）不放。 */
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
    for (let r = R * 0.6; r < R * 1.6; r += 0.5) { // 從場地往外找第一個「土坡上、離地板夠遠」的點
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      const c = Math.round((x - ter.x0) / ter.cell), rr = Math.round((y - ter.y0) / ter.cell), k = rr * ter.cols + c;
      if (k < 0 || k >= ter.dist.length || !ter.rise[k] || ter.dist[k] < 1.8) continue;
      if (ter.dist[k] > 4) break;
      out.push(i % 2 ? { k: "shaftColumn", n: "ShaftColumn", x, y, w: 1.4, d: 1.4, a: 0, h: 4 + hash2(i, 5, 78) * 1.5, b: 0 } : { k: "shaftFrame", n: "ShaftFrame", x, y, w: 2.6, d: 0.6, a: 0, h: 3 + hash2(i, 6, 78) * 0.8, b: 0 });
      break;
    }
  }
  return out;
}
const SHAFT_LOOK = (o) => (o.k === "shaftColumn"
  ? { kind: "pillar", key: "dc|shaftcol", paint: (w, h, v) => paintRockColumn(w, h, v), variants: 2, minW: 1.2, maxW: 1.6, minH: 4, maxH: 5.5, top: 0.15, center: true }
  : { kind: "shoring", key: "dc|shaftframe", paint: (w, h, v) => paintShoring(w, h, v, true), variants: 3, maxPiece: 3, minW: 2.4, maxW: 2.8, minH: 3, maxH: 4, top: 0.1, center: true });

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

/** 補滿用的立牌（照雜湊平均挑：石筍多、礦石塊與小晶簇少一點）。 */
const FILL = [
  ...[[24, 56, 0], [16, 40, 1], [32, 64, 2], [20, 48, 3]].map(([w, h, v]) => ({ key: `dc|stalag|${w}x${h}|${v}`, paint: () => paintStalagmite(w, h, v), kind: "stalagmite" })),
  ...[[40, 32, 0], [56, 40, 1], [28, 24, 2]].map(([w, h, v]) => ({ key: `dc|rock|${w}x${h}|${v}`, paint: () => paintRock(w, h, v, DC_KIT), kind: "rock" })),
  { key: "dc|crystal|mineral|24x32|0", paint: () => paintCrystal(24, 32, 0, CRYSTAL_PALS.mineral), kind: "crystal" }, // 補滿的不發光：只用本來就不發光的金礦、黑曜（青紫白的發光晶簇只照擺放資料放）
  { key: "dc|crystal|obsidian|24x24|1", paint: () => paintCrystal(24, 24, 1, CRYSTAL_PALS.obsidian), kind: "crystal" },
];

/** 地形貼圖（scene_theme.js 的 terrainPixel）：土坡＝濕石夾淺礦脈；斷崖＝黑色深坑；外圍深處更暗。T＝zone_darkcave.js 的 darkcave 主題。 */
function terrainPixel(T, kind, x, y) {
  const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "moss") { // 濕石：主題的深石色＋偶爾一小段斜斜的淺礦脈＋濕亮點
    const vein = Math.abs(((x + y * 0.6 + hash2(x >> 4, y >> 4, 23) * 30) % 22) - 11) < 0.7 && hash2(x >> 3, y >> 3, 29) > 0.72;
    if (vein) return fine > 0.5 ? [148, 126, 86] : [110, 96, 70];
    if (fine > 0.96) return [70, 92, 100];
    return T.floor[Math.min(4, 2 + Math.floor(n * 2 + fine * 0.6))];
  }
  if (kind === "cliff") { // 黑色深坑：近黑的藍灰＋零星的礦晶反光
    if (hash2(x, y, 31) > 0.995) return [70, 130, 140];
    const k = 0.7 + n * 0.3;
    return [9 * k, 12 * k, 17 * k];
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
    text: "濕冷的礦坑：石筍、會發冷光的青紫白礦晶、岩石。鏡頭那一側是黑色深坑，地板邊保留原本的描邊。",
    notes: [
      "首領房與前廳原本的書架畫成礦架、籠子畫成鐵籠，前廳變成兩邊排滿礦架的走道。",
      "從洞頂垂下來的鐘乳石不畫（新畫面看不到洞頂）。",
      "首領房外圍一圈塌陷礦井（斷掉的支架、高岩柱），南邊入口那一段不放；起點加採掘棚、商人旁加黃銅秤。",
    ],
  },
  plant(ctx) {
    const placed = placeObjects(ctx, PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? [], look);
    const shaft = placeObjects(ctx, bossShaft(ctx), SHAFT_LOOK, { idPrefix: "shaft" });
    const marks = placeObjects(ctx, landmarks(ctx), (o) => (o.k === "shed" ? SHED : SCALE), { idPrefix: "landmark" });
    const avoid = (x, y, half) => placed.avoid(x, y, half) || shaft.avoid(x, y, half) || marks.avoid(x, y, half);
    fillScenery(ctx, FILL, { avoid, pit: false }); // 鏡頭那一側是黑色深坑：不種東西
  },
  terrainPixel,
  clutter: { extra: gravel }, // 草叢照舊畫面的主題顏色（暗青苔，zone_darkcave.js 的 tufts）
  light: { fog: { color: [0.05, 0.065, 0.085], max: 0.5, belowMax: 0.85 } },
  snapshot: { room: "room.spec_0117", seed: 4140 },
};
