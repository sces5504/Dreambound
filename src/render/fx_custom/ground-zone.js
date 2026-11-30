// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「持續危險地面」——半徑 radius 的橢圓地面（同預警的 0.8 壓扁），
// 內部是緩慢翻動的遞色斑塊，外緣一圈往前爬的亮邊，裡面不斷冒出小火星／碎光。循環特效：由播放器的 hold／life 結束。
// pixelfx 沒有可以依半徑縮放的循環地面特效（poison-cloud、toxic-puddle 是固定大小的側視霧，會誇大或縮小範圍），
// 所以照 pixelfx 的畫法（有限色階、遞色、俐落像素、p.glow 光層、Particles）做一個可調大小的版本。
// 使用者：持續區域 ink.zone（墨簷哨箭雨、返矛印、晝蝕雙相者的天擊殘留與燃燒地面）、凜冬獵王冰箭柱的冰地（src/content/fx_recipes.js）。
import { Particles, P, Rng, fit, clamp, fract, rand, TAU } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Ground zone",
  desc: "A flat lingering hazard on the floor: a squashed disc of slowly churning dithered blotches, a bright rim with dashes crawling round it, and motes rising from inside.",
  size: [160, 140],
  origin: [80, 70],
  duration: 1.6,
  loop: true,
  fps: 30,
  options: { palette: ["#1a0806", "#4a1408", "#8a2a0c", "#d0561a", "#ff9a3a", "#ffd890", "#ffffff"], radius: 48, motes: 1, seed: 7 },
};

const SQ = 0.8; // 俯視壓扁（跟 vfx 預警的橢圓一樣）
const CELL = 3; // 斑塊的像素格

export function create(o) {
  const C = fit(o.palette, 7), R = new Rng(o.seed), ps = new Particles({ rng: R, sparks: [C[6], C[5], C[4], C[3]] });
  let t = 0, acc = 0;
  return {
    update(dt) {
      t += dt;
      const r = o.radius ?? 48;
      // 冒出的火星／碎光：數量跟面積成正比（motes 倍率）
      acc += dt * Math.min(40, (r * r) / 500) * (o.motes ?? 1);
      while (acc > 1) {
        acc -= 1;
        const a = R.range(0, TAU), d = Math.sqrt(R.range(0, 1)) * r * 0.92;
        ps.spawn(R.chance(0.7) ? P.MOTE : P.SPARK, Math.cos(a) * d, Math.sin(a) * d * SQ, R.range(-6, 6), -R.range(14, 34), R.range(0.35, 0.8), C[R.int(4, 6)], 1);
      }
      ps.update(dt);
    },
    draw(p) {
      const r = (o.radius ?? 48) * (0.7 + 0.3 * clamp(t / 0.18)), ry = r * SQ, S = o.seed | 0;
      const ph = Math.floor(t * 6); // 斑塊每 1/6 秒翻動一次（像素藝術的節奏，不連續漸變）
      p.shade(-r, -ry, r, ry, (x, y, out) => {
        const dx = x / r, dy = y / ry, d2 = dx * dx + dy * dy;
        if (d2 > 1) return;
        const d = Math.sqrt(d2);
        // 外緣亮邊：一圈往前爬的虛線
        if (d > 0.9) {
          const ang = Math.atan2(dy, dx), on = fract((ang / TAU) * Math.max(8, Math.round(r / 5)) - t * 0.8) < 0.55;
          out.c = on ? C[5] : C[3];
          out.a = on ? 0.95 : 0.6;
          if (on) { out.l = C[4]; out.k = 0.25; }
          return;
        }
        // 內部：一格一格的遞色斑塊，越靠中心越暗、越外面越亮
        const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
        const n = rand(cx, cy, S) * 0.6 + rand(cx, cy, ph + S * 7) * 0.4;
        const k = n * 0.7 + d * 0.5;
        out.c = k > 0.95 ? C[4] : k > 0.7 ? C[3] : k > 0.45 ? C[2] : C[1];
        out.a = 0.18 + 0.32 * k;
      });
      p.glow(0, 0, r * 0.9, C[3], 0.12);
      ps.draw(p);
    },
  };
}
