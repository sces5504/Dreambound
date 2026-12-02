// 程式繪製的角色像素圖（原創）：女武神與五種森林敵人。
// 每個 paintXxx(pose) 回傳 { buf: PixelBuffer, ax, ay }，ax/ay 是腳底錨點。
// 造型依規格包美術簡報的剪影與色盤設計（art/hero_briefs.json、forest_enemy_briefs.json）。
// 色盤可由素材清單覆寫（素材替換驗收用），所以每個函式都吃 palette 參數。

import { PixelBuffer, mix } from "../pixel.js";

const OUTLINE = "#0d1216";

export const HERO_PALETTE = { dark: "#233D46", mid: "#537D7F", light: "#D3E5DD", copper: "#C49863", skin: "#E6C2A0", skinShade: "#B88866", pants: "#2E3B40", boot: "#2A221E" };

/**
 * 女武神。pose: { facing: "down"|"up"|"side", walk: 0..3, moving, action: "idle"|"attack"|"dash"|"guard"|"cast"|"hurt", palette }
 * 32×40，錨點 (16, 37)。
 */
export function paintHero(pose) {
  const P = { ...HERO_PALETTE, ...(pose.palette ?? {}) };
  const b = new PixelBuffer(32, 40);
  const step = pose.moving ? [0, 1, 0, -1][pose.walk % 4] : 0;
  const bob = pose.moving && pose.walk % 2 === 1 ? -1 : 0;
  const crouch = pose.action === "attack" || pose.action === "cast" ? 1 : 0;
  const y0 = bob + crouch;
  const f = pose.facing;

  // 腿與靴
  const leg = (x, lift) => {
    b.rect(x, 29 + y0 - lift, 3, 6, P.pants);
    b.rect(x, 34 - lift, 3, 2, P.boot);
    b.set(x, 34 - lift, mix(P.boot, P.copper, 0.3));
  };
  if (f === "side") {
    leg(12 - step, step < 0 ? 1 : 0);
    leg(17 + step, step > 0 ? 1 : 0);
  } else {
    leg(12, step > 0 ? 1 : 0);
    leg(17, step < 0 ? 1 : 0);
  }

  // 披肩（偏一側的短披肩，移動時往後飄）
  const flutter = pose.moving ? 1 + (pose.walk % 2) : 0;
  if (f === "side") {
    for (let y = 18; y < 31 + flutter; y++) {
      const w = 3 + Math.floor((y - 18) / 4);
      for (let x = 0; x < w; x++) b.set(10 - x - (y > 26 ? flutter : 0), y + y0, x === 0 ? P.mid : P.dark);
    }
  } else if (f === "up") {
    for (let y = 18; y < 32; y++) for (let x = 10; x < 22; x++) b.set(x, y + y0, x < 13 || y > 29 ? mix(P.dark, OUTLINE, 0.25) : P.dark);
  }

  // 軀幹（青灰外衣＋銅扣腰帶）
  b.ellipse(16, 24 + y0, 5.5, 6, P.mid, (dx, dy) => (dy < -0.5 ? mix(P.mid, P.light, 0.25) : dx < -0.4 ? mix(P.mid, P.dark, 0.5) : P.mid));
  b.rect(11, 26 + y0, 10, 1, P.copper);
  b.set(16, 26 + y0, "#F1D49A");
  if (f !== "up") {
    b.rect(14, 19 + y0, 4, 2, P.light); // 領口
    if (f === "down") { b.set(13, 21 + y0, P.dark); b.set(18, 21 + y0, P.dark); }
  }
  if (f === "down") {
    // 正面看得到兩側的短披肩
    b.rect(10, 19 + y0, 2, 8, P.dark);
    b.rect(20, 19 + y0, 2, 6, P.dark);
  }

  // 頭
  const hx = f === "side" ? 16 : 16, hy = 14 + y0;
  b.ellipse(hx, hy, 4.5, 4.5, P.skin, (dx, dy) => (dx > 0.3 && f === "side" ? P.skinShade : P.skin));
  // 頭髮（深青，往後梳）
  if (f === "up") {
    b.ellipse(hx, hy, 4.6, 4.6, P.dark, (dx, dy) => (dy < -0.4 ? mix(P.dark, P.mid, 0.4) : P.dark));
  } else if (f === "side") {
    b.ellipse(hx - 1, hy - 1.5, 4.5, 3.5, P.dark, (dx, dy) => (dy < -0.5 ? mix(P.dark, P.mid, 0.45) : P.dark));
    b.rect(hx - 5, hy - 1, 3, 4, P.dark);
    b.set(hx + 2, hy, OUTLINE); // 眼
    b.set(hx + 3, hy + 2, P.skinShade);
  } else {
    b.ellipse(hx, hy - 2, 4.7, 3, P.dark, (dx, dy) => (dy < -0.3 ? mix(P.dark, P.mid, 0.45) : P.dark));
    b.set(hx - 4, hy, P.dark); b.set(hx + 4, hy, P.dark);
    b.set(hx - 2, hy + 1, OUTLINE); b.set(hx + 1, hy + 1, OUTLINE); // 眼
  }

  // 手臂（持刀手由畫面另外畫刀）
  if (f === "side") b.rect(18, 22 + y0, 2, 5, P.mid);
  else { b.rect(10, 22 + y0, 2, 4, P.mid); b.rect(20, 22 + y0, 2, 4, P.mid); }

  b.outline(OUTLINE);
  return { buf: b, ax: 16, ay: 37 };
}

