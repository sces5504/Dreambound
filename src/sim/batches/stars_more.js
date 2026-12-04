// 模擬處理器批次「stars_more」：星座（規格 catalogs/stars.json、behavior/csharp/Se_Star_*.cs）的效果處理器。
//   stars＝星座處理器（同 src/sim/stars.js 的 STAR_HANDLERS，簽名 (world, hero, def, v, { level, skill })）。
//   大部分星座是「資料寫效果清單」：starMods（角色屬性、條件、事件、傷害倍率）與 starSkillMods（彈性星改指定技能）。
//   規格裡的特殊機制各自一個小處理器（金幣、首領獎勵、致命保護…）。效果清單的格式見 stars_more_kit.js 檔頭。
// STAR_MAXHP_STEPS：會改最大生命的處理器在 run 層的同算法版本（src/sim/stars.js starMaxHp → src/run/run.js heroMaxHp）。
// 呼叫者：src/sim/batches/index.js（合併進 STAR_HANDLERS）、src/sim/stars.js（STAR_MAXHP_STEPS）。

import { ticks, schedule, emit, addEntity } from "../world.js";
import { heal, addShield, dealDamage, triggerAttackEffects } from "../combat.js";
import { elementStacks } from "../statuses.js";
import { nextFloat } from "../rng.js";
import { val, applyMods, modsMaxHp, countElementSkills, every, onHurt, onHurtAny, cutDodge, hpRatio, hasShield, keyedShield } from "./stars_more_kit.js";
import { starSkillMods } from "./stars_more_skill.js";
import { hasSameTravelerMemory, sameTravelerMemory } from "./heroes_more_common.js";
import { STAR_BISMUTH_HANDLERS } from "./stars_more_bismuth.js"; // 綴頁的自鳴、越走越快、破碎重生
import { seatTag, matesOf } from "../heroes.js";
import { grantUnstoppable } from "../skills/skill_kit.js";
import { addBuff } from "../essences.js";
import { isAnyBoss } from "../stars.js";

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** 彈性星指定的技能的每一份（first＝applyStars 找到的第一份，排第一個；其他 Q/W/E/R 裡同一個技能接在後面）。 */
function starSkillCopies(hero, def, first) {
  if (!first) return [null];
  const more = ["q", "w", "e", "r"].map((s) => hero.skills[s]).filter((s) => s && s !== first && (s.def.sourceRef === def.skillRef || s.id === def.skillId) && s.id === first.id);
  return [first, ...more];
}
/** 開戰旗幟：這個房間（world）已經幫哪些英雄備好過（只看第一次建英雄）。 */
const ARMED_ROOMS = new WeakMap();
const ELEMENT_KEYS = ["el_fire", "el_cold", "el_light", "el_dark"];
/** 犬類敵人（規格 Se_Star_Nachia_D_CanineLover IsCanine：enemy.0018／0037／0038）；召喚物的犬類＝葉犬、月獸。 */
const CANINE_ENEMIES = new Set(["enemy.bristlefoot", "enemy.forgefist", "enemy.scorchtracker"]);
const isCanine = (e) => (e.type === "summon" ? e.kind === "leafHound" || e.kind === "fenrir" : CANINE_ENEMIES.has(e.contentId));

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
  // 規格 IsAnyBoss：首領與小頭目都算；獵人＝那一隻敵人帶獵人增益（hunted.js e.hunter），不是「整個房間被佔領」
  if (c.boss && !(target.boss || target.miniBoss)) return false;
  if (c.bossOrHunter && !(target.boss || target.miniBoss || target.hunter)) return false;
  if (c.hunter && !target.hunter) return false;
  if (c.selfHpAbove !== undefined && !(hpRatio(hero) > val(def, level, c.selfHpAbove))) return false;
  if (c.selfHpAtLeast !== undefined && !(hpRatio(hero) >= val(def, level, c.selfHpAtLeast))) return false; // 規格 !(生命 < 門檻)：剛好等於也算
  if (c.targetHpBelow !== undefined && !(target.hp / Math.max(1, target.maxHp) < val(def, level, c.targetHpBelow))) return false;
  if (c.targetHpAtMost !== undefined && target.hp / Math.max(1, target.maxHp) > val(def, level, c.targetHpAtMost)) return false; // 規格 !(生命比例 > 門檻)：等於門檻也算
  if (c.targetStacks && elementStacks(target, c.targetStacks.element) < c.targetStacks.min) return false;
  if (c.targetShielded && !(target.shields ?? []).some((s) => s.amount > 0.0001)) return false;
  if (c.allElements && !ELEMENT_KEYS.every((k) => target.statuses?.[k])) return false;
  if (c.elements && !c.elements.includes(element)) return false;
  if (c.far !== undefined && dist(hero, target) < val(def, level, c.far)) return false;
  if (c.canine && !(target.type === "enemy" && isCanine(target))) return false; // 只算怪物（規格 target is Monster）
  return true;
}

