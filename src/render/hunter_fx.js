// 獵人增益怪物的記號（只讀模擬 e.hunter，src/sim/hunted.js）：紅色剪影外框＋腳下暗紅光環＋頭上紅色小三角，讓玩家一眼看出「更硬、不掉錢」的獵人。
// 規則（docs/CONTENT_RULES.md）：標記不是特效，不擋視野、亮度低。呼叫者：draw_world.js drawEnemy（畫完身體、幻膚之後）。

import { PX } from "./ground.js";
import { makeCanvas } from "./pixel.js";

const RED = "#ff3a2a";
const outlineCache = new WeakMap(); // 白色剪影 → 紅色外框（往四方向各偏 1 像素的剪影，挖掉本體）

function outlineOf(white) {
  let c = outlineCache.get(white);
  if (c) return c;
  c = makeCanvas(white.width + 2, white.height + 2);
  const g = c.ctx;
  for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) g.drawImage(white, dx, dy);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = RED; g.fillRect(0, 0, c.canvas.width, c.canvas.height);
  g.globalCompositeOperation = "destination-out";
  g.drawImage(white, 1, 1);
  outlineCache.set(white, c);
  return c;
}

/** 畫獵人記號。ctx：場景層，em：加光層；(x, y)：腳底像素；s：精靈（white＝白色剪影、ax/ay＝錨點）；scaleUp：精靈縮放。 */
export function drawHunterMark(ctx, em, e, x, y, s, scaleUp, time, head = s.top * scaleUp) { // head：頭上的記號從腳下往上幾像素開始（draw_world.js 算好，避開血條與幻膚記號）
  const pulse = 0.5 + 0.5 * Math.sin(time * 4 + e.id);
  // 腳下：暗紅光環（細線，不填滿，不擋預警）
  em.strokeStyle = `rgba(255,60,40,${0.45 + 0.3 * pulse})`;
  em.lineWidth = 1;
  em.beginPath(); em.ellipse(x, y, e.r * PX * 1.6, e.r * PX * 0.7, 0, 0, Math.PI * 2); em.stroke();
  // 身體：紅色外框（加光層，淡淡起伏）
  if (s?.white) {
    const o = outlineOf(s.white).canvas;
    const w = Math.round(o.width * scaleUp), h = Math.round(o.height * scaleUp);
    em.globalAlpha = 0.35 + 0.3 * pulse;
    em.drawImage(o, Math.round(x - (s.ax + 1) * scaleUp), Math.round(y - (s.ay + 1) * scaleUp), w, h);
    em.globalAlpha = 1;
  }
  // 頭上：小紅三角（朝下）
  paintHunterTriangle(ctx, em, Math.round(x), Math.round(y - head - 6 - pulse * 1.5));
}

/** 頭上的小紅三角（朝下）：(cx, top)＝三角形上緣中間。兩套畫面共用（HD-2D：hd2d/marks_enemy.js）。 */
export function paintHunterTriangle(ctx, em, cx, top) {
  ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(cx - 3, top - 1, 7, 5);
  em.fillStyle = RED;
  em.fillRect(cx - 2, top, 5, 1); em.fillRect(cx - 1, top + 1, 3, 1); em.fillRect(cx, top + 2, 1, 1);
}

/** 獵人外框的顏色（HD-2D 的外框格用同一個）。 */
export const HUNTER_RED = RED;
