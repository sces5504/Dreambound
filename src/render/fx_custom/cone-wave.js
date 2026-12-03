// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「扇形衝擊波」——從原點往外推的幾道弧形波前，一路推到判定半徑，
// 波前後面的扇形閃遞色光（看得出真正的打擊範圍），推到底時外緣一圈白閃、碎成點。用在吼叫、吐息、錐形爆發這類「扇形範圍」的招式。
// pixelfx 的 shadow-tendrils、frost-breath 是固定大小的側視圖，表示不了「半徑 20 格的 60° 扇形」。大小看 radius（像素）與 halfArc。
// 選項：radius（像素）、halfArc（弧度，扇形半角）、aim（朝向，弧度；不用 painter 旋轉）、waves（幾道波前，預設 3）、palette。
// 使用者：湮滅戰吼 skill.shout_of_oblivion（src/content/batches/memories_rare_b.js 的配方）。規則：docs/FX_PIPELINE.md。
import { Particles, Lights, P, Rng, fit, clamp, ease, rand, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Cone wave",
  desc: "Top-down fan shockwave sized to its hit radius: a few arc fronts push out from the origin to the rim, the swept fan flashes with dithered light, the rim whitens and breaks into dots.",
  size: [200, 200],
  origin: [100, 100],
  duration: 0.8,
  loop: false,
  fps: 30,
  options: {
    palette: ["#140a24", "#2e1650", "#5a2c8c", "#8e58c8", "#c8a0f0", "#efe0ff", "#ffffff"],
    radius: 80,
    halfArc: Math.PI / 6,
    aim: 0,
    waves: 3,
    seed: 11,
  },
};

const PUSH = 0.42; // 第一道波前推到外緣的時間
const GAP = 0.08; // 後面每一道晚多久出發
const FADE = 0.3; // 推到底後扇形光片淡出

export function create(o) {
  const C = fit(o.palette, 7), Rg = new Rng(o.seed), R0 = Math.max(8, o.radius ?? 80);
  const half = clamp(o.halfArc ?? Math.PI / 6, 0.05, Math.PI), aim = o.aim ?? 0, waves = Math.max(1, Math.min(5, o.waves ?? 3));
  const ps = new Particles({ rng: Rg }), lights = new Lights();
  const front = (t, i) => R0 * ease.outCubic(clamp((t - i * GAP) / PUSH)); // 第 i 道波前的半徑
  const inFan = (x, y) => { let d = Math.atan2(y, x) - aim; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.abs(d) <= half; };
  const endT = PUSH + GAP * (waves - 1);
  // 扇形的外框（只掃這塊，不掃整個畫面）
  const corners = [[0, 0]];
  for (let k = 0; k <= 8; k++) { const a = aim - half + (2 * half * k) / 8; corners.push([Math.cos(a) * R0, Math.sin(a) * R0]); }
  const bx0 = Math.floor(Math.min(...corners.map((c) => c[0]))) - 2, bx1 = Math.ceil(Math.max(...corners.map((c) => c[0]))) + 2;
  const by0 = Math.floor(Math.min(...corners.map((c) => c[1]))) - 2, by1 = Math.ceil(Math.max(...corners.map((c) => c[1]))) + 2;
  let t = 0, rimDone = false;

  return {
    update(dt) {
      t += dt;
      if (t < endT) { // 波前上飄出的碎光
        const r = front(t, 0);
        for (let k = 0; k < Math.ceil(half * r / 30); k++) {
          const a = aim + Rg.range(-half, half), sp = Rg.range(30, 90);
          ps.spawn(P.MOTE, Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * sp, Math.sin(a) * sp, Rg.range(0.2, 0.45), C[4 + Rg.int(0, 1)], 0.5);
        }
      }
      if (!rimDone && t >= PUSH) {
        rimDone = true;
        lights.add(Math.cos(aim) * R0 * 0.6, Math.sin(aim) * R0 * 0.6, R0 * 0.9, C[3], 0.35, 0.4);
      }
      ps.update(dt);
      lights.update(dt);
    },
    draw(p) {
      const ph = Math.floor(t * 20), r0 = front(t, 0);
      const wash = t < PUSH ? 1 : 1 - clamp((t - PUSH) / FADE);
      const fronts = Array.from({ length: waves }, (_, i) => front(t, i));
      const th = Math.max(2, R0 * 0.05); // 波前的厚度
      p.shade(bx0, by0, bx1, by1, (x, y, out) => {
        const d = Math.hypot(x, y);
        if (d > r0 + th || d < 3 || !inFan(x, y)) return;
        // 波前：亮的弧帶（越後面的越暗）
        for (let i = 0; i < waves; i++) {
          const f = fronts[i], q = (f - d) / th;
          if (f > 1 && q >= 0 && q <= 1 && t - i * GAP < endT + 0.1) {
            const live = 1 - clamp((t - i * GAP - PUSH) / 0.2);
            if (live <= 0) continue;
            out.c = i === 0 ? (q < 0.35 ? WHITE : C[5]) : q < 0.4 ? C[5] : C[4];
            out.a = (0.95 - i * 0.2) * live;
            return;
          }
        }
        // 波前掃過的扇形：遞色光（＝打擊範圍），推到底後淡出
        if (wash <= 0) return;
        const qd = d / R0, cx = Math.floor(x / 2), cy = Math.floor(y / 2);
        const k = qd * 0.6 + rand(cx, cy, ph) * 0.45;
        out.c = k > 0.9 ? C[4] : k > 0.6 ? C[3] : C[2];
        out.a = (0.08 + 0.26 * qd) * wash;
      });
      // 推到底：外緣碎成點的殘痕
      if (t >= PUSH) {
        const k = 1 - clamp((t - PUSH) / 0.35);
        if (k > 0) {
          const n = Math.ceil(half * R0 / 2);
          for (let j = 0; j <= n; j++) {
            if (rand(j, 3) > k * 1.2) continue;
            const a = aim - half + (2 * half * j) / n;
            p.dot(Math.cos(a) * (R0 + 1), Math.sin(a) * (R0 + 1), C[5], k);
          }
        }
      }
      if (t < 0.12) p.glow(0, 0, Math.min(R0 * 0.3, 40), C[3], 0.5 * (1 - t / 0.12));
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}
