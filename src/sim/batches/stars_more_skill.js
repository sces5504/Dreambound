// 星座批次「stars_more」：彈性星（F，角色專屬、改某個技能）的處理器 starSkillMods 與它用到的「命中後／施放後」效果。
//   只在英雄裝著 skillRef 指定的技能時才會被呼叫（src/sim/stars.js applyStars）。
//   參數名不存在的技能就略過那一項（不同角色的技能參數名不同；例如 scale: { radius: 0.2 } 只改有 radius 的技能）。
// 呼叫者：src/sim/batches/stars_more.js。

import { ticks, schedule, emit, enemiesOf } from "../world.js";
import { heal, addShield, dealDamage } from "../combat.js";
import { applyStatus, applyElement, elementStacks } from "../statuses.js";
import { cutCooldown, cutCooldownMaxRatio, specDamage } from "../skills/skill_common.js"; // 星座的比例減冷卻一律「最大冷卻 × 比例」（規格 ApplyCooldownReductionByRatio）
import { grantUnstoppable } from "../skills/skill_kit.js";
import { addBuff } from "../essences.js";
import { nextFloat } from "../rng.js";
import { val, applyMods, countElementSkills, hasElementTag, every, onHurt, onHurtAny, cutDodge, hpRatio, keyedShield } from "./stars_more_kit.js";
import { isAnyBoss } from "../stars.js";
import { hasSameTravelerMemory } from "./heroes_more_common.js";

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const ACTIVE = ["q", "w", "e", "r"];

/** 星座的自傷（代價）：不算「最近受傷」、不動無敵狀態。 */
function selfHurt(w, h, base, element = null) {
  const keep = { invulnUntil: h.invulnUntil, dodgeInvuln: h.dodgeInvuln, hurtTick: h.hurtTick };
  dealDamage(w, { source: null, target: h, base, type: "true", element, procs: false, tags: { self: true } });
  Object.assign(h, keep);
}

/** 數值參數存在才改（避免 undefined → NaN）。 */
const bump = (p, key, fn) => { if (typeof p[key] === "number") p[key] = fn(p[key]); };

/**
 * 彈性星。params（都可省略）：
 *   cooldown（秒，可負）、cooldownRatio（比例，可負）、setCooldown、charges（加減充能）、chargePerLevels（每 N 技能等級 +1 充能）、refillAll（一次補滿）、resetOnDodge（true＝補滿；"spill"＝減一整個最大冷卻）、element（傷害轉元素）、
 *   dmgAdd { 傷害段名: 規格係數 }（新增一段傷害，給技能處理器的掛點用）、
 *   dmgAmp（這個技能的傷害倍率）、dmgScale { 傷害段名: 比例 }（改 params.dmg 的係數；−1＝沒有傷害）、dmgSet { 欄位: 值 }（每段傷害都設）、
 *   scale { 參數: 比例 }、add { 參數: 值 }、addPerLevel { 參數: 每級值 }、perLightSkill { 參數: 每個其他光記憶的值 }（perLightIdentity＝被動與 descTags 也算）、set { 參數: 值 }、
 *   identityScale { 參數: 比例 }（改角色被動）、singleTarget（每次施放只打第一個目標）、takenWhileCasting（施放期間受傷倍率）、
 *   mods（角色屬性，同 starMods）、hitAmp（同 starMods 的條件增傷，只算這個技能）、resetOnDodge、channelAura、packAp、
 *   onHit [{ type, ... }]、onCast [{ type, ... }]、onHurt [{ type: "cdrRatio", ratio, interval?, ultRatio?, anySource? }]、
 *   stanceDodge { charges, haste, perBoss }（架式期間迴避多充能＋迴避急速；擊敗首領永久加急速，Husk 影舞架式）、
 *   dmgField { 傷害段名: { 欄位: 值 } }（只改那一段）、flags { 名稱: 值 }（寫進 skill.params.star，給技能處理器的 opt-in 掛點讀）、
 *   skillType（"ultimate"／"normal"：改技能類型；終極技靠戰鬥充能、沒有等級急速，src/sim/ultimate_charge.js）。
 */
