// 批次 memories_common_rare_a：稀有掉落記憶的處理器（擾旗、黯弩、裂骨衝、獠噬、刃嵐、黯雷、焰鞭、凍痕、凜槌、霜闊劍、點燼、焚身、勵嘯）。
// 數值在 src/content/batches/memories_common_rare_a.js 的 params；規格來源 behavior/csharp/Ai_R_*.cs、Se_R_*.cs、Sum_R_*.cs。
// 使用者規則：招式不影響移動（自身緩速、硬直不做）。「友軍」效果：自己＋（多人）各招式範圍內的隊友（勵嘯）。持續效果放在 skill.state，由 tick 推進（重建英雄也不會斷）。
// 呼叫者：memories_common_rare_a.js（登錄表）。

import { ticks, schedule, emit, moveEntity } from "../world.js";
import { angleTo, dist, turnToward } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { applyStatus, elementStacks } from "../statuses.js";
import { heal, addShield } from "../combat.js";
import { aimAngle, currentMoveSpeed } from "../hero.js";
import { addBuff } from "../essences.js";
import { spawnProjectile } from "../projectiles.js";
import { startCooldown, castComplete, skillDamage, skillReady, growth, specDamage } from "../skills/skill_common.js";
import { ready, cast, stepCast, strike, skillProjectile, emitFx, dashAction, stepDash, victimsIn, holdUnstoppable, releaseUnstoppable } from "../skills/skill_kit.js";
import { aimTarget, aimPoint, enemiesNear, lockCooldown, ACTIVE_SLOTS } from "./memories_common_rare_a_kit.js";
import { matesOf, heroById, withHero } from "../heroes.js";
import { polyArea } from "./memories_rare_b_kit.js"; // 規格多邊形範圍（2026-11-30 必做核對）

const apValue = (hero, skill, ap, m) => hero.stats.abilityPower * ap * growth(skill, m);
const stepAny = (world, hero, skill) => (hero.action?.kind === "dash" ? stepDash(world, hero) : stepCast(world, hero));

/**
 * 擾旗（St_R_AnnoyingBanner）：在指定地點插旗 10 秒，每 1.5 秒發出噪音傷害周圍敵人並迫使它們攻擊旗幟。
 * 本作設計：引擎沒有召喚物與仇恨系統，旗幟做成不可被攻擊的區域，「迫使攻擊旗幟」以「把敵人拉向旗幟」近似。
 */
export const annoyingBanner = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = aimPoint(hero, p.range);
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "annoyingBanner", (w) => {
      skill.state.banner = { x: pt.x, y: pt.y, until: w.tick + ticks(p.duration), next: w.tick + ticks(p.tickInterval * 0.25) };
      emitFx(w, skill, "zone", { x: pt.x, y: pt.y, shape: { kind: "circle", x: pt.x, y: pt.y, r: p.pulseRadius }, seconds: p.duration });
      castComplete(w, hero, skill);
    });
  },
  tick(world, hero, skill) {
    const b = skill.state.banner;
    if (!b) return;
    if (world.tick >= b.until) { skill.state.banner = null; emitFx(world, skill, "end", { x: b.x, y: b.y }); return; }
    if (world.tick < b.next) return;
    const p = skill.params;
    b.next += ticks(p.tickInterval);
    strike(world, hero, skill, { kind: "circle", x: b.x, y: b.y, r: p.pulseRadius }, p.dmg.pulse, {
      each: (t) => { const d = dist(t.x, t.y, b.x, b.y); return d > 1 ? { knockback: { dist: Math.min(p.pull, d - 1), dir: angleTo(t.x, t.y, b.x, b.y), time: 0.3 } } : {}; },
    });
  },
  step: stepCast,
};

