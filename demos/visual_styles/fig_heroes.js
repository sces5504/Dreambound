// 樣板用的兩位角色：女武神、鉚影（正面與側面）。造型照使用者提供的角色圖（hero_references）。
// 每位角色只定義「底色＋部件形狀」，位置都用風格設定裡的人形骨架（P.human）算，所以同一份畫法能套三種頭身。
// 畫的順序固定：背後的布與頭髮 → 腳 → 裙／下襬 → 身體 → 手與武器 → 頭。呼叫者：demo.js。
import { Sheet, motion, ik2, lerp } from "./kit.js";

const DARK = "#14161c";

/** 鋸齒下襬：從右到左、在 y 與 y-amp 之間來回的點（接在多邊形底邊）。 */
function zig(right, left, y, amp, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push([lerp(right, left, i / n), y - (i % 2 ? amp : 0)]);
  return pts;
}

/** 一雙眼睛：左右對稱，size＝風格的眼睛大小（2 的時候加白色反光）。 */
function eyes(s, cx, y, gap, color, size) {
  for (const x of [cx - gap - size, cx + gap]) {
    s.px(x, y, color, size, size === 2 ? 3 : 1);
    if (size === 2) s.px(x, y, "#ffffff");
  }
}

/** 出手量 swing（-1 收到底、0 平常、+1 打出去）→ 在三個姿勢之間取值。 */
const by = (swing, idle, wound, struck) => (swing < 0 ? lerp(idle, wound, -swing) : lerp(idle, struck, swing));

/** 一把劍：握把在 (hx,hy)，朝 ang（度）伸出 len。curve＞0＝微彎的單刃刀。 */
function sword(s, hx, hy, ang, len, { blade, guard, hilt, width = 1, curve = 0 }) {
  const a = (ang * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a);
  s.part(() => {
    s.stroke(hx - ux * 2, hy - uy * 2, hx, hy, hilt, width); // 握把
    for (const pass of width === 1 ? [1, 0] : [0]) { // 細線風格：先畫一條暗邊，刀身才有厚度
      let px = hx, py = hy;
      for (let i = 1; i <= len - pass; i++) { // 刀身（一段一段畫，才能彎）
        const k = i / len, bend = curve * Math.sin(k * Math.PI) * 2;
        const x = hx + ux * i - uy * (bend - pass), y = hy + uy * i + ux * (bend - pass);
        s.stroke(px, py, x, y, pass ? s.tone(blade, -1) : k > 0.8 ? "#ffffff" : blade, width);
        px = x; py = y;
      }
    }
    s.stroke(hx - uy * 1.5, hy + ux * 1.5, hx + uy * 1.5, hy - ux * 1.5, guard, width); // 護手
  });
}

/** 兩節手臂：肩 → 手，回傳手的位置。upper／lower＝上臂、前臂的底色。 */
function arm(s, K, sx, sy, tx, ty, bend, upper, lower) {
  const j = ik2(sx, sy, tx, ty, K.arm1, K.arm2, bend);
  s.part(() => {
    s.limb(sx, sy, j.ex, j.ey, K.limb, K.limb, upper);
    s.limb(j.ex, j.ey, j.hx, j.hy, K.limb + 0.3, K.limb, lower);
  });
  return j;
}

const PAD = 12, PAD_TOP = 10, PAD_BOTTOM = 10; // 身體框外面多留的像素：給揮出去的武器、尾巴、頭飾（不然會被畫布裁掉）

/** 這一格的共用位置：頭、肩、腰、下襬、腳的 y，以及布料落後量。 */
function frame(pose, P) {
  const K = P.human, m = motion(pose, P);
  const dy = Math.round(-m.bob * K.bobPx + m.crouch * K.crouchPx + m.flinch) + PAD_TOP;
  return {
    K, m, s: new Sheet(K.W + PAD * 2, K.H + PAD_TOP + PAD_BOTTOM, P), cx: K.ax + PAD, hr: K.headR,
    hy: K.headY + dy, sy: K.shoulderY + dy, hp: K.hipY + dy, hem: K.hemY + PAD_TOP, fy: K.footY + PAD_TOP,
    sh: K.shoulderHalf, hh: K.hipHalf, fl: K.flare, lag: m.lag * K.lagPx,
    trail: -(1 + m.bob) * K.lagPx * 0.5 + m.lag * K.lagPx * 0.5, // 側面：布料往身後拖
  };
}

