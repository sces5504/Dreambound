// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：斜視角的「地刺」——地面裂開發光、鼓起，一根岩刺帶著兩根小刺衝出來，碎石、沙礫往四面八方噴，
// 落在腳下一片橢圓的地上（左右 radius、前後 radius × 0.6），塵土繞著根部一圈滾出去，最後岩刺裂開、崩落、沉回地裡。
// 照 vendor 的 nature/earth-spike 改寫：岩刺本體、時間軸、顏色、粒子的物理全部沿用，只改「地板」——vendor 是側視的，裂縫、碎石、塵土全排在一條水平線上（使用者 2026-12-08）。
// 做法：落地的粒子照 vendor 的側視物理算（x＝飛出去多遠、y＝離地多高），畫的時候才把「飛出去多遠」轉到它自己的方位角上、前後壓成橢圓。
// 選項：palette（石頭 8 色）、glow（熱光 5 色）、height（主刺高度，像素；刺的大小只看它）、seed、radius（碎石與塵土散多遠，像素）。
// 使用者：血棘（fx_recipes.js miniboss.hit.blood_thorn）、碎骨衝撞 skill.bone_crusher、遁地 skill.burrow（src/content/batches/）。
// HD-2D 拆成兩層（票 #35，docs/hd2d/S12_FX_COMPARE.md）：新畫面畫的時候暫時加 part（"ground"＝地上的裂縫與熱光（照 sq 重新壓，1＝真的圓）、"back"＝岩刺後面的東西、"front"＝岩刺與前面的東西）；
// 沒有 part（舊畫面）一切照舊。不是 meta 的選項。
import { Particles, Bits, Lights, P, PF, B, Rng, fit, sparkle, clamp, smooth, ease, lerp, TAU, WHITE, hex, mix } from "../../vendor/pixelfx/core/index.js";
import { stoneShape, drawRock, drawSpike, spikeLook, spikeCrack, floorCrack } from "../../vendor/pixelfx/fx/nature/_lib.js";

export const meta = {
  name: "Earth spike (oblique)",
  desc: "The floor cracks with light and heaves, a faceted stone spike rams up with two side shards; chips, grit and dust burst out in every direction and settle over an ellipse of floor around it; then it splits and crumbles.",
  tags: ["nature", "earth", "stone", "spike", "ground", "attack", "one-shot"],
  size: [272, 220],
  origin: [136, 148],
  duration: 3.4,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: ["#120c0c", "#251917", "#3b2a24", "#553d31", "#715440", "#8f6e52", "#b8966e", "#e6d0a8"],
    glow: ["#4a1a0c", "#a8401a", "#ff8a2a", "#ffd27a", "#fff4d0"],
    height: 62,
    seed: 5,
    radius: 90,
  },
};

const SQUASH = 0.6; // 前後壓扁成橢圓（斜視角；跟 quake-ring、ice-spike-ring 一樣）
const REACH = 115; // vendor 的物理（倍率 1）最遠的石頭會滾到大約 115 像素；照這個比例縮放，讓碎石停在 radius 以內
const UP = 0.34, RISE = 0.09, CRACK = 1.18, SPLIT = 1.5, PART = 0.1, FALL = 0.42, SINK = 0.55; // 時間軸（同 vendor）

