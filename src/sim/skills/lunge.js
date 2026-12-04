// 躍刺（規格 skill.0081）：冷卻 6、往游標衝刺（最遠 4.5、速度 25），途中不可阻擋＋不可碰撞（不是無敵），重置普攻。
// 抵達後找 r3.5 內最近敵人，在 ±25° 試 10 個角度挑能刺中最多敵人的方向（最近者加分）；
// 刺擊矩形寬 0.75 × 長 4.5：2 AD 物理（攻擊效果強度 1）。有命中 → 迴避冷卻縮減（最大冷卻 × 0.6）。r3.5 內沒敵人就不刺。

import { grantUncollidable } from "../uncollidable.js";
import { emitFx, grantUnstoppable } from "./skill_kit.js";
import { emit, ticks, enemiesOf, nearestEnemyOf, schedule } from "../world.js";
import { dealDamage } from "../combat.js";
import { moveEntity } from "../world.js";
import { rectHitsCircle, clamp, dist, angleTo, dist2 } from "../geometry.js";
import { startCooldown, cutCooldownMaxRatio, castComplete, skillDamage, skillReady } from "./skill_common.js";

export const lunge = {
  canUse(world, hero, skill) {
    return skillReady(world, skill);
  },

  use(world, hero, skill, slot) {
    const p = skill.params;
    const { ax, ay } = hero.input;
    const d = clamp(dist(hero.x, hero.y, ax, ay), 0.5, p.maxDistance);
    const dir = angleTo(hero.x, hero.y, ax, ay);
    const travel = Math.max(2, Math.round(ticks(d / p.speed)));
    hero.action = { kind: "lunge", slot, dir, t: 0, travel, distance: d, phase: "travel", allowMove: false };
    hero.dir = dir;
    // 規格 Ai_Q_Lunge：不可碰撞＋不可阻擋（實例銷毀時清理；不是無敵，src/sim/uncollidable.js）
    grantUncollidable(world, hero, travel + 4);
    grantUnstoppable(world, hero, (travel + 4) / 60);
    hero.phasing = true;
    startCooldown(world, skill, p.cooldown);
    hero.skills.basic.cooldownUntil = 0;
    // 星座「連突」（規格 star.0196）：迴避後 chainWindow 秒內施放的躍刺會強化（施放時就用掉這次迴避，打沒打到都一樣）
    if (p.star?.chain) {
      const at = hero.dodgeStartTick ?? -1e9;
      skill.state.chainArmed = at !== skill.state.chainDodge && world.tick < at + ticks(p.star.chainWindow);
      if (skill.state.chainArmed) skill.state.chainDodge = at;
    }
    emit(world, "cast", { heroId: hero.id, skill: "lunge", x: hero.x, y: hero.y, dir, distance: d });
    for (const fn of hero.hooks.onDisplace) fn(world, hero, { kind: "dash", friendly: true }); // 規格：友方位移（疾影之鋒等「衝刺後」效果）
    emitFx(world, skill, "dash", { x: hero.x, y: hero.y, dir, distance: d, seconds: travel / 60 }); // 演出：位移殘影（pixelfx 配方）
    castComplete(world, hero, skill); // 施放完成＝建立實例的當下、傷害之前（規格 AbilityTrigger.OnCastComplete → OnCastCompleteBeforePrepare；B3：迴響鉚等「施放後」精華才收得到這次的命中）
  },

  step(world, hero, skill) {
    const a = hero.action;
    a.t++;
    if (a.phase === "travel") {
      const step = a.distance / a.travel;
      moveEntity(world, hero, Math.cos(a.dir) * step, Math.sin(a.dir) * step);
      if (a.t >= a.travel) {
        hero.phasing = false;
        thrust(world, hero, skill, a.dir);
        a.phase = "recover";
        a.t = 0;
      }
    } else if (a.t >= ticks(0.1)) {
      hero.action = null;
    }
  },
};

