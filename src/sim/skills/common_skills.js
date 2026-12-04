// 常見技能（任何角色的 Q/W/E/R 都能裝）。數值照規格 docs/spec/SKILLS_ESSENCES.md「技能」表。
// 所有傷害走 skillDamage（帶上技能槽標記，所以鑲在這個槽的精華會作用）。
// 使用者指示：施放不影響移動 → 非位移類技能 allowMove: true。

import { emit, ticks, enemiesOf, schedule, moveEntity } from "../world.js";
import { angleTo, dist, clamp, rectHitsCircle, dist2 } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { shapeHits } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { applyStatus, elementStacks } from "../statuses.js";
import { addShield, heal } from "../combat.js";
import { aimAngle, currentAttackSpeed } from "../hero.js";
import { addBuff } from "../essences.js";
import { startCooldown, castComplete, skillDamage, skillReady, cutCooldownRatio, cutCooldownMaxRatio, growth, specDamage } from "./skill_common.js";
import { victimsIn, ready, cast, stepCast, dashAction, stepDash, easeOutQuad, emitFx, grantUnstoppable } from "./skill_kit.js";

const roundEven = (x) => { const f = Math.floor(x), d = x - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : f % 2 === 0 ? f : f + 1; };

export const backstep = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const aim = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    const sx = hero.x, sy = hero.y;
    emit(world, "cast", { heroId: hero.id, skill: "backstep", x: sx, y: sy, dir: aim });
    dashAction(world, hero, skill, slot, aim + Math.PI, p.distance, p.duration, { uncollidable: true, ease: (t) => t }); // 規格 Ai_C_BackStep：stepDuration 的不可碰撞（不是無敵）
    hero.dir = aim;
    for (let i = 0; i < p.bombs; i++) {
      const d = p.landSpread[i] ?? 3;
      const bx = sx + Math.cos(aim) * d, by = sy + Math.sin(aim) * d;
      const flight = d / p.bombSpeed;
      schedule(world, p.bombGap * i, (w) => emit(w, "bomb.throw", { fromX: sx, fromY: sy, x: bx, y: by, seconds: flight }));
      schedule(world, p.bombGap * i + flight, (w) => {
        emit(w, "bomb.explode", { x: bx, y: by, r: p.bombRadius });
        emitFx(w, skill, "strike", { shape: { kind: "circle", x: bx, y: by, r: p.bombRadius } });
        for (const t of victimsIn(w, hero, { kind: "circle", x: bx, y: by, r: p.bombRadius })) {
          skillDamage(w, hero, skill, t, { ...p.dmg.bomb, origin: { x: bx, y: by }, knockback: { dist: p.knockback, time: p.knockbackTime }, hitstop: 0.04 });
          applyStatus(w, t, "stun", { duration: p.stun, source: hero });
        }
      });
    }
    addBuff(world, hero, "moveSpeed", (p.speedBase + p.speedPerLevel * skill.level) / 100, p.speedTime, { key: "backstep" });
    castComplete(world, hero, skill);
  },
  step: stepDash,
};

/**
 * 墨矢（skill.0004，規格 COMMON_LIGHT_AND_DARK.md）：通道 0.05 秒；方向投射物從前方 1 格起步、長 12、半徑 1、穿地形；
 * 初速 40 以每秒 30 減到 20。建立時擲骰（×100 < 暴擊％）決定強化：冷卻縮減最大冷卻 ×0.5、每擊放大 0.8 並標暴擊。
 * 每擊 2.45 AD 物理暗屬性、攻擊效果強度 1；命中次數 > 穿透數 2 才消失（最多 3 次）。
 */
