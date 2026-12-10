// 熔脊敵人與首領的新風格繪製器（外觀翻新，樣板 A）：裂焰行者、赤縫伏蛛、熔脈立柱、赤爐重拳、燎痕追跡者、赤燼泰坦（首領）。
// 造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。簽名：(pose) => { buf, ax, ay, top, lights }；動畫欄位 state／t／cycle／move 由 src/render/enemy_anim.js 算。
// 呼叫者：zone_lavaland.js（painters 表與新風格登記 styled）→ sprite_registry.js；素材綁定在 content/batches/zone_lavaland.js。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, by, zig, finishSprite, DARK } from "../sprites/style_kit.js";
import { jointLeg, curve, beastLegs, arm, spike } from "../sprites/creature_kit.js";

const FIRE = [255, 170, 90]; // 熔光的顏色（發光層）

// ───────────────────────── 裂焰行者 ─────────────────────────
// 直立的熾紅火元素人形：沒有五官、頭肩是尖棘、長爪、胸口火亮；腰下是暗紅的碎布／熔片，腳是厚重的焦岩塊。不是一團圓火球。
const CW = { rock: "#231b1f", limb: "#8a2418", rag: "#5e1612", core: "#f08a3a", hot: "#ffd27a" };

/** 招式 → 動作樣式：cinderBlast＝雙手高舉再往下壓（炸開）；其餘＝雙手收到胸前、再一起往前導火。 */
const CINDERWALKER_MOVES = { cinderBlast: "blast" };
/** 這隻自己的階段分類：burn＝持續噴火（維持出手姿勢）。 */
const CINDERWALKER_PHASES = { burn: "hold" };

/** 錨點＝腳底，站著高約 46 像素。 */
export function paintCinderwalker(pose) {
  const s = new Sheet(76, 78), m = motion(pose), sw = m.swing, blast = pose.move === "blast";
  const cx = 34, gy = 70, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const dy = Math.round(-m.bob + m.flinch * 2 + (m.walk ? 0 : m.breathe * 0.5));
  const hipY = gy - 18 + dy, shY = hipY - 15, headY = shY - 5, lag = m.lag * 2;
  const lean = blast ? 0 : struck * 2 - wound * 1.5;
  for (const sg of [-1, 1]) { // 腿：深紅的腿接厚重的焦岩塊腳
    const lift = Math.max(0, m.stride * sg) * 2, fx = cx + sg * 5, fy = gy - 4 - lift;
    s.limb(cx + sg * 3, hipY, fx, fy - 3, 3.5, 3, CW.limb, sg < 0 ? -0.2 : -0.4);
    s.poly([[fx - 4, fy + 4], [fx - 3.5, fy - 4], [fx + 3, fy - 5], [fx + 4.5, fy + 4]], CW.rock, sg < 0 ? 0.1 : -0.1);
    if (m.walk && lift === 0) s.px(fx + sg * 5, gy - 1, CW.core); // 落腳的短火星
  }
  s.poly([[cx - 5, hipY - 2], [cx + 5, hipY - 2], ...zig(cx + 7 + lag, cx - 7 + lag, hipY + 10, 4, 5)], CW.rag, -0.1); // 腰下的碎布／熔片
  s.poly([[cx - 6 + lean, shY], [cx + 6 + lean, shY], [cx + 4, hipY], [cx - 4, hipY]], CW.limb); // 軀幹
  const kx = cx + lean * 0.8, ky = shY + 6; // 胸口的火核（待機時跟著呼吸脈動）
  s.blob(kx, ky, 3.2, 3.8, CW.core, 0.3);
  s.px(kx - 1, ky - 1, CW.hot, 2, 2);
  s.light(kx, ky, 3.5 + wound * 2 + (m.walk ? 0 : m.breathe * 0.6), FIRE);
  for (const sg of [-1, 1]) { // 長臂與長爪
    let tx = cx + sg * 8, ty = hipY + 3 + m.stride * sg;
    if (blast) { tx = cx + sg * by(sw, 8, 10, 14); ty = by(sw, ty, shY - 9, shY + 8); }
    else { tx = by(sw, tx, cx + sg * 4 - 1, cx + 13 + sg * 2.5); ty = by(sw, ty, shY + 7, shY + 5 - sg * 2); }
    const j = arm(s, cx + lean + sg * 6, shY + 2, tx, ty, 7.5, 7.5, sg, 3, CW.limb, CW.limb, sg < 0 ? 0 : -0.2);
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    for (const k of [-0.45, 0, 0.45]) s.stroke(j.hx, j.hy, j.hx + Math.cos(ua + k) * 5, j.hy + Math.sin(ua + k) * 5, CW.core);
    if (sw !== 0) s.light(j.hx + Math.cos(ua) * 3, j.hy + Math.sin(ua) * 3, 1.5 + Math.abs(sw) * 2.5, [255, 210, 140]);
    spike(s, cx + lean + sg * 6, shY + 1, sg * 0.7, -0.7, 6, 2, CW.rock); // 肩上的尖棘
  }
  s.blob(cx + lean, headY, 3.2, 3.6, CW.limb, 0.1); // 頭：沒有五官，只有一道火縫
  for (const [dx, dyy, l] of [[-0.55, -0.83, 6], [0, -1, 8], [0.55, -0.83, 6]]) spike(s, cx + lean + dx * 2, headY - 1.5, dx, dyy, l, 1.6, CW.rock);
  s.px(cx + lean - 1, headY, CW.hot, 2, 1);
  s.light(cx + lean, headY, 2, [255, 210, 130]);
  return finishSprite(s, cx, gy, 46, pose.facingLeft);
}

