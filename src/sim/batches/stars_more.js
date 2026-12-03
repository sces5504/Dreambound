// 模擬處理器批次「stars_more」：星座（規格 catalogs/stars.json、behavior/csharp/Se_Star_*.cs）的效果處理器。
//   stars＝星座處理器（同 src/sim/stars.js 的 STAR_HANDLERS，簽名 (world, hero, def, v, { level, skill })）。
//   大部分星座是「資料寫效果清單」：starMods（角色屬性、條件、事件、傷害倍率）與 starSkillMods（彈性星改指定技能）。
//   規格裡的特殊機制各自一個小處理器（金幣、首領獎勵、致命保護…）。效果清單的格式見 stars_more_kit.js 檔頭。
// STAR_MAXHP_STEPS：會改最大生命的處理器在 run 層的同算法版本（src/sim/stars.js starMaxHp → src/run/run.js heroMaxHp）。
// 呼叫者：src/sim/batches/index.js（合併進 STAR_HANDLERS）、src/sim/stars.js（STAR_MAXHP_STEPS）。

import { ticks, schedule, emit, addEntity } from "../world.js";
import { heal, addShield, dealDamage } from "../combat.js";
import { elementStacks } from "../statuses.js";
import { nextFloat } from "../rng.js";
import { val, applyMods, modsMaxHp, countElementSkills, every, onHurt, cutDodge, hpRatio, hasShield } from "./stars_more_kit.js";
import { starSkillMods } from "./stars_more_skill.js";
import { dropRegenOrb } from "../progression.js";
import { seatTag, matesOf } from "../heroes.js";
import { grantUnstoppable } from "../skills/skill_kit.js";

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const ELEMENT_KEYS = ["el_fire", "el_cold", "el_light", "el_dark"];

// ---------- 條件 ----------

/** 英雄自身的條件（條件期間效果 while 用）。c＝{ type, threshold?, radius? }。 */
function selfCondition(world, hero, def, level, c) {
  switch (c.type) {
    case "hpBelow": return hpRatio(hero) < val(def, level, c.threshold);
    case "hpAbove": return hpRatio(hero) > val(def, level, c.threshold);
    case "shielded": return hasShield(world, hero);
    case "chilled": return !!(hero.statuses.el_cold || hero.statuses.chill);
    // 附近有燃燒的敵人／自己在燃燒（規格還包含營火與熔岩；本作場景沒有，假設只看燃燒狀態）
    case "nearBurning": return !!hero.statuses.el_fire || world.entities.some((e) => e.alive && e.statuses?.el_fire && dist(e, hero) <= (c.radius ?? 6));
    case "summonsNear": return world.entities.some((e) => e.alive && e.team === hero.team && e !== hero && (e.summonerId === hero.id || e.ownerId === hero.id) && dist(e, hero) <= (c.radius ?? 6.5));
    case "moving": return Math.hypot(hero.input.mx, hero.input.my) > 0.1;
    case "calm": return world.tick - (hero.hurtTick ?? -9999) > ticks(val(def, level, c.seconds)); // 最近 seconds 秒沒受傷
    default: return false;
  }
}

/** 命中目標的條件（hitAmp 用）。c 的每個欄位都要成立。 */
function hitCondition(world, hero, def, level, c, target, element) {
  if (c.boss && !target.boss) return false;
  if (c.bossOrHunter && !(target.boss || world.encounter?.hunted)) return false;
  if (c.hunter && !world.encounter?.hunted) return false; // 本作：被獵人佔領的房間裡的敵人＝獵人
  if (c.selfHpAbove !== undefined && !(hpRatio(hero) > val(def, level, c.selfHpAbove))) return false;
  if (c.targetHpBelow !== undefined && !(target.hp / Math.max(1, target.maxHp) < val(def, level, c.targetHpBelow))) return false;
  if (c.targetStacks && elementStacks(target, c.targetStacks.element) < c.targetStacks.min) return false;
  if (c.targetShielded && !(target.shields ?? []).some((s) => s.amount > 0.5)) return false;
  if (c.allElements && !ELEMENT_KEYS.every((k) => target.statuses?.[k])) return false;
  if (c.elements && !c.elements.includes(element)) return false;
  if (c.far !== undefined && dist(hero, target) < val(def, level, c.far)) return false;
  if (c.canine && !/hound|wolf|canine|dog|pup/.test(target.contentId ?? "")) return false;
  return true;
}

