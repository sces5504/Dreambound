// 商人攤位的位置：房間資料只存 4 個攤位（原版房間由 tools/import_spec_rooms.mjs 排在商人前方 3.2 格的弧上；手做房間一排 4 個），
// 商人現在預設賣 6 件（3 記憶＋3 精華，規格 PropEnt_Merchant_Jonas），星座加貨最多 10 件，所以多的攤位在這裡補。
// 排法（假設）：原本 4 個不動；多的排在外圈（離商人再遠 1.7 格、朝英雄出生點那一側，不會跑到商人背後的牆邊），
// 以原本弧的中心方向為準左右對稱展開；原版房間再對齊到最近的可走格（離牆 ≥ 2 格、跟其他攤位至少隔 1.2 格、
// 離英雄出生點／出口／商人／貓／固定設施至少 1.8 格）。
// 呼叫者：src/run/session.js（syncLoot 把貨架排到攤位上）、tests/shop.test.mjs。

import { layoutOf } from "../content/room_layouts/index.js";
import { makeGrid, nearestOpen } from "../sim/room_grid.js";

const OUTER_GAP = 1.7, STAND_GAP = 1.6, MIN_APART = 1.2, AVOID_GAP = 1.8;
const cache = new Map(); // params 物件 → { count → 位置陣列 }

/** 這間房前 count 個攤位的位置 [{x, y}]。params＝房間定義的 params（shopStands、altar、layout、fixedProps）。 */
export function shopStandPositions(params, count) {
  const base = (params?.shopStands ?? []).map((s) => ({ x: s.x, y: s.y }));
  if (count <= base.length) return base.slice(0, count);
  const memo = cache.get(params) ?? new Map();
  cache.set(params, memo);
  if (!memo.has(count)) memo.set(count, base.concat(extraStands(params, base, count - base.length)));
  return memo.get(count);
}

function extraStands(params, base, n) {
  if (!base.length) return Array.from({ length: n }, (_, i) => ({ x: 15 + (i - (n - 1) / 2) * STAND_GAP, y: 12 }));
  const um = params.fixedProps?.find((f) => f.kind === "unmannedMerchant"); // 無人商店（樞光庭起點房）的攤位圍著它
  const center = um ? { x: um.x, y: um.y } : params.altar ?? null;
  const mean = { x: base.reduce((s, p) => s + p.x, 0) / base.length, y: base.reduce((s, p) => s + p.y, 0) / base.length };
  const layout = params.layout ? layoutOf(params.layout) : null;
  const grid = layout ? makeGrid(layout) : null;
  const taken = base.slice();
  // 不要擋路：英雄出生點、出口、商人、商人旁的貓（run.js enterNode：商人 +2.4, +0.8）、房間固定設施都至少隔 AVOID_GAP
  const avoid = [
    ...(layout?.hero ? [{ x: layout.hero[0], y: layout.hero[1] }] : []),
    ...(layout?.exits ?? []).map((e) => ({ x: e.at[0], y: e.at[1] })),
    ...(params.altar ? [params.altar, { x: params.altar.x + 2.4, y: params.altar.y + 0.8 }] : []),
    ...(params.fixedProps ?? []).map((f) => ({ x: f.x, y: f.y })),
  ];
  const out = [];
  // 外圈的弧：中心＝商人，半徑＝原本攤位平均距離＋1.7；手做房間（沒有弧）改成原本那排的正下方一排
  const arc = center && Math.hypot(mean.x - center.x, mean.y - center.y) > 0.5;
  const radius = arc ? base.reduce((s, p) => s + Math.hypot(p.x - center.x, p.y - center.y), 0) / base.length + OUTER_GAP : 0;
  const facing = arc ? Math.atan2(mean.y - center.y, mean.x - center.x) : 0;
  const step = arc ? STAND_GAP / radius : 0;
  for (let i = 0; i < n; i++) {
    const k = i - (n - 1) / 2;
    let p = arc
      ? { x: center.x + Math.cos(facing + k * step) * radius, y: center.y + Math.sin(facing + k * step) * radius }
      : { x: mean.x + k * STAND_GAP * 1.5, y: Math.max(...base.map((b) => b.y)) + OUTER_GAP };
    if (grid) {
      const far = (cx, cy) => taken.every((t) => Math.hypot(t.x - cx, t.y - cy) >= MIN_APART) && avoid.every((a) => Math.hypot(a.x - cx, a.y - cy) >= AVOID_GAP);
      const cellFar = (idx) => far(((idx % grid.cols) + 0.5) * grid.cell, (((idx / grid.cols) | 0) + 0.5) * grid.cell);
      p = nearestOpen(grid, p.x, p.y, { minClear: 2, filter: cellFar }) ?? nearestOpen(grid, p.x, p.y, { filter: cellFar }) ?? p;
    }
    p = { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 };
    taken.push(p);
    out.push(p);
  }
  return out;
}
