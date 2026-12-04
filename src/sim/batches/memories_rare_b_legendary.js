// 批次 memories_rare_b：傳說記憶的處理器（規格 St_L_*：Blizzard、ButchersStrike、CoinExplosion、HerosReturn、LightExplosion、
// MentalCorruption、Multishot、PyranasFireball、SmallMoltenCore、SpectreBullet）。資料在 src/content/batches/memories_rare_b.js。
// 由 src/sim/batches/memories_rare_b.js 匯出給 SKILL_HANDLERS。命中一律 strike／skillProjectile；施放不影響移動（使用者規則）。

import { emit, ticks, schedule, findEntity, moveEntity, DT } from "../world.js";
import { angleTo, dist } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { applyStatus } from "../statuses.js";
import { heal, addShield, killEntity } from "../combat.js";
import { aimAngle } from "../hero.js";
import { addBuff } from "../essences.js";
import { seatTag } from "../heroes.js";
import { spawnProjectile } from "../projectiles.js";
import { startCooldown, castComplete, skillDamage, skillReady, specDamage, cooldownMultiplier } from "../skills/skill_common.js";
import { ready, cast, stepCast, strike, skillProjectile, emitFx, victimsIn, holdUnstoppable, releaseUnstoppable } from "../skills/skill_kit.js";
import { spawnSummon, ownerSkill } from "./heroes_more_summons.js";
import { actorAttackEffect } from "./heroes_more_nachia.js";
import { walkablePoint } from "./heroes_more_common.js";
import { curHero, byLevel, circle, aimPoint, pickTarget, enemiesNear, shuffled, cutByMaxRatio, whenGone, invuln, chainFatal, currentGold, isReaction, REACTION, setBuffOwner, isBuffOwner } from "./memories_rare_b_kit.js";
import { lockCooldown } from "./memories_common_rare_a_kit.js";

const targetReady = (world, hero, skill) => skillReady(world, skill) && !!pickTarget(world, hero, skill.params.range);
/** 技能換槽或重建後，找到目前英雄身上的同一個技能（找不到就用原本的）。 */
const liveSkill = (w, hero, skill) => { const h = curHero(w, hero); const s = h.skills[skill.slot]; return s && s.id === skill.id ? s : skill; };

/** 規格 RoundToInt：float32、中點取偶（暴雪波數）。 */
export const roundHalfEven = (x) => { const v = Math.fround(x), f = Math.floor(v), d = v - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : f % 2 === 0 ? f : f + 1; };
/** 規格：同一角色同型場地蒐集數 >= 上限（10）就移除最舊的，直到少於 10（含等號）。回傳要移除的。 */
export const oldestFieldsToRemove = (fields, max) => [...fields].sort((a, b) => a.born - b.born).slice(0, Math.max(0, fields.length - max + 1));

/** 霜暴（St_L_Blizzard）：目標地點每 0.7 秒一波暴風雪（RoundToInt(3.1+0.5L) 波，NoScaling），每波延遲 0.27 秒 1.8 AP 寒冷（不擊退）；
 *  然後同範圍內的自己得到 0.6 AP（成長 0.75）的衰減護盾 3.5 秒。同角色最多 10 個場地。 */
