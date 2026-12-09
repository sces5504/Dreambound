// 寂鐘原（Zone_Despair，主題 "despair"）HD-2D 景物立牌的像素圖：切片岩、矮石牆、碎牆、斷柱、拱（飛拱的拱肋、斷掉的高拱）、台基、碎地板、骨質尖塔、荊棘、焦黑枯樹、灰屑。
// 大石用共用的 sprites/scenery_kit.js 的 paintRock（換寂鐘原的色盤）；色盤、碎牆的石塊牆面、無舌巨鐘／小鐘架／白布旗在 zone_despair_props.js（舊畫面同一份）。
// 呼叫者：zone_despair_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0007：#292836 #4E4657 #8A7379 #D3AE9D（「乾灰泥與露出石片」「低矮碎牆形成外緣」）。
// 畫法同暮穗林的樹（sprites/props.js）：1 單位＝16 像素、深色外框、左上受光、微俯視（上面一條頂面亮）。每個函式回傳 { buf, ax, ay }（ax／ay＝腳底）。

import { PixelBuffer, hash2 } from "../pixel.js";
import { paintRock } from "../sprites/scenery_kit.js";
import { OUTLINE, ASH, BRONZE, WOOD, stoneFace } from "./zone_despair_props.js";

/** 灰石（6 階由暗到亮）：大石、切片岩。 */
export const DESPAIR_STONE = [ASH[0], ASH[1], ASH[2], ASH[3], ASH[4], ASH[5]];
/** 廢墟的石材：比灰石亮一階、偏灰粉（規格「灰粉色塊」）。 */
export const RUIN_STONE = [ASH[1], ASH[2], ASH[3], ASH[4], ASH[5], ASH[6]];
/** 骨（骨質尖塔）：褪色的米灰。 */
export const BONE = ["#2e2a2c", "#4e4646", "#77696a", "#a08e88", "#c8b4a6", "#e2d2c4"];
export const DESPAIR_KIT = { pal: DESPAIR_STONE, accent: ASH[0], outline: OUTLINE };
const RUIN_KIT = { pal: RUIN_STONE, accent: ASH[1], outline: OUTLINE };

const fin = (b, ax, ay) => { b.outline(OUTLINE); return { buf: b, ax, ay }; };

/** 大石（Rock8A、碎岩）：共用的岩石，寂鐘原的灰石。 */
export const paintAshBoulder = (w, h, v) => paintRock(w, h, v, DESPAIR_KIT);

/** 切片岩（SlicedRocksGath、ShattRocks）：幾片斜立的薄岩板擠在一起，斷面亮、側面暗，頂端尖。 */
export function paintShard(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h;
  const n = Math.max(2, Math.min(5, Math.round(w / 10)));
  const slabs = Array.from({ length: n }, (_, i) => {
    const sw = Math.max(5, Math.round((w / n) * (1.1 + hash2(i, variant, 41) * 0.5)));
    const sh = Math.round(h * (0.55 + hash2(variant, i, 42) * 0.45));
    const x = Math.round(1 + (w - sw) * (n === 1 ? 0.5 : i / (n - 1)));
    return { x, sw, sh, lean: (hash2(i, variant, 43) - 0.5) * sw * 0.8 };
  }).sort((a, c) => c.sh - a.sh); // 高的在後面先畫
  slabs.forEach((s, i) => {
    const X = (v) => Math.max(1, Math.min(w, v)); // 留一圈給外框
    const top = Math.max(1, base - s.sh), tip = X(s.x + s.sw * (0.3 + hash2(i, variant, 44) * 0.4) + s.lean);
    const pts = [[X(s.x), base], [X(s.x + s.lean * 0.4), top + s.sh * 0.25], [tip, top], [X(s.x + s.sw + s.lean * 0.3), top + s.sh * 0.18], [X(s.x + s.sw), base]];
    b.polygon(pts, DESPAIR_STONE[2], (x, y) => {
      const u = (x - s.x) / s.sw, v = (y - top) / s.sh, nn = hash2(x >> 1, y >> 2, variant + i);
      if (v > 0.9) return DESPAIR_STONE[0];
      const band = ((y + i * 3) >> 2) % 3 === 0; // 一層層的切面
      const l = 0.5 - u * 1.1 - v * 0.35 + (nn - 0.5) * 0.25;
      return l > 0.25 ? (band ? DESPAIR_STONE[5] : DESPAIR_STONE[4]) : l > -0.15 ? (band ? DESPAIR_STONE[3] : DESPAIR_STONE[2]) : DESPAIR_STONE[1];
    });
    b.line(tip, top, X(s.x + s.lean * 0.4), top + s.sh * 0.25, DESPAIR_STONE[5], 1); // 受光的斷口
  });
  return fin(b, Math.round(1 + w / 2), base + 1);
}