// ───────────────────────── 赤縫伏蛛 ─────────────────────────
// 黑紅色的細長節足蜘蛛：圓厚的腹部、低低的頭胸、足尖張開，腹背有暗紅的熔熱質感。細腿和大腹的對比（不是岩石蠍鉗）。
const RS = { shell: "#1d1a20", belly: "#6a2a20", molten: "#f08a3a", hot: "#ffd27a" };

/** 招式 → 動作樣式：spiderShot＝前半身抬高、口器聚光再噴；spiderJump＝收足壓低再彈開；其餘（咬）＝前足抬起再撲。 */
const RIFTSPIDER_MOVES = { spiderShot: "spit", spiderJump: "jump" };

/** 圖面向右。站著高約 24 像素。 */
export function paintRiftspider(pose) {
  const s = new Sheet(84, 52), m = motion(pose), sw = m.swing, jump = pose.move === "jump", spit = pose.move === "spit";
  const gy = 44, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const lunge = jump || spit ? 0 : struck * 4 - wound * 1.5, rear = spit ? wound * 3 + struck * 1.5 : 0; // rear：前半身抬高
  const bx = 40 + lunge, byy = 33 + Math.round(-m.bob + (jump ? wound * 4 : 0) + m.flinch) + (m.walk ? 0 : m.breathe * 0.4);
  const tuck = jump ? wound * 0.4 - struck * 0.15 : 0;
  const legs = (far) => (far ? [-19, -11, 12, 20] : [-23, -14, 15, 24]).forEach((ox, i) => {
    const ph = (i % 2 ? 1 : -1) * (far ? -1 : 1), up = far ? 1 : 0;
    let tip = [bx + ox * (1 - tuck) + m.stride * ph * 3, gy - Math.max(0, m.stride * ph) * 3 - up], kneeY = byy - 12 - up;
    if (i === 3 && !jump && !spit) { tip = [by(sw, tip[0], bx + ox * 0.8, bx + ox + 4), by(sw, tip[1], byy - 13, gy - up)]; kneeY = by(sw, kneeY, byy - 16, byy - 8); } // 最前面的一對：抬起 → 落下
    jointLeg(s, [bx + 3 + ox * 0.1, byy + 1], [bx + ox * 0.55 * (1 - tuck), kneeY], tip, far ? 1.5 : 1.9, RS.shell, far ? -0.5 : 0, far ? null : RS.molten);
  });
  legs(true);
  const ax = bx - 7, ay = byy - 2; // 圓厚的腹部：近黑外甲、暗紅體節、熔橙的縫
  s.blob(ax, ay, 10, 8.5, RS.shell);
  s.blob(ax + 1, ay + 2.5, 7, 5, RS.belly, -0.1);
  s.stroke(ax - 6, ay - 2, ax - 2, ay - 5, RS.molten); s.stroke(ax, ay - 5, ax + 5, ay - 1, RS.molten); s.px(ax - 3, ay, RS.hot);
  s.light(ax - 2, ay - 3, 2.5, [255, 120, 60]);
  const hx = bx + 8 + struck * 2, hy = byy + 2 - rear; // 低低的頭胸與口器
  s.limb(bx + 1, byy + 1, hx, hy, 6, 5, RS.shell);
  s.blob(hx, hy, 4.5, 3.6, RS.shell, 0.1);
  s.stroke(hx + 3, hy + 2, hx + 5.5, hy + 5 + struck, RS.belly); s.stroke(hx + 1, hy + 3, hx + 2.5, hy + 5.5 + struck, RS.belly);
  s.px(hx + 2, hy - 1, wound > 0 ? RS.hot : RS.molten, 2, 1);
  s.light(hx + 3, hy, 2 + wound * 2.5, [255, 160, 70]);
  legs(false);
  return finishSprite(s, 40, gy, 25, pose.facingLeft);
}

