// 規格房間的尋路：直線視線檢查、BFS 流場（從目標格往外擴的步數表，每 0.25 秒重算一次）、
// 「下一步往哪走」（沿流場往目標前進、挑視線內最遠的路點，轉角才不會卡牆）。確定性（沒有亂數）。
// reachableSpot：傳送類招式的落點檢查（不能落到關著的門或牆的另一邊）。
// 呼叫者：enemies/common.js walkToward（敵人追擊）、bot/autopilot.js（機器人走到區段、祭壇、出口）、room_sections.js（被關在門外的敵人）、傳送類的敵人招式。

import { cellIndex, cellCenter, openCell, nearestOpen } from "./room_grid.js";

const REFRESH_TICKS = 15; // 流場重算間隔
const LOOKAHEAD = 10; // 沿流場往前看幾格挑路點

/**
 * 兩點之間的直線是否都是可走格（每 1/8 單位取樣）。斜著跨格時兩個相鄰的直角格也要可走：
 * 碰撞是 X、Y 兩軸分開擋（world.js gridStep），不能從牆角斜切過去，視線也不能。
 */
export function lineOfSight(grid, ax, ay, bx, by) {
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.max(1, Math.ceil(d / (grid.cell * 0.25)));
  let pc = Math.floor(ax / grid.cell), pr = Math.floor(ay / grid.cell);
  for (let k = 1; k <= n; k++) {
    const t = k / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    const c = Math.floor(x / grid.cell), r = Math.floor(y / grid.cell);
    if (c === pc && r === pr) continue;
    if (!openCell(grid, cellIndex(grid, x, y))) return false;
    if (c !== pc && r !== pr) {
      const cols = grid.cols;
      if (!openCell(grid, pr * cols + c) || !openCell(grid, r * cols + pc)) return false;
    }
    pc = c; pr = r;
  }
  return true;
}

/** 取得（或重算）以目標格為終點的流場：dist[i]＝第 i 格走到目標的步數（-1＝到不了）。 */
export function flowField(world, grid, targetIndex) {
  const store = (world.room.flows = world.room.flows ?? new Map());
  const cached = store.get(targetIndex);
  if (cached && world.tick - cached.tick < REFRESH_TICKS) return cached.dist;
  const { cols, rows } = grid;
  const dist = cached?.dist ?? new Int32Array(cols * rows);
  dist.fill(-1);
  const q = new Int32Array(cols * rows);
  let tail = 0;
  if (openCell(grid, targetIndex)) { dist[targetIndex] = 0; q[tail++] = targetIndex; }
  for (let head = 0; head < tail; head++) {
    const i = q[head], c = i % cols, r = (i / cols) | 0;
    // 4 方向（斜走由 LOOKAHEAD 的視線捷徑處理，避免切牆角）
    if (c + 1 < cols && dist[i + 1] < 0 && openCell(grid, i + 1)) { dist[i + 1] = dist[i] + 1; q[tail++] = i + 1; }
    if (c > 0 && dist[i - 1] < 0 && openCell(grid, i - 1)) { dist[i - 1] = dist[i] + 1; q[tail++] = i - 1; }
    if (r + 1 < rows && dist[i + cols] < 0 && openCell(grid, i + cols)) { dist[i + cols] = dist[i] + 1; q[tail++] = i + cols; }
    if (r > 0 && dist[i - cols] < 0 && openCell(grid, i - cols)) { dist[i - cols] = dist[i] + 1; q[tail++] = i - cols; }
  }
  store.set(targetIndex, { tick: world.tick, dist });
  if (store.size > 24) { // 只留最近用的幾個（追召喚物、機器人的目標）
    const oldest = [...store.entries()].sort((a, b) => a[1].tick - b[1].tick)[0][0];
    store.delete(oldest);
  }
  return dist;
}

/**
 * 從 (x, y) 要往 (tx, ty) 走，下一個路點在哪（視線直通就回傳目標本身）。
 * 回傳 { x, y } 或 null（到不了）。
 */
