// 晝蝕雙相者的共用工具：序列（規格的協程：等秒數／等條件）、驅動器（每 tick 推進序列、位移、狀態、可移動判定，不受 AI 暫停影響）、
//   傷害判定（可指定傷害類型）、淨焰／流血／技能封鎖（英雄身上的狀態）、護甲加成、預測點、規格的方位（yaw）與隨機取點。
// 呼叫者：zone_special_polaris.js（AI、轉形）、zone_special_polaris_holy.js、zone_special_polaris_monster.js。交接見 docs/zones/special_polaris.md。

import { emit, ticks, moveEntity, schedule, enemiesOf } from "../world.js";
import { dist, angleTo } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { spawnArea, shapeHits } from "../areas.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { heroById } from "../heroes.js";
import { enemyDamage } from "../enemies/common.js";
import { DEG, clamp, lerp, roll, rollRange, arenaOf, inRoom, pathable, warnArea, afterEnemy, shieldOf, stepMovers } from "./zone_special_kit.js";

export { DEG, clamp, lerp, roll, rollRange, arenaOf, inRoom, pathable, warnArea, afterEnemy, shieldOf };

const ACTIVE = ["q", "w", "e", "r"];
export const hero = (world) => world.hero;
export const now = (world) => world.enemyClock;
export const frac = (e) => e.hp / e.maxHp;
/** 規格 Holy_CanCastPhase2Abilities：護盾嚴格 < 0.0001。 */
export const shieldBroken = (e) => shieldOf(e) < 0.0001;
/** 規格難度的特殊技能倍率（difficulty.specialSkillChanceMultiplier）。 */
export const specialMult = (world) => world.encounter?.scale?.specialSkill ?? 0.25;

/** 規格 Quaternion.Euler(0, yaw, 0) × forward：Unity 世界前方（z）＝畫面上方 → 本作角度 −90°＋yaw。 */
export const yawDir = (deg) => (deg - 90) * DEG;
/** 面向鏡頭（規格 cameraAngle＋180：相機角 0 → 朝畫面下方）。 */
export const CAMERA_FACE = Math.PI / 2;
export const vec = (a, len = 1) => ({ x: Math.cos(a) * len, y: Math.sin(a) * len });

/** 規格 Random.onUnitSphere.Flattened() × mag：球面均勻取點、丟掉高度（長度 0..mag）。 */
export function onSphereFlat(world, mag) {
  const y = nextFloat(world.rng) * 2 - 1, phi = nextFloat(world.rng) * Math.PI * 2, k = Math.sqrt(1 - y * y) * mag;
  return { x: Math.cos(phi) * k, y: Math.sin(phi) * k };
}
/** 規格 Random.insideUnitSphere.Flattened() × mag（拒絕取樣）。 */
export function inSphereFlat(world, mag) {
  for (let i = 0; i < 32; i++) {
    const x = nextFloat(world.rng) * 2 - 1, y = nextFloat(world.rng) * 2 - 1, z = nextFloat(world.rng) * 2 - 1;
    if (x * x + y * y + z * z <= 1) return { x: x * mag, y: z * mag };
  }
  return { x: 0, y: 0 };
}
/** 規格 DewMath.RandomRoundToInt：floor＋(亂數 < 小數部分)；整數也會耗一次亂數。 */
export function randomRound(world, v) {
  const f = Math.floor(v);
  return f + (nextFloat(world.rng) < v - f ? 1 : 0);
}
/** 規格 array.Shuffle（Fisher–Yates）。 */
export function shuffle(world, list) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(nextFloat(world.rng) * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
/** 規格 GameManager.GetPredictionStrength（普通難度曲線，同 zone_special_light_moves.js）。 */
export function predictionStrength(world) {
  const x = nextFloat(world.rng);
  if (world.lucidFx?.madLife) return world.lucidFx.madLife.base + x * world.lucidFx.madLife.random; // 清醒夢「狂命」
  const pts = [[0, 0], [0.33, 0], [0.921, 0.41], [1, 1]];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0); }
  return 1;
}
/** 規格 PredictPoint（簡化）：英雄移動中就往移動方向推 移速×時距×強度。 */
export function predictPoint(world, t, delay, strength) {
  if (!t || t.type !== "hero" || !t.moving) return { x: t?.x ?? 0, y: t?.y ?? 0 };
  const k = (t.stats?.moveSpeed ?? 5) * (t.currentMoveMultiplier?.(world) ?? 1) * delay * strength, a = t.lastMoveDir ?? 0;
  return { x: t.x + Math.cos(a) * k, y: t.y + Math.sin(a) * k };
}
/** 規格 LinearSweep 的近似：從 from 往 to 走，停在房間內最後一個可走的點。 */
export function sweep(world, from, to, steps = 16) {
  let last = inRoom(world, from.x, from.y);
  for (let i = 1; i <= steps; i++) {
    const p = { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps };
    if (!pathable(world, p.x, p.y)) break;
    last = p;
  }
  return last;
}

