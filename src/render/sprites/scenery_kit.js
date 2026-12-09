// HD-2D 景物立牌的共用像素畫法（#39 起；每區的場景主題換色盤就能用）：岩石（單顆／一叢）、立石與石碑、柱子、柵欄。
// 呼叫者：各區的場景主題（src/render/zone_packs/zone_<區>_scene*.js），經 placed.js／scenery_fill.js 畫進立牌的貼圖集。node 裡可以跑（只用 PixelBuffer）。
// 畫法跟暮穗林的樹同一家（sprites/props.js）：1 單位＝16 像素、深色外框、左上受光的三到五階明暗、雜湊做的細碎紋理；
// 立牌後仰半個俯角（決定 17），所以畫的是「微俯視的正面」：上面一條是頂面（亮）、下面是正面（暗一點），底部最暗。
// 每個函式回傳 { buf, ax, ay }：ax／ay＝腳底（格的最下面一排的中間）。w、h 是格的像素大小（立牌的大小＝w／16 × h／16 單位）。
// 色盤 pal＝6 階由暗到亮的石色；accent＝裂紋、刻字的顏色；outline＝外框色。

import { PixelBuffer, hash2, mix } from "../pixel.js";

/** 繞 (cx, cy) 一圈的鋸齒頂點（n 個；rx、ry 半徑；wobble＝抖多少；flat＝下緣壓平到 cy + ry × flat 以下）。 */
function jagged(cx, cy, rx, ry, n, variant, wobble = 0.22, flat = 0.75) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + hash2(i, variant) * 0.45;
    const k = 1 - wobble + hash2(variant, i + 7) * wobble * 2;
    const y = cy + Math.sin(a) * ry * k;
    return [cx + Math.cos(a) * rx * k, Math.min(y, cy + ry * flat)];
  });
}

/** 一顆石頭畫在 (x0, y0) 起 w×h 的框裡（腳底在框的底邊）：正面的鋸齒輪廓＋上方的頂面＋裂紋。 */
function boulder(b, x0, y0, w, h, variant, pal, accent) {
  const cx = x0 + w / 2, rx = w / 2 - 0.5, ry = h / 2 - 0.5, cy = y0 + h / 2;
  const body = jagged(cx, cy, rx, ry, 9, variant, 0.18, 0.92);
  b.polygon(body, pal[2], (x, y) => {
    const dx = (x - cx) / rx, dy = (y - cy) / ry, n = hash2(x >> 1, y >> 1, variant);
    const l = -dx * 0.6 - dy * 0.5 + (n - 0.5) * 0.35;
    return dy > 0.62 ? pal[0] : l > 0.45 ? pal[3] : l > -0.1 ? pal[2] : pal[1];
  });
  // 頂面：往上縮一點的同一個形狀（微俯視看到的那一面），亮
  const tcy = y0 + h * 0.36, trx = rx * 0.78, try_ = ry * 0.52;
  const top = jagged(cx - rx * 0.06, tcy, trx, try_, 8, variant + 31, 0.2, 1);
  b.polygon(top, pal[4], (x, y) => {
    const dx = (x - cx) / trx, dy = (y - tcy) / try_, n = hash2(x >> 1, y >> 1, variant + 3);
    const l = -dx * 0.55 - dy * 0.7 + (n - 0.5) * 0.4;
    return l > 0.55 ? pal[5] : l > -0.2 ? pal[4] : pal[3];
  });
  // 裂紋（照主題的強調色，少量）
  const cracks = 1 + Math.floor(hash2(variant, 5) * 2);
  for (let i = 0; i < cracks; i++) {
    let x = cx + (hash2(i, variant + 9) - 0.5) * rx, y = cy + (hash2(variant + 9, i) - 0.2) * ry * 0.6;
    for (let k = 0; k < 4 + Math.floor(rx / 6); k++) {
      const nx = x + (hash2(k, i + variant) - 0.5) * 4, ny = y + 1.5 + hash2(i, k + variant) * 2;
      if (b.get(Math.round(nx), Math.round(ny))) b.line(x, y, nx, ny, accent, 1);
      x = nx; y = ny;
    }
  }
}

