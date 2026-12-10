// 霜燧峰（Zone_SnowMountain，主題 "snowmountain"）HD-2D 景物立牌的像素圖（issue #42；重做 2026-12-09，docs/hd2d/R4_FROSTFLINT.md）（各項見下面的規則與細節）；第六輪加視覺包植物的畫法 paintMeasuredPlant 與深處的霜柱 paintFrostSpire（檔尾）。
// 呼叫者：zone_snowmountain_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「src/render/zone_packs/zone_snowmountain_scene_sprites.js」。

import { PixelBuffer, hash2, pack } from "../pixel.js";

export const FROST_OUTLINE = "#0b0f1a";
/** 藍灰石（6 階由暗到亮；規格的 #303A55 #536C86 一帶）。 */
export const FROST_STONE = ["#1a2033", "#262f47", "#36425e", "#4c5d7a", "#6a7f99", "#8ea3b8"];
/** 積雪（6 階；規格的 #9AB6C7 #E2ECE9）。亮的那兩階偏藍一點，不會比可走的壓實雪更刺眼。 */
export const FROST_SNOW = ["#5f7790", "#7b93aa", "#9ab0c4", "#b9cbd8", "#d3e0e6", "#e6eeef"];
/** 冰（6 階由深到淺）。 */
export const FROST_ICE = ["#1f3854", "#2f5472", "#4a7a96", "#6e9db5", "#a2c6d4", "#d6ebf0"];
/** 黑曜石的晶簇：近黑的藍，亮面帶一點冷青。 */
export const FROST_OBSIDIAN = ["#0e1220", "#171d30", "#232c45", "#33405e", "#4f6584", "#7c97b3"];
/** 雪松的針葉：深的藍綠（藍 ≥ 綠，不是暮穗林的綠）。 */
const NEEDLE = ["#0b141c", "#122029", "#1a2c37", "#233a45", "#2f4b54", "#40605f"];
/** 木頭（圖騰、木桶、柴堆、木板）：冷掉的灰褐。 */
export const FROST_WOOD = ["#1c1718", "#2d2425", "#433534", "#5a4843", "#745f56", "#8f7a6c"];
/** 切開的木頭（柴堆的切口、木板的端面）：比樹皮亮一點的灰黃。 */
const CUT_WOOD = ["#4a3d36", "#6b5a4c", "#8a765f", "#a58f74"];
/** 圖騰的顏料（褪色的紅與藍）。 */
const TOTEM_PAINT = ["#5e3434", "#8a5048", "#344e6e", "#5a7896"];
/** 商人的暖布包（規格「商人使用暖布包」）：褪色的赭紅與芥黃。 */
const CLOTH = [["#3e2424", "#64382f", "#8a5240", "#a8705a"], ["#3e3420", "#665632", "#8c7646", "#ab9462"]];

const done = (b, ax, ay) => { b.outline(FROST_OUTLINE); return { buf: b, ax, ay }; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** 四邊各多留 1 像素再描外框：畫到格邊上的像素也有一圈深色外框。回傳新的 { buf, ax, ay }。 */
export function padOutline(r, outline = FROST_OUTLINE) {
  const src = r.buf, b = new PixelBuffer(src.w + 2, src.h + 2);
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const v = src.data[y * src.w + x]; if (v) b.data[(y + 1) * b.w + x + 1] = v; }
  b.outline(outline);
  return { buf: b, ax: r.ax + 1, ay: r.ay + 1 };
}

/**
 * 在已經畫好（含外框）的立牌頂上鋪一層雪：每一行找最上面那個不透明的像素（外框），往下 depth 個像素換成雪（左亮右暗、一團一團的厚薄），雪的下緣多一排影子。
 * 只蓋「上面那一圈」：像素上方是透明的才算頂（側面不鋪）。回傳同一個 buf。
 */
export function snowCap(b, depth, variant, outline = FROST_OUTLINE) {
  const W = b.w, H = b.h, edge = new Int32Array(W).fill(-1), line = pack(outline), shadow = pack(FROST_STONE[1]);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (b.data[y * W + x]) { edge[x] = y; break; }
  const xs = [...edge.keys()].filter((x) => edge[x] >= 0);
  if (!xs.length) return b;
  const x0 = xs[0], x1 = xs[xs.length - 1];
  for (const x of xs) {
    const u = (x - x0) / Math.max(1, x1 - x0);
    const clump = Math.sin((x + variant * 5) * 0.55) * 0.8 + hash2(x >> 1, 5, variant) * 1.6; // 一團一團的厚薄
    const drip = Math.max(1, Math.round(depth + clump - 0.6)) - (x === x0 || x === x1 ? depth : 0);
    let k = 1, y = edge[x] + 1;
    for (; k <= drip && y < H && b.data[y * W + x]; y++) {
      if (b.data[y * W + x] === line) continue; // 斜的輪廓：外框在這一行往下疊了好幾格，留著（雪鋪在外框裡面）
      b.set(x, y, k === 1 ? (u < 0.55 ? FROST_SNOW[5] : FROST_SNOW[4]) : u < 0.3 ? FROST_SNOW[4] : u < 0.75 ? FROST_SNOW[3] : FROST_SNOW[2]);
      k++;
    }
    if (k > 1 && y < H && b.data[y * W + x] && b.data[y * W + x] !== line) b.data[y * W + x] = shadow; // 雪下的影子
  }
  return b;
}

/** 一團雪（實心的扁圓＋上緣亮、右下暗）：腳下的雪堆、木桶頂上的雪……。 */
function snowLump(b, cx, cy, rx, ry, seed = 0) {
  b.ellipse(cx, cy, rx, ry, FROST_SNOW[3], (dx, dy) => {
    const l = -dx * 0.55 - dy * 0.85 + (hash2(Math.round(dx * 9), Math.round(dy * 5), seed) - 0.5) * 0.25;
    return l > 0.55 ? FROST_SNOW[5] : l > 0.1 ? FROST_SNOW[4] : l > -0.45 ? FROST_SNOW[3] : FROST_SNOW[2];
  });
}

// ─────────────────────────────── 雪松 ───────────────────────────────

