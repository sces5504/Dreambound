// 新風格（樣板 A，使用者 2026-12-02 選定）的共用繪圖工具：在 PixelBuffer 上加「自動上明暗、描邊」的圖形，以及動作用的小工具。
// 重點：角色與敵人的畫法只寫「部件形狀＋底色」，明暗幾階、外框怎麼描都照 style.js，所以全部內容風格一致。
// 呼叫者：src/render/sprites/ 裡新風格的繪製器（forest.js…）、demos/visual_styles/。規則見 docs/VISUAL_STYLE.md。
import { PixelBuffer, mix, pack } from "../pixel.js";
import { STYLE } from "./style.js";

/** ImageData 的 32 位元像素 → "#rrggbb"。 */
export function unpack(v) {
  return "#" + ((1 << 24) | ((v & 255) << 16) | (((v >> 8) & 255) << 8) | ((v >> 16) & 255)).toString(16).slice(1);
}

/** 最深的細節色（眼洞、鼻腔、嘴縫）。 */
export const DARK = "#14161c";
/** 角度（度）→ 單位方向 [x, y]。0＝畫面右、90＝往下、-90＝往上。 */
export const aim = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/** 一張依風格上色的畫布。P＝風格設定（預設 style.js 的 STYLE）。 */
export class Sheet extends PixelBuffer {
  constructor(w, h, P = STYLE) {
    super(w, h);
    this.P = P;
    this.glow = []; // 發光點（眼、爪尖、刃光）：{ x, y, r, c:[r,g,b] }，遊戲裡畫在發光層
  }

  /** 由底色產生這個風格的明暗色階（暗 → 亮）。 */
  ramp(base) {
    const cache = (this.P._ramps ??= new Map());
    let r = cache.get(base);
    if (!r) cache.set(base, (r = this.P.ramp(base)));
    return r;
  }

  /** 受光程度 k（正＝亮面）→ 色階裡的顏色。 */
  tone(base, k) {
    const r = this.ramp(base);
    const bands = this.P.bands;
    let i = 0;
    while (i < bands.length && k > bands[i]) i++;
    return r[Math.min(i, r.length - 1)];
  }

  /** 位置（-1..1）→ 受光程度：光從左上來。 */
  lit(dx, dy) {
    return -(dx * 0.55 + dy * 0.8);
  }

  /** 上了明暗的橢圓。 */
  blob(cx, cy, rx, ry, base, bias = 0) {
    this.ellipse(cx, cy, rx, ry, base, (dx, dy) => this.tone(base, this.lit(dx, dy) + bias));
  }

  /** 上了明暗的多邊形（掃描線填色）。bias：整塊偏亮（正）或偏暗（負）。 */
  poly(pts, base, bias = 0) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, hw = Math.max(1, (x1 - x0) / 2), hh = Math.max(1, (y1 - y0) / 2);
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      const yc = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        for (let x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) {
          this.set(x, y, this.tone(base, this.lit((x + 0.5 - mx) / hw, (yc - my) / hh) * 0.7 + bias));
        }
      }
    }
  }

  /** 手腳：從 (x0,y0) 到 (x1,y1) 的圓頭粗線，寬度可漸變。 */
  limb(x0, y0, x1, y1, w0, w1, base, bias = 0) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, r = Math.max(0.5, lerp(w0, w1, t) / 2);
      const cx = lerp(x0, x1, t), cy = lerp(y0, y1, t);
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
        for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
          const dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cy) / r;
          if (dx * dx + dy * dy <= 1.05) this.set(x, y, this.tone(base, this.lit(dx, dy) * 0.8 + bias));
        }
      }
    }
  }

  /** 單一像素／小色塊（細節用，不上明暗）。 */
  px(x, y, color, w = 1, h = 1) {
    this.rect(Math.round(x), Math.round(y), w, h, color);
  }

  /** 細線（不上明暗）。 */
  stroke(x0, y0, x1, y1, color, width = 1) {
    this.line(x0, y0, x1, y1, color, width);
  }

  /** 登記一個發光點。 */
  light(x, y, r, c) {
    this.glow.push({ x, y, r, c });
  }

  /**
   * 一個「部件」。風格有開「部件描邊」時，這個部件畫完會自己描一圈深色線（蓋在先畫的東西上），
   * 讓頭、身體、手臂彼此分得開；沒開就只是照順序畫。
   */
  part(draw) {
    if (!this.P.partOutline) return draw();
    const before = this.data.slice();
    draw();
    const c = pack(this.P.partOutline);
    const changed = (x, y) => x >= 0 && y >= 0 && x < this.w && y < this.h && this.data[y * this.w + x] !== before[y * this.w + x];
    const marks = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (changed(x, y) || !before[y * this.w + x]) continue; // 只描在「原本就有東西」的像素上（外圈留給 finish）
        if (changed(x - 1, y) || changed(x + 1, y) || changed(x, y - 1) || changed(x, y + 1)) marks.push(y * this.w + x);
      }
    }
    for (const i of marks) this.data[i] = c;
  }

  /** 收尾：邊緣光、外框。回傳自己。 */
  finish() {
    const P = this.P, w = this.w, h = this.h;
    if (P.rim) { // 邊緣光：左、上沒有東西的像素往暖色提亮
      const src = this.data.slice();
      const empty = (x, y) => x < 0 || y < 0 || x >= w || y >= h || !src[y * w + x];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!src[y * w + x]) continue;
        const k = (empty(x - 1, y) ? P.rim : 0) + (empty(x, y - 1) ? P.rim * 0.45 : 0);
        if (k > 0) this.data[y * w + x] = pack(mix(unpack(src[y * w + x]), P.rimColor, Math.min(0.8, k)));
      }
    }
    if (P.outline === "tinted") { // 外框用「旁邊那塊顏色的深色版」，不是純黑
      const src = this.data.slice();
      const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src[y * w + x]);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (src[y * w + x]) continue;
        const n = at(x + 1, y) || at(x, y + 1) || at(x - 1, y) || at(x, y - 1);
        if (n) this.data[y * w + x] = pack(mix(unpack(n), P.outlineTint, 0.74));
      }
    } else {
      this.outline(P.outlineColor);
    }
    return this;
  }
}

