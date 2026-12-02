// 硝徑（hero.flinttrail）的新風格外觀：正面、側面、背面。造型照角色圖（hero_references/hero.flinttrail.png）。
// 年長的槍手：銀白短髮與短鬚、靛藍寬檐帽（紫帽帶）、棕色外套與斜背彈帶、紫色腰巾、長靴、破舊的靛藍披風、長步槍。
// 呼叫者：hero_styled.js 的登錄表。共用畫法：hero_kit.js。
import { lerp, by, zig } from "./style_kit.js";
import { face, legs, arm, pole, aim, frame, hang, done } from "./hero_kit.js";

const F = { skin: "#e0b594", hair: "#d8d8dc", hat: "#2e2950", band: "#7a4590", coat: "#644838", coatDeep: "#4c3629", shirt: "#dccfb2", sash: "#6f4082", brass: "#d0a045", pants: "#51403a", boot: "#33251e", cape: "#3d3778", wood: "#80502c", steel: "#a2a8b2" };
const LEGS = { pants: F.pants, boot: F.boot, bootH: 6, trim: F.brass };

export function paintFlinttrail(pose) {
  const f = frame(pose);
  return pose.facing === "side" ? side(f) : pose.facing === "up" ? back(f) : front(f);
}

/** 長步槍：手握在 (hx,hy)，槍口朝 ang（度）。槍托在手後面、槍管在前面。出手時不畫在圖裡。 */
function rifle(s, hx, hy, ang) {
  const [ux, uy] = aim(ang);
  s.part(() => {
    s.limb(hx - ux * 7, hy - uy * 7, hx - ux * 2, hy - uy * 2, 3.2, 2.2, F.wood); // 槍托
    pole(s, hx - ux * 2, hy - uy * 2, hx + ux * 6, hy + uy * 6, F.wood); // 護木
    pole(s, hx + ux * 6, hy + uy * 6, hx + ux * 17, hy + uy * 17, F.steel); // 槍管
    s.px(hx + ux * 2 - 0.5, hy + uy * 2 - 0.5, F.brass); // 扳機護環
  });
}

/** 寬檐帽：平頂＋寬帽檐＋紫帽帶。x＝頭的中心。 */
function hat(f, x) {
  const { s, hr, hy } = f, y = hy - hr * 0.6;
  s.part(() => {
    s.blob(x, y - 2.4, hr * 0.92, 3, F.hat, 0.1);
    s.blob(x, y, hr + 4.5, 1.8, F.hat, 0.25);
    s.px(x - hr * 0.8, y - 2.4, F.band, Math.round(hr * 1.6), 1);
  });
}

function front(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, sh, hh, fl, lag } = f;
  // 破舊的靛藍披風（背後，偏畫面右側）
  s.part(() => s.poly([[cx - sh + 1, sy + 1], [cx + sh + 1.5, sy], [cx + sh + fl * 0.9 + lag, hem - 5], ...zig(cx + sh + fl * 0.7 + lag, cx - 2 + lag * 0.6, hem - 1, 3, 5), [cx - sh, sy + 7]], F.cape, -0.1));
  legs(f, false, { ...LEGS, top: hp + 1, gap: hh * 0.5, w: K.limb + 0.5 });
  // 外套下襬（兩片）
  s.part(() => s.poly([[cx - hh - 0.5, hp - 1], [cx + hh + 0.5, hp - 1], [cx + hh + 1.5 + lag * 0.3, hp + 6], [cx + 1.5, hp + 5], [cx, hp + 2.5], [cx - 1.5, hp + 5], [cx - hh - 1.5 + lag * 0.3, hp + 6]], F.coatDeep));
  // 上身：棕色外套、米色領口、斜背彈帶、紫色腰巾
  s.part(() => {
    s.poly([[cx - sh + 1, sy], [cx + sh - 1, sy], [cx + hh, hp], [cx - hh, hp]], F.coat);
    s.poly([[cx - 2, sy], [cx + 2, sy], [cx, sy + 3]], F.shirt, 0.2);
    s.stroke(cx + sh - 2, sy + 1, cx - hh + 0.5, hp - 2.5, s.tone(F.coatDeep, -1));
    for (let k = 0.15; k < 1; k += 0.28) s.px(lerp(cx + sh - 2, cx - hh + 0.5, k), lerp(sy + 1, hp - 2.5, k), F.brass); // 彈殼
    s.poly([[cx - hh - 0.5, hp - 2], [cx + hh + 0.5, hp - 2], [cx + hh + 0.5, hp + 0.6], [cx - hh - 0.5, hp + 0.6]], F.sash);
    s.poly([[cx + 1, hp], [cx + 3.5, hp], [cx + 3.5 + lag * 0.4, hp + 6], [cx + 1.5 + lag * 0.4, hp + 5]], F.sash, -0.3); // 垂下的腰巾
  });
  // 左手（畫面右側）垂在身側：袖子捲到手肘
  arm(s, K, cx + sh, sy + 1.5, cx + sh + 0.8 - m.stride * 0.8, sy + 1.5 + hang(K), -1, F.coat, F.skin);
  // 持槍手（畫面左側）：槍口朝上靠在身側
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx - sh, sy + 1.5, by(sw, cx - sh - 1.5, cx - sh - 2.5, cx - sh + 2.5), by(sw, sy + 1.5 + hang(K) * 0.85, sy + 4, hp + 1), 1, F.coat, F.skin);
  if (f.armed) rifle(s, hand.hx, hand.hy, by(sw, -104, -96, 62));
  // 頭：銀白短髮、短鬚、寬檐帽
  s.part(() => s.blob(cx, hy, hr * 1.04, hr * 1.04, F.hair, 0.15));
  face(f, false, F.skin);
  s.blob(cx, hy + hr * 0.88, hr * 0.5, hr * 0.26, F.hair, -0.1);
  hat(f, cx);
  return done(f);
}

