// 風桅群島的地面主題 "sky"：灰白石板浮台、青苔、雲隙、斷桅與破帆、浮石、風燈、短風旗、帆布棚、貨箱（原創）。
// 色盤照規格包 portable/art/zone_briefs.json zone.0003（#34415C #769DB2 #BED3CF #ECE3BD）：
//   「浮台由灰白石板及青苔接合，雲層用緩慢的深淺面；浮台邊使用實線岩壁和落差色；起點繫短風旗，商人以帆布棚辨識，首領房環繞斷桅」。
// 匯出 SKY_THEME（給 zone_sky.js 的 themes.sky）；雲、風燈的畫法也給 HD-2D 的場景立牌用（zone_sky_scene_sprites.js、zone_sky_scene.js）。props 的每個函式收到場景物件 p（kind、x、y、r 或 w/h、variant），回傳 { buf, ax, ay }（錨點在腳底）。
// 注意：不能 import ground.js（ground.js 會 import 區域包總表，形成循環），這裡自己定義 PX。

import { PixelBuffer, mix, hash2 } from "../pixel.js";

/** 實心三角形（shade：顏色，或 shade(u)，u＝離第一個頂點的比例）。 */
function tri(b, ax, ay, bx, by, cx, cy, shade) {
  const minX = Math.floor(Math.min(ax, bx, cx)), maxX = Math.ceil(Math.max(ax, bx, cx));
  const minY = Math.floor(Math.min(ay, by, cy)), maxY = Math.ceil(Math.max(ay, by, cy));
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (!area) return;
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const px = x + 0.5, py = y + 0.5;
    const w1 = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area, w2 = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area, w3 = 1 - w1 - w2;
    if (w1 >= 0 && w2 >= 0 && w3 >= 0) b.set(x, y, typeof shade === "function" ? shade(1 - w1) : shade);
  }
}

const PX = 16; // 1 格 = 16 像素（同 src/render/ground.js）
const OUTLINE = "#121626";
const STONE = ["#4a5868", "#6f8590", "#94aaae", "#BED3CF", "#e3ebe4"]; // 浮台石：暗 → 亮
const MOSS = ["#3d5a4c", "#5b7d62", "#86a477"];
const WOOD = ["#2e241f", "#4d3b2e", "#6e5640", "#93785a"];
const CANVAS = ["#8d8a78", "#c9c1a0", "#ECE3BD", "#f8f3dc"];
const SKYBLUE = ["#2a3550", "#34415C", "#4f6f8a", "#769DB2", "#a9c6d4"];

const fin = (b, ax, ay) => { b.outline(OUTLINE); return { buf: b, ax, ay }; };

// ---------------------------------------------------------------- 斷桅（tree）與破帆（樹冠）

/** 斷桅：粗木桅杆，頂端折斷，纏繩與鐵箍，底座壓著石板。錨點在底部中心。 */
export function paintMast(p) {
  const v = p.variant ?? 0, w = Math.round((p.r ?? 0.8) * PX * 0.9) + 2, h = 46 + Math.round(hash2(v, 1) * 8);
  const b = new PixelBuffer(w + 14, h + 6);
  const cx = Math.round((w + 14) / 2), base = h + 2;
  // 石座
  b.ellipse(cx, base - 2, w / 2 + 5, 4, STONE[2], (dx, dy) => (dy < -0.2 ? STONE[3] : STONE[1]));
  // 桅杆
  for (let y = 6; y < base - 2; y++) {
    for (let x = -Math.floor(w / 2); x <= Math.floor(w / 2); x++) {
      const k = x / (w / 2);
      const grain = hash2(x + cx, Math.floor(y / 3), v) > 0.8;
      b.set(cx + x, y, k < -0.5 ? WOOD[0] : k > 0.45 ? WOOD[3] : grain ? WOOD[1] : WOOD[2]);
    }
  }
  // 折斷的尖頂（鋸齒）
  for (let x = -Math.floor(w / 2); x <= Math.floor(w / 2); x++) { const jag = Math.round(hash2(x, v, 7) * 6); for (let y = 6; y < 6 + jag; y++) b.set(cx + x, y, 0); }
  // 鐵箍與纏繩
  for (const yy of [base - 12, base - 26]) { b.rect(cx - Math.floor(w / 2) - 1, yy, w + 2, 2, "#3a4250"); b.set(cx + Math.floor(w / 2), yy, "#8a96a8"); }
  for (let i = 0; i < 5; i++) b.line(cx - Math.floor(w / 2), base - 18 + i, cx + Math.floor(w / 2), base - 17 + i, i % 2 ? CANVAS[0] : CANVAS[1], 1);
  // 垂下的斷繩
  b.line(cx + Math.floor(w / 2), base - 30, cx + w / 2 + 5, base - 14, CANVAS[1], 1);
  return fin(b, cx, base);
}

