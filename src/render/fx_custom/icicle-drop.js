// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：斜視角的「冰柱墜落」——冰柱掛在上方的霜簷、顫動、折斷、落下、刺進地面閃白
// （這一段跟 vendor 的 ice/icicle-fall 一模一樣，時間也一樣）；地板上的部分改成鋪在橢圓上（左右 radius、前後 radius × 0.6）：
// 落點的影子／霜痕是橢圓、碎冰與冰塊往地板的四面八方飛出去再彈跳停下、霜霧是一圈往外推的霧團、地上留一片會退掉的霜。
// 照 vendor 的 ice/icicle-fall 改寫（冰柱、碎片、冰塊都用它原本的畫法與模擬；碎片只多了一個「在地板上往哪個方向」）。
// vendor 的是側視的：碎冰與霜霧全排在一條水平線上，看不出前後打到哪（使用者 2026-12-08）。
// 選項：palette（冰 8 色）、seed（同 vendor）、radius（像素：碎冰與霜鋪多遠，預設 64＝vendor 的範圍；冰柱本身大小不變）。
// 使用者：還沒有配方用它（要用的時候把配方裡的 ice/icicle-fall 換成 custom/icicle-drop，skip／speed 不用改：時間軸相同）。
// The break recipe (a white frame, the ice flung apart as shards with ice dust and glints) is adapted from
// Sprite Fusion's open-source ice (https://www.spritefusion.com/pixel-art-vfx/ice), MIT License,
// Copyright (c) 2026 Hugo Duprez.
import { Particles, Bits, Lights, P, B, Rng, fit, sparkle, band, clamp, smooth, seg, ease, rand, TAU, WHITE, GRAVITY } from "../../vendor/pixelfx/core/index.js";
import { Panes, splitPoly, centroid, endBy } from "../../vendor/pixelfx/fx/ice/_lib.js";

export const meta = {
  name: "Icicle drop",
  desc: "An icicle drips and trembles, snaps off its frosted root, drops, stabs the floor and bursts: shards and chunks scatter over an ellipse of floor (oblique view), a ring of frost mist rolls out and a frosty patch fades.",
  tags: ["ice", "icicle", "fall", "trap", "shatter", "one-shot"],
  size: [192, 164],
  origin: [96, 104],
  duration: 2.6,
  loop: false,
  fps: 30,
  bg: "ground",
  options: { palette: ["#151a3d", "#212f6b", "#2c58aa", "#3a8bd8", "#62c8f4", "#a6ecff", "#dcfbff", "#ffffff"], radius: 64, seed: 4 },
};

const ROOT = -80, LEN = 36, W = 12; // where it hangs, how long, how wide at the root
const DRIP = 0.16, TREMBLE = 0.3, SNAP = 0.6, FREE = SNAP + 0.04;
const SQUASH = 0.6; // 前後壓扁成橢圓（斜視角；跟 quake-ring、ice-spike-ring 一樣）
const SPREAD = 60; // radius ÷ 這個數＝碎冰往外的速度倍率（vendor 排成一條線時飛到 64 左右；鋪到地板上之後方向散開，稍微加快才鋪得到邊）
const FALL_T = Math.sqrt((2 * (-ROOT - LEN)) / GRAVITY), IMPACT = FREE + FALL_T;

// the icicle: a rippled taper hanging from (x, top), lit down its left side with a bright core streak, rings of
// light at the ripples, deep on the right, a dark rim. white flashes it; cut hides the top rows (snapped root).
function icicle(p, C, x, top, len, w, opts = {}) {
  const hw = (u) => (w / 2) * Math.pow(1 - u, 0.75) * (1 + 0.14 * Math.sin(u * 13 + 0.5)) * (u < 0.08 ? 1.15 : 1) + 0.3;
  const tilt = opts.tilt ?? 0, cut = opts.cut ?? 0;
  p.shade(x - w / 2 - 4, top - 1, x + w / 2 + 4 + Math.abs(tilt) * len, top + len + 1, (px, py, o) => {
    const u = (py - top) / len, cx = x + tilt * len * u + 0.7 * Math.sin(u * 6 + 1), s = px - cx;
    if (u < cut || u > 1) return;
    const h = hw(u);
    if (Math.abs(s) > h + 1) return;
    if (Math.abs(s) > h) {
      o.c = C[1];
      return;
    }
    if (opts.white) return (o.c = WHITE);
    const q = s / h, ring = Math.sin(u * 13 + 0.5) > 0.7;
    let c = u > 0.88 ? WHITE : q < -0.72 ? C[6] : q < -0.2 ? (ring ? C[7] : C[5]) : q < 0.18 ? (u < 0.72 ? C[7] : C[6]) : q > 0.8 ? C[2] : Math.abs(q - 0.45) < 0.1 && u > 0.15 && u < 0.6 ? C[5] : q < 0.6 ? C[4] : C[3];
    if (opts.glint >= 0 && q < 0.25 && Math.abs(u - opts.glint) < 0.06) c = WHITE;
    o.c = c;
  });
}

