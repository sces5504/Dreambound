// 迎刃（規格 skill.0110）：冷卻 10。舉刀格擋 0.6 秒，擋下正面（點積 > 0）的攻擊。
// 首次格擋：0.75 秒無敵；對前方反擊區（約 x ±4.11、y −1.68~8）內依距離排序的 4+等級 個敵人各射一把追蹤飛刃：
// 速度 50、3.6 AP 魔法（g×0.5）、擊退 1.25（0.25 秒）、暈眩 1.25 秒；冷卻剩餘縮減 50%；先鋒權重置。
// 從天而降的地面範圍攻擊（unblockable）無法格擋。格擋期間可移動（使用者指示）。

import { emitFx } from "./skill_kit.js";
import { emit, ticks, enemiesOf } from "../world.js";
import { dist2, rectHitsCircle } from "../geometry.js";
import { aimAngle } from "../hero.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { startCooldown, castComplete, skillReady, cutCooldownMaxRatio, growth, specDamage } from "./skill_common.js";

export const riposte = {
  canUse(world, hero, skill) {
    return skillReady(world, skill);
  },

  use(world, hero, skill, slot) {
    const p = skill.params;
    const dir = aimAngle(hero);
    hero.dir = dir;
    startCooldown(world, skill, p.cooldown);
    hero.action = { kind: "guard", slot, t: 0, duration: ticks(p.guardTime), allowMove: true };
    hero.guard = {
      until: world.tick + ticks(p.guardTime), dir, halfArc: (p.arcDeg * Math.PI) / 360, succeeded: false, checkSource: true,
      onBlock: (w, h, hit) => onBlock(w, h, skill, hit),
    };
    emit(world, "cast", { heroId: hero.id, skill: "riposte", x: hero.x, y: hero.y, dir });
    emitFx(world, skill, "cast", { x: hero.x, y: hero.y, dir, halfArc: hero.guard.halfArc }); // halfArc：畫面照真正的格擋角度畫扇形（custom/guard-arc）
    castComplete(world, hero, skill);
  },

  step(world, hero) {
    const a = hero.action;
    if (++a.t >= a.duration) {
      hero.action = null;
      hero.guard = null;
    }
  },
};

function onBlock(world, hero, skill, hit) {
  const g = hero.guard;
  emit(world, "block", { heroId: hero.id, entityId: hero.id, x: hero.x, y: hero.y, dir: g.dir, first: !g.succeeded }); // entityId：格擋閃光跟著英雄（fx_recipes block）
  if (g.succeeded) return; // 同一次格擋只反擊一次，但仍持續擋傷
  if (hit.tags?.dot) return; // 規格：元素狀態傷害（持續傷害）只擋不反擊
  g.succeeded = true;
  const p = skill.params;
  world.hitstop = Math.max(world.hitstop, ticks(0.12));
  hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + ticks(p.invulnerableAfter));
  hero.dodgeInvuln = false;
  g.until = world.tick + ticks(0.1);
  if (hero.action?.kind === "guard") hero.action.duration = hero.action.t + ticks(0.1);
  cutCooldownMaxRatio(world, skill, p.cooldownCutOnSuccess); // 規格：原技能比例縮減 0.5（最大冷卻 × 比例）

  const area = p.counterArea;
  const count = p.bladeBase + p.bladePerLevel * skill.level;
  const targets = enemiesOf(world, hero.team)
    .filter((e) => rectHitsCircle(hero.x, hero.y, g.dir, area.offset, area.length, area.width, e.x, e.y, e.r))
    .sort((a, b) => dist2(hero.x, hero.y, a.x, a.y) - dist2(hero.x, hero.y, b.x, b.y))
    .slice(0, count);
  targets.forEach((target, i) => {
    const spread = (i - (targets.length - 1) / 2) * 0.35;
    spawnProjectile(world, {
      source: hero, team: hero.team, x: hero.x, y: hero.y, dir: g.dir + spread,
      speed: p.bladeSpeed, maxSpeed: p.bladeSpeed, r: 0.25, maxDist: 40, passWalls: true, // 規格：速度 50、半徑 0.25、途中不碰撞（只打鎖定目標）
      damage: 0, homingId: target.id, turnRate: 30, style: "blade", tags: { skill: "riposteBlade", slot: skill.slot },
      onHitRaw: (w, t) => {
        if (t.id !== target.id) return false;
        const kdir = hero.dir; // 規格：沿角色當下朝向擊退
        const r = dealDamage(w, { source: hero, target: t, base: specDamage(hero, skill, p.dmg.blade), type: "magic", proc: p.dmg.blade.proc, dir: kdir, hitstop: 0.05,
          knockback: { dist: p.knockback, time: p.knockbackTime, dir: kdir }, tags: { skill: "riposteBlade", slot: skill.slot, effect: 0 } });
        if (r) applyStatus(w, t, "stun", { duration: p.stun, source: hero });
        return true;
      },
    });
    hero.refillMarkOn?.(world, target); // 規格：補滿施放者對該候選留下的破綻（守鋒）
  });
  emit(world, "parry", { heroId: hero.id, x: hero.x, y: hero.y, dir: g.dir, blades: targets.length });
  hero.resetMark?.(world);
}
