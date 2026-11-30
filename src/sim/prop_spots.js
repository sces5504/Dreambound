// 房間道具的擺位（審查 B1／O1）：原版房間從「戰鬥區段裡、離牆夠遠的可走格」挑點，離出口與入口（英雄出生點）≥ 4.5 格、
// 離祭壇 ≥ 3.5 格、彼此 ≥ 2.5 格，免得道具搶走出口或祭壇的 F。沒有佈局的舊矩形房回傳 null（呼叫者用原本的比例擺法）。
// 呼叫者：run/run.js placeRoomProps（修飾器道具）、run/room_stones.js（礦石）、sim/batches/roommods_more.js（伏擊召喚陣、夢魘之石）。

import { layoutOf } from "../content/room_layouts/index.js";
import { makeGrid, pointInPoly } from "./room_grid.js";
import { int } from "./rng.js";

export const EXIT_CLEAR = 4.5; // 離出口／入口（出口 F 範圍 1.8＋互動 2.6）
export const ALTAR_CLEAR = 3.5; // 離祭壇
export const PROP_GAP = 2.5; // 道具之間

const pt = (a) => (a ? { x: a[0], y: a[1] } : null);
const cellCache = new Map();

/**
 * 候選格中心：戰鬥區段多邊形內、離牆 ≥ minClear 格的可走格。finalOnly：只取「末區段」（離出口最近的戰鬥區段，規格 GetFinalSection）。
 * 沒有佈局回傳 null；區段裡沒有夠寬的格就放寬到整間房的可走格。
 */
export function propCells(params, { minClear = 3, finalOnly = false } = {}) {
  const L = params.layout ? layoutOf(params.layout) : null;
  if (!L) return null;
  const key = `${params.layout}:${minClear}:${finalOnly}`;
  if (cellCache.has(key)) return cellCache.get(key);
  const grid = makeGrid(L), exit = pt(L.exits?.find((e) => e.kind === "roomExit")?.at ?? L.exits?.[0]?.at);
  let secs = (L.sections ?? []).filter((s) => s.combat && s.poly?.length >= 3);
  if (finalOnly && exit && secs.length > 1) secs = [secs.slice().sort((a, b) => Math.hypot(a.pivot[0] - exit.x, a.pivot[1] - exit.y) - Math.hypot(b.pivot[0] - exit.x, b.pivot[1] - exit.y))[0]];
  const collect = (polys) => {
    const out = [];
    for (let i = 0; i < grid.walk.length; i++) {
      if (!grid.walk[i] || grid.clear[i] < minClear) continue;
      const x = ((i % grid.cols) + 0.5) * grid.cell, y = (((i / grid.cols) | 0) + 0.5) * grid.cell;
      if (!polys.length || polys.some((p) => pointInPoly(x, y, p))) out.push({ x, y });
    }
    return out;
  };
  let cells = collect(secs.map((s) => s.poly));
  if (!cells.length) cells = collect([]);
  cellCache.set(key, cells);
  return cells;
}

/** 要保持距離的點：出口與入口（英雄出生點）EXIT_CLEAR、傳送祭壇兩端 PROP_GAP、祭壇 ALTAR_CLEAR。 */
export function avoidPoints(params) {
  const L = params.layout ? layoutOf(params.layout) : null;
  const list = [];
  if (L) {
    for (const e of L.exits ?? []) list.push({ ...pt(e.at), d: EXIT_CLEAR });
    if (L.hero) list.push({ ...pt(L.hero), d: EXIT_CLEAR });
    for (const l of L.links ?? []) list.push({ ...pt(l.from), d: PROP_GAP }, { ...pt(l.to), d: PROP_GAP });
  }
  if (params.altar) list.push({ x: params.altar.x, y: params.altar.y, d: ALTAR_CLEAR });
  return list;
}

/**
 * 挑一個道具位置（1/16 格量化）。props：已擺好的道具（彼此 gap 格）；extra：其他要避開的點 [{ x, y, d }]；
 * finalOnly：只在末區段；near：{ x, y, max }＝盡量在這點 max 格內（遙憶的夢魘之石：出口附近、但仍 ≥ EXIT_CLEAR）。
 * 40 次隨機都不合格時，取「最不違規」的候選（不會回傳出口旁的點，除非整間房都太窄）。沒有佈局回傳 null。
 */
export function pickPropSpot(params, rng, { props = [], extra = [], gap = PROP_GAP, finalOnly = false, near = null, minClear = 3 } = {}) {
  let cells = propCells(params, { minClear, finalOnly });
  if (!cells) return null;
  if (!cells.length) cells = propCells(params, { minClear: 1, finalOnly }) ?? [];
  if (!cells.length) return null;
  const avoid = [...avoidPoints(params), ...extra];
  // 違規量：每個太近的點差多少格（0＝全部合格）
  const slack = (p) => {
    let bad = 0;
    for (const q of avoid) bad += Math.max(0, q.d - Math.hypot(p.x - q.x, p.y - q.y));
    for (const q of props) if (q.x !== undefined) bad += Math.max(0, gap - Math.hypot(p.x - q.x, p.y - q.y));
    if (near) bad += Math.max(0, Math.hypot(p.x - near.x, p.y - near.y) - near.max) * 0.25;
    return bad;
  };
  let best = null, bestBad = Infinity;
  for (let tries = 0; tries < 40; tries++) {
    const c = cells[int(rng, cells.length)], bad = slack(c);
    if (bad < bestBad) { best = c; bestBad = bad; }
    if (bad === 0) break;
  }
  return { x: Math.round(best.x * 16) / 16, y: Math.round(best.y * 16) / 16 };
}
