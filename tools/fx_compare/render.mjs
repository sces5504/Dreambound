// 離線畫特效：把錄製器記下的 spawn（名稱、位置、選項、倍率）用特效庫模組自己畫成一張橫向的連續圖（幾個時間點＋最後一格「全部疊起來」），
// 疊上判定範圍的框線與英雄的位置，寫成 PNG。不需要瀏覽器；畫法照 1.10 的 fx_bridge.js（略過開頭、速度、通用縮放；新畫面的 hd2d/fx_paint.js 同一套）。
// 跟遊戲畫面的差別：沒有光暈後製、沒有地面與角色；配方用英雄／敵人精靈當身體的特效，這裡畫的是特效庫的灰色替身人形。
// 呼叫者：tools/fx_compare/capture.mjs（對照頁的「改之前／改之後」）。#11 的原始大小量測也可以用 footprint()。

import fs from "node:fs";
import zlib from "node:zlib";
import { createFrame, clearFrame, composite } from "../../src/vendor/pixelfx/core/index.js";
import { createFxFor } from "../../src/render/pixelfx_cores.js"; // 擴充特效庫（"ext/…"）用它自己的核心
import "../../src/render/pixelfx_guard.js";
import { setPaintScale } from "../../src/render/pixelfx_scale.js";

export const PX = 16; // 1 格＝16 像素（同 src/render/ground.js）
const BG = (255 << 24) | (0x26 << 16) | (0x22 << 8) | 0x1a; // 背景：暗綠灰（接近森林地面）
const SEED = 7;

/**
 * 一個 spawn 在時間 t（秒，從事件發生算起）的特效實例；stopAfter＝幾秒後被收掉（沒有＝播到完）。
 * keep＝呼叫者給的 Map：時間只會往後走的時候（footprint）把實例留著接著播，不用每個時間點從頭重建（有些擴充特效建立一次要一兩秒）。
 */
function fxAt(modules, s, t, keep) {
  let run = keep?.get(s);
  if (!run) {
    const { actor, ...opts } = s.opts; // 身體精靈：錄製用的是假精靈，這裡不給 → 特效庫畫自己的替身
    run = { fx: createFxFor(s.name, modules.get(s.name), { seed: SEED, ...opts }), now: 0 };
    if (s.extra.skip > 0) run.fx.update(s.extra.skip);
    keep?.set(s, run);
  }
  const speed = s.extra.speed ?? 1, stop = s.stopAfter ?? Infinity;
  for (; run.now < t - 1e-9; run.now += 1 / 60) {
    if (run.now >= stop) run.fx.stop();
    run.fx.update((1 / 60) * speed);
  }
  return run.fx;
}

/** 把一批 spawn 在時間 t 的樣子畫進 frame（view＝畫面左上角的世界像素座標）。keep：見 fxAt。 */
function drawAt(modules, spawns, t, frame, view, keep) {
  clearFrame(frame);
  for (const layer of ["back", "front"]) for (const s of spawns) {
    if ((s.extra.layer ?? "front") !== layer) continue;
    const fx = fxAt(modules, s, t, keep);
    if (fx.done()) continue;
    fx.options.x = Math.round(s.x - view.x);
    fx.options.y = Math.round(s.y - view.y);
    const k = s.extra.scale ?? 1, ky = s.extra.scaleY ?? k;
    if (k !== 1 || ky !== 1) setPaintScale(k, ky, s.extra.band ?? 0);
    fx.draw(frame);
    setPaintScale(1);
  }
}

/** 一批 spawn 會播多久（秒；最長 cap 秒）：一次性的看長度÷速度，被收掉的加上淡出 0.3 秒。 */
export function spanOf(modules, spawns, cap = 1.6) {
  let span = 0.3;
  for (const s of spawns) {
    const meta = modules.get(s.name).meta ?? {}, speed = s.extra.speed ?? 1;
    const natural = meta.loop ? Infinity : ((meta.duration ?? 1) - (s.extra.skip ?? 0)) / speed;
    span = Math.max(span, Math.min(natural, (s.stopAfter ?? Infinity) + 0.3, cap));
  }
  return span;
}

// ---------- 框線（直接點在 RGBA 上） ----------

