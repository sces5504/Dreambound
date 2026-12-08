// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：斜視角的「毒霧」——一片貼著地板的毒氣蓋住橢圓形的地面
// （左右半徑 radius 像素、前後壓成 0.6）：一排一排的氣幕從後往前疊，越靠邊越薄越碎；氣舌往外爬、舌尖捲起來；
// 地板上透著黃綠色的光與暗紫的漬；到處有細絲往上飄、亮點在裡面閃。一直循環（4 秒一輪，沒有接縫，t＝0 就是完整的畫面）。
// 圖樣照 vendor 的 nature/poison-cloud 改寫（氣幕的高度與上色、氣舌與捲曲、飄帶、亮點、地面的光都是它的畫法與時間）。
// vendor 的是側視的：整片毒氣排在一條水平線上，看不出前後蓋到哪（使用者 2026-12-08：地面特效要看得出前後範圍）。
// 選項：radius（像素，12–180）、palette（毒氣 8 色，暗 → 亮，同 vendor）、spread（範圍倍率，同 vendor）、seed。使用者：配方裡的 custom/poison-fog。
import { cycle, fit, rng, smooth, clamp, TAU, tileNoise } from "../../vendor/pixelfx/core/index.js";
import { Tape, loopFrame } from "./_loop_cache.js";

export const meta = {
  name: "Poison fog",
  desc: "Oblique-view miasma lying over an elliptical patch of floor: rows of ragged gas sheets lit yellow-green from below and fading to violet, thinner and more broken toward the rim; tongues creep outward and curl over; ribbons twist up and specks twinkle all over it.",
  tags: ["nature", "poison", "gas", "cloud", "miasma", "toxic", "area", "ground", "loop"],
  size: [288, 208],
  origin: [144, 124],
  duration: 4,
  loop: true,
  fps: 30,
  options: {
    palette: ["#0e0816", "#24123a", "#3e2056", "#5a3a62", "#6a6a3a", "#96aa30", "#cce040", "#f4ffa0"],
    spread: 1,
    radius: 100,
    seed: 3,
  },
};

const D = meta.duration;
const SQUASH = 0.6; // 前後壓扁成橢圓（斜視角；跟 quake-ring、ice-spike-ring 一樣）

// 這片霧的大小：E＝左右半徑、EY＝前後半徑、hs＝高度倍率（範圍小就矮一點）、k＝面積比（決定飄帶與亮點的數量）
function dims(o) {
  const E = clamp((o.radius ?? 100) * (o.spread ?? 1), 12, 180);
  return { E, EY: E * SQUASH, hs: clamp(0.42 + 0.58 * (E / 100), 0.55, 1.2), k: (E / 100) * (E / 100) };
}

// 一排一排的氣幕，從後到前：每排的位置 y、中心 cx、半寬 W、高度 h、濃度 a、邊緣流動的速度 flow、每邊幾條氣舌 n
// （相當於 vendor 的 SHEETS，只是不只三層、而是鋪滿整個橢圓；後面的高一點暗一點、前面的矮一點）
function rows(o, d) {
  const step = clamp(5 + d.E * 0.035, 5.5, 9), n = Math.max(3, Math.round((2 * d.EY) / step)), out = [];
  for (let i = 0; i < n; i++) {
    const R = rng(o.seed, i, 31), v = -1 + ((i + 0.5) * 2) / n, c = Math.sqrt(1 - v * v * 0.92);
    out.push({
      i, v, y: v * d.EY * 0.95 + R.range(-1, 1), W: d.E * c * R.range(0.97, 1.1), cx: R.range(-0.16, 0.16) * d.E * c,
      h: R.range(15, 24) * d.hs * (0.5 + 0.5 * c) * (v < 0 ? 1.1 : 0.85),
      a: R.range(0.44, 0.54), dim: v < -0.3 ? 1 : 0, flow: R.chance(0.4) ? 4 : 8, n: d.E * c > 70 ? 2 : 1, ph0: R.next(), back: v <= 0.05,
    });
  }
  return out;
}

