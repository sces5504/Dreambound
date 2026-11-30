// 模擬處理器批次「heroes_more_b」：skills＝技能處理器（同 src/sim/skills/index.js 的 SKILL_HANDLERS），essences＝精華處理器（同 src/sim/essences.js）。
// 赤砧（Vesper）在 heroes_more_b_vesper.js、星屑匠（Yubar）在 heroes_more_b_yubar.js、既有角色的額外特性在 heroes_more_b_extra.js。
import * as vesper from "./heroes_more_b_vesper.js";
import * as yubar from "./heroes_more_b_yubar.js";
import * as extra from "./heroes_more_b_extra.js";

export default {
  skills: {
    // 赤砧
    maceBasic: vesper.maceBasic, anvilCharge: vesper.anvilCharge, scorchSlam: vesper.scorchSlam, vowLeap: vesper.vowLeap,
    anvilSanctum: vesper.anvilSanctum, sunRite: vesper.sunRite, steadfastAnvil: vesper.steadfastAnvil, mercyHammer: vesper.mercyHammer,
    // 星屑匠
    starFlicker: yubar.starFlicker, etherLoop: yubar.etherLoop, novaBurst: yubar.novaBurst, starCataclysm: yubar.starCataclysm,
    stillBreath: yubar.stillBreath, exoticCore: yubar.exoticCore, starConvergence: yubar.starConvergence,
    // 既有角色的額外特性
    parryMaster: extra.parryMaster, parryGuard: extra.parryGuard, iceColdPresence: extra.iceColdPresence, iceDash: extra.iceDash,
    sharedPain: extra.sharedPain, blastArtist: extra.blastArtist, burningFist: extra.burningFist, deathQuartet: extra.deathQuartet,
  },
  essences: {},
};
