// 寂鐘原敵人、首領與衍生物的程式像素圖（原創）。外觀依規格包 portable/art/DESPAIR_ENEMY_ART.md、BOSS_BATCH8_ART.md、SPECIAL_ENEMY_ART.md 的剪影與材質描述。
// 每個 paintXxx(pose) 回傳 { buf, ax, ay, lights }：ax/ay＝腳底（飛行者＝投影下方地面點）錨點，lights＝發光點（draw_world 疊在發光層）。
// pose：{ action: idle|windup|charge|dash, moving, hover, frame 0–3, facingLeft }（見 render/draw_world.js enemyPose）。
// 呼叫者：zone_despair.js（painters 表）→ draw_world.js 的 PAINTERS；素材綁定在 content/batches/zone_despair.js。

import { PixelBuffer, hash2 } from "../pixel.js";

const OUTLINE = "#0d0b12";
const bob = (pose, amp = 1) => (pose.moving ? [0, -amp, 0, amp][pose.frame % 4] : [0, 0, -amp, -amp][pose.frame % 4]);
const done = (b, pose, ax, ay, extra = {}) => { b.outline(OUTLINE); return { buf: pose.facingLeft ? b.flipped() : b, ax, ay, ...extra }; };
/** 由左上打光的明暗（dx, dy ∈ [-1, 1]）：回傳 0 暗 … 3 亮。 */
const tone = (dx, dy, n = 0) => { const l = -dx * 0.45 - dy * 0.85 + n; return l > 0.7 ? 3 : l > 0.15 ? 2 : l > -0.45 ? 1 : 0; };
const lit = (pose) => pose.action === "windup" || pose.action === "charge";

// ---------------------------------------------------------------- 裂隙穿行獸：低伏窄長，前肢長、後軀收束，背上兩道錯位板狀突起
const DISPLACER = { skin: ["#15121d", "#231d30", "#352c47", "#4d4064"], bone: ["#4a4852", "#6e6b78", "#9a97a4", "#c4c1cc"], eye: "#c8f6ff" };
export function paintDisplacer(pose) {
  const { skin, bone, eye } = DISPLACER;
  const b = new PixelBuffer(44, 26);
  const t = pose.frame % 4;
  const low = pose.action === "windup" ? 2 : 0, stretch = pose.action === "dash" ? 5 : 0;
  const y0 = 13 + low + (pose.moving ? [0, 1, 0, 1][t] : 0);
  // 後腿（短、收在身下）
  for (const [x, ph] of [[12, 0], [16, 2]]) { const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0; b.line(x, y0 + 2, x - 2 + s, 23, skin[1], 2); }
  // 軀幹：前寬後窄的長橢圓
  b.ellipse(20 + stretch / 2, y0, 12 + stretch, 4.5, skin[2], (dx, dy) => skin[Math.min(3, tone(dx, dy, dx > 0.3 ? 0.2 : 0))]);
  b.ellipse(10, y0 + 1, 5, 3, skin[1]); // 收束的後軀
  // 長前肢（向前伸、抓地）
  const reach = pose.action === "windup" ? 3 : pose.action === "dash" ? 6 : [0, 2, 0, -1][t] * (pose.moving ? 1 : 0);
  for (const [k, c] of [[0, skin[1]], [3, skin[2]]]) {
    b.line(27 + stretch, y0 + 1, 33 + reach + k + stretch, y0 + 6, c, 2);
    b.line(33 + reach + k + stretch, y0 + 6, 35 + reach + k + stretch, 24, c, 1);
    b.set(36 + reach + k + stretch, 24, bone[3]); // 爪尖
  }
  // 背上兩道錯位的骨質脊板
  for (const [x, h, off] of [[14, 6, 0], [21, 8, 1]]) {
    const sh = t % 2 === 0 ? off : -off; // 待機時錯動
    for (let i = 0; i < h; i++) { b.set(x + sh + i * 0.5, y0 - 4 - i, bone[1 + (i > h / 2 ? 1 : 0)]); b.set(x + sh + 1 + i * 0.5, y0 - 4 - i, bone[i > h - 2 ? 3 : 2]); }
    b.line(x + sh - 1, y0 - 4, x + sh + h * 0.5 + 2, y0 - 4, bone[0], 1);
  }
  // 頭：楔形，冷青白眼點
  const hx = 32 + stretch;
  b.ellipse(hx, y0 - 1, 4, 3, skin[2], (dx, dy) => skin[tone(dx, dy) > 1 ? 3 : 2]);
  b.set(hx + 2, y0 - 2, eye); b.set(hx + 3, y0 - 1, eye);
  return done(b, pose, 20, 24, { lights: [{ x: hx + 2, y: y0 - 2, r: 2, c: [190, 245, 255] }] });
}

