// 樞光庭（Zone_Primus，主題 "pivotlight"）HD-2D 景物立牌的像素圖（issue #45；2026-12-09 重畫：docs/hd2d/R8_PIVOTLIGHT.md）（各項見下面的規則與細節）；第六輪加視覺包植物的畫法 paintPivotGrowth。
// 呼叫者：zone_special_primus_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「src/render/zone_packs/zone_special_primus_scene_sprites.js」。

import { PixelBuffer, hash2 } from "../pixel.js";

export const PIVOT_OUTLINE = "#0b0c14";
/** 石色 7 階（暗 → 亮；規格的 #282C47 → #505D7D 一帶）。最亮那一階比可走的石板暗一點，不搶戰場。 */
export const PIVOT_STONE = ["#0f1226", "#171b33", "#20263f", "#2b3352", "#3b4668", "#4e5c82", "#63739a"];
/** 外框亮線（規格 #9BABC1）與暗一點的亮線；淡金刻度（#F4DDAB）與暗金。 */
export const PIVOT_LINE = "#9BABC1";
export const PIVOT_LINE_DIM = "#6f81a0";
export const PIVOT_GOLD = "#F4DDAB";
export const PIVOT_GOLD_DIM = "#b39d76";
const S = PIVOT_STONE, LINE = PIVOT_LINE, DIM = PIVOT_LINE_DIM, GOLD = PIVOT_GOLD, GOLD_DIM = PIVOT_GOLD_DIM;

/** 4×4 的有序抖動：t（0–1）在兩階之間的漸層 → 這一點用亮的那一階嗎。 */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (t, x, y) => t * 16 > BAYER[(y & 3) * 4 + (x & 3)] + 0.5;
/** 從 hi 階往下漸暗到 lo 階（t＝0 頂、1 底）：抖動過的一階。 */
const ramp = (hi, lo, t, x, y) => { const f = hi - (hi - lo) * t, i = Math.floor(f); return dither(f - i, x, y) ? Math.min(hi, i + 1) : i; };

/**
 * 直角石稜：方正的石塊（微俯視：上面一條頂面、下面正面分左亮右暗兩個面）。
 * 頂面＝兩三塊方形石板（縫暗、石板的左上緣亮一點），頂面的外緣一圈亮線；正面受光面從上往下漸暗、兩個面的交界一道倒角的亮稜；
 * 頂端的角偶爾缺一塊、一道細裂縫（左邊亮一排）；variant 除以 3 餘 0 的受光面一道淡金刻槽（中間一顆菱形）；餘 1 的右上角斜切。w、h＝格的像素。
 */
