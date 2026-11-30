// 內容批次總表：規格資料夾的大量記憶／精華／角色分批放在這個資料夾，每個檔案 export default
//   { definitions, locale, behaviors, fx, essenceFx }，這裡合併後交給 index.js（資料）、locale.js（文字）、behaviors.js（驗證）、
//   skill_fx_recipes.js（特效配方）。模擬處理器在 src/sim/batches/ 同名檔案。新增批次：兩邊各加一個檔案並在兩個 index 登記。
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
import specRooms from "./spec_rooms.js"; // 原版房間（規格佈局，src/content/room_layouts/）
import curses from "./curses.js"; // 詛咒（22 種＋惶惶的說明）
import lucidDreams from "./lucid_dreams.js"; // 清醒夢（15 種）

export const BATCHES = [memoriesCommonRareA, memoriesRareB, memoriesEpicLegendary, essencesCommonRare, essencesEpicLegendary, heroesMore, heroesMoreB, starsMore, roommodsMore, zonedarkcave, zonelavaland, zonesnowmountain, zonesky, zonedespair, zonespecial, specRooms, curses, lucidDreams];
export const BATCH_DEFINITIONS = BATCHES.flatMap((b) => b.definitions ?? []);
export const BATCH_LOCALE = Object.assign({}, ...BATCHES.map((b) => b.locale ?? {}));
export const BATCH_BEHAVIORS = Object.assign({}, ...BATCHES.map((b) => b.behaviors ?? {}));
export const BATCH_FX = Object.assign({}, ...BATCHES.map((b) => b.fx ?? {}));
export const BATCH_ESSENCE_FX = Object.assign({}, ...BATCHES.map((b) => b.essenceFx ?? {}));
export const BATCH_ASSETS = BATCHES.flatMap((b) => b.assets ?? []); // 區域包的素材綁定（併入 assets.js）
