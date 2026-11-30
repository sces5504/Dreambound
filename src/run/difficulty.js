// 難度與區域縮放（照規格 catalogs/settings_and_pools.json 的 diffEasy／diffNormal／diffHard／diffNightmare，
// 見 docs/spec/ENEMIES.md「傷害與縮放」）。
// 區域索引 0（第 1 週目的暮穗林）：生命 ×1.000、傷害 ×0.917；第 2 週目的暮穗林是索引 4（週目見 src/run/loop.js、docs/spec/LOOPS.md）。
// 欄位：hp／power＝敵人生命／AD・AP 百分比；moveSpeed／attackSpeed＝敵人移速／攻速百分比；
//       specialSkill＝首領特殊招式機率倍率；regenOrb＝回復球機率倍率；
//       hardBossZones＝規格 hardVariantBossZones（每週目幾個區域的首領用困難招式池，src/run/loop.js 選）；
//       hardBoss＝沒有週目資料時（圖鑑、舊存檔、測試）的預設：hardBossZones ≥ 1。
//       healRaw＝英雄受到的治療倍率（規格 healRawMultiplier，takenHealProcessor：夢魘 ×0.55；src/sim/hero.js 乘進 healAmp）；
//       abilityHaste＝敵人技能急速（規格 enemyAbilityHasteFlat）：冷卻 × Lerp(0, 1, 1/(1+急速/100))，Mathf.Lerp 會把 t 夾在 0..1，
//         所以簡單的 −10 等於沒有影響（冷卻不會變長）；src/sim/enemies/common.js setCooldown 乘上 scale.cooldownMult；
//       miniBossArmor／bossArmor＝規格 miniBossArmor／heroicBossArmor（小頭目、首領的固定護甲，夢魘 +25）；
//       maxPopulation＝規格 maxPopulationMultiplier（場上人口上限倍率；本作目前只有光元素首領的召喚用得到，見 docs/PROGRESS.md）；
//       score＝規格 scoreMultiplier（規格程式沒有讀它的地方，本作只記在結算 run.result）。

export const DIFFICULTIES = {
  easy: { hp: -15, power: -20, moveSpeed: -10, attackSpeed: -15, specialSkill: 0.1, regenOrb: 1.6, hardBoss: false, hardBossZones: 0, hunterSpread: 0.7, healRaw: 1, abilityHaste: -10, miniBossArmor: 0, bossArmor: 0, maxPopulation: 1, score: 1 },
  normal: { hp: 0, power: 0, moveSpeed: 0, attackSpeed: 0, specialSkill: 0.25, regenOrb: 1, hardBoss: false, hardBossZones: 0, hunterSpread: 0.8, healRaw: 1, abilityHaste: 0, miniBossArmor: 0, bossArmor: 0, maxPopulation: 1, score: 1.5 },
  hard: { hp: 10, power: 13, moveSpeed: 7.5, attackSpeed: 10, specialSkill: 0.5, regenOrb: 0.9, hardBoss: true, hardBossZones: 1, hunterSpread: 0.85, healRaw: 1, abilityHaste: 10, miniBossArmor: 0, bossArmor: 0, maxPopulation: 1.1, score: 2 },
  nightmare: { hp: 25, power: 32, moveSpeed: 15, attackSpeed: 20, specialSkill: 1, regenOrb: 0.9, hardBoss: true, hardBossZones: 2, hunterSpread: 0.9, healRaw: 0.55, abilityHaste: 25, miniBossArmor: 25, bossArmor: 25, maxPopulation: 1.2, score: 4 },
  // 靈薄獄（規格 diffLimbo）：只在選了靈薄獄時使用（大廳的難度選擇被取代，src/run/limbo.js）；與夢魘相同，只有首領／小頭目護甲 45
  limbo: { hp: 25, power: 32, moveSpeed: 15, attackSpeed: 20, specialSkill: 1, regenOrb: 0.9, hardBoss: true, hardBossZones: 2, hunterSpread: 0.9, healRaw: 0.55, abilityHaste: 25, miniBossArmor: 45, bossArmor: 45, maxPopulation: 1.2, score: 4 },
};

/** 規格 AbilityTrigger.GetCooldownTimeMultiplierByAbilityHaste：Lerp(下限 0, 1, 1/(1+急速×0.01))，t 夾在 0..1（負急速＝1）。 */
export const cooldownMultByHaste = (haste) => Math.min(1, Math.max(0, 1 / (1 + haste * 0.01)));

