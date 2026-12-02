# 遊戲稽核：缺漏、規格不符、不成熟處（2026-11-30）

唯讀稽核，沒有改任何程式。範圍依使用者要求，下列項目不列入：
- 沒有教學。
- 特殊／隱藏首領的觸發條件。
- 其他工作階段正在修的：回復球掉落、首領戰後回血、記憶等級冷卻與逐級成長、商人 6/8 格、星座上限與夢屑之星、終局首領片塊與聚式光彈、裂地震鏈追蹤、女武神被動震動、鏡頭拉回無敵、汲取之星花、護盾特效範圍、地圖走速與危險標示、Esc 選單排版、拖物品到地上。
- 使用者已接受的：`src/content/removed.js` 的刪除內容、`docs/FX_TIMING_AUDIT.md` 標「請手動確認」的特效項目。

嚴重度：**高**＝影響核心體驗或經濟、必修。**中**＝明顯錯誤或缺口。**低**＝小問題或打磨。
「未驗證」＝推測，還沒實際重現。

---

## 0. 怎麼查的、整體結果

### 測試
- `npm test`：686 通過、0 失敗（18.6 秒）。
- 稽核途中，另一個工作階段改到一半時，`createContent()` 曾短暫丟出 `enemy.trioath：參數 arena 必須是物件`。之後重跑已恢復正常。

### 無頭整局壓力測試
腳本放在 scratchpad：`fuzz.mjs`、`savefuzz.mjs`、`codex.mjs`、`holes.mjs`。
- **整局**：跑 160 局，共 6098 個房間。
  - 每局隨機角色（9 位）、隨機難度（含夢魘）。
  - 配裝隨機：Q/R 從角色候選、W/E 從常見池，記憶等級 1–9，每槽 0–3 顆精華、品質 10–410，身份也隨機。
  - 100 局開 god、60 局不開，用 `src/bot/autopilot.js` 從開局一路打到週目 2–3。
  - 結果：**0 例外、0 NaN（英雄與所有實體的座標、生命）**，同房實體數從沒超過 400。
- **存讀檔**：跑 30 局，在房間中途重新整理 120 次（新 session → `continueRun`）。0 失敗，節點正確，存檔最大 9.7 KB。
- **圖鑑**：
  - 158 個記憶照 `main.js makePreview` 的邏輯跑 900 tick：0 例外。
  - 60 隻敵人跑 `findEnemyMoves`：0 例外。
- **星座**：另跑 60 局，每局隨機給 40 顆星座（`newRun` 過濾後實際裝上 7–19 顆），共 1690 個房間：0 例外、0 NaN。
- **卡房**（約 75 次超時）逐類診斷，結論如下：
  - **首領「打不完」**：抽 6 間記錄生命時間線，首領都可被打、每分鐘穩定掉血，只是高週目的機器人輸出不夠。不是首領鎖住。
  - **伏擊／遙憶房停住**：召喚陣或夢魘之石在寂鐘原的另一座島上，要走傳送祭壇才到。`routeTarget` 找得到路，是機器人不追要傳送的目標，不是死房。
  - **第 134 局站在祭壇旁按 F 沒反應**：紛爭果把槽暫時換成裂界光，光束是持續動作（規格上限 3600 秒），動作中 F 不生效。機器人清房後沒有再按停止，真人按一次 E 就好（見 O8）。
  - **其餘**：追不到的回復球（另一個工作階段在修）、機器人站錯位置。
  - 由此拆出兩個真的遊戲問題：B1、B2。
- **注意：稽核期間程式一直有人在改**：
  - `run.js`／`session.js` 20:42 被改過，同一局在改動前後卡在不同房間。改動後重跑兩次＋同一程序連跑，結果一致，模擬本身是決定性的。
  - `combat.js`／`statuses.js` 20:56 有過「cameraProtected 未定義」的半成品狀態，之後重跑已正常。
  - 所以下面的行號與重現步驟以 2026-11-30 晚間的程式為準。

