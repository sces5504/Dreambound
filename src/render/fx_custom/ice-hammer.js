// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「冰槌砸下」——一柄巨大的冰槌從高處落到原點（地上的影子越來越大越來越深），
// 正好在 fall 秒砸到地面：白閃、衝擊環、地面裂紋往外放射，槌頭停一下後碎成冰片。原點＝槌頭落點（判定的槌頭中心）。
// pixelfx 的 hammer-smash 是側視的揮擊，轉成俯視會橫躺；這裡用「高度＝往畫面上方偏移」表示落下。
// 選項：size（槌頭寬的一半，像素）、aim（揮出去的方向，弧度：槌柄往反方向伸回施放者）、fall（落下秒數）、palette。
// 使用者：冰川巨槌 skill.glacial_hammer 的起手（src/content/batches/memories_common_rare_a.js；fall＝施放 0.1＋延遲 0.35）。規則：docs/FX_PIPELINE.md。
import { Particles, Lights, P, Rng, fit, clamp, ease, rand, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Ice hammer",
  desc: "Top-down giant ice hammer dropping onto its origin: the shadow grows, the head lands exactly at `fall`, then a white flash, a shock ring, radiating ground cracks and the head shattering into shards.",
  size: [220, 220],
  origin: [110, 140],
  duration: 1.25,
  loop: false,
  fps: 30,
  options: {
    palette: ["#0c1a2c", "#1e3c5c", "#3c6e96", "#6aa8d0", "#a8dcf4", "#e4f6ff", "#ffffff"],
    size: 28,
    aim: 0,
    fall: 0.45,
    seed: 5,
  },
};

const HOLD = 0.14; // 槌頭砸進地面後停多久才碎