export const inkBolt = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    const empower = nextFloat(world.rng) * 100 < hero.stats.critChance * 100;
    startCooldown(world, skill, p.cooldown);
    if (empower) cutCooldownMaxRatio(world, skill, p.empowerCooldownCut);
    cast(world, hero, skill, slot, p.channel, "inkBolt", (w) => {
      const dir = hero.dir;
      let hits = 0;
      spawnProjectile(w, {
        source: hero, team: hero.team, x: hero.x + Math.cos(dir) * p.startOffset, y: hero.y + Math.sin(dir) * p.startOffset, dir,
        speed: p.speed, maxSpeed: p.speed, accel: -p.decel, minSpeed: p.endSpeed,
        r: p.radius, maxDist: p.length, pierce: true, passWalls: true, damage: 0, style: "inkBolt",
        tags: { slot: skill.slot }, onHitRaw: (w2, t) => {
          if (hits > p.pierceCount) return false;
          hits++;
          skillDamage(w2, hero, skill, t, { ...p.dmg.bolt, amp: empower ? p.empowerAmp : 0, critFlag: empower, dir, hitstop: 0.04 });
          return true;
        },
      });
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

/**
 * 黯樁（skill.0005，規格 COMMON_LIGHT_AND_DARK.md）：0.175 秒後矩形 2.5×6.5（中心前 3.25）；2.3 AD 魔法暗屬性、攻擊效果 1。
 * 目標有護盾（>0.0001）→ 對盾 ×2 並標暴擊；強化（同墨矢擲骰）→ 放大 1、標暴擊、每擊回復 0.2 AD（g×0.5）。
 * 每擊：暈眩 0.45 秒，0.075 秒（EaseOutQuad）拉到施放軸線上的投影點（+隨機 0.35 偏移）。施放後搖 0.125 秒。
 */
export const duskStake = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const dir = (hero.dir = aimAngle(hero));
    const empower = nextFloat(world.rng) * 100 < hero.stats.critChance * 100;
    startCooldown(world, skill, p.cooldown);
    emit(world, "cast", { heroId: hero.id, skill: "duskStake", x: hero.x, y: hero.y, dir });
    const ox = hero.x, oy = hero.y;
    schedule(world, p.delay, (w) => {
      const shape = { kind: "rect", x: ox, y: oy, dir, offset: p.offset, length: p.length, width: p.width };
      emitFx(w, skill, "strike", { shape });
      for (const t of victimsIn(w, hero, shape)) {
        const shielded = (t.shields ?? []).reduce((s, x) => s + x.amount, 0) > 0.0001;
        skillDamage(w, hero, skill, t, { ...p.dmg.stake, amp: empower ? p.empowerAmp : 0, critFlag: empower || shielded, shieldAmp: shielded ? 1 + p.shieldAmp : 1, dir, hitstop: 0.05 });
        applyStatus(w, t, "stun", { duration: p.stun, source: hero });
        // 拉到施放軸線上（投影點＋單位球隨機 ×0.35），0.075 秒 EaseOutQuad；不可阻擋的目標不受位移
        if (!t.unstoppable && t.alive) {
          const along = (t.x - ox) * Math.cos(dir) + (t.y - oy) * Math.sin(dir);
          const ja = nextFloat(w.rng) * Math.PI * 2, jr = Math.sqrt(nextFloat(w.rng)) * p.pullJitter;
          const tx = ox + Math.cos(dir) * along + Math.cos(ja) * jr, ty = oy + Math.sin(dir) * along + Math.sin(ja) * jr;
          const d = dist(t.x, t.y, tx, ty);
          if (d > 0.01) t.knock = { dir: angleTo(t.x, t.y, tx, ty), remaining: d, speed: d / p.pullTime };
        }
        if (empower) heal(w, hero, specDamage(hero, skill, p.empowerHeal), "duskStake");
      }
    });
    hero.action = { kind: "cast", slot, t: 0, duration: ticks(p.delay + p.post), allowMove: true, fire() {}, fired: true };
    castComplete(world, hero, skill);
  },
  step: stepCast,
};

export const frostFan = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "frostFan", (w) => {
      const dir = hero.dir;
      addShield(w, hero, hero.stats.abilityPower * p.shieldApRatio * growth(skill, 0.75), p.shieldTime);
      schedule(w, p.delay, (w2) => {
        const shape = { kind: "arc", x: hero.x, y: hero.y, r: p.radius, dir, halfArc: (p.arcDeg * Math.PI) / 360 };
        emitFx(w2, skill, "strike", { shape });
        for (const t of victimsIn(w2, hero, shape)) {
          const chilled = elementStacks(t, "cold") > 0;
          skillDamage(w2, hero, skill, t, { ...p.dmg.fan, amp: chilled ? p.chilledAmp : 0, critFlag: chilled, knockback: { dist: p.knockback, time: p.knockbackTime }, dir });
          if (chilled) applyStatus(w2, t, "root", { duration: p.root, source: hero });
        }
      });
      castComplete(w, hero, skill);
    }, { post: ticks(p.post) });
  },
  step: stepCast,
};

