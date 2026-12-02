// 星屑（hero.cinderloom）的新風格外觀：正面、側面、背面。造型照角色圖（hero_references/hero.cinderloom.png）。
// 年輕女性：銀紫色短波浪髮、寬檐紫色巫師帽（金月扣）、收腰的深紫外套（金邊，下擺像裙子一樣展開，紫紅內襯）、細腿短跟靴、浮在掌上的星晶。
// 呼叫者：hero_styled.js 的登錄表。共用畫法：hero_kit.js。
import { by, zig } from "./style_kit.js";
import { face, legs, arm, frame, hang, done } from "./hero_kit.js";

const C = { skin: "#f3d3bd", hair: "#cdc1e8", hat: "#4d2f7e", hatBand: "#2f1c52", gold: "#e0bb5e", coat: "#352862", lining: "#8e3272", blouse: "#8a55ad", pants: "#2e2a44", boot: "#17161c", star: "#b06ae0", starLight: "#f3e0ff" };

export function paintCinderloom(pose) {
  const f = frame(pose);
  return pose.facing === "side" ? side(f) : pose.facing === "up" ? back(f) : front(f);
}

/** 浮在掌上的星晶（十字星＋亮心），會發光。出手時不畫在圖裡：draw_world.js 畫在瞄準方向。 */
function star(f, x, y) {
  const s = f.s, bob = f.m.breathe > 0 ? 1 : 0; // 輕輕上下浮
  x = Math.round(x); y = Math.round(y) - bob;
  s.part(() => {
    s.px(x, y - 3, C.star, 1, 7); s.px(x - 3, y, C.star, 7, 1); s.px(x - 1, y - 1, C.star, 3, 3);
    s.px(x, y - 1, C.starLight, 1, 3); s.px(x - 1, y, C.starLight, 3, 1);
  });
  s.light(x + 0.5, y + 0.5, 4, [190, 120, 255]);
}

/** 細腿與短跟靴（三個朝向共用）。 */
const LEGS = { gap: 2, pants: C.pants, boot: C.boot, bootH: 2.5 };

/** 巫師帽：往一側倒的尖頂＋寬帽檐＋深色帽帶。tip＝尖端往哪邊倒（1 畫面右、-1 畫面左）；charm＝畫金月扣。 */
function hat(f, x, tip, charm) {
  const { s, hr, hy, lag } = f, y = hy - hr * 0.62;
  s.part(() => {
    s.poly([[x - hr * 0.95, y], [x + hr * 0.95, y], [x + tip * hr * 0.75, y - 4], [x + tip * hr * 1.5 + lag * 0.5, y - 8.5], [x + tip * hr * 0.2, y - 7], [x - tip * hr * 0.6, y - 4.5]], C.hat, 0.1);
    s.blob(x, y, hr + 6, 1.9, C.hat, 0.25);
    s.px(x - hr * 0.8, y - 2.6, C.hatBand, Math.round(hr * 1.6), 1);
    if (charm) s.px(x - 1, y - 3.2, C.gold, 2, 2);
  });
}

