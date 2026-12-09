// 程式繪製的場景物件（原創）：樹幹、樹冠、石頭、遺跡柱、斷牆、營火座、林間祠、火盆、斷枝、祭壇。
// 暮穗林色盤（zone.0005）：#202E36 #435B4C #7A8B53 #D9A65F。
// 回傳 { buf, ax, ay }：ax/ay 為地面錨點（排序與擺放用）。

import { PixelBuffer, mix, hash2 } from "../pixel.js";

const OUTLINE = "#0b1013";
const BARK = ["#1f1a17", "#3b2e25", "#5a4636", "#7a6048"];
const LEAF = ["#132520", "#1d3a2c", "#2b5236", "#3f6b3e", "#5f8a48", "#8fae5a"];
const STONE = ["#22282e", "#3c444b", "#5d666c", "#848c8a", "#a9ad9f"];
const MOSS = ["#2f4a2e", "#4b6b3a", "#6f8e47"];
/** 靛痕庭的墨色樹冠（舊畫面 draw_world.js 的樹冠、HD-2D 的房間障礙物 hd2d/room_obstacles.js 共用）。 */
export const INK_LEAF = ["#0e1020", "#181a34", "#242650", "#333468", "#4b4886", "#7a70b0"];

/** 樹幹（含根）。r = 碰撞半徑（格）。 */
export function paintTrunk(r, variant = 0) {
  const w = Math.round(r * 16 * 1.5) + 8, h = 46;
  const b = new PixelBuffer(w + 8, h);
  const cx = (w + 8) / 2, base = h - 4;
  const tw = r * 16 * 0.75;
  for (let y = 0; y < base; y++) {
    const spread = y > base - 8 ? (y - (base - 8)) * 0.9 : 0;
    const half = tw * 0.55 + spread;
    for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
      const u = (x - (cx - half)) / (half * 2);
      const n = hash2(x, Math.floor(y / 3), variant);
      const c = u < 0.25 ? BARK[1] : u > 0.75 ? BARK[0] : n > 0.8 ? BARK[3] : BARK[2];
      b.set(x, y, c);
    }
  }
  // 苔與根
  for (let i = 0; i < 5; i++) {
    const x = cx + (i - 2) * tw * 0.4;
    b.line(x, base - 3, x + (i - 2) * 3, base + 2, BARK[1], 2);
  }
  for (let y = base - 10; y < base; y++) if (hash2(y, 7, variant) > 0.5) b.set(cx - tw * 0.4 + hash2(y, 3, variant) * 3, y, MOSS[1]);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base };
}

/** 樹冠（前景層，蓋在角色上方；英雄在下面時會半透明）。size 為半徑（像素）。 */
export function paintCanopy(size, variant = 0, palette = LEAF) {
  const s = Math.round(size);
  const b = new PixelBuffer(s * 2 + 6, Math.round(s * 1.7) + 6);
  const cx = s + 3, cy = Math.round(s * 0.85) + 3;
  // 由多個葉團疊成
  const blobs = [];
  const count = 7 + Math.floor(hash2(variant, 1) * 4);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + hash2(i, variant) * 0.8;
    const d = s * (0.35 + hash2(variant, i) * 0.3);
    blobs.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.75, r: s * (0.38 + hash2(i, variant + 9) * 0.2) });
  }
  blobs.push({ x: cx, y: cy - s * 0.1, r: s * 0.55 });
  blobs.sort((a, b2) => a.y - b2.y);
  for (const bl of blobs) {
    b.ellipse(bl.x, bl.y, bl.r, bl.r * 0.85, palette[2], (dx, dy) => {
      const n = hash2(Math.floor((bl.x + dx * bl.r) / 2), Math.floor((bl.y + dy * bl.r) / 2), variant);
      const light = -dx * 0.4 - dy * 0.8 + (n - 0.5) * 0.6;
      if (light > 0.75) return palette[5];
      if (light > 0.35) return palette[4];
      if (light > -0.1) return palette[3];
      if (light > -0.55) return palette[2];
      return palette[1];
    });
  }
  // 葉緣小凸點
  for (let i = 0; i < s * 3; i++) {
    const a = hash2(i, variant + 3) * Math.PI * 2;
    const x = cx + Math.cos(a) * s * 0.95, y = cy + Math.sin(a) * s * 0.78;
    b.set(x, y, palette[hash2(i, 5) > 0.5 ? 2 : 3]);
  }
  b.outline(OUTLINE);
  return { buf: b, ax: cx, ay: cy };
}

