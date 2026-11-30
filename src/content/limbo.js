// 靈薄獄（Limbo）的數值：規格 GameMod_Limbo（assets/by_type/GameMod_Limbo.json 的預製值；官方覆寫是 null，所以不用 C# 預設）。
// 一局層在 src/run/limbo.js（開局、價格、獵人、房間設定、紀錄、開局條件）；房內在 src/sim/limbo.js；大廳卡片 src/ui/limbo_card.js。
// 深度 1–6（GetMaxDepths）；每一層包含前面所有層的懲罰。難度固定用 diffLimbo（src/run/difficulty.js DIFFICULTIES.limbo）。
// 文字在 locale.js（limbo.*）；說明用 {欄位} 佔位，數值從這裡填（src/ui/limbo_card.js limboPenaltyLines）。

export const LIMBO_MAX_DEPTH = 6; // 規格 GameMod_Limbo.GetMaxDepths

export const LIMBO = Object.freeze({
  atkMovSpdPerDepth: 2, // 一般怪物（非首領／小頭目）攻速、移速 +2%×深度
  atkMovSpdPerDepthMax: 10, // 上限 +10%
  d1SkillHaste: 40, // 深度 1：所有怪物技能急速 +40（加在難度的 +25 上）
  d1HuntSpeedAmp: 0.2, // 深度 1：獵人擴散 ×1.2（ZoneManager.hunterSpreadMultiplier）
  d2DamageAmp: 0.15, // 深度 2：所有怪物攻擊／能力強度 +15%（與難度的 +32% 相加）
  d2Armor: 45, // 深度 2：所有怪物護甲 +45
  d3GoldPriceAmp: 0.25, // 深度 3：金幣花費 ×1.25（商人、指引祭壇、末日之口、昇華祭壇）
  d3ExpReduction: 0.2, // 深度 3：獲得經驗 ×0.8
  d3ShieldReduction: 0.35, // 深度 3：英雄受到的護盾 ×0.65
  d4MirageSkinChance: 0.1, // 深度 4：每個房間幻膚機率 +10%（幻膚開著時才有作用）
  d4ElementalDurationAmp: 0.4, // 深度 4：元素狀態持續時間 ×1.4（敵我都是）
  d5BossAtkSpd: 20, // 深度 5：首領與小頭目攻速 +20%
  d5BossMovSpd: 20, // 深度 5：首領與小頭目移速 +20%
  // 深度 6：首領與小頭目打到英雄（火焰燃燒除外）→ 迷惘 近戰 30 層／遠程 90 層（GameMod_Limbo.OnActorAdd，寫死在程式裡）
  d6DelusionMelee: 30,
  d6DelusionRanged: 90,
});

/** 這個深度一般怪物的攻速／移速加成（百分比）。 */
export const limboMonsterSpeed = (depth) => Math.min(LIMBO.atkMovSpdPerDepth * depth, LIMBO.atkMovSpdPerDepthMax);
