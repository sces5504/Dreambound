# 批次補齊規格內容的工作指南（2026-11-27 夜起）

使用者要求：**規格資料夾裡有的記憶、精華、角色全部做進遊戲**。沒有完整行為規格的，照已有規格的同類推測；自己的設計在資料或程式註解標「本作設計」。
大量內容分批做，每批**只動自己的兩個檔案**（加上可選的輔助檔），所以多人／多個代理可以同時做而不互相覆蓋。

## 檔案

| 你的批次 | 放什麼 |
|---|---|
| `src/content/batches/<批次>.js` | `export default { definitions, locale, behaviors, fx, essenceFx }`：資料、zh-TW 文字、行為驗證、特效配方 |
| `src/sim/batches/<批次>.js` | `export default { skills, essences }`：技能處理器、精華處理器 |
| `src/sim/batches/<批次>_*.js`（可選） | 處理器太多時拆出去的輔助檔，從上面的檔案 import |

**不要改**共用檔（skills.js、essences.js、locale.js、behaviors.js、skill_fx_recipes.js、sim/skills/index.js、sim/essences.js、tests/…）。需要共用工具就在自己的批次檔裡寫一份；真的需要改共用檔，在回報裡說明要改什麼。
批次檔已登記在 `src/content/batches/index.js` 與 `src/sim/batches/index.js`，載入時自動合併。
注意循環 import（2026-11-27 修正：essences.js／skills/index.js／stars.js／room_mods.js 改成在檔尾合併批次處理器，循環時延到微任務，所以批次檔 import 它們已經安全）：sim 批次檔可以 import `src/sim/skills/skill_kit.js`、`skill_common.js`、`../world.js`、`../combat.js`、`../statuses.js`、`../essences.js` 的 `addBuff`／`gemValue`…，但**不要在模組頂層使用** SKILL_HANDLERS／ESSENCE_HANDLERS。

## 必讀（照這個順序）

1. `CLAUDE.md`（專案守則、檔案地圖）。
2. `docs/CONTENT_RULES.md`：必填欄位、說明模板（數值佔位 `{dmg.x}`、`{p.x}`、`{g.x}`）、**特效配方規則**（依名稱與說明挑 pixelfx、不擋視野、不是斬擊就不用斬擊、同一主特效最多 4 個技能）。
3. `docs/DAMAGE_RULES.md`：傷害公式、`params.dmg` 每段要寫 attackEffect／proc、精華 trigger／scope 列舉、什麼會觸發什麼。
4. `docs/spec/SKILL_SYSTEM.md`、`docs/spec/SKILLS_ESSENCES.md`（已實作的常見技能／精華的整理範例）。
5. 範例程式：`src/content/skills.js`、`src/content/essences.js`、`src/sim/skills/common_skills.js`、`src/sim/skills/skill_kit.js`（strike、skillProjectile、cast、dashAction、emitFx）、`src/sim/essences.js`、`src/content/skill_fx_recipes.js`。

## 規格來源（`/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/game_spec_pack/`）

- `spec/skills/<類別名>.md`、`spec/essences/<類別名>.md`：每個記憶／精華的說明與數值（INDEX.md 是總表）。
- `catalogs/skills.json`、`catalogs/essences.json`：原始數值（冷卻、充能、係數）。
- `behavior/csharp/<類別名>.cs` 與 `Se_*`／`Gem_*` 相關檔：行為原始碼（最準）。
- `portable/*.md`（例：COMMON_*.md、RARE_ESSENCE_*.md、<角色>_Q.md／_R.md／_TRAITS.md）＋同名 json／reference.mjs：整理好的行為規格。
- `portable/loot_inventory.json`：每個物品的稀有度與 `skill.00xx`／`essence.00xx` 編號（資料的 `sourceRef` 寫這個編號）。

## 名稱

玩家可見名稱用**原創名稱**：規格包 portable 文件或 content_registry 有原創名就用；`spec/*/INDEX.md` 的中文名是原作翻譯，**不要用**。都沒有就自己取一個貼切的原創名（2–4 字，風格參考現有的「墨矢、黯樁、凝霜扇、循刻、近磐」），在資料旁註解「本作命名」。

## 每個項目的完成條件

- 資料：id（`skill.<英文蛇形>`／`essence.<英文蛇形>`）、kind、slot（掉落記憶用 `"any"`；角色專屬 q／r／identity／basic／movement）、rarity（common／rare／epic／legendary／unique）、behavior、nameKey、descKey、sourceRef、icon `{ shape, hue }`（shape 用 icons.js 已有的）、fx `{ color, style }`、params（數值照規格；傷害係數在 `params.dmg`）。精華另要 trigger、scope。
- 說明：寫清楚數值，用佔位符讓介面自動算出實際數字。
- 處理器：命中一律用 `strike`／`skillProjectile`（自動有特效事件），其他階段用 `emitFx`。不影響移動（使用者規則：普攻與招式可邊走邊放）。
- 特效配方：在批次的 `fx`（技能）或 `essenceFx`（精華，procKind 要對到你發的 `essence.proc` 的 kind）寫一筆，依名稱與說明挑 pixelfx（`src/vendor/pixelfx/fx/` 下有 260 種：fire、ice、lightning、holy、shadow、nature、water、melee、impacts、explosions、arcane…）。
- 跑 `npm test`：內容規約、每個主動技能都能施放並打到敵人、特效配方檢查都要過。別的批次同時在改，若失敗來自別人的檔案就忽略並在回報裡提。
- 規格沒寫清楚、自己決定的地方：資料或程式註解標「本作設計」或「假設」。

## 回報

最後回報：做了哪些（規格類別名 → 本作 id／名稱）、哪些沒做完與原因、需要改共用檔的地方。也把同樣內容寫進 `docs/batches/<批次>.md`（新檔，給之後的人接手）。
