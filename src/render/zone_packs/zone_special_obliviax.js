// 空殼巡獵者與黑曜承影的畫面（原創程式像素圖）：首領繪製器 obliviaxHunter、幻軀 obliviaxPhantom、主題 "obliviaxNest"（空殼獵巢）。
// 外觀照 portable/art/BOSS_BATCH8_ART.md「enemy.0059｜空殼巡獵者」：無人操縱的巡獵甲殼——窄腰、前傾厚肩、兩片不等長像折疊風帆的背甲、
//   無五官的窄縫面罩；一側前臂是短鈍分節甲片、另一側是纖細關節與小鉤爪；石墨灰、暗青綠、少量骨白邊，縫隙只點微弱琥珀光。
//   黑曜承影照 art/SUPPORT_ACTOR_ART.md：狹長披風狀的暗色映身，靛黑底配細窄紫灰邊光，不畫身體。
// 外觀狀態讀 pose.flags.mode（模擬設 e.drawFlags，見 src/sim/batches/zone_special_obliviax_moves.js setMode）：
//   atk（side L／R）、dash、spin、turret、needle（burst）、artillery、backstep（cast）、shadow（appear）、charge、vanish、land、laugh。
// 呼叫者：src/render/zone_packs/zone_special.js → draw_world.js 的 PAINTERS、ground.js／lighting.js 的主題。

import { PixelBuffer, mix } from "../pixel.js";

const OUTLINE = "#07090a";
const SHELL = ["#14181a", "#22282b", "#343c40", "#4c565a", "#69757a"]; // 石墨灰（暗→亮）
const TEAL = ["#0f2623", "#173a35", "#22524b", "#357068", "#5a958a"]; // 暗青綠甲片
const BONE = ["#8f8a7c", "#b9b4a2", "#e2dccb"]; // 骨白邊
const AMBER = ["#6b3a12", "#b5651e", "#e59a3c", "#ffd58a"]; // 琥珀縫光（暗→亮）

const done = (b, pose, ax, ay, extra = {}) => { b.outline(OUTLINE); return { buf: pose.facingLeft ? b.flipped() : b, ax, ay, ...extra }; };

/** 實心多邊形（掃描線）；shade(x, y) 可回傳每個像素的顏色。 */
function poly(b, pts, color, shade = null) {
  const ys = pts.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
    }
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x <= Math.round(xs[k + 1]); x++) b.set(x, y, shade ? shade(x, y) : color);
  }
}

/**
 * 背甲（折疊風帆）：從背根 (rx,ry) 往 (tx,ty) 張開的長楔形，前緣骨白、中央一道琥珀縫、橫向肋紋。
 * spread：0 收攏、1 正常、2 大張；glow：縫光亮度 0..3；needles：沿外緣長出細針。
 */
function sail(b, rx, ry, tx, ty, w, glow, needles = 0) {
  const nx = -(ty - ry), ny = tx - rx, nl = Math.hypot(nx, ny) || 1;
  const ox = (nx / nl) * w, oy = (ny / nl) * w;
  poly(b, [[rx, ry], [tx, ty], [tx + ox * 0.35, ty + oy * 0.35], [rx + ox, ry + oy]], TEAL[2], (x, y) => {
    const k = ((x - rx) * (tx - rx) + (y - ry) * (ty - ry)) / ((tx - rx) ** 2 + (ty - ry) ** 2 || 1);
    const side = ((x - rx) * ox + (y - ry) * oy) / (w * w || 1);
    if (Math.abs(Math.round(k * 7) - k * 7) < 0.09) return TEAL[0]; // 肋紋
    return side < 0.25 ? TEAL[3] : side > 0.75 ? TEAL[1] : TEAL[2];
  });
  b.line(rx, ry, tx, ty, BONE[1], 1); // 前緣骨白邊
  const sx = rx + ox * 0.5, sy = ry + oy * 0.5, ex = tx + ox * 0.18, ey = ty + oy * 0.18;
  if (glow > 0) b.line(Math.round(sx), Math.round(sy), Math.round(sx + (ex - sx) * 0.85), Math.round(sy + (ey - sy) * 0.85), AMBER[Math.min(3, glow)], 1);
  for (let i = 1; i <= needles; i++) {
    const k = i / (needles + 1), px = rx + (tx - rx) * k, py = ry + (ty - ry) * k;
    const len = 4 + (i % 2) * 3;
    b.line(Math.round(px), Math.round(py), Math.round(px - (ox / w) * len), Math.round(py - (oy / w) * len), i % 2 ? BONE[2] : AMBER[2], 1);
  }
}

