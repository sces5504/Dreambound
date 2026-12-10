// 霜燧峰（Zone_SnowMountain，主題 "snowmountain"）的 HD-2D 場景主題（issue #42；2026-12-09 照新做法重做：docs/hd2d/R4_FROSTFLINT.md）：積雪的山脊。
// 呼叫者：zone_snowmountain.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「src/render/zone_packs/zone_snowmountain_scene.js」。

import { hash2, createVisualRng, PixelBuffer } from "../pixel.js";
import { placeObjects, onFloor, dropUnfit, standable, arenaRing } from "../hd2d/placed.js";
import { fillScenery } from "../hd2d/scenery_fill.js";
import { paintColumn, paintFence } from "../sprites/scenery_kit.js";
import {
  paintSnowPine, paintShelfPine, paintJuniper, paintSnowRock, paintCrystal, paintTotem, paintIceFloe, paintBarrel, paintLogs, paintPlankPile,
  paintIceCrown, paintWindbreak, paintClothBundle, paintSnowStele, withSnow, paintMeasuredPlant, paintFrostSpire,
  FROST_KIT, FROST_ICE, FROST_OBSIDIAN, FROST_SNOW, FROST_WOOD, FROST_OUTLINE,
} from "./zone_snowmountain_scene_sprites.js";
import PLACEMENTS from "../../content/scene_placements/frostflint.js";
import SURFACES from "../../content/scene_surfaces/frostflint.js";
import { PITCH } from "../hd2d/camera.js";
import { structures } from "../hd2d/structures.js";
import { placedStamps, shelfMasses, surfacesOf, stampRule, vertexAt } from "../hd2d/relief_kit.js";
import { SURF } from "../hd2d/surface_field.js";
import { CLS, DIRS, decodeRuns } from "../hd2d/surface_codec.js";

const PINES = [0, 1, 2, 3].map((v) => ({ key: `snow|pine|${v}`, paint: () => paintSnowPine(v), kind: "tree" }));
const SHELF_PINES = [0, 1, 2].map((v) => ({ key: `snow|pine|short|${v}`, paint: () => paintShelfPine(v), kind: "tree" })); // 鏡頭那一側的架子：頂端剛好接近地板
const JUNIPERS = [0, 1].map((v) => ({ key: `snow|juniper|${v}`, paint: () => paintJuniper(v), kind: "shrub" }));
const FILL_ROCKS = [[40, 32, 0], [28, 24, 2]].map(([w, h, v]) => ({ key: `snow|rock|${w}x${h}|${v}`, paint: () => paintSnowRock(w, h, v), kind: "rock" })); // 小石頭（大的岩塊壓進地形）
const FILL_ICE = [[24, 32, 0], [32, 40, 1]].map(([w, h, v]) => ({ key: `snow|ice|${w}x${h}|${v}`, paint: () => paintCrystal(w, h, v), kind: "crystal" }));
/** 補滿用的立牌（照雜湊平均挑：雪松多、矮杜松、小石頭與冰晶少一點；架子上 scenery_fill.js 只會挑得到矮雪松）。 */
const FILL = [...PINES, PINES[0], PINES[2], ...SHELF_PINES, ...JUNIPERS, ...FILL_ROCKS, FILL_ICE[0]];
/** 大的冰晶發的冷光（每間房只有幾個，不搶英雄的光）。 */
const ICE_LIGHT = { r: 2.6, color: [0.55, 0.78, 1], intensity: 0.32, lift: 1 };

