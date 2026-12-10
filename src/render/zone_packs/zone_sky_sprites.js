// 風桅群島敵人與首領的新風格繪製器（外觀翻新，樣板 A）：折光奔影、逐光巨軀、藤縛雲軀、逐風幼影、墜星核心、暮星織者（首領）。
// 造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。簽名：(pose) => { buf, ax, ay, top, lights }；動畫欄位 state／t／cycle／move 由 src/render/enemy_anim.js 算。
// 呼叫者：zone_sky.js（painters 表與新風格登記 styled）→ sprite_registry.js；素材綁定在 content/batches/zone_sky.js。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, by, zig, finishSprite, DARK } from "../sprites/style_kit.js";
import { curve, arm, spike, hover } from "../sprites/creature_kit.js";

const SP = { white: "#e6edf0", shade: "#b4c4cc", blue: "#4f8fd0", deep: "#2c5a9c", ring: "#12141c" }; // 同系靈體共用的顏色：霧白身體、藍色尖瓣、黑環眼
const SKYLIGHT = [190, 225, 255];

/** 同系靈體的單一大環眼：黑環、中間一點亮。 */
function ringEye(s, x, y, r) {
  s.blob(x, y, r, r, SP.ring, -1);
  s.px(Math.round(x) - (r > 2.4 ? 1 : 0), Math.round(y) - (r > 2.4 ? 1 : 0), SP.white, r > 2.4 ? 2 : 1, r > 2.4 ? 2 : 1);
}

/** 身體下端往下的尖瓣（像浮游的根／冰足）：n 片，從 (cx, y) 往下散開。spread＝張開的程度、len＝長度。 */
function petals(s, cx, y, n, spread, len, color = SP.blue) {
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0 : (i / (n - 1)) * 2 - 1, dx = k * spread, l = len * (1 - Math.abs(k) * 0.25);
    const d = Math.hypot(dx, 1);
    spike(s, cx + k * 3, y, dx / d, 1 / d, l, 1.9, i % 2 ? s.tone(color, -1) : color, k < 0 ? 0.15 : -0.1);
  }
}

// ───────────────────────── 折光奔影 ─────────────────────────
// 細長的白瓷靈體：長頸、小頭、頭上單一大黑環眼、頭側小尖角；身體下端分成幾片往下的藍色尖瓣。沒有四足獸身。
/** 動作：移動時整體小幅飄、長頸跟著朝向；蓄勢長頸後收、尖瓣收攏，出手頭往前送、尖瓣張開。圖面向右，高約 37 像素。 */
export function paintSkyPrismrunner(pose) {
  const s = new Sheet(68, 66), m = motion(pose), sw = m.swing;
  const gy = 58, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const bx = 30 + struck * 2 - wound, top = gy - 20 + Math.round(-m.bob * 1.5 + m.flinch) + (m.walk ? 0 : Math.round(m.breathe));
  petals(s, bx, top + 7, 4, by(sw, m.walk ? 0.55 : 0.35, 0.12, 0.8), gy - (top + 7));
  s.blob(bx, top + 3, 5, 6.5, SP.white); // 水滴形的身體
  s.blob(bx - 1, top + 5, 3, 3.5, SP.shade, -0.1);
  const hx = bx + by(sw, 4, 0, 10), hy = top - 12 + wound * 3 + struck * 2; // 長頸與小頭
  curve(s, [[bx + 1, top - 1], [bx + by(sw, 1, -3, 5), top - 6], [hx - 1, hy + 3]], 3.4, 2.4, SP.white);
  s.blob(hx, hy, 3.6, 3.4, SP.white, 0.1);
  spike(s, hx - 2, hy - 2, -0.6, -0.8, 5, 1.2, SP.shade); spike(s, hx + 1, hy - 3, 0.3, -0.95, 4, 1.1, SP.shade); // 頭側的小尖角
  ringEye(s, hx + 1, hy, 2.2);
  s.light(hx + 1, hy, 1.8 + wound * 2, SKYLIGHT);
  return finishSprite(s, 30, gy, 37, pose.facingLeft);
}

