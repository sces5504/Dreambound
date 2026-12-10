// HD-2D 的地形：從房間的可走範圍長出一張高度圖（純資料，node 裡可以跑）。進房時建一次（scenery.js），戰鬥中不重建。
// 呼叫者：scenery.js（buildScenery）；three_scenery.js 照它建網格；tests/hd2d_terrain.test.mjs 驗規則。
// 規則（issue #32、docs/HD2D.md 決定 4／15／18、施工筆記 docs/hd2d/S4_DUSKHUSK_TERRAIN.md）：
//   - 可走格（模擬的 grid.walk，不看會開關的房門）＋外面一圈（畫出來的地板比可走格大一格、投射物飛進牆一格才消散）是平的，高度 0；
//   - 其他地方：只有「靠鏡頭那一側的外緣」（北邊 REACH 內有可走格、南邊再也沒有可走格）往下掉成斷崖，其餘升高成土坡——
//     被可走範圍包在中間的區塊、隔開兩條路的牆也升高（issue #52）；
//   - 升高的地形再壓在「從可走點往鏡頭的視線」下面（透視鏡頭畫面角落的視線是斜的，側邊的土坡也不能擋）。

import { fbm } from "../pixel.js";
import { reliefHeights } from "./terrain_relief.js";
import { surfaceField } from "./surface_field.js";

/** 地形比房間每一邊多出幾個單位（鏡頭在房間角落、縮放 0.8、4:3～21:9 的畫面也看不到地形外；測試「沒有破洞」量到 15 就夠，留餘裕）。 */
export const PAD = 20;
/** 新畫面的地形網格在 PAD 外面再多一圈往外拉這麼遠（單位；高度、貼圖照最外圈：three_scenery.js）——heightAt 超出範圍本來就照邊上的高度，畫出來也一樣，畫面的角才不會看出去（審查修正 R9 #4）。 */
export const SKIRT = 40;
/** 平的範圍：離最近的可走格中心多遠以內（單位）。畫出來的地板（可走格往外一格，含斜角）的每個頂點都在裡面；也蓋過投射物進牆的一格。 */
export const FLAT = 1.5;
/** 往北看多遠（單位）內有可走格就算「鏡頭那一側」（試作的數字）。 */
export const REACH = 30;
/** 往北看的時候左右各多看幾個單位（試作：±2 格）。 */
const BAND = 1.0;
/** 視線的最小仰角的正切（再留餘裕）：21:9、縮放 0.8 時畫面上角的視線約 39°。 */
const TAN_LOS = Math.tan((34 * Math.PI) / 180);

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * room＝world.room（有 grid＝原版房間；沒有＝手做矩形房間，整個矩形都可走）；seed＝房間種子（只影響起伏的雜訊）。
 * 回傳 { cell, x0, y0, cols, rows, heights, shade, rise, dist, heightAt(x, y) }：頂點排成 cols × rows 的格子，
 * 第 (c, r) 個頂點在世界 (x0 + c·cell, y0 + r·cell)、高度 heights[r·cols + c]；shade＝頂點的明暗（給 three.js 乘在貼圖上，>1 變亮）；
 * walk＝這個頂點是不是可走格的中心；rise＝1 升高／0 下沉（不可走的地方）；enclosed＝1：被可走範圍包在中間的區塊（連不到地形外緣；scenery.js 在上面種窄的樹）；
 * dist＝離最近可走格中心的距離（單位，近似）。
 * relief＝場景主題的「高起來的邊緣」（issue #60，terrain_relief.js；不給＝#32 的舊規則，結果一個位元組都不變）：
 *   形狀數字＋選用的 low(x, y, edge)（真的低處）與 stamps（壓進地形的大石：陣列，或 (遮罩) → 陣列）。有 relief 時多回傳 low、mat（1＝大石）、cap（每個頂點最高能多高）。
 *   relief.surfaces＝這間房的逐邊表面分類（地形補充包 V2，issue #63：src/content/scene_surfaces/<區>.js 的 runs；surface_field.js）：有它時每個頂點照最近的邊的分類長，
 *   多回傳 surf（每個頂點的樣子，surface_field.js 的 SURF）；rise 的意思不變（0＝鏡頭那一側的外緣），往下的崖在非鏡頭那一側是 rise＝1、高度 < 0 的「低一層的地面」。
 */
