// 區域包：霜燧峰（Zone_SnowMountain，tier 1）的畫面——敵人繪製器（painters，素材清單的 painter 名稱）與地面主題（themes，房間 params.theme）。
// 主題 "snowmountain"（portable/art/zone_briefs.json 霜燧峰）：低對比雪面、露出藍灰石脊、較暖的壓實雪路；邊界是積雪雪松（取代樹冠）；
//   場景物件：積雪雪松樹幹、積雪岩、矮石避風牆、冰晶簇、冰岩冠、暖布包、懸浮冰劍。色盤 #303A55 #536C86 #9AB6C7 #E2ECE9。
// 敵人繪製器在 zone_snowmountain_sprites.js；HD-2D 的場景主題（scenes）在 zone_snowmountain_scene.js。規則見 docs/ZONE_PACK_GUIDE.md；欄位說明見 zone_packs/index.js。

import { PixelBuffer, hash2 } from "../pixel.js";
import { SNOW_PAINTERS, SNOW_STYLED } from "./zone_snowmountain_sprites.js";
import { SNOW_SCENE } from "./zone_snowmountain_scene.js";

const OUTLINE = "#0b0f1a";
const NEEDLE = ["#13202c", "#1b2c38", "#243a46", "#2f4a54", "#3c5a62"]; // 雪松針葉（深藍綠，暗→亮）
const SNOW = ["#9ab6c7", "#c2d4de", "#e2ece9", "#f6fafb"]; // 積雪（暗→亮）
const STONE = ["#232b3f", "#303a55", "#425272", "#536c86", "#7088a0"]; // 藍灰石（暗→亮）
const ICE = ["#3a6a92", "#5f9cc4", "#9fd2ea", "#d6f2fb", "#ffffff"];

/** 多邊形填色（掃描線）。shade(x, y) 可回傳每個像素的顏色。 */
function poly(b, pts, color, shade = null, alpha = 255) {
  const ys = pts.map((p) => p[1]);
  const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5, xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) b.set(x, y, shade ? shade(x, y) : color, alpha);
  }
}

const done = (b, ax, ay) => { b.outline(OUTLINE); return { buf: b, ax, ay }; };

// ---------------------------------------------------------------- 樹冠：積雪雪松（從上方 3/4 看的層層針葉＋頂端積雪）

