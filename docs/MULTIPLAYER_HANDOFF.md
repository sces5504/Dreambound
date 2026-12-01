# 多人遊戲開工指引（給下一個接手做多人框架的 AI）

日期：2026-11-30。寫給「要把多人合作做進 Dreambound」的 AI。開工前先讀 CLAUDE.md、docs/PROGRESS.md 最上面、docs/GAME_AUDIT.md 第 5 節。
連線方式（傳輸／架設）**由使用者決定**，本文最後一節是給使用者的比較與推薦；使用者選定前，先做跟傳輸無關的第 1–3 階段。

---

## 0. 鐵則

1. **單人遊戲行為完全不變**：每一階段結束都要 `npm test` 全過，而且**不重生回放基準**（`tests/goldens/`）。回放一致＝單人沒被改到。真的必須改單人行為時，先問使用者。
2. 模擬（`src/sim`、`src/run`、`src/content`）維持可決定：禁止 `Math.random`、`Date.now`、`performance.now`；用 `src/sim/rng.js`。
3. 遵守 CLAUDE.md 的檔案規則（一檔一事、檔頭說明、玩家文字在 locale、改完更新 PROGRESS 與檔案地圖）。
4. 規格是準：合作模式的數值與規則照規格包（下面列出處），規格沒寫的標「假設」。

## 1. 現況（對多人有利的）

- 模擬是**固定 60Hz、種子亂數、可重播**：同樣的初始狀態＋同樣的每 tick 命令＝同樣的結果（tests/replay.test.mjs 驗證）。
- 命令已經有編碼：`src/run/commands.js`（encodeCommand／decodeCommand）。一個 tick 的輸入＝{mx,my,ax,ay,attack,q,w,e,r,dodge,interact,dismantle}。
- 流程驅動與畫面分離：`src/run/session.js` 在瀏覽器與測試共用；畫面（`src/render`、`src/ui`）只讀 world。可以在 Node 無頭跑整局（tests、tools/balance.mjs、bot）。
- 存檔是 JSON（`src/run/save.js`，有版本與遷移）。
- 大廳已經有「多人」入口的空位（src/ui 大廳畫面，M1；按鈕先停用）。

## 2. 擋路的地方（docs/GAME_AUDIT.md P1–P5）

| # | 問題 | 位置 |
|---|---|---|
| P1 | 模擬只有一個英雄：`world.hero` 在 sim 約 275 處／60 檔；敵人 AI 直接追 `world.hero`（`src/sim/enemies/common.js` angleToHero 等） | `src/sim/**` |
| P2 | 一局的狀態是單人的：`run.equipment`、`run.hp`、`run.level`、`run.held`、`run.gold`／`dust` 只有一份；`heroSetupOf(run)` 只建一個英雄 | `src/run/run.js` |
| P3 | `stepWorld(world, command)` 只吃一個命令；hitstop、慢動作、過場鎖英雄都是整個 world；任一英雄死＝房間結束（`world.flags.heroDead`） | `src/sim/world.js`、`src/sim/cutscene.js` |
| P4 | session／UI 綁一個人：F 互動、撿取、祭壇、編輯面板都讀 `w.hero`；`EDIT_CONTEXT` 是模組層級的全域可變物件 | `src/run/session.js`、`src/run/room_props.js` |
| P5 | `world.events` 要每 tick 取走（伺服器端每 tick `drainEvents`；已有上限保護，見 world.js emit） | `src/sim/world.js` |

## 3. 建議的階段

### 第 1 階段：多英雄抽象（不改單人行為）
- `world.heroes = [hero]`，保留 `world.hero` 當「第一位英雄」的別名（getter），讓舊程式照跑。
- 加共用函式：`nearestHero(world, x, y)`、`targetHeroOf(enemy)`（敵人目前追誰；規格的仇恨／目標選擇看 `behavior/csharp/Monster*.cs`、`MonsterAI*.cs`）、`heroesOf(world)`。
- 逐檔把「敵人追英雄」「範圍判定只打英雄」「對英雄的光環」改成走 heroes。用 grep 清單分批改，每批跑全部測試＋回放（必須完全一致）。
- `stepWorld(world, command)` 改成也接受 `{ [playerId]: command }`；單一命令＝第一位玩家。
- 英雄身上有 `playerId`、隊伍標記；召喚物記擁有者。

