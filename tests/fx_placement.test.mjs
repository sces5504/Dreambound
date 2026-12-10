// 特效的擺法（HD-2D 票 #34，docs/hd2d/S6_FX_PLACEMENT.md）：每個用到的特效在特效事實裡都有擺法（貼地 ground／立起來 stand），
// 配方可以蓋掉單一用法（配方項目的 place）；混合型（要拆兩層的）先標記、暫時用一種。漏寫或寫錯值要失敗並指出是哪個特效。
// 「用到的」＝配方表、內容、素材清單、直接用的（特效事實 direct），加上畫面程式裡直接寫名字產生的（房門、區域包）。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createContent } from "../src/content/index.js";
import { allFxNames } from "../src/content/fx_recipes.js";
import { SKILL_FX, ESSENCE_FX } from "../src/content/skill_fx_recipes.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { fxNamesIn } from "../src/render/skill_fx.js";
import { fxNamesOf } from "../src/render/fx_player.js";
import { checkContentRules, placeRuleProblem } from "../src/content/content_rules.js";
import { allRecipeLists } from "./fx_snapshot.mjs";
import { fxKnown, directFx, fxPlace, placeOf, fxMixed, fxSplit, fxFlatten, fxPaintPlace, PLACES, placementProblems } from "../src/content/fx_facts.js";

const content = createContent();
const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** 畫面程式（src/render，不含特效庫與自製模組本身）裡直接寫出名字的特效：房門的符文圈、荊棘、區域包的晶體…… */
function namesInRenderCode() {
  const out = new Set();
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) { if (!/fx_custom|hd2d/.test(f)) walk(p); continue; }
      if (!p.endsWith(".js")) continue;
      for (const m of fs.readFileSync(p, "utf8").matchAll(/"((?:ext\/)?[a-z]+\/[a-z0-9-]+)"/g)) if (fxKnown(m[1])) out.add(m[1]);
    }
  };
  walk(path.join(ROOT, "src/render"));
  return out;
}
const bound = ASSETS_DEFAULT.bindings.map((b) => b.asset?.effect).filter((n) => typeof n === "string");
const usedNames = () => [...new Set([...allFxNames(), ...fxNamesOf(SKILL_FX), ...fxNamesOf(ESSENCE_FX), ...fxNamesIn(content), ...bound, ...directFx(), ...namesInRenderCode()])].sort();

