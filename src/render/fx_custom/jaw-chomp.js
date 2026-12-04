// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「巨顎咬合」——兩排帶尖牙的顎以原點為軸心，先張到扇形兩邊，
// 再猛力往中線咬合（扇形裡的東西被往內吸），咬到底時迸出白光、碎屑與血滴，顎咬住停一下再散成點消失。
// 選項：radius（像素，顎長）、halfArc（張開的半角）、aim（朝向）、openTime（張嘴秒數）、holdOpen（張著等幾秒再咬）。
// 原本用 custom/arc-sweep（扇形掃光＋重擊星芒）看不出「吞噬」（使用者 2026-12-04：「巨顎吞噬特效太簡略，沒有吞噬的感覺」）。
// 使用者：巨顎吞噬 skill.big_chomp（src/content/batches/memories_rare_b.js）。
import { Particles, P, Rng, fit, clamp, ease, rand, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Jaw chomp",
  desc: "Top-down giant bite: two toothed jaws hinged at the origin gape to the edges of the fan, then slam shut on the centre line, sucking motes inward; a white crunch, chips and blood burst out, the jaws hold and break into dots.",
  size: [220, 220],
  origin: [110, 110],
  duration: 1.6,
  loop: false,
  fps: 30,
  options: {
    palette: ["#14060a", "#3a0e18", "#7a1a28", "#c03040", "#f07a70", "#ffd6c8", "#ffffff"],
    teeth: ["#3a3530", "#8a8274", "#d8d0c0", "#fffaf0"],
    radius: 64,
    halfArc: Math.PI / 2,
    aim: 0,
    seed: 4,
  },
};

const SNAP = 0.07, HOLD = 0.16, FADE = 0.3; // 咬合、咬住、散掉（張嘴時間 openTime＋張著等 holdOpen 由選項給）

export function create(o) {
  const C = fit(o.palette, 7), T = fit(o.teeth, 4), Rg = new Rng(o.seed), S = o.seed | 0;
  const R = clamp(o.radius ?? 64, 16, 160), half = clamp(o.halfArc ?? Math.PI / 2, 0.2, Math.PI * 0.75), aim = o.aim ?? 0;
  const ps = new Particles({ rng: Rg, ground: () => 0 });
  const OPEN_T = clamp(o.openTime ?? 0.1, 0.03, 1), OPEN = OPEN_T + clamp(o.holdOpen ?? 0, 0, 1); // OPEN＝開始咬合的時間（讓咬到底對上傷害）
  const nT = Math.max(4, Math.round(R / 11)); // 每排牙數
  let t = 0, bit = false;
  // 顎張開的角度（離中線）：0 → half（張開）→ 0.06（咬合）
  const gape = () => (t < OPEN ? half * ease.outQuad(Math.min(1, t / OPEN_T)) : t < OPEN + SNAP ? half - (half - 0.06) * ease.inQuad((t - OPEN) / SNAP) : 0.06);
  const fade = () => clamp((t - OPEN - SNAP - HOLD) / FADE);
  return {
    update(dt) {
      t += dt;
      // 張嘴期間：扇形裡的光點被往軸心吸
      if (t < OPEN + SNAP && Rg.chance(0.7)) {
        const a = aim + Rg.range(-half, half) * 0.9, d = Rg.range(R * 0.5, R * 1.05), sp = Rg.range(120, 220);
        ps.spawn(P.MOTE, Math.cos(a) * d, Math.sin(a) * d, -Math.cos(a) * sp, -Math.sin(a) * sp, Rg.range(0.15, 0.25), C[4], 0.8);
      }
      if (!bit && t >= OPEN + SNAP) {
        bit = true;
        for (let i = 0; i < 22; i++) { // 咬下：碎屑與血往外迸
          const a = aim + Rg.range(-0.9, 0.9), d = Rg.range(R * 0.3, R), sp = Rg.range(60, 200), side = Rg.chance(0.5) ? 1 : -1;
          ps.spawn(i % 3 ? P.MOTE : P.SPARK, Math.cos(aim) * d, Math.sin(aim) * d, Math.cos(a + side * 1.3) * sp, Math.sin(a + side * 1.3) * sp, Rg.range(0.2, 0.45), i % 2 ? C[3] : C[2], 0.9);
        }
      }
      ps.update(dt);
    },
    draw(p) {
      const g = gape(), f = fade(), k = 1 - f;
      if (f >= 1) { ps.draw(p); return; }
      // 嘴裡的暗光（張嘴時）
      if (t < OPEN + SNAP) p.glow(Math.cos(aim) * R * 0.5, Math.sin(aim) * R * 0.5, R * 0.7, C[2], 0.35);
      for (const side of [1, -1]) {
        const a = aim + side * g, ca = Math.cos(a), sa = Math.sin(a), nx = sa * side, ny = -ca * side; // n＝牙齒朝向（朝中線）
        const gum = Math.max(4, R * 0.13);
        // 顎（牙齦）：從軸心附近到前端的粗帶，前端收尖
        const pts = [];
        for (let i = 0; i <= 8; i++) { const u = 0.12 + (i / 8) * 0.88, w = gum * (1 - Math.pow(u, 3) * 0.7); pts.push([ca * R * u - nx * w, sa * R * u - ny * w]); }
        for (let i = 8; i >= 0; i--) { const u = 0.12 + (i / 8) * 0.88; pts.push([ca * R * u, sa * R * u]); }
        if (f < 0.6 || rand(1, S, side) > f) p.poly(pts, (x, y) => (Math.hypot(x, y) > R * 0.85 ? C[4] : C[3]), k);
        // 牙齒：沿顎排成一排的尖三角，朝中線，前段比較大
        for (let i = 0; i < nT; i++) {
          if (f > 0.3 && rand(i, S, side + 5) < f) continue; // 散掉：一顆一顆不見
          const u = 0.2 + (i / (nT - 1)) * 0.75, L = (4 + u * R * 0.17) * (1 + (i % 2) * 0.3), hw = 2 + u * 2.8;
          const bx = ca * R * u, by = sa * R * u;
          p.tri(bx - ca * hw, by - sa * hw, bx + ca * hw, by + sa * hw, bx + nx * L, by + ny * L, (x, y) => (Math.hypot(x - bx, y - by) < L * 0.35 ? T[2] : T[3]), k);
          p.dot(bx + nx * L * 0.8, by + ny * L * 0.8, WHITE, k);
        }
      }
      // 咬到底的白光
      const c = t - OPEN - SNAP;
      if (c >= 0 && c < 0.12) { p.glow(Math.cos(aim) * R * 0.55, Math.sin(aim) * R * 0.55, R * 0.6, C[5], 0.8 * (1 - c / 0.12)); p.glow(Math.cos(aim) * R * 0.55, Math.sin(aim) * R * 0.55, R * 0.25, WHITE, 0.7 * (1 - c / 0.12)); }
      ps.draw(p);
    },
  };
}