// ---------- 通用：屬性與條件 ----------

/**
 * params：
 *   mods（永久）、perSkill { element, mods }（每個某元素技能再套一次）、
 *   while { cond, mods }（條件成立期間）、on { event, mods, duration, maxStacks?, loseOnHurt?, cooldown? }（事件後一段時間）、
 *   hitAmp { amp, ...條件 }（造成傷害倍率）、takenAmp { amp, fromChilled?, element?, skill?, dot? }（受到傷害倍率，負值＝減傷；可以是陣列）。
 */
function starMods(world, hero, def, v, { level }) {
  const p = def.params;
  applyMods(world, hero, def, level, p.mods ?? []);
  if (p.perSkill) {
    const n = countElementSkills(hero, p.perSkill.element);
    if (n > 0) applyMods(world, hero, def, level, p.perSkill.mods, { mult: n });
  }
  if (p.while) {
    let undo = null;
    const check = (w, h) => {
      const on = selfCondition(w, h, def, level, p.while.cond);
      if (on && !undo) undo = applyMods(w, h, def, level, p.while.mods, { permanent: false });
      else if (!on && undo) { undo(); undo = null; }
    };
    every(world, hero, 0.25, check);
  }
  if (p.on) installEventBuff(world, hero, def, level, p.on);
  if (p.hitAmp) {
    const c = p.hitAmp;
    hero.globalHitMods.push((w, h, t, hit, element) => (hitCondition(w, h, def, level, c, t, element) ? { amp: val(def, level, c.amp) } : null));
  }
  for (const c of p.takenAmp ? [].concat(p.takenAmp) : []) { // 可以是陣列（耐火：火焰命中、燃燒持續傷害各自的減傷）
    hero.incomingMods = hero.incomingMods ?? [];
    hero.incomingMods.unshift((w, h, hit, amount) => {
      if (c.fromChilled && !(hit.source?.statuses?.chill || hit.source?.statuses?.el_cold)) return amount;
      if (c.element && hit.element !== c.element) return amount;
      if (c.skill && hit.tags?.skill !== c.skill) return amount; // 例：skill "burn"＝燃燒狀態的持續傷害（statuses.js）
      if (c.dot !== undefined && !!hit.tags?.dot !== c.dot) return amount;
      return amount * Math.max(0, 1 + val(def, level, c.amp));
    });
  }
}

