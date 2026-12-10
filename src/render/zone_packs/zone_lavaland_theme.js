// 熔脊（Zone_LavaLand）的地面主題「lavaland」：深色玄武岩步道（石板縫）、灰燼與零星餘燼、邊界的玄武岩崖（取代樹冠）、
// 場景物件（熔溝、玄武岩柱、熔岩噴口、冷灰舊窯、鐵鉤燈箱、破爐環殘段）。色盤照規格 portable/art/zone_briefs.json：
//   #29232E #5B4144 #B65E45 #F9B267（「深色玄武岩步道，邊沿露出細橙裂紋」「熔溝以雙層硬邊界標出，暖色蒸氣只在邊緣，壓低亮度」）。
// 呼叫者：zone_lavaland.js（themes 表）→ render/zone_packs/index.js → ground.js／light_sources.js／canopy_look.js；HD-2D 的場景（zone_lavaland_scene*.js）拿這裡的色盤與三個地標（冷灰舊窯、鐵鉤燈箱、破爐環殘段）。
// props[kind](p)：p＝{ kind, x, y, r | w,h（格）, variant }，回傳 { buf, ax, ay }（ax/ay＝腳底錨點；矩形地標的錨點在佔地底邊中央）。

import { PixelBuffer, mix, hash2, fbm } from "../pixel.js";

const PX = 16;
export const OUTLINE = "#0c090b";
export const ROCK = ["#16111a", "#1f1820", "#2b2229", "#3a2e34", "#4d3d41", "#5B4144", "#76575a"];
export const EMBER = ["#5a1c14", "#8a2a16", "#B65E45", "#e07a3a", "#F9B267", "#ffe0a8"];

/** 多邊形填色（逐像素判斷在不在多邊形內）。shade(x, y) 回傳顏色。 */
function polyFill(b, verts, shade) {
  const xs = verts.map((v) => v[0]), ys = verts.map((v) => v[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
      let inside = false;
      for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
        const [xi, yi] = verts[i], [xj, yj] = verts[j];
        if ((yi > y + 0.5) !== (yj > y + 0.5) && x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) b.set(x, y, shade(x, y));
    }
  }
}

/** 稜角岩塊的頂點（n 個，半徑依 variant 抖動）。 */
const jagged = (cx, cy, rx, ry, n, variant, wobble = 0.28) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + hash2(i, variant) * 0.5;
    const k = 1 - wobble + hash2(variant, i + 7) * wobble * 2;
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });

/** 岩面明暗：左上受光、右下暗；細碎雜訊。 */
const rockShade = (cx, cy, rx, ry, variant, lift = 0) => (x, y) => {
  const dx = (x - cx) / rx, dy = (y - cy) / ry;
  const n = hash2(x >> 1, y >> 1, variant);
  const l = -dx * 0.55 - dy * 0.95 + (n - 0.5) * 0.35 + lift;
  return l > 0.8 ? ROCK[6] : l > 0.4 ? ROCK[5] : l > 0.05 ? ROCK[4] : l > -0.35 ? ROCK[3] : l > -0.75 ? ROCK[2] : ROCK[1];
};

// ---------------------------------------------------------------- 邊界：玄武岩崖（取代樹冠）

/** 邊界崖頂：幾塊稜角玄武岩堆疊，偶有細細的熔光裂縫與灰燼。size＝樹冠半徑（像素）。 */
function paintCrag(size, variant = 0) {
  const s = Math.round(size);
  const b = new PixelBuffer(s * 2 + 6, Math.round(s * 1.7) + 6);
  const cx = s + 3, cy = Math.round(s * 0.85) + 3;
  const blobs = [];
  const count = 4 + Math.floor(hash2(variant, 1) * 3);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + hash2(i, variant) * 0.9;
    const d = s * (0.3 + hash2(variant, i) * 0.3);
    blobs.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.7, r: s * (0.42 + hash2(i, variant + 9) * 0.2), v: variant * 7 + i });
  }
  blobs.push({ x: cx, y: cy - s * 0.12, r: s * 0.58, v: variant * 7 + 99 });
  blobs.sort((p, q) => p.y - q.y);
  for (const bl of blobs) polyFill(b, jagged(bl.x, bl.y, bl.r, bl.r * 0.82, 7, bl.v), rockShade(bl.x, bl.y, bl.r, bl.r * 0.82, bl.v));
  // 熔光裂縫（少量、低亮度）
  const cracks = 1 + Math.floor(hash2(variant, 3) * 2);
  for (let i = 0; i < cracks; i++) {
    let x = cx + (hash2(i, variant + 5) - 0.5) * s, y = cy + (hash2(variant + 5, i) - 0.3) * s * 0.6;
    for (let k = 0; k < 6; k++) {
      const nx = x + (hash2(k, i + variant) - 0.5) * 6, ny = y + 2 + hash2(i, k + variant) * 2;
      b.line(x, y, nx, ny, k < 2 ? EMBER[2] : EMBER[1], 1);
      x = nx; y = ny;
    }
  }
  // 崖頂灰燼點
  for (let i = 0; i < s; i++) {
    const a = hash2(i, variant + 11) * Math.PI * 2, d = hash2(variant + 11, i) * s * 0.7;
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.6;
    if (b.get(x, y)) b.set(x, y, "#6e6266");
  }
  b.outline(OUTLINE);
  return { buf: b, ax: cx, ay: cy };
}