export function starSkillMods(world, hero, def, v, { level, skill, state = {}, extraCopy = false }, hitCondition) {
  if (!skill) return;
  const p = def.params, sp = skill.params;
  const V = (x) => val(def, level, x);
  if (p.cooldown !== undefined) bump(sp, "cooldown", (c) => Math.max(0.5, c + V(p.cooldown)));
  if (p.cooldownRatio !== undefined) bump(sp, "cooldown", (c) => Math.max(0.5, c * (1 + V(p.cooldownRatio))));
  if (p.setCooldown !== undefined && typeof sp.cooldown === "number") sp.cooldown = V(p.setCooldown);
  if (p.skillType) skill.ultimate = p.skillType === "ultimate"; // 規格 NonUltimate／ChangeToUlt 星：SkillTrigger.type
  if (p.chargePerLevels !== undefined) { // 每 N 個技能等級多 1 次充能（規格 addedCharge＝floor((等級−1)/N)；升級會重建英雄）
    const n = Math.floor(((skill.level ?? 1) - 1) / Math.max(1, V(p.chargePerLevels)));
    if (n > 0) { sp.charges = (sp.charges ?? 1) + n; skill.maxCharges = sp.charges; skill.charges = Math.min(skill.charges + n, skill.maxCharges); }
  }
  if (p.charges !== undefined) {
    const n = Math.round(V(p.charges));
    sp.charges = Math.max(1, (sp.charges ?? 1) + n);
    skill.maxCharges = sp.charges;
    skill.charges = Math.max(1, Math.min(skill.charges + Math.max(0, n), skill.maxCharges));
  }
  if (p.refillAll) skill.refillAll = true;
  if (p.element) skill.convertElement = p.element;
  for (const [k, r] of Object.entries(p.scale ?? {})) bump(sp, k, (x) => x * Math.max(0, 1 + V(r)));
  for (const [k, x] of Object.entries(p.add ?? {})) bump(sp, k, (y) => Math.max(0, y + V(x)));
  for (const [k, x] of Object.entries(p.addPerLevel ?? {})) bump(sp, k, (y) => y + V(x) * ((skill.level ?? 1) - 1));
  if (p.perLightSkill) {
    const o = p.perLightIdentity ? { identity: true } : null; // perLightIdentity：被動與 descTags 也算（規格 Q/W/E/R/Identity 的 Light 標籤）
    const self = hasElementTag(skill, "light", o) ? 1 : 0;
    const n = Math.max(0, countElementSkills(hero, "light", o) - self);
    for (const [k, x] of Object.entries(p.perLightSkill)) bump(sp, k, (y) => y + V(x) * n);
  }
  for (const [k, x] of Object.entries(p.set ?? {})) if (k in sp || typeof x !== "number") sp[k] = x;
  for (const [name, r] of Object.entries(p.dmgScale ?? {})) {
    const spec = sp.dmg?.[name];
    if (spec) for (const f of ["ad", "ap", "bonusHp", "apFull"]) bump(spec, f, (x) => x * Math.max(0, 1 + V(r)));
  }
  for (const [name, spec] of Object.entries(p.dmgAdd ?? {})) sp.dmg = { ...(sp.dmg ?? {}), [name]: { ...spec } }; // 星座新增的傷害段（例：焦土的灼場）
  for (const [f, x] of Object.entries(p.dmgSet ?? {})) for (const spec of Object.values(sp.dmg ?? {})) spec[f] = x;
  for (const [name, fields] of Object.entries(p.dmgField ?? {})) { const spec = sp.dmg?.[name]; if (spec) for (const [f, x] of Object.entries(fields)) spec[f] = V(x); }
  // 技能處理器的掛點（opt-in）：處理器讀 skill.params.star?.<名稱>，沒裝這顆星時是 undefined、行為不變。值＝true 或數值（可用 params 鍵名）
  if (p.flags) sp.star = { ...(sp.star ?? {}), ...Object.fromEntries(Object.entries(p.flags).map(([k, x]) => [k, x === true ? true : V(x)])) };
  if (p.identityScale && hero.skills.identity && !extraCopy) for (const [k, r] of Object.entries(p.identityScale)) bump(hero.skills.identity.params, k, (x) => x * (1 + V(r)));
  if (p.dmgAmp !== undefined) { const a = V(p.dmgAmp); skill.hitMods.push(() => ({ amp: a })); }
  if (p.hitAmp) { const c = p.hitAmp; skill.hitMods.push((w, h, t, hit, element) => (hitCondition(w, h, def, level, c, t, element) ? { amp: V(c.amp) } : null)); }
  if (p.singleTarget) {
    let first = null, until = -1;
    skill.hitMods.push((w, h, t) => {
      if (w.tick > until) { first = t.id; until = w.tick + ticks(0.5); }
      return t.id === first ? null : { amp: -0.99 };
    });
  }
  if (p.takenWhileCasting !== undefined) {
    const k = V(p.takenWhileCasting);
    hero.incomingMods = hero.incomingMods ?? [];
    hero.incomingMods.unshift((w, h, hit, amount) => (h.action?.slot === skill.slot && hit.source?.team === "enemy" ? amount * (1 + k) : amount));
  }
  if (p.mods && !extraCopy) applyMods(world, hero, def, level, p.mods); // extraCopy：同一個技能的第二份（角色層效果只套一次）
  if (p.resetOnDodge === "spill") hero.hooks.onDodge.push((w) => resetCooldownSpill(w, skill)); // 規格 ResetCooldown＝減一整個最大冷卻（可跨充能）
  else if (p.resetOnDodge) hero.hooks.onDodge.push((w) => { skill.cooldownUntil = w.tick; if (skill.maxCharges > 1) { skill.charges = skill.maxCharges; skill.rechargeAt = 0; } });
  if (p.channelAura) channelAura(world, hero, def, level, skill, p.channelAura);
  if (p.packAp && !extraCopy) packAp(world, hero, def, level, p.packAp);
  for (const e of p.onHurt ?? []) {
    if (e.type !== "cdrRatio") continue;
    // interval：每 interval 秒最多一次；ultRatio：技能是終極技時比例再 ×ultRatio；anySource：不論來源（預設只算怪物）
    let readyAt = 0;
    (e.anySource ? onHurtAny : onHurt)(hero, (w) => {
      if (e.interval !== undefined) { if (w.tick < readyAt) return; readyAt = w.tick + ticks(V(e.interval)); }
      cutCooldownMaxRatio(w, skill, V(e.ratio) * (skill.ultimate && e.ultRatio !== undefined ? V(e.ultRatio) : 1));
    });
  }
  if (p.stanceDodge && !extraCopy) stanceDodge(world, hero, def, level, skill, p.stanceDodge, state);
  for (const e of p.onHit ?? []) skill.onSkillHit.push(skillHitEffect(def, level, skill, e));
  const casts = (p.onCast ?? []).map((e) => castEffect(world, hero, def, level, skill, e));
  for (const fn of casts) skill.onCast.push(fn);
}

