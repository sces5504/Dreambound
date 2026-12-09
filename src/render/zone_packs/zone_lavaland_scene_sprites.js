// 熔脊（Zone_LavaLand，主題 "lavaland"）的 HD-2D 景物立牌像素圖：玄武岩尖柱（規格包的石筍 Stal*）、燒焦的枯樹、焦枯的火棘叢、木桶與木箱、地上的玄武岩小石。
// 岩石用共用的 sprites/scenery_kit.js（換熔脊的色盤 KR_KIT）；色盤與三個地標（冷灰舊窯、鐵鉤燈箱、破爐環殘段）照舊在舊畫面的 zone_lavaland_theme.js（這裡 import）。
// 呼叫者：zone_lavaland_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0001：#29232E #5B4144 #B65E45 #F9B267（「深色玄武岩步道，邊沿露出細橙裂紋」）。
// 畫法同暮穗林的樹（sprites/props.js）：1 單位＝16 像素、深色外框、左上受光；每個 paint* 回傳 { buf, ax, ay }（ax／ay＝腳底），w、h＝格的像素。

import { PixelBuffer, hash2 } from "../pixel.js";
import { OUTLINE, ROCK, EMBER } from "./zone_lavaland_theme.js";

/** scenery_kit.js 用的熔脊石色（玄武岩，暗 → 亮 6 階）：裂紋是壓暗的橙（細橙裂紋）。 */
export const KR_KIT = { pal: ROCK.slice(1), accent: EMBER[2], outline: OUTLINE };
/** 燒焦的木頭（暗 → 亮）。 */
const CHAR = ["#120d0f", "#1e1618", "#2c2224", "#3d3032", "#54423f"];
const WOOD = ["#2a1d18", "#45302a", "#644538", "#86604a"];
const IRON = ["#1e1a1c", "#342e30", "#56504e", "#7e7672"];

/** 一根玄武岩尖柱畫在 b 上：底 (cx, base)、半寬 hw、高 len；左亮右暗的三個面、橫向節理（柱狀玄武岩）、偶爾一道細熔光。 */
function spire(b, cx, base, hw, len, v) {
  const tipX = cx + (hash2(v, 3, 61) - 0.5) * hw * 0.6;
  const vein = hash2(v, 4, 61) > 0.55, veinU = 0.45 + hash2(v, 5, 61) * 0.2;
  for (let y = 0; y < len; y++) {
    const k = y / len, half = hw * Math.pow(k, 0.7) + 0.5, x0 = tipX + (cx - tipX) * k;
    for (let x = Math.floor(x0 - half); x <= Math.ceil(x0 + half); x++) {
      const u = (x - (x0 - half)) / (half * 2 || 1);
      const joint = (y + Math.floor(u * 3) * 3) % 7 === 0; // 節理：每個面錯開一點
      let c = u < 0.3 ? ROCK[5] : u < 0.62 ? ROCK[3] : ROCK[2];
      if (joint) c = u < 0.3 ? ROCK[4] : ROCK[1];
      if (vein && Math.abs(u - veinU) < 0.06 && k > 0.35) c = k > 0.7 ? EMBER[2] : EMBER[1];
      b.set(x, base - len + y, c);
    }
  }
  b.set(Math.round(tipX), base - len, ROCK[6]);
}

