// 硝徑 Flinttrail（規格 hero.0005）的技能資料。數值照 docs/spec/HEROES.md；處理器在 src/sim/skills/hero_flinttrail.js。
// 規約（docs/CONTENT_RULES.md）：傷害係數放 params.dmg.<名字>；fx 決定特效顏色與風格；說明用 {dmg.x}／{p.x} 佔位，由介面算出實際數值。

const FIRE = { color: "#ff9a4a", style: "fire" };

export const FLINTTRAIL_SKILLS = [
  {
    id: "skill.flint_rifle", kind: "skill", slot: "basic", behavior: "rangedBasic", nameKey: "skill.flint_rifle.name", descKey: "skill.flint_rifle.desc", sourceRef: "attack.0005",
    icon: { shape: "gun", hue: "#e4a35e" }, fx: { color: "#ffd08a", style: "bullet" },
    params: { cooldown: 0.71, critCooldown: 0.63, channel: 0.05, critChannel: 0.05, range: 7.15, speed: 85, radius: 0.85 * 0.5, muzzle: 0.8, style: "bullet", ratio: 1 },
  },
  {
    id: "skill.side_skim", kind: "skill", slot: "movement", behavior: "dodgeDash", nameKey: "skill.side_skim.name", descKey: "skill.side_skim.desc", sourceRef: "skill.0071",
    icon: { shape: "wind", hue: "#e4c08e" }, fx: { color: "#ffd8a0", style: "steel" },
    params: { distance: 5, minDistance: 2, speed: 17.5, ease: "sine", charges: 2, rechargeTime: 3.3, resetsBasic: false, uncollidableRatio: 0.8 }, // 規格 LACERTA_TRAITS：不可碰撞＝位移時長 ×0.8
  },
  {
    id: "skill.cannon_core", kind: "skill", slot: "identity", behavior: "cannonCore", nameKey: "skill.cannon_core.name", descKey: "skill.cannon_core.desc", sourceRef: "skill.0033",
    icon: { shape: "flame", hue: "#ff8a3a" }, fx: FIRE,
    params: { attackSpeedBase: 10, attackSpeedPerLevel: 5, radius: 5, startSpeed: 1, accel: 40, maxSpeed: 60, boltRadius: 0.25, deviate: 1.5, onFireAmp: 1, dmg: { bolt: { ap: 1.45, m: 1.35, element: "fire", attackEffect: 0, proc: 1 } } }, // 規格 LACERTA_TRAITS：追加彈無攻擊效果欄位（假設 0）
  },
  {
    id: "skill.echo_burst", kind: "skill", slot: "identity", behavior: "echoBurst", nameKey: "skill.echo_burst.name", descKey: "skill.echo_burst.desc", sourceRef: "skill.0027",
    icon: { shape: "star", hue: "#ffd27a" }, fx: { color: "#ffe2a0", style: "bullet" },
    params: { critBase: 0.1, critPerLevel: 0.1, adPerLevel: 5, maxStacks: 3, shootDelay: 0.15 },
  },
  {
    id: "skill.ember_muzzle", kind: "skill", slot: "q", behavior: "emberMuzzle", nameKey: "skill.ember_muzzle.name", descKey: "skill.ember_muzzle.desc", sourceRef: "skill.0078",
    icon: { shape: "flame", hue: "#ff6a2a" }, fx: FIRE,
    params: {
      cooldown: 5.5, channel: 0.075, recoil: 2.75, recoilTime: 0.2, nearLength: 2.9, nearHalfWidth: 1.7, farLength: 6.35, farHalfWidth: 3.7, knockback: 4, knockbackTime: 0.5,
      dmg: { near: { ap: 1.8, element: "fire", critFlag: true, attackEffect: 0, proc: 1 }, far: { ap: 0.8, element: "fire", attackEffect: 0, proc: 1 } }, // 規格 LACERTA_Q：近區標記暴擊；無攻擊效果欄位（假設 0）
    },
  },
  {
    id: "skill.fire_load", kind: "skill", slot: "q", behavior: "fireLoad", nameKey: "skill.fire_load.name", descKey: "skill.fire_load.desc", sourceRef: "skill.0079",
    icon: { shape: "orb", hue: "#ff7a3a" }, fx: FIRE,
    params: { cooldown: 7.5, shots: 4, hasteBase: 50, hastePerLevel: 10, hasteTime: 4, speedBonus: 20, speedTime: 0.75, dmg: { load: { ap: 1, element: "fire", attackEffect: 0, proc: 1 } } }, // 規格 LACERTA_Q；追加火傷無攻擊效果欄位（假設 0）
  },
  {
    id: "skill.gap_shot", kind: "skill", slot: "r", behavior: "gapShot", nameKey: "skill.gap_shot.name", descKey: "skill.gap_shot.desc", sourceRef: "skill.0114",
    icon: { shape: "arrow", hue: "#f0d8a8" }, fx: { color: "#fff0c8", style: "bullet" },
    params: { cooldown: 14, charges: 3, shotCount: 3, gap: 0.125, angles: [2, 0, -2], length: 12, radius: 0.675, speed: 50, pierce: 3, dmg: { shot: { ad: 1.2, attackEffect: 0, proc: 1 } } }, // 規格 LACERTA_R：基礎版不附 Others 攻擊效果
  },
  {
    id: "skill.fix_star", kind: "skill", slot: "r", behavior: "fixStar", nameKey: "skill.fix_star.name", descKey: "skill.fix_star.desc", sourceRef: "skill.0113",
    icon: { shape: "star", hue: "#ffe8b0" }, fx: { color: "#fff4d0", style: "light" },
    params: {
      cooldown: 10, chargeTime: 1, timeout: 5.5, rangeMin: 5, rangeMax: 16, startOffset: 1, radius: 1.25, speed: 160, critAfter: 0.75, fullGrace: 0.95, ampPerHit: 0, knockback: 1.25, stunMin: 0.5, stunMax: 2.5, cancelCut: 0.7,
      dmg: { shot: { ap: 1.5, apFull: 8, type: "true", attackEffect: 0, proc: 1 } }, // 規格：魔法、無視護甲 → 以純傷害表示；無攻擊效果欄位（假設 0）
    },
  },
];
