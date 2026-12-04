// 批次 heroes_more_b 共用的小工具。批次檔不能 import hero.js／essences.js／melee_basic.js／dodge_dash.js（會形成循環載入：
// skills/index.js → batches/index.js → 本批次 → essences.js → batches/index.js 尚未初始化），所以這裡放一份同樣邏輯的複本。
// 對應的原版：hero.js aimAngle／currentAttackSpeed、essences.js addBuff、melee_basic.js assistedAngle／rollBasicCrit、dodge_dash.js 的迴避流程。
// 原版改了這裡也要跟著改。呼叫者：heroes_more_b_vesper.js、heroes_more_b_yubar.js、heroes_more_b_extra.js。

import { grantUncollidable } from "../uncollidable.js";
import { emit, ticks, enemiesOf, moveEntity } from "../world.js";
import { angleTo, wrapAngle, dist, dist2, clamp } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { cutCooldown, startCooldown, cooldownMultiplier, cutCooldownMaxRatio } from "../skills/skill_common.js";
import { startUltimateCharge } from "../ultimate_charge.js";

export const ACTIVE = ["q", "w", "e", "r"];
export const lerp = (a, b, k) => a + (b - a) * k;
export const passive = { canUse: () => false, use() {}, step() {} };

/** 同 hero.js aimAngle。 */
export const aimAngle = (hero) => angleTo(hero.x, hero.y, hero.input.ax, hero.input.ay);

/** 游標點（夾在 [min, range] 距離內）。 */
export function aimPoint(hero, range, min = 0) {
  const a = aimAngle(hero);
  const d = clamp(dist(hero.x, hero.y, hero.input.ax, hero.input.ay), min, range);
  return { x: hero.x + Math.cos(a) * d, y: hero.y + Math.sin(a) * d, dir: a, d };
}

/** 同 essences.js addBuff：角色暫時加成（攻速、移速）。 */
export function addBuff(world, hero, stat, amount, seconds, { decay = false, key = null } = {}) {
  if (key) hero.buffs = hero.buffs.filter((b) => b.key !== key);
  hero.buffs.push({ stat, amount, start: world.tick, until: world.tick + ticks(seconds), decay, key });
}

const buffTotal = (world, hero, stat) => {
  let total = 0;
  for (const b of hero.buffs) {
    if (b.stat !== stat || b.until <= world.tick) continue;
    total += b.decay ? b.amount * ((b.until - world.tick) / Math.max(1, b.until - b.start)) : b.amount;
  }
  return total;
};

/** 同 hero.js currentAttackSpeed（不寫入攻速上限的溢出值）。 */
export function attackSpeedOf(world, hero) {
  let s = hero.stats.attackSpeed + buffTotal(world, hero, "attackSpeed") + (hero.attackHaste ?? 0);
  if (hero.statuses.el_cold) s *= 1 - 0.25 * 0.6;
  if (hero.attackSpeedCap) s = Math.min(s, hero.attackSpeedCap);
  return s;
}

/** 同 melee_basic.js assistedAngle：游標附近 50° 內有敵人就對準它。 */
export function assistedAngle(world, hero, range) {
  const aim = aimAngle(hero);
  let best = null, bestScore = Infinity;
  for (const e of enemiesOf(world, hero.team)) {
    const d2 = dist2(hero.x, hero.y, e.x, e.y);
    if (d2 > (range + e.r + 0.8) ** 2) continue;
    const off = Math.abs(wrapAngle(angleTo(hero.x, hero.y, e.x, e.y) - aim));
    if (off > 0.87) continue;
    const score = off * 3 + Math.sqrt(d2) * 0.2;
    if (score < bestScore) { bestScore = score; best = e; }
  }
  return best ? angleTo(hero.x, hero.y, best.x, best.y) : aim;
}

/** 同 melee_basic.js rollBasicCrit。 */
export function rollBasicCrit(world, hero, index = hero.combo.index) {
  if (hero.critWindowUntil > world.tick) return true;
  if (hero.basicCritEvery && (index + 1) % hero.basicCritEvery === 0) return true;
  if (hero.forcedCrits > 0) { hero.forcedCrits--; return true; }
  return nextFloat(world.rng) < hero.stats.critChance;
}