/** 黯弩（St_R_BlackArbalest）：射出穿透弩箭並後座退開；每穿透一個敵人，下一個傷害 +35%（第 3 個起標為暴擊）；暴擊率機率強化（+100%、5 層暗）。 */
export const blackArbalest = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "blackArbalest", (w) => {
      const dir = hero.dir;
      const empowered = nextFloat(w.rng) < hero.stats.critChance;
      let prev = 0;
      skillProjectile(w, hero, skill, {
        x: hero.x + Math.cos(dir) * p.startFront, y: hero.y + Math.sin(dir) * p.startFront, dir, speed: p.speed * (empowered ? 1.5 : 1), r: p.radius, range: p.length, pierce: true,
        dmg: p.dmg.bolt,
        each: () => {
          const o = { amp: p.ampPerHit * prev + (empowered ? p.empoweredAmp : 0), critFlag: prev >= 2 || empowered, knockback: { dist: p.knockback, time: p.knockbackTime, dir } };
          prev++;
          return o;
        },
        onHit: (t) => { if (empowered && t.statuses?.el_dark) t.statuses.el_dark.stacks = Math.max(t.statuses.el_dark.stacks, p.empoweredDarkStacks); },
      });
      castComplete(w, hero, skill);
      if (p.recoil > 0) { dashAction(w, hero, skill, skill.slot, dir + Math.PI, p.recoil, p.recoilTime); hero.dir = dir; } // 規格 selfKnockback（後座力），面向不變
    });
  },
  step: stepAny,
};

/**
 * 裂骨衝（St_R_BoneCrusher）：不可阻擋地往前衝（可微調方向），撞到的敵人受傷並被拖著走；撞牆時震波傷害並暈眩。
 * 獲得最大生命 20% 的護盾，衝刺結束 3 秒後消失。本作設計：再按一次可提早引爆；最長衝 {p.maxTime} 秒。
 */
export const boneCrusher = {
  canUse: (world, hero, skill) => skillReady(world, skill) && hero.action?.kind !== "boneCharge",
  use(world, hero, skill, slot) {
    const p = skill.params;
    const dir = aimAngle(hero);
    lockCooldown(world, skill, p.maxTime);
    const before = hero.shields.length;
    addShield(world, hero, hero.maxHp * (p.shieldBase + p.shieldPerLevel * skill.level), p.maxTime + p.shieldLinger);
    const shield = hero.shields.length > before ? hero.shields[hero.shields.length - 1] : null;
    hero.action = { kind: "boneCharge", slot, t: 0, allowMove: false, dir, speed: p.initSpeed, hitIds: [], carried: [], shield };
    holdUnstoppable(hero, skill.def.id);
    hero.phasing = true;
    hero.dir = dir;
    emit(world, "cast", { heroId: hero.id, skill: "boneCrusher", x: hero.x, y: hero.y, dir });
    emitFx(world, skill, "dash", { x: hero.x, y: hero.y, dir, distance: p.initSpeed * p.maxTime, seconds: p.maxTime });
    castComplete(world, hero, skill);
  },
  step(world, hero, skill, dt) {
    const p = skill.params;
    const a = hero.action;
    a.t++;
    a.dir = turnToward(a.dir, aimAngle(hero), (p.turnRateDeg * Math.PI / 180) * dt); // 規格 angleSpeedLimit 60°/秒
    hero.dir = a.dir;
    // 規格：不能鬆鍵或再按停止，一直衝到撞牆（canCancel=false、castOnButtonRelease=false）
    a.speed = Math.min(p.targetSpeed, a.speed + p.accel * dt); // Lerp(7, 10.5, elapsed/(10.5−7)×4.5)
    const moveMult = Math.max(1, currentMoveSpeed(world, hero) / hero.stats.moveSpeed); // 規格 ×max(1, 移速倍率)
    const step = a.speed * moveMult * dt;
    const bumped = moveEntity(world, hero, Math.cos(a.dir) * step, Math.sin(a.dir) * step);
    // 拖著走的敵人：保持在英雄前方
    const c = Math.cos(a.dir), s = Math.sin(a.dir);
    for (const k of a.carried) {
      const t = world.entities.find((e) => e.id === k.id && e.alive);
      if (!t || t.unstoppable) continue;
      const tx = hero.x + c * k.fwd - s * k.side, ty = hero.y + s * k.fwd + c * k.side;
      moveEntity(world, t, tx - t.x, ty - t.y);
      applyStatus(world, t, "stun", { duration: 0.1, source: hero });
    }
    if (bumped) return boneCollide(world, hero, skill); // 規格：撞牆就進結束撞擊，不再跑同輪拖行命中
    // 規格：拖行觸敵圓 r1.75、中心前移 0.65；每個敵人只在第一次接觸時受傷
    const shape = { kind: "circle", x: hero.x + c * p.contactFront, y: hero.y + s * p.contactFront, r: p.contactRadius };
    const fresh = victimsIn(world, hero, shape).filter((t) => !a.hitIds.includes(t.id));
    if (fresh.length) {
      strike(world, hero, skill, shape, p.dmg.charge, { filter: (t) => fresh.includes(t), dir: a.dir });
      for (const t of fresh) {
        a.hitIds.push(t.id);
        if (t.unstoppable || !t.alive) continue;
        // 規格：相對方向單位向量 × 隨機 1.25～2，橫向夾在 ±1.3、前方至少 1
        const along = (t.x - hero.x) * c + (t.y - hero.y) * s, across = -(t.x - hero.x) * s + (t.y - hero.y) * c;
        const len = Math.hypot(along, across) || 1, k = p.carryMin + nextFloat(world.rng) * (p.carryMax - p.carryMin);
        a.carried.push({ id: t.id, fwd: Math.max(1, Math.abs((along / len) * k)), side: Math.max(-p.carrySide, Math.min(p.carrySide, (across / len) * k)) });
      }
    }
    if (a.t >= ticks(p.maxTime)) boneCollide(world, hero, skill); // 假設：安全上限
  },
};
function boneCollide(world, hero, skill) {
  const p = skill.params;
  const a = hero.action;
  hero.action = null;
  hero.phasing = false;
  releaseUnstoppable(world, hero, skill.def.id);
  if (a.shield) a.shield.until = world.tick + ticks(p.shieldLinger);
  strike(world, hero, skill, { kind: "circle", x: hero.x, y: hero.y, r: p.blastRadius }, p.dmg.blast, {
    each: (t) => ({ knockup: p.knockup, knockback: { dist: p.blastKnockback, time: 0.25, dir: angleTo(hero.x, hero.y, t.x, t.y) }, hitstop: 0.08 }),
    onHit: (t) => applyStatus(world, t, "stun", { duration: p.stun, source: hero }),
  });
  startCooldown(world, skill, p.cooldown);
}

