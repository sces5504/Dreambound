// 霜燧峰敵人與首領的新風格繪製器（外觀翻新，樣板 A）：冰棱舞者、遊離晶簇、裂牙斧客、霜徑獵手、北境鐵誓、凜冬獵王（首領）。
// 造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。簽名：(pose) => { buf, ax, ay, top, lights }；動畫欄位 state／t／cycle／move 由 src/render/enemy_anim.js 算。
// 呼叫者：zone_snowmountain.js（painters 表與新風格登記 styled）→ sprite_registry.js；素材綁定在 content/batches/zone_snowmountain.js。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, lerp, by, zig, aim, finishSprite, DARK } from "../sprites/style_kit.js";
import { curve, beastLegs, bipedLegs, arm, spike, blade, hover } from "../sprites/creature_kit.js";

const FROST = [150, 225, 255]; // 冰光的顏色（發光層）

// ───────────────────────── 冰棱舞者 ─────────────────────────
// 浮空的冰元素：中央是較暗的晶核，兩側長而彎的冰爪圍成近圓的框，上方幾片尖冰角展開；沒有腿，靠懸浮與碎晶辨識。
const RD = { ice: "#e2f2f8", blue: "#9fd2ea", core: "#2f3476", seam: "#6a58b8" };

/** 招式 → 動作樣式：iceBreaker＝整個往上提、彎爪舉高再往下砸；其餘＝彎爪收攏再往外展開。 */
const RIMEDANCER_MOVES = { iceBreaker: "break" };

/** 浮空；含冰角高約 44 像素。 */
export function paintRimedancer(pose) {
  const s = new Sheet(84, 78), m = motion(pose), sw = m.swing, brk = pose.move === "break";
  const cx = 42, gy = 70, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const cy = gy - 23 + hover(m, 1.5) - Math.round(m.flinch * 2) + (brk ? Math.round(struck * 4 - wound * 4) : 0);
  const open = brk ? 0.2 : by(sw, m.breathe * 0.25, -0.9, 1); // 兩側彎爪的張合：-1 收攏、+1 張開
  const lift = brk ? by(sw, 0, -7, 5) : 0; // 彎爪舉高／砸下
  for (const [lx, len] of [[-0.8, 9], [-0.42, 12], [0, 13], [0.42, 12], [0.8, 9]]) spike(s, cx + lx * 5, cy - 7, lx, -Math.sqrt(1 - lx * lx), len, 2.3, RD.blue, lx < 0 ? 0.2 : 0); // 上方展開的尖冰角
  for (const sg of [-1, 1]) { // 兩側的彎爪：從肩往外彎一圈、爪尖收回下方
    const out = 13 + open * 5, tip = [cx + sg * (4 + open * 8), cy + 14 + lift];
    curve(s, [[cx + sg * 4, cy - 8], [cx + sg * out, cy - 3 + lift * 0.4], [cx + sg * (out + 1), cy + 6 + lift * 0.8], tip], 4.6, 1, RD.ice, sg < 0 ? 0.1 : -0.15);
    s.stroke(cx + sg * (out - 1), cy - 1 + lift * 0.4, cx + sg * out, cy + 5 + lift * 0.8, RD.seam); // 爪上的深紫晶縫
    if (sw !== 0) s.light(tip[0], tip[1], 1.5 + Math.abs(sw) * 2.5, FROST);
  }
  s.poly([[cx, cy - 7], [cx + 5, cy], [cx, cy + 8], [cx - 5, cy]], RD.core, 0.1); // 中央的暗晶核
  s.stroke(cx - 2, cy - 1, cx + 2, cy + 2, RD.seam); s.px(cx - 1, cy - 2, RD.blue);
  s.light(cx, cy, 3 + wound * 2.5, [130, 150, 255]);
  const drift = ((pose.cycle ?? 0) % 8) / 8; // 身體下方飄落的碎晶
  for (const [ox, ph] of [[-5, 0], [3, 0.4], [-1, 0.7]]) { const k = (drift + ph) % 1; s.px(cx + ox, cy + 16 + Math.round(k * 9), k < 0.5 ? RD.ice : RD.blue); }
  return finishSprite(s, cx, gy, 44, pose.facingLeft);
}