/**
 * 傷害判定（包 spawnArea）：o = { shape, delay, coef, stat, type, element, style, knockback:{dist,time,dir?}, knockup, stun, tag, hitstop, follow, warn, onHit, onResolve }
 * 與 zone_special_kit.strike 相同，但可以指定傷害類型（規格 Physical 招式卻用 AP 係數的情況）。
 */
export function hit(world, e, o) {
  const kb = o.knockback ? { dist: o.knockback.dist, time: o.knockback.time ?? 0.25, dir: o.knockback.dir } : null;
  return spawnArea(world, {
    source: e, shape: o.shape, delay: Math.max(0, o.delay ?? 0), damage: enemyDamage(e, o.coef ?? 0, o.stat ?? "ap"), type: o.type ?? "magic", element: o.element ?? null,
    style: o.style ?? "boss", tags: { skill: o.tag ?? "polaris" }, knockback: kb, knockup: o.knockup ?? 0, hitstop: o.hitstop ?? 0.04, follow: !!o.follow, warn: o.warn,
    onHit: (w, t, r) => { if (o.stun) applyStatus(w, t, "stun", { duration: o.stun, source: e }); o.onHit?.(w, t, r); },
    onResolve: o.onResolve,
  });
}
/** 立即對一個目標造成傷害（掃掠、持續區域用）。 */
export function hitNow(world, e, t, o) {
  return dealDamage(world, {
    source: e, target: t, base: enemyDamage(e, o.coef, o.stat ?? "ap"), type: o.type ?? "magic", element: o.element ?? null, tags: { skill: o.tag ?? "polaris", ...(o.tags ?? {}) },
    origin: o.origin ?? { x: e.x, y: e.y }, knockback: o.knockback ?? null, knockup: o.knockup ?? 0, hitstop: o.hitstop ?? 0.03, dir: o.dir,
  });
}
export const circle = (x, y, r) => ({ kind: "circle", x, y, r });
export const arc = (x, y, r, dir, halfArc) => ({ kind: "arc", x, y, r, dir, halfArc });
export const rect = (x, y, dir, length, width, offset = 0) => ({ kind: "rect", x, y, dir, length, width, offset });

// ================================================================ 序列（協程）

/**
 * 啟動一段序列（規格的 Coroutine／SI 序列）：gen 是 generator，yield 數字＝等幾秒（敵方時鐘；0 或負數＝等到下一 tick，規格 SI 零等待也先 yield），
 * yield { while: (w) => bool }＝條件成立時一直等（規格 WaitWhile）。驅動器每 tick 推進。tag 給取消用。
 */
export function runSeq(world, e, gen, tag = "seq") {
  const s = { it: gen, at: 0, cond: null, tag, done: false };
  (e.ai.seqs ??= []).push(s);
  stepSeq(world, s);
  return s;
}
function stepSeq(world, s) {
  for (let guard = 0; guard < 200 && !s.done; guard++) {
    if (s.cond) { if (s.cond(world)) return; s.cond = null; }
    if (now(world) < s.at) return;
    const r = s.it.next();
    if (r.done) { s.done = true; return; }
    const v = r.value;
    if (v && typeof v === "object" && v.while) { s.cond = v.while; continue; }
    s.at = now(world) + Math.max(1, (typeof v === "number" ? v : 0) * 60);
  }
}
/** 取消序列（tag 不給＝全部）。 */
export function cancelSeqs(e, tag = null) {
  for (const s of e.ai.seqs ?? []) if (!tag || s.tag === tag) s.done = true;
}

