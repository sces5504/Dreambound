// HD-2D 的「地面記號」（純函式）：貼在地面上的細環、圓片、線（獵人與幻膚腳下的環、靈薄獄首領的圓片與虛線環、心錨的圈）
// → 三角形（x, 高度, y）＋每個頂點的顏色。形狀是地面上真的圓（鏡頭產生遠近），不是 1.10 假斜視壓扁的橢圓。
// 呼叫者：marks_special.js 產生記號（場景描述的 groundMarks）；three_scene.js 每幀轉成兩個網格（一般混色、加亮混色）；tests/hd2d_room_objects.test.mjs。不用 three.js。
// 記號：{ shape: "ring"|"disc"|"line", x, y, r（半徑，世界單位）, w（線寬，世界單位）, color: [r, g, b, a]（0–255、a 0–1）, glow?（true＝加亮混色：舊畫面發光層的東西）,
//         dash?: [實線長, 空白長, 起點偏移]（世界單位，只給 ring）, x1, y1（line 的另一端） }。
// 房門、出口、傳送祭壇的光不是地面記號：它們是 pixelfx（room_fx.js），畫在特效層。

const SEGS = 48;
const LIFT = 0.025; // 比預警（0.02）高一點點

/** 收三角形的小工具。 */
function bucket() {
  const pos = [], col = [];
  return {
    tri(a, b, c, rgba) { for (const v of [a, b, c]) { pos.push(v[0], LIFT, v[1]); col.push(rgba[0], rgba[1], rgba[2], rgba[3]); } },
    quad(a, b, c, d, rgba) { this.tri(a, b, c, rgba); this.tri(a, c, d, rgba); },
    done: () => ({ positions: new Float32Array(pos), colors: new Float32Array(col) }),
  };
}
const unit = (c) => [c[0] / 255, c[1] / 255, c[2] / 255, c[3] ?? 1];

/** 一段圓環（a0..a1 弧度），內外半徑 r0、r1。 */
function arcBand(b, m, r0, r1, a0, a1, rgba) {
  const n = Math.max(2, Math.ceil(((a1 - a0) / (Math.PI * 2)) * SEGS));
  for (let i = 0; i < n; i++) {
    const p = a0 + ((a1 - a0) * i) / n, q = a0 + ((a1 - a0) * (i + 1)) / n;
    const at = (a, r) => [m.x + Math.cos(a) * r, m.y + Math.sin(a) * r];
    b.quad(at(p, r1), at(q, r1), at(q, r0), at(p, r0), rgba);
  }
}

/** 記號清單 → { fill, glow }，各是 { positions, colors }（Float32Array）。 */
export function groundMarksMesh(list) {
  const fill = bucket(), glow = bucket();
  for (const m of list ?? []) {
    const b = m.glow ? glow : fill, rgba = unit(m.color);
    if (m.shape === "disc") arcBand(b, m, 0, m.r, 0, Math.PI * 2, rgba);
    else if (m.shape === "ring") {
      const r0 = Math.max(0, m.r - m.w / 2), r1 = m.r + m.w / 2;
      if (!m.dash) { arcBand(b, m, r0, r1, 0, Math.PI * 2, rgba); continue; }
      const [on, off, start = 0] = m.dash, period = on + off, C = Math.PI * 2 * m.r;
      for (let s = -(((start % period) + period) % period); s < C; s += period) {
        const a0 = Math.max(0, s), a1 = Math.min(C, s + on);
        if (a1 > a0) arcBand(b, m, r0, r1, a0 / m.r, a1 / m.r, rgba);
      }
    } else if (m.shape === "line") {
      const dx = m.x1 - m.x, dy = m.y1 - m.y, d = Math.hypot(dx, dy) || 1, nx = (-dy / d) * m.w / 2, ny = (dx / d) * m.w / 2;
      b.quad([m.x + nx, m.y + ny], [m.x1 + nx, m.y1 + ny], [m.x1 - nx, m.y1 - ny], [m.x - nx, m.y - ny], rgba);
    }
  }
  return { fill: fill.done(), glow: glow.done() };
}