/** 手臂自然垂下時，手離肩膀的高度（幾乎伸直；手臂比「肩到手」長太多的話手肘會往外頂，看起來像插腰）。 */
const hang = (K) => (K.arm1 + K.arm2) * 0.96;

const done = (f) => ({ buf: f.s.finish(), ax: f.cx, ay: f.fy, glow: f.s.glow, squash: f.m.crouch * 0.1 - f.m.bob * 0.05 });

// ───────────────────────── 女武神 ─────────────────────────
const V = { hair: "#d8a53f", skin: "#eec4a0", ivory: "#e6dcc0", silver: "#aab3bf", blue: "#2f4c9e", blueDeep: "#1f3274", gold: "#e2aa3e", boot: "#b9b09c", steel: "#d5dde6", grip: "#6b4a2e" };
const V_SWORD = { blade: V.steel, guard: V.gold, hilt: V.grip };

export function valkyrie(pose, P) {
  const f = frame(pose, P);
  return pose.facing === "side" ? valkyrieSide(f, P) : valkyrieFront(f, P);
}

function valkyrieFront(f, P) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, sh, hh, fl, lag } = f;
  // 深藍披布（背後，偏畫面右側）
  s.part(() => s.poly([[cx - sh, sy + 1], [cx + sh + 1, sy], [cx + sh + fl * 0.9 + lag, hem - 3], ...zig(cx + sh + fl * 0.6 + lag, cx - sh - fl * 0.5 + lag * 0.7, hem, 2, 6), [cx - sh - 1, sy + 6]], V.blueDeep));
  // 後面的長金髮（往畫面左側飄）
  s.part(() => {
    const hl = Math.min(hr, 5); // 長髮的長度不跟著大頭放大
    s.blob(cx, hy + hr * 0.7, hr * 1.25, hr * 1.5, V.hair, -0.3);
    s.poly([[cx - hr * 0.9, hy], [cx - hr - hl * 0.6 + lag * 0.5, hy + hl * 1.6], [cx - hr - hl + lag, hy + hl * 3.2], [cx - hr - hl * 0.1 + lag * 0.8, hy + hl * 3.7], [cx - hr * 0.2, hy + hl * 2]], V.hair, -0.1);
    s.poly([[cx + hr * 0.8, hy], [cx + hr + hl * 0.5 + lag * 0.4, hy + hl * 2.1], [cx + hr * 0.5, hy + hl * 2.4]], V.hair, -0.3);
  });
  // 金屬護脛
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * K.stepPx, x = cx + sg * hh * 0.5;
    s.part(() => s.limb(x, hem - 5, x + sg * 0.4, fy - 1 - lift, K.limb + 0.8, K.limb + 0.3, V.boot));
  }
  // 多層長裙：藍色底層＋象牙白前片＋金色滾邊
  s.part(() => {
    s.poly([[cx - hh - 0.5, hp - 1], [cx + hh + 0.5, hp - 1], ...zig(cx + hh + fl + lag * 0.5, cx - hh - fl + lag * 0.5, hem, 2, 8)], V.blue);
    const l = cx - hh * 0.6 - fl * 0.5 + lag * 0.3, r = cx + hh * 0.6 + fl * 0.5 + lag * 0.3;
    s.poly([[cx - hh * 0.75, hp - 1], [cx + hh * 0.75, hp - 1], ...zig(r, l, hem - 1, 2, 4)], V.ivory);
    for (let x = Math.round(l) + 1; x < r - 1; x += 2) s.px(x, hem - 4, V.gold);
    if (P.detail) s.stroke(cx + 0.5, hp + 3, cx + 1 + lag * 0.3, hem - 4, s.tone(V.ivory, -1)); // 前片的開衩
  });
  // 象牙白胸甲、金色腰線、銀色腰甲
  s.part(() => {
    s.poly([[cx - sh + 1.5, sy], [cx + sh - 1.5, sy], [cx + hh - 0.5, hp], [cx - hh + 0.5, hp]], V.ivory);
    s.px(cx - 2, hp - 1, V.gold, 4, 1); s.px(cx - 1, hp, V.gold, 2, 1);
    if (P.detail) { s.px(cx - 1, sy + 3, V.gold, 2, 1); s.px(cx - 1, sy + 2, V.gold); s.px(cx, sy + 2, V.gold); }
    for (const sg of [-1, 1]) s.poly([[cx + sg * (hh + 1.5), hp - 1], [cx + sg * (hh - 1.5), hp - 1], [cx + sg * (hh - 0.5), hp + 3.5], [cx + sg * (hh + 2.5), hp + 2.5]], V.silver);
  });
  // 左手（畫面右側）自然垂在身側
  arm(s, K, cx + sh, sy + 1.5, cx + sh + 0.8 - m.stride * 0.8, sy + 1.5 + hang(K), -1, V.skin, V.silver);
  // 持劍手（畫面左側）與長劍：收勢舉到肩後，出手往前下方劈
  const sw = m.swing;
  const hand = arm(s, K, cx - sh, sy + 1.5, by(sw, cx - sh - 1.2, cx - sh - 3.5, cx - sh + 3), by(sw, sy + 1.5 + hang(K), sy - 3, hp + 2), 1, V.skin, V.silver);
  sword(s, hand.hx, hand.hy, by(sw, 112, 250, 40), K.blade, { ...V_SWORD, width: P.detail ? 1 : 2 });
  // 銀羽肩甲
  for (const sg of [-1, 1]) s.part(() => {
    s.blob(cx + sg * sh, sy + 0.6, 2.7, 2.2, V.silver, 0.25);
    s.px(cx + sg * (sh + 3) - (sg < 0 ? 0 : 1), sy + 2, s.tone(V.silver, 0));
  });
  // 頭：整顆先畫金髮，再開一個臉的窗（頭髮自然框住臉）；側邊髮束、細辮、銀色展翼頭飾
  s.part(() => {
    s.blob(cx, hy, hr * 1.06, hr * 1.06, V.hair, 0.15);
    s.px(cx - hr - 0.5, hy, s.tone(V.hair, 0), 2, Math.round(hr * 1.1));
    s.px(cx + hr - 1, hy, s.tone(V.hair, -1), 2, Math.round(hr * 0.9));
  });
  s.blob(cx, hy + hr * 0.3, hr * 0.74, hr * 0.64, V.skin, 0.7);
  for (let y = Math.round(hy + hr * 0.8); y < sy + (hp - sy) * 0.75; y++) s.px(cx - hr - 0.5, y, s.tone(V.hair, y & 1 ? 1 : -1), P.eye === 2 ? 2 : 1, 1); // 細辮
  eyes(s, cx, Math.round(hy + hr * 0.3), Math.max(1, Math.round(hr * 0.22)), DARK, P.eye);
  s.part(() => {
    s.stroke(cx - hr * 0.7, hy - hr * 0.42, cx + hr * 0.7 - 1, hy - hr * 0.42, s.tone(V.silver, 1));
    for (const sg of [-1, 1]) s.poly([[cx + sg * hr * 0.75, hy - hr * 0.85], [cx + sg * hr * 2.0, hy - hr * 1.6], [cx + sg * hr * 1.75, hy - hr * 0.75], [cx + sg * hr * 1.05, hy - hr * 0.25]], V.silver, 0.5);
  });
  return done(f);
}

