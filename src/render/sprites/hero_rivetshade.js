// 鉚影（hero.rivetshade）的新風格外觀：正面、側面照使用者選定的樣板 A 原樣；背面後補。造型照角色圖（hero_references/hero.rivetshade.png）。
// 灰狼、帶耳尖的黑兜帽（紅內襯）、紅眼、鐵甲與暗紅腰帶、鋸齒黑披風、灰白大尾、細長單刃刀。站姿要直（使用者回饋：側面不能像微蹲）。
// 呼叫者：hero_styled.js 的登錄表。共用畫法：hero_kit.js。
import { ik2, lerp, by, zig } from "./style_kit.js";
import { DARK, eyes, sword, arm, frame, hang, done } from "./hero_kit.js";

const R = { fur: "#80838c", furLight: "#c9cad0", cloak: "#2a2530", red: "#a8222c", iron: "#5c616c", brass: "#c9973e", eye: "#ff4646", lining: "#6a1720", leather: "#5b3a2a", blade: "#cfd4da", hilt: "#b02a30" };
const R_SWORD = { blade: R.blade, guard: R.brass, hilt: R.hilt, curve: 0.5 };

export function paintRivetshade(pose) {
  const f = frame(pose);
  return pose.facing === "side" ? rivetshadeSide(f) : pose.facing === "up" ? rivetshadeBack(f) : rivetshadeFront(f);
}