/** 玄武岩尖柱（規格包的石筍 Stal1–9）：寬的畫成一叢（中間高、旁邊矮），窄的一根。 */
export function paintSpire(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, cx = 1 + w / 2;
  const n = w >= 28 ? 3 : w >= 18 && h < w * 2.2 ? 2 : 1;
  const parts = n === 1 ? [[0, 1, 1]] : n === 2 ? [[-0.22, 0.95, 0.62], [0.24, 0.66, 0.45]] : [[0, 1, 0.42], [-0.3, 0.62, 0.32], [0.3, 0.72, 0.34]];
  parts.sort((p, q) => q[1] - p[1]);
  parts.forEach(([o, hk, wk], i) => spire(b, cx + o * w, base, Math.max(2, (w / 2) * wk * (n === 1 ? 0.95 : 1.2)), Math.round((h - 1) * hk), variant * 3 + i));
  b.ellipse(cx, base - 1, w * 0.46, 1.6, ROCK[1]); // 底座的影
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 燒焦的枯樹（規格包的 TRUNK、SM_DT*、PT_Fruit_Tree_dead）：短粗的樹幹、張開的幾根光禿枝椏，樹皮裂縫透一點暗紅的餘燼。 */
export function paintDeadTree(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, cx = 1 + w / 2;
  const tw = Math.max(2, Math.round(w * 0.11)), trunkTop = Math.round(base - h * (0.5 + hash2(variant, 1, 62) * 0.12));
  const clampX = (x) => Math.max(2, Math.min(w - 1, x));
  const branch = (x, y, ang, len, width, depth) => {
    const ex = clampX(x + Math.cos(ang) * len), ey = Math.max(2, y - Math.sin(ang) * len);
    b.line(x, y, ex, ey, width > 1.5 ? CHAR[2] : CHAR[3], width);
    if (width > 1.5) b.line(x - 1, y, ex - 1, ey, CHAR[4], 1); // 受光的那一邊
    if (depth > 0) {
      const spread = 0.45 + hash2(depth, variant, 63) * 0.3;
      branch(ex, ey, ang + spread, len * 0.6, Math.max(1, width - 1), depth - 1);
      if (hash2(variant, depth, 64) > 0.35) branch(ex, ey, ang - spread * 0.8, len * 0.5, Math.max(1, width - 1), depth - 1);
    }
  };
  // 枝椏（先畫，樹幹蓋上去）
  const arms = 3 + Math.floor(hash2(variant, 2, 62) * 2);
  for (let i = 0; i < arms; i++) {
    const t = i / (arms - 1), ang = Math.PI * (0.2 + t * 0.6) + (hash2(i, variant, 65) - 0.5) * 0.3;
    const y0 = trunkTop + Math.round(hash2(variant, i, 66) * (base - trunkTop) * 0.25);
    branch(cx, y0, ang, Math.min(w * 0.42, h * 0.4) * (0.75 + hash2(i, variant, 67) * 0.3), Math.max(1, tw - 1), 2);
  }
  // 樹幹：底部張開的根、往上收細
  for (let y = trunkTop; y <= base; y++) {
    const k = (y - trunkTop) / Math.max(1, base - trunkTop), root = y > base - 4 ? (y - (base - 4)) * 1.2 : 0;
    const half = tw * (0.7 + k * 0.4) + root;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const u = (x - (cx - half)) / (half * 2 || 1), crack = hash2(x, y >> 2, variant + 68) > 0.9;
      b.set(x, y, crack ? (k > 0.4 && hash2(x, y, variant) > 0.5 ? EMBER[1] : CHAR[0]) : u < 0.3 ? CHAR[4] : u < 0.7 ? CHAR[2] : CHAR[1]);
    }
  }
  b.ellipse(cx, base, w * 0.3, 1.2, ROCK[2]); // 腳下的灰
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 焦枯的火棘叢（規格包的 Plant）：一叢燒黑的細枝，枝頭零星幾顆暗橙的餘燼果。 */
export function paintEmberShrub(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, cx = 1 + w / 2;
  const twigs = 7 + Math.floor(w / 6);
  const tips = [];
  for (let i = 0; i < twigs; i++) {
    const t = (i + 0.5) / twigs, ang = Math.PI * (0.12 + t * 0.76) + (hash2(i, variant, 71) - 0.5) * 0.2;
    const len = (h - 3) * (0.6 + Math.sin(t * Math.PI) * 0.4) * (0.8 + hash2(variant, i, 72) * 0.2);
    const ex = Math.max(2, Math.min(w - 1, cx + Math.cos(ang) * len * (w / h) * 0.9)), ey = Math.max(2, base - Math.sin(ang) * len);
    b.line(cx + (t - 0.5) * 3, base - 1, ex, ey, t < 0.5 ? CHAR[3] : CHAR[2], 1);
    b.line((cx + ex) / 2, (base + ey) / 2, (cx + ex) / 2 + (ex - cx) * 0.25, (base + ey) / 2 - 3, CHAR[2], 1); // 分出去的小枝
    tips.push([ex, ey]);
  }
  for (const [i, [x, y]] of tips.entries()) if (hash2(i, variant, 73) > 0.5) { b.set(x, y, EMBER[3]); if (hash2(variant, i, 74) > 0.6) b.set(x, y + 1, EMBER[1]); }
  b.ellipse(cx, base - 1, w * 0.3, 1.5, CHAR[1]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base + 1 };
}

/** 木桶（商人房那幾個；規格包的 fe_vil_barrel*）：鐵箍兩圈、頂面看得到一點。 */
export function paintBarrel(w, h) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, top = 1, base = h, cap = Math.max(2, Math.round(h * 0.2));
  for (let y = top + cap; y <= base; y++) for (let x = x0; x < x0 + w; x++) {
    const u = (x - x0) / Math.max(1, w - 1);
    b.set(x, y, (x - x0) % 4 === 3 ? WOOD[0] : u < 0.3 ? WOOD[3] : u < 0.7 ? WOOD[2] : WOOD[1]);
  }
  for (const y of [top + cap + 2, base - 2]) for (let x = x0; x < x0 + w; x++) b.set(x, y, (x - x0) / w < 0.3 ? IRON[3] : IRON[1]);
  b.ellipse(x0 + w / 2, top + cap, w / 2, cap, WOOD[2], (dx, dy) => (dx * dx + dy * dy > 0.55 ? WOOD[1] : dy < 0 ? WOOD[3] : WOOD[2]));
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 木箱（規格包的 crate、拖車的車板）：頂面亮、正面木板與斜撐。 */
export function paintCrate(w, h) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, top = 1, base = h, lid = Math.max(2, Math.round(h * 0.3));
  b.rect(x0, top, w, lid, WOOD[3]);
  for (let x = x0; x < x0 + w; x += 4) for (let y = top; y < top + lid; y++) b.set(x, y, WOOD[2]);
  for (let y = top + lid; y <= base; y++) for (let x = x0; x < x0 + w; x++) b.set(x, y, (y - top - lid) % 4 === 0 ? WOOD[0] : WOOD[2]);
  b.line(x0, top + lid, x0 + w - 1, base, WOOD[1], 1);
  b.rect(x0, top + lid, w, 1, WOOD[1]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: base + 1 };
}

