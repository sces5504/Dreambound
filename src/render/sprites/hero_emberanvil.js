// 赤鐵（hero.emberanvil）的新風格外觀：正面、側面、背面。造型照角色圖（hero_references/hero.emberanvil.png）。
// 魁梧的鐵匠：亂翹的紅髮與大鬍子、皮甲與扣帶、捲起的米色袖子、大手套、皮條戰裙與紅色垂布、破舊的紅披風（日輪銅扣）、日輪紋的大鍛錘。
// 呼叫者：hero_styled.js 的登錄表。共用畫法：hero_kit.js。
import { by, zig } from "./style_kit.js";
import { face, legs, arm, pole, aim, frame, hang, done } from "./hero_kit.js";

const E = { skin: "#dba882", hair: "#bd4c2a", leather: "#4e3c33", strap: "#93703c", brass: "#e0aa45", shirt: "#dccdaa", tabard: "#92362a", cape: "#82271f", glove: "#5e4436", pants: "#3c302b", boot: "#33261f", iron: "#8f8780", ironDeep: "#5e5750", haft: "#6e4c36", ember: "#ffa040" };
const LEGS = { pants: E.pants, boot: E.boot, bootH: 5, trim: E.strap };
const BULK = 1.5; // 肩比預設寬多少（魁梧）

export function paintEmberanvil(pose) {
  const f = frame(pose);
  return pose.facing === "side" ? side(f) : pose.facing === "up" ? back(f) : front(f);
}

/** 大鍛錘：手握在 (hx,hy)，錘頭朝 ang（度）、離手 len。錘面有發亮的日輪紋。出手時不畫在圖裡。 */
function hammer(s, hx, hy, ang, len) {
  const [ux, uy] = aim(ang), tx = Math.round(hx + ux * len), ty = Math.round(hy + uy * len);
  s.part(() => {
    pole(s, hx - ux * 3, hy - uy * 3, tx, ty, E.haft);
    s.px(tx - 4, ty - 3, E.iron, 9, 6);
    s.px(tx - 4, ty + 1, E.ironDeep, 9, 2); s.px(tx - 4, ty - 3, s.tone(E.iron, 1), 9, 1);
    s.px(tx - 1, ty - 1, E.ember, 2, 2);
  });
  s.light(tx, ty, 2.5, [255, 150, 60]);
}

/** 亂翹的紅髮（頭頂一排尖）。 */
function wildHair(f, x) {
  const { s, hr, hy } = f;
  s.part(() => {
    s.blob(x, hy, hr * 1.1, hr * 1.1, E.hair, 0.15);
    s.poly([[x - hr * 1.1, hy - hr * 0.2], ...zig(x - hr * 1.15, x + hr * 1.15, hy - hr * 0.95, 2.2, 6).map(([px, py], i) => [px, py + (i % 2 ? 0 : -1.5) + 2.2]), [x + hr * 1.1, hy - hr * 0.2]], E.hair, 0.2);
  });
}

function front(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, hh, fl, lag } = f;
  const sh = f.sh + BULK, wide = hh + 1;
  // 破舊的紅披風（背後，偏畫面右側）
  s.part(() => s.poly([[cx - sh + 2, sy + 1], [cx + sh + 1.5, sy], [cx + sh + fl * 0.8 + lag, hem - 8], ...zig(cx + sh + fl * 0.6 + lag, cx - 1 + lag * 0.6, hem - 5, 3, 5), [cx - sh + 1, sy + 7]], E.cape, -0.15));
  legs(f, false, { ...LEGS, top: hp + 1, gap: wide * 0.5, w: K.limb + 1 });
  // 皮條戰裙＋中間的紅色垂布
  s.part(() => {
    s.poly([[cx - wide - 0.5, hp - 1], [cx + wide + 0.5, hp - 1], ...zig(cx + wide + 1 + lag * 0.3, cx - wide - 1 + lag * 0.3, hp + 6, 2, 6)], E.leather, -0.1);
    s.poly([[cx - 2, hp], [cx + 2, hp], [cx + 2 + lag * 0.4, hp + 8], [cx + lag * 0.4, hp + 10], [cx - 2 + lag * 0.4, hp + 8]], E.tabard);
  });
  // 上身：皮甲、斜扣帶、寬腰帶與銅扣
  s.part(() => {
    s.poly([[cx - sh + 1, sy], [cx + sh - 1, sy], [cx + wide + 0.5, hp], [cx - wide - 0.5, hp]], E.leather);
    s.stroke(cx - sh + 2.5, sy + 1, cx + wide - 0.5, hp - 3, E.strap); s.px(cx, sy + 3.5, E.brass);
    s.px(cx - wide - 0.5, hp - 2, E.strap, Math.round(wide * 2 + 1), 2);
    s.px(cx - 1.5, hp - 2.5, E.brass, 3, 3);
  });
  // 左手（畫面右側）垂在身側：捲起的米色袖子、粗前臂、大手套
  const free = arm(s, K, cx + sh, sy + 2, cx + sh + 1 - m.stride * 0.8, sy + 2 + hang(K), -1, E.shirt, E.skin, 0.8);
  s.blob(free.hx, free.hy + 0.3, 1.9, 1.9, E.glove);
  // 持錘手（畫面左側）：錘頭著地、手扶著錘柄
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx - sh, sy + 2, by(sw, cx - sh - 2, cx - sh - 3.5, cx - sh + 3), by(sw, sy + 2 + hang(K) * 0.8, sy - 2, hp + 2), 1, E.shirt, E.skin, 0.8);
  if (f.armed) hammer(s, hand.hx, hand.hy, by(sw, 96, 250, 50), by(sw, fy - 3.5 - hand.hy, 12, 12));
  s.blob(hand.hx, hand.hy, 1.9, 1.9, E.glove);
  // 披風的領口繞過雙肩，胸前一枚日輪銅扣
  s.part(() => {
    s.poly([[cx - sh - 1, sy - 1], [cx + sh + 1, sy - 1], [cx + sh - 0.5, sy + 2.5], [cx, sy + 1], [cx - sh + 0.5, sy + 2.5]], E.cape, 0.2);
    s.px(cx + 2, sy, E.brass, 2, 2);
  });
  // 頭：亂翹的紅髮、大鬍子
  wildHair(f, cx);
  face(f, false, E.skin);
  s.part(() => s.blob(cx, hy + hr * 0.98, hr * 0.8, hr * 0.42, E.hair, -0.05));
  return done(f);
}

