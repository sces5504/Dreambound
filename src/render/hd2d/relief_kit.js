// HD-2D「高起來的邊緣」的共用零件（issue #60）：場景主題的 relief(room) 用這些拼出「真的低處在哪裡」與「壓進地形的大石」。純資料，node 裡可以跑。
// 呼叫者：各區的場景主題（src/render/zone_packs/zone_<區>_scene.js 的 relief）；結果交給 terrain.js → terrain_relief.js。做法 docs/hd2d/D1_ZONE_RECIPE.md。
// 規則（第五輪決定 26、27）：
//   - 真的懸崖只照區域特色、只在規格房間真的有落差的地方：規格包的碰撞物件裡有「落差的跡象」（船、橋、底部沉到地板下很深的大岩…，每區自己定）才算；
//     鏡頭那一側的外緣離跡象 edgeR 以內、被包住的地方（橋的兩邊）離跡象 innerR 以內＝低處（墨池、熔溝…）。
//   - 大石、石牆：擺放資料裡夠大的岩石壓進地形（粗塊面的 3D）；鏡頭那一側的架子上再補一片頂端接近地板的岩塊（暮穗林・戰鬥 7 的樣子，換成岩塊）。

import { hash2 } from "../pixel.js";
import { CLS } from "./surface_codec.js";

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
 * 鏡頭那一側的架子上補一片岩塊（stamps，頂端是絕對高度，接近地板但一定在地板以下）：m＝terrain.js 的遮罩；
 * opts＝{ step（候選的間距）, size: [最小, 最大]（邊長）, top: [最高, 最低]（頂端高度，負的）, density（0–1）, from, to（離地板多遠的範圍）, seed, low（low(x, y, edge)：低處不放） }。
 */
export function shelfMasses(m, { step = 2.6, size = [2.4, 4.6], top = [-0.25, -0.85], density = 0.8, from = 2.4, to = 16, seed = 1, low = null } = {}) {
  const { cols, rows, cell, x0, y0, dist, rise, walk } = m, out = [];
  const idx = (x, y) => Math.round((y - y0) / cell) * cols + Math.round((x - x0) / cell);
  for (let gy = y0 + 3, j = 0; gy < y0 + (rows - 1) * cell - 3; gy += step, j++) for (let gx = x0 + 3, i = 0; gx < x0 + (cols - 1) * cell - 3; gx += step, i++) {
    const x = gx + (hash2(i, j, seed + 1) - 0.5) * step * 0.7, y = gy + (hash2(i, j, seed + 2) - 0.5) * step * 0.7, k = idx(x, y);
    if (k < 0 || k >= dist.length || rise[k] || walk[k] || dist[k] < from || dist[k] > to) continue;
    if (hash2(i, j, seed + 3) > density || low?.(x, y, true)) continue;
    if (m.field && (m.field.far[k] - 1 === CLS.unsupported_edge || (m.field.band[k] && m.field.bandD[k] <= 2.4))) continue; // 逐邊分類（issue #63）：墨池、低障礙／同高不可走那一圈不放
    const w = size[0] + hash2(i, j, seed + 4) * (size[1] - size[0]), d = size[0] + hash2(i, j, seed + 5) * (size[1] - size[0]);
    out.push({ x, y, w, d, a: hash2(i, j, seed + 6) * Math.PI, top: top[0] + hash2(i, j, seed + 7) * (top[1] - top[0]) });
  }
  return out;
}
