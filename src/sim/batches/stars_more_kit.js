// 星座批次「stars_more」的共用工具：把資料寫的「效果清單」套到英雄身上（永久、條件期間、事件觸發後一段時間）。
// 資料格式（src/content/batches/stars_more*.js 的 params）：
//   mods: [{ stat, add|pct|perLevel|per5|from（＋ratio，live＝持續跟著來源屬性）, scale? }, { haste }, { dodgeCharges }, { dodgeCooldown }, { dodgeCooldownRatio },
//          { dodgeDistance }, { dodgeInPlace }, { taken }, { dealt }, { healAmp }, { healDealtAmp }, { shieldAmp }, { shieldDealtAmp }, { critAmp }, { basicElement },
//          { attackRange }, { coldSlowImmune }, { mobilityCooldown }]
//   數值可以是數字，或是 params 的鍵名（陣列＝依星等取值；"-鍵名" 表示取負值）。
//   stat：attackDamage／abilityPower／armor／maxHp／critChance／moveSpeed／attackSpeed；add＝加固定值（×scale）、pct＝加百分比（數值是 %）。
// 呼叫者：src/sim/batches/stars_more.js。

import { ticks, schedule } from "../world.js";
import { addShield } from "../combat.js";
import { starParam, per5Steps, perLevelSteps } from "../stars.js";
import { withHero } from "../heroes.js";
import { MOBILITY_REFS } from "../../content/content_tags.js";

/** 取數值：數字直接用；字串是 params 的鍵（"-鍵" 取負值）。 */
export function val(def, level, x) {
  if (typeof x === "number") return x;
  if (typeof x !== "string") return 0;
  const neg = x.startsWith("-");
  const v = starParam(def, level, neg ? x.slice(1) : x);
  return typeof v === "number" ? (neg ? -v : v) : 0;
}

const ACTIVE = ["q", "w", "e", "r"];
const bonusHp = (hero) => Math.max(0, hero.stats.maxHp - (hero.baseMaxHp ?? hero.stats.maxHp));

/**
 * 英雄身上裝的技能裡，傷害帶某個元素的有幾個（規格：「每擁有一個寒冷記憶」）。
 * opts：陣列＝要算哪些槽（Cetus 寒識連被動也算）；{ identity: true }＝被動也算、並認技能資料的 descTags（規格 DescriptionTags；例：寂星定沒有傷害但標光）。
 * 不給 opts 時照舊只看 Q/W/E/R 的傷害元素。
 */
export function countElementSkills(hero, element, opts = null) {
  const o = Array.isArray(opts) ? { slots: opts } : (opts ?? {});
  const slots = o.slots ?? (o.identity ? [...ACTIVE, "identity"] : ACTIVE);
  return slots.filter((s) => hasElementTag(hero.skills[s], element, o)).length;
}

/** 這個技能算不算某元素的技能（countElementSkills 的判定；opts.identity 時也認 descTags）。 */
export function hasElementTag(sk, element, opts = null) {
  if (!sk) return false;
  if (opts?.identity && (sk.def?.descTags ?? []).includes(element)) return true;
  return Object.values(sk.params.dmg ?? {}).some((d) => d?.element === element);
}

/** 讓 maxHp 的改變反映到英雄目前的最大生命（建英雄時 createHero 最後會再取整一次）。 */
function syncHp(hero, oldMax) {
  if (oldMax === undefined) return;
  hero.maxHp = Math.max(1, Math.round(hero.stats.maxHp));
  if (hero.maxHp > oldMax) hero.hp += hero.maxHp - oldMax;
  hero.hp = Math.min(hero.hp, hero.maxHp);
}

/** 數值型修改器的一次套用量（回傳 delta，給「可撤銷」的暫時效果用）。 */
function statDelta(hero, mod, v) {
  const cur = hero.stats[mod.stat] ?? 0;
  if (mod.add !== undefined) return v * (mod.scale ?? 1);
  if (mod.pct !== undefined) return cur * v / 100;
  if (mod.from !== undefined) return (mod.from === "bonusHp" ? bonusHp(hero) : hero.stats[mod.from] ?? 0) * v;
  return 0;
}

/**
 * 套用一組修改器。permanent＝建英雄時的永久效果（支援 perLevel／per5／迴避充能等）；
 * 否則回傳撤銷函式（條件期間、事件觸發的暫時效果）。
 */
