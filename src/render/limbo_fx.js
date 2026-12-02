// 靈薄獄的畫面（只讀模擬 world.limbo／e.limboBoss，src/sim/limbo.js）：
//   房間裝飾（規格 RoomMod_Limbo_Decorator：首領房以外的每個房間在外圍放裝飾、關掉其他環境粒子；官方覆寫 depthOverride 6＝每一層都用最完整的一套）
//     → 可走區域外圍散落暗紅色的結晶碎片（密度＝規格 outerDecorations.decoDensity 0.1），螢火蟲不畫；
//   首領裝飾（規格 Se_LimboBossDecorator：首領與小頭目身上一直播的 fxLoop）→ 腳下暗紅旋轉環＋往上飄的紅色餘燼。
// 純畫面：位置用自己的亂數（房間種子衍生的顯示用 LCG），不碰模擬亂數。呼叫者：renderer.js（rc.limboFx）、draw_world.js drawEnemy。

import { PX } from "./ground.js";

const DENSITY = 0.1; // 規格 RoomMod_Limbo_Decorator outerDecorations.decoDensity
const MAX_SHARDS = 160;
const lcg = (seed) => { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };

export function createLimboFx(rc) {
  const { juice } = rc;
  const cache = new WeakMap(); // world → 碎片清單

  /** 這個房間有沒有靈薄獄裝飾（規格：ExitBoss 節點不加）。 */
  const decorated = (world) => !!world?.limbo && world.nodeType !== "boss";

  /** 外圍碎片：原版房間＝不可走、但貼著可走格的格子；手做矩形房間＝邊界外 0.5–1.8 格。 */
  function shards(world) {
    if (!decorated(world)) return [];
    let list = cache.get(world);
    if (list) return list;
    const rnd = lcg(world.roomSeed ^ 0x51a7b0);
    const cand = [];
    const g = world.room.grid;
    if (g) {
      for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
        const i = r * g.cols + c;
        if (g.walk[i]) continue;
        let near = false;
        for (let dr = -1; dr <= 1 && !near; dr++) for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr, cc = c + dc;
          if (rr >= 0 && cc >= 0 && rr < g.rows && cc < g.cols && g.walk[rr * g.cols + cc]) { near = true; break; }
        }
        if (near) cand.push({ x: (c + 0.5) * g.cell, y: (r + 0.5) * g.cell });
      }
    } else {
      const { w, h } = world.room;
      for (let x = 0; x <= w; x += 0.7) { cand.push({ x, y: -0.5 - rnd() * 1.3 }); cand.push({ x, y: h + 0.5 + rnd() * 1.3 }); }
      for (let y = 0; y <= h; y += 0.7) { cand.push({ x: -0.5 - rnd() * 1.3, y }); cand.push({ x: w + 0.5 + rnd() * 1.3, y }); }
    }
    list = [];
    for (const p of cand) {
      if (rnd() >= DENSITY * 2.5 || list.length >= MAX_SHARDS) continue; // 本作的格子比規格的道具節點密：×2.5 讓外圍看得出來（畫面調整）
      list.push({ x: p.x + (rnd() - 0.5) * 0.6, y: p.y + (rnd() - 0.5) * 0.6, size: 0.8 + rnd() * 0.4, lean: (rnd() - 0.5) * 0.6, phase: rnd() * 6.28, kind: rnd() < 0.3 ? 1 : 0 });
    }
    cache.set(world, list);
    return list;
  }

  /** 一片結晶：暗紅身體（場景層）＋亮紅尖端（加光層）。 */
  function drawShard(ctx, em, d, c) {
    const x = Math.round(d.x * PX - c.x), y = Math.round(d.y * PX - c.y);
    const hgt = Math.round((d.kind ? 9 : 13) * d.size), wid = Math.round((d.kind ? 5 : 4) * d.size);
    const tip = x + Math.round(d.lean * hgt);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath(); ctx.ellipse(x, y + 1, wid + 2, 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2a0d10";
    ctx.beginPath(); ctx.moveTo(x - wid, y); ctx.lineTo(tip, y - hgt); ctx.lineTo(x + wid, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#5e1a1e";
    ctx.beginPath(); ctx.moveTo(x - 1, y); ctx.lineTo(tip, y - hgt); ctx.lineTo(x + wid, y); ctx.closePath(); ctx.fill();
    const pulse = 0.45 + 0.35 * Math.sin(juice.time * 1.7 + d.phase);
    em.fillStyle = `rgba(255,80,70,${pulse})`;
    em.fillRect(tip - 1, y - hgt, 2, 3);
    em.fillStyle = `rgba(240,60,60,${0.12 * pulse})`;
    em.beginPath(); em.ellipse(x, y - 2, wid + 4, 4, 0, 0, Math.PI * 2); em.fill();
  }

  /** 首領／小頭目：腳下暗紅旋轉環（虛線）＋三顆往上飄的餘燼。 */
  function drawBossAura(ctx, em, e, x, y, s, scaleUp) {
    const t = juice.time, rx = e.r * PX * 1.9, ry = e.r * PX * 0.85;
    ctx.fillStyle = "rgba(60,0,8,0.35)"; // 腳下暗紅陰影（場景層）
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    em.strokeStyle = `rgba(255,70,60,${0.6 + 0.25 * Math.sin(t * 3 + e.id)})`;
    em.lineWidth = 1;
    em.setLineDash([4, 3]);
    em.lineDashOffset = -t * 12;
    em.beginPath(); em.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); em.stroke();
    em.setLineDash([]); em.lineDashOffset = 0;
    const top = (s?.top ?? 16) * scaleUp;
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.45 + i / 3 + e.id * 0.137) % 1;
      const px = x + Math.sin((k + i) * 6.28) * rx * 0.7, py = y - k * (top + 10);
      em.fillStyle = `rgba(255,90,70,${0.75 * (1 - k)})`;
      em.fillRect(Math.round(px), Math.round(py), 1, 2);
    }
  }

  return { decorated, shards, drawShard, drawBossAura };
}
