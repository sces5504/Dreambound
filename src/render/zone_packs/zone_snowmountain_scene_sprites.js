// 霜燧峰（Zone_SnowMountain，主題 "snowmountain"）HD-2D 景物立牌的像素圖：積雪雪松、冰晶簇（冰與黑曜石）、圖騰柱、浮冰、木桶、柴堆、原木牆、
//   規格的地標（首領房的冰岩冠、起點的矮石避風牆）；岩石、石碑、柵欄用共用的 sprites/scenery_kit.js（換霜燧峰的色盤），再用 snowCap 在頂上鋪一層雪。
// 呼叫者：zone_snowmountain_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0004：#303A55 #536C86 #9AB6C7 #E2ECE9（「雪面用低對比顆粒，石脊露出短藍灰片」「深裂縫與冰牆用較深輪廓」
//   「起點設矮石避風牆，商人使用暖布包，首領房以冰岩冠環繞」）。畫法同暮穗林的樹（sprites/props.js）：1 單位＝16 像素、深色外框、左上受光。
// 舊畫面（2D）的同名道具在 zone_snowmountain.js 的 themes.snowmountain.props（那是從上往下看的足跡畫法，新畫面不用）。
// 每個函式回傳 { buf, ax, ay }（ax／ay＝腳底）。

import { PixelBuffer, hash2, pack } from "../pixel.js";
import { paintRock } from "../sprites/scenery_kit.js";

export const FROST_OUTLINE = "#0b0f1a";
/** 藍灰石（6 階由暗到亮；規格的 #303A55 #536C86 一帶）。 */
export const FROST_STONE = ["#1a2033", "#262f47", "#36425e", "#4c5d7a", "#6a7f99", "#8ea3b8"];
/** 積雪（6 階；規格的 #9AB6C7 #E2ECE9）。亮的那兩階偏藍一點，不會比可走的壓實雪更刺眼。 */
export const FROST_SNOW = ["#5f7790", "#7b93aa", "#9ab0c4", "#b9cbd8", "#d3e0e6", "#e6eeef"];
/** 冰（6 階由深到淺）。 */
export const FROST_ICE = ["#1f3854", "#2f5472", "#4a7a96", "#6e9db5", "#a2c6d4", "#d6ebf0"];
/** 黑曜石的晶簇：近黑的藍，亮面帶一點冷青。 */
export const FROST_OBSIDIAN = ["#0e1220", "#171d30", "#232c45", "#33405e", "#4f6584", "#7c97b3"];
/** 雪松的針葉：深的藍綠。 */
const NEEDLE = ["#0d161f", "#14222e", "#1c2f3b", "#26404a", "#335259", "#456766"];
/** 木頭（圖騰、木桶、柴堆、原木牆）：冷掉的灰褐。 */
export const FROST_WOOD = ["#1c1718", "#2d2425", "#433534", "#5a4843", "#745f56", "#8f7a6c"];
/** 圖騰的顏料（褪色的紅與藍）。 */
const TOTEM_PAINT = ["#6b3a3a", "#8a5048", "#3e5878", "#5a7896"];

const done = (b, ax, ay) => { b.outline(FROST_OUTLINE); return { buf: b, ax, ay }; };

/** 四邊各多留 1 像素再描外框：畫到格邊上的像素（共用 paintRock 的鋸齒、腳下的雪）也有一圈深色外框。回傳新的 { buf, ax, ay }。 */
export function padOutline(r, outline = FROST_OUTLINE) {
  const src = r.buf, b = new PixelBuffer(src.w + 2, src.h + 2);
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const v = src.data[y * src.w + x]; if (v) b.data[(y + 1) * b.w + x + 1] = v; }
  b.outline(outline);
  return { buf: b, ax: r.ax + 1, ay: r.ay + 1 };
}

/**
 * 在已經畫好（含外框）的立牌頂上鋪一層雪：每一行找最上面那個不透明的像素（外框），往下 depth 個像素換成雪（左亮右暗、偶爾垂一點）。
 * 只蓋「上面那一圈」：像素上方是透明的才算頂（側面不鋪）。回傳同一個 buf。
 */
