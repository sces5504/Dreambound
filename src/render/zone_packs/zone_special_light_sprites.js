// 曙核守望者（首領）與曙塵（召喚物）的新風格繪製器（外觀翻新，樣板 A）。
// 造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。簽名：(pose) => { buf, ax, ay, top, lights }；動畫欄位 state／t／cycle／move 由 src/render/enemy_anim.js 算。
// 守望者的姿態看 pose.flags.mode（模擬的 e.drawFlags：idle／aim／fire／barrage／storm／summon），不看招式名稱。
// 呼叫者：zone_special_light.js（painters 表與新風格登記 styled）→ sprite_registry.js。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, aim, finishSprite, DARK } from "../sprites/style_kit.js";
import { arm, spike, hover } from "../sprites/creature_kit.js";

const LW = { gold: "#9a7440", bronze: "#5e4526", bone: "#e9e0c8", shade: "#c2b594", core: "#fff3cf" };
const LWLIGHT = [255, 236, 180];
const ELEMENTS = [["#9fe4ff", [159, 228, 255]], ["#9a78e0", [154, 120, 224]], ["#ff9a4a", [255, 154, 74]]]; // 召喚的三色（冰、暗、火）

/** 沒有旗標時（屍體、特效身體、圖鑑）用舊的動作名稱猜姿態。 */
const modeOf = (pose) => pose.flags?.mode ?? (pose.action === "windup" ? "aim" : pose.action === "charge" ? "storm" : "idle");

/**
 * 每種姿態的樣子。r／l＝畫面右手、左手的目標（相對肩膀：往外幾像素、往下幾像素）；
 * wing＝最上面那片翼刃的角度（度，0＝水平往外、正＝往下）、fan＝每片再多轉幾度、len＝翼刃長；lean＝上身往面向側傾幾像素；hot＝胸口光核多亮。
 */
const WARDEN_POSE = {
  idle: { r: [5, 35], l: [5, 35], wing: 8, fan: 15, len: 32, lean: 0, hot: 0 },
  aim: { r: [33, 8], l: [3, 34], wing: 58, fan: 9, len: 22, lean: 2, hot: 0.5 }, // 定向光束蓄光：右手指向前、翼刃收攏
  fire: { r: [35, 1], l: [14, 28], wing: -8, fan: 15, len: 30, lean: -2, hot: 1 }, // 放束：手打直、翼刃張開、上身後仰
  barrage: { r: [34, 2], l: [34, 2], wing: -24, fan: 17, len: 31, lean: 0, hot: 1 }, // 掃射光陣：兩手平舉、翼刃平展
  storm: { r: [11, -31], l: [11, -31], wing: -72, fan: 13, len: 28, lean: 0, hot: 0.6 }, // 追跡雷落：兩手高舉、翼刃朝上
  summon: { r: [24, 17], l: [24, 17], wing: -2, fan: 21, len: 24, lean: 0, hot: 0.4 }, // 環衛召集：兩手攤開、三色光點繞身
};

