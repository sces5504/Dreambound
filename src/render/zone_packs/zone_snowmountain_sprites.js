// 霜燧峰（區域包）敵人與首領的程式像素圖（原創）。造型依規格包 portable/art/SNOW_ENEMY_ART.md 與 BOSS_BATCH8_ART.md 的剪影與色彩，
// 色盤照 zone_briefs.json 霜燧峰（#303A55 #536C86 #9AB6C7 #E2ECE9）再加冰藍高光。全部面向右畫（面向左由 flipped() 翻轉）。
// 每個 paintXxx(pose) 回傳 { buf, ax, ay, lights }：ax/ay 是腳底錨點，lights＝發光點（draw_world 疊在發光層）。
// pose：{ action: idle|windup|charge|dash, moving, hover, frame 0–3, facingLeft }（draw_world.js enemyPose）。
// 呼叫者：zone_snowmountain.js（painters 表）→ draw_world.js 的 PAINTERS；素材綁定在 content/batches/zone_snowmountain.js。

import { PixelBuffer, mix } from "../pixel.js";

const OUTLINE = "#0b0f1a";
const ICE = { deep: "#1d2a4a", core: "#2a5fb0", mid: "#7fb4d0", light: "#c4e2ee", white: "#f0fbff", glow: [150, 225, 255] };

const bob = (pose, amp = 1) => (pose.moving ? [0, -amp, 0, amp][pose.frame % 4] : [0, 0, -1, -1][pose.frame % 4]);
const done = (b, pose, ax, ay, extra = {}) => { b.outline(OUTLINE); return { buf: pose.facingLeft ? b.flipped() : b, ax, ay, ...extra }; };

/** 擦掉一個像素（缺口、鏤空）。 */
const clearPx = (b, x, y) => { if (x >= 0 && y >= 0 && x < b.w && y < b.h) b.data[y * b.w + x] = 0; };

/** 多邊形填色（掃描線）。shade(x, y) 可回傳每個像素的顏色。 */
export function poly(b, pts, color, shade = null, alpha = 255) {
  const ys = pts.map((p) => p[1]);
  const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5, xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) b.set(x, y, shade ? shade(x, y) : color, alpha);
  }
}

/** 彎刃：沿二次曲線畫一條由粗到細的冰刃（亮邊在外側）。 */
function curvedBlade(b, x0, y0, cx, cy, x1, y1, body, edge, width = 2) {
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    const w = Math.max(1, Math.round(width * (1 - t * 0.6)));
    b.rect(Math.round(x - w / 2), Math.round(y - w / 2), w, w, body);
    if (i % 2 === 0) b.set(Math.round(x), Math.round(y) - 1, edge);
  }
}

