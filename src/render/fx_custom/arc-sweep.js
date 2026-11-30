// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「扇形掃斬」——刀緣貼地從扇形一邊掃到另一邊（半徑＝打擊半徑），
// 掃過的整片扇形閃一下遞色光（看得出真正的打擊範圍），外緣光弧變細、散成點狀殘痕、甩出火花。
// pixelfx 的 melee/sword-slash、double-slash 是側視的小刀光（大小固定、只蓋前方一小塊），表示不了「半徑 5 的 180° 半圓」；
// 這裡用 vendor 刀光工具（melee/_lib 的 swing／smear／trace／glowAlong，同色階、白色刀緣、遞色、火花）依角度與半徑畫。
// 選項：radius（像素）、halfArc（弧度，扇形半角）、aim（朝向，弧度；不用 painter 旋轉）、flip（反方向掃）、
//       physical（true／false：雙衡劍的物理暖白／魔法冷青；沒給就用 palette）。
// 使用者：雙衡劍 skill.twin_balance（src/content/skill_fx_recipes.js）。
import { Particles, Lights, P, Rng, fit, sparkle, clamp, smooth, ease, rand, WHITE } from "../../vendor/pixelfx/core/index.js";
import { swing, onSwing, travel, smear, trace, glowAlong } from "../../vendor/pixelfx/fx/melee/_lib.js";

export const meta = {
  name: "Arc sweep",
  desc: "Top-down fan slash: the edge sweeps flat from one side of the fan to the other at the strike radius, the whole fan flashes with dithered light, then the rim thins into a dotted trace and throws sparks.",
  size: [200, 200],
  origin: [100, 100],
  duration: 0.6,
  loop: false,
  fps: 30,
  options: {
    palette: ["#16224a", "#1f4a86", "#2a7fc0", "#48b8ec", "#9fe2ff", "#e2f7ff", "#ffffff"],
    sparks: ["#fff3a6", "#ffe26b", "#ff8a2a", "#f2561d"],
    radius: 60,
    halfArc: Math.PI / 2,
    aim: 0,
    seed: 7,
  },
};

const WARM = ["#3a2a18", "#6a4a26", "#a8804a", "#d8b878", "#f4e2b0", "#fff6dc", "#ffffff"]; // 物理分支：暖白
const COLD = ["#0e2430", "#16485a", "#227f98", "#3cc0d8", "#8ae8f4", "#d8fbff", "#ffffff"]; // 魔法分支：冷青
const SW = 0.13; // 刀緣掃完的時間
const WASH = 0.3; // 扇形光片淡出