/** 擺放資料的一個物件 → 怎麼畫（placed.js 的 look；null＝不畫）。名稱分錯的幾個在這裡照名稱改（KIND_RULES 不動）。 */
function look(o) {
  const name = o.n;
  if (/plankpile/i.test(name)) return { kind: "pile", key: "snow|planks", paint: (w, h, v) => paintPlankPile(w, h, v), maxPiece: 3, minW: 1.2, maxW: 2.6, minH: 1, maxH: 2.2, top: 0.4 }; // 木板堆（分到 bridge，其實是道具）
  if (o.k === "bridge" || o.k === "stairs") return null; // 橋、階梯：構件（structures.js，issue #63）
  if (/BridgeMiddle|IceLakeShore/.test(name)) return null; // 名字分到 crystal（Bridge「gem」iddle、Sh「ore」）：橋（構件畫）與湖岸（能走）
  if (o.h < 0.5) return null; // 平貼在地上的碎石、冰屑
  if (stampOf(o)) return null; // 大石壓進地形（relief 的 stamps；issue #60）
  if (o.k === "other") {
    if (/^Pedestal/.test(name)) return { kind: "stele", key: "snow|pedestal", paint: (w, h, v) => paintSnowStele(w, h, v, "flat"), minW: 1.2, maxW: 2, minH: 1.5, maxH: 3.6, top: 0.3, center: true };
    return null; // 碰撞小方塊、矛、晾魚架、看不出是什麼的
  }
  if (o.k === "crystal") {
    const obsidian = /obsidian/i.test(name);
    const big = !obsidian && o.h >= 2 && /mineral|icecrystal|metal|pillarshard/i.test(name);
    return {
      kind: "crystal", key: obsidian ? "snow|obsidian" : "snow|crystal", paint: (w, h, v) => paintCrystal(w, h, v, obsidian ? FROST_OBSIDIAN : FROST_ICE),
      maxPiece: 3, minW: 0.6, maxW: 3.5, minH: 0.6, maxH: 4, top: 0.25, center: o.w < 1.5,
      ...(big ? { light: ICE_LIGHT } : {}),
    };
  }
  if (o.k === "ice") {
    if (/floe/i.test(name)) return { kind: "ice", key: "snow|floe", paint: (w, h, v) => paintIceFloe(w, h, v), maxPiece: 3.5, minW: 1, maxW: 4, minH: 0.5, maxH: 1, top: 0.6 };
    // 雪崖、冰屑堆：大塊的積雪岩
    return { kind: "rock", key: "snow|cliffrock", paint: (w, h, v) => paintSnowRock(w, h, v), maxPiece: 5, minW: 1, maxW: 5.5, minH: 0.8, maxH: 4.5, top: 0.55 };
  }
  if (o.k === "pillar") {
    if (/totem/i.test(name)) return { kind: "totem", key: "snow|totem", paint: (w, h, v) => paintTotem(w, h, v), minW: 0.8, maxW: 1.6, minH: 2, maxH: 4.5, top: 0.15, center: true };
    return { kind: "post", key: "snow|post", paint: (w, h, v) => withSnow(paintColumn(w, h, v, { ...FROST_KIT, pal: FROST_WOOD }), 2, v), minW: 0.5, maxW: 0.8, minH: 1.5, maxH: 3, top: 0.15, center: true };
  }
  if (o.k === "fence") {
    if (/Rounded_Big/.test(name)) return null; // 繞場地一大圈的弧形欄杆：佔地是整個圓的外框，切塊會變成一條直線穿過場地（現在的切塊剛好都落在地板或斷崖被擋掉，這一行是保險）
    if (/Staircase/.test(name)) return null; // 往下走的樓梯兩旁的欄杆：模擬是平的、沒有樓梯，畫出來是斷崖邊上一個個側著的小柵欄
    return { kind: "fence", key: "snow|fence", paint: (w, h, v) => withSnow(paintFence(w, h, v, FROST_KIT), 1, v), maxPiece: 2.2, minW: 1, maxW: 2.4, minH: 0.9, maxH: 1.3, top: 0.1 };
  }
  if (o.k === "structure") {
    if (/barrel/i.test(name)) return { kind: "barrel", key: "snow|barrel", paint: (w, h, v) => paintBarrel(w, h, v), maxPiece: 2.4, minW: 0.8, maxW: 2.4, minH: 0.8, maxH: 1.4, top: 0.25, center: true };
    return null; // 船、鷹架、塔：只剩碰撞框，看不出樣子
  }
  if (o.k === "wall" || o.k === "tree") { // 原木牆、柴堆（pf_logpile 被分到 tree）
    if (o.b > 1) return null; // 浮在空中的那截牆角
    return { kind: "logs", key: "snow|logs", paint: (w, h, v) => paintLogs(w, h, v), maxPiece: 3, minW: 1, maxW: 3, minH: 0.8, maxH: 2.4, top: 0.35 };
  }
  if (/runestone/i.test(name) && o.h >= 1.2) return { kind: "stele", key: "snow|rune", paint: (w, h, v) => paintSnowStele(w, h, v, "round"), minW: 1, maxW: 2.4, minH: 1.2, maxH: 3.2, top: 0.25 };
  // 岩石（碎岩、礫石）
  return { kind: "rock", key: "snow|rock", paint: (w, h, v) => paintSnowRock(w, h, v), maxPiece: 5, minW: 0.8, maxW: 5.5, minH: 0.6, maxH: 4, top: 0.55 };
}

/**
 * 首領房：場地外圍一圈冰岩冠（規格「首領房以冰岩冠環繞」）：從場地中心往外找第一個「站得住、離地板 1–4 單位」的點，每隔一段缺一個。
 * 補充包說冬王的場地是一塊圓台（場地邊一圈欄杆、外面往下），所以冰岩冠多半站在欄杆外那一圈平地上；鏡頭那一側（南半圈）不放。
 */
function bossCrowns(ctx) {
  const ter = ctx.terrain; // 規格的場地沒有半徑：照房間大小估（arenaRing）
  return arenaRing(ctx, { count: 24, gap: 3, south: null, from: 0.5, step: 0.25 }, (x, y, k) => (ter.dist[k] < 1.1 || !standable(ter, x, y) ? null : ter.dist[k] > 4 ? "stop" : "here"))
    .map(({ i, x, y }) => ({ k: "crown", n: "IceCrown", x, y, w: 2.6, d: 1.6, a: 0, h: 2.4 + hash2(i, 5, 79) * 0.8, b: 0 }));
}
const CROWN = { kind: "crown", key: "snow|crown", paint: (w, h, v) => paintIceCrown(w, h, v), variants: 2, minW: 2.6, maxW: 2.6, minH: 2.4, maxH: 3.2, top: 0.3, center: true, light: { r: 3, color: [0.55, 0.8, 1], intensity: 0.4, lift: 1.2 } };

/**
 * 首領房場地邊的一圈欄杆（規格 Railing_Rounded_Big：四段弧形欄杆，之前不畫）：照補充包「獨立障礙」的邊（就是這圈欄杆）在場地邊外 0.35 單位立柱子、柱子之間兩道橫木；
 * 鏡頭那一側（南半圈）壓在視線上限以下、只剩一道矮的（不擋場地上的角色）。推進 ctx.structures（構件，three_structures.js）。
 */
