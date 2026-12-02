// 寒鑄（hero.rimeforge）的新風格外觀：正面、側面、背面。造型照角色圖（hero_references/hero.rimeforge.png）。
// 深膚色、及肩的黑色捲髮、藍色毛線帽與護目鏡、深藍長外套（青綠內襯）、單肩白毛皮、腰帶、頂端嵌冰晶的黑木長杖。
// 呼叫者：hero_styled.js 的登錄表。共用畫法：hero_kit.js。
import { by, zig } from "./style_kit.js";
import { face, legs, arm, pole, aim, frame, hang, done } from "./hero_kit.js";

const M = { skin: "#8a5a3e", hair: "#1e1c22", beanie: "#33457a", lens: "#a8e0f0", coat: "#2c3670", coatDeep: "#232a58", lining: "#2f9a90", belt: "#6a5240", brass: "#d0a045", fur: "#ece8de", pants: "#22242e", boot: "#3a2e28", glove: "#5a4034", staff: "#34343e", crystal: "#6fd0ff", crystalLight: "#e4faff" };
const LEGS = { pants: M.pants, boot: M.boot, bootH: 4, trim: M.brass };

export function paintRimeforge(pose) {
  const f = frame(pose);
  return pose.facing === "side" ? side(f) : pose.facing === "up" ? back(f) : front(f);
}

/** 冰晶長杖：手握在 (hx,hy)，杖頭朝 ang（度）；below／above＝手的下方、上方各多長。出手時不畫在圖裡。 */
function staff(s, hx, hy, ang, below, above) {
  const [ux, uy] = aim(ang), tx = hx + ux * above, ty = hy + uy * above;
  s.part(() => {
    pole(s, hx - ux * below, hy - uy * below, tx, ty, M.staff);
    s.poly([[tx, ty - 3.5], [tx + 2.2, ty], [tx, ty + 2.5], [tx - 2.2, ty]].map(([x, y]) => [x + ux * 2 + 0.5, y + uy * 2]), M.crystal, 0.2); // 冰晶
    s.px(tx + ux * 2, ty + uy * 2 - 1, M.crystalLight);
  });
  s.light(tx + ux * 2 + 0.5, ty + uy * 2, 3.5, [120, 210, 255]);
}

/** 毛線帽與護目鏡（side＝側面）。 */
function headgear(f, x, side) {
  const { s, hr, hy } = f;
  s.part(() => {
    s.blob(x, hy - hr * 0.5, hr * 1.02, hr * 0.66, M.beanie, 0.1);
    s.px(x - hr * 0.9, hy - hr * 0.2, s.tone(M.beanie, -1), Math.round(hr * 1.8), 1); // 帽緣
  });
  const ey = Math.round(hy + hr * 0.3);
  if (side) s.px(Math.round(x + hr * 0.5), ey, M.lens);
  else { s.px(x - 2, ey, M.lens); s.px(x + 1, ey, M.lens); } // 鏡片蓋在眼睛上（亮色，不會變成黑眼罩）
}

