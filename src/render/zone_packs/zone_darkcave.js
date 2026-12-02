// 區域包：礦潮穴（Zone_DarkCave，tier 1）的畫面——敵人繪製器（painters，素材清單的 painter 名稱）與地面主題（themes，房間 params.theme）。
// 主題 darkcave：濕石大面配淺礦脈（色盤 zone_briefs.json zone.0002：#222C3A #374C57 #6B8A8B #D7B779）、
//   樹冠換成「鐘乳石懸岩」（前景遮擋層，英雄在下面會淡出）、撒點的樹／石畫成石筍與礦石塊、自創地標（採掘棚、礦車、晶簇、黃銅秤、塌陷礦井、高石柱）。
// 敵人繪製器在 zone_darkcave_sprites.js。規則見 docs/ZONE_PACK_GUIDE.md。

import { PixelBuffer, mix, hash2 } from "../pixel.js";
import { paintAshwing, paintCragclaw, paintGloomshard, paintMisttail, paintBellwarden, paintLampseer, paintEchoshade, DC_STYLED } from "./zone_darkcave_sprites.js";

const OUTLINE = "#0a0d14";
const ROCK = ["#0f141c", "#18202b", "#222c3a", "#2e3c4a", "#3e5160", "#6b8a8b"]; // 暗 → 亮
const ORE = ["#8a7044", "#b89a5e", "#d7b779", "#f4e2b0"];
const WOOD = ["#2a1f18", "#46342a", "#6a503c", "#8a6c50"];
const IRON = ["#23272e", "#3b424b", "#5c656e", "#8a949c"];
const CRYSTAL = ["#1c3a44", "#2f6a74", "#5fb4ba", "#a8ecea"];

/** 鐘乳石懸岩（取代樹冠）：上方一團暗岩，下緣垂著尖錐，偶有礦脈亮點。size 為半徑（像素）。 */
function paintStalactites(size, variant = 0) {
  const s = Math.round(size);
  const b = new PixelBuffer(s * 2 + 6, Math.round(s * 1.9) + 6);
  const cx = s + 3, cy = Math.round(s * 0.8) + 3;
  const blobs = [];
  const count = 5 + Math.floor(hash2(variant, 1) * 4);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + hash2(i, variant) * 0.7;
    const d = s * (0.3 + hash2(variant, i) * 0.3);
    blobs.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.55, r: s * (0.36 + hash2(i, variant + 9) * 0.18) });
  }
  blobs.push({ x: cx, y: cy - s * 0.1, r: s * 0.5 });
  blobs.sort((p, q) => p.y - q.y);
  for (const bl of blobs) {
    b.ellipse(bl.x, bl.y, bl.r, bl.r * 0.72, ROCK[2], (dx, dy) => {
      const n = hash2(Math.floor((bl.x + dx * bl.r) / 3), Math.floor((bl.y + dy * bl.r) / 2), variant);
      const light = -dx * 0.35 - dy * 0.9 + (n - 0.5) * 0.5;
      if (light > 0.8) return ROCK[4];
      if (light > 0.35) return ROCK[3];
      if (light > -0.2) return ROCK[2];
      if (light > -0.6) return ROCK[1];
      return ROCK[0];
    });
  }
  // 下緣的鐘乳石：從岩團底部往下垂的尖錐（長短不一）
  const drips = 4 + Math.floor(s / 7);
  for (let i = 0; i < drips; i++) {
    const x = cx - s * 0.8 + (i / (drips - 1)) * s * 1.6 + (hash2(i, variant + 5) - 0.5) * 4;
    const topY = cy + s * 0.32 * (1 - Math.abs(x - cx) / (s * 1.1));
    const len = 5 + hash2(variant, i + 30) * s * 0.55;
    const w0 = 2 + hash2(i, variant + 2) * 2.5;
    for (let k = 0; k < len; k++) {
      const half = w0 * (1 - k / len);
      for (let xx = Math.round(x - half); xx <= Math.round(x + half); xx++) b.set(xx, Math.round(topY + k), xx < x - half * 0.3 ? ROCK[1] : k < 2 ? ROCK[3] : ROCK[2]);
    }
    if (hash2(i, variant + 11) > 0.6) b.set(Math.round(x), Math.round(topY + len), "#9cc8d0"); // 滴水的亮點
  }
  // 礦脈亮點
  for (let i = 0; i < s / 4; i++) {
    if (hash2(i, variant + 40) < 0.55) continue;
    const a = hash2(i, variant + 41) * Math.PI * 2, d = hash2(i, variant + 42) * s * 0.6;
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.5;
    b.set(x, y, ORE[2]); b.set(x + 1, y, ORE[1]);
  }
  b.outline(OUTLINE);
  return { buf: b, ax: cx, ay: cy };
}

