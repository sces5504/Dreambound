// 熔脊（Zone_LavaLand，主題 "lavaland"）的 HD-2D 景物立牌像素圖（#41；2026-12-09 照 #60／#63 的新做法重畫；第六輪加視覺包植物的畫法 paintKilnGrowth）（各項見下面的規則與細節）。
// 呼叫者：zone_lavaland_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「src/render/zone_packs/zone_lavaland_scene_sprites.js」。

import { PixelBuffer, hash2 } from "../pixel.js";
import { OUTLINE, ROCK, EMBER } from "./zone_lavaland_theme.js";

/** 燒焦的木頭（暗 → 亮）。 */
const CHAR = ["#120d0f", "#1e1618", "#2c2224", "#3d3032", "#54423f"];
/** 灰燼（積在岩頂、枝椏上緣）。 */
const ASH = ["#3e383c", "#5a5256", "#7a7074"];
/** 火棘的小葉（暗紅，暗 → 亮；不很飽和）。 */
const LEAF = ["#2e1618", "#4a1f1c", "#6b2a22", "#8a3a28"];
const WOOD = ["#2a1d18", "#45302a", "#644538", "#86604a", "#a07858"];
const IRON = ["#1e1a1c", "#342e30", "#56504e", "#7e7672"];

const at = (pal, i) => pal[Math.max(0, Math.min(pal.length - 1, i))];

/** 一道暗橙的細裂（從 (x, y) 往下彎彎地走 len 像素；只畫在已經有顏色的地方）：中間一兩個像素亮一點。 */
function crack(b, x, y, len, salt) {
  for (let i = 0; i < len; i++) {
    if (b.get(Math.round(x), Math.round(y))) b.set(Math.round(x), Math.round(y), i > len * 0.35 && i < len * 0.6 ? EMBER[2] : i % 3 === 2 ? ROCK[0] : EMBER[0]);
    y += 1;
    x += hash2(i, salt, 91) > 0.62 ? 1 : hash2(i, salt, 92) > 0.7 ? -1 : 0;
  }
}

/**
 * 炭黑的玄武岩塊（規格包的小岩石、補滿的石頭、低障礙旁的碎岩）：有稜角的輪廓、底邊幾乎平；頂面受光、積一點灰；
 * 正面分受光與背光兩面、每 4–6 像素一道直的柱狀節理（玄武岩）；大約一半有一道暗橙的細裂。w、h＝格的像素。
 */
export function paintBasaltRock(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, y0 = 1, cx = x0 + w / 2;
  const n = 11, pts = [];
  for (let i = 0; i < n; i++) { // 上半圈：方方的超橢圓（粗塊）、每個頂點往內收一點點、不規則
    const a = Math.PI + (i / (n - 1)) * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
    const r = 1 / Math.pow(Math.abs(ca) ** 3.2 + Math.abs(sa) ** 3.2, 1 / 3.2), j = i === 0 || i === n - 1 ? 1 : 0.84 + hash2(i, variant, 81) * 0.16;
    pts.push([cx + ca * r * (w / 2) * j, y0 + h - 1 + sa * r * (h - 1) * (i === 0 || i === n - 1 ? 0.1 : j)]);
  }
  pts.push([x0 + w - 1 - w * 0.05, y0 + h], [x0 + w * 0.05, y0 + h]);
  const ridge = (x) => y0 + h * (0.34 + 0.08 * Math.sin((x - x0) * 0.22 + variant * 1.7)) + (hash2(x >> 2, 2, variant) - 0.5) * 1.6; // 頂面與正面的交界
  const split = cx + (hash2(variant, 3, 82) - 0.35) * w * 0.3; // 受光面與背光面的交界
  const colW = 6 + Math.floor(hash2(variant, 4, 82) * 3);
  b.polygon(pts, ROCK[3], (x, y) => {
    const fine = hash2(x, y, variant + 5);
    if (y < ridge(x)) return fine > 0.92 ? ASH[1] : fine > 0.84 ? ASH[0] : hash2(x >> 2, y >> 1, variant) > 0.7 ? ROCK[5] : ROCK[4]; // 頂面：積灰的亮面
    const lit = x < split + (y - ridge(x)) * 0.3, layer = Math.floor((y - y0) / 6);
    const u = (x - x0 + layer * 3) % colW, joint = u === 0 && hash2(Math.floor((x - x0 + layer * 3) / colW), layer, variant + 8) > 0.3; // 柱狀節理：直的、每一層錯開、有的斷開
    let t = lit ? 3 : 1;
    if (joint) t -= 1;
    else if (lit && u === 1 && hash2(x >> 3, layer, variant + 9) > 0.4) t += 1; // 柱子受光的那一條
    if ((y - y0) % 6 === 0 && hash2(x >> 2, layer, variant + 10) > 0.6) t -= 1; // 偶爾一道橫的斷口
    if (y > y0 + h - 3) t = Math.min(t, 1); // 根部的影
    return at(ROCK, t);
  });
  for (let x = x0 + 1; x < x0 + w - 1; x++) { const y = Math.round(ridge(x)); if (b.get(x, y) && b.get(x, y - 1)) b.set(x, y, x < split ? ROCK[6] : ROCK[4]); } // 稜線受光
  if (hash2(variant, 6, 82) > 0.45 && h >= 12) crack(b, cx + (hash2(variant, 7, 82) - 0.5) * w * 0.4, ridge(Math.round(cx)) + 2, Math.round(h * 0.45), variant);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: y0 + h };
}

