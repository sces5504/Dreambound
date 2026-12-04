// 星座：夢屑之星改成所有角色內建（最高等級、不在星座盤、不佔格、舊存檔選過也不會重複），以及每顆星的數值＝規格最高等級
// （有規格包時逐顆比對 catalogs/stars.json 的 StarScalingValue；沒有規格包就跳過那一項）。2026-11-30 使用者指示。
import fs from "node:fs";
import { createContent } from "../src/content/index.js";
import { createWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { fitStars } from "../src/content/stars.js";
import { starsForRun, starsUnlocked } from "../src/ui/star_board.js";

const content = createContent();
// 本作把規格的固定倍率直接乘進 values 的星：越走越快（Se_Star_Bismuth_L_ContinuousSpeed nonDuplicateBonusAmp 0.3，本作永遠成立）
const BAKED = {}; // 越走越快的「沒有重複記憶 ×1.3」改成處理器判斷（2026-12-04），values 跟規格一樣
const SPEC = "/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/game_spec_pack/catalogs/stars.json";

function heroIn(stars) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  return createWorld({ content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 1, damage: 0 }, waves: [] }, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null, stars } }).hero;
}

export default {
  "星座第一次玩鎖住：沒開過任何一局＝不帶星；開過一局（runsStarted）或舊檔有結算紀錄就開放"(t) {
    const picks = { "hero.verdedge": ["star.attack_damage"] };
    t.eq(starsUnlocked({}), false);
    t.eq(starsForRun(content, { starsByHero: picks }, "hero.verdedge"), [], "新玩家：星座盤選了也不帶");
    t.eq(starsForRun(content, { starsByHero: picks, heroes: { "hero.verdedge": { runs: 0 } } }, "hero.verdedge"), [], "角色紀錄是 0 局");
    t.eq(starsForRun(content, { starsByHero: picks, runsStarted: 1 }, "hero.verdedge").map((s) => s.id), ["star.attack_damage"], "開過一局（沒打完）就開放");
    t.eq(starsForRun(content, { starsByHero: picks, history: [{ outcome: "defeat" }] }, "hero.verdedge").map((s) => s.id), ["star.attack_damage"], "輸掉一局也算");
    t.eq(starsForRun(content, { starsByHero: picks, heroes: { "hero.flinttrail": { runs: 1 } } }, "hero.verdedge").map((s) => s.id), ["star.attack_damage"], "任何角色打完都算");
    t.eq(starsForRun(content, ["star.attack_damage"]).length, 1, "傳 id 陣列（舊用法、測試）不受影響");
  },
  "夢屑之星內建：沒帶任何星座也有（18% 機率 2 夢塵＝規格最高等級）"(t) {
    const def = content.get("star.dust_on_kill");
    t.ok(def.builtIn, "資料標 builtIn");
    t.eq(heroIn([]).dustOnKill, { chance: 0.18, amount: 2 });
  },

  "舊存檔／舊玩家檔案選過夢屑之星：不重複、不佔格、星座盤帶不進 run"(t) {
    const hero = heroIn([{ id: "star.dust_on_kill", level: 1 }]);
    t.eq(hero.dustOnKill, { chance: 0.18, amount: 2 }, "一律用最高等級、只套一次");
    const fit = fitStars(content, "hero.verdedge", ["star.dust_on_kill", "star.attack_damage"]);
    t.eq(fit.placed.map((p) => p.id), ["star.attack_damage"]);
    t.eq(fit.used.I, 0, "不佔想像格");
    t.eq(starsForRun(content, { history: [{}], starsByHero: { "hero.verdedge": ["star.dust_on_kill"] } }, "hero.verdedge"), []);
    t.eq(starsForRun(content, ["star.dust_on_kill"]), [], "沒給角色也略過");
  },

  "每顆星的 values 跟規格 StarScalingValue 一致、等級數＝規格 maxStarLevel（有規格包才檢查）"(t) {
    if (!fs.existsSync(SPEC)) return;
    const spec = JSON.parse(fs.readFileSync(SPEC, "utf8"));
    let checked = 0;
    for (const def of content.all("star")) {
      const comp = spec[def.sourceRef]?.variants?.[0]?.components?.[def.sourceRef];
      t.ok(comp, `${def.id}：規格 ${def.sourceRef}`);
      t.eq(def.params.values.length, comp.maxStarLevel, `${def.id} 等級數`);
      let fields = Object.values(comp).filter((v) => v && typeof v === "object" && "levels" in v && "v0" in v).map((v) => Array.from({ length: v.levels }, (_, i) => v[`v${i}`]));
      // 數值在子狀態上的星（例：奇點逆轉 Se_Star_Yubar_D_APOnDodge）：改看說明的 star 變數
      if (!fields.length) fields = (spec[def.sourceRef].text_zh_TW?.rawDescVars ?? []).filter((v) => v.scalingType === "star").map((v) => v.data.values);
      if (!fields.length) continue; // 彈性星：數值寫在技能參數，不是 StarScalingValue
      const same = (a, s) => a.length === def.params.values.length && a.every((x, i) => Math.abs(x * s - def.params.values[i]) < 1e-4 * Math.max(1, Math.abs(def.params.values[i])));
      const k = BAKED[def.id] ?? 1;
      t.ok(fields.some((f) => [1, 100, 0.01, -1, -100, -0.01].some((s) => same(f, s * k))), `${def.id} values ${JSON.stringify(def.params.values)} 對不到規格`);
      checked++;
    }
    t.ok(checked > 150, `比對了 ${checked} 顆`);
  },
};
