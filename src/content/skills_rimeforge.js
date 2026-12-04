// 寒鑄 Rimeforge（規格 hero.0003）的技能資料。數值照 docs/spec/HEROES.md；處理器在 src/sim/skills/hero_rimeforge.js。

const FROST = { color: "#a8e4ff", style: "frost" };

export const RIMEFORGE_SKILLS = [
  {
    id: "skill.rime_staff", kind: "skill", slot: "basic", behavior: "rangedBasic", nameKey: "skill.rime_staff.name", descKey: "skill.rime_staff.desc", sourceRef: "attack.0003",
    icon: { shape: "frost", hue: "#a8cdd4" }, fx: FROST,
    // 假設：規格普通杖彈有隨機彎曲（幅度 1），本作先走直線
    params: { cooldown: 0.8, channel: 0.17, critChannel: 0.1, range: 6, endDistance: 8, speed: 20, critSpeed: 70, radius: 0.25, muzzle: 1.5, style: "iceShard", ratio: 1 },
  },
  {
    id: "skill.ice_trail", kind: "skill", slot: "movement", behavior: "dodgeDash", nameKey: "skill.ice_trail.name", descKey: "skill.ice_trail.desc", sourceRef: "skill.0144",
    icon: { shape: "frost", hue: "#cfefff" }, fx: FROST,
    params: { distance: 4.5, minDistance: 2, speed: 22, ease: "linear", charges: 2, rechargeTime: 3.3, resetsBasic: false, pathRadius: 2.5, pathCheckDelay: 0.1, dmg: { path: { ap: 1, bonusHp: 0.1, m: 0, element: "cold", attackEffect: 0, proc: 1 } } }, // 規格 CETUS_TRAITS：路徑傷害無攻擊效果欄位（假設 0）
  },
  {
    id: "skill.frost_vein", kind: "skill", slot: "identity", behavior: "frostVein", nameKey: "skill.frost_vein.name", descKey: "skill.frost_vein.desc", sourceRef: "skill.0137",
    icon: { shape: "frost", hue: "#8fd8ff" }, fx: FROST,
    params: { maxStacks: 5, decay: 5, burstRadius: 2.5, burstDelay: 0.05, shieldAp: 0.09, shieldTime: 3, dmg: { burst: { ap: 0.3, element: "cold", attackEffect: 0, proc: 1 } } }, // 規格 CETUS_TRAITS
  },
  {
    id: "skill.storm_fin", kind: "skill", slot: "identity", behavior: "stormFin", nameKey: "skill.storm_fin.name", descKey: "skill.storm_fin.desc", sourceRef: "skill.0134",
    icon: { shape: "bolt", hue: "#e0f0ff" }, fx: { color: "#fff8c0", style: "light" },
    params: { maxStacks: 12, decay: 5, apBase: 4, apPerLevel: 4, apPerStack: 0.05, interval: 1.5, shots: 3, shotRange: 5.5, shotSpeed: 60, shotRadius: 0.25, dmg: { shot: { ap: 1, element: "light", attackEffect: 0, proc: 1 } } }, // 規格 CETUS_TRAITS；光彈無攻擊效果欄位（假設 0）
  },
  {
    id: "skill.frost_dome", kind: "skill", slot: "q", behavior: "frostDome", nameKey: "skill.frost_dome.name", descKey: "skill.frost_dome.desc", sourceRef: "skill.0149",
    icon: { shape: "orb", hue: "#a8e8ff" }, fx: FROST,
    params: { cooldown: 10, range: 8.5, channel: 0, radius: 4 /* 使用者 2026-12-05：半徑提升到 4（規格 2.5） */, growTo: 1.5, ticks: 30, tickInterval: 0.1, hitEvery: 0.5, shieldAp: 0.25, shieldTime: 3, stun: 1.5, burstDelay: 0.05, dmg: { tick: { ap: 0.4, element: "cold", attackEffect: 0, proc: 1 }, burst: { ap: 2, attackEffect: 0, proc: 1 } } }, // 規格 CETUS_Q
  },
  {
    id: "skill.forge_throw", kind: "skill", slot: "q", behavior: "forgeThrow", nameKey: "skill.forge_throw.name", descKey: "skill.forge_throw.desc", sourceRef: "skill.0147",
    icon: { shape: "frost", hue: "#d8f4ff" }, fx: FROST,
    params: { cooldown: 10, range: 12, chargeMax: 4, chargeSpeed: 1, armorBase: 5, armorPerLevel: 15, critAfter: 0.6, ampPerSecond: 1, stun: 1, startOffset: 0.5, speed: 5, accel: 60, maxSpeed: 30, radius: 1, radiusCurve: [[0, 1.5], [30, 10]], burstDelay: 0.05, knockback: 1.25, knockbackTime: 0.25, dmg: { throw: { ap: 1.2, element: "cold", attackEffect: 0, proc: 1 } } }, // 規格 CETUS_Q
  },
  {
    id: "skill.frost_guard", kind: "skill", slot: "r", behavior: "frostGuard", nameKey: "skill.frost_guard.name", descKey: "skill.frost_guard.desc", sourceRef: "skill.0151",
    icon: { shape: "shield", hue: "#b8e0f0" }, fx: FROST,
    // 規格：蓄力讓錐形 r2.5→5、120°→216°、傷害 2→4.5 AD；按下蓄力、再按放出（3 秒到期自動放出）
    params: { cooldown: 7, armorBase: 5, armorPerLevel: 3, shieldAp: 1.35, selfShieldMult: 1.5, buffTime: 2, chargeTime: 1, timeout: 3, fullGrace: 0.9, critAt: 0.5, delay: 0.05, radiusMin: 2.5, radius: 5, arcMin: 120, arcDeg: 216, knockback: 1.7, knockbackTime: 0.5, closeRange: 2.5, stun: 1, dmg: { cone: { ad: 2, bonusHp: 0.08, adFull: 4.5, bonusHpFull: 0.22, element: "cold", attackEffect: 0, proc: 1 } } }, // 規格 CETUS_R
  },
  {
    id: "skill.ice_fist", kind: "skill", slot: "r", behavior: "iceFistStance", nameKey: "skill.ice_fist.name", descKey: "skill.ice_fist.desc", sourceRef: "skill.0153",
    icon: { shape: "fist", hue: "#bfe8ff" }, fx: FROST,
    params: {
      cooldown: 13, duration: 7, hasteBase: 20, hastePerLevel: 5.714, armorBase: 15, armorPerLevel: 3,
      fistRange: 2.5, fistRadius: 2.2, fistCooldown: 0.8, fistChannel: 0.125, mainRatio: 1, otherRatio: 0.5,
      dashCooldown: 1 /* 使用者 2026-12-05：再按冷卻 1 秒（規格 3.5） */, dashDistance: 5, dashTime: 0.25, dashGrace: 0.075, dashLength: 3, dashWidth: 2.5, knockup: 1, pushExtra: 1.5, bossAmp: 2, shieldAd: 0.6, shieldBonusHp: 0.022, shieldTime: 3,
      dmg: { fist: { ad: 1.7, bonusHp: 0.08, attackEffect: 0, proc: 1, chain: true }, dash: { ad: 1, bonusHp: 0.03, element: "cold", attackEffect: 0, proc: 1 } }, // 規格 CETUS_R：fist＝攻擊強化的追加段（普攻本身另算 1／0.5 AD）
    },
  },
];