export function applyMods(world, hero, def, level, mods = [], { permanent = true, mult = 1 } = {}) {
  const undo = [];
  const live = !permanent; // 暫時效果：英雄已經建好，maxHp／護甲要即時同步
  for (const mod of mods) {
    if (mod.stat) {
      if (mod.perLevel !== undefined || mod.per5 !== undefined) {
        // 升級成長型（只支援永久）：每級 (等級−1)×v／每 5 級（5、10、15、20 級各一段）+v
        const v = val(def, level, mod.perLevel ?? mod.per5) * (mod.scale ?? 1) * mult;
        const at = (lvl) => (mod.perLevel !== undefined ? perLevelSteps(lvl) * v : per5Steps(lvl) * v);
        let applied = at(hero.level);
        hero.stats[mod.stat] += applied;
        hero.hooks.onLevelUp.push((w, h) => {
          const next = at(h.level), old = h.maxHp;
          h.stats[mod.stat] += next - applied;
          if (mod.stat === "armor") h.armor += next - applied; // 加差額（不重設成基礎值：會洗掉身上的暫時護甲）
          applied = next;
          if (mod.stat === "maxHp") syncHp(h, old);
        });
        continue;
      }
      const v = mod.from !== undefined ? val(def, level, mod.ratio) : val(def, level, mod.add ?? mod.pct);
      const d = statDelta(hero, mod, v) * mult * zoneMult(mod, world.encounter?.zoneIndex ?? 0);
      const old = hero.maxHp;
      hero.stats[mod.stat] = (hero.stats[mod.stat] ?? 0) + d;
      if (live) { if (mod.stat === "maxHp") syncHp(hero, old); if (mod.stat === "armor") hero.armor += d; } // 護甲加差額（不重設：會洗掉暫時護甲）
      if (permanent && mod.live && mod.from !== undefined) { // live：跟著來源屬性的「最終值」走（升級、精華、暫時加成），每 0.1 秒補差額（規格 final-stats processor；只給法力這類不影響生命的屬性用）
        let applied = d;
        every(world, hero, 0.1, (w, h) => {
          const want = statDelta(h, mod, v) * mult;
          if (Math.abs(want - applied) > 1e-9) { h.stats[mod.stat] += want - applied; applied = want; }
        });
      }
      undo.push(() => {
        const o = hero.maxHp;
        hero.stats[mod.stat] -= d;
        if (mod.stat === "maxHp") syncHp(hero, o);
        if (mod.stat === "armor") hero.armor -= d;
      });
      continue;
    }
    if (mod.haste !== undefined) {
      const v = val(def, level, mod.haste) * mult;
      const skills = (mod.slots ?? ACTIVE).map((s) => hero.skills[s]).filter(Boolean);
      for (const sk of skills) sk.haste += v;
      undo.push(() => { for (const sk of skills) sk.haste -= v; });
      continue;
    }
    if (mod.taken !== undefined || mod.dealt !== undefined || mod.healAmp !== undefined || mod.shieldAmp !== undefined) {
      const key = mod.taken !== undefined ? "starTaken" : mod.dealt !== undefined ? "starDealt" : mod.healAmp !== undefined ? "healAmp" : "shieldAmp";
      const v = val(def, level, mod.taken ?? mod.dealt ?? mod.healAmp ?? mod.shieldAmp) * mult;
      if (key === "starTaken" || key === "starDealt") {
        ensureAmpHooks(hero);
        hero[key] += v;
        undo.push(() => { hero[key] -= v; });
      } else {
        hero[key] = (hero[key] ?? 1) * (1 + v);
        undo.push(() => { hero[key] /= 1 + v; });
      }
      continue;
    }
    if (mod.shieldDealtAmp !== undefined) { // 給「別人」的護盾倍率（規格 dealtShieldProcessor；heroes_more_common.js heroShield 讀；給自己的走 shieldAmp）
      const v = val(def, level, mod.shieldDealtAmp) * mult;
      hero.shieldDealtAmp = (hero.shieldDealtAmp ?? 1) * (1 + v);
      undo.push(() => { hero.shieldDealtAmp /= 1 + v; });
      continue;
    }
    if (mod.coldSlowImmune) { // 規格 StopAllBasicEffects：身上的寒冷不再減移速與攻速（statuses.js slowFactor、hero.js currentAttackSpeed 讀）
      hero.coldSlowImmune = true;
      undo.push(() => { hero.coldSlowImmune = false; });
      continue;
    }
    if (mod.healDealtAmp !== undefined) { // 給別人的治療與護盾倍率（heroes_more_common.js heroHeal／heroShield 讀；可跟別的來源相乘）
      const v = val(def, level, mod.healDealtAmp) * mult;
      hero.healDealtAmp = (hero.healDealtAmp ?? 1) * (1 + v);
      undo.push(() => { hero.healDealtAmp /= 1 + v; });
      continue;
    }
    if (mod.critAmp !== undefined) {
      const v = val(def, level, mod.critAmp) * mult;
      hero.stats.critMultiplier *= 1 + v;
      undo.push(() => { hero.stats.critMultiplier /= 1 + v; });
      continue;
    }
    const mv = hero.skills.movement;
    if (mod.dodgeCharges !== undefined && mv) {
      const v = Math.round(val(def, level, mod.dodgeCharges));
      if (permanent) mv.params.charges = Math.max(1, mv.params.charges + v); // 迴避 init 會讀 params.charges
      else { mv.maxCharges = Math.max(1, mv.maxCharges + v); mv.charges = Math.min(mv.charges + Math.max(0, v), mv.maxCharges); undo.push(() => { mv.maxCharges -= v; mv.charges = Math.min(mv.charges, mv.maxCharges); }); }
      watchSingleCharge(world, hero);
      continue;
    }
    if (mod.dodgeCooldown !== undefined && mv) { const v = val(def, level, mod.dodgeCooldown); const before = mv.params.rechargeTime; mv.params.rechargeTime = Math.max(0.3, before + v); const d = mv.params.rechargeTime - before; undo.push(() => { mv.params.rechargeTime -= d; }); continue; }
    if (mod.dodgeCooldownRatio !== undefined && mv) { const v = val(def, level, mod.dodgeCooldownRatio); mv.params.rechargeTime *= 1 - v; undo.push(() => { mv.params.rechargeTime /= 1 - v; }); continue; }
    if (mod.dodgeInPlace && mv) { // 原地迴避（規格 Bismuth DodgeNoDash：目標點＝自己＋方向×0.001、最短距離 0）：還是有迴避動作與不可碰撞，只是不位移
      const saved = { distance: mv.params.distance, minDistance: mv.params.minDistance };
      mv.params.distance = 0.001;
      mv.params.minDistance = 0;
      undo.push(() => Object.assign(mv.params, saved));
      continue;
    }
    if (mod.dodgeDistance !== undefined && mv) { const v = val(def, level, mod.dodgeDistance); mv.params.distance *= 1 + v; undo.push(() => { mv.params.distance /= 1 + v; }); continue; }
    if (mod.mobilityCooldown !== undefined) {
      // 位移類記憶（規格 Mobility 標籤，content_tags.js MOBILITY_REFS）冷卻 −v
      const v = val(def, level, mod.mobilityCooldown);
      for (const s of ACTIVE) {
        const sk = hero.skills[s], sp = sk?.params;
        if (sp && typeof sp.cooldown === "number" && MOBILITY_REFS.has(sk.def.sourceRef)) { sp.cooldown *= 1 - v; undo.push(() => { sp.cooldown /= 1 - v; }); }
      }
      continue;
    }
    if (mod.basicElement) {
      // 普攻（主、副目標）的元素改成指定元素（規格優先序 −2000：最先套用）。普攻命中沒有 tags.slot，所以用全域修正（排最前面，後面的修正看到新元素）
      const el = mod.basicElement;
      const fn = (w, h, t, hit) => (hit.tags?.basic ? { element: el } : null);
      hero.globalHitMods.unshift(fn);
      undo.push(() => { const i = hero.globalHitMods.indexOf(fn); if (i >= 0) hero.globalHitMods.splice(i, 1); });
      continue;
    }
    if (mod.attackRange !== undefined && hero.skills.basic) {
      const p = hero.skills.basic.params, v = val(def, level, mod.attackRange);
      if (typeof p.range === "number") { p.range += v; undo.push(() => { p.range -= v; }); }
      continue;
    }
  }
  return () => { for (const fn of undo.reverse()) fn(); };
}

