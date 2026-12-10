// 晝蝕雙相者（首領，晝相／獸相）與銀輝信標的新風格繪製器（外觀翻新，樣板 A）。
// 造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。簽名：(pose) => { buf, ax, ay, top, lights }；動畫欄位 state／t／cycle／move 由 src/render/enemy_anim.js 算。
// 形態看 pose.flags.form（模擬的 e.drawFlags：holy／monster；沒有＝晝相）。兩相同一副骨架與站位，只換明暗材質；獸相多了爪、背後的蝕光碎片、單眼。
// 呼叫者：zone_special_polaris.js（painters 表與新風格登記 styled）→ sprite_registry.js。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, by, zig, finishSprite, DARK } from "../sprites/style_kit.js";
import { arm, spike, hover } from "../sprites/creature_kit.js";

/** 兩相的材質：兜帽、長布、胸甲、腰帶、皮膚、護腕、辨識光。 */
const HOLY = { hood: "#e4e6ec", cloth: "#f0eee8", armor: "#aeb6c6", belt: "#2a2f45", skin: "#dcbca4", bracer: "#9aa6c2", glow: "#ffd46a", light: [255, 220, 140] };
const BEAST = { hood: "#3a3f58", cloth: "#232846", armor: "#5a607c", belt: "#0e1020", skin: "#7d7890", bracer: "#474f6c", glow: "#e0502c", light: [255, 120, 70] };

// ───────────────────────── 晝蝕雙相者（首領） ─────────────────────────
// 修長的女性人形：白灰兜帽、灰銀胸甲、長袖護腕、白色長布與分片的裙片、深色腰帶、裸腿赤足。
/**
 * 招式樣式：throw＝舉手往前擲（光焰、金槍）、dash＝前傾滑步、guard＝雙手護在身前（格擋、反擊架式）、cast＝兩手高舉施法、
 *   claw＝揮爪（獸相普攻、環掃）、slam＝雙手舉起往下砸（躍踏、轟擊）、roar＝仰頭張臂（嘶吼）。
 */
const POLARIS_MOVES = {
  holyAtk: "throw", holyGoldenSpear: "throw", holyDash: "dash", holyShortGuard: "guard", holyCounter: "guard",
  holyScatter: "cast", holyCleanse: "cast", holyPurgatory: "cast", holyRainFire: "cast", holySummon: "cast",
  monsterAtk: "claw", monsterAtk2: "claw", monsterCircularSwipe: "claw", monsterDash: "dash", monsterSlashDash: "dash",
  monsterJumpStomp: "slam", monsterSmite: "slam", monsterPizzaLightning: "cast", monsterScream: "roar",
};
/** 這隻自己的階段分類：guard＝架著盾（維持出手）、roar＝正在嘶吼（維持出手，不是蓄勢）；獸相落雷整招只有一個收招階段（瞬發），一開始給砸地的出手姿勢。 */
const POLARIS_PHASES = { guard: "hold", roar: "hold", "monsterSmite.recover": "strike" };

