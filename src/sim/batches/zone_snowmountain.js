// 區域包：霜燧峰（Zone_SnowMountain，tier 1）的敵人與首領 AI（behavior 名稱 → { think, act, preUpdate? }，合併進 src/sim/enemies/index.js 的 ENEMY_AI）。
// 一般敵人在 zone_snowmountain_enemies.js，首領凜冬獵王在 zone_snowmountain_boss.js。資料在 src/content/batches/zone_snowmountain.js。規則見 docs/ZONE_PACK_GUIDE.md。
import { snowIceDancer, snowShards, snowScavenger, snowWolf, snowViking } from "./zone_snowmountain_enemies.js";
import { snowSkoll } from "./zone_snowmountain_boss.js";

export default {
  enemyAi: { snowIceDancer, snowShards, snowScavenger, snowWolf, snowViking, snowSkoll },
};
