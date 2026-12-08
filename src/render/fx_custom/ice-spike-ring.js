// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「冰刺環」——以落點（身體）為圓心，冰刺一圈一圈往外冒出來，
// 長到 radius（像素）附近，站一下、一起閃白，再碎成冰屑往外噴。冰刺用 vendor ice/_lib 的 blade（同 ice-spikes 的冰刺畫法）。
// vendor 的 ice/ice-spikes 是一條往右竄的側視冰刺線，不跟方向、蓋不到圓形範圍（使用者 2026-12-04：「冰刺改成身體為中心的圓形範圍冰刺」）。
// 選項：radius（像素）、seed。使用者：寒潮俯衝 skill.winter_dive（src/content/batches/memories_epic_legendary.js）。
// HD-2D 拆成兩層（票 #35，docs/hd2d/S12_FX_COMPARE.md）：新畫面畫的時候暫時加 part（"ground"＝地上的霜光、"back"＝原點北邊的冰刺、"front"＝南邊的冰刺與冰屑）
// 與 sq（地上位置的壓扁，取代 SQ：地上那一層給 1＝真的圓，立起來那兩層給鏡頭看到的比例）；沒有 part（舊畫面）一切照舊。這兩個不是 meta 的選項（量測工具、配方都不用）。
import { Lights, Rng, fit, clamp, ease, TAU, WHITE } from "../../vendor/pixelfx/core/index.js";
import { blade } from "../../vendor/pixelfx/fx/ice/_lib.js";

export const meta = {
  name: "Ice spike ring",
  desc: "Top-down ring of ice spikes: shards burst up ring by ring from the centre out to the radius, stand, flash white together and shatter into flying ice chips.",
  size: [240, 240],
  origin: [120, 120],
  duration: 1.25,
  loop: false,
  fps: 30,
  options: { palette: ["#151a3d", "#212f6b", "#2c58aa", "#3a8bd8", "#62c8f4", "#a6ecff", "#dcfbff", "#ffffff"], radius: 70, seed: 3 },
};

const RUN = 0.16; // 冰刺從中心長到外圈的時間
const FLASH = 0.5, SHATTER = 0.62; // 一起閃白、碎掉
const SQ = 0.6; // 前後壓扁成橢圓（斜視角：使用者 2026-12-08「不要這麼正圓」）

export function create(o) {
  const C = fit(o.palette, 8), R = new Rng(o.seed), RAD = clamp(o.radius ?? 70, 16, 140), lights = new Lights();
  // 冰刺：幾圈（每圈數量跟周長成比例），外圈比較高；位置稍微抖開，不排成整齊的圈
  const spikes = [];
  const rings = Math.max(2, Math.round(RAD / 24)), inner = 14; // 中心 inner 像素內不長（身體在這裡）
  for (let k = 1; k <= rings; k++) {
    const rr = inner + ((RAD - inner) * (k - 0.3)) / rings, n = Math.max(5, Math.round((TAU * rr) / 26));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + R.range(-0.2, 0.2) + k * 0.7, d = rr + R.range(-4, 4);
      const x = Math.cos(a) * d, yu = Math.sin(a) * d, y = yu * SQ;
      const h = (9 + (k / rings) * 12) * R.range(0.75, 1.25);
      spikes.push({ x, y, yu, h, w: h * R.range(0.38, 0.55), lean: Math.cos(a) * h * R.range(0.15, 0.35), t0: (d / RAD) * RUN + R.range(0, 0.03), jag: R.chance(0.6) ? R.range(0.35, 0.7) : -1 });
      if (R.chance(0.3)) spikes.push({ x: x + R.range(-4, 4), y: y + R.range(1, 3), yu, h: h * 0.55, w: h * 0.32, lean: -Math.cos(a) * h * 0.2, t0: (d / RAD) * RUN + 0.03, jag: -1, small: true });
    }
  }
  spikes.sort((p, q) => p.y - q.y); // 後面的先畫
  const chips = [];
  let t = 0, broke = false;
  return {
    update(dt) {
      t += dt;
      if (!broke && t >= SHATTER) {
        broke = true;
        for (const s of spikes) for (let i = 0; i < (s.small ? 1 : 3); i++) {
          const a = Math.atan2(s.y, s.x) + R.range(-0.8, 0.8), sp = R.range(30, 110);
          chips.push({ x: s.x + R.range(-2, 2), y: s.y - R.range(0, s.h), z: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: -R.range(30, 90), life: R.range(0.35, 0.6), age: 0, c: C[R.int(4, 7)], back: s.y < 0 });
        }
      }
      for (const c of chips) { c.age += dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vz += 260 * dt; c.z = Math.min(0, c.z + c.vz * dt); }
    },
    draw(p, _t, opt) {
      const part = opt?.part, ground = !part || part === "ground", rise = part !== "ground";
      const lift = part && part !== "ground" ? opt.sq ?? SQ : 0; // 立起來的那兩層：冰刺的根照鏡頭看到的比例擺
      const mine = (y) => !part || (part === "back" ? y < 0 : part === "front" ? y >= 0 : false);
      // 地面霜圈：冰刺冒出時中心往外一圈白光
      const fr = clamp(t / RUN) * RAD;
      if (ground && t < 0.4) p.glow(0, 0, fr + 10, C[5], 0.35 * (1 - t / 0.4));
      if (rise && t < SHATTER) for (const sp of spikes) {
        if (t < sp.t0 || !mine(sp.y)) continue;
        const s = lift ? { ...sp, y: sp.yu * lift + (sp.y - sp.yu * SQ) } : sp;
        const g = ease.outBack(clamp((t - s.t0) / 0.08), 2.2), white = t - s.t0 < 0.03 || t >= FLASH;
        const shake = t > FLASH - 0.08 && t < FLASH ? ((Math.floor(t * 40) + Math.round(s.x)) % 2 ? 1 : 0) : 0;
        blade(p, s.x + shake, s.y, s.x + shake + s.lean * g, s.y - s.h * g, s.w, C, { white, jag: s.jag, dim: s.small ? 1 : 0 });
        if (t - s.t0 < 0.12 && !s.small) p.glow(s.x, s.y - 2, 10, WHITE, 0.4 * (1 - (t - s.t0) / 0.12));
      }
      if (ground && t >= FLASH && t < SHATTER + 0.1) p.glow(0, part ? 0 : -6, RAD + 14, C[6], 0.5 * (1 - (t - FLASH) / 0.22));
      if (rise) for (const c of chips) {
        const u = c.age / c.life;
        if (u >= 1 || (part && (part === "back") !== c.back)) continue;
        p.dot(c.x, c.y + c.z, u < 0.3 ? WHITE : c.c, 1 - u * 0.5);
        if (u < 0.4) p.dot(c.x + 1, c.y + c.z, c.c, 0.8);
      }
    },
  };
}
