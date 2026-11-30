// 晝蝕雙相者與無星之徑的畫面（原創程式像素圖）：首領繪製器 polarisSprite（晝相／獸相兩種外觀）、銀輝信標 polarisBeaconSprite、主題 "polarisStarless"。
// 外觀照 portable/art/BOSS_BATCH8_ART.md「enemy.0060｜晝蝕雙相者」：兩相共用修長披甲輪廓，以半明半暗的面罩與環繞碎光區分；銀白、墨藍與黯金硬邊分色。
//   晝相（holy）：直立、長披風、半銀半墨的面罩、頭後一圈旋轉碎光、手上的光焰與金槍——光輝而克制。
//   獸相（monster）：同一副甲殼前傾成四足獸姿，面罩裂開只剩一隻蝕日之眼，脊背碎光變成尖刺、拖著碎晶尾、前爪著地——野性而危險。
// 形態讀 pose.flags.form（模擬設 e.drawFlags；沒有時畫晝相）。繪製器只收到 pose { action, moving, hover, frame, facingLeft, armorBroken, flags }。
// 呼叫者：src/render/zone_packs/zone_special.js → draw_world.js 的 PAINTERS、ground.js／lighting.js 的主題。

import { PixelBuffer, mix } from "../pixel.js";

const OUTLINE = "#070914";
const SILVER = ["#5d6680", "#9aa6c2", "#d3dbee", "#f4f7ff"]; // 銀白甲（暗→亮）
const INK = ["#0b0f24", "#151c3c", "#222d5c", "#34437e"]; // 墨藍披風
const GOLD = ["#5a3d12", "#9a6c22", "#d8a640", "#ffe39a"]; // 黯金
const FLAME = ["#ff9a3a", "#ffd46a", "#fff6d0"]; // 晝焰
const TARN = ["#2a2f45", "#474f6c", "#6f7896", "#a3abc6"]; // 獸相：失去光澤的銀甲
const ECLIPSE = ["#3a0c18", "#8a1e24", "#e0502c", "#ffb04a"]; // 獸相：蝕光（暗紅→金）

const done = (b, pose, ax, ay, lights) => { b.outline(OUTLINE); return { buf: pose.facingLeft ? b.flipped() : b, ax, ay, lights }; };
const diamond = (b, x, y, r, c, core) => { for (let i = -r; i <= r; i++) for (let j = -(r - Math.abs(i)); j <= r - Math.abs(i); j++) b.set(x + i, y + j, Math.abs(i) + Math.abs(j) < r ? core ?? c : c); };

/** 晝蝕雙相者：依 pose.flags.form 選晝相／獸相。 */
export function paintPolaris(pose) {
  return (pose.flags?.form ?? "holy") === "monster" ? paintMonster(pose) : paintHoly(pose);
}

/**
 * 晝相：64×88，錨點 (32,84)。修長直立的披甲身形；windup 右手光焰脹大、碎光環收緊；charge 雙臂高舉、光環外擴；dash 前傾殘影。
 */
