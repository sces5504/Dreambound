// 精華處理器：建英雄時，依「技能槽 → 插槽裡的精華」把效果掛到該技能（skill.hitMods／onCast／onSkillHit／haste）
// 或角色（hero.globalHitMods／hooks／buffs）。規格見 docs/spec/SKILLS_ESSENCES.md。
// value(p, quality)：GemDefault 成長＝基礎 × (1 + 0.00999999·m·max(品質,1))。
// skill 可能是 null（插槽在空的技能槽）：這時只套「持有者」部分。
import { BATCH_ESSENCE_HANDLERS } from "./batches/index.js";
import { handlerTable } from "./handler_table.js";

import { emit, enemiesOf, schedule, ticks } from "./world.js";
import { dist, dist2 } from "./geometry.js";
import { nextFloat, int } from "./rng.js";
import { dealDamage, heal } from "./combat.js";
import { applyStatus } from "./statuses.js";
import { spawnArea } from "./areas.js";
import { spawnProjectile } from "./projectiles.js";
import { cutCooldown } from "./skills/skill_common.js";
import { showGemStacks } from "./gem_stacks.js"; // 精華層數給 HUD 看

export const gemValue = (p, quality) => (typeof p === "number" ? p : p.base * (1 + 0.00999999 * p.m * Math.max(quality, 1)));
const roundEven = (x) => { const f = Math.floor(x), d = x - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : f % 2 === 0 ? f : f + 1; };
/** Unity AnimationCurve（非加權 Hermite）求值：keys＝[{ time, value, inSlope, outSlope }]，超出範圍夾在端點（回鋒鉚段間隔）。 */
export function hermiteCurve(keys, x) {
  if (x <= keys[0].time) return keys[0].value;
  const last = keys[keys.length - 1];
  if (x >= last.time) return last.value;
  let i = 0;
  while (x > keys[i + 1].time) i++;
  const a = keys[i], b = keys[i + 1], dx = b.time - a.time, t = (x - a.time) / dx;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a.value + (t3 - 2 * t2 + t) * dx * a.outSlope + (-2 * t3 + 3 * t2) * b.value + (t3 - t2) * dx * b.inSlope;
}
const inCombat = (world) => world.entities.some((e) => e.alive && e.type === "enemy" && !e.spawning);
const isAttackEffect = (hit) => (hit.tags?.basic ? 1 : hit.tags?.effect ?? 0);

/** 角色暫時加成（攻速、移速），由 hero.js 的 currentMoveSpeed／currentAttackSpeed 讀取。 */
/**
 * 精華的冷卻計時登錄（規格「減少所有精粹的冷卻」：Yubar 星座「靜心」）。get＝回傳 { readyAt } 的函式（延遲建立的狀態也能登錄）。
 * 用 WeakMap 依英雄記：不放在英雄身上，多人同步不會複製到它；重建英雄＝新的清單。
 */
const GEM_TIMERS = new WeakMap();
export function gemTimer(hero, get) {
  let list = GEM_TIMERS.get(hero);
  if (!list) GEM_TIMERS.set(hero, (list = []));
  list.push(get);
}
/** 這位英雄所有精華的冷卻減 seconds 秒（還在冷卻中的才減）。 */
export function cutGemCooldowns(world, hero, seconds) {
  const n = ticks(seconds);
  for (const get of GEM_TIMERS.get(hero) ?? []) {
    const st = get();
    if (st && st.readyAt > world.tick) st.readyAt = Math.max(world.tick, st.readyAt - n);
  }
}

export function addBuff(world, hero, stat, amount, seconds, { decay = false, key = null } = {}) {
  if (key) hero.buffs = hero.buffs.filter((b) => b.key !== key);
  hero.buffs.push({ stat, amount, start: world.tick, until: world.tick + ticks(seconds), decay, key });
}

