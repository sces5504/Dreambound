// 多人的人數難度（規格 portable/COOP_CONTENT_RULES.md「多人人數與數值」、coop_scaling_parameters.json；摘要 docs/spec/COOP.md 第 2 節）。
//   F(d) = max(A + (N − A) × d − 1, 0)　N＝玩家數、A＝還能作戰的英雄數、d＝倒地者的貢獻（一般 0.55、掉落經驗 1、刷怪延遲 0）
// **單人 F＝0：所有倍率都是 1，而且呼叫的地方在 F＝0 時要完全跳過（不多抽亂數），單人結果才不會變。**
// 假設：規格說這些是「加到屬性管線的百分比」，本作的敵人屬性是連乘的，所以用乘的（×(1 + 百分比 × F)）。
// 呼叫者：enemies/common.js（怪物生命／威力）、encounter.js（人口上限、刷怪間隔）、progression.js（經驗）、run/encounters.js（波數、每波數量）。

import { isPresentHero } from "./heroes.js";

export const COOP_SCALING = {
  deadContribution: 0.55,
  bonus: { normal: { hp: 0.35, power: 0.11 }, miniBoss: { hp: 1.2, power: 0.14 }, boss: { hp: 0.85, power: 0.11 } }, // 每 1 F 的生命／威力加成
  wavesPerF: 0.125, // 波數 ×(1 + 0.125F)
  spawnPerF: 0.55, // 每波生成量 ×(1 + 0.55F)
  populationPerF: 0.35, // 人口上限 ×(1 + 0.35F)；區段用「區段裡的英雄數 − 1」代替 F
  expPerF: 0.5, // 掉落經驗 ×(1 + 0.5F(1))，再平分
  spawnDelay: (f) => Math.max(0.5, Math.min(1, 1 - 0.3 * f)), // 刷怪間隔倍率，用 F(0)
};

/** 由人數算 F（開房前只知道人數時用：全員都能作戰）。 */
export const coopFactorOf = (players, active = players, d = COOP_SCALING.deadContribution) => (d >= 1 ? Math.max(players - 1, 0) : Math.max(active + (players - active) * d - 1, 0));

/** 這個房間現在的 F。d：倒地者的貢獻。 */
export function coopFactor(world, d = COOP_SCALING.deadContribution) {
  if (world.heroes.length <= 1) return 0;
  let n = 0, active = 0;
  for (const h of world.heroes) {
    if (h.left) continue; // 離開的人不算在 N 裡；失聯保留中的算 N、不算 A（規格）
    n++;
    if (isPresentHero(h)) active++;
  }
  return coopFactorOf(n, active, d);
}

/** 生成怪物時的多人加成：{ hp, power } 倍率（單人回傳 null＝不要動）。type："normal"｜"miniBoss"｜"boss"。 */
export function coopMonsterBonus(world, type) {
  const f = coopFactor(world);
  if (f <= 0) return null;
  const b = COOP_SCALING.bonus[type] ?? COOP_SCALING.bonus.normal;
  return { hp: 1 + b.hp * f, power: 1 + b.power * f };
}