### 第 2 階段：玩家狀態拆分
- `run.players = [{ id, heroId, equipment, hp, level, exp, held, stars, chaos, … }]`；舊欄位（`run.equipment` 等）改成指向 `players[0]` 的相容 getter 或一次性遷移（存檔版本 +1，寫遷移）。
- 共用的：地圖、獵人、祭壇佇列、區域／週目、房間道具、地上物品。**每人的**：配裝、生命、等級、手上物品、星座、混沌屬性、熟練度。
- 金幣／夢塵：規格是**撿到時平分給所有玩家**（`Pickup_BaseGoldOrb.cs:67`、`Pickup_DreamDust.cs:61`）；礦石的量先 ×人數再平分（＝每人拿全額）。
- 互動與編輯 op 都帶 `playerId`（session.edit(op) → op.playerId）；`EDIT_CONTEXT` 改成每位玩家一份。

### 第 3 階段：合作規則（規格）
- 合作難度係數 F＝存活人數＋0.55×倒地人數−1，最小 0（`GameManager.cs:1238` GetMultiplayerDifficultyFactor；`reduceWhenDead:false` 時倒地算全員）。
- 每 F 的加成（`catalogs/settings_and_pools.json`，DewGameplayExperienceSettings）：怪物生命 +35%／力量 +11%；小頭目 +120%／+14%；首領 +85%／+11%；刷怪人口 ×1.55；波數 ×1.125；全域／區段人口上限 ×1.35；經驗 ×1.5；刷怪延遲 Clamp(1−0.3F, 0.5, 1)。
- 獎勵：一般祭壇每位符合條件的英雄各一件（`portable/ROOM_MODIFIERS_AND_REWARDS.md`）；混沌祭壇每人各自洗選項；首領之魂每人用一次、金幣夢塵每人各一份（`portable/BOSS_SOUL.md`、`Shrine_BossSoul.cs` _usedPlayerIds）。
- 倒地與復活（`portable/HERO_KNOCKOUT.md`）：倒地不是死亡；復活倍率 1.0、復活後無敵 4 秒；首領死後倒地者每 0.25 秒一個以 40% 生命復活；換區回滿；遺魂祭壇可復活；**全員倒地 4 秒後**才結算。
- 過場／hitstop：hitstop 改成只在顯示層或只影響相關玩家；過場鎖全隊（規格是全隊看同一段過場）；鏡頭拉走無敵（src/sim/cutscene.js cameraCue）對每位英雄各自計算（看各自畫面）。

### 第 4 階段：連線（等使用者選定方式）
- 不管選哪種，都把「權威模擬」包成一個介面：`createAuthority({ content, seed, players })` → `step(commandsByPlayer)`、`snapshot()`、`events()`。單人＝本機權威；多人＝伺服器或房主權威。
- 協定（建議）：客戶端每 tick 送自己的命令（帶 tick 編號）；權威端每 2–3 tick 送狀態快照（只送會動的實體）＋這段時間的事件；客戶端自己英雄做預測＋校正，其他實體做插值。
- 編輯配裝、撿取、祭壇、選路都是「指令」送到權威端，回傳提交結果（沿用 session 的「一次提交、以 uid 冪等」規則）。
- 大廳（M1）的多人區：建立房間／加入房間（房間碼）、準備、房主開始。斷線重連：權威端保留玩家槽 N 秒。
- 存檔：多人局的續玩存在權威端（伺服器或房主），規格續玩要求已清房（S17，已照做）。

### 第 5 階段：測試
- 無頭雙人：兩個機器人（src/bot/autopilot.js 改成指定 playerId）跑整局，驗證不當機、經濟平分、倒地復活、全滅結算。
- 確定性：同樣的多人命令序列重播兩次結果一致。
- 網路：模擬延遲 50–150ms、丟包，客戶端校正不抖動。
- 單人回放：每次都要過（鐵則 1）。