const BASE_ESSENCE_HANDLERS = {
  nearAmp(world, hero, skill, p, q) {
    if (!skill) return;
    const v = gemValue(p.amp, q);
    skill.hitMods.push((w, h, t) => (dist(h.x, h.y, t.x, t.y) <= p.distance + t.r ? { amp: v, critFlag: true } : null));
  },

  skillHaste(world, hero, skill, p, q) {
    if (skill) skill.haste += gemValue(p.haste, q);
  },

  highHpAmp(world, hero, skill, p, q) {
    if (!skill) return;
    const v = gemValue(p.amp, q);
    skill.hitMods.push((w, h, t) => (t.hp / t.maxHp >= p.threshold ? { amp: v, critFlag: true } : null));
  },

  lowHpAmp(world, hero, skill, p, q) {
    if (!skill) return;
    const v = gemValue(p.v, q);
    skill.hitMods.push((w, h, t) => {
      const s = Math.max(0, Math.min(1, 1 - (t.hp / t.maxHp - 0.2) / 0.8));
      return s > 0 ? { amp: s * v, critFlag: s > p.critAbove } : null;
    });
  },

  castRegen(world, hero, skill, p, q) {
    if (!skill) return;
    const per = gemValue(p.perTick, q);
    // 規格 Gem_C_Regeneration／Se_Gem_Regeneration：戰鬥中施放完成 → 先銷毀舊狀態再重建（不疊兩份）；
    // 14 跳，距上次治療「嚴格大於」0.357 秒才跳一次（60Hz 下＝每 22 tick）。狀態掛在英雄上（換裝重建後舊序列自動作廢）。
    const gap = Math.floor(p.interval * 60) + 1;
    skill.onCast.push((w, h) => {
      if (!inCombat(w)) return;
      const token = (h.sproutRegen = { left: p.ticks });
      const tickOnce = (w2) => {
        const cur = w2.hero;
        if (!cur?.alive || cur.sproutRegen !== token || token.left <= 0) return;
        token.left--;
        heal(w2, cur, per, "regen");
        if (token.left > 0) schedule(w2, gap / 60, tickOnce);
      };
      schedule(w, gap / 60, tickOnce);
    });
  },

  echoSplit(world, hero, skill, p, q) {
    if (!skill) return;
    const ratio = gemValue(p.adRatio, q);
    // 規格 Gem_C_Responsibility：施放完成時（就緒才觸發）立刻開始 8 秒冷卻、記錄這次施放命中的目標（首次命中順序、不重複），
    // 1.2 秒後移除已死目標；沒有目標就重設冷卻，否則 2 AD×成長 平分給各目標，逐一派送、每次後等 0.25/人數 秒。
    // 冷卻記在 skill.state（換裝重建保留、換房重置）。假設：本作沒有「施放實例」，以施放後 1.2 秒內此技能槽的命中代表該次施放的命中。
    const st = (skill.state.echoRivet ??= {});
    gemTimer(hero, () => skill.state.echoRivet);
    let c = null;
    skill.onCast.push((w, h) => {
      if (w.tick < (st.readyAt ?? 0)) return;
      st.readyAt = w.tick + ticks(p.cooldown);
      const mine = (c = { ids: [], until: w.tick + ticks(p.delay) });
      emit(w, "essence.proc", { kind: "echo", x: h.x, y: h.y });
      schedule(w, p.delay, (w2) => {
        const cur = w2.hero;
        if (c === mine) c = null;
        const alive = mine.ids.map((id) => w2.entities.find((e) => e.id === id && e.alive)).filter(Boolean);
        if (!alive.length) { st.readyAt = 0; return; }
        const each = (cur.stats.attackDamage * ratio) / alive.length;
        const fire = (w3, i) => {
          dealDamage(w3, { source: cur, target: alive[i], base: each, type: "physical", tags: { proc: true, skill: "echoRivet" }, procs: false });
          if (i + 1 < alive.length) schedule(w3, 0.25 / alive.length, (w4) => fire(w4, i + 1));
        };
        fire(w2, 0);
      });
    });
    skill.onSkillHit.push((w, h, t, hit) => {
      if (!c || w.tick > c.until || hit.tags?.skill === "echoRivet" || t.team === h.team) return;
      if (!c.ids.includes(t.id)) c.ids.push(t.id);
    });
  },

  armedAmp(world, hero, skill, p, q) {
    if (!skill) return;
    const st = { readyAt: 0, armedUntil: 0, element: null };
    gemTimer(hero, () => st);
    skill.onCast.push((w) => { if (w.tick >= st.readyAt) { st.readyAt = w.tick + ticks(p.cooldown); st.armedUntil = w.tick + ticks(1); emit(w, "essence.proc", { kind: "prism", x: hero.x, y: hero.y }); } });
    skill.hitMods.push((w, h, t, hit, element) => (w.tick <= st.armedUntil ? { amp: gemValue(element === "light" ? p.light : p.other, q), critFlag: true } : null));
  },

  armedFlat(world, hero, skill, p, q) {
    if (!skill) return;
    const st = { readyAt: 0, armedUntil: 0, hitIds: [] };
    gemTimer(hero, () => st);
    skill.onCast.push((w) => { if (w.tick >= st.readyAt) { st.readyAt = w.tick + ticks(p.cooldown); st.armedUntil = w.tick + ticks(1); st.hitIds = []; } });
    skill.hitMods.push((w, h, t) => {
      if (w.tick > st.armedUntil || st.hitIds.includes(t.id)) return null;
      st.hitIds.push(t.id);
      return { flat: h.stats.abilityPower * gemValue(p.apRatio, q), critFlag: true };
    });
  },

  voidBurst(world, hero, skill, p, q) {
    if (!skill) return;
    const ratio = gemValue(p.adRatio, q);
    skill.onCast.push((w, h) => { h.skills.basic.cooldownUntil = 0; h.voidEmpowerUntil = w.tick + ticks(p.window); });
    // 規格 Gem_C_Void／Ai_Gem_C_Void_Explosion：4 秒內下一次攻擊效果（略過普攻次命中 basicSub 與本精華自己的反應鏈）
    // 在受害者位置爆裂：半徑 2 內 0.75 AD 暗元素，事件強度同時縮放傷害與觸發係數。
    hero.hooks.onAttackEffect.push((w, h, t, info) => {
      if (!(h.voidEmpowerUntil > w.tick) || info.type === "basicSub" || info.hit.tags?.skill === "duskCore") return;
      h.voidEmpowerUntil = 0;
      const x = t.x, y = t.y;
      emit(w, "essence.proc", { kind: "void", x, y });
      for (const e of enemiesOf(w, h.team)) {
        if (dist(e.x, e.y, x, y) > p.radius + e.r) continue;
        dealDamage(w, { source: h, target: e, base: h.stats.attackDamage * ratio * info.strength, type: "physical", element: "dark", proc: info.strength, tags: { proc: true, skill: "duskCore" }, procs: false, origin: { x, y } });
      }
    });
  },

  castAttackSpeed(world, hero, skill, p, q) {
    if (!skill) return;
    const v = gemValue(p.haste, q) / 100;
    skill.onCast.push((w, h) => {
      addBuff(w, h, "attackSpeed", v, p.duration, { key: `gale${skill.slot}` });
      emit(w, "essence.proc", { kind: "gale", x: h.x, y: h.y }); // 只給畫面用（使用者指示 2026-12-03：持續型增益期間身上要有特效）
    });
  },

  castSpeed(world, hero, skill, p, q) {
    if (!skill) return;
    const v = gemValue(p.speed, q) / 100;
    // 規格 Gem_C_Quicksilver：施放完成，或此技能造成火焰傷害（含燼脈砂轉成的火）時：有狀態就重設時間（沿用原強度），沒有才建立。
    const key = `tide${skill.slot}`;
    const refresh = (w, h) => {
      const b = h.buffs.find((x) => x.key === key && x.until > w.tick);
      if (b) { b.start = w.tick; b.until = w.tick + ticks(p.duration); }
      else { addBuff(w, h, "moveSpeed", v, p.duration, { decay: true, key }); emit(w, "essence.proc", { kind: "tide", x: h.x, y: h.y }); } // 事件只在建立時發（刷新不發），只給畫面用（使用者指示 2026-12-03：持續型增益期間身上要有特效）
    };
    skill.onCast.push(refresh);
    skill.onSkillHit.push((w, h, t, hit) => { if ((skill.convertElement ?? hit.element) === "fire") refresh(w, h); });
  },

  fireConvert(world, hero, skill, p, q) {
    hero.fireAmp = (hero.fireAmp ?? 0) + gemValue(p.fireAmp, q);
    if (!skill) return;
    skill.convertElement = "fire";
    const v = gemValue(p.amp, q);
    skill.hitMods.push(() => ({ amp: v }));
  },

  castArrows(world, hero, skill, p, q) {
    if (!skill) return;
    const ratio = gemValue(p.apRatio, q);
    skill.onCast.push((w, h) => {
      for (let i = 0; i < p.count; i++) {
        schedule(w, p.delay + i * p.gap, (w2) => {
          const pool = enemiesOf(w2, h.team).filter((e) => dist2(e.x, e.y, h.x, h.y) <= p.range * p.range);
          if (!pool.length || !h.alive) return;
          const target = pool[int(w2.rng, pool.length)];
          // 規格 Ai_Gem_C_Sharp_Arrow：Target 模式（只打選中的目標、途中不碰別人、不被地形擋）、速率固定 15、0.45 AP、觸發係數 0.5
          spawnProjectile(w2, {
            source: h, team: h.team, x: h.x, y: h.y, dir: Math.atan2(target.y - h.y, target.x - h.x), speed: p.speed,
            r: 0.25, maxDist: 16, passWalls: true, homingId: target.id, turnRate: 10, style: "blade",
            onHitRaw: (w3, victim) => {
              if (victim.id !== target.id) return false;
              const src = w3.hero ?? h;
              dealDamage(w3, { source: src, target: victim, base: src.stats.abilityPower * ratio, type: "magic", proc: p.proc, tags: { proc: true, skill: "stringPlume" }, procs: false, origin: { x: src.x, y: src.y } });
              return true;
            },
          });
        });
      }
    });
  },

  skillSlow(world, hero, skill, p, q) {
    if (!skill) return;
    const v = gemValue(p.v, q);
    skill.onSkillHit.push((w, h, t) => { if (!t.unstoppable) applyStatus(w, t, "slow", { duration: p.duration, amount: 1 - 1 / (1 + v), source: h }); });
  },

  bladeFollowup(world, hero, skill, p, q) {
    if (!skill) return;
    const count = roundEven(gemValue(p.count, q));
    const ratio = gemValue(p.adRatio, q);
    const interval = hermiteCurve(p.intervalCurve, count); // 規格：段間隔＝intervalCurve.Evaluate(段數)
    const lastAt = new Map();
    skill.onSkillHit.push((w, h, t, hit) => {
      if (hit.tags?.skill === "returnRivet") return;
      if ((lastAt.get(t.id) ?? -1e9) + ticks(p.perEnemyCooldown) > w.tick) return;
      lastAt.set(t.id, w.tick);
      for (let i = 0; i < count; i++) {
        schedule(w, p.delay + i * interval, (w2) => {
          if (!t.alive) return;
          emit(w2, "essence.proc", { kind: "blade", x: t.x, y: t.y, dir: nextFloat(w2.rng) * Math.PI * 2 });
          dealDamage(w2, { source: h, target: t, base: h.stats.attackDamage * ratio, type: "physical", tags: { proc: true, skill: "returnRivet" }, procs: false, proc: p.proc });
        });
      }
    });
  },

  attackCooldownCut(world, hero, skill, p, q) {
    if (!skill) return;
    const v = gemValue(p.seconds, q);
    // 規格 Gem_R_Momentum：任何攻擊效果事件（無主／次命中、反應鏈或敵我篩選）→ 所在技能減冷卻 成長後 0.2 秒 × 事件強度
    hero.hooks.onAttackEffect.push((w, h, t, info) => cutCooldown(w, skill, v * info.strength));
  },

  critCrucible(world, hero, skill, p, q, gem) {
    hero.stats.critChance += p.critChance;
    if (!skill) return;
    const a = gemValue(p.perStack, q), max = gemValue(p.max, q);
    const st = { stacks: 0, spentAmp: 0, until: 0 };
    showGemStacks(hero, gem, 0);
    hero.hooks.onCrit.push((w, h, t, hit) => { if (hit.tags?.basic) { st.stacks = Math.min(Math.round(max / a), st.stacks + 1); showGemStacks(h, gem, st.stacks); } });
    skill.onCast.push((w) => { if (st.stacks > 0) { st.spentAmp = Math.min(st.stacks * a, max); st.until = w.tick + ticks(1); st.stacks = 0; showGemStacks(hero, gem, 0); } });
    skill.hitMods.push((w) => (w.tick <= st.until && st.spentAmp > 0 ? { amp: st.spentAmp, critFlag: true } : null));
    hero.crucibleState = st;
  },

  castAura(world, hero, skill, p, q) {
    if (!skill) return;
    const apR = gemValue(p.apRatio, q), hpR = gemValue(p.bonusHpRatio, q);
    skill.onCast.push((w, h) => {
      h.auraUntil = w.tick + ticks(p.duration);
      emit(w, "essence.proc", { kind: "aura", x: h.x, y: h.y, seconds: p.duration, r: p.radius }); // r：畫面的光環大小
      const n = Math.round(p.duration / p.interval);
      for (let i = 1; i <= n; i++) {
        schedule(w, p.interval * i, (w2) => {
          if (!h.alive) return;
          const hurt = w2.tick - h.hurtTick <= ticks(p.hurtWindow);
          const base = (apR * h.stats.abilityPower + hpR * Math.max(0, h.maxHp - h.baseMaxHp)) * (hurt ? 1 + p.hurtBonus : 1);
          for (const e of enemiesOf(w2, h.team)) if (dist(e.x, e.y, h.x, h.y) <= p.radius + e.r) dealDamage(w2, { source: h, target: e, base, type: "magic", forceCrit: false, tags: { proc: true, skill: "thornHalo" }, procs: false, amp: 0 });
        });
      }
    });
  },

  speedAmp(world, hero, skill, p, q) {
    hero.permanentMoveBonus = (hero.permanentMoveBonus ?? 0) + p.speed;
    if (!skill) return;
    const v = gemValue(p.v, q);
    skill.hitMods.push((w, h) => {
      const mult = h.currentMoveMultiplier?.(w) ?? 1;
      return mult > 1 ? { amp: (mult - 1) * v } : null;
    });
  },

  basicChain(world, hero, skill, p, q) {
    const ratio = gemValue(p.adRatio, q);
    // 規格：第四次普攻「準備時」（共用第四擊進度 combo index 3）在該次普攻登錄回呼，該次普攻主目標（basicMain）的攻擊效果觸發電弧。
    let armed = false;
    hero.hooks.onBasic.push((w, h, info) => {
      armed = info.index === p.every - 1 && !info.extra;
    });
    hero.hooks.onAttackEffect.push((w, h, t, info) => {
      if (!armed || info.type !== "basicMain") return;
      armed = false;
      // 規格 Gem_R_Shock／Ai_Gem_R_Shock_Lightning：總命中 2＋floor((暴擊率+0.1)/0.2)；每段先傷害（首段 proc 1、其餘 0.5），
      // 等 0.05 秒、當前目標已命中次數 +1，再在半徑 6 內取「−1000×已命中次數＋距離²」最高者（可回打同一目標），飛行速度 140。
      const hits = 2 + Math.floor((h.stats.critChance + 0.1) / 0.2);
      const counts = new Map();
      const segment = (w2, target, n, from) => {
        if (target.alive) dealDamage(w2, { source: h, target, base: h.stats.attackDamage * ratio, type: "magic", element: "light", tags: { proc: true, skill: "arcClasp" }, procs: false, proc: n === 0 ? p.firstProc : p.chainProc });
        emit(w2, "chain", { points: [from, { x: target.x, y: target.y }] });
        if (n >= hits - 1) return;
        schedule(w2, p.gap, (w3) => {
          counts.set(target.id, (counts.get(target.id) ?? 0) + 1);
          const at = { x: target.x, y: target.y };
          let next = null, best = -Infinity;
          for (const c of enemiesOf(w3, h.team)) {
            if (dist(at.x, at.y, c.x, c.y) > p.jumpRange + c.r) continue;
            const score = -1000 * (counts.get(c.id) ?? 0) + dist2(at.x, at.y, c.x, c.y);
            if (score > best) { best = score; next = c; }
          }
          if (!next) return;
          schedule(w3, dist(at.x, at.y, next.x, next.y) / p.speed, (w4) => segment(w4, next, n + 1, at));
        });
      };
      segment(w, t, 0, { x: h.x, y: h.y });
    });
  },
};

