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