// 氣舌：從這一排的中間沿著地板往兩邊爬（同 vendor 的 tongues：前緣在哪、多高、爬到幾成）
function tongues(sh, ph) {
  const out = [];
  for (const s of [-1, 1])
    for (let i = 0; i < sh.n; i++) {
      const q = (ph + sh.ph0 + i / sh.n + (s > 0 ? 0.5 / sh.n : 0)) % 1;
      out.push({ s, q, x: s * sh.W * (0.22 + 0.76 * q), h: sh.h * (0.7 - 0.42 * q) });
    }
  return out;
}

// 左右兩邊各用自己的雜訊（才不會左右對稱），在正中間接起來
function sided(x, fn) {
  const ax = Math.abs(x);
  return x >= 0 ? fn(ax, 0) : fn(ax, 0) + (fn(ax, 17) - fn(ax, 0)) * smooth(0, 16, ax);
}

// 這一排在 x 的高度（同 vendor 的 height）：中間高、兩端落下去，上緣被往外流的雜訊撕成一團一團，氣舌前緣的後面隆起；
// 多一層「破洞」：越靠橢圓的邊，氣幕越容易斷開，所以外圈沒有硬邊
function height(sh, d, x, ph, T, seed) {
  const ax = Math.abs(x), env = 1 - smooth(0.45, 1, ax / sh.W);
  const r = sided(x, (u, side) => tileNoise(u * 0.07 - ph * sh.flow, sh.i * 3.7 + side, sh.flow, 0, seed + sh.i));
  const m = 0.5 + 0.5 * sided(x, (u, side) => tileNoise(u * 0.035 - ph * 4, sh.i * 2.3 + side, 4, 0, seed + 40 + sh.i));
  const edge = Math.hypot((x + sh.cx) / d.E, sh.y / d.EY), hump = Math.pow(0.5 + 0.5 * r, 1.4);
  let h = sh.h * env * (0.2 + 0.85 * hump) * smooth(-0.3 + 0.7 * edge, 0.05 + 0.7 * edge, m);
  for (const g of T) {
    const behind = g.s * (g.x - x);
    if (behind < -1.5 || behind > 30) continue;
    h = Math.max(h, g.h * Math.sqrt(Math.max(0, 1 - behind / 30)) * smooth(-1.5, 1.5, behind) * (1 - smooth(0.75, 1, g.q)));
  }
  return h;
}

// 一排氣幕（同 vendor 的 sheet）：貼地的地方最亮（裡面透光）、往撕碎的上緣暗成紫色，一層一層的細紋，邊上一道淡邊。
// vendor 是後面兩層暗、最前面一層亮；這裡每一排都看得到，所以亮不亮看「這裡的霧裡有沒有光」（lit：一塊一塊，慢慢明滅），
// 大部分是暗紫的，有光的地方才透出黃綠；腳下的線順著橢圓彎（後排往上拱、前排往下彎）再跟著雜訊起伏，才不會一排一排像尺畫的
function sheet(p, C, sh, d, t, seed, k = 1) {
  const ph = t / D, T = tongues(sh, ph), X = Math.ceil(sh.W * 1.1), A = sh.a * k;
  const base = (x) => sh.y * (1 - 0.45 * Math.min(1, Math.pow((x + sh.cx) / d.E, 2))) + d.hs * (3 * tileNoise(x * 0.045, sh.i * 5.1, 0, 0, seed + 70) + 2 * tileNoise(x * 0.017, sh.i * 1.7, 0, 0, seed + 71));
  const lit = (x) => tileNoise((x + sh.cx) * 0.022, sh.y * 0.06, 0, 0, seed + 80) + 0.25 * Math.sin(TAU * (ph + sh.ph0)) - 0.35 * Math.hypot((x + sh.cx) / d.E, sh.y / d.EY);
  const dimAt = (x) => { const l = lit(x); return Math.min(2, sh.dim + (l > 0.12 ? 0 : l > -0.3 ? 1 : 2)); };
  for (let x = -X; x <= X; x++) {
    const H = height(sh, d, x + 0.5, ph, T, seed);
    if (H < 0.6) continue;
    const top = -Math.round(H), by = base(x), dm = dimAt(x);
    for (let y = top; y <= 1; y++) {
      const v = clamp(-y / H), streak = 0.7 + 0.3 * tileNoise(x * 0.05 - ph * sh.flow * Math.sign(x || 1), y * 0.55, sh.flow, 0, seed + 9 + sh.i);
      const lv = v - (streak - 0.7) * 0.6, c = y === top ? C[Math.max(1, 4 - dm)] : lv < 0.16 ? C[6 - dm] : lv < 0.42 ? C[5 - dm] : lv < 0.68 ? C[4 - dm] : C[Math.max(1, 3 - dm)];
      p.blend(sh.cx + x, by + y, c, A * (y === top ? 0.65 : y > 0 ? 0.5 : (0.6 + 0.4 * (1 - v)) * streak));
    }
  }
  // 氣舌的前緣往前爬的時候捲起來
  for (const g of T) {
    const kk = Math.sin(Math.PI * g.q);
    if (kk < 0.15 || g.h < 4) continue;
    const r = 1.8 + g.h * 0.22, cx = sh.cx + g.x - g.s * r * 0.6, cy = base(g.x) - g.h * 0.72, spin = -g.s * g.q * TAU * 2.2, dm = dimAt(g.x);
    // 一捲毒氣：一條粗的軟帶子往裡面捲，外緣比較亮
    for (let a = 0; a < 4.6; a += 0.1) {
      const rr = r * (1 - a * 0.12), px = cx + g.s * Math.cos(spin + a) * rr, py = cy + Math.sin(spin + a) * rr, w = 1.6 * (1 - a / 6);
      for (let q = -w; q <= w; q += 0.8) {
        const qx = px + g.s * Math.cos(spin + a) * q, qy = py + Math.sin(spin + a) * q;
        p.blend(qx, qy, q > w * 0.4 ? C[5 - dm] : C[4 - dm], A * 0.75 * kk * (1 - a / 5.5));
      }
    }
  }
}

