// 區域包：寂鐘原（Zone_Despair，tier 3）的敵人與首領 AI（behavior 名稱 → { think, act, preUpdate? }，合併進 src/sim/enemies/index.js 的 ENEMY_AI）。
// 資料在 src/content/batches/zone_despair.js。規則見 docs/ZONE_PACK_GUIDE.md，交接見 docs/zones/despair.md。
//   一般敵人與衍生物：zone_despair_enemies.js；首領 pool 0＋翻滾：zone_despair_boss.js；首領 pool 1：zone_despair_boss_hard.js；共用工具：zone_despair_kit.js。

import { despairDisplacer, despairDreadBug, despairFly, despairRat, despairArtillery, despairSpawner, despairPillar, despairEgg } from "./zone_despair_enemies.js";
import { despairAzurak } from "./zone_despair_boss.js";

export default {
  enemyAi: { despairDisplacer, despairDreadBug, despairFly, despairRat, despairArtillery, despairSpawner, despairPillar, despairEgg, despairAzurak },
};
