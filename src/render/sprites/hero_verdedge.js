// 女武神（hero.verdedge）的新風格外觀：正面、側面照使用者選定的樣板 A 原樣；背面後補。造型照角色圖（hero_references/hero.verdedge.png）。
// 金色長髮與細辮、銀色展翼頭飾、象牙白胸甲、多層長裙（藍底＋白前片＋金邊）、深藍披布、長劍。
// 呼叫者：hero_styled.js 的登錄表。共用畫法：hero_kit.js。
import { by, zig } from "./style_kit.js";
import { DARK, eyes, sword, arm, frame, hang, done } from "./hero_kit.js";

const V = { hair: "#d8a53f", skin: "#eec4a0", ivory: "#e6dcc0", silver: "#aab3bf", blue: "#2f4c9e", blueDeep: "#1f3274", gold: "#e2aa3e", boot: "#b9b09c", steel: "#d5dde6", grip: "#6b4a2e" };
const V_SWORD = { blade: V.steel, guard: V.gold, hilt: V.grip };

export function paintVerdedge(pose) {
  const f = frame(pose);
  return pose.facing === "side" ? valkyrieSide(f) : pose.facing === "up" ? valkyrieBack(f) : valkyrieFront(f);
}

function valkyrieFront(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, sh, hh, fl, lag } = f;
  // 深藍披布（背後，偏畫面右側）
  s.part(() => s.poly([[cx - sh, sy + 1], [cx + sh + 1, sy], [cx + sh + fl * 0.9 + lag, hem - 3], ...zig(cx + sh + fl * 0.6 + lag, cx - sh - fl * 0.5 + lag * 0.7, hem, 2, 6), [cx - sh - 1, sy + 6]], V.blueDeep));
  // 後面的長金髮（往畫面左側飄）
  s.part(() => {
    const hl = Math.min(hr, 5); // 長髮的長度不跟著大頭放大
    s.blob(cx, hy + hr * 0.7, hr * 1.25, hr * 1.5, V.hair, -0.3);
    s.poly([[cx - hr * 0.9, hy], [cx - hr - hl * 0.6 + lag * 0.5, hy + hl * 1.6], [cx - hr - hl + lag, hy + hl * 3.2], [cx - hr - hl * 0.1 + lag * 0.8, hy + hl * 3.7], [cx - hr * 0.2, hy + hl * 2]], V.hair, -0.1);
    s.poly([[cx + hr * 0.8, hy], [cx + hr + hl * 0.5 + lag * 0.4, hy + hl * 2.1], [cx + hr * 0.5, hy + hl * 2.4]], V.hair, -0.3);
  });
  // 金屬護脛
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * K.stepPx, x = cx + sg * hh * 0.5;
    s.part(() => s.limb(x, hem - 5, x + sg * 0.4, fy - 1 - lift, K.limb + 0.8, K.limb + 0.3, V.boot));
  }
  // 多層長裙：藍色底層＋象牙白前片＋金色滾邊
  s.part(() => {
    s.poly([[cx - hh - 0.5, hp - 1], [cx + hh + 0.5, hp - 1], ...zig(cx + hh + fl + lag * 0.5, cx - hh - fl + lag * 0.5, hem, 2, 8)], V.blue);
    const l = cx - hh * 0.6 - fl * 0.5 + lag * 0.3, r = cx + hh * 0.6 + fl * 0.5 + lag * 0.3;
    s.poly([[cx - hh * 0.75, hp - 1], [cx + hh * 0.75, hp - 1], ...zig(r, l, hem - 1, 2, 4)], V.ivory);
    for (let x = Math.round(l) + 1; x < r - 1; x += 2) s.px(x, hem - 4, V.gold);
    s.stroke(cx + 0.5, hp + 3, cx + 1 + lag * 0.3, hem - 4, s.tone(V.ivory, -1)); // 前片的開衩
  });
  // 象牙白胸甲、金色腰線、銀色腰甲
  s.part(() => {
    s.poly([[cx - sh + 1.5, sy], [cx + sh - 1.5, sy], [cx + hh - 0.5, hp], [cx - hh + 0.5, hp]], V.ivory);
    s.px(cx - 2, hp - 1, V.gold, 4, 1); s.px(cx - 1, hp, V.gold, 2, 1);
    s.px(cx - 1, sy + 3, V.gold, 2, 1); s.px(cx - 1, sy + 2, V.gold); s.px(cx, sy + 2, V.gold);
    for (const sg of [-1, 1]) s.poly([[cx + sg * (hh + 1.5), hp - 1], [cx + sg * (hh - 1.5), hp - 1], [cx + sg * (hh - 0.5), hp + 3.5], [cx + sg * (hh + 2.5), hp + 2.5]], V.silver);
  });
  // 左手（畫面右側）自然垂在身側
  arm(s, K, cx + sh, sy + 1.5, cx + sh + 0.8 - m.stride * 0.8, sy + 1.5 + hang(K), -1, V.skin, V.silver);
  // 持劍手（畫面左側）與長劍：收勢舉到肩後，出手往前下方劈
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx - sh, sy + 1.5, by(sw, cx - sh - 1.2, cx - sh - 3.5, cx - sh + 3), by(sw, sy + 1.5 + hang(K), sy - 3, hp + 2), 1, V.skin, V.silver);
  if (f.armed) sword(s, hand.hx, hand.hy, by(sw, 112, 250, 40), K.blade, { ...V_SWORD });
  // 銀羽肩甲
  for (const sg of [-1, 1]) s.part(() => {
    s.blob(cx + sg * sh, sy + 0.6, 2.7, 2.2, V.silver, 0.25);
    s.px(cx + sg * (sh + 3) - (sg < 0 ? 0 : 1), sy + 2, s.tone(V.silver, 0));
  });
  // 頭：整顆先畫金髮，再開一個臉的窗（頭髮自然框住臉）；側邊髮束、細辮、銀色展翼頭飾
  s.part(() => {
    s.blob(cx, hy, hr * 1.06, hr * 1.06, V.hair, 0.15);
    s.px(cx - hr - 0.5, hy, s.tone(V.hair, 0), 2, Math.round(hr * 1.1));
    s.px(cx + hr - 1, hy, s.tone(V.hair, -1), 2, Math.round(hr * 0.9));
  });
  s.blob(cx, hy + hr * 0.3, hr * 0.74, hr * 0.64, V.skin, 0.7);
  for (let y = Math.round(hy + hr * 0.8); y < sy + (hp - sy) * 0.75; y++) s.px(cx - hr - 0.5, y, s.tone(V.hair, y & 1 ? 1 : -1), 1, 1); // 細辮
  eyes(s, cx, Math.round(hy + hr * 0.3), Math.max(1, Math.round(hr * 0.22)), DARK);
  s.part(() => {
    s.stroke(cx - hr * 0.7, hy - hr * 0.42, cx + hr * 0.7 - 1, hy - hr * 0.42, s.tone(V.silver, 1));
    for (const sg of [-1, 1]) s.poly([[cx + sg * hr * 0.75, hy - hr * 0.85], [cx + sg * hr * 2.0, hy - hr * 1.6], [cx + sg * hr * 1.75, hy - hr * 0.75], [cx + sg * hr * 1.05, hy - hr * 0.25]], V.silver, 0.5);
  });
  return done(f);
}

