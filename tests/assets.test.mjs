// 驗收 5：換素材後重跑同一案例，關鍵玩法事件相同；另以「只加資料」新增一項精華並實際撿起、裝上。
// 註：模擬不讀素材，所以 Node 端的換素材重播只能證明「素材清單不會影響模擬」。
// 畫面端的驗證：瀏覽器開 ?replay=full_run_seed16&assets=alt（以及 assets=missing），
// 重播時畫面真的用替代素材繪製，結束面板顯示「✔ 一致」（見 docs/ACCEPTANCE.md）。

import { createContent } from "../src/content/index.js";
import { ASSET_SETS } from "../src/content/assets_alt.js";
import { createSession } from "../src/run/session.js";
import { replayRun, createRecordingStorage } from "./harness.mjs";
import { comparable, loadCase } from "./replay.test.mjs";
import { autopilot } from "../src/bot/autopilot.js";

/** 用指定的 Q 槽精華開局，機器人玩到躍刺（Q 槽）第一下命中為止，回傳那一下。 */
function firstLungeHit(content, gems) {
  const s = createSession({ content, storage: createRecordingStorage() });
  s.newRun({ seed: 16, heroId: "hero.verdedge" });
  s.run.equipment.gems.q = gems;
  for (let room = 0; room < 4; room++) {
    s.chooseNode(s.run.map.nodes[s.run.currentNode].edges[0]);
    s.world.eventLog = [];
    for (let i = 0; i < 60 * 120 && s.view === "room"; i++) {
      s.step(autopilot(s.world));
      const hit = s.world?.eventLog.find((e) => e.kind === "hit" && e.slot === "q" && e.targetTeam === "enemy");
      if (hit) return { ...hit, room };
    }
  }
  return null;
}

// 只靠資料新增的精華：沿用既有的 nearAmp 處理器（近距離增傷），沒有新程式。名稱沿用既有字串鍵。
const WHETSTONE = {
  id: "essence.test_whetstone", kind: "essence", trigger: "damageMod", scope: "skill", behavior: "nearAmp", rarity: "common",
  nameKey: "essence.near_bastion.name", descKey: "essence.near_bastion.desc", icon: { shape: "gem", hue: "#ffffff" },
  params: { distance: 99, amp: { base: 1, m: 0 } },
};

export default {
  "換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變"(t) {
    const { script, golden } = loadCase("full_run_seed16");
    for (const name of ["alt", "missing"]) {
      const content = createContent({ assets: ASSET_SETS[name] });
      const a = comparable(replayRun(script, { content }).summary);
      t.eq(a.rooms, golden.rooms, `素材 ${name}：關鍵事件`);
      t.eq(a.saveHashes, golden.saveHashes, `素材 ${name}：存檔`);
    }
  },

  "替代素材確實不同（換了角色色盤與命中特效）"(t) {
    const find = (set, id, ev) => set.bindings.find((b) => b.contentId === id && b.event === ev).asset;
    t.notEq(find(ASSET_SETS.alt, "hero.verdedge", "sprite"), find(ASSET_SETS.default, "hero.verdedge", "sprite"));
    t.notEq(find(ASSET_SETS.alt, "hero.verdedge", "hit"), find(ASSET_SETS.default, "hero.verdedge", "hit"));
  },

  "只加資料新增一項精華：從地上撿起、放進 Q 槽，下一擊看得到效果，存檔讀檔正常"(t) {
    const content = createContent({ extraDefinitions: [WHETSTONE] });
    const storage = createRecordingStorage();
    const s = createSession({ content, storage });
    s.newRun({ seed: 16, heroId: "hero.verdedge" });
    s.chooseNode(s.run.map.nodes[s.run.currentNode].edges[0]);
    for (let i = 0; i < 60 * 120 && !s.world.flags.cleared; i++) s.step(autopilot(s.world));
    const node = s.run.currentNode;
    s.run.items[node].push({ uid: 9999, kind: "essence", id: WHETSTONE.id, quality: 30, x: 12, y: 12 });
    const press = (k) => { s.world.hero.x = 12; s.world.hero.y = 12; s.step({ mx: 0, my: 0, ax: 12, ay: 10, [k]: true }); s.step({ mx: 0, my: 0, ax: 12, ay: 10 }); };
    s.world.loot.items = s.run.items[node];
    press("interact");
    t.eq(s.run.held?.id, WHETSTONE.id, "拿在手上");
    press("q");
    t.eq(s.run.equipment.gems.q[0]?.id, WHETSTONE.id, "放進 Q 槽第一個插槽");
    t.ok(s.world.hero.skills.q.hitMods.length >= 1, "英雄重建後掛上命中修正");
    const s2 = createSession({ content, storage });
    t.ok(s2.continueRun().ok, "含新精華的存檔可讀");
    t.ok(!createSession({ content: createContent(), storage }).continueRun().ok, "內容表沒有它時清楚拒絕");
    // 同一場戰鬥、同一個躍刺：有精華時放大 ×2，且 nearAmp 依規格帶暴擊旗標（再 ×2）
    const without = firstLungeHit(content, [null, null, null]);
    const withGem = firstLungeHit(content, [{ uid: 1, id: WHETSTONE.id, quality: 30 }, null, null]);
    t.ok(without && withGem, "兩邊都打出躍刺");
    t.eq([withGem.room, withGem.tick], [without.room, without.tick], "同一下");
    t.ok(withGem.amount > without.amount * 1.8, `躍刺傷害 ${without.amount} → ${withGem.amount}`);
  },
};
