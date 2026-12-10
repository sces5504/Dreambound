// 無晝引路者（首領）、緩流浮標、聚光浮標、黑渦之核的新風格繪製器（外觀翻新，樣板 A）。
// 造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。簽名：(pose) => { buf, ax, ay, top, lights }；動畫欄位 state／t／cycle／move 由 src/render/enemy_anim.js 算。
// 首領的階段外觀看 pose.flags（模擬的 e.drawFlags）：{ phase: 1|2, stagger }；黑渦看 flags.white。
// 呼叫者：zone_special_erebos.js（painters 表與新風格登記 styled）→ sprite_registry.js。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, by, aim, zig, finishSprite } from "../sprites/style_kit.js";
import { arm, spike } from "../sprites/creature_kit.js";

const ER = { robe: "#4b2f78", deep: "#2f1d4e", bone: "#e8e2d2", shade: "#b9b0a0", limb: "#4a4358", head: "#17131f", violet: "#a77cf0", pale: "#f2f6ff", dark: "#0a0612" };
const VIOLET_LIGHT = [170, 110, 255], PALE_LIGHT = [235, 240, 255];

/** 星軌：繞著 (cx, cy) 的一圈小星點（n 顆，turn＝轉到哪）。front＝true 只畫前半圈（身體前面）、false 只畫後半圈。 */
function orbit(s, cx, cy, rx, ry, n, turn, color, front) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + turn;
    if (Math.sin(a) > 0 === front) s.px(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), color, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
  }
}

// ───────────────────────── 無晝引路者（首領） ─────────────────────────
// 枯瘦高挑的死靈法師：肩與胸口有白骨甲飾，紫色長袍、袖子撕成長條垂到腿側，一手拿著長長的節瘤骨杖；頭是暗的，四肢乾瘦。
// 第 1 階段：紫光、斷續的星軌；第 2 階段：光轉白、頭上星冠、完整星軌；失衡（stagger）：彎身拄杖、星軌散落在地上。
/**
 * 招式樣式：thrust＝骨杖往前點（星彈、位移）、raise＝舉杖（隕星、星雨）、slam＝舉杖後往地上頓（波紋）、
 *   spread＝兩手張開引導（浮標、黑洞、失重）。
 */
const EREBOS_MOVES = { atk: "thrust", teleport: "thrust", meteor: "raise", starRain: "raise", ripple: "slam", tormentor: "spread", blackhole: "spread", antiGravity: "spread" };
/** 這隻自己的階段分類：volley＝星雨連發中（維持舉杖）；vanish／lurk＝消失中（看不到，當收招）。 */
const EREBOS_PHASES = { volley: "hold" };

