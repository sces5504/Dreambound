// 霜燧峰（Zone_SnowMountain，主題 "snowmountain"）的 HD-2D 場景主題（issue #42；2026-12-09 照新做法重做：docs/hd2d/R4_FROSTFLINT.md）：積雪的山脊。
//   地形（#60 高起來的邊緣＋#63 地形補充包 V2 的逐邊分類）：往上的牆＝一層層斜的藍灰岩層、上緣積雪的山壁；往下的崖＝鏡頭那一側一層架子塞滿矮雪松、其他方向是低一層的雪地；
//         沒支撐的邊＝規格的「深裂縫」（往下到冷霧裡、不種東西）；同高不可走＝淺 0.3 的冰湖（relief.flat）；沒判定照決定 24–26；大的碎岩、雪崖壓進地形變成積雪的 3D 大石。
//   景物：照規格包碰撞物件的擺放資料放（src/content/scene_placements/frostflint.js：冰晶、黑曜石晶簇、圖騰柱、浮冰、石碑、柵欄、木桶、柴堆、木板堆），
//         再補滿一層（積雪的雪松、覆雪的矮杜松、小石頭、小冰晶）；構件：首領前廳的木橋、首領房場地邊一圈欄杆、木樁、階梯；
//         規格的地標：首領房外圍一圈冰岩冠、起點房的矮石避風牆、商人的暖布包。
//   地形貼圖：土坡＝低對比的雪面夾短短的藍灰石脊；低處＝暗的藍灰雪；冰湖＝藍灰的冰、長裂紋。地面小物：覆雪枯草＋地板外的小雪堆與冰屑。光：大的冰晶發冷光；霧＝冷的藍灰。
// 呼叫者：zone_snowmountain.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md。

import { hash2, createVisualRng, PixelBuffer } from "../pixel.js";
import { placeObjects, onFloor } from "../hd2d/placed.js";
import { fillScenery } from "../hd2d/scenery_fill.js";
import { paintColumn, paintFence } from "../sprites/scenery_kit.js";
import {
  paintSnowPine, paintShelfPine, paintJuniper, paintSnowRock, paintCrystal, paintTotem, paintIceFloe, paintBarrel, paintLogs, paintPlankPile,
  paintIceCrown, paintWindbreak, paintClothBundle, paintSnowStele, withSnow,
  FROST_KIT, FROST_ICE, FROST_OBSIDIAN, FROST_SNOW, FROST_WOOD, FROST_OUTLINE,
} from "./zone_snowmountain_scene_sprites.js";
import PLACEMENTS from "../../content/scene_placements/frostflint.js";
import SURFACES from "../../content/scene_surfaces/frostflint.js";
import { PITCH } from "../hd2d/camera.js";
import { structures } from "../hd2d/structures.js";
import { placedStamps, shelfMasses, surfacesOf } from "../hd2d/relief_kit.js";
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

/** 地形頂點的序號、這一點是不是「不在鏡頭那一側、不在地板上、不在低處」（地標站得住的地方：升高的土坡或地板外那一圈平地）。 */
const vtx = (ter, x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);
function standable(ter, x, y) {
  const k = vtx(ter, x, y);
  return k >= 0 && k < ter.dist.length && ter.rise[k] && !ter.walk[k] && ter.heightAt(x, y) >= -0.05 && ter.surf?.[k] !== SURF.FOG;
}

/**
 * 首領房：場地外圍一圈冰岩冠（規格「首領房以冰岩冠環繞」）：從場地中心往外找第一個「站得住、離地板 1–4 單位」的點，每隔一段缺一個。
 * 補充包說冬王的場地是一塊圓台（場地邊一圈欄杆、外面往下），所以冰岩冠多半站在欄杆外那一圈平地上；鏡頭那一側（南半圈）不放。
 */
