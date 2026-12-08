// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：斜視角的「毒沼」——地上一灘橢圓的黑焦油（左右半徑 radius、前後 radius × 0.6，
// 邊緣凹凸不平）：遠的那邊暗、近的這邊看得到厚度與貼地的亮邊；整個表面有發光的裂紋、漂動的油膜、緩慢滾過的隆起，
// 泡泡在表面各處鼓起、拉長、破掉（漣漪也是壓扁的橢圓）、濺出焦油，蒸氣一縷一縷往上飄。循環特效（4 秒一輪，頭尾接得起來）。
// 圖樣照 vendor 的 nature/toxic-puddle 改寫（同一份色盤與油膜色、裂紋的門檻、泡泡的畫法、蒸氣帶；vendor 是側視的：
// 整灘排在一條水平線上，看不出前後打到哪）。後面（y 小）的先畫。
// 選項：palette（8 色，順序同 vendor：黑 → 暗 → 亮邊）、sheen（油膜 4 色）、radius（像素，8–160）、seed。使用者：蝕霧行的毒池 skill.corrosive_trail、熔岩池 lava.ground 與熔印的地上熔岩（src/content/fx_recipes.js、batches/）。
import { cycle, fit, fly, rand, smooth, ease, clamp, mix, hex, tileNoise, TAU, WHITE } from "../../vendor/pixelfx/core/index.js";
import { Tape, loopFrame, loopSeed } from "./_loop_cache.js";

export const meta = {
  name: "Toxic pool",
  desc: "The toxic puddle seen from the oblique camera: a lumpy ellipse of black tar on the floor, its near edge showing thickness and a glowing rim, veins of light and an oily sheen across the surface; bubbles dome and pop into squashed ripple rings anywhere on it, vapour curls up in fraying ribbons.",
  size: [176, 150],
  origin: [88, 104],
  duration: 4,
  loop: true,
  fps: 30,
  options: {
    palette: ["#06070a", "#0c100c", "#141a10", "#1e2814", "#2e3c18", "#5a7a1c", "#a6d42a", "#ecff86"],
    sheen: ["#2a1648", "#5a2e8e", "#1e7a86", "#6adccc"],
    radius: 42,
    seed: 2,
  },
};

const D = meta.duration;
const SQUASH = 0.6; // 前後壓扁成橢圓（斜視角；跟 quake-ring、ice-spike-ring 一樣）
const EDGE_N = 256; // 邊緣形狀的角度格數

const radiusOf = (o) => clamp(o.radius ?? 42, 8, 160);
const wallOf = (RAD) => (RAD < 24 ? 2 : RAD < 64 ? 3 : 4); // 近側看得到的厚度（像素）

// 邊緣：每個角度的池子伸到橢圓的幾成（≤ 1；左右兩端幾乎貼滿 radius），幾個整數頻率的波疊起來，慢慢蠕動
function shore(t, seed) {
  const E = new Float32Array(EDGE_N), w = (TAU * t) / D, P = (k) => rand(seed, k, 53) * TAU;
  for (let i = 0; i < EDGE_N; i++) {
    const a = (i / EDGE_N) * TAU, s = Math.sin(a);
    const b = 0.5 + 0.5 * (0.4 * Math.sin(2 * a + P(1)) + 0.28 * Math.sin(3 * a + P(2) + 0.5 * Math.sin(w)) + 0.2 * Math.sin(5 * a + P(3) - 0.6 * Math.sin(w + P(4))) + 0.12 * Math.sin(9 * a + P(5) + 0.8 * Math.sin(w * 2 + P(6))));
    E[i] = 1 - 0.2 * (0.08 + 0.92 * s * s) * clamp(b);
  }
  return E;
}

// (x, y) 在池子的哪裡：0＝中心、1＝邊緣、> 1＝外面
function depthAt(E, RAD, x, y) {
  const u = x / RAD, v = y / (RAD * SQUASH), r = Math.hypot(u, v);
  if (r < 1e-6) return 0;
  let i = Math.floor((Math.atan2(v, u) / TAU) * EDGE_N);
  if (i < 0) i += EDGE_N;
  return r / E[i % EDGE_N];
}

