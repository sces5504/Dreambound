// 風桅群島（Zone_Sky，主題 "sky"）HD-2D 景物立牌的像素圖（issue #43；2026-12-09 照新做法重做，docs/hd2d/R6_WINDMAST.md）（各項見下面的規則與細節）。
// 呼叫者：zone_sky_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「src/render/zone_packs/zone_sky_scene_sprites.js」。

import { PixelBuffer, hash2 } from "../pixel.js";
import { paintCloud } from "./zone_sky_props.js";

export const SKY_OUTLINE = "#121626";
/** 島岩：灰藍的岩石（6 階由暗到亮；規格的 #34415C → #BED3CF）。最亮那一階比可走的石板暗一點，不搶戰場。 */
export const SKY_STONE = ["#1c222e", "#2e3848", "#465364", "#647384", "#8796a2", "#aebbbf"];
/** 地衣與青苔（6 階；偏青的灰綠，跟暮穗林的綠、靛痕庭的紫分開）。 */
export const SKY_MOSS = ["#1a2b2c", "#26403d", "#36584f", "#4c7464", "#6c937c", "#93b39a"];
/** 拱廊石柱的白石（比島岩暖一點，像磨過的石材）。 */
export const SKY_MARBLE = ["#262c38", "#3e4858", "#5e6a74", "#82908e", "#a7b2a6", "#cdd2bf"];
/** 風剪松的針葉：被風與高空的冷光吹得發青的藍綠（6 階；尖端最亮那階接近規格的 #BED3CF）。 */
export const SKY_NEEDLE = ["#121c24", "#1b2c36", "#26404a", "#355a60", "#4f7c7a", "#7aa59d"];
const NEEDLE_TIP = "#b6cfc6";
/** 量測擺件（風穗草、雲苔墊）的外框：比 SKY_OUTLINE 柔一點的深青灰（小的立牌外框佔一大半，太黑看起來像一隻隻黑鳥）。 */
const SOFT_OUTLINE = "#1e282c";
/** 風剪松的樹皮：被風吹白的灰褐（向風那一面幾乎是銀灰）。 */
export const SKY_BARK = ["#221e1e", "#3c3532", "#5c534b", "#857a6c", "#aca291"];
/** 風穗草的顏色：莖是灰黃、穗是米白（規格的 #ECE3BD）。 */
const PLUME = ["#4a4a3c", "#706c54", "#9a9274", "#c9c1a0", "#ece3bd"];

// ---------------------------------------------------------------- 植物

/**
 * 風剪松（這一區的樹；補滿、低一層的地面、架子）：高空的強風把樹削成「旗形」——樹幹往東歪扭、向風（西）那一面只剩一兩根銀白的枯枝，
 * 枝葉一層層往東拖（每層是幾團重疊的針葉簇：上面受光、下緣暗、頂上幾根亮的針尖）。size：0＝矮（土坡上，約 3.5 單位）、1＝中、2＝高（低一層的地面與架子：根在地板下面，樹冠才冒到地板邊）。
 */