// ───────────────────────── 遊離晶簇 ─────────────────────────
// 幾片細長的冰晶圍成一小簇浮在半空：大晶片上下錯落、片與片之間留空隙、藍白色的銳利切角。沒有臉。
const DS = { ice: "#dff0f8", blue: "#8fc4e6", deep: "#3f6fae" };
const SHARDS = [[9, 2.6, -5, -8], [7, 2.2, 3, 6], [6, 2, -1, 0], [8, 2.4, 5, -5], [5, 1.8, -3, 9]]; // 每片：半長、半寬、上下錯開、傾斜（度）

/** 動作：待機各片小幅公轉；蓄勢時轉成水平、排成一束對準前方，出手整束往前送；被打到短暫散開。浮空，高約 30 像素。 */
export function paintDriftshard(pose) {
  const s = new Sheet(68, 66), m = motion(pose), sw = m.swing;
  const cx = 32, gy = 58, wound = Math.max(0, -sw), struck = Math.max(0, sw), line = Math.min(1, wound + struck); // line：排成一束的程度
  const cy = gy - 16 + hover(m, 1.5), spin = ((pose.cycle ?? 0) / 16) * Math.PI * 2, burst = 1 + m.flinch * 0.8;
  const list = SHARDS.map(([len, w, off, tilt], i) => {
    const a = spin + (i * Math.PI * 2) / 5;
    const x = lerp(cx + Math.cos(a) * 8 * burst, cx + 6 - len + struck * 6, line), y = lerp(cy + Math.sin(a) * 3 * burst + off, cy + (i - 2) * 3, line);
    return { x, y, len, w, ang: lerp(90 + tilt, 0, line), back: Math.sin(a) < 0 && line < 0.5 };
  });
  for (const pass of [true, false]) for (const sh of list) { // 後面的幾片先畫（暗一點）
    if (sh.back !== pass) continue;
    const [ux, uy] = aim(sh.ang), nx = -uy, ny = ux, mx = sh.x - ux * sh.len * 0.3, my = sh.y - uy * sh.len * 0.3;
    s.poly([[sh.x - ux * sh.len, sh.y - uy * sh.len], [mx + nx * sh.w, my + ny * sh.w], [sh.x + ux * sh.len, sh.y + uy * sh.len], [mx - nx * sh.w, my - ny * sh.w]], pass ? DS.blue : DS.ice, pass ? -0.2 : 0.1);
    s.stroke(sh.x - ux * sh.len * 0.6, sh.y - uy * sh.len * 0.6, sh.x + ux * sh.len * 0.5, sh.y + uy * sh.len * 0.5, DS.deep); // 透明的深藍切面
  }
  s.light(cx + struck * 6, cy, 2.5 + line * 3, FROST);
  return finishSprite(s, cx, gy, 31, pose.facingLeft);
}

// ───────────────────────── 裂牙斧客 ─────────────────────────
// 駝背的小型獸人／食腐怪：長臂與爪、短腿、深紅褐的皮膚、頭背有灰白的毛與骨甲；手持長柄大斧，斧刃寬而粗糙。瘦、動物化。
const NA = { skin: "#74322a", dark: "#4a1f1c", fur: "#c9c7c2", bone: "#dcd6c6", iron: "#2c2e36", edge: "#8d95a3", wood: "#5a4636", eye: "#ffd27a" };

/** 招式 → 動作樣式：throw＝斧頭拉到身後再往前甩出去（出手後手上沒有斧）；jump＝斧舉過頭、縮腿騰空；其餘＝單側肩拉起斧柄再劈下。 */
const NOTCHAXE_MOVES = { throw: "throw", jump: "jump" };

