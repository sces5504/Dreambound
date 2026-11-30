// 內容批次「roommods_more」（規格資料夾補齊，2026-11-27 夜）：其餘房間修飾器的資料與文字。
// 規格：portable/world_modifier_inventory.json 的紀錄（record 由腳本從 JSON 抄出）＋behavior/csharp/RoomMod_*.cs、Shrine_*.cs、Se_*.cs 與 assets 的數值。
// 房內效果在 src/sim/batches/roommods_more.js；道具、獎勵、混沌祭壇、詛咒在 src/run/run.js（roomMods 段）；互動在 src/run/session.js。
// 名稱全部是本作命名（規格包沒有這些修飾器的原創名稱）。格式見 src/content/batches/index.js 檔頭。

const mod = (key, record, params, icon) => ({
  id: `roommod.${key}`, kind: "roommod", behavior: `mod_${key}`, nameKey: `roommod.${key}.name`, descKey: `roommod.${key}.desc`,
  sourceRef: record.type, record, params, icon,
});
const ANY = [0, Infinity]; // zoneIndexRange（規格 x..y，y＝int.MaxValue）

const definitions = [
  // ---- 任務起點與它生成的房間 ----
  mod("stray_memory", { type: "RoomMod_StrayMemory_StartProp", spawnType: 1, chance: 0.017, difficultyScaling: 0, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 2, zoneIndexRange: ANY },
    { distance: [2, 4] }, { shape: "star", hue: "#b8c8ff" }),
  mod("fallen_star", { type: "RoomMod_FallenStar", spawnType: 0, chance: 0, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 1, zoneIndexRange: ANY },
    // hp／power／population 由 encounters.js 套到敵人（規格 Se_FallenStar_MonsterReinforcement、spawnPopMultiplier）
    { hp: 50, power: 60, population: 1.5, choices: 3 }, { shape: "star", hue: "#ffe0a0" }),
  mod("challenging_fight", { type: "RoomMod_ChallengingFight", spawnType: 0, chance: 0, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 2, zoneIndexRange: ANY },
    { population: 1.25, miniBossCount: 2 }, { shape: "crown", hue: "#ff9a7a" }),

  // ---- 房間結構 ----
  mod("ambush", { type: "RoomMod_Ambush", spawnType: 0, chance: 0.01, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 1, zoneIndexRange: [1, Infinity] },
    {
      spawnerHp: 1500, interval: 12, firstCast: 1.5 /* 假設：開房 1.5 秒後第一次召喚 */, waveCounts: [3, 3, 2, 2, 2, 2], spawnDistance: [5, 10], daze: 0.7,
      perWave: { hp: 6, hpGrowth: 1.03, ad: 8, attackSpeed: 8, moveSpeed: 4, moveSpeedMax: 120 },
      hunterBuff: { moveSpeed: 10, attackSpeed: 15 }, hunterHp: [0.2, 0.035], hunterDamage: [0.2, 0.06],
      aliveCap: 12, // 假設：規格以「已生成人口 > 上限×1.5」停止召喚；本作用場上隻數
      rewardDelay: 1.5,
    }, { shape: "eye", hue: "#8790d1" }),
  mod("distant_memories", { type: "RoomMod_DistantMemories", spawnType: 0, chance: 0.005, difficultyScaling: 0, isMain: 1, modifiesRewards: 1, disallowOtherModifiers: 1, visibilityOnWorld: 1, zoneIndexRange: ANY },
    { spawnDensity: 450, delay: 1.2, phantomSlow: 0.5, stoneHits: 15 /* 假設：規格 takeOneDamageOnHit，生命未給 */, minPhantoms: 2 }, { shape: "eye", hue: "#97261e" }),
  mod("pure_dream", { type: "RoomMod_PureDream", spawnType: 0, chance: 0.01, difficultyScaling: 0, isMain: 1, modifiesRewards: 1, disallowOtherModifiers: 0, visibilityOnWorld: 1, zoneIndexRange: ANY },
    {
      stones: [2, 4], stoneHits: 3 /* 假設 */, stoneDust: [16, 2], // 夢塵石：16+2×區域索引
      statues: [3, 4], statueHp: -50, statueScale: [1.2, 1.3], statueDust: [5, 15],
      monster: { hp: 30, power: 10, moveSpeed: -10 }, deathDust: [1, 2], lesserDust: 0.5,
    }, { shape: "orb", hue: "#00c1ff" }),

  // ---- 房內規則 ----
  mod("inversion_sigil", { type: "RoomMod_InversionSigil", spawnType: 0, chance: 0.005, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 1, zoneIndexRange: ANY },
    {}, { shape: "spin", hue: "#e8e8f0" }),
  mod("unstable_veil", { type: "RoomMod_UnstableVeilOfTime", spawnType: 0, chance: 0.0075, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 1, zoneIndexRange: ANY },
    { good: 0.15, bad: 5 }, { shape: "wind", hue: "#c9ffbc" }),
  mod("warping_field", { type: "RoomMod_WarpingField", spawnType: 0, chance: 0.005, difficultyScaling: 0, isMain: 1, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 1, zoneIndexRange: ANY },
    { distance: [3, 5], chancePerTick: 0.01, duration: 0.25 }, { shape: "wind", hue: "#ffcdcd" }),
  mod("stardust_everywhere", { type: "RoomMod_StardustEverywhere", spawnType: 0, chance: 0.005, difficultyScaling: 0, isMain: 1, modifiesRewards: 1, disallowOtherModifiers: 0, visibilityOnWorld: 1, zoneIndexRange: ANY },
    {
      crystals: 20, amount: 5, dustPerStardust: 0.4, // 本作設計：本作沒有星塵貨幣，星塵 5 換成夢塵 2
      targetedChance: 0.1, targetedRange: [0, 5], nonTargetedRange: [5, 15], fallInterval: [0.1, 1.5],
      damageRatio: 0.16, monsterMult: 2, delay: 1, radius: 1.5, // 半徑為假設（規格 InstantDamageInstance 未給範圍）
    }, { shape: "star", hue: "#ff2e6f" }),

  // ---- 祭壇（道具）----
  mod("blessed_guidance", { type: "RoomMod_SpawnBlessedGuidance", spawnType: 1, chance: 0.025, difficultyScaling: 0, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 1, visibilityOnWorld: 0, zoneIndexRange: ANY },
    { cost: 0, healRatio: 1 }, { shape: "heart", hue: "#ffe8a0" }),
  mod("pot_of_greed", { type: "RoomMod_SpawnPotOfGreed", spawnType: 1, chance: 0.02, difficultyScaling: 0, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 0, zoneIndexRange: ANY },
    { count: [4, 5], goldMult: 0.1 }, { shape: "gem", hue: "#ffc04a" }),
  mod("spawn_disintegration", { type: "RoomMod_SpawnDisintegration", spawnType: 1, chance: 0.03, difficultyScaling: 0, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 0, zoneIndexRange: ANY },
    { goldMult: 0.275, perUse: 0.3, maxUses: 5, hpCostBase: 25, hpCostPerUse: 15, hpCostMax: 90 }, { shape: "fist", hue: "#e07a5a" }),
  mod("hidden_stash", { type: "RoomMod_SpawnHiddenStash", spawnType: 0, chance: 0.0025, difficultyScaling: 0, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 1, zoneIndexRange: ANY },
    { jackpot: 6, goldRange: [0.8, 1.5], bonusSkillLevel: 5 }, { shape: "book", hue: "#d8b060" }),
  mod("spawn_destiny", { type: "RoomMod_SpawnDestiny", spawnType: 1, chance: 0.03, difficultyScaling: 0, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 0, zoneIndexRange: ANY },
    { rerollQualityCost: 0.35, costAmpPerUse: 0.25, minCost: 20 }, { shape: "gem", hue: "#529dff" }),
  mod("maw_of_doom", { type: "RoomMod_SpawnMawOfDoom", spawnType: 1, chance: 0.015, difficultyScaling: 0, isMain: 0, modifiesRewards: 1, disallowOtherModifiers: 0, visibilityOnWorld: 0, zoneIndexRange: ANY },
    { costPerUse: 20, destroyPerUse: 0.08, destroyMax: 0.5, gemDestroyDiscount: 0.03, gemAddedQuality: 50 }, { shape: "paw", hue: "#9a5cff" }),
  mod("spawn_ascension", { type: "RoomMod_SpawnAscension", spawnType: 1, chance: 0.015, difficultyScaling: 0, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 0, zoneIndexRange: [1, Infinity] },
    { cost: { common: 30, rare: 60, epic: 120, legendary: 150, unique: 30 }, costPerUse: 0.1, maxUses: 4 }, { shape: "crown", hue: "#ffba1c" }),
  mod("spawn_hatred", { type: "RoomMod_SpawnHatred", spawnType: 1, chance: 0.04, difficultyScaling: 0, isMain: 0, modifiesRewards: 1, disallowOtherModifiers: 0, visibilityOnWorld: 0, zoneIndexRange: ANY },
    {
      strengthChances: [1000000, 0.2, 0.2, 0.1], choiceCount: 3, // 0 無、1 輕、2 重、3 極（越小越容易被刪掉）
      weights: { gold: 1, dust: 1, skill: 1, gem: 1.25, chaos: 1 }, goldMultipliers: [0.5, 0.8, 1.2, 1.6], dustMultipliers: [0.8, 1.5, 2.4, 3.3], deviation: 0.15,
      bonusLevel: 1, bonusQuality: 50,
      curseKills: [[28, 2], [34, 3], [50, 3]], curseTravel: [3, 4, 4], // 解除條件（規格 Shrine_Hatred.DoCurse）：擊殺數＝基礎＋區域索引×係數，或走過的房間數
    }, { shape: "flame", hue: "#c8304a" }),
];