/** 最大生命的 run 層計算（與 applyMods 的 maxHp 部分相同算法；給 src/run/run.js heroMaxHp 用）。 */
export function modsMaxHp(def, level, mods = [], hp, heroLevel, mult = 1, zoneIndex = 0) {
  for (const mod of mods) {
    if (mod.stat !== "maxHp") continue;
    const k = mult * zoneMult(mod, zoneIndex);
    if (mod.perLevel !== undefined) hp += val(def, level, mod.perLevel) * (mod.scale ?? 1) * perLevelSteps(heroLevel) * k;
    else if (mod.per5 !== undefined) hp += val(def, level, mod.per5) * (mod.scale ?? 1) * per5Steps(heroLevel) * k;
    else if (mod.add !== undefined) hp += val(def, level, mod.add) * (mod.scale ?? 1) * k;
    else if (mod.pct !== undefined) hp += (hp * val(def, level, mod.pct) / 100) * k;
  }
  return hp;
}

/** 區域倍率：perZone＝"each"（每進一區 1 次，第一區算 1）或 n（每 n 區 1 次）。 */
export const zoneMult = (mod, zoneIndex) => (mod.perZone === undefined ? 1 : mod.perZone === "each" ? zoneIndex + 1 : Math.floor((zoneIndex + 1) / mod.perZone));

