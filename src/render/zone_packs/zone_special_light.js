// 曙核守望者的區域包畫面：首領房主題 "lightJail"（地面色、光牢稜柱、碎晶簇）＋把首領與曙塵的繪製器接進來。
// 首領 lightWardenSprite、召喚物 lightMoteSprite 的畫法在 zone_special_light_sprites.js（新風格，樣板 A）。
// 呼叫者：src/render/zone_packs/zone_special.js → sprite_registry.js 的 PAINTERS、ground.js／light_sources.js 的主題。

import { PixelBuffer } from "../pixel.js";
import { paintLightWarden, paintLightMote, LIGHT_STYLED } from "./zone_special_light_sprites.js";

export { paintLightWarden, paintLightMote };

const OUTLINE = "#0a0c16";
const WHITE = ["#fffdf4", "#fff6dc", "#ffeec0"]; // 暖白核心
const GOLD = ["#6e5422", "#a8843c", "#d8b866", "#f2dc98"]; // 淡金邊光（暗→亮）
const CYAN = ["#1c2c3c", "#2c4658", "#46687a", "#7aa2b0"]; // 薄青陰影（暗→亮）
const SLATE = ["#141a26", "#1e2636", "#2a3448", "#3a465c"]; // 地底石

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

// ---------------------------------------------------------------- 場景物件（theme.props；錨點＝底邊中點）

/** 光牢稜柱：從暗石座升起的六角晶柱，正面一條淡金光縫；柱頂切面受光。寬 w 格。 */
export function paintLightJailPrism(p) {
  const W = Math.max(18, Math.round((p.w ?? 1.6) * 16) + 4), H = 64;
  const b = new PixelBuffer(W, H);
  const m = W / 2;
  // 石座
  b.ellipse(m, H - 5, m - 1, 4, SLATE[2], (dx, dy) => (dy < 0 ? SLATE[3] : SLATE[1]));
  // 柱身（左背光、右受光、中光縫）
  const top = 8, bot = H - 7, half = Math.round(m - 4);
  for (let y = top; y < bot; y++) {
    for (let x = -half; x <= half; x++) {
      const col = x < -half / 3 ? CYAN[1] : x > half / 3 ? GOLD[1] : CYAN[2];
      b.set(m + x, y, (y + x * 2) % 13 === 0 ? CYAN[3] : col);
    }
    if (y % 2 === 0) b.set(m, y, y % 6 === 0 ? WHITE[0] : GOLD[3]); // 光縫
  }
  // 柱頂斜切面
  poly(b, [[m - half, top], [m, top - 6], [m + half + 1, top], [m, top + 3]], GOLD[3], (x) => (x < m ? WHITE[2] : GOLD[2]));
  b.set(m, top - 6, "#ffffff");
  b.outline(OUTLINE);
  return { buf: b, ax: m, ay: H - 2 };
}

/** 碎晶簇：四角的斜插晶片，高低不一。寬 w 格。 */
export function paintLightShardCluster(p) {
  const W = Math.round((p.w ?? 3) * 16), H = Math.round((p.h ?? 2.4) * 16) + 26;
  const b = new PixelBuffer(W, H);
  const shards = [[0.22, 0.55, -0.25], [0.45, 0.85, 0.08], [0.68, 0.62, 0.3], [0.86, 0.4, 0.5]];
  for (const [u, k, tilt] of shards) {
    const bx = Math.round(W * u), by = H - 4, len = Math.round((H - 8) * k), w = 4;
    const tx = bx + Math.round(Math.sin(tilt) * len), ty = by - Math.round(Math.cos(tilt) * len);
    poly(b, [[bx - w, by], [tx, ty], [bx + w, by]], CYAN[1], (x) => (x < (bx + tx) / 2 ? CYAN[2] : GOLD[1]));
    b.line(bx, by - 1, tx, ty + 1, GOLD[3], 1);
    b.set(tx, ty, WHITE[0]);
  }
  b.rect(1, H - 4, W - 2, 3, SLATE[1]);
  b.outline(OUTLINE);
  return { buf: b, ax: W / 2, ay: H - 1 };
}

/** 首領房地面（提案中的掛點，同 pivotlight／mawden 的 paintFloor；ground.js 目前不呼叫）：場地圓的淡金封印紋。 */
export function paintLightJailFloor(ctx, room, toPx) {
  const def = room.arena ?? { center: { x: room.w / 2, y: room.h / 2 }, radius: 17 };
  const [cx, cy] = toPx(def.center.x, def.center.y);
  const R = (def.radius ?? 17) * 16;
  ctx.strokeStyle = "rgba(216,184,102,0.32)"; ctx.lineWidth = 2;
  for (const k of [1, 0.62, 0.3]) { ctx.beginPath(); ctx.ellipse(cx, cy, R * k, R * k * 0.82, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.strokeStyle = "rgba(122,162,176,0.22)"; ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.3, cy + Math.sin(a) * R * 0.3 * 0.82); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.82); ctx.stroke();
  }
}

const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

export default {
  painters: { lightWardenSprite: paintLightWarden, lightMoteSprite: paintLightMote },
  styled: LIGHT_STYLED,
  themes: {
    lightJail: {
      // 本作設計：地底暗石板（暗→亮 5 階 RGB）、淡金光屑、薄青陰影；石板縫
      floor: ["#0c0f17", "#121722", "#19202d", "#212a38", "#2a3444"].map(rgb),
      dirt: ["#1a1f2a", "#232a37", "#2d3646", "#384356", "#465267"].map(rgb),
      litter: [GOLD[2], CYAN[3], WHITE[2], SLATE[3]], grass: ["#1b2230", "#232c3c", "#151b26"], flowers: [WHITE[1], "#9fd4e6", GOLD[3]],
      tiles: true,
      tufts: [["#18202c", "#232e3e", "#33425a"], ["#1a2230", "#26324a", "#3a4c66"], ["#161c28", "#202a3a", "#2e3c52"], ["#3a3a30", "#6e5f3a", "#a8915a"]],
      canopy: ["#07090e", "#0d1018", "#141a24", "#1c2432", "#263042", "#334058"],
      ambient: "rgb(70,74,98)", ambientBoss: "rgb(60,62,88)",
      sun: { color: [1, 0.92, 0.7], intensity: 0.8 }, rays: false, falling: null, glow: null,
      motes: { colors: [[255, 236, 180], [255, 248, 220], [160, 210, 230]], density: 0.7, rise: 0.15 },
      props: { lightJailPrism: paintLightJailPrism, lightShardCluster: paintLightShardCluster },
      paintFloor: paintLightJailFloor,
    },
  },
};