/** 錨點＝腳下，高約 84 像素（不含舉起的骨杖）。圖面向右。 */
export function paintErebos(pose) {
  const s = new Sheet(132, 140), m = motion(pose), f = pose.flags ?? {}, sw = m.swing, kind = pose.move || "thrust";
  const two = f.phase === 2, down = !!f.stagger, glow = two ? ER.pale : ER.violet, light = two ? PALE_LIGHT : VIOLET_LIGHT;
  const cx = 62, gy = 128, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const bow = down ? 9 : 0; // 失衡：上身往前彎
  const dy = Math.round(m.flinch * 2) + (m.walk ? -Math.round(m.bob) : 0);
  const hipY = gy - 38 + dy, shY = gy - 70 + dy + bow, shHalf = 8, lean = (down ? 5 : 0) + (kind === "thrust" ? by(sw, 0, -2, 3) : 0), lag = m.lag * 3;
  const turn = ((pose.cycle ?? 0) / 16) * Math.PI * 2, orbitY = hipY - 8;
  if (!down) orbit(s, cx, orbitY, 27, 8, two ? 12 : 5, turn, glow, false);
  // 長袍（從肩到地面，下襬撕裂）與腳尖
  for (const sg of [-1, 1]) s.px(cx + sg * 4 - 1 + Math.round(m.stride * sg), gy - 2, ER.limb, 3, 2);
  s.poly([[cx - shHalf + lean, shY], [cx + shHalf + lean, shY], [cx + 7 + lean * 0.4, hipY], ...zig(cx + 12 + lag, cx - 12 + lag, gy - 2, 6, 6), [cx - 7 + lean * 0.4, hipY]], ER.robe);
  s.poly([[cx - 2 + lean, shY + 14], [cx + 2 + lean, shY + 14], [cx + 3 + lag * 0.5, gy - 12], [cx - 3 + lag * 0.5, gy - 12]], ER.deep, -0.1); // 中間的深色長片
  s.px(cx - 6 + lean * 0.5, hipY - 1, ER.bone, 13, 2); // 骨腰帶
  // 胸口的肋骨甲
  for (let i = 0; i < 3; i++) s.px(cx - 5 + i + lean, shY + 4 + i * 3, i === 0 ? ER.bone : ER.shade, 11 - i * 2, 2);
  s.px(cx + lean, shY + 2, ER.bone, 1, 11);
  // 手：畫面右邊拿骨杖，畫面左邊空手
  let hx = cx + 16, hy = hipY - 8 + m.breathe * 0.5, ang = -88, ox = cx - shHalf - 4, oy = hipY - 2 + m.breathe * 0.5, tipGlow = 0.3;
  if (down) { hx = cx + 19; hy = shY + 12; ang = -80; ox = cx - 6; oy = hipY + 2; tipGlow = 0; }
  else if (kind === "thrust") { hx = cx + by(sw, 16, 11, 25); hy = by(sw, hy, hipY - 14, shY + 10); ang = by(sw, -88, -112, -24); tipGlow = Math.abs(sw); }
  else if (kind === "raise") { hx = cx + by(sw, 16, 17, 14); hy = by(sw, hy, shY + 2, shY - 13); ox = cx - by(sw, shHalf + 4, shHalf + 9, shHalf + 12); oy = by(sw, oy, shY + 4, shY - 9); tipGlow = Math.abs(sw); }
  else if (kind === "slam") { hx = cx + by(sw, 16, 15, 17); hy = by(sw, hy, shY - 12, hipY - 2); ang = by(sw, -88, -96, -90); tipGlow = wound; }
  else if (kind === "spread") { hx = cx + by(sw, 16, 20, 25); hy = by(sw, hy, shY + 10, shY + 1); ang = by(sw, -88, -80, -66); ox = cx - by(sw, shHalf + 4, shHalf + 12, shHalf + 21); oy = by(sw, oy, shY + 10, shY + 1); tipGlow = Math.abs(sw); }
  const hands = [[-1, ox, oy], [1, hx, hy]];
  for (const [sg, tx, ty] of hands) {
    const sx = cx + lean + sg * shHalf, sy = shY + 3;
    const j = arm(s, sx, sy, tx, ty, 15, 15, sg, 2.6, ER.robe, ER.limb, sg < 0 ? 0 : -0.2);
    // 撕成長條的袖子：從手肘垂到腿側
    for (const k of [-1, 1]) s.poly([[j.ex + k * 2 - 1, j.ey], [j.ex + k * 2 + 2, j.ey], [j.ex + k * 3 + 1 + lag, Math.min(gy - 14, j.ey + 26 + k * 3)]], k < 0 ? ER.deep : ER.robe, sg < 0 ? 0 : -0.15);
    s.blob(sx + sg * 2, sy - 3, 5, 4, ER.bone, sg < 0 ? 0.1 : -0.1); // 肩上的骨甲
    spike(s, sx + sg * 3, sy - 5, sg * 0.6, -0.8, 7, 1.8, ER.bone, sg < 0 ? 0.1 : -0.1);
    if (sg < 0) { // 空手：三根細指
      const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
      for (const k of [-0.4, 0, 0.4]) s.stroke(j.hx, j.hy, j.hx + Math.cos(ua + k) * 4, j.hy + Math.sin(ua + k) * 4, ER.limb);
      if (kind !== "thrust" && kind !== "slam" && Math.abs(sw) > 0.3 && !down) s.light(j.hx, j.hy, 2 + Math.abs(sw) * 3, light);
    }
  }
  // 節瘤骨杖：穿過握著的手，杖頭一顆發光的骨結
  const [ux, uy] = aim(ang), upLen = 34, downLen = Math.min(46, Math.max(10, (gy - 1 - hy) / Math.max(0.25, -uy)));
  const top = [hx + ux * upLen, hy + uy * upLen], foot = [hx - ux * downLen, hy - uy * downLen];
  s.limb(foot[0], foot[1], top[0], top[1], 1.8, 2.2, ER.bone, 0.05);
  for (const k of [0.25, 0.55, 0.8]) s.blob(foot[0] + (top[0] - foot[0]) * k, foot[1] + (top[1] - foot[1]) * k, 1.9, 1.9, ER.shade, 0.2); // 節瘤
  for (const k of [-1, 1]) spike(s, top[0], top[1], ux * 0.6 - uy * k * 0.8, uy * 0.6 + ux * k * 0.8, 6, 1.4, ER.bone, 0.1); // 杖頭的兩根骨叉
  s.blob(top[0] + ux * 2, top[1] + uy * 2, 2.6, 2.6, glow, 0.3);
  s.light(top[0] + ux * 2, top[1] + uy * 2, 3 + tipGlow * 5, light);
  s.blob(hx, hy, 2, 2, ER.limb); // 握杖的手
  if (kind === "slam" && struck > 0.3) s.light(foot[0], foot[1], 3 + struck * 4, light);
  // 頭：暗色的瘦長頭、兩點光眼；第 2 階段頭上星冠
  const headX = cx + lean * 1.6, headY = shY - 7 + (down ? 4 : 0);
  s.blob(headX, headY, 4.4, 5.6, ER.head, 0.1);
  s.px(Math.round(headX) - 2, Math.round(headY), glow); s.px(Math.round(headX) + 1, Math.round(headY), glow);
  s.light(headX, headY, 2.4, light);
  if (two && !down) {
    for (const [lx, len] of [[-0.8, 5], [-0.4, 8], [0, 10], [0.4, 8], [0.8, 5]]) spike(s, headX + lx * 4, headY - 5, lx, -Math.sqrt(1 - lx * lx), len, 1.2, ER.pale, 0.3);
    s.light(headX, headY - 10, 4, PALE_LIGHT);
  }
  if (down) for (let i = 0; i < 6; i++) s.px(cx - 26 + i * 10 + (i % 2) * 3, gy - 2 - (i % 3), glow); // 散落在地上的星點
  else orbit(s, cx, orbitY, 27, 8, two ? 12 : 5, turn, glow, true);
  return finishSprite(s, cx, gy, 86, pose.facingLeft);
}