/**
 * 一根玄武岩柱畫在 b 上：底 (cx, base)、半寬 hw、高 len；六角柱的三個面（左亮、中、右暗）、面與面的稜線受光、每 6–9 像素一道橫的斷口（每個面錯開）；
 * 柱頂：平的（看得到一小塊六角形的頂面）或斷成尖的；偶爾一道暗橙的細縫。
 */
function column(b, cx, base, hw, len, v) {
  const flat = hash2(v, 1, 61) > 0.68, top = base - len, cap = flat ? Math.max(2, Math.round(hw * 0.55)) : 0;
  const tipX = cx + (hash2(v, 3, 61) - 0.5) * hw * 0.8, seam = hash2(v, 4, 61) > 0.72 ? 0.42 + hash2(v, 5, 61) * 0.2 : -1;
  const jointAt = (y, f) => { const p = 7 + ((v + f) % 4), q = y - top + f * 4 + Math.floor(hash2(v, f, 62) * 5); return q % p === 0 && hash2(Math.floor(q / p), f, v + 67) > 0.35; }; // 橫的斷口：每個面錯開、有的不連
  for (let y = top; y <= base; y++) {
    const k = (y - top) / Math.max(1, len);
    // 斷成尖的：上面三成收成一個斜的尖；平的：上下一樣寬、底部張開一點點
    const half = flat ? hw * (1 + Math.max(0, k - 0.9) * 0.8) : hw * Math.min(1, 0.25 + k * 2.6) + 0.4;
    const mid = flat ? cx : tipX + (cx - tipX) * Math.min(1, k * 3);
    for (let x = Math.floor(mid - half); x <= Math.ceil(mid + half); x++) {
      const u = (x + 0.5 - (mid - half)) / (half * 2 || 1), f = u < 0.33 ? 0 : u < 0.68 ? 1 : 2;
      let c = [ROCK[4], ROCK[3], ROCK[1]][f];
      if (Math.abs(u - 0.33) < 0.5 / (half || 1)) c = ROCK[5]; // 左面與正面的稜（受光）
      else if (Math.abs(u - 0.68) < 0.5 / (half || 1)) c = ROCK[2];
      if (jointAt(y, f)) c = f === 0 ? ROCK[3] : f === 1 ? ROCK[1] : ROCK[0];
      else if (jointAt(y - 1, f) && f < 2) c = f === 0 ? ROCK[5] : ROCK[4]; // 斷口下緣受光
      if (seam > 0 && Math.abs(u - seam) < 0.07 && k > 0.3 && k < 0.85) c = y % 5 === 0 ? EMBER[2] : y % 5 === 1 ? EMBER[1] : ROCK[0];
      if (y > base - 2) c = f === 2 ? ROCK[0] : ROCK[1];
      b.set(x, y, c);
    }
  }
  if (flat) { // 平的柱頂：一塊六角形的頂面（受光、積一點灰）
    for (let dy = 0; dy < cap; dy++) {
      const w2 = hw * (dy < cap / 2 ? 0.55 + dy / cap : 1.55 - dy / cap);
      for (let x = Math.floor(cx - w2); x <= Math.ceil(cx + w2); x++) b.set(x, top - cap + dy + 1, hash2(x, dy, v + 63) > 0.8 ? ASH[2] : x < cx ? ROCK[6] : ROCK[5]);
    }
  } else b.set(Math.round(tipX), top, ROCK[6]);
}