export function buildTerrain(room, seed = 1, relief = null) {
  const { cell, pad, cols, rows, x0, y0, N, walk, dist, rise, enclosed, cone } = terrainGrid(room);

  let heights = new Float32Array(N), extra = {};
  if (relief) {
    const cap = new Float32Array(N);
    for (let i = 0; i < N; i++) cap[i] = losCap(cone[i]);
    const m = { cols, rows, cell, x0, y0, walk, dist, rise, enclosed, cap };
    if (relief.surfaces) m.field = surfaceField(m, relief.surfaces, pad, { basePlane: relief.basePlane });
    const stamps = typeof relief.stamps === "function" ? relief.stamps(m) : relief.stamps;
    const out = reliefHeights(m, FLAT, seed, { ...relief, stamps });
    heights = out.heights;
    extra = { low: out.low, mat: out.mat, cap, surf: out.surf };
  }
  if (!relief) for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, d = dist[i];
    if (d <= FLAT) continue;
    const n = fbm(c * 0.11, r * 0.11, seed, 3);
    let h;
    if (rise[i]) {
      h = smooth(FLAT, FLAT + 2.2, d) * (1.2 + n * 2.2) + smooth(FLAT + 2.5, FLAT + 8, d) * 1.8;
      h = Math.min(h, Math.max(0, cone[i] - 0.5) * TAN_LOS); // 壓在視線下面
      h = Math.max(h, 0.4); // 不要剛好平到像能走
    } else {
      h = -(smooth(FLAT, FLAT + 0.9, d) * (2.4 + n * 1.6) + smooth(FLAT + 0.9, FLAT + 6, d) * 7);
    }
    heights[i] = h;
  }

  const shade = shadeOf(heights, cols, rows, cell);

  /** 世界 (x, y) 的地形高度（四個頂點的雙線性內插；超出範圍用最靠近的邊）。 */
  function heightAt(x, y) {
    const fx = Math.min(cols - 1, Math.max(0, (x - x0) / cell)), fy = Math.min(rows - 1, Math.max(0, (y - y0) / cell));
    const c0 = Math.min(cols - 2, Math.floor(fx)), r0 = Math.min(rows - 2, Math.floor(fy)), tx = fx - c0, ty = fy - r0;
    const at = (c, r) => heights[r * cols + c];
    return (at(c0, r0) * (1 - tx) + at(c0 + 1, r0) * tx) * (1 - ty) + (at(c0, r0 + 1) * (1 - tx) + at(c0 + 1, r0 + 1) * tx) * ty;
  }

  return { cell, x0, y0, cols, rows, heights, shade, walk, rise, enclosed, dist, heightAt, ...extra };
}

/**
 * 地形的頂點格子與從可走格算出來的欄位（buildTerrain 與 measured_terrain.js 共用）：頂點在格的中心、每邊多 PAD；
 * walk＝可走格的中心、dist＝離可走格多遠、rise＝不是鏡頭那一側的外緣、enclosed＝被可走範圍包住、cone＝往北扇形裡離可走格多遠（視線上限用）。
 */
export function terrainGrid(room) {
  const g = room.grid ?? null;
  const cell = g?.cell ?? 0.5;
  const pad = Math.round(PAD / cell);
  const cols = Math.ceil(room.w / cell) + pad * 2, rows = Math.ceil(room.h / cell) + pad * 2;
  const x0 = -pad * cell + cell / 2, y0 = -pad * cell + cell / 2; // 頂點在格的中心
  const N = cols * rows;
  const walk = new Uint8Array(N); // 可走（頂點＝可走格的中心）
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const gc = c - pad, gr = r - pad;
    walk[r * cols + c] = g
      ? (gc >= 0 && gr >= 0 && gc < g.cols && gr < g.rows && g.walk[gr * g.cols + gc] === 1 ? 1 : 0)
      : (gc >= 0 && gr >= 0 && (gc + 0.5) * cell < room.w && (gr + 0.5) * cell < room.h ? 1 : 0);
  }
  return { cell, pad, cols, rows, x0, y0, N, walk, dist: chamferDistance(walk, cols, rows, cell), rise: riseMask(walk, cols, rows, cell), enclosed: enclosedMask(walk, cols, rows), cone: coneDistance(walk, cols, rows, cell) };
}

/** 視線上限：往北扇形距離 cone（單位）的地形最高能多高（鏡頭那一側的地形不擋地板上的角色）。 */
export const losCap = (cone) => Math.max(0, cone - 0.5) * TAN_LOS;

/** 頂點明暗（給 measured_terrain.js 用同一套光）。 */
export { shadeOf };

/**
 * 每個頂點離最近可走頂點的距離（單位；兩趟掃描、直 1 斜 √2 的近似歐氏距離）。
 * 不用 room_grid.js 的 clearance()：那是棋盤距離，起伏的等高線會變成方的。
 */