## 4. 規格出處速查
- 合作數值：`catalogs/settings_and_pools.json`（monsterBonus…PerPlayer、…MultiplierPerPlayer）、`behavior/csharp/DewGameplayExperienceSettings.cs`、`GameManager.cs:1086-1240`。
- 倒地／復活：`portable/HERO_KNOCKOUT.md`。
- 每人獎勵：`portable/ROOM_MODIFIERS_AND_REWARDS.md`、`portable/BOSS_SOUL.md`、`portable/CHAOS_REWARDS.md`。
- 大廳：`portable/CONTROL_AND_LOBBY.md`。
- 遊戲內現況與決策：docs/PROGRESS.md、docs/GAME_AUDIT.md、docs/spec/LOOPS.md。

---

## 5. 給使用者：連線方式比較與推薦

這款遊戲的特性：瀏覽器、JavaScript、2–4 人合作（不是對戰，作弊不是重點）、即時動作（延遲敏感）、模擬可在 Node 無頭跑。

| 方案 | 費用 | 優點 | 缺點 |
|---|---|---|---|
| **A. 自架權威伺服器**：Node.js＋WebSocket，伺服器跑同一份模擬，放在便宜 VPS 或小型雲主機（東京／新加坡機房） | 每月約 4–7 美元一台（價格以各家官網為準） | 一份程式碼（伺服器直接跑 `src/sim`）；所有人連得上（不受 NAT 影響）；房主離開不會斷局；存檔在伺服器；之後要加防作弊、配對、排行榜都好加 | 要付一點錢、要維運一台主機；延遲＝到機房的來回（台灣到東京約 30–60ms，合作遊戲夠用）；同時開的房間多時要加機器 |
| **B. 房主權威＋WebRTC 點對點**：建房的玩家瀏覽器跑模擬，其他人用 WebRTC 資料通道連進來；只需要一個很小的「信令」服務（可放 Cloudflare Workers 之類的免費額度） | 幾乎免費 | 幾乎零成本；房主自己零延遲；不用管遊戲伺服器 | 部分網路（對稱型 NAT、公司／校園網）連不上，要 TURN 轉送伺服器（轉送流量會收費或免費額度有限）；房主斷線＝整局結束；房主電腦太慢會拖到全隊；除錯比 A 難 |
| **C. 確定性鎖步（lockstep）**：每個人跑完整模擬，只交換輸入 | 最省頻寬（A 或 B 的傳輸都可以） | 頻寬極小；本作模擬已經可決定 | 不同瀏覽器的 `Math.sin`／`Math.pow` 等浮點結果不保證一模一樣，跨瀏覽器會「分歧」；最慢的人拖全隊；動作遊戲要加輸入延遲或回滾，複雜度最高 |
| **D. 現成多人服務**（Photon、Colyseus Cloud、Nakama 自架、PlayFab 等） | 免費額度通常限同時在線人數，超過按量收費 | 配對、房間、重連現成 | 多半要照它的架構寫；資料與費用綁在對方；本作已有自己的模擬與權威設計，用不到太多功能 |

**推薦：A（自架權威伺服器）**，理由：
1. 本作模擬本來就能在 Node 無頭跑，伺服器幾乎不用另寫遊戲邏輯，程式碼最少、最好維護。
2. 不受 NAT 影響，每個人都連得上；房主離開不會斷局；不用擔心跨瀏覽器浮點分歧（只有伺服器算權威結果）。
3. 成本很低（一台小主機），開發時直接在自己電腦跑 `node server.mjs` 就能測，正式上線再部署到東京或新加坡機房。

**想先零成本試玩**：可以先做 B（房主權威＋WebRTC），但把權威模擬包成第 4 階段說的同一個介面，之後換成 A 只要換傳輸層。實際價格與免費額度常變動，部署前請以各家官網為準。

---

## 6. 開工討論紀錄（2026-12-01，與使用者逐題確認；只有紀錄，還沒開始實作）

