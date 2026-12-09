// HD-2D 景物立牌的樹（暮穗林）：程式繪製的像素圖——分叉的樹幹（樹皮紋、根部張開、受光的左緣）＋一團一團的葉簇（葉片的紋理、暗的下緣、暮色的暖亮邊、垂下來的葉梢）、整棵一圈深色外框。
// 呼叫者：scenery.js（照變體的鍵放進立牌的貼圖集 atlas.js）。node 裡可以跑（只用 PixelBuffer）。舊畫面不用這裡（它畫 sprites/props.js 的樹冠）。
// 1 格像素＝1/16 世界單位；每個變體的格的大小與腳底跟之前（舊畫面樹冠＋樹幹拼起來）一樣，景物的擺法、遮擋、淡出都不變（審查修正 R9 #6 重畫）。

import { PixelBuffer, hash2, pack } from "../pixel.js";
import { paintTrunk } from "../sprites/props.js";

/** 變體數（每間房從這幾棵裡挑）。 */
export const TREE_VARIANTS = 8;

/** 第 variant 棵樹的格的鍵（之後的區域票可以加自己的樹冠色）。 */
export const treeKey = (variant) => `tree|forest|${variant}`;

/** 葉（暗 → 亮）、暮色的暖亮邊、樹皮（暗 → 亮）、外框。 */
const LEAF = ["#0f1f1a", "#17301f", "#21422a", "#2f5832", "#43703c", "#5f8a47"];
const DUSK = ["#8a9a52", "#b4b062"];
const BARK = ["#1a1412", "#2c211c", "#433229", "#5c4636", "#7a5e48"];
const OUTLINE = "#0a0f0c";
const LEAVES = new Set([...LEAF, ...DUSK].map((c) => pack(c)));
const at = (pal, i) => pal[Math.max(0, Math.min(pal.length - 1, Math.round(i)))];

/** 畫第 variant 棵樹：回傳 { buf, ax, ay }（ax／ay＝腳底，樹幹根部的中心）。 */
export function paintTree(variant) {
  // 格的大小與腳底照之前的算法（樹冠半徑 30–46 像素、樹冠下露出的樹幹 18–28 像素）
  const size = 30 + Math.round(hash2(variant, 3, 71) * 16);
  const trunkR = 0.38 + hash2(variant, 5, 71) * 0.18, trunkW = paintTrunk(trunkR, variant).buf.w;
  const show = 18 + Math.round(hash2(variant, 9, 71) * 10);
  const canW = size * 2 + 6, canH = Math.round(size * 1.7) + 6;
  const W = Math.max(canW, trunkW), H = canH + show;
  const b = new PixelBuffer(W, H);
  const cx = Math.round(W / 2), baseY = H - 3;
  trunk(b, variant, cx, baseY, trunkR, canH * 0.55);
  canopy(b, variant, cx, size);
  b.outline(OUTLINE);
  return { buf: b, ax: cx, ay: baseY };
}

/** 樹幹：根部張開、往上收窄、在樹冠裡分成兩三根枝；樹皮的斜紋、受光的左緣。top＝分叉的高度（像素 y）。 */
function trunk(b, variant, cx, base, r, top) {
  const half0 = Math.max(2.5, r * 16 * 0.55), lean = (hash2(variant, 2, 81) - 0.5) * 4;
  const mid = (y) => cx + lean * ((base - y) / Math.max(1, base - top)) ** 1.4;
  for (let y = Math.round(top); y <= base; y++) {
    const k = (base - y) / Math.max(1, base - top), root = y > base - 5 ? (y - (base - 5)) * 1.1 : 0;
    const half = half0 * (1 - k * 0.35) + root, m = mid(y);
    for (let x = Math.round(m - half); x <= Math.round(m + half); x++) {
      const u = (x - (m - half)) / (half * 2 || 1), streak = (Math.round(u * 6 * half) + Math.round(y * 0.45)) % 5 === 0;
      let t = u < 0.22 ? 4 : u < 0.55 ? 3 : u < 0.82 ? 2 : 1;
      if (streak && half > 2) t -= 1;
      b.set(x, y, at(BARK, t));
    }
  }
  for (const s of [-1, 1]) b.line(mid(base) + s * half0 * 0.7, base - 1, mid(base) + s * (half0 * 2.2 + hash2(variant, s + 4, 81) * 3), base + 1, BARK[2], 1.5); // 地上的根
  const arms = 2 + (hash2(variant, 6, 81) > 0.5 ? 1 : 0); // 伸進樹冠的枝（葉縫裡看得到一點）
  for (let i = 0; i < arms; i++) {
    const side = i === 0 ? -1 : i === 1 ? 1 : (hash2(variant, 7, 81) > 0.5 ? 1 : -1), y0 = top + 2;
    const x1 = mid(y0) + side * (6 + hash2(variant, i, 82) * 10), y1 = top - 10 - hash2(i, variant, 83) * 12;
    b.line(mid(y0), y0, x1, y1, BARK[2], Math.max(1.5, half0 * 0.7));
    b.line(mid(y0) - 0.5, y0 - 0.5, x1 - 0.5, y1 - 0.5, BARK[3], 1);
  }
}

