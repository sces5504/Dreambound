// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「寒霜錐」——從原點往 aim 方向噴出一整片扇形的寒氣，
// 大小照判定：radius（半徑，像素）、halfArc（半角，弧度）。前緣很快推到扇形邊緣（翻滾的霜霧＋冰晶風紋），
// 邊緣一圈冒出小冰刺閃白後碎掉，霜霧慢慢沉下散掉。畫法照 vendor ice/frost-breath（MIT，Sprite Fusion 的霧團畫法：
// 霧團＝本體＋偏下的濃核＋受光的頂；風紋＝白頭、淡身、冷尾），改成依判定縮放的扇形、一次播完。
// vendor 的 frost-breath 只有 ±13° 而且不能放大（半角超過 90° 會壞），蓋不到霜擋的錐形（使用者 2026-12-04：「特效要拉伸到打擊範圍」）。
// 使用者：霜盾橫掃 skill.frost_guard（蓄力越久錐形越大，evOpts 給 halfArc）；凝霜扇也可以用。
import { Rng, fit, fbm, clamp, ease, mix, rand, WHITE, TAU } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Frost cone",
  desc: "Top-down blast of frost filling a fan sized to its hit area: a rolling front of frost haze and wind streaks races out to the rim, a ring of little ice spikes pops up along the edge, flashes and shatters, and the haze sinks away.",
  size: [260, 260],
  origin: [130, 130],
  duration: 1.0,
  loop: false,
  fps: 30,
  options: { palette: ["#151a3d", "#212f6b", "#2c58aa", "#3a8bd8", "#62c8f4", "#a6ecff", "#dcfbff", "#ffffff"], radius: 80, halfArc: 0.9, aim: 0, seed: 11 },
};

const PUSH = 0.18; // 前緣推到邊緣
const RIM = 0.16, RIM_BREAK = 0.5; // 邊緣冰刺：冒出、碎掉

