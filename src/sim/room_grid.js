// 規格房間的「可走格」：解碼佈局資料（src/content/room_layouts/）、查詢某點能不能走、找最近可走點、
// 房門（區段屏障）的格子、區段多邊形內的格子。純資料＋純函式，模擬（碰撞、刷怪）與顯示層（地面、小地圖）共用。
// 呼叫者：room_build.js（建房）、world.js（碰撞）、projectiles.js、room_path.js、room_sections.js、render/ground_grid.js、ui/room_minimap.js。
// 格式說明見 docs/ROOM_LAYOUTS.md。

/** 解碼可走格字串（交替連續長度、36 進位，從「不可走」開始）。 */
export function decodeMask(mask, size) {
  const g = new Uint8Array(size);
  let i = 0, v = 0;
  for (const s of mask.split(",")) {
    const n = parseInt(s, 36);
    if (v) g.fill(1, i, i + n);
    i += n;
    v ^= 1;
  }
  return g;
}

const cache = new Map(); // 佈局物件 → 解碼後的格子（同一房間重進不用再解）

/**
 * 由佈局資料建出格子物件：{ cell, cols, rows, walk(可走 0/1), closed(房門關上的格 0/1), clear(離牆距離，格), solid(深處的牆：投射物撞到會消散) }。
 * closed 每個 world 各自一份（房門開關是房間狀態）。
 */
export function makeGrid(layout) {
  if (!cache.has(layout)) {
    const size = layout.cols * layout.rows;
    const walk = decodeMask(layout.mask, size);
    cache.set(layout, { cell: layout.cell, cols: layout.cols, rows: layout.rows, walk, clear: clearance(walk, layout.cols, layout.rows) });
  }
  const base = cache.get(layout);
  return { ...base, closed: new Uint8Array(base.walk.length) };
}

/** 每格到最近不可走格的距離（8 方向，單位：格；不可走格＝0）。 */
export function clearance(walk, cols, rows) {
  const d = new Int16Array(cols * rows).fill(-1);
  const q = new Int32Array(cols * rows);
  let tail = 0;
  for (let i = 0; i < walk.length; i++) if (!walk[i]) { d[i] = 0; q[tail++] = i; }
  for (let head = 0; head < tail; head++) {
    const i = q[head], c = i % cols, r = (i / cols) | 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
      const j = rr * cols + cc;
      if (d[j] < 0) { d[j] = d[i] + 1; q[tail++] = j; }
    }
  }
  return d;
}

/** (x, y) 所在格的索引；超出範圍回傳 -1。 */
export function cellIndex(grid, x, y) {
  const c = Math.floor(x / grid.cell), r = Math.floor(y / grid.cell);
  return c >= 0 && r >= 0 && c < grid.cols && r < grid.rows ? r * grid.cols + c : -1;
}

/** 這格能不能走（可走、而且房門沒關在這格上）。 */
export const openCell = (grid, i) => i >= 0 && grid.walk[i] === 1 && grid.closed[i] === 0;

export const isWalkable = (grid, x, y) => openCell(grid, cellIndex(grid, x, y));

/**
 * 這個實體能不能站在這格：一般＝openCell；多人「晚到」的英雄（e.lateEntry，room_sections.js）可以穿過關著的房門走進戰鬥區段，
 * 所以對他只看可走格、不看房門。碰撞（world.js）、客端對自己移動的預測、機器人都用這一個判斷。
 */
export const openFor = (grid, e, i) => (e.lateEntry ? i >= 0 && grid.walk[i] === 1 : openCell(grid, i));

/** 格中心座標。 */
export const cellCenter = (grid, i) => ({ x: ((i % grid.cols) + 0.5) * grid.cell, y: (((i / grid.cols) | 0) + 0.5) * grid.cell });

/**
 * 最近的可走格中心（由近到遠一圈一圈找）。filter(i) 可再加條件（例：在某個區段內）。
 * 找不到回傳 null。
 */
export function nearestOpen(grid, x, y, { maxRing = 80, minClear = 0, filter = null } = {}) {
  const c0 = Math.floor(x / grid.cell), r0 = Math.floor(y / grid.cell);
  for (let d = 0; d <= maxRing; d++) {
    let best = -1, bestD = Infinity;
    for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) !== d) continue;
      const c = c0 + dc, r = r0 + dr;
      if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) continue;
      const i = r * grid.cols + c;
      if (!openCell(grid, i) || grid.clear[i] < minClear || (filter && !filter(i))) continue;
      const p = cellCenter(grid, i), dd = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (dd < bestD) { bestD = dd; best = i; }
    }
    if (best >= 0) return cellCenter(grid, best);
  }
  return null;
}

/** 點在多邊形內（射線法）。poly：[[x, y], ...]。 */
export function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** 多邊形涵蓋的格（格中心在多邊形內），可另外要求可走。 */
export function cellsInPoly(grid, poly, { walkableOnly = true } = {}) {
  if (!poly?.length) return [];
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const c0 = Math.max(0, Math.floor(Math.min(...xs) / grid.cell)), c1 = Math.min(grid.cols - 1, Math.floor(Math.max(...xs) / grid.cell));
  const r0 = Math.max(0, Math.floor(Math.min(...ys) / grid.cell)), r1 = Math.min(grid.rows - 1, Math.floor(Math.max(...ys) / grid.cell));
  const out = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const i = r * grid.cols + c;
    if (walkableOnly && !grid.walk[i]) continue;
    if (pointInPoly((c + 0.5) * grid.cell, (r + 0.5) * grid.cell, poly)) out.push(i);
  }
  return out;
}

/**
 * 房門（規格 Room_Barrier 的導航障礙方盒）佔的格：方盒四角組成的多邊形，往外擴 pad 格（預設 1 格，
 * 讓 0.6 單位厚的門在 0.5 格的格子上也不會斜著漏過去）。只回傳原本可走的格。
 */
export function doorCells(grid, corners, pad = 1) {
  const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
  const e = pad * grid.cell;
  const c0 = Math.max(0, Math.floor((Math.min(...xs) - e) / grid.cell)), c1 = Math.min(grid.cols - 1, Math.floor((Math.max(...xs) + e) / grid.cell));
  const r0 = Math.max(0, Math.floor((Math.min(...ys) - e) / grid.cell)), r1 = Math.min(grid.rows - 1, Math.floor((Math.max(...ys) + e) / grid.cell));
  const out = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const i = r * grid.cols + c;
    if (!grid.walk[i]) continue;
    const x = (c + 0.5) * grid.cell, y = (r + 0.5) * grid.cell;
    if (pointInPoly(x, y, corners) || distToPoly(x, y, corners) <= e + grid.cell * 0.5) out.push(i);
  }
  return out;
}

function distToPoly(x, y, poly) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i];
    const vx = bx - ax, vy = by - ay, len2 = vx * vx + vy * vy || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / len2));
    best = Math.min(best, Math.hypot(ax + vx * t - x, ay + vy * t - y));
  }
  return best;
}

/** 投射物：撞到「深處的牆」才消散（可走格外面 1 格內算地板邊緣，飛得過去，畫面上才不會在空中停住）。 */
export function isSolidForShots(grid, x, y) {
  const i = cellIndex(grid, x, y);
  if (i < 0) return true;
  if (grid.closed[i]) return true;
  if (grid.walk[i]) return false;
  const c = i % grid.cols, r = (i / grid.cols) | 0;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const cc = c + dc, rr = r + dr;
    if (cc >= 0 && rr >= 0 && cc < grid.cols && rr < grid.rows && grid.walk[rr * grid.cols + cc]) return false;
  }
  return true;
}
