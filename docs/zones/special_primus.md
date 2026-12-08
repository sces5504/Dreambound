# 三誓斷界者：終局流程契約（交接）

日期：2026-11-30。依據：規格包 2026-11-30 新增的五份流程契約 `portable/OATH_PHASE_TRANSITIONS.md`、`OATH_ADAPTATION.md`、`OATH_DROPPED_GREAT_BLADE.md`、`OATH_DROPPED_TWIN_BLADES.md`、`OATH_ENDING_FLOW.md`，參數 `oath_flow_parameters.json`，案例 `test_oath_flow.mjs`。招式、區域的總交接仍在 `special.md`。

> **2026-11-30 使用者指示：場地片塊破碎整個拿掉**（「不要有那個破壞地形的機制」）。下面寫到片塊請求、腳下受保護、片塊復原、已碎片塊不可走的段落都是歷史紀錄，程式已刪除（`zone_special_primus_arena.js`），轉換序列等 2 秒後直接進適應球／起身。聚式光彈也改成躲得掉的直線光彈（見 `special.md` 招式表）。

## 檔案

| 檔案 | 負責 |
|---|---|
| `src/sim/batches/zone_special_primus.js` | AI 入口：建立、三相招式鏈（`cast` 記 `e.ai.used`）、每 tick |
| `src/sim/batches/zone_special_primus_phase.js` | 致死攔截、轉換序列、適應（統計、處理器、球）、雙刃相衰減護盾 |
| `src/sim/batches/zone_special_primus_blades.js` | 拋離的巨刃（轉階）、雙刃（死亡）：Point 投射物、線性掃掠 |
| `src/sim/batches/zone_special_primus_ending.js` | 真正死亡、星塵、終局（白幕、門檻、光柱、結局演出、完成訊號） |
| `src/render/zone_packs/zone_special_primus.js` | 特效（一律 pixelfx）：拋離的刃、適應球、門檻與光柱；白幕與光柱提示文字 |
| `tests/oath_flow.test.mjs` | 移植 test_oath_flow 的案例（對遊戲程式跑）＋整局勝利＋三相可達性 |

## 逐份契約結果

開工前的比對結果（符合／修正／缺少）與這次做了什麼：

### OATH_PHASE_TRANSITIONS（三相轉換）
- 符合：相位值、轉換中致死只設 1、爆震 r7（JSON 已收錄，拿掉「假設」）、擊退 1.25／0.25＋暈 1、沒有傷害、afterExplode 2／downEnd 1／prepare 0.65・1.5／postDaze 2.5、5 跳治療（第一跳立即、間隔 0.25）、雙刃生命 5%（加成前最大生命）、護盾 30×1/30 秒直接寫入、70 秒衰減速率、+80% 不移除。
- 修正：
  - 雙刃相致死原本也被攔截、播 9.5 秒演出後才殺；現在是**真正死亡**，交給死亡流程。
  - 新相位寫入後原本 AI 立刻能出招；現在 `e.ai.locked` 鎖到 postDaze 結束（Everything block）。
  - 片塊原本「首領在平台上不必保護」；現在保護首領腳下那塊（斷步、躍擊會站上片塊）。
  - 片塊原本一開始就排好請求；現在是依序協程：快照洗牌整個列表，到每一把時才檢查已破／受保護，計數只算真的送出的請求，到上限立刻返回。
  - 斷步原本補滿 2 充能；現在只改配置（max 2、addedCharges 2），目前的格數照舊。共用工具 `zone_special_kit.js` 的 refill 讀 `c.added`（預設 1，其他首領不變）。
  - 新序號 `transitionToken`：開始轉換時舊排程全部作廢（停此狀態既有協程）。
  - ×0 的範圍：轉換中（phase＝transition）首領傷害一律 0，寫入新相位時就停（無敵解除前已按新相位）。
- 缺少→已補：巨刃拋離實例（見下）。