export function paintKrummholz(variant, size = 1, fit = null) {
  // fit（選用，第六輪量測擺件）：{ W, H } 像素的框——樹照這個高度畫、往東伸的長度跟著縮放（視覺包的樹要畫在原型量到的大小以內）；沒給＝原本的三種大小
  const k = fit ? fit.H / [60, 76, 100][size] : 1;
  const H = fit ? fit.H : [56, 72, 96][size] + Math.round(hash2(variant, 1, 301) * 8), W = fit ? fit.W : [52, 60, 72][size] + 8;
  const b = new PixelBuffer(W, H + 4), base = H, cx = fit ? Math.round(W * 0.28) : 16 + Math.round(hash2(variant, 2, 301) * 4);
  const lean = fit ? Math.round(([10, 13, 16][size] + hash2(variant, 3, 301) * 5) * Math.min(k, (W * 0.45) / 18)) : [10, 13, 16][size] + Math.round(hash2(variant, 3, 301) * 5); // 樹頂往東偏幾像素
  const kr = fit ? Math.min(k, Math.max(0.4, (W - cx - lean - 6) / ([21, 25, 30][size] * 1.15))) : 1, kt = fit ? Math.min(k, 1.3) : 1; // 往東伸的長度、葉簇的厚度（fit 時照框縮放，不伸出框外）
  const top = Math.round(H * 0.08);
  // 樹幹：從根往上、往東彎（t^1.4），左右扭一點；根部寬、往上變細
  const trunkAt = (y) => { const t = (base - y) / (base - top); return cx + lean * Math.pow(t, 1.4) + Math.sin(t * 5 + variant) * 1.2; };
  for (let y = top + 2; y <= base; y++) {
    const t = (base - y) / (base - top), w = Math.max(1.2, (size === 2 ? 3.6 : 2.8) * (1 - t * 0.7) + (t < 0.08 ? (0.08 - t) * 30 : 0)); // 根部張開
    const x0 = Math.round(trunkAt(y) - w), x1 = Math.round(trunkAt(y) + w);
    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) / Math.max(1, x1 - x0);
      const grain = hash2(x, y >> 2, variant + 303) > 0.78;
      b.set(x, y, u < 0.25 ? SKY_BARK[4] : u < 0.5 ? (grain ? SKY_BARK[2] : SKY_BARK[3]) : u < 0.8 ? SKY_BARK[2] : SKY_BARK[1]);
    }
  }
  // 向風那一面的枯枝（銀白、往西上方伸、斷掉）：一到兩根
  const snags = 1 + (hash2(variant, 4, 301) > 0.5 ? 1 : 0);
  for (let i = 0; i < snags; i++) {
    const y0 = Math.round(top + (base - top) * (0.25 + i * 0.25 + hash2(variant, 5 + i, 301) * 0.1)), x0 = Math.round(trunkAt(y0)), len = Math.round((6 + Math.round(hash2(variant, 7 + i, 301) * 5)) * Math.min(1, kr));
    b.line(x0, y0, x0 - len, y0 - Math.round(len * 0.55), SKY_BARK[4], 1);
    b.set(x0 - len, y0 - Math.round(len * 0.55) - 1, SKY_BARK[3]);
    b.line(x0 - Math.round(len * 0.5), y0 - Math.round(len * 0.28), x0 - Math.round(len * 0.6), y0 - Math.round(len * 0.28) - 3, SKY_BARK[3], 1);
  }
  // 枝葉：幾層往東拖的葉片，每層是幾團重疊的針葉簇（西邊的根部最厚、往東越來越細碎）；由下往上畫，上面那層蓋住下面那層
  const layers = size === 0 ? 3 : size === 1 ? 4 : 5, blobs = [];
  for (let p = 0; p < layers; p++) {
    const t = 0.3 + (p / (layers - 1)) * 0.66 + (hash2(variant, 40 + p, 301) - 0.5) * 0.06, y = base - (base - top) * t, x = trunkAt(y);
    const reach = ((size === 2 ? 30 : size === 1 ? 25 : 21) * (1.08 - t * 0.55)) * (0.85 + hash2(variant, 11 + p, 301) * 0.3) * kr; // 這層往東伸多長
    const thick = (size === 2 ? 5.6 : 4.6) * (1.1 - t * 0.35) * kt;
    const n = 3 + Math.round(reach / 9);
    for (let q = 0; q < n; q++) {
      const u = q / (n - 1), r = thick * (1 - u * 0.55) * (0.85 + hash2(p, q, variant + 313) * 0.3);
      blobs.push({ x: x - 2 + reach * u, y: y + (hash2(p, q, variant + 315) - 0.5) * 2.4 + u * 1.2, rx: r * 1.5, ry: r, layer: p });
    }
  }
  const minX = Math.floor(Math.min(...blobs.map((k) => k.x - k.rx))) - 1, maxX = Math.ceil(Math.max(...blobs.map((k) => k.x + k.rx))) + 1;
  const minY = Math.floor(Math.min(...blobs.map((k) => k.y - k.ry))) - 1, maxY = Math.ceil(Math.max(...blobs.map((k) => k.y + k.ry))) + 1;
  for (let yy = minY; yy <= maxY; yy++) for (let xx = minX; xx <= maxX; xx++) {
    let best = null, bv = 0; // 這個像素屬於哪一團：最上層、離中心最近的那一團
    for (const k of blobs) {
      const dx = (xx + 0.5 - k.x) / k.rx, dy = (yy + 0.5 - k.y) / k.ry, v = 1 - (dx * dx + dy * dy) + (hash2(xx, yy, variant * 5 + k.layer) - 0.5) * 0.35;
      if (v <= 0) continue;
      if (!best || k.layer > best.layer || (k.layer === best.layer && v > bv)) { best = k; bv = v; }
    }
    if (!best) continue;
    const dy = (yy + 0.5 - best.y) / best.ry, dx = (xx + 0.5 - best.x) / best.rx;
    const lit = -dy * 0.95 - dx * 0.3 + (hash2(xx >> 1, yy, variant + 307) - 0.5) * 0.45;
    const streak = hash2((xx + yy * 3) >> 2, yy, variant + 309) > 0.8; // 針葉往東的紋路
    let tone = lit > 0.72 ? 5 : lit > 0.3 ? 4 : lit > -0.15 ? 3 : lit > -0.55 ? 2 : 1;
    if (streak && tone > 1) tone--;
    if (dy > 0.62) tone = Math.min(tone, 1); // 葉簇底下的影子
    b.set(xx, yy, SKY_NEEDLE[tone]);
  }
  // 每團的頂上幾根亮的針尖（往東斜）
  for (const k of blobs) {
    if (hash2(Math.round(k.x), Math.round(k.y), variant + 311) > 0.6) continue;
    const xx = Math.round(k.x - k.rx * 0.2), yy = Math.round(k.y - k.ry * 0.85);
    if (b.get(xx, yy)) { b.set(xx, yy, NEEDLE_TIP); b.set(xx + 1, yy, SKY_NEEDLE[5]); }
  }
  b.outline(SKY_OUTLINE);
  return { buf: b, ax: cx, ay: base };
}

