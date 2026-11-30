// 礦潮穴敵人與首領的程式像素圖（原創，造型依 portable/art/DARK_CAVE_ENEMY_ART.md、BOSS_BATCH8_ART.md、SPECIAL_ENEMY_ART.md）。
// 每個 paintXxx(pose) 回傳 { buf, ax, ay, lights }：ax/ay 是腳底（地面）錨點，lights＝發光點（draw_world 疊在發光層）。
// pose：{ action: idle|windup|charge|dash, moving, frame(0–3), facingLeft }（draw_world.js enemyPose）。
// 呼叫者：zone_darkcave.js（painters 表）→ draw_world.js 的 PAINTERS；素材綁定在 content/batches/zone_darkcave.js。

import { PixelBuffer, mix } from "../pixel.js";

const OUTLINE = "#0a0d14";
const done = (b, pose, ax, ay, lights = []) => {
  b.outline(OUTLINE);
  const flip = pose.facingLeft;
  return { buf: flip ? b.flipped() : b, ax: flip ? b.w - 1 - ax : ax, ay, lights };
};
const bob = (pose, amp = 1) => (pose.moving ? [0, -amp, 0, amp][pose.frame % 4] : [0, 0, -1, -1][pose.frame % 4]);
const lit = (pose) => pose.action === "windup" || pose.action === "charge";