/** 矮石牆（Stone_Wall_001）：一段乾砌的石塊矮牆，頂面一條亮的壓頂石；variant 決定頂端缺幾塊。 */
export function paintLowWall(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), top = Math.max(4, Math.round(h * 0.3));
  for (let y = 0; y < top; y++) for (let x = 0; x < w; x++) { // 頂面（往後的厚度）
    const n = hash2(x >> 2, y >> 1, variant + 5);
    b.set(1 + x, 1 + y, y === 0 ? ASH[5] : n > 0.55 ? ASH[4] : ASH[3]);
  }
  stoneFace(b, 1, 1 + top, w, h - top, variant, 2);
  for (let x = 0; x < w; x += 2) if (hash2(x, variant, 7) > 0.5) b.set(1 + x, h, ASH[5]); // 牆腳的灰
  return fin(b, Math.round(1 + w / 2), h + 1);
}

/** 碎牆（Broken_Wall_Top／Bottom、Broken_Entrance）：比矮石牆高的磚牆殘段，頂端參差斷掉，偶爾一個拱窗的下半。 */
export function paintRuinWall(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), top = Math.max(3, Math.round(Math.min(h * 0.18, 8)));
  const cut = (x) => Math.round(h * 0.35 * hash2(Math.floor(x / 6), variant, 51) * (0.4 + Math.abs(x / w - 0.5)));
  for (let x = 0; x < w; x++) {
    const c0 = cut(x);
    for (let y = c0; y < h; y++) {
      const row = y >> 2, brick = (x + (row % 2) * 5) >> 3;
      const seam = (y & 3) === 0 || ((x + (row % 2) * 5) & 7) === 0;
      const nn = hash2(brick, row, variant + 9);
      let c = seam ? RUIN_STONE[1] : nn > 0.7 ? RUIN_STONE[4] : nn > 0.3 ? RUIN_STONE[3] : RUIN_STONE[2];
      if (y < c0 + top) c = y === c0 ? RUIN_STONE[5] : RUIN_STONE[4]; // 斷口上面看得到的厚度
      if (x < 2) c = RUIN_STONE[4]; else if (x >= w - 2) c = RUIN_STONE[1];
      if (y >= h - 2) c = RUIN_STONE[0];
      b.set(1 + x, 1 + y, c);
    }
  }
  if (w >= 24 && h >= 32 && hash2(variant, 3, 52) > 0.45) { // 拱窗的下半（深色）
    const cx = 1 + w * (0.35 + hash2(variant, 4, 52) * 0.3), wy = h * 0.45, rw = Math.max(3, w * 0.14);
    for (let y = Math.round(wy); y < h * 0.8; y++) for (let x = -rw; x <= rw; x++) if (b.get(Math.round(cx + x), y)) b.set(Math.round(cx + x), y, x > rw - 2 ? RUIN_STONE[3] : ASH[0]);
  }
  return fin(b, Math.round(1 + w / 2), h + 1);
}