export function create(o) {
  const S = fit(o.palette, 8), G = fit(o.glow, 5), R = new Rng(o.seed), floor = () => 0, H = o.height;
  const RAD = clamp(o.radius ?? 90, 10, 160), K = RAD / REACH;
  const DUST = mix(S[6], hex("#8c8494"), 0.45), DUST2 = mix(S[5], hex("#6c6474"), 0.4);
  // 三組粒子：air＝在空中的（火花、星光，照 vendor 的側視畫）；back／front＝落地的，在岩刺後面／前面（先畫／後畫）
  const air = new Particles({ rng: R, ground: floor, sparks: [G[4], G[3], G[2], G[1]] });
  const back = new Particles({ rng: R, ground: floor }), front = new Particles({ rng: R, ground: floor });
  const bits = new Bits({ ground: floor }), lights = new Lights();
  // the spike and two side shards leaning away from it, each with its own chips, strata and cracks
  // d＝站在多前面（負＝後面：先畫、畫高一點；正＝前面：後畫、畫低一點）
  const spikes = [
    { x: -H * 0.17, H: H * 0.52, w: H * 0.22, lean: -H * R.range(0.13, 0.18), at: UP + 0.045, split: SPLIT - 0.1, back: true, d: -Math.max(2, H * 0.06) },
    { x: H * 0.18, H: H * 0.4, w: H * 0.2, lean: H * R.range(0.11, 0.15), at: UP + 0.085, split: SPLIT + 0.08, back: false, d: Math.max(2, H * 0.07) },
    { x: 0, H, w: H * 0.36, lean: R.range(-2, 2), at: UP, split: SPLIT, back: false, main: true, d: 0 },
  ];
  for (const s of spikes) {
    s.look = spikeLook(R);
    s.cracks = [spikeCrack(R, R.range(0.04, 0.16), R.range(-0.6, -0.1), 1), spikeCrack(R, R.range(0.22, 0.4), R.range(0.1, 0.6), -1), spikeCrack(R, R.range(0.42, 0.58), R.range(-0.4, 0.4), R.sign())];
    s.up = s.split0 = false;
    s.cut = R.range(0.24, 0.32);
    s.top = 1;
  }
  // 地上的裂縫：從根部往四周裂出去的幾道短裂縫（vendor 的 floorCrack 轉到各自的方位角、前後壓扁），蓋住一小片橢圓
  const cracks = [];
  const NC = 7, c0 = R.range(0, TAU), cmax = Math.max(8, RAD * 0.5);
  for (let i = 0; i < NC; i++) {
    const a = c0 + ((i + R.range(-0.3, 0.3)) * TAU) / NC, ca = Math.cos(a), sa = Math.sin(a);
    const len = Math.min(cmax, i % 2 ? R.range(14, 22) : R.range(30, 44));
    cracks.push(floorCrack(R, 1, len).map(([x, j]) => [ca * x - sa * (j - 1), (sa * x + ca * (j - 1)) * SQUASH]));
  }
  // 根部被頂起來的地板石塊：左右兩塊（vendor）＋後面一塊、前面一塊
  const slab = (x, y, a) => ({ x, y, pts: [[-1.2, -0.32], [1.1, -0.42], [1.2, 0.36], [-1.1, 0.4]], s: R.range(5.5, 7), a });
  const slabs = [-1, 1].map((sd) => slab(sd * R.range(13, 16), -1.5 + sd * 1, sd * R.range(0.45, 0.65)));
  const sk = clamp(H / 62, 0.5, 1); // 多的這兩塊跟著刺的大小縮（小刺不要被石塊埋住）
  slabs.push(slab(R.range(4, 8) * sk, -1.5 - 5 * sk, R.range(-0.25, 0.1)), slab(-R.range(5, 9) * sk, 4 * sk, R.range(-0.2, 0.3)));
  for (const sl of slabs.slice(2)) sl.s *= sk;
  for (const sl of slabs) sl.back = sl.y < -3;

  // 落地的粒子：物理照 vendor 的側視（x＝沿自己的方位角飛出去多遠、y＝離地多高），
  // 另外記它的出發點（fx, fy：地板上的位置）與方位角 th；k＝往外飛的距離倍率。畫的時候才換成畫面座標（project）。
  const put = (kind, fx, fy, th, k, x0, y, vx, vy, life, col, size, delay = 0, flag = 0) => {
    const ca = Math.cos(th) * k, sa = Math.sin(th) * k * SQUASH;
    const sys = fy + sa * (x0 + vx * 0.4) < 0 ? back : front;
    sys.spawn(kind, x0, y, vx, vy, life, col, size, delay, flag);
    Object.assign(sys.list[sys.list.length - 1], { fx, fy, ca, sa });
  };
  const rock = (b, fx, fy, th, k) => bits.add({ ...b, pts: stoneShape(R), fx, fy, ca: Math.cos(th) * k, sa: Math.sin(th) * k * SQUASH });
  const drawSys = (p, sys, layer) => {
    for (const q of sys.list) (q.sx = q.x), (q.sy = q.y), (q.x = q.fx + q.ca * q.sx), (q.y = q.fy + q.sa * q.sx + q.sy);
    sys.draw(p, layer);
    for (const q of sys.list) (q.x = q.sx), (q.y = q.sy);
  };
  const drawRocks = (p, behind) => {
    for (const b of bits.list) {
      const fy = b.fy + b.sa * b.x;
      if (fy < 0 === behind) drawRock(p, b.fx + b.ca * b.x, fy + b.y, b.s, b.a, b.pts, S, Math.min(1, b.life / 0.4));
    }
  };

  let t = 0;
  const grown = (s) => (t < s.at ? 0 : ease.outBack(clamp((t - s.at) / RISE), 2.2));
  const open = () => ease.outCubic(clamp((t - 0.02) / 0.24));
  const heat = () => (t < UP ? smooth(0, UP, t) : 1 - smooth(UP, UP + 0.9, t));
  // after the split the halves part, tip outwards and come down from the top as rubble
  const gap = (s) => smooth(s.split, s.split + PART, t) * (s.main ? 3 : 2);
  const tip = (s) => smooth(s.split, s.split + PART + FALL, t) * 0.12 * s.H;
  const topAt = (s) => lerp(1, s.cut, ease.inQuad(clamp((t - s.split - 0.04) / FALL)));

  const erupt = (s) => {
    const k = s.H / H;
    lights.add(s.x, s.d - s.H * 0.4, 30 * k + 14, WHITE, 0.5 * k + 0.1, 0.1);
    lights.add(s.x, s.d - 10, 60 * k + 20, G[2], 0.34 * k, 0.5);
    // 碎石：往四面八方拋出去，落在橢圓的地上
    for (let i = 0; i < Math.round(22 * k) + 4; i++) {
      const a = -Math.PI / 2 + R.range(-1.1, 1.1), sp = R.range(140, 360) * (0.6 + 0.4 * k);
      rock({ kind: B.CHUNK, x: 0, y: -R.range(1, 6), vx: Math.abs(Math.cos(a)) * sp, vy: Math.sin(a) * sp, g: 1, drag: 0.35, bounce: 0.32, life: R.range(1.4, 2.4), a: R.range(0, TAU), va: R.range(-14, 14), s: R.range(1.6, 3.8) * (0.6 + 0.4 * k) }, s.x + R.range(-s.w / 3, s.w / 3), s.d, R.range(0, TAU), K);
    }
    for (let i = 0; i < Math.round(75 * k) + 12; i++) {
      const u = R.range(0, 1), a = -Math.PI / 2 + u * 0.9, sp = R.range(90, 330) * (1 - 0.35 * u), th = R.range(0, TAU);
      put(P.GRIT, s.x + Math.cos(th) * u * s.w * 0.4, s.d, th, K, 0, -1, Math.cos(a) * sp, Math.sin(a) * sp, R.range(1, 2), R.pick([S[6], S[5], S[4], S[4], S[3]]), R.chance(0.4) ? 2 : 1);
    }
    for (let i = 0; i < Math.round(9 * k) + 2; i++) {
      const a = -Math.PI / 2 + R.range(-1.2, 1.2), sp = R.range(160, 380);
      air.spawn(P.SPARK, s.x, s.d - R.range(2, 10), Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.15, 0.4));
    }
    // dust: a low skirt rolling out all round the base (back half behind the spike, front half over it), a few puffs hanging round it
    for (let i = 0, n = Math.round(14 * k) + 4; i < n; i++) {
      const th = ((i + R.range(0, 1)) * TAU) / n;
      put(P.SMOKE, s.x, s.d, th, K, R.range(2, 10), -R.range(1, 4), R.range(50, 170) * (0.5 + 0.5 * k), -R.range(3, 16), R.range(0.9, 1.6), R.chance(0.5) ? DUST : DUST2, R.range(3, 5.5) * (0.6 + 0.4 * k), R.range(0, 0.05), PF.BIG);
    }
    for (let i = 0, n = Math.round(18 * k) + 5; i < n; i++) {
      const th = ((i + R.range(0, 1)) * TAU) / n;
      put(P.DUST, s.x, s.d, th, K, R.range(0, 8), -R.range(0, 3), R.range(40, 160), -R.range(2, 20), R.range(0.5, 1), R.chance(0.5) ? DUST : DUST2, R.range(1.5, 3.2));
    }
    for (let i = 0; i < Math.round(3 * k) + 1; i++)
      put(P.SMOKE, s.x + R.range(-6, 6), s.d - 1, 0, 1, 0, -R.range(2, 12), R.range(-20, 20), -R.range(15, 45), R.range(1, 1.6), DUST, R.range(4, 6) * k + 2, R.range(0.02, 0.12), PF.BIG);
    if (s.main) {
      for (let i = 0; i < 3; i++) air.spawn(P.STAR, s.x + R.range(-5, 5), -R.range(10, s.H * 0.9), 0, -3, R.range(0.25, 0.5), S[7], R.range(1, 2.2), R.range(0.1, 0.4));
      // rubble that went up high comes raining back down, all over the patch of floor
      for (let i = 0; i < 14; i++) {
        const th = R.range(0, TAU), d = Math.sqrt(R.range(0, 1)) * 60 * K;
        put(P.GRIT, Math.cos(th) * d, Math.sin(th) * d * SQUASH, R.range(0, TAU), 1, 0, -R.range(110, 125), R.range(0, 15), R.range(10, 60), R.range(1.2, 1.8), R.pick([S[5], S[4], S[3]]), R.chance(0.35) ? 2 : 1, R.range(0.25, 0.9));
      }
    }
  };

  // one band of a spike, u0..u1, breaks off both halves into rubble that drops and tumbles
  // （往左右兩半各自的那一側倒，方位角打散，落在根部四周而不是一條線上）
  const crumble = (s, u0, u1) => {
    const g = gap(s), lean = s.lean, tp = tip(s);
    for (const half of [-1, 1]) {
      const u = (u0 + u1) / 2, hw = (s.w / 2) * Math.pow(1 - u, 0.85), x = s.x + lean * u + half * (g / 2 + hw * 0.45 + tp * u), y = -u * s.H;
      if (hw < 0.8 && half > 0) continue;
      const side = half > 0 ? 0 : Math.PI;
      rock({ kind: B.CHUNK, x: 0, y, vx: Math.abs(half * R.range(8, 40) + lean * 0.6), vy: -R.range(0, 50), g: 1, drag: 0.3, bounce: 0.3, life: Math.min(R.range(1.1, 1.6), meta.duration - 0.15 - t), a: R.range(0, TAU), va: R.range(-8, 8), s: clamp(hw * 0.62, 1.6, 4.8) }, x, s.d, side + R.range(-1.35, 1.35), 1);
      for (let i = 0; i < 3; i++) put(P.GRIT, x + R.range(-2, 2), s.d, side + R.range(-1.4, 1.4), 1, 0, y + R.range(-2, 2), R.range(5, 45), -R.range(10, 70), R.range(0.9, 1.6), R.pick([S[6], S[5], S[4], S[3]]), R.chance(0.35) ? 2 : 1);
    }
    if (R.chance(0.5)) put(P.DUST, s.x + lean * u1 + R.range(-4, 4), s.d + 0.5, R.range(0, TAU), 1, 0, -u1 * s.H, R.range(15, 45), R.range(20, 60), R.range(0.35, 0.6), DUST, R.range(2, 3.5));
  };

  const drawShard = (p, s) => {
    const g = grown(s);
    if (g <= 0) return;
    if (t < s.split) {
      const white = t - s.at < 0.04 || t > s.split - 0.045, crack = smooth(CRACK + (s.main ? 0 : 0.05), s.split - 0.03, t);
      const sw = (t - s.at) * 0.9 - 0.15, glint = sw > 0 && sw % 1.2 < 0.55 ? (sw % 1.2) / 0.55 : -1;
      drawSpike(p, s.x, s.d, s.H * g, s.w, s.lean * Math.min(1, g), s.look, S, { white, glint, cracks: s.cracks, crack, heat: smooth(CRACK, s.split, t), glowRamp: G });
      return;
    }
    // split: two halves part along the ridge and tip away, crumbling from the top; the stump sinks
    const top = topAt(s), gp = gap(s), tp = tip(s), sink = smooth(s.split + FALL, s.split + FALL + SINK, t) * s.H * (s.cut + 0.06);
    if (sink >= s.H * (s.cut + 0.05)) return;
    for (const half of [-1, 1]) drawSpike(p, s.x + (half * gp) / 2, s.d + sink, s.H, s.w, s.lean + half * tp, s.look, S, { half, clip: top, floor: s.d, cracks: s.cracks, crack: 1, heat: 1 - smooth(s.split, s.split + 0.45, t), glowRamp: G });
  };
  const drawSlabs = (p, behind) => {
    if (t < UP) return;
    const sink = smooth(SPLIT + FALL, SPLIT + FALL + SINK, t) * 7, a = 1 - smooth(SPLIT + FALL, SPLIT + FALL + SINK, t), g = ease.outBack(clamp((t - UP) / 0.1), 2);
    if (a > 0) for (const sl of slabs) if (sl.back === behind) drawRock(p, sl.x, sl.y + sink, sl.s * Math.min(1, g), sl.a * g, sl.pts, S, a, t - UP < 0.04);
  };

  return {
    update(dt) {
      t += dt;
      const f = Math.min(1, dt * 120);
      // the floor splits open: grit hops out of the cracks as they run, dust puffs from them
      if (t < UP) {
        const L = open();
        for (const c of cracks)
          if (R.chance(0.22 * f)) {
            const q = c[Math.min(c.length - 1, Math.floor(R.range(0, L) * c.length))];
            put(P.GRIT, q[0], q[1], R.range(0, TAU), 1, 0, -1, R.range(0, 20), -R.range(30, 110), R.range(0.5, 1), R.pick([S[5], S[4]]), 1);
            if (R.chance(0.25)) put(P.DUST, q[0], q[1], R.range(0, TAU), 1, 0, -1, R.range(0, 15), -R.range(4, 14), R.range(0.3, 0.6), DUST2, R.range(1.5, 3));
          }
        if (t > 0.12 && R.chance(0.2 * f)) put(P.DUST, 0, 0, R.range(0, TAU), 1, R.range(10, 16), -R.range(1, 4), R.range(10, 30), -R.range(4, 12), R.range(0.4, 0.7), DUST2, R.range(2, 3.5));
      }
      for (const s of spikes) {
        if (!s.up && t >= s.at) (s.up = true), erupt(s);
        if (!s.split0 && t >= s.split) {
          s.split0 = true;
          lights.add(s.x, s.d - s.H * 0.5, 30, WHITE, 0.3, 0.08);
          air.spawn(P.STAR, s.x + s.lean * 0.5, s.d - s.H * 0.55, 0, -2, 0.3, S[7], 2.5);
        }
        // crumbling from the top: each band that goes turns to rubble
        if (t >= s.split) {
          const top = topAt(s);
          while (s.top - top > 0.045 || (top <= s.cut + 1e-6 && s.top > s.cut + 1e-6)) {
            const u1 = s.top, u0 = Math.max(top, s.top - 0.11);
            crumble(s, u0, u1);
            s.top = u0;
            if (u0 <= s.cut + 1e-6) break;
          }
        }
        // cracking: grit and dust dribble out of the cracks（落在刺的前面與兩側，才看得到）
        if (t < s.split && t > CRACK && R.chance(0.12 * f)) {
          const u = R.range(0.1, 0.7);
          put(P.GRIT, s.x + s.lean * u + R.range(-2, 2), s.d + 0.5, R.range(-0.3, Math.PI + 0.3), 1, 0, -u * s.H, R.range(0, 15), -R.range(0, 20), R.range(0.6, 1.1), R.pick([S[5], S[4]]), 1);
          if (R.chance(0.3)) put(P.DUST, s.x + s.lean * u, s.d + 0.5, R.range(0, Math.PI), 1, 0, -u * s.H, R.range(0, 10), -R.range(2, 8), R.range(0.4, 0.7), DUST, R.range(1.5, 2.5));
        }
        // while it stands, pebbles trickle off its flanks and light glints off its edges
        if (s.up && t < s.split && t > s.at + 0.2 && R.chance(0.05 * f)) {
          const u = R.range(0.2, 0.8), sd = R.sign();
          put(P.GRIT, s.x + s.lean * u + sd * (s.w / 2) * (1 - u), s.d + 0.5, (sd > 0 ? 0 : Math.PI) + sd * R.range(-0.3, 1.2), 1, 0, -u * s.H, R.range(10, 30), -R.range(0, 15), R.range(0.7, 1.2), R.pick([S[6], S[5]]), 1);
        }
        if (s.main && s.up && t < s.split && t > s.at + 0.25 && R.chance(0.03 * f))
          air.spawn(P.STAR, s.x + R.range(-4, 2), -R.range(8, s.H * 0.85), 0, -2, R.range(0.25, 0.45), R.chance(0.5) ? S[7] : G[3], R.range(0.8, 2));
        // the stump sinking pushes up a last puff of dust, all round it
        if (t > s.split + FALL && t < s.split + FALL + SINK * 0.8 && R.chance(0.15 * f))
          put(P.DUST, s.x, s.d, R.range(0, TAU), 1, R.range(0, s.w / 2), -R.range(0, 2), R.range(20, 60), -R.range(0, 5), R.range(0.4, 0.7), DUST2, R.range(1.5, 3));
      }
      bits.update(dt);
      // stones that land hard kick up a little dust, where they landed
      for (const b of bits.list)
        if (b.rest && !b.dusted) {
          b.dusted = true;
          for (let i = 0; i < 2; i++) put(P.DUST, b.fx + b.ca * b.x + R.range(-1.5, 1.5), b.fy + b.sa * b.x, R.range(0, TAU), 1, 0, -0.5, R.range(8, 35), -R.range(2, 14), R.range(0.3, 0.6), DUST2, R.range(1.3, 2.6));
        }
      air.update(dt);
      back.update(dt);
      front.update(dt);
      lights.update(dt);
    },
    drawBack(p, _t, opt) {
      const part = opt?.part;
      // the cracks in the floor: glowing seams that cool to dark scars, then fade
      const L = open(), hk = heat(), fade = 1 - smooth(meta.duration - 1.1, meta.duration - 0.3, t);
      const ky = part === "ground" ? (opt.sq ?? SQUASH) / SQUASH : 1; // 拆兩層的地上那一層：裂縫照 sq（1＝真的圓）重新壓
      if (!part || part === "ground") for (const c of cracks) {
        const m = Math.max(2, Math.ceil(c.length * L));
        for (let k = 1; k < m; k++) {
          const [x0, y0] = ky === 1 ? c[k - 1] : [c[k - 1][0], c[k - 1][1] * ky], [x1, y1] = ky === 1 ? c[k] : [c[k][0], c[k][1] * ky];
          p.line(x0, y0 + 1, x1, y1 + 1, S[0], fade);
          p.line(x0, y0, x1, y1, hk > 0.65 ? G[4] : hk > 0.35 ? G[3] : hk > 0.12 ? G[2] : hk > 0.03 ? G[1] : S[1], fade);
          if (k % 2 === 0) p.glow(x1, y1, 6, G[2], 0.3 * hk);
        }
      }
      if (hk > 0 && (!part || part === "ground")) p.glow(0, part ? 0 : -3, 26, G[2], 0.35 * hk);
      if (part === "ground" || part === "front") return;
      // 岩刺後面的東西：塵土、碎石、沙礫，再來是後面那塊地板石與後面的小刺
      drawSys(p, back, "back");
      drawRocks(p, true);
      drawSys(p, back, "front");
      drawSlabs(p, true);
      for (const s of spikes) if (s.back) drawShard(p, s);
    },
    draw(p, _t, opt) {
      if (opt?.part === "ground" || opt?.part === "back") return;
      // before it breaks through, the floor heaves into a trembling mound
      if (t < UP + 0.02) {
        const k = smooth(0.06, UP, t), hm = 8 * k, jx = Math.sin(t * 95) * 0.8 * k;
        if (hm > 0.6)
          p.shade(-16, -hm - 1, 16, 1, (x, y, out) => {
            const dx = (x - jx) / 15, dy = y / hm, d = dx * dx + dy * dy;
            if (y > 0.5 || d > 1.18) return;
            out.c = d > 1 ? S[0] : dy < -0.72 ? S[6] : dx < -0.3 ? S[5] : dx > 0.35 ? S[3] : S[4];
          });
      }
      // 主刺、前面的小刺；slabs of floor shoved up around the base, sinking back as the spike crumbles
      for (const s of spikes) if (s.main) drawShard(p, s);
      for (const s of spikes) if (!s.back && !s.main) drawShard(p, s);
      drawSlabs(p, false);
      const m0 = spikes[2], leak = smooth(CRACK, SPLIT, t) * (1 - smooth(SPLIT, SPLIT + 0.5, t));
      if (leak > 0) p.glowLine(m0.x, -4, m0.x + m0.lean * 0.6, -m0.H * 0.6, 20, G[2], 0.22 * leak);
      // 岩刺前面的東西：塵土、碎石、沙礫；最後是空中的火花與星光
      drawSys(p, front, "back");
      drawRocks(p, false);
      drawSys(p, front, "front");
      air.draw(p, "front");
      // the hero frame: a flare where the tip breaks through, light running up the spike
      const m = spikes[2], e = t - m.at;
      if (e > 0 && e < 0.2) {
        const g = ease.outBack(clamp(e / RISE), 2.2);
        sparkle(p, m.x + m.lean, -m.H * g, 10 * (1 - e / 0.2), S[7], G[3], 0.5);
        p.glowLine(m.x, 0, m.x + m.lean, -m.H * g, 10, G[3], 0.3 * (1 - e / 0.2));
      }
      lights.draw(p);
    },
  };
}
