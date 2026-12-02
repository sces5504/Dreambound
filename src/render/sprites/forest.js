// 暮穗林敵人的新風格繪製器（外觀翻新，樣板 A）：棘足、鈕甲、苔囊、磐鉗、榆槌、裂冠。造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。
// 簽名跟舊繪製器一樣：(pose) => { buf, ax, ay, top, lights }。pose 多了動畫欄位 state／t／cycle／move（src/render/enemy_anim.js 算）。
// 呼叫者：draw_world.js 的 PAINTERS（綁定在 src/content/assets.js）。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, ik2, lerp, by, zig, finishSprite } from "./style_kit.js";

const DARK = "#14161c";

// ───────────────────────── 棘足 ─────────────────────────
// 苔綠覆葉、肩背高高隆起、頭埋在兩肩之間、長前臂大爪、後足短、暗色腹部。
const G = { moss: "#5f7f32", olive: "#4a5c2c", bark: "#4a3524", claw: "#33241a", tip: "#d8c9a0", belly: "#2f2c22", leaf: "#9bbb4a", eye: "#ffd866" };

/** 動作：蓄勢＝縮肩壓身、手往後收；出手（咬擊、衝撞）＝往前撲、爪前伸、張口。身體高約 25 像素。 */
export function paintBristlefoot(pose) {
  const s = new Sheet(60, 46), m = motion(pose);
  const gy = 37, sw = m.swing;
  const lunge = sw > 0 ? sw * 4 : sw * 2;
  const dy = Math.round(-m.bob + m.crouch * 2 + m.flinch);
  const bx = 21 + lunge, byy = 22 + dy + (m.walk ? 0 : m.breathe * 0.5);
  // 一撮葉片：從 (x,y) 往後上方翹
  const tuft = (x, y, len, bright) => s.stroke(x, y, x - len * 0.7, y - len, bright ? G.leaf : s.tone(G.moss, 1));
  // 一隻前臂：肩 → 爪。far＝遠的那隻（較暗、先畫）
  const foreArm = (far) => {
    const ph = far ? -1 : 1, bias = far ? -0.5 : 0;
    const sx = bx + (far ? 6 : 4), sy = byy - (far ? 2 : 1);
    const tx = by(sw, bx + (far ? 12 : 9) + m.stride * 3 * ph, bx + 2, bx + 19), ty = by(sw, gy - 2.5 - Math.max(0, m.stride * ph) * 2, byy + 2, byy + 6);
    const j = ik2(sx, sy, tx, ty, 7, 8, -1);
    s.limb(sx, sy, j.ex, j.ey, 4.5, 4.5, G.moss, bias);
    s.limb(j.ex, j.ey, j.hx, j.hy, 5, 6.5, G.moss, bias);
    if (!far) for (const k of [0.15, 0.5, 0.8]) tuft(lerp(j.ex, j.hx, k) - 2.5, lerp(j.ey, j.hy, k) - 1, 1.6, k === 0.5); // 前臂背側的葉片
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex) - 0.9 + Math.max(0, sw) * 0.7; // 爪：平常往前貼地，出手時順著手臂伸直
    for (let i = -1; i <= 1; i++) {
      const a = ua + i * 0.4, x1 = j.hx + Math.cos(a) * 5.5, y1 = j.hy + Math.sin(a) * 5.5;
      s.stroke(j.hx + Math.cos(a) * 2, j.hy + Math.sin(a) * 2, x1, y1, G.claw);
      s.px(x1, y1, G.tip);
    }
  };
  // 一隻後腳（短）
  const hindLeg = (far) => {
    const ph = far ? 1 : -1, bias = far ? -0.5 : 0;
    const x0 = bx - (far ? 9 : 7), x1 = x0 - 1 + m.stride * 2 * ph, y1 = gy - 1.5 - Math.max(0, m.stride * ph) * 1.5;
    s.limb(x0, byy + 5, x1, y1, 4.5, 3.5, G.olive, bias);
    s.px(x1 - 1, y1 + 1, G.claw, 4, 1);
  };
  hindLeg(true); foreArm(true); hindLeg(false);
  // 身體：後段低、肩背高高隆起（前重後輕），暗色腹部，背上一排往後翹的葉片
  s.blob(bx - 5, byy + 2, 7.5, 6, G.moss, -0.25);
  s.blob(bx + 3, byy - 2, 9, 8, G.moss);
  s.blob(bx, byy + 5.5, 6.5, 2.4, G.belly);
  for (let i = 0; i <= 6; i++) {
    const a = lerp(3.3, 5.6, i / 6);
    tuft(bx + 3 + Math.cos(a) * 9, byy - 1 + Math.sin(a) * 8, i % 2 ? 2.2 : 1.4, i % 2 === 0);
  }
  for (let i = 0; i < 3; i++) tuft(bx - 11 + i * 3, byy - 2 + i * 0.5, 1.4, i === 1);
  for (const [ox, oy, bright] of [[-4, -1, 0], [0, -5, 1], [5, -4, 0], [-7, 3, 1], [2, 0, 0], [7, -1, 1]]) s.px(bx + ox, byy + oy, bright ? G.leaf : s.tone(G.moss, 1));
  // 頭：埋在兩肩之間、偏低、往前探；眉骨壓著黃眼，下顎有外露的牙；出手時張口
  const hr = 4, hx = bx + 12 + lunge * 0.25, hy = byy + 1.5 + m.crouch, open = sw > 0 ? Math.min(1, sw) * 2.5 : 0;
  s.stroke(hx - hr * 0.5, hy - hr * 0.8, hx - hr * 1.3, hy - hr * 1.7, G.bark); // 耳／小角
  s.poly([[hx - hr * 0.3, hy + hr * 0.3], [hx + hr * 1.25, hy + hr * 0.45 + open], [hx + hr * 0.9, hy + hr * 1.0 + open], [hx - hr * 0.5, hy + hr * 0.95]], G.bark); // 下顎
  s.blob(hx, hy, hr, hr * 0.85, G.olive, 0.1);
  s.poly([[hx + hr * 0.3, hy - hr * 0.1], [hx + hr * 1.35, hy + hr * 0.1], [hx + hr * 1.3, hy + hr * 0.5], [hx + hr * 0.2, hy + hr * 0.6]], G.olive, 0.4); // 短吻
  s.stroke(hx - hr * 0.2, hy - hr * 0.55, hx + hr * 0.9, hy - hr * 0.3, G.bark); // 眉骨
  s.px(hx + hr * 1.0, hy + hr * 0.5 + open * 0.4, G.tip, 1, 2); s.px(hx + hr * 0.45, hy + hr * 0.65 + open * 0.3, G.tip); // 牙
  const ex = Math.round(hx + hr * 0.3), ey = Math.round(hy - hr * 0.2);
  s.px(ex, ey, G.eye);
  s.light(ex + 0.5, ey + 0.5, 1.4, [255, 220, 110]);
  foreArm(false);
  return finishSprite(s, 24, gy, 25, pose.facingLeft); // 錨點在身體中間偏前（肩的下方）
}