/** 樹冠位置的破帆（size < 34）：一截橫桁＋撕裂的帆布與小旗。錨點在中心。 */
function paintSail(size, v) {
  const s = Math.round(size);
  const b = new PixelBuffer(s * 2 + 6, s + 18);
  const cx = s + 3, cy = Math.round(s / 2) + 6;
  const tilt = (hash2(v, 3) - 0.5) * 6;
  // 橫桁
  b.line(cx - s * 0.85, cy - 6 + tilt, cx + s * 0.85, cy - 6 - tilt, WOOD[1], 2);
  // 帆布（梯形，下緣撕裂成條）
  const top = cy - 5;
  for (let y = 0; y < s * 0.55; y++) {
    const half = s * 0.7 - y * 0.25;
    for (let x = -half; x <= half; x++) {
      const torn = y > s * 0.3 && hash2(Math.floor((x + half) / 3), v, 5) > 0.55 + (s * 0.55 - y) * 0.02;
      if (torn) continue;
      const hole = hash2(Math.floor(x / 2), Math.floor(y / 2), v + 11) > 0.93;
      if (hole) continue;
      const k = x / half;
      b.set(cx + x, top + y + Math.sin(k * 2.4 + v) * 1.5, k < -0.55 ? CANVAS[0] : k > 0.4 ? CANVAS[3] : y % 7 === 0 ? CANVAS[0] : CANVAS[2]);
    }
  }
  // 桅頂小旗（青藍）
  b.line(cx, top - 10, cx, top - 2, WOOD[0], 1);
  tri(b, cx + 1, top - 10, cx + 9, top - 8, cx + 1, top - 6, SKYBLUE[3]);
  return fin(b, cx, cy);
}

/** 邊界的雲堤（size ≥ 34）：幾團柔和的雲疊成，上亮下藍。錨點在中心。 */
export function paintCloud(size, v) {
  const s = Math.round(size);
  const b = new PixelBuffer(s * 2 + 6, Math.round(s * 1.3) + 6);
  const cx = s + 3, cy = Math.round(s * 0.65) + 3;
  const blobs = [];
  const n = 6 + Math.floor(hash2(v, 1) * 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash2(i, v) * 0.7;
    blobs.push({ x: cx + Math.cos(a) * s * (0.35 + hash2(v, i) * 0.3), y: cy + Math.sin(a) * s * 0.3, r: s * (0.3 + hash2(i, v + 5) * 0.18) });
  }
  blobs.push({ x: cx, y: cy - s * 0.08, r: s * 0.45 });
  blobs.sort((a, c) => a.y - c.y);
  const pal = ["#4f6a86", "#769DB2", "#a7c2cf", "#d4e2e4", "#f1f4ee"];
  for (const bl of blobs) {
    b.ellipse(bl.x, bl.y, bl.r, bl.r * 0.62, pal[2], (dx, dy) => {
      const l = -dx * 0.3 - dy * 0.9 + (hash2(Math.floor((bl.x + dx * bl.r) / 3), Math.floor((bl.y + dy * bl.r) / 3), v) - 0.5) * 0.35;
      return l > 0.65 ? pal[4] : l > 0.25 ? pal[3] : l > -0.25 ? pal[2] : l > -0.65 ? pal[1] : pal[0];
    });
  }
  return { buf: b, ax: cx, ay: cy }; // 雲不描外框（柔和）
}