/**
 * 規格 Actor.ResetCooldown＝ApplyCooldownReductionByRatio(1)：減掉「一整個最大冷卻」，多的部分算進下一格充能（AbilityTrigger.cs 716–740）。
 * 例：開卷斬兩格都空時，回一格、下一格的進度保留。（resetOnDodge: "spill"）
 */
function resetCooldownSpill(w, skill) {
  const n = skill.cooldownTotal ?? 0;
  if (skill.ultimate || n <= 0) { cutCooldownMaxRatio(w, skill, 1); return; }
  if (skill.maxCharges > 1) {
    if (!skill.rechargeAt) return; // 充能是滿的
    let at = skill.rechargeAt - n;
    while (at <= w.tick && skill.charges < skill.maxCharges) { skill.charges++; at += n; }
    skill.rechargeAt = skill.charges < skill.maxCharges ? at : 0;
    if (skill.charges > 0 && skill.cooldownUntil > w.tick) skill.cooldownUntil = w.tick;
    return;
  }
  skill.cooldownUntil = Math.max(w.tick, skill.cooldownUntil - n);
}

/**
 * 施放期間的寒氣（Cetus BI_SelfDamageAoeCold）：每 interval 秒自傷最大生命 self×interval，並對周圍造成技能傷害 × ratio 的寒冷傷害。
 * chargeAmp：傷害再 ×(1 + 目前蓄力秒數 × 每秒放大)，跟鑄霜投放出時同一個算法（規格 aux_0005 × spawner.GetCurrentAmp）；proc：觸發係數（預設 0.5）。
 */
