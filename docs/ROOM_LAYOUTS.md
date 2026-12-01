# 原版房間佈局（2026-11-30）

使用者要求：「房間的佈局，你目前沒有照著規格」、「圖鑑也要能看不同地形房間」。
現在 7 個一般區域（暮穗林、礦潮穴、熔脊、霜燧峰、風桅群島、靛痕庭、寂鐘原）的房間池全部換成規格包的原版房間（179 間：起點 7、戰鬥 134、商人 31、首領 7）。
舊的手做矩形房間還在（舊存檔的地圖節點會引用；圖鑑敵人預覽也用它們，見 `legacyRoomPools`）。特殊首領房（`params.specialBoss`／`params.arena`）沒動，仍是矩形房。
2026-11-30 第二輪：終局區**樞光庭**（zone.0008）的三間房也轉了（起點 room.0057、門廊 room.0055、首領 room.0054），見下方「樞光庭」與 docs/zones/special_primus.md。

## 檔案

| 檔案 | 做什麼 |
|---|---|
| `tools/import_spec_rooms.mjs` | 離線轉換器：`node tools/import_spec_rooms.mjs [規格包根目錄]`（約 3 秒），寫出 `src/content/room_layouts/<區域>.js`。遊戲執行時不需要規格包 |
| `src/content/room_layouts/<區域>.js`、`index.js` | 自動產生的佈局資料（共約 430 KB），`index.js` 合併成 `ROOM_LAYOUTS`、`LAYOUTS_BY_ZONE`、`layoutOf("0156")` |
| `src/content/batches/spec_rooms.js` | 由佈局建房間定義 `room.spec_<規格房號>`（名稱「暮穗林・戰鬥 3」）、`specRoomPools(zoneId)`（各區域 `roomPools` 用）、圖鑑文字 |
| `src/sim/room_grid.js` | 可走格：解碼、查詢、最近可走點、區段多邊形的格、房門的格、投射物撞牆判定 |
| `src/sim/room_path.js` | 尋路：視線、BFS 流場（每 0.25 秒重算）、`nextWaypoint`、`routeTarget`（島之間先去傳送祭壇） |
| `src/sim/room_sections.js` | 區段戰鬥：走進區段開戰、關門、清完開門、全部清完才清房；出口按 F；傳送祭壇 |
| `src/sim/room_build.js` | `buildSpecLayout`：`params.layout` 存在時建可走格房間；`pickGridSpawnPoint`：在進行中區段的格裡刷怪 |
| `src/render/ground_grid.js` | 地面預繪：可走格畫成主題地面，不可走畫成邊界（深色＋沿邊樹冠），雙線性取樣讓邊緣是圓的 |
| `src/render/room_fx.js` | pixelfx：房門關上（荊棘＋符文圈）、打開（煙）、出口傳送門、傳送祭壇 |
| `src/ui/room_minimap.js` | 圖鑑房間小地圖（同一套地面畫法縮小＋區段、房門、出生點、出口、祭壇、傳送標記） |
| `tests/spec_rooms.test.mjs` | 資料完整性、錨點可走、連通、房門隔開、英雄出不去、敵人繞路、整間房的區段戰鬥 |

## 規格來源（`game_spec_pack/`）

- `portable/room_encounter_index.json`：每間房的區域、房型、場景、導航檔、區段（transformChain、`combatAreaSettings`：0 Random／1 Yes／2 No、`clearRoomOnEnterFirstTime`）。
- `portable/room_travel_bindings.json`：區段的房門（`barrierPathIds`）、出口（`portals[].transformId`）。
- `portable/navigation/room.XXXX.navmesh.gz` ＋ `decode_navmesh.mjs`、`navmesh_portals.mjs`：導航多邊形與跨 tile 邊。導航表面姿態是單位矩陣（README），解出的 XYZ＝房間座標。
- `portable/navigation/room_barriers.json` ＋ 場景 `navMeshObstacles`：房門方盒（中心＋半邊長，房門 Transform）。
- `portable/scenes/levelN.json`：出口 `Map_Rift_RoomExit`、傳送祭壇 `Shrine_Despair` 與子物件 `Target Position`、`Boss Room Entry` 的世界矩陣。
- `assets/by_type/Room_HeroSpawnPos.json`、`RoomSection.json`（`vectors` 區段多邊形、`_nodes` 祭壇候選點）、`PropEnt_Merchant_Jonas.json`、`Room_BossArena.json` ＋ `Transform.json`（父子鏈算世界座標）。
- 行為：`portable/COMBAT_SECTIONS.md`、`ROOM_TRAVEL_BINDINGS.md`、`MONSTER_WAVES.md`、`behavior/csharp/Room.cs`。

