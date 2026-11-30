// 掉落的記憶等級與精華品質隨區域索引成長（規格 behavior/csharp/LootManager.cs SelectSkillLevel／SelectGemQuality，
// 數值 assets/by_type/LootManager.json：skillLevelMin/MaxByZoneIndex、gemQualityMin/MaxByZoneIndex、skillLevelRandomCurve、gemQualityRandomCurve）。
// 區域索引不設上限：第 2 週目起（索引 4、5…）照同一條直線繼續加。呼叫者：run.js rollSkill／rollEssence。
// 等級＝clamp(round(lerp(min(zi), max(zi), skillCurve(u))), 1, 100)；品質＝clamp(round(lerp(min, max, gemCurve(u)) / 10) × 10, 10, 2000)。

import { nextFloat } from "../sim/rng.js";

const f = Math.fround;
/** 規格的公式（x＝區域索引）。character／identity 稀有度是 0（clamp 成等級 1）。 */
const SKILL_LEVEL = {
  common: [[1, 1], [1, 1.55]], rare: [[1, 1], [1, 1.7]], epic: [[1, 1], [1, 1.95]], legendary: [[1, 1], [1, 2.2]], unique: [[1, 1], [1, 2.2]],
};
const GEM_QUALITY = {
  common: [[25, 5], [30, 20]], rare: [[35, 7], [45, 25]], epic: [[50, 9], [65, 30]], legendary: [[60, 12], [80, 40]], unique: [[60, 12], [80, 40]],
};
const line = ([a, b], x) => f(a + b * x);

/** Unity AnimationCurve（兩個關鍵影格、weightedMode 0＝一般 Hermite）。keys：[time, value, inSlope, outSlope]。 */
function hermite(k0, k1, t) {
  if (t <= k0[0]) return k0[1];
  if (t >= k1[0]) return k1[1];
  const dt = k1[0] - k0[0], s = (t - k0[0]) / dt, s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * k0[1] + (s3 - 2 * s2 + s) * k0[3] * dt + (-2 * s3 + 3 * s2) * k1[1] + (s3 - s2) * k1[2] * dt;
}
const SKILL_CURVE = [[0, 0, 0.12262151390314102, 0.12262151390314102], [1.004180908203125, 1, 3.276512861251831, 3.276512861251831]];
const GEM_CURVE = [[0, 0, 0, 0], [1, 1, 3.033163547515869, 3.033163547515869]];
export const skillLevelCurve = (u) => f(hermite(SKILL_CURVE[0], SKILL_CURVE[1], u));
export const gemQualityCurve = (u) => f(hermite(GEM_CURVE[0], GEM_CURVE[1], u));

/** Mathf.RoundToInt（.NET Math.Round：剛好 .5 取偶數）。 */
export function roundToInt(v) {
  const r = Math.round(v);
  return Math.abs(v % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}
const lerp = (a, b, t) => f(a + f(f(b - a) * Math.min(1, Math.max(0, t))));

/** 某稀有度、某區域索引的記憶等級範圍 [min, max]。 */
export function skillLevelRange(rarity, zoneIndex) {
  const r = SKILL_LEVEL[rarity];
  return r ? [line(r[0], zoneIndex), line(r[1], zoneIndex)] : [0, 0];
}
/** 某稀有度、某區域索引的精華品質範圍 [min, max]。 */
export function gemQualityRange(rarity, zoneIndex) {
  const r = GEM_QUALITY[rarity] ?? GEM_QUALITY.common;
  return [line(r[0], zoneIndex), line(r[1], zoneIndex)];
}

/**
 * 擲記憶等級。範圍只有一個值（區域 0 全部是 1）時不擲亂數（本作：讓第一區的掉落序列跟以前一樣；規格每次都會讀 Random.value）。
 */
export function rollSkillLevel(rng, rarity, zoneIndex) {
  const [a, b] = skillLevelRange(rarity, zoneIndex);
  const v = a === b ? a : lerp(a, b, skillLevelCurve(nextFloat(rng)));
  return Math.min(100, Math.max(1, roundToInt(v)));
}

/** 擲精華品質（每次擲一個亂數，跟以前的 range(lo, hi) 一樣多）。 */
export function rollGemQuality(rng, rarity, zoneIndex) {
  const [a, b] = gemQualityRange(rarity, zoneIndex);
  return Math.min(2000, Math.max(10, roundToInt(lerp(a, b, gemQualityCurve(nextFloat(rng))) / 10) * 10));
}
