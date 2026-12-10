// 空殼巡獵者（首領）與黑曜承影（幻軀）的新風格繪製器（外觀翻新，樣板 A）。
// 造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。簽名：(pose) => { buf, ax, ay, top, lights }；動畫欄位 state／t／cycle／move 由 src/render/enemy_anim.js 算。
// 首領的姿勢看 pose.flags（模擬的 e.drawFlags，見 src/sim/batches/zone_special_obliviax_moves.js 的 setMode）：
//   mode＝atk（side L／R）、dash、spin（turning）、turret、needle（burst）、artillery、backstep（cast）、shadow（appear）、charge、vanish、land、laugh。
// 呼叫者：zone_special_obliviax.js（painters 表與新風格登記 styled）→ sprite_registry.js。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, by, aim, ik2, finishSprite } from "../sprites/style_kit.js";
import { curve, arm, spike } from "../sprites/creature_kit.js";

const SHELL = { shell: "#2a3036", bone: "#d9d2c0", seam: "#e59a3c" }; // 黑色外骨骼、骨白的爪尖與牙、琥珀縫光
const GHOST = { shell: "#15181c", bone: "#4a4f58", seam: "#8a5a26" }; // 暗隙中（shadow／vanish）：整隻壓暗
const PHANTOM = { shell: "#23213a", bone: "#8f88b8", seam: "#a99ad8" }; // 幻軀：同一個輪廓，靛黑配紫灰邊光、對比低
const AMBER = [255, 190, 110], VIOLET = [170, 150, 230];

/**
 * 每種姿勢的樣子（圖面向右）。lean＝上身前傾幾度（0＝直立）、crouch＝髖部壓低幾像素、head＝頭的仰俯（度，負＝仰起）、
 * near／far＝近側、遠側手爪的目標（相對肩膀：往前幾像素、往下幾像素）、tail＝[尾根的角度, 每節再轉幾度, 上下壓扁（選用）]（180＝往後平伸、大於 180 往上）、
 * spines＝背棘長度；tip＝尾尖發光、glow＝胸口與背棘發光、claw＝近側爪發光、jaw＝張嘴、ghost＝整隻壓暗。
 */
const HUNTER_POSE = {
  idle: { lean: 36, crouch: 0, head: 0, near: [13, 15], far: [10, 17], tail: [165, 6], spines: 5 },
  atk: { lean: 36, crouch: 1, head: 0, near: [13, 15], far: [10, 17], tail: [172, 5], spines: 6 }, // 出爪的那隻手另外算（看出手進度）
  dash: { lean: 66, crouch: 3, head: 14, near: [-13, 9], far: [-15, 5], tail: [182, 0], spines: 4 },
  spin: { lean: 30, crouch: 2, head: -6, near: [17, 3], far: [-13, 4], tail: [160, -24, 0.6], spines: 5 },
  spinTurn: { lean: 24, crouch: 2, head: -10, near: [-12, 2], far: [16, 0], tail: [100, -20, 0.5], spines: 6 }, // 尾巴甩到身前
  turret: { lean: 52, crouch: 6, head: 6, near: [9, 22], far: [5, 22], tail: [205, 30], spines: 7, tip: 1 }, // 尾巴像蠍尾一樣翻到頭上
  needle: { lean: 50, crouch: 5, head: 4, near: [10, 20], far: [6, 21], tail: [172, 3], spines: 10 },
  needleBurst: { lean: 44, crouch: 4, head: -4, near: [14, 14], far: [-8, 14], tail: [176, 4], spines: 15, glow: 1 },
  artillery: { lean: 44, crouch: 4, head: -24, near: [10, 20], far: [6, 21], tail: [215, 12], spines: 6, tip: 1 }, // 尾巴豎直朝天
  backstep: { lean: 10, crouch: 1, head: 6, near: [16, 6], far: [13, 9], tail: [150, 8], spines: 5 },
  backstepCast: { lean: 16, crouch: 2, head: 2, near: [22, -5], far: [14, 8], tail: [158, 8], spines: 6, claw: 1 },
  shadow: { lean: 58, crouch: 4, head: 10, near: [-8, 14], far: [-10, 12], tail: [178, 2], spines: 3, ghost: 1 },
  shadowAppear: { lean: 30, crouch: 2, head: -4, near: [15, 8], far: [12, 11], tail: [170, 8], spines: 6, glow: 0.6 },
  charge: { lean: 46, crouch: 7, head: 2, near: [18, 0], far: [-11, 4], tail: [190, 10], spines: 8, glow: 1 },
  vanish: { lean: 62, crouch: 9, head: 16, near: [4, 18], far: [1, 18], tail: [170, 0], spines: 2, ghost: 1 },
  land: { lean: 64, crouch: 10, head: -6, near: [12, 30], far: [7, 30], tail: [196, 4], spines: 6 },
  laugh: { lean: 6, crouch: 0, head: -38, near: [15, 5], far: [-6, 9], tail: [160, 10], spines: 5, jaw: 1 },
  rise: { lean: 40, crouch: 6, head: -10, near: [10, 20], far: [6, 20], tail: [176, 6], spines: 5 }, // 幻軀從地上升起
};