// ───────────────────────── 節肢類共用 ─────────────────────────
/** 節肢的一條腿：髖 → 膝 → 腳尖（兩節，越往腳尖越細）；tipColor＝腳尖的一點亮色（遠側的腿不給）。點＝[x, y]。 */
function jointLeg(s, hip, knee, tip, w, color, bias = 0, tipColor = null) {
  s.limb(hip[0], hip[1], knee[0], knee[1], w, w * 0.8, color, bias);
  s.limb(knee[0], knee[1], tip[0], tip[1], w * 0.8, 1, color, bias);
  if (tipColor) s.px(tip[0], tip[1], tipColor);
}

// ───────────────────────── 鈕甲 ─────────────────────────
// 低矮圓厚的黑藍甲殼、近球狀的身體、前端小頭與紅眼點、兩側粗彎的尖足、背上深色節片與小突起。
const B = { shell: "#2f3a55", coal: "#1b1e29", leg: "#252a3a", plate: "#161922", eye: "#ff5a4a" };

/** 動作：走路腳尖交錯、身體小幅上下；啃咬前收足壓低，出手往前探身。身體高約 18 像素。 */
export function paintButtonback(pose) {
  const s = new Sheet(46, 32), m = motion(pose);
  const gy = 25, sw = m.swing;
  const lunge = sw > 0 ? sw * 3 : sw * 1.5, tuck = Math.max(0, -sw); // tuck：蓄勢時把腳收向身體
  const bx = 20 + lunge, byy = 14 + Math.round(-m.bob * 0.8 + m.crouch * 1.5 + m.flinch) + (m.walk ? 0 : m.breathe * 0.4);
  const legs = (far) => (far ? [-8, 0, 8] : [-10, -4, 5, 11]).forEach((ox, i) => {
    const ph = (i % 2 ? 1 : -1) * (far ? -1 : 1), reach = 1 - tuck * 0.4, up = far ? 1 : 0;
    const tip = [bx + ox * 1.25 * reach + m.stride * ph * 2, gy - Math.max(0, m.stride * ph) * 2 - up];
    jointLeg(s, [bx + ox * 0.55, byy + 3], [bx + ox * reach, byy + 4 - up], tip, far ? 2.4 : 3, B.leg, far ? -0.5 : 0, far ? null : s.tone(B.shell, 1));
  });
  legs(true);
  s.blob(bx, byy, 9.5, 7.5, B.shell);
  s.blob(bx, byy + 5.5, 7, 2, B.coal); // 腹面
  for (const k of [-4.5, 0, 4.5]) s.stroke(bx + k, byy - 7 + Math.abs(k) * 0.4, bx + k * 1.35, byy + 3, B.plate); // 背上的節片
  for (const [ox, oy] of [[-6, -5], [-2, -7], [3, -7], [6, -4]]) s.px(bx + ox, byy + oy, s.tone(B.shell, 1)); // 小突起
  const hx = bx + 9.5 + Math.max(0, sw) * 2, hy = byy + 2.5;
  s.blob(hx, hy, 3, 2.6, B.coal, 0.2); // 小頭
  s.px(hx + 2.5, hy + 1.5, s.tone(B.shell, 1)); // 口器
  s.px(hx + 1, hy - 1, B.eye); s.px(hx + 2, hy, B.eye);
  s.light(hx + 2, hy, 1.6, [255, 100, 80]);
  legs(false);
  return finishSprite(s, 20, gy, 18, pose.facingLeft);
}

