// HD-2D 景物立牌的樹：程式繪製的像素圖（樹幹＋樹冠），用舊畫面現成的畫法 sprites/props.js 的 paintTrunk、paintCanopy 拼起來。
// 呼叫者：scenery.js（照變體的鍵放進立牌的貼圖集 atlas.js）。node 裡可以跑（只用 PixelBuffer）。
// 1 格像素＝1/16 世界單位（跟英雄一樣，不縮放）；大小照舊畫面邊界樹冠的範圍（半徑 32–46 像素）。

import { PixelBuffer, hash2 } from "../pixel.js";
import { paintTrunk, paintCanopy } from "../sprites/props.js";

/** 變體數（每間房從這幾棵裡挑）。 */
export const TREE_VARIANTS = 8;

/** 第 variant 棵樹的格的鍵（之後的區域票可以加自己的樹冠色）。 */
export const treeKey = (variant) => `tree|forest|${variant}`;

/** 畫第 variant 棵樹：回傳 { buf, ax, ay }（ax／ay＝腳底，樹幹根部的中心）。 */
export function paintTree(variant) {
  const size = 30 + Math.round(hash2(variant, 3, 71) * 16); // 樹冠半徑（像素）
  const can = paintCanopy(size, variant * 7 + 3);
  const trunk = paintTrunk(0.38 + hash2(variant, 5, 71) * 0.18, variant);
  const show = 18 + Math.round(hash2(variant, 9, 71) * 10); // 樹冠下面露出來的樹幹（像素）
  const W = Math.max(can.buf.w, trunk.buf.w), H = can.buf.h + show;
  const b = new PixelBuffer(W, H);
  const blit = (src, ox, oy) => {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const v = src.data[y * src.w + x];
      if (!v) continue;
      const tx = x + ox, ty = y + oy;
      if (tx >= 0 && ty >= 0 && tx < W && ty < H) b.data[ty * W + tx] = v;
    }
  };
  const cx = Math.round(W / 2), baseY = H - 3;
  blit(trunk.buf, cx - trunk.ax, baseY - trunk.ay); // 樹幹的根在最下面
  blit(can.buf, cx - can.ax, 0); // 樹冠在最上面，蓋住樹幹的上半（樹幹 46 像素高，露出來的只有 show）
  return { buf: b, ax: cx, ay: baseY };
}
