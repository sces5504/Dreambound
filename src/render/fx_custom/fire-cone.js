// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「火焰錐」——從原點往 aim 方向噴出一整片扇形的火，
// 大小照判定：radius（半徑，像素）、halfArc（半角，弧度）。火團從原點沿扇形各個角度衝到邊緣（越外越大、越冷：白 → 黃 → 橘 → 紅），
// 燒完的冒一小團煙，亮線從中心往外竄，邊緣甩出火星，最後幾顆餘燼往上飄。hot: true＝近距離的那一下（白熱、沒有煙；烈焰霰彈的近區疊在遠區的錐上）。
// 畫法照 vendor fire/fire-breath（火團、火舌、火星、餘燼都用 vendor fire/_lib 的畫法；MIT，Sprite Fusion 的爆炸火團畫法），
// 改成依判定縮放的扇形、一次播完。vendor 的 fire-breath 只有 ±14°、大小固定，蓋不到烈焰霰彈的扇形（稽核 A1，票 #14）。
// 做法跟 custom/frost-cone（寒霜錐）一樣。使用者：烈焰霰彈 skill.ember_muzzle（src/content/skill_fx_recipes.js）。
import { Rng, fit, mix, hex, clamp, ease, WHITE } from "../../vendor/pixelfx/core/index.js";
import { noiseFor, hotFirst, firePuff, flameTongue, smokePuff, spark, ember, LAYERS, BACK_LAYERS } from "../../vendor/pixelfx/fx/fire/_lib.js";

export const meta = {
  name: "Fire cone",
  desc: "Top-down blast of fire filling a fan sized to its hit area: billows of flame race out from the muzzle to the rim, cooling from white to red as they go, tear into tongues, leave puffs of smoke, sparks fly off the rim and embers drift up.",
  size: [260, 260],
  origin: [130, 130],
  duration: 0.95,
  loop: false,
  fps: 30,
  options: { palette: ["#4a1712", "#8a1f17", "#c9281f", "#f2561d", "#ff8a2a", "#ffc23d", "#ffe26b", "#fff3a6", "#ffffff"], radius: 80, halfArc: 0.55, hot: false, aim: 0, seed: 6 },
};

const PUSH = 0.2; // 火的前緣推到邊緣要多久
const NL = noiseFor(0), SMOKE1 = hex("#5b5566");

