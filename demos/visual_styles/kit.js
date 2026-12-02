// 外觀樣板的共用繪圖工具：在 PixelBuffer 上加「依風格自動上明暗、描邊」的圖形，以及動作用的小工具。
// 重點：角色的畫法只寫「形狀＋底色」，明暗幾階、外框怎麼描、動作多滑順都交給風格設定（profiles.js）決定，
// 所以同一份角色畫法可以套三種風格，選定後所有角色也會自動一致。
// 呼叫者：fig_heroes.js、fig_enemies.js、demo.js。做法紀錄在 docs/VISUAL_STYLE.md。
import { PixelBuffer, mix, pack } from "../../src/render/pixel.js";

/** ImageData 的 32 位元像素 → "#rrggbb"。 */
export function unpack(v) {
  return "#" + ((1 << 24) | ((v & 255) << 16) | (((v >> 8) & 255) << 8) | ((v >> 16) & 255)).toString(16).slice(1);
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/** 一張依風格上色的畫布。P＝風格設定（profiles.js）。 */
export class Sheet extends PixelBuffer {
  constructor(w, h, P) {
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
 * 姿勢 → 動作量（每個風格共用同一組量，只是幅度與滑順度不同）。
 * pose: { state: "idle"|"walk"|"windup"|"attack"|"recover"|"hit", t: 這個狀態的進度 0..1, time: 秒 }
 * 回傳：stride 跨步(-1..1)、bob 上下(0..1)、breathe 呼吸(-1..1)、lag 布料／頭髮落後(-1..1)、
 *       swing 出手(-1＝收到底、+1＝打出去)、crouch 蹲低(0..1)、flinch 受擊後縮(0..1)
 */
export function motion(pose, P) {
  let time = pose.time ?? 0;
  if (P.fps) time = Math.floor(time * P.fps) / P.fps; // 低影格數：像素動畫的頓感
  const st = pose.state, t = clamp(pose.t ?? 0, 0, 1);
  const ease = (x) => x * x * (3 - 2 * x);
  const walk = st === "walk";
  const w = time * Math.PI * 2 * 1.7;
  let swing = 0, crouch = 0;
  if (st === "windup") { swing = -ease(t); crouch = ease(t); }
  else if (st === "attack") { swing = -1 + (2 + P.overshoot) * (1 - (1 - t) * (1 - t)); crouch = 1 - t; }
  else if (st === "recover") { swing = (1 + P.overshoot) * (1 - ease(t)); }
  return {
    time, walk, swing, crouch,
    stride: walk ? Math.sin(w) : 0,
    bob: walk ? Math.abs(Math.sin(w)) : 0,
    breathe: Math.sin(time * 2.6),
    lag: (walk ? Math.sin(w - 1.1) : Math.sin(time * 1.7 - 0.9) * 0.4) * P.lag - swing * 0.6 * P.lag,
    flinch: st === "hit" ? 1 - t : 0,
  };
}