### 這次沒有逐項對照規格的部分（使用者決定開工多人前請留意）
- 各區刷怪池與波次數值（只確認了刷怪池載入正常；人口回合曲線見 S18）。
- 首領主要機制的數值（各區域包有自己的測試）。
- 星座數值（只做了不當機的壓力測試）。
- 幻膚數值、房間修飾器數值。
- 樞光庭結局與整局勝利流程：無頭機器人沒有打到過，只靠現有的 `oath_flow`、`pivotlight_rooms`、`loop` 測試覆蓋。

---

## 1. Bugs（可重現）

| # | 嚴重度 | 問題與重現 | 位置 | 一行修法 |
|---|---|---|---|---|
| B1 | 中 | **房間道具放在出口旁，出口的 F 幾乎按不到。** `session.js` 只在「附近 2.6 格內沒有任何互動目標」時才把 F 當離開，可是修飾器道具的擺位只避開祭壇，不避開出口。<br>重現：`fuzz.mjs` 第 3 局（種子 1003）room.spec_0164，崩解祭壇（可用 2 次）離出口 1.52 格。出口 1.8 格內的 40 個可走格只有 **7 格**能離開，其他格按 F 都會去用祭壇。<br>第 7 局 room.spec_0061，升級之井離出口 1.3 格，40 格只剩 6 格。<br>不是死鎖（找對位置、或把道具用完就能走），但沒有任何提示，玩家會以為出口壞了。 | `src/run/run.js:399-406`（spot：用矩形房比例擺位、不看出口、10 次都失敗仍回傳最後一點）；`src/run/session.js:322,329` | spot 避開 `exitAt`／入口 ≥ 4.5 格並改用可走格。或站在出口 1.8 格內時優先離開。 |
| B2 | 中 | **導航流場不知道有圓形障礙，敵人和英雄會卡在樹／石頭角上。** 原版房間的小洞（樹幹、石頭）在 `room_build.js` 變成圓形障礙並參與碰撞，但 BFS 流場（`room_path.js`）只看 `grid.walk`，把障礙半徑＋角色半徑範圍內的格子當可走。<br>統計（`holes.mjs`，只算 `hole: true`）：182 間原版房間有 **92 間**、共 **2419 格**流場可走、實際被擋（最嚴重 spec_0028 有 272 格）。<br>重現：`fuzz.mjs` 第 8 局 room.spec_0092，英雄卡在 (17.4,26.0)，石頭在 (17.25,25.25) r0.25，下一個路點在石頭旁 0.5 格。同一間房在別的局（157、savefuzz 29）也卡。<br>敵人用同一個 `nextWaypoint`，推測也會卡（未逐隻驗證）。 | `src/sim/room_build.js:111`；`src/sim/world.js:168-176`；`src/sim/room_path.js` | 把圓形障礙佔的格子（含角色半徑）標成不可走再建流場，或角色碰撞忽略 `hole: true` 的圓。 |
| B3 | 中 | **〔已修 2026-11-30：23 個記憶改成在傷害前 castComplete，見 PROGRESS／tests/cast_complete_order〕** **精華「迴響鉚」在「先造成傷害、才 castComplete」的記憶上永遠不觸發。** 它只收 `onCast` 之後的命中。<br>雙衡劍、凶擊（vile_strike）都在延遲回呼裡先 `strike` 再 `castComplete`，所以目標清單是空的：冷卻照樣重設，但沒有傷害。<br>子代理實跑確認以上兩個。另外約 16 個記憶疑似同樣問題（未驗證）。折光稜等在 onCast 開窗的精華可能也受影響（未驗證）。 | `src/sim/essences.js:85-116`；`src/sim/skills/common_skills.js:290`；`src/sim/batches/memories_epic_legendary_b.js:417` | 記憶在排程傷害前先 `castComplete`。或迴響鉚從施放開始就收命中。 |
| B4 | 中 | **結算的「通過房間」只算最後一區。** `roomsCleared = run.cleared.length - 1`，而 `cleared` 每次跨區都重設成 `[0]`（PROGRESS 有記，至今沒修）。 | `src/run/run.js:853`；`src/run/run.js:775` | 改用 `run.stats.rooms`，或另外累計已清房數。 |
| B5 | 中 | **熟練度的小頭目擊殺永遠是 0。** `r.stats.miniBossKills` 整個 src 沒有任何地方寫入，公式裡 ×1.5 的那一項等於沒有。 | `src/run/mastery.js:55` | 在 `killEntity` 的小頭目分支累計 `world.stats.miniBossKills`，`mergeStats` 帶回。 |
| B6 | 低 | **困難的「說明」與實際行為不同。** 選角畫面寫「首領會召喚、直線波…」（普通寫「首領只用普通招式」）。實際上週目改版後，困難每週目只有 1 區首領用困難招式池（夢魘 2 區）。 | `src/content/locale.js:322`；`src/run/loop.js` | 說明改成「每輪 1 區首領使用強化招式」。 |
| B7 | 低 | **伏擊修飾器的說明寫「生命 1500」，實際是 1500 × 區域生命倍率。** 第 2 局（區域索引 5）實測 24805。 | `src/content/batches/roommods_more.js:131`；`src/sim/batches/roommods_more.js:242` | 說明改用縮放後的數值，或註明「隨區域成長」。 |
| B8 | 低 | **圖鑑「地圖」分頁的商人房顯示原始鍵 `room.type.merchant`。** locale 只有 combat／rest／event／boss／shop，原版商人房的 type 是 `merchant`（31 間）。 | `src/ui/screen_codex.js:85,172,178`；`src/content/locale.js:297` | 補 `room.type.merchant`。 |
| B9 | 低 | **雙相者結局沒有文字。** `ui.results.ending.starlessPath`／`endingSub.starlessPath` 都不存在（目前只有 pureWhiteDream）。`flags.polarisAfterFight` 也沒有被 session 接手。屬隱藏首領戰後流程，現在走不到。 | `src/ui/screen_results.js:21`；`src/sim/batches/zone_special_polaris.js:254` | 接上戰後流程時一起補文字。 |
| B10 | 低 | **霧遁的隱身不會被普攻打破。** 規格 HUSK_R.md:19 說施放完成（≥0.05 秒）就結束；`AttackTrigger` 的普攻也算施放。遊戲只聽 `hooks.onCast`。子代理實跑：0.22 秒普攻後仍隱身。 | `src/sim/skills/hero_rivetshade.js:336` | 普攻開火的掛點也結束隱身（已隱身 ≥0.05 秒時）。 |