export const blizzard = {
  ...ready,
  use(world, hero, skill) {
    const p = skill.params, st = skill.state;
    const pt = aimPoint(hero, p.range);
    const waves = roundHalfEven(byLevel(skill, p.wavesBase, p.wavesPerLevel));
    startCooldown(world, skill, p.cooldown);
    st.fields = (st.fields ?? []).filter((f) => f.alive);
    for (const f of oldestFieldsToRemove(st.fields, p.maxConcurrent)) f.alive = false; // 新場地登記前先清到 < 10
    const field = { born: world.tick, alive: true };
    st.fields = st.fields.filter((f) => f.alive).concat(field);
    emit(world, "cast", { heroId: hero.id, skill: "blizzard", x: hero.x, y: hero.y, dir: aimAngle(hero) });
    emitFx(world, skill, "zone", { x: pt.x, y: pt.y, shape: circle(pt.x, pt.y, p.radius), seconds: waves * p.waveInterval });
    // 畫面：每波開始時在圓內幾個固定點落下冰錐（hitDelay 秒後著地＝傷害那一刻；2026-11-30 使用者指示「時機對上傷害、範圍是有圓心半徑的圓」）
    for (let i = 0; i < waves; i++) schedule(world, p.waveInterval * i, (w) => {
      if (!curHero(w, hero).alive || !field.alive) return;
      for (let k = 0; k < p.icicles; k++) {
        const a = (k / p.icicles) * Math.PI * 2 + i * 0.9, d = k === 0 ? 0 : p.radius * 0.6; // 第一根在圓心，其餘繞一圈；每波轉一點
        emitFx(w, skill, "fall", { x: pt.x + (k === 0 ? 0 : Math.cos(a) * d), y: pt.y + (k === 0 ? 0 : Math.sin(a) * d), seconds: p.hitDelay });
      }
    });
    for (let i = 0; i < waves; i++) schedule(world, p.waveInterval * i + p.hitDelay, (w) => {
      const h = curHero(w, hero);
      if (!h.alive || !field.alive) return;
      strike(w, h, skill, circle(pt.x, pt.y, p.radius), p.dmg.wave); // 規格 doKnockback 0
      if (dist(h.x, h.y, pt.x, pt.y) <= p.radius + h.r) decayShield(w, h, liveSkill(w, h, skill), specDamage(h, skill, p.shield), p.shieldTime);
      if (i === waves - 1) field.alive = false;
    });
    castComplete(world, hero, skill);
  },
  step() {},
  tick(world, hero, skill) { // 規格 isShieldDecay：護盾量隨剩餘時間線性減少
    const list = skill.state.decays;
    if (!list?.length) return;
    skill.state.decays = list.filter((d) => world.tick < d.until && hero.shields.includes(d.ref));
    for (const d of skill.state.decays) d.ref.amount = Math.min(d.ref.amount, d.total * ((d.until - world.tick) / Math.max(1, d.until - d.start)));
  },
};
function decayShield(world, hero, skill, amount, seconds) {
  const before = hero.shields.length;
  addShield(world, hero, amount, seconds);
  if (hero.shields.length === before) return;
  const ref = hero.shields[hero.shields.length - 1];
  (skill.state.decays ??= []).push({ ref, total: ref.amount, start: world.tick, until: world.tick + ticks(seconds) });
}

/** 屠刃（St_L_ButchersStrike）：向前揮刃 2 AD、緩速 30% 2 秒並重置普攻；被砍中的敵人 3 秒內死亡會掉肉，撿到回復 0.25 AP 並使此記憶傷害 +1%。 */
export const butchersStrike = {
  init(world, hero, skill) {
    const st = skill.state;
    st.amp ??= 0;
    st.meats ??= [];
    hero.hooks.onKill.push((w, h, t) => {
      if (!(t.butcherUntil >= w.tick)) return;
      t.butcherUntil = 0;
      st.meats.push({ x: t.x, y: t.y, until: w.tick + ticks(skill.params.meatLife), readyAt: w.tick + ticks(skill.params.pickDelay) });
      emitFx(w, skill, "mark", { x: t.x, y: t.y, seconds: skill.params.meatLife });
    });
  },
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params, st = skill.state;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    hero.skills.basic.cooldownUntil = 0; // 規格：重置普攻冷卻
    cast(world, hero, skill, slot, p.channel, "butchersStrike", (w) => {
      const dir = hero.dir, ox = hero.x, oy = hero.y;
      schedule(w, p.hitDelay, (w2) => {
        const h = curHero(w2, hero);
        strike(w2, h, skill, { kind: "rect", x: ox, y: oy, dir, offset: p.length / 2, length: p.length, width: p.width }, { ...p.dmg.cleave, amp: st.amp }, {
          each: (t) => { t.butcherUntil = w2.tick + ticks(p.killWindow); return { hitstop: 0.05 }; },
          onHit: (t) => applyStatus(w2, t, "slow", { duration: p.slowTime, amount: p.slow / 100, source: h }),
        });
      });
      castComplete(w, hero, skill);
    }, { post: ticks(p.post) });
  },
  step: stepCast,
  tick(world, hero, skill) {
    const p = skill.params, st = skill.state;
    if (!st.meats?.length) return;
    st.meats = st.meats.filter((m) => {
      if (m.until <= world.tick) return false;
      if (world.tick < (m.readyAt ?? 0) || !(dist(hero.x, hero.y, m.x, m.y) < p.pickRadius)) return true; // 規格：建立 0.65 秒後、距離嚴格 < 2 才拾取
      heal(world, hero, specDamage(hero, skill, p.heal), "butchersStrike");
      st.amp += p.ampPerMeat; // 本作：累積在技能狀態（跨房間保存需要 run 層支援，見 docs/batches/memories_rare_b.md）
      emitFx(world, skill, "buff", { x: hero.x, y: hero.y });
      return false;
    });
  },
};

/** 金爆（St_L_CoinExplosion）：花目前金幣的 1% 擲出金幣，碰到第一個敵人（或飛到盡頭）爆炸 1.5 AP 光、暈眩 1 秒；
 *  爆炸後 50% 機率傷害倍率翻倍（永久累積），否則歸零。本作設計：沒有金幣也能擲（不花錢），測試場與開局才不會卡住。 */
