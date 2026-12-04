// 內容批次「stars_more」（規格資料夾補齊，2026-11-27 夜）：星座（局外成長）的其餘通用星＋九位角色的專屬星。
//   通用星在這個檔案；角色專屬星（含彈性 F 星）在 stars_more_heroes.js（同一批次，這裡合併）。
//   規格：catalogs/stars.json、spec/stars/*.md、behavior/csharp/Se_Star_*.cs。名稱為本作命名（不用規格包的翻譯名）。
//   效果清單（params.mods／while／on／hitAmp／takenAmp…）的格式見 src/sim/batches/stars_more_kit.js 檔頭；
//   run 層效果（params.effect／effects）見 src/run/star_effects.js。
//   unavailable: true＝本作還沒有那個系統：圖鑑看得到，星座盤不能選。
import HEROES from "./stars_more_heroes.js";

const star = (key, category, behavior, ref, params, icon, extra = {}) => ({
  id: `star.${key}`, kind: "star", category, behavior, nameKey: `star.${key}.name`, descKey: `star.${key}.desc`, sourceRef: ref, icon, params, ...extra,
});
const D = (shape, hue = "#ff9a6a") => ({ shape, hue });
const L = (shape, hue = "#8fe0a0") => ({ shape, hue });
const I = (shape, hue = "#b8a8ff") => ({ shape, hue });
const NA = { unavailable: true };