### OATH_ADAPTATION（適應）
- 符合：三類公式、生命→傷害→速度順序、每球 1 秒後才生效、各類後等待 0.1／0.125／0.155（末球也等）。
- 修正：
  - 附加傷害原本掛在英雄 `incomingMods`（在護甲與護盾**之後**，而且讀的是被扣過的護盾）。現在是首領的 `e.globalHitMods` 處理器，在傷害公式最前面加 flat，再走共用的護甲與護盾流程，讀的是命中前的護盾。轉換中回傳 `{ amp: −1, zero: true }`；`combat.js` 看到修正回傳 `zero` 就讓這一下是 0（原本至少 1），所以護盾不會被吃（只有回傳 zero 的修正會這樣，其他內容不受影響）。共用工具裡舊的 `installAdaptive`（只有三誓在用）已刪除。
  - 受傷時間：原本靠生命下降偵測（打在護盾上會漏）；現在首領的 `incomingMods` 在每次受傷（含被護盾吸收）記錄。T 只在重刃相、沒有免傷、**不在過場**、距上次受傷 < 8 秒時累計。
  - 球數：原本是減法迴圈；現在是 `ceil(請求÷每球量)`。T＝0 時 90/0＝∞ 由 clamp 取 300（原本把 T 夾成 0.001）。
- 本作畫面：`world.primusOrbs` 每球一筆（類型、生成、抵達 tick），render 用 pixelfx（生命 crystal-shard 綠、傷害 gem-spin 橙紅、速度 xp-orb 淡金）從首領身上升起再回流，抵達時 hit-spark。

### OATH_DROPPED_GREAT_BLADE（巨刃拋離）
- 原本只在 1.5 秒後發一個 `boss.land` 事件、沒有實例。現在是一個 Point 投射物：從首領位置飛向落點，初速＝平面距離÷1.5、半徑 0.25、`onHitRaw → false`（途中不碰、不派傷）、穿牆、飛完銷毀。落點：`insideUnitCircle.normalized×7` 線性掃掠，最多 10 次，> 5 才提早接受。
- 線性掃掠：每 0.2 格檢查可走（房間、障礙、**已碎的片塊**），停在最後可走點（規格導航網格的近似）。
- 垂直曲線 0→6→0（Hermite，資料在 `params.droppedBlades.curve`）只給畫面用（`p.arc`）。

### OATH_DROPPED_TWIN_BLADES（雙刃拋離）
- 原本沒有。現在死亡時武器是雙刃才拋：左 (−4,0)、右 (4,0)（Y＝−2 是高度），每把最多 10 輪，先檢查 > 4，再「首領位置＋偏移＋隨機平面方向×j×0.5」掃掠（j＝0 也擲骰），每把後等 0.2 秒。獎勵與結局不等它。
- 注意：首領死亡有共用的 0.8 秒打擊停頓（hitstop）；停頓中 tick 照數但 stepWorld 提早返回、計時器不跑，所以第二把實際在死亡後約 1 秒（規格 0.2 秒）。結局的 4.5／9／12 秒同樣從停頓結束後才開始走（約晚 0.8 秒）。

### OATH_ENDING_FLOW（死亡、光柱、結局）
- 原本：雙刃相致死 → 9.5 秒演出 → 殺首領、`flags.ending`，session 沒有人讀這個旗標（樞光庭若被插在路線中間，打完反而出首領靈魂祭壇、開出口）。
- 現在（時間都用世界時鐘，從真正死亡起算）：
  - t＝0：`onDeath`：朝鏡頭、清掉首領的判定、拋雙刃、星塵、清所有 actor 的迷惘／封語／元素（規格 OnDestroy）；遭遇設成 `done`（不走一般清房：沒有祭壇、不開出口）；清掉敵方角色；英雄 `castLock`（普攻、迴避、Q/W/E/R 都不行，走路與 F 可以）、`flags.editLocked`。
  - t＝4.5：白幕（`world.primusEnding.fade`）。
  - t＝9：鏡頭停在 1.6 倍（「縮放索引 7」假設）；`flags.dropHeldRequested`（session 放下手持物）；片塊復原；英雄與召喚物：3600 秒死亡攔截（英雄 onFatal）、清元素／迷惘、回滿、停止行走與位移、傳送到門檻＋`onUnitSphere` 壓平×1.5、朝門檻 forward、Daze 4（暈眩）、無限 25% 緩速；召喚物存續無限。
  - t＝12：白幕退、鏡頭 5 秒 EaseInOutQuad 回原、光柱可用。
  - 光柱：英雄在 2.6 格內按 F（sim 在 session 之前消化 `interactRequested`）→ 記錄未倒地／7 格內人數（不擋）→ 全體 Daze 3.5 → 2.5 秒後結局演出（cutscene `trioath.ending`，7 秒，可略過）＋準備角色（召喚物隱藏、英雄走向光柱）→ **演出結束**才寫 `world.flags.ending = "pureWhiteDream"`。
  - session：看到 `flags.ending` → `run.js concludeEnding`（補記這房的統計、英雄狀態、夢塵，結算勝利、`result.ending`），`run.phase === "concluded"` 守門只提交一次 → 原本的 2.5 秒勝利等待 → 結算畫面。
