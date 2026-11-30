// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：從原點往右（angle 方向）射出的能量光束，長度 length、寬度 width 像素。
// 用在首領光束、刻輪光掃（跟著首領旋轉）、逐光巨軀的光束。pixelfx 的 arcane/arcane-beam 長度固定、從側視人物手上射出，
// 所以照它的畫法（橫向分帶、往前跑的脈衝、白芯、起點閃光、末端噴火花）重寫成可調長度。循環特效：由播放器的 life／hold 結束。
import { Particles, P, Rng, fit, clamp, fract, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Energy beam",
  desc: "A straight beam with banded body, a white core, pulses racing down it, a flaring source and sparks spraying from the end.",
  size: [240, 60],
  origin: [20, 30],
  duration: 0.8,
  loop: true,
  fps: 30,
  options: { palette: ["#1e1206", "#4a2c08", "#86520c", "#c48412", "#f0b424", "#ffe066", "#fff6c4", "#ffffff"], seed: 9, length: 120, width: 8 },
};

export function create(o) {
  const C = fit(o.palette, 8), R = new Rng(o.seed), ps = new Particles({ rng: R });
  let t = 0, acc = 0;
  return {
    update(dt) {
      t += dt;
      acc += dt;
      const L = o.length ?? 120;
      while (acc > 0.03) {
        acc -= 0.03;
        const a = R.range(-1.1, 1.1), sp = R.range(50, 120);
        ps.spawn(P.SPARK, L + R.range(-2, 2), R.range(-2, 2), Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.15, 0.3), C[R.int(5, 7)]);
      }
      ps.update(dt);
    },
    draw(p) {
      const L = o.length ?? 120, W = Math.max(2, o.width ?? 8), grow = clamp(t / 0.08), w = W * (0.55 + 0.45 * grow), f = Math.floor(t * 30);
      const shim = 1 + 0.12 * Math.sin(t * 40);
      // 外層到內層的分帶：暗 → 本色 → 白芯（像素藝術：選色不混色，邊緣用遞色）
      p.beam(0, 0, L, 0, w * shim, (u, v) => (v < 0.25 ? WHITE : v < 0.5 ? C[6] : v < 0.75 ? C[5] : C[3]), (u, v) => (v > 0.85 ? 0.55 : 1));
      // 往前跑的脈衝
      for (let i = 0; i < 4; i++) {
        const u = fract(t * 2.4 + i / 4), x = u * L;
        p.beam(x - 6, 0, x + 6, 0, w * 1.25, (uu, v) => (v < 0.5 ? WHITE : C[6]), (uu, v) => (v > 0.7 ? 0.5 : 0.9));
      }
      // 起點與末端閃光
      const fl = f % 2 ? 1 : 0.8;
      p.circle(0, 0, w * 0.75 * fl, (d) => (d < 0.5 ? WHITE : C[6]));
      p.circle(L, 0, w * 0.6 * fl, (d) => (d < 0.4 ? WHITE : C[5]));
      p.glowLine(0, 0, L, 0, w * 1.6, C[4], 0.35);
      p.glow(0, 0, w * 3, C[5], 0.5);
      p.glow(L, 0, w * 2.4, C[5], 0.45);
      ps.draw(p, "front");
    },
  };
}