// ================================================================ 冰棱舞者（霜靈）
/** 細長人形冰體：尖棱頭肩、下身化作貼地旋渦、雙臂弧刃；半透明霜白淡青，核心深藍。32×42，錨點 (16,40)。 */
export function paintRimedancer(pose) {
  const b = new PixelBuffer(32, 42);
  const t = pose.frame % 4, y = bob(pose);
  const A = 225; // 半透明冰體
  // 貼地旋渦（三圈，依影格旋轉）
  for (let k = 0; k < 3; k++) {
    const rx = 8 - k * 2, ry = 2.4 - k * 0.5, cy = 38 - k * 2;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      if (Math.sin(a * 3 + t * 1.3 + k) < -0.1) continue;
      b.set(16 + Math.round(Math.cos(a) * rx), cy + Math.round(Math.sin(a) * ry), k === 0 ? ICE.mid : k === 1 ? ICE.light : ICE.white, 210);
    }
  }
  // 下身（收窄的冰柱）與軀幹
  poly(b, [[13, 35], [19, 35], [19, 25 + y], [13, 25 + y]], ICE.mid, (x) => (x < 15 ? ICE.light : ICE.mid), A);
  poly(b, [[10, 14 + y], [22, 14 + y], [20, 26 + y], [12, 26 + y]], ICE.mid, (x, yy) => (x < 14 ? ICE.light : x > 19 ? mix(ICE.mid, ICE.deep, 0.35) : yy < 17 + y ? ICE.light : ICE.mid), A);
  // 核心（深藍，保留辨識）
  b.ellipse(16, 20 + y, 2.2, 2.8, ICE.core);
  b.set(15, 19 + y, ICE.light);
  // 尖棱肩
  b.line(11, 15 + y, 6, 10 + y, ICE.light, 2); b.line(21, 15 + y, 26, 10 + y, ICE.light, 2);
  b.set(6, 9 + y, ICE.white); b.set(26, 9 + y, ICE.white);
  // 菱形頭
  poly(b, [[16, 2 + y], [20, 8 + y], [16, 13 + y], [12, 8 + y]], ICE.light, (x) => (x < 16 ? ICE.white : ICE.light), A);
  b.set(17, 8 + y, ICE.core); b.set(18, 8 + y, ICE.core);
  // 弧刃雙臂：待機垂在兩側、蓄力收臂凝刃（交叉舉起）、衝斬時前刃展開
  if (pose.action === "windup" || pose.action === "charge") {
    curvedBlade(b, 12, 16 + y, 6, 4 + y, 14, 0, ICE.light, ICE.white, 2);
    curvedBlade(b, 20, 16 + y, 26, 4 + y, 18, 0, ICE.light, ICE.white, 2);
  } else if (pose.action === "dash") {
    curvedBlade(b, 21, 17 + y, 28, 12 + y, 31, 20 + y, ICE.light, ICE.white, 3);
    curvedBlade(b, 11, 17 + y, 5, 20 + y, 2, 28 + y, ICE.mid, ICE.light, 2);
  } else {
    const sw = [0, 1, 0, -1][t];
    curvedBlade(b, 11, 16 + y, 5, 22 + y, 7 + sw, 30 + y, ICE.light, ICE.white, 2);
    curvedBlade(b, 21, 16 + y, 27, 22 + y, 25 - sw, 30 + y, ICE.light, ICE.white, 2);
  }
  // 環繞冰屑
  for (let i = 0; i < 3; i++) { const a = t * 0.8 + i * 2.1; b.set(16 + Math.round(Math.cos(a) * 11), 22 + y + Math.round(Math.sin(a) * 4), ICE.white); }
  const lit = pose.action === "windup";
  return done(b, pose, 16, 40, { lights: [{ x: 16, y: 20 + y, r: lit ? 4 : 2.5, c: [90, 150, 255] }, { x: 17, y: 8 + y, r: 1.5, c: ICE.glow }] });
}

// ================================================================ 遊離晶簇（浮冰群）
/** 數枚尖角冰片組成的不規則環，中央留空；攻擊時加速旋轉並聚光。28×28，錨點 (14,25)（投影在下方地面）。 */
export function paintDriftshard(pose) {
  const b = new PixelBuffer(34, 34);
  const t = pose.frame % 4;
  const winding = pose.action === "windup";
  const R = winding ? 6.5 : 9, spin = t * (winding ? 0.9 : 0.3);
  const lean = pose.moving ? 1.5 : 0; // 移動時碎片朝行進方向拉開
  const cols = [["#9ab6c7", "#dbe8ee"], ["#8aa6c4", "#c9d6e2"], ["#a8c2d4", "#eef5f7"], ["#7d93b6", "#b8c8d8"], ["#94b0c6", "#e2ece9"]];
  const lights = [];
  const shards = [[0, 10], [1.25, 7], [2.5, 11], [3.75, 8], [5.0, 9]];
  const list = shards.map(([a0, len], i) => { const a = a0 + spin; return { i, len, a, cx: 17 + Math.cos(a) * (R + (Math.cos(a) > 0 ? lean : 0)), cy: 15 + Math.sin(a) * R * 0.6 }; });
  list.sort((p, q) => p.cy - q.cy); // 後面的先畫
  for (const sh of list) {
    const { cx, len, i } = sh;
    const cy = sh.cy + Math.sin(t * 1.5 + i) * 0.8;
    const tilt = Math.cos(sh.a) * 0.35; // 尖角略向外傾
    const ux = Math.sin(tilt), uy = -Math.cos(tilt), px = -uy, py = ux, w = len > 9 ? 2.4 : 1.9;
    const [dk, lt] = cols[i];
    poly(b, [[cx + ux * len * 0.6, cy + uy * len * 0.6], [cx + px * w, cy + py * w], [cx - ux * len * 0.4, cy - uy * len * 0.4], [cx - px * w, cy - py * w]], dk, (x, y2) => ((x - cx) * px + (y2 - cy) * py > 0.3 ? dk : lt));
    b.set(Math.round(cx + ux * len * 0.45), Math.round(cy + uy * len * 0.45), "#ffffff");
    if (winding && i % 2 === 0) lights.push({ x: cx, y: cy - 2, r: 2.2, c: ICE.glow });
  }
  if (winding) lights.push({ x: 17, y: 14, r: 3.5, c: [190, 235, 255] });
  return done(b, pose, 17, 30, { lights });
}