/** 規格資源順序（world_modifier_inventory.json 的 order）：run.js 依這個順序跑修飾器放置（同節點互斥時先放的贏）。 */
export const SPEC_ORDER = ["RoomMod_CorruptedChaos_AuraOfPain", "RoomMod_CallOfTheRavenous", "RoomMod_FragmentOfRadiance_MysteriousPlace", "RoomMod_FragmentOfRadiance_StartProp", "RoomMod_FallenStar", "RoomMod_StrayMemory_StartProp", "RoomMod_TheConsortOfNight_Raven", "RoomMod_TheConsortOfNight_Raven_Marker", "RoomMod_ChallengingFight", "RoomMod_SuspiciousTreasureLocation", "RoomMod_Tutorial_Voice", "RoomMod_GuidingCompass_SpawnRift", "RoomMod_SpawnJonasChamberRift", "RoomMod_AcceleratedTime", "RoomMod_Ambush", "RoomMod_DistantMemories", "RoomMod_GoldEverywhere", "RoomMod_HarderFightBetterReward", "RoomMod_InversionSigil", "RoomMod_PureDream", "RoomMod_SpawnAltarOfCleansing", "RoomMod_SpawnAscension", "RoomMod_SpawnBlessedGuidance", "RoomMod_SpawnDestiny", "RoomMod_SpawnDisintegration", "RoomMod_SpawnEntanglement", "RoomMod_SpawnGuidance", "RoomMod_SpawnHatred", "RoomMod_SpawnHiddenStash", "RoomMod_SpawnMawOfDoom", "RoomMod_SpawnMirrorOfRemorse", "RoomMod_SpawnParadox", "RoomMod_SpawnPotOfGreed", "RoomMod_SpawnWell", "RoomMod_StardustEverywhere", "RoomMod_UnstableVeilOfTime", "RoomMod_WarpingField", "RoomMod_DarkCondensationZone", "RoomMod_VeilOfDark", "RoomMod_SymbioteHabitat", "RoomMod_ToxicArea", "RoomMod_UnstableRatSwarm", "RoomMod_EngulfedInFlame", "RoomMod_LeafPuppies", "RoomMod_LingeringAuraOfGuidance", "RoomMod_Anitya", "RoomMod_BlackRain", "RoomMod_InkStrikeWarning", "RoomMod_SmallSoul", "RoomMod_FireDevil", "RoomMod_MeteoricLife", "RoomMod_RiskOfMeteors", "RoomMod_GazeOfErebos", "RoomMod_GravityTraining", "RoomMod_StarCookie", "RoomMod_ArcticTerritory", "RoomMod_SpawnPileOfSnow", "RoomMod_Limbo_Decorator", "RoomMod_Artifact", "RoomMod_DreamTeller", "RoomMod_GiftMerchant", "RoomMod_HeroSoul", "RoomMod_Hunted", "RoomMod_MerchantBackpack", "RoomMod_NoMerchant", "RoomMod_SpawnMiniBoss"];

