// 無晝引路者專用的小工具：充能／冷卻（初始 0、minimumDelay、實例存活鎖冷卻、轉階急速）、Unity 曲線、簡單預測、Poisson 抽點（規格凝視網格）、
//   環帶預警與判定（規格多邊形環帶）、傷害包、持續物件（凝視光束、黑渦、逆墜子體每 tick 推進）、場上裝置（浮標、黑渦之核）的生成與收回。
// 呼叫者：zone_special_erebos.js（AI、轉階）、zone_special_erebos_moves.js／_moves_b.js（招式）。共用的特殊首領工具在 zone_special_kit.js。
// 座標慣例：本作 y 向下；規格的 Yaw(+θ)（從上往下看順時針）＝本作方向角 +θ；規格 forward(+z)＝本作 −y。

import { emit, ticks, enemiesOf } from "../world.js";
import { dist } from "../geometry.js";
import { dealDamage } from "../combat.js";
import { cancelAreasFrom } from "../areas.js";
import { createEnemy, enemyDamage } from "../enemies/common.js";
import { warnArea, afterEnemy, arenaOf, inRoom, roll, rollRange, clamp, DEG } from "./zone_special_kit.js";

export { DEG, clamp };
export const hero = (world) => world.hero;
export const face = (e, x, y) => { e.dir = Math.atan2(y - e.y, x - e.x); };
export const circle = (x, y, r) => ({ kind: "circle", x, y, r });
/** 有向矩形：從 (x,y) 沿 dir，中心在前方 offset，長 length、寬 width。 */
export const rect = (x, y, dir, offset, length, width) => ({ kind: "rect", x, y, dir, offset, length, width });
/** 房間中心（規格 Erebos_BossRoomCenter）：房間資料 params.arena.center。 */
export const center = (world) => { const a = arenaOf(world); return { x: a.x, y: a.y }; };
/** 生命比例。 */
export const frac = (e) => e.hp / e.maxHp;
/** 規格 Random.insideUnitCircle（均勻落在單位圓內；先耗兩個亂數）。 */
export function unitCircle(world) {
  const a = roll(world) * Math.PI * 2, k = Math.sqrt(roll(world));
  return { x: Math.cos(a) * k, y: Math.sin(a) * k };
}
/** 規格 Random.Range(int a, int b)：a…b−1。 */
export const intRange = (world, a, b) => Math.min(b - 1, Math.floor(rollRange(world, a, b)));
/** 規格 Mathf.RoundToInt（.5 取偶數）。 */
export function roundEven(x) {
  const f = Math.floor(x), d = x - f;
  return d < 0.5 ? f : d > 0.5 ? f + 1 : f % 2 === 0 ? f : f + 1;
}

// ---------------------------------------------------------------- Unity AnimationCurve

