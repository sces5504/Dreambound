// 靛痕庭（Zone_Ink，主題 "ink"）HD-2D 景物立牌的像素圖：庭園的松、櫻、枯樹、石燈籠、石塔、石像（坐像、石獅），以及第六輪量測擺件的畫法 paintInkGrowth（視覺包寬的樹＝庭園的松、灌木＝矮灌木）。岩石、石碑、柱子、柵欄用共用的 sprites/scenery_kit.js（換靛痕庭的色盤）。
// 呼叫者：zone_ink_scene.js（照擺放資料或補滿時挑一格；paintInkGrowth 經 INK_SCENE.plants.painter 給 plant_sprites.js）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0006：#272741 #48436C #796590 #DBB2AC（「低飽和淺灰色石上有靛痕」「不可通行的墨池用雙色硬邊，霧光壓低亮度」
//   「起點使用清洗石盆，商人掛多色布樣，首領房用斷續的墨柱框住中心」）。畫法同暮穗林的樹（sprites/props.js）：1 單位＝16 像素、深色外框、左上受光。
// 每個函式回傳 { buf, ax, ay }（ax／ay＝腳底）。

import { PixelBuffer, hash2 } from "../pixel.js";
import { paintTrunk, paintCanopy } from "../sprites/props.js";

export const INK_OUTLINE = "#0a0913";
/** 石色：低飽和、偏靛的灰（6 階由暗到亮）。 */
export const INK_STONE = ["#17162a", "#27263e", "#3d3b57", "#5a5773", "#827e98", "#aeaabd"];
/** 墨痕（裂紋、刻字）。 */
export const INK_TRACE = "#2c2650";
/** 墨柱的漆黑（首領房）。 */
export const INK_LACQUER = ["#0c0b16", "#15132a", "#221f3d", "#332e57", "#48436c", "#6a6290"];
/** 木頭（柵欄、枯樹）：偏紫的深褐。 */
export const INK_WOOD = ["#1a1420", "#2b2030", "#3f2f40", "#56424f", "#715a62", "#8d7579"];
/** 松針：深的藍綠（夜色的庭園）。 */
const PINE = ["#0d0b1a", "#17142c", "#231e40", "#332b57", "#463b70", "#5e5288"]; // 墨松：靛紫的針葉（issue #60：使用者問「靛痕庭為什麼有綠色的樹？」，原本的藍綠看起來是綠的）
/** 櫻：淡粉（色盤的 #DBB2AC）。 */
const SAKURA = ["#2b1d30", "#5a3c5b", "#8a6584", "#b58b9c", "#dbb2ac", "#f1d8cf"];
const LANTERN_GLOW = ["#7a4a3a", "#d08a52", "#f7c47a", "#ffe8b0"];

/** 把 src 貼到 b 的 (ox, oy)（透明的不貼）。 */
function blit(b, src, ox, oy) {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const v = src.data[y * src.w + x];
    if (!v) continue;
    const tx = x + ox, ty = y + oy;
    if (tx >= 0 && ty >= 0 && tx < b.w && ty < b.h) b.data[ty * b.w + tx] = v;
  }
}

/** 庭園的松：樹幹斜一點，上面幾團修剪成雲朵狀的松針（一層一層往旁邊伸）。 */
export function paintPine(variant) {
  const W = 84, H = 92, b = new PixelBuffer(W, H), cx = 42, base = H - 3;
  const trunk = paintTrunk(0.32 + hash2(variant, 1, 61) * 0.1, variant + 3);
  blit(b, trunk.buf, cx - trunk.ax + Math.round((hash2(variant, 2, 61) - 0.5) * 6), base - trunk.ay);
  const tiers = 3 + Math.floor(hash2(variant, 3, 61) * 2);
  for (let i = 0; i < tiers; i++) { // 由下往上、左右交錯
    const side = i % 2 ? 1 : -1, size = 15 - i * 2 + Math.round(hash2(i, variant, 62) * 4);
    const can = paintCanopy(size, variant * 11 + i, PINE);
    const x = cx + side * (6 + hash2(variant, i, 63) * 10) * (i === tiers - 1 ? 0 : 1) - can.ax, y = base - 34 - i * 14 - can.ay;
    blit(b, can.buf, Math.round(x), Math.round(y));
  }
  return { buf: b, ax: cx, ay: base };
}