function rivetshadeFront(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, sh, hh, fl, lag } = f;
  // 灰白大尾（背後、低擺）
  s.part(() => {
    const tx = cx - hh - 5.5 + lag * 0.9, ty = lerp(hp, hem, 0.68);
    s.limb(cx - 1, hp + 1, tx, ty, 3, 5.5, R.fur);
    s.blob(tx - 0.5, ty + 2.5, 2.8, 3.2, R.furLight, 0.2);
  });
  // 黑披風（背後）：底下先墊一層紅，鋸齒尖端會露出紅色內襯
  const capeBack = (drop, color) => s.poly([[cx - sh - 1, sy], [cx + sh + 1, sy], ...zig(cx + sh + fl * 0.8 + lag, cx - sh - fl * 0.8 + lag, hem - 2 + drop, 3, 6)], color);
  s.part(() => { capeBack(1.5, R.red); capeBack(0, R.cloak); });
  // 狼式趾足（鐵甲）
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * K.stepPx, x = cx + sg * hh * 0.5;
    s.part(() => {
      s.limb(x, hp + 2, x + sg * 0.6, fy - 1.5 - lift, K.limb + 0.4, K.limb, R.iron);
      s.px(x + sg * 0.6 - 1.5, fy - 1 - lift, s.tone(R.iron, 1), 3, 1); // 腳掌
      s.px(x - 0.5, lerp(hp, fy, 0.55), R.brass);
    });
  }
  // 身體：鐵甲、斜背皮帶、暗紅腰帶、前面的黑色下襬
  s.part(() => {
    s.poly([[cx - hh, hp + 1], [cx + hh, hp + 1], [cx + hh + 1 + lag * 0.3, hem - 7], [cx, hem - 5], [cx - hh - 1 + lag * 0.3, hem - 7]], R.cloak, 0.3);
    s.poly([[cx - sh + 2, sy + 1], [cx + sh - 2, sy + 1], [cx + hh - 0.5, hp + 1], [cx - hh + 0.5, hp + 1]], R.iron);
    s.stroke(cx - sh + 2.5, sy + 1, cx + hh - 1, hp - 1.5, R.leather);
    s.poly([[cx - hh - 0.5, hp - 1], [cx + hh + 0.5, hp - 1], [cx + hh + 0.5, hp + 1.6], [cx - hh - 0.5, hp + 1.6]], R.red);
    s.poly([[cx + 0.5, hp + 1], [cx + 3, hp + 1], [cx + 3.5 + lag * 0.4, hp + 7], [cx + 1.5 + lag * 0.4, hp + 6]], R.red, -0.3); // 垂下的腰帶
    s.px(cx - 2, hp, R.brass);
  });
  // 披風的兩片前襟（蓋住肩膀與手臂外側），內緣一條紅
  for (const sg of [-1, 1]) s.part(() => {
    s.poly([[cx + sg * (sh + 1.5), sy - 0.5], [cx + sg * (sh - 2.5), sy], [cx + sg * (hh + 0.5), hp + 3], [cx + sg * (hh + 2) + lag * 0.5, hem - 5], [cx + sg * (sh + 3) + lag * 0.6, hem - 3], [cx + sg * (sh + 3.5), sy + 5]], R.cloak, sg < 0 ? 0.15 : -0.1);
    s.stroke(cx + sg * (hh + 0.5), sy + 4, cx + sg * (hh + 1.5) + lag * 0.4, hem - 6, s.tone(R.red, -1));
  });
  // 持刀手（畫面左側，機械爪）與細長單刃刀
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx - sh, sy + 2, by(sw, cx - sh - 1.2, cx - sh - 3.5, cx - sh + 3.5), by(sw, sy + 2 + hang(K), sy - 2, hp + 3), 1, R.iron, R.iron);
  s.px(hand.hx - 0.5, hand.hy - 0.5, R.brass);
  if (f.armed) sword(s, hand.hx, hand.hy, by(sw, 118, 248, 35), K.blade + 2, { ...R_SWORD });
  // 披肩領口與黃銅扣
  s.part(() => {
    s.poly([[cx - sh - 2, sy - 1], [cx + sh + 2, sy - 1], [cx + sh, sy + 3], [cx, sy + 1.5], [cx - sh, sy + 3]], R.cloak, 0.25);
    s.px(cx - 3, sy + 1, R.brass, 1, 1);
  });
  // 頭：帶耳尖的黑兜帽、紅色內襯、灰狼臉、紅眼
  s.part(() => {
    s.blob(cx, hy - 0.3, hr * 1.3, hr * 1.3, R.cloak, 0.2);
    for (const sg of [-1, 1]) s.poly([[cx + sg * hr * 1.15, hy - hr * 0.5], [cx + sg * hr * 0.8, hy - hr * 2.1], [cx + sg * hr * 0.1, hy - hr * 1.0]], R.cloak, 0.2);
  });
  s.part(() => {
    s.blob(cx, hy + hr * 0.18, hr * 0.94, hr * 0.96, R.lining);
    s.blob(cx, hy + hr * 0.22, hr * 0.8, hr * 0.84, R.fur);
    s.blob(cx, hy + hr * 0.66, hr * 0.44, hr * 0.38, R.furLight, 0.3);
    s.px(cx - 1, Math.round(hy + hr * 0.72), DARK, 2, 1); // 鼻
  });
  const ey = Math.round(hy + hr * 0.05), gap = Math.max(1, Math.round(hr * 0.25));
  eyes(s, cx, ey, gap, R.eye);
  s.light(cx - gap - 0.5, ey + 0.5, 1.6, [255, 70, 70]); s.light(cx + gap + 0.5, ey + 0.5, 1.6, [255, 70, 70]);
  return done(f);
}

