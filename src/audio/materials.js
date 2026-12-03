// 敵人的「肉質」→ 受擊聲與死亡聲用哪一組（hit_<材質>、death_<材質>）。使用者 2026-12-03：受擊要依敵人的肉質給不同的回饋，不要都是金屬聲。
// 依規格包 content_audio_profiles.json 的聲音家族＋新造型（docs/VISUAL_UNITS.md）判斷；沒列到的敵人（新加的）用 flesh。
// 呼叫者：src/audio/event_sounds.js（hit、death 事件）；tests/audio_events.test.mjs 檢查每個敵人都有材質。

export const MATERIALS = ["flesh", "wood", "shell", "stone", "crystal", "spirit", "metal", "slime"];

export const ENEMY_MATERIAL = {
  // 暮穗林
  "enemy.bristlefoot": "wood",    // 覆苔棘獸（規格：木質、葉擦、厚爪）
  "enemy.buttonback": "shell",    // 甲蟲
  "enemy.mossbladder": "slime",   // 苔囊（會吐的囊袋）
  "enemy.slatepincer": "shell",   // 磐鉗（甲殼）
  "enemy.burlmaul": "wood",       // 樹人
  "enemy.riftcrown": "shell",     // 首領：甲殼／焦岩
  // 靛痕庭（墨影兵、墨獸）
  "enemy.hangblade": "spirit", "enemy.rentsleeve": "spirit", "enemy.hookspear": "spirit", "enemy.inkeave": "spirit",
  "enemy.emberhorn": "flesh",     // 伏獸
  "enemy.flintseal": "metal", "enemy.foldedge": "metal", // 雙首領：衣甲與兵刃
  // 礦潮穴
  "enemy.ashwing": "flesh",       // 蝙蝠
  "enemy.cragclaw": "shell",      // 洞穴蜘蛛
  "enemy.gloomshard": "crystal",  // 幽晶元素
  "enemy.misttail": "flesh",      // 盲螈
  "enemy.bellwarden": "flesh",    // 骨鰭游獸
  "enemy.lampseer": "spirit", "enemy.echoshade": "spirit", // 袍與骨
  // 熔脊
  "enemy.cinderwalker": "stone",  // 熔岩元素
  "enemy.riftspider": "shell",
  "enemy.forgefist": "stone",     // 熔岩重獸
  "enemy.scorchtracker": "flesh", // 熔狼
  "enemy.lava_pillar": "stone",
  "enemy.cinder_titan": "stone",
  // 霜燧峰
  "enemy.rimedancer": "crystal", "enemy.driftshard": "crystal",
  "enemy.notchaxe": "flesh",      // 人形（皮甲）
  "enemy.rimestalker": "flesh",   // 霜狼
  "enemy.northoath": "metal", "enemy.winterking": "metal",
  // 風桅群島
  "enemy.prismrunner": "crystal", "enemy.lumenhulk": "crystal", "enemy.vinehulk": "wood",
  "enemy.gustling": "spirit", "enemy.starseed": "crystal", "enemy.duskweaver": "spirit",
  // 寂鐘原
  "enemy.despair_displacer": "flesh", "enemy.despair_dreadbug": "shell", "enemy.despair_fly": "shell", "enemy.despair_rat": "flesh",
  "enemy.despair_artillery": "shell", "enemy.despair_spawner": "slime", "enemy.despair_pillar": "stone", "enemy.despair_egg": "shell",
  "enemy.despair_azurak": "stone", // 地龍（岩鱗）
  // 特殊首領／樞光庭
  "enemy.trioath": "metal",
  "enemy.polaris": "metal", "enemy.polaris_beacon": "crystal",
  "enemy.maw_devourer": "flesh", "enemy.maw_pactbeast": "flesh",
  "enemy.obliviax_hunter": "shell", "enemy.obliviax_phantom": "spirit",
  "enemy.erebos": "spirit", "enemy.erebos_slowbuoy": "spirit", "enemy.erebos_beambuoy": "crystal", "enemy.erebos_vortex": "spirit",
  "enemy.light_warden": "crystal", "enemy.light_mote": "spirit",
};

/** 敵人（或它的 contentId）的材質；英雄召喚物（葉犬、狼人、幼龍）＝flesh。 */
export function materialOf(contentId) {
  return ENEMY_MATERIAL[contentId] ?? "flesh";
}

/** 打得壞的場景物件（prop.kind）的材質：夢塵石＝晶、金礦石＝石；其他（箱子、燃燒的樹…）＝木。 */
export const PROP_MATERIAL = { dreamStone: "crystal", goldStone: "stone" };
export function propMaterialOf(kind) {
  return PROP_MATERIAL[kind] ?? "wood";
}