/**
 * 積雪的雪松：一層層往下垂的枝葉（每層邊緣是幾簇往下尖的枝梢、針葉有斜的紋路），每一層的上面積著一團一團的雪（亮的上緣＋雪下的影子），
 * 頂上細細的樹尖、下面露一截樹幹與根部的雪堆。short＝矮的那一種（鏡頭那一側的架子：腳底到樹尖 80–96 像素，頂端剛好接近地板）。
 */
export function paintSnowPine(variant, short = false) {
  const h1 = hash2(variant, 1, 81), h2 = hash2(variant, 2, 81), h3 = hash2(variant, 3, 81);
  const tiers = short ? 4 + Math.floor(h1 * 2) : 5 + Math.floor(h1 * 3);
  const W = short ? 50 + Math.round(h2 * 14) : 50 + Math.round(h2 * 22);
  const H = short ? 83 + (variant % 3) * 8 : 104 + tiers * 6 + Math.round(h3 * 14);
  const b = new PixelBuffer(W, H), cx = Math.round(W / 2), base = H - 3;
  // 樹幹（下面露一截）：左亮右暗、樹皮一段一段
  const tw = 2 + (variant % 2), trunkTop = base - (short ? 16 : 24);
  for (let y = trunkTop; y < base; y++) for (let x = cx - tw; x <= cx + tw; x++) {
    const u = (x - (cx - tw)) / (tw * 2), seam = hash2(x, y >> 2, variant) > 0.82;
    b.set(x, y, u < 0.25 ? FROST_WOOD[3] : u > 0.75 ? FROST_WOOD[0] : seam ? FROST_WOOD[1] : FROST_WOOD[2]);
  }
  for (const s of [-1, 1]) { b.set(cx + s * (tw + 1), base - 1, FROST_WOOD[1]); b.set(cx + s * (tw + 2), base - 1, FROST_WOOD[1]); } // 根
  const top = 3, bottom = base - (short ? 10 : 14), span = bottom - top;
  for (let i = tiers - 1; i >= 0; i--) { // 由下往上畫（上面的層蓋住下面那層的上半）
    const f = (i + 1) / tiers; // 0 → 1：上 → 下
    const yTop = top + span * (i / tiers) * 0.86 - (i ? 2 : 0), yBot = top + span * f;
    const half = (W / 2 - 2) * (0.22 + f * 0.78) * (0.92 + hash2(i, variant, 82) * 0.08);
    const off = i ? Math.round((hash2(i, variant, 87) - 0.5) * 3) : 0; // 每層中心左右偏一點（不是整齊的三角形）
    tier(b, cx + off, yTop, yBot, half, variant * 13 + i, i === 0);
  }
  snowLump(b, cx, base - 1, tw * 3.4, 2.4, variant); // 根部的雪堆
  return done(b, cx, base);
}

/** 雪松的一層枝葉：頂點 (cx, yTop)，下緣在 yBot、半寬 half，下緣一簇簇往下尖的枝梢；上面積雪。spire＝最上面那一層（細長的樹尖）。 */
function tier(b, cx, yTop, yBot, half, seed, spire, fill = (pts, c, shade) => b.polygon(pts, c, shade)) { // fill＝填多邊形的方法（量測的大雪松用 scanPoly：同樣的像素、快很多）
  const n = Math.max(3, Math.round(half / 4)); // 下緣的枝梢數
  const pts = [[cx, yTop]];
  const sag = (t) => Math.sin(t * Math.PI) * 1.5; // 枝條往下垂：外側比中間低一點
  pts.push([cx + half * 0.55, yTop + (yBot - yTop) * 0.55]);
  for (let k = 0; k <= n * 2; k++) {
    const t = k / (n * 2), x = cx + half - t * half * 2, tip = k % 2 === 0;
    const y = yBot - (tip ? 0 : 3 + hash2(k, seed, 83) * 3) + sag(t) - Math.abs(t - 0.5) * 3;
    pts.push([x + (tip ? (t < 0.5 ? 1 : -1) * 0.5 : 0), y + (tip ? 1 + hash2(k, seed, 84) * 2 : 0)]);
  }
  pts.push([cx - half * 0.55, yTop + (yBot - yTop) * 0.55]);
  const H = yBot - yTop;
  fill(pts, NEEDLE[2], (x, y) => {
    const dx = (x - cx) / Math.max(1, half), dy = (y - yTop) / Math.max(1, H);
    const stroke = ((x * (dx < 0 ? 1 : -1) + y * 2) & 3) === 0; // 針葉的斜紋（左邊往左下、右邊往右下）
    const nz = hash2(x >> 1, y >> 1, seed);
    const l = -dx * 0.75 + (0.45 - dy) * 0.7 + (nz - 0.5) * 0.35 - (stroke ? 0.25 : 0);
    return l > 0.55 ? NEEDLE[5] : l > 0.2 ? NEEDLE[4] : l > -0.2 ? NEEDLE[3] : l > -0.6 ? NEEDLE[2] : dy > 0.85 ? NEEDLE[0] : NEEDLE[1];
  });
  // 積雪：這一層上半蓋一片雪（往下到 55–65% 的高度，下緣一團一團往下垂），上面的層蓋住頂端以後，看得到的就是每層中間一條波浪狀的雪；
  // 左邊受光最亮、右邊是陰影裡的藍灰雪；雪的下緣一排暗的影子，偶爾幾根針葉的尖戳出雪面。
  const x0 = Math.round(cx - half), x1 = Math.round(cx + half), shadow = pack(NEEDLE[0]);
  for (let x = x0; x <= x1; x++) {
    const t = (x - cx) / Math.max(1, half);
    let yEdge = Math.floor(yTop);
    while (yEdge < yBot && !b.get(x, yEdge)) yEdge++;
    if (yEdge >= yBot - 1) continue;
    const scallop = Math.abs(Math.sin((x - x0) * (Math.PI / 5) + seed)) * 2.6 + hash2(x >> 1, seed, 85) * 1.2;
    const yS = Math.min(yBot - 2, Math.round(yTop + H * ((spire ? 0.5 : 0.6) + Math.abs(t) * 0.08) + scallop - 1));
    if (Math.abs(t) > 0.93 && yS - yEdge < 2) continue;
    for (let y = yEdge; y <= yS; y++) {
      if (!b.get(x, y)) continue;
      if (y > yEdge + 1 && hash2(x, y, seed + 7) > 0.9) continue; // 針葉戳出雪面
      const k = y - yEdge, v = (y - yEdge) / Math.max(1, yS - yEdge);
      b.set(x, y, k === 0 ? (t < 0.2 ? FROST_SNOW[5] : FROST_SNOW[3]) : t < -0.35 ? (v < 0.6 ? FROST_SNOW[5] : FROST_SNOW[4]) : t < 0.25 ? (v < 0.5 ? FROST_SNOW[4] : FROST_SNOW[3]) : v < 0.5 ? FROST_SNOW[2] : FROST_SNOW[1]);
    }
    if (b.get(x, yS + 1)) b.data[(yS + 1) * b.w + x] = shadow;
  }
}