/** 圖面向右（側面）。站著高約 30 像素（駝背）。 */
export function paintNotchaxe(pose) {
  const s = new Sheet(88, 72), m = motion(pose), sw = m.swing, kind = pose.move;
  const gy = 60, wound = Math.max(0, -sw), struck = Math.max(0, sw), jump = kind === "jump";
  const bx = 38 + (jump ? 0 : struck * 2 - wound * 1.5), dy = Math.round(-m.bob + m.flinch) + (m.walk ? 0 : m.breathe * 0.4);
  const hip = [bx - 4, gy - 11 + dy], sh = [bx + 4, gy - 20 + dy - wound * 1.5 + struck * 1.5], head = [sh[0] + 6, sh[1] + 1 + struck];
  const tuck = jump ? struck * 3 : 0; // 騰空時縮腿
  const leg = (far) => { // 短腿
    const ph = far ? -1 : 1, fx = hip[0] + (far ? 4 : 0) + m.stride * ph * 3 - tuck, fy = gy - 2 - Math.max(0, m.stride * ph) * 2 - tuck;
    s.limb(hip[0] + (far ? 2 : 0), hip[1], fx, fy, 3.6, 3, far ? NA.dark : NA.skin, far ? -0.3 : 0);
    s.px(fx, fy + 1, NA.dark, 3, 1);
  };
  // 斧：握點 H、斧柄朝 ang（度）。平常斧頭垂在身前（重心低）
  let H = [sh[0] + 8, gy - 9 + dy], ang = 24;
  if (kind === "throw") { H = [by(sw, H[0], sh[0] - 6, sh[0] + 11), by(sw, H[1], sh[1] - 3, sh[1] + 1)]; ang = by(sw, ang, -165, -15); }
  else if (jump) { H = [by(sw, H[0], H[0], sh[0] + 2), by(sw, H[1], H[1], sh[1] - 9)]; ang = by(sw, ang, ang, -80); }
  else { H = [by(sw, H[0], sh[0] - 2, sh[0] + 9), by(sw, H[1], sh[1] - 7, gy - 12)]; ang = by(sw, ang, -125, 40); }
  const [ux, uy] = aim(ang), nx = -uy, ny = ux;
  const thrown = kind === "throw" && (pose.state === "attack" || pose.state === "recover"); // 丟出去之後手上沒有斧（飛出去的那把是模擬的投射物）
  leg(true);
  arm(s, sh[0] + 1, sh[1] + 1, H[0] - ux * 5, H[1] - uy * 5, 8, 8, 1, 2.6, NA.dark, NA.dark, -0.3); // 遠側的手（握在柄尾）
  s.limb(hip[0], hip[1], sh[0], sh[1], 8, 9, NA.skin); // 駝背的軀幹
  s.poly([[hip[0] - 4, hip[1] - 1], ...zig(hip[0] - 3, sh[0] + 3, sh[1] - 4, 3, 4).map(([x, y], i, a) => [x, lerp(hip[1] - 5, sh[1] - 5, i / (a.length - 1)) - (i % 2 ? 3 : 0)]), [sh[0] + 2, sh[1] - 1], [hip[0], hip[1] - 3]], NA.fur, 0.1); // 背上的灰白毛
  leg(false);
  s.blob(head[0], head[1], 4.2, 4, NA.skin, 0.1); // 頭：前伸的口鼻、獠牙、頭頂的骨甲
  s.poly([[head[0] + 2, head[1] - 2], [head[0] + 8, head[1] + 1], [head[0] + 7, head[1] + 3], [head[0] + 2, head[1] + 3]], NA.skin, -0.1);
  s.poly([[head[0] - 4, head[1] - 2], [head[0] - 1, head[1] - 6], [head[0] + 3, head[1] - 3]], NA.bone, 0.1);
  s.px(head[0] + 5, head[1] + 3, NA.bone); s.px(head[0] + 2, head[1] - 1, NA.eye);
  if (!thrown) { // 長柄大斧：寬而粗糙的斧刃長在「揮下去的那一側」
    s.limb(H[0] - ux * 6, H[1] - uy * 6, H[0] + ux * 17, H[1] + uy * 17, 1.8, 1.8, NA.wood);
    const P = [H[0] + ux * 14, H[1] + uy * 14];
    s.poly([[P[0] - ux * 3 + nx, P[1] - uy * 3 + ny], [P[0] - ux * 5 + nx * 8, P[1] - uy * 5 + ny * 8], [P[0] + nx * 6, P[1] + ny * 6], [P[0] + ux * 5 + nx * 9, P[1] + uy * 5 + ny * 9], [P[0] + ux * 3 + nx, P[1] + uy * 3 + ny]], NA.iron, 0.1);
    s.stroke(P[0] - ux * 5 + nx * 8, P[1] - uy * 5 + ny * 8, P[0] + nx * 6, P[1] + ny * 6, NA.edge); s.stroke(P[0] + nx * 6, P[1] + ny * 6, P[0] + ux * 5 + nx * 9, P[1] + uy * 5 + ny * 9, NA.edge);
  }
  const j = arm(s, sh[0], sh[1] + 1, H[0], H[1], 8, 8, 1, 3, NA.skin, NA.skin); // 近側的長臂與爪（手肘朝後，不擋住頭）
  for (const k of [-0.5, 0, 0.5]) s.px(j.hx + Math.cos(k) * 1.5, j.hy + 1.5 + k * 2, NA.bone);
  return finishSprite(s, 38, gy, 31, pose.facingLeft);
}