export function paintPrism(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, y0 = 1;
  const top = Math.max(4, Math.round(Math.min(h * 0.34, w * 0.32)));
  const ridge = Math.round(w * (0.5 + (hash2(variant, 3) - 0.5) * 0.24)); // 正面兩個面的交界（倒角）
  const chamfer = variant % 3 === 1 ? Math.max(3, Math.round(Math.min(w, h) * 0.24)) : 0; // 右上角斜切
  const seams = [Math.round(w * (0.34 + hash2(variant, 7) * 0.2))]; // 頂面石板的縫
  if (w >= 40) seams.push(Math.round(w * (0.72 + hash2(variant, 8) * 0.1)));
  const chipL = hash2(variant, 11) > 0.45 ? 1 + Math.floor(hash2(variant, 12) * 2) : 0; // 左上角缺一塊（像素數）
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (chamfer && x > w - 1 - chamfer + y) continue;
    if (chipL && x + y < chipL) continue;
    const n = hash2((x0 + x) >> 1, (y0 + y) >> 1, variant + 17);
    let c;
    if (y < top) { // 頂面
      if (y === 0 || x === 0 || x + y === chipL) c = LINE;
      else if (chamfer && x === w - 1 - chamfer + y) c = DIM;
      else if (x === w - 1) c = DIM;
      else if (seams.includes(x)) c = S[3];
      else if (seams.includes(x - 1) || y === 1) c = S[6];
      else c = n > 0.86 ? S[6] : n < 0.12 ? S[4] : S[5];
    } else if (y === top) c = LINE; // 頂面與正面的交界
    else if (y >= h - 1) c = S[0];
    else {
      const t = (y - top) / Math.max(1, h - top - 2);
      if (x === ridge) c = S[5]; // 倒角的亮稜
      else if (x === ridge + 1) c = S[2];
      else if (x < ridge) c = S[ramp(4, 2, t, x, y)];
      else c = S[ramp(2, 1, t, x, y)];
      if (x === 0 && y > top) c = S[5];
      if (n > 0.93 && y < h - 3) c = S[Math.max(1, (x < ridge ? 3 : 1))];
    }
    b.set(x0 + x, y0 + y, c);
  }
  if (h - top > 10) { // 一道細裂縫（從頂面的邊往下斜，左邊亮一排）
    const cx = Math.round(w * (0.18 + hash2(variant, 21) * 0.5)), len = Math.round((h - top) * (0.35 + hash2(variant, 22) * 0.3));
    if (hash2(variant, 23) > 0.4) for (let i = 0; i < len; i++) {
      const x = cx + Math.round(i * (hash2(variant, 24) - 0.5) * 0.6) + (i % 4 === 3 ? 1 : 0), y = top + 1 + i;
      if (x <= 1 || x >= w - 2 || x === ridge) continue;
      b.set(x0 + x, y0 + y, S[0]); b.set(x0 + x - 1, y0 + y, x - 1 < ridge ? S[5] : S[3]);
    }
  }
  if (variant % 3 === 0 && h - top > 9 && ridge > 8) { // 淡金刻槽（槽是暗的一排、上面一排金、中間一顆菱形）
    const y = top + Math.round((h - top) * (0.42 + hash2(variant, 9) * 0.2)), xa = 2, xb = ridge - 2, mid = Math.round((xa + xb) / 2);
    for (let x = xa; x <= xb; x++) { b.set(x0 + x, y0 + y, S[0]); b.set(x0 + x, y0 + y - 1, (x & 1) || Math.abs(x - mid) < 2 ? GOLD_DIM : GOLD); }
    for (const [dx, dy] of [[0, -3], [-1, -2], [1, -2], [-2, -1], [2, -1], [-1, 0], [1, 0], [0, 1]]) b.set(x0 + mid + dx, y0 + y + dy, Math.abs(dx) + Math.abs(dy) <= 1 ? GOLD : GOLD_DIM);
  }
  b.outline(PIVOT_OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: y0 + h };
}

/**
 * 折面石屏：一片片往前後折的石板（像屏風）。近的折線（凸出來）亮、遠的折線（凹進去）暗；每一片的頂緣與底緣照折的前後高低不一（近的那一端低一點＝微俯視）；
 * 受光那幾片上亮下暗，背光那幾片暗；頂緣一條亮線、底座一條暗帶；背光片上一扇鏤空的方格窗（窗框淡金），受光片一條淡金嵌條。w、h＝格的像素。
 */
export function paintScreen(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, y0 = 1;
  const panels = Math.max(2, Math.round(w / 13)), pw = w / panels, dip = Math.min(5, Math.max(2, Math.round(h * 0.07)));
  const base = Math.max(3, Math.round(h * 0.08));
  for (let x = 0; x < w; x++) {
    const i = Math.min(panels - 1, Math.floor(x / pw)), u = (x - i * pw) / pw, lit = (i + variant) % 2 === 0;
    const near = lit ? u : 1 - u; // 0＝遠的折線、1＝近的折線（受光片從遠折到近）
    const yTop = Math.round(near * dip), yBot = h - 1 - Math.round((1 - near) * Math.max(1, dip - 2));
    const foldNear = (lit && u > 1 - 1 / pw) || (!lit && u < 1 / pw);
    const foldFar = (lit && u < 1 / pw && i > 0) || (!lit && u > 1 - 1 / pw && i < panels - 1);
    for (let y = yTop; y <= yBot; y++) {
      const t = (y - yTop) / Math.max(1, yBot - yTop), n = hash2((x0 + x) >> 1, (y0 + y) >> 1, variant + 29);
      let c;
      if (y === yTop) c = lit ? LINE : DIM;
      else if (y >= yBot - base + 1) c = y === yBot - base + 1 ? (lit ? S[4] : S[3]) : y === yBot ? S[0] : S[1]; // 底座
      else if (foldNear) c = S[6];
      else if (foldFar) c = S[0];
      else if (lit) c = S[ramp(5, 3, t, x, y)];
      else c = S[ramp(2, 1, t, x, y)];
      if (n > 0.94 && y > yTop + 1 && y < yBot - base) c = lit ? S[3] : S[0];
      b.set(x0 + x, y0 + y, c);
    }
  }
  for (let i = 0; i < panels; i++) { // 窗與嵌條
    const lit = (i + variant) % 2 === 0, xa = Math.round(i * pw) + 3, xb = Math.round((i + 1) * pw) - 4;
    if (xb - xa < 4) continue;
    if (!lit && h > 36) { // 鏤空的方格窗（2×2 格、窗框淡金）
      const ya = Math.round(h * 0.22), yb = ya + Math.min(xb - xa, Math.round(h * 0.22));
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
        const edge = y === ya || y === yb || x === xa || x === xb, mid = x === Math.round((xa + xb) / 2) || y === Math.round((ya + yb) / 2);
        b.set(x0 + x, y0 + y, edge ? GOLD_DIM : mid ? S[2] : PIVOT_OUTLINE);
      }
    } else if (lit) { // 淡金嵌條（縱的，上下各一顆小方塊）
      const gx = Math.round((xa + xb) / 2), ya = Math.round(h * 0.2), yb = Math.round(h * 0.78) - base;
      for (let y = ya; y <= yb; y++) { b.set(x0 + gx, y0 + y, (y - ya) % 7 === 3 ? GOLD : GOLD_DIM); b.set(x0 + gx + 1, y0 + y, S[2]); }
      for (const y of [ya - 2, yb + 2]) { b.rect(x0 + gx - 1, y0 + y - 1, 3, 3, GOLD_DIM); b.set(x0 + gx, y0 + y, GOLD); }
    }
  }
  b.outline(PIVOT_OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: y0 + h };
}