- 防重：`world.primusEnding` 存在就不再開終局、`pillarUsed`、`state.done`（平台適配，規格兩個方法本身沒有鎖）。

### BOSS_PRIMUS.md（11-30 版）比對
- 18 招與三相優先鏈沒有變，實作照舊（霜爪旋域規格主 AI 不派送；Doom 追蹤火球沒有生成證據，不做）。
- 補上 OnDeath 的星塵：Range(16,17) 整數＋難度（easy 0／normal 2／hard 4／nightmare 7），本作沒有星塵貨幣，照「星塵遍地」×0.4 換成夢塵（18 星塵＝7 夢塵）。
- 可達性：滿血時只會出斷步／重刃壓擊／橫掃是規格的血量門檻造成的（刃雨 < 35%、躍擊 < 65%、墜刃與牽引 < 80%），不是壞掉。`oath_flow.test.mjs`「可達性」把三相的生命壓在門檻下各跑一段，17 個會派送的招式都出現。

## 房間與正常入口（2026-11-30 第二輪：「最終 boss＋配套的房間做好」）

### 原版房間（tools/import_spec_rooms.mjs → src/content/room_layouts/pivotlight.js）

| 節點 | 房間 | 規格 | 內容 |
|---|---|---|---|
| 0 起點 | `room.spec_0057`「刻度柱前庭」 | level150、Room_Primus_Start_0 | 進房即清（clearRoomOnEnterFirstTime）、出口 nextNodeIndex 1（要確認）；設施：無人商店、升級之井、祝福指引、昇華祭壇、神器給予者；兩根刻度柱 |
| 1 門廊 | `room.spec_0055`「折面門廊」 | level149、Room_Primus_Combat_0 | 沒有刷怪（combatAreaSettings 2）、`disableRewards`（清房不出祭壇）；約 95 單位長的走廊，盡頭的 Shrine_PrimusDoor＝出口 |
| 2 首領 | `room.spec_0054`「開口環」 | level148、Room_Primus_Boss_0 | 場地圓（Room_BossArena r 18.5）＋平移過來的終局區走廊 |

- `zone.pivotlight.params.roomPools = specRoomPools("zone.pivotlight")`；舊的手做房間（`room.pivot_gate／porch／ring`）留在 `legacyRoomPools`（舊存檔、圖鑑、`oath_flow` 與 `zone_special` 的單元測試仍用 `room.pivot_ring`）。
- **場地片塊**：規格 8 塊 Primus_Pizza 同一個中心，朝向是 19.37°＋i×45°（不是 0°）。轉換器把第一塊的朝向寫進佈局 `arena.slices.offsetDeg`，房間 `params.arena.sliceOffsetDeg`；`zone_special_primus_arena.js` 的 `createArena`／`sliceAt`／`sliceCenter`／`sliceShape` 都加上這個偏移（手做開口環偏移 0，行為不變）。原版房間在外半徑＋2 以外不算任何片塊（終局區不會被當成破碎片塊）。
- **碰撞**：`zone_special_kit.js` 的 `inRoom`／`pathable` 在原版房間（`room.grid`）改看可走格（落在虛空就取最近可走格）；矩形房完全不變。拋離的刃、刃雨落點、門檻旁的傳送抖動因此不會落到場地外。
- **終局區**：規格門檻（`oath_flow_parameters.json` sceneSingleton thresholdTeleportPos）與光柱（場景 Shrine_PrimusEndingLightPillar）在場地上方約 100 單位、Z 遠約 550 的另一層。轉換器把那條走廊單獨光柵化（兩點連線 12 單位內），**平移**到場地右邊 16 單位外（中間是不可走的虛空），位置寫進佈局 `ending`（門檻、光柱、朝向 −π/2、平移量），房間 `params.ending`。`zone_special_primus_ending.js` 優先讀房間的 `params.ending`，沒有才用首領資料（舊開口環）。門檻—光柱距離 51.98、光柱在門檻 forward，照規格；t=9 的傳送在白幕下，看不到跳躍。（假設：平移；規格是同房遠處）
- **畫面**：`ground_grid.js` 現在會呼叫主題的 `paintFloor`（只有樞光庭的原版首領房用到：同心石板＋片塊接縫，角度同模擬）；`pivotlight` 主題加 `paintCanopy`（虛空裡漂浮的折面石板，取代邊界樹冠）、`glow: null`（不長發光菇）。