// ───────────────────────── 苔囊 ─────────────────────────
// 細長綠腿像往外張開的尖針、暗紫紅的圓囊（上面有紅色隆起）、前端綠色小頭。重點是大囊與細長足。
const M = { leg: "#3c5a2a", sac: "#4b2440", bump: "#c2412f", head: "#6f9a3a", dark: "#1c2416" };

/** 動作：噴吐前前半身抬高、囊鼓起，出手時囊收縮、頭往前送；後退時長足快速交錯。站著高約 28 像素。 */
export function paintMossbladder(pose) {
  const s = new Sheet(58, 46), m = motion(pose);
  const gy = 38, sw = m.swing, rear = Math.max(0, -sw); // rear：前半身抬高的量
  const bx = 28 + (sw > 0 ? sw * 1.5 : 0), byy = 25 + Math.round(-m.bob + m.flinch) + (m.walk ? 0 : m.breathe * 0.5);
  const legs = (far) => (far ? [-15, -6, 9, 17] : [-18, -9, 11, 20]).forEach((ox, i) => {
    const ph = (i % 2 ? 1 : -1) * (far ? -1 : 1), up = far ? 1 : 0;
    const tip = [bx + ox + m.stride * ph * 2.5, gy - Math.max(0, m.stride * ph) * 2.5 - up];
    jointLeg(s, [bx + ox * 0.15, byy + 1], [bx + ox * 0.62, byy - 9 - up - (ox > 0 ? rear * 2 : 0)], tip, far ? 1.6 : 2, M.leg, far ? -0.5 : 0, far ? null : s.tone(M.leg, 1));
  });
  legs(true);
  const sx = bx - 4, sy = byy - 5 + rear, puff = by(sw, 0, 1, -1.2); // 囊：蓄勢鼓起、出手收縮
  s.blob(sx, sy, 8.5 + puff, 8 + puff, M.sac);
  for (const [ox, oy, r] of [[-3.5, -6, 1.6], [1.5, -7.2, 2], [5.5, -4.5, 1.5]]) s.blob(sx + ox, sy + oy - puff * 0.6, r, r * 0.85, M.bump, 0.2); // 紅色隆起
  s.light(sx + 1.5, sy - 7.2 - puff * 0.6, 3, [255, 90, 70]); // 蓄勢時變亮
  const hx = bx + 7.5 + Math.max(0, sw) * 2, hy = byy + 1 - rear * 4;
  s.limb(bx + 2, byy, hx, hy, 3.5, 3, M.head, -0.3); // 頸
  s.blob(hx, hy, 3.2, 2.8, M.head, 0.1); // 小頭
  s.stroke(hx + 2.5, hy + 1, hx + 5, hy + 1 - rear, M.head); // 口管
  s.px(hx + 5, hy + 1 - rear, M.dark);
  s.px(hx + 1, hy - 1, M.dark);
  legs(false);
  return finishSprite(s, 28, gy, 28, pose.facingLeft);
}

