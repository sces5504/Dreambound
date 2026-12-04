// 星座（局外成長，規格 catalogs/stars.json 的通用星）。使用者指示：預設全部解鎖（每顆都在最高等級可選）。
// category：D 毀滅、L 生命、I 想像、F 彈性（角色專屬、改某個技能）。每位角色可放的數量照規格 travelers.json 的
//   cDestruction／cLife／cImagination／cFlexible 的 maxCount（HERO_STAR_SLOTS）。
// 規格（UI_Lobby_Constellations_*）：彈性格可放任何星且不減弱；彈性星放在任何格都不減弱。
//   本作設計：星先放進自己類別的格子，滿了再放進彈性格；彈性星先放彈性格，滿了再放任何空格（不做「放錯類別減弱」）。
// 角色專屬星（heroRef＝規格 hero.000X；heroId＝本作角色 id）在 src/content/batches/stars_more*.js；其餘通用星也在那裡補齊。
// params.values：各等級的數值（規格 v0…）；處理器在 src/sim/stars.js 與 src/sim/batches/stars_more.js。說明用 {s.values}（目前等級的值）。
// builtIn: true＝所有角色內建（最高等級），不在星座盤出現也不佔格（目前只有夢屑之星，2026-11-30 使用者指示）。

const star = (key, category, behavior, ref, params, icon) => ({
  id: `star.${key}`, kind: "star", category, behavior, nameKey: `star.${key}.name`, descKey: `star.${key}.desc`, sourceRef: ref,
  icon, params,
});
const D = (shape, hue = "#ff9a6a") => ({ shape, hue });
const L = (shape, hue = "#8fe0a0") => ({ shape, hue });
const I = (shape, hue = "#b8a8ff") => ({ shape, hue });

/** 預設格數（Mist＝女武神的上限；沒有登記的角色用這個）。 */
export const STAR_SLOTS = { D: 6, L: 5, I: 3, F: 4 };
/** 每位角色的格數上限（規格 travelers.json maxCount；使用者指示：全部解鎖＝用最大值）。鍵是角色資料的 sourceRef。 */
export const HERO_STAR_SLOTS = {
  "hero.0001": { D: 2, L: 4, I: 4, F: 8 }, // Aurena
  "hero.0002": { D: 5, L: 3, I: 7, F: 3 }, // Bismuth
  "hero.0003": { D: 3, L: 6, I: 4, F: 5 }, // Cetus（霜鍛）
  "hero.0004": { D: 9, L: 3, I: 3, F: 3 }, // Husk（鉚影）
  "hero.0005": { D: 6, L: 4, I: 4, F: 4 }, // Lacerta（燧痕）
  "hero.0006": { D: 6, L: 5, I: 3, F: 4 }, // Mist（女武神）
  "hero.0007": { D: 4, L: 5, I: 4, F: 5 }, // Nachia
  "hero.0008": { D: 5, L: 7, I: 3, F: 3 }, // Vesper
  "hero.0009": { D: 7, L: 2, I: 6, F: 3 }, // Yubar
};
export const STAR_CATEGORIES = ["D", "L", "I", "F"];

/** 這位角色的格數。 */
export const starSlotsFor = (content, heroId) => HERO_STAR_SLOTS[heroId && content.has(heroId) ? content.get(heroId).sourceRef : ""] ?? STAR_SLOTS;

/** 這顆星可不可以給這位角色用（通用星都可以；專屬星看 heroId 或 heroRef＝角色的 sourceRef）。 */
export function starFitsHero(content, star, heroId) {
  if (!star.heroId && !star.heroRef) return true;
  if (!heroId) return false;
  if (star.heroId === heroId) return true;
  return !!star.heroRef && content.has(heroId) && content.get(heroId).sourceRef === star.heroRef;
}

/**
 * 依序把星放進格子（規則見檔頭）。回傳 { placed: [{ id, slot }], rejected: [id] }；slot 是實際佔用的類別格。
 * 呼叫者：src/run/run.js（validStars）、src/ui/star_board.js（顯示與點選）。
 */
