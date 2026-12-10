// 寂鐘原敵人與首領的新風格繪製器（外觀翻新，樣板 A）：裂隙穿行獸、躍棘甲蟲、灰針翅獸、裂囊奔鼠、囊砲重獸、裂巢孵化器、碎輪石柱、裂隙蛋殼、裂冠地龍（首領）。
// 造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。簽名：(pose) => { buf, ax, ay, top, lights }；動畫欄位 state／t／cycle／move 由 src/render/enemy_anim.js 算。
// 呼叫者：zone_despair.js（painters 表與新風格登記 styled）→ sprite_registry.js；素材綁定在 content/batches/zone_despair.js。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, lerp, by, finishSprite, DARK } from "../sprites/style_kit.js";
import { jointLeg, curve, beastLegs, spike, hover } from "../sprites/creature_kit.js";

const TEAL = [120, 235, 215]; // 這一區的冷青綠光（發光層）

// ───────────────────────── 裂隙穿行獸 ─────────────────────────
// 細長分節的甲殼異蟲：楔形的頭與胸節、身側密密一排往後掠的長棘、細足、尾端尖節；身體橫著低伏，像帶棘的魚／蜈蚣。
const DP = { shell: "#2e2c33", bone: "#5e4c3e", tip: "#c2a184", eye: "#bff5ff" };

/** 招式 → 動作樣式：dash＝整條拉直、背棘往後伏；其餘＝頭胸後縮再往前咬。 */
const DISPLACER_MOVES = { dash: "dash" };

/** 圖面向右。含背棘高約 24 像素、身長約 46。 */
export function paintDisplacer(pose) {
  const s = new Sheet(92, 54), m = motion(pose), sw = m.swing, dash = pose.move === "dash";
  const gy = 46, wound = Math.max(0, -sw), struck = Math.max(0, sw), flat = dash ? struck : 0; // flat：背棘往後伏
  const bx = 40 + struck * (dash ? 5 : 3) - wound * 2, byy = gy - 8 + Math.round(m.flinch) + (m.walk ? 0 : m.breathe * 0.3);
  const ph = ((pose.cycle ?? 0) / (m.walk ? 4 : 16)) * Math.PI * 2;
  const seg = (i) => [bx + 12 - i * 6.5 - (dash ? struck * i * 0.6 : 0), byy + Math.sin(ph - i * 0.9) * (m.walk ? 1.6 : 0.6) * (1 - flat)]; // 第 i 節（0＝胸，往後排）
  for (let i = 6; i >= 0; i--) { // 從尾端往前畫：細足、後掠的長棘、甲節
    const [x, y] = seg(i), r = 5 - i * 0.5, step = m.walk ? Math.sin(ph + i * 1.6) * 2 : 0;
    if (i < 6) { s.stroke(x, y + r - 1, x - 2 + step, gy - 1, DP.shell); s.stroke(x + 2, y + r - 1, x + 3 - step, gy - 1, s.tone(DP.shell, -1)); }
    const lx = -0.55 - flat * 0.4, ly = -Math.sqrt(1 - lx * lx);
    spike(s, x, y - r + 1, lx, ly, (11 - i * 0.9) * (1 - flat * 0.3), 1.3, DP.tip, 0.1);
    s.blob(x, y, r + 0.5, r, i % 2 ? DP.bone : DP.shell, i % 2 ? 0 : 0.1);
  }
  const [tx, ty] = seg(6); spike(s, tx - 2, ty, -1, -0.05, 9, 1.6, DP.shell); // 尾端的尖節
  const hx = bx + 19 + struck * 2 - wound * 2, hy = byy - 1; // 楔形的頭
  s.poly([[hx - 5, hy - 4.5], [hx + 8, hy - 0.5], [hx + 8, hy + 1], [hx - 5, hy + 4.5]], DP.shell, 0.15);
  s.stroke(hx + 4, hy + 2, hx + 7, hy + 4 + (wound + struck) * 2, DP.bone); // 下顎（蓄勢與出手時張開）
  s.px(hx + 1, hy - 2, DP.eye);
  s.light(hx + 1.5, hy - 1.5, 1.8 + wound * 1.5, [190, 245, 255]);
  return finishSprite(s, 40, gy, 24, pose.facingLeft);
}