/** 分節鈍甲前臂（前側手）：從肩 (sx,sy) 到手 (hx,hy)，3 節甲片＋鈍拳。 */
function plateArm(b, sx, sy, hx, hy, bright = false) {
  for (let i = 0; i < 3; i++) {
    const k0 = i / 3, k1 = (i + 0.9) / 3;
    const ax = sx + (hx - sx) * k0, ay = sy + (hy - sy) * k0, bx = sx + (hx - sx) * k1, by = sy + (hy - sy) * k1;
    b.line(Math.round(ax), Math.round(ay), Math.round(bx), Math.round(by), i === 1 ? SHELL[3] : SHELL[2], 5 - i * 0.5);
    b.set(Math.round(bx), Math.round(by) - 2, BONE[0]);
  }
  b.ellipse(hx, hy, 3.5, 3, SHELL[3], (dx, dy) => (dy < -0.3 ? SHELL[4] : SHELL[2]));
  if (bright) b.line(Math.round(sx), Math.round(sy) + 1, Math.round(hx), Math.round(hy) + 1, AMBER[2], 1);
}

/** 纖細關節臂（背側手）＋小鉤爪。 */
function clawArm(b, sx, sy, ex, ey, hx, hy) {
  b.line(sx, sy, ex, ey, SHELL[2], 2);
  b.line(ex, ey, hx, hy, SHELL[3], 1);
  b.ellipse(ex, ey, 1.5, 1.5, BONE[0]);
  const dx = Math.sign(hx - ex) || 1;
  b.line(hx, hy, hx + dx * 2, hy + 2, BONE[2], 1); b.line(hx, hy, hx + dx * 3, hy - 1, BONE[1], 1); // 鉤
}

/**
 * 空殼巡獵者：72×84，錨點 (36,80)，面向右（左側由 done() 翻轉）。
 * 姿勢由 pose.flags.mode 與 pose.action 決定；lights＝縫光、面罩、武器光點（draw_world 疊加發光）。
 */
