// 風桅群島敵人與首領的程式像素圖（原創，外觀依規格包 portable/art/SKY_ENEMY_ART.md、BOSS_BATCH8_ART.md 的剪影與色彩描述）。
// 每個 paintXxx(pose) 回傳 { buf, ax, ay, lights }：ax/ay 是腳底（浮空者＝影子）錨點；lights＝發光點（draw_world 疊在發光層）。
// pose：action（idle／windup／charge／dash）、moving、hover、frame（0–3）、facingLeft。招式階段名稱見 src/sim/batches/zone_sky_enemies.js：
//   巨軀 charge＝胸口聚光、dash＝放光束、windup＝抬臂；墜星核心 windup／charge＝星片收攏；暮星織者 charge＝舉手聚星、windup＝單手前指。
// 呼叫者：src/render/zone_packs/zone_sky.js（painters 表 → draw_world.js PAINTERS）。
// 註：英雄召喚物「芒童」已有 painter littleBaam（src/render/sprites/summons.js）；這裡的逐風幼影是敵人版，規格外觀不同（雲團＋尖耳），另外畫。

import { PixelBuffer, mix } from "../pixel.js";

const OUTLINE = "#121626";

export const SKY_PALETTES = {
  prismrunner: { cloth: ["#1b2140", "#2a3358", "#3d4a78"], rim: "#8fb3c4", rune: "#f2e4b0", mist: ["#9fb6c8", "#c9d8e0", "#eef3f2"] },
  lumenhulk: { cloud: ["#3c4c66", "#6a8296", "#9fb4c0", "#d2dfe2", "#f1f5f2"], joint: "#25304a", eye: "#151a2a", glow: "#fff1c0" },
  vinehulk: { cloud: ["#2c3a50", "#4f667a", "#7d95a2", "#aabdc2", "#cfdad8"], joint: "#1e2638", root: ["#2a1d3a", "#4a3260", "#6e4c88"], eye: "#120f1e", glow: "#f3eaa8" },
  gustling: { cloud: ["#8fa6b8", "#b9cad4", "#dde7ea", "#f6f9f8"], eye: "#1d2a4a", cheek: "#c8d8ee" },
  starseed: { core: ["#0c0b1e", "#1c1a3c", "#2e2a5c"], shard: ["#3a3c88", "#5a64c0", "#8c9cf0"], spark: "#fff4d0" },
  duskweaver: { robe: ["#141631", "#1e2244", "#2e2c5c", "#4a3a78", "#6e5aa0"], silver: "#c8d0e8", star: "#eef0ff", veil: "#9aa2c8", dark: "#07060f" },
};

const bob = (pose, amp = 1) => (pose.moving ? [0, -amp, 0, amp][pose.frame % 4] : [0, 0, -1, -1][pose.frame % 4]);
const float = (pose, amp = 1) => [0, -amp, -amp, 0][pose.frame % 4];
const done = (b, pose, ax, ay, extra = {}) => { b.outline(OUTLINE); return { buf: pose.facingLeft ? b.flipped() : b, ax, ay, ...extra }; };

/** 實心三角形（shade：顏色，或 shade(u)，u＝離第一個頂點的比例）。zone_sky_props.js 也用。 */
export function tri(b, ax, ay, bx, by, cx, cy, shade) {
  const minX = Math.floor(Math.min(ax, bx, cx)), maxX = Math.ceil(Math.max(ax, bx, cx));
  const minY = Math.floor(Math.min(ay, by, cy)), maxY = Math.ceil(Math.max(ay, by, cy));
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (!area) return;
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const px = x + 0.5, py = y + 0.5;
    const w1 = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area, w2 = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area, w3 = 1 - w1 - w2;
    if (w1 >= 0 && w2 >= 0 && w3 >= 0) b.set(x, y, typeof shade === "function" ? shade(1 - w1) : shade);
  }
}

/** 雲團的明暗（左上受光、下緣暗）：pal 由暗到亮。 */
const cloudShade = (pal, bias = 0) => (dx, dy) => {
  const l = -dx * 0.35 - dy * 0.85 + bias;
  return l > 0.7 ? pal[pal.length - 1] : l > 0.3 ? pal[pal.length - 2] : l > -0.2 ? pal[pal.length - 3] : l > -0.6 ? pal[1] : pal[0];
};