// ───────────────────────── 躍棘甲蟲 ─────────────────────────
// 棕紅色的昆蟲：頭上很長的彎觸角、粗大的口器與胸前鉤足、後腹厚、背甲分瓣。靠觸角與前肢的鉤形和別的甲蟲區分。
const DB = { shell: "#7a3020", belly: "#3a1a18", leg: "#2a1512", feeler: "#b08840", eye: "#ffbe8c" };

/** 招式 → 動作樣式：jump／jumpBack＝騰空（縮腿、鉤足前伸）；其餘＝壓腹、前鉤抬高再往前鉤下。 */
const DREADBUG_MOVES = { jump: "jump", jumpBack: "jump" };

/** 圖面向右。高約 24 像素（不含觸角的彎度）。 */
export function paintDreadBug(pose) {
  const s = new Sheet(84, 60), m = motion(pose), sw = m.swing, jump = pose.move === "jump";
  const gy = 50, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const bx = 38 + (jump ? 0 : struck * 3 - wound * 1.5), byy = gy - 11 + Math.round(-m.bob + wound * 2 + m.flinch) + (m.walk ? 0 : m.breathe * 0.4);
  const tuck = jump ? struck * 0.5 : 0;
  const legs = (far) => [-8, 0].forEach((ox, i) => { // 兩對走路的足
    const ph = (i % 2 ? 1 : -1) * (far ? -1 : 1), up = far ? 1 : 0;
    jointLeg(s, [bx + ox + 2, byy + 3], [bx + ox - 3 + i * 5, byy - 3 - up], [bx + ox - 5 + i * 9 + m.stride * ph * 2.5, gy - up - Math.max(0, m.stride * ph) * 2 - tuck * 8], far ? 1.6 : 2, DB.leg, far ? -0.4 : 0);
  });
  legs(true);
  s.blob(bx - 9, byy - 1, 10, 8, DB.belly, -0.1); // 厚後腹
  s.poly([[bx - 18, byy - 2], [bx - 12, byy - 9], [bx - 1, byy - 9], [bx + 1, byy - 2]], DB.shell, 0.1); // 分瓣的背甲
  s.stroke(bx - 9, byy - 9, bx - 10, byy - 2, DB.belly); // 背甲的縫
  s.blob(bx + 5, byy - 1, 5.5, 5.5, DB.shell); // 胸
  const hx = bx + 12 + struck * 1.5, hy = byy - 1 - wound;
  s.blob(hx, hy, 4, 3.8, DB.shell, 0.1); // 頭與粗口器
  s.stroke(hx + 3, hy + 1, hx + 6, hy + 4, DB.leg, 2);
  s.px(hx + 1, hy - 1, DB.eye);
  s.light(hx + 1.5, hy - 0.5, 1.5, [255, 190, 140]);
  for (const k of [0, 1]) curve(s, [[hx + 1, hy - 3], [hx - 2 + k * 3, hy - 13 - k], [hx - 12 + k * 4 - m.lag * 2, hy - 17 + k * 2], [hx - 20 + k * 4 - m.lag * 3, hy - 12 + k * 2]], 1.2, 0.8, k ? s.tone(DB.feeler, -1) : DB.feeler); // 很長的彎觸角
  legs(false);
  const tip = jump ? [bx + 18 + struck * 3, byy - 2] : [by(sw, bx + 15, bx + 12, bx + 20), by(sw, gy - 2, byy - 15, gy - 1)]; // 胸前的大鉤足：抬高 → 鉤下
  const knee = jump ? [bx + 12, byy - 7] : [by(sw, bx + 12, bx + 7, bx + 14), by(sw, byy - 5, byy - 12, byy - 6)];
  jointLeg(s, [bx + 6, byy + 1], knee, tip, 3, DB.shell, 0.1, DB.feeler);
  if (sw !== 0) s.light(bx - 8, byy - 5, 1.5 + wound * 2, [200, 80, 130]);
  return finishSprite(s, 38, gy, 25, pose.facingLeft);
}

// ───────────────────────── 灰針翅獸 ─────────────────────────
// 大型的甲蟲／蠅式飛獸：胸腹厚、口器突出、背上兩大片帶裂口的暗綠硬膜翼、側邊細肢與長觸鬚往外伸。不是一顆飛球。浮空。
const FL = { shell: "#5f7a7c", belly: "#5a3a4a", wing: "#2f4a3a", leg: "#1f2428", eye: "#d2ff96" };