/** 獠噬（St_R_Chomp）：衝向目標敵人咬一口，造成傷害並回復生命。 */
export const chompBite = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !!aimTarget(world, hero, skill.params.range),
  use(world, hero, skill, slot) {
    const p = skill.params;
    const target = aimTarget(world, hero, p.range);
    startCooldown(world, skill, p.cooldown);
    hero.dir = angleTo(hero.x, hero.y, target.x, target.y);
    hero.action = { kind: "chomp", slot, t: 0, allowMove: false, targetId: target.id, max: ticks(p.cancelTime) };
    hero.phasing = true;
    emit(world, "cast", { heroId: hero.id, skill: "chompBite", x: hero.x, y: hero.y, dir: hero.dir });
    emitFx(world, skill, "dash", { x: hero.x, y: hero.y, dir: hero.dir, distance: dist(hero.x, hero.y, target.x, target.y), seconds: dist(hero.x, hero.y, target.x, target.y) / p.dashSpeed });
    castComplete(world, hero, skill); // 施放完成＝建立實例的當下、傷害之前（規格 OnCastComplete → OnCastCompleteBeforePrepare；B3：迴響鉚等才收得到這次的命中）
  },
  step(world, hero, skill, dt) {
    const p = skill.params;
    const a = hero.action;
    a.t++;
    const t = world.entities.find((e) => e.id === a.targetId && e.alive);
    if (!t || a.t > a.max) { hero.action = null; hero.phasing = false; return; } // 規格 onCancel：目標消失就取消
    const d = dist(hero.x, hero.y, t.x, t.y);
    if (d > p.goalDistance + t.r) {
      const dir = angleTo(hero.x, hero.y, t.x, t.y);
      hero.dir = dir;
      const step = Math.min(p.dashSpeed * dt, d - p.goalDistance - t.r + 0.01);
      moveEntity(world, hero, Math.cos(dir) * step, Math.sin(dir) * step);
      if (dist(hero.x, hero.y, t.x, t.y) > p.goalDistance + t.r) return;
    }
    hero.action = null;
    hero.phasing = false;
    strike(world, hero, skill, { kind: "circle", x: t.x, y: t.y, r: 0.4 }, p.dmg.bite, { filter: (e) => e === t, dir: hero.dir, each: () => ({ hitstop: 0.06 }) });
    heal(world, hero, apValue(hero, skill, p.healAp, p.healM), "chompBite");
  },
};