export function create(o) {
  const C = fit(o.palette, 8), S = o.seed | 0, R = clamp(o.radius ?? 80, 16, 260), H = clamp(o.halfArc ?? 0.9, 0.1, Math.PI), aim = o.aim ?? 0;
  const ca = Math.cos(aim), sa = Math.sin(aim);
  const at = (r, th) => [Math.cos(aim + th) * r, Math.sin(aim + th) * r]; // 扇形的極座標 → 畫面
  const rg = new Rng(o.seed);
  // 霧團：沿扇形各角度往外飛，越外越大
  const puffs = Array.from({ length: Math.round(10 + H * 10 + R / 12) }, () => ({ th: rg.range(-H, H) * 0.95, end: rg.range(0.55, 1.0), delay: rg.range(0, 0.08), life: rg.range(0.55, 0.85), big: rg.range(0.7, 1.2) }));
  // 風紋：快速的白線
  const streaks = Array.from({ length: Math.round(8 + H * 8) }, () => ({ th: rg.range(-H, H), delay: rg.range(0, 0.1), life: rg.range(0.16, 0.26) }));
  // 冰晶：翻滾的小碎片
  const shards = Array.from({ length: Math.round(6 + H * 6) }, () => ({ th: rg.range(-H, H), end: rg.range(0.6, 1.05), delay: rg.range(0.02, 0.12), life: rg.range(0.45, 0.7), spin: rg.range(8, 14) * (rg.chance(0.5) ? 1 : -1), a0: rg.range(0, TAU) }));
  // 邊緣冰刺
  const nSpike = Math.max(5, Math.round((2 * H * R) / 11));
  const spikes = Array.from({ length: nSpike }, (_, i) => ({ th: -H + ((i + 0.5) / nSpike) * 2 * H + rg.range(-0.03, 0.03), h: rg.range(5, 9) * Math.min(1.3, R / 70), at: RIM + rg.range(0, 0.06) }));
  let t = 0;

  function puff(p, x, y, r, a, k) {
    const soft = (q) => (d) => q * (1 - d * d);
    p.disc(x, y, r, C[5], soft(a * 0.55));
    p.disc(x + r * 0.06, y + r * 0.12, r * 0.68, mix(C[5], C[3], 0.3), soft(a * 0.45));
    if (k < 0.55) p.disc(x - r * 0.25, y - r * 0.3, r * 0.5, C[6], soft(a * 0.65 * (1 - k / 0.55)));
  }

  return {
    update(dt) { t += dt; },
    draw(p) {
      const front = R * ease.outQuad(clamp(t / PUSH)), fade = clamp((t - 0.35) / 0.6);
      // 1. 寒氣本體：扇形裡翻滾的半透明霧（前緣以內），越近原點越濃
      if (fade < 1) {
        p.each(-R - 2, -R - 2, R + 2, R + 2, (x, y, sx, sy) => {
          const r = Math.hypot(x, y);
          if (r > front || r < 3) return;
          const th = Math.atan2(y, x) - aim, d = Math.atan2(Math.sin(th), Math.cos(th));
          if (Math.abs(d) > H) return;
          const u = r / R, side = 1 - (Math.abs(d) / H) ** 2;
          const n = fbm(r * 0.06 - t * 9, d * 6 + 7, S, 2);
          const edge = side * (front - r < 6 ? (front - r) / 6 : 1);
          const dens = clamp(0.25 + n * 0.9 + (1 - u) * 0.3) * edge * (1 - fade);
          if (dens < 0.12) return;
          p.blendPx(sx, sy, dens > 0.72 ? C[7] : dens > 0.52 ? C[6] : dens > 0.32 ? C[5] : C[4], Math.min(0.7, dens * 0.85));
        });
        // 前緣亮帶
        if (t < PUSH + 0.08) for (let i = 0; i <= 24; i++) { const th = -H + (i / 24) * 2 * H, [x, y] = at(front, th); p.glow(x, y, 6, C[6], 0.25 * (1 - clamp((t - PUSH) / 0.08))); }
      }
      // 2. 霧團
      for (const g of puffs) {
        const age = t - g.delay;
        if (age <= 0 || age > g.life) continue;
        const k = age / g.life, r = R * g.end * ease.outQuad(clamp(age / (g.life * 0.6)));
        const [x, y] = at(r, g.th);
        puff(p, x, y + k * 4, (2 + 0.13 * R * k) * g.big * 0.6, 0.8 * (1 - k) ** 1.2 * Math.min(1, age / 0.06), k);
      }
      // 3. 風紋
      for (const g of streaks) {
        const age = t - g.delay;
        if (age <= 0 || age > g.life) continue;
        const k = age / g.life, head = R * ease.outQuad(k) * 1.02, L = 6 + R * 0.12;
        const [x0, y0] = at(Math.max(0, head - L), g.th), [x1, y1] = at(head, g.th);
        p.line(x0, y0, x1, y1, (u) => (u > 0.8 ? WHITE : u > 0.4 ? C[6] : C[4]), (u) => (u > 0.35 ? 1 : u / 0.35) * (k < 0.7 ? 1 : (1 - k) / 0.3));
      }
      // 4. 冰晶
      for (const g of shards) {
        const age = t - g.delay;
        if (age <= 0 || age > g.life) continue;
        const k = age / g.life, [x, y] = at(R * g.end * ease.outCubic(clamp(age / g.life)), g.th);
        if (k > 0.85 && (age * 30) % 2 < 1) continue;
        const a = g.a0 + age * g.spin, L = 2.2, c = Math.cos(a), s = Math.sin(a);
        p.line(x - c * L, y - s * L, x + c * L, y + s * L, C[5]);
        p.px(x + c * L, y + s * L, WHITE);
        if (Math.cos(a * 2) > 0.9) p.glow(x, y, 5, C[5], 0.45);
      }
      // 5. 邊緣冰刺：沿扇形外緣冒出 → 閃白 → 碎掉
      for (const sp of spikes) {
        const age = t - sp.at;
        if (age < 0) continue;
        const broke = t >= RIM_BREAK;
        const bx = Math.cos(aim + sp.th), by = Math.sin(aim + sp.th), base = R * 0.97;
        if (!broke) {
          const h = sp.h * ease.outBack(clamp(age / 0.08)), w = 2.4, nx = -by, ny = bx;
          const x0 = bx * base, y0 = by * base, tipX = bx * (base + h) , tipY = by * (base + h) - h * 0.35;
          const flash = t > RIM_BREAK - 0.07;
          p.tri(x0 - nx * w, y0 - ny * w, x0 + nx * w, y0 + ny * w, tipX, tipY, (x, y) => (flash ? WHITE : (x - x0) * nx + (y - y0) * ny > 0 ? C[6] : C[4]), 1);
          p.px(tipX, tipY, WHITE);
        } else {
          const k = (t - RIM_BREAK) / 0.3;
          if (k >= 1) continue;
          for (let j = 0; j < 3; j++) {
            const a = sp.th * 3 + j * 2.1 + rand(j, S, Math.round(sp.th * 100)) * 2, d = 2 + k * 9;
            p.px(bx * (base + 3) + Math.cos(a) * d, by * (base + 3) + Math.sin(a) * d - k * 3 + k * k * 8, j ? C[5] : WHITE);
          }
        }
      }
      // 6. 原點的冷光
      if (t < 0.25) p.glow(ca * 6, sa * 6, 18, C[5], 0.6 * (1 - t / 0.25));
    },
  };
}