function rivetshadeSide(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, sh, hh, fl, trail: tl } = f;
  // 尾巴在身後
  s.part(() => {
    const tx = cx - hh - 4.5 + tl, ty = lerp(hp, hem, 0.55);
    s.limb(cx - 2, hp + 1, tx, ty, 3, 5.5, R.fur);
    s.blob(tx - 1, ty + 2.5, 2.8, 3.2, R.furLight, 0.2);
  });
  // 黑披風往後展開（紅色內襯露在尖端）
  const capeBack = (drop, color) => s.poly([[cx - 2, sy], [cx + 2, sy], [cx + 1, hp + 2], ...zig(cx - 1 + tl * 0.3, cx - sh - fl * 0.8 + tl, hem - 3 + drop, 3, 4), [cx - sh - 1 + tl * 0.4, sy + 5]], color);
  s.part(() => { capeBack(1.5, R.red); capeBack(0, R.cloak); });
  // 趾足：站直，膝只微微往前
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * K.stepPx, fx = cx + sg * m.stride * K.stepPx * 1.3 + (sg > 0 ? 0.5 : -0.5);
    const len = (fy - hp - 3.5) / 2 + 0.2, j = ik2(cx, hp + 2, fx, fy - 1.5 - lift, len, len, -1); // 腿幾乎伸直，只留一點趾足的彎（彎太多會像半蹲）
    s.part(() => {
      s.limb(cx, hp + 2, j.ex, j.ey, K.limb + 0.4, K.limb, R.iron, sg < 0 ? -0.5 : 0);
      s.limb(j.ex, j.ey, j.hx, j.hy, K.limb, K.limb - 0.3, R.iron, sg < 0 ? -0.5 : 0);
      s.px(j.hx - 0.5, j.hy + 0.5, s.tone(R.iron, sg < 0 ? 0 : 1), 3, 1);
      if (sg > 0) s.px(j.ex - 0.5, j.ey - 0.5, R.brass);
    });
  }
  // 身體：鐵甲、暗紅腰帶、前面的黑色下襬
  s.part(() => {
    s.poly([[cx - hh * 0.6, hp + 1], [cx + hh * 0.6, hp + 1], [cx + hh * 0.8, hem - 7], [cx - hh * 0.8 + tl * 0.3, hem - 6]], R.cloak, 0.3);
    s.poly([[cx - sh * 0.4, sy + 1], [cx + sh * 0.45, sy + 1], [cx + hh * 0.6, hp + 1], [cx - hh * 0.55, hp + 1]], R.iron);
    s.poly([[cx - hh * 0.6, hp - 1], [cx + hh * 0.7, hp - 1], [cx + hh * 0.7, hp + 1.6], [cx - hh * 0.6, hp + 1.6]], R.red);
    s.poly([[cx - 1, hp + 1], [cx + 1.5, hp + 1], [cx + 1 + tl * 0.4, hp + 7], [cx - 1 + tl * 0.4, hp + 6]], R.red, -0.3);
  });
  // 頭：兜帽、耳尖、往前伸的口鼻
  s.part(() => {
    s.blob(cx - 0.5, hy - 0.2, hr * 1.25, hr * 1.25, R.cloak, 0.2);
    s.poly([[cx - hr * 0.9, hy - hr * 0.6], [cx - hr * 0.35, hy - hr * 2.15], [cx + hr * 0.4, hy - hr * 0.9]], R.cloak, 0.2);
  });
  s.part(() => {
    s.blob(cx + hr * 0.35, hy + hr * 0.15, hr * 0.8, hr * 0.9, R.lining);
    s.blob(cx + hr * 0.5, hy + hr * 0.2, hr * 0.7, hr * 0.76, R.fur);
    s.poly([[cx + hr * 0.6, hy - hr * 0.1], [cx + hr * 1.95, hy + hr * 0.3], [cx + hr * 1.95, hy + hr * 0.7], [cx + hr * 0.6, hy + hr * 0.85]], R.fur, 0.3);
    s.px(Math.round(cx + hr * 1.95) - 1, Math.round(hy + hr * 0.3), DARK); // 鼻尖
  });
  const ex = Math.round(cx + hr * 0.55), ey = Math.round(hy - hr * 0.05);
  s.px(ex, ey, R.eye);
  s.light(ex + 0.5, ey + 0.5, 1.6, [255, 70, 70]);
  // 披肩領口
  s.part(() => s.poly([[cx - sh * 0.7, sy - 1], [cx + sh * 0.6, sy - 1], [cx + sh * 0.5, sy + 2.5], [cx - sh * 0.9, sy + 4]], R.cloak, 0.25));
  // 持刀手與細長單刃刀：收肘到身後，再往前橫斬
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx, sy + 2, by(sw, cx + sh * 0.5 + 1, cx - sh * 0.9, cx + sh + 4), by(sw, hp + 1, sy + 1, sy + 4), -1, R.iron, R.iron);
  s.px(hand.hx - 0.5, hand.hy - 0.5, R.brass);
  if (f.armed) sword(s, hand.hx, hand.hy, by(sw, 38, -150, 48), K.blade + 2, { ...R_SWORD });
  return done(f);
}