---

## 2. 規格不符（附規格出處）

規格根目錄：`sodrecomp/deliverables/game_spec_pack/`。

| # | 嚴重度 | 不符內容 | 規格 | 遊戲 | 一行修法 |
|---|---|---|---|---|---|
| S1 | **高** | **物品金幣價值（買、賣）公式錯。**（我自己讀過 `SkillTrigger.cs:1322`、`Gem.cs:1240` 和遊戲的 `itemValue` 確認）<br>規格記憶＝skillValue{115,150,190,225，角色專屬 160，獨特 225}×(1+0.175×(等級−1))×(1+0.15×區域索引)。<br>精華＝gemValue{85,110,145,200}×(1+0.01×品質)×(1+0.15×區域索引)。<br>買價再乘 goldCostMultiplier 和經濟倍率；賣價 ×0.7，有上限。<br>遊戲沒有等級項、沒有區域項。例：常見精華品質 100，規格 170、遊戲 106；傳說記憶規格 225、遊戲 345。 | `catalogs/settings_and_pools.json`（GSS-Default）；`SkillTrigger.cs:1302-1323`；`Gem.cs:1220-1243`；`GameManager.cs:1107-1131` | `src/run/run.js:491-498` | 照 GetGoldValue／GetBuyGold／GetSellGold 重寫 itemValue、sellValue。 |
| S2 | 中 | **角色專屬（character）與獨特（unique）記憶的拆解夢塵和價值倍率缺項**：角色專屬被當成 common（×0.75，規格 1.25），獨特退回 1.0（規格 2.0）。 | 同上 skillDismantleDreamDustMultiplier、skillValue | `src/run/run.js:491,672` | 兩張表補 character、unique。 |
| S3 | 中 | **首領之魂的金幣和夢塵**：規格是 Range(20+20x, 30+20x) 金幣、Range(30+15x, 40+15x) 夢塵再隨機取整。遊戲固定 30×(1+0.4z)、40×(1+0.5z)。專屬掉落的等級寫 1+z、品質寫死 100，規格要用 SelectSkillLevel／SelectGemQuality。 | `Shrine_BossSoul.cs:149-150` | `src/run/run.js:353` | 改成 Range 公式加隨機取整；專屬掉落用 loot_scaling。 |
| S4 | 中 | **祭壇佇列沒有幸運祭壇（Shrine_Luck）**：區域索引 ≥1 時，補佇列有 50% 多一格 Luck（可付金祈禱重抽，最多 3 次）。整個祭壇不存在。 | `portable/ROOM_MODIFIERS_AND_REWARDS.md`「戰鬥房核心獎勵」；`RoomRewards.cs:155-168`；luckShrineMinZoneIndex 1、luckShrineInPoolChance 0.5 | `src/run/run.js:237-240` | 補 Luck 抽樣並實作幸運祭壇。 |
| S5 | 中 | **擊殺金幣少了全域經濟倍率**（GetAdjustedGoldAmount_Income 的 1+0.15×區域索引），區域 1 起少約 15–45%。 | `GameManager.cs:1086-1104` | `src/sim/progression.js:56` | 多乘 (1+0.15×區域索引)。 |
| S6 | 中（夢魘治療為**高**） | **難度表缺欄位**：<br>• healRawMultiplier：夢魘受治療 ×0.55<br>• enemyAbilityHasteFlat：−10／0／10／25<br>• 夢魘小頭目／首領護甲 +25<br>• maxPopulationMultiplier：1／1／1.1／1.2<br>• scoreMultiplier<br>hp、power、移速、攻速等已有的欄位都對。 | `catalogs/settings_and_pools.json` DewDifficultySettings；`DewDifficultySettings.cs:70-129` | `src/run/difficulty.js:9-14` | 補欄位，接到治療、敵人急速、護甲、人口上限。 |
| S7 | 中 | **夢魘不能選**：選角只有 easy／normal／hard。規格大廳難度組是四種，規格包裡找不到夢魘的解鎖條件。也缺 locale `ui.difficulty.nightmare`。 | `assets/ui/by_type/UI_Lobby_DifficultyGroup.json` | `src/ui/screen_select.js:13` | 清單加 "nightmare"，補說明文字。 |
| S8 | 中 | **小頭目抵達擲骰沒有檢查主要修飾器**：規格在 isMain 修飾器房只累計、不擲骰。遊戲會在艱難戰鬥、伏擊等房另外加小頭目；被佔領的房也跳過不計數。規格的 `applyArrivalMiniboss` 已原樣移植，卻沒有被呼叫。 | `portable/room_assignment.js` applyArrivalMiniboss | `src/run/mapgen.js:93-97`；`src/run/worldgen/room_assignment.js:62-82` | 改呼叫 applyArrivalMiniboss。 |
| S9 | 中 | **獵人擴散用正規化座標選最近節點**：x、y 各自縮放會改變距離排序。森林種子 1–200 中有 82 個的 12 回合擴散結果不同。 | `portable/HUNTER_PROGRESSION.md`「回合推進」 | `src/run/mapgen.js:85` | 地圖存原始 topo.points，傳給 advanceHunter。 |
| S10 | 低 | 獵人擴散係數讀到「目的」節點（規格讀出發節點：AdvanceHunterTurn 早於 SetCurrentNodeIndex）。 | `ZoneManager.cs:1397,1424,449` | `src/run/mapgen.js:82` | 推進後才更新 currentIndex。 |
| S11 | 中 | **〔已修 2026-11-30：arcDeg 180、特效 custom/arc-sweep〕** **雙衡劍判定 120°，規格是半徑 5 的 180° 半圓**（DewCollider 11 點輪廓）。實跑：80° 外的敵人打不到。 | `portable/common_melee_guard.json`（skill.0011）；`COMMON_MELEE_GUARD.md:7` | `src/content/skills.js:123` | `arcDeg: 180` 或改用多邊形。 |
| S12 | 低 | 躍弧扣用魔法傷害。規格是 adFactor 0.2 → 推定為物理（光元素）。 | `DAMAGE_SYSTEM.md:24`；`Ai_Gem_R_Shock_Lightning.cs:46` | `src/sim/essences.js:293` | `type: "physical"`。 |
| S13 | 低 | 銅芒少了打到友方（召喚物）時的治療 0.18 AP。 | `AURENA_Q.md:19`；`Ai_Q_Reduction_Projectile.json` | `src/sim/batches/heroes_more_aurena.js:152` | 友方命中補治療。 |
| S14 | 低 | 商人刷新只換沒賣出的格子（規格整架重抽）。 | `PropEnt_Merchant_Jonas.cs:98-102` | `src/run/run.js` refreshShop（約 523 行） | 整架重新進貨。 |
| S15 | 低 | 全倒後 2 秒就結算，規格 ≥4 秒。 | `portable/RUN_PROGRESSION.md`「失敗與結局」 | `src/run/session.js:481` | 改 4 秒。 |
| S16 | 低 | 掉落池排除已裝備的記憶（規格沒有排除）。 | `LootManager.cs` SelectSkillAndLevel | `src/run/run.js:294` | 拿掉過濾，或標成「假設」。 |
| S17 | 低 | **續玩存檔時點**：<br>• 規格的途中存檔要求已清房；遊戲在未清的戰鬥房也會 commit 存檔（戰鬥中拆解、換配裝）。<br>• 讀檔重建英雄時冷卻、充能歸零；規格會還原。 | `portable/RUN_CONTINUATION.md` | `src/run/session.js` commit（約 233 行） | 未清房不寫續玩存檔，或記為假設。 |
| S18 | 中（未驗證） | **刷怪人口沒有回合曲線**：規格 monsterSpawnPopulationMultiplierByTurnIndex＝Clamp(0.5+0.08×回合, 0, 1)，前幾房人口只有一半；也沒有全域 4.5／區段 3.75 的人口閘門。要先確認區域表的 budget 有沒有預先乘過。 | `catalogs/settings_and_pools.json:2648` | `src/run/encounters.js:27-33` | 確認後在 budget 乘回合倍率。 |