export function paintHoly(pose) {
  const b = new PixelBuffer(64, 88);
  const t = pose.frame % 4;
  const wind = pose.action === "windup", charge = pose.action === "charge", dash = pose.action === "dash";
  const lean = dash ? 3 : 0, bob = pose.moving ? [0, -1, 0, 1][t] : 0;
  const cx = 32 + lean, y = (v) => v + bob;
  const lights = [];

  // 頭後的碎光環（八片菱形碎光，隨影格旋轉；charge 外擴、windup 收緊）
  const haloR = charge ? 17 : wind ? 11 : 13;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + t * (Math.PI / 16);
    const hx = Math.round(cx + Math.cos(a) * haloR), hy = Math.round(y(20) + Math.sin(a) * haloR * 0.55);
    if (Math.sin(a) > 0.2) continue; // 前半圈被身體擋住：只畫後半圈
    diamond(b, hx, hy, i % 2 ? 1 : 2, i % 2 ? GOLD[2] : SILVER[3], GOLD[3]);
  }
  // 披風（墨藍，從肩後垂到腳邊，下擺破口）
  for (let yy = y(30); yy <= 80; yy++) {
    const k = (yy - y(30)) / (80 - y(30)), half = Math.round(9 + k * 9);
    for (let xx = cx - half; xx <= cx + half; xx++) {
      const edge = Math.abs(xx - cx) / half;
      if (yy > 74 && ((xx + t) % 5 === 0)) continue; // 下擺鋸齒
      b.set(xx - (dash ? Math.round(k * 4) : 0), yy, edge > 0.82 ? INK[0] : edge < 0.25 ? INK[2] : INK[1]);
    }
  }
  // 腿（墨藍長脛甲＋銀膝甲）
  for (const [lx, ph] of [[cx - 5, 0], [cx + 5, 2]]) {
    const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0;
    b.rect(lx - 2 + s, y(62), 5, 20 - bob, INK[2]);
    b.rect(lx - 2 + s, y(62), 1, 20 - bob, INK[3]);
    b.rect(lx - 2 + s, y(68), 5, 3, SILVER[2]);
    b.rect(lx - 3 + s, 81, 7, 2, SILVER[0]);
  }
  // 前襟窄長擺（墨藍，黯金滾邊與中線）
  for (let yy = y(55); yy <= 74; yy++) { const half = 2 + Math.floor((yy - y(55)) / 7); for (let xx = cx - half; xx <= cx + half; xx++) b.set(xx, yy, xx === cx ? GOLD[2] : Math.abs(xx - cx) >= half ? GOLD[1] : INK[3]); }
  // 胸甲（半明半暗：左半銀、右半墨，正中一顆星）＋黯金腰帶
  b.ellipse(cx, y(43), 8, 10, SILVER[2], (dx, dy) => (dx > 0.05 ? (dy < -0.5 ? INK[3] : INK[2]) : dy < -0.55 ? SILVER[3] : dx < -0.7 ? SILVER[1] : SILVER[2]));
  b.line(cx, y(34), cx, y(52), GOLD[1], 1);
  diamond(b, cx, y(41), 2, GOLD[2], FLAME[2]);
  b.rect(cx - 7, y(53), 15, 2, GOLD[1]);
  b.rect(cx - 1, y(53), 3, 2, GOLD[3]);
  // 尖肩甲（上翹的稜角）
  for (const s of [-1, 1]) {
    const sx = cx + s * 11;
    b.ellipse(sx, y(33), 6, 4, s < 0 ? SILVER[2] : INK[3], (dx, dy) => (dy < -0.3 ? (s < 0 ? SILVER[3] : SILVER[1]) : s < 0 ? SILVER[2] : INK[2]));
    b.line(sx - 3 * s, y(31), sx + 5 * s, y(26), GOLD[2], 1);
  }
  // 頭盔：面罩左半銀白發光、右半墨色，中縫黯金；頭頂三根細金冠刺
  b.ellipse(cx, y(21), 6, 7, SILVER[2], (dx, dy) => (dx < -0.05 ? (dy < -0.5 ? SILVER[3] : SILVER[2]) : dy < -0.5 ? INK[3] : INK[1]));
  b.line(cx, y(14), cx, y(28), GOLD[2], 1);
  for (const [dx, h] of [[-4, 6], [0, 9], [4, 6]]) b.line(cx + dx, y(15), cx + dx * 1.4, y(15) - h, GOLD[dx === 0 ? 3 : 2], 1);
  b.set(cx - 3, y(21), FLAME[2]); b.set(cx - 2, y(21), FLAME[2]); // 光側的眼縫
  b.set(cx + 3, y(21), "#5d7cff"); // 暗側的一點冷光
  lights.push({ x: cx - 3, y: y(21), r: 3, c: [255, 240, 200] }, { x: cx, y: y(42), r: 3, c: [255, 220, 140] });

  // 左手（畫面左）：細長金槍；右手：晝焰
  const ax = charge ? cx - 14 : cx - 13, ay = charge ? y(22) : y(46);
  b.line(cx - 10, y(36), ax, ay, SILVER[1], 2);
  const spearTop = charge ? 2 : y(14), spearBot = charge ? y(46) : 82;
  b.line(ax - 1, spearTop, ax - 1, spearBot, GOLD[1], 1);
  b.line(ax, spearTop, ax, spearBot, GOLD[2], 1);
  diamond(b, ax, spearTop, 3, GOLD[3], FLAME[2]); // 星形槍尖
  lights.push({ x: ax, y: spearTop, r: charge ? 6 : 3, c: [255, 225, 150] });
  const ox = charge ? cx + 15 : wind ? cx + 18 : cx + 15, oy = charge ? y(8) : wind ? y(28) : y(40);
  b.line(cx + 10, y(36), ox - 2, oy + 2, SILVER[1], 2);
  const R = wind || charge ? 5 : 3;
  b.ellipse(ox, oy, R, R, FLAME[0], (dx, dy) => (dx * dx + dy * dy < 0.25 ? FLAME[2] : dx + dy < 0 ? FLAME[1] : FLAME[0]));
  if (wind || charge) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + t; b.set(Math.round(ox + Math.cos(a) * (R + 3)), Math.round(oy + Math.sin(a) * (R + 3)), i % 2 ? FLAME[1] : GOLD[3]); }
  lights.push({ x: ox, y: oy, r: wind || charge ? 9 : 5, c: [255, 200, 110] });
  if (pose.armorBroken) b.line(cx - 4, y(38), cx + 3, y(50), GOLD[3], 1); // 破甲：胸前裂光
  return done(b, pose, 32, 84, lights);
}

