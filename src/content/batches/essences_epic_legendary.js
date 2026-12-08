// 內容批次「essences_epic_legendary」（規格資料夾補齊，2026-11-27 夜）：史詩 29、傳說 14、獨特 6 種精華。格式見 src/content/batches/index.js 檔頭。
// 數值照規格包 spec/essences/Gem_*.md 的 ScalingValue（GemDefault：{ base, m }，m＝basicAddedMultiplierPerLevel×100）與 behavior/csharp/Gem_*.cs。
// 名稱：盾心（0096）、魂燈（0093）是規格包 portable 的原創名；其他都是「本作命名」。範圍標「假設」的是規格碰撞器沒有給數字、本作自訂。
// 處理器在 src/sim/batches/essences_epic_legendary.js；說明裡的 {g.x}／{gpct.x} 依品質成長（docs/CONTENT_RULES.md）。
// excludeFromPool：規格 loot_inventory 標為不進掉落池（同行紀兩種、贈禮花、異彩晶）；run.js rollEssence 需要過濾（見 docs/batches/essences_epic_legendary.md）。

const G = (base, m = 1) => ({ base, m });
const ess = (key, rarity, trigger, scope, behavior, sourceRef, hue, params, extra = {}) => ({
  id: `essence.${key}`, kind: "essence", trigger, scope, behavior, rarity,
  nameKey: `essence.${key}.name`, descKey: `essence.${key}.desc`, sourceRef, icon: { shape: "gem", hue }, params, ...extra,
});

