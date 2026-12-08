# 架構整理：檢視結果與做法（2026-12-08）

> 這份是「架構整理」這個階段的起點。每一輪開工前先讀這份，再讀 `docs/PROGRESS.md` 最上面一節看做到哪。
> 數字是 2026-12-08 在 `eef2b12` 上量的；標「約」的是走讀時估的，沒有逐一重算。動手前自己再量一次。

## 目的

使用者 2026-12-08：「把遊戲程式的架構用好，之後加入新敵人、技能、角色、房間、zone、招式的時候，可以按照既有架構做好，而不是每次都寫一個不一樣的東西，維持一致性以及容易擴充。」

所以排順序的標準是「**這個改動會不會改變新增內容時要寫的東西**」，不是哪個最省事。

## 在哪裡做

> **2026-12-08 更新：第 1–3 輪已隨版本 1.10 合併進 `main` 並推送，分支 `arch/refactor` 已刪。使用者決定先做「畫面改成 HD-2D」（分支 `hd2d`），第 4、5 輪等它合併回 main 之後再開新分支做。下面是第 1–3 輪當時的規定，留作紀錄。**

- 分支 **`arch/refactor`**（2026-12-08 從 `main` 的 `eef2b12` 開出來）。使用者：「這次算是很大的重構，先不碰 main，等穩定之後再一次合併到 main。」
- 架構整理的 commit 都進這個分支。**不要合併到 `main`、不要推送 `main`**，等使用者說穩定了再合。
- 推送這個分支之前一樣要先問使用者。
- 使用者 2026-12-08：「重構期間我不會做其他事，做完重構我才會去做其他修改或新增。」所以這段期間 `main` 不會有新的 commit，不用把 `main` 併進來。
- 使用者習慣：票寫好之後先清空對話，再開新對話施工。所以每一輪的規格、票號、盤點結果、設計決定都要寫進 `docs/arch/` 的施工筆記，新對話才接得上。

## 用語

架構的詞照 `codebase-design` 技能，一律用英文原詞，不要換成「元件、服務、API、邊界」：

| 詞 | 意思 |
|---|---|
| module | 有 interface 與 implementation 的任何東西（函式、檔案、資料夾） |
| interface | 呼叫者必須知道的一切：參數、順序、要先設的欄位、會出什麼錯 |
| deep／shallow | deep＝小 interface 後面有很多行為；shallow＝interface 幾乎跟 implementation 一樣複雜 |
| seam | 不用改那個地方就能換行為的位置 |
| adapter | 在 seam 上滿足 interface 的具體東西（一個 adapter＝假設的 seam，兩個才是真的） |
| locality | 改動、bug、知識集中在一處 |
| leverage | 學一點 interface 換到很多能力 |

遊戲本身的用詞（記憶、精華、招式、階段…）之後由每一輪的 `/grill-with-docs` 寫進根目錄的 `GLOSSARY.md`（用到才建立）。

## 做法：一個候選做一輪

一次只跑一輪。那一輪進行中，不要在同一塊加新內容。

> 使用者 2026-12-08：「我懶得 grill with doc，你能只問我最重要的問題然後開工嗎？我只負責 1. 叫你做 2. 掃一眼沒問題就開工，你自己做 to spec、to ticket 跟 implement。」所以每一輪是這樣：

1. **使用者說「做第 N 輪」。**
2. **Claude 先自己查清楚事實**（走讀、量數字；能查到的不問使用者），只把**真正要使用者決定的事**一次問完，每題附建議的答案；同時給一段很短的計劃讓使用者掃一眼。沒有要決定的事就只給計劃。
3. **使用者說可以，之後就不用再管**，Claude 自己做完下面全部：
   - 規格：照 `to-spec` 的格式寫，發到 GitHub Issues（公開 repo）。用詞有新的就寫進 `GLOSSARY.md`；推翻舊規則的決定記成 `docs/adr/` 的 ADR。
   - 票：照 `to-tickets` 切成小票（每張做完測試都是綠的、標好誰擋誰），發成規格的子 issue。
   - 施工：一張票一張票做，先寫測試再寫程式（`tdd`），每張 commit 到 `arch/refactor`、關票；全部做完做一次程式審查（`code-review`）。票可以交給子代理做，但一次只做一張（不平行）。
