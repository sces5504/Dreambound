// 技能共用工具（所有招式處理器都用）：等級成長、冷卻（含技能急速）、充能、施放完成觸發、規格傷害計算。
// 規格：SkillDefault 成長 1+0.25·m·(等級−1)；每級 +6 技能急速；冷卻倍率 1/(1+急速/100)；
//       傷害類型：AD 係數 > 0 → 物理，否則魔法（docs/spec/HEROES.md 共用規則）。

import { ticks } from "../world.js";
import { dealDamage } from "../combat.js";
import { startUltimateCharge, syncUltimate, reduceUltimate } from "../ultimate_charge.js"; // 終極技：戰鬥充能（規格 ChargeUltimate）

/** SkillDefault 等級成長。 */
export const growth = (skill, m = 1) => 1 + 0.25 * m * ((skill.level ?? 1) - 1);

/**
 * 等級帶來的冷卻倍率（規格 SkillTrigger.GetCooldownMultiplierOfSkillHastePerLevelBonus：1/(1+6×(等級−1)/100)，
 * gainedSkillHastePerSkillLevel 6、cooldownFloorRatioBySkillUpgrade 0）。它是獨立的 SkillBonus，跟其他冷卻加成「相乘」。
 * 介面（describe.js、item_view.js、圖鑑）也用這個算顯示的冷卻。
 * 終極技（skill.ultimate）每級 0 急速（規格 GameManager.GetGainedSkillHastePerSkillLevel），冷卻改用戰鬥充能（src/sim/ultimate_charge.js）。
 */
export const levelCooldownMultiplier = (level = 1) => 1 / (1 + (Math.max(1, level) - 1) * 0.06);

/** 技能目前的冷卻倍率：等級倍率 × 急速（精華「循刻」、星座、房間修飾器加總）× 獨立倍率。 */
export function cooldownMultiplier(skill) {
  let k = skill.ultimate ? 1 : levelCooldownMultiplier(skill.level ?? 1); // 終極技沒有等級急速。規格：等級加成是自己一個 SkillBonus（SkillTrigger.cs 1474 各加成相乘；2026-11-30 從「跟急速相加」改成相乘）
  const f = skill.cdFloor; // 清醒夢「慎水母」：等級與急速的冷卻縮減各有下限（規格 floor＋(1−floor)×倍率；Mathf.Lerp 夾住 t）
  if (f && !skill.ultimate) k = f.level + (1 - f.level) * k;
  for (const m of Object.values(skill.cdMults ?? {})) k *= m; // 規格的獨立冷卻倍率（SkillBonus：危弦核、逆序法環、餘燼長尾、疑影纏心；與急速相乘，2026-11-30 F 組）
  if (f) return k * (f.haste + (1 - f.haste) * Math.min(1, 1 / (1 + (skill.haste ?? 0) / 100)));
  return k / (1 + (skill.haste ?? 0) / 100);
}

/** 開始冷卻（有充能的技能改為扣一格充能，冷卻在背景補充）。 */
export function startCooldown(world, skill, seconds) {
  if (skill.ultimate) { startUltimateCharge(world, skill, seconds); return; } // 終極技：不隨時間冷卻，改靠戰鬥充能（需求＝seconds）
  const total = Math.max(1, Math.round(ticks(seconds) * cooldownMultiplier(skill)));
  skill.cooldownTotal = total;
  if (skill.maxCharges > 1) {
    skill.charges--;
    if (!skill.rechargeAt) skill.rechargeAt = world.tick + total;
    skill.cooldownUntil = skill.charges > 0 ? world.tick + ticks(0.1) : skill.rechargeAt;
  } else {
    skill.cooldownUntil = world.tick + total;
  }
}

/** 每 tick：充能技能的補充（refillAll＝一次冷卻補滿，規格：凝霜扇）。 */
export function tickCharges(world, skill) {
  if (skill.ultimate) syncUltimate(world, skill);
  if (!(skill.maxCharges > 1) || !skill.rechargeAt || world.tick < skill.rechargeAt) return;
  skill.charges = skill.refillAll ? skill.maxCharges : Math.min(skill.maxCharges, skill.charges + 1);
  skill.rechargeAt = skill.charges < skill.maxCharges ? world.tick + skill.cooldownTotal : 0;
  if (skill.cooldownUntil > world.tick && skill.charges > 0) skill.cooldownUntil = world.tick;
}

