// 新風格（樣板 A）角色的共用畫法：這一格的身體位置（frame）、兩節手臂、眼睛、劍、收尾。
// 每位角色自己一個檔案（hero_<角色>.js），只寫「底色＋部件形狀」；位置都用風格設定裡的人形骨架（STYLE.human）算。
// 畫的順序固定：背後的布與頭髮 → 腳 → 裙／下襬 → 身體 → 手與武器 → 頭。呼叫者：hero_*.js。規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, ik2, lerp, zig, finishSprite } from "./style_kit.js";
import { STYLE } from "./style.js";

export const DARK = "#14161c";

/** 一雙眼睛：左右對稱，各一個像素。 */
export function eyes(s, cx, y, gap, color) {
  for (const x of [cx - gap - 1, cx + gap]) s.px(x, y, color);
}

/** 一把劍：握把在 (hx,hy)，朝 ang（度）伸出 len。curve＞0＝微彎的單刃刀。 */
export function sword(s, hx, hy, ang, len, { blade, guard, hilt, curve = 0 }) {
  const a = (ang * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a);
  s.part(() => {
    s.stroke(hx - ux * 2, hy - uy * 2, hx, hy, hilt); // 握把
    for (const pass of [1, 0]) { // 先畫一條暗邊，刀身才有厚度
      let px = hx, py = hy;
      for (let i = 1; i <= len - pass; i++) { // 刀身（一段一段畫，才能彎）
        const k = i / len, bend = curve * Math.sin(k * Math.PI) * 2;
        const x = hx + ux * i - uy * (bend - pass), y = hy + uy * i + ux * (bend - pass);
        s.stroke(px, py, x, y, pass ? s.tone(blade, -1) : k > 0.8 ? "#ffffff" : blade);
        px = x; py = y;
      }
    }
    s.stroke(hx - uy * 1.5, hy + ux * 1.5, hx + uy * 1.5, hy - ux * 1.5, guard); // 護手
  });
}

/** 一根長柄（法杖、槍、錘柄）：從 (x0,y0) 到 (x1,y1) 的 2 像素粗線（亮的一條＋暗的一條）。 */
export function pole(s, x0, y0, x1, y1, color) {
  const upright = Math.abs(y1 - y0) >= Math.abs(x1 - x0), ox = upright ? 1 : 0, oy = upright ? 0 : 1;
  s.stroke(x0 + ox, y0 + oy, x1 + ox, y1 + oy, s.tone(color, -1));
  s.stroke(x0, y0, x1, y1, color);
}

/** 角度（度）→ 單位方向 [x, y]。0＝畫面右、90＝往下、-90＝往上。 */
export const aim = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];

/** 兩節手臂：肩 → 手，回傳手的位置（hx, hy）。upper／lower＝上臂、前臂的底色；w＝前臂加粗（寬袖）。 */
export function arm(s, K, sx, sy, tx, ty, bend, upper, lower, w = 0) {
  const j = ik2(sx, sy, tx, ty, K.arm1, K.arm2, bend);
  s.part(() => {
    s.limb(sx, sy, j.ex, j.ey, K.limb, K.limb + w * 0.5, upper);
    s.limb(j.ex, j.ey, j.hx, j.hy, K.limb + 0.3 + w, K.limb + w, lower);
  });
  return j;
}

/**
 * 兩條腿。side＝false：正面／背面（左右分開）；true：側面（前後跨步，遠的那隻比較暗）。
 * o：{ top: 腿從哪個 y 開始, gap: 兩腿離中線多遠, w: 粗細, pants, boot（null＝赤足）, bootH: 靴筒高, trim: 靴上的扣 }
 */
export function legs(f, side, o) {
  const { s, K, m, cx, fy } = f, w = o.w ?? K.limb;
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * K.stepPx, dim = side && sg < 0 ? -0.5 : 0, foot = fy - 1.5 - lift;
    const x0 = side ? cx : cx + sg * o.gap, x1 = side ? cx + sg * m.stride * K.stepPx * 1.2 + (sg > 0 ? 0.5 : -0.5) : x0 + sg * 0.3;
    s.part(() => {
      s.limb(x0, o.top, x1, foot, w, w - 0.4, o.pants, dim);
      if (!o.boot) return s.px(x1 - 1, foot + 0.5, s.tone(o.pants, dim), side ? 3 : 2, 1); // 赤足：腳掌
      const bootTop = foot - (o.bootH ?? 3), kx = lerp(x0, x1, (bootTop - o.top) / Math.max(1, foot - o.top));
      s.limb(kx, bootTop, x1, foot, w + 0.5, w + 0.2, o.boot, dim);
      s.px(x1 - 1.5, foot + 0.5, s.tone(o.boot, dim), side ? 4 : 3, 1); // 鞋底
      if (o.trim) s.px(kx - 0.5, bootTop + 1, o.trim);
    });
  }
}

/** 臉：在頭髮（或帽子）上開一個膚色的窗，再點眼睛。side＝側面（窗開在前側、只有一隻眼）。x＝頭的中心。 */
export function face(f, side, skin, eye = DARK, x = f.cx) {
  const { s, hr, hy } = f;
  if (side) {
    s.blob(x + hr * 0.4, hy + hr * 0.3, hr * 0.62, hr * 0.62, skin, 0.7);
    s.px(Math.round(x + hr * 0.5), Math.round(hy + hr * 0.25), eye);
  } else {
    s.blob(x, hy + hr * 0.3, hr * 0.74, hr * 0.64, skin, 0.7);
    eyes(s, x, Math.round(hy + hr * 0.3), 1, eye);
  }
}