/** 風穗草（補滿的小植物）：一叢從同一個根部散開的細莖、全部往東彎，頂上一束蓬鬆的米白穗（往東拖的羽毛狀），腳下一小撮葉。w＝寬的像素（14–24）。 */
export function paintPlumeGrass(variant, w = 18) {
  const H = 16 + Math.round(hash2(variant, 1, 321) * 6), b = new PixelBuffer(w + 12, H + 4), base = H + 2, n = 7 + Math.round(hash2(variant, 2, 321) * 3), cx = Math.round(w / 2);
  const tips = [];
  for (let i = 0; i < n; i++) {
    const s = (i - (n - 1) / 2) / ((n - 1) / 2), h = H - 3 - Math.round(Math.abs(s) * 5 + hash2(variant, 10 + i, 321) * 4), bend = 3 + Math.round(hash2(variant, 20 + i, 321) * 3);
    let px = cx, py = base - 1;
    for (let k = 0; k < h; k++) { const t = k / h; px = Math.round(cx + s * (1 + t * w * 0.32) + bend * t * t); py = base - 1 - k; b.set(px, py, t < 0.35 ? PLUME[1] : t < 0.7 ? PLUME[2] : PLUME[3]); }
    tips.push([px, py, i]);
  }
  for (const [px, py, i] of tips) { // 穗：一團往東下垂的羽毛（上亮下暗、尾端散開）
    const len = 4 + Math.round(hash2(px, py, variant + 325) * 3);
    for (let k = 0; k < len; k++) {
      const yy = py + Math.round(k * 0.45);
      b.set(px + k, yy, k < len - 1 ? PLUME[4] : PLUME[3]);
      if (k > 0 && k < len - 1) b.set(px + k, yy + 1, i % 2 ? PLUME[3] : PLUME[2]);
    }
  }
  for (let x = cx - 4; x <= cx + 4; x++) for (let y = base - 3; y <= base; y++) if (hash2(x, y, variant + 323) > 0.35 && Math.abs(x - cx) < 5 - (base - y) * 1.2) b.set(x, y, y === base ? SKY_MOSS[2] : SKY_MOSS[3]); // 根部的葉
  b.outline(SKY_OUTLINE);
  return { buf: b, ax: cx, ay: base };
}

/** 雲苔墊（補滿的小植物）：一團低矮、圓鼓的青藍苔墊，上面幾點米白的小花（被風壓得很低）。 */
export function paintCushion(variant, w = 22) {
  const h = Math.round(w * 0.45), b = new PixelBuffer(w + 4, h + 4), cx = 2 + w / 2, cy = 1.5 + h * 0.55;
  b.ellipse(cx, cy, w / 2 - 0.5, h * 0.5, SKY_MOSS[3], (dx, dy) => {
    const n = hash2(Math.floor((dx + 1) * w * 0.4), Math.floor((dy + 1) * h * 0.6), variant + 331);
    const l = -dx * 0.4 - dy * 0.95 + (n - 0.5) * 0.6;
    return dy > 0.6 ? SKY_MOSS[1] : l > 0.7 ? SKY_MOSS[5] : l > 0.2 ? SKY_MOSS[4] : l > -0.3 ? SKY_MOSS[3] : SKY_MOSS[2];
  });
  const flowers = 2 + Math.round(hash2(variant, 1, 331) * 3);
  for (let i = 0; i < flowers; i++) {
    const x = Math.round(cx + (hash2(variant, 2 + i, 331) - 0.5) * w * 0.7), y = Math.round(cy - h * 0.3 + (hash2(variant, 8 + i, 331) - 0.5) * h * 0.4);
    b.set(x, y, PLUME[4]); b.set(x + 1, y, PLUME[3]); b.set(x, y + 1, PLUME[2]);
  }
  b.outline(SKY_OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: h + 2 };
}

// ---------------------------------------------------------------- 第六輪：視覺包的植物（量測擺件）

/**
 * 量測擺件的畫法（量測擺件色盤的 painter；plant_sprites.js 的 paintPlant 呼叫，kind＝它的 shapeOf）：視覺包的植物畫成這一區自己的——
 *   樹＝風剪松（照量到的高度）；細高的開花地被（視覺包最多的那一種，原型 016）與高的草＝風穗草；寬的開花地被＝雲苔墊夾幾根風穗；矮草＝往東倒的風草。
 *   全部往東（風從西邊吹；色盤的 noFlip 讓它們不左右翻）；畫在 w×h 單位以內（南邊的規則照這個大小）。岩、菇回 null（照預設畫法）。
 */
export function paintSkyPlant(kind, w, h, seed) {
  const W = Math.max(4, Math.round(w * 16)), H = Math.max(3, Math.round(h * 16)), v = seed % 97;
  if (kind === "tree" || kind === "tall") return paintKrummholz(v, H < 64 ? 0 : H < 88 ? 1 : 2, { W: Math.max(22, Math.min(W, Math.round(H * 0.95))), H: Math.max(24, H - 4) });
  if (kind === "grass") return paintWindGrass(v, W, Math.max(6, H)); // 高的草（原型 078，到 2.8 單位）也是一叢往東倒的草葉，最高的幾根頂上有穗
  if (kind === "shrub") return W < H * 0.6 ? fitPlume(v, W, H) : fitCushion(v, W, H);
  if (kind === "flower") return fitCushion(v, Math.max(8, W), Math.max(8, H));
  return null;
}