/** 櫻：粉色的大樹冠（同暮穗林樹冠的畫法換色盤），樹幹偏暗紫。 */
export function paintSakura(variant) {
  const size = 26 + Math.round(hash2(variant, 4, 64) * 10);
  const can = paintCanopy(size, variant * 13 + 5, SAKURA);
  const trunk = paintTrunk(0.34, variant + 9);
  const show = 16 + Math.round(hash2(variant, 5, 64) * 8);
  const W = Math.max(can.buf.w, trunk.buf.w), H = can.buf.h + show, b = new PixelBuffer(W, H), cx = Math.round(W / 2), base = H - 3;
  blit(b, trunk.buf, cx - trunk.ax, base - trunk.ay);
  blit(b, can.buf, cx - can.ax, 0);
  for (let i = 0; i < 10; i++) { const x = Math.round(cx + (hash2(i, variant, 65) - 0.5) * size * 1.6), y = Math.round(base - hash2(variant, i, 66) * 4); b.set(x, y, SAKURA[4]); } // 落在樹下的花瓣
  return { buf: b, ax: cx, ay: base };
}

/** 枯樹：光禿的樹幹＋幾根歪的枝。 */
export function paintDeadTree(variant) {
  const W = 60, H = 72, b = new PixelBuffer(W, H), cx = 30, base = H - 3;
  const trunk = paintTrunk(0.3, variant + 21);
  blit(b, trunk.buf, cx - trunk.ax, base - trunk.ay);
  const branch = (x, y, a, len, w) => {
    if (len < 4) return;
    const nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
    b.line(x, y, nx, ny, INK_WOOD[w > 1 ? 2 : 3], w);
    branch(nx, ny, a - 0.5 + hash2(nx | 0, ny | 0, variant) * 0.3, len * 0.62, Math.max(1, w - 1));
    branch(nx, ny, a + 0.45 + hash2(ny | 0, nx | 0, variant) * 0.3, len * 0.55, 1);
  };
  branch(cx, base - 36, -Math.PI / 2 - 0.25, 18, 2);
  branch(cx, base - 30, -Math.PI / 2 + 0.6, 14, 2);
  b.outline(INK_OUTLINE);
  return { buf: b, ax: cx, ay: base };
}

/** 石燈籠（庭園的那種）：底座、柱、燈箱（裡面暖光）、上翹的屋頂、寶珠。w、h＝格的像素（大約 20×48）。 */
export function paintStoneLantern(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), cx = Math.round(1 + w / 2), base = h;
  const S = INK_STONE;
  const block = (x0, y0, x1, y1, top) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const u = (x - x0) / Math.max(1, x1 - x0 - 1); b.set(x, y, y === y0 && top ? S[5] : u < 0.3 ? S[4] : u < 0.7 ? S[3] : S[2]); } };
  const hw = (k) => Math.max(2, Math.round((w / 2) * k));
  const unit = h / 12;
  block(cx - hw(0.85), Math.round(base - unit * 1.3), cx + hw(0.85), base, true); // 底座
  block(cx - hw(0.32), Math.round(base - unit * 5.2), cx + hw(0.32), Math.round(base - unit * 1.3), false); // 柱
  block(cx - hw(0.75), Math.round(base - unit * 6.2), cx + hw(0.75), Math.round(base - unit * 5.2), true); // 托
  // 燈箱：石框＋發光的窗
  const by0 = Math.round(base - unit * 8.4), by1 = Math.round(base - unit * 6.2);
  block(cx - hw(0.6), by0, cx + hw(0.6), by1, false);
  for (let y = by0 + 1; y < by1 - 1; y++) for (let x = cx - hw(0.32); x < cx + hw(0.32); x++) b.set(x, y, LANTERN_GLOW[(y - by0) < 2 ? 3 : x < cx ? 2 : 1]);
  // 屋頂：寬、兩端上翹
  const ry = Math.round(base - unit * 9.4), rw = hw(1);
  for (let x = -rw; x < rw; x++) { const up = Math.round(Math.max(0, Math.abs(x) - rw * 0.6) * 0.5); for (let y = ry - up; y < ry + Math.round(unit) - up; y++) b.set(cx + x, y, y === ry - up ? S[5] : x < 0 ? S[4] : S[2]); }
  for (let y = Math.round(base - unit * 11); y < ry; y++) { const k = (y - (base - unit * 11)) / (unit * 1.6); const hw2 = Math.max(1, Math.round(rw * 0.55 * k)); for (let x = -hw2; x < hw2; x++) b.set(cx + x, y, x < 0 ? S[4] : S[3]); }
  b.set(cx, Math.round(base - unit * 11.6), S[5]); b.set(cx - 1, Math.round(base - unit * 11.6), S[4]); // 寶珠
  for (let i = 0; i < 4; i++) if (hash2(i, variant, 70) > 0.5) b.set(cx - hw(0.85) + Math.floor(hash2(variant, i, 71) * hw(1.7)), base - 1, "#2a3a3e"); // 底座的苔
  b.outline(INK_OUTLINE);
  return { buf: b, ax: cx, ay: base + 1 };
}

