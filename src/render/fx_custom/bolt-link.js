// 自製 pixelfx 模組（同 vendor/pixelfx 的 meta／create／draw 介面，見 docs/FX_PIPELINE.md「自製特效」）：
// 兩點之間的閃電鏈（精華的連鎖閃電、熔脊的連鎖點燃）。原點＝起點，往右（angle 方向）length 像素是終點。
// pixelfx 的 lightning/chain-lightning 是固定三個目標的側視動作，不能接任意兩點，所以用它的 _lib（zigzag／stroke）畫。
import { Rng, rng, fit, clamp, WHITE } from "../../vendor/pixelfx/core/index.js";
import { VOLT, zigzag, stroke, crackle } from "../../vendor/pixelfx/fx/lightning/_lib.js";

export const meta = {
  name: "Bolt link",
  desc: "A bolt snaps between two points, re-strikes every other frame, flickers and lets go; both ends crackle.",
  size: [200, 80],
  origin: [20, 40],
  duration: 0.4,
  loop: false,
  fps: 30,
  options: { palette: VOLT, seed: 5, length: 80 },
};

export function create(o) {
  const C = fit(o.palette, 8), R = new Rng(o.seed);
  const jag = R.range(0.16, 0.24);
  let t = 0;
  return {
    update(dt) { t += dt; },
    draw(p) {
      const f = Math.floor(t * 30 + 1e-4), L = Math.max(6, o.length ?? 80);
      const k = t < 0.05 ? 1 : t < 0.22 ? (f % 2 ? 0.7 : 1) : 0.6 * (1 - clamp((t - 0.22) / 0.18));
      if (k <= 0.02) return;
      const r = rng(o.seed, 3, f >> 1);
      stroke(p, zigzag(r, 0, 0, L, 0, jag, 0.25), k, C, t < 0.06 ? 0.95 : 0.7, { hero: t < 0.04, light: 0.45 });
      for (const ex of [0, L]) {
        const r2 = rng(o.seed, 7 + ex, f);
        for (let i = 0; i < 3; i++) {
          const a = r2.range(0, Math.PI * 2), d = r2.range(3, 7);
          crackle(p, zigzag(r2, ex, 0, ex + Math.cos(a) * d, Math.sin(a) * d, 0.5, 0), k * 0.8, C, 0.25);
        }
        p.circle(ex, 0, 2 * k + 0.5, k > 0.5 ? WHITE : C[5]);
        p.glow(ex, 0, 12, C[4], 0.5 * k);
      }
    },
  };
}