function front(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, sh, hh, fl, lag } = f;
  const coatHem = hem - 1;
  // 外套的青綠內襯（背後那一片）
  s.part(() => s.poly([[cx - hh, hp], [cx + hh, hp], [cx + hh + 2 + lag * 0.5, coatHem], [cx - hh - 2 + lag * 0.5, coatHem]], M.lining, -0.3));
  // 及肩的黑色捲髮（頭後面）
  s.part(() => { for (const sg of [-1, 1]) s.limb(cx + sg * hr * 0.9, hy, cx + sg * (hr + 0.8) + lag * 0.3, sy + 3.5, 3.4, 2.6, M.hair, sg < 0 ? 0.2 : -0.1); });
  legs(f, false, { ...LEGS, top: hp + 1, gap: hh * 0.45, w: K.limb + 0.3 });
  // 長外套的兩片前擺：中間開衩，內緣一條青綠
  for (const sg of [-1, 1]) s.part(() => {
    const out = cx + sg * (hh + 2.5) + lag * 0.5, inn = cx + sg * 2.2 + lag * 0.3;
    s.poly([[cx + sg * 0.4, hp], [cx + sg * (hh + 0.5), hp], [out, coatHem], [inn, coatHem - 1]], M.coatDeep, sg < 0 ? 0.15 : -0.1);
    s.stroke(cx + sg * 0.6, hp + 1, inn, coatHem - 2, M.lining);
  });
  // 上身：深藍外套、青綠立領、兩條腰帶與銅扣
  s.part(() => {
    s.poly([[cx - sh + 1, sy], [cx + sh - 1, sy], [cx + hh + 0.5, hp + 0.5], [cx - hh - 0.5, hp + 0.5]], M.coat);
    s.stroke(cx - 3, sy, cx - 0.5, sy + 4.5, M.lining); s.stroke(cx + 2.5, sy, cx, sy + 4.5, M.lining);
    s.px(cx - 1, sy, M.skin, 2, 2);
    s.px(cx - hh - 0.5, hp - 2.5, M.belt, Math.round(hh * 2 + 1), 1); s.px(cx - hh - 0.5, hp - 0.5, M.belt, Math.round(hh * 2 + 1), 1);
    s.px(cx - 1, hp - 3, M.brass, 2, 3);
  });
  // 左手（畫面右側）垂在身側，戴手套
  const free = arm(s, K, cx + sh, sy + 1.5, cx + sh + 0.8 - m.stride * 0.8, sy + 1.5 + hang(K), -1, M.coat, M.coat);
  s.blob(free.hx, free.hy + 0.5, 1.3, 1.3, M.glove);
  // 持杖手（畫面左側）：長杖立在身側，杖尾著地
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx - sh, sy + 1.5, by(sw, cx - sh - 2.5, cx - sh - 3, cx - sh + 2), by(sw, sy + 7, sy + 4, hp), 1, M.coat, M.coat);
  if (f.armed) staff(s, hand.hx, hand.hy, by(sw, -90, -100, -60), by(sw, fy - 1 - hand.hy, 12, 10), by(sw, hand.hy - (hy - hr - 2), 22, 20));
  s.blob(hand.hx, hand.hy, 1.3, 1.3, M.glove);
  // 單肩的白毛皮（畫面左側）
  s.part(() => {
    s.blob(cx - sh - 0.5, sy + 1, 4, 3.2, M.fur, 0.1);
    for (const k of [-3, -1, 1, 3]) s.px(cx - sh - 0.5 + k, sy + 4 + (k & 2 ? 1 : 0), s.tone(M.fur, k < 0 ? 1 : 0));
  });
  // 頭：黑髮框住深膚色的臉
  s.part(() => s.blob(cx, hy, hr * 1.06, hr * 1.06, M.hair, 0.15));
  face(f, false, M.skin);
  headgear(f, cx, false);
  return done(f);
}

function side(f) {
  const { s, K, cx, hr, hy, sy, hp, hem, fy, sh, hh, fl, trail: tl } = f;
  const coatHem = hem - 1;
  // 捲髮垂在頸後
  s.part(() => s.limb(cx - hr * 0.6, hy, cx - hr * 0.9 + tl * 0.3, sy + 3.5, 4, 3, M.hair, -0.1));
  legs(f, true, { ...LEGS, top: hp + 1, w: K.limb + 0.3 });
  // 長外套：後擺往後拖，前緣露出青綠內襯
  s.part(() => {
    const fr = cx + hh * 0.6, bk = cx - hh - fl * 0.5 + tl * 0.7;
    s.poly([[cx - hh * 0.6, hp], [cx + hh * 0.6, hp], [fr + 0.5, coatHem - 1], [bk, coatHem]], M.coatDeep);
    s.stroke(cx + hh * 0.6, hp + 1, fr + 0.5, coatHem - 2, M.lining);
  });
  // 上身、腰帶
  s.part(() => {
    s.poly([[cx - sh * 0.45, sy], [cx + sh * 0.5, sy], [cx + hh * 0.6, hp + 0.5], [cx - hh * 0.6, hp + 0.5]], M.coat);
    s.stroke(cx + sh * 0.5 - 1, sy, cx + hh * 0.6 - 1, sy + 4.5, M.lining);
    s.px(cx - hh * 0.6, hp - 2.5, M.belt, Math.round(hh * 1.3), 1); s.px(cx - hh * 0.6, hp - 0.5, M.belt, Math.round(hh * 1.3), 1);
  });
  // 頭
  s.part(() => s.blob(cx - 0.2, hy, hr * 1.06, hr * 1.06, M.hair, 0.15));
  face(f, true, M.skin);
  headgear(f, cx, true);
  // 持杖手：長杖立在身前
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx, sy + 1.5, by(sw, cx + sh * 0.5 + 2.5, cx - 1, cx + sh + 4), by(sw, sy + 7, sy + 4, sy + 4), -1, M.coat, M.coat);
  if (f.armed) staff(s, hand.hx, hand.hy, by(sw, -88, -105, -20), by(sw, fy - 1 - hand.hy, 12, 10), by(sw, hand.hy - (hy - hr - 2), 22, 20));
  s.blob(hand.hx, hand.hy, 1.3, 1.3, M.glove);
  // 肩上的白毛皮
  s.part(() => {
    s.blob(cx - 1, sy + 1, 3.6, 3, M.fur, 0.1);
    for (const k of [-3, -1, 1]) s.px(cx - 1 + k, sy + 4, s.tone(M.fur, 0));
  });
  return done(f);
}