// ================================================================ 裂牙斧客（雪原拾荒者）
/** 瘦削駝背、厚兜帽遮臉、比例誇張的缺口斧；褪色皮毛、灰褐布、霜邊，斧刃暗鐵藍。34×38，錨點 (15,36)。 */
export function paintNotchaxe(pose) {
  const b = new PixelBuffer(34, 38);
  const t = pose.frame % 4;
  const crouch = pose.action === "dash" ? 3 : pose.action === "windup" ? 1 : 0;
  const y = bob(pose) + crouch;
  const fur = "#8a7a68", cloth = "#5a5048", dark = "#2b2628", frost = "#d8e4ea", iron = "#3e5470", edge = "#9ab6c7", wood = "#5a3e2a";
  // 細腿（小步急行）
  for (const [x, ph] of [[12, 0], [17, 2]]) {
    const s = pose.moving ? [0, 2, 0, -2][(t + ph) % 4] : 0;
    if (pose.action === "dash") { b.line(x, 28 + y - 2, x + 3, 33, dark, 2); continue; } // 蹬地／收腿
    b.line(x, 27 + y, x + s, 35, dark, 2);
    b.rect(x + s - 1, 35, 3, 1, cloth);
  }
  // 駝背身體＋皮毛披肩（頂部積霜）
  b.ellipse(14, 23 + y, 6, 7, cloth, (dx, dy) => (dx < -0.5 ? mix(cloth, dark, 0.4) : cloth));
  b.ellipse(13, 17 + y, 8, 4.5, fur, (dx, dy) => (dy < -0.45 ? frost : dx > 0.5 ? mix(fur, dark, 0.3) : fur));
  for (let i = 0; i < 6; i++) b.set(6 + i * 3, 20 + y + (i % 2), mix(fur, dark, 0.4)); // 毛邊
  // 厚兜帽（臉藏在陰影裡）
  b.ellipse(19, 12 + y, 5, 5, cloth, (dx, dy) => (dy < -0.5 ? frost : dx < -0.3 ? mix(cloth, dark, 0.3) : cloth));
  b.ellipse(21, 13 + y, 2.5, 2.5, "#151214");
  b.set(22, 13 + y, "#a8c8d8");
  // 缺口斧：待機斜握身前、蓄力舉到肩後、跳躍時橫在身側
  const axe = (hx, hy, tx, ty) => {
    b.line(hx, hy, tx, ty, wood, 2);
    const ang = Math.atan2(ty - hy, tx - hx), nx = -Math.sin(ang), ny = Math.cos(ang);
    const cs = Math.cos(ang), sn = Math.sin(ang);
    const head = [[tx + cs * 2, ty + sn * 2], [tx + nx * 10 + cs * 3, ty + ny * 10 + sn * 3], [tx + nx * 11 - cs * 7, ty + ny * 11 - sn * 7], [tx - cs * 6, ty - sn * 6]];
    poly(b, head, iron, (x, y2) => ((x - tx) * nx + (y2 - ty) * ny > 8 ? edge : iron));
    // 缺口（刃上兩個凹痕）
    for (const k of [0.1, 0.55]) { const ex = tx + nx * 10.5 + cs * (3 - 10 * k), ey = ty + ny * 10.5 + sn * (3 - 10 * k); clearPx(b, Math.round(ex), Math.round(ey)); clearPx(b, Math.round(ex - nx), Math.round(ey - ny)); }
    b.set(Math.round(tx + nx * 6), Math.round(ty + ny * 6), frost);
  };
  if (pose.action === "windup") axe(17, 18 + y, 8, 4 + y);
  else if (pose.action === "dash") axe(18, 20 + y, 28, 16 + y);
  else axe(18, 24 + y, 25, 12 + y + [0, 0, 1, 1][t]);
  return done(b, pose, 15, 36, { lights: [{ x: 22, y: 13 + y, r: 1.2, c: [170, 210, 230] }] });
}

