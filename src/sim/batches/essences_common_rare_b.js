// 批次「essences_common_rare」精華處理器（後半：稀有 essence.0073–0100）。規格見 game_spec_pack/portable/RARE_ESSENCE_*.md。
// 每個處理器 (world, hero, skill, p, q)：skill 可能是 null（插在空技能槽），這時只套持有者部分。由 ./essences_common_rare.js 匯總。
import { emit, schedule, ticks } from "../world.js";
import { nextFloat } from "../rng.js";
import { heal } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { addBuff, gemTimer } from "../essences.js";
import { showGemStacks } from "../gem_stacks.js"; // 精華層數給 HUD 看（使用者 2026-12-04）
import {
  gv, clamp01, monstersNear, roundEven, randomRound, inCombat, elementOf, effLevel, enemiesNear, pick, loop, onTakeDamage, timedStat,
  stackShield, chainDamage, essenceProjectile, ringBurst,
} from "./essences_common_rare_kit.js";

export const HANDLERS_B = {
  /** 飲鋒枝 essence.0073：施放此技能後 5 秒內攻擊力 +adPct%，每次攻擊效果回復 heal × 強度 生命。 */
  ecrEdgewell(world, hero, skill, p, q) {
    if (!skill) return;
    const key = `ecrEdgewell${skill.slot}`;
    const st = { until: -1 };
    skill.onCast.push((w, h) => {
      const cur = h.ecrTimed?.[key];
      const baseAd = h.stats.attackDamage - (cur && !cur.ended ? cur.amount : 0);
      timedStat(w, h, key, "attackDamage", (baseAd * gv(p.adPct, q)) / 100, p.duration);
      st.until = w.tick + ticks(p.duration);
      emit(w, "essence.proc", { kind: "ecr_edgewell", x: h.x, y: h.y });
    });
    hero.hooks.onAttackEffect.push((w, h, t, { strength }) => { if (w.tick <= st.until) heal(w, h, gv(p.heal, q) * strength, "ecrEdgewell"); });
  },

  /** 熔印砣 essence.0074：每 4 秒強化一次施放；強化施放第一次造成火焰傷害時，在目標腳下留下熔岩（最多 5 處）：每 0.33 秒 0.2 AP 火焰，踩到的敵人 1 秒內受到的火焰傷害 +30% 並暴擊。 */
  ecrMeltmark(world, hero, skill, p, q) {
    if (!skill) return;
    const st = { readyAt: 0, armedUntil: -1, used: true, pools: [] };
    gemTimer(hero, () => st);
    skill.onCast.push((w) => {
      if (w.tick < st.readyAt) return;
      st.readyAt = w.tick + ticks(p.cooldown);
      st.armedUntil = w.tick + ticks(p.castWindow); // 假設：施放後 castWindow 秒內此技能的命中算「這次施放」
      st.used = false;
    });
    skill.onSkillHit.push((w, h, t, hit) => {
      if (st.used || w.tick > st.armedUntil || elementOf(h, hit) !== "fire") return;
      st.used = true;
      st.pools = st.pools.filter((x) => !x.dead);
      if (st.pools.length >= p.maxPools) st.pools.shift().dead = true;
      const pool = { x: t.x, y: t.y, dead: false };
      st.pools.push(pool);
      emit(w, "essence.proc", { kind: "ecr_meltmark", x: pool.x, y: pool.y, r: p.radius, seconds: p.ticks * p.interval });
      for (let i = 0; i < p.ticks; i++) {
        schedule(w, i * p.interval, (w2) => {
          if (pool.dead || !h.alive) return;
          if (i === p.ticks - 1) pool.dead = true;
          for (const e of enemiesNear(w2, h, pool.x, pool.y, p.radius)) {
            chainDamage(w2, h, e, h.stats.abilityPower * gv(p.apRatio, q), { element: "fire", proc: p.proc, tag: "ecrMeltmark", dot: true, origin: pool });
            if (e.alive) e.ecrMeltUntil = w2.tick + ticks(p.markDuration);
          }
        });
      }
    });
    hero.globalHitMods.push((w, h, t, hit, element) => (element === "fire" && t.ecrMeltUntil > w.tick ? { amp: p.fireAmp, critFlag: true } : null));
  },

  /** 羽刻 essence.0100：此技能技能急速 +haste，但傷害 −40%。 */
  ecrFeatherEtch(world, hero, skill, p, q) {
    if (!skill) return;
    skill.haste += gv(p.haste, q);
    skill.hitMods.push(() => ({ amp: -clamp01(p.damageCut) }));
  },

  /** 終刻片 essence.0076：此技能命中非首領、非小頭目的敵人時，有 chance 機率（再乘命中的 proc）直接處決。 */
  ecrLastmark(world, hero, skill, p, q) {
    if (!skill) return;
    const chance = gv(p.chance, q);
    skill.onSkillHit.push((w, h, t, hit) => {
      if (nextFloat(w.rng) > (hit.proc ?? 1)) return;
      if (nextFloat(w.rng) >= chance) return;
      if (t.type !== "enemy" || t.boss || t.miniBoss) return;
      emit(w, "essence.proc", { kind: "ecr_lastmark", x: t.x, y: t.y });
      // 規格是 9999999 純傷害；本作改成「剩餘生命＋護盾」，避免統計的總傷害被灌爆（結果相同：必死）
      schedule(w, 0, (w2) => { if (t.alive) chainDamage(w2, h, t, t.hp + (t.shields ?? []).reduce((s, x) => s + x.amount, 0) + 1, { type: "true", critFlag: true, proc: 0, tag: "ecrLastmark" }); });
    });
  },

  /** 沉星帶 essence.0077：此技能每次命中攻速 +perHit%（上限 maxNormal%，暗屬性命中上限 maxDark%），3 秒；你的攻擊效果會刷新時間。 */
  ecrSunkstar(world, hero, skill, p, q, gem) {
    if (!skill) return;
    const key = `ecrSunkstar${skill.slot}`;
    const st = { amount: 0, until: -1 };
    const apply = (w, h) => {
      if (w.tick > st.until) emit(w, "essence.proc", { kind: "ecr_sunkstar", x: h.x, y: h.y }); // 加成從沒有變成有的那一下才發（刷新不發），只給畫面用（使用者指示 2026-12-03：持續型增益期間身上要有特效）
      st.until = w.tick + ticks(p.duration); addBuff(w, h, "attackSpeed", st.amount / 100, p.duration, { key });
      showGemStacks(h, gem, st.amount / gv(p.perHit, q), st.until); // 攻速層數（每層＝一次命中的加成）
    };
    skill.onSkillHit.push((w, h, t, hit, res) => {
      if (w.tick > st.until) st.amount = 0;
      const cap = gv(elementOf(h, hit, res) === "dark" ? p.maxDark : p.maxNormal, q);
      if (st.amount < cap) st.amount = Math.min(cap, st.amount + gv(p.perHit, q));
      apply(w, h);
    });
    hero.hooks.onAttackEffect.push((w, h) => { if (st.amount > 0 && w.tick <= st.until) apply(w, h); });
  },

  /** 驚羽 essence.0078：受到傷害時 3 秒內移速 +（15 + 0.05×有效等級）%，此技能技能急速 +haste。 */
  ecrStartle(world, hero, skill, p, q) {
    const speed = (p.speedBase + p.speedPerLevel * effLevel(q)) / 100;
    const haste = gv(p.haste, q);
    const st = { until: -1, active: false };
    onTakeDamage(hero, (w, h) => {
      addBuff(w, h, "moveSpeed", speed, p.duration, { key: `ecrStartle${skill?.slot ?? "none"}` });
      emit(w, "essence.proc", { kind: "ecr_startle", x: h.x, y: h.y });
      if (!skill) return;
      st.until = w.tick + ticks(p.duration);
      if (!st.active) { st.active = true; skill.haste += haste; }
      schedule(w, p.duration, (w2) => { if (st.active && w2.tick >= st.until) { st.active = false; skill.haste -= haste; } });
    });
  },

  /** 淨潮盤 essence.0079：施放此技能時清除你身上所有元素狀態，每清除一種回復 apPerStatus AP 生命（4 秒一次）。 */
  ecrClearwater(world, hero, skill, p, q) {
    if (!skill) return;
    const st = { readyAt: 0 };
    gemTimer(hero, () => st);
    skill.onCast.push((w, h) => {
      if (w.tick < st.readyAt) return;
      const removed = Object.keys(h.statuses).filter((k) => k.startsWith("el_"));
      for (const k of removed) { delete h.statuses[k]; emit(w, "status", { targetId: h.id, status: k, on: false }); }
      if (!removed.length) return;
      emit(w, "essence.proc", { kind: "ecr_clearwater", x: h.x, y: h.y });
      heal(w, h, h.stats.abilityPower * gv(p.apPerStatus, q) * removed.length, "ecrClearwater");
      st.readyAt = w.tick + ticks(p.cooldown);
    });
  },

  /** 回澤輪 essence.0080：每 15 秒強化一次施放；強化施放後 1.5 秒內，此技能造成傷害的 ratio 轉為生命。 */
  ecrWellturn(world, hero, skill, p, q) {
    if (!skill) return;
    const st = { readyAt: 0, until: -1 };
    gemTimer(hero, () => st);
    skill.onCast.push((w, h) => {
      if (w.tick < st.readyAt) return;
      st.readyAt = w.tick + ticks(p.cooldown);
      st.until = w.tick + ticks(p.window);
      emit(w, "essence.proc", { kind: "ecr_wellturn", x: h.x, y: h.y });
    });
    skill.onSkillHit.push((w, h, t, hit, result) => { if (w.tick <= st.until && result?.amount > 0) heal(w, h, result.amount * gv(p.ratio, q), "ecrWellturn"); });
  },

  /** 迴弧梭 essence.0081：此技能的傷害有機率（品質越高越高）彈到 6 格內另一個敵人：原傷害 × ratio（同類型、同元素）。治療彈射在單人模式沒有對象，不做。 */
  ecrArcwake(world, hero, skill, p, q) {
    if (!skill) return;
    const chance = 1 - 1 / (1 + Math.max(q, 0) * p.chancePerQuality);
    const ratio = gv(p.ratio, q);
    skill.onSkillHit.push((w, h, t, hit, result) => {
      if (!result || nextFloat(w.rng) > chance) return;
      const next = pick(w, monstersNear(w, h, t.x, t.y, p.radius).filter((e) => e.id !== t.id));
      if (!next) return;
      const base = result.amount * ratio, type = hit.type ?? "physical", element = elementOf(h, hit);
      emit(w, "essence.proc", { kind: "ecr_arcwake", x: t.x, y: t.y, dir: Math.atan2(next.y - t.y, next.x - t.x) });
      essenceProjectile(w, h, "essence.arcwake_shuttle", next, { x: t.x, y: t.y, speed: p.speed, maxSpeed: p.maxSpeed, accel: p.accel, onHit: (w2, target) => chainDamage(w2, h, target, base, { type, element, proc: 1, tag: "ecrArcwake" }) });
    });
  },

  /** 凝甲節 essence.0082：此技能命中時得到 2 秒堆疊護盾 shield × proc（寒冷傷害 ×1.8）。假設：堆疊上限＝單次最大值 × capHits。 */
  ecrRimeplate(world, hero, skill, p, q) {
    if (!skill) return;
    const per = gv(p.shield, q);
    skill.onSkillHit.push((w, h, t, hit) => {
      const amount = per * (elementOf(h, hit) === "cold" ? p.coldMult : 1) * clamp01(hit.proc ?? 1);
      stackShield(w, h, `ecrRimeplate${skill.slot}`, amount, p.duration, per * p.coldMult * p.capHits * (h.shieldAmp ?? 1));
    });
  },

  /** 灼雨籽 essence.0083：施放此技能時向 12 格內的敵人降下 roundEven(count) 顆火球：各 0.35 AP 火焰（0.35 秒後落地，半徑為假設）。 */
  ecrCinderrain(world, hero, skill, p, q) {
    if (!skill) return;
    const rounded = Math.max(1, roundEven(gv(p.count, q)));
    const n = Math.min(40, rounded);
    const mult = rounded / n; // 規格：原數量 ÷ 裁切後數量（超過 40 顆時把傷害集中到 40 顆）
    skill.onCast.push((w, h) => {
      let empties = 0;
      for (let i = 0; i < n; i++) {
        schedule(w, i * p.gap, (w2) => {
          if (!h.alive || empties >= 10) return;
          const target = pick(w2, monstersNear(w2, h, h.x, h.y, p.range));
          if (!target) { empties++; return; }
          const a = nextFloat(w2.rng) * Math.PI * 2, d = Math.sqrt(nextFloat(w2.rng)) * p.scatter * Math.max(0.5, Math.min(1, i / 5));
          const x = target.x + Math.cos(a) * d, y = target.y + Math.sin(a) * d;
          emit(w2, "essence.proc", { kind: "ecr_cinderrain", x, y, r: p.impactRadius });
          schedule(w2, p.fallTime, (w3) => {
            for (const e of enemiesNear(w3, h, x, y, p.impactRadius)) chainDamage(w3, h, e, h.stats.abilityPower * gv(p.apRatio, q) * mult, { element: "fire", proc: p.proc, tag: "ecrCinderrain", origin: { x, y } });
          });
        });
      }
    });
  },

  /** 雪鑄梭 essence.0085：得到 shield 點護盾，5 秒沒受傷就回充；有護盾時定期向 7 格內的敵人丟雪球（0.4 AP 寒冷），護盾越厚丟越快。 */
  ecrSnowcast(world, hero, skill, p, q) {
    const key = "ecrSnowcast";
    let lastShot = -1e9;
    loop(world, hero, 3 / 60, (w) => {
      const h = hero;
      const max = gv(p.shield, q) * (h.shieldAmp ?? 1);
      let s = h.shields.find((x) => x.key === key);
      if (w.tick - h.hurtTick > ticks(p.recharge) && (!s || s.amount < max)) {
        if (!s) { s = { amount: 0, until: 0, key }; h.shields.push(s); }
        s.amount = Math.min(max, s.amount + max * (3 / 60));
      }
      if (s) s.until = w.tick + ticks(0.25); // 期限無限：每次更新往後推（卸下精華後 0.25 秒內消失）
      const total = h.shields.reduce((sum, x) => sum + x.amount, 0);
      if (total <= 1 || !inCombat(w)) return;
      const k = clamp01(total / h.maxHp / p.fullRatio);
      const interval = ticks(p.intervalMax + (p.intervalMin - p.intervalMax) * k);
      if (w.tick - lastShot <= interval) return;
      const target = pick(w, monstersNear(w, h, h.x, h.y, p.range));
      if (!target) { lastShot = w.tick - interval / 2; return; }
      lastShot = w.tick;
      essenceProjectile(w, h, "essence.snowcast_shuttle", target, { speed: p.speed, onHit: (w2, t) => {
        emit(w2, "essence.proc", { kind: "ecr_snowcast", x: t.x, y: t.y });
        chainDamage(w2, h, t, h.stats.abilityPower * gv(p.apRatio, q), { element: "cold", proc: p.proc, tag: "ecrSnowcast" });
      } });
    });
  },

  /** 旋燼梭 essence.0086：每秒 rate 次（上限 20）向 7.5 格內隨機敵人射出火球：0.6 AP 火焰。 */
  ecrEmberspin(world, hero, skill, p, q) {
    const rate = Math.min(p.maxRate, gv(p.rate, q));
    let last = world.tick;
    // 規格 RARE_ESSENCE_BURSTS：每次更新最多查一次；距上次檢查「達」1/射速（等號可）就先記時間再查 7.5 格（空清單也推進時間）。每 tick 檢查，射速 20 時才不會被 2 tick 間隔卡住。
    loop(world, hero, 1 / 60, (w) => {
      if ((w.tick - last) / 60 < 1 / rate - 1e-9) return;
      last = w.tick;
      const target = pick(w, monstersNear(w, hero, hero.x, hero.y, p.radius));
      if (!target) return;
      essenceProjectile(w, hero, "essence.emberspin_shuttle", target, { speed: p.speed, onHit: (w2, t) => {
        emit(w2, "essence.proc", { kind: "ecr_emberspin", x: t.x, y: t.y });
        chainDamage(w2, hero, t, hero.stats.abilityPower * gv(p.apRatio, q), { element: "fire", proc: p.proc, tag: "ecrEmberspin" });
      } });
    });
  },

  /** 定光印 essence.0087：每 5 秒強化一次施放；0.25 秒後放出向外擴散的光：1 AP 光屬性並暈眩 2 秒。品質越高範圍越大。 */
  ecrStillflash(world, hero, skill, p, q) {
    if (!skill) return;
    const radius = p.radius * Math.max(0, Math.min(5, p.scaleBase + p.scalePerLevel * effLevel(q)));
    const st = { readyAt: 0 };
    gemTimer(hero, () => st);
    skill.onCast.push((w, h) => {
      if (w.tick < st.readyAt) return;
      st.readyAt = w.tick + ticks(p.cooldown);
      schedule(w, p.delay, (w2) => {
        if (!h.alive) return;
        emit(w2, "essence.proc", { kind: "ecr_stillflash", x: h.x, y: h.y, r: radius });
        ringBurst(w2, h, h.x, h.y, radius, p.rings, p.ringGap, (w3, e) => {
          chainDamage(w3, h, e, h.stats.abilityPower * gv(p.apRatio, q), { element: "light", proc: p.proc, tag: "ecrStillflash" });
          if (e.alive) applyStatus(w3, e, "stun", { duration: p.stun, source: h });
        });
      });
    });
  },

  /** 尾金秤 essence.0088（規格 RARE_ESSENCE_RUN_REWARDS.md）：被此技能傷害過的敵人在最後一次傷害後 ≤2 秒內死亡（不必由此技能擊殺）→ 在死亡位置分份掉金幣：
   *  總額＝機率進位（gold），每份 4（若 4 < 總額/3 改用 roundEven(總額/3)）；0.7 秒後開始，每份之後等 0.15 秒（含末份），末份取餘額。 */
  ecrAftergold(world, hero, skill, p, q) {
    if (!skill) return;
    const lastHit = new Map();
    skill.onSkillHit.push((w, h, t) => { if (t.alive) lastHit.set(t.id, w.tick); });
    hero.hooks.onKill.push((w, h, target) => {
      const at = lastHit.get(target.id);
      if (at == null) return;
      lastHit.delete(target.id);
      if (w.tick - at > ticks(p.grace) || target.type !== "enemy" || target.noDrops) return;
      const total = randomRound(w.rng, gv(p.gold, q));
      if (total <= 0) return;
      const per = p.amountPerDrop < total / 3 ? roundEven(total / 3) : p.amountPerDrop;
      const x = target.x, y = target.y;
      let left = total;
      const drop = (w2) => {
        if (left <= 0 || !h.alive) return;
        const n = Math.min(per, left);
        left -= n;
        w2.stats.goldGained = (w2.stats.goldGained ?? 0) + n;
        emit(w2, "gold.gain", { x, y, amount: n });
        schedule(w2, p.interval, drop);
      };
      schedule(w, p.delay, drop);
    });
  },

  /** 裂紋核 essence.0089：此技能傷害敵人時留下 12 秒裂紋；你對該敵人的攻擊效果前兩次各 0.25 AP，第三次爆裂：周圍 2.5 格 1.1 AP × 強度並暴擊。 */
  ecrFaultline(world, hero, skill, p, q) {
    if (!skill) return;
    const marks = new Map();
    skill.onSkillHit.push((w, h, t) => {
      if (!t.alive) return;
      const m = marks.get(t.id);
      if (m && w.tick <= m.until) { m.until = w.tick + ticks(p.duration); return; }
      marks.set(t.id, { until: w.tick + ticks(p.duration), stage: 0 });
      emit(w, "essence.proc", { kind: "ecr_faultline_mark", x: t.x, y: t.y });
    });
    hero.hooks.onAttackEffect.push((w, h, t, { strength }) => {
      const m = marks.get(t.id);
      if (!m || w.tick > m.until) return;
      m.until = w.tick + ticks(p.duration);
      m.stage++;
      if (m.stage < p.stages) { chainDamage(w, h, t, h.stats.abilityPower * gv(p.hitApRatio, q), { proc: p.hitProc, tag: "ecrFaultline" }); return; }
      marks.delete(t.id);
      const x = t.x, y = t.y;
      emit(w, "essence.proc", { kind: "ecr_faultline", x, y, r: p.radius });
      for (const e of enemiesNear(w, h, x, y, p.radius)) chainDamage(w, h, e, h.stats.abilityPower * gv(p.burstApRatio, q) * strength, { proc: clamp01(p.burstProc * strength), critFlag: true, tag: "ecrFaultline", origin: { x, y } });
    });
  },
};