### 抽查後符合規格的（不用改）
- **祭壇佇列**：首次 [技能,技能,無,無]、之後 [技能,精華,無,無]，「無」也消耗一格，佇列跨區保留；艱難戰鬥的高稀有度分支。
- **稀有度表**：一般／High 兩組。記憶等級與精華品質曲線和規格參考腳本比對 1001 點，差值 0。
- **拆解與升級**：拆解夢塵公式（common–legendary）；升級之井價格與 +50 品質。
- **獵人**：初始跳 2 回合、晉升、信用、出口排除、各難度擴散率。
- **小頭目與混沌祭壇**：小頭目機率曲線；混沌祭壇權重、獎勵池、3 選 1。
- **難度與區域縮放**：難度既有欄位；區域縮放（前後週目係數、割線外插）。
- **英雄**：九位角色的基礎屬性與成長；經驗曲線、30 級上限、擊殺經驗。
- **區域與熟練度**：區域 tier 與每輪路線；熟練度公式本身。
- **存檔內容**：亂數流、地圖、獵人、佇列、週目都有存；死亡清除續玩。
- **記憶／精華**（抽 28 項，23 項符合）：霜牙、星落、收割印、多重射、冰川錘、靜電釋放、狂爪、火芯裝填、霜穹、新星爆、星閃、死亡四重奏、潮滴、晨楔、雙牙、燼步雷、過載芯、贈禮花、無瑕面、拍輪、刃泉枝、淵冰核（數值與門檻都對）。抽查不含女武神、Nachia、綴頁、Vesper 的專屬技能。
- 沒有逐項對照的部分列在第 0 節最後。