export default {
  "每個用到的特效都有擺法（貼地或立起來）"(t) {
    const names = usedNames();
    t.ok(names.length > 130, `用到 ${names.length} 個特效`);
    const missing = names.filter((n) => !PLACES.includes(fxPlace(n)));
    t.eq(missing, [], "這些特效沒有擺法：在 src/content/fx_placement.js 登記（ground＝形狀在地面上、stand＝往上長）");
  },
  "畫面程式裡直接寫名字的特效也算（房門的符文圈、荊棘、區域包的晶體）"(t) {
    const direct = namesInRenderCode();
    for (const n of ["nature/thorns", "arcane/portal", "pickups/crystal-shard"]) t.ok(direct.has(n), `掃不到 ${n}`);
  },
  "漏寫、寫錯值、重複登記、登記不存在的特效：檢查函式指出是哪一個"(t) {
    const probs = placementProblems({ ground: ["ice/frost-nova", "nope/x"], stand: ["ice/frost-nova"], flat: ["holy/halo"] }, { "holy/heal": "stand", "spawn/poof": "upright" }, ["holy/halo", "custom/toxic-pool"]);
    const has = (frag) => probs.some((p) => p.includes(frag));
    t.ok(has("nope/x"), `不存在的特效要報：${probs}`);
    t.ok(has("ice/frost-nova") && probs.some((p) => p.includes("兩種")), `重複登記要報：${probs}`);
    t.ok(has("flat"), `不認得的擺法要報：${probs}`);
    t.ok(has("spawn/poof") && has("upright"), `混合型的暫時擺法寫錯要報：${probs}`);
    t.ok(has("custom/toxic-pool"), `用到卻沒登記的要報：${probs}`);
  },
  "真正的登記沒有問題（載入時也會檢查）"(t) {
    t.eq(placementProblems(undefined, undefined, usedNames()), []);
  },
  "代表性的特效：刀光、扇形、光束、投射物、貼地的池子貼地；爆炸、狀態圖示、身上的光、會畫身體的立起來"(t) {
    for (const n of ["melee/sword-slash", "custom/arc-sweep", "custom/cone-wave", "custom/energy-beam", "projectiles/laser-bolt", "projectiles/arrow", "custom/toxic-pool", "custom/ground-zone", "custom/quake-ring"]) t.eq(fxPlace(n), "ground", n);
    for (const n of ["shadow/dark-explosion", "status/stunned", "custom/buff-aura", "spawn/disintegrate", "fire/campfire", "holy/halo"]) t.eq(fxPlace(n), "stand", n);
  },
  "混合型（要拆兩層的）先標記，暫時的擺法是兩種之一；清單不是空的"(t) {
    const mixed = usedNames().filter((n) => fxMixed(n));
    t.ok(mixed.length >= 10, `混合型 ${mixed.length} 個`);
    for (const n of ["lightning/thunderclap", "impacts/ground-slam", "custom/earth-spike", "explosions/small-explosion"]) t.ok(fxMixed(n), `${n} 要標成混合型`);
    for (const n of mixed) t.ok(PLACES.includes(fxPlace(n)), `${n} 的暫時擺法`);
    t.ok(!fxMixed("melee/sword-slash"));
  },
  "配方可以蓋掉單一用法：腳下的虛線環（ringAura）貼地，其他身上的光立起來"(t) {
    const lists = allRecipeLists();
    const aura = lists.flatMap((l) => l.list).filter((it) => it?.fx === "custom/buff-aura");
    const rings = aura.filter((it) => it.opts?.kind === "ring"), others = aura.filter((it) => it.opts?.kind !== "ring");
    t.ok(rings.length > 0 && others.length > 0, "找得到兩種身上的光");
    for (const it of rings) t.eq(placeOf(it), "ground");
    for (const it of others) t.eq(placeOf(it), "stand");
    t.eq(placeOf({ fx: "melee/sword-slash" }), "ground", "沒寫 place 就看特效事實");
    t.eq(placeOf({ fx: "melee/sword-slash", place: "stand" }), "stand", "配方的 place 優先");
  },
  "每一張配方表裡寫了 place 的項目都寫對"(t) {
    for (const { path: where, list } of allRecipeLists()) for (const it of list) { const p = placeRuleProblem(it); t.ok(!p, `${where}：${p}`); }
    t.ok(placeRuleProblem({ fx: "holy/heal", place: "flat" }).includes("flat"));
  },
  "配方寫錯的 place：內容規約載入時就擋"(t) {
    const def = content.get("skill.ice_block");
    const broken = { ...def, fx: { ...def.fx, pfx: { strike: [{ fx: "ice/snowflake-burst", place: "upright" }] } } };
    t.ok(checkContentRules(broken, {}).some((p) => p.includes("upright")), `內容規約要擋下寫錯的 place：${checkContentRules(broken, {})}`);
  },
  "拆成兩層（票 #35）：代表作登記在拆兩層的表，做法是兩種之一；寫錯的要指出是哪一個"(t) {
    for (const n of ["custom/ice-spike-ring", "custom/guard-wall", "custom/earth-spike"]) t.ok(fxSplit(n), `${n} 要拆兩層`);
    t.eq(fxSplit("lightning/thunderclap"), null, "雷鳴不拆（照高度切不乾淨：閃電與火花被攤平成方塊，使用者 2026-12-10 回報）；整張立起來＝PAINT_PLACE");
    t.eq(fxPaintPlace("lightning/thunderclap"), "stand");
    t.eq(fxSplit("impacts/ground-slam"), null, "砸地的新月衝擊波是立在地上的牆，照厚度切會把牆腳攤平（試過，S12 筆記）");
    t.eq(fxSplit("impacts/heavy-landing"), null, "重落地的小石子在地上那一層裡，拉開會變成直立的黑條（試過，S12 筆記）");
    t.eq(fxSplit("custom/ice-spike-ring").how, "part", "自製模組：模組自己分開畫");
    t.eq(fxSplit("melee/sword-slash"), null);
    const probs = placementProblems(undefined, undefined, null, { "melee/sword-slash": { how: "band" }, "holy/heal": { how: "cut" }, "holy/smite": { how: "band" }, "nature/thorns": { how: "part" } });
    const has = (name, frag) => probs.some((p) => p.includes(name) && p.includes(frag));
    t.ok(has("melee/sword-slash", "混合型"), `不是混合型的要報：${probs}`);
    t.ok(has("holy/heal", "cut"), `不認得的做法要報：${probs}`);
    t.ok(has("holy/smite", "flat"), `band 要有特效事實 flat：${probs}`);
    t.ok(has("nature/thorns", "custom/"), `part 只給自製模組：${probs}`);
  },

  "貼地時模組自己壓平（票 #53）：地裂登記在表裡；寫錯的（不是貼地、不是自製模組、沒有 tilt）要指出是哪一個"(t) {
    t.ok(fxFlatten("custom/quake-ring"), "地裂：新畫面畫成真的圓、石塊不往上跳");
    t.eq(fxFlatten("custom/toxic-pool"), false);
    const probs = placementProblems(undefined, undefined, null, undefined, ["custom/earth-spike", "melee/sword-slash", "custom/jaw-chomp"]);
    const has = (name, frag) => probs.some((p) => p.includes(name) && p.includes(frag));
    t.ok(has("custom/earth-spike", "貼地"), `不是貼地的要報：${probs}`);
    t.ok(has("melee/sword-slash", "custom/"), `只給自製模組：${probs}`);
    t.ok(has("custom/jaw-chomp", "tilt"), `要有特效事實 tilt：${probs}`);
  },
};