// ================================================================ 折光奔影
/** 修長前傾的人形，衣袍後擺裂成數片雲狀飄帶，頭部沒有五官（只有一道淡光縫）；深靛布面、灰青邊光、白金符紋。30×42，錨點 (14,40)。 */
export function paintSkyPrismrunner(pose, P = SKY_PALETTES.prismrunner) {
  const [cd, cm, cl] = P.cloth;
  const b = new PixelBuffer(30, 42);
  const t = pose.frame % 4;
  const crouch = pose.action === "windup" ? 4 : 0;
  const y = bob(pose) + crouch;
  const lean = pose.moving ? 3 : 1;
  // 後擺雲帶（向後飄，跑動時拉長）
  const tail = pose.moving ? 4 : 1;
  for (let i = 0; i < 3; i++) {
    const sy = 22 + i * 3 + y, sway = [0, 1, 2, 1][(t + i) % 4];
    b.line(14 + lean - 2, sy - 1, 3 - tail - sway, sy + 4 + i, i === 1 ? cm : cd, 2);
    b.ellipse(3 - tail - sway, sy + 4 + i, 2.2, 1.5, P.mist[i === 0 ? 1 : 0]);
    b.set(2 - tail - sway, sy + 3 + i, P.mist[2]);
  }
  // 腿（奔跑步態）
  for (const [x, ph] of [[13, 0], [17, 2]]) {
    const s = pose.moving ? [0, 2, 0, -2][(t + ph) % 4] : 0;
    b.line(x, 29 + y - crouch, x + s, 39, cd, 2);
    b.set(x + s + 1, 39, cm);
  }
  // 身軀（前傾的長袍）
  b.ellipse(16 + lean, 22 + y, 5, 9, cm, (dx, dy) => (dx < -0.45 ? cd : dx > 0.55 && dy < 0.3 ? P.rim : dy < -0.6 ? cl : cm));
  b.line(14 + lean, 16 + y, 15 + lean, 28 + y, P.rune, 1); // 白金符紋
  b.set(17 + lean, 20 + y, P.rune); b.set(16 + lean, 24 + y, P.rune);
  // 前臂（下砸時往前伸）
  const reach = pose.action === "windup" ? 4 : 2;
  b.line(19 + lean, 18 + y, 22 + lean + reach, 24 + y, cm, 2);
  b.set(23 + lean + reach, 25 + y, P.rim);
  // 兜帽頭（無五官，一道光縫）
  b.ellipse(19 + lean, 10 + y, 4, 4.5, cd, (dx, dy) => (dx > 0.4 && dy < 0 ? cm : cd));
  b.line(17 + lean, 8 + y, 22 + lean, 7 + y, cl, 1);
  b.line(19 + lean, 11 + y, 22 + lean, 11 + y, P.mist[2], 1);
  const lights = [{ x: 21 + lean, y: 11 + y, r: 2, c: [210, 235, 255] }];
  if (pose.action === "windup") lights.push({ x: 15, y: 39, r: 5, c: [255, 240, 190] }); // 足下聚光
  return done(b, pose, 14, 40, { lights });
}