/**
 * 及腰的波浪長髮（頭後面的那一大片；頭頂的頭髮由角色自己畫）。view："down" 正面（兩側各一束垂在身後）｜"side" 側面（拖在身後）｜"up" 背面（整片披在背上）。
 * toY＝髮尾的 y；sway＝這一格布料／頭髮的落後量（正面背面用 f.lag、側面用 f.trail）。
 */
export function wavyHair(f, view, color, toY, sway) {
  const { s, cx, hr, hy } = f, mid = (hy + toY) / 2;
  s.part(() => {
    if (view === "up") {
      s.poly([[cx - hr - 0.5, hy], [cx + hr + 0.5, hy], [cx + hr + 2.5 + sway * 0.5, mid], ...zig(cx + hr + 1.5 + sway, cx - hr - 1.5 + sway, toY, 2, 5), [cx - hr - 2.5 + sway * 0.5, mid]], color, -0.05);
      for (const dx of [-2.5, 2]) for (let y = Math.round(hy + hr + 1); y < toY - 3; y++) s.px(cx + dx + sway * 0.5 + ((y >> 2) & 1), y, s.tone(color, -1)); // 兩條波浪狀的髮束暗線
    } else if (view === "side") {
      s.blob(cx - hr * 0.5, hy + hr * 0.4, hr * 1.1, hr * 1.3, color, -0.25);
      s.limb(cx - hr * 0.6, hy + 1, cx - hr - 2.5 + sway * 0.5, mid, 5, 5, color, -0.1);
      s.limb(cx - hr - 2.5 + sway * 0.5, mid, cx - hr - 1.5 + sway, toY - 2, 5, 3, color, -0.2);
      s.px(cx - hr - 3.5 + sway, toY - 1, s.tone(color, 0), 2, 1);
    } else {
      s.blob(cx, hy + hr * 0.7, hr * 1.3, hr * 1.5, color, -0.3);
      for (const sg of [-1, 1]) {
        s.limb(cx + sg * hr, hy + 1, cx + sg * (hr + 2.5) + sway * 0.5, mid, 4, 3.6, color, sg < 0 ? 0 : -0.3);
        s.limb(cx + sg * (hr + 2.5) + sway * 0.5, mid, cx + sg * (hr + 1.2) + sway, toY - 2, 3.6, 2.4, color, sg < 0 ? -0.1 : -0.35);
        s.px(cx + sg * (hr + 2.5) + sway - 0.5, toY - 1, s.tone(color, sg < 0 ? 0 : -1));
      }
    }
  });
}

// 身體框外面多留的像素：給武器、尾巴、尖帽、長杖（不然會被畫布裁掉；收尾時空白會裁掉，多留不花成本）
const PAD = 18, PAD_TOP = 24, PAD_BOTTOM = 10;
/** 站著的高度（腳底到頭頂，不含帽子與頭飾）：頭上的標記用，不會因為帽子或舉手而跳動。 */
const STAND_HEIGHT = Math.round(STYLE.human.footY - STYLE.human.headY + STYLE.human.headR);

/**
 * 這一格的共用位置：頭、肩、腰、下襬、腳的 y，以及布料落後量。
 * pose：{ facing: "down"｜"up"｜"side", state: "idle"｜"walk"…（style_kit.js 的 motion）, t, cycle, armed }
 *   armed＝false：遊戲裡正在出手——武器不畫在圖裡（draw_world.js 另外畫、跟著瞄準方向），持武器的手往前伸。
 * 回傳的 sw＝出手量（-1 收到底、0 平常、+1 打出去）：持武器的手用 by(sw, 平常, 收勢, 出手) 取位置。
 */
export function frame(pose) {
  const K = STYLE.human, m = motion(pose, STYLE), armed = pose.armed !== false;
  const dy = Math.round(-m.bob * K.bobPx + m.crouch * K.crouchPx + m.flinch) + PAD_TOP;
  return {
    K, m, armed, sw: armed ? m.swing : 1, grip: null,
    s: new Sheet(K.W + PAD * 2, K.H + PAD_TOP + PAD_BOTTOM, STYLE), cx: K.ax + PAD, hr: K.headR,
    hy: K.headY + dy, sy: K.shoulderY + dy, hp: K.hipY + dy, hem: K.hemY + PAD_TOP, fy: K.footY + PAD_TOP,
    sh: K.shoulderHalf, hh: K.hipHalf, fl: K.flare, lag: m.lag * K.lagPx,
    trail: -(1 + m.bob) * K.lagPx * 0.5 + m.lag * K.lagPx * 0.5, // 側面：布料往身後拖
  };
}

/** 手臂自然垂下時，手離肩膀的高度（幾乎伸直；手臂比「肩到手」長太多的話手肘會往外頂，看起來像插腰）。 */
export const hang = (K) => (K.arm1 + K.arm2) * 0.96;

/**
 * 收尾：描邊、裁掉空白，回傳遊戲要的 { buf, ax, ay, top, lights, clipped, hand }。
 * hand＝持武器那隻手的位置（相對腳底錨點；f.grip 由角色的畫法記下）：出手時 draw_world.js 從這裡畫武器。
 */
export function done(f) {
  return { ...finishSprite(f.s, f.cx, f.fy, STAND_HEIGHT, false), hand: f.grip ? { x: f.grip.hx - f.cx, y: f.grip.hy - f.fy } : null };
}
