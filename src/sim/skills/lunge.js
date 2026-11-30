// 躍刺（規格 skill.0081）：冷卻 6、往游標衝刺（最遠 4.5、速度 25），途中不可阻擋＋不可碰撞，重置普攻。
// 抵達後找 r3.5 內最近敵人，在 ±25° 試 10 個角度挑能刺中最多敵人的方向（最近者加分）；
// 刺擊矩形寬 0.75 × 長 4.5：2 AD 物理（攻擊效果強度 1）。有命中 → 迴避冷卻縮減（最大冷卻 × 0.6）。r3.5 內沒敵人就不刺。

import { emitFx, grantUnstoppable } from "./skill_kit.js";
import { emit, ticks, enemiesOf, nearestEnemyOf } from "../world.js";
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
    // 規格：不可碰撞＋不可阻擋（實例銷毀時清理）。不可碰撞沿用本作慣例以無敵表示（同迴避）；不可阻擋另給
    hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + travel + 4);
    hero.dodgeInvuln = false;
    grantUnstoppable(world, hero, (travel + 4) / 60);
    hero.phasing = true;
    startCooldown(world, skill, p.cooldown);
    hero.skills.basic.cooldownUntil = 0;
    emit(world, "cast", { heroId: hero.id, skill: "lunge", x: hero.x, y: hero.y, dir, distance: d });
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
  const victims = enemiesOf(world, hero.team)
    .filter((e) => rectHitsCircle(hero.x, hero.y, dir, off, len, wid, e.x, e.y, e.r))
    .sort((a, b) => dist2(hero.x, hero.y, a.x, a.y) - dist2(hero.x, hero.y, b.x, b.y));
  emit(world, "thrust", { heroId: hero.id, x: hero.x, y: hero.y, dir, length: len, width: wid, hits: victims.length });
  emitFx(world, skill, "strike", { shape: { kind: "rect", x: hero.x, y: hero.y, dir, offset: len / 2, length: len, width: wid } });
  for (const target of victims) skillDamage(world, hero, skill, target, { ...p.dmg.thrust, dir, origin: { x: hero.x, y: hero.y }, hitstop: 0.08 });
  // 規格：比例縮減（最大冷卻 × 0.6），忽略配置的縮減限制
  if (victims.length && hero.skills.movement) cutCooldownMaxRatio(world, hero.skills.movement, p.movementCooldownCut);
}