/**
 * 刻度柱：六角柱。柱頭＝寬一點的六角頂面（亮線鑲邊）＋一圈淡金的帶；柱身三個面（左亮、中、右暗；面的交界一道亮稜）；
 * 中間那一面一排長短交錯的淡金刻度（每 4 像素一短、每 16 像素一長），左邊那一面暗金的刻度錯開；柱礎寬一點、頂緣一條暗亮線。w、h＝格的像素。
 */
export function paintPost(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, y0 = 1;
  const capH = Math.max(4, Math.round(w * 0.42)), band = capH + 2, baseH = Math.max(3, Math.round(h * 0.07)), inset = Math.max(1, Math.round(w * 0.1));
  const sx0 = inset, sx1 = w - 1 - inset, sw = sx1 - sx0 + 1, f1 = sx0 + Math.round(sw * 0.3), f2 = sx0 + Math.round(sw * 0.7);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = null;
    const n = hash2((x0 + x) >> 1, (y0 + y) >> 1, variant + 41);
    if (y < capH) { // 柱頭的六角頂面：上下兩個斜角收窄
      const m = Math.min(y, capH - 1 - y), cut = Math.max(0, Math.round(w * 0.22) - m * 2);
      if (x < cut || x > w - 1 - cut) continue;
      c = y === 0 || x === cut ? LINE : x === w - 1 - cut || y === capH - 1 ? DIM : x < w * 0.45 ? S[6] : S[5];
    } else if (y < band) c = y === capH ? GOLD_DIM : x < w * 0.5 ? GOLD : GOLD_DIM; // 柱頭下的淡金帶
    else if (y >= h - baseH) { // 柱礎
      c = y === h - baseH ? DIM : y === h - 1 ? S[0] : x < w * 0.4 ? S[3] : S[2];
    } else if (x >= sx0 && x <= sx1) {
      const t = (y - band) / Math.max(1, h - baseH - band);
      if (x === f1 || x === f2) c = x === f1 ? S[6] : S[3];
      else if (x < f1) c = S[ramp(5, 3, t, x, y)];
      else if (x < f2) c = S[ramp(3, 2, t, x, y)];
      else c = S[ramp(1, 1, t, x, y)];
      if (n > 0.95) c = S[1];
    }
    if (c) b.set(x0 + x, y0 + y, c);
  }
  for (let y = band + 3; y < h - baseH - 2; y++) { // 刻度
    const k = y - band - 3, long = k % 16 === 0, short = k % 4 === 0;
    if (short) for (let x = f1 + 2; x <= Math.min(f2 - 2, f1 + 2 + (long ? f2 - f1 - 4 : Math.round((f2 - f1) * 0.4))); x++) b.set(x0 + x, y0 + y, long ? GOLD : GOLD_DIM);
    if ((k + 8 + variant * 4) % 16 === 0) for (let x = sx0 + 1; x < f1 - 1; x++) b.set(x0 + x, y0 + y, GOLD_DIM);
  }
  b.outline(PIVOT_OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: y0 + h };
}

