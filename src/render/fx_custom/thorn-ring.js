// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：斜視角的「荊棘環」——以腳下為圓心，帶鉤的荊棘沿著一圈橢圓
// （左右 radius、前後 radius × 0.6）從後面往兩邊一根接一根冒出來，腳邊長葉子、噴土與綠光，站一會兒再縮回地裡；
// 地上一圈斷斷續續的根／裂縫把每根荊棘的腳連起來。後半圈（y < 0）在 drawBack 畫、前半圈在 draw 畫，站在中間的角色會被圍在裡面。
// 圖樣照 vendor 的 nature/thorns 改寫（荊棘本體的明暗與倒鉤、腳邊的葉子、碎石、粉塵與光點、時間軸完全照搬；
// 石塊與葉子用 nature/_lib 的 stoneShape／drawRock／drawLeaf）。vendor 的是側視：整排荊棘往右排在一條水平線上，看不出前後範圍。
// 選項：radius（像素，14–160）、palette（荊棘 8 色）、glow（綠光 4 色）、soil（土 8 色）、count（密度：6＝預設，12＝兩倍密）、seed。
// 使用者：荊棘光環精華的身上特效（配方在 src/content/skill_fx_recipes.js）。
import { Particles, Lights, P, Rng, fit, clamp, smooth, ease, rand, TAU, WHITE } from "../../vendor/pixelfx/core/index.js";
import { drawRock, stoneShape, drawLeaf } from "../../vendor/pixelfx/fx/nature/_lib.js";

export const meta = {
  name: "Thorn ring",
  desc: "Oblique-view ring of thorns: a rooty seam races both ways round an ellipse on the floor and hooked thorns punch up out of it one after another, leaning outward, in bursts of dirt and green light; they hold, then sink.",
  tags: ["nature", "thorns", "plant", "spikes", "ground", "ring", "aura", "one-shot"],
  size: [240, 200],
  origin: [120, 136],
  duration: 2.4,
  loop: false,
  fps: 30,
  options: {
    palette: ["#160c0e", "#2e1418", "#4e2224", "#743a30", "#9a5a3e", "#c08458", "#e2b484", "#fbe8c8"],
    glow: ["#123818", "#2f7a2a", "#6cb83a", "#c8f070"],
    soil: ["#120c0c", "#251917", "#3b2a24", "#553d31", "#715440", "#8f6e52", "#b8966e", "#e6d0a8"],
    count: 6,
    radius: 60,
    seed: 8,
  },
};

const SQUASH = 0.6; // 前後壓扁成橢圓（斜視角；跟 ice-spike-ring、quake-ring 一樣）
const RISE = 0.11, SINK = 0.36; // 同 vendor：冒出來、縮回去各花多久
const FIRST = 0.12, WAVE = 0.375, SINK0 = 1.45, SINKWAVE = 0.3; // 同 vendor 第一根到最後一根的時間（0.12→0.495 冒出、1.45→1.75 開始縮）
const SPACING = 16; // 沿著橢圓每幾像素一根