export function paintObliviaxHunter(pose) {
  const fl = pose.flags ?? {}, mode = fl.mode ?? "idle";
  const b = new PixelBuffer(72, 84);
  const t = pose.frame % 4;
  const wind = pose.action === "windup" || pose.action === "charge";
  const lights = [];
  // 姿勢參數
  let lean = 0, crouch = 0, spread = 1, glow = 1, needles = 0;
  if (mode === "dash" || pose.action === "dash") { lean = 5; spread = 0; }
  if (mode === "atk") lean = 2;
  if (mode === "turret") { spread = 2; glow = 2; }
  if (mode === "needle") { spread = 1; glow = 3; needles = fl.burst ? 6 : 4; crouch = 2; }
  if (mode === "artillery") { spread = 2; glow = 3; }
  if (mode === "backstep") { glow = fl.cast ? 3 : 2; crouch = fl.cast ? 2 : 0; lean = fl.cast ? 0 : -3; }
  if (mode === "charge") { spread = 2; glow = 3; }
  if (mode === "land") { crouch = 6; spread = 2; glow = 2; }
  if (mode === "laugh") { lean = -3; glow = 2; }
  if (wind && glow < 2) glow = 2;
  const X = (v) => v + lean, Y = (v) => v + crouch;

  // ---- 背甲（兩片不等長的折疊風帆，畫在身體後面）----
  // 長帆斜向上、短帆近水平往後折（不等長、不同角度，剪影一眼分得出兩片）
  const sailTip = spread === 0 ? [[X(15), Y(20)], [X(12), Y(37)]] : spread === 2 ? [[X(5), Y(1)], [X(1), Y(22)]] : [[X(8), Y(7)], [X(4), Y(30)]];
  sail(b, X(29), Y(43), sailTip[1][0], sailTip[1][1], spread === 0 ? 4 : 6, Math.max(0, glow - 1), Math.floor(needles / 2));
  sail(b, X(27), Y(40), sailTip[0][0], sailTip[0][1], spread === 0 ? 7 : 10, glow, needles);
  if (mode === "artillery" || mode === "turret") for (let i = 0; i < 4; i++) lights.push({ x: Math.round(X(27) + (sailTip[0][0] - X(27)) * (0.3 + i * 0.2)), y: Math.round(Y(40) + (sailTip[0][1] - Y(40)) * (0.3 + i * 0.2)), r: 2, c: [255, 190, 110] });

  // ---- 腳（細長、略反關節）----
  for (const [x, ph] of [[31, 0], [41, 2]]) {
    const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0;
    const kx = X(x) + (crouch ? 2 : 0);
    b.line(X(x), Y(57), kx + 2 + s, Y(68), SHELL[2], 3); // 大腿
    b.line(kx + 2 + s, Y(68), x + s - (crouch ? 1 : 0), 78, SHELL[1], 3); // 小腿
    b.rect(x + s - 3, 77, 7, 3, SHELL[3]); b.set(x + s + 3, 78, BONE[0]); // 鈍足
  }
  // ---- 窄腰＋前傾軀殼（倒梯形，琥珀縫）----
  b.rect(X(33), Y(52), 7, 7, SHELL[1]);
  b.line(X(36), Y(52), X(36), Y(58), AMBER[glow >= 2 ? 1 : 0], 1);
  poly(b, [[X(24), Y(34)], [X(50), Y(32)], [X(47), Y(41)], [X(41), Y(53)], [X(33), Y(54)], [X(27), Y(43)]], SHELL[2], (x, y) => {
    if (Math.abs(x - X(37) - (y - Y(34)) * 0.12) < 0.6) return SHELL[0]; // 中央接縫
    if (y < Y(37)) return SHELL[4];
    return x < X(30) ? SHELL[1] : x > X(45) ? SHELL[3] : SHELL[2];
  });
  b.line(X(26), Y(44), X(46), Y(42), TEAL[1], 1); // 胸甲下緣的暗青條
  if (mode === "charge" || (mode === "backstep" && fl.cast)) {
    b.ellipse(X(37), Y(43), 4, 4, AMBER[2], (dx, dy) => (dx * dx + dy * dy < 0.3 ? AMBER[3] : AMBER[1]));
    lights.push({ x: X(37), y: Y(43), r: 7, c: mode === "charge" ? [120, 230, 210] : [255, 190, 110] });
  }
  // ---- 厚肩（前傾，前肩較厚；左右突斬時傾斜不同）----
  const tilt = mode === "atk" ? (fl.side === "L" ? -3 : 3) : 0;
  b.ellipse(X(47), Y(33) + tilt, 8, 6, SHELL[3], (dx, dy) => (dy < -0.35 ? SHELL[4] : dx > 0.5 ? SHELL[2] : SHELL[3]));
  b.line(X(41), Y(28) + tilt, X(53), Y(30) + tilt, BONE[1], 1); // 前肩骨白邊
  b.ellipse(X(26), Y(35) - tilt, 6, 5, SHELL[2], (dx, dy) => (dy < -0.4 ? SHELL[3] : SHELL[1]));

  // ---- 頭：無五官的窄縫面罩 ----
  const headTilt = mode === "laugh" ? -4 : 0;
  const hx = X(44) + (mode === "laugh" ? -2 : 0), hy = Y(24) + headTilt;
  b.ellipse(hx, hy, 5, 7, SHELL[2], (dx, dy) => (dx < -0.45 ? SHELL[1] : dy < -0.55 ? SHELL[4] : SHELL[3]));
  b.line(hx - 4, hy - 6, hx + 3, hy - 7, BONE[0], 1); // 冠緣
  const slit = wind || mode === "turret" || mode === "needle" || mode === "laugh" ? AMBER[3] : AMBER[2];
  b.line(hx - 2, hy + (mode === "laugh" ? 0 : -1), hx + 4, hy + (mode === "laugh" ? -2 : -1), slit, 1);
  if (mode === "laugh") b.line(hx - 1, hy + 2, hx + 3, hy + 1, AMBER[1], 1); // 笑：第二道縫
  lights.push({ x: hx + 1, y: hy - 1, r: wind || mode === "turret" ? 4 : 2, c: [255, 210, 140] });

  // ---- 手臂：前側分節鈍甲臂、背側纖細鉤爪臂 ----
  if (mode === "atk" && fl.side !== "L") {
    // 右斬：鈍甲臂由上往前下劈，暗青刃光
    plateArm(b, X(49), Y(36), X(64), Y(44), true);
    b.line(X(54), Y(30), X(68), Y(50), TEAL[4], 1); b.line(X(55), Y(29), X(69), Y(48), mix(TEAL[4], BONE[2], 0.5), 1);
    clawArm(b, X(25), Y(38), X(21), Y(48), X(22), Y(56));
    lights.push({ x: X(66), y: Y(46), r: 3, c: [120, 230, 210] });
  } else if (mode === "atk") {
    // 左斬：鉤爪臂橫過身前掃出，鈍甲臂收在胸前
    plateArm(b, X(49), Y(36), X(50), Y(50));
    clawArm(b, X(26), Y(37), X(44), Y(46), X(64), Y(42));
    b.line(X(40), Y(50), X(66), Y(38), TEAL[4], 1);
    lights.push({ x: X(64), y: Y(42), r: 3, c: [120, 230, 210] });
  } else if (mode === "spin") {
    // 旋身：雙臂水平張開，留弧形擦痕
    plateArm(b, X(49), Y(37), X(68), Y(38), true);
    clawArm(b, X(25), Y(37), X(12), Y(39), X(3), Y(40));
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.15 + i * 0.09); b.set(Math.round(X(36) + Math.cos(a) * 31), Math.round(Y(42) + Math.sin(a) * 9), i % 2 ? TEAL[4] : BONE[1]); }
  } else if (mode === "turret") {
    // 定點獵射：鈍甲臂平舉成砲身，臂端琥珀砲口
    plateArm(b, X(49), Y(35), X(67), Y(35), true);
    b.ellipse(X(68), Y(35), 2, 2, AMBER[3]);
    clawArm(b, X(25), Y(38), X(30), Y(46), X(40), Y(44)); // 鉤爪扶住砲臂
    lights.push({ x: X(68), y: Y(35), r: 5, c: [255, 200, 120] });
  } else if (mode === "needle" || (mode === "backstep" && fl.cast)) {
    // 收緊：雙臂交抱在胸前
    plateArm(b, X(49), Y(36), X(34), Y(46));
    clawArm(b, X(25), Y(37), X(32), Y(44), X(44), Y(42));
  } else if (mode === "dash") {
    // 貫衝：雙臂往後收，剪影短而緊
    plateArm(b, X(46), Y(36), X(40), Y(50));
    clawArm(b, X(26), Y(38), X(18), Y(44), X(12), Y(46));
    for (let i = 0; i < 4; i++) b.line(X(14) - i * 3, Y(46 + i * 5), X(4) - i * 3, Y(46 + i * 5), mix(TEAL[2], SHELL[0], 0.4), 1); // 甲片碎痕（不超過身長）
  } else if (mode === "land") {
    // 落地：雙掌按地
    plateArm(b, X(48), Y(36), X(56), Y(58));
    clawArm(b, X(25), Y(38), X(18), Y(48), X(14), Y(58));
  } else if (mode === "artillery") {
    plateArm(b, X(49), Y(35), X(58), Y(24), true); // 前臂上舉指揮落砲
    clawArm(b, X(25), Y(38), X(20), Y(46), X(22), Y(54));
  } else {
    // 待機／追擊：鈍甲臂垂在前、鉤爪臂微彎在後
    const sw = pose.moving ? [0, 1, 0, -1][t] : 0;
    plateArm(b, X(49), Y(36), X(55) + sw, Y(54), wind);
    clawArm(b, X(25), Y(38), X(21) - sw, Y(48), X(23) - sw, Y(56));
  }

  // ---- 暗隙換位：模型內折變暗（棋盤缺像素＝半隱）；現身時一圈收束縫光 ----
  if (mode === "shadow") {
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      if (!b.get(x, y)) continue;
      if (!fl.appear && (x + y) % 2 === 0) b.data[y * b.w + x] = 0;
      else b.set(x, y, mix(SHELL[0], TEAL[1], (y % 5) / 8));
    }
    if (fl.appear) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; b.set(Math.round(36 + Math.cos(a) * 20), Math.round(56 + Math.sin(a) * 8), AMBER[2]); }
    lights.length = 0;
    lights.push({ x: 36, y: 50, r: 6, c: [90, 200, 180] });
  }
  return done(b, pose, 36, 80, { lights });
}