export function snowCap(b, depth, variant, outline = FROST_OUTLINE) {
  const W = b.w, H = b.h, edge = new Int32Array(W).fill(-1), line = pack(outline);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (b.data[y * W + x]) { edge[x] = y; break; }
  const xs = [...edge.keys()].filter((x) => edge[x] >= 0);
  if (!xs.length) return b;
  const x0 = xs[0], x1 = xs[xs.length - 1];
  for (const x of xs) {
    const u = (x - x0) / Math.max(1, x1 - x0);
    const drip = depth + Math.floor(hash2(x >> 1, 5, variant) * 2.6) - (x === x0 || x === x1 ? depth : 0);
    for (let k = 1, y = edge[x] + 1; k <= drip && y < H && b.data[y * W + x]; y++) {
      if (b.data[y * W + x] === line) continue; // 斜的輪廓：外框在這一行往下疊了好幾格，留著（雪鋪在外框裡面）
      b.set(x, y, k === 1 ? (u < 0.55 ? FROST_SNOW[5] : FROST_SNOW[4]) : u < 0.3 ? FROST_SNOW[4] : u < 0.75 ? FROST_SNOW[3] : FROST_SNOW[2]);
      k++;
    }
  }
  return b;
}

/** 積雪的岩石（共用的 paintRock 換霜燧峰的石色，頂上鋪雪）。 */
export function paintSnowRock(w, h, variant) {
  const r = padOutline(paintRock(w, h, variant, FROST_KIT));
  snowCap(r.buf, Math.max(2, Math.round(h * 0.12)), variant);
  return r;
}

/** 積雪的雪松：直的深色樹幹，層層往下張開的針葉（側面看的三角形），每一層的上緣積雪。variant 決定高矮、層數。 */
export function paintSnowPine(variant) {
  const tiers = 4 + Math.floor(hash2(variant, 1, 81) * 3);
  const W = 46 + Math.round(hash2(variant, 2, 81) * 22), H = 92 + tiers * 6 + Math.round(hash2(variant, 3, 81) * 14);
  const b = new PixelBuffer(W, H), cx = Math.round(W / 2), base = H - 3;
  // 樹幹（下面露出一截）
  const tw = 3 + (variant % 2);
  for (let y = base - 22; y < base; y++) for (let x = cx - tw; x <= cx + tw; x++) {
    const u = (x - (cx - tw)) / (tw * 2);
    b.set(x, y, u < 0.3 ? FROST_WOOD[3] : u > 0.75 ? FROST_WOOD[0] : hash2(x, y >> 2, variant) > 0.8 ? FROST_WOOD[3] : FROST_WOOD[2]);
  }
  const top = 4, bottom = base - 14, step = (bottom - top) / tiers;
  for (let i = tiers - 1; i >= 0; i--) { // 由下往上畫（上面的層蓋住下面那層的上緣）
    const yTop = top + i * step * 0.92, yBot = top + (i + 1) * step + step * 0.35;
    const half = (W / 2 - 2) * (0.32 + ((i + 1) / tiers) * 0.68);
    const pts = [[cx + (hash2(i, variant, 82) - 0.5) * 2, yTop]];
    const n = 7;
    for (let k = 0; k <= n; k++) { // 下緣的鋸齒（針葉的尖）
      const t = k / n, x = cx + half - t * half * 2;
      pts.push([x, yBot - (k % 2 ? 3 + hash2(k, i + variant, 83) * 3 : 0) - Math.abs(t - 0.5) * 4]);
    }
    b.polygon(pts, NEEDLE[2], (x, y) => {
      const dx = (x - cx) / half, dy = (y - yTop) / (yBot - yTop), nz = hash2(x >> 1, y >> 1, variant + i);
      const l = -dx * 0.7 + (0.5 - dy) * 0.6 + (nz - 0.5) * 0.5;
      if (dy < 0.28 + nz * 0.12 && l > -0.35) return l > 0.35 ? FROST_SNOW[5] : l > 0 ? FROST_SNOW[4] : FROST_SNOW[2]; // 上緣的積雪
      return l > 0.45 ? NEEDLE[5] : l > 0.1 ? NEEDLE[4] : l > -0.3 ? NEEDLE[3] : l > -0.7 ? NEEDLE[2] : NEEDLE[1];
    });
  }
  b.ellipse(cx, base - 1, tw * 3.2, 2.6, FROST_SNOW[3], (dx, dy) => (dy < -0.2 ? FROST_SNOW[5] : dx > 0.4 ? FROST_SNOW[2] : FROST_SNOW[4])); // 根部的雪堆
  return done(b, cx, base);
}

