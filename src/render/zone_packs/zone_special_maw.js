// 暮顎吞誓者的區域包畫面：首領房主題 "mawden"（地面色、巨顎肋骨、斷牙）＋把首領與棘契伴獸的繪製器接進來。
// 繪製器 spMawDevourer／spMawPactBeast 的畫法在 zone_special_maw_sprites.js（新風格，樣板 A）。
// 呼叫者：src/render/zone_packs/zone_special.js → sprite_registry.js 的 PAINTERS、ground.js／light_sources.js 的主題。

import { PixelBuffer } from "../pixel.js";
import { paintMawDevourer, paintMawPactBeast, MAW_STYLED } from "./zone_special_maw_sprites.js";

export { paintMawDevourer, paintMawPactBeast };

const OUTLINE = "#07060a";
const COAL = ["#0d0b10", "#17141c", "#221d29", "#2e2836"]; // 煤黑
const VIOLET = ["#3a3047", "#544562", "#76668a", "#9a8cae"]; // 灰紫
const BONE = ["#4f6d72", "#7fa3a6", "#b9d6d4"]; // 冷青骨質邊緣
const EMBER = ["#4a0f16", "#8a1e26", "#d0453a", "#ff8a6a"]; // 暗紅辨識光

/** 多邊形填色（掃描線；pts 為 [x,y] 陣列）。shade(x,y) 可回傳每點顏色。 */
function poly(b, pts, color, shade = null) {
  let minY = Infinity, maxY = -Infinity;
  for (const [, y] of pts) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
      if ((y0 <= y + 0.5 && y1 > y + 0.5) || (y1 <= y + 0.5 && y0 > y + 0.5)) xs.push(x0 + ((y + 0.5 - y0) / (y1 - y0)) * (x1 - x0));
    }
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) b.set(x, y, shade ? shade(x, y) : color);
  }
}

// ---------------------------------------------------------------- 場景物件（theme.props）

/** 巨顎肋骨：從地面拱起的灰紫骨弧，骨縫透出暗紅燼光。寬 w 高 h 格。 */
function paintMawRib(p) {
  const W = Math.round((p.w ?? 2) * 16), H = Math.round((p.h ?? 5) * 16) + 26;
  const b = new PixelBuffer(W + 8, H);
  for (let y = 0; y < H; y++) {
    const k = y / H, bend = Math.round(Math.sin(k * Math.PI) * 6);
    const w = Math.max(3, Math.round(W * (0.35 + 0.4 * k)));
    for (let x = 0; x < w; x++) {
      const px = 4 + bend + x;
      b.set(px, y, x === 0 ? BONE[1] : x < 2 ? VIOLET[2] : k > 0.85 ? COAL[1] : x > w - 2 ? COAL[2] : VIOLET[1]);
    }
    if (y % 9 === 4) b.line(4 + bend + 1, y, 4 + bend + w - 2, y, COAL[0], 1); // 骨節
    if (y % 9 === 5) b.set(4 + bend + Math.floor(w / 2), y, EMBER[2]);
  }
  b.outline(OUTLINE);
  return { buf: b, ax: 4, ay: H };
}

/** 斷牙：四角的楔形巨牙殘骸，牙根埋在燼土裡。 */
function paintMawFang(p) {
  const W = Math.round((p.w ?? 3) * 16), H = Math.round((p.h ?? 3) * 16) + 22;
  const b = new PixelBuffer(W, H);
  poly(b, [[2, H - 4], [W * 0.45, 2], [W * 0.62, 10], [W - 3, H - 4]], VIOLET[1], (x, y) => (x < W * 0.42 ? VIOLET[2] : y > H - 10 ? COAL[2] : VIOLET[1]));
  b.line(Math.round(W * 0.45), 3, Math.round(W * 0.3), H - 6, BONE[2], 1);
  b.rect(0, H - 5, W, 4, COAL[1]);
  for (let x = 3; x < W - 3; x += 6) b.set(x, H - 3, EMBER[1]);
  b.outline(OUTLINE);
  return { buf: b, ax: 0, ay: H };
}

/** 首領房地面（提案中的掛點，同 pivotlight 的 paintFloor）：場地圓的暗紅燼縫與灰紫裂紋。 */
export function paintMawFloor(ctx, room, toPx) {
  const def = room.arena ?? { center: { x: room.w / 2, y: room.h / 2 }, radius: 17 };
  const [cx, cy] = toPx(def.center.x, def.center.y);
  const R = (def.radius ?? 17) * 16;
  ctx.strokeStyle = "rgba(138,30,38,0.35)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(cx, cy, R, R * 0.8, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(118,102,138,0.25)"; ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.25, cy + Math.sin(a) * R * 0.2); ctx.lineTo(cx + Math.cos(a + 0.15) * R * 0.95, cy + Math.sin(a + 0.15) * R * 0.76); ctx.stroke();
  }
}

export default {
  painters: { spMawDevourer: paintMawDevourer, spMawPactBeast: paintMawPactBeast },
  styled: MAW_STYLED,
  themes: {
    mawden: {
      // 本作設計：煤黑燼土（暗→亮 5 階）、灰紫骨屑、暗紅燼點；沒有石板縫
      floor: ["#08070a", "#0e0c12", "#141118", "#1b1720", "#231e2a"],
      dirt: ["#1a1420", "#241b2a", "#2e2334", "#3a2c40", "#4a3a52"],
      litter: ["#544562", "#76668a", "#8a1e26", "#4f6d72"], grass: ["#1e1824", "#2a2232", "#16121a"], flowers: ["#d0453a", "#76668a", "#b9d6d4"],
      tiles: false,
      canopy: ["#09080c", "#110e15", "#1a1520", "#241d2c", "#33293d", "#4a3d56"],
      ambient: "rgb(52,44,62)", ambientBoss: "rgb(46,36,54)",
      props: { mawRib: paintMawRib, mawFang: paintMawFang },
      paintFloor: paintMawFloor,
    },
  },
};