export const coinExplosion = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params, st = skill.state;
    st.mult ??= 1;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "coinExplosion", (w) => {
      const gold = currentGold(w);
      if (gold > 0) {
        const raw = gold * p.goldCost, cost = Math.max(1, Math.floor(raw) + (nextFloat(w.rng) < raw - Math.floor(raw) ? 1 : 0));
        w.stats.goldGained = (w.stats.goldGained ?? 0) - cost; // 清房時寫回 run.gold（負數＝花掉）
        emit(w, "gold.spend", { x: hero.x, y: hero.y, amount: cost });
      }
      const dir = hero.dir;
      let done = false;
      const explode = (w2, x, y) => {
        if (done) return;
        done = true;
        const h = curHero(w2, hero), amp = st.mult - 1;
        strike(w2, h, skill, circle(x, y, p.radius), p.dmg.blast, {
          each: () => ({ knockback: { dist: p.knockback, time: 0.25 }, hitstop: 0.05, ...(amp > 0.01 ? { amp, critFlag: true } : {}) }),
          onHit: (t) => applyStatus(w2, t, "stun", { duration: p.stun, source: h }),
        });
        schedule(w2, 0.25 + nextFloat(w2.rng) * 0.15, (w3) => {
          const r1 = nextFloat(w3.rng), r2 = nextFloat(w3.rng);
          if (r1 < 0.5 || (Math.abs(st.mult - 1) < 0.1 && r2 < 0.4)) { st.mult *= 2; emitFx(w3, skill, "stack", { x, y }); }
          else { st.mult = 1; emitFx(w3, skill, "end", { x, y }); }
        });
      };
      // 金幣本身不造成傷害，只負責飛行與觸發爆炸（外觀由特效配方 proj 決定）
      const coin = spawnProjectile(w, {
        source: hero, team: hero.team, x: hero.x + Math.cos(dir) * 0.5, y: hero.y + Math.sin(dir) * 0.5, dir, speed: p.speed, r: p.coinRadius, maxDist: p.range,
        passWalls: false, damage: 0, style: "skill", tags: { slot: skill.slot }, onHitRaw: (w2) => { explode(w2, coin.x, coin.y); return true; },
      });
      coin.skillId = skill.id;
      coin.size = p.coinRadius;
      whenGone(w, coin, explode);
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

/** 歸炬（St_L_HerosReturn，portable/HERO_RETURN.md）：讀條 1 秒（期間無敵）後回復 4 AP 並永久 +(8+2L) AD／AP，然後此記憶銷毀；
 *  持有者受到致命傷時自動施放：生命留 1、無敵並倒地 4.5 秒後以 8 AP 回復起身（再 3 秒無敵），此記憶銷毀。 */
export const herosReturn = {
  init(world, hero, skill) {
    chainFatal(hero, (w, h) => {
      const st = skill.state, p = skill.params;
      if (st.consumed || st.reviving) return false;
      st.reviving = true;
      h.hp = 1;
      invuln(w, h, p.reviveInvuln);
      // 被打斷的動作（化焰球、斥盾、狂爪、躍霆…）留下的旗標清掉
      Object.assign(h, { unstoppable: false, guard: null, hidden: false, phasing: false });
      h.action = { kind: "revive", slot: skill.slot, t: 0, duration: ticks(p.reviveTime), allowMove: false, invulnEnd: w.tick + ticks(p.reviveInvuln) };
      emitFx(w, skill, "charge", { x: h.x, y: h.y, seconds: p.reviveTime });
      return true;
    });
  },
  canUse: (world, hero, skill) => skillReady(world, skill) && !skill.state.consumed && !skill.state.reviving,
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    invuln(world, hero, p.channel + p.post);
    cast(world, hero, skill, slot, p.channel, "herosReturn", (w) => returnFinish(w, hero, skill, false), { post: ticks(p.post) });
  },
  step(world, hero, skill) {
    const a = hero.action;
    if (a.kind !== "revive") { stepCast(world, hero); return; }
    a.t++;
    // 受擊後的 0.3 秒短無敵會覆寫 invulnUntil（combat.js 在 onFatal 之後設定），所以倒地期間每 tick 補回
    hero.invulnUntil = Math.max(hero.invulnUntil, a.invulnEnd);
    if (a.t >= a.duration) { hero.action = null; returnFinish(world, hero, skill, true); }
  },
};

