// 招式資料（普攻、迴避、主動技、被動）。時間單位：秒；距離單位：格。
// behavior 對應 src/sim/skills/ 裡的同名處理器。數值照規格（docs/spec/HEROES.md），標「假設」者為規格未提供。
// 係數成長：SkillDefault（g×m）＝ 1+0.25·m·(等級−1)；首版技能等級 1，所以係數即基礎值。

export const SKILLS = [
  // ---------------------------------------------------------------- 女武神 hero.0006
  {
    id: "skill.edge_combo", kind: "skill", slot: "basic", behavior: "meleeBasic", nameKey: "skill.edge_combo.name", descKey: "skill.edge_combo.desc", sourceRef: "attack.0006",
    icon: { shape: "blade", hue: "#d3e5dd" },
    fx: { color: "#bffaf0", style: "steel" },
    params: {
      cooldown: 0.7, range: 3.1, channel: 0.1, critChannel: 0.13,
      arcDeg: 180, // 前方半徑 1 的半圓（依射程縮放）＋後方一點 (0,−0.38)
      backReach: 0.38, mainRatio: 1, otherRatio: 0.5,
    },
  },
  {
    id: "skill.quickstep", kind: "skill", slot: "movement", behavior: "dodgeDash", nameKey: "skill.quickstep.name", descKey: "skill.quickstep.desc", sourceRef: "skill.0067",
    icon: { shape: "wind", hue: "#bffaf0" },
    fx: { color: "#bffaf0", style: "steel" },
    params: { distance: 4.25, minDistance: 2, speed: 22, ease: "smoothstep", charges: 2, rechargeTime: 3.25, resetsBasic: true },
  },
  {
    id: "skill.lunge", kind: "skill", slot: "q", behavior: "lunge", nameKey: "skill.lunge.name", descKey: "skill.lunge.desc", sourceRef: "skill.0081",
    fx: { color: "#9fe8e0", style: "steel" },
    icon: { shape: "thrust", hue: "#9fe8e0" },
    params: { cooldown: 6, maxDistance: 4.5, speed: 25, thrustLength: 4.5, thrustWidth: 0.75, seekRadius: 3.5, movementCooldownCut: 0.6, dmg: { thrust: { ad: 2, attackEffect: 1, proc: 1 } } },
  },
  {
    id: "skill.fleche", kind: "skill", slot: "q", behavior: "fleche", nameKey: "skill.fleche.name", descKey: "skill.fleche.desc", sourceRef: "skill.0076",
    fx: { color: "#d3e5dd", style: "steel" },
    icon: { shape: "arrow", hue: "#d3e5dd" },
    params: { cooldown: 12, charges: 3, range: 9, windupIfFar: 0.2, farDistance: 4.5, speed: 50, goalDistance: 1, maxChase: 4, unstoppable: 0.75, dmg: { strike: { ad: 1.4, attackEffect: 0, proc: 1 } }, speedBonus: 0.3, speedTime: 1.5, killHeal: 15, killHealM: 0.25, killCooldownCut: 0.15, trackerTime: 0.5 }, // 規格 St_Q_Fleche：doAttackEffects=false
  },
  {
    id: "skill.resolve", kind: "skill", slot: "r", skillType: "ultimate", behavior: "resolve", nameKey: "skill.resolve.name", descKey: "skill.resolve.desc", sourceRef: "skill.0126",
    fx: { color: "#7fe8e0", style: "light" },
    icon: { shape: "crown", hue: "#e8d28a" },
    params: {
      cooldown: 35 /* 使用者調整：終極充能需求減半（規格 70） */, duration: 12, invulnerable: 0.63, channel: 0.5, openingRadius: 4,
      openingDelay: 0.1, echoRadius: 2, dmg: { opening: { ap: 4, attackEffect: 0, proc: 1 }, echo: { ap: 0.9, attackEffect: 0, proc: 0.4, chain: true } }, echoDelay: 0.05,
      hasteBase: 20, hastePerLevel: 5, // Haste/100 加到攻速
      openingSpeed: 1.5, openingSpeedTime: 0.45, healMinimum: 10, healMissingRatio: 0.04,
    },
  },
  {
    id: "skill.riposte", kind: "skill", slot: "r", behavior: "riposte", nameKey: "skill.riposte.name", descKey: "skill.riposte.desc", sourceRef: "skill.0110",
    fx: { color: "#ffd8a0", style: "steel" },
    icon: { shape: "shield", hue: "#c49863" },
    params: {
      cooldown: 10, guardTime: 0.6, arcDeg: 180 /* 點積 > 0 */, bladeBase: 4, bladePerLevel: 1, bladeSpeed: 50, dmg: { blade: { ap: 3.6, m: 0.5, attackEffect: 0, proc: 1 } },
      knockback: 1.25, knockbackTime: 0.25, stun: 1.25, invulnerableAfter: 0.75, cooldownCutOnSuccess: 0.5,
      counterArea: { offset: 3.16, length: 9.68, width: 8.22 }, // 反擊多邊形 x ±4.11、y −1.68~8 以矩形近似
    },
  },
  {
    id: "skill.guardedge", kind: "skill", slot: "identity", behavior: "guardedge", nameKey: "skill.guardedge.name", descKey: "skill.guardedge.desc", sourceRef: "skill.0021",
    fx: { color: "#8fd8ff", style: "light" },
    icon: { shape: "blade", hue: "#6ff0ff" },
    params: { scanRadius: 9, scanInterval: 0.25, pips: 3, dmg: { pip: { ap: 0.4, m: 1.3, attackEffect: 0, proc: 1, chain: true } }, shieldApRatio: 0.47, shieldTime: 1.5, rechargeTime: 6, lungeCooldownCut: 0.5 },
  },
  {
    id: "skill.vanguard", kind: "skill", slot: "identity", behavior: "vanguard", nameKey: "skill.vanguard.name", descKey: "skill.vanguard.desc", sourceRef: "skill.0022",
    fx: { color: "#ffd27a", style: "steel" },
    icon: { shape: "eye", hue: "#ffe2a0" },
    params: { scanRadius: 10, dropDistance: 15, stackAmpPerProgress: 0.5, finisherAt: 5, dmg: { stack: { ad: 0.45, m: 1.3, attackEffect: 0, proc: 1, chain: true }, finisher: { ad: 2, m: 1.3, attackEffect: 0, proc: 1, chain: true } }, speedBase: 5, speedPerLevel: 5, speedTime: 1.5, lungeCooldownCut: 0.5 },
  },

  // ---------------------------------------------------------------- 常見技能（任何角色的 Q/W/E/R 槽都能裝；docs/spec/SKILLS_ESSENCES.md）
  {
    id: "skill.backstep", kind: "skill", slot: "any", rarity: "common", behavior: "backstep", nameKey: "skill.backstep.name", descKey: "skill.backstep.desc", sourceRef: "skill.0001",
    fx: { color: "#ffc070", style: "fire" },
    icon: { shape: "orb", hue: "#e0a050" },
    params: { cooldown: 8.5, channel: 0.05, distance: 5.5, duration: 0.3, bombs: 3, bombGap: 0.03, bombSpeed: 7, bombRadius: 2.8, dmg: { bomb: { ap: 1.68, attackEffect: 0, proc: 1 } }, stun: 1, knockback: 0.5, knockbackTime: 0.75, speedBase: 15, speedPerLevel: 5, speedTime: 3.3, landSpread: [2.5, 3.5, 4.5] /* 假設：落點未提供 */ },
  },
  {
    id: "skill.ink_bolt", kind: "skill", slot: "any", rarity: "common", behavior: "inkBolt", nameKey: "skill.ink_bolt.name", descKey: "skill.ink_bolt.desc", sourceRef: "skill.0004",
    fx: { color: "#9a7aff", style: "shadow" },
    icon: { shape: "arrow", hue: "#8a6cc8" },
    params: { cooldown: 4.5, channel: 0.05, startOffset: 1, length: 12, radius: 1, speed: 40, endSpeed: 20, decel: 30, pierceCount: 2, maxHits: 3, dmg: { bolt: { ad: 2.45, element: "dark", attackEffect: 1, proc: 1 } }, empowerAmp: 0.8, empowerCooldownCut: 0.5 },
  },
  {
    id: "skill.dusk_stake", kind: "skill", slot: "any", rarity: "common", behavior: "duskStake", nameKey: "skill.dusk_stake.name", descKey: "skill.dusk_stake.desc", sourceRef: "skill.0005",
    fx: { color: "#b48aff", style: "shadow" },
    icon: { shape: "thrust", hue: "#9a70d8" },
    params: { cooldown: 5, post: 0.125, width: 2.5, length: 6.5, offset: 3.25, delay: 0.175, dmg: { stake: { ad: 2.3, type: "magic", element: "dark", attackEffect: 1, proc: 1 } }, stun: 0.45, pullTime: 0.075, pullJitter: 0.35, shieldAmp: 1, empowerAmp: 1, empowerHeal: { ad: 0.2, m: 0.5 } },
  },
  {
    id: "skill.frost_fan", kind: "skill", slot: "any", rarity: "common", behavior: "frostFan", nameKey: "skill.frost_fan.name", descKey: "skill.frost_fan.desc", sourceRef: "skill.0006",
    fx: { color: "#a8e4ff", style: "frost" },
    icon: { shape: "frost", hue: "#9ad8f0" },
    params: { cooldown: 9, charges: 2, channel: 0.15, post: 0.125, arcDeg: 80, radius: 6.5, delay: 0.05, dmg: { fan: { ap: 1.3, element: "cold", attackEffect: 0, proc: 1 } }, knockback: 0.5, knockbackTime: 0.1, root: 1.5, chilledAmp: 1, shieldApRatio: 0.9, shieldTime: 3 },
  },
  {
    id: "skill.glacier_stomp", kind: "skill", slot: "any", rarity: "common", behavior: "glacierStomp", nameKey: "skill.glacier_stomp.name", descKey: "skill.glacier_stomp.desc", sourceRef: "skill.0007",
    fx: { color: "#bfe8ff", style: "frost" },
    icon: { shape: "fist", hue: "#a8dcf0" },
    params: { cooldown: 8, channel: 0.07, post: 0.1, radius: 3.5, dmg: { stomp: { ap: 2.1, bonusHp: 0.08, element: "cold", attackEffect: 0, proc: 1 } }, stun: 1.5, shieldApRatio: 0.4, shieldBonusHp: 0.02, shieldTime: 3 },
  },
  {
    id: "skill.crimson_mark", kind: "skill", slot: "any", rarity: "common", behavior: "crimsonMark", nameKey: "skill.crimson_mark.name", descKey: "skill.crimson_mark.desc", sourceRef: "skill.0008",
    fx: { color: "#ff6a6a", style: "steel" },
    icon: { shape: "blade", hue: "#e05050" },
    params: { cooldown: 4.5, window: 8, dmg: { bleed: { ap: 4.6, attackEffect: 0, proc: 1, chain: true } }, bleedTicksBase: 7, bleedGap: 0.15, firstProc: 1, laterProc: 0.25, slow: 0.7 },
  },
  {
    id: "skill.frost_fang", kind: "skill", slot: "any", rarity: "common", behavior: "frostFang", nameKey: "skill.frost_fang.name", descKey: "skill.frost_fang.desc", sourceRef: "skill.0010",
    fx: { color: "#9fdcff", style: "frost" },
    icon: { shape: "paw", hue: "#8fd0f0" },
    params: {
      cooldown: 7, channel: 0.1, recastWindow: 2.5, dash: 2.2, dashTime: 0.12, hitDelay: 0.03, lifesteal: 0.12, // 規格 COMMON_ICE.md
      dmg: { first: { ap: 1.3, bonusHp: 0.05, element: "cold", attackEffect: 0, proc: 1 }, second: { ap: 2.4, bonusHp: 0.1, element: "cold", attackEffect: 0, proc: 1 } },
      stages: [
        { arcDeg: 90, radius: 4, knockback: 1.35, knockbackTime: 0.35, kbStart: 2, kbEnd: 0.8, kbFar: 4, stun: 0.5 },
        { arcDeg: 90, radius: 5, knockback: 2.75, knockbackTime: 0.45, kbStart: 2, kbEnd: 0.7, kbFar: 4, stun: 1 },
      ],
    },
  },
  {
    id: "skill.twin_balance", kind: "skill", slot: "any", rarity: "common", behavior: "twinBalance", nameKey: "skill.twin_balance.name", descKey: "skill.twin_balance.desc", sourceRef: "skill.0011",
    fx: { color: "#f0f0d0", style: "light" },
    icon: { shape: "blade", hue: "#e8f0d8" },
    params: { cooldown: 5.5, post: 0.05, arcDeg: 180 /* 規格 DewCollider 11 點輪廓＝半徑 5 的半圓（portable/common_melee_guard.json skill.0011；GAME_AUDIT S11） */, radius: 5, delay: 0.05, dash: 2.25, dashTime: 0.15, dmg: { physical: { ad: 2, attackEffect: 1, proc: 1 }, magic: { ap: 2, type: "magic", attackEffect: 0, proc: 1 } } },
  },
  {
    id: "skill.wall_breaker", kind: "skill", slot: "any", rarity: "common", behavior: "wallBreaker", nameKey: "skill.wall_breaker.name", descKey: "skill.wall_breaker.desc", sourceRef: "skill.0014",
    fx: { color: "#f0a060", style: "steel" },
    icon: { shape: "fist", hue: "#f0a060" },
    params: { cooldown: 5.5, channel: 0.1, post: 0.1, width: 5, length: 6, offset: 1.5, dmg: { slam: { ap: 1.8, attackEffect: 0, proc: 1 } }, immuneMultiplier: 2.8, stun: 1, knockback: 6, knockbackSpeed: 25 },
  },
  {
    id: "skill.swift_slash", kind: "skill", slot: "any", rarity: "common", behavior: "swiftSlash", nameKey: "skill.swift_slash.name", descKey: "skill.swift_slash.desc", sourceRef: "skill.0019",
    fx: { color: "#c8f0e0", style: "steel" },
    icon: { shape: "wind", hue: "#c8f0e0" },
    params: { cooldown: 7, distance: 5.5, duration: 0.22, boxWidth: 1.5, boxLength: 2.5, boxOffset: 0.61, dmg: { slash: { ad: 2.2, attackEffect: 0.5, proc: 1 } }, firstHitCooldownCut: 0.4 },
  },
  {
    id: "skill.whirl_blade", kind: "skill", slot: "any", rarity: "common", behavior: "whirlBlade", nameKey: "skill.whirl_blade.name", descKey: "skill.whirl_blade.desc", sourceRef: "skill.0020",
    fx: { color: "#d8e8f0", style: "steel" },
    icon: { shape: "spin", hue: "#d8e8f0" },
    params: { cooldown: 10, duration: 3.5, radius: 3.5, ellipseY: 0.75, dmg: { spin: { ad: 1.2, attackEffect: 0.35, proc: 0.5 } }, interval: 0.48, recastAfter: 0.75 },
  },
];