function plot(img, x, y, c) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const i = (y * img.w + x) * 4;
  img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
}
function line(img, x0, y0, x1, y1, c, dash = 0) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let i = 0; i <= n; i++) if (!dash || Math.floor(i / dash) % 2 === 0) plot(img, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
}
function arc(img, cx, cy, r, a0, a1, c) {
  const n = Math.max(8, Math.ceil(r * Math.abs(a1 - a0)));
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; plot(img, cx + Math.cos(a) * r, cy + Math.sin(a) * r, c); }
}

/** 判定形狀的框線（格座標的形狀 → 這一格畫面裡的像素）。形狀同 src/sim/areas.js：circle／ring／arc／rect。 */
export function outline(img, shape, view, ox, c = [255, 255, 255]) {
  const X = (x) => x * PX - view.x + ox, Y = (y) => y * PX - view.y;
  const s = shape, cx = X(s.x), cy = Y(s.y);
  if (s.kind === "circle" || s.kind === "ring") { arc(img, cx, cy, s.r * PX, 0, Math.PI * 2, c); if (s.inner) arc(img, cx, cy, s.inner * PX, 0, Math.PI * 2, c); }
  else if (s.kind === "arc") {
    const a0 = s.dir - s.halfArc, a1 = s.dir + s.halfArc, r = s.r * PX;
    arc(img, cx, cy, r, a0, a1, c);
    if (s.halfArc < Math.PI - 0.01) { line(img, cx, cy, cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, c); line(img, cx, cy, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, c); }
  } else if (s.kind === "rect") {
    const dx = Math.cos(s.dir), dy = Math.sin(s.dir), off = (s.offset ?? 0) * PX, hl = (s.length * PX) / 2, hw = (s.width * PX) / 2;
    const mx = cx + dx * off, my = cy + dy * off;
    const pts = [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([l, w]) => [mx + dx * l - dy * w, my + dy * l + dx * w]);
    pts.forEach((p, i) => { const q = pts[(i + 1) % 4]; line(img, p[0], p[1], q[0], q[1], c); });
  }
}

/** 英雄的位置：青色小菱形＋一小段面向。 */
function heroMark(img, hero, view, ox) {
  const x = hero.x * PX - view.x + ox, y = hero.y * PX - view.y, c = [90, 230, 255];
  for (const [a, b] of [[[0, -4], [4, 0]], [[4, 0], [0, 4]], [[0, 4], [-4, 0]], [[-4, 0], [0, -4]]]) line(img, x + a[0], y + a[1], x + b[0], y + b[1], c);
  if (hero.dir !== undefined) line(img, x + Math.cos(hero.dir) * 6, y + Math.sin(hero.dir) * 6, x + Math.cos(hero.dir) * 14, y + Math.sin(hero.dir) * 14, c, 2);
}

/** 形狀外框上的點（格座標），算畫面範圍用。 */
function edgePoints(s) {
  if (s.kind === "rect") {
    const dx = Math.cos(s.dir), dy = Math.sin(s.dir), off = s.offset ?? 0;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([l, w]) => [s.x + dx * (off + (l * s.length) / 2) - (dy * w * s.width) / 2, s.y + dy * (off + (l * s.length) / 2) + (dx * w * s.width) / 2]);
  }
  const half = s.kind === "arc" ? s.halfArc : Math.PI, dir = s.dir ?? 0, pts = s.kind === "arc" ? [[s.x, s.y]] : [];
  for (let i = 0; i <= 24; i++) { const a = dir - half + (half * 2 * i) / 24; pts.push([s.x + Math.cos(a) * s.r, s.y + Math.sin(a) * s.r]); }
  return pts;
}