/** 照框畫的風穗草：n 根從同一個根部散開的細莖、往東彎，頂上一束往東下垂的米白穗；W×H＝框的像素（細的原型 W 只有 5 像素：一小束）。 */
function fitPlume(v, W, H) {
  const n = Math.max(3, Math.min(7, 1 + Math.round(W / 4))), b = new PixelBuffer(W + 10, H + 3), base = H + 1, cx = Math.round(W * 0.4) + 1;
  const tips = [];
  for (let i = 0; i < n; i++) {
    const s = n === 1 ? 0 : (i - (n - 1) / 2) / ((n - 1) / 2), hh = Math.max(4, H - 2 - Math.round(Math.abs(s) * H * 0.22 + hash2(v, 10 + i, 371) * H * 0.18));
    const bend = Math.max(1, Math.round(W * 0.25 + hash2(v, 20 + i, 371) * 3));
    let px = cx, py = base - 1;
    for (let k = 0; k < hh; k++) { const t = k / hh; px = Math.round(cx + s * (0.5 + t * W * 0.35) + bend * t * t); py = base - 1 - k; b.set(px, py, t < 0.45 ? SKY_MOSS[3] : t < 0.8 ? PLUME[1] : PLUME[2]); }
    tips.push([px, py, i]);
  }
  for (const [px, py, i] of tips) { // 穗：往東下垂的羽毛（上亮下暗）
    const len = Math.max(2, Math.min(4, Math.round(H / 7) + Math.round(hash2(px, py, v + 373) * 2)));
    for (let k = 0; k < len; k++) { const yy = py + Math.round(k * 0.45); b.set(px + k, yy, k < len - 1 ? PLUME[4] : PLUME[3]); if (k > 0 && k < len - 1) b.set(px + k, yy + 1, i % 2 ? PLUME[3] : PLUME[2]); }
  }
  for (let x = cx - 2; x <= cx + 2; x++) for (let y = base - 2; y <= base; y++) if (hash2(x, y, v + 375) > 0.3 && Math.abs(x - cx) < 3 - (base - y)) b.set(x, y, y === base ? SKY_MOSS[2] : SKY_MOSS[3]); // 根部的葉
  b.outline(SOFT_OUTLINE);
  return { buf: b, ax: cx, ay: base };
}

/** 照框畫的雲苔墊：低矮圓鼓的青藍苔墊（寬 W、高最多框的一半），框比墊高就從墊上抽兩三根風穗；幾點米白的小花。 */
function fitCushion(v, W, H) {
  const ch = Math.max(5, Math.min(Math.round(W * 0.5), H)), b = new PixelBuffer(W + 10, H + 4), cx = 2 + W / 2, base = H + 2, cy = base - ch * 0.48;
  if (H - ch >= 6) { // 從墊上長出來的風穗
    const n = 2 + Math.round(hash2(v, 1, 381) * 2);
    for (let i = 0; i < n; i++) {
      const x0 = Math.round(cx + (hash2(v, 2 + i, 381) - 0.5) * W * 0.5), hh = Math.round((H - 2) * (0.75 + hash2(v, 6 + i, 381) * 0.25)), bend = 2 + Math.round(hash2(v, 9 + i, 381) * 3);
      let px = x0, py = base;
      for (let k = 0; k < hh; k++) { const t = k / hh; px = Math.round(x0 + bend * t * t); py = base - k; b.set(px, py, t < 0.5 ? PLUME[1] : PLUME[3]); }
      for (let k = 0; k < 4; k++) b.set(px + k, py + Math.round(k * 0.45), k < 3 ? PLUME[4] : PLUME[3]);
    }
  }
  b.ellipse(cx, cy, W / 2 - 0.5, ch * 0.5, SKY_MOSS[3], (dx, dy) => {
    const n = hash2(Math.floor((dx + 1) * W * 0.4), Math.floor((dy + 1) * ch * 0.6), v + 383);
    const l = -dx * 0.4 - dy * 0.95 + (n - 0.5) * 0.6;
    return dy > 0.6 ? SKY_MOSS[1] : l > 0.7 ? SKY_MOSS[5] : l > 0.2 ? SKY_MOSS[4] : l > -0.3 ? SKY_MOSS[3] : SKY_MOSS[2];
  });
  const flowers = 1 + Math.round(hash2(v, 12, 381) * Math.max(1, W / 8));
  for (let i = 0; i < flowers; i++) { const x = Math.round(cx + (hash2(v, 13 + i, 381) - 0.5) * W * 0.7), y = Math.round(cy - ch * 0.25 + (hash2(v, 20 + i, 381) - 0.5) * ch * 0.3); b.set(x, y, PLUME[4]); b.set(x + 1, y, PLUME[3]); }
  b.outline(SOFT_OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base };
}

/**
 * 風草（視覺包的草：量到的高度幾乎是 0 的矮草，到 2.8 單位的高草）：一叢 1 像素寬的草葉從根部往東倒（越高倒得越多），尖端偏米白；高的（H ≥ 14 像素）最高的兩三根頂上一小束穗。
 * 不描外框（同預設的草叢：一像素的葉片整片都是外緣）。
 */