// ───────────────────────── 磐鉗 ─────────────────────────
// 黑褐色的長腿大蜘蛛：橢圓高腹（暗紅腹紋）、較小的頭胸、往外伸再折下來的細長節足。沒有大鉗。
const S = { leg: "#2a1f1a", body: "#4d382b", belly: "#3a2820", mark: "#9a2f25", eye: "#ffcf6a" };

/** 動作：近打與撲擊前，最前面的一對足抬起、頭胸前探，出手時砸下、後腹跟上。站著高約 28 像素（膝蓋比身體高）。 */
export function paintSlatepincer(pose) {
  const s = new Sheet(72, 50), m = motion(pose);
  const gy = 42, sw = m.swing;
  const lunge = sw > 0 ? sw * 3 : sw * 1.5;
  const bx = 34 + lunge, byy = 27 + Math.round(-m.bob + m.crouch * 2 + m.flinch) + (m.walk ? 0 : m.breathe * 0.5);
  const legs = (far) => (far ? [-18, -9, 11, 19] : [-21, -12, 14, 22]).forEach((ox, i) => {
    const ph = (i % 2 ? 1 : -1) * (far ? -1 : 1), up = far ? 1 : 0;
    let tip = [bx + ox + m.stride * ph * 3, gy - Math.max(0, m.stride * ph) * 3 - up], kneeY = byy - 12 - up;
    if (i === 3) { // 最前面的一對：蓄勢抬起、出手往前下砸
      tip = [by(sw, tip[0], bx + ox * 0.95, bx + ox + 3), by(sw, tip[1], byy - 13, gy - up)];
      kneeY = by(sw, kneeY, byy - 17, byy - 9);
    }
    jointLeg(s, [bx + 3 + ox * 0.12, byy + 1], [bx + ox * 0.6, kneeY], tip, far ? 2 : 2.6, S.leg, far ? -0.5 : 0, far ? null : s.tone(S.body, 1));
  });
  legs(true);
  const ax = bx - 8 - Math.max(0, sw) * 1.5, ay = byy - 5 + sw; // 後腹：蓄勢翹起、出手跟在後面
  s.blob(ax, ay, 9, 8.5, S.belly);
  for (let i = 0; i < 3; i++) { // 暗紅腹紋（人字形）
    s.stroke(ax - 4 + i * 0.5, ay - 4.5 + i * 3, ax, ay - 3 + i * 3, S.mark);
    s.stroke(ax, ay - 3 + i * 3, ax + 4 - i * 0.5, ay - 4.5 + i * 3, S.mark);
  }
  const hx = bx + 5 + Math.max(0, sw) * 2, hy = byy + 0.5 - Math.max(0, -sw);
  s.blob(hx, hy, 6, 4.5, S.body, 0.1); // 頭胸
  s.stroke(hx + 4, hy + 2, hx + 5, hy + 5, S.leg); s.stroke(hx + 2, hy + 3, hx + 3, hy + 5.5, S.leg); // 螯肢
  for (const [ox, oy] of [[3, -1], [5, 0], [4, -2.5]]) s.px(hx + ox, hy + oy, S.eye);
  s.light(hx + 4.5, hy - 0.5, 2, [255, 200, 110]);
  legs(false);
  return finishSprite(s, 34, gy, 28, pose.facingLeft);
}