/** 依「最長未縮放冷卻」比例減冷卻（規格 ApplyCooldownReductionByRatio：資料冷卻秒數 × ratio，不先乘技能急速）。 */
export const cutByMaxRatio = (world, skill, ratio) => (skill.ultimate ? cutCooldownMaxRatio(world, skill, ratio) : cutCooldown(world, skill, ratio * (skill.params.cooldown ?? 0))); // 終極技：需求 × 比例

/**
 * 規格 lockCooldownUntilKilled：冷卻鎖到實例（增益、場地、蓄力）結束才開始算。
 * 做法同 memories_common_rare_a_kit.js：冷卻結束時間＝現在＋實例秒數＋（急速後的）冷卻；提早結束就呼叫 releaseCooldownLock。
 */
export function lockCooldown(world, skill, effectSeconds) {
  if (skill.ultimate) { startUltimateCharge(world, skill, skill.params.cooldown, effectSeconds); skill.state.cdLockUntil = world.tick + ticks(effectSeconds); return; } // 終極技：鎖住期間不充能
  const total = Math.max(1, Math.round(ticks(skill.params.cooldown) * cooldownMultiplier(skill)));
  skill.cooldownTotal = total;
  skill.cooldownUntil = world.tick + ticks(effectSeconds) + total;
  skill.state.cdLockUntil = world.tick + ticks(effectSeconds);
}
/** 實例提早結束：從現在開始算冷卻。 */
export function releaseCooldownLock(world, skill) {
  if (!(skill.state.cdLockUntil > world.tick)) return;
  skill.state.cdLockUntil = 0;
  startCooldown(world, skill, skill.params.cooldown);
}

/** Unity AnimationCurve 兩個關鍵點之間的 Hermite 插值（非加權）：keys＝[[time, value, inSlope, outSlope], …]。 */
export function curveAt(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last[1];
  let i = 0;
  while (t > keys[i + 1][0]) i++;
  const [t0, v0, , m0] = keys[i], [t1, v1, m1] = keys[i + 1];
  const dt = t1 - t0, u = (t - t0) / dt, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * m0 * dt + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * m1 * dt;
}

/** 規格多邊形範圍（points：區域座標 x＝右、y＝前）在 (ox, oy)、朝 dir 時是否碰到目標圓（中心在多邊形內，或圓碰到邊）。 */
export function polyHits(points, ox, oy, dir, tx, ty, tr = 0) {
  const c = Math.cos(dir), s = Math.sin(dir);
  const lx = (tx - ox) * -s + (ty - oy) * c, ly = (tx - ox) * c + (ty - oy) * s; // 目標轉到區域座標（x 右、y 前；左右對稱所以右手方向的正負不影響）
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i], b = points[j];
    if ((a.y > ly) !== (b.y > ly) && lx < ((b.x - a.x) * (ly - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  if (inside || tr <= 0) return inside;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i], b = points[j];
    const ex = b.x - a.x, ey = b.y - a.y, len2 = ex * ex + ey * ey || 1;
    const k = clamp(((lx - a.x) * ex + (ly - a.y) * ey) / len2, 0, 1);
    if ((lx - a.x - ex * k) ** 2 + (ly - a.y - ey * k) ** 2 <= tr * tr) return true;
  }
  return false;
}

/** 多邊形範圍的 strike 參數：外接扇形（給特效）＋精確多邊形過濾。回傳 { shape, filter }。 */
export function polyStrike(points, ox, oy, dir) {
  const reach = Math.max(...points.map((p) => Math.hypot(p.x, p.y)));
  const halfArc = Math.min(Math.PI, Math.max(...points.map((p) => Math.atan2(Math.abs(p.x), p.y))) + 0.2); // 外接扇形稍微放寬，精確判定交給 filter
  return { shape: { kind: "arc", x: ox, y: oy, r: reach + 0.5, dir, halfArc }, filter: (t) => polyHits(points, ox, oy, dir, t.x, t.y, t.r) };
}

/**
 * 迴避的方向與距離（所有角色共用，同 dodge_dash.js 女武神的規則；使用者 2026-12-03「所有角色閃避方向都是移動方向決定」）：
 * 正在移動（或 0.4 秒內有移動）→ 移動方向、完整距離；站著不動 → 游標方向，距離＝到游標（夾在 min～distance）。
 */