function chamferDistance(walk, cols, rows, cell) {
  const d = new Float32Array(cols * rows).fill(1e9);
  for (let i = 0; i < d.length; i++) if (walk[i]) d[i] = 0;
  const S = Math.SQRT2;
  const relax = (i, j, k) => { if (d[j] + k < d[i]) d[i] = d[j] + k; };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (c > 0) relax(i, i - 1, 1);
    if (r > 0) { relax(i, i - cols, 1); if (c > 0) relax(i, i - cols - 1, S); if (c < cols - 1) relax(i, i - cols + 1, S); }
  }
  for (let r = rows - 1; r >= 0; r--) for (let c = cols - 1; c >= 0; c--) {
    const i = r * cols + c;
    if (c < cols - 1) relax(i, i + 1, 1);
    if (r < rows - 1) { relax(i, i + cols, 1); if (c < cols - 1) relax(i, i + cols + 1, S); if (c > 0) relax(i, i + cols - 1, S); }
  }
  for (let i = 0; i < d.length; i++) d[i] *= cell;
  return d;
}

/**
 * 升高（1）或下沉（0）：只有房間「靠鏡頭那一側的外緣」下沉——這一格往北 REACH 內（左右各 BAND）有可走格，而且往南一路到底都沒有可走格。
 * 被可走範圍包在中間的區塊、隔開兩條路的牆（南邊還有可走格）都升高（issue #52；高度再壓在視線下面，北邊的地板看得到）。
 */
function riseMask(walk, cols, rows, cell) {
  const band = Math.round(BAND / cell), reach = Math.round(REACH / cell);
  const out = new Uint8Array(cols * rows);
  const rowHas = (c, r) => { for (let k = -band; k <= band; k++) { const cc = c + k; if (cc >= 0 && cc < cols && walk[r * cols + cc]) return 1; } return 0; };
  for (let c = 0; c < cols; c++) {
    let south = rows; // 這一欄最南邊的可走列（沒有＝rows）
    for (let r = rows - 1; r >= 0; r--) if (rowHas(c, r)) { south = r; break; }
    let since = 1e9;
    for (let r = 0; r < rows; r++) {
      since = rowHas(c, r) ? 0 : since + 1;
      out[r * cols + c] = since > reach || r < south ? 1 : 0;
    }
  }
  return out;
}

/** 被可走範圍包在中間的不可走區塊（1）：從地形外緣沿不可走的頂點走不到的地方（四個方向相連）。 */
function enclosedMask(walk, cols, rows) {
  const out = new Uint8Array(cols * rows).fill(1), stack = [];
  const push = (i) => { if (out[i] && !walk[i]) { out[i] = 0; stack.push(i); } };
  for (let c = 0; c < cols; c++) { push(c); push((rows - 1) * cols + c); }
  for (let r = 0; r < rows; r++) { push(r * cols); push(r * cols + cols - 1); }
  while (stack.length) {
    const i = stack.pop(), c = i % cols;
    if (c > 0) push(i - 1);
    if (c < cols - 1) push(i + 1);
    if (i >= cols) push(i - cols);
    if (i < (rows - 1) * cols) push(i + cols);
  }
  for (let i = 0; i < out.length; i++) if (walk[i]) out[i] = 0;
  return out;
}

/**
 * 往北的扇形裡（每往北一格最多往左右偏兩格，約 ±63°）離最近可走頂點的距離（單位）。
 * 從可走點往鏡頭的視線，在地面上一定是往南、左右偏不超過這個角度；地形高度 ≤ 這個距離 × 視線仰角的正切，就擋不到。
 */
function coneDistance(walk, cols, rows, cell) {
  const d = new Float32Array(cols * rows).fill(1e9);
  const steps = [[0, 1], [-1, Math.SQRT2], [1, Math.SQRT2], [-2, Math.sqrt(5)], [2, Math.sqrt(5)]];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (walk[i]) { d[i] = 0; continue; }
    if (r === 0) continue;
    let best = 1e9;
    for (const [dc, k] of steps) { const cc = c + dc; if (cc >= 0 && cc < cols) best = Math.min(best, d[i - cols + dc] + k); }
    d[i] = best;
  }
  for (let i = 0; i < d.length; i++) d[i] *= cell;
  return d;
}

/** 頂點明暗（光影 #36 之前的暫時做法）：光從左前上方照，面向鏡頭的土坡看得清楚；斷崖越深越暗。 */
const LIGHT = (() => { const v = [-0.5, 0.75, 0.43], l = Math.hypot(...v); return v.map((x) => x / l); })();
function shadeOf(h, cols, rows, cell) {
  const out = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, hi = h[i];
    if (hi === 0) { out[i] = 1; continue; }
    const hx = (h[r * cols + Math.min(cols - 1, c + 1)] - h[r * cols + Math.max(0, c - 1)]) / (2 * cell);
    const hy = (h[Math.min(rows - 1, r + 1) * cols + c] - h[Math.max(0, r - 1) * cols + c]) / (2 * cell);
    const n = [-hx, 1, -hy], len = Math.hypot(...n);
    const lit = Math.max(0, (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / len);
    out[i] = hi > 0 ? 0.55 + lit * 0.6 : Math.max(0.14, (0.45 + lit * 0.55) * (1 + hi * 0.1));
  }
  return out;
}