function valkyrieSide(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, sh, hh, fl, trail: tl } = f;
  // 披布拖在身後
  s.part(() => s.poly([[cx - 2, sy], [cx + 1, sy], [cx, hp], [cx - 1 + tl * 0.3, hem - 2], ...zig(cx - 2 + tl * 0.4, cx - hh - fl + tl, hem, 2, 4), [cx - hh - fl * 0.6 + tl * 0.8, hem - 8], [cx - sh * 0.7, sy + 5]], V.blueDeep));
  // 長金髮往後飄
  s.part(() => {
    const hl = Math.min(hr, 5);
    s.blob(cx - hr * 0.5, hy + hr * 0.4, hr * 1.1, hr * 1.3, V.hair, -0.25);
    s.poly([[cx - hr * 0.6, hy - hr * 0.5], [cx - hr - hl * 0.9 + tl * 0.5, hy + hl * 1.2], [cx - hr - hl * 1.3 + tl, hy + hl * 3], [cx - hr - hl * 0.2 + tl * 0.8, hy + hl * 3.5], [cx - hr * 0.2, hy + hl * 1.6]], V.hair, -0.1);
  });
  // 護脛（遠的那隻腳先畫、比較暗）
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * K.stepPx;
    s.part(() => s.limb(cx, hem - 5, cx + sg * m.stride * K.stepPx * 1.2 + (sg > 0 ? 0.5 : -0.5), fy - 1 - lift, K.limb + 0.8, K.limb + 0.3, V.boot, sg < 0 ? -0.5 : 0));
  }
  // 長裙：藍色後片、象牙白前片
  s.part(() => {
    const front = cx + hh * 0.5 + fl * 0.45, back = cx - hh * 0.7 - fl * 0.7 + tl * 0.7;
    s.poly([[cx - hh * 0.6, hp - 1], [cx + hh * 0.6, hp - 1], ...zig(front, back, hem, 2, 6)], V.blue);
    s.poly([[cx - 0.5, hp - 1], [cx + hh * 0.6, hp - 1], ...zig(front, cx - fl * 0.25 + tl * 0.2, hem - 1, 2, 3)], V.ivory);
    for (let x = Math.round(cx - fl * 0.25 + tl * 0.2) + 1; x < front - 1; x += 2) s.px(x, hem - 4, V.gold);
  });
  // 胸甲與腰甲
  s.part(() => {
    s.poly([[cx - sh * 0.45, sy], [cx + sh * 0.5, sy], [cx + hh * 0.6, hp], [cx - hh * 0.55, hp]], V.ivory);
    s.px(cx - 1, hp - 1, V.gold, 4, 1);
    s.poly([[cx - 1, hp - 1], [cx + hh * 0.7, hp - 1], [cx + hh * 0.9, hp + 2.5], [cx - 0.5, hp + 3.5]], V.silver);
  });
  // 頭（先畫，手臂與劍會經過臉前）：整顆金髮＋臉的窗開在前側
  s.part(() => s.blob(cx, hy, hr * 1.06, hr * 1.06, V.hair, 0.15));
  s.blob(cx + hr * 0.4, hy + hr * 0.3, hr * 0.62, hr * 0.62, V.skin, 0.7);
  for (let y = Math.round(hy + hr * 0.9); y < sy + (hp - sy) * 0.7; y++) s.px(cx - hr * 0.15, y, s.tone(V.hair, y & 1 ? 1 : -1), 1, 1);
  s.px(Math.round(cx + hr * 0.5), Math.round(hy + hr * 0.25), DARK, 1, 1);
  s.part(() => {
    s.stroke(cx - hr * 0.2, hy - hr * 0.42, cx + hr * 0.95, hy - hr * 0.42, s.tone(V.silver, 1));
    s.poly([[cx - hr * 0.1, hy - hr * 0.85], [cx - hr * 1.5, hy - hr * 1.75], [cx - hr * 1.25, hy - hr * 0.8], [cx - hr * 0.5, hy - hr * 0.3]], V.silver, 0.5);
  });
  // 持劍手與長劍：舉過頭往後收，再往前下方劈
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx, sy + 1.5, by(sw, cx + sh * 0.5 + 1, cx - sh * 0.8, cx + sh + 4), by(sw, hp, sy - 4, sy + 4), -1, V.skin, V.silver);
  if (f.armed) sword(s, hand.hx, hand.hy, by(sw, 42, -112, 52), K.blade, { ...V_SWORD });
  s.part(() => s.blob(cx - 0.5, sy + 0.8, 2.7, 2.2, V.silver, 0.25)); // 肩甲
  return done(f);
}