// ================================================================ 霜徑獵手（雪狼）
/** 長腿窄腰、低首的狼，背線緩弧、耳尖尾尖銳利；灰白毛色藍灰分面。46×28，錨點 (23,26)。 */
export function paintRimestalker(pose) {
  const b = new PixelBuffer(46, 28);
  const t = pose.frame % 4;
  const fur = "#c8d0d8", light = "#eef3f6", shade = "#7f8ea6", dark = "#3a4258", nose = "#20242e";
  const crouch = pose.action === "windup" ? 1 : 0, leap = pose.action === "dash";
  const furShade = (dx, dy) => (dy < -0.45 ? light : dy > 0.45 ? shade : dx < -0.6 ? mix(fur, shade, 0.4) : fur);
  // 腿（長而細；移動時交錯，蓄力時後腿下沉、前爪撐地，撲擊時前後伸直）
  const legs = [[14, 0, -1], [17, 2, -1], [29, 1, 1], [32, 3, 1]];
  for (const [x, ph, side] of legs) {
    const s = pose.moving ? [0, 2, 0, -2][(t + ph) % 4] : 0;
    let x1 = x + s, y0 = 18, y1 = 25;
    if (leap) { x1 = x + side * 6; y1 = 23; }
    if (pose.action === "windup" && side < 0) { y0 = 20; x1 = x - 2; }
    b.line(x, y0, x1, y1, side < 0 ? shade : fur, 2);
    b.rect(x1 - 1, y1, 3, 1, dark);
  }
  // 身體（窄腰、背線緩弧）
  const by = 14 + (pose.action === "windup" ? 2 : 0) + (leap ? -1 : 0);
  b.ellipse(16, by, 7, 4.5, fur, furShade);
  b.ellipse(24, by - 0.5, 6, 3.5, fur, furShade);
  b.ellipse(30, by - 1, 6, 4.8, fur, furShade); // 胸
  // 尾（尾尖銳利）
  const sw = [0, 1, 0, -1][t];
  b.line(9, by - 1, 4, by - 5 + sw, fur, 2); b.line(4, by - 5 + sw, 1, by - 8 + sw, light, 1);
  // 頭（低首朝前），耳尖向上
  const hx = leap ? 40 : 37, hy = by + 1 + crouch;
  b.ellipse(hx, hy, 4.5, 3.5, fur, furShade);
  poly(b, [[hx + 2, hy - 1], [hx + 8, hy + 1], [hx + 7, hy + 2.5], [hx + 2, hy + 2.5]], fur, (x, y2) => (y2 > hy + 1.5 ? shade : fur));
  b.set(hx + 8, hy + 1, nose); b.set(hx + 7, hy + 1, nose);
  poly(b, [[hx - 3, hy - 2], [hx - 2, hy - 7], [hx, hy - 3]], fur, (x) => (x < hx - 2 ? light : fur));
  poly(b, [[hx - 1, hy - 3], [hx + 1, hy - 8], [hx + 2, hy - 3]], fur, (x) => (x < hx + 1 ? light : shade));
  b.set(hx + 1, hy - 1, "#9fe6ff");
  if (leap) b.line(hx + 3, hy + 2.5, hx + 7, hy + 3, nose, 1); // 張口
  return done(b, pose, 23, 26, { lights: [{ x: hx + 1, y: hy - 1, r: 1.5, c: [140, 220, 255] }] });
}