4. **做完回報**：改了什麼、測試結果、還沒做或沒驗證的。推送或合併一律先問。

中途只有這幾種情況才停下來問使用者：要重凍基準、要改玩家看得到的行為或數值、發現規格包跟現況衝突、或計劃跟原本說的差很多。

**每一輪的最後一張票固定是「收尾」**（只重構不夠，這張才是讓以後的新內容照架構寫的關鍵）

- 把「以後新增這類東西要怎麼寫」寫進對應的指南（`docs/CONTENT_RULES.md`、`docs/BATCH_GUIDE.md`、`docs/ZONE_PACK_GUIDE.md`）。
- 加一個自動檢查（測試或 `src/content/content_rules.js`），有人另外手寫一套時直接失敗。
- 更新 `docs/PROGRESS.md`、CLAUDE.md 的檔案地圖、這份文件的「進度」表。

**不用的**：互動式的 `/grill-with-docs`（使用者不想被一題一題問）、平行施工（會在配方檔、文字檔上互撞）、`/wayfinder`（每個候選已經夠明確）。`/retro` 沒有安裝，它的作用放進收尾票。

## 每一份規格都要寫進去的固定條件

新對話不會知道這些，所以每份規格的「Implementation Decisions」都要帶上：

- **凍結基準要保持綠燈**（`tests/baseline/` 29 個情境、`tests/goldens/`）。事件、`schedule`、新增實體的次數與順序一變，雜湊就變。需要重凍是**使用者的決定**；同意後照這個做：`node tools/freeze_sp_baseline.mjs <情境名…> --force`，再 `npm run goldens`，並在 PROGRESS 記下重凍了哪些、為什麼。
- 動到事件發出的位置之後跑 `node tools/audio/event_sites.mjs`，不然 `audio_events` 測試會失敗。
- 這個專案沒有型別檢查。單跑一個測試檔：`node tests/run_all.mjs <檔名前綴>`；全部：`npm test`。
- 不能 commit 的四個路徑：`.claude/launch.json`、`.claude/worktrees/`、`generated_images/`、`docs/img/moon_werewolf_2026-12-03.png`。
- 模擬裡禁止 `Math.random`／`Date.now`／`performance.now`。特效只能用 pixelfx 配方。玩家看得到的文字放 `src/content/locale.js`。
- `src/audio/**` 可以照常改。使用者 2026-12-08：「音效現在已經是 Claude 在管的（而且已經做好），Codex 的是廢案。」`AGENTS.md`（原本寫「音效只能由 Codex 改」）已刪除。
- 規格與票是公開的 GitHub issue，不要寫私人資訊。
- **票要手動關**：commit 進的是 `arch/refactor` 不是預設分支，GitHub 不會自動關 issue；被擋住的票要等擋它的票關了才算可以做。每張票做完照 `docs/agents/issue-tracker.md` 的「Close」留言並關掉。
- **程式審查的起點**：`code-review` 要一個固定的起點。用「這張票開始之前的那個 commit」，不要用 `main`（不然會把前面每一輪都重審一次）。

## 順序與進度

先鋪安全網，再動模擬。