/** 玄武岩柱叢（規格包的石筍 Stal1–9、補滿）：寬的畫成三根一叢（中間高、旁邊矮）、中等兩根、窄的一根；底下一圈碎石與灰。 */
export function paintSpire(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 4), base = h + 1, cx = 1 + w / 2;
  const n = w >= 28 ? 3 : w >= 18 && h < w * 2.6 ? 2 : 1;
  const parts = n === 1 ? [[0, 1, 0.92]] : n === 2 ? [[-0.2, 0.96, 0.5], [0.24, 0.66, 0.4]] : [[0.02, 1, 0.34], [-0.3, 0.62, 0.28], [0.3, 0.74, 0.3]];
  parts.sort((p, q) => q[1] - p[1]); // 高的（後面的）先畫
  parts.forEach(([o, hk, wk], i) => column(b, cx + o * w, base - (i ? 1 : 0), Math.max(2, (w / 2) * wk), Math.round((h - 3) * hk), variant * 3 + i));
  for (let i = 0; i < Math.max(2, w / 6); i++) { // 腳下的碎石
    const x = Math.round(cx + (hash2(i, variant, 64) - 0.5) * w * 0.9), y = base - Math.round(hash2(variant, i, 65));
    b.set(x, y, ROCK[3]); b.set(x + 1, y, ROCK[2]); if (hash2(i, variant, 66) > 0.5) b.set(x, y - 1, ROCK[4]);
  }
  b.ellipse(cx, base + 0.5, w * 0.44, 1.2, ROCK[1]); // 底座的影
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 2 };
}

/**
 * 燒焦的枯樹（規格包的 TRUNK、SM_DT*、PT_Fruit_Tree_dead；補滿）：張開的根、一片片的樹皮（直的深縫、受光的左緣）、主幹分叉；
 * 枝椏由粗到細、末端分出細枝，上緣積一點灰；樹皮的縫裡零星幾點暗紅的餘燼。w、h＝格的像素。
 */