function paintWindGrass(v, W, H) {
  const tall = H >= 14, b = new PixelBuffer(W + 8 + (tall ? Math.round(H * 0.3) : 0), H + 2), base = H, n = Math.max(3, Math.min(tall ? 12 : 8, Math.round(W / (tall ? 1.6 : 2))));
  const tips = [];
  for (let i = 0; i < n; i++) {
    const x0 = 1 + Math.round(((i + 0.5) / n) * W * 0.8 + hash2(v, i, 391) * 2), hh = Math.max(2, Math.round(H * (0.5 + hash2(v, 10 + i, 391) * 0.5))), lean = 1 + Math.round(hash2(v, 20 + i, 391) * 3 + (tall ? hh * 0.25 : 0));
    let px = x0, py = base;
    for (let k = 0; k < hh; k++) { const t = k / hh; px = x0 + Math.round(lean * t * t); py = base - k; b.set(px, py, t > 0.8 && i % 2 ? PLUME[3] : t > 0.55 ? SKY_MOSS[4] : t > 0.25 ? SKY_MOSS[3] : SKY_MOSS[2]); }
    tips.push({ px, py, hh });
  }
  if (tall) for (const { px, py } of tips.sort((a, c) => c.hh - a.hh).slice(0, 2 + (v % 2))) { b.set(px + 1, py, PLUME[4]); b.set(px + 2, py + 1, PLUME[3]); b.set(px + 1, py + 1, PLUME[2]); } // 穗
  return { buf: b, ax: 1 + Math.round(W * 0.4), ay: base };
}

// ---------------------------------------------------------------- 石頭

/**
 * 島岩（擺放資料的小岩、補滿的碎岩）：一塊有斷面的多角岩——頂面（亮、夾一片地衣）、受光的西南面、背光的東面、
 * 斜的裂面（一道亮稜＋一道暗縫）、層理的細線。w×h＝格的像素。
 */
export function paintIsleRock(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), W = w, H = h;
  const j = (k, s) => (hash2(variant, k, 341) - 0.5) * s;
  // 輪廓：一個不規則的六～七邊形（底邊平、頂上斜）
  const top = 1 + Math.round(H * (0.05 + hash2(variant, 1, 341) * 0.12));
  const verts = [[1, H], [1 + W * 0.04 + j(2, 2), H * 0.55 + j(3, 3)], [1 + W * 0.22 + j(4, 3), top + H * 0.12], [1 + W * 0.5 + j(5, 4), top], [1 + W * 0.82 + j(6, 3), top + H * 0.1 + j(7, 3)], [W, H * 0.5 + j(8, 3)], [W - 1, H]];
  const ridgeX = 1 + W * (0.45 + hash2(variant, 9, 341) * 0.15); // 受光面與背光面的分界（往下斜）
  const topY = (x) => top + H * 0.28 + Math.abs(x - 1 - W * 0.5) * 0.12; // 頂面的下緣
  b.polygon(verts, SKY_STONE[3], (x, y) => {
    const fine = hash2(x >> 1, y >> 1, variant + 343), layer = ((y + Math.round(x * 0.25)) % 7) === 0; // 層理（斜的細線）
    if (y < topY(x)) return fine > 0.55 && hash2(x >> 2, y >> 2, variant + 345) > 0.5 ? SKY_MOSS[4] : fine > 0.85 ? SKY_STONE[4] : SKY_STONE[5];
    const east = x > ridgeX + (y - topY(x)) * 0.35;
    if (east) return layer ? SKY_STONE[1] : fine > 0.88 ? SKY_STONE[3] : SKY_STONE[2];
    return layer ? SKY_STONE[2] : fine > 0.9 ? SKY_STONE[4] : y > H - 3 ? SKY_STONE[2] : SKY_STONE[3];
  });
  // 頂面與側面交界的亮稜
  for (let x = 2; x < W; x++) { const y = Math.round(topY(x)); if (b.get(x, y) && b.get(x, y - 1)) b.set(x, y, SKY_STONE[5]); }
  // 一道斜的裂縫（暗縫＋左邊一排亮）
  const cx0 = 1 + W * (0.25 + hash2(variant, 10, 341) * 0.3), cy0 = topY(cx0) + 1, len = H * 0.45;
  for (let k = 0; k < len; k++) {
    const x = Math.round(cx0 + k * 0.45 + Math.sin(k * 0.6) * 0.8), y = Math.round(cy0 + k);
    if (!b.get(x, y) || !b.get(x + 1, y)) break;
    b.set(x, y, SKY_STONE[0]); b.set(x - 1, y, SKY_STONE[4]);
  }
  // 底下貼地的一排暗
  for (let x = 1; x <= W; x++) if (b.get(x, H)) b.set(x, H, SKY_STONE[1]);
  b.outline(SKY_OUTLINE);
  return { buf: b, ax: Math.round(1 + W / 2), ay: H + 1 };
}