/** 招式 → 動作樣式：paralyze＝腹部鼓起聚光再射；其餘＝胸腹固定朝向、口器往前推出。 */
const FLY_MOVES = { paralyze: "charge" };

/** 圖面向右，浮空離地約 15 像素；含翼高約 38。 */
export function paintFly(pose) {
  const s = new Sheet(72, 72), m = motion(pose), sw = m.swing, charge = pose.move === "charge";
  const gy = 64, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const cx = 32 - wound * 1.5 + struck, cy = gy - 22 + hover(m, 1.5) - Math.round(m.flinch * 2);
  const beat = (pose.cycle ?? 0) % 2; // 拍翼：兩格交替，前後兩層錯開
  const wing = (far) => {
    const up = (beat === (far ? 1 : 0) ? -1 : 1) * 3, ox = far ? 3 : 0, c = far ? s.tone(FL.wing, -1) : FL.wing;
    s.poly([[cx - 1 + ox, cy - 4], [cx - 6 + ox, cy - 16 + up], [cx - 13 + ox, cy - 15 + up], [cx - 15 + ox, cy - 9 + up * 0.6], [cx - 11 + ox, cy - 8 + up * 0.6], [cx - 14 + ox, cy - 3 + up * 0.3], [cx - 5 + ox, cy - 1]], c, far ? -0.2 : 0.1); // 帶裂口的硬膜翼
    s.stroke(cx - 1 + ox, cy - 4, cx - 12 + ox, cy - 13 + up, FL.leg);
  };
  wing(true);
  for (const [ox, len] of [[-4, 7], [0, 8], [4, 7]]) s.stroke(cx + ox, cy + 4, cx + ox - 2 - m.lag, cy + 4 + len, FL.leg); // 垂著的細肢
  const swell = charge ? wound * 2 + struck : wound * 0.8;
  s.blob(cx - 5, cy + 2, 6 + swell, 5 + swell, FL.belly, -0.1); // 厚腹
  s.blob(cx + 2, cy, 6, 5.5, FL.shell); // 胸
  wing(false);
  const hx = cx + 9, hy = cy + 1;
  s.blob(hx, hy, 3.6, 3.4, FL.shell, 0.1); // 頭
  const out = by(sw, 4, 2, 8);
  s.stroke(hx + 2, hy + 2, hx + 2 + out, hy + 3 + out * 0.4, FL.leg, 2); // 突出的口器
  for (const k of [0, 1]) curve(s, [[hx, hy - 3], [hx + 5, hy - 9 - k * 2], [hx + 11 - m.lag, hy - 10 - k * 3]], 1, 0.8, FL.leg); // 長觸鬚
  s.px(hx + 1, hy - 1, FL.eye);
  s.light(hx + 1.5, hy - 0.5, 1.5, [210, 255, 150]);
  if (wound > 0) s.light(charge ? cx - 5 : hx + 2 + out, charge ? cy + 2 : hy + 3, 1.5 + wound * 3, [220, 230, 255]);
  return finishSprite(s, 32, gy, 40, pose.facingLeft);
}

// ───────────────────────── 裂囊奔鼠 ─────────────────────────
// 黑暗的瘦鼠：四足尖爪、尖嘴低頭、背上毛刺、小耳、像鞭子一樣拖在身後的細長尾。狹長而低；腹囊的暗紅光在蓄勢時漲亮。
const RT = { fur: "#2a3230", dark: "#161b1a", claw: "#8f9a92", sac: "#d2452a", eye: "#ff9a5a" };

