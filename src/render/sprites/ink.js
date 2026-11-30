// 靛痕庭（墨域）敵人與首領的程式像素圖（原創）。造型依規格包 portable/art/ink_boss_briefs.json 的剪影與色盤。
// 每個 paintXxx(pose) 回傳 { buf, ax, ay, lights }：ax/ay 是腳底錨點，lights＝發光點（draw_world 疊在發光層）。
// 呼叫者：render/draw_world.js（PAINTERS 表）；素材清單 content/assets.js 綁定 contentId → 繪製器。

import { PixelBuffer, mix } from "../pixel.js";

const OUTLINE = "#0b0a14";

export const INK_PALETTES = {
  "enemy.hangblade": ["#1c1a33", "#3b3866", "#8f8acb", "#ece8ff"],
  "enemy.rentsleeve": ["#17151f", "#2f2b45", "#6a5fa8", "#d8d0ff"],
  "enemy.hookspear": ["#181c26", "#2e3a4a", "#5f6f8c", "#c8d6ea"],
  "enemy.inkeave": ["#1a1724", "#3a2f4a", "#7a5f8f", "#e2c8ef"],
  "enemy.emberhorn": ["#1d1416", "#43292a", "#8a4a36", "#ffb46a"],
  "enemy.flintseal": ["#28242C", "#543739", "#B3724D", "#F2BF73", "#FFF1CD"],
  "enemy.foldedge": ["#202735", "#344652", "#5C5689", "#A49FCA", "#DDE6ED"],
};

const bob = (pose, amp = 1) => (pose.moving ? [0, -amp, 0, amp][pose.frame % 4] : [0, 0, -1, -1][pose.frame % 4]);
const done = (b, pose, ax, ay, extra = {}) => { b.outline(OUTLINE); return { buf: pose.facingLeft ? b.flipped() : b, ax, ay, ...extra }; };

/** 懸刃侍：浮在空中的墨刃，刀柄纏著飄動的墨穗。24×34，錨點 (12,32)。 */
export function paintHangblade(pose, pal = INK_PALETTES["enemy.hangblade"]) {
  const [d, m, l, h] = pal;
  const b = new PixelBuffer(24, 34);
  const y0 = 4 + bob(pose, 1) + (pose.action === "windup" ? -2 : 0);
  const tilt = pose.action === "dash" ? 3 : 0;
  // 刀身（斜放，刃口亮）
  for (let i = 0; i < 18; i++) {
    const x = 12 + Math.round((i - 9) * 0.15) + (i > 12 ? tilt : 0), y = y0 + 4 + i;
    b.set(x - 1, y, m); b.set(x, y, l); b.set(x + 1, y, i < 16 ? h : l);
  }
  b.rect(8, y0 + 2, 9, 2, d); // 護手
  b.rect(11, y0 - 2, 3, 4, m); // 柄
  // 墨穗
  const sway = [0, 1, 2, 1][pose.frame % 4];
  b.line(12, y0 - 2, 8 - sway, y0 + 6, d, 1); b.line(12, y0 - 2, 6 - sway, y0 + 3, m, 1);
  return done(b, pose, 12, 32, { lights: [{ x: 13, y: y0 + 12, r: 3, c: [190, 180, 255] }] });
}

/** 裂袖刀影：瘦長的鬼影劍士，袖口破成墨條，雙手反握短刀。28×40，錨點 (14,38)。 */
export function paintRentsleeve(pose, pal = INK_PALETTES["enemy.rentsleeve"]) {
  const [d, m, l, h] = pal;
  const b = new PixelBuffer(28, 40);
  const t = pose.frame % 4, y = bob(pose);
  const wind = pose.action === "windup" ? 2 : 0;
  // 下擺（像墨一樣散開，沒有腳）
  for (let i = 0; i < 9; i++) b.line(14 - 5 + i, 26 + y, 14 - 6 + i + [0, 1, 0, -1][(t + i) % 4], 37, i % 3 === 0 ? d : m, 1);
  b.ellipse(14, 22 + y, 5, 7, m, (dx, dy) => (dx < -0.4 ? mix(m, d, 0.5) : dy < -0.5 ? mix(m, l, 0.3) : m));
  // 破袖（雙臂往外甩）
  for (const s of [-1, 1]) {
    b.line(14 + s * 4, 18 + y, 14 + s * (9 + wind), 24 + y, m, 2);
    b.line(14 + s * (9 + wind), 24 + y, 14 + s * (10 + wind), 30 + y, d, 1);
    b.line(14 + s * (9 + wind), 23 + y, 14 + s * (13 + wind), 19 + y, h, 1); // 刀
  }
  b.ellipse(14, 11 + y, 4, 4, d);
  b.set(13, 11 + y, h); b.set(15, 11 + y, h); // 空洞的眼
  b.line(10, 8 + y, 18, 8 + y, l, 1); // 頭巾
  return done(b, pose, 14, 38, { lights: [{ x: 14, y: 11 + y, r: 2, c: [200, 180, 255] }] });
}