// ---------------------------------------------------------------- 場景物件

/** 玄武岩塊（圓形障礙 rock）。 */
function paintBasaltRock(p) {
  const r = Math.round((p.r ?? 0.7) * PX);
  const b = new PixelBuffer(r * 2 + 6, r * 2 + 6);
  const cx = r + 3, cy = r + 3;
  const verts = jagged(cx, cy, r * 1.05, r * 0.85, 6, p.variant ?? 0, 0.2);
  polyFill(b, verts, rockShade(cx, cy - r * 0.2, r, r * 0.8, p.variant ?? 0, 0.1));
  // 頂面一道細熔光
  if (hash2(p.variant ?? 0, 2) > 0.45) b.line(cx - r * 0.4, cy - r * 0.1, cx + r * 0.2, cy + r * 0.25, EMBER[2], 1);
  b.outline(OUTLINE);
  return { buf: b, ax: cx, ay: cy + Math.round(r * 0.55) };
}

/** 熔岩噴口（brazier 位置；lighting.js 會在 brazier 上加暖光）：低矮的玄武岩錐，口中熔岩翻湧、沿錐面流下。 */
function paintMagmaVent(p) {
  const r = Math.max(10, Math.round((p.r ?? 0.5) * PX * 2.1));
  const b = new PixelBuffer(r * 2 + 6, r + 16);
  const cx = r + 3, base = r + 12;
  polyFill(b, [[cx - r, base], [cx - r * 0.35, base - r * 0.75], [cx + r * 0.35, base - r * 0.75], [cx + r, base]], (x, y) => {
    const dx = (x - cx) / r;
    return dx < -0.45 ? ROCK[2] : dx > 0.4 ? ROCK[4] : ROCK[3];
  });
  const ty = base - Math.round(r * 0.75);
  b.ellipse(cx, ty, r * 0.38, 2.2, EMBER[1], (dx) => (Math.abs(dx) < 0.45 ? EMBER[5] : Math.abs(dx) < 0.75 ? EMBER[4] : EMBER[3]));
  b.line(cx - 2, ty + 2, cx - r * 0.55, base - 2, EMBER[2], 1); // 流下的熔岩
  b.line(cx + 2, ty + 2, cx + r * 0.3, base - 4, EMBER[1], 1);
  b.outline(OUTLINE);
  return { buf: b, ax: cx, ay: base + 1 };
}

/** 黑曜石尖岩（萬一房間撒了 tree）。 */
function paintObsidianSpire(p) {
  const r = Math.round((p.r ?? 0.8) * PX);
  const h = r * 3;
  const b = new PixelBuffer(r * 2 + 6, h + 6);
  const cx = r + 3, base = h + 3;
  polyFill(b, [[cx - r, base], [cx - r * 0.3, 3 + r * 0.4], [cx + 1, 3], [cx + r * 0.5, 3 + r], [cx + r, base]], (x) => (x < cx - 2 ? ROCK[1] : x < cx + 2 ? ROCK[3] : ROCK[4]));
  b.line(cx, 6, cx + 1, base - 4, EMBER[1], 1);
  b.outline(OUTLINE);
  return { buf: b, ax: cx, ay: base };
}