// ───────────────────────── 榆槌 ─────────────────────────
// 直立樹人：扭曲木幹的軀幹、頭頂與肩側的分叉枝角、腰／前臂／小腿包著大片綠葉與苔、粗根雙足、分叉木爪。高瘦但四肢末端厚重。
const T = { wood: "#6f4d32", bark: "#3f2c1f", leaf: "#4f9a3a", moss: "#86bf4c", eye: "#ffd27a" };

/** 動作：走路像根足交替拔地；重擊（揮擊、重砸、狂怒）前抬起木臂與上身，落下時枝葉跟著往下震。站著高約 50 像素（不含枝角）。 */
export function paintBurlmaul(pose) {
  const s = new Sheet(76, 80), m = motion(pose);
  const cx = 38, gy = 72, sw = m.swing;
  const dy = Math.round(-m.bob + m.crouch * 2 + Math.max(0, sw) * 3 + m.flinch * 2 + (m.walk ? 0 : m.breathe * 0.5));
  const hipY = gy - 22 + dy, chestY = hipY - 12, shY = chestY - 3, headY = shY - 6 + Math.min(0, sw) * 1.5;
  const shake = sw > 0 ? Math.round(sw * 1.5) : 0; // 落下時枝葉往下震
  /** 一根分叉的枝：從 (x,y) 往 ang 伸 len，中段往外（sg）分一個叉，尖端一點苔。 */
  const branch = (x, y, ang, len, sg) => {
    const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len + shake;
    s.stroke(x, y, ex, ey, T.bark, 2);
    const fx = lerp(x, ex, 0.5), fy = lerp(y, ey, 0.5);
    s.stroke(fx, fy, fx + Math.cos(ang + sg * 0.9) * len * 0.5, fy + Math.sin(ang + sg * 0.9) * len * 0.5 + shake, T.bark);
    s.px(ex - 1, ey - 1, T.moss, 2, 2);
  };
  for (const sg of [-1, 1]) { // 粗根雙足：交替拔地；小腿包著葉
    const lift = Math.max(0, m.stride * sg) * 3, fx = cx + sg * 7, fy = gy - 2 - lift, my = lerp(hipY, fy, 0.55);
    s.limb(cx + sg * 4, hipY, fx, fy - 3, 5.5, 6.5, T.wood, -0.1);
    s.blob(fx + sg, fy, 5, 2.6, T.bark, 0.2);
    for (const k of [-1, 0, 1]) s.stroke(fx + sg + k * 2.5, fy, fx + sg * 2 + k * 4.5, fy + 2, T.bark); // 根鬚
    s.blob(fx, my + 2, 4, 2.8, T.leaf, -0.15); // 小腿的葉
    s.px(fx - 1, my, T.moss, 2, 1);
  }
  s.limb(cx, hipY, cx, chestY, 10, 13, T.wood); // 扭曲的木幹
  for (let i = 0; i < 4; i++) s.stroke(cx - 5 + i, hipY - i * 4, cx + 3 + i * 0.5, hipY - 5 - i * 4, T.bark); // 扭紋
  s.stroke(cx, chestY - 4, cx, chestY + 4, T.bark); // 胸口的裂縫（蓄力時發光，見下面的 crack）
  s.poly([[cx - 6.5, hipY - 4], [cx + 6.5, hipY - 4], ...zig(cx + 8, cx - 8, hipY + 3 + shake, 3, 6)], T.leaf, -0.15); // 腰間的葉
  for (const ox of [-5, 0, 4]) s.px(cx + ox, hipY - 2, T.moss, 2, 1);
  for (const sg of [-1, 1]) { // 木臂（垂在身體外側）：細上臂、粗前臂套著一圈葉、厚重的分叉木爪
    const sx = cx + sg * 9, sy = shY + 1;
    const j = ik2(sx, sy, cx + sg * by(sw, 15, 10, 14), by(sw, hipY + 10 + m.stride * sg * 2, headY - 14, gy - 7), 12.5, 12.5, sg);
    s.limb(sx, sy, j.ex, j.ey, 4, 3.5, T.wood);
    s.limb(j.ex, j.ey, j.hx, j.hy, 4.5, 5.5, T.bark, 0.3);
    const lx = lerp(j.ex, j.hx, 0.4), ly = lerp(j.ey, j.hy, 0.4) + (sw > 0 ? shake : 0);
    s.blob(lx, ly, 4.2, 3.4, T.leaf); // 前臂的葉
    s.px(lx - 1, ly - 2, T.moss, 2, 1);
    s.blob(j.hx, j.hy, 3.2, 3, T.wood, -0.2); // 木爪的掌
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    for (const k of [-0.6, 0, 0.6]) s.stroke(j.hx + Math.cos(ua + k) * 2, j.hy + Math.sin(ua + k) * 2, j.hx + Math.cos(ua + k) * 7, j.hy + Math.sin(ua + k) * 7, T.bark, k === 0 ? 2 : 1);
    branch(sx - sg * 1, sy - 3, -Math.PI / 2 + sg * 0.3, 5, sg); // 肩上的短枝
    branch(cx + sg * 2.5, headY - 3, -Math.PI / 2 + sg * 0.55, 11, sg); // 頭頂的枝角
  }
  s.blob(cx, headY, 5, 5, T.wood, 0.1); // 頭：木瘤
  s.stroke(cx - 3, headY + 3.5, cx + 2, headY + 3.5, T.bark); // 嘴縫
  for (const sg of [-1, 1]) { // 眼洞與微光
    const ex = sg < 0 ? Math.round(cx - 2) - 1 : Math.round(cx + 2), ey = Math.round(headY - 1);
    s.px(ex, ey, DARK, 2, 2);
    s.px(ex + (sg < 0 ? 1 : 0), ey + 1, T.eye);
    s.light(ex + 1, ey + 1, 1.8, [255, 200, 110]);
  }
  const r = finishSprite(s, cx, gy, 50, pose.facingLeft);
  return { ...r, crack: { x: r.ax, y: r.ay - (gy - chestY) } }; // crack：胸口的蓄力光位置（draw_world：重砸／狂怒的 charge 標記越久越亮）
}

