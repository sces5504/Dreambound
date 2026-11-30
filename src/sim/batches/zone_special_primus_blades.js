// 三誓斷界者拋離的武器（規格 portable/OATH_DROPPED_GREAT_BLADE.md、OATH_DROPPED_TWIN_BLADES.md，數值 content params.droppedBlades）：
//   轉階時手上還是巨刃 → 拋出一把巨刃；真正死亡時拿著雙刃 → 一左一右拋出兩把短刃（間隔 0.2 秒）。
//   兩者都是共用 Point 投射物：初速＝平面距離 ÷ 1.5、途中不碰任何人、不因地形消散、飛完銷毀、沒有傷害（和「斷域墜刃」攻擊無關）。
//   畫面讀投射物的 style（trioathGreatBlade／trioathTwinBlade）與 p.arc（垂直偏移曲線），見 src/render/zone_packs/zone_special_primus.js。
// 呼叫者：zone_special_primus_phase.js（轉階）、zone_special_primus_ending.js（死亡）。

import { schedule } from "../world.js";
import { dist, angleTo } from "../geometry.js";
import { spawnProjectile } from "../projectiles.js";
import { insideCircle, rollRange, pathable } from "./zone_special_kit.js";
import { sliceAt } from "./zone_special_primus_arena.js";

/** 可走的地面（規格導航網格的近似）：房間內、沒有障礙、不在已碎的片塊上。 */
const walkable = (world, x, y) => pathable(world, x, y, 0.3) && !sliceAt(world, x, y)?.broken;

/** 規格 LinearSweep：從 (x0,y0) 往 (x1,y1) 走，停在最後一個可走的點（每 0.2 格檢查一次）。 */
export function linearSweep(world, x0, y0, x1, y1) {
  const d = dist(x0, y0, x1, y1), n = Math.max(1, Math.ceil(d / 0.2));
  let last = { x: x0, y: y0 };
  for (let i = 1; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    if (!walkable(world, x, y)) break;
    last = { x, y };
  }
  return last;
}

/** 拋出一把（Point 模式、Base 起點）：從首領當下位置飛向落點，初速＝平面距離 ÷ 1.5（目標速 5、加速度 0 ⇒ 維持初速）。 */
function launch(world, e, land, style) {
  const B = e.params.droppedBlades;
  const d = dist(e.x, e.y, land.x, land.y);
  const p = spawnProjectile(world, {
    source: e, x: e.x, y: e.y, dir: angleTo(e.x, e.y, land.x, land.y), speed: d / B.flight, maxDist: d, r: B.radius,
    pierce: true, passWalls: true, onHitRaw: () => false, style, // 途中不碰撞、不派傷
  });
  p.arc = B.curve; // 垂直偏移 0→6→0，不隨長度縮放（只有畫面用）
  p.land = { x: land.x, y: land.y };
  return p;
}

/** 巨刃拋離：Random.insideUnitCircle.normalized×7 做線性掃掠，最多 10 次；平面距離嚴格 > 5 才提早接受，否則用最後一次的結果。 */
export function throwGreatBlade(world, e) {
  const G = e.params.droppedBlades.great;
  let land = { x: e.x, y: e.y };
  for (let i = 0; i < G.tries; i++) {
    const o = insideCircle(world, 1), len = Math.hypot(o.x, o.y);
    const nx = len > 0 ? o.x / len : 0, ny = len > 0 ? o.y / len : 0; // Vector3.normalized：零向量維持零
    land = linearSweep(world, e.x, e.y, e.x + nx * G.distance, e.y + ny * G.distance);
    if (dist(e.x, e.y, land.x, land.y) > G.minDistance) break;
  }
  return launch(world, e, land, "trioathGreatBlade");
}

/**
 * 雙刃拋離（死亡協程）：左右固定順序；每把 landPos 先設為首領位置，最多 10 輪 j=0..9：先檢查平面距離 > 4 就停，
 * 否則以「首領位置＋世界偏移＋隨機平面方向×j×0.5」做線性掃掠（j=0 擾動為零但照樣擲骰）。每把建立後等 0.2 秒（含第二把）。
 * 獎勵與結局不等它（回傳值只給測試）。
 */
export function throwTwinBlades(world, e) {
  const T = e.params.droppedBlades.twin;
  const thrown = [];
  const one = (k) => {
    const [ox, oy] = T.offsets[k];
    let land = { x: e.x, y: e.y };
    for (let j = 0; j < T.tries; j++) {
      if (dist(e.x, e.y, land.x, land.y) > T.minDistance) break;
      const a = rollRange(world, 0, Math.PI * 2); // Random.onUnitSphere.Flattened().normalized：隨機平面方向
      land = linearSweep(world, e.x, e.y, e.x + ox + Math.cos(a) * j * T.step, e.y + oy + Math.sin(a) * j * T.step);
    }
    thrown.push(launch(world, e, land, "trioathTwinBlade"));
    if (k + 1 < T.offsets.length) schedule(world, T.gap, () => one(k + 1));
  };
  one(0);
  return thrown;
}