/**
 * 黑曜承影：40×56，錨點 (20,52)。狹長披風狀暗色映身（靛黑底、細窄紫灰邊光），沒有身體；
 * mode rise＝下半身還在聚形（像素缺口）、dash＝拉長前傾＋殘影線。
 */
export function paintObliviaxPhantom(pose) {
  const mode = pose.flags?.mode ?? "rise";
  const b = new PixelBuffer(40, 56);
  const INK = ["#0c0a16", "#151126", "#211b3a", "#2e2650"], RIM = ["#5f5680", "#8a7fa8", "#c0b8da"];
  const lean = mode === "dash" ? 6 : 0;
  // 披風：頂部窄、下擺寬，下緣鋸齒
  poly(b, [[20 + lean, 6], [26 + lean, 12], [30 + lean * 0.5, 44], [27, 52], [22, 48], [17, 52], [12, 49], [9 + lean * 0.3, 44], [14 + lean, 12]], INK[2], (x, y) => {
    if (mode === "rise" && y > 34 && (x * 7 + y * 3) % 5 < 2) return null; // 聚形中：下擺缺像素
    const k = (x - 10) / 22;
    return k < 0.2 ? INK[1] : k > 0.75 ? INK[3] : (y % 6 === 0 ? INK[0] : INK[2]);
  });
  // 邊光（細窄紫灰）
  b.line(20 + lean, 6, 26 + lean, 12, RIM[2], 1);
  b.line(26 + lean, 12, Math.round(30 + lean * 0.5), 44, RIM[1], 1);
  b.line(14 + lean, 12, Math.round(9 + lean * 0.3), 44, RIM[0], 1);
  // 兜帽下的窄縫（映身的面罩殘影）
  b.line(17 + lean, 15, 23 + lean, 15, RIM[2], 1);
  if (mode === "dash") for (let i = 0; i < 5; i++) b.line(2, 16 + i * 7, 10 + (i % 2) * 3, 16 + i * 7, RIM[0], 1); // 穿行殘影線
  return done(b, pose, 20, 52, { lights: [{ x: 20 + lean, y: 15, r: 3, c: [170, 150, 230] }] });
}

