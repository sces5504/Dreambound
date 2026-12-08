// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：斜視角的「土石爆發」——地底的炸點一閃，土塊與沙礫往四面八方高高噴起，
// 落在腳下一片橢圓的地上（左右 radius、前後 radius × 0.6），落地處揚起小團塵土與碎屑；塵土貼著地面繞一圈滾出去，中間留下一個坑。
// 照 vendor 的 explosions/dirt-explosion 改寫：閃光、塵柱、時間軸、顏色、粒子的物理全部沿用，只改「地板」——vendor 是側視的，
// 土塊、塵土、坑與衝擊環全排在一條水平線上（使用者 2026-12-08）。做法同 earth-spike.js（側視物理照算，畫的時候才轉到方位角上、前後壓成橢圓）。
// 選項：palette（土 7 色）、fire（火 8 色）、seed（同 vendor）、radius（土石與塵土散多遠，像素；16–170；噴泉與塵柱的高度跟著它微調）。
// 使用者：skill.anti_gravity、skill.moon_pact_leap 的特效配方。
//
// The earth recipe (grit thrown in a fan, rocks that bounce and kick up dust, a dust column and dust rolling out along
// the floor) is adapted from Sprite Fusion's open-source explosion (https://www.spritefusion.com/pixel-art-vfx/explosion),
// MIT License, Copyright (c) 2026 Hugo Duprez.
import { Particles, Bits, Lights, P, PF, B, Rng, fit, band, clamp, smooth, ease, rand, TAU, WHITE, mix, rgb } from "../../vendor/pixelfx/core/index.js";
import { drawDirt, rock, dome, pool, cull, fadeEdges } from "../../vendor/pixelfx/fx/explosions/_lib.js";

export const meta = {
  name: "Dirt burst (oblique)",
  desc: "A buried charge goes off: a flash under the floor, dirt clods and grit thrown high in every direction that land scattered over an ellipse of floor, a brown dust plume, dust rolling out all round, and a crater left behind.",
  tags: ["explosion", "dirt", "earth", "dust", "debris", "ground", "one-shot"],
  size: [272, 300],
  origin: [136, 212],
  duration: 3.6,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: ["#1c1610", "#33281c", "#4f3f2c", "#6e5a40", "#927a58", "#b89f78", "#dcc8a2"],
    fire: ["#4a1712", "#c9281f", "#f2561d", "#ff8a2a", "#ffc23d", "#ffe26b", "#fff3a6", "#ffffff"],
    seed: 3,
    radius: 110,
  },
};

const SQUASH = 0.6; // 前後壓扁成橢圓（斜視角；跟 quake-ring、ice-spike-ring、earth-spike 一樣）
// vendor 的畫布邊界（模擬座標；粒子的物理不縮放，出了這個框就照 vendor 的做法淡掉、移除）：左右 ±127、上 203、下 31
const X0 = -127, X1 = 127, Y0 = -203, Y1 = 31;
const REACH = 110; // 落地的東西飛到這麼遠（模擬座標）就照 vendor 邊界的做法淡掉、移除；畫的時候這個距離對到橢圓的邊

