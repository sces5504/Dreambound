# R9：HD-2D 審查修正（2026-12-09）

分支 `review-fix-r9`（從 `hd2d` 開，合併過 `hd2d` 的 1f80d1d 與 6e576a6）。每一項一個 commit；`npm test` 每個 commit 都是綠的（最後 1761 通過）。
截圖與精靈表都在 `docs/img/hd2d/review_fix/`（before_*／after_*／sheet_*／check_*）。

## 1、2：共用零件、檔頭（純重構）

- commit：ef256b3、53a3519（中間合併 1f80d1d）。
- 搬進共用檔的零件見 `D1_ZONE_RECIPE.md`「共用零件」那張表：vertexAt、stampRule、splitBig、billboard、useCell、rimFill、dropUnfit、nearSlope、standable、arenaRing、slantBlockPixel、canopyLook、obstacleProps／obstacleCanopy、dropOf／faceOffsetOf／obstacleHeightOf。測試的部分是 tests/hd2d_zone_rules.mjs 的 describeView、zoneScenery。
- 判斷題也照做了：
  - billboard() 抽成共用函式；
  - surface_codec 的 `p` 改用有名字的讀法；
  - serve.mjs 的存圖拆到 tools/serve_save.mjs；
  - 寂鐘原的 `cell` 改名 `fillCell`。
- 檔頭：35 個新檔縮到 5 行以內，原文搬到 `R9_HEADER_DETAILS.md`。合併 6e576a6 時，三個場景檔與 darkcave 測試的新檔頭也搬過去了。

**畫面一個位元組都沒變的證明**（工具：`tools/hd2d/scenery_fingerprint.mjs`）。指紋逐房算，內容包括：
- 地形的每個陣列；
- 立牌、格、草叢、構件；
- 貼圖集的像素；
- 舊畫面畫一幀（render_rig）。

| 比對 | 範圍 | 結果 |
|---|---|---|
| 重構前 vs 重構後 | 194 間區域房＋5 間特殊首領房，新舊畫面各一份，共 388 個指紋 | 全部一樣 |
| `ALL_ROOMS=1`，對 b451403 | 249 間，含手做的房間；498 個指紋 | 0 個不同 |
| 合併 6e576a6 之後重新證明 | 6e576a6 原樣 vs 6e576a6＋重構（patch 1f80d1d..53a3519；三個場景檔用合併後的版本，那三個檔對 53a3519 只差 BASE_PLANE 與說明文字） | 498 個指紋 0 個不同；`tests/hd2d_scene/` 重寫後跟 6e576a6 逐檔相同 |

## 14：演示頁有五間特殊首領房（7816dca）

- 演示頁的房間從登錄表讀：`params.specialBoss` 有值、而且有場景主題的房間，歸成「特殊首領」一組。截圖集也會拍這一組。
- **假設**：建這些房間的世界時用 `zone.hushbell` 的區域參數（`SPECIAL_BUILD_ZONE`）。
- 量測頁 buildWorld 在首領房改放那位特殊首領。

## 3：往上的牆在補充包量到的牆面才升高（50d7478）

- 牆從哪裡開始升高：`max(FLAT 1.5, 半格 + p/100)`，最多 3.5 單位，再跟附近的往上的牆平均（terrain_relief.js wallStarts）。
- 牆面只會往外移，所以不會蓋到可走格；格邊到牆面之間是平的。
- 統計：八區往上的牆的段，p 在 0.5 以內的約四成、1 以內的約三成。牆面比 FLAT 還遠的（離格邊超過 1.25 單位）約一成到一成五，只有這些會動。
- 測試：hd2d_surfaces。八區裡長的段、p ≥ 2 的，量牆面前、牆面後各一點的高度（取樣 12 條以上）。
- 快照變了的鍵：
  - scenes.json：scenery:crowd／merchant、clutter:crowd、shade:crowd；
  - zone_darkcave：scenery、shade；
  - zone_despair、zone_ink、zone_lavaland、zone_sky：clutter、scenery、shade；
  - zone_pivotlight：ambient、scenery、shade；
  - zone_snowmountain：ambient、clutter、scenery、shade。