/** 動作：貼地奔跑；蓄勢縮身、腹囊漲亮，出手往前竄。圖面向右，背高約 13 像素。 */
export function paintRat(pose) {
  const s = new Sheet(76, 40), m = motion(pose), sw = m.swing;
  const gy = 32, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const bx = 38 + struck * 4 - wound * 2, byy = gy - 7 + Math.round(-m.bob * 0.6 + wound + m.flinch);
  const leg = (far) => beastLegs(s, m, far, { front: bx + 6, hind: bx - 6, y: byy + 1, gy, len: 7.5, w: far ? 1.6 : 2, color: far ? RT.dark : RT.fur, paw: RT.claw, step: 3.5, reach: struck * 2 });
  leg(true);
  const wave = Math.sin(((pose.cycle ?? 0) / (m.walk ? 4 : 16)) * Math.PI * 2) * (m.walk ? 2 : 1);
  curve(s, [[bx - 9, byy], [bx - 16, byy + 2 + wave], [bx - 24, byy - 1 - wave], [bx - 31, byy + 1 + wave * 0.5]], 1.8, 0.8, RT.dark); // 鞭子般的長尾
  s.limb(bx - 8, byy, bx + 7, byy, 6.5 - wound, 6, RT.fur); // 狹長的身體
  for (let i = 0; i < 5; i++) spike(s, bx - 6 + i * 3, byy - 2.5, -0.5, -0.87, 3.5 + (i % 2), 1, RT.dark, 0.2); // 背上的毛刺
  s.px(bx - 2, byy + 2, RT.sac, 4, 2); // 腹囊
  s.light(bx, byy + 2, 1.5 + wound * 3.5 + (m.walk ? 0 : Math.max(0, m.breathe) * 0.5), [255, 120, 50]);
  const hx = bx + 11 + struck * 2, hy = byy + 1; // 低低的尖嘴頭
  s.poly([[hx - 4, hy - 3.5], [hx + 7, hy + 1], [hx + 7, hy + 2], [hx - 4, hy + 3]], RT.fur, 0.1);
  s.px(hx - 3, hy - 5, RT.fur, 2, 2); // 小耳
  s.px(hx + 1, hy - 1, RT.eye); s.px(hx + 7, hy + 1, RT.claw);
  leg(false);
  return finishSprite(s, 38, gy, 14, pose.facingLeft);
}

// ───────────────────────── 囊砲重獸 ─────────────────────────
// 大腹多足的甲殼砲獸：圓厚的身軀、長而尖的側足、頭殼展成大叉角、背脊一排橙紅的棘刺突片。重點是大腹、長足、背刺的扇形。
const AR = { hide: "#5a5a3a", shell: "#2e2f2a", leg: "#23241f", fin: "#d2562a", horn: "#8a8468", glow: "#ffaa50" };

/** 招式 → 動作樣式：barrage＝腹部壓縮、前端抬高、砲口聚光再連射；其餘（melee）＝前足抬起再刺下。 */
const ARTILLERY_MOVES = { barrage: "barrage" };
/** 這隻自己的階段分類：fire＝連射中（維持出手姿勢）。 */
const ARTILLERY_PHASES = { fire: "hold" };

/** 圖面向右。含背刺高約 46 像素。 */
export function paintArtillery(pose) {
  const s = new Sheet(116, 86), m = motion(pose), sw = m.swing, barrage = pose.move === "barrage";
  const gy = 76, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const squash = barrage ? wound * 2 : 0, raise = barrage ? wound * 5 + struck * 3 : 0; // 腹部壓縮、前端抬高
  const bx = 52, byy = gy - 22 + Math.round(m.bob + squash + m.flinch) + (m.walk ? 0 : m.breathe * 0.5);
  const legs = (far) => (far ? [-20, -8, 14, 24] : [-25, -12, 18, 29]).forEach((ox, i) => { // 長而尖的側足
    const ph = (i % 2 ? 1 : -1) * (far ? -1 : 1), up = far ? 1 : 0;
    let tip = [bx + ox + m.stride * ph * 3, gy - up - Math.max(0, m.stride * ph) * 3], kneeY = byy - 16 - up;
    if (i === 3 && !barrage) { tip = [by(sw, tip[0], bx + ox - 4, bx + ox + 5), by(sw, tip[1], byy - 18, gy - up)]; kneeY = by(sw, kneeY, byy - 24, byy - 10); } // melee：最前面的一對抬起 → 刺下
    jointLeg(s, [bx + ox * 0.25, byy + 4], [bx + ox * 0.7, kneeY], tip, far ? 2.6 : 3.2, AR.leg, far ? -0.4 : 0, far ? null : AR.horn);
  });
  legs(true);
  for (let i = 0; i < 6; i++) { // 背脊的橙紅棘刺（扇形）
    const a = -2.6 + i * 0.36, len = 11 + (i % 2) * 4;
    spike(s, bx - 4 + Math.cos(a) * 12, byy - 6 + Math.sin(a) * 12, Math.cos(a), Math.sin(a), len, 2.4, AR.fin, i % 2 ? 0 : 0.2);
  }
  s.blob(bx - 3, byy, 20, 16 - squash, AR.hide); // 圓厚的大腹
  s.blob(bx - 3, byy + 7, 15, 6, AR.shell, -0.2);
  s.blob(bx - 6, byy - 6, 13, 7, AR.shell, 0.1); // 背甲
  s.light(bx - 2, byy + 2, 3 + wound * 3, [255, 140, 60]);
  const hx = bx + 20, hy = byy - 2 - raise; // 頭端：口器（砲口）與大叉角
  s.blob(hx, hy, 7, 6.5, AR.shell, 0.1);
  for (const sg of [-1, 1]) curve(s, [[hx + 2, hy - 4 * sg + (sg < 0 ? 0 : 1)], [hx + 9, hy - 9 * sg], [hx + 17, hy - 7 * sg]], 3, 1, AR.horn, sg < 0 ? 0.1 : -0.2); // 大叉角（上下各一支）
  s.blob(hx + 6, hy + 0.5, 2.8, 2.6, DARK, -1); // 砲口
  if (barrage && sw !== 0) { s.px(hx + 5, hy, AR.glow, 2, 2); s.light(hx + 6, hy + 0.5, 2 + Math.abs(sw) * 3.5, [255, 170, 80]); }
  s.px(hx + 1, hy - 3, AR.glow);
  legs(false);
  return finishSprite(s, 52, gy, 47, pose.facingLeft);
}

