// 大廳的既視感（src/run/dejavu.js，規格 PlayGameManager.DoDejavuSpawn、CONTROL_AND_LOBBY.md）：清單範圍、開局裝上、免費、沒選＝開局完全不變。
import { createContent } from "../src/content/index.js";
import { newRun } from "../src/run/run.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { dejavuPool, isDejavuItem, applyDejavu, DEJAVU_SKILL_LEVEL, DEJAVU_GEM_QUALITY } from "../src/run/dejavu.js";

const content = createContent();
const HERO = "hero.verdedge";
const RANK = ["common", "rare", "epic", "legendary", "unique"];

export default {
  "清單：記憶只有任何槽可裝的（排除角色專屬、被動、迴避、普攻）與 excludeFromPool；精華排除 excludeFromPool；各依稀有度排序"(t) {
    const { skills, essences } = dejavuPool(content);
    t.ok(skills.length > 50 && essences.length > 50, `清單太少 ${skills.length}/${essences.length}`);
    t.ok(skills.every((d) => d.kind === "skill" && d.slot === "any" && !d.excludeFromPool));
    t.ok(essences.every((d) => d.kind === "essence" && !d.excludeFromPool));
    const hero = content.get(HERO);
    for (const id of [...hero.slots.q, ...hero.slots.r, ...hero.slots.identity]) t.ok(!isDejavuItem(content, id), `角色技能不該出現 ${id}`);
    t.ok(!content.all("skill").some((d) => d.excludeFromPool && isDejavuItem(content, d.id)));
    for (const list of [skills, essences]) {
      const ranks = list.map((d) => RANK.indexOf(d.rarity ?? "common"));
      t.ok(ranks.every((r, i) => i === 0 || r >= ranks[i - 1]), "依稀有度排序");
    }
  },

  "選記憶：開局裝在第一個空的技能槽（W），等級 1；免費（夢塵、金幣不變）"(t) {
    const id = dejavuPool(content).skills.find((d) => d.rarity === "legendary").id;
    const base = newRun(content, { seed: 7, heroId: HERO });
    const run = newRun(content, { seed: 7, heroId: HERO, dejavu: id });
    t.eq(run.equipment.slots.w?.id, id);
    t.eq(run.equipment.slots.w.level, DEJAVU_SKILL_LEVEL);
    t.eq(run.equipment.slots.q.id, base.equipment.slots.q.id, "原本的配裝不動");
    t.eq([run.dust, run.gold], [base.dust, base.gold], "免費：不扣任何貨幣");
    t.eq(run.dejavu, id);
  },

  "選精華：開局鑲在第一個空的精華插槽，品質 100"(t) {
    const id = dejavuPool(content).essences.find((d) => d.rarity === "epic").id;
    const run = newRun(content, { seed: 7, heroId: HERO, dejavu: id });
    t.eq(run.equipment.gems.q[0]?.id, id);
    t.eq(run.equipment.gems.q[0].quality, DEJAVU_GEM_QUALITY);
  },

  "沒選或不合法的 id：開局跟沒有既視感完全一樣（回放不受影響）"(t) {
    const base = newRun(content, { seed: 11, heroId: HERO });
    t.eq(newRun(content, { seed: 11, heroId: HERO, dejavu: null }), base);
    const hero = content.get(HERO);
    t.eq(newRun(content, { seed: 11, heroId: HERO, dejavu: hero.slots.q[0] }), base, "角色專屬技能不能當既視感");
    t.eq(newRun(content, { seed: 11, heroId: HERO, dejavu: "skill.not_exist" }), base);
  },

  "槽都滿了就拿在手上；手上也有東西就不給"(t) {
    const id = dejavuPool(content).skills[0].id;
    const run = newRun(content, { seed: 3, heroId: HERO });
    for (const s of ["w", "e"]) run.equipment.slots[s] = { uid: run.uidSeq++, id: dejavuPool(content).skills[5].id, level: 1 };
    t.eq(applyDejavu(content, run, id).held, true);
    t.eq(run.held.id, id);
    const uid = run.uidSeq;
    t.eq(applyDejavu(content, run, id), null);
    t.eq(run.uidSeq, uid, "沒給就不動 uid");
  },

  "大廳開局流程：session.newRun 帶既視感 → 存檔讀回來還在"(t) {
    const storage = createMemoryStorage();
    const id = dejavuPool(content).essences[0].id;
    const s = createSession({ content, storage });
    s.newRun({ seed: 5, heroId: HERO, dejavu: id });
    t.eq(s.view, "map");
    t.eq(s.run.equipment.gems.q[0].id, id);
    const again = createSession({ content, storage });
    t.eq(again.continueRun().ok, true);
    t.eq(again.run.equipment.gems.q[0].id, id);
  },
};
