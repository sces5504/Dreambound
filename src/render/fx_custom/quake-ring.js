// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「地裂」——以落點為圓心，幾道裂縫往四面八方裂到 radius（像素），
// 外圈再裂出幾段弧，裂縫深處透著熱光；沿著裂縫的地板石塊被震起來、歪著落回去，碎石往外跳，邊緣揚起塵土，最後裂縫合上。
// 圖樣照 vendor 的 nature/quake 改寫（裂縫的畫法、震起的石板、碎石與塵土；石塊用 nature/_lib 的 stoneShape／drawRock）。
// vendor 的 nature/quake 是側視的：整道裂縫排在一條水平線上，只看得出左右多寬，看不出前後打到哪（使用者 2026-12-08：
// 「冰殼爆裂、碎骨衝撞這類特效本身是水平線的…變成類似聖土庇護、迴響法陣這種有垂直軸的」）。
// 選項：radius（像素）、palette（石頭 8 色）、glow（熱光 5 色）、seed。使用者：碎骨衝撞 skill.bone_crusher（src/content/batches/memories_common_rare_a.js）。
// HD-2D 新畫面（票 #53，docs/hd2d/F3_QUAKE_FX_PERF.md）：貼地時畫的那一刻暫時加 part: "ground"＋sq（地上的位置前後壓多扁；1＝真的圓）——
// 裂縫、熱光、塵土照 sq 重新壓，震起來的石塊、碎石、沙礫不往上畫（平鋪在地上時「往上」會變成「往北」），離地越高畫大一點。不是 meta 的選項；沒有 part（舊畫面）一切照舊。
import { Lights, Rng, fit, clamp, smooth, ease, rand, TAU, WHITE, hex, mix } from "../../vendor/pixelfx/core/index.js";
import { stoneShape, drawRock } from "../../vendor/pixelfx/fx/nature/_lib.js";

export const meta = {
  name: "Quake ring",
  desc: "Top-down quake: jagged rifts tear outward from the centre to the radius and arc around its rim, glowing deep inside; slabs along them heave up and drop back askew, pebbles hop outward, dust rolls off the rim and the ground closes.",
  size: [256, 256],
  origin: [128, 128],
  duration: 1.8,
  loop: false,
  fps: 30,
  options: {
    palette: ["#0e0c14", "#1a1724", "#211d2d", "#2b2639", "#3a3450", "#4a4263", "#6a6088", "#8e86a8"],
    glow: ["#4a1a0c", "#a8401a", "#ff8a2a", "#ffd27a", "#fff4d0"],
    radius: 70,
    seed: 12,
  },
};

const SQUASH = 0.6; // 前後壓扁成橢圓（斜視角：使用者 2026-12-08「不要這麼正圓」；跟 ice-spike-ring 一樣）
const JOLTS = [0.04, 0.34]; // 兩次震動
const OPEN = 0.22, CLOSE = 1.15; // 裂縫裂到底的時間、開始合上的時間
/** 畫的那一刻的選項 → { ky：地上的位置前後再乘多少（舊畫面 1）, flat：新畫面平鋪在地上（part "ground"） }。 */
const flatK = (opt) => (opt?.part === "ground" ? { ky: (opt.sq ?? SQUASH) / SQUASH, flat: true } : { ky: 1, flat: false });