| 輪 | 候選 | 為什麼排這裡 | 狀態 |
|---|---|---|---|
| 0 | 記錄檢視結果、開分支、修夢塵石特效 | 新對話要有東西可讀 | 完成（2026-12-08） |
| 1 | C3 測試場地 | 不碰模擬、零風險；後面每一輪的測試都會用到 | **完成（2026-12-08）：票 #2–#8 全部完成（2026-12-08，commit 在 `arch/refactor`）：共用場地 `tests/arena.mjs`、自動檢查 `tests/arena_guard.mjs`、指南已改。整輪程式審查做完、問題已修（結果在施工筆記最後一節）；規格 #1 已關**。施工筆記 `docs/arch/R1_TEST_ARENA.md` |
| 2 | C1 特效的事實與大小 | 每個新技能、新招式都會經過它 | **完成（2026-12-08）：使用者看過對照頁後說可以關，票 #10–#20 與規格 #9 全部關了；整輪程式審查做完、問題已修。留下的（不擋下一輪）：豁免清單 28 筆舊項目、`custom/guard-arc` 檔案還沒刪、沒在真的戰鬥房間量幀率。施工筆記 `docs/arch/R2_FX_FACTS.md`。** 以下是施工過程的紀錄：**（2026-12-08）規格 #9、票 #10–#16；#10（安全網＋改之前的圖＋對照頁骨架）、#11（特效事實 module `src/content/fx_facts.js`）、#12（大小換算收成一份、配方只寫 `fit: true`、修 12 筆無效設定）做完。**使用者 2026-12-08 看過後的回饋：手寫畫面只換格擋、特效庫擴充（新票 #17）、水平線的圓形特效要有垂直軸（新票 #18）；順序改成 #17 → #18 → #13 → #14 → #15 → #16；#17（擴充特效庫 `src/vendor/pixelfx_ext/`，名稱 `ext/…`）做完；#18（冰殼爆裂、寒冰衝刺、碎骨衝撞換成俯視的圓形冰刺／地裂；其他同類 12 個特效列在對照頁等使用者點名）做完；#19、#20（剩下的水平線地面特效）、#13（圓形、區域、精華）、#14（扇形與長方形；張角跟著 `fit` 自動帶、新模組 `custom/fire-cone`）、#15（格擋：手寫弧線與扇形光片換成弧形盾牆 `custom/guard-wall`）做完；#16（收尾）的自動檢查、指南、程式審查做完，票還開著等使用者看對照頁（`/demos/fx_compare/`）**。使用者決定範圍＝修壞的＋稽核清單、手寫畫面一起換成配方、全部做前後對照頁給他看。施工筆記 `docs/arch/R2_FX_FACTS.md` |
| 3 | C2 事件目錄 | 每個新事件都會經過它 | **完成（2026-12-08）：規格 #21、票 #22–#27 全部做完並關了：安全網（三份快照）、事件目錄 `src/sim/event_catalog.js`（212 個事件的名稱與欄位）＋執行時與靜態檢查、消費者對上目錄、純轉發分支改預設查表（含 `curse_fx.js`）、刪掉沒人用的 8 個配方（使用者決定）、三份指南的「新增一個事件」、整輪程式審查。給使用者的「發現了但沒改」清單在施工筆記最後一節（19 個事件沒聲音、2 個從來不播的配方…）**。施工筆記 `docs/arch/R3_EVENT_CATALOG.md` |
| 4 | C5 英雄的限時加成 | 最直接影響「新技能、新角色怎麼寫」 | 還沒開始 |
| 5 | C8 敵人招式工具 | 最直接影響「新敵人、新招式、新區域怎麼寫」 | 還沒開始 |
| 之後 | C4、C7、C6 | 流程程式，不影響新增內容；等下次要改那一段時再做 | 延後 |

- **房間與區域不用排**：區域包的登記方式（`src/render/zone_packs/index.js`）、內容與處理器的配對檢查已經夠好，現有的 `ZONE_PACK_GUIDE`、`ROOM_LAYOUTS` 就是那條固定的路。
- **第 4 輪之前先補基準**：`hero_rimeforge_darkcave` 在 2026-12-05 重凍後，機器人在第 3 間就倒下，少涵蓋一間房。

## 八個候選

### C1 · 把「每個特效的事實」收成一個 module（Strong，in-process）