// ───────────────────────── 逐光巨軀／藤縛雲軀 ─────────────────────────
// 放大的同系白色長頸靈體：單環眼與兩側鹿角式的長突、軀幹高厚、兩側垂著長臂（末端是藍色爪瓣）、下端多根藍尖肢。非人臉。
// 藤縛雲軀共用同一副骨架（規格：差別放在纏根的技能效果）；這裡只把爪瓣的藍色調成偏青，方便分辨。

/** 招式 → 動作樣式：beam＝冠角與胸身壓低、再整個挺起放光；root＝雙臂高舉再插向地面；其餘（melee）＝一側長臂抬起再掃下。 */
const HULK_MOVES = { beam: "beam", root: "root" };

/** 兩隻共用的畫法。claw＝爪瓣與尖肢的顏色。錨點＝腳底，高約 50 像素。 */
function paintHulk(pose, claw) {
  const s = new Sheet(112, 92), m = motion(pose), sw = m.swing, kind = pose.move;
  const cx = 54, gy = 82, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const bow = kind === "beam" ? wound * 5 - struck * 2 : 0; // 蓄勢時冠角與胸身先壓低
  const dy = Math.round(m.bob * 1.5 + m.flinch * 2 + bow * 0.5) + (m.walk ? 0 : m.breathe * 0.6);
  const baseY = gy - 13 + dy, shY = baseY - 19, shHalf = 10;
  petals(s, cx, baseY, 5, by(sw, m.walk ? 0.5 : 0.4, 0.3, 0.6), gy - baseY, claw); // 下端的尖肢
  s.poly([[cx - shHalf, shY + 2], [cx + shHalf, shY + 2], [cx + 7, baseY + 2], [cx - 7, baseY + 2]], SP.white); // 高厚的軀幹
  s.blob(cx, shY + 4, shHalf, 6, SP.white, 0.1);
  s.blob(cx, baseY - 3, 5, 6, SP.shade, -0.15);
  for (const sg of [-1, 1]) { // 兩側的長臂與爪瓣
    let hx = cx + sg * (shHalf + 6), hy = baseY + 4 + m.stride * sg * 2;
    if (kind === "root") { hx = cx + sg * by(sw, shHalf + 6, shHalf + 9, shHalf + 7); hy = by(sw, hy, shY - 9, gy - 4); }
    else if (kind === "beam") { hx = cx + sg * by(sw, shHalf + 6, shHalf + 4, shHalf + 12); hy = by(sw, hy, baseY + 6, shY + 6); }
    else if (sg > 0) { hx = cx + by(sw, shHalf + 6, shHalf + 9, shHalf + 16); hy = by(sw, hy, shY - 10, baseY + 5); }
    const j = arm(s, cx + sg * shHalf, shY + 4, hx, hy, 10.5, 10.5, sg, 4.4, SP.white, SP.shade, sg < 0 ? 0 : -0.2);
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    for (const k of [-0.5, 0, 0.5]) spike(s, j.hx, j.hy, Math.cos(ua + k), Math.sin(ua + k), 7, 1.5, claw);
  }
  const hx = cx, hy = shY - 13 + bow; // 長頸、小頭、鹿角式的冠角
  curve(s, [[cx, shY], [cx, hy + 4]], 5, 3.4, SP.white);
  for (const sg of [-1, 1]) {
    curve(s, [[hx + sg * 3, hy - 1], [hx + sg * 9, hy - 5 + bow * 0.4], [hx + sg * 11, hy - 13 + bow * 0.8]], 2.6, 1, SP.shade, sg < 0 ? 0.1 : -0.1);
    s.stroke(hx + sg * 8, hy - 4 + bow * 0.4, hx + sg * 14, hy - 7 + bow * 0.5, SP.shade); // 冠角的分岔
  }
  s.blob(hx, hy, 4.6, 4.4, SP.white, 0.1);
  ringEye(s, hx, hy, 2.8);
  s.light(hx, hy, 2 + (kind === "beam" ? wound * 3 + struck * 2 : wound), SKYLIGHT);
  if (kind === "beam" && sw !== 0) s.light(cx, shY + 6, 3 + Math.abs(sw) * 3, SKYLIGHT); // 胸口聚光
  return finishSprite(s, cx, gy, 51, pose.facingLeft);
}

