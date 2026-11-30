// 空殼巡獵者專用的小工具：形狀、Unity 偏航角換算（Vector3.Angle／AngleAxis 的原樣行為）、LinearSweep 近似、自身預測、
// 規格的難度預測強度曲線、純外觀投射物、命中判定包（擊退可指定方向）。
// 呼叫者：zone_special_obliviax.js（AI）、zone_special_obliviax_moves.js（招式）、zone_special_obliviax_charge.js（幻影攻陣）。
// 通用的特殊首領工具在 zone_special_kit.js；predict／roundEven／intRange／endProjectileNow／zone 沿用暮顎的 zone_special_maw_kit.js（可升級成共用工具，見交接文件）。

import { spawnProjectile } from "../projectiles.js";
import { applyStatus } from "../statuses.js";
import { DEG, rollRange, roll, inRoom, pathable, clamp, insideCircle, resetCooldown } from "./zone_special_kit.js";
import { predict, roundEven, intRange, endProjectileNow, zone, hero, face, circle, arc, box } from "./zone_special_maw_kit.js";

// 沿用的小工具：hero／face／circle／arc（全角度）／box（有向矩形，中心在前方 offset）來自暮顎 kit；insideCircle／resetCooldown 來自特殊首領共用 kit
export { predict, roundEven, intRange, endProjectileNow, hero, face, circle, arc, box, insideCircle, resetCooldown };
export const unit = (dx, dy) => { const l = Math.hypot(dx, dy); return l < 1e-9 ? { x: 0, y: 0 } : { x: dx / l, y: dy / l }; };

// ---------------------------------------------------------------- Unity 偏航角
// 規格 cameraAngle 0：世界 +Z 在畫面上方、+X 在右。本作畫面 y 向下，所以 Unity 偏航 θ（從 +Z 順時針）＝本作角度 θ − 90°。
/** Unity 偏航（度）→ 本作方向角（弧度）。 */
export const yawToDir = (yawDeg) => (yawDeg - 90) * DEG;
/** 本作方向角（弧度）→ Unity 偏航（度，−180..180）。 */
export function dirToYaw(dir) {
  let y = dir / DEG + 90;
  while (y > 180) y -= 360;
  while (y <= -180) y += 360;
  return y;
}
/** 規格 Vector3.Angle(Vector3.forward, v)：沒有正負號（0..180）。 */
export const unsignedYaw = (dir) => Math.abs(dirToYaw(dir));

// ---------------------------------------------------------------- 位置

/** 規格 Dew.GetValidAgentDestination_LinearSweep 的近似：從 from 往 to 每 0.25 格走，停在最後一個可走點（不穿障礙、留在房內）。 */
export function sweepTo(world, from, to, r = 0.5) {
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  const n = Math.max(1, Math.ceil(d / 0.25));
  let last = inRoom(world, from.x, from.y, r + 0.7);
  for (let i = 1; i <= n; i++) {
    const p = { x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n };
    if (!pathable(world, p.x, p.y, r) || p.x < r + 0.7 || p.y < r + 0.7 || p.x > world.room.w - r - 0.7 || p.y > world.room.h - r - 0.7) break;
    last = p;
  }
  return last;
}

/**
 * 規格 PredictPoint_Simple(caster, 1, caster, t)：首領自己 t 秒後的位置（正在走才往面向推）。
 * updateEnemy 在 think 前會清掉 e.moving，所以看 AI 的 act 記下的「上一步有在追」（e.ai.chasedTick）。
 */
export function predictSelf(world, e, t, strength = 1) {
  if (!(world.tick - (e.ai.chasedTick ?? -Infinity) <= 2)) return { x: e.x, y: e.y };
  const k = e.speed * t * strength;
  return { x: e.x + Math.cos(e.dir) * k, y: e.y + Math.sin(e.dir) * k };
}

/** 規格 GameManager.GetPredictionStrength（普通難度曲線；同 src/sim/mirage_skin.js 的表，這裡用世界亂數）。 */
export function predictionStrength(world) {
  const x = roll(world);
  if (world.lucidFx?.madLife) return world.lucidFx.madLife.base + x * world.lucidFx.madLife.random; // 清醒夢「狂命」
  const pts = [[0, 0], [0.33, 0], [0.921, 0.41], [1, 1]];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0); }
  return 1;
}

/** 規格 Random.onUnitSphere.Flattened().normalized：平面上的隨機單位方向（一次亂數）。 */
export function flatDir(world) {
  const a = rollRange(world, 0, Math.PI * 2);
  return { x: Math.cos(a), y: Math.sin(a) };
}

// ---------------------------------------------------------------- 判定與外觀

/** 判定包（包一層暮顎的 zone()：knockback.dir 有給就用固定方向＝規格 useDirectionOfCast）；slow 追加緩速。 */
export function hit(world, e, o) {
  return zone(world, e, {
    ...o, tag: o.tag ?? "obliviax",
    onHit: (w, t, r) => {
      if (o.slow) applyStatus(w, t, "slow", { duration: o.slow.time, amount: o.slow.amount, source: e });
      o.onHit?.(w, t, r);
    },
  });
}

/**
 * 純外觀的投射物（規格 canCollideMidFlight=false：途中不碰撞）：從 from 飛到 to，速度從 v0 線性減到 v1（等減速，假設）。
 * 回傳 { proj, seconds }：seconds＝飛行時間（落地判定用 afterEnemy 接）。
 */
export function visualShot(world, e, from, to, v0, v1, style = "inkBolt") {
  const d = Math.max(0.05, Math.hypot(to.x - from.x, to.y - from.y));
  const accel = -(v0 * v0 - v1 * v1) / (2 * d);
  const seconds = (v0 - v1) / -accel;
  const proj = spawnProjectile(world, {
    source: e, x: from.x, y: from.y, dir: Math.atan2(to.y - from.y, to.x - from.x), speed: v0, maxSpeed: v0, accel, minSpeed: v1, r: 0.25,
    maxDist: d, damage: 0, passWalls: true, pierce: true, style, onHitRaw: () => false,
  });
  return { proj, seconds };
}

/** 數字夾在範圍內。 */
export { clamp, inRoom, rollRange, roll };