function arenaRailing(ctx) {
  const { room, terrain: ter } = ctx;
  const arena = room.layout?.arena, runs = surfacesOf(SURFACES, room);
  if (room.type !== "boss" || !arena || !runs) return;
  const [cx, cy] = arena.at, cell = room.grid?.cell ?? ter.cell, SECTORS = 96, bins = Array.from({ length: SECTORS }, () => []);
  for (const e of decodeRuns(runs)) {
    if (e.cls !== CLS.solid_obstacle) continue;
    const [ox, oy] = DIRS[e.dir], x = (e.c + 0.5 + ox * 0.5) * cell + ox * 0.35, y = (e.r + 0.5 + oy * 0.5) * cell + oy * 0.35;
    const a = Math.atan2(y - cy, x - cx), s = ((Math.floor(((a / (Math.PI * 2)) + 1) * SECTORS)) % SECTORS);
    bins[s].push(Math.hypot(x - cx, y - cy));
  }
  const at = (s) => { const r = bins[s].reduce((a, v) => a + v, 0) / bins[s].length, a = ((s + 0.5) / SECTORS) * Math.PI * 2; return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }; };
  const capAt = (x, y, z) => { const k = vertexAt(ter, x, y); return ter.rise[k] ? z : Math.min(z, Math.max(0.2, ter.cap[k])); };
  for (let s = 0; s < SECTORS; s++) {
    if (!bins[s].length) continue;
    const p = at(s), g = ter.heightAt(p.x, p.y);
    if (ter.walk[vertexAt(ter, p.x, p.y)]) continue; // 場地入口（樓梯）那一段：欄杆會落在走道上，不立
    if (s % 2 === 0) ctx.structures.push({ x: p.x, y: p.y, w: 0.24, d: 0.24, a: 0, z0: g - 0.05, z1: capAt(p.x, p.y, 1.05), mat: 1 }); // 柱子（MATS.wood）
    const n = (s + 1) % SECTORS;
    if (!bins[n].length) continue;
    const q = at(n), mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
    if (ter.walk[vertexAt(ter, q.x, q.y)] || ter.walk[vertexAt(ter, mx, my)]) continue;
    const len = Math.hypot(q.x - p.x, q.y - p.y) + 0.05, ang = Math.atan2(q.y - p.y, q.x - p.x);
    const top = capAt(mx, my, 0.95);
    ctx.structures.push({ x: mx, y: my, w: len, d: 0.14, a: ang, z0: top - 0.14, z1: top, mat: 1 }); // 上面的橫木
    if (top >= 0.9) ctx.structures.push({ x: mx, y: my, w: len, d: 0.12, a: ang, z0: 0.42, z1: 0.54, mat: 1 }); // 中間的橫木（鏡頭那一側壓矮時不畫）
  }
}

/** 起點房：英雄出生點旁的矮石避風牆（規格「起點設矮石避風牆」）：離出生點最近、站得住（整道牆的左右兩端也站得住）的點，北邊優先。起點房是一座四周都是裂縫的島，牆站在地板外那一圈平地上。 */
function startWindbreak(ctx) {
  const { room, terrain: ter } = ctx;
  if (room.type !== "rest" || !room.heroSpawn || room.specRoom?.endsWith("a")) return [];
  let best = null;
  for (let k = 0; k < ter.dist.length; k++) {
    if (ter.dist[k] < 1.0 || ter.dist[k] > 2.6) continue;
    const x = ter.x0 + (k % ter.cols) * ter.cell, y = ter.y0 + Math.floor(k / ter.cols) * ter.cell;
    if (!standable(ter, x, y) || !standable(ter, x, y + 0.4) || ![-2, 2].every((dx) => !onFloor(ter, x + dx, y) && ter.heightAt(x + dx, y) > -0.8)) continue; // 兩端不在地板上、不懸在裂縫上
    const d = Math.hypot(x - room.heroSpawn.x, (y - room.heroSpawn.y) * (y > room.heroSpawn.y ? 2 : 1)); // 北邊優先（畫面上方看得清楚）
    if (!best || d < best.d) best = { x, y, d };
  }
  return best ? [{ k: "windbreak", n: "Windbreak", x: best.x, y: best.y, w: 4.5, d: 1, a: 0, h: 1.2, b: 0 }] : [];
}
const WINDBREAK = { kind: "wall", key: "snow|windbreak", paint: (w, h, v) => paintWindbreak(w, h, v), variants: 1, maxPiece: 6, minW: 4.5, maxW: 4.5, minH: 1.2, maxH: 1.2, top: 0.4 };

/** 商人房：商人（祭壇的位置）旁邊兩個暖布包（規格「商人使用暖布包」）：離商人最近、站得住的點（北邊優先），一左一右。 */
function merchantCloth(ctx) {
  const { room, terrain: ter } = ctx;
  if (room.type !== "merchant" || !room.altar) return [];
  let best = null;
  for (let k = 0; k < ter.dist.length; k++) {
    if (ter.dist[k] < 0.9 || ter.dist[k] > 2.4) continue;
    const x = ter.x0 + (k % ter.cols) * ter.cell, y = ter.y0 + Math.floor(k / ter.cols) * ter.cell;
    if (![[0, 0], [-1.4, 0], [1.4, 0]].every(([dx, dy]) => standable(ter, x + dx, y + dy))) continue;
    const d = Math.hypot(x - room.altar.x, (y - room.altar.y) * (y > room.altar.y ? 2 : 1));
    if (!best || d < best.d) best = { x, y, d };
  }
  return best ? [-0.8, 0.8].map((dx, i) => ({ k: "cloth", n: "ClothBundle", x: best.x + dx, y: best.y - i * 0.2, w: 1.6, d: 0.9, a: 0, h: 1, b: 0 })) : [];
}
const CLOTH = { kind: "cloth", key: "snow|cloth", paint: (w, h, v) => paintClothBundle(w, h, v), variants: 2, minW: 1.6, maxW: 1.6, minH: 1, maxH: 1, top: 0.5, center: true };

/**
 * 擺放資料裡名字分錯、或構件（structures.js）會認錯的幾種，交給構件之前換成對的種類（KIND_RULES 不動：別區並行時不會撞）：
 *   BridgeMiddle（Bridge「gem」iddle 被分到 crystal）＝真的橋（首領前廳整條走道是一座跨在裂縫上的橋）；
 *   pf_plankpile（木板堆，分到 bridge）＝立牌、不是橋面；BridgePontoon（0.1 寬、分到 bridge）＝木樁；col／collider（看不見的碰撞方塊）不畫。
 */
function structureKind(o, ter) {
  if (/^BridgeMiddle/.test(o.n)) return { ...o, k: onFloor(ter, o.x, o.y) ? "bridge" : "skip" }; // 首領房南邊那一座（房間外、通往前廳）不畫：會浮在入口走道上
  if (/plankpile/i.test(o.n)) return { ...o, k: "pile" };
  if (/^BridgePontoon/.test(o.n)) return { ...o, k: "other" };
  if (/^col(lider)?\d*$/i.test(o.n)) return { ...o, k: "skip" };
  return o;
}

/** 構件（橋、木樁、階梯、首領房的欄杆）的顏色：冷掉的灰褐木頭＋藍灰石（FROST_WOOD、FROST_STONE）。 */
const STRUCTURE_COLORS = {
  wood: [[34, 28, 30], [56, 45, 44], [84, 70, 64], [116, 100, 90]],
  stone: [[34, 40, 58], [58, 70, 94], [90, 106, 130], [136, 154, 176]],
};

