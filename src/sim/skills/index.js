// 招式處理器登錄：behavior 名稱 → 處理器。每個處理器可提供：
//   init(world, hero, skill, slot)   建立英雄時呼叫一次
//   tick(world, hero, skill, slot)   每 tick 呼叫（冷卻、被動掃描）
//   canUse(world, hero, skill)       現在能不能用
//   use(world, hero, skill, slot)    開始施放（通常設定 hero.action）
//   step(world, hero, skill)         施放進行中，每 tick 呼叫
//   recast(world, hero, skill)       再按（迴刃停止、霜牙第二段）

import { meleeBasic } from "./melee_basic.js";
import { dodgeDash } from "./dodge_dash.js";
import { lunge } from "./lunge.js";
import { fleche } from "./fleche.js";
import { resolve } from "./resolve.js";
import { riposte } from "./riposte.js";
import { guardedge, vanguard } from "./passives.js";
import * as common from "./common_skills.js";
import { rangedBasic } from "./ranged_basic.js";
import * as flint from "./hero_flinttrail.js";
import * as rime from "./hero_rimeforge.js";
import * as rivet from "./hero_rivetshade.js";
import { BATCH_SKILL_HANDLERS } from "../batches/index.js";
import { handlerTable } from "../handler_table.js";

const BASE_SKILL_HANDLERS = {
  meleeBasic, dodgeDash, lunge, fleche, resolve, riposte, guardedge, vanguard,
  backstep: common.backstep, inkBolt: common.inkBolt, duskStake: common.duskStake, frostFan: common.frostFan,
  glacierStomp: common.glacierStomp, crimsonMark: common.crimsonMark, frostFang: common.frostFang,
  twinBalance: common.twinBalance, wallBreaker: common.wallBreaker, swiftSlash: common.swiftSlash, whirlBlade: common.whirlBlade,
  rangedBasic,
  // 硝徑
  cannonCore: flint.cannonCore, echoBurst: flint.echoBurst, emberMuzzle: flint.emberMuzzle, fireLoad: flint.fireLoad, gapShot: flint.gapShot, fixStar: flint.fixStar,
  // 寒鑄
  frostVein: rime.frostVein, stormFin: rime.stormFin, frostDome: rime.frostDome, forgeThrow: rime.forgeThrow, frostGuard: rime.frostGuard, iceFistStance: rime.iceFistStance,
  // 鉚影
  edgeMomentum: rivet.edgeMomentum, windScar: rivet.windScar, crossEdge: rivet.crossEdge, inkNail: rivet.inkNail, tideStance: rivet.tideStance, mistVeil: rivet.mistVeil,
};

/** 總表：本體＋批次內容的處理器（查找時合併，見 handler_table.js）。 */
export const SKILL_HANDLERS = handlerTable(BASE_SKILL_HANDLERS, () => BATCH_SKILL_HANDLERS);
