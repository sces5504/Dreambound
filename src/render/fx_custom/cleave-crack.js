// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「重斬裂地」——一道又粗又亮的刀光從近端砍到遠端（往 angle 方向），
// 砍下去的瞬間地面沿著刀痕裂開（中間暗、邊緣發光的鋸齒裂縫，從近往遠爬），碎石往兩側噴、兩邊揚起塵土，裂縫再慢慢暗掉。
// 大小照矩形判定：length（長，像素）、width（寬，像素）；原點＝矩形近端的中點。
// vendor 的 melee/heavy-cleave 是側視、很小的一刀（只有幾格、砍中比傷害晚），看起來沒有重斬的感覺（使用者 2026-12-04）。
// 使用者：屠場重斬 skill.butchers_strike（src/content/batches/memories_rare_b.js）。
import { Particles, P, Rng, fit, hex, clamp, ease, rand, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Cleave crack",
  desc: "Top-down heavy chop sized to its box: a thick bright blade smear slams from the near end to the far end, the ground splits along it in a glowing jagged crack, rocks spray to both sides, dust billows, and the crack cools.",
  size: [260, 160],
  origin: [30, 80],
  duration: 1.1,
  loop: false,
  fps: 30,
  options: {
    palette: ["#1a0808", "#4a1010", "#8e1a1a", "#d83a2a", "#ff8a5a", "#ffd8c0", "#ffffff"],
    sparks: ["#fff3a6", "#ffe26b", "#ff8a2a", "#f2561d"],
    stone: "#4a4038",
    length: 96,
    width: 24,
    seed: 9,
  },
};

const CHOP = 0.07; // 刀光砍到底
const CRACK = 0.12; // 裂縫爬到遠端

export function create(o) {
  const C = fit(o.palette, 7), Rg = new Rng(o.seed), S = o.seed | 0, stone = typeof o.stone === "number" ? o.stone : hex(o.stone ?? "#4a4038");
  const L = clamp(o.length ?? 96, 24, 220), Wd = clamp(o.width ?? 24, 8, 80);
  const ps = new Particles({ rng: Rg, ground: () => 0, sparks: o.sparks });
  // 裂縫的折線（沿 x，y 左右鋸齒）＋幾條短支縫
  const pts = [];
  for (let x = L * 0.08, i = 0; x <= L; x += 5 + rand(i, S, 1) * 5, i++) pts.push([x, (rand(i, S, 2) - 0.5) * Math.min(8, Wd * 0.3)]);
  const branches = pts.filter((_, i) => i % 3 === 1).map((p, i) => ({ x: p[0], y: p[1], a: (i % 2 ? 1 : -1) * (0.6 + rand(i, S, 3) * 0.6), len: 5 + rand(i, S, 4) * Wd * 0.4 }));
  const dust = [];
  let t = 0, slammed = false;
  const crackAt = (x) => { // 裂縫在 x 的 y
    for (let i = 1; i < pts.length; i++) if (pts[i][0] >= x) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (x - x0)) / Math.max(1, x1 - x0); }
    return pts[pts.length - 1]?.[1] ?? 0;
  };
  return {
    update(dt) {
      t += dt;
      if (!slammed && t >= CHOP) {
        slammed = true;
        for (let i = 0; i < Math.round(L / 6); i++) { // 碎石往兩側噴
          const x = Rg.range(L * 0.1, L), side = Rg.chance(0.5) ? 1 : -1, sp = Rg.range(60, 170);
          ps.spawn(P.GRIT, x, crackAt(x), Rg.range(-30, 40), side * sp, Rg.range(0.3, 0.6), stone, 1);
        }
        for (let i = 0; i < 14; i++) { const x = Rg.range(L * 0.5, L), a = Rg.range(-1.2, 1.2), sp = Rg.range(150, 380); ps.spawn(P.SPARK, x, 0, Math.cos(a) * sp, Math.sin(a) * sp, Rg.range(0.12, 0.3)); }
        for (let i = 0; i < 10; i++) dust.push({ x: Rg.range(0, L), y: (Rg.chance(0.5) ? 1 : -1) * Rg.range(Wd * 0.3, Wd * 0.7), r: Rg.range(4, 8), vy: 0, life: Rg.range(0.5, 0.8), age: 0 });
      }
      for (const d of dust) { d.age += dt; d.y += Math.sign(d.y) * 14 * dt; d.r += 9 * dt; }
      ps.update(dt);
    },
    draw(p) {
      // 1. 裂縫：從近往遠爬，中間暗、邊緣亮，之後慢慢暗掉
      if (t >= CHOP) {
        const reach = L * ease.outQuad(clamp((t - CHOP) / CRACK)), cool = clamp((t - CHOP - 0.15) / 0.75);
        p.shade(0, -Wd / 2 - 2, L + 2, Wd / 2 + 2, (x, y, out) => {
          if (x > reach || x < L * 0.08) return;
          const cy = crackAt(x), d = Math.abs(y - cy), th = 1.4 + (1 - x / L) * 1.2;
          let br = null;
          for (const b of branches) { const bx = x - b.x, by = y - b.y, u = bx * Math.cos(b.a) + by * Math.sin(b.a), v = -bx * Math.sin(b.a) + by * Math.cos(b.a); if (u > 0 && u < b.len && Math.abs(v) < 0.9 * (1 - u / b.len) + 0.3) { br = u / b.len; break; } }
          if (d > th + 1.2 && br === null) return;
          if (br !== null && d > th + 1.2) { out.c = cool < 0.5 ? C[3] : C[1]; out.a = 1 - cool; return; }
          out.c = d < th * 0.6 ? C[0] : cool < 0.3 ? C[5] : cool < 0.7 ? C[3] : C[2];
          out.a = 1 - cool * 0.7; out.l = C[3]; out.k = 0.5 * (1 - cool);
        });
        if (t < CHOP + 0.25) p.glow(L * 0.55, 0, L * 0.5, C[3], 0.6 * (1 - (t - CHOP) / 0.25));
      }
      // 2. 刀光：粗的楔形從近端砍到遠端（頭最寬、白芯），砍到底後變細消失
      const u = clamp(t / CHOP), fade = clamp((t - CHOP) / 0.16);
      if (fade < 1) {
        const head = L * ease.outExpo(u), tail = L * fade;
        p.shade(-2, -Wd, L + 4, Wd, (x, y, out) => {
          if (x < tail || x > head + 2) return;
          const v = (x - tail) / Math.max(1, head - tail), w = Wd * 0.7 * (0.15 + 0.85 * Math.pow(v, 0.7)) * (v > 0.9 ? (1 - v) / 0.1 : 1) * (1 - fade * 0.7); // 楔形：近端細、往前越粗，刀尖收尖
          const d = Math.abs(y);
          if (d > w) return;
          const q = d / Math.max(0.5, w);
          out.c = q < 0.3 ? WHITE : q < 0.55 ? C[5] : q < 0.8 ? C[4] : C[3];
          out.a = 1 - fade * 0.5;
        });
      }
      // 3. 塵土
      for (const d of dust) { const k = d.age / d.life; if (k < 1) p.disc(d.x, d.y, d.r, stone, 0.4 * (1 - k)); }
      ps.draw(p);
    },
  };
}