/** 壓進地形的大石（issue #60）：碎岩、雪崖、礫石堆，佔地長邊 ≥ 2.2、高 ≥ 0.6；高度 0.9–5（小的照舊是立牌）。冰晶、浮冰、圖騰不壓（照舊是立牌）。 */
const stampOf = stampRule({ kinds: ["rock", "ice", "cliff", "wall"], skip: (o) => /floe/i.test(o.n) || (o.k === "wall" && /log/i.test(o.n)), long: 2.2, high: 0.6, maxB: 1, clamp: [0.9, 5] });

/**
 * 高起來的邊緣（issue #60）＋逐邊表面分類（issue #63，地形補充包 V2）：要換樣子只改這一段。
 *   往上的牆＝藍灰的山壁（崖面是一層層斜的岩層、上緣積雪）、往下的崖＝鏡頭那一側往下到一層架子（塞頂端接近地板的雪松與積雪岩塊）、其他方向＝低一層的雪地（雪松從那裡長上來）；
 *   沒支撐的邊＝規格的「深裂縫」（往下到冷霧裡、不種東西）；沒判定照決定 24–26（北、東、西高起來，南邊架子）。
 */
const SNOW_RELIEF = {
  lip: 2.6, climb: 2.6, step: 0.8, drop: 2.2, shelf: 5, pool: 0.3, flat: "pool", flatReach: 7,
  // flat＝同高不可走（補充包：外面量到跟地板一樣高的地面＝冰原 0095–0097 那一片結冰的湖）畫成淺 0.3 的冰面、鋪到離邊 7 單位，再往外照最近的牆；
  // 不畫成跟地板同高的雪（補充包「覆雪不能把不可走格偽裝成連續雪路」）
  colors: {
    rockface: [[30, 36, 54], [50, 61, 86], [76, 92, 118], [112, 130, 154]], // 大石的側面：藍灰石
    rock: [[150, 170, 190], [182, 198, 212], [210, 222, 230]], // 大石的頂面：積雪
    moss: [104, 122, 146], // 縫裡的雪
  },
  shelfMasses: { step: 2.8, size: [2.2, 3.8], top: [-0.25, -0.8], density: 0.3 }, // 架子上一些頂端接近地板的積雪岩塊（雪松種在空隙）
};
/**
 * 深裂縫（「沒支撐的邊」）裡不種東西（規格「深裂縫與冰牆用較深輪廓」；起點、商人 0104／0105 因此是霧裡的島）。
 * 改成 false：鏡頭那一側的裂縫照架子種矮雪松（同「往下的崖」的樣子，決定 25），擺放資料站在裂縫裡的也留著。
 */
const EMPTY_CREVASSE = true;

function snowRelief(room) {
  const objects = PLACEMENTS[room.specRoom?.slice(5)] ?? [];
  const placed = placedStamps(objects, stampOf);
  return { ...SNOW_RELIEF, surfaces: surfacesOf(SURFACES, room), basePlane: "down", stamps: (m) => [...placed, ...shelfMasses(m, { ...SNOW_RELIEF.shelfMasses, seed: Math.round(room.w * 37 + room.h) })] };
}

/** 地形貼圖（scene_theme.js 的 terrainPixel）：土坡＝低對比的雪面夾藍灰石脊；斷崖＝深裂縫的冰壁；外圍深處更暗。T＝ground.js 的 snowmountain 主題。 */
function terrainPixel(T, kind, x, y) {
  if (kind.startsWith("m-")) return measuredPixel(kind, x, y); // 第六輪：量測地形的圖樣（舊房間的 relief 不用這幾種）
  const n =(hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "moss") { // 雪面：低對比的顆粒；偶爾一段短短的藍灰石脊（斜的一條，2 像素高）
    const ridge = hash2(x >> 4, y >> 3, 19) > 0.78 && Math.abs(((x + (y >> 1)) & 15) - 8) < 4 && (y & 3) < 2;
    if (ridge) return fine > 0.5 ? [58, 70, 96] : [46, 56, 80];
    const k = 0.84 + n * 0.1 + fine * 0.06;
    return [96 * k, 114 * k, 138 * k];
  }
  if (kind === "pool") return icePixel(x, y, n, fine); // 冰湖（同高不可走；relief.flat）
  if (kind === "face") return facePixel(x, y); // 山壁：一層層斜的藍灰岩層，每一層的上緣積雪（issue #60 起；不是方石塊）
  if (kind === "cliff") { // 低處的雪地（低一層的地面、架子、裂縫底）：比土坡暗的藍灰雪，偶爾露出一塊岩石
    if (hash2(x >> 3, y >> 3, 31) > 0.86 && fine > 0.25) return fine > 0.7 ? [44, 54, 76] : [36, 44, 64];
    const k = 0.82 + n * 0.12 + fine * 0.06;
    return [62 * k, 76 * k, 98 * k];
  }
  const k = 0.6 + fine * 0.15;
  return [12 * k, 15 * k, 26 * k];
}

/** 冰湖的冰（64×64 重複）：大塊的深淺（冰下的暗影）、三道長長的折線裂紋（白的一條＋右下一排暗）、偶爾一小片薄雪。 */
const ICE_CRACKS = [[[0, 9], [14, 15], [27, 11], [41, 22], [64, 18]], [[6, 64], [12, 47], [24, 40], [30, 26], [27, 11]], [[41, 22], [49, 38], [62, 44], [70, 52]]];
function icePixel(x, y, n, fine) {
  for (const line of ICE_CRACKS) for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1], dx = bx - ax, dy = by - ay;
    for (const [ox, oy] of [[0, 0], [-64, 0], [0, -64], [64, 0], [0, 64]]) {
      const t = Math.max(0, Math.min(1, ((x - ox - ax) * dx + (y - oy - ay) * dy) / (dx * dx + dy * dy)));
      const d = Math.hypot(x - ox - ax - dx * t, y - oy - ay - dy * t);
      if (d < 0.6) return [168, 192, 210];
      if (d < 1.4 && (x - ox - ax - dx * t) + (y - oy - ay - dy * t) > 0) return [48, 70, 92];
    }
  }
  const snow = hash2((x + 8) >> 4, (y + 4) >> 4, 77) > 0.8 && hash2(x >> 1, y >> 1, 79) > 0.35 && (x & 15) > 3 && (y & 15) > 5;
  if (snow) return fine > 0.6 ? [150, 170, 188] : [132, 152, 172];
  const k = 0.88 + n * 0.1 + (fine > 0.92 ? 0.06 : 0);
  return [72 * k, 102 * k, 126 * k];
}