export const ENEMY_PALETTES = {
  "enemy.bristlefoot": ["#303331", "#64624B", "#A57C54", "#E8B983"],
  "enemy.buttonback": ["#293735", "#557262", "#8C8C53", "#D6BD81"],
  "enemy.mossbladder": ["#323A38", "#55684B", "#89A863", "#DFDB99"],
  "enemy.burlmaul": ["#38352B", "#6B5136", "#A8774E", "#D5BE81"],
  "enemy.slatepincer": ["#2E3345", "#505771", "#898899", "#D7B876"],
  "enemy.riftcrown": ["#2B3037", "#594635", "#A36A45", "#FFD695"],
};

/** 棘足：肩高臀低的四足獸，背上三道倒刺、額前硬甲。36×26，錨點 (18,23)。 */
export function paintHound(pose, pal = ENEMY_PALETTES["enemy.bristlefoot"]) {
  const [d, m, l, h] = pal;
  const b = new PixelBuffer(36, 26);
  const t = pose.frame % 4;
  const low = pose.action === "windup" ? 2 : 0;
  const stretch = pose.action === "dash" ? 3 : 0;
  // 腿
  const legs = [[10, 0], [13, 2], [22, 2], [25, 0]];
  legs.forEach(([x, ph], i) => {
    const s = pose.moving || stretch ? [0, 1, 0, -1][(t + ph) % 4] : 0;
    b.rect(x + s - (i < 2 ? stretch : -stretch), 17, 2, 5, d);
  });
  // 身體（前高後低）
  b.ellipse(18, 14 + low * 0.5, 10 + stretch, 5, m, (dx, dy) => (dy < -0.3 ? mix(m, l, 0.35) : dy > 0.5 ? mix(m, d, 0.5) : m));
  // 倒刺
  for (let i = 0; i < 3; i++) {
    const x = 13 + i * 4;
    b.line(x, 10 + low * 0.5, x - 2, 5 + low * 0.5 + (i === 1 ? -1 : 0), l, 1);
    b.set(x - 2, 5 + low * 0.5 + (i === 1 ? -1 : 0), h);
  }
  // 頭與額甲
  const hx = 28 + stretch, hy = 13 + low;
  b.ellipse(hx, hy, 4.5, 3.5, m);
  b.ellipse(hx + 1, hy - 1.5, 4, 2.2, d, (dx, dy) => (dy < 0 ? mix(d, l, 0.5) : d));
  b.set(hx + 3, hy + 1, "#FFE9B0"); // 眼
  b.outline(OUTLINE);
  return { buf: pose.facingLeft ? b.flipped() : b, ax: 18, ay: 23, eye: { x: pose.facingLeft ? 36 - hx - 3 : hx + 3, y: hy + 1 } };
}

/** 鈕甲：貼地圓殼，三對短腳。24×18，錨點 (12,15)。 */
export function paintScarab(pose, pal = ENEMY_PALETTES["enemy.buttonback"]) {
  const [d, m, l, h] = pal;
  const b = new PixelBuffer(24, 18);
  const t = pose.frame % 4;
  for (let i = 0; i < 3; i++) {
    const s = pose.moving ? (t + i) % 2 : 0;
    b.rect(6 + i * 4 + s, 12, 1, 3, d);
    b.rect(7 + i * 4 - s, 4, 1, 2, d);
  }
  const open = pose.action === "windup" ? 1 : 0;
  b.ellipse(12, 9, 8, 5.5, m, (dx, dy) => (dy < -0.4 ? mix(m, l, 0.4) : dy > 0.5 ? mix(m, d, 0.4) : m));
  b.line(12, 4, 12, 13, mix(m, d, 0.6)); // 殼縫
  b.set(9, 6, h); b.set(15, 6, h); // 青銅扣
  b.rect(18, 8 - open, 3, 3 + open * 2, d); // 前方開口
  b.set(20, 9, "#E9F2B0");
  b.outline(OUTLINE);
  return { buf: pose.facingLeft ? b.flipped() : b, ax: 12, ay: 15, eye: { x: pose.facingLeft ? 3 : 20, y: 9 } };
}