export function create(o) {
  const F = fit(o.palette, 9), H = hotFirst(F), S = o.seed | 0;
  const R = clamp(o.radius ?? 80, 16, 260), HA = clamp(o.halfArc ?? 0.55, 0.1, Math.PI), aim = o.aim ?? 0, core = o.hot ? R : 0;
  const at = (r, th) => [Math.cos(aim + th) * r, Math.sin(aim + th) * r]; // 扇形的極座標 → 畫面
  const GLOW = mix(mix(H[3], H[4], 0.5), WHITE, 0.25), SMOKE = mix(SMOKE1, H[6], 0.3), SPARKS = [H[1], H[2], H[4], H[5]], EMB = [H[1], H[2], H[4], H[6]];
  const rg = new Rng(o.seed), big = Math.min(1.8, 0.6 + R / 90);
  // 火團：一個角度、飛多遠、什麼時候噴出來。邊上的飛得短一點、冷得快；數量跟著扇形的面積
  const puffs = Array.from({ length: Math.round(14 + HA * R * 0.5) }, () => {
    const e = rg.range(-1, 1);
    return { e, th: e * HA * 0.94, end: rg.range(0.5, 1.0) * (1 - 0.12 * Math.abs(e)), delay: rg.range(0, 0.16), life: rg.range(0.34, 0.62), s: rg.range(2.6, 4.6) * big, f: rg.next(), sm: !o.hot && rg.chance(0.3 + 0.3 * Math.abs(e)), sl: rg.range(0.3, 0.5) };
  });
  // hot：整個扇形多一層白熱的火團
  const hot = core > 0 ? Array.from({ length: Math.round(6 + HA * core * 0.3) }, () => ({ th: rg.range(-HA, HA) * 0.9, end: rg.range(0.45, 0.95), delay: rg.range(0, 0.08), life: rg.range(0.2, 0.34), s: rg.range(2.4, 3.8), f: rg.next() })) : [];
  // 亮線：從中心往外竄
  const streaks = Array.from({ length: Math.round(6 + HA * 8) }, () => ({ th: rg.range(-HA, HA) * 0.8, delay: rg.range(0, 0.14), life: rg.range(0.12, 0.22), l: rg.range(4, 9) }));
  // 火星：從邊緣附近甩出去再掉下來；餘燼：最後往上飄
  const sparks = Array.from({ length: Math.round(8 + HA * 8) }, () => ({ th: rg.range(-HA, HA), from: rg.range(0.55, 1.0), v: rg.range(60, 150), at: rg.range(0.08, 0.3), life: rg.range(0.25, 0.5) }));
  const embers = Array.from({ length: Math.round(5 + HA * 5) }, () => ({ th: rg.range(-HA, HA), r: rg.range(0.35, 1.0), at: rg.range(0.25, 0.5), life: rg.range(0.4, 0.6), s: rg.chance(0.2) ? 2 : 1, ph: rg.range(0, 6.3) }));
  let t = 0;
  const N = (rate, seed = 0, off = 0) => NL(t, rate, seed, off);

  return {
    update(dt) { t += dt; },
    draw(p) {
      // 1. 煙（在火的下面）
      for (const g of puffs) {
        const sa = t - g.delay - g.life;
        if (!g.sm || sa <= 0 || sa > g.sl) continue;
        const [x, y] = at(R * g.end, g.th);
        smokePuff(p, x, y - sa * 22, 1 - sa / g.sl, g.s * 1.1, SMOKE, true, 0.6);
      }
      // 2. 火團：老的先畫（新的蓋在上面）
      const live = [];
      for (const g of puffs) { const age = t - g.delay; if (age > 0 && age < g.life) live.push([age, g]); }
      live.sort((a, b) => b[0] / b[1].life - a[0] / a[1].life);
      for (const [age, g] of live) {
        const u = age / g.life, edge = Math.abs(g.e), r = R * g.end * ease.outQuad(clamp(age / Math.min(g.life, PUSH + 0.18)));
        const [x, y] = at(r, g.th), size = g.s * (0.75 + 1.5 * u);
        const heat = Math.min(0.999, Math.pow(u, 1.5) * (0.85 + 0.2 * edge) + 0.3 * edge * edge); // 中間的比邊上的熱得久
        const tear = clamp((u - 0.35) / 0.2); // 飛到後半：火團撕成往上舔的火舌
        firePuff(p, x, y, 1 - heat, size * (1 - 0.5 * tear), g.f, H, 0.1, Math.cos(aim + g.th) * 0.5, Math.sin(aim + g.th) * 0.5 - 0.7);
        if (tear > 0) {
          const n = Math.floor(g.f * 1e5), h = size * (1.4 + 0.5 * N(4, n)) * (1.2 - heat * 0.6) * tear;
          flameTongue(p, x, y + size * 0.3, h, size * 0.5 * (1.1 - heat * 0.5), N(2.5, n + 1) * 2, N, n, H, heat < 0.45 ? LAYERS : BACK_LAYERS);
        }
      }
      // 3. hot：白熱的火團
      for (const g of hot) {
        const age = t - g.delay;
        if (age <= 0 || age > g.life) continue;
        const u = age / g.life, [x, y] = at(core * g.end * ease.outQuad(clamp(age / 0.12)), g.th);
        firePuff(p, x, y, 1 - u * 0.55, g.s * (0.9 + 0.8 * u), g.f, H, 0.22, 0, -1);
      }
      // 4. 亮線
      for (const g of streaks) {
        const age = t - g.delay;
        if (age <= 0 || age > g.life) continue;
        const k = age / g.life, head = R * 0.85 * ease.outQuad(k), L = g.l + R * 0.06;
        const [x0, y0] = at(Math.max(0, head - L), g.th), [x1, y1] = at(head, g.th);
        p.line(x0, y0, x1, y1, (q) => (q > 0.6 ? (k < 0.5 ? H[0] : H[1]) : k < 0.5 ? H[2] : H[3]));
      }
      // 5. 火星與餘燼
      for (const g of sparks) {
        const age = t - g.at;
        if (age <= 0 || age > g.life) continue;
        const [x0, y0] = at(R * g.from, g.th), vx = Math.cos(aim + g.th) * g.v, vy = Math.sin(aim + g.th) * g.v - 40, d = (1 - Math.exp(-2.2 * age)) / 2.2;
        spark(p, x0 + vx * d, y0 + vy * d + 90 * age * age, vx * Math.exp(-2.2 * age), vy * Math.exp(-2.2 * age) + 180 * age, 1 - age / g.life, SPARKS);
      }
      for (const g of embers) {
        const age = t - g.at;
        if (age <= 0 || age > g.life) continue;
        const [x, y] = at(R * g.r, g.th);
        ember(p, x + 4 * (Math.sin(age * 2.3 + g.ph) - Math.sin(g.ph)), y - age * 26, 1 - age / g.life, g.s, EMB, age * 40 + g.ph);
      }
      // 6. 光：原點的閃光＋沿著扇形中線的一串光
      const k = 1 - clamp(t / 0.4);
      if (k > 0) {
        const [gx, gy] = at(4, 0);
        p.glow(gx, gy, 12 + R * 0.18, GLOW, 0.7 * k);
        for (let d = 0.2; d < 1; d += 0.2) { const [x, y] = at(R * d * ease.outQuad(clamp(t / PUSH)), 0); p.glow(x, y, 8 + R * HA * d * 0.5, GLOW, 0.22 * k); }
      }
    },
  };
}