// ---------------------------------------------------------------- 場景物件（theme.props）

/** 空殼殘骸（四角）：倒伏的中空甲殼，裂口內一道琥珀縫光。寬 w 高 h 格。 */
function paintObliviaxHusk(p) {
  const W = Math.round((p.w ?? 4) * 16), H = Math.round((p.h ?? 3) * 16) + 20;
  const b = new PixelBuffer(W, H);
  poly(b, [[2, H - 3], [W * 0.08, H * 0.55], [W * 0.2, 10], [W * 0.4, 14], [W * 0.55, 4], [W * 0.72, 16], [W * 0.85, 12], [W * 0.95, H * 0.5], [W - 3, H - 3]], SHELL[2], (x, y) => (y < 16 ? SHELL[4] : x < W * 0.3 ? SHELL[1] : x > W * 0.75 ? SHELL[3] : SHELL[2]));
  sail(b, Math.round(W * 0.7), Math.round(H * 0.4), Math.round(W * 0.98), 2, 5, 1); // 殘骸上翹起的一片背甲
  b.ellipse(W * 0.5, H * 0.62, W * 0.18, H * 0.16, SHELL[0]); // 中空開口
  b.line(Math.round(W * 0.38), Math.round(H * 0.62), Math.round(W * 0.62), Math.round(H * 0.6), AMBER[1], 1);
  for (let x = 6; x < W - 6; x += 7) b.line(x, Math.round(H * 0.35), x + 3, Math.round(H * 0.5), TEAL[1], 1); // 甲片接縫
  b.line(Math.round(W * 0.2), 10, Math.round(W * 0.55), 4, BONE[0], 1);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(W / 2), ay: H };
}