### 正常入口：「初始之夢」裂隙（規格 ROOM_TRAVEL_BINDINGS「支線確認、生成與返回」、sidetrack_reference.mjs）

- 規格：迴圈末區（zoneIndex % 每迴圈區數＝最後一個）的 ExitBoss 節點清房後**一定**加這道裂隙（非 Booth 展示版）；互動先跳「是／取消」確認（預設否），選是才跨區旅行到 zone.0008，直接進起點房。
- 本作（`run.js dreamZoneFor／enterDreamZone／leaveFinalZone`、`session.js`）：
  - 條件：目前區域的 tier ＝ `zone.pivotlight.params.entry.afterTier`（3，寂鐘原那一層）**而且**路線上沒有下一區。每個週目的最後一區都有（docs/spec/LOOPS.md）。只有暮穗林的測試路線（`zonePlan: ["zone.duskhusk"]`）照舊一打完首領就結算。
  - 這時首領清房**不再立刻結算**：首領靈魂祭壇照常、出口照常開，`run.dreamRift = { node, zoneId }`。從一般出口離開＝**下一週目**（2026-11-30 起；按兩次 F 確認，`advanceZone` → `src/run/loop.js startLoop`；`leaveFinalZone` 只剩後備）。
  - 裂隙位置：出口往英雄進場方向 6 格（原版首領房的出口與祭壇都在場地中心），推出牆外、存進 run（重新整理還在）。（假設：規格用房間的裂隙點位，未收錄）
  - 確認視窗 → **按兩次 F**：第一次 F 進入確認狀態 3 秒（HUD「再按一次：前往樞光庭（回不來）」、光芒），期間再按才走。（假設：代替「是／取消」視窗，不用新增介面）
  - 走進裂隙 → `enterDreamZone`（把樞光庭插進 zonePlan、`advanceZone`）→ 直接進起點房（`chooseNode(0, { direct: true })`）。
- 樞光庭內不經地圖（三個節點同一個座標，地圖上選不了）：起點出口 → 節點 1（規格 nextNodeIndex 1），門廊的門 → 節點 2（規格 Shrine_PrimusDoor 完成回呼 LoadNode(to=2)）。只在 `params.world.useSpecialGeneration` 的區域生效（`session.js directNext`、`run.js enterNode` 的 `direct`）。
- **起點出口的確認**（規格「是／取消」，預設否）：佈局出口 `confirm: true` → `room.exitConfirm`；第一次 F 進入 3 秒確認（HUD「再按一次：前往折面門廊」），3 秒內再按才走，逾時取消（`session.exitConfirming()`）。（假設：同裂隙的按兩次，不另做對話框）
- **敲門**（`src/sim/batches/zone_special_primus_door.js`，數值 `zone.pivotlight.params.primusDoor`）：門廊出口種類 `primusDoor`，按 F 不直接離開，而是照 Shrine_PrimusDoor.OnUse：只能用一次 → 全員 Daze delay＋2（delay 照官方覆寫＝0，本作用暈眩表示）→ delay 秒後暈 10 秒、門口 4 格內（假設：範圍半徑未收錄）的英雄被推離門 1.25／0.25 → 1 秒後播 director（cutscene `trioath.door`，4 秒、可略過；假設：長度由 timeline 決定）→ 完成回呼：解除暈眩、`flags.exitReached` → 首領房。HUD 提示「敲門」；畫面：敲門前門口是符文圈，敲了才開成傳送門（room_fx.js）。
- **起點房設施**（規格 level150 的場景物件位置，轉換器 `SPECIAL.props` → 佈局 `props`，房間 `params.fixedProps`，`room_props.js placeFixedProps` 第一次進房放進 `run.roomProps`）：
  - 無人商店（PropEnt_Merchant_Unmanned＝隱形、不可選取的 Jonas 商人）：照商人房開 4 格攤位（`run.js enterNode` → `stockShop`，攤位排法同商人房）；看不見的商人位置可以賣東西（`run.js hasMerchant`；畫面不畫商人：`loot.merchantHidden`）。
  - 升級之井（`well`，編輯面板升級）、祝福指引（`guidance` blessed，數值同修飾器「祝福指引」）、昇華祭壇（`ascension`，起點房進房即清，一進來就能用）。
  - 神器給予者（Shrine_ArtifactGiver＋Artifact_ATaleOfTheChamber「密室的故事」）：本作沒有神器收藏 → F「看一看」＝拿走神器，Artifact.grantedStardust 60 換成夢塵 24（×0.4，同「星塵遍地」；假設），一次。畫面：祭壇上浮一枚琥珀晶片（pixelfx）。
  - 兩根刻度柱（場景 Pillar）取代一般起點房的火盆。