export function create(o) {
  const E = fit(o.palette, 7), F = fit(o.fire, 8), R = new Rng(o.seed), floor = () => 0;
  const RAD = clamp(o.radius ?? 110, 16, 170);
  const K = RAD / REACH; // 往外飛的距離倍率
  const S = clamp(RAD / 110, 0.5, 1.3); // 空中的東西（噴泉高度、塵柱、閃光）跟著半徑微調
  const SZ = clamp(RAD / 110, 0.5, 1.15); // 塵土團與土塊的大小
  const clod = { light: E[5], body: E[3], shade: E[2] }, DUST = mix(E[4], rgb(150, 140, 150), 0.2), SOIL = mix(E[3], rgb(90, 80, 90), 0.2), DARK = mix(E[2], rgb(60, 52, 60), 0.3);
  // 三組粒子：air＝空中的（火花、塵柱，照 vendor 的側視畫）；back／front＝落地的，在炸點後面／前面（先畫／後畫）
  const air = new Particles({ rng: R, ground: floor, sparks: [F[6], F[5], F[3], F[2]] }), lights = new Lights();
  const back = new Particles({ rng: R, ground: floor }), front = new Particles({ rng: R, ground: floor });
  const clods = new Bits({ ground: floor });
  let t = 0;

  // 落地的粒子：物理照 vendor 的側視（x＝沿自己的方位角飛出去多遠、y＝離地多高），
  // 另外記它的出發點（fx, fy：地板上的位置）與方位角 th；k＝往外飛的距離倍率。畫的時候才換成畫面座標。
  const put = (kind, fx, fy, th, k, x0, y, vx, vy, life, col, size, delay = 0, flag = 0) => {
    const ca = Math.cos(th) * k, sa = Math.sin(th) * k * SQUASH;
    const sys = fy + sa * (x0 + vx * 0.4) < 0 ? back : front;
    sys.spawn(kind, x0, y, vx, vy, life, col, size, delay, flag);
    Object.assign(sys.list[sys.list.length - 1], { fx, fy, ca, sa });
  };
  // 畫之前把每顆粒子換成畫面座標（位置、速度方向、大小），畫完換回來；air 沒有方位角：整個照 S 縮放
  const drawSys = (p, sys, layer) => {
    for (const q of sys.list) {
      const fx = q.fx ?? 0, fy = q.fy ?? 0, ca = q.ca ?? S, sa = q.sa ?? 0;
      (q.sx = q.x), (q.sy = q.y), (q.svx = q.vx), (q.svy = q.vy), (q.ss = q.size);
      (q.x = fx + ca * q.sx), (q.y = fy + sa * q.sx + q.sy * S), (q.vx = ca * q.svx), (q.vy = sa * q.svx + q.svy * S);
      if (q.k === P.SMOKE || q.k === P.DUST) q.size = q.ss * SZ;
    }
    drawDirt(p, sys, layer);
    for (const q of sys.list) (q.x = q.sx), (q.y = q.sy), (q.vx = q.svx), (q.vy = q.svy), (q.size = q.ss);
  };
  const drawClods = (p, behind) => {
    for (const b of clods.list) {
      const fy = b.fy + b.sa * b.x;
      if (fy < 0 !== behind) continue;
      const sx = b.x, sy = b.y, ss = b.s;
      (b.x = b.fx + b.ca * sx), (b.y = fy + sy * S), (b.s = ss * SZ);
      rock(p, b, clod, F);
      (b.x = sx), (b.y = sy), (b.s = ss);
    }
  };

  // 坑：vendor 的 crater 改成斜視角——一個橢圓的坑（遠的那面坑壁最暗、近的坑緣受光），四周一圈堆起來的土、散落的土粒
  const CR = 21 * S, lipA = R.range(0, TAU), lipB = R.range(0, TAU);
  const pit = (p, k, a) => {
    if (k <= 0 || a <= 0) return;
    const n = E.length, rx = CR * k, ry = Math.max(1.5, CR * SQUASH * k);
    for (let py = Math.floor(-ry - 1); py <= Math.ceil(ry + 1); py++)
      for (let px = Math.floor(-rx - 1); px <= Math.ceil(rx + 1); px++) {
        const dx = (px + 0.5) / rx, dy = (py + 0.5) / ry, d = Math.sqrt(dx * dx + dy * dy);
        if (d > 1.06) continue;
        // the pit: darkest at its far side under the rim, the near wall a step lighter, a few clods lying in it
        const v = dy + (rand(px * 31 + py, 5) - 0.5) * 0.3;
        const c = d > 0.93 ? (dy < 0 ? E[3] : E[n - 2]) : v < -0.15 ? E[0] : v < 0.45 ? E[1] : E[2];
        p.dot(px, py, c, a);
      }
    // the lip: dirt heaped up all round, lit on top (drawn far to near so the near heap stands over the pit's edge)
    const ox = CR * 1.6 + 2, oy = ox * SQUASH + 2;
    for (let py = Math.floor(-oy); py <= Math.ceil(oy); py++)
      for (let px = Math.floor(-ox); px <= Math.ceil(ox); px++) {
        const dx = (px + 0.5) / rx, dy = (py + 0.5) / ry, d = Math.sqrt(dx * dx + dy * dy), g = Math.atan2(dy, dx);
        const w = 1.24 + 0.1 * Math.sin(3 * g + lipA) + 0.07 * Math.sin(7 * g + lipB);
        if (d < 0.96 || d > w) continue;
        const u = (d - 0.96) / (w - 0.96), h = Math.round(Math.sin(Math.PI * u) * 2.2 * k * Math.min(1, S + 0.2) + (rand(px * 17 + py, 3) < 0.3 ? 1 : 0) * k);
        for (let j = 0; j <= h; j++) p.dot(px, py - j, j === h ? (h > 0 ? E[n - 2] : E[3]) : j === h - 1 ? E[3] : E[2], a);
      }
    for (let i = 0; i < 44; i++) {
      const g = rand(i, 7) * TAU, d = 1.4 + rand(i, 8) * 1.3;
      if (rand(i, 10) < k) p.dot(Math.cos(g) * rx * d, Math.sin(g) * ry * d, rand(i, 11) < 0.5 ? E[3] : E[2], a);
    }
  };

  lights.add(0, -10 * S, 56 * S, F[4], 0.7, 0.22);
  lights.add(0, -4 * S, 26 * S, WHITE, 0.6, 0.06);
  // the charge: a few sparks out of the hole
  for (let i = 0; i < 14; i++) {
    const a = -Math.PI / 2 + R.range(-0.7, 0.7), sp = R.range(160, 320);
    air.spawn(P.SPARK, 0, -2, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.15, 0.35));
  }
  // the fountain: grit thrown up and out in every direction, clods thrown high, a few pebbles
  for (let i = 0; i < 480; i++) {
    const u = R.range(0.05, 0.62), a = -Math.PI / 2 + u, sp = R.range(150, 470) * (1 - 0.3 * u), th = R.range(0, TAU), d = R.range(0, 4);
    put(P.GRIT, Math.cos(th) * d, Math.sin(th) * d * SQUASH, th, K, 0, -1, Math.cos(a) * sp, Math.sin(a) * sp, R.range(1.2, 2.2), R.pick([E[1], E[2], E[2], E[3], E[3], E[4], E[5]]), R.chance(0.45) ? 2 : 1, R.range(0, 0.06));
  }
  for (let i = 0; i < 38; i++) {
    const a = -Math.PI / 2 + R.range(0.1, 0.6), sp = R.range(200, 430), th = ((i + R.range(0, 1)) * TAU) / 38, d = R.range(0, 5);
    clods.add({ kind: B.CHUNK, x: 0, y: -2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 1, drag: 0.35, bounce: 0.25, life: R.range(2.2, 3), a: R.range(0, TAU), va: R.range(-12, 12), s: i % 3 === 0 ? R.range(2.6, 3.8) : R.range(1.4, 2.4), fx: Math.cos(th) * d, fy: Math.sin(th) * d * SQUASH, ca: Math.cos(th) * K, sa: Math.sin(th) * K * SQUASH });
  }
  // the dust: a plume punched straight up, two lobes riding the fountain, and a skirt rolling out along the floor all round
  for (let i = 0; i < 22; i++)
    air.spawn(P.SMOKE, R.range(-7, 7), -R.range(2, 12), R.range(-25, 25), -R.range(70, 180), R.range(1.8, 2.6), R.chance(0.6) ? SOIL : DUST, R.range(9, 14), R.range(0, 0.14), PF.BIG);
  for (let i = 0; i < 14; i++) {
    const side = R.sign(), a = -Math.PI / 2 + side * R.range(0.35, 0.6), sp = R.range(110, 210);
    air.spawn(P.SMOKE, side * R.range(2, 8), -R.range(2, 8), Math.cos(a) * sp, Math.sin(a) * sp, R.range(1.6, 2.4), R.chance(0.5) ? SOIL : DUST, R.range(8, 12), R.range(0.02, 0.1), PF.BIG);
  }
  for (let i = 0, n = Math.round(38 * clamp(RAD / 110, 0.4, 1)); i < n; i++) { // 小半徑少放幾團，才不會把坑整個蓋住
    const th = ((i + R.range(0, 1)) * TAU) / n;
    put(P.SMOKE, 0, 0, th, K, R.range(4, 16), -R.range(1, 5), R.range(70, 200), -R.range(2, 12), R.range(1.4, 2.2), DUST, R.range(6, 9), R.range(0.02, 0.1), PF.BIG);
  }
  // dark soil thrown up with it, heavier and lower
  for (let i = 0; i < 8; i++) air.spawn(P.SMOKE, R.range(-8, 8), -R.range(2, 8), R.range(-40, 40), -R.range(40, 110), R.range(1.2, 1.8), DARK, R.range(6, 9), R.range(0, 0.05));

  return {
    update(dt) {
      t += dt;
      for (const b of clods.list) b.pvy = b.vy;
      clods.update(dt);
      // clods thud down: a puff of dust and a spray of crumbs where they land, the big ones break up
      for (let i = clods.list.length - 1; i >= 0; i--) {
        const b = clods.list[i];
        if (b.x < -REACH + 4 || b.x > REACH - 4) {
          clods.list.splice(i, 1);
          continue;
        }
        const landed = (b.pvy > 0 && b.vy <= 0) || (b.rest && !b.thud);
        if (!landed || b.pvy < 80) {
          if (b.rest) b.thud = true;
          continue;
        }
        b.thud = b.rest;
        const lx = b.fx + b.ca * b.x, ly = b.fy + b.sa * b.x, kk = Math.min(1, K + 0.2);
        for (let j = 0; j < 2 + Math.round(b.s); j++) put(P.DUST, lx + R.range(-2, 2), ly, R.range(0, TAU), kk, 0, -0.5, R.range(15, 55), -R.range(4, 22), R.range(0.35, 0.7), DUST, R.range(1.6, 1.2 + b.s));
        for (let j = 0; j < Math.round(b.s * 3); j++) put(P.GRIT, lx, ly, R.range(0, TAU), kk, 0, -1, R.range(0, 70), -R.range(40, 140), R.range(0.8, 1.4), R.pick([E[2], E[3], E[4]]), 1);
        if (b.s > 2.2 && b.pvy > 200) b.s *= 0.6;
      }
      air.update(dt);
      cull(air, X0, Y0, X1, Y1);
      fadeEdges(air, X0, X1, 24, Y1);
      for (const sys of [back, front]) {
        sys.update(dt);
        cull(sys, -REACH, Y0, REACH, Y1);
        fadeEdges(sys, -REACH, REACH, 24, Y1);
      }
      lights.update(dt);
    },
    drawBack(p) {
      pit(p, ease.outCubic(Math.min(1, t / 0.12)), 1 - smooth(meta.duration - 0.7, meta.duration - 0.1, t));
      const k = t / 0.45;
      if (k < 1) band(p, 0, 0.5, RAD * 0.82 * ease.outCubic(k), SQUASH, Math.max(1, 3 * (1 - k)), 1.1 - k, [E[2], E[4], E[5], E[6]], (g) => Math.sin(g) < 0);
      // 炸點後面的東西：塵土、土塊、沙礫；再來是空中靠後的那一層
      drawSys(p, back, "back");
      drawClods(p, true);
      drawSys(p, back, "front");
      drawSys(p, air, "back");
    },
    draw(p) {
      const k = t / 0.45;
      if (k < 1) band(p, 0, 0.5, RAD * 0.82 * ease.outCubic(k), SQUASH, Math.max(1, 3 * (1 - k)), 1.1 - k, [E[2], E[4], E[5], E[6]], (g) => Math.sin(g) >= 0);
      // the flash out of the ground: a squat dome of white-hot air for a frame or two
      if (t < 0.09) dome(p, F, 0, 15 * S * (1 - t * 3), 1 - t / 0.09);
      drawSys(p, air, "front");
      // 炸點前面的東西：塵土、土塊、沙礫
      drawSys(p, front, "back");
      drawClods(p, false);
      drawSys(p, front, "front");
      pool(p, 0, 1, 60 * S, 60 * S * SQUASH, F[3], 0.5 * Math.max(0, 1 - t / 0.3));
      lights.draw(p);
    },
  };
}