export function dodgeAim(world, hero, p, min = p.minDistance ?? 0) {
  const recentMove = world.tick - (hero.lastMoveTick ?? -999) <= ticks(0.4);
  const moving = Math.hypot(hero.input.mx, hero.input.my) > 0.1;
  const dir = moving ? Math.atan2(hero.input.my, hero.input.mx) : recentMove ? hero.lastMoveDir : aimAngle(hero);
  const toCursor = dist(hero.x, hero.y, hero.input.ax, hero.input.ay);
  const distance = moving || recentMove ? p.distance : Math.max(min, Math.min(p.distance, toCursor));
  return { dir, distance, d: distance };
}

const EASE = { smoothstep: (t) => t * t * (3 - 2 * t), linear: (t) => t, sine: (t) => Math.sin((t * Math.PI) / 2), outQuad: (t) => 1 - (1 - t) * (1 - t) };

/**
 * 迴避共用流程（同 dodge_dash.js）：扣充能、補充計時、不可碰撞（invuln＝規格另外給無敵的位移）、dodge 事件、onDodge／onDisplace 鉤子。
 * dirInfo：{ dir, distance } 指定方向與距離；沒給就照迴避規則 dodgeAim（移動方向，否則游標）。回傳建立的 hero.action。
 */
export function startDodge(world, hero, skill, slot, dirInfo = null, { duration = null, ease = null, invuln = false } = {}) {
  const p = skill.params;
  const { dir, distance } = dirInfo ?? dodgeAim(world, hero, p);
  skill.charges--;
  const recharge = hero.lowHealthDodge?.() ?? p.rechargeTime;
  if (!skill.rechargeAt) skill.rechargeAt = world.tick + ticks(recharge);
  skill.cooldownTotal = ticks(recharge);
  const time = duration ?? Math.max(2, Math.round(ticks(distance / p.speed)));
  hero.action = { kind: "dash", slot, dir, t: 0, duration: time, distance, ease: EASE[ease ?? p.ease] ?? EASE.smoothstep, allowMove: false, hitIds: [] };
  grantUncollidable(world, hero, time, { dodge: true }); // 規格迴避：不可碰撞（不是無敵；src/sim/uncollidable.js）
  if (invuln) hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + time); // 少數位移規格另外給 Invulnerable（閃星 Se_M_Flicker、霜沿行）
  hero.dodgeStartTick = world.tick;
  hero.phasing = true;
  hero.dir = dir;
  if (p.resetsBasic) hero.skills.basic.cooldownUntil = 0;
  emit(world, "dodge", { heroId: hero.id, x: hero.x, y: hero.y, dir, distance, skillId: skill.id });
  for (const fn of hero.hooks.onDodge) fn(world, hero, { x: hero.x, y: hero.y, dir, distance });
  for (const fn of hero.hooks.onDisplace) fn(world, hero, { kind: "movement", dir, distance });
  return hero.action;
}

/** 迴避的每 tick 位移（同 dodge_dash.js step，不含路徑傷害）。回傳 true＝這 tick 結束。 */
export function stepDodge(world, hero) {
  const a = hero.action;
  const t0 = a.t / a.duration;
  a.t++;
  const t1 = Math.min(1, a.t / a.duration);
  const step = a.distance * (a.ease(t1) - a.ease(t0));
  moveEntity(world, hero, Math.cos(a.dir) * step, Math.sin(a.dir) * step);
  if (a.t >= a.duration) { hero.action = null; hero.phasing = false; return true; }
  return false;
}

/** 迴避的 init／canUse（同 dodge_dash.js）：充能數。只有 1 充能時 tickCharges 不補充，tickOneCharge 補。 */
export const dodgeBase = {
  init(world, hero, skill) {
    const p = skill.params;
    skill.maxCharges = p.charges + (p.extraCharges ?? 0);
    skill.charges = skill.maxCharges;
  },
  canUse: (world, hero, skill) => skill.charges > 0,
  tick(world, hero, skill) {
    if (skill.maxCharges <= 1 && skill.rechargeAt && world.tick >= skill.rechargeAt) { skill.charges = skill.maxCharges; skill.rechargeAt = 0; }
  },
};
