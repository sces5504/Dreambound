// 區域包：特殊首領與樞光庭（Zone_Primus tier −1、隱藏／特殊入口首領）的畫面總表（繪製器、新風格登記、主題）。
// 每位首領一個檔案（zone_special_<首領>.js），這裡只合併。規則見 docs/ZONE_PACK_GUIDE.md，交接見 docs/zones/special.md。
import primus from "./zone_special_primus.js";
import polaris from "./zone_special_polaris.js";
import maw from "./zone_special_maw.js";
import obliviax from "./zone_special_obliviax.js";
import erebos from "./zone_special_erebos.js";
import lightElemental from "./zone_special_light.js";
import { PIVOT_SCENE } from "./zone_special_primus_scene.js";
import { ARENA_SCENES, arenaExitFx } from "./zone_special_arena_scene.js";

const PARTS = [primus, polaris, maw, obliviax, erebos, lightElemental];

export default {
  painters: Object.assign({}, ...PARTS.map((p) => p.painters ?? {})),
  styled: Object.assign({}, ...PARTS.map((p) => p.styled ?? {})), // 新風格登記（docs/VISUAL_STYLE.md）
  themes: Object.assign({}, ...PARTS.map((p) => p.themes ?? {})),
  projectiles: Object.assign({}, ...PARTS.map((p) => p.projectiles ?? {})),
  draws: [...PARTS.flatMap((p) => p.draws ?? []), { hd2d: arenaExitFx }], // hd2d＝只給新畫面的更新步驟（特殊首領房的出口傳送門）
  // HD-2D 的場景主題（issue #45）：樞光庭 zone_special_primus_scene.js、五位特殊首領的手做首領房 zone_special_arena_scene.js
  scenes: { pivotlight: PIVOT_SCENE, ...ARENA_SCENES },
};