// ───────────────────────── 霜徑獵手 ─────────────────────────
// 厚毛的白灰狼：四足、尖耳、長口鼻與蓬尾，背高、胸頸的毛厚，側面看得到灰藍的毛斑。清楚的狼形與厚冬毛。
const RK = { fur: "#dfe7ec", shade: "#a9b9c6", patch: "#6f86a0", dark: "#27303f", eye: "#9fe8ff" };

/** 招式 → 動作樣式：pounce＝後腿蹬低再整個伸展撲出去；其餘（咬）＝壓低前身、張口往前咬再收頭。 */
const RIMESTALKER_MOVES = { pounce: "pounce" };

/** 圖面向右。肩高約 17 像素、含耳約 23。 */
export function paintRimestalker(pose) {
  const s = new Sheet(96, 58), m = motion(pose), sw = m.swing, pounce = pose.move === "pounce";
  const gy = 50, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const bx = 46 + struck * (pounce ? 5 : 3) - wound * 2, byy = gy - 15 + Math.round(-m.bob + m.flinch + (pounce ? wound * 3 - struck * 3 : m.crouch * 1.5)) + (m.walk ? 0 : m.breathe * 0.4);
  const leg = (far) => beastLegs(s, m, far, { front: bx + 9, hind: bx - 10, y: byy + 3, gy, len: 14, w: far ? 3 : 3.5, color: far ? RK.shade : RK.fur, paw: RK.dark, step: 4, reach: pounce ? struck * 6 : struck * 2 });
  leg(true);
  const wave = Math.sin(((pose.cycle ?? 0) / (m.walk ? 4 : 16)) * Math.PI * 2) * (m.walk ? 2 : 1);
  curve(s, [[bx - 13, byy - 1], [bx - 20, byy + 1 + wave], [bx - 27, byy + wave * 1.5 - struck * 3]], 4, 5.5, RK.fur, -0.1); // 蓬尾
  s.blob(bx - 28, byy + wave * 1.5 - struck * 3, 3, 2.6, RK.shade);
  s.limb(bx - 11, byy + 1, bx + 8, byy - 2, 9.5, 12, RK.fur); // 背高的身體
  s.blob(bx - 4, byy + 1, 5, 3.2, RK.patch, -0.1); s.px(bx + 3, byy - 4, RK.patch, 3, 2); // 灰藍毛斑
  s.poly([[bx + 5, byy - 7], [bx + 14, byy - 5], ...zig(bx + 14, bx + 5, byy + 7, 3, 4)], RK.fur, 0.15); // 胸頸的厚毛
  const hx = bx + 17 + struck * 3, hy = byy - 5 - wound * 1.5 + struck * 1.5, open = pounce ? struck * 1.5 : wound * 2 + struck;
  s.limb(bx + 10, byy - 3, hx - 2, hy, 8, 6, RK.fur);
  for (const ox of [-3, 0]) s.poly([[hx + ox - 1.5, hy - 3], [hx + ox - 1, hy - 9], [hx + ox + 2, hy - 3.5]], ox ? RK.shade : RK.fur, 0.1); // 尖耳
  s.blob(hx, hy, 4.5, 4, RK.fur, 0.1);
  s.poly([[hx + 2, hy - 2], [hx + 11, hy], [hx + 11, hy + 1.5], [hx + 2, hy + 1.5]], RK.fur, 0.05); // 長口鼻
  s.poly([[hx + 1, hy + 2 + open * 0.4], [hx + 9, hy + 2 + open], [hx + 9, hy + 3 + open], [hx + 1, hy + 3.5 + open * 0.4]], RK.shade, -0.2); // 下顎
  s.px(hx + 10, hy, RK.dark, 2, 1); s.px(hx + 3, hy - 1, RK.eye);
  s.light(hx + 3.5, hy - 0.5, 1.6, FROST);
  leg(false);
  return finishSprite(s, 46, gy, 24, pose.facingLeft);
}