// 會循環的雜訊：同一張花紋，取樣點照 sin／cos 來回扭（花紋留在原地慢慢蠕動；t 與 t + D 一模一樣）。drift＝扭多遠（雜訊格）
function churn(x, y, w, seed, drift) {
  return tileNoise(x + drift * Math.sin(w + y * 1.7 + seed), y + drift * Math.cos(w + x * 1.3 + seed * 2), 0, 0, seed);
}

// 池子：一層油亮的皮（紫與青的油膜在上面漂）、黑色的深處穿著發光的裂紋、焦油碰到地板的地方一圈亮邊
function pool(p, C, Sh, RAD, t, seed) {
  const RY = RAD * SQUASH, T = wallOf(RAD), E = shore(t, seed), ph = t / D, w = TAU * ph, tick = Math.floor(t * 10);
  const beat = 0.85 + 0.15 * Math.sin(w * 2), fine = RAD >= 24;
  const at = (x, y) => depthAt(E, RAD, x, y), reach = 1 + (T + 4) / (RY * 0.8), inner = 1 - 4 / (RY * 0.8); // reach＝厚度與滲光最遠到哪；inner 以內不用查邊緣
  p.shade(-RAD * 1.5 - 2, -RY * 1.6 - 2, RAD * 1.5 + 2, RY * 1.6 + T + 4, (x, y, out) => {
    const d = at(x, y), fy = y / SQUASH; // fy＝地板上的前後距離（花紋跟著壓扁）
    if (d >= 1.55 && d > reach) return;
    if (d > 1) {
      // 近側的厚度：皮底下的黑焦油（裂紋透出來），最下面一排是貼地的亮邊
      if (y > -RY * 0.35)
        for (let k = 1; k <= T; k++) {
          if (at(x, y - k) > 1) continue;
          if (k === T) {
            const n = tileNoise(x * 0.16 + 3 * Math.cos(w), 5 + 3 * Math.sin(w), 0, 0, seed + 11);
            out.c = n > 0.25 ? C[7] : n > -0.35 ? C[6] : C[5];
            out.l = C[6]; out.k = 0.3 * beat;
          } else {
            const pulse = 0.5 + 0.5 * Math.sin(w + x * 0.03), v = Math.abs(tileNoise(x * 0.09, k * 0.75 + ph * 4, 0, 4, seed + 7) + 0.2 * Math.sin(w * 2 + x * 0.15)), g = 0.6 + 0.6 * pulse;
            out.c = v < 0.035 * g ? C[7] : v < 0.08 * g ? C[6] : v < 0.14 * g ? C[4] : k === 1 ? C[1] : C[0];
            if (v < 0.08 * g) { out.l = C[6]; out.k = 0.25 + 0.3 * pulse; }
          }
          return;
        }
      // 亮邊的光滲到地板上；遠側與兩端是一圈暗的硬皮
      if (y > 0 && at(x, y - T - 1) <= 1) { out.c = C[5]; out.a = 0.5; out.l = C[6]; out.k = 0.22 * beat; return; }
      if (y > 0 && at(x, y - T - 2) <= 1) { out.c = C[5]; out.a = 0.2; out.l = C[6]; out.k = 0.14 * beat; return; }
      const side = at(x - 1, y) <= 1 || at(x + 1, y) <= 1;
      if (side && y > -RY * 0.35) { out.c = C[6]; out.l = C[6]; out.k = 0.3 * beat; return; }
      if (side || at(x, y + 1) <= 1) { out.c = C[1]; return; }
      // 池子自己發的光（光層；跟著橢圓，不是正圓）
      if (d < 1.55) { const f = 1 - (d - 1) / 0.55; out.l = C[5]; out.k = 0.3 * f * f * beat * (0.6 + 0.4 * smooth(-RY * 0.6, RY * 0.6, y)); }
      return;
    }
    const oil = 0.6 * churn(x * 0.08, fy * 0.08, w, seed, 0.55) + 0.6 * churn(x * 0.11 + 9, fy * 0.11, -w, seed + 1, 0.45), hue = tileNoise(x * 0.05, fy * 0.05 + 7, 0, 0, seed + 3);
    const rim = d > inner, near = rim && at(x, y + 1) > 1, far = rim && at(x, y - 1) > 1;
    // 近側的皮（厚度的上緣）接到光：油膜滑過去、亮點沿著跑
    if (near && y > 0) {
      const glint = Math.abs((((x * 0.07 - ph * 3) % 1) + 1) % 1 - 0.5) < 0.012 || rand(Math.floor(x), tick) < 0.015;
      out.c = glint ? WHITE : oil > 0.4 ? (hue > 0 ? Sh[3] : Sh[2]) : oil > 0.1 ? (hue > 0 ? Sh[1] : C[5]) : C[5];
      if (glint) { out.l = C[7]; out.k = 0.5; }
      return;
    }
    if (rim && fine && y > 0 && at(x, y + 2) > 1) return void (out.c = oil > 0.3 ? Sh[0] : C[3]);
    if (far) return void (out.c = C[2]); // 遠側的邊：暗
    // 表面：黑焦油，深的地方更黑；隆起慢慢滾過去
    const deep = tileNoise(x * 0.045 + 40, fy * 0.045, 0, 0, seed + 9);
    const swell = Math.max(0, Math.sin(x * 0.09 + fy * 0.05 - w)) ** 6 * 1.2 + Math.max(0, Math.sin(x * 0.06 - fy * 0.07 + w * 2 + 1)) ** 8 * 0.9;
    let c = deep < -0.2 ? C[0] : C[1];
    if (swell * (1.1 - d) > 0.5) c = swell * (1.1 - d) > 0.85 ? C[3] : C[2];
    // 油膜：一片片暗紫，邊上一圈亮的紫／青
    if (oil > 0.42) c = oil > 0.68 && oil < 0.76 ? (hue > 0 ? Sh[3] : Sh[2]) : oil < 0.48 ? (hue > 0 ? Sh[1] : Sh[2]) : Sh[0];
    // 皮底下的裂紋：慢慢扭動，一明一暗地脈動
    const pulse = 0.5 + 0.5 * Math.sin(w + x * 0.03 + fy * 0.02), v = Math.abs(churn(x * 0.09, fy * 0.09, w, seed + 7, 0.22) + 0.12 * Math.sin(w * 2 + x * 0.15)), g = (0.6 + 0.6 * pulse) * (fine ? 0.6 : 0.45) * smooth(-0.45, 0.1, deep + 0.25 * Math.sin(w + x * 0.05)); // 裂紋一叢一叢的，不是整片
    if (v < 0.14 * g) {
      c = v < 0.035 * g ? C[7] : v < 0.08 * g ? C[6] : C[4];
      if (v < 0.08 * g) { out.l = C[6]; out.k = 0.25 + 0.3 * pulse; }
    } else if (swell > 0.9 && rand(Math.floor(x), Math.floor(y), tick) < 0.05) {
      c = WHITE; out.l = C[7]; out.k = 0.5; // 隆起的頂上閃一下
    } else { out.l = C[5]; out.k = 0.05 * beat; }
    out.c = c;
  });
}