// ================================================================ 位移（驅動器推進；不佔用 AI 動作）

/** 讓 e 在 seconds 秒內依緩動移到 (x, y)（規格 DispByDestination；撞牆停住）。onEnd 可選。回傳位移資料。 */
export function displaceTo(world, e, x, y, seconds, ease, { hide = false, onEnd = null, onStep = null } = {}) {
  const d = { sx: e.x, sy: e.y, tx: x, ty: y, t: 0, seconds: Math.max(1 / 60, seconds), ease, hide, onEnd, onStep };
  if (e.ai.disp?.hide) e.hidden = false;
  e.ai.disp = d;
  if (hide) e.hidden = true; // 晝隙位移：隱藏模型（仍可被打，規格沒有給無敵／不可選取）
  e.phasing = true;
  return d;
}
export const displacing = (e) => !!e.ai.disp;
export function stopDisplace(e) {
  if (e.ai.disp?.hide) e.hidden = false;
  e.ai.disp = null;
  e.phasing = !!e.ai.uncollidable;
}
function stepDisplace(world, e, dt) {
  const d = e.ai.disp;
  if (!d) return;
  d.t += dt;
  const k = d.ease(Math.min(1, d.t / d.seconds));
  moveEntity(world, e, d.sx + (d.tx - d.sx) * k - e.x, d.sy + (d.ty - d.sy) * k - e.y);
  d.onStep?.(world, e, d);
  if (d.t >= d.seconds) { stopDisplace(e); d.onEnd?.(world, e); }
}

// ================================================================ 護甲加成（規格 ArmorBoost：定長、各自到期）

export function addArmor(world, e, amount, seconds) {
  (e.ai.armor ??= []).push({ amount, until: world.tick + ticks(seconds) });
  e.armor = (e.armor ?? 0) + amount; // 加減而不是重算：不覆蓋其他來源（例：英雄的破甲）
}
function expireArmor(world, e) {
  const list = e.ai.armor ?? [];
  if (!list.length) return;
  for (const a of list) if (a.until <= world.tick) e.armor -= a.amount;
  e.ai.armor = list.filter((a) => a.until > world.tick);
}

// ================================================================ 英雄身上的狀態：淨焰、流血、技能封鎖

/** 淨焰（Se CleansingFlame）：已有就只刷新時間；沒有就建立（受治療、護盾 ×(1−0.5)）。只在命中成功後呼叫（傷害免疫者打不到，等同規格的免疫篩選）。 */
export function applyFlame(world, e, t) {
  if (!t?.alive) return;
  const F = e.params.moves.flame;
  const book = (e.ai.flames ??= {});
  const cur = book[t.id];
  if (cur) { cur.until = world.tick + ticks(F.duration); if (t.statuses?.polarisFlame) t.statuses.polarisFlame.until = cur.until; return; }
  const k1 = 1 - clamp(F.healReduction, 0, 1), k2 = 1 - clamp(F.shieldReduction, 0, 1);
  t.healAmp = (t.healAmp ?? 1) * k1;
  t.shieldAmp = (t.shieldAmp ?? 1) * k2;
  book[t.id] = { target: t, until: world.tick + ticks(F.duration), last: world.tick, k1, k2 };
  if (t.statuses) { t.statuses.polarisFlame = { until: world.tick + ticks(F.duration), amount: 0, dps: 0 }; emit(world, "status", { targetId: t.id, status: "polarisFlame", on: true }); }
}
function removeFlame(world, e, id) {
  const f = e.ai.flames?.[id];
  if (!f) return;
  delete e.ai.flames[id];
  const t = f.target;
  t.healAmp = (t.healAmp ?? 1) / f.k1;
  t.shieldAmp = (t.shieldAmp ?? 1) / f.k2;
  if (Math.abs(t.healAmp - 1) < 1e-9) t.healAmp = 1;
  if (Math.abs(t.shieldAmp - 1) < 1e-9) t.shieldAmp = 1;
  if (t.statuses?.polarisFlame) { delete t.statuses.polarisFlame; emit(world, "status", { targetId: t.id, status: "polarisFlame", on: false }); }
}
export function clearFlames(world, e) { for (const id of Object.keys(e.ai.flames ?? {})) removeFlame(world, e, id); }
function tickFlames(world, e) {
  const F = e.params.moves.flame, step = ticks(F.interval);
  for (const [id, f] of Object.entries(e.ai.flames ?? {})) {
    const t = f.target;
    if (!t.alive || world.tick >= f.until) { removeFlame(world, e, id); continue; }
    if (world.tick - f.last >= step) {
      f.last += step; // 規格：lastTick += interval（不是設成現在），一次只跳一下
      const amount = F.maxHp * t.maxHp + F.currentHp * Math.max(0, t.hp) + F.shield * shieldOf(t);
      dealDamage(world, { source: e, target: t, base: amount, type: "magic", tags: { skill: "polarisFlame", dot: true, statusTick: true, polarisNoAdapt: true }, procs: false });
    }
  }
}