## 轉換流程（tools/import_spec_rooms.mjs）

1. 錨點（英雄出生、出口、區段中心、傳送兩端）找到所在的導航多邊形（X/Z 包含、高度最接近）。
2. 在導航多邊形圖上洪水填色：同 tile 鄰接＋跨 tile 候選邊（兩端高度差 < 0.5）。只留走得到的多邊形（導航網格涵蓋整片場景地形，外面很多雜訊；也避免上下兩層在平面上疊起來）。
3. 走得到的多邊形以 **0.5 單位** 一格光柵化（格中心在多邊形內）；補 tile 邊界的單格細縫。
4. 4 方向連通塊：只留有錨點的塊（傳送島、商人等）；沒有錨點的碎塊丟掉。首領房只留首領場地那一塊，並以場地中心置中裁切（首領 AI 用房間寬高比例找位置）。
5. 裁切＋外圍 8 格（4 單位）不可走邊界，座標換成遊戲座標：`x = X − origin[0]`、`y = origin[1] − Z`（畫面上方＝+Z）。
6. 錨點貼到最近、四周有空間的可走格；推導擺設位置（見下）。

## 資料格式（每間房）

```js
"room.0156": {
  zone: "zone.0005", role: "combat", scene: "level68",
  cell: 0.5, cols, rows, origin: [X0, Z1], w, h,   // w = cols × cell
  mask: "1a,3,f,...",       // 可走格：整張攤平，從「不可走」開始的交替連續長度（36 進位）
  hero: [x, y],             // 英雄出生點（規格 Room_HeroSpawnPos）
  exits: [{ kind: "roomExit", at: [x, y], charge, next?, forceNextZone? }],
  sections: [{ id, name, combat, clearOnEnter?, everyone?（規格 OnEveryonePresent：全員到齊才開戰，多人用；單人一進去就滿足）, pivot: [x, y], poly: [[x, y]...], nodes: [[x, y]...],
               doors: [{ id, corners: [[x, y] × 4], oneWay? }] }],
  altar: [x, y], campfire?: [x, y], shopStands?: [[x, y] × 4], merchant: [x, y] | null,
  arena: { at: [x, y], r } | null,     // 首領房
  links: [{ kind: "shrine", from: [x, y], to: [x, y] }],   // 寂鐘原的傳送祭壇（單向）
}
```

房間定義（`spec_rooms.js`）：`params.layout: "0156"`（用字串房號，不把佈局放進 params：登錄器會把 `zone.0005` 這種字串當引用檢查）、`combatSections`、`altar`、`landmarks`（起點房的營火／火盆）、`shopStands`、`arena.center`、`zone`（"duskhusk"，圖鑑分組）。

## 模擬

- **碰撞**：`world.js moveEntity` 在 `room.grid` 存在時改用可走格：實體**中心**不能進不可走格（導航網格已扣掉角色半徑），X、Y 分開擋（貼牆滑），每小步不超過一格；本來就在牆裡會先推到最近可走格（道具擺位、瞬移）。`keepOnWalkable` 每 tick 把被推進牆的實體拉回來（首領 AI 用房間寬高比例瞬移的也一樣）。
- **投射物**：飛進「深處的牆」（可走格外超過 1 格）或關上的房門才消散；`passWalls` 照舊。
- **尋路**：`enemies/common.js walkToward` 看不到目標就沿 BFS 流場走（`room_path.js nextWaypoint`）；視線檢查不准斜切牆角。機器人（`bot/autopilot.js`）也用同一套，並只理會走得到的敵人。
- **區段戰鬥**（規格：英雄首次進入各區段時開戰）：英雄走進 `idle` 的戰鬥區段多邊形 → 關該區段的房門格（方盒往外擴 1 格，避免斜漏）→ 刷這區的波次（`encounter.sectionWaves[k]`，run 層 `encounters.js withSectionWaves` 用房間種子＋k 產生；小頭目只在最後一區）→ 全滅 → 開門。全部戰鬥區段清完才清房（祭壇、出口充能）。房間修飾器自己的清房（遙憶、伏擊）會把剩下的區段一起清掉。
- **刷怪位置**：進行中區段的可走格，30 次；前 10 次要求離英雄 ≥ 最小距離且 < 最大距離（規格 COMBAT_SECTIONS），空間不夠的格跳過。
- **出口**：出口開了以後，走到規格傳送門旁 1.8 格內按 F 離開（規格 Rift_RoomExit 是互動）；旁邊有物品、祭壇等其他互動時 F 先給它們（session.js onInteract）。HUD 顯示「F 離開」。
- **傳送祭壇**：踩上去（0.9 格）就傳到目標點，2 秒冷卻，戰鬥中（封門）不能用。