// ───────────────────────── 裂冠（首領） ─────────────────────────
// 高大黑甲人形、骨白頭與一對大彎角、層疊肩甲、長臂、冷藍爪尖、淺灰破布腰片。
const D = { armor: "#2c2f3a", edge: "#646b82", bone: "#d9d4c8", horn: "#8f86a0", cloth: "#b9b4c4", claw: "#8fd0ff", eye: "#9fe0ff" };

/** 招式 → 動作樣式：slam＝雙臂高舉再砸地；claw＝一隻手收到肩後再橫掃；cast＝雙臂張開施法。招式名稱＝src/sim/enemies/riftcrown.js 的 startAction。 */
const RIFT_MOVES = { stomp: "slam", trackingStomp: "slam", specialAttack: "slam", dashAttack: "claw", missiles: "cast", lines: "cast", spawn: "cast", blink: "cast" };

/** 一隻手臂在某個樣式裡的三個位置（平常、收到底、打出去），以身體中心為準；sg＝-1 左、1 右。 */
function riftHand(kind, sg, K) {
  const idle = [K.shHalf + 7, K.hipY + 12];
  // 圖是「面向右」畫的（面向左時整張翻轉），所以出手的是畫面左邊（身後）那隻手，往面向的那一側掃過去
  if (kind === "claw") return sg < 0
    ? { idle, wound: [K.shHalf + 11, K.headY - 8], struck: [-6, K.hipY + 4] } // 後手：舉到肩後 → 往前下橫掃過身體
    : { idle, wound: [K.shHalf + 3, K.hipY + 2], struck: [K.shHalf + 9, K.hipY + 8] }; // 前手：護在身前 → 往外張開
  if (kind === "cast") return { idle, wound: [K.shHalf + 15, K.shY - 6], struck: [K.shHalf + 12, K.shY + 10] }; // 雙臂往兩側張開 → 往前下壓
  return { idle, wound: [K.shHalf + 4, K.headY - 16], struck: [9, K.gy - 9] }; // slam：雙臂高舉 → 往身前砸地
}