// 地板上的漬：整個橢圓鋪一層很淡的毒氣（vendor 是地上一條亮線，這裡攤開成一片），一絲一絲往外流，邊緣碎掉
function stain(p, C, d, t, seed) {
  const ph = t / D;
  p.each(-d.E * 1.1, -d.EY * 1.1, d.E * 1.1, d.EY * 1.1, (x, y, sx, sy) => {
    const e = Math.hypot(x / d.E, y / d.EY);
    if (e > 1.1) return;
    const ang = (Math.atan2(y / SQUASH, x) / TAU + 1) * 14, n = tileNoise(ang, e * d.E * 0.055 - ph * 4, 14, 4, seed + 90);
    const body = 1 - smooth(0.62, 1.02, e + n * 0.14);
    if (body <= 0.02) return;
    const lv = 0.5 + 0.5 * n - e * 0.35;
    p.blendPx(sx, sy, lv > 0.42 ? C[5] : lv > 0.18 ? C[4] : lv > -0.1 ? C[3] : C[2], body * (0.28 + 0.18 * Math.max(0, n)));
  });
}

// 飄帶（同 vendor 的 plumes）：從霧裡各處升起來的氣柱，扭成帶子、越高越細；比 vendor 矮，免得蓋住角色
function plumes(p, C, d, t, seed) {
  const lift = 0.62 * d.hs;
  cycle(t, D, clamp(Math.round(6 * d.k), 1, 9), seed, (g) => g.range(2.4, 3.2), (age, L, R) => {
    const u = age / L, x0 = R.range(-0.6, 0.6) * d.E, rise = R.range(13, 19), len = R.range(34, 48), ph = R.range(0, TAU), amp = R.range(3, 5) * Math.min(1, d.hs);
    const y0 = R.range(-0.65, 0.65) * d.EY * Math.sqrt(1 - Math.pow(x0 / d.E, 2));
    const head = 14 + rise * age, tail = Math.max(10, head - len), fade = smooth(0, 0.15, u) * (1 - smooth(0.5, 1, u));
    for (let h = tail; h <= head; h += 0.7) {
      const s = (h - tail) / Math.max(1, head - tail), tw = Math.cos(h * 0.22 + age * 2.4 + ph), w = 0.6 + 2.2 * Math.abs(tw) * (1 - s * 0.5);
      const x = x0 + amp * Math.sin(h * 0.12 + age + ph) * (0.4 + s), a = fade * Math.sin(Math.PI * Math.min(1, s * 1.2)) * 0.32;
      for (let q = -w; q <= w; q += 1) p.blend(x + q, y0 - h * lift, tw > 0 ? (Math.abs(q) < w * 0.5 ? C[6] : C[5]) : Math.abs(q) < w * 0.5 ? C[3] : C[2], a);
    }
  });
}