export function paintRock(r, variant = 0) {
  const px = Math.round(r * 16);
  const b = new PixelBuffer(px * 2 + 6, px * 2 + 4);
  const cx = px + 3, cy = px + 2;
  b.ellipse(cx, cy, px * 1.05, px * 0.8, STONE[2], (dx, dy) => {
    const n = hash2(Math.floor(dx * 4), Math.floor(dy * 4), variant);
    const l = -dx * 0.5 - dy * 0.9 + (n - 0.5) * 0.4;
    return l > 0.6 ? STONE[4] : l > 0.15 ? STONE[3] : l > -0.4 ? STONE[2] : STONE[1];
  });
  b.ellipse(cx - px * 0.3, cy - px * 0.45, px * 0.5, px * 0.22, MOSS[1], (dx) => (dx < 0 ? MOSS[2] : MOSS[1]));
  b.outline(OUTLINE);
  return { buf: b, ax: cx, ay: cy + Math.round(px * 0.6) };
}

/** 遺跡石柱（方形碰撞）。w/h 格。 */
export function paintPillar(wUnits, hUnits, variant = 0) {
  const w = Math.round(wUnits * 16), d = Math.round(hUnits * 16);
  const tall = 34 + Math.floor(hash2(variant, 2) * 10);
  const broken = hash2(variant, 4) > 0.5;
  const b = new PixelBuffer(w + 6, tall + d + 6);
  const x0 = 3, top = 3;
  // 立面
  for (let y = 0; y < tall; y++) {
    for (let x = 0; x < w; x++) {
      const brick = (Math.floor((y + (Math.floor(x / 8) % 2) * 4) / 8) + Math.floor(x / 8)) % 2;
      const edge = x === 0 || x === w - 1;
      const n = hash2(x, y, variant);
      let c = brick ? STONE[2] : mix(STONE[2], STONE[1], 0.35);
      if (x < w * 0.3) c = mix(c, STONE[3], 0.3);
      if (edge) c = STONE[1];
      if ((y + 1) % 8 === 0) c = STONE[1];
      if (n > 0.93) c = MOSS[1];
      if (broken && y < 6 && x > w * 0.5 + hash2(x, 1, variant) * 6) continue;
      b.set(x0 + x, top + d + y, c);
    }
  }
  // 頂面（受光）
  for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) {
    if (broken && x > w * 0.55) continue;
    b.set(x0 + x, top + y + (broken ? 2 : 0), hash2(x, y, variant + 1) > 0.8 ? MOSS[2] : y < 2 ? STONE[4] : STONE[3]);
  }
  // 底部苔蘚
  for (let x = 0; x < w; x++) if (hash2(x, 9, variant) > 0.4) b.set(x0 + x, top + d + tall - 1 - Math.floor(hash2(x, 3, variant) * 3), MOSS[Math.floor(hash2(x, 2, variant) * 3)]);
  b.outline(OUTLINE);
  return { buf: b, ax: x0, ay: top + d + tall, footW: w };
}

export function paintCampfireBase() {
  const b = new PixelBuffer(30, 18);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    b.ellipse(15 + Math.cos(a) * 10, 10 + Math.sin(a) * 5, 2.6, 2, STONE[2], (dx, dy) => (dy < 0 ? STONE[3] : STONE[1]));
  }
  b.line(8, 9, 22, 12, BARK[2], 2);
  b.line(9, 13, 21, 7, BARK[3], 2);
  b.ellipse(15, 10, 4, 2, "#3a1d12");
  b.outline(OUTLINE);
  return { buf: b, ax: 15, ay: 12 };
}

/** 林間祠：刻有符文的立石。 */
export function paintShrine() {
  const b = new PixelBuffer(28, 44);
  b.ellipse(14, 38, 12, 5, STONE[1], (dx, dy) => (dy < 0 ? STONE[2] : STONE[1]));
  for (let y = 6; y < 37; y++) {
    const half = 7 - Math.max(0, (12 - y) * 0.5);
    for (let x = Math.floor(14 - half); x <= Math.ceil(14 + half); x++) b.set(x, y, x < 11 ? STONE[3] : x > 17 ? STONE[1] : STONE[2]);
  }
  for (let y = 12; y < 32; y += 4) b.rect(12, y, 4, 2, "#2b3d48");
  b.outline(OUTLINE);
  return { buf: b, ax: 14, ay: 39, rune: { x: 14, y: 20 } };
}

export function paintBrazier() {
  const b = new PixelBuffer(20, 28);
  b.rect(9, 10, 2, 14, "#3a3430");
  b.line(5, 24, 9, 18, "#3a3430"); b.line(15, 24, 11, 18, "#3a3430");
  b.ellipse(10, 9, 7, 3, "#4d4540", (dx, dy) => (dy < 0 ? "#2a1a14" : "#5c524a"));
  b.outline(OUTLINE);
  return { buf: b, ax: 10, ay: 24 };
}