// 表面上隨機的一點（面積均勻；留在池子裡面）
function spot(R, RAD, k) {
  const a = R.range(0, TAU), r = Math.sqrt(R.next()) * k;
  return [Math.cos(a) * r * RAD, Math.sin(a) * r * RAD * SQUASH];
}

// 大泡泡：鼓起來又黑又亮，拉長變薄時頂上透出光，破掉時一圈漣漪貼著表面盪開（壓扁的橢圓）、濺出焦油、放出一縷蒸氣
function bubble(p, C, Sh, E, RAD, S, seed, x, sy, age, L, R) {
  const swell = R.range(1, 1.6), rmax = R.range(4.5, 8) * S;
  if (age < swell) {
    const k = age / swell, st = smooth(0.65, 1, k), gr = ease.outCubic(Math.min(1, k * 1.3)), rx = rmax * gr * (1 - 0.18 * st), ry = rmax * gr * (1 + 0.5 * st);
    const X = Math.round(x), Y = Math.round(sy), inner = 0.35 + 0.65 * k, foot = Math.max(0.6, rx * 0.4);
    for (let j = -Math.ceil(ry) - 1; j <= Math.ceil(foot); j++)
      for (let i = -Math.ceil(rx) - 1; i <= Math.ceil(rx) + 1; i++) {
        // 站在表面上的圓頂：上半是直立的泡，下半是它貼著表面的那一圈（壓扁）
        const dd = Math.hypot(i / Math.max(0.6, rx), j / (j > 0 ? foot : Math.max(0.6, ry)));
        if (dd > 1.1) continue;
        // 又黑又亮的皮，裡面的光往上透，低處中間最亮
        let c;
        if (dd > 0.9) c = j >= 0 ? C[0] : i < 0 && j < -ry * 0.3 ? C[5] : C[4]; // 皮：上面一圈受光（左上最亮），腳邊一圈黑
        else if (dd < 0.55 * inner && j > -ry * 0.75) c = dd < 0.3 * inner ? C[6] : C[5];
        else if (dd < 0.8 * inner) c = C[4];
        else c = j < -ry * 0.5 ? C[2] : C[3];
        p.px(X + i, Y + j, c);
        if (c === C[6] || c === C[5]) p.light(X + i, Y + j, C[6], (c === C[6] ? 0.5 : 0.25) * (0.5 + 0.5 * st));
      }
    // 光澤：左上一道彎的油膜、一個亮點
    if (rx > 1.8)
      for (let a = 3.5; a < 4.7; a += 0.16) p.px(X + Math.cos(a) * rx * 0.68, Y + Math.sin(a) * ry * 0.68, a < 3.9 ? Sh[3] : a < 4.3 ? C[7] : Sh[1]);
    if (rx > 1.2) p.px(X - Math.round(rx * 0.35), Y - Math.round(ry * 0.62), WHITE), p.px(X - Math.round(rx * 0.35) + 1, Y - Math.round(ry * 0.62), C[7]);
    p.glow(x, sy + 1, 3 + rx * 1.2, C[6], (0.12 + 0.2 * st) * gr); // 光只落在腳邊，不蓋住圓頂
    return;
  }
  const e = age - swell;
  // 破掉：漣漪貼著焦油盪開、裡面的光閃一下、濺出焦油
  if (e < 0.3) {
    const k = e / 0.3, rr = (2 + 14 * ease.outCubic(k)) * S;
    for (let a = 0; a < TAU; a += 0.5 / rr) {
      const rx2 = x + Math.cos(a) * rr, ry2 = sy + Math.sin(a) * rr * SQUASH;
      if (depthAt(E, RAD, rx2, ry2) > 0.95) continue;
      p.dot(rx2, ry2, k < 0.4 ? WHITE : k < 0.7 ? C[7] : C[6], (1 - k) * 1.4);
      p.light(rx2, ry2, C[6], 0.3 * (1 - k));
    }
    if (e < 0.1) p.glow(x, sy - 2, 18 * S, C[6], 0.7 * (1 - e / 0.1));
  }
  for (let j = 0; j < 7; j++) {
    const key = Math.round(x * 10), vx = (rand(j, seed, key) - 0.5) * 80 * S, vy = (-45 - rand(j, seed + 3, key) * 70) * Math.sqrt(S), [dx, dy] = fly(x, sy - 2, vx, vy, e, 420);
    if (dy < sy + (rand(j, seed + 5, key) - 0.5) * 12 * S && e < 0.6) {
      p.px(dx, dy, C[1]);
      p.px(dx, dy - 1, j & 1 ? Sh[3] : C[6]);
    }
  }
  ribbon(p, C, x, sy - 2, e, L - swell, R, 0.9, S);
}

