// 批次「heroes_more」（伊芮、綴頁、輕語）共用的小工具：瞄準點、同距取偶、飛行時間、純顯示的點投射物、
// 對英雄或召喚物給增益、會觸發「治療事件」的治療（伊芮環羽、輕語群心用）、綴頁「同一個角色記憶裝兩格」的判定（星座用）。
// 呼叫者：src/sim/batches/heroes_more_aurena.js、heroes_more_bismuth.js、heroes_more_nachia.js、heroes_more_summons.js。
// 注意循環 import：這裡只在函式內使用 hero.js／skill_kit.js 的東西。

import { ticks, emit, enemiesOf, moveEntity } from "../world.js";
import { dist, dist2, angleTo, clamp } from "../geometry.js";
import { heal as baseHeal, addShield as baseShield } from "../combat.js";
import { addBuff } from "../essences.js";
import { spawnProjectile } from "../projectiles.js";
import { currentAttackSpeed } from "../hero.js";

/** 規格的 RoundToInt（同距取偶）。 */
export function roundEven(x) {
  const f = Math.floor(x), d = x - f;
  if (Math.abs(d - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1;
  return Math.round(x);
}

/** 游標方向的落點（夾在射程內）：{ x, y, d, a }。 */
export function aimPoint(hero, range) {
  const a = angleTo(hero.x, hero.y, hero.input.ax, hero.input.ay);
  const d = Math.min(range, dist(hero.x, hero.y, hero.input.ax, hero.input.ay));
  return { x: hero.x + Math.cos(a) * d, y: hero.y + Math.sin(a) * d, d, a };
}

/** 從 from 走向 to 的可走落點（牆、障礙擋住就停在前面；規格 GetValidAgentDestination_Closest 的簡化）。 */
export function walkablePoint(world, from, to, r = 0.4) {
  const probe = { x: from.x, y: from.y, r };
  moveEntity(world, probe, to.x - from.x, to.y - from.y);
  return { x: probe.x, y: probe.y };
}

/** 點附近的敵人（近到遠）。 */
export function enemiesNear(world, team, x, y, range) {
  return enemiesOf(world, team).filter((e) => dist(x, y, e.x, e.y) <= range + e.r).sort((a, b) => dist2(x, y, a.x, a.y) - dist2(x, y, b.x, b.y));
}

/** 等加速飛行 d 格所需秒數（初速 v0、加速度 a、最高 vmax）。 */
export function flightTime(d, v0, a, vmax) {
  if (a <= 0) return d / Math.max(0.01, v0);
  const tUp = Math.max(0, (vmax - v0) / a), dUp = v0 * tUp + 0.5 * a * tUp * tUp;
  if (d <= dUp) return (-v0 + Math.sqrt(v0 * v0 + 2 * a * d)) / a;
  return tUp + (d - dUp) / vmax;
}

/** 純顯示的點投射物（規格：飛行途中不碰撞，到點才判定）。回傳飛行秒數，判定由呼叫者用 schedule 安排。 */
export function pointShot(world, hero, skill, fx, fy, tx, ty, { speed, accel = 0, maxSpeed = speed, r = 0.3 }) {
  const d = Math.max(0.01, dist(fx, fy, tx, ty));
  const p = spawnProjectile(world, {
    source: hero, team: hero.team, x: fx, y: fy, dir: angleTo(fx, fy, tx, ty), speed, accel, maxSpeed, r, maxDist: d,
    passWalls: true, damage: 0, style: "skill", onHitRaw: () => false, tags: { slot: skill.slot },
  });
  p.skillId = skill.id;
  p.size = r;
  return flightTime(d, speed, accel, maxSpeed);
}

/** 普攻目前配置的冷卻 tick（已除攻速）。 */
export function basicCooldownTicks(world, hero) {
  const basic = hero.skills.basic;
  return Math.max(2, Math.round(ticks(basic.params.cooldown) / currentAttackSpeed(world, hero)));
}

/** 綴頁「花費一次普攻」（規格 SpendAttack：有稜瞳時把普攻冷卻寫滿；沒有稜瞳時不改普攻）。 */
export function spendAttack(world, hero) {
  if (!hero.hmPrismEyes) return;
  const basic = hero.skills.basic;
  basic.cooldownUntil = world.tick + basicCooldownTicks(world, hero);
  basic.cooldownTotal = basic.cooldownUntil - world.tick;
}

/** 給英雄或召喚物加數值增益（英雄用 hero.buffs；召喚物用自己的 buffs，由召喚物系統讀取）。 */
export function buffAny(world, target, stat, amount, seconds, key) {
  if (target.type === "hero") { addBuff(world, target, stat, amount, seconds, { key }); return; }
  target.buffs = (target.buffs ?? []).filter((b) => b.key !== key || !key);
  target.buffs.push({ stat, amount, start: world.tick, until: world.tick + ticks(seconds), key });
}
export const buffSum = (world, e, stat) => (e.buffs ?? []).reduce((s, b) => s + (b.stat === stat && b.until > world.tick ? b.amount : 0), 0);

/** 英雄給「自己或友方」的有益效果時通知被動（輕語群心：結契）。 */
export function notifyBenefit(world, hero, target) {
  for (const fn of hero.hmOnBenefit ?? []) fn(world, hero, target);
}

/**
 * 英雄「給出去」的治療／護盾倍率（星座 林之癒、群護；規格 dealtHealProcessor／dealtShieldProcessor）：
 * 給自己＝hero.healSelfAmp；給別人（召喚物、隊友）＝hero.healDealtAmp，給召喚物再乘 hero.healSummonAmp。都是乘數，預設 1。
 */
export const dealtAmp = (hero, target) => (target === hero ? hero.healSelfAmp ?? 1 : (hero.healDealtAmp ?? 1) * (target.type === "summon" ? hero.healSummonAmp ?? 1 : 1));

/**
 * 英雄造成的治療（會觸發治療事件：伊芮環羽、輕語群心）。opts.chain＝由治療事件自己引發（不再觸發，防循環）。
 * 回傳實際回復量。
 */
export function heroHeal(world, hero, target, amount, reason, opts = {}) {
  if (!target?.alive || amount <= 0) return 0;
  amount *= dealtAmp(hero, target);
  const before = target.hp;
  const gained = baseHeal(world, target, amount, reason);
  if (!opts.chain) {
    for (const fn of hero.hmOnHeal ?? []) fn(world, hero, target, { before, gained });
    notifyBenefit(world, hero, target);
  }
  return gained;
}

/** 英雄給的護盾（同樣通知群心）。key：同一種增益的護盾（葉旋步），先移除舊的再給新的（規格：先銷毀既有同類增益）。 */
export function heroShield(world, hero, target, amount, seconds, key = null) {
  if (!target?.alive || amount <= 0) return;
  amount *= dealtAmp(hero, target);
  if (!target.shields) target.shields = [];
  if (key) target.shields = target.shields.filter((s) => s.key !== key);
  if (target !== hero) amount *= hero.shieldDealtAmp ?? 1; // 給別人的護盾倍率（星座「厚盾」，規格 dealtShieldProcessor；給自己的已經在 shieldAmp 裡）
  baseShield(world, target, amount, seconds);
  if (target !== hero) for (const fn of hero.onGiveShield ?? []) fn(world, hero, target); // 給別人護盾的掛點（星座「鍛甲」：對方護甲 +N）
  if (key && target.shields.length) target.shields[target.shields.length - 1].key = key;
  notifyBenefit(world, hero, target);
}

/**
 * 純傷害自傷（伊芮暖裂／銅芒的生命支付）：直接扣血，不經 dealDamage（避免受擊無敵與迴避判定），不會致死。
 * floor＝至少留下的生命（規格：暖裂最多付到「當前生命 − 0.00001」，銅芒「當前生命 − 1」）。
 */
export function payHealth(world, hero, amount, floor = 1) {
  const paid = Math.max(0, Math.min(amount, hero.hp - floor));
  if (paid <= 0) return 0;
  hero.hp -= paid;
  world.stats.damageTaken += paid;
  emit(world, "hero.pay", { heroId: hero.id, amount: Math.round(paid), x: hero.x, y: hero.y });
  return paid;
}

export const lifeRatio = (e) => (e.maxHp > 0 ? clamp(e.hp / e.maxHp, 0, 1) : 0);

/**
 * 規格 Hero_Bismuth.HasSameTravelerMemory：Q/W/E/R 裡有兩格裝著同一個「角色專屬記憶」（slot 不是 "any"）。
 * 綴頁的 Q、R 候選相同，可以兩格選同一個。ids＝裝著的記憶 id；content 用來查是不是角色專屬。run 層（star_effects.js）也用這個。
 */
export function sameTravelerMemory(content, ids) {
  const seen = new Set();
  for (const id of ids) {
    if (!id || !content.has(id) || content.get(id).slot === "any") continue;
    if (seen.has(id)) return true;
    seen.add(id);
  }
  return false;
}
/** 英雄身上的版本（換配裝會重建英雄，所以建英雄時算一次就好）。 */
export const hasSameTravelerMemory = (world, hero) => sameTravelerMemory(world.content, ["q", "w", "e", "r"].map((s) => hero.skills[s]?.id));