// ───────────────────────── 緩流浮標 ─────────────────────────
// 浮在原地的暗紫核心，外面三片骨白符片慢慢繞，腳下一圈暗紫的環。
/** 錨點＝正下方的地面，高約 22 像素。 */
export function paintErebosSlowBuoy(pose) {
  const s = new Sheet(56, 48), m = motion(pose), c = (pose.cycle ?? pose.frame ?? 0) % 16;
  const cx = 28, gy = 42, cy = gy - 12 - Math.round(m.breathe);
  orbit(s, cx, gy - 3, 11, 3.5, 14, 0, ER.robe, false);
  orbit(s, cx, gy - 3, 11, 3.5, 14, 0, ER.robe, true);
  for (let i = 0; i < 3; i++) { // 骨白符片
    const a = (i / 3 + c / 16) * Math.PI * 2, x = cx + Math.cos(a) * 9, y = cy + Math.sin(a) * 3;
    s.poly([[x - 1.5, y - 4], [x + 1.5, y - 4], [x + 1.5, y + 3], [x, y + 5], [x - 1.5, y + 3]], ER.bone, Math.sin(a) > 0 ? 0.1 : -0.3);
    s.px(Math.round(x), Math.round(y) - 1, ER.robe, 1, 2); // 符文刻痕
  }
  s.blob(cx, cy, 4.2, 4.8, ER.robe, 0.1);
  s.px(cx - 1, Math.round(cy) - 1, ER.violet, 2, 2);
  s.light(cx, cy, 4, VIOLET_LIGHT);
  return finishSprite(s, cx, gy, 22, pose.facingLeft);
}

