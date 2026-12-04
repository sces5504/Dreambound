// 鉚影 Rivetshade（規格 hero.0004）的技能資料。數值照 docs/spec/HEROES.md；處理器在 src/sim/skills/hero_rivetshade.js。

const SHADOW = { color: "#c49aff", style: "shadow" };

export const RIVETSHADE_SKILLS = [
  {
    id: "skill.rivet_blade", kind: "skill", slot: "basic", behavior: "meleeBasic", nameKey: "skill.rivet_blade.name", descKey: "skill.rivet_blade.desc", sourceRef: "attack.0004",
    icon: { shape: "blade", hue: "#b4a2b8" }, fx: { color: "#e0d0ff", style: "steel" },
    params: { cooldown: 1.2, range: 3.8, channel: 0.1, critChannel: 0.05, arcDeg: 80, mainRatio: 1, otherRatio: 0.5 }, // 使用者 2026-12-04：「跳傷害有延遲，普攻範圍要調大」→ 出手 0.25 → 0.1 秒（同女武神）、射程 3 → 3.8、60° → 80°（規格 attack.0004 是 0.25／3／60）
  },
  {
    id: "skill.shade_step", kind: "skill", slot: "movement", behavior: "dodgeDash", nameKey: "skill.shade_step.name", descKey: "skill.shade_step.desc", sourceRef: "skill.0069",
    icon: { shape: "wind", hue: "#9a7ab8" }, fx: SHADOW,
    params: { distance: 5, minDistance: 2, speed: 85, ease: "linear", charges: 2, rechargeTime: 3, resetsBasic: true, keepFacing: true },
  },
  {
    id: "skill.edge_momentum", kind: "skill", slot: "identity", behavior: "edgeMomentum", nameKey: "skill.edge_momentum.name", descKey: "skill.edge_momentum.desc", sourceRef: "skill.0034",
    icon: { shape: "blade", hue: "#d090a0" }, fx: SHADOW,
    params: { convert: 0.5, convertM: 0.75, critWindow: 5, bossHeal: { ad: 2, m: 0.5 } }, // 規格 HUSK_TRAITS
  },
  {
    id: "skill.wind_scar", kind: "skill", slot: "identity", behavior: "windScar", nameKey: "skill.wind_scar.name", descKey: "skill.wind_scar.desc", sourceRef: "skill.0140",
    icon: { shape: "wind", hue: "#b090e0" }, fx: SHADOW,
    params: { critWindow: 4, duration: 4, cooldown: 1.2, range: 8, length: 8.5, width: 3, dashTime: 0.25, uncollidable: 0.15, unstoppable: 0.25, mainRatio: 1, otherRatio: 0.5, heal: { ad: 0.11, m: 0.5 }, dmg: { slash: { ad: 0.75, element: "dark", attackEffect: 0, proc: 1 } } }, // 規格 HUSK_TRAITS：普攻 1／0.5＋追加 0.75 AD 暗傷
  },
  {
    id: "skill.cross_edge", kind: "skill", slot: "q", behavior: "crossEdge", nameKey: "skill.cross_edge.name", descKey: "skill.cross_edge.desc", sourceRef: "skill.0080",
    icon: { shape: "crossdash", hue: "#ff5a64" }, fx: SHADOW,
    iconForms: { dash: { shape: "crossdash", hue: "#ff5a64" }, spin: { shape: "spin", hue: "#5aa8ff" } }, // 兩種型態：衝刺型紅、旋轉型藍（規格星座 BlueFormOnly＝只剩旋轉、DodgeResetOnRed＝衝刺）；HUD 依目前型態換圖示（src/ui/hud.js）
    params: {
      cooldown: 7.5, dashDistance: 6, dashTime: 0.1, dashLength: 2, dashWidth: 1.5, dashProtect: 0.35, dashCut: 0.35, spinWindup: 0.6, spinSpeed: 100, spinRadius: 4.3, spinCutPer: 0.15, spinCutMax: 0.6, afterSlow: -50, afterSlowTime: 0.5, afterBasicBlock: 0.1,
      dmg: { dash: { ad: 1.55, element: "dark", attackEffect: 1, proc: 1 }, spin: { ad: 2.3, element: "dark", attackEffect: 1, proc: 1 } },
    },
  },
  {
    id: "skill.ink_nail", kind: "skill", slot: "q", behavior: "inkNail", nameKey: "skill.ink_nail.name", descKey: "skill.ink_nail.desc", sourceRef: "skill.0148",
    icon: { shape: "arrow", hue: "#8a6ac8" }, fx: SHADOW,
    params: { cooldown: 12, channel: 0.15, startOffset: 0.5, length: 17, radius: 0.5, speed: 130, firstHitCut: 0.5, ampPerHit: 0.05, markTime: 3, behind: 1.5, blinkSpeed: 60, blinkProtect: 0.25, dmg: { nail: { ap: 3.4, element: "dark", attackEffect: 1, proc: 1 } } },
  },
  {
    id: "skill.tide_stance", kind: "skill", slot: "r", skillType: "ultimate", behavior: "tideStance", nameKey: "skill.tide_stance.name", descKey: "skill.tide_stance.desc", sourceRef: "skill.0090",
    icon: { shape: "crown", hue: "#a080f0" }, fx: SHADOW,
    params: { cooldown: 50 /* 使用者調整：終極充能需求減半（規格 100） */, duration: 10, adBase: 30, adPerLevel: 5, rangeBonus: 0.5, hasteBase: 20, hastePerLevel: 10, waveLength: 13, waveOffset: 0.5, waveRadius: 2.89, waveSpeed: 50, waveEndSpeed: 5, waveDecel: 110, dmg: { wave: { ap: 4, element: "dark", attackEffect: 0, proc: 1 } } }, // 規格 HUSK_R；波無攻擊效果欄位（假設 0）
  },
  {
    id: "skill.mist_veil", kind: "skill", slot: "r", behavior: "mistVeil", nameKey: "skill.mist_veil.name", descKey: "skill.mist_veil.desc", sourceRef: "skill.0152",
    icon: { shape: "eye", hue: "#9a8ac0" }, fx: SHADOW,
    params: { cooldown: 10, blink: 3.5, stealth: 3, speed: 20, castGrace: 0.05, hurtGrace: 1, revealGrace: 0.65, revealRadius: 1.65, revealTime: 1.45, burstRadius: 3.5, knockback: 1.25, knockbackTime: 0.25, dmg: { burst: { ad: 3.5, element: "dark", attackEffect: 0, proc: 1 } } }, // 規格 HUSK_R：結束爆發 attackEffect 0
  },
];