export function paintSkyCanopy(size, variant) { return size >= 34 ? paintCloud(size, variant) : paintSail(size, variant); }

// ---------------------------------------------------------------- 其他場景物件

/** 浮石（rock）：灰白石塊、頂上青苔，下方一圈暗縫（看起來浮在台面上）。 */
function paintFloatStone(p) {
  const px = Math.round((p.r ?? 0.6) * PX), v = p.variant ?? 0;
  const b = new PixelBuffer(px * 2 + 6, px * 2 + 8);
  const cx = px + 3, cy = px + 2;
  b.ellipse(cx, cy + px * 0.5, px * 0.8, px * 0.5, STONE[0]); // 底部尖錐
  b.ellipse(cx, cy, px * 1.05, px * 0.75, STONE[2], (dx, dy) => {
    const n = hash2(Math.floor(dx * 4), Math.floor(dy * 4), v);
    const l = -dx * 0.5 - dy * 0.9 + (n - 0.5) * 0.4;
    if (dy < -0.35 && n > 0.35) return l > 0.4 ? MOSS[2] : MOSS[1];
    return l > 0.6 ? STONE[4] : l > 0.2 ? STONE[3] : l > -0.3 ? STONE[2] : STONE[1];
  });
  return fin(b, cx, cy + px * 0.6);
}

/** 風燈（brazier）：細木柱掛著玻璃燈籠（暖光由 lighting.js 依 brazier 加上）。 */
export function paintWindLamp() {
  const b = new PixelBuffer(14, 34);
  b.ellipse(7, 31, 4, 2, STONE[2]);
  b.line(7, 30, 7, 8, WOOD[1], 2);
  b.line(7, 8, 11, 8, WOOD[2], 1);
  b.rect(9, 9, 5, 7, "#3a4250");
  b.rect(10, 10, 3, 5, "#ffd78a");
  b.set(11, 11, "#fff4d0");
  b.line(4, 12, 7, 9, CANVAS[1], 1); // 風吹起的布條
  return fin(b, 7, 31);
}

/** 短風旗（skyFlag，起點）：短杆＋飄動的青藍／米白長旗。 */
function paintFlag(p) {
  const v = p.variant ?? 0;
  const b = new PixelBuffer(30, 40);
  b.ellipse(6, 36, 5, 2.5, STONE[2], (dx, dy) => (dy < 0 ? STONE[3] : STONE[1]));
  b.line(6, 35, 6, 4, WOOD[1], 2);
  for (let i = 0; i < 20; i++) {
    const wave = Math.sin(i * 0.5 + v) * 1.5;
    const h = Math.max(1, 6 - i * 0.22);
    for (let j = 0; j < h; j++) b.set(7 + i, 5 + j + wave, j < h / 2 ? SKYBLUE[3] : CANVAS[2]);
  }
  return fin(b, 6, 36);
}

