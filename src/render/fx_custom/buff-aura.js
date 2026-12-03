// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：英雄身上的「持續型增益」光環——小、不蓋住角色、俯視角看起來對。
// 使用者指示 2026-12-03：「持續型增益期間身上要有特效」。pixelfx 的身上狀態（status/rage、burning、haste、electrified…）會把
// 「替身人形」的身體畫出來（抖動的身體、殘影、變色的皮膚），而英雄沒有把自己的精靈交給特效，所以畫出來的是一個灰色假人蓋在英雄身上；
// 其他循環特效不是太大就是側視的。所以照 pixelfx 的畫法（有限色階、遞色、俐落像素、p.glow 光層）做一個只畫「身體周圍」的版本。
// kind（配方 opts.kind）：
//   "orbit"  幾顆拖著短尾巴的光點繞著身體轉（俯視的橢圓軌道）。half: "back" 只畫繞到身後的半圈、"front" 只畫身前的半圈——
//            配方放兩項（layer "back" 一項、預設前景一項）光點就真的繞過身體；同一個事件產生的兩項時間一致。
//   "rise"   從腳邊往上飄的小光點（火星、微光），稀疏。
//   "ring"   腳下一圈往前爬的虛線光環（配方 layer: "back"）。
//   "glint"  頭上一顆一閃一閃的小十字星（「下一擊已強化」這類等著被用掉的增益）。
// 使用者：src/content/skill_fx_recipes.js 與各批次配方的 buff 階段（跟著英雄、hold 到增益結束）。循環特效：由播放器的 hold 結束。
import { fit, clamp, fract, rand, TAU } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Buff aura",
  desc: "A small lasting buff on a top-down character: motes orbiting the body, sparks drifting up from the feet, a dashed ring crawling round the feet, or a glint twinkling overhead. Never paints the body.",
  size: [72, 80],
  origin: [36, 64],
  duration: 2.4,
  loop: true,
  fps: 30,
  options: { palette: ["#3a2408", "#8a5a14", "#d89a30", "#ffd070", "#fff0b8", "#ffffff"], kind: "orbit", half: "all", count: 0, radius: 0, height: 0, speed: 1, seed: 5 }, // count／radius／height 寫 0＝用該 kind 的預設
};

const SQ = 0.45; // 俯視的橢圓軌道壓扁（繞身體的環比地面預警的 0.8 更扁，才像套在身上）

export function create(o) {
  const C = fit(o.palette, 6), S = o.seed | 0;
  let t = 0;
  const appear = () => clamp(t / 0.25); // 出現時 0.25 秒淡入，不突然跳出來

  /** 繞身體的光點：2×2 的亮頭＋沿軌道往後一階一階暗下去的尾巴（實心像素，不用遞色：單顆像素遞色會整顆不見）。 */
  function orbit(p) {
    const n = o.count || 3, r = o.radius || 14, h = o.height || 19, w = (TAU / 1.6) * (o.speed ?? 1);
    if (t < 0.1) return; // 出現：晚一點點才畫，不跟起手特效擠在同一格
    for (let i = 0; i < n; i++) {
      const a0 = t * w + (i / n) * TAU;
      for (let j = 11; j >= 0; j--) { // j＝0 是頭，之後是尾巴（先畫尾巴，頭蓋在上面）
        const a = a0 - j * 0.1, s = Math.sin(a);
        if (o.half === "back" ? s >= 0 : o.half === "front" ? s < 0 : false) continue;
        const x = Math.round(Math.cos(a) * r), y = Math.round(-h + s * r * SQ + Math.sin(t * 2.2 + i * 2.1) * 1.5); // 軌道輕輕上下浮動
        if (j === 0) { p.px(x, y, C[5]); p.px(x + 1, y, C[5]); p.px(x, y + 1, C[5]); p.px(x + 1, y + 1, C[4]); p.glow(x + 0.5, y + 0.5, 7, C[3], 0.6); }
        else { p.px(x, y, j < 4 ? C[4] : j < 8 ? C[3] : C[2]); if (j < 5) p.px(x, y + 1, j < 3 ? C[4] : C[3]); }
      }
    }
  }

  /** 往上飄的小光點：每顆依自己的節奏從腳邊升到頭頂附近，越高顏色越暗（實心像素）。 */
  function rise(p) {
    const n = o.count || 10, r = o.radius || 12, top = (o.height || 18) * 2.2;
    for (let i = 0; i < n; i++) {
      const life = 0.9 + rand(i, S, 1) * 0.6, q = t * (o.speed ?? 1) / life + rand(i, S, 2), u = fract(q), lap = Math.floor(q);
      if (lap < 1 && rand(i, S, 3) > t * 2) continue; // 剛出現時一顆一顆冒出來
      if (u > 0.92) continue;
      // 從身體兩側冒出來（左右交替，離中心至少 5 px）：正中間的光點會被身體的顏色吃掉，看不出來
      const side = (i + lap) % 2 ? 1 : -1, x0 = side * (5 + rand(i, S, lap) * Math.max(1, r - 5));
      const x = Math.round(x0 + Math.sin(u * 5 + i) * 1.5), y = Math.round(1 - u * top * (0.6 + 0.4 * rand(i, S, lap + 9)));
      const c = u < 0.45 ? C[5] : u < 0.8 ? C[4] : C[3];
      p.px(x, y, c);
      if (u < 0.5) p.px(x + 1, y, c); // 剛冒出來的比較大顆（2×2），往上變成一顆
      p.px(x, y + 1, u < 0.45 ? C[4] : C[3]); if (u < 0.5) p.px(x + 1, y + 1, C[3]); // 下面拖一格：往上飄的感覺
      if (u < 0.25 && i % 2 === 0) { p.px(x - 1, y, C[4]); p.px(x + 2, y, C[4]); } // 剛冒出來的幾顆是小十字
      p.glow(x, y, 6, C[3], 0.55 * (1 - u * 0.7));
    }
  }

  /** 腳下的光環：一圈往前爬的虛線＋淡淡的地面光。 */
  function ring(p) {
    const r = (o.radius || 12) * (0.75 + 0.25 * appear()), ry = r * 0.5, k = appear(), dashes = Math.max(6, Math.round(r / 2));
    p.shade(-r - 1, -ry - 1, r + 1, ry + 1, (x, y, out) => {
      const d = Math.hypot(x / r, y / ry);
      if (d > 1 || d < 1 - 2.2 / r) return;
      const on = fract((Math.atan2(y / ry, x / r) / TAU) * dashes - t * 0.5 * (o.speed ?? 1)) < 0.6;
      out.c = on ? (d > 1 - 1.1 / r ? C[4] : C[5]) : C[2]; out.a = (on ? 1 : 0.5) * k;
      if (on) { out.l = C[3]; out.k = 0.3 * k; }
    });
    p.glow(0, 0, r * 1.2, C[3], (0.16 + 0.07 * Math.sin(t * 3)) * k);
  }

  /** 頭上的小十字星：亮 → 暗 → 亮，大的那一格多一圈光。 */
  function glint(p) {
    const y = -(o.height || 44), beat = fract(t * 1.25 * (o.speed ?? 1)), big = beat < 0.3, k = appear();
    p.px(0, y, C[5]);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { p.dot(dx, y + dy, C[4], k); if (big) p.dot(dx * 2, y + dy * 2, C[3], k * 0.9); }
    p.glow(0, y, big ? 7 : 4, C[3], (big ? 0.5 : 0.25) * k);
  }

  const kinds = { orbit, rise, ring, glint };
  return {
    update(dt) { t += dt; },
    draw(p) { (kinds[o.kind] ?? orbit)(p); },
  };
}