const definitions = [
  // ===== 史詩 =====
  ess("frost_quake_core", "epic", "cast", "skill", "elAftershock", "essence.0018", "#a8d8ff", { delay: 0.85, radius: 4, apRatio: G(1), hpRatio: G(0.1), stun: 0.5, knockup: 1, armorPerHit: G(3, 0.5), maxHits: 5 }), // 規格 Gem_E_Aftershock；衝擊波半徑 4 為假設
  ess("cold_apathy_scale", "epic", "skillHit", "skill", "elApathy", "essence.0019", "#9ec4e8", { reduce: 0.25, armor: G(15, 0.5), duration: 5 }), // Gem_E_Apathy
  ess("bloom_graft", "epic", "skillHit", "skill", "elBlossom", "essence.0020", "#f0a8d0", { reduce: 0.7, ratio: G(0.15, 0.5) }), // Gem_E_Blossom（治療 20 格內隨機一位友方；單人＝自己）
  ess("mercy_vein", "common", "skillHit", "skill", "elClemency", "essence.0021", "#b8f0c8", { ratio: G(0.03, 0.5) }), // Gem_E_Clemency；稀有度依必做清單（2026-11-29）覆寫為 common
  ess("crimson_bloom_core", "epic", "basicHit", "holder", "elCrimson", "essence.0022", "#c02848", { adRatio: G(0.5), healAd: G(0.125, 0.75), bossHeal: 1, radius: 2, delay: 0.1 }), // Gem_E_Crimson；基礎半徑 2 為假設
  ess("dire_pulse_sand", "epic", "passive", "skill", "elDireness", "essence.0023", "#e07070", { threshold: 0.5, haste: G(55, 1.25), interval: 0.25 }), // Gem_E_Direness
  ess("dominion_crown", "epic", "crit", "holder", "elDomination", "essence.0024", "#f0c060", { critChance: 0.2, perCrit: 0.003, max: G(0.1) }), // Gem_E_Domination
  ess("twin_fang", "epic", "crit", "holder", "elFangs", "essence.0025", "#e8e0d0", { cdCut: G(0.3, 1.2), adRatio: G(0.3), range: 12, speed: 25, every: 4 }), // Gem_E_Fangs
  ess("fever_seed", "epic", "skillHit", "skill", "elFever", "essence.0026", "#ff7040", { delay: 2, apRatio: G(0.65), radius: 1.5, radiusPerStack: 0.3, ampPerStack: 0.1, proc: 0.5 }), // Gem_E_Fever＋Se_Gem_E_Fever_LivingBomb
  ess("yield_reed_knot", "epic", "takeDamage", "holder", "elFlexibility", "essence.0027", "#a0d8a0", { split: G(0.1, 5), ticks: 10, interval: 0.4, keep: 0.8 }), // Gem_E_Flexibility
  ess("ember_step_mine", "epic", "cast", "skill", "elInsensitivity", "essence.0028", "#ff9a50", { duration: 4, perDist: 2, delay: 0.5, radius: 2.8, apRatio: G(0.7) }), // Gem_E_Insensitivity；炸彈半徑 2.8（規格 blast_range，2026-11-30）
  ess("clear_insight_eye", "epic", "skillHit", "skill", "elInsight", "essence.0029", "#fff4b0", { apRatio: G(1), count: G(2.5, 0.25), radius: 5, haste: G(10), duration: 5, cooldown: 3, startDelay: 0.2, interval: 0.1, proc: 0.75, impactDelay: 0.3 }), // Gem_E_Insight；impactDelay 假設（2026-11-30）：畫面 holy/smite 落地（HIT 0.54 ÷ speed 1.8）才結算
  ess("invert_phase_prism", "epic", "damageMod", "skill", "elInversion", "essence.0030", "#b0a0f0", { cdAmp: 0.2, amp: G(0.1) }), // Gem_E_Inversion
  ess("iron_toll_chip", "epic", "kill", "holder", "elMetal", "essence.0031", "#a8b0b8", { cdCut: G(0.5) }), // Gem_E_Metal
  ess("giant_poise_heart", "epic", "passive", "skill", "elMight", "essence.0032", "#d09070", { hp: G(135), unit: 70, ampPerUnit: 0.01, interval: 1 }), // Gem_E_Might（interval：增幅快取的更新間隔）
  ess("obsidian_lure", "epic", "cast", "skill", "elObsidian", "essence.0033", "#504070", { window: 5, adRatio: G(1.25), cdCut: G(0.5) }), // Gem_E_Obsidian＋Se_Gem_E_Obsidian_EmpowerAttack
  ess("final_mark", "epic", "cast", "skill", "elOmega", "essence.0034", "#d0d8ff", { max: G(0.55), stacks: 20, interval: 1 }), // Gem_E_Omega
  ess("gap_feather", "epic", "cast", "skill", "elOpportunity", "essence.0035", "#c8f0ff", { cut: G(2, 0.5), cooldown: 8 }), // Gem_E_Opportunity
  ess("journey_tale_done", "epic", "passive", "holder", "elOurStoryDone", "essence.0036", "#ffd8a0", { stat: G(0.04), dodgeAmp: 0.3, freeHero: "hero.leafstitch", costChance: 0.1, costHp: 0.015 }, { excludeFromPool: true }), // Gem_E_OurStory_Completed（AD/AP% 與 dodgeAmp 由未完版轉入；沒有時 stat 為本作假設 4%、dodgeAmp 取一階 0.3；cost*＝非綴頁的持有代價）
  ess("journey_tale_draft", "epic", "kill", "holder", "elOurStoryDraft", "essence.0037", "#e8c890", { killCount: 75, addedQuality: 50, threshold: 500, upgradeTo: "essence.journey_tale_done", freeHero: "hero.leafstitch", costChance: 0.1, costHp: 0.015 }, { excludeFromPool: true }), // Gem_E_OurStory_Unfinished（升級在 src/run/gem_effects.js applyClearGains）
  ess("overload_wick", "epic", "cast", "skill", "elOverload", "essence.0038", "#ff5050", { hpCost: 0.2, amp: G(0.225), payTicks: 5, payInterval: 0.125 }), // Gem_E_Overload（health_cost_status 5 跳 × 0.125 秒）
  ess("pain_ripple_stone", "epic", "skillHit", "skill", "elPain", "essence.0039", "#c070a0", { ratio: G(0.2), radius: 3, procMult: 0.35 }), // Gem_E_Pain；範圍半徑 3 為假設
  ess("prey_hunter_fang", "epic", "damageMod", "skill", "elPredation", "essence.0040", "#c8a060", { amp: G(0.2), hunterOrbs: 1, bossOrbs: 3, ad: 1, ap: 1, hp: 5 }), // Gem_E_Predation
  ess("bulwark_sigil", "epic", "cast", "skill", "elProtection", "essence.0041", "#d8d0a0", { armor: G(20), duration: 3, cooldown: 5 }), // Gem_E_Protection
  ess("reflex_frost_scale", "epic", "takeDamage", "holder", "elReflex", "essence.0042", "#90e0ff", { apRatio: G(0.5), hpRatio: G(0.022), armor: G(32.5, 0.23), range: 10, icd: 0.4, armorTime: 1.5, length: 6, width: 2.5, knockback: 2 }), // Gem_E_Reflex；寒流長 6 寬 2.5 為假設；護甲 32.5＋0.075·等級 換算成 m≈0.23
  ess("thunder_call_bell", "epic", "cast", "skill", "elThunder", "essence.0043", "#f8f090", { max: G(5, 0.4), apRatio: G(0.65, 0.8), delay: 0.65, range: 16, interval: 0.175, radius: 1.75, offset: 0.5, strikeDelay: 0.475 }), // Gem_E_Thunder；落雷半徑 1.75 為假設；strikeDelay 假設（2026-11-30）：畫面 lightning-strike 第一道雷落地（0.76 ÷ speed 1.6）才結算
  ess("nightfall_veil", "epic", "skillHit", "skill", "elTwilight", "essence.0044", "#6050a0", { minStack: 3, apRatio: G(0.27), heal: G(4, 0.5), delay: 0.15 }), // Gem_E_Twilight
  ess("umbra_shard", "epic", "damageMod", "skill", "elUmbra", "essence.0045", "#7a4a90", { critRatio: G(0.4, 0.05), heal: G(0.038, 0.5), critAt: 0.25 }), // Gem_E_Umbra
  ess("virtue_seal", "epic", "passive", "skill", "elVirtue", "essence.0046", "#f0f0c0", { perQuality: 150 }), // Gem_E_Virtuousness

  // ===== 傳說 =====
  ess("gift_blossom", "legendary", "takeDamage", "holder", "elGift", "essence.0047", "#ffb0c0", { threshold: 0.5, ignoreFirstUpgrade: 1 }, { excludeFromPool: true }), // Gem_L_CamillasGift（賣出與破碎後變成「破損」版需要 run 層，見交接文件）
  ess("discord_apple", "legendary", "passive", "skill", "elChaosApple", "essence.0048", "#c04440", { casts: G(2.5, 0.75) }), // Gem_L_ChaosApple
  ess("kitchen_spice", "legendary", "kill", "skill", "elCulinary", "essence.0094", "#e0b070", { grace: 3, chance: G(0.5) }), // Gem_L_Culinary（本作沒有料理鍋：只標記，見交接文件）
  ess("devout_lamp", "legendary", "kill", "skill", "elDivineFaith", "essence.0049", "#fff0d0", { max: G(30, 1.5), amp: 0.004, hp: 4, grace: 4 }), // Gem_L_DivineFaith
  ess("ember_tail_plume", "legendary", "attackEffect", "holder", "elEmbertail", "essence.0050", "#ff8040", { apRatio: G(0.5), bounce: 5, proc: 0.5, ampPer: G(0.04), hastePer: G(4), checkRange: 15, interval: 0.6, critAt: 4, fireAmp: 1, speed: 1, maxSpeed: 60, accel: 60 }), // Gem_L_Embertail（2026-11-30 照規格：彈火 5 格、燃燒偵測 15 格、投射物 1／60／60）
  ess("gold_heart_sand", "legendary", "cast", "skill", "elHeartOfGold", "essence.0051", "#ffd040", { spend: 0.03, ampPer100: G(0.06) }), // Gem_L_HeartOfGold
  ess("unbound_wing", "legendary", "cast", "skill", "elLiberty", "essence.0095", "#c0f0e0", { ad: G(4), ap: G(4), hp: G(30), duration: 2.5, ultMult: 2 }), // Gem_L_Liberty＋Se_Gem_L_Liberty_Buff
  ess("odd_sheen_crystal", "legendary", "passive", "holder", "elMetalCrystal", "essence.0052", "#c0d0e0", { glow: 1 }, { excludeFromPool: true }), // Gem_L_MetalCrystal（純外觀，沒有戰鬥效果）
  ess("dread_eye", "legendary", "takeDamage", "skill", "elParanoia", "essence.0053", "#a03030", { haste: G(75), duration: 6, interval: 0.5, range: 10 }), // Gem_L_Paranoia（規格 searchInterval 0.5、target_search_range 10）
  ess("flawless_facet", "legendary", "passive", "holder", "elPerfect", "essence.0054", "#f8f8ff", { ad: G(3.15), ap: G(3.15), hp: G(15.75), as: G(4.5), crit: G(0.027), haste: G(4.5) }), // Gem_L_Perfect
  ess("pure_white_plume", "legendary", "cast", "skill", "elPureWhite", "essence.0055", "#ffffff", { cooldown: 10, minShots: 3, ratio: G(0.1), delay: 0.2, interval: 0.15, maxTime: 2, proc: 0.2, speed: 20 }), // Gem_L_PureWhite
  ess("blaze_sun_eye", "legendary", "cast", "skill", "elSolarEye", "essence.0056", "#ffb020", { cooldown: 20, delay: 1.2, range: 10, ticks: 10, interval: 0.15, apRatio: G(0.18), stacks: G(6, 0.5), proc: 0.3, fireAmp: 1 }), // Gem_L_SolarEye；範圍 10 格為假設
  ess("shield_heart", "legendary", "passive", "holder", "elSupersymmetry", "essence.0096", "#e8f4ff", { ratio: G(0.5), castCost: G(0.05), delay: 4 }), // Gem_L_Supersymmetry（原創名「盾心」，portable/ESSENCE_SHIELD_CORE.md）
  ess("sealed_arcanum", "legendary", "cast", "skill", "elSuppressedArcanum", "essence.0057", "#ffe080", { hpCost: 0.05, apRatio: G(1.2), shieldAp: G(0.35, 0.75), shieldTime: 2.5, lowHp: 0.6, lowAmp: 0.5, delay: 0.2, dashWait: 1, radius: 4.5 }), // Gem_L_SuppressedArcanum（規格 shield_cast_range 4.5）

  // ===== 獨特（目前沒有掉落來源，見交接文件）=====
  ess("undying_flame", "unique", "skillHit", "skill", "elEternalFlame", "essence.0090", "#ff6020", { duration: 5, ampPer: G(0.01), critAt: 5 }), // Gem_U_EternalFlame＋Se_U_EternalFlame_Curse
  ess("abyss_ice_core", "unique", "skillHit", "skill", "elGlacialCore", "essence.0091", "#80d0ff", { cooldown: 5, heal: G(0.03, 0.2), coldAmp: 1, convert: G(2.5, 0.0892500033), radius: 9, delay: 0.175, maxShots: 15.5, minShot: 5, maxShotHp: 0.06, speed: 25, procMin: 0.25, procMax: 0.6,
    shootCurve: [[0, 0.8, -0.7, -0.7], [1, 0.1, 0, 0], [7, 0, -0.0166667, -0.0166667]] }), // Gem_U_GlacialCore（shootCurve＝normalizedShootInterval：[time, value, inSlope, outSlope]）
  ess("guiding_needle_full", "unique", "passive", "holder", "elCompass", "essence.0102", "#f0e0a0", { glow: 1, questDistance: [3, 5], questCooldown: 8, rewardQuality: 50 }, { excludeFromPool: true }), // Gem_U_GuidingCompass_Charged（任務：src/run/gem_effects.js；北極星首領本作沒有，獎勵為本作設計）
  ess("guiding_needle", "unique", "passive", "holder", "elCompass", "essence.0103", "#a09880", { glow: 0, perMiniBoss: 50, perBoss: 100, complete: 500, anxiety: 0.25 }, { excludeFromPool: true }), // Gem_U_GuidingCompass_NotCharged＋Se_Curse_GuidingCompass_CripplingAnxiety
  ess("last_starlight", "unique", "cast", "skill", "elLastStarlight", "essence.0092", "#b8a0ff", { cooldown: 15, apRatio: G(0.16), interval: 0.2, duration: 5, radius: 3, pull: 8, pullSpeed: 5, maxRange: 10, delay: 0.75, proc: 0.25 }), // Gem_U_LastStarlight
  ess("soul_lantern", "unique", "takeDamage", "holder", "elSoulPrison", "essence.0093", "#70e0d0", { invuln: 3, healPerQuality: 3 }), // Gem_U_SoulPrison（原創名「魂燈」，portable/ESSENCE_SOUL_PRISON.md）
  // 引路針・滿的任務目的地標記（規格 RoomMod_GuidingCompass_SpawnRift；只由 src/run/gem_effects.js 加上，不會隨機出現：chance 0）
  { id: "roommod.guiding_rift", kind: "roommod", behavior: "mod_guiding_rift", nameKey: "roommod.guiding_rift.name", descKey: "roommod.guiding_rift.desc", sourceRef: "RoomMod_GuidingCompass_SpawnRift",
    record: { type: "RoomMod_GuidingCompass_SpawnRift", spawnType: 0, chance: 0, difficultyScaling: 0, isMain: 0, modifiesRewards: 0, disallowOtherModifiers: 0, visibilityOnWorld: 1, allowedZones: ["__quest_only__"], zoneIndexRange: [0, Infinity] },
    params: {}, icon: { shape: "star", hue: "#f0e0a0" } },
];