/** 架子上的矮雪松（鏡頭那一側：頂端剛好接近地板）。 */
export const paintShelfPine = (variant) => paintSnowPine(variant, true);

/** 覆雪的矮杜松：貼地的一叢藍綠色枝葉（後排兩三團、前排兩三團，圓的、互相疊），每團頂上一塊雪。大約 2 單位寬、1.3 單位高。 */
export function paintJuniper(variant) {
  const W = 32 + (variant % 2) * 8, H = 22 + (variant % 2) * 2, b = new PixelBuffer(W, H), base = H - 2;
  const blobs = [];
  for (let row = 0; row < 2; row++) {
    const n = 2 + ((variant + row) % 2);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5 + (row ? 0 : 0.25)) / (n + (row ? 0 : 0.5)), r = 5 + hash2(i, variant + row, 91) * 3 + (row ? 0 : 1);
      blobs.push({ x: 3 + u * (W - 6), y: base - r - (row ? 0 : r * 0.9), r, seed: variant * 9 + row * 3 + i });
    }
  }
  for (const c of blobs) b.ellipse(c.x, c.y, c.r * 1.15, c.r, NEEDLE[3], (dx, dy) => {
    const l = -dx * 0.55 - dy * 0.75 + (hash2(Math.round(dx * 6), Math.round(dy * 6), c.seed) - 0.5) * 0.55;
    if (dy < -0.55 && l > -0.1) return l > 0.5 ? FROST_SNOW[5] : FROST_SNOW[4]; // 頂上的雪
    if (dy < -0.3 && l > 0.1) return FROST_SNOW[2];
    return l > 0.45 ? NEEDLE[5] : l > 0.05 ? NEEDLE[4] : l > -0.45 ? NEEDLE[3] : NEEDLE[1];
  });
  return padOutline(done(b, Math.round(W / 2), base + 1));
}

// ─────────────────────────────── 石頭與冰 ───────────────────────────────

/**
 * 積雪的小岩石：一塊有稜角的石頭（7–9 個角的外形，從左上的稜線切成幾個面，面向左上的亮、向右下的暗），朝上的面積雪、雪的邊是鋸齒的。w、h＝格的像素。
 */
export function paintSnowRock(w, h, variant, pal = FROST_STONE) {
  const b = new PixelBuffer(w + 2, h + 2), cx = 1 + w / 2, base = h, rx = w / 2 - 0.5, ry = (h - 1) / 2, cy = base - ry;
  const n = 7 + (variant % 3), pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash2(i, variant, 92) * 0.5, k = 0.8 + hash2(i, variant, 93) * 0.2;
    pts.push([cx + Math.cos(a) * rx * k, Math.min(base, cy + Math.sin(a) * ry * k * (Math.sin(a) > 0 ? 1.15 : 1))]);
  }
  const peak = [cx - rx * 0.18 + (hash2(variant, 1, 94) - 0.5) * rx * 0.3, cy - ry * 0.35]; // 稜線交會的那一點（左上）
  const facets = pts.map((p, i) => [peak, p, pts[(i + 1) % n]]);
  facets.forEach(([p, a, c], i) => {
    const mx = (a[0] + c[0]) / 2 - p[0], my = (a[1] + c[1]) / 2 - p[1], len = Math.hypot(mx, my) || 1;
    const l = (-mx * 0.6 - my * 0.9) / len + (hash2(i, variant, 95) - 0.5) * 0.3; // 面朝左上＝亮
    const tone = l > 0.55 ? 5 : l > 0.15 ? 4 : l > -0.25 ? 3 : l > -0.6 ? 2 : 1;
    b.polygon([p, a, c], pal[tone], (x, y) => (hash2(x >> 1, y >> 1, variant + i) > 0.9 ? pal[Math.max(1, tone - 1)] : y > base - 2 ? pal[Math.max(0, tone - 2)] : pal[tone]));
  });
  for (const [, a] of facets) b.line(peak[0], peak[1], a[0], a[1], pal[1], 1); // 稜線（暗的一條）
  // 朝上的面積雪：在 peak 的高度以上、外形的上半，雪的下緣照雜湊鋸齒
  const snowLine = (x) => peak[1] + 2 + Math.round(hash2(x >> 1, variant, 96) * 3) - Math.abs(x - peak[0]) * 0.18;
  for (let x = 0; x < b.w; x++) for (let y = 0; y < b.h; y++) {
    if (!b.get(x, y)) continue;
    if (y > snowLine(x)) break;
    const u = (x - 1) / w;
    b.set(x, y, y === 0 || !b.get(x, y - 1) ? FROST_SNOW[5] : u < 0.45 ? FROST_SNOW[4] : u < 0.75 ? FROST_SNOW[3] : FROST_SNOW[2]);
  }
  return padOutline(done(b, Math.round(cx), base + 1));
}