/**
 * 獸相：80×80，錨點 (42,76)。同一副甲殼前傾成獸姿（面向右）；windup 舉起右前爪、蝕眼發亮；charge 弓背、脊刺發光；dash 壓低拉長。
 */
export function paintMonster(pose) {
  const b = new PixelBuffer(80, 80);
  const t = pose.frame % 4;
  const wind = pose.action === "windup", charge = pose.action === "charge", dash = pose.action === "dash";
  const arch = charge ? -4 : 0, low = dash ? 4 : 0;
  const bx = 36, by = 46 + low; // 軀幹中心（胸在右前、臀在左後）
  const lights = [];
  const plate = (dx, dy, base) => (dy < -0.45 ? base[3] : dy > 0.5 ? base[1] : dx < -0.55 ? base[1] : base[2]);

  // 碎晶尾（往左後方拖，一節一節，隨影格擺動）
  for (let i = 0; i < 7; i++) {
    const k = i / 6, sway = Math.sin(t * 1.6 + i * 0.9) * (2 + i * 0.6);
    const tx = Math.round(bx - 16 - i * 4 - (dash ? i : 0)), ty = Math.round(by + k * 9 + sway);
    diamond(b, tx, ty, Math.max(1, 3 - Math.floor(i / 2)), i % 2 ? TARN[2] : INK[3], i === 6 ? ECLIPSE[3] : TARN[3]);
  }
  // 後腿（粗大腿 → 反關節 → 細脛），遠側較暗
  [[bx - 6, 2, TARN[0]], [bx - 11, 0, TARN[1]]].forEach(([lx, ph, c]) => {
    const s = pose.moving ? [0, 2, 0, -2][(t + ph) % 4] : 0;
    b.line(lx, by + 2, lx - 5 + s, by + 15, c, 6);
    b.line(lx - 5 + s, by + 15, lx - 2 + s, 75, c, 3);
    b.rect(lx - 5 + s, 75, 7, 2, TARN[0]);
    for (const k of [0, 3]) b.set(lx + 2 + s + k - 3, 77, GOLD[2]);
  });
  // 遠側前肢（較暗，著地）
  const sFar = pose.moving ? [0, -2, 0, 2][(t + 3) % 4] : 0;
  b.line(bx + 10, by - 2, bx + 15, by + 12, TARN[0], 5);
  b.line(bx + 15, by + 12, bx + 13 + sFar, 73, TARN[0], 4);
  b.ellipse(bx + 14 + sFar, 74, 4, 2, TARN[0]);
  // 破爛的墨藍鬃披（背上、往後飄）
  for (let i = 0; i < 8; i++) {
    const x0 = bx - 8 + i * 3, len = 9 + ((i * 5 + t) % 4) * 2;
    b.line(x0, by - 11 + arch, x0 - len * 0.9, by - 3 + arch + (i % 3), i % 2 ? INK[1] : INK[2], 2);
  }
  // 軀幹：臀（後）＋高聳的胸肩（前），失去光澤的銀甲、墨色接縫
  b.ellipse(bx - 8, by + 1, 11, 8, TARN[2], (dx, dy) => (Math.abs(dx - 0.3) < 0.05 ? INK[2] : plate(dx, dy, TARN)));
  b.ellipse(bx + 7, by - 3 + arch * 0.5, 13, 11, TARN[2], (dx, dy) => (Math.abs(dx + 0.2) < 0.05 || Math.abs(dy - 0.15) < 0.05 ? INK[2] : plate(dx, dy, TARN)));
  b.line(bx - 12, by + 4, bx + 10, by + 3, ECLIPSE[1], 1); // 腹側的蝕光裂紋
  b.line(bx + 2, by - 10 + arch, bx + 8, by + 2, ECLIPSE[2], 1); // 胸甲的裂口
  // 脊刺（晝相的碎光變成尖刺）
  for (let i = 0; i < 6; i++) {
    const sx = bx - 12 + i * 5, sy = by - 8 + arch - (i > 2 ? (i - 2) * 2 : 0), h = 6 + (i % 2) * 3 + (charge ? 3 : 0);
    b.line(sx, sy, sx - 2, sy - h, charge ? ECLIPSE[3] : GOLD[2], 1);
    b.line(sx + 1, sy, sx - 1, sy - h + 1, charge ? ECLIPSE[2] : GOLD[1], 1);
    if (charge) lights.push({ x: sx - 2, y: sy - h, r: 3, c: [255, 140, 70] });
  }
  // 近側前肢：粗上臂 → 前臂 → 巨爪；windup 時高舉向前、爪尖朝下
  const sNear = pose.moving ? [0, -2, 0, 2][(t + 1) % 4] : 0;
  const sh = { x: bx + 12, y: by - 4 + arch * 0.5 };
  const el = wind ? { x: bx + 18, y: by - 16 } : { x: bx + 19 + (dash ? 3 : 0), y: by + 10 };
  const paw = wind ? { x: bx + 24, y: by - 31 } : { x: bx + 18 + sNear + (dash ? 6 : 0), y: 73 };
  b.ellipse(sh.x, sh.y, 6, 5, TARN[3], (dx, dy) => (dy < -0.3 ? TARN[3] : TARN[2])); // 肩甲
  b.line(sh.x, sh.y, el.x, el.y, TARN[2], 6);
  b.line(el.x, el.y, paw.x, paw.y, TARN[1], 4);
  b.ellipse(paw.x, paw.y, 4, 3, TARN[2]);
  for (const c of [-3, 0, 3]) {
    if (wind) b.line(paw.x + c, paw.y + 1, paw.x + c + 2, paw.y + 6, GOLD[3], 1); // 高舉：爪尖朝下
    else b.line(paw.x + c + 1, paw.y + 1, paw.x + c + 4, paw.y + 2, GOLD[3], 1);
  }
  if (wind) lights.push({ x: paw.x + 1, y: paw.y + 4, r: 6, c: [255, 170, 90] });
  // 頭（前伸低垂的長面甲；面罩裂開，只剩一隻蝕日之眼）
  const hx = bx + 25 + (dash ? 4 : 0), hy = by - 11 + arch * 0.5 + low * 0.5;
  b.ellipse(hx, hy, 9, 7, INK[2], (dx, dy) => (dx > 0.55 ? INK[1] : dy < -0.45 ? TARN[2] : dx < -0.3 && dy < 0.2 ? TARN[3] : INK[2]));
  b.line(hx + 5, hy + 2, hx + 12, hy + 4, TARN[2], 3); // 吻甲
  b.line(hx + 7, hy + 6, hx + 12, hy + 6, INK[0], 1); // 下顎縫
  b.line(hx - 6, hy - 6, hx + 3, hy + 5, ECLIPSE[3], 1); // 面罩裂縫
  for (const [dx, h] of [[-6, 7], [-2, 10]]) b.line(hx + dx, hy - 5, hx + dx - 5, hy - 5 - h, GOLD[2], 1); // 斷冠（往後掃的角）
  const eyeR = wind || charge ? 3 : 2;
  b.ellipse(hx + 3, hy - 1, eyeR, eyeR, ECLIPSE[3], (dx, dy) => (dx * dx + dy * dy < 0.3 ? OUTLINE : ECLIPSE[3])); // 蝕日：金環黑心
  lights.push({ x: hx + 3, y: hy - 1, r: wind || charge ? 8 : 5, c: [255, 150, 70] });
  if (pose.armorBroken) b.line(bx - 4, by - 6, bx + 6, by + 6, ECLIPSE[3], 1);
  return done(b, pose, 42, 76, lights);
}

