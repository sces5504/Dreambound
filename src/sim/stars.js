// 星座效果處理器（規格 catalogs/stars.json，behavior/csharp/Se_Star_*.cs）。建英雄時依 setup.stars = [{ id, level }] 套用。
// 每個處理器拿到「目前等級的值」v（params.values[level-1]）與 ctx { level, skill, stacks, state }（skill＝彈性星指定的技能實例；state＝這顆星跨房保留的狀態，run.starState）。
// run 層的效果（起始技能等級、拆解加成、祭壇多掉、起始金幣、商店折扣…）由 src/run/ 透過 starValue(content, stars, effect) 讀取。
// 角色專屬星只套用到該角色；彈性星（skillRef＝規格 skill.00xx）只在裝著那個技能時生效（換技能後 rebuildHero 會重算）。
// 呼叫者：src/sim/hero.js（createHero）、src/run/run.js（heroMaxHp 用 starMaxHp）。

import { ticks, emit } from "./world.js";
import { heal } from "./combat.js";
import { applyStatus } from "./statuses.js";
import { BATCH_STAR_HANDLERS } from "./batches/index.js";
import { handlerTable } from "./handler_table.js";
import { STAR_MAXHP_STEPS } from "./batches/stars_more.js";
import { starFitsHero } from "../content/stars.js";

/** 每 5 級型的段數：5、10、15、20 級各一段（最多 4 段；規格 star.0016／0017 等的 UpdateStatBonus）。 */
export const per5Steps = (lvl) => Math.min(4, Math.floor(lvl / 5));
/** 每級型的段數：等級−1（規格的升級成長一律用 level−1，1 級時是 0）。 */
export const perLevelSteps = (lvl) => Math.max(0, lvl - 1);

export const starLevelValue = (def, level) => def.params.values[Math.max(0, Math.min(def.params.values.length, level) - 1)];
/** 星的某個參數在這個等級的值：陣列取該等級（超過就取最後一個），數字直接用。 */
export const starParam = (def, level, key) => {
  const v = def.params[key];
  return Array.isArray(v) ? v[Math.max(0, Math.min(v.length, level) - 1)] : v;
};
/** 彈性星指定的技能：英雄身上 sourceRef 相同（或 id 相同）的技能實例，沒裝就是 null。 */
export const starSkillOf = (hero, def) => (def.skillRef || def.skillId ? Object.values(hero.skills).find((s) => s.def.sourceRef === def.skillRef || s.id === def.skillId) ?? null : null);

/** 規格 IsAnyBoss：首領或小頭目。 */
export const isAnyBoss = (t) => !!(t?.boss || t?.miniBoss);

const elementOf = (hit, element) => (element === "any" ? !!hit.element : hit.element === element);

