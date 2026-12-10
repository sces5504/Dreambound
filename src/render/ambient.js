// 環境氛圍（純顯示層）：螢火蟲、穿過樹冠的光柱的資料（1.10 的產生法）。
// 依房間大小與光池位置產生，用顯示層亂數，不影響模擬。呼叫者：hd2d/ambient_desc.js（planAmbient、fireflyAt；issue #61）。
// 1.10 的飄落葉子只有舊畫面畫，G 段（#50）跟舊畫面一起刪了（主題的 falling／fallSpeed／fallCount 現在沒有人讀）。

import { ZONE_THEMES } from "./zone_packs/index.js";
import { createVisualRng } from "./pixel.js";

/**
 * 一間房的螢火蟲與光柱（純資料；1.10 的產生法）。
 * ground＝地面圖（只用 lights：陽光光池 sun）。回傳 { rng, zt, fireflies, rays, rise }。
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