/** 鉤矛巡影：披甲的巡影，手持比身體長的鉤矛。36×42，錨點 (16,40)。 */
export function paintHookspear(pose, pal = INK_PALETTES["enemy.hookspear"]) {
  const [d, m, l, h] = pal;
  const b = new PixelBuffer(36, 42);
  const t = pose.frame % 4, y = bob(pose);
  for (const [x, ph] of [[13, 0], [19, 2]]) { const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0; b.rect(x - 1 + s, 30, 3, 9, d); }
  b.ellipse(16, 24 + y, 6, 8, m, (dx, dy) => (dx < -0.4 ? mix(m, d, 0.55) : dy < -0.4 ? mix(m, l, 0.35) : m));
  b.rect(10, 19 + y, 12, 2, l); // 肩甲
  b.ellipse(16, 12 + y, 4, 4, d);
  b.line(12, 10 + y, 16, 6 + y, m, 2); b.line(20, 10 + y, 16, 6 + y, m, 2); // 尖盔
  b.set(15, 12 + y, h); b.set(17, 12 + y, h);
  // 鉤矛（蓄力時往後收）
  const back = pose.action === "windup" ? -4 : 0;
  b.line(4 + back, 34, 32 + back, 8 + y, mix(d, m, 0.5), 1);
  b.line(32 + back, 8 + y, 34 + back, 4 + y, h, 1); b.line(32 + back, 8 + y, 29 + back, 5 + y, l, 1); // 鉤
  return done(b, pose, 16, 40, { lights: [{ x: 33 + back, y: 6 + y, r: 2, c: [180, 200, 255] }] });
}

/** 墨簷哨：戴寬簷斗笠的弓手，長弓與飄帶。32×40，錨點 (15,38)。 */
export function paintInkeave(pose, pal = INK_PALETTES["enemy.inkeave"]) {
  const [d, m, l, h] = pal;
  const b = new PixelBuffer(32, 40);
  const t = pose.frame % 4, y = bob(pose);
  for (const [x, ph] of [[12, 0], [18, 2]]) { const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0; b.rect(x - 1 + s, 29, 3, 9, d); }
  b.ellipse(15, 23 + y, 6, 8, m, (dx, dy) => (dx < -0.4 ? mix(m, d, 0.5) : m));
  b.ellipse(15, 13 + y, 4, 4, d);
  b.ellipse(15, 9 + y, 10, 2.5, mix(d, m, 0.4)); // 斗笠
  b.line(6, 10 + y, 24, 10 + y, l, 1);
  b.set(14, 14 + y, h); b.set(16, 14 + y, h);
  // 弓（拉弓時張得更開）
  const draw = pose.action === "windup" || pose.action === "charge" ? 2 : 0;
  for (let i = -9; i <= 9; i++) b.set(24 + Math.round((1 - (i * i) / 81) * (3 + draw)), 22 + i + y, i % 4 === 0 ? l : m);
  b.line(24, 13 + y, 24 - draw, 22 + y, h, 1); b.line(24 - draw, 22 + y, 24, 31 + y, h, 1);
  b.line(9, 15 + y, 3, 22 + [0, 1, 2, 1][t], m, 1); // 飄帶
  return done(b, pose, 15, 38, { lights: [{ x: 24 - draw, y: 22 + y, r: 2, c: [230, 200, 255] }] });
}

/** 燼角伏獸：低伏的大型墨獸，頭頂燃燒的雙角，背上墨紋。72×56，錨點 (36,52)。 */
export function paintEmberhorn(pose, pal = INK_PALETTES["enemy.emberhorn"]) {
  const [d, m, l, h] = pal;
  const b = new PixelBuffer(72, 56);
  const t = pose.frame % 4;
  const crouch = pose.action === "windup" || pose.action === "charge" ? 3 : 0;
  for (const [x, ph] of [[20, 0], [30, 2], [44, 1], [54, 3]]) {
    const s = pose.moving ? [0, 2, 0, -2][(t + ph) % 4] : 0;
    b.rect(x - 3 + s, 40 + crouch, 6, 11 - crouch, d);
    b.rect(x - 4 + s, 49, 8, 3, mix(d, m, 0.3));
  }
  b.ellipse(36, 34 + crouch, 24, 12, m, (dx, dy) => {
    const stripe = Math.abs(Math.sin(dx * 9 + dy * 2)) < 0.12;
    return stripe ? d : dy < -0.4 ? mix(m, l, 0.3) : dx < -0.6 ? mix(m, d, 0.5) : m;
  });
  // 頭（前方）與燃角
  b.ellipse(60, 30 + crouch, 9, 8, m, (dx, dy) => (dy < -0.3 ? mix(m, l, 0.4) : m));
  b.set(63, 29 + crouch, h); b.set(64, 29 + crouch, h);
  b.line(66, 34 + crouch, 70, 36 + crouch, l, 2); // 獠牙
  const flick = [0, 1, 0, -1][t];
  for (const [sx, dx] of [[56, -1], [62, 1]]) {
    b.line(sx, 23 + crouch, sx + dx * 4, 12 + crouch, l, 2);
    b.line(sx + dx * 4, 12 + crouch, sx + dx * 3 + flick, 6 + crouch, h, 1);
  }
  b.line(12, 30 + crouch, 4, 24 + flick, m, 3); // 尾
  return done(b, pose, 36, 52, { lights: [{ x: 58, y: 10 + crouch, r: 4, c: [255, 160, 80] }, { x: 63, y: 29 + crouch, r: 2, c: [255, 200, 120] }] });
}