/** 冰晶的一根六角柱（側面看：左面亮、前面中間、右面暗、尖端兩個小面，左前的稜一條高光，靠底部顏色深、往尖端變淺）。 */
function prism(b, bx, base, h, lean, wd, pal, seed) {
  const tx = bx + lean, ty = base - h, tip = wd * 1.1;
  const shade = (x, y) => {
    const t = (base - y) / Math.max(1, h), mid = bx + (tx - bx) * t, s = (x - mid) / wd;
    const deep = t < 0.25 ? -1 : 0; // 底部深一點（冰裡面的藍）
    const face = s < -0.35 ? 4 : s < 0.2 ? 3 : 2;
    return pal[clamp(face + deep + (y < ty + tip ? 1 : 0), 1, 5)];
  };
  b.polygon([[bx - wd, base], [tx - wd * 0.8, ty + tip], [tx, ty], [tx + wd * 0.8, ty + tip], [bx + wd, base]], pal[2], shade);
  b.line(tx - wd * 0.35, ty + tip * 0.6, bx - wd * 0.4, base - 2, pal[5], 1); // 左前的稜：高光
  b.line(tx + wd * 0.25, ty + tip, bx + wd * 0.35, base - 1, pal[1], 1); // 右邊的稜：暗
  b.set(Math.round(tx), Math.round(ty) + 1, pal[5]);
  if (hash2(seed, 3, 97) > 0.5) b.set(Math.round(tx - wd * 0.3), Math.round(ty + h * 0.45), "#ffffff"); // 一個閃光點
}

/**
 * 冰晶簇：幾根高低不一、往外斜的六角晶柱（中間高、兩邊矮），旁邊幾根小碎晶，底下一圈一團一團的雪。w、h＝格的像素。
 * pal＝FROST_ICE（冰）或 FROST_OBSIDIAN（黑曜石）。
 */
export function paintCrystal(w, h, variant, pal = FROST_ICE) {
  const b = new PixelBuffer(w + 2, h + 2), base = h - 1, x0 = 1;
  const n = Math.max(2, Math.min(7, Math.round(w / 7) + Math.floor(hash2(variant, 1, 84) * 2)));
  const cols = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, mid = 1 - Math.abs(u - 0.5) * 1.6;
    cols.push({ x: x0 + w * (0.14 + 0.72 * u), h: (h - 4) * (0.4 + mid * 0.6) * (0.8 + hash2(i, variant, 85) * 0.2), lean: (u - 0.5) * w * 0.32 + (hash2(variant, i, 86) - 0.5) * 3, wd: Math.max(1.8, (w / n) * (0.48 + mid * 0.22)) });
  }
  cols.sort((a, c) => c.h - a.h); // 高的（後面的）先畫
  cols.forEach((c, i) => prism(b, c.x, base, c.h, c.lean, c.wd, pal, variant * 7 + i));
  for (let k = 0; k < 2; k++) { // 腳邊的小碎晶
    const sx = x0 + (k ? w * 0.86 : w * 0.1), sh = Math.max(3, h * 0.16);
    prism(b, sx, base, sh, (k ? 1 : -1) * sh * 0.5, Math.max(1.2, w / 16), pal, variant + k);
  }
  for (let k = 0; k < 3; k++) snowLump(b, x0 + w * (0.22 + k * 0.28), base, w * 0.2, Math.max(1.6, h * 0.05), variant + k); // 腳下的雪
  return padOutline(done(b, Math.round(x0 + w / 2), base + 1));
}

/**
 * 浮冰／冰塊：一塊不規則的厚冰板——頂面（淺、有裂紋、一兩塊雪）是個扁的多邊形，正面沿著頂面的前緣往下（深藍、直的折光紋、底部更暗），交界一條亮的稜。w、h＝格的像素。
 */
export function paintIceFloe(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, I = FROST_ICE;
  const thick = Math.max(3, Math.round(h * 0.28)), topH = h - thick - 1, cy = 1 + topH / 2, n = 9;
  const pts = [];
  for (let i = 0; i < n; i++) { // 不規則的板子（每個角各自往內縮一點，不是圓的）
    const a = (i / n) * Math.PI * 2 + 0.2, k = 0.62 + hash2(i, variant, 98) * 0.38;
    pts.push([x0 + w / 2 + Math.cos(a) * (w / 2 - 1) * k, cy + Math.sin(a) * (topH / 2) * k]);
  }
  const frontY = (x) => { // 頂面前緣（下半圈）在 x 的 y
    let best = cy;
    for (let i = 0; i < n; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n]; if (ay < cy && by < cy) continue; if ((x - ax) * (x - bx) <= 0 && ax !== bx) best = Math.max(best, ay + ((by - ay) * (x - ax)) / (bx - ax)); }
    return best;
  };
  for (let x = x0; x < x0 + w; x++) { // 正面：從前緣往下 thick
    const fy = frontY(x + 0.5);
    if (fy <= cy) continue;
    const drop = thick - (hash2(x >> 2, variant, 99) > 0.7 ? 1 : 0);
    for (let y = Math.round(fy); y < Math.round(fy) + drop; y++) {
      const v = (y - fy) / drop, streak = (x + variant * 3) % 5 === 0 && v < 0.8;
      b.set(x, y, v > 0.82 ? I[0] : streak ? I[3] : (x - x0) / w < 0.3 ? I[2] : I[1]);
    }
  }
  b.polygon(pts, I[4], (x, y) => { // 頂面
    const crack = (x * 2 + y * 3 + variant * 5) % 17 === 0 || hash2(x >> 2, y >> 1, variant + 3) > 0.94;
    return crack ? I[2] : (x - x0) / w < 0.55 ? I[4] : I[3];
  });
  for (let x = x0; x < x0 + w; x++) { const fy = Math.round(frontY(x + 0.5)); if (fy > cy && b.get(x, fy)) b.set(x, fy, I[5]); } // 交界的稜
  snowLump(b, x0 + w * 0.32, cy - topH * 0.1, w * 0.14, Math.max(1.4, topH * 0.18), variant); // 頂面的雪
  if (w > 30) snowLump(b, x0 + w * 0.68, cy + topH * 0.05, w * 0.1, Math.max(1.2, topH * 0.14), variant + 1);
  return padOutline(done(b, Math.round(x0 + w / 2), base + 1));
}

// ─────────────────────────────── 木頭 ───────────────────────────────

/**
 * 圖騰柱：一根木柱，一段一張刻出來的臉——突出來的眉骨（亮）、深的眼窩＋一點眼睛的顏料、往外凸出輪廓的鼻／喙、咬著的嘴與牙，
 * 臉的兩邊塗褪色的紅或藍；木紋與裂縫；高的那種頂上一隻鳥頭＋往上翹的翅膀。頂上積雪、腳下一圈雪。w、h＝格的像素。
 */