export const glacierStomp = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "glacierStomp", (w) => {
      castComplete(w, hero, skill); // 施放完成＝建立實例的當下、傷害之前（規格 AbilityTrigger.OnCastComplete → OnCastCompleteBeforePrepare；B3：迴響鉚等「施放後」精華才收得到這次的命中）
      const shape = { kind: "circle", x: hero.x, y: hero.y, r: p.radius };
      emitFx(w, skill, "strike", { shape });
      for (const t of victimsIn(w, hero, shape)) {
        skillDamage(w, hero, skill, t, { ...p.dmg.stomp, hitstop: 0.05 });
        applyStatus(w, t, "stun", { duration: p.stun, source: hero });
        addShield(w, hero, (hero.stats.abilityPower * p.shieldApRatio + Math.max(0, hero.maxHp - hero.baseMaxHp) * p.shieldBonusHp) * growth(skill, 0.75), p.shieldTime);
      }
    }, { post: ticks(p.post) });
  },
  step: stepCast,
};

/**
 * 緋痕（skill.0008，規格 COMMON_TRAIL_BLEED.md）：重置普攻並給 8 秒攻擊強化（狀態存續時鎖施放與冷卻：冷卻在強化結束後才開始）。
 * 消耗路徑：(1) 普攻開始時預留額度 → 該次普攻的攻擊效果命中都上出血，命中後（或 1.5 秒未命中）強化結束；
 *          (2) 尚未預留時，任何其他攻擊效果命中（強度 > 0）直接消耗。
 * 出血：先施加 70% 緩速；拍數 roundEven(7＋等級)；每拍先等 0.15 秒，當下的 4.6 AP ×(1/拍數)×強度 魔法傷害，
 *       觸發係數首拍 1、其餘 0.25（皆 ×強度）。連鎖傷害（同一事件鏈，不再觸發命中效果）。
 */
export const crimsonMark = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !(skill.state.activeUntil > world.tick),
  init(world, hero, skill) {
    const st = skill.state;
    // 普攻開始：預留額度（假設：遠程普攻的彈體最多飛 1.5 秒）
    hero.hooks.onBasic.push((w) => { if (st.activeUntil > w.tick && !st.reservedUntil) { st.reservedUntil = w.tick + ticks(1.5); st.reservedHit = new Set(); } });
    hero.hooks.onHit.push((w, h, target, hit) => {
      if (!(st.activeUntil > w.tick) || hit.tags?.proc) return;
      const strength = hit.tags?.basic ? hit.tags.effect ?? 1 : hit.tags?.effect ?? 0;
      if (!(strength > 0.001)) return;
      if (hit.tags?.basic && st.reservedUntil) {
        if (st.reservedHit.has(target.id)) return;
        st.reservedHit.add(target.id);
        applyBleed(w, h, skill, target, strength);
        st.endAt = w.tick; // 這次普攻（同一 tick 的所有命中）結算完就結束
      } else if (!st.reservedUntil) {
        applyBleed(w, h, skill, target, strength);
        endCrimson(w, h, skill);
      }
    });
  },
  use(world, hero, skill) {
    const p = skill.params, st = skill.state;
    hero.skills.basic.cooldownUntil = 0;
    st.activeUntil = world.tick + ticks(p.window);
    st.reservedUntil = 0; st.endAt = 0;
    hero.bleedEmpowerUntil = st.activeUntil; // 介面提示用
    emit(world, "cast", { heroId: hero.id, skill: "crimsonMark", x: hero.x, y: hero.y });
    emitFx(world, skill, "cast", { x: hero.x, y: hero.y, dir: hero.dir });
    castComplete(world, hero, skill);
  },
  tick(world, hero, skill) {
    const st = skill.state;
    if (!st.activeUntil) return;
    if ((st.endAt && world.tick > st.endAt) || world.tick >= st.activeUntil || (st.reservedUntil && world.tick >= st.reservedUntil)) endCrimson(world, hero, skill);
  },
  step() {},
};
function endCrimson(world, hero, skill) {
  const st = skill.state;
  st.activeUntil = 0; st.reservedUntil = 0; st.endAt = 0;
  hero.bleedEmpowerUntil = 0;
  startCooldown(world, skill, skill.params.cooldown); // 規格 lockCooldownUntilKilled：強化結束才開始冷卻
}
function applyBleed(world, hero, skill, target, strength) {
  const p = skill.params;
  const n = roundEven(p.bleedTicksBase + skill.level);
  if (!target.unstoppable) applyStatus(world, target, "slow", { duration: p.bleedGap * n, amount: p.slow, source: hero });
  emitFx(world, skill, "strike", { shape: { kind: "circle", x: target.x, y: target.y, r: target.r + 0.6 }, targetId: target.id, seconds: p.bleedGap * n }); // targetId／seconds：流血畫面跟著目標、持續整段（稽核 B16）
  emit(world, "status", { targetId: target.id, status: "bleed", on: true });
  for (let i = 0; i < n; i++) {
    schedule(world, p.bleedGap * (i + 1), (w) => {
      if (!target.alive) return;
      skillDamage(w, hero, skill, target, { ...p.dmg.bleed, ap: (p.dmg.bleed.ap / n) * strength, proc: (i === 0 ? p.firstProc : p.laterProc) * strength, tags: { bleedTick: i } });
      if (i === n - 1) emit(w, "status", { targetId: target.id, status: "bleed", on: false });
    });
  }
}