function returnFinish(world, hero, skill, revived) {
  const p = skill.params, st = skill.state;
  if (revived) {
    heal(world, hero, specDamage(hero, skill, p.reviveHeal), "herosReturn");
    invuln(world, hero, p.afterInvuln);
  } else {
    heal(world, hero, specDamage(hero, skill, p.aliveHeal), "herosReturn");
    const gain = byLevel(skill, p.statBase, p.statPerLevel);
    hero.stats.attackDamage += gain; // 永久：同時交給 run 層（run.permStats，跨房保留，src/run/run_events.js）
    hero.stats.abilityPower += gain;
    (world.flags.essenceEvents ??= []).push({ id: "perm", kind: "statGain", stat: "attackDamage", amount: gain, ...seatTag(world, hero) }, { id: "perm", kind: "statGain", stat: "abilityPower", amount: gain, ...seatTag(world, hero) });
  }
  emitFx(world, skill, "release", { x: hero.x, y: hero.y });
  st.consumed = true;
  st.reviving = false;
  (world.flags.consumedSkills ??= []).push({ uid: skill.uid, id: skill.id, slot: skill.slot }); // 規格：施放後此記憶銷毀（run 層接手移除，見交接說明）
  castComplete(world, hero, skill);
}

/** 輝爆（St_L_LightExplosion）：指定敵人（射程內沒有敵人就是自己）1.5 秒後在其位置光爆 r3.5：4 AP 光、暈眩 1 秒；有敵人被炸死就再爆一次。 */
export const lightExplosion = {
  ...ready,
  use(world, hero, skill) {
    const p = skill.params;
    const target = pickTarget(world, hero, p.range) ?? hero; // 規格：可指定友方；單人遊戲＝自己
    startCooldown(world, skill, p.cooldown);
    emit(world, "cast", { heroId: hero.id, skill: "lightExplosion", x: hero.x, y: hero.y, dir: aimAngle(hero) });
    emitFx(world, skill, "mark", { x: target.x, y: target.y, seconds: p.delay });
    // 規格：每輪預警 1.5 秒 → 子爆發（再 0.05 秒判定，半徑 4.5、不擊退）→ 寬限 0.4 秒；
    // 本輪有命中、且至少一個被打到的此時已失活，才在最後中心重新預警再爆（沒有輪數上限）
    const boom = (w) => {
      const h = curHero(w, hero), at = target === hero ? h : target; // 跟著有效目標（失活就留在最後位置）
      const cx = at.x, cy = at.y, victims = [];
      schedule(w, p.burstDelay, (w2) => {
        const h2 = curHero(w2, hero);
        strike(w2, h2, skill, circle(cx, cy, p.radius), p.dmg.burst, {
          each: () => ({ hitstop: 0.05 }),
          onHit: (t, r) => { if (r) victims.push(t); applyStatus(w2, t, "stun", { duration: p.stun, source: h2 }); },
        });
      });
      schedule(w, p.burstDelay + p.grace, (w3) => {
        if (!lightRepeat(victims)) return;
        const at3 = target === hero ? curHero(w3, hero) : target;
        emitFx(w3, skill, "mark", { x: at3.x, y: at3.y, seconds: p.delay });
        schedule(w3, p.delay, boom);
      });
    };
    schedule(world, p.delay, boom);
    castComplete(world, hero, skill);
  },
  step() {},
};

/** 規格輪尾重複條件：本輪有傷害記錄，且至少一個記錄對象此時已失活（全活著或沒命中就停）。 */
export const lightRepeat = (victims) => victims.length > 0 && victims.some((t) => !t || !t.alive);

/** 蝕心（St_L_MentalCorruption）：向目標射出蝕心彈 2 AP 暗，並擴散到目標周圍 5 格內所有敵人；中彈的敵人每 0.5/層 秒受 0.6 AP 暗直到死亡；
 *  中彈敵人死亡時此記憶冷卻縮減 50%（每顆彈各一次）。 */