/** 熔溝（矩形 lavaTrench，不可走）：雙層硬邊（外圈深玄武岩、內圈赭岩），溝裡熔岩流動的紋理＋浮著的暗色岩殼。 */
function paintLavaTrench(p) {
  const W = Math.round(p.w * PX), H = Math.round(p.h * PX);
  const b = new PixelBuffer(W, H);
  const seed = p.variant ?? 0, horizontal = W >= H;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
      if (edge < 2) { b.set(x, y, edge === 0 ? ROCK[1] : ROCK[2]); continue; } // 外圈
      if (edge < 3) { b.set(x, y, ROCK[5]); continue; } // 內圈
      if (edge < 4) { b.set(x, y, EMBER[0]); continue; } // 邊緣冷卻的暗紅
      const u = horizontal ? x : y, v = horizontal ? y : x;
      const n = fbm(u / 9, v / 5 + Math.sin(u / 7) * 0.4, seed, 3);
      const col = n < 0.36 ? ROCK[2] : n < 0.44 ? EMBER[0] : n < 0.55 ? EMBER[1] : n < 0.66 ? EMBER[2] : n < 0.76 ? EMBER[3] : n < 0.86 ? EMBER[4] : EMBER[5];
      b.set(x, y, col);
    }
  }
  return { buf: b, ax: Math.round(W / 2), ay: H };
}

/** 玄武岩柱（矩形 basaltColumn）：六角柱，頂面受光、正面三道稜，一條細熔脈。 */
function paintBasaltColumn(p) {
  const w = Math.round(p.w * PX), d = Math.round(p.h * PX);
  const tall = 30 + Math.floor(hash2(p.variant ?? 0, 2) * 10);
  const W = w + 4, H = d + tall;
  const b = new PixelBuffer(W, H);
  const cx = W / 2;
  // 立面
  for (let y = 6; y < H; y++) {
    for (let x = 2; x < W - 2; x++) {
      const k = (x - 2) / (W - 5);
      let col = k < 0.22 ? ROCK[1] : k < 0.5 ? ROCK[2] : k < 0.78 ? ROCK[3] : ROCK[4];
      if (Math.abs(k - 0.5) < 0.03 || Math.abs(k - 0.22) < 0.03) col = ROCK[1]; // 稜線
      if ((y + Math.floor(k * 3) * 5) % 11 === 0) col = mix(col, ROCK[0], 0.5); // 橫向節理
      b.set(x, y, col);
    }
  }
  // 頂面（六角）
  polyFill(b, [[2, 7], [cx - w * 0.25, 2], [cx + w * 0.25, 2], [W - 2, 7], [cx + w * 0.25, 11], [cx - w * 0.25, 11]], (x, y) => (y < 5 ? ROCK[6] : ROCK[5]));
  // 細熔脈
  let x = Math.round(cx + 2);
  for (let y = 12; y < H - 3; y++) { if (y % 5 === 0) x += y % 10 === 0 ? 1 : -1; b.set(x, y, y % 7 < 2 ? EMBER[3] : EMBER[1]); }
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(W / 2), ay: H };
}

/** 冷灰舊窯（起點房 coldKiln）：熄了火的磚窯圓頂、黑洞洞的拱口、短煙囪、一堆冷灰。 */
export function paintColdKiln(p) {
  const w = Math.round(p.w * PX), d = Math.round(p.h * PX), tall = 30;
  const W = w + 4, H = d + tall;
  const b = new PixelBuffer(W, H);
  const cx = W / 2, base = H - 2;
  const brick = (x, y) => {
    const row = Math.floor(y / 3), col = Math.floor((x + (row % 2) * 3) / 6);
    const joint = y % 3 === 0 || (x + (row % 2) * 3) % 6 === 0;
    const n = hash2(col, row, 3);
    return joint ? "#3a3537" : n > 0.66 ? "#7a7472" : n > 0.33 ? "#66605f" : "#58524f";
  };
  b.ellipse(cx, base - d * 0.45, w * 0.5, d * 0.5 + tall * 0.75, "#58524f", (dx, dy) => (dy > 0.55 ? "#3a3537" : "#58524f"));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (b.get(x, y)) b.set(x, y, brick(x, y));
  // 拱口
  b.ellipse(cx, base - 6, w * 0.16, 9, "#141012");
  b.rect(Math.round(cx - w * 0.16), base - 6, Math.round(w * 0.32), 6, "#141012");
  b.ellipse(cx, base - 2, w * 0.12, 2, "#2a2224"); // 冷灰
  // 短煙囪
  b.rect(Math.round(cx + w * 0.18), 1, 7, 12, "#4a4547");
  b.rect(Math.round(cx + w * 0.18), 1, 7, 2, "#2a2627");
  // 灰燼堆
  b.ellipse(cx - w * 0.36, base - 2, 7, 3, "#6e6870", (dx, dy) => (dy < -0.2 ? "#8a8488" : "#6e6870"));
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(W / 2), ay: H };
}