export const paintSkyLumenhulk = (pose) => paintHulk(pose, SP.blue);
export const paintSkyVinehulk = (pose) => paintHulk(pose, "#3f9fae");

// ───────────────────────── 逐風幼影 ─────────────────────────
// 較小的同系靈體：圓頭大、短頸、黑色圓環大眼，短身下端幾瓣透明的藍尖肢；頭大身小、沒什麼角突。浮空。
/** 動作：輕快地上下浮、短瓣快速收合；攻擊前轉頭聚勢（頭後縮、眼亮）。高約 24 像素。 */
export function paintSkyGustling(pose) {
  const s = new Sheet(52, 54), m = motion(pose), sw = m.swing;
  const cx = 24, gy = 46, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const flap = Math.sin(((pose.cycle ?? 0) % 4) / 4 * Math.PI * 2); // 短瓣快速收合（4 格一圈）
  const cy = gy - 13 + hover(m, 2) - Math.round(m.flinch * 2);
  petals(s, cx, cy + 3, 3, by(sw, 0.45 + flap * 0.2, 0.15, 0.8), 8);
  s.blob(cx, cy + 1, 3.6, 4, SP.shade); // 短身
  const hx = cx + struck * 3 - wound * 2, hy = cy - 6 + wound;
  s.blob(hx, hy, 5.6, 5.2, SP.white, 0.1); // 大圓頭
  s.px(hx - 4, hy - 6, SP.shade, 1, 2); s.px(hx + 3, hy - 6, SP.shade, 1, 2); // 很短的角突
  ringEye(s, hx + 1.5, hy, 2.8);
  s.light(hx + 1.5, hy, 2 + wound * 2.5, [230, 245, 255]);
  return finishSprite(s, cx, gy, 26, pose.facingLeft);
}

// ───────────────────────── 墜星核心 ─────────────────────────
// 半透明的球殼包著深色核心，裡面是偏紫的自發光。球殼只畫輪廓與高光（透明感），核心待機時脈動。
const SS = { shell: "#b9a8e8", inner: "#2b2148", core: "#140d26", glow: "#d9c8ff", star: "#fff3c8" };

/** 招式 → 動作樣式：selfDestruct＝整顆脹大、核光越來越亮；其餘＝核心聚光再往外放。 */
const STARSEED_MOVES = { selfDestruct: "burst" };

/** 高約 28 像素（球殼直徑約 22）。 */
export function paintSkyStarseed(pose) {
  const s = new Sheet(60, 60), m = motion(pose), sw = m.swing, burst = pose.move === "burst";
  const cx = 28, gy = 52, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const R = 11 + (burst ? wound * 2.5 + struck * 3 : struck * 1.5 - wound), cy = gy - 15 + Math.round(m.breathe * 0.8) - Math.round(m.flinch * 2);
  s.blob(cx, cy, R, R, SS.inner, -0.3); // 球殼裡的暗紫
  for (let i = 0; i < 28; i++) { // 球殼：只畫一圈輪廓，亮面那一側較亮
    const a = (i / 28) * Math.PI * 2, x = cx + Math.cos(a) * (R - 0.5), y = cy + Math.sin(a) * (R - 0.5);
    s.px(x, y, Math.cos(a - 3.9) > 0.2 ? SS.glow : SS.shell);
  }
  s.stroke(cx - R * 0.55, cy - R * 0.55, cx - R * 0.2, cy - R * 0.75, SS.glow); // 高光
  const pulse = (m.walk ? 0 : m.breathe * 0.6) + wound * 2.5 + (burst ? struck * 3 : 0);
  s.blob(cx, cy, 4.5 + pulse * 0.4, 4.5 + pulse * 0.4, SS.core, -0.2); // 深色核心
  s.px(cx - 1, cy - 1, SS.glow, 2, 2); s.px(cx, cy, SS.star);
  s.light(cx, cy, 3.5 + pulse * 1.6, [190, 170, 255]);
  const orbit = ((pose.cycle ?? 0) / 16) * Math.PI * 2; // 殼裡繞著核心的星點
  for (let i = 0; i < 3; i++) s.px(cx + Math.cos(orbit + i * 2.1) * (R - 4), cy + Math.sin(orbit + i * 2.1) * (R - 5) * 0.7, i ? SS.glow : SS.star);
  return finishSprite(s, cx, gy, 15 + Math.ceil(R) + 2, pose.facingLeft);
}