> 這一節**取代**上面與它衝突的內容：第 3 節「hitstop 改成只在顯示層」、第 5 節的推薦方案 A。
> 規格：多人補充包（`game_spec_pack 3`）已經合併在 `game_spec_pack/` 裡（`portable/COOP_*.md`、`CLAUDE_COOP_HANDOFF.md`），兩邊檔案相同，不用再合併。
> 開工基準：`main` e4ec88e，`npm test` 807 通過、0 失敗。分支用 `mp/framework`。避開 `src/audio/**`、`assets/audio/**`（Codex 的音效工作樹）。

### 6.1 交接文件帶來的既定方向
GitHub Pages 靜態網站；2–4 位朋友合作、不防作弊；房主跑權威模擬；房主離開＝這次連線結束、不換房主；保留過房存檔可重新組隊續玩；非房主掉線可重連。

### 6.2 第一輪（使用者已回答）
| # | 題目 | 決定 |
|---|---|---|
| Q1 | 規格的 `web_decision` | **全部照規格**（Esc 不暫停、全隊同意才暫停；過房 6 秒提案任何人可取消；掉線英雄留場會挨打、座位 60 秒；丟出的物品預設可分享、祭壇一次啟動每人一件、商店每人一份；中途不加人、沒有按住救人）。實測後再個別調整。 |
| Q2 | 打擊停頓 | 照規格：全隊共用同一個時鐘。**見切**：規格沒有這個機制（查過 behavior/csharp、portable：只有選單慢動作與特效停格）→ 使用者指示刪除（範圍見 6.4 R2）。 |
| Q3 | 信令與穿透 | 使用者：**朋友有人用校園／公司網路／手機熱點；任何網路都要能玩；玩家只要開網頁輸入房間碼，不做任何設定。** → 方案見 6.4 R1。 |
| Q4 | GitHub repo | 先不建。本機兩個分頁做通後，由使用者決定 repo 名稱、公開／私人、何時上線；上線要使用者明確同意。 |
| Q5 | 單人基準 | 第 0 步：用開工版本錄更廣的逐 tick 基準（更多角色、區域、靈薄獄、清醒夢、詛咒），之後每階段比對；多人工作全程不跑 `npm run goldens`。 |
| Q6 | 里程碑順序 | (b)：多英雄＋玩家狀態拆完就做最小連線版本（兩個分頁同一間戰鬥房），再補規則。使用者：自己規劃、記錄好。 |
| Q7 | 大廳權限 | 房主：難度、清醒夢、靈薄獄。每人：角色、起始配裝、既視感、自己電腦上的星座。可同角色。每人輸入暱稱；瀏覽器記一個隨機身分（重連、續玩認人）。 |
| Q8 | 聊天 | 做：按 T 開啟，類似 Minecraft（不難做的前提下）。 |
| Q9 | 驗收分工 | Claude：無頭 2–4 人機器人＋同機兩分頁。使用者與朋友：真實多裝置，至少兩次（最小連線版本、全部規則完成）。 |
| Q10 | 同步 | 客端是「觀看端」（房間狀態帶函式、不能還原）。房主送狀態（約 20–30Hz）＋可靠事件；其他實體客端平滑。**使用者追加（同日，請教 Codex 後）：要做部分客端預測（移動、轉向、瞄準、技能／攻擊動畫、閃避、音效），讓客端玩起來流暢；另外考慮差量同步（delta）。** → 取代原本「先不做預測」，細節見 6.4 R6、R7。 |
| Q11 | 房主背景分頁 | 多人房主改用背景計時器驅動模擬＋提示；單人不變。查證結果見 6.5。 |
| Q12 | 過房提案 | 在出口按 F 的人自己開地圖選節點（戰鬥不暫停）→ 全隊看到「即將前往某節點」6 秒倒數，可準備或取消。 |
| Q13 | 手上有物品過房 | 多人照規格：等待並點名；單人維持自動丟下。 |
| Q14 | 分解 | 兩種模式都維持「按住 G」；多人由房主檢查領取權；不做規格的連點進度。 |
| Q15 | 首領後回血 | 兩個都做：倒地者先照規格 40% 救起（每 0.25 秒一位），3 秒時療癒之花全員補滿。 |
| Q16 | 版本切法 | **第一版**：多英雄、玩家狀態拆分、敵人選目標、人數係數 F、倒地與復活（含新做遺魂祭壇）、祭壇每人一件、商店每人一份、金幣經驗平分、地上物品領取權、過房提案、大廳、聊天、重連、過房存檔與續玩。**第二版**：互贈金幣夢塵、「丟出不分享」開關、全隊暫停投票、多人限定詛咒（暗慾、間歇爆裂）、虛命繩倒地部分、靈薄獄多人規則、178 項記憶／精華逐項對照。第一版的記憶／精華先套共通規則（效果只給施放者、不寫死房主）。 |