function channelAura(world, hero, def, level, skill, a) {
  const interval = val(def, level, a.interval);
  every(world, hero, interval, (w, h) => {
    if (h.action?.slot !== skill.slot) return;
    selfHurt(w, h, h.maxHp * val(def, level, a.self) * interval, "cold");
    const spec = skill.params.dmg?.[a.dmg];
    if (!spec) return;
    const sp = skill.params;
    const held = a.chargeAmp ? Math.min((h.action.t ?? 0) / 60 * (sp.chargeSpeed ?? 1), (sp.chargeMax ?? 0) * (sp.chargeSpeed ?? 1)) : 0;
    const base = specDamage(h, skill, spec) * val(def, level, a.ratio) * (1 + held * (sp.ampPerSecond ?? 0));
    for (const t of enemiesOf(w, h.team)) if (dist(t, h) <= val(def, level, a.radius) + t.r) dealDamage(w, { source: h, target: t, base, type: "magic", element: "cold", proc: a.proc ?? 0.5, procs: false, tags: { proc: true } });
  });
}

/** 召喚物數量門檻（Nachia SC_SummonDmgReduction）：自己的葉犬（規格 ref_00903，只算自己召喚的）有 need 隻以上時法力 +pct%；armor＝期間每隻葉犬護甲 +armor（召喚物系統讀 buffs 的 armor）。 */
function packAp(world, hero, def, level, c) {
  let undo = null;
  every(world, hero, 0.5, (w, h) => {
    const hounds = w.entities.filter((e) => e.alive && e.type === "summon" && e.kind === "leafHound" && e.ownerId === h.id);
    const on = hounds.length >= val(def, level, c.need);
    if (on && !undo) undo = applyMods(w, h, def, level, [{ stat: "abilityPower", pct: c.pct }], { permanent: false });
    else if (!on && undo) { undo(); undo = null; }
    if (on && c.armor !== undefined) for (const d of hounds) { d.buffs = (d.buffs ?? []).filter((b) => b.key !== "packArmor"); d.buffs.push({ stat: "armor", amount: val(def, level, c.armor), start: w.tick, until: w.tick + ticks(0.6), key: "packArmor" }); } // 每 0.5 秒刷新 0.6 秒：數量掉到門檻以下就自然消失
  });
}

/**
 * 影舞架式（Husk NoShockwaveFasterAttack，規格 star.0155）：架式狀態存在期間（skill.state.activeUntil，含「戰意不止」的延長）迴避多 charges 次充能、
 * 迴避冷卻 ×1/(1 + 急速/100)，急速＝haste + perBoss × 擊敗首領（含小頭目）的次數（state.bossKills 跨房保留，規格 SaveVar）。每 tick 檢查開關。
 */