function front(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, hh, fl, lag } = f;
  const sh = f.sh - 1, waist = hp - 1, coatHem = hem - 5; // 肩比預設窄一點、外套下擺到膝上
  // 外套後擺（紫紅內襯）：從腰往外展開
  s.part(() => s.poly([[cx - hh, waist], [cx + hh, waist], ...zig(cx + hh + fl + 1 + lag, cx - hh - fl - 1 + lag, coatHem + 2, 2.5, 6)], C.lining, -0.2));
  legs(f, false, { ...LEGS, top: hp + 2 });
  // 外套前擺：左右兩片，中間開衩露出腿；下襬金邊
  for (const sg of [-1, 1]) s.part(() => {
    const out = cx + sg * (hh + fl * 0.9) + lag * 0.6, inn = cx + sg * 2.6 + lag * 0.3, mid = (out + inn) / 2;
    s.poly([[cx, waist], [cx + sg * (hh - 0.5), waist], [out, coatHem - 1], [mid, coatHem + 1], [inn, coatHem - 2]], C.coat, sg < 0 ? 0.1 : -0.1);
    s.stroke(out, coatHem - 1, mid, coatHem + 1, C.gold); s.stroke(mid, coatHem + 1, inn, coatHem - 2, C.gold);
  });
  // 上身：收腰的外套、V 領露出紫色內衫、金腰帶
  s.part(() => {
    s.poly([[cx - sh + 1, sy], [cx + sh - 1, sy], [cx + hh - 1.5, waist], [cx - hh + 1.5, waist]], C.coat);
    s.poly([[cx - 2.5, sy - 1.5], [cx + 2.5, sy - 1.5], [cx + 2, sy], [cx, sy + 5], [cx - 2, sy]], C.blouse, 0.2);
    s.poly([[cx - 2, sy - 1.5], [cx + 2, sy - 1.5], [cx, sy + 2.5]], C.skin, 0.3); // 脖子與領口（下巴下面不能是深色，會像鬍子）
    s.stroke(cx - 3, sy, cx - 0.5, sy + 5.5, C.gold); s.stroke(cx + 2.5, sy, cx, sy + 5.5, C.gold);
    s.px(cx - hh + 1.5, waist, C.gold, Math.round(hh * 2 - 3), 1);
  });
  // 左手（畫面右側）垂在身側：喇叭袖
  const free = arm(s, K, cx + sh, sy + 1.5, cx + sh + 1 - m.stride * 0.8, sy + 1.5 + hang(K), -1, C.coat, C.coat, 1.2);
  s.px(free.hx - 1, free.hy + 1, C.skin, 2, 1);
  // 托著星晶的手（畫面左側）：前臂往外抬、掌心朝上
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx - sh, sy + 1.5, by(sw, cx - sh - 3.5, cx - sh - 2, cx - sh + 2), by(sw, sy + 6.5, sy + 1, hp), 1, C.coat, C.coat, 1.2);
  s.px(hand.hx - 1.5, hand.hy - 1, C.skin, 2, 1);
  if (f.armed) star(f, hand.hx - 1, hand.hy - 6);
  // 頭：短波浪銀紫髮（兩側髮束垂到下巴、髮尾外翹），再開臉的窗
  s.part(() => {
    s.blob(cx, hy, hr * 1.08, hr * 1.08, C.hair, 0.15);
    for (const sg of [-1, 1]) {
      s.limb(cx + sg * (hr - 0.3), hy + 1, cx + sg * (hr + 0.3), hy + hr * 1.2, 2.6, 2, C.hair, sg < 0 ? 0.2 : -0.2);
      s.px(cx + sg * (hr + 1.2) - 0.5, hy + hr * 1.3, s.tone(C.hair, sg < 0 ? 1 : 0));
    }
  });
  face(f, false, C.skin);
  s.px(cx - 2, Math.round(hy + hr * 0.9), C.skin, 4, 2); // 下巴接到脖子（頭髮的暗面留在下巴會像鬍子）
  s.px(cx + hr * 0.85, hy + hr * 1.0, C.gold); // 耳環
  hat(f, cx, 1, true);
  return done(f);
}