// ───────────────────────── 裂巢孵化器 ─────────────────────────
// 低矮的深綠黑巢體：中央近球狀、左右各一片往上彎的大殼瓣、表面粗糙像甲與苔；底部貼地，不會走。
const SN = { shell: "#1f2b24", moss: "#33473a", seam: "#c9642a" };

/** 動作：待機小幅呼吸；生成（蓄勢／出手）時兩側殼瓣張開、內縫亮起。高約 30 像素。 */
export function paintSpawner(pose) {
  const s = new Sheet(92, 60), m = motion(pose), open = Math.max(0, -m.swing) + Math.max(0, m.swing) + (pose.state === "windup" ? 0.3 : 0);
  const cx = 46, gy = 52, breathe = m.breathe * 0.6, sx = Math.round(m.flinch * 1.5);
  for (const sg of [-1, 1]) curve(s, [[cx + sx + sg * 14, gy - 4], [cx + sx + sg * (23 + open * 4), gy - 14], [cx + sx + sg * (20 + open * 6), gy - 25 - breathe], [cx + sx + sg * (12 + open * 7), gy - 29 - breathe]], 8, 2, SN.shell, sg < 0 ? 0.1 : -0.15); // 往上彎的大殼瓣
  s.blob(cx + sx, gy - 10, 17, 11 + breathe * 0.5, SN.shell); // 近球狀的巢體
  s.blob(cx + sx - 5, gy - 14, 7, 4, SN.moss, 0.1); s.blob(cx + sx + 8, gy - 8, 5, 3, SN.moss, -0.1); // 苔
  s.poly([[cx + sx - 22, gy], [cx + sx - 17, gy - 6], [cx + sx + 17, gy - 6], [cx + sx + 22, gy]], SN.shell, -0.2); // 貼地的底
  s.stroke(cx + sx, gy - 19, cx + sx - 1, gy - 12, SN.seam); s.stroke(cx + sx - 1, gy - 12, cx + sx + 1, gy - 6, SN.seam); // 內縫的低亮光
  s.light(cx + sx, gy - 12, 3 + open * 4 + Math.max(0, breathe), [255, 120, 60]);
  return finishSprite(s, cx, gy, 31, pose.facingLeft);
}

// ───────────────────────── 碎輪石柱 ─────────────────────────
// 直立的黑色嶙峋石柱：底部粗、上面幾根長尖枝往上分叉，像斷裂的岩筍或枯樹幹；表面暗，靠側邊的邊光辨識。不會動。
const PL = { rock: "#1c1d22", edge: "#4a5a58", crack: "#d3ae9d" };