- **檔案**：`src/render/fx_player.js`（`FX_ADJUST`、`fit`／`fitScale` 的換算）、`src/content/skill_fx_recipes.js`、`src/audio/fx_sounds.js`（特效名稱 → 聲音家族）、`src/content/content_rules.js`（禁用／會畫身體的名單）、`src/render/fx_bridge.js`（`DIRECT_FX`）。
- **問題**：配方作者得寫出 vendor 特效自己的大小選項名稱（`radius`／`reach`／`length`／`size`）或原始像素半徑，寫錯不會報錯；每個特效的事實分散在五張表。判定形狀本身沒有重複（`strike()` 已經把真正的形狀放進事件）。
- **證據**：唯讀檢查——`SKILL_FX` 與 `ESSENCE_FX` 共 473 個項目、78 個有 `fit`，其中 **13 個**的 `fit` 指到該特效沒有的選項（靜默無效）。例：`skill.ice_block` 與 `skill.ice_dash` 用 `ice/frost-nova` 寫 `fit: "radius"`，它的選項叫 `reach`。其餘 11 個：`corrosive_trail`、`purgatory`、`bone_crusher`、`great_frost_sword`、`her_world`、`warm_rift`、`echo_ring`、`dusk_rain`、`leaf_hound_call`、`anvil_sanctum`、`forge_throw`。這些項目是否另外用別的方式調過大小，沒有逐一看。
- **改什麼**：一個 module 擁有每個特效的事實（怎麼縮放、原始半徑、側視或俯視、手的位置、聲音家族、會不會畫身體）並負責把判定形狀換成大小；配方不再提 vendor 的選項名稱。
- **測試怎麼變好**：一個 node 測試檢查每個有形狀的階段都解析得出接近判定的大小，取代人工稽核。
- **順便做**：`docs/FX_AUDIT_2026-12-04.md` 裡還沒修的清單（冰霜扇擊與烈焰霰彈的扇形太小、碎骨衝撞太大、手繪的格擋弧與殘影…）當成這一輪的失敗案例一起修。
- **顧慮**：有些 vendor 特效本來就不能縮放（`src/vendor/pixelfx` 不能改）；最後好不好看仍然要看畫面。

### C2 · 給事件這個 seam 一份目錄（Strong，in-process）

- **檔案**：`src/sim/world.js`（`emit`，全專案約 700 處呼叫）、`src/render/event_fx.js`（132 個 case）、`src/audio/event_sounds.js`、`src/audio/event_sites.js`（1169 行，自動產生）、`tools/audio/event_sites.mjs`（用正規表示式掃原始碼）、`src/net/predict_sandbox.js`、`src/run/session.js`（動態名稱）。
- **問題**：事件是 sim 與顯示之間的 seam，但名稱與欄位沒有任何一處寫下來。畫面、音效、連線預演、HUD 四個消費者各自記；音效端靠掃原始碼補。
- **證據**：見下面「走讀時發現的問題」前三項，都是這個缺口直接造成的。
- **改什麼**：一份事件目錄（名稱＋欄位），測試時檢查 `emit` 與四個消費者都對得上；`event_fx.js` 裡純轉發的 case（約 25 個）改成預設查表。只加表與測試、不改行為，不需要重凍基準。
- **測試怎麼變好**：涵蓋檢查不再靠正規表示式；名稱或欄位寫錯會在 sim 測試失敗。
- **顧慮**：會動到 `src/audio` 的對照表與掃描工具（可以改，見固定條件）；音效已經做好，改完要確認每個事件播的聲音沒有變。

### C3 · 測試共用一個「場地」module（Strong，in-process）

- **檔案**：`tests/*.test.mjs`；`tests/harness.mjs` 與 `tests/multi_harness.mjs` 只涵蓋整局流程。
- **問題**：34 個測試檔各有一份 `arena()`，56 個直接呼叫 `createWorld`，並靠直接改 hp（約 300 處）、座標（約 380 處）、冷卻來擺情境。
- **改什麼**：測試端一個 module 擁有「房間＋英雄＋敵人，準備開打」，測試只寫它要的情境。可以先加新的、再一批一批搬舊的。
- **測試怎麼變好**：`createWorld` 的參數改動不再碰 56 個檔。
- **顧慮**：只有改動量；不碰模擬，沒有基準風險。

### C4 · 房間把結果交回 run 的那一段（Worth exploring，in-process）

- **檔案**：`src/run/session.js`（`afterStep`、`syncPersist`、`afterStepCoop`、`coopSyncPlayers`）、`src/run/run_events.js`（`applyWorldFlags`）、`src/run/run.js`（`onRoomCleared`、`leaveRoom`、`concludeEnding`、`takeHeroState`）、`src/sim/world.js`（`flags` 的初始宣告）。
- **問題**：`world.flags` 是沒宣告形狀的信箱——`session.js` 讀寫 21 個鍵，`createWorld` 只宣告其中 4 個；加一個旗標要改三處。英雄狀態寫回 run 的邏輯寫了六次（`takeHeroState`、`leaveRoom`、`concludeEnding`、`persistHpAfterClear`、`syncPersist`、`coopSyncPlayers`）。
- **改什麼**：一個 module 擁有房間每 tick 交回的東西：信箱形狀、清空、所有座位共用的寫回。`afterStep` 只對有名字的結果反應（清房、離開、死亡、結局）。
- **測試怎麼變好**：11 個測試檔直接寫 `flags.cleared`／`exitReached`／`heroDead` 來逼出結果，可以改成餵結果。
- **顧慮**：事件、紀錄、存檔的順序都算進基準雜湊，順序必須完全相同。