// ---------------------------------------------------------------- 躍棘甲蟲：圓拱背甲、長而折曲的後足、楔形小頭
const BUG = { shell: ["#141317", "#25232b", "#3b3843", "#5a5562", "#7d7685"], joint: ["#4a3018", "#7a5228", "#a8743a"], sheen: "#b04a72" };
export function paintDreadBug(pose) {
  const { shell, joint, sheen } = BUG;
  const b = new PixelBuffer(38, 32);
  const t = pose.frame % 4;
  const crouch = pose.action === "windup" ? 3 : 0, air = pose.action === "dash";
  const y0 = 16 + crouch + (pose.moving ? [0, 1, 0, 1][t] : 0);
  // 長後足（蓄力時往前折、跳時伸直）
  const fold = pose.action === "windup" ? 4 : air ? -5 : 0;
  for (const [hx, ph, c] of [[11, 0, joint[0]], [14, 2, joint[1]]]) {
    const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0;
    const kx = hx - 5 + fold, ky = y0 - 6 - (air ? 0 : 2);
    b.line(hx, y0 + 1, kx + s, ky, c, 2); // 大腿往上折
    b.line(kx + s, ky, kx - 2 + s - fold, air ? 29 : 28, c, 1); // 小腿
    b.set(kx + s, ky, joint[2]);
  }
  // 前足（短）
  for (const [x, ph] of [[24, 1], [27, 3]]) { const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0; b.line(x, y0 + 3, x + 2 + s, 28, joint[1], 1); }
  // 圓拱背甲
  b.ellipse(19, y0, 10, 8, shell[2], (dx, dy) => {
    const n = (hash2(Math.floor(dx * 5), Math.floor(dy * 5), 3) - 0.5) * 0.3;
    return shell[1 + tone(dx, dy, n)];
  });
  b.line(19, y0 - 8, 19, y0 + 6, shell[0], 1); // 背縫
  for (let i = -6; i <= 2; i += 2) b.set(20, y0 + i, sheen); // 縫上的紫紅反光
  b.ellipse(14, y0 + 5, 7, 2, shell[1]); // 腹下陰影
  // 楔形小頭
  b.ellipse(30, y0 + 2, 3.5, 3, shell[2], (dx, dy) => shell[2 + (tone(dx, dy) > 1 ? 1 : 0)]);
  b.line(33, y0 + 2, 35, y0 + 1, shell[3], 1);
  b.set(31, y0 + 1, "#ffcf9a");
  return done(b, pose, 19, 29, { lights: [{ x: 31, y: y0 + 1, r: 1.5, c: [255, 190, 140] }, { x: 20, y: y0 - 3, r: lit(pose) ? 3 : 1.5, c: [200, 80, 130] }] });
}