/** 碎石台（skyRuin）：方整的灰白石塊／斷柱，青苔接縫、米白刻線。 */
function paintRuin(p) {
  const w = Math.round(p.w * PX), d = Math.round(p.h * PX), v = p.variant ?? 0;
  const tall = 22 + Math.floor(hash2(v, 2) * 14);
  const b = new PixelBuffer(w + 6, tall + d + 6);
  const x0 = 3, top = 3;
  for (let y = 0; y < tall; y++) {
    for (let x = 0; x < w; x++) {
      const brick = (Math.floor((y + (Math.floor(x / 10) % 2) * 5) / 9) + Math.floor(x / 10)) % 2;
      const edge = x === 0 || x === w - 1;
      const seam = y % 9 === 0 || (x % 10 === 0);
      let col = seam ? MOSS[0] : brick ? STONE[2] : STONE[1];
      if (edge) col = STONE[0];
      if (y < 3) col = STONE[3];
      b.set(x0 + x, top + d + y, col);
    }
  }
  // 頂面（往後延伸的深度）
  for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) b.set(x0 + x, top + y, hash2(x >> 2, y >> 2, v) > 0.75 ? MOSS[1] : y < 2 ? STONE[4] : STONE[3]);
  // 刻線
  b.line(x0 + 3, top + d + Math.round(tall * 0.45), x0 + w - 4, top + d + Math.round(tall * 0.45), "#ECE3BD", 1);
  // 斷口
  for (let x = 0; x < w; x++) if (hash2(x, v, 9) > 0.7) b.set(x0 + x, top, 0);
  return fin(b, x0 + w / 2, top + d + tall);
}

/** 貨箱（skyCrate）：兩個木箱疊著，蓋著帆布、綁繩。 */
function paintCrate(p) {
  const w = Math.round(p.w * PX), d = Math.round(p.h * PX);
  const tall = 18;
  const b = new PixelBuffer(w + 6, tall + d + 8);
  const x0 = 3, top = 5;
  b.rect(x0, top + d, w, tall, WOOD[2]);
  for (let x = 0; x < w; x += 6) b.rect(x0 + x, top + d, 1, tall, WOOD[1]);
  b.rect(x0, top + d + Math.floor(tall / 2), w, 1, WOOD[0]);
  b.rect(x0, top, w, d, WOOD[3]);
  // 帆布
  for (let y = 0; y < d + 6; y++) for (let x = 2; x < w - 2; x++) if (hash2(x >> 1, y, 3) > 0.35) b.set(x0 + x, top - 2 + y, y < 2 ? CANVAS[3] : CANVAS[1]);
  b.line(x0 + Math.floor(w / 2), top - 2, x0 + Math.floor(w / 2), top + d + tall - 1, CANVAS[0], 1);
  return fin(b, x0 + w / 2, top + d + tall);
}

/** 帆布棚（skyAwning，商人）：兩根木杆撐起的條紋帆布。 */
function paintAwning(p) {
  const w = Math.round(p.w * PX), d = Math.round(p.h * PX);
  const b = new PixelBuffer(w + 6, d + 40);
  const x0 = 3;
  for (const x of [x0 + 1, x0 + w - 2]) b.line(x, 8, x, d + 37, WOOD[1], 2);
  for (let y = 0; y < 14; y++) {
    const sag = Math.round(Math.sin((y / 14) * Math.PI) * 2);
    for (let x = 0; x < w; x++) b.set(x0 + x, 6 + y + sag * 0, Math.floor(x / 8) % 2 ? SKYBLUE[3] : CANVAS[2]);
  }
  for (let x = 0; x < w; x += 4) b.set(x0 + x, 20 + (x % 8 ? 1 : 2), x % 8 ? SKYBLUE[2] : CANVAS[1]); // 垂邊
  return fin(b, x0 + w / 2, d + 38);
}