// ================================================================ 巨軀（逐光巨軀／藤縛雲軀共用骨架）
function paintHulk(pose, P, rooter) {
  const c = P.cloud;
  const b = new PixelBuffer(64, 58);
  const t = pose.frame % 4;
  const beam = pose.action === "dash", charge = pose.action === "charge", raise = pose.action === "windup";
  const y = bob(pose, 1) + (charge ? 1 : 0);
  // 下肢：一般型是兩根粗腿；藤縛型融進雲霧根鬚
  if (rooter) {
    for (let i = 0; i < 9; i++) {
      const x0 = 20 + i * 3, wig = [0, 1, 0, -1][(t + i) % 4];
      const reach = charge || raise ? 3 : 0;
      b.line(x0, 40 + y, x0 + (i - 4) * 1.4 + wig, 54 + reach, P.root[i % 3 === 0 ? 0 : 1], 2);
      b.set(x0 + (i - 4) * 1.4 + wig, 55 + reach, P.root[2]);
    }
    b.ellipse(32, 44 + y, 15, 5, c[1], cloudShade(c, -0.2));
  } else {
    for (const [x, ph] of [[24, 0], [40, 2]]) {
      const s = pose.moving ? [0, 2, 0, -2][(t + ph) % 4] : 0;
      b.ellipse(x + s, 46 + y * 0.5, 5, 8, c[1], cloudShade(c, -0.3));
      b.rect(x - 5 + s, 52, 10, 3, P.joint);
    }
  }
  // 長臂垂地（抬臂＝近戰起手）
  for (const s of [-1, 1]) {
    const up = raise && s === 1 ? -14 : 0;
    const sx = 32 + s * 17, hx = 32 + s * 25;
    b.line(sx, 22 + y, hx, 36 + y + up * 0.6, c[2], 6);
    b.line(hx, 36 + y + up * 0.6, hx + s * 1, 50 + y + up, c[1], 5);
    b.ellipse(hx + s, 51 + y + up, 4, 3, c[2], cloudShade(c));
    b.set(hx - 2, 37 + y + up * 0.6, P.joint); b.set(hx + 2, 37 + y + up * 0.6, P.joint); // 關節分節
    if (rooter) { const wig = [0, 1, 2, 1][(t + (s > 0 ? 1 : 3)) % 4]; b.line(hx + s * 2, 40 + y + up * 0.6, hx + s * (4 + wig), 54 + up, P.root[1], 1); b.line(hx - s * 1, 42 + y + up * 0.6, hx - s * 1 + wig, 55 + up, P.root[0], 1); } // 垂墜藤索
  }
  // 胸背：高聳的雲團弧線（幾團疊成）
  for (const [bx, by, rx, ry] of [[32, 30, 17, 13], [21, 21, 9, 8], [43, 21, 9, 8], [32, 17, 12, 9]]) b.ellipse(bx, by + y, rx, ry, c[2], cloudShade(c, by < 20 ? 0.2 : 0));
  // 雲層邊緣的小凸塊
  for (let i = 0; i < 12; i++) { const a = Math.PI * (1.05 + i * 0.075); b.ellipse(32 + Math.cos(a) * 16, 22 + Math.sin(a) * 13 + y, 2.5, 2, c[3]); }
  // 頭（低垂、兩個暗色眼窩；放光束時往前抬）
  const hy = 18 + y + (beam ? -1 : 2), hx = 32 + (beam ? 4 : 2);
  b.ellipse(hx, hy, 7, 6, c[3], cloudShade(c, 0.3));
  b.rect(hx - 4, hy - 1, 2, 2, P.eye); b.rect(hx + 2, hy - 1, 2, 2, P.eye);
  if (beam) { b.ellipse(hx + 5, hy + 2, 2.5, 2, P.glow); }
  // 胸口光（聚光／光束時亮）
  const lit = charge || beam;
  b.ellipse(34, 30 + y, lit ? 4 : 2.5, lit ? 3.5 : 2, lit ? P.glow : mix(c[2], P.glow, 0.4));
  const lights = [{ x: 34, y: 30 + y, r: lit ? 8 : 3, c: rooter ? [240, 230, 150] : [255, 240, 190] }];
  if (beam) lights.push({ x: hx + 5, y: hy + 2, r: 6, c: [255, 250, 220] });
  return done(b, pose, 32, 55, { lights });
}

/** 逐光巨軀：寬厚長臂的雲獸，霧白與青灰絨雲、深藍關節。64×58，錨點 (32,55)。 */
export const paintSkyLumenhulk = (pose) => paintHulk(pose, SKY_PALETTES.lumenhulk, false);
/** 藤縛雲軀：同骨架，下肢融入暗紫雲霧根鬚、兩臂垂藤，胸口低亮黃白光。64×58，錨點 (32,55)。 */
export const paintSkyVinehulk = (pose) => paintHulk(pose, SKY_PALETTES.vinehulk, true);