/** keys：[時間, 值, 入切線, 出切線]；區間內三次 Hermite，兩端夾住（規格 m_PreInfinity／m_PostInfinity＝2＝Clamp）。 */
export function curve(keys, x) {
  if (x <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (x >= last[0]) return last[1];
  let i = 1;
  while (x > keys[i][0]) i++;
  const [t0, v0, , o0] = keys[i - 1], [t1, v1, i1] = keys[i];
  const dt = t1 - t0, s = (x - t0) / dt, s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * v0 + (s3 - 2 * s2 + s) * o0 * dt + (-2 * s3 + 3 * s2) * v1 + (s3 - s2) * i1 * dt;
}

// ---------------------------------------------------------------- 預測

/** 規格 PredictPoint_Simple(強度, 時距)：目標在移動時往移動方向推 速度×時距×強度；沒在動就是原位（夾在房間內）。 */
export function predict(world, t, delay, strength = 1) {
  if (!t.moving) return { x: t.x, y: t.y };
  const speed = (t.stats?.moveSpeed ?? 5) * (t.currentMoveMultiplier?.(world) ?? 1);
  const k = speed * delay * strength, a = t.lastMoveDir ?? t.dir ?? 0;
  return inRoom(world, t.x + Math.cos(a) * k, t.y + Math.sin(a) * k);
}
/** 規格 Point 施放：落點超過射程就夾到射程上。 */
export function clampToRange(e, p, range) {
  const d = dist(e.x, e.y, p.x, p.y);
  if (d <= range || d < 1e-6) return p;
  return { x: e.x + ((p.x - e.x) / d) * range, y: e.y + ((p.y - e.y) / d) * range };
}

// ---------------------------------------------------------------- 充能與冷卻（規格 AbilityTrigger.configs[0]）

const cdTicks = (e, seconds) => ticks(seconds * (e.cooldownMult ?? 1) / (1 + (e.ai.haste ?? 0))); // 規格 abilityHaste：冷卻 ÷ (1＋急速%)（假設，同英雄的技能急速）；cooldownMult＝難度的敵人技能急速（src/run/difficulty.js，相乘、近似）

/** 建立一招的充能：max／added（每次冷卻好補幾格）、startEmpty（規格 startCharges＝0：先走冷卻）、minDelay（規格 _minimumDelay：兩次施放最短間隔）。 */
export function setupCharge(world, e, move, { max = 1, added = 1, cooldown, startEmpty = false, minDelay = 0 }) {
  (e.ai.ch ??= {})[move] = {
    max, added, cooldown, minDelay, count: startEmpty ? 0 : max,
    readyAt: startEmpty ? world.enemyClock + cdTicks(e, cooldown) : Infinity, lastUse: -Infinity, locked: false,
  };
}
function refill(world, e, c) {
  while (!c.locked && c.count < c.max && world.enemyClock >= c.readyAt) {
    c.count = Math.min(c.max, c.count + c.added);
    c.readyAt = c.count < c.max ? c.readyAt + cdTicks(e, c.cooldown) : Infinity;
  }
}
/** 可施放：有充能、沒被「實例存活鎖」鎖住、距上次施放 ≥ minimumDelay。 */
export function chargeReady(world, e, move) {
  const c = e.ai.ch?.[move];
  if (!c) return false;
  refill(world, e, c);
  return !c.locked && c.count > 0 && world.enemyClock >= c.lastUse + (c.minDelay > 0 ? ticks(c.minDelay) : 0);
}
/** 用掉一格。lock＝規格 lockCooldownUntilKilled：冷卻等 releaseCharge（實例結束）才開始算。 */
export function useCharge(world, e, move, { lock = false } = {}) {
  const c = e.ai.ch[move];
  refill(world, e, c);
  if (c.count === c.max) c.readyAt = world.enemyClock + cdTicks(e, c.cooldown);
  c.count = Math.max(0, c.count - 1);
  c.lastUse = world.enemyClock;
  if (lock) { c.locked = true; c.readyAt = Infinity; }
}
/** 實例結束：解鎖，冷卻從現在開始算。 */
export function releaseCharge(world, e, move) {
  const c = e.ai.ch?.[move];
  if (!c || !c.locked) return;
  c.locked = false;
  c.readyAt = c.count < c.max ? world.enemyClock + cdTicks(e, c.cooldown) : Infinity;
}

// ---------------------------------------------------------------- Poisson 抽點（規格 GeneratePoints：凝視、浮標、逆墜群域共用）

/**
 * 規格演算法：正方形邊長 size、格子 cellSize＝radius/√2、各格初值 −1；active 只放區域中心、output 一開始空（中心不會自動出現在結果）。
 * 每次隨機選 active 點，最多 tries 次：θ＝Random.value×2π、方向 (sinθ, cosθ)、距離 Range(radius, distMul×radius)；
 *   候選要 0 ≤ x,y < size，查格索引 ±2 範圍，與既有點平方距離嚴格 < radius² 才拒絕（等距可用）；成功放 output／active、登記格子；連 tries 次失敗才移除該 active。
 * initial：先放的點（逆墜群域的 initialPoints，直接加、不檢查邊界與間距）；seedTries：先獨立試幾個區域隨機點（浮標：5 次，皆失敗就硬放一個）。
 * 回傳以生成順序排列的點（區域座標 0..size）。
 */
export function poissonPoints(world, { radius, size, tries, distMul, initial = [], seedTries = 0, limit = Infinity }) {
  const cell = radius / Math.SQRT2, cols = Math.ceil(size / cell);
  const grid = new Array(cols * cols).fill(-1);
  const out = [], active = [];
  const gi = (p) => Math.floor(p.x / cell) + Math.floor(p.y / cell) * cols;
  const register = (p) => { out.push(p); active.push(p); const i = gi(p); if (i >= 0 && i < grid.length) grid[i] = out.length - 1; };
  const valid = (p) => {
    if (p.x < 0 || p.y < 0 || p.x >= size || p.y >= size) return false;
    const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell);
    for (let y = Math.max(0, cy - 2); y <= Math.min(cols - 1, cy + 2); y++) for (let x = Math.max(0, cx - 2); x <= Math.min(cols - 1, cx + 2); x++) {
      const j = grid[x + y * cols];
      if (j >= 0) { const q = out[j]; if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 < radius * radius) return false; }
    }
    return true;
  };
  for (const p of initial) register(p);
  if (seedTries > 0) {
    let ok = false;
    for (let i = 0; i < seedTries; i++) { const p = { x: roll(world) * size, y: roll(world) * size }; if (valid(p)) { register(p); ok = true; } }
    if (!ok) register({ x: roll(world) * size, y: roll(world) * size });
  } else if (!initial.length) active.push({ x: size / 2, y: size / 2 });
  while (active.length && out.length < limit + 64) {
    const k = Math.floor(roll(world) * active.length) % active.length, a = active[k];
    let found = false;
    for (let i = 0; i < tries; i++) {
      const th = roll(world) * Math.PI * 2, d = rollRange(world, radius, distMul * radius);
      const p = { x: a.x + Math.sin(th) * d, y: a.y + Math.cos(th) * d };
      if (valid(p)) { register(p); found = true; break; }
    }
    if (!found) active.splice(k, 1);
  }
  return out;
}
/** 區域座標 → 房間座標：減 half（規格 Vector2.one×spawnRadius）、轉 XZ（區域 y＝規格 z＝本作 −y）、加中心，夾在房間內。 */
export function areaToRoom(world, p, half) {
  const c = center(world);
  return inRoom(world, c.x + (p.x - half), c.y - (p.y - half), 1);
}