### 6.3 開工前查到的現況（2026-12-01）
- 模擬寫死單一英雄：`world.hero`／`w.hero` 在 src/sim 288 處／65 檔（run 47、render 32、ui 4）；敵人選目標約 220 處直接引用，約一半經過 `src/sim/enemies/common.js` 的輔助函式。
- `world` 能 `JSON.stringify` 但**不能還原**：`schedule()` 計時器是閉包（279 處）、areas／projectiles／knock／英雄 hooks／action 都帶函式；`room.grid` 是 TypedArray、`room.flows` 是 Map。→ 客端只能當觀看端；沒有房間中途存檔（規格：房主程式關掉＝從進房檢查點重打）。
- 大小：整個 world 約 350–400 KB，其中 `room.grid` 約 320 KB（靜態，進房送一次）；會動的實體 8–28 KB；事件平均 0.35 個／tick（約 60 B），尖峰 18–24 個（約 3 KB）。
- 畫面：直接畫最新 tick（沒有插值）；特效、傷害數字、預警、屍體都由事件驅動（event_fx.js 約 133 種）→ 事件要可靠送達。實體有穩定 id（`world.nextId`）。
- 遊戲迴圈：main.js 用 rAF＋固定步長；分頁隱藏就停。命令欄位 `mx,my,ax,ay`（瞄準是世界座標）＋按鍵位元。離散操作：`session.edit(op)`、`chooseNode`、F／G 走命令位元。
- 單人假設的全域狀態：`EDIT_CONTEXT`（room_props.js:402）、session 上的 `shrineAt`、`exitConfirmUntil`、`deathTimer` 等、`world.loot`。
- 差距（大＝要新做一套）：祭壇（只有 used 布林）、地上物品（沒有擁有者／領取權）、過房（按 F 就走）、倒地復活（HP 0＝失敗，沒有遺魂）、敵人選目標；中：商店（已經是買了掉地上，改成每人一份）、金幣經驗（直接入帳）、區段開戰（只看單一英雄）、局外進度；小：暫停、打擊停頓（本來就全場共用）。
- 區段「第一人進入／全員到齊」：規格有資料（`portable/COMBAT_SECTIONS.md`、各區 `*_ROOM_ENCOUNTERS.md`；首領房＝全員到齊），本作的房間佈局還沒抽這個欄位 → 多人時補抽。
- 單人本來就缺、**不要混進多人提交**：暮顎戰後獎勵祭壇（只設旗標沒有後續）、淨化祭壇、見切慢動作（沒有觸發點）。
- 金幣：規格 `Pickup_BaseGoldOrb.cs` 是 `amount ÷ 玩家數` 後每人各自乘個人倍率再隨機取整（平分，不是每人全額）。

