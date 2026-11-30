// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「繞身旋斬」——刀光貼地繞自己一圈多，閉合成光環後往外炸開、散成點狀殘痕。
// pixelfx 的 melee/spin-slash 是側視（腰間斜面的扁環，還帶人物動作），俯視角看不出「圓形打擊範圍」；這裡用 vendor 刀光工具
// （melee/_lib 的 swing／smear／trace／glowAlong，同樣的色階、白色刀緣、遞色殘影、火花）畫一個接近正圓的版本。
// 使用者：鉚影「交鋒」旋轉型（src/content/skill_fx_recipes.js）。radius＝打擊半徑（像素）。
import { Particles, Lights, P, Rng, fit, sparkle, clamp, smooth, ease, rand, TAU, WHITE } from "../../vendor/pixelfx/core/index.js";
import { swing, onSwing, travel, smear, trace, glowAlong } from "../../vendor/pixelfx/fx/melee/_lib.js";

export const meta = {
  name: "Blade cyclone",
  desc: "Top-down whirl: the edge sweeps one and a quarter turns flat around the caster, a thinner echo chasing it; the ring closes, flares outward, breaks into a dotted trace and throws sparks.",
  size: [200, 200],
  origin: [100, 100],
  duration: 0.75,
  loop: false,
  fps: 30,
  options: {
    palette: ["#16224a", "#1f4a86", "#2a7fc0", "#48b8ec", "#9fe2ff", "#e2f7ff", "#ffffff"],
    sparks: ["#fff3a6", "#ffe26b", "#ff8a2a", "#f2561d"],
    radius: 60,
    turns: 1.25,
    seed: 5,
  },
};

const SW = 0.2; // 刀緣轉完的時間
const FLARE = 0.32; // 閉合後光環外擴、變細、散掉