// ---------- 通用：屬性與條件 ----------

/**
 * params：
 *   mods（永久）、perSkill { element, slots?, mods }（每個某元素技能再套一次；slots 預設 Q/W/E/R）、
 *   hpToPower { ratio }（攻擊力與法力 + 額外生命 × ratio，0.25 秒重算一次；規格 Cetus AdApUpByBonusHp 的即時版）、
 *   while { cond, mods }（條件成立期間）、on { event, mods, duration, maxStacks?, loseOnHurt?, cooldown? }（事件後一段時間）、
 *   hitAmp { amp, ...條件 }（造成傷害倍率）、takenAmp { amp, fromChilled?, element?, skill?, dot? }（受到傷害倍率，負值＝減傷；可以是陣列）。
 */
function starMods(world, hero, def, v, { level }) {
  const p = def.params;
  applyMods(world, hero, def, level, p.mods ?? []);
  if (p.perSkill) {
    const n = countElementSkills(hero, p.perSkill.element, p.perSkill.slots ?? (p.perSkill.identity ? { identity: true } : null)); // slots：要算哪些槽（Cetus 寒識連被動）；identity：被動與 descTags 也算（Yubar 聚光）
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
    // dropOnHurt：受到敵人傷害的當下就拿掉（不等輪詢；脆甲：下一下就沒有護甲加成）
    if (p.while.dropOnHurt) onHurt(hero, () => { if (undo) { undo(); undo = null; } });
  }
  if (p.on) installEventBuff(world, hero, def, level, p.on);
  if (p.hpToPower) hpToPower(world, hero, val(def, level, p.hpToPower.ratio));
  if (p.hitAmp) {
    const c = p.hitAmp;
    // amp＝整下傷害倍率；shieldAmp＝只放大打在護盾上的部分（1＋值）；critFlag＝視為暴擊
    hero.globalHitMods.push((w, h, t, hit, element) => {
      if (!hitCondition(w, h, def, level, c, t, element)) return null;
      const r = {};
      if (c.amp !== undefined) r.amp = val(def, level, c.amp);
      if (c.shieldAmp !== undefined) r.shieldAmp = 1 + val(def, level, c.shieldAmp);
      if (c.critFlag) r.critFlag = true;
      return r;
    });
  }
  for (const c of p.takenAmp ? [].concat(p.takenAmp) : []) { // 可以是陣列（耐火：火焰命中、燃燒持續傷害各自的減傷）
    hero.incomingMods = hero.incomingMods ?? [];
    hero.incomingMods.unshift((w, h, hit, amount) => {
      if (c.fromChilled && !(hit.source?.statuses?.chill || hit.source?.statuses?.el_cold)) return amount;
      if (c.element && hit.element !== c.element) return amount;
      if (c.skill && hit.tags?.skill !== c.skill) return amount; // 例：skill "burn"＝燃燒狀態的持續傷害（statuses.js）
      if (c.notSkill && hit.tags?.skill === c.notSkill) return amount; // 排除某個來源（耐火：燃燒另外算）
      if (c.dot !== undefined && !!hit.tags?.dot !== c.dot) return amount;
      return amount * Math.max(0, 1 + val(def, level, c.amp));
    });
  }
}

/**
 * 厚積（規格 Se_Star_Cetus_D_AdApUpByBonusHp，最終屬性處理器）：攻擊力與法力各 + 額外生命（最大生命 − 基礎）× ratio，攻擊力再 ×(1 + 額外攻擊力%)；
 * 法力沒有「額外法力%」屬性，不乘。最大生命改變（升級、精華、房內增益）後 0.25 秒內重算（假設：規格每次屬性改變就重算）。
 */
function hpToPower(world, hero, ratio) {
  let ad = 0, ap = 0;
  const sync = (w, h) => {
    const bonus = Math.max(0, h.stats.maxHp - (h.baseMaxHp ?? h.stats.maxHp)) * ratio;
    const nad = bonus * (1 + (h.bonusAdPct ?? 0) / 100);
    h.stats.attackDamage += nad - ad;
    h.stats.abilityPower += bonus - ap;
    ad = nad; ap = bonus;
  };
  sync(world, hero);
  schedule(world, 0, (w) => { if (w.heroes.includes(hero)) sync(w, hero); }); // 建英雄的最後（精華也套完之後）再算一次
  every(world, hero, 0.25, sync);
}