/**
 * 冰晶簇：幾根高低不一、往外斜的六角晶柱（亮面、暗面、一條高光），底下一圈雪。w、h＝格的像素。
 * pal＝FROST_ICE（冰）或 FROST_OBSIDIAN（黑曜石）。
 */
export function paintCrystal(w, h, variant, pal = FROST_ICE) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, x0 = 1;
  const n = Math.max(2, Math.min(7, Math.round(w / 7) + Math.floor(hash2(variant, 1, 84) * 2)));
  const cols = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, mid = 1 - Math.abs(u - 0.5) * 1.5;
    const ch = (h - 3) * (0.45 + mid * 0.55) * (0.82 + hash2(i, variant, 85) * 0.18);
    cols.push({ x: x0 + w * (0.12 + 0.76 * u), h: ch, lean: (u - 0.5) * w * 0.28 + (hash2(variant, i, 86) - 0.5) * 3, wd: Math.max(1.6, (w / n) * (0.5 + mid * 0.25)) });
  }
  cols.sort((a, c) => c.h - a.h); // 高的（後面的）先畫
  for (const c of cols) {
    const bx = c.x, tx = c.x + c.lean, ty = base - c.h;
    b.polygon([[bx - c.wd, base - 1], [tx - c.wd * 0.75, ty + c.wd * 0.9], [tx, ty], [tx + c.wd * 0.75, ty + c.wd * 0.9], [bx + c.wd, base - 1]], pal[2], (x, y) => {
      const s = (x - (bx + (tx - bx) * ((base - y) / Math.max(1, c.h)))) / c.wd;
      return s < -0.35 ? pal[4] : s < 0.15 ? pal[3] : s < 0.6 ? pal[2] : pal[1];
    });
    b.line(tx - c.wd * 0.3, ty + 2, bx - c.wd * 0.35, base - 3, pal[5], 1); // 高光
    b.set(Math.round(tx), Math.round(ty) + 1, pal[5]);
  }
  b.ellipse(x0 + w / 2, base - 1, w / 2, Math.max(2, h * 0.06), FROST_SNOW[3], (dx, dy) => (dy < -0.1 ? FROST_SNOW[4] : dx > 0.5 ? FROST_SNOW[1] : FROST_SNOW[2])); // 腳下的雪
  return padOutline({ buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 });
}

