// 獵人增益怪物的記號（只讀模擬 e.hunter，src/sim/hunted.js）：紅色剪影外框＋腳下暗紅光環＋頭上紅色小三角，讓玩家一眼看出「更硬、不掉錢」的獵人。
// 規則（docs/CONTENT_RULES.md）：標記不是特效，不擋視野、亮度低。呼叫者：hd2d/marks_special.js（外框是衍生格、光環是地面記號；這裡只剩頭上的三角與顏色）。

const RED = "#ff3a2a";

/** 頭上的小紅三角（朝下）：(cx, top)＝三角形上緣中間。 */
export function paintHunterTriangle(ctx, em, cx, top) {
  ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(cx - 3, top - 1, 7, 5);
  em.fillStyle = RED;
  em.fillRect(cx - 2, top, 5, 1); em.fillRect(cx - 1, top + 1, 3, 1); em.fillRect(cx, top + 2, 1, 1);
}

/** 獵人外框的顏色（HD-2D 的外框格用同一個）。 */
export const HUNTER_RED = RED;