// ───────────────────────── 曙核守望者（首領） ─────────────────────────
// 金褐與骨白的浮空鎧甲巨人：寬肩、角冠、長臂、兩側成排的尖翼刃，腰以下是垂掛的甲片碎塊（沒有腿）。不是一顆球。
/** 錨點＝正下方的地面（浮空約 8 像素），高約 100 像素（含角冠）。圖面向右。 */
export function paintLightWarden(pose) {
  const s = new Sheet(176, 176), m = motion(pose), mode = modeOf(pose), P = WARDEN_POSE[mode] ?? WARDEN_POSE.idle;
  const cx = 88, gy = 164, dy = -8 - hover(m, 2) + Math.round(m.flinch * 2);
  const shY = gy - 76 + dy, hipY = shY + 31, shHalf = 17, lean = P.lean, lag = m.lag * 3;
  // 兩側成排的翼刃（在身體後面）：四片，從肩後往下排
  for (const sg of [-1, 1]) for (let i = 3; i >= 0; i--) {
    const [ux, uy] = aim(P.wing + i * P.fan + m.breathe * 2);
    spike(s, cx + lean * 0.6 + sg * (shHalf - 2 + i), shY + 3 + i * 5, sg * ux, uy, P.len - i * 3, 3.4, i % 2 ? LW.gold : LW.bone, sg < 0 ? 0.15 : -0.15);
  }
  // 腰以下：垂掛的甲片碎塊（越外側越短，最下面幾片脫開懸著）
  for (const [k, len] of [[-1, 16], [-0.5, 25], [0, 33], [0.5, 25], [1, 16]]) {
    const x = cx + k * 9 + lean * 0.3, sway = lag * (0.5 + Math.abs(k) * 0.5);
    s.poly([[x - 3.5, hipY + 1], [x + 3.5, hipY + 1], [x + 2.5 + sway * 0.5, hipY + len * 0.6], [x + sway, hipY + len], [x - 2.5 + sway * 0.5, hipY + len * 0.6]], k === 0 ? LW.bone : Math.abs(k) < 1 ? LW.gold : LW.bronze, k < 0 ? 0.1 : -0.15);
    if (Math.abs(k) < 1) s.poly([[x + sway * 1.3 - 2, hipY + len + 5], [x + sway * 1.3, hipY + len + 2], [x + sway * 1.3 + 2, hipY + len + 5], [x + sway * 1.5, hipY + len + 10]], k === 0 ? LW.gold : LW.shade, -0.1); // 脫開的碎片
  }
  // 軀幹：金褐的倒梯形、胸口骨白甲與光核
  s.poly([[cx - shHalf + lean, shY - 1], [cx + shHalf + lean, shY - 1], [cx + 10 + lean * 0.4, hipY + 3], [cx - 10 + lean * 0.4, hipY + 3]], LW.gold);
  s.poly([[cx - 11 + lean, shY + 1], [cx + 11 + lean, shY + 1], [cx + 6 + lean * 0.6, shY + 17], [cx + lean * 0.6, shY + 22], [cx - 6 + lean * 0.6, shY + 17]], LW.bone, 0.05); // 胸甲
  s.px(cx - 9 + lean * 0.4, hipY - 1, LW.bronze, 19, 3); // 腰環
  const coreX = cx + lean * 0.8, coreY = shY + 10;
  s.blob(coreX, coreY, 4, 4.5, P.hot > 0.7 ? "#ffffff" : LW.core, 0.4);
  s.px(Math.round(coreX) - 1, Math.round(coreY) - 1, "#ffffff", 2, 2);
  s.light(coreX, coreY, 5 + P.hot * 6, LWLIGHT);
  // 長臂（金褐上臂、骨白前臂甲、三指爪）
  const hands = [];
  for (const sg of [-1, 1]) {
    const t = sg > 0 ? P.r : P.l, sx = cx + lean + sg * (shHalf + 2), sy = shY + 4;
    const j = arm(s, sx, sy, sx + sg * t[0], sy + t[1] + (mode === "idle" ? m.breathe * 0.6 : 0), 18, 18, sg, 5.4, LW.gold, LW.bone, sg < 0 ? 0.25 : 0.05);
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    s.blob(j.hx, j.hy, 3.4, 3.4, LW.bronze, sg < 0 ? 0.1 : -0.1);
    for (const k of [-0.5, 0, 0.5]) s.stroke(j.hx, j.hy, j.hx + Math.cos(ua + k) * 6, j.hy + Math.sin(ua + k) * 6, LW.bone);
    hands.push([j.hx + Math.cos(ua) * 5, j.hy + Math.sin(ua) * 5]);
    s.blob(sx + sg * 2, sy - 3, 8.5, 6.5, LW.bone, sg < 0 ? 0.1 : -0.1); // 寬肩甲
    spike(s, sx + sg * 4, sy - 6, sg * 0.75, -0.66, 11, 3, LW.gold, sg < 0 ? 0.1 : -0.1); // 肩甲上翹的尖角
  }
  if (P.hot > 0) for (const [k, h] of hands.entries()) if (mode !== "aim" && mode !== "fire" || k === 1) s.light(h[0], h[1], 2 + P.hot * 4, LWLIGHT); // 出力的手發光
  // 頭：骨白頭盔、暗色面縫、角冠
  const hx = cx + lean * 1.3, hy = shY - 9;
  for (const sg of [-1, 1]) { // 兩支往外上彎的大角
    s.limb(hx + sg * 4, hy - 3, hx + sg * 11, hy - 9, 3.4, 2.6, LW.gold, sg < 0 ? 0.1 : -0.1);
    spike(s, hx + sg * 11, hy - 9, sg * 0.25, -0.97, 12, 1.6, LW.gold, sg < 0 ? 0.1 : -0.1);
  }
  for (const [lx, len] of [[-0.45, 8], [0, 12], [0.45, 8]]) spike(s, hx + lx * 5, hy - 5, lx, -Math.sqrt(1 - lx * lx), len, 1.8, LW.bone, 0.1); // 中間三根短刺
  s.blob(hx, hy, 6, 6.5, LW.bone, 0.1);
  s.poly([[hx - 4, hy - 1], [hx + 4, hy - 1], [hx + 2.5, hy + 5], [hx - 2.5, hy + 5]], DARK, -1); // 面縫
  s.px(Math.round(hx) - 3, Math.round(hy) + 1, LW.core, 2, 1); s.px(Math.round(hx) + 1, Math.round(hy) + 1, LW.core, 2, 1);
  s.light(hx, hy + 1, 2.5 + P.hot * 1.5, LWLIGHT);
  // 姿態附件
  if (mode === "storm") { // 兩手之間往上竄的分叉電光
    const beat = (pose.cycle ?? 0) % 2;
    for (const [k, h] of hands.entries()) {
      let x = h[0], y = h[1] - 2;
      for (let i = 0; i < 4; i++) { const nx = x + ((i + k + beat) % 2 ? 3 : -3), ny = y - 4; s.stroke(x, y, nx, ny, i % 2 ? "#ffffff" : "#9fe4ff"); x = nx; y = ny; }
    }
    s.light(cx, hands[0][1] - 10, 6, [200, 240, 255]);
  }
  if (mode === "summon") ELEMENTS.forEach(([col, rgb], k) => { // 三色元素光點繞著腰
    const a = (k / 3 + ((pose.cycle ?? 0) % 16) / 16) * Math.PI * 2, x = cx + Math.cos(a) * 30, y = hipY + 8 + Math.sin(a) * 8;
    s.blob(x, y, 3, 3, col, 0.3);
    s.light(x, y, 4, rgb);
  });
  if (mode === "barrage") for (const sg of [-1, 1]) s.light(cx + sg * (shHalf + 20), shY + 6, 3, LWLIGHT); // 兩臂上的光陣
  return finishSprite(s, cx, gy, 100, pose.facingLeft);
}