export const mentalCorruption = {
  canUse: targetReady,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const target = pickTarget(world, hero, p.range);
    hero.dir = angleTo(hero.x, hero.y, target.x, target.y);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "mentalCorruption", (w) => {
      let spread = false;
      const doSpread = (w2, center = target) => { // 以實際中彈的敵人為中心擴散（規格 targetEntity）
        if (spread) return;
        spread = true;
        const h = curHero(w2, hero);
        for (const t of enemiesNear(w2, h, center.x, center.y, p.spreadRadius, center)) corruptionBolt(w2, h, skill, center.x, center.y, t);
      };
      const bolt = corruptionBolt(w, hero, skill, hero.x, hero.y, target, (t) => doSpread(w, t));
      whenGone(w, bolt, (w2) => doSpread(w2));
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

function corruptionBolt(world, hero, skill, x, y, target, onHit) {
  const p = skill.params;
  return skillProjectile(world, hero, skill, {
    x, y, dir: angleTo(x, y, target.x, target.y) + (nextFloat(world.rng) - 0.5) * 1.6, speed: p.boltSpeed, accel: p.boltAccel, maxSpeed: p.boltMaxSpeed,
    r: 0.3, range: 16, homingId: target.id, turnRate: 14, dmg: p.dmg.hit,
    onHit: (t) => { corrupt(world, hero, skill, t); onHit?.(t); },
  });
}

function corrupt(world, hero, skill, t) {
  const p = skill.params;
  if (t.mindRot?.active) { t.mindRot.stacks++; t.mindRot.refunds++; return; }
  const rot = (t.mindRot = { active: true, stacks: 1, refunds: 1 });
  emitFx(world, skill, "mark", { x: t.x, y: t.y });
  const gapOf = () => Math.max(p.tickInterval / rot.stacks, p.minGap);
  const step = (w) => {
    if (t.mindRot !== rot) return;
    if (!t.alive) { // 死亡：冷卻返還
      rot.active = false;
      const sk = liveSkill(w, hero, skill);
      for (let i = 0; i < rot.refunds; i++) cutByMaxRatio(w, sk, p.refund);
      return;
    }
    const h = curHero(w, hero);
    if (!h.alive) { rot.active = false; return; }
    const interval = p.tickInterval / rot.stacks;
    const mult = interval < p.minGap ? p.minGap / interval : 1; // 規格：最快 0.125 秒一跳，超過的層數改成加倍傷害
    skillDamage(w, h, skill, t, { ...p.dmg.rot, ap: p.dmg.rot.ap * mult, tags: { dot: true } });
    schedule(w, gapOf(), step);
  };
  schedule(world, gapOf(), step);
}

/** 連羽（St_L_Multishot）：6 秒內攻速 +(12+3L)%、移速 +10% 並重置普攻；期間每次攻擊效果在 0.125 秒後射 3 支追蹤箭（各 0.35 AP×強度），第一支觸發攻擊效果。 */
export const multishot = {
  init(world, hero, skill) {
    hero.hooks.onAttackEffect.push((w, h, t, info) => {
      if (!(skill.state.until > w.tick) || isReaction(info) || !t) return;
      volley(w, h, skill, t, info.strength);
    });
  },
  ...ready,
  use(world, hero, skill) {
    const p = skill.params;
    lockCooldown(world, skill, p.duration); // 規格 lockCooldownUntilKilled：六秒狀態結束才開始冷卻
    skill.state.until = world.tick + ticks(p.duration);
    skill.state.cooling = false;
    addBuff(world, hero, "attackSpeed", byLevel(skill, p.hasteBase, p.hastePerLevel) / 100, p.duration, { key: "multishot" });
    addBuff(world, hero, "moveSpeed", p.speed / 100, p.duration, { key: "multishotSpeed" });
    hero.skills.basic.cooldownUntil = 0;
    emit(world, "cast", { heroId: hero.id, skill: "multishot", x: hero.x, y: hero.y });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
    castComplete(world, hero, skill);
  },
  step() {},
  tick(world, hero, skill) {
    const st = skill.state;
    if (st.until && world.tick >= st.until && !st.cooling) { st.cooling = true; startCooldown(world, skill, skill.params.cooldown); }
  },
};

function volley(world, hero, skill, main, strength) {
  const p = skill.params;
  for (let i = 0; i < p.arrows; i++) schedule(world, p.firstDelay + p.arrowGap * i, (w) => {
    const h = curHero(w, hero);
    if (!h.alive) return;
    // 規格：每枚把子目標範圍（半徑 2.5）移到原受害者位置、隨機取一個；沒有就回退原受害者（死了也不中止序列）
    const t = shuffled(w, enemiesNear(w, h, main.x, main.y, p.subRange))[0] ?? (main.alive ? main : null);
    if (!t) return;
    skillProjectile(w, h, skill, {
      x: h.x, y: h.y, dir: angleTo(h.x, h.y, t.x, t.y) + (nextFloat(w.rng) - 0.5) * 1.2, speed: p.arrowSpeed, r: 0.25, range: 18, homingId: t.id, turnRate: 12,
      // 規格：原始量與 proc 都乘事件強度；只有每個序列的第一箭帶攻擊效果
      dmg: { ...p.dmg.arrow, ap: p.dmg.arrow.ap * strength, proc: p.dmg.arrow.proc * strength, attackEffect: i === 0 ? strength : 0 }, each: () => ({ tags: REACTION }),
    });
  });
}

/** 化焰球（St_L_PyranasFireball）：化為火球 3 秒：護甲 +(40+10L)、免疫火焰傷害、不可阻擋、不能施放其他記憶；碰到的敵人受 2.2 AP 火（每敵 0.55 秒一次），
 *  每次命中延長 (0.1+0.1L) 秒（最多 2.5+0.5L 秒）；0.75 秒後可再按提早結束。本作設計：規格朝游標自動飛行，本作改為照常移動並大幅加速（使用者規則）。 */
export const pyranaFireball = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params, st = skill.state;
    startCooldown(world, skill, p.cooldown);
    Object.assign(st, { until: world.tick + ticks(p.baseDuration), extra: 0, recastOpen: world.tick + ticks(p.recastDelay), hitAt: {} });
    st.recastUntil = st.until;
    st.armor = byLevel(skill, p.armorBase, p.armorPerLevel);
    setBuffOwner(st, hero);
    hero.armor += st.armor;
    holdUnstoppable(hero, skill.def.id);
    delete hero.statuses.el_fire;
    st.immune = (w, target, hit, dealt) => (hit.element === "fire" ? 0 : dealt);
    (hero.incomingMods ??= []).push(st.immune);
    fireballSpeed(world, hero, skill);
    hero.action = { kind: "fireball", slot, t: 0, allowMove: true, nextCheck: 0 };
    emit(world, "cast", { heroId: hero.id, skill: "pyranaFireball", x: hero.x, y: hero.y });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.baseDuration });
    castComplete(world, hero, skill);
  },
  step(world, hero, skill) {
    const p = skill.params, st = skill.state, a = hero.action;
    a.t++;
    if (world.tick >= st.until) { endFireball(world, hero, skill); return; }
    if (a.t < a.nextCheck) return;
    a.nextCheck = a.t + ticks(p.checkInterval);
    const shape = circle(hero.x, hero.y, p.radius);
    const fresh = victimsIn(world, hero, shape).filter((t) => !(st.hitAt[t.id] > world.tick));
    if (!fresh.length) return;
    strike(world, hero, skill, shape, p.dmg.burn, {
      filter: (t) => fresh.includes(t),
      each: (t) => { st.hitAt[t.id] = world.tick + ticks(p.hitInterval); return {}; },
      onHit: () => {
        const cap = byLevel(skill, p.maxExtraBase, p.maxExtraPerLevel);
        if (st.extra >= cap) return;
        const add = Math.min(byLevel(skill, p.extendBase, p.extendPerLevel), cap - st.extra);
        st.extra += add;
        st.until += ticks(add);
        st.recastUntil = st.until;
        fireballSpeed(world, hero, skill);
      },
    });
  },
  // 再按要等多久（只給 HUD 看，src/ui/hud.js；回傳 { at：可以再按的 tick, total：這段等待的總 tick }）
  recastWait: (world, hero, skill) => ({ at: skill.state.recastOpen ?? 0, total: ticks(skill.params.recastDelay) }),
  recast(world, hero, skill) {
    if (world.tick >= skill.state.recastOpen && hero.action?.kind === "fireball") endFireball(world, hero, skill);
  },
};