/** 石筍（取代撒點的樹）：錐形岩柱、橫向沉積紋。r＝碰撞半徑（格）。 */
function paintStalagmite(p) {
  const r = p.r ?? 0.8, v = p.variant ?? 0;
  const w = Math.round(r * 16 * 1.6) + 6, h = 30 + Math.round(r * 16) + Math.floor(hash2(v, 3) * 10);
  const b = new PixelBuffer(w + 6, h + 4);
  const cx = (w + 6) / 2, base = h;
  for (let y = 0; y < h; y++) {
    const k = y / h;
    const half = (w / 2) * Math.pow(k, 0.75) + 0.5;
    for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
      const u = (x - (cx - half)) / (half * 2 || 1);
      const band = Math.floor((y + hash2(x >> 2, 0, v) * 3) / 4) % 3 === 0;
      b.set(x, y, u < 0.28 ? ROCK[1] : u > 0.78 ? ROCK[2] : band ? ROCK[3] : ROCK[4]);
    }
  }
  b.set(Math.round(cx), 0, ROCK[5]);
  b.ellipse(cx, base - 1, w * 0.55, 2.5, ROCK[1]); // 底座
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base };
}

/** 礦石塊（取代石頭）：不規則岩塊＋金色礦脈。 */
function paintOreRock(p) {
  const r = p.r ?? 0.6, v = p.variant ?? 0;
  const px = Math.round(r * 16);
  const b = new PixelBuffer(px * 2 + 8, px * 2 + 6);
  const cx = px + 4, cy = px + 3;
  b.ellipse(cx, cy, px * 1.05, px * 0.82, ROCK[3], (dx, dy) => {
    const n = hash2(Math.floor(dx * 5), Math.floor(dy * 5), v);
    const light = -dx * 0.4 - dy * 0.8 + (n - 0.5) * 0.6;
    return light > 0.6 ? ROCK[5] : light > 0.15 ? ROCK[4] : light > -0.4 ? ROCK[3] : ROCK[2];
  });
  // 礦脈：兩條折線
  for (let k = 0; k < 2; k++) {
    let x = cx - px * 0.6, y = cy - px * 0.2 + k * px * 0.35;
    for (let i = 0; i < px * 1.2; i++) {
      x += 1; y += hash2(i, v + k * 7) > 0.5 ? 0.5 : -0.4;
      b.set(x, y, i % 3 ? ORE[2] : ORE[3]);
    }
  }
  b.outline(OUTLINE);
  return { buf: b, ax: cx, ay: Math.round(cy + px * 0.7) };
}

/** 火盆換成礦工的鐵火籃（腳架＋石座）；火焰特效由 renderer 依 brazier 加上。 */
function paintFireBasket() {
  const b = new PixelBuffer(22, 28);
  b.ellipse(11, 24, 7, 2.5, ROCK[3]);
  b.line(6, 24, 9, 14, IRON[1]); b.line(16, 24, 13, 14, IRON[1]); b.line(11, 24, 11, 14, IRON[2]);
  for (let x = 5; x <= 17; x++) { b.set(x, 9, IRON[2]); b.set(x, 13, IRON[1]); }
  for (let x = 6; x <= 16; x += 3) b.line(x, 9, x + 0.5, 13, IRON[1]);
  b.ellipse(11, 9, 6, 1.6, "#2a140c", (dx) => (Math.abs(dx) < 0.4 ? "#7a3a18" : "#2a140c")); // 炭火
  b.outline(OUTLINE);
  return { buf: b, ax: 11, ay: 24 };
}

