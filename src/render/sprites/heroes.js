// 可玩角色的程式像素圖（原創）：一個通用人形繪製器＋每位角色的「外觀」資料。
// 外觀依規格包 art/hero_briefs.json 的剪影、材質、色盤設計（九位角色）。
// paintHeroFigure(pose, look) 回傳 { buf, ax, ay }；武器由畫面依 look.weapon 另外畫（會跟著瞄準轉，hero_weapon.js）。

import { PixelBuffer, mix } from "../pixel.js";

const OUTLINE = "#0d1216";

/**
 * look 欄位：
 *   palette { dark, mid, light, accent, skin, skinShade, pants, boot }
 *   build   "normal" | "slim" | "broad" | "small"
 *   cape    "shoulder"（偏一側短披肩）| "cloak"（低斜肩斗篷）| "robe"（寬領厚袍）| "cloth"（垂布）| "leafskirt" | "tabard"（兩片下擺）| "none"
 *   head    "hair" | "hood" | "helm"
 *   accessory "none" | "book"（背後懸浮書）| "ring"（背後不閉合彎環）| "wings"（前臂薄金屬翼）| "tail"（短尾）| "bandolier"（斜背彈藥袋）
 *   weapon  "saber" | "staff" | "forkStaff" | "gun" | "maul" | "shortBlade" | "ringStaff" | "focus"（手中聚光）| "book"
 */
export const HERO_LOOKS = {
  "hero.0001": { build: "slim", cape: "cloth", head: "hair", accessory: "wings", weapon: "focus", palette: { dark: "#45414B", mid: "#E9E0C4", light: "#F6F0DE", accent: "#B78044", glow: "#92CDBA" } },
  "hero.0002": { build: "normal", cape: "cloak", head: "hood", accessory: "book", weapon: "book", palette: { dark: "#292747", mid: "#66649A", light: "#D2E0EC", accent: "#D5BA87", glow: "#D5BA87" } },
  "hero.0003": { build: "broad", cape: "robe", head: "hood", accessory: "none", weapon: "forkStaff", palette: { dark: "#283944", mid: "#516578", light: "#E6F9F6", accent: "#A8CDD4", glow: "#A8CDD4" } },
  "hero.0004": { build: "slim", cape: "cloth", head: "helm", accessory: "none", weapon: "shortBlade", palette: { dark: "#322C34", mid: "#795249", light: "#B4A2B8", accent: "#AB7460", glow: "#B4A2B8" } },
  "hero.0005": { build: "normal", cape: "none", head: "hair", accessory: "bandolier", weapon: "gun", palette: { dark: "#323835", mid: "#66634A", light: "#E4A35E", accent: "#B08F60", glow: "#E4A35E" } },
  "hero.0006": { build: "normal", cape: "shoulder", head: "hair", accessory: "none", weapon: "saber", palette: { dark: "#233D46", mid: "#537D7F", light: "#D3E5DD", accent: "#C49863", glow: "#BFFAF0" } },
  "hero.0007": { build: "small", cape: "leafskirt", head: "hair", accessory: "none", weapon: "ringStaff", palette: { dark: "#31453C", mid: "#6B8D60", light: "#F4DAAC", accent: "#B4C493", glow: "#B4C493" } },
  "hero.0008": { build: "broad", cape: "tabard", head: "helm", accessory: "none", weapon: "maul", palette: { dark: "#3B3033", mid: "#78493B", light: "#F2BF78", accent: "#CB8755", glow: "#F2BF78" } },
  "hero.0009": { build: "small", cape: "tabard", head: "hair", accessory: "ring", weapon: "focus", palette: { dark: "#232842", mid: "#6D547D", light: "#EFE1B9", accent: "#D3918C", glow: "#EFE1B9" } },
};

const BASE = { skin: "#E6C2A0", skinShade: "#B88866", pants: "#2E3B40", boot: "#2A221E" };
const BUILD = {
  normal: { bodyW: 5.5, bodyH: 6, headR: 4.5, legH: 6, top: 0 },
  slim: { bodyW: 4.6, bodyH: 6.4, headR: 4.2, legH: 7, top: -1 },
  broad: { bodyW: 6.8, bodyH: 6.2, headR: 4.6, legH: 5, top: 0 },
  small: { bodyW: 4.8, bodyH: 5, headR: 4.6, legH: 5, top: 3 },
};

/**
 * pose: { facing: "down"|"up"|"side", walk: 0..3, moving, action }
 * 32×40，錨點 (16, 37)。
 */