/** 銀輝信標（Mon_Polaris NPC）：小巧的多面星形核心，周圍三片晶翼緩慢旋轉。32×40，錨點 (16,38)。 */
export function paintBeacon(pose) {
  const b = new PixelBuffer(32, 40);
  const t = pose.frame % 4, cy = 18 + [0, -1, 0, 1][t];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + t * (Math.PI / 6);
    const wx = Math.round(16 + Math.cos(a) * 10), wy = Math.round(cy + Math.sin(a) * 6);
    b.line(16, cy, wx, wy, SILVER[1], 1);
    diamond(b, wx, wy, 3, "#9fd0ff", SILVER[3]);
  }
  diamond(b, 16, cy, 6, "#bfe4ff", SILVER[3]);
  diamond(b, 16, cy, 2, GOLD[3], "#ffffff");
  b.ellipse(16, 37, 6, 2, "#2c3a66"); // 固定錨點的地面投影
  return done(b, pose, 16, 38, [{ x: 16, y: cy, r: 8, c: [200, 230, 255] }]);
}

// ---------------------------------------------------------------- 場景物件（theme.props）

/** 斷裂的星柱：墨藍石柱、銀白刻痕、頂端一顆半熄的星。 */
function paintStarPillar(p) {
  const W = Math.round((p.w ?? 2) * 16), H = Math.round((p.h ?? 2) * 16) + 44;
  const b = new PixelBuffer(W + 4, H);
  for (let yy = 12; yy < H - 2; yy++) for (let x = 3; x < W + 1; x++) {
    const face = (x - 3) / (W - 2);
    b.set(x, yy, face < 0.3 ? INK[3] : face > 0.75 ? INK[1] : INK[2]);
  }
  for (let yy = 18; yy < H - 8; yy += 7) b.line(5, yy, W - 2, yy + 2, SILVER[1], 1); // 刻痕
  // 斷口（頂端鋸齒）＋半熄的星
  for (let x = 3; x < W + 1; x++) if ((x * 7) % 5 < 2) b.set(x, 12, INK[0]);
  diamond(b, Math.floor(W / 2) + 2, 6, 4, GOLD[2], SILVER[3]);
  b.rect(1, H - 4, W + 2, 3, INK[0]);
  b.outline(OUTLINE);
  return { buf: b, ax: 0, ay: H, lights: [{ x: Math.floor(W / 2) + 2, y: 6, r: 6, c: [255, 230, 170] }] };
}
/** 四角的黯金碑：方尖碑，正面一道蝕日紋。 */
function paintMonolith(p) {
  const W = Math.round((p.w ?? 3) * 16), H = Math.round((p.h ?? 3) * 16) + 30;
  const b = new PixelBuffer(W, H);
  for (let yy = 6; yy < H; yy++) {
    const inset = Math.max(0, 10 - yy);
    for (let x = inset; x < W - inset; x++) b.set(x, yy, x < W * 0.35 ? GOLD[1] : x > W * 0.8 ? GOLD[0] : mix(GOLD[1], INK[2], 0.35));
  }
  const cx = Math.floor(W / 2), cy = Math.floor(H * 0.45);
  b.ellipse(cx, cy, 6, 6, GOLD[3], (dx, dy) => (dx * dx + dy * dy < 0.45 ? INK[0] : GOLD[3]));
  b.outline(OUTLINE);
  return { buf: b, ax: 0, ay: H };
}