function thrust(world, hero, skill, travelDir) {
  const p = skill.params;
  const chain = p.star?.chain && skill.state.chainArmed; // 連突：這一次躍刺強化了沒（一次施放只看一次）
  if (p.star?.chain) skill.state.chainArmed = false;
  const len = p.thrustLength, wid = p.thrustWidth, off = len / 2;
  const nearest = nearestEnemyOf(world, hero.team, hero.x, hero.y, p.seekRadius);
  // 規格：落地後 r3.5 內沒有敵人 → 不刺擊，直接結束
  if (!nearest) return;
  let dir = travelDir;
  {
    const center = angleTo(hero.x, hero.y, nearest.x, nearest.y);
    let bestScore = -Infinity;
    const enemies = enemiesOf(world, hero.team);
    for (let i = 0; i < 10; i++) {
      const offset = -25 + (50 * i) / 9;
      const angle = center + (offset * Math.PI) / 180;
      let score = -Math.abs(offset / 25) * 0.5;
      for (const e of enemies) if (rectHitsCircle(hero.x, hero.y, angle, off, len, wid, e.x, e.y, e.r)) score += e === nearest ? 3 : 1;
      if (score > bestScore) { bestScore = score; dir = angle; } // 嚴格較高才取代：同分保留較早的角度
    }
  }
  hero.dir = dir;
  const sorted = enemiesOf(world, hero.team)
    .filter((e) => rectHitsCircle(hero.x, hero.y, dir, off, len, wid, e.x, e.y, e.r))
    .sort((a, b) => dist2(hero.x, hero.y, a.x, a.y) - dist2(hero.x, hero.y, b.x, b.y));
  const victims = p.star?.singleTargetOnly ? sorted.slice(0, 1) : sorted; // 星座「一點突」：只處理排第一的目標
  emit(world, "thrust", { heroId: hero.id, x: hero.x, y: hero.y, dir, length: len, width: wid, hits: victims.length });
  emitFx(world, skill, "strike", { shape: { kind: "rect", x: hero.x, y: hero.y, dir, offset: len / 2, length: len, width: wid } });
  let first = null;
  for (const target of victims) {
    // 一點突：同一下把目標從英雄位置往外擊退
    const knock = p.star?.singleTargetOnly ? { knockback: { dist: p.star.knockDist, time: p.star.knockTime, dir: angleTo(hero.x, hero.y, target.x, target.y) } } : {};
    const r = skillDamage(world, hero, skill, target, { ...p.dmg.thrust, dir, origin: { x: hero.x, y: hero.y }, hitstop: 0.08, ...knock });
    if (r && !first) first = { target, amount: r.amount };
  }
  if (chain && first) phantomStabs(world, hero, skill, first.target, first.amount);
  // 規格：比例縮減（最大冷卻 × 0.6），忽略配置的縮減限制
  if (victims.length && hero.skills.movement) cutCooldownMaxRatio(world, hero.skills.movement, p.movementCooldownCut);
}

/**
 * 連突的幻影連刺（規格 aux_0006）：第一個被刺中的目標周圍 chainRadius 格內最多 chain 個敵人（依距離，含它自己；不足時重複第一個），
 * 依序每 chainInterval 秒刺一次（第一刺立刻），每刺＝那一下傷害 × chainRatio 的純傷害並觸發攻擊效果。
 * 目標已死就換成上一刺位置附近最近的活敵人（之後指向它的也一起換）；找不到就略過那一刺。
 * 傷害不帶技能槽：不吃躍刺自己的增傷（一點突、傳承之突）。
 */
function phantomStabs(world, hero, skill, victim, amount) {
  const st = skill.params.star;
  const R = st.chainRadius;
  const around = (x, y) => enemiesOf(world, hero.team).filter((e) => e.alive && dist(x, y, e.x, e.y) <= R + e.r).sort((a, b) => dist2(x, y, a.x, a.y) - dist2(x, y, b.x, b.y));
  const targets = around(victim.x, victim.y).slice(0, Math.round(st.chain));
  if (!targets.length) return;
  while (targets.length < Math.round(st.chain)) targets.push(targets[0]);
  const stab = (w, i, last) => {
    for (; i < targets.length; i++) {
      let t = targets[i];
      if (!t.alive) {
        const sub = around(last.x, last.y)[0];
        if (!sub) continue;
        for (let j = i + 1; j < targets.length; j++) if (targets[j] === t) targets[j] = sub;
        t = targets[i] = sub;
      }
      dealDamage(w, { source: hero, target: t, base: amount * st.chainRatio, type: "true", proc: 1, tags: { effect: 1, starExtra: true } });
      emitFx(w, skill, "proc", { x: t.x, y: t.y });
      const pos = { x: t.x, y: t.y };
      if (i + 1 < targets.length) schedule(w, st.chainInterval, (w2) => stab(w2, i + 1, pos));
      return;
    }
  };
  stab(world, 0, { x: victim.x, y: victim.y });
}
