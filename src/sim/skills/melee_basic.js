// 普攻（規格 attack.0006 女武神）：冷卻 0.7 ÷ 攻速、射程 3.1、通道 0.10（暴擊配置 0.13），
// 判定為前方半圓（半徑＝有效射程）。主目標 ×1，其他目標 ×0.5；1 AD 物理。暴擊 ×2。
// 規格：觸發時擲骰決定是否用暴擊配置（< 暴擊率，或有強制暴擊）。普攻不影響移動（使用者指示）。
// 連擊索引（0..3）給被動與精華使用（例如每第 4 擊）。

import { emit, ticks, enemiesOf } from "../world.js";
import { arcHitsCircle, angleTo, wrapAngle, dist2 } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { dealDamage } from "../combat.js";
import { aimAngle, currentAttackSpeed } from "../hero.js";

/** 輕度瞄準輔助：游標附近 50° 內有敵人就對準它。 */
export function assistedAngle(world, hero, range) {
  const aim = aimAngle(hero);
  let best = null, bestScore = Infinity;
  for (const e of enemiesOf(world, hero.team)) {
    const d2 = dist2(hero.x, hero.y, e.x, e.y);
    if (d2 > (range + e.r + 0.8) ** 2) continue;
    const off = Math.abs(wrapAngle(angleTo(hero.x, hero.y, e.x, e.y) - aim));
    if (off > 0.87) continue;
    const score = off * 3 + Math.sqrt(d2) * 0.2;
    if (score < bestScore) { bestScore = score; best = e; }
  }
  return best ? angleTo(hero.x, hero.y, best.x, best.y) : aim;
}

/** 普攻暴擊判定（規格：觸發時擲骰；強制暴擊次數、暴擊時窗（鉚影被動）、每第 N 發必暴（硝徑炮芯）優先）。 */
export function rollBasicCrit(world, hero, index = hero.combo.index) {
  if (hero.critWindowUntil > world.tick) return true;
  if (hero.basicCritEvery && (index + 1) % hero.basicCritEvery === 0) return true;
  if (hero.forcedCrits > 0) { hero.forcedCrits--; return true; }
  return nextFloat(world.rng) < hero.stats.critChance;
}

export const meleeBasic = {
  canUse(world, hero, skill) {
    return world.tick >= skill.cooldownUntil;
  },

  use(world, hero, skill, slot) {
    const p = skill.params;
    const speed = currentAttackSpeed(world, hero);
    const crit = rollBasicCrit(world, hero);
    const dir = assistedAngle(world, hero, p.range);
    hero.dir = dir;
    const index = hero.combo.index;
    hero.combo.index = (index + 1) % 4;
    hero.combo.lastSwingTick = world.tick;
    hero.action = {
      kind: "swing", slot, index, dir, t: 0, crit,
      windup: Math.max(1, Math.round(ticks(crit ? p.critChannel : p.channel) / speed)),
      hit: false, cancelableByDodge: true, allowMove: true,
    };
    skill.cooldownUntil = world.tick + Math.max(2, Math.round(ticks(p.cooldown) / speed));
    skill.cooldownTotal = skill.cooldownUntil - world.tick;
    emit(world, "swing", { heroId: hero.id, index, dir, heavy: crit, range: p.range, arcDeg: p.arcDeg, x: hero.x, y: hero.y });
    for (const fn of hero.hooks.onBasic) fn(world, hero, { dir, crit, index });
  },

  step(world, hero, skill) {
    const a = hero.action;
    a.t++;
    if (!a.hit && a.t >= a.windup) {
      a.hit = true;
      a.hitTick = world.tick;
      resolve(world, hero, skill, a);
    }
    if (a.hit && world.tick - a.hitTick >= 6) hero.action = null; // 收招很短：普攻冷卻本身就是節奏
  },
};

function resolve(world, hero, skill, action) {
  const p = skill.params;
  const half = (p.arcDeg * Math.PI) / 360;
  const targets = enemiesOf(world, hero.team)
    .filter((e) => arcHitsCircle(hero.x, hero.y, p.range, action.dir, half, e.x, e.y, e.r))
    .sort((a, b) => dist2(hero.x, hero.y, a.x, a.y) - dist2(hero.x, hero.y, b.x, b.y));
  const empower = hero.nextBasicEmpower;
  targets.forEach((target, i) => {
    const ratio = i === 0 ? p.mainRatio : p.otherRatio;
    const r = dealDamage(world, {
      source: hero, target, base: hero.stats.attackDamage * ratio, type: "physical", forceCrit: action.crit && i === 0 ? true : action.crit,
      tags: { basic: true, heavy: action.crit, comboIndex: action.index, primary: i === 0, effect: ratio },
      knockback: { dist: action.crit ? 0.6 : 0.3, dir: action.dir }, hitstop: action.crit ? 0.07 : 0.035, dir: action.dir, proc: 1,
    });
    if (r && i === 0 && empower) { hero.nextBasicEmpower = null; empower(world, hero, target); }
  });
  emit(world, "swing.resolve", { heroId: hero.id, index: action.index, hits: targets.length, dir: action.dir });
}