// ───────────────────────── 暮星織者（首領） ─────────────────────────
// 白黑長袍的修長角冠人形：肩部外伸的尖片、臉小而暗、長布條與尖裂的衣襬拖在兩側、腿與腳細長。神祕的儀式者，浮空。
const DW = { robe: "#dfe2e6", ink: "#1b1c26", trim: "#5a5f78", face: "#0f1016", star: "#ffe9a8" };

/**
 * 招式 → 動作樣式（招式名稱＝src/sim/batches/zone_sky_boss.js、zone_sky_boss_hard.js 的 startAction）：
 *   cast＝雙臂抬起、兩側布條往外展（星柱、星落、種子、雷射、拉扯、星輝、轉階）；swipe＝一隻長臂拉開再橫掃；
 *   dash＝身體前傾、雙臂往後收（星衝、直線斬）；hole＝雙臂往兩側平伸、維持（黑洞）。
 */
const DUSKWEAVER_MOVES = { pillar: "cast", starfall: "cast", createSeeds: "cast", laser: "cast", pullAtk: "cast", pullAfter: "cast", pullFail: "cast", starBuff: "cast", phaseChange: "cast", swipe: "swipe", stellarDash: "dash", lineAtk: "dash", blackhole: "hole" };
/** 這隻自己的階段分類：hole＝黑洞持續中（維持出手姿勢）。 */
const DUSKWEAVER_PHASES = { hole: "hold" };