/**
 * 依配裝把精華套到英雄身上。equipment.gems = { q:[gem|null ×3], w, e, r }，gem = { uid, id, quality, ...額外欄位 }。
 * 處理器的第 6 個參數 gem：{ uid, id, quality, slot, index, state, entry }。
 *   state＝這顆精華跨房保留的狀態（依 uid，存在 hero.gemState；session syncPersist 寫回 run.gemState，下次建英雄由 gemState 帶回）。
 *     處理器只放「整數／簡單值」，每次用時從 gem.state 讀（rebuildHero 會換新物件，但內容相同）。
 *   entry＝run 裡這顆精華的資料（唯讀：sellGold、statPct 之類的額外欄位）。
 * gemState：run.gemState（可以是 null）。
 */
export function applyEssences(world, hero, equipment, gemState = null) {
  hero.gemState = hero.gemState ?? {};
  for (const [slot, gems] of Object.entries(equipment?.gems ?? {})) {
    gems.forEach((entry, index) => {
      if (!entry) return;
      const def = world.content.get(entry.id);
      const handler = ESSENCE_HANDLERS[def.behavior];
      if (!handler) throw new Error(`精華 ${def.id} 的處理器 ${def.behavior} 不存在`);
      const state = entry.uid ? (hero.gemState[entry.uid] ??= structuredClone(gemState?.[entry.uid] ?? {})) : {};
      handler(world, hero, hero.skills[slot] ?? null, def.params, entry.quality, { uid: entry.uid ?? 0, id: entry.id, quality: entry.quality, slot, index, state, entry });
    });
  }
}

/** 引路針的詛咒「惶惶」（規格 Se_Curse_GuidingCompass_CripplingAnxiety；存在 run.curses，由 src/run/gem_effects.js 加上與解除）。 */
export const ANXIETY = "crippling_anxiety";
/**
 * 精華造成的最大生命倍率（sim/hero.js 建英雄與 run.js heroMaxHp 共用，兩邊一致）：
 * 詛咒「惶惶」×(1−25%)、精華資料 hpPct（金屬晶：補回「金屬晶」星座的扣血）。沒有這些時＝1。
 */
export function gemMaxHpMultiplier(content, equipment, curses) {
  let k = 1;
  if ((curses ?? []).some((c) => c.id === ANXIETY) && content.has("essence.guiding_needle")) k *= 1 - content.get("essence.guiding_needle").params.anxiety;
  for (const gems of Object.values(equipment?.gems ?? {})) for (const g of gems) if (g?.hpPct) k *= 1 + g.hpPct / 100;
  return k;
}

/** 總表：本體＋批次內容的處理器（查找時合併，見 handler_table.js）。 */
export const ESSENCE_HANDLERS = handlerTable(BASE_ESSENCE_HANDLERS, () => BATCH_ESSENCE_HANDLERS);
