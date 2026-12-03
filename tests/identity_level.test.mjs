// 被動也能升級（規格：Identity 是一般記憶，升級之井可升；使用者 2026-12-03）：equipment.identityLevel，井的價格同記憶；建英雄時被動照等級；換新的被動從 1 級開始。
import { createContent } from "../src/content/index.js";
import { createWorld } from "../src/sim/world.js";
import { newRun, upgradeItem, upgradeCost, identityLevel } from "../src/run/run.js";

const content = createContent();

export default {
  "升級之井升被動：扣夢塵、等級 +1，建出來的英雄被動是那個等級"(t) {
    const run = newRun(content, { seed: 1, heroId: "hero.flinttrail" });
    t.eq(identityLevel(run.equipment), 1, "開局 1 級");
    run.dust = 500;
    const cost = upgradeCost(content, { kind: "skill", id: run.equipment.identity, level: 1 }, null);
    const r = upgradeItem(content, run, { kind: "skill", slot: "identity" });
    t.ok(r.ok && r.cost === cost, `升級成功（${cost} 夢塵）`);
    t.eq(run.dust, 500 - cost, "扣了夢塵");
    t.eq(identityLevel(run.equipment), 2, "被動 2 級");
    const w = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1, encounter: { kind: "waves", waves: [], scale: { hp: 1, damage: 1 } }, heroSetup: { heroId: "hero.flinttrail", equipment: run.equipment, hp: null } });
    t.eq(w.hero.skills.identity.level, 2, "英雄的被動是 2 級");
  },
  "夢塵不夠就不能升；舊存檔沒有 identityLevel＝1 級"(t) {
    const run = newRun(content, { seed: 1, heroId: "hero.verdedge" });
    run.dust = 0;
    t.eq(upgradeItem(content, run, { kind: "skill", slot: "identity" }).reason, "dust");
    t.eq(identityLevel({ identity: "skill.guardedge" }), 1);
  },
};
