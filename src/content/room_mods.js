// 房間修飾器（規格 world_modifier_inventory.json 的紀錄＋behavior/csharp/RoomMod_*.cs 與 assets 的數值）。
// 放置照規格（src/run/worldgen/world_modifiers.js）：spawnType 0＝每個候選節點擲骰、1＝round(機率×候選數)、2＝round(機率)；
// isMain／modifiesRewards 互斥；difficultyScaling 1＝乘難度的有利節點倍率。
// 這裡只收錄「本作已實作效果」的修飾器（森林＋靛痕庭）；效果處理在 src/sim/room_mods.js（房內）與 src/run/run.js（獎勵）。
// 其餘修飾器（混沌祭壇類、遙憶、純夢、伏擊…）在 src/content/batches/roommods_more.js（docs/batches/roommods_more.md）。

const mod = (key, record, params, icon) => ({
  id: `roommod.${key}`, kind: "roommod", behavior: `mod_${key}`, nameKey: `roommod.${key}.name`, descKey: `roommod.${key}.desc`,
  sourceRef: record.type, record, params, icon,
});

export const ROOM_MODS = [
  mod("accelerated_time", { type: "RoomMod_AcceleratedTime", spawnType: 0, chance: 0.01, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 3 },
    { daze: 0.75, hero: { attackSpeed: 40, moveSpeed: 35, haste: 80 }, monster: { attackSpeed: 35, moveSpeed: 35, haste: 60 } }, { shape: "wind", hue: "#a0e0ff" }),
  mod("gold_everywhere", { type: "RoomMod_GoldEverywhere", spawnType: 0, chance: 0.01, difficultyScaling: 0, isMain: 1, modifiesRewards: 1, disallowOtherModifiers: 0, visibilityOnWorld: 3 },
    { stones: [9, 11], stoneGold: 10, stoneHits: 3 /* 假設：規格 takeOneDamageOnHit，次數未給 */, monster: { hp: 30, power: 10, moveSpeed: -10 }, deathGold: [4, 6], lesserGold: 0.5 }, { shape: "gem", hue: "#ffd27a" }),
  mod("harder_fight", { type: "RoomMod_HarderFightBetterReward", spawnType: 1, chance: 0.075, difficultyScaling: 0, isMain: 1, modifiesRewards: 1, disallowOtherModifiers: 0, visibilityOnWorld: 0 },
    { hp: 50, power: 60, population: 0.7, size: 1.25, skillBonusLevel: 1, essenceBonusQuality: 50 }, { shape: "crown", hue: "#ffe56d" }),
  mod("spawn_guidance", { type: "RoomMod_SpawnGuidance", spawnType: 1, chance: 0.2, difficultyScaling: 1, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 0 },
    { cost: 30, healRatio: 0.5 }, { shape: "heart", hue: "#8fe0a0" }),
  mod("spawn_well", { type: "RoomMod_SpawnWell", spawnType: 1, chance: 0.2, difficultyScaling: 0, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 0 },
    { skillCostBase: 30, skillCostPerLevel: 10, gemCostBase: 35, gemCostPerQuality: 0.1, gemAddedQuality: 50 }, { shape: "orb", hue: "#8fd8ff" }),
  mod("engulfed_in_flame", { type: "RoomMod_EngulfedInFlame", allowedZones: ["Zone_Forest"], spawnType: 0, chance: 0.013, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 3, minStartDistance: 3 },
    { treeFireChance: 0.5, burnDps: 0.04 /* 假設：站在燃燒的樹旁每秒損失 4% 最大生命 */, burnRadius: 1.6 }, { shape: "flame", hue: "#ff8a3a" }),
  mod("leaf_puppies", { type: "RoomMod_LeafPuppies", allowedZones: ["Zone_Forest"], spawnType: 0, chance: 0.01, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 3 },
    { monster: "enemy.bristlefoot", population: 1.5, size: [0.7, 1.5], hpBase: -20, hpPerSize: 160 }, { shape: "paw", hue: "#a0d070" }),
  mod("lingering_guidance", { type: "RoomMod_LingeringAuraOfGuidance", allowedZones: ["Zone_Forest"], spawnType: 0, chance: 0.01, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 3 },
    { healPct: 2.5, interval: 0.5, strength: 3, lesser: 8, normal: 4, heroFactor: 0.25, shrines: 1, cost: 30, healRatio: 0.5 }, { shape: "leaf", hue: "#a0f0c0" }),
  // ---- 靛痕庭（allowedZones Zone_Ink，docs/spec/INK_ZONE.md §1）----
  mod("anitya", { type: "RoomMod_Anitya", allowedZones: ["Zone_Ink"], spawnType: 2, chance: 6, difficultyScaling: 0, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 2 },
    { prayersForChallenge: 5 }, { shape: "star", hue: "#c8b0ff" }),
  mod("small_soul", { type: "RoomMod_SmallSoul", allowedZones: ["Zone_Ink"], spawnType: 2, chance: 3, difficultyScaling: 0, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 0 },
    { maxStacks: 10, delay: 0.15, gap: 0.1, adRatio: 0.5 }, { shape: "orb", hue: "#d8d0ff" }),
  mod("black_rain", { type: "RoomMod_BlackRain", allowedZones: ["Zone_Ink"], spawnType: 0, chance: 0.01, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 1 },
    { elementalTaken: -0.5, plainTaken: 0.5 }, { shape: "eye", hue: "#7a6ab8" }),
  mod("ink_strike", { type: "RoomMod_InkStrikeWarning", allowedZones: ["Zone_Ink"], spawnType: 0, chance: 0.01, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 1 },
    { initDelay: [2, 4], interval: [5, 12], baseChance: 0.7, spread: 4, warn: 2.8, radius: 7, slow: 0.65, slowTime: 5 }, { shape: "bolt", hue: "#9a86e0" }),
  mod("spawn_miniboss", { type: "RoomMod_SpawnMiniBoss", spawnType: 1, chance: 0.04, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 0 },
    {}, { shape: "crown", hue: "#ffcf7a" }),
  // 被獵人佔領（src/content/hunted.js）：不會隨機放置（規格 chance −1／0），只由獵人佔領時加上（src/run/mapgen.js）
  mod("hunted", { type: "RoomMod_Hunted", spawnType: 0, chance: -1, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 2 },
    {}, { shape: "eye", hue: "#8790d1" }),
  mod("no_merchant", { type: "RoomMod_NoMerchant", spawnType: 0, chance: 0, difficultyScaling: 0, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 0 },
    {}, { shape: "eye", hue: "#c8a070" }),
  mod("merchant_backpack", { type: "RoomMod_MerchantBackpack", spawnType: 2, chance: 0, difficultyScaling: 0, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 2 },
    {}, { shape: "eye", hue: "#c8a070" }),
];

/** 規格難度的「有利節點倍率」（beneficialNodeMultiplier）與「不利節點倍率」。 */
export const NODE_MULTIPLIER = {
  easy: { beneficial: 1.5, harmful: 1 }, normal: { beneficial: 1, harmful: 1 }, hard: { beneficial: 0.8, harmful: 1 }, nightmare: { beneficial: 0.6, harmful: 1 },
  limbo: { beneficial: 0.6, harmful: 1 }, // diffLimbo（同夢魘）
};
