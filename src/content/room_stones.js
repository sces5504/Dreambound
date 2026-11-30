// 房間的預設礦石（規格 RoomProps.cs 的區域 defaultProps；assets/by_type/PropSpawnRule.json、PropEnt_Stone_*.cs、EntityStatus.json）。
// 每個戰鬥房第一次進入時依區域擲骰放置；打一下扣 1（takeOneDamageOnHit），打碎給金幣／夢塵（×玩家人數，本作單人）。
// 呼叫者：src/run/room_stones.js（放置）、src/sim/room_mods.js（建成實體）、src/render/interact_marks.js（畫法與標示）。

/** 礦石種類：hits＝要打幾下；gold／dust＝[基礎, 每區域索引]。 */
export const STONE_KINDS = {
  goldStone: { hits: 2, gold: [10, 3] }, // PropEnt_Stone_Gold：10+3×區域索引 金幣
  dreamStone: { hits: 3, dust: [16, 2] }, // PropEnt_Stone_DreamDust：16+2×區域索引 夢塵
};

const NORMAL = [{ kind: "goldStone", chance: 0.35, count: [1, 3] }, { kind: "dreamStone", chance: 0.75, count: [1, 2] }];

/** 區域 → 預設礦石規則（規格 props_<Zone>_Default）。漆黑礦石（礦潮穴 5%）本作還沒有內容，先不放。 */
export const ZONE_STONES = {
  "zone.duskhusk": NORMAL, // props_Forest_Default
  "zone.inkcourt": NORMAL, // props_Ink_Default
  "zone.windmast": NORMAL, // props_Sky_Default
  "zone.frostflint": NORMAL, // props_SnowMountain_Default
  "zone.kilnridge": NORMAL, // props_LavaLand_Default
  "zone.darkcave": NORMAL, // props_DarkCave_Default（另有 PitchBlackOre 5%：未實作）
  "zone.hushbell": [{ kind: "dreamStone", chance: 1, count: [2, 3] }, { kind: "goldStone", chance: 1, count: [2, 2] }], // props_Despair_Default
};

/** 暮穗林起點房（props_Forest_Start）：各 1。 */
export const FOREST_START_STONES = [{ kind: "goldStone", chance: 1, count: [1, 1] }, { kind: "dreamStone", chance: 1, count: [1, 1] }];
