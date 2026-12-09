// 風桅群島（Zone_Sky，主題 "sky"）HD-2D 景物立牌的像素圖：灰白的島岩（頂上青苔）、斷掉的石柱、被風吹斜的高地樹、斷桅掛破帆（首領房）、
//   島下的雲（鏡頭那一側往下看）、地上的碎石與帆布屑。岩石與柱子用共用的 sprites/scenery_kit.js（換風桅群島的色盤），再用 mossCap 在頂上鋪一層青苔；
//   斷桅、破帆、雲、風燈、短風旗、碎石台直接用舊畫面同一區的畫法（zone_sky_props.js：兩套畫面同一套樣子）。
// 呼叫者：zone_sky_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0003：#34415C #769DB2 #BED3CF #ECE3BD（「浮台由灰白石板及青苔接合，雲層用緩慢的深淺面」
//   「浮台邊使用實線岩壁和落差色」「起點繫短風旗，商人以帆布棚辨識，首領房環繞斷桅」）。畫法同暮穗林的樹（sprites/props.js）：1 單位＝16 像素、深色外框、左上受光。
// 每個函式回傳 { buf, ax, ay }（ax／ay＝腳底）。

import { PixelBuffer, hash2, pack } from "../pixel.js";
import { paintRock, paintColumn, paintStele } from "../sprites/scenery_kit.js";
import { paintTrunk, paintCanopy } from "../sprites/props.js";
import { paintMast, paintSail, paintCloud } from "./zone_sky_props.js";

export const SKY_OUTLINE = "#121626";
/** 島岩：灰白石板（6 階由暗到亮；規格的 #34415C → #BED3CF）。最亮那一階比可走的石板暗一點，不搶戰場。 */
export const SKY_STONE = ["#222831", "#3a444f", "#58646c", "#7b8889", "#a0aba5", "#c2cbc0"];
/** 青苔（6 階；舊畫面主題的 #5b7d62 一帶）。 */
export const SKY_MOSS = ["#1d3028", "#2b4436", "#3c5a47", "#52745a", "#6f9070", "#8fae88"];
/** 斷柱的白石（比島岩暖一點，像磨過的石材）。 */
export const SKY_MARBLE = ["#262c38", "#3e4858", "#5e6a74", "#82908e", "#a7b2a6", "#c8cdb8"];
/** 高地樹的葉子：被風吹得偏灰的青綠。 */
const SKY_LEAF = ["#14211f", "#1e322d", "#2a4740", "#3c5f50", "#557b62", "#789c7c"];
/** 給 scenery_kit 的組合（岩石、柱子）。 */
export const SKY_KIT = { pal: SKY_STONE, accent: SKY_MOSS[1], outline: SKY_OUTLINE };
const MARBLE_KIT = { pal: SKY_MARBLE, accent: SKY_MOSS[2], outline: SKY_OUTLINE };

/** 把 src 貼到 b 的 (ox, oy)（透明的不貼）。 */
function blit(b, src, ox, oy) {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const v = src.data[y * src.w + x];
    if (!v) continue;
    const tx = x + ox, ty = y + oy;
    if (tx >= 0 && ty >= 0 && tx < b.w && ty < b.h) b.data[ty * b.w + tx] = v;
  }
}

/** 四邊各多留 1 像素再描外框（共用 paintRock 的鋸齒會畫到格邊上，那一排沒有外框）。回傳新的 { buf, ax, ay }。 */
function padOutline(r) {
  const src = r.buf, b = new PixelBuffer(src.w + 2, src.h + 2);
  blit(b, src, 1, 1);
  b.outline(SKY_OUTLINE);
  return { buf: b, ax: r.ax + 1, ay: r.ay + 1 };
}

/**
 * 在畫好（含外框）的立牌頂上鋪一層青苔：每一行最上面那個外框往下 depth 個像素換成苔（左亮右暗、偶爾垂下一點、偶爾露出石頭）。
 * 斜的輪廓在同一行往下疊好幾格外框，外框留著（苔鋪在外框裡面）。回傳同一個 buf。
 */
export function mossCap(b, depth, variant) {
  const W = b.w, H = b.h, line = pack(SKY_OUTLINE), top = new Int32Array(W).fill(-1);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (b.data[y * W + x]) { top[x] = y; break; }
  const xs = [...top.keys()].filter((x) => top[x] >= 0);
  if (!xs.length) return b;
  const x0 = xs[0], x1 = xs[xs.length - 1];
  for (const x of xs) {
    const u = (x - x0) / Math.max(1, x1 - x0);
    if (hash2(x >> 2, 3, variant + 51) > 0.82) continue; // 偶爾露出石頭
    const drip = depth + Math.floor(hash2(x >> 1, 5, variant + 53) * 2.4) - (x === x0 || x === x1 ? depth : 0);
    for (let k = 1, y = top[x] + 1; k <= drip && y < H && b.data[y * W + x]; y++) {
      if (b.data[y * W + x] === line) continue;
      b.set(x, y, k === 1 ? (u < 0.5 ? SKY_MOSS[5] : SKY_MOSS[4]) : u < 0.35 ? SKY_MOSS[4] : u < 0.75 ? SKY_MOSS[3] : SKY_MOSS[2]);
      k++;
    }
  }
  return b;
}

