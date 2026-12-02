// 綴頁（hero.leafstitch）的新風格外觀：正面、側面、背面。造型照角色圖（hero_references/hero.leafstitch.png）。
// 及腰的粉色波浪長髮（珍珠髮夾）、米白色曳地長裙、淡紫披肩、紫色腰帶、涼鞋、浮在手邊攤開的紫色大書。
// 呼叫者：hero_styled.js 的登錄表。共用畫法：hero_kit.js。
import { by, zig } from "./style_kit.js";
import { face, arm, wavyHair, frame, hang, done } from "./hero_kit.js";

const L = { skin: "#f2cfb4", hair: "#e88f92", pearl: "#f8f4e6", dress: "#efe5cc", fold: "#d6c8a4", shawl: "#b89cd4", sash: "#7d52a0", sandal: "#b08a5a", book: "#4d3172", page: "#f2e9cc", corner: "#c2c6d2" };

export function paintLeafstitch(pose) {
  const f = frame(pose);
  return pose.facing === "side" ? side(f) : pose.facing === "up" ? back(f) : front(f);
}

/** 攤開的大書（浮在手邊）：紫色書皮、米色書頁、銀色書角、垂下的書籤帶。出手時不畫在圖裡：draw_world.js 畫在瞄準方向。 */
function book(f, x, y) {
  const s = f.s, bob = f.m.breathe > 0 ? 1 : 0; // 輕輕上下浮
  x = Math.round(x); y = Math.round(y) - bob;
  s.part(() => {
    s.px(x - 6, y - 3, L.book, 13, 7); // 書皮（四邊露出一圈紫）
    s.px(x - 5, y - 2, L.page, 5, 4); s.px(x + 1, y - 2, L.page, 5, 4); // 左右兩頁，中間是書脊
    s.px(x - 4, y - 1, s.tone(L.page, -1), 3, 1); s.px(x - 4, y + 1, s.tone(L.page, -1), 2, 1); s.px(x + 2, y - 1, s.tone(L.page, -1), 3, 1); // 字
    s.px(x - 6, y - 3, L.corner); s.px(x + 6, y - 3, L.corner); s.px(x - 6, y + 3, L.corner); s.px(x + 6, y + 3, L.corner);
    s.px(x + 3, y + 4, L.shawl, 1, 3); // 書籤帶
  });
  s.light(x + 0.5, y, 3.5, [200, 170, 255]);
}

/** 曳地長裙的下半（正面、背面共用）：A 字展開到地面，幾條布褶；腳尖從裙底露出來。 */
function gown(f) {
  const { s, cx, hp, fy, hh, fl, lag } = f;
  s.part(() => { for (const sg of [-1, 1]) s.px(cx + sg * 2.5 - 1, fy - 0.5, L.sandal, 2, 1); });
  s.part(() => {
    s.poly([[cx - hh, hp - 1], [cx + hh, hp - 1], ...zig(cx + hh + fl + 1.5 + lag * 0.5, cx - hh - fl - 1.5 + lag * 0.5, fy - 0.5, 1.5, 8)], L.dress, 0.25);
    for (const dx of [-3, 0.5, 3.5]) s.stroke(cx + dx * 0.5, hp + 4, cx + dx * 1.5 + lag * 0.4, fy - 3, s.tone(L.fold, 0));
  });
}

function front(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, sh, hh, fl, lag } = f;
  // 淡紫披肩（背後）
  s.part(() => s.poly([[cx - sh - 1, sy], [cx + sh + 1, sy], [cx + sh + fl + lag, hem - 6], ...zig(cx + sh + fl * 0.8 + lag, cx - sh - fl * 0.8 + lag, hem - 3, 2, 6), [cx - sh - fl + lag, hem - 6]], L.shawl, -0.25));
  wavyHair(f, "down", L.hair, hp + 3, lag);
  gown(f);
  // 上身：米白衣身、V 領、紫色腰帶與垂下的帶尾
  s.part(() => {
    s.poly([[cx - sh + 1.5, sy], [cx + sh - 1.5, sy], [cx + hh - 0.5, hp], [cx - hh + 0.5, hp]], L.dress);
    s.poly([[cx - 2, sy - 1.5], [cx + 2, sy - 1.5], [cx, sy + 3]], L.skin, 0.3);
    s.poly([[cx - hh, hp - 2.5], [cx + hh, hp - 2.5], [cx + hh, hp], [cx - hh, hp]], L.sash);
    s.poly([[cx + 1, hp], [cx + 3, hp], [cx + 3 + lag * 0.4, hp + 6], [cx + 1.5 + lag * 0.4, hp + 5]], L.sash, -0.3);
  });
  // 披肩的兩片前襟（蓋住肩膀）
  for (const sg of [-1, 1]) s.part(() => s.poly([[cx + sg * (sh + 1.5), sy - 0.5], [cx + sg * (sh - 2.5), sy], [cx + sg * (hh + 0.5), hp - 3], [cx + sg * (sh + 2.5) + lag * 0.5, hp + 3], [cx + sg * (sh + 3), sy + 5]], L.shawl, sg < 0 ? 0.15 : -0.1));
  // 左手（畫面右側）垂在身側
  arm(s, K, cx + sh, sy + 2, cx + sh + 1 - m.stride * 0.8, sy + 2 + hang(K), -1, L.shawl, L.skin);
  // 托書的手（畫面左側）：前臂往外抬，書浮在手的上方
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx - sh, sy + 2, by(sw, cx - sh - 3.5, cx - sh - 2, cx - sh + 2), by(sw, sy + 7, sy + 2, hp), 1, L.shawl, L.skin);
  if (f.armed) book(f, hand.hx - 4, hand.hy - 7);
  // 頭：粉色頭髮框住臉、珍珠髮夾
  s.part(() => {
    s.blob(cx, hy, hr * 1.08, hr * 1.08, L.hair, 0.15);
    s.px(cx - hr - 0.5, hy, s.tone(L.hair, 0), 2, Math.round(hr * 1.1)); s.px(cx + hr - 1, hy, s.tone(L.hair, -1), 2, Math.round(hr * 1.1));
  });
  face(f, false, L.skin);
  s.px(cx - hr * 0.7, hy - hr * 0.75, L.pearl, 2, 1);
  return done(f);
}