// ---------------------------------------------------------------- 灰針翅獸：懸空小蟲，細腰、長口器、四片不對稱的半透明翼
const FLY = { shell: ["#0f1712", "#1d2a20", "#2e4232", "#46604a"], belly: ["#6a6a28", "#9e9a40", "#cfca6a"], wing: "#8a98b8", edge: "#a294e0" };
export function paintFly(pose) {
  const { shell, belly, wing, edge } = FLY;
  const b = new PixelBuffer(34, 40);
  const t = pose.frame % 4;
  const y0 = 14 + [0, -1, 0, 1][t]; // 懸停上下
  // 四片翼（快速明暗交替；從胸部往後上方斜伸，兩大兩小、左右不對稱）
  const flap = [0, 3, 1, 4][t];
  const wings = [[-2.3, 11, 4.2 + flap * 0.35], [-1.7, 9, 3.6 + flap * 0.3], [-2.9, 7, 2.8], [-1.2, 6, 2.4]];
  for (const [ang, len, h] of wings) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const cx = 18 + ca * len * 0.55, cy = y0 - 2 + sa * len * 0.55;
    for (let yy = -len; yy <= len; yy++) for (let xx = -len; xx <= len; xx++) {
      const u = (xx * ca + yy * sa) / (len / 2), v = (-xx * sa + yy * ca) / h; // 沿翼長／翼寬
      const q = u * u + v * v;
      if (q > 1) continue;
      b.set(cx + xx, cy + yy, q > 0.68 ? edge : wing, q > 0.68 ? 220 : t % 2 ? 110 : 150);
    }
  }
  // 腹部（病黃節）：蓄力射毒時膨脹
  const swell = pose.action === "windup" ? 1.5 : 0;
  b.ellipse(10, y0 + 3, 5 + swell, 3.5 + swell, belly[1], (dx, dy) => (Math.floor((dx + 1) * 3) % 2 ? belly[tone(dx, dy) > 1 ? 2 : 1] : belly[0]));
  b.line(14, y0 + 2, 17, y0 + 1, shell[1], 1); // 細腰
  // 胸與頭
  b.ellipse(19, y0, 3.5, 3, shell[2], (dx, dy) => shell[1 + tone(dx, dy)]);
  b.ellipse(23, y0 - 1, 2.5, 2.2, shell[2], (dx, dy) => shell[2 + (tone(dx, dy) > 1 ? 1 : 0)]);
  // 長口器（麻痺射擊前聚光）
  const glow = pose.action === "charge";
  b.line(25, y0, 31, y0 + 3, glow ? "#e8f0ff" : shell[3], 1);
  b.set(24, y0 - 2, "#d8ffa0");
  // 細腳
  for (const x of [17, 19, 21]) b.line(x, y0 + 2, x - 1 + (t % 2), y0 + 6, shell[1], 1);
  return done(b, pose, 16, 38, { lights: [{ x: 24, y: y0 - 2, r: 1.5, c: [210, 255, 150] }, ...(glow ? [{ x: 31, y: y0 + 3, r: 3, c: [220, 230, 255] }] : []), ...(pose.action === "windup" ? [{ x: 10, y: y0 + 3, r: 3, c: [210, 220, 90] }] : [])] });
}

// ---------------------------------------------------------------- 裂囊奔鼠：矮圓背、尖鼻長尾，背上不規則裂縫透出橘紅光；尾尖像燒熔的引線
const RAT = { fur: ["#251f1b", "#3b322b", "#574a3e", "#76675a"], crack: "#120c0a", glow: ["#ff6a2a", "#ffa04a", "#ffd890"] };
export function paintRat(pose) {
  const { fur, crack, glow } = RAT;
  const b = new PixelBuffer(32, 20);
  const t = pose.frame % 4;
  const dash = pose.action === "dash", wind = pose.action === "windup";
  const y0 = 11 + (wind ? 1 : 0) + (pose.moving ? [0, -1, 0, 0][t] : 0);
  // 長尾（蓄力時繃直）
  const sway = wind ? 0 : [0, 1, 0, -1][t];
  b.line(9, y0 + 1, 3, y0 - 2 + sway, fur[1], 1); b.line(3, y0 - 2 + sway, 1, y0 - 4 + sway * 2, fur[1], 1);
  b.set(1, y0 - 5 + sway * 2, glow[1]); b.set(0, y0 - 5 + sway * 2, glow[2]); // 引線尾尖
  // 四足（快速碎步）
  for (const [x, ph] of [[11, 0], [13, 2], [19, 1], [21, 3]]) { const s = pose.moving || dash ? [0, 1, 0, -1][(t + ph) % 4] : 0; b.line(x, y0 + 3, x + s, 17, fur[0], 1); }
  // 圓背軀幹（衝刺時拉成尖銳水平剪影）
  b.ellipse(16 + (dash ? 1 : 0), y0, dash ? 9 : 7, dash ? 3 : 4.5, fur[2], (dx, dy) => fur[Math.min(3, tone(dx, dy, (hash2(Math.floor(dx * 6), Math.floor(dy * 4), 7) - 0.5) * 0.4))]);
  // 背上裂縫與內光
  for (const [x, y, len] of [[13, y0 - 3, 3], [17, y0 - 4, 4], [20, y0 - 2, 2]]) { b.line(x, y, x + len * 0.6, y + 1, crack, 1); b.set(x + 1, y + 1, glow[0]); }
  // 尖鼻頭
  const hx = dash ? 26 : 23;
  b.ellipse(hx, y0 + 1, 3, 2.5, fur[2], (dx, dy) => fur[2 + (tone(dx, dy) > 1 ? 1 : 0)]);
  b.line(hx + 2, y0 + 1, hx + 4, y0 + 2, fur[3], 1); b.set(hx + 4, y0 + 2, "#d8a0a0");
  b.set(hx, y0, "#ffc070"); b.set(hx - 1, y0 - 2, fur[3]); // 眼、耳
  const k = wind ? 1 : 0.6;
  return done(b, pose, 16, 18, { lights: [{ x: 17, y: y0 - 3, r: 2.5 * k + 1, c: [255, 120, 50] }, { x: 1, y: y0 - 5, r: 1.5, c: [255, 170, 80] }] });
}

