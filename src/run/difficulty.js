// 難度與區域縮放（照規格 catalogs/settings_and_pools.json 的 diffEasy／diffNormal／diffHard／diffNightmare，
// 見 docs/spec/ENEMIES.md「傷害與縮放」）。
// 森林恆為 tier 0、區域 0：生命 ×1.000、傷害 ×0.917（規格的 *FactorBeforeLoop 是乘在區域索引上，區域 0 沒有作用）。
// 欄位：hp／power＝敵人生命／AD・AP 百分比；moveSpeed／attackSpeed＝敵人移速／攻速百分比；
//       specialSkill＝首領特殊招式機率倍率；regenOrb＝回復球機率倍率；hardBoss＝首領用困難招式池（hardVariantBossZones ≥ 1）。

export const DIFFICULTIES = {
  easy: { hp: -15, power: -20, moveSpeed: -10, attackSpeed: -15, specialSkill: 0.1, regenOrb: 1.6, hardBoss: false, hunterSpread: 0.7 },
  normal: { hp: 0, power: 0, moveSpeed: 0, attackSpeed: 0, specialSkill: 0.25, regenOrb: 1, hardBoss: false, hunterSpread: 0.8 },
  hard: { hp: 10, power: 13, moveSpeed: 7.5, attackSpeed: 10, specialSkill: 0.5, regenOrb: 0.9, hardBoss: true, hunterSpread: 0.85 },
  nightmare: { hp: 25, power: 32, moveSpeed: 15, attackSpeed: 20, specialSkill: 1, regenOrb: 0.9, hardBoss: true, hunterSpread: 0.9 },
};

// 區域索引縮放（規格 DewDifficultySettings.GetScaledZoneIndex、GameManager.Get*MultiplierByScaling，見 docs/spec/INK_ZONE.md「怪物縮放」）：
//   zh = min(zi,4)×healthFactorBeforeLoop、zd = min(zi,4)×damageFactorBeforeLoop；
//   一般怪 HP＝lerp(Weak(zh), Strong(zh), 0.15)、小頭目＝lerp(…, 0.7)、首領＝Strong(zh)；傷害＝Universal(zd)。
const LOOP_FACTORS = { easy: [0.65, 0.7], normal: [0.8, 0.75], hard: [1, 0.8875], nightmare: [1, 0.95] }; // [health, damage]（規格 diffEasy…diffNightmare）
const f = Math.fround;
const cubic = (x, a, b, c, d, linearStart) => {
  const F = (v) => a * v * v * v + b * v * v + c * v + d;
  if (x <= linearStart) return F(x);
  const slope = 3 * a * linearStart * linearStart + 2 * b * linearStart + c; // 超過 linearStart 以切線外插
  return F(linearStart) + slope * (x - linearStart);
};
const STRONG = (x) => cubic(x, 0.0566392, 0.2090365, 0.4070119, 0.999999, 30);
const WEAK = (x) => cubic(x, -4.1e-8, 0.4816671, 0.1983314, 0.9999978, 20);
const UNIVERSAL = (x) => cubic(x, 0.0001095, 0.5056233, 0.2497267, 0.9171601, 8);
const lerp = (a, b, t) => a + (b - a) * t;

/** 某難度、某區域索引的怪物生命／傷害倍率（一般怪、小頭目、首領）。 */
export function zoneScaling(difficulty = "normal", zoneIndex = 0) {
  const [hf, df] = LOOP_FACTORS[difficulty] ?? LOOP_FACTORS.normal;
  const zi = Math.min(zoneIndex, 4);
  const zh = f(zi * hf), zd = f(zi * df);
  const weak = WEAK(zh), strong = STRONG(zh);
  return { hp: lerp(weak, strong, 0.15), miniBossHp: lerp(weak, strong, 0.7), bossHp: strong, damage: UNIVERSAL(zd) };
}

/** zoneDef.params.monsterScale（可省略）＝手動覆寫 { hp, damage, miniBossHp?, bossHp? }；沒寫就用上面的規格公式。 */
export function difficultyScale(difficulty = "normal", zoneIndex = 0, zoneDef = null) {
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
    hardBoss: d.hardBoss,
    miniBossHp: zs.miniBossHp ?? 1, // 小頭目／首領的區域生命倍率與一般怪不同（規格 lerp 0.7／Strong），以相對一般怪的比例存
    bossHp: zs.bossHp ?? 1,
  };
}