/** 斷柱（Column_Broken）：共用的柱子畫法換廢墟的石材，上端斷掉。 */
export function paintRuinColumn(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, cap = Math.max(2, Math.round(w * 0.3)), shaft = Math.max(3, w - 4), sx = x0 + Math.round((w - shaft) / 2);
  const cut = (x) => Math.round(h * (0.04 + hash2(x >> 1, variant, 5) * 0.1));
  for (let x = 0; x < shaft; x++) {
    const u = x / Math.max(1, shaft - 1), c = u < 0.25 ? RUIN_STONE[4] : u < 0.55 ? RUIN_STONE[3] : u < 0.8 ? RUIN_STONE[2] : RUIN_STONE[1];
    for (let y = 1 + cut(x); y < 1 + h - cap; y++) b.set(sx + x, y, (x % 4 === 1 && y > cut(x) + 3) ? RUIN_STONE[Math.max(1, RUIN_STONE.indexOf(c) - 1)] : hash2(sx + x, y >> 1, variant) > 0.94 ? ASH[1] : c); // 柱身的凹槽
    b.set(sx + x, 1 + cut(x), RUIN_STONE[5]);
  }
  for (let x = 0; x < w; x++) { // 柱腳
    const u = x / Math.max(1, w - 1), c = u < 0.3 ? RUIN_STONE[4] : u < 0.7 ? RUIN_STONE[2] : RUIN_STONE[1];
    for (let y = 1 + h - cap; y < 1 + h; y++) b.set(x0 + x, y, y === h ? RUIN_STONE[0] : c);
  }
  return fin(b, Math.round(x0 + w / 2), h + 1);
}

/**
 * 拱（Arch_Flying＝飛拱的殘段；Arch_06／03_Broken＝斷掉的高拱）：一根墩柱，柱頂起拱往旁邊彎上去，在拱頂之前斷掉（斷口參差）。
 * tall＝高拱（墩柱比較高、拱比較大）。拱石一塊一塊照弧排（放射狀的縫）。variant 決定往左還是往右彎、斷在哪裡。
 */
export function paintArch(w, h, variant, tall = false) {
  const b = new PixelBuffer(w + 2, h + 2), right = hash2(variant, 1, 61) > 0.5, base = h;
  const pierW = Math.max(5, Math.round(w * (tall ? 0.34 : 0.3))), thick = pierW; // 拱跟墩柱一樣厚（拱腳正好坐在柱頂上）
  const spring = Math.round(h * (tall ? 0.45 : 0.55)); // 起拱的高度（從上面數的 y）
  const px = right ? 1 : 1 + w - pierW;
  const stone = (x, y, u) => { const row = y >> 2, nn = hash2((x + (row % 2) * 3) >> 3, row, variant + 2), seam = (y & 3) === 0; return seam ? RUIN_STONE[1] : u < 0.3 ? RUIN_STONE[4] : u > 0.75 ? RUIN_STONE[1] : nn > 0.6 ? RUIN_STONE[3] : RUIN_STONE[2]; };
  for (let x = 0; x < pierW; x++) for (let y = spring; y < base; y++) b.set(px + x, 1 + y, y >= base - 2 ? RUIN_STONE[0] : stone(px + x, y, x / pierW)); // 墩柱
  for (let x = -1; x <= pierW; x++) for (let y = spring - 2; y < spring + 1; y++) b.set(px + x, 1 + y, y === spring - 2 ? RUIN_STONE[5] : RUIN_STONE[3]); // 柱頂的托石
  // 拱：橢圓的一段，從柱頂（左右其中一邊）往另一邊彎上去；橫半徑＝到另一邊的距離、直半徑＝起拱到頂
  const rx = w - 1, ry = spring - 2, cx = right ? px + rx : px + pierW - 1 - rx, cy = 1 + spring; // 外緣從墩柱的外側起拱
  const end = 0.32 + hash2(variant, 2, 61) * 0.14; // 斷在弧的 32–46%（拱頂是 50%）
  for (let t = 0; t <= end; t += 0.002) {
    const a = Math.PI * (1 - t), ca = right ? Math.cos(a) : -Math.cos(a);
    const block = Math.floor(t / 0.07), seam = t - block * 0.07 < 0.005, odd = block % 2 === 1; // 拱石之間的縫；相鄰的拱石深淺錯開
    const k1 = t > end - 0.04 ? Math.round(thick * (0.3 + hash2(Math.round(t * 400), variant, 62) * 0.7)) : thick; // 斷口參差
    for (let k = 0; k < k1; k++) {
      const x = Math.round(cx + ca * (rx - k)), y = Math.round(cy - Math.sin(a) * (ry - k));
      if (x < 1 || x > w || y < 1 || y > h) continue;
      b.set(x, y, seam ? RUIN_STONE[1] : k === 0 ? RUIN_STONE[5] : k >= thick - 1 ? RUIN_STONE[1] : k < thick * 0.4 ? RUIN_STONE[odd ? 3 : 4] : RUIN_STONE[odd ? 2 : 3]);
    }
  }
  return fin(b, Math.round(1 + w / 2), base + 1);
}