/** 錨點＝腳底，站著高約 76 像素。pose.move＝目前招式的動作樣式（slam／claw／cast；沒有就用 slam 的姿勢）。 */
export function paintRiftcrown(pose) {
  const s = new Sheet(110, 104), m = motion(pose);
  const cx = 55, gy = 96, sw = m.swing, kind = pose.move || "slam";
  const slamDrop = kind === "slam" ? Math.max(0, sw) * 5 : 0; // 砸地：整個上身（肩甲）往下沉
  const dy = Math.round(-m.bob + m.crouch * (kind === "cast" ? 1 : 3) + slamDrop + m.flinch * 2 + (m.walk ? 0 : m.breathe * 0.6));
  const hipY = gy - 30 + dy, chestY = hipY - 20, shY = chestY - 7, shHalf = 16;
  const hR = 5.5, headY = shY - hR * 0.55 - (kind === "cast" ? m.crouch * 1.5 : 0); // 頭壓在兩肩之間；施法時微微仰頭
  const lag = m.lag * 2.5;
  // 分節護腿（膝蓋朝外）
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * 3, fx = cx + sg * 10, fyy = gy - 2 - lift;
    const j = ik2(cx + sg * 6, hipY, fx, fyy, 14.3, 14.3, -sg);
    s.limb(cx + sg * 6, hipY, j.ex, j.ey, 7, 6, D.armor);
    s.limb(j.ex, j.ey, j.hx, j.hy, 6, 4.5, D.armor);
    s.blob(fx + sg * 1.5, fyy + 0.5, 5, 2.4, D.armor, 0.2);
    s.poly([[j.ex + sg * 1, j.ey - 3], [j.ex + sg * 5.5, j.ey - 1], [j.ex + sg * 1.5, j.ey + 2.5]], D.armor, 0.4); // 膝甲的尖刺
    const x = lerp(j.ex, j.hx, 0.55), y = lerp(j.ey, j.hy, 0.55);
    s.stroke(x - 2.5, y, x + 2.5, y, D.edge);
    for (let i = -1; i <= 1; i++) s.px(fx + sg * 1.5 + i * 3, fyy + 2, D.edge); // 趾爪
  }
  // 淺灰破布腰片
  s.poly([[cx - 7, hipY - 5], [cx + 7, hipY - 5], ...zig(cx + 10 + lag, cx - 10 + lag, hipY + 15, 5, 6)], D.cloth);
  // 黑甲軀幹：寬胸、細腰、肋狀甲片
  s.blob(cx, hipY - 7, 7.5, 6.5, D.armor, -0.2);
  s.blob(cx, chestY, 13, 11, D.armor);
  for (const sg of [-1, 1]) for (let i = 0; i < 3; i++) s.stroke(cx + sg * 2, chestY + 1 + i * 3.2, cx + sg * (9 - i * 1.5), chestY - 0.5 + i * 3.2, D.edge);
  s.stroke(cx, chestY - 4, cx, chestY + 9, s.tone(D.armor, -1));
  // 長臂與尖爪（冷藍爪尖，爪尖登記成發光點）
  const shoulders = [];
  for (const sg of [-1, 1]) {
    const sx = cx + sg * shHalf, sy = shY + 3;
    const H = riftHand(kind, sg, { shHalf, hipY, headY, shY, gy });
    const tx = cx + sg * by(sw, H.idle[0], H.wound[0], H.struck[0]), ty = by(sw, H.idle[1] + m.stride * sg * 3, H.wound[1], H.struck[1]);
    const j = ik2(sx, sy, tx, ty, 17, 17, sg);
    shoulders.push({ sg, sx, sy });
    s.limb(sx, sy, j.ex, j.ey, 6, 5, D.armor);
    s.limb(j.ex, j.ey, j.hx, j.hy, 5, 6.5, D.armor);
    for (const k of [0.4, 0.75]) { const x = lerp(j.ex, j.hx, k), y = lerp(j.ey, j.hy, k); s.stroke(x - 3, y, x + 3, y, D.edge); }
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    for (let i = -1.5; i <= 1.5; i++) {
      const a = ua + i * 0.3, x0 = j.hx + Math.cos(a) * 3, y0 = j.hy + Math.sin(a) * 3, x1 = j.hx + Math.cos(a) * 11, y1 = j.hy + Math.sin(a) * 11;
      s.stroke(x0, y0, lerp(x0, x1, 0.5), lerp(y0, y1, 0.5), D.edge);
      s.stroke(lerp(x0, x1, 0.5), lerp(y0, y1, 0.5), x1, y1, D.claw);
    }
    s.light(j.hx + Math.cos(ua) * 9, j.hy + Math.sin(ua) * 9, 4, [120, 200, 255]);
  }
  // 層疊尖片肩甲：最上面一片往外上方翹，下面兩片貼著上臂
  for (const { sg, sx, sy } of shoulders) {
    for (let i = 2; i >= 1; i--) s.poly([[sx - sg * 4, sy - 2 + i * 3], [sx + sg * (8 - i * 2), sy + i * 4], [sx + sg * (4 - i), sy + 5 + i * 4], [sx - sg * 3, sy + 3 + i * 3]], D.armor, 0.1 - i * 0.2);
    s.poly([[sx - sg * 7, sy - 4], [sx + sg * 2, sy - 9], [sx + sg * 10, sy - 7], [sx + sg * 7, sy + 1], [sx - sg * 3, sy + 3]], D.armor, 0.45);
    s.stroke(sx - sg * 6, sy - 4, sx + sg * 2, sy - 8, D.edge);
  }
  // 一對大彎角（在頭骨後面）：從太陽穴往上、往外繞一圈再往內捲
  for (const sg of [-1, 1]) {
    const R0 = 7, ox = hR * 0.8, oy = headY - hR * 0.45;
    let px = null, py = null;
    for (let i = 0; i <= 18; i++) {
      const t = i / 18, a = ((180 + 320 * t) * Math.PI) / 180, r = R0 * (1 - 0.45 * t), w = lerp(5, 1.6, t);
      const x = cx + sg * (ox + R0 + Math.cos(a) * r), y = oy - R0 * 0.25 + Math.sin(a) * r;
      if (px !== null) s.limb(px, py, x, y, w, w, D.horn, i % 3 === 0 ? -0.5 : 0);
      px = x; py = y;
    }
  }
  // 骨白頭骨：斜的大眼窩發冷光、鼻腔、齒列、窄下顎
  s.poly([[cx - hR * 0.72, headY + hR * 0.3], [cx + hR * 0.72, headY + hR * 0.3], [cx + hR * 0.4, headY + hR * 1.75], [cx - hR * 0.4, headY + hR * 1.75]], D.bone, -0.35);
  s.blob(cx, headY, hR, hR, D.bone, 0.1);
  s.px(cx - 1, Math.round(headY + hR * 0.55), DARK, 2, 2); // 鼻腔
  for (let x = Math.round(cx - hR * 0.35); x < cx + hR * 0.35; x += 2) s.px(x, Math.round(headY + hR * 1.2), DARK); // 齒列
  const ey = Math.round(headY - hR * 0.05);
  for (const sg of [-1, 1]) {
    const x = sg < 0 ? Math.round(cx - hR * 0.22) - 2 : Math.round(cx + hR * 0.22);
    s.px(x, ey, DARK, 2, 2);
    s.px(sg < 0 ? x - 1 : x + 2, ey - 1, DARK, 1, 2); // 外上角多一格：眼窩往外上斜
    s.px(x + (sg < 0 ? 1 : 0), ey + 1, D.eye);
    s.light(x + 1, ey + 1, 2.2, [150, 220, 255]);
  }
  // chargeGlow：大招蓄力（charge 標記）與第二階段時，draw_world 把爪與眼的光調亮，並畫蓄力光環
  return { ...finishSprite(s, cx, gy, 76, pose.facingLeft), chargeGlow: true };
}

/** 這個檔案的繪製器（draw_world.js 的 PAINTERS 合併）與各自的「招式 → 動作樣式」表（enemy_anim.js 用）。 */
export const FOREST_PAINTERS = { bristlefoot: paintBristlefoot, buttonback: paintButtonback, mossbladder: paintMossbladder, slatepincer: paintSlatepincer, burlmaul: paintBurlmaul, riftcrown: paintRiftcrown };
export const FOREST_MOVE_KINDS = { riftcrown: RIFT_MOVES };
