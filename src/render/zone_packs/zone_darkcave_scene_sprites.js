// 礦潮穴（Zone_DarkCave，主題 "darkcave"）的共用色盤與 HD-2D 景物立牌的像素圖：石筍、礦晶簇、礦架、鐵籠、坑道支架、岩柱，以及舊畫面也用的採掘棚、黃銅秤。
// 岩石用共用的 sprites/scenery_kit.js（換礦潮穴的色盤 DC_KIT）。
// 呼叫者：zone_darkcave_scene.js（新畫面：照擺放資料或補滿時挑一格）；zone_darkcave.js（舊畫面的地面主題：色盤、採掘棚、黃銅秤從這裡拿）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0002：#222C3A #374C57 #6B8A8B #D7B779（「濕石大面配淺礦脈」「黑色深坑保留粗淺的邊線」「高石柱可淡出前景遮擋層」
//   「起點有採掘棚，商人掛黃銅秤，首領房用塌陷礦井作輪廓」）。畫法同暮穗林的樹（sprites/props.js）：1 單位＝16 像素、深色外框、左上受光。
// 每個 paint* 回傳 { buf, ax, ay }（ax／ay＝腳底）；新畫面的 w、h＝格的像素。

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

/** 一根錐形的石筍畫在 b 上：底 (cx, base)、半寬 hw、高 len；橫向沉積紋、左亮右暗、尖端一點亮光。 */
function cone(b, cx, base, hw, len, v) {
  const tipX = cx + (hash2(v, 3, 81) - 0.5) * hw * 0.5;
  for (let y = 0; y < len; y++) {
    const k = y / len, half = hw * Math.pow(k, 0.8) + 0.5, x0 = tipX + (cx - tipX) * k;
    for (let x = Math.floor(x0 - half); x <= Math.ceil(x0 + half); x++) {
      const u = (x - (x0 - half)) / (half * 2 || 1);
      const band = Math.floor((y + hash2(x >> 2, 0, v) * 3) / 4) % 3 === 0;
      const wet = hash2(x >> 1, y >> 1, v + 7) > 0.94; // 濕亮的小點
      b.set(x, base - len + y, u < 0.26 ? ROCK[4] : u > 0.74 ? ROCK[1] : wet ? ROCK[5] : band ? ROCK[2] : ROCK[3]);
    }
  }
  b.set(Math.round(tipX), base - len, ROCK[5]);
}