export function create(o) {
  const pal = o.physical === true ? WARM : o.physical === false ? COLD : o.palette;
  const C = fit(pal, 7), n = C.length, Rg = new Rng(o.seed), R0 = Math.max(6, o.radius ?? 60);
  const half = clamp(o.halfArc ?? Math.PI / 2, 0.05, Math.PI), SPAN = half * 2, aim = o.aim ?? 0, dirSign = o.flip ? -1 : 1;
  const ps = new Particles({ rng: Rg, sparks: o.sparks }), lights = new Lights();
  const turn = (t) => 1 - Math.pow(1 - clamp(t / SW), 1.8);
  const passedAt = (f) => SW * (1 - Math.pow(1 - clamp(f), 1 / 1.8));
  // 正圓（俯視：判定是正圓，畫面也是），從扇形一邊起刀
  const A = swing({ cx: 0, cy: 0, R: R0, sy: 1, rot: 0, a0: aim - dirSign * half, dir: dirSign, k: 0 });
  const W = Math.max(6, R0 * 0.22);
  let t = 0, lastU = 0, done = false;

  return {
    update(dt) {
      t += dt;
      const U = SPAN * turn(t);
      if (t < SW) { // 刀緣甩出的碎光
        for (let u = lastU; u < U; u += 0.22) {
          const tr = travel(A, u), sp = Rg.range(40, 110);
          ps.spawn(P.MOTE, tr.x, tr.y, tr.dx * sp + Math.cos(tr.a) * sp * 0.4, tr.dy * sp + Math.sin(tr.a) * sp * 0.4, Rg.range(0.2, 0.4), C[4 + Rg.int(0, 1)], 0.55);
        }
        lastU = U;
      }
      if (!done && t >= SW) {
        done = true;
        lights.add(Math.cos(aim) * R0 * 0.5, Math.sin(aim) * R0 * 0.5, R0 * 1.3, C[3], 0.4, 0.35);
        for (let i = 0; i < 16; i++) { // 外緣往外噴的火花
          const u = Rg.range(0, SPAN), [x, y] = onSwing(A, A.R, u), a = Math.atan2(y, x) + Rg.range(-0.3, 0.3), sp = Rg.range(110, 260);
          ps.spawn(P.SPARK, x, y, Math.cos(a) * sp, Math.sin(a) * sp, Rg.range(0.12, 0.3));
        }
      }
      ps.update(dt);
      lights.update(dt);
    },
    draw(p) {
      const U = SPAN * turn(t);
      // 扇形光片：刀緣掃過的地方亮起遞色光，掃完後整片淡出（＝真正的打擊範圍）
      const wash = t < SW ? 1 : 1 - clamp((t - SW) / WASH);
      if (wash > 0) {
        const ph = Math.floor(t * 20);
        p.shade(-R0 - 1, -R0 - 1, R0 + 1, R0 + 1, (x, y, out) => {
          const d = Math.hypot(x, y);
          if (d > R0 || d < R0 * 0.18) return;
          let u = dirSign * (Math.atan2(y, x) - A.a0);
          u = ((u % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          if (u > Math.min(U, SPAN)) return;
          const q = d / R0, cx = Math.floor(x / 2), cy = Math.floor(y / 2);
          const k = q * 0.7 + rand(cx, cy, ph) * 0.4;
          out.c = k > 0.95 ? C[5] : k > 0.7 ? C[4] : C[3];
          out.a = (0.1 + 0.3 * q) * wash;
        });
      }
      // 刀光本體：刀緣後面最厚，越早掃過越細、越冷
      if (t < SW + 0.06) {
        smear(p, A, Math.max(0, U - SPAN), U, W, (u, r, out) => {
          const age = t - passedAt(u / SPAN), lead = U - u;
          const w = W * Math.pow(clamp(lead / 0.6), 0.5) * (0.3 + 0.7 * Math.exp(-age / 0.07));
          if (w < 0.45) return;
          const q = (A.R - r) / w;
          if (q < 0 || q > 1) return;
          const ci = q < 0.24 && age < 0.05 ? 0 : Math.round(q * (n - 1) * 0.7 + age * 12 + 0.4);
          out.c = C[n - 1 - clamp(ci, 0, n - 1)];
          out.a = Math.min(1, 0.25 + lead / 1.0);
        });
        glowAlong(p, A, A.R - W * 0.3, Math.max(0, U - 1), U, R0 * 0.2, C[3], 0.3);
      }
      // 掃完：外緣白閃、外擴一點、變細、碎成點
      if (t >= SW) {
        const f = (t - SW) / 0.28;
        if (f < 1) {
          const R = A.R + R0 * 0.08 * ease.outCubic(f), th = f < 0.15 ? W * 0.5 : Math.max(1, W * 0.35 * Math.pow(1 - f, 1.5) + 0.5), S = { ...A, R };
          smear(p, S, 0, SPAN, th, (u, r, out) => {
            const q = (R - r) / th;
            if (q < 0 || q > 1) return;
            out.c = f < 0.15 ? (q < 0.6 ? WHITE : C[5]) : q < 0.45 ? C[5] : C[4];
            out.a = f < 0.4 ? 1 : 1.3 - f;
          });
        }
        const k = 1 - clamp((t - SW - 0.05) / 0.35);
        if (k > 0) trace(p, A, A.R - 0.5, 0, SPAN, C[4], (u) => clamp(k * 1.5 - rand(Math.floor(u * 30), 5) * 0.8) * 0.9);
      }
      if (t < 0.05) { const [x, y] = onSwing(A, A.R - 3, 0); sparkle(p, x, y, 7 * (1 - t / 0.05), C[5], C[3], 0.5); }
      if (t < SW + 0.04) { const [x, y] = onSwing(A, A.R - W * 0.3, U); p.glow(x, y, R0 * 0.4, C[3], 0.45 * (1 - smooth(SW - 0.03, SW + 0.04, t))); }
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}