/** 苔囊：大水囊立在多足身體上，前方細管。30×32，錨點 (15,29)。 */
export function paintSpitter(pose, pal = ENEMY_PALETTES["enemy.mossbladder"]) {
  const [d, m, l, h] = pal;
  const b = new PixelBuffer(30, 32);
  const t = pose.frame % 4;
  const squeeze = pose.action === "windup" ? 1.5 : 0;
  for (let i = 0; i < 4; i++) {
    const s = pose.moving ? [0, 1, 0, -1][(t + i) % 4] : 0;
    b.line(9 + i * 4, 23, 7 + i * 5 + s, 28, d);
  }
  b.ellipse(15, 22, 7, 3.5, d, (dx, dy) => (dy < 0 ? mix(d, m, 0.4) : d));
  // 半透明水囊（中心較亮，蓄力時收縮）
  b.ellipse(13, 13, 7 - squeeze, 8 - squeeze * 0.5, l, (dx, dy) => {
    const r = Math.hypot(dx + 0.25, dy + 0.3);
    return r < 0.45 ? h : r < 0.8 ? l : m;
  });
  b.set(10, 9, "#F6F7D0"); b.set(11, 8, "#F6F7D0");
  // 前管
  b.rect(20, 18, 6 + squeeze, 2, m);
  b.set(25 + squeeze, 18, h);
  b.outline(OUTLINE);
  return { buf: pose.facingLeft ? b.flipped() : b, ax: 15, ay: 29, glow: { x: pose.facingLeft ? 17 : 13, y: 13, r: 7 } };
}

/** 磐鉗：斜楔形岩甲，前足成雙大鉗，後足長而低（跳躍前收在甲下）。40×30，錨點 (20,26)。 */
export function paintSlatepincer(pose, pal = ENEMY_PALETTES["enemy.slatepincer"]) {
  const [d, m, l, h] = pal;
  const b = new PixelBuffer(40, 30);
  const t = pose.frame % 4;
  const tuck = pose.action === "windup" ? 2 : 0;
  // 後足（長而低）
  for (let i = 0; i < 3; i++) {
    const s = pose.moving ? [0, 1, 0, -1][(t + i) % 4] : 0;
    b.line(14 - i * 3, 18, 6 - i * 3 + s + tuck * 2, 25, d, 1);
    b.line(20 + i * 2, 19, 22 + i * 3 - s - tuck, 26, d, 1);
  }
  // 楔形岩甲
  for (let y = 6; y < 21; y++) {
    const half = Math.round((y - 4) * 0.9);
    for (let x = 20 - half; x <= 20 + half; x++) {
      const top = y < 11;
      b.set(x, y, x < 20 - half + 2 ? mix(m, d, 0.5) : top ? mix(m, l, 0.35) : m);
    }
  }
  b.line(13, 12, 27, 12, d); b.set(17, 9, h); b.set(23, 10, h); b.set(20, 15, h); // 礦物斑
  // 雙大鉗（攻擊前張開）
  const open = pose.action === "windup" ? 2 : 0;
  for (const side of [-1, 1]) {
    const bx = 20 + side * 9;
    b.line(20 + side * 4, 19, bx, 22, m, 2);
    b.ellipse(bx + side * 1, 24, 3, 2.5, l);
    b.line(bx + side * 2, 24 - open, bx + side * 4, 21 - open, h, 1);
  }
  b.set(18, 18, "#FFE9B0"); b.set(22, 18, "#FFE9B0"); // 眼
  b.outline(OUTLINE);
  return { buf: pose.facingLeft ? b.flipped() : b, ax: 20, ay: 26, eye: { x: 22, y: 18 } };
}