/** 兩節手臂／腿的關節位置：肩 (sx,sy) → 目標 (tx,ty)，上臂長 l1、前臂長 l2；bend＝1 或 -1 決定手肘往哪邊彎。 */
export function ik2(sx, sy, tx, ty, l1, l2, bend = 1) {
  let dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy);
  const max = l1 + l2 - 0.01, min = Math.abs(l1 - l2) + 0.01;
  if (d > max) { dx *= max / d; dy *= max / d; d = max; }
  if (d < min) d = min;
  const a = Math.atan2(dy, dx);
  const b = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  return { ex: sx + Math.cos(a + b * bend) * l1, ey: sy + Math.sin(a + b * bend) * l1, hx: sx + dx, hy: sy + dy };
}

/**
 * 姿勢 → 動作量（每隻都用同一組）。
 * pose: { state: "idle"|"walk"|"windup"|"attack"|"recover"|"hit", t: 這個狀態的進度 0..1, cycle: 0..15 的循環格數（每秒 8 格） }
 *   t 與 cycle 由呼叫者先量化成格數（src/render/enemy_anim.js），這裡不看時鐘 → 同樣的姿勢一定畫出同一張圖，精靈快取才有用。
 * 回傳：stride 跨步(-1..1)、bob 上下(0..1)、breathe 呼吸(-1..1)、lag 布料／頭髮落後(-1..1)、
 *       swing 出手(-1＝收到底、+1＝打出去)、crouch 蹲低(0..1)、flinch 受擊後縮(0..1)
 */
export function motion(pose, P = STYLE) {
  const st = pose.state ?? "idle", t = clamp(pose.t ?? 0, 0, 1), c = pose.cycle ?? 0;
  const ease = (x) => x * x * (3 - 2 * x);
  const walk = st === "walk";
  const wp = ((c % 4) / 4) * Math.PI * 2, ip = ((c % 16) / 16) * Math.PI * 2; // 走路 4 格一圈、呼吸 16 格一圈
  let swing = 0, crouch = 0;
  if (st === "windup") { swing = -ease(t); crouch = ease(t); }
  else if (st === "attack") { swing = -1 + (2 + P.overshoot) * (1 - (1 - t) * (1 - t)); crouch = 1 - t; }
  else if (st === "recover") { swing = (1 + P.overshoot) * (1 - ease(t)); }
  const round = (v) => Math.round(v * 1000) / 1000; // 去掉 sin 的浮點誤差（sin(π) 不是剛好 0）
  return {
    walk, swing, crouch,
    stride: walk ? round(Math.sin(wp)) : 0,
    bob: walk ? round(Math.abs(Math.sin(wp))) : 0,
    breathe: round(Math.sin(ip)),
    lag: (walk ? Math.sin(wp - 1.1) : Math.sin(ip - 0.9) * 0.4) * P.lag - swing * 0.6 * P.lag,
    flinch: st === "hit" ? 1 - t : 0,
  };
}

/** 出手量 swing（-1 收到底、0 平常、+1 打出去）→ 在三個姿勢之間取值。 */
export const by = (swing, idle, wound, struck) => (swing < 0 ? lerp(idle, wound, -swing) : lerp(idle, struck, swing));

/** 鋸齒下襬：從右到左、在 y 與 y-amp 之間來回的點（接在多邊形底邊）。 */
export function zig(right, left, y, amp, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push([lerp(right, left, i / n), y - (i % 2 ? amp : 0)]);
  return pts;
}

/**
 * 繪製器的收尾：描邊 → 裁掉四周空白 →（面向左就）水平翻轉，回傳遊戲要的 { buf, ax, ay, top, lights }。
 * ax／ay＝腳底錨點（裁切、翻轉後的座標）；top＝身體站著時的高度（頭上的標記、血條用，不會因為舉手而跳動）；
 * lights＝發光點（未翻轉的座標，draw_world 會自己依面向翻）；clipped＝圖碰到畫布邊（有東西被裁掉，檢查工具用）。
 */
export function finishSprite(sheet, ax, ay, top, facingLeft = false) {
  sheet.finish();
  let x0 = sheet.w, x1 = -1, y0 = sheet.h, y1 = -1;
  for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) if (sheet.data[y * sheet.w + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) { x0 = 0; x1 = 0; y0 = 0; y1 = 0; }
  const clipped = x0 === 0 || y0 === 0 || x1 === sheet.w - 1 || y1 === sheet.h - 1;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  let buf = new PixelBuffer(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) buf.data[y * w + x] = sheet.data[(y + y0) * sheet.w + x + x0];
  if (facingLeft) buf = buf.flipped();
  return { buf, ax: facingLeft ? w - (ax - x0) : ax - x0, ay: ay - y0, top, clipped, lights: sheet.glow.map((L) => ({ x: L.x - x0, y: L.y - y0, r: L.r, c: L.c })) };
}