function fireballSpeed(world, hero, skill) {
  const seconds = Math.max(0.05, (skill.state.until - world.tick) / 60);
  addBuff(world, hero, "moveSpeed", Math.max(0, skill.params.moveSpeed / hero.stats.moveSpeed - 1), seconds, { key: "pyranaFireball" });
}

function endFireball(world, hero, skill) {
  const st = skill.state;
  if (hero.action?.kind === "fireball") hero.action = null;
  releaseUnstoppable(world, hero, skill.def.id);
  if (isBuffOwner(st, hero) && st.armor) { hero.armor -= st.armor; st.armor = 0; }
  if (hero.incomingMods) hero.incomingMods = hero.incomingMods.filter((m) => m !== st.immune);
  hero.buffs = hero.buffs.filter((b) => b.key !== "pyranaFireball");
  st.recastUntil = 0;
  emitFx(world, skill, "end", { x: hero.x, y: hero.y });
}

/** 熔心龍（St_L_SmallMoltenCore）：被動：裝備時召喚跟著你的幼火龍（實體召喚物，229 生命、100 護甲、無時限）；你每次普攻命中（攻擊效果），
 *  牠從自己的位置對目標吐火 0.4 AP 火，命中時回復自己 5% 最大生命。主動（幼龍在場才能用）：4 秒內幼龍的攻擊傷害 +100% 且在命中處 r2.5 爆炸。
 *  幼龍死亡後切到「重生」配置，冷卻 10 秒（受冷卻縮減）後重新召喚；卸下記憶時幼龍消失（規格 St_L_SmallMoltenCore）。
 *  用 heroes_more_summons 的召喚物系統（think：每 3–5 秒或離英雄超過 5 格時換一個英雄身邊 2–3 格的盤旋點）。
 *  本作設計：幼龍飛在空中、不推擠（body false）；強化吐火速度 ×3（規格 ×4，本作投射物沒有分段判定，太快會穿過目標）。 */