/** 圖騰柱：一根木柱，一段一張刻出來的臉（眉、眼、鼻、嘴，褪色的紅或藍顏料），頂上積雪；高的那種頂上橫一對往上翹的翅膀。w、h＝格的像素。 */
export function paintTotem(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, W = FROST_WOOD;
  const pw = Math.max(6, Math.round(w * 0.8)), px0 = x0 + Math.round((w - pw) / 2);
  const wings = h >= 48 && w >= 16;
  const topY = wings ? 6 : 2;
  const wood = (x, y) => { const u = (x - px0) / Math.max(1, pw - 1); return u < 0.22 ? W[4] : u < 0.62 ? W[3] : u < 0.86 ? W[2] : W[1]; };
  for (let y = topY; y < base; y++) for (let x = px0; x < px0 + pw; x++) b.set(x, y, wood(x, y));
  const seg = Math.max(11, Math.round(pw * 1.25));
  for (let s = 0, y = topY + 1; y + seg <= base - 3; s++, y += seg) { // 一段一張臉
    const paint = TOTEM_PAINT[(s + variant) % 2 ? 2 : 0], paint2 = TOTEM_PAINT[(s + variant) % 2 ? 3 : 1];
    for (let x = px0; x < px0 + pw; x++) { b.set(x, y + seg - 1, W[0]); b.set(x, y, W[5]); } // 段與段之間的刻線（上緣受光）
    const by = y + Math.round(seg * 0.22), ey = by + 2, ny = ey + 2, my = y + Math.round(seg * 0.72);
    for (let x = px0 + 1; x < px0 + pw - 1; x++) b.set(x, by, (x - px0) / pw < 0.6 ? paint2 : paint); // 眉（顏料）
    const ew = Math.max(1, Math.round(pw * 0.18));
    for (const ex of [px0 + Math.round(pw * 0.18), px0 + pw - Math.round(pw * 0.18) - ew]) for (let k = 0; k < ew; k++) { b.set(ex + k, ey, W[0]); b.set(ex + k, ey + 1, W[0]); } // 眼
    const nx = px0 + Math.round(pw / 2) - 1;
    for (let yy = ey; yy <= ny + 1; yy++) b.set(nx, yy, W[5]); // 鼻樑（受光）
    for (let x = px0 + Math.round(pw * 0.22); x < px0 + pw - Math.round(pw * 0.22); x++) { b.set(x, my, W[0]); b.set(x, my - 1, paint); } // 嘴（上唇塗色）
    if (hash2(s, variant, 90) > 0.5) for (let x = px0 + Math.round(pw * 0.3); x < px0 + pw - Math.round(pw * 0.3); x += 2) b.set(x, my + 1, W[5]); // 牙
  }
  if (wings) { // 頂上的翅膀：一條橫木，兩端往上翹，外側塗色
    const cx = px0 + pw / 2;
    for (let x = x0; x < x0 + w; x++) {
      const t = Math.abs(x + 0.5 - cx) / (w / 2), lift = Math.round(Math.max(0, t - 0.45) * 7);
      for (let k = 0; k < 3; k++) b.set(x, topY + 1 - lift + k, t > 0.7 ? (k ? TOTEM_PAINT[2 + (variant % 2)] : TOTEM_PAINT[3]) : k ? W[2] : W[4]);
    }
  }
  for (let x = px0; x < px0 + pw; x++) b.set(x, base - 1, W[0]);
  b.outline(FROST_OUTLINE);
  snowCap(b, 2, variant);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 浮冰／冰塊：共用的 paintRock 換冰的色盤（鋸齒的厚冰塊、頂面淺、正面深、裂紋），頂上薄薄一層雪。w、h＝格的像素。 */
export function paintIceFloe(w, h, variant) {
  const r = padOutline(paintRock(w, h, variant, ICE_KIT));
  snowCap(r.buf, 1, variant);
  return r;
}

/** 木桶（一個或一小堆）：箍了兩道鐵圈的木桶，頂上積雪。w、h＝格的像素。 */
export function paintBarrel(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, W = FROST_WOOD;
  const n = w >= h * 1.5 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const bw = Math.round(w / n) - 1, bx = x0 + i * (bw + 1), top = Math.round(h * (i ? 0.18 : 0.08));
    for (let y = top; y < base; y++) for (let x = 0; x < bw; x++) {
      const u = x / Math.max(1, bw - 1), bulge = Math.abs(u - 0.5) > 0.46 && (y - top < 2 || base - y < 2);
      if (bulge) continue;
      const ring = Math.abs(y - (top + (base - top) * 0.25)) < 1 || Math.abs(y - (top + (base - top) * 0.75)) < 1;
      b.set(bx + x, y, ring ? FROST_STONE[1] : u < 0.25 ? W[4] : u < 0.6 ? W[3] : u < 0.85 ? W[2] : W[1]);
    }
  }
  b.outline(FROST_OUTLINE);
  snowCap(b, 2, variant);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 柴堆／原木牆：橫放疊起來的原木（看得到圓的切口），頂上積雪。w、h＝格的像素。 */
export function paintLogs(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, W = FROST_WOOD;
  const r = Math.max(2.5, Math.min(6, h / 5)), rows = Math.max(1, Math.floor((h - 1) / (r * 1.8)));
  for (let j = 0; j < rows; j++) {
    const y = base - r - j * r * 1.75, inset = j * r * 0.6;
    for (let x = Math.round(x0 + inset); x < Math.round(x0 + w - inset); x++) for (let yy = Math.round(y - r); yy <= Math.round(y + r); yy++) {
      const v = (yy - (y - r)) / (2 * r);
      b.set(x, yy, v < 0.3 ? W[4] : v < 0.7 ? W[3] : W[1]);
    }
    for (let x = x0 + inset + r; x < x0 + w - inset - r; x += r * 2.2 + hash2(j, x | 0, variant) * 2) { // 圓的切口
      b.ellipse(x, y, r * 0.8, r * 0.8, W[5], (dx, dy) => (dx * dx + dy * dy < 0.2 ? W[3] : W[5]));
    }
  }
  b.outline(FROST_OUTLINE);
  snowCap(b, 2, variant);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 冰岩冠（首領房外圍的地標）：低矮的岩座，頂上一圈往外張的冰刺（像王冠）。w、h＝格的像素（大約 40×48）。 */
export function paintIceCrown(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, cx = x0 + w / 2, S = FROST_STONE, I = FROST_ICE;
  const seatH = Math.round(h * 0.34), seatY = base - seatH;
  const n = 7;
  for (let i = 0; i < n; i++) { // 冰刺（後面那一圈先畫）
    const u = i / (n - 1), x = x0 + 3 + u * (w - 6), lean = (u - 0.5) * w * 0.3;
    const sh = (h - seatH - 4) * (0.45 + Math.sin(u * Math.PI) * 0.55) * (0.85 + hash2(i, variant, 89) * 0.15);
    const by = seatY + 3, wd = Math.max(2, w / 14);
    b.polygon([[x - wd, by], [x + lean, by - sh], [x + wd, by]], I[2], (xx) => (xx < x + lean * 0.5 - wd * 0.2 ? I[4] : xx < x + lean * 0.5 + wd * 0.4 ? I[3] : I[1]));
    b.set(Math.round(x + lean), Math.round(by - sh) + 1, I[5]);
  }
  b.ellipse(cx, seatY + seatH * 0.5, w / 2 - 1, seatH * 0.55, S[2], (dx, dy) => { // 岩座
    const l = -dx * 0.6 - dy * 0.6 + (hash2(Math.round(dx * 6), Math.round(dy * 6), variant) - 0.5) * 0.4;
    return dy > 0.6 ? S[0] : l > 0.45 ? S[4] : l > 0 ? S[3] : l > -0.45 ? S[2] : S[1];
  });
  b.ellipse(cx, seatY + 2, w / 2 - 4, Math.max(2, seatH * 0.2), FROST_SNOW[3], (dx, dy) => (dy < 0 ? FROST_SNOW[5] : dx > 0.5 ? FROST_SNOW[2] : FROST_SNOW[4])); // 岩座頂上的雪
  return done(b, Math.round(cx), base + 1);
}

/** 矮石避風牆（起點房的地標）：扁石一層層錯開疊起來，頂上厚厚一層雪。w、h＝格的像素（大約 64×24）。 */
export function paintWindbreak(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, S = FROST_STONE;
  const rowH = Math.max(4, Math.round(h / 4));
  for (let y = 3; y < base; y++) {
    const row = Math.floor((base - y) / rowH), off = (row % 2) * 6, inset = Math.round(row * 1.5);
    for (let x = inset; x < w - inset; x++) {
      const seam = (x + off) % 12 === 0 || (base - y) % rowH === 0;
      const n = hash2((x + off) / 12 | 0, row, variant);
      const u = x / w;
      b.set(x0 + x, y, seam ? S[0] : n > 0.75 ? S[4] : u < 0.25 ? S[3] : n > 0.4 ? S[2] : S[1]);
    }
  }
  b.outline(FROST_OUTLINE);
  snowCap(b, Math.max(3, Math.round(h * 0.2)), variant);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 色盤（給共用的 scenery_kit.js）。 */
export const FROST_KIT = { pal: FROST_STONE, accent: "#1c2438", outline: FROST_OUTLINE, wood: FROST_WOOD };
const ICE_KIT = { pal: FROST_ICE, accent: FROST_ICE[1], outline: FROST_OUTLINE };

/** 鋪雪：給共用的 scenery_kit.js 畫好之後用（石碑、柵欄……）。 */
export const withSnow = (r, depth, variant) => { const p = padOutline(r); snowCap(p.buf, depth, variant); return p; };