/** 流血（Se_MiniBoss_BloodThorn_Bleeding）：建立時記 最大生命×比例÷次數，每 interval 秒一次純傷害，共 count 次（假設：計時結束前的最後一跳也算）。 */
export function applyBleed(world, e, t, ratio, count, interval) {
  if (!t?.alive) return;
  (e.ai.bleeds ??= {})[t.id] = { target: t, perTick: (t.maxHp * ratio) / count, left: count, next: world.tick + ticks(interval), gap: ticks(interval) };
  emit(world, "status", { targetId: t.id, status: "bleed", on: true });
}
function tickBleeds(world, e) {
  for (const [id, b] of Object.entries(e.ai.bleeds ?? {})) {
    if (!b.target.alive || b.left <= 0) { delete e.ai.bleeds[id]; emit(world, "status", { targetId: b.target.id, status: "bleed", on: false }); continue; }
    if (world.tick < b.next) continue;
    b.next += b.gap; b.left--;
    dealDamage(world, { source: e, target: b.target, base: b.perTick, type: "true", tags: { skill: "polarisBleed", dot: true, statusTick: true, polarisNoAdapt: true }, procs: false });
    if (b.left <= 0) { delete e.ai.bleeds[id]; emit(world, "status", { targetId: b.target.id, status: "bleed", on: false }); }
  }
}

/** 封鎖英雄的技能槽（全域咆哮、拆解彈）：鎖住期間把該槽的冷卻撐到 until（驅動器每 tick 維持，充能補滿也不會提早解開）。 */
export function lockSlot(world, e, slot, seconds, reason = "lock", h = hero(world)) { // h＝被鎖的那位英雄（咆哮範圍裡的每一位、被拆解彈打到的那位；沒給＝首領瞄準的那位）
  const skill = h?.skills?.[slot];
  if (!skill) return null;
  const lock = { slot, heroId: h.id, until: world.tick + ticks(seconds), reason, orig: skill.cooldownUntil ?? 0 };
  (e.ai.locks ??= []).push(lock);
  skill.cooldownUntil = Math.max(skill.cooldownUntil ?? 0, lock.until);
  return lock;
}
/** 這個鎖鎖的是哪位英雄（記 id：換配裝會重建英雄物件）。 */
const lockedHero = (world, lock) => heroById(world, lock.heroId) ?? hero(world);
export function unlockSlot(world, e, lock) {
  const h = lockedHero(world, lock), skill = h?.skills?.[lock.slot];
  e.ai.locks = (e.ai.locks ?? []).filter((l) => l !== lock);
  if (skill && !(e.ai.locks ?? []).some((l) => l.slot === lock.slot && l.heroId === lock.heroId)) skill.cooldownUntil = Math.max(lock.orig, world.tick); // 還原上鎖前的冷卻
  e.ai.disarms = (e.ai.disarms ?? []).filter((d) => d.lock !== lock);
}
function tickLocks(world, e) {
  for (const l of (e.ai.locks ?? []).slice()) {
    if (world.tick >= l.until) { unlockSlot(world, e, l); continue; }
    const skill = lockedHero(world, l)?.skills?.[l.slot];
    if (skill && skill.cooldownUntil < l.until) skill.cooldownUntil = l.until;
  }
  // 拆解彈卸下的技能：英雄走到落點撿回（本作近似：規格把技能實體丟到地上，撿起來＝重新裝備）
  for (const d of (e.ai.disarms ?? []).slice()) {
    const h = d.lock ? lockedHero(world, d.lock) : hero(world); // 被拆的那位英雄自己走去撿
    if (!d.landed || !h?.alive) continue;
    if (dist(h.x, h.y, d.x, d.y) < e.params.moves.holyCounter.pickup + h.r) {
      e.ai.disarms = e.ai.disarms.filter((x) => x !== d);
      if (d.lock) unlockSlot(world, e, d.lock);
      if (d.marker?.alive) { d.marker.alive = false; emit(world, "telegraph.cancel", { areaId: d.marker.id }); }
      emit(world, "enemy.summon", { entityId: h.id });
    }
  }
}
export const activeSlots = (world, h = hero(world)) => ACTIVE.filter((s) => h?.skills?.[s]);