---

## 3. 缺少的功能（規格有、遊戲沒有）

| # | 嚴重度 | 缺什麼 | 規格 | 備註／修法 |
|---|---|---|---|---|
| M1 | 中 | **大廳、解鎖、成就整套**：<br>• 94 項成就（每項 50 星塵）、星塵帳戶與來源<br>• 角色／技能／精華的解鎖狀態（掉落池依解鎖建池）<br>• 既視感（花星塵帶一件物品開局）<br>• 清醒夢（開局規則修飾器）<br>• 禁用清單 | `portable/ACHIEVEMENTS_AND_UNLOCKS.md`、`CONTROL_AND_LOBBY.md` | 使用者已指示「星座全開、沒有星塵」。是否要做解鎖與成就需要使用者決定。**2026-11-30 已做**：大廳（src/ui/screen_lobby.js，多人／教學空位）、既視感免費（src/run/dejavu.js）；解鎖、成就、星塵、禁用清單不做；清醒夢等使用者決定。 |
| M2 | 中 | **中途放棄（Conceded）結果**：遊戲只有勝、敗兩種。另外缺敗場、夢魘勝場、依結局分類的勝場、技能與精華逐項統計；戰鬥秒數用房間 tick 總和（規格只算 isInCombat）。 | `portable/RESULTS_AND_MASTERY.md` | `src/run/mastery.js` 補投降流程與統計欄位。 |
| M3 | 低 | **開新局不提醒會覆蓋續玩存檔**（規格要確認、預設取消）。 | `CONTROL_AND_LOBBY.md` | `src/ui/screen_title.js:26` 加確認框。 |
| M4 | 低 | **指定下一區的引牌**（5 枚 zone route tokens、nextZoneOverride）。 | `RUN_PROGRESSION.md`、`zone_route_tokens.json` | 商人貨架加引牌。 |
| M5 | 低 | **被獵人佔領的房**：規格是移除一個主要修飾器並加 Hunted 效果，商人撤離。遊戲是 +10%×等級、清空修飾器（已標假設、等使用者決定）。 | `HUNTER_PROGRESSION.md` | 等使用者決定。 |
| M6 | 低 | 原版房間的單向門、高度（坡、橋）、首領前廳、支線／教學房（ROOM_LAYOUTS 已記）。週目的黑貓、每週目神器（LOOPS.md 已記）。 | `portable/navigation/README.md`、`ROOM_TRAVEL_BINDINGS.md` | 已知、未做。 |
| M7 | 低 | **品質面的已知缺口**（QUALITY_AUDIT.md 已列，這裡只提醒）：<br>• 沒有背景音樂<br>• 首領死亡慢動作與推鏡、預警依元素配色、特殊首領出招姿勢、受擊姿勢<br>• 手把、按鍵重設、語言 | `docs/QUALITY_AUDIT.md` | 給使用者排優先序。**2026-11-30**：背景音樂槽已做（src/audio/music.js、assets/audio/music.json，音檔待放）。 |

