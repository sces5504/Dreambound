// HD-2D 的預警網格（純函式）：場景描述的預警（telegraphs.js describe）→ 貼在地面上的三角形（底色、隨進度長大的內層、外框、閃白）。
// 形狀照模擬的判定：圓 circle、扇 arc、矩形 rect、橢圓 ellipse（src/sim/areas.js shapeHits）；不壓扁，世界 (x, y) ＝ three (x, 高度, y)。
// 呼叫者：three_scene.js（每幀上傳成兩個網格：底色一般混色、外框加亮）、tests/hd2d_telegraphs.test.mjs（外框＝判定的邊）。不用 three.js。

const SEGS = 64; // 整圈的分段數（扇形照角度比例）
const LIFT = 0.02; // 比地面高一點點（不跟地面搶深度）
const LIFT_STEP = 0.0005; // 後畫的預警再高一點點

/**
 * 形狀 → 地面上的外框多邊形。p＝0..1：圓、扇、橢圓的半徑乘 p；矩形從後緣往前長到 p 倍長（跟舊畫面的內層一樣）。
 * 回傳 { center: [x, y]（三角形從這裡展開；扇形＝圓心）, ring: [[x, y], …]（閉合，最後一點不重複） }；不認得的形狀＝null。
 */
export function shapeOutline(s, p = 1) {
  const ring = [];
  if (s.kind === "circle" || s.kind === "ellipse") {
    const rx = (s.kind === "ellipse" ? s.rx ?? s.r : s.r) * p, ry = (s.kind === "ellipse" ? s.ry ?? s.r : s.r) * p;
    for (let i = 0; i < SEGS; i++) { const a = (i / SEGS) * Math.PI * 2; ring.push([s.x + Math.cos(a) * rx, s.y + Math.sin(a) * ry]); }
    return { center: [s.x, s.y], ring };
  }
  if (s.kind === "arc") {
    const r = s.r * p, n = Math.max(4, Math.ceil(((s.halfArc * 2) / (Math.PI * 2)) * SEGS));
    ring.push([s.x, s.y]);
    for (let i = 0; i <= n; i++) { const a = s.dir - s.halfArc + (i / n) * s.halfArc * 2; ring.push([s.x + Math.cos(a) * r, s.y + Math.sin(a) * r]); }
    return { center: [s.x, s.y], ring };
  }
  if (s.kind === "rect") {
    const c = Math.cos(s.dir), sn = Math.sin(s.dir);
    const back = (s.offset ?? 0) - s.length / 2, front = back + s.length * p, hw = s.width / 2;
    const at = (u, v) => [s.x + c * u - sn * v, s.y + sn * u + c * v];
    ring.push(at(back, -hw), at(front, -hw), at(front, hw), at(back, hw));
    const mid = (back + front) / 2;
    return { center: at(mid, 0), ring };
  }
  return null;
}

/** 多邊形每一點往裡縮 w（相鄰兩邊的法線取斜接，最多 3w）。順逆時針都可以。 */
function insetRing(ring, w) {
  const n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % n]; area += ax * by - bx * ay; }
  const sgn = area >= 0 ? 1 : -1; // 逆時針（面積為正）時，邊的左手邊是裡面
  const normal = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1; return [(-dy / d) * sgn, (dx / d) * sgn]; };
  return ring.map((pt, i) => {
    const n1 = normal(ring[(i - 1 + n) % n], pt), n2 = normal(pt, ring[(i + 1) % n]);
    let mx = n1[0] + n2[0], my = n1[1] + n2[1];
    const ml = Math.hypot(mx, my);
    if (ml < 1e-6) { mx = n1[0]; my = n1[1]; } else { mx /= ml; my /= ml; }
    const cos = mx * n1[0] + my * n1[1];
    const k = Math.min(3 * w, w / Math.max(cos, 1e-3));
    return [pt[0] + mx * k, pt[1] + my * k];
  });
}

/** 收三角形的小工具：頂點 (x, 高度, y)＋每個頂點的顏色 [r, g, b, a]（0..1）。 */
function bucket() {
  const pos = [], col = [];
  return {
    tri(a, b, c, h, rgba) { for (const v of [a, b, c]) { pos.push(v[0], h, v[1]); col.push(rgba[0], rgba[1], rgba[2], rgba[3]); } },
    done: () => ({ positions: new Float32Array(pos), colors: new Float32Array(col) }),
  };
}
const unit = (c) => [c[0] / 255, c[1] / 255, c[2] / 255, c[3]];

/**
 * 預警清單（畫的順序）→ { fill, edge }，各是 { positions: Float32Array（x, 高度, y）, colors: Float32Array（r, g, b, a） }。
 * fill＝底色＋內層（一般混色）；edge＝外框＋閃白（加亮混色，代替舊畫面發光層的泛光）。
 */
export function telegraphMesh(list) {
  const fill = bucket(), edge = bucket();
  list.forEach((tele, i) => {
    const h = LIFT + i * LIFT_STEP;
    const full = shapeOutline(tele.shape, 1);
    if (!full) return;
    const fan = (o, rgba, hh) => { for (let k = 0; k < o.ring.length; k++) fill.tri(o.center, o.ring[k], o.ring[(k + 1) % o.ring.length], hh, rgba); };
    fan(full, unit(tele.fill), h);
    if (tele.inner && tele.p > 0) fan(shapeOutline(tele.shape, tele.p), unit(tele.inner), h + LIFT_STEP / 2);
    const inner = insetRing(full.ring, tele.edgeWidth);
    const ribbon = (rgba) => {
      for (let k = 0; k < full.ring.length; k++) {
        const k2 = (k + 1) % full.ring.length;
        edge.tri(full.ring[k], full.ring[k2], inner[k2], h, rgba);
        edge.tri(full.ring[k], inner[k2], inner[k], h, rgba);
      }
    };
    ribbon(unit(tele.edge));
    if (tele.flash > 0) ribbon([1, 1, 1, tele.flash]);
  });
  return { fill: fill.done(), edge: edge.done() };
}