/** 背面：披布與長髮蓋在背上；持劍手換到畫面右側（從背後看，她的右手在右邊）。 */
function valkyrieBack(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, sh, hh, fl, lag } = f;
  // 金屬護脛
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * K.stepPx, x = cx + sg * hh * 0.5;
    s.part(() => s.limb(x, hem - 5, x + sg * 0.4, fy - 1 - lift, K.limb + 0.8, K.limb + 0.3, V.boot));
  }
  // 長裙的藍色後片，兩側露出一點象牙白
  s.part(() => {
    s.poly([[cx - hh * 0.75, hp - 1], [cx + hh * 0.75, hp - 1], ...zig(cx + hh * 0.6 + fl * 0.5 + lag * 0.3, cx - hh * 0.6 - fl * 0.5 + lag * 0.3, hem - 1, 2, 4)], V.ivory);
    s.poly([[cx - hh - 0.5, hp - 1], [cx + hh + 0.5, hp - 1], ...zig(cx + hh + fl + lag * 0.5, cx - hh - fl + lag * 0.5, hem, 2, 8)], V.blue);
  });
  // 背甲、金色腰線、銀色腰甲
  s.part(() => {
    s.poly([[cx - sh + 1.5, sy], [cx + sh - 1.5, sy], [cx + hh - 0.5, hp], [cx - hh + 0.5, hp]], V.ivory);
    s.px(cx - 2, hp - 1, V.gold, 4, 1);
    for (const sg of [-1, 1]) s.poly([[cx + sg * (hh + 1.5), hp - 1], [cx + sg * (hh - 1.5), hp - 1], [cx + sg * (hh - 0.5), hp + 3.5], [cx + sg * (hh + 2.5), hp + 2.5]], V.silver);
  });
  // 左手（畫面左側）自然垂在身側
  arm(s, K, cx - sh, sy + 1.5, cx - sh - 0.8 + m.stride * 0.8, sy + 1.5 + hang(K), 1, V.skin, V.silver);
  // 持劍手（畫面右側）與長劍
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx + sh, sy + 1.5, by(sw, cx + sh + 1.2, cx + sh + 3.5, cx + sh - 3), by(sw, sy + 1.5 + hang(K), sy - 3, sy - 1), -1, V.skin, V.silver);
  if (f.armed) sword(s, hand.hx, hand.hy, by(sw, 68, -70, -40), K.blade, { ...V_SWORD });
  // 深藍披布蓋住背
  s.part(() => s.poly([[cx - sh + 0.5, sy + 0.5], [cx + sh - 0.5, sy + 0.5], [cx + sh + fl * 0.5 + lag, hem - 4], ...zig(cx + sh + fl * 0.4 + lag, cx - sh - fl * 0.4 + lag * 0.7, hem - 1, 2, 6), [cx - sh - fl * 0.5 + lag * 0.7, hem - 4]], V.blueDeep, 0.1));
  // 銀羽肩甲
  for (const sg of [-1, 1]) s.part(() => {
    s.blob(cx + sg * sh, sy + 0.6, 2.7, 2.2, V.silver, 0.25);
    s.px(cx + sg * (sh + 3) - (sg < 0 ? 0 : 1), sy + 2, s.tone(V.silver, 0));
  });
  // 頭的背面：整顆金髮，長髮披在披布上，頭飾的雙翼從兩側露出來
  s.part(() => {
    const hl = Math.min(hr, 5);
    s.blob(cx, hy, hr * 1.06, hr * 1.06, V.hair, 0.15);
    s.poly([[cx - hr, hy], [cx + hr, hy], [cx + hr + hl * 0.3 + lag * 0.5, hy + hl * 2.2], ...zig(cx + hr * 0.8 + lag * 0.8, cx - hr * 0.8 + lag * 0.8, hy + hl * 3.6, 1.5, 4), [cx - hr - hl * 0.3 + lag * 0.5, hy + hl * 2.2]], V.hair, -0.05);
    for (let y = Math.round(hy + hr); y < hy + hl * 3.2; y += 2) s.px(cx - 0.5 + lag * 0.4, y, s.tone(V.hair, -1)); // 髮束中線
  });
  s.part(() => {
    for (const sg of [-1, 1]) s.poly([[cx + sg * hr * 0.75, hy - hr * 0.85], [cx + sg * hr * 2.0, hy - hr * 1.6], [cx + sg * hr * 1.75, hy - hr * 0.75], [cx + sg * hr * 1.05, hy - hr * 0.25]], V.silver, 0.5);
  });
  return done(f);
}