/**
 * 拱廊的石柱（擺放資料 Column_Arch_Alley_*／教堂矮柱：規格是一節節疊起來的柱子，拱已經塌了）：整根——方的柱礎、有凹槽的圓柱身（左亮右暗、幾道裂縫、偶爾缺一角）、
 * 柱頭一圈線腳，頂上一點地衣；斷掉的（variant 單數）頂端是斜的斷口。w×h＝格的像素。
 */
export function paintArcadeColumn(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), W = w, H = h, cx = 1 + W / 2, shaft = Math.max(3, Math.round(W * 0.34));
  const broken = variant % 2 === 1, baseH = Math.max(3, Math.round(W * 0.28)), capH = broken ? 0 : Math.max(3, Math.round(W * 0.26));
  const cut = (x) => (broken ? 1 + Math.round(H * 0.06) + Math.round(((x - cx + shaft) / (shaft * 2)) * H * 0.08) + Math.round(hash2(x, variant, 351) * 2) : 1);
  const tone = (u) => (u < 0.18 ? 5 : u < 0.4 ? 4 : u < 0.7 ? 3 : u < 0.88 ? 2 : 1);
  // 柱礎（兩階）
  for (let y = H - baseH + 1; y <= H; y++) { const half = y > H - baseH / 2 ? W / 2 : W / 2 - 1; for (let x = Math.round(cx - half); x < Math.round(cx + half); x++) { const u = (x - cx + half) / (half * 2); b.set(x, y, y === H - baseH + 1 ? SKY_MARBLE[5] : SKY_MARBLE[tone(u) - 1]); } }
  // 柱身：凹槽＝每 3 像素一條暗線
  for (let y = capH + 1; y <= H - baseH; y++) for (let x = Math.round(cx - shaft); x < Math.round(cx + shaft); x++) {
    if (y < cut(x)) continue;
    const u = (x - cx + shaft) / (shaft * 2), flute = ((x - Math.round(cx - shaft)) % 3) === 2 && u > 0.1 && u < 0.9;
    b.set(x, y, flute ? SKY_MARBLE[Math.max(1, tone(u) - 2)] : SKY_MARBLE[tone(u)]);
  }
  // 柱頭：一圈比柱身寬的線腳
  if (capH) for (let y = 1; y <= capH; y++) { const half = y < capH * 0.5 ? W / 2 : shaft + 1; for (let x = Math.round(cx - half); x < Math.round(cx + half); x++) { const u = (x - cx + half) / (half * 2); b.set(x, y, y === 1 ? SKY_MARBLE[5] : y === capH ? SKY_MARBLE[1] : SKY_MARBLE[tone(u)]); } }
  // 裂縫：一兩道往下斜的細縫；缺一角
  for (let i = 0; i < 2; i++) {
    let x = Math.round(cx - shaft * 0.4 + hash2(variant, i, 353) * shaft), y = capH + 3 + Math.round(hash2(variant, 5 + i, 353) * H * 0.4);
    for (let k = 0; k < H * 0.18; k++, y++) { x += hash2(k, i, variant + 355) > 0.6 ? 1 : 0; if (b.get(x, y)) b.set(x, y, SKY_MARBLE[0]); }
  }
  if (hash2(variant, 9, 353) > 0.4) { const y0 = capH + Math.round(H * 0.45); for (let y = y0; y < y0 + 4; y++) for (let x = Math.round(cx + shaft) - 2 + (y - y0 > 1 ? 1 : 0); x < Math.round(cx + shaft); x++) b.data[y * b.w + x] = 0; }
  // 頂上一點地衣
  for (let x = 0; x < b.w; x++) { let y = 0; while (y < b.h && !b.get(x, y)) y++; if (y < b.h && hash2(x >> 1, 7, variant + 357) > 0.45) { b.set(x, y, SKY_MOSS[4]); if (hash2(x, 8, variant) > 0.6) b.set(x, y + 1, SKY_MOSS[3]); } }
  b.outline(SKY_OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: H + 1 };
}

/**
 * 風蝕的立石（擺放資料貼地的 galaxyProp：規格是一根埋進地裡的高柱）：細高、上窄下寬、被風削出一道道橫的凹痕（西邊亮、東邊暗），頂上斜的、一點地衣。
 */
