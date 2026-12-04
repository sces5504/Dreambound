// 終極技能的戰鬥充能（規格 SkillTrigger.cs：ShouldTickCooldown、ChargeUltimate 與它的四個來源）。
// 終極技放完後「不隨時間冷卻」，改靠戰鬥充能：普攻命中、對怪物造成傷害、擊殺、受到傷害。充滿就能再放。
// 需求＝技能資料 params.cooldown（規格 configs[0].cooldownTime；使用者調整 2026-11-30：全部減半，資料裡標「使用者調整」）。
// 呼叫者：skills/skill_common.js（開始冷卻、各種減冷卻）、combat.js（充能來源）、hero.js（建立英雄時接上跨房保存）、
//         stars_more_skill.js（星座改技能類型）、ui/hud.js（充能進度）。

import { ticks } from "./world.js";
import { heroById } from "./heroes.js";
import { monsterType } from "./progression.js";

/** 充能中的 cooldownUntil：很大的 tick，所有「冷卻中？」的判斷都成立；充滿時改回目前 tick。 */
export const CHARGING = 2 ** 40;

// 規格常數（SkillTrigger.cs 1–40 行；已乘過 Ult_GlobalChargeMultiplier 0.85，不要再乘）
const PER_ATTACK_HIT = 0.2125; // Ult_PerDealtAttack × 普攻強度
const PER_DEALT = 0.2125, PER_DEALT_ELEMENTAL = 0.0425; // 每一段傷害（元素狀態的持續傷害只給 0.0425）
const PER_DEALT_HP_RATIO = { lesser: 0.1275, normal: 0.255, miniBoss: 12.75, boss: 25.5 }; // ×（傷害 ÷ 怪物最大生命）
const PER_KILL = { lesser: 0.1275, normal: 0.6375, miniBoss: 12.75, boss: 42.5 };
const PER_TAKEN = 0.2125, PER_TAKEN_ELEMENTAL = 0.0425, PER_TAKEN_HP_RATIO = 25.5; // 受傷：×（傷害 ÷ 英雄不含加成的最大生命）

/** 規格 obj.actor is ElementalStatusEffect：本作只有燃燒（el_fire）的跳傷是元素狀態造成的傷害。 */
const elementalStatus = (hit) => hit.tags?.skill === "burn";
const isMonster = (e) => e?.type === "enemy" && e.team === "enemy";

/** 這一下傷害屬於哪個英雄（英雄本人，或英雄的召喚物 ownerId）。 */
function heroOf(world, source) {
  if (!source) return null;
  if (source.type === "hero") return source;
  return source.ownerId ? heroById(world, source.ownerId) : null;
}

/** 終極技的冷卻倍率（規格 sbCooldownMultiplier × 技能急速；沒有等級急速：GameManager.GetGainedSkillHastePerSkillLevel 對終極技回 0）。 */
function chargeDivisor(skill) {
  let k = 1;
  for (const m of Object.values(skill.cdMults ?? {})) k *= m;
  return k / (1 + (skill.haste ?? 0) / 100);
}

/** 建立英雄後（星座、精華都套完）：接上跨房保存（skill.state.ultLeft 走 persistKeys → run.itemState，依 uid）並還原充能中的狀態。 */
export function initUltimate(world, hero, skill) {
  if (!skill.ultimate) return;
  const keys = skill.params.persistKeys ?? skill.def.persistKeys ?? [];
  if (!keys.includes("ultLeft")) skill.params.persistKeys = [...keys, "ultLeft"];
  const st = skill.state;
  if (st.ultLeft > 0) {
    st.ultReq = Math.max(0.01, skill.params.cooldown ?? 1);
    st.ultLeft = Math.min(st.ultLeft, st.ultReq);
    skill.cooldownUntil = CHARGING;
  }
}

/** 放完終極技：充能歸零，從頭累積（startCooldown 對終極技改走這裡）。lockSeconds＝效果存續期間不充能（規格 lockCooldownUntilKilled）。 */
export function startUltimateCharge(world, skill, requirement, lockSeconds = 0) {
  const st = skill.state;
  st.ultReq = Math.max(0.01, requirement);
  st.ultLeft = st.ultReq;
  st.ultLockUntil = lockSeconds > 0 ? world.tick + ticks(lockSeconds) : 0;
  skill.cooldownUntil = CHARGING;
  skill.cooldownTotal = ticks(st.ultReq); // 只給讀 cooldownTotal 的舊程式一個合理值；終極技的進度看 ultLeft／ultReq
}

/** 效果存續期間不充能（實例還在時規格鎖冷卻：_configCooldownLocks）。 */
export function lockUltimateCharge(world, skill, seconds) {
  if (!skill?.ultimate) return;
  skill.state.ultLockUntil = Math.max(skill.state.ultLockUntil ?? 0, world.tick + ticks(seconds));
}