/** 錨點＝腳下，高約 72 像素。圖面向右（正面站姿，出手用畫面右邊的手）。 */
export function paintPolaris(pose) {
  const beast = pose.flags?.form === "monster", C = beast ? BEAST : HOLY;
  const s = new Sheet(150, 156), m = motion(pose), sw = m.swing, kind = pose.move || (beast ? "claw" : "cast");
  const cx = 74, gy = 142, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const dy = Math.round(m.flinch * 2) - (m.walk ? Math.round(m.bob) : 0);
  const hipY = gy - 35 + dy, shY = hipY - 22, shHalf = 7, lag = m.lag * 3;
  const lean = kind === "dash" ? by(sw, 0, -2, 6) : kind === "throw" ? by(sw, 0, -3, 3) : kind === "claw" ? sw * 2 : 0;
  // 背後的長布（垂到小腿）；獸相：下襬撕裂、背後伸出蝕光碎片
  s.poly([[cx - 6 + lean, shY + 2], [cx + 6 + lean, shY + 2], ...zig(cx + 13 + lag * 1.5, cx - 13 + lag * 1.5, gy - 6 + dy, beast ? 6 : 3, beast ? 6 : 4)], C.cloth, -0.25);
  if (beast) for (const sg of [-1, 1]) for (let i = 0; i < 3; i++) {
    const out = kind === "roar" ? struck * 4 : 0;
    spike(s, cx + lean + sg * (5 + i * 2), shY + 2 + i * 4, sg * 0.9, -0.44 + i * 0.28, 13 - i * 2 + out, 2, C.glow, sg < 0 ? 0.2 : -0.1);
  }
  // 裸腿赤足
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * 2, fx = cx + sg * 3.5 + (kind === "dash" ? sg * struck * 2 : 0), fy = gy - 1.5 - lift;
    s.limb(cx + sg * 2.6 + lean * 0.3, hipY, fx, fy, 3.4, 2.4, C.skin, sg < 0 ? 0 : -0.15);
    s.px(fx - 1 + (sg > 0 ? 0 : -1), fy + 0.5, C.skin, 3, 1);
  }
  // 分片的裙片：兩側各一片、中間一片長的
  for (const sg of [-1, 1]) s.poly([[cx + sg * 2, hipY - 1], [cx + sg * 7, hipY - 1], [cx + sg * 10 + lag, hipY + 17], [cx + sg * 6 + lag, hipY + 21], [cx + sg * 3 + lag * 0.5, hipY + 15]], C.cloth, sg < 0 ? 0.1 : -0.1);
  s.poly([[cx - 2.5, hipY], [cx + 2.5, hipY], [cx + 2 + lag * 0.6, hipY + 19], [cx + lag * 0.8, hipY + 23], [cx - 2 + lag * 0.6, hipY + 19]], C.cloth, 0.15);
  // 上身：白布、灰銀胸甲、深色腰帶
  s.poly([[cx - shHalf + lean, shY], [cx + shHalf + lean, shY], [cx + 4 + lean * 0.5, hipY - 3], [cx + 5.5 + lean * 0.3, hipY + 1], [cx - 5.5 + lean * 0.3, hipY + 1], [cx - 4 + lean * 0.5, hipY - 3]], C.cloth);
  s.poly([[cx - 6 + lean, shY + 1], [cx + 6 + lean, shY + 1], [cx + 4 + lean * 0.7, shY + 11], [cx + lean * 0.7, shY + 13], [cx - 4 + lean * 0.7, shY + 11]], C.armor, 0.1);
  s.px(cx - 5 + Math.round(lean * 0.3), hipY - 2, C.belt, 11, 2);
  if (pose.armorBroken) { s.stroke(cx - 3 + lean, shY + 3, cx + 2 + lean, shY + 11, C.glow); s.light(cx + lean, shY + 7, 3, C.light); } // 破甲：胸前裂光
  // 手：長袖、護腕；獸相是長爪
  let guardLight = null;
  for (const sg of [-1, 1]) {
    const sx = cx + lean + sg * shHalf, sy = shY + 2;
    let tx = sx + sg * 2.5, ty = sy + 21 + m.breathe * 0.5, glow = 0;
    if (kind === "throw" && sg > 0) { tx = sx + by(sw, 2.5, -3, 20); ty = by(sw, ty, sy - 15, sy + 1); glow = wound; }
    else if (kind === "cast") { tx = sx + sg * by(sw, 2.5, 8, 13); ty = by(sw, ty, sy + 4, sy - 15); glow = Math.abs(sw); }
    else if (kind === "guard") { tx = cx + lean + sg * by(sw, shHalf + 2.5, 5, 3) + Math.abs(sw) * 6; ty = by(sw, ty, sy + 8, sy + 5); glow = sg > 0 ? Math.abs(sw) : 0; }
    else if (kind === "dash") { tx = sx - by(sw, -sg * 2.5, 4, 9); ty = by(sw, ty, sy + 15, sy + 13); }
    else if (kind === "claw" && sg > 0) { tx = sx + by(sw, 2.5, 11, 15); ty = by(sw, ty, sy - 14, sy + 11); glow = struck * 0.6; }
    else if (kind === "slam") { tx = sx + sg * by(sw, 2.5, 6, 9) + struck * 4; ty = by(sw, ty, sy - 17, sy + 15); glow = Math.abs(sw) * 0.7; }
    else if (kind === "roar") { tx = sx + sg * by(sw, 2.5, 6, 16); ty = by(sw, ty, sy + 12, sy + 9); }
    const j = arm(s, sx, sy, tx, ty, 11, 11, sg, 3, C.cloth, C.bracer, sg < 0 ? 0.05 : -0.15);
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    s.blob(j.hx, j.hy, 1.7, 1.7, C.skin);
    if (beast) for (const k of [-0.5, 0, 0.5]) s.stroke(j.hx, j.hy, j.hx + Math.cos(ua + k) * 6, j.hy + Math.sin(ua + k) * 6, C.glow); // 長爪
    if (glow > 0.2) s.light(j.hx + Math.cos(ua) * 3, j.hy + Math.sin(ua) * 3, 2 + glow * 3.5, C.light);
    if (!beast && kind === "throw" && sg > 0 && sw < 0.4 && Math.abs(sw) > 0.1) s.stroke(j.hx - 13, j.hy - 4, j.hx + 15, j.hy + 5, C.glow, 2); // 手上的金槍（擲出後就不在手上）
    if (kind === "guard" && sg > 0 && Math.abs(sw) > 0.3) guardLight = [j.hx + 5, j.hy];
  }
  if (guardLight) { // 身前的光盾
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; s.px(Math.round(guardLight[0] + Math.cos(a) * 4), Math.round(guardLight[1] + Math.sin(a) * 9), C.glow); }
    s.light(guardLight[0], guardLight[1], 7, C.light);
  }
  // 頭：兜帽披到肩上、小臉
  const tilt = kind === "roar" ? -struck * 2 : 0, hx = cx + lean * 1.4, hy = shY - 7 + tilt;
  s.poly([[hx - 5, hy], [hx + 5, hy], [cx + shHalf + 1.5 + lean, shY + 3], [cx - shHalf - 1.5 + lean, shY + 3]], C.hood, -0.1);
  s.blob(hx, hy, 5.6, 6.2, C.hood, 0.1);
  spike(s, hx - 1, hy - 5, -0.35, -0.94, 4, 2, C.hood, 0.1); // 兜帽尖
  s.blob(hx + 0.5, hy + 1.6, 3.3, 3.7, beast ? DARK : C.skin, beast ? -1 : 0);
  if (beast) { s.px(Math.round(hx), Math.round(hy) + 1, C.glow, 2, 2); s.light(hx + 1, hy + 2, 3 + (kind === "roar" ? struck * 3 : 0), C.light); } // 獸相：一隻蝕日之眼
  else {
    s.px(Math.round(hx) - 1, Math.round(hy) + 1, HOLY.belt); s.px(Math.round(hx) + 2, Math.round(hy) + 1, HOLY.belt);
    for (let i = 0; i < 5; i++) { const a = Math.PI * (1.15 + i * 0.175); s.px(Math.round(hx + Math.cos(a) * 9), Math.round(hy - 1 + Math.sin(a) * 9), C.glow); } // 晝相：頭後一弧碎光
    s.light(hx, hy - 9, 3.5, C.light);
  }
  return finishSprite(s, cx, gy, 73, pose.facingLeft);
}
/** 舊名稱（測試與圖鑑用）：固定畫晝相／獸相。 */
export const paintHoly = (pose) => paintPolaris({ ...pose, flags: { form: "holy" } });
export const paintMonster = (pose) => paintPolaris({ ...pose, flags: { form: "monster" } });