function valkyrieSide(f, P) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, sh, hh, fl, trail: tl } = f;
  // 披布拖在身後
  s.part(() => s.poly([[cx - 2, sy], [cx + 1, sy], [cx, hp], [cx - 1 + tl * 0.3, hem - 2], ...zig(cx - 2 + tl * 0.4, cx - hh - fl + tl, hem, 2, 4), [cx - hh - fl * 0.6 + tl * 0.8, hem - 8], [cx - sh * 0.7, sy + 5]], V.blueDeep));
  // 長金髮往後飄
  s.part(() => {
    const hl = Math.min(hr, 5);
    s.blob(cx - hr * 0.5, hy + hr * 0.4, hr * 1.1, hr * 1.3, V.hair, -0.25);
    s.poly([[cx - hr * 0.6, hy - hr * 0.5], [cx - hr - hl * 0.9 + tl * 0.5, hy + hl * 1.2], [cx - hr - hl * 1.3 + tl, hy + hl * 3], [cx - hr - hl * 0.2 + tl * 0.8, hy + hl * 3.5], [cx - hr * 0.2, hy + hl * 1.6]], V.hair, -0.1);
  });
  // 護脛（遠的那隻腳先畫、比較暗）
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * K.stepPx;
    s.part(() => s.limb(cx, hem - 5, cx + sg * m.stride * K.stepPx * 1.2 + (sg > 0 ? 0.5 : -0.5), fy - 1 - lift, K.limb + 0.8, K.limb + 0.3, V.boot, sg < 0 ? -0.5 : 0));
  }
  // 長裙：藍色後片、象牙白前片
  s.part(() => {
    const front = cx + hh * 0.5 + fl * 0.45, back = cx - hh * 0.7 - fl * 0.7 + tl * 0.7;
    s.poly([[cx - hh * 0.6, hp - 1], [cx + hh * 0.6, hp - 1], ...zig(front, back, hem, 2, 6)], V.blue);
    s.poly([[cx - 0.5, hp - 1], [cx + hh * 0.6, hp - 1], ...zig(front, cx - fl * 0.25 + tl * 0.2, hem - 1, 2, 3)], V.ivory);
    for (let x = Math.round(cx - fl * 0.25 + tl * 0.2) + 1; x < front - 1; x += 2) s.px(x, hem - 4, V.gold);
  });
  // 胸甲與腰甲
  s.part(() => {
    s.poly([[cx - sh * 0.45, sy], [cx + sh * 0.5, sy], [cx + hh * 0.6, hp], [cx - hh * 0.55, hp]], V.ivory);
    s.px(cx - 1, hp - 1, V.gold, 4, 1);
    s.poly([[cx - 1, hp - 1], [cx + hh * 0.7, hp - 1], [cx + hh * 0.9, hp + 2.5], [cx - 0.5, hp + 3.5]], V.silver);
  });
  // 頭（先畫，手臂與劍會經過臉前）：整顆金髮＋臉的窗開在前側
  s.part(() => s.blob(cx, hy, hr * 1.06, hr * 1.06, V.hair, 0.15));
  s.blob(cx + hr * 0.4, hy + hr * 0.3, hr * 0.62, hr * 0.62, V.skin, 0.7);
  for (let y = Math.round(hy + hr * 0.9); y < sy + (hp - sy) * 0.7; y++) s.px(cx - hr * 0.15, y, s.tone(V.hair, y & 1 ? 1 : -1), P.eye === 2 ? 2 : 1, 1);
  s.px(Math.round(cx + hr * 0.5), Math.round(hy + hr * 0.25), DARK, P.eye === 2 ? 2 : 1, P.eye === 2 ? 3 : 1);
  if (P.eye === 2) s.px(Math.round(cx + hr * 0.5) + 1, Math.round(hy + hr * 0.25), "#ffffff");
  s.part(() => {
    s.stroke(cx - hr * 0.2, hy - hr * 0.42, cx + hr * 0.95, hy - hr * 0.42, s.tone(V.silver, 1));
    s.poly([[cx - hr * 0.1, hy - hr * 0.85], [cx - hr * 1.5, hy - hr * 1.75], [cx - hr * 1.25, hy - hr * 0.8], [cx - hr * 0.5, hy - hr * 0.3]], V.silver, 0.5);
  });
  // 持劍手與長劍：舉過頭往後收，再往前下方劈
  const sw = m.swing;
  const hand = arm(s, K, cx, sy + 1.5, by(sw, cx + sh * 0.5 + 1, cx - sh * 0.8, cx + sh + 4), by(sw, hp, sy - 4, sy + 4), -1, V.skin, V.silver);
  sword(s, hand.hx, hand.hy, by(sw, 42, -112, 52), K.blade, { ...V_SWORD, width: P.detail ? 1 : 2 });
  s.part(() => s.blob(cx - 0.5, sy + 0.8, 2.7, 2.2, V.silver, 0.25)); // 肩甲
  return done(f);
}

