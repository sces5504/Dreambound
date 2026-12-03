// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：俯視的「爪擊」——三道爪痕從矩形判定的近端耙到遠端，
// 大小照實際打擊範圍（length＝矩形的長、width＝矩形的寬，像素；原點＝矩形近端的中點，往 angle 方向耙）。
// 耙的那一下整個矩形閃一層淡光（看得出真正的範圍），爪痕停一下再斷成點消失，遠端甩出幾顆碎光。
// pixelfx 的 melee/claw-swipe 是側視的固定大小（128×96），放在 3.3×2 格的矩形判定上對不起來（使用者 2026-12-03）。
// 使用者：月契躍的月獸（狼人）普攻（src/content/batches/heroes_more.js 的配方）。
import { fit, clamp, rand } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Claw rake",
  desc: "Top-down claw strike sized to its hit box: three claw marks rake from the near edge to the far edge of a rectangle, the box flashes once, the marks linger, break into dots and throw a few chips off the far end.",
  size: [220, 220],
  origin: [110, 110],
  duration: 0.4,
  loop: false,
  fps: 30,
  options: { palette: ["#101830", "#28407a", "#5a8ad8", "#a8d8ff", "#eaf6ff", "#ffffff"], length: 52, width: 32, seed: 6 },
};

const RAKE = 0.12; // 爪子耙過去的時間
const LINGER = 0.26; // 爪痕留著、慢慢斷掉的時間

export function create(o) {
  const C = fit(o.palette, 6), S = o.seed | 0;
  let t = 0;
  return {
    update(dt) { t += dt; },
    draw(p) {
      const L = Math.max(12, Math.min(100, o.length ?? 52)), W = Math.max(8, Math.min(90, o.width ?? 32));
      const k = clamp(t / RAKE), e = 1 - (1 - k) * (1 - k), fade = clamp((t - RAKE) / LINGER);
      const head = L * e, tail = t < RAKE ? L * Math.max(0, e - 0.65) : L * fade * 0.6;
      // 1. 範圍閃一下（淡，前三格）
      if (t < 0.1) p.shade(0, -W / 2, L, W / 2, (x, y, out) => {
        if (x < 0 || x > L || Math.abs(y) > W / 2) return; // 轉過角度時 shade 會掃整個外框：只塗矩形裡面
        out.c = C[2]; out.a = 0.2 * (1 - t / 0.1) + 0.06;
      });
      // 2. 三道爪痕：頭粗尾細、微微外彎；後段斷成一點一點
      p.shade(-2, -W / 2 - 3, L + 3, W / 2 + 3, (x, y, out) => {
        if (x < tail || x > head) return;
        const u = (x - tail) / Math.max(1, head - tail); // 0 尾 → 1 頭
        for (let i = 0; i < 3; i++) {
          const cy = (i - 1) * W * 0.3 + Math.sin((x / L) * Math.PI) * W * 0.08 * (i - 1);
          const th = (0.7 + 2.1 * u) * (1 - fade * 0.6), d = Math.abs(y - cy);
          if (d > th) continue;
          if (fade > 0.3 && rand(Math.floor(x / 2), S, i) < fade * 0.9) return;
          out.c = d < th * 0.45 ? C[5] : u > 0.5 ? C[4] : C[3];
          out.a = 1 - fade * 0.4; out.l = C[3]; out.k = 0.4;
          return;
        }
      });
      // 3. 遠端甩出去的碎光
      if (t > RAKE * 0.7) for (let i = 0; i < 5; i++) {
        const life = 0.16 + rand(i, S, 1) * 0.12, u = (t - RAKE * 0.7) / life;
        if (u > 1) continue;
        const a = (rand(i, S, 2) - 0.5) * 1.4, d = 3 + (8 + rand(i, S, 3) * 8) * (1 - (1 - u) ** 2);
        p.dot(L + Math.cos(a) * d, (rand(i, S, 4) - 0.5) * W * 0.8 + Math.sin(a) * d, u < 0.5 ? C[5] : C[3], 1 - u * 0.6);
      }
    },
  };
}