/** 刃嵐（St_R_DancingBlades）：在指定地點召喚 4 秒的刀刃風暴，每 0.5 秒造成 AP 或 AD 係數（取高者）的傷害，並追著最近的敵人移動。 */
export const bladeStorm = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = aimPoint(hero, p.range);
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "bladeStorm", (w) => {
      skill.state.storm = { x: pt.x, y: pt.y, left: p.ticks, next: w.tick + ticks(p.firstDelay) };
      emitFx(w, skill, "zone", { x: pt.x, y: pt.y, shape: { kind: "circle", x: pt.x, y: pt.y, r: p.radius }, seconds: p.interval * p.ticks });
      castComplete(w, hero, skill);
    });
  },
  tick(world, hero, skill, slot, dt) {
    const st = skill.state.storm;
    if (!st) return;
    const p = skill.params;
    const near = enemiesNear(world, hero, st.x, st.y, p.seekRadius).sort((a, b) => dist(st.x, st.y, a.x, a.y) - dist(st.x, st.y, b.x, b.y))[0];
    // 規格：每次更新先走傷害排程，再朝場心 10 格內最近的敵人移動
    if (world.tick >= st.next) {
      st.next += ticks(p.interval);
      st.left--;
      const useAp = specDamage(hero, skill, p.dmg.magic) > specDamage(hero, skill, p.dmg.physical); // AP 嚴格較大才選魔法（相等選物理）
      strike(world, hero, skill, { kind: "circle", x: st.x, y: st.y, r: p.radius }, { ...(useAp ? p.dmg.magic : p.dmg.physical), tags: { dot: true } }); // 規格 isDamageOverTime
      if (st.left <= 0) { skill.state.storm = null; return; }
    }
    if (near) { // 規格 attractSpeed：刃場追向敵人（不是把敵人吸過來）
      const d = dist(st.x, st.y, near.x, near.y), step = p.attractSpeed * (dt ?? 1 / 60);
      if (d <= step) { st.x = near.x; st.y = near.y; } else { st.x += ((near.x - st.x) / d) * step; st.y += ((near.y - st.y) / d) * step; }
    }
  },
  step: stepCast,
};

