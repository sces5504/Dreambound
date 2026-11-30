// 商人貨架（規格 PropEnt_Merchant_Jonas：skillTypeCount 3、gemTypeCount 3；星座加貨＝記憶、精華各 +1）與攤位位置（src/run/shop_stands.js）。
// 2026-11-30 使用者指示：預設 6 件（3 記憶＋3 精粹），魅商之星 8 件。
import { createContent } from "../src/content/index.js";
import { newRun, enterNode, SHOP_BASE } from "../src/run/run.js";
import { shopStandPositions } from "../src/run/shop_stands.js";
import { layoutOf } from "../src/content/room_layouts/index.js";
import { makeGrid, isWalkable } from "../src/sim/room_grid.js";

const content = createContent();

/** 開一局、直接走進第一個商人節點，回傳貨架。 */
function shopOf(stars = [], heroId = "hero.verdedge") {
  const run = newRun(content, { seed: 21, heroId, stars });
  const node = run.map.nodes.findIndex((n) => n.type === "merchant");
  run.devTeleport = node;
  enterNode(content, run, node);
  return run.shops[node];
}

export default {
  "預設 6 件：3 個記憶在前、3 顆精華在後（不再固定一顆稀有）"(t) {
    t.eq(SHOP_BASE, { skill: 3, essence: 3 });
    const goods = shopOf();
    t.eq(goods.map((g) => g.kind), ["skill", "skill", "skill", "essence", "essence", "essence"]);
    t.ok(goods.every((g) => g.price > 0 && !g.sold));
  },

  "魅商之星（最高等級 100%）：8 件＝4 記憶＋4 精華；再加挑剔客 10 件"(t) {
    const charm = { id: "star.monster_charm", level: content.get("star.monster_charm").params.values.length };
    t.eq(content.get("star.monster_charm").params.values.at(-1), 1, "規格 Se_Star_I_MoreShopItems 最高等級 addChance 1");
    const goods = shopOf([charm]);
    t.eq(goods.map((g) => g.kind).join(","), "skill,skill,skill,skill,essence,essence,essence,essence");
    const lac = { id: "star.lac_shop_more", level: content.get("star.lac_shop_more").params.values.length };
    t.eq(shopOf([charm, lac], "hero.flinttrail").length, 10, "挑剔客是燧痕（Lacerta）專屬星");
  },

  "每個商人房都有 10 個攤位：原本 4 個不動、其餘在可走格上、彼此至少隔 1.2 格、不擋出生點／出口／商人／貓／設施"(t) {
    const rooms = content.all("room").filter((r) => r.behavior === "merchant" || r.params.fixedProps?.some((f) => f.kind === "unmannedMerchant"));
    t.ok(rooms.length >= 20, `商人房 ${rooms.length} 間`);
    for (const r of rooms) {
      const stands = shopStandPositions(r.params, 10);
      t.eq(stands.length, 10, r.id);
      t.eq(stands.slice(0, 4), r.params.shopStands.map((s) => ({ x: s.x, y: s.y })), `${r.id} 原本的 4 個攤位不變`);
      for (let i = 0; i < stands.length; i++) for (let j = i + 1; j < stands.length; j++) {
        t.ok(Math.hypot(stands[i].x - stands[j].x, stands[i].y - stands[j].y) >= 1.19 || (i < 4 && j < 4), `${r.id} 攤位 ${i}、${j} 太近`);
      }
      const layout = r.params.layout ? layoutOf(r.params.layout) : null;
      if (layout) {
        const g = makeGrid(layout);
        const keepClear = [layout.hero, ...layout.exits.map((e) => e.at), [r.params.altar.x, r.params.altar.y], [r.params.altar.x + 2.4, r.params.altar.y + 0.8], ...(r.params.fixedProps ?? []).map((f) => [f.x, f.y])];
        for (const s of stands.slice(4)) {
          t.ok(isWalkable(g, s.x, s.y), `${r.id} 攤位 (${s.x}, ${s.y}) 不在可走格`);
          for (const p of keepClear) t.ok(Math.hypot(p[0] - s.x, p[1] - s.y) >= 1.79, `${r.id} 攤位 (${s.x}, ${s.y}) 擋到出生點／出口／商人／貓／設施 (${p})`);
        }
      }
      else for (const s of stands) t.ok(s.x > 0 && s.y > 0 && s.x < r.params.w && s.y < r.params.h, `${r.id} 攤位在房間內`);
    }
  },
};