/** 動作：受擊時晃一下；蓄勢（預警）時柱身出現亮裂紋。高約 40 像素。 */
export function paintPillar(pose) {
  const s = new Sheet(56, 62), m = motion(pose), cx = 28 + Math.round(m.flinch * 1.5), gy = 54;
  for (const [ox, lx, len, w] of [[-5, -0.45, 20, 3], [0, -0.05, 27, 3.6], [5, 0.4, 22, 3], [9, 0.75, 12, 2.2]]) spike(s, cx + ox, gy - 14, lx, -Math.sqrt(1 - lx * lx), len, w, PL.rock, lx < 0 ? 0.25 : -0.1); // 往上分叉的長尖枝
  s.poly([[cx - 12, gy], [cx - 9, gy - 13], [cx - 3, gy - 18], [cx + 7, gy - 17], [cx + 12, gy - 9], [cx + 13, gy]], PL.rock, 0.05); // 粗底
  s.stroke(cx - 9, gy - 12, cx - 7, gy - 2, PL.edge); s.stroke(cx - 4, gy - 17, cx - 9, gy - 30, PL.edge); s.stroke(cx - 1, gy - 20, cx - 1, gy - 36, PL.edge); // 側邊的邊光
  if (pose.state === "windup") { for (let i = 0; i < 3; i++) s.stroke(cx - 6 + i * 6, gy - 14, cx - 4 + i * 6, gy - 4, PL.crack); s.light(cx, gy - 9, 4, [230, 190, 170]); }
  return finishSprite(s, 28, gy, 41, pose.facingLeft);
}

// ───────────────────────── 裂隙蛋殼 ─────────────────────────
// 穿行獸留下的孵化物：不規則的多尖晶簇／殼核，中心一道縫光。低亮的暗晶；快孵化（蓄勢）時裂縫亮起。
const EG = { crystal: "#2f3a4a", seam: "#6fd8e8", hot: "#c8f6ff" };

/** 高約 16 像素。蛋殼的 action 只有階段名稱（沒有進度），所以看 state 是不是 windup。 */
export function paintEgg(pose) {
  const s = new Sheet(36, 34), m = motion(pose), hot = pose.state === "windup" || pose.state === "attack";
  const cx = 17 + Math.round(m.flinch), gy = 27;
  for (const [ox, lx, len, w] of [[-3, -0.6, 9, 2.4], [0, -0.1, 13, 3], [3, 0.5, 10, 2.4], [5, 0.85, 6, 2]]) spike(s, cx + ox, gy - 4, lx, -Math.sqrt(1 - lx * lx), len, w, EG.crystal, lx < 0 ? 0.3 : -0.1); // 多尖晶簇
  s.blob(cx, gy - 4, 6, 4.5, EG.crystal, -0.1); // 殼核
  s.stroke(cx - 1, gy - 9, cx + 1, gy - 2, hot ? EG.hot : EG.seam); // 中心的縫光
  s.light(cx, gy - 5, hot ? 5 : 2 + Math.max(0, m.breathe) * 0.6, hot ? [170, 235, 255] : [90, 190, 210]);
  return finishSprite(s, 17, gy, 17, pose.facingLeft);
}

// ───────────────────────── 裂冠地龍（首領） ─────────────────────────
// 龐大的甲殼蟲龍：身體低伏、前端一根尖長的獨角、左右成對的大鉤前肢、背後長出黑色的彎管、甲片之間是冷青綠的甲縫。沒有翅膀。
// 翻滾時全身收成一顆重甲團。
const AZ = { shell: "#1d1e24", plate: "#2f323b", bone: "#a9a596", teal: "#4fd0bc", eye: "#e6fff6" };

/**
 * 招式 → 動作樣式（招式名稱＝src/sim/batches/zone_despair_boss.js、zone_despair_boss_hard.js 的 startAction）：
 *   strike＝大鉤前肢張開抬高再夾下（普攻）；stomp＝前半身抬起再整個砸下（各種踩踏）；
 *   roar＝仰頭、鉤肢張開、背管豎起、甲縫大亮（咆哮、召喚）；roll＝出手時收成重甲團（翻滾）。
 */
const AZURAK_MOVES = { atk: "strike", altAtk: "strike", stompBlock: "stomp", stompGlobal: "stomp", stompTarget: "stomp", doubleStomp: "stomp", stompProjectile: "stomp", roarAtk: "roar", summonDisplacers: "roar", spawnMonsters: "roar", roll: "roll" };
/** 這隻自己的階段分類：roar＝咆哮放出去的那一段（維持出手）。 */
const AZURAK_PHASES = { roar: "hold", dash: "loop" }; // dash＝翻滾中：維持甲團、循環格照走（球才會轉）