/** 台基（Base_Broken）：兩三層往上縮的方石台階，上層缺了一角、裂開。 */
export function paintPlinth(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), steps = h >= 40 ? 3 : 2;
  let x0 = 1, x1 = 1 + w, y1 = 1 + h;
  for (let s = 0; s < steps; s++) {
    const sh = Math.round((h / steps) * (s === steps - 1 ? 1.05 : 0.95)), top = Math.max(3, Math.round(sh * 0.32));
    const chip = s === steps - 1 ? Math.round((x1 - x0) * (0.25 + hash2(variant, s, 71) * 0.3)) : 0, left = hash2(variant, 9, 71) > 0.5;
    for (let x = x0; x < x1; x++) {
      const broken = chip && (left ? x < x0 + chip : x >= x1 - chip);
      const y0 = y1 - sh + (broken ? Math.round(sh * 0.45 + hash2(x >> 1, s, variant) * 4) : 0);
      for (let y = Math.max(1, y0); y < y1; y++) {
        const u = (x - x0) / (x1 - x0), face = y >= y0 + top;
        const nn = hash2(x >> 2, y >> 2, variant + s);
        b.set(x, y, !face ? (y === y0 ? RUIN_STONE[5] : nn > 0.6 ? RUIN_STONE[5] : RUIN_STONE[4]) : y >= y1 - 1 ? RUIN_STONE[0] : u < 0.15 ? RUIN_STONE[3] : u > 0.85 ? RUIN_STONE[1] : nn > 0.75 ? RUIN_STONE[3] : RUIN_STONE[2]);
      }
    }
    b.line(x0 + (x1 - x0) * 0.4, y1 - sh + top, x0 + (x1 - x0) * 0.5, y1 - 2, ASH[1], 1); // 裂縫
    y1 -= sh - Math.round(sh * 0.3); const inset = Math.round((x1 - x0) * 0.12); x0 += inset; x1 -= inset;
  }
  return fin(b, Math.round(1 + w / 2), h + 1);
}

/** 碎地板（Base_Floor_Broken）：翹起來的一塊鋪石地板（幾塊方磚、邊緣斷掉），矮。 */
export function paintFloorSlab(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), face = Math.max(3, Math.round(h * 0.35)), top = h - face;
  for (let x = 0; x < w; x++) {
    const ragged = Math.round(hash2(x >> 2, variant, 81) * top * 0.35 * (Math.abs(x / w - 0.5) * 2));
    for (let y = ragged; y < h; y++) {
      const tile = ((x >> 3) + (y >> 2)) & 1, isTop = y < top;
      b.set(1 + x, 1 + y, isTop ? ((x & 7) === 0 || (y & 3) === 0 ? RUIN_STONE[2] : tile ? RUIN_STONE[4] : RUIN_STONE[3]) : y >= h - 1 ? RUIN_STONE[0] : RUIN_STONE[1 + (hash2(x >> 2, 1, variant) > 0.6 ? 1 : 0)]);
    }
  }
  return fin(b, Math.round(1 + w / 2), h + 1);
}

/** 骨質尖塔（BioStructure、BioDetails、BioCocoon）：幾根彎的骨刺從灰裡長出來，米灰帶暗紅的節。 */
export function paintSpire(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, n = Math.max(1, Math.min(4, Math.round(w / 9)));
  for (let i = 0; i < n; i++) {
    const bx = 1 + w * ((i + 0.5) / n) + (hash2(i, variant, 91) - 0.5) * 4, sh = h * (i === Math.floor(n / 2) ? 1 : 0.55 + hash2(variant, i, 92) * 0.35);
    const bend = (hash2(i, variant, 93) - 0.5) * w * 0.5, rw = Math.max(2.5, (w / n) * 0.42);
    for (let y = 0; y < sh; y++) {
      const t = y / sh, cx = bx + bend * t * t, half = rw * (1 - t) + 0.6;
      for (let x = -half; x <= half; x++) {
        const u = (x + half) / (half * 2), ring = ((y + i * 5) % 9) < 1;
        b.set(Math.round(cx + x), base - y, ring ? "#5a3a3e" : u < 0.3 ? BONE[4] : u < 0.7 ? BONE[3] : BONE[2]);
      }
    }
  }
  for (let x = 0; x < w; x++) if (hash2(x, variant, 94) > 0.4) b.set(1 + x, base, ASH[3]); // 根部的灰
  return fin(b, Math.round(1 + w / 2), base + 1);
}