/** 燧紋守者（首領 A）：低重心寬肩，兩臂短厚的角形銅護具，右掌蓄力時發光。80×84，錨點 (40,80)。 */
export function paintFlintseal(pose, pal = INK_PALETTES["enemy.flintseal"]) {
  const [d, m, l, h, w] = pal;
  const b = new PixelBuffer(80, 84);
  const t = pose.frame % 4;
  const crouch = pose.action === "windup" || pose.action === "charge" ? 3 : 0;
  const yy = (v) => v + crouch;
  for (const [x, ph] of [[30, 0], [50, 2]]) {
    const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0;
    b.rect(x - 5 + s, yy(58), 10, 20 - crouch, d);
    b.ellipse(x + s, 78, 7, 3, mix(d, m, 0.3));
  }
  // 粗布下擺＋陶片胸甲
  b.ellipse(40, yy(56), 17, 9, mix(d, m, 0.4));
  b.ellipse(40, yy(44), 18, 15, m, (dx, dy) => {
    const shard = Math.abs(Math.sin(dx * 6) * Math.cos(dy * 5)) < 0.08;
    return shard ? d : dy < -0.5 ? mix(m, l, 0.35) : dx < -0.5 ? mix(m, d, 0.4) : m;
  });
  // 寬肩護臂（銅）
  for (const s of [-1, 1]) {
    b.ellipse(40 + s * 20, yy(34), 8, 6, l, (dx, dy) => (dy < -0.3 ? mix(l, h, 0.5) : l));
    b.line(40 + s * 22, yy(38), 40 + s * 24, yy(52), m, 6);
    b.ellipse(40 + s * 24, yy(55), 6, 5, l);
    b.line(40 + s * 27, yy(30), 40 + s * 31, yy(24), h, 2); // 角形護具
  }
  b.ellipse(40, yy(24), 7, 7, d, (dx, dy) => (dy < -0.4 ? mix(d, m, 0.5) : d));
  b.rect(35, yy(23), 10, 2, l); // 面甲縫
  b.set(38, yy(23), w); b.set(42, yy(23), w);
  const lit = pose.action === "windup" || pose.action === "charge";
  return done(b, pose, 40, 80, { lights: [{ x: 64, y: yy(55), r: lit ? 6 : 3, c: [255, 210, 130] }, { x: 40, y: yy(23), r: 2, c: [255, 230, 180] }] });
}

/** 折鋒游衛（首領 B）：高瘦斜身，單側肩甲與細長披擺，一手持冷銀尖刃。64×92，錨點 (32,88)。 */
export function paintFoldedge(pose, pal = INK_PALETTES["enemy.foldedge"]) {
  const [d, m, l, h, w] = pal;
  const b = new PixelBuffer(64, 92);
  const t = pose.frame % 4;
  const lean = pose.action === "windup" ? 3 : pose.action === "dash" ? 5 : 1;
  // 披擺後層
  const sway = [0, 1, 2, 1][t];
  b.line(28, 40, 18 - sway, 84, d, 4); b.line(30, 40, 24 - sway, 86, mix(d, l, 0.3), 2);
  for (const [x, ph] of [[28, 0], [36, 2]]) {
    const s = pose.moving ? [0, 2, 0, -2][(t + ph) % 4] : 0;
    b.line(x, 58, x + s, 86, d, 3);
  }
  b.ellipse(32 + lean, 46, 9, 15, m, (dx, dy) => (dx < -0.4 ? mix(m, d, 0.55) : dy < -0.5 ? mix(m, l, 0.3) : m));
  b.ellipse(26 + lean, 34, 8, 5, l, (dx, dy) => (dy < -0.3 ? mix(l, h, 0.5) : l)); // 單側肩甲
  b.set(31 + lean, 46, h); b.set(33 + lean, 50, h); // 琺瑯扣
  b.ellipse(33 + lean, 24, 5, 6, d);
  b.line(29 + lean, 22, 37 + lean, 20, h, 1); // 面罩
  b.set(35 + lean, 23, w);
  // 尖刃（冷銀，蓄力時舉高）
  const up = pose.action === "windup" ? -8 : 0;
  b.line(38 + lean, 44, 46 + lean, 52 + up, m, 2);
  b.line(46 + lean, 52 + up, 60, 36 + up, w, 1); b.line(46 + lean, 53 + up, 61, 38 + up, h, 1);
  return done(b, pose, 32, 88, { lights: [{ x: 56, y: 40 + up, r: 3, c: [210, 220, 255] }, { x: 35 + lean, y: 23, r: 2, c: [200, 190, 255] }] });
}
