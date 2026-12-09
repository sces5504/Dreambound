// 草叢長什麼樣子：顏色（4 組 × 3 階，區域包主題可以換）、哪幾叢在陽光下（用第 4 組亮色）、一叢草的每根草葉怎麼畫。
// 兩套畫面共用（issue #58）：舊畫面 draw_world.js drawTufts 每幀照這裡畫（會擺動）；HD-2D 的 hd2d/clutter.js 進房時照這裡把每一種草叢畫成一格立牌。
// 草叢放在哪裡在 ground_plan.js。純函式，node 裡可以跑。

import { ZONE_THEMES } from "./zone_packs/index.js";

/** 預設（暮穗林）的草叢色：4 組 × 3 階（暗、中、亮）；第 4 組是陽光下。 */
export const DEFAULT_TUFTS = [["#2a4a2c", "#3f6a3a", "#5f8a48"], ["#2f4f2a", "#4a7038", "#7a9a4a"], ["#26402a", "#355c34", "#4f7a3e"], ["#3f5a2a", "#6f8f3a", "#b4c25a"]];

/** 這個地面主題（world.room.theme）的草叢色：區域包主題的 tufts，沒有就用預設。 */
export const tuftColors = (theme) => ZONE_THEMES[theme]?.tufts ?? DEFAULT_TUFTS;

/** 這叢草在不在陽光下：離某個陽光光池（ground_plan.js 的 lights 裡 sun 的那些）的中心小於半徑的 0.75。 */
export const isSunlit = (tf, suns) => suns.some((l) => Math.hypot(tf.x - l.x, tf.y - l.y) < l.r * 0.75);

/** 這叢草用第幾組顏色：陽光下第 4 組（3），不然照它自己的 tint（0–2）。 */
export const tuftSet = (tf, sunlit) => (sunlit ? 3 : tf.tint);

/**
 * 一叢草的每一個像素：(sx, sy)＝腳底的像素位置、size＝大小（0–3）、sway＝頂端往旁邊擺幾個像素。
 * 每個像素呼叫一次 fn(x, y, 階)（階＝0 暗、1 中、2 亮：草葉的下 40%、中段、上 20%）。
 */
export function eachTuftPixel(sx, sy, size, sway, fn) {
  const blades = 3 + size;
  for (let i = 0; i < blades; i++) {
    const bx = Math.round(sx + (i - blades / 2) * 1.6);
    const hgt = 4 + size * 2 + (i % 2) * 2;
    for (let j = 0; j < hgt; j++) {
      const k = j / hgt;
      fn(Math.round(bx + sway * k * k + (i - blades / 2) * k * 0.6), Math.round(sy - j), k < 0.4 ? 0 : k < 0.8 ? 1 : 2);
    }
  }
}