/** 錨點＝腳下的地面（浮空約 5 像素），高約 102 像素（含角冠）。 */
export function paintSkyDuskweaver(pose) {
  const s = new Sheet(156, 152), m = motion(pose), sw = m.swing, kind = pose.move || "cast";
  const cx = 76, gy = 142, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const fl = 5 + hover(m, 2), dy = -fl + Math.round(m.flinch * 2);
  const hipY = gy - 42 + dy, shY = hipY - 33, headY = shY - 8, shHalf = 9, lag = m.lag * 3;
  const lean = kind === "dash" ? struck * 6 - wound * 2 : kind === "swipe" ? sw * 2 : 0;
  const flare = kind === "cast" || kind === "hole" ? wound + struck : 0; // 兩側布條往外展
  for (const sg of [-1, 1]) { // 拖在兩側的長布條（墨黑，在身體後面）
    const out = 12 + flare * 10, tipY = gy - 4 + dy - flare * 10;
    s.poly([[cx + sg * 4, shY + 6], [cx + sg * 9, shY + 6], [cx + sg * (out + 6) - lag, tipY - 16], [cx + sg * (out + 9) - lag, tipY], [cx + sg * (out + 1) - lag, tipY - 10]], DW.ink, sg < 0 ? 0.1 : -0.1);
  }
  for (const sg of [-1, 1]) { // 細長的腿與腳（從衣襬下露出）
    const fx = cx + sg * 3 + lean * 0.3, fy = gy - 2 + dy - Math.max(0, m.stride * sg) * 2;
    s.limb(cx + sg * 2.5, hipY + 8, fx, fy - 2, 2.4, 1.8, DW.ink, -0.2);
    s.px(fx - 1, fy - 1, DW.ink, 3, 2);
  }
  s.poly([[cx - shHalf + lean, shY], [cx + shHalf + lean, shY], [cx + 6 + lean * 0.5, hipY], ...zig(cx + 12 + lag, cx - 12 + lag, gy - 12 + dy, 9, 6)], DW.robe); // 白灰長袍、尖裂的衣襬
  s.poly([[cx - 2 + lean, shY + 2], [cx + 2 + lean, shY + 2], [cx + 3 + lag * 0.5, gy - 22 + dy], [cx - 3 + lag * 0.5, gy - 22 + dy]], DW.ink, -0.1); // 中央的墨黑長片
  s.px(cx - 5 + lean * 0.5, hipY - 1, DW.trim, 11, 2); // 腰帶
  // 長臂（袖口寬、手細）
  for (const sg of [-1, 1]) {
    let hx = cx + sg * (shHalf + 3), hy = hipY - 1 + m.breathe * 0.5, glow = 0;
    if (kind === "cast") { hx = cx + sg * by(sw, shHalf + 3, shHalf + 9, shHalf + 15); hy = by(sw, hy, shY + 2, shY - 12); glow = Math.abs(sw); }
    else if (kind === "hole") { hx = cx + sg * by(sw, shHalf + 3, shHalf + 10, shHalf + 26); hy = by(sw, hy, shY - 4, shY + 6); glow = Math.abs(sw); }
    else if (kind === "dash") { hx = cx + sg * (shHalf + 4) - by(sw, 0, 2, 8); hy = by(sw, hy, hipY - 6, hipY + 2); }
    else if (sg > 0) { hx = cx + by(sw, shHalf + 3, shHalf - 6, shHalf + 26); hy = by(sw, hy, shY - 10, shY + 12); glow = Math.abs(sw); } // swipe：畫面右邊的手
    const j = arm(s, cx + lean + sg * shHalf, shY + 3, hx, hy, 15, 15, sg, 4, DW.robe, DW.robe, sg < 0 ? 0 : -0.2);
    s.limb(j.ex, j.ey, j.hx, j.hy, 3, 5.5, DW.robe, sg < 0 ? 0 : -0.2); // 寬袖口
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    for (const k of [-0.35, 0, 0.35]) s.stroke(j.hx, j.hy, j.hx + Math.cos(ua + k) * 5, j.hy + Math.sin(ua + k) * 5, DW.ink);
    if (glow > 0) s.light(j.hx + Math.cos(ua) * 4, j.hy + Math.sin(ua) * 4, 2 + glow * 3.5, [255, 235, 180]);
    spike(s, cx + lean + sg * (shHalf - 1), shY + 1, sg * 0.92, -0.38, 13, 3, DW.ink, sg < 0 ? 0.1 : -0.1); // 肩部外伸的尖片
  }
  // 頭：小而暗的臉、角冠
  const hx = cx + lean, hy = headY;
  for (const [lx, len] of [[-0.75, 9], [-0.35, 13], [0, 15], [0.35, 13], [0.75, 9]]) spike(s, hx + lx * 4, hy - 3, lx, -Math.sqrt(1 - lx * lx), len, 1.7, lx === 0 ? DW.robe : DW.ink, 0.1); // 角冠
  s.blob(hx, hy, 4.6, 5, DW.robe, 0.1); // 兜帽／頭
  s.blob(hx, hy + 1, 3, 3.4, DW.face, -1); // 暗色的小臉
  s.px(Math.round(hx) - 2, Math.round(hy + 1), DW.star); s.px(Math.round(hx) + 1, Math.round(hy + 1), DW.star);
  s.light(hx, hy + 1, 2 + flare * 1.5, [255, 235, 180]);
  if (flare > 0.3) s.light(cx + lean, shY + 12, 3 + flare * 3, [200, 190, 255]); // 施法：胸前聚光
  return finishSprite(s, cx, gy, 104, pose.facingLeft);
}

/** 新風格登記（zone_sky.js 併進區域包的 styled）：繪製器名稱 → { moves: 招式 → 動作樣式, phases: 這隻自己的階段分類 }。 */
export const SKY_STYLED = {
  skyPrismrunner: {}, skyLumenhulk: { moves: HULK_MOVES }, skyVinehulk: { moves: HULK_MOVES }, skyGustling: {},
  skyStarseed: { moves: STARSEED_MOVES }, skyDuskweaver: { moves: DUSKWEAVER_MOVES, phases: DUSKWEAVER_PHASES },
};