## 4：ACCEPTANCE 第 5 條（668a6fc）

- **縮放範圍**：`camera_director.js ZOOM_RANGE = [0.8, 2.1]`，取自運鏡腳本與推鏡實際用到的 zoom。
- **共用規則**：tests/hd2d_zone_rules.mjs 改成 `roomRuleTests(name, ids)` 當核心，zoneRuleTests 包它；`VIEWS` = {16:9, 21:9} × ZOOM_RANGE。新加的規則：
  - 英雄站在房間各處時，畫面四邊都看得到地形；
  - 出口不被地形蓋住，蓋到出口的景物會淡出；
  - 角色立牌不被蓋住的規則，改成四種畫面都看。
- **範圍**：暮穗林（hd2d_terrain）與五間特殊首領房（hd2d_zone_special_arenas）也跑共用規則。手做房間的可走格用 `gridOf`、`onObstacle` 算。
- **發現的問題與修法**：
  - 21:9、縮放 0.8 時，畫面的角看出地形網格外面。修法是網格外加一圈 SKIRT（40 單位，高度、貼圖照最外圈），地形資料不變。瀏覽器實拍見 `after_4_darkcave_0078_21x9_zoom08.jpg`。
  - 高的景物蓋到出口。修法是 occlusion.js 把出口當要淡出的目標（EXIT_BODY 2.2×1.5，淡法同英雄）。
- 快照：沒有變。

## 5：建景物不動模擬（a796ec2）

- 世界與亂數的快照檢查從 hd2d_surfaces 的 4 間房，搬進共用規則：八區每間房＋五間特殊首領房都檢查。
- hd2d_surfaces 留下「同種子打一段戰鬥」那部分。
- 行為本來就對，沒有改程式。快照：沒有變。

## 8：靈薄獄只藏螢火蟲的光點（48f776b）

- 1.10 的做法：靈薄獄裡不畫螢火蟲的點，但 lighting.js 照樣加它們的光。
- 現在：ambient_desc.js 留著螢火蟲的清單、設 `hideDots`，three_ambient.js 看到就不畫點。
- 快照：scenes.json 的 ambient:marked、marked@0040／0080／0120 的 lights。

## 10：礦潮穴的礦架、木梯、鐵籠不浮在崖邊（08e18b9）

- 新的共用函式 `placed.js dropFloating`：直立的人造物如果底邊下面的地比腳底低 0.5 以上，就往北挪（最多 2 單位）。挪不到撐得住的地方就不放。
- 首領前廳 0045a 那幾個（腳底下最低到 −5）現在站在地板邊的平地上。
- 測試：hd2d_zone_darkcave，礦潮穴每間房都檢查。快照：沒有變。

## 13：墨池裡的孤石板（5a2492c、794971c）

- 起因：往上的牆夾在沒支撐的邊中間時，會長出四周全是墨池的一小塊高地。
- 修法：terrain_relief.js drownIslands，小於 80 個頂點的這種高地沉進墨池。
- 第一版對每一區都生效。全房指紋比對發現它也沉掉了熔脊 0033 與霜燧峰 0096、0097、0103 裡故意留的岩塊與浮冰，所以改成主題要（`relief.drown`，只有靛痕庭）才做。
- 測試：hd2d_zone_ink。快照：zone_ink 的 scenery、shade。

## 12：寂鐘原商人房 0150 的青色岩塊（eb664e0）

- 原因不是色盤。那片青色是出口的光 [0.4, 1, 0.9]：後製找「腳底」時，高的大石頂往下走，找到南邊約 12 單位外更清楚的地板，就拿了那裡的光。
- 現在地形與構件的像素取自己那一點的光與影子（three_post.js），立牌照舊取腳底。post_desc.js 的 `lightSpot` 是同一條規則的純函式版。
- 瀏覽器量：0150 那一幀的藍綠像素從 425 降到 71；出口光關掉時是 50。
- 另外兩區（暮穗林商人房、霜燧峰起點）跟之前的分支對照過，沒有看到別的變化，見 `check_12_7_*`。快照：沒有變。