// ───────────────────────── 銀輝信標 ─────────────────────────
// 跟首領同一系的白銀光體：一顆直立的銀白光晶，頂上一片像兜帽的白蓋，兩側垂著短布條，底下一圈光。不是會走路的角色。
/** 錨點＝正下方的地面（浮空約 5 像素），高約 34 像素。蓄勢（smite）時光晶變亮、布條張開。 */
export function paintBeacon(pose) {
  const s = new Sheet(60, 64), m = motion(pose), wound = pose.state === "windup" || pose.state === "attack" ? Math.max(0.5, Math.abs(m.swing)) : 0;
  const cx = 30, gy = 58, cy = gy - 19 - hover(m, 1.5);
  for (const sg of [-1, 1]) s.poly([[cx + sg * 3, cy - 8], [cx + sg * 6, cy - 7], [cx + sg * (8 + wound * 4) + m.lag * 2, cy + 6], [cx + sg * (5 + wound * 3) + m.lag * 2, cy + 9]], HOLY.cloth, sg < 0 ? 0 : -0.2); // 兩側的短布條
  s.poly([[cx, cy - 11], [cx + 4.5, cy - 1], [cx, cy + 12], [cx - 4.5, cy - 1]], wound ? "#ffffff" : HOLY.armor, 0.25); // 光晶
  s.px(cx, Math.round(cy) - 6, "#ffffff", 1, 9);
  s.poly([[cx - 6, cy - 9], [cx, cy - 15], [cx + 6, cy - 9], [cx + 4, cy - 7], [cx - 4, cy - 7]], HOLY.hood, 0.1); // 兜帽似的白蓋
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; s.px(Math.round(cx + Math.cos(a) * 9), Math.round(gy - 3 + Math.sin(a) * 2.6), HOLY.glow); } // 底下的光圈
  s.light(cx, cy, 5 + wound * 4, HOLY.light);
  return finishSprite(s, cx, gy, 34, pose.facingLeft);
}

/** 新風格登記（zone_special_polaris.js 併進區域包的 styled）。 */
export const POLARIS_STYLED = {
  polarisSprite: { moves: POLARIS_MOVES, phases: POLARIS_PHASES, looks: [{ form: "holy" }, { form: "monster" }] },
  polarisBeaconSprite: {},
};