// ───────────────────────── 北境鐵誓 ─────────────────────────
// 粗壯的北境獸面戰士：厚肩毛、灰藍皮膚、分層皮甲、短披布、厚靴；一手短柄武器、另一手大圓盾。圓盾和寬肩是主要輪廓。
const NO = { skin: "#6f8296", leather: "#4d3b30", strap: "#6a5140", fur: "#d9d6cc", steel: "#8b93a0", rim: "#3a3f4c", dark: "#272a33", wood: "#5a4636" };

/** 招式 → 動作樣式：sword＝武器高舉過頭（召喚）；其餘＝持盾前傾、抬起武器那一側的肩再劈下。 */
const NORTHOATH_MOVES = { sword: "call" };

/** 錨點＝腳底，站著高約 36 像素。 */
export function paintNorthoath(pose) {
  const s = new Sheet(88, 76), m = motion(pose), sw = m.swing, call = pose.move === "call";
  const cx = 42, gy = 66, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const dy = Math.round(-m.bob + m.flinch * 2) + (m.walk ? 0 : m.breathe * 0.5);
  const hipY = gy - 13 + dy, shY = hipY - 15, headY = shY - 4, shHalf = 9.5, lean = call ? 0 : struck * 2 - wound, lag = m.lag * 1.5;
  s.poly([[cx - shHalf + 1, shY + 2], [cx + shHalf - 1, shY + 2], ...zig(cx + 9 + lag, cx - 9 + lag, hipY + 8, 2, 4)], NO.dark, -0.2); // 短披布
  bipedLegs(s, m, { cx, hipY, gy, gap: 4.2, w: 4.6, color: NO.leather, boot: NO.dark, step: 2 });
  s.poly([[cx - shHalf + lean, shY], [cx + shHalf + lean, shY], [cx + 6.5, hipY + 1], [cx - 6.5, hipY + 1]], NO.leather); // 分層的皮甲
  for (let i = 0; i < 3; i++) s.stroke(cx - 7 + i * 0.4, shY + 5 + i * 3.5, cx + 7 - i * 0.4, shY + 5 + i * 3.5, NO.strap);
  s.px(cx - 6, hipY - 1, NO.rim, 13, 2); s.px(cx - 1, hipY - 1, NO.steel, 2, 2); // 腰帶
  // 拿武器的手（畫面右邊）：短柄斧
  let hx = cx + shHalf + 3.5, hy = hipY + 1 + m.stride, wa = 60;
  if (call) { hx = cx + by(sw, shHalf + 3.5, shHalf + 4, shHalf + 3); hy = by(sw, hy, shY - 9, shY - 11); wa = by(sw, wa, -80, -90); }
  else { hx = cx + by(sw, shHalf + 3.5, shHalf + 5, shHalf + 10); hy = by(sw, hy, shY - 8, hipY - 1); wa = by(sw, wa, -75, 35); }
  const j = arm(s, cx + lean + shHalf, shY + 3, hx, hy, 7.5, 7.5, 1, 4, NO.skin, NO.leather, -0.15);
  const [ux, uy] = aim(wa), nx = -uy, ny = ux, P = [j.hx + ux * 8, j.hy + uy * 8];
  s.limb(j.hx - ux * 2, j.hy - uy * 2, j.hx + ux * 10, j.hy + uy * 10, 1.8, 1.8, NO.wood);
  s.poly([[P[0] - ux * 2 + nx, P[1] - uy * 2 + ny], [P[0] - ux * 3 + nx * 6, P[1] - uy * 3 + ny * 6], [P[0] + ux * 3 + nx * 6, P[1] + uy * 3 + ny * 6], [P[0] + ux * 2 + nx, P[1] + uy * 2 + ny]], NO.steel, 0.15);
  if (call && sw !== 0) s.light(P[0], P[1], 2 + Math.abs(sw) * 3, FROST);
  for (const sg of [-1, 1]) s.blob(cx + lean + sg * shHalf, shY + 0.5, 5.5, 3.8, NO.fur, sg < 0 ? 0.15 : -0.1); // 厚肩毛
  s.blob(cx + lean, headY, 4.6, 4.4, NO.skin, 0.1); // 獸面：厚眉、獠牙、頭後的毛
  s.poly([[cx + lean - 5.5, headY + 1], [cx + lean - 4, headY - 5], [cx + lean + 4, headY - 5], [cx + lean + 5.5, headY + 1], [cx + lean + 3, headY - 2], [cx + lean - 3, headY - 2]], NO.fur, 0.1);
  s.px(Math.round(cx + lean) - 3, Math.round(headY), DARK, 2, 1); s.px(Math.round(cx + lean) + 1, Math.round(headY), DARK, 2, 1);
  s.px(Math.round(cx + lean) - 2, Math.round(headY + 3), NO.fur); s.px(Math.round(cx + lean) + 2, Math.round(headY + 3), NO.fur);
  // 持盾的手（畫面左邊）：大圓盾擋在身前，出手時更往前頂
  const sx = cx - shHalf - 2 + lean + (call ? -wound * 2 : struck * 3 + wound), sy = hipY - 6 + (call ? 0 : -wound);
  arm(s, cx + lean - shHalf, shY + 3, sx + 2, sy, 6, 6, -1, 4, NO.skin, NO.leather);
  s.blob(sx, sy, 9, 9.5, NO.rim, -0.1); s.blob(sx, sy, 7.2, 7.7, NO.steel); s.blob(sx, sy, 2.4, 2.4, NO.rim, 0.2); // 盾緣、盾面、盾心
  s.stroke(sx - 5, sy - 4, sx + 5, sy + 4, NO.rim); // 盾面的舊傷
  return finishSprite(s, cx, gy, 37, pose.facingLeft);
}