// ---------------------------------------------------------------- 囊砲重獸：寬底重心、背負圓筒炮囊（炮口朝上偏前），不對稱裝甲片、熔岩橘核心
const ART = { iron: ["#18191e", "#26272e", "#3a3c46", "#585c68", "#80858f"], joint: "#0f0f13", core: ["#a0401a", "#ff7a28", "#ffc070", "#fff0c8"] };
export function paintArtillery(pose) {
  const { iron, joint, core } = ART;
  const b = new PixelBuffer(56, 54);
  const t = pose.frame % 4;
  const raise = pose.action === "windup" ? 5 : 0, aim = pose.action === "charge" ? 4 : 0;
  const y0 = 34 + (pose.moving ? [0, 1, 0, 1][t] : 0);
  // 粗短後腿
  for (const [x, ph] of [[14, 0], [22, 2]]) { const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0; b.rect(x - 3 + s, y0 + 2, 6, 14 - (y0 - 34), iron[1]); b.rect(x - 4 + s, 49, 8, 3, iron[2]); }
  // 厚實軀幹
  b.ellipse(24, y0, 17, 11, iron[2], (dx, dy) => iron[1 + tone(dx, dy, (hash2(Math.floor(dx * 4), Math.floor(dy * 3), 5) - 0.5) * 0.3)]);
  // 不對稱側甲片
  b.rect(10, y0 - 6, 9, 9, iron[3]); b.rect(10, y0 - 6, 9, 1, iron[4]); b.line(10, y0 + 3, 18, y0 + 3, joint, 1);
  b.rect(27, y0 - 2, 6, 7, iron[3]);
  // 背上的炮囊（圓筒，炮口朝上偏前；蓄力時抬高）
  const mx = 30 + aim / 2, my = 8 - aim;
  b.line(18, y0 - 8, mx, my + 6, iron[3], 9);
  b.line(19, y0 - 9, mx + 1, my + 5, iron[4], 2);
  b.ellipse(mx + 1, my + 3, 5, 3.5, iron[1]);
  b.ellipse(mx + 1, my + 3, 3, 2, joint); // 炮口
  for (let i = 0; i < 3; i++) b.line(19 + i * 4, y0 - 9 - i * 6, 23 + i * 4, y0 - 6 - i * 6, iron[1], 1); // 箍環
  // 核心光（胸口）
  const c = lit(pose) ? core[2] : core[1];
  b.ellipse(26, y0 + 1, 3.5, 3, c, (dx, dy) => (dx * dx + dy * dy < 0.3 ? core[3] : c));
  // 前肢（近身重擊時抬起）
  b.line(36, y0 - 1, 41, y0 + 6 - raise * 2, iron[2], 5);
  b.line(41, y0 + 6 - raise * 2, 43, 51 - raise * 3, iron[2], 4);
  b.rect(40, 50 - raise * 3, 7, 3, iron[3]);
  // 小頭
  b.ellipse(40, y0 - 5, 5, 4, iron[2], (dx, dy) => iron[2 + (tone(dx, dy) > 1 ? 1 : 0)]);
  b.set(42, y0 - 6, core[2]);
  return done(b, pose, 24, 51, { lights: [{ x: 26, y: y0 + 1, r: lit(pose) ? 6 : 3.5, c: [255, 140, 60] }, { x: mx + 1, y: my + 3, r: aim ? 4 : 1.5, c: [255, 170, 80] }] });
}