/**
 * 霜牙雙掃（skill.0010，規格 COMMON_ICE.md）：兩段（第二段在 2.5 秒內再按，冷卻 0）。每段：通道 0.1 秒 → 沿施放方向
 * 位移 2.2 格 0.12 秒，建立 0.03 秒後判定扇形；魔法寒冷傷害、暈眩（0.5／1 秒）、吸血 12%。
 * 擊退距離 × lerp(2 → 0.8／0.7, clamp(距離/4, 0, 1))。
 */
export const frostFang = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    skill.state.recastUntil = world.tick + ticks(p.recastWindow);
    stage(world, hero, skill, slot, 0);
  },
  recast(world, hero, skill) {
    skill.state.recastUntil = 0;
    stage(world, hero, skill, skill.slot, 1);
  },
  step(world, hero, skill) { (hero.action.kind === "dash" ? stepDash : stepCast)(world, hero, skill); },
};

/** 霜牙的擊退距離（規格 iceClawKnockback）。 */
export const frostFangKnockback = (s, distance) => s.knockback * (s.kbStart + (s.kbEnd - s.kbStart) * clamp(distance / s.kbFar, 0, 1));

function stage(world, hero, skill, slot, index) {
  const p = skill.params;
  const s = p.stages[index];
  hero.dir = aimAngle(hero);
  cast(world, hero, skill, slot, p.channel, "frostFang", (w) => {
    const dir = hero.dir;
    emit(w, "cast", { heroId: hero.id, skill: "frostFang", x: hero.x, y: hero.y, dir, stage: index });
    dashAction(w, hero, skill, slot, dir, p.dash, p.dashTime);
    schedule(w, p.hitDelay, (w2) => {
      const shape = { kind: "arc", x: hero.x, y: hero.y, r: s.radius, dir, halfArc: (s.arcDeg * Math.PI) / 360 };
      emitFx(w2, skill, "strike", { shape, stage: index });
      for (const t of victimsIn(w2, hero, shape)) {
        const r = skillDamage(w2, hero, skill, t, { ...(index === 0 ? p.dmg.first : p.dmg.second), knockback: { dist: frostFangKnockback(s, dist(hero.x, hero.y, t.x, t.y)), dir, time: s.knockbackTime }, dir, hitstop: 0.05 });
        applyStatus(w2, t, "stun", { duration: s.stun, source: hero });
        if (r) heal(w2, hero, r.amount * p.lifesteal, "frostFang");
      }
    });
    castComplete(w, hero, skill);
  });
}