function stanceDodge(world, hero, def, level, skill, c, state) {
  state.bossKills = state.bossKills ?? 0;
  hero.hooks.onKill.push((w, h, t) => { if (isAnyBoss(t)) state.bossKills++; });
  let undo = null;
  every(world, hero, 1 / 60, (w, h) => {
    const on = skill.state.activeUntil > w.tick;
    if (on && !undo) {
      const haste = val(def, level, c.haste) + val(def, level, c.perBoss) * state.bossKills;
      const ratio = 1 - 1 / (1 + haste / 100);
      undo = applyMods(w, h, def, level, [{ dodgeCharges: c.charges }, { dodgeCooldownRatio: ratio }], { permanent: false });
    } else if (!on && undo) { undo(); undo = null; }
  });
}

/** 追加傷害（爆炸）：radius 有值就打目標周圍所有敵人。 */
function echoDamage(w, h, skill, t, base, e) {
  const targets = e.radius ? enemiesOf(w, h.team).filter((x) => dist(x, t) <= e.radius + x.r) : [t];
  for (const x of targets) if (x.alive) dealDamage(w, { source: h, target: x, base, type: e.dmgType ?? "magic", element: e.element ?? null, proc: 1, procs: false, tags: { proc: true } });
  emit(w, "skill.fx", { skillId: skill.id, phase: "strike", x: t.x, y: t.y, dir: 0 });
}

