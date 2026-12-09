// 環境氛圍（純顯示層）：螢火蟲、穿過樹冠的光柱、飄落的葉子。
// 依房間大小與光池位置產生，用顯示層亂數，不影響模擬。呼叫者：renderer.js（createAmbient：舊畫面）、hd2d/ambient_desc.js（planAmbient、fireflyAt：HD-2D 同一份資料，issue #61）。

import { ZONE_THEMES } from "./zone_packs/index.js";
import { createVisualRng } from "./pixel.js";
import { PX } from "./ground.js";

/**
 * 一間房的螢火蟲與光柱（純資料；1.10 的產生法，兩套畫面共用：HD-2D 的 hd2d/ambient_desc.js 也用這一份）。
 * ground＝地面圖（只用 lights：陽光光池 sun）。回傳 { rng（之後飄葉接著用同一串）, zt, fireflies, rays, rise }。
 */
export function planAmbient(world, ground) {
  const rng = createVisualRng((world.roomSeed >>> 0) ^ 0xa11ce);
  const room = world.room;
  // 區域包主題（src/render/zone_packs/）可換：motes＝飄浮光點（色、數量倍率、rise 往上飄的速度＝火星）；
  //   falling＝飄落物色碼（null＝不飄，例：洞窟）、fallSpeed；rays＝光柱（false 關掉）、rayColor
  const zt = ZONE_THEMES[room.theme] ?? {};
  const motes = zt.motes ?? {};
  const boss = room.type === "boss";
  const fireflies = [];
  const count = Math.round(room.w * room.h * (boss ? 0.02 : 0.035) * (motes.density ?? 1));
  const hues = motes.colors ?? [[210, 255, 140], [210, 255, 140], [210, 255, 140], [140, 255, 230]];
  for (let i = 0; i < count; i++) {
    fireflies.push({ x: rng.range(-2, room.w + 2), y: rng.range(-2, room.h + 2), phase: rng.range(0, 100), speed: rng.range(0.2, 0.6), hue: hues[Math.floor(rng.next() * hues.length)] });
  }
  // 光柱：從陽光光池往右上方斜射
  const rays = zt.rays === false ? [] : ground.lights.filter((l) => l.sun).flatMap((l) => {
    const n = boss ? 5 : 3;
    return Array.from({ length: n }, (_, i) => ({ x: l.x + rng.range(-l.r * 0.5, l.r * 0.5), y: l.y + rng.range(-l.r * 0.3, l.r * 0.3), w: rng.range(1.2, 3), phase: rng.range(0, 6), alpha: rng.range(0.05, 0.1) }));
  });
  return { rng, zt, fireflies, rays, rise: motes.rise ?? 0 }; // rise：火星持續往上飄（世界格／秒），飄出房間上緣就從下面重來
}

/** 一隻螢火蟲在 time 秒的位置與亮度 { x, y, blink }（1.10 的算法；HD-2D 的著色器 hd2d/three_ambient.js 照同一份公式）。roomH＝房間高（火星往上飄的循環）。 */
export function fireflyAt(f, time, rise, roomH) {
  const t = time * f.speed + f.phase;
  const up = rise ? ((time * rise * f.speed * 2 + f.phase * 7) % (roomH + 6)) : 0;
  return {
    x: f.x + Math.sin(t * 1.3) * 1.2 + Math.sin(t * 0.37) * 2,
    y: (rise ? roomH + 3 - up : f.y) + Math.cos(t * 0.9) * 0.8 + Math.sin(t * 0.21) * 1.5,
    blink: Math.max(0, Math.sin(t * 2.1 + f.phase)),
  };
}

export function createAmbient(world, ground) {
  const { rng, zt, fireflies, rays, rise } = planAmbient(world, ground);
  const room = world.room;
  const leaves = [];
  const fireflyAtNow = (f, time) => fireflyAt(f, time, rise, room.h);

  return {
    fireflies, rays, rise, // 純資料（測試對照 HD-2D 用）
    update(dt, cam, W, H) {
      const fall = zt.falling === undefined ? ["#c58d4a", "#d9a65f", "#a5733f", "#8fae5a"] : zt.falling;
      const fs = zt.fallSpeed ?? 1;
      if (fall && leaves.length < (zt.fallCount ?? 14) && rng.next() < dt * 2.2 * fs) {
        leaves.push({ x: (cam.x + rng.range(0, W)) / PX, y: (cam.y - 10) / PX, vx: rng.range(-0.8, -0.2), vy: rng.range(0.9, 1.6) * fs, phase: rng.range(0, 6), life: 0, color: rng.pick(fall) });
      }
      for (let i = leaves.length - 1; i >= 0; i--) {
        const l = leaves[i];
        l.life += dt;
        l.x += (l.vx + Math.sin(l.life * 2.5 + l.phase) * 0.9) * dt;
        l.y += l.vy * dt;
        if (l.life > 14 || l.y * PX > cam.y + H + 20) leaves.splice(i, 1);
      }
    },

    /** 光柱（emissive 加亮）與飄葉（scene）。在樹冠之後畫。 */
    drawTop(ctx, em, cam, time) {
      em.save();
      for (const r of rays) {
        const x = r.x * PX - cam.x, y = r.y * PX - cam.y;
        const a = r.alpha * (0.7 + 0.3 * Math.sin(time * 0.6 + r.phase));
        const g = em.createLinearGradient(x, y, x + 70, y - 150);
        const rcol = zt.rayColor ?? [255, 214, 150];
        g.addColorStop(0, `rgba(${rcol[0]},${rcol[1]},${rcol[2]},${a})`);
        g.addColorStop(1, `rgba(${rcol[0]},${rcol[1]},${rcol[2]},0)`);
        em.fillStyle = g;
        em.beginPath();
        em.moveTo(x - r.w * PX * 0.5, y);
        em.lineTo(x + r.w * PX * 0.5, y);
        em.lineTo(x + r.w * PX * 0.9 + 70, y - 150);
        em.lineTo(x - r.w * PX * 0.1 + 70, y - 150);
        em.closePath();
        em.fill();
      }
      em.restore();
      for (const l of leaves) {
        const x = Math.round(l.x * PX - cam.x), y = Math.round(l.y * PX - cam.y);
        ctx.fillStyle = l.color;
        const flip = Math.sin(l.life * 5 + l.phase) > 0;
        ctx.fillRect(x, y, flip ? 2 : 1, flip ? 1 : 2);
      }
    },

    /** 螢火蟲：發光點（emissive）。 */
    drawFireflies(em, cam, time) {
      for (const f of fireflies) {
        const { x, y, blink } = fireflyAtNow(f, time);
        if (blink < 0.05) continue;
        const sx = Math.round(x * PX - cam.x), sy = Math.round(y * PX - cam.y - 10);
        em.fillStyle = `rgba(${f.hue[0]},${f.hue[1]},${f.hue[2]},${0.9 * blink})`;
        em.fillRect(sx, sy, 1, 1);
        if (blink > 0.7) { em.fillStyle = `rgba(${f.hue[0]},${f.hue[1]},${f.hue[2]},${0.3 * blink})`; em.fillRect(sx - 1, sy, 3, 1); em.fillRect(sx, sy - 1, 1, 3); }
      }
    },

    /** 螢火蟲照亮周圍（光照圖）。 */
    addLights(time, lightAt) {
      for (const f of fireflies) {
        const { x, y, blink } = fireflyAtNow(f, time);
        if (blink > 0.5) lightAt(x, y, 1.3, f.hue.map((v) => v / 255), 0.25 * blink);
      }
    },
  };
}