/** 事件觸發的暫時屬性（可疊層）。event：dodge／displace／hurt／basic／kill／crit／cast。 */
function installEventBuff(world, hero, def, level, on) {
  const stacks = []; // 每層的撤銷函式
  let readyAt = 0;
  const maxStacks = on.maxStacks !== undefined ? Math.max(1, Math.round(val(def, level, on.maxStacks))) : 1;
  const trigger = (w, h) => {
    if (w.tick < readyAt || h !== hero) return;
    readyAt = on.cooldown ? w.tick + ticks(on.cooldown) : w.tick;
    if (maxStacks === 1 && stacks.length) { stacks[0](); } // 不疊層：刷新
    else if (stacks.length >= maxStacks) stacks[0]();
    const undo = applyMods(w, h, def, level, on.mods, { permanent: false });
    const entry = () => { const i = stacks.indexOf(entry); if (i >= 0) { stacks.splice(i, 1); undo(); } };
    stacks.push(entry);
    if (on.duration !== undefined) schedule(w, val(def, level, on.duration), () => entry());
  };
  const clear = () => { while (stacks.length) stacks[0](); };
  if (on.event === "dodge") hero.hooks.onDodge.push(trigger);
  if (on.event === "displace") hero.hooks.onDisplace.push(trigger);
  if (on.event === "basic") hero.hooks.onBasic.push(trigger);
  if (on.event === "kill") hero.hooks.onKill.push(trigger);
  if (on.event === "crit") hero.hooks.onCrit.push(trigger);
  if (on.event === "cast") hero.hooks.onCast.push(trigger);
  if (on.event === "hurt") onHurt(hero, (w, h, hit) => { if (!hit.tags?.dot) trigger(w, h); });
  if (on.event === "shield") { // 得到護盾（輪詢英雄的護盾清單找新加的）
    const seen = new WeakSet((hero.shields ?? []).filter((x) => typeof x === "object"));
    every(world, hero, 0.1, (w, h) => { let fresh = false; for (const sh of h.shields ?? []) if (!seen.has(sh)) { seen.add(sh); fresh = true; } if (fresh) trigger(w, h); });
  }
  if (on.loseOnHurt) onHurt(hero, () => clear());
  // 持續移動越久越快（規格 Bismuth ContinuousSpeed）：停下就清空
  if (on.event === "moving") {
    let since = -1;
    every(world, hero, 0.25, (w, h) => {
      const moving = Math.hypot(h.input.mx, h.input.my) > 0.1;
      if (!moving) { since = -1; clear(); return; }
      if (since < 0) since = w.tick;
      const want = Math.min(maxStacks, Math.floor((w.tick - since) / ticks(val(def, level, on.rampTime ?? 1) / maxStacks)));
      while (stacks.length < want) { readyAt = 0; const undo = applyMods(w, h, def, level, on.mods, { permanent: false }); const e = () => { const i = stacks.indexOf(e); if (i >= 0) { stacks.splice(i, 1); undo(); } }; stacks.push(e); }
    });
  }
}

// ---------- 特殊機制 ----------

/** 擊殺金幣（規格 KillGoldBonus／GoldRiskAndReturn）：這次擊殺掉的金幣 × ratio（隨機取整）。從本 tick 的 gold.gain 事件讀出掉落量。 */
function killGoldOf(world, target) {
  for (let i = world.events.length - 1; i >= 0 && i >= world.events.length - 12; i--) {
    const e = world.events[i];
    if (e.kind === "gold.gain" && e.tick === world.tick && e.x === target.x && e.y === target.y && !e.star) return e.amount;
  }
  return 0;
}
function addGold(world, hero, amount, at = hero) {
  hero.starGoldFrac = (hero.starGoldFrac ?? 0) + amount;
  const whole = Math.floor(hero.starGoldFrac + 1e-9);
  if (whole <= 0) return;
  hero.starGoldFrac -= whole;
  world.stats.goldGained = (world.stats.goldGained ?? 0) + whole;
  emit(world, "gold.gain", { x: at.x, y: at.y, amount: whole, star: true });
}
function addDust(world, hero, amount, at = hero) {
  hero.starDustFrac = (hero.starDustFrac ?? 0) + amount;
  const whole = Math.floor(hero.starDustFrac + 1e-9);
  if (whole <= 0) return;
  hero.starDustFrac -= whole;
  world.stats.dustGained = (world.stats.dustGained ?? 0) + whole;
  emit(world, "dust.gain", { x: at.x, y: at.y, amount: whole });
}

/** 一個房間只觸發一次的致命保護（共用：不屈類星）。 */
function fatalGuard(hero, seconds) {
  let used = false;
  hero.onFatal = (w, h) => {
    if (used) return false;
    used = true;
    h.invulnUntil = w.tick + ticks(seconds);
    h.dodgeInvuln = false;
    return true;
  };
}