// ---------------------------------------------------------------- 判定

/** 傷害包：係數×AP（魔法）或 amount 直接給；knockback { dist, time, dir? }（dir 沒給＝從 origin 往外）。 */
export function hurt(world, e, t, o) {
  const base = o.amount ?? enemyDamage(e, o.coef ?? 0, o.stat ?? "ap");
  return dealDamage(world, {
    source: e, target: t, base, type: o.type ?? "magic", element: o.element ?? null, tags: { skill: o.tag ?? "erebos", ...(o.tags ?? {}) },
    origin: o.origin, dir: o.dir, knockback: o.knockback ? { dist: o.knockback.dist, time: o.knockback.time ?? 0.25, dir: o.knockback.dir } : null,
    knockup: o.knockup ?? 0, hitstop: o.hitstop ?? 0.03,
  });
}
/** 敵對目標（英雄與英雄的召喚物；規格的「敵對 Entity」，怪物不算）。 */
export const hostiles = (world, e) => enemiesOf(world, e.team);

/**
 * 環帶（規格多邊形環帶）的預警：inner 0＝實心圓；否則沿圓周畫一圈放射矩形（areas.js 沒有環形）。回傳預警區陣列（之後可取消）。
 */
export function warnRing(world, e, x, y, inner, outer, seconds, style = "ink") {
  if (inner <= 0) return [warnArea(world, e, circle(x, y, outer), seconds, style)];
  const mid = (inner + outer) / 2, n = Math.max(12, Math.ceil((2 * Math.PI * mid) / 3));
  const w = ((2 * Math.PI * mid) / n) * 1.08;
  const out = [];
  for (let i = 0; i < n; i++) out.push(warnArea(world, e, rect(x, y, (i / n) * Math.PI * 2, mid, outer - inner, w), seconds, style));
  return out;
}
/** 目標圓是否碰到環帶（距離區間，含目標半徑）。 */
export const ringHits = (x, y, inner, outer, t) => { const d = dist(x, y, t.x, t.y); return d <= outer + t.r && d >= inner - t.r; };
/** 環帶判定：預警 seconds 秒 → 對環帶內的敵對目標呼叫 onHit(w, t)；之後 then(w)。用敵方時鐘（施放者死掉就不判定）。 */
export function ringStrike(world, e, { x, y, inner, outer, seconds, style = "ink", tag, onHit, then }) {
  warnRing(world, e, x, y, inner, outer, seconds, style);
  afterEnemy(world, e, seconds, (w) => {
    emit(w, "area.hit", { areaId: 0, shape: circle(x, y, Math.max(2, inner > 0 ? (inner + outer) / 2 : outer)), style, team: e.team, tag: tag ?? "erebos" });
    for (const t of hostiles(w, e)) if (ringHits(x, y, inner, outer, t)) onHit(w, t);
    then?.(w);
  });
}