/** 這些形狀與英雄都放得進去的畫面（世界像素；四周留 pad 格，至少 minW×minH 像素）。 */
export function viewFor(shapes, hero, { pad = 4, minW = 256, minH = 224 } = {}) {
  let x0 = hero.x, x1 = hero.x, y0 = hero.y, y1 = hero.y;
  for (const s of shapes) for (const [x, y] of edgePoints(s)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = Math.max(minW, Math.ceil((x1 - x0 + pad * 2) * PX)), h = Math.max(minH, Math.ceil((y1 - y0 + pad * 2) * PX));
  return { x: Math.round(((x0 + x1) / 2) * PX - w / 2), y: Math.round(((y0 + y1) / 2) * PX - h / 2), w, h };
}

/**
 * 畫一張連續圖。spawns＝錄製器的 raw（可帶 stopAfter）；shapes＝判定形狀（格座標）；hero＝{ x, y, dir }；frames＝幾個時間點。
 * 回傳 { img: { w, h, data }, cell: { w, h }, times: [...秒], span }：橫向 frames＋1 格，最後一格是整段時間疊起來的範圍。
 */
export function renderStrip(modules, spawns, { shapes = [], hero, frames = 6, view = viewFor(shapes, hero) } = {}) {
  const span = spanOf(modules, spawns);
  const times = Array.from({ length: frames }, (_, i) => Math.round((0.04 + ((span - 0.06) * i) / (frames - 1)) * 1000) / 1000);
  const img = { w: view.w * (frames + 1), h: view.h, data: new Uint8ClampedArray(view.w * (frames + 1) * view.h * 4) };
  const frame = createFrame(view.w, view.h), cellBytes = new Uint8ClampedArray(view.w * view.h * 4);
  const union = new Uint8ClampedArray(view.w * view.h * 4);
  composite(clearFrame(frame), union, BG);
  const blit = (bytes, col) => { for (let y = 0; y < view.h; y++) img.data.set(bytes.subarray(y * view.w * 4, (y + 1) * view.w * 4), (y * img.w + col * view.w) * 4); };
  const luma = (b, i) => b[i] * 0.3 + b[i + 1] * 0.59 + b[i + 2] * 0.11;
  // 疊起來的那一格：每 1/30 秒畫一次，每個像素留最亮的
  for (let t = 1 / 60; t <= span + 1e-9; t += 1 / 30) {
    drawAt(modules, spawns, t, frame, view);
    composite(frame, cellBytes, BG);
    for (let i = 0; i < union.length; i += 4) if (luma(cellBytes, i) > luma(union, i)) { union[i] = cellBytes[i]; union[i + 1] = cellBytes[i + 1]; union[i + 2] = cellBytes[i + 2]; union[i + 3] = 255; }
  }
  times.forEach((t, col) => { drawAt(modules, spawns, t, frame, view); composite(frame, cellBytes, BG); blit(cellBytes, col); });
  blit(union, frames);
  for (let col = 0; col <= frames; col++) {
    for (const s of shapes) outline(img, s, view, col * view.w);
    if (hero) heroMark(img, hero, view, col * view.w);
    if (col) for (let y = 0; y < view.h; y++) plot(img, col * view.w, y, col === frames ? [120, 120, 120] : [52, 48, 44]);
  }
  return { img, cell: { w: view.w, h: view.h }, times, span: Math.round(span * 1000) / 1000 };
}

/** 一批 spawn 整段時間畫到的範圍（相對 origin 的像素：{ left, right, up, down }；沒畫到東西＝null）。 */
export function footprint(modules, spawns, origin, size = 640) {
  const view = { x: Math.round(origin.x - size / 2), y: Math.round(origin.y - size / 2), w: size, h: size }, frame = createFrame(size, size);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const keep = new Map();
  for (let t = 1 / 60; t <= spanOf(modules, spawns, 3) + 1e-9; t += 1 / 30) {
    drawAt(modules, spawns, t, frame, view, keep);
    for (let i = 0; i < frame.color.length; i++) if (frame.color[i] >>> 24) { const x = i % size, y = (i / size) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return x1 < 0 ? null : { left: size / 2 - x0, right: x1 - size / 2, up: size / 2 - y0, down: y1 - size / 2 };
}

/** RGBA → PNG 檔。 */
export function writePng(file, { w, h, data }) {
  const chunk = (type, body) => { const head = Buffer.alloc(8); head.writeUInt32BE(body.length, 0); head.write(type, 4, "latin1"); const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), body])) >>> 0, 0); return Buffer.concat([head, body, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const rows = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(data.buffer, data.byteOffset + y * w * 4, w * 4).copy(rows, y * (w * 4 + 1) + 1);
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
}