// ───────────────────────── 曙塵（召喚物） ─────────────────────────
// 小顆白金光核，周圍 3–4 片短薄的光片，外面一圈淡光暈。蓄勢（pulse）時光片往外張、核心變亮。
/** 錨點＝正下方的地面（浮空約 6 像素），高約 22 像素。 */
export function paintLightMote(pose) {
  const s = new Sheet(48, 52), m = motion(pose), wound = pose.state === "windup" || pose.action === "windup" ? Math.max(0.4, -m.swing) : 0;
  const cx = 24, gy = 46, cy = gy - 15 - hover(m, 1.5);
  const turn = ((pose.cycle ?? pose.frame ?? 0) % 16) * 5.6; // 光片慢慢繞
  for (let i = 0; i < 4; i++) {
    const [ux, uy] = aim(turn + i * 90 + 45), d = 6 + wound * 3;
    spike(s, cx + ux * d, cy + uy * d * 0.85, ux, uy * 0.85, 5 + wound * 2, 1.5, i % 2 ? LW.bone : LW.gold, 0.2);
  }
  s.blob(cx, cy, 4, 4.4, LW.core, 0.3);
  s.px(cx - 1, Math.round(cy) - 1, "#ffffff", 2, 2);
  s.light(cx, cy, 5 + wound * 4, LWLIGHT);
  return finishSprite(s, cx, gy, 24, pose.facingLeft);
}

/** 新風格登記（zone_special_light.js 併進區域包的 styled）。守望者的招式階段全部當「持續中」：姿態由旗標決定，浮動不停。 */
export const LIGHT_STYLED = {
  lightWardenSprite: {
    phases: { windup: "loop", cast: "loop", barrage: "loop", charge: "loop", storm: "loop", call: "loop", rest: "loop" },
    looks: ["idle", "aim", "fire", "barrage", "storm", "summon"].map((mode) => ({ mode })),
  },
  lightMoteSprite: {},
};
