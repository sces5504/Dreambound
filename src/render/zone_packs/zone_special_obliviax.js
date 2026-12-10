// 空殼巡獵者的區域包畫面：主題 "obliviaxNest"（空殼獵巢：地面色、空殼殘骸、斷裂帆骨）＋把首領與幻軀的繪製器接進來。
// 繪製器 obliviaxHunter／obliviaxPhantom 的畫法在 zone_special_obliviax_sprites.js（新風格，樣板 A）。
// 呼叫者：src/render/zone_packs/zone_special.js → sprite_registry.js 的 PAINTERS、ground.js／light_sources.js 的主題。

import { PixelBuffer } from "../pixel.js";
import { paintObliviaxHunter, paintObliviaxPhantom, OBLIVIAX_STYLED } from "./zone_special_obliviax_sprites.js";

export { paintObliviaxHunter, paintObliviaxPhantom };

const OUTLINE = "#07090a";
const SHELL = ["#14181a", "#22282b", "#343c40", "#4c565a", "#69757a"]; // 石墨灰（暗→亮）
const TEAL = ["#0f2623", "#173a35", "#22524b", "#357068", "#5a958a"]; // 暗青綠甲片
const BONE = ["#8f8a7c", "#b9b4a2", "#e2dccb"]; // 骨白邊
const AMBER = ["#6b3a12", "#b5651e", "#e59a3c", "#ffd58a"]; // 琥珀縫光（暗→亮）

/** 實心多邊形（掃描線）；shade(x, y) 可回傳每個像素的顏色。 */
function poly(b, pts, color, shade = null) {
  const ys = pts.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
    }
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x <= Math.round(xs[k + 1]); x++) b.set(x, y, shade ? shade(x, y) : color);
  }
}

/**
 * 殘骸上翹起的背甲（折疊風帆，場景物件用）：從背根 (rx,ry) 往 (tx,ty) 張開的長楔形，前緣骨白、中央一道琥珀縫、橫向肋紋。
 * spread：0 收攏、1 正常、2 大張；glow：縫光亮度 0..3；needles：沿外緣長出細針。
 */
function sail(b, rx, ry, tx, ty, w, glow, needles = 0) {
  const nx = -(ty - ry), ny = tx - rx, nl = Math.hypot(nx, ny) || 1;
  const ox = (nx / nl) * w, oy = (ny / nl) * w;
  poly(b, [[rx, ry], [tx, ty], [tx + ox * 0.35, ty + oy * 0.35], [rx + ox, ry + oy]], TEAL[2], (x, y) => {
    const k = ((x - rx) * (tx - rx) + (y - ry) * (ty - ry)) / ((tx - rx) ** 2 + (ty - ry) ** 2 || 1);
    const side = ((x - rx) * ox + (y - ry) * oy) / (w * w || 1);
    if (Math.abs(Math.round(k * 7) - k * 7) < 0.09) return TEAL[0]; // 肋紋
    return side < 0.25 ? TEAL[3] : side > 0.75 ? TEAL[1] : TEAL[2];
  });
  b.line(rx, ry, tx, ty, BONE[1], 1); // 前緣骨白邊
  const sx = rx + ox * 0.5, sy = ry + oy * 0.5, ex = tx + ox * 0.18, ey = ty + oy * 0.18;
  if (glow > 0) b.line(Math.round(sx), Math.round(sy), Math.round(sx + (ex - sx) * 0.85), Math.round(sy + (ey - sy) * 0.85), AMBER[Math.min(3, glow)], 1);
  for (let i = 1; i <= needles; i++) {
    const k = i / (needles + 1), px = rx + (tx - rx) * k, py = ry + (ty - ry) * k;
    const len = 4 + (i % 2) * 3;
    b.line(Math.round(px), Math.round(py), Math.round(px - (ox / w) * len), Math.round(py - (oy / w) * len), i % 2 ? BONE[2] : AMBER[2], 1);
  }
}

// ---------------------------------------------------------------- 場景物件（theme.props）

