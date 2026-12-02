// 星座效果處理器（規格 catalogs/stars.json，behavior/csharp/Se_Star_*.cs）。建英雄時依 setup.stars = [{ id, level }] 套用。
// 每個處理器拿到「目前等級的值」v（params.values[level-1]）與 ctx { level, skill }（skill＝彈性星指定的技能實例）。
// run 層的效果（起始技能等級、拆解加成、祭壇多掉、起始金幣、商店折扣…）由 src/run/ 透過 starValue(content, stars, effect) 讀取。
// 角色專屬星只套用到該角色；彈性星（skillRef＝規格 skill.00xx）只在裝著那個技能時生效（換技能後 rebuildHero 會重算）。
// 呼叫者：src/sim/hero.js（createHero）、src/run/run.js（heroMaxHp 用 starMaxHp）。

import { ticks } from "./world.js";
import { heal } from "./combat.js";
import { BATCH_STAR_HANDLERS } from "./batches/index.js";
import { handlerTable } from "./handler_table.js";
import { STAR_MAXHP_STEPS } from "./batches/stars_more.js";
import { starFitsHero } from "../content/stars.js";

export const starLevelValue = (def, level) => def.params.values[Math.max(0, Math.min(def.params.values.length, level) - 1)];
/** 星的某個參數在這個等級的值：陣列取該等級（超過就取最後一個），數字直接用。 */
export const starParam = (def, level, key) => {
  const v = def.params[key];
  return Array.isArray(v) ? v[Math.max(0, Math.min(v.length, level) - 1)] : v;
};
/** 彈性星指定的技能：英雄身上 sourceRef 相同（或 id 相同）的技能實例，沒裝就是 null。 */
export const starSkillOf = (hero, def) => (def.skillRef || def.skillId ? Object.values(hero.skills).find((s) => s.def.sourceRef === def.skillRef || s.id === def.skillId) ?? null : null);

const elementOf = (hit, element) => (element === "any" ? !!hit.element : hit.element === element);

const BASE_STAR_HANDLERS = {
  starStatFlat(world, hero, def, v) {
    // 「前幾個區域」限定的暫時加成（規格 buffedZoneCount）：區域序號 < earlyZones 才生效
    if (def.params.earlyZones && (world.encounter?.zoneIndex ?? 0) >= def.params.earlyZones) return;
    hero.stats[def.params.stat] += v;
  },
  starAttackSpeed(world, hero, def, v) { hero.stats.attackSpeed += v / 100; },
  starBossAmp(world, hero, def, v) { hero.globalHitMods.push((w, h, t) => (t.boss ? { amp: v } : null)); },
  starCritDamage(world, hero, def, v) { hero.stats.critMultiplier *= 1 + v; },
  starElementAmp(world, hero, def, v) { hero.globalHitMods.push((w, h, t, hit, element) => (elementOf({ element }, def.params.element) ? { amp: v } : null)); },
  starStackAmp(world, hero, def, v) { hero.elementAmp = hero.elementAmp ?? {}; hero.elementAmp[def.params.element] = (hero.elementAmp[def.params.element] ?? 0) + v; },
  starUltimateHaste(world, hero, def, v) { hero.ultChargeSpeed = (hero.ultChargeSpeed ?? 0) + v; }, // 規格 Se_Star_D_UltimateChargeSpeed：所有終極技充能速度 ×(1+v)（src/sim/ultimate_charge.js）
  starLowerAsHigherAd(world, hero, def, v) { hero.stats.attackSpeed *= 1 - def.params.penalty / 100; hero.stats.attackDamage += v; },
  starScalingStat(world, hero, def, v) {
    // 毀滅：每 5 個英雄等級 +v；生命：每個英雄等級 +v（等級 1 起算）
    const bonusAt = (lvl) => (def.params.perLevel ? v * lvl : v * Math.floor(lvl / 5));
    let applied = bonusAt(hero.level);
    hero.stats[def.params.stat] += applied;
    hero.hooks.onLevelUp.push((w, h) => {
      const next = bonusAt(h.level);
      h.stats[def.params.stat] += next - applied;
      if (def.params.stat === "armor") h.armor += next - applied;
      if (def.params.stat === "maxHp") { const old = h.maxHp; h.maxHp = Math.round(h.stats.maxHp); h.hp += h.maxHp - old; }
      applied = next;
    });
  },
  starHealOnKill(world, hero, def, v) { hero.hooks.onKill.push((w, h) => heal(w, h, h.maxHp * v, "star")); },
  starHealOnAttack(world, hero, def, v) {
    hero.hooks.onHit.push((w, h, t, hit, result) => { if (hit.tags?.basic) heal(w, h, h.maxHp * v * (result?.crit ? def.params.critAmp : 1), "starHealOnAttack"); }); // 原因獨立：畫面不播回血花（使用者指示，event_fx.js）
  },
  starDodgeCooldown(world, hero, def, v) {
    const mv = hero.skills.movement;
    if (!def.params.healthThreshold) { mv.params.rechargeTime *= 1 - v; return; }
    const base = mv.params.rechargeTime;
    hero.lowHealthDodge = () => (hero.hp / hero.maxHp < def.params.healthThreshold ? base * (1 - v) : base);
  },
  starHealAmp(world, hero, def, v) { hero.healAmp = (hero.healAmp ?? 1) * (1 + v); hero.shieldAmp = (hero.shieldAmp ?? 1) * (1 + v); },
  starHealthUpHealDown(world, hero, def, v) { hero.stats.maxHp *= 1 + v; hero.healAmp = (hero.healAmp ?? 1) * (1 - def.params.healReduction); },
  starFatalProtection(world, hero, def, v) {
    // 規格：受到致命傷時改為無敵 v 秒（本作每個房間一次，假設）
    let used = false;
    hero.onFatal = (w, h) => {
      if (used) return false;
      used = true;
      h.invulnUntil = w.tick + ticks(v);
      h.dodgeInvuln = false;
      return true;
    };
  },
  starHitImmune(world, hero, def, v) {
    // 規格：每 v 秒完全擋下一次傷害
    let readyAt = 0;
    hero.incomingMods = hero.incomingMods ?? [];
    hero.incomingMods.push((w, h, hit, amount) => {
      if (w.tick < readyAt || amount <= 0) return amount;
      readyAt = w.tick + ticks(v);
      return 0;
    });
  },
  starDustOnKill(world, hero, def, v) {
    hero.dustOnKill = { chance: v, amount: def.params.amount };
  },
  starRegenChance(world, hero, def, v) { hero.regenChanceBonus = (hero.regenChanceBonus ?? 0) + v; }, // 回復球（規格的 potion）掉落機率 ×(1+v)
  starRegenHeal(world, hero, def, v) { hero.orbHealAmp = (hero.orbHealAmp ?? 0) + v; }, // 回復球回復量 +v
  starRun() {}, // run 層效果（src/run/run.js 讀 starValue）
};