/**
 * 提案中的地面掛點（ground.js 目前不會呼叫，同 pivotlight）：場地圓的銀白星圖紋——外環、十二道放射線與七顆北斗星點。
 */
export function paintStarlessFloor(ctx, room, toPx) {
  const def = room.arena ?? { center: { x: room.w / 2, y: room.h / 2 }, radius: 20 };
  const [cx, cy] = toPx(def.center.x, def.center.y);
  ctx.strokeStyle = "rgba(211,219,238,0.22)"; ctx.lineWidth = 1;
  for (const r of [def.radius, def.radius * 0.55]) { ctx.beginPath(); ctx.ellipse(cx, cy, r * 16, r * 16 * 0.8, 0, 0, Math.PI * 2); ctx.stroke(); }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * def.radius * 8, cy + Math.sin(a) * def.radius * 6.4); ctx.lineTo(cx + Math.cos(a) * def.radius * 16, cy + Math.sin(a) * def.radius * 12.8); ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,227,154,0.5)";
  for (const [x, y] of [[-6, -3], [-3, -4], [0, -3], [2.5, -1], [5, 0], [6, 3], [3, 4]]) ctx.fillRect(Math.round(cx + x * 16), Math.round(cy + y * 12.8), 2, 2);
}

export default {
  painters: { polarisSprite: paintPolaris, polarisBeaconSprite: paintBeacon },
  themes: {
    polarisStarless: {
      // 本作設計色盤：墨藍夜色石面（暗→亮 5 階）、銀白星痕、黯金裂光
      floor: ["#06081a", "#0b0f24", "#11173a", "#18204a", "#212b5a"],
      dirt: ["#151c3c", "#1b2348", "#222d5c", "#2b3870", "#34437e"],
      litter: ["#d3dbee", "#ffe39a", "#9aa6c2", "#5d6680"], grass: ["#151c3c", "#1b2348", "#10152e"], flowers: ["#ffe39a", "#d3dbee", "#9fd0ff"],
      tiles: true,
      canopy: ["#05071a", "#0b0f24", "#151c3c", "#222d5c", "#34437e", "#9aa6c2"],
      ambient: "rgb(48,54,96)", ambientBoss: "rgb(40,44,84)",
      props: { polarisStarPillar: paintStarPillar, polarisMonolith: paintMonolith },
      paintFloor: paintStarlessFloor,
    },
  },
};