function side(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, hh, fl, trail: tl } = f;
  const sh = f.sh - 1, waist = hp - 1, coatHem = hem - 5;
  // 外套後擺拖在身後（紫紅內襯）
  s.part(() => s.poly([[cx - hh * 0.6, waist], [cx + 1, waist], [cx + 0.5, coatHem - 2], ...zig(cx, cx - hh - fl - 1 + tl, coatHem + 2, 2.5, 4), [cx - hh - fl * 0.4 + tl * 0.7, coatHem - 7]], C.lining, -0.2));
  legs(f, true, { ...LEGS, top: hp + 2 });
  // 外套下擺：前短後長、金邊
  s.part(() => {
    const fr = cx + hh * 0.5 + fl * 0.35, bk = cx - hh * 0.7 - fl * 0.8 + tl * 0.7;
    s.poly([[cx - hh * 0.5, waist], [cx + hh * 0.5, waist], [fr, coatHem - 3], ...zig(fr - 1, bk, coatHem, 2, 4)], C.coat);
    for (let x = Math.round(bk) + 2; x < fr - 1; x += 2) s.px(x, coatHem - 3, C.gold);
  });
  // 上身：收腰、前襟一條紫、金腰帶
  s.part(() => {
    s.poly([[cx - sh * 0.45, sy], [cx + sh * 0.5, sy], [cx + hh * 0.45, waist], [cx - hh * 0.5, waist]], C.coat);
    s.stroke(cx + sh * 0.5 - 1, sy + 0.5, cx + hh * 0.45 - 1, waist - 1, C.blouse);
    s.px(cx - hh * 0.5, waist, C.gold, Math.round(hh), 1);
  });
  // 頭：短髮往後蓬、臉的窗開在前側
  s.part(() => {
    s.blob(cx - 0.3, hy, hr * 1.08, hr * 1.08, C.hair, 0.15);
    s.limb(cx - hr * 0.55, hy + 1, cx - hr * 0.75 + tl * 0.3, hy + hr * 1.25, 3.6, 2.4, C.hair, -0.1);
    s.px(cx - hr * 1.3 + tl * 0.3, hy + hr * 1.3, s.tone(C.hair, 0));
  });
  face(f, true, C.skin);
  s.px(cx + hr * 0.3, sy - 1, C.skin, 2, 1); // 脖子
  s.px(cx - hr * 0.05, hy + hr * 0.95, C.gold); // 耳環
  hat({ ...f, lag: tl }, cx + 0.5, -1, false);
  // 托著星晶的手：前臂往前抬、掌心朝上
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx, sy + 1.5, by(sw, cx + sh * 0.5 + 3.5, cx - 1, cx + sh + 4), by(sw, hp - 2.5, sy + 3, sy + 4), -1, C.coat, C.coat, 1.2);
  s.px(hand.hx, hand.hy - 1, C.skin, 2, 1);
  if (f.armed) star(f, hand.hx + 2, hand.hy - 6);
  return done(f);
}

/** 背面：外套整片的後擺、短髮的髮尾露在帽檐下；托星晶的手換到畫面右側。 */
function back(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, hh, fl, lag } = f;
  const sh = f.sh - 1, waist = hp - 1, coatHem = hem - 5;
  legs(f, false, { ...LEGS, top: hp + 2 });
  // 外套後擺：整片展開、金邊、兩顆小星紋
  s.part(() => {
    const l = cx - hh - fl - 1 + lag, r = cx + hh + fl + 1 + lag;
    s.poly([[cx - hh + 1, waist], [cx + hh - 1, waist], ...zig(r, l, coatHem + 1, 2.5, 6)], C.coat);
    for (let x = Math.round(l) + 2; x < r - 1; x += 2) s.px(x, coatHem - 3, C.gold);
    s.px(cx - 3 + lag * 0.4, waist + 5, C.gold); s.px(cx + 2 + lag * 0.4, waist + 8, C.gold);
  });
  // 上身的背面、金腰帶
  s.part(() => {
    s.poly([[cx - sh + 1, sy], [cx + sh - 1, sy], [cx + hh - 1.5, waist], [cx - hh + 1.5, waist]], C.coat);
    s.px(cx - hh + 1.5, waist, C.gold, Math.round(hh * 2 - 3), 1);
  });
  // 左手（畫面左側）垂在身側；托星晶的手（畫面右側）
  const free = arm(s, K, cx - sh, sy + 1.5, cx - sh - 1 + m.stride * 0.8, sy + 1.5 + hang(K), 1, C.coat, C.coat, 1.2);
  s.px(free.hx - 1, free.hy + 1, C.skin, 2, 1);
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx + sh, sy + 1.5, by(sw, cx + sh + 3.5, cx + sh + 2, cx + sh - 1), by(sw, sy + 6.5, sy + 1, sy - 1), -1, C.coat, C.coat, 1.2);
  s.px(hand.hx - 0.5, hand.hy - 1, C.skin, 2, 1);
  if (f.armed) star(f, hand.hx + 1, hand.hy - 6);
  // 頭的背面：整顆短髮，髮尾一排外翹
  s.part(() => {
    s.blob(cx, hy, hr * 1.08, hr * 1.08, C.hair, 0.15);
    s.poly([[cx - hr - 0.5, hy], [cx + hr + 0.5, hy], ...zig(cx + hr + 1.2, cx - hr - 1.2, hy + hr * 1.35, 1.5, 4)], C.hair, -0.05);
  });
  hat(f, cx, -1, false);
  return done(f);
}