const GENERIC = [
  // ---- 毀滅 D ----
  star("crit_decay", "D", "starCritDecay", "Se_Star_D_CritUpHitDecay", { values: [0.25, 0.35, 0.45], decay: 0.01, gracePeriod: 0.55 }, D("star", "#ffe27a")),
  star("soul_bloom", "D", "starMods", "Se_Star_D_LowerADScalingAP", { values: [1.5, 2, 2.5], penalty: 35, mods: [{ stat: "attackDamage", pct: "-penalty" }, { stat: "abilityPower", perLevel: "values" }] }, D("orb", "#d0b0ff")),
  star("beast_form", "D", "starMods", "Se_Star_D_LowerAPScalingAD", { values: [1, 1.5, 2], penalty: 40, mods: [{ stat: "abilityPower", pct: "-penalty" }, { stat: "attackDamage", perLevel: "values" }] }, D("paw")),
  star("rift_banner", "D", "starFirstCastAmp", "Se_Star_D_RiftFirstCastDamageUp", { values: [0.9, 1.2, 1.5] }, D("crown", "#ffb070")),
  star("gathering_storm", "D", "starMods", "Se_Star_D_ScalingAttackSpeedWithPenalty", { values: [1, 1.2, 1.4, 1.6], penalty: 10, mods: [{ stat: "attackSpeed", add: "-penalty", scale: 0.01 }, { stat: "attackSpeed", perLevel: "values", scale: 0.01 }] }, D("wind", "#a0d0ff")),
  star("shield_breaker", "D", "starMods", "Se_Star_D_ShieldDamageAmp", { values: [0.2, 0.3, 0.4, 0.5], hitAmp: { shieldAmp: "values", critFlag: true, targetShielded: true } }, D("shield", "#ffb08a")),
  // ---- 生命 L ----
  star("armor_on_travel", "L", "starMods", "Se_Star_L_ArmorOnTravel", { values: [2.5, 3, 3.5, 4], mods: [{ stat: "armor", add: "values", perZone: "each" }] }, L("shield", "#b0e0a0")),
  star("chill_guard", "L", "starMods", "Se_Star_L_DamageReductionFromChilled", { values: [0.19, 0.21, 0.23, 0.25], takenAmp: { amp: "-values", fromChilled: true } }, L("frost", "#a0e0ff")),
  star("element_resist", "L", "starElementResist", "Se_Star_L_ElementalResistance", { values: [0.4, 0.45, 0.5, 0.55] }, L("gem", "#c0f0c0")),
  star("guidance_discount", "L", "starRunEffect", "Se_Star_L_GuidanceShrineDiscount", { values: [0.25, 0.5, 0.75, 1], effect: "guidanceDiscount" }, L("leaf", "#e0f0a0")),
  star("guidance_growth", "L", "starEntryStacks", "Se_Star_L_IncreaseMaxHealthByGuidance", { values: [20, 25, 30, 35], blessed: [50, 60, 70, 80], effects: { guidanceHp: "values" }, mods: [{ stat: "maxHp", add: "values" }] }, L("heart", "#d0f0a0")),
  star("periodic_armor", "L", "starMods", "Se_Star_L_PeriodicScalingArmor", { values: [7, 10, 13, 16], zones: 3, mods: [{ stat: "armor", add: "values", perZone: 3 }] }, L("shield", "#90d0b0")),
  star("ignore_delusion", "L", "starIgnoreDelusion", "Se_Star_L_IgnoreDelusion", { values: [15, 12, 10] }, L("eye", "#d0c0ff")), // 迷惘來自幻膚（src/sim/mirage_skin.js）
  star("potion_on_trade", "L", "starRunEffect", "Se_Star_L_PotionOnBuyOrSell", { values: [1, 2, 3], effect: "tradePotion" }, L("heart", "#ffd0a0")),
  // ---- 想像 I ----
  star("dismantle_reroll", "I", "starRunEffect", "Se_Star_I_DismantleReroll", { values: [1, 2, 3], effect: "dismantleReroll" }, I("gem", "#d0a0ff")),
  star("chaos_extra", "I", "starRunEffect", "Se_Star_I_AdditionalChaosChance", { values: [0.12, 0.14, 0.16, 0.18, 0.2], effect: "doubleChaos" }, I("orb", "#ff90d0")),
  star("reverse_thinking", "I", "starRunEffect", "Se_Star_I_DismantleDustToBonusGold", { values: [0.15, 0.2, 0.25, 0.3], effect: "dismantleGold" }, I("gem", "#ffe08a")),
  star("ordered_chaos", "I", "starRunEffect", "Se_Star_I_ExtraChaosOptionGoldOnUse", { values: [15, 20, 25], added: 1, effects: { chaosChoices: "added", chaosGold: "values" } }, I("orb", "#ffa0e0")),
  star("first_boss_gem", "I", "starRunEffect", "Se_Star_I_FirstBossGemDrop", { values: [1, 2, 3], quality: 10, effects: { firstBossGems: "values", firstBossGemQuality: "quality" } }, I("gem", "#a0ffd0")),
  star("pickpocket", "I", "starCritGold", "Se_Star_I_GoldPerCrit", { values: [0.7, 1, 1.3] }, I("star", "#ffd27a")),
  star("glass_pocket", "I", "starKillGold", "Se_Star_I_GoldRiskAndReturn", { values: [0.15, 0.3, 0.45], lossRatio: 0.02, lossCooldown: 1.5 }, I("gem", "#c0e8ff")),
  star("hoarding", "I", "starKillGold", "Se_Star_I_KillGoldBonus", { values: [0.04, 0.06, 0.08, 0.1] }, I("crown", "#ffd27a")),
  star("maw_polish", "I", "starRunEffect", "Se_Star_I_MawDiscountAndProtection", { values: [0.2, 0.3, 0.4, 0.5], effect: "mawDiscount" }, I("eye", "#ff9a9a")),
  star("monster_charm", "I", "starRunEffect", "Se_Star_I_MoreShopItems", { values: [0.5, 0.75, 1], effect: "shopExtraChance" }, I("paw", "#ffc0a0")),
  star("haggler", "I", "starRunEffect", "Se_Star_I_ShopDiscount", { values: [0.1, 0.12, 0.14, 0.16, 0.18], effect: "shopDiscount" }, I("crown", "#ffe0a0")),
  star("refresh_token", "I", "starRunEffect", "Se_Star_I_ShopRefreshToken", { values: [1, 2, 3], max: 3, effects: { platinumTokens: "values", platinumMax: "max" } }, I("gem", "#e0e0ff")),
  star("start_gold", "I", "starRunEffect", "Se_Star_I_StartGold", { values: [50, 70, 90, 110], effect: "startGold" }, I("crown", "#ffd060")),
];