// ================================================================ 逐風幼影
/** 圓潤緊湊的雲團，短肢與兩撮尖耳；淺灰白、淡青陰影，深藍豆眼。24×26，錨點 (12,25)（身體浮在影子上方）。 */
export function paintSkyGustling(pose, P = SKY_PALETTES.gustling) {
  const c = P.cloud;
  const b = new PixelBuffer(24, 26);
  const t = pose.frame % 4;
  const squish = pose.action === "windup" ? 1.5 : 0;
  const y = 3 + float(pose) + squish;
  // 短肢（快速小步）
  for (const [x, ph] of [[8, 0], [15, 2]]) { const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0; b.rect(x + s, y + 14, 2, 3, c[0]); }
  // 雲團身體（三團疊成）
  b.ellipse(12, y + 10, 7 + squish, 5.5 - squish * 0.5, c[1], cloudShade(c));
  b.ellipse(8, y + 8, 3.5, 3, c[2], cloudShade(c, 0.2));
  b.ellipse(15, y + 7, 4, 3.5, c[2], cloudShade(c, 0.3));
  // 尖耳兩撮
  tri(b, 7, y + 5, 5, y - 1 + squish, 10, y + 4, (u) => (u < 0.3 ? c[3] : c[2]));
  tri(b, 14, y + 4, 18, y - 1 + squish, 17, y + 5, (u) => (u < 0.3 ? c[3] : c[2]));
  b.set(6, y + 1 + squish, c[0]); b.set(17, y + 1 + squish, c[0]);
  // 眼鼻
  b.set(10, y + 9, P.eye); b.set(10, y + 10, P.eye); b.set(15, y + 9, P.eye); b.set(15, y + 10, P.eye);
  b.set(12, y + 11, P.eye);
  b.set(8, y + 11, P.cheek); b.set(17, y + 11, P.cheek);
  // 飄出的碎雲
  b.set(3 - (t % 2), y + 12, c[2]); b.set(21 + (t % 2), y + 9, c[2]);
  return done(b, pose, 12, 25, { lights: pose.action === "windup" ? [{ x: 12, y: y + 10, r: 4, c: [230, 245, 255] }] : [] });
}

// ================================================================ 墜星核心
/** 懸浮小核心被多枚尖角碎片環抱，如未展開的星花；近黑靛內核、紫藍晶片、白金亮點。30×36，錨點 (15,35)。 */
export function paintSkyStarseed(pose, P = SKY_PALETTES.starseed) {
  const b = new PixelBuffer(30, 36);
  const t = pose.frame % 4;
  const gather = pose.action === "windup" || pose.action === "charge";
  const cy = 14 + float(pose, 1);
  const spin = t * (Math.PI / 8) + (gather ? Math.PI / 16 : 0);
  const reach = gather ? 7.5 : 10.5;
  // 後方的碎片（先畫，比較暗）
  const shard = (a, front) => {
    const x0 = 15 + Math.cos(a) * (reach - 4), y0 = cy + Math.sin(a) * (reach - 4) * 0.7;
    const x1 = 15 + Math.cos(a) * reach, y1 = cy + Math.sin(a) * reach * 0.7;
    const nx = -Math.sin(a) * 1.6, ny = Math.cos(a) * 1.6 * 0.7;
    tri(b, x1, y1, x0 + nx, y0 + ny, x0 - nx, y0 - ny, (u) => (u < 0.25 ? (front ? P.shard[2] : P.shard[1]) : front ? P.shard[1] : P.shard[0]));
    if (front) b.set(Math.round(x1), Math.round(y1), P.spark);
  };
  for (let i = 0; i < 6; i++) { const a = spin + (i / 6) * Math.PI * 2; if (Math.sin(a) < 0) shard(a, false); }
  // 內核
  b.ellipse(15, cy, 5, 5, P.core[1], (dx, dy) => (dx * dx + dy * dy < 0.25 ? (gather ? P.shard[2] : P.core[2]) : dx > 0.3 && dy < -0.2 ? P.core[2] : P.core[0]));
  b.set(14, cy - 1, P.spark); b.set(16, cy + 1, gather ? P.spark : P.shard[2]);
  for (let i = 0; i < 6; i++) { const a = spin + (i / 6) * Math.PI * 2; if (Math.sin(a) >= 0) shard(a, true); }
  // 浮影的光點（固定地面錨點）
  b.set(15, 33, P.shard[0]); b.set(14, 34, P.core[2]); b.set(16, 34, P.core[2]);
  return done(b, pose, 15, 35, { lights: [{ x: 15, y: cy, r: gather ? 7 : 3.5, c: [190, 200, 255] }, { x: 15, y: cy - 1, r: 1.5, c: [255, 245, 210] }] });
}

// ================================================================ 暮星織者（首領）
/**
 * 細長浮空的披紗人形：長紗袍由墨藍漸暮紫，袖端垂下星線，臉蒙薄紗、沒有五官，頭後懸一枚暗星（黑核＋紫冕）；冷銀亮點。
 * 76×104，錨點 (38,102)（身體浮在影子上方約 10 像素）。
 */