/** 實心多邊形（掃描線）。shade(x, y) 可逐點給色。 */
function poly(b, pts, color, shade = null) {
  const ys = pts.map((p) => p[1]);
  const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  for (let y = y0; y <= y1; y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      if ((ay <= y + 0.5 && by > y + 0.5) || (by <= y + 0.5 && ay > y + 0.5)) xs.push(ax + ((y + 0.5 - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) b.set(x, y, shade ? shade(x, y) : color);
  }
}

export const DC_PALETTES = {
  ashwing: { fur: ["#14131a", "#25232d", "#3a3744"], wing: ["#3e3850", "#5c5470", "#7e7592"], eye: "#d8283c" },
  cragclaw: { shell: ["#1e252e", "#2f3a45", "#475563", "#6c7b88"], spot: "#6c5a92", glow: "#b49cf0" },
  gloomshard: { core: ["#06060c", "#141026"], shard: ["#1c1838", "#2e2860", "#4a3f8e"], edge: "#7fdce4" },
  misttail: { skin: ["#3e3a4c", "#5e586e", "#847d96", "#aaa3bc"], dot: "#eef4ff", throat: "#cfd6ff" },
  bellwarden: { stone: ["#17131f", "#261f32", "#3a2f48"], iron: ["#2c3138", "#454c55", "#68717b", "#9aa2a8"], glow: "#a070e8" },
  lampseer: { robe: ["#161c26", "#222c3a", "#374c57", "#4f686f", "#6b8a8b"], brass: ["#6e5a34", "#a88a52", "#d7b779", "#f2dfae"], skin: "#0c0e14", eye: "#f7e7b8" },
  echoshade: { robe: ["#120f1a", "#1d1828", "#2c2440", "#3e3458", "#5a5076"], brass: ["#2e2a3a", "#45405a", "#625c7a", "#8a84a2"], skin: "#08070c", eye: "#e8e6ff" },
};

// ---------------------------------------------------------------- 灰絨掠翼（倒三角 V 形尖翼的小型飛獸）
export function paintAshwing(pose, pal = DC_PALETTES.ashwing) {
  const { fur, wing, eye } = pal;
  const b = new PixelBuffer(34, 30);
  const cx = 17, cy = 11 + (pose.moving ? [0, -1, 0, 1][pose.frame % 4] : [0, -1, -1, 0][pose.frame % 4]);
  const flap = pose.action === "dash" ? -4 : pose.action === "windup" ? 5 : [3, 0, -3, 0][pose.frame % 4];
  const back = pose.action === "windup" ? 3 : 0; // 預警：雙翼向後張開
  const fold = pose.action === "dash" ? 6 : 0; // 衝刺：收翼
  for (const s of [-1, 1]) {
    // 翼膜（折線硬邊）＋翼骨
    const tipX = cx + s * (15 - fold), tipY = cy - 7 - flap - back;
    const midX = cx + s * (10 - fold * 0.6), midY = cy + 3 - flap * 0.4;
    poly(b, [[cx + s * 2, cy - 2], [tipX, tipY], [cx + s * (12 - fold), cy - 1 - flap * 0.6], [midX, midY], [cx + s * (6 - fold * 0.3), cy + 5], [cx + s * 2, cy + 3]], wing[1], (x, y) => (y < cy - 3 ? wing[2] : (x + y) % 5 === 0 ? wing[0] : wing[1]));
    b.line(cx + s * 2, cy - 2, tipX, tipY, wing[0], 1);
    b.line(cx + s * 3, cy, midX, midY, wing[0], 1);
  }
  // 身體（煤黑絨毛的倒三角）
  poly(b, [[cx - 4, cy - 4], [cx + 4, cy - 4], [cx + 1, cy + 6], [cx - 1, cy + 6]], fur[1], (x, y) => (x < cx - 1 ? fur[0] : y < cy - 2 ? fur[2] : fur[1]));
  b.rect(cx - 3, cy - 6, 2, 2, fur[1]); b.rect(cx + 1, cy - 6, 2, 2, fur[1]); // 尖耳
  b.set(cx - 2, cy - 3, eye); b.set(cx + 1, cy - 3, eye);
  const lights = [{ x: cx, y: cy - 3, r: 1.5, c: [220, 40, 60] }];
  if (pose.action === "windup") { b.set(cx, cy + 1, eye); b.set(cx, cy + 2, "#ff6a6a"); lights.push({ x: cx, y: cy + 1, r: 3, c: [255, 60, 70] }); } // 胸口紅光
  return done(b, pose, cx, 28, lights);
}

// ---------------------------------------------------------------- 裂岩伏爪（低伏寬腹、八足分節的甲殼獸）
export function paintCragclaw(pose, pal = DC_PALETTES.cragclaw) {
  const { shell, spot, glow } = pal;
  const b = new PixelBuffer(46, 30);
  const t = pose.frame % 4;
  const rise = lit(pose) ? 2 : 0; // 攻擊前身體抬高
  const by = 17 - rise, bx = 21;
  // 八足：每側四隻，兩節（膝在上方），行走時交替抬足
  for (let i = 0; i < 4; i++) {
    for (const s of [-1, 1]) {
      const step = pose.moving ? [0, 2, 0, -2][(t + i + (s > 0 ? 2 : 0)) % 4] : 0;
      const hipX = bx - 6 + i * 4, hipY = by + s * 2;
      const kneeX = hipX - 4 + i * 2 + step, kneeY = by + s * 8 - (s > 0 ? 0 : 2);
      const footX = kneeX - 3 + i * 2 + step, footY = by + s * 11 + (s > 0 ? 1 : -1);
      const front = i === 3 && pose.action === "windup"; // 預警：前足抬起
      const fx = front ? hipX + 7 : footX, fy = front ? by - 7 + (s > 0 ? 3 : 0) : footY;
      b.line(hipX, hipY, kneeX, kneeY, shell[1], 2);
      b.line(kneeX, kneeY, fx, fy, shell[0], 1);
      b.set(kneeX, kneeY, shell[2]);
    }
  }
  // 腹部（後）與頭胸（前）
  b.ellipse(bx - 6, by - 1, 10, 6.5, shell[2], (dx, dy) => (dy < -0.45 ? shell[3] : dx < -0.55 ? shell[1] : Math.abs(Math.sin(dx * 9 + dy * 4)) < 0.12 ? shell[0] : shell[2]));
  b.ellipse(bx + 6, by, 6, 5, shell[1], (dx, dy) => (dy < -0.4 ? shell[2] : shell[1]));
  for (const [sx, sy] of [[bx - 9, by - 3], [bx - 4, by - 4], [bx - 7, by + 2], [bx - 1, by - 1]]) b.set(sx, sy, spot); // 冷紫斑點
  if (pose.armorBroken) { // 破甲（生命 ≤35%）：甲殼裂開，露出發亮的內殼
    b.line(bx - 13, by - 4, bx - 7, by + 1, "#0b0a14", 1); b.line(bx - 7, by + 1, bx - 3, by - 3, "#0b0a14", 1); b.line(bx - 7, by + 1, bx - 6, by + 5, "#0b0a14", 1);
    b.set(bx - 8, by, glow); b.set(bx - 6, by + 2, glow); b.set(bx - 4, by - 2, glow);
  }
  // 前螯
  const open = pose.action === "windup" ? 2 : 0;
  b.line(bx + 10, by - 2, bx + 14, by - 4 - open, shell[3], 1); b.line(bx + 10, by + 2, bx + 14, by + 4 + open, shell[3], 1);
  b.set(bx + 9, by - 1, "#e8e0ff"); b.set(bx + 9, by + 1, "#e8e0ff");
  const lights = [{ x: bx + 9, y: by, r: 1.5, c: [200, 190, 255] }];
  if (lit(pose)) { b.line(bx - 11, by + 3, bx - 2, by + 3, glow, 1); lights.push({ x: bx - 6, y: by + 3, r: 4, c: [170, 140, 255] }); } // 腹部亮紋
  return done(b, pose, bx, 28, lights);
}

// ---------------------------------------------------------------- 幽晶碎核（浮空暗核＋環繞的不規則碎片）
export function paintGloomshard(pose, pal = DC_PALETTES.gloomshard) {
  const { core, shard, edge } = pal;
  const b = new PixelBuffer(36, 42);
  const cx = 18, cy = 16 + [0, -1, -1, 0][pose.frame % 4];
  const pull = lit(pose) ? -3 : pose.moving ? 2 : 0; // 預警：碎片收攏；移動：拉開
  const spin = pose.frame * 0.4;
  const shards = [[0, 9, 4], [1.6, 8, 3], [3.1, 10, 5], [4.6, 8.5, 3.5]];
  // 後方的碎片先畫（y 小的）
  const placed = shards.map(([a0, r, s]) => { const a = a0 + spin; return { x: cx + Math.cos(a) * (r + pull), y: cy + Math.sin(a) * (r + pull) * 0.6, s, a }; }).sort((p, q) => p.y - q.y);
  const drawShard = (p) => {
    const k = p.s;
    poly(b, [[p.x, p.y - k], [p.x + k * 0.7, p.y - k * 0.2], [p.x + k * 0.3, p.y + k * 0.9], [p.x - k * 0.6, p.y + k * 0.3]], shard[1], (x, y) => (y < p.y - k * 0.4 ? shard[2] : x < p.x - k * 0.2 ? shard[0] : shard[1]));
    b.set(Math.round(p.x + k * 0.5), Math.round(p.y - k * 0.3), edge);
  };
  for (const p of placed) if (p.y < cy) drawShard(p);
  // 核心（近黑、外圈霧層）
  const cr = lit(pose) ? 4 : 5.5;
  b.ellipse(cx, cy, cr + 2, cr + 2, shard[0], (dx, dy) => (dx * dx + dy * dy > 0.7 ? mix(shard[0], core[1], 0.5) : shard[0]));
  b.ellipse(cx, cy, cr, cr, core[0], (dx, dy) => (dx > 0.3 && dy < -0.3 ? core[1] : core[0]));
  b.set(cx + 1, cy - 2, edge);
  for (const p of placed) if (p.y >= cy) drawShard(p);
  const lights = [{ x: cx, y: cy, r: lit(pose) ? 5 : 2.5, c: [130, 110, 255] }, { x: cx + 2, y: cy - 2, r: 1.5, c: [140, 230, 240] }];
  return done(b, pose, cx, 40, lights);
}

// ---------------------------------------------------------------- 霧尾潛行者（貼地的細長洞螈，背上冷白感光點）
export function paintMisttail(pose, pal = DC_PALETTES.misttail) {
  const { skin, dot, throat } = pal;
  const b = new PixelBuffer(50, 22);
  const t = pose.frame % 4;
  const raise = lit(pose) ? 3 : 0; // 預警：抬頭、喉部亮起
  const by = 14;
  // 尾巴（柔長，擺動）
  const sway = [0, 1, 0, -1][t] * (pose.moving ? 2 : 1);
  for (let i = 0; i < 18; i++) {
    const x = 20 - i, y = by + Math.sin(i * 0.35 + t * 0.8) * (1 + i * 0.08) * (sway || 0.6);
    const w = Math.max(1, 3 - i * 0.15);
    b.ellipse(x, y, 1, w * 0.6, i % 3 === 0 ? skin[1] : skin[2]);
  }
  // 身體（細長、半透明肉質）
  b.ellipse(28, by, 9, 3.4, skin[2], (dx, dy) => (dy < -0.4 ? skin[3] : dy > 0.5 ? skin[1] : skin[2]));
  // 四短足
  for (const [x, ph] of [[23, 0], [33, 2]]) for (const s of [-1, 1]) {
    const st = pose.moving ? [0, 1, 0, -1][(t + ph + (s > 0 ? 1 : 0)) % 4] : 0;
    b.line(x, by + s * 2, x + 2 + st, by + s * 5, skin[1], 1);
  }
  // 頭（圓鈍）
  b.ellipse(39, by - 1 - raise, 4.5, 3.6, skin[2], (dx, dy) => (dy < -0.3 ? skin[3] : skin[2]));
  b.set(41, by - 2 - raise, "#1a1822"); // 退化的小眼
  if (raise) { b.ellipse(40, by + 1 - raise, 2, 1.2, throat); }
  // 背上的感光點
  for (const x of [22, 26, 30, 34]) b.set(x, by - 2 - (x % 4 === 0 ? 1 : 0), dot);
  const lights = [{ x: 26, y: by - 2, r: 1, c: [230, 240, 255] }, { x: 32, y: by - 2, r: 1, c: [230, 240, 255] }];
  if (raise) lights.push({ x: 40, y: by + 1 - raise, r: 3.5, c: [190, 200, 255] });
  return done(b, pose, 28, 20, lights);
}

// ---------------------------------------------------------------- 沉鐘守衛（頭肩高聳的重甲，鐘形頭盔，關節細紫光）
export function paintBellwarden(pose, pal = DC_PALETTES.bellwarden) {
  const { stone, iron, glow } = pal;
  const b = new PixelBuffer(46, 52);
  const t = pose.frame % 4;
  const sink = lit(pose) ? 3 : 0; // 預警：全身下沉
  const y = (v) => v + sink + (pose.moving ? [0, 1, 0, 1][t] : 0);
  // 粗短腿（短步拖行）
  for (const [x, ph] of [[17, 0], [29, 2]]) {
    const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0;
    b.rect(x - 4 + s, y(38), 8, 11 - sink, stone[1]);
    b.rect(x - 5 + s, 47, 10, 3, iron[1]);
  }
  // 黑紫石質軀幹＋暗鐵胸甲
  b.ellipse(23, y(31), 11, 10, stone[2], (dx, dy) => (dx < -0.5 ? stone[1] : stone[2]));
  poly(b, [[15, y(24)], [31, y(24)], [29, y(36)], [17, y(36)]], iron[2], (x, yy) => (yy < y(27) ? iron[3] : x < 19 ? iron[1] : iron[2]));
  // 寬肩甲與粗臂（攻擊抬臂）
  const armUp = pose.action === "windup" ? -5 : 0;
  for (const s of [-1, 1]) {
    b.ellipse(23 + s * 13, y(22), 7, 5, iron[2], (dx, dy) => (dy < -0.3 ? iron[3] : iron[1]));
    b.line(23 + s * 15, y(25), 23 + s * 16, y(36) + armUp, stone[1], 5);
    b.ellipse(23 + s * 16, y(38) + armUp, 4, 4, iron[1], (dx, dy) => (dy < -0.3 ? iron[2] : iron[1]));
    b.set(23 + s * 14, y(27), glow); b.set(23 + s * 15, y(28), glow); // 肩關節紫光
  }
  // 鐘形頭盔（高聳，蓋到肩膀）
  poly(b, [[18, y(22)], [28, y(22)], [27, y(12)], [25, y(6)], [21, y(6)], [19, y(12)]], iron[2], (x, yy) => (x < 21 ? iron[1] : yy < y(10) ? iron[3] : iron[2]));
  b.rect(17, y(21), 12, 2, iron[1]); // 鐘口
  b.rect(22, y(4), 2, 2, iron[1]); // 鐘鈕
  b.line(20, y(16), 26, y(16), glow, 1); // 觀察縫
  const lights = [{ x: 23, y: y(16), r: 2, c: [170, 110, 255] }, { x: 9, y: y(27), r: 1.5, c: [160, 100, 240] }, { x: 37, y: y(27), r: 1.5, c: [160, 100, 240] }];
  if (lit(pose)) lights.push({ x: 23, y: y(32), r: 9, c: [120, 70, 200] }); // 周身暗光聚集
  return done(b, pose, 23, 49, lights);
}

// ---------------------------------------------------------------- 洞燈司祭（首領：披風司祭，手持掛燈長杖，背後燈軛掛著紅綠紫金四燈）
function paintSeekerFigure(pose, pal, { ghost = false } = {}) {
  const { robe, brass, skin, eye } = pal;
  const W = 76, H = 90, cx = 38, base = 86;
  const b = new PixelBuffer(W, H);
  const t = pose.frame % 4;
  const raise = lit(pose) ? 1 : 0;
  const sway = pose.moving ? [0, 1, 0, -1][t] : [0, 0, 1, 1][t] * 0.5;
  const y = (v) => Math.round(v - raise * 2 + (pose.moving ? [0, -1, 0, -1][t] : 0));
  // 長袍下擺（拖地，邊緣碎成條）
  poly(b, [[cx - 14, y(44)], [cx + 14, y(44)], [cx + 21 + sway, base], [cx - 21 + sway, base]], robe[2], (x, yy) => {
    const u = (x - cx) / 21;
    if (yy > base - 3 && (x + t) % 4 === 0) return robe[0];
    return u < -0.45 ? robe[1] : u > 0.55 ? robe[3] : (x % 6 === 0 ? robe[1] : robe[2]);
  });
  b.line(cx - 21 + sway, base - 1, cx + 21 + sway, base - 1, brass[1], 1); // 銅邊
  // 上身與大披肩
  b.ellipse(cx, y(40), 15, 13, robe[2], (dx, dy) => (dx < -0.5 ? robe[1] : dy < -0.5 ? robe[3] : robe[2]));
  poly(b, [[cx - 20, y(32)], [cx + 20, y(32)], [cx + 15, y(48)], [cx - 15, y(48)]], robe[3], (x, yy) => (yy < y(35) ? robe[4] : x < cx - 8 ? robe[2] : robe[3]));
  b.line(cx - 15, y(48), cx + 15, y(48), brass[2], 1);
  for (let i = -2; i <= 2; i++) b.set(cx + i * 5, y(40), brass[i % 2 ? 1 : 2]); // 胸前銅扣
  // 燈軛（背後的弧形橫桿），掛紅綠紫金四燈
  b.line(cx - 22, y(24), cx + 22, y(24), brass[1], 2);
  b.line(cx - 22, y(24), cx - 24, y(30), brass[0], 1); b.line(cx + 22, y(24), cx + 24, y(30), brass[0], 1);
  const LAMPS = ghost ? [brass[2], brass[2], brass[2], brass[2]] : ["#e8503a", "#6ee07a", "#a46cf0", "#f2d070"];
  const lampX = [cx - 20, cx - 9, cx + 9, cx + 20];
  const swing = [0, 1, 0, -1][t];
  lampX.forEach((lx, i) => {
    const ly = y(30) + (i % 2) * 2;
    b.line(lx, y(24), lx + swing, ly - 2, brass[0], 1);
    b.rect(lx - 2 + swing, ly - 2, 5, 6, brass[1]);
    b.rect(lx - 1 + swing, ly - 1, 3, 4, LAMPS[i]);
    b.set(lx + swing, ly - 3, brass[3]);
  });
  // 兜帽（臉藏在陰影裡，只露一對燈色的眼）
  b.ellipse(cx, y(24), 9, 10, robe[3], (dx, dy) => (dx < -0.4 ? robe[2] : dy < -0.5 ? robe[4] : robe[3]));
  b.ellipse(cx, y(26), 5.5, 6, skin);
  b.line(cx - 4, y(14), cx, y(10), robe[3], 2); b.line(cx + 4, y(14), cx, y(10), robe[3], 2); // 尖帽頂
  b.set(cx - 2, y(26), eye); b.set(cx + 2, y(26), eye);
  // 長杖與大燈（施法時舉起）
  const lift = pose.action === "windup" ? -8 : pose.action === "charge" ? -4 : 0;
  const sx = cx + 24, top = y(14) + lift;
  b.line(sx, base - 2, sx, top, brass[0], 2);
  b.line(sx, top, sx + 5, top - 3, brass[1], 2); // 彎鉤
  b.line(sx + 5, top - 3, sx + 6, top + 2, brass[0], 1);
  b.rect(sx + 3, top + 2, 7, 9, brass[1]);
  b.rect(sx + 4, top + 3, 5, 7, ghost ? brass[2] : brass[3]);
  b.rect(sx + 3, top + 11, 7, 1, brass[0]);
  // 手（握杖）
  b.ellipse(sx - 1, y(46) + Math.round(lift * 0.5), 3, 3, robe[3]);
  const lights = ghost
    ? [{ x: cx - 2, y: y(26), r: 1.2, c: [220, 220, 255] }, { x: cx + 2, y: y(26), r: 1.2, c: [220, 220, 255] }]
    : [
      { x: sx + 6, y: top + 6, r: lit(pose) ? 9 : 6, c: [255, 220, 150] },
      { x: lampX[0], y: y(31), r: 3, c: [255, 90, 60] }, { x: lampX[1], y: y(33), r: 3, c: [110, 240, 120] },
      { x: lampX[2], y: y(31), r: 3, c: [170, 110, 255] }, { x: lampX[3], y: y(33), r: 3, c: [255, 220, 120] },
      { x: cx - 2, y: y(26), r: 1.5, c: [255, 240, 200] }, { x: cx + 2, y: y(26), r: 1.5, c: [255, 240, 200] },
    ];
  return { b, cx, base, lights };
}

export function paintLampseer(pose, pal = DC_PALETTES.lampseer) {
  const { b, cx, base, lights } = paintSeekerFigure(pose, pal);
  return done(b, pose, cx, base, lights);
}

// ---------------------------------------------------------------- 迴聲幻軀（司祭的煙影複製：同一剪影、去飽和、重影錯開、燈不亮）
export function paintEchoshade(pose, pal = DC_PALETTES.echoshade) {
  const { b, cx, base, lights } = paintSeekerFigure(pose, pal, { ghost: true });
  // 重影：把整張圖往左上錯開 2 像素，用更暗的顏色墊在後面
  const out = new PixelBuffer(b.w, b.h);
  for (let yy = 0; yy < b.h; yy++) for (let xx = 0; xx < b.w; xx++) {
    if (b.data[yy * b.w + xx] && xx - 2 >= 0 && yy - 1 >= 0) out.set(xx - 2, yy - 1, "#2a1c3a");
  }
  for (let i = 0; i < b.data.length; i++) if (b.data[i]) out.data[i] = b.data[i];
  return done(out, pose, cx, base, lights);
}