### 6.4 第二輪（使用者已回答，2026-12-01）
| # | 決定 |
|---|---|
| R1 | **先做 WebRTC 就好**；使用者：「只要手機網路跟家裡的固網都能連就好」（不再要求校園／公司網路）。→ 不做 WebSocket 轉送房間（下面 R1 的建議沒有採用，留作日後連不上時的備案）。信令服務與 TURN 的選法在第三輪確認（6.6）。 |
| R2 | 見切**全部刪掉**（慢動作管線、浮字、特效、結算「完美迴避」、文字）；單獨一次提交、破例重生一次回放基準（先驗證房間順序、命中總量、亂數狀態、tick 數不變）；`src/audio/sfx.js` 那一行不動，寫進 docs/AUDIO_REQUESTS.md。規格補充包裡提到「見切」的共享時鐘條文與驗收案例＝不適用。 |
| R3 | 房主背景分頁：背景計時器驅動＋網頁鎖＋提示房主用獨立視窗；客端顯示「房主暫停中」；最小連線版本完成時在使用者的 Mac 實測隱藏／被蓋住時的更新率並回報。 |
| R4 | 過場略過：每人一票，顯示「略過 n/N」，全員都按才略過。 |
| R5 | 小預設全收：房間碼 6 碼英數＋邀請連結；聊天 T 開、Enter 送、Esc 取消、訊息淡出、加入／掉線／重連也顯示；測試控制台多人時只有房主能用；版本不同不能進房；隊友暱稱、角落生命條、畫面外箭頭；多人存檔只在房主瀏覽器、一個存檔位、不做匯出；重新整理後 60 秒內提示重新加入。**使用者強調：房主開多人房時，原本的單人存檔要留著，兩個分開**（多人用自己的存檔 key，不碰 `dreambound.continue`）。 |
| R6 | 客端預測照三層做（見下）；**所有「之後才做」的項目都要寫進計劃**（docs/PLAN.md 多人章節的「延後清單」）。 |
| R7 | 差量同步照下面的設計；**使用者強調：不要讓遊玩出問題** → 要有保險：定期送完整一份、客端用序號檢查漏接（漏了就要求完整一份）、自動測試比對「客端由差量重建的狀態」與房主狀態逐 tick 相同。 |
| R8 | 閃避以房主收到的時間為準；真實測試後再決定要不要做延遲補償。 |

以下是第二輪提出時的原始建議（保留作背景）：
- **R1 連線後端**（會改動「WebRTC」這個既定方向）：建議用 Cloudflare Worker＋Durable Object 的 **WebSocket 轉送房間**當主要通道（任何能上 HTTPS 的網路都通、前端沒有密鑰），**WebRTC 直連當之後的加速**（同一條通道交換信令，只用 STUN）。傳輸做成可替換介面：本機兩分頁用 BroadcastChannel、正式用轉送、可升級直連。
- **R2 見切刪除**的範圍與「重生一次回放基準」的例外。
- **R3 房主背景分頁**的做法。
- **R4 過場略過**規則。
- **R5 小預設**（房間碼、邀請連結、聊天按鍵、控制台、版本不合、隊友介面、存檔位置）。
- **R6 客端預測的分層**（使用者要做）：建議第一版做 ①移動＋轉向＋瞄準（客端用同一份碰撞與移動速度先走，房主回報「已處理到第幾個輸入」，客端從權威位置重放未確認的輸入；小誤差平滑修正、大誤差（擊退、暈眩、傳送）直接對齊）②攻擊／技能的起手動畫與音效（按下就播，房主確認同一個 castId 後不重播；房主拒絕就取消）③標準閃避的位移。各角色特殊位移技能先不預測（等房主），之後逐個補。傷害、命中、冷卻、掉落一律只由房主決定。
- **R7 差量同步**（使用者提出）：建議「生成時送一次靜態資料（定義、招式、數值）＋每次只送有變的動態欄位（位置、方向、生命、動作、狀態）＋消失通知」；進房、重連送完整一份。轉送通道（WebSocket）本身可靠有序，可以直接對「上一份」做差量、不用確認機制。格式先用短鍵 JSON（好讀好除錯），量過不夠再換二進位。
- **R8 閃避判定以誰為準**：建議第一版以房主收到的時間為準（延遲高時可能「畫面上閃過了卻被打到」），真實測試後再決定要不要做延遲補償。

