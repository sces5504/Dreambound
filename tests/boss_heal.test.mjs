// 打倒首領後回滿血（src/sim/boss_heal.js，使用者指示；規格沒有＝假設）：花在 3 秒內慢慢補滿，換新的英雄（提交重建）也接著補、清房存檔是滿血。
import { stepWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { killEntity } from "../src/sim/combat.js";
import { BOSS_HEAL_SECONDS } from "../src/sim/boss_heal.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { sharedContent, idle, bossArena, bossReady } from "./arena.mjs";

const content = sharedContent();

function bossWorld() {
  const w = bossArena("enemy.riftcrown", { room: "room.riftcrown_clearing", seed: 1234, scale: { hp: 1, damage: 0 }, initialDelay: null, log: true });
  bossReady(w, "enemy.riftcrown", { walk: 60, until: (b) => !b.spawning });
  return w;
}

export default {
  "首領倒下 → 發 hero.bossHeal（療癒之花）、3 秒內慢慢補到滿血、最後只發一次 heal 數字"(t) {
    const w = bossWorld();
    const boss = w.entities.find((e) => e.boss && e.alive);
    t.ok(boss, "首領出場");
    w.hero.hp = 10;
    killEntity(w, boss, w.hero);
    // 首領死亡有一段頓幀／慢動作，等到花開
    for (let i = 0; i < 120 && !w.eventLog.some((e) => e.kind === "hero.bossHeal"); i++) stepWorld(w, idle());
    t.eq(w.eventLog.filter((e) => e.kind === "hero.bossHeal").length, 1, "花開了（只開一次）");
    for (let i = 0; i < 60 * 1.5; i++) stepWorld(w, idle());
    t.ok(w.hero.hp > 10 && w.hero.hp < w.hero.maxHp, `1.5 秒時補到一半左右（${Math.round(w.hero.hp)}／${w.hero.maxHp}）`);
    for (let i = 0; i < 60 * BOSS_HEAL_SECONDS; i++) stepWorld(w, idle());
    t.eq(w.hero.hp, w.hero.maxHp, "補滿");
    t.eq(w.eventLog.filter((e) => e.kind === "heal" && e.reason === "bossHeal").length, 1, "回復數字只跳一次");
  },

  "整局流程：首領房清房時存檔就是滿血；回血中換配裝（重建英雄）也接著補到滿"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 16, heroId: "hero.verdedge" });
    const bossNode = s.run.map.nodes.findIndex((n) => n.type === "boss");
    s.run.devTeleport = bossNode;
    s.chooseNode(bossNode);
    if (s.world.nodeType === "antechamber") { // 首領前廳：走進出口的觸發圈 → 首領房（src/run/boss_antechamber.js）
      s.world.hero.x = s.world.room.exitAt.x; s.world.hero.y = s.world.room.exitAt.y;
      s.step(idle());
    }
    const w = s.world;
    const c = content.get(w.roomId).params.arena?.center; // 原版首領房：站進場地區段才開戰
    if (c) { w.hero.x = c.x; w.hero.y = c.y; }
    for (let i = 0; i < 60 * 8 && !w.entities.some((e) => e.boss && e.alive && !e.spawning); i++) s.step(idle());
    const boss = w.entities.find((e) => e.boss && e.alive);
    t.ok(boss, "首領出場");
    w.hero.hp = 20;
    killEntity(w, boss, w.hero);
    for (let i = 0; i < 120 && !w.bossHeal; i++) s.step(idle());
    t.ok(w.bossHeal, "開始回血");
    const before = w.hero;
    s.edit({ type: "swapSkills", a: "q", b: "w" }); // 提交 → 重建英雄
    const rebuilt = w.hero;
    t.ok(rebuilt !== before, "英雄重建了");
    for (let i = 0; i < 60 * 2.5 && !s.run.cleared.includes(bossNode); i++) s.step(idle());
    t.ok(s.run.cleared.includes(bossNode), "清房");
    t.eq(s.run.hp, Math.round(rebuilt.maxHp), "清房存檔＝滿血（回血還在補也算）");
    for (let i = 0; i < 60 * BOSS_HEAL_SECONDS; i++) s.step(idle());
    t.eq(w.hero, rebuilt);
    t.eq(w.hero.hp, w.hero.maxHp, "重建後的英雄補滿");
  },
};