/** 雲隙（skyGap）：浮台之間的裂口——上緣是實線岩壁與落差色，裡面是遠方的天空與慢慢飄的雲。錨點＝矩形底邊中心。 */
function paintGap(p) {
  const w = Math.round(p.w * PX), h = Math.round(p.h * PX), v = p.variant ?? 0;
  const b = new PixelBuffer(w, h);
  // 平滑雜訊（雙線性內插的格點雜湊）：雲改成柔和的橫向雲絮（主線重畫：原本 6×4 方塊看起來像破圖）
  const smooth = (x, y, s) => {
    const gx = x / s, gy = y / (s * 0.45), ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
    const q = (a, c) => hash2(a, c, v + 3);
    const u = fx * fx * (3 - 2 * fx), k = fy * fy * (3 - 2 * fy);
    return (q(ix, iy) * (1 - u) + q(ix + 1, iy) * u) * (1 - k) + (q(ix, iy + 1) * (1 - u) + q(ix + 1, iy + 1) * u) * k;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // 不規則的岩緣：邊界往內隨機縮 0–3 像素
      const ex = Math.min(x, w - 1 - x), ey = Math.min(y, h - 1 - y);
      const jag = 2 + Math.floor(hash2(Math.floor(x / 3), Math.floor(y / 3), v) * 3);
      if (ex + ey < 5 || ex < jag - 1 || ey < jag - 1) continue;
      const depth = y / h;
      const rim = ex < jag + 1 || ey < jag + 1;
      // 天空：上方（靠近崖壁）暗、往下漸亮；雲絮兩層、越深越淡
      let col = mix("#1e2638", SKYBLUE[2], Math.min(1, depth * 1.4));
      const c1 = smooth(x + v * 11, y, 14), c2 = smooth(x * 1.7 + 40, y * 1.3, 9);
      if (depth > 0.22 && c1 > 0.62) col = mix(col, "#b9ccd4", Math.min(1, (c1 - 0.62) * 4) * 0.8);
      else if (depth > 0.3 && c2 > 0.7) col = mix(col, "#8eaabb", 0.55);
      if (depth < 0.18) col = mix(STONE[0], "#1e2638", depth / 0.18); // 崖壁落差陰影
      if (rim) col = depth < 0.5 ? STONE[1] : mix(STONE[1], SKYBLUE[1], 0.4);
      b.set(x, y, col);
    }
  }
  // 上緣岩壁亮線（落差色）
  for (let x = 4; x < w - 4; x++) if (hash2(x, 1, v) > 0.15) b.set(x, 2, STONE[3]);
  return { buf: b, ax: w / 2, ay: h };
}

export const SKY_THEME = {
  // 牆外＆浮台外圍：板岩藍（落差、陰影）；中央空地：灰白石板
  floor: ["#1c2336", "#252f45", "#2f3b54", "#34415C", "#3f5068"],
  dirt: ["#56696f", "#62777b", "#6f8587", "#7d9393", "#8ca2a0"], // 主線調暗（原本中央近白，光池疊上去會過曝擋視野）
  litter: ["#ECE3BD", "#d8cfa6", "#769DB2", "#9fb8c0"],
  grass: ["#5b7d62", "#6f9070", "#4a6a58"], // 青苔接縫
  tufts: [["#3e5a50", "#5b7d62", "#8aac88"], ["#44604e", "#6f9070", "#a0c098"], ["#36504a", "#4a6a58", "#6f9078"], ["#5a7a62", "#8aac88", "#d0e4c0"]], // 草叢＝高地青草（主線補）
  flowers: ["#ECE3BD", "#d6e8ee", "#f6f1dc"],
  tiles: false, // 靛痕庭的石板縫會一起畫墨漬，這裡不用
  paintCanopy: paintSkyCanopy,
  ambient: "rgb(82,92,118)", // 高空的冷亮環境光（主線調暗）
  ambientBoss: "rgb(70,64,104)", // 首領房：暮色偏紫（暮星）
  // 環境（主線補）：高空的淡光塵、飄落的布屑與花瓣、冷白光柱；發光點＝風燈小晶
  motes: { colors: [[236, 227, 189], [214, 232, 238]], density: 0.5 },
  falling: ["#ECE3BD", "#d6e8ee", "#769DB2"], fallSpeed: 1.3, fallCount: 12,
  rayColor: [230, 240, 255], sun: { color: [0.9, 0.95, 1], intensity: 0.5 },
  glow: { stem: "#769DB2", cap: "#ECE3BD", light: [0.95, 0.92, 0.75] },
  props: {
    tree: paintMast, rock: paintFloatStone, brazier: paintWindLamp,
    skyFlag: paintFlag, skyRuin: paintRuin, skyCrate: paintCrate, skyAwning: paintAwning, skyGap: paintGap,
  },
};
