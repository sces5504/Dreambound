// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：往右（angle 方向）飛的大片「劍氣波」——一道寬月牙刃，
// 大小照實際打擊半徑（radius，像素；刃尖到刃尖約 2×radius、前緣在投射物前方約 0.8×radius）。
// custom/crescent-wave 是小斬波（半徑 10 像素、畫布 80×60），放大會被畫布切掉，所以另外做一個大的。
// side（1／-1）：刃的厚邊在哪一側（斷潮架式的左右交替）。循環特效（跟著投射物，投射物消失就收）。
// 使用者：斷潮架式 skill.tide_stance 的暗潮波（src/content/skill_fx_recipes.js）。
import { Particles, P, Rng, fit, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Sword wave",
  desc: "A wide flying blade of slash energy sized to its hit radius: a white leading edge, a banded body thicker on one side, dithered after-images and shed motes.",
  size: [200, 200],
  origin: [100, 100],
  duration: 0.5,
  loop: true,
  fps: 30,
  options: { palette: ["#0e0a1c", "#2a1f50", "#5a46a0", "#9a86e0", "#d8ccff", "#ffffff"], seed: 4, radius: 46, side: 1 },
};

const SPAN = 1.05; // 月牙的半張角（弧度）

export function create(o) {
  const C = fit(o.palette, 6), R = new Rng(o.seed), ps = new Particles({ rng: R });
  let t = 0, acc = 0;
  const r = Math.max(8, Math.min(92, o.radius ?? 46));
  const big = r * 1.15, cx = -big * 0.3; // 圓心放在後面：前緣在 +0.85r 附近、刃尖在 ±r
  const side = o.side < 0 ? -1 : 1;
  /** 刃的厚度：兩端收尖、中間最厚；厚邊偏向 side 那一側。 */
  const thick = (k) => (u) => { const lean = side > 0 ? u : 1 - u; return k * Math.sin(Math.PI * u) ** 0.7 * (0.65 + 0.7 * lean); };
  return {
    update(dt) {
      t += dt;
      acc += dt;
      while (acc > 0.025) { // 沿著刃緣甩出碎光
        acc -= 0.025;
        const a = R.range(-SPAN, SPAN);
        ps.spawn(P.SPARK, cx + Math.cos(a) * big - 2, Math.sin(a) * big, -R.range(30, 90), Math.sin(a) * R.range(5, 25), R.range(0.15, 0.32), C[R.int(3, 5)]);
      }
      ps.update(dt);
    },
    draw(p) {
      const pulse = 1 + 0.04 * Math.sin(t * 28);
      // 殘影：往後三層，越後面越暗、越薄（遞色）
      for (let i = 3; i >= 1; i--) p.arc(cx - i * r * 0.16, 0, big * pulse, thick(r * 0.14), -SPAN, SPAN, C[Math.max(1, 3 - i)], 0.6 - i * 0.15);
      // 本體：外緣白、往內由亮到本色
      p.arc(cx, 0, big * pulse, thick(r * 0.28), -SPAN, SPAN, (u, v) => (v > 0.78 ? WHITE : v > 0.5 ? C[4] : v > 0.22 ? C[3] : C[2]), (u, v) => (v > 0.22 ? 1 : 0.7));
      p.glow(cx + big * 0.9, 0, r * 0.9, C[3], 0.3);
      ps.draw(p, "front");
    },
  };
}