/** 黯雷（St_R_DarkGrenade）：往指定地點丟暗影手雷，爆開時向四周射出 7 片碎片；同一敵人被多片打中時之後的只有 50%。暴擊率機率強化（+4 片、暈眩 1 秒）。 */
export const darkGrenade = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = aimPoint(hero, p.range);
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "darkGrenade", (w) => {
      const empowered = nextFloat(w.rng) < hero.stats.critChance;
      const sx = hero.x, sy = hero.y, dir = angleTo(sx, sy, pt.x, pt.y);
      const d = Math.max(0.5, dist(sx, sy, pt.x, pt.y));
      const state = { done: false };
      const boom = (w2, x, y) => { if (state.done) return; state.done = true; grenadeExplode(w2, w2.hero, skill, x, y, dir, empowered); };
      const g = spawnProjectile(w, {
        source: hero, team: hero.team, x: sx, y: sy, dir, speed: p.grenadeSpeed, r: 0.3, maxDist: d, passWalls: true, style: "skill", tags: { slot: skill.slot },
        onHitRaw: (w2, t) => { g.alive = false; boom(w2, t.x, t.y); return true; },
      });
      g.skillId = skill.id;
      g.size = 0.3;
      schedule(w, d / p.grenadeSpeed, (w2) => { if (!state.done) { g.alive = false; boom(w2, pt.x, pt.y); } });
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};
function grenadeExplode(world, hero, skill, x, y, dir, empowered) {
  if (!hero?.alive) return;
  const p = skill.params;
  const n = p.shards + (empowered ? p.empoweredShards : 0);
  const base = nextFloat(world.rng) * Math.PI * 2;
  const hitIds = new Set(), stunned = new Set();
  emitFx(world, skill, "release", { x, y, dir, empowered });
  for (let i = 0; i < n; i++) {
    const a = dir + base - Math.PI + (Math.PI * 2 * i) / n;
    skillProjectile(world, hero, skill, {
      x, y, dir: a, speed: p.shardSpeed, r: p.shardRadius, range: p.shardRange, pierce: 1, dmg: p.dmg.shard,
      each: (t) => { if (hitIds.has(t.id)) return { amp: p.repeatMultiplier - 1, attackEffect: p.dmg.shard.attackEffect * p.repeatMultiplier }; hitIds.add(t.id); return {}; }, // 規格 ApplyStrength
      onHit: (t) => { if (empowered && !stunned.has(t.id)) { stunned.add(t.id); applyStatus(world, t, "stun", { duration: p.stun, source: hero }); } },
    });
  }
}

/** 焰鞭（St_R_FlamingWhip）：向前甩火焰鞭造成火焰傷害、擊退並大幅緩速；施放其他記憶（迴避除外）時重置焰鞭冷卻。 */
export const flamingWhip = {
  ...ready,
  init(world, hero, skill) {
    hero.hooks.onCast.push((w, h, sk) => {
      if (sk.id === skill.id || !ACTIVE_SLOTS.includes(sk.slot) || h.skills[skill.slot] !== skill) return; // 規格：其他技能型別才重設（移動槽不算）
      if (skill.cooldownUntil > w.tick) { skill.cooldownUntil = w.tick; emitFx(w, skill, "proc", { x: h.x, y: h.y }); }
    });
  },
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "flamingWhip", (w) => {
      const dir = hero.dir;
      castComplete(w, hero, skill);
      schedule(w, p.delay, (w2) => {
        const h = w2.hero;
        if (!h?.alive) return;
        const area = polyArea(h.x, h.y, dir, p.poly); // 規格實際碰撞：八點多邊形
        strike(w2, h, skill, area.shape, p.dmg.whip, {
          dir, filter: area.filter, fx: { shape: { kind: "arc", x: h.x, y: h.y, r: p.radius, dir, halfArc: (p.arcDeg * Math.PI) / 360 } },
          each: (t) => ({ knockback: { dist: p.knockback, time: p.knockbackTime, dir: angleTo(h.x, h.y, t.x, t.y) } }), // 規格 useDirectionOfCast=0：從原點往外
          onHit: (t) => { if (t.alive) applyStatus(w2, t, "slow", { duration: p.slowTime, amount: p.slow, source: h }); },
        });
      });
    });
  },
  step: stepCast,
};

