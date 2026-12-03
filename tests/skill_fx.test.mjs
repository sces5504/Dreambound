// 特效配方規約（docs/CONTENT_RULES.md「特效配方」，src/content/skill_fx_recipes.js）：
// 配方裡的 pixelfx 都真的存在、主要特效不重複濫用、沒有遮擋視野的光柱、非斬擊技能不用斬擊、每個精華配方的 procKind 都有模擬事件。
import fs from "node:fs";
import { createContent } from "../src/content/index.js";
import { fxNamesIn } from "../src/render/skill_fx.js";
import { BANNED_PFX } from "../src/content/content_rules.js";
import { ESSENCE_FX } from "../src/content/skill_fx_recipes.js";
import { t as t_ } from "../src/content/locale.js";

const content = createContent();
const root = new URL("../src/vendor/pixelfx/fx/", import.meta.url);
const SLASHES = ["melee/sword-slash", "melee/double-slash", "melee/spin-slash", "melee/heavy-cleave", "melee/scythe-reap"];
const SLASH_WORDS = /斬|劍|刃|鋒|掃/;

export default {
  "配方裡的每個 pixelfx 檔案都存在"(t) {
    for (const name of fxNamesIn(content)) t.ok(fs.existsSync(name.startsWith("custom/") ? new URL(`../src/render/fx_custom/${name.slice(7)}.js`, import.meta.url) : new URL(`${name}.js`, root)), `${name} 不存在`); // custom/＝專案自製（src/render/fx_custom/）
  },
  "沒有被禁止的特效（光柱、側視動作）"(t) {
    for (const name of fxNamesIn(content)) t.ok(!BANNED_PFX.some((b) => name.startsWith(b)), `${name} 被禁止`);
  },
  "主要特效不濫用：同一個 pixelfx 當第一個特效的技能最多 4 個"(t) {
    const count = new Map();
    for (const def of content.all("skill")) {
      // custom/buff-aura 不算：它是「身上小特效」的共用零件（繞身光點、火星、小星…，各自的樣子與顏色不同），不是招式的主特效
      const first = new Set(Object.values(def.fx?.pfx ?? {}).map((list) => list[0]?.fx).filter((name) => name && name !== "custom/buff-aura"));
      for (const name of first) count.set(name, [...(count.get(name) ?? []), def.id]);
    }
    for (const [name, ids] of count) t.ok(ids.length <= 4, `${name} 被 ${ids.length} 個技能當主特效：${ids.join(", ")}`);
  },
  "名稱與說明沒有斬擊意思的技能，不用斬擊特效"(t) {
    for (const def of content.all("skill")) {
      const text = t_(def.nameKey) + t_(def.descKey);
      const uses = Object.values(def.fx?.pfx ?? {}).flat().filter((it) => SLASHES.includes(it.fx));
      if (uses.length) t.ok(SLASH_WORDS.test(text), `${def.id} 不是斬擊卻用了 ${uses[0].fx}`);
    }
  },
  "精華配方的 procKind 都有對應的模擬事件"(t) {
    // 精華處理器在 src/sim/essences.js 與批次檔 src/sim/batches/*.js
    const dir = new URL("../src/sim/batches/", import.meta.url);
    const src = [fs.readFileSync(new URL("../src/sim/essences.js", import.meta.url), "utf8"), ...fs.readdirSync(dir).filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(new URL(f, dir), "utf8"))].join("\n");
    for (const [id, r] of Object.entries(ESSENCE_FX)) t.ok(src.includes(`kind: "${r.procKind}"`) || src.includes(`"${r.procKind}"`), `${id} 的 ${r.procKind} 沒有 essence.proc 事件`);
  },
};