const T = (key, name, desc) => ({ [`essence.${key}.name`]: name, [`essence.${key}.desc`]: desc });
const locale = {
  ...T("frost_quake_core", "寒霜震波", "施放此技能 {p.delay} 秒後，在身邊 {p.radius} 格放出寒冷衝擊波：{g.apRatio} AP＋{g.hpRatio} 額外生命的寒冷魔法傷害，並暈眩 {p.stun} 秒。每命中一個敵人護甲 +{g.armorPerHit}（最多算 {p.maxHits} 個；命中首領直接取最大值），持續到下次施放此技能。"),
  ...T("cold_apathy_scale", "冷漠", "持有者造成的所有傷害 −{pct.reduce}。此技能造成寒冷傷害時，護甲 +{g.armor}，持續 {p.duration} 秒。"),
  ...T("bloom_graft", "生命綻放", "此技能對敵人的傷害 −{pct.reduce}；但每次造成傷害，都把傷害量的 {gpct.ratio} 轉為治療（治療附近隨機一位友方，越缺血越容易選到；單人＝自己）。"),
  ...T("mercy_vein", "吸血精華", "此技能造成傷害時，回復傷害量 {gpct.ratio} 的生命。"),
  ...T("crimson_bloom_core", "猩紅爆裂", "每第 4 次普攻強化：命中主目標時引發緋紅爆炸，{g.adRatio} AD 暗屬性物理傷害，半徑 {p.radius} 格 ×（1＋暴擊率）。每命中一個敵人回復 {g.healAd} AD 生命（首領 +{pct.bossHeal}）。"),
  ...T("dire_pulse_sand", "背水一戰", "生命越低，此技能冷卻越短；生命在 {pct.threshold} 以下時縮短最多（相當於 {g.haste} 技能急速）。"),
  ...T("dominion_crown", "霸主王冠", "暴擊率 +{pct.critChance}。普攻每次暴擊命中，暴擊傷害 +{pct.perCrit}，最多 +{gpct.max}（整局累積，跟著這顆精華走）。"),
  ...T("twin_fang", "雙生獠牙", "每第 {p.every} 次普攻必定暴擊。普攻暴擊命中主目標時，此技能冷卻 −{g.cdCut} 秒，並朝 {p.range} 格內最近的敵人射出 2 枚獠牙，每枚 {g.adRatio} AD 物理傷害。"),
  ...T("fever_seed", "熱疫種子", "此技能造成火焰傷害時，讓敵人染上熱疫：{p.delay} 秒後爆炸，對它與周圍 {p.radius} 格造成 {g.apRatio} AP 火焰魔法傷害；目標每層火焰使爆炸範圍 +{pct.radiusPerStack}、傷害 +{pct.ampPerStack}。"),
  ...T("yield_reed_knot", "以柔克剛", "此技能充能未回滿時，受到傷害的 1−1/(1＋{g.split}) 改為分 {p.ticks} 次、每 {p.interval} 秒扣除，分攤的部分只受 {pct.keep}。"),
  ...T("ember_step_mine", "步步為雷", "戰鬥中施放此技能後 {p.duration} 秒內，每移動 {p.perDist} 格在身邊留下一顆炸彈，{p.delay} 秒後爆炸：{p.radius} 格內 {g.apRatio} AP 火焰魔法傷害。"),
  ...T("clear_insight_eye", "洞察之眼", "此技能造成傷害時，對目標周圍 {p.radius} 格最多 {g.count} 個敵人（四捨五入）依序造成 {g.apRatio} AP 光屬性魔法傷害，並使所有技能急速 +{g.haste}，持續 {p.duration} 秒。每 {p.cooldown} 秒最多一次。"),
  ...T("invert_phase_prism", "元素反轉", "此技能冷卻 +{pct.cdAmp}，但傷害 +{gpct.amp}，而且元素反轉（火焰↔寒冷、光↔暗）。"),
  ...T("iron_toll_chip", "嗜殺", "擊殺敵人時，此技能冷卻 −{g.cdCut} 秒。"),
  ...T("giant_poise_heart", "巨人之心", "最大生命 +{g.hp}。此技能傷害依最大生命增加：每 {p.unit} 點 +{pct.ampPerUnit}。"),
  ...T("obsidian_lure", "黑曜重擊", "施放此技能後重置普攻；{p.window} 秒內下一次攻擊效果命中，追加 {g.adRatio} AD 暗屬性物理傷害（× 攻擊效果強度），並讓此技能冷卻 −{g.cdCut} 秒。"),
  ...T("final_mark", "蓄勢待發", "此技能可施放時，每 {p.interval} 秒累積 1 層終焉（最多 {p.stacks} 層）。施放時消耗全部層數強化這次施放：滿層傷害 +{gpct.max}（依層數比例）並暴擊。"),
  ...T("gap_feather", "身輕如燕", "施放此技能時，迴避冷卻 −{g.cut} 秒（每 {p.cooldown} 秒最多一次）。"),
  ...T("journey_tale_done", "完整遊記", "攻擊力與法力 +{gpct.stat}；綴頁的書頁衝刺加速效果 +{pct.dodgeAmp}。不是綴頁持有時，會不時失去 {pct.costHp} 最大生命。"),
  ...T("journey_tale_draft", "未完遊記", "每擊敗 {p.killCount} 個敵人，品質 +{p.addedQuality}%；品質達到 {p.threshold}% 時完成，變成「完整遊記」。不是綴頁持有時，會不時失去 {pct.costHp} 最大生命。"),
  ...T("overload_wick", "捨命一擊", "施放此技能時，消耗目前生命的 {pct.hpCost} 強化這次施放：傷害 +{gpct.amp} 並暴擊。"),
  ...T("pain_ripple_stone", "痛楚漣漪", "此技能的每次傷害，都對目標周圍 {p.radius} 格的其他敵人造成該次傷害 {gpct.ratio} 的範圍傷害（元素相同）。"),
  ...T("prey_hunter_fang", "首領獵手", "此技能對首領、小頭目與獵人傷害 +{gpct.amp}。擊敗獵人掉落 {p.hunterOrbs} 顆、首領掉落 {p.bossOrbs} 顆力量寶珠；撿到時隨機獲得 {p.ad} 攻擊力、{p.ap} 法力或 {p.hp} 最大生命。"),
  ...T("bulwark_sigil", "鋼鐵意志", "施放此技能時，護甲 +{g.armor} 並不可阻擋，持續 {p.duration} 秒（每 {p.cooldown} 秒最多一次）。"),
  ...T("reflex_frost_scale", "寒霜反擊", "受到傷害時（每 {p.icd} 秒最多一次），朝 {p.range} 格內最近的敵人放出寒流：{g.apRatio} AP＋{g.hpRatio} 額外生命的寒冷魔法傷害並擊退，之後護甲 +{g.armor}，持續 {p.armorTime} 秒。"),
  ...T("thunder_call_bell", "召雷鈴", "施放其他技能或迴避時獲得 1 層雷（最多 {g.max} 層，四捨五入）。施放此技能消耗全部層數，{p.delay} 秒後每層對 {p.range} 格內隨機敵人落雷一次：{g.apRatio} AP 光屬性魔法傷害。"),
  ...T("nightfall_veil", "夜幕降臨", "普攻改為暗屬性傷害。此技能命中暗屬性 {p.minStack} 層以上的敵人時，消耗全部層數：每層 {g.apRatio} AP 魔法傷害（暴擊），並每層回復 {g.heal} 生命。"),
  ...T("umbra_shard", "暗夜嗜血", "此技能傷害增加「暴擊率 × {gpct.critRatio}」，加成超過 {pct.critAt} 時暴擊。此技能造成暗屬性傷害時，回復傷害量 {gpct.heal} 的生命。"),
  ...T("virtue_seal", "多重充能", "此技能充能次數 +1；品質每 {p.perQuality}% 再 +1。"),
  ...T("gift_blossom", "珍貴禮物", "一份珍貴的禮物，可以在商人處賣出換金幣（每進入新的區域，售價會上漲）。被敵人打到生命低於 {pct.threshold} 時就會破碎。"),
  ...T("discord_apple", "變幻莫測", "每進入一個房間，此技能暫時變成另一個隨機記憶：沒有冷卻，但只能施放 {g.casts} 次（四捨五入），用完變回原本的記憶。"),
  ...T("kitchen_spice", "大廚香料", "被此技能傷害的敵人在 {p.grace} 秒內死亡時，有 1−1/(1＋{g.chance}) 機率得到料理食材。身上有食材時，商人旁會出現料理鍋：用掉全部食材換一道菜（兩道菜選一道，永久屬性或金幣，食材越多越好）。"),
  ...T("devout_lamp", "神恩信標", "用此技能（或在命中後 {p.grace} 秒內）擊殺敵人時獲得 1 層信仰，最多 {g.max} 層（整局累積，跟著這顆精華走）。每層使此技能傷害與治療 +{pct.amp}、最大生命 +{p.hp}。"),
  ...T("ember_tail_plume", "火焰尾", "攻擊效果命中時，火焰彈跳到附近 {p.bounce} 格內的敵人：{g.apRatio} AP 火焰魔法傷害（× 攻擊效果強度）。周圍 {p.checkRange} 格每有一個燃燒中的敵人，此技能傷害與治療 +{gpct.ampPer}、技能急速 +{g.hastePer}（{p.critAt} 個以上時暴擊）。火焰持續傷害 +{pct.fireAmp}。"),
  ...T("gold_heart_sand", "一擲千金", "施放此技能時，花掉持有金幣的 {pct.spend} 強化這次施放：每持有 100 金幣，傷害 +{gpct.ampPer100} 並暴擊。"),
  ...T("unbound_wing", "解放之翼", "施放此技能時，攻擊力 +{g.ad}、法力 +{g.ap}、最大生命 +{g.hp}，持續 {p.duration} 秒。若此技能是終極技能，數值與持續時間 +{pct.ultMult}，期間不可阻擋。"),
  ...T("odd_sheen_crystal", "異彩水晶", "照到光的地方會泛出奇異的色彩。（沒有戰鬥效果）"),
  ...T("dread_eye", "偏執狂", "受到傷害後 {p.duration} 秒內，此技能獲得 {g.haste} 技能急速，但只要 {p.range} 格內有敵人就會自動朝最近的敵人施放。"),
  ...T("flawless_facet", "無瑕", "攻擊力 +{g.ad}、法力 +{g.ap}、最大生命 +{g.hp}、攻擊速度 +{g.as}%、暴擊率 +{gpct.crit}、所有技能急速 +{g.haste}。"),
  ...T("pure_white_plume", "純白羽", "每 {p.cooldown} 秒，此技能的施放被強化：每個被打到的敵人在 {p.delay} 秒後被（{p.minShots}＋它的光屬性層數）發光彈射擊，每發造成首次傷害 {gpct.ratio} 的光屬性傷害。"),
  ...T("blaze_sun_eye", "熾日瞳", "每 {p.cooldown} 秒，此技能的施放被強化：{p.delay} 秒後對周圍 {p.range} 格內所有燃燒中的敵人降下日光，{p.ticks} 次各 {g.apRatio} AP 火焰魔法傷害，共增加 {g.stacks} 層火焰（沒有目標時不消耗）。火焰持續傷害 +{pct.fireAmp}。"),
  ...T("shield_heart", "護盾之心", "最大生命變成 1，改為獲得最大生命 {gpct.ratio} 的護盾。{p.delay} 秒沒受傷時護盾立刻充滿；但每次施放 Q/W/E/R 技能，護盾受到最大生命 {gpct.castCost} 的傷害。"),
  ...T("sealed_arcanum", "金光爆裂", "施放此技能時消耗目前生命的 {pct.hpCost}，引發金色爆炸：{p.radius} 格內敵人受到 {g.apRatio} AP 光屬性魔法傷害，自己獲得 {g.shieldAp} AP 的護盾 {p.shieldTime} 秒；生命低於 {pct.lowHp} 時護盾 +{pct.lowAmp}。"),
  ...T("undying_flame", "不熄薪火", "此技能造成火焰傷害時，詛咒目標 {p.duration} 秒：期間你對它的每次傷害依觸發係數機率加 1 層火焰。此技能傷害依目標火焰層數每層 +{gpct.ampPer}（{p.critAt} 層以上暴擊）。"),
  ...T("abyss_ice_core", "極寒之心", "每 {p.cooldown} 秒，此技能造成傷害時回復最大生命 {gpct.heal}（寒冷傷害時 +{pct.coldAmp}）。持有者回復生命的 {gpct.convert} 轉為寒冷傷害，化成冰片射向 {p.radius} 格內的敵人。"),
  ...T("guiding_needle_full", "引路針・滿", "它指向她所在的地方。走進新的房間時，地圖上 {p.questDistance.0}–{p.questDistance.1} 步外的一個房間會出現「北極星的指引」，走到那裡清房可以領取獎賞（之後 {p.questCooldown} 個房間不再觸發）。"),
  ...T("guiding_needle", "引路針", "它失去了力量，不再運作。第一次裝上時帶來詛咒「惶惶」（最大生命 −{pct.anxiety}，直到身上不再有引路針）。擊敗小頭目品質 +{p.perMiniBoss}、首領 +{p.perBoss}；品質達到 {p.complete} 時修好，變成「引路針・滿」。"),
  ...T("last_starlight", "微型黑洞", "每 {p.cooldown} 秒，此技能的施放被強化：在面向方向最近的敵人處（{p.maxRange} 格內）產生黑洞，{p.duration} 秒內每 {p.interval} 秒對 {p.radius} 格內敵人造成 {g.apRatio} AP 光屬性魔法傷害，並把 {p.pull} 格內的敵人吸向中心。"),
  // 引路針的任務標記、詛咒、料理鍋的菜（src/run/gem_effects.js；名稱本作命名）
  "roommod.guiding_rift.name": "北極星的指引",
  "roommod.guiding_rift.desc": "引路針・滿指向這裡：清掉這個房間，祭壇旁會留下一份獎賞（獨特記憶）。",
  "rmm.curse.crippling_anxiety": "惶惶",
  "rmm.cooking.cookAd": "燉尾刺生魚片：攻擊力 +{n}", "rmm.cooking.cookAp": "墨河拿鐵：法力 +{n}", "rmm.cooking.cookArmor": "星塵湯：護甲 +{n}",
  "rmm.cooking.cookCrit": "辣炒蛛足：暴擊率 +{n}%", "rmm.cooking.cookHp": "葉犬沙拉：最大生命 +{n}", "rmm.cooking.cookGold": "炸金條：金幣 +{n}",
  ...T("soul_lantern", "魂燈精華", "受到致命傷害時改為保留 1 點生命並無敵 {p.invuln} 秒，回復「品質 × {p.healPerQuality}」生命（溢出的部分轉為護盾），然後這個精華毀壞。"),
};