// ───────────────────────── 熔脈立柱 ─────────────────────────
// 尖細的焦黑岩柱：幾塊不規則的岩片疊起來，下粗上尖，岩片之間與裂縫透出強烈的橙紅光。不會動。
const LP = { rock: "#231c20", plate: "#3d3034", seam: "#e0642a", hot: "#ffc060" };

/** 動作：待機時裂光跟著呼吸明滅；蓄勢（發射前）整根亮起。高約 62 像素。 */
export function paintLavaPillar(pose) {
  const s = new Sheet(48, 80), m = motion(pose), lit = Math.max(0, -m.swing) + Math.max(0, m.swing) * 0.6;
  const cx = 24 + Math.round(m.flinch), gy = 73;
  const slabs = [[11, 14, -1], [9, 13, 1.5], [7.5, 13, -1], [5.5, 12, 1], [3.5, 10, 0]]; // 每塊岩片：底的半寬、高、左右錯開
  const seamColor = lit > 0.4 ? LP.hot : LP.seam;
  let y = gy;
  slabs.forEach(([hw, h, ox], i) => {
    const top = y - h, nhw = (slabs[i + 1]?.[0] ?? 0) + 0.8, x = cx + ox;
    s.poly([[x - hw, y], [x - nhw - 0.5, top + 1], [x + nhw, top], [x + hw, y - 1]], i % 2 ? LP.plate : LP.rock, i % 2 ? 0.05 : -0.05);
    if (i) { s.stroke(x - hw + 1, y, x + hw - 1, y - 1, seamColor); s.light(x, y, 2 + lit * 2 + (m.breathe > 0 ? 0.4 : 0), FIRE); } // 岩片之間的熔縫
    s.stroke(x - hw * 0.3, y - 2, x + hw * 0.2, top + 3, LP.seam); // 岩片上的裂縫
    y = top;
  });
  s.px(cx - 1, y, seamColor, 2, 2); // 柱頂的亮點
  s.light(cx, y + 1, 3 + lit * 3, [255, 190, 110]);
  return finishSprite(s, 24, gy, 63, pose.facingLeft);
}

// ───────────────────────── 赤爐重拳 ─────────────────────────
// 矮壯的岩甲重拳獸：頭低、軀幹厚、背肩與手腕長出大錐刺；深色岩甲下夾著紅色皮肉，拳頭粗大、腿短。剪影像會前傾猛擊的裝甲獸。
const FF = { rock: "#2f2c30", plate: "#4c5148", spike: "#5d6258", flesh: "#8a2a1c", crack: "#e8702a", hot: "#ffc060" };

/** 招式 → 動作樣式：forgeRing＝雙拳高舉再一起砸地（環爆）；其餘（forgeVolley）＝扭腰收右拳再砸下，肩背跟著下沉。 */
const FORGEFIST_MOVES = { forgeRing: "ring" };
/** 這隻自己的階段分類：punch＝連續出拳（維持出手）；forgeRing＝環爆的蓄力。 */
const FORGEFIST_PHASES = { punch: "hold", forgeRing: "windup" };

