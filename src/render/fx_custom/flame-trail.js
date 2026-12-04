// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：衝刺留在身後的「火焰拖影」——放在衝刺起點、朝 angle 方向，
// 英雄（衝刺頭）經過的地方冒出往上竄的火舌，越早經過的越先縮小熄滅，留下幾顆往上飄的餘燼。
// 選項：distance（衝刺距離，像素）、seconds（衝刺時間）、width（拖影寬，像素）、aim（衝刺方向；不用 painter 旋轉，火舌永遠往畫面上方竄）。衝刺頭的位置照 easeOutQuad（同 skill_kit.dashAction 預設）。
// 使用者：灼步突進 skill.searing_charge（使用者 2026-12-04：「加一個火焰的拖影在身後」）。
import { Rng, fit, clamp, ease, rand } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Flame trail",
  desc: "A dash's trail of fire: flames lick up wherever the dasher passes, the oldest shrink out first, leaving embers drifting up.",
  size: [260, 120],
  origin: [20, 80],
  duration: 1.2,
  loop: false,
  fps: 30,
  options: { palette: ["#3a0a04", "#8a1e08", "#d84a14", "#ff8a2a", "#ffc24a", "#fff0b0"], distance: 80, seconds: 0.25, width: 10, seed: 3 },
};

const LIFE = 0.55; // 每一段火舌燒多久

export function create(o) {
  const C = fit(o.palette, 6), S = o.seed | 0, R = new Rng(o.seed);
  const D = clamp(o.distance ?? 80, 8, 320), T = Math.max(0.05, o.seconds ?? 0.25), Wd = clamp(o.width ?? 10, 4, 30);
  const passAt = (x) => { const k = clamp(x / D); return T * (1 - Math.sqrt(1 - k)); }; // easeOutQuad 的反函數：衝刺頭什麼時候到 x
  const n = Math.max(6, Math.round(D / 3.5));
  const tongues = Array.from({ length: n }, (_, i) => ({ x: (i + R.range(0.1, 0.9)) * (D / n), y: R.range(-0.5, 0.5) * Wd, h: R.range(9, 17), ph: R.range(0, 6) }));
  const ca = Math.cos(o.aim ?? 0), sa = Math.sin(o.aim ?? 0), at = (g) => [ca * g.x - sa * g.y, sa * g.x + ca * g.y]; // 路徑座標 → 畫面座標
  let t = 0;
  return {
    update(dt) { t += dt; },
    draw(p) {
      const head = D * ease.outQuad(clamp(t / T));
      for (const g of tongues) {
        if (g.x > head) continue;
        const age = t - passAt(g.x), u = age / LIFE;
        const [gx, gy] = at(g);
        if (u >= 1) {
          // 餘燼：熄掉之後往上飄一點
          const e = (age - LIFE) / 0.4;
          if (e < 1 && rand(Math.round(g.x), S, 1) < 0.5) p.dot(gx + Math.sin(e * 4 + g.ph) * 2, gy - 4 - e * 14, e < 0.5 ? C[4] : C[2], 1 - e);
          continue;
        }
        const h = g.h * (u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85) * (0.8 + 0.2 * Math.sin(t * 20 + g.ph));
        for (let j = 0; j < h; j++) {
          const v = j / Math.max(1, h), w = Math.max(0, 2.4 * (1 - v));
          const sway = Math.sin(t * 14 + g.ph + j * 0.4) * v * 1.5;
          const c = v < 0.25 ? C[5] : v < 0.5 ? C[4] : v < 0.8 ? C[3] : C[2];
          for (let k = -Math.round(w); k <= Math.round(w); k++) p.dot(gx + k + sway, gy - j, Math.abs(k) >= w ? C[2] : c, 1 - u * 0.4);
        }
        if (u < 0.5) p.glow(gx, gy - 3, 10, C[3], 0.35 * (1 - u * 2));
      }
    },
  };
}