/** 斷枝（首領房邊緣的巨大斷裂枝幹）。 */
export function paintBrokenBough(r, variant = 0) {
  const w = Math.round(r * 16 * 2.4), h = Math.round(r * 16 * 2);
  const b = new PixelBuffer(w + 8, h + 8);
  const cx = (w + 8) / 2, base = h + 2;
  b.ellipse(cx, base - h * 0.35, w * 0.42, h * 0.38, BARK[2], (dx, dy) => (dx < -0.3 ? BARK[1] : dy < -0.5 ? BARK[3] : BARK[2]));
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + (i - 1.5) * 0.6;
    b.line(cx, base - h * 0.5, cx + Math.cos(a) * w * 0.55, base - h * 0.5 + Math.sin(a) * h * 0.5, BARK[1 + (i % 2)], 3);
  }
  b.ellipse(cx, base - h * 0.62, w * 0.18, h * 0.12, "#c79b63");
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(cx), ay: base };
}

/** 獎勵祭壇（清房後出現的精華台座）。 */
export function paintAltar() {
  const b = new PixelBuffer(26, 26);
  b.ellipse(13, 21, 11, 4.5, STONE[1], (dx, dy) => (dy < 0 ? STONE[2] : STONE[1]));
  b.rect(7, 12, 12, 9, STONE[2]);
  b.rect(7, 12, 4, 9, STONE[3]);
  b.rect(5, 10, 16, 3, STONE[3]);
  b.rect(5, 10, 16, 1, STONE[4]);
  b.outline(OUTLINE);
  return { buf: b, ax: 13, ay: 22 };
}

/** 稀有度的邊框色（地上物品、介面共用同一組）。 */
export const RARITY_COLOR = { common: "#c9d1c8", rare: "#5fb4ff", epic: "#c27cff", legendary: "#ffb347", unique: "#ff6a8a" };

/**
 * 地上物品（掉落物）：記憶（技能）＝圓形符石，精華＝多切面寶石。hue 取自內容資料的 icon.hue，rarity 決定外框色。
 * 原創小圖（14×16），錨點在底部中央；漂浮與光柱由 draw_world 負責。
 */
export function paintGroundItem(kind, hue = "#9fe8e0", rarity = "common") {
  const b = new PixelBuffer(14, 16);
  const rim = RARITY_COLOR[rarity] ?? RARITY_COLOR.common;
  const dark = mix(hue, "#05070a", 0.55), mid = hue, light = mix(hue, "#ffffff", 0.45), glint = mix(hue, "#ffffff", 0.85);
  if (kind === "skill") {
    b.ellipse(7, 8, 5.6, 5.6, mix(rim, "#05070a", 0.35));
    b.ellipse(7, 8, 4.4, 4.4, dark, (dx, dy) => (dx + dy < -0.6 ? light : dx + dy > 0.7 ? dark : mid));
    b.line(5, 8, 9, 8, glint); b.line(7, 6, 7, 10, glint); // 十字符紋
    b.set(5, 5, "#ffffff");
  } else {
    // 寶石：上半斜面亮、下半暗，中間一道光
    for (let y = 2; y <= 13; y++) {
      const half = y <= 6 ? (y - 2) * 1.2 + 1 : (13 - y) * 0.75 + 0.5;
      for (let x = Math.round(7 - half); x <= Math.round(7 + half); x++) b.set(x, y, y <= 6 ? (x < 7 ? light : mid) : x < 7 ? mid : dark);
    }
    b.line(4, 6, 10, 6, glint);
    b.set(6, 3, "#ffffff");
    for (const [x, y] of [[7, 1], [2, 6], [12, 6], [7, 14]]) b.set(x, y, rim);
  }
  b.outline(OUTLINE);
  return { buf: b, ax: 7, ay: 15 };
}

/** 祭壇上的晶核：記憶祭壇金色、精華祭壇青紫色。 */
export function paintShrineCore(type) {
  const b = new PixelBuffer(10, 12);
  const hue = type === "skill" ? "#ffd27a" : "#8fe8ff";
  b.ellipse(5, 6, 3.5, 4.6, mix(hue, "#05070a", 0.3), (dx, dy) => (dx + dy < -0.4 ? mix(hue, "#ffffff", 0.6) : hue));
  b.set(4, 3, "#ffffff");
  b.outline(OUTLINE);
  return { buf: b, ax: 5, ay: 11 };
}