/** 山壁的岩層（64×64 重複；x＝沿著崖、y＝往下）：每層 16 像素、層線每 16 像素斜一段（鋸齒），上緣 2 像素積雪＋1 像素雪下的影子，岩面三階藍灰＋直的裂縫。 */
const FACE_ROCK = [[30, 36, 54], [48, 58, 82], [68, 82, 108], [96, 112, 138]];
const FACE_SNOW = [[150, 168, 188], [196, 210, 222]];
function facePixel(x, y) {
  const seg = x >> 4, u = (x & 15) / 16, e0 = Math.floor(hash2(seg & 3, 0, 61) * 7), e1 = Math.floor(hash2((seg + 1) & 3, 0, 61) * 7);
  const yy = (y + Math.round(e0 + (e1 - e0) * u) + 64) % 64, band = yy >> 4, ry = yy & 15;
  if (ry === 0) return FACE_SNOW[1];
  if (ry === 1) return hash2(x >> 1, band, 63) > 0.3 ? FACE_SNOW[0] : FACE_ROCK[3];
  if (ry === 2) return FACE_ROCK[0];
  const crack = ((x + band * 5) % 11 === 0) && hash2((x + band * 5) / 11 | 0, band, 65) > 0.45 && ry < 13;
  if (crack) return FACE_ROCK[0];
  const tone = hash2((x + band * 3) >> 3, band, 67) > 0.55 ? 2 : 1;
  if (ry > 13) return FACE_ROCK[tone - 1];
  return hash2(x >> 1, yy >> 1, 69) > 0.88 ? FACE_ROCK[tone + 1] : FACE_ROCK[tone];
}

// ───────────── 第六輪：量測地形的圖樣（three_measured.js 照 SNOW_SCENE.measured 的 kind 名字要；舊房間的 relief 不用這幾種） ─────────────

/** 量測地形的雪色（暗 → 亮）：比可走的壓實雪暗一點、偏藍（不可走的雪不能看起來像路）。 */
const M_SNOW = [[70, 84, 108], [86, 102, 126], [100, 118, 142], [116, 134, 156], [136, 154, 174], [160, 176, 194]];
/** 露出來的岩石（藍灰，暗 → 亮）。 */
const M_ROCK = [[28, 34, 52], [40, 49, 70], [54, 66, 90], [72, 86, 110]];
const pick = (pal, i) => pal[Math.max(0, Math.min(pal.length - 1, i))];
const wrap = (v, p = 64) => ((v % p) + p) % p;

/**
 * 一塊一塊的不規則格子（照 period 像素一圈接起來，每格約 size 像素、中心抖動）：回傳 { tone（這一塊的亮暗 0–1）, edge（離交界多近：0＝交界上）, ux, uy（離中心的方向：算受光的那一邊） }。
 * 量測地形的岩塊、雪堆、小石頭都用它（不同大小與種子）。
 */
function cellAt(x, y, size, salt, period = 64) {
  const n = period / size, gx = Math.floor(x / size), gy = Math.floor(y / size);
  let d1 = 1e9, d2 = 1e9, best = null;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = gx + i, cy = gy + j, wx = wrap(cx, n), wy = wrap(cy, n);
    const px = (cx + 0.2 + hash2(wx, wy, salt) * 0.6) * size, py = (cy + 0.2 + hash2(wy, wx, salt + 1) * 0.6) * size;
    const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
    if (d < d1) { d2 = d1; d1 = d; best = { wx, wy, px, py }; } else if (d < d2) d2 = d;
  }
  return { tone: hash2(best.wx, best.wy, salt + 2), edge: d2 - d1, ux: (x + 0.5 - best.px) / size, uy: (y + 0.5 - best.py) / size };
}

/**
 * 量測地形的四種圖樣（x、y＝圖樣裡的像素 0–63，一圈接得起來）：
 *   m-rock＝岩坡與壓進來的岩塊頂面：大半是積雪（雪堆之間淡淡的折痕、受光的左上亮），三成多露出藍灰的岩塊、岩塊左上緣積一道雪（不是一片藍白雜點）；
 *   m-ground＝平緩的雪地：一大片一大片的深淺＋被風吹出來的長波紋，偶爾一顆冒出雪面的小石頭；
 *   m-low＝低一層的雪地：同 m-ground 暗一階、石頭多一點；
 *   m-deep＝往下很深的雪谷（地形的底面）：霧裡看得到的暗雪面、淡的雪痕與零星的小黑點（遠處的石頭），比霧亮一點，不是一片黑。
 */