### C5 · 英雄的限時加成只留一套做法（Worth exploring，in-process）

- **檔案**：`src/sim/hero.js`（`rebuildHero`：換配裝時英雄物件被換掉、id 不變）、`src/sim/essences.js`、`src/sim/batches/heroes_more_b_util.js`、`memories_epic_legendary_a.js`、`essences_epic_legendary_kit.js`、`essences_common_rare_kit.js`、`memories_rare_b_kit.js`、`stars_more_kit.js`。
- **問題**：「加上去、到期還原、換配裝後英雄物件被換掉」有七套並存的做法：`addBuff`（3 份副本）、`setArmorBonus`／`setStatBonus`、`timedStat`、`syncBonus`、`timedArmor`／`timedCrit`（0 個呼叫者）、星座的 `applyMods`、直接 `schedule` 減回去。「還是不是同一位英雄」有六種寫法（光 `curHero(` 就 24 處）。已經出過 bug，補了四個回歸測試（`tests/audit_sim_fixes.test.mjs`）。
- **改什麼**：第一步刪掉沒人呼叫的與逐字相同的副本（不改行為）。第二步把其餘做法收進一個 module。
- **測試怎麼變好**：重疊、刷新、換配裝、升級、第二個座位，一組測試涵蓋。
- **顧慮**：和 `docs/BATCH_GUIDE.md` 的「需要共用工具就在自己的批次檔裡寫一份」相反，要記成 ADR。第二步會改變 `schedule` 的次數，需要重凍基準。走讀回報攻速的兩份副本比 `hero.js` 少了分支（約，未重算）；其中一份少寫是故意的，合併等於改行為，要使用者決定。

### C6 · 把前端看到的 session 寫成一個 interface（Worth exploring，ports & adapters）

- **檔案**：`src/run/session.js`、`src/net/mp_session.js`（`hostFacade`、`clientFacade`）、`src/net/host.js`、`src/main.js`、`src/ui/edit_panel.js`、`src/run/room_props.js`（`EDIT_CONTEXT`）、`src/run/run.js`（`upgradeCost`）。
- **問題**：session、`hostFacade`、`clientFacade` 是同一個 seam 上的三個 adapter，但 interface 沒寫在任何地方：前端用 `session.x?.` 試探約 21 處；每個 UI 提示要改四處；座位靠外面包 `forPlayer`（哪些方法要包看不出來）；費用繞過全域的 `EDIT_CONTEXT`，客端那個 adapter 沒有設它。
- **改什麼**：把前端用到的 interface 寫下來，UI 提示算成一包原樣傳送，費用改成明傳它需要的東西。
- **測試怎麼變好**：一份契約測試跑三個 adapter。
- **顧慮**：範圍大；多人沒有逐 tick 基準，保護只有現有的多人測試。

### C7 · 「什麼時候存檔」只由一個 module 決定（Worth exploring，local-substitutable）

- **檔案**：`src/run/session.js`（`commit`、`persistHpAfterClear`、`midRunSaveAllowed`、`syncAfterClear`、`onInteract`）、`src/run/dev_tools.js`、`src/run/tutorial_lessons.js`、`tests/run_save_fixes.test.mjs`。
- **問題**：`commit` 本身很 deep（約 28 處呼叫），但「現在可不可以存」的規則漏在它外面：`session.js` 另外十幾處直接 `store.save`，呼叫者自己維護 `unsavedCommits`、`clearMark`。
- **改什麼**：`commit`、清房前延後、清房後補存，合成唯一決定何時寫入 storage 的 module。storage 的 seam 已經是真的（localStorage、記憶體、記錄型三個 adapter）。
- **顧慮**：存檔的次數與順序算進基準雜湊。和 C4 重疊；兩個只做一個的話先做 C4。

### C8 · 敵人招式的共用工具（Worth exploring，in-process）