/** 採掘棚：木樑撐起的棚頂、掛一盞銅燈、靠著鎬與木箱。p.w×p.h 格。 */
function paintMineShed(p) {
  const w = Math.round(p.w * 16), d = Math.round(p.h * 16), tall = 34;
  const b = new PixelBuffer(w + 8, tall + d + 6);
  const x0 = 4, ground = tall + d + 2;
  // 支柱
  for (const x of [x0 + 2, x0 + w - 5, x0 + Math.round(w / 2) - 1]) b.rect(x, 10, 3, ground - 10, WOOD[1]);
  // 棚頂（斜木板）
  for (let y = 4; y < 14; y++) for (let x = x0 - 2 + (14 - y) * 0.3; x < x0 + w + 2 - (14 - y) * 0.3; x++) b.set(x, y, (Math.floor(x / 5) + y) % 5 === 0 ? WOOD[0] : y < 7 ? WOOD[3] : WOOD[2]);
  b.line(x0 - 2, 14, x0 + w + 2, 14, WOOD[0], 1);
  // 地板與木箱、鎬
  // 棚下的木板地（橫向木板、縫隙較暗）
  for (let y = ground - d + 4; y < ground - 1; y++) for (let x = x0 + 1; x < x0 + w - 1; x++) b.set(x, y, y % 4 === 0 ? WOOD[1] : (x + y * 3) % 23 === 0 ? WOOD[1] : mix(WOOD[2], ROCK[3], 0.35));
  b.rect(x0, ground - d + 2, w, 2, WOOD[0]);
  b.rect(x0 + 6, ground - 12, 10, 9, WOOD[2]); b.line(x0 + 6, ground - 12, x0 + 16, ground - 3, WOOD[0], 1);
  b.line(x0 + w - 14, ground - 4, x0 + w - 8, ground - 20, WOOD[3], 1); b.line(x0 + w - 12, ground - 20, x0 + w - 4, ground - 18, IRON[3], 1);
  // 銅燈
  const lx = x0 + Math.round(w / 2);
  b.line(lx, 14, lx, 18, IRON[1]); b.rect(lx - 2, 18, 5, 5, ORE[1]); b.rect(lx - 1, 19, 3, 3, ORE[3]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: ground, lights: [{ x: lx, y: 20, r: 3, c: [255, 220, 150] }] };
}

/** 礦車：鐵軌上裝滿礦石的鐵斗車。 */
function paintMinecart(p) {
  const w = Math.round(p.w * 16), d = Math.round(p.h * 16);
  const b = new PixelBuffer(w + 14, d + 22);
  const x0 = 7, ground = d + 18;
  // 鐵軌（枕木＋兩條軌）
  for (let x = 0; x < w + 14; x += 5) b.rect(x, ground - 4, 3, 4, WOOD[1]);
  b.line(0, ground - 4, w + 13, ground - 4, IRON[3], 1); b.line(0, ground - 1, w + 13, ground - 1, IRON[2], 1);
  // 車斗（上寬下窄）＋輪
  const top = ground - 18;
  for (let y = top; y < ground - 6; y++) { const inset = Math.round((y - top) * 0.25); for (let x = x0 + inset; x < x0 + w - inset; x++) b.set(x, y, y < top + 2 ? IRON[3] : x % 6 === 0 ? IRON[1] : IRON[2]); }
  for (const x of [x0 + 4, x0 + w - 6]) b.ellipse(x, ground - 5, 3, 3, IRON[0], (dx, dy) => (dx * dx + dy * dy < 0.2 ? IRON[2] : IRON[0]));
  // 礦石堆
  for (let i = 0; i < 6; i++) b.ellipse(x0 + 4 + i * (w - 8) / 5, top - 1 - (i % 2), 3, 2.5, i % 2 ? ROCK[4] : ROCK[3]);
  b.set(x0 + 6, top - 2, ORE[2]); b.set(x0 + w - 7, top - 3, ORE[3]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: ground };
}

