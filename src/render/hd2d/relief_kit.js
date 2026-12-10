// HD-2D「高起來的邊緣」的共用零件（issue #60、#63）：地形頂點的序號、真的低處、壓進地形的大石（挑哪些、大的切塊）、架子上的岩塊、這間房的逐邊分類。純資料，node 裡可以跑。
// 呼叫者：各區場景主題的 relief 與 plant（zone_packs/zone_<區>_scene.js）、structures.js；結果交給 terrain.js → terrain_relief.js。
// 規則（決定 26、27）與共用零件表：docs/hd2d/D1_ZONE_RECIPE.md。

import { hash2 } from "../pixel.js";
import { CLS } from "./surface_codec.js";

/** 離 (x, y) 最近的地形頂點的序號（ter＝terrain.js 的地形或它的遮罩：有 x0、y0、cell、cols）。沒有檢查範圍：要的話自己比 0 與長度。 */
export const vertexAt = (ter, x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);

/**
 * 這間房的逐邊表面分類（地形補充包 V2，issue #63）：data＝src/content/scene_surfaces/<區>.js；room＝world.room（原版房間的 specRoom "room.0156" → 資料的鍵 "room.spec_0156"）。
 * 沒有（手做房間、還沒轉的區域）＝null：地形照 #60 的規則。
 */
export function surfacesOf(data, room) {
  const spec = room.specRoom;
  return (spec && data.rooms[`room.spec_${spec.slice(5)}`]?.runs) || null;
}

/**
 * 擺放資料裡「落差的跡象」：match(o) 為真的物件（例：船、橋、底部 b ≤ −4 的大岩）→ [{ x, y, r, inner }]（r＝佔地半徑；inner＝能不能讓被包住的地方變低，例：只有橋與船）。
 */
export function dropHints(objects, match) {
  const out = [];
  for (const o of objects) {
    const m = match(o);
    if (!m) continue;
    out.push({ x: o.x, y: o.y, r: Math.max(o.w, o.d) / 2, inner: m === "inner" });
  }
  return out;
}

/** 跡象 → low(x, y, edge)：鏡頭那一側的外緣（edge）離任何跡象 edgeR 以內、其他地方離「inner」的跡象 innerR 以內＝低處。沒有跡象＝null（整間房沒有低處）。 */
export function lowNear(hints, { edgeR = 8, innerR = 2.5 } = {}) {
  if (!hints.length) return null;
  return (x, y, edge) => hints.some((h) => (edge || h.inner) && Math.hypot(x - h.x, y - h.y) <= h.r + (edge ? edgeR : innerR));
}

/**
 * 擺放資料裡要壓進地形的大石：pick(o) 回傳 null（不壓、照立牌畫或不畫）或 { h }（高出所在地形多少，單位）→ stamps [{ x, y, w, d, a, h }]。
 * 佔地照規格（再放大 grow 倍，碰撞器常比外形小一點）。
 */
export function placedStamps(objects, pick, { grow = 1.1 } = {}) {
  const out = [];
  for (const o of objects) {
    const p = pick(o);
    if (!p) continue;
    out.push({ x: o.x, y: o.y, w: o.w * grow, d: o.d * grow, a: o.a ?? 0, h: p.h });
  }
  return out;
}

/**
 * 「哪些規格物件壓進地形」的規則（給 placedStamps 的 pick）：kinds＝哪幾種（或 match(o) 自己判斷，例：照名字）、skip(o)＝例外；
 * 佔地長邊 ≥ long、高 ≥ high、底部 ≤ maxB（選用：浮在半空的不壓）才壓；高度夾在 clamp [最低, 最高]。回傳 (o) → null 或 { h }。
 */
export function stampRule({ kinds = null, match = (o) => kinds.includes(o.k), skip = null, long, high, maxB = null, clamp: [lo, hi] }) {
  return (o) => (match(o) && !skip?.(o) && Math.max(o.w, o.d) >= long && o.h >= high && (maxB == null || o.b <= maxB) ? { h: Math.min(Math.max(o.h, lo), hi) } : null);
}

/**
 * 很大的岩堆（isStamp(o) 為真、長邊 > big）切成約 piece 單位見方的幾塊（沿佔地自己的方向，每塊放大一點點互相疊著、高度照雜湊 0.45–1 倍）——不然一整塊像一顆巨大的蛋；其他照原樣。
 */
export function splitBig(objects, isStamp, { big = 8, piece = 5 } = {}) {
  const out = [];
  for (const o of objects) {
    if (!isStamp(o) || Math.max(o.w, o.d) <= big) { out.push(o); continue; }
    const nx = Math.max(1, Math.round(o.w / piece)), ny = Math.max(1, Math.round(o.d / piece)), ux = Math.cos(o.a), uy = Math.sin(o.a);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const s = ((i + 0.5) / nx - 0.5) * o.w, t = ((j + 0.5) / ny - 0.5) * o.d, x = o.x + ux * s - uy * t, y = o.y + uy * s + ux * t;
      const k = hash2(Math.round(x * 4), Math.round(y * 4), 141);
      out.push({ ...o, x, y, w: (o.w / nx) * (1.1 + k * 0.25), d: (o.d / ny) * (1.1 + hash2(Math.round(x * 4), Math.round(y * 4), 142) * 0.25), h: Math.max(1.2, o.h * (0.45 + k * 0.55)) });
    }
  }
  return out;
}

/**
 * 鏡頭那一側的架子上補一片岩塊（stamps，頂端是絕對高度，接近地板但一定在地板以下）：m＝terrain.js 的遮罩；
 * opts＝{ step（候選的間距）, size: [最小, 最大]（邊長）, top: [最高, 最低]（頂端高度，負的）, density（0–1）, from, to（離地板多遠的範圍）, seed, low（low(x, y, edge)：低處不放） }。
 */
export function shelfMasses(m, { step = 2.6, size = [2.4, 4.6], top = [-0.25, -0.85], density = 0.8, from = 2.4, to = 16, seed = 1, low = null } = {}) {
  const { cols, rows, cell, x0, y0, dist, rise, walk } = m, out = [];
  for (let gy = y0 + 3, j = 0; gy < y0 + (rows - 1) * cell - 3; gy += step, j++) for (let gx = x0 + 3, i = 0; gx < x0 + (cols - 1) * cell - 3; gx += step, i++) {
    const x = gx + (hash2(i, j, seed + 1) - 0.5) * step * 0.7, y = gy + (hash2(i, j, seed + 2) - 0.5) * step * 0.7, k = vertexAt(m, x, y);
    if (k < 0 || k >= dist.length || rise[k] || walk[k] || dist[k] < from || dist[k] > to) continue;
    if (hash2(i, j, seed + 3) > density || low?.(x, y, true)) continue;
    if (m.field && (m.field.far[k] - 1 === CLS.unsupported_edge || (m.field.band[k] && m.field.bandD[k] <= 2.4))) continue; // 逐邊分類（issue #63）：墨池、低障礙／同高不可走那一圈不放
    const w = size[0] + hash2(i, j, seed + 4) * (size[1] - size[0]), d = size[0] + hash2(i, j, seed + 5) * (size[1] - size[0]);
    out.push({ x, y, w, d, a: hash2(i, j, seed + 6) * Math.PI, top: top[0] + hash2(i, j, seed + 7) * (top[1] - top[0]), shelf: true }); // shelf：架子上的岩塊（量測地形不要，measured_terrain.js）
  }
  return out;
}
