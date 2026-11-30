// 區域包：熔脊（Zone_LavaLand，tier 1）的敵人與首領 AI（behavior 名稱 → { think, act, preUpdate? }，合併進 src/sim/enemies/index.js 的 ENEMY_AI）。
// 資料在 src/content/batches/zone_lavaland.js。規則見 docs/ZONE_PACK_GUIDE.md；交接文件 docs/zones/lavaland.md。
//   一般敵人：zone_lavaland_enemies.js；首領赤燼泰坦：zone_lavaland_boss.js；共用工具（火焰地面、撞牆擊退、充能冷卻）：zone_lavaland_common.js。
import { lavaWolf, lavaSpider, lavaMagmadon, lavaElemental, lavaPillar } from "./zone_lavaland_enemies.js";
import { lavaInfernus } from "./zone_lavaland_boss.js";

export default {
  enemyAi: { lavaWolf, lavaSpider, lavaMagmadon, lavaElemental, lavaPillar, lavaInfernus },
};
