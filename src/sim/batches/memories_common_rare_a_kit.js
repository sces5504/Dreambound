// 批次 memories_common_rare_a 的共用小工具（只給本批次的處理器用）：瞄準目標、戰鬥中判定、鎖定冷卻、找最近敵人。
// 呼叫者：memories_common_rare_a_common.js、memories_common_rare_a_rare.js。

import { ticks, enemiesOf } from "../world.js";
import { dist, dist2, clamp } from "../geometry.js";
import { cooldownMultiplier } from "../skills/skill_common.js";
import { startUltimateCharge } from "../ultimate_charge.js";

/** 目標型技能（規格 castMethod type 3）：英雄 range 格內、最靠近滑鼠的敵人；沒有就回傳 null。 */
export function aimTarget(world, hero, range) {
  let best = null, bestD = Infinity;
  for (const e of enemiesOf(world, hero.team)) {
    if (dist(hero.x, hero.y, e.x, e.y) > range + e.r) continue;
    const d = dist2(hero.input.ax, hero.input.ay, e.x, e.y);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

/** 地點型技能（規格 castMethod type 4）：滑鼠位置，距離限制在 range 格內。 */
export function aimPoint(hero, range) {
  const dx = hero.input.ax - hero.x, dy = hero.input.ay - hero.y;
  const d = Math.hypot(dx, dy);
  const k = d > range ? range / d : 1;
  return { x: hero.x + dx * k, y: hero.y + dy * k };
}

/** 英雄 radius 格內的敵人。 */
export const enemiesNear = (world, hero, x, y, radius) => enemiesOf(world, hero.team).filter((e) => dist(x, y, e.x, e.y) <= radius + e.r);

/** 房間裡有沒有正在戰鬥的敵人（規格 isInCombat 的近似）。 */
export const inCombat = (world) => world.entities.some((e) => e.alive && e.type === "enemy" && !e.spawning);

/**
 * 規格 lockCooldownUntilKilled：效果結束才開始冷卻。施放時先把冷卻顯示成「效果時間＋冷卻」（重建英雄等例外情況的保底），
 * 效果結束時再呼叫 startCooldown 精確計算。
 */
export function lockCooldown(world, skill, effectSeconds) {
  if (skill.ultimate) { startUltimateCharge(world, skill, skill.params.cooldown, effectSeconds); return; } // 終極技：鎖住期間不充能（src/sim/ultimate_charge.js）
  // 保底值也要含等級急速（2026-11-30 修正：以前用未縮放冷卻，鎖住期間 HUD 顯示的總冷卻不隨等級變短）
  skill.cooldownTotal = Math.max(1, Math.round(ticks(skill.params.cooldown) * cooldownMultiplier(skill)));
  skill.cooldownUntil = world.tick + ticks(effectSeconds) + skill.cooldownTotal;
}

export const lerp01 = (a, b, t) => a + (b - a) * clamp(t, 0, 1);
export const ACTIVE_SLOTS = ["q", "w", "e", "r"];
