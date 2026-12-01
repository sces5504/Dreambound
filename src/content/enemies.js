// 森林敵人資料（照規格包，見 docs/spec/ENEMIES.md）。behavior 對應 src/sim/enemies/ 的同名處理器。
import { INK_MINIBOSS } from "./enemies_ink.js";

// 傷害寫「係數」（coef），實際傷害＝係數 × 敵人 AP（或 AD）× 區域傷害倍率 × 難度強度（見 src/run/difficulty.js）。
// 時間：channel＝通道（預警），delay＝通道後到命中的延遲，post＝收招（反擊窗口），cooldown＝冷卻（自施放開始算）。
// range＝AI 施放檢查：3D 距離 − 目標外半徑 < range。註明「假設」的是規格沒提供、由本作決定的值。

export const ENEMIES = [
  {
    id: "enemy.bristlefoot", kind: "enemy", behavior: "hound", nameKey: "enemy.bristlefoot.name", sourceRef: "enemy.0018",
    params: {
      hp: 185, ad: 36, ap: 36, speed: 5.35, radius: 0.5, mass: 1, cost: 1, miniBossCandidate: true,
      moves: {
        bite: { channel: 0.5, delay: 0.1, post: 1.5, cooldown: 1, range: 1.5, coef: 1, length: 2, width: 1.75, offset: 1.25 },
        charge: { channel: 1, post: 0, cooldown: 15, range: 10, distance: 11, duration: 1.35, hitRadius: 1, coef: 0.75, knockback: 1.5, knockbackTime: 0.35 },
      },
    },
  },
  {
    id: "enemy.buttonback", kind: "enemy", behavior: "scarab", monsterType: "lesser", nameKey: "enemy.buttonback.name", sourceRef: "enemy.0019",
    params: {
      hp: 40, ad: 15, ap: 15, speed: 4.4, radius: 0.45, mass: 0.6, cost: 0.35,
      moves: {
        nip: { channel: 0.25, delay: 0.05, post: 0.85, cooldown: 1.3, range: 0.75, coef: 1, radius: 0.5, offset: 0.5 /* 假設：圓心在前方 0.5 */ },
      },
    },
  },
  {
    id: "enemy.mossbladder", kind: "enemy", behavior: "spitter", nameKey: "enemy.mossbladder.name", sourceRef: "enemy.0020",
    params: {
      hp: 148, ad: 27, ap: 27, speed: 3.5, radius: 0.7, mass: 0.8, cost: 1, miniBossCandidate: true,
      moves: {
        spit: { channel: 0.55, post: 0.4, cooldown: 3.7, range: 6, coef: 0.9, speed: 13.5, projRadius: 0.23, maxDistance: 20, muzzle: 0.75 },
        melee: { channel: 0.65, delay: 0.1, post: 0.8, cooldown: 1.5, range: 2.5, coef: 0.75, length: 3.3, width: 0.8, offset: 1.35 /* 梯形 (-0.5,-0.3)(-0.22,3)(0.22,3)(0.5,-0.3) 以矩形近似 */ },
        backdash: { cooldown: 6, chancePerSecond: 0.5, triggerDistance: 5, length: 4, samples: 25, duration: 0.4, dazeAfter: 0.5 },
      },
    },
  },
  {
    id: "enemy.slatepincer", kind: "enemy", behavior: "warrior", nameKey: "enemy.slatepincer.name", sourceRef: "enemy.0021",
    params: {
      hp: 232, ad: 35, ap: 35, speed: 5.0, radius: 0.85, mass: 1.2, cost: 1, miniBossCandidate: true,
      moves: {
        lunge: { channel: 0.75, post: 1.5, cooldown: 1.45, range: 4, coef: 1, distance: 4, duration: 0.25, boxWidth: 1.75, boxLength: 2.5, boxOffset: 1.5, hitStart: 0.075 },
        jump: { cooldown: 3.5, minimumDelay: 1.0, post: 0.5, range: 10, duration: 0.55, chancePerThink: 0.45, minDistance: 5.5, scatter: 1.5 },
      },
    },
  },
  {
    id: "enemy.burlmaul", kind: "enemy", behavior: "treant", nameKey: "enemy.burlmaul.name", sourceRef: "enemy.0022",
    params: {
      hp: 637, ad: 47, ap: 47, speed: 2.9, radius: 0.9, mass: 3, cost: 1.5, unstoppable: true,
      moves: {
        swipe: { channel: 0.5, delay: 0.1, post: 0.75, cooldown: 1.85, range: 1.5, coef: 1, radius: 2.3, arcDeg: 120 /* 假設：7 點多邊形以扇形近似 */ },
        powerBomb: { channel: 1.25, delay: 0.05, post: 2, cooldown: 6.5, triggerDistance: 5, coef: 1.25, radius: 5, knockup: 2, knockback: 2, knockbackTime: 0.7 },
        rage: { channel: 1.55, cooldown: 30, speedBonus: 0.35, duration: 15 },
      },
    },
  },
  {
    id: "enemy.riftcrown", kind: "enemy", behavior: "riftcrown", nameKey: "enemy.riftcrown.name", sourceRef: "enemy.0017", boss: true,
    params: {
      hp: 8000, ad: 40, ap: 40, speed: 4.4, radius: 0.9, mass: 99, cost: 2, unstoppable: true,
      thinkInterval: 0.25,
      moves: {
        // 普攻（追擊時使用）
        dashAttack: { range: 5.5, channel: 0.5, post: 0.5, cooldown: 1.4, distance: 5, duration: 0.15, boxWidth: 1.5, boxLength: 3, boxOffset: 1.5, coef: 1, stat: "ad", knockback: 2, knockbackTime: 0.5 },
        blink: { chancePerSecond: 1, cooldown: 6, range: 16, predict: 1, duration: 0.4, post: 0.4 },
        delayedAttack: { baseChance: 0.35 /* × 難度特殊技能倍率 */, cooldown: 1.4, range: 6, mark: 2, windup: 1.6, daze: 0.7 },
        mainSkill: { cooldown: 14, initialCooldown: 8, range: 14 },
        missiles: { channel: 0.25, post: 1, start: 0.65, interval: 0.65, waves: [3, 5, 7, 9, 11], radius: 0.5, startSpeed: 3, maxSpeed: 25, accel: 12, maxDistance: 20, coef: 1.24, daze: 5.9 },
        stomp: { channel: 1.2, post: 3, nearRadius: 3.5 /* 假設：近身範圍未提供 */, nearCoef: 2.25, nearKnockup: 2, nearKnockback: 1.5, waves: 3, perWave: 12, spacing: 0.025, wavePause: 0.75, markerDelay: 1.0, markerRadius: 1.25 /* 假設 */, markerCoef: 1.875, markerKnockup: 2, markerKnockback: 0.5 },
        // 困難池
        spawn: { cooldown: 18, channel: 2, post: 2, interval: 0.25, baseCount: 4, order: ["enemy.bristlefoot", "enemy.mossbladder", "enemy.slatepincer", "enemy.burlmaul"], endWhenAtMost: 2, maxDuration: 30 },
        altSkill: { cooldown: 15, range: 13 },
        lines: { start: 1, waves: 4, perWave: 10, wavePause: 2, warn: 1.5, coef: 2.5, knockback: 3, length: 26 /* 假設 */, width: 1.6 /* 假設 */ },
        trackingStomp: { stomps: 3, warn: 1.55, radius: 5, coef: 3, trees: 20, curveLength: 18, curveBend: 8, treeRadius: 1, treeWarn: 0.75, treeCoef: 1.875, treeKnockup: 2.5, gap: 0.45 },
        specialAttack: { chancePerSecond: 0.2, hpBelow: 0.6, cooldown: 20, range: 15, channel: 2.75, turnStart: 100, turnEnd: 50, daze: 2.35, steps: 10, spacing: 4, stepGap: 0.05, stepRadius: 1.6 /* 假設 */, coef: 2, knockup: 1.5 },
      },
    },
  },
];

/** 小頭目的通用加成與個別修改（MINIBOSS_ENCOUNTERS.md）。 */
export const MINIBOSS_RULES = {
  flatHp: 1300, powerBonus: 0.2, attackSpeedBonus: 0.15, postScale: 0.5, sizeScale: 1.3, unstoppable: true,
  abilityHaste: 50, // 規格 GiveGenericMiniBossBonus abilityHasteFlat 50：普攻以外的招式冷卻 ÷1.5（src/sim/enemies/common.js setCooldown；普攻的冷卻看攻速）
  perEnemy: {
    "enemy.bristlefoot": { chargeCharges: 3, chargeDurationScale: 0.7 },
    "enemy.mossbladder": { spitCount: 3, spitSpreadDeg: 15, rangeBonus: 5, meleeDisabled: true, attackSpeedBonus: 0.15 },
    "enemy.slatepincer": { summonAt: [0.75, 0.5, 0.25], summonCount: 5, summonId: "enemy.buttonback", summonGap: 0.15, summonRadius: 8 },
    ...INK_MINIBOSS, // 靛痕庭（enemies_ink.js）
  },
};