/**
 * 雙衡劍（skill.0011，規格 COMMON_MELEE_GUARD.md）：施放時 2 AD ≥ 2 AP → 物理分支（攻擊效果 1），否則魔法分支（0）；無元素。
 * 建立後沿施放方向位移 2.25 格 0.15 秒（EaseOutQuad），實例建立 0.05 秒後判定 180° 半圓（半徑 5，跟著角色當下位置；規格 11 點輪廓）。
 */
export const twinBalance = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    const physical = specDamage(hero, skill, p.dmg.physical) >= specDamage(hero, skill, p.dmg.magic);
    emit(world, "cast", { heroId: hero.id, skill: "twinBalance", x: hero.x, y: hero.y, dir, physical });
    dashAction(world, hero, skill, slot, dir, p.dash, p.dashTime);
    castComplete(world, hero, skill); // 施放完成＝建立實例的當下、傷害之前（規格 AbilityTrigger.OnCastComplete → OnCastCompleteBeforePrepare；B3：迴響鉚等「施放後」精華才收得到這次的命中）
    schedule(world, p.delay, (w2) => {
      const shape = { kind: "arc", x: hero.x, y: hero.y, r: p.radius, dir, halfArc: (p.arcDeg * Math.PI) / 360 };
      emitFx(w2, skill, "strike", { shape, physical, halfArc: shape.halfArc }); // halfArc：畫面照真正的判定角度畫（custom/arc-sweep）
      for (const t of victimsIn(w2, hero, shape)) skillDamage(w2, hero, skill, t, { ...(physical ? p.dmg.physical : p.dmg.magic), dir, hitstop: 0.05 });
    });
  },
  step: stepDash,
};

export const wallBreaker = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "wallBreaker", (w) => {
      castComplete(w, hero, skill); // 施放完成＝建立實例的當下、傷害之前（規格 AbilityTrigger.OnCastComplete → OnCastCompleteBeforePrepare；B3：迴響鉚等「施放後」精華才收得到這次的命中）
      const dir = hero.dir;
      const shape = { kind: "rect", x: hero.x, y: hero.y, dir, offset: p.offset + p.length / 2, length: p.length, width: p.width };
      emitFx(w, skill, "strike", { shape });
      for (const t of victimsIn(w, hero, shape)) {
        skillDamage(w, hero, skill, t, { ...p.dmg.slam, dir, hitstop: 0.07 });
        if (t.unstoppable) { skillDamage(w, hero, skill, t, { ...p.dmg.slam, ap: p.dmg.slam.ap * p.immuneMultiplier, dir }); continue; }
        applyStatus(w, t, "stun", { duration: p.stun, source: hero });
        t.knock = { dir, remaining: p.knockback, speed: p.knockbackSpeed, onWall: (w2) => { emit(w2, "wall.slam", { x: t.x, y: t.y }); skillDamage(w2, hero, skill, t, { ...p.dmg.slam, dir, hitstop: 0.06 }); } };
      }
    }, { post: ticks(p.post) });
  },
  step: stepCast,
};

/**
 * 疾掠（skill.0019，規格 COMMON_MELEE_GUARD.md）：位移 5.5 格 0.22 秒（EaseOutQuad、穿地形），期間不可阻擋（不是無敵）。
 * 矩形 1.5×2.5（偏移 0.61）沿路掃，每個目標一次 2.2 AD 物理、攻擊效果 0.5；第一次命中縮減冷卻（最大冷卻 ×0.4）。
 */