/** 造成／受到傷害的整體倍率（starDealt／starTaken，可正可負）：每位英雄只掛一次。 */
export function ensureAmpHooks(hero) {
  if (hero.starAmpHooked) return;
  hero.starAmpHooked = true;
  hero.starTaken = 0;
  hero.starDealt = 0;
  hero.globalHitMods.push((w, h) => (h.starDealt ? { amp: h.starDealt } : null));
  hero.incomingMods = hero.incomingMods ?? [];
  hero.incomingMods.unshift((w, h, hit, amount) => (h.starTaken && hit.source?.team === "enemy" ? amount * (1 + h.starTaken) : amount));
}

/**
 * 每隔 seconds 秒執行 fn(world, hero)，英雄被重建（換配裝）或死亡就停止。
 * 規格的「生命低於…時」「有護盾時」等條件效果用這個輪詢（0.25 秒，假設）。
 */
export function every(world, hero, seconds, fn) {
  // 多人：看這位英雄還在不在 world.heroes 裡（計時器沒有焦點時 world.hero 會認錯人），fn 以他為焦點執行
  const loop = (w) => {
    if (!w.heroes.includes(hero) || !hero.alive) return;
    withHero(w, hero, () => { fn(w, hero); schedule(w, seconds, loop); });
  };
  withHero(world, hero, () => schedule(world, seconds, loop));
}

/** 迴避只剩 1 次充能時：共用的充能補充（tickCharges）只處理 2 次以上，這裡補上單次充能的回復。 */
function watchSingleCharge(world, hero) {
  if (hero.starSingleChargeWatch) return;
  hero.starSingleChargeWatch = true;
  every(world, hero, 0.05, (w, h) => {
    const mv = h.skills.movement;
    if (!mv || mv.maxCharges !== 1 || mv.charges >= 1 || !mv.rechargeAt || w.tick < mv.rechargeAt) return;
    mv.charges = 1;
    mv.rechargeAt = 0;
  });
}

/** 受到敵人傷害的掛點（星座用；不改傷害量）。fn(world, hero, hit, amount)。 */
export function onHurt(hero, fn) {
  hero.incomingMods = hero.incomingMods ?? [];
  hero.incomingMods.push((w, h, hit, amount) => {
    if (amount > 0 && hit.source?.team === "enemy") fn(w, h, hit, amount);
    return amount;
  });
}

/** 受到任何傷害的掛點（不論來源：含持續傷害、自傷、非怪物；規格 EntityEvent_OnTakeDamage）。fn(world, hero, hit, amount)。 */
export function onHurtAny(hero, fn) {
  hero.incomingMods = hero.incomingMods ?? [];
  hero.incomingMods.push((w, h, hit, amount) => {
    if (amount > 0) fn(w, h, hit, amount);
    return amount;
  });
}

/** 迴避的冷卻（剩餘充能時間）縮短：seconds 秒，或 ratio 比例。 */
export function cutDodge(world, hero, { seconds = 0, ratio = 0 } = {}) {
  const mv = hero.skills.movement;
  if (!mv?.rechargeAt) return;
  // 規格 ApplyCooldownReductionByRatio：比例＝「最大冷卻」× 比例（不是剩餘 × 比例）；本作不跨充能，最多減到這一格充好
  const left = Math.max(0, mv.rechargeAt - world.tick);
  mv.rechargeAt -= Math.min(left, (seconds > 0 ? ticks(seconds) : 0) + Math.round((mv.cooldownTotal ?? left) * ratio)); // ticks(0) 是 1：只給比例時不能多減 1 tick
}

export const hpRatio = (hero) => hero.hp / Math.max(1, hero.maxHp);
export const hasShield = (world, hero) => (hero.shields ?? []).some((s) => s.amount > 0.5 && (s.until ?? Infinity) > world.tick);

/**
 * 同 key 的一塊護盾：照 addShield 算量（護盾修正、shieldAmp、上限、得到護盾的掛點），再併進那一塊並刷新期限。回傳那一塊（被上限吃掉＝null）。
 * 英雄重建時 shields 會沿用，所以每次都用 key 找，不要留參照。
 */
export function keyedShield(world, hero, key, amount, seconds) {
  const n = hero.shields.length;
  addShield(world, hero, amount, seconds);
  if (hero.shields.length === n) return null;
  const fresh = hero.shields.pop();
  let sh = hero.shields.find((x) => x.key === key);
  if (!sh) { sh = { amount: 0, until: 0, key }; hero.shields.push(sh); }
  sh.amount += fresh.amount;
  sh.until = fresh.until;
  return sh;
}