/** 錨點＝腳底，站著高約 42 像素（含背刺）。 */
export function paintForgefist(pose) {
  const s = new Sheet(108, 86), m = motion(pose), sw = m.swing, ring = pose.move === "ring";
  const cx = 52, gy = 76, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const dy = Math.round(m.bob + m.flinch * 2 + (ring ? -wound * 2 + struck * 3 : struck * 3)) + (m.walk ? 0 : m.breathe * 0.5); // 重步震身、落拳時肩背下沉
  const bodyY = gy - 21 + dy, twist = ring ? 0 : struck * 2 - wound * 2;
  for (const sg of [-1, 1]) { // 短腿
    const lift = Math.max(0, m.stride * sg) * 2, fx = cx + sg * 10, fy = gy - 3 - lift;
    s.limb(cx + sg * 8, bodyY + 8, fx, fy, 6.5, 6, FF.rock, sg < 0 ? -0.2 : -0.4);
    s.poly([[fx - 4.5, fy + 3], [fx - 4, fy - 1], [fx + 4, fy - 1], [fx + 4.5, fy + 3]], FF.plate, -0.2);
  }
  for (const [ox, len, lx] of [[-15, 10, -0.45], [-8, 14, -0.2], [0, 15, 0], [8, 14, 0.2], [15, 10, 0.45]]) spike(s, cx + twist + ox, bodyY - 9, lx, -Math.sqrt(1 - lx * lx), len, 3.4, FF.spike, -0.05); // 背肩的大錐刺（在身體後面）
  s.blob(cx + twist * 0.5, bodyY, 17, 13, FF.rock); // 厚重的軀幹
  s.blob(cx + twist * 0.5, bodyY + 5, 9, 6, FF.flesh, -0.1); // 甲下的紅色皮肉
  for (const sg of [-1, 1]) s.poly([[cx + twist + sg * 2, bodyY - 9], [cx + twist + sg * 14, bodyY - 8], [cx + twist + sg * 13, bodyY + 1], [cx + twist + sg * 3, bodyY + 3]], FF.plate, sg < 0 ? 0.15 : -0.1); // 胸甲
  s.stroke(cx - 4, bodyY + 4, cx - 1, bodyY + 8, FF.crack); s.stroke(cx + 2, bodyY + 3, cx + 4, bodyY + 8, FF.crack); // 肉縫的熱光
  s.light(cx, bodyY + 6, 3 + wound * 2, [255, 150, 70]);
  const hx = cx + twist, hy = bodyY - 6 + struck * 1.5; // 低低的頭：眉甲、兩點眼光
  s.blob(hx, hy, 6, 5, FF.rock, 0.1);
  s.poly([[hx - 6, hy - 3], [hx + 6, hy - 3], [hx + 4.5, hy], [hx - 4.5, hy]], FF.plate, 0.1);
  s.px(hx - 3, hy + 1, FF.hot); s.px(hx + 2, hy + 1, FF.hot);
  s.stroke(hx - 2, hy + 4, hx + 2, hy + 4, DARK);
  s.light(hx, hy + 1, 2, [255, 200, 120]);
  for (const sg of [-1, 1]) { // 粗臂與巨拳：平常拳頭撐在地上
    let tx = cx + sg * 21, ty = gy - 6;
    const act = ring || sg > 0;
    if (act) { tx = cx + sg * by(sw, 21, ring ? 20 : 22, ring ? 23 : 25); ty = by(sw, ty, bodyY - (ring ? 22 : 20), gy - 5); }
    else ty -= Math.max(0, m.stride * sg) * 2;
    const j = arm(s, cx + twist + sg * 15, bodyY - 6, tx, ty, 11.2, 11.2, sg, 7, FF.rock, FF.flesh, sg < 0 ? 0 : -0.2);
    s.blob(j.hx, j.hy, 6.5, 6, FF.rock, sg < 0 ? 0.1 : -0.1); // 巨拳
    s.px(j.hx - 3, j.hy + 2, FF.plate, 6, 1);
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    spike(s, j.hx - Math.cos(ua) * 5, j.hy - Math.sin(ua) * 5, Math.sin(ua) * sg, -Math.cos(ua) * sg, 6, 2.2, FF.spike); // 腕上的錐刺
    if (act && sw !== 0) s.light(j.hx, j.hy, 2 + Math.abs(sw) * 3, [255, 190, 100]);
  }
  return finishSprite(s, cx, gy, 43, pose.facingLeft);
}

// ───────────────────────── 燎痕追跡者 ─────────────────────────
// 四足的瘦狼／獵犬：長口鼻與尾巴、外露的紅色肌肉、背上和胸側是顯眼的肋骨式骨甲、肩背有尖刺、前爪大而銳利。
const ST = { muscle: "#96301f", dark: "#5c1a14", bone: "#cdbf96", claw: "#17131a", heat: "#ff9a4a", eye: "#ffe6a0" };