/** 鐵鉤燈箱（商人房 hookLantern）：鐵柱頂端彎鉤，下面吊著發暖光的燈箱。 */
export function paintHookLantern() {
  const W = 22, H = 52;
  const b = new PixelBuffer(W, H);
  b.rect(5, 6, 3, H - 8, "#2a2426"); b.rect(5, 6, 1, H - 8, "#4a4044"); // 鐵柱
  b.ellipse(6.5, H - 2, 5, 2, "#2a2426");
  b.line(6, 6, 15, 4, "#3a3236", 2); b.line(15, 4, 16, 9, "#3a3236", 1); // 彎鉤
  b.rect(12, 10, 9, 11, "#3a2e26"); // 燈箱框
  b.rect(13, 11, 7, 9, EMBER[4]); b.rect(15, 12, 3, 7, EMBER[5]);
  b.rect(12, 15, 9, 1, "#3a2e26"); b.rect(16, 10, 1, 11, "#3a2e26");
  b.outline(OUTLINE);
  return { buf: b, ax: 7, ay: H };
}

/** 破爐環殘段（首領房 furnaceSegment）：低矮的耐火磚牆，頂邊殘破，鐵箍與熔渣縫透出暗橘光。 */
export function paintFurnaceSegment(p) {
  const w = Math.round(p.w * PX), d = Math.round(p.h * PX), tall = 18;
  const W = w + 2, H = d + tall;
  const b = new PixelBuffer(W, H);
  const v = p.variant ?? 0;
  for (let x = 1; x < W - 1; x++) {
    const top = 2 + Math.floor(hash2(Math.floor(x / 4), v) * 7); // 殘破的頂邊
    for (let y = top; y < H; y++) {
      const front = y > d * 0.35 + tall * 0.5;
      const row = Math.floor(y / 4), joint = y % 4 === 0 || (x + (row % 2) * 4) % 8 === 0;
      let col = front ? (joint ? "#2a1e1e" : hash2(x >> 3, row, v) > 0.5 ? "#4e3834" : "#5e443c") : (joint ? "#3a2c2a" : "#6e544a");
      if (y === top) col = "#86685a";
      b.set(x, y, col);
    }
  }
  // 鐵箍與熔渣縫
  const bandY = Math.round(H - d * 0.6);
  for (let x = 1; x < W - 1; x++) if (b.get(x, bandY)) b.set(x, bandY, "#262022");
  for (let i = 0; i < Math.max(1, Math.floor(w / 18)); i++) {
    const sx = 6 + Math.floor(hash2(i, v + 3) * (W - 12));
    b.line(sx, bandY + 2, sx + 2, H - 3, EMBER[1], 1); b.set(sx + 1, bandY + 4, EMBER[3]);
  }
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(W / 2), ay: H };
}

export const LAVALAND_THEME = {
  floor: ["#141017", "#1c161f", "#241d27", "#2d242f", "#372b37"],
  dirt: ["#2a2329", "#352b31", "#41343a", "#4b3a3f", "#5B4144"],
  litter: ["#5B4144", "#6e5a5c", "#B65E45", "#3a2e34", "#4a4044"],
  grass: ["#3a2f36", "#2e252c", "#46383c"],
  flowers: ["#B65E45", "#c86a40", "#F9B267"],
  tiles: true,
  paintCanopy: paintCrag,
  ambient: "rgb(100,80,78)",
  ambientBoss: "rgb(94,72,68)",
  // 環境（主線補）：火星往上飄、落灰、沒有光柱；光池偏紅；發光點＝熔岩裂點；草叢＝焦枯草
  motes: { colors: [[255, 150, 60], [255, 190, 90], [255, 110, 40]], density: 0.8, rise: 1.4 },
  falling: ["#5b4144", "#3a2e30", "#7a6a64"], fallSpeed: 0.55, fallCount: 10, rays: false,
  sun: { color: [1, 0.55, 0.3], intensity: 0.8 },
  glow: { stem: "#5b2a1c", cap: "#ff8a3c", light: [1, 0.5, 0.2] },
  tufts: [["#3a2a24", "#5b4144", "#7a5a48"], ["#40302a", "#664a40", "#8a6450"], ["#33241f", "#4e3a34", "#6a4c40"], ["#5b4134", "#8a6450", "#c08a60"]],
  props: {
    rock: paintBasaltRock,
    brazier: paintMagmaVent,
    tree: paintObsidianSpire,
    lavaTrench: paintLavaTrench,
    basaltColumn: paintBasaltColumn,
    coldKiln: paintColdKiln,
    hookLantern: paintHookLantern,
    furnaceSegment: paintFurnaceSegment,
  },
};