export function paintWindStone(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), W = w, H = h, cx = 1 + W / 2;
  const notches = [0, 1, 2].map((k) => ({ y: 1 + H * (0.22 + k * 0.24 + (hash2(variant, k, 361) - 0.5) * 0.12), d: 0.18 + hash2(variant, k + 3, 361) * 0.2, side: hash2(variant, k + 6, 361) > 0.5 ? 1 : -1 }));
  const tilt = 1 + Math.round(hash2(variant, 9, 361) * 2); // 整根往東歪一點
  for (let y = 1; y <= H; y++) {
    const t = (y - 1) / (H - 1), half = (W / 2) * (0.5 + t * 0.5), sx = cx + (1 - t) * tilt;
    let l = half, r = half;
    for (const n of notches) { const k = Math.exp(-(((y - n.y) / 1.8) ** 2)) * n.d * half * 2; if (n.side < 0) l -= k; else r -= k; } // 風蝕的凹口（一邊深一邊淺）
    const topCut = 1 + Math.round(H * 0.06);
    for (let x = Math.round(sx - l); x < Math.round(sx + r); x++) {
      if (y < topCut + Math.round(((x - sx + l) / (l + r)) * H * 0.07)) continue; // 斜的頂
      const u = (x - sx + l) / (l + r), fine = hash2(x >> 1, y >> 1, variant + 363);
      const strata = ((y + Math.round(hash2(x >> 2, 1, variant) * 3)) % 6) === 0; // 斷斷續續的層理
      let c = u < 0.22 ? SKY_STONE[5] : u < 0.5 ? SKY_STONE[4] : u < 0.8 ? SKY_STONE[3] : SKY_STONE[2];
      if (strata && u > 0.12) c = u < 0.5 ? SKY_STONE[3] : SKY_STONE[1];
      else if (fine > 0.9) c = SKY_STONE[2];
      if (y > H - 2) c = SKY_STONE[2];
      b.set(x, y, c);
    }
  }
  for (let x = 0; x < b.w; x++) { let y = 0; while (y < b.h && !b.get(x, y)) y++; if (y < b.h && hash2(x, 3, variant + 365) > 0.3) { b.set(x, y, SKY_MOSS[4]); if (hash2(x, 4, variant) > 0.6) b.set(x, y + 1, SKY_MOSS[3]); } }
  b.outline(SKY_OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: H + 1 };
}

/**
 * 星石（擺放資料的 UniverseSphere／Sphere：規格是一顆顆擋路的球，常常站在地板的邊上或地板中間的小洞裡）：圓的灰藍石球，頂上地衣、表面幾點米白的星芒。
 * w、h＝格的像素；球的直徑取兩者小的那個，腳底在球的下緣。
 */
export function paintOrb(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), d = Math.min(w, h), r = d / 2 - 0.5, cx = 1 + w / 2, cy = 1 + h - d / 2;
  b.ellipse(cx, cy, r, r, SKY_STONE[2], (dx, dy) => {
    const n = hash2(Math.floor((dx + 1) * r * 0.5), Math.floor((dy + 1) * r * 0.5), variant);
    const l = -dx * 0.55 - dy * 0.75 + (n - 0.5) * 0.3;
    if (dy < -0.55 && n > 0.45) return l > 0.5 ? SKY_MOSS[5] : SKY_MOSS[4]; // 頂上的地衣
    return dy > 0.7 ? SKY_STONE[0] : l > 0.7 ? SKY_STONE[5] : l > 0.3 ? SKY_STONE[4] : l > -0.2 ? SKY_STONE[3] : l > -0.6 ? SKY_STONE[2] : SKY_STONE[1];
  });
  const stars = Math.max(1, Math.round(d / 8));
  for (let i = 0; i < stars; i++) { // 星芒：一個亮點＋上下左右各一點
    const a = hash2(i, variant, 91) * Math.PI * 2, k = 0.25 + hash2(variant, i, 93) * 0.45, x = Math.round(cx + Math.cos(a) * r * k), y = Math.round(cy + Math.sin(a) * r * k * 0.8);
    b.set(x, y, "#ece3bd");
    if (d >= 16) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.set(x + dx, y + dy, "#c9c1a0");
  }
  b.outline(SKY_OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: 1 + h };
}

// ---------------------------------------------------------------- 斷桅、旗子、雲、碎石（規格的地標與舊畫面同一區的畫法）

/** 首領房外圍的斷桅：高的木桅杆（頂端折斷成斜口）、上段一根歪掉的橫桁，桁下垂著撕裂的破帆，杆上鐵箍與纏繩，腳下壓著石座。 */
export function paintBossMast(variant) {
  const W = 64, H = 104, b = new PixelBuffer(W, H), cx = 30, base = H - 5, half = 4;
  const WOOD = ["#2e241f", "#4d3b2e", "#6e5640", "#93785a"], CLOTH = ["#8d8a78", "#c9c1a0", "#ece3bd", "#f8f3dc"];
  b.ellipse(cx, base - 1, 11, 4, SKY_STONE[3], (dx, dy) => (dy < -0.2 ? SKY_STONE[4] : dx > 0.4 ? SKY_STONE[2] : SKY_STONE[3])); // 石座
  const top = (x) => 6 + Math.round((x + half) * 1.2) + Math.round(hash2(x, variant, 81) * 3); // 斜的斷口
  for (let x = -half; x <= half; x++) for (let y = top(x); y < base - 2; y++) {
    const k = x / half;
    b.set(cx + x, y, k < -0.5 ? WOOD[3] : k > 0.5 ? WOOD[0] : hash2(x, y >> 2, variant) > 0.82 ? WOOD[1] : WOOD[2]);
  }
  for (const yy of [base - 16, base - 34]) { b.rect(cx - half - 1, yy, half * 2 + 3, 2, "#3a4250"); b.set(cx - half, yy, "#8a96a8"); } // 鐵箍
  for (let i = 0; i < 4; i++) b.line(cx - half, base - 24 + i * 2, cx + half, base - 23 + i * 2, CLOTH[i % 2], 1); // 纏繩
  // 歪掉的橫桁
  const yA = 24, tilt = 4;
  b.line(cx - 24, yA + tilt, cx + 26, yA - tilt, WOOD[1], 2);
  b.line(cx - 24, yA + tilt - 1, cx + 26, yA - tilt - 1, WOOD[3], 1);
  // 桁下的破帆：上緣跟著橫桁，下緣撕成一條條
  for (let x = -20; x <= 22; x++) {
    const y0 = yA + 2 + Math.round((-x / 25) * tilt), len = 14 + Math.round(hash2(x >> 2, variant, 83) * 22) - (x > 12 ? 10 : 0);
    if (Math.abs(x) <= half) continue; // 杆子前面不畫
    for (let j = 0; j < len; j++) {
      if (hash2(x >> 1, (y0 + j) >> 1, variant + 85) > 0.94) continue; // 破洞
      const sway = Math.round(Math.sin((j / 9) + x * 0.2) * 1);
      b.set(cx + x + sway, y0 + j, x < -12 ? CLOTH[0] : j % 9 === 0 ? CLOTH[1] : x > 8 ? CLOTH[3] : CLOTH[2]);
    }
  }
  b.line(cx + 26, yA - tilt, cx + 30, yA + 18, CLOTH[1], 1); // 垂下的斷繩
  b.outline(SKY_OUTLINE);
  return { buf: b, ax: cx, ay: base };
}