// 蒸氣：一縷細帶從焦油上捲起來，然後散成幾絲，各自飄開、淡掉
function ribbon(p, C, x0, y0, age, life, R, k, S) {
  const u = age / life, len = R.range(16, 26) * S, rise = R.range(9, 14) * S, amp = R.range(2, 4.5) * S, w = R.range(0.18, 0.3) / S, ph = R.range(0, TAU);
  const head = rise * age, tail = Math.max(0, head - len), fray = smooth(0.35, 0.85, u), fade = smooth(0, 0.12, u) * (1 - smooth(0.5, 1, u)) * k;
  if (fade < 0.02) return;
  const GREY = mix(hex("#b6b6b6"), C[7], 0.12), n = fray > 0.05 ? 3 : 1;
  for (let h = tail; h <= head; h += 0.5) {
    const s = (h - tail) / Math.max(1, head - tail), cx = x0 + amp * Math.sin(h * w + ph + age * 1.6) * (0.3 + s), y = y0 - h, a = fade * Math.sin(Math.PI * s) * 0.45;
    // 被池子從下面照亮：低處帶池子的顏色、亮；越高越散越灰
    const lit = Math.max(0, 1 - h / (22 * S)) * (1 - 0.6 * fray), VAP = mix(GREY, C[6], 0.75 * lit);
    for (let q = 0; q < n; q++) {
      // 帶子散開時，每一絲各自慢慢捲走
      const off = n === 1 ? 0 : fray * s * (q - 1) * 3 + fray * 2.5 * Math.sin(h * (0.35 + q * 0.17) + ph * (q + 1) + age * 2);
      p.blend(cx + off, y, VAP, a * (n === 1 ? 1 : 0.65 - 0.25 * fray) * (0.8 + 0.4 * lit));
    }
  }
}