// 一根帶鉤的荊棘（vendor thorns.js 的 thorn 原樣；多了腳的 y、鉤可以往左、倒鉤長在鉤的反方向）
function thorn(p, s, h, C, opts) {
  if (h < 1.5) return;
  const { x, w, hook, lean } = s, gy = Math.round(s.y), base = opts.base ?? 0, white = opts.white, back = hook < 0 ? 1 : -1;
  const cx = (u) => x + lean * u + hook * Math.pow(u, 2.4), hw = (u) => (w / 2) * Math.pow(1 - u, 0.9) + 0.25;
  const inside = (px, py) => {
    const u = (base - (py + 0.5)) / h;
    if (u < 0 || u > 1 || py + 0.5 > 0) return false;
    const c = cx(u), fx = px + 0.5;
    return Math.abs(fx - c) <= hw(u);
  };
  const ext = w / 2 + Math.abs(lean) + Math.abs(hook) + 3, X0 = Math.floor(x - ext), X1 = Math.ceil(x + ext);
  for (let py = Math.floor(base - h) - 1; py <= Math.min(0, Math.ceil(base)); py++)
    for (let px = X0; px <= X1; px++) {
      if (!inside(px, py)) {
        if (py <= 0 && (inside(px - 1, py) || inside(px + 1, py) || inside(px, py + 1) || inside(px, py - 1))) p.dot(px, py + gy, C[0], opts.a ?? 1);
        continue;
      }
      if (white) {
        p.px(px, py + gy, WHITE);
        continue;
      }
      const u = (base - (py + 0.5)) / h, c = cx(u), r = hw(u), q = (px + 0.5 - (c - r)) / (2 * r);
      let i = q < 0 ? 4 : q < 0.16 ? 6 : q < 0.36 ? 5 : q < 0.46 ? 7 : q < 0.7 ? 4 : q < 0.86 ? 3 : 2;
      if (u > 0.86) i = q < 0.6 ? 7 : 5;
      if (i < 7 && i > 2 && rand(px, Math.floor((py + 0.5 - base) / 3), s.seed) < 0.12) i -= 1;
      p.px(px, py + gy, C[i]);
    }
  // 倒鉤：長在背側（鉤的反方向），往上往外翹
  if (!white && h > 14) {
    const u0 = 0.34, u1 = 0.46, y0 = base - u0 * h, y1 = base - u1 * h, e0 = cx(u0) + back * hw(u0), e1 = cx(u1) + back * hw(u1), L = w * 0.45;
    if (y0 <= 0) {
      const tx = e1 + back * L, ty = y1 - L * 0.7, o = back < 0 ? 0.5 : -0.5;
      p.tri(e0 + o, y0 + gy, e1 + o, y1 + gy, tx, ty + gy, C[3]);
      p.line(e1, y1 + gy, tx, ty + gy, C[6]);
      p.px(tx, ty + gy, C[7]);
      p.line(e0, y0 + 1 + gy, tx - back, ty + 1 + gy, C[0]);
    }
  }
}