/** 減少冷卻 seconds 秒（被動、精華用）。 */
export function cutCooldown(world, skill, seconds) {
  if (!skill) return;
  if (skill.cdrStrength !== undefined) seconds *= skill.cdrStrength; // 清醒夢「慎水母」：減少冷卻（ApplyCooldownReduction）的量 ×0.5；比例減冷卻不受影響
  // 終極技：規格 ApplyCooldownReduction 的秒數 ÷ 終極技的冷卻倍率（100／需求）＝「減 N 秒」等於充能 N%
  if (skill.ultimate) { reduceUltimate(world, skill, (seconds * (skill.state.ultReq ?? 0)) / 100); return; }
  const n = ticks(seconds);
  if (skill.maxCharges > 1 && skill.rechargeAt) skill.rechargeAt -= n;
  if (skill.cooldownUntil > world.tick) skill.cooldownUntil = Math.max(world.tick, skill.cooldownUntil - n);
}

/** 依比例縮減「剩餘」冷卻（規格的 cooldown reduction ratio）。 */
export function cutCooldownRatio(world, skill, ratio) {
  if (!skill) return;
  if (skill.ultimate) { reduceUltimate(world, skill, (skill.state.ultLeft ?? 0) * ratio); return; } // 終極技：剩餘充能 × 比例
  const left = Math.max(0, skill.cooldownUntil - world.tick);
  skill.cooldownUntil -= Math.round(left * ratio);
  if (skill.rechargeAt) skill.rechargeAt -= Math.round(Math.max(0, skill.rechargeAt - world.tick) * ratio);
}

/**
 * 規格的「比例減冷卻」（CAST_SYSTEM.md 減冷卻；FLECHE_SYSTEM.md）：減免量＝最大冷卻 × 比例（不是剩餘 × 比例），可跨充能。
 * 本作的 cooldownTotal 已含急速倍率，所以 cooldownTotal × 比例＝規格「未縮放最大冷卻 × 比例」換成實際秒數。（2026-11-30 必做核對 A 組新增）
 */
export function cutCooldownMaxRatio(world, skill, ratio, opts = undefined) {
  if (!skill) return;
  if (skill.ultimate) { reduceUltimate(world, skill, (skill.state.ultReq ?? 0) * ratio, opts); return; } // 終極技：規格 ApplyCooldownReductionByRatio＝需求 × 比例（opts.ignoreLock：存續期間鎖住充能時也照減）
  const n = Math.round((skill.cooldownTotal ?? 0) * ratio);
  if (n <= 0) return;
  if (skill.maxCharges > 1 && skill.rechargeAt) skill.rechargeAt -= n;
  if (skill.cooldownUntil > world.tick) skill.cooldownUntil = Math.max(world.tick, skill.cooldownUntil - n);
}

export const skillReady = (world, skill) => (skill.maxCharges > 1 ? skill.charges > 0 && world.tick >= skill.cooldownUntil : world.tick >= skill.cooldownUntil);

/** 施放完成：觸發鑲在這個技能的精華（暮核、連風環、弦翎…）與角色的施放觸發。 */
export function castComplete(world, hero, skill) {
  for (const fn of skill.onCast ?? []) fn(world, hero, skill);
  for (const fn of hero.hooks.onCast ?? []) fn(world, hero, skill);
}

/** 規格係數 → 基礎傷害數值：(ad·AD + ap·AP + bonusHp·額外生命) × SkillDefault 成長（spec.m）。介面 describe.js 用同一公式。 */
export function specDamage(hero, skill, spec) {
  return ((spec.ad ?? 0) * hero.stats.attackDamage + (spec.ap ?? 0) * hero.stats.abilityPower + (spec.bonusHp ?? 0) * Math.max(0, hero.maxHp - hero.baseMaxHp)) * growth(skill, spec.m ?? 1);
}

/**
 * 規格傷害：base = (ad·AD + ap·AP + hp·額外生命) × 成長。
 * o: { ad, ap, bonusHp, m, type, element, proc, effect, ...其他 dealDamage 欄位 }
 */
export function skillDamage(world, hero, skill, target, o) {
  const base = ((o.ad ?? 0) * hero.stats.attackDamage + (o.ap ?? 0) * hero.stats.abilityPower + (o.bonusHp ?? 0) * Math.max(0, hero.maxHp - hero.baseMaxHp)) * growth(skill, o.m ?? 1);
  const type = o.type ?? ((o.ad ?? 0) > 0 ? "physical" : "magic");
  // 觸發規則（docs/DAMAGE_RULES.md §8）：attackEffect＝攻擊效果強度、proc＝觸發係數、chain＝連鎖傷害（不再觸發命中效果）
  const effect = o.attackEffect ?? o.effect ?? 0;
  return dealDamage(world, {
    ...o, source: hero, target, base, type, proc: o.proc ?? 1,
    ...(o.chain ? { procs: false } : {}),
    tags: { slot: skill.slot, skill: skill.def.behavior, effect, ...(o.chain ? { proc: true } : {}), ...(o.tags ?? {}) },
  });
}
