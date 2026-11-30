# 必做記憶／精粹逐項核對指南（2026-11-30）

使用者要求：**記憶、精粹照最新規格包做好**。規格包 `/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/game_spec_pack/`（與 `game_spec_pack 2` 內容相同）的必做清單 `REQUIRED_CONTENT_CHECKLIST.md` 有 123 記憶＋55 精粹，**全部已在遊戲裡**，但很多是之前依臆測寫的。規格包規定：「已有規格的沿用；先前靠臆測做出的核心行為必須依規格重做並驗收。不能只換名或換圖。」

## 工作表

`docs/required_content_worklist.json`（`node tools/required_content_worklist.mjs` 重建）：每項 `specId`（規格穩定 ID）→ `gameId`、`behavior`、`contentFiles`（本作資料檔）、`simFiles`（處理器檔，grep 猜的，可能有雜訊）、`resources`：
- `spec`：逐項行為規格（例 `portable/SELECTED_MEMORIES_19.md`），**以此為準**
- `data`：逐項參數 JSON（例 `portable/selected_content_parameters_19.json`）
- `contract`：契約 JSON（有的話）
- `parameters`：原始資產參數（`assets/by_type/*.json`，研究用）
- `check`：規格附的離線測試（`portable/test_*.mjs`，可看它的案例與參考實作 `*_reference.mjs`）

## 每一項要做

1. 讀規格（spec＋data＋contract＋check 裡的案例）。
2. 對照本作：資料（params 數值、冷卻、充能、範圍、稀有度、槽位、成長：記憶＝等級、精粹＝品質）、處理器行為（觸發條件、判定形狀與時點、傷害係數 params.dmg、狀態、取消／重入、邊界案例）、說明文字（locale，數值用佔位）、演出（施放動作、色彩形狀、軌跡、預警、命中；規格每項有「演出」描述，配方在 `src/content/skill_fx_recipes.js` 或批次的 fx）。
3. 不符就改成規格；符合就保留不重寫。
4. 把規格的關鍵案例移植成測試：`tests/required_<組>.test.mjs`（至少每項一個：核心數值或核心行為）。
5. 結果寫進 `docs/batches/required_audit_<組>.md`：每項一列 `specId｜名稱｜結果（符合／已修正／未完成）｜改了什麼｜證據（測試名稱）｜未完成原因`。

## 規則

- 先讀 `CLAUDE.md`、`docs/CONTENT_RULES.md`、`docs/DAMAGE_RULES.md`、`docs/BATCH_GUIDE.md`。
- **只改你這組的項目**：資料檔裡你的定義、處理器檔裡你的處理器。共用核心檔（`src/sim/hero.js`、`combat.js`、`statuses.js`、`skills/index.js`、`skills/skill_kit.js`、`essences.js` 的共用部分、`locale.js`）其他代理也在改：只做小的增量修改、改前重新讀檔，不要整段重寫或搬動；真的需要大改，寫在回報裡。
- 玩家可見名稱用清單的自創名稱（目前都對上了，不要改名）。
- 模擬裡禁止 `Math.random`／`Date.now`。
- `npm test` 要過（其他代理同時在改，失敗若來自別人的檔案就忽略並在回報提）。**不要跑 `npm run goldens`**（主線最後統一重生；回放改變是預期的）。
- 規格寫不清楚、自己決定的地方：程式註解標「假設」。