// 池面每個像素要算好幾層雜訊，很重：畫面只看時間與選項，所以錄成帶子快取（每秒 10 格；同樣大小與顏色的池子共用，_loop_cache.js）。
// 泡泡與蒸氣很少、動得快，照舊每幀現畫。
export function drawBack(p, t, o) {
  loopFrame("toxic-pool", o, t, D, (tq, q) => { const tape = new Tape(); pool(tape, fit(q.palette, 8), fit(q.sheen, 4), radiusOf(q), tq, q.seed); return [tape]; }, radiusOf(o) > 64 ? 5 : 10)[0].play(p); // 大池子一格要記的東西多：每秒 5 格
}

export function draw(p, t, o) {
  const C = fit(o.palette, 8), Sh = fit(o.sheen, 4), RAD = radiusOf(o), E = shore(t, loopSeed(o.seed)); // 岸線用快取畫池面的那個 seed：漣漪才會裁在畫出來的岸邊
  const S = clamp(RAD / 42, 0.5, 1.2), area = (RAD * RAD) / (42 * 42); // 小池子：泡泡與蒸氣小一點、少一點
  const things = []; // 泡泡與蒸氣一起照前後排：後面的先畫
  cycle(t, D, clamp(Math.round(9 * area), 2, 26), o.seed * 7 + 1, (g) => g.range(2.4, 3.2), (age, L, R) => {
    const [x, y] = spot(R, RAD, 0.7);
    things.push([y, () => bubble(p, C, Sh, E, RAD, S, o.seed * 7 + 1, x, y, age, L, R)]);
  });
  // 整片表面不停冒出一縷縷蒸氣
  cycle(t, D, clamp(Math.round(9 * area), 2, 24), o.seed * 13 + 4, (g) => g.range(2.4, 3.4), (age, L, R) => {
    const [x, y] = spot(R, RAD, 0.82);
    things.push([y, () => ribbon(p, C, x, y - 1, age, L, R, 0.75, S)]);
  });
  things.sort((a, b) => a[0] - b[0]);
  for (const [, paint] of things) paint();
}
