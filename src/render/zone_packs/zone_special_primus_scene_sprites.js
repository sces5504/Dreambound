// 樞光庭（Zone_Primus，主題 "pivotlight"）HD-2D 景物立牌的像素圖：直角石稜（方正的石塊、頂面亮線）、折面石屏（一折一折的石牆）、刻度柱（六角柱、每面一道淡金刻度）、
//   開口環的環石（首領房外圍）、虛空裡漂浮的折面石板碎塊（鏡頭那一側往下看）。
// 呼叫者：zone_special_primus_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0008：#282C47 #505D7D #9BABC1 #F4DDAB（「無反光的方形石板」「亮線留在外框」「深色外環和直角石稜界定可走範圍」
//   「起點有多面刻度柱，途中以折面門廊辨識，首領房使用大型開口環」）。畫法同暮穗林的樹（sprites/props.js）：1 單位＝16 像素、深色外框、左上受光。
// 每個函式回傳 { buf, ax, ay }（ax／ay＝腳底）。碎塊借用舊畫面同一區的邊界畫法（zone_special_primus.js 的 paintPivotCanopy：兩套畫面同一套樣子）。

import { PixelBuffer, hash2 } from "../pixel.js";
import { paintStele } from "../sprites/scenery_kit.js";
import { paintPivotCanopy } from "./zone_special_primus.js";

export const PIVOT_OUTLINE = "#0b0c14";
/** 石色 6 階（由暗到亮；規格的 #282C47 → #505D7D 一帶）。最亮那一階比可走的石板暗一點，不搶戰場。 */
export const PIVOT_STONE = ["#12152a", "#1b2038", "#252b48", "#323b5e", "#46537a", "#5d6c92"];
/** 外框亮線（規格 #9BABC1）與淡金刻度（#F4DDAB）。 */
export const PIVOT_LINE = "#9BABC1";
export const PIVOT_GOLD = "#F4DDAB";
/** 給 scenery_kit 的組合（石碑）。 */
export const PIVOT_KIT = { pal: PIVOT_STONE, accent: PIVOT_GOLD, outline: PIVOT_OUTLINE };

/**
 * 直角石稜：方正的石塊（微俯視：上面一條頂面、下面正面分左亮右暗兩個面），頂面外緣一圈亮線；有的一角斜切、有的正面一道淡金刻度。
 * w、h＝格的像素；variant＝變體。
 */
export function paintPrism(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, y0 = 1;
  const top = Math.max(3, Math.round(Math.min(h * 0.32, w * 0.3)));
  const ridge = Math.round(w * (0.42 + hash2(variant, 3) * 0.2)); // 正面兩個面的折線
  const chamfer = hash2(variant, 5) > 0.5 ? Math.round(Math.min(w, h) * 0.25) : 0; // 右上角斜切
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (chamfer && x > w - chamfer + y) continue; // 斜切的那一角（頂面與正面一起切）
    const n = hash2((x0 + x) >> 1, (y0 + y) >> 1, variant);
    let c;
    if (y < top) c = y === 0 || x === 0 ? PIVOT_LINE : n > 0.88 ? PIVOT_STONE[5] : x < w * 0.6 ? PIVOT_STONE[4] : PIVOT_STONE[3];
    else if (y === top) c = PIVOT_LINE; // 頂面與正面的交界：亮線
    else if (y >= h - 2) c = PIVOT_STONE[0];
    else c = x < ridge ? (n > 0.9 ? PIVOT_STONE[3] : PIVOT_STONE[2]) : x === ridge ? PIVOT_STONE[3] : (n > 0.9 ? PIVOT_STONE[2] : PIVOT_STONE[1]);
    b.set(x0 + x, y0 + y, c);
  }
  if (chamfer) for (let y = 0; y < Math.min(h, chamfer); y++) { const x = w - chamfer + y; if (x >= 0 && x < w) b.set(x0 + x, y0 + y, PIVOT_LINE); } // 斜切面的邊也是亮線
  if (variant % 3 === 0 && h - top > 8) { // 一道淡金刻度
    const y = y0 + top + Math.round((h - top) * (0.35 + hash2(variant, 9) * 0.3));
    for (let x = Math.round(w * 0.15); x < Math.min(ridge - 1, Math.round(w * 0.15) + Math.max(3, Math.round(w * 0.25))); x++) b.set(x0 + x, y, PIVOT_GOLD);
  }
  b.outline(PIVOT_OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: y0 + h };
}

/**
 * 折面石屏：一片片斜折的石牆（亮、暗兩個面交替，像屏風），上緣一條亮線、每一折的折線偶爾是淡金色。
 * w、h＝格的像素；variant＝變體。
 */