/** 技能命中後的效果（skill.onSkillHit：(world, hero, target, hit, result)）。 */
function skillHitEffect(def, level, skill, e) {
  const V = (x) => val(def, level, x);
  let lastHeal = -999, lastDodgeUsed = -999;
  let group = null; // singleCdr：一次施放命中的目標
  let echoTick = -1, echoIndex = 0; // echo 的 stagger：同一 tick 命中的第幾個
  const deathTrack = new Map(); // cdrOnDeathWithin：目標 → 最後一次被這個技能打中的 tick
  let deathWatch = false;
  return (w, h, t, hit, result) => {
    const amount = result?.amount ?? 0;
    const killed = t.type !== "prop" && (!!result?.killed || t.hp <= 0); // onSkillHit 在 combat 設定 result.killed 之前執行：以生命判斷（2026-11-27 修正）
    switch (e.type) {
      case "slow": applyStatus(w, t, "slow", { duration: V(e.duration), amount: V(e.amount), source: h }); break;
      case "stun": applyStatus(w, t, "stun", { duration: V(e.duration), source: h }); break;
      case "element": applyElement(w, t, e.element, 1, h); break;
      case "randomElement": applyElement(w, t, ["fire", "cold", "light", "dark"][Math.floor(nextFloat(w.rng) * 4)], 1, h); break;
      case "echo": { // fromBase：用命中前的公式傷害（hit.base，不含暴擊與減免；規格 GetValue(dmgFactor)）；stagger：同一下打中的依序間隔
        const base = (e.fromBase ? hit.base ?? amount : amount) * V(e.ratio);
        if (w.tick !== echoTick) { echoTick = w.tick; echoIndex = 0; }
        const delay = (e.delay ?? 0.5) + (e.stagger ?? 0) * echoIndex++;
        schedule(w, delay, (ww) => { if (t.alive || e.radius) echoDamage(ww, h, skill, t, base, e); });
        break;
      }
      case "echoIfStacks": if (elementStacks(t, e.element) >= V(e.min)) echoDamage(w, h, skill, t, amount * V(e.ratio), e); break;
      case "dot": { // 之後 seconds 秒內再造成 ratio × 傷害（分 4 次）
        const total = amount * V(e.ratio), n = 4;
        for (let i = 1; i <= n; i++) schedule(w, (V(e.seconds) * i) / n, (ww) => { if (t.alive) dealDamage(ww, { source: h, target: t, base: total / n, type: e.dmgType ?? "magic", element: e.element ?? null, procs: false, tags: { dot: true, proc: true } }); });
        break;
      }
      case "afterDodgeMulti": { // 迴避後 window 秒內的施放：再刺 count 次，每次 ratio × 傷害並觸發攻擊效果
        const at = h.dodgeStartTick ?? -999;
        if (at === lastDodgeUsed || w.tick - at > ticks(V(e.window))) break;
        lastDodgeUsed = at;
        for (let i = 1; i <= Math.round(V(e.count)); i++) schedule(w, 0.08 * i, (ww) => { if (t.alive) dealDamage(ww, { source: h, target: t, base: amount * V(e.ratio), type: hit.type ?? "physical", proc: 1, tags: { effect: 1, starExtra: true } }); });
        break;
      }
      case "heal": if (!e.firstPerCast || w.tick - lastHeal > ticks(0.5)) { lastHeal = w.tick; heal(w, h, amount * V(e.ratio), "star"); } break;
      case "shield": { // nonDupAmp：Q、R 沒有裝同一個記憶時護盾 ×(1+nonDupAmp)（規格 Bismuth 心盾 nonDuplicateBonusAmp）
        const k = e.nonDupAmp !== undefined && !hasSameTravelerMemory(w, h) ? 1 + V(e.nonDupAmp) : 1;
        addShield(w, h, amount * V(e.ratio) * k, V(e.duration ?? 2.5));
        break;
      }
      case "selfDamage": selfHurt(w, h, amount * V(e.ratio), "cold"); break;
      case "gold": { h.starGoldFrac = (h.starGoldFrac ?? 0) + V(e.amount); const g = Math.floor(h.starGoldFrac + 1e-9); if (g > 0) { h.starGoldFrac -= g; w.stats.goldGained = (w.stats.goldGained ?? 0) + g; emit(w, "gold.gain", { x: t.x, y: t.y, amount: g, star: true }); } break; }
      case "cdrOnKill": if (killed) cutCooldown(w, skill, V(e.seconds)); break;
      case "cdrOnDeathWithin": { // 被這個技能打中的目標在 window 秒內死亡（不論誰殺的、怎麼死）→ 冷卻 −seconds（規格 Cetus BA_CdReductionOnKill OnVictimDeath）
        if (t.type === "prop") break;
        deathTrack.set(t, w.tick);
        if (!deathWatch) {
          deathWatch = true;
          every(w, h, 0.05, (ww) => {
            for (const [x, at] of deathTrack) {
              if (ww.tick - at > ticks(V(e.window))) { deathTrack.delete(x); continue; }
              if (!x.alive) { deathTrack.delete(x); cutCooldown(ww, skill, V(e.seconds)); }
            }
          });
        }
        break;
      }
      case "cdrRatioOnKill": if (killed) cutCooldownMaxRatio(w, skill, V(e.ratio), e.ignoreLock ? { ignoreLock: true } : undefined); break; // ignoreLock：技能存續期間鎖住的終極充能也照減（斷鏈）
      case "cdrPerHit": if (!e.part || hit.tags?.part === e.part) cutCooldownMaxRatio(w, skill, V(e.ratio)); break; // part：只算標了那一段的命中（例：爆炸）
      case "nextCastAmp": skill.state.starNextAmp = (skill.state.starNextAmp ?? 0) + V(e.amount); break; // 下一次施放的傷害加成（技能處理器在施放時讀走、歸零）
      case "singleCdr": {
        if (!group || w.tick > group.until) {
          group = { ids: new Set(), until: w.tick + ticks(0.6) };
          const g = group;
          schedule(w, 0.6, (ww) => { if (g.ids.size === 1) cutCooldownMaxRatio(ww, skill, V(e.ratio)); });
        }
        group.ids.add(t.id);
        break;
      }
      case "dodgeCdr": cutDodge(w, h, { seconds: V(e.seconds ?? 0), ratio: V(e.ratio ?? 0) }); break;
      case "armorBuff": { const undo = applyMods(w, h, def, level, [{ stat: "armor", add: t.boss ? (e.boss ?? e.amount) : e.amount }], { permanent: false }); schedule(w, V(e.duration ?? 3), () => undo()); break; }
      default: break;
    }
  };
}