/** 凍痕（St_R_Frostbite）：接下來 2 次攻擊更快並強化：第 1 次追加寒冷傷害並給護盾，第 2 次追加更高的寒冷傷害（標為暴擊）。最多 8 秒；結束後才開始冷卻。 */
export const frostbiteEmpower = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !(skill.state.until > world.tick),
  init(world, hero, skill) {
    hero.hooks.onAttackEffect.push((w, h, target, info) => {
      const st = skill.state;
      if (!(st.until > w.tick) || h.skills[skill.slot] !== skill) return;
      if (st.lastTick !== w.tick) { // 同一 tick 的多個命中算同一次攻擊（本作假設）
        if (st.used >= 2) return;
        st.index = st.used++;
        st.lastTick = w.tick;
      }
      const p = skill.params;
      const strength = info.strength;
      if (st.index === 0) {
        if (info.type !== "basicSub") addShield(w, h, apValue(h, skill, p.shieldAp, p.shieldM) * strength, p.shieldTime);
        skillDamage(w, h, skill, target, { ...p.dmg.first, amp: strength - 1, proc: p.dmg.first.proc * strength }); // 規格：量與 proc 都乘事件強度
      } else {
        skillDamage(w, h, skill, target, { ...p.dmg.second, amp: strength - 1, proc: p.dmg.second.proc * strength, critFlag: true });
      }
      emitFx(w, skill, "stack", { x: target.x, y: target.y, index: st.index });
    });
  },
  use(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    lockCooldown(world, skill, p.duration);
    st.until = world.tick + ticks(p.duration);
    st.used = 0;
    st.lastTick = -1;
    addBuff(world, hero, "attackSpeed", p.haste / 100, p.duration, { key: "frostbite" });
    hero.skills.basic.cooldownUntil = 0;
    emit(world, "cast", { heroId: hero.id, skill: "frostbiteEmpower", x: hero.x, y: hero.y });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
    castComplete(world, hero, skill);
  },
  tick(world, hero, skill) {
    const st = skill.state;
    if (!st.until) return;
    if (world.tick >= st.until || (st.used >= 2 && world.tick > st.lastTick)) {
      st.until = 0;
      hero.buffs = hero.buffs.filter((b) => b.key !== "frostbite");
      emitFx(world, skill, "end", { x: hero.x, y: hero.y });
      startCooldown(world, skill, skill.params.cooldown);
    }
  },
  step() {},
};

/** 凜槌（St_R_GlacialHammer）：在前方砸下冰槌，造成寒冷傷害、擊飛並把敵人拉到身邊；槌頭正中的敵人受更高傷害（標為暴擊）。 */
export const glacialHammer = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "glacialHammer", (w) => {
      const dir = hero.dir;
      castComplete(w, hero, skill);
      const ox = hero.x, oy = hero.y; // 實例在建立時的位置（規格 cancelIfCasterDead=false：施放者死了也照樣落槌）
      schedule(w, p.delay, (w2) => {
        const h = w2.hero && w2.hero.id === hero.id ? w2.hero : hero;
        const cx = ox + Math.cos(dir) * p.centerAt, cy = oy + Math.sin(dir) * p.centerAt;
        const area = polyArea(ox, oy, dir, p.poly); // 規格主範圍：六點多邊形
        strike(w2, h, skill, area.shape, p.dmg.hammer, {
          dir, filter: area.filter, fx: { centerX: cx, centerY: cy, shape: { kind: "arc", x: ox, y: oy, r: p.radius, dir, halfArc: (p.arcDeg * Math.PI) / 360 } },
          // 規格：中心圓對目標 agentPosition 做 OverlapPoint（點在圓內），通過 +75% 並標記暴擊
          each: (t) => ({ knockup: p.knockup, ...(dist(t.x, t.y, cx, cy) <= p.centerRadius ? { amp: p.centerAmp, critFlag: true } : {}) }),
          onHit: (t) => { // 規格：拉到施放者身邊 0.5–1 格，0.75–1 秒
            if (!t.alive || t.unstoppable) return;
            const goal = p.pullGoal[0] + nextFloat(w2.rng) * (p.pullGoal[1] - p.pullGoal[0]);
            const time = p.pullTime[0] + nextFloat(w2.rng) * (p.pullTime[1] - p.pullTime[0]);
            const d = dist(t.x, t.y, h.x, h.y) - goal - t.r - h.r;
            if (d > 0.05) t.knock = { dir: angleTo(t.x, t.y, h.x, h.y), remaining: d, speed: d / time };
          },
        });
      });
    }, { post: ticks(p.post) });
  },
  step: stepCast,
};