// ───────────────────────── 凜冬獵王（首領） ─────────────────────────
// 直立的狼頭戰王：狼首與鬃毛、獸爪手、褐色皮革與金屬鎧、肩背厚披毛、腰帶與束腿；雙手各一把長刀。不是四足巨狼。
const WK = { fur: "#d8dde2", mane: "#a6b1bd", leather: "#4d3727", metal: "#7d8794", dark: "#231d1b", eye: "#bfe9ff" };
const WK_BLADE = { blade: "#dfe8f2", edge: "#9aa6c0", guard: "#3a3f4c", hilt: "#2b2622" };

/**
 * 招式 → 動作樣式（招式名稱＝src/sim/batches/zone_snowmountain_boss.js 的 startAction）：
 *   slash＝右刀收到身前再往外橫斬（普攻、氣刃斬、擒拿）；slashL＝換左刀（橫掃）；cross＝雙臂拉開再交叉斬下（氣刃、氣爆）；
 *   spin＝雙刀收胸前再平舉張開（旋風）；call＝右刀高舉（召喚劍／箭、劍雨、從天而降、咆哮）。
 */
const WINTERKING_MOVES = { attack: "slash", auraSlice: "slash", capture: "slash", swipe: "slashL", auraBlade: "cross", auraExplosion: "cross", whirlwind: "spin", summonSword: "call", summonArrow: "call", auraBladeRain: "call", deathFromAbove: "call", roar: "call" };