export function paintTotem(w, h, variant) {
  const b = new PixelBuffer(w + 6, h + 2), x0 = 3, base = h, W = FROST_WOOD;
  const pw = Math.max(7, Math.round(w * 0.74)), px0 = x0 + Math.round((w - pw) / 2), px1 = px0 + pw;
  const wings = h >= 48 && w >= 16, topY = wings ? 8 : 2;
  const wood = (x, y) => { const u = (x - px0) / Math.max(1, pw - 1), grain = hash2(x, y >> 3, variant) > 0.86; return u < 0.2 ? W[4] : u < 0.58 ? (grain ? W[2] : W[3]) : u < 0.84 ? W[2] : W[1]; };
  for (let y = topY; y < base; y++) for (let x = px0; x < px1; x++) b.set(x, y, wood(x, y));
  const seg = Math.max(12, Math.round(pw * 1.35));
  for (let s = 0, y = topY + 2; y + seg <= base - 3; s++, y += seg) { // 一段一張臉
    const red = (s + variant) % 2 === 0, P = red ? [TOTEM_PAINT[0], TOTEM_PAINT[1]] : [TOTEM_PAINT[2], TOTEM_PAINT[3]];
    for (let x = px0; x < px1; x++) { b.set(x, y + seg - 1, W[0]); b.set(x, y + seg - 2, W[1]); } // 段與段之間的深刻線
    const brow = y + Math.round(seg * 0.18);
    for (let x = px0; x < px1; x++) { b.set(x, brow, (x - px0) / pw < 0.55 ? W[5] : W[4]); b.set(x, brow + 1, W[1]); } // 眉骨（上緣亮、下緣影子）
    const ey = brow + 2, ew = Math.max(2, Math.round(pw * 0.28));
    for (const ex of [px0 + 1, px1 - 1 - ew]) for (let k = 0; k < ew; k++) { // 深眼窩、中間一點亮的眼珠、下緣一排顏料
      b.set(ex + k, ey, W[0]); b.set(ex + k, ey + 1, k === Math.floor(ew / 2) ? W[5] : W[0]); b.set(ex + k, ey + 2, W[0]); b.set(ex + k, ey + 3, P[1]);
    }
    const ny = ey + 1, nx = px0 + Math.round(pw / 2), beak = Math.round(seg * 0.3);
    for (let yy = ny; yy < ny + beak; yy++) { b.set(nx - 1, yy, W[5]); b.set(nx, yy, W[3]); } // 鼻樑
    for (let k = 0; k < 3; k++) b.set(px1 + k, ny + beak - 3 + k, k === 2 ? W[1] : W[3]); // 鼻／喙往右凸出輪廓
    const my = y + Math.round(seg * 0.74);
    for (let x = px0 + 1; x < px1 - 1; x++) { b.set(x, my - 1, P[0]); b.set(x, my, W[0]); if ((x - px0) % 2 === 0 && hash2(s, variant, 90) > 0.4) b.set(x, my + 1, W[5]); } // 嘴（上唇塗色、牙）
    for (let yy = brow + 4; yy < my - 1; yy++) { b.set(px0 + 1, yy, P[0]); b.set(px1 - 2, yy, P[0]); } // 臉頰兩邊的顏料（外緣留給外框）
  }
  if (hash2(variant, 9, 99) > 0.4) for (let yy = topY + seg; yy < base - seg / 2; yy++) if (hash2(yy >> 2, variant, 98) > 0.5) b.set(px0 + Math.round(pw * 0.7), yy, W[0]); // 一條乾裂
  if (wings) { // 頂上的鳥：頭（往左的喙）＋兩邊往上翹的翅膀（外側塗色）
    const cx = px0 + pw / 2;
    for (let x = x0 - 1; x < x0 + w + 1; x++) {
      const t = Math.abs(x + 0.5 - cx) / (w / 2 + 1), lift = Math.round(Math.max(0, t - 0.4) * 9);
      for (let k = 0; k < 3; k++) b.set(x, topY + 2 - lift + k, t > 0.68 ? (k ? TOTEM_PAINT[2 + (variant % 2)] : TOTEM_PAINT[3]) : k === 0 ? W[5] : k === 1 ? W[3] : W[1]);
    }
    for (let y = 1; y < topY + 2; y++) for (let x = px0 + 1; x < px1 - 1; x++) b.set(x, y, x - px0 < pw * 0.45 ? W[4] : W[2]); // 頭
    b.set(px0 - 1, 3, W[3]); b.set(px0 - 2, 4, W[2]); b.set(px0 + 2, 3, W[0]); // 喙、眼
  }
  snowLump(b, x0 + w / 2, base - 1, pw * 0.7, 1.6, variant); // 腳下的雪
  b.outline(FROST_OUTLINE);
  snowCap(b, 2, variant);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 木桶（一個或並排兩個）：一片片桶板（直的縫、中間鼓起來比較亮）、上下兩道鐵箍（暗＋一排高光）、桶口的圓邊，頂上一團雪。w、h＝格的像素。 */
export function paintBarrel(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, W = FROST_WOOD;
  const n = w >= h * 1.5 ? 2 : 1;
  for (let i = n - 1; i >= 0; i--) {
    const bw = Math.round(w / n) - (n > 1 ? 1 : 0), bx = x0 + i * (bw + 1), top = Math.round(h * (i ? 0.2 : 0.1)) + 2;
    for (let y = top; y < base; y++) {
      const v = (y - top) / Math.max(1, base - top), bulge = Math.sin(v * Math.PI) * 1.2;
      for (let x = -Math.round(bulge); x < bw + Math.round(bulge); x++) {
        const u = (x + bulge) / (bw + bulge * 2), stave = (x + 1) % 4 === 0;
        const hoop = Math.abs(v - 0.22) < 0.07 || Math.abs(v - 0.78) < 0.07, hoopHi = Math.abs(v - 0.19) < 0.035 || Math.abs(v - 0.75) < 0.035;
        const tone = u < 0.2 ? 4 : u < 0.55 ? 3 : u < 0.8 ? 2 : 1;
        b.set(bx + x, y, hoop ? (hoopHi && u < 0.6 ? FROST_STONE[4] : FROST_STONE[1]) : stave ? W[Math.max(0, tone - 2)] : W[tone]);
      }
    }
    b.ellipse(bx + bw / 2, top, bw / 2, 2, W[1], (dx, dy) => (Math.abs(dx) > 0.75 || dy < -0.3 ? W[4] : W[1])); // 桶口
  }
  b.outline(FROST_OUTLINE);
  snowCap(b, 2, variant);
  return padOutline({ buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 }); // 鼓起來的桶身會畫到格邊：多留一圈再描框
}

/** 柴堆／原木牆：疊成一堆的原木，看得到一個個圓的切口（樹皮一圈、亮的木頭、一兩道年輪、中心一點），縫是暗的，頂上積雪。w、h＝格的像素。 */
export function paintLogs(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h;
  const r = clamp(h / 6, 2.6, 5.5), rows = Math.max(1, Math.floor((h - 2) / (r * 1.75)));
  for (let j = 0; j < rows; j++) {
    const y = base - r - j * r * 1.72, inset = j * r * 0.95, per = Math.max(1, Math.floor((w - inset * 2) / (r * 2.05)));
    for (let k = 0; k < per; k++) {
      const x = x0 + inset + r + k * r * 2.05 + (hash2(j, k, variant) - 0.5);
      const rr = r * (0.88 + hash2(k, j, variant + 1) * 0.14);
      b.ellipse(x, y, rr, rr, FROST_WOOD[1], (dx, dy) => {
        const d = Math.hypot(dx, dy);
        if (d > 0.78) return dx + dy < -0.3 ? FROST_WOOD[3] : FROST_WOOD[1]; // 樹皮
        if (d < 0.14) return CUT_WOOD[0]; // 中心
        if (Math.abs(d - 0.45) < 0.08) return CUT_WOOD[1]; // 年輪
        return dx + dy < 0 ? CUT_WOOD[3] : CUT_WOOD[2];
      });
    }
  }
  b.outline(FROST_OUTLINE);
  snowCap(b, 2, variant);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 木板堆（規格的 pf_plankpile）：幾層長短不一、錯開疊起來的木板（看得到板子的端面），中間一條綁繩，頂上積雪。w、h＝格的像素。 */
export function paintPlankPile(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, W = FROST_WOOD;
  const th = Math.max(3, Math.round(h / 7)), layers = Math.max(2, Math.floor((h - 2) / th));
  for (let j = 0; j < layers; j++) {
    const y1 = base - j * th, y0 = y1 - th, shift = Math.round((hash2(j, variant, 101) - 0.5) * w * 0.18), shrink = Math.round(j * w * 0.04);
    const a = x0 + shrink + Math.max(0, shift), c = x0 + w - shrink + Math.min(0, shift);
    for (let y = y0; y < y1; y++) for (let x = a; x < c; x++) {
      const endFace = x >= c - 3; // 右邊的端面（切口，亮）
      b.set(x, y, y === y1 - 1 ? W[0] : endFace ? (y === y0 ? CUT_WOOD[3] : CUT_WOOD[2]) : y === y0 ? W[4] : hash2(x >> 2, y, variant + j) > 0.85 ? W[2] : W[3]);
    }
  }
  const rope = x0 + Math.round(w * 0.32);
  for (let y = base - layers * th; y < base; y++) { b.set(rope, y, "#6f6550"); b.set(rope + 1, y, "#4a4336"); }
  b.outline(FROST_OUTLINE);
  snowCap(b, 2, variant);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

// ─────────────────────────────── 規格的地標 ───────────────────────────────

/** 冰岩冠（首領房外圍的地標）：低矮的積雪岩座，頂上一圈往外張的冰晶柱（像王冠，中間高、兩邊往外斜）。w、h＝格的像素（大約 40×48）。 */
export function paintIceCrown(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, cx = x0 + w / 2;
  const seatH = Math.round(h * 0.32), seatY = base - seatH, n = 7;
  for (let i = 0; i < n; i++) { // 冰晶柱（後面那一圈先畫：照高度排）
    const u = i / (n - 1), x = x0 + 4 + u * (w - 8), lean = (u - 0.5) * w * 0.42;
    const sh = (h - seatH - 2) * (0.42 + Math.sin(u * Math.PI) * 0.58) * (0.85 + hash2(i, variant, 89) * 0.15);
    prism(b, x, seatY + 4, sh, lean, Math.max(1.8, w / 15), FROST_ICE, variant * 5 + i);
  }
  const seat = paintSnowRock(w - 2, seatH + 4, variant + 3); // 岩座：同積雪岩的畫法
  for (let y = 0; y < seat.buf.h; y++) for (let x = 0; x < seat.buf.w; x++) { const v = seat.buf.data[y * seat.buf.w + x]; if (v) b.data[(base - seat.buf.h + 1 + y) * b.w + x0 + x] = v; }
  return padOutline(done(b, Math.round(cx), base + 1));
}

/** 矮石避風牆（起點房的地標）：大小不一的扁石疊起來（每塊各自有亮面與影子、石縫暗），迎風的左邊與頂上積著厚雪。w、h＝格的像素（大約 88×24）。 */
export function paintWindbreak(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, S = FROST_STONE;
  const rowH = Math.max(5, Math.round(h / 3.4));
  for (let row = 0, y1 = base; y1 > 4; row++, y1 -= rowH) {
    const inset = Math.round(row * 2.2);
    let x = inset + (row % 2) * 4;
    for (let k = 0; x < w - inset; k++) {
      const sw = 7 + Math.floor(hash2(k, row, variant) * 9), sh = rowH - (hash2(row, k, variant + 1) > 0.6 ? 1 : 0);
      const xa = x0 + x, xb = Math.min(x0 + w - inset, xa + sw);
      b.polygon([[xa + 1, y1 - sh], [xb - 1, y1 - sh], [xb, y1 - sh + 2], [xb, y1], [xa, y1], [xa, y1 - sh + 2]], S[3], (px, py) => {
        const u = (px - xa) / Math.max(1, xb - xa), v = (py - (y1 - sh)) / sh;
        return v < 0.2 ? S[5] : u < 0.25 ? S[4] : v > 0.8 || u > 0.85 ? S[1] : hash2(px >> 1, py >> 1, variant + k) > 0.85 ? S[2] : S[3];
      });
      x += sw + 1;
    }
  }
  b.outline(FROST_OUTLINE);
  snowCap(b, Math.max(3, Math.round(h * 0.22)), variant);
  for (let k = 0; k < 2; k++) snowLump(b, x0 + 3 + k * 4, base - 3 - k * 3, 5 - k, 4 - k, variant + k); // 迎風那一邊的雪堆
  return padOutline({ buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 });
}

/** 商人的暖布包（規格「商人使用暖布包」）：兩三個綁起來的布包（赭紅、芥黃，布的皺褶、綁繩），頂上一點雪。w、h＝格的像素（大約 40×24）。 */
export function paintClothBundle(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, n = 2 + (variant % 2);
  for (let i = n - 1; i >= 0; i--) {
    const P = CLOTH[(i + variant) % 2], bw = (w / n) * 1.25, cx = x0 + (i + 0.5) * (w / n), bh = (h - 3) * (i === 1 ? 1 : 0.8);
    b.ellipse(cx, base - bh / 2, bw / 2, bh / 2, P[2], (dx, dy) => {
      const fold = Math.sin((dx * 3 + dy) * 3.2 + i) > 0.75; // 布的皺褶
      const l = -dx * 0.6 - dy * 0.7;
      return fold ? P[1] : l > 0.5 ? P[3] : l > -0.2 ? P[2] : l > -0.6 ? P[1] : P[0];
    });
    for (let y = Math.round(base - bh); y < base; y++) b.set(Math.round(cx), y, "#2a2220"); // 綁繩
    b.set(Math.round(cx) - 1, Math.round(base - bh) + 1, "#6f6550"); b.set(Math.round(cx) + 1, Math.round(base - bh) + 1, "#6f6550"); // 繩結
  }
  b.outline(FROST_OUTLINE);
  snowCap(b, 1, variant);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/**
 * 積雪的石碑（規格的 Pedestal＝平頂、RuneStone＝圓頂）：一塊微微收窄的立石（左邊一條受光的側面、正面兩階、右邊暗），邊角崩掉幾處，
 * 正面刻一列符文（刻痕暗、下緣一排亮），一兩道裂縫；頂上積雪、腳下一團雪。w、h＝格的像素；style＝"flat"／"round"。
 */
export function paintSnowStele(w, h, variant, style = "flat") {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, base = h, S = FROST_STONE;
  const sw = Math.max(8, Math.round(w * 0.8)), sx0 = x0 + Math.round((w - sw) / 2), top = 2, taper = Math.max(1, Math.round(sw * 0.08));
  const left = (y) => sx0 + Math.round(taper * (1 - (y - top) / (base - top))), right = (y) => sx0 + sw - 1 - Math.round(taper * (1 - (y - top) / (base - top)));
  for (let y = top; y < base; y++) {
    const l = left(y), r = right(y), span = r - l;
    for (let x = l; x <= r; x++) {
      if (style === "round") { const dx = (x - (l + r) / 2) / (span / 2), dy = (y - top) / (span / 2); if (dy < 1 && dx * dx + (1 - dy) * (1 - dy) > 1) continue; }
      else if ((y - top < 2 && (x - l < 2 - (y - top) || r - x < 2 - (y - top))) || (hash2(x, y, variant) > 0.985 && (x === l || x === r))) continue; // 崩掉的角
      const u = (x - l) / Math.max(1, span), chip = hash2(x >> 1, y >> 1, variant + 5) > 0.9;
      b.set(x, y, u < 0.14 ? S[5] : u < 0.5 ? (chip ? S[3] : S[4]) : u < 0.86 ? (chip ? S[2] : S[3]) : S[1]);
    }
  }
  const gx0 = sx0 + Math.round(sw * 0.3), gx1 = sx0 + sw - Math.round(sw * 0.3);
  for (let y = top + Math.round(sw * 0.45), k = 0; y < base - 6; y += 6, k++) { // 一列符文：每個字是幾條短刻痕（暗）＋下緣亮一排
    for (let x = gx0; x < gx1; x++) {
      const bit = hash2(x - gx0, k, variant + 11) > 0.45;
      if (bit) { b.set(x, y, S[0]); b.set(x, y + 1, S[5]); }
      if (hash2(k, x, variant + 13) > 0.7) { b.set(x, y - 1, S[0]); b.set(x, y - 2, S[0]); }
    }
  }
  if (hash2(variant, 2, 15) > 0.4) for (let y = top + 3, x = sx0 + Math.round(sw * 0.75); y < base - 3; y++) { if (hash2(y >> 2, variant, 17) > 0.5) x += hash2(y, variant, 19) > 0.5 ? 1 : -1; if (b.get(x, y)) b.set(x, y, S[0]); } // 一道裂縫
  snowLump(b, x0 + w / 2, base - 1, sw * 0.65, 1.8, variant);
  b.outline(FROST_OUTLINE);
  snowCap(b, Math.max(2, Math.round(sw * 0.14)), variant);
  return padOutline({ buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 });
}

/** 色盤（給共用的 scenery_kit.js）。 */
export const FROST_KIT = { pal: FROST_STONE, accent: "#1c2438", outline: FROST_OUTLINE, wood: FROST_WOOD };

/** 鋪雪：給共用的 scenery_kit.js 畫好之後用（石碑、柵欄……）。 */
export const withSnow = (r, depth, variant) => { const p = padOutline(r); snowCap(p.buf, depth, variant); return p; };

// ─────────────────────────────── 第六輪：視覺包的植物（量測地形的房間） ───────────────────────────────

/**
 * 視覺包植物的霜燧峰畫法（區域色盤的 painter，plant_sprites.js 的 paintPlant 呼叫）：kind＝shapeOf 的結果、w×h＝單位。
 * 樹＝照量到的大小畫的積雪雪松（同 paintSnowPine 一層層的枝葉與積雪，不是預設那種沒有雪的深色針葉樹）、高瘦的層多一點；
 * 灌木＝覆雪的矮杜松叢；岩石＝積雪的小岩石。草、花回傳 null（照預設畫，顏色是色盤的）。
 * 上面的 paintSnowPine、paintJuniper 沒動（舊房間的格一個像素都不變）。
 */
export function paintMeasuredPlant(kind, w, h, seed) {
  const W = Math.round(w * 16), H = Math.round(h * 16);
  if (kind === "tree" || kind === "tall") return snowCedar(W, H, seed, kind === "tall");
  if (kind === "shrub") return snowShrub(W, H, seed);
  if (kind === "rock") return paintSnowRock(Math.max(8, W), Math.max(6, H), seed % 3);
  return null;
}

/**
 * 掃描線填多邊形：跟 PixelBuffer.polygon 一樣用像素中心判斷（奇偶規則），每一行只算一次交點（polygon 每個像素都把每條邊算一遍；量測的雪松有到 80×200 像素、幾十個角）。
 */
function scanPoly(b, pts, color, shade) {
  const ys = pts.map((q) => q[1]), n = pts.length;
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(b.h - 1, Math.ceil(Math.max(...ys))); y++) {
    const yc = y + 0.5, xs = [];
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > yc) !== (yj > yc)) xs.push(((xj - xi) * (yc - yi)) / (yj - yi) + xi);
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k] - 0.5); x < Math.ceil(xs[k + 1] - 0.5); x++) b.set(x, y, shade ? shade(x, y) : color);
  }
}

