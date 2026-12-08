# 架構整理第 3 輪：事件目錄——施工筆記

> 給做這一輪票的人（新對話）看的。規格與票在 GitHub，這份放規格裡不寫的東西：檔名、盤點數字、清單、風險。
> 整體背景：`docs/ARCH_REVIEW_2026-12-08.md`（候選 C2；做法、固定條件都在那裡，先讀）。
> 數字是 2026-12-08 在 `9000899` 上量的（`node tools/event_inventory.mjs`），動手前自己再量。

## 規格與票

規格：[#21 規格：事件目錄](https://github.com/sces5504/Dreambound/issues/21)

| 票 | 內容 | 要等誰 | 狀態 |
|---|---|---|---|
| #22 | 安全網（畫面回饋與音效輸出的快照）＋盤點工具 | 無 | 做完（2026-12-08） |
| #23 | 目錄 module（名稱）＋執行時檢查 | #22 | 做完（2026-12-08） |
| #24 | 欄位＋執行時檢查欄位 | #23 | 做完（2026-12-08） |
| #25 | 消費者對上目錄、收掉現有缺口 | #24 | 做完（2026-12-08） |
| #26 | 畫面的純轉發分支改成預設查表 | #25 | 做完（2026-12-08） |
| #27 | 收尾（指南＋自動檢查＋清單＋程式審查） | #26 | 做完（2026-12-08） |

**照編號做，一張一張，不平行。** 每張做完：`npm test` 全過 → 三份快照跟基準一樣 → commit 到 `arch/refactor`（不推送）→ 在票上留言 → 手動關票 → 更新這張表。

- **這一輪的起點**（#27 的程式審查、`tests/baseline` 的差異檢查都用它）：`fba0ffc` 的下一個 commit（訊息開頭「Round 3 notes:」；`git log --oneline --grep "Round 3 notes:" | tail -1`）。它之前的都是準備工作，沒有動遊戲程式。
- 不能 commit 的四個路徑：`.claude/launch.json`、`.claude/worktrees/`、`generated_images/`、`docs/img/moon_werewolf_2026-12-03.png`。`git add` 寫明確的路徑，不要 `git add docs`。

## 使用者的決定

2026-12-08：「開始第三輪，正式做票我會先/clear」。沒有額外的決定——這一輪的範圍就是**不改任何玩家看得到、聽得到的東西**，所以開工前沒有問題要問他。做完給他一份「發現了但沒改」的清單（見最後一節）。

中途要停下來問他的情況（照 ARCH_REVIEW）：要重凍基準、三份快照有任何一份要變、發現發出處的 bug 修了會改變事件。

## 跟第 2 輪不一樣的地方（重要）

- 第 2 輪的保證是「`git diff 4981d31 -- src/sim src/run src/net tests/baseline tests/goldens tests/cases` 是空的」。**這一輪會動 `src/sim`**（`emit` 加掛點、目錄檔放在 `src/sim/`），那條檢查不適用。改成：
  - `tests/baseline/`、`tests/goldens/`、`tests/cases/` 沒有差異（`git diff <這一輪的起點> -- tests/baseline tests/goldens tests/cases` 是空的）；
  - `npm test` 全過（含 29 個單人逐 tick 基準）；
  - 發出的事件不增、不減、不換順序。
- 動到 `src/sim`、`src/run` 的任何檔案，行號就變：結束前跑 `node tools/audio/event_sites.mjs`（不然 `tests/audio_events.test.mjs` 的「event_sites 沒過期」會失敗）。

## 現況（2026-12-08 量的）

### 發出

- `emit(world, kind, data)` 在 `src/sim/world.js`。它做的事：`{ ...data, seq, tick, kind }`；**資料裡如果也有 `kind`，改放 `subKind`**；多人（`world.heroes.length > 1`）而且有焦點英雄、資料沒帶 `heroId` 時加上 `heroId`。`world.eventLog`（測試設成 `[]`）會留下全部事件。
- 704 處呼叫（`src/sim` 649、`src/run` 55），字面名稱 193 個，76 種前綴（最多的：`boss.` 16、`enemy.` 16、`mirage.` 13、`hero.` 9、`rmm.` 9、`curse.` 7）。
- **名稱是算出來的 6 處**：
  - `src/run/session.js`：`op.type === "sell" ? "item.sell" : "item.dismantle"`
  - `src/run/session.js`（兩處）：`r.event`、`r.event ?? "rmm.use"`——`r` 是房間道具互動／編輯操作的結果，名稱寫在資料的 `event: "…"`：`rmm.chaos`（`gem_effects.js`、`room_props.js`）、`lucid.marsh`（`lucid_run.js`），其餘都在 `room_props.js`：`rmm.open`、`rmm.pot`、`rmm.stash`、`rmm.gold`、`rmm.dust`、`rmm.identity`、`rmm.hatredChoose`、`rmm.strayMemory`、`rmm.disintegrate`、`rmm.artifact`、`rmm.ascend`、`rmm.destinyReroll`、`rmm.mawUpgrade`、`rmm.devoured`（最後兩個是三元運算，ARCH_REVIEW 原本的 15 個名單漏了它們）、`item.drop`（這個不會經過那一處發出，見 session.js 的判斷）。
  - `src/sim/curses.js`：`gold ? "rmm.goldLoss" : "rmm.dustLoss"`
  - `src/sim/tutorial.js`：`closed ? "door.seal" : "door.open"`
  - `src/sim/batches/zone_despair_boss_hard.js`：`i % 4 === 0 ? "boss.land" : "enemy.land"`
- 欄位：字面寫出的欄位名稱約 151 種。欄位最多的事件：`hit`（16）、`area.hit`（13）、`cast`（11，43 處）、`telegraph`（10）、`essence.proc`（10，77 處）。資料整包展開的（`{ x, y, ...r }`）靜態看不到，要靠觀察。

### 誰拿到事件（消費者）

事件離開模擬的路：`drainEvents(world)`（`src/sim/world.js`）。呼叫它的：`src/main.js`（房間、圖鑑預覽、標題背景與示範、回放）、`src/net/host.js`（房主）、`src/run/codex_preview.js`。多人客端的事件從 `src/net/client.js` 的 `frame()` 來（房主送的＋本機預演的）。`src/main.js` 再分給三個：

| 消費者 | 檔案 | 怎麼認事件 |
|---|---|---|
| 畫面 | `src/render/renderer.js` `handleEvents` → `camera_director.js`（`cutscene.*`、`camera.cue`）、`mate_feedback.js`（多人；`hit`、`hero.death`、`boss*`）、`event_fx.js` | `event_fx.js`：`switch (ev.kind)` 141 個 case；`default` 用前綴轉給 `mirage_fx.js`（`mirage.`，13 個名稱）、`miniboss_fx.js`（`miniboss.`，5 個）、`curse_fx.js`（`curse.`／`lucid.`，10 個）；`skill.fx` 轉給 `skill_fx.js`；`projectile.spawn／end` 給 `fx_player.js` |
| 音效 | `src/audio/sfx.js` `handleEvents` → `event_sounds.js` | `EVENT_SOUNDS` 196 列（39 列刻意安靜），一列一個 `event` |
| 介面 | `src/ui/hud.js` `handleEvents` | `essence.proc`、`skill.fx`、`hit` |

其他讀事件的：

- `src/main.js`：示範戰鬥濾掉 `cutscene.*`、`camera.cue`。
- `src/net/predict_sandbox.js`：`COSMETIC`＝`skill.fx`、`cast`、`swing`、`dodge`（預演時本機先播的事件）；另外直接讀沙盒世界的 `world.events`。
- `src/net/client_predict.js`：`filterAuthoritative` 用 `kind`＋`skillId`＋`phase` 比對「本機已經先播過的」。
- `src/net/mp_session.js`：只看 `heroId`（把事件分給「那位英雄」）。
- `src/net/host.js`：`coop.give` → 聊天訊息。
- `src/run/codex_preview.js`：`enemy.action`（找每招第一次出現）。
- `src/sim/batches/stars_more.js`：模擬自己讀 `world.events` 最後 12 筆裡的 `gold.gain`（星座的擊殺金幣）——**唯一一處模擬讀事件**，`emit` 的截斷上限註解也提到它。
- `src/run/run_events.js`：讀的是 `world.flags` 裡的紀錄，不是事件（`statGain`、`compassCurse`…是那邊自己的種類，別當成事件）。
- 測試：很多測試讀 `w.eventLog`。

**小心假的比對**：`e.kind === "…"` 在很多地方比的是實體或形狀的種類，不是事件——`rect`、`circle`、`leafHound`、`fenrir`、`merchantBody`、`goldStone`、`dreamStone`、`roomExit`、`soul`、`phantom`（`draw_world.js` 那個是道具的種類）。消費者檢查要從「誰拿到事件」追，不要全專案搜 `.kind ===`。

### 對不上的地方

| 什麼 | 名單 | 給哪張票 |
|---|---|---|
| 有發出、音效表沒有列（都是算出來的名稱；音效表 196 列＝193 個字面名稱＋3 個找不到發出處的，所以只在算出來的地方出現的名稱一定沒有列） | 房間道具互動 17 個：`rmm.chaos`、`rmm.open`、`rmm.pot`、`rmm.stash`、`rmm.gold`、`rmm.dust`、`rmm.identity`、`rmm.hatredChoose`、`rmm.strayMemory`、`rmm.disintegrate`、`rmm.artifact`、`rmm.ascend`、`rmm.destinyReroll`、`rmm.mawUpgrade`、`rmm.devoured`、`rmm.use`（沒寫 `event` 時的預設）、`lucid.marsh`；詛咒扣錢 2 個：`rmm.goldLoss`、`rmm.dustLoss`（`curses.js`）。共 19 個。其他算出來的名稱（`item.sell`、`item.dismantle`、`door.seal`、`door.open`、`boss.land`、`enemy.land`）別處也有字面發出，音效表有列 | #25：補「刻意安靜」的列，不加聲音 |
| 音效表有列、找不到發出處 | `skill.strike`、`campfire.rest`、`perfectDodge`（最後一個表裡已經寫「已移除的見切」） | #25 |
| `event_fx.js` 有 case、找不到發出處 | `phantom`、`empower`、`skill.strike`、`campfire.rest`（`rmm.goldLoss`／`rmm.dustLoss` 工具也會列，但它們有發出處：`curses.js` 的三元運算） | #25 |
| `EVENT_FX` 的鍵不是事件名稱 | 157 個鍵裡 57 個：38 個在畫面程式裡字面引用（事件＋欄位值組出來的或後援：`hit.enemy.crit`、`death.boss`、`cast.lunge`…），19 個找不到字面引用（多半是模板字串組的：`skill.strike.<形狀>`、`miniboss.<階段>.<特技>`、`ink.zone.<樣式>`；`heroBurn` 要查有沒有人用） | #25：每個鍵都要有人用 |
| 純轉發的 case | 25 個：`block`、`windTrail`、`shield`、`smallSoul.hit`、`ink.volley`、`boss.jump`、`enemy.whirl`、`enemy.rush`、`enemy.land`、`enemy.stalk`、`enemy.summon`、`lava.breath`、`spin.end`、`summon.spawn`、`hero.spawn`、`exp.gain`、`gold.gain`、`dust.gain`、`rmm.stardust`、`rmm.ambushShot`、`rmm.hunterArrive`、`orb.expire`、`hero.bossHeal`、`orb.pickup`、`bomb.throw`（工具的正規表示式只抓單行、一個 case 的；合併的 case 要人工看） | #26 |

### 現有的安全網涵蓋什麼

- `tests/fx_snapshot.mjs`（第 2 輪）：真的事件經過真的 `event_fx.js`／`skill_fx.js`／`area_hit_fx.js`，記下**最後交給特效庫的東西**（名稱、位置、選項、倍率）。涵蓋：每個記憶施放、每個精華、每隻敵人與首領在預覽世界打一段。**不記**震動、閃光、色差、波紋、標記／橫幅、預警的增減、殘影。
- 聲音：`tests/audio_events.test.mjs` 檢查「每個事件有對照」「發出位置沒過期」，但沒有任何東西記下 `EVENT_SOUNDS` 的 `play` 實際回傳什麼。
- 所以 #22 要補兩份快照（畫面回饋、音效輸出），可以直接用 `fx_snapshot.mjs` 產生事件的那一段（它已經會產生約 10 萬筆真的事件）。

### #22 做完之後（2026-12-08）：三份快照與盤點工具

- **三份快照**，一次執行建出來（`tests/event_snapshots.mjs` 的 `buildAllSnapshots()`，同一個行程只算一次；`fx_snapshot.test.mjs` 也用它）：
  1. 特效解析結果 `tests/fx_snapshot/resolved.json`（第 2 輪的，沒變）；
  2. 畫面輸出 `tests/event_snapshots/feedback.json`：每個事件經過**真的分派**（`event_fx.js` 與它轉交的子模組）後播了哪些特效＋震動、閃光、光源、波紋、色差類、標記與橫幅、受擊閃白、後座、殘影、屍體、持續效果、循環特效、預警增減、傷害數字；
  3. 聲音輸出 `tests/event_snapshots/sound.json`：`soundsFor` 對每個事件回傳的清單（照 `src/audio/sfx.js` 的做法記敵人肉質與範圍出手者）。
  - 比對：`node tests/run_all.mjs snapshot`；只看差異：`node tests/event_snapshots.mjs`（重寫基準 `--write`，這一輪不該用）。
  - 基準的鍵＝情境（`cast:`、`gem:`、`enemy:`、`run:`、`sample:`），內容照事件名稱分（`n`、含位置的 `hash`、去掉位置的 `ops`／`sounds`）。紅燈時先看是哪個情境、哪個事件名稱。
  - 事件來源與涵蓋：施放／精華／敵人（跟第 2 輪同一次執行）99 個名稱；重播 29 個凍結的單人腳本（`run:`）再多 37 個；其餘 76 個用 `samples.json` 的一筆樣本在技能測試場重新 `emit`（58 個是整套測試觀察到的真的事件，18 個整套測試發不出來、照原始碼欄位手寫在 `synthetic`）。**原始碼找得到的 212 個名稱全部經過分派**；純轉發的 25 個每個都有播出特效（`event_snapshots.test.mjs` 第 3 條檢查）。
  - 紅燈看過：`boss.land` 的震動 0.6→0.61、`item.drop` 的音效鍵改名，各自紅（2026-12-08）。
  - 沒涵蓋的（已知的洞，這一輪不補）：鏡頭導演 `camera_director.js`、隊友回饋 `mate_feedback.js`、HUD 的反應（不在 `event_fx.js` 裡）；聲音只記事件對照表，首領招式每幀看 `e.action` 的聲音（`boss_moves.js` 的 watcher）與介面音不在裡面；持續效果（sustains）只記登記，不跑它之後每幀做的事。
  - 整套測試的時間：51.4 秒 → 55.8 秒（多了兩份快照與重播 29 個腳本）。
- **發出事件的掛點**：`src/sim/world.js` 的 `setEmitWatcher(fn)`（回傳原本的，用完還原）。平常是 `null`；`tests/emit_watcher.test.mjs` 證明開與關的事件與逐 tick 雜湊完全一樣。
- **觀察**：`node tests/run_all.mjs --observe-events=<檔案>`（`tests/event_observer.mjs`：每個名稱的次數、欄位與型別、單人／多人分開、第一個發出它的測試、一筆樣本）。觀察開著跑整套測試 52.2 秒（幾乎沒有多花時間）。
- **盤點工具** `tools/event_inventory.mjs`：不加參數＝靜態掃描（只印）；`--observe`＝跑整套測試觀察並寫 `docs/arch/R3_EVENT_INVENTORY.md`（自動產生）；`--observed=<檔案>` 讀現成的觀察；`--write-samples` 重寫 `samples.json` 的觀察樣本（手寫的 `synthetic` 保留）。
- **盤點結果跟 2026-12-08 開工前的數字對過**：發出位置 704（`src/sim` 649、`src/run` 55）、字面名稱 193、算出來的 6 處——都一樣。新的數字：算出來的 6 處可能產生 26 個名稱、其中 19 個只從那裡來，合計 **212 個名稱**；整套測試發出過 194 個；沒發出過 18 個（`anitya.pray`、`boss.partnerDown`、`cat.pet`、`gold.spend`、`smallSoul.gain`、`smallSoul.hit`、`wall.slam`，以及 11 個算出來的：`rmm.devoured`、`rmm.dust`、`rmm.dustLoss`、`rmm.gold`、`rmm.goldLoss`、`rmm.hatredChoose`、`rmm.identity`、`rmm.open`、`rmm.stash`、`rmm.strayMemory`、`rmm.use`）；發出過但原始碼掃描找不到的 0 個。
- 觀察順便看到的（給 #24）：`cast` 在單人也一定有 `heroId`（發出處自己帶）；`hit` 的 16 個欄位幾乎都是一定有（`targetType` 99.8%）；`essence.proc` 只有 `x`、`y`、`subKind` 一定有，其他都是有時有。

## 設計上已經決定的（規格裡有，這裡寫檔名）

- 目錄檔：`src/sim/event_catalog.js`（先 `grep` 確認沒有同名或類似的東西；`src/net/protocol.js` 是連線訊息的格式，不是事件清單）。純資料＋`eventInfo(name)`、`checkEvent(event)`（回傳問題的說明或 `null`）。
- 掛點：`world.js` 的 `emit` 加一個模組層級、平常是 `null` 的檢查函式（例：`setEmitCheck(fn)`），由 `tests/run_all.mjs` 在開頭掛上。只讀、不改事件。**不要**用 `world.eventLog`（那是每個世界各自設的，掛不到整套測試）。
- 盤點工具：`tools/event_inventory.mjs`（這份筆記同一個 commit 放了初版：只有靜態掃描）。#22 補「觀察」模式。
- 共通欄位（只定義一次）：`kind`、`seq`、`tick`、`subKind`（資料帶了 `kind` 才有）、`heroId`（多人才自動加；也有事件自己就帶 `heroId`）。
- 特效配方鍵不進目錄。

### #23 做完之後（2026-12-08）：目錄（名稱）與執行時檢查

- **目錄** `src/sim/event_catalog.js`：212 個事件，分 11 組（英雄的動作與技能、命中傷害與狀態、範圍預警與投射物、英雄的一生、敵人、首領、小頭目與幻膚、房間的流程、房間修飾器與房間道具、詛咒與清醒夢、金幣物品與一局的流程）。每一列 `[名稱, 誰發出, 什麼時候發出]`；誰發出是從原始碼掃出來的（`sim`／`run`／兩者）。說明是照音效表的 `when`、畫面分支的註解、發出處寫的，**#24 補欄位時順便讀發出處把說不準的修正**（特別是 `rmm.*`、`ink.volley`、`boss.burst`、`stagger` 這幾個只照名稱寫的）。
  - `COMPUTED`：名稱是算出來的 6 處，`at`＋`expr` 跟原始碼一字不差、`names` 是每一處可能產生的名稱。`r.event` 那兩處（`src/run/session.js`）的名稱來自 `DATA_EVENTS`（資料裡寫 `event: "…"` 的 17 個名稱與檔案）。
  - interface：`allEvents()`、`eventInfo(name)`（多一個 `computedAt`）、`checkEvent(event)`（這一版只看名稱；回傳一句話或 `null`）、`catalogProblems()`（目錄自己寫錯的：重複、格式、發出者、說明、算出來的名稱沒登記）。
- **執行時檢查**：`tests/run_all.mjs` 平常就把 `checkEvent` 掛在 `emit` 上；問題記在那個測試的清單裡，**測試跑完才讓它失敗**（不丟例外進模擬）。`--observe-events` 時改成只觀察。整套測試跑完（沒有過濾字串時）印出「目錄裡整套測試沒發出過的」報告，不算失敗（現在 18 個，就是 #22 列的那 18 個）。
  - `tests/event_snapshots.mjs` 重發手寫樣本（`synthetic`）時暫時把掛點拿掉，不然報告會以為那 18 個發過了。
- **靜態檢查** `tests/event_catalog.test.mjs`：原始碼每個字面名稱都在目錄、目錄每個名稱都找得到發出處（字面或 `COMPUTED`）、原始碼裡名稱是算出來的每一處都登記了（多了少了都紅）、`DATA_EVENTS` 跟原始碼一樣。掃描共用 `tools/event_scan.mjs`（`event_inventory.mjs` 也改用它；`tools/audio/event_sites.mjs` 還是自己掃，#25 要改）。
- 紅燈看過：把 `common_skills.js` 的 `"bomb.throw"` 改成 `"bomb.thrw"`：靜態檢查兩條紅、`buff_fx` 那個測試在執行時被擋下（訊息指到目錄）。改回全綠。
- `tests/emit_watcher.test.mjs` 的「開著」改成觀察＋目錄檢查一起掛。
- 整套測試 1377 通過，58.1 秒（#22 之後 55.8 秒）。

### 給 #24 的接手筆記

- 欄位的依據：`docs/arch/R3_EVENT_INVENTORY.md`（觀察的「一定有／有時有」與比例；沒發出過的 18 個附原始碼的字面欄位）。重跑：`node tools/event_inventory.mjs --observe`。
- 目錄的列現在是三格；加欄位時建議改成 `[名稱, 誰發出, 說明, { must: "x y …", may: "…" }]`（字串用空白分，讀起來短）。共通欄位 `kind`、`seq`、`tick`、`subKind`（資料帶 `kind` 才有）、`heroId`（多人自動加，也有事件自己帶）只在目錄寫一次。
- `checkEvent` 加欄位檢查後，執行時檢查自動升級（`run_all.mjs` 不用改）。先用觀察結果寫，再跑 `npm test` 看紅的是目錄漏寫還是發出處漏帶（後者不修，記在下面的清單）。
- 手寫樣本 `tests/event_snapshots/samples.json` 的 `synthetic` 也要符合欄位（它們經過 `emit` 但不經過執行時檢查，可以在 `event_catalog.test.mjs` 加一條用 `checkEvent` 檢查它們）。

### #24 做完之後（2026-12-08）：欄位

- **目錄的列**多一格 `{ must: "一定有的欄位", may: "有時有的欄位" }`（空白分開；沒有就省略）。共通欄位只寫在 `COMMON_FIELDS`：must＝`kind seq tick`，may＝`heroId`（多人 emit 自動加；發出處自己一定帶的事件把 `heroId` 寫進 must，例 `cast`、`dodge`、`swing`、`hero.*`）。資料裡的 `kind` 發出後在 `subKind`，目錄寫 `subKind`（寫 `kind` 是目錄的錯誤）。
- 欄位怎麼來的：觀察（整套測試 100% 出現＝must）＋逐一解析每個發出位置的資料（`tools/event_scan.mjs` 的 `scanEmitFields`：括號配對、註解跳過；`emitFx` 算成 `skill.fx`、資料是第 4 個參數）。資料全是字面的發出位置以原始碼為準（例：`hit` 觀察裡有一筆只有 `targetId`，是舊的 `event_catalog.test.mjs` 自己發的，不算）。展開／整包的 6 處逐一看過：`telegraph` 的 `zone`、`item.drop` 的 `claim`、`camera.cue`（`cameraCue` 的 cue：`focus zoom seconds`＋`shape`）、`exit.open`（`room.exitAt`＝`{ x, y }`）、`skill.fx`（`strike` 的 `opts.fx` 與 `heroes_more_nachia.js` 的 `landStrike`：`variant entityId seconds squash`；`heroes_more_b_extra.js` 的 `fx`：`x y dir distance`）、`src/run/session.js` 的 `...r`（見下）。
- **`COMPUTED` 的兩處 `r.event` 分開了**：`r.event`（編輯配裝 → 升級類祭壇 `useEditShrine`）只會是 `EDIT_SHRINE_EVENTS`＝`rmm.ascend`、`rmm.destinyReroll`、`rmm.mawUpgrade`、`rmm.devoured`，資料整包展開（`ok cost event`＋`destroyed`／`from to`／`offer`）；`r.event ?? "rmm.use"`（房間道具互動）是其餘的 DATA_EVENTS＋`rmm.use`，固定帶 12 個欄位。`item.drop` 兩處都不發（掉出來的每件另外字面發出）。目錄自己檢查：DATA_EVENTS 每個名稱（`item.drop` 除外）都要被某一處 COMPUTED 收到。
- **執行時檢查**（`checkEvent`）：名稱不在、少了 must（含共通的）、多了目錄沒寫的欄位（`subKind` 另外提示）。`run_all.mjs` 不用改（訊息改成「事件目錄的檢查沒過」）。
- **靜態檢查**（`tests/event_catalog.test.mjs` 新的一條）：原始碼每個發出位置字面寫出的欄位都要在目錄；資料全是字面的位置要帶齊 must。這條涵蓋整套測試沒跑到的發出處（那 18 個沒發出過的事件靠它）。`tools/event_inventory.mjs` 的欄位也改用 `scanEmitFields`（少一份正規表示式）。
- 手寫樣本 `samples.json` 的 `rmm.devoured` 原本照房間道具那一處寫（錯的：它走編輯配裝那一處），改成 `ok cost destroyed event`；三份快照沒變。新測試：手寫樣本都要通過 `checkEvent`。
- 紅燈看過：`bomb.throw` 拿掉 `seconds`、`bomb.explode` 多帶 `colour` → `buff_fx` 那個測試紅，訊息列出事件與欄位；`cat.pet`（整套測試沒發出過）多帶 `purr` → 靜態檢查紅。改回全綠。
- （#26 之後補）靜態欄位檢查原本遇到「名稱是算出來、但在 COMPUTED 查不到」的發出位置會安靜略過——那是 11 個整套測試沒發出過的算出來的事件唯一的欄位檢查。改成直接失敗；紅燈看過：`curses.js` 的扣錢事件多帶 `coins` → 兩個名稱都紅；把名稱改成 `rmm.dustLost` → 「查不到」紅。
- 整套測試 1382 通過，56.6 秒（#23 之後 58.1 秒；誤差範圍）。

### #25 做完之後（2026-12-08）：消費者與缺口

- **消費者檢查** `tests/event_consumers.test.mjs`，掃描在 `tools/event_scan.mjs` 的 `scanConsumerRefs`（`CONSUMER_FILES`＝`src/render`、`src/ui`、`src/net` 整個資料夾＋`src/audio/sfx.js`、`src/main.js`、`src/run/codex_preview.js`、`src/sim/batches/stars_more.js`）。認得的寫法：`ev|e|event.kind === "…"`、`.kind.startsWith("…")`（前綴要對到至少一個事件）、`switch (ev.kind)` 的 case（巢狀的 switch 不算）、連線預測本機先做的 `localEvents／expecting.push({ kind: "…" })`、預演名單 `COSMETIC`。`e.kind === "…"` 比的是實體種類的 7 個列在 `NOT_EVENTS`（`leafHound fenrir merchantBody goldStone dreamStone phantom soul`，各附理由；過期會紅）。另一條檢查：15 個消費者檔案每個都要掃到東西（掃描壞了不會安靜地通過）。`mp_session.js` 只看 `heroId`、`skill_fx.js`／`fx_player.js` 不認事件名稱，所以掃不到東西是對的。
- **音效表 ↔ 目錄**（同一個測試檔）：每一列都是目錄的事件、目錄每個事件都有一列、刻意安靜要有理由。`tests/audio_events.test.mjs` 的「每個事件都在對照表」改成讀目錄。
- **找不到發出處的七項**，全部確認 `src`、`tests`、`tools`、`demos` 都沒有發出處：
  - 畫面分支 `phantom`、`empower`、`skill.strike`、`campfire.rest`：刪掉（`draw_world.js` 的 `e.kind === "phantom"` 是實體，跟這個無關）。
  - 音效列 `skill.strike`、`campfire.rest`、`perfectDodge`：刪掉（它們用的聲音鍵 `magic_hit`、`campfire` 還有別的列在用）。
  - 因此沒人用的特效配方 8 個（`phantom`、`empower`、`campfire.rest`、`skill.strike.arc／rect／circle／small／cold`）**沒有刪**：刪了特效解析快照會少 9 筆（`recipe:EVENT_FX/…`），這一輪快照不能變。列在 `tests/event_consumers.test.mjs` 的 `UNUSED_RECIPES`（又有人用、或被刪了都會紅），等使用者決定。文字 `fx.rest`（locale.js）也一起沒人用。
- **EVENT_FX 每個鍵都有人用**：字面引用（扣掉 `.kind === "…"` 那種比對）、`EVENT_FX.鍵`、或樣板字串的前綴（`skill.strike.`、`ink.zone.`、`miniboss.`…）。除了上面 8 個，其他都有人用（`heroBurn` 是 `EVENT_FX.heroBurn`）。
- **音效表補了 19 列刻意安靜**（理由：之前沒有聲音，這一輪不改）：`rmm.use`、`rmm.open`、`rmm.chaos`、`rmm.pot`、`rmm.stash`、`rmm.gold`、`rmm.dust`、`rmm.hatredChoose`、`rmm.identity`、`rmm.strayMemory`、`rmm.disintegrate`、`rmm.artifact`、`rmm.ascend`、`rmm.destinyReroll`、`rmm.mawUpgrade`、`rmm.devoured`、`lucid.marsh`、`rmm.goldLoss`、`rmm.dustLoss`。
- **事件發出位置的工具** `tools/audio/event_sites.mjs` 的 `scanEmits` 改成以目錄為準：字面名稱用 `scanEmitSites`（可以跨行），算出來的名稱用目錄的 `COMPUTED`；原始碼有目錄沒有的名稱、或算出來的位置沒登記就丟錯。重新產生 `src/audio/event_sites.js` 與 `docs/AUDIO.md`：212 種事件（以前 193 種），「對照表沒列」0 個。
- 紅燈看過：`event_fx.js` 加 `case "hit.typo"`、音效表加 `boss.typo` 一列 → 消費者檢查各紅；`bomb.throw` 改成 `bomb.thrown` → 工具丟錯並指出位置。改回全綠。
- 三份快照跟基準一樣（刪掉的分支與列本來就不會執行）。整套測試 1389 通過，53.8 秒。

### #26 做完之後（2026-12-08）：預設查表

- `src/render/event_fx.js` 的 `default`：先照舊交給子模組（`mirage.`、`miniboss.`、`curse.`／`lucid.`，順序不變），其餘的 `else if (EVENT_FX[ev.kind]) run(ev.kind, ev, world)`。跟原本的純轉發分支是同一個呼叫（`fxp.play(EVENT_FX[鍵], ev, world, null, 鍵)`）。
- 刪掉的純轉發分支 25 個（開工時重數，跟 #22 的名單一樣）：`block`、`windTrail`、`shield`、`smallSoul.hit`、`ink.volley`、`boss.jump`、`enemy.whirl`、`enemy.rush`、`enemy.land`、`enemy.stalk`、`enemy.summon`、`lava.breath`、`spin.end`、`summon.spawn`、`hero.spawn`、`exp.gain`、`gold.gain`、`dust.gain`、`rmm.stardust`、`rmm.ambushShot`、`rmm.hunterArrive`、`orb.expire`、`hero.bossHeal`、`orb.pickup`、`bomb.throw`。分派剩 112 個 case。
- 開工前確認過：目錄裡**沒有**「沒有專屬分支、也不走子模組前綴、配方表卻有同名配方」的事件——所以預設查表不會讓任何之前不播的事件開始播。子模組前綴的事件有 14 個有同名配方（`miniboss.*`、`curse.*`、`lucid.*`），前綴先判斷，不會播兩次。
- 測試（`tests/event_fx.test.mjs`）：沒有專屬分支的 `exp.gain`、`gold.gain`、`hero.spawn` 播同名配方；沒有分支也沒有配方的事件全部丟進去什麼都不播、不出錯；分派裡不能再有 `case "X": run("X", ev, world); break;`（訊息：在 EVENT_FX 加一筆就好）。`tests/event_consumers.test.mjs` 的「每個配方鍵都有人用」多認一種：同名事件的預設查表。
- 紅燈看過：把 `gold.gain` 的純轉發分支加回去 → 兩條紅。
- 預覽（靜音分頁）看過：在房間裡發 `gold.gain`、`exp.gain`、`hero.spawn`，金幣、經驗光點、出現光環都照樣播，主控台沒有錯誤。
- 三份快照跟基準一樣（`event_snapshots.test.mjs` 的「純轉發 25 個每個都播出特效」照樣過）。整套測試 1391 通過，54.6 秒。

### 給 #27（收尾）的接手筆記

- 已經有的自動檢查（#27 只要各看一次紅燈、缺的補）：
  1. 另外發明沒登記的事件名稱：執行時 `tests/run_all.mjs`＋`checkEvent`（名稱與欄位）；靜態 `tests/event_catalog.test.mjs`（字面名稱、算出來的名稱、字面欄位）；`tools/audio/event_sites.mjs` 也會丟錯。
  2. 消費者引用不存在的名稱：`tests/event_consumers.test.mjs`（畫面、介面、連線、聲音、圖鑑、星座；音效表兩個方向）。
  3. 畫面分派裡新寫純轉發分支：`tests/event_fx.test.mjs` 最後一條。
  - 還沒擋的：子模組（`miniboss_fx.js`、`curse_fx.js`）裡也有「同名配方原樣播」的 case（它們不經過 `event_fx.js` 的預設查表）；要不要也收成預設查表，#27 決定（收的話快照照樣要一樣）。
- 指南要寫「新增一個事件」的三步（目錄登記名稱＋欄位 → 只要播特效就在 `EVENT_FX` 加同名配方、要震動／標記才寫分支 → 音效表一列），範例可以用 `gold.gain`（沒有分支、靠預設查表）。欄位的樣子：`kind`／`subKind`、`COMMON_FIELDS`、多人才有的 `heroId`。
- **使用者的決定（2026-12-08）**：沒人用的 8 個特效配方（`phantom`、`empower`、`campfire.rest`、`skill.strike.arc／rect／circle／small／cold`）與文字 `fx.rest`——「對遊戲有影響嗎？之後有機會用到嗎？都不會的話就刪除吧」。查過：沒有任何東西發出它們的事件，所以從來沒播過；`skill.strike.*` 跟現在記憶命中用的 `SKILL_FALLBACK_FX` 的 `strike.*` 是同樣的特效，另外三個是已經拿掉的舊功能。**#27 刪掉**，同時拿掉 `tests/event_consumers.test.mjs` 的 `UNUSED_RECIPES`；特效解析快照會少這 9 筆（`recipe:EVENT_FX/…`），這是使用者同意的變動：用 `node tests/fx_snapshot.mjs --write` 重寫，確認差異只有這 9 筆刪除，在票上列出。
- 使用者 2026-12-08：19 個沒有聲音的事件「要記得，我之後可能會補音效」——給使用者的清單裡照樣列，標「之後可能補」。
- 程式審查的起點：`git log --oneline --grep "Round 3 notes:" | tail -1`（`4cb4fd8`）。範圍是 #22–#27 全部。
- 「發現了但沒改」的清單已經邊做邊寫在最後一節；#27 再加：整套測試沒發出過的 18 個（`run_all.mjs` 的報告）、#26 的子模組純轉發。
- `docs/arch/R3_EVENT_INVENTORY.md` 是 #24 之前產生的（裡面 `hit`／`prop.break` 的比例被舊測試自己發的事件拉低）：#27 重跑 `node tools/event_inventory.mjs --observe`。
- 預覽分頁（`localhost:5173`）的續玩存檔被這次驗證的 `actions.newRun` 蓋掉了（只是開發用的瀏覽器，不是使用者在玩的）。
- 進度：`docs/PROGRESS.md` 有（十八）一節；`docs/ARCH_REVIEW_2026-12-08.md` 的進度表第 3 輪寫到「#22–#26 做完」。CLAUDE.md 的檔案地圖已補 `event_consumers.test.mjs`、`event_scan.mjs` 的新函式、`event_catalog.js` 的欄位。

### #27 做完之後（2026-12-08）：收尾——第 3 輪結束

- **刪掉沒人用的 8 個特效配方與文字 `fx.rest`**（使用者決定）：`phantom`、`empower`、`campfire.rest`、`skill.strike.arc／rect／circle／small／cold`；`fx_recipes.js` 因此不再用 `buff_fx.js` 的三個函式（拿掉那行 import）。`tests/event_consumers.test.mjs` 的 `UNUSED_RECIPES` 拿掉。特效解析快照用 `node tests/fx_snapshot.mjs --write` 重寫，差異**只有**這 9 筆 `recipe:EVENT_FX/…` 刪除（`empower` 兩筆）＋計數那一行（其他配方表 478 → 469）。第 2 輪對照頁的 `demos/fx_compare/flat.json` 拿掉指向 `skill.strike.circle` 的那一筆。
- **子模組的預設查表**：`src/render/curse_fx.js` 的 3 個純轉發分支（`curse.zap`、`lucid.lifeline`、`lucid.whispersAnger`）刪掉，`default` 改成同名配方就播。開工前確認：沒有分支的 `curse.*`／`lucid.*`（`curse.anchorDrop`、`lucid.scales`、`lucid.whispers`）都沒有同名配方，所以不會有之前不播的開始播。畫面回饋快照一樣；拿掉 `default` 那一行，快照只抓到 `lucid.whispersAnger`（另外兩個本來就不播，見清單「畫面」）。`tests/event_fx.test.mjs`：新增子模組預設查表的測試；「不能有純轉發分支」擴大到 `event_fx.js`、`curse_fx.js`、`miniboss_fx.js`。`tests/event_consumers.test.mjs` 的「配方鍵有人用」認得 `curse_fx.js` 的預設查表。
- **指南**：`docs/CONTENT_RULES.md` 新一節「新增一個事件」（先找現成的事件、三步、`gold.gain` 的完整範例、事件到消費者手上的樣子、漏了哪一步哪個測試會紅）；`docs/BATCH_GUIDE.md`（完成條件裡一條，範例：房間道具的新事件）、`docs/ZONE_PACK_GUIDE.md`（敵人與首領裡一條，範例：首領砸地的新事件）各自指回去。
- **三種違規的紅燈**（都看過，改回全綠）：
  1. 另外發明名稱：把 `common_skills.js` 的 `"bomb.throw"` 改成 `"bomb.lob"` → `event_catalog` 兩條紅（指出檔案:行）、`buff_fx` 在執行時被擋（「不在事件目錄裡：到 src/sim/event_catalog.js 登記…」）。
  2. 消費者引用不存在的名稱：`hud.js` 的 `essence.proc` 改成 `essence.prock` → `event_consumers` 紅（`src/ui/hud.js:50`）；音效表多一列 `pip.typo` → 紅。
  3. 新寫純轉發分支：`event_fx.js` 加 `case "gold.gain": run("gold.gain", ev, world); break;` → `event_fx` 兩條紅；`curse_fx.js` 加回 `curse.zap` 的純轉發 → 紅（指到 `curse_fx.js`）。
- **盤點重跑**：`docs/arch/R3_EVENT_INVENTORY.md`（整套測試 1392 過；發出過 194 個、沒發出過 18 個，跟 #22 一樣）；工具裡給 #23／#24 的過期字樣改掉。`node tools/audio/event_sites.mjs` 重跑（沒有動到模擬，結果不變）。
- **用語**：根目錄新增 `GLOSSARY.md`（事件、事件目錄、消費者、共通欄位、子種類、算出來的名稱、刻意安靜、預設查表、純轉發分支、快照）。
- **程式審查**：見下一小節。

### 整輪的程式審查（#27，2026-12-08）

獨立審查（起點 `4cb4fd8`，含 #27 還沒 commit 的改動）：**沒有真的 bug**；畫面分派改動前後逐一比過（沒有事件開始播或播兩次）、掛點只讀、快照只少那 9 筆。點出來的五項（都是低）與處理：

| # | 問題 | 處理 |
|---|---|---|
| 1 | `curse.zap`、`lucid.lifeline` 的配方本來就不播（`actor: "required"`、事件沒實體），所以畫面回饋快照抓不到刪掉它們分支的改動；順便發現同樣原因不播的還有幾份 | 這兩個靠 `tests/event_fx.test.mjs` 的子模組預設查表測試守；「從來不播」逐一查過，完整名單加進給使用者的清單 |
| 2 | 「EVENT_FX 每個鍵都有人用」把畫面／介面裡任何字串字面都算「有人用」（例：`hud.js` 的 HTML 裡有 `"shield"`），太寬 | 記下，沒改：收緊要分辨「配方鍵的字面」和其他字串，現在 149 個鍵都真的有人用，等誤判真的發生再改 |
| 3 | 靜態掃描 `scanEmitSites` 只認第一個參數是 `[\w.]+` 的 `emit(`，`emit(worldOf(e), "新名稱", …)` 兩條靜態檢查都看不到 | **修了**：第一個參數允許一層函式呼叫（`tools/event_scan.mjs`）；數字不變（704 處、193 個名稱、6 處算出來的）。紅燈看過：在 `geometry.js` 加 `emit(worldOf(e), "zz.redLight", …)` → `event_catalog` 紅、指到檔案:行 |
| 4 | `tests/run_all.mjs` 每個測試開始時清掉目錄檢查的問題清單，只在測試本身通過時才報：測試檔載入時發出的事件、或已經因為別的原因失敗的測試裡的問題會被吞掉 | 記下，沒改：後者那個測試本來就紅；前者現在沒有（沒有測試檔在載入時發事件） |
| 5 | 擋純轉發分支的正規表示式只認單一 case 的寫法 | **修了**：多認「一或多個 case 疊在一起 → `run(ev.kind, ev, world)`」。紅燈看過：`case "gold.gain": case "exp.gain": run(ev.kind, …)` → 紅 |
| — | 指南說「發出它的測試會失敗」：沒有測試跑到那一行時，其實是 `event_catalog.test.mjs` 掃原始碼抓到 | **修了**：批次指南、區域包指南的那句補上 |

## 會出事的地方

- **凍結基準**：`emit` 是每個事件都會經過的地方。掛點裡不能做任何會影響模擬的事（不能用模擬的亂數、不能改 `world`、不能丟例外到模擬裡——檢查失敗要記下來、由測試執行器在測試結束時報，還是直接丟例外讓那個測試失敗，#23 決定；丟例外的話要確定不會讓一個測試的失敗變成半個世界的狀態留給下一個測試）。
- **掛點要掛得到每個測試檔**：`tests/run_all.mjs` 是在同一個行程裡 `import` 每個測試檔（2026-12-08 看過），所以模組層級的掛點掛一次就全部生效。#23 動手前再確認一次；有測試自己另開行程（`child_process`、Worker）的話，那裡不會被檢查到，要另外處理或記下來。
- **#26 的證明可能是空的**：「三份快照一樣」只有在那 25 個事件**真的經過 `event_fx.js` 的分派**並被記進快照時才算數。它們多半是一局流程或撿東西的事件（`exp.gain`、`gold.gain`、`orb.*`、`rmm.stardust`、`hero.bossHeal`…），施放記憶與敵人預覽那兩段不會發出；`fx_snapshot.mjs` 的「其他配方表」那段也可能是直接解析配方、沒有經過分派。所以 #22 做快照時，要確定這 25 個名稱每個都有一筆事件（人造的也可以）經過真的分派；#26 刪 case 之前逐個確認它在快照裡。
- **效能**：整套測試約 50 秒、會發出很多事件（光特效快照就約 10 萬筆）。檢查函式要便宜（查表＋數欄位），掛上之後量一次 `npm test` 的時間寫進票的留言。
- **「有時有」的欄位太多**：如果觀察出來大部分欄位都是「有時有」，目錄就沒有約束力。#24 要看：哪些事件其實是好幾種形狀共用一個名稱（例：`essence.proc` 77 處各帶各的、`cast` 43 處），這種照實寫、並記進「發現了但沒改」。
- **多人**：`heroId` 只在多人自動加；`tests/multi_*.test.mjs`、`tests/coop_*.test.mjs`、`tests/net_*.test.mjs` 會經過這條路。客端的事件是序列化傳過來的（`src/net/snapshot.js`），不會經過 `emit`——客端收到的事件不受執行時檢查涵蓋，這是已知的洞，記下來就好。
- **預演沙盒**：`src/net/predict_sandbox.js` 建的沙盒世界也會呼叫 `emit`（真正的技能處理器），掛點對它一樣生效。
- **`event_fx.js` 預設查表（#26）**：`default` 現在是「前綴 → 子模組」。加「同名配方就播」時順序要想清楚：`mirage.`／`miniboss.`／`curse.`／`lucid.` 的事件有些在 `EVENT_FX`／`MIRAGE_FX` 也有同名鍵，不能變成播兩次。三份快照會抓到。
- **刪 case 之前**：`campfire.rest`、`skill.strike` 在 `EVENT_FX` 有配方、音效表有列，看起來是舊功能留下的。確認 `src/` 與 `tests/` 都沒有發出處（含 `dev_tools.js`、教學）再刪。

## 要給使用者的「發現了但沒改」清單（#27 整理好，2026-12-08）

> 使用者 2026-12-08：聲音與「從來沒播過的特效」兩件都**先記著**——搬到 `docs/PLAN.md`「先記著、等使用者決定的」（以後以那裡為準）。

**聲音**
- 19 個事件沒有聲音（音效表標「刻意安靜」，理由「之前沒有聲音，這一輪不改」）：房間道具互動 17 個（`rmm.use`、`rmm.open`、`rmm.chaos`、`rmm.pot`、`rmm.stash`、`rmm.gold`、`rmm.dust`、`rmm.hatredChoose`、`rmm.identity`、`rmm.strayMemory`、`rmm.disintegrate`、`rmm.artifact`、`rmm.ascend`、`rmm.destinyReroll`、`rmm.mawUpgrade`、`rmm.devoured`、`lucid.marsh`）＋詛咒扣金幣／夢塵 2 個（`rmm.goldLoss`、`rmm.dustLoss`）。**使用者 2026-12-08：之後可能補音效。**

**畫面**
- （#27，程式審查發現、逐一查過）**7 份特效配方（或其中一層）從來沒播過**：配方寫了 `actor: "required"`（要用事件的實體的精靈當身體，沒有就整個不播，`src/render/fx_player.js:212`），可是事件只帶位置、沒帶 `entityId`／`targetId`（多人自動加的 `heroId` 播放器也不看）。整份不播：`curse.anchorSnap`（心錨扯回）、`curse.seal`（技能被封；`curse.silence` 也用它）、`curse.sleepwalk`（夢遊）、`curse.zap`（電擊）、`lucid.lifeline`（假救命索）、`rmm.curse` 的第一層（憎恨祭壇選了帶詛咒的那一項）；只少一層：`rmm.stoneBroken`（打碎夢魘之石，碎裂那一層）。浮字、震動、光照照常。修法二選一：發出處多帶英雄的 id（會改事件），或配方的 `actor` 改成 `"hero"`／拿掉（會改畫面）。兩種都會讓玩家第一次看到這些特效，所以這一輪沒動，等使用者決定。
- （#25／#27）沒人用的特效配方 8 個與文字 `fx.rest`：使用者決定刪，#27 刪了（見下面「#27 做完之後」）。

**欄位照實寫、沒有改發出處的（#24）**
- `shield` 有兩種形狀：一般是 `targetId amount`（誰得到多少護盾），風桅群島的首領（`zone_sky_boss.js`、`zone_sky_boss_hard.js`）發 `x y`。所以這四個欄位都是「有時有」。
- `hit` 有兩處沒帶 `targetType`（`essences_epic_legendary_kit.js` 的精華代價與自傷），其他發出處都帶。
- 升級類祭壇的 4 個事件（`rmm.ascend`、`rmm.destinyReroll`、`rmm.mawUpgrade`、`rmm.devoured`）因為整包展開結果，多帶了沒用的 `ok`、`event`（`event` 跟事件名稱一樣）。
- 房間道具互動的 13 個事件不管是哪一種，都帶同樣 12 個欄位（用不到的是 0 或 null）。
- `skill.fx` 有 32 個「有時有」的欄位（看 `phase` 決定），`essence.proc` 只有 `subKind x y` 一定有、`door.seal`／`door.open` 沒有一定有的欄位：同一個名稱好幾種形狀，目錄約束力弱。

**測試沒涵蓋的**
- 整套測試沒發出過的 18 個（`tests/run_all.mjs` 跑完會列；`docs/arch/R3_EVENT_INVENTORY.md` 最後一節）：`anitya.pray`、`boss.partnerDown`、`cat.pet`、`gold.spend`、`smallSoul.gain`、`smallSoul.hit`、`wall.slam`，以及 11 個算出來的（`rmm.devoured`、`rmm.dust`、`rmm.dustLoss`、`rmm.gold`、`rmm.goldLoss`、`rmm.hatredChoose`、`rmm.identity`、`rmm.open`、`rmm.stash`、`rmm.strayMemory`、`rmm.use`）。它們的名稱與字面欄位有靜態檢查，但沒有執行時檢查。
- 已知的洞（這一輪不補）：多人客端收到的事件是序列化傳過來的，不經過 `emit`，不受執行時檢查；畫面回饋快照不含鏡頭導演、隊友回饋、HUD；聲音快照不含首領招式每幀看 `e.action` 的聲音與介面音。

**沒做的選項**
- 子模組的預設查表：`curse_fx.js` 收了（#27）；`miniboss_fx.js` 每個分支都有多做事（拋物線、計時、外框），沒有純轉發；`mirage_fx.js` 用自己的配方表 `MIRAGE_FX`（鍵不是事件名稱），不適用。