export const swiftSlash = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    const hitIds = [];
    let refunded = false;
    emit(world, "cast", { heroId: hero.id, skill: "swiftSlash", x: hero.x, y: hero.y, dir });
    grantUnstoppable(world, hero, p.duration);
    const sweep = (w) => {
      for (const t of enemiesOf(w, hero.team)) {
        if (hitIds.includes(t.id) || !rectHitsCircle(hero.x, hero.y, dir, p.boxOffset, p.boxLength, p.boxWidth, t.x, t.y, t.r)) continue;
        hitIds.push(t.id);
        const r = skillDamage(w, hero, skill, t, { ...p.dmg.slash, dir, hitstop: 0.04 });
        if (r && !refunded) { refunded = true; cutCooldownMaxRatio(w, skill, p.firstHitCooldownCut); }
      }
    };
    castComplete(world, hero, skill); // 施放完成＝建立實例的當下、傷害之前（規格 AbilityTrigger.OnCastComplete → OnCastCompleteBeforePrepare；B3：迴響鉚等「施放後」精華才收得到這次的命中）
    sweep(world); // 寬限 0：開始位移就判定
    dashAction(world, hero, skill, slot, dir, p.distance, p.duration, {
      onTick: sweep,
      onEnd: (w) => { emit(w, "thrust", { heroId: hero.id, x: hero.x - Math.cos(dir) * p.distance, y: hero.y - Math.sin(dir) * p.distance, dir, length: p.distance + 1, width: p.boxWidth, hits: hitIds.length }); },
    });
  },
  step: stepDash,
};

/**
 * 迴刃（skill.0020，規格 COMMON_MELEE_GUARD.md）：3.5 秒旋轉（可移動），半徑 3.5 跟著角色；每拍 1.2 AD 物理持續傷害、
 * 觸發係數 0.5、攻擊效果 0.35，間隔 0.48 / max(1, 攻速倍率)，首拍立即。0.75 秒後可再按停止。
 * 規格 lockCooldownUntilKilled：旋轉結束（到期或再按）才開始冷卻。
 */
export const whirlBlade = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !(skill.state.spinning),
  use(world, hero, skill, slot) {
    const p = skill.params;
    skill.state.spinning = true;
    skill.state.recastUntil = world.tick + ticks(p.duration);
    skill.state.recastOpen = world.tick + ticks(p.recastAfter);
    hero.action = { kind: "spin", slot, t: 0, duration: ticks(p.duration), allowMove: true, nextHit: 0 };
    emit(world, "cast", { heroId: hero.id, skill: "whirlBlade", x: hero.x, y: hero.y, seconds: p.duration });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
    castComplete(world, hero, skill);
  },
  // 再按要等多久（只給 HUD 看，src/ui/hud.js；回傳 { at：可以再按的 tick, total：這段等待的總 tick }）
  recastWait: (world, hero, skill) => ({ at: skill.state.recastOpen ?? 0, total: ticks(skill.params.recastAfter) }),
  recast(world, hero, skill) {
    if (world.tick < skill.state.recastOpen) return;
    if (hero.action?.kind === "spin" && hero.action.slot === skill.slot) hero.action = null;
    endWhirl(world, hero, skill);
  },
  tick(world, hero, skill) {
    // 動作被打斷（暈眩、換招）也要結束旋轉並開始冷卻
    if (skill.state.spinning && !(hero.action?.kind === "spin" && hero.action.slot === skill.slot)) endWhirl(world, hero, skill);
  },
  step(world, hero, skill) {
    const p = skill.params;
    const a = hero.action;
    a.t++;
    if (a.t >= a.nextHit) {
      const interval = p.interval / Math.max(1, currentAttackSpeed(world, hero));
      a.nextHit = a.t + Math.max(1, ticks(interval));
      const ry = p.radius * (p.ellipseY ?? 1); // 判定是上下較扁的橢圓（使用者 2026-12-04：配合飛刃圓舞的橢圓特效，上下範圍稍微調小）
      emit(world, "spin.tick", { heroId: hero.id, x: hero.x, y: hero.y, r: p.radius, ry });
      for (const t of victimsIn(world, hero, { kind: "ellipse", x: hero.x, y: hero.y, r: p.radius, rx: p.radius, ry })) {
        skillDamage(world, hero, skill, t, { ...p.dmg.spin, dir: angleTo(hero.x, hero.y, t.x, t.y), tags: { dot: true } });
      }
    }
    if (a.t >= a.duration) { hero.action = null; endWhirl(world, hero, skill); }
  },
};
function endWhirl(world, hero, skill) {
  if (!skill.state.spinning) return;
  skill.state.spinning = false;
  skill.state.recastUntil = 0;
  startCooldown(world, skill, skill.params.cooldown);
  emit(world, "spin.end", { heroId: hero.id });
}