/** 樹冠：幾團葉簇（後面的先畫），每團用小片葉子的紋理照受光方向分五階＋左上一點暮色的暖亮邊、下緣一段暗縫；整棵樹冠的下緣垂下幾條葉梢。 */
function canopy(b, variant, cx, s) {
  const cy = Math.round(s * 0.85) + 3;
  const clumps = [];
  const n = 6 + Math.floor(hash2(variant, 1, 91) * 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash2(i, variant, 92) * 0.7, d = s * (0.32 + hash2(variant, i, 93) * 0.26);
    clumps.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.72, r: s * (0.36 + hash2(i, variant, 94) * 0.16) });
  }
  clumps.push({ x: cx - s * 0.05, y: cy - s * 0.18, r: s * 0.5 }); // 頂上那一團
  clumps.sort((p, q) => p.y - q.y || p.x - q.x);
  clumps.forEach((c, ci) => {
    const back = c.y < cy - s * 0.25 ? 0 : 0.15; // 前面（下面）的團亮一點點，前後才分得開
    b.ellipse(c.x, c.y, c.r, c.r * 0.82, LEAF[2], (dx, dy) => {
      const px = Math.floor(c.x + dx * c.r), py = Math.floor(c.y + dy * c.r * 0.82);
      const leaf = hash2(px >> 1, (py + (px >> 2)) >> 1, 95 + ci) - 0.5; // 小片葉子：兩像素一片、錯開排
      const light = -dx * 0.45 - dy * 0.75 + leaf * 0.55 + back;
      const rim = dx * dx + dy * dy > 0.62;
      if (rim && light > 0.55) return hash2(px, py, 96) > 0.45 ? DUSK[1] : DUSK[0]; // 左上的邊：暮色的暖光
      if (light > 0.6) return LEAF[5];
      if (light > 0.25) return LEAF[4];
      if (light > -0.15) return LEAF[3];
      if (light > -0.6) return LEAF[2];
      return LEAF[1];
    });
    for (let k = -3; k <= 3; k++) { // 團與團之間的暗縫：每團下緣一段弧（連起來，不是零星的點）
      const a = Math.PI / 2 + k * 0.16, x = c.x + Math.cos(a) * c.r * 0.97, y = c.y + Math.sin(a) * c.r * 0.8;
      b.set(x, y, LEAF[1]);
    }
  });
  for (let i = 0; i < 6 + Math.floor(s / 6); i++) { // 下緣垂下來的葉梢
    const x = Math.round(cx + (hash2(i, variant, 100) - 0.5) * s * 1.6);
    let y = 0;
    for (let yy = Math.min(b.h - 1, Math.round(cy + s * 0.9)); yy > 0; yy--) if (LEAVES.has(b.get(x, yy))) { y = yy; break; } // 最下面的葉子（不是樹幹）
    if (!y || y < cy) continue;
    const len = 1 + Math.round(hash2(variant, i, 101) * 3);
    for (let k = 1; k <= len; k++) b.set(x, y + k, k === len ? LEAF[1] : LEAF[2]);
  }
}
