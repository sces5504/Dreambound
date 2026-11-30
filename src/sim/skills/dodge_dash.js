// 迴避（規格 skill.0067 快步）：往移動方向（0.4 秒內有移動）或游標方向衝刺，距離 4.25（最短 2）、速度 22、
// 時長 T＝距離/22、smoothstep 曲線；期間不可碰撞（以無敵表示）；2 充能、每 3.25 秒補 1；重置普攻冷卻。
// 「見切」只是顯示回饋（剛好穿過攻擊時的特效），沒有遊戲效果（規格沒有這個機制）。

import { emit, ticks } from "../world.js";
import { moveEntity } from "../world.js";
import { dist } from "../geometry.js";
import { aimAngle } from "../hero.js";
import { enemiesOf } from "../world.js";
import { skillDamage } from "./skill_common.js";

const EASE = { smoothstep: (t) => t * t * (3 - 2 * t), linear: (t) => t, sine: (t) => Math.sin((t * Math.PI) / 2) };

export const dodgeDash = {
  init(world, hero, skill) {
    const p = skill.params;
    skill.maxCharges = p.charges + (p.extraCharges ?? 0);
    skill.charges = skill.maxCharges;
    hero.onEvade = (w, h, hit) => onEvade(w, h, hit);
  },

  canUse(world, hero, skill) {
    return skill.charges > 0;
  },

  use(world, hero, skill, slot) {
    const p = skill.params;
    const recentMove = world.tick - (hero.lastMoveTick ?? -999) <= ticks(0.4);
    const moving = Math.hypot(hero.input.mx, hero.input.my) > 0.1;
    const dir = moving ? Math.atan2(hero.input.my, hero.input.mx) : recentMove ? hero.lastMoveDir : aimAngle(hero);
    const toCursor = dist(hero.x, hero.y, hero.input.ax, hero.input.ay);
    const distance = moving || recentMove ? p.distance : Math.max(p.minDistance, Math.min(p.distance, toCursor));
    skill.charges--;
    const recharge = hero.lowHealthDodge?.() ?? p.rechargeTime; // 星座：低血時迴避冷卻縮短
    if (!skill.rechargeAt) skill.rechargeAt = world.tick + ticks(recharge);
    skill.cooldownTotal = ticks(recharge);
    const duration = Math.max(2, Math.round(ticks(distance / p.speed)));
    hero.action = { kind: "dash", slot, dir, t: 0, duration, distance, ease: EASE[p.ease] ?? EASE.smoothstep, allowMove: false, hitIds: [], keepFacing: !!p.keepFacing, facing: hero.dir };
    hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + Math.max(1, Math.round(duration * (p.uncollidableRatio ?? 1)))); // 規格 uncollidableRatio（側掠 0.8）
    hero.dodgeInvuln = true;
    hero.dodgeStartTick = world.tick;
    hero.perfectThisDodge = false;
    hero.phasing = true;
    if (!p.keepFacing) hero.dir = dir;
    if (p.resetsBasic) hero.skills.basic.cooldownUntil = 0;
    emit(world, "dodge", { heroId: hero.id, x: hero.x, y: hero.y, dir, distance, skillId: skill.id });
    for (const fn of hero.hooks.onDodge) fn(world, hero, { x: hero.x, y: hero.y, dir, distance });
    for (const fn of hero.hooks.onDisplace) fn(world, hero, { kind: "movement", dir, distance });
  },

  step(world, hero, skill) {
    const a = hero.action;
    const t0 = a.t / a.duration;
    a.t++;
    const t1 = Math.min(1, a.t / a.duration);
    const step = a.distance * (a.ease(t1) - a.ease(t0));
    moveEntity(world, hero, Math.cos(a.dir) * step, Math.sin(a.dir) * step);
    if (a.keepFacing) hero.dir = a.facing;
    // 路徑傷害（寒鑄「冰跡閃」）：沿路 r 內每個敵人各命中一次
    // 規格 CETUS_TRAITS：開始後至少 0.1 秒（colCheckInterval）才掃描，之後每次更新都掃
    if (skill.params.dmg?.path && a.t >= ticks(skill.params.pathCheckDelay ?? 0)) {
      for (const t of enemiesOf(world, hero.team)) {
        if (a.hitIds.includes(t.id) || dist(hero.x, hero.y, t.x, t.y) > skill.params.pathRadius + t.r) continue;
        a.hitIds.push(t.id);
        skillDamage(world, hero, skill, t, { effect: 1, dir: a.dir, ...skill.params.dmg.path });
      }
    }
    if (a.t >= a.duration) {
      hero.action = null;
      hero.phasing = false;
    }
  },
};

function onEvade(world, hero) {
  if (hero.perfectThisDodge) return;
  hero.perfectThisDodge = true;
  world.stats.perfectDodges++;
  emit(world, "perfectDodge", { heroId: hero.id, x: hero.x, y: hero.y });
}