/** 背面：披風蓋住整個背，尾巴從披風下襬伸出來；持刀手換到畫面右側。 */
function rivetshadeBack(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, sh, hh, fl, lag } = f;
  // 狼式趾足（鐵甲）
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * K.stepPx, x = cx + sg * hh * 0.5;
    s.part(() => {
      s.limb(x, hp + 2, x + sg * 0.6, fy - 1.5 - lift, K.limb + 0.4, K.limb, R.iron);
      s.px(x + sg * 0.6 - 1.5, fy - 1 - lift, s.tone(R.iron, 1), 3, 1);
    });
  }
  // 身體（幾乎被披風蓋住）
  s.part(() => {
    s.poly([[cx - sh + 2, sy + 1], [cx + sh - 2, sy + 1], [cx + hh - 0.5, hp + 1], [cx - hh + 0.5, hp + 1]], R.iron);
    s.poly([[cx - hh - 0.5, hp - 1], [cx + hh + 0.5, hp - 1], [cx + hh + 0.5, hp + 1.6], [cx - hh - 0.5, hp + 1.6]], R.red);
  });
  // 左手（畫面左側）垂在身側；持刀手（畫面右側）與細長單刃刀
  arm(s, K, cx - sh, sy + 2, cx - sh - 0.8 + m.stride * 0.8, sy + 2 + hang(K), 1, R.iron, R.iron);
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx + sh, sy + 2, by(sw, cx + sh + 1.2, cx + sh + 3.5, cx + sh - 3.5), by(sw, sy + 2 + hang(K), sy - 2, sy - 1), -1, R.iron, R.iron);
  s.px(hand.hx - 0.5, hand.hy - 0.5, R.brass);
  if (f.armed) sword(s, hand.hx, hand.hy, by(sw, 62, -68, -35), K.blade + 2, { ...R_SWORD, curve: -0.5 });
  // 灰白大尾（低擺，畫在披風後面，只露出尾端）
  s.part(() => {
    const tx = cx + hh + 6.5 + lag * 0.9, ty = lerp(hp, hem, 0.68);
    s.limb(cx + 1, hp + 1, tx, ty, 3, 5.5, R.fur);
    s.blob(tx + 0.5, ty + 2.5, 2.8, 3.2, R.furLight, 0.2);
  });
  // 黑披風蓋住背（鋸齒尖端露出紅色內襯）
  const cape = (drop, color) => s.poly([[cx - sh - 1, sy], [cx + sh + 1, sy], ...zig(cx + sh + fl * 0.8 + lag, cx - sh - fl * 0.8 + lag, hem - 2 + drop, 3, 6)], color, 0.1);
  s.part(() => { cape(1.5, R.red); cape(0, R.cloak); });
  // 披肩領口
  s.part(() => s.poly([[cx - sh - 2, sy - 1], [cx + sh + 2, sy - 1], [cx + sh, sy + 3], [cx, sy + 4], [cx - sh, sy + 3]], R.cloak, 0.25));
  // 兜帽的背面：兩個耳尖
  s.part(() => {
    s.blob(cx, hy - 0.3, hr * 1.3, hr * 1.3, R.cloak, 0.2);
    for (const sg of [-1, 1]) s.poly([[cx + sg * hr * 1.15, hy - hr * 0.5], [cx + sg * hr * 0.8, hy - hr * 2.1], [cx + sg * hr * 0.1, hy - hr * 1.0]], R.cloak, 0.2);
    s.stroke(cx, hy - hr * 0.6, cx, hy + hr * 0.9, s.tone(R.cloak, -1)); // 兜帽的中縫
  });
  return done(f);
}
