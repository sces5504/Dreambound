// 一局流程的存檔漏洞（2026-12-02 全遊戲稽核抓到的）：清房後的生命要跟著提交存下來、獵人的迎接波打完不能重開重刷、
// 商人撤離後不能賣東西、拆解按鈕上的數字要跟真的拿到的一樣。這裡用真的 session＋記憶體存檔跑，重開＝用同一份存檔 continueRun。
import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { dustValue, dismantleEquipped } from "../src/run/run.js";
import { dismantlePreview } from "../src/run/star_effects.js";

const content = createContent();
const idle = { mx: 0, my: 0, ax: 0, ay: 0 };
const stepN = (s, n) => { for (let i = 0; i < n && s.view === "room"; i++) s.step(idle); };
const press = (s) => { s.step({ ...idle, interact: true }); s.step(idle); s.step(idle); };
const nodes = (s) => s.run.map.nodes;
const combatNext = (s, from, not = -1) => nodes(s)[from].edges.find((i) => i !== not && nodes(s)[i].type === "combat");

/** 開一局、進第一間戰鬥房、直接清掉。 */
function clearedRoom() {
  const storage = createMemoryStorage();
  const s = createSession({ content, storage });
  s.newRun({ seed: 16, heroId: "hero.verdedge", difficulty: "normal" });
  s.chooseNode(combatNext(s, s.run.currentNode));
  s.dev({ type: "god", on: true });
  s.dev({ type: "clear" });
  stepN(s, 30);
  s.world.devGod = false;
  return { s, storage };
}
const reload = (storage) => { const s = createSession({ content, storage }); s.continueRun(); return s; };
/** 在英雄旁邊放一個互動要素並站到它前面。 */
function standAt(s, kind) {
  s.dev({ type: "spawn", kind });
  const p = s.world.loot.props.find((q) => q.kind === kind);
  s.world.hero.x = p.x; s.world.hero.y = p.y + 1;
}

const tests = {
  "清房後用指引祭壇補的血：重開遊戲還在"(t) {
    const { s, storage } = clearedRoom();
    s.world.hero.hp = 100; s.run.hp = 100;
    s.dev({ type: "gold", amount: 500 });
    standAt(s, "guidance");
    press(s);
    for (let i = 0; i < 70; i++) s.step(idle); // 回復圈 1 秒後才炸開
    const healed = s.world.hero.hp;
    t.ok(healed > 100, `祭壇有補血（${healed}）`);
    t.eq(reload(storage).world.hero.hp, Math.round(healed), "重開後是補過的生命");
  },
  "清房後在崩解祭壇付生命換金幣：重開遊戲不會把生命退回來"(t) {
    const { s, storage } = clearedRoom();
    standAt(s, "disintegration");
    const before = s.world.hero.hp;
    press(s);
    t.ok(s.world.hero.hp < before && s.run.gold > 0, "付了生命、拿到金幣");
    const s2 = reload(storage);
    t.eq([s2.world.hero.hp, s2.run.gold], [Math.round(s.world.hero.hp), s.run.gold], "重開後生命與金幣都是付完之後的");
  },
  "被獵人佔領的房間：迎接波打完後重開遊戲，不會再刷一次迎接波"(t) {
    const { s, storage } = clearedRoom();
    const A = s.run.currentNode;
    const leave = () => { s.world.flags.exitReached = true; s.step(idle); };
    leave();
    s.chooseNode(combatNext(s, A, 0)); s.dev({ type: "god", on: true }); s.dev({ type: "clear" }); stepN(s, 30); leave();
    s.run.map.hunter.statuses[A] = 100; // 獵人佔領了清過的 A
    s.chooseNode(A);
    t.ok(s.run.roomEntry.hunted && s.world.encounter.welcome, "回到 A：有迎接波");
    s.dev({ type: "god", on: true });
    for (let k = 0; k < 40 && s.world.welcome?.state !== "done"; k++) { stepN(s, 60); s.dev({ type: "butcher" }); }
    stepN(s, 60);
    t.eq([s.world.welcome?.state, s.run.roomEntry.hunted], ["done", false], "打完就記下來");
    const s2 = reload(storage);
    t.ok(!s2.world.encounter.welcome, "重開後沒有迎接波");
    t.eq(s2.run.gold, s.run.gold, "金幣不變");
  },
  "商人撤離的商人房：不能賣配裝"(t) {
    const { s } = clearedRoom();
    const node = nodes(s)[s.run.currentNode];
    node.type = "merchant"; node.mods = ["roommod.no_merchant"];
    const gold = s.run.gold;
    t.ok(!s.edit({ type: "sell", target: { kind: "skill", slot: "q" } })?.ok, "賣不掉");
    t.eq(s.run.gold, gold);
    node.mods = [];
    t.ok(s.edit({ type: "sell", target: { kind: "skill", slot: "q" } })?.ok, "商人在的時候可以賣");
  },
  "拆解按鈕上的夢塵＝真的拿到的（含星座的拆解加成）"(t) {
    const { s } = clearedRoom();
    const star = content.all("star").find((d) => d.params.effect === "dismantleBonus" || d.params.effects?.dismantleBonus); // 夢塵癮改成 dustIncome 後，改用通用星「拆解加成」
    t.ok(star, "有拆解加成的星座");
    s.run.stars = [{ id: star.id, level: 1 }];
    const item = { kind: "skill", ...s.run.equipment.slots.q }; // 編輯面板給按鈕的物品長這樣
    const shown = dismantlePreview(content, s.run, item, dustValue(content, item));
    const before = s.run.dust;
    const r = dismantleEquipped(content, s.run, { kind: "skill", slot: "q" });
    t.ok(r.ok && !r.rerolled, "拆掉了");
    t.eq(s.run.dust - before, shown, "顯示的數字跟拿到的一樣");
    t.ok(shown !== Math.round(dustValue(content, item)), "而且真的有吃到星座加成");
  },
};

export default tests;