## 假設（規格沒寫或還沒解出來的）

- 鏡頭角度：規格每次進房從 `availableCameraAngles` 抽一個角度；本作固定用角度 0（畫面上方＝+Z），所有房間都有 0。
- 跨 tile 邊的通行門檻：高度差 < 0.5（README 的測試用 < 0.001；這裡放寬）。沒有錨點的光柵碎塊直接丟掉。
- 首領房的佈局只留場地，英雄從場地裡最靠近原入口（或傳送目標）的點出生；入口前廳另存成「首領前廳」佈局（見下方，2026-11-30）。
- 戰鬥房祭壇：末區段（離出口最近的區段，規格 GetFinalSection）的 `_nodes` 裡，離區段中心最近、離出口 ≥ 4 格、周圍 ≥ 1.5 單位空間的點（規格是隨機打分）。
- 起點房營火：英雄出生點往房間中心 4 格；暮穗林畫營火，其他區域畫火盆。商人攤位：商人面向英雄出生點的方向、3.2 格外的弧形 4 格。商人預設賣 6 件、星座最多 10 件：多的攤位不存在佈局裡，由 `src/run/shop_stands.js` 在執行時排在外圈（離商人再 1.7 格、朝出生點，對齊離牆 ≥2 格的可走格、攤位彼此 ≥1.2 格；2026-11-30）。
- 房門一律雙向關閉（規格的單向通行門 `oneWay` 沒做穿門位移）。
- 導航網格上的小洞（≤ 10 平方單位、被可走區包圍）變成圓形障礙：暮穗林畫樹、其他區域畫石頭（半徑＝等效半徑 − 0.1）。
- 夢之雕像等房間修飾器擺的不會動的東西（`behavior: modInert`）不擋區段清除（可能被房門隔在別的區段）。
- 刷怪點用格子取樣，不做規格的導航投影與完整路徑檢查。

## 畫面

- `ground.js buildGround`：`room.grid` 存在時改走 `ground_grid.js`。地板＝可走格外擴 1 格、3×3 模糊後雙線性取樣＋雜訊（圓角邊緣）；中央乾土／靠邊苔地依離牆距離（內插）；邊界越深越暗，貼地板一圈描邊；邊界上依深度排樹冠（主題的 `paintCanopy`：森林樹冠、洞窟鐘乳石、寂鐘原廢墟…）。
- 房門、出口、傳送一律 pixelfx（`room_fx.js`，狀態驅動）；出口石環、傳送石台是場景美術（`draw_world.js drawSpecRoomMarks`）。`lighting.js`：出口光在規格傳送門位置，關上的房門發紅光。

## 圖鑑

「地圖」分頁依區域（地形）分組：區域 → 起點 → 戰鬥 → 商人 → 首領；手做舊房間與房間修飾器排最後。選原版房間時詳情顯示大小、戰鬥區段數、規格房號與俯視小地圖（`room_minimap.js`）。

## 樞光庭（zone.0008 → `room_layouts/pivotlight.js`）

轉換器的 `SPECIAL` 表（只影響這三間；其他 7 區的輸出逐位元組不變）：

