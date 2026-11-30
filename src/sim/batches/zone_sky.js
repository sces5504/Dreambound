// 區域包：風桅群島（Zone_Sky，tier 2）的敵人與首領 AI（behavior 名稱 → { think, act, preUpdate? }，合併進 src/sim/enemies/index.js 的 ENEMY_AI）。
// 資料在 src/content/batches/zone_sky.js。規則見 docs/ZONE_PACK_GUIDE.md，規格整理見 docs/zones/sky.md。
//   zone_sky_kit.js       共用工具（計時器、充能、曲線、聯集範圍、落點）
//   zone_sky_enemies.js   折光奔影、逐光巨軀／藤縛雲軀、逐風幼影、墜星核心
//   zone_sky_boss.js      暮星織者（階段、招式池、pool 0 招式）；zone_sky_boss_hard.js pool 1 招式
import { skyRunner, skyHulk, skyGustling, skyStarSeed } from "./zone_sky_enemies.js";
import { skyNyx } from "./zone_sky_boss.js";

export default {
  enemyAi: { skyRunner, skyHulk, skyGustling, skyStarSeed, skyNyx },
};