## 簡化與本作設計

- **終局區不換房**：規格的門檻與光柱在首領房 room.0054 的遠處（相距約 52、光柱在門檻 forward）；原版首領房把那段走廊平移到場地旁（見上）；舊的手做開口環在同一個環裡重現（白幕下片塊復原；門檻 (23,41) 朝上、光柱 (23,7)，相距 34、同方向）。
- 鏡頭「縮放索引 7」＝1.6 倍（假設）；結局演出（director）長度 7 秒（規格由 timeline 決定）、英雄的結局動作只有一種（走向光柱，`params.ending.director.byHero` 可依角色 id 加）；收起武器只記旗標 `hero.endingAction`。
- 沒有：任務攜帶物、倒地狀態、詛咒狀態（本作沒有對應的房內狀態）、Evil 清醒夢的星塵、HUD 的「已生效／待抵達球數」、UI 的終局狀態（只鎖編輯）。
- 首領的判定區隨死亡取消（規格多數招式實例 DestroyOnDeath）。
- 結算畫面：`run.result.ending` 有值時多一行結局名（`ui.results.ending.pureWhiteDream`「結局・純白之夢」）並換副標（`ui.results.endingSub.*`），文字在 batch locale。
- 中斷路徑（轉換中換房、結局中重新整理）沒有另寫清理：換房＝整個 world 丟掉；結局中重新整理＝從進房重打（續玩的一般規則）。

## 改到的共用檔（都很小）

| 檔案 | 改了什麼 |
|---|---|
| `src/sim/combat.js` | 修正（hitMods／globalHitMods）回傳 `zero: true` 時這一下＝0 傷害（原本至少 1），給轉換中 ×0；沒有回傳 zero 的內容完全不變 |
| `src/sim/hero.js` | `hero.castLock`：不能普攻、迴避、Q/W/E/R（走路、互動可以） |
| `src/run/run.js` | 新增 `concludeEnding(content, run, summary, ending)` |
| `src/run/session.js` | `flags.ending` → concludeEnding（一次）；`flags.dropHeldRequested`；`edit()` 讀 `flags.editLocked` |
| `src/sim/batches/zone_special_kit.js` | 充能 refill 讀 `c.added`（預設 1）；刪掉只有三誓在用的 `installAdaptive` |
| `src/render/camera_director.js` | `camera.cue` 的 `shape`：`hold`（停在 zoom）、`out`（EaseInOutQuad 回 1） |
| `src/render/zone_packs/index.js`、`zone_special.js` | 區域包可選匯出 `projectiles`（style → 畫法）、`draws`（每幀 update／top／overlay；update＝更新步驟裡生成特效，top／overlay 只能畫） |
| `src/render/renderer.js` | 呼叫 `ZONE_DRAWS` 的 top（前景特效後）與 overlay |
| `src/render/draw_world.js` | `drawProjectile` 開頭一行：`if (ZONE_PROJECTILES[p.style]) return ZONE_PROJECTILES[p.style](ctx, em, p, c, world);`＋import（三誓的兩種刃登記成「不畫」，本體是 pixelfx）。特效轉換的代理請保留 |
| `tests/zone_special.test.mjs` | 「Adapt→Rage 片塊」改成 ≤ 1 塊（腳下受保護）；「結局」改成新流程 |
| `CLAUDE.md`、`docs/zones/special.md` | 檔案地圖、交接指到本檔 |