/** 石塔：幾層往上變小的屋簷疊起來（五重塔的樣子）。w、h＝格的像素。 */
export function paintPagoda(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), cx = Math.round(1 + w / 2), base = h, S = INK_STONE;
  const tiers = Math.max(3, Math.min(6, Math.round(h / 22)));
  const plinth = Math.round(h * 0.08);
  for (let y = base - plinth; y < base; y++) for (let x = -Math.round(w * 0.42); x < Math.round(w * 0.42); x++) b.set(cx + x, y, y === base - plinth ? S[4] : x < 0 ? S[3] : S[1]);
  const step = (h - plinth - h * 0.12) / tiers;
  for (let i = 0; i < tiers; i++) {
    const y1 = Math.round(base - plinth - i * step), k = 1 - (i / tiers) * 0.55;
    const body = Math.round(w * 0.22 * k), eave = Math.round(w * 0.5 * k);
    for (let y = Math.round(y1 - step * 0.55); y < y1; y++) for (let x = -body; x < body; x++) b.set(cx + x, y, x < -body * 0.3 ? S[3] : S[2]); // 塔身
    const ey = Math.round(y1 - step * 0.55);
    for (let x = -eave; x < eave; x++) { const up = Math.round(Math.max(0, Math.abs(x) - eave * 0.65) * 0.45); for (let y = ey - Math.round(step * 0.45) - up; y < ey - up; y++) b.set(cx + x, y, y === ey - Math.round(step * 0.45) - up ? S[5] : x < 0 ? S[4] : S[2]); } // 屋簷
    if (hash2(i, variant, 72) > 0.6) b.set(cx + Math.round((hash2(variant, i, 73) - 0.5) * body), y1 - 2, INK_TRACE);
  }
  const top = Math.round(base - plinth - tiers * step);
  for (let y = Math.round(h * 0.02); y < top; y++) b.set(cx, y, S[4]); // 相輪
  for (let i = 0; i < 4; i++) b.set(cx - 1 + (i % 2) * 2, Math.round(h * 0.04) + i * 3, S[3]);
  b.outline(INK_OUTLINE);
  return { buf: b, ax: cx, ay: base + 1 };
}