export function nextWaypoint(world, x, y, tx, ty) {
  const grid = world.room.grid;
  if (!grid || lineOfSight(grid, x, y, tx, ty)) return { x: tx, y: ty };
  const target = cellIndex(grid, tx, ty);
  if (target < 0) return null;
  const dist = flowField(world, grid, target);
  let i = cellIndex(grid, x, y);
  if (i < 0 || dist[i] < 0) {
    // 自己站在不可走格（被推擠或剛瞬移）：找旁邊有路的格
    i = neighborWithPath(grid, dist, i, x, y);
    if (i < 0) return null;
  }
  let best = cellCenter(grid, i);
  const { cols } = grid;
  for (let k = 0; k < LOOKAHEAD && dist[i] > 0; k++) {
    let next = -1;
    for (const j of [i + 1, i - 1, i + cols, i - cols]) if (j >= 0 && j < dist.length && dist[j] >= 0 && dist[j] < dist[i] && (next < 0 || dist[j] < dist[next])) next = j;
    if (next < 0) break;
    i = next;
    const p = cellCenter(grid, i);
    if (lineOfSight(grid, x, y, p.x, p.y)) best = p; else break;
  }
  if (dist[i] === 0 && lineOfSight(grid, x, y, tx, ty)) return { x: tx, y: ty };
  return best;
}

function neighborWithPath(grid, dist, i, x, y) {
  const c0 = Math.floor(x / grid.cell), r0 = Math.floor(y / grid.cell);
  for (let d = 1; d <= 4; d++) for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) {
    const c = c0 + dc, r = r0 + dr;
    if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) continue;
    const j = r * grid.cols + c;
    if (dist[j] >= 0) return j;
  }
  return -1;
}

/** 從 (x, y) 走到 (tx, ty) 的步數（格）；到不了回傳 -1。機器人用來挑目標。 */
export function pathSteps(world, x, y, tx, ty) {
  const grid = world.room.grid;
  if (!grid) return Math.hypot(tx - x, ty - y) / 0.5;
  const t = cellIndex(grid, tx, ty), i = cellIndex(grid, x, y);
  if (t < 0 || i < 0) return -1;
  return flowField(world, grid, t)[i];
}

/**
 * 要去 (tx, ty)，現在該往哪個點走：走得到就是目標本身；走不到（在另一座島上）就先去一個走得到的傳送祭壇（room.links）。
 * 回傳 { x, y } 或 null。機器人與測試用（敵人只在自己的區段裡追，不用傳送）。
 */
export function routeTarget(world, x, y, tx, ty) {
  if (!world.room.grid || pathSteps(world, x, y, tx, ty) >= 0) return { x: tx, y: ty };
  let best = null, bestSteps = Infinity;
  for (const l of world.room.links ?? []) {
    const here = pathSteps(world, x, y, l.from.x, l.from.y);
    if (here < 0 || pathSteps(world, x, y, l.to.x, l.to.y) >= 0) continue; // 走不到祭壇，或祭壇通往同一座島
    if (here < bestSteps) { bestSteps = here; best = l.from; }
  }
  return best;
}

/**
 * 傳送／瞬移的落點：要跟出發點連通（不能穿到關著的門或牆的另一邊，不然那隻敵人誰都打不到）。
 * (x, y) 從 (fromX, fromY) 走得到就原樣回傳；走不到 → 換成走得到的格子裡離它最近的；沒有格子的房間（舊矩形房）原樣回傳。
 */
export function reachableSpot(world, fromX, fromY, x, y) {
  const grid = world.room.grid;
  if (!grid) return { x, y };
  const from = cellIndex(grid, fromX, fromY);
  if (from < 0 || !openCell(grid, from)) return { x, y };
  const dist = flowField(world, grid, from), i = cellIndex(grid, x, y);
  if (i >= 0 && dist[i] >= 0) return { x, y };
  return nearestOpen(grid, x, y, { filter: (j) => dist[j] >= 0 }) ?? { x: fromX, y: fromY };
}
