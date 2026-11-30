// 暮顎吞誓者專用的小工具：判定包（可指定擊退方向、傷害型別、暈眩）、預測落點、整數亂數、銀行家捨入、施放鎖與「結束才開始算」的冷卻、
// 限時效果（形態、移速、護甲、AP）的到期表、首領自己的可移動物件（陷阱、回復球、落點指示）。
// 呼叫者：zone_special_maw.js（AI）、zone_special_maw_moves.js／zone_special_maw_moves_b.js（招式）。共用的特殊首領工具在 zone_special_kit.js。

import { emit, ticks } from "../world.js";
import { spawnArea } from "../areas.js";
import { applyStatus } from "../statuses.js";
import { enemyDamage, setCooldown } from "../enemies/common.js";
import { rollRange, inRoom, clamp } from "./zone_special_kit.js";

export const hero = (world) => world.hero;
export const face = (e, x, y) => { e.dir = Math.atan2(y - e.y, x - e.x); };
export const circle = (x, y, r) => ({ kind: "circle", x, y, r });
export const arc = (x, y, r, dir, arcDeg) => ({ kind: "arc", x, y, r, dir, halfArc: (arcDeg / 2) * (Math.PI / 180) });
/** 有向矩形：從 (x,y) 沿 dir，中心在前方 offset，長 length、寬 width（規格 Box size W×L＋offset y）。 */
export const box = (x, y, dir, offset, length, width) => ({ kind: "rect", x, y, dir, offset, length, width });
/** 沿方向走 d 格（夾在房間內）。 */
export const along = (world, x, y, dir, d, m = 1.2) => inRoom(world, x + Math.cos(dir) * d, y + Math.sin(dir) * d, m);

/** 規格 Random.Range(int a, int b)：a…b−1。 */
export const intRange = (world, a, b) => Math.min(b - 1, Math.floor(rollRange(world, a, b)));
/** 規格 Random.insideUnitCircle.normalized × len 的方向部分（均勻角度）。 */
export function randomDir(world, len) {
  const a = rollRange(world, 0, Math.PI * 2);
  return { x: Math.cos(a) * len, y: Math.sin(a) * len };
}
/** 規格 Mathf.RoundToInt（.5 取偶數，maw_batch30_reference.mjs roundEven）。 */
export function roundEven(x) {
  const f = Math.floor(x), d = x - f;
  return d < 0.5 ? f : d > 0.5 ? f + 1 : f % 2 === 0 ? f : f + 1;
}

/**
 * 規格 PredictPoint_Simple(強度, 時距)：目標正在移動時往移動方向推 速度×時距×強度；沒在動就是原位。
 * 英雄的移速取 currentMoveMultiplier（含緩速）×基礎移速。
 */
export function predict(world, t, delay, strength = 1) {
  if (!t.moving) return { x: t.x, y: t.y };
  const speed = (t.stats?.moveSpeed ?? 5) * (t.currentMoveMultiplier?.(world) ?? 1);
  const k = speed * delay * strength, a = t.lastMoveDir ?? 0;
  return inRoom(world, t.x + Math.cos(a) * k, t.y + Math.sin(a) * k);
}

/**
 * 判定包（包一層 spawnArea）：o = { shape, delay, coef, stat, type?, element, style, knockback: { dist, time, dir? }, knockup, stun, tag, tags, warn, hitstop, onHit, onResolve }
 * type 預設 AD→物理、AP→魔法；knockback.dir 有給就用固定方向（規格 useDirectionOfCast），否則從判定中心往外。
 */
export function zone(world, e, o) {
  const stat = o.stat ?? "ad";
  return spawnArea(world, {
    source: e, shape: o.shape, delay: Math.max(0, o.delay ?? 0),
    damage: enemyDamage(e, o.coef ?? 0, stat), type: o.type ?? (stat === "ad" ? "physical" : "magic"), element: o.element ?? null,
    style: o.style ?? "boss", tags: { skill: o.tag ?? "maw", ...(o.tags ?? {}) },
    knockback: o.knockback ? { dist: o.knockback.dist, time: o.knockback.time ?? 0.25, dir: o.knockback.dir } : null,
    knockup: o.knockup ?? 0, hitstop: o.hitstop ?? 0.04, warn: o.warn,
    onHit: (w, t, r) => { if (o.stun) applyStatus(w, t, "stun", { duration: o.stun, source: e }); o.onHit?.(w, t, r); },
    onResolve: o.onResolve,
  });
}

// ---------------------------------------------------------------- 施放鎖、冷卻鎖

/** 規格 Channel 只封 Ability|Attack（落星災陣、暗羽過載）：期間不能放技能與普攻，但可以走。 */
export const lockCast = (world, e, seconds) => { e.ai.castLock = Math.max(e.ai.castLock ?? 0, world.enemyClock + ticks(seconds)); };
export const castLocked = (world, e) => world.enemyClock < (e.ai.castLock ?? 0);

/** 規格 lockCooldownUntilKilled：冷卻從施放實例結束才開始算。maxSeconds 是保險（逾時由 preUpdate 自動放開）。 */
export function lockCooldown(world, e, move, maxSeconds) {
  e.cooldowns[move] = Infinity;
  (e.ai.cdLocks ??= {})[move] = { until: world.enemyClock + ticks(maxSeconds) };
}
export function releaseCooldown(world, e, move, seconds = e.moves[move].cooldown) {
  if (e.ai.cdLocks) delete e.ai.cdLocks[move];
  setCooldown(world, e, move, seconds);
}

// ---------------------------------------------------------------- 限時效果（到期由 preUpdate 收回；計時器可能被清掉，所以不用 timer 還原）

/** 換形態（規格 RPC 換原創替身模型）：e.form 給繪製器（pose.form／pose.flags.form），seconds 後自動變回 "maw"。 */
export function setForm(world, e, form, seconds) {
  e.form = form;
  e.drawFlags = { form };
  e.ai.formUntil = world.enemyClock + ticks(seconds);
}
export function resetForm(e) {
  e.form = "maw";
  e.drawFlags = { form: "maw" };
  e.ai.formUntil = Infinity;
}
/** 限時修正：apply 立即執行，seconds 後執行 undo（同 key 的舊效果先收回）。 */
export function timed(world, e, key, seconds, apply, undo) {
  const list = (e.ai.timed ??= []);
  const old = list.findIndex((x) => x.key === key);
  if (old >= 0) { list[old].undo(); list.splice(old, 1); }
  apply();
  list.push({ key, until: world.enemyClock + ticks(seconds), undo });
}
export function tickTimed(world, e) {
  const list = e.ai.timed;
  if (!list?.length) return;
  for (const x of list.slice()) if (world.enemyClock >= x.until) { x.undo(); list.splice(list.indexOf(x), 1); }
}

// ---------------------------------------------------------------- 可移動物件（每 tick 由 preUpdate 推進；done=true 就移除）

export const addThing = (e, thing) => { (e.ai.things ??= []).push(thing); return thing; };
export function stepThings(world, e, dt) {
  const list = e.ai.things;
  if (!list?.length) return;
  for (const t of list.slice()) {
    if (!t.done) t.step(world, dt);
    if (t.done) list.splice(list.indexOf(t), 1);
  }
}

/** 收掉一顆純外觀的投射物（回復球抵達）。 */
export function endProjectileNow(world, p) {
  if (!p?.alive) return;
  p.alive = false;
  emit(world, "projectile.end", { projId: p.id, style: p.style, x: p.x, y: p.y, reason: "hit", team: p.team });
}

export { clamp };