function measuredPixel(kind, x, y) {
  const fine = hash2(x >> 1, y >> 1, 501), T64 = (Math.PI * 2) / 64;
  const ripple = Math.sin((x * 3 + y * 2) * T64 + Math.sin(y * T64 * 2 + 1) * 2.2 + Math.sin(x * T64) * 1.2); // 風吹的波紋（斜的長條，一圈接得起來）
  const wx = x + 2.5 * Math.sin(y * T64 * 2 + 1) + 1.5 * Math.sin(y * T64 * 5), wy = y + 2.5 * Math.sin(x * T64 * 3 + 2) + 1.5 * Math.sin(x * T64 * 7); // 交界彎彎曲曲（天然的，不是鋪石）
  if (kind === "m-deep") {
    const patch = hash2(x >> 4, y >> 4, 503) * 0.6 + hash2((x + 8) >> 3, (y + 8) >> 3, 505) * 0.4;
    if (ripple > 0.94) return [96, 112, 136]; // 雪痕
    const c = cellAt(wrap(wx), wrap(wy), 8, 507);
    if (c.tone > 0.88 && c.edge > 1) return c.uy < -0.1 ? [58, 70, 92] : [38, 48, 66]; // 遠處的石頭
    const t = patch * 0.7 + fine * 0.3;
    return t > 0.62 ? [78, 92, 116] : t > 0.38 ? [68, 82, 106] : [60, 73, 96];
  }
  if (kind === "m-rock") {
    const p = cellAt(wrap(wx), wrap(wy), 8, 513);
    if (p.tone > 0.93 && p.edge > 1.2) return p.uy < -0.12 ? M_SNOW[4] : p.ux > 0.1 ? M_ROCK[1] : M_ROCK[2]; // 冒出雪面的岩角（頂上一點雪、右下暗；不用最暗的那一階：遠看不是一顆顆黑點）
    const c = cellAt(wrap(wx), wrap(wy), 32, 511), lit = c.ux + c.uy; // 大的雪堆（一格 2 單位）：受光的左上亮一階，交界淡淡的折痕
    if (fine > 0.996) return [200, 214, 226]; // 雪面的閃光
    if (c.edge < 1) return M_SNOW[2];
    return pick(M_SNOW, 3 + (lit < -0.2 && c.tone > 0.35 ? 1 : 0) + (ripple > 0.93 ? 1 : 0) - (c.tone < 0.25 ? 1 : 0));
  }
  if (kind === "m-face") return measuredFace(x, y);
  // m-ground／m-low：雪地
  const low = kind === "m-low", patch = hash2(x >> 4, y >> 4, 521) * 0.6 + hash2((x + 8) >> 3, (y + 8) >> 3, 523) * 0.4;
  const p = cellAt(wrap(wx), wrap(wy), 10, 525);
  if (p.tone > (low ? 0.86 : 0.93) && p.edge > 1.3) return p.uy < -0.15 ? M_SNOW[low ? 3 : 4] : M_ROCK[low ? 1 : 2]; // 冒出雪面的小石頭（頂上一點雪）
  return pick(M_SNOW, (low ? 1 : 2) + (patch > 0.62 ? 1 : patch < 0.3 ? -1 : 0) + (ripple > 0.9 ? 1 : ripple < -0.94 ? -1 : 0));
}

/**
 * 量測地形的山壁（m-face；x＝沿著崖、y＝往下）：同 facePixel 一層層的藍灰岩層、上緣積雪，但不是磚——層線彎彎的、每層的岩面是不規則的大塊（交界只有一半看得到裂縫）、
 * 雪一團一團地積在層的上緣（有的地方沒有）。舊房間的 face 不變。
 */
const FACE_BANDS = [0, 13, 24, 41, 52, 64]; // 岩層的上緣（64 像素一圈；厚薄不一）
function measuredFace(x, y) {
  const T64 = (Math.PI * 2) / 64, off = 2 * Math.sin(x * T64 + 0.7) + 1.5 * Math.sin(x * T64 * 2 + 2.1);
  const yy = wrap(Math.round(y + off));
  let band = 0;
  while (yy >= FACE_BANDS[band + 1]) band++;
  const ry = yy - FACE_BANDS[band], thick = FACE_BANDS[band + 1] - FACE_BANDS[band], ledge = hash2(x >> 3, band, 601) * 0.7 + hash2(x >> 1, band, 609) * 0.3;
  const snow = ledge > 0.42; // 這一段的上緣有積雪（一團一團，一半左右）
  if (ry === 0) return snow ? FACE_SNOW[1] : FACE_ROCK[3];
  if (ry === 1 && snow && ledge > 0.55) return FACE_SNOW[0];
  if (ry <= 2 && snow) return FACE_ROCK[0]; // 雪下的影子
  const c = cellAt(wrap(x), wrap(yy * 2), 16, 603); // 岩面的大塊（往下壓扁：一層裡一兩塊）
  if (c.edge < 0.9 && hash2(Math.floor(c.ux * 4), band, 605) > 0.5) return FACE_ROCK[0];
  const tone = c.tone > 0.6 ? 2 : 1, fine = hash2(x >> 1, yy >> 1, 607);
  if (ry > thick - 3) return FACE_ROCK[tone - 1]; // 每層下緣暗一點（下一層的上緣凸出來）
  return fine > 0.9 ? FACE_ROCK[tone + 1] : FACE_ROCK[tone];
}

/** 地板的明暗圖（量測地形的 measured.floorTile）：256 像素（16 單位）一圈。 */
const FLOOR_TILE = 256;
let floorTileCache = null;
/**
 * 量測地形的地板乘上的明暗（three_measured.js）：被風吹過的壓實雪——斜的長波紋（軟的亮帶，沒有暗線：使用者不喜歡黑線）、幾大片軟的深淺。
 * 低對比（約 0.95–1.03），角色與預警照樣清楚。
 */
function floorTile() {
  if (floorTileCache) return floorTileCache;
  const S = FLOOR_TILE, mul = new Float32Array(S * S), T = (Math.PI * 2) / S;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const ph = (x * 5 + y * 2) * T + 2.2 * Math.sin(y * T * 3 + 1) + 1.4 * Math.sin(x * T * 2); // 一圈接得起來（都是整數倍）
    const patch = hash2(x >> 5, y >> 5, 531) * 0.5 + hash2((x + 16) >> 4, (y + 16) >> 4, 533) * 0.5;
    const crest = Math.max(0, Math.sin(ph)) ** 6; // 波峰：軟的亮帶
    mul[y * S + x] = 0.975 + (patch - 0.5) * 0.04 + crest * 0.04 + (hash2(x >> 1, y >> 1, 535) > 0.97 ? 0.02 : 0);
  }
  return (floorTileCache = { size: S, mul });
}