/**
 * 混沌祭壇（規格 Shrine_Chaos.json：稀有度權重、每稀有度的獎勵池、3 選 1）。
 * 直接屬性：生命、攻擊力、能力強度、技能急速、護甲加平值；攻速加百分比。升級：記憶 +等級、精華 +品質。
 * 本作設計：升級類選項自動套到「等級最低的記憶／品質最低的精華」（本作沒有混沌祭壇的選取介面）。
 */
export const CHAOS = {
  choices: 3,
  chance: { common: 0.4, rare: 0.325, epic: 0.225, legendary: 0.05 },
  highChance: { common: 0, rare: 0, epic: 0.8, legendary: 0.2 },
  pools: {
    common: [["maxHp", 60], ["ad", 6], ["attackSpeed", 10], ["ap", 5], ["haste", 8], ["armor", 4]],
    rare: [["maxHp", 120], ["ad", 9], ["attackSpeed", 15], ["ap", 8], ["haste", 13], ["armor", 8]],
    epic: [["maxHp", 220], ["ad", 17], ["attackSpeed", 20], ["ap", 12], ["haste", 18], ["upgradeGem", 80], ["upgradeSkill", 1], ["armor", 12]],
    legendary: [["maxHp", 400], ["ad", 27], ["attackSpeed", 35], ["ap", 20], ["haste", 30], ["upgradeGem", 180], ["upgradeSkill", 2], ["armor", 25]],
  },
};