const LOCALE = {
  "star.cat.F": "彈性",
  "ui.stars.hint": "每位角色每類的格數不同，放不下的星會佔彈性格；彈性星只在裝著指定技能時生效。點選裝上／卸下。", // 使用者 2026-12-02：不用寫「全部已解鎖」
  "ui.stars.unavailable": "這個系統還沒開放（圖鑑收錄，暫時不能裝）",
  "ui.stars.heroOnly": "專屬",
  "ui.stars.skillOnly": "需裝備",
  "ui.stars.skillMissing": "起始配裝沒有選這招，這顆星暫時不會生效",
  "star.crit_decay.name": "凝神之星", "star.crit_decay.desc": "暴擊率 +{spct.values}。受到敵人傷害時，這個加成永久減少 {pct.decay}（燃燒不算；0.55 秒內只算一次）。",
  "star.soul_bloom.name": "魂綻之星", "star.soul_bloom.desc": "攻擊力 −{p.penalty}%，但每升一級法力 +{s.values}。",
  "star.beast_form.name": "獸心之星", "star.beast_form.desc": "法力 −{p.penalty}%，但每升一級攻擊力 +{s.values}。",
  "star.rift_banner.name": "破門之旗", "star.rift_banner.desc": "每進入一個房間，第一個施放的記憶（迴避除外）那一次施放造成的傷害 +{spct.values}，並視為暴擊。",
  "star.gathering_storm.name": "聚嵐之星", "star.gathering_storm.desc": "攻擊速度 −{p.penalty}%；每升一級攻擊速度 +{s.values}%。",
  "star.shield_breaker.name": "裂幕之星", "star.shield_breaker.desc": "對敵人護盾造成的傷害 +{spct.values}，並視為暴擊。",
  "star.armor_on_travel.name": "行旅之甲", "star.armor_on_travel.desc": "每進入一個新區域，護甲 +{s.values}（第一個區域就算一次）。",
  "star.chill_guard.name": "寒息之盾", "star.chill_guard.desc": "受到身上帶寒冷的敵人傷害 −{spct.values}。",
  "star.element_resist.name": "澄心之星", "star.element_resist.desc": "身上的寒冷、光、暗狀態持續時間 −{spct.values}；燃燒改為燃燒傷害 −{spct.values}。",
  "star.guidance_discount.name": "虔誠之星", "star.guidance_discount.desc": "指引祭壇的價格 −{spct.values}。",
  "star.guidance_growth.name": "引光增生", "star.guidance_growth.desc": "每使用一次指引祭壇，最大生命永久 +{s.values}（受祝福的指引祭壇 +{s.blessed}；從下一個房間起生效）。",
  "star.periodic_armor.name": "千里之甲", "star.periodic_armor.desc": "每走過 {p.zones} 個區域，護甲 +{s.values}。",
  "star.ignore_delusion.name": "清明之星", "star.ignore_delusion.desc": "每 {s.values} 秒無視一次迷惘（幻膚・迷惘給的狀態；擋下後 0.55 秒內的也一起擋）。",
  "star.potion_on_trade.name": "買賣藥香", "star.potion_on_trade.desc": "跟商人用金幣買或賣東西時，商人旁掉一個回復球；每位商人最多 {s.values} 次。",
  "star.dismantle_reroll.name": "命運交易", "star.dismantle_reroll.desc": "每個區域前 {s.values} 次拆解，改為換成同稀有度的另一個隨機物品（不給夢塵；角色專屬記憶不算）。",
  "star.chaos_extra.name": "太初之星", "star.chaos_extra.desc": "得到混沌祭壇獎勵（小頭目、伏擊）時，有 {spct.values} 機率多一座。",
  "star.reverse_thinking.name": "逆想之星", "star.reverse_thinking.desc": "拆解記憶或精華時，另得到相當於所得夢塵 {spct.values} 的金幣。",
  "star.ordered_chaos.name": "序亂之星", "star.ordered_chaos.desc": "混沌選項 +{p.added}，使用混沌時得到 {s.values} 金幣。",
  "star.first_boss_gem.name": "遺寶之星", "star.first_boss_gem.desc": "擊敗第一個首領時，額外掉落 {s.values} 顆品質 {p.quality} 的普通精華。",
  "star.pickpocket.name": "妙手之星", "star.pickpocket.desc": "每個敵人第一次被你的普攻暴擊時，得到 {s.values} 金幣（小數累積）。",
  "star.glass_pocket.name": "玻璃口袋", "star.glass_pocket.desc": "擊殺掉落的金幣 +{spct.values}；但受到敵人傷害時失去持有金幣的 {pct.lossRatio}（至少 1；每 {p.lossCooldown} 秒最多一次）。",
  "star.hoarding.name": "積財之星", "star.hoarding.desc": "擊殺掉落的金幣 +{spct.values}。",
  "star.maw_polish.name": "淨口之星", "star.maw_polish.desc": "末日之口的價格 −{spct.values}；它要吞掉物品時，改成把記憶重設為 1 級、精華重設為品質 10。",
  "star.monster_charm.name": "魅商之星", "star.monster_charm.desc": "商人有 {spct.values} 機率多進 2 件貨（記憶、精粹各 1 件：貨架 6 → 8 件）。",
  "star.haggler.name": "議價之星", "star.haggler.desc": "商人的金幣售價 −{spct.values}。",
  "star.refresh_token.name": "白金之星", "star.refresh_token.desc": "開局與每進一區得到 {s.values} 枚白金幣（最多持有 {p.max} 枚）。在商人旁按互動鍵（手上沒東西時）用 1 枚刷新還沒賣出的貨。",
  // 星座用到的介面文字（白金幣、地圖迷霧；地圖迷霧本身是 src/run/map_fog.js 的通用機制）
  "ui.prompt.refreshShop": "用白金幣刷新貨架（剩 {n} 枚）",
  "node.unknown": "未探索",
  "star.start_gold.name": "行囊之星", "star.start_gold.desc": "開局得到 {s.values} 金幣。",
};