/** 內建星座（builtIn：夢屑之星）：每位角色都有、最高等級。 */
export const builtInStars = (content) => content.all("star").filter((d) => d.builtIn).map((d) => ({ id: d.id, level: d.params.values.length }));

/** 建英雄時套用全部星座（別的角色的專屬星略過；彈性星的技能沒裝就略過）。內建星一律套用一次（舊存檔裡選過的同一顆略過，不會重複）。 */
export function applyStars(world, hero, stars = []) {
  const list = (stars ?? []).filter((s) => !(world.content.has(s.id) && world.content.get(s.id).builtIn)).concat(builtInStars(world.content));
  for (const entry of list) {
    const { id, level } = entry;
    if (!world.content.has(id)) continue;
    const def = world.content.get(id);
    if (!starFitsHero(world.content, def, hero.contentId)) continue;
    const skill = starSkillOf(hero, def);
    if ((def.skillRef || def.skillId) && !skill) continue;
    // entry.stacks：一局中累積的層數（例如用過幾次指引祭壇），記在 run.stars 的紀錄上
    STAR_HANDLERS[def.behavior]?.(world, hero, def, starLevelValue(def, level), { level, skill, stacks: entry.stacks ?? 0 });
  }
}

/**
 * run 層讀取星座效果（例如 "startSkillLevel"）：回傳數值總和或 0。
 * 一顆星可以有 params.effect（值＝values）或 params.effects { 效果名: 參數名 }（一顆星同時有好幾個 run 層效果）。
 */
export function starValue(content, stars, effect) {
  let total = 0;
  for (const { id, level } of stars ?? []) {
    if (!content.has(id)) continue;
    const def = content.get(id);
    if (def.params.effect === effect) total += starLevelValue(def, level);
    const key = def.params.effects?.[effect];
    if (key) total += starParam(def, level, key) ?? 0;
  }
  return total;
}

/**
 * 星座對最大生命的影響（run 層計算，與英雄身上套用的順序與算法一致）。heroLevel：英雄等級；
 * skillIds：目前裝備的技能 id（彈性星只在裝著指定技能時算）。
 */
export function starMaxHp(content, stars, hp, heroLevel = 1, heroId = null, skillIds = []) {
  for (const entry of stars ?? []) {
    const { id, level } = entry;
    if (!content.has(id)) continue;
    const st = content.get(id), v = starLevelValue(st, level);
    if (heroId && !starFitsHero(content, st, heroId)) continue;
    if ((st.skillRef || st.skillId) && !skillIds.some((sid) => sid === st.skillId || (content.has(sid) && content.get(sid).sourceRef === st.skillRef))) continue;
    if (st.behavior === "starStatFlat" && st.params.stat === "maxHp") hp += v;
    else if (st.behavior === "starScalingStat" && st.params.stat === "maxHp") hp += st.params.perLevel ? v * heroLevel : v * Math.floor(heroLevel / 5);
    else if (st.behavior === "starHealthUpHealDown") hp *= 1 + v;
    else if (STAR_MAXHP_STEPS[st.behavior]) hp = STAR_MAXHP_STEPS[st.behavior](st, level, hp, heroLevel, entry.stacks ?? 0);
  }
  return hp;
}

/** 總表：本體＋批次內容的處理器（查找時合併，見 handler_table.js）。 */
export const STAR_HANDLERS = handlerTable(BASE_STAR_HANDLERS, () => BATCH_STAR_HANDLERS);