## 11：樞光庭 0057 右上的灰色斜帶（b9391a7）

- 那條灰帶是 1.10 本來就有的陽光光柱（planAmbient 的 rays）。
- 主題加了 `ambient: { rays: false }`，只關新畫面；planAmbient 是新舊畫面共用的，沒有動。
- 快照：zone_pivotlight 的 ambient [rays]。

## 9：熔脊 0053 岩脊下緣的直邊（86d459c）

- 原因：離地板遠的地方，兩段邊的分類在那裡換手，換手的線剛好是直的；架子上的岩塊也是沿那條線切的。
- 修法：terrain_relief.js raggedPoolEdge（主題的 `relief.ragged`，只有熔脊設）。在壓大石之後做，熔溝離交界 2.5 單位內照雜訊長出參差的岩塊。
- 測試：hd2d_zone_kilnridge。改之前有 11 間房有直線，0028 最長 20 單位。
- 快照：
  - scenes.json：ambient:crowd、scenery:crowd、shade:crowd；
  - zone_lavaland：ambient、scenery、shade。

## 7：靛痕庭 0007／0008 的拱橋（cd85763、63c14a5）

- 原本拱橋就有橋面、欄杆、柱子和橋墩，只是離地板 15–20 單位，被景深糊成一團。
- 現在構件的像素不套景深：three_post.js 設 coc 0，post_desc.js cocAt 的 `structure` 是同一條規則。
- 扶手改用亮一階的木頭 `MATS.rail`，從上面看跟橋面分得開。
- 測試：hd2d_light_post、hd2d_surfaces。快照：zone_ink 的 scenery [structures]。

## 6：重畫（2537bf5，只做了暮穗林的樹）

- tree_sprites.js 現在自己畫樹（舊畫面照舊用 props.js）：
  - 分叉的樹幹，有樹皮紋、張開的根、受光的左緣；
  - 葉簇有葉片紋理，左上一圈暮色的暖亮邊，下緣垂下葉梢；
  - 整棵樹一圈外框；原本樹冠外那圈散落的點拿掉了。
- 每個變體的格大小與腳底不變，所以擺法、遮擋、淡出都不變。
- 舊畫面指紋：39 間房相同。精靈表：`sheet_6_duskhusk_trees_{before,after}.png`。
- **沒做**：五間特殊首領房的補滿岩石與地標卡。見最後一節。

## 效能（非正式，M3 Pro、量測頁 `?view=hd2d&auto=1`）

一般戰鬥 5.61、首領戰 4.66、敵人多 6.6 ms（平均畫一幀），都在 1.10 的 8.7／6.4／9.4 以內。

## 給協調者

- **證明**：重構的位元組相同證明是對 6e576a6 重做的：498 個指紋 0 個不同，場景快照逐檔相同。
- **決定 34**：合併時照留 BASE_PLANE 為 "down" 的三區。
- **合併之後的快照**：之後各修正改到的鍵，在上面各節與各 commit 訊息裡。
- **沒做完的**：#6 只重畫了暮穗林的樹。五間特殊首領房的補滿岩石（scenery_kit.js paintRock＋stonePal）與地標卡（區域包舊畫面主題的 props 畫法，新舊畫面共用）都沒重畫。要重畫，得在 HD-2D 專用的檔裡另寫畫法，舊畫面才不會跟著變。預算不夠，沒有開工。
- **#3**：補充包的牆面約八成五到九成在平的那一圈（1.5 單位）以內，所以大部分的邊照舊。只有牆面更遠的那一成到一成五會往後退。
- **#14 的假設**：特殊首領房的世界用寂鐘原的區域參數建（`SPECIAL_BUILD_ZONE`）。
- **測試的小差別**：hd2d_scene.test 的 describe 沒有換成共用的 describeView，因為它用的視窗大小不同，換了快照會變。
- **使用者可能要看的**：
  - 熔脊參差的熔溝邊（`after_9_*`）；
  - 暮穗林新樹（`sheet_6_*`、`after_6_*`）；
  - 樞光庭沒有光柱（`after_11_*`）。
