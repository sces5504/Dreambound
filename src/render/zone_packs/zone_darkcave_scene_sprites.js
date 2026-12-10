// 礦潮穴（Zone_DarkCave，主題 "darkcave"）的共用色盤與 HD-2D 景物立牌的像素圖：石筍、礦晶簇、濕石岩塊、穴菇叢、礦架、鐵籠、塌陷的礦井口、岩柱、木梯、量測擺件的穴菇（paintCaveGrowth），以及舊畫面也用的採掘棚、黃銅秤。
// 呼叫者：zone_darkcave_scene.js（新畫面：照擺放資料或補滿時挑一格）；zone_darkcave.js（舊畫面的地面主題：色盤、採掘棚、黃銅秤從這裡拿）。node 裡可以跑（只用 PixelBuffer）。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「src/render/zone_packs/zone_darkcave_scene_sprites.js」。

import { PixelBuffer, mix, hash2 } from "../pixel.js";

export const OUTLINE = "#0a0d14";
/** 濕石（暗 → 亮）。 */
export const ROCK = ["#0f141c", "#18202b", "#222c3a", "#2e3c4a", "#3e5160", "#6b8a8b"];
/** 淺礦脈（金）。 */
export const ORE = ["#8a7044", "#b89a5e", "#d7b779", "#f4e2b0"];
export const WOOD = ["#2a1f18", "#46342a", "#6a503c", "#8a6c50"];
export const IRON = ["#23272e", "#3b424b", "#5c656e", "#8a949c"];
/** 青色礦晶。 */
export const CRYSTAL = ["#1c3a44", "#2f6a74", "#5fb4ba", "#a8ecea"];
/** 礦晶的幾種顏色（4 階由暗到亮）：照規格包物件的名字挑（CrystalBlue／Purple／White／Obsidian／Metal／Mineral）。 */
export const CRYSTAL_PALS = {
  blue: CRYSTAL,
  purple: ["#2a1f44", "#4a3a78", "#8a72c0", "#cfc0f0"],
  white: ["#33414a", "#6d8590", "#b4ccd2", "#eef8f8"],
  obsidian: ["#0c0c14", "#1c1a2a", "#3a3650", "#7a7698"],
  metal: ["#2a2a2e", "#4e4c50", "#8a847a", "#cfc4a8"],
  mineral: ORE,
};
/** scenery_kit.js 用的礦潮穴石色（岩石、立石、柱子）：裂紋是淡淡的礦脈色。 */
export const DC_KIT = { pal: ROCK, accent: "#7a6a48", outline: OUTLINE, wood: ["#160f0c", ...WOOD, "#a88a6a"] };