export function paintHeroFigure(pose, look) {
  const P = { ...BASE, ...look.palette, ...(pose.palette ?? {}) };
  if (pose.palette?.copper) P.accent = pose.palette.copper; // 相容舊色盤鍵名
  const B = BUILD[look.build] ?? BUILD.normal;
  const b = new PixelBuffer(32, 40);
  const step = pose.moving ? [0, 1, 0, -1][pose.walk % 4] : 0;
  const bob = pose.moving && pose.walk % 2 === 1 ? -1 : 0;
  const crouch = pose.action === "attack" || pose.action === "cast" ? 1 : 0;
  const y0 = bob + crouch + B.top;
  const f = pose.facing;
  const cx = 16;

  // 背後的附屬物（畫在身體後面）
  if (look.accessory === "ring" && f !== "up") {
    for (let a = 0.5; a < Math.PI * 2 - 0.5; a += 0.08) b.set(cx + Math.cos(a + Math.PI / 2) * 9, 17 + y0 + Math.sin(a + Math.PI / 2) * 9, P.light);
  }
  if (look.accessory === "book") {
    const bx = f === "side" ? 6 : f === "up" ? 12 : 22, by = 12 + y0 + (pose.walk % 2);
    b.rect(bx, by, 8, 6, P.dark); b.rect(bx, by, 4, 6, P.light); b.rect(bx + 4, by, 4, 6, mix(P.light, P.mid, 0.4));
    b.line(bx + 4, by, bx + 4, by + 5, P.accent);
    b.line(bx + 2, by + 6, bx - 1, by + 10, P.accent); b.line(bx + 6, by + 6, bx + 9, by + 10, P.accent); // 書帶
  }
  if (look.accessory === "tail") b.line(cx - 4, 33 + y0, cx - 10, 35, P.mid, 2);

  // 腿
  const legTop = 37 - B.legH - 2;
  const leg = (x, lift) => {
    b.rect(x, legTop + y0 - lift, 3, B.legH, P.pants);
    b.rect(x, 35 - lift, 3, 2, P.boot);
  };
  if (look.cape !== "robe" && look.cape !== "leafskirt") {
    if (f === "side") { leg(12 - step, step < 0 ? 1 : 0); leg(17 + step, step > 0 ? 1 : 0); }
    else { leg(12, step > 0 ? 1 : 0); leg(17, step < 0 ? 1 : 0); }
  } else {
    // 長袍／葉裙下只露出腳
    b.rect(12 - (f === "side" ? step : 0), 35, 3, 2, P.boot); b.rect(17 + (f === "side" ? step : 0), 35, 3, 2, P.boot);
  }

  const bodyCy = legTop - B.bodyH + 3 + y0;
  const flutter = pose.moving ? 1 + (pose.walk % 2) : 0;

  // 披風類（身體後方）
  if (look.cape === "shoulder" && f === "side") {
    for (let y = bodyCy - 6; y < bodyCy + 7 + flutter; y++) {
      const w = 3 + Math.floor((y - bodyCy + 6) / 4);
      for (let x = 0; x < w; x++) b.set(10 - x - (y > bodyCy + 2 ? flutter : 0), y, x === 0 ? P.mid : P.dark);
    }
  }
  if (look.cape === "cloak") {
    for (let y = bodyCy - 6; y < 36; y++) {
      const t = (y - bodyCy + 6) / (36 - bodyCy + 6);
      const half = 5 + t * 5;
      const off = f === "side" ? -2 - t * flutter * 2 : 0;
      for (let x = Math.floor(cx - half + off); x <= Math.ceil(cx + half + off); x++) b.set(x, y, x < cx - half * 0.4 + off ? mix(P.dark, OUTLINE, 0.25) : P.dark);
    }
  }
  if (look.cape === "up-cloak" || (f === "up" && ["shoulder", "cloth"].includes(look.cape))) {
    for (let y = bodyCy - 6; y < bodyCy + 8; y++) for (let x = 10; x < 22; x++) b.set(x, y, P.dark);
  }

  // 軀幹
  const bw = B.bodyW, bh = B.bodyH;
  if (look.cape === "robe" || look.cape === "leafskirt") {
    // 梯形長袍／三層葉裙
    for (let y = bodyCy - bh; y < 36; y++) {
      const t = (y - (bodyCy - bh)) / (36 - (bodyCy - bh));
      const half = bw + t * (look.cape === "robe" ? 3 : 4);
      for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
        let c = x < cx - half * 0.5 ? mix(P.mid, P.dark, 0.5) : P.mid;
        if (look.cape === "leafskirt" && y > bodyCy && (y - bodyCy) % 4 === 0) c = P.accent;
        if (look.cape === "leafskirt" && y > bodyCy && (x + y) % 5 === 0) c = mix(P.mid, P.light, 0.2);
        b.set(x, y, c);
      }
    }
    if (look.cape === "robe") { b.rect(cx - bw - 1, bodyCy - bh, bw * 2 + 3, 3, P.dark); b.rect(cx - 2, bodyCy - bh + 3, 4, 10, P.accent); }
  } else {
    b.ellipse(cx, bodyCy, bw, bh, P.mid, (dx, dy) => (dy < -0.5 ? mix(P.mid, P.light, 0.25) : dx < -0.4 ? mix(P.mid, P.dark, 0.5) : P.mid));
    b.rect(cx - Math.round(bw), bodyCy + 2, Math.round(bw * 2), 1, P.accent); // 腰帶
    if (look.cape === "tabard") { b.rect(cx - 4, bodyCy + 3, 3, 6, P.dark); b.rect(cx + 1, bodyCy + 3, 3, 6, P.dark); }
    if (look.cape === "cloth" && f !== "up") { b.rect(cx + (f === "side" ? -6 : 3), bodyCy - 5, 3, 11, P.dark); b.set(cx + (f === "side" ? -6 : 3), bodyCy + 6, P.accent); }
    if (look.cape === "shoulder" && f === "down") { b.rect(cx - 6, bodyCy - 5, 2, 8, P.dark); b.rect(cx + 4, bodyCy - 5, 2, 6, P.dark); }
  }
  if (look.accessory === "bandolier" && f !== "up") { b.line(cx - 4, bodyCy - 5, cx + 4, bodyCy + 3, P.accent, 1); for (let i = 0; i < 3; i++) b.set(cx - 2 + i * 2, bodyCy - 3 + i * 2, P.light); }
  if (f !== "up" && look.cape !== "robe") b.rect(cx - 2, bodyCy - bh + 1, 4, 2, P.light); // 領口

  // 手臂與金屬翼
  if (f === "side") b.rect(cx + 2, bodyCy - 2, 2, 5, P.mid);
  else { b.rect(cx - bw - 1, bodyCy - 2, 2, 4, P.mid); b.rect(cx + bw - 1, bodyCy - 2, 2, 4, P.mid); }
  if (look.accessory === "wings") {
    for (const side of f === "side" ? [1] : [-1, 1]) {
      for (let a = 0; a < 1.6; a += 0.1) b.set(cx + side * (bw + 1 + Math.sin(a) * 4), bodyCy + 2 - a * 4, a > 1.2 ? P.light : P.accent);
    }
  }

  // 頭
  const hy = bodyCy - bh - B.headR + 1;
  const hr = B.headR;
  b.ellipse(cx, hy, hr, hr, P.skin, (dx) => (dx > 0.3 && f === "side" ? P.skinShade : P.skin));
  if (look.head === "hood") {
    b.ellipse(cx, hy - 0.5, hr + 0.8, hr + 0.6, P.dark, (dx, dy) => (f !== "up" && dy > -0.1 && Math.abs(dx) < 0.55 ? P.skin : dy < -0.4 ? mix(P.dark, P.mid, 0.4) : P.dark));
    if (f !== "up") { b.set(cx - 2 + (f === "side" ? 2 : 0), hy + 1, OUTLINE); if (f !== "side") b.set(cx + 1, hy + 1, OUTLINE); }
  } else if (look.head === "helm") {
    b.ellipse(cx, hy - 0.5, hr + 0.4, hr, mix(P.dark, P.light, 0.25), (dx, dy) => (dy < -0.3 ? mix(P.dark, P.light, 0.45) : mix(P.dark, P.light, 0.2)));
    if (f !== "up") b.rect(cx - 3 + (f === "side" ? 2 : 0), hy, f === "side" ? 3 : 6, 1, P.glow);
  } else {
    if (f === "up") b.ellipse(cx, hy, hr + 0.1, hr + 0.1, P.dark, (dx, dy) => (dy < -0.4 ? mix(P.dark, P.mid, 0.4) : P.dark));
    else if (f === "side") {
      b.ellipse(cx - 1, hy - 1.5, hr, hr - 1, P.dark, (dx, dy) => (dy < -0.5 ? mix(P.dark, P.mid, 0.45) : P.dark));
      b.rect(cx - hr - 1, hy - 1, 3, 4, P.dark);
      b.set(cx + 2, hy, OUTLINE);
    } else {
      b.ellipse(cx, hy - 2, hr + 0.2, hr - 1.5, P.dark, (dx, dy) => (dy < -0.3 ? mix(P.dark, P.mid, 0.45) : P.dark));
      b.set(cx - hr, hy, P.dark); b.set(cx + hr, hy, P.dark);
      b.set(cx - 2, hy + 1, OUTLINE); b.set(cx + 1, hy + 1, OUTLINE);
    }
  }

  b.outline(OUTLINE);
  return { buf: b, ax: 16, ay: 37, handY: bodyCy - 1 };
}