/**
 * 事件觸發的暫時屬性（可疊層）。event：dodge／displace／hurt／basic／basicHit／kill／crit／cast。
 * sharedTimer＝所有層共用一個到期時間（每次觸發刷新；到期一次全清，規格 Cetus StackStatsOnTakenDamage）；
 * hurt 事件：anySource＝不論來源（預設只算怪物）、includeDot＝持續傷害也算。
 */
function installEventBuff(world, hero, def, level, on) {
  const stacks = []; // 每層的撤銷函式
  let readyAt = 0;
  const maxStacks = on.maxStacks !== undefined ? Math.max(1, Math.round(val(def, level, on.maxStacks))) : 1;
  let expireAt = 0;
  const trigger = (w, h) => {
    if (w.tick < readyAt || h !== hero) return;
    readyAt = on.cooldown ? w.tick + ticks(on.cooldown) : w.tick;
    if (on.sharedTimer) {
      expireAt = w.tick + ticks(val(def, level, on.duration));
      if (stacks.length >= maxStacks) return;
      const undo = applyMods(w, h, def, level, on.mods, { permanent: false });
      const entry = () => { const i = stacks.indexOf(entry); if (i >= 0) { stacks.splice(i, 1); undo(); } };
      stacks.push(entry);
      return;
    }
    if (maxStacks === 1 && stacks.length) { stacks[0](); } // 不疊層：刷新
    else if (stacks.length >= maxStacks) stacks[0]();
    const undo = applyMods(w, h, def, level, on.mods, { permanent: false });
    const entry = () => { const i = stacks.indexOf(entry); if (i >= 0) { stacks.splice(i, 1); undo(); } };
    stacks.push(entry);
    if (on.duration !== undefined) schedule(w, val(def, level, on.duration), () => entry());
  };
  const clear = () => { while (stacks.length) stacks[0](); };
  if (on.sharedTimer) every(world, hero, 0.1, (w) => { if (stacks.length && w.tick >= expireAt) clear(); });
  if (on.event === "dodge") hero.hooks.onDodge.push(trigger);
  if (on.event === "displace") hero.hooks.onDisplace.push(trigger);
  if (on.event === "basic") hero.hooks.onBasic.push(trigger);
  if (on.event === "basicHit") hero.hooks.onBasicHit.push(trigger); // 普攻「命中」（規格 OnAttackHit；basic＝射出／揮出時）
  if (on.event === "kill") hero.hooks.onKill.push(trigger);
  if (on.event === "crit") hero.hooks.onCrit.push(trigger);
  if (on.event === "cast") hero.hooks.onCast.push(trigger);
  if (on.event === "hurt") (on.anySource ? onHurtAny : onHurt)(hero, (w, h, hit) => { if (on.includeDot || !hit.tags?.dot) trigger(w, h); });
  if (on.event === "shield") { // 得到護盾（輪詢英雄的護盾清單找新加的）
    const seen = new WeakSet((hero.shields ?? []).filter((x) => typeof x === "object"));
    every(world, hero, 0.1, (w, h) => { let fresh = false; for (const sh of h.shields ?? []) if (!seen.has(sh)) { seen.add(sh); fresh = true; } if (fresh) trigger(w, h); });
  }
  // given：英雄給「別人」護盾時，對方也得到同樣的暫時效果（規格 ActorEvent_OnGiveShield，效果掛在拿到護盾的人身上；多人才會發生）
  if (on.event === "shield" && on.given) {
    const live = new Map(); // 目標 id → 撤銷（同一人再拿到就刷新）
    (hero.onGiveShield ??= []).push((w, h, target) => {
      if (target.type !== "hero" || !target.stats) return;
      live.get(target.id)?.();
      const undo = applyMods(w, target, def, level, on.mods, { permanent: false });
      const entry = () => { if (live.get(target.id) === entry) { live.delete(target.id); undo(); } };
      live.set(target.id, entry);
      if (on.duration !== undefined) schedule(w, val(def, level, on.duration), () => entry());
    });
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
  const prev = hero.onFatal; // 串起來：用過了就輪到別的保命效果
  hero.onFatal = (w, h) => {
    if (used) return prev ? prev(w, h) : false;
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
   *  每位商人最多 v（規格存在商人的持久資料、每位玩家各自算；本作記在這顆星的跨房狀態 state.taken[週目:區域:節點]，每位玩家各一份，再訪同一位商人照算）。
   *  金幣直接交給 run（world.flags.runGold）。 */
  starMerchantHit(world, hero, def, v, { state }) {
    if (world.nodeType !== "merchant") return;
    let body = world.entities.find((e) => e.alive && e.kind === "merchantBody");
    if (!body) {
      const a = world.room.altar;
      body = addEntity(world, { type: "prop", kind: "merchantBody", team: "enemy", hittable: true, body: false, mass: 999, x: a.x, y: a.y, r: 0.6, hp: 1e9, maxHp: 1e9, armor: 0, oneDamage: true, statuses: {}, shields: [], unstoppable: true, merchantTaken: 0 });
    }
    hero.hooks.onHit.push((w, h, t) => {
      if (t.kind !== "merchantBody") return;
      t.hp = t.maxHp; // 打不死
      const key = w.loot?.placeKey ?? w.roomId; // 週目:區域:節點（session 的 w.loot）；沒有 session 時（測試）用房間 id
      const takenBy = (state.taken ??= {});
      const taken = takenBy[key] ?? 0;
      const gp = Array.isArray(def.params.goldPerHit) ? def.params.goldPerHit[0] : def.params.goldPerHit;
      const n = Math.min(gp, v - taken);
      if (n <= 0) return;
      takenBy[key] = taken + n;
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
        else addDust(w, h, (e.dust || (w.dreamWatch?.find((x) => x.e === e)?.dust ?? 0)) * v, e); // 每房預設的夢塵石帶 e.dust；純夢修飾器的記在 dreamWatch
      }
    });
  },

  starMods,
  // 規格 DoSkillBonusAll：彈性星改「每一份」裝著的那個技能（綴頁的 Q、R 可以裝同一個記憶）。只有一份時跟以前一樣；
  // 第二份起 extraCopy＝只改技能本身，角色層的效果（mods 等）不重複套（run 層的最大生命也只算一次）。
  starSkillMods: (world, hero, def, v, ctx) => {
    for (const skill of starSkillCopies(hero, def, ctx.skill)) starSkillMods(world, hero, def, v, { ...ctx, skill, extraCopy: skill !== ctx.skill }, hitCondition);
  },

  /** 天生專注（CritUpHitDecay）：暴擊率 +v；每次受到敵人傷害（燃燒除外；0.55 秒內只算一次）永久減少 decay（state.count 跨房保留，規格 SaveVar）。 */
  starCritDecay(world, hero, def, v, { level, state }) {
    const step = val(def, level, "decay");
    const cap = Math.round(v / step + 1e-9);
    state.count = Math.min(cap, state.count ?? 0);
    hero.stats.critChance += Math.max(0, v - state.count * step);
    let graceUntil = 0;
    onHurt(hero, (w, h, hit) => {
      if (hit.tags?.skill === "burn" || state.count >= cap || w.tick < graceUntil) return;
      if (hit.source && hit.source.team === h.team) return;
      graceUntil = w.tick + ticks(def.params.gracePeriod ?? 0.55);
      state.count++;
      h.stats.critChance -= step;
    });
  },

  /**
   * 開戰旗幟（RiftFirstCastDamageUp）：每進一個房間就備好（沒用掉的會留到下一房，state.armed）。第一個施放完成的記憶（迴避、普攻除外；
   * 不管有沒有打到）用掉它，那次施放的所有傷害 +v 並視為暴擊。命中沒有施放編號，本作用「同一個槽、直到那個槽再施放」代表那一次施放。
   */
  starFirstCastAmp(world, hero, def, v, { state }) {
    // 規格：每次載入房間重新備好；房內換配裝（rebuildHero）不算新房間
    const seen = ARMED_ROOMS.get(world) ?? new Set();
    ARMED_ROOMS.set(world, seen);
    const key = `${def.id}|${hero.contentId}|${hero.seat ?? 0}`;
    if (!seen.has(key)) { seen.add(key); state.armed = true; }
    let slot = null;
    hero.hooks.onCast.push((w, h, skill) => {
      const s = skill?.slot ?? skill?.def?.slot;
      if (s === "movement" || s === "basic") return;
      if (slot !== null && s === slot) { slot = null; return; } // 同一招再施放：那一次施放結束
      if (!state.armed) return;
      state.armed = false;
      slot = s;
    });
    hero.globalHitMods.push((w, h, t, hit) => (slot !== null && hit.tags?.slot === slot ? { amp: v, critFlag: true } : null));
  },

  /**
   * 擊殺金幣加成（KillGoldBonus、GoldRiskAndReturn 前半）：+v 倍。lossRatio（玻璃口袋）：受到敵人傷害時失去「持有金幣」的 lossRatio（至少 1；
   * 每 lossCooldown 秒一次）。持有＝run 的金幣（w.loot.gold）＋本房間還沒交給 run 的；先扣本房間的，不夠再扣 run 的（world.flags.runGold 負值）。
   */
  starKillGold(world, hero, def, v, { level }) {
    hero.hooks.onKill.push((w, h, t) => { const g = killGoldOf(w, t); if (g > 0) addGold(w, h, g * v, t); });
    if (def.params.lossRatio) {
      let readyAt = 0;
      onHurt(hero, (w, h, hit) => {
        if (w.tick < readyAt || (hit.source && hit.source.team === h.team)) return;
        readyAt = w.tick + ticks(def.params.lossCooldown ?? 1.5);
        const room = w.stats.goldGained ?? 0;
        const total = room + Math.max(0, (w.loot?.gold ?? 0) + (w.flags.runGold ?? 0));
        if (total <= 0) return;
        const lose = Math.min(total, Math.max(1, Math.round(total * val(def, level, "lossRatio"))));
        const fromRoom = Math.min(room, lose);
        w.stats.goldGained = room - fromRoom;
        if (lose > fromRoom) {
          const seat = seatTag(w, h).seat ?? 0; // 多人：其他位置的玩家扣自己的（runGoldSeats）
          if (seat > 0) (w.flags.runGoldSeats ??= {})[seat] = (w.flags.runGoldSeats[seat] ?? 0) - (lose - fromRoom);
          else w.flags.runGold = (w.flags.runGold ?? 0) - (lose - fromRoom);
        }
        emit(w, "gold.lose", { x: h.x, y: h.y, amount: lose });
      });
    }
  },

  /** 扒竊（GoldPerCrit）：每個敵人第一次被你的「普攻」暴擊時 +v 金幣（小數累積；記在敵人身上，換配裝不會重算）。 */
  starCritGold(world, hero, def, v) {
    hero.hooks.onCrit.push((w, h, t, hit) => {
      if (t.team !== "enemy" || t.type === "prop" || !hit?.tags?.basic || t.invulnUntil > w.tick) return;
      const key = `starPickpocket${h.id}`;
      if (t[key]) return;
      t[key] = true;
      addGold(w, h, v, t);
    });
  },

  /** 首領獎勵：擊敗首領時 +gold 金幣／+dust 夢塵／機率掉精華（essenceChance，用小頭目掉落流程）。 */
  starBossReward(world, hero, def, v, { level }) {
    const p = def.params;
    hero.hooks.onKill.push((w, h, t) => {
      if (!(p.anyBoss ? (t.boss || t.miniBoss) : t.boss)) return;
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

  /** 受傷縮短迴避冷卻（Cetus DodgeCdReductionOnHit）：充能時間 × v（規格 ByRatio＝最大冷卻 × 比例），每 cooldown 秒一次。 */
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
    if (p.bossBasic) hero.hooks.onHit.push((w, h, t, hit) => { if (isAnyBoss(t) && hit.tags?.basic) cut(w, h); }); // 規格 IsAnyBoss：首領＋小頭目
  },

  /** 致命保護＋代價（Husk FatalHitProtectionWithPenalty：最大生命 −15%）。Bismuth 的破碎重生另有處理器 starSecondWind（stars_more_bismuth.js）。 */
  starFatalMods(world, hero, def, v, { level, state = {} }) {
    applyMods(world, hero, def, level, def.params.mods ?? []);
    if (def.params.oncePerRun) {
      // 每局一次（Husk 殘影求生，規格 star.0172）：生命回到 hpRatio（代價前的最大生命）、無敵 v 秒，之後才永久套上 afterFatal（最大生命 −15%）。
      // state.used 跨房保留；用過之後每次建英雄都直接套代價、不再保護（run 層 starMaxHp 讀同一個 state）。
      if (state.used) { applyMods(world, hero, def, level, def.params.afterFatal ?? []); return; }
      const prev = hero.onFatal; // 串起來：用過了就輪到別的保命效果
      hero.onFatal = (w, h) => {
        if (state.used) return prev ? prev(w, h) : false;
        state.used = true;
        h.hp = Math.max(1, Math.round(h.maxHp * (def.params.hpRatio ?? 0.25)));
        h.invulnUntil = w.tick + ticks(v);
        h.dodgeInvuln = false;
        emit(w, "status", { targetId: h.id, status: "fatalProtect", on: true });
        applyMods(w, h, def, level, def.params.afterFatal ?? [], { permanent: false });
        return true;
      };
      return;
    }
    fatalGuard(hero, v);
    if (def.params.afterFatal) {
      const guard = hero.onFatal;
      hero.onFatal = (w, h) => { const ok = guard(w, h); if (ok) applyMods(w, h, def, level, def.params.afterFatal, { permanent: false }); return ok; };
    }
  },

  /**
   * 回復球（規格 Health Potion）效果：shieldRatio＝回復量的護盾、gold＝每撿一顆給金幣。輪詢英雄的回復佇列找新撿的球。
   * persistShield（藥盾，規格 star.0198）：同一塊不會過期的護盾（key starPotionShield），每顆球加上去；剩下的量記在 state.amount，
   * 下個房間建英雄時放回去（房內換配裝時英雄的護盾本來就會沿用，不重放）。
   */
  starPotion(world, hero, def, v, { level, state }) {
    const seen = new WeakSet();
    const KEY = "starPotionShield";
    if (def.params.persistShield) {
      if (state.amount > 0.5 && !hero.shields.some((x) => x.key === KEY)) hero.shields.push({ amount: state.amount, until: Infinity, key: KEY });
      every(world, hero, 0.05, (w, h) => { state.amount = h.shields.find((x) => x.key === KEY)?.amount ?? 0; }); // 破了就記 0（不刪鍵：存檔才會蓋掉舊值）
    }
    every(world, hero, 0.05, (w, h) => {
      const fresh = (h.regenTicks ?? []).filter((r) => !seen.has(r));
      if (!fresh.length) return;
      for (const r of fresh) seen.add(r);
      const total = fresh.reduce((s, r) => s + r.amount, 0);
      if (def.params.persistShield) { keyedShield(w, h, KEY, total * val(def, level, "shieldRatio"), Infinity); state.amount = h.shields.find((x) => x.key === KEY)?.amount ?? 0; }
      else if (def.params.shieldRatio) addShield(w, h, total * val(def, level, "shieldRatio"), 6); // 規格：持續護盾（PersistentShield）；本作 6 秒（假設）
      if (def.params.gold) addGold(w, h, val(def, level, "gold") * fresh.length); // 回復球照規格一次回復（ticks 1）：一筆＝一顆球
    });
  },

  /** 召喚物屬性（Nachia SummonAtkSpd）：記在英雄身上，召喚物系統（heroes_more_summons.js stepSummon）讀主人的 hero.summonAttackSpeedBonus。 */
  starSummonBonus(world, hero, def, v) {
    hero.summonAttackSpeedBonus = (hero.summonAttackSpeedBonus ?? 0) + v / 100;
  },

  /** 攻擊吸血型：對敵人造成魔法傷害（AP）時回復傷害量 × v（Cetus HealOnApDamage）。每一筆魔法傷害都算（含不觸發命中效果的連鎖、持續傷害：combat.js afterDamage）。 */
  starHealOnDamage(world, hero, def, v) {
    (hero.afterDamage ??= []).push((w, h, t, hit, result) => { if (hit.type === "magic" && t.team !== h.team && result?.amount > 0) heal(w, h, result.amount * v, "star"); });
  },

  /**
   * 暴擊追加持續傷害（Husk DamageOverTimeCritWithPenalty，規格 star.0150）：受到治療 −healCut；觸發＝普攻暴擊那一刀（tags.heavy）或風痕的突進斬
   * （tags.skill "windScar"，不管有沒有暴擊）。追加量＝(傷害 + 溢出) × v，分 ticks 次、seconds 秒內（每 seconds/ticks 秒一次），沿用原本的傷害類型與元素，
   * 觸發係數 ÷ ticks。不看 result.crit：別的效果標記的暴擊（斬殘、光暗 3 層）也會設它，規格只認暴擊揮砍。
   */
  starCritDot(world, hero, def, v, { level }) {
    applyMods(world, hero, def, level, def.params.mods ?? []);
    const n = Math.max(1, def.params.ticks ?? 5), secs = def.params.seconds ?? 1.5;
    hero.hooks.onHit.push((w, h, t, hit, result) => {
      if (hit.tags?.dot || !(result?.amount > 0)) return;
      const critSwing = hit.tags?.basic && hit.tags?.heavy;
      const scar = hit.tags?.basic && hit.tags?.skill === "windScar";
      if (!critSwing && !scar) return;
      const total = (result.amount + (result.discarded ?? 0)) * v, type = hit.type ?? "physical", element = result.element ?? null, proc = (hit.proc ?? 1) / n;
      for (let i = 1; i <= n; i++) schedule(w, (secs * i) / n, (ww) => { if (t.alive) dealDamage(ww, { source: h, target: t, base: total / n, type, element, proc, procs: false, tags: { dot: true, proc: true } }); });
    });
  },

  /**
   * 副矢（Bismuth BonusAttackEffect）：普攻命中時 v 機率朝目標射出一支箭（規格 aux_0002：速度 20），箭到了只「觸發攻擊效果」（強度 1），不造成傷害。
   * 箭的飛行沒有畫面，到達時間＝距離 ÷ 20。dupMods：Q、R 裝同一個記憶時的代價（最大生命 −15%）。
   */
  starBonusArrow(world, hero, def, v, { level }) {
    applyMods(world, hero, def, level, def.params.mods ?? []);
    if (def.params.dupMods && hasSameTravelerMemory(world, hero)) applyMods(world, hero, def, level, def.params.dupMods);
    hero.hooks.onHit.push((w, h, t, hit) => {
      if (!hit.tags?.basic || hit.tags?.starArrow || nextFloat(w.rng) >= v) return;
      schedule(w, dist(h, t) / (def.params.arrowSpeed ?? 20), (ww) => triggerAttackEffects(ww, h, t, 1, { starArrow: true }));
    });
  },

  /** 一局中累積層數的星（指引增生、拆解攻速）：mods × 層數（層數由 src/run/star_effects.js 記在 run.stars 的紀錄上）；另可帶永久 base mods。 */
  starEntryStacks(world, hero, def, v, { level, stacks }) {
    applyMods(world, hero, def, level, def.params.base ?? []);
    if (stacks > 0) applyMods(world, hero, def, level, def.params.mods ?? [], { mult: stacks });
  },

  /** 星光餅乾（Yubar StarCookie）：擊殺有機率（首領與小頭目 bossChance）回復生命並得到金幣與夢塵（規格是掉落的祭壇；本作直接給，假設；多人時隊友不能撿）。 */
  starCookie(world, hero, def, v, { level }) {
    // 規格 IsAnyBoss：首領與小頭目必定掉；Yubar 自己吃＝必定好結果：回復 healRatio 最大生命、金幣與夢塵各 round(rewardBase＋rewardPerZone×區域索引)
    hero.hooks.onKill.push((w, h, t) => {
      if (nextFloat(w.rng) >= (t.boss || t.miniBoss ? val(def, level, "bossChance") : v)) return;
      heal(w, h, h.maxHp * val(def, level, "healRatio"), "star");
      const n = Math.round(val(def, level, "rewardBase") + val(def, level, "rewardPerZone") * (w.encounter?.zoneIndex ?? 0));
      addGold(w, h, n, t);
      addDust(w, h, n, t);
    });
  },

  /** 元素抗性（ElementalResistance）：身上寒冷、光、暗狀態的持續時間 ×(1−v)（statuses.js applyElement 讀 elementDecayMult，每次刷新都算）；燃燒改為燃燒傷害 −v。 */
  starElementResist(world, hero, def, v) {
    hero.elementDecayMult = (hero.elementDecayMult ?? 1) * (1 - v);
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
      if (!target?.alive || (target.type !== "summon" && target.type !== "hero")) return; // 規格沒有排除自己：給自己的治療、護盾、增益也算
      if (w.tick - (last.get(target.id) ?? -1e9) < ticks(val(def, level, "perTarget"))) return;
      last.set(target.id, w.tick);
      if (target.type === "hero") { grantUnstoppable(w, target, v); return; } // 自己與多人的隊友：走英雄的不可阻擋（各來源各記各的）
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
   * 分光（Se_Star_Aurena_L_ShareHeal）：自己每次被治療（滿血的溢補也算），radius 格內生命比例最低的友方（滿血的也可以）回復「治療量（含溢出）」的 v
   * （友方＝召喚物＋多人的隊友）。掛在 combat.js heal 的 target.onHealResult；分出去的治療不會再分。
   */
  starShareHeal(world, hero, def, v, { level }) {
    (hero.onHealResult ??= []).push((w, h, { amount, reason }) => {
      if (reason === "starShare" || !(amount > 0)) return; // 分出去的治療不會再分（多人：兩位都有這顆星時不會互相來回分）
      const radius = val(def, level, "radius");
      let best = null, bestRatio = Infinity;
      for (const e of w.entities) {
        if (!e.alive || e.type !== "summon" || e.team !== h.team || dist(e, h) > radius + e.r) continue;
        const r = e.hp / Math.max(1, e.maxHp);
        if (r <= 1 && r < bestRatio) { best = e; bestRatio = r; }
      }
      for (const m of matesOf(w, h, h, radius)) { // 多人：隊友也算友方（比例一樣低時召喚物優先＝單人的順序不變）
        const r = m.hp / Math.max(1, m.maxHp);
        if (r <= 1 && r < bestRatio) { best = m; bestRatio = r; }
      }
      if (best) heal(w, best, amount * v, "starShare");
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

  /**
   * 愛犬心（Se_Star_Nachia_D_CanineLover）：對犬類怪物的傷害 −cut；身邊 radius 格內任何犬類（敵人、葉犬、月獸，誰的都算、誰打死的都算，
   * 召喚物時間到消失也算）死亡時，攻擊速度 +v% duration 秒（已經有就重設時間，不疊加）。每 tick 找新倒下的犬類（實體 30 tick 後才清掉，不會漏）。
   */
  starCanineLover(world, hero, def, v, { level }) {
    const cut = val(def, level, "cut"), radius = val(def, level, "radius"), seen = `starCanine${hero.id}`;
    hero.globalHitMods.push((w, h, t) => (t.type === "enemy" && isCanine(t) ? { amp: -cut } : null));
    for (const e of world.entities) if (!e.alive && isCanine(e)) e[seen] = true; // 建英雄前就倒下的不算
    every(world, hero, 1 / 60, (w, h) => {
      for (const e of w.entities) {
        if (e.alive || e[seen] || (e.type !== "enemy" && e.type !== "summon") || !isCanine(e)) continue;
        e[seen] = true;
        if (dist(e, h) <= radius) addBuff(w, h, "attackSpeed", v / 100, val(def, level, "duration"), { key: "starCanineLover" });
      }
    });
  },

  /**
   * 化思為力（Se_Star_Vesper_D_ConvertAPToAD，規格 finalStatsProcessor：隨時重算）：stat += from × v。
   * 本作屬性是直接加減的數字，所以建英雄時先加一次，之後每 0.25 秒對帳（法力有變就補差額）。
   * 規格另乘 (1＋額外攻擊力%)：本作沒有分開記攻擊力百分比，略過（≈）。
   */
  starLiveConvert(world, hero, def, v) {
    const { stat, from } = def.params;
    let applied = hero.stats[from] * v;
    hero.stats[stat] += applied;
    every(world, hero, 0.25, (w, h) => {
      const want = h.stats[from] * v;
      if (Math.abs(want - applied) < 1e-9) return;
      h.stats[stat] += want - applied;
      applied = want;
    });
  },

  /**
   * 給出去的治療與護盾倍率（Nachia HealAndShieldAmp、SummonBonus 的後半；規格 dealtHealProcessor／dealtShieldProcessor）：
   * healDealt { self, ally, summon }＝給自己／給友方（召喚物、隊友）／再給召喚物的加成。heroes_more_common.js heroHeal／heroShield 讀
   * hero.healSelfAmp、hero.healDealtAmp、hero.healSummonAmp（乘數，預設 1；每顆星各乘一次）。其餘效果（條件護甲等）同 starMods。
   */
  starHealDealt(world, hero, def, v, ctx) {
    starMods(world, hero, def, v, ctx);
    const c = def.params.healDealt ?? {}, level = ctx.level;
    if (c.self !== undefined) hero.healSelfAmp = (hero.healSelfAmp ?? 1) * (1 + val(def, level, c.self));
    if (c.ally !== undefined) hero.healDealtAmp = (hero.healDealtAmp ?? 1) * (1 + val(def, level, c.ally));
    if (c.summon !== undefined) hero.healSummonAmp = (hero.healSummonAmp ?? 1) * (1 + val(def, level, c.summon));
  },

  /** 星的 run 層效果另見 src/run/star_effects.js；這裡什麼都不做（例如起始金幣、商店折扣）。 */
  starRunEffect() {},
  ...STAR_BISMUTH_HANDLERS,
};

/** 會改最大生命的批次處理器：run 層同算法（src/sim/stars.js starMaxHp）。 */
const maxHpOfMods = (st, level, hp, heroLevel) => {
  hp = modsMaxHp(st, level, st.params.mods ?? [], hp, heroLevel);
  return hp;
};
export const STAR_MAXHP_STEPS = {
  // state＝run.starState[星 id]：每局一次的致命保護（oncePerRun）用過之後才算 afterFatal 的代價
  starFatalMods: (st, level, hp, heroLevel, stacks, state) => (st.params.oncePerRun ? modsMaxHp(st, level, state?.used ? st.params.afterFatal ?? [] : [], modsMaxHp(st, level, st.params.mods ?? [], hp, heroLevel), heroLevel) : maxHpOfMods(st, level, hp, heroLevel)),
  starEntryStacks: (st, level, hp, heroLevel, stacks) => modsMaxHp(st, level, st.params.mods ?? [], modsMaxHp(st, level, st.params.base ?? [], hp, heroLevel), heroLevel, stacks),
  starMods: maxHpOfMods,
  starSkillMods: maxHpOfMods,
  starKillDust: maxHpOfMods,
  starKillDodge: maxHpOfMods,
  starCritDot: maxHpOfMods,
  // 副矢：Q、R 裝同一個記憶時另扣最大生命（env＝{ content, skillIds }，src/sim/stars.js starMaxHp 帶進來）
  starBonusArrow: (st, level, hp, heroLevel, stacks, state, env) => {
    hp = maxHpOfMods(st, level, hp, heroLevel);
    if (st.params.dupMods && env && sameTravelerMemory(env.content, env.skillIds)) hp = modsMaxHp(st, level, st.params.dupMods, hp, heroLevel);
    return hp;
  },
};

export default { skills: {}, essences: {}, stars: STAR_MORE_HANDLERS, roomMods: {} };