export function create(o) {
  const C = fit(o.palette, 8), G = fit(o.glow, 4), S = fit(o.soil, 8), R = new Rng(o.seed);
  const RAD = clamp(o.radius ?? 60, 14, 160), RY = RAD * SQUASH;
  // 荊棘大小：radius ≥ 50 用 vendor 的大小，再小就跟著縮（半徑 20 的圈長小荊棘）
  const SZ = RAD >= 50 ? 1 : 0.42 + 0.58 * ((RAD - 14) / 36);

  // 沿著橢圓走的弧長表：從正後方（-90°）順時針繞一圈；at(d) → 弧長 d 的那一點
  const M = 360, arc = [0];
  const pt = (a) => [Math.cos(a) * RAD, Math.sin(a) * RY];
  for (let i = 1; i <= M; i++) {
    const [ax, ay] = pt(-Math.PI / 2 + ((i - 1) / M) * TAU), [bx, by] = pt(-Math.PI / 2 + (i / M) * TAU);
    arc.push(arc[i - 1] + Math.hypot(bx - ax, by - ay));
  }
  const PER = arc[M], HALF = PER / 2;
  const angleAt = (d) => {
    d = ((d % PER) + PER) % PER;
    let i = 1;
    while (i < M && arc[i] < d) i++;
    return -Math.PI / 2 + ((i - 1 + (d - arc[i - 1]) / Math.max(1e-6, arc[i] - arc[i - 1])) / M) * TAU;
  };

  const n = Math.max(5, Math.round((PER / SPACING) * (Math.max(1, o.count ?? 6) / 6)));
  const sparks = [G[3], G[2], G[1], G[0]];
  const lights = new Lights(), chips = [];
  const d0 = R.range(0, PER / n);
  const list = Array.from({ length: n }, (_, i) => {
    const d = d0 + ((i + R.range(-0.28, 0.28)) / n) * PER, a = angleAt(d), jit = 1 + R.range(-0.06, 0.06);
    const ca = Math.cos(a), dd = ((d % PER) + PER) % PER, far = Math.min(dd, PER - dd) / HALF; // far：離正後方多遠（0–1）＝冒出的順序
    const k = clamp(0.3 + 0.5 * R.next() + (i % 3 === 0 ? 0.15 : 0), 0.25, 0.95), h = (12 + 36 * k + R.range(-1.5, 1.5)) * SZ;
    const out = clamp(ca * 1.6 + R.range(-0.25, 0.25), -1, 1); // 往外：左右兩側最明顯，正前正後幾乎直立
    return {
      x: ca * RAD * jit, y: Math.sin(a) * RY * jit, h, w: (6 + 9 * k) * SZ, k,
      lean: (out * (1.5 + k * 2.5) + R.range(-0.8, 0.8)) * SZ,
      hook: h * R.range(0.14, 0.22) * (Math.abs(out) < 0.2 ? R.sign() * 0.5 : out),
      at: FIRST + far * WAVE + R.range(-0.02, 0.02), sink: SINK0 + far * SINKWAVE + R.range(-0.03, 0.03), seed: R.int(1, 999), up: false, down: false,
    };
  });
  for (const s of list) s.ps = new Particles({ rng: R, ground: () => s.y, sparks }); // 每根各一組粒子：土粒落回它自己腳邊的地面
  list.sort((p, q) => p.y - q.y); // 後面的先畫
  const backs = list.filter((s) => s.y < 0), fronts = list.filter((s) => s.y >= 0);

  // 地上的根：沿著橢圓一像素一個點，往內外扭一點；seam[i] = { x, y, d（離正後方的弧長）, nx, ny（往外） }
  const seam = [], ph1 = R.range(0, TAU), ph2 = R.range(0, TAU);
  for (let d = 0; d < PER; d += 1) {
    const a = angleAt(d), wob = (Math.sin(a * 5 + ph1) * 1.6 + Math.sin(a * 13 + ph2) * 0.9) * Math.min(1, RAD / 40);
    const nx = Math.cos(a), ny = Math.sin(a) * SQUASH, nl = Math.hypot(nx, ny) || 1;
    seam.push({ x: Math.cos(a) * RAD + (nx / nl) * wob, y: Math.sin(a) * RY + (ny / nl) * wob * SQUASH, d: Math.min(d, PER - d), nx: nx / nl, ny: ny / nl, i: seam.length });
  }
  // 每根荊棘腳邊兩三條小根，伸向兩旁的地縫
  const roots = [];
  for (const s of list) for (let j = 0, m = R.int(2, 3); j < m; j++) {
    const a = R.range(0, TAU), L = (3 + s.w * 0.5) * R.range(0.7, 1.3);
    roots.push({ s, x1: s.x + Math.cos(a) * L, y1: s.y + Math.sin(a) * L * SQUASH, bend: R.range(-1.5, 1.5) });
  }

  let t = 0;
  const chip = (s, sp, nn) => {
    for (let i = 0; i < nn; i++) {
      const a = -Math.PI / 2 + R.range(-1.1, 1.1), v = R.range(60, 210) * sp;
      chips.push({ x: s.x + R.range(-3, 3), y: -1, gy: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: R.range(0, TAU), va: R.range(-15, 15), s: R.range(1.3, 2.6) * Math.sqrt(sp), pts: stoneShape(R), life: Math.min(R.range(0.7, 1.1), meta.duration - 0.05 - t) });
    }
  };
  const grown = (s) => (t < s.at ? 0 : ease.outBack(clamp((t - s.at) / RISE), 2.4));
  const sunk = (s) => smooth(s.sink, s.sink + SINK, t);

  const drawThorns = (p, group) => {
    for (const s of group) {
      const g = grown(s), k = sunk(s);
      if (g <= 0 || k >= 1) continue;
      thorn(p, s, s.h * g, C, { white: t - s.at < 0.035, base: k * s.h * 1.05 });
      if (t - s.at < 0.3) p.glow(s.x, s.y - s.h * 0.5 * g, s.h * 0.6 + 6, G[2], 0.35 * (1 - (t - s.at) / 0.3));
      // 腳邊一圈葉子：冒出來時張開、縮回去時收起來（同 vendor）
      const lk = clamp((t - s.at - 0.04) / 0.18) * (1 - k), lw = s.w * 0.5;
      if (lk > 0.05)
        for (const [sd, a0, sz] of [[-1, -2.5, 1], [1, -0.55, 0.9], [-1, -1.9, 0.7]]) {
          const la = a0 + sd * 0.25 * (1 - lk) + Math.sin(t * 4 + s.x) * 0.06, L = (5 * SZ + s.w * 0.45) * sz * lk;
          drawLeaf(p, s.x + sd * lw + Math.cos(la) * L * 0.5, s.y - 1 + Math.sin(la) * L * 0.5, L, 1.4 * SZ + s.w * 0.1 * sz, la, 0.35, [G[0], G[1], G[2], G[3]]);
        }
      p.glow(s.x, s.y - 2, s.w + 6, G[2], 0.18 * lk);
    }
  };
  const drawChips = (p, front) => {
    for (const c of chips) if (c.gy >= 0 === front) drawRock(p, c.x, c.gy + c.y, c.s, c.a, c.pts, S, Math.min(1, c.life / 0.25));
  };

  return {
    update(dt) {
      t += dt;
      const f = Math.min(1, dt * 120);
      for (const s of list) {
        const k = s.h / 48, ps = s.ps, v0 = 0.6 + 0.6 * k;
        if (!s.up && t >= s.at) {
          s.up = true;
          lights.add(s.x, s.y - s.h * 0.5, 18 + 18 * k, WHITE, 0.45, 0.08);
          lights.add(s.x, s.y - s.h * 0.4, 26 + 26 * k, G[2], 0.45, 0.4);
          chip(s, v0, 2 + Math.round(4 * k));
          for (let i = 0; i < 7 + 12 * k; i++) {
            const a = -Math.PI / 2 + R.range(-1, 1), v = R.range(60, 230) * v0;
            ps.spawn(P.GRIT, s.x + R.range(-s.w / 3, s.w / 3), s.y - 1, Math.cos(a) * v, Math.sin(a) * v, R.range(0.6, 1.1), R.pick([S[5], S[4], S[3]]), R.chance(0.3) ? 2 : 1);
          }
          for (let i = 0; i < 2 + 4 * k; i++) ps.spawn(P.SMOKE, s.x + R.range(-4, 4), s.y - R.range(1, 4), R.sign() * R.range(20, 80) * SZ, -R.range(5, 25), R.range(0.7, 1.2), S[5], R.range(3, 5.5) * (0.6 + 0.5 * k), 0, 0);
          for (let i = 0; i < 2 + 3 * k; i++) ps.spawn(P.STAR, s.x + s.hook * 0.8 + R.range(-3, 3), s.y - s.h * R.range(0.5, 1), R.range(-10, 10), -R.range(5, 20), R.range(0.3, 0.6), G[3], R.range(0.8, 2), R.range(0, 0.12));
          for (let i = 0; i < 4; i++) ps.spawn(P.MOTE, s.x + R.range(-3, 3), s.y - R.range(2, s.h * 0.6), R.range(-20, 20), -R.range(30, 70), R.range(0.4, 0.8), G[3], 0.7);
        }
        if (!s.down && t >= s.sink) {
          s.down = true;
          chip(s, 0.35, 1 + Math.round(2 * k));
          for (let i = 0; i < 3 + 3 * k; i++) ps.spawn(P.DUST, s.x + R.range(-s.w / 2, s.w / 2), s.y - R.range(0, 3), R.sign() * R.range(15, 50), -R.range(2, 10), Math.min(R.range(0.4, 0.7), meta.duration - 0.05 - t), S[5], R.range(2, 4));
        }
        // 站著的時候，亮的那一側偶爾閃一下
        if (s.up && !s.down && t > s.at + 0.2 && R.chance(0.05 * f)) ps.spawn(P.STAR, s.x + s.lean * 0.5 - s.w * 0.15, s.y - s.h * R.range(0.3, 0.8), 0, -3, R.range(0.25, 0.45), C[7], R.range(0.8, 1.8));
      }
      for (let i = chips.length - 1; i >= 0; i--) {
        const c = chips[i];
        if ((c.life -= dt) <= 0) { chips.splice(i, 1); continue; }
        c.vy += 950 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.a += c.va * dt;
        if (c.y > 0 && c.vy > 0) c.vy > 120 ? ((c.y = 0), (c.vy *= -0.3), (c.vx *= 0.6), (c.va *= 0.5)) : ((c.y = 0), (c.vy = c.vx = c.va = 0));
      }
      for (const s of list) s.ps.update(dt);
      lights.update(dt);
    },
    drawBack(p) {
      // 地縫／根：從正後方往兩邊繞著橢圓竄，裂口裡透綠光，最後合上（vendor 那條沿地面往前竄的縫，彎成一圈）
      const run = ease.outCubic(clamp((t - 0.04) / 0.5)) * (HALF + 2), fade = 1 - smooth(1.9, 2.3, t), cool = 1 - smooth(0.6, 1.2, t);
      for (const q of seam) {
        if (q.d > run) continue;
        const hot = clamp(1 - (run - q.d) / 18) * cool, h = rand(q.i, 31), gap = rand(Math.floor(q.i / 5), 47) < 0.24 && hot < 0.1; // 斷斷續續，不是一條乾淨的線
        if (!gap) p.dot(q.x, q.y, hot > 0.4 ? G[3] : hot > 0.1 ? G[2] : h < 0.3 ? S[1] : S[0], fade);
        if (h < 0.5 && !gap) p.dot(q.x + q.nx, q.y + q.ny + (Math.abs(q.ny) < 0.4 ? 1 : 0), S[1], fade * 0.8);
        if (h < 0.15) p.dot(q.x - q.nx * 1.5, q.y - q.ny * 1.5, S[4], fade);
        if (h > 0.93 && !gap) p.dot(q.x - q.nx, q.y - q.ny, G[0], fade); // 根上帶一點綠
        if (hot > 0.3 && (q.i & 3) === 0) p.glow(q.x, q.y, 6, G[2], 0.3 * hot);
      }
      for (const r of roots) {
        const s = r.s, k = clamp((t - s.at) / 0.2) * (1 - sunk(s));
        if (k <= 0.05) continue;
        const mx = (s.x + r.x1) / 2 + r.bend, my = (s.y + r.y1) / 2, ex = s.x + (r.x1 - s.x) * k, ey = s.y + (r.y1 - s.y) * k;
        p.line(s.x, s.y, mx, my, S[1], fade);
        if (k > 0.5) p.line(mx, my, ex, ey, S[2], fade);
        p.dot(ex, ey, G[1], fade * k);
      }
      for (const s of backs) s.ps.draw(p, "back");
      drawThorns(p, backs);
      drawChips(p, false);
      for (const s of backs) s.ps.draw(p, "front");
    },
    draw(p) {
      for (const s of fronts) s.ps.draw(p, "back");
      drawThorns(p, fronts);
      drawChips(p, true);
      for (const s of fronts) s.ps.draw(p, "front");
      lights.draw(p);
    },
  };
}
