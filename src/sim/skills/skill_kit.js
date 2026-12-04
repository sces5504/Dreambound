// 技能工具箱：所有技能處理器共用的「施放、位移、範圍命中、投射物、特效事件」。
// 規約（docs/CONTENT_RULES.md）：
//   - 傷害係數寫在資料 params.dmg.<名字> = { ad, ap, bonusHp, m, type, element, canCrit, ... }，處理器只拿來用（說明卡也讀同一份）。
//   - 每次命中範圍一律呼叫 strike()；每個投射物一律用 skillProjectile()。兩者都會發 "skill.fx" 事件，
//     顯示層依技能資料的 fx（顏色、風格）畫出同一套等級的特效，所以新技能自動有特效。
// 呼叫者：src/sim/skills/*.js。

import { grantUncollidable } from "../uncollidable.js";
import { emit, ticks, enemiesOf, moveEntity, schedule } from "../world.js";
import { dist2 } from "../geometry.js";
import { shapeHits } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { skillDamage, skillReady } from "./skill_common.js";

export const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);

/** 形狀內的敵人（近到遠）。 */
export const victimsIn = (world, hero, shape) => enemiesOf(world, hero.team).filter((e) => shapeHits(shape, e.x, e.y, e.r))
  .sort((a, b) => dist2(hero.x, hero.y, a.x, a.y) - dist2(hero.x, hero.y, b.x, b.y));

/** 一般的「冷卻好就能用」。 */
export const ready = { canUse: (world, hero, skill) => skillReady(world, skill) };

/** 發一個技能特效事件（phase：cast 起手、strike 範圍命中、charge 蓄力、buff 架式、blink 瞬移…）。 */
export function emitFx(world, skill, phase, data = {}) {
  emit(world, "skill.fx", { skillId: skill.id, phase, ...data });
}

/** 短施放：通道 seconds 後執行 fn，期間可移動（使用者指示：施放不影響移動）。 */
export function cast(world, hero, skill, slot, seconds, kind, fn, extra = {}) {
  hero.action = { kind: "cast", slot, t: 0, duration: Math.max(1, ticks(seconds)), allowMove: true, fire: fn, fired: false, ...extra };
  emit(world, "cast", { heroId: hero.id, skill: kind, x: hero.x, y: hero.y, dir: hero.dir });
  emitFx(world, skill, "cast", { x: hero.x, y: hero.y, dir: hero.dir });
}
export const stepCast = (world, hero) => {
  const a = hero.action;
  a.t++;
  if (!a.fired && a.t >= a.duration) { a.fired = true; a.fire(world); }
  if (a.fired && hero.action === a && a.t >= a.duration + (a.post ?? 0)) hero.action = null;
};

/** 位移：在 seconds 秒內沿 dir 移動 distance，每 tick 呼叫 onTick，結束呼叫 onEnd。invuln＝途中無敵；uncollidable＝途中不可碰撞（src/sim/uncollidable.js）。 */
export function dashAction(world, hero, skill, slot, dir, distance, seconds, { onTick, onEnd, invuln = false, uncollidable = false, ease = easeOutQuad } = {}) {
  const duration = Math.max(1, ticks(seconds));
  hero.action = { kind: "dash", slot, dir, t: 0, duration, distance, prev: 0, ease, onTick, onEnd, allowMove: false };
  hero.dir = dir;
  hero.phasing = true;
  if (invuln) { hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + duration); hero.dodgeInvuln = false; }
  if (uncollidable) grantUncollidable(world, hero, duration); // 不可碰撞（規格 UncollidableEffect，不是無敵）
  emitFx(world, skill, "dash", { x: hero.x, y: hero.y, dir, distance, seconds });
}
export const stepDash = (world, hero) => {
  const a = hero.action;
  a.t++;
  const k = a.ease(Math.min(1, a.t / a.duration));
  const step = (k - a.prev) * a.distance;
  a.prev = k;
  moveEntity(world, hero, Math.cos(a.dir) * step, Math.sin(a.dir) * step);
  a.onTick?.(world);
  if (a.t >= a.duration && hero.action === a) { hero.phasing = false; hero.action = null; a.onEnd?.(world); }
};

const shapeDir = (shape) => shape.dir ?? 0;

/** 記住「架式加成加在哪個英雄物件上」（不可列舉，不會進 JSON）。換裝重建英雄後 state 會帶過去，但加成沒有。 */
export function setOwner(state, hero) {
  Object.defineProperty(state, "ownerRef", { value: hero, writable: true, enumerable: false, configurable: true });
}