// ================================================================ 北境鐵誓（霜盾戰士）
/** 矮壯戰士：厚肩甲＋圓角大盾形成寬正面輪廓；盾深鐵藍刻霜白幾何紋，皮革暗棕、毛邊灰白，短刃。40×42，錨點 (18,40)。 */
export function paintNorthoath(pose) {
  const b = new PixelBuffer(40, 42);
  const t = pose.frame % 4, y = bob(pose);
  const leather = "#4a3628", leatherD = "#33241b", fur = "#c8c4bc", furL = "#e8e4dc", iron = "#6e7a86", ironD = "#3e4652";
  const shield = "#2c3e5c", rune = "#e2ece9", rim = "#536c86", steel = "#c9d6e2";
  // 粗短腿（側身踏步）
  for (const [x, ph] of [[13, 0], [21, 2]]) {
    const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0;
    b.rect(x - 2 + s, 30, 5, 8, leatherD);
    b.rect(x - 3 + s, 37, 7, 2, ironD);
  }
  // 軀幹與毛領
  b.ellipse(17, 25 + y, 8, 7, leather, (dx, dy) => (dx < -0.5 ? leatherD : dy < -0.4 ? mix(leather, fur, 0.2) : leather));
  b.rect(10, 28 + y, 14, 2, ironD); // 腰帶
  b.ellipse(17, 18 + y, 9, 3.5, fur, (dx, dy) => (dy < -0.3 ? furL : fur));
  // 厚肩甲
  b.ellipse(9, 19 + y, 4.5, 3.5, iron, (dx, dy) => (dy < -0.3 ? steel : iron));
  b.ellipse(25, 19 + y, 4.5, 3.5, iron, (dx, dy) => (dy < -0.3 ? steel : iron));
  // 頭盔＋護鼻＋鬍子
  b.ellipse(17, 11 + y, 4.5, 4.5, iron, (dx, dy) => (dy < -0.3 ? steel : dx > 0.4 ? ironD : iron));
  b.rect(19, 10 + y, 1, 4, ironD);
  b.ellipse(18, 15 + y, 3.5, 2, fur);
  b.set(20, 11 + y, "#8fd8ff");
  // 短刃（另一手；召劍時抬手聚霜）
  if (pose.action === "charge") { b.line(9, 18 + y, 7, 6 + y, leather, 2); b.line(7, 6 + y, 7, -1 + y + 2, steel, 2); }
  else b.line(8, 24 + y, 3, 30 + y, steel, 2);
  // 圓角大盾（正面，佔滿身前）
  const sx = 23, sy = 13 + y, sw = 13, sh = 22;
  for (let yy = 0; yy < sh; yy++) for (let xx = 0; xx < sw; xx++) {
    const cxn = (xx - sw / 2 + 0.5) / (sw / 2), cyn = (yy - sh / 2 + 0.5) / (sh / 2);
    if (Math.abs(cxn) ** 4 + Math.abs(cyn) ** 4 > 1) continue; // 圓角
    const edgeK = Math.abs(cxn) ** 4 + Math.abs(cyn) ** 4 > 0.62;
    let c = edgeK ? rim : shield;
    // 霜白幾何紋：菱形＋中線
    const dia = Math.abs(Math.abs(cxn) + Math.abs(cyn) * 0.6 - 0.55) < 0.09;
    if (!edgeK && (dia || Math.abs(cxn) < 0.08 || Math.abs(cyn) < 0.05)) c = rune;
    if (!edgeK && xx < 3) c = mix(c, "#000000", 0.25);
    b.set(sx + xx, sy + yy, c);
  }
  b.ellipse(sx + sw / 2, sy + sh / 2, 1.6, 1.6, steel); // 盾心
  const lit = pose.action === "windup";
  const lights = [{ x: 20, y: 11 + y, r: 1.2, c: [150, 220, 255] }];
  if (lit) for (const [lx, ly] of [[29, 18], [29, 30], [25, 24], [33, 24], [29, 24]]) lights.push({ x: lx, y: ly + y, r: 2.2, c: [200, 235, 255] }); // 盾紋亮起
  if (pose.action === "charge") lights.push({ x: 7, y: 3 + y, r: 3, c: ICE.glow });
  return done(b, pose, 18, 40, { lights });
}