/** 動作：低身奔跑、頭往前伸；咬擊前胸背壓縮、弓背張口，出手整個往前撲。圖面向右，肩高約 16 像素、含背刺約 25。 */
export function paintScorchtracker(pose) {
  const s = new Sheet(88, 54), m = motion(pose), sw = m.swing;
  const gy = 46, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const bx = 42 + struck * 4 - wound * 2, byy = gy - 14 + Math.round(-m.bob + m.crouch * 2 + m.flinch) + (m.walk ? 0 : m.breathe * 0.4);
  const leg = (far) => beastLegs(s, m, far, { front: bx + 9, hind: bx - 9, y: byy + 2, gy, len: 14, w: far ? 2.4 : 2.8, color: far ? ST.dark : ST.muscle, paw: ST.claw, step: 4, reach: struck * 3 });
  leg(true);
  const wave = Math.sin(((pose.cycle ?? 0) / (m.walk ? 4 : 16)) * Math.PI * 2) * (m.walk ? 2 : 1); // 尾巴擺動
  curve(s, [[bx - 12, byy - 1], [bx - 19, byy - 3 + wave], [bx - 26, byy - 1 - wave]], 3, 1.2, ST.muscle); // 長尾
  s.px(bx - 27, byy - 2 - wave, ST.heat); s.light(bx - 26, byy - 1 - wave, 1.8, [255, 150, 70]); // 尾端的餘火（裝飾）
  s.limb(bx - 10, byy, bx + 9, byy - 1 - wound, 7, 9, ST.muscle); // 瘦長的身體：後窄前厚
  s.limb(bx - 9, byy - 4, bx + 8, byy - 5.5 - wound, 2, 2.4, ST.bone); // 背脊的骨甲
  for (let i = 0; i < 4; i++) s.stroke(bx - 5 + i * 3.6, byy - 3, bx - 6 + i * 3.6, byy + 3, ST.bone); // 胸側的肋骨甲
  spike(s, bx + 6, byy - 6 - wound, -0.3, -0.95, 7, 2, ST.bone); spike(s, bx + 1, byy - 5.5 - wound, -0.4, -0.92, 5, 1.8, ST.bone); // 肩背的尖刺
  const hx = bx + 17 + struck * 3, hy = byy - 3 - wound * 2 + struck; // 頭：長口鼻，蓄勢與出手時張口
  s.limb(bx + 9, byy - 2, hx - 3, hy, 6, 5, ST.muscle);
  s.poly([[hx - 2, hy - 4], [hx - 4, hy - 9], [hx + 1, hy - 4]], ST.dark, 0.1); // 耳
  s.blob(hx, hy, 4, 3.6, ST.muscle, 0.1);
  const open = wound * 2 + struck * 1.5;
  s.poly([[hx + 2, hy - 2.5], [hx + 11, hy - 0.5], [hx + 11, hy + 1], [hx + 2, hy + 1]], ST.muscle, 0.05); // 上顎
  s.poly([[hx + 1, hy + 1.5 + open * 0.4], [hx + 9, hy + 1.5 + open], [hx + 9, hy + 2.5 + open], [hx + 1, hy + 3 + open * 0.4]], ST.dark); // 下顎
  s.px(hx + 10, hy + 1, ST.bone); s.px(hx + 7, hy + 1, ST.bone); // 牙
  s.px(hx + 2, hy - 1, ST.eye);
  s.light(hx + 2.5, hy - 0.5, 1.6, [255, 230, 160]);
  if (open > 0.5) s.light(hx + 6, hy + 2, 1 + open, [255, 150, 70]); // 張口：喉嚨裡的熱光
  leg(false);
  return finishSprite(s, 42, gy, 26, pose.facingLeft);
}

// ───────────────────────── 赤燼泰坦（首領） ─────────────────────────
// 巨大的直立惡魔：寬胸長臂、彎角的獸首、巨大的爪手、反關節的厚爪足、背肩有岩刺、尾巴往後垂。焦黑的軀殼下是熔紅的熱縫。
const CT = { rock: "#2a1e1f", plate: "#4a3530", lava: "#c8401c", hot: "#f08a30", gold: "#ffd070", bone: "#a39a8a" };

/**
 * 招式 → 動作樣式（招式名稱＝src/sim/batches/zone_lavaland_boss.js 的 startAction）：
 *   punch＝右臂高舉再重拳砸下（重拳、橫掃、撞牆暈）；punchL＝換左臂；stomp＝雙臂高舉、蹲低再整個往下砸（踏地、跳躍）；
 *   dash＝壓低肩膀往前撞；roar＝雙臂張開、仰頭、胸口與嘴裡的熔光大亮（咆哮、吐息、隕石、護盾、炸彈）。
 */
