// 教學的配裝課程（src/run/tutorial_lessons.js）：每一步都用 session 的模擬按鍵／編輯操作逐步走完，
// 確認沒做到不會前進、做到才前進、弄丟課程物品會再補、教學物品都拿得到、不寫存檔。
import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { killEntity } from "../src/sim/combat.js";
import { TUTORIAL_ITEMS } from "../src/run/tutorial_lessons.js";
import { UNAVAILABLE_CONTENT } from "../src/content/unavailable.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const killAll = (w) => { for (const e of w.entities) if (e.alive && e.type === "enemy") { e.invulnUntil = 0; e.hp = 0; killEntity(w, e, w.hero); } };

/** 開教學、甦醒、打完第一區，停在記憶課程第一步。 */
function toFirstLesson() {
  const storage = createMemoryStorage();
  const s = createSession({ content, storage });
  s.startTutorial();
  const w = s.world, tu = w.tutorial;
  const run = (n, cmd = {}) => { for (let i = 0; i < n; i++) s.step(idle(cmd)); };
  const press = (cmd) => { s.step(idle(cmd)); s.step(idle()); };
  const tp = (p) => { w.hero.x = p.x; w.hero.y = p.y; };
  const ground = () => s.run.items[s.run.currentNode] ?? [];
  const groundOf = (id) => ground().find((i) => i.id === id);
  run(1); press({ interact: true }); run(70);
  tp(w.room.sections[tu.def.sections.first].goal); run(90);
  killAll(w); run(40);
  return { s, w, tu, storage, run, press, tp, ground, groundOf };
}