export const STAR_MORE_HANDLERS = {
  /**
   * 打碎金礦石／夢塵石的額外收穫：Lacerta 敲礦（各 +v 金幣與夢塵）、Aurena 富礦（收穫 ×v 另給）。
   * 規格 Se_Star_*_I_BonusFromStones 掛在 OnDeath；本作輪詢已倒下的礦石實體（每 tick；實體每 30 tick 才清掉，不會漏）。
   */
  /** 敲竹槓（Aurena GoldOnMerchantDamage）：商人房生成一個可被打的「商人身體」（不畫、打不死）；英雄每打一下得 goldPerHit 金幣，
   *  每位商人最多 v（規格存在商人的持久資料；本作記在 run.roomProps 的商人紀錄，跨造訪保留）。金幣直接交給 run（world.flags.runGold）。 */
  starMerchantHit(world, hero, def, v) {
    if (world.nodeType !== "merchant") return;
    let body = world.entities.find((e) => e.alive && e.kind === "merchantBody");
    if (!body) {
      const a = world.room.altar;
      body = addEntity(world, { type: "prop", kind: "merchantBody", team: "enemy", hittable: true, body: false, mass: 999, x: a.x, y: a.y, r: 0.6, hp: 1e9, maxHp: 1e9, armor: 0, oneDamage: true, statuses: {}, shields: [], unstoppable: true, merchantTaken: 0 });
    }
    hero.hooks.onHit.push((w, h, t) => {
      if (t.kind !== "merchantBody") return;
      t.hp = t.maxHp; // 打不死
      const taken = (w.merchantTakenBase ?? 0) + t.merchantTaken;
      const gp = Array.isArray(def.params.goldPerHit) ? def.params.goldPerHit[0] : def.params.goldPerHit;
      const n = Math.min(gp, v - taken);
      if (n <= 0) return;
      t.merchantTaken += n;
      const seat = seatTag(w, h).seat ?? 0; // 多人：金幣給打的那位（第一位照舊走 runGold；其他人記在 runGoldSeats，session 分給他）
      if (seat > 0) (w.flags.runGoldSeats ??= {})[seat] = (w.flags.runGoldSeats[seat] ?? 0) + n;
      else w.flags.runGold = (w.flags.runGold ?? 0) + n;
      emit(w, "gold.gain", { x: t.x, y: t.y - 0.5, amount: n });
    });
  },
  starStoneBonus(world, hero, def, v) {
    every(world, hero, 1 / 60, (w, h) => {
      for (const e of w.entities) {
        if (e.type !== "prop" || e.alive || e.starStonePaid || (e.kind !== "goldStone" && e.kind !== "dreamStone")) continue;
        e.starStonePaid = true;
        if (def.params.flat) { addGold(w, h, v, e); addDust(w, h, v, e); continue; }
        if (e.kind === "goldStone") addGold(w, h, (e.gold ?? 0) * v, e);
        else addDust(w, h, (w.dreamWatch?.find((x) => x.e === e)?.dust ?? 0) * v, e);
      }
    });
  },

  /**
   * 買賣藥香（Se_Star_L_PotionOnBuyOrSell）：在商人房用金幣買或賣東西時，商人旁掉一個回復球；最多 v 次。
   * 本作設計：模擬讀不到 run，改成「商人房裡金幣有變動」就算一次交易（每 0.1 秒看一次），次數每次進商人房重算。
   */
  starTradePotion(world, hero, def, v) {
    if (world.nodeType !== "merchant") return;
    const st = (world.starTrade ??= { uses: 0, gold: null });
    every(world, hero, 0.1, (w) => {
      const gold = w.loot?.gold;
      if (gold === undefined) return;
      if (st.gold !== null && gold !== st.gold && st.uses < v) {
        st.uses++;
        const at = w.loot.merchant ?? w.room.altar ?? hero;
        dropRegenOrb(w, at.x, at.y + 1.2);
      }
      st.gold = gold;
    });
  },

  starMods,
  starSkillMods: (world, hero, def, v, ctx) => starSkillMods(world, hero, def, v, ctx, hitCondition),

  /** 天生專注（CritUpHitDecay）：暴擊率 +v；每次受到敵人傷害（燃燒除外）減少 decay（本作：同一個房間內累計，換房重算，假設）。 */
  starCritDecay(world, hero, def, v, { level }) {
    let bonus = v;
    hero.stats.critChance += bonus;
    let graceUntil = 0;
    onHurt(hero, (w, h, hit) => {
      if (hit.tags?.dot || bonus <= 0 || w.tick < graceUntil) return;
      graceUntil = w.tick + ticks(def.params.gracePeriod ?? 0.55);
      const d = Math.min(bonus, val(def, level, "decay"));
      bonus -= d;
      h.stats.critChance -= d;
    });
  },

  /** 開戰旗幟（RiftFirstCastDamageUp）：每進一個房間（本作的「穿過裂隙」），第一個施放的記憶傷害 +v（那次施放的 1 秒內）。 */
  starFirstCastAmp(world, hero, def, v) {
    let slot = null, until = -1;
    hero.globalHitMods.push((w, h, t, hit) => {
      const s = hit.tags?.slot;
      if (!["q", "w", "e", "r"].includes(s)) return null;
      if (slot === null) { slot = s; until = w.tick + ticks(1); }
      return s === slot && w.tick <= until ? { amp: v } : null;
    });
  },

  /** 擊殺金幣加成（KillGoldBonus、GoldRiskAndReturn 前半）：+v 倍。lossRatio：受傷時失去本房間已得金幣的比例（假設：英雄身上沒有整局金幣，改扣本房間的）。 */
  starKillGold(world, hero, def, v, { level }) {
    hero.hooks.onKill.push((w, h, t) => { const g = killGoldOf(w, t); if (g > 0) addGold(w, h, g * v, t); });
    if (def.params.lossRatio) {
      let readyAt = 0;
      onHurt(hero, (w) => {
        if (w.tick < readyAt) return;
        readyAt = w.tick + ticks(def.params.lossCooldown ?? 1.5);
        const have = w.stats.goldGained ?? 0;
        const lose = Math.min(have, Math.ceil(have * val(def, level, "lossRatio")));
        if (lose > 0) { w.stats.goldGained = have - lose; emit(w, "gold.lose", { x: hero.x, y: hero.y, amount: lose }); }
      });
    }
  },

  /** 扒竊（GoldPerCrit）：每個敵人第一次被暴擊時 +v 金幣（小數累積）。 */
  starCritGold(world, hero, def, v) {
    const seen = new Set();
    hero.hooks.onCrit.push((w, h, t) => { if (t.team === "enemy" && !seen.has(t.id)) { seen.add(t.id); addGold(w, h, v, t); } });
  },

  /** 首領獎勵：擊敗首領時 +gold 金幣／+dust 夢塵／機率掉精華（essenceChance，用小頭目掉落流程）。 */
  starBossReward(world, hero, def, v, { level }) {
    const p = def.params;
    hero.hooks.onKill.push((w, h, t) => {
      if (!t.boss) return;
      if (p.zoneIndex !== undefined && (w.encounter?.zoneIndex ?? 0) !== p.zoneIndex) return; // 只算某一區的首領（第一個首領）
      if (p.gold) addGold(w, h, val(def, level, p.gold), t);
      if (p.dust) addDust(w, h, val(def, level, p.dust), t);
      if (p.essenceCount) for (let i = 0; i < Math.round(val(def, level, p.essenceCount)); i++) w.flags.miniBossDrops?.push({ x: t.x + i, y: t.y }); // 假設：用小頭目掉落（稀有精華）
    });
  },

  /** 擊殺夢塵（Nachia ForestKillDreamDust）：每次擊殺 +v 夢塵（zone 指定區域才生效）；另可加移速 mods。 */
  starKillDust(world, hero, def, v, { level }) {
    if (def.params.zoneIndex !== undefined && (world.encounter?.zoneIndex ?? 0) !== def.params.zoneIndex) return;
    if (def.params.zone !== undefined && world.encounter?.zoneId !== def.params.zone) return; // 指定區域（暮穗林；encounters.js 帶 zoneId）
    applyMods(world, hero, def, level, def.params.mods ?? []);
    hero.hooks.onKill.push((w, h, t) => addDust(w, h, v, t));
  },

  /** 受傷縮短迴避冷卻（Cetus DodgeCdReductionOnHit）：剩餘充能時間 −v（比例），每 cooldown 秒一次。 */
  starHurtDodge(world, hero, def, v) {
    let readyAt = 0;
    onHurt(hero, (w, h) => { if (w.tick >= readyAt) { readyAt = w.tick + ticks(def.params.cooldown ?? 0.4); cutDodge(w, h, { ratio: v }); } });
  },

  /** 擊殺（或普攻首領）縮短迴避冷卻（Husk）：比例 v；emptyOnly＝只在沒有充能時。另可帶 mods（迴避冷卻懲罰）。 */
  starKillDodge(world, hero, def, v, { level }) {
    const p = def.params;
    applyMods(world, hero, def, level, p.mods ?? []);
    const cut = (w, h) => { const mv = h.skills.movement; if (!mv || (p.emptyOnly && mv.charges > 0)) return; cutDodge(w, h, { ratio: v }); };
    hero.hooks.onKill.push(cut);
    if (p.bossBasic) hero.hooks.onHit.push((w, h, t, hit) => { if (t.boss && hit.tags?.basic) cut(w, h); });
  },

  /** 致命保護＋代價（Husk FatalHitProtectionWithPenalty：最大生命 −15%；Bismuth SecondWind：本作代價改為本房間內技能急速 −30，本作設計）。 */
  starFatalMods(world, hero, def, v, { level }) {
    applyMods(world, hero, def, level, def.params.mods ?? []);
    fatalGuard(hero, v);
    if (def.params.afterFatal) {
      const guard = hero.onFatal;
      hero.onFatal = (w, h) => { const ok = guard(w, h); if (ok) applyMods(w, h, def, level, def.params.afterFatal, { permanent: false }); return ok; };
    }
  },

  /** 回復球（規格 Health Potion）效果：shieldRatio＝回復量的護盾、gold＝每撿一顆給金幣。輪詢英雄的回復佇列找新撿的球。 */
  starPotion(world, hero, def, v, { level }) {
    const seen = new WeakSet();
    every(world, hero, 0.05, (w, h) => {
      const fresh = (h.regenTicks ?? []).filter((r) => !seen.has(r));
      if (!fresh.length) return;
      for (const r of fresh) seen.add(r);
      const total = fresh.reduce((s, r) => s + r.amount, 0);
      if (def.params.shieldRatio) addShield(w, h, total * val(def, level, "shieldRatio"), 6); // 規格：持續護盾（PersistentShield）；本作 6 秒（假設）
      if (def.params.gold) addGold(w, h, val(def, level, "gold") * fresh.length); // 回復球照規格一次回復（ticks 1）：一筆＝一顆球
    });
  },

  /** 召喚物屬性（Nachia SummonAtkSpd）：記在英雄身上，召喚物的處理器讀 hero.summonAttackSpeedBonus（本批次不改召喚物程式）。 */
  starSummonBonus(world, hero, def, v) {
    hero.summonAttackSpeedBonus = (hero.summonAttackSpeedBonus ?? 0) + v / 100;
  },

  /** 攻擊吸血型：造成魔法傷害（AP）時回復傷害量 × v（Cetus HealOnApDamage）。 */
  starHealOnDamage(world, hero, def, v) {
    hero.hooks.onHit.push((w, h, t, hit, result) => { if (hit.type === "magic" && result?.amount > 0) heal(w, h, result.amount * v, "star"); });
  },

  /** 暴擊追加持續傷害（Husk DamageOverTimeCritWithPenalty）：暴擊時 seconds 秒內再造成 v × 傷害；受到治療 −healReduction。 */
  starCritDot(world, hero, def, v, { level }) {
    applyMods(world, hero, def, level, def.params.mods ?? []);
    hero.hooks.onCrit.push((w, h, t, hit, result) => {
      if (hit.tags?.dot || !(result?.amount > 0)) return;
      const total = result.amount * v, n = 4, secs = def.params.seconds ?? 2;
      for (let i = 1; i <= n; i++) schedule(w, (secs * i) / n, (ww) => { if (t.alive) dealDamage(ww, { source: h, target: t, base: total / n, type: "true", procs: false, tags: { dot: true, proc: true } }); });
    });
  },

  /** 普攻機率多射一發觸發攻擊效果（Bismuth BonusAttackEffect）：本作改為普攻命中時機率對目標追加一次 0.5 AD 的物理傷害並觸發攻擊效果（本作設計）。 */
  starBonusArrow(world, hero, def, v, { level }) {
    applyMods(world, hero, def, level, def.params.mods ?? []);
    hero.hooks.onHit.push((w, h, t, hit) => {
      if (!hit.tags?.basic || hit.tags?.starArrow || nextFloat(w.rng) >= v) return;
      dealDamage(w, { source: h, target: t, base: h.stats.attackDamage * 0.5, type: "physical", proc: 1, tags: { basic: false, starArrow: true, effect: 1 } });
    });
  },

  /** 一局中累積層數的星（指引增生、拆解攻速）：mods × 層數（層數由 src/run/star_effects.js 記在 run.stars 的紀錄上）；另可帶永久 base mods。 */
  starEntryStacks(world, hero, def, v, { level, stacks }) {
    applyMods(world, hero, def, level, def.params.base ?? []);
    if (stacks > 0) applyMods(world, hero, def, level, def.params.mods ?? [], { mult: stacks });
  },

  /** 星光餅乾（Yubar StarCookie）：擊殺有機率（首領 bossChance）回復少量生命並得到少量金幣與夢塵（規格是掉落物；本作直接給，數量為假設）。 */
  starCookie(world, hero, def, v, { level }) {
    hero.hooks.onKill.push((w, h, t) => {
      if (nextFloat(w.rng) >= (t.boss ? val(def, level, "bossChance") : v)) return;
      heal(w, h, h.maxHp * 0.05, "star");
      addGold(w, h, 5, t);
      addDust(w, h, 5, t);
    });
  },

  /** 元素抗性（ElementalResistance）：身上元素狀態的持續時間 −v；燃燒改為燃燒傷害 −v。 */
  starElementResist(world, hero, def, v) {
    const seen = new WeakSet();
    every(world, hero, 0.1, (w, h) => {
      for (const k of ["el_cold", "el_light", "el_dark"]) {
        const st = h.statuses[k];
        if (st && !seen.has(st)) { seen.add(st); st.until = w.tick + Math.round(Math.max(0, st.until - w.tick) * (1 - v)); }
      }
    });
    hero.incomingMods = hero.incomingMods ?? [];
    hero.incomingMods.unshift((w, h, hit, amount) => (hit.tags?.dot && hit.tags?.skill === "burn" ? amount * (1 - v) : amount));
  },

  /**
   * 叼金（Se_Star_Nachia_I_SummonKillGold）：召喚物的普攻（召喚物系統 resolveAttack 帶 tags.summon）打死敵人時，chance 機率另得 v 金幣。
   * onHit 在 combat 判定死亡前執行，所以用「這一下後生命 ≤ 0」判斷擊殺。
   */
  starSummonGold(world, hero, def, v, { level }) {
    hero.hooks.onHit.push((w, h, t, hit) => {
      if (!hit.tags?.summon || t.team !== "enemy" || t.type === "prop" || t.hp > 0 || t.starSummonGoldPaid) return;
      t.starSummonGoldPaid = true;
      if (nextFloat(w.rng) < val(def, level, "chance")) addGold(w, h, v, t);
    });
  },

  /**
   * 護群（Se_Star_Nachia_L_AllyUnstoppable）：英雄給友方（召喚物；多人還有隊友）有益效果時（治療、護盾、增益；
   * heroes_more_common.js notifyBenefit），對方不可阻擋 v 秒（召喚物 ×(1+summonAmp)，隊友一倍）；每個目標 perTarget 秒一次。
   */
  starAllyUnstoppable(world, hero, def, v, { level }) {
    const last = new Map();
    (hero.hmOnBenefit ??= []).push((w, h, target) => {
      if (!target?.alive || target === h || (target.type !== "summon" && target.type !== "hero")) return;
      if (w.tick - (last.get(target.id) ?? -1e9) < ticks(val(def, level, "perTarget"))) return;
      last.set(target.id, w.tick);
      if (target.type === "hero") { grantUnstoppable(w, target, v); return; } // 多人的隊友：走英雄的不可阻擋（各來源各記各的）
      const seconds = v * (1 + val(def, level, "summonAmp"));
      if (target.starBaseUnstoppable === undefined) target.starBaseUnstoppable = !!target.unstoppable;
      target.unstoppable = true;
      target.starUnstoppableUntil = w.tick + ticks(seconds);
      emit(w, "status", { targetId: target.id, status: "unstoppable", on: true });
      schedule(w, seconds, (ww) => {
        if (target.starUnstoppableUntil > ww.tick) return;
        target.unstoppable = target.starBaseUnstoppable;
        emit(ww, "status", { targetId: target.id, status: "unstoppable", on: false });
      });
    });
  },

  /**
   * 分光（Se_Star_Aurena_L_ShareHeal）：自己回復生命時，radius 格內生命比例最低（未滿血）的友方回復回復量的 v（友方＝召喚物＋多人的隊友）。
   * 掛在 combat.js heal 的 target.onHealed；分出去的治療不會再分。
   */
  starShareHeal(world, hero, def, v, { level }) {
    (hero.onHealed ??= []).push((w, h, gained, reason) => {
      if (reason === "starShare") return; // 分出去的治療不會再分（多人：兩位都有這顆星時不會互相來回分）
      const radius = val(def, level, "radius");
      let best = null, bestRatio = 0.999;
      for (const e of w.entities) {
        if (!e.alive || e.type !== "summon" || e.team !== h.team || dist(e, h) > radius + e.r) continue;
        const r = e.hp / Math.max(1, e.maxHp);
        if (r < bestRatio) { best = e; bestRatio = r; }
      }
      for (const m of matesOf(w, h, h, radius)) { // 多人：隊友也算友方（比例一樣低時召喚物優先＝單人的順序不變）
        const r = m.hp / Math.max(1, m.maxHp);
        if (r < bestRatio) { best = m; bestRatio = r; }
      }
      if (best) heal(w, best, gained * v, "starShare");
    });
  },

  /**
   * 清明之星（Se_Star_L_IgnoreDelusion）：每 v 秒擋下一次新的迷惘（幻膚・迷惘）；擋下後 0.55 秒內的也擋。
   * 判定在 src/sim/mirage_skin.js addDelusional（讀 hero.ignoreDelusion）。
   */
  starIgnoreDelusion(world, hero, def, v) {
    const prev = world.hero?.ignoreDelusion; // 房內換配裝（rebuildHero）時保留冷卻，不能靠換裝重置
    hero.ignoreDelusion = prev ? { ...prev, cooldown: v } : { cooldown: v, ready: true, last: -Infinity, protectUntil: -Infinity };
  },

  /** 星的 run 層效果另見 src/run/star_effects.js；這裡什麼都不做（例如起始金幣、商店折扣）。 */
  starRunEffect() {},
};

/** 會改最大生命的批次處理器：run 層同算法（src/sim/stars.js starMaxHp）。 */
const maxHpOfMods = (st, level, hp, heroLevel) => {
  hp = modsMaxHp(st, level, st.params.mods ?? [], hp, heroLevel);
  return hp;
};
export const STAR_MAXHP_STEPS = {
  starEntryStacks: (st, level, hp, heroLevel, stacks) => modsMaxHp(st, level, st.params.mods ?? [], modsMaxHp(st, level, st.params.base ?? [], hp, heroLevel), heroLevel, stacks),
  starMods: maxHpOfMods,
  starSkillMods: maxHpOfMods,
  starKillDust: maxHpOfMods,
  starKillDodge: maxHpOfMods,
  starFatalMods: maxHpOfMods,
  starCritDot: maxHpOfMods,
  starBonusArrow: maxHpOfMods,
};

export default { skills: {}, essences: {}, stars: STAR_MORE_HANDLERS, roomMods: {} };