/** 背面：外套整片的後擺（中間一條開衩）、捲髮披在肩上；毛皮與持杖手換到畫面右側。 */
function back(f) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, sh, hh, lag } = f;
  const coatHem = hem - 1;
  legs(f, false, { ...LEGS, top: hp + 1, gap: hh * 0.45, w: K.limb + 0.3 });
  s.part(() => {
    s.poly([[cx - hh - 0.5, hp], [cx + hh + 0.5, hp], [cx + hh + 2.5 + lag * 0.5, coatHem], [cx - hh - 2.5 + lag * 0.5, coatHem]], M.coatDeep);
    s.stroke(cx, hp + 4, cx + lag * 0.4, coatHem - 1, s.tone(M.coatDeep, -1)); // 後開衩
  });
  s.part(() => {
    s.poly([[cx - sh + 1, sy], [cx + sh - 1, sy], [cx + hh + 0.5, hp + 0.5], [cx - hh - 0.5, hp + 0.5]], M.coat);
    s.px(cx - hh - 0.5, hp - 2.5, M.belt, Math.round(hh * 2 + 1), 1); s.px(cx - hh - 0.5, hp - 0.5, M.belt, Math.round(hh * 2 + 1), 1);
  });
  const free = arm(s, K, cx - sh, sy + 1.5, cx - sh - 0.8 + m.stride * 0.8, sy + 1.5 + hang(K), 1, M.coat, M.coat);
  s.blob(free.hx, free.hy + 0.5, 1.3, 1.3, M.glove);
  const sw = f.sw;
  const hand = f.grip = arm(s, K, cx + sh, sy + 1.5, by(sw, cx + sh + 2.5, cx + sh + 3, cx + sh - 1), by(sw, sy + 7, sy + 4, sy - 1), -1, M.coat, M.coat);
  if (f.armed) staff(s, hand.hx, hand.hy, by(sw, -90, -80, -120), by(sw, fy - 1 - hand.hy, 12, 10), by(sw, hand.hy - (hy - hr - 2), 22, 20));
  s.blob(hand.hx, hand.hy, 1.3, 1.3, M.glove);
  s.part(() => {
    s.blob(cx + sh + 0.5, sy + 1, 4, 3.2, M.fur, 0.1);
    for (const k of [-3, -1, 1, 3]) s.px(cx + sh + 0.5 + k, sy + 4 + (k & 2 ? 1 : 0), s.tone(M.fur, k < 0 ? 1 : 0));
  });
  // 頭的背面：捲髮披到肩上
  s.part(() => {
    s.blob(cx, hy, hr * 1.06, hr * 1.06, M.hair, 0.15);
    s.poly([[cx - hr - 0.5, hy], [cx + hr + 0.5, hy], ...zig(cx + hr + 1 + lag * 0.3, cx - hr - 1 + lag * 0.3, sy + 4.5, 1.5, 4)], M.hair, -0.05);
  });
  s.part(() => {
    s.blob(cx, hy - hr * 0.5, hr * 1.02, hr * 0.66, M.beanie, 0.1);
    s.px(cx - hr * 0.9, hy - hr * 0.2, s.tone(M.beanie, -1), Math.round(hr * 1.8), 1);
  });
  return done(f);
}