/** 島岩（擺放資料的崖岩、大石，補滿的岩石）：共用的 paintRock 換灰白石色，頂上鋪青苔。 */
export function paintCrag(w, h, variant) {
  const r = padOutline(paintRock(w, h, variant, SKY_KIT));
  mossCap(r.buf, Math.max(3, Math.round(h * 0.18)), variant);
  return r;
}

/** 斷掉的石柱（擺放資料的拱廊柱、矮柱）：白石的圓柱、上端斷掉，頂上一點青苔。 */
export function paintBrokenColumn(w, h, variant) {
  const r = padOutline(paintColumn(w, h, variant, MARBLE_KIT, true));
  mossCap(r.buf, 2, variant);
  return r;
}

/** 立著的灰白石板（補滿；規格「浮台由灰白石板及青苔接合」的石板，有的立起來、斷了一角）：共用的石碑換白石色，頂上青苔。 */
export function paintSlab(w, h, variant) {
  const r = padOutline(paintStele(w, h, variant, MARBLE_KIT, variant % 2 ? "flat" : "point"));
  mossCap(r.buf, 2, variant);
  return r;
}

/** 被風吹斜的高地樹：細樹幹、樹冠整團偏向東邊（風從西邊吹）、比暮穗林的樹小。 */
export function paintWindTree(variant) {
  const size = 15 + Math.round(hash2(variant, 1, 71) * 6);
  const can = paintCanopy(size, variant * 7 + 3, SKY_LEAF), trunk = paintTrunk(0.26 + hash2(variant, 2, 71) * 0.06, variant + 5);
  const lean = 6 + Math.round(hash2(variant, 3, 71) * 4); // 樹冠往東偏幾像素
  const W = can.buf.w + lean + 4, show = 20 + Math.round(hash2(variant, 4, 71) * 6), H = can.buf.h + show, b = new PixelBuffer(W, H);
  const cx = Math.round(can.buf.w / 2) + 2, base = H - 3;
  blit(b, trunk.buf, cx - trunk.ax, base - trunk.ay);
  blit(b, can.buf, cx + lean - can.ax, 0);
  return { buf: b, ax: cx, ay: base };
}

/** 斷桅（補滿時偶爾一根）：舊畫面同一區的斷桅（zone_sky_props.js paintMast）。 */
export function paintSkyMast(variant) {
  return paintMast({ r: 0.7 + hash2(variant, 1, 73) * 0.2, variant });
}

/** 首領房外圍的斷桅：比補滿的高一截，頂上掛一截橫桁與撕裂的破帆（舊畫面的 paintSail），腳下壓著石座。 */
export function paintBossMast(variant) {
  const m = paintMast({ r: 0.95, variant: variant + 11 }), sail = paintSail(28 + variant * 2, variant + 3);
  const extra = 26, W = Math.max(m.buf.w, sail.buf.w), H = m.buf.h + extra, b = new PixelBuffer(W, H);
  const cx = Math.round(W / 2), base = H - (m.buf.h - m.ay);
  // 桅杆往上接長（同色的木紋）：先畫上面那一截，再把原本的斷桅貼在下面
  const mw = Math.round(0.95 * 16 * 0.9) + 2, half = Math.floor(mw / 2);
  const WOOD = ["#2e241f", "#4d3b2e", "#6e5640", "#93785a"];
  for (let y = 4; y < extra + 10; y++) for (let x = -half + 1; x <= half - 1; x++) {
    const k = x / half;
    b.set(cx + x, y, k < -0.5 ? WOOD[0] : k > 0.45 ? WOOD[3] : hash2(x, y >> 2, variant) > 0.8 ? WOOD[1] : WOOD[2]);
  }
  blit(b, m.buf, cx - m.ax, base - m.ay);
  blit(b, sail.buf, cx - sail.ax + 2, 10 - Math.round(sail.buf.h * 0.25));
  b.outline(SKY_OUTLINE);
  return { buf: b, ax: cx, ay: base };
}

/** 島下的雲（鏡頭那一側往下看到的雲海；舊畫面邊界的雲堤）：腳底在雲的下緣中間。雲不描外框（同舊畫面，柔和）。 */
export function paintUnderCloud(size, variant) {
  const c = paintCloud(size, variant);
  let bottom = c.buf.h - 1;
  for (; bottom > 0; bottom--) { let any = false; for (let x = 0; x < c.buf.w; x++) if (c.buf.data[bottom * c.buf.w + x]) { any = true; break; } if (any) break; }
  return { buf: c.buf, ax: c.ax, ay: bottom };
}

/** 地上的小東西（地面小物）：灰白碎石（變體 0、1）或一小片被風吹來的帆布屑（變體 2）。 */
export function paintChip(v) {
  const w = 5 + v * 2, h = 3 + (v & 1), b = new PixelBuffer(w + 2, h + 2);
  if (v === 2) {
    for (let x = 0; x < w; x++) { const y = 1 + Math.round(Math.sin(x * 0.9) * 0.8 + 1); b.set(1 + x, y, x < w / 2 ? "#c9c1a0" : "#a49c80"); b.set(1 + x, y + 1, "#8d8a78"); }
  } else {
    b.ellipse(1 + w / 2, 1 + h / 2, w / 2, h / 2, SKY_STONE[3], (dx, dy) => (dx + dy < -0.4 ? SKY_STONE[4] : dx + dy < 0.3 ? SKY_STONE[3] : SKY_STONE[2]));
  }
  b.outline(SKY_OUTLINE);
  return { buf: b, ax: Math.round(1 + w / 2), ay: h + 1 };
}