// ================================================================ 凜冬獵王（霜牙巨狼，首領）
/** 巨大四足狼：背脊高聳、耳尖向後、前爪寬厚；冰白毛層深藍灰陰影，肩頸與爪端冰晶硬邊。88×62，錨點 (44,58)。 */
export function paintWinterking(pose) {
  const b = new PixelBuffer(92, 64);
  const t = pose.frame % 4;
  const fur = "#dfe8ec", light = "#f7fcfd", mid = "#a9bccb", shade = "#6b809b", deep = "#2d3954", ice = "#9fdcf5", iceL = "#e6fbff", maw = "#141c2e";
  const act = pose.action;
  const crouch = act === "windup" ? 3 : act === "dash" ? 2 : 0;
  const roar = act === "charge";
  const furShade = (dx, dy) => {
    const tuft = Math.abs(Math.sin(dx * 11 + dy * 5)) < 0.1;
    return tuft ? mid : dy < -0.5 ? light : dy > 0.4 ? shade : dx < -0.7 ? mix(fur, shade, 0.45) : fur;
  };
  const Y = (v) => v + crouch;
  // ---- 遠側腿（較暗）
  const leg = (x, ph, front, far) => {
    const s2 = pose.moving ? [0, 3, 0, -3][(t + ph) % 4] : 0;
    const c = far ? shade : fur, cd = far ? deep : shade, pawC = far ? deep : mid;
    let px = x + s2, lift = 0;
    const bot = 57;
    if (act === "dash") px = x + (front ? 9 : -9);
    if (act === "windup" && front && !far) { px = x + 7; lift = 7; } // 抬爪
    if (front) {
      const ex = x + (px - x) * 0.45 + 1, ey = Y(45) - lift * 0.6;
      b.line(x - 1, Y(31), ex, ey, c, 8); // 上臂（粗）
      b.line(ex, ey, px, bot - 3 - lift, c, 5); // 前臂
      b.line(ex + 2, ey + 1, px + 2, bot - 4 - lift, cd, 1);
      b.ellipse(px + 1, bot - 1 - lift, 5.5, 2.6, pawC); // 寬厚腳掌
      for (let k = 0; k < 3; k++) b.set(px + 3 + k * 1.5, bot + 1 - lift, far ? ice : iceL); // 冰爪
    } else {
      const hx = x - 4 + (px - x) * 0.3, hy = Y(47); // 後腿關節向後
      b.line(x + 1, Y(36), hx, hy, c, 7);
      b.line(hx, hy, px, bot - 3, c, 4);
      b.line(hx - 1, hy, px - 1, bot - 3, cd, 1);
      b.ellipse(px + 1, bot - 1, 4.5, 2.4, pawC);
      for (let k = 0; k < 2; k++) b.set(px + 3 + k * 1.5, bot + 1, far ? ice : iceL);
    }
  };
  leg(28, 2, false, true); leg(62, 3, true, true);
  // ---- 尾（蓬鬆大弧）
  const sw = [0, 1, 0, -1][t];
  b.ellipse(12, Y(26) + sw, 8, 5, fur, furShade);
  b.ellipse(6, Y(20) + sw, 5, 4, fur, furShade);
  b.set(2, Y(17) + sw, light);
  // ---- 軀幹：臀、腰、高聳肩背
  b.ellipse(26, Y(32), 13, 10, fur, furShade);
  b.ellipse(42, Y(33), 14, 9, fur, furShade);
  b.ellipse(58, Y(27), 14, 13, fur, furShade);
  // 背脊鬃毛（鋸齒）
  for (let i = 0; i < 9; i++) {
    const x = 30 + i * 4, base = Y(i < 4 ? 23 - i : 17 + (i - 4) * 0.2);
    poly(b, [[x - 2, base + 2], [x + 1, base - 4 - (i % 2) * 2], [x + 3, base + 2]], fur, (xx) => (xx < x ? light : mid));
  }
  // 肩頸冰晶（硬邊）
  for (const [x, yy, h] of [[52, 14, 8], [57, 11, 10], [62, 13, 7], [48, 18, 5]]) {
    poly(b, [[x - 2.5, Y(yy) + 3], [x, Y(yy) - h + 3], [x + 2.5, Y(yy) + 3]], ice, (xx) => (xx < x ? iceL : ice));
  }
  // 腹部陰影
  for (let x = 20; x < 66; x++) b.set(x, Y(41) - Math.round(Math.sin((x - 20) / 46 * Math.PI) * 1.5), shade);
  // ---- 頭（吼叫時昂首張口）
  const hx = act === "dash" ? 78 : 74, hy = Y(roar ? 18 : 24);
  b.ellipse(hx - 6, hy + 5, 8, 8, fur, furShade); // 頸部鬃毛
  b.ellipse(hx, hy, 11, 8.5, fur, furShade);
  b.line(hx - 1, hy - 5, hx + 7, hy - 4, mid, 1); // 眉骨
  // 吻部
  poly(b, [[hx + 4, hy - 3], [hx + 16, hy + 1], [hx + 16, hy + 3.5], [hx + 4, hy + 4.5]], fur, (x, y2) => (y2 > hy + 2.5 ? mid : y2 < hy - 0.5 ? light : fur));
  b.rect(hx + 15, hy, 2, 2, deep); // 鼻
  if (roar || act === "windup") {
    poly(b, [[hx + 5, hy + 4], [hx + 15, hy + 4], [hx + 13, hy + 9], [hx + 5, hy + 6]], maw);
    for (let k = 0; k < 4; k++) b.set(hx + 7 + k * 2, hy + 4, iceL); // 冰牙
    poly(b, [[hx + 5, hy + 6], [hx + 13, hy + 9], [hx + 12, hy + 11], [hx + 4, hy + 8]], mid); // 下顎
  } else {
    b.line(hx + 5, hy + 4, hx + 14, hy + 4, deep, 1);
    b.set(hx + 12, hy + 5, iceL);
  }
  // 耳朵（向後貼）
  poly(b, [[hx - 6, hy - 4], [hx - 14, hy - 11], [hx - 2, hy - 7]], fur, (x) => (x < hx - 8 ? light : mid));
  poly(b, [[hx - 2, hy - 6], [hx - 9, hy - 13], [hx + 1, hy - 8]], mid, () => mid);
  // 眼（冰藍）
  b.set(hx + 4, hy - 2, "#7fe8ff"); b.set(hx + 5, hy - 2, "#ffffff"); b.set(hx + 4, hy - 3, deep);
  // ---- 近側腿
  leg(24, 0, false, false); leg(58, 1, true, false);
  const lights = [{ x: hx + 4, y: hy - 2, r: 2.2, c: [120, 230, 255] }, { x: 57, y: Y(4), r: 3, c: ICE.glow }, { x: 52, y: Y(9), r: 2, c: ICE.glow }];
  if (roar) lights.push({ x: hx + 10, y: hy + 6, r: 6, c: [170, 235, 255] }, { x: hx + 16, y: hy + 5, r: 4, c: [220, 250, 255] }); // 胸口收縮吐出寒光
  if (act === "windup") lights.push({ x: 64, y: 52, r: 4, c: [160, 225, 255] });
  return done(b, pose, 44, 60, { lights });
}

export const SNOW_PAINTERS = {
  snowRimedancer: paintRimedancer, snowDriftshard: paintDriftshard, snowNotchaxe: paintNotchaxe,
  snowRimestalker: paintRimestalker, snowNorthoath: paintNorthoath, snowWinterking: paintWinterking,
};