/** 晶簇：冷青色的礦晶從岩座長出（帶光）。 */
function paintOreCrystal(p) {
  const w = Math.round(p.w * 16), v = p.variant ?? 0;
  const b = new PixelBuffer(w + 10, 40);
  const cx = (w + 10) / 2, ground = 36;
  b.ellipse(cx, ground - 2, w * 0.55, 4, ROCK[3], (dx, dy) => (dy < -0.2 ? ROCK[4] : ROCK[2]));
  const spikes = [[0, 22, 4], [-0.35, 14, 3], [0.38, 16, 3], [-0.6, 9, 2], [0.62, 10, 2]];
  for (const [o, len, hw] of spikes) {
    const bx = cx + o * w * 0.6, lean = o * 4 + (hash2(v, Math.round(o * 10)) - 0.5) * 2;
    poly(b, [[bx - hw, ground - 3], [bx + hw, ground - 3], [bx + lean + 0.5, ground - 3 - len]], CRYSTAL[2], (x) => (x < bx + lean * 0.5 - hw * 0.3 ? CRYSTAL[1] : x > bx + lean * 0.5 + hw * 0.4 ? CRYSTAL[3] : CRYSTAL[2]));
  }
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: ground, lights: [{ x: cx, y: ground - 14, r: 6, c: [120, 220, 230] }] };
}

/** 黃銅秤（商人房）：木箱上的雙盤秤。 */
function paintBrassScale(p) {
  const w = Math.round(p.w * 16);
  const b = new PixelBuffer(w + 20, 46);
  const cx = (w + 20) / 2, ground = 42;
  b.rect(cx - w / 2, ground - 12, w, 12, WOOD[2]); b.rect(cx - w / 2, ground - 12, w, 2, WOOD[3]); b.line(cx - w / 2, ground - 6, cx + w / 2, ground - 6, WOOD[0], 1);
  b.rect(cx - 1, ground - 32, 3, 20, ORE[1]); // 立柱
  b.line(cx - 14, ground - 31, cx + 14, ground - 29, ORE[2], 1); // 橫樑（微傾）
  for (const [x, y] of [[cx - 14, ground - 31], [cx + 14, ground - 29]]) {
    b.line(x, y, x - 3, y + 8, ORE[0], 1); b.line(x, y, x + 3, y + 8, ORE[0], 1);
    b.ellipse(x, y + 9, 5, 1.6, ORE[2], (dx, dy) => (dy < 0 ? ORE[3] : ORE[1]));
  }
  b.ellipse(cx + 14, ground - 21, 2, 1.5, ORE[3]); // 秤盤上的金塊
  b.set(cx, ground - 33, ORE[3]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: ground, lights: [{ x: cx, y: ground - 30, r: 3, c: [255, 220, 150] }] };
}

/** 塌陷礦井：木框井口、斷裂的支架與黑色深坑（首領房的輪廓地標）。 */
function paintShaftRim(p) {
  const w = Math.round(p.w * 16), d = Math.round(p.h * 16);
  const b = new PixelBuffer(w + 10, d + 30);
  const x0 = 5, ground = d + 26, top = ground - d;
  // 深坑
  b.ellipse(x0 + w / 2, top + d / 2, w / 2, d / 2, "#05070a", (dx, dy) => (dy < -0.6 ? ROCK[1] : "#05070a"));
  // 井框木樑
  b.rect(x0, top - 2, w, 3, WOOD[2]); b.rect(x0, ground - 3, w, 3, WOOD[1]);
  for (const x of [x0, x0 + w - 3]) b.rect(x, top - 22, 3, d + 22, WOOD[1]);
  b.line(x0, top - 22, x0 + w * 0.55, top - 24, WOOD[3], 2); // 頂樑（一半斷了）
  b.line(x0 + w * 0.55, top - 24, x0 + w * 0.7, top - 14, WOOD[2], 2);
  b.line(x0 + w * 0.5, top - 23, x0 + w * 0.5, top + d * 0.4, IRON[2], 1); // 垂下的鐵鏈
  // 崩落的碎石
  for (let i = 0; i < 6; i++) b.ellipse(x0 + 3 + i * (w - 6) / 5, ground - 1 + (i % 2), 3, 2, i % 2 ? ROCK[3] : ROCK[4]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: ground };
}