/**
 * 開口環的環石：高的直角石板（首領房場地外圍、站在從虛空升起的石台上）。頂面一條、一角斜切（亮線）；正面受光面漸暗、背光面一條；
 * 一道淡金縱槽、槽的右邊一排長短交錯的刻度（不是十字：第一版像墓碑）；邊上缺一兩個小角。variant＝變體（斜切在左或右）。
 */
export function paintRingStone(variant) {
  const w = 32, h = 84, b = new PixelBuffer(w + 2, h + 2), x0 = 1, y0 = 1;
  const top = 7, cut = 9, left = variant % 2 === 0, ridge = Math.round(w * 0.66);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cx = left ? x : w - 1 - x;
    if (cx + y < cut) continue;
    const n = hash2((x0 + x) >> 1, (y0 + y) >> 1, variant + 4);
    let c;
    if (y < top) c = y === 0 || cx + y === cut ? LINE : x === w - 1 ? DIM : n > 0.85 ? S[6] : S[5];
    else if (y === top || cx + y === cut) c = LINE;
    else if (y >= h - 1) c = S[0];
    else {
      const t = (y - top) / (h - top);
      c = x === ridge ? S[5] : x === 0 ? S[5] : x < ridge ? S[ramp(4, 2, t, x, y)] : S[ramp(2, 1, t, x, y)];
      if (n > 0.95) c = S[1];
    }
    b.set(x0 + x, y0 + y, c);
  }
  const gx = Math.round(ridge * 0.3), gy = top + 10;
  for (let y = gy - 4; y < h - 10; y++) { b.set(x0 + gx, y0 + y, (y >> 2) % 4 === 3 ? GOLD_DIM : GOLD); b.set(x0 + gx + 1, y0 + y, S[1]); }
  for (let y = gy; y < h - 12; y += 6) { const long = (y - gy) % 24 === 0, len = long ? 5 : 2; for (let i = 1; i <= len; i++) b.set(x0 + gx + 1 + i, y0 + y, long ? GOLD : GOLD_DIM); } // 縱槽旁的刻度（每 6 像素一短、每 24 一長）
  for (const [x, y] of [[w - 1, 30], [w - 1, 31], [0, 64]]) b.data[(y0 + y) * b.w + x0 + x] = 0; // 邊上缺的小角
  b.outline(PIVOT_OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: y0 + h };
}

/**
 * 刻度碑（規格的石像：樞光庭沒有人像）：平頂的石碑（頂面亮線），正面凹進去的碑面（上、左緣暗、下、右緣亮＝凹的倒角）裡刻三圈同心方框（暗金，中間一點淡金），
 * 底座寬一點。w、h＝格的像素。
 */
export function paintPivotStele(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, y0 = 1;
  const top = Math.max(3, Math.round(w * 0.16)), baseH = Math.max(3, Math.round(h * 0.1)), inset = Math.max(1, Math.round(w * 0.08));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const body = x >= inset && x <= w - 1 - inset, n = hash2((x0 + x) >> 1, (y0 + y) >> 1, variant + 61);
    let c = null;
    if (y < top) { if (!body) continue; c = y === 0 || x === inset ? LINE : x === w - 1 - inset ? DIM : S[5]; }
    else if (y === top) { if (!body) continue; c = LINE; }
    else if (y >= h - baseH) c = y === h - baseH ? DIM : y === h - 1 ? S[0] : x < w * 0.45 ? S[3] : S[2];
    else if (body) { const t = (y - top) / (h - top - baseH); c = x === inset ? S[5] : x < w * 0.7 ? S[ramp(4, 2, t, x, y)] : S[ramp(2, 1, t, x, y)]; if (n > 0.95) c = S[1]; }
    if (c) b.set(x0 + x, y0 + y, c);
  }
  const px0 = inset + 3, px1 = w - 1 - inset - 3, py0 = top + 4, py1 = h - baseH - 4; // 凹進去的碑面
  if (px1 - px0 > 6 && py1 - py0 > 6) {
    for (let y = py0; y <= py1; y++) for (let x = px0; x <= px1; x++) b.set(x0 + x, y0 + y, y === py0 || x === px0 ? S[0] : y === py1 || x === px1 ? S[4] : S[1]);
    const cx = Math.round((px0 + px1) / 2), cy = Math.round((py0 + py1) / 2);
    for (let r = 2; r < Math.min(px1 - px0, py1 - py0) / 2 - 1; r += 3) for (let i = -r; i <= r; i++) for (const [x, y] of [[cx + i, cy - r], [cx + i, cy + r], [cx - r, cy + i], [cx + r, cy + i]]) b.set(x0 + x, y0 + y, GOLD_DIM);
    b.set(x0 + cx, y0 + cy, GOLD);
  }
  b.outline(PIVOT_OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: y0 + h };
}

