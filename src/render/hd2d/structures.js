// HD-2D 的「構件」（issue #63，地形補充包 V2）：之前不畫的橋、階梯、木樁、船，照規格包的擺放資料拼成一個一個方塊（純資料，node 裡可以跑）。
// 呼叫者：各區場景主題的 plant（例 zone_ink_scene.js：structures(ctx, 擺放資料)）→ ctx.structures；three_structures.js 照它建一張網格（粗塊面、貼像素圖樣，同 #60 的地形）。
// 規則（docs/hd2d/R2_SURFACE_CLASSES.md「橋、階梯」）：
//   - 模擬是平的：中心落在可走格上的橋＝橋面貼著地板（高 0.06），欄杆在橋的兩側、橋墩往下到下面的地形（墨池的水面）——走在橋上的角色照常畫在橋面上；
//   - 不在可走格上的橋（例：靛痕庭 0007、0008 墨池上的拱橋）照規格的高度另一層（橋面＝頂端 − 欄杆高），橋墩到水面；高過視線上限的切頂（cap，同地形：不擋角色）；
//   - 階梯：在可走格上＝平的（模擬沒有坡），只畫踏面的邊（一階一條）；不在可走格上＝真的一階一階往下（靠可走格那一端在上面）；
//   - 木樁（規格的細柱）、船（墨池上）照位置與大小；浮在半空的（底部離地 > 1）不畫。
// 一個方塊 { x, y, w, d, a, z0, z1, mat, shadeLow? }：中心、沿朝向 a 的長 w 與垂直方向的長 d、底與頂的高度、材質（MATS 的鍵）；shadeLow＝底部暗一點（沒進水裡）。

import { onFloor } from "./placed.js";
import { hash2 } from "../pixel.js";

/** 材質（three_structures.js 的圖樣）：木板（橋面，板子橫過走的方向）、木頭（側面、欄杆、木樁、船身）、石頭（階梯、石墩）、石階的踏面。 */
export const MATS = Object.freeze({ deck: 0, wood: 1, stone: 2, step: 3 });

const RAIL_H = 0.85, RAIL_T = 0.16, POST_T = 0.26, PIER_T = 0.38, DECK_T = 0.28;

/** 地形 ter 在 (x, y) 的頂點序號。 */
const vtx = (ter, x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);

/** 局部座標 (u 沿朝向、v 垂直) → 世界。 */
function at(o, u, v) {
  const c = Math.cos(o.a ?? 0), s = Math.sin(o.a ?? 0);
  return { x: o.x + u * c - v * s, y: o.y + u * s + v * c };
}

/**
 * 擺放資料 → 構件的方塊（推進 out）。ter＝這間房的地形；opts.pool＝水面的高度（下面是墨池時橋墩到這裡，預設照地形）。
 * 誰畫成什麼：bridge＝橋（h ≥ 0.5 才有欄杆；h ≈ 0 的平橋、棧板只有橋面）、stairs＝階梯、other 的細木樁（Wood_el、規格長寬 ≤ 0.4）＝木樁、
 * structure 的船（boat）＝船。其他不在這裡（照舊由場景主題的 look 決定畫不畫成立牌）。回傳加了幾個。
 */
export function structures(ter, objects, out, { pool = null } = {}) {
  const n0 = out.length;
  for (const o of objects) {
    if (o.k === "bridge") bridge(ter, o, out, pool);
    else if (o.k === "stairs") stairs(ter, o, out);
    else if (o.k === "other" && Math.max(o.w, o.d) <= 0.4 && o.h >= 0.5 && o.b <= 1) post(ter, o, out, pool);
    else if (o.k === "structure" && /boat/i.test(o.n)) boat(ter, o, out, pool);
  }
  return out.length - n0;
}

/** 地形高度（下面是水面時用水面）。 */
function groundAt(ter, x, y, pool) {
  const k = vtx(ter, x, y), h = ter.heightAt(x, y);
  return pool != null && ter.low?.[k] ? Math.max(h, pool) : h;
}