---

## 4. 不成熟／怪異之處

| # | 嚴重度 | 現象 | 位置 | 一行修法 |
|---|---|---|---|---|
| O1 | 中 | **修飾器道具擺位用矩形比例**（`room.w × 0.25–0.75`、`room.h × 0.25–0.7`），再靠 settle 推回可走格，結果道具會疊在祭壇或出口旁。<br>例：第 154 局 room.spec_0043，命運祭壇離首領祭壇 0.56 格，F 永遠先打到命運祭壇，要繞到祭壇另一側才按得到。伏擊召喚陣與遙憶之石也用 `room.w/2` 擺。 | `src/run/run.js:399-406`；`src/sim/batches/roommods_more.js:215,240` | 改從戰鬥區段的可走格挑點，並避開祭壇、出口、入口。 |
| O2 | 中 | **高週目的戰鬥時間很長**：機器人在區域索引 5–7（第 2–3 週目），一般房要 4–5 分鐘、首領 5–12 分鐘。伏擊召喚陣 24.8k 生命。機器人輸出比真人低，但數量級值得真人試玩確認（PROGRESS 已記「平衡未調」）。 | `src/run/difficulty.js`（縮放）；`roommods_more.js:242` | 真人試玩後再調；伏擊召喚陣生命對照規格確認。 |
| O3 | 低 | **很多首領招式在圖鑑點不到演示**（要特定條件）：<br>• 洞燈司祭 5/10<br>• 裂冠 7/11<br>• 熔脊首領 8/12<br>• 暮顎 9/14<br>• 雙相者 15/19<br>• 三誓 15/19<br>• 寂鐘原首領少 doubleStomp、roarAtk<br>一般敵人的 kite／camo／flee／summon 也找不到。 | `src/run/codex_preview.js` | 加情境（距離、召喚物、場地條件），或在圖鑑標「需要條件」。 |
| O4 | 低 | **續玩時沒有恢復冷卻與充能**（重建英雄全部歸零），可以「重新整理」刷新冷卻。 | `src/run/session.js` buildWorld | 存檔帶技能冷卻剩餘時間，或標成假設。 |
| O5 | 低 | 記憶「回溯記憶」（skill.rewind_memory）在圖鑑預覽沒有任何 skill.fx 事件（有傷害 477），可能沒有施放特效。未驗證。 | `src/content/skill_fx_recipes.js` | 確認配方。 |
| O6 | 低 | 綴頁的 Q、R 候選是同 4 個技能，選角畫面可以兩邊選同一招（未驗證會不會擋）。 | `src/content/batches/heroes_more*.js`（leafstitch.slots） | 選角時排除另一槽已選的。 |
| O8 | 低 | **持續型動作（裂界光光束、蓄力）進行中，F 互動完全不生效**（`consumePress("interact")` 只在 `hero.action` 為空時處理）。站在祭壇旁按 F 沒反應，也沒有提示。 | `src/sim/hero.js:248` | 動作中也收 F，或 HUD 提示「先結束光束」。 |
| O9 | 低 | **紛爭果暫時換掉的記憶**，在 HUD 上要確認有沒有顯示成變形後的技能（模擬裡 `hero.skills.e` 已換，`run.equipment` 不變）。未驗證畫面。 | `src/sim/batches/essences_epic_legendary.js:602-631` | 目視確認 HUD 圖示與冷卻。 |
| O7 | 低 | 無頭模擬（測試、之後的伺服器）沒有 drain 事件時，`world.events` 在房內會一直長（每房數萬筆）。 | `src/sim/world.js:90-97` | 伺服器端每 tick drain，或設上限。 |

