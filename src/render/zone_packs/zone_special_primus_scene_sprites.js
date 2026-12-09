// 樞光庭（Zone_Primus，主題 "pivotlight"）HD-2D 景物立牌的像素圖（issue #45；2026-12-09 重畫：docs/hd2d/R8_PIVOTLIGHT.md）：
//   直角石稜（小的石塊：頂面是兩三塊方形石板、外緣一圈亮線、正面分受光與背光兩個面＋倒角的亮稜、缺角、細裂縫、淡金刻槽）、
//   折面石屏（一片片真的往前後折的石板：近的折線亮、遠的折線暗，頂緣亮線、鏤空的方格窗、淡金的嵌條、底座）、
//   刻度柱（六角柱：柱頭的六角頂面、柱身三個面、每面一排長短交錯的淡金刻度、柱礎）、開口環的環石（高的直角石板、一角斜切、淡金縱槽與刻度）、刻度碑（凹進去的碑面、同心方框）。
// 這一區沒有植物（規格的美術簡報只寫石板、石稜、亮線；終局區「較少材質種類」）：石縫的藍灰細草是地面小物（clutter.tufts），不是立牌。
// 呼叫者：zone_special_primus_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0008：#282C47 #505D7D #9BABC1 #F4DDAB（「無反光的方形石板」「亮線留在外框」「深色外環和直角石稜界定可走範圍」
//   「起點有多面刻度柱，途中以折面門廊辨識，首領房使用大型開口環」）。1 單位＝16 像素、深色外框、左上受光（同暮穗林的樹）。每個函式回傳 { buf, ax, ay }（ax／ay＝腳底）。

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