/** 一座橋的一段：橋面（＋欄杆、橋墩）。 */
function bridge(ter, o, out, pool) {
  const walkable = onFloor(ter, o.x, o.y);
  let top, ext = [0, 0];
  if (walkable) {
    top = 0.06; // 模擬是平的：橋面貼著地板
    // 可走格外面那一圈是平的（畫出來的地板），橋面兩側各往外延伸到地形真的掉下去的地方：橋面跨在落差上、欄杆與橋墩站在崖邊
    ext = [-1, 1].map((side) => { for (let e = 0; e <= MAX_EXT; e += 0.25) if (ter.heightAt(...xy(at(o, side * (o.w / 2 + e), 0))) < -0.3) return e; return 0; });
  } else {
    top = o.h - o.b > 1.8 ? o.h - RAIL_H : o.b + 0.3; // 拱橋（規格的碰撞箱含欄杆）／平的吊橋
    const cap = ter.cap?.[vtx(ter, o.x, o.y)];
    if (cap != null && !ter.rise[vtx(ter, o.x, o.y)]) top = Math.min(top, Math.max(0.2, cap)); // 鏡頭那一側：切頂，不擋地板上的角色
    if (ter.heightAt(o.x, o.y) > top) return; // 埋在地形裡
  }
  const z0 = top - DECK_T, W = o.w + ext[0] + ext[1], c = at(o, (ext[1] - ext[0]) / 2, 0);
  out.push({ x: c.x, y: c.y, w: W, d: o.d, a: o.a, z0, z1: top, mat: MATS.deck, ...(walkable ? { cx: o.x, cy: o.y } : {}) });
  const railed = o.h >= 0.5;
  [-1, 1].forEach((side, si) => {
    const edge = o.w / 2 + ext[si];
    if (railed) {
      const p = at(o, side * (edge - RAIL_T / 2 - 0.04), 0);
      out.push({ x: p.x, y: p.y, w: RAIL_T, d: o.d, a: o.a, z0: top, z1: top + RAIL_H * 0.82, mat: MATS.wood }); // 扶手
      for (const v of [-o.d / 2 + POST_T / 2, o.d / 2 - POST_T / 2]) { const q = at(o, side * (edge - RAIL_T / 2 - 0.04), v); out.push({ x: q.x, y: q.y, w: POST_T, d: POST_T, a: o.a, z0: top, z1: top + RAIL_H, mat: MATS.wood }); }
    }
    // 橋墩：橋面的邊下面離橋面夠遠才有（下面是墨池的地方看得到）
    const q = at(o, side * (edge - PIER_T / 2), 0), beyond = at(o, side * (edge + 0.5), 0);
    const g = Math.min(groundAt(ter, q.x, q.y, pool), groundAt(ter, beyond.x, beyond.y, pool)); // 橋墩站在崖邊、往下到外面的水面
    if (g < z0 - 0.3) out.push({ x: q.x, y: q.y, w: PIER_T, d: PIER_T, a: o.a, z0: g - 0.1, z1: z0, mat: MATS.wood, shadeLow: true });
  });
}
const xy = (p) => [p.x, p.y];
/** 可走的橋面往兩側最多延伸多遠（單位）：可走格外面平的那一圈（terrain.js 的 FLAT）再多一點。 */
const MAX_EXT = 2.25;

/** 階梯：可走格上＝平的踏面邊（模擬沒有坡）；不在可走格上＝一階一階往下，靠可走格那一端在上面。 */
function stairs(ter, o, out) {
  const ends = [-1, 1].map((s) => { const p = at(o, (s * o.w) / 2, 0); return ter.dist[vtx(ter, p.x, p.y)] ?? 1e9; });
  const dir = ends[0] <= ends[1] ? 1 : -1; // 往 +u（dir＝1）走是往下
  if (onFloor(ter, o.x, o.y)) {
    const n = Math.max(3, Math.round(o.w / 0.45));
    for (let i = 0; i < n; i++) {
      const u = -o.w / 2 + (i + 0.5) * (o.w / n), p = at(o, u, 0);
      out.push({ x: p.x, y: p.y, w: (o.w / n) * 0.34, d: o.d * 0.96, a: o.a, z0: -0.02, z1: 0.025, mat: i % 2 ? MATS.stone : MATS.step }); // 每一階的踏面邊（亮的一條）
    }
    return;
  }
  const top = Math.min(0, o.h), bottom = Math.min(top - 0.3, o.b), n = Math.max(2, Math.round((top - bottom) / 0.3));
  for (let i = 0; i < n; i++) {
    const u = dir * (-o.w / 2 + (i + 0.5) * (o.w / n)), p = at(o, u, 0), z1 = top - ((top - bottom) * i) / n;
    out.push({ x: p.x, y: p.y, w: o.w / n, d: o.d, a: o.a, z0: bottom - 0.4, z1, mat: MATS.step });
  }
}

