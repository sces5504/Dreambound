// 輕語（hero.mosswhisper）的新風格外觀：正面、側面、背面。造型照角色圖（hero_references/hero.mosswhisper.png）。
// 及腰的深綠波浪長髮、白花與葉子的花冠、白色曳地長裙外披橄欖綠長披布、赤足、頂端彎成月牙並開著白花的樹枝杖。
// 呼叫者：hero_styled.js 的登錄表。共用畫法：hero_kit.js。
import { by, zig } from "./style_kit.js";
import { face, arm, pole, aim, wavyHair, frame, hang, done } from "./hero_kit.js";

const W = { skin: "#f1ccac", hair: "#3f6f3c", flower: "#f8f4e4", leaf: "#86b54e", dress: "#efe7d0", fold: "#d8cca8", drape: "#75853e", sash: "#5c6a30", wood: "#8f6e46" };

export function paintMosswhisper(pose) {
  const f = frame(pose);
  return pose.facing === "side" ? side(f) : pose.facing === "up" ? back(f) : front(f);
}

/** 樹枝杖：手握在 (hx,hy)，杖頭朝 ang（度）；below／above＝手的下方、上方各多長。頂端彎成月牙，掛著葉子與白花。出手時不畫在圖裡。 */
function staff(s, hx, hy, ang, below, above) {
  const [ux, uy] = aim(ang), tx = hx + ux * above, ty = hy + uy * above;
  s.part(() => {
    pole(s, hx - ux * below, hy - uy * below, tx, ty, W.wood);
    s.stroke(tx, ty, tx + ux * 2 + uy * 3, ty + uy * 2 - ux * 3, W.wood); // 月牙彎鉤（往畫面右彎再折回來）
    s.stroke(tx + ux * 2 + uy * 3, ty + uy * 2 - ux * 3, tx - ux * 1 + uy * 4.5, ty - uy * 1 - ux * 4.5, W.wood);
    s.px(tx - 1.5, ty + 2, W.leaf, 2, 1); s.px(tx + 2, ty - 3, W.leaf, 2, 1); s.px(tx + 1, ty + 4, W.leaf);
    s.px(tx - 1, ty - 1, W.flower, 2, 2); s.px(tx + 3.5, ty + 1.5, W.flower, 2, 2);
  });
  s.light(tx + 1, ty, 3, [200, 255, 180]);
}

/** 花冠：額前一圈葉子，上面點三朵白花。x＝頭的中心；side＝側面（只看得到半圈）。 */
function crown(f, x, side) {
  const { s, hr, hy } = f;
  for (let k = side ? -1 : -3; k <= 3; k++) {
    const px = x + k * 1.4, py = hy - hr * 0.72 + Math.abs(k) * 0.5;
    if (k % 2) s.px(px, py, W.leaf); else s.px(px - 0.5, py - 1, W.flower, 2, 2);
  }
}

/** 曳地長裙＋兩側的橄欖綠披布（正面、背面共用）；腳尖赤足。 */
function gown(f) {
  const { s, cx, hp, fy, hh, fl, lag } = f;
  s.part(() => { for (const sg of [-1, 1]) s.px(cx + sg * 2.5 - 1, fy - 0.5, W.skin, 2, 1); });
  s.part(() => {
    s.poly([[cx - hh, hp - 1], [cx + hh, hp - 1], ...zig(cx + hh + fl * 0.8 + lag * 0.5, cx - hh - fl * 0.8 + lag * 0.5, fy - 0.5, 1.5, 6)], W.dress, 0.25);
    for (const dx of [-2.5, 2]) s.stroke(cx + dx * 0.5, hp + 4, cx + dx * 1.5 + lag * 0.4, fy - 3, s.tone(W.fold, 0));
  });
}

function front(f) {
  const { s, K, m, cx, hr, hy, sy, hp, fy, sh, hh, fl, lag } = f;
  // 橄欖綠長披布（背後，一路到地面）
  s.part(() => s.poly([[cx - sh - 1, sy], [cx + sh + 1, sy], [cx + sh + fl + 1 + lag, fy - 4], ...zig(cx + sh + fl + lag, cx - sh - fl + lag, fy - 1, 2, 8), [cx - sh - fl - 1 + lag, fy - 4]], W.drape, -0.25));
  wavyHair(f, "down", W.hair, hp + 3, lag);
  gown(f);
  // 上身：白衣、V 領、橄欖綠腰帶
  s.part(() => {
    s.poly([[cx - sh + 1.5, sy], [cx + sh - 1.5, sy], [cx + hh - 0.5, hp], [cx - hh + 0.5, hp]], W.dress);
    s.poly([[cx - 2, sy - 1.5], [cx + 2, sy - 1.5], [cx, sy + 3]], W.skin, 0.3);
    s.poly([[cx - hh, hp - 2.5], [cx + hh, hp - 2.5], [cx + hh, hp - 0.5], [cx - hh, hp - 0.5]], W.sash);
  });
  // 披布從兩肩垂到身前兩側
  for (const sg of [-1, 1]) s.part(() => s.poly([[cx + sg * (sh + 1.5), sy - 0.5], [cx + sg * (sh - 2), sy], [cx + sg * (hh + 0.5), hp + 2], [cx + sg * (hh + fl * 0.5) + lag * 0.4, fy - 5], [cx + sg * (sh + fl * 0.7) + lag * 0.5, fy - 4], [cx + sg * (sh + 3), sy + 5]], W.drape, sg < 0 ? 0.15 : -0.1));
  // 左手（畫面右側）垂在身側
  arm(s, K, cx + sh, sy + 2, cx + sh + 1.5 - m.stride * 0.8, sy + 2 + hang(K), -1, W.skin, W.skin);
  // 持杖手（畫面左側）：樹枝杖立在身側
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx - sh, sy + 2, by(sw, cx - sh - 3, cx - sh - 3, cx - sh + 2), by(sw, sy + 7, sy + 4, hp), 1, W.skin, W.skin);
  if (f.armed) staff(s, hand.hx, hand.hy, by(sw, -90, -100, -60), by(sw, fy - 1 - hand.hy, 12, 10), by(sw, hand.hy - (hy - hr - 1), 20, 18));
  // 頭：深綠頭髮框住臉、花冠
  s.part(() => {
    s.blob(cx, hy, hr * 1.08, hr * 1.08, W.hair, 0.15);
    s.px(cx - hr - 0.5, hy, s.tone(W.hair, 0), 2, Math.round(hr * 1.1)); s.px(cx + hr - 1, hy, s.tone(W.hair, -1), 2, Math.round(hr * 1.1));
  });
  face(f, false, W.skin);
  crown(f, cx, false);
  return done(f);
}