/** 英雄身上由本首領造成、首領死亡時要清掉的狀態（規格 OnDestroy：迷惘、封語、淨焰、流血、元素狀態，不分施放者）。 */
export function clearHeroStatuses(world, e) {
  clearFlames(world, e);
  e.ai.bleeds = {};
  for (const l of (e.ai.locks ?? []).slice()) unlockSlot(world, e, l);
  e.ai.disarms = [];
  for (const t of world.heroes) { // 每一位英雄（咆哮、淨焰、流血都可能打到隊友）
    if (!t?.statuses) continue;
    for (const k of Object.keys(t.statuses)) if (k === "delusional" || k === "silenced" || k === "bleed" || k.startsWith("el_")) { delete t.statuses[k]; emit(world, "status", { targetId: t.id, status: k, on: false }); }
  }
}

// ================================================================ 驅動器

/**
 * 每 tick 執行（schedule 迴圈；過場演出中照跑，規格的子體與協程本來就不受 AI 暫停影響）：
 * 敵方時鐘有前進時推進位移、可移動判定、序列；每 tick 更新護甲、淨焰、流血、技能封鎖。首領消失後停止。
 */
export function startDriver(world, e, extra = null) {
  if (e.ai.driver) return;
  e.ai.driver = true;
  e.ai.lastClock = now(world);
  const loop = (w) => {
    if (!e.alive) { e.ai.driver = false; return; }
    const clockDt = (now(w) - e.ai.lastClock) / 60;
    e.ai.lastClock = now(w);
    if (clockDt > 0) {
      stepDisplace(w, e, clockDt);
      stepMovers(w, e, clockDt);
      for (const s of (e.ai.seqs ?? []).slice()) stepSeq(w, s);
      e.ai.seqs = (e.ai.seqs ?? []).filter((s) => !s.done);
    }
    expireArmor(w, e);
    tickFlames(w, e);
    tickBleeds(w, e);
    tickLocks(w, e);
    extra?.(w, e, clockDt);
    schedule(w, 0, loop);
  };
  schedule(world, 0, loop);
}

/** 多個持續區域共用命中冷卻（規格 CooldownSharedByInstanceType／CooldownPerInstance）：回傳 true 表示這次可以打。 */
export function shareReady(world, e, key, targetId, cd) {
  const book = ((e.ai.shared ??= {})[key] ??= {});
  if ((book[targetId] ?? -Infinity) > now(world) - ticks(cd)) return false;
  book[targetId] = now(world);
  return true;
}
/** 範圍內的英雄方目標。 */
export const targetsIn = (world, e, shape) => enemiesOf(world, e.team).filter((t) => shapeHits(shape, t.x, t.y, t.r));

/** 預警（給 telegraph 事件）；給不傷害的招式用 aim／safe／holy 樣式。 */
export const warn = (world, e, shape, seconds, style = "boss") => warnArea(world, e, shape, seconds, style);
export { angleTo, dist, emit, ticks, schedule, applyStatus };
