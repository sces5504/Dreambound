// 區域包：特殊首領與樞光庭（Zone_Primus tier −1、隱藏／特殊入口首領）的首領 AI 總表。資料在 src/content/batches/zone_special*.js。
// 每位首領一個檔案（zone_special_<首領>.js），共用工具在 zone_special_kit.js。規則見 docs/ZONE_PACK_GUIDE.md，交接見 docs/zones/special.md。
import primus from "./zone_special_primus.js";
import polaris from "./zone_special_polaris.js";
import maw from "./zone_special_maw.js";
import obliviax from "./zone_special_obliviax.js";
import erebos from "./zone_special_erebos.js";
import lightElemental from "./zone_special_light.js";

const PARTS = [primus, polaris, maw, obliviax, erebos, lightElemental];

export default {
  enemyAi: Object.assign({}, ...PARTS.map((p) => p.enemyAi ?? {})),
};