/** 起點的短風旗（規格「起點繫短風旗」）：石座上一根木杆，頂上兩條被風吹直的長旗（青藍與米白，尾端分岔），杆上纏繩。 */
export function paintStartFlag(variant) {
  const W = 56, H = 76, b = new PixelBuffer(W, H), px = 10, base = H - 4;
  const WOOD = ["#2e241f", "#4d3b2e", "#6e5640", "#93785a"], BLUE = ["#34415c", "#4f6f8a", "#769db2", "#a9c6d4"], CLOTH = ["#8d8a78", "#c9c1a0", "#ece3bd", "#f8f3dc"];
  b.ellipse(px, base - 1, 8, 3.5, SKY_STONE[3], (dx, dy) => (dy < -0.2 ? SKY_STONE[4] : dx > 0.4 ? SKY_STONE[2] : SKY_STONE[3]));
  for (let y = 4; y < base - 1; y++) { b.set(px - 1, y, WOOD[3]); b.set(px, y, WOOD[2]); b.set(px + 1, y, WOOD[1]); }
  b.ellipse(px, 4, 2, 2, "#c9a24a");
  for (let i = 0; i < 4; i++) b.line(px - 2, base - 22 + i * 2, px + 2, base - 21 + i * 2, CLOTH[1], 1); // 纏繩
  const banner = (y0, len, h, pal, seed) => {
    for (let i = 0; i < len; i++) {
      const wave = Math.round(Math.sin(i * 0.32 + variant + seed) * 1.6), hh = Math.max(1, Math.round(h - i * (h / len) * 0.45));
      const fork = i > len - 7 && hh > 2;
      for (let j = 0; j < hh; j++) {
        if (fork && Math.abs(j - hh / 2) < 1) continue; // 尾端分岔
        b.set(px + 2 + i, y0 + j + wave, j === 0 ? pal[3] : j >= hh - 1 ? pal[0] : (i >> 3) % 2 ? pal[1] : pal[2]);
      }
    }
  };
  banner(6, 40, 7, BLUE, 0);
  banner(15, 32, 5, CLOTH, 2);
  b.outline(SKY_OUTLINE);
  return { buf: b, ax: px, ay: base };
}

/** 島下的雲（沒支撐的邊往下看到的雲海、遠處的雲堤）：腳底在雲的下緣中間。雲不描外框（同舊畫面，柔和）。 */
export function paintUnderCloud(size, variant) {
  const c = paintCloud(size, variant);
  let bottom = c.buf.h - 1;
  for (; bottom > 0; bottom--) { let any = false; for (let x = 0; x < c.buf.w; x++) if (c.buf.data[bottom * c.buf.w + x]) { any = true; break; } if (any) break; }
  return { buf: c.buf, ax: c.ax, ay: bottom };
}

/** 地上的小東西（地面小物）：灰藍碎石（變體 0、1）或一小片被風吹來的帆布屑（變體 2）。 */
export function paintChip(v) {
  const w = 5 + v * 2, h = 3 + (v & 1), b = new PixelBuffer(w + 2, h + 2);
  if (v === 2) {
    for (let x = 0; x < w; x++) { const y = 1 + Math.round(Math.sin(x * 0.9) * 0.8 + 1); b.set(1 + x, y, x < w / 2 ? "#c9c1a0" : "#a49c80"); b.set(1 + x, y + 1, "#8d8a78"); }
  } else {
    b.ellipse(1 + w / 2, 1 + h / 2, w / 2, h / 2, SKY_STONE[3], (dx, dy) => (dx + dy < -0.4 ? SKY_STONE[4] : dx + dy < 0.3 ? SKY_STONE[3] : SKY_STONE[2]));
  }
  b.outline(SKY_OUTLINE);
  return { buf: b, ax: Math.round(1 + w / 2), ay: h + 1 };
}

