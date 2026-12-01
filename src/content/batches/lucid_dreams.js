// 清醒夢（規格 LucidDream_*.cs，15 種＝catalogs/settings_and_pools.json `_availableLucidDreams`）：大廳開局前任意勾選，改變整局規則。
// 數值優先順序：data/official_parameter_overrides.json（LucidDreams/*）＞ assets/by_type ＞ C# 預設。類型（善／惡／混沌）照 assets 的 type 欄位。
// 本作：全部解鎖、免費（規格的成就解鎖與星塵沒有做；使用者 2026-11-30 指示）。名稱全部是本作命名（規格包沒有中文名）。
// 模擬在 src/sim/lucid_dreams.js；一局層（地圖、獵人、苦難之種、跨房數值）在 src/run/lucid_run.js；大廳視窗 src/ui/lucid_window.js。

const GOOD = "#c8ffa8", EVIL = "#ffa59e", CHAOTIC = "#b5b6ff"; // 規格 LucidDream.GoodColor／EvilColor／ChaoticColor

const dream = (key, spec, type, shape, params = {}) => ({
  id: `lucid.${key}`, key, spec, type, nameKey: `lucid.${key}.name`, descKey: `lucid.${key}.desc`,
  icon: { shape, hue: type === "good" ? GOOD : type === "evil" ? EVIL : CHAOTIC }, params,
});

export const LUCID_TYPES = ["good", "evil", "chaotic"];
export const LUCID_COLORS = { good: GOOD, evil: EVIL, chaotic: CHAOTIC };

export const LUCID_DREAMS = [
  // ---- 善（Good）----
  dream("bland_star_soup", "LucidDream_BlandStarSoup", "good", "orb"), // 怪物造成的傷害不帶元素（dealtDamageProcessor SetElemental(null)）
  dream("bon_voyage", "LucidDream_BonVoyage", "good", "wind"), // 獵人停止推進、沒有起點（isHuntAdvanceDisabled、hunterStartNodeIndex −1）
  dream("false_lifeline", "LucidDream_FalseLifeline", "good", "heart", { missingHealthHealRatio: 0.25, delay: 0.4 }), // 第一次清房 0.4 秒後回復已損失生命 25%
  dream("kind_armadillo", "LucidDream_KindArmadillo", "good", "shield"), // 幻膚一律換成「堅殼」（護盾量不變）
  // ---- 惡（Evil）----
  dream("fish_scales", "LucidDream_FishScales", "evil", "leaf", { // Se_FishScales（覆寫值）
    normalRatio: 0.3, bossRatio: 0.4, maxShieldHpRatio: 1, meleeMultiplier: 0.7, guidanceRestore: 0.2, blessedGuidanceRestore: 0.6,
  }),
  dream("grievous_wounds", "LucidDream_GrievousWounds", "evil", "heart", { healMultiplier: 0.5, shieldMultiplier: 0.5 }),
  dream("mad_life", "LucidDream_MadLife", "evil", "eye", { predictionBase: 0.8, predictionRandom: 0.2 }),
  dream("marsh_of_destiny", "LucidDream_MarshOfDestiny", "evil", "book"), // 苦難之種的數值在下面 MARSH
  dream("overpopulation", "LucidDream_Overpopulation", "evil", "paw", { popMultiplier: 1.5 }),
  dream("prudent_jellyfish", "LucidDream_PrudentJellyfish", "evil", "orb", { hasteFloor: 0.5, levelFloor: 0.5, reductionStrength: 0.5 }), // 覆寫 0.5／0.5／0.5（C# 預設 0.4／0.4／0.6）
  // ---- 混沌（Chaotic）----
  dream("embrace_mortality", "LucidDream_EmbraceMortality", "chaotic", "blade", { damageAmp: 1 }), // 任何實體打「別的」實體：ApplyAmplification(1)＝×2
  dream("harmless_whispers", "LucidDream_HarmlessWhispers", "chaotic", "crown", { // Se_HarmlessWhispers＋_GrantShield（單人：多人難度係數 0）
    healthBonus: 15, powerBonus: 10, tenacity: 50, angerInterval: 0.75, angerMax: 6, angerCooldown: 2.5, minHpRatio: 0.35, shieldDelay: 1.35, shieldRatio: 0.14, minHpAfter: 0.05,
  }),
  dream("sparkling_dream_flask", "LucidDream_SparklingDreamFlask", "chaotic", "star", { potionAmount: 0.4, shrineAmount: 1.2, deviation: [0.9, 1.1] }),
  dream("darkest_urge", "LucidDream_TheDarkestUrge", "chaotic", "fist", { bonusMaxHealthMult: 1.35, ad: 25, ap: 25, attackSpeed: 10, moveSpeed: 10, haste: 15 }),
  dream("wild", "LucidDream_WILD", "chaotic", "arrow"), // 一般怪物都帶獵人增益（仍掉金幣經驗）；獵人一開始就行動、每區獵殺等級歸零
];