function side(f) {
  const { s, K, cx, hr, hy, sy, hp, hem, sh, hh, fl, trail: tl } = f;
  // 披風拖在身後
  s.part(() => s.poly([[cx - 2, sy], [cx + 1, sy], [cx, hp], ...zig(cx - 1 + tl * 0.3, cx - hh - fl + tl, hem - 1, 3, 4), [cx - hh - fl * 0.5 + tl * 0.8, hem - 9], [cx - sh * 0.7, sy + 5]], F.cape, -0.1));
  legs(f, true, { ...LEGS, top: hp + 1, w: K.limb + 0.5 });
  s.part(() => s.poly([[cx - hh * 0.6, hp - 1], [cx + hh * 0.6, hp - 1], [cx + hh * 0.7, hp + 5], [cx - hh * 0.9 + tl * 0.3, hp + 6]], F.coatDeep)); // 外套下襬
  // 上身：外套、彈帶、腰巾
  s.part(() => {
    s.poly([[cx - sh * 0.45, sy], [cx + sh * 0.5, sy], [cx + hh * 0.6, hp], [cx - hh * 0.55, hp]], F.coat);
    s.stroke(cx - 1.5, sy + 1, cx + hh * 0.5, hp - 2.5, F.brass);
    s.poly([[cx - hh * 0.6, hp - 2], [cx + hh * 0.7, hp - 2], [cx + hh * 0.7, hp + 0.6], [cx - hh * 0.6, hp + 0.6]], F.sash);
    s.poly([[cx - 1.5, hp], [cx + 1, hp], [cx + 0.5 + tl * 0.4, hp + 6], [cx - 1.5 + tl * 0.4, hp + 5]], F.sash, -0.3);
  });
  // 頭
  s.part(() => s.blob(cx, hy, hr * 1.04, hr * 1.04, F.hair, 0.15));
  face(f, true, F.skin);
  s.blob(cx + hr * 0.55, hy + hr * 0.88, hr * 0.4, hr * 0.26, F.hair, -0.1);
  hat(f, cx + 0.5);
  // 持槍手：槍口斜向前上方
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx, sy + 1.5, by(sw, cx + sh * 0.5 + 1.5, cx - 1, cx + sh + 4), by(sw, hp - 1, sy + 4, sy + 4), -1, F.coat, F.skin);
  if (f.armed) rifle(s, hand.hx, hand.hy, by(sw, -68, -95, 0));
  return done(f);
}

/** 背面：披風披在背上（偏畫面左側）；持槍手換到畫面右側。 */
function back(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, sh, hh, fl, lag } = f;
  legs(f, false, { ...LEGS, top: hp + 1, gap: hh * 0.5, w: K.limb + 0.5 });
  s.part(() => s.poly([[cx - hh - 0.5, hp - 1], [cx + hh + 0.5, hp - 1], [cx + hh + 1.5 + lag * 0.3, hp + 6], [cx, hp + 5], [cx - hh - 1.5 + lag * 0.3, hp + 6]], F.coatDeep)); // 外套下襬
  s.part(() => {
    s.poly([[cx - sh + 1, sy], [cx + sh - 1, sy], [cx + hh, hp], [cx - hh, hp]], F.coat);
    s.stroke(cx - sh + 2, sy + 1, cx + hh - 0.5, hp - 2.5, s.tone(F.coatDeep, -1)); // 彈帶的背帶
    s.poly([[cx - hh - 0.5, hp - 2], [cx + hh + 0.5, hp - 2], [cx + hh + 0.5, hp + 0.6], [cx - hh - 0.5, hp + 0.6]], F.sash);
  });
  arm(s, K, cx - sh, sy + 1.5, cx - sh - 0.8 + m.stride * 0.8, sy + 1.5 + hang(K), 1, F.coat, F.skin);
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx + sh, sy + 1.5, by(sw, cx + sh + 1.5, cx + sh + 2.5, cx + sh - 2), by(sw, sy + 1.5 + hang(K) * 0.85, sy + 4, sy - 1), -1, F.coat, F.skin);
  if (f.armed) rifle(s, hand.hx, hand.hy, by(sw, -76, -84, -62));
  // 披風披在背上
  s.part(() => s.poly([[cx - sh - 1.5, sy], [cx + sh - 1, sy + 1], [cx + 3 + lag * 0.6, hem - 4], ...zig(cx + 2 + lag * 0.6, cx - sh - fl * 0.7 + lag, hem - 1, 3, 5), [cx - sh - fl * 0.9 + lag, hem - 5]], F.cape, 0.05));
  s.part(() => s.blob(cx, hy, hr * 1.04, hr * 1.04, F.hair, 0.15));
  hat(f, cx);
  return done(f);
}
