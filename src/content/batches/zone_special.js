// 區域包：特殊首領與樞光庭（Zone_Primus tier −1、隱藏／特殊入口首領）的資料總表——首領、衍生物、房間、區域定義、文字、行為驗證、素材綁定。
// 每位首領的資料在同資料夾的 zone_special_<首領>.js，這裡只合併。模擬在 src/sim/batches/zone_special*.js，畫面在 src/render/zone_packs/zone_special*.js。
// 規則見 docs/ZONE_PACK_GUIDE.md，交接見 docs/zones/special.md。
import primus from "./zone_special_primus.js";
import polaris from "./zone_special_polaris.js";
import maw from "./zone_special_maw.js";
import obliviax from "./zone_special_obliviax.js";
import erebos from "./zone_special_erebos.js";
import lightElemental from "./zone_special_light.js";

const PARTS = [primus, polaris, maw, obliviax, erebos, lightElemental];

export default {
  definitions: PARTS.flatMap((p) => p.definitions ?? []),
  locale: Object.assign({}, ...PARTS.map((p) => p.locale ?? {})),
  behaviors: Object.assign({}, ...PARTS.map((p) => p.behaviors ?? {})),
  assets: PARTS.flatMap((p) => p.assets ?? []),
};