// ───────────────────────── 聚光浮標 ─────────────────────────
// 細長的尖核（上下兩頭尖），兩側浮著骨白片；面向側多一片箭頭形的骨片＝開火方向。蓄光時尖核變亮。
/** 錨點＝正下方的地面，高約 36 像素。圖面向右。 */
export function paintErebosBeamBuoy(pose) {
  const s = new Sheet(52, 64), m = motion(pose), lit = pose.state === "windup" || pose.state === "attack" || pose.action === "charge";
  const cx = 24, gy = 58, cy = gy - 20 - Math.round(m.breathe * 1.5);
  s.poly([[cx, cy - 15], [cx + 3.5, cy - 2], [cx, cy + 13], [cx - 3.5, cy - 2]], lit ? ER.violet : ER.robe, 0.1); // 尖核
  s.px(cx, Math.round(cy) - 9, ER.pale, 1, lit ? 12 : 5);
  for (const sg of [-1, 1]) s.poly([[cx + sg * 7, cy - 8], [cx + sg * 8.5, cy - 2], [cx + sg * 7, cy + 6], [cx + sg * 5.5, cy - 2]], ER.bone, sg < 0 ? 0.1 : -0.2); // 兩側的浮片
  s.poly([[cx + 11, cy - 5], [cx + 17, cy - 1], [cx + 11, cy + 3], [cx + 12.5, cy - 1]], ER.bone, 0.1); // 箭頭骨片（開火方向）
  s.light(cx, cy - 3, lit ? 7 : 4, lit ? PALE_LIGHT : VIOLET_LIGHT);
  return finishSprite(s, cx, gy, 36, pose.facingLeft);
}

// ───────────────────────── 黑渦之核 ─────────────────────────
// 中心一顆暗核，外面兩圈斷續的環帶繞著轉，碎屑一路往裡捲。白渦（flags.white）：蒼白的核，碎屑往外散。
/** 錨點＝正下方的地面，高約 26 像素。 */
export function paintErebosVortex(pose) {
  const white = !!pose.flags?.white, s = new Sheet(72, 60), c = (pose.cycle ?? pose.frame ?? 0) % 16;
  const cx = 36, gy = 52, cy = gy - 13, band = white ? ER.pale : ER.violet, core = white ? ER.pale : ER.dark;
  const ring = (rx, ry, turn, front) => {
    for (let i = 0; i < 20; i++) {
      if (i % 5 === 4) continue; // 斷續
      const a = (i / 20) * Math.PI * 2 + turn;
      if (Math.sin(a) > 0 === front) s.px(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), i % 5 < 2 ? band : ER.robe);
    }
  };
  const turn = (c / 16) * Math.PI * 2;
  ring(17, 6.5, turn, false); ring(11, 4, -turn * 2, false);
  s.blob(cx, cy, 6, 6, core, white ? 0.3 : -0.4);
  s.px(cx - 1, cy - 1, white ? "#ffffff" : ER.robe, 2, 2);
  ring(17, 6.5, turn, true); ring(11, 4, -turn * 2, true);
  for (let i = 0; i < 6; i++) { // 碎屑：黑渦往裡、白渦往外
    const k = ((c + i * 3) % 8) / 8, r = white ? 8 + k * 14 : 22 - k * 14, a = i * 1.05 + (white ? -k : k) * 1.4;
    s.px(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.55 - 2), white ? ER.pale : ER.violet);
  }
  s.light(cx, cy, 7, white ? PALE_LIGHT : [150, 80, 230]);
  return finishSprite(s, cx, gy, 26, pose.facingLeft);
}

/** 新風格登記（zone_special_erebos.js 併進區域包的 styled）。 */
export const EREBOS_STYLED = {
  erebosGuideSprite: { moves: EREBOS_MOVES, phases: EREBOS_PHASES, looks: [{ phase: 1 }, { phase: 2 }, { phase: 2, stagger: true }] },
  erebosSlowBuoySprite: {}, erebosBeamBuoySprite: {}, erebosVortexSprite: { looks: [{ white: true }, { white: false }] },
};