/** 榆槌：直立結瘤木身，一臂為下垂木槌，粗根足。44×52，錨點 (22,48)。 */
export function paintBurlmaul(pose, pal = ENEMY_PALETTES["enemy.burlmaul"]) {
  const [d, m, l, h] = pal;
  const b = new PixelBuffer(44, 52);
  const raise = pose.action === "charge" ? 1 : 0;
  const swing = pose.action === "windup" ? 1 : 0;
  const t = pose.frame % 4;
  // 根足
  for (let i = 0; i < 4; i++) {
    const s = pose.moving && (t + i) % 2 ? 1 : 0;
    b.line(14 + i * 5, 42, 12 + i * 6, 48 - s, d, 2);
  }
  // 木身
  b.ellipse(22, 30, 9, 14, m, (dx, dy) => {
    const n = Math.sin(dy * 9 + dx * 3);
    return dx < -0.45 ? mix(m, d, 0.55) : n > 0.7 ? mix(m, l, 0.4) : dy < -0.6 ? mix(m, l, 0.25) : m;
  });
  // 樹瘤
  b.ellipse(17, 25, 2, 2, l); b.ellipse(26, 36, 2.5, 2, mix(m, d, 0.4));
  // 胸前木縫（蓄力時亮，亮光另畫在發光層）
  b.line(22, 22, 21, 33, raise ? h : d, 1);
  // 木槌手臂
  if (raise) {
    b.line(30, 22, 34, 6, m, 3);
    b.ellipse(34, 6, 5, 4, l, (dx, dy) => (dy < 0 ? mix(l, h, 0.3) : l));
    b.line(14, 22, 10, 8, m, 3);
  } else {
    const ax = swing ? 38 : 33, ay = swing ? 30 : 40;
    b.line(30, 22, ax, ay, m, 3);
    b.ellipse(ax, ay + 2, 4.5, 5, l, (dx, dy) => (dx < -0.3 ? mix(l, m, 0.5) : l));
    b.rect(12, 24, 3, 7, m); // 短臂
  }
  // 頭部的細枝
  b.line(19, 16, 16, 9, d); b.line(25, 16, 28, 10, d);
  b.set(20, 20, h); b.set(24, 20, h); // 眼
  b.outline(OUTLINE);
  return { buf: pose.facingLeft ? b.flipped() : b, ax: 22, ay: 48, crack: { x: 22, y: 27 } };
}

/** 裂冠（首領）：高大木石甲獸，頭頂一對斷裂枝冠，雙臂不對稱，開裂樹脂發光。96×96，錨點 (48,88)。 */
export function paintRiftcrown(pose, pal = ENEMY_PALETTES["enemy.riftcrown"]) {
  const [d, m, l, h] = pal;
  const b = new PixelBuffer(96, 96);
  const t = pose.frame % 4;
  const crouch = pose.action === "charge" || pose.action === "windup" ? 3 : 0;
  const y = (v) => v + crouch;
  // 腳
  for (const [x, ph] of [[36, 0], [58, 2]]) {
    const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0;
    b.ellipse(x + s, 84, 7, 4, d, (dx, dy) => (dy < 0 ? mix(d, m, 0.4) : d));
    b.rect(x - 4 + s, y(66), 8, 17, d);
  }
  // 軀幹（黑岩＋樹皮）
  b.ellipse(48, y(52), 22, 20, m, (dx, dy) => {
    const crack = Math.abs(Math.sin(dx * 7 + dy * 3)) < 0.08;
    return crack ? d : dx < -0.5 ? mix(m, d, 0.55) : dy < -0.5 ? mix(m, l, 0.35) : m;
  });
  b.ellipse(48, y(42), 17, 10, d, (dx, dy) => (dy < -0.3 ? mix(d, "#4a525c", 0.6) : d)); // 胸甲
  // 開裂樹脂（發光層另畫）
  b.line(41, y(40), 46, y(52), l); b.line(55, y(38), 51, y(50), l); b.line(48, y(56), 44, y(64), l);
  // 不對稱雙臂
  b.line(28, y(44), 16, y(64), m, 6);
  b.ellipse(15, y(67), 7, 6, d, (dx, dy) => (dy < -0.2 ? mix(d, m, 0.5) : d));
  b.line(68, y(44), 76, y(58), m, 5);
  b.ellipse(77, y(60), 5, 5, m);
  // 頭與斷裂枝冠
  b.ellipse(48, y(28), 9, 8, d, (dx, dy) => (dy < -0.3 ? mix(d, m, 0.5) : d));
  b.set(44, y(29), h); b.set(52, y(29), h); b.set(45, y(29), h); b.set(51, y(29), h);
  const antler = (sx, dir) => {
    b.line(sx, y(22), sx + dir * 10, y(8), l, 3);
    b.line(sx + dir * 6, y(14), sx + dir * 15, y(13), l, 2);
    b.line(sx + dir * 10, y(8), sx + dir * 12, y(2), mix(l, h, 0.3), 2);
    b.line(sx + dir * 11, y(5), sx + dir * 17, y(4), l, 1); // 斷口
  };
  antler(42, -1);
  antler(54, 1);
  b.outline(OUTLINE);
  return { buf: pose.facingLeft ? b.flipped() : b, ax: 48, ay: 88, cracks: [[44, y(46)], [53, y(44)], [46, y(60)]], crownY: y(6) };
}