/**
 * 腐化的混沌祭壇（規格 Shrine_CorruptedChaos＋Se_Shrine_Chaos_StatBonus）：遙遠的記憶的獎勵，3 選 1。
 * 本作只收錄能套到本作英雄的 6 種（多一個精華插槽、普攻第幾下、射程、寒冷增幅、光暗層數上限本作沒有對應系統）。
 */
export const CORRUPTED = {
  choices: 3,
  pool: [["dodgeHaste", 1, 20], ["dodgeCharge", 0.7, 1], ["critChance", 1, 0.25], ["fireAmp", 1, 0.3], ["maxLevel", 1, 3], ["moveHaste", 1, 5]], // [種類, 權重, 數值]
};

/** 詛咒（規格 Se_Curse_*，數值依強度 輕／重／極）：憎恨祭壇。本作只收錄能套用的 8 種，其餘見交接文件。 */
export const CURSES = {
  brain_fog: { weight: 1, hp: [7, 10, 15], ad: [7, 10, 15], ap: [7, 10, 15], armor: [7, 12, 20], attackSpeed: [7, 10, 15] },
  lethargy: { weight: 1, dealt: [0.1, 0.2, 0.3] },
  fragmented_being: { weight: 1, taken: [0.4, 0.8, 2] },
  fragility: { weight: 1, threshold: [0.3, 0.4, 0.6] },
  unstable_energy: { weight: 1, selfDamage: [0.02, 0.05, 0.08] },
  hallucinatory: { weight: 1, healCut: [0.4, 0.6, 0.9] },
  fate_of_greed: { weight: 1, goldLoss: [0.03, 0.06, 0.1], cooldown: 2 },
  vain_dream: { weight: 1, dustLoss: [0.03, 0.06, 0.1], cooldown: 2 },
};

const KEYS = definitions.map((d) => d.id.slice("roommod.".length));
const behaviors = Object.fromEntries(KEYS.map((k) => [`mod_${k}`, { kinds: ["roommod"], validate: () => [] }]));