function pineTop(b, cx, cy, r, variant) {
  const tiers = 4;
  for (let k = 0; k < tiers; k++) {
    const rr = r * (1 - k * 0.22), n = 9, rot = hash2(variant, k) * 6.28;
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = rot + (i / (n * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? rr : rr * (0.68 + hash2(i, variant + k) * 0.1);
      pts.push([cx + Math.cos(a) * rad, cy - k * r * 0.12 + Math.sin(a) * rad * 0.8]);
    }
    poly(b, pts, NEEDLE[1], (x, y) => {
      const dx = (x - cx) / r, dy = (y - cy) / r;
      const light = -dx * 0.5 - dy * 0.9 + (hash2(x >> 1, y >> 1, variant) - 0.5) * 0.5;
      if (k >= 1 && light > 0.55) return SNOW[light > 0.85 ? 3 : 2]; // 上層受光面積雪
      if (light > 0.2) return NEEDLE[Math.min(4, 2 + k)];
      if (light > -0.3) return NEEDLE[Math.min(3, 1 + k)];
      return NEEDLE[0];
    });
  }
  b.ellipse(cx - r * 0.08, cy - tiers * r * 0.12, Math.max(1.5, r * 0.12), Math.max(1.2, r * 0.1), SNOW[3]); // 樹梢雪頂
}

/** 樹冠（前景層）。size 為半徑（像素）；大的（邊界）畫成 2–3 棵雪松的樹叢。 */
export function paintSnowCanopy(size, variant = 0) {
  const s = Math.round(size);
  const b = new PixelBuffer(s * 2 + 8, Math.round(s * 1.8) + 8);
  const cx = s + 4, cy = Math.round(s * 0.9) + 4;
  const trees = [];
  if (s >= 34) {
    const n = 2 + Math.floor(hash2(variant, 7) * 2);
    for (let i = 0; i < n; i++) {
      const a = hash2(variant, i + 1) * 6.28;
      trees.push({ x: cx + Math.cos(a) * s * 0.38, y: cy + Math.sin(a) * s * 0.3, r: s * (0.5 + hash2(i, variant + 2) * 0.12) });
    }
  } else trees.push({ x: cx, y: cy, r: s * 0.9 });
  trees.sort((p, q) => p.y - q.y);
  for (const t of trees) pineTop(b, t.x, t.y, t.r, variant + Math.round(t.x));
  return done(b, cx, cy);
}

// ---------------------------------------------------------------- 場景物件（theme.props：回傳 { buf, ax, ay }，錨點在腳底）

/** 雪松樹幹（樹冠另外畫在前景）：短而直的深色樹幹，根部積雪。 */
function paintPineTrunk(p) {
  const r = p.r ?? 0.8;
  const w = Math.round(r * 16 * 1.4) + 10, h = 40;
  const b = new PixelBuffer(w, h);
  const cx = w / 2, base = h - 5, tw = Math.max(3, r * 16 * 0.32);
  for (let y = 6; y < base; y++) for (let x = Math.floor(cx - tw); x <= Math.ceil(cx + tw); x++) {
    const u = (x - (cx - tw)) / (tw * 2);
    b.set(x, y, u < 0.3 ? "#4a3a30" : u > 0.75 ? "#22180f" : hash2(x, y >> 2, p.variant) > 0.8 ? "#5a4a3c" : "#3a2c22");
  }
  b.ellipse(cx, base + 1, tw * 2.6, 3.2, SNOW[1], (dx, dy) => (dy < -0.2 ? SNOW[3] : dx > 0.5 ? SNOW[0] : SNOW[2])); // 根部雪堆
  return done(b, Math.round(cx), base);
}

/** 積雪岩：藍灰岩塊，頂部一層雪。 */
function paintSnowRock(p) {
  const px = Math.round((p.r ?? 0.7) * 16);
  const b = new PixelBuffer(px * 2 + 6, px * 2 + 4);
  const cx = px + 3, cy = px + 2;
  b.ellipse(cx, cy, px * 1.05, px * 0.8, STONE[2], (dx, dy) => {
    const n = hash2(Math.floor(dx * 4), Math.floor(dy * 4), p.variant);
    const l = -dx * 0.5 - dy * 0.9 + (n - 0.5) * 0.4;
    return l > 0.6 ? STONE[4] : l > 0.15 ? STONE[3] : l > -0.4 ? STONE[2] : STONE[1];
  });
  b.ellipse(cx - px * 0.1, cy - px * 0.38, px * 0.85, px * 0.4, SNOW[2], (dx, dy) => (dy < -0.2 ? SNOW[3] : dx > 0.6 ? SNOW[1] : SNOW[2]));
  return done(b, cx, cy + Math.round(px * 0.6));
}

/** 方形地標的底框：足跡 w×h 格、立面高 H 像素 → 緩衝區與座標換算。頂面畫在足跡往上 H 的位置。 */
function footprint(p, H) {
  const w = Math.round((p.w ?? 1) * 16), d = Math.round((p.h ?? 1) * 16);
  const b = new PixelBuffer(w + 6, d + H + 6);
  return { b, w, d, H, x0: 3, top: 3, ax: Math.round((w + 6) / 2), ay: d + H + 3 };
}

/** 矮石避風牆（起點）：堆疊的扁石，頂面積雪。 */
function paintSnowWall(p) {
  const { b, w, d, H, x0, top, ax, ay } = footprint(p, 14);
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) {
    const row = Math.floor(y / 5), off = (row % 2) * 6;
    const seam = (x + off) % 12 === 0 || y % 5 === 4;
    const n = hash2(x >> 2, row, p.variant);
    b.set(x0 + x, top + d + y, seam ? STONE[0] : n > 0.7 ? STONE[3] : x < w * 0.2 ? STONE[3] : STONE[2]);
  }
  for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) {
    const n = hash2(x >> 1, y >> 1, p.variant + 11);
    b.set(x0 + x, top + y, n > 0.93 ? STONE[3] : n > 0.9 ? STONE[2] : y < 3 ? SNOW[3] : hash2(x, y, p.variant) > 0.88 ? SNOW[1] : SNOW[2]); // 雪面偶爾露出石塊
  }
  for (let x = 0; x < w; x++) { const drip = Math.floor(hash2(x >> 1, 3, p.variant) * 3); for (let k = 0; k < drip; k++) b.set(x0 + x, top + d + k, k ? SNOW[1] : SNOW[2]); } // 雪簷垂下
  return done(b, ax, ay);
}