/** 錨點＝腳底，站著高約 62 像素（含耳）。 */
export function paintWinterking(pose) {
  const s = new Sheet(156, 120), m = motion(pose), sw = m.swing, kind = pose.move || "slash";
  const cx = 76, gy = 106, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const dy = Math.round(-m.bob + m.crouch * 1.5 + m.flinch * 2) + (m.walk ? 0 : m.breathe * 0.6);
  const hipY = gy - 22 + dy, shY = hipY - 22, headY = shY - 7, shHalf = 12, lag = m.lag * 2.5;
  const lean = kind === "slash" ? sw * 2 : kind === "slashL" ? -sw * 2 : 0;
  s.poly([[cx - shHalf - 2 + lean, shY + 1], [cx + shHalf + 2 + lean, shY + 1], ...zig(cx + 13 + lag, cx - 13 + lag, hipY + 14, 3, 6)], WK.dark, -0.15); // 背後的披風
  bipedLegs(s, m, { cx, hipY, gy, gap: 5, w: 5.2, color: WK.leather, boot: WK.dark, step: 2.5 });
  for (const sg of [-1, 1]) for (const k of [5, 9]) s.px(cx + sg * 5.5 - 2, hipY + k, WK.metal, 5, 1); // 束腿
  s.poly([[cx - shHalf + lean, shY], [cx + shHalf + lean, shY], [cx + 7, hipY + 1], [cx - 7, hipY + 1]], WK.leather); // 皮革軀幹
  s.poly([[cx - 8 + lean, shY + 3], [cx + 8 + lean, shY + 3], [cx + 5 + lean * 0.5, shY + 13], [cx - 5 + lean * 0.5, shY + 13]], WK.metal, 0.1); // 金屬胸甲
  s.px(cx - 7, hipY - 2, WK.dark, 15, 2); s.px(cx - 1, hipY - 2, WK.metal, 3, 2); // 腰帶
  s.poly([[cx - 6, hipY], [cx + 6, hipY], ...zig(cx + 7 + lag * 0.5, cx - 7 + lag * 0.5, hipY + 9, 2, 4)], WK.leather, -0.15); // 腰下的皮裙
  // 雙臂與雙刀。每隻手：位置 (hx, hy)、刀朝 ang（度；0＝畫面右、90＝往下）
  const hang = [shHalf + 4, hipY + 2];
  for (const sg of [-1, 1]) {
    let hx = cx + sg * hang[0], hy = hang[1] + m.stride * sg * 1.5, ang = 90 - sg * 18, glow = 0;
    const mine = (kind === "slash" && sg > 0) || (kind === "slashL" && sg < 0);
    if (mine) { hx = cx + sg * by(sw, hang[0], -2, shHalf + 12); hy = by(sw, hy, shY + 5, shY + 9); ang = 90 - sg * by(sw, 18, -120, 75); glow = Math.abs(sw); }
    else if (kind === "cross") { hx = cx + sg * by(sw, hang[0], shHalf + 10, -4); hy = by(sw, hy, shY - 2, hipY - 5); ang = 90 - sg * by(sw, 18, 150, -40); glow = Math.abs(sw); }
    else if (kind === "spin") { hx = cx + sg * by(sw, hang[0], 3, shHalf + 11); hy = by(sw, hy, shY + 8, shY + 5); ang = 90 - sg * by(sw, 18, 135, 90); glow = struck; }
    else if (kind === "call" && sg > 0) { hx = cx + by(sw, hang[0], shHalf + 4, shHalf + 5); hy = by(sw, hy, shY - 9, shY - 10); ang = by(sw, 72, -90, -84); glow = Math.abs(sw); }
    const j = arm(s, cx + lean + sg * shHalf, shY + 3, hx, hy, 11, 11, sg, 4.6, WK.leather, WK.fur, sg < 0 ? 0 : -0.2);
    const tip = blade(s, j.hx, j.hy, ang, 27, WK_BLADE);
    s.blob(j.hx, j.hy, 2.6, 2.6, WK.fur, sg < 0 ? 0.1 : -0.1); // 獸爪手
    if (glow > 0) s.light(tip[0], tip[1], 1.5 + glow * 2.5, [200, 235, 255]);
  }
  for (const sg of [-1, 1]) s.blob(cx + lean + sg * (shHalf - 0.5), shY + 0.5, 7, 4.8, WK.fur, sg < 0 ? 0.15 : -0.1); // 肩上的厚披毛
  // 狼首：鬃毛、尖耳、往下的口鼻、冰色的眼
  const hx = cx + lean, hy = headY + (kind === "call" ? -wound : 0);
  s.poly([[hx - 9, hy + 4], [hx - 8, hy - 4], [hx, hy - 8], [hx + 8, hy - 4], [hx + 9, hy + 4], ...zig(hx + 8, hx - 8, hy + 10, 3, 6)], WK.mane, 0.05); // 鬃毛
  for (const sg of [-1, 1]) s.poly([[hx + sg * 2, hy - 5], [hx + sg * 6, hy - 12], [hx + sg * 7.5, hy - 3]], WK.fur, sg < 0 ? 0.15 : -0.1); // 尖耳
  s.blob(hx, hy, 6, 5.6, WK.fur, 0.1);
  s.poly([[hx - 3, hy + 1], [hx + 3, hy + 1], [hx + 2, hy + 8], [hx - 2, hy + 8]], WK.fur, 0.2); // 口鼻
  s.px(Math.round(hx) - 1, Math.round(hy + 7), DARK, 2, 2);
  for (const ex of [Math.round(hx) - 4, Math.round(hx) + 3]) { s.px(ex, Math.round(hy - 1), WK.eye); s.light(ex + 0.5, hy - 0.5, 1.8, FROST); }
  return finishSprite(s, cx, gy, 62, pose.facingLeft);
}

export const SNOW_PAINTERS = {
  snowRimedancer: paintRimedancer, snowDriftshard: paintDriftshard, snowNotchaxe: paintNotchaxe,
  snowRimestalker: paintRimestalker, snowNorthoath: paintNorthoath, snowWinterking: paintWinterking,
};

/** 新風格登記（zone_snowmountain.js 併進區域包的 styled）：繪製器名稱 → { moves: 招式 → 動作樣式 }。 */
export const SNOW_STYLED = {
  snowRimedancer: { moves: RIMEDANCER_MOVES }, snowDriftshard: {}, snowNotchaxe: { moves: NOTCHAXE_MOVES },
  snowRimestalker: { moves: RIMESTALKER_MOVES }, snowNorthoath: { moves: NORTHOATH_MOVES }, snowWinterking: { moves: WINTERKING_MOVES },
};