/** 旗標 → 姿勢表的鍵。 */
function poseKey(f) {
  if (!f?.mode) return "idle";
  if (f.mode === "needle" && f.burst) return "needleBurst";
  if (f.mode === "backstep" && f.cast) return "backstepCast";
  if (f.mode === "shadow" && f.appear) return "shadowAppear";
  if (f.mode === "spin" && f.turning) return "spinTurn";
  return HUNTER_POSE[f.mode] ? f.mode : "idle";
}

/**
 * 異形獵手的身體（首領與幻軀共用）：往後拉長的橢圓頭骨、背上一排棘片、細腰、長手配大爪、反關節的腿、拖在後面的鋸齒長尾。
 * k＝整體縮放、P＝姿勢、C＝顏色、m＝動作量、light＝光的顏色。腳底在 (cx, gy)。
 */
function hunterBody(s, cx, gy, k, P, C, m, light) {
  const dy = Math.round(m.flinch * 2) - (m.walk ? Math.round(m.bob) : 0), bias = P.ghost ? -1 : 0;
  const hip = [cx - 5 * k, gy - (31 - P.crouch) * k + dy];
  const [tx, ty] = aim(-90 + P.lean), bn = [ty, -tx]; // 上身方向、背側的法線（往後上）
  const sh = [hip[0] + tx * 25 * k, hip[1] + ty * 25 * k];
  // 鋸齒長尾（在最後面）
  const [a0, curl, squash = 1] = P.tail, pts = [[hip[0] - 1, hip[1] + 1]];
  for (let i = 0; i < 6; i++) {
    const [ux, uy] = aim(a0 + curl * i + m.breathe * i * 1.2 + m.lag * i * 2), p = pts[i];
    pts.push([p[0] + ux * 8.5 * k, p[1] + uy * 8.5 * k * squash]);
  }
  curve(s, pts, 5 * k, 1.6 * k, C.shell, bias - 0.1);
  for (let i = 1; i < 6; i++) { // 尾巴上的鋸齒
    const dx = pts[i][0] - pts[i - 1][0], dyy = pts[i][1] - pts[i - 1][1], L = Math.hypot(dx, dyy) || 1;
    spike(s, pts[i][0], pts[i][1], -dyy / L, dx / L, (4.6 - i * 0.4) * k, 1.4 * k, C.shell, bias + 0.2);
  }
  const end = pts[6], lastDir = aim(a0 + curl * 5);
  spike(s, end[0], end[1], lastDir[0], lastDir[1] * squash, 7 * k, 1.6 * k, C.bone, bias); // 尾尖的骨刃
  if (P.tip) s.light(end[0] + lastDir[0] * 6 * k, end[1] + lastDir[1] * 6 * k * squash, 5 * k, light);
  // 反關節的腿：髖 → 膝（往前）→ 踝（往後）→ 趾（踩地）
  const leg = (far) => {
    const ph = far ? -1 : 1, off = (far ? 3 : -2) + m.stride * ph * 5;
    const toe = [hip[0] + (8 + off) * k, gy - 1 - Math.max(0, m.stride * ph) * 2 - (far ? 1 : 0)];
    const hock = [toe[0] - 6 * k, toe[1] - 9 * k];
    const j = ik2(hip[0] + (far ? 2 : 0), hip[1], hock[0], hock[1], 13 * k, 13 * k, -1), b = bias + (far ? -0.5 : 0);
    s.limb(hip[0] + (far ? 2 : 0), hip[1], j.ex, j.ey, 5.4 * k, 4 * k, C.shell, b);
    s.limb(j.ex, j.ey, hock[0], hock[1], 3.6 * k, 2.6 * k, C.shell, b);
    s.limb(hock[0], hock[1], toe[0], toe[1], 2.6 * k, 2.4 * k, C.shell, b);
    s.px(toe[0], toe[1], far ? C.shell : C.bone, Math.max(2, Math.round(4 * k)), 1);
  };
  // 長手與大爪
  const claw = (far, T) => {
    const j = arm(s, sh[0] + (far ? 2 : 0), sh[1] + 1, sh[0] + T[0] * k, sh[1] + (T[1] + m.breathe * 0.5) * k, 14 * k, 14 * k, 1, 3.2 * k, C.shell, C.shell, bias + (far ? -0.5 : 0));
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    s.blob(j.hx, j.hy, 2.6 * k, 2.6 * k, C.shell, bias + (far ? -0.5 : 0));
    for (const a of [-0.5, 0, 0.5]) spike(s, j.hx, j.hy, Math.cos(ua + a), Math.sin(ua + a), 8 * k, 1.3 * k, far ? C.shell : C.bone, bias + (far ? -0.3 : 0));
    return [j.hx + Math.cos(ua) * 6 * k, j.hy + Math.sin(ua) * 6 * k];
  };
  leg(true);
  claw(true, P.far);
  // 背棘（沿著背排四片）與上身（細腰、寬胸）
  for (let i = 0; i < 4; i++) {
    const u = 0.3 + i * 0.22, x = hip[0] + tx * 25 * k * u, y = hip[1] + ty * 25 * k * u;
    const len = P.spines * (i === 0 ? 0.7 : 1) * k;
    spike(s, x + bn[0] * 3 * k, y + bn[1] * 3 * k, bn[0] * 0.92 - tx * 0.38, bn[1] * 0.92 - ty * 0.38, len + 2 * k, 1.9 * k, C.shell, bias + 0.15);
    if (P.glow > 0.8) s.light(x + bn[0] * (len + 4 * k), y + bn[1] * (len + 4 * k), 2.5 * k, light);
  }
  const at = (u, w) => [hip[0] + tx * 25 * k * u + bn[0] * w * k, hip[1] + ty * 25 * k * u + bn[1] * w * k];
  s.poly([at(0, 3.4), at(0.3, 2.4), at(0.7, 5.5), at(1, 4.5), at(1.05, -3), at(0.72, -6), at(0.3, -2.6), at(0, -3.4)], C.shell, bias);
  const seam = at(0.72, -2.5);
  s.px(Math.round(seam[0]), Math.round(seam[1]), C.seam, 1, Math.max(2, Math.round(3 * k))); // 胸口的縫光
  s.light(seam[0], seam[1] + 1, (2 + (P.glow ?? 0) * 5) * k, light);
  leg(false);
  // 頭：往後拉長的橢圓頭骨、前面短吻與牙
  const [hx0, hy0] = aim(P.head), hc = [sh[0] + (tx * 4 + hx0 * 5) * k, sh[1] + (ty * 4 + hy0 * 5) * k], [bx, byy] = aim(P.head + 200);
  s.limb(hc[0], hc[1], hc[0] + bx * 18 * k, hc[1] + byy * 18 * k, 7.4 * k, 3.4 * k, C.shell, bias + 0.1); // 往後伸的頭骨
  s.blob(hc[0] + hx0 * 3 * k, hc[1] + hy0 * 3 * k, 5.2 * k, 3.8 * k, C.shell, bias + 0.1);
  const jawA = P.head + (P.jaw ? 42 : 14), [jx, jy] = aim(jawA), jr = [hc[0] + hx0 * 1 * k - hy0 * 2.5 * k, hc[1] + hy0 * 1 * k + hx0 * 2.5 * k];
  s.limb(jr[0], jr[1], jr[0] + jx * 7 * k, jr[1] + jy * 7 * k, 2.4 * k, 1.6 * k, C.shell, bias - 0.2); // 下顎
  for (let i = 0; i < 3; i++) s.px(Math.round(hc[0] + hx0 * (3 + i * 2) * k - hy0 * 3 * k), Math.round(hc[1] + hy0 * (3 + i * 2) * k + hx0 * 3 * k), C.bone); // 牙
  const tips = claw(false, P.near);
  if (P.claw) s.light(tips[0], tips[1], 5 * k, light);
  return { sh, hc };
}