export function paintDeadTree(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, cx = 1 + w / 2;
  const tw = Math.max(2.5, w * 0.09), fork = Math.round(base - h * (0.42 + hash2(variant, 1, 62) * 0.12));
  const clampX = (x) => Math.max(2, Math.min(w - 1, x));
  const limbs = [];
  const branch = (x, y, ang, len, width, depth) => {
    const bend = (hash2(depth, variant, 69) - 0.5) * 0.5;
    const mx = x + Math.cos(ang + bend) * len * 0.5, my = y - Math.sin(ang + bend) * len * 0.5;
    const ex = clampX(mx + Math.cos(ang) * len * 0.5), ey = Math.max(2, my - Math.sin(ang) * len * 0.5);
    limbs.push([x, y, mx, my, width], [mx, my, ex, ey, Math.max(1, width * 0.75)]);
    if (depth > 0) {
      const spread = 0.4 + hash2(depth, variant, 63) * 0.35;
      branch(ex, ey, ang + spread, len * 0.58, Math.max(1, width * 0.6), depth - 1);
      if (hash2(variant, depth + Math.round(x), 64) > 0.3) branch(ex, ey, ang - spread * 0.9, len * 0.5, Math.max(1, width * 0.55), depth - 1);
      if (depth === 1 && hash2(variant, Math.round(ex), 70) > 0.5) branch(mx, my, ang + (ang > Math.PI / 2 ? 0.8 : -0.8), len * 0.3, 1, 0); // 中途冒出的短枝
    }
  };
  const arms = 3 + Math.floor(hash2(variant, 2, 62) * 2);
  for (let i = 0; i < arms; i++) {
    const t = i / (arms - 1), ang = Math.PI * (0.18 + t * 0.64) + (hash2(i, variant, 65) - 0.5) * 0.25;
    const y0 = fork + Math.round(hash2(variant, i, 66) * (base - fork) * 0.3);
    branch(cx + (t - 0.5) * tw, y0, ang, Math.min(w * 0.36, h * 0.34) * (0.8 + hash2(i, variant, 67) * 0.3), Math.max(1.5, tw * 0.75), 2);
  }
  limbs.push([cx, fork + 2, cx + (hash2(variant, 9, 62) - 0.5) * tw * 2, Math.max(2, fork - h * 0.22), tw * 0.8]); // 主幹往上斷掉的那一截
  for (const [x1, y1, x2, y2, wd] of limbs) { // 枝椏：本體＋受光的左緣＋上緣積灰
    b.line(x1, y1, x2, y2, wd > 1.6 ? CHAR[2] : CHAR[3], wd);
    if (wd > 1.6) b.line(x1 - wd / 2 + 0.5, y1, x2 - wd / 2 + 0.5, y2, CHAR[4], 1);
  }
  for (const [x1, y1, x2, y2, wd] of limbs) { // 灰：落在往旁邊伸的枝的上緣
    if (Math.abs(x2 - x1) < Math.abs(y2 - y1) * 0.8) continue;
    const steps = Math.ceil(Math.abs(x2 - x1));
    for (let s = 0; s <= steps; s += 1) { const x = x1 + ((x2 - x1) * s) / steps, y = y1 + ((y2 - y1) * s) / steps - wd / 2; if (hash2(Math.round(x), Math.round(y), variant + 71) > 0.45) b.set(Math.round(x), Math.round(y), ASH[1]); }
  }
  // 樹幹：底部張開的根、往上收細；一片片的樹皮（直的深縫）、縫裡零星的餘燼
  for (let y = fork; y <= base; y++) {
    const k = (y - fork) / Math.max(1, base - fork), root = y > base - 5 ? (y - (base - 5)) * 1.1 : 0;
    const half = tw * (0.75 + k * 0.35) + root;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const u = (x - (cx - half)) / (half * 2 || 1), plate = Math.floor(u * 4 + hash2(y >> 2, variant, 68) * 0.6);
      const fissure = Math.abs(u * 4 + hash2(y >> 2, variant, 68) * 0.6 - plate) < 0.12 && half > 2;
      let c = u < 0.28 ? CHAR[4] : u < 0.7 ? CHAR[2] : CHAR[1];
      if (fissure) c = k > 0.15 && hash2(x, y >> 1, variant + 72) > 0.82 ? EMBER[1] : CHAR[0];
      else if ((y + plate * 3) % 7 === 0) c = CHAR[1]; // 樹皮片的橫斷
      b.set(x, y, c);
    }
  }
  for (const s of [-1, 1]) { // 地面上的兩條根
    const len = tw * 2 + hash2(variant, s + 3, 62) * 3;
    b.line(cx + s * tw * 0.6, base - 1, cx + s * (tw + len), base, CHAR[2], 1.5);
  }
  b.ellipse(cx, base, w * 0.28, 1.2, ASH[0]); // 腳下的灰
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 火棘叢（規格包的 Plant；補滿）：黑的刺枝撐起一團暗紅的小葉（上面受光、下面暗）、枝頭零星幾顆餘燼色的果。w、h＝格的像素。 */
export function paintEmberShrub(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, cx = 1 + w / 2;
  const twigs = 6 + Math.floor(w / 5), tips = [];
  for (let i = 0; i < twigs; i++) { // 刺枝（先畫：葉子蓋上去，露出來的是枝）
    const t = (i + 0.5) / twigs, ang = Math.PI * (0.12 + t * 0.76) + (hash2(i, variant, 71) - 0.5) * 0.2;
    const len = (h - 3) * (0.62 + Math.sin(t * Math.PI) * 0.38) * (0.8 + hash2(variant, i, 72) * 0.2);
    const ex = Math.max(2, Math.min(w - 1, cx + Math.cos(ang) * len * (w / h) * 0.9)), ey = Math.max(2, base - Math.sin(ang) * len);
    b.line(cx + (t - 0.5) * 3, base - 1, ex, ey, t < 0.5 ? CHAR[3] : CHAR[2], 1);
    const sx = (cx + ex) / 2, sy = (base + ey) / 2; // 刺：枝的中段往外的小短線
    b.set(Math.round(sx + (ex > cx ? 1 : -1)), Math.round(sy - 1), CHAR[3]);
    tips.push([ex, ey]);
  }
  // 葉團：枝頭附近一叢叢的小橢圓（照離左上光源多近上色）
  const clumps = tips.filter((_, i) => hash2(i, variant, 75) > 0.2);
  clumps.sort((p, q) => q[1] - p[1]); // 下面的先畫
  for (const [i, [x, y]] of clumps.entries()) {
    const r = Math.max(1.4, w * (0.06 + hash2(i, variant, 76) * 0.04)), ry = r * 0.75, ox = x + (cx - x) * 0.2, oy = y + ry * 0.6;
    b.ellipse(ox, oy, r, ry, LEAF[1], (dx, dy) => {
      const l = -dx * 0.6 - dy * 0.8 + (hash2(Math.round(ox + dx * r), Math.round(oy + dy * ry), variant + 77) - 0.5) * 0.7;
      return l > 0.75 ? LEAF[3] : l > 0.15 ? LEAF[2] : l > -0.4 ? LEAF[1] : LEAF[0];
    });
  }
  for (const [i, [x, y]] of tips.entries()) if (hash2(i, variant, 73) > 0.55) { b.set(x, y, EMBER[3]); if (hash2(variant, i, 74) > 0.5) b.set(x + 1, y, EMBER[2]); } // 餘燼果
  b.ellipse(cx, base - 0.5, w * 0.34, 1.4, CHAR[1]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 燒焦的樹樁（補滿；枯樹倒了留下的）：斷口的年輪（外圈焦黑、中心一點暗紅）、一片片的樹皮、張開的根。w、h＝格的像素。 */
export function paintCharStump(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, cx = 1 + w / 2, hw = w * 0.32, capR = Math.max(1.5, hw * 0.45);
  const top = Math.round(base - h * 0.75);
  for (let y = top; y <= base; y++) {
    const root = y > base - 3 ? (y - (base - 3)) * 1.4 : 0, half = hw + root + (hash2(y, variant, 85) - 0.5);
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const u = (x - (cx - half)) / (half * 2 || 1), fissure = hash2(Math.floor(u * 5), y >> 2, variant + 86) > 0.7 && Math.abs(u * 5 - Math.round(u * 5)) < 0.15;
      b.set(x, y, fissure ? CHAR[0] : u < 0.3 ? CHAR[4] : u < 0.7 ? CHAR[2] : CHAR[1]);
    }
  }
  b.ellipse(cx, top, hw + 0.5, capR, CHAR[2], (dx, dy) => { const r = Math.hypot(dx, dy); return r > 0.8 ? CHAR[1] : r < 0.25 ? EMBER[0] : Math.floor(r * 5) % 2 ? CHAR[3] : CHAR[2]; }); // 斷口的年輪
  for (let i = 0; i < 3; i++) { const x = Math.round(cx + (hash2(i, variant, 87) - 0.5) * hw * 1.4); b.line(x, top - 1, x + (hash2(variant, i, 88) - 0.5) * 2, top - 2 - hash2(i, variant, 89) * 3, CHAR[3], 1); } // 斷口翹起的木刺
  b.ellipse(cx, base, w * 0.4, 1.2, ASH[0]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 木桶（商人房那幾個；規格包的 fe_vil_barrel*）：鼓起的桶身（每塊桶板一條受光）、上下兩圈鐵箍與鉚釘、頂蓋的木板。 */
export function paintBarrel(w, h) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, top = 1, base = h, cap = Math.max(2, Math.round(h * 0.2)), cxx = x0 + (w - 1) / 2;
  for (let y = top + cap; y <= base; y++) {
    const k = (y - top - cap) / Math.max(1, base - top - cap), bulge = Math.round(Math.sin(k * Math.PI) * 1.2) - 1;
    for (let x = x0 - bulge; x < x0 + w + bulge; x++) {
      const u = (x - x0 + bulge) / Math.max(1, w - 1 + bulge * 2), stave = (x - x0 + 1) % 4;
      b.set(x, y, stave === 0 ? WOOD[0] : stave === 1 && u < 0.6 ? WOOD[4] : u < 0.3 ? WOOD[3] : u < 0.7 ? WOOD[2] : WOOD[1]);
    }
  }
  for (const y of [top + cap + 2, base - 2]) for (let x = x0 - 1; x < x0 + w + 1; x++) b.set(x, y, x === x0 + 1 || x === x0 + w - 3 ? IRON[3] : (x - x0) / w < 0.3 ? IRON[2] : IRON[1]);
  b.ellipse(cxx + 0.5, top + cap, w / 2, cap, WOOD[2], (dx, dy) => (dx * dx + dy * dy > 0.6 ? WOOD[1] : Math.round((dx + 1) * 3) % 2 ? WOOD[3] : WOOD[2]));
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 木箱（規格包的 crate、拖車的車板）：頂面亮的木板、正面的橫木板與木紋、斜撐、四角的鐵片與釘頭。 */
export function paintCrate(w, h) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, top = 1, base = h, lid = Math.max(2, Math.round(h * 0.3));
  for (let y = top; y < top + lid; y++) for (let x = x0; x < x0 + w; x++) b.set(x, y, (x - x0) % 5 === 4 ? WOOD[2] : hash2(x, y, 95) > 0.85 ? WOOD[4] : WOOD[3]);
  for (let y = top + lid; y <= base; y++) for (let x = x0; x < x0 + w; x++) {
    const ry = (y - top - lid) % 4;
    b.set(x, y, ry === 0 ? WOOD[0] : ry === 1 ? WOOD[3] : hash2(x >> 1, y, 96) > 0.8 ? WOOD[1] : WOOD[2]);
  }
  b.line(x0 + 1, top + lid + 1, x0 + w - 2, base - 1, WOOD[1], 1);
  b.line(x0 + 1, top + lid, x0 + w - 2, base - 2, WOOD[3], 1);
  b.rect(x0, top + lid, w, 1, WOOD[0]);
  for (const x of [x0, x0 + w - 2]) for (const y of [top + lid + 1, base - 1]) { b.set(x, y, IRON[2]); b.set(x + 1, y, IRON[1]); }
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 窯磚（暗 → 亮）：耐火磚燒過、被煙燻黑的紅褐；冷灰舊窯是灰的石塊。 */
const FIREBRICK = ["#1c1416", "#33231f", "#4c332b", "#674538", "#86604c"];
const KILNSTONE = ["#1e1b1e", "#363134", "#4f494a", "#6a6362", "#8a8380"];

/** 一塊塊不規則的磚／石（x、y＝像素；rowH＝層高、bw＝塊寬）：回傳 { joint, tone, top }（top＝這一塊的上緣那一排）。 */
function masonry(x, y, rowH, bw, salt) {
  const row = Math.floor(y / rowH), off = Math.floor(hash2(row, salt, 97) * bw), col = Math.floor((x + off) / bw), ry = y - row * rowH;
  return { joint: ry === 0 || (x + off) % bw === 0, tone: hash2(col, row, salt + 1), top: ry === 1, col, row };
}

/**
 * 破爐環殘段（首領房的低矮破爐環，HD-2D 版；舊畫面照舊用 zone_lavaland_theme.js 的 paintFurnaceSegment）：
 * 一段耐火磚矮牆（看得到上面一圈磚頂、正面一層層錯開的磚）、頂邊殘破缺口、被煙燻黑的上半、一道生鏽的鐵箍、牆腳的碎磚與冷掉的熔渣（只有一兩點暗橙）。v＝0–2。
 */
export function paintFurnaceRuin(v) {
  const w = 56, h = 32, b = new PixelBuffer(w + 2, h + 4), x0 = 1, base = h + 1, cap = 5;
  const topAt = (x) => { const k = Math.floor((x - x0) / 5); return 3 + Math.floor(hash2(k, v, 98) * 9) + (hash2(k, v + 4, 98) > 0.82 ? 8 : 0); }; // 殘破的頂邊（偶爾一個深的缺口）
  for (let x = x0; x < x0 + w; x++) {
    const t = topAt(Math.min(x, x0 + w - 3)) + 3;
    for (let y = t; y <= base; y++) {
      const front = y >= t + cap, m = masonry(x, y, 4, 7, v * 5 + 11);
      let c;
      if (!front) c = y === t ? FIREBRICK[4] : m.joint ? FIREBRICK[2] : FIREBRICK[3]; // 牆頂那一圈（受光）
      else {
        const soot = (y - t) / Math.max(1, base - t) < 0.4 && hash2(x >> 2, y >> 2, v + 9) > 0.3; // 上半被煙燻黑
        c = m.joint ? FIREBRICK[0] : m.top ? FIREBRICK[3] : m.tone > 0.66 ? FIREBRICK[3] : m.tone > 0.3 ? FIREBRICK[2] : FIREBRICK[1];
        if (soot && !m.joint) c = m.tone > 0.5 ? FIREBRICK[1] : CHAR[1];
        if (y > base - 3) c = FIREBRICK[0];
      }
      b.set(x, y, c);
    }
  }
  const band = base - 10; // 生鏽的鐵箍＋鉚釘
  for (let x = x0; x < x0 + w; x++) if (b.get(x, band) && b.get(x, band - 3)) { b.set(x, band, (x - x0) % 9 === 4 ? IRON[3] : IRON[1]); b.set(x, band + 1, IRON[0]); }
  for (let i = 0; i < 2; i++) { // 熔渣從磚縫流下來、冷掉了（只有中間一點暗橙）
    const sx = x0 + 8 + Math.floor(hash2(i, v, 99) * (w - 16));
    for (let y = band + 2; y < base - 1; y++) if (b.get(sx, y)) b.set(sx, y, y === band + 4 && i === 0 ? EMBER[2] : y < band + 6 ? EMBER[0] : ROCK[1]);
  }
  for (let i = 0; i < 6; i++) { // 牆腳的碎磚
    const x = x0 + Math.floor(hash2(i, v, 100) * w), y = base + 1 - Math.round(hash2(v, i, 101));
    b.set(x, y, FIREBRICK[2]); b.set(x + 1, y, FIREBRICK[1]); if (hash2(i, v, 102) > 0.5) b.set(x, y - 1, FIREBRICK[3]);
  }
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 2 };
}

/**
 * 冷灰舊窯（起點房，HD-2D 版；舊畫面照舊用 paintColdKiln）：灰石砌的蜂窩形圓頂（一層層往上收、左上受光）、黑洞洞的拱口（拱石一圈、口裡一堆冷灰）、
 * 拱口上方被煙燻黑、半截裂開的短煙囪、腳邊的灰燼堆與幾塊散石。熄的（不發光）。
 */
export function paintColdKilnHd() {
  const w = 46, h = 44, b = new PixelBuffer(w + 2, h + 2), cx = 1 + w / 2, base = h, R = w * 0.44, H = h * 0.78;
  for (let y = Math.round(base - H); y <= base; y++) {
    const k = (base - y) / H, half = R * Math.sqrt(Math.max(0, 1 - Math.pow(k, 2.2)));
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const u = (x - cx) / (half || 1), m = masonry(x + Math.round(u * 3), y, 4, 6 + Math.round((1 - k) * 2), 61);
      const lit = -u * 0.8 + k * 0.5 + (m.tone - 0.5) * 0.4;
      let c = m.joint ? KILNSTONE[0] : lit > 0.55 ? KILNSTONE[4] : lit > 0.1 ? KILNSTONE[3] : lit > -0.35 ? KILNSTONE[2] : KILNSTONE[1];
      if (m.top && !m.joint && lit > -0.2) c = KILNSTONE[Math.min(4, KILNSTONE.indexOf(c) + 1)];
      if (Math.abs(x - cx) < R * 0.3 * (1 - (base - 12 - y) / 16) && y < base - 12 && y > base - 28 && !m.joint) c = m.tone > 0.5 ? KILNSTONE[1] : CHAR[2]; // 拱口上方往上散開的煙燻
      b.set(x, y, c);
    }
  }
  const ar = 7, ay = base - 9; // 拱口
  for (let y = ay - ar - 2; y <= base; y++) for (let x = Math.round(cx - ar - 2); x <= Math.round(cx + ar + 2); x++) {
    const dx = x + 0.5 - cx, dy = Math.min(0, y + 0.5 - ay), r = Math.hypot(dx, dy);
    if (r <= ar) b.set(x, y, y > base - 3 ? (Math.abs(dx) < ar - 2 ? ASH[0] : CHAR[0]) : "#0e0a0c");
    else if (r <= ar + 2 && b.get(x, y)) b.set(x, y, (Math.round(Math.atan2(dy, dx) * 4) & 1) ? KILNSTONE[3] : KILNSTONE[2]); // 拱石一圈
  }
  const chx = Math.round(cx + R * 0.32), chTop = Math.round(base - H - 4); // 短煙囪（半截裂開）
  for (let y = chTop; y < chTop + 12; y++) for (let x = chx; x < chx + 7; x++) {
    if (y < chTop + 3 && x > chx + 4) continue; // 裂掉的一角
    b.set(x, y, y === chTop || (y === chTop + 3 && x > chx + 4) ? KILNSTONE[3] : x === chx ? KILNSTONE[3] : (y + (x > chx + 3 ? 2 : 0)) % 4 === 0 ? KILNSTONE[0] : KILNSTONE[2]);
  }
  for (let x = chx + 1; x < chx + 5; x++) b.set(x, chTop + 1, "#0e0a0c");
  b.ellipse(cx - R * 0.95, base - 1.5, 7, 3, ASH[1], (dx, dy) => (dy < -0.3 ? ASH[2] : dy < 0.4 ? ASH[1] : ASH[0])); // 灰燼堆
  for (let i = 0; i < 4; i++) { const x = Math.round(cx + R * 0.7 + i * 2 + hash2(i, 3, 63) * 2), y = base - Math.round(hash2(i, 4, 63)); b.set(x, y, KILNSTONE[2]); b.set(x, y - 1, KILNSTONE[3]); }
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 地上的玄武岩小石（地面小物）：v＝0–2 大小，最大的那種有一點熔光。 */
export function paintPebble(v) {
  const w = 4 + v * 2, h = 3 + v, b = new PixelBuffer(w + 2, h + 2);
  b.ellipse(1 + w / 2, 1 + h / 2, w / 2, h / 2, ROCK[3], (dx, dy) => (dx + dy < -0.4 ? ROCK[5] : dx + dy < 0.3 ? ROCK[4] : ROCK[2]));
  if (v === 2) b.set(1 + Math.round(w / 2), 1 + Math.round(h / 2), EMBER[2]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(1 + w / 2), ay: h + 1 };
}

/**
 * 量測擺件（第六輪，視覺包的植物）的熔脊畫法（plant_sprites.js 色盤的 painter）：視覺包的樹畫成燒焦的枯樹、灌木畫成火棘叢（小的是幾根焦黑的刺枝＋一兩點暗紅小葉）、
 * 小岩石畫成玄武岩塊——跟照擺放資料放的同一個樣子（原本是森林畫法的棕色 Y 字樹幹與橘色圓球）。草與花照預設的草叢（色盤的葉色）。
 * kind＝shapeOf 的結果；w、h＝世界單位（畫在 w×h 裡面）；seed＝變體。回傳 { buf, ax, ay } 或 null（照預設）。
 */
export function paintKilnGrowth(kind, w, h, seed) {
  const W = Math.round(w * 16), H = Math.round(h * 16), v = seed % 97;
  if (kind === "tree" || kind === "tall") return paintDeadTree(Math.max(12, W), Math.max(18, H), v);
  if (kind === "shrub") return W >= 16 && H >= 12 ? paintEmberShrub(W, H, v) : paintCinderSprig(Math.max(6, W), Math.max(6, H), v);
  if (kind === "rock") return paintBasaltRock(Math.max(8, W), Math.max(6, H), v % 5);
  return null;
}

/**
 * 很小的火棘（視覺包的小灌木，不到 1 單位）：幾根從同一點散開的刺枝（受光的灰褐）、枝梢一小團暗紅的葉（2×2 以上：一像素的葉會整個被外框吃成黑的）、偶爾一顆餘燼色的果。
 * 第一版只有一像素的枝與葉，加上外框之後幾乎全黑，在暗的地面上看不見（0035 地板北邊那幾叢）。w、h＝像素。
 */
function paintCinderSprig(w, h, v) {
  const b = new PixelBuffer(w + 4, h + 3), base = h + 1, cx = 2 + w / 2, n = 3 + Math.floor(hash2(v, 1, 111) * 3), tips = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, ang = Math.PI * (0.2 + t * 0.6) + (hash2(i, v, 112) - 0.5) * 0.3, len = (h - 2) * (0.6 + hash2(v, i, 113) * 0.4);
    const ex = Math.max(2, Math.min(w + 1, cx + Math.cos(ang) * len * (w / h))), ey = Math.max(2, base - Math.sin(ang) * len);
    b.line(cx, base, ex, ey, t < 0.5 ? CHAR[4] : CHAR[3], 1);
    tips.push([ex, ey, i]);
  }
  for (const [ex, ey, i] of tips) {
    if (i === n >> 1 || hash2(i, v, 114) > 0.3) { // 枝梢一小團葉（中間那一根一定有）：左上受光
      const x = Math.round(ex), y = Math.round(ey);
      b.set(x, y, LEAF[3]); b.set(x - 1, y, LEAF[3]); b.set(x, y + 1, LEAF[2]); b.set(x - 1, y + 1, LEAF[1]);
      if (hash2(v, i, 115) > 0.5) { b.set(x + 1, y + 1, LEAF[2]); b.set(x + 1, y, LEAF[2]); }
      if (hash2(i, v, 116) > 0.7) b.set(x, y - 1, EMBER[3]); // 餘燼色的果
    }
  }
  b.set(cx, base, CHAR[2]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}