/** 實心多邊形（掃描線）。 */
export function poly(b, pts, color, shade = null) {
  const ys = pts.map((q) => q[1]);
  const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  for (let y = y0; y <= y1; y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      if ((ay <= y + 0.5 && by > y + 0.5) || (by <= y + 0.5 && ay > y + 0.5)) xs.push(ax + ((y + 0.5 - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) b.set(x, y, shade ? shade(x, y) : color);
  }
}

/** 採掘棚：木樑撐起的棚頂、掛一盞銅燈、靠著鎬與木箱。p.w×p.h 格。（舊畫面的地標；新畫面起點房也用） */
export function paintMineShed(p) {
  const w = Math.round(p.w * 16), d = Math.round(p.h * 16), tall = 34;
  const b = new PixelBuffer(w + 8, tall + d + 6);
  const x0 = 4, ground = tall + d + 2;
  // 支柱
  for (const x of [x0 + 2, x0 + w - 5, x0 + Math.round(w / 2) - 1]) b.rect(x, 10, 3, ground - 10, WOOD[1]);
  // 棚頂（斜木板）
  for (let y = 4; y < 14; y++) for (let x = x0 - 2 + (14 - y) * 0.3; x < x0 + w + 2 - (14 - y) * 0.3; x++) b.set(x, y, (Math.floor(x / 5) + y) % 5 === 0 ? WOOD[0] : y < 7 ? WOOD[3] : WOOD[2]);
  b.line(x0 - 2, 14, x0 + w + 2, 14, WOOD[0], 1);
  // 地板與木箱、鎬
  // 棚下的木板地（橫向木板、縫隙較暗）
  for (let y = ground - d + 4; y < ground - 1; y++) for (let x = x0 + 1; x < x0 + w - 1; x++) b.set(x, y, y % 4 === 0 ? WOOD[1] : (x + y * 3) % 23 === 0 ? WOOD[1] : mix(WOOD[2], ROCK[3], 0.35));
  b.rect(x0, ground - d + 2, w, 2, WOOD[0]);
  b.rect(x0 + 6, ground - 12, 10, 9, WOOD[2]); b.line(x0 + 6, ground - 12, x0 + 16, ground - 3, WOOD[0], 1);
  b.line(x0 + w - 14, ground - 4, x0 + w - 8, ground - 20, WOOD[3], 1); b.line(x0 + w - 12, ground - 20, x0 + w - 4, ground - 18, IRON[3], 1);
  // 銅燈
  const lx = x0 + Math.round(w / 2);
  b.line(lx, 14, lx, 18, IRON[1]); b.rect(lx - 2, 18, 5, 5, ORE[1]); b.rect(lx - 1, 19, 3, 3, ORE[3]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: ground, lights: [{ x: lx, y: 20, r: 3, c: [255, 220, 150] }] };
}

/** 黃銅秤（商人房）：木箱上的雙盤秤。（舊畫面的地標；新畫面商人房也用） */
export function paintBrassScale(p) {
  const w = Math.round(p.w * 16);
  const b = new PixelBuffer(w + 20, 46);
  const cx = (w + 20) / 2, ground = 42;
  b.rect(cx - w / 2, ground - 12, w, 12, WOOD[2]); b.rect(cx - w / 2, ground - 12, w, 2, WOOD[3]); b.line(cx - w / 2, ground - 6, cx + w / 2, ground - 6, WOOD[0], 1);
  b.rect(cx - 1, ground - 32, 3, 20, ORE[1]); // 立柱
  b.line(cx - 14, ground - 31, cx + 14, ground - 29, ORE[2], 1); // 橫樑（微傾）
  for (const [x, y] of [[cx - 14, ground - 31], [cx + 14, ground - 29]]) {
    b.line(x, y, x - 3, y + 8, ORE[0], 1); b.line(x, y, x + 3, y + 8, ORE[0], 1);
    b.ellipse(x, y + 9, 5, 1.6, ORE[2], (dx, dy) => (dy < 0 ? ORE[3] : ORE[1]));
  }
  b.ellipse(cx + 14, ground - 21, 2, 1.5, ORE[3]); // 秤盤上的金塊
  b.set(cx, ground - 33, ORE[3]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: ground, lights: [{ x: cx, y: ground - 30, r: 3, c: [255, 220, 150] }] };
}

// ───────────── 以下只給新畫面（HD-2D 的景物立牌） ─────────────
// #40 重做（第五輪決定 27：立牌不要敷衍）：石筍有一圈一圈的滴水環、濕亮的流痕、上端偏白的方解石；礦晶分三個面＋中間的稜、尖端最亮；
// 岩石是礦潮穴自己的有稜角的濕石（頂面、受光面、背光面、岩層紋、偶爾一條礦脈）；洞窟的植物＝灰藍的穴菇叢（不發光；這一區不用別區的樹）。

/** 石筍與岩柱的石色（暗 → 亮）：下面是濕石（ROCK），上端偏白的方解石（規格色盤 #6B8A8B 往骨白）。 */
const CALC = ["#121821", "#1d2631", "#2b3846", "#3f5260", "#5e7a80", "#8ea5a3", "#c3cfc7"];
const at = (ramp, i) => ramp[Math.max(0, Math.min(ramp.length - 1, i))];

/** 一根石筍畫在 b 上：底 (cx, base)、半寬 hw、高 len；一圈一圈的滴水環（環的上緣亮、下緣暗）、左邊受光、一條濕亮的流痕、上端偏白。 */
function cone(b, cx, base, hw, len, v) {
  const tipX = cx + (hash2(v, 3, 81) - 0.5) * hw * 0.6, streak = 0.22 + hash2(v, 5, 81) * 0.12;
  // 滴水環：間距不一（7–12 像素），只有一部分凸出來；環的位置從尖端往下算
  const rings = new Set();
  for (let y = 4 + Math.floor(hash2(v, 6, 81) * 4); y < len - 2; y += 7 + Math.floor(hash2(y, v, 81) * 6)) rings.add(y);
  for (let y = 0; y < len; y++) {
    const k = (y + 1) / len, fromTip = y;
    const ring = rings.has(fromTip) ? 1 : rings.has(fromTip - 1) ? 2 : rings.has(fromTip + 1) ? 3 : 0; // 1＝環的上緣、2＝環下、3＝環上一列
    const half = hw * Math.pow(k, 0.8) + 0.4 + (ring === 1 || ring === 2 ? 0.7 * Math.min(1, k * 2) : 0) + Math.sin(y * 0.5 + v) * 0.25, x0 = tipX + (cx - tipX) * k;
    const lift = k < 0.22 ? 1 : 0; // 尖端偏白（方解石）
    for (let x = Math.floor(x0 - half); x <= Math.ceil(x0 + half); x++) {
      const u = (x + 0.5 - (x0 - half)) / (half * 2 || 1);
      if (u < 0 || u > 1) continue;
      let t = u < 0.16 ? 4 : u < 0.4 ? 3 : u < 0.76 ? 2 : 1;
      if (ring === 1 && u < 0.55) t += 1; else if (ring === 2 && u > 0.35) t -= 1; // 環的上緣受光（只在受光那一半）、環下的影
      if (Math.abs(u - streak) < 0.07 && hash2(v, y >> 2, 82) > 0.4) t = Math.max(t, 4); // 濕亮的流痕
      if (k > 0.88) t -= 1; // 根部潮濕、暗
      if (hash2(x, y, v + 9) > 0.97) t += 1; // 細小的晶點
      b.set(x, base - len + y, at(CALC, t + lift));
    }
  }
  b.set(Math.round(tipX), base - len, CALC[5]);
}

/** 石筍：寬的畫成一叢（主峰＋兩三根矮的＋根部的小石瘤），窄的一根；腳下一小灘積水。w、h＝格的像素。 */
export function paintStalagmite(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, cx = 1 + w / 2;
  const n = w >= 28 ? 3 : w >= 18 && h < w * 2.6 ? 2 : 1;
  b.ellipse(cx, base - 0.5, w * 0.5, Math.max(1.6, w * 0.07), CALC[1], (dx) => (dx < -0.5 ? CALC[2] : CALC[1])); // 積水／根部的影
  if (hash2(variant, 9, 80) > 0.4) b.set(Math.round(cx - w * 0.3), base - 1, CALC[5]); // 水面的反光
  const parts = n === 1 ? [[0, 1, 1]] : n === 2 ? [[-0.2, 0.96, 0.62], [0.26, 0.6, 0.42]] : [[0.02, 1, 0.42], [-0.3, 0.58, 0.3], [0.31, 0.72, 0.33]];
  parts.sort((p, q) => q[1] - p[1]);
  parts.forEach(([o, hk, wk], i) => cone(b, cx + o * w, base - 1, Math.max(2, (w / 2) * wk * (n === 1 ? 0.92 : 1.2)), Math.round((h - 2) * hk), variant * 3 + i));
  for (let i = 0; i < 2; i++) if (hash2(variant, i, 79) > 0.3) cone(b, cx + (i ? 0.38 : -0.4) * w, base - 1, Math.max(1.5, w * 0.08), Math.max(3, Math.round(h * 0.14)), variant * 7 + i + 20); // 根部的小石瘤
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 礦晶簇：濕石座上長出幾根晶柱（三個面：左亮、中、右暗；中間一條亮稜、尖端最亮），座上散幾片碎晶。w、h＝格的像素。 */
export function paintCrystal(w, h, variant, pal) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, cx = 1 + w / 2;
  const seat = Math.max(3, Math.round(h * 0.18)), tip = mix(pal[3], "#ffffff", 0.45);
  b.ellipse(cx, base - seat / 2, w * 0.5, seat / 2 + 0.5, ROCK[3], (dx, dy) => (dy < -0.35 ? ROCK[4] : dx > 0.45 ? ROCK[1] : hash2(Math.round(dx * 9), Math.round(dy * 5), variant) > 0.8 ? ROCK[1] : ROCK[2]));
  const n = w >= 26 ? 5 : w >= 16 ? 4 : 3, spikes = [];
  for (let i = 0; i < n; i++) {
    const o = (i / (n - 1) - 0.5) * 1.5 + (hash2(i, variant, 82) - 0.5) * 0.25;
    const len = (h - seat * 0.5) * (1 - Math.abs(o) * 0.5) * (0.75 + hash2(variant, i, 83) * 0.25);
    spikes.push({ o, len, hw: Math.max(1.6, (w / n) * 0.58 * (1 - Math.abs(o) * 0.25)), lean: o * w * 0.2 });
  }
  spikes.sort((p, q) => Math.abs(q.o) - Math.abs(p.o)); // 旁邊的先畫、中間的蓋上去
  for (const s of spikes) {
    const bx = cx + s.o * w * 0.32, by = base - seat * 0.6, tx = bx + s.lean, ty = by - s.len;
    poly(b, [[bx - s.hw, by], [bx + s.hw, by], [tx + s.hw * 0.55, ty + s.hw * 1.1], [tx, ty], [tx - s.hw * 0.55, ty + s.hw * 1.1]], pal[2], (x, y) => {
      const f = (by - y) / Math.max(1, s.len), mid = bx + (tx - bx) * f; // f＝0 根部、1 尖端
      if (Math.abs(x + 0.5 - mid) < 0.6) return f > 0.7 ? tip : pal[3]; // 中間的稜
      if (x < mid) return f > 0.55 && x > mid - s.hw * 0.5 ? tip : pal[3];
      return x > mid + s.hw * 0.45 ? pal[1] : f < 0.25 ? pal[1] : pal[2];
    });
    b.set(Math.round(tx), Math.round(ty), tip);
  }
  for (let i = 0; i < 4; i++) if (hash2(i, variant, 84) > 0.4) { // 座上的碎晶（兩像素的小斜片）
    const x = Math.round(cx + (hash2(variant, i, 85) - 0.5) * w * 0.85), y = base - 1 - Math.floor(hash2(i, variant, 86) * 2);
    b.set(x, y, pal[2]); b.set(x, y - 1, pal[3]);
  }
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 礦潮穴的濕石（有稜角的岩塊）：頂面、受光的左前面、背光的右面三種明暗，橫的岩層紋、細裂、濕亮點，偶爾一條淺金礦脈。w、h＝格的像素。 */
export function paintCaveRock(w, h, variant) {
  const TOP = mix(ROCK[4], ROCK[5], 0.3); // 頂面（受頂上的光）
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, y0 = 1, cx = x0 + w / 2;
  const n = 9, pts = [];
  for (let i = 0; i < n; i++) { // 上半圈有稜角、底邊幾乎平
    const a = Math.PI + (i / (n - 1)) * Math.PI, j = 0.78 + hash2(i, variant, 71) * 0.22;
    pts.push([cx + Math.cos(a) * (w / 2) * (i === 0 || i === n - 1 ? 1 : j), y0 + h - 1 + Math.sin(a) * (h - 1) * (i === 0 || i === n - 1 ? 0.15 : j)]);
  }
  pts.push([x0 + w - 1 - w * 0.08, y0 + h], [x0 + w * 0.08, y0 + h]);
  const ridge = (x) => y0 + h * (0.3 + 0.12 * Math.sin((x - x0) * 0.21 + variant)) + (hash2(x >> 2, 1, variant) - 0.5) * 2; // 頂面與正面的交界
  const split = cx + (hash2(variant, 2, 72) - 0.3) * w * 0.25; // 受光面與背光面的交界
  const vein = hash2(variant, 3, 72) > 0.45 ? { y: y0 + h * (0.5 + hash2(variant, 4, 72) * 0.25), s: (hash2(variant, 5, 72) - 0.5) * 0.6 } : null;
  poly(b, pts, ROCK[3], (x, y) => {
    const top = y < ridge(x), fine = hash2(x, y, variant + 3);
    if (top) return fine > 0.95 ? ROCK[5] : hash2(x >> 2, y >> 1, variant) > 0.75 ? ROCK[4] : TOP;
    if (vein && Math.abs(y - (vein.y + (x - cx) * vein.s)) < 0.6 && hash2(x >> 2, 0, variant + 6) > 0.25) return fine > 0.5 ? ORE[2] : ORE[1];
    const lit = x < split + (y - ridge(x)) * 0.25, strata = (Math.floor((y - y0) / 4) + (hash2(x >> 3, (y - y0) >> 2, variant) > 0.75 ? 1 : 0)) % 3 === 0;
    let t = lit ? 3 : 1;
    if (strata) t -= 1;
    if (y > y0 + h - 3) t = Math.min(t, 1); // 根部的影
    if (fine > 0.985) t += 2; // 濕亮點
    return at(ROCK, t);
  });
  for (let x = Math.floor(x0 + 1); x < x0 + w - 1; x++) { const y = Math.round(ridge(x)); if (b.get(x, y) && b.get(x, y - 1)) b.set(x, y, x < split ? ROCK[5] : ROCK[3]); } // 稜線受光
  if (hash2(variant, 7, 72) > 0.3) { let x = cx + (hash2(variant, 8, 72) - 0.5) * w * 0.4, y = ridge(Math.round(x)) + 2; for (let i = 0; i < h * 0.4; i++) { x += hash2(i, variant, 73) > 0.5 ? 1 : 0; y += 1; if (b.get(Math.round(x), Math.round(y))) b.set(Math.round(x), Math.round(y), ROCK[0]); } } // 一道細裂
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: y0 + h };
}

/** 穴菇的顏色：菌蓋（暗 → 亮）、菌柄。灰藍、不發光（洞窟裡自己長的植物）。 */
const CAP = ["#1b2a32", "#2a4048", "#41646a", "#6f9a96", "#a9c6bc"];
const STEM = ["#2c3a40", "#4a5e60", "#6d8482"];
/** 穴菇叢（礦潮穴自己的植物）：三到五朵高矮不一的菇，圓的菌蓋（上面亮、邊緣一圈淺色、幾個斑點）、底下暗的菌褶、細的菌柄。w、h＝格的像素。 */
export function paintFungus(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, n = w >= 20 ? 5 : w >= 13 ? 4 : 3, caps = [];
  for (let i = 0; i < n; i++) {
    const o = n === 1 ? 0.5 : (i + 0.5) / n + (hash2(i, variant, 61) - 0.5) * 0.12, tall = (0.4 + hash2(variant, i, 62) * 0.45) * (i === Math.floor(n / 2) ? 1 : 0.8);
    const r = Math.max(2.2, (w / n) * (0.6 + hash2(i, variant, 63) * 0.35) + 0.8);
    caps.push({ x: Math.min(w - r, Math.max(1 + r + 0.5, 1 + w * o)), top: Math.max(1, base - (h - 3) * tall), r });
  }
  caps.sort((p, q) => p.top - q.top); // 高的（後面的）先畫
  for (const c of caps) {
    for (let y = Math.round(c.top + c.r * 0.6); y < base; y++) { b.set(Math.round(c.x) - 1, y, STEM[1]); b.set(Math.round(c.x), y, STEM[2]); if (c.r > 3) b.set(Math.round(c.x) + 1, y, STEM[0]); } // 菌柄
    const ry = Math.max(2, c.r * 0.8), cy = c.top + ry; // 圓頂：中心在 cy、只畫上半
    for (let x = Math.floor(c.x - c.r - 1); x <= Math.ceil(c.x + c.r); x++) { const dx = (x + 0.5 - c.x) / (c.r + 0.6); if (Math.abs(dx) <= 1) { b.set(x, Math.round(cy), CAP[0]); b.set(x, Math.round(cy) + 1, Math.abs(dx) < 0.7 ? CAP[0] : null); } } // 菌褶（蓋子底下的暗面）
    for (let y = Math.floor(c.top); y < Math.round(cy); y++) for (let x = Math.floor(c.x - c.r - 1); x <= Math.ceil(c.x + c.r); x++) {
      const dx = (x + 0.5 - c.x) / c.r, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      const l = -dx * 0.7 - dy * 0.7;
      b.set(x, y, dy > -0.22 ? (dx < -0.3 ? CAP[3] : CAP[1]) : l > 0.75 ? CAP[4] : l > 0.35 ? CAP[3] : dx > 0.5 ? CAP[1] : CAP[2]); // 邊緣一圈、受光的左上
    }
    for (let k = 0; k < 2; k++) if (c.r > 3 && hash2(k, Math.round(c.x), variant + 64) > 0.4) b.set(Math.round(c.x + (k ? 0.35 : -0.15) * c.r), Math.round(c.top + ry * 0.45), CAP[4]); // 斑點
  }
  b.ellipse(1 + w / 2, base - 0.5, w * 0.48, 1.2, ROCK[1]); // 根部的影
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(1 + w / 2), ay: base + 1 };
}

/** 礦架（規格包那幾座高架子）：直木板的背板、木紋的直柱與隔板、角上的鐵片與釘；每層放礦石塊（帶淺金礦脈或晶點）、木箱、小油燈、金塊。w、h＝格的像素。 */
export function paintOreRack(w, h, variant) {
  const d = Math.max(2, Math.round(w * 0.12)); // 架子的深度（第六輪：右邊的側板＋上面的頂板往右上斜出去，看得出是一個箱子、不是一塊板子）
  const b = new PixelBuffer(w + 2 + d, h + 2 + d), x0 = 1, base = h + d, top = 1 + d;
  const post = Math.max(2, Math.round(w * 0.1)), levels = Math.max(3, Math.min(5, Math.round(h / 18)));
  // 背板：直的木板（每 5 像素一塊、縫暗、偶爾一塊顏色不一樣）
  for (let y = top + 2; y < base; y++) for (let x = x0 + post; x < x0 + w - post; x++) {
    const plank = Math.floor((x - x0) / 5), seam = (x - x0) % 5 === 0;
    b.set(x, y, seam ? "#100c0a" : hash2(plank, variant, 85) > 0.7 ? mix(WOOD[0], WOOD[1], 0.5) : (y + plank * 3) % 11 === 0 ? "#100c0a" : WOOD[0]);
  }
  // 隔板與上面的東西
  for (let i = 0; i < levels; i++) {
    const y = Math.round(top + 3 + ((base - top - 4) * (i + 1)) / levels), room = Math.round((base - top) / levels) - 3;
    let x = x0 + post + 1;
    while (x < x0 + w - post - 3) {
      const kind = hash2(i, x, variant + 86), sw = 3 + Math.floor(hash2(x, i, variant + 87) * 4);
      const sh = Math.min(room, 2 + Math.floor(hash2(i, x, variant + 88) * 5));
      if (kind < 0.45) { // 礦石塊：濕石，一半帶礦
        b.ellipse(x + sw / 2, y - sh / 2, sw / 2, sh / 2, ROCK[3], (dx, dy) => (dx + dy < -0.5 ? ROCK[5] : dx + dy < 0.3 ? ROCK[4] : ROCK[2]));
        if (hash2(x, i, variant + 89) > 0.5) b.set(Math.round(x + sw / 2), Math.round(y - sh / 2), hash2(i, x, 90) > 0.5 ? ORE[2] : CRYSTAL[2]);
      } else if (kind < 0.7) { b.rect(x, y - sh, sw, sh, WOOD[2]); b.rect(x, y - sh, sw, 1, WOOD[3]); if (sh > 3) b.line(x, y - sh + 1, x + sw - 1, y - 1, WOOD[1], 1); } // 木箱（一道斜撐）
      else if (kind < 0.8) { b.rect(x, y - 4, 3, 4, IRON[1]); b.set(x + 1, y - 3, ORE[3]); b.set(x + 1, y - 2, ORE[2]); b.set(x + 1, y - 5, IRON[2]); } // 小油燈
      else if (kind < 0.9) { b.set(x + 1, y - 1, ORE[2]); b.set(x + 2, y - 1, ORE[1]); b.set(x + 1, y - 2, ORE[3]); } // 金塊
      x += sw + 1;
    }
    for (let xx = x0; xx < x0 + w; xx++) { b.set(xx, y, (xx * 7 + i) % 13 === 0 ? WOOD[2] : WOOD[3]); b.set(xx, y + 1, WOOD[1]); } // 隔板（受光的上緣）
  }
  // 兩根直柱（木紋）、頂樑、角上的鐵片與釘
  for (const px of [x0, x0 + w - post]) for (let x = 0; x < post; x++) for (let y = top; y < base + 1; y++) b.set(px + x, y, x === 0 ? WOOD[3] : x === post - 1 ? WOOD[0] : (y + x * 4 + px) % 7 === 0 ? WOOD[1] : WOOD[2]);
  for (let x = x0 - 1; x < x0 + w + 1; x++) { b.set(x, top, WOOD[3]); b.set(x, top + 1, WOOD[2]); b.set(x, top + 2, WOOD[1]); }
  for (const px of [x0, x0 + w - post]) for (const py of [top + 1, base - 3]) { for (let x = 0; x < post; x++) b.set(px + x, py + 1, IRON[2]); b.set(px + Math.floor(post / 2), py + 1, IRON[3]); }
  const R = x0 + w; // 側板（背光、暗）與頂板（受光、亮）：往右上斜 d 像素
  poly(b, [[R, top], [R + d, top - d], [R + d, base - d], [R, base + 1]], WOOD[1], (x, y) => ((y + Math.round((x - R) * 1)) % 9 === 0 ? WOOD[0] : x === R ? "#100c0a" : WOOD[1]));
  poly(b, [[x0 - 1, top], [R, top], [R + d, top - d], [x0 - 1 + d, top - d]], WOOD[3], (x, y) => ((x + (top - y)) % 6 === 0 ? WOOD[2] : WOOD[3]));
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 鐵籠（礦工關東西的籠子）：木頭底座、四角的粗柱（鉚釘）、一排鐵條（帶鏽）、頂框與頂面的格子；有的門半開，關著的掛一個鎖、頂上一段鐵鏈。w、h＝格的像素。 */
export function paintCage(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, top = 1;
  const depth = Math.max(3, Math.round(h * 0.22)); // 微俯視看到的頂面深度
  const front = top + depth, back = x0 + 2, BAR = 5, plinth = Math.max(2, Math.round(h * 0.1));
  const rust = (x, y) => (hash2(x, y, variant + 98) > 0.88 ? "#5a3a2a" : null);
  // 籠裡（暗）＋地上的稻草
  for (let y = front; y < base - plinth; y++) for (let x = x0 + 1; x < x0 + w - 1; x++) b.set(x, y, y > base - plinth - 3 && hash2(x, y, variant + 94) > 0.55 ? WOOD[1] : "#0d1015");
  // 後面那排鐵條（暗、往上錯開一點：看得出籠子有深度）
  for (let x = back + 2; x < x0 + w - 1; x += BAR) for (let y = top + 1; y < base - plinth - 1; y++) b.set(x, y, IRON[1]);
  // 頂面：一圈鐵框＋中間的格子
  for (let x = x0; x < x0 + w; x++) { b.set(x, top, IRON[3]); b.set(x, front, IRON[3]); }
  for (let y = top; y <= front; y++) { b.set(x0, y, IRON[3]); b.set(x0 + w - 1, y, IRON[1]); }
  for (let x = x0 + BAR; x < x0 + w - 1; x += BAR) for (let y = top + 1; y < front; y++) b.set(x, y, IRON[2]);
  // 前面的鐵條（亮、粗一點、帶鏽）
  const open = hash2(variant, 1, 89) > 0.5, g0 = Math.round(w * 0.5), g1 = Math.round(w * 0.8);
  for (let x = x0; x < x0 + w; x += BAR) {
    if (open && x - x0 > g0 && x - x0 < g1) continue;
    for (let y = front; y < base - plinth; y++) { b.set(x, y, rust(x, y) ?? (x === x0 ? IRON[3] : IRON[2])); if (x + 1 < x0 + w) b.set(x + 1, y, IRON[1]); }
  }
  for (let x = x0; x < x0 + w; x++) b.set(x, Math.round((front + base - plinth) / 2), IRON[2]); // 中間的橫條
  for (const cx of [x0, x0 + w - 2]) for (let y = front; y < base - plinth; y += 4) b.set(cx + (cx === x0 ? 1 : 0), y, IRON[3]); // 角柱的鉚釘
  // 木頭底座
  for (let y = base - plinth; y <= base; y++) for (let x = x0; x < x0 + w; x++) b.set(x, y, y === base - plinth ? WOOD[3] : y === base ? WOOD[0] : (x + y * 3) % 8 === 0 ? WOOD[1] : WOOD[2]);
  if (open) for (let y = front; y < base - plinth; y++) b.set(Math.min(x0 + w - 2, x0 + g1 + Math.round((y - front) * 0.3)), y, IRON[3]); // 半開的門
  else { const lx = x0 + Math.round(w * 0.62), ly = Math.round((front + base - plinth) / 2); b.rect(lx, ly - 1, 3, 3, ORE[1]); b.set(lx + 1, ly, ORE[3]); } // 鎖
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 一根木柱（礦井口用）：左亮右暗的木紋、頂上一圈鐵箍與兩顆釘。 */
function timber(b, px, top, base, post, tilt, h, variant) {
  for (let y = top; y <= base; y++) for (let x = 0; x < post; x++) {
    const xx = px + x + Math.round(((base - y) / h) * tilt), grain = (y + Math.floor(hash2(x, variant, 95) * 5)) % 6 === 0;
    b.set(xx, y, x === 0 ? WOOD[3] : x === post - 1 ? WOOD[0] : grain ? WOOD[1] : hash2(x, y >> 2, variant + 96) > 0.8 ? WOOD[3] : WOOD[2]);
  }
  const band = top + 3, dx = Math.round(((base - band) / h) * tilt);
  if (band + 1 < base) for (let x = 0; x < post; x++) { b.set(px + x + dx, band, IRON[x === 0 ? 3 : 2]); b.set(px + x + dx, band + 1, IRON[1]); }
}

/**
 * 塌陷的礦井口（首領房外圍一圈；第六輪量測地形起取代斷掉的支架）：兩根粗木柱撐一根厚的橫樑（一根柱子歪了、橫樑一頭往下掉），
 * 柱子中間是黑的坑道口，下半截被崩落的岩塊堵住、岩堆往兩邊攤開到柱腳外面——看得出是嵌在岩壁裡的東西，不是立在坡上的一張貼紙。w、h＝格的像素。
 */
export function paintShaftGate(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, post = Math.max(4, Math.round(w * 0.17));
  const sag = Math.round(2 + hash2(variant, 1, 120) * 3), beam = Math.max(4, Math.round(post * 0.9)), top = 2;
  const left = x0 + Math.round(w * 0.1), right = x0 + w - Math.round(w * 0.1) - post; // 柱子往裡收一點：岩堆攤到柱腳外面
  // 坑道口：柱子之間黑的（越往裡越黑，上緣一點岩頂的灰）
  for (let y = top + beam; y < base; y++) for (let x = left + post; x < right; x++) b.set(x, y, y < top + beam + 2 ? ROCK[1] : "#06080c");
  // 柱子（右邊那根歪向裡面）＋橫樑（右邊那頭往下掉 sag 像素）
  timber(b, left, top + 1, base, post, 0, h, variant + 3);
  timber(b, right, top + sag + 1, base, post, -Math.round(1 + hash2(variant, 2, 120) * 2), h, variant + 5);
  for (let x = left - 2; x <= right + post + 1; x++) {
    const yy = top + Math.round(((x - left) / Math.max(1, right + post - left)) * sag);
    for (let y = yy; y < yy + beam; y++) b.set(x, y, y === yy ? WOOD[3] : y === yy + beam - 1 ? WOOD[0] : (x * 3 + y) % 11 === 0 ? WOOD[1] : WOOD[2]);
  }
  for (const x of [left + 1, right + post - 2]) b.set(x, top + 2 + (x > left + 2 ? sag : 0), IRON[3]); // 橫樑的釘
  // 崩落的岩堆：一堆濕石塊，從坑道口裡面攤到柱腳外面（下面大、上面小；受光的左上亮）
  const pile = Math.round(h * (0.36 + hash2(variant, 3, 120) * 0.1)), cx = x0 + w / 2;
  for (let i = 0; i < 16; i++) {
    const k = i / 15, rx = 2 + (1 - k) * w * 0.12 + hash2(i, variant, 121) * 2, ry = rx * 0.7;
    const px = cx + (hash2(variant, i, 122) - 0.5) * w * (0.95 - k * 0.5), py = base - 1 - k * pile + ry * 0.3;
    b.ellipse(px, py, rx, ry, ROCK[3], (dx, dy) => (dx + dy < -0.6 ? ROCK[5] : dx + dy < 0.1 ? ROCK[4] : dx + dy < 0.7 ? ROCK[3] : ROCK[2]));
  }
  b.ellipse(cx, base - 0.5, w * 0.5, 1.6, ROCK[1]); // 岩堆底下的影
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 高岩柱：洞頂垂下的鐘乳石跟石筍接起來的石柱（上下粗、中間細一點）：一圈一圈的流石、左亮右暗、上端偏白、偶爾一點礦脈。w、h＝格的像素。 */
export function paintRockColumn(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, cx = 1 + w / 2, ringP = 9 + Math.floor(hash2(variant, 1, 92) * 4);
  for (let y = 1; y <= base; y++) {
    const k = y / base, ry = (y + variant * 3) % ringP;
    const half = (w / 2) * (0.6 + 0.4 * Math.abs(k - 0.42) * 1.7) * 0.95 + (ry === 1 || ry === 2 ? 0.6 : 0) + Math.sin(y * 0.27 + variant) * 0.5;
    for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
      const u = (x + 0.5 - (cx - half)) / (half * 2);
      if (u < 0 || u > 1) continue;
      let t = u < 0.18 ? 4 : u < 0.42 ? 3 : u < 0.76 ? 2 : 1;
      if (ry === 1 && u < 0.55) t += 1; else if (ry === 3 && u > 0.35) t -= 1;
      if (hash2(x, y, variant + 5) > 0.97) t += 1;
      b.set(x, y, at(CALC, t + (k < 0.2 ? 1 : 0)));
    }
  }
  for (let i = 0; i < 3; i++) if (hash2(variant, i, 92) > 0.45) { const y = Math.round(base * (0.3 + i * 0.2)), x = Math.round(cx + (hash2(i, variant, 93) - 0.5) * w * 0.4); b.set(x, y, ORE[2]); b.set(x + 1, y + 1, ORE[1]); b.set(x - 1, y + 1, ORE[1]); }
  b.ellipse(cx, base - 0.5, w * 0.58, 1.8, CALC[1]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 木梯（首領房與前廳規格包的折梯）：兩根側木、一階一階的橫木，靠著岩壁。w、h＝格的像素。 */
export function paintLadder(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, x0 = 1, rail = 2, lean = Math.round(w * 0.2);
  for (let y = 1; y <= base; y++) {
    const off = Math.round(((base - y) / base) * lean);
    for (const px of [x0 + off, x0 + w - rail - lean + off]) for (let x = 0; x < rail; x++) b.set(px + x, y, x === 0 ? WOOD[3] : WOOD[1]);
    if ((base - y) % 6 === 3) for (let x = x0 + off + rail; x < x0 + w - rail - lean + off; x++) { b.set(x, y, WOOD[2]); b.set(x, y + 1, WOOD[0]); }
  }
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + (w - lean) / 2), ay: base + 1 };
}

/** 地上的小碎石（地面小物）：v＝0–2 大小，偶爾一點礦脈。 */
export function paintGravel(v) {
  const w = 4 + v * 2, h = 3 + v, b = new PixelBuffer(w + 2, h + 2);
  b.ellipse(1 + w / 2, 1 + h / 2, w / 2, h / 2, ROCK[3], (dx, dy) => (dx + dy < -0.4 ? ROCK[5] : dx + dy < 0.3 ? ROCK[4] : ROCK[2]));
  if (v === 2) b.set(1 + Math.round(w / 2), 1 + Math.round(h / 2), ORE[2]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(1 + w / 2), ay: h + 1 };
}

// ───────────── 第六輪（量測擺件）：視覺包植物在洞窟裡的畫法 ─────────────
// 視覺包的「樹」「灌木」「菇」在礦潮穴畫成洞窟自己長的東西（不是森林的圓樹冠）：高的＝巨大的穴菇（粗的白柄、寬的圓傘、傘下的菌褶），矮的＝一叢小穴菇。
// 跟上面的穴菇叢 paintFungus 同一種灰藍；傘的顏色從量測擺件的色盤 pal.leaf／pal.rim 來（plant_sprites.js tintFor 照原型偏一點，不同原型分得開）。

/** 穴菇的柄（暗 → 亮）：灰白、偏一點青。 */
const GIANT_STEM = ["#26343a", "#3f5254", "#617a78", "#8ea29c", "#b9c8c0"];

/** 一朵穴菇畫在 b 上：柄底 (cx, base)、柄高 stemH、傘半寬 r；lean＝柄頂往旁邊偏幾像素；cap＝傘的顏色（暗 → 亮 7 階＋斑點 1 色）。 */
function giantCap(b, cx, base, stemH, r, lean, v, cap) {
  const sw = Math.max(1, Math.min(r * 0.3, 1 + r * 0.22)), top = base - stemH, tx = cx + lean;
  for (let y = Math.round(top); y <= base; y++) { // 柄：往下略粗、根部一圈膨大，左亮右暗、幾道直紋
    const k = (y - top) / Math.max(1, stemH), m = cx + lean * Math.pow(1 - k, 1.7), half = sw * (0.85 + 0.25 * k) + (y > base - 3 ? (y - (base - 3)) * 0.7 : 0);
    for (let x = Math.floor(m - half); x <= Math.ceil(m + half); x++) {
      const u = (x + 0.5 - (m - half)) / (2 * half || 1);
      if (u < 0 || u > 1) continue;
      let t = u < 0.25 ? 3 : u < 0.6 ? 2 : 1;
      if ((x + v) % 4 === 0 && half > 2 && hash2(x, y >> 2, v + 51) > 0.5) t -= 1;
      if (y > base - 2) t = Math.min(t, 1);
      b.set(x, y, GIANT_STEM[Math.max(0, t)]);
    }
  }
  const ringY = Math.round(top + stemH * 0.3); // 柄上的菌環（一圈垂下來的膜）
  if (stemH > 10) for (let x = Math.round(tx - sw - 1); x <= Math.round(tx + sw + 1); x++) { b.set(x, ringY, GIANT_STEM[4]); b.set(x, ringY + 1, GIANT_STEM[1]); }
  const ry = Math.max(2, r * 0.55), cy = top + 1; // 傘：上半個橢圓（中心在柄頂上面一點）
  for (let x = Math.floor(tx - r - 1); x <= Math.ceil(tx + r + 1); x++) { // 傘下的菌褶：暗的一條、幾道淺的放射紋
    const dx = (x + 0.5 - tx) / (r + 0.5);
    if (Math.abs(dx) > 1) continue;
    b.set(x, Math.round(cy), Math.abs(dx) > 0.15 && (x + v) % 3 === 0 ? cap[2] : cap[0]);
    if (Math.abs(dx) < 0.75) b.set(x, Math.round(cy) + 1, cap[0]);
  }
  for (let y = Math.floor(cy - ry); y < Math.round(cy); y++) for (let x = Math.floor(tx - r - 1); x <= Math.ceil(tx + r + 1); x++) {
    const dx = (x + 0.5 - tx) / r, dy = (y + 0.5 - cy) / ry;
    if (dx * dx + dy * dy > 1) continue;
    const l = -dx * 0.6 - dy * 0.8 + (hash2(x >> 1, y >> 1, v + 53) - 0.5) * 0.3;
    let c = l > 0.95 ? cap[6] : l > 0.6 ? cap[5] : l > 0.25 ? cap[4] : l > -0.15 ? cap[3] : cap[2];
    if (dy > -0.25) c = dx < -0.2 ? cap[4] : cap[2]; // 傘緣一圈（往下捲）
    b.set(x, y, c);
  }
  const spots = Math.round(r / 3); // 傘上的斑點（淺）
  for (let i = 0; i < spots; i++) {
    const a = hash2(i, v, 55) * 2 - 1, dd = 0.25 + hash2(v, i, 56) * 0.5;
    const x = Math.round(tx + a * r * dd), y = Math.round(cy - ry * (0.35 + hash2(i, v, 57) * 0.4));
    if (b.get(x, y)) { b.set(x, y, cap[7]); if (r > 6) b.set(x + 1, y, cap[6]); }
  }
}

/**
 * 量測擺件在礦潮穴的畫法（plant_sprites.js 色盤的 painter）：kind＝shapeOf 的結果；w、h＝世界單位（1 單位 16 像素）；pal＝量測擺件的色盤（已照原型偏色）。
 * tree／tall＝巨大的穴菇（一朵大的＋旁邊一兩朵小的；tall 的柄長、傘窄）；shrub／fungus＝一叢高矮不一的小穴菇；其他（岩、草、花）回傳 null＝照預設畫。
 */
export function paintCaveGrowth(kind, w, h, seed, pal) {
  if (!["tree", "tall", "shrub", "fungus"].includes(kind)) return null;
  const W = Math.max(8, Math.round(w * 16)), H = Math.max(8, Math.round(h * 16));
  const b = new PixelBuffer(W + 2, H + 2), base = H, cx = 1 + W / 2;
  const cap = [pal.leaf[1], pal.leaf[2], pal.leaf[3], pal.leaf[4], pal.leaf[5], pal.rim[0], pal.rim[1], mix(pal.rim[1], "#ffffff", 0.35)];
  const parts = [];
  if (kind === "tree" || kind === "tall") {
    const tall = kind === "tall", r = Math.min(W / 2 - 1, 0.5 * W), ry = r * 0.55, s0 = hash2(seed, 2, 58) > 0.5 ? 1 : -1;
    const mainX = cx - s0 * W * (tall ? 0.12 : 0.04);
    parts.push({ x: mainX, stem: Math.max(4, H - 2 - ry), r: Math.max(3, r), lean: s0 * Math.round(W * (tall ? 0.16 : 0.08) * (0.6 + hash2(seed, 4, 58) * 0.4)) });
    if (tall) { // 高瘦的：同一個根長出第二根（矮一點、往另一邊彎），整叢撐滿量到的寬
      const rr = Math.max(2.5, r * (0.5 + hash2(seed, 5, 58) * 0.15));
      parts.push({ x: Math.min(W + 1 - rr, Math.max(1 + rr, cx + s0 * W * 0.14)), stem: Math.max(4, (H - 2 - ry) * (0.5 + hash2(seed, 6, 58) * 0.2)), r: rr, lean: s0 * Math.round(rr * 0.8) });
    }
    const side = 1 + (hash2(seed, 3, 58) > 0.5 ? 1 : 0); // 腳邊一兩朵小的（矮、傘小）
    for (let i = 0; i < side; i++) {
      const s = i ? 1 : -1, rr = Math.max(2.5, r * (0.3 + hash2(i, seed, 59) * 0.12));
      parts.push({ x: Math.min(W + 1 - rr, Math.max(1 + rr, cx + s * W * (0.3 + hash2(seed, i, 60) * 0.1))), stem: Math.max(3, H * (0.12 + hash2(i, seed, 61) * 0.12)), r: rr, lean: s * Math.round(rr * 0.3) });
    }
  } else { // 一叢小穴菇
    const n = W >= 24 ? 4 : W >= 14 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const o = (i + 0.5) / n + (hash2(i, seed, 62) - 0.5) * 0.15, rr = Math.max(2.2, (W / n) * (0.55 + hash2(seed, i, 63) * 0.3));
      const tall = (0.45 + hash2(i, seed, 64) * 0.5) * (i === Math.floor(n / 2) ? 1 : 0.75);
      parts.push({ x: Math.min(W + 1 - rr, Math.max(1 + rr, 1 + W * o)), stem: Math.max(2, (H - 2 - rr * 0.55) * tall), r: rr, lean: Math.round((o - 0.5) * rr * 0.6) });
    }
  }
  parts.sort((p, q) => q.stem - p.stem); // 高的（後面的）先畫、矮的蓋在前面
  parts.forEach((p, i) => giantCap(b, p.x, base, p.stem, p.r, p.lean, seed * 7 + i, cap));
  b.ellipse(cx, base - 0.5, W * 0.45, 1.2, ROCK[1]); // 根部的影
  b.outline(pal.outline);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}
