// 暮穗林敵人的新風格繪製器（外觀翻新，樣板 A）：棘足、裂冠。造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。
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
export const FOREST_PAINTERS = { bristlefoot: paintBristlefoot, riftcrown: paintRiftcrown };
export const FOREST_MOVE_KINDS = { riftcrown: RIFT_MOVES };
