// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「新月刀光」——照 vendor melee/sword-slash 的刀光畫法
// （前緣粗、尾巴細、外緣白、往內與隨時間降色階、走過的地方留點狀殘痕、刀尖閃光、甩出火花），
// 但圓心在原點（英雄腳下）、不壓扁、半徑與張角照真正的扇形判定。twin＝反方向再補一刀（雙刀）。
// squash：上下壓扁成橢圓（迴斬契的橢圓判定）；claws：畫成 n 道平行爪痕（狂亂失序、霜牙雙掃、迴斬契）；blood：爪痕甩出血滴；twinSame：第二刀同方向（連轉兩圈）。
// 選項：physical（true 暖白／false 冷青；沒給用 palette）、radius（像素）、halfArc（弧度）、aim（朝向）、flip（反方向掃）、width（刀光厚度，像素）、twin、twinDelay（秒）。
// vendor 的 sword-slash 是側視的斜橢圓、圓心在手上，轉成俯視後偏到一邊、蓋不到扇形（使用者 2026-12-04：「雙衡劍要用 pixelfx，並且大致符合判定範圍」）。
// 使用者：雙衡劍 skill.twin_balance、狂亂失序、霜牙雙掃的刀爪光（src/content/skill_fx_recipes.js、batches/*）。
// 刀光畫法改自 Sprite Fusion 的開源 slash（https://www.spritefusion.com/pixel-art-vfx/slash），MIT License, Copyright (c) 2026 Hugo Duprez（同 vendor sword-slash）。
import { Particles, P, Rng, fit, sparkle, clamp, smooth, ease, TAU } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Crescent slash",
  desc: "Top-down sword slash sized to its fan: a crescent smear sweeps around the origin at the strike radius, white at the rim and cooling as it trails, leaves a dotted trace, glints at the tip and throws sparks; optional second slash back the other way.",
  size: [220, 220],
  origin: [110, 110],
  duration: 0.75,
  loop: false,
  fps: 30,
  options: {
    palette: ["#212f6b", "#2c58aa", "#3a8bd8", "#62c8f4", "#b8c9e8", "#e8f1ff", "#ffffff"],
    sparks: ["#fff3a6", "#ffe26b", "#ff8a2a", "#f2561d"],
    radius: 60,
    halfArc: Math.PI / 2,
    aim: 0,
    seed: 2,
  },
};

const WARM = ["#3a2a18", "#6a4a26", "#a8804a", "#d8b878", "#f4e2b0", "#fff6dc", "#ffffff"]; // physical: true＝物理暖白（雙衡劍）
const COLD = ["#0e2430", "#16485a", "#227f98", "#3cc0d8", "#8ae8f4", "#d8fbff", "#ffffff"]; // physical: false＝魔法冷青
const onArc = (s, r, a) => [s.cx + Math.cos(a) * r, s.cy + Math.sin(a) * r * (s.sq ?? 1)];

// 刀光主體（同 vendor sword-slash 的 crescent，圓心在 s.cx／s.cy、正圓）
function crescent(p, s, ta, L, W, age) {
  if (Math.abs(L) < 0.02 || W < 0.3) return;
  const R = s.ramp, n = R.length, dir = Math.sign(L), span = Math.abs(L), B = s.R + 2;
  p.shade(s.cx - B, s.cy - B, s.cx + B, s.cy + B, (x, y, out) => {
    const dx = x - s.cx, dy = (y - s.cy) / (s.sq ?? 1), r = Math.hypot(dx, dy); // sq：上下壓扁（橢圓）
    if (r > s.R + 0.5 || r < s.R - W - 1) return;
    let u = (dir * (Math.atan2(dy, dx) - ta)) % TAU;
    if (u < 0) u += TAU;
    if (u > span) return;
    const v = u / span, w = W * Math.pow(Math.sin(Math.PI * Math.pow(v, 2.2)), 0.6);
    if (w < 0.35) return;
    const q = (s.R - r) / w;
    if (q < 0 || q > 1) return;
    const ci = q < 0.22 && age < 0.5 ? 0 : Math.round(q * (n - 1) * 0.75 + age * 2.4 - v * 0.8 + 0.4);
    out.c = R[n - 1 - clamp(ci, 0, n - 1)];
    out.a = Math.min(1, v / 0.4);
  });
  for (let u = 0; u <= span; u += 0.3 * 42 / Math.max(42, s.R)) {
    const [x, y] = onArc(s, s.R - W * 0.4, ta + dir * u);
    p.glow(x, y, 5 + W, R[n - 3], (s.dim ?? 0.22) * (1 - age) * (u / span));
  }
}

function drawSlash(p, s, t) {
  const u = t - s.t0;
  if (u < 0) return;
  const span = s.a1 - s.a0, head = ease.outExpo(clamp(u / s.sweep)), tail = smooth(s.sweep + s.hold, s.sweep + s.hold + s.trail, u);
  const age = clamp(u / (s.sweep + s.hold + s.trail));
  if (tail < 1) crescent(p, s, s.a0 + span * tail, span * (head - tail), s.W * (1 - tail * 0.55), age);
  const th = 0.7 * (1 - clamp((u - s.sweep - s.hold) / (s.trail + 0.2)));
  if (tail > 0.02 && th > 0)
    for (let k = 0; k <= tail; k += 0.6 / (Math.abs(span) * s.R)) {
      const [x, y] = onArc(s, s.R - 0.5, s.a0 + span * k);
      p.dot(x, y, s.ramp[1], th * (0.4 + 0.6 * k));
    }
}