/** 行為驗證：每個處理器需要的數字參數。 */
const NEED = {
  elAftershock: ["delay", "radius", "stun", "maxHits"], elApathy: ["reduce", "duration"], elBlossom: ["reduce"], elClemency: [],
  elCrimson: ["radius", "delay", "bossHeal"], elDireness: ["threshold", "interval"], elDomination: ["critChance", "perCrit"], elFangs: ["range", "speed", "every"],
  elFever: ["delay", "radius", "radiusPerStack", "ampPerStack", "proc"], elFlexibility: ["ticks", "interval", "keep"], elInsensitivity: ["duration", "perDist", "delay", "radius"],
  elInsight: ["radius", "duration", "cooldown", "startDelay", "interval", "proc"], elInversion: ["cdAmp"], elMetal: [], elMight: ["unit", "ampPerUnit"],
  elObsidian: ["window"], elOmega: ["stacks", "interval"], elOpportunity: ["cooldown"], elOurStoryDone: [], elOurStoryDraft: ["killCount", "addedQuality", "threshold"],
  elOverload: ["hpCost"], elPain: ["radius", "procMult"], elPredation: ["hunterOrbs", "bossOrbs", "ad", "ap", "hp"], elProtection: ["duration", "cooldown"],
  elReflex: ["range", "icd", "armorTime", "length", "width", "knockback"], elThunder: ["delay", "range", "interval", "radius", "offset"], elTwilight: ["minStack", "delay"],
  elUmbra: ["critAt"], elVirtue: ["perQuality"], elGift: ["threshold"], elChaosApple: [], elCulinary: ["grace"], elDivineFaith: ["amp", "hp", "grace"],
  elEmbertail: ["bounce", "proc", "checkRange", "interval", "critAt", "fireAmp"], elHeartOfGold: ["spend"], elLiberty: ["duration", "ultMult"], elMetalCrystal: [],
  elParanoia: ["duration", "interval", "range"], elPerfect: [], elPureWhite: ["cooldown", "minShots", "delay", "interval", "maxTime", "proc", "speed"],
  elSolarEye: ["cooldown", "delay", "range", "ticks", "interval", "proc", "fireAmp"], elSupersymmetry: ["delay"], elSuppressedArcanum: ["hpCost", "shieldTime", "lowHp", "lowAmp", "delay", "radius"],
  elEternalFlame: ["duration", "critAt"], elGlacialCore: ["cooldown", "coldAmp", "radius", "delay", "maxShots", "minShot", "maxShotHp", "speed"], elCompass: [],
  elLastStarlight: ["cooldown", "interval", "duration", "radius", "pull", "pullSpeed", "maxRange", "delay", "proc"], elSoulPrison: ["invuln", "healPerQuality"],
};
const behaviors = Object.fromEntries(Object.entries(NEED).map(([name, keys]) => [name, {
  kinds: ["essence"],
  validate: (p) => (p && typeof p === "object" ? keys.filter((k) => typeof p[k] !== "number").map((k) => `參數 ${k} 必須是數字`) : ["params 必須是物件"]),
}]));
behaviors.mod_guiding_rift = { kinds: ["roommod"], validate: () => [] };

