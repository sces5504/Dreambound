// 內容取得規則：使用者設為拿不到的內容（src/content/unavailable.js）不會從任何隨機池出來、角色選不到；
// 角色專屬記憶不進掉落池（規格；2026-12-01 使用者確認）。
import { createContent } from "../src/content/index.js";
import { newRun, rollSkill, rollEssence } from "../src/run/run.js";
import { rollSkillOf, rollEssenceOf } from "../src/run/room_props.js";
import { dejavuPool } from "../src/run/dejavu.js";
import { UNAVAILABLE_CONTENT } from "../src/content/unavailable.js";
import { restoreRng } from "../src/sim/rng.js";

const content = createContent();

export default {
  "拿不到的內容：仍在內容裡（圖鑑、舊存檔），但標成 excludeFromPool＋unavailable；角色候選清單拿掉截擊律"(t) {
    for (const id of UNAVAILABLE_CONTENT) { t.ok(content.has(id), `${id} 還在`); t.ok(content.get(id).unavailable && content.get(id).excludeFromPool, `${id} 標記`); }
    t.ok(!content.get("hero.verdedge").slots.identity.includes("skill.parry_master"), "女武神被動候選沒有截擊律");
    const dv = dejavuPool(content); t.ok(![...dv.skills, ...dv.essences].some((d) => UNAVAILABLE_CONTENT.has(d.id)), "既視感選不到");
  },

  "隨機池：3000 次抽記憶／精華都不會出現拿不到的內容或角色專屬記憶"(t) {
    for (const heroId of ["hero.verdedge", "hero.rivetshade", "hero.flinttrail"]) {
      const run = newRun(content, { seed: 7, heroId });
      const rng = restoreRng(run.rng.loot);
      for (let i = 0; i < 1000; i++) {
        const s = rollSkill(content, run, rng, i % 3 === 0), e = rollEssence(content, run, rng, i % 4 === 0 ? "rare" : "common");
        const s2 = rollSkillOf(content, run, rng, ["common", "rare", "epic", "legendary"]), e2 = rollEssenceOf(content, run, rng, ["common", "rare", "epic", "legendary"]);
        for (const it of [s, e, s2, e2]) t.ok(!UNAVAILABLE_CONTENT.has(it.id), `${heroId} 抽到拿不到的 ${it.id}`);
        for (const it of [s, s2]) t.eq(content.get(it.id).slot, "any", `${heroId} 抽到角色專屬 ${it.id}`);
      }
    }
  },
};