/** 量測地形「往下很深的雪谷」從這麼低（單位，跟地板比）開始、離地板至少這麼遠才放東西；每格 DEEP_STEP 單位一個候選點。發光的霜柱一間房最多 DEEP_LIGHTS 個。 */
const DEEP_BELOW = -6, DEEP_DIST = 3, DEEP_STEP = 3.5, DEEP_LIGHTS = 6;
/**
 * 量測地形的深處（地形底面）：照雜湊稀稀放積雪的岩石（9%）與發冷光的霜柱（4%，最多 DEEP_LIGHTS 個）——擺放資料的物件格式（placeObjects 用）。
 * 不放樹（視覺包量到的範圍裡植物照視覺包，scenery.js 會拿掉主題補的植物）。只是裝飾：不碰模擬、不改地形；頂端蓋進地板的由 scenery.js 的決定 41 拿掉。
 */
function deepGrowth(ter, seed) {
  const out = [], { cell, x0, y0, cols, rows } = ter;
  let lights = 0;
  for (let gy = y0 + 1, j = 0; gy < y0 + (rows - 1) * cell - 1; gy += DEEP_STEP, j++) for (let gx = x0 + 1, i = 0; gx < x0 + (cols - 1) * cell - 1; gx += DEEP_STEP, i++) {
    const x = gx + (hash2(i, j, seed + 81) - 0.5) * DEEP_STEP * 0.8, y = gy + (hash2(i, j, seed + 82) - 0.5) * DEEP_STEP * 0.8, k = vertexAt(ter, x, y);
    if (k < 0 || ter.walk[k] || ter.heights[k] > DEEP_BELOW || ter.dist[k] < DEEP_DIST) continue;
    const r = hash2(i, j, seed + 83);
    if (r < 0.09) out.push({ k: "deeprock", n: "DeepRock", x, y, w: 1.4 + hash2(j, i, seed + 84) * 1.2, d: 1, a: 0, h: 0.9 + hash2(i, j, seed + 85) * 0.9, b: 0 });
    else if (r < 0.13 && lights < DEEP_LIGHTS) { lights++; out.push({ k: "spire", n: "FrostSpire", x, y, w: 1 + hash2(j, i, seed + 86) * 0.6, d: 1, a: 0, h: 2.2 + hash2(i, j, seed + 87) * 1.4, b: 0 }); }
  }
  return out;
}
const DEEP_LOOK = (o) => (o.k === "spire"
  ? { kind: "crystal", key: "snow|spire", paint: (w, h, v) => paintFrostSpire(w, h, v), variants: 2, minW: 1, maxW: 1.6, minH: 2.2, maxH: 3.6, top: 0.15, center: true, light: ICE_LIGHT }
  : { kind: "rock", key: "snow|rock", paint: (w, h, v) => paintSnowRock(w, h, v), minW: 1.4, maxW: 2.6, minH: 0.9, maxH: 1.8, top: 0.55, center: true }); // 寬度上限同其他岩石立牌（< 3；大的壓進地形）

/** 光與霧：dof＝架子上的雪松與岩塊頂端接近地板，不糊（issue #60）。舊房間（手做的 snow_*）照這一組。 */
const LIGHT = { fog: { color: [0.16, 0.2, 0.28], max: 0.45, belowMax: 0.8 }, dof: { pitNear: 3, pitFar: 10 } };
/**
 * 量測地形的房間（原版房間）：往下很深的雪谷（地形底面在 −14 以下，0088 西邊、0087 四周）原本被 0.8 的深藍霧整片吃掉＝一大片黑。
 * 霧偏淡的冷灰藍（山谷裡的霧）、往下最多 0.55：谷底的雪面、石頭與霜柱看得出來，越深越朦朧。
 */
const MEASURED_LIGHT = { fog: { color: [0.24, 0.29, 0.38], max: 0.45, belowMax: 0.55 }, dof: { pitNear: 3, pitFar: 10 } };

/** 小雪堆與冰屑（地面小物）：地板外那一圈平地上，自己的種子（不插進 planGround 那一串）。 */
function snowLumps({ seed, terrain: ter, atlas, px: PX }) {
  const { next: rng } = createVisualRng((seed ^ 0x5a0f1) >>> 0), out = [];
  const cells = [0, 1, 2].map((v) => atlas.cell(`snow|lump|${v}`, () => paintLump(v)));
  const { cell, x0, y0, cols, rows } = ter;
  for (let r = 0; r < rows; r += 2) for (let c = 0; c < cols; c += 2) {
    const k = r * cols + c;
    if (ter.walk[k] || ter.heights[k] !== 0 || ter.dist[k] < 0.6) continue;
    if (rng() > 0.2) continue;
    const x = x0 + c * cell + (rng() - 0.5) * cell, y = y0 + r * cell + (rng() - 0.5) * cell, f = cells[Math.floor(rng() * cells.length)];
    out.push({ id: `lump:${out.length}`, kind: "lump", frame: f.key, foot: { x, y }, footH: ter.heightAt(x, y), size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h }, lean: PITCH, sortY: y });
  }
  return out;
}
/** 小雪堆（變體 0、1）或一小塊冰屑（變體 2）。 */
function paintLump(v) {
  const w = 6 + v * 2, h = 3 + v, b = new PixelBuffer(w + 2, h + 2);
  const P = v === 2 ? [FROST_ICE[2], FROST_ICE[3], FROST_ICE[4]] : [FROST_SNOW[1], FROST_SNOW[3], FROST_SNOW[4]];
  b.ellipse(1 + w / 2, 1 + h / 2, w / 2, h / 2, P[1], (dx, dy) => (dx + dy < -0.4 ? P[2] : dx + dy < 0.3 ? P[1] : P[0]));
  b.outline(FROST_OUTLINE);
  return { buf: b, ax: Math.round(1 + w / 2), ay: h + 1 };
}

