// 無晝引路者的區域包畫面：無晝星庭的主題 "erebosnight"（地面色、星軌碑、星晶殘片）＋把首領、兩種浮標、黑渦的繪製器接進來。
// 繪製器 erebosGuideSprite／erebosSlowBuoySprite／erebosBeamBuoySprite／erebosVortexSprite 的畫法在 zone_special_erebos_sprites.js（新風格，樣板 A）。
// 呼叫者：src/render/zone_packs/zone_special.js → draw_world.js 的 PAINTERS、ground.js／draw_world.js 的主題。

import { PixelBuffer } from "../pixel.js";
import { paintErebos, paintErebosSlowBuoy, paintErebosBeamBuoy, paintErebosVortex, EREBOS_STYLED } from "./zone_special_erebos_sprites.js";

export { paintErebos, paintErebosSlowBuoy, paintErebosBeamBuoy, paintErebosVortex };

const OUTLINE = "#020106";
const CLOTH = ["#07060c", "#120f1c", "#1d1a2b", "#2b2740", "#3d3858"]; // 煤黑布料（暗→亮）
const VIOLET = ["#2a1544", "#4b2378", "#7440b8", "#a77cf0", "#d8c4ff"]; // 黯紫內光
const WHITE = ["#8f9cc0", "#c8d4f0", "#f2f6ff"]; // 冷白邊線

// ---------------------------------------------------------------- 場景物件（theme.props）

/** 星軌碑（四角）：斷成兩截的黑曜石碑，碑面一道冷白星軌刻線、斷口透紫光。w×h 格。 */
function paintMonolith(p) {
  const W = Math.round((p.w ?? 3) * 16), H = Math.round((p.h ?? 3) * 16) + 34;
  const b = new PixelBuffer(W, H);
  const x0 = Math.round(W * 0.2), x1 = Math.round(W * 0.8);
  for (let y = 6; y < H - 2; y++) for (let x = x0; x <= x1; x++) {
    const face = (x - x0) / (x1 - x0);
    if (y < 18 && x > x0 + (y - 6) * 1.6 + (x1 - x0) * 0.4) continue; // 斷口斜面
    b.set(x, y, face < 0.3 ? CLOTH[4] : face > 0.75 ? CLOTH[1] : CLOTH[2]);
  }
  b.line(x0 + 3, H - 8, x0 + 6, 16, WHITE[0], 1);
  for (let y = 22; y < H - 10; y += 7) b.set(x0 + 4 + ((y / 7) % 2), y, WHITE[2]);
  b.line(x0 + 2, 12, x1 - 4, 9, VIOLET[2], 1); // 斷口內光
  // 落在一旁的碎塊
  b.ellipse(W * 0.85, H - 5, 5, 3, CLOTH[3]);
  b.outline(OUTLINE);
  return { buf: b, ax: W / 2, ay: H };
}
/** 星晶殘片（兩側）：細長傾斜的晶柱，內部一點紫白光。 */
function paintShard(p) {
  const W = Math.round((p.w ?? 1.6) * 16) + 8, H = Math.round((p.h ?? 5) * 16) + 20;
  const b = new PixelBuffer(W, H);
  for (let y = 4; y < H - 2; y++) {
    const k = (y - 4) / (H - 6), hw = Math.max(1, Math.round((W / 2 - 2) * Math.min(1, k * 3)));
    const ox = Math.round((1 - k) * 4);
    for (let x = W / 2 - hw + ox; x <= W / 2 + hw + ox; x++) b.set(x, y, x < W / 2 + ox ? "#2b2740" : "#1a1628");
    b.set(W / 2 - hw + ox, y, WHITE[0]);
  }
  b.ellipse(W / 2 + 1, H * 0.45, 2, 4, VIOLET[3]);
  b.set(W / 2 + 1, H * 0.45, WHITE[2]);
  b.outline(OUTLINE);
  return { buf: b, ax: W / 2, ay: H };
}

export default {
  painters: { erebosGuideSprite: paintErebos, erebosSlowBuoySprite: paintErebosSlowBuoy, erebosBeamBuoySprite: paintErebosBeamBuoy, erebosVortexSprite: paintErebosVortex },
  styled: EREBOS_STYLED,
  themes: {
    // 本作設計（規格沒有這個房間的美術簡報）：煤黑星砂地、黯紫星脈、冷白刻線；不鋪石板縫。
    erebosnight: {
      floor: ["#06050b", "#0b0912", "#100e1a", "#161323", "#1e1a2f"],
      dirt: ["#14111f", "#1b1729", "#231e35", "#2c2642", "#373052"],
      litter: [WHITE[1], VIOLET[2], CLOTH[4], WHITE[2]], grass: ["#151223", "#1c182c", "#0f0d1a"], flowers: [WHITE[1], VIOLET[3], WHITE[2]],
      tiles: false,
      canopy: ["#07060c", "#0e0b18", "#161226", "#201a36", "#2e2550", "#4b3a78"],
      ambient: "rgb(46,40,70)", ambientBoss: "rgb(38,32,62)",
      props: { erebosMonolith: paintMonolith, erebosShard: paintShard },
    },
  },
};