const locale = {
  "roommod.stray_memory.name": "迷憶石", // 本作命名
  "roommod.stray_memory.desc": "清房後出現一塊迷憶石（F 觸碰）：地圖上 {p.distance.0}–{p.distance.1} 步外的一個房間會變成「墜星」。",
  "roommod.fallen_star.name": "墜星", // 本作命名
  "roommod.fallen_star.desc": "敵人生命 +{p.hp}%、強度 +{p.power}%、數量 ×{p.population}；清房後的墜星祭壇可以換一個本角色的其他被動。",
  "roommod.challenging_fight.name": "強敵試煉", // 本作命名
  "roommod.challenging_fight.desc": "最後一波改為 {p.miniBossCount} 隻小頭目，敵人數量 ×{p.population}（貪婪之壺的代價）。",
  "roommod.ambush.name": "伏擊", // 本作命名
  "roommod.ambush.desc": "房間深處有一座伏擊召喚陣（生命 {p.spawnerHp}）：每 {p.interval} 秒召來越來越強的獵手。打碎它就清房，掉出混沌祭壇；沒有一般祭壇。",
  "roommod.distant_memories.name": "遙憶", // 本作命名
  "roommod.distant_memories.desc": "沒有戰鬥：房裡遊蕩著打不倒的幻影（移速 −50%）。打碎出口旁的夢魘之石，幻影消散，出現腐化的混沌祭壇；沒有一般祭壇。",
  "roommod.pure_dream.name": "純夢", // 本作命名
  "roommod.pure_dream.desc": "沒有一般祭壇：敵人生命 +{p.monster.hp}%、強度 +{p.monster.power}%，倒下掉夢塵；房裡還有夢塵石與不會動的夢之雕像（打碎掉更多夢塵）。",
  "roommod.inversion_sigil.name": "逆印", // 本作命名
  "roommod.inversion_sigil.desc": "房內所有傷害的元素反轉（火↔寒、光↔暗）；沒有元素的傷害隨機帶上一種元素。",
  "roommod.unstable_veil.name": "亂時帷", // 本作命名
  "roommod.unstable_veil.desc": "每個生物隨機一個技能冷卻 ×{p.good}，其餘技能冷卻 ×{p.bad}。",
  "roommod.warping_field.name": "扭曲力場", // 本作命名
  "roommod.warping_field.desc": "清房前，所有生物會不時被扭到 {p.distance.0}–{p.distance.1} 格外（英雄扭曲中無敵）。",
  "roommod.stardust_everywhere.name": "星塵遍地", // 本作命名
  "roommod.stardust_everywhere.desc": "房裡散落 {p.crystals} 顆星塵（走過去撿，每顆換 2 夢塵）；清房前星屑不斷落下，命中造成 {pct.damageRatio} 最大生命傷害（敵人加倍）。",
  "roommod.blessed_guidance.name": "祝福指引", // 本作命名
  "roommod.blessed_guidance.desc": "房內有一座祝福指引祭壇：免費回滿生命（一次）。",
  "roommod.pot_of_greed.name": "貪婪之壺", // 本作命名
  "roommod.pot_of_greed.desc": "房內有一個貪婪之壺（F）：立刻倒出幾袋金幣，但下一個普通戰鬥房會變成「強敵試煉」。",
  "roommod.spawn_disintegration.name": "崩解祭壇", // 本作命名
  "roommod.spawn_disintegration.desc": "房內有一座崩解祭壇（F，最多 {p.maxUses} 次）：付出 {p.hpCostBase}% 起、每次多 {p.hpCostPerUse}% 的生命換金幣，越用給越多。",
  "roommod.hidden_stash.name": "秘藏", // 本作命名
  "roommod.hidden_stash.desc": "清房後出現一個秘藏（F）：隨機掉出三件高稀有度的記憶／精華、或金幣夢塵加一顆精華。",
  "roommod.spawn_destiny.name": "命運祭壇", // 本作命名
  "roommod.spawn_destiny.desc": "清房後出現命運祭壇：F 領取它展示的精華；站在旁邊開編輯面板（Ctrl）點精華的「升級」＝獻祭品質換一顆不同的精華（稀有度至少相同）。",
  "roommod.maw_of_doom.name": "末日之口", // 本作命名
  "roommod.maw_of_doom.desc": "沒有一般祭壇；清房後出現末日之口：站在旁邊開編輯面板（Ctrl）點「升級」用金幣升級記憶或精華，次數越多越貴、越可能被吞掉。",
  "roommod.spawn_ascension.name": "昇華祭壇", // 本作命名
  "roommod.spawn_ascension.desc": "清房後出現昇華祭壇：站在旁邊開編輯面板（Ctrl）點「升級」付金幣，把記憶或精華換成高一級稀有度的隨機同類（最多 {p.maxUses} 次）。",
  "roommod.spawn_hatred.name": "憎恨祭壇", // 本作命名
  "roommod.spawn_hatred.desc": "沒有一般祭壇；清房後的憎恨祭壇讓你選詛咒強度（無／輕／重／極）：越重的詛咒換越好的獎勵，詛咒在擊殺或走過幾個房間後解除。",

  // 道具互動提示
  "ui.prompt.rmm.pot": "貪婪之壺：倒出金幣（之後的戰鬥會更難）",
  "ui.prompt.rmm.disintegration": "崩解祭壇：付 {n}% 生命換金幣（剩 {m} 次）",
  "ui.prompt.rmm.stash": "秘藏：打開",
  "ui.prompt.rmm.destiny": "命運祭壇：領取「{name}」；Ctrl 編輯面板點精華「升級」＝獻祭重抽（扣 {n} 品質）",
  "ui.prompt.rmm.destinyEmpty": "命運祭壇：已領取；Ctrl 編輯面板點精華「升級」＝獻祭重抽（扣 {n} 品質）",
  "ui.prompt.rmm.maw": "末日之口：Ctrl 開編輯，點「升級」（{n} 金幣、吞掉機率 {p}%）",
  "ui.prompt.rmm.ascension": "昇華祭壇：Ctrl 開編輯，點「升級」換成更高稀有度（剩 {m} 次）",
  "ui.prompt.rmm.strayMemory": "迷憶石：觸碰（一個遠方的房間會變成墜星）",
  "ui.prompt.rmm.hatredReward": "憎恨的獎賞：領取",
  "ui.prompt.rmm.locked": "清房後才能使用",
  "ui.prompt.rmm.choice": "選擇：{text}",
  // 選項文字
  "rmm.chaos.maxHp": "最大生命 +{n}", "rmm.chaos.ad": "攻擊力 +{n}", "rmm.chaos.ap": "能力強度 +{n}", "rmm.chaos.attackSpeed": "攻速 +{n}%",
  "rmm.chaos.haste": "技能急速 +{n}", "rmm.chaos.armor": "護甲 +{n}", "rmm.chaos.upgradeGem": "品質最低的精華 +{n} 品質", "rmm.chaos.upgradeSkill": "等級最低的記憶 +{n} 級",
  "rmm.corrupted.dodgeHaste": "迴避急速 +{n}", "rmm.corrupted.dodgeCharge": "迴避充能 +{n}", "rmm.corrupted.critChance": "暴擊率 +{pct}",
  "rmm.corrupted.fireAmp": "燃燒傷害 +{pct}", "rmm.corrupted.maxLevel": "立刻升 {n} 級", "rmm.corrupted.moveHaste": "移速 +{n}%、技能急速 +{n}",
  "rmm.hatred.0": "不受詛咒（普通獎賞）", "rmm.hatred.1": "輕度詛咒（較好的獎賞）", "rmm.hatred.2": "重度詛咒（高稀有度獎賞）", "rmm.hatred.3": "極度詛咒（史詩以上獎賞）",
  "rmm.identity": "換成被動「{name}」",
  // 詛咒
  "rmm.curse.brain_fog": "腦霧", "rmm.curse.lethargy": "倦怠", "rmm.curse.fragmented_being": "碎身", "rmm.curse.fragility": "易碎",
  "rmm.curse.unstable_energy": "亂能", "rmm.curse.hallucinatory": "幻夢病", "rmm.curse.fate_of_greed": "貪婪宿命", "rmm.curse.vain_dream": "虛夢",
  "rmm.curse.strength.1": "輕", "rmm.curse.strength.2": "重", "rmm.curse.strength.3": "極",
  "rmm.curse.kills": "再擊殺 {n} 個敵人解除", "rmm.curse.travel": "再走過 {n} 個房間解除",
  "ui.toast.rmm.hp": "生命不夠", "ui.toast.rmm.empty": "已經領過了", "ui.toast.rmm.invalid": "這座祭壇不能對它使用", "ui.toast.rmm.noPool": "沒有更高稀有度的同類", "ui.toast.rmm.used": "已經用完了",
  // 畫面浮字
  "fx.rmm.curse": "詛咒：{name}", "fx.rmm.curseLifted": "詛咒解除：{name}", "fx.rmm.devoured": "被吞掉了！", "fx.rmm.ascended": "昇華！",
  "fx.rmm.challenge": "貪婪的代價：下一場戰鬥會更難", "fx.rmm.fallenStar": "遠方有星墜落", "fx.rmm.jackpot": "大獎！",
  "fx.rmm.stoneBroken": "夢魘消散", "fx.rmm.spawnerBroken": "伏擊瓦解",
};

export default { definitions, locale, behaviors, fx: {}, essenceFx: {} };