function side(f) {
  const { s, K, cx, hr, hy, sy, hp, hem, fy, sh, hh, fl, trail: tl } = f;
  // 披肩拖在身後
  s.part(() => s.poly([[cx - 2, sy], [cx + 1, sy], [cx, hp], ...zig(cx - 1 + tl * 0.3, cx - hh - fl + tl, hem - 3, 2, 4), [cx - sh * 0.8, sy + 5]], L.shawl, -0.25));
  wavyHair(f, "side", L.hair, hp + 3, tl);
  // 曳地長裙：裙襬往後拖
  s.part(() => {
    s.px(cx + 2.5, fy - 0.5, L.sandal, 3, 1);
    const fr = cx + hh * 0.5 + fl * 0.5, bk = cx - hh * 0.7 - fl * 1.1 + tl * 0.7;
    s.poly([[cx - hh * 0.6, hp - 1], [cx + hh * 0.6, hp - 1], ...zig(fr, bk, fy - 0.5, 1.5, 6)], L.dress, 0.25);
    s.stroke(cx - 1, hp + 4, cx - 4 + tl * 0.4, fy - 3, s.tone(L.fold, 0));
  });
  // 上身、腰帶
  s.part(() => {
    s.poly([[cx - sh * 0.45, sy], [cx + sh * 0.5, sy], [cx + hh * 0.6, hp], [cx - hh * 0.55, hp]], L.dress);
    s.px(cx + sh * 0.5 - 1.5, sy - 1, L.skin, 2, 2);
    s.poly([[cx - hh * 0.6, hp - 2.5], [cx + hh * 0.65, hp - 2.5], [cx + hh * 0.65, hp], [cx - hh * 0.6, hp]], L.sash);
  });
  // 肩上的披肩
  s.part(() => s.poly([[cx - sh * 0.8, sy - 0.5], [cx + sh * 0.4, sy - 0.5], [cx + 1, sy + 4], [cx - sh * 0.9 + tl * 0.3, sy + 6]], L.shawl, 0.15));
  // 頭
  s.part(() => s.blob(cx, hy, hr * 1.08, hr * 1.08, L.hair, 0.15));
  face(f, true, L.skin);
  s.px(cx - hr * 0.2, hy - hr * 0.75, L.pearl, 2, 1);
  // 托書的手：前臂往前抬，書浮在手的前上方
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx, sy + 2, by(sw, cx + sh * 0.5 + 3.5, cx - 1, cx + sh + 4), by(sw, hp - 2, sy + 3, sy + 4), -1, L.shawl, L.skin);
  if (f.armed) book(f, hand.hx + 4, hand.hy - 7);
  return done(f);
}

/** 背面：披肩與長髮披在背上；托書的手換到畫面右側。 */
function back(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, sh, hh, fl, lag } = f;
  gown(f);
  s.part(() => {
    s.poly([[cx - sh + 1.5, sy], [cx + sh - 1.5, sy], [cx + hh - 0.5, hp], [cx - hh + 0.5, hp]], L.dress);
    s.poly([[cx - hh, hp - 2.5], [cx + hh, hp - 2.5], [cx + hh, hp], [cx - hh, hp]], L.sash);
  });
  arm(s, K, cx - sh, sy + 2, cx - sh - 1 + m.stride * 0.8, sy + 2 + hang(K), 1, L.shawl, L.skin);
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx + sh, sy + 2, by(sw, cx + sh + 3.5, cx + sh + 2, cx + sh - 1), by(sw, sy + 7, sy + 2, sy - 1), -1, L.shawl, L.skin);
  if (f.armed) book(f, hand.hx + 4, hand.hy - 7);
  // 披肩蓋住背
  s.part(() => s.poly([[cx - sh - 1.5, sy - 0.5], [cx + sh + 1.5, sy - 0.5], [cx + sh + fl * 0.7 + lag, hem - 7], ...zig(cx + sh + fl * 0.5 + lag, cx - sh - fl * 0.5 + lag, hem - 4, 2, 6), [cx - sh - fl * 0.7 + lag, hem - 7]], L.shawl, 0.1));
  s.part(() => s.blob(cx, hy, hr * 1.08, hr * 1.08, L.hair, 0.15));
  wavyHair(f, "up", L.hair, hp + 3, lag);
  s.px(cx - hr * 0.7, hy - hr * 0.75, L.pearl, 2, 1);
  return done(f);
}