/** 霜闊劍（St_R_GreatFrostSword）：召喚巨大的霜劍橫掃前方，造成寒冷傷害並擊退；只打中一個敵人時傷害大幅提高（標為暴擊）。 */
export const greatFrostSword = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.windup, "greatFrostSword", (w) => {
      const dir = hero.dir;
      const shape = { kind: "arc", x: hero.x, y: hero.y, r: p.radius, dir, halfArc: (p.arcDeg * Math.PI) / 360 };
      const single = victimsIn(w, hero, shape).length === 1;
      strike(w, hero, skill, shape, p.dmg.sword, {
        dir, fx: { single },
        each: () => ({ knockback: { dist: p.knockback, time: p.knockbackTime, dir }, hitstop: 0.06, ...(single ? { amp: p.singleTargetAmp, critFlag: true } : {}) }),
      });
      castComplete(w, hero, skill);
    }, { post: ticks(p.post) });
  },
  step: stepCast,
};

/** 點燼（St_R_Ignite）：對目標造成火焰傷害；目標已在燃燒時改為範圍爆炸（+50%、標為暴擊）。3 格充能，冷卻好時一次補滿。 */
export const igniteTarget = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !!aimTarget(world, hero, skill.params.range),
  init(world, hero, skill) { skill.refillAll = true; }, // 規格 addedCharges 99：充能一次補滿
  use(world, hero, skill) {
    const p = skill.params;
    const target = aimTarget(world, hero, p.range);
    hero.dir = angleTo(hero.x, hero.y, target.x, target.y);
    startCooldown(world, skill, p.cooldown);
    emit(world, "cast", { heroId: hero.id, skill: "igniteTarget", x: hero.x, y: hero.y, dir: hero.dir });
    emitFx(world, skill, "cast", { x: hero.x, y: hero.y, dir: hero.dir, tx: target.x, ty: target.y });
    castComplete(world, hero, skill); // 施放完成＝建立實例的當下、傷害之前（規格 OnCastComplete → OnCastCompleteBeforePrepare；B3：迴響鉚等才收得到這次的命中）
    if (elementStacks(target, "fire") > 0) {
      strike(world, hero, skill, { kind: "circle", x: target.x, y: target.y, r: p.burstRadius }, p.dmg.hit, { each: () => ({ amp: p.burstAmp, critFlag: true }) });
    } else {
      strike(world, hero, skill, { kind: "circle", x: target.x, y: target.y, r: 0.4 }, p.dmg.hit, { filter: (e) => e === target, dir: hero.dir });
    }
  },
  step() {},
};

/** 焚身（St_R_Immolation）：點燃自己 3.5 秒，分 5 次失去目前生命的 12%（不會致死）；期間移速提升，每 0.33 秒對周圍造成火焰傷害。 */
export const immolationAura = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !(skill.state.until > world.tick),
  use(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    lockCooldown(world, skill, p.duration);
    Object.assign(st, {
      until: world.tick + ticks(p.duration), sacrifice: hero.hp * p.sacrifice, selfLeft: p.selfTicks, nextSelf: world.tick,
      burnLeft: p.burnTicks, nextBurn: world.tick,
    });
    addBuff(world, hero, "moveSpeed", (p.speedBase + p.speedPerLevel * skill.level) / 100, p.duration, { key: "immolation" });
    emit(world, "cast", { heroId: hero.id, skill: "immolationAura", x: hero.x, y: hero.y });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, r: p.radius, seconds: p.duration });
    castComplete(world, hero, skill);
  },
  tick(world, hero, skill) {
    const st = skill.state;
    if (!st.until) return;
    const p = skill.params;
    const sacrificeTick = () => { st.selfLeft--; hero.hp = Math.max(1, hero.hp - st.sacrifice / p.selfTicks); }; // 規格 PureDamage 無視護甲／護盾；直接扣血（不給受擊無敵）
    if (st.selfLeft > 0 && world.tick >= st.nextSelf) { st.nextSelf += ticks(p.duration / p.selfTicks); sacrificeTick(); }
    if (st.burnLeft > 0 && world.tick >= st.nextBurn) {
      st.nextBurn += ticks(p.burnInterval);
      st.burnLeft--;
      strike(world, hero, skill, { kind: "circle", x: hero.x, y: hero.y, r: p.radius }, p.dmg.burn, { each: () => ({ tags: { dot: true } }) });
    }
    if (world.tick >= st.until) {
      while (st.selfLeft > 0) sacrificeTick();
      st.until = 0;
      emitFx(world, skill, "end", { x: hero.x, y: hero.y });
      startCooldown(world, skill, p.cooldown);
    }
  },
  step() {},
};