/**
 * 岩石：寬比高大很多就畫成一叢（後面高、前面矮的兩三顆），否則一顆。
 * w、h＝格的像素；variant＝變體；pal＝6 階石色；accent＝裂紋色。
 */
export function paintRock(w, h, variant, { pal, accent, outline }) {
  const b = new PixelBuffer(w + 2, h + 2);
  const ox = 1, oy = 1;
  if (w > h * 1.5 && w >= 24) {
    const n = w > h * 2.6 ? 3 : 2, parts = [];
    for (let i = 0; i < n; i++) {
      const pw = Math.round((w / n) * (1.25 + hash2(i, variant, 3) * 0.25)), ph = Math.round(h * (i === 1 || n === 2 && i === 0 ? 1 : 0.72 + hash2(variant, i, 4) * 0.2));
      const px = Math.round(ox + Math.min(w - pw, Math.max(0, (w / n) * i - (pw - w / n) / 2)));
      parts.push({ px, pw, ph: Math.min(h, ph), back: ph >= h * 0.95 });
    }
    parts.sort((p, q) => q.ph - p.ph); // 高的（後面的）先畫
    parts.forEach((p, i) => boulder(b, p.px, oy + h - p.ph, p.pw, p.ph, variant * 5 + i, pal, accent));
  } else boulder(b, ox, oy, w, h, variant, pal, accent);
  b.outline(outline);
  return { buf: b, ax: Math.round(ox + w / 2), ay: oy + h };
}

/**
 * 立石／石碑：直立的一塊石板（頂部圓、尖、或平），正面有幾道刻痕。w、h＝格的像素。
 * style＝"round"｜"point"｜"flat"（不給＝照變體）。
 */
export function paintStele(w, h, variant, { pal, accent, outline }, style = null) {
  const b = new PixelBuffer(w + 2, h + 2);
  const x0 = 1, y0 = 1, kind = style ?? ["round", "point", "flat"][Math.floor(hash2(variant, 2) * 3)];
  const topH = Math.max(3, Math.round(Math.min(w * 0.35, h * 0.25))); // 頂面（微俯視看得到的那一條）
  const shape = [];
  const lean = (hash2(variant, 7) - 0.5) * w * 0.12;
  if (kind === "point") shape.push([x0 + w / 2 + lean, y0], [x0 + w, y0 + h * 0.3], [x0 + w - 1, y0 + h], [x0 + 1, y0 + h], [x0, y0 + h * 0.3]);
  else if (kind === "round") { for (let i = 0; i <= 8; i++) { const a = Math.PI + (i / 8) * Math.PI; shape.push([x0 + w / 2 + Math.cos(a) * w / 2 + lean * (1 - i / 8), y0 + w * 0.45 + Math.sin(a) * w * 0.45]); } shape.push([x0 + w - 1, y0 + h], [x0 + 1, y0 + h]); }
  else shape.push([x0 + lean, y0 + topH], [x0 + w + lean, y0 + topH], [x0 + w, y0 + h], [x0, y0 + h]);
  b.polygon(shape, pal[2], (x, y) => {
    const u = (x - x0) / w, n = hash2(x >> 1, y >> 1, variant);
    const l = 0.4 - u * 0.9 + (n - 0.5) * 0.3;
    return y > y0 + h - 2 ? pal[0] : l > 0.25 ? pal[3] : l > -0.2 ? pal[2] : pal[1];
  });
  if (kind === "flat") b.polygon([[x0 + lean, y0 + topH], [x0 + w + lean, y0 + topH], [x0 + w * 0.85 + lean, y0], [x0 + w * 0.15 + lean, y0]], pal[4], (x, y) => (hash2(x, y, variant + 1) > 0.85 ? pal[5] : pal[4]));
  else for (let x = 0; x < w; x++) { // 頂端受光的一圈
    for (let y = 0; y < h; y++) if (b.get(x0 + x, y0 + y)) { b.set(x0 + x, y0 + y, x < w * 0.6 ? pal[5] : pal[4]); if (y + 1 < h && x < w * 0.5) b.set(x0 + x, y0 + y + 1, pal[4]); break; }
  }
  // 刻痕（直的幾行字）
  const lines = Math.max(1, Math.floor(w / 6));
  for (let i = 0; i < lines; i++) {
    const x = Math.round(x0 + w * (0.3 + (i / Math.max(1, lines - 1 || 1)) * 0.4)), ya = Math.round(y0 + h * 0.35), yb = Math.round(y0 + h * (0.7 + hash2(i, variant) * 0.15));
    for (let y = ya; y < yb; y++) if (hash2(x, y, variant + i) > 0.35 && b.get(x, y)) b.set(x, y, accent);
  }
  b.outline(outline);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: y0 + h };
}