// ───────────────────────── 鉚影 ─────────────────────────
const R = { fur: "#80838c", furLight: "#c9cad0", cloak: "#2a2530", red: "#a8222c", iron: "#5c616c", brass: "#c9973e", eye: "#ff4646", lining: "#6a1720", leather: "#5b3a2a", blade: "#cfd4da", hilt: "#b02a30" };
const R_SWORD = { blade: R.blade, guard: R.brass, hilt: R.hilt, curve: 0.5 };

export function rivetshade(pose, P) {
  const f = frame(pose, P);
  return pose.facing === "side" ? rivetshadeSide(f, P) : rivetshadeFront(f, P);
}

function rivetshadeFront(f, P) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, sh, hh, fl, lag } = f;
  // 灰白大尾（背後、低擺）
  s.part(() => {
    const tx = cx - hh - 5.5 + lag * 0.9, ty = lerp(hp, hem, 0.68);
    s.limb(cx - 1, hp + 1, tx, ty, 3, 5.5, R.fur);
    s.blob(tx - 0.5, ty + 2.5, 2.8, 3.2, R.furLight, 0.2);
  });
  // 黑披風（背後）：底下先墊一層紅，鋸齒尖端會露出紅色內襯
  const capeBack = (drop, color) => s.poly([[cx - sh - 1, sy], [cx + sh + 1, sy], ...zig(cx + sh + fl * 0.8 + lag, cx - sh - fl * 0.8 + lag, hem - 2 + drop, 3, 6)], color);
  s.part(() => { capeBack(1.5, R.red); capeBack(0, R.cloak); });
  // 狼式趾足（鐵甲）
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * K.stepPx, x = cx + sg * hh * 0.5;
    s.part(() => {
      s.limb(x, hp + 2, x + sg * 0.6, fy - 1.5 - lift, K.limb + 0.4, K.limb, R.iron);
      s.px(x + sg * 0.6 - 1.5, fy - 1 - lift, s.tone(R.iron, 1), 3, 1); // 腳掌
      if (P.detail) s.px(x - 0.5, lerp(hp, fy, 0.55), R.brass);
    });
  }
  // 身體：鐵甲、斜背皮帶、暗紅腰帶、前面的黑色下襬
  s.part(() => {
    s.poly([[cx - hh, hp + 1], [cx + hh, hp + 1], [cx + hh + 1 + lag * 0.3, hem - 7], [cx, hem - 5], [cx - hh - 1 + lag * 0.3, hem - 7]], R.cloak, 0.3);
    s.poly([[cx - sh + 2, sy + 1], [cx + sh - 2, sy + 1], [cx + hh - 0.5, hp + 1], [cx - hh + 0.5, hp + 1]], R.iron);
    s.stroke(cx - sh + 2.5, sy + 1, cx + hh - 1, hp - 1.5, R.leather);
    s.poly([[cx - hh - 0.5, hp - 1], [cx + hh + 0.5, hp - 1], [cx + hh + 0.5, hp + 1.6], [cx - hh - 0.5, hp + 1.6]], R.red);
    s.poly([[cx + 0.5, hp + 1], [cx + 3, hp + 1], [cx + 3.5 + lag * 0.4, hp + 7], [cx + 1.5 + lag * 0.4, hp + 6]], R.red, -0.3); // 垂下的腰帶
    s.px(cx - 2, hp, R.brass);
  });
  // 披風的兩片前襟（蓋住肩膀與手臂外側），內緣一條紅
  for (const sg of [-1, 1]) s.part(() => {
    s.poly([[cx + sg * (sh + 1.5), sy - 0.5], [cx + sg * (sh - 2.5), sy], [cx + sg * (hh + 0.5), hp + 3], [cx + sg * (hh + 2) + lag * 0.5, hem - 5], [cx + sg * (sh + 3) + lag * 0.6, hem - 3], [cx + sg * (sh + 3.5), sy + 5]], R.cloak, sg < 0 ? 0.15 : -0.1);
    s.stroke(cx + sg * (hh + 0.5), sy + 4, cx + sg * (hh + 1.5) + lag * 0.4, hem - 6, s.tone(R.red, -1));
  });
  // 持刀手（畫面左側，機械爪）與細長單刃刀
  const sw = m.swing;
  const hand = arm(s, K, cx - sh, sy + 2, by(sw, cx - sh - 1.2, cx - sh - 3.5, cx - sh + 3.5), by(sw, sy + 2 + hang(K), sy - 2, hp + 3), 1, R.iron, R.iron);
  s.px(hand.hx - 0.5, hand.hy - 0.5, R.brass);
  sword(s, hand.hx, hand.hy, by(sw, 118, 248, 35), K.blade + 2, { ...R_SWORD, width: P.detail ? 1 : 2 });
  // 披肩領口與黃銅扣
  s.part(() => {
    s.poly([[cx - sh - 2, sy - 1], [cx + sh + 2, sy - 1], [cx + sh, sy + 3], [cx, sy + 1.5], [cx - sh, sy + 3]], R.cloak, 0.25);
    s.px(cx - 3, sy + 1, R.brass, P.eye === 2 ? 2 : 1, P.eye === 2 ? 2 : 1);
  });
  // 頭：帶耳尖的黑兜帽、紅色內襯、灰狼臉、紅眼
  s.part(() => {
    s.blob(cx, hy - 0.3, hr * 1.3, hr * 1.3, R.cloak, 0.2);
    for (const sg of [-1, 1]) s.poly([[cx + sg * hr * 1.15, hy - hr * 0.5], [cx + sg * hr * 0.8, hy - hr * 2.1], [cx + sg * hr * 0.1, hy - hr * 1.0]], R.cloak, 0.2);
  });
  s.part(() => {
    s.blob(cx, hy + hr * 0.18, hr * 0.94, hr * 0.96, R.lining);
    s.blob(cx, hy + hr * 0.22, hr * 0.8, hr * 0.84, R.fur);
    s.blob(cx, hy + hr * 0.66, hr * 0.44, hr * 0.38, R.furLight, 0.3);
    s.px(cx - 1, Math.round(hy + hr * 0.72), DARK, 2, 1); // 鼻
  });
  const ey = Math.round(hy + hr * 0.05), gap = Math.max(1, Math.round(hr * 0.25));
  eyes(s, cx, ey, gap, R.eye, P.eye);
  s.light(cx - gap - 0.5, ey + 0.5, 1.6, [255, 70, 70]); s.light(cx + gap + 0.5, ey + 0.5, 1.6, [255, 70, 70]);
  return done(f);
}