/** 技能施放完成時的效果（skill.onCast：(world, hero, skill)）。 */
function castEffect(world, hero, def, level, skill, e) {
  const V = (x) => val(def, level, x);
  // 需要事先掛的追蹤：最近受到的傷害（healRecent）
  const recent = [];
  if (e.type === "healRecent") (e.anySource ? onHurtAny : onHurt)(hero, (w, h, hit, amount) => { recent.push({ tick: w.tick, amount }); while (recent.length && w.tick - recent[0].tick > ticks(10)) recent.shift(); });
  if (e.type === "parryBonus") every(world, hero, 1 / 60, decayParryShield); // 返勢的護盾逐 tick 衰減（建英雄時就掛，換配裝後照樣衰減）
  return (w, h) => {
    switch (e.type) {
      case "healMissing": heal(w, h, (h.maxHp - h.hp) * V(e.ratio), "star"); break;
      case "healMissingHot": { // 已損生命 × ratio（施放當下算一次），分 count 次、每 interval 秒回一次（第一次立刻；規格 star.0214）
        const n = Math.max(1, Math.round(V(e.count))), each = ((h.maxHp - h.hp) * V(e.ratio)) / n;
        heal(w, h, each, "star");
        for (let i = 1; i < n; i++) schedule(w, V(e.interval) * i, (ww) => { if (h.alive) heal(ww, h, each, "star"); });
        break;
      }
      case "healMissingBelow": if (hpRatio(h) < V(e.threshold)) heal(w, h, (h.maxHp - h.hp) * V(e.ratio), "star"); break;
      case "healMax": heal(w, h, h.maxHp * V(e.ratio), "star"); break;
      case "shieldMax": addShield(w, h, h.maxHp * V(e.ratio), V(e.duration ?? 2)); break;
      case "unstoppable": grantUnstoppable(w, h, V(e.duration)); break;
      case "removeDelusion": if (h.statuses.delusional) { delete h.statuses.delusional; emit(w, "status", { targetId: h.id, status: "delusional", on: false }); } break; // 幻膚・迷惘（src/sim/mirage_skin.js）
      case "invuln": h.invulnUntil = Math.max(h.invulnUntil, w.tick + ticks(V(e.duration))); h.dodgeInvuln = false; break;
      case "buff": { const undo = applyMods(w, h, def, level, e.mods, { permanent: false }); schedule(w, V(e.duration), () => undo()); break; }
      case "moveBuff": addBuff(w, h, "moveSpeed", V(e.amount) / 100, V(e.duration)); break;
      case "resetDodge": { const mv = h.skills.movement; if (mv) { mv.charges = mv.maxCharges; mv.rechargeAt = 0; } break; }
      case "cutAll": for (const s of ACTIVE) if (h.skills[s] && h.skills[s] !== skill) cutCooldownMaxRatio(w, h.skills[s], V(e.ratio)); break;
      case "afterStealthBuff": { // 霧隱結束後：攻擊速度 + 霧隱的移動速度加成（%）
        const amount = (skill.params.speed ?? 20) / 100;
        schedule(w, skill.params.stealth ?? 3, (ww) => { const undo = applyMods(ww, h, def, level, [{ stat: "attackSpeed", add: amount }], { permanent: false }); schedule(ww, V(e.duration), () => undo()); });
        break;
      }
      case "healRecent": { // 回復最近 seconds 秒受到的傷害，分 over 秒（每 0.25 秒一次）
        // immediate：第一次馬上回復；clear：用過就清空紀錄；whileStealth：潛行（霧遁）提早結束就停止（規格 Husk RecentDamageHoTWhileStealth）
        const since = w.tick - ticks(V(e.seconds));
        const total = recent.filter((r) => r.tick >= since).reduce((s, r) => s + r.amount, 0);
        if (e.clear) recent.length = 0;
        const n = Math.max(1, Math.round(V(e.over) / 0.25));
        const tickHeal = (ww) => { if (e.whileStealth && !(skill.state.stealthUntil > ww.tick)) return; heal(ww, h, total / n, "star"); };
        if (total > 0) for (let i = e.immediate ? 0 : 1; i <= (e.immediate ? n - 1 : n); i++) { if (i === 0) tickHeal(w); else schedule(w, 0.25 * i, tickHeal); }
        break;
      }
      case "blessGuard": { // 祝福期間的致命保護：改為回復 ratio × 最大生命
        const until = w.tick + ticks(V(e.duration)), prev = h.onFatal;
        h.onFatal = (ww, hh) => {
          if (ww.tick <= until && !hh.starBlessUsed) { hh.starBlessUsed = true; schedule(ww, 0.01, () => heal(ww, hh, hh.maxHp * V(e.ratio), "star")); return true; }
          return prev ? prev(ww, hh) : false;
        };
        break;
      }
      case "parryBonus": { // 迎刃反擊成功（規格 Parry_End：真的反擊才算；持續傷害只擋不反擊，不算）
        const g = h.guard;
        if (!g?.onBlock) break;
        const orig = g.onBlock;
        g.onBlock = (ww, hh, hit) => {
          const before = g.succeeded;
          orig(ww, hh, hit);
          if (before || !g.succeeded) return;
          parryReward(ww, hh, skill, hit, { ratio: V(e.ratio), seconds: V(e.duration) + V(e.perLevel) * ((skill.level ?? 1) - 1), critTime: V(e.critTime ?? 10) });
        };
        break;
      }
      case "selfDamage": selfHurt(w, h, h.maxHp * V(e.ratio)); break;
      default: break;
    }
  };
}

