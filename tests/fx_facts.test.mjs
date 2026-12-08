// 特效事實（src/content/fx_facts.js）：每個被用到的特效都查得到、量測資料跟檔案對得上、登記的縮放選項真的存在、
// 聲音家族／禁用／畫身體／手的位置的查法。背景：docs/arch/R2_FX_FACTS.md（架構整理第 2 輪）。
import fs from "node:fs";
import { createContent } from "../src/content/index.js";
import { allFxNames } from "../src/content/fx_recipes.js";
import { SKILL_FX, ESSENCE_FX } from "../src/content/skill_fx_recipes.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { fxNamesIn } from "../src/render/skill_fx.js";
import { fxNamesOf } from "../src/render/fx_player.js";
import { checkContentRules } from "../src/content/content_rules.js";
import { fxFacts, fxKnown, unknownFx, fxMeasured, allKnownFx, fxFamily, fxBanned, drawsDummy, directFx, handShift } from "../src/content/fx_facts.js";

const content = createContent();
const bound = ASSETS_DEFAULT.bindings.map((b) => b.asset?.effect).filter((n) => typeof n === "string");
/** 全遊戲會用到的特效名稱：配方表（含已移除內容留下的配方）、內容、素材清單、直接用的。 */
const usedNames = () => [...new Set([...allFxNames(), ...fxNamesOf(SKILL_FX), ...fxNamesOf(ESSENCE_FX), ...fxNamesIn(content), ...bound, ...directFx()])];
const onDisk = () => {
  const out = [], vendor = new URL("../src/vendor/pixelfx/fx/", import.meta.url), custom = new URL("../src/render/fx_custom/", import.meta.url);
  for (const d of fs.readdirSync(vendor, { withFileTypes: true })) if (d.isDirectory()) for (const f of fs.readdirSync(new URL(`${d.name}/`, vendor))) if (f.endsWith(".js") && !f.startsWith("_")) out.push(`${d.name}/${f.slice(0, -3)}`);
  for (const f of fs.readdirSync(custom)) if (f.endsWith(".js")) out.push(`custom/${f.slice(0, -3)}`);
  return out.sort();
};

export default {
  "每個被用到的特效都查得到事實（配方表、內容、素材清單、直接用的）"(t) {
    const names = usedNames();
    t.ok(names.length > 120, `用到 ${names.length} 個特效`);
    t.eq(unknownFx(names), [], "有不存在的特效名稱");
    for (const name of names) t.ok(fxFacts(name) && typeof fxFacts(name) === "object", `${name} 查不到事實`);
  },
  "不存在的名稱：unknownFx 會列出來，內容規約載入時報錯"(t) {
    t.eq(unknownFx(["ice/frost-nova", "ice/frost-nvoa", "custom/not-yet"]), ["ice/frost-nvoa", "custom/not-yet"]);
    t.ok(!fxKnown("ice") && !fxKnown(undefined) && !fxKnown("constructor"), "不是特效名稱的東西不算");
    const def = content.get("skill.ice_block");
    const broken = { ...def, fx: { ...def.fx, pfx: { strike: [{ fx: "ice/frost-nvoa" }] } } };
    t.ok(checkContentRules(broken, {}).some((p) => p.includes("沒有 ice/frost-nvoa 這個特效")), "內容規約要擋下打錯的特效名稱");
  },
  "量測資料（fx_measured.js）跟特效檔案對得上：多了少了都要重跑 node tools/fx_measure.mjs"(t) {
    t.eq(allKnownFx().slice().sort(), onDisk());
    for (const name of allKnownFx()) { const m = fxMeasured(name); t.ok(Array.isArray(m.box) && m.box.length === 4 && m.box.every(Number.isFinite), `${name} 沒量到範圍`); }
    t.eq(fxMeasured("ice/frost-nova").opts, { reach: 104 }, "有大小選項的讀得到預設值");
    t.eq(fxMeasured("nope/x"), null);
  },
  "登記的縮放選項（size）是那個特效真的有的選項；原始半徑（raw）是正數"(t) {
    for (const name of allKnownFx()) {
      const f = fxFacts(name);
      if (f.size) t.ok(typeof fxMeasured(name).opts?.[f.size] === "number", `${name} 沒有 ${f.size} 這個大小選項`);
      if (f.raw !== undefined) t.ok(f.raw > 0, `${name} 的 raw`);
    }
  },
  "配方寫 fitScale 的特效都登記了原始半徑，而且只能寫 true"(t) {
    let n = 0;
    const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") { if (typeof v.fx === "string" && v.fitScale !== undefined) { n++; t.ok(v.fitScale === true && fxFacts(v.fx).raw > 0, `${v.fx} fitScale`); } Object.values(v).forEach(walk); } };
    walk([SKILL_FX, ESSENCE_FX]);
    for (const def of [...content.all("skill"), ...content.all("essence")]) walk(def.fx ?? {});
    t.ok(n >= 4, `檢查了 ${n} 筆`);
  },
  "聲音家族：先看個別登記，再看分類；身上的光與狀態圖示沒有家族"(t) {
    t.eq(fxFamily("nature/quake"), "slam");
    t.eq(fxFamily("melee/sword-slash"), "blade");
    t.eq(fxFamily("melee/uppercut"), "blunt");
    t.eq(fxFamily("custom/crescent-slash"), "blade");
    t.eq(fxFamily("scifi/emp-blast"), "lightning");
    t.eq(fxFamily("scifi/force-field"), "beam");
    t.eq(fxFamily("custom/buff-aura"), null);
    t.eq(fxFamily("status/rage"), null);
    t.eq(fxFamily("status/bleeding"), "blunt");
    t.eq(fxFamily("projectiles/arrow"), null);
    t.eq(fxFamily(undefined), null);
  },
  "禁用、畫身體、直接用的"(t) {
    t.ok(fxBanned("holy/holy-pillar") && fxBanned("moves/anything") && fxBanned("pickups/coin") && !fxBanned("ice/frost-nova") && !fxBanned(undefined));
    t.ok(drawsDummy({ fx: "status/rage" }) && !drawsDummy({ fx: "status/rage", actor: "hero" }) && !drawsDummy({ fx: "ice/frost-nova" }) && !drawsDummy(null));
    t.eq(directFx().sort(), ["fire/brazier", "fire/campfire", "pickups/loot-beam", "status/burning", "status/confused", "status/cursed", "status/stunned"]);
  },
  "手的位置補正：沒有手的特效不動；有的照角度與鏡像轉；turnOnly 的不旋轉就不補"(t) {
    t.eq(handShift("ice/frost-nova", 1), { x: 0, y: 0 });
    t.eq(handShift("melee/thrust", 0), { x: -9, y: 20 });
    t.eq(handShift("melee/thrust", 0, true), { x: 9, y: 20 });
    const up = handShift("melee/thrust", Math.PI / 2);
    t.ok(Math.abs(up.x - -20) < 1e-9 && Math.abs(up.y - -9) < 1e-9, "轉 90 度");
    t.eq(handShift("melee/claw-swipe", 0, false, false), { x: 0, y: 0 });
    t.eq(handShift("melee/claw-swipe", 0, false, true), { x: -0, y: 21 });
  },
};