- **檔案**：`src/sim/enemies/common.js`（目前唯一的共用工具）、`src/sim/enemies/ink_enemies.js`（內容檔，卻被批次檔當工具 import）、`src/sim/batches/zone_*_kit.js`、`zone_lavaland_common.js` 等各區私有工具。
- **問題**：每個區域包各自重寫同樣的概念、欄位各不相同：蓄力次數約 6 套、綁施放者的計時器 `later` 4 份、預判約 8 個、`dashPhase` 4 份、`startPhaseChange` 3 份、`easeOutQuad` 12 份。跨區的規則（小頭目加速）得一包一包穿進去（`docs/ENEMY_MOVES_AUDIT.md`）。
- **改什麼**：把蓄力、綁施放者的計時器、預判收進敵人共用的 module，各區 kit 只留該區特有的形狀。逐字相同的小工具先合併。
- **顧慮**：同樣和 `BATCH_GUIDE` 相反。區域都做完了，要靠「以後新增敵人與招式」回本。各套蓄力的欄位與回充規則不同，合併會動到基準。

## 走讀時發現的問題

| 問題 | 狀態 |
|---|---|
| 夢塵石破碎的專屬特效不會播：`emit` 把資料裡的 `kind` 改放到 `subKind`，`event_fx.js` 還在比 `ev.kind` | **已修**（2026-12-08，`tests/event_fx.test.mjs`） |
| `event_fx.js` 的 `campfire.rest`、`skill.strike`、`phantom`、`empower` 四個 case，在 `src/sim`、`src/run` 找不到任何發出的地方 | 已確認，留給 C2 |
| `session.js` 動態發出的 15 個事件名稱（`rmm.open`、`rmm.chaos`、`rmm.pot`、`rmm.stash`、`rmm.ascend`、`rmm.artifact`、`rmm.destinyReroll`、`rmm.disintegrate`、`rmm.dust`、`rmm.gold`、`rmm.hatredChoose`、`rmm.identity`、`rmm.strayMemory`、`rmm.use`、`lucid.marsh`）掃描工具看不到，音效對照表裡也沒有它們 | 已確認，留給 C2。**這個名單不完整**：第 3 輪重新盤點是 19 個（`docs/arch/R3_EVENT_CATALOG.md`「對不上的地方」） |
| 多人客端的編輯祭壇費用可能少了星座折扣與靈薄獄倍率（客端沒有設 `EDIT_CONTEXT`） | 可能，還沒在瀏覽器確認；留給 C6 |
| 清房後撿到的夢塵：第一位玩家直接加，其他玩家會經過各自星座的加成（`session.js` `syncAfterClear` 對 `shareToOthers`） | 可能，未確認是不是 bug；留給 C4 |
| `zone_special_erebos_kit.js`（特殊首領 `enemy.erebos`）私有的冷卻換算少了 `cdFloor`；三份預判強度少了 `smartPrediction` 分支 | 走讀回報，未重算；留給 C8 |

交接文件（2026-12-08）另外記的、和這裡有關的：

- 指引祭壇按下後 1 秒內離開房間，金幣會扣但回復圈不會炸（排程跟著房間消失）——和 C4 同一塊。
- `docs/FX_AUDIT_2026-12-04.md` 的清單都還沒修——併進 C1。

## 看過、形狀已經好的（不要再提）

- `strike`／`skillProjectile`／`emitFx`（`src/sim/skills/skill_kit.js`）
- 焦點英雄的橋接（`src/sim/heroes.js` 的 `pushFocus`／`popFocus`）
- 內容與處理器的配對檢查（`registry.js`、`content_rules.js`）、`removed.js`
- `startAction` 階段表、`interruptEnemy`（`src/sim/enemies/common.js`）
- `src/net/snapshot.js`＋`client_view.js`
- `src/render/zone_packs/index.js`
- `src/run/save.js` 與 storage 的 seam
- `src/run/run.js` 的純函式（68 個測試檔直接呼叫）、`playerRun` 視角
- `tests/harness.mjs` 的錄製／重播
- `enemy_anim.js`、`mixer.js`、`describe.js`

只算 Speculative、沒有列成候選的：`combat.js` 裡各模式的分支、HUD 技能槽的顯示狀態、`main.js` 的五種 tick 模式。