export const smallMoltenCore = {
  init(world, hero, skill) {
    skill.state.config ??= 0;
    hero.hooks.onAttackEffect.push((w, h, t, info) => {
      if (info.type === "others" || isReaction(info) || !t?.alive) return; // 規格：只有普攻（主目標與次要目標）觸發
      const d = dragonOf(w, skill);
      if (d) dragonBreath(w, h, liveSkill(w, h, skill), d, t);
    });
  },
  canUse: (world, hero, skill) => skillReady(world, skill) && !!dragonOf(world, skill),
  use(world, hero, skill) {
    const p = skill.params, st = skill.state, d = dragonOf(world, skill);
    startCooldown(world, skill, p.cooldown);
    st.empowerUntil = Math.max(st.empowerUntil ?? 0, world.tick + ticks(p.empowerTime)); // 規格：max(舊截止, now+4)
    emit(world, "cast", { heroId: hero.id, skill: "smallMoltenCore", x: hero.x, y: hero.y });
    emitFx(world, skill, "buff", { x: d.x, y: d.y, seconds: p.empowerTime });
    castComplete(world, hero, skill);
  },
  step() {},
  tick(world, hero, skill) {
    const p = skill.params, st = skill.state;
    const alive = dragonOf(world, skill);
    if (alive && alive.spawnLevel !== (skill.level ?? 1)) { killEntity(world, alive, null); st.dragonId = 0; st.config = 0; } // 規格：升級銷毀舊獸、下一次更新重建（不切重生配置）
    else if (alive) return;
    if (st.dragonId) { // 剛死：切到「重生」配置（規格 config 1）
      st.dragonId = 0;
      st.config = 1;
      st.empowerUntil = 0;
      st.respawnAt = world.tick + Math.round(ticks(p.respawnCooldown) * cooldownMultiplier(skill));
      skill.cooldownUntil = Math.max(skill.cooldownUntil, st.respawnAt);
      skill.cooldownTotal = Math.max(1, st.respawnAt - world.tick);
      return;
    }
    if (st.config === 1 && world.tick < (st.respawnAt ?? 0)) return;
    const a = nextFloat(world.rng) * Math.PI * 2;
    const pt = walkablePoint(world, hero, { x: hero.x + Math.cos(a) * 1.5, y: hero.y + Math.sin(a) * 1.5 }, p.dragonRadius);
    const d = spawnSummon(world, hero, skill, {
      kind: "moltenDragon", x: pt.x, y: pt.y, r: p.dragonRadius, hp: moltenCompanionHp(p.dragonHp, skill.level ?? 1, world.difficulty), armor: p.dragonArmor, speed: p.flySpeed, life: 0,
      body: false, hover: true, dieOnUnequip: true, dir: a, think: dragonHover,
    });
    d.hoverAt = 0;
    d.spawnLevel = skill.level ?? 1;
    st.dragonId = d.id;
    st.config = 0;
    emitFx(world, skill, "zone", { x: d.x, y: d.y, shape: circle(d.x, d.y, 1), seconds: 0.5 });
  },
};

/** 規格 GetRegularMonsterDamageMultiplierByScaling 的三次式（x>8 用 f(8)～f(9) 的割線外插）。 */
const monsterDamageCurve = (x) => {
  const f = (z) => 0.000109450559046085 * z * z * z + 0.505623339094561 * z * z + 0.249726671939049 * z + 0.917160073613465;
  return x <= 8 ? f(x) : f(8) + (f(9) - f(8)) * (x - 8);
};
// 規格 diff*.damageFactorBeforeLoop／AfterLoop（同 src/run/difficulty.js LOOP_FACTORS 的傷害欄）。
// 假設：模擬裡不知道難度（world.difficulty 沒人設定）→ 用普通難度；總區域數取 5、循環後係數與循環前相同。
const COMPANION_LOOP = { easy: 0.7, normal: 0.75, hard: 0.8875, nightmare: 0.95, limbo: 0.95 }; // limbo＝diffLimbo（同夢魘）
/** 熔燈獸最大生命：基礎 250 × f(x)，z＝(技能等級−1)/3，x＝min(z,總區域數)×循環前係數＋max(z−總區域數,0)×循環後係數。 */
export function moltenCompanionHp(base, level, difficulty = "normal", totalZones = 5) {
  const k = COMPANION_LOOP[difficulty] ?? COMPANION_LOOP.normal, z = (level - 1) / 3;
  return base * monsterDamageCurve(Math.min(z, totalZones) * k + Math.max(z - totalZones, 0) * k);
}

/** 這個技能的幼龍（活著才回傳）。 */
function dragonOf(world, skill) {
  const id = skill.state.dragonId;
  const d = id ? findEntity(world, id) : null;
  return d && d.type === "summon" && d.kind === "moltenDragon" ? d : null;
}