// 亮點（同 vendor 的 specks）：在霧裡跟著氣流往外飄、一閃一閃；散在整個橢圓上
function specks(p, C, d, t, seed) {
  cycle(t, D, clamp(Math.round(34 * d.k), 5, 60), seed, (g) => g.range(1.5, 2.6), (age, L, R) => {
    const u = age / L, a0 = R.range(0, TAU), r0 = Math.sqrt(R.range(0.01, 0.75)), out = age * R.range(6, 14) * Math.min(1, d.hs);
    const x = Math.cos(a0) * (r0 * d.E + out), y = Math.sin(a0) * (r0 * d.E + out) * SQUASH - (R.range(2, 20) + Math.sin(age * R.range(1.5, 3) + R.next() * TAU) * 2) * d.hs * 0.8;
    const a = Math.min(1, u * 5) * Math.min(1, (1 - u) * 3) * (0.6 + 0.4 * Math.sin(age * R.range(6, 10) + R.next() * TAU));
    if (a < 0.1) return;
    p.dot(x, y, a > 0.7 ? C[7] : C[6], a * 1.3);
    p.glow(x, y, 4, C[6], 0.3 * a);
  });
}

function paintBack(p, t, o) {
  const C = fit(o.palette, 8), d = dims(o), pulse = 0.85 + 0.15 * Math.sin((TAU * t * 2) / D);
  // 裡面透出來的光，貼著地：vendor 是地上一條光，這裡攤成整片橢圓
  const gs = clamp(d.E * 0.24, 9, 24), gr = gs * 1.4;
  for (let y = -d.EY; y <= d.EY + 0.1; y += gs * 0.75)
    for (let x = -d.E; x <= d.E + 0.1; x += gs) {
      const e = Math.hypot(x / d.E, y / d.EY);
      if (e < 1.05) p.glow(x, y - 2, gr, C[5], 0.13 * pulse * (1 - e / 1.3));
    }
  stain(p, C, d, t, o.seed);
  // 一團一團的光在霧裡低低地游走
  for (let i = 0, n = clamp(Math.round(7 * d.k), 2, 10); i < n; i++) {
    const R = rng(o.seed, i, 7), x = Math.sin((TAU * t) / D + R.range(0, TAU)) * d.E * R.range(0.2, 0.6) + R.range(-0.3, 0.3) * d.E, k = 0.6 + 0.4 * Math.sin((TAU * t * 3) / D + i);
    const y = R.range(-0.7, 0.7) * d.EY * Math.sqrt(Math.max(0, 1 - Math.pow(x / d.E, 2)));
    p.glow(x, y - R.range(4, 10) * d.hs * 0.6, R.range(14, 22) * clamp(d.E / 96, 0.45, 1.2), C[6], 0.2 * k);
  }
  for (const sh of rows(o, d)) if (sh.back) sheet(p, C, sh, d, t, o.seed);
}

function paintFront(p, t, o) {
  const C = fit(o.palette, 8), d = dims(o);
  plumes(p, C, d, t, o.seed * 7 + 2);
  for (const sh of rows(o, d)) if (!sh.back) sheet(p, C, sh, d, t, o.seed);
  specks(p, C, d, t, o.seed * 11 + 5);
  for (const s of [-0.5, 0, 0.5]) p.glow(s * d.E, -3, d.EY * 1.25, C[5], 0.07);
}

// 每一排氣幕、地上的漬都要逐像素算雜訊，很重：畫面只看時間與選項，所以錄成帶子快取
// （每秒 10 格；同樣大小與顏色的霧共用，整個循環算過一次就不再算，_loop_cache.js）。
const frame = (t, o) => loopFrame("poison-fog", o, t, D, (tq, q) => { const back = new Tape(), front = new Tape(); paintBack(back, tq, q); paintFront(front, tq, q); return [back, front]; }, dims(o).E > 64 ? 5 : 10); // 大片的霧一格要記的東西多：每秒 5 格
export function drawBack(p, t, o) { frame(t, o)[0].play(p); }
export function draw(p, t, o) { frame(t, o)[1].play(p); }