// ───────────── 第六輪：視覺包的植物（量測的房間：門廊 0055 的一千多株）畫成樞光庭的樣子（色盤的 painter，plant_sprites.js 呼叫） ─────────────

/**
 * 視覺包的植物 → 樞光庭的「石與虛空」的樣子（不是森林的圓樹冠）：
 *   tree／tall＝細的切石柱幹＋多面的晶冠（像修剪過的樹形，一面一面的平面：左上受光、右邊背光、面與面的交界一道亮稜，幾點淡金）；tree＝三塊一叢、tall＝上下兩層；
 *   shrub＝矮的多面石叢（兩三塊六角的小石塊，頂面亮、前面左亮右暗），站在石屏腳邊像修剪過的矮籬；高瘦的灌木＝沒有柱幹的晶冠；
 *   其他（草、花、岩、菇）＝null，照 plant_sprites.js 的預設畫（色盤已經是藍灰）。
 * kind＝plant_sprites.js shapeOf 的結果；w、h＝世界單位（畫在 w×h 以內）；pal＝PIVOT_SCENE.plants。回傳 { buf, ax, ay }（腳底）。
 */
export function paintPivotGrowth(kind, w, h, seed, pal) {
  if (!["tree", "tall", "shrub"].includes(kind)) return null;
  const W = Math.max(8, Math.round(w * 16)), H = Math.max(8, Math.round(h * 16));
  const b = new PixelBuffer(W + 2, H + 2), cx = 1 + W / 2, base = H;
  if (kind === "shrub" && H > W * 1.2) { // 高瘦的灌木（門廊最多的那種，1.4×2.5）：沒有柱幹的修剪晶冠，腳下一小截底座
    gemCrown(b, cx, 1, base - 2, Math.max(3, W / 2 - 1), pal, seed);
    for (let x = Math.round(cx - 1); x <= Math.round(cx + 1); x++) for (let y = base - 2; y <= base; y++) b.set(x, y, pal.bark[x < cx ? 3 : 1]);
    return { buf: b, ax: Math.round(cx), ay: base };
  }
  if (kind === "shrub") { shrubBlocks(b, W, H, seed, pal); return { buf: b, ax: Math.round(cx), ay: base }; }
  const tall = kind === "tall", crownBot = Math.round(base - Math.max(3, H * (tall ? 0.34 : 0.26)));
  const tw = Math.max(1, Math.round(W * 0.06)); // 柱幹：細的切石柱（左亮右暗），腳下一圈寬一點的底座
  for (let y = crownBot - 2; y <= base; y++) {
    const half = y >= base - 1 ? tw + 2 : tw;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) b.set(x, y, pal.bark[y === base - 2 ? 4 : x < cx - 0.5 ? 3 : x < cx + 0.5 ? 2 : 1]);
  }
  const half = Math.max(3, W / 2 - 1);
  if (tall) { // 高瘦的：三塊越往上越窄的晶冠疊成一根（像修剪過的柏樹），下面的先畫、上面的蓋在後面
    const H = crownBot - 1, lean = hash2(seed, 5, 71) > 0.5 ? 1 : -1;
    for (let i = 0; i < 3; i++) gemCrown(b, cx + lean * i * 0.6, Math.round(1 + H * (0.62 - i * 0.31)), Math.round(1 + H * (1 - i * 0.3)), half * (0.92 - i * 0.2), pal, seed + i);
  } else { // 一叢晶冠：中間一塊高的，左右兩塊矮一點、蓋在前面（一整塊大菱形插在柱子上像風箏）
    const H = crownBot - 1, s = hash2(seed, 6, 71) * 0.08;
    gemCrown(b, cx, 1, Math.round(crownBot - H * 0.15), half * 0.64, pal, seed);
    gemCrown(b, cx - half * (0.4 + s), Math.round(1 + H * (0.3 + s)), crownBot, half * 0.5, pal, seed + 1);
    gemCrown(b, cx + half * (0.46 - s), Math.round(1 + H * (0.38 - s)), crownBot, half * 0.48, pal, seed + 2);
  }
  return { buf: b, ax: Math.round(cx), ay: base };
}

