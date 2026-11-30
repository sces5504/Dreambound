// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「格擋範圍」——以施放者為圓心、朝 aim 方向張開 2×halfArc 的扇形光盾，
// 兩條邊線就是擋得到／擋不到的分界（邊線往外再延伸一段點線：格擋不看距離，整個正面半邊的攻擊都擋）；halfArc ≥ π 時畫成整圈（全方位的招架）。
// 內部是一格一格的遞色光片、外緣往前爬的亮邊、偶爾冒出的小碎光；開場 0.12 秒從中心張開。循環特效：由播放器的 hold 結束（格擋結束就收）。
// pixelfx 的 impacts/shield-block 是側視立起的半圓頂（只能左右鏡像，朝上下格擋時方向是錯的）、scifi/force-field 是整圈泡泡（看起來像全方位），
// 都不能表示「正面幾度」，所以照 pixelfx 的畫法（有限色階、遞色、俐落像素、p.glow 光層、Particles）做一個依角度與半徑繪製的版本。
// 不用 painter 旋轉（options.angle）：方向用 aim 自己算，邊線落在真正的螢幕角度上（世界座標 → 螢幕是等比例，判定也是等比例）。
// 使用者：迎刃 skill.riposte、震退屏障 skill.repulsive_shield、截刃步 skill.parry_guard（src/content/skill_fx_recipes.js、batches/memories_rare_b.js、heroes_more_b.js）。
import { Particles, P, Rng, fit, clamp, fract, rand, TAU } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Guard arc",
  desc: "Top-down block area: a fan of dithered light opening from the caster toward aim, bright edge rays marking exactly where the guard stops (dotted past the rim, since the guard has no range limit), a rim with dashes crawling along it and a few motes. halfArc ≥ π draws a full ring.",
  size: [160, 160],
  origin: [80, 80],
  duration: 1.2,
  loop: true,
  fps: 30,
  options: { palette: ["#0c1a2a", "#173a5c", "#2a6a98", "#4aa8d8", "#8fdcff", "#d8f6ff", "#ffffff"], radius: 32, halfArc: Math.PI / 2, aim: 0, motes: 1, seed: 3 },
};

const CELL = 2; // 光片的像素格

/** 角度差（−π..π）。 */
const diff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

export function create(o) {
  const C = fit(o.palette, 7), R = new Rng(o.seed), ps = new Particles({ rng: R, sparks: [C[6], C[5], C[4]] });
  let t = 0, acc = 0;
  return {
    update(dt) {
      t += dt;
      const r = o.radius ?? 32, half = Math.min(Math.PI, o.halfArc ?? Math.PI / 2), aim = o.aim ?? 0;
      acc += dt * Math.min(18, (r * half) / 40) * (o.motes ?? 1);
      while (acc > 1) {
        acc -= 1;
        const a = aim + R.range(-half, half), d = r * R.range(0.55, 1);
        ps.spawn(P.MOTE, Math.cos(a) * d, Math.sin(a) * d, Math.cos(a) * R.range(4, 12), Math.sin(a) * R.range(4, 12) - 6, R.range(0.25, 0.55), C[R.int(4, 6)], 1);
      }
      ps.update(dt);
    },
    draw(p) {
      const open = clamp(t / 0.12), r = (o.radius ?? 32) * (0.55 + 0.45 * open), aim = o.aim ?? 0;
      const half = Math.min(Math.PI, o.halfArc ?? Math.PI / 2), full = half >= Math.PI - 1e-3, S = o.seed | 0;
      const ph = Math.floor(t * 8); // 光片每 1/8 秒翻動一次（像素藝術的節奏）
      const rim = Math.max(2, r * 0.12);
      p.shade(-r - 1, -r - 1, r + 1, r + 1, (x, y, out) => {
        const d = Math.hypot(x, y);
        if (d > r) return;
        const a = Math.atan2(y, x), off = Math.abs(diff(a, aim));
        if (!full && off > half) return;
        const u = d / r; // 0 中心 → 1 外緣
        // 外緣亮邊：沿弧往前爬的虛線
        if (d > r - rim) {
          const on = fract(((a - aim) / TAU) * Math.max(10, Math.round(r / 3)) - t * 1.2) < 0.6;
          out.c = on ? C[5] : C[3];
          out.a = on ? 0.95 : 0.7;
          if (on) { out.l = C[4]; out.k = 0.25; }
          return;
        }
        // 邊線附近（扇形才有）：較亮的一條帶，讓分界清楚
        if (!full && (half - off) * d < 1.6) { out.c = C[5]; out.a = 0.9; out.l = C[4]; out.k = 0.2; return; }
        // 內部：遞色光片，越外越亮；中心留空（不蓋住施放者）
        if (u < 0.3) return;
        const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
        const n = rand(cx, cy, S) * 0.5 + rand(cx, cy, ph + S * 5) * 0.5;
        const k = u * 0.75 + n * 0.35;
        out.c = k > 0.95 ? C[4] : k > 0.72 ? C[3] : C[2];
        out.a = 0.06 + 0.24 * k * open;
      });
      if (!full) {
        // 邊線往外延伸的點線：格擋不看距離（整個正面都擋）
        for (const s of [-1, 1]) {
          const a = aim + s * half, cx = Math.cos(a), cy = Math.sin(a);
          for (let d = r + 2; d < r * 1.7; d += 3) {
            const fade = 1 - (d - r) / (r * 0.7);
            if (fract(d / 6 - t * 1.5) < 0.5) p.dot(cx * d, cy * d, C[4], 0.85 * fade * open);
          }
        }
      }
      // 正前方的光（扇形）或整圈淡光
      if (full) p.glow(0, 0, r, C[3], 0.1);
      else p.glow(Math.cos(aim) * r * 0.7, Math.sin(aim) * r * 0.7, r * 0.6, C[4], 0.16);
      ps.draw(p);
    },
  };
}
