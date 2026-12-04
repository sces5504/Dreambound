// 批次「essences_common_rare」精華處理器（前半：常見 essence.0001–0015、稀有 0058–0072）。規格見 game_spec_pack/portable/*ESSENCE*.md。
// 每個處理器 (world, hero, skill, p, q)：skill 可能是 null（插在空技能槽），這時只套持有者部分。由 ./essences_common_rare.js 匯總。
// 「本作設計／假設」的地方都在註解標明；需要共用掛點才能完全照規格的，記在 docs/batches/essences_common_rare.md。
import { emit, schedule, ticks } from "../world.js";
import { dist } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { heal } from "../combat.js";
import { applyStatus, elementStacks } from "../statuses.js";
import { addBuff, gemTimer } from "../essences.js";
import { seatTag } from "../heroes.js";
import { cutCooldown, cutCooldownMaxRatio } from "../skills/skill_common.js";
import {
  gv, clamp01, monstersNear, roundEven, inCombat, elementOf, effLevel, enemiesNear, pick, loop, onTakeDamage, timedStat, endTimed,
  stackShield, chainDamage, essenceProjectile, ringBurst, watchGains, trackSkillWindow, skillHealFilter, current,
} from "./essences_common_rare_kit.js";

const once = (world, key) => { const s = (world.ecrOnce ??= new Set()); if (s.has(key)) return false; s.add(key); return true; };