/**
 * 返勢（規格 star.0212）的獎勵：被擋傷害 > 1 時，得到被擋傷害 × ratio 的護盾，seconds 秒內線性衰減（已有就加上去並重新計時）；
 * 不論擋多少，下一次普攻必定暴擊（critTime 秒內有效；還沒用掉時不重給、不刷新，規格 UsePrevious）。
 * 假設：被擋傷害用這一下的原始傷害（hit.base，護甲前）。
 */
function parryReward(w, h, skill, hit, { ratio, seconds, critTime }) {
  const blocked = hit?.base ?? 0;
  if (blocked > 1) {
    const sh = keyedShield(w, h, "starParryShield", blocked * ratio, seconds);
    if (sh) sh.decayPerTick = sh.amount / Math.max(1, ticks(seconds));
  }
  const st = skill.state, pending = st.starParryCrit;
  if (pending && h.forcedCrits >= pending.left) return; // 上一次的必定暴擊還沒用掉
  h.forcedCrits = Math.max(h.forcedCrits ?? 0, 1);
  const mark = (st.starParryCrit = { left: h.forcedCrits });
  schedule(w, critTime, (ww) => {
    if (st.starParryCrit !== mark) return;
    st.starParryCrit = null;
    const cur = ww.heroes.find((x) => x.id === h.id) ?? h; // 換過配裝：英雄是新的物件
    if (cur.forcedCrits >= mark.left) cur.forcedCrits--; // 過期還沒用掉：收回
  });
}

/** 返勢護盾的衰減：每 tick 減掉 decayPerTick，見底就移除。 */
function decayParryShield(w, h) {
  const i = (h.shields ?? []).findIndex((x) => x.key === "starParryShield" && x.decayPerTick);
  if (i < 0) return;
  const sh = h.shields[i];
  sh.amount -= sh.decayPerTick;
  if (sh.amount <= 0.5) h.shields.splice(i, 1);
}
