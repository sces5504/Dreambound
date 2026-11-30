// 模擬處理器批次總表（對應 src/content/batches/）：合併後由 src/sim/skills/index.js 與 src/sim/essences.js 使用。
import memoriesCommonRareA from "./memories_common_rare_a.js";
import memoriesRareB from "./memories_rare_b.js";
import memoriesEpicLegendary from "./memories_epic_legendary.js";
import essencesCommonRare from "./essences_common_rare.js";
import essencesEpicLegendary from "./essences_epic_legendary.js";
import heroesMore from "./heroes_more.js";
import heroesMoreB from "./heroes_more_b.js";
import starsMore from "./stars_more.js";
import roommodsMore from "./roommods_more.js";
import zonedarkcave from "./zone_darkcave.js";
import zonelavaland from "./zone_lavaland.js";
import zonesnowmountain from "./zone_snowmountain.js";
import zonesky from "./zone_sky.js";
import zonedespair from "./zone_despair.js";
import zonespecial from "./zone_special.js";

const ALL = [memoriesCommonRareA, memoriesRareB, memoriesEpicLegendary, essencesCommonRare, essencesEpicLegendary, heroesMore, heroesMoreB, starsMore, roommodsMore, zonedarkcave, zonelavaland, zonesnowmountain, zonesky, zonedespair, zonespecial];
export const BATCH_SKILL_HANDLERS = Object.assign({}, ...ALL.map((b) => b.skills ?? {}));
export const BATCH_ESSENCE_HANDLERS = Object.assign({}, ...ALL.map((b) => b.essences ?? {}));
export const BATCH_STAR_HANDLERS = Object.assign({}, ...ALL.map((b) => b.stars ?? {}));
export const BATCH_ROOMMOD_HANDLERS = Object.assign({}, ...ALL.map((b) => b.roomMods ?? {}));
export const BATCH_ENEMY_AI = Object.assign({}, ...ALL.map((b) => b.enemyAi ?? {})); // 區域包的敵人 AI