/** 石筍：寬的畫成一叢（中間高、旁邊矮的兩三根），窄的一根。w、h＝格的像素。 */
export function paintStalagmite(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, cx = 1 + w / 2;
  const n = w >= 28 ? 3 : w >= 18 && h < w * 2.2 ? 2 : 1;
  const parts = n === 1 ? [[0, 1, 1]] : n === 2 ? [[-0.22, 0.95, 0.62], [0.24, 0.66, 0.45]] : [[0, 1, 0.42], [-0.3, 0.62, 0.32], [0.3, 0.72, 0.34]];
  parts.sort((p, q) => q[1] - p[1]);
  parts.forEach(([o, hk, wk], i) => cone(b, cx + o * w, base, Math.max(2, (w / 2) * wk * (n === 1 ? 0.95 : 1.2)), Math.round((h - 1) * hk), variant * 3 + i));
  b.ellipse(cx, base - 1, w * 0.48, 1.6, ROCK[1]); // 底座的影
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 礦晶簇：岩座上長出幾根六角晶柱（照 pal 上色，左亮右暗、亮的邊一條）。w、h＝格的像素。 */
export function paintCrystal(w, h, variant, pal) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, cx = 1 + w / 2;
  const seat = Math.max(3, Math.round(h * 0.18));
  b.ellipse(cx, base - seat / 2, w * 0.5, seat / 2 + 0.5, ROCK[3], (dx, dy) => (dy < -0.3 ? ROCK[4] : dx > 0.4 ? ROCK[1] : ROCK[2]));
  const n = w >= 26 ? 5 : w >= 16 ? 4 : 3;
  const spikes = [];
  for (let i = 0; i < n; i++) {
    const o = n === 1 ? 0 : (i / (n - 1) - 0.5) * 1.5 + (hash2(i, variant, 82) - 0.5) * 0.25;
    const len = (h - seat * 0.5) * (1 - Math.abs(o) * 0.5) * (0.75 + hash2(variant, i, 83) * 0.25);
    spikes.push({ o, len, hw: Math.max(1.5, (w / n) * 0.55 * (1 - Math.abs(o) * 0.25)), lean: o * w * 0.18 });
  }
  spikes.sort((p, q) => Math.abs(q.o) - Math.abs(p.o)); // 旁邊的先畫、中間的蓋上去
  for (const s of spikes) {
    const bx = cx + s.o * w * 0.32, by = base - seat * 0.6, tx = bx + s.lean, ty = by - s.len;
    poly(b, [[bx - s.hw, by], [bx + s.hw, by], [tx + s.hw * 0.5, ty + s.hw], [tx, ty], [tx - s.hw * 0.5, ty + s.hw]], pal[2], (x, y) => {
      const mid = bx + (tx - bx) * ((by - y) / Math.max(1, s.len));
      return x < mid - s.hw * 0.35 ? pal[3] : x > mid + s.hw * 0.3 ? pal[1] : pal[2];
    });
    b.line(tx - 0.5, ty + 1, bx - s.hw * 0.3, by - 2, pal[3], 1); // 亮的稜
  }
  for (let i = 0; i < 3; i++) if (hash2(i, variant, 84) > 0.5) b.set(Math.round(cx + (hash2(variant, i, 85) - 0.5) * w * 0.8), base - 1, pal[3]); // 地上的碎晶
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 礦架（規格包那幾座高架子）：木框、三四層隔板上放礦石塊、木箱與小燈。w、h＝格的像素。 */
export function paintOreRack(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, top = 1;
  const post = Math.max(2, Math.round(w * 0.1)), levels = Math.max(3, Math.min(5, Math.round(h / 18)));
  // 背板（暗）
  b.rect(x0 + post, top + 2, w - post * 2, base - top - 2, WOOD[0]);
  for (let y = top + 2; y < base; y += 3) for (let x = x0 + post; x < x0 + w - post; x++) if (hash2(x >> 2, y, variant) > 0.8) b.set(x, y, mix(WOOD[0], ROCK[1], 0.5));
  // 隔板與上面的東西
  for (let i = 0; i < levels; i++) {
    const y = Math.round(top + 3 + ((base - top - 4) * (i + 1)) / levels);
    for (let x = x0; x < x0 + w; x++) { b.set(x, y, WOOD[3]); b.set(x, y + 1, WOOD[1]); }
    let x = x0 + post + 1;
    while (x < x0 + w - post - 3) {
      const kind = hash2(i, x, variant + 86), sw = 3 + Math.floor(hash2(x, i, variant + 87) * 4);
      const sh = Math.min(Math.round((base - top) / levels) - 3, 2 + Math.floor(hash2(i, x, variant + 88) * 5));
      if (kind < 0.45) b.ellipse(x + sw / 2, y - sh / 2, sw / 2, sh / 2, ROCK[3], (dx, dy) => (dx + dy < -0.5 ? ROCK[5] : dx + dy < 0.3 ? ROCK[4] : ROCK[2])); // 礦石塊
      else if (kind < 0.7) { b.rect(x, y - sh, sw, sh, WOOD[2]); b.rect(x, y - sh, sw, 1, WOOD[3]); } // 木箱
      else if (kind < 0.8) { b.rect(x, y - 3, 2, 3, ORE[1]); b.set(x, y - 2, ORE[3]); } // 小燈
      else if (kind < 0.9) b.set(x + 1, y - 1, ORE[2]); // 金塊
      x += sw + 1;
    }
  }
  // 兩根直柱、頂樑
  for (const px of [x0, x0 + w - post]) for (let x = 0; x < post; x++) for (let y = top; y < base + 1; y++) b.set(px + x, y, x === 0 ? WOOD[3] : x === post - 1 ? WOOD[0] : WOOD[2]);
  for (let x = x0 - 1; x < x0 + w + 1; x++) { b.set(x, top, WOOD[3]); b.set(x, top + 1, WOOD[2]); }
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 鐵籠（礦工關東西的籠子）：底板、一排鐵條、頂框；有的門半開。w、h＝格的像素。 */
export function paintCage(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, top = 1;
  const depth = Math.max(3, Math.round(h * 0.22)); // 微俯視看到的頂面深度
  const front = top + depth, back = x0 + 2, BAR = 5;
  // 籠裡（暗）＋地上的稻草
  for (let y = front; y < base - 1; y++) for (let x = x0 + 1; x < x0 + w - 1; x++) b.set(x, y, y > base - 4 && hash2(x, y, variant + 94) > 0.55 ? WOOD[1] : "#0d1015");
  // 後面那排鐵條（暗、往上錯開一點：看得出籠子有深度）
  for (let x = back + 2; x < x0 + w - 1; x += BAR) for (let y = top + 1; y < base - 2; y++) b.set(x, y, IRON[1]);
  // 頂面：一圈鐵框＋中間的格子
  for (let x = x0; x < x0 + w; x++) { b.set(x, top, IRON[3]); b.set(x, front, IRON[3]); }
  for (let y = top; y <= front; y++) { b.set(x0, y, IRON[3]); b.set(x0 + w - 1, y, IRON[1]); }
  for (let x = x0 + BAR; x < x0 + w - 1; x += BAR) for (let y = top + 1; y < front; y++) b.set(x, y, IRON[2]);
  // 前面的鐵條（亮、粗一點）、底框
  const open = hash2(variant, 1, 89) > 0.5, g0 = Math.round(w * 0.5), g1 = Math.round(w * 0.8);
  for (let x = x0; x < x0 + w; x += BAR) {
    if (open && x - x0 > g0 && x - x0 < g1) continue;
    for (let y = front; y < base; y++) { b.set(x, y, x === x0 ? IRON[3] : IRON[2]); if (x + 1 < x0 + w) b.set(x + 1, y, IRON[1]); }
  }
  for (let x = x0; x < x0 + w; x++) { b.set(x, base - 1, IRON[2]); b.set(x, base, IRON[1]); b.set(x, Math.round((front + base) / 2), IRON[2]); }
  if (open) for (let y = front; y < base; y++) b.set(Math.min(x0 + w - 2, x0 + g1 + Math.round((y - front) * 0.3)), y, IRON[3]); // 半開的門
  else { const lx = x0 + Math.round(w * 0.62), ly = Math.round((front + base) / 2); b.rect(lx, ly - 1, 3, 3, ORE[1]); b.set(lx + 1, ly, ORE[3]); } // 鎖
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 坑道支架：兩根木柱撐一根橫樑（broken＝橫樑斷了一半、垂下來，首領房的塌陷礦井）。w、h＝格的像素。 */
export function paintShoring(w, h, variant, broken = false) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, post = Math.max(3, Math.round(w * 0.16));
  const tilt = broken ? Math.round((hash2(variant, 2, 90) - 0.5) * 4) : 0;
  for (const [px, k] of [[x0, 1], [x0 + w - post, broken ? 0.7 + hash2(variant, 3, 90) * 0.25 : 1]]) {
    const top = Math.round(1 + (h - 1) * (1 - k));
    for (let y = top; y <= base; y++) for (let x = 0; x < post; x++) {
      const xx = px + x + Math.round(((base - y) / h) * tilt);
      b.set(xx, y, x === 0 ? WOOD[3] : x === post - 1 ? WOOD[0] : (y + x * 3) % 7 === 0 ? WOOD[1] : WOOD[2]);
    }
    if (k < 1) for (let x = 0; x < post; x++) b.set(px + x + Math.round(((base - top) / h) * tilt), top, hash2(x, variant, 91) > 0.5 ? WOOD[3] : OUTLINE); // 斷口
  }
  const by = 2 + Math.round(post * 0.4);
  if (!broken) for (let x = x0 - 1; x < x0 + w + 1; x++) for (let y = 1; y < by + post * 0.7; y++) b.set(x, y, y === 1 ? WOOD[3] : y > by ? WOOD[1] : WOOD[2]);
  else { // 橫樑從左柱頂斜斜垂下來
    const ex = x0 + w * (0.55 + hash2(variant, 4, 90) * 0.2), ey = base * (0.45 + hash2(variant, 5, 90) * 0.2);
    b.line(x0 + 1, 2, ex, ey, WOOD[2], Math.max(2, Math.round(post * 0.7)));
    b.line(x0 + 1, 1, ex, ey - 1, WOOD[3], 1);
    b.line(ex - 2, ey + 1, ex + 1, base - 1, IRON[2], 1); // 垂下的鐵鏈
  }
  // 崩落的碎石：靠著柱腳的一小堆（連成一片，不是一顆一顆）
  for (const px of [x0 + post / 2, x0 + w - post / 2]) for (let i = 0; i < 3; i++) b.ellipse(px + (i - 1) * 2.5, base - 1 - (i === 1 ? 1 : 0), 2.4, 1.6, i === 1 ? ROCK[4] : ROCK[3]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 高岩柱：自然的石柱（上細下粗、沉積紋、偶爾一點礦脈）。w、h＝格的像素。 */
export function paintRockColumn(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, cx = x0 + w / 2;
  for (let y = 1; y <= base; y++) {
    const k = y / base, half = (w / 2) * (0.62 + 0.38 * k) + Math.sin(y * 0.3 + variant) * 0.8;
    for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
      const u = (x - (cx - half)) / (half * 2);
      const band = (Math.floor(y / 5) + (hash2(x >> 2, y >> 3, variant) > 0.7 ? 1 : 0)) % 3 === 0;
      b.set(x, y, u < 0.25 ? ROCK[4] : u > 0.78 ? ROCK[1] : band ? ROCK[2] : ROCK[3]);
    }
  }
  b.ellipse(cx, 2, w * 0.3, 1.5, ROCK[5]);
  for (let i = 0; i < 3; i++) if (hash2(variant, i, 92) > 0.45) { const y = Math.round(base * (0.25 + i * 0.22)), x = Math.round(cx + (hash2(i, variant, 93) - 0.5) * w * 0.4); b.set(x, y, ORE[2]); b.set(x + 1, y + 1, ORE[1]); }
  b.ellipse(cx, base - 1, w * 0.55, 2, ROCK[1]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 地上的小碎石（地面小物）：v＝0–2 大小，偶爾一點礦脈。 */
export function paintGravel(v) {
  const w = 4 + v * 2, h = 3 + v, b = new PixelBuffer(w + 2, h + 2);
  b.ellipse(1 + w / 2, 1 + h / 2, w / 2, h / 2, ROCK[3], (dx, dy) => (dx + dy < -0.4 ? ROCK[5] : dx + dy < 0.3 ? ROCK[4] : ROCK[2]));
  if (v === 2) b.set(1 + Math.round(w / 2), 1 + Math.round(h / 2), ORE[2]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(1 + w / 2), ay: h + 1 };
}
