// 幾何小工具：向量、角度、形狀重疊測試。模擬與顯示層都可用（純函式、無狀態）。
// 座標：x 向右、y 向下（俯視地面），單位「格」(1 格 = 16 像素)。

export const TAU = Math.PI * 2;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
export const dist = (ax, ay, bx, by) => Math.sqrt(dist2(ax, ay, bx, by));
export const angleTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);

/** 把角度包到 (-PI, PI]。 */
export function wrapAngle(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

/** 從 from 轉向 to，最多轉 maxStep 弧度。 */
export function turnToward(from, to, maxStep) {
  const d = wrapAngle(to - from);
  if (Math.abs(d) <= maxStep) return to;
  return from + Math.sign(d) * maxStep;
}

/** 數值量化（讓命令與存檔可重現，例如瞄準座標取到 1/16 格）。 */
export const quantize = (v, step) => Math.round(v / step) * step;

/** 圓與圓是否重疊。 */
export const circleHitsCircle = (ax, ay, ar, bx, by, br) => dist2(ax, ay, bx, by) <= (ar + br) * (ar + br);

/**
 * 扇形（圓弧）命中：圓心 (cx,cy)、半徑 r、朝向 dir、半角 halfArc，目標圓 (tx,ty,tr)。
 */
export function arcHitsCircle(cx, cy, r, dir, halfArc, tx, ty, tr) {
  const d2 = dist2(cx, cy, tx, ty);
  if (d2 > (r + tr) * (r + tr)) return false;
  if (d2 < tr * tr) return true;
  const a = Math.abs(wrapAngle(angleTo(cx, cy, tx, ty) - dir));
  const slack = Math.asin(clamp(tr / Math.sqrt(d2), 0, 1));
  return a <= halfArc + slack;
}

/**
 * 有向矩形命中：從 (ox,oy) 沿 dir 往前，前移 offset，長 length、寬 width。
 */
export function rectHitsCircle(ox, oy, dir, offset, length, width, tx, ty, tr) {
  const c = Math.cos(dir), s = Math.sin(dir);
  const dx = tx - ox, dy = ty - oy;
  const along = dx * c + dy * s - offset;
  const across = -dx * s + dy * c;
  const half = length / 2;
  const cx = clamp(along, -half, half) - along;
  const cy = clamp(across, -width / 2, width / 2) - across;
  return cx * cx + cy * cy <= tr * tr;
}

/** 線段 (ax,ay)-(bx,by) 與圓。 */
export function segmentHitsCircle(ax, ay, bx, by, tx, ty, tr) {
  const vx = bx - ax, vy = by - ay;
  const len2 = vx * vx + vy * vy || 1e-9;
  const t = clamp(((tx - ax) * vx + (ty - ay) * vy) / len2, 0, 1);
  return dist2(ax + vx * t, ay + vy * t, tx, ty) <= tr * tr;
}

/** 圓與軸對齊矩形 (x,y,w,h) 的推出向量；不重疊回傳 null。 */
export function circleRectPush(cx, cy, r, rect) {
  const nx = clamp(cx, rect.x, rect.x + rect.w);
  const ny = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - nx, dy = cy - ny;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return null;
  if (d2 > 1e-9) {
    const d = Math.sqrt(d2);
    return { x: (dx / d) * (r - d), y: (dy / d) * (r - d) };
  }
  // 圓心在矩形內：往最近的邊推
  const left = cx - rect.x, right = rect.x + rect.w - cx, top = cy - rect.y, bottom = rect.y + rect.h - cy;
  const m = Math.min(left, right, top, bottom);
  if (m === left) return { x: -(left + r), y: 0 };
  if (m === right) return { x: right + r, y: 0 };
  if (m === top) return { x: 0, y: -(top + r) };
  return { x: 0, y: bottom + r };
}

/** 橢圓（圓心 cx,cy、水平半徑 rx、垂直半徑 ry）碰到目標圓（tx,ty,tr）：兩軸各加上目標半徑後看是否在橢圓內（近似；迴刃、迴斬契的上下較扁範圍）。 */
export function ellipseHitsCircle(cx, cy, rx, ry, tx, ty, tr) {
  const dx = (tx - cx) / (rx + tr), dy = (ty - cy) / (ry + tr);
  return dx * dx + dy * dy <= 1;
}