export function create(o) {
  const C = fit(o.palette, 7), Rg = new Rng(o.seed), S = Math.max(10, o.size ?? 28), aim = o.aim ?? 0, FALL = Math.max(0.1, o.fall ?? 0.45);
  const ps = new Particles({ rng: Rg }), lights = new Lights();
  const ax = Math.cos(aim), ay = Math.sin(aim), nx = -ay, ny = ax; // 揮出方向與槌頭的橫向（槌頭橫在揮出方向上）
  const H = S * 3.2; // 起始高度（像素，往畫面上方）
  // 地面裂紋：7 條鋸齒線，從落點往外
  const cracks = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2 + Rg.range(-0.3, 0.3), len = S * Rg.range(1.2, 2.1), pts = [[0, 0]];
    for (let k = 1; k <= 5; k++) { const r = (len * k) / 5, j = Rg.range(-0.35, 0.35); pts.push([Math.cos(a + j) * r, Math.sin(a + j) * r * 0.75]); }
    return pts;
  });
  let t = 0, landed = false, shattered = false;
  const height = () => H * (1 - ease.inQuad(clamp(t / FALL)));

  /** 槌頭：橫在揮出方向上的冰塊（長 2S、厚 0.9S），上面亮、下面暗、邊緣白光；z＝離地高度。 */
  const drawHead = (p, z, a = 1) => {
    const L = S, W = S * 0.45, cy = -z;
    const pts = [[-L, -W], [L, -W], [L, W], [-L, W]].map(([u, v]) => [nx * u + ax * v, ny * u + ay * v + cy]);
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    p.shade(Math.floor(Math.min(...xs)) - 1, Math.floor(Math.min(...ys)) - 1, Math.ceil(Math.max(...xs)) + 1, Math.ceil(Math.max(...ys)) + 1, (x, y, out) => {
      const dx = x, dy = y - cy, u = dx * nx + dy * ny, v = dx * ax + dy * ay;
      if (Math.abs(u) > L || Math.abs(v) > W) return;
      const edge = Math.min(L - Math.abs(u), W - Math.abs(v));
      const facet = rand(Math.floor(u / 5), Math.floor(v / 5), 3); // 冰的切面
      out.c = edge < 1.5 ? C[6] : dy < -W * 0.3 ? (facet > 0.5 ? C[5] : C[4]) : facet > 0.6 ? C[4] : C[3];
      out.a = a;
    });
    // 槌柄：從槌頭中間往施放者方向伸回去（越高越往上斜）
    const hx = -ax * S * 2.2, hy = -ay * S * 2.2 - z - S * 0.8;
    p.beam(0, cy, hx, hy, 3, C[2], a);
    p.line(0, cy - 1, hx, hy - 1, C[4], a * 0.8);
  };

  return {
    update(dt) {
      t += dt;
      if (t < FALL) { // 落下時槌頭邊上拖出的冰霧
        const z = height();
        if (Rg.next() < 0.7) ps.spawn(P.VAPOUR, nx * Rg.range(-S, S), -z + Rg.range(-4, 4), 0, Rg.range(-30, -10), Rg.range(0.2, 0.35), C[4], 0.6);
      }
      if (!landed && t >= FALL) {
        landed = true;
        lights.add(0, 0, S * 2.4, C[5], 0.55, 0.45);
        for (let k = 0; k < 26; k++) { // 撞擊的冰屑往四周飛
          const a = Rg.range(0, Math.PI * 2), sp = Rg.range(60, 170);
          ps.spawn(k % 3 ? P.FLAKE : P.SPARK, Math.cos(a) * S * 0.5, Math.sin(a) * S * 0.3, Math.cos(a) * sp, Math.sin(a) * sp * 0.7 - 40, Rg.range(0.3, 0.6), C[4 + Rg.int(0, 2)], 1);
        }
      }
      if (!shattered && t >= FALL + HOLD) {
        shattered = true;
        for (let k = 0; k < 22; k++) { // 槌頭碎成冰片
          const u = Rg.range(-S, S), sp = Rg.range(30, 110), a = Math.atan2(Rg.range(-1, 0.3), u / S);
          ps.spawn(P.FLAKE, nx * u, ny * u, Math.cos(a) * sp, Math.sin(a) * sp - 30, Rg.range(0.35, 0.7), C[5 - Rg.int(0, 1)], 1.2);
        }
        for (let k = 0; k < 10; k++) ps.spawn(P.VAPOUR, Rg.range(-S, S), Rg.range(-S * 0.4, S * 0.4), Rg.range(-15, 15), Rg.range(-25, -5), Rg.range(0.4, 0.7), C[5], 0.8);
      }
      ps.update(dt);
      lights.update(dt);
    },
    draw(p) {
      const k = clamp(t / FALL);
      // 影子：越接近地面越大越深
      if (t < FALL + HOLD) p.ellipse(0, 0, S * (0.5 + 0.6 * k), S * (0.25 + 0.3 * k), C[0], 0.15 + 0.4 * k);
      if (t >= FALL) {
        const q = t - FALL;
        // 地面裂紋：一下子裂開，慢慢淡掉
        const ca = 1 - clamp((q - 0.35) / 0.45), grow = clamp(q / 0.08);
        if (ca > 0) for (const pts of cracks) {
          const n = Math.max(1, Math.round((pts.length - 1) * grow));
          for (let i = 0; i < n; i++) { p.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], C[1], ca * 0.9); p.line(pts[i][0], pts[i][1] - 1, pts[i + 1][0], pts[i + 1][1] - 1, C[4], ca * 0.6); }
        }
        // 衝擊環（壓扁的圓：地面透視）與白閃
        const rk = ease.outCubic(clamp(q / 0.3)), ra = 1 - clamp(q / 0.3);
        if (ra > 0) { p.ellipse(0, 0, S * (0.6 + 1.6 * rk), S * (0.35 + 0.9 * rk), C[5], ra * 0.25); p.ring(0, 0, S * (0.6 + 1.6 * rk), 2, C[6], ra * 0.9); }
        if (q < 0.08) p.glow(0, 0, S * 1.4, WHITE, 0.7 * (1 - q / 0.08));
      }
      ps.draw(p, "back");
      if (t < FALL + HOLD) drawHead(p, t < FALL ? height() : 0, 1);
      if (t < FALL && t > FALL * 0.4) { // 快落地時的速度線
        const z = height();
        for (let i = -2; i <= 2; i++) p.line(nx * i * S * 0.4, -z - S * 0.6, nx * i * S * 0.4, -z - S * 0.6 - S * 0.9, C[5], 0.35);
      }
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}