// 區域索引縮放（規格 DewDifficultySettings.GetScaledZoneIndex、GameManager.Get*MultiplierByScaling，見 docs/spec/INK_ZONE.md「怪物縮放」）：
//   每週目區數 num＝4（zoneCountByTier [1,1,1,1] 的總和）；
//   zh = min(zi,4)×healthFactorBeforeLoop + max(zi−4,0)×healthFactorAfterLoop（傷害同理，用 damageFactor*）；
//   第 2 週目的第一區（zi＝4）仍只有 before 段，zi ≥ 5 才加 after 段。
//   一般怪 HP＝lerp(Weak(zh), Strong(zh), 0.15)、小頭目＝lerp(…, 0.7)、首領＝Strong(zh)；三種傷害都是 Universal(zd)。
//   數值：catalogs/settings_and_pools.json DewDifficultySettings（diffEasy／diffNormal／diffHard／diffNightmare／diffLimbo），float32。
const f = Math.fround;
const LOOP_FACTORS = { // [healthBefore, healthAfter, damageBefore, damageAfter]
  easy: [0.6499999761581421, 1, 0.699999988079071, 0.8999999761581421],
  normal: [0.800000011920929, 1, 0.75, 0.8999999761581421],
  hard: [1, 1.149999976158142, 0.887499988079071, 1.149999976158142],
  nightmare: [1, 1.2000000476837158, 0.949999988079071, 1.25],
  limbo: [1, 1.2000000476837158, 0.949999988079071, 1.25], // diffLimbo（同夢魘）
};
const ZONES_PER_LOOP = 4; // = src/run/loop.js ZONES_PER_LOOP（這裡不 import，避免循環引用）
/** 規格 GetScaledZoneIndex（float32 運算）。 */
export function scaledZoneIndex(zoneIndex, before, after) {
  const zi = f(zoneIndex);
  return f(f(f(Math.min(zi, ZONES_PER_LOOP)) * f(before)) + f(f(Math.max(f(zi - ZONES_PER_LOOP), 0)) * f(after)));
}
// 規格 GetMultiplier_Imp：x ≤ linearStart 用三次式（double），超過用 Get(ls+1) − Get(ls) 的割線斜率外插；結果轉 float。
const multiplier = (x, a, b, c, d, linearStart) => {
  const get = (v) => a * v * v * v + b * v * v + c * v + d;
  if (x <= linearStart) return f(get(x));
  return f(get(linearStart) + (get(linearStart + 1) - get(linearStart)) * (x - linearStart));
};
const STRONG = (x) => multiplier(x, 0.0566392339721777, 0.209036492019735, 0.407011935005335, 0.999998990190336, 30);
const WEAK = (x) => multiplier(x, -4.10471677947602e-8, 0.481667070394692, 0.19833143379239, 0.999997791915299, 20);
const UNIVERSAL = (x) => multiplier(x, 0.000109450559046085, 0.505623339094561, 0.249726671939049, 0.917160073613465, 8);
const lerp = (a, b, t) => f(a + f(f(b - a) * t)); // Mathf.Lerp（float）

/** 某難度、某區域索引的怪物生命／傷害倍率（一般怪、小頭目、首領；區域索引不設上限，週目之後繼續成長）。 */
export function zoneScaling(difficulty = "normal", zoneIndex = 0) {
  const [hb, ha, db, da] = LOOP_FACTORS[difficulty] ?? LOOP_FACTORS.normal;
  const zh = scaledZoneIndex(zoneIndex, hb, ha), zd = scaledZoneIndex(zoneIndex, db, da);
  const weak = WEAK(zh), strong = STRONG(zh);
  return { hp: lerp(weak, strong, f(0.15)), miniBossHp: lerp(weak, strong, f(0.7)), bossHp: strong, damage: UNIVERSAL(zd) };
}

/** zoneDef.params.monsterScale（可省略）＝手動覆寫 { hp, damage, miniBossHp?, bossHp? }；沒寫就用上面的規格公式。 */
/** hardBoss：這一區的首領用不用困難招式池（src/run/loop.js isHardBossZone）；沒給＝難度預設。 */
export function difficultyScale(difficulty = "normal", zoneIndex = 0, zoneDef = null, { hardBoss } = {}) {
  const d = DIFFICULTIES[difficulty] ?? DIFFICULTIES.normal;
  const z = zoneScaling(difficulty, zoneIndex);
  const zs = zoneDef?.params?.monsterScale ?? { hp: z.hp, damage: z.damage, miniBossHp: z.miniBossHp / z.hp, bossHp: z.bossHp / z.hp };
  return {
    hp: zs.hp * (1 + d.hp / 100),
    damage: zs.damage * (1 + d.power / 100),
    moveSpeed: d.moveSpeed / 100,
    attackSpeed: d.attackSpeed / 100,
    specialSkill: d.specialSkill,
    regenOrb: d.regenOrb,
    cooldownMult: cooldownMultByHaste(d.abilityHaste ?? 0), // 敵人技能冷卻倍率（規格 enemyAbilityHasteFlat）
    miniBossArmor: d.miniBossArmor ?? 0, bossArmor: d.bossArmor ?? 0, // 規格 miniBossArmor／heroicBossArmor
    maxPopulation: d.maxPopulation ?? 1, // 規格 maxPopulationMultiplier
    hardBoss: hardBoss ?? d.hardBoss,
    miniBossHp: zs.miniBossHp ?? 1, // 小頭目／首領的區域生命倍率與一般怪不同（規格 lerp 0.7／Strong），以相對一般怪的比例存
    bossHp: zs.bossHp ?? 1,
  };
}