export default {
  "教學物品都是拿得到的常見記憶／精華（不在 unavailable、不是 excludeFromPool）"(t) {
    for (const it of Object.values(TUTORIAL_ITEMS)) {
      t.ok(content.has(it.id), `${it.id} 存在`);
      const d = content.get(it.id);
      t.ok(!UNAVAILABLE_CONTENT.has(it.id) && !d.excludeFromPool && !d.unavailable, `${it.id} 拿得到`);
      t.eq(it.kind === "skill" ? [d.slot, d.rarity ?? "common"] : [d.rarity], it.kind === "skill" ? ["any", "common"] : ["common"], `${it.id} 是常見、任何槽可裝`);
    }
  },

  "記憶課程：祭壇 → 撿起進空槽 → 施放 → 編輯互換 → 槽滿拿在手上 → 放進槽（舊的掉地上）→ G 拆解"(t) {
    const { s, w, tu, run, press, tp, ground, groundOf } = toFirstLesson();
    const eq = s.run.equipment;
    t.eq([tu.stage, tu.prompt], ["lesson1", "tutorial.altarSkill"]);
    t.ok(tu.doors.first.some((c) => w.room.grid.closed[c]), "課程中第一道門還關著");
    t.eq(eq.slots.e?.id, TUTORIAL_ITEMS.starter.id, "E 槽開局放了一個記憶（槽才會滿）");
    run(120);
    t.eq(tu.prompt, "tutorial.altarSkill", "沒互動不會前進");
    t.ok(w.flags.altarReady && w.loot.shrine?.type === "skill", "記憶祭壇亮著");
    // 1. 喚醒祭壇 → 掉出固定的記憶
    tp(w.loot.shrine); press({ interact: true }); run(40);
    t.eq(tu.prompt, "tutorial.pickSkill");
    t.ok(groundOf(TUTORIAL_ITEMS.memory.id), "祭壇掉出墨矢");
    // 弄丟課程物品（G 拆掉）→ 再放一個
    const firstUid = groundOf(TUTORIAL_ITEMS.memory.id).uid;
    tp(groundOf(TUTORIAL_ITEMS.memory.id)); press({ dismantle: true }); run(2);
    const again = groundOf(TUTORIAL_ITEMS.memory.id);
    t.ok(again && again.uid !== firstUid, "課程記憶被拆掉：再放一個（不會卡住）");
    t.eq(tu.prompt, "tutorial.pickSkill");
    // 2. 撿起 → 自動進空的 W 槽
    tp(again); press({ interact: true }); run(2);
    t.eq([eq.slots.w?.id, tu.prompt, tu.promptVars], [TUTORIAL_ITEMS.memory.id, "tutorial.castSkill", { slot: "w" }], "進了空槽 W，提示要按那一槽");
    t.ok(w.hero.tutorialProtected, "換配裝重建的英雄也有教學保護");
    run(30);
    t.eq(tu.prompt, "tutorial.castSkill", "沒施放不會前進");
    // 3. 施放
    press({ w: true, ax: w.hero.x + 5, ay: w.hero.y }); run(3);
    t.eq(tu.prompt, "tutorial.swapSkills", "施放後 → 編輯面板互換");
    // 4. 編輯面板互換兩個記憶
    run(30);
    t.eq(tu.prompt, "tutorial.swapSkills");
    t.ok(s.edit({ type: "swapSkills", a: "q", b: "w" }).ok); run(2);
    t.eq([eq.slots.q?.id, tu.prompt], [TUTORIAL_ITEMS.memory.id, "tutorial.pickHeld"]);
    // 5. 槽滿：撿起拿在手上
    const swapItem = groundOf(TUTORIAL_ITEMS.swap.id);
    t.ok(swapItem, "地上又放了一個記憶");
    tp(swapItem); press({ interact: true }); run(2);
    t.eq([s.run.held?.id, tu.prompt], [TUTORIAL_ITEMS.swap.id, "tutorial.placeHeld"], "四槽都滿 → 拿在手上");
    // 6. 按技能鍵放進 E：舊記憶掉在地上
    press({ e: true }); run(2);
    t.eq([eq.slots.e?.id, s.run.held, tu.prompt], [TUTORIAL_ITEMS.swap.id, null, "tutorial.dismantleGround"]);
    const old = groundOf(TUTORIAL_ITEMS.starter.id);
    t.ok(old, "換下的舊記憶掉在地上");
    // 7. G 拆解地上的記憶
    const dust0 = s.run.dust;
    tp(old); press({ dismantle: true }); run(2);
    t.ok(s.run.dust > dust0, "拆解得到夢塵");
    t.eq([tu.lessonDone, tu.stage], ["memory", "move2"], "記憶課程完成 → 開門往前");
    t.ok(!tu.doors.first.some((c) => w.room.grid.closed[c]), "第一道門打開");
    t.eq(ground().length, 0, "地上沒有剩下課程物品");
  },

  "精華課程：祭壇 → 撿起（手上）→ 鑲進 → 互換記憶精華留在槽 → 同種合併 → 編輯面板拆解 → 升級之井 → 拖到面板外；之後裂隙完成教學、不寫存檔"(t) {
    const { s, w, tu, storage, run, press, tp, groundOf } = toFirstLesson();
    const eq = s.run.equipment;
    tu.lessonDone = "memory"; run(2); // 記憶課程在上一個測試逐步驗過
    tp(w.room.sections[tu.def.sections.second].goal); run(120);
    killAll(w); run(90); killAll(w); run(60);
    t.eq([tu.stage, tu.prompt], ["lesson2", "tutorial.altarEssence"]);
    t.ok(w.flags.altarReady && w.loot.shrine?.type === "essence", "精華祭壇亮著（同一個節點換了一座祭壇）");
    run(60);
    t.eq(tu.prompt, "tutorial.altarEssence", "沒互動不會前進");
    // 1. 喚醒精華祭壇
    tp(w.loot.shrine); press({ interact: true }); run(40);
    t.eq(tu.prompt, "tutorial.pickEssence");
    // 2. 撿起 → 拿在手上
    tp(groundOf(TUTORIAL_ITEMS.essence.id)); press({ interact: true }); run(2);
    t.eq([s.run.held?.id, tu.prompt], [TUTORIAL_ITEMS.essence.id, "tutorial.socketEssence"]);
    // 3. 按技能鍵鑲進 Q 槽（滑鼠右鍵）
    press({ q: true }); run(2);
    t.eq([eq.gems.q[0]?.id, tu.prompt], [TUTORIAL_ITEMS.essence.id, "tutorial.keepEssence"]);
    // 4. 互換記憶：精華留在原槽
    const memQ = eq.slots.q.id;
    t.ok(s.edit({ type: "swapSkills", a: "q", b: "r" }).ok); run(2);
    t.eq([eq.gems.q[0]?.id, eq.slots.r.id, tu.prompt], [TUTORIAL_ITEMS.essence.id, memQ, "tutorial.mergeEssence"], "記憶換走了、精華還在 Q 槽");
    // 5. 撿同種精華：合併
    const q0 = eq.gems.q[0].quality;
    tp(groundOf(TUTORIAL_ITEMS.essence.id)); press({ interact: true }); run(2);
    t.ok(eq.gems.q[0].quality > q0, `合併提升品質（${q0} → ${eq.gems.q[0].quality}）`);
    t.eq([s.run.held, tu.prompt], [null, "tutorial.dismantleEdit"]);
    // 6. 撿起另一顆，在編輯面板拆解（G 不算）
    tp(groundOf(TUTORIAL_ITEMS.spare.id)); press({ interact: true }); run(2);
    t.eq(s.run.held?.id, TUTORIAL_ITEMS.spare.id);
    const dust0 = s.run.dust;
    t.ok(s.edit({ type: "dismantle", target: { kind: "held" } }).ok); run(2);
    t.ok(s.run.dust > dust0, "編輯面板拆解得到夢塵");
    t.eq(tu.prompt, "tutorial.well");
    // 7. 升級之井：離井太遠不能升級；站在旁邊升級
    const well = w.loot.props.find((p) => p.kind === "well");
    t.ok(well, "升級之井出現");
    tp({ x: w.room.sections[tu.def.sections.second].goal.x - 6, y: w.room.sections[tu.def.sections.second].goal.y });
    t.ok(!s.edit({ type: "upgrade", target: { kind: "skill", slot: "q" } }).ok, "離井太遠不能升級");
    tp(well); run(1);
    const lv = eq.slots.q.level;
    t.ok(s.edit({ type: "upgrade", target: { kind: "skill", slot: "q" } }).ok, "夢塵夠（不夠時教學會補）");
    run(2);
    t.eq([eq.slots.q.level, eq.slots.q.wellDust > 0, tu.prompt], [lv + 1, true, "tutorial.dropFloor"]);
    // 8. 拖到面板外＝卸下丟地上
    run(30);
    t.eq(tu.prompt, "tutorial.dropFloor");
    t.ok(s.edit({ type: "unequip", target: { kind: "essence", slot: "q", index: 0 } }).ok); run(2);
    t.eq([tu.lessonDone, tu.stage], ["essence", "rift"], "精華課程完成 → 開門走向裂隙");
    t.ok(groundOf(TUTORIAL_ITEMS.essence.id), "丟下的精華在地上");
    // 裂隙：完成教學
    tp(w.room.sections[tu.def.sections.rift].goal); run(5);
    tp(w.room.exitAt); press({ interact: true });
    t.eq([s.view, s.tutorialDone], ["title", true], "教學完成 → 標題");
    t.eq(JSON.stringify(storage.dump()), JSON.stringify(createMemoryStorage().dump()), "整個教學都沒寫存檔");
  },
};
