// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：往右（angle 方向）飛的月牙斬波（裂袖刀影、燧紋守者的斬波投射物）。
// pixelfx 的刀光都是一次性的揮擊，沒有「會飛的斬波」，所以用 painter.arc 畫月牙＋遞色殘影＋飛散碎光。循環特效。
import { Particles, P, Rng, fit, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Crescent wave",
  desc: "A flying crescent of slash energy: a white leading edge, a palette-banded body, dithered after-images and shed motes.",
  size: [80, 60],
  origin: [40, 30],
  duration: 0.5,
  loop: true,
  fps: 30,
  options: { palette: ["#0e0a1c", "#2a1f50", "#5a46a0", "#9a86e0", "#d8ccff", "#ffffff"], seed: 4, radius: 10 },
};

export function create(o) {
  const C = fit(o.palette, 6), R = new Rng(o.seed), ps = new Particles({ rng: R });
  let t = 0, acc = 0;
  return {
    update(dt) {
      t += dt;
      acc += dt;
      while (acc > 0.04) { acc -= 0.04; ps.spawn(P.SPARK, R.range(-6, 0), R.range(-o.radius, o.radius), -R.range(20, 60), R.range(-15, 15), R.range(0.15, 0.3), C[R.int(3, 5)]); }
      ps.update(dt);
    },
    draw(p) {
      const r = o.radius ?? 10, pulse = 1 + 0.08 * Math.sin(t * 30);
      // 殘影（往後、較暗、遞色）
      for (let i = 2; i >= 1; i--) p.arc(-i * 4, 0, r * pulse, (u) => 3 * Math.sin(Math.PI * u), -1.15, 1.15, C[3 - i + 1], 0.75 - i * 0.25);
      // 本體：外緣白、內側本色
      p.arc(0, 0, r * pulse, (u) => 1 + 3.5 * Math.sin(Math.PI * u), -1.2, 1.2, (u, v) => (v > 0.7 ? WHITE : v > 0.35 ? C[4] : C[3]));
      p.glow(r * 0.6, 0, r * 1.4, C[3], 0.35);
      ps.draw(p, "front");
    },
  };
}
