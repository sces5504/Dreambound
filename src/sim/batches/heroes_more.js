// 模擬處理器批次「heroes_more」：伊芮（hero.0001）、綴頁（hero.0002）、蘚語（hero.0007）的技能處理器。
// skills＝技能處理器（同 src/sim/skills/index.js 的 SKILL_HANDLERS），essences＝精華處理器（同 src/sim/essences.js）。
// 每位角色一個輔助檔：heroes_more_aurena.js、heroes_more_bismuth.js、heroes_more_nachia.js；召喚物系統 heroes_more_summons.js；共用工具 heroes_more_common.js。
// 資料與說明在 src/content/batches/heroes_more.js。
import * as aurena from "./heroes_more_aurena.js";
import * as bismuth from "./heroes_more_bismuth.js";
import * as nachia from "./heroes_more_nachia.js";

export default {
  skills: {
    // 伊芮
    aurenaRendClaw: aurena.aurenaRendClaw, aurenaRingFeathers: aurena.aurenaRingFeathers,
    aurenaWarmRift: aurena.aurenaWarmRift, aurenaCopperGlint: aurena.aurenaCopperGlint,
    aurenaPressingPulse: aurena.aurenaPressingPulse, aurenaEchoRing: aurena.aurenaEchoRing,
    // 綴頁
    bismuthPrismEyes: bismuth.bismuthPrismEyes, bismuthSprint: bismuth.bismuthSprint,
    bismuthFallingPages: bismuth.bismuthFallingPages, bismuthEmberRing: bismuth.bismuthEmberRing,
    bismuthOpenSlash: bismuth.bismuthOpenSlash, bismuthDuskRain: bismuth.bismuthDuskRain,
    // 蘚語
    nachiaPackHeart: nachia.nachiaPackHeart, nachiaLifeCircle: nachia.nachiaLifeCircle, nachiaLeafWaltz: nachia.nachiaLeafWaltz,
    nachiaLeafHoundCall: nachia.nachiaLeafHoundCall, nachiaMoonPact: nachia.nachiaMoonPact,
    nachiaGroveCommand: nachia.nachiaGroveCommand, nachiaSerpentBlessing: nachia.nachiaSerpentBlessing,
  },
  essences: {},
};