export function paintSkyDuskweaver(pose, P = SKY_PALETTES.duskweaver) {
  const r = P.robe;
  const b = new PixelBuffer(76, 104);
  const t = pose.frame % 4;
  const raise = pose.action === "charge", point = pose.action === "windup", dash = pose.action === "dash";
  const y = float(pose, 2) + (dash ? 2 : 0);
  const lean = dash ? 4 : 0;
  // 頭後的暗星（冕光、黑核、四道尖芒）
  const sx = 38 + lean - 2, sy = 14 + y;
  b.ellipse(sx, sy, 10, 10, r[3], (dx, dy) => (dx * dx + dy * dy > 0.7 ? r[4] : r[2]));
  b.ellipse(sx, sy, 6, 6, P.dark);
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) b.line(sx + dx * 8, sy + dy * 8, sx + dx * 14, sy + dy * 14, P.silver, 1);
  b.set(sx - 2, sy - 2, r[4]);
  // 紗袍下擺（越往下越寬、末端撕成數條，飄動）
  for (let i = 0; i < 11; i++) {
    const x0 = 30 + i * 1.6 + lean * 0.5, sway = [0, 1, 2, 1][(t + i) % 4] - 1;
    const x1 = 22 + i * 3.2 + sway * 2, y1 = 88 + (i % 3) * 3;
    b.line(x0, 52 + y, x1, y1 + y, r[i % 4 === 0 ? 1 : 2], 3);
    b.set(x1, y1 + y + 2, r[3]);
  }
  // 袍身（細長）
  b.ellipse(38 + lean, 52 + y, 9, 20, r[2], (dx, dy) => (dx < -0.45 ? r[1] : dx > 0.55 ? r[3] : dy < -0.6 ? r[3] : r[2]));
  b.line(38 + lean, 36 + y, 38 + lean, 70 + y, r[1], 1); // 袍縫
  for (let i = 0; i < 5; i++) b.set(34 + lean + i * 2, 44 + y + (i % 2) * 6, P.silver); // 冷銀亮點
  // 袖與星線：舉手（聚星）時兩袖上揚；指向（施放）時一手前伸
  const arm = (s) => {
    const up = raise ? -18 : point && s === 1 ? -6 : 0;
    const out = point && s === 1 ? 14 : 10;
    const ex = 38 + lean + s * out, ey = 54 + y + up;
    b.line(38 + lean + s * 7, 36 + y, ex, ey, r[4], 5);
    b.line(38 + lean + s * 9, 35 + y, ex + s * 2, ey - 1, P.silver, 1); // 袖緣冷銀
    tri(b, ex - s * 3, ey - 4, ex + s * 8, ey + 7, ex - s * 4, ey + 11, (u) => (u < 0.35 ? P.veil : u < 0.7 ? r[4] : r[3])); // 寬袖口
    // 星線（從袖端垂下的細線＋星點）
    for (let k = 0; k < 3; k++) {
      const lx = ex + s * (k * 2 - 1), sway = [0, 1, 0, -1][(t + k) % 4];
      const len = raise ? 10 + k * 3 : 16 + k * 5;
      b.line(lx, ey + 6, lx + sway, ey + 6 + len, mix(r[4], P.silver, 0.4), 1);
      b.set(lx + sway, ey + 6 + len, P.star);
    }
    return { x: ex, y: ey };
  };
  const L = arm(-1), R = arm(1);
  // 頭（蒙紗、無五官；只有紗下一道微光）
  b.ellipse(38 + lean, 26 + y, 6, 7, r[1], (dx, dy) => (dy > 0.5 ? r[2] : dx > 0.3 ? r[2] : r[1]));
  tri(b, 38 + lean, 17 + y, 30 + lean, 34 + y, 46 + lean, 34 + y, (u) => (u < 0.5 ? P.veil : mix(P.veil, r[3], 0.5))); // 薄紗
  b.line(35 + lean, 27 + y, 41 + lean, 27 + y, r[0], 1);
  b.set(37 + lean, 27 + y, P.star); b.set(39 + lean, 27 + y, P.star);
  // 漂浮的星屑
  for (let k = 0; k < 4; k++) { const a = (t + k * 1.6) * 0.9; b.set(Math.round(38 + Math.cos(a) * 26), Math.round(60 + Math.sin(a) * 12 + y), k % 2 ? P.star : P.silver); }
  const lights = [
    { x: sx, y: sy, r: 9, c: [150, 120, 230] },
    { x: 38 + lean, y: 27 + y, r: 2.5, c: [230, 235, 255] },
    { x: L.x, y: L.y + 12, r: raise ? 6 : 3, c: [200, 210, 255] },
    { x: R.x, y: R.y + 12, r: raise || point ? 6 : 3, c: [200, 210, 255] },
  ];
  return done(b, pose, 38, 102, { lights });
}