/** 空殼殘骸（四角）：倒伏的中空甲殼，裂口內一道琥珀縫光。寬 w 高 h 格。 */
function paintObliviaxHusk(p) {
  const W = Math.round((p.w ?? 4) * 16), H = Math.round((p.h ?? 3) * 16) + 20;
  const b = new PixelBuffer(W, H);
  poly(b, [[2, H - 3], [W * 0.08, H * 0.55], [W * 0.2, 10], [W * 0.4, 14], [W * 0.55, 4], [W * 0.72, 16], [W * 0.85, 12], [W * 0.95, H * 0.5], [W - 3, H - 3]], SHELL[2], (x, y) => (y < 16 ? SHELL[4] : x < W * 0.3 ? SHELL[1] : x > W * 0.75 ? SHELL[3] : SHELL[2]));
  sail(b, Math.round(W * 0.7), Math.round(H * 0.4), Math.round(W * 0.98), 2, 5, 1); // 殘骸上翹起的一片背甲
  b.ellipse(W * 0.5, H * 0.62, W * 0.18, H * 0.16, SHELL[0]); // 中空開口
  b.line(Math.round(W * 0.38), Math.round(H * 0.62), Math.round(W * 0.62), Math.round(H * 0.6), AMBER[1], 1);
  for (let x = 6; x < W - 6; x += 7) b.line(x, Math.round(H * 0.35), x + 3, Math.round(H * 0.5), TEAL[1], 1); // 甲片接縫
  b.line(Math.round(W * 0.2), 10, Math.round(W * 0.55), 4, BONE[0], 1);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(W / 2), ay: H };
}

/** 斷裂帆骨（外圈）：一根直立的暗青背甲骨，頂端斷口骨白。 */
function paintObliviaxSpine(p) {
  const W = Math.round((p.w ?? 1.6) * 16) + 6, H = Math.round((p.h ?? 6) * 16) + 24;
  const b = new PixelBuffer(W, H);
  for (let y = 4; y < H - 2; y++) {
    const k = y / H, w = Math.max(3, Math.round((W - 6) * (0.45 + 0.5 * k)));
    const x0 = Math.round(W / 2 - w / 2 + Math.sin(k * 5) * 1.5);
    for (let x = 0; x < w; x++) b.set(x0 + x, y, x === 0 ? BONE[0] : x === w - 1 ? TEAL[0] : y % 11 === 0 ? TEAL[0] : TEAL[2]);
    if (y % 11 === 5) b.set(x0 + Math.floor(w / 2), y, AMBER[1]);
  }
  b.line(Math.round(W / 2) - 2, 4, Math.round(W / 2) + 3, 1, BONE[2], 1); // 斷口
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(W / 2), ay: H };
}

/** 首領房地面（提案中的掛點，同 pivotlight／mawden 的 paintFloor）：場地圓與 5 道擴散環的淡青刻痕、琥珀碎縫。 */
export function paintObliviaxFloor(ctx, room, toPx) {
  const def = room.arena ?? { center: { x: room.w / 2, y: room.h / 2 }, radius: 22 };
  const [cx, cy] = toPx(def.center.x, def.center.y);
  ctx.strokeStyle = "rgba(53,112,104,0.28)"; ctx.lineWidth = 1;
  for (const r of [7, 10, 13, 16, 19, 22]) { ctx.beginPath(); ctx.ellipse(cx, cy, r * 16, r * 16 * 0.8, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.strokeStyle = "rgba(229,154,60,0.18)";
  for (let i = 0; i < 16; i++) { // 16 個幻軀起點方向
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 19.4 * 16, cy + Math.sin(a) * 19.4 * 12.8); ctx.lineTo(cx + Math.cos(a) * 20.6 * 16, cy + Math.sin(a) * 20.6 * 12.8); ctx.stroke();
  }
}

export default {
  painters: { obliviaxHunter: paintObliviaxHunter, obliviaxPhantom: paintObliviaxPhantom },
  styled: OBLIVIAX_STYLED,
  themes: {
    obliviaxNest: {
      // 本作設計：石墨灰碎殼地（暗→亮 5 階）、暗青綠甲片屑、骨白與琥珀碎點；沒有石板縫
      floor: ["#08090a", "#0d1011", "#131719", "#1a1f21", "#22292b"],
      dirt: ["#162220", "#1c2b28", "#233531", "#2c423d", "#38524c"],
      litter: ["#b9b4a2", "#b5651e", "#357068", "#5a6468"], grass: ["#141c1a", "#1a2523", "#101614"], flowers: ["#e59a3c", "#5a958a", "#b9b4a2"],
      tiles: false,
      canopy: ["#070909", "#0d1112", "#141a1b", "#1c2526", "#26332f", "#357068"],
      ambient: "rgb(44,52,54)", ambientBoss: "rgb(38,44,48)",
      props: { obliviaxHusk: paintObliviaxHusk, obliviaxSpine: paintObliviaxSpine },
      paintFloor: paintObliviaxFloor,
    },
  },
};