/** 幼龍盤旋（規格 Sum_L_SmallMoltenCore_Dragon.AIUpdate）：每 3–5 秒或離英雄超過 leash 時，換一個英雄身邊 2–3 格的點飛過去。 */
function dragonHover(world, d) {
  const h = world.hero;
  if (!h?.alive) return;
  const p = ownerSkill(world, d.skillId, d.skillSnap).params;
  if (!d.hoverPt || world.tick >= d.hoverAt || dist(h.x, h.y, d.x, d.y) > p.leash) {
    const a = nextFloat(world.rng) * Math.PI * 2, r = 2 + nextFloat(world.rng);
    d.hoverPt = { x: h.x + Math.cos(a) * r, y: h.y + Math.sin(a) * r };
    d.hoverAt = world.tick + ticks(3 + 2 * nextFloat(world.rng));
  }
  const gap = dist(d.x, d.y, d.hoverPt.x, d.hoverPt.y);
  if (gap < 0.05) return;
  const step = Math.min(gap, d.speed * DT), a = angleTo(d.x, d.y, d.hoverPt.x, d.hoverPt.y);
  moveEntity(world, d, Math.cos(a) * step, Math.sin(a) * step);
  d.dir = a;
  d.moving = true;
}

function dragonBreath(world, hero, skill, d, target) {
  const p = skill.params, st = skill.state;
  const emp = st.empowerUntil > world.tick;
  const dir = angleTo(d.x, d.y, target.x, target.y);
  d.dir = dir;
  d.action = { kind: "breath", phaseName: "windup", t: 0, step: (w, s) => { if (++s.action.t >= 12) s.action = null; } }; // 只給畫面看的張嘴姿勢（0.2 秒）
  emitFx(world, skill, "proc", { x: d.x, y: d.y, dir });
  skillProjectile(world, hero, skill, {
    // 規格：起速 30、目標速 40、加速度 10；強化起速 ×4（本作 ×3：投射物沒有分段判定，太快會穿過目標，假設）
    x: d.x, y: d.y, dir: dir + (nextFloat(world.rng) - 0.5) * 0.6, speed: emp ? p.breathSpeed * 3 : p.breathSpeed, accel: emp ? 0 : p.breathAccel, maxSpeed: emp ? p.breathSpeed * 3 : p.breathMaxSpeed,
    r: 0.25, range: 16, homingId: target.id, turnRate: 16,
    dmg: { ...p.dmg.breath, amp: emp ? p.empowerAmp : 0 }, each: () => ({ tags: { ...REACTION, summon: true } }),
    onHit: (t, r) => {
      if (d.alive) {
        heal(world, d, p.healRatio * d.maxHp, "smallMoltenCore"); // 規格：吐火命中回復幼龍 5% 最大生命
        if (r) actorAttackEffect(world, d, t, { strength: 1, type: "basicMain" }); // 幼龍自己的普攻攻擊效果（群心結契、蛇紋祝禱）
      }
      if (!emp) return;
      strike(world, curHero(world, hero), skill, circle(t.x, t.y, p.explosionRadius), { ...p.dmg.breath, amp: p.empowerAmp, attackEffect: 0 }, { filter: (e) => e !== t, fx: { secondary: true }, each: () => ({ tags: REACTION }) });
    },
  });
}

/** 魂彈（St_L_SpectreBullet）：對目標射出魂彈 3 AD 並觸發攻擊效果；目標在 0.5 秒內死亡就得到 (4+L) 夢塵。 */
export const spectreBullet = {
  canUse: targetReady,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const target = pickTarget(world, hero, p.range);
    hero.dir = angleTo(hero.x, hero.y, target.x, target.y);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "spectreBullet", (w) => {
      const t0 = findEntity(w, target.id) ? target : null;
      const dir = t0 ? angleTo(hero.x, hero.y, t0.x, t0.y) : hero.dir;
      skillProjectile(w, hero, skill, {
        x: hero.x + Math.cos(dir) * 0.5, y: hero.y + Math.sin(dir) * 0.5, dir, speed: p.speed, r: 0.3, range: p.range + 6, homingId: t0?.id ?? 0, turnRate: 20, dmg: p.dmg.shot,
        onHit: (t) => schedule(w, p.grace, (w2) => {
          if (t.alive) return;
          const n = Math.round(byLevel(skill, p.dustBase, p.dustPerLevel));
          w2.stats.dustGained = (w2.stats.dustGained ?? 0) + n; // 清房時寫回 run.dust（同星座「擊殺得夢塵」）
          emit(w2, "dust.gain", { x: t.x, y: t.y, amount: n });
          emitFx(w2, skill, "proc", { x: t.x, y: t.y });
        }),
      });
      castComplete(w, hero, skill);
    }, { post: ticks(p.post) });
  },
  step: stepCast,
};