// ---------------------------------------------------------------- 持續物件（每 tick 由首領 preUpdate 推進；時間一律存「敵方時鐘的 tick」，慢幀不補）

export const addThing = (e, thing) => { (e.ai.things ??= []).push(thing); return thing; };
export function stepThings(world, e) {
  const list = e.ai.things;
  if (!list?.length) return;
  for (const t of list.slice()) {
    if (!t.done) t.step(world);
    if (t.done) { const i = list.indexOf(t); if (i >= 0) list.splice(i, 1); }
  }
}
/** 全部收掉（轉階的「銷毀所有子實例」、首領死亡）。 */
export function clearThings(world, e) {
  for (const t of e.ai.things ?? []) { t.done = true; t.cancel?.(world); }
  e.ai.things = [];
}
/** 時間（秒）→ 敵方時鐘 tick 的絕對時刻。 */
export const at = (world, seconds) => world.enemyClock + ticks(seconds);

// ---------------------------------------------------------------- 場上裝置（浮標、黑渦之核）

/** 生成一個打不到、沒有碰撞的裝置實體（只為了外觀與自己的 AI）；首領倒下一起消失（summonerId）。 */
export function spawnDevice(world, e, contentId, x, y, extra = {}) {
  if (!world.content.has(contentId)) return null;
  const d = createEnemy(world, contentId, x, y, { scale: { hp: 1, damage: 1 }, mirage: false });
  d.summonerId = e.id;
  d.hittable = false; d.body = false; d.phasing = true; d.hover = true; d.unstoppable = true;
  d.ap = e.ap; d.ad = e.ad; // 規格：實例的傷害用施放者（首領）的屬性
  d.drawFlags = extra.flags ?? null;
  d.ai.erebosDevice = true;
  Object.assign(d.ai, extra.ai ?? {});
  return d;
}
/** 收回裝置（不走 killEntity：不給經驗、不算擊殺）。 */
export function removeDevice(world, d) {
  if (!d?.alive) return;
  d.alive = false;
  cancelAreasFrom(world, d.id); // 裝置自己的預警（緩速範圍、光束預警）一起收
  emit(world, "enemy.land", { entityId: d.id, x: d.x, y: d.y });
}
/** 首領的所有裝置。 */
export const devicesOf = (world, e) => world.entities.filter((x) => x.alive && x.summonerId === e.id && x.ai?.erebosDevice);