/** 充能中？（HUD 與減冷卻用）。被外部重設（測試 nocd、星座重置…）時 cooldownUntil 會 ≤ 目前 tick ＝ 視為充滿。 */
export function ultimateCharging(world, skill) {
  return !!(skill?.ultimate && skill.state.ultLeft > 0 && skill.cooldownUntil > world.tick);
}

/** 0–1：已充能比例（HUD 畫填滿）。鎖住時回 0。 */
export function ultimateProgress(world, skill) {
  const st = skill.state;
  if (!ultimateCharging(world, skill)) return 1;
  if (world.tick < (st.ultLockUntil ?? 0)) return 0;
  return Math.max(0, Math.min(1, 1 - st.ultLeft / Math.max(0.01, st.ultReq ?? 1)));
}

/** 每 tick（skill_common.tickCharges）：外部把冷卻重設了 → 充滿；其他寫法（+= 鎖定時間）讓它留在充能中。 */
export function syncUltimate(world, skill) {
  const st = skill.state;
  if (!(st.ultLeft > 0)) {
    // 已充滿，但有人把「充能中」的值寫回來（例：首領鎖槽 zone_special_polaris_kit 解鎖時還原鎖前的 cooldownUntil）→ 維持可施放
    if (skill.cooldownUntil >= CHARGING) skill.cooldownUntil = world.tick;
    return;
  }
  if (skill.cooldownUntil <= world.tick) { st.ultLeft = 0; st.ultLockUntil = 0; return; }
  if (skill.cooldownUntil > CHARGING) skill.cooldownUntil = CHARGING; // 處理器在 startCooldown 後又 += 鎖定時間（已改用 ultLockUntil）
}

/** 直接扣掉 units（未縮放的需求單位）。減冷卻類效果用；鎖住時無效（規格：實例結束才開始冷卻，之前的減免會被蓋掉）。 */
export function reduceUltimate(world, skill, units, { ignoreLock = false } = {}) {
  const st = skill.state;
  // ignoreLock：規格 ApplyCooldownReductionByRatio 不看鎖定（鎖定只是暫停充能）；預設照舊，鎖住時不減
  if (!ultimateCharging(world, skill) || !(units > 0) || (!ignoreLock && world.tick < (st.ultLockUntil ?? 0))) return;
  st.ultLeft -= units;
  if (st.ultLeft <= 1e-6) { st.ultLeft = 0; st.ultLockUntil = 0; skill.cooldownUntil = world.tick; }
}

/** 規格 ChargeUltimate(percentage)：除以技能冷卻倍率（＝急速、獨立冷卻加成、星座「終極充能速度」都會加快）。 */
export function chargeUltimates(world, hero, amount) {
  if (!hero?.skills || !(amount > 0)) return;
  for (const skill of Object.values(hero.skills)) {
    if (!skill?.ultimate || !(skill.state.ultLeft > 0)) continue;
    reduceUltimate(world, skill, (amount * (1 + (hero.ultChargeSpeed ?? 0))) / chargeDivisor(skill));
  }
}

/**
 * combat.dealDamage 每一段結算後呼叫。amount＝這一下的傷害（含被護盾吸收的部分）。
 * 規格 EntityEventOnAttackHit（只有普攻 DoBasicAttackHit）、ActorEventOnDealDamage（對怪物）、EntityEventOnTakeDamage（英雄受傷，任何來源）。
 */
export function chargeFromDamage(world, hit, source, target, amount) {
  const hero = heroOf(world, source);
  if (hero && isMonster(target)) {
    let gain = (elementalStatus(hit) ? PER_DEALT_ELEMENTAL : PER_DEALT) + (amount / Math.max(1, target.maxHp ?? 1)) * PER_DEALT_HP_RATIO[monsterType(target)];
    if (hit.tags?.basic && source === hero) gain += PER_ATTACK_HIT; // 假設：本作普攻的強度一律 1（規格 strength＝普攻傷害倍率）
    chargeUltimates(world, hero, gain);
  }
  if (target.type === "hero") {
    const gain = (elementalStatus(hit) ? PER_TAKEN_ELEMENTAL : PER_TAKEN) + (PER_TAKEN_HP_RATIO * amount) / Math.max(1, target.baseMaxHp ?? target.maxHp ?? 1);
    chargeUltimates(world, target, gain);
  }
}

/** combat.killEntity：英雄（或召喚物）擊殺怪物。 */
export function chargeFromKill(world, target, killer) {
  const hero = heroOf(world, killer);
  if (hero && isMonster(target)) chargeUltimates(world, hero, PER_KILL[monsterType(target)]);
}