/** 精華觸發特效（procKind 對到模擬發的 essence.proc kind）。 */
import { onBuff, brief, orbitAura, riseAura, ringAura, glintAura } from "../buff_fx.js"; // 持續型增益的身上特效零件
const fx = (name, o = {}) => ({ fx: name, ...o });
const essenceFx = {
  "essence.frost_quake_core": { color: "#b8e4ff", procKind: "elFrostQuake", proc: [fx("custom/ice-spike-ring", { speed: 1.4, light: 0.35, opts: { radius: 104 } })] }, // 寒冷衝擊波
  "essence.cold_apathy_scale": { color: "#a8d0f0", procKind: "elApathyArmor", proc: [fx("impacts/shield-block", { at: "hero", speed: 1.5 })] }, // 寒甲
  "essence.bloom_graft": { color: "#f0b0d8", procKind: "elBloomHeal", proc: [fx("nature/healing-bloom", { at: "hero", speed: 1.6, light: 0.25 })] }, // 綻放治療
  "essence.mercy_vein": { color: "#c0f0d0", procKind: "elMercyHeal", proc: [fx("holy/heal", { at: "hero", speed: 1.8, light: 0.2 })] }, // 吸血回復
  "essence.crimson_bloom_core": { color: "#e03050", procKind: "elCrimsonBurst", proc: [fx("shadow/dark-explosion", { scale: 0.4, speed: 1.8, light: 0.4 })] }, // 緋紅爆炸（事件沒帶半徑：照資料的半徑 2 格，暴擊率會再大一點，取 ×1.3 ÷ 原始半徑 105 像素）
  "essence.dominion_crown": { color: "#ffd070", procKind: "elDominionCrit", proc: [fx("impacts/crit-hit", { speed: 1.6 })] }, // 暴傷累積
  "essence.twin_fang": { color: "#f0e8d8", procKind: "elFangHit", proc: [fx("melee/claw-swipe", { turn: true, speed: 1.8 })] }, // 獠牙咬合
  "essence.fever_seed": { color: "#ff8040", procKind: "elFeverBurst", proc: [fx("explosions/small-explosion", { fit: true, speed: 1.6, light: 0.45 })] }, // 熱疫爆炸
  "essence.yield_reed_knot": { color: "#b0e0b0", procKind: "elReedSplit", proc: [fx("water/ripples", { at: "hero", speed: 2, life: 0.6, light: 0.15 })] }, // 分攤傷害
  // 鈍感外殼：炸彈從英雄丟出（模擬的無傷害投射物，style "skill" 用精華顏色），飛到放彈點時爆炸＝傷害那一刻（2026-11-30 使用者指示）。
  //   原本 explosions/grenade 從左邊 8 格外拋進來、1.62 秒才爆（÷1.8＝晚 0.9 秒），而且爆在原點右邊約 2.6 格。
  "essence.ember_step_mine": { color: "#ffa060", procKind: "elEmberMine", proc: [fx("explosions/small-explosion", { fit: true, speed: 1.6, life: 1.2, light: 0.4 })] },
  "essence.clear_insight_eye": { color: "#fff6c0", procKind: "elInsightLight", proc: [fx("holy/smite", { speed: 1.8, light: 0.35 })] }, // 光擊
  "essence.iron_toll_chip": { color: "#c8d0d8", procKind: "elIronToll", proc: [fx("impacts/hit-flash", { at: "hero", speed: 1.6 })] }, // 擊殺減冷卻
  "essence.obsidian_lure": { color: "#8060c0", procKind: "elObsidianHit", proc: [fx("shadow/void-orb", { speed: 2, life: 0.5, light: 0.3 })] }, // 黑曜一擊
  "essence.final_mark": { color: "#d8e0ff", procKind: "elFinalCast", proc: [fx("arcane/rune-circle", { at: "hero", speed: 2, life: 0.6, layer: "back", light: 0.25 })] }, // 終焉施放
  "essence.gap_feather": { color: "#d0f4ff", procKind: "elGapFeather", proc: [...riseAura(brief(0.5), { count: 5 })] }, // 迴避回復（往上的光點；原本的 status/haste 會畫出替身人形）
  "essence.overload_wick": { color: "#ff6060", procKind: "elOverloadCost", proc: [...glintAura(brief(0.6)), ...riseAura(brief(0.6), { count: 6 })] }, // 以血強化（頭上小星＋往上的血色光點；原本的 status/rage 會畫出替身人形）
  "essence.pain_ripple_stone": { color: "#d080b0", procKind: "elPainRipple", proc: [fx("impacts/blunt-hit", { speed: 1.6, light: 0.25 })] }, // 痛楚擴散
  "essence.prey_hunter_fang": { color: "#e0c070", procKind: "elPreyOrb", proc: [fx("arcane/mana-burst", { speed: 2, light: 0.3 })] }, // 力量寶珠
  "essence.bulwark_sigil": { color: "#e8e0b0", procKind: "elBulwark", proc: [fx("holy/divine-shield", { at: "hero", follow: true, life: 1, opts: { radius: 16 }, light: 0.25 }), ...ringAura(onBuff("bulwark"), { radius: 13 })] }, // 護甲＋不可阻擋；護甲期間腳下虛線環（使用者指示 2026-12-03：持續型增益期間身上要有特效）
  "essence.reflex_frost_scale": { color: "#a0e8ff", procKind: "elReflexFrost", proc: [fx("ice/frost-breath", { at: "hero", turn: true, life: 0.45 })] }, // 寒流
  "essence.thunder_call_bell": { color: "#fff8a0", procKind: "elThunderStrike", proc: [fx("lightning/lightning-strike", { speed: 1.6, light: 0.45 })] }, // 落雷
  "essence.nightfall_veil": { color: "#7060c0", procKind: "elNightfall", proc: [fx("explosions/implosion", { speed: 2.2, life: 0.6, light: 0.3 })] }, // 吸取暗層（往內收；原本 life-steal 固定從右邊飛來，稽核 C0）
  "essence.umbra_shard": { color: "#9060b0", procKind: "elUmbraHeal", proc: [fx("explosions/implosion", { at: "hero", speed: 2.2, life: 0.6, light: 0.25 })] }, // 暗屬吸血（往身上收；原本 life-steal 固定從右邊飛來，稽核 C0）
  "essence.gift_blossom": { color: "#ffc0d0", procKind: "elGiftBreak", proc: [fx("nature/leaf-storm", { at: "hero", speed: 1.6, life: 0.8 })] }, // 花碎
  "essence.discord_apple": { color: "#d05050", procKind: "elDiscordShift", proc: [fx("arcane/blink-in", { at: "hero", speed: 1.5 })] }, // 記憶變形
  "essence.devout_lamp": { color: "#fff4d8", procKind: "elFaithStack", proc: [fx("holy/feather-burst", { at: "hero", speed: 1.6 })] }, // 信仰疊層
  "essence.kitchen_spice": { color: "#ffd090", procKind: "elCulinary", proc: [fx("holy/feather-burst", { speed: 1.8, life: 0.6 })] }, // 掉出食材
  "essence.guiding_needle": { color: "#f0e0a0", procKind: "elCompassCharge", proc: [fx("impacts/crit-hit", { speed: 1.4 })] }, // 首領／小頭目的力量注入引路針
  "essence.ember_tail_plume": { color: "#ff9050", procKind: "elEmberBounce", proc: [fx("fire/spirit-flame", { speed: 2, life: 0.5, light: 0.35 })] }, // 火焰彈跳
  "essence.gold_heart_sand": { color: "#ffd850", procKind: "elGoldCast", proc: [fx("holy/halo", { at: "hero", speed: 1.8, light: 0.3 })] }, // 花金強化
  "essence.unbound_wing": { color: "#c8f8e8", procKind: "elUnbound", proc: [fx("arcane/spell-charge", { at: "hero", speed: 1.8, life: 0.6 }), ...orbitAura(onBuff("liberty"), { count: 3, speed: 1.1 })] }, // 屬性爆發；加成期間三顆光點繞身（使用者指示 2026-12-03：持續型增益期間身上要有特效；終極技能的加成較久，光點跟著久）
  "essence.dread_eye": { color: "#c04040", procKind: "elDreadCast", proc: [fx("status/confused", { at: "hero", speed: 1.6 })] }, // 疑懼自動施放
  "essence.pure_white_plume": { color: "#ffffff", procKind: "elPureShot", proc: [fx("arcane/arcane-orb", { speed: 2.2, life: 0.4, light: 0.3 })] }, // 光彈命中
  "essence.blaze_sun_eye": { color: "#ffc030", procKind: "elSolarRain", proc: [fx("fire/meteor", { speed: 2, light: 0.4 })] }, // 日光降下
  "essence.shield_heart": { color: "#e8f4ff", procKind: "elShieldHeart", proc: [fx("scifi/force-field", { at: "hero", follow: true, life: 0.8, light: 0.2 })] }, // 護盾充滿／受損
  "essence.sealed_arcanum": { color: "#ffe890", procKind: "elArcanumBlast", proc: [fx("holy/sunburst", { fit: true, speed: 1.6, light: 0.45 })] }, // 金色爆炸
  "essence.undying_flame": { color: "#ff7030", procKind: "elEternalCurse", proc: [fx("fire/spirit-flame", { speed: 1.5, life: 0.8 })] }, // 不滅詛咒
  "essence.abyss_ice_core": { color: "#90d8ff", procKind: "elGlacialHeal", proc: [fx("ice/snowflake-burst", { at: "hero", speed: 1.8, light: 0.3 })] }, // 冰核回復
  "essence.last_starlight": { color: "#c0a8ff", procKind: "elStarHole", proc: [fx("shadow/black-hole", { life: 5, light: 0.3, layer: "back" })] }, // 黑洞
  "essence.soul_lantern": { color: "#80f0e0", procKind: "elSoulLantern", proc: [fx("holy/heal-aoe", { at: "hero", speed: 1.4, light: 0.35 })] }, // 魂燈救命
};

export default { definitions, locale, behaviors, fx: {}, essenceFx };