export const SNOW_SCENE = {
  // 給人看的說明（演示頁 /demos/hd2d_zones/ 與截圖集讀；#62）
  // 量測擺件（第六輪 measured_props.js）的色盤：葉暗 → 亮、亮邊、樹皮、外框、花、岩、菇傘；painter＝視覺包的樹、灌木、岩石畫成這一區的積雪雪松、覆雪矮杜松、積雪岩石（預設的針葉樹沒有雪、整棵深色）；
  // landmarkTreeMax＝視覺包地標裡外框超過 24 單位的「樹」不放（合併過的網格，不是一棵樹）
  plants: Object.freeze({ style: "conifer", leaf: ["#0b141c", "#122029", "#1a2c37", "#233a45", "#2f4b54", "#40605f"], rim: ["#b9cbd8", "#e6eeef"], bark: ["#1c1718", "#2d2425", "#433534", "#5a4843", "#745f56"], outline: "#070a12", flower: ["#9ab0c4", "#d3e0e6", "#a2c6d4"], rock: ["#262f47", "#36425e", "#4c5d7a", "#8ea3b8"], cap: ["#5e3434", "#8a5048", "#d3e0e6"], painter: paintMeasuredPlant, landmarkTreeMax: 24 }),
  // 量測地形（three_measured.js）：45° 的雪坡也貼山壁的岩層（覆雪的頂面、深藍灰的立面）；每種頂點用霜燧峰自己的圖樣（m-…，舊房間的 relief 不變）；
  // meshLake＝冰原 0095–0097 的地板是冰面網格、底下是湖底：連著地板、比地板低的那一片畫成比地板低 0.12 的冰湖（貼圖同舊房間的冰湖 pool；低 0.3 的話地板邊那一小段坡的陰影像一條黑線），岸照量到的高度（measured_terrain.js）
  measured: { faceNy: 0.8, kinds: { ground: "m-ground", rock: "m-rock", low: "m-low", deep: "m-deep", face: "m-face", lake: "pool" }, deepBelow: 7, floorTile, meshLake: 0.12 },
  about: {
    title: "霜燧峰",
    text: "雪山：不能走的邊緣是一層層斜的藍灰岩層、上緣積雪的山壁，往裡一階一階高起來，大的碎岩壓進地形變成積雪的 3D 大石。鏡頭那一側往下一層架子，塞滿頂端接近地板的矮雪松；照地形補充包，「沒支撐的邊」是規格的深裂縫（往下到冷霧裡），「同高不可走」是一片淺淺的冰湖。雪松、矮杜松、冰晶、圖騰柱都是這一區自己的，頂上一團一團的積雪。",
    notes: [
      "補充包說首領房的場地邊是一圈欄杆（獨立障礙）、外面往下：場地畫成一塊圓台，邊上一圈木欄杆（南半圈壓矮），冰岩冠站在欄杆外那一圈平地上，只有北半圈與東西兩側。",
      "冰原（0095–0097）的「同高不可走」鋪成離地板 7 單位以內的冰湖（比地板低 0.3、藍灰的冰與長裂紋），浮冰立在冰上；再往外照最近的牆高起來。",
      "起點、兩間商人房幾乎四周都是深裂縫：是霧裡的一座島；避風牆、暖布包站在地板外那一圈平地上。裂縫裡不種東西是一個開關（EMPTY_CREVASSE）：關掉就照架子種矮雪松。",
      "首領前廳的走道是一座木橋（規格 BridgeMiddle）；往下走的樓梯欄杆照舊不畫（遊戲裡沒有樓梯）。",
      "往下的崖照補充包往下（basePlane \"down\"，同暮穗林）；換成 \"unresolved\" 就是北、東、西都高起來。",
      "量測地形的房間（第六輪）：雪坡與岩塊頂面是積雪（大的雪堆、風紋、冒出來的岩角）、45° 的雪坡貼一層層的岩層與積雪的層緣、地板加上被風吹的軟波紋；往下很深的雪谷是淡的冷霧裡看得到的雪面、積雪岩石與幾根發冷光的霜柱，不再是一片黑；視覺包的樹與灌木畫成這一區的積雪雪松與矮杜松。冰原 0095–0097 的地板是冰面網格：連著地板的湖底畫成冰湖、岸照量到的高度（岸上的樹林站在岸上）。",
    ],
  },
  plant(ctx) {
    const spec = PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? [];
    const from = ctx.trees.length;
    const placed = placeObjects(ctx, [...spec, ...bossCrowns(ctx)], (o) => (o.k === "crown" ? CROWN : look(o)));
    const marks = placeObjects(ctx, [...startWindbreak(ctx), ...merchantCloth(ctx)], (o) => (o.k === "cloth" ? CLOTH : WINDBREAK), { idPrefix: "mark" });
    dropUnfit(ctx, from, { skip: (b, k) => EMPTY_CREVASSE && ctx.terrain.surf?.[k] === SURF.FOG, rim: 1.6 }); // 站在裂縫裡的拿掉
    structures(ctx.terrain, spec.map((o) => structureKind(o, ctx.terrain)), ctx.structures); // 橋、木樁、階梯（issue #63）
    arenaRailing(ctx);
    const ter = ctx.terrain;
    const deep = ter.measured ? placeObjects(ctx, deepGrowth(ter, ctx.seed), DEEP_LOOK, { idPrefix: "fill" }) : null; // 量測地形：往下很深的雪谷稀稀立著積雪岩石與發冷光的霜柱（看得出深度，不是一片黑）
    const bare = (x, y) => { const k = vertexAt(ter, x, y); return ter.mat?.[k] === 1 || ter.low?.[k] === 1 || (EMPTY_CREVASSE && ter.surf?.[k] === SURF.FOG); }; // 大石上、冰面上、裂縫裡（EMPTY_CREVASSE）不種
    fillScenery(ctx, FILL, { avoid: (x, y, half) => placed.avoid(x, y, half) || marks.avoid(x, y, half) || !!deep?.avoid(x, y, half) || bare(x, y), shelf: true });
  },
  terrainPixel,
  relief: snowRelief,
  structureColors: STRUCTURE_COLORS,
  clutter: { extra: snowLumps },
  light: (room) => (room.specRoom ? MEASURED_LIGHT : LIGHT),
  snapshot: { room: "room.spec_0088", seed: 4142 },
};