/** 翻滾中的重甲團：甲片繞一圈、甲縫發光。spin＝0–3（畫面的輪播格數，讓它看起來在滾）。 */
function azurakBall(s, cx, cy, spin) {
  const R = 25;
  s.blob(cx, cy, R, R, AZ.shell);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + spin * 0.45, x = cx + Math.cos(a) * R * 0.62, y = cy + Math.sin(a) * R * 0.62;
    s.blob(x, y, 8.5, 7, AZ.plate, Math.sin(a) < 0 ? 0.15 : -0.15);
    spike(s, cx + Math.cos(a) * (R - 2), cy + Math.sin(a) * (R - 2), Math.cos(a + 0.5), Math.sin(a + 0.5), 8, 2.4, AZ.bone);
    s.stroke(cx + Math.cos(a + 0.45) * 6, cy + Math.sin(a + 0.45) * 6, cx + Math.cos(a + 0.45) * (R - 3), cy + Math.sin(a + 0.45) * (R - 3), AZ.teal);
  }
  s.light(cx, cy, 8, TEAL);
}

/** 圖面向右。含背管高約 76 像素、身長約 106。 */
export function paintAzurak(pose) {
  const s = new Sheet(184, 122), m = motion(pose), sw = m.swing, kind = pose.move || "strike";
  const gy = 108, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  if (kind === "roll" && pose.state === "attack") { azurakBall(s, 88, gy - 27, (pose.cycle ?? 0) % 4); return finishSprite(s, 88, gy, 60, pose.facingLeft); }
  const rear = kind === "stomp" ? wound * 9 - struck * 2 : kind === "roar" ? (wound + struck) * 5 : kind === "roll" ? -wound * 3 : 0; // 前半身抬起
  const bx = 84 + (kind === "strike" ? struck * 3 - wound * 2 : 0), byy = gy - 22 + Math.round(m.bob * 1.5 + m.flinch * 2 + (kind === "roll" ? wound * 4 : 0)) + (m.walk ? 0 : m.breathe * 0.7);
  const flare = kind === "roar" ? wound + struck : 0, glow = flare + (kind === "stomp" ? wound : 0);
  const legs = (far) => [-26, -8, 12].forEach((ox, i) => { // 三對短而厚的足
    const ph = (i % 2 ? 1 : -1) * (far ? -1 : 1), up = far ? 2 : 0;
    const knee = [bx + ox + 5, byy + 4 - up], foot = [bx + ox + 7 + m.stride * ph * 3, gy - up - Math.max(0, m.stride * ph) * 3], c = far ? AZ.shell : AZ.plate, bias = far ? -0.4 : 0;
    s.limb(bx + ox, byy + 8, knee[0], knee[1], 7, 6, c, bias); s.limb(knee[0], knee[1], foot[0], foot[1], 6, 3.5, c, bias);
    s.px(foot[0] - 2, foot[1], AZ.bone, 5, 1); // 腳爪
  });
  /** 大鉤前肢：肩 → 肘 → 鉤尖（骨灰色的鉤）。 */
  const hook = (far) => {
    const o = far ? -5 : 0, sh = [bx + 22 + o, byy - 2 - rear * 0.7];
    let elbow = [sh[0] + 9, sh[1] - 16], tip = [sh[0] + 22, sh[1] + 12];
    if (kind === "strike") { elbow = [sh[0] + by(sw, 9, 4, 12), sh[1] + by(sw, -16, -24, -8)]; tip = [sh[0] + by(sw, 22, 16, 26), sh[1] + by(sw, 12, -26, 18)]; }
    else if (kind === "stomp") { elbow = [sh[0] + 9, sh[1] - 16 - wound * 4]; tip = [sh[0] + 22 + wound * 2, sh[1] + 12 - wound * 14 + struck * 8]; }
    else if (kind === "roar") { elbow = [sh[0] + 10 + flare * 3, sh[1] - 18]; tip = [sh[0] + 24 + flare * 8, sh[1] - 4 - flare * 14]; }
    const mid = [lerp(elbow[0], tip[0], 0.45), lerp(elbow[1], tip[1], 0.45)], c = far ? AZ.shell : AZ.plate, bias = far ? -0.4 : 0;
    s.limb(sh[0], sh[1], elbow[0], elbow[1], 9, 8, c, bias); s.limb(elbow[0], elbow[1], mid[0], mid[1], 8, 6.5, c, bias); // 粗壯的上臂與前臂
    s.blob(elbow[0], elbow[1], 5, 5, c, bias + 0.1);
    curve(s, [mid, [lerp(elbow[0], tip[0], 0.8) + 4, lerp(elbow[1], tip[1], 0.8)], tip], 6, 1.2, AZ.bone, far ? -0.3 : 0.1); // 骨灰色的大鉤
  };
  legs(true); hook(true);
  for (const [ox, h, lean] of [[-30, 30, -10], [-18, 40, -6], [-4, 46, -2], [8, 38, 4]]) { // 背後的黑色彎管（咆哮時豎起）
    const x0 = bx + ox, y0 = byy - 12, tip = [x0 + lean * (1 - flare * 0.7) - 10 * (1 - flare) - m.lag * 3, y0 - h * (0.82 + flare * 0.18)];
    curve(s, [[x0, y0], [x0 + lean * 0.4, y0 - h * 0.5], tip], 4.5, 2, AZ.shell, -0.1);
    s.px(tip[0] - 1, tip[1] - 1, AZ.teal, 2, 2); s.light(tip[0], tip[1], 1.6 + glow * 1.5, TEAL);
  }
  spike(s, bx - 40, byy + 2, -1, 0.15, 14, 5, AZ.shell); // 短尾
  const plates = [[-28, 0, 16, 13], [-8, -3 - rear * 0.3, 21, 17], [14, -1 - rear * 0.7, 17, 15]]; // 三片甲（尾 → 頭）
  for (const [ox, oy, rx, ry] of plates) s.blob(bx + ox, byy + oy, rx, ry, AZ.shell);
  for (const [ox, oy, rx, ry] of plates) s.blob(bx + ox, byy + oy - ry * 0.35, rx * 0.8, ry * 0.55, AZ.plate, 0.1);
  for (const [ox, oy] of [[-18, 0], [3, -2 - rear * 0.5]]) { // 甲片之間的冷青綠甲縫
    for (let i = 0; i < 4; i++) s.stroke(bx + ox + (i % 2), byy + oy - 12 + i * 6, bx + ox + ((i + 1) % 2), byy + oy - 6 + i * 6, AZ.teal);
    s.light(bx + ox, byy + oy, 3 + glow * 3, TEAL);
  }
  legs(false);
  const hx = bx + 31, hy = byy - 1 - rear; // 頭與尖長的獨角
  s.poly([[hx - 8, hy - 8], [hx + 10, hy - 3], [hx + 12, hy + 3], [hx - 8, hy + 9]], AZ.plate, 0.1);
  const up = flare * 0.25; // 咆哮時獨角抬高
  spike(s, hx + 5, hy - 5, Math.cos(-0.5 - up), Math.sin(-0.5 - up), 32, 4, AZ.bone, 0.15);
  s.stroke(hx + 4, hy + 5, hx + 11, hy + 4 + (wound + struck) * 2.5, AZ.shell, 2); // 下顎
  s.px(hx + 3, hy - 1, AZ.eye, 2, 1);
  s.light(hx + 4, hy - 0.5, 2 + glow * 1.5, [200, 255, 240]);
  hook(false);
  return finishSprite(s, 84, gy, 76, pose.facingLeft);
}

/** 新風格登記（zone_despair.js 併進區域包的 styled）：繪製器名稱 → { moves: 招式 → 動作樣式, phases: 這隻自己的階段分類 }。 */
export const DESPAIR_STYLED = {
  despairDisplacer: { moves: DISPLACER_MOVES }, despairDreadBug: { moves: DREADBUG_MOVES }, despairFly: { moves: FLY_MOVES }, despairRat: {},
  despairArtillery: { moves: ARTILLERY_MOVES, phases: ARTILLERY_PHASES }, despairSpawner: {}, despairPillar: {}, despairEgg: {},
  despairAzurak: { moves: AZURAK_MOVES, phases: AZURAK_PHASES },
};