/** 柱子（圓柱）：左亮右暗的直條、上下各一圈柱頭柱腳；broken＝上端斷掉（鋸齒）。w、h＝格的像素。 */
export function paintColumn(w, h, variant, { pal, accent, outline }, broken = false) {
  const b = new PixelBuffer(w + 2, h + 2);
  const x0 = 1, y0 = 1, cap = Math.max(2, Math.round(w * 0.3)), shaft = Math.max(2, w - 4);
  const sx = x0 + Math.round((w - shaft) / 2);
  const cut = (x) => (broken ? Math.round(h * (0.08 + hash2(x >> 1, variant, 5) * 0.16)) : 0);
  for (let x = 0; x < shaft; x++) {
    const u = x / Math.max(1, shaft - 1), c = u < 0.25 ? pal[4] : u < 0.55 ? pal[3] : u < 0.8 ? pal[2] : pal[1];
    for (let y = y0 + cap + cut(x); y < y0 + h - cap; y++) b.set(sx + x, y, hash2(sx + x, y >> 1, variant) > 0.93 ? accent : c);
  }
  for (let x = 0; x < w; x++) { // 柱腳
    const u = x / Math.max(1, w - 1), c = u < 0.3 ? pal[4] : u < 0.7 ? pal[2] : pal[1];
    for (let y = y0 + h - cap; y < y0 + h; y++) b.set(x0 + x, y, y === y0 + h - 1 ? pal[0] : c);
  }
  if (!broken) for (let x = 0; x < w; x++) { // 柱頭（頂面亮）
    const u = x / Math.max(1, w - 1);
    for (let y = y0; y < y0 + cap; y++) b.set(x0 + x, y, y === y0 ? pal[5] : u < 0.4 ? pal[4] : pal[2]);
  } else for (let x = 0; x < shaft; x++) { const y = y0 + cap + cut(x); b.set(sx + x, y, pal[5]); }
  b.outline(outline);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: y0 + h };
}

/** 柵欄（木或石）：兩根柱子＋兩條橫木；w、h＝格的像素。wood＝木頭色盤（6 階）。 */
export function paintFence(w, h, variant, { wood, outline }) {
  const b = new PixelBuffer(w + 2, h + 2);
  const x0 = 1, y0 = 1, post = Math.max(2, Math.round(Math.min(4, w * 0.18)));
  const rail = (y) => { for (let x = 0; x < w; x++) { b.set(x0 + x, y, hash2(x >> 2, y, variant) > 0.8 ? wood[3] : wood[2]); b.set(x0 + x, y + 1, wood[1]); } };
  rail(y0 + Math.round(h * 0.25)); rail(y0 + Math.round(h * 0.6));
  for (const px of [0, w - post]) for (let x = 0; x < post; x++) for (let y = 0; y < h; y++) b.set(x0 + px + x, y0 + y, y === 0 ? wood[4] : x === 0 ? wood[3] : x === post - 1 ? wood[0] : wood[2]);
  b.outline(outline);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: y0 + h };
}

/** 色盤工具：把 6 階石色往某個顏色推 t（同一家石頭換一點色調）。 */
export const tintPal = (pal, color, t) => pal.map((c) => mix(c, color, t));