// ---------------------------------------------------------------- 裂巢孵化器：固定的橢圓石巢，外殼裂成上下兩瓣，中間一條狹長空隙透出橙紅光
const NEST = { stone: ["#140f0e", "#241a18", "#3a2a24", "#563e32", "#76584a"], vein: "#8a5a2a", glow: ["#ff6a30", "#ffb070"] };
export function paintSpawner(pose) {
  const { stone, vein, glow } = NEST;
  const b = new PixelBuffer(52, 40);
  const t = pose.frame % 4;
  const open = [1, 2, 2, 1][t] + (lit(pose) ? 2 : 0); // 生成時殼瓣張開
  // 下瓣
  b.ellipse(26, 26, 22, 10, stone[2], (dx, dy) => stone[1 + tone(dx, dy, (hash2(Math.floor(dx * 6), Math.floor(dy * 4), 11) - 0.5) * 0.4)]);
  // 上瓣（往上抬起 open 像素）
  b.ellipse(26, 18 - open, 19, 9, stone[3], (dx, dy) => (dy > 0.55 ? stone[1] : stone[Math.min(4, 1 + tone(dx, dy, (hash2(Math.floor(dx * 5), Math.floor(dy * 5), 12) - 0.5) * 0.4))]));
  // 中間的狹長空隙與內光
  for (let x = 9; x <= 43; x++) {
    const k = 1 - Math.abs(x - 26) / 17;
    const yy = 23 - open + Math.round(Math.sin(x * 0.7) * 0.6);
    for (let j = 0; j < 1 + Math.round(open * k); j++) b.set(x, yy + j, k > 0.5 ? glow[1] : glow[0]);
  }
  // 暗赭色脈絡
  for (let i = 0; i < 7; i++) { const x = 10 + i * 5 + Math.floor(hash2(i, 3) * 3); b.line(x, 28, x + 2, 33, vein, 1); b.line(x + 1, 13 - open, x - 1, 17 - open, vein, 1); }
  return done(b, pose, 26, 35, { lights: [{ x: 26, y: 23 - open, r: 5 + open, c: [255, 120, 60] }] });
}

// ---------------------------------------------------------------- 碎輪石柱：低矮圓柱，側面粗大的螺旋脊線、磨平的頂面；冷灰玄武岩＋深紫縫隙
const BASALT = ["#1c1b24", "#2c2b36", "#43424f", "#5f5e6c", "#8a8996", "#b8b6c4"], SEAM = "#3a2450";
export function paintPillar(pose) {
  const b = new PixelBuffer(32, 46);
  const x0 = 4, w = 24, top = 6, h = 32;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x - w / 2) / (w / 2);
    const ridge = ((x * 0.55 + y * 0.9) % 7) < 1.4; // 螺旋脊線
    let c = dx < -0.55 ? BASALT[2] : dx < 0.1 ? BASALT[3] : dx < 0.6 ? BASALT[2] : BASALT[1];
    if (ridge) c = dx < 0 ? BASALT[4] : BASALT[3];
    if (((x * 0.55 + y * 0.9) % 7) > 6.3) c = SEAM;
    b.set(x0 + x, top + 4 + y, c);
  }
  b.ellipse(x0 + w / 2, top + 4, w / 2, 4, BASALT[4], (dx, dy) => (dx * dx + dy * dy < 0.4 ? BASALT[5] : BASALT[4])); // 磨平的頂面
  b.ellipse(x0 + w / 2, top + 4 + h, w / 2, 3, BASALT[1]);
  if (pose.action === "windup") for (let i = 0; i < 4; i++) b.line(x0 + 4 + i * 5, top + 8, x0 + 6 + i * 5, top + 18, "#d3ae9d", 1); // 預警裂紋
  return done(b, pose, 16, 42);
}

// ---------------------------------------------------------------- 裂隙蛋殼：地面上的定點蛋體，先亮起裂紋、再爆裂（不是飛行投射物）
export function paintEgg(pose) {
  const b = new PixelBuffer(18, 20);
  const hot = pose.action === "windup";
  b.ellipse(9, 11, 6, 7.5, DISPLACER.skin[2], (dx, dy) => DISPLACER.skin[Math.min(3, tone(dx, dy) + 0)]);
  const crack = hot ? "#c8f6ff" : DISPLACER.bone[1];
  b.line(6, 5, 8, 10, crack, 1); b.line(8, 10, 6, 15, crack, 1); b.line(8, 10, 12, 12, crack, 1); b.line(11, 6, 12, 12, crack, 1);
  return done(b, pose, 9, 18, { lights: hot ? [{ x: 9, y: 10, r: 5, c: [170, 235, 255] }] : [] });
}