export function fitStars(content, heroId, ids) {
  const caps = starSlotsFor(content, heroId);
  const used = { D: 0, L: 0, I: 0, F: 0 };
  const placed = [], rejected = [], seen = new Set();
  for (const id of ids) {
    const def = content.has(id) ? content.get(id) : null;
    if (!def || def.kind !== "star" || seen.has(id) || def.unavailable || def.builtIn || !starFitsHero(content, def, heroId)) { rejected.push(id); continue; } // builtIn：內建星不佔格
    const order = def.category === "F" ? ["F", "D", "L", "I"] : [def.category, "F"];
    const slot = order.find((c) => used[c] < (caps[c] ?? 0));
    if (!slot) { rejected.push(id); continue; }
    used[slot]++;
    seen.add(id);
    placed.push({ id, slot });
  }
  return { placed, rejected, used, caps };
}

export const STARS = [
  // ---- 毀滅 D ----
  star("attack_damage", "D", "starStatFlat", "Se_Star_D_AttackDamage", { stat: "attackDamage", values: [2, 4, 6, 8] }, D("blade")),
  star("ability_power", "D", "starStatFlat", "Se_Star_D_AbilityPower", { stat: "abilityPower", values: [2, 4, 6, 8] }, D("orb", "#b8a0ff")),
  star("attack_speed", "D", "starAttackSpeed", "Se_Star_D_AttackSpeed", { values: [6, 7.5, 9, 10.5] }, D("wind")),
  star("boss_damage", "D", "starBossAmp", "Se_Star_D_BossDamageAmp", { values: [0.1, 0.12, 0.14, 0.16] }, D("crown")),
  star("crit_chance", "D", "starStatFlat", "Se_Star_D_CritChance", { stat: "critChance", values: [0.05, 0.07, 0.09, 0.11, 0.13] }, D("star")),
  star("crit_damage", "D", "starCritDamage", "Se_Star_D_CritDamage", { values: [0.15, 0.18, 0.21, 0.24] }, D("star", "#ffd27a")),
  star("all_elemental", "D", "starMods", "Se_Star_D_DamageBonusOnAllElemental", { values: [0.18, 0.2, 0.22, 0.24], hitAmp: { amp: "values", allElements: true, critFlag: true } }, D("gem", "#f0c0ff")),
  star("fire_amp", "D", "starFireAmp", "Se_Star_D_FireAmp", { values: [0.3, 0.35, 0.4, 0.45] }, D("flame")),
  star("light_amp", "D", "starStackAmp", "Se_Star_D_LightAmp", { element: "light", values: [0.015, 0.02, 0.025, 0.03] }, D("bolt", "#fff2a0")),
  star("dark_amp", "D", "starStackAmp", "Se_Star_D_DarkAmp", { element: "dark", values: [0.015, 0.02, 0.025, 0.03] }, D("eye", "#c49aff")),
  star("ultimate_charge", "D", "starUltimateHaste", "Se_Star_D_UltimateChargeSpeed", { values: [0.2, 0.25, 0.3, 0.35, 0.4] }, D("crown", "#ffe08a")),
  star("slow_strong", "D", "starLowerAsHigherAd", "Se_Star_D_LowerASHigherAD", { penalty: 20, values: [8, 10, 12, 15] }, D("fist")),
  star("scaling_ad", "D", "starScalingStat", "Se_Star_D_ScalingAttackDamage", { stat: "attackDamage", values: [2, 2.5, 3, 3.5] }, D("blade", "#ffb08a")),
  star("scaling_ap", "D", "starScalingStat", "Se_Star_D_ScalingAbilityPower", { stat: "abilityPower", values: [2, 2.5, 3, 3.5] }, D("orb", "#c8b0ff")),
  star("temp_ad", "D", "starStatFlat", "Se_Star_D_TempAttackDamage", { stat: "attackDamage", values: [14, 16, 18, 20], earlyZones: 3 }, D("thrust")),
  star("temp_ap", "D", "starStatFlat", "Se_Star_D_TempAbilityPower", { stat: "abilityPower", values: [14, 16, 18, 20], earlyZones: 3 }, D("book", "#c8b0ff")),
  // ---- 生命 L ----
  star("armor", "L", "starStatFlat", "Se_Star_L_Armor", { stat: "armor", values: [5, 6.5, 8, 9.5, 11] }, L("shield")),
  star("max_health", "L", "starStatFlat", "Se_Star_L_MaxHealth", { stat: "maxHp", values: [60, 80, 100, 120] }, L("heart", "#ff8a8a")),
  star("heal_on_kill", "L", "starHealOnKill", "Se_Star_L_HealOnKill", { values: [0.014, 0.016, 0.018, 0.02] }, L("heart")),
  star("heal_on_attack", "L", "starHealOnAttack", "Se_Star_L_HealOnAttack", { critAmp: 1.5, values: [0.004, 0.005, 0.006, 0.007] }, L("leaf")),
  star("dodge_cooldown", "L", "starDodgeCooldown", "Se_Star_L_DodgeCooldown", { values: [0.1, 0.14, 0.18, 0.22] }, L("wind")),
  star("dodge_low_health", "L", "starDodgeCooldown", "Se_Star_L_DodgeCooldownOnLowHealth", { healthThreshold: 0.5, values: [0.2, 0.24, 0.28, 0.32] }, L("wind", "#c0f0a0")),
  star("heal_shield_bonus", "L", "starHealAmp", "Se_Star_L_ReceivedHealingAndShieldBonus", { values: [0.12, 0.14, 0.16, 0.18] }, L("leaf", "#a0f0d0")),
  star("scaling_health", "L", "starScalingStat", "Se_Star_L_ScalingMaxHealth", { stat: "maxHp", perLevel: true, values: [15, 18, 21, 24] }, L("heart", "#ffb0a0")),
  star("temp_armor", "L", "starStatFlat", "Se_Star_L_TempArmor", { stat: "armor", values: [7, 14, 21, 28], earlyZones: 2 }, L("shield", "#a0e0c0")),
  star("health_up_heal_down", "L", "starHealthUpHealDown", "Se_Star_L_MaxHealthUpHealDown", { healReduction: 0.5, values: [0.15, 0.2, 0.25] }, L("heart", "#ff6a6a")),
  star("fatal_protection", "L", "starFatalProtection", "Se_Star_L_FatalHitProtection", { values: [1, 1.5, 2, 2.5] }, L("shield", "#fff0a0")),
  star("potion_chance", "L", "starRegenChance", "Se_Star_L_PotionChance", { values: [0.25, 0.5, 0.75, 1] }, L("heart", "#ff9a9a")),
  star("potion_heal", "L", "starRegenHeal", "Se_Star_L_PotionHealAmount", { values: [0.55, 0.65, 0.75, 0.85] }, L("heart", "#ffc0c0")),
  star("post_hit_immune", "L", "starHitImmune", "Se_Star_L_PostHitDamageImmune", { values: [14, 12, 10] }, L("eye", "#a0f0f0")),
  // ---- 想像 I ----
  star("start_skill", "I", "starRun", "Se_Star_I_StartSkill", { effect: "startSkillLevel", values: [1, 2, 3, 4] }, I("book")),
  star("dismantle_bonus", "I", "starRun", "Se_Star_I_DismantleBonus", { effect: "dismantleBonus", values: [0.07, 0.09, 0.11, 0.13, 0.15] }, I("gem")),
  // 夢屑之星：使用者指示改成「所有角色內建、最高等級」，不在星座盤選（builtIn：fitStars／星座盤略過，src/sim/stars.js applyStars 一律套用）
  { ...star("dust_on_kill", "I", "starDustOnKill", "Se_Star_I_DreamDustOnKillChance", { amount: 2, values: [0.12, 0.14, 0.16, 0.18] }, I("star")), builtIn: true },
  star("gem_on_miniboss", "I", "starRun", "Se_Star_I_GemOnMiniBossKill", { effect: "miniBossGemChance", values: [0.4, 0.6, 0.8, 1] }, I("gem", "#a0d8ff")),
  star("more_shrine_items", "I", "starRun", "Se_Star_I_MoreShrineItems", { effect: "shrineExtraChance", values: [0.5, 0.75, 1] }, I("orb")),
  star("first_gem_upgrade", "I", "starRun", "Se_Star_I_FirstGemUpgrade", { effect: "firstGemBonus", values: [40, 70, 100, 130] }, I("gem", "#ffe0a0")),
];