---

## 5. 多人準備度（之後做多人框架前要先處理）

### 已經有利的
- **模擬可決定、可重播**：sim／run／content 沒有 `Math.random`、`Date.now`、`performance.now`（grep 結果乾淨）。全部走種子 RNG，固定 60Hz，命令已有編碼（`src/run/commands.js`）。錄製／重播與存讀檔一致性都有測試。適合做 lockstep 或權威伺服器加回放。
- **規格已有合作模式數值**：`catalogs/settings_and_pools.json`，例如怪物生命 +35%/人、力量 +11%/人、小頭目 +120%/人、刷怪延遲 Clamp(1−0.3x, 0.5, 1)。倒地與復活規則在 `portable/HERO_KNOCKOUT.md`。遊戲目前一個都沒用到。

### 會擋路的（嚴重度＝對多人工作的影響）
| # | 嚴重度 | 問題 | 位置 | 建議 |
|---|---|---|---|---|
| P1 | 高 | **整個模擬假設只有一個英雄**：sim 裡 `world.hero`／`w.hero` 出現 275 次、分布在 60 個檔案。敵人 AI（48 個 enemies／batches 檔）直接追 `world.hero`（例：`src/sim/enemies/common.js:43,81,97,101` 的 angleToHero）。 | `src/sim/**` | 先加 `world.heroes[]`、`targetOf(e)`／`nearestHero(world, x, y)`。單人時回傳同一個英雄，再逐檔替換。 |
| P2 | 高 | **一局的狀態是單人的**：`run.equipment`、`run.hp`、`run.level`、`run.held`、`run.gold`／`dust` 都只有一份。`heroSetupOf(run)` 只建一個英雄。 | `src/run/run.js:40-92,115` | 拆成「共用的 run（地圖、佇列、區域）＋每位玩家的 player 狀態」。 |
| P3 | 中 | **`stepWorld(world, command)` 只吃一個命令**，hitstop、slowmo、過場鎖英雄都是整個 world 共用。房間結束條件是 `world.flags.heroDead`（任一人死就結束）。 | `src/sim/world.js:243-290`；`src/sim/cutscene.js` | 改成 `commands[playerId]`；hitstop 改成每位玩家或只在顯示層；死亡改成倒地＋全滅判定（規格 HERO_KNOCKOUT）。 |
| P4 | 中 | **session 和 UI 綁一個人**：F 互動、撿取、祭壇、編輯面板都讀 `w.hero`。`EDIT_CONTEXT` 是模組層級的全域可變物件。 | `src/run/session.js`；`src/run/room_props.js:398` | 互動帶 playerId；EDIT_CONTEXT 改成每個 session／玩家一份。 |
| P5 | 低 | 模組層級的快取（mapgen、room_grid、shop_stands、room_build）都是唯讀或已 `structuredClone`，多 session 同一個程序也安全。`world.events` 沒有 drain 會一直長（O7）。 | 各檔 | 伺服器版注意 drain 即可。 |