/** 冰晶簇：數根高低不一的六角冰柱，朝上斜生。 */
function paintFrostSpire(p) {
  const { b, w, d, x0, top, ax, ay } = footprint(p, 46);
  const baseY = top + d + 46 - Math.round(d * 0.35);
  const n = 5 + Math.floor(hash2(p.variant, 1) * 2);
  const cols = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, mid = 1 - Math.abs(u - 0.5) * 1.6;
    cols.push({ x: x0 + w * (0.1 + 0.8 * u) + (hash2(i, p.variant) - 0.5) * 3, h: 14 + mid * 26 + hash2(p.variant, i + 3) * 8, lean: (u - 0.5) * 12 + (hash2(i, p.variant + 5) - 0.5) * 4, wd: 2.8 + mid * 2.2 });
  }
  cols.sort((a, c) => c.h - a.h);
  for (const c of cols) {
    const bx = c.x, tx = c.x + c.lean, ty = baseY - c.h;
    poly(b, [[bx - c.wd, baseY - 2], [tx - c.wd * 0.7, ty + 3], [tx, ty], [tx + c.wd * 0.7, ty + 3], [bx + c.wd, baseY - 2]], ICE[1], (x) => (x < tx - c.wd * 0.2 ? ICE[3] : x > tx + c.wd * 0.3 ? ICE[0] : ICE[2]));
    b.set(Math.round(tx), Math.round(ty) + 1, ICE[4]);
  }
  b.ellipse(x0 + w / 2, baseY - 1, w / 2 + 1, 3, SNOW[1], (dx, dy) => (dy < 0 ? SNOW[2] : SNOW[0]));
  return done(b, ax, ay);
}

/** 冰岩冠（首領房、戰鬥房地標）：低矮岩座，頂上一圈冰刺像王冠。 */
function paintIceCrown(p) {
  const { b, w, d, x0, top, ax, ay } = footprint(p, 22);
  const baseY = top + d + 22;
  b.ellipse(x0 + w / 2, baseY - 7, w / 2, 8, STONE[2], (dx, dy) => (dy < -0.4 ? STONE[4] : dx < -0.5 ? STONE[3] : dy > 0.5 ? STONE[1] : STONE[2]));
  b.ellipse(x0 + w / 2, baseY - 12, w / 2 - 2, 3, SNOW[2], (dx, dy) => (dy < 0 ? SNOW[3] : SNOW[1]));
  const n = 7;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), x = x0 + 4 + u * (w - 8);
    const h = 10 + Math.sin(u * Math.PI) * 14 + hash2(i, p.variant) * 4;
    const by = baseY - 12 + Math.abs(u - 0.5) * 4;
    poly(b, [[x - 2.5, by], [x + (u - 0.5) * 3, by - h], [x + 2.5, by]], ICE[2], (xx) => (xx < x ? ICE[3] : ICE[1]));
    b.set(Math.round(x + (u - 0.5) * 3), Math.round(by - h) + 1, ICE[4]);
  }
  return done(b, ax, ay);
}

/** 暖布包（商人）：鼓脹的紅褐布包，麻繩綁著，表面落雪。 */
function paintWarmBundle(p) {
  const { b, w, d, x0, top, ax, ay } = footprint(p, 14);
  const baseY = top + d + 14;
  const cloth = ["#5a2a20", "#8a3e28", "#b8603a", "#e09a5a"];
  const packs = [[0.3, 0.9], [0.68, 0.8], [0.5, 0.55]];
  for (const [u, s] of packs) {
    const cx = x0 + w * u, r = 9 * s + 3;
    b.ellipse(cx, baseY - r * 0.9, r, r * 0.85, cloth[2], (dx, dy) => (dy < -0.5 ? cloth[3] : dx > 0.5 || dy > 0.5 ? cloth[1] : cloth[2]));
    b.line(cx - r * 0.8, baseY - r * 0.9, cx + r * 0.8, baseY - r * 0.9, "#c8a878", 1); // 麻繩
    b.ellipse(cx - 1, baseY - r * 1.55, r * 0.55, 1.6, SNOW[3]);
  }
  return done(b, ax, ay);
}