export function create(o) {
  const C = fit(o.physical === true ? WARM : o.physical === false ? COLD : o.palette, 7), Rg = new Rng(o.seed), ps = new Particles({ rng: Rg, ground: () => 0, sparks: o.sparks });
  const R0 = Math.max(8, o.radius ?? 60), half = clamp(o.halfArc ?? Math.PI / 2, 0.1, Math.PI), aim = o.aim ?? 0, sg = o.flip || o.stage === 1 ? -1 : 1; // stage 1（第二段／左右交替的另一爪）反方向掃
  const W = clamp(o.width ?? R0 * 0.2, 5, 20);
  const sweep = 0.05 + half * 0.025; // 張角越大掃越久（180° ≈ 0.09 秒）
  const SQ = clamp(o.squash ?? 1, 0.3, 1);
  const mk = (sign, t0, R, w, ramp) => ({ cx: 0, cy: 0, sq: SQ, R, W: w, a0: aim - sign * half, a1: aim + sign * half, t0, sweep, hold: 0.05, trail: 0.24, ramp });
  /** 一刀（或一組爪痕）：主刀光＋內側細的殘影（同 vendor）；claws＝幾道細而利的平行爪痕（外圈先、內圈晚一點點，每道都有火花與閃光）。 */
  const set = (sign, t0, k) => {
    if (!o.claws) return [mk(sign, t0, R0 * k, W * k, C), mk(sign, t0 + 0.017, R0 * 0.8 * k, W * 0.38 * k, C.slice(0, 6))];
    const gap = clamp(R0 * 0.2, 6, 18), cw = clamp(R0 * 0.15, 4, 13), out = [];
    for (let i = 0; i < o.claws; i++) { const c = mk(sign, t0 + i * 0.018, R0 * k - i * gap, cw * (1 - i * 0.12), C); c.a0 += sign * i * 0.08; c.a1 -= sign * i * 0.05; c.dim = 0.1; out.push(c, { ...c, t0: 99 }); } // 第二項不畫（保持主／殘影成對）
    return out;
  };
  const slashes = set(sg, 0, 1);
  if (o.twin) slashes.push(...set(o.twinSame ? sg : -sg, o.twinDelay ?? 0.1, 0.94)); // 第二刀：預設反方向；twinSame＝同方向再轉一圈（迴斬契）
  const mains = slashes.filter((_, i) => i % 2 === 0);
  const landed = mains.map(() => false);
  let t = 0;
  return {
    update(dt) {
      t += dt;
      mains.forEach((s, i) => {
        if (landed[i] || t < s.t0 + s.sweep) return;
        landed[i] = true;
        const [tx, ty] = onArc(s, s.R - s.W * 0.3, s.a1), tang = s.a1 + Math.sign(s.a1 - s.a0) * Math.PI / 2;
        for (let k = 0; k < 10; k++) { const a = tang + Rg.range(-0.5, 0.5), sp = Rg.range(150, 400); ps.spawn(P.SPARK, tx, ty, Math.cos(a) * sp, Math.sin(a) * sp, Rg.range(0.12, 0.35)); }
        if (o.blood) for (let k = 0; k < 8; k++) { // 血滴：從爪痕往外甩
          const a = s.a0 + (s.a1 - s.a0) * Rg.range(0.3, 1), [x, y] = onArc(s, s.R, a), sp = Rg.range(60, 160);
          ps.spawn(P.MOTE, x, y, Math.cos(a) * sp, Math.sin(a) * sp, Rg.range(0.25, 0.5), C[2 + Rg.int(0, 1)], 0.9);
        }
        for (let k = 0; k < 18; k++) {
          const a = s.a0 + (s.a1 - s.a0) * Rg.range(0.2, 1), [x, y] = onArc(s, s.R, a), sp = Rg.range(30, 100);
          ps.spawn(P.MOTE, x, y, Math.cos(a) * sp, Math.sin(a) * sp, Rg.range(0.25, 0.55), C[4 + Rg.int(0, 1)], 0.6);
        }
      });
      ps.update(dt);
    },
    draw(p) {
      for (const s of slashes) drawSlash(p, s, t);
      for (const s of mains) {
        const g = t - s.t0 - s.sweep * 0.6, [tx, ty] = onArc(s, s.R - s.W * 0.3, s.a1);
        if (g > 0 && g < 0.22) sparkle(p, tx, ty, 9 * ease.outBack(Math.min(1, g / 0.05)) * (1 - g / 0.22), C[5], C[3], 0.6);
        const u = t - s.t0;
        if (u >= 0 && u < 0.3) { const [x, y] = onArc(s, s.R - 4, s.a0 + (s.a1 - s.a0) * ease.outExpo(clamp(u / s.sweep))); p.glow(x, y, o.claws ? 14 : 40, C[3], (o.claws ? 0.25 : 0.5) * (1 - u / 0.3)); } // 爪痕：每道都有光，光暈小一點（不然疊起來整片白）
      }
      ps.draw(p);
    },
  };
}
