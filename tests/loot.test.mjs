// 掉落稀有度（規格 LootManager.json）：一般表與 High 表的比例、獨特與 excludeFromPool 不掉落。
import { createContent } from "../src/content/index.js";
import { newRun, rollSkill, rollEssence, LOOT_RARITY } from "../src/run/run.js";
import { createRng } from "../src/sim/rng.js";

const content = createContent();
const N = 6000;
const share = (items, kind) => {
  const c = {};
  for (const it of items) { const r = content.get(it.id).rarity ?? "common"; c[r] = (c[r] ?? 0) + 1; }
  return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v / items.length]));
};

export default {
  "記憶：稀有度比例接近規格表（史詩 13.5%、稀有 30%）；獨特、不掉落的不出現"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" }), rng = createRng(11);
    const items = Array.from({ length: N }, () => rollSkill(content, run, rng));
    const s = share(items);
    t.ok(Math.abs((s.epic ?? 0) - LOOT_RARITY.skill.normal.epic) < 0.025, `史詩 ${(s.epic * 100).toFixed(1)}%`);
    t.ok(Math.abs((s.rare ?? 0) - LOOT_RARITY.skill.normal.rare) < 0.03, `稀有 ${(s.rare * 100).toFixed(1)}%`);
    t.ok(!s.unique, "沒有獨特");
    t.ok(items.every((it) => !content.get(it.id).excludeFromPool), "沒有 excludeFromPool");
  },
  "精華：指定最低稀有度時用 High 表且不低於它"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" }), rng = createRng(12);
    const items = Array.from({ length: N }, () => rollEssence(content, run, rng, "rare"));
    const s = share(items);
    t.ok(!s.common, "沒有常見");
    t.ok(Math.abs((s.epic ?? 0) - LOOT_RARITY.essence.high.epic) < 0.03, `史詩 ${(s.epic * 100).toFixed(1)}%`);
    t.ok(items.every((it) => it.quality >= 10), "品質合法");
  },
};