export const HANDLERS_A = {
  /** 黯裂扣 essence.0001：失效的精華（規格停用屬性加成、不進掉落池），沒有效果。 */
  ecrInert() {},

  /** 炭燼片 essence.0002：此技能命中後短暫延遲射出炭屑；目標燃燒中改為火焰傷害（強度＝原命中 proc）。 */
  ecrCharcoal(world, hero, skill, p, q) {
    if (!skill) return;
    skill.onSkillHit.push((w, h, t, hit) => {
      const strength = hit.proc ?? 1;
      const delay = p.delayMin + nextFloat(w.rng) * (p.delayMax - p.delayMin);
      schedule(w, delay, (w2) => {
        if (!h.alive || !t.alive) return;
        essenceProjectile(w2, h, "essence.charcoal_shard", t, { speed: p.speed, onHit: (w3, target) => {
          const burning = !!target.statuses?.el_fire;
          emit(w3, "essence.proc", { kind: "ecr_charcoal", x: target.x, y: target.y });
          if (burning) chainDamage(w3, h, target, h.stats.abilityPower * gv(p.fireApRatio, q) * strength, { element: "fire", proc: p.proc * strength, tag: "ecrCharcoal" });
          else chainDamage(w3, h, target, h.stats.abilityPower * gv(p.apRatio, q), { proc: p.proc * strength, tag: "ecrCharcoal" });
        } });
      });
    });
  },

  /** 餘澤盞 essence.0005（規格 COMMON_ESSENCE_HIT_SUPPORT.md）：此技能的治療封包 ×(1+amp)；治療結算後溢補（含滿血時）的 30% 加到持有者的專屬堆疊盾（2 秒，加量時刷新）。
   *  治療歸屬「此技能」用 skillHealFilter（heal() 帶 opts.skill、reason＝行為名或施放視窗，本作近似）。假設：專屬盾在裝備期間一直算「活躍」，量 0 也可加。 */
  ecrOverflowCup(world, hero, skill, p, q) {
    if (!skill) return;
    const amp = gv(p.healAmp, q);
    const mine = skillHealFilter(skill, p.window);
    (hero.healMods ??= []).push((w, h, amount, reason, opts) => (mine(w, h, reason, opts) ? amount * (1 + amp) : amount));
    (hero.onHealResult ??= []).push((w, h, r) => {
      if (!(r.overflow > 0) || !mine(w, h, r.reason, r.opts)) return;
      stackShield(w, h, "ecrOverflowCup", r.overflow * p.shieldRatio, p.shieldDuration);
    });
  },

  /** 連枝扣 essence.0007：此技能每次治療或給盾（含滿血時的 0 量治療），受益者（單人＝自己）攻速與移速 +bonus% 2 秒；施放者＝受益者時 ×(1−selfReduction)。
   *  已有狀態只重設計時、不重設強度（規格 loveAfterRecovery）。治療／護盾歸屬「此技能」用 skillHealFilter（本作近似）。 */
  ecrTwinbough(world, hero, skill, p, q) {
    if (!skill) return;
    const v = (gv(p.bonus, q) * (1 - p.selfReduction)) / 100;
    const mine = skillHealFilter(skill, p.window);
    const keys = [["attackSpeed", `ecrTwinboughA${skill.slot}`], ["moveSpeed", `ecrTwinboughM${skill.slot}`]];
    const proc = (w, h) => {
      for (const [stat, key] of keys) {
        const cur = h.buffs.find((b) => b.key === key && b.until > w.tick);
        if (cur) cur.until = w.tick + ticks(p.duration);
        else addBuff(w, h, stat, v, p.duration, { key });
      }
      emit(w, "essence.proc", { kind: "ecr_twinbough", x: h.x, y: h.y });
    };
    (hero.onHealResult ??= []).push((w, h, r) => { if (mine(w, h, r.reason, r.opts)) proc(w, h); });
    (hero.onShielded ??= []).push((w, h) => { if (mine(w, h, undefined, null)) proc(w, h); });
  },

  /** 返鋒珠 essence.0015（規格 COMMON_ESSENCE_REACTIONS.md vengeanceOnDamage）：每次受到傷害 → 強化 5 秒（最後受傷後嚴格超過 5 秒才結束），
   *  並開始一段射擊：最多 2 發，首發立即；每發要頻率餘額 ≥1（上限 4、每秒補 4）且 9 格內有目標，否則整段結束；每發後等 0.1 秒。
   *  強化中：此技能對敵人的傷害 ×(1+amp) 並暴擊；此技能的治療 ×(1+amp)（治療暴擊本作沒有，略過）。 */
  ecrRebound(world, hero, skill, p, q) {
    const st = { tokens: p.rateMax, at: world.tick, empowerUntil: -1 };
    const dmg = (h) => (h.stats.abilityPower * gv(p.apRatio, q) + Math.max(0, h.maxHp - h.baseMaxHp) * gv(p.bonusHpRatio, q));
    const shoot = (w, h, i) => {
      if (!current(w, h) || i >= p.shootCount) return;
      st.tokens = Math.min(p.rateMax, st.tokens + ((w.tick - st.at) / 60) * p.ratePerSecond);
      st.at = w.tick;
      if (st.tokens < 1) return;
      const target = pick(w, monstersNear(w, h, h.x, h.y, p.radius));
      if (!target) return;
      st.tokens -= 1;
      emit(w, "essence.proc", { kind: "ecr_rebound", x: h.x, y: h.y, dir: Math.atan2(target.y - h.y, target.x - h.x) });
      essenceProjectile(w, h, "essence.rebound_pearl", target, { speed: p.speed, maxSpeed: p.maxSpeed, accel: p.accel, onHit: (w3, t) => chainDamage(w3, h, t, dmg(h), { proc: p.proc, tag: "ecrRebound" }) });
      schedule(w, p.shootInterval, (w2) => shoot(w2, h, i + 1));
    };
    onTakeDamage(hero, (w, h) => {
      st.empowerUntil = w.tick + ticks(p.empowerDuration);
      shoot(w, h, 0);
    });
    if (!skill) return;
    const amp = gv(p.amp, q);
    const empowered = (w) => w.tick <= st.empowerUntil;
    skill.hitMods.push((w, h, t) => (empowered(w) && t.team !== h.team ? { amp, critFlag: true } : null));
    const mine = skillHealFilter(skill);
    (hero.healMods ??= []).push((w, h, amount, reason, opts) => (empowered(w) && mine(w, h, reason, opts) ? amount * (1 + amp) : amount));
  },

  /** 黯潮鉤 essence.0058：此技能改為暗屬性；命中暗屬性 ≥3 層的目標時，有機率（品質越高越高）觸發一次攻擊效果（強度＝proc）。 */
  ecrGloamtide(world, hero, skill, p, q) {
    if (!skill) return;
    skill.convertElement = "dark";
    const chance = 1 - 1 / (1 + Math.max(q, 0) * p.chancePerQuality);
    skill.onSkillHit.push((w, h, t, hit, result) => {
      if (hit.tags?.ecrGloamtide) return;
      if (nextFloat(w.rng) > chance) return;
      if (elementStacks(t, "dark") < p.minStacks) return;
      emit(w, "essence.proc", { kind: "ecr_gloamtide", x: t.x, y: t.y });
      const strength = clamp01((hit.proc ?? 1) * p.effectPower);
      const fake = { ...hit, tags: { ...hit.tags, ecrGloamtide: true, effect: strength } };
      for (const fn of h.hooks.onAttackEffect ?? []) fn(w, h, t, { strength, type: "others", hit: fake, result });
    });
  },

  /** 遠準釘 essence.0059：此技能傷害距離 ≥4.5 格的敵人時，追加一枚投射物：原傷害 × ratio（同類型、同元素）。 */
  ecrFarpoint(world, hero, skill, p, q) {
    if (!skill) return;
    const ratio = gv(p.ratio, q);
    skill.onSkillHit.push((w, h, t, hit, result) => {
      if (!result || dist(h.x, h.y, t.x, t.y) < p.distance + t.r) return;
      const base = result.amount * ratio, type = hit.type ?? "physical", element = elementOf(h, hit), proc = clamp01((hit.proc ?? 1) * ratio);
      essenceProjectile(w, h, "essence.farpoint_pin", t, { speed: p.speed, maxSpeed: p.maxSpeed, accel: p.accel, onHit: (w2, target) => {
        emit(w2, "essence.proc", { kind: "ecr_farpoint", x: target.x, y: target.y });
        chainDamage(w2, h, target, base, { type, element, proc, tag: "ecrFarpoint" });
      } });
    });
  },

  /** 遠途籌 essence.0060：初次抵達戰鬥房時得到金幣。「同槽另一顆精華 +10 品質」在 run 層（進房時，src/run/gem_effects.js gemsOnArrive）。 */
  ecrWayfarer(world, hero, skill, p, q) {
    // 假設：「初訪」＝房間剛建立（tick 0）、有遭遇、不是被獵人佔領的再清；金幣在清房時入帳（與擊殺金幣相同）
    if (world.tick !== 0 || !["combat", "boss"].includes(world.nodeType) || world.encounter?.kind === "none" || world.encounter?.hunted) return;
    if (!once(world, `ecrWayfarer:${skill?.slot ?? "none"}`)) return;
    const gold = roundEven(gv(p.gold, q));
    schedule(world, p.delay, (w) => {
      if (!hero.alive) return;
      w.stats.goldGained = (w.stats.goldGained ?? 0) + gold;
      emit(w, "gold.gain", { x: hero.x, y: hero.y, amount: gold });
      emit(w, "essence.proc", { kind: "ecr_wayfarer", x: hero.x, y: hero.y });
    });
  },

  /** 凜隙錐 essence.0062：此技能對寒冷／緩速／定身／暈眩中的敵人傷害 +amp 並暴擊。 */
  ecrRimegap(world, hero, skill, p, q) {
    if (!skill) return;
    const amp = gv(p.amp, q);
    skill.hitMods.push((w, h, t) => {
      const s = t.statuses ?? {};
      return s.el_cold || s.slow || s.chill || s.root || s.stun ? { amp, critFlag: true } : null;
    });
  },

  /** 血契珀 essence.0063：生命降到 40% 以下時犧牲品質（最多 80、保留 10）回復最大生命；4 秒一次。
   *  犧牲是永久的：扣的品質記在 world.stats.gemQuality[uid]，清房時由 run 層扣掉（src/run/gem_effects.js applyClearGains）；
   *  房內用 world 的紀錄（依 uid）追蹤剩下的品質，中途重建英雄也不會退回。 */
  ecrBloodbond(world, hero, skill, p, q, gem = {}) {
    const store = (world.ecrBlood ??= {});
    const key = gem.uid || (skill?.slot ?? "none");
    const st = (store[key] ??= { q, readyAt: 0 });
    gemTimer(hero, () => st);
    onTakeDamage(hero, (w, h) => {
      schedule(w, 0, (w2) => {
        if (!h.alive || w2.tick < st.readyAt || h.hp / h.maxHp > p.threshold || st.q <= p.minQuality) return;
        const spent = Math.min(p.maxSacrifice, st.q - p.minQuality);
        st.q -= spent;
        if (gem.uid) { const gq = (w2.stats.gemQuality ??= {}); gq[gem.uid] = (gq[gem.uid] ?? 0) - spent; }
        heal(w2, h, h.maxHp * p.healRatio * (spent / p.maxSacrifice), "ecrBloodbond");
        st.readyAt = w2.tick + ticks(p.cooldown);
        emit(w2, "essence.proc", { kind: "ecr_bloodbond", x: h.x, y: h.y });
      });
    });
  },

  /** 懸輝錨 essence.0064：每 8 秒強化一次施放；強化施放命中的每個敵人，頭上落下 4 顆星（各 0.65 AP 光屬性）。 */
  ecrGlintfall(world, hero, skill, p, q) {
    if (!skill) return;
    const st = { readyAt: 0, armedUntil: -1, targets: new Set() };
    gemTimer(hero, () => st);
    skill.onCast.push((w) => {
      if (w.tick < st.readyAt) return;
      st.readyAt = w.tick + ticks(p.cooldown);
      st.armedUntil = w.tick + ticks(p.castWindow); // 假設：施放後 castWindow 秒內此技能的命中算「這次施放」
      st.targets = new Set();
    });
    skill.onSkillHit.push((w, h, t) => {
      if (w.tick > st.armedUntil || st.targets.has(t.id)) return;
      st.targets.add(t.id);
      for (let i = 0; i < p.stars; i++) {
        schedule(w, p.firstDelay + i * p.interval, (w2) => {
          if (!h.alive || !t.alive) return;
          emit(w2, "essence.proc", { kind: "ecr_glintfall", x: t.x, y: t.y });
          schedule(w2, p.starDelay, (w3) => chainDamage(w3, h, t, h.stats.abilityPower * gv(p.apRatio, q), { element: "light", proc: p.proc, tag: "ecrGlintfall" }));
        });
      }
    });
  },

  /** 靜準針 essence.0065：施放此技能後暴擊率 +crit，持續 5 秒；受到敵人傷害就提前結束。 */
  ecrPoise(world, hero, skill, p, q) {
    if (!skill) return;
    const key = `ecrPoise${skill.slot}`;
    skill.onCast.push((w, h) => timedStat(w, h, key, "critChance", gv(p.crit, q), p.duration, { keepAmount: true }));
    onTakeDamage(hero, (w, h, hit) => { if (hit.source && hit.source.team !== h.team) endTimed(h, key); });
  },

  /** 暮弦珠 essence.0067：施放此技能後 5 秒內，每次攻擊效果從你射出 2 枚暮片打向受擊者附近的敵人（0.15 AD 暗屬性 × 強度）。 */
  ecrDusktwine(world, hero, skill, p, q) {
    if (!skill) return;
    const st = { until: -1 };
    skill.onCast.push((w) => { st.until = w.tick + ticks(p.duration); });
    hero.hooks.onAttackEffect.push((w, h, t, { strength }) => {
      if (w.tick > st.until) return;
      // 規格：每次攻擊效果在攻擊者上開一段序列（最多 2 輪、每輪 0.125 秒、空輪也等）；每輪以受害者「當下」位置查 2.5 格。序列開始後不再看強化是否過期。
      for (let i = 0; i < p.shots; i++) {
        schedule(w, i * p.interval, (w2) => {
          if (!current(w2, h)) return;
          const target = pick(w2, monstersNear(w2, h, t.x, t.y, p.radius));
          if (!target) return;
          essenceProjectile(w2, h, "essence.dusktwine_pearl", target, { speed: p.speed, maxSpeed: p.maxSpeed, accel: p.accel, onHit: (w3, tt) => {
            emit(w3, "essence.proc", { kind: "ecr_dusktwine", x: tt.x, y: tt.y });
            chainDamage(w3, h, tt, h.stats.attackDamage * gv(p.adRatio, q) * strength, { type: "physical", element: "dark", proc: p.proc * strength, tag: "ecrDusktwine" });
          } });
        });
      }
    });
  },

  /** 開隙鏡 essence.0068：施放此技能後 5 秒內 AP +ap（10 秒一次）；終極技能另外立即返還冷卻 1−1/(1+refund)。 */
  ecrAperture(world, hero, skill, p, q) {
    if (!skill) return;
    const st = { readyAt: 0 };
    gemTimer(hero, () => st);
    skill.onCast.push((w, h) => {
      if (w.tick < st.readyAt) return;
      st.readyAt = w.tick + ticks(p.cooldown);
      emit(w, "essence.proc", { kind: "ecr_aperture", x: h.x, y: h.y });
      timedStat(w, h, `ecrAperture${skill.slot}`, "abilityPower", gv(p.ap, q), p.duration, { keepAmount: true });
      if (skill.ultimate) {
        const ratio = 1 - 1 / (1 + gv(p.refund, q));
        schedule(w, 0, (w2) => cutCooldownMaxRatio(w2, skill, ratio)); // 規格 Gem_R_Epiphany ApplyCooldownReductionByRatio：需求 × 比例（終極充能）；冷卻在施放後才開始，下一 tick 再返還
      }
    });
  },

  /** 回光槽 essence.0069：你的任何光屬性傷害讓此技能冷卻縮短 ratio×proc（終極 ×0.4）。規格「冷卻縮減也套用到同槽精華」需要共用掛點，尚未接通。 */
  ecrLightreturn(world, hero, skill, p, q) {
    if (!skill) return;
    const ratio = gv(p.ratio, q) * (skill.ultimate ? p.ultRatio : 1);
    // 觀察持有者每一段傷害（含連鎖）：用 globalHitMods 只讀、不修改
    hero.globalHitMods.push((w, h, t, hit, element) => {
      if (element !== "light" || t.team === h.team) return null;
      if (skill.cooldownUntil <= w.tick && !skill.rechargeAt) return null;
      const r = ratio * clamp01(hit.proc ?? 1); // 規格 Gem_R_Flow ApplyCooldownReductionByRatio：按配置的未縮放冷卻算
      if (skill.ultimate) cutCooldownMaxRatio(w, skill, r); // 終極技：充能需求 × 比例
      else cutCooldown(w, skill, (skill.params.cooldown ?? 0) * r);
      emit(w, "essence.proc", { kind: "ecr_lightreturn", x: h.x, y: h.y });
      return null;
    });
  },

  /** 積霜楔 essence.0070：此技能的寒冷傷害在 0.2–0.4 秒後追加：暈眩 1.5 秒＋最大生命 × ratio 的寒冷傷害（每敵 5 秒一次），每次觸發最大生命 +1（假設：只在本房間內，永久成長需要 run 層掛點）。 */
  ecrFrostledger(world, hero, skill, p, q) {
    if (!skill) return;
    const lastAt = new Map();
    skill.onSkillHit.push((w, h, t, hit) => {
      if (elementOf(h, hit) !== "cold") return;
      schedule(w, p.delayMin + nextFloat(w.rng) * (p.delayMax - p.delayMin), (w2) => {
        if (!h.alive || !t.alive) return;
        if ((lastAt.get(t.id) ?? -1e9) + ticks(p.perEnemyCooldown) > w2.tick) return;
        lastAt.set(t.id, w2.tick);
        emit(w2, "essence.proc", { kind: "ecr_frostledger", x: t.x, y: t.y });
        applyStatus(w2, t, "stun", { duration: p.stun, source: h });
        chainDamage(w2, h, t, h.maxHp * gv(p.hpRatio, q), { element: "cold", proc: 1, tag: "ecrFrostledger" });
        h.maxHp += p.gainedMaxHp; h.stats.maxHp += p.gainedMaxHp; h.hp += p.gainedMaxHp; (w2.flags.essenceEvents ??= []).push({ id: "perm", kind: "statGain", stat: "maxHp", amount: p.gainedMaxHp, ...seatTag(w2, h) }); /* 永久：run.permStats */
      });
    });
  },

  /** 霜展 essence.0071：施放此技能 0.25 秒後（衝刺中等到結束，最多 1 秒）放出向外擴散的寒冷爆發：0.8 AP 寒冷。品質越高範圍越大。 */
  ecrFrostspread(world, hero, skill, p, q) {
    if (!skill) return;
    const radius = p.radius * Math.max(0, Math.min(5, p.scaleBase + p.scalePerLevel * effLevel(q)));
    skill.onCast.push((w, h) => {
      const start = w.tick + ticks(p.delay);
      const fire = (w2) => {
        if (!h.alive) return;
        if (h.action?.kind === "dash" && w2.tick - start < ticks(p.dashWait)) { schedule(w2, 0, fire); return; }
        emit(w2, "essence.proc", { kind: "ecr_frostspread", x: h.x, y: h.y, r: radius });
        ringBurst(w2, h, h.x, h.y, radius, p.rings, p.ringGap, (w3, e) => chainDamage(w3, h, e, h.stats.abilityPower * gv(p.apRatio, q), { element: "cold", proc: p.proc, tag: "ecrFrostspread" }));
      };
      schedule(w, p.delay, fire);
    });
  },

  /** 霜鏡杯 essence.0072：戰鬥中得到護盾時回復護盾量 × ratio 的生命；此技能的治療依你裝備的寒冷技能數 +healAmpPerCold（治療歸屬用施放視窗近似）。 */
  ecrRimeglass(world, hero, skill, p, q) {
    const ratio = gv(p.healRatio, q);
    const perCold = gv(p.healAmpPerCold, q);
    const coldSkills = () => ["q", "w", "e", "r", "identity"].filter((s) => Object.values(hero.skills[s]?.params?.dmg ?? {}).some((d) => d?.element === "cold") || hero.skills[s]?.convertElement === "cold").length;
    const mine = skill ? trackSkillWindow(skill, p.window) : () => false;
    let acc = 0;
    watchGains(world, hero, (w, g) => {
      if (g.shield > 0 && inCombat(w)) {
        acc += g.shield * ratio;
        if (acc > 1) { heal(w, hero, acc, "ecrRimeglass"); acc = 0; emit(w, "essence.proc", { kind: "ecr_rimeglass", x: hero.x, y: hero.y }); }
      }
      if (g.heal > 0 && mine(w, hero)) { const n = coldSkills(); if (n > 0) heal(w, hero, g.heal * perCold * n, "ecrRimeglass"); }
    });
  },
};