export function paintScreen(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, y0 = 1;
  const panels = Math.max(2, Math.round(w / 14)), pw = w / panels;
  for (let x = 0; x < w; x++) {
    const i = Math.floor(x / pw), u = (x - i * pw) / pw, lit = i % 2 === 0;
    const rise = Math.round((lit ? u : 1 - u) * Math.min(8, h * 0.15)); // 斜折：每一片上緣一邊高一邊低
    for (let y = rise; y < h; y++) {
      const n = hash2((x0 + x) >> 1, (y0 + y) >> 1, variant);
      let c = lit ? (n > 0.9 ? PIVOT_STONE[4] : PIVOT_STONE[3]) : (n > 0.9 ? PIVOT_STONE[2] : PIVOT_STONE[1]);
      if (y === rise) c = PIVOT_LINE;
      else if (y >= h - 2) c = PIVOT_STONE[0];
      b.set(x0 + x, y0 + y, c);
    }
    if (u * pw < 1 && i > 0) for (let y = Math.round(Math.min(8, h * 0.15)) + 2; y < h - 3; y++) b.set(x0 + x, y0 + y, hash2(i, variant, 11) > 0.55 ? PIVOT_GOLD : PIVOT_STONE[4]); // 折線
  }
  b.outline(PIVOT_OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: y0 + h };
}

/**
 * 刻度柱：六角柱（看得到三個面：亮、中、暗），柱頭一圈亮線，每面一排淡金刻度（同舊畫面起點房的多面刻度柱）。
 * w、h＝格的像素；variant＝變體。
 */
export function paintPost(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, y0 = 1;
  const cap = Math.max(3, Math.round(w * 0.3));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const face = Math.min(2, Math.floor((x / w) * 3));
    let c = y < cap ? (y === 0 ? PIVOT_LINE : PIVOT_STONE[face === 0 ? 5 : 4]) : y === cap ? PIVOT_LINE : y >= h - 2 ? PIVOT_STONE[0] : [PIVOT_STONE[3], PIVOT_STONE[2], PIVOT_STONE[1]][face];
    if (y > cap + 3 && y < h - 4 && (y - cap) % 6 === 0) { // 刻度：每面錯開
      const fx = x - Math.floor((face * w) / 3), fw = Math.floor(w / 3);
      if (fx >= 1 && fx < fw - 1 && ((y / 6 + face + variant) % 3) === 0) c = PIVOT_GOLD;
    }
    b.set(x0 + x, y0 + y, c);
  }
  b.outline(PIVOT_OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: y0 + h };
}

/** 開口環的環石：高的直角石板（微俯視的頂面一條亮線、一角斜切），正面一條淡金的縱刻線；首領房場地外圍一圈。variant＝變體（斜切在左或右）。 */
export function paintRingStone(variant) {
  const w = 36, h = 88, b = new PixelBuffer(w + 2, h + 2), x0 = 1, y0 = 1;
  const top = 8, cut = 10, left = variant % 2 === 0; // 斜切的那一角
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cx = left ? x : w - 1 - x;
    if (cx + y < cut) continue;
    const n = hash2((x0 + x) >> 1, (y0 + y) >> 1, variant + 4), u = x / (w - 1);
    let c;
    if (y < top) c = y === 0 || cx + y === cut ? PIVOT_LINE : u < 0.6 ? PIVOT_STONE[5] : PIVOT_STONE[4];
    else if (y === top || cx + y === cut) c = PIVOT_LINE;
    else if (y >= h - 2) c = PIVOT_STONE[0];
    else c = u < 0.5 ? (n > 0.9 ? PIVOT_STONE[4] : PIVOT_STONE[3]) : u < 0.8 ? PIVOT_STONE[2] : PIVOT_STONE[1];
    b.set(x0 + x, y0 + y, c);
  }
  const gx = x0 + Math.round(w * 0.32);
  for (let y = top + 6; y < h - 8; y++) if ((y >> 2) % 5 !== 4) b.set(gx, y0 + y, PIVOT_GOLD);
  b.outline(PIVOT_OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: y0 + h };
}

/** 石碑（規格的石像：樞光庭沒有人像，畫成平頂的刻度碑）。 */
export function paintPivotStele(w, h, variant) {
  return paintStele(w, h, variant, PIVOT_KIT, "flat");
}

/**
 * 虛空裡漂浮的折面石板碎塊（鏡頭那一側往下看；同舊畫面的邊界）：size＝大小（像素）、variant＝形狀種子。
 * 腳底放在碎塊的下緣（立牌照斷崖的規則整塊沉在地面以下）。
 */
export function paintVoidShard(size, variant) {
  const r = paintPivotCanopy(size, variant);
  let bottom = 0;
  for (let y = r.buf.h - 1; y >= 0 && !bottom; y--) for (let x = 0; x < r.buf.w; x++) if (r.buf.get(x, y)) { bottom = y + 1; break; }
  return { buf: r.buf, ax: r.ax, ay: bottom || r.buf.h };
}