/** 荊棘（藤蔓的碰撞物、補滿荊棘房）：糾結的深色帶刺枯藤，一小叢。 */
export function paintBramble(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h;
  for (let i = 0; i < 6; i++) {
    let x = 1 + w * (0.15 + hash2(i, variant, 101) * 0.7), y = base, a = -Math.PI / 2 + (hash2(variant, i, 102) - 0.5) * 1.6;
    const len = h * (0.6 + hash2(i, variant, 103) * 0.5);
    for (let s = 0; s < len; s += 2) {
      const nx = x + Math.cos(a) * 2, ny = y + Math.sin(a) * 2;
      b.line(x, y, nx, ny, s < len * 0.4 ? WOOD[1] : WOOD[2], s < len * 0.3 ? 2 : 1);
      if (hash2(s, i, variant) > 0.7) b.set(Math.round(nx + Math.sin(a) * 2), Math.round(ny - Math.cos(a) * 2), WOOD[3]); // 刺
      a += (hash2(s, i + variant, 104) - 0.5) * 0.7; x = nx; y = ny;
    }
  }
  for (let x = 0; x < w; x += 2) b.set(1 + x, base, ASH[2]);
  return fin(b, Math.round(1 + w / 2), base + 1);
}

/** 焦黑枯樹（補滿）：裂開的黑樹幹、光禿的斷枝（同舊畫面房內枯樹的樣子，大一號）。 */
export function paintCharredTree(variant) {
  const W = 64, H = 84, b = new PixelBuffer(W, H), cx = 32, base = H - 3, tall = 40 + Math.round(hash2(variant, 1, 111) * 14);
  for (let y = 0; y < tall; y++) {
    const half = Math.max(1.5, 5.5 * (1 - y / (tall * 1.3))) + (y < 5 ? (5 - y) * 0.8 : 0);
    const sway = Math.sin(y * 0.12 + variant) * 1.5;
    for (let x = -half; x <= half; x++) b.set(Math.round(cx + x + sway), base - y, x < -half * 0.35 ? WOOD[2] : x > half * 0.4 ? WOOD[0] : hash2(x | 0, y >> 2, variant) > 0.85 ? "#5a2e26" : WOOD[1]); // 偶爾一點餘燼的暗紅
  }
  const branch = (x, y, a, len, wd, d) => {
    if (len < 4 || d > 4) return;
    const nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
    b.line(x, y, nx, ny, d < 2 ? WOOD[1] : WOOD[2], wd);
    branch(nx, ny, a - 0.5 + hash2(d, variant, 112) * 0.3, len * 0.62, Math.max(1, wd - 1), d + 1);
    if (hash2(variant, d, 113) > 0.35) branch(nx, ny, a + 0.45 + hash2(variant, d, 114) * 0.3, len * 0.55, 1, d + 1);
  };
  branch(cx, base - tall * 0.75, -Math.PI / 2 - 0.5, 16, 2, 0);
  branch(cx + 1, base - tall * 0.6, -Math.PI / 2 + 0.7, 13, 2, 0);
  b.ellipse(cx, base, 9, 2.5, ASH[2]); // 根部的灰
  return fin(b, cx, base + 1);
}

/** 灰屑（地面小物）：碎石子、碎鐘片的小點。v＝0–2。 */
export function paintAshChip(v) {
  const b = new PixelBuffer(10, 6);
  if (v === 2) { b.rect(2, 2, 5, 2, BRONZE[2]); b.rect(2, 2, 3, 1, BRONZE[4]); } // 碎鐘片
  else { b.ellipse(5, 3, 3 + v, 1.6, ASH[4]); b.set(4, 2, ASH[6]); }
  b.outline(OUTLINE);
  return { buf: b, ax: 5, ay: 5 };
}