/** 木樁（吊橋、棧橋的柱子）。 */
function post(ter, o, out, pool) {
  if (onFloor(ter, o.x, o.y)) return; // 模擬讓角色穿過：不畫在地板上
  const g = groundAt(ter, o.x, o.y, pool);
  const top = Math.max(g + 0.5, Math.min(o.h, g + 2.2));
  out.push({ x: o.x, y: o.y, w: POST_T, d: POST_T, a: o.a ?? 0, z0: g - 0.1, z1: top, mat: MATS.wood, shadeLow: true });
}

/** 船（墨池上）：船身＋兩頭收窄＋船艙的暗面。浮在水面上（水面＝pool；沒有水面的地方不畫）。 */
function boat(ter, o, out, pool) {
  const k = vtx(ter, o.x, o.y);
  if (pool == null || !ter.low?.[k]) return;
  const long = o.w >= o.d, L = long ? o.w : o.d, W = long ? o.d : o.w, a = long ? o.a : o.a + Math.PI / 2;
  const b = { x: o.x, y: o.y, a };
  const z = pool, H = Math.min(0.7, Math.max(0.35, o.h - o.b));
  out.push({ x: o.x, y: o.y, w: L * 0.72, d: W, a, z0: z - 0.15, z1: z + H, mat: MATS.wood });
  for (const s of [-1, 1]) {
    const p = at(b, s * L * 0.43, 0), q = at(b, s * L * 0.49, 0);
    out.push({ x: p.x, y: p.y, w: L * 0.14, d: W * 0.66, a, z0: z - 0.12, z1: z + H * 0.95, mat: MATS.wood });
    out.push({ x: q.x, y: q.y, w: L * 0.06, d: W * 0.32, a, z0: z - 0.1, z1: z + H * 1.05, mat: MATS.wood });
  }
  out.push({ x: o.x, y: o.y, w: L * 0.6, d: W * 0.7, a, z0: z + H - 0.05, z1: z + H + 0.02, mat: MATS.deck }); // 船底板（從上面看得到）
  if (hash2(Math.round(o.x), Math.round(o.y), 3) > 0.5) { const p = at(b, L * 0.12, 0); out.push({ x: p.x, y: p.y, w: 0.2, d: 0.2, a, z0: z + H, z1: z + H + 1.4, mat: MATS.wood }); } // 一半的船立一根篙
}

/**
 * 圖樣的一個像素（64×64，three_structures.js 畫成貼圖；x 沿著方塊的長邊、y 往下）：colors＝場景主題的 structureColors { wood, stone }（各 4 階 [r, g, b] 暗 → 亮）。
 * deck＝木板（每 10 像素一塊、縫最暗、釘子）；wood＝木紋；stone＝石塊（同崖面的畫法）；step＝石階的踏面（亮的邊）。
 */
export function structurePixel(colors, mat, x, y) {
  const W = colors.wood, S = colors.stone;
  if (mat === MATS.deck) {
    const board = Math.floor(x / 10), rx = x % 10, tone = 1 + Math.floor(hash2(board, Math.floor(y / 32), 61) * 2);
    if (rx === 0) return W[0];
    if (rx === 1) return W[Math.min(3, tone + 1)];
    if ((rx === 4 || rx === 6) && (y % 32 === 3)) return W[0]; // 釘子
    return hash2(x >> 1, y >> 2, 63) > 0.9 ? W[tone - 1] : W[tone];
  }
  if (mat === MATS.wood) {
    const grain = Math.floor((y + Math.sin(x * 0.2) * 1.5) / 3), tone = 1 + (hash2(grain, x >> 4, 65) > 0.6 ? 1 : 0);
    return y % 16 === 0 ? W[0] : hash2(x >> 2, grain, 67) > 0.92 ? W[tone - 1] : W[tone];
  }
  if (mat === MATS.step) {
    if (y % 16 < 2) return S[3];
    if (y % 16 > 13) return S[0];
    return hash2(x >> 2, y >> 2, 69) > 0.85 ? S[1] : S[2];
  }
  const band = Math.floor(y / 12), ry = y % 12, bw = 16, bx = Math.floor((x + band * 7) / bw), rx = (x + band * 7) % bw;
  if (ry === 0 || rx === 0) return S[0];
  if (ry === 1) return S[3];
  return hash2(bx, band, 71) > 0.5 ? S[2] : S[1];
}
