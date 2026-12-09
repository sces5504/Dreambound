// HD-2D 的螢火蟲與光柱（丁達爾光；issue #61）：場景描述的 ambient——一間房進房算一次的純資料（同一間房每一幀同一個物件，像景物）。
// 產生法是 1.10 的那一份（src/render/ambient.js 的 planAmbient：同一個種子、同一串亂數、區域主題的 motes／rays／rayColor），光池＝ground_plan.js 的陽光光池。
// 動的部分不在這裡：螢火蟲怎麼飄、怎麼閃在著色器裡照 1.10 的公式算（three_ambient.js，每幀只改時間）；光柱的明暗起伏也是。
// 螢火蟲的光（1.10 的 addLights）每幀進光源清單：fireflyLights（lights.js 呼叫）。
// 靈薄獄的裝飾房間關掉螢火蟲與它們的光（1.10 limbo_fx.js 的 decorated：規格 disableOtherEnvParticles；1.10 只關了點、光還留著，這裡一起關，見筆記）。
// 呼叫者：view.js（進房時建、每幀放進描述）、lights.js（螢火蟲的光）。node 裡可以跑。筆記 docs/hd2d/F9_FIREFLIES_SHAFTS.md。

import { planAmbient, fireflyAt } from "../ambient.js";
import { planGround } from "../ground_plan.js";
import { themeOf, BORDER } from "../ground.js";
import { createLimboFx } from "../limbo_fx.js";

const limbo = createLimboFx({ juice: { time: 0 } }); // 只用 decorated（跟舊畫面 renderer.js 同一條規則）

/** 螢火蟲離地多高（單位）：1.10 畫在地上那一點往上 10 像素。 */
export const FIREFLY_LIFT = 10 / 16;

/**
 * 光柱斜上去的方向與長度（頂端離底邊多遠，單位）：照 1.10 在畫面上的斜度（往右上：每往上 150 像素往右 70 像素）——
 * 在 70° 的俯角下，往東北偏北、仰角 50° 斜上去，投到畫面上就是 1.10 的那個角度；長度 12.2 單位＝畫面上往上約 150 像素（假設；跟影子的太陽方向不同，見筆記）。
 * x＝往東、y＝往南（世界 y），up＝高度。
 */
export const RAY_TOP = (() => {
  const elev = (50 * Math.PI) / 180, az = (34 * Math.PI) / 180, L = 12.2; // az：從北往東轉幾度
  return { x: L * Math.cos(elev) * Math.sin(az), y: -L * Math.cos(elev) * Math.cos(az), up: L * Math.sin(elev) };
})();
const r3 = (n) => Math.round(n * 1000) / 1000;

/**
 * 這間房的螢火蟲與光柱。terrain＝景物的地形（scenery.js；螢火蟲浮在地面上方：底下是土坡就跟著抬高，斷崖就照地板高度）；不給＝都在高度 0。
 * 回傳 { key, fireflies: [{ x, y, phase, speed, hue, h }], rise, roomH, rays: [{ x, y, w, phase, alpha }], rayColor, rayTop }。
 */
export function describeAmbient(world, terrain = null) {
  const room = world.room;
  const plan = planAmbient(world, planGround(room, world.roomSeed >>> 0, themeOf(room), { BORDER }));
  const off = limbo.decorated(world);
  const base = (x, y) => (terrain ? Math.max(0, terrain.heightAt(Math.min(Math.max(x, 0), room.w), Math.min(Math.max(y, 0), room.h))) : 0);
  return {
    key: `${world.roomId}|${world.roomSeed >>> 0}|${off ? 1 : 0}`,
    fireflies: off ? [] : plan.fireflies.map((f) => ({ ...f, h: r3(base(f.x, f.y) + FIREFLY_LIFT) })),
    rise: plan.rise, roomH: room.h,
    rays: plan.rays,
    rayColor: plan.zt.rayColor ?? [255, 214, 150],
    rayTop: RAY_TOP,
  };
}

/** 螢火蟲這一刻的光（同 1.10 ambient.js addLights）：亮到 0.5 以上的每一隻 add(x, y, 半徑, [r, g, b] 0–1, 強度)。 */
export function fireflyLights(amb, time, add) {
  if (!amb) return;
  for (const f of amb.fireflies) {
    const { x, y, blink } = fireflyAt(f, time, amb.rise, amb.roomH);
    if (blink > 0.5) add(x, y, 1.3, f.hue.map((v) => v / 255), 0.25 * blink);
  }
}
