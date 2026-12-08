// HD-2D：讓舊畫面「直接在畫布上畫」的畫法（礦石、房間修飾器的祭壇、混沌漩渦、靈薄獄結晶…）畫進貼圖集的一格。
// 做法：一個只認得少數幾個指令的假 2D context（fillRect、路徑 moveTo／lineTo／arc／ellipse／rect、fill、stroke、globalAlpha、save／restore），
// 自己逐像素填進一張 RGBA 緩衝，最後轉成 PixelBuffer（atlas.js 要的格式）。node 裡也能跑（場景描述快照記格的大小，要在 node 算得出來）。
// 舊畫面分兩層（ctx＝場景、em＝發光）：這裡也是兩層，畫完把發光層疊在場景層上面。沒有反鋸齒（像素圖本來就不要）。
// 立牌的著色器丟掉不透明度 < 0.5 的像素（three_scene.js）：很淡的光暈（發光層 0.1–0.4）在格裡會消失，留給光影（#36）。
// 呼叫者：room_objects.js、marks_special.js（衍生格：剪影、外框）。

import { PixelBuffer } from "../pixel.js";

/** 顏色字串 → [r, g, b, a]（a 0–1）。認得 #rgb、#rrggbb、rgb()、rgba()。 */
const colorCache = new Map();
export function parseColor(c) {
  if (typeof c !== "string") return [0, 0, 0, 0];
  let v = colorCache.get(c);
  if (v) return v;
  if (c[0] === "#") {
    const h = c.length === 4 ? c.slice(1).split("").map((x) => x + x).join("") : c.slice(1, 7);
    const n = parseInt(h, 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  } else {
    const m = c.match(/rgba?\(([^)]*)\)/);
    const p = m ? m[1].split(",").map((x) => parseFloat(x)) : [0, 0, 0, 0];
    v = [p[0] | 0, p[1] | 0, p[2] | 0, p.length > 3 ? p[3] : 1];
  }
  colorCache.set(c, v);
  return v;
}

/** 一層 RGBA（浮點，不預乘）。 */
function layer(w, h) {
  const px = new Float32Array(w * h * 4);
  const blend = (x, y, c, a) => {
    if (x < 0 || y < 0 || x >= w || y >= h || a <= 0) return;
    const i = (y * w + x) * 4, da = px[i + 3], oa = a + da * (1 - a);
    if (oa <= 0) return;
    for (let k = 0; k < 3; k++) px[i + k] = (c[k] * a + px[i + k] * da * (1 - a)) / oa;
    px[i + 3] = oa;
  };
  return { px, blend };
}

/** 假的 2D context：畫進 lay（layer）。 */
function fakeContext(lay, w, h) {
  let path = [], sub = null; // 路徑：多個子路徑（點的陣列）
  const stack = [];
  const ctx = {
    fillStyle: "#000000", strokeStyle: "#000000", globalAlpha: 1, lineWidth: 1, lineDashOffset: 0,
    font: "10px sans-serif", textAlign: "start", globalCompositeOperation: "source-over",
    save() { stack.push({ fillStyle: ctx.fillStyle, strokeStyle: ctx.strokeStyle, globalAlpha: ctx.globalAlpha, lineWidth: ctx.lineWidth }); },
    restore() { const s = stack.pop(); if (s) Object.assign(ctx, s); },
    setLineDash() {}, // 虛線：格裡畫實線（虛線的東西在新畫面另外畫，見 ground_marks.js）
    beginPath() { path = []; sub = null; },
    moveTo(x, y) { sub = [[x, y]]; path.push(sub); },
    lineTo(x, y) { if (!sub) ctx.moveTo(x, y); else sub.push([x, y]); },
    closePath() { if (sub?.length) sub.closed = true; },
    rect(x, y, rw, rh) { ctx.moveTo(x, y); ctx.lineTo(x + rw, y); ctx.lineTo(x + rw, y + rh); ctx.lineTo(x, y + rh); ctx.closePath(); },
    arc(x, y, r, a0, a1) { ctx.ellipse(x, y, r, r, 0, a0, a1); },
    ellipse(x, y, rx, ry, rot, a0, a1) {
      const span = a1 - a0, n = Math.max(8, Math.ceil(Math.abs(span) / (Math.PI * 2) * Math.max(12, (rx + ry) * 2)));
      const pts = [];
      for (let i = 0; i <= n; i++) { const a = a0 + (span * i) / n; pts.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry]); }
      if (sub?.length && !sub.closed) sub.push(...pts); else { sub = pts; path.push(sub); }
    },
    fillRect(x, y, rw, rh) {
      const [r, g, b, a] = parseColor(ctx.fillStyle), al = a * ctx.globalAlpha;
      const x0 = Math.round(x), y0 = Math.round(y), x1 = Math.round(x + rw), y1 = Math.round(y + rh);
      for (let yy = Math.max(0, y0); yy < Math.min(h, y1); yy++) for (let xx = Math.max(0, x0); xx < Math.min(w, x1); xx++) lay.blend(xx, yy, [r, g, b], al);
    },
    fill() {
      const [r, g, b, a] = parseColor(ctx.fillStyle), al = a * ctx.globalAlpha, c = [r, g, b];
      const polys = path.filter((p) => p.length >= 3);
      if (!polys.length) return;
      let minY = Infinity, maxY = -Infinity;
      for (const p of polys) for (const [, py] of p) { minY = Math.min(minY, py); maxY = Math.max(maxY, py); }
      for (let yy = Math.max(0, Math.floor(minY)); yy <= Math.min(h - 1, Math.ceil(maxY)); yy++) {
        const cy = yy + 0.5, xs = [];
        for (const p of polys) for (let i = 0; i < p.length; i++) {
          const [ax, ay] = p[i], [bx, by] = p[(i + 1) % p.length];
          if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
        }
        xs.sort((m, n) => m - n);
        for (let k = 0; k + 1 < xs.length; k += 2) for (let xx = Math.max(0, Math.round(xs[k])); xx < Math.min(w, Math.round(xs[k + 1])); xx++) lay.blend(xx, yy, c, al);
      }
    },
    stroke() {
      const [r, g, b, a] = parseColor(ctx.strokeStyle), al = a * ctx.globalAlpha, c = [r, g, b];
      const lw = Math.max(1, Math.round(ctx.lineWidth)), half = Math.floor(lw / 2);
      const seen = new Set(); // 同一筆畫不重複疊（半透明的線才不會在轉角變濃）
      const dot = (x, y) => {
        for (let dy = -half; dy < lw - half; dy++) for (let dx = -half; dx < lw - half; dx++) {
          const xx = x + dx, yy = y + dy, key = yy * w + xx;
          if (seen.has(key)) continue;
          seen.add(key); lay.blend(xx, yy, c, al);
        }
      };
      for (const p of path) {
        const pts = p.closed ? [...p, p[0]] : p;
        for (let i = 0; i + 1 < pts.length; i++) {
          const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
          const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
          for (let s = 0; s <= n; s++) dot(Math.floor(x0 + ((x1 - x0) * s) / n), Math.floor(y0 + ((y1 - y0) * s) / n));
        }
      }
    },
    fillText() {}, strokeText() {}, // 格裡不畫字（字在覆蓋層）
    measureText: (t) => ({ width: String(t).length * 6 }),
    drawImage() {}, // 格裡不貼圖（要貼精靈的東西直接用它的 PixelBuffer，見 room_objects.js）
  };
  return ctx;
}