/** 石像：台座上的坐像（figure）或蹲著的石獅（beast）。w、h＝格的像素。 */
export function paintStatue(w, h, variant, beast = false) {
  const b = new PixelBuffer(w + 2, h + 2), cx = 1 + w / 2, base = h, S = INK_STONE;
  const ph = Math.max(3, Math.round(h * 0.22));
  for (let y = base - ph; y < base; y++) for (let x = 1; x <= w; x++) { const u = (x - 1) / w; b.set(x, y, y === base - ph ? S[4] : u < 0.3 ? S[3] : u < 0.75 ? S[2] : S[1]); } // 台座
  const shade = (rx, ry, ox, oy) => (dx, dy) => { const l = -dx * 0.6 - dy * 0.6 + (hash2(Math.round(ox + dx * rx) >> 1, Math.round(oy + dy * ry) >> 1, variant) - 0.5) * 0.3; return l > 0.5 ? S[5] : l > 0 ? S[4] : l > -0.45 ? S[3] : S[2]; };
  const top = base - ph, bodyH = top - 1;
  if (beast) {
    const bx = cx, by = top - bodyH * 0.32, rx = w * 0.42, ry = bodyH * 0.3;
    b.ellipse(bx, by, rx, ry, S[3], shade(rx, ry, bx, by)); // 身體
    const hx = cx - w * 0.18, hy = top - bodyH * 0.68, hr = Math.min(w * 0.26, bodyH * 0.26);
    b.ellipse(hx, hy, hr, hr * 0.9, S[3], shade(hr, hr, hx, hy)); // 頭
    for (let i = 0; i < 5; i++) b.set(Math.round(hx - hr + i * hr * 0.5), Math.round(hy - hr * 0.6), S[2]); // 鬃
    b.set(Math.round(hx - hr * 0.35), Math.round(hy - hr * 0.1), INK_TRACE);
  } else {
    const bx = cx, by = top - bodyH * 0.3, rx = w * 0.36, ry = bodyH * 0.32;
    b.ellipse(bx, by, rx, ry, S[3], shade(rx, ry, bx, by)); // 坐著的身體
    const hy = top - bodyH * 0.72, hr = Math.min(w * 0.2, bodyH * 0.18);
    b.ellipse(cx, hy, hr, hr, S[3], shade(hr, hr, cx, hy)); // 頭
    if (hash2(variant, 9) > 0.5) b.ellipse(cx, hy - hr * 1.1, hr * 0.5, hr * 0.4, S[4]); // 髻
  }
  b.outline(INK_OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 清洗石盆（起點房的地標）：矮的方形石盆，裡面一汪靛色的水。w、h＝格的像素。 */
export function paintBasin(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), S = INK_STONE, x0 = 1, base = h, rim = Math.round(h * 0.45);
  for (let y = base - Math.round(h * 0.55); y < base; y++) for (let x = 0; x < w; x++) { const u = x / w; b.set(x0 + x, y, y >= base - 1 ? S[0] : u < 0.3 ? S[3] : u < 0.75 ? S[2] : S[1]); }
  for (let y = 1; y < rim + 1; y++) for (let x = 0; x < w; x++) b.set(x0 + x, y + base - Math.round(h * 0.55) - rim, S[4]);
  for (let y = 2; y < rim - 1; y++) for (let x = 2; x < w - 2; x++) b.set(x0 + x, y + base - Math.round(h * 0.55) - rim, (x + y + variant) % 7 === 0 ? "#6a6290" : "#2a2650");
  b.outline(INK_OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

// ───────────── 第六輪：量測擺件（視覺包的樹與灌木）的畫法（plant_sprites.js 照 INK_SCENE.plants.painter 呼叫；舊房間不用） ─────────────

/**
 * 視覺包的樹、灌木畫成靛痕庭的庭園植物（不是森林的圓樹冠）：
 *   tall（高瘦的樹）＝回傳 null，照共用的針葉松（色盤的 style "conifer"：靛痕庭原本的松林，保留）；
 *   tree（寬的、高 2.5 以上）＝庭園的松：微彎的樹幹、幾片修剪成雲朵狀的扁平松針墊（一層一層往旁邊伸，同 paintPine 的樣子）；
 *   tree（矮的，例：1×1.2 的小樹）、shrub＝矮灌木（很多小團葉堆成參差的一叢；偶爾幾點淡粉的杜鵑花）。
 * 畫在 w×h 單位以內（南邊的規則照量到的大小算）；其他種類回傳 null（照共用的畫法：草、花、岩）。
 */
export function paintInkGrowth(kind, w, h, seed, pal) {
  if (kind === "tree" && h >= 2.5) return paintGardenPine(w, h, seed, pal);
  if (kind === "tree" || kind === "shrub") return paintLowShrub(w, h, seed, pal);
  return null;
}

/** 一片雲朵狀的松針墊：幾團扁圓左右疊成（頂上凹凸、底比較平）、下緣暗、上面亮的松針、表面短橫的針紋。 */
function needlePad(b, x, y, rx, ry, seed, pal) {
  const n = 2 + Math.max(1, Math.round(rx / 7)), lumps = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1) - 0.5, r = ry * (0.85 + hash2(i, seed, 84) * 0.45) * (1 - Math.abs(t) * 0.5);
    lumps.push({ x: x + t * 2 * (rx - r * 1.2), y: y - r * 0.35 + Math.abs(t) * ry * 0.5, rx: r * 1.35, ry: r });
  }
  lumps.sort((p, q) => q.ry - p.ry);
  for (const L of lumps) b.ellipse(L.x, L.y, L.rx, L.ry, pal.leaf[2], (dx, dy) => {
    const px = Math.floor(L.x + dx * L.rx), py = Math.floor(L.y + dy * L.ry);
    const k = hash2(px >> 1, py, seed) - 0.5; // 短橫的針紋（兩像素一段）
    const light = -dy * 0.95 - dx * 0.3 + k * 0.55 + (py > y + ry * 0.35 ? -0.4 : 0);
    if (dy < -0.6 && light > 0.8 && hash2(px, py, seed + 1) > 0.6) return pal.rim[0]; // 頂上一點月光
    return light > 0.6 ? pal.leaf[4] : light > 0.1 ? pal.leaf[3] : light > -0.45 ? pal.leaf[2] : pal.leaf[1];
  });
}

/** 庭園的松（量測擺件）：w、h＝單位；樹幹下面三成露出來、松針墊在上面。 */
function paintGardenPine(w, h, seed, pal) {
  const W = Math.max(10, Math.round(w * 16)), H = Math.max(16, Math.round(h * 16));
  const b = new PixelBuffer(W + 2, H + 2), base = H, cx = 1 + W / 2;
  const dir = hash2(seed, 1, 81) > 0.5 ? 1 : -1, lean = dir * W * (0.12 + hash2(seed, 2, 81) * 0.14);
  const crownBot = base - Math.round(H * 0.32);
  const trunkAt = (y) => cx + lean * Math.sin(((base - y) / H) * Math.PI * 0.8) - lean * 0.3 * ((base - y) / H); // 彎一次再回來的樹幹
  const half0 = Math.max(1.2, Math.min(W * 0.06, 3));
  const tiers = Math.max(2, Math.min(5, Math.round((crownBot - 1) / 20) + (hash2(seed, 3, 81) > 0.5 ? 1 : 0)));
  const pads = [];
  for (let i = 0; i < tiers; i++) { // 由下往上、左右交錯（間距不一樣）；最上面一片在樹幹頂
    const top = i === tiers - 1, t = tiers === 1 ? 1 : (i + (top ? 0 : (hash2(i, seed, 85) - 0.5) * 0.4)) / (tiers - 1);
    const rx = Math.max(4, (W / 2) * (top ? 0.42 + hash2(seed, 9, 82) * 0.12 : 0.55 + hash2(seed, i, 82) * 0.35) * (1 - t * 0.3));
    const ry = Math.max(2.5, Math.min(rx * 0.38, 8));
    const y = Math.max(1 + ry * 1.4, Math.min(crownBot - ry * 1.2, crownBot - (crownBot - 1 - ry * 1.4) * t)); // 最下面一片的底不垂過 crownBot（樹冠下面露出樹幹）
    const side = top ? 0 : (i % 2 ? 1 : -1) * dir;
    const x = Math.min(1 + W - rx, Math.max(1 + rx, trunkAt(y) + side * (W / 2 - rx) * (0.7 + hash2(i, seed, 83) * 0.3)));
    pads.push({ x, y, rx, ry, top });
  }
  const trunkTop = pads[pads.length - 1].y;
  for (let y = Math.round(trunkTop); y <= base; y++) {
    const k = (base - y) / H, half = half0 * (1 - k * 0.55) + (y > base - 3 ? (y - base + 3) * 0.6 : 0), m = trunkAt(y);
    for (let x = Math.round(m - half); x <= Math.round(m + half); x++) { const u = (x - (m - half)) / (2 * half || 1); b.set(x, y, pal.bark[u < 0.3 ? 3 : u < 0.7 ? 2 : 1]); }
  }
  for (const p of pads) if (!p.top) b.line(trunkAt(p.y + p.ry * 0.3), p.y + p.ry * 0.6, p.x, p.y + p.ry * 0.2, pal.bark[2], 2); // 伸向松針墊的枝
  pads.forEach((p, i) => needlePad(b, p.x, p.y, p.rx, p.ry, seed * 7 + i, pal));
  b.outline(pal.outline);
  return { buf: b, ax: Math.round(cx), ay: base };
}

/** 矮灌木（量測擺件）：貼地的一叢，很多小團葉（半徑 2–4 像素）堆成參差的小丘，不是光滑的圓球——很多叢擠在一起時連成一片灌叢，不像一堆石子；偶爾幾點淡粉的杜鵑花。 */
function paintLowShrub(w, h, seed, pal) {
  const W = Math.max(6, Math.round(w * 16)), H = Math.max(5, Math.round(h * 16));
  const b = new PixelBuffer(W + 2, H + 2), base = H, cx = 1 + W / 2;
  const rx = W / 2, ry = Math.min(H * 0.75, rx * 0.85), n = Math.max(4, Math.round((rx * ry) / 7)), puffs = [];
  for (let i = 0; i < n; i++) { // 小團葉散在半個橢圓（小丘）裡
    const a = Math.PI * (0.05 + 0.9 * hash2(i, seed, 90)), d = Math.sqrt(hash2(seed, i, 91));
    const r = Math.max(1.6, Math.min(rx, ry) * (0.28 + hash2(i, seed, 92) * 0.18));
    puffs.push({ x: cx - Math.cos(a) * d * (rx - r), y: base - r * 0.8 - Math.sin(a) * d * (ry - r * 0.9), r });
  }
  puffs.sort((p, q) => p.y - q.y); // 上面（後面）的先畫，下面的蓋上去
  puffs.forEach((p, i) => b.ellipse(p.x, p.y, p.r, p.r * 0.85, pal.leaf[2], (dx, dy) => {
    const x = Math.floor(p.x + dx * p.r), y = Math.floor(p.y + dy * p.r), up = (base - p.y) / Math.max(1, ry); // 越上面越亮
    const l = -dy * 0.7 - dx * 0.35 + (hash2(x, y, seed + 93 + i) - 0.5) * 0.5 + up * 0.5 - 0.35;
    return l > 0.65 && hash2(x, y, seed + 94) > 0.5 ? pal.rim[0] : l > 0.35 ? pal.leaf[4] : l > -0.05 ? pal.leaf[3] : l > -0.5 ? pal.leaf[2] : pal.leaf[1];
  }));
  if (hash2(seed, 7, 96) > 0.6) for (let i = 0; i < Math.max(2, W / 5); i++) { const x = Math.round(cx + (hash2(i, seed, 97) - 0.5) * rx * 1.4), y = Math.round(base - ry * (0.4 + hash2(seed, i, 98) * 0.5)); if (b.get(x, y)) b.set(x, y, pal.flower[2]); } // 杜鵑的花（淡紫粉，低飽和）
  b.outline(pal.outline);
  return { buf: b, ax: Math.round(cx), ay: base };
}

/** 色盤（給共用的 scenery_kit.js）。 */
export const INK_KIT = { pal: INK_STONE, accent: INK_TRACE, outline: INK_OUTLINE, wood: INK_WOOD };
export const INK_PILLAR_KIT = { pal: INK_LACQUER, accent: "#796590", outline: INK_OUTLINE };
