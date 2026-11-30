// 角色資料。每位角色以穩定 ID 引用招式；起始配裝在選角畫面挑選。
// 行為（behavior）對應 src/sim/hero.js 的處理器；數值可依試玩調整。
// sourceRef 只是「靈感來源」註記（規格包的原始 ID），遊戲邏輯不讀它。

export const HEROES = [
  {
    id: "hero.verdedge",
    kind: "hero",
    behavior: "duelist",
    nameKey: "hero.verdedge.name",
    sourceRef: "hero.0006",
    params: {
      // 規格 catalogs/travelers.json（Hero_Mist）：成長為每級，首版英雄等級 1
      maxHp: 250,
      attackDamage: 51, // AD
      abilityPower: 33, // AP
      armor: 2,
      critChance: 0, // 規格：基礎暴擊 0
      critMultiplier: 2, // 規格：暴擊 ×2 再 ×(1+暴擊增幅)
      moveSpeed: 5.2, // 格/秒
      attackSpeed: 1.0,
      radius: 0.46,
    },
    // 每級成長（規格 HEROES.md：HP +25%/級、AD +2、AP +2、護甲 +1），由 src/sim/progression.js 套用
    growth: { maxHp: { pct: 25 }, attackDamage: { flat: 2 }, abilityPower: { flat: 2 }, armor: { flat: 1 } },
    // 普攻與迴避是固定的；q / r / identity 由配裝選擇
    refs: {
      basicAttack: "skill.edge_combo",
      movement: "skill.quickstep",
    },
    // 起始配裝候選（規格 hero_loadouts.json：hero.0006）。每槽在選角時各選一個；W、E 開局是空的。
    slots: {
      q: ["skill.lunge", "skill.fleche"],
      r: ["skill.resolve", "skill.riposte"],
      identity: ["skill.guardedge", "skill.vanguard", "skill.parry_master"], // parry_master：規格 Identity 特性，依主題分配（本作設計，src/content/batches/heroes_more_b.js）
    },
  },
  {
    id: "hero.flinttrail", kind: "hero", behavior: "duelist", nameKey: "hero.flinttrail.name", sourceRef: "hero.0005",
    params: { maxHp: 220, attackDamage: 43, abilityPower: 41, armor: 0, critChance: 0, critMultiplier: 2, moveSpeed: 5.2, attackSpeed: 1.0, radius: 0.4 },
    growth: { maxHp: { pct: 20 }, attackDamage: { flat: 1 }, abilityPower: { flat: 1 } },
    refs: { basicAttack: "skill.flint_rifle", movement: "skill.side_skim" },
    slots: { q: ["skill.ember_muzzle", "skill.fire_load"], r: ["skill.gap_shot", "skill.fix_star"], identity: ["skill.cannon_core", "skill.echo_burst", "skill.blast_artist", "skill.burning_fist"] },
  },
  {
    id: "hero.rimeforge", kind: "hero", behavior: "duelist", nameKey: "hero.rimeforge.name", sourceRef: "hero.0003",
    params: { maxHp: 265, attackDamage: 35, abilityPower: 44, armor: 2, critChance: 0, critMultiplier: 2, moveSpeed: 4.9, attackSpeed: 1.0, radius: 0.55 },
    growth: { maxHp: { pct: 25 }, attackDamage: { flat: 1 }, abilityPower: { flat: 1 }, armor: { flat: 1 } },
    refs: { basicAttack: "skill.rime_staff", movement: "skill.ice_trail" },
    slots: { q: ["skill.frost_dome", "skill.forge_throw"], r: ["skill.frost_guard", "skill.ice_fist"], identity: ["skill.frost_vein", "skill.storm_fin", "skill.ice_cold_presence", "skill.shared_pain"] },
  },
  {
    id: "hero.rivetshade", kind: "hero", behavior: "duelist", nameKey: "hero.rivetshade.name", sourceRef: "hero.0004",
    params: { maxHp: 250, attackDamage: 64, abilityPower: 32, armor: 2, critChance: 0, critMultiplier: 2, moveSpeed: 5.2, attackSpeed: 1.0, radius: 0.46 },
    growth: { maxHp: { pct: 25 }, attackDamage: { flat: 4 }, armor: { flat: 1 } },
    refs: { basicAttack: "skill.rivet_blade", movement: "skill.shade_step" },
    slots: { q: ["skill.cross_edge", "skill.ink_nail"], r: ["skill.tide_stance", "skill.mist_veil"], identity: ["skill.edge_momentum", "skill.wind_scar", "skill.death_quartet"] },
  },
];
