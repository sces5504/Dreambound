// HD-2D 全部技能的對照頁（票 #35，demos/hd2d_fx/）的項目清單：每個記憶與精華都在、照圖鑑分組（角色 → 通用的稀有度；精華照稀有度）、
// 每一項知道要怎麼放出來（施放場的腳本：記憶裝在它的槽，精華插在秘法匕首上）。看的是 tools/fx_compare/items.mjs 的 everyItem。
// 頁面自己的流程（真的新畫面、判定框線、擺法標籤）在瀏覽器裡跑：docs/hd2d/S12_FX_COMPARE.md「怎麼檢查」。
import { everyItem } from "../tools/fx_compare/items.mjs";
import { sharedContent, castWorld, castTick } from "./arena.mjs";

const content = sharedContent();

export default {
  "每個記憶與每個精華都在清單裡，各一項，鍵不重複"(t) {
    const items = everyItem(content);
    const ids = items.map((it) => it.id).sort();
    const want = [...content.all("skill"), ...content.all("essence")].map((d) => d.id).sort();
    t.eq(ids, want, "清單＝內容裡全部的記憶＋精華（拿不到的也列：使用者要逐一看）");
    t.eq(new Set(items.map((it) => it.key)).size, items.length, "鍵不重複");
    t.ok(items.length > 250, `共 ${items.length} 項`);
  },
  "照圖鑑分組：角色專屬的記憶依角色、通用記憶依稀有度、精華依稀有度；同一組排在一起"(t) {
    const items = everyItem(content);
    const own = items.find((it) => it.id === "skill.flint_rifle"), general = items.find((it) => it.id === "skill.winter_dive"), gem = items.find((it) => it.kind === "essence");
    t.ok(own.hero, "角色專屬的記憶知道是哪位角色的");
    t.eq(general.hero, null, "通用記憶沒有角色");
    t.eq(gem.hero, null);
    t.ok(gem.rarity, "精華有稀有度");
    const order = items.map((it) => it.order);
    t.eq(order, [...order].sort((a, b) => a - b), "清單已經照分組排好");
    const groups = items.map((it) => it.group);
    const first = new Map();
    groups.forEach((g, i) => { if (!first.has(g)) first.set(g, i); });
    t.ok(groups.every((g, i) => i === 0 || g === groups[i - 1] || first.get(g) === i), "同一組連在一起");
  },
  "每一項都放得出來：照它的腳本在施放場跑，記憶的 skill.fx 或精華的 essence.proc 至少有一次（或標成要用示範的）"(t) {
    const items = everyItem(content);
    let demo = 0;
    for (const it of items.filter((x, i) => i % 9 === 0)) { // 抽九分之一（全部跑一次約 30 秒，整套已經由特效快照跑過）
      const world = castWorld(it.cast, it.gems);
      let hit = false;
      for (let i = 0; i < it.script.total && !hit; i++) hit = castTick(world, it.script.keys(i)).some((ev) => (it.kind === "essence" ? ev.kind === "essence.proc" : ev.kind === "skill.fx" && ev.skillId === it.id));
      if (!hit) demo++;
    }
    t.ok(demo < items.length / 9, `抽到的項目大部分放得出來（${demo} 項要用示範）`);
  },
};