/** 照大小畫的積雪雪松（W×H 像素；腳底在下緣中間）：樹幹露一小截、3–8 層枝葉（tier；高瘦的多一層）、根部一團雪。 */
function snowCedar(W0, H0, seed, tall) {
  const H = Math.max(20, H0), W = Math.max(14, W0, Math.round(H * 0.42)), b = new PixelBuffer(W, H), cx = Math.round(W / 2), base = H - 3; // 量到的寬太窄（高瘦的 0.6×2.7）畫出來像一根棍子：最窄是高的 0.42
  const tw = Math.max(1, Math.round(W * 0.035)), trunkTop = base - Math.max(4, Math.round(H * 0.15));
  for (let y = trunkTop; y < base; y++) for (let x = cx - tw; x <= cx + tw; x++) {
    const u = (x - (cx - tw)) / Math.max(1, tw * 2);
    b.set(x, y, u < 0.25 ? FROST_WOOD[3] : u > 0.75 ? FROST_WOOD[0] : hash2(x, y >> 2, seed) > 0.82 ? FROST_WOOD[1] : FROST_WOOD[2]);
  }
  const tiers = clamp(Math.round(H / 20) + (tall ? 1 : 0), 3, 8), top = 2, bottom = base - Math.max(3, Math.round(H * 0.1)), span = bottom - top;
  const maxHalf = W / 2 - 2;
  for (let i = tiers - 1; i >= 0; i--) { // 由下往上畫（上面的層蓋住下面那層的上半）
    const f = (i + 1) / tiers, yTop = top + span * (i / tiers) * 0.86 - (i ? 2 : 0), yBot = top + span * f;
    const half = Math.max(2.5, maxHalf * (0.22 + f * 0.78) * (0.92 + hash2(i, seed, 82) * 0.08));
    const off = i ? Math.round((hash2(i, seed, 87) - 0.5) * 3) : 0;
    tier(b, cx + off, yTop, yBot, half, seed * 13 + i, i === 0, (pts, c, shade) => scanPoly(b, pts, c, shade));
  }
  snowLump(b, cx, base - 1, Math.max(2, tw * 3.4), Math.max(1.4, H * 0.02), seed);
  return done(b, cx, base);
}