// ───────────────────────── 空殼巡獵者（首領） ─────────────────────────
/** 錨點＝腳下，站著高約 76 像素、含尾巴寬約 125 像素。圖面向右。 */
export function paintObliviaxHunter(pose) {
  const s = new Sheet(270, 210), m = motion(pose), f = pose.flags ?? {}, sw = m.swing;
  let P = HUNTER_POSE[poseKey(f)];
  if (f.mode === "atk") { // 揮爪：R＝近側的爪、L＝遠側的爪；沒有進度時爪子舉在身前待發
    const T = [by(sw, 11, -5, 26), by(sw, 1, -17, 7)];
    P = { ...P, lean: by(sw, 36, 24, 54), [f.side === "L" ? "far" : "near"]: T, claw: f.side === "L" ? 0 : Math.max(0, sw) };
  }
  if (P.jaw || f.mode === "turret") P = { ...P, head: P.head + ((pose.cycle ?? 0) % 2 ? 3 : 0) }; // 笑、炮台：頭一下一下地點
  hunterBody(s, 146, 186, 1.25, P, P.ghost ? GHOST : SHELL, m, AMBER);
  return finishSprite(s, 146, 186, 76, pose.facingLeft);
}

// ───────────────────────── 黑曜承影（幻軀） ─────────────────────────
// 跟首領同一個輪廓，縮小、靛黑配紫灰邊光、對比低。rise＝從地上升起、dash＝衝刺。
/** 錨點＝腳下，高約 38 像素。 */
export function paintObliviaxPhantom(pose) {
  const s = new Sheet(140, 110), m = motion(pose), mode = pose.flags?.mode === "dash" ? "dash" : "rise";
  hunterBody(s, 76, 96, 0.62, HUNTER_POSE[mode], PHANTOM, m, VIOLET);
  return finishSprite(s, 76, 96, 38, pose.facingLeft);
}

const HUNTER_LOOKS = [{ mode: "atk", side: "R" }, { mode: "atk", side: "L" }, { mode: "dash" }, { mode: "spin" }, { mode: "spin", turning: true }, { mode: "turret" }, { mode: "needle" }, { mode: "needle", burst: true },
  { mode: "artillery" }, { mode: "backstep" }, { mode: "backstep", cast: true }, { mode: "shadow" }, { mode: "shadow", appear: true }, { mode: "charge" }, { mode: "land" }, { mode: "laugh" }, { mode: "vanish" }];

/** 新風格登記（zone_special_obliviax.js 併進區域包的 styled）。turret／laugh＝持續中但圖要繼續動；scatter＝旋身後的散射（維持出手）。 */
export const OBLIVIAX_STYLED = {
  obliviaxHunter: { phases: { turret: "loop", laugh: "loop", scatter: "hold" }, looks: HUNTER_LOOKS },
  obliviaxPhantom: { looks: [{ mode: "rise" }, { mode: "dash" }] },
};