export function create(o) {
  const C = fit(o.palette, 8), R = new Rng(o.seed), floor = () => 0;
  const RAD = clamp(o.radius ?? 64, 10, 140), K = RAD / SPREAD;
  const ps = new Particles({ rng: R, ground: floor, sparks: [C[7], C[6], C[5], C[4]], haze: C[5] });
  const psFront = new Particles({ rng: R, sparks: [C[7], C[6], C[5], C[4]], haze: C[5] }); // 前半圈的霧團：畫在碎冰前面
  const bits = new Bits({ ground: floor }), lights = new Lights();
  // 落地之後的碎片：vendor 的模擬照跑（x＝沿著自己那個方向離起點多遠、y＝高度），多記「地板上的起點 ox, oy」與「方向 th」；
  // 畫的時候才換成畫面位置（floorX／floorY）。沒有 th 的（水滴、折斷時的碎屑）照 vendor 原樣。
  const dir = (th, ox = 0, oy = 0) => ({ ox, oy, cx: Math.cos(th), sy: Math.sin(th) * SQUASH });
  const floorX = (q) => (q.cx === undefined ? q.x : q.ox + q.cx * q.x);
  const floorY = (q) => (q.cx === undefined ? 0 : q.oy + q.sy * q.x); // 腳下那一點在畫面上的 y（高度另外加）
  const drawOnFloor = (sys, ...args) => {
    const list = sys.list, sorted = list.map((q) => ({ q, x: q.x, y: q.y, d: floorY(q) })).sort((a, b) => a.d - b.d); // 後面的先畫
    for (const s of sorted) (s.q.x = floorX(s.q)), (s.q.y = s.y + s.d);
    sys.list = sorted.map((s) => s.q);
    sys.draw(p_, ...args);
    sys.list = list;
    for (const s of sorted) (s.q.x = s.x), (s.q.y = s.y);
  };
  let p_ = null;
  const splinter = (q, n) => {
    const x = floorX(q), y = floorY(q);
    for (let i = 0; i < n; i++) {
      const th = R.range(0, Math.PI);
      bits.add({ kind: B.SHARD, x: R.range(-2, 2), y: -1, vx: (Math.abs(q.vx) * 0.5 + R.range(-45, 45)) * R.sign(), vy: -R.range(30, 100), g: 0.8, drag: 0.6, bounce: 0.35, life: R.range(0.4, 0.75), a: R.range(0, TAU), va: R.range(-18, 18), s: R.range(1.2, 2.4), c: C[R.int(4, 7)], ...dir(th, x, y) });
    }
  };
  const panes = new Panes({
    ground: floor,
    onLand: (q, x, y, v) => {
      if (v < 100) return;
      (floorY(q) < 0 ? ps : psFront).spawn(P.VAPOUR, floorX(q), floorY(q) - 1, R.range(-15, 15), -R.range(2, 8), R.range(0.4, 0.6), C[6], R.range(1.4, 2.2));
      splinter(q, 2);
    },
    onCrumble: (q) => splinter(q, 3),
  });
  // 地上的霜：橢圓裡疏疏的霜點（越靠中心越密），有些是立起來的小霜晶；位置用雜湊決定，不動到亂數的順序
  const PATCH = RAD * 0.72, frost = [];
  for (let y = -Math.ceil(PATCH * SQUASH); y <= PATCH * SQUASH; y++)
    for (let x = -Math.ceil(PATCH); x <= PATCH; x++) {
      const d = Math.hypot(x + 0.5, (y + 0.5) / SQUASH) / PATCH, h = rand(x, y * 3 + 23, o.seed);
      if (d < 1 && h < 0.3 * (1 - d) ** 1.3 + 0.015) frost.push({ x, y, d, h: rand(x, y, 7), up: rand(x, y, 3) < 0.07 ? 1 + Math.round(rand(x, y, 5) * 2.5 * (1 - d)) : 0 });
    }
  // the rime it hangs from: a frosted crust with stubs of older icicles
  const rime = [];
  for (let x = -18; x <= 18; x++) {
    const h = rand(x, o.seed, 2), d = Math.abs(x) / 18;
    rime.push({ x, h: 1 + Math.round((0.6 + h * 1.8) * (1 - d * 0.7)), stub: h < 0.3 && Math.abs(x) > 7 ? 2 + Math.round(rand(x, 5) * 5 * (1 - d * 0.5)) : 0 });
  }
  let t = 0, snapped = false, landed = false, dripped = false, y = 0;
  const top = () => ROOT + (t < FREE ? 0 : 0.5 * GRAVITY * (t - FREE) ** 2);

  return {
    update(dt) {
      t += dt;
      // a drop of meltwater swells at the tip and falls
      if (!dripped && t >= DRIP) {
        dripped = true;
        bits.add({ kind: B.DRIP, x: 0.5, y: ROOT + LEN + 1, vy: 20, g: 0.9, life: 1.2, c: C[6] });
      }
      // it trembles: frost sifts down from the root
      if (t > TREMBLE && t < SNAP && R.chance(0.25)) ps.spawn(P.FLAKE, R.range(-6, 6), ROOT + R.range(0, 3), R.range(-8, 8), R.range(5, 20), R.range(0.6, 1.1), R.chance(0.5) ? WHITE : C[6], R.range(0.5, 1.1));
      // it snaps: a crack flashes across the root, chips and a puff burst off
      if (!snapped && t >= SNAP) {
        snapped = true;
        lights.add(0, ROOT + 4, 24, WHITE, 0.6, 0.1);
        lights.add(0, ROOT + 4, 32, C[5], 0.4, 0.3);
        for (let i = 0; i < 7; i++) {
          const a = R.range(0, TAU), sp = R.range(30, 110);
          bits.add({ kind: B.SHARD, x: R.range(-4, 4), y: ROOT + 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, g: 0.8, drag: 0.8, bounce: 0.3, life: R.range(0.5, 0.9), a: R.range(0, TAU), va: R.range(-20, 20), s: R.range(1, 2), c: C[R.int(5, 7)] });
        }
        for (let i = 0; i < 3; i++) ps.spawn(P.VAPOUR, R.range(-5, 5), ROOT + 2, R.range(-25, 25), R.range(-5, 5), R.range(0.4, 0.7), C[6], R.range(1.6, 2.6));
        for (let i = 0; i < 5; i++) ps.spawn(P.FLAKE, R.range(-6, 6), ROOT + 2, R.range(-30, 30), R.range(-20, 20), R.range(0.6, 1.2), R.chance(0.5) ? WHITE : C[6], R.range(0.5, 1.3));
      }
      // falling: it sheds frost motes that hang in the air behind it
      if (t > FREE && t < IMPACT && R.chance(0.5)) {
        const tp = top();
        ps.spawn(P.MOTE, R.range(-3, 3), tp + R.range(0, LEN * 0.6), R.range(-10, 10), R.range(-40, -10), R.range(0.2, 0.35), R.chance(0.5) ? C[6] : C[5], 0.6);
      }
      // it stabs the floor and bursts
      if (!landed && t >= IMPACT) {
        landed = true;
        const tp = -LEN;
        lights.add(0, -16, 46, WHITE, 0.85, 0.12);
        lights.add(0, -16, 58, C[4], 0.5, 0.5);
        // the icicle in pieces: cut across its length, then down the middle
        let parts = [[[-W / 2, tp], [W / 2, tp], [0.5, 0]]];
        for (const v of [0.3, 0.58, 0.8]) parts = parts.flatMap((poly) => splitPoly(poly, 0, tp + LEN * v + R.range(-2, 2), R.range(-0.4, 0.4)));
        parts = parts.flatMap((poly) => (centroid(poly).area > 22 ? splitPoly(poly, centroid(poly).x, centroid(poly).y, Math.PI / 2 + R.range(-0.5, 0.5)) : [poly]));
        for (const part of parts) {
          const m = centroid(part), side = m.x < 0.5 ? -1 : 1, low = clamp(-m.y / LEN);
          panes.add({
            pts: part.map(([x, y]) => [x - m.x, y - m.y]), x: m.x, y: m.y, vx: (side * R.range(30, 110) + R.range(-15, 15)) * K, ...dir(R.range(-0.5, 0.5) * Math.PI), vy: -R.range(70, 200) * (0.4 + low), a: 0, va: R.range(-12, 12), f: R.range(-0.7, 0.7), vf: R.range(-8, 8),
            lit: 0.75, g: 0.9, drag: 0.6, bounce: 0.35, solid: true, ridge: Math.PI / 2, brittle: 2, crumble: R.range(0.15, 0.45), life: R.range(1, 1.4),
          });
        }
        // 碎冰與冰塊：往地板的四面八方飛（th），落在橢圓裡
        for (let i = 0, n = Math.round(52 * clamp(RAD / 64, 0.6, 1.7)); i < n; i++) {
          const a = -Math.PI / 2 + R.range(-1.25, 1.25), sp = R.range(60, 230);
          bits.add({ ...dir(R.range(-0.5, 0.5) * Math.PI), kind: R.chance(0.15) ? B.CHUNK : B.SHARD, x: R.range(-3, 3), y: -R.range(1, 10), vx: Math.cos(a) * sp * K, vy: Math.sin(a) * sp, g: 0.85, drag: 0.6, bounce: 0.32, life: R.range(0.6, 1.2), a: R.range(0, TAU), va: R.range(-22, 22), s: R.range(1.2, 3), c: C[R.int(4, 7)], ramp: [C[1], C[3], C[4], C[6], C[7]] });
        }
        // 霜霧：一圈霧團往外推到橢圓邊（霧的阻力 4 → 大約飄 速度 ÷ 4 那麼遠）；後半圈在碎冰後面、前半圈在前面
        for (let i = 0, n = Math.round(10 + RAD / 4); i < n; i++) {
          const g = ((i + R.range(0, 1)) / n) * TAU, ca = Math.cos(g), sa = Math.sin(g), d0 = R.range(0, 8), v = RAD * 4 * R.range(0.45, 0.95);
          (sa < 0 ? ps : psFront).spawn(P.VAPOUR, ca * d0, sa * d0 * SQUASH - R.range(0, 3), ca * v, sa * v * SQUASH - R.range(2, 14), R.range(0.6, 1.1), C[6], R.range(2.2, 3.8) * clamp(0.6 + K * 0.4, 0.7, 1.4));
        }
        for (let i = 0; i < 12; i++) ps.spawn(P.FLAKE, R.range(-6, 6), -R.range(2, 16), R.range(-70, 70), -R.range(30, 110), R.range(1, 1.5), R.chance(0.6) ? WHITE : C[6], R.range(0.5, 1.5));
        for (let i = 0; i < 6; i++) ps.spawn(P.STAR, R.range(-24, 24) * K, -R.range(4, 34) + R.range(-14, 14) * K * SQUASH, R.range(-10, 10), -R.range(4, 14), R.range(0.4, 0.8), R.chance(0.5) ? WHITE : C[6], R.range(1, 2.2));
      }
      if (landed && t < IMPACT + 0.9 && R.chance(0.08) && bits.list.length) {
        const b = R.pick(bits.list);
        ps.spawn(P.STAR, floorX(b), floorY(b) + b.y - 1, 0, -3, R.range(0.2, 0.4), R.chance(0.5) ? WHITE : C[6], R.range(0.6, 1.4));
      }
      ps.update(dt);
      psFront.update(dt);
      bits.update(dt);
      panes.update(dt);
      lights.update(dt);
      endBy(t, meta.duration, ps, psFront, bits, panes);
    },
    drawBack(p) {
      // its shadow gathers on the floor as it comes down: an ellipse (oblique view) with a faint frosted rim
      if (t > TREMBLE && t < IMPACT + 0.05) {
        const k = t < FREE ? seg(t, TREMBLE, FREE) * 0.35 : 0.35 + 0.65 * seg(t, FREE, IMPACT), rx = 4 + 9 * k, ry = rx * SQUASH;
        for (let y = Math.floor(-ry); y <= ry; y++)
          for (let x = Math.floor(-rx); x <= rx; x++) {
            const f = 1 - ((x + 0.5) / rx) ** 2 - ((y + 0.5) / ry) ** 2;
            if (f <= 0) continue;
            p.blend(x + 0.5, y + 0.5, C[0], 0.7 * k * Math.min(1, f * 1.6));
            if (f < 0.3 && rand(x, y, 11) < 0.5) p.dot(x + 0.5, y + 0.5, f < 0.12 ? C[3] : C[2], 0.55 * k);
          }
      }
      // frost splashed across the floor where it struck (an elliptical patch), melting away
      if (t >= IMPACT) {
        const g = ease.outCubic(seg(t, IMPACT, IMPACT + 0.25)), out = 1 - smooth(IMPACT + 0.8, IMPACT + 1.5, t);
        for (const f of frost) {
          const a = out * clamp((g * 1.15 - f.d) / 0.15); // 跟 vendor 一樣：疏密只看雜湊，淡出才用遞色
          if (a <= 0) continue;
          p.dot(f.x, f.y, f.d > g - 0.12 || f.h < 0.12 ? WHITE : f.h < 0.4 ? C[6] : f.h < 0.72 ? C[5] : C[4], a);
          for (let j = 1; j <= f.up; j++) p.dot(f.x, f.y - j, j === f.up ? WHITE : C[5], a);
        }
        const k = seg(t, IMPACT, IMPACT + 0.35);
        if (k < 1) band(p, 0, 0.5, 6 + (RAD * 0.95 - 6) * ease.outCubic(k), SQUASH, Math.max(1, 4 * (1 - k)), 1.1 - k, [C[3], C[4], C[5], C[6]], (a) => Math.sin(a) < 0);
      }
      ps.draw(p, "back");
    },
    draw(p) {
      // the rime it hangs from, fading at the end
      const ra = 1 - smooth(meta.duration - 0.7, meta.duration - 0.2, t);
      for (const r of rime) {
        // a lumpy crust: white on top, pale below, a deep underside; little icicles hang off it
        for (let j = 0; j < r.h + 1; j++) p.dot(r.x, ROOT - 1 - j, j === r.h ? WHITE : j === r.h - 1 ? C[6] : j === 0 ? C[3] : C[5], ra);
        for (let j = 0; j < r.stub; j++) p.dot(r.x, ROOT + j, j === r.stub - 1 ? WHITE : j === 0 ? C[5] : C[4], ra);
        if (r.stub > 4) p.dot(r.x + 1, ROOT, C[3], ra);
      }
      // the snapped root: a jagged stub left behind
      if (snapped)
        for (let x = -W / 2 + 1; x <= W / 2 - 1; x++) {
          const L = 1 + Math.round(rand(x, 77) * 2.5);
          for (let j = 0; j < L; j++) p.dot(x, ROOT + j, j === L - 1 ? (t < SNAP + 0.15 ? WHITE : C[6]) : x < 0 ? C[5] : C[3], ra);
        }
      p.glow(0, ROOT, 18, C[4], 0.3 * ra);
      if (t >= IMPACT) {
        const k = seg(t, IMPACT, IMPACT + 0.35);
        if (k < 1) band(p, 0, 0.5, 6 + (RAD * 0.95 - 6) * ease.outCubic(k), SQUASH, Math.max(1, 4 * (1 - k)), 1.1 - k, [C[3], C[4], C[5], C[6]], (a) => Math.sin(a) >= 0, k < 0.15);
        if (t < IMPACT + 0.22) sparkle(p, 0.5, -3, 10 * ease.outBack(Math.min(1, (t - IMPACT) / 0.05)) * (1 - (t - IMPACT) / 0.22), C[6], C[4], 0.7);
      }
      if (t < IMPACT) {
        // the icicle: trembling before it snaps, then falling with a streak of air behind it
        const tp = top(), jx = t > TREMBLE && t < SNAP ? (Math.floor(t * 36) % 2 ? 1 : 0) * Math.round(seg(t, TREMBLE, SNAP) * 1.4 + 0.4) : 0;
        const falling = t >= FREE, sp = falling ? GRAVITY * (t - FREE) : 0;
        if (falling)
          for (const [dx, k] of [[-3, 0.7], [0.5, 1], [4, 0.6]]) {
            const L = Math.min(30, sp * 0.07) * k;
            if (L > 2) p.line(dx, tp - L, dx, tp + 3, (u) => (u > 0.75 ? C[6] : u > 0.4 ? C[4] : C[3]));
          }
        const gl = (t - 0.04) / 0.3;
        icicle(p, C, jx + 0.5, tp, LEN, W, { white: t >= IMPACT - 0.025 || (t >= SNAP && t < SNAP + 0.03), glint: gl >= 0 && gl <= 1 ? gl : -1 });
        if (snapped && t < SNAP + 0.12) p.line(-W / 2 - 1, ROOT + 1, W / 2 + 1, ROOT + 1, WHITE);
        p.glow(0.5, tp + LEN * 0.5, 20, C[4], 0.28);
        // the drop of meltwater swelling at the tip
        if (t < DRIP) {
          const s = seg(t, 0, DRIP);
          p.dot(0.5, ROOT + LEN + 1, C[6], s);
          if (s > 0.6) p.px(0.5, ROOT + LEN + 2, WHITE);
        }
      }
      p_ = p;
      drawOnFloor(panes, C);
      drawOnFloor(bits);
      psFront.draw(p);
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}
