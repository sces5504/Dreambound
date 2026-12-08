// 光照圖：暮色環境光 → 樹冠陰影 → 加法疊上各種光源（陽光光池、英雄、營火、投射物、法術、螢火蟲…）。
// 0.5 = 原色；post.js 會把它乘到畫面上。
import { stoneLights } from "./interact_marks.js";
import { PX } from "./ground.js";
import { ZONE_THEMES } from "./zone_packs/index.js";

export function createLighting(rc) {
  const { vfx, juice, transientLights } = rc;

  /** 更新步驟（renderer.update 每幀呼叫一次）：暗場（模擬的 world.flags.darkness，例：礦潮穴首領的熄燈獵場）慢慢壓暗、首領倒下就慢慢恢復。 */
  function updateLighting(world) {
    const wantDark = world.flags.darkness && world.entities.some((e) => e.boss && e.alive) ? world.flags.darkness : 0;
    rc.darkness = (rc.darkness ?? 0) + (wantDark - (rc.darkness ?? 0)) * 0.05;
  }

  /** 畫光照圖（只讀畫面狀態）。暗場：環境光壓暗，只剩英雄身邊的光。 */
  function drawLighting(lctx, world, c) {
    // 暮色環境光（0.5 = 原色）
    const boss = world.room.type === "boss";
    lctx.globalCompositeOperation = "source-over";
    const ink = world.room.theme === "ink"; // 靛痕庭：偏冷的靛紫環境光
    const zt = ZONE_THEMES[world.room.theme]; // 區域包主題的環境光
    lctx.fillStyle = zt?.ambient ? (boss ? zt.ambientBoss ?? zt.ambient : zt.ambient) : ink ? (boss ? "rgb(56,50,82)" : "rgb(62,62,98)") : boss ? "rgb(58,56,72)" : "rgb(66,74,92)";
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
    const h = world.hero;
    lightAt(h.x, h.y - 0.5, 6.5, [1, 0.85, 0.65], 0.42);
    if (rc.darkness > 0.01) lightAt(h.x, h.y - 0.3, 4.2, [0.9, 0.85, 0.75], 0.5 * rc.darkness); // 暗場時英雄身邊的光圈
    for (const p of rc.props) {
      if (p.kind === "campfire") lightAt(p.x, p.y, 10 + Math.sin(t * 11) * 0.4 + Math.sin(t * 7.3) * 0.3, [1, 0.55, 0.28], 0.6);
      if (p.kind === "brazier") lightAt(p.x, p.y - 0.5, 6 + Math.sin(t * 9 + p.x) * 0.3, [1, 0.55, 0.25], 0.85);
      if (p.kind === "shrine") lightAt(p.x, p.y, 5, [0.45, 0.85, 1], 0.6 + 0.2 * Math.sin(t * 2));
    }
    for (const e of world.entities) {
      if (!e.alive) continue;
      if (e.type === "projectile") lightAt(e.x, e.y, e.style === "bossBolt" ? 2.6 : 1.8, e.style === "spit" ? [0.6, 1, 0.3] : e.style === "blade" ? [0.6, 0.95, 1] : [1, 0.6, 0.3], 0.7);
      if (e.type === "enemy" && e.boss) lightAt(e.x, e.y - 2, 6, [1, 0.6, 0.3], e.ai.phase2 ? 0.7 : 0.45);
      if (e.type === "enemy" && e.contentId === "enemy.mossbladder") lightAt(e.x, e.y - 0.8, 2.2, [0.6, 1, 0.3], 0.35);
    }
    if (world.flags.altarReady) {
      const a = world.loot.shrine ?? world.room.altar;
      lightAt(a.x, a.y - 0.5, 5.5, world.loot.shrine?.type === "skill" ? [1, 0.82, 0.45] : [0.4, 1, 0.9], 0.75);
    }
    for (const e of world.entities) if (e.type === "pickup" && e.alive) lightAt(e.x, e.y - 0.4, 1.6, [1, 0.35, 0.35], 0.6);
    for (const p of world.loot.props ?? []) if (!p.used) lightAt(p.x, p.y - 0.8, 3, p.kind === "well" ? [0.5, 0.85, 1] : [0.55, 1, 0.65], 0.7);
    stoneLights(world, lightAt, juice.time); // 夢塵石、金礦石
    for (const t of world.burningTrees ?? []) lightAt(t.x, t.y - 0.5, 4, [1, 0.55, 0.25], 0.9);
    if (world.loot.merchant) lightAt(world.loot.merchant.x + 0.5, world.loot.merchant.y - 0.6, 4, [1, 0.72, 0.4], 0.9);
    for (const item of world.loot.items) lightAt(item.x, item.y - 0.5, 2.2, item.kind === "skill" ? [1, 0.85, 0.55] : [0.55, 0.9, 1], 0.5);
    const exitAt = world.room.exitAt ?? { x: world.room.w / 2, y: 0 }; // 原版房間：出口在規格的傳送門位置
    if (world.flags.exitOpen) lightAt(exitAt.x, exitAt.y, 5, [0.4, 1, 0.9], 0.7);
    if (world.flags.sealed && !world.room.grid) lightAt(world.room.w / 2, world.room.h, 3.5, [1, 0.4, 0.25], 0.6);
    for (const d of world.room.activeSection?.doors ?? []) { // 原版房間：關上的房門發紅光
      const cx = d.corners.reduce((a, p) => a + p[0], 0) / 4, cy = d.corners.reduce((a, p) => a + p[1], 0) / 4;
      lightAt(cx, cy, 4, [1, 0.4, 0.25], 0.55);
    }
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