export const LUCID_BY_ID = Object.fromEntries(LUCID_DREAMS.map((d) => [d.id, d]));

/**
 * 宿命沼的「苦難之種」（規格 Shrine_MarshOfDestiny_SeedOfTorment，覆寫值）：三個選項＝強／極強 1 個、中 1 個、弱 1 個，其中隨機一個是「本區限定」（數值 ×2）。
 * 強度索引 0 弱、1 中、2 強、3 極強。
 */
export const MARSH = {
  currencyRewardMultiplier: [0.3, 0.75, 1, 1.2], currencyRewardDeviation: 0.1, platinumCoins: [1, 2, 3, 4],
  atkSpdPercentages: [10, 15, 25, 30], movSpdPercentages: [10, 15, 25, 30], mirageSkinChancePercentages: [5, 10, 15, 20],
  tempPenaltyMultiplier: 2, hpAdjustFactors: [0.25, 0.5, 1, 1.25], armorMultiplier: 0.8, desiredMonsterLifetime: 5,
  hpFactorClamp: [1.4, 21], killSamples: 200, defaultKillTime: 60, trimRatio: 0.2,
  penaltyWeights: { armor: 0.55, maxHp: 0.55, heroicBoss: 1.25, other: 1 },
  rewardRarity: ["common", "rare", "epic", "legendary"],
};
/** 懲罰（規格 PenaltyType 順序）。heroicBoss＝首領多一個小頭目特技：小頭目特技已經有了（src/sim/miniboss_effects.js），但還沒接到首領身上 → 權重 0（不會出現）。 */
export const MARSH_PENALTIES = ["armor", "maxHp", "atkSpd", "movSpd", "mirageAny", "mirageSpecific", "heroicBoss", "randomCurseTravel", "curseZone"];
export const MARSH_TEMP_PENALTIES = ["armor", "maxHp", "atkSpd", "movSpd", "mirageAny", "mirageSpecific"];
export const MARSH_REWARDS = ["chaos", "memory", "essence", "gold", "dust", "platinum"];