**結論**：以「單人完整度」來說，核心流程穩定：整局、週目、存讀檔、星座、圖鑑都沒有當機或 NaN。注意：樞光庭結局只靠既有測試覆蓋，規格對照也有幾塊還沒查（見第 0 節）。但開始做多人框架前，最好先修：
1. S1：金幣價值公式。
2. B2：導航流場和碰撞不一致。
3. B1：出口被道具擋住。
4. B3：迴響鉚不觸發。
5. 夢魘難度（S6／S7）。

多人框架本身，建議先做 P1、P2 的抽象層（`heroes[]`／`player` 狀態），單人行為保持不變，跑過全部回放測試再往下做。

---

## 前 10 項（依影響排序）
1. **S1 高**：物品金幣價值（買／賣）公式和規格不同（缺等級與區域成長）。
2. **B2 中**：92 間原版房的導航流場不知道有樹石圓形障礙，英雄與敵人會卡在角上。
3. **B1 中**：修飾器道具擺在出口旁，出口區只剩約 15% 的位置按 F 能離開，沒有提示。
4. **B3 中**：迴響鉚在雙衡劍、凶擊等記憶上完全不觸發。
5. **S6／S7 中**：夢魘不能選；難度表缺治療 ×0.55、急速、護甲、人口欄位。
6. **S4 中**：祭壇佇列沒有幸運祭壇。
7. **S8／S9 中**：小頭目擲骰沒避開主要修飾器房；獵人擴散用正規化座標。
8. **S3／S5 中**：首領之魂獎勵公式、擊殺金幣經濟倍率不符。
9. **B4／B5 中**：結算房間數只算最後一區；熟練度的小頭目擊殺永遠 0。
10. **S11／B10 中低**：雙衡劍 120°（規格 180°）；霧遁隱身不被普攻打破。

## 處理結果（2026-11-30 深夜）
- **B1／O1、S8、S9、S10、M5 已修**；**M6 只做了首領前廳與教學房**（單向門、高度、支線房、週目黑貓／神器仍未做）。細節與假設見 docs/PROGRESS.md「審查 B1／O1、S8、S9、S10、M5、M6」。