/** 斷裂帆骨（外圈）：一根直立的暗青背甲骨，頂端斷口骨白。 */
function paintObliviaxSpine(p) {
  const W = Math.round((p.w ?? 1.6) * 16) + 6, H = Math.round((p.h ?? 6) * 16) + 24;
  const b = new PixelBuffer(W, H);
  for (let y = 4; y < H - 2; y++) {
    const k = y / H, w = Math.max(3, Math.round((W - 6) * (0.45 + 0.5 * k)));
    const x0 = Math.round(W / 2 - w / 2 + Math.sin(k * 5) * 1.5);
    for (let x = 0; x < w; x++) b.set(x0 + x, y, x === 0 ? BONE[0] : x === w - 1 ? TEAL[0] : y % 11 === 0 ? TEAL[0] : TEAL[2]);
    if (y % 11 === 5) b.set(x0 + Math.floor(w / 2), y, AMBER[1]);
  }
  b.line(Math.round(W / 2) - 2, 4, Math.round(W / 2) + 3, 1, BONE[2], 1); // 斷口
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(W / 2), ay: H };
}

/** 首領房地面（提案中的掛點，同 pivotlight／mawden 的 paintFloor）：場地圓與 5 道擴散環的淡青刻痕、琥珀碎縫。 */
export function paintObliviaxFloor(ctx, room, toPx) {
  const def = room.arena ?? { center: { x: room.w / 2, y: room.h / 2 }, radius: 22 };
  const [cx, cy] = toPx(def.center.x, def.center.y);
  ctx.strokeStyle = "rgba(53,112,104,0.28)"; ctx.lineWidth = 1;
  for (const r of [7, 10, 13, 16, 19, 22]) { ctx.beginPath(); ctx.ellipse(cx, cy, r * 16, r * 16 * 0.8, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.strokeStyle = "rgba(229,154,60,0.18)";
  for (let i = 0; i < 16; i++) { // 16 個幻軀起點方向
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 19.4 * 16, cy + Math.sin(a) * 19.4 * 12.8); ctx.lineTo(cx + Math.cos(a) * 20.6 * 16, cy + Math.sin(a) * 20.6 * 12.8); ctx.stroke();
  }
}

export default {
  painters: { obliviaxHunter: paintObliviaxHunter, obliviaxPhantom: paintObliviaxPhantom },
  themes: {
    obliviaxNest: {
      // 本作設計：石墨灰碎殼地（暗→亮 5 階）、暗青綠甲片屑、骨白與琥珀碎點；沒有石板縫
      floor: ["#08090a", "#0d1011", "#131719", "#1a1f21", "#22292b"],
      dirt: ["#162220", "#1c2b28", "#233531", "#2c423d", "#38524c"],
      litter: ["#b9b4a2", "#b5651e", "#357068", "#5a6468"], grass: ["#141c1a", "#1a2523", "#101614"], flowers: ["#e59a3c", "#5a958a", "#b9b4a2"],
      tiles: false,
      canopy: ["#070909", "#0d1112", "#141a1b", "#1c2526", "#26332f", "#357068"],
      ambient: "rgb(44,52,54)", ambientBoss: "rgb(38,44,48)",
      props: { obliviaxHusk: paintObliviaxHusk, obliviaxSpine: paintObliviaxSpine },
      paintFloor: paintObliviaxFloor,
    },
  },
};