/** 地上的玄武岩小石（地面小物）：v＝0–2 大小，最大的那種有一點熔光。 */
export function paintPebble(v) {
  const w = 4 + v * 2, h = 3 + v, b = new PixelBuffer(w + 2, h + 2);
  b.ellipse(1 + w / 2, 1 + h / 2, w / 2, h / 2, ROCK[3], (dx, dy) => (dx + dy < -0.4 ? ROCK[5] : dx + dy < 0.3 ? ROCK[4] : ROCK[2]));
  if (v === 2) b.set(1 + Math.round(w / 2), 1 + Math.round(h / 2), EMBER[2]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(1 + w / 2), ay: h + 1 };
}

/**
 * 舊畫面的地標畫法（冷灰舊窯、破爐環殘段：zone_lavaland_theme.js）畫到格的最下面一排、外框補不上去：外面多包一圈透明再描一次外框（舊畫面不變）。
 * res＝{ buf, ax, ay }；回傳同樣格式（腳底跟著移一格）。
 */
export function padded({ buf, ax, ay }) {
  const b = new PixelBuffer(buf.w + 2, buf.h + 2);
  for (let y = 0; y < buf.h; y++) b.data.set(buf.data.subarray(y * buf.w, (y + 1) * buf.w), (y + 1) * b.w + 1);
  b.outline(OUTLINE);
  return { buf: b, ax: ax + 1, ay: ay + 1 };
}