const locale = {
  "lucid.bland_star_soup.name": "淡星湯",
  "lucid.bland_star_soup.desc": "怪物造成的傷害不再帶有元素。",
  "lucid.bon_voyage.name": "一路順風",
  "lucid.bon_voyage.desc": "獵人不會出現：不推進、不佔領房間。",
  "lucid.false_lifeline.name": "虛命繩",
  "lucid.false_lifeline.desc": "第一次清完一個房間後，回復已損失生命的 {pct.missingHealthHealRatio}。",
  "lucid.kind_armadillo.name": "溫甲犰狳",
  "lucid.kind_armadillo.desc": "怪物的幻膚一律變成只有護盾的「堅殼」：沒有特殊攻擊與命中效果，也不會降低生命上限。",
  "lucid.fish_scales.name": "魚鱗",
  "lucid.fish_scales.desc": "被怪物打傷時，最大生命減少傷害量的 {pct.normalRatio}（首領與小頭目 {pct.bossRatio}；近戰角色 ×{meleeMultiplier}）。護盾最多到最大生命。使用指引祭壇恢復 {pct.guidanceRestore}（祝福指引 {pct.blessedGuidanceRestore}），進下一區時全部恢復。",
  "lucid.grievous_wounds.name": "深創",
  "lucid.grievous_wounds.desc": "受到的治療 ×{healMultiplier}、得到的護盾 ×{shieldMultiplier}。",
  "lucid.mad_life.name": "狂命",
  "lucid.mad_life.desc": "敵人瞄準時總是預判你的走位（預判強度 {pct.predictionBase}–100%）。",
  "lucid.marsh_of_destiny.name": "宿命沼",
  "lucid.marsh_of_destiny.desc": "每一區的第一個房間長著一顆「苦難之種」，清房後三選一：讓之後的敵人變強（或本區加倍），換取獎勵。選完才能離開。",
  "lucid.overpopulation.name": "繁殖過盛",
  "lucid.overpopulation.desc": "敵人數量 ×{popMultiplier}。",
  "lucid.prudent_jellyfish.name": "慎水母",
  "lucid.prudent_jellyfish.desc": "技能急速與技能等級最多只能把冷卻縮短到 {pct.hasteFloor}；「減少冷卻」的效果減半。",
  "lucid.embrace_mortality.name": "擁抱凡軀",
  "lucid.embrace_mortality.desc": "所有生物對其他生物造成的傷害 +{pct.damageAmp}（你和怪物都一樣）。",
  "lucid.harmless_whispers.name": "無害低語",
  "lucid.harmless_whispers.desc": "首領與小頭目不再不可阻擋，可以被暈眩與定身；但生命 +{healthBonus}%、攻擊力與能力強度 +{powerBonus}%、韌性 {tenacity}。被控場太多次時，牠會用 {pct.shieldRatio} 生命換一層護盾。",
  "lucid.sparkling_dream_flask.name": "閃夢瓶",
  "lucid.sparkling_dream_flask.desc": "回復球與指引祭壇不再回復生命，改成給夢塵（回復球 {pct.potionAmount}、指引祭壇 {pct.shrineAmount} 的特殊夢塵量）。",
  "lucid.darkest_urge.name": "至暗衝動",
  "lucid.darkest_urge.desc": "怪物的攻擊也會傷到其他怪物。怪物擊殺怪物時升級：吸收對方 {pct.bonusMaxHealthMult} 生命、攻擊力與能力強度 +{ad}%、攻速與移速 +{attackSpeed}%、急速 +{haste}，並回滿生命。",
  "lucid.wild.name": "狂野",
  "lucid.wild.desc": "所有一般怪物都帶著獵人增益（依獵殺等級變強，但照樣掉金幣與經驗）；獵人從一開始就行動，每進一區獵殺等級歸零。",
  // 類型
  "lucid.type.good": "善", "lucid.type.evil": "惡", "lucid.type.chaotic": "混沌",
  // 大廳與介面
  "ui.lucid": "清醒夢", "ui.lucid.hint": "開局前勾選任意數量的清醒夢，改變這一局的規則（全部免費）。再點一次取消。",
  "ui.lucid.pick": "選擇清醒夢", "ui.lucid.clear": "全部取消", "ui.lucid.done": "完成", "ui.lucid.none": "沒有清醒夢", "ui.lucid.count": "已選 {n} 個",
  "ui.lucid.active": "清醒夢", "ui.lucid.marshState": "苦難之種累積：",
  // 苦難之種（宿命沼）
  "lucid.marsh.seed": "苦難之種", "fx.lucid.marshChosen": "命運已定", "ui.prompt.lucid.marshLocked": "苦難之種：清房後三選一（選完才能離開）",
  "lucid.marsh.temp": "本區", "lucid.marsh.arrow": " → ",
  "lucid.marsh.p.armor": "敵人護甲 +{n}", "lucid.marsh.p.maxHp": "敵人最大生命 +{n}%", "lucid.marsh.p.atkSpd": "敵人攻速 +{n}%", "lucid.marsh.p.movSpd": "敵人移速 +{n}%",
  "lucid.marsh.p.mirageAny": "幻膚機率 +{n}%", "lucid.marsh.p.mirageSpecific": "敵人 {n}% 機率披上「{skin}」",
  "lucid.marsh.p.randomCurseTravel": "本區每進一個房間，隨機中一個詛咒（只到下一個房間）", "lucid.marsh.p.curseZone": "中詛咒「{curse}」（{strength}，離開這一區解除）",
  "lucid.marsh.r.chaos": "{rarity}混沌祭壇", "lucid.marsh.r.memory": "{rarity}記憶", "lucid.marsh.r.essence": "{rarity}精華",
  "lucid.marsh.r.gold": "{n} 金幣", "lucid.marsh.r.dust": "{n} 夢塵", "lucid.marsh.r.platinum": "{n} 白金幣",
};

export default { definitions: [], locale, behaviors: {}, fx: {}, essenceFx: {} };
