// 光照圖：暮色環境光 → 樹冠陰影 → 加法疊上各種光源（陽光光池、英雄、營火、投射物、法術、螢火蟲…）。
// 0.5 = 原色；post.js 會把它乘到畫面上。
import { eachWorldLight, ambientStyle, nextDarkness } from "./light_sources.js";
import { PX } from "./ground.js";

export function createLighting(rc) {
  const { vfx, juice, transientLights } = rc;

  /** 更新步驟（renderer.update 每幀呼叫一次）：暗場（模擬的 world.flags.darkness，例：礦潮穴首領的熄燈獵場）慢慢壓暗、首領倒下就慢慢恢復。 */
  function updateLighting(world) {
    rc.darkness = nextDarkness(world, rc.darkness ?? 0);
  }

  /** 畫光照圖（只讀畫面狀態）。暗場：環境光壓暗，只剩英雄身邊的光。 */
  function drawLighting(lctx, world, c) {
    // 暮色環境光（0.5 = 原色）
    lctx.globalCompositeOperation = "source-over";
    lctx.fillStyle = ambientStyle(world); // 區域主題／靛痕庭／暮色（src/render/light_sources.js，HD-2D 共用）
    lctx.fillRect(0, 0, rc.W, rc.H);
    if ((rc.darkness ?? 0) > 0.01) { lctx.fillStyle = `rgba(0,0,0,${0.78 * rc.darkness})`; lctx.fillRect(0, 0, rc.W, rc.H); }
    // 樹冠陰影
    lctx.fillStyle = "rgba(10,14,24,0.35)";
    for (const cp of rc.ground.canopies) {
      const x = cp.x * PX - c.x + 10, y = cp.y * PX - c.y + 14;
      lctx.beginPath(); lctx.ellipse(x, y, cp.size * 0.9, cp.size * 0.6, 0, 0, Math.PI * 2); lctx.fill();
    }
    lctx.globalCompositeOperation = "lighter";
    const t = juice.time;
    const lightAt = (wx, wy, r, color, intensity) => {
      const x = wx * PX - c.x, y = wy * PX - c.y, rad = r * PX;
      if (x < -rad || y < -rad || x > rc.W + rad || y > rc.H + rad) return;
      const g = lctx.createRadialGradient(x, y, 0, x, y, rad);
      const [cr, cg, cb] = color.map((v) => Math.round(v * 255 * Math.min(1, intensity)));
      g.addColorStop(0, `rgba(${cr},${cg},${cb},1)`);
      g.addColorStop(0.4, `rgba(${cr},${cg},${cb},0.45)`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      lctx.fillStyle = g;
      lctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    };
    for (const l of rc.ground.lights) {
      const f = l.flicker ? 1 + Math.sin(t * 7 + l.x) * l.flicker : 1;
      lightAt(l.x, l.y, l.r, l.color, l.intensity * f);
    }
    rc.ambient.addLights(juice.time, lightAt);
    eachWorldLight(world, { time: t, darkness: rc.darkness ?? 0, props: rc.props }, lightAt); // 英雄、營火、投射物、首領、祭壇、道具、礦石、出口、房門…（src/render/light_sources.js，HD-2D 共用）
    for (const tele of vfx.telegraphs.values()) {
      const s = tele.shape;
      if (tele.style === "aim") continue;
      const cx = s.kind === "rect" ? s.x + Math.cos(s.dir) * s.offset : s.x, cy = s.kind === "rect" ? s.y + Math.sin(s.dir) * s.offset : s.y;
      lightAt(cx, cy, s.kind === "rect" ? Math.min(6, s.length / 2) : s.r * 1.3, tele.style === "hero" ? [0.4, 0.9, 1] : [1, 0.25, 0.15], 0.35);
    }
    for (const l of transientLights) lightAt(l.x, l.y, l.r, l.color, l.intensity * (1 - l.t / l.life));
    lctx.globalCompositeOperation = "source-over";
  }

  return { updateLighting, drawLighting };
}