/**
 * 英雄的「不可阻擋」（規格 UnstoppableEffect：免疫控場與擊退，不是無敵）。英雄身上所有來源都走下面三個函式，
 * 不要直接寫 hero.unstoppable = true／false——兩個效果重疊時，直接寫會讓先結束的把另一個關掉，或永遠關不掉（2026-12-03 稽核修正）。
 *   限時的（知道幾秒）：grantUnstoppable(world, hero, 秒數)；用 hero.unstoppableUntil 記最晚到期。
 *   持續的（蓄力、架盾、引導，不知道何時結束）：開始 holdUnstoppable(hero, key)、結束 releaseUnstoppable(world, hero, key)；
 *   key＝誰給的（通常是技能 id），記在 hero.unstoppableHolds，各記各的。
 * hero.unstoppable 只是「現在有沒有任何一個來源」的結果，給 statuses.js／combat.js 讀。
 */
export function grantUnstoppable(world, hero, seconds) {
  const s = Math.max(seconds, 1 / 60);
  hero.unstoppableUntil = Math.max(hero.unstoppableUntil ?? 0, world.tick + ticks(s));
  hero.unstoppable = true;
  schedule(world, s, (w) => refreshUnstoppable(w, hero));
}
export function holdUnstoppable(hero, key) {
  (hero.unstoppableHolds ??= {})[key] = true;
  hero.unstoppable = true;
}
export function releaseUnstoppable(world, hero, key) {
  if (hero.unstoppableHolds) delete hero.unstoppableHolds[key];
  refreshUnstoppable(world, hero);
}
function refreshUnstoppable(world, hero) {
  hero.unstoppable = (hero.unstoppableUntil ?? 0) > world.tick || Object.keys(hero.unstoppableHolds ?? {}).length > 0;
}

/**
 * 範圍命中：發 skill.fx（strike），對形狀內敵人造成 dmg（資料裡的規格係數）。
 * opts: { filter(t), each(t) → 額外 dealDamage 欄位, onHit(t, result), fx: 額外特效資料, dir }
 * 回傳命中的目標陣列。
 */
export function strike(world, hero, skill, shape, dmg, opts = {}) {
  emitFx(world, skill, "strike", { shape, ...(opts.fx ?? {}) });
  const victims = victimsIn(world, hero, shape).filter(opts.filter ?? (() => true));
  for (const t of victims) {
    const r = skillDamage(world, hero, skill, t, { effect: 1, dir: opts.dir ?? shapeDir(shape), origin: { x: shape.x, y: shape.y }, ...dmg, ...(opts.each?.(t) ?? {}) });
    opts.onHit?.(t, r);
  }
  return victims;
}

/**
 * 技能投射物：外觀由技能資料的 fx 決定（style "skill"），命中時用 dmg 造成傷害。
 * o: { x, y, dir, speed, r, range, dmg, pierce(數字＝最多命中數；true＝無限), homingId, onlyId(只打這個目標＝規格停用途中碰撞), turnRate, accel, maxSpeed, passWalls, each(t), onHit(t, r) }
 */
export function skillProjectile(world, hero, skill, o) {
  let hits = 0;
  const limit = o.pierce === true ? Infinity : typeof o.pierce === "number" ? o.pierce : 1;
  const p = spawnProjectile(world, {
    source: hero, team: hero.team, x: o.x ?? hero.x, y: o.y ?? hero.y, dir: o.dir,
    speed: o.speed, maxSpeed: o.maxSpeed ?? o.speed, accel: o.accel ?? 0, r: o.r ?? 0.3, maxDist: o.range,
    pierce: limit > 1, passWalls: o.passWalls ?? true, damage: 0, style: "skill", homingId: o.homingId ?? 0, turnRate: o.turnRate ?? 0,
    tags: { slot: skill.slot },
    onAllyHit: o.onAllyHit ?? null, // 多人：碰到隊友時 fn(world, 隊友)（命中友方時治療；src/sim/projectiles.js）
    onHitRaw: (w, t) => {
      if (hits >= limit || (o.onlyId && t.id !== o.onlyId)) return false;
      hits++;
      const r = skillDamage(w, hero, skill, t, { effect: 1, dir: p.dir, origin: { x: p.x, y: p.y }, ...o.dmg, ...(o.each?.(t) ?? {}) });
      o.onHit?.(t, r, hits);
      if (hits >= limit) p.alive = false;
      return true;
    },
  });
  p.skillId = skill.id;
  p.size = o.r ?? 0.3;
  return p;
}
