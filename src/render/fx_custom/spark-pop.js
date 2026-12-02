// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「小爆點」——地面上半徑 radius 的一下亮光：
// 先一格白色的實心小圓，接著一圈往外擴的細環（同預警的 0.8 壓扁），幾顆短短飛出去的碎光與兩三顆往上飄的光點。
// pixelfx 的命中特效（zap-hit、hit-flash、small-explosion…）大小固定，放在半徑 0.35 格的爆點上會比判定大好幾倍、蓋住角色，
// 所以照 pixelfx 的畫法（有限色階、俐落像素、p.glow 光層）做一個依半徑縮放的版本。
// 使用者：逐風幼影的連環爆點（src/content/fx_recipes.js 的 ENEMY_FX["enemy.gustling"]；使用者指示 2026-12-02「特效重做」）。
import { fit, clamp, rand, TAU } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Spark pop",
  desc: "A small pop of light on the floor: a one-frame white disc, a thin squashed ring that spreads past the radius and breaks up, a few chips flung outward and two or three motes drifting up.",
  size: [96, 96],
  origin: [48, 56],
  duration: 0.42,
  loop: false,
  fps: 30,
  options: { palette: ["#101830", "#28407a", "#5a8ad8", "#a8d8ff", "#fff4fa", "#ffffff"], radius: 8, seed: 3 },
};

const SQ = 0.8; // 俯視壓扁（跟 vfx 預警的橢圓一樣）

export function create(o) {
  const C = fit(o.palette, 6), S = o.seed | 0;
  let t = 0;
  return {
    update(dt) { t += dt; },
    draw(p) {
      const r = Math.max(3, o.radius ?? 8), k = clamp(t / 0.3);
      // 1. 白色實心小圓（前兩格）
      if (t < 0.07) {
        const rr = r * (t < 0.035 ? 0.55 : 0.8);
        p.shade(-rr, -rr * SQ, rr, rr * SQ, (x, y, out) => {
          const d = (x / rr) ** 2 + (y / (rr * SQ)) ** 2;
          if (d > 1) return;
          out.c = d < 0.45 ? C[5] : C[4]; out.a = 1; out.l = C[3]; out.k = 0.5;
        });
      }
      // 2. 往外擴的細環：0.6r → 1.25r，越外面越暗、越破碎
      if (t > 0.03 && k < 1) {
        const R = r * (0.6 + 0.65 * Math.sqrt(k)), ry = R * SQ, w = k < 0.4 ? 2 : 1;
        const col = k < 0.3 ? C[4] : k < 0.65 ? C[3] : C[2];
        p.shade(-R - 1, -ry - 1, R + 1, ry + 1, (x, y, out) => {
          const d = Math.hypot(x / R, y / ry);
          if (d > 1 || d < 1 - w / R) return;
          if (k > 0.5 && rand(Math.floor(Math.atan2(y, x) * 5), S) < (k - 0.5) * 1.6) return; // 後半段一段一段斷掉
          out.c = col; out.a = 1 - k * 0.5;
        });
      }
      // 3. 飛出去的碎光（6 顆，短）
      for (let i = 0; i < 6; i++) {
        const life = 0.2 + rand(i, S, 1) * 0.14;
        if (t > life) continue;
        const a = (i / 6) * TAU + rand(i, S, 2) * 0.8, u = t / life, d = r * (0.5 + (1.3 + rand(i, S, 3)) * (1 - (1 - u) ** 2));
        p.px(Math.cos(a) * d, Math.sin(a) * d * SQ - Math.sin(u * Math.PI) * 3, u < 0.5 ? C[5] : C[3]);
      }
      // 4. 往上飄的光點（3 顆，慢慢熄掉）
      for (let i = 0; i < 3; i++) {
        const t0 = 0.05 + i * 0.04, u = (t - t0) / 0.32;
        if (u < 0 || u > 1) continue;
        p.dot((rand(i, S, 4) - 0.5) * r * 1.2, -2 - u * (7 + rand(i, S, 5) * 5), u < 0.6 ? C[4] : C[3], 1 - u * 0.6);
      }
      p.glow(0, 0, r * 1.6, C[3], 0.3 * (1 - k));
    },
  };
}