/** 多面的晶冠：上窄（平的頂面）、四成高的地方最寬、往下收；頂面最亮，上半左亮右暗、下半整體暗一階；最寬那一排與中間的稜一道亮線；左邊的面兩點淡金。 */
function gemCrown(b, cx, top, bot, half, pal, seed) {
  const L = pal.leaf, R = pal.rim, H = Math.max(3, bot - top), yw = top + Math.round(H * 0.42), yt = top + Math.max(1, Math.round(H * 0.16));
  const ridge = cx - half * (0.1 + hash2(seed, 1, 72) * 0.15);
  const width = (y) => (y < yw ? half * (0.38 + (0.62 * (y - top)) / Math.max(1, yw - top)) : half * (1 - (0.8 * (y - yw)) / Math.max(1, bot - yw)));
  for (let y = top; y <= bot; y++) {
    const hw = width(y);
    for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) {
      const left = x < ridge;
      let c;
      if (y < yt) c = y === top ? R[1] : L[5];
      else if (y === yt) c = left ? R[0] : L[4];
      else if (y < yw) { const t = (y - yt) / Math.max(1, yw - yt); c = Math.round(ridge) === x ? R[0] : left ? L[dither(1 - t * 0.6, x, y) ? 4 : 3] : L[dither(1 - t * 0.7, x, y) ? 3 : 2]; } // 上半：往下抖動地暗一點
      else if (y === yw) c = left ? R[0] : L[3];
      else { const t = (y - yw) / Math.max(1, bot - yw); c = y >= bot - 1 ? L[1] : left ? L[dither(1 - t, x, y) ? 3 : 2] : L[dither(1 - t, x, y) ? 2 : 1]; } // 下半：越往下越暗（抖動的漸層，不是一整片平的）
      b.set(x, y, c);
    }
  }
  for (let i = 0; i < 2; i++) { // 淡金的光點（上半左邊的面）
    const y = Math.round(yt + 1 + hash2(seed, i, 73) * Math.max(1, yw - yt - 2)), x = Math.round(cx - width(y) * (0.25 + hash2(i, seed, 74) * 0.5));
    if (x < ridge - 1) b.set(x, y, GOLD_DIM);
  }
}

/** 矮的多面石叢：兩三塊六角的小石塊（中間的高、兩旁矮），頂面亮、前面左亮右暗、底一排暗，頂緣一道亮線。 */
function shrubBlocks(b, W, H, seed, pal) {
  const L = pal.leaf, R = pal.rim, n = W >= 22 ? 3 : 2, blocks = [];
  for (let i = 0; i < n; i++) {
    const bw = Math.min(W, Math.max(5, Math.round((W / n) * (1.15 + hash2(seed, i, 75) * 0.3))));
    const bh = Math.min(H, Math.max(4, Math.round(H * (i === (n === 3 ? 1 : 0) ? 1 : 0.7 + hash2(i, seed, 76) * 0.2))));
    blocks.push({ x0: Math.max(1, Math.min(1 + W - bw, Math.round(1 + ((W - bw) * i) / (n - 1)))), bw, bh });
  }
  blocks.sort((p, q) => q.bh - p.bh); // 高的（後面的）先畫
  for (const { x0, bw, bh } of blocks) {
    const y0 = H - bh + 1, th = Math.max(2, Math.round(bh * 0.32)), cut = Math.max(1, Math.round(bw * 0.2)), mid = x0 + Math.round(bw * 0.45);
    for (let y = y0; y <= H; y++) for (let x = x0; x < x0 + bw; x++) {
      const k = y - y0, chop = cut * (1 - k / th);
      if (k < th && (x - x0 < chop - 0.01 || x0 + bw - 1 - x < chop - 0.01)) continue; // 頂面的六角（斜切的兩個角）
      const c = k === 0 ? R[1] : k < th ? (k === th - 1 ? R[0] : L[4]) : y === H ? L[1] : x < mid ? L[3] : L[2];
      b.set(x, y, c);
    }
  }
}