### 6.6 第三輪（使用者已回答，2026-12-01：S1 好——**要預留之後用轉送伺服器的空間**；S2 好；S3 好，開工）
> S1 的「預留」＝傳輸與信令都走可替換介面：ICE 伺服器清單（STUN／TURN）由一個設定函式提供（之後可改成向自架後端要短期憑證）；傳輸介面之後能加 WebSocket 轉送實作而不動遊戲邏輯。
- **S1 信令與 TURN**：建議先用公開信令服務（PeerJS 公開伺服器，要放它的函式庫進 src/vendor/）＋公開 STUN、不設 TURN；信令做成可替換模組。風險：手機網路多半是電信商的共用位址，「手機熱點對手機熱點」可能直連失敗；「一方是家用固網」通常可以。真實測試 #1 就測這幾種組合，連不上才加自架信令＋TURN（那時才需要 Cloudflare 帳號）。假設：「手機網路」指筆電接手機熱點（本作是鍵鼠遊戲，不是在手機上玩）。
- **S2 提交授權**：在 `mp/framework` 分支上每個階段結束自行提交（不 push）；見切刪除與基準重生是單獨一次提交。
- **S3 共識確認**：階段 M0–M7 與延後清單（docs/PLAN.md）是否就是要做的東西。

### 6.7 上線（2026-12-01 使用者決定）
- GitHub repo 名稱：**Dreambound**，**公開**（使用者 2026-12-01 選的）。已建好並部署：<https://github.com/sces5504/Dreambound>、網站 <https://sces5504.github.io/Dreambound/>（Pages 來源＝`mp/framework`）。推送這個分支就會重新部署。
- 使用者會先自己手動測試（同機兩分頁／同一個 Wi-Fi 兩台電腦），回報問題後再繼續做「第一版還沒照規格做完的」（docs/PLAN.md）。
- 上線前要檢查：Pages 的子路徑（index.html 用相對路徑，應該可以）、`src/vendor/peerjs/` 有跟著上去、需不需要 `.nojekyll`、`tests/` 要不要一起放（`?replay=` 會抓 tests/cases）。

### 6.5 網路查證摘要（2026-12-01 查官方頁面；部署前再確認一次）
- Cloudflare Durable Objects 在免費方案可用：每天 100,000 次請求、13,000 GB-s；**收進來的 WebSocket 訊息每 20 則算 1 次請求，送出去不計**；超過當天額度會失敗到 00:00 UTC（台灣 08:00）。付費方案每月 5 美元。<https://developers.cloudflare.com/durable-objects/platform/pricing/>、<https://developers.cloudflare.com/workers/platform/pricing/>、<https://developers.cloudflare.com/workers/platform/limits/>
- Cloudflare TURN：支援 443/tcp 與 TLS；每 GB 0.05 美元；免費額度兩個官方頁面寫法不一致（FAQ 寫 1,000 GB）。憑證要由 Worker 用密鑰產生。<https://developers.cloudflare.com/realtime/turn/>、<https://developers.cloudflare.com/realtime/turn/faq/>
- PeerJS 公開伺服器：只有信令；預設 TURN 只有歐美、3478 埠，擋 UDP 的網路用不了。Trystero 之類免後端的信令不提供 TURN。Supabase／Pusher／Ably 的免費額度撐不住本作的訊息量。
- **未查證**：轉送多出來的延遲（Durable Object 可能被放在東京，估計來回多 60–80 毫秒）；Worker 與 Durable Object 的每日額度是否共用。→ 第一次真實裝置測試時實際量。
- 背景分頁（Chrome／Edge／Firefox）：隱藏時 rAF 停、主執行緒計時器最多 1Hz；Chrome 隱藏 5 分鐘後更嚴，開著的 RTCDataChannel 或有聲音可豁免；Chrome 133+ 省電模式會凍結隱藏且無聲的高耗電分頁（持有 Web Lock、開著 RTCDataChannel 可豁免）。Worker 內的計時器沒有官方保證不被節流。**沒有保證 60Hz 的方法**；最可靠的是把遊戲放在獨立視窗且至少露出一部分。macOS 視窗被完全蓋住時的行為未查證。<https://developer.chrome.com/blog/timer-throttling-in-chrome-88>、<https://developer.chrome.com/blog/freezing-on-energy-saver>、<https://developer.chrome.com/docs/web-platform/page-lifecycle-api>