// ---------------------------------------------------------------- 裂冠地龍（首領）：巨型多首龍形，低伏長軀盤繞；深灰岩甲、赭紫裂紋、腹與關節暗紅內光
const AZ = { rock: ["#141219", "#1f1c26", "#2e2a37", "#433d4e", "#5e566a", "#827789"], crack: ["#4e2a40", "#8a4a5a", "#c07a6a"], ember: ["#7a1a1a", "#d0402a", "#ff9a5a", "#ffe0b0"], crown: ["#6a5a4a", "#a8907a", "#d3ae9d"] };
/**
 * 104×84，錨點 (52, 76)。動作：待機（多首各自小幅探動）、windup（多首同步壓低）、charge（多首昂起聚力）、dash（蜷身成岩球，翻滾）。
 */
export function paintAzurak(pose) {
  const { rock, crack, ember, crown } = AZ;
  const b = new PixelBuffer(104, 84);
  const t = pose.frame % 4;
  const cx = 52, base = 74;
  if (pose.action === "dash") return paintAzurakBall(b, pose, t);
  const low = pose.action === "windup" ? 6 : 0, high = pose.action === "charge" ? -7 : 0;
  // 盤繞的長軀（後層：尾段）
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.95 + i * 0.13), r = 34 - i * 1.6;
    const x = cx + Math.cos(a) * r, y = base - 12 + Math.sin(a) * r * 0.32;
    b.ellipse(x, y, 9 - i * 0.6, 6 - i * 0.35, rock[2], (dx, dy) => rock[1 + tone(dx, dy)]);
  }
  // 主軀幹（前層，低伏寬大）
  b.ellipse(cx, base - 14, 40, 15, rock[3], (dx, dy) => {
    const n = (hash2(Math.floor(dx * 9), Math.floor(dy * 6), 21) - 0.5) * 0.35;
    const plate = Math.abs(Math.sin(dx * 11 + dy * 3)) < 0.07;
    return plate ? rock[0] : rock[Math.min(5, 1 + tone(dx, dy, n) + (dy < -0.5 ? 1 : 0))];
  });
  // 腹部暗紅內光的裂紋
  for (let i = 0; i < 9; i++) {
    const x = cx - 30 + i * 7.5 + hash2(i, 4) * 3, y = base - 8 + Math.sin(i) * 2;
    b.line(x, y, x + 3, y + 3, ember[0], 1);
    b.set(x + 1, y + 1, lit(pose) ? ember[2] : ember[1]);
  }
  // 赭紫裂紋（背甲）
  for (let i = 0; i < 7; i++) { const x = cx - 26 + i * 9, y = base - 24 + hash2(i, 8) * 4; b.line(x, y, x + 4, y + 5, crack[1], 1); b.set(x + 2, y + 2, crack[2]); }
  // 足（粗短、接地點清楚）
  for (const [x, ph] of [[cx - 28, 0], [cx - 10, 2], [cx + 12, 1], [cx + 30, 3]]) {
    const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0;
    b.rect(x - 4, base - 6, 8, 7, rock[2]);
    b.rect(x - 5 + s, base, 10, 3, rock[3]);
    b.set(x - 4 + s, base + 2, crown[1]); b.set(x + 3 + s, base + 2, crown[1]); // 爪
  }
  // 多首：四個不同輪廓的頭頸（左低、中冠首、右兩支），各自探動
  const heads = [
    { nx: cx - 22, ny: base - 22, hx: cx - 36, hy: base - 40, r: 6, ph: 0, horn: 0 },
    { nx: cx - 6, ny: base - 26, hx: cx - 10, hy: base - 58, r: 7.5, ph: 1, horn: 2 }, // 冠首（裂冠）
    { nx: cx + 10, ny: base - 25, hx: cx + 20, hy: base - 52, r: 6.5, ph: 2, horn: 1 },
    { nx: cx + 26, ny: base - 20, hx: cx + 40, hy: base - 36, r: 5.5, ph: 3, horn: 0 },
  ];
  const eyes = [];
  for (const hd of heads) {
    const sway = [0, 1, 0, -1][(t + hd.ph) % 4];
    const hx = hd.hx + sway, hy = hd.hy + low * (hd.horn === 2 ? 1.6 : 1.2) + high * (hd.horn === 2 ? 1.4 : 1) + (sway ? 1 : 0);
    // 頸（由粗到細的一串節）
    for (let k = 0; k <= 6; k++) {
      const u = k / 6, x = hd.nx + (hx - hd.nx) * u + Math.sin(u * Math.PI) * 4 * (hd.hx < cx ? -1 : 1), y = hd.ny + (hy - hd.ny) * u;
      const rr = 6 - u * 2.5;
      b.ellipse(x, y, rr, rr * 0.8, rock[3], (dx, dy) => rock[1 + Math.min(3, tone(dx, dy) + (k % 2))]);
    }
    // 頭（楔形，朝前）
    b.ellipse(hx, hy, hd.r, hd.r * 0.72, rock[3], (dx, dy) => rock[Math.min(5, 2 + tone(dx, dy))]);
    b.line(hx + hd.r * 0.4, hy + 1, hx + hd.r + 3, hy + 2, rock[2], 3); // 吻
    b.line(hx + 1, hy + hd.r * 0.5, hx + hd.r + 2, hy + hd.r * 0.5 + 1, rock[1], 1); // 下顎縫
    // 冠角：破裂的冠（冠首最大）
    if (hd.horn) {
      for (let k = -1; k <= 1; k++) {
        const len = 5 + hd.horn * 3 - Math.abs(k) * 2;
        b.line(hx + k * 3, hy - hd.r * 0.6, hx + k * 4 - 1, hy - hd.r * 0.6 - len, crown[1], 2);
        b.set(hx + k * 4 - 1, hy - hd.r * 0.6 - len, crown[2]);
      }
      if (hd.horn === 2) b.line(hx - 4, hy - hd.r * 0.6 - 4, hx - 1, hy - hd.r * 0.6 - 2, OUTLINE, 1); // 冠上的裂口
    }
    const ex = Math.round(hx + hd.r * 0.35), ey = Math.round(hy - hd.r * 0.2);
    b.set(ex, ey, ember[3]); b.set(ex + 1, ey, ember[2]);
    eyes.push({ x: ex, y: ey, r: lit(pose) ? 3 : 2, c: [255, 120, 70] });
  }
  return done(b, pose, cx, base + 2, { lights: [...eyes, { x: cx, y: base - 6, r: lit(pose) ? 9 : 5, c: [220, 70, 40] }] });
}