/**
 * 用舊畫面的畫法畫一格。box＝{ w, h, ax, ay }（畫布大小與腳底在畫布裡的位置；給大一點沒關係，畫完會裁掉透明的邊）；
 * draw(ctx, em, ax, ay)＝在 (ax, ay) 這個腳底位置照舊畫面的方式畫（ctx 場景層、em 發光層）。
 * 回傳 atlas.cell 要的 { buf: PixelBuffer, ax, ay }；整格都透明時回傳 1×1 的透明格。
 */
export function paintCanvasCell({ w, h, ax, ay }, draw) {
  const base = layer(w, h), glow = layer(w, h);
  draw(fakeContext(base, w, h), fakeContext(glow, w, h), ax, ay);
  const g = glow.px;
  for (let i = 0; i < w * h; i++) if (g[i * 4 + 3] > 0) base.blend(i % w, (i / w) | 0, [g[i * 4], g[i * 4 + 1], g[i * 4 + 2]], g[i * 4 + 3]);
  const px = base.px;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] >= 0.5) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) return { buf: new PixelBuffer(1, 1), ax: 0, ay: 0 };
  const buf = new PixelBuffer(x1 - x0 + 1, y1 - y0 + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = (y * w + x) * 4, a = px[i + 3];
    if (a < 0.5) continue; // 跟著色器的門檻一樣：留在格裡的像素一律不透明
    buf.data[(y - y0) * buf.w + (x - x0)] = ((255 << 24) | (Math.round(px[i + 2]) << 16) | (Math.round(px[i + 1]) << 8) | Math.round(px[i])) >>> 0;
  }
  return { buf, ax: ax - x0, ay: ay - y0 };
}

/**
 * 衍生格：拿貼圖集裡已經畫好的一格（cell），做出它的剪影（kind "silhouette"：不透明像素全部換成 color）或外框（"outline"：往四方向各偏 1 像素的剪影、挖掉本體；大小多 2）。
 * 同 1.10 mirage_fx.js 的染色剪影、hunter_fx.js 的紅色外框。回傳 atlas.cell 要的 { buf, ax, ay }。
 */
export function derivedCell(atlas, cell, kind, color) {
  const page = atlas.pages[cell.page], S = page.size;
  const [r, g, b] = parseColor(color), packed = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  const solid = (x, y) => x >= 0 && y >= 0 && x < cell.w && y < cell.h && page.words[(cell.y + y) * S + cell.x + x] >>> 24 >= 128;
  if (kind === "silhouette") {
    const buf = new PixelBuffer(cell.w, cell.h);
    for (let y = 0; y < cell.h; y++) for (let x = 0; x < cell.w; x++) if (solid(x, y)) buf.data[y * cell.w + x] = packed;
    return { buf, ax: cell.ax, ay: cell.ay };
  }
  const buf = new PixelBuffer(cell.w + 2, cell.h + 2);
  for (let y = -1; y <= cell.h; y++) for (let x = -1; x <= cell.w; x++) {
    if (solid(x, y)) continue;
    if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) buf.data[(y + 1) * buf.w + x + 1] = packed;
  }
  return { buf, ax: cell.ax + 1, ay: cell.ay + 1 };
}