function side(f) {
  const { s, K, cx, hr, hy, sy, hp, hem, fy, hh, fl, trail: tl } = f;
  const sh = f.sh + BULK, wide = hh + 1;
  // 披風拖在身後
  s.part(() => s.poly([[cx - 2, sy], [cx + 1, sy], [cx, hp], ...zig(cx - 1 + tl * 0.3, cx - wide - fl * 0.8 + tl, hem - 5, 3, 4), [cx - sh * 0.7, sy + 5]], E.cape, -0.15));
  legs(f, true, { ...LEGS, top: hp + 1, w: K.limb + 1 });
  // 戰裙與紅色垂布
  s.part(() => {
    s.poly([[cx - wide * 0.7, hp - 1], [cx + wide * 0.7, hp - 1], ...zig(cx + wide * 0.8, cx - wide * 0.9 + tl * 0.3, hp + 6, 2, 4)], E.leather, -0.1);
    s.poly([[cx + 0.5, hp], [cx + wide * 0.8, hp], [cx + wide * 0.8 + tl * 0.3, hp + 9], [cx + 1 + tl * 0.3, hp + 8]], E.tabard);
  });
  // 上身（側面也厚）、腰帶
  s.part(() => {
    s.poly([[cx - sh * 0.5, sy], [cx + sh * 0.55, sy], [cx + wide * 0.7, hp], [cx - wide * 0.7, hp]], E.leather);
    s.px(cx - wide * 0.7, hp - 2, E.strap, Math.round(wide * 1.4), 2);
  });
  // 頭
  wildHair(f, cx - 0.3);
  face(f, true, E.skin);
  s.part(() => s.blob(cx + hr * 0.45, hy + hr * 0.98, hr * 0.62, hr * 0.42, E.hair, -0.05));
  // 肩上的披風領
  s.part(() => s.poly([[cx - sh * 0.8, sy - 1], [cx + sh * 0.5, sy - 1], [cx + sh * 0.35, sy + 2.5], [cx - sh * 0.9, sy + 4]], E.cape, 0.2));
  // 持錘手：錘頭著地在身前
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx, sy + 2, by(sw, cx + sh * 0.5 + 1, cx - sh * 0.8, cx + sh + 4), by(sw, sy + 2 + hang(K) * 0.8, sy - 4, sy + 4), -1, E.shirt, E.skin, 0.8);
  if (f.armed) hammer(s, hand.hx, hand.hy, by(sw, 78, -112, 40), by(sw, fy - 3.5 - hand.hy, 12, 12));
  s.blob(hand.hx, hand.hy, 1.9, 1.9, E.glove);
  return done(f);
}

/** 背面：披風披在背上（偏畫面左側）；持錘手換到畫面右側。 */
function back(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, hh, fl, lag } = f;
  const sh = f.sh + BULK, wide = hh + 1;
  legs(f, false, { ...LEGS, top: hp + 1, gap: wide * 0.5, w: K.limb + 1 });
  s.part(() => s.poly([[cx - wide - 0.5, hp - 1], [cx + wide + 0.5, hp - 1], ...zig(cx + wide + 1 + lag * 0.3, cx - wide - 1 + lag * 0.3, hp + 6, 2, 6)], E.leather, -0.1));
  s.part(() => {
    s.poly([[cx - sh + 1, sy], [cx + sh - 1, sy], [cx + wide + 0.5, hp], [cx - wide - 0.5, hp]], E.leather);
    s.stroke(cx + sh - 2.5, sy + 1, cx - wide + 0.5, hp - 3, E.strap);
    s.px(cx - wide - 0.5, hp - 2, E.strap, Math.round(wide * 2 + 1), 2);
  });
  const free = arm(s, K, cx - sh, sy + 2, cx - sh - 1 + m.stride * 0.8, sy + 2 + hang(K), 1, E.shirt, E.skin, 0.8);
  s.blob(free.hx, free.hy + 0.3, 1.9, 1.9, E.glove);
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx + sh, sy + 2, by(sw, cx + sh + 2, cx + sh + 3.5, cx + sh - 2), by(sw, sy + 2 + hang(K) * 0.8, sy - 2, sy - 1), -1, E.shirt, E.skin, 0.8);
  if (f.armed) hammer(s, hand.hx, hand.hy, by(sw, 84, -70, -50), by(sw, fy - 3.5 - hand.hy, 12, 12));
  s.blob(hand.hx, hand.hy, 1.9, 1.9, E.glove);
  // 披風披在背上
  s.part(() => s.poly([[cx - sh - 1, sy - 1], [cx + sh + 1, sy - 1], [cx + sh - 1, sy + 3], [cx + 2 + lag * 0.6, hem - 8], ...zig(cx + 1 + lag * 0.6, cx - sh - fl * 0.6 + lag, hem - 5, 3, 5), [cx - sh - fl * 0.8 + lag, hem - 8]], E.cape, 0.05));
  wildHair(f, cx);
  return done(f);
}