/** 高石柱：自然岩柱（上細下粗、沉積紋），比遺跡柱更粗獷。 */
function paintStoneColumn(p) {
  const w = Math.round(p.w * 16), d = Math.round(p.h * 16), v = p.variant ?? 0;
  const tall = 44 + Math.floor(hash2(v, 2) * 12);
  const b = new PixelBuffer(w + 10, tall + d + 6);
  const x0 = 5, ground = tall + d + 2;
  for (let y = 0; y < ground; y++) {
    const k = Math.min(1, y / tall);
    const half = (w / 2) * (0.7 + 0.3 * k) + Math.sin(y * 0.3 + v) * 0.8;
    const cx = x0 + w / 2;
    for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
      const u = (x - (cx - half)) / (half * 2);
      const band = (Math.floor(y / 5) + (hash2(x >> 2, y >> 3, v) > 0.7 ? 1 : 0)) % 3 === 0;
      b.set(x, y, u < 0.25 ? ROCK[1] : u > 0.8 ? ROCK[2] : band ? ROCK[4] : ROCK[3]);
    }
  }
  b.ellipse(x0 + w / 2, 2, w * 0.35, 2, ROCK[5]);
  b.ellipse(x0 + w / 2, ground - 1, w * 0.62, 3, ROCK[1]);
  if (hash2(v, 9) > 0.4) { b.set(x0 + w * 0.6, tall * 0.5, ORE[2]); b.set(x0 + w * 0.6 + 1, tall * 0.5 + 1, ORE[1]); }
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(x0 + w / 2), ay: ground };
}

/** 實心多邊形（掃描線）。 */
function poly(b, pts, color, shade = null) {
  const ys = pts.map((q) => q[1]);
  const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  for (let y = y0; y <= y1; y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      if ((ay <= y + 0.5 && by > y + 0.5) || (by <= y + 0.5 && ay > y + 0.5)) xs.push(ax + ((y + 0.5 - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) b.set(x, y, shade ? shade(x, y) : color);
  }
}

export default {
  painters: {
    dcAshwing: paintAshwing, dcCragclaw: paintCragclaw, dcGloomshard: paintGloomshard, dcMisttail: paintMisttail,
    dcBellwarden: paintBellwarden, dcLampseer: paintLampseer, dcEchoshade: paintEchoshade,
  },
  styled: DC_STYLED, // 新風格（外觀翻新）：這幾個繪製器會拿到動畫姿勢
  themes: {
    darkcave: {
      floor: ["#10151d", "#161d27", "#1c2531", "#222c3a", "#283545"], // 牆外與暗處：深石
      dirt: ["#2a3844", "#33444f", "#3b4f59", "#465d65", "#55706f"], // 中央可走的濕石大面（#374C57 → #6B8A8B）
      litter: ["#d7b779", "#b89a5e", "#6b8a8b", "#9cc8c4"], // 淺礦脈碎屑
      grass: ["#26343c", "#2e3e46", "#1d2830"], // 苔斑（暗青灰）
      tufts: [["#1f2c30", "#2c4044", "#40605e"], ["#22303a", "#30454e", "#4a6a6e"], ["#1b2628", "#283a3c", "#3a5654"], ["#3a4a40", "#5a7464", "#8fb0a0"]], // 草叢＝暗青苔（主線補：drawTufts 讀主題）
      flowers: ["#9fd8d6", "#d7b779", "#b8a8e0"], // 小晶點
      tiles: false,
      paintCanopy: paintStalactites,
      ambient: "rgb(50,58,78)",
      ambientBoss: "rgb(40,44,62)",
      // 環境（主線補）：冷色礦塵、不飄落葉、沒有光柱；光池＝礦井透下的冷光；發光點＝青色礦晶
      motes: { colors: [[150, 220, 255], [215, 183, 121], [180, 240, 235]], density: 0.6 },
      falling: null, rays: false,
      sun: { color: [0.55, 0.72, 0.9], intensity: 0.75 },
      glow: { stem: "#3a4f59", cap: "#9cf0e8", light: [0.5, 0.95, 1] },
      props: {
        tree: paintStalagmite, rock: paintOreRock, brazier: paintFireBasket,
        mineShed: paintMineShed, minecart: paintMinecart, oreCrystal: paintOreCrystal, brassScale: paintBrassScale, shaftRim: paintShaftRim, stoneColumn: paintStoneColumn,
      },
    },
  },
};
