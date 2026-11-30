// 被獵人佔領的房間（規格 portable/HUNTER_PROGRESSION.md；數值＝assets/by_type/RoomMod_Hunted.json、Se_HunterBuff.json＋data/official_parameter_overrides.json）。
// 修飾器替換（佔領時拿掉一個主要修飾器、加 Hunted；商人撤離）在 src/run/mapgen.js；人口、獵人機率、迎接波在 src/run/run.js roomSetup；
// 房內（迎接波、獵人增益、AI 預判）在 src/sim/hunted.js；畫面紅色光暈在 src/render/hunter_fx.js；修飾器紀錄在 src/content/room_mods.js。

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** 修飾器 id（規格 RoomMod_Hunted、RoomMod_NoMerchant、RoomMod_MerchantBackpack）。 */
export const HUNTED_MOD = "roommod.hunted";
export const NO_MERCHANT_MOD = "roommod.no_merchant";
export const BACKPACK_MOD = "roommod.merchant_backpack";

/** RoomMod_Hunted 的公式（x＝整局獵殺等級 currentHuntLevel）。幻象機率 Clamp01(0.1(x−3)) 在 content/mirage_skins.js huntedChance。 */
export const HUNTED = {
  addedHunterChance: (x) => clamp(0.2 + 0.125 * x, 0, 1),
  spawnedPopMultiplier: (x) => clamp(1 + 0.075 * x, 1, 2),
  hunterDamageAmp: (x) => clamp(0.2 + 0.06 * x, 0, 2.5), // 攻擊、能力強度 +%
  hunterHealthAmp: (x) => clamp(0.2 + 0.035 * x, 0, 2), // 最大生命 +%
  hunterSizeMultiplier: (x) => clamp(1 + 0.065 * x, 1, 1.35), // 外圈半徑與畫面大小
  smartMonsterRatio: (x) => clamp(0.1 * (x - 1), 0, 0.6), // AI 預判覆寫的機率
  // 假設（規格 RoomMonsters 的呼叫順序）：一般波次的 onAfterSpawn 早於擲 HunterBuff，照字面波次獵人拿不到上面的生命／攻擊／體型；
  // 規格 HUNTER_PROGRESSION.md 標「需按各入口順序驗收」。本作照使用者交代給波次獵人也套這些加成；改 false 就是字面行為。
  statBonusOnWaveHunters: true,
};

/** Se_HunterBuff（官方覆寫值）：移速 +10%、攻速 +15%、技能急速 +40；被它標記的怪物不掉金幣與經驗（PickupManager.HandleDeathDrop）。 */
export const HUNTER_BUFF = { moveSpeed: 10, attackSpeed: 15, abilityHaste: 40 };

/**
 * 迎接波（RoomMonsters.WelcomingSpawnRoutine）：進被佔領的節點（含回訪）先等 0.5–1 秒，有主要修飾器且第一次進入再等 1.25 秒；
 * 用一般刷怪規則、初始延遲 ×0.1、人口 × 房間面積曲線（GameplayExperienceSettings welcomingSpawnPopMultiplierByArea）× Hunted 人口倍率。
 * 迎接中出口鎖住。
 */
export const WELCOMING = {
  delay: [0.5, 1], mainModDelay: 1.25, initDelayMultiplier: 0.1,
  popByArea: [
    { time: 0, value: 0.3, inSlope: 0.0005, outSlope: 0.0005 },
    { time: 200, value: 0.4, inSlope: -1.3241909e-5, outSlope: -1.3241909e-5 },
    { time: 512, value: 0.8, inSlope: 0.00376249, outSlope: 0.00376249 },
    { time: 580, value: 1, inSlope: 0.00294118, outSlope: 0.00294118 },
  ],
};

/** 商人撤離留下的背包（Shrine_Merchant_Backpack，官方覆寫）：清房才能撿，40% 一個記憶、否則一個精華，0.35 秒後掉出。 */
export const MERCHANT_BACKPACK = { spawnSkillRatio: 0.4, spawnDelay: 0.35 };