function rivetshadeSide(f, P) {
  const { s, K, m, cx, hr, hy, sy, hp, hem, fy, sh, hh, fl, trail: tl } = f;
  // 尾巴在身後
  s.part(() => {
    const tx = cx - hh - 4.5 + tl, ty = lerp(hp, hem, 0.55);
    s.limb(cx - 2, hp + 1, tx, ty, 3, 5.5, R.fur);
    s.blob(tx - 1, ty + 2.5, 2.8, 3.2, R.furLight, 0.2);
  });
  // 黑披風往後展開（紅色內襯露在尖端）
  const capeBack = (drop, color) => s.poly([[cx - 2, sy], [cx + 2, sy], [cx + 1, hp + 2], ...zig(cx - 1 + tl * 0.3, cx - sh - fl * 0.8 + tl, hem - 3 + drop, 3, 4), [cx - sh - 1 + tl * 0.4, sy + 5]], color);
  s.part(() => { capeBack(1.5, R.red); capeBack(0, R.cloak); });
  // 趾足：站直，膝只微微往前
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * K.stepPx, fx = cx + sg * m.stride * K.stepPx * 1.3 + (sg > 0 ? 0.5 : -0.5);
    const len = (fy - hp - 3.5) / 2 + 0.2, j = ik2(cx, hp + 2, fx, fy - 1.5 - lift, len, len, -1); // 腿幾乎伸直，只留一點趾足的彎（彎太多會像半蹲）
    s.part(() => {
      s.limb(cx, hp + 2, j.ex, j.ey, K.limb + 0.4, K.limb, R.iron, sg < 0 ? -0.5 : 0);
      s.limb(j.ex, j.ey, j.hx, j.hy, K.limb, K.limb - 0.3, R.iron, sg < 0 ? -0.5 : 0);
      s.px(j.hx - 0.5, j.hy + 0.5, s.tone(R.iron, sg < 0 ? 0 : 1), 3, 1);
      if (P.detail && sg > 0) s.px(j.ex - 0.5, j.ey - 0.5, R.brass);
    });
  }
  // 身體：鐵甲、暗紅腰帶、前面的黑色下襬
  s.part(() => {
    s.poly([[cx - hh * 0.6, hp + 1], [cx + hh * 0.6, hp + 1], [cx + hh * 0.8, hem - 7], [cx - hh * 0.8 + tl * 0.3, hem - 6]], R.cloak, 0.3);
    s.poly([[cx - sh * 0.4, sy + 1], [cx + sh * 0.45, sy + 1], [cx + hh * 0.6, hp + 1], [cx - hh * 0.55, hp + 1]], R.iron);
    s.poly([[cx - hh * 0.6, hp - 1], [cx + hh * 0.7, hp - 1], [cx + hh * 0.7, hp + 1.6], [cx - hh * 0.6, hp + 1.6]], R.red);
    s.poly([[cx - 1, hp + 1], [cx + 1.5, hp + 1], [cx + 1 + tl * 0.4, hp + 7], [cx - 1 + tl * 0.4, hp + 6]], R.red, -0.3);
  });
  // 頭：兜帽、耳尖、往前伸的口鼻
  s.part(() => {
    s.blob(cx - 0.5, hy - 0.2, hr * 1.25, hr * 1.25, R.cloak, 0.2);
    s.poly([[cx - hr * 0.9, hy - hr * 0.6], [cx - hr * 0.35, hy - hr * 2.15], [cx + hr * 0.4, hy - hr * 0.9]], R.cloak, 0.2);
  });
  s.part(() => {
    s.blob(cx + hr * 0.35, hy + hr * 0.15, hr * 0.8, hr * 0.9, R.lining);
    s.blob(cx + hr * 0.5, hy + hr * 0.2, hr * 0.7, hr * 0.76, R.fur);
    s.poly([[cx + hr * 0.6, hy - hr * 0.1], [cx + hr * 1.95, hy + hr * 0.3], [cx + hr * 1.95, hy + hr * 0.7], [cx + hr * 0.6, hy + hr * 0.85]], R.fur, 0.3);
    s.px(Math.round(cx + hr * 1.95) - 1, Math.round(hy + hr * 0.3), DARK); // 鼻尖
  });
  const ex = Math.round(cx + hr * 0.55), ey = Math.round(hy - hr * 0.05);
  s.px(ex, ey, R.eye, P.eye, P.eye);
  s.light(ex + 0.5, ey + 0.5, 1.6, [255, 70, 70]);
  // 披肩領口
  s.part(() => s.poly([[cx - sh * 0.7, sy - 1], [cx + sh * 0.6, sy - 1], [cx + sh * 0.5, sy + 2.5], [cx - sh * 0.9, sy + 4]], R.cloak, 0.25));
  // 持刀手與細長單刃刀：收肘到身後，再往前橫斬
  const sw = m.swing;
  const hand = arm(s, K, cx, sy + 2, by(sw, cx + sh * 0.5 + 1, cx - sh * 0.9, cx + sh + 4), by(sw, hp + 1, sy + 1, sy + 4), -1, R.iron, R.iron);
  s.px(hand.hx - 0.5, hand.hy - 0.5, R.brass);
  sword(s, hand.hx, hand.hy, by(sw, 38, -150, 48), K.blade + 2, { ...R_SWORD, width: P.detail ? 1 : 2 });
  return done(f);
}