- **room.0055（門廊）**：場景沒有裂隙出口（`portals` 空），規格靠「敲門」Shrine_PrimusDoor 前往首領房 → 用它的位置當出口（`kind: "primusDoor"`、`next: 2`＝規格 LoadNode(to=2)），也當洪水填色的錨點，走廊才不會被裁掉。規格 `disableRewards` 寫進佈局（只有這間），房間定義 `params.disableRewards`：清房不出祭壇。
- **room.0054（首領房）**：場地下方還疊著幾層地形（高度 −50～10），只留首領區段高度 ±3 的導航多邊形（`heightBand`），結果是一個乾淨的圓。
- **終局區島**：規格的門檻（`oath_flow_parameters.json` sceneSingleton thresholdTeleportPos）與光柱（場景 Shrine_PrimusEndingLightPillar）在同一間房的另一層（高 ~123、Z ~−500，離場地約 550）。照原座標放進同一張格子會變成 600 單位高的房間，所以單獨光柵化（兩點所在多邊形洪水填色、只留兩點連線 12 單位內、只留和門檻相連的那塊），**平移**到場地右邊 16 單位外、上下對齊場地中心（中間是不可走的虛空）。佈局多一欄 `ending: { threshold, pillar, dir, shift }`（`shift`：終局區的遊戲座標 x＝X＋shift[0]、y＝shift[1]−Z）。（假設：平移；英雄是在白幕下被傳送過去）
- **片塊**：首領房有 Primus_Pizza 時寫 `arena.slices = { at, count, offsetDeg }`：8 塊的中心與第一塊扇形中線的角度（遊戲座標、mod 45°；這間是 19.37°）。房間 `params.arena.sliceOffsetDeg`。2026-11-30 起片塊破碎已依使用者指示拿掉，這組值只給地板接縫（裝飾，`zone_packs/zone_special_primus.js` paintFloor）用。
- **room.0057（起點）**：`props`＝場景的設施（無人商店、升級之井、祝福指引、昇華祭壇、神器給予者；位置貼到可走格），無人商店的攤位照商人房排（`shopStands`）；`pillars`＝兩根刻度柱；出口 `confirm: true`（規格「是／取消」確認）。房間定義 `params.fixedProps`（src/run/room_props.js placeFixedProps）。
- 首領房被平移的終局區撐寬，場地中心不再是房間正中央（三誓斷界者用 `params.arena.center`，不受影響）。
- 房間名稱沿用原本的手做房間名（`spec_rooms.js` `ZONE_INFO.names`）：刻度柱前庭、折面門廊、開口環。主題 `pivotlight`（`zone_packs/zone_special_primus.js`：石板地、漂浮折面石板的邊界、首領房地面的同心環與片塊接縫）。

## 還沒做

- 規格的單向門穿越、房間重訪時首領房門關閉、區段 `Random` 補選（只有支線／教學房用）。
- 支線房（sidetrack）的原版佈局沒有轉（教學房已轉，見下方）。
- 規格裡房間的高度（坡道、橋）沒用；上下兩層重疊的地方只取走得到的那層。
- 部分戰鬥房很大（最大約 150×170 單位），整局時間變長；平衡沒調。

## 首領前廳與教學房（2026-11-30，`node tools/import_spec_rooms.mjs --extra` → `room_layouts/extra.js`；各區域檔不動）

- **首領前廳**（審查 M6）：規格首領房的場景裡，英雄出生在入口區，走過去才到場地——熔脊 room.0026、風桅 room.0058、靛痕 room.0183 走進 `Boss Room Entry` 觸發區（DewBossRoomEntry：演出＋DewHeroesTeleporter 傳到場地邊）；寂鐘原 room.0128 踩傳送祭壇（Shrine_Despair）；森林 room.0155、礦潮 room.0045、霜燧 room.0087 沿走道直接走進首領區段。
  轉換器 `convertRoom(id, { ante: true })`：只留英雄出生點那一塊；走道相連的三間把首領區段多邊形裡的格挖掉，出口放在 BFS 路徑進入多邊形前 2 單位（假設）。佈局 id `room.<首領房號>a`、role `antechamber`、沒有區段、`exits[0] = { kind: "bossEntry", at, r: 3 }`（觸發半徑 3 是假設：規格觸發區是 9×5～19×9 的方盒）。
  房間定義 `room.spec_<房號>a`（spec_rooms.js），首領房 `params.antechamber` 指向它；圖鑑排在首領房後面。樞光庭首領房（room.0054）不做。
  流程（`src/run/boss_antechamber.js`）：進首領節點先建前廳 world（nodeType "antechamber"：沒有戰鬥、出口開著）→ 英雄走進觸發圈（3 格，比出口 F 的 1.8 大，不會按到「離開」）→ `run.roomEntry.anteDone`、存檔 → 換成首領房 world。不重跑 enterNode（獵人不推進、種子不變）；續玩已走完就直接進首領房。測試控制台 `boss`／`fight`、特殊首領、已清的首領房不經過前廳。
- **教學房**（規格 room.0147，場景 level6，PlayTutorial_Tutorial_Intro）：佈局多一欄 `tutorial`＝雕像（Model - Statue）、兩段蜘蛛出生點（Transform）、兩道房門（Room_Barrier 34323 第一道、34321 第二道，原本是 otherBarrierPathIds）、三個區段索引；只留第一個教學出口（裂隙區段）。房間定義 `room.spec_0147`（type tutorial）。腳本 `src/sim/tutorial.js`、入口 `session.startTutorial()`（`src/run/tutorial.js`）；兩段戰鬥之後的配裝課程（記憶／精華祭壇、編輯、拆解、升級之井）在 `src/run/tutorial_lessons.js`，物品放在區段中心（sections goal）附近。