第二輪（原版房間＋入口）改到的共用檔：

| 檔案 | 改了什麼 |
|---|---|
| `tools/import_spec_rooms.mjs` | 加 zone.0008；`SPECIAL`：room.0055 用 Shrine_PrimusDoor 當出口（next 2）、room.0054 只留場地高度 ±3 的多邊形＋終局區島（`addEndingIsland`）；首領房有 Primus_Pizza 時寫 `arena.slices`；規格 `disableRewards` 寫進佈局。其他 7 區的輸出逐位元組不變 |
| `src/content/room_layouts/index.js`、`pivotlight.js`（新，自動產生） | 樞光庭三間房 |
| `src/content/batches/spec_rooms.js` | `ZONE_INFO` 加樞光庭（房名用原本的「刻度柱前庭／折面門廊／開口環」）；`arena.sliceOffsetDeg`、`ending`、`disableRewards` 進房間 params |
| `src/sim/batches/zone_special_kit.js` | `inRoom`／`pathable` 在原版房間看可走格 |
| `src/run/run.js` | 最後一區首領：有裂隙時不立刻結算；`dreamZoneFor`／`enterDreamZone`／`leaveFinalZone`；`enterNode(…, { direct })`；`disableRewards` 不出祭壇 |
| `src/run/session.js` | 裂隙位置、互動（兩次 F）、離開房間時走裂隙／通關／房間指定的下一個節點（`directNext`）；`chooseNode(index, opts)` |
| `src/render/ground_grid.js` | 呼叫主題的 `paintFloor(ctx, room, toPx, PX)`（只有樞光庭用） |
| `src/ui/hud.js`、`screen_results.js`、`style.css` | 裂隙提示一個分支、出口提示（敲門／再按一次）、神器給予者提示；結算畫面結局名一行；`.results-ending` 一條樣式 |
| `src/sim/room_build.js` | 原版房間多 `exitKind`、`exitConfirm` |
| `src/sim/batches/zone_special_primus_door.js`（新） | 敲門演出 |
| `src/run/room_props.js` | `placeFixedProps`、`artifactGiver` 的 F |
| `src/render/renderer.js`、`room_fx.js` | 無人商店不畫商人；門廊的門敲前是符文圈 |
| `tests/spec_rooms.test.mjs`、`zone_special.test.mjs`、`oath_flow.test.mjs` | 一般區域的房間數檢查跳過樞光庭、門廊不要求戰鬥區段；房間池改成原版房間；整局測試檢查原版首領房的終局區 |

## 特效（使用者規則：只用 pixelfx）

拋離的刃：`projectiles/energy-disc`（琥珀／白金，跟著投射物沿高弧飛）＋落點 `impacts/hit-spark`；適應球見上；門檻 `arcane/portal`（青白）；光柱 `arcane/rune-circle`＋`holy/sunburst`，使用後再疊一層 sunburst＋`flash`＋`shake`（不用 FX_PIPELINE 禁用的柱狀光）；光源用 `addLight`。白幕是 overlay 畫布上的全螢幕填色（當作畫面轉場／閃光，是否合規由協調者決定）、光柱提示是文字。轉階本身沒有三誓專屬的 pixelfx（爆震靠共用事件 `boss.sealStrike`／`boss.charge`／`camera.cue`，由特效轉換那邊處理）。

## 測試

`node tests/run_all.mjs oath_flow`（12 項；整局測試走原版首領房 `room.spec_0054`，檢查光柱與門檻用房間的終局區）、`node tests/run_all.mjs pivotlight_rooms`（佈局、片塊角度、終局位置可走且和場地不相連、裂隙入口兩次 F → 起點（設施、神器、出口確認與逾時）→ 門廊（敲門：暈眩、推離、演出後才走）→ 首領房、不走裂隙＝下一週目）、`node tests/run_all.mjs zone_special`（更新了「Adapt→Rage 片塊」與「結局」兩項）。