const BEHAVIOR_NAMES = ["starStoneBonus", "starMods", "starSkillMods", "starCritDecay", "starFirstCastAmp", "starKillGold", "starCritGold", "starBossReward", "starKillDust", "starHurtDodge", "starKillDodge", "starFatalMods", "starPotion", "starSummonBonus", "starHealOnDamage", "starCritDot", "starBonusArrow", "starEntryStacks", "starCookie", "starElementResist", "starRunEffect", "starSummonGold", "starAllyUnstoppable", "starShareHeal", "starMerchantHit", "starIgnoreDelusion", "starCanineLover", "starLiveConvert", "starHealDealt"];
BEHAVIOR_NAMES.push("starAutoCast", "starRampSpeed", "starSecondWind"); // 綴頁的自鳴、越走越快、破碎重生（src/sim/batches/stars_more_bismuth.js）
const validateStar = (p, def) => {
  const errs = [];
  if (!Array.isArray(p?.values) || !p.values.length) errs.push("params.values 必須是各等級數值陣列");
  // 效果清單引用的參數鍵要存在（"-鍵" 表示取負值）
  const keyOk = (x) => typeof x !== "string" || x.replace(/^-/, "") in p;
  const scan = (mods) => { for (const m of mods ?? []) for (const k of ["add", "pct", "perLevel", "per5", "ratio", "haste", "taken", "dealt", "healAmp", "shieldAmp", "critAmp", "dodgeCharges", "dodgeCooldown", "dodgeCooldownRatio", "dodgeDistance", "attackRange"]) if (m[k] !== undefined && !keyOk(m[k])) errs.push(`效果清單引用了不存在的參數 ${m[k]}`); };
  scan(p.mods); scan(p.base); scan(p.while?.mods); scan(p.on?.mods); scan(p.perSkill?.mods); scan(p.afterFatal);
  for (const e of p.onCast ?? []) scan(e.mods);
  for (const x of Object.values(p.flags ?? {})) if (!keyOk(x)) errs.push(`flags 引用了不存在的參數 ${x}`);
  if (def.category === "F" && !def.skillRef && !def.skillId && def.behavior === "starSkillMods") errs.push("彈性星要有 skillRef（規格 skill.00xx）");
  return errs;
};

export default {
  // 依類別排序（圖鑑依登錄順序分組，同類放在一起比較好找）
  definitions: [...GENERIC, ...HEROES.definitions].sort((a, b) => "DLIF".indexOf(a.category) - "DLIF".indexOf(b.category)),
  locale: { ...LOCALE, ...HEROES.locale },
  behaviors: Object.fromEntries(BEHAVIOR_NAMES.map((n) => [n, { kinds: ["star"], validate: validateStar }])),
  fx: {},
  essenceFx: {},
};
