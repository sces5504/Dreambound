// 晝蝕雙相者的區域包畫面：無星之徑的主題 "polarisStarless"（地面色、斷裂星柱、黯金碑）＋把首領與銀輝信標的繪製器接進來。
// 繪製器 polarisSprite（晝相／獸相）、polarisBeaconSprite 的畫法在 zone_special_polaris_sprites.js（新風格，樣板 A）。
// 呼叫者：src/render/zone_packs/zone_special.js → sprite_registry.js 的 PAINTERS、ground.js／light_sources.js 的主題。

import { PixelBuffer, mix } from "../pixel.js";
import { paintPolaris, paintHoly, paintMonster, paintBeacon, POLARIS_STYLED } from "./zone_special_polaris_sprites.js";

export { paintPolaris, paintHoly, paintMonster, paintBeacon };

const OUTLINE = "#070914";
const SILVER = ["#5d6680", "#9aa6c2", "#d3dbee", "#f4f7ff"]; // 銀白甲（暗→亮）
const INK = ["#0b0f24", "#151c3c", "#222d5c", "#34437e"]; // 墨藍披風
const GOLD = ["#5a3d12", "#9a6c22", "#d8a640", "#ffe39a"]; // 黯金

const diamond = (b, x, y, r, c, core) => { for (let i = -r; i <= r; i++) for (let j = -(r - Math.abs(i)); j <= r - Math.abs(i); j++) b.set(x + i, y + j, Math.abs(i) + Math.abs(j) < r ? core ?? c : c); };

// ---------------------------------------------------------------- 場景物件（theme.props）

/** 斷裂的星柱：墨藍石柱、銀白刻痕、頂端一顆半熄的星。 */
function paintStarPillar(p) {
  const W = Math.round((p.w ?? 2) * 16), H = Math.round((p.h ?? 2) * 16) + 44;
  const b = new PixelBuffer(W + 4, H);
  for (let yy = 12; yy < H - 2; yy++) for (let x = 3; x < W + 1; x++) {
    const face = (x - 3) / (W - 2);
    b.set(x, yy, face < 0.3 ? INK[3] : face > 0.75 ? INK[1] : INK[2]);
  }
  for (let yy = 18; yy < H - 8; yy += 7) b.line(5, yy, W - 2, yy + 2, SILVER[1], 1); // 刻痕
  // 斷口（頂端鋸齒）＋半熄的星
  for (let x = 3; x < W + 1; x++) if ((x * 7) % 5 < 2) b.set(x, 12, INK[0]);
  diamond(b, Math.floor(W / 2) + 2, 6, 4, GOLD[2], SILVER[3]);
  b.rect(1, H - 4, W + 2, 3, INK[0]);
  b.outline(OUTLINE);
  return { buf: b, ax: 0, ay: H, lights: [{ x: Math.floor(W / 2) + 2, y: 6, r: 6, c: [255, 230, 170] }] };
}
/** 四角的黯金碑：方尖碑，正面一道蝕日紋。 */
function paintMonolith(p) {
  const W = Math.round((p.w ?? 3) * 16), H = Math.round((p.h ?? 3) * 16) + 30;
  const b = new PixelBuffer(W, H);
  for (let yy = 6; yy < H; yy++) {
    const inset = Math.max(0, 10 - yy);
    for (let x = inset; x < W - inset; x++) b.set(x, yy, x < W * 0.35 ? GOLD[1] : x > W * 0.8 ? GOLD[0] : mix(GOLD[1], INK[2], 0.35));
  }
  const cx = Math.floor(W / 2), cy = Math.floor(H * 0.45);
  b.ellipse(cx, cy, 6, 6, GOLD[3], (dx, dy) => (dx * dx + dy * dy < 0.45 ? INK[0] : GOLD[3]));
  b.outline(OUTLINE);
  return { buf: b, ax: 0, ay: H };
}

/**
 * 提案中的地面掛點（ground.js 目前不會呼叫，同 pivotlight）：場地圓的銀白星圖紋——外環、十二道放射線與七顆北斗星點。
 */
export function paintStarlessFloor(ctx, room, toPx) {
  const def = room.arena ?? { center: { x: room.w / 2, y: room.h / 2 }, radius: 20 };
  const [cx, cy] = toPx(def.center.x, def.center.y);
  ctx.strokeStyle = "rgba(211,219,238,0.22)"; ctx.lineWidth = 1;
  for (const r of [def.radius, def.radius * 0.55]) { ctx.beginPath(); ctx.ellipse(cx, cy, r * 16, r * 16 * 0.8, 0, 0, Math.PI * 2); ctx.stroke(); }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * def.radius * 8, cy + Math.sin(a) * def.radius * 6.4); ctx.lineTo(cx + Math.cos(a) * def.radius * 16, cy + Math.sin(a) * def.radius * 12.8); ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,227,154,0.5)";
  for (const [x, y] of [[-6, -3], [-3, -4], [0, -3], [2.5, -1], [5, 0], [6, 3], [3, 4]]) ctx.fillRect(Math.round(cx + x * 16), Math.round(cy + y * 12.8), 2, 2);
}

export default {
  painters: { polarisSprite: paintPolaris, polarisBeaconSprite: paintBeacon },
  styled: POLARIS_STYLED,
  themes: {
    polarisStarless: {
      // 本作設計色盤：墨藍夜色石面（暗→亮 5 階）、銀白星痕、黯金裂光
      floor: ["#06081a", "#0b0f24", "#11173a", "#18204a", "#212b5a"],
      dirt: ["#151c3c", "#1b2348", "#222d5c", "#2b3870", "#34437e"],
      litter: ["#d3dbee", "#ffe39a", "#9aa6c2", "#5d6680"], grass: ["#151c3c", "#1b2348", "#10152e"], flowers: ["#ffe39a", "#d3dbee", "#9fd0ff"],
      tiles: true,
      canopy: ["#05071a", "#0b0f24", "#151c3c", "#222d5c", "#34437e", "#9aa6c2"],
      ambient: "rgb(48,54,96)", ambientBoss: "rgb(40,44,84)",
      props: { polarisStarPillar: paintStarPillar, polarisMonolith: paintMonolith },
      paintFloor: paintStarlessFloor,
    },
  },
};