/**
 * 多人：勵嘯給隊友的增益——隊友每次攻擊效果，追加一筆算在怒吼者身上的傷害（一般份量，不是自己的 200%）。
 * 狀態 inspire_roar 記在隊友身上（{ until, ownerId, skillId, snap }）；掛點掛在隊友的英雄上（英雄重建會掉，怒吼者的 tick 每 tick 補掛）。
 */
function roarMateHook(mate) {
  if (mate.hmRoarAE) return;
  mate.hmRoarAE = true;
  mate.hooks.onAttackEffect.push((w, h, target, info) => {
    const st = h.statuses.inspire_roar, owner = st && st.until > w.tick ? heroById(w, st.ownerId) : null;
    if (!owner?.alive) return;
    const sk = Object.values(owner.skills).find((s) => s?.id === st.skillId) ?? st.snap;
    withHero(w, owner, () => skillDamage(w, owner, sk, target, { ...sk.params.dmg.bonus, amp: info.strength - 1, origin: { x: h.x, y: h.y } }));
  });
}

/** 勵嘯（St_R_Inspire）：怒吼鼓舞 4 秒：攻速提升，每次攻擊（攻擊效果）追加傷害；自己受到 200% 效果，範圍內的隊友（多人）是一般份量。重置普攻；結束後才開始冷卻。 */
export const inspireRoar = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !(skill.state.until > world.tick),
  init(world, hero, skill) {
    hero.hooks.onAttackEffect.push((w, h, target, info) => {
      if (!(skill.state.until > w.tick) || h.skills[skill.slot] !== skill) return;
      const p = skill.params;
      skillDamage(w, h, skill, target, { ...p.dmg.bonus, amp: info.strength * p.selfMultiplier - 1 });
    });
  },
  use(world, hero, skill) {
    const p = skill.params;
    lockCooldown(world, skill, p.duration);
    skill.state.until = world.tick + ticks(p.duration);
    addBuff(world, hero, "attackSpeed", ((p.hasteBase + p.hastePerLevel * skill.level) * p.selfMultiplier) / 100, p.duration, { key: "inspire" });
    for (const mate of matesOf(world, hero, hero, p.radius)) { // 多人：範圍內的隊友（規格：範圍內的有益目標各一個增益，不是施放者的沒有 selfMultiplier）
      addBuff(world, mate, "attackSpeed", (p.hasteBase + p.hastePerLevel * skill.level) / 100, p.duration, { key: "inspire" });
      mate.statuses.inspire_roar = { until: world.tick + ticks(p.duration), ownerId: hero.id, skillId: skill.id, snap: { id: skill.id, def: skill.def, params: skill.params, level: skill.level, slot: skill.slot, hitMods: [], onSkillHit: [] } };
      roarMateHook(mate);
      emitFx(world, skill, "buff", { x: mate.x, y: mate.y, r: p.radius, seconds: p.duration });
    }
    hero.skills.basic.cooldownUntil = 0;
    emit(world, "cast", { heroId: hero.id, skill: "inspireRoar", x: hero.x, y: hero.y });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, r: p.radius, seconds: p.duration });
    castComplete(world, hero, skill);
  },
  tick(world, hero, skill) {
    const st = skill.state;
    if (st.until && world.tick >= st.until) { st.until = 0; startCooldown(world, skill, skill.params.cooldown); }
    if (st.until) for (const mate of matesOf(world, hero)) if (mate.statuses.inspire_roar?.until > world.tick) roarMateHook(mate);
  },
  step() {},
};

export const RARE_HANDLERS = { annoyingBanner, blackArbalest, boneCrusher, chompBite, bladeStorm, darkGrenade, flamingWhip, frostbiteEmpower, glacialHammer, greatFrostSword, igniteTarget, immolationAura, inspireRoar };
