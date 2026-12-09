// 寂鐘原「絕望」首領（裂冠地龍）環形預警對照頁的資料（票 #54；demos/hd2d_despair/page.js 與 tests/hd2d_despair_page.test.mjs 用；不碰 DOM、不用 node 的模組）。
// 模擬的 arcDonutTelegraph（src/sim/batches/zone_despair_kit.js，只讀）把扇環預警的每一塊矩形照舊畫面的 0.8 壓扁擺；真正的判定 hitsArcDonut 沒壓扁。
// 這裡：照抄那份擺法（squash 可換成 1＝「不壓扁的話會長怎樣」；0.8 跟模擬一模一樣，測試比對）、真正判定的外框、沿某個方向「真正打到／畫出來」的半徑區間。

import { hitsArcDonut, screenAngle, DEG } from "../../src/sim/batches/zone_despair_kit.js";
import { shapeHits } from "../../src/sim/areas.js";

/** 用到扇環預警的招式（只有一個；測試掃 src/sim 確認）。 */
export const ARC_DONUT_MOVES = [{ move: "stompGlobal", boss: "enemy.despair_azurak", pool: 0 }];

/**
 * 扇環預警的每一塊（照抄 arcDonutTelegraph；squash＝0.8 時跟模擬一模一樣）。內半徑 ≈ 0 走引擎原生的圓／扇（不壓扁）。
 * 回傳形狀陣列（circle／arc／rect，src/sim/areas.js 的格式）。
 */
export function ringPieces(cx, cy, inner, outer, dir, arcDeg, squash = 0.8) {
  const lo = Math.min(inner, outer), hi = Math.max(inner, outer);
  if (lo <= 0.01) return [arcDeg >= 359 ? { kind: "circle", x: cx, y: cy, r: hi } : { kind: "arc", x: cx, y: cy, r: hi, dir, halfArc: (arcDeg / 2) * DEG }];
  const k = squash, out = [];
  const bands = Math.max(1, Math.ceil((hi - lo) / 4));
  const span = Math.min(360, arcDeg) * DEG;
  for (let b = 0; b < bands; b++) {
    const r0 = lo + ((hi - lo) * b) / bands, r1 = lo + ((hi - lo) * (b + 1)) / bands, rm = (r0 + r1) / 2;
    const segs = Math.max(1, Math.ceil((span * rm) / 3.6));
    const step = span / segs;
    for (let i = 0; i < segs; i++) {
      const th = dir - span / 2 + step * (i + 0.5);
      const ex = Math.cos(th), ey = Math.sin(th) * k;
      const tdir = Math.atan2(Math.cos(th) * k, -Math.sin(th));
      const len = Math.hypot(-Math.sin(th), Math.cos(th) * k) * rm * step * 1.06;
      out.push({ kind: "rect", x: cx + ex * rm, y: cy + ey * rm, dir: tdir, offset: 0, length: len, width: (r1 - r0) * (k + (1 - k) * Math.abs(Math.cos(th))) });
    }
  }
  return out;
}

/** 真正判定（hitsArcDonut，目標半徑 0）的外框：一或兩個閉合多邊形 [[x, y], …]（整圈的環＝外圈＋內圈）。 */
export function trueOutline(cx, cy, inner, outer, dir, arcDeg, segs = 96) {
  const lo = Math.min(inner, outer), hi = Math.max(inner, outer);
  const circle = (r) => Array.from({ length: segs }, (_, i) => { const a = (i / segs) * Math.PI * 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
  if (arcDeg >= 359) return lo > 0.01 ? [circle(hi), circle(lo)] : [circle(hi)];
  const half = (arcDeg / 2) * DEG, n = Math.max(4, Math.ceil((arcDeg / 360) * segs));
  const arcPts = (r, rev) => Array.from({ length: n + 1 }, (_, i) => { const a = dir - half + ((rev ? n - i : i) / n) * half * 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
  return [[...arcPts(hi, false), ...(lo > 0.01 ? arcPts(lo, true) : [[cx, cy]])]];
}

/**
 * 從 (cx, cy) 沿方向 th 走出去，test(x, y) 成立的半徑區間 [[起, 迄], …]（每 step 格取樣）。
 * spread＝左右各偏幾度也算（預警是一圈小矩形拼的，正好量在兩塊的接縫上會缺一角；取 ±spread 度的聯集＝看得到的外形）。
 */
export function coverAlong(test, cx, cy, th, { maxR = 32, step = 0.01, spread = 0 } = {}) {
  const out = [];
  const rays = spread > 0 ? [-1, -0.5, 0, 0.5, 1].map((k) => th + k * spread * DEG) : [th];
  let start = null;
  for (let r = 0; r <= maxR + 1e-9; r += step) {
    const on = rays.some((a) => test(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    if (on && start === null) start = r;
    if (!on && start !== null) { out.push([start, r - step]); start = null; }
  }
  if (start !== null) out.push([start, maxR]);
  return out.map(([a, b]) => [Math.round(a * 100) / 100, Math.round(b * 100) / 100]);
}

/** 量預警時左右各偏幾度也算（見 coverAlong）。 */
const SPREAD = 3;

const COMPASS = { 0: "北", 45: "東北", 90: "東", 135: "東南", 180: "南", 225: "西南", 270: "西", 315: "西北" };
/** 圖案的角度（0°＝畫面上方、順時針）→ 名稱。 */
export const directionName = (base) => COMPASS[((base % 360) + 360) % 360] ?? `${base}°`;

/**
 * 一個圖案（[[baseAngle, arc, inner, outer], …]，資料 stompGlobal.patterns 的一項）的對照：
 * 每一塊 { base, arc, inner, outer, ring（有內半徑＝會被壓扁）, pieces（預警塊數）, dirs: [{ name, th, true, drawn, unsquashed }] }。
 * 整圈的量東（左右）與南（前後，壓扁的方向）；扇形的量它的中心方向。區間都是離圓心的格數。
 */
export function patternFacts(pattern, cx = 0, cy = 0) {
  const parts = pattern.map(([base, arc, inner, outer]) => {
    const dir = screenAngle(base);
    const drawnShapes = ringPieces(cx, cy, inner, outer, dir, arc, 0.8);
    const flatShapes = ringPieces(cx, cy, inner, outer, dir, arc, 1);
    const along = arc >= 359 ? [{ name: "東", th: 0 }, { name: "南", th: Math.PI / 2 }] : [{ name: directionName(base), th: dir }];
    const dirs = along.map(({ name, th }) => ({
      name, th,
      true: coverAlong((x, y) => hitsArcDonut(cx, cy, inner, outer, dir, arc, x, y, 0), cx, cy, th),
      drawn: coverAlong((x, y) => drawnShapes.some((s) => shapeHits(s, x, y, 0)), cx, cy, th, { spread: SPREAD }),
      unsquashed: coverAlong((x, y) => flatShapes.some((s) => shapeHits(s, x, y, 0)), cx, cy, th, { spread: SPREAD }),
    }));
    return { base, arc, inner: Math.min(inner, outer), outer: Math.max(inner, outer), ring: Math.min(inner, outer) > 0.01, pieces: drawnShapes.length, dirs };
  });
  return { parts };
}