export function create(o) {
  const S = fit(o.palette, 8), G = fit(o.glow, 5), R = new Rng(o.seed), RAD = clamp(o.radius ?? 70, 12, 150), lights = new Lights();
  const DUST = mix(S[6], hex("#8c8494"), 0.4), DUST2 = mix(S[5], hex("#6c6474"), 0.35);
  const big = RAD >= 36; // 小範圍（拖行中的每次接觸）畫少一點

  // 裂縫：每一道是一串點 { x, y, d }（d＝離圓心多遠，決定它什麼時候裂到、有多寬）
  const rifts = [];
  const spokes = big ? Math.max(5, Math.round(RAD / 14)) : 4, a0 = R.range(0, TAU);
  for (let i = 0; i < spokes; i++) {
    const pts = [], reach = RAD * R.range(0.82, 1);
    let a = a0 + ((i + R.range(-0.25, 0.25)) * TAU) / spokes;
    for (let d = RAD * 0.08; d <= reach; d += R.range(2.5, 4.5)) {
      a += R.range(-0.12, 0.12); // 一路歪歪扭扭
      pts.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * SQUASH, d });
    }
    rifts.push(pts);
  }
  // 外圈的幾段弧形裂縫（看得出範圍是一個圓）
  for (let i = 0, n = big ? 4 : 2; i < n; i++) {
    const pts = [], mid = a0 + ((i + 0.5 + R.range(-0.2, 0.2)) * TAU) / n, span = R.range(0.5, 0.85), rr = RAD * R.range(0.78, 0.9);
    for (let u = -span / 2; u <= span / 2; u += 3.2 / rr) {
      const d = rr + R.range(-1.5, 1.5);
      pts.push({ x: Math.cos(mid + u) * d, y: Math.sin(mid + u) * d * SQUASH, d: RAD * 0.7 + Math.abs(u) * rr * 0.4, rim: true });
    }
    rifts.push(pts);
  }
  // 沿著裂縫的地板石塊
  const slabs = [];
  for (const pts of rifts) for (let i = 2; i < pts.length; i += R.int(3, 5)) {
    const q = pts[i];
    if (q.d < RAD * 0.2) continue;
    slabs.push({ x: q.x + R.range(-3, 3), y: q.y + R.range(-2, 2), d: q.d, z: 0, vz: 0, a: 0, va: 0, rest: true, moved: false, s: R.range(2.8, 4.6) * (big ? 1 : 0.8), side: R.sign(), pts: [[-1, -0.38], [1, -0.42], [1.02, 0.4], [-0.98, 0.38]] });
  }
  slabs.sort((p, q) => p.y - q.y); // 後面的先畫
  const stones = [], grit = [], dust = []; // 跳起來的碎石、沙礫、塵土

  let t = 0, j = 0;
  const open = () => ease.outCubic(clamp((t - JOLTS[0]) / OPEN)) * RAD; // 裂縫現在裂到多遠
  const shut = () => smooth(CLOSE, CLOSE + 0.45, t); // 0＝開著 → 1＝合上
  const heat = () => smooth(0, 0.15, t) * (1 - smooth(0.7, CLOSE + 0.2, t)) * (0.8 + 0.2 * Math.sin(t * 17));
  const gapAt = (q) => (1 - shut()) * (q.rim ? 1.2 : 1 + 2.2 * (1 - q.d / RAD)); // 裂縫的寬度：中心寬、尖端細

  return {
    update(dt) {
      t += dt;
      while (j < JOLTS.length && t >= JOLTS[j]) {
        const k = 1 - j * 0.35;
        j++;
        lights.add(0, 0, RAD * 0.8, G[2], 0.45 * k, 0.4);
        lights.add(0, 0, RAD * 0.35, WHITE, 0.35 * k, 0.07);
        // 地板被震起來：石塊跳起、扭一下
        for (const s of slabs) {
          if (R.chance(0.3)) continue;
          (s.rest = false), (s.moved = true), (s.vz = -R.range(60, 140) * k * (1.1 - (s.d / RAD) * 0.5)), (s.va = s.side * R.range(3, 8));
        }
        // 沙礫與碎石從裂縫往外跳；塵土從邊緣滾出去
        for (let i = 0, n = (big ? 46 : 14) * k; i < n; i++) {
          const a = R.range(0, TAU), d = R.range(0.15, 1) * RAD, sp = R.range(10, 55) * k;
          grit.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * SQUASH, z: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * SQUASH, vz: -R.range(50, 150) * k, life: R.range(0.45, 0.85), age: 0, c: R.pick([S[7], S[6], S[5], S[4]]), w: R.chance(0.3) ? 2 : 1 });
        }
        for (let i = 0, n = (big ? 6 : 2) * k; i < n; i++) {
          const a = R.range(0, TAU), d = R.range(0.2, 0.8) * RAD, sp = R.range(25, 70) * k;
          stones.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * SQUASH, z: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * SQUASH, vz: -R.range(110, 190) * k, a: R.range(0, TAU), va: R.range(-14, 14), s: R.range(1.6, 2.8), life: R.range(0.9, 1.2), age: 0, pts: stoneShape(R) });
        }
        for (let i = 0, n = (big ? 16 : 6) * k; i < n; i++) {
          const a = R.range(0, TAU), d = RAD * R.range(0.75, 1), sp = R.range(14, 40);
          let rise = 0; // 塵土往上飄的速度（另外記一份：新畫面平鋪在地上時扣掉，不然變成往北飄）
          dust.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * SQUASH, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * SQUASH - (rise = R.range(4, 12)), vr: rise, ry: 0, r: R.range(2.5, 5) * (big ? 1 : 0.7), life: R.range(0.6, 1), age: -R.range(0, 0.08), c: R.chance(0.5) ? DUST : DUST2 });
        }
      }
      for (const s of slabs) {
        if (s.rest) continue;
        s.vz += 950 * dt; s.z += s.vz * dt; s.a += s.va * dt;
        if (s.z >= 0 && s.vz > 0) {
          s.z = 0; s.a = clamp(s.a, -0.45, 0.45);
          if (s.vz > 160) (s.vz *= -0.25), (s.va *= -0.4);
          else s.rest = true;
        }
      }
      for (const g of grit) { g.age += dt; g.x += g.vx * dt; g.y += g.vy * dt; g.vz += 520 * dt; g.z += g.vz * dt; if (g.z > 0) (g.z = 0), (g.vz *= -0.3), (g.vx *= 0.5), (g.vy *= 0.5); }
      for (const b of stones) { b.age += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vz += 620 * dt; b.z += b.vz * dt; b.a += b.va * dt; if (b.z > 0) (b.z = 0), (b.vz *= -0.3), (b.vx *= 0.45), (b.vy *= 0.45), (b.va *= 0.4); }
      for (const d of dust) { d.age += dt; if (d.age > 0) { d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 1 - 2.2 * dt; d.vy *= 1 - 2.2 * dt; d.ry += d.vr * dt; d.vr *= 1 - 2.2 * dt; } }
      lights.update(dt);
    },
    drawBack(p, _t, opt) {
      // 裂縫：上緣亮、裡面黑、深處透熱光；從圓心往外裂開，最後合上
      const L = open(), hk = heat(), fade = 1 - smooth(CLOSE + 0.25, CLOSE + 0.6, t);
      if (t <= JOLTS[0] || fade <= 0) return;
      const ky = flatK(opt).ky;
      for (const pts of rifts) for (let i = 1; i < pts.length; i++) {
        const q0 = pts[i - 1], q1 = pts[i], y0 = q0.y * ky, y1 = q1.y * ky;
        if (q1.d > L) break;
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(q1.x - q0.x), Math.abs(y1 - y0))));
        for (let s = 0; s < n; s++) {
          const u = s / n, x = Math.round(q0.x + (q1.x - q0.x) * u), y = Math.round(y0 + (y1 - y0) * u), w = gapAt(q1);
          if (w < 0.5) { p.dot(x, y, S[1], fade); continue; }
          p.dot(x, y - 1, S[6], fade); // 上緣受光
          const deep = rand(Math.floor((x + y * 7) / 3), 41) + (w - 1.5) * 0.35, hot = hk * clamp(deep - 0.3, 0, 1) * 1.6;
          for (let k = 0; k < w; k++) p.dot(x, y + k, k > w / 2 - 1 && hot > 0.25 ? (hot > 0.9 && rand(x + y, Math.floor(t * 12)) < 0.6 ? G[3] : G[2]) : k > w / 2 - 1 && hot > 0.08 ? G[1] : S[0], fade);
          p.dot(x, y + Math.ceil(w), S[2], fade);
        }
        if (i % 4 === 0 && hk > 0 && !q1.rim) p.glow(q1.x, y1 + 1, 8, G[2], 0.3 * hk * (1 - q1.d / (RAD * 1.2)));
      }
    },
    draw(p, _t, opt) {
      const { ky, flat } = flatK(opt), up = flat ? 0 : 1; // up＝高度（z）畫成往上移多少：新畫面平鋪在地上時不往上畫
      const lifted = (z) => (flat ? 1 - z / 90 : 1); // 新畫面：離地越高畫大一點（z 是負的＝往上）
      // 塵土（遞色的小圓，越滾越大越淡）
      for (const d of dust) {
        const u = d.age / d.life;
        if (u <= 0 || u >= 1) continue;
        p.circle(d.x, flat ? (d.y + d.ry) * ky : d.y, d.r * (0.6 + u * 0.9), d.c, 0.55 * (1 - u));
      }
      // 被震起來的地板石塊：歪著落回去，裂縫合上時沉下去（新畫面平鋪在地上：翻滾的角度收在落地時的範圍，不然翻到 90° 的石板看起來像立著的碎片）
      const sink = shut();
      for (const s of slabs) if (s.moved && sink < 1) drawRock(p, s.x, flat ? s.y * ky : s.y + s.z - 1.5 + sink * 3, s.s * lifted(s.z), flat ? clamp(s.a, -0.45, 0.45) : s.a, s.pts, S, 1 - sink);
      for (const b of stones) if (b.age < b.life) drawRock(p, b.x, b.y * ky + b.z * up, b.s * lifted(b.z), b.a, b.pts, S, Math.min(1, (b.life - b.age) / 0.3));
      for (const g of grit) {
        const u = g.age / g.life;
        if (u >= 1) continue;
        p.dot(g.x, g.y * ky + g.z * up, g.c, 1 - u * 0.6);
        if (g.w === 2) p.dot(g.x + 1, g.y * ky + g.z * up, g.c, 0.8 * (1 - u));
      }
      lights.draw(p);
    },
  };
}