function side(f) {
  const { s, K, cx, hr, hy, sy, hp, fy, sh, hh, fl, trail: tl } = f;
  // 長披布拖在身後
  s.part(() => s.poly([[cx - 2, sy], [cx + 1, sy], [cx, hp], ...zig(cx - 1 + tl * 0.3, cx - hh - fl * 1.2 + tl, fy - 1, 2, 5), [cx - sh * 0.8, sy + 5]], W.drape, -0.25));
  wavyHair(f, "side", W.hair, hp + 3, tl);
  // 曳地長裙
  s.part(() => {
    s.px(cx + 2, fy - 0.5, W.skin, 3, 1);
    const fr = cx + hh * 0.5 + fl * 0.4, bk = cx - hh * 0.7 - fl * 0.7 + tl * 0.7;
    s.poly([[cx - hh * 0.6, hp - 1], [cx + hh * 0.6, hp - 1], ...zig(fr, bk, fy - 0.5, 1.5, 5)], W.dress, 0.25);
    s.stroke(cx - 1, hp + 4, cx - 3 + tl * 0.4, fy - 3, s.tone(W.fold, 0));
  });
  // 上身、腰帶、肩上垂下的披布
  s.part(() => {
    s.poly([[cx - sh * 0.45, sy], [cx + sh * 0.5, sy], [cx + hh * 0.6, hp], [cx - hh * 0.55, hp]], W.dress);
    s.px(cx + sh * 0.5 - 1.5, sy - 1, W.skin, 2, 2);
    s.poly([[cx - hh * 0.6, hp - 2.5], [cx + hh * 0.65, hp - 2.5], [cx + hh * 0.65, hp - 0.5], [cx - hh * 0.6, hp - 0.5]], W.sash);
  });
  s.part(() => s.poly([[cx - sh * 0.8, sy - 0.5], [cx + sh * 0.3, sy - 0.5], [cx, hp + 2], [cx - 1 + tl * 0.3, fy - 5], [cx - hh - 1 + tl * 0.5, fy - 4], [cx - sh * 0.9, sy + 6]], W.drape, 0.15));
  // 頭
  s.part(() => s.blob(cx, hy, hr * 1.08, hr * 1.08, W.hair, 0.15));
  face(f, true, W.skin);
  crown(f, cx + 0.5, true);
  // 持杖手：樹枝杖立在身前
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx, sy + 2, by(sw, cx + sh * 0.5 + 3, cx - 1, cx + sh + 4), by(sw, sy + 7, sy + 4, sy + 4), -1, W.skin, W.skin);
  if (f.armed) staff(s, hand.hx, hand.hy, by(sw, -88, -105, -20), by(sw, fy - 1 - hand.hy, 12, 10), by(sw, hand.hy - (hy - hr - 1), 20, 18));
  return done(f);
}

/** 背面：披布與長髮披在背上；持杖手換到畫面右側。 */
function back(f) {
  const { s, K, m, cx, hr, hy, sy, hp, fy, sh, hh, fl, lag } = f;
  gown(f);
  s.part(() => s.poly([[cx - sh + 1.5, sy], [cx + sh - 1.5, sy], [cx + hh - 0.5, hp], [cx - hh + 0.5, hp]], W.dress));
  arm(s, K, cx - sh, sy + 2, cx - sh - 1.5 + m.stride * 0.8, sy + 2 + hang(K), 1, W.skin, W.skin);
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx + sh, sy + 2, by(sw, cx + sh + 3, cx + sh + 3, cx + sh - 1), by(sw, sy + 7, sy + 4, sy - 1), -1, W.skin, W.skin);
  if (f.armed) staff(s, hand.hx, hand.hy, by(sw, -90, -80, -120), by(sw, fy - 1 - hand.hy, 12, 10), by(sw, hand.hy - (hy - hr - 1), 20, 18));
  // 披布蓋住背，一路到地面
  s.part(() => s.poly([[cx - sh - 1.5, sy - 0.5], [cx + sh + 1.5, sy - 0.5], [cx + sh + fl * 0.8 + lag, fy - 4], ...zig(cx + sh + fl * 0.7 + lag, cx - sh - fl * 0.7 + lag, fy - 1, 2, 8), [cx - sh - fl * 0.8 + lag, fy - 4]], W.drape, 0.1));
  s.part(() => s.blob(cx, hy, hr * 1.08, hr * 1.08, W.hair, 0.15));
  wavyHair(f, "up", W.hair, hp + 3, lag);
  for (const k of [-2, 0, 2]) s.px(cx + k * 1.6 - 0.5, hy - hr * 0.8 + Math.abs(k) * 0.4, k ? W.leaf : W.flower, k ? 1 : 2, k ? 1 : 2); // 花冠的後半圈
  return done(f);
}