const TITAN_MOVES = { titanPunch: "punch", titanSwipe: "punch", titanWallStun: "punch", titanAltPunch: "punchL", titanStomp: "stomp", titanJump: "stomp", titanDash: "dash", titanRoar: "roar", titanBreath: "roar", titanMeteor: "roar", titanShield: "roar", titanBomb: "roar" };

/** 錨點＝腳底，站著高約 88 像素（含角）。 */
export function paintCinderTitan(pose) {
  const s = new Sheet(160, 140), m = motion(pose), sw = m.swing, kind = pose.move || "punch";
  const cx = 78, gy = 128, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const dy = Math.round(m.bob * 1.5 + m.crouch * (kind === "stomp" ? 5 : 2) + m.flinch * 2 + (m.walk ? 0 : m.breathe * 0.7));
  const hipY = gy - 32 + dy, shY = hipY - 32, shHalf = 19, lag = m.lag * 2;
  const lean = kind === "dash" ? struck * 6 - wound * 2 : kind === "punch" ? sw * 2.5 : kind === "punchL" ? -sw * 2.5 : 0;
  const roar = kind === "roar" ? wound + struck : 0;
  curve(s, [[cx - 4, hipY + 2], [cx - 14 - lag, hipY + 13], [cx - 21 - lag, gy - 9], [cx - 29 - lag, gy - 4]], 6.5, 1.5, CT.rock, -0.3); // 往後垂的尾巴
  for (const [ox, oy, lx, len] of [[-21, 2, -0.6, 13], [-13, -2, -0.3, 16], [13, -2, 0.3, 16], [21, 2, 0.6, 13]]) spike(s, cx + lean + ox, shY + oy, lx, -Math.sqrt(1 - lx * lx), len, 4, CT.plate, -0.1); // 背肩的岩刺
  for (const sg of [-1, 1]) { // 反關節的腿與厚爪足
    const lift = Math.max(0, m.stride * sg) * 3;
    const knee = [cx + sg * 14, hipY + 12 - lift * 0.5], ankle = [cx + sg * 9, gy - 10 - lift], foot = [cx + sg * 13, gy - 3 - lift];
    s.limb(cx + sg * 8, hipY + 1, knee[0], knee[1], 9, 7.5, CT.rock, sg < 0 ? -0.1 : -0.35);
    s.limb(knee[0], knee[1], ankle[0], ankle[1], 7, 5, CT.rock, sg < 0 ? -0.2 : -0.45);
    s.limb(ankle[0], ankle[1], foot[0], foot[1], 6, 6.5, CT.plate, -0.2);
    for (const k of [-1, 0, 1]) s.stroke(foot[0] + k * 3, foot[1] + 1, foot[0] + k * 4.5 + sg, foot[1] + 4, CT.bone);
  }
  s.blob(cx, hipY, 10, 6, CT.rock, -0.2); // 骨盆
  s.poly([[cx - shHalf + lean, shY + 1], [cx + shHalf + lean, shY + 1], [cx + 9, hipY - 1], [cx - 9, hipY - 1]], CT.rock); // 寬胸
  for (const sg of [-1, 1]) s.poly([[cx + lean + sg * 1.5, shY + 2], [cx + lean + sg * (shHalf - 1), shY + 3], [cx + lean * 0.7 + sg * 13, shY + 15], [cx + lean * 0.7 + sg * 2, shY + 13]], CT.plate, sg < 0 ? 0.15 : -0.1); // 胸甲
  const crack = (pts) => { for (let i = 0; i < pts.length - 1; i++) s.stroke(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], roar > 0.5 || wound > 0.6 ? CT.gold : CT.hot); }; // 熔紅的熱縫
  const tx = cx + lean * 0.6;
  crack([[tx, shY + 9], [tx - 2, shY + 14], [tx + 1, shY + 19], [tx - 1, shY + 25], [tx + 2, hipY - 3]]);
  crack([[tx - 2, shY + 14], [tx - 8, shY + 17]]); crack([[tx + 1, shY + 19], [tx + 8, shY + 22]]);
  s.light(tx, shY + 17, 4 + wound * 2 + roar * 3, [255, 150, 60]);
  // 長臂與巨大的爪手
  const hangX = shHalf + 6, hangY = hipY + 11; // 垂手的位置：離肩幾乎等於手臂長，手臂直直垂下（不會在胸前交叉）
  for (const sg of [-1, 1]) {
    let hx = cx + sg * hangX, hy = hangY + m.stride * sg * 2, glow = false;
    if (kind === "stomp") { hx = cx + sg * by(sw, hangX, shHalf + 12, shHalf + 10); hy = by(sw, hy, shY - 8, hipY + 14); glow = true; }
    else if (kind === "roar") { hx = cx + sg * by(sw, hangX, shHalf + 14, shHalf + 18); hy = by(sw, hy, shY + 4, shY - 9); glow = true; }
    else if (kind === "dash") { hx = cx + sg * hangX + by(sw, 0, -4, sg > 0 ? 12 : 4); hy = by(sw, hy, hipY + 2, sg > 0 ? shY + 14 : hipY); }
    else if ((kind === "punch") === (sg > 0)) { hx = cx + sg * by(sw, hangX, shHalf + 10, shHalf + 24); hy = by(sw, hy, shY - 12, shY + 17); glow = true; } // 出拳的那隻手
    const j = arm(s, cx + lean + sg * shHalf, shY + 4, hx, hy, 20, 20, sg, 7.5, CT.rock, CT.plate, sg < 0 ? 0 : -0.2);
    s.blob(cx + lean + sg * shHalf, shY + 3, 6, 5.5, CT.plate, sg < 0 ? 0.15 : -0.1); // 肩甲
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    s.blob(j.hx, j.hy, 5.5, 5.5, CT.rock, sg < 0 ? 0.1 : -0.1);
    for (const k of [-0.6, -0.2, 0.2, 0.6]) s.stroke(j.hx + Math.cos(ua + k) * 3, j.hy + Math.sin(ua + k) * 3, j.hx + Math.cos(ua + k) * 10, j.hy + Math.sin(ua + k) * 10, CT.bone, 2); // 爪
    if (glow && sw !== 0) s.light(j.hx, j.hy, 3 + Math.abs(sw) * 3, [255, 190, 100]);
  }
  // 彎角的獸首
  const hx = cx + lean, hy = shY - 5 - roar * 2 + (kind === "dash" ? struck * 4 : 0);
  for (const sg of [-1, 1]) curve(s, [[hx + sg * 5, hy - 3], [hx + sg * 12, hy - 6], [hx + sg * 14, hy - 13], [hx + sg * 10, hy - 18]], 4.5, 1.2, CT.bone, sg < 0 ? 0 : -0.2); // 彎角
  s.blob(hx, hy, 7.5, 7, CT.rock, 0.1);
  s.poly([[hx - 4.5, hy + 2], [hx + 4.5, hy + 2], [hx + 3, hy + 9 + roar * 2], [hx - 3, hy + 9 + roar * 2]], CT.plate, -0.1); // 口鼻
  s.poly([[hx - 7, hy - 3], [hx + 7, hy - 3], [hx + 5, hy], [hx - 5, hy]], CT.plate, 0.15); // 眉骨
  for (const ex of [Math.round(hx) - 5, Math.round(hx) + 3]) { s.px(ex, Math.round(hy), CT.gold, 2, 1); s.light(ex + 1, hy + 0.5, 2, [255, 210, 120]); }
  if (roar > 0.3) { s.px(Math.round(hx) - 2, Math.round(hy + 5), CT.gold, 4, Math.round(1 + roar * 1.5)); s.light(hx, hy + 6, 2 + roar * 3, [255, 190, 100]); } // 仰頭張口：嘴裡的熔光
  else s.stroke(hx - 2, hy + 6, hx + 2, hy + 6, DARK);
  return finishSprite(s, cx, gy, 88, pose.facingLeft);
}

/** 新風格登記（zone_lavaland.js 併進區域包的 styled）：繪製器名稱 → { moves: 招式 → 動作樣式, phases: 這隻自己的階段分類 }。 */
export const LAVA_STYLED = {
  lavaCinderwalker: { moves: CINDERWALKER_MOVES, phases: CINDERWALKER_PHASES }, lavaRiftspider: { moves: RIFTSPIDER_MOVES }, lavaPillar: {},
  lavaForgefist: { moves: FORGEFIST_MOVES, phases: FORGEFIST_PHASES }, lavaScorchtracker: {}, lavaCinderTitan: { moves: TITAN_MOVES },
};