/** 懸浮冰劍（首領房四周，規格 SnowMountain_SwordsAnimator 的發光冰劍）：倒插的冰劍與冰座。 */
function paintIceSword(p) {
  const { b, w, d, x0, top, ax, ay } = footprint(p, 44);
  const baseY = top + d + 44 - Math.round(d * 0.4), cx = Math.round(x0 + w / 2);
  b.ellipse(cx, baseY - 2, w / 2 + 3, 4, ICE[1], (dx, dy) => (dy < 0 ? ICE[2] : ICE[0])); // 冰座
  poly(b, [[cx, baseY - 1], [cx - 3, baseY - 8], [cx - 3, baseY - 30], [cx + 3, baseY - 30], [cx + 3, baseY - 8]], ICE[2], (x) => (x < cx ? ICE[3] : x > cx + 1 ? ICE[1] : ICE[2])); // 劍尖插在冰座裡
  b.line(cx, baseY - 29, cx, baseY - 6, ICE[4], 1); // 劍脊
  b.rect(cx - 7, baseY - 31, 15, 3, STONE[3]); b.rect(cx - 7, baseY - 31, 15, 1, STONE[4]); // 護手
  b.rect(cx - 1, baseY - 40, 3, 7, STONE[2]); // 握柄（倒插：柄在上）
  b.ellipse(cx, baseY - 41, 2.4, 2, ICE[3]); // 柄頭冰珠
  return done(b, ax, ay);
}

export default {
  painters: SNOW_PAINTERS,
  styled: SNOW_STYLED, // 新風格（外觀翻新）：這幾個繪製器會拿到動畫姿勢
  scenes: { snowmountain: SNOW_SCENE }, // HD-2D 的場景主題（只給新畫面；舊畫面不讀；zone_snowmountain_scene.js）
  themes: {
    snowmountain: {
      // 牆外／空地外：藍灰岩雪（#303A55、#536C86 一帶）；空地與走道：壓實雪（偏暖的灰藍，低對比顆粒）
      floor: ["#262e45", "#2d3650", "#36425c", "#3f4e68", "#4a5c77"],
      dirt: ["#5a6c82", "#65798f", "#71869b", "#7d93a8", "#8aa1b5"], // 主線略調暗（防過曝）
      litter: ["#e2ece9", "#c8d8e0", "#f4f8f6", "#a8bccb"], // 雪粒閃光
      grass: ["#3d4a68", "#536c86", "#2e3850"], // 露出的石脊碎片
      flowers: ["#e2ece9", "#bfe4f2", "#9fdcf5"], // 小冰晶
      tiles: false,
      paintCanopy: paintSnowCanopy,
      ambient: "rgb(90,102,130)",
      ambientBoss: "rgb(78,86,120)",
      // 環境（主線補）：飄雪（往下落）、冷白光點、淡藍光柱；光池偏冷；發光點＝冰晶；草叢＝覆雪枯草
      motes: { colors: [[226, 236, 233], [200, 220, 240]], density: 0.7 },
      falling: ["#E2ECE9", "#ffffff", "#c8dae4"], fallSpeed: 0.9, fallCount: 26,
      rayColor: [220, 235, 255], sun: { color: [0.8, 0.88, 1], intensity: 0.55 },
      glow: { stem: "#536C86", cap: "#bfe8ff", light: [0.7, 0.9, 1] },
      tufts: [["#4a5870", "#6a7e96", "#9ab6c7"], ["#506078", "#74889e", "#a8c0cc"], ["#44506a", "#5e7088", "#8aa2b4"], ["#7a90a6", "#b0c6d2", "#e2ece9"]],
      props: {
        tree: paintPineTrunk, bigTree: paintPineTrunk, rock: paintSnowRock,
        snowWall: paintSnowWall, frostSpire: paintFrostSpire, iceCrown: paintIceCrown, warmBundle: paintWarmBundle, iceSword: paintIceSword,
      },
    },
  },
};