function bossCrowns(ctx) {
  const { room, terrain: ter } = ctx;
  const arena = room.layout?.arena;
  if (room.type !== "boss" || !arena) return [];
  const [cx, cy] = arena.at, out = [];
  const R = arena.r ?? Math.min(room.w, room.h) * 0.4; // 規格的場地沒有半徑：照房間大小估
  for (let i = 0; i < 24; i++) {
    if (i % 3 === 2) continue;
    const a = (i / 24) * Math.PI * 2;
    for (let r = R * 0.5; r < R * 1.6; r += 0.25) {
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, k = vtx(ter, x, y);
      if (k < 0 || k >= ter.dist.length || ter.dist[k] < 1.1 || !standable(ter, x, y)) continue;
      if (ter.dist[k] > 4) break;
      out.push({ k: "crown", n: "IceCrown", x, y, w: 2.6, d: 1.6, a: 0, h: 2.4 + hash2(i, 5, 79) * 0.8, b: 0 });
      break;
    }
  }
  return out;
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
  const capAt = (x, y, z) => { const k = vtx(ter, x, y); return ter.rise[k] ? z : Math.min(z, Math.max(0.2, ter.cap[k])); };
  for (let s = 0; s < SECTORS; s++) {
    if (!bins[s].length) continue;
    const p = at(s), g = ter.heightAt(p.x, p.y);
    if (ter.walk[vtx(ter, p.x, p.y)]) continue; // 場地入口（樓梯）那一段：欄杆會落在走道上，不立
    if (s % 2 === 0) ctx.structures.push({ x: p.x, y: p.y, w: 0.24, d: 0.24, a: 0, z0: g - 0.05, z1: capAt(p.x, p.y, 1.05), mat: 1 }); // 柱子（MATS.wood）
    const n = (s + 1) % SECTORS;
    if (!bins[n].length) continue;
    const q = at(n), mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
    if (ter.walk[vtx(ter, q.x, q.y)] || ter.walk[vtx(ter, mx, my)]) continue;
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
 * 擺放資料放下去的立牌，拿掉不合新地形的（從 from 開始）：站在裂縫裡的、鏡頭那一側頂端往北推了後仰那一段在平面上落在地板上的（#60 的共用規則：架子上的東西頂端可以接近地板，但不蓋到地板）。
 */
function dropUnfit(ctx, from) {
  const ter = ctx.terrain, keep = ctx.trees.slice(0, from);
  for (const b of ctx.trees.slice(from)) {
    const k = vtx(ter, b.foot.x, b.foot.y);
    if (EMPTY_CREVASSE && ter.surf?.[k] === SURF.FOG) continue;
    if (!ter.rise[k] && !ter.walk[k]) {
      const up = b.size.h * b.anchor.y, rad = (b.lean * Math.PI) / 180, kt = vtx(ter, b.foot.x, b.foot.y - up * Math.sin(rad));
      if (ter.walk[kt] || ter.dist[kt] <= 1.6) continue;
    }
    keep.push(b);
  }
  ctx.trees.length = 0;
  ctx.trees.push(...keep);
}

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
const stampOf = (o) => (!["rock", "ice", "cliff", "wall"].includes(o.k) || /floe/i.test(o.n) || o.k === "wall" && /log/i.test(o.n) || Math.max(o.w, o.d) < 2.2 || o.h < 0.6 || o.b > 1 ? null : { h: Math.min(Math.max(o.h, 0.9), 5) });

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
  const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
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
  about: {
    title: "霜燧峰",
    text: "雪山：不能走的邊緣是一層層斜的藍灰岩層、上緣積雪的山壁，往裡一階一階高起來，大的碎岩壓進地形變成積雪的 3D 大石。鏡頭那一側往下一層架子，塞滿頂端接近地板的矮雪松；照地形補充包，「沒支撐的邊」是規格的深裂縫（往下到冷霧裡），「同高不可走」是一片淺淺的冰湖。雪松、矮杜松、冰晶、圖騰柱都是這一區自己的，頂上一團一團的積雪。",
    notes: [
      "補充包說首領房的場地邊是一圈欄杆（獨立障礙）、外面往下：場地畫成一塊圓台，邊上一圈木欄杆（南半圈壓矮），冰岩冠站在欄杆外那一圈平地上，只有北半圈與東西兩側。",
      "冰原（0095–0097）的「同高不可走」鋪成離地板 7 單位以內的冰湖（比地板低 0.3、藍灰的冰與長裂紋），浮冰立在冰上；再往外照最近的牆高起來。",
      "起點、兩間商人房幾乎四周都是深裂縫：是霧裡的一座島；避風牆、暖布包站在地板外那一圈平地上。裂縫裡不種東西是一個開關（EMPTY_CREVASSE）：關掉就照架子種矮雪松。",
      "首領前廳的走道是一座木橋（規格 BridgeMiddle）；往下走的樓梯欄杆照舊不畫（遊戲裡沒有樓梯）。",
      "往下的崖照補充包往下（basePlane \"down\"，同暮穗林）；換成 \"unresolved\" 就是北、東、西都高起來。",
    ],
  },
  plant(ctx) {
    const spec = PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? [];
    const from = ctx.trees.length;
    const placed = placeObjects(ctx, [...spec, ...bossCrowns(ctx)], (o) => (o.k === "crown" ? CROWN : look(o)));
    const marks = placeObjects(ctx, [...startWindbreak(ctx), ...merchantCloth(ctx)], (o) => (o.k === "cloth" ? CLOTH : WINDBREAK), { idPrefix: "mark" });
    dropUnfit(ctx, from);
    structures(ctx.terrain, spec.map((o) => structureKind(o, ctx.terrain)), ctx.structures); // 橋、木樁、階梯（issue #63）
    arenaRailing(ctx);
    const ter = ctx.terrain;
    const bare = (x, y) => { const k = vtx(ter, x, y); return ter.mat?.[k] === 1 || ter.low?.[k] === 1 || (EMPTY_CREVASSE && ter.surf?.[k] === SURF.FOG); }; // 大石上、冰面上、裂縫裡（EMPTY_CREVASSE）不種
    fillScenery(ctx, FILL, { avoid: (x, y, half) => placed.avoid(x, y, half) || marks.avoid(x, y, half) || bare(x, y), shelf: true });
  },
  terrainPixel,
  relief: snowRelief,
  structureColors: STRUCTURE_COLORS,
  clutter: { extra: snowLumps },
  light: { fog: { color: [0.16, 0.2, 0.28], max: 0.45, belowMax: 0.8 }, dof: { pitNear: 3, pitFar: 10 } }, // dof：架子上的雪松與岩塊頂端接近地板，不糊（issue #60）
  snapshot: { room: "room.spec_0088", seed: 4142 },
};