const BASE_STAR_HANDLERS = {
  starStatFlat(world, hero, def, v) {
    // 「前幾個區域」限定的暫時加成（規格 buffedZoneCount）：區域序號 < earlyZones 才生效
    if (def.params.earlyZones && (world.encounter?.zoneIndex ?? 0) >= def.params.earlyZones) return;
    hero.stats[def.params.stat] += v;
  },
  starAttackSpeed(world, hero, def, v) { hero.stats.attackSpeed += v / 100; },
  starBossAmp(world, hero, def, v) { hero.globalHitMods.push((w, h, t) => (isAnyBoss(t) ? { amp: v } : null)); }, // 規格 IsAnyBoss：首領＋小頭目
  starCritDamage(world, hero, def, v) { hero.stats.critMultiplier *= 1 + v; },
  starFireAmp(world, hero, def, v) { hero.fireAmp = (hero.fireAmp ?? 0) + v; }, // 規格 fireEffectAmp：只放大自己上的燃燒傷害（statuses.js 讀 source.fireAmp）
  starElementAmp(world, hero, def, v) { hero.globalHitMods.push((w, h, t, hit, element) => (elementOf({ element }, def.params.element) ? { amp: v } : null)); },
  starStackAmp(world, hero, def, v) { hero.elementAmp = hero.elementAmp ?? {}; hero.elementAmp[def.params.element] = (hero.elementAmp[def.params.element] ?? 0) + v; },
  starUltimateHaste(world, hero, def, v) { hero.ultChargeSpeed = (hero.ultChargeSpeed ?? 0) + v; }, // 規格 Se_Star_D_UltimateChargeSpeed：所有終極技充能速度 ×(1+v)（src/sim/ultimate_charge.js）
  starLowerAsHigherAd(world, hero, def, v) { hero.stats.attackSpeed -= def.params.penalty / 100; hero.stats.attackDamage += v; }, // 攻速百分比是加法（規格 attackSpeedPercentage）
  starScalingStat(world, hero, def, v) {
    // 每 5 級型：5／10／15／20 級各 +v（最多 4 段，規格 star.0016／0017 的四個門檻）；每級型：(等級−1)×v（規格的升級成長一律用 level−1）
    const bonusAt = (lvl) => (def.params.perLevel ? perLevelSteps(lvl) * v : per5Steps(lvl) * v);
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
    // 規格 OnAttackHit：只有普攻（主目標與旁邊被掃到的），回復量 × 這一下普攻的倍率（tags.effect），暴擊 ApplyAmplification(critAmp)＝×(1+critAmp)；目標免疫傷害時不算
    hero.hooks.onHit.push((w, h, t, hit, result) => {
      if (!hit.tags?.basic || t.invulnUntil > w.tick) return;
      heal(w, h, h.maxHp * v * (hit.tags.effect ?? 1) * (result?.crit ? 1 + def.params.critAmp : 1), "starHealOnAttack"); // 原因獨立：畫面不播回血花（使用者指示，event_fx.js）
    });
  },
  starDodgeCooldown(world, hero, def, v) {
    const mv = hero.skills.movement;
    if (!def.params.healthThreshold) { mv.params.rechargeTime *= 1 - v; return; }
    // 規格：另一個冷卻倍率（生命 < 門檻時 ×(1−v)），跟其他迴避冷卻縮短相乘——讀「現在的」充能時間，後面套上的縮短才不會被蓋掉
    const prev = hero.lowHealthDodge;
    hero.lowHealthDodge = () => (prev ? prev() : mv.params.rechargeTime) * (hero.hp / hero.maxHp < def.params.healthThreshold ? 1 - v : 1);
  },
  starHealAmp(world, hero, def, v) { hero.healAmp = (hero.healAmp ?? 1) * (1 + v); hero.shieldAmp = (hero.shieldAmp ?? 1) * (1 + v); },
  starHealthUpHealDown(world, hero, def, v) { hero.stats.maxHp *= 1 + v; hero.healAmp = (hero.healAmp ?? 1) * (1 - def.params.healReduction); },
  starFatalProtection(world, hero, def, v, { state }) {
    // 規格 Se_Star_L_FatalHitProtection（ref_00852／ref_00867）：每局一次（state.used 跨房保留）。受到致命傷時生命改為 25%、無敵 v 秒，
    // 周圍敵人暈眩 3 秒並被擊退 1.5（0.5 秒）。範圍：規格包沒有寫出碰撞範圍，本作用 4 格（假設）。
    const prev = hero.onFatal; // 串起來：別的保命效果（殘影求生、破碎重生、蛇紋祝禱…）不會被蓋掉，用過的就輪下一個
    hero.onFatal = (w, h) => {
      if (state.used) return prev ? prev(w, h) : false;
      state.used = true;
      h.hp = Math.max(1, Math.round(h.maxHp * (def.params.hpRatio ?? 0.25)));
      h.invulnUntil = w.tick + ticks(v);
      h.dodgeInvuln = false;
      emit(w, "status", { targetId: h.id, status: "fatalProtect", on: true });
      for (const e of w.entities) {
        if (!e.alive || e.team === h.team || e.type === "prop" || Math.hypot(e.x - h.x, e.y - h.y) > (def.params.radius ?? 4) + (e.r ?? 0)) continue;
        if (e.unstoppable) continue;
        applyStatus(w, e, "stun", { duration: def.params.stun ?? 3, source: h });
        if ((e.mass ?? 1) < 50) { const d = (def.params.knockback ?? 1.5) / Math.sqrt(e.mass ?? 1); e.knock = { dir: Math.atan2(e.y - h.y, e.x - h.x), remaining: d, speed: d / 0.5 }; }
      }
      return true;
    };
  },
  starHitImmune(world, hero, def, v, { state }) {
    // 規格 Se_Star_L_PostHitDamageImmune：可用時受到傷害（這一下照樣吃到）→ 接下來 1 秒免疫傷害；距離觸發超過 v 秒才再次可用。
    // state.readyAt 用「這一局累計的模擬 tick」不準（每房 tick 從 0 起），所以記在 world 上並由 rebuildHero 帶過去：本作每進新房間重新可用（假設）。
    const prev = world.hero?.starHitImmune;
    const st = hero.starHitImmune = prev ? { ...prev } : { readyAt: 0, protectedUntil: -1 };
    hero.incomingMods = hero.incomingMods ?? [];
    hero.incomingMods.push((w, h, hit, amount) => {
      if (w.tick < st.protectedUntil) return 0;
      if (w.tick < st.readyAt || amount <= 0) return amount;
      st.readyAt = w.tick + ticks(v);
      st.protectedUntil = w.tick + ticks(def.params.protect ?? 1);
      emit(w, "status", { targetId: h.id, status: "starProtect", on: true });
      return amount;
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
export function applyStars(world, hero, stars = [], starState = null) {
  hero.starState = hero.starState ?? {};
  const list = (stars ?? []).filter((s) => !(world.content.has(s.id) && world.content.get(s.id).builtIn)).concat(builtInStars(world.content));
  for (const entry of list) {
    const { id, level } = entry;
    if (!world.content.has(id)) continue;
    const def = world.content.get(id);
    if (!starFitsHero(world.content, def, hero.contentId)) continue;
    const skill = starSkillOf(hero, def);
    if ((def.skillRef || def.skillId) && !skill) continue;
    // entry.stacks：一局中累積的層數（例如用過幾次指引祭壇），記在 run.stars 的紀錄上
    // state：這顆星跨房保留的狀態（hero.starState[id]；session syncPersist 寫回 run.starState，下次建英雄帶回）——處理器直接改它
    const state = (hero.starState[id] ??= structuredClone(starState?.[id] ?? {}));
    STAR_HANDLERS[def.behavior]?.(world, hero, def, starLevelValue(def, level), { level, skill, stacks: entry.stacks ?? 0, state });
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
 * skillIds：目前裝備的技能 id（彈性星只在裝著指定技能時算）；starState：run.starState（每局一次的致命保護用過了沒）。
 */
export function starMaxHp(content, stars, hp, heroLevel = 1, heroId = null, skillIds = [], starState = null) {
  for (const entry of stars ?? []) {
    const { id, level } = entry;
    if (!content.has(id)) continue;
    const st = content.get(id), v = starLevelValue(st, level);
    if (heroId && !starFitsHero(content, st, heroId)) continue;
    if ((st.skillRef || st.skillId) && !skillIds.some((sid) => sid === st.skillId || (content.has(sid) && content.get(sid).sourceRef === st.skillRef))) continue;
    if (st.behavior === "starStatFlat" && st.params.stat === "maxHp") hp += v;
    else if (st.behavior === "starScalingStat" && st.params.stat === "maxHp") hp += (st.params.perLevel ? perLevelSteps(heroLevel) : per5Steps(heroLevel)) * v;
    else if (st.behavior === "starHealthUpHealDown") hp *= 1 + v;
    else if (STAR_MAXHP_STEPS[st.behavior]) hp = STAR_MAXHP_STEPS[st.behavior](st, level, hp, heroLevel, entry.stacks ?? 0, starState?.[id], { content, skillIds }); // 第 6 個：這顆星的跨房狀態（鉚影不屈觸發後才扣生命）；第 7 個：裝備（綴頁「同一個記憶裝兩格」的代價要看）
  }
  return hp;
}

/** 總表：本體＋批次內容的處理器（查找時合併，見 handler_table.js）。 */
export const STAR_HANDLERS = handlerTable(BASE_STAR_HANDLERS, () => BATCH_STAR_HANDLERS);