/** 翻滾：岩甲排成清楚的環狀剪影（岩球），影格轉動甲片紋路。錨點在球心，半徑約等於滾動判定（3 格＝48 像素）。 */
function paintAzurakBall(_unused, pose, t) {
  const { rock, crack, ember } = AZ;
  const b = new PixelBuffer(98, 98);
  const cx = 49, cy = 49, R = 45;
  const rot = t * 0.4;
  b.ellipse(cx, cy, R, R, rock[3], (dx, dy) => {
    const a = Math.atan2(dy, dx) + rot, d = Math.hypot(dx, dy);
    const plate = Math.abs(Math.sin(a * 6)) < 0.12 || Math.abs(d - 0.62) < 0.04;
    if (plate) return rock[0];
    return rock[Math.min(5, 1 + tone(dx, dy, (hash2(Math.floor(a * 3), Math.floor(d * 4), 5) - 0.5) * 0.3))];
  });
  // 收攏的頭與尾（甲片間的赭紫縫）
  for (let i = 0; i < 6; i++) {
    const a = rot + (i / 6) * Math.PI * 2;
    b.line(cx + Math.cos(a) * R * 0.3, cy + Math.sin(a) * R * 0.3, cx + Math.cos(a) * R * 0.9, cy + Math.sin(a) * R * 0.9, crack[1], 1);
  }
  b.ellipse(cx, cy, 8, 8, ember[1], (dx, dy) => (dx * dx + dy * dy < 0.35 ? ember[2] : ember[1]));
  return done(b, pose, cx, cy, { lights: [{ x: cx, y: cy, r: 9, c: [230, 90, 50] }] });
}