export function create(o) {
  const C = fit(o.palette, 7), n = C.length, Rg = new Rng(o.seed), R0 = o.radius, TURN = TAU * (o.turns ?? 1.25);
  const ps = new Particles({ rng: Rg, sparks: o.sparks }), lights = new Lights();
  const turn = (t) => 1 - Math.pow(1 - clamp(t / SW), 1.7); // 已轉過的比例
  const passedAt = (f) => SW * (1 - Math.pow(1 - clamp(f), 1 / 1.7));
  // 幾乎正圓（sy 0.9：俯視角稍微帶一點透視），從右前方逆時針起刀
  const A = swing({ cx: 0, cy: 0, R: R0, sy: 0.9, rot: 0, a0: Rg.range(0, TAU), dir: -1, k: 0.12 });
  const E = { ...A, R: R0 * 0.68, k: 0.08 }; // 內圈追著的細刀影
  const W = Math.max(8, R0 * 0.26), WE = Math.max(3, R0 * 0.09);
  let t = 0, closed = false, lastU = 0;

  // 刀光本體：刀緣後面最厚，越久以前掃過的地方越細、越冷
  const body = (p, s, w0, lag, rim) => {
    const U = TURN * turn(t - lag);
    if (U < 0.02 || t - lag > SW + 0.03) return;
    smear(p, s, Math.max(0, U - TAU * 1.02), U, w0, (u, r, out) => {
      const age = t - lag - passedAt(u / TURN), lead = U - u;
      const w = w0 * Math.pow(clamp(lead / 0.9), 0.5) * (0.3 + 0.7 * Math.exp(-age / 0.08));
      if (w < 0.45) return;
      const q = (s.R - r) / w;
      if (q < 0 || q > 1) return;
      const ci = rim && q < 0.24 && age < 0.06 ? 0 : Math.round(q * (n - 1) * 0.7 + age * 12 + (rim ? 0.4 : 1.4));
      out.c = C[n - 1 - clamp(ci, 0, n - 1)];
      out.a = Math.min(1, 0.25 + lead / 1.2);
    });
  };

  const ring = (p) => {
    body(p, E, WE, 0.03, false);
    body(p, A, W, 0, true);
    if (t < SW + 0.04) glowAlong(p, A, A.R - W * 0.3, Math.max(0, TURN * turn(t) - TAU), TURN * turn(t), R0 * 0.22, C[3], (u) => 0.3 * Math.exp(-(t - passedAt(u / TURN)) / 0.08));
    if (t < SW) return;
    // 閉合：整圈白閃、往外擴一點、變細變冷、碎成點
    const f = (t - SW) / FLARE;
    if (f < 1) {
      const R = A.R + R0 * 0.16 * ease.outCubic(f), th = f < 0.13 ? W * 0.6 : Math.max(1, W * 0.4 * Math.pow(1 - f, 1.5) + 0.5), S = { ...A, R };
      const step = f < 0.13 ? 6 : f < 0.3 ? 5 : f < 0.55 ? 4 : 3;
      smear(p, S, 0, TAU, th, (u, r, out) => {
        const q = (R - r) / th;
        if (q < 0 || q > 1) return;
        out.c = f < 0.13 ? (q < 0.6 ? WHITE : C[5]) : q < 0.45 ? C[step] : C[step - 1];
        out.a = f < 0.4 ? 1 : 1.3 - f;
      });
      glowAlong(p, S, R - 2, 0, TAU, R0 * 0.2, C[4], 0.32 * (1 - f) * (1 - f));
    }
    const k = 1 - clamp((t - SW - 0.06) / 0.4);
    if (k > 0) trace(p, A, A.R - 0.5, 0, TAU, C[4], (u) => clamp(k * 1.5 - rand(Math.floor(u * 40), 5) * 0.8) * 0.95);
    if (k > 0) trace(p, E, E.R, 0, TAU, C[3], (u) => clamp(k * 1.2 - rand(Math.floor(u * 30), 9) * 0.9) * 0.7);
  };

  return {
    update(dt) {
      t += dt;
      const U = TURN * turn(t);
      if (t < SW) { // 刀緣甩出的碎光：沿切線、帶一點往外
        for (let u = lastU; u < U; u += 0.25) {
          const tr = travel(A, u), ox = tr.x - A.cx, oy = tr.y - A.cy, l = Math.hypot(ox, oy) || 1, sp = Rg.range(50, 130);
          ps.spawn(P.MOTE, tr.x, tr.y, tr.dx * sp + (ox / l) * sp * 0.5, tr.dy * sp + (oy / l) * sp * 0.5, Rg.range(0.2, 0.4), C[4 + Rg.int(0, 1)], 0.55);
        }
        lastU = U;
      }
      if (!closed && t >= SW) {
        closed = true;
        lights.add(A.cx, A.cy, R0 * 1.6, C[3], 0.45, 0.4);
        for (let i = 0; i < 24; i++) { // 整圈往外噴的火花
          const u = Rg.range(0, TAU), [x, y] = onSwing(A, A.R, u), a = Math.atan2(y - A.cy, x - A.cx) + Rg.range(-0.3, 0.3), sp = Rg.range(120, 300);
          ps.spawn(P.SPARK, x, y, Math.cos(a) * sp, Math.sin(a) * sp, Rg.range(0.12, 0.32));
        }
        for (let i = 0; i < 8; i++) {
          const u = Rg.range(0, TAU), [x, y] = onSwing(A, A.R + Rg.range(-2, 3), u);
          ps.spawn(P.STAR, x, y, 0, -Rg.range(2, 8), Rg.range(0.25, 0.5), Rg.chance(0.5) ? C[5] : WHITE, Rg.range(1.2, 2.6), Rg.range(0.04, 0.16));
        }
      }
      ps.update(dt);
      lights.update(dt);
    },
    draw(p) {
      ring(p);
      if (t < 0.06) { const [x, y] = onSwing(A, A.R - 3, 0); sparkle(p, x, y, 8 * (1 - t / 0.06), C[5], C[3], 0.5); }
      if (t < SW + 0.05) { // 光跟著刀緣跑
        const [x, y] = onSwing(A, A.R - W * 0.3, TURN * turn(t));
        p.glow(x, y, R0 * 0.5, C[3], 0.5 * (1 - smooth(SW - 0.04, SW + 0.05, t)));
      }
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}