/** 照大小畫的覆雪矮杜松（W×H 像素）：後排、前排幾團圓的藍綠枝葉，每團頂上一塊雪（同 paintJuniper 的上色）。 */
function snowShrub(W0, H0, seed) {
  const W = Math.max(10, W0), H = Math.max(8, H0), b = new PixelBuffer(W, H), base = H - 2;
  const blobs = [], r0 = Math.max(2.5, Math.min((H - 2) * 0.42, W * 0.22));
  for (let row = 0; row < 2; row++) {
    const n = Math.max(2, Math.round((W - 4) / (r0 * (row ? 2.2 : 2.6))));
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5 + (row ? 0 : 0.25)) / (n + (row ? 0 : 0.5)), r = r0 * (0.8 + hash2(i, seed + row, 91) * 0.35) * (row ? 0.92 : 1);
      blobs.push({ x: 2 + r * 0.9 + u * Math.max(0, W - 4 - r * 1.8), y: base - r - (row ? 0 : r * 0.8), r, seed: seed * 9 + row * 3 + i });
    }
  }
  for (const c of blobs) b.ellipse(c.x, c.y, c.r * 1.15, c.r, NEEDLE[3], (dx, dy) => {
    const l = -dx * 0.55 - dy * 0.75 + (hash2(Math.round(dx * 6), Math.round(dy * 6), c.seed) - 0.5) * 0.55;
    if (dy < -0.55 && l > -0.1) return l > 0.5 ? FROST_SNOW[5] : FROST_SNOW[4]; // 頂上的雪
    if (dy < -0.3 && l > 0.1) return FROST_SNOW[2];
    return l > 0.45 ? NEEDLE[5] : l > 0.05 ? NEEDLE[4] : l > -0.45 ? NEEDLE[3] : NEEDLE[1];
  });
  return done(b, Math.round(W / 2), base + 1);
}

/** 深處的霜柱（量測地形往下很深的雪谷裡稀稀立著的冰柱，zone_snowmountain_scene.js deepGrowth）：一根細高的冰晶柱＋旁邊一根矮的，腳下一團雪。w、h＝格的像素。 */
export function paintFrostSpire(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h - 1, cx = 1 + w / 2, s = variant % 2 ? -1 : 1;
  prism(b, cx + s * w * 0.2, base, h * 0.5, s * w * 0.14, Math.max(1.4, w * 0.12), FROST_ICE, variant + 3);
  prism(b, cx - s * w * 0.05, base, h - 3, (hash2(variant, 1, 98) - 0.5) * w * 0.15, Math.max(1.8, w * 0.17), FROST_ICE, variant);
  snowLump(b, cx, base, w * 0.38, Math.max(1.4, h * 0.04), variant);
  return padOutline(done(b, Math.round(cx), base + 1));
}
