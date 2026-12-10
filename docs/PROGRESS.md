## 2026-12-11 版本 1.20：HD-2D 合併進 main、推上線

- 使用者說合併進 `main`、推到線上版、寫 1.20 更新日誌（附幾張前後對比圖）。`package.json` 1.20.0；`hd2d` 快轉合併進 `main`（main 從 1.10 之後沒有新 commit）。
- 對比圖：用刪舊畫面之前的那一版（82189fc，左 1.10、右新畫面都還在）重拍 50 張截圖集（`docs/img/hd2d/zones_compare/`，之前那批是第六輪之前拍的）；挑 6 張裁掉標題列放 `docs/img/release/1.20/`，更新日誌直接引用。
- 更新日誌在 GitHub Releases `v1.20.0`。
- 同一天：**傷害數字收成一份**（使用者要求）：`event_fx.js` 的 `vfx.number` 經 `fx_layer.js` 的 `onNumber` 直接交進覆蓋層 `store.number`；`overlay_events.js` 的數字與顏色規則、`vfx.js` 自己存的數字刪掉。場景描述快照（含覆蓋層的數字）沒變；`npm test` 1770 通過。更新日誌的對比圖換成每區一張戰鬥房（8 張，`docs/img/release/1.20/`）。

## 2026-12-11 HD-2D G 段：#50 預設改新畫面、刪舊畫面與試作（分支 `hd2d`）

- 不加參數就是新畫面；`?view` 參數拿掉（`src/render/create_view.js` 只建 HD-2D）。區域場景頁只剩新畫面一格（截圖集裡 G 段之前拍的圖保留 1.10 的左半）。
- 刪掉：`renderer.js`、`post.js`、`lighting.js`、`fx_bridge.js`、`draw_world.js`、共用檔裡只給舊畫面的畫法（清單在 `docs/hd2d/G1_DEFAULT_VIEW.md`）、試作 `demos/hd2d/` 與 `tools/hd2d/export_room_scene.mjs`、`tests/render_rig.mjs`、`tests/render_update.test.mjs`。
- 拿舊畫面當答案的四個測試先把 1.10 的輸出凍結成 `tests/hd2d_1_10/`（畫面回饋、預警時機）與測試裡的數字（頭頂高度、螢火蟲的光）。`buildGround` 的假畫布＝`tests/canvas_rig.mjs`。
- 沒有 WebGL 時讀取畫面上說清楚（`loading.noWebgl`）。
- 文件：`docs/ARCHITECTURE.md`「畫面」（新畫面的結構、新增特效／敵人／區域的步驟、效能怎麼量）；`FX_PIPELINE`、`ZONE_PACK_GUIDE`、`VISUAL_STYLE`、`D1_ZONE_RECIPE`、檔案地圖跟著改。
- `npm test` 1770 通過 0 失敗；`src/sim`、`src/run`、`src/net`、`src/vendor`、事件、單人／回放基準、事件／特效快照都沒動。量測 4.74／3.77／4.81 ms（1.10：8.7／6.4／9.4）。
- **下一步**：問使用者要不要合併進 `main`、推送、寫更新日誌；「發現了但這次沒做」的清單（1.10 有、新畫面沒有的架式青光／護盾圈／殘影、飄落的葉子、假斜視資料路徑…）在 `docs/hd2d/G1_DEFAULT_VIEW.md`，等使用者挑。

## 2026-12-10 HD-2D F 段：#48 小框預覽／多人客端／標題、#49 效能收尾（分支 `hd2d`）

- **#48**：圖鑑與大廳的小框預覽在 `?view=hd2d` 時也是新畫面（`create_view.js`、`view.js` 的小框模式：大小跟著畫布、拉近、不出過場疊層、覆蓋層跟著框走）；多人客端不用改，兩個分頁實測客端打完一間房、沒有錯誤；場景描述快照多一個多人場景 `tests/hd2d_scene/coop.json`（含「跟房主同一刻一致」）；標題本來就是主畫面在畫。three.js 後端同一間房沿用地面與景物網格（圖鑑換記憶 159 → 7 ms）。反覆切換幾何、貼圖、著色器、記憶體都穩定。筆記 `docs/hd2d/P1_MP_BOX_TITLE.md`。
- **#49**：最終 4.6／3.8／4.9 ms（1.10：8.7／6.4／9.4；舊畫面同一時段 8.1／5.9／8.9）；進房 187／151／290 ms（舊畫面 133／151／475，暮穗林多的是第一次的著色器）。長時間遊玩貼圖集會一直長 → 換房時超過 3 頁清掉重畫（`ATLAS_KEEP_PAGES`），143 間房三圈都穩定。筆記 `docs/hd2d/P2_PERF_FINAL.md`。
- `src/sim`、`src/run`、`src/net`、`src/vendor`、事件、所有基準都沒動；`npm test` 全過。
- 使用者看過後回報兩個 bug（2026-12-10）：房門的符文圈間隔太大 → 改回 1.10 的每 3.2 格；小頭目登場的雷鳴破圖（照高度切兩層把閃電與火花攤平成方塊）→ 雷鳴新畫面整張立起來（`fx_placement.js` 的 `PAINT_PLACE`）。量測頁約 5.1／4.0／5.0 ms（機器比較忙的時段，模擬一步也變慢）。
- 壓力場景（量測頁 `&scene=stress`，40 隻敵人＋四個技能連發）：新畫面 18.1／18.4 ms、舊畫面 27.5／27.4 ms（快約三分之一；兩邊都超過 16.7 ms）；新畫面特效佔六成，最貴的是砸地。
- **下一步：G 段（#50 預設改新畫面、刪舊畫面）——使用者 2026-12-11 說可以了（「下個 session 做 G 收尾」）**；合併進 `main`、推送、更新日誌仍要另外問。接手先看 `docs/HD2D.md`「目前的目標」與 #50 的內容。

## 2026-12-10 HD-2D 第六輪：照全房間視覺包量測的地形與擺件（分支 `hd2d-v6`）

- 使用者不滿意第五輪的成果，給了新的全房間視覺包（249 間）；決定 35–41 在 `docs/HD2D.md`「第六輪」。做法、規則、測試、工具在 `docs/hd2d/V1_MEASURED.md`。
- 190 間原生房改成量測的地形＋視覺包的植物（區域色盤畫）；區域做好的物件、地標、大石、橋照留（決定 40）；正南邊只把蓋進地板的縮小（決定 41，使用者修正兩次）；範圍外照附近的植物補滿。59 間既有房間一個位元組都沒變。
- 使用者指出的不精緻：地板黑描邊（沒了）、一階一階的台地與尖三角（量測地形＋平滑明暗）、礦潮穴的橋太大疊在一起（只往外接 0.75）、樹冠被切成直邊（畫筆留白再切）。
- `src/sim`、`src/run`、`src/net`、`src/vendor`、事件、單人與回放基準、事件／特效快照都沒動；舊外觀的測試退役（`tests/hd2d_retired.mjs`）、場景描述基準重寫。`npm test` 1729 全過。
- 249 間檢查表 `docs/hd2d/v6_room_checklist.csv`：既有 59 保留、量測 190 自動驗過、0 有問題；**剩下：逐房看畫面、各區細部美術**。截圖比對使用者要求時才做。
- 之後：視覺包的草改成散開的草簇（原本一排平行直線、被外框步驟換成黑色）；礦潮穴試點（一個代理）做完合併：岩層、裂開的岩板、看得到形狀的深處、穴菇（V1_MEASURED「各區的細部美術」）。`npm test` 1735 全過。
- 其他七區各一個代理同時做完、合併（`V1_MEASURED.md`「各區的細部美術」）；新選項：寂鐘原 `measured.floorPixel`、風桅群島 `marginFill`／`noFlip`、霜燧峰 `measured.meshLake`（冰原的湖）。`npm test` 1770 全過、59 間既有房間不變、每幀 4.92／4.37／5.01 ms。
- 使用者決定三項都留（決定 42）：風桅群島的雲海、暮穗林的發光淡青菇、靛痕庭的庭園松。
- **下一步**：使用者決定 `hd2d-v6` 何時合併進 `hd2d`；要改共用部分的剩下幾項（樞光庭 0054 地板外緣階梯狀、景深糊掉矮石柱與熔脊 0053 的高台、視覺包範圍外 12 單位的邊）。

## 2026-12-10 HD-2D 審查修正（R9）＋基準面一律往下（決定 34）

- 分支 `review-fix-r9` 合併進 `hd2d`（818acec）；決定 34（6e576a6，協調者直接改）：礦潮穴、熔脊、寂鐘原首領房的基準面照補充包往下。`src/sim`、`src/run`、`src/net`、`src/vendor`、事件、所有基準都沒動；`npm test` 1761 通過。
- 程式審查（`/code-review`，從 6c11c4a 起）兩軸：標準＝八區各寫一份共用的輔助函式（頂點索引、splitBig、nearSlope、首領房的一圈、丟掉不合的立牌、rimFill…）、新檔檔頭太長；規格＝牆沒照補充包量到的位置、21:9 與縮放範圍沒自動測、「建場景不動模擬」只測兩區、暮穗林的樹沒重畫、拱橋看不出是橋、靈薄獄螢火蟲光。全部修了（逐項在 `docs/hd2d/R9_REVIEW_FIXES.md`），除了五間特殊首領房的補滿岩石與地標卡沒重畫。
- 截圖集重拍見 `docs/img/hd2d/zones_compare/`；修正前後截圖 `docs/img/hd2d/review_fix/`。

## 2026-12-10 HD-2D 重做：#44、#45

- 分支：`hd2d-r44-hushbell`（#45 的工作樹分支先合進它），一起合併進 `hd2d`（083c102；票不關、等使用者看）。`src/sim`、`src/run`、`src/net`、`src/vendor`、事件、所有基準、共用的 `src/render/hd2d/` 與 `tools/` 都沒動；這一筆只把兩份筆記結尾的「給協調者」整合進 `docs/HD2D.md`（進度、「重做（第五輪決定之後）」的決定、「暫停點」標成做完）與 `CLAUDE.md` 檔案地圖。
- **#44 寂鐘原重做**：補充包 V2 逐邊分類——往上的牆＝風化粗岩台地、低障礙＝矮石緣、真落差的往下的崖＝石台旁低一層的灰燼地＋鏡頭那一側的架子（只有首領房的基準面當沒判定）、沒支撐＝深色空洞；大石壓進地形、矮石牆／碎牆／破碎石台／碎地板是 3D 石塊；立牌全部重畫（灰枯樹、灰粉枯灌木、荊棘、切片岩、灰岩、斷柱、拱、骨質尖塔）；`npm test` 1712 通過；量測頁廢墟 0140 5.1–8.6 ms、首領 0128 16.0–16.3 ms（同舊做法）；截圖 `docs/img/hd2d/r44/`，筆記 `docs/hd2d/R7_HUSHBELL.md`。
- **#45 樞光庭與特殊首領重做**：首領場地與終局島是虛空裡的島、深色外環、地板高度的亮線當平台外框、虛空裡稀稀的方石柱、大石堆壓進地形、開口環立在升起的石台上、終局刻度柱站在平台邊；立牌全部重畫（這一區沒有植物）；五間特殊首領房照決定 24–26 長地形、出口傳送門移到觸發區靠房間那一邊；三誓斷界者的流程畫面照舊；截圖 `docs/img/hd2d/r45/`，筆記 `docs/hd2d/R8_PIVOTLIGHT.md`。
- **下一步**：照 `docs/HD2D.md`「暫停點」——重拍演示頁截圖集 → 量測 → `code-review`（從 6c11c4a 起）→ 修 → 給使用者看。

## 2026-12-10 HD-2D 重做：#63、#40、#42、#41、#43

- 分支：各自的工作樹分支，已合併進 `hd2d`（票不關、等使用者看）。`src/sim`、`src/run`、`src/net`、`src/vendor`、事件、所有基準都沒動；這一筆只把各筆記結尾的「給協調者」整合進 `docs/HD2D.md`（進度、「D、E 段要回報的決定」新的小標「重做（第五輪決定之後）」）、`CLAUDE.md` 檔案地圖、`docs/hd2d/D1_ZONE_RECIPE.md`。
- **#63 地形補充包 V2**（暮穗林＋靛痕庭 57 間）：逐邊表面分類 → 地形（`tools/hd2d/surface_classes.mjs` → `src/content/scene_surfaces/<區>.js`、手動改 `surface_overrides.mjs`；畫面 `hd2d/surface_codec.js`、`surface_field.js`）；橋／階梯／木樁／船是粗塊 3D 構件（`structures.js`、`three_structures.js`）；測試 `tests/hd2d_surfaces.test.mjs`。筆記 `docs/hd2d/R2_SURFACE_CLASSES.md`。
- **#40 礦潮穴重做**：基準面當沒判定（岩層岩壁）、沒支撐＝深坑、鷹架與橋是木板構件、穴菇叢；筆記 `R3_DARKCAVE.md`。
- **#42 霜燧峰重做**：山壁、架子上的矮雪松、深裂縫、冰湖（共用 `terrain_relief.js` 的 `classLook` 多選用的 `relief.flat: "pool"`／`flatReach`，D1 表格已加一列）、首領房欄杆、首領前廳木橋；筆記 `R4_FROSTFLINT.md`。
- **#41 熔脊重做**：基準面當沒判定（柱狀玄武岩岩脊）、沒支撐＝熔溝（黑殼為主、不發光）、往下的崖不畫熔岩、大岩堆壓進地形；`scenes.json` 只有 crowd 的鍵變；筆記 `R5_KILNRIDGE.md`。
- **#43 風桅群島重做**：基準面往下（低一層的島台）、沒支撐＝雲海的空隙、拱廊石柱整根、立牌全部重畫（風剪松、風穗草、雲苔墊）、土坡頂改成草皮；筆記 `R6_WINDMAST.md`。
- 量測：見 `docs/HD2D.md`「每階段的量測紀錄」最後一列（每幀在 1.10 基準以下）。
- **下一步**：照 `docs/HD2D.md`「暫停點」——#44 寂鐘原、#45 樞光庭與特殊首領的重做做完合併 → 整合它們的「給協調者」→ 重拍演示頁截圖集 → 量測 → `code-review` → 給使用者看。

## 2026-12-09 HD-2D #44、#45、#59、#60、#61、#62：寂鐘原、樞光庭與特殊首領、房間障礙物、高起來的邊緣（樣本）、螢火蟲與光柱、對照頁說明

- 分支：六張票各自的工作樹分支，已合併進 `hd2d`（票不關、等使用者看）。`src/sim`、`src/run`、`src/net`、`src/vendor`、事件、所有基準都沒動。
- **#44 寂鐘原**：擺放資料 `scene_placements/hushbell.js`（5812 個物件）、場景主題 `zone_despair_scene.js`＋`zone_despair_scene_sprites.js`，舊畫面的場景物件畫法搬到 `zone_despair_props.js`（兩套畫面共用）。灰燼荒原四種補滿、鏡頭那一側深色空洞不放立牌、地板小洞蓋上、無舌巨鐘／小鐘架／白布旗；每間 ≤ 1402 個立牌。快照 `zone_despair.json`、測試 `hd2d_zone_despair.test.mjs`。筆記 `docs/hd2d/E5_HUSHBELL.md`。
- **#45 樞光庭與特殊首領**：擺放資料 `scene_placements/pivotlight.js`、場景主題 `zone_special_primus_scene.js`（虛空裡的同心石庭）、五間特殊首領房 `zone_special_arena_scene.js`；三誓斷界者的流程畫面接上新畫面（`hd2d/zone_marks.js`）。快照 `zone_pivotlight.json`、測試 `hd2d_zone_pivotlight`／`hd2d_zone_special_arenas`／`hd2d_primus_flow`。筆記 `docs/hd2d/E6_PIVOTLIGHT.md`。
- **#59 房間障礙物**：`hd2d/room_obstacles.js`——起點房的營火／火盆（底座立牌＋pixelfx 火焰）、地板小洞的樹與石頭（78 個主題沒蓋住的；暮穗林 13 棵）、手做房間的樹石與遺跡柱。測試 `hd2d_room_obstacles.test.mjs`（合併 #60 時加一條：有 relief 的兩區 39 個障礙物立牌全部種上、腳底在地板高度）。筆記 `docs/hd2d/F8_ROOM_OBSTACLES.md`。
- **#61 螢火蟲與光柱**：`hd2d/ambient_desc.js`＋`three_ambient.js`，資料跟 1.10 同一份（`ambient.js` 的 `planAmbient`／`fireflyAt`）；螢火蟲的光進光源清單；靈薄獄裝飾房間關掉。測試 `hd2d_ambient.test.mjs`。筆記 `docs/hd2d/F9_FIREFLIES_SHAFTS.md`。
- **#62 對照頁的說明**：說明從場景主題的 `about` 讀（`demos/hd2d_zones/captions.js` 刪掉）；截圖記拍攝版本（`tools/render_stamp.mjs`、`tools/serve.mjs` 的 `GET /__build`、`demos/hd2d_zones/build_note.js`）。**截圖集還沒重拍**：#60 合併後整批過期，下一步用 `node tools/serve.mjs --save`＋`/demos/hd2d_zones/?mute=1&capture=1` 重拍一次。
- **#60 高起來的邊緣（暮穗林＋靛痕庭的樣本）**：場景主題的 `relief`（`hd2d/terrain_relief.js` 高度規則、`hd2d/relief_kit.js` 零件、`three_scenery.js` 崖面著色器、`scenery_fill.js` 的 `shelf`、`post_desc.js` 的 `light.dof`）。D1 改寫成新的固定做法。筆記 `docs/hd2d/R1_RAISED_TERRAIN.md`、截圖 `docs/img/hd2d/s60/`。
- **合併**：#59／#61／#62 一個分支快轉；#60 合併時衝突在 `zone_forest_scene.js`（`about` 與 `relief` 都留，暮穗林、靛痕庭的 `about` 改寫成高起來的邊緣的樣子）與兩份快照（重產）。快照跟 2a43b15 比：`scenes.json` 是暮穗林的鍵（#59 景物／影子／淡出、#61 `ambient:*` 與每幀光源、#60 景物／影子／`post.dof`／螢火蟲高度）＋`crowd`（#59 熔脊的障礙物、#61）；其他六區的 `zone_*.json` 只有 #59／#61 的改動，`zone_ink.json` 另有 #60。
- 回報的決定在 `docs/HD2D.md`「D、E 段要回報的決定」（#44、#45、#59、#61、#62、#60）。
- **下一步**：使用者看 #60 的樣本（R1「使用者先看這幾個地方」）＋重拍對照頁截圖集；等地圖外觀補充包，照它把 relief 推到其他六區（決定 31）；補充包與決定 24 的衝突要使用者決定。

## 2026-12-09 HD-2D #41、#43：熔脊、風桅群島的場景

- 分支：兩張票各自的工作樹分支，已合併進 `hd2d`（票不關、等使用者看）。`src/sim`、`src/run`、`src/net`、`src/vendor`、事件、所有基準都沒動；兩區的快照是新檔 `tests/hd2d_scene/zone_lavaland.json`、`zone_sky.json`。**`tests/hd2d_scene/scenes.json` 只有 `crowd` 的 9 個鍵變了（#41，照設計：crowd 是熔脊的房間）**，其餘 233 個鍵合併後逐鍵比對一樣。
- **#41 熔脊**：擺放資料 `src/content/scene_placements/kilnridge.js`（27 間）、場景主題 `zone_lavaland_scene.js`＋像素圖 `zone_lavaland_scene_sprites.js`（玄武岩堆切成 3.2 單位的塊夾尖柱、燒焦的枯樹、火棘叢、木桶木箱；熔溝的斷崖（黑殼＋暗橙熔流）、暗玄武岩的土坡、帶暖色的霧；地標：起點的冷灰舊窯、商人房的鐵鉤燈箱（唯一發光）、首領房斷續的破爐環）。舊畫面主題 `zone_lavaland_theme.js` 的色盤與三個地標畫法加 `export`。測試 `tests/hd2d_zone_kilnridge.test.mjs`；`hd2d_scene.test.mjs`、`hd2d_scene_theme.test.mjs` 各改一條（熔脊現在有景物與自己的地形貼圖）。筆記 `docs/hd2d/E2_KILNRIDGE.md`、截圖 `docs/img/hd2d/e41/`。
- **#43 風桅群島**：擺放資料 `scene_placements/windmast.js`、場景主題 `zone_sky_scene.js`＋像素圖 `zone_sky_scene_sprites.js`（浮在雲上的島：島岩、星石、被風吹斜的高地樹、石板、斷桅、雲堤與雲海；首領房的斷桅一圈、起點的風旗與風燈；浮空的不畫）。舊畫面 `zone_sky_props.js` 的 `paintMast`、`paintCloud`、`paintWindLamp` 加 `export`。測試 `tests/hd2d_zone_sky.test.mjs`。筆記 `docs/hd2d/E4_WINDMAST.md`、截圖 `docs/img/hd2d/e43/`。
- 共用檔：`tests/hd2d_placements.test.mjs` 的 `COMMITTED` 一區一行，現在有 inkcourt、frostflint、darkcave、windmast（`minTall: 90`）、kilnridge；「高的實心物件站在可走格上」跳過底部離地 > 1.5 的（#43）。
- 回報的決定在 `docs/HD2D.md`「D、E 段要回報的決定」。
- **下一步**：E 段剩下的區（#44、#45）照 D1 的步驟；`padOutline`／`snowCap`／`mossCap` 與晶簇的畫法之後可以收進 `scenery_kit.js`。

## 2026-12-09 HD-2D #40、#42：礦潮穴、霜燧峰的場景

- 分支：兩張票各自的工作樹分支，已合併進 `hd2d`（票不關、等使用者看）。`src/sim`、`src/run`、`src/net`、`src/vendor`、事件、所有基準都沒動；`tests/hd2d_scene/scenes.json`、`zone_ink.json` 沒變，兩區的快照是新檔 `tests/hd2d_scene/zone_darkcave.json`、`zone_snowmountain.json`。
- **#40 礦潮穴**：照 D1 的固定做法——擺放資料 `src/content/scene_placements/darkcave.js`（28 間）、場景主題 `zone_darkcave_scene.js`＋像素圖 `zone_darkcave_scene_sprites.js`（石筍、礦晶簇（青紫白發冷光）、岩石、礦架、鐵籠、坑道支架；黑色深坑的斷崖、濕石夾礦脈的土坡、暗青灰的霧；地標：起點的採掘棚、商人房的黃銅秤、首領房外圍塌陷礦井（南邊不放））。測試 `tests/hd2d_zone_darkcave.test.mjs`。建景物每間 3–69 ms；量測頁戰鬥房 7.8 ms／進房 477 ms、首領房 6.6 ms／進房 435 ms（非正式）。筆記 `docs/hd2d/E1_DARKCAVE.md`、截圖 `docs/img/hd2d/e40/`。
- **#42 霜燧峰**：擺放資料 `scene_placements/frostflint.js`、場景主題 `zone_snowmountain_scene.js`＋像素圖 `zone_snowmountain_scene_sprites.js`（積雪岩、冰晶與黑曜石晶簇、圖騰柱、冰塊、柴堆、木桶；土坡補滿積雪雪松、斷崖底下霧裡的雪松；首領房外圍冰岩冠、起點的矮石避風牆）。測試 `tests/hd2d_zone_snowmountain.test.mjs`。建景物每間 3.5–55 ms；量測頁戰鬥房 5.8 ms、首領房 8.1 ms（同時段靛痕庭首領房 5.3）、進房 280／410 ms。筆記 `docs/hd2d/E3_FROSTFLINT.md`、截圖 `docs/img/hd2d/e42/`。
- 共用檔：`KIND_RULES` 多一條 Stal＋數字＝stalactite（#40）；`tests/hd2d_placements.test.mjs` 的 `COMMITTED` 有 inkcourt、frostflint、darkcave，「高的實心物件站在可走格上」跳過比一格還細的物件（#42）。直方圖 `sod_hd2d_notes/zone_objects_<區>.md` 合併後重跑過。
- 回報的決定在 `docs/HD2D.md`「D、E 段要回報的決定」。
- **下一步**：E 段剩下的區（#41、#43–#45）照 D1 的步驟；冰晶／礦晶簇的畫法之後可以收進 `scenery_kit.js`。

## 2026-12-09 HD-2D #39：區域場景的固定做法＋靛痕庭

- 分支：工作樹分支（從 `hd2d` 6c11c4a 開，待協調者合併；票不關）。`src/sim`、`src/run`、`src/net`、`src/vendor`、事件、所有基準與快照都沒動；`tests/hd2d_scene/scenes.json` 一個鍵都沒變，靛痕庭的快照是新檔 `tests/hd2d_scene/zone_ink.json`。
- **擺放工具**：`tools/hd2d/scene_placements.mjs`（＋`scene_placements_core.mjs` 純函式）把規格包任何一區的碰撞物件轉成 `src/content/scene_placements/<區>.js`（種類、佔地、朝向、頂端／底部高度；不轉網格多邊形）；8 區的分類統計寫到 `sod_hd2d_notes/zone_objects_<區>.md`。測試 `tests/hd2d_placements.test.mjs`。
- **場景主題**：`src/render/zone_packs/` 的區域包多一個 `scenes` 表（`ZONE_SCENES`）；`src/render/hd2d/scene_theme.js`（介面、`sceneOf`、預設地形貼圖）、`scenery_fill.js`（原本的種樹，變成通用的補滿）、`placed.js`（擺放資料 → 立牌）。暮穗林搬到 `zone_forest.js`＋`zone_forest_scene.js`，畫面不變。測試 `tests/hd2d_scene_theme.test.mjs`。
- **靛痕庭**：`zone_ink.js`、`zone_ink_scene.js`、`zone_ink_scene_sprites.js`＋通用畫法 `src/render/sprites/scenery_kit.js`（岩石、石碑、柱子、柵欄；`PixelBuffer.polygon`）。`atlas_strip.js` 一排放不下時換排。測試 `tests/hd2d_zone_ink.test.mjs`＋各區共用規則 `tests/hd2d_zone_rules.mjs`（`hd2d_terrain.test.mjs` 的幾何工具搬過去共用）；`tests/arena.mjs` 的 `zoneArena` 多 `room`。
- 量測頁 `demos/perf/` 多 `&zone=&room=`（任何一區的任何一間）與 `&look=1`（只看）；`tools/hd2d/zone_scene_bench.mjs` 量每間房建景物的時間。
- 加一區的步驟、做法、坑、數字：`docs/hd2d/D1_ZONE_RECIPE.md`；截圖 `docs/img/hd2d/d39/`；回報的決定在 `docs/HD2D.md`「D、E 段要回報的決定」。
- **下一步**：協調者合併後 E 段（#40–#45）照 D1 的步驟，一次兩區。

## 2026-12-09 HD-2D #58：草叢回來了（新畫面不見的草叢）

- 分支：工作樹分支（從 `hd2d` c0fb167 開，待協調者合併）。`src/sim`、`src/run`、`src/net`、`src/vendor`、事件、所有基準與快照（除了 `tests/hd2d_scene/scenes.json` 多 5 個鍵）都沒動。
- **共用的擺法**：新檔 `src/render/ground_plan.js`（`planGround`、`gridField`）＝地面圖的細節、草叢、樹冠、陽光光池放在哪裡，純資料、不碰畫布；`ground.js`／`ground_grid.js` 改成照它畫（`paintMarks`）。新檔 `src/render/tuft_look.js`＝草叢的顏色（區域主題）、陽光下、草葉像素；`draw_world.js` 的 `drawTufts` 改用它。**舊畫面不變**：臨時腳本用 `tests/render_rig.mjs` 對 105 間房（暮穗林全部、各區前 3 間、59 間手做房間）比地面圖的每一筆畫布呼叫、像素、草叢／樹冠／光的雜湊、`drawTufts` 的呼叫，改前改後全部相同。
- **新畫面**：`src/render/hd2d/clutter.js`（景物的地面小物 `scenery.clutter`，進房建一次；每一種草叢一格放進貼圖集）、`three_clutter.js`（一個 InstancedMesh，擺動與英雄推開在著色器裡、每幀只改 uniform）、`atlas_strip.js`（樹與草叢共用的「貼圖集的格抄成小貼圖」）；`depth_rule.js` 多 `CLUTTER_LIFT`／`clutterDepth`（地板之上、同一點的角色之下）；`view.js` 把畫面時間與焦點英雄交給後端（不在場景描述裡）。選立牌；每個區域都有草叢。
- 測試：新 `tests/hd2d_clutter.test.mjs`（7 個，含「擺法釘在改之前的數字」）；`hd2d_scene.test.mjs` 多驗草叢。`scenes.json` 重產：原本 237 個鍵一個沒變，多 `clutter:*` 5 個鍵。
- 截圖（舊／新並排）`docs/img/hd2d/fix58/`；效能（dpr 2、畫布 2048×1536，跟 c0fb167 交錯量）每幀與進房都在雜訊裡。施工筆記 `docs/hd2d/F7_GRASS.md`（含給 #39 的做法）。

## 2026-12-09 HD-2D #52：暮穗林地形（立牌在牆上面、小島升高、上方的牆破圖）（使用者看過 C 段的回饋 6、7、8）

- 分支：工作樹分支（從 `hd2d` 開、已合併最新的 `hd2d`，待協調者合併）。只動新畫面（`src/render/hd2d/` 的地形、景物、深度、後製）＋`ground_grid.js` 多回傳 `floorMask`（舊畫面畫法不變）；`src/sim`、`src/run`、`src/net`、`src/vendor`、事件、基準與快照（除了 `tests/hd2d_scene/scenes.json`）都沒動。
- **立牌被牆蓋住**：3D 深度下坡頂與後仰的樹冠比坡腳的人離鏡頭近。改成**地面深度**（新檔 `src/render/hd2d/depth_rule.js`）：地形與樹寫進深度的是正下方地面那一點，立牌照舊是腳底 → 前後只看南北（＝1.10 的 sortY）。後製用 `pointFromDepth` 還原世界位置（樹交在後仰的樹平面上，景深照每棵樹自己的腳底）；景物淡出用同一份規則。
- **小島是坑**：`riseMask` 把南邊還有地板的地方也判成鏡頭那一側的斷崖。改成只有外緣往下掉；被包住的區塊（`terrain.js` 的 `enclosed`）升高、種窄的樹。使用者的附圖 2＝暮穗林・戰鬥 16（`room.spec_0173`）的小島。
- **上方的牆亂、破圖**：地形貼圖邊緣那一圈對錯半格（每格一塊 4×4 黑洞）；地面預繪的牆色貼到坡腳變一條深色帶（換成苔地）；3D 深度下前後相鄰的樹亂排（改地面深度後南邊一定在前）。
- 測試（`tests/hd2d_terrain.test.mjs`，暮穗林每間房＋首領前廳）：立牌不被地形與北邊的樹蓋到、南邊的樹在前、小島升高、`pointFromDepth` 來回；用舊規則跑是紅的（4027 個點被蓋、20 對樹排錯）。`hd2d_occlusion` 換了「沒有樹蓋到」的那一點（原本在牆裡）。`scenes.json` 重產：237 個鍵變 5 個（三個房間的地形雜湊、兩個影子；樹的數量、每幀的鍵都沒變）。
- 截圖：`docs/img/hd2d/fix52/`（使用者的兩張圖、25 間房＋首領前廳的 before／after、小島）。
- 效能（非正式，畫布 2480×1860、跟改之前交錯量）：每幀與進房都跟改之前一樣。中間有一版合成多 0.3 ms（每個非地形像素都先往下找腳底），改成樹在場景 alpha 寫記號、直接算交點後消掉。
- 合併注意：`three_post.js` 的合成跟 #51 同一段，合併 `hd2d` 時手動合過（保留自發光那一層＋加上深度還原），整套測試全過。施工筆記 `docs/hd2d/F2_TERRAIN_FIXES.md`。

## 2026-12-09 HD-2D #57：絕望首領環弧踐踏——預警＝真正判定、英雄當成一個點（使用者核准的模擬改動）

- 分支 `hd2d`（工作樹，待協調者合併）。使用者看過 `/demos/hd2d_despair/` 後決定「1+A」：**使用者決定（2026-12-09，跟規格不同）**。
- `src/sim/batches/zone_despair_kit.js` `arcDonutTelegraph`：不再壓扁 0.8，小矩形放在真正的環上（補了外緣接縫、層與層之間、扇環兩端的縫；塊數沒變）。整個 `src/sim` 只有 `stompGlobal` 呼叫它。
- `src/content/batches/zone_despair.js` `stompGlobal.heroAsPoint: true`＋`zone_despair_boss.js` `globalStompHit`：英雄用半徑 0 判定（腳在環裡才算）；**怪物照舊算自己的半徑**（怪物不躲，改了會動到首領戰節奏）。
- 重寫的基準：`tests/event_snapshots/feedback.json`、`sound.json`、`tests/fx_snapshot/resolved.json`，每個檔只差 `enemy:enemy.despair_azurak` 一個鍵（加 `#counts` 的同額總數）。圖鑑預覽世界改前改後逐 tick 比：10 個情境 8 個一樣；另外 2 個第一個不同是這一招的預警形狀、第一個非畫面的不同是這一招少打到英雄一次（之後是連鎖）。單人基準、goldens、事件樣本、場景描述快照沒變。
- 對照頁：預設就對得上；英雄站在「身體蓋到環、腳在環外」；開關改成「看改之前的預警」。截圖 `docs/img/hd2d/fix57/despair_stomp_pattern2.jpg`。
- 測試：`zone_despair` 多 3 個（站在兩圈之間、腳進環、怪物照舊、預警＝判定 6 個圖案），`hd2d_despair_page` 改成新擺法。筆記 `docs/hd2d/F6_DESPAIR_STOMP.md`；`docs/zones/despair.md` 標了偏離規格。
- 舊畫面：這一招的環看起來變成真的圓（舊畫面圓形預警自己壓扁、矩形不壓），記著不處理（舊畫面 G 段刪）。

## 2026-12-09 HD-2D #53：quake-ring 貼地＋特效 30 fps＋門線符文圈改少（使用者看過 C 段的回饋 2、3）

- 分支 `hd2d`（工作樹，待協調者合併）。只動新畫面；舊畫面、`src/sim`、`src/run`、`src/net`、`src/vendor`、事件、特效解析快照與所有基準都沒動。
- **quake-ring 浮起來的原因**：擺法、高度都對；是貼地那一塊前後拉長 1 ÷ 0.6（一像素的裂縫、側視的石塊被拉成直立的方塊）＋石塊、碎石、塵土的「往上」平鋪後變成往北（像素重心偏北 0.13 個判定半徑）。**做法**：模組認得畫的時候的 `part: "ground"`＋`sq`（同 earth-spike），裂縫照 sq 1 直接畫成真的圓、石塊不往上畫；新的特效事實表 `FX_FLATTEN`（`fxFlatten`），`layersOf` 對它不再拉長。對照頁並排截圖 `docs/img/hd2d/fix53/`。
- **一次性特效 30 fps**：`fx_paint.js` 的 `hold`（畫面時間切 1/30 秒、同一格抄上一次畫好的那一塊、編號單雙錯開半格）；`createHd2dView({ fxHold })` 預設開，量測頁 `&fxhold=0`、`fx_paint_bench.mjs --nohold` 對照。
- **門線符文圈**：`createRoomFx(rc, { runeSpacing })`，新畫面 `DOOR_RUNE_SPACING` 5（1.10 是 3.2；暮穗林戰鬥房 66 → 44；量測時用的是 6，差別在雜訊內；關著的門沒在瀏覽器看過）。
- 量測（非正式，`&res=2048`，同時段改之前另一個埠交錯量）：8.72／9.08 → **6.84／7.62**、6.48／7.19 → **5.50／6.05**、9.15／10.7 → **8.02／8.22** ms；特效那一段少約 35%。
- 新測試 `tests/hd2d_fx_hold.test.mjs`；`hd2d_fx`（地裂）、`fx_placement`（`FX_FLATTEN`）、`hd2d_room_objects`（新畫面間距、舊畫面 3.2）各多一項。施工筆記 `docs/hd2d/F3_QUAKE_FX_PERF.md`。
- 沒修（記著）：大的貼地特效超出地板、蓋到斷崖外面時浮在半空（貼地網格固定在 y＝0.02）。

## 2026-12-09 HD-2D #51：光照的自然度（整體）

- 分支 `hd2d`（工作樹分支，待協調者合併）。使用者回饋：光照不自然、太亮、普攻打到一大圈光、傳送門過亮、女武神 R 把英雄蓋成一團白。
- 診斷（同一個 tick 跟舊畫面讀回畫面量亮度）：沒有特效時新畫面跟 1.10 一樣亮（地板 92.7 對 92.9），**常數不是原因**；是 #36 的 `markUnlit` 把特效的光那一半當成「不受光」——底下的地面、英雄跟著不受光，泛光又拿整個顏色去泛。只拿掉那一項泛光就掉到比 1.10 暗，所以歸因清楚。
- 改法（只動 `src/render/hd2d/three_post.js`、`post_desc.js`、`fx_mesh.js`、`three_scene.js` 的呼叫處）：照 1.10 分成受光的顏色與自發光——光那一半、預警外框、地面記號的光 `markEmissive` 畫到另一張共用深度的自發光貼圖；合成＝顏色 × 光＋自發光；泛光＝自發光 × 0.75＋很亮的地方 × 0.45。`markUnlit` 刪掉。手感常數收在 `post_desc.js` 的 `LOOK`（數字同 1.10）。
- 結果：普攻打到中央亮度 144 → 111.6（1.10 111.4）、R 雷擊 156 → 119.6（1.10 119.6）、商人房 ≥200 比例 1.21% → 0.54%（1.10 0.61%）。截圖 `docs/img/hd2d/fix51/`（一般房、普攻、R、商人房、首領房：舊畫面／改之前／改之後）。
- 效能：量測頁交錯量改之前／改之後（這次窗格顯示著、dpr 2、2480×1860），慢的對慢的在雜訊裡；多一張全解析度貼圖約 18 MB。
- 測試：新 `tests/hd2d_light_split.test.mjs`（3 個）。舊畫面、`src/sim`、`src/run`、`src/net`、`src/vendor`、事件、所有基準與快照都沒動。
- 決定與留給 #56 的：`docs/HD2D.md`「修正輪的決定」；施工筆記 `docs/hd2d/F1_LIGHTING.md`。

下一步：#56（個別招式與發光體的亮度：R 雷擊最亮那一幀、立起來那層閃電的粗直光、傳送門本身）。

## 2026-12-09 HD-2D #54：絕望首領環形預警的對照頁

- 分支 `hd2d`。頁面 `/demos/hd2d_despair/?mute=1`（`demos/hd2d_despair/`）：寂鐘原首領房的真的模擬，直接放環弧踐踏（固定 14 個圖案之一），新畫面畫模擬放的預警；上面疊真正判定（`hitsArcDonut`）的框線、差異格點、半徑標示；可以把預警換成不壓扁的樣子、點地面放英雄、播放／單步／重放。`window.__despair.show(圖案, tick)` 給分頁藏著時檢查。
- 結論：只有 `stompGlobal` 用 `arcDonutTelegraph`；整圈的環南北向畫出來是真正的 0.8 倍（8–12 → 南 6.4–9.8），內半徑 0 的實心圓對得上；外緣最多短 2.3–5.7 格。（頁面拿掉推鏡無敵、只打一波；第一波被推鏡無敵蓋掉是已知的設計。）
- 新測試 `tests/hd2d_despair_page.test.mjs`（5 個）。`src/` 一行都沒動；快照、基準沒動。截圖 `docs/img/hd2d/fix54/despair_ring_pattern2.jpg`。筆記 `docs/hd2d/F4_DESPAIR_PAGE.md`。

下一步：使用者看頁面，決定要不要改模擬（不壓扁）。

## 2026-12-09（晚）HD-2D：A、B、C 段做完，等使用者看

- 分支 `hd2d`（沒有推送、沒有合併）。#29–#38、#46、#47 全部關掉，加一輪效能優化（S13）。`npm test` 1517 通過。
- 從 1.10 起累計：`src/sim`、`src/run`、`src/net`、`src/vendor`、單人基準、goldens、事件快照一行都沒變；特效解析快照只重寫一次（#34，只多擺法欄）。
- 效能（預覽分頁藏著、dpr 1，用 2048×1536 的視窗模擬 1024×768 dpr 2）：新畫面 5.1–6.6／4.1／5.4 ms，同時段舊畫面 10.4–10.6／5.8–6.0／8.6–8.8 ms；1.10 標準 8.7／6.4／9.4。
- 給使用者看的：`?view=hd2d` 的暮穗林、對照頁 `/demos/hd2d_fx/?mute=1`、截圖 `docs/img/hd2d/segment_c/`、`docs/HD2D.md`「C 段收尾要回報的決定」。

下一步：使用者看過後，點名要改的另開修正票；之後 D 段（#39）。

## 2026-12-09 HD-2D S13：效能優化（C 段收尾）

- 分支 `hd2d`。過關：量測頁三個場景（預設＝景深＋影子開、全解析度 2048×1536）**4.97–6.82／4.01–5.42／5.22–7.59 ms**，1.10 是 8.7／6.4／9.4；改之前同時段 11.2／5.9／8.6（慢的對慢的：→ 6.5–6.8／5.1–5.4／7.3–7.6）。95% 一般戰鬥 19.5 → 9.2–14.5。
- 原因（node 回饋迴圈 `tools/hd2d/fx_paint_bench.mjs` 找到的）：關著的房門線上的符文圈（`arcane/rune-circle`，平均 4.6 個、每個每幀 0.66 ms）占一般戰鬥特效頁的六成。
- 做法：`src/render/hd2d/fx_loop_cache.js` 循環特效的畫面快取（時間切成 30 格／秒、花紋 2 種、淡出的不記；`fx_store.js` 標 `pure`／`stopped`、`fx_paint.js` 抄回）；內部解析度改成裝置全解析度、最寬 2480（`RENDER_W`）；景深與泛光的模糊照參考寬 1240（`three_post.js` 的 `POST_REF_W`；比 1240 寬時取亮部 4×4 個取樣）。瀏覽器裡改之前／改之後同一幀並排看過。量測頁多 `&res=<寬>`。
- 試過沒採用：每一排架子各傳一塊（上傳量減半但時間沒省）。
- 看得到的差別、每一條決定：`docs/HD2D.md`「C 段收尾要回報的決定」S13 那幾條；量測：「每階段的量測紀錄」最後兩列；施工筆記 `docs/hd2d/S13_PERF_PASS.md`。
- 新測試 `tests/hd2d_fx_loop_cache.test.mjs`（5 個：每個循環特效抄回來的＝直接畫的、同一幀第二個直接抄、30 格／秒、淡出不記、有狀態的不進快取）。舊畫面、`src/sim`、`src/run`、`src/net`、`src/vendor`、事件、快照與基準都沒動；`tests/hd2d_scene/scenes.json` 沒變（快照裡沒有特效）。

下一步：C 段做完，給使用者看（三個場景的數字、對照頁、暮穗林從頭到首領）；要使用者決定的：一次性特效也照 30 fps 畫、門線的符文圈改少（這輪不需要）。

## 2026-12-09 HD-2D #38：房間物件與特殊記號

- 分支 `hd2d`（`?view=hd2d`）。房間物件全部看得到：出口與傳送祭壇的石環、祭壇（台座＋晶核）、礦石、商人、商人的貓、營火柴堆、房間修飾器的道具與祭壇、選項珠與漩渦、遺魂、夢魘之石、伏擊召喚陣、遙憶的幻影、燃燒的樹、靈薄獄外圍結晶是立牌（`src/render/hd2d/room_objects.js`；舊畫面直接畫在畫布上的經 `canvas_cell.js` 的假 2D context 畫進貼圖集，會動的切成固定 12–16 格循環）。
- 房門的荊棘與符文圈、出口傳送門、傳送祭壇、營火火焰、祭壇光柱：舊畫面同一份 `src/render/room_fx.js`（多 export `propFireFx`、`altarBeamFx`），`view.js` 接到 #34 的特效層。
- 特殊記號 `src/render/hd2d/marks_special.js`：幻膚染色、獵人外框（疊在敵人上的衍生立牌）；腳下的環、靈薄獄首領光環、心錨的圈是地面上真的圓（`ground_marks.js`，`three_scene.js` 兩個網格）；頭上的護盾條／菱形／三角／小頭目特技名稱、庇護光圈、聖庇連線、心錨錨鍊、首領餘燼、迷惘邊緣加進覆蓋層的記號表；幻膚／詛咒浮空字、清醒夢橫幅在 `overlay_events.js`。
- 舊畫面：房間物件的畫法從 `draw_world.js` 原樣搬到 `src/render/room_object_art.js`（兩套共用）；`mirage_fx.js`、`hunter_fx.js`、`miniboss_fx.js`、`curse_fx.js` export 小函式。`tests/render_rig.mjs` 錄 400 幀，雜湊跟改之前一樣（逐幀不變）。
- 修了 three.js 的 `_maxInstanceCount`：超過 64 個立牌（特效 32 個）只畫前面那些，靈薄獄房間的英雄與敵人整批消失（`three_scene.js` growAttrs、`fx_mesh.js`；瀏覽器確認）。
- 測試：`tests/hd2d_room_objects.test.mjs`（7 個）；`tests/arena.mjs` 多 `markedRoom`（幻膚／獵人／小頭目／靈薄獄／心錨的房間）、`runRoom`（從真的一局走進某種節點），`arena.test.mjs` 有它們的測試；場景描述快照多 `merchant`、`marked` 兩個場景與 `groundMarks`（跟 hd2d 比只多出口石環的立牌與新鍵）。
- 非正式量測：6.69–10.98／3.63–6.34／5.26–8.82 ms（改之前同時段 6.25–7.03／5.88–6.44／8.24–8.70）；一般戰鬥多的是關著的門的符文圈（1.10 也有）。決定記在 `docs/HD2D.md`「C 段收尾要回報的決定」。施工筆記 `docs/hd2d/S10_ROOM_OBJECTS.md`。
- 沒做：受擊搖晃（recoil）、手做矩形房間的房門、很淡的光暈（< 0.5 進不了格）；浮空字的事件對應跟 `fx_layer` 的 `rc.markers` 重複，之後收成一份。

下一步：協調者合併（`tests/hd2d_scene/scenes.json` 會衝突，重新產生）；C 段收尾。

## 2026-12-09 HD-2D #35：全部技能的對照頁＋混合型特效拆成兩層

- 分支 `hd2d`。對照頁 **`/demos/hd2d_fx/?mute=1`**（`#<id>` 跳到那一項）：整頁一個真的新畫面（一個 WebGL）輪流放每個記憶（158）與精華（101），在施放場照特效解析快照同一套腳本真的打；判定框線畫在另一張 2D 畫布（同一個鏡頭、`shapeOutline`）；擺法標籤照真的播出的特效實例（貼地／立起來／混合型／拆兩層／沒有特效／示範），「掃描全部」後可以篩選；標準腳本觸發不了的精華在敵人身上示範一次（只在這一頁）。`window.__fx.show(id, tick)` 分頁藏著也能檢查。
- 項目清單 `tools/fx_compare/items.mjs` 的 `everyItem`（照圖鑑分組）；施放場 `castWorld`／`castTick`／`castScript` 從 `tests/fx_snapshot.mjs` 搬到 `tests/arena.mjs`（瀏覽器也能載入；快照、大小檢查照舊全過）。
- 拆成兩層：`src/content/fx_placement.js` 的 `FX_SPLIT`（`fxSplit`；`placementProblems` 檢查）。band（特效庫，不改檔）＝畫兩次，在我們包住的畫筆上擋掉不要的排：地上那一層前後拉成真的圓（畫的時候最多 3 倍、其餘由貼地那一塊拉長、補縫），煙塵一律立起來——代表作 `lightning/thunderclap`。part（自製模組）＝畫的時候暫時加選項 `part`（ground／back／front）與 `sq`（立起來那兩層照 sin 俯角擺根部）——`custom/ice-spike-ring`、`custom/guard-wall`、`custom/earth-spike`。`fx_paint.js` 的 `layersOf`、`fx_layer.js` 的 describe 一塊一筆（多 `part`）；`fx_mesh.js` 沒改。試過不適合：`impacts/ground-slam`（立在地上的衝擊波牆被攤平）、`impacts/heavy-landing`（石子變直條、又常播）。
- 成本（node，單一實例）：band 1.8×、part 1.1–1.2×；量測頁非正式 4.02／3.42／5.29 ms，同時段關掉拆兩層 3.44／3.56／4.89（特效那一段 2.01／1.74／3.18 vs 1.90／1.76／3.10，誤差內）。
- 舊畫面：三個自製模組預設選項逐幀像素雜湊不變；特效解析快照、事件快照、單人基準、回放基準都沒重寫；`src/sim`、`src/run`、`src/net`、`src/vendor`、事件沒動。`npm test` 1481 全過。
- 新測試：`tests/hd2d_fx_page.test.mjs`；`tests/hd2d_fx.test.mjs` 多四項（拆兩層）；`tests/fx_placement.test.mjs` 多一項。施工筆記 `docs/hd2d/S12_FX_COMPARE.md`。
- 等使用者（C 段之後）：看對照頁點名要改擺法的項目、決定「拆兩層要做到多大範圍」（自製的混合型還有 6 個可以照做；特效庫的只有很扁的環能用 band）。
- 已知、先不修：配方寫的 `place` 對拆兩層的特效不起作用（現在沒有這種配方）；有旋轉的 band 實例照暫時的擺法整張擺，對照頁的標籤還是寫「拆兩層」；量測數字是非正式的、在合併 #36／#47 之前量。

下一步：C 段其餘的票（#38 房間物件）；合併後由協調者正式量測。

## 2026-12-09 HD-2D #47：過場運鏡、鏡頭震動與縮放

- 分支 `hd2d`（`?view=hd2d`）。事件 → 震動、隊友只留一點點、暴擊推近的接法用 #36 的（`fx_layer.js` 的 rc → `view.js` 交給鏡頭；`mate_feedback.js` 的 `dispatchWithMates`）；#47 同時做的那一份在合併時刪掉，整個新畫面只有一份事件對應。
- #47 留下的：震動換算跟 1.10 一樣大（`camera_rig.js`：1.10 最多 5 像素／620 寬 → 左右 ÷ 16、上下 ÷ 16 ÷ sin 70° 世界單位；測試直接拿 5 像素比）；瞄準不含震動與推近、含運鏡縮放（#30 的決定，有測試）；運鏡導演多 `letterbox` getter、`view.director`。
- 黑邊與首領字卡沿用運鏡導演的 DOM 疊層（z-index 40，在兩張畫布之上、不經後製），沒有改成 `SCREEN_MARKS`。
- 新測試 `tests/hd2d_camera_fx.test.mjs`（6 個）；`tests/boss_intro_camera.test.mjs` 多新畫面的登場（裂冠、幕星織者）與略過；`tests/mate_feedback.test.mjs` 多 `dispatchWithMates` 的測試。場景描述快照合併後重新產生（只有震動中幾幀的鏡頭與跟著它的投影）。
- 非正式量測見 `docs/hd2d/S11_CAMERA_FX.md`（換算不影響效能）。施工筆記 `docs/hd2d/S11_CAMERA_FX.md`。

下一步：協調者合併；之後 #48（多人客端、小框預覽、標題）。

## 2026-12-09 HD-2D #36：光影、景深、泛光、霧＋設定開關

- 分支 `hd2d`，網址 `?view=hd2d`。新畫面先畫到有深度的貼圖，再做光影與後製：光照圖（`desc.lights`：英雄、營火、投射物、首領、祭壇、出口、房門、預警、事件的暫時光源＋地面圖的陽光光池）、景物的影子（進房算一次）、景深（照「腳底離戰鬥範圍多遠」：地板上不糊，土坡深處的樹與斷崖下面糊）、泛光、霧、暈影、調色、白閃、色差、衝擊波、褪色（常數照 1.10 的後製）。
- 新檔：`src/render/light_sources.js`（兩套畫面共用的光源清單、環境光、暗場；從 `lighting.js` 原樣搬出）、`src/render/hd2d/lights.js`、`shadows.js`、`post_desc.js`、`three_lights.js`、`three_post.js`；`mate_feedback.js` 多 `dispatchWithMates`（從 `renderer.js` 搬出）。掛點：`view.js`（`quality`／`setQuality`、描述多 `lights`／`post`／`sceneShadow`、`handleEvents(events, world, who)`）、`camera_rig.js`（推近、`camHero`）、`three_scene.js`（交給後製、預警不受光）。
- 玩家設定：「景深」「影子」開關（`src/ui/settings.js` 的 `dof`／`shadows`，預設開，只有存成 false 才是關；Esc → 設定；`main.js` 立刻套用）。量測頁 `&dof=0&shadows=0`。
- 測試：`tests/hd2d_light_post.test.mjs`（回饋跟 1.10 逐 tick 一樣、光源清單、影子、景深焦點與戰鬥範圍不糊）、`tests/hd2d_settings.test.mjs`。場景描述快照重寫（多 `lights`、`post`、`shade:*`；原本的欄位只有 5 幀的 `camera` 因為推近／震動接上而變）。舊畫面改之前／改之後逐幀對照相同；其他基準沒動；模擬、一局流程、多人連線、事件沒動。`npm test` 全過（合併 #37／#46 後 1471）。另有 `tests/hd2d_feedback_sweep.test.mjs`（假橋接走過全部記憶、精華、事件樣本不出錯）。
- 非正式量測（預覽窗格藏起來、dpr 1）：預設 2.31／2.18／2.05 ms、兩個都關 1.99／2.02／1.83 ms（1.10：8.7／6.4／9.4）。決定已記在 `docs/HD2D.md`「C 段收尾要回報的決定」。施工筆記 `docs/hd2d/S8_LIGHT_POST.md`。
- 發現（沒動）：高的立牌站在北邊地板邊上時上半身被後面的土坡蓋掉（立牌用腳底的深度，跟光影無關）；影子讓樹牆整片比 1.10 暗。細節在施工筆記「發現」。
- 合併 #34 之後：回饋讀 `fx_layer.js` 的 rc（#36 的假橋接 `feedback.js` 與它的掃描測試拿掉）、`fx_layer` 補上 1.10 的褪色加深、特效網格改成不受光（`markUnlit`）；隊友回饋調輕已經接上（`dispatchWithMates`）。
- 交給之後：#37 的覆蓋層畫在後製之後；#47 的震動已經接上（只剩確認）；螢火蟲還沒有。

## 2026-12-09 HD-2D #34：特效的擺法（貼地／立起來）

- 分支 `hd2d`（`?view=hd2d`）。每個用到的特效（143 個）在特效事實有擺法：`src/content/fx_placement.js`（貼地 40、立起來 75、混合型 28 先用一種，#35 拆兩層）；`fx_facts.js` 多 `fxPlace`／`placeOf`／`fxMixed`／`placementProblems`／`fxTilt`（新事實 `tilt`：自製模組自己畫的 0.6／0.8 壓扁）。配方可用 `place` 蓋掉（`ringAura` → 貼地）；內容規約擋寫錯的值。
- 播放器多交 `extra.place`、`extra.lift`、`projectileId` 給橋接（舊畫面不讀）。特效解析快照 `tests/fx_snapshot/resolved.json` **重寫一次**：`node tools/hd2d/fx_snapshot_place_diff.mjs` 證明拿掉 place 跟舊的完全一樣。事件快照不含擺法；單人基準、回放基準、事件快照都沒動。
- 新畫面：`src/render/hd2d/fx_layer.js`（同一份 `event_fx`＋播放器；共用畫面狀態 rc 記著震動、閃光、標記、傷害數字給之後的票讀——**新畫面只建這一份事件對應**）、`fx_store.js`（橋接）、`fx_paint.js`（特效頁：畫進草稿、只抄真的畫到的那一塊、沒變不重畫）、`fx_mesh.js`（three.js：貼地／立起來各兩個實例化網格、重畫過才上傳）。貼地的平鋪在地上、不套用假斜視（band 拿掉、tilt 拉回）；立起來的面向鏡頭、前後照腳底；投射物的暫代光球換成真的本體。
- 測試：`tests/fx_placement.test.mjs`、`tests/hd2d_fx.test.mjs`（新）；`tests/fx_size.test.mjs` 多「新畫面下也跑」。場景描述快照重寫（只多 `effects: []`）。`npm test` 1446 全過。
- 量測頁多「特效」一段與每幀上傳量。非正式試跑（分頁藏著、dpr 1）：3.17／2.78／4.56 ms（第二次 4.60／4.41／7.95）；特效花的時間幾乎都是 pixelfx 畫特效本身（跟舊畫面同一筆）。
- 沒做（別的票）：房間物件的特效（房門、出口、祭壇光柱、營火，#38）、區域包每幀生成的特效（#39 起）、隊友回饋調輕（#48）、混合型拆兩層（#35）。施工筆記 `docs/hd2d/S6_FX_PLACEMENT.md`；決定已記在 `docs/HD2D.md`「C 段收尾要回報的決定」。

下一步：#35（全部技能的對照頁＋混合型拆兩層）。
## 2026-12-09 HD-2D #37：覆蓋層（血條、傷害數字、互動提示、頭上的記號）

- 分支 `hd2d`（`?view=hd2d`）。新畫面多一層覆蓋層，畫在三維場景（與之後的後製）之後的**另一張 2D 畫布**（`src/render/hd2d/overlay_canvas.js`，疊在 `#game` 上、`#hud` 下）：敵人血條、守鋒破綻、先鋒權、傷害數字、浮空字／準星／橫幅、腳下光圈與頭上小菱形、按住分解的進度圈。位置用鏡頭的純函式（`camera.js` 新的 `pointToScreen`、`liftToScreen`）以**畫出來的鏡頭**（含震動、縮放）投影，所以跟立牌一起動。
- 新檔：`src/render/hd2d/overlay.js`（狀態、場景描述的 `overlay`、畫）、`overlay_marks.js`（**記號表＝接口**：頭上記號 `HEAD_MARKS` 自動往上疊、`WORLD_MARKS`、`SCREEN_MARKS`；#38、#47 加一筆就好）、`overlay_events.js`（事件 → 數字與標記；只接了命中、治療、格擋、破勢、首領標記與轉階、幻象現身點、清房）、`overlay_canvas.js`。`view.js`、`create_view.js` 各幾行掛點；CSS `.hd2d-overlay`。
- 畫法從舊畫面原樣抽出、兩套共用（`overlay.js` 的 paint*、`vfx.js` 的 `paintFloatingNumber`／`numberRecord`／`stepNumbers`、`interact_marks.js` 的 `paintDiamond`／`paintHoldRing`／`interactables`…）；舊畫面 600 幀 × 兩個場景每一筆畫布呼叫都相同。
- 新測試 `tests/hd2d_overlay.test.mjs`（10 個）：空中的點投影＝three.js、血條錨點＝舊畫面量的頭頂高度投影（移動、推鏡、震動）、數字的壽命與顏色、每次一樣、互動提示、接口、畫到畫布。場景描述快照重寫：只多了 `overlay` 鍵。其他基準與快照沒動；`src/sim`、`src/run`、`src/net`、事件、`src/vendor` 沒動。
- 量測只在預覽分頁試跑（0.53／0.56／0.59 ms，拿掉覆蓋層 0.59／0.62／0.59，差別在誤差內），正式數字交給協調者。決定記在 `docs/HD2D.md`「C 段收尾要回報的決定」。施工筆記 `docs/hd2d/S7_OVERLAY.md`。

下一步：照 `docs/HD2D.md`「目前的目標」做 C 段其餘的票（#36、#38、#46、#47）；#38 的幻膚、獵人、小頭目、靈薄獄記號用記號表接。
## 2026-12-09 HD-2D #46：景物擋住角色時淡出
- 分支 `hd2d`，網址 `?view=hd2d`。高的景物立牌（現在是暮穗林的樹）在畫面上蓋到英雄或敵人時慢慢淡掉（英雄 0.22、只蓋到敵人 0.45，每 1/60 秒追上 18%，同舊畫面的樹冠），離開後慢慢回到 1；多人時 `world.heroes` 每位都算。
- 新檔 `src/render/hd2d/occlusion.js`：判斷 `coverTargets`（純函式：景物畫在角色前面——深度照著色器——、兩者投到畫面的框重疊、角色身上的取樣點從鏡頭看過去落在樹不透明的像素上）、`unitsOf`（角色身體大小是假設：照判定半徑估）、`atlasMask`（從貼圖集讀像素）、`createSceneryFade`（每棵樹的淡出值，更新步驟推進；不改景物本身）。`camera.js` 多 `pointToScreen`（半空中的點 → 螢幕＋深度）。
- 掛點：`view.js` 更新步驟推進淡出（用不含震動的鏡頭）；場景描述多一個鍵 `sceneryFade: [{ tree, fade }]`（只列不是 1 的樹，全部 1 時沒有這個鍵 → 場景描述快照沒變）；`three_scenery.js` 多一個 `aFade` 屬性、淡掉的樹第二次畫（半透明、不寫深度、排在角色之後），只在數字變了才更新屬性。
- 新測試 `tests/hd2d_occlusion.test.mjs`（9 個，含畫面左右對稱、真的敵人走到樹後面 → 0.45）。只蓋到敵人時 0.45（決定 18 寫約 25%）記在 HD2D「C 段收尾要回報的決定」。`npm test` 全過；基準與快照都沒重寫；模擬、一局流程、多人連線、事件、舊畫面沒動。
- 發現：#32 的擺法讓暮穗林很少遇到——25 間房只有 26 個可走格真的被樹的像素蓋到（只看框有 354 格，多半是格的空角落）。規則主要給之後的景物（#38、#39 起的岩石與石柱）。
- 非正式量測（預覽分頁 dpr 1）：0.57／0.57／0.52 ms，同時段改之前 0.55／0.57／0.60。施工筆記 `docs/hd2d/S9_OCCLUSION_FADE.md`。
下一步：照 `docs/HD2D.md` C 段其餘的票（#47 運鏡震動等）。

## 2026-12-09 HD-2D #32：暮穗林的地形與景物

- 分支 `hd2d`，網址 `?view=hd2d`。房間不再是平的：地形從可走格長出來——遠離鏡頭的幾側隆起成苔坡、種程式繪製的像素樹（立牌，後仰一半）；靠鏡頭那一側往下掉成土崖、崖下只露出樹頂。可走範圍＋畫出來的地板是平的（高度 0）。
- 新檔：`src/render/hd2d/terrain.js`（高度圖）、`scenery.js`（地形＋樹的擺法，純資料；樹的格放進 #31 的貼圖集）、`tree_sprites.js`（樹＝`sprites/props.js` 的樹幹＋樹冠拼起來）、`three_scenery.js`（地形網格、樹的 InstancedMesh）。掛點：`view.js` 進房建一次、場景描述多一個鍵 `scenery`、`three_scene.js` 景物換了才重建。
- 新測試 `tests/hd2d_terrain.test.mjs`：暮穗林 25 間原版房＋首領前廳——鏡頭那一側沒有升高、真的鏡頭視線不被擋、可走範圍是平的、離得遠的地方看得出不能走、沒有破洞（三種寬高比、縮放 0.8／1）、樹的擺法、照房間資料決定、熔脊不種樹、進房建一次。場景描述快照每一幀的鍵沒變，多了 `scenery:combat`／`scenery:boss`／`scenery:crowd`（基準重寫時只多這三個鍵）。其他基準沒重寫；模擬、一局流程、多人連線、舊畫面沒動。
- 非正式量測（預覽分頁 dpr 1，#31／#33 合併前）：畫一幀 0.65／0.61／0.53 ms，進房建畫面 208／139／232 ms。施工筆記 `docs/hd2d/S4_DUSKHUSK_TERRAIN.md`。
- 交給之後：樹冠蓋到角色的淡出（#46）、光影取代頂點明暗（#36）、其他區域的景物（#39 起）；#33 的預警與 #31 的影子超出平的範圍（可走格外 1.5 單位）會插進土坡或懸在斷崖上。
- 只在 node 測過、沒在瀏覽器看過：首領前廳、商人房、起點房。

下一步：B 段其餘的票（#34 特效擺法、#35 對照頁）。

## 2026-12-09（二十四）HD-2D 第 3 階段 #31：精靈貼圖集（全部會動的東西變成立牌）＋效能拆解

- 分支 `hd2d`。`?view=hd2d` 裡英雄、出手中的武器（角度 48 格）、敵人、首領、召喚物、投射物（暫代光球，#34 換特效）、地上物品、回復球、手上的物品都是立牌；腳下有影子；敵人招式的預警照判定形狀平貼在地上（最簡單的畫法，#33 重做）。特效還不畫（#34）；礦石、祭壇等房間物件還是圓點替身（#38）。
- 貼圖集 `src/render/hd2d/atlas.js`：一頁 2048²、架子擺法、一個姿勢畫一次、只排新格的上傳；three.js 後端每頁一個實例化網格、新格用 `copyTextureToTexture` 只傳那一塊、WebGL 層數上傳次數。
- 共用模組（從 `draw_world.js` 原樣搬出，舊畫面逐幀對照不變）：`src/render/sprite_registry.js`（繪製器登錄表）、`src/render/enemy_pose.js`（敵人姿勢）、`src/render/hero_weapon.js`（出手的武器）。
- 量測頁 `/demos/perf/?view=hd2d`：多「拆解」（貼圖／立牌／場景／其他）與「貼圖上傳」兩行；`&res=full` 用裝置全解析度（`RENDER_W` 還是唯一的常數）。非正式試跑（dpr 1、分頁沒在畫面上）：0.47／0.59／0.48 ms，同時段舊畫面 10.3／5.6／8.2；上傳次數＝新格數。正式數字等協調者量。
- 測試：`tests/hd2d_atlas.test.mjs`（新）；`tests/hd2d_scene.test.mjs` 加腳底排序（混種類）、武器前後、每種會動的東西都是立牌、暖好的貼圖集再跑一次 0 上傳；快照加「敵人多」（熔脊 `room.spec_0027`，設定直接讀量測頁的 `SCENES`）並重寫（原本兩個場景的鏡頭、地面、英雄立牌逐字相同）；共用場地多 `zoneArena`。`npm test` 全過；其他基準沒重寫。
- 合併 `hd2d`（#33）時：預警改用 #33 的 `src/render/hd2d/telegraphs.js`＋`telegraph_mesh.js`（#31 先放的著色器平面預警與 `describeTelegraphs` 拿掉；「會移動的預警跟著模擬範圍」只留 telegraphs.js 那一份）；場景描述快照用 `--write` 重寫＝兩邊的聯集。
- 施工筆記 `docs/hd2d/S3_ATLAS.md`（什麼整格快取、什麼不是、上傳怎麼證明、拆解的定義、踩過的坑）。

下一步：協調者量正式數字（兩種解析度）；效能方向沒問題就照 `docs/HD2D.md`「目前的目標」直接做 B 段 #32（地形），不用停。這一票的決定已記在「C 段收尾要回報的決定」。

## 2026-12-09 HD-2D #33：預警畫真正的判定形狀

- 分支 `hd2d`（`?view=hd2d`）。新畫面的預警（敵人招式的範圍、持續區域的外框、蓄力記憶的放出範圍）貼在地面上，形狀＝模擬真正的判定（圓、扇、矩形、橢圓），不壓扁；進度、閃白、出現與收掉的時機跟舊畫面一樣。舊畫面不變。
- 新檔：`src/render/hd2d/telegraphs.js`（狀態＋場景描述的 `telegraphs`；存放用舊畫面的 `createVfx()` 預警表）、`src/render/hd2d/telegraph_mesh.js`（預警 → 貼地三角形的純函式）；`three_scene.js` 多兩個網格；`vfx.js` 多 export `ZONE_TELEGRAPH_STYLE`（從 `event_fx.js` 搬過來共用）。
- 新測試 `tests/hd2d_telegraphs.test.mjs`（7 個）：形狀原樣、網格外框在判定的邊上（壓扁或鏡像會紅）、進度、跟舊畫面逐 tick 對照（曙核守望者 900 tick）、蓄力範圍＝放開的判定、環形、後援收掉。場景描述快照重寫：只多了 `telegraphs` 鍵。其他基準與快照沒動；`src/sim`、`src/run`、`src/net`、事件沒動。
- **沒解決**：絕望首領的扇環預警在模擬裡就照 0.8 壓扁擺（`zone_despair_kit.js` arcDonutTelegraph），新畫面照原樣畫會跟判定對不上；要改模擬，等使用者決定。
- 量測只在預覽分頁試跑（0.46／0.46／0.51 ms，不是正式量法），正式數字交給協調者。施工筆記 `docs/hd2d/S5_TELEGRAPHS.md`。

## 2026-12-09（二十三）HD-2D 第 2 階段 #30：新畫面的骨架（70° 鏡頭、地面、英雄立牌、滑鼠瞄準）

- 分支 `hd2d`。網址加 **`?view=hd2d`** 才是新畫面；不加還是舊畫面，玩家看不出差別。
- 建立畫面的唯一入口 `src/render/create_view.js`（`loadView`、`createView`；小框預覽到 #48 之前一律舊畫面）；`src/main.js` 與量測頁都改用它。新畫面 `src/render/hd2d/`：鏡頭純函式 `camera.js`、鏡頭狀態 `camera_rig.js`、立牌的格 `frames.js`、場景描述 `scene_desc.js`、本體 `view.js`、three.js 後端 `three_scene.js`。英雄的朝向與姿勢抽成 `src/render/hero_pose.js`（舊畫面逐幀對照不變）。不碰舊畫面的內部狀態。
- 決定：滑鼠瞄準與名牌用不含震動的鏡頭（同 1.10），但算運鏡的縮放（1.10 沒算）。
- 新測試：`tests/hd2d_camera.test.mjs`（來回換算）、`tests/hd2d_view.test.mjs`（滑鼠指的地面點＝送進模擬的瞄準點，經過真的輸入與模擬）、`tests/hd2d_scene.test.mjs`＋快照 `tests/hd2d_scene/scenes.json`（暮穗林戰鬥房、裂冠首領房）。`npm test` 1411 全過；舊的基準與快照都沒重寫。
- 敵人等先畫成地上的圓點替身；特效、預警、光影、鏡頭震動的來源都還沒有。施工筆記 `docs/hd2d/S2_SKELETON.md`。
- 還沒做（交給協調者）：瀏覽器實際操作驗收、量測頁三個場景的正式數字（`/demos/perf/?view=hd2d`）。

下一步：#31（貼圖集＋效能拆解）。

## 2026-12-09（二十二）HD-2D 第 1 階段 #29：舊畫面的「更新狀態」跟「畫一幀」分開

- 分支 `hd2d`。玩家看不出任何差別。
- `src/render/renderer.js`：新的更新步驟 **`update(world, dt, view)`**（只改畫面狀態、不畫）與 **`drawFrame(world)`**（只讀、畫一幀）；`render` 還在＝兩個接著做，呼叫端都沒改。原本藏在畫的過程裡的狀態（殘影、受擊彈性到期、投射物本體、祭壇光柱、敵人姿勢、樹冠淡出、房門特效、區域包生成的特效、迷惘粉紅、暗場、飄葉、預警形狀同步、屍體收掉）全部搬進更新步驟；區域包多一個掛點 `draws.update`。清單與踩過的坑：`docs/hd2d/S1_UPDATE_DRAW_SPLIT.md`。
- 新測試 `tests/render_update.test.mjs`（＋測試台 `tests/render_rig.mjs`：node 裡用假的畫布跑舊畫面）：跳過畫一幀再畫＝每幀都畫、畫一幀不改畫面狀態。改之前／改之後用同一個測試台逐幀對照 600 幀×兩個場景：每一筆畫布呼叫都相同。
- 特效解析快照、事件快照、單人與回放基準都沒重寫；`npm test` 1395 全過。模擬、一局流程、多人連線沒動。
- 還沒做（交給協調者在主資料夾做）：量測頁三個場景的數字、瀏覽器實際跑戰鬥房與首領房（做法寫在施工筆記最後一節）。

下一步：#30（新畫面的骨架）。

## 2026-12-08（二十一）HD-2D：開分支 `hd2d`、第一輪決定

- **目前在分支 `hd2d`**。使用者要把畫面改成類似八方旅人的 HD-2D（玩法不變）。第一輪問答的決定、盤點到的事實都在 **`docs/HD2D.md`**；`GLOSSARY.md` 加了「HD-2D」。
- 還沒寫任何 HD-2D 的程式。

- 第二輪問答做完（使用者：「全部照建議」）。量測頁 `demos/perf/` 與 1.10 基準、three.js r170（`src/vendor/three/`）、轉檔工具 `tools/hd2d/export_room_scene.mjs`、**試作 `/demos/hd2d/`**（三種俯角、精靈直立／後仰、特效貼地／立起、景深；暮穗林戰鬥／首領、熔脊）都做好並 commit 在 `hd2d`（沒推送）。
- 動到的遊戲程式只有兩處、舊畫面行為不變：`src/render/vfx.js` 預警壓扁比例可調（預設 0.8）、`src/render/renderer.js` 多回傳 `internals`（給試作借用）。`npm test` 全過。
- 試作比 1.10 慢 2–3 倍（數字與原因在 `docs/HD2D.md`「試作」）；六個影響正式版設計的發現也在那裡。
- 1.10 的更新日誌修正：「持續型增益的身上特效」「多人範圍攻擊打到每個人」其實在 1.0 就有，已從 1.10 移到 1.0。

- 2026-12-09：使用者看過試作 → 回饋三點（更高的俯角、技能看得太少、熔脊多邊形太精細）→ 試作補了 70°／80°、換角色與技能、岩石風格與像素化開關 → 第三、四輪問答做完。**問答結束，23 個決定在 `docs/HD2D.md`**；重點：俯角 70°、只調畫面不改判定、場景改用像素立牌（不用碰撞網格的外形）、特效擺法寫在特效事實、八階段施工順序、效能過關標準 ≤ 1.10。ADR `docs/adr/0001-hd2d-rendering.md`、`GLOSSARY.md` 加了 HD-2D、俯角、立牌、擺法。

- 2026-12-09：`/to-spec` 做完，規格＝GitHub issue #28（測試接縫與效能量法使用者已確認，記在 `docs/HD2D.md`「進度」）。

- 2026-12-09：`/to-tickets` 做完：22 張票 #29–#50（#28 的子 issue）。分段做法（A–G 七段、每段停在哪裡找使用者）在 `docs/HD2D.md`「分段做法」。

下一步：A 段——#29（拆開更新與畫）→ #30（骨架）→ #31（貼圖集＋效能拆解），做完停下來回報。

## 2026-12-08（二十）版本 1.10：架構整理第 1–3 輪合併進 main、推上線上版

- 使用者：「先把目前為止的結果 merge 回 main，並且推到線上版。版本號：1.10，要寫版本更新紀錄（在 github 上，就像商業遊戲的更新日誌），順便補 1.0 的。」
- `package.json` 版本 1.10.0；`arch/refactor` 快轉合併進 `main`、推送（＝線上版重新部署）；標籤 `v1.10.0`；GitHub Releases 補 `v1.0.0`、新增 `v1.10.0`（繁體中文、給玩家看，架構整理也寫進去；使用者說不用先看草稿）。
- 使用者決定清掉 main 以外的分支：`arch/refactor`、`audio/elevenlabs`、`feedback-rounds-2026-12`、`mp/framework`（含遠端）、兩個 `worktree-agent-*`、`audio/overhaul`（Codex 的作廢音效方案，7 個 commit 別處沒有，使用者確認刪）以及它們的工作資料夾。
- 接下來：**畫面改成 HD-2D**（玩法不變、只改畫面），在新分支 `hd2d` 做，使用者確認可以才合併回 main；架構整理第 4、5 輪排在它之後。HD-2D 的決定與進度看 `hd2d` 分支上的 `docs/HD2D.md`。

## 2026-12-08（十九）架構整理第 3 輪 #27：收尾——第 3 輪結束

- 使用者：「繼續做完第三輪」。
- 刪掉沒人用的 8 個特效配方（`phantom`、`empower`、`campfire.rest`、`skill.strike.*`）與文字 `fx.rest`（使用者之前決定的）；特效解析快照重寫，差異只有這 9 筆刪除。
- `curse_fx.js` 的 3 個純轉發分支改成預設查表；擋純轉發的測試擴大到子模組。畫面與聲音快照跟基準一樣。
- 指南：`docs/CONTENT_RULES.md` 新一節「新增一個事件」（三步＋`gold.gain` 範例＋事件到手上的樣子＋哪個測試會紅），批次指南、區域包指南各一條指回去。三種違規（亂發明名稱、消費者打錯名稱、新寫純轉發分支）各看過紅燈。
- 新增根目錄 `GLOSSARY.md`（這一輪的用語）。盤點重跑（整套測試 1392 過）。整輪程式審查做完：沒有真的 bug；修了兩個檢查的漏洞（`emit(worldOf(e), …)` 掃不到、疊在一起的純轉發 case 擋不到）與指南一句話，其餘記在施工筆記。
- **給使用者的清單**（施工筆記最後一節）：19 個事件沒有聲音（之後可能補）；7 份詛咒／清醒夢／房間道具的特效（或其中一層）從來沒播過（配方要實體當身體、事件沒帶）；幾個事件的欄位形狀不一；整套測試沒發出過的 18 個事件。
- 使用者：那 7 份特效「跟聲音那個一樣先記著」。兩件都寫進 `docs/PLAN.md` 新的一節「先記著、等使用者決定的（自動迭代不要取用）」；順便把 PLAN 的架構整理表更新到第 3 輪完成。
- 第 3 輪結束；還在分支 `arch/refactor`，沒有合併到 main、沒有推送。

下一步：第 4 輪（C5 英雄的限時加成）——照 `docs/ARCH_REVIEW_2026-12-08.md` 先補基準（`hero_rimeforge_darkcave`）再寫規格、開票；或使用者先決定要不要把 `arch/refactor` 合併到 main。

## 2026-12-08（十八）架構整理第 3 輪 #22–#26：事件目錄做到只剩收尾

- 使用者：「預定做24-26。然後/clear之後做27」。#22、#23 在前一個對話做完；這次做 #24、#25、#26，每張 commit 到 `arch/refactor`（沒推送）、留言、關票。
- #24：目錄 `src/sim/event_catalog.js` 每個事件有欄位（must／may；共通欄位只寫一次）；執行時檢查名稱與欄位；另加靜態檢查「每個發出位置字面寫的欄位都在目錄」。
- #25：消費者檢查 `tests/event_consumers.test.mjs`；音效表補 19 列刻意安靜（房間道具互動、詛咒扣錢，之前就沒有聲音）；找不到發出處的 4 個畫面分支與 3 列音效刪掉；`tools/audio/event_sites.mjs` 以目錄為準（212 種事件）。
- #26：`event_fx.js` 的 25 個純轉發分支刪掉，改成預設查表（同名配方就播）；有測試擋新的純轉發分支；預覽看過金幣、經驗、英雄出現照樣播。
- 每張：`npm test` 全過（最後 1391）、三份快照跟基準一樣、凍結基準與 goldens 沒有差異。
- **等使用者決定的**：沒人用的 8 個特效配方（`phantom`、`empower`、`campfire.rest`、`skill.strike.*`）沒刪——刪了特效解析快照會少 9 筆；19 個事件要不要加聲音。完整的「發現了但沒改」在施工筆記最後一節。

下一步（清空對話後）：票 #27（收尾：指南、三種違規的紅燈、給使用者的清單、整輪程式審查、文件）。先讀 `docs/arch/R3_EVENT_CATALOG.md` 的「給 #27 的接手筆記」。

## 2026-12-08（十七）架構整理第 3 輪（事件目錄）：規格與票寫好了，還沒施工

- 使用者：「開始第三輪，正式做票我會先/clear」。這一輪不改任何看得到、聽得到的東西，所以沒有問題要問他。
- 規格 #21，票 #22（安全網＋盤點工具）→ #23（目錄：名稱）→ #24（欄位）→ #25（消費者對上、收缺口）→ #26（純轉發改查表）→ #27（收尾）。照編號一張一張做。
- 盤點（704 處發出、193 個字面名稱、6 處算出來的名稱、消費者在哪、對不上的名單）與風險都在 `docs/arch/R3_EVENT_CATALOG.md`；初版盤點工具 `tools/event_inventory.mjs`。
- 跟第 2 輪不同：這一輪會動 `src/sim`（`emit` 加一個平常是空的掛點），保證改成「基準與 goldens 綠燈＋事件不增不減不換順序＋三份快照一樣」。

下一步（新對話）：讀 `docs/ARCH_REVIEW_2026-12-08.md` → `docs/arch/R3_EVENT_CATALOG.md` → 做票 #22。

## 2026-12-08（十六）架構整理第 2 輪 #16：收尾（檢查、指南、審查）——第 2 輪結束

- 自動檢查：`tests/fx_size.test.mjs`（每個記憶與精華用真的事件量「最大的特效 ÷ 判定」，28 筆舊項目在豁免清單 `tests/fx_size_exempt.json`）、`tests/fx_round2.test.mjs`（畫面程式裡不能手寫技能畫面＋允許清單、`strike.quiet`、循環特效的畫面快取）。每項都看過紅燈。
- 指南：`docs/CONTENT_RULES.md` 新一節「特效大小跟著判定、新特效在哪裡登記」；批次指南、區域包指南、特效流程文件各補一段。
- 整輪的程式審查做完，點出來的都修了（表在 `docs/arch/R2_FX_FACTS.md`「#16 做完留下的東西 → 程式審查」）。最重要的一項：循環特效的畫面快取原本在真的房間裡每格都重算（鍵把螢幕位置算進去了），改成不算位置；毒池的漣漪改成裁在畫出來的岸邊。`npm test` 1365 過；特效快照跟基準一樣；模擬沒動。
- **第 2 輪結束**：使用者看過對照頁後說可以關（2026-12-08），票 #16 與規格 #9 已關。留下的、不擋下一輪：豁免清單 `tests/fx_size_exempt.json` 的 28 筆舊項目、舊的 `custom/guard-arc` 檔案（使用者還沒說刪不刪）、#13 的兩個疑問（`dark-explosion` 浮在判定上方、換影的半球；使用者沒點名要改）、沒在真的戰鬥房間量幀率。

下一步：第 3 輪（C2 事件目錄）——照 `docs/ARCH_REVIEW_2026-12-08.md` 的做法先寫規格、開票；還是在分支 `arch/refactor`，沒有合併到 main。

## 2026-12-08（十五）架構整理第 2 輪 #15：格擋的弧線

- 格擋時的畫面（手寫的青銅弧線＋扇形光片 `custom/guard-arc`）換成弧形盾牆 `custom/guard-wall`（新模組，照特效庫 shield-block 的格紋改寫）；`draw_world.js` 的手寫弧線刪掉。其餘五種手寫畫面照使用者的決定保留。
- 三個格擋記憶換配方；快照差異只有它們；多一個兩位英雄的測試；`npm test` 1358 過；模擬沒動。
- 舊的 `custom/guard-arc` 檔案還留著（沒有配方在用），等使用者看過盾牆再決定刪不刪。細節：`docs/arch/R2_FX_FACTS.md`「#15 做完留下的東西」。

下一步：票 #16（收尾：大小檢查與豁免清單、strike.quiet 與畫面快取的測試、指南、對照頁交給使用者、程式審查）。

## 2026-12-08（十四）架構整理第 2 輪 #14：稽核清單的扇形與長方形

- A1 六項、A3 四項：九項修了（特效的半徑／張角或長／寬照判定），鐵砧之心不修（使用者 2026-12-05 拿掉了那一下的盾牌）。
- 扇形的張角現在跟著 `fit: true` 自動帶（特效事實的 `arc`）；六個配方多餘的 `evOpts: ["halfArc"]` 拿掉，快照不變。
- 新模組 `src/render/fx_custom/fire-cone.js`（俯視的火焰錐，照 `fire/fire-breath` 改寫；烈焰霰彈、燃燒之拳）。
- 對照頁 11 張「改之後」；快照差異只有這 9 個記憶；`npm test` 1357 過；模擬與基準沒動。細節與要請使用者看的四點：`docs/arch/R2_FX_FACTS.md`「#14 做完留下的東西」。

下一步：票 #15（格擋的弧線）→ #16（收尾）。

## 2026-12-08（十三）毒霧足跡的足跡改用毒霧；毒池與毒霧加畫面快取（效能）

- 使用者回饋：毒霧足跡留下的足跡也要是毒霧（不是毒池）；毒池有嚴重的效能問題。
- `skill.corrosive_trail` 的 `zone` → `custom/poison-fog`。
- 新檔 `src/render/fx_custom/_loop_cache.js`：循環特效的畫面快取（一格畫面錄起來重播；每秒 10 格、很大的 5 格；隨機種子收成 3 種）。毒池的池面、毒霧兩層都走它。離線計時快 3–14 倍（數字在 docs/arch/R2_FX_FACTS.md 最後一節）。
- 快照只動毒霧足跡的鍵；對照頁的圖重截；`npm test` 1355 通過；模擬與基準沒動。
- **下一步**：第 2 輪剩 #14（扇形與矩形）、#15（格擋扇形）、#16（收尾：strike.quiet 的測試、固定大小的例外清單、畫面快取的測試）。使用者會先 /clear 再做 #14。

## 2026-12-08（十二）架構整理第 2 輪 #13：稽核清單的圓形、區域與精華

- A2 剩下的 7 招與 A4 的 6 個精華都改成大小跟著判定（保留原本的特效）；冰拳架式的拳衝每打到一個敵人改播一個小鈍擊（`skill_fx.js` 認 `strike.quiet`）。
- 對照頁 15 張「改之後」；快照差異只有點名的項目；`npm test` 1355 過。細節：`docs/arch/R2_FX_FACTS.md`「#13 做完留下的東西」。
- 使用者提醒：之後開子任務要用 Opus 5.5、思考強度 medium（這次 6 個子任務用了預設的模型，token 用太快）。

下一步：票 #14（扇形與長方形）→ #15（格擋的弧線）→ #16（收尾）。

## 2026-12-08（十一）架構整理第 2 輪 #20：剩下 10 個水平線的地面特效也換成有前後的版本

- 使用者看過清單後：「也換成新版本」。兩種改法：腳下有圓的（落地 `impacts/heavy-landing`、暗影觸手 `shadow/shadow-tendrils`）登記 `flat` 拉開；真的排成一條線的換成俯視的模組——冰環、地震用現成的 `custom/ice-spike-ring`／`quake-ring`，另外新寫六個：`custom/toxic-pool`、`poison-fog`、`thorn-ring`、`earth-spike`、`icicle-drop`、`dirt-burst`（都照特效庫同名的特效改寫，地上的東西攤在橢圓上，前後 0.6）。
- 大小照舊（沒有重新對判定，那是 #13、#14）。快照差異逐一比過只落在這 10 個特效；`npm test` 1355 過；模擬與基準沒動。
- 對照頁最下面那一區 12 個都有改之前／改之後。新模組多半只看過離線畫的圖（遊戲裡只看過毒池）；已知的弱點列在 `docs/arch/R2_FX_FACTS.md`「#20 做完留下的東西」。

下一步：使用者看對照頁最下面那一區；然後票 #13 → #14 → #15 → #16。

## 2026-12-08（十）俯視的冰刺環與地裂改成橢圓

- 使用者回饋「俯視版本也用成類似橢圓的，不要這麼正圓」：`custom/ice-spike-ring`、`custom/quake-ring` 前後比例改成 0.6（原本 0.92／0.9）。
- 快照跟基準一樣、量測重跑、對照頁三張圖重截、`npm test` 1355 通過。細節在 docs/arch/R2_FX_FACTS.md 最後一節。
- 下一步不變：票 #13 → #14 → #15 → #16（使用者會開新 session 做）。

## 2026-12-08（九）架構整理第 2 輪 #19：腳下有圓環的特效（砸地、雷鳴）前後拉開一點

- 使用者看過 #18 的清單後說：本身就有一個圓、只是太扁的，把圓的垂直軸稍微拉大就好，不用改成平面圓（遊戲當成斜視角）。
- 特效事實多一個 `flat`（特效庫把圓環畫得多扁）；`fxGround` 換算，播放時只拉開貼地的那一層，往上噴的部分不拉長。登記了砸地 `impacts/ground-slam` 與雷鳴 `lightning/thunderclap`，所有用到的招（43＋14 處）一起變。
- 對照頁最下面那一區這兩張有前後圖。清單上其餘 10 個（真的排成一條線的）還在等點名。`npm test` 1355 過。細節：`docs/arch/R2_FX_FACTS.md`「使用者看過 #18 之後的回饋與處理」。

下一步：等使用者看這兩張的拉開程度可不可以、其餘 10 個要不要改；然後票 #13。

## 2026-12-08（八）架構整理第 2 輪 #18：冰殼爆裂、寒冰衝刺、碎骨衝撞換成俯視的樣子

- 這三招原本的特效是側視的（冰刺／裂縫排在一條水平線上，看不出前後打到哪）。冰的兩招換成現成的圓形冰刺 `custom/ice-spike-ring`；碎骨衝撞換成新寫的俯視地裂 `custom/quake-ring`（照特效庫的地震圖樣改寫）。大小照舊跟著判定，聲音家族沒變。
- 對照頁（`npm start` → `/demos/fx_compare/`）：最上面那一區這四張有新的「改之後」；最下面多一區「其他同樣畫成一條水平線的地面特效」（12 個特效、附圖與誰在用）——**等使用者點名要改哪些**，沒有自己改（砸地一個就 43 處在用）。
- 名稱 → 檔案的對應搬到 `src/content/fx_files.js`（量測工具才不會被「登記了還沒量的新模組」卡住）。
- 快照差異正好這三個記憶；`npm test` 1354 過。細節：`docs/arch/R2_FX_FACTS.md`「#18 做完留下的東西」。

下一步：票 #13（修稽核清單的圓形、區域與精華 A2、A4；挑特效時先看原本的特效庫，再看 `ext/`）。

## 2026-12-08（七）架構整理第 2 輪 #17：擴充特效庫（pixelfx-extended）加進來了

- 擴充版整份原樣放在 `src/vendor/pixelfx_ext/`（MIT；來源 commit `af58e6b`），**帶自己的核心**，原本的特效庫一個位元都沒動。原本沒有的 **172 個特效**可以用了，名稱開頭 `ext/`（例 `ext/lightning/storm-sigil`）；兩邊都有的 244 個照舊用原本的。全部 435 個（244＋172＋自製 19）。
- 名稱 → 檔案只有一份對應（`fx_facts.js` 的 `fxFile`）；兩套核心的入口 `src/render/pixelfx_cores.js`（擴充版的核心用到才下載）。原本六處寫死特效庫路徑的地方都改成讀它。
- 新分類的聲音家族與禁用規則登記在 `fx_facts.js`：武器擺設、整張地圖、小怪本體不能當技能特效（留在庫裡給場景／介面用），其餘可以。
- 畫面沒變：解析結果快照跟基準完全一樣；`npm test` 1354 過。還沒有任何配方用到 `ext/` 特效（#18、#13、#14 挑特效時才會用）。
- 說明：`docs/FX_PIPELINE.md`「特效庫的兩個來源」；細節：`docs/arch/R2_FX_FACTS.md`「#17 做完留下的東西」。

下一步：票 #18（水平線的圓形特效加上垂直軸：冰殼爆裂、寒冰衝刺、碎骨衝撞；其他同類列清單給使用者點名）。

## 2026-12-08（六）架構整理第 2 輪：使用者看過第一批對照後的回饋（改了範圍與順序）

原話與每一點的處理在 `docs/arch/R2_FX_FACTS.md`「使用者的回饋」；GitHub 上留言在規格 #9 與 #13–#16。

- 手寫的技能畫面**只換格擋**，其餘五項保留（#15 範圍縮小）。
- 特效庫擴充到 `hanhandi-git/pixelfx-extended` → 新票 **#17**。
- 冰殼爆裂、碎骨衝撞這類畫成水平線的圓形特效要有垂直軸 → 新票 **#18**（#12 對上的只有寬度）。
- **順序改成 #17 → #18 → #13 → #14 → #15 → #16。下一步：#17。**

## 2026-12-08（五）架構整理第 2 輪 #12：特效大小跟著判定的規則收成一份；修 12 筆無效設定

分支 `arch/refactor`。模擬、基準、goldens 沒動。解析結果快照的差異正好是點名的 12 筆。

- **換算只有一份**：`src/content/fx_facts.js` 的 `hitSize`（這次判定多大）＋`fxFit`（這個特效該畫多大：設大小選項，或整個縮放）。記憶、精華、敵人範圍攻擊、投射物本體都經過它。
- **配方只寫 `fit: true`**（可加 `k`）。全部配方表裡的特效庫選項名稱（140 筆 `fit: "radius"` 這類）、原始像素半徑（`fitScale`）、`fitWidth` 都拿掉了；再寫會在載入或測試時被擋，訊息指到特效事實。特效不能縮放卻寫 `fit` 也會擋。
- **12 筆原本沒作用的大小設定現在有效**：冰殼爆裂、寒冰衝刺、碎骨衝撞、聖土庇護、化身黑洞、蓄力墨雨、燃血暖光、迴響法陣、毒霧足跡、煉獄烈焰、召喚葉犬、巨冰投擲。逐筆的前後大小在 `docs/arch/R2_FX_FACTS.md`「#12 做完留下的東西」。
  蓄力墨雨的咒印順便往下補到落點上（特效事實的 `rise`）；煉獄烈焰的暗焰放大後變點狀（對照頁有標，等使用者看）。
- 對照頁 `demos/fx_compare/`：這 12 筆（14 張）有「改之後」了，每張卡片多一行「改了什麼」。
- 寫法說明：`docs/FX_PIPELINE.md`「特效大小跟著判定」。
- `npm test` 1352 過、0 失敗。

下一步：見上一節（使用者回饋後順序改了，先 #17）。

## 2026-12-08（四）架構整理第 2 輪 #11：特效事實 module（只搬事實，畫面不變）

分支 `arch/refactor`。解析結果快照完全一樣；模擬、基準、goldens 沒動。

- 新檔 **`src/content/fx_facts.js`**：每個特效自己的事只寫在這裡（縮放選項與倍率、原始半徑、方向偏移、手的位置、亮度上限、漂浮高度、聲音家族、會不會畫身體、能不能當技能特效、不經配方直接用的）。
  原本散在五處的表都刪了、改成讀它：播放器的 `FX_ADJUST`／`handShift`、音效的特效 → 家族、內容規約的禁用與畫身體名單、特效橋接的直接預載名單、4 筆配方裡寫死的原始半徑（改寫 `fitScale: true`）。
- 新工具 `tools/fx_measure.mjs` → `src/content/fx_measured.js`：263 個特效（特效庫＋自製）各離線播一次，記大小選項的預設值與實際畫到的範圍。新增自製模組或更新特效庫後要重跑。
- 配方寫了不存在的特效名稱：載入時（內容規約）或測試（`tests/fx_facts.test.mjs`）直接失敗。
- 說明：`docs/FX_PIPELINE.md`「特效事實」；細節與給 #12 的盤點：`docs/arch/R2_FX_FACTS.md`「#11 做完留下的東西」。
- `npm test` 1349 過、0 失敗。瀏覽器看過遊戲載入與圖鑑預覽正常。

下一步：票 #12（判定形狀 → 特效大小的規則收成一份；配方不再寫特效庫的選項名稱；修 12 筆無效設定，要有對照）。

## 2026-12-08（三）架構整理第 2 輪 #10：特效的安全網（解析結果快照）＋「改之前」的圖＋對照頁骨架

分支 `arch/refactor`。這張票不改任何畫面、配方、遊戲程式（`git diff 4981d31 -- src tests/baseline tests/goldens tests/cases` 是空的）。

- **解析結果快照**：`tests/fx_snapshot.mjs`（工具）＋`tests/fx_snapshot/resolved.json`（基準）＋`tests/fx_snapshot.test.mjs`。假的特效橋接（`tools/fx_compare/recorder.mjs`）跑真正的播放器與事件對應，記下最後交給特效庫的名稱、位置、選項、倍率、角度。
  涵蓋：906 筆配方項目 × 8 種固定形狀、46 筆投射物本體、158 個記憶真的各放一次、101 個精華、60 隻敵人／首領（每種情境）。約 8 秒。紅燈看過（改一筆 `fit` → 測試點名那一項）。
- **「改之前」的圖**：45 張配方類（12 筆無效設定、稽核 A1–A4、5 張備用）用特效庫離線畫（`tools/fx_compare/capture.mjs before`，疊判定框線），6 張手寫畫面從遊戲畫面截。圖在 `docs/img/fx_compare/before/`。
- **對照頁骨架**：`demos/fx_compare/`（`npm start` 後開 `/demos/fx_compare/`）；右欄「改之後」等之後的票用 `capture.mjs after` 補上。
- 清單、截法、之後的票怎麼用：`docs/arch/R2_FX_FACTS.md`「#10 做完留下的東西」。
- `npm test` 1341 過、0 失敗（多 2 個測試，全部約 49 秒）。

下一步：票 #11（特效事實 module，只搬事實、快照完全一樣）。

## 2026-12-08（一）架構整理第 0 輪：檢視結果落地、開分支 `arch/refactor`、修夢塵石破碎特效

**目前在分支 `arch/refactor`**（從 main 的 `eef2b12` 開出來）。使用者：「這次算是很大的重構，先不碰 main，等穩定之後再一次合併到 main。」架構整理的 commit 都進這個分支；不要合併或推送 main。

- **架構檢視**（`/improve-codebase-architecture`）：三個子代理分頭走讀（一局流程與 session、模擬與內容批次、畫面／音效／介面／連線），整理出八個可以加深的候選（C1–C8）。使用者：「這些都滿有道理的，可以做。」
  目的是之後新增敵人、技能、角色、房間、區域、招式都照同一套寫。全部內容在新文件 **`docs/ARCH_REVIEW_2026-12-08.md`**：目的、做法（一個候選一輪）、順序與進度表、每份規格的固定條件、八個候選的證據與顧慮、走讀時發現的問題、已經夠好不用動的清單。
- **工程技能的設定**（`/setup-matt-pocock-skills`）：issue 與規格放 GitHub Issues（公開 repo）、沿用預設五個 triage 標籤（GitHub 上已新建 4 個）、單一情境的 `GLOSSARY.md`＋`docs/adr/`（用到才建立）。設定在 `docs/agents/`，CLAUDE.md 最後多了「Agent skills」一段。
- **修 bug：夢塵石破碎的專屬特效從來沒播過**。`emit` 會把資料裡的 `kind` 改放到 `subKind`，`event_fx.js` 的 `prop.break` 還在比 `ev.kind === "dreamStone"`，所以夢塵石一直播金礦石的金幣特效。改成比 `ev.subKind`。純畫面，不影響模擬與基準。
  新測試 `tests/event_fx.test.mjs`：真的用 `breakProp` 發事件、交給 `handleEvents`、看它查了哪條配方（畫面用假的替身，node 裡就能跑）。這也是第一個直接測 `event_fx.js` 的測試。
- **還沒修、已記在 ARCH_REVIEW**：`event_fx.js` 有四個 case 沒有任何地方發出；`session.js` 動態發出的 15 個事件名稱沒有音效對照；兩個「可能」的多人問題（客端編輯祭壇費用、清房後夢塵的星座加成）。

- **音效歸屬**：使用者 2026-12-08「音效現在已經是 Claude 在管的（而且已經做好），Codex 的是廢案」→ `AGENTS.md` 的音效範圍限制不再適用；使用者同一天要求刪除 → `AGENTS.md` 已刪，CLAUDE.md 檔案地圖、MULTIPLAYER_STATUS、AUDIO_REQUESTS 裡提到它的地方都改了。
- 瀏覽器（預覽分頁）看過：放一顆夢塵石、直接呼叫 `breakProp`（沒有真的揮劍去打）→ 事件 `subKind: "dreamStone"`，播出收集光圈＋紫色「+16」，沒有金幣。測試用的存檔看完已還原。`npm test` 1319 過、0 失敗；基準與 goldens 沒動。

接手清單：
- **第 1 輪（C3 測試場地）七張票 #2–#8 都做完了（2026-12-08，commit 在 `arch/refactor`，沒推送）**：測試都從 `tests/arena.mjs` 搭場地（空房間、技能測試場、區域敵人場、首領場、多位英雄；`idle`／`advance`）。#8 收尾：`tests/arena_guard.mjs`＝自動檢查（測試檔直接建房間、或自己再寫一份不按鍵輸入就失敗，訊息指到共用場地；例外清單、每項有原因與准許次數），掛在 `tests/arena.test.mjs` 最後兩個測試；BATCH_GUIDE「測試怎麼寫」、ZONE_PACK_GUIDE「測試怎麼搭場地」、CONTENT_RULES 都改成「一律用共用場地、缺場景就擴充它」並附各場景的範例（範例都實際跑過）。遊戲程式、凍結基準、goldens、回放腳本整輪沒動。細節與例外清單：**`docs/arch/R1_TEST_ARENA.md`**。
- **第 1 輪的程式審查也做完了（2026-12-08）**：行為零差異（審查另外做了一套工具重比 2783 個世界）。修掉：誤 commit 的 `docs/img/moon_werewolf_2026-12-03.png` 從版本控制拿掉（還在 `aa5b3d9` 的歷史裡；使用者 2026-12-08：不用改寫歷史）、`tests/arena.mjs` 檔頭、兩個沒用到的變數、自動檢查的不按鍵規則加寬（例外清單變 10 個檔）。看過決定不動的記在 R1_TEST_ARENA 最後一節。規格 #1 已關，第 1 輪結束。**第 2 輪（C1 特效的事實與大小）已經規劃完、還沒施工（2026-12-08）**：規格 GitHub issue #9，七張票 #10–#16（照編號順序、一次一張）。使用者的三個決定：畫面只「修壞的＋稽核清單」、驗收「做一頁前後對照」、手寫畫面「一起換掉，一樣要有對照的給我看。以後這種跟外觀有關的改動，需要用眼睛看的，都要給我對照」（最後一句是長期規則）。施工要看的都在 **`docs/arch/R2_FX_FACTS.md`**。**下一步＝做票 #10**（解析結果快照＋「改之前」的圖＋對照頁骨架；任何畫面改動之前一定要先做完這張）。規格 #9 要等使用者看過對照頁才關。
- 做法是省事版（使用者 2026-12-08）：Claude 只問最重要的決定、使用者掃一眼說可以，之後規格、切票、施工都由 Claude 自己做；細節在 ARCH_REVIEW 的「做法」。使用者這段期間不做別的修改，`main` 不會動。
- 每一輪結束更新 ARCH_REVIEW 的進度表與 PLAN「架構整理」的狀態。

## 2026-12-05（三）scout、鐵砧之心不播盾、冰霜穹頂半徑 4、冰拳再按 1 秒＋再按倒數、蓄力改按住、個人檔案、商店刷新按鈕、商人前的營火、刪除護盾之心

使用者 2026-12-05 的 6 項：
1. **測試控制台 `scout [on|off]`**（cton 之後）：`run.devScout`，`map_fog.js nodeRevealed` 全部回傳 true——地圖上所有地點的類型與修飾器都看得到，之後的區域也一樣，再打一次關。`ui.js` 地圖的畫面鍵含這個旗標（開了馬上重畫）。
2. **鐵砧之心**：第 4 擊推開的 `impacts/shield-block`（側視的四分之一盾）拿掉，`strike: []`（空陣列＝不退回預設特效）。audio_events 的「認得出聲音家族的比例」改成只算有命中特效的記憶。
3. **冰霜穹頂半徑 2.5 → 4**（說明寫的「半徑 {p.radius}」；照舊 ×1.5 長到 6）。特效：圓頂 divine-shield 原本 `once: 3` 固定在第一拍的大小（不會跟著長大）→ `sustain`（每 0.5 秒的區域事件更新同一個實例的半徑）＋`dy 22`（模組的泡泡中心在 CY −22，放回地面圓心，外框＝判定圓）；
   結束爆發 snowflake-burst（固定約 1.5 格）→ `custom/ice-spike-ring`（照最後半徑 6）＋ground-slam。預覽量過：施放 100 tick 時判定 5.1 格，泡泡外框對得上。
4. **冰拳架式再按（拳衝）冷卻 3.5 → 1 秒**（星座「連拳」−50% → 0.5 秒）。**再按要等的都顯示**：處理器加只讀的 `recastWait(world, hero, skill) → { at, total }`（冰拳架式 dashReady、旋風斬 recastOpen、聖光射線 cancelAfter、化身火球 recastOpen、
   隕星天降 nextUse、聖土庇護 movableAt、震退屏障／毀滅光束 action.open），`hud.js` 在等待中把圖示蓋暗、倒數秒數、標籤變灰；能按才發亮。不加模擬狀態（單人基準不受影響）。
5. **蓄力＝按住、放開＝放出**：只改輸入層（`src/input/input.js`）——每 tick 看「這個槽正在蓄力（main.js `chargingOf`：hero.action.kind === "charge"，毀滅光束的 beam 除外＝照舊再按停止）而按鍵已放開」→ 送一次按下＝模擬收到的再按。
   用現況判斷而不是放開的那一瞬間：快速點一下（蓄力下一 tick 才開始）與多人客端都對；被擋下（例如還不能放）隔 250 毫秒再送。右鍵（技能 1）另外記按住。舊的「再按一次」照樣能用。
   蓄力中技能標籤寫「放開」。說明改成「按住蓄力…放開…」：蓄力狙擊、巨冰投擲、霜盾橫掃、新星爆發、蓄力墨雨、烈陽重錘、蓄力火彈、黑暗衝鋒、靜電逸散、星座「藍之型」「蓄印」「自爆星」。
6. **個人檔案**（標題的新按鈕；`src/ui/screen_profile.js`）：左邊大張角色形象圖（米色畫紙裝在金框裡；預設最常玩的角色，點右邊的角色換）、熟練度條、角色的局數／勝場／擊殺／最高等級／最多通過區域／靈薄獄最深；
   右邊總覽 10 格（開啟的夢境、勝場＋勝率、擊殺、累計金幣／夢塵、最高等級、最多通過區域、熟練度總等級、靈薄獄最深、最近遊玩時間）、角色列表、最近 20 局。只讀玩家檔案已記的數字（`profileSummary`）。
   形象圖：`/Users/roy/Downloads/未命名檔案夾/hero新形象圖` 的 8 張 1024×1536 PNG（共 16.6 MB）→ `assets/img/heroes/<角色>.jpg` 600×900 JPEG（共 1.1 MB）；伊芮沒有圖，用像素人形。背景音樂同大廳。
- 同一天追加的兩項：
  7. **商店選單的「刷新貨架」按鈕（白金幣）**：session edit op `{ type: "refreshShop" }`（`refreshFromMenu`：花 1 枚、還沒賣出的貨全部換新、syncLoot 讓選單與多人客端的即時貨架跟著換）；
     按鈕在「商人的貨」標題下（剩幾枚、滑過看說明；沒有白金幣時灰掉）。星座「白金之星」「白金戰利」的說明改成在選單刷新。
  8. **地上的貨拿掉，換成營火**：renderer 不畫 `loot.shop`（攤位位置照舊存著給選單用；`drawShopGoods` 刪掉、貨架的光也拿掉），攤位（前 4 個）的中心放一堆營火（`renderer.js shopFire`，
     只是外觀、沒有碰撞，跟一般營火同一套圖、火焰與光）。地上的貨不再是互動目標；**對商人按 F＝打開商店選單**（原本有白金幣時按 F 會直接刷新——改到選單的按鈕，免得誤花）。
  9. **刪除精華「護盾之心」**（essence.shield_heart，規格 essence.0096）：加進 `src/content/removed.js`（定義留在批次檔；不會掉落、圖鑑看不到，舊存檔讀檔時移除）。
- 收尾檢查補的：
  - 多人：`main.js chargingOf` 用 `asLocal` 讀自己的英雄；放出的按鍵重送間隔 250 → 1000 毫秒（客端看到的蓄力晚一個來回）。測試「多人客端：按住 40 tick 再放開」（單程延遲 300 毫秒，房主只蓄力一次、揮出一次）。
  - 個人檔案點別的角色不重播整個面板的進場動畫（no-rise）。
  - 冰霜穹頂結束的冰刺環照半徑 6 畫滿（strip 圖對過判定圓）。鐵砧之心第 4 擊的聲音沒變（shield-block 本來就沒有自己的聲音家族，照舊是預設的命中聲）。
- 測試：`tests/profile_recast_scout.test.mjs`（個人檔案數字、形象圖、recastWait 只讀、冰拳 1 秒、scout、穹頂半徑、多人客端按住放開）；coop_run（對商人按 F 開選單、選單刷新只花自己的白金幣）；stars_hooks（白金幣改在選單刷新）。
- 瀏覽器（預覽分頁）看過：個人檔案（空的與有紀錄的；測試用的紀錄看完已還原）、冰拳拳衝倒數 0.7、冰霜穹頂外框對到判定、按住霜盾橫掃 40 tick 還在蓄力（標籤「放開」）→ 放開就揮出、點一下＝最小蓄力、scout 8 → 0 個迷霧、鐵砧之心第 4 擊沒有盾。
- 重凍：4 個單人基準（hero_rimeforge_darkcave、rules_lucid_evil、boss_lampseer、special_obliviax＝寒鑄的穹頂半徑與拳衝冷卻）；goldens 沒變。event_sites 重新產生。`npm test` 1318 過、0 失敗。
  注意：hero_rimeforge_darkcave 重凍後機器人在第 3 間倒下（原本走滿 4 間），這個基準涵蓋的房間少了一間。
- 附註：形象圖的檔名寫了新名字（青峰、赤砧、蘚語、星屑匠），角色名沒有改（使用者沒說要改）。

## 2026-12-04（二）詛咒說明、游標、召喚物救援、指引祭壇大圈、商店選單、鉚影普攻、曙線不震、霜盾橫掃與割喉暗刃特效、全面改名

使用者 2026-12-04 的 12 項：
1. **詛咒滑過看效果**：徽章原本用瀏覽器 title（要停一秒、遊戲中常看不到）→ `run_badges.js installBadgeTips`（data-tip＋遊戲自己的說明框，滑過立刻出現；HUD、地圖、暫停、大廳的清醒夢徽章都適用）。瀏覽器看過。
2. **輕語的召喚物卡住救援**：`heroes_more_summons.js rescueStuck`——離主人 > 6 格又 1.5 秒移動不到 0.4 格（攻擊、暈眩中不算）→ 傳送到主人身後走得到的地方（`reachableSpot`），冒一團煙（summon.spawn teleport）。測試在 required_b。
3. **游標選項**：新檔 `src/ui/cursors.js`（金色十字（預設）、青色準星、紅色圓圈、白色十字、大箭頭、系統細十字；SVG data URL 套在 #game）；設定（Esc → 設定 → 游標）。
4. **指引祭壇照規格的大圈**（規格 Shrine_Guidance：range 半徑 15、explodeDelay 1 秒、healDelayByDistance 0.02）：`room_mods.js guidanceBurst`——按下後 1 秒在祭壇炸開半徑 15 格的回復圈（`guidance.burst`，holy/heal-aoe 照半徑畫），圈裡每位站著的英雄依距離晚一點回復；補完再提交一次存檔（`w.flags.guidanceHealed`）。
   清醒夢：按的人照舊（魚鱗、閃夢瓶），隊友照祭壇比例（閃夢瓶時不回）。測試 `tests/guidance_burst.test.mjs`。
5. **多人分享精華**：本來就可以（丟到地上沒有保留，隊友撿得起來、裝得上）——加了測試（coop_run「精華也能分享」）。
6. **祭壇說明 de-slop**：指引、祝福指引、殘留的指引、昇華、命運、崩解、憎恨、末日之口、墜星、秘藏、祈願祠、迷憶石、艱難戰鬥、遍地黃金、純夢的說明與互動提示改寫（短句、直接說要按什麼、會得到什麼）。
7. **霜盾橫掃（原霜擋）的錐形**：新模組 `src/render/fx_custom/frost-cone.js`（照判定半徑與半角噴滿扇形：翻滾霜霧、風紋、冰晶、邊緣一圈冰刺閃白碎掉）；蓄力越久越大（evOpts halfArc）。其他有同樣問題的招式 → **`docs/FX_AUDIT_2026-12-04.md`**（只回報、還沒修）。
8. **鉚影普攻**：出手 0.25 → 0.1 秒（跳傷害不再延遲）、射程 3 → 3.8、60° → 80°（使用者規則，規格 attack.0004 是 0.25／3／60）；刀光照判定縮放（fit）。
9. **割喉暗刃（原沉默割喉）**：原本 arc-sweep 平塗扇形＋shadow/curse（會在英雄身上畫出 pixelfx 的替身人形）→ 暗紫 `custom/crescent-slash`（照 5 格、120°）。其他非 pixelfx 畫法 → 同一份 `docs/FX_AUDIT_2026-12-04.md` 的 Task B。
10. **商人改成選單**：靠近貨架按 F 或 Ctrl → 編輯面板右邊多一欄「商人的貨」（圖示、名稱、等級／品質、價格、「買」；滑過看說明卡）。買到的直接進空槽或拿在手上（手上有東西就放腳邊，多人保留給買的人）；地上的貨只是外觀，賣掉就消失。
    session edit op `{ type: "buy", uid }`（`buyFromMenu`）、事件 `item.buy`（金幣聲＋「−價格」）。瀏覽器看過買冰川巨槌。
11. **曙線不震**：`skill_fx_recipes.js NO_SHAKE_SKILLS`（技能事件的震動與衝擊波）＋ event_fx 的 `PASSIVE_SHAKE.beamOfLight = 0`（暴擊命中的震動）。
12. **記憶／精華全面改名**：222 個改名（38 個不變），對照表 **`docs/RENAMES_2026-12-04.md`**。改 `<id>.name`，並把說明、星座、簡介、獎勵、配裝說明裡提到舊名的 133 段文字換成新名。
    使用者的規則覆蓋「玩家可見名稱用規格包原創名稱」（CLAUDE.md 規則 3 已註明）。
- 收尾檢查補的：
  - 多人保留（claim）到手就失效（`run.js strip`）：祭壇／商店拿到的精華裝上再丟出去，隊友撿得到（原本保留跟著物品走，丟出去還擋隊友）；測試補「保留給第一位的精華」。
  - 商店選單在多人客端讀即時的 `world.loot.shop`（客端的 run 只在進房時送一次）；net_core 測試「商店選單（客端）」。
  - 召喚物救援不誤判：聽集火／移動指令站在指定點、貼著敵人等攻擊冷卻都不算卡住。
  - `guidance.burst` 原本沒接到 event_fx（不畫）→ 接上；heal-aoe 是很扁的側視環，stretchY 3.6 拉成俯視的圓，跟判定一樣半徑 15 格。
  - 曙線：暴擊的推近與色差也關掉（PASSIVE_SHAKE 的 0 原本被當成「沒設」）；預覽量過鏡頭震動＝0。
  - 其他東西的名字裡的舊招式名：配裝「格擋飛刃・反擊流」、獎勵「鐵壁格擋」「爆裂架式・野火」。角色稱號「鉚刃刺客」沒改。
- 瀏覽器（預覽分頁）看過：詛咒說明框、商店選單（買冰川巨槌→進 Q 槽、扣金幣、貨架少一件）、指引祭壇的大圈（擴到整個房間、補血）、游標設定（點了會換、存起來）、霜盾橫掃的寒霜錐（邊緣冰刺沿扇形一圈）、割喉暗刃（暗紫月牙）、鉚影普攻（揮出後 0.1 秒跳傷害、刀光變大）、曙線鏡頭不震。
  輕語召喚物的傳送只用測試確認（沒在畫面上看）。
- 已知：按了指引祭壇 1 秒內離開房間，金幣扣了但回復圈不會炸（房間換了，排程跟著消失）。
- 重凍：4 個單人基準（hero_rivetshade_kilnridge_easy、boss_cinder_titan、special_erebos＝鉚影普攻；hero_mosswhisper_windmast＝召喚物救援）＋ goldens。`npm test` 1313 過、0 失敗。

## 2026-12-04 功能鎖改「開過一場」、15 招特效重做（pixelfx）、橢圓判定、星座刪改、重凍基準並推上線

使用者 2026-12-04：既視感／清醒夢／靈薄獄也跟星座一樣第一次鎖住，「開過一場就可以，不用真的打完」，解鎖後不顯示鎖住文字；一批特效調整；星座 0260 補懲罰、0037／0178 刪除；「全部做完，自己 re-freeze 然後推到線上版」。
1. **功能鎖**：新檔 `src/ui/feature_lock.js`（`featuresUnlocked`＝玩家檔案 `runsStarted` > 0，舊檔有結算紀錄或角色局數也算；`markRunStarted` 在 main.js 開新局／多人開局時 +1）。
   星座（`star_board.js starsUnlocked` 改呼叫它）、既視感、清醒夢、靈薄獄共用；鎖住時大廳區塊變灰、按鈕停用、顯示「🔒 開過一場冒險後解鎖」，解鎖後不顯示；大廳導覽的鎖住說明也只在鎖住時出現。
2. **特效（全部 pixelfx 配方）**：
   - 通用縮放 `src/render/pixelfx_scale.js`（Painter 座標多乘倍率，配方 `scale`／`fitScale`／`stretchY`；fx_bridge 畫之前設定）；配方新增 `dx`（左右偏移，跟隨時也算）、事件 `variant`（`strike.spin` 這種鍵）。
   - 新自製模組（`src/render/fx_custom/`）：`crescent-slash`（俯視月牙斬，可雙斬、爪痕 claws、血、橢圓 squash）、`ice-spike-ring`（身體為中心的圓形冰刺）、`cleave-crack`（重斬裂地）、`jaw-chomp`（巨顎張開→咬合）、`flame-trail`（衝刺火焰拖影）；`buff-aura` 加 `frenzy`（血性狂亂：心跳紅光、血色火舌環、血霧、怒紋；配方 `buff_fx.js frenzyAura`）。
   - 火舌長鞭：`melee/whip-crack` 依長度縮放，鞭響約 0.15 秒＝傷害時間；命中閃光＋小爆。狂亂失序：三道血爪＋身上 frenzy。霜牙雙掃：兩段爪痕。雙衡劍：雙月牙（依半徑與半角）。
     寒潮俯衝：ice-spike-ring。燼環：每 0.5 秒的區域事件都重播一次火環（重疊蓋滿 3 秒）。引燃烈性：單體只有小爆點，真的爆炸才播爆炸。回焰井：打的地方播、自己身上不播。
     開卷斬：月牙斬。蝕心重擊、冥衝：fitScale 縮小（仍稍大於判定）。屠場重斬：cleave-crack。巨顎吞噬：jaw-chomp（咬到底對上傷害）。灼步突進：身後火焰拖影。
   - **迴刃**：保留飛刃圓舞的 `melee/spin-slash`，用 stretchY 拉成橢圓並以 dx／dy 校正到英雄中心；**判定改成橢圓**（上下 0.75 倍，`params.ellipseY`）。
   - **月契躍 迴斬契**（noJump 星）：狼原地轉一圈撕裂（橢圓雙爪痕 `strike.spin`，狼的姿勢左右快速翻轉 `enemy_anim.startSummonSpin`）；判定也改橢圓（上下 0.75）。
   - 判定新形狀 `ellipse`（`geometry.ellipseHitsCircle`、`areas.shapeHits`）。測試的「主特效最多 4 個」限制依使用者指示拿掉。
3. **星座**：0260 行日（燼砧灼輪壓）蓄力時不再加護甲（`star.noArmor`）；0037 豐饒、0178 重膛刪除（`removed.js`，讀檔時從 run.stars 拿掉）；伊芮相關先不管。`docs/batches/stars_coverage.md` 重新產生。
4. **重凍**：上一批（迴避＝不可碰撞、宿慧之星）加上這批（迴刃橢圓、行日、刪星）改變的 7 個單人基準 `--force` 重凍（hero_rivetshade_kilnridge_easy、hero_emberanvil_hushbell、rules_stars_dejavu、edit_midcombat、boss_cinder_titan、boss_despair_azurak、special_polaris），`npm run goldens` 更新回放基準。`npm test` 1309 過、0 失敗。
   瀏覽器（圖鑑預覽、逐 tick）看過：鎖／解鎖、雙衡劍、狂亂失序（爪＋狂亂光）、迴刃（置中、橢圓）、迴斬契轉圈、灼步突進拖影、火舌長鞭（鞭響＝傷害那一 tick）、巨顎吞噬（咬合＝傷害那一 tick）、
   引燃烈性兩種情況、回焰井（自己身上沒特效）、燼環；16 招都在遊戲裡播過、主控台沒有錯誤。寒潮俯衝、開卷斬、蝕心重擊、冥衝、屠場重斬、霜牙雙掃只用離線逐格圖（scratchpad strip.mjs）對過大小。
   推送前的檢查修了一個：**命中的打擊感（震動＋衝擊波）原本只看 `strike` 配方**，引燃的單體命中（strike.small）被當成爆炸而大震、大白光 → `fx_sounds.recipeFamily(def, phase, variant)` 先看這次真的播的細分配方。
   燼環的火環沿用 vendor fire-ring（南北比較稀），使用者只要求「多播幾次蓋滿時間」，形狀沒改。

## 2026-12-04 星座照補充規格包重做、第一次玩鎖星座、迴避改「不可碰撞」、打擊判定稽核

使用者 2026-12-04：「1.把星座做好，並且第一次玩先鎖定這個功能，至少進去玩過一場才解鎖 2.把迴避無敵拿掉（改成跟規格一樣）3.幫我去抓打擊判定跟特效明顯不符的招式，比如火舌長鞭，然後回報」。
補充規格包：`/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/star_spec_supplement_2026-12-04 2`。
1. **星座鎖住到打完第一局**：`star_board.js starsUnlocked(profile)`（結算紀錄 history 或任一角色 runs > 0）；沒解鎖時 `starsForRun` 回空陣列、選角畫面的星座按鈕顯示 🔒、按下提示「完成一場冒險後解鎖」。瀏覽器看過。
2. **迴避＝不可碰撞**（規格 UncollidableEffect；新檔 `src/sim/uncollidable.js`）：`hero.uncollidableUntil`。敵方的範圍／近戰判定與投射物打不到（投射物穿過去），
   但身上狀態的跳傷害（燃燒、流血…）照樣扣；不是無敵。所有迴避、衝刺類位移改用 `grantUncollidable`；規格另外給無敵的（閃星 Se_M_Flicker、霜沿行、雙刃旋轉）照舊無敵。
   敵人自己算碰撞的地方改用 `passesThrough`。說明文字（側掠、疾步、羽步、讀取提示）改寫。測試 `tests/uncollidable.test.mjs`。
   → 會改變 6 個單人基準（hero_rivetshade_kilnridge_easy、hero_emberanvil_hushbell、edit_midcombat、boss_cinder_titan、boss_despair_azurak、special_polaris）與回放基準（replay ×3、assets ×1），**還沒重凍，等使用者同意**。
3. **打擊判定 vs 特效稽核**：報告 `docs/HITBOX_FX_AUDIT.md`（證據圖 `docs/img/hitfx/`），**只回報、還沒修**。火舌長鞭已人工確認。
4. **星座照補充包重做**（305 顆逐項對照：`docs/batches/stars_coverage.md`，由 `node tools/stars_coverage.mjs` 產生，改之前的稽核報告在 `docs/batches/star_audit/`；稽核 188 顆有差異：165 顆已補正、17 顆部分、4 顆未改（使用者決定）、0178 照規格程式碼待決定、0133 維持使用者例外；117 顆核對一致沿用；216 顆有指名的測試）：
   - 通用星 0001–0063（屠王含小頭目、凝神衰減永久、萬象只對四元素敵人且算暴擊、燎原只加燃燒、沉鋒攻速加法、開戰旗幟＝施放、裂幕只放大打在護盾的部分、
     不屈每局一次 25% 生命＋暈眩擊退、霧鏡改「受傷後 1 秒免疫」、澄心每次刷新都縮短、汲取乘普攻倍率且暴擊 ×2.5、扒竊只算普攻、玻璃口袋扣持有金幣、
     初光改「第一顆裝上的」、遺寶改掉 3 顆品質 10 普通精華、宿慧改「開局多一個 4 級隨機記憶」、引光受祝福 +80、買賣藥香每位商人 3 次、豐饒多掉的跟主要那件同稀有度）。
   - 共用：5 級型最多 4 段（5／10／15／20 級）、每級型用 (等級−1)；星的比例減冷卻一律「最大冷卻 × 比例」；「首領」條件含小頭目、獵人＝那隻敵人帶獵人增益；
     新增星座跨房狀態 `run.starState`（`applyStars` 的 ctx.state：一局一次、永久累計）；給別人的治療／護盾倍率 `healDealtAmp`／`healSelfAmp`／`healSummonAmp`／`shieldDealtAmp`（heroes_more_common.js）；
     彈性星套到「每一個」裝著的同名記憶；`countElementSkills` 可算被動與 descTags；商店的折扣／加價改相乘；拆解夢塵倍率改相乘；夢塵癮（Yubar）的收入 +20% 走 `dustIncome`。
   - 角色星分五組修（伊芮／葉縫、寒鑄／鉚影、燧痕／霧刃、苔語／燼砧、星屑）：說明文字的招式名全部改成遊戲裡的名稱，拿掉「尚未」。新檔 `src/sim/batches/stars_more_bismuth.js`。
   - 測試：`tests/stars_generic.test.mjs`＋五個 `tests/stars_<組>.test.mjs`（共 146 項）。`npm test` 1298 過、11 失敗，失敗的全是下面列的基準（6 個單人基準＋宿慧之星的 rules_stars_dejavu＋回放 ×3＋素材 ×1）。
   → `rules_stars_dejavu` 單人基準因宿慧之星改變（還沒重凍）。
   **使用者要決定**（都還沒改）：0058 藥水機率（規格程式碼乘 1.0＝沒效果，說明寫 +100%；現在照說明）、0037 豐饒（規格是祭壇多一個選項，本作沒有選項介面，現在是多掉一件）、
   0070 伊芮遍照圈外治療也給召喚物、0216 商人的貓、0178 重膛英雄後座力要不要也 +40%（現在照程式碼只放大敵人擊退）、0260 燼砧灼輪壓「蓄力時沒有護甲」、0264 聖域「+1」＝每 3 下強化（假設）。
   使用者規則優先而略過的：0098、0163 的蓄力／斬後減速（招式不影響移動）；0133 冰拳架式需求維持 50。
   已知近似：0282／0253 沒有 AP%／AD% 屬性所以不乘；0296 擊飛用暈眩代替；0096 自鳴只對射程內敵人；0140／0144 寒鑄給隊友護盾的部分目前沒有技能會觸發。

## 2026-12-04 小修第四批：精粹層數、護盾、難度、淨泡特效、旋箭音效、星座彈性、回血音效、打擊感＋三份稽核

使用者 2026-12-04 的清單：
1. **精粹的層數看得到**（使用者更正：只要英雄這邊的，敵人身上的不用）：新檔 `src/sim/gem_stacks.js`（showGemStacks 寫 `hero.gemStacks[uid]`，純資料、只給畫面）；
   赤晶坩、終焉刻、召雷鈴、神恩信標、主宰冠、霜震核、餘燼長尾、沉星環會寫層數。HUD 在精粹插槽正下方畫數字；記憶自己的層數（state.stacks／layers：星塵、填彈、羽環…）畫在圖示右上（`hud.js paintStacks`）。不影響模擬（單人基準不變）。
2. **淨泡的特效位置不對**（使用者：「水球的位置不對，實際正確的位置是一個小光條」）：water-orb 是漂浮型特效，本體畫在原點（地面）上方 52 像素，當投射物本體就飄在判定上方約 3 格。
   `fx_player.js FX_ADJUST` 加 `float`（water-orb 52、arcane-orb 52、void-orb 62、ball-lightning 42），投射物本體自動往下補；同樣的問題也修好了敵人吐液、幻膚飛彈、霧尾、絕望之蠅、光之球、迴乙光。
   淨泡改成：施放時 `water/water-jet` 水柱（從手上噴到射程盡頭）＋水彈本體。影行、環羽原本用 magic-missile（一整段自己會飛的動畫，跟判定對不上）→ 影行改 void-orb、環羽改羽箭。瀏覽器看過淨泡。
3. **旋箭沒有音效**：有對照，但音量 0.25＋距離衰減（最低 ×0.3）＋低優先度，實際聽不到 → 0.5／優先度 45；同類太小聲的也調大：小頭目法球、血棘、冰／光投射物、敵方範圍攻擊、敵人旋轉。
4. **血條上看得到護盾**（像 LoL）：白色一段接在目前生命後面，生命＋護盾超過上限時整條縮放；數字顯示「生命 +護盾 / 上限」。
5. **左上角顯示難度**（「難度・普通」；靈薄獄＝「靈薄獄・深度 N」，困難橘、夢魘紅）。
8. **星座盤的彈性星**：指定的招式沒在起始配裝裡 → 變暗（還是可以選，滑過顯示原因）。`star_board.js` 收 `equipped`。
9. **移除回血音效**：`heal`、`hero.bossHeal` 改成刻意安靜；治療類記憶的命中改用聖光聲；`heal` 從 sounds.json 與 README 拿掉（音檔還在）。
10. **打擊感**：`skill_fx.js impact`——依特效配方的種類（跟聲音同一套分類 fx_sounds.js）：爆炸／砸地／內爆重震＋衝擊波，雷／鈍擊／光束中震；終極技 ×1.5＋閃光、終極架式開場也震；
    精粹的落雷、爆炸觸發、英雄投射物命中爆炸類也會震（70ms 節流，震動是累加的）。
6／7. **稽核（只讀）**：
   - 數值：角色、敵人基礎數值、記憶係數與冷卻、精粹、難度曲線、波次表都跟規格一致（終極技冷卻 ×0.5 是使用者的決定）。會讓遊戲變簡單的：規格的「普通」本來就軟；攻擊不減速、終極充能減半、打完首領回滿、既視感（使用者決定）；
     裂冠的判定比規格小（GAME_AUDIT R3）；地面持續傷害 0.3 秒閘門把快速跳的傷害吃掉一半以上（墨簷哨雨、穴螈水柱、炎息、黑洞）；預判曲線寫死普通難度；部分召喚物沒吃難度生命；迴避＝完全無敵（規格是不碰撞）。**都還沒改，等使用者決定。**
   - 地圖：房間大小、英雄速度、迴避距離、碰撞半徑都跟規格 1:1，戰鬥房保留 97% 面積。感覺小是畫面：精靈約為地板比例的 2 倍、沒有透視、牆是一整圈深色樹冠；鏡頭 620 約等於原作 FOV 50° 的估計（規格包沒有 FOV）。熔脊三間（0027／0029／0031）被裁掉 26–47%。
   - 星座：305 顆都在、類別與上限一致；72 顆是近似做法。使用者：規格包本身不完整，會給補充包 → **星座等補充包再改**。
   - pixelfx：244 種用了 164 種；沒用的多半是側視整套動作（moves）、轉場、UI、天氣、小動物、拾取物、科幻；另有幾個合適但沒用到的（water-jet 已用在淨泡；life-steal、flame-pillar、storm-cloud、summon-rise、scythe-reap、boulder、wave-crash、arcane-beam）。ground-slam 49 次、hit-spark 45 次，重複偏多。

## 2026-12-03 小修第三批：鏡頭、迴避方向、碎穹耀、圖鑑演示、被動升級、大廳文字與預覽、控制台

使用者 2026-12-03 的清單（全部做了；4 個單人基準已重凍，使用者：「全部做完就自己 refreeze 然後推到 main」）：
1. **鏡頭再拉遠一點**：`src/render/renderer.js TARGET_W` 580 → 620（數字越大越遠；只影響畫面）。
2. **所有角色的迴避方向＝移動方向**（像女武神：移動中或 0.4 秒內有移動＝移動方向、完整距離；站著＝游標方向）：共用 `dodgeAim`（`src/sim/batches/heroes_more_b_util.js`），
   原本一律朝游標的星屑「閃星」、赤鐵「破陣踏」改用它。測試 `tests/dodge_direction.test.mjs`（每位角色）。
   → 用星屑／赤鐵的 4 個單人基準不同了（hero_emberanvil_hushbell、hero_cinderloom_nightmare、boss_despair_azurak、boss_trioath），其餘測試全過；已用 `--force` 只重凍這 4 個。
3. **碎穹耀一按就爆炸**：蓄力中每 1/3 秒的 zone 特效原本是 plasma-explosion → 改成依星體半徑縮放的星光地面（custom/ground-zone）；爆炸只在引爆（strike）。只改配方，不影響模擬。瀏覽器看過。
4. **圖鑑演示不再一直普攻**：`src/main.js usesBasicAttack`——普攻本身，或說明裡提到普攻／攻擊效果／攻速／連續命中的記憶才會普攻（「不能普攻」不算）。
   被動的演示改成反覆施放角色的起始 Q（「招式命中」類被動才看得到）；講到迴避的被動（裂響匠）演示也會迴避。終極技靠每輪重置冷卻＝充滿，照樣會放。
5. **被動可以升級**（規格：Identity 也是 SkillTrigger、isLevelUpEnabled，升級之井可升）：`equipment.identityLevel`（沒有＝1，舊存檔相容）、`run.js upgradeIdentity`（價格同記憶）、
   `hero.js` 建被動照等級、編輯面板的被動顯示等級與「升級」按鈕。照規格：升級之井、末日之口（Shrine_MawOfDoom 只看 isLevelUpEnabled）、首領之魂（Shrine_BossSoul 把 Identity 算進目標）可以升被動；
   昇華祭壇不行（規格拒絕 Identity 稀有度）、命運祭壇只收精華。`run.js identityEntry` 把被動包成可讀寫 level 的物件給這些祭壇用。末日之口吞掉被動＝回到 1 級（被動不能沒有——假設）；首領之魂沒選目標時的隨機升級照舊不抽被動。
   換成新的被動（rmm.identity）從 1 級開始。測試 `tests/identity_level.test.mjs`；瀏覽器在升級之井實際按過（40 夢塵、守鋒 1 → 2 級、英雄重建後是 2 級）。
6. **大廳文字**：既視感拿掉「免費」標籤、說明＝「開局帶著一件自選的記憶或精華。」；靈薄獄、選起始配裝、幻膚的說明照使用者的句子；清醒夢拿掉「（全部免費）」。
   - 選起始配裝的記憶平常只顯示**精簡說明**（不寫數字，`src/content/skill_briefs.js` 的 `<id>.brief`，角色專屬的 Q／R／被動全部都寫了），**按住 Ctrl** 換成完整數值（`item_view.js descBlock`，body.show-detail）。
   - 每張記憶卡右上角的眼睛圖示（使用者：不要寫「預覽」兩個字）：頭像的位置換成小框播這個記憶（跟圖鑑同一個預覽，`main.js` 的小框預覽現在圖鑑與大廳都能用；換角色時停掉）；既視感視窗選了記憶，說明卡下面（原本空著）也播預覽。
   - 既視感選中的物品卡被下面按鈕擋到 → `.dejavu-current` 下方留 8px。
7. **拿掉玩家看得到的「規格／本作／假設」**：星座說明 81 條的括號註記（規格有什麼、本作怎麼做、假設）刪掉或改寫成玩家要知道的效果；圖鑑拿掉規格編號（`cx-ref`）與「規格房號」；
   其他開發口吻：圖鑑「直接讀取遊戲內容資料…」、標題的「原創・單人」、大廳副標。掃描指令：locale 合併表裡已經沒有 規格／本作／假設／原版。
8. **控制台**：平常只有 `help`、`reset`（刪除存檔重來：續玩、多人續玩、星座與熟練度、結算紀錄、導覽紀錄；設定保留；要再輸入 yes 才刪，然後重新載入）；
   輸入隱藏指令 `cton` 才開放全部指令（到重新整理為止）。F9 自動示範不在控制台裡，沒動（玩家按得到）。reset 的「yes」實際刪除沒在瀏覽器跑過（會清掉預覽頁的資料），取消與 cton 都試過。
9. **編輯配裝面板（Ctrl／Tab）的被動與迴避也能滑過去看詳細說明**（跟記憶一樣的說明卡；被動照目前等級）：`edit_panel.js` 的 `.fixed-skill`。瀏覽器看過守鋒（等級 1）與追風步的說明卡。

## 2026-12-03 遊戲搬到 main，GitHub Pages 改從 main 部署

使用者 2026-12-03：「把遊戲弄到 main，page 也是」。`mp/framework`（1.0 與之前所有工作）合併進 `main`，GitHub Pages 的來源改成 `main`；之後平常在 `main` 上工作、推送 `main`＝重新部署（推送前先問）。
`mp/framework` 也推到同一個提交，留著當舊分支（不再部署）。CLAUDE.md、MULTIPLAYER_STATUS.md 的分支說明已改。

## 2026-12-03 1.0 正式版：單次致命傷害保護、冰槌砸下、蓄力預警（推上線）

使用者 2026-12-03：「Se_HeroOneShotProtection 實作」「冰川巨錘還要加上巨錘錘下的特效」「蓄力類的記憶可以加上一個蓄力的預警」「re-freeze，然後推到線上版（1.0 正式版）」。
1. **單次致命傷害保護**（`src/sim/one_shot_protection.js`，照規格 Se_HeroOneShotProtection 與 portable/hero_hit_protection_reference.mjs）：
   生命 > 80% 時一直把保護窗延到 0.7 秒後（預製值 0.7，不是程式碼預設的 0.5）；窗口裡被打到 ≤ 15% → 生命設成 15%、這個房間用掉（換房再有；換配裝重建保留狀態）。
   用掉那一下之後窗口還在（規格只看到期時間）。詛咒「碎身」「易碎」、精華「盾心」關掉；心錨錨鍊斷裂（IgnoreDamageImmunity）擋不住。救到時英雄身上一閃護盾＋聲音（`hero.oneShotSave`）。
   測試 `tests/one_shot_protection.test.mjs`；魂燈與多人倒地的測試改成先關掉保護（它們測的是保護之後的機制）。
2. **冰川巨槌的冰槌砸下**：新的 `custom/ice-hammer`（俯視：影子變大、槌頭在施放＋延遲＝0.45 秒落地 → 白閃、衝擊環、地裂、碎冰），配方放在起手（cast），落點＝槌頭中心 4.11 格；命中時槌頭中心的寒霜衝擊＋判定大小的掃光。瀏覽器看過落下與落地。
3. **蓄力記憶的放出範圍預警**（`src/sim/skills/charge_preview.js` 只讀模擬算形狀，`vfx.js drawChargePreview` 畫成英雄色的預警，內層隨蓄力填滿、快滿閃白；只畫自己的英雄）：
   定星射、鑄霜投、霜擋、熾弦、積霆、冥衝、暮雨（索敵範圍，只畫外框）、烈陽砸、碎穹耀、交錯刃（藍之型）、迴響圈（蓄印）。公式直接用各招放出時的同一個函式。
   測試 `tests/charge_preview.test.mjs`（每招蓄力中有形狀；霜擋／烈陽砸／積霆放開時預覽＝真正判定；預覽不改模擬）。瀏覽器看過霜擋的扇形隨蓄力變大。
4. **基準重凍**（使用者同意）：17 個單人基準＋`npm run goldens`；之後 1154 個測試全過。rules_limbo3 從 4 間變成 2 間就倒下（沒有受擊無敵＝靈薄獄 3 的機器人撐不久），涵蓋範圍變小，之後可以換一個比較會打的情境。
5. 版本號 1.0.0（package.json；git tag v1.0.0）。README.md（給別人看的）沒有任何程式、測試或工具讀它，AI 接手看的是 CLAUDE.md 與 docs/；`assets/audio/README.md` 才有測試檢查（音效槽位表），不要動那份。

## 2026-12-03 拿掉受擊無敵、特效大小對齊判定（第二批小修）

使用者 2026-12-03：「移除每次受到攻擊後，玩家都會獲得 0.3 秒的無敵時間（持續傷害沒設間隔的要照規格設）」「修湮滅戰吼的特效，順便看還有沒有其他招式有這個問題」「精粹缺少觸發特效 → 哪些？」。
1. **沒有受擊無敵了**（`src/sim/combat.js`；規格沒有，查證在 GAME_AUDIT 第三輪）。
   - 掃描（每隻敵人 30 秒、每位首領 75 秒，英雄鎖血站在旁邊）：會在 0.3 秒內重複打英雄的來源都**已經有自己的間隔**（風桅疾風 ~0.23 秒、星紗柱 0.2 秒、凜冬旋風 0.28 秒…，都是資料裡的規格值）；
     同一 tick 好幾下的是好幾發不同的投射物／光束同時中（裂冠飛彈、曙核多道光束、晝蝕落雨…）＝規格沒有受擊無敵時本來就會這樣。地面持續傷害每個來源也都有自己的間隔（照規格），使用者先前決定的「所有地面傷害共用 0.3 秒一跳」保留。
   - 第二次掃描（以英雄為單位、不分來源，連續 ≥5 個 tick 都被打、間隔 ≤0.13 秒；加上小頭目 5 種特技、6 種幻膚、首領困難招式池）：只有逐風幼影（三隻的 12 連爆點各 0.2 秒一個疊在一起）、
     燧封王困難池的奔燧（規格：6 秒衝撞，每目標 ≥0.1 秒一下 0.25×AD）、曙核召喚的燼行者燃燒地面＋光束——全都是規格的間隔，沒有「沒設間隔」的來源。
   - 吃到一下照舊會清掉「這段無敵是迴避」的旗標（`dodgeInvuln`；原本跟著受擊無敵一起清，不清的話之後衝刺技的無敵會觸發迴避效果）。
   - 隔離驗證：在暫存工作樹把 0.3 秒受擊無敵加回去 → 29 個單人基準、全部 1147 個測試都過 ＝ 基準的差異**只**來自受擊無敵；特效與配方的修改不影響模擬。
   - 拿掉為了受擊無敵寫的繞路：撞牆擊退不再清掉無敵（會把技能給的無敵也清掉）；幕星織者黑洞最後 0.35 秒不跳傷害的本作設計還原成規格（一直跳到結束）；相關註解。
   - 測試：撞牆擊退（不再模擬受擊無敵）、裂冠困難池（英雄留在首領附近、特殊攻擊機率在測試裡拉高）、靈薄獄深度 6（同一 tick 好幾發一起中＝迷惘是 30 的倍數）。
   - **單人基準與回放基準要重新凍結**（受擊無敵拿掉＝整個戰鬥都變了）：sp_baseline 17 個（hero_flinttrail_inkcourt_hard、hero_rimeforge_darkcave、hero_rivetshade_kilnridge_easy、hero_mosswhisper_windmast、hero_emberanvil_hushbell、hero_cinderloom_nightmare、rules_limbo3、rules_curses、edit_midcombat、boss_riftcrown、boss_inkcourt_hard、boss_lampseer、boss_cinder_titan、boss_duskweaver、boss_trioath、special_polaris、special_light_warden）、
     replay／assets（`npm run goldens`）、net_snapshot 2 個（重播凍結的腳本：英雄在新規則下沒清完房／死了，腳本的「選路」對不上；基準重凍後自動跟上）。等使用者同意。
2. **特效大小對齊判定**：新的 `custom/cone-wave`（俯視扇形衝擊波，依半徑與角度縮放）→ 湮滅戰吼（20 格 60°，原本固定大小的暗影觸手只有約 4 格）；
   `custom/arc-sweep` 依判定 → 巨顎吞噬（4 格 180°）、沉默割喉（5 格 120°）、冰川巨槌（7 格 50°）；`fit: "reach"` → 燼泉禮的火環、焰刃突的火環、寒潮俯衝的冰刺（原本寫死 44／120 像素）。
   `fx_player.js` 的 `evOpts` 在事件沒有欄位時改讀判定形狀（扇形的 halfArc）；`src/audio/fx_sounds.js` 把 cone-wave 認成暗影聲（湮滅戰吼的聲音不變）。瀏覽器看過湮滅戰吼：扇形從英雄往前推到 20 格。
3. **觸發時沒有特效的精華**（8 個，都不是錯的特效，只是沒有）：滯環、赤壓匣、回芽芯、餘澤盞、凝甲節、尾金秤、羽刻、凜隙錐。

## 2026-12-03 小修：首領登場鏡頭、商人新畫法、大廳「？」說明

使用者 2026-12-03：「幕星織者一開始鏡頭位置不對。其他隻也檢查看看」「商人用新畫法畫」「大廳加一個『？』…最後提示可以去教學關。第一次開遊戲的時候可以提示去按『?』」。
1. **首領登場鏡頭**：首領改在原版房間的場地中心出生後，8 位的 `params.intro.shots` 還寫著舊手做房間的座標（幕星織者、燈眸、亞祖拉克、三誓斷界者、顎甲、遺忘獵者、厄瑞玻斯、光之獄卒）→ 鏡頭對到空地。
   現在焦點寫 `{ boss: true, dx?, dy? }`（`src/sim/encounter.js bossRelativeShot` → `{ entityId, dx, dy }`，`src/render/camera_director.js` 跟著首領再偏一點），登場掛點把首領移位也跟得上。
   測試 `tests/boss_intro_camera.test.mjs`：所有首領的登場鏡頭不准寫死座標；幕星織者實戰的焦點是首領本人。瀏覽器看過幕星織者：鏡頭在首領出生處。
2. **商人與商人的貓**改新風格（`src/render/sprites/merchant_styled.js`；`draw_world.js drawMerchant`、道具 cat）：深紫兜帽斗篷、背著貨的大背包（鋪蓋、卷軸、小鍋）、赭色披肩、錢袋、提燈（燈火在發光層閃）；貓蜷尾坐著、尾巴擺動，摸過瞇眼。外觀是本作設計（規格包沒有商人圖）。
3. **大廳「？」手把手導覽**（`src/ui/lobby_help.js`，文字 `locale.js` 的 `ui.help.*`）：使用者看過第一版（一整頁說明卡）後說「不要用那麼多字，用手把手教學的那種方式」→ 改成導覽：
   一步圈亮一個地方（其他變暗）＋一句話：角色 → 起始技能 → 難度 → 幻膚 → 星座 → 種子 → 既視感 → 靈薄獄 → 清醒夢 → 隊伍 → 出發 → 教學（附「前往教學關」）。下一步／上一步／略過，→／Enter／←／Esc，點暗處＝下一步；找不到的地方自動跳過。
   第一次進大廳時「？」旁邊有提示泡泡（localStorage `dreambound.lobbyHelpSeen`；看過導覽或按「不用了」就不再出現）。大廳區塊加了 `data-tour`（既視感、靈薄獄、清醒夢、隊伍）。
- 推上線前的檢查（使用者 2026-12-03）：受擊無敵查證、規格包還沒加的、可疑特效 → `docs/GAME_AUDIT.md` 最後一節「第三輪」。
- 驗證：`npm test` 1147 項，1139 過；**8 個單人基準（sp_baseline）失敗是預期的**：燈眸、幕星織者、亞祖拉克、三誓斷界者、顎甲、遺忘獵者、厄瑞玻斯、光之獄卒——
  基準的事件雜湊包含 `cutscene.start` 的鏡頭腳本 `shots`。已用舊版（HEAD 5a55d8c 的 worktree）對新版逐 tick 比對這 8 個情境（＋裂冠對照），兩邊都只忽略 `shots` 時**完全相同**＝遊戲行為沒變。
  使用者 2026-12-03 同意後重新凍結這 8 個（`node tools/freeze_sp_baseline.mjs <8 個名稱> --force`）；之後 `npm test` 1147 全過。`src/audio/event_sites.js` 已重新產生（大廳說明的介面音）。

## 2026-12-03 音效／音樂重做（ElevenLabs）——做完、已合併進 mp/framework 與 main 並推送上線

使用者 2026-12-03：「最後放到main然後推到線上版」（這次的推送是這則訊息授權的；之後照舊每次推送前要問）。
製作在 git worktree `/Users/roy/Documents/ChatGPT/sod-audio`（分支 `audio/elevenlabs`），快轉合併進 `mp/framework`（線上版的來源）與 `main`。

### 第一批（素材＋聲音層）
- 素材：音效 175 個鍵（戰鬥聲多數 3–4 個隨機變化）＋8 個區域環境音（無縫循環）＋20 首音樂（標題、大廳、8 區、8 首領含最終、勝敗；無縫循環、接點對齊節拍）。
  提示詞 `tools/audio/prompts.mjs`；流程 `generate → process → promote`（`assets/audio/README.md` 有步驟、來源）。
- 聲音層：`src/audio/event_sounds.js`（唯一對照表：193 列＝190 種模擬事件＋3 種保留，每一種有聲音或標刻意安靜）、`materials.js`（60 隻敵人 → 8 種肉質；礦石、最後一擊也對）、
  `mixer.js`（同時發聲 24、保留 4 給重要提示、同優先時新的換掉最舊的、循環音不擠）、`sfx.js`（引擎：只讀事件與 world、出錯吞掉、音量 0 不建音源、分頁在背景暫停）。
  多人：自己受傷＝警示，隊友 ×0.45，金幣／升級只響自己的。介面音固定一個檔案。讀取畫面載完停在「點一下或按任意鍵進入」（瀏覽器規定）。
- 總表 `docs/AUDIO.md`（`node tools/audio/event_sites.mjs` 產生）；試聽頁 `/demos/audio_preview/`（標 ✓／✗ → 「複製我的選擇」→ `promote.mjs --marks`）。

### 第二批（使用者 2026-12-03：用完剩下的點數）
1. **首領招式**（`src/audio/boss_moves.js`）：14 位首領的每一招分類型（近戰、重擊、衝撞、光束、齊射、法術、黑洞、召喚、瞬移、咆哮、抓取、架式），每位首領一個屬性（聖、冰、火、星、暗、大地）。
   起手（招式開始）＋出手（蓄勢階段結束）＝每幀看 `e.action`（只讀，模擬不動；`render/enemy_anim.js` 的 `phaseKind` 改成 export 共用）；命中＝首領範圍的 `area.hit`（出手者從預警事件記下）照那一招挑斬擊落地／砸地／震地／屬性爆炸；
   首領的預警不再疊重大預警（起手聲取代）；招式橫幅 `boss.ultimate`＝屬性的大招聲（5 秒一次）；登場、轉階段、倒下都改成依屬性（原本全是野獸吼叫）。
2. **記憶與精華的特效聲**（`src/audio/fx_sounds.js`）：照技能的 pixelfx 配方挑聲音家族（斬波＝斬擊、砸地＝重擊、雷、奧術、自然、水、光束、內爆…；新增的技能自動有聲音）；記憶的被動觸發、精華觸發各有小聲的觸發聲；敵人被暈眩／定身有聲音。
3. **風桅群島音樂重做**：改成神秘風格（低沉長笛、暗色弦樂長音、遠方無詞合聲、小調、80 bpm），3 個版本（遊戲預設第 1 個，試聽頁可換）。舊的歡樂版原始檔留在 `_raw/zone_windmast_v1_cheerful`（不進 git）。
4. **拿掉「得到護盾」的聲音**（`shield`、`mirage.protect` 改成刻意安靜；首領的熔岩護盾招式與護盾破碎照舊）。
5. **效能與載入**：
   - CPU：29 個基準情境重播量得聲音邏輯平均每 tick 不到 0.001 ms；瀏覽器實際首領戰（霜王）`handleEvents` 平均 0.027 ms、最多 1 ms，`update`（含首領招式偵測）平均 0.017 ms——對 16.7 ms 一幀可以忽略。同時發聲最多 5 個。
   - 檔案：一般音效改單聲道 Opus 48k（遊戲本來就自己分左右），介面／首領登場與大招等保留立體聲 80k，環境音 64k，音樂 80k。音效 7.4 → 4.4 MB（.ogg）。
   - 第一次載入：讀取畫面只等音效（不含環境音，2.4 MB）＋標題音樂（0.7 MB）＝**約 3.1 MB**（原本約 9 MB）；大廳曲、環境音、其他音樂在讀取畫面之後一個一個背景下載，用到時才解碼。
   - 記憶體：音效解碼後約 83 MB；環境音一次只解碼一區（約 8 MB）；音樂只留現在與淡出中的兩首。
- 驗證：`npm test` 1145 全過（含 sp_baseline 29/29；`tests/audio_events`、`audio_mixer`、`audio_slots`）。基準重播 54,051 個事件 0 錯誤；首領戰重播每一位都有自己的起手／出手／命中聲。
  瀏覽器：沒開靜音的真實流程（音量 −80 dB、音樂 0）——讀取畫面停在進入提示、點一下解鎖、標題音樂載入、首領戰真的播出聲音、主控台沒有錯誤。
  **沒驗到**：我聽不到聲音，音色與音量平衡要使用者試聽；Safari（.m4a）沒有實機測。
- 點數：Starter 每月 40,000，剩 **1,993**（保留給使用者試聽後要重做的）。音效約 10 點／秒、音樂約 12.5 點／秒（一次最多 2 個請求）。
- **接手清單**：使用者試聽 → 試聽頁標記 → `promote.mjs --marks`；要重做的改 `prompts.mjs` 再生成。發行前確認 ElevenLabs 的條款（README「來源與授權」）。

## 實測回饋第三批：十項（2026-12-03，分支 mp/framework）——做完，**已推送上線（2026-12-03，到提交 `566bee9`，使用者同意）**，沒有重錄基準

使用者 2026-12-03 貼的十項清單。一項一筆提交（`9747c01`～`566bee9`，共 15 筆，含協定版本、文件、補的測試）。單人基準 `sp_baseline` 29/29 每一步都確認摘要不變；`npm test` 1130 全過。通訊協定版本 5 → 6（新舊版不能一起玩）。

### 做了什麼
1. **斷潮架式射劍氣波**（`4692217`）：新特效 `custom/sword-wave`（大片月牙刃，大小照實際打擊半徑，左右交替）。
2. **替身人形全部換掉**（`4692217`、`d15055c`）：燼泉禮、狂亂、獻燼等還在用 `status/*` 畫在英雄身上的都換成 `buff_fx.js` 的零件或 `actor: "hero"`（英雄自己的精靈當身體）。
   `content_rules.js` 加了載入檢查（`BODY_PFX`／`drawsDummy`），之後再寫出替身人形會直接報錯。
3. **進戰鬥區段不傳送隊友**（`915a26f`）：第一個人進去就開戰、關門，其他人留在原地自己走。**假設**：晚到的人可以穿過關著的門走進來（`hero.lateEntry`），進來後出不去——不然會被關在外面。
   查過原版房間：區段的門都在遠端（通往下一段），晚到的人平常不用穿門就走得進來；穿門只是保險（人在門的另一邊時）。
4. **Tab 面板的隊友欄**（`74662be`、`33a6219`、`9898d0b`）：`src/ui/mates_panel.js`。頭像、暱稱、角色、等級、金幣／夢塵、Q/W/E/R 的記憶與精華（滑過看說明卡）；
   可以把自己的金幣／夢塵給隊友（10／50／100／全部，「全部」要按兩下），聊天欄會記一行。使用者追加「要能摺疊」：卡片預設只有一行，點了才展開；標題列可以把整欄收起來。
   **假設**（規格沒有這個功能）：只能給還在場的隊友、整數、不超過自己有的；不用對方同意。
5. **輕按 G 取消過房提案**（`9747c01`）：任何人都能取消，之後要再到出口重選。同一筆修了第 10 項。
6. **月契躍＝狼人**（`b711e3b`）：`paintMoonWolf` 重畫（第一版被使用者退回，見 `docs/VISUAL_STYLE.md`；**重畫版使用者還沒看過**）。爪擊特效換成 `custom/claw-rake`，大小照真正的矩形判定（3.3×2 格）。
7. **視角遠一點**（`313897b`）：畫面橫向固定看到 580 個低解析度像素（原本約 480 取整數倍）→ 角色與敵人看起來小 15–20%。**只改畫面**：房間的實際大小沒有放大
   （房間是原版佈局資料，放大會動到所有碰撞、刷怪點與單人基準；使用者要的效果「看起來小一點」用鏡頭就達到了）。
8. **中文名改「幻夢深境」**（`b961c98`）：標題、讀取畫面、分頁標題、教學房、文件標題。標題畫面的副標「暮穗林之夢」沒有動。
9. **「給友方」的治療／護盾／增益逐項補給隊友**（`8b3f285`）：對照表在 `docs/MULTIPLAYER_STATUS.md` 第 8 節（做了哪 10 項、哪些照舊）。
10. **多人只照顧第一位的小地方**（`67cc3f7`）：每人各自的料理鍋、結局每個人都放下手上物品、燼角伏獸抓咬抓到每一位、11 處首領公式的人數（`playersOf`／`standingOf`）。
    幻膚「壓迫」查過規格本來就是每隻怪一個冷卻，沒有改。
11. **按住 G 拆錯物品**（`9747c01`）：按住的時間只算在同一個目標上，換了目標就從頭算。

### 驗證
- 自動測試：`tests/coop_ally_effects.test.mjs`（13）、`coop_player_effects`（料理鍋）、`coop_enemy_hits`（抓咬、人數公式）、`coop_run`（給金幣、取消提案、結局放下物品）、`coop_rules`（晚到的人走進區段；人在門的另一邊時真的踩過關著的門格走進來）。
- 瀏覽器兩個分頁（房主＋客端，本機）：客端輕按 G → 提案消失、7 秒後仍在原房間；房主進區段開戰 → 客端留在原地、標成晚到、自己走進去（位置連續、沒有被拉回；那個房間的入口沒有門，「穿過關著的門」只有自動測試驗過房主端，客端的預測沒有實際看過）；
  Tab 隊友欄在房主與客端都看過，雙向給金幣、聊天欄有紀錄；三位隊友時摺疊放得下。狼人看過姿勢表與遊戲內預覽。
- **沒驗到**：真實網路（跨電腦）；第 9 項的效果只有自動測試，沒有在瀏覽器裡逐項看；狂亂等其他替身人形的替換只大略看過。

### 接手清單
- 這一批已推送（線上版確認是協定版本 6）；舊分頁要重新整理。之後每次推送前照舊要問使用者。
- 使用者要看的：重畫的狼人（不滿意就再改 `paintMoonWolf`）、鏡頭距離 580 夠不夠（一個數字 `renderer.js TARGET_W`）。
- 還沒做、要使用者決定的：耀光迸發指定隊友（規格沒寫目標遮罩）、友傷（大口咬、劫火隕星）、其餘史詩／傳說「友方」效果的逐項比對。
- 發現但沒動的：燼角伏獸的三口咬擊，第二口會被「剛受傷的短暫無敵」擋掉（單人也是，實際 2 口；改了要重錄基準）。


## 實測回饋第二批＋多人 bug 搜尋（2026-12-03，分支 mp/framework）——做完，基準已重錄，已推送上線（見本節「收尾」）

使用者指示（2026-12-03）：「做以下改動，然後重錄基準，然後推到線上版」＋七項。基準重錄與推送都是這則訊息授權的（只這一次；之後照舊每次推送前要問）。

### 做了什麼（一項一筆提交）
1. **聚式光彈**（`3803e25`）：三發各算各的——每發第一次打到人都是 100%，而且每發都會彈跳（各自最多 6 次傷害嘗試）。**假設**：同一發彈回來再打到同一人照規格只吃 15%（使用者只說三發本身 100%）。站著不動全吃＝2.625×AP。
2. 使用者點名的四個 bug：
   - 多人時敵人招式只打得到目標那一位 → 見下面「多人命中」。
   - 裂界光束穿牆（`51c224f`）：`wallDistance` 改用跟投射物一樣的牆（含原版房間的可走格）。
   - 敵人被打斷時蓄力特效播完（`d024bc6`）：`event_fx.js` 收到 `enemy.interrupt` 就收掉那隻的蓄力光與蓄力記號。
   - 「無害低語」下的首領殘留（`b77e17f`）：赤燼泰坦跳躍無敵、熾盾／熔彈的冷卻鎖、暮顎散射／殲滅架式的冷卻鎖、裂冠地龍困難池副攻擊、幽渦術者凝視光道（預警或光道被收掉就整條結束）、晝蝕雙相者火雨（還沒落的幾波取消）。`areas.js` 的 `cancelArea` 多記 `area.cancelled`（分得出「被取消」與「時間到」）。
3. **持續型增益的身上特效** → 見下面「增益特效」。
4. **熄燈獵場拿掉假動作**（`e0dd70c`）：每次現身都真的出爪（偏離規格，使用者指示）。假動作的程式與參數整段刪掉。
5. **地面持續傷害**（`5a62bf6`）：`tags.dot` 打在英雄身上不給受擊無敵，改成每位英雄 0.3 秒最多吃一跳（所有地面傷害共用 `hero.groundTickUntil`）。單獨站在地面裡的傷害量不變（實測 persistentZone 0.1 秒 × 3 秒：改前改後都是 10 跳），差別是別的攻擊不再被擋掉。
   身上的狀態跳傷害（絕望毒、麻痺、淨焰、晝蝕流血、血棘、小頭目冰環）改標 `tags.statusTick`（間隔自己管、不給無敵）；原本各自「打完把無敵改回去」的小函式（`dotDamage`、`dot`）刪掉。
6. **遠程普攻射程**（`53f8b8c`）：數值對過規格是對的（射程 5.5–7.15，子彈飛到 7–8 格消失），不是 bug。**假設**：飛行距離與自動瞄準改成射程 × 1.75（約 9.6–12.5 格；畫面左右各 15 格、敵人的子彈飛 20 格）。只有一個數字 `BASIC_SHOT_REACH`（`src/sim/skills/ranged_basic.js`）。機器人保持的距離沒動。
7. **不合時宜的雪花**（`d2eb7e3`）：來源是「獲得夢塵」的特效用了雪花（星座的擊殺／命中得夢塵 → 每個角色普攻都飄紫色雪花）、夢塵石與爆裂石碎裂、月契躍與淨泡的 `style: "frost"`（沒有配方的階段會放雪花）。全部換成拾取閃光／鈍擊／一般命中。檢查過：剩下用冰系特效的都是冰屬性或名字就是霜／雪／冰的內容。

### 多人命中（`b8b295e`，背景代理在獨立 worktree 做、主線揀回）
- 問題：很多敵人「自己判定命中」的範圍型攻擊（持續地面、光束、衝撞路線、爆炸、吸引、範圍上狀態）只檢查焦點英雄 `world.hero`（＝牠瞄準的那位），站在同一個範圍裡的隊友不會中。
- 做法：`src/sim/heroes.js` 新增 `hitHeroes(world)`（單人＝原本那一位；多人＝每位能作戰的英雄），27 個檔案裡的命中判定改成 `for (const h of hitHeroes(world))`。瞄準（走向誰、面向誰、預警放哪）與單一目標的招式（追蹤彈、抓取）照舊讀 `world.hero`。
- 驗證：兩位英雄疊在同一點的全敵人掃描（每個命中標籤 A 與 B 各被打幾次）：不平均的從 250/683 降到 12/611，剩下的是刻意保留的三項（燼角伏獸的抓咬、幻膚「壓迫」的暈眩是每隻怪一個冷卻）。
  單人：394 個情境（每個敵人、首領、小頭目特技、幻膚）逐 tick 摘要改前改後完全一樣；在全綠的基準上 `npm test` 仍全過。新測試 `tests/coop_enemy_hits.test.mjs`（地面區域、衝撞、首領全場判定）。
- 沒驗到／沒做：掃描沒觸發到的招式只讀碼改（狂暴才有的分支、晝蝕的鎖技能與繳械、暮顎的煉獄陷阱與咬擊推開、三誓的敲門與轉階爆震、巡獵者的環與針）；沒有在瀏覽器或真的連線裡看。
  人數相關的數量（熔柱數、綠燈球、落星…）仍寫死 1 人（使用者沒要求）。幻膚「壓迫」一次只暈第一位被打到的英雄（規格是每隻怪一個冷卻，沒改）。

### 增益特效（`0eca70e`、`e00d35d`、`99d5bc8`、`f45533f`；背景代理在獨立 worktree 做、主線揀回）
- 18 個記憶＋8 個精華的持續型增益，整段期間英雄身上有小特效，增益用掉／提早結束／被刷新／英雄倒下都跟著收（看的是模擬狀態，不是固定秒數）。
- 零件在 `src/content/buff_fx.js`（`orbitAura` 繞身光點、`riseAura` 腳邊往上飄、`ringAura` 腳下虛線環、`glintAura` 頭上小星、`heldFx` 用現成循環特效），
  畫法 `src/render/fx_custom/buff-aura.js`，播放器 `fx_player.js` 的 `heroBuffActive`（hold `state`／`buff`／`override`）。規則寫在 `docs/CONTENT_RULES.md`、`docs/FX_PIPELINE.md`。
- 唯一的模擬改動：連風環、逐汐滴、沉星帶的加成建立時多發一個 `essence.proc` 事件（原本沒有事件可以掛特效）。單人 29 個情境的摘要不變。
- 順便修掉的：緋痕、萬矢齊發、雙枝扣、飲鋒枝原本用 pixelfx 的 `status/rage`／`status/haste`，會把一個灰色「替身人形」畫在英雄身上——換成上面的零件。
  **還在用 `status/*` 畫在英雄身上的**（燼泉禮、狂亂、獻燼…）沒有動，一樣有替身人形的問題（待辦）。
- 霜噬印記：按下當下仍然沒有爆發特效（2026-11-30 的問題是「收尾的冰刺在按下時就播」），強化普攻還沒用完的期間有頭上小星＋腳下冰環。使用者若不要可以整個拿掉（一行）。
- 驗證：`tests/buff_fx.test.mjs`；多人客端看得到（房主的 `skill.state`／`hero.buffs`／`elArmor`／`basicOverride` 都會同步到客端，實測條件成立與結束都跟房主一致）；
  瀏覽器裡看過緋痕、萬矢齊發、暗界鋒芒（圖鑑的記憶預覽，放大 4 倍）。其餘只看過代理的離線合成圖。特效刻意做得小（不蓋住角色），覺得太不明顯可以調 `count`／大小。

### 多人 bug 搜尋（使用者：「順便找找看多人遊戲 bug」「記憶／精粹／招式在多人的交互也要查」）
做法：寫了多人長跑腳本（2–4 人、機器人、嚴格模式，一般房與每個首領）、每個記憶／精華由第二位玩家施放的掃描、靜態搜尋。找到並修掉的：
1. **房間之間的星座／精華效果只算在第一位玩家身上**（`34b60b0`）：換區的「每進一區」星座、贈禮花漲價、引路針任務、每個人的商店貨架；房裡留給 run 層的事件
   （一次性記憶銷毀、永久屬性、精華破碎／消耗）算到施放／持有的那一位（`seatTag`、`applyWorldFlags` 的 `ownerOf`）；清房的精華品質變化與食材；首領擊殺的星座。
   測試 `tests/coop_player_effects.test.mjs`。
2. **三誓斷界者的結局只照顧第一位玩家**（`6612e4e`）：全隊一起鎖施放、倒地的人站起來、任何一位都能按光柱、全隊走進光裡。
3. **敵人被關在戰鬥區的門外**（`b064216`）：幽晶魔像的瞬移落點改成要走得到（`reachableSpot`）；另外加保險——戰鬥中在區段外、走不回來的小怪 3 秒後拉回區段裡
   （`rescueStranded`；首領房不做）。這個單人也會發生（房間打不完）。
4. **護爐境沒有照顧隊友**（`6df15b1`）：規格（COOP_CONTENT_RULES「已確認的多人敏感例子」）——場內的隊友各一份護盾、一般份量的護甲／攻速，施放者兩倍且只有他不可阻擋；
   增益的鍵＝場地＋受益者（兩塊場地不合併、離場後 0.4 秒自己消退）。測試 `tests/coop_ally_effects.test.mjs`（含魂燈：兩人各一顆時各自消耗）。
- 先前回報的「`Cannot read properties of undefined (reading 'gems')` 當機」**不是遊戲的 bug**：是我的測試腳本沒指定座位就呼叫測試指令造成的，真的流程都有指定座位。
- 檢查過沒問題的：121 個可施放的記憶、87 個精華由第二位玩家在真的戰鬥裡施放 300 tick——沒有例外、沒有「沒指定是哪位英雄」的讀取；歸炬的永久屬性記在施放者；
  記憶／精華／星座的處理器裡沒有寫死第一位英雄、沒有跨玩家共用的模組層狀態。魂燈的攔截與消耗本來就是各人各自的。
- **還沒做、要使用者決定的**（清單與檔案位置在 `docs/MULTIPLAYER_STATUS.md` 第 8 節）：
  - 規格裡「給友方」的治療／護盾／增益，本作單人時都做成「給自己（或自己的召喚物）」，多人時隊友還拿不到（伊芮的治療、輕語的葉旋步與蛇紋祝禱、綻芽接、淨域、輝爆指定友方…）。
    規格要求逐項照各自的條件做，不能一律擴成全隊，所以沒有一次改掉。
  - 規格裡會傷到友方的招式（大口咬、劫火隕星）多人時不會傷到隊友——要不要做友傷由使用者決定。
  - 其他已知、沒修：料理鍋兩人都有食材時共用一個；赤曜長鋒的獎勵位置看焦點英雄；結局的「丟下手上物品」只處理第一位；其他會瞬移的敵人沒有逐一改成「落點要走得到」（只有保險會拉回來）；
    燼角伏獸的抓咬、幻膚「壓迫」的暈眩一次只中第一位；人數相關的數量寫死 1 人。沒有做真實網路的測試。

### 基準
- 開工前先重錄了上一輪的基準當安全網（`6e1082f`：7 個 `sp_baseline` 情境＋2 個重播案例，原因見下一節的清單）。重錄後 1094 全過。
- 這一批改完後再重錄一次（`cffefeb`）：15 個 `sp_baseline` 情境＋重播基準 `full_run_seed16`、`riposte_route_seed7`（案例腳本一起重錄）。原因：
  聚式光彈三連發（硝徑靛痕庭、三個靛痕庭首領）、地面傷害 0.3 秒一跳（熔脊、寂鐘原、夢魘、清醒夢規則、暮顎、忘淵、續玩）、遠程普攻射程（硝徑、輕語、燼織）、
  熄燈獵場不假動作與裂界光束不穿牆（三誓）、被關在門外的敵人拉回來（礦潮穴、風桅、riposte_route_seed7）。
  重錄前確認過：失敗的 22 項全部是這些基準（沒有別的測試失敗）；護爐境、增益特效合併前後，單人 29 個情境的摘要完全一樣。

### 收尾
- `npm test`：1114 全過（重錄後不帶更新旗標再跑一次確認）。
- 通訊協定版本 4 → 5（舊分頁沒重新整理就連不進來，會被請去重新整理）：這一輪改了命中、地面傷害與護爐境，舊版的預演與畫面會對不上。
- 推送前另外用假網路驗過：客端（赤鐵）在 0／80／150 毫秒延遲與 5% 掉包下施放護爐境，房主與客端的護盾、護甲一致，護盾事件不重複。
- 推送：使用者這一輪授權的那一次（`mp/framework` → GitHub Pages）。**之後每次推送前照舊要問。**

### 接手清單
- 等使用者實測：七項修改、增益特效的樣子（太淡／太多都可以調）、多人的四項修正。
- 等使用者決定：隊友拿不到的友方效果要不要逐項補（MULTIPLAYER_STATUS 第 8 節的表）、友傷要不要做、霜噬印記的常駐特效留不留、其餘 `status/*` 的替身人形要不要一起換。
- 背景代理留下的 worktree 目錄 `.claude/worktrees/` 沒有進版控（不要提交）。

---

## 實測回饋第一輪＋第二輪全遊戲稽核（2026-12-02～03，分支 mp/framework）——做完；基準已在 2026-12-03 重錄（`6e1082f`），跟第二批一起推送

**目前狀態**：使用者的九項修改做完；四路稽核做完，明確的 bug 已修（清單與還沒修的都在 `docs/GAME_AUDIT.md` 的「第二輪稽核」）。
**接手清單**：
1. **基準還沒重錄（要先問使用者）**：`npm test` 1081 通過、13 失敗，失敗的全是基準類——`sp_baseline` 7 個（hero_rimeforge_darkcave、hero_rivetshade_kilnridge_easy、hero_mosswhisper_windmast、hero_emberanvil_hushbell、hero_cinderloom_nightmare、boss_lampseer、boss_cinder_titan）、`replay` 5 個、`assets` 1 個。
   原因都是這一輪刻意改的行為：清房後的生命會存檔（存檔摘要變了）、首領沒字幕的招式不再推鏡（英雄少了推鏡無敵）、逐風幼影的連環爆點不再發 `rmm.stardust` 事件、身上燃燒／流血的跳傷害不給無敵、別的技能動作中不能再按、敵人被打斷的善後。
   使用者同意後：`node tools/freeze_sp_baseline.mjs hero_rimeforge_darkcave hero_rivetshade_kilnridge_easy hero_mosswhisper_windmast hero_emberanvil_hushbell hero_cinderloom_nightmare boss_lampseer boss_cinder_titan --force`（**一定要帶情境名稱**，不帶名稱的 `--force` 會把 29 個全部重錄）與 `npm run goldens`。
   逐筆提交回頭比對過每個失敗是哪一筆造成的：`99f442a` 推鏡（兩位首領）、`1dcb93c` 連環爆點（輕語）、`e86ea00` 存檔（重播與 hushbell 只有存檔摘要不同）、`6f7d06d` 狀態跳傷害不給無敵與再按限制（重播、rimeforge、rivetshade、泰坦）、`ae2729f` 敵人被打斷的善後（重播、cinderloom）。沒有例外中斷造成的失敗；「現在不能選路」是固定輸入的腳本在行為改變後對不上房間進度，重錄就會消失。
2. 推送 `mp/framework`（＝重新部署）前問使用者。
3. `docs/GAME_AUDIT.md` 第二輪的 R2（還沒修的 bug）、R3（規格不符，要使用者決定）、R4（視覺）等使用者挑。
4. 熄燈獵場「出來沒打」：不是 bug，是規格的假動作（普通難度每輪 65% 機率、0–2 次；困難以上沒有）。問了使用者要不要拿掉或做得更明顯，等回覆。

### 使用者指定的九項（2026-12-02）
1. 熄燈獵場有時出來沒打 → 40 個種子無頭檢查：87 次現身＝56 次真的爪擊（每次施放固定 4 下）＋31 次假動作，沒有「兩者都不是」。對照 `portable/SEEKER_TUNNEL_VISION.md`＝規格的假動作。沒改。
2. 連環爆點（逐風幼影）特效重做 → 新自製模組 `src/render/fx_custom/spark-pop.js`（依判定半徑縮放的小爆點），拿掉原本過大的 zap 與落葉；`1dcb93c`。
3. 赤鐵普攻改橘紅 → `HERO_FX["hero.emberanvil"]`，命中的光也跟角色色；`220887a`。
4. 赤鐵護爐境：地面還在時可以一直再按回身邊；`dc004f1`。
5. 赤鐵燼泉禮：施放爆發加大，增益期間身上有怒氣、光環、火焰三層（`status/rage` 開頭是為了「同一個 pixelfx 最多當 4 個技能的主特效」那條測試）；`b02af2d`。
6. 崩星幕用完地上留圈 → 預警用自己的 id 並在結束時取消；`f400a68`。
7. 輕語的葉犬、月契狼用新風格重畫（`src/render/sprites/summons_styled.js`；**推翻之前「維持舊的四足犬」的決定**，已記在 VISUAL_STYLE）；`0986625`。
8. 聚式光彈改成連射三發、每發重新瞄準；同一目標第二、三發 ×0.15（三發全中＝0.65×AP），彈跳／連鎖拿掉；`066a46b`。
9. 首領沒字幕的招式不再推鏡：拿掉 11 處 `cameraCue`（洞燈司祭 3、裂冠地龍 2、赤燼泰坦 5、暮星織者困難池 1），規則寫在 `src/sim/cutscene.js` 的 `cameraCue` 註解；有字幕的大招、轉相、死亡、出場照舊；`99f442a`。

### 稽核後修的（細節見 GAME_AUDIT 第二輪 R1）
- `e86ea00` 一局流程與存檔；`6f7d06d`、`f1e556a` 戰鬥與換配裝；`01b30cc` 英雄的不可阻擋改成各記各的；`6d7eca0` 敵人頭上的血條／記號照圖高；`ae2729f` 敵人招式被打斷的善後。
- 新的共用做法（之後寫內容要用）：
  - 英雄的不可阻擋：`skill_kit.js` 的 `grantUnstoppable`（限時）、`holdUnstoppable`／`releaseUnstoppable`（持續）；**不要直接寫 `hero.unstoppable = …`**。
  - 敵人招式：`startAction(world, e, 名稱, 階段表, { unstoppable, onInterrupt })`；階段也可以寫 `unstoppable: true`、`onInterrupt`。小怪被打斷會自動還原隱身／穿透／騰空（`restFlags`）；首領不自動還原。**不要用「先存 wasUnstoppable 再改回來」的寫法**。
  - 敵人頭上的東西（血條、記號）一律用 `rc.headTopOf(e)`。
- 新測試：`tests/run_save_fixes.test.mjs`、`tests/audit_sim_fixes.test.mjs`、`tests/enemy_interrupt.test.mjs`；`tests/enemy_anim.test.mjs` 多一條召喚物的。

### 沒驗到的
- 首領的打斷修正只用無頭腳本與預覽世界驗（稽核 B 的重現腳本全部轉為「不再發生」），沒有在瀏覽器裡開「無害低語」實打。
- 血條、幻膚菱形＋護盾條、獵人三角（含兩個疊在一起）在暮穗林的房間裡生其他區的怪看過（迴聲幻軀、熔脈立柱、鉤矛巡影、赤爐重拳、灰絨掠翼、裂焰行者…），主控台沒有錯誤；沒有 60 隻逐隻看。跳躍中的敵人、破甲後的屍體沒有在畫面上等到。
- 多人（客端）沒有重新實測；`net_*`、`coop_*` 測試都過。

---

## 外觀翻新 V3＋V4：其餘各區的敵人與首領、逐項驗收（2026-12-02，分支 mp/framework）——**做完，已推送上線（2026-12-02，到提交 `fed9931`），等使用者實測**

**目前狀態**：八位角色＋全部 60 個敵人／首領都是樣板 A（V0–V4 做完）。**接手清單**：1. 等使用者實測的回饋（哪一隻不像、哪個動作怪），照 `docs/VISUAL_STYLE.md` 第 2.3 節改那一隻。
2. 外觀翻新（改名 `31121bf` 到 `fed9931`）已在 2026-12-02 由使用者同意推送，GitHub Pages 建置完成。之後的提交照舊：推送 `mp/framework`＝重新部署，**每次推送前先問使用者**（沒推的：`git log origin/mp/framework..HEAD`）。3. 下面「取捨與還沒驗的」要讓使用者知道。4. 外觀之外的待辦回到 `docs/PLAN.md`。

使用者指示（2026-12-02）：「接下來分階段把 zone2-4 以及其他全部 overhaul 做完。先規劃好然後開工」。分階段表在 `docs/PLAN.md`（V3-0 … V3-7、V4），
**逐隻的進度、舊圖尺寸、招式、動作樣式在 `docs/VISUAL_UNITS.md`（壓縮後接手先看那張表，再看 `docs/VISUAL_STYLE.md` 第 2.3 節的「接一隻」步驟）**。一階段一筆提交，都還沒推送。

### 做完的階段

- **V3-0 共用準備**：
  - `src/render/sprites/creature_kit.js`（新）：敵人共用的肢體畫法（`jointLeg` 從 forest.js 搬過來；`beastLeg`／`beastLegs`、`bipedLegs`、`arm`、`robe`、`curve`、`hover`）。`DARK`、`aim` 搬到 `style_kit.js`（hero_kit.js 轉出口）。
  - 新風格的登記：`draw_world.js` 的 `STYLED`（繪製器名稱 → `{ moves, phases, looks }`）＝暮穗林＋`INK_STYLED`＋區域包的 `styled`（`zone_packs/index.js` 的 `ZONE_STYLED`）。
  - `enemy_anim.js`：多一個參數 `phaseKinds`（繪製器自己的階段分類）；共用集合補了靛痕庭的階段名稱（`lock`、`crouch`、`stomp`、`settle`、`descend`、`decide`＝蓄勢；`second`、`leap`、`bite`、`push`、`curve`、`fan`、`rush`、`fly`、`step…`＝出手中）。`stomp` 從「出手中」改成「蓄勢」（只有燼角伏獸登場用到，是預警時間）。
  - 發光點：新風格的繪製器在任何蓄勢階段都變亮（原本只看階段名字是不是 `windup`）。
  - `demos/visual_styles/sheet.mjs`：對象改從 `draw_world.js` 的 `STYLED` 自動取得；`--check` 改成每個對象跑「遊戲裡真的會出現的姿勢」（自己的招式樣式 × 外觀旗標 × 破甲），從 2 分鐘變 1 秒；多了 `--list` 與旗標欄位。
- **V3-1 靛痕庭 7 隻**（`src/render/sprites/ink.js` 整個重寫；繪製器名稱不變，`src/content` 沒動）：
  懸刃侍（懸浮長劍，沒有人形）、裂袖刀影（無頭、空衣領、交叉腰帶）、鉤矛巡影（灰白袍、兜帽裡是空的）、墨簷哨（斗笠弓手）、燼角伏獸（白底黑紋的虎形獸）、
  燧紋守者（白甲羽片肩甲、深色下裝、掌心燧火光）、折鋒游衛（修長白袍、角冠、黑條帶；岩錘那一招武器換成石錘）。
  舊的色盤 `INK_PALETTES` 與舊繪製器刪掉了（沒有其他地方用）。

- **V3-2 礦潮穴 7 隻**（`src/render/zone_packs/zone_darkcave_sprites.js` 整個重寫；繪製器名稱與匯出名稱不變，新風格登記 `DC_STYLED` 經 `zone_darkcave.js` 的 `styled` 併入）：
  灰絨掠翼（真蝙蝠：酒紅翼膜、黑翼骨）、裂岩伏爪（厚腹洞穴蜘蛛＋背上岩甲；破甲後岩甲碎裂露出發亮內殼）、幽晶碎核（無臉的晶棘元素人形、浮空）、霧尾潛行者（低伏的深藍兩棲獸、頭側的鰓、長尾扁鰭）、
  沉鐘守衛（照規格改成浮游的魚龍／骨鰭游獸，不再是拿鐘的人形）、洞燈司祭與迴聲幻軀（同一副瘦高骷髏術士骨架 `paintSeer`，幻軀衣袍少、裸骨）。逐隻的動作樣式在 docs/VISUAL_UNITS.md。
  遊戲內看過：五隻小怪一起生出來（大小、懸浮、血條位置正常）、洞燈司祭首領戰（施術抬手、掌上冷光）；console 沒有錯誤。迴聲幻軀與首領的每一招沒有逐一截圖（留 V4）。

- **V3-3 熔脊 6 隻**（`src/render/zone_packs/zone_lavaland_sprites.js` 整個重寫；繪製器與匯出名稱不變，登記 `LAVA_STYLED`）：
  裂焰行者（直立火元素人形：尖棘頭肩、長爪、胸口火核、焦岩塊腳）、赤縫伏蛛（細長節足＋圓厚腹）、熔脈立柱（疊起的焦黑岩片、橙紅熔縫）、赤爐重拳（矮壯岩甲獸：背肩大錐刺、巨拳撐地）、
  燎痕追跡者（瘦狼：外露紅肌肉、肋骨式骨甲、肩刺）、赤燼泰坦（彎角獸首的直立惡魔：長臂爪手、反關節腿、胸口熔縫、尾巴）。共用的錐刺畫法搬到 `creature_kit.js` 的 `spike`。
  這區有兩個階段名字用繪製器自己的分類（`phases`）：裂焰行者的 burn、赤爐重拳的 punch／forgeRing。遊戲內看過：五隻一起、赤燼泰坦首領戰；console 沒有錯誤。

- **V3-4 霜燧峰 6 隻**（`src/render/zone_packs/zone_snowmountain_sprites.js` 整個重寫；繪製器名稱不變，登記 `SNOW_STYLED`）：
  冰棱舞者（浮空：暗晶核＋兩側彎爪圍成的框＋上方冰角）、遊離晶簇（五片錯落的冰晶，出招排成一束）、裂牙斧客（側面的駝背食腐怪＋長柄大斧）、霜徑獵手（厚毛白狼、灰藍毛斑）、
  北境鐵誓（寬肩厚毛的獸面戰士、大圓盾＋短柄斧）、凜冬獵王（直立狼頭戰王、肩背披毛、雙長刀）。直刃的畫法從 ink.js 搬到 `creature_kit.js` 的 `blade`（靛痕庭與霜燧峰共用）；
  場景物件用的 `poly` 從敵人繪製器檔搬到主題檔 `zone_snowmountain.js`（只有它在用）。遊戲內看過：五隻小怪一起、凜冬獵王首領戰（被特效蓋住，只確認有畫出來、沒有錯誤）。

- **V3-5 風桅群島 6 隻**（`src/render/zone_packs/zone_sky_sprites.js` 整個重寫；繪製器名稱不變，登記 `SKY_STYLED`）：
  同系靈體共用單環眼 `ringEye` 與下端尖瓣 `petals`：折光奔影（長頸小頭）、逐光巨軀與藤縛雲軀（共用 `paintHulk`：鹿角式冠角、長臂爪瓣）、逐風幼影（大圓頭短身、浮空）；
  墜星核心（只畫輪廓的球殼＋深色核心＋繞行星點）、暮星織者（白黑長袍的角冠儀式者：肩部尖片、兩側墨黑長布條、尖裂衣襬）。舊色盤 `SKY_PALETTES` 刪掉（沒有其他地方用）；
  場景物件用的 `tri` 搬到 `zone_sky_props.js`。遊戲內看過：五隻小怪一起（招式中）、暮星織者首領戰；console 沒有錯誤。

- **V3-6 寂鐘原 9 隻**（`src/render/zone_packs/zone_despair_sprites.js` 整個重寫；繪製器名稱不變，登記 `DESPAIR_STYLED`）：
  裂隙穿行獸（分節、後掠長棘的低伏異蟲）、躍棘甲蟲（長彎觸角、胸前大鉤足）、灰針翅獸（帶裂口的暗綠硬膜翼、突出口器）、裂囊奔鼠（瘦鼠、鞭尾、腹囊暗紅光）、囊砲重獸（大腹長足、叉角、橙紅背棘扇形）、
  裂巢孵化器（球狀巢體＋兩片上彎殼瓣）、碎輪石柱（分叉的黑岩筍）、裂隙蛋殼（多尖暗晶＋中心縫光）、裂冠地龍（低伏的甲殼蟲龍：獨角、成對大鉤前肢、背後黑彎管、青綠甲縫；翻滾時收成重甲團）。
  用繪製器自己的階段分類：囊砲重獸的 fire、裂冠地龍的 roar。遊戲內看過：七隻一起、裂冠地龍首領戰；console 沒有錯誤。

- **V3-7 特殊首領／樞光庭 13 隻（2026-12-02）**：六位首領＋七個附屬單位全部換成樣板 A。新繪製器放在 `src/render/zone_packs/zone_special_<首領>_sprites.js`（六個新檔），原本的 `zone_special_<首領>.js` 只留主題、場景物件、流程畫面，並把繪製器接進來（匯出名稱不變）；`zone_special.js` 多合併 `styled`。
  - 造型一律照規格包文字：曙核守望者從「一顆光核」改成浮空鎧甲巨人；暮顎吞誓者從四足甲獸改成纖細黑色人形＋兩對羽刃；棘契伴獸改成狼形；晝蝕雙相者獸相不再是四足，跟晝相同一副骨架換材質；空殼巡獵者改成側面的異形獵手；無晝引路者拿骨杖；三誓斷界者是白髮戰士、武器是獨立部件。
  - 外觀旗標全部保留且互相分得開：三誓 form×破甲、雙相 form×破甲、暮顎 7 種 form（stance 分左右）、巡獵者 17 種 mode 組合（姿勢表 `HUNTER_POSE`）、引路者 phase／stagger、黑渦 white、守望者 6 種 mode。
  - `src/render/enemy_anim.js` 加一種階段分類 `loop`（跟 hold 一樣維持出手姿勢，但循環格 cycle 照走）：給「招式很長、圖還要繼續動」的單位用（守望者的浮動、巡獵者的炮台與笑）。
  - 測試調整（只改跟舊圖尺寸綁死的斷言，意思不變）：`zone_special*.test.mjs` 六個繪製器測試原本寫死舊圖的寬高與錨點（例 80×88、錨點 40,84），新風格的圖會裁掉空白、尺寸隨姿勢變，所以改成「落在合理範圍、錨點在圖內、沒碰到畫布邊」；「浮動影格」由舊的 `frame` 改看 `cycle`；另外加嚴一條（守望者六種姿態要是六張不同的圖）。
  - 驗證：檢查工具 26484 個姿勢沒有裁切；`npm test` 1073 通過；遊戲內 `dev fight` 逐一打六位首領、七個附屬單位生成檢視，主控台沒有錯誤。沒看到的：各首領後段階段（雙相獸相、三誓術式／雙刃、引路者第 2 階段）只在檢查圖上看過，留給 V4。

- **V4 逐項驗收（2026-12-02）**：紀錄在 `docs/VISUAL_UNITS.md` 最後一節。
  - 規格包 `VISUAL_ACCEPTANCE.md` 逐條對照（表在 VISUAL_UNITS）。60／60 個 ID 都有新風格繪製器；檢查工具 26868 個姿勢沒有裁切；新工具 `demos/visual_styles/real_poses.mjs` 用圖鑑的預覽世界真的跑 60 個單位，5706 張不同的圖、問題 0 個，
    後段階段（三誓術式／雙刃／跪地、雙相獸相、引路者第 2 階段與失衡）都有實際跑到；跑不到的（暮顎星災、巡獵者蓄力衝鋒與大笑）在預覽世界直接叫出來看過。
  - 多人客端：新測試 `tests/enemy_anim.test.mjs`（6 條）確認客端觀看世界的敵人算得出同樣的姿勢、畫得出來；瀏覽器兩個分頁（房主＋客端）打凜冬獵王，客端畫面正常、兩邊主控台沒有錯誤。
  - 補了一個沒有姿勢的招式：晝蝕雙相者獸相的落雷（整招只有一個 `recover` 階段）→ `enemy_anim.js` 加「招式.階段」的寫法與 `strike`（瞬發招式一開始就是出手姿勢）。暮顎的外觀旗標補上沒有左右的架勢。
  - 修了一個：裂冠地龍（`enemy.despair_azurak`）翻滾時甲團不會轉（整段同一張圖）→ `dash` 階段改成 `loop`、花紋跟著循環格轉。
  - `?assets=alt`（舊圖）還能玩；圖鑑的清單圖示、預覽、招式演示都是新圖。
  - 預覽頁 `/demos/visual_styles/` 多了「全部敵人與首領」區（`roster.js`，60 張小卡自動輪播每個樣式與形態）。
  - `npm test` 全過（數字見提交訊息）；沒有重錄任何基準；`src/sim`、`src/run`、`src/net` 沒有動。

### 驗證（每階段都跑）

`sheet.mjs --check`（沒有丟錯、沒有碰到畫布邊）、`assets`／`fx_recipes`／`sp_baseline`（29）／`replay`（6）全過；進遊戲（`?mute=1`）把該區每隻放出來看、首領用 `fight`。靛痕庭：console 沒有錯誤。

### 取捨與還沒驗的（要跟使用者說）

- 靛痕庭：燼角伏獸的角尖保留橘色餘燼光（規格只寫白黑，名字有「燼角」，舊圖也是燃角）；燧紋守者的掌心與眼用燧火色（舊圖的色）。
- 靛痕庭：瞄準朝上／朝下時敵人仍然只有左右兩個朝向（跟舊圖一樣）；懸刃侍衝刺時劍是水平的，不會真的指向斜上或斜下。
- 首領每一招在遊戲裡的樣子沒有逐招截圖（看了放大圖的每個樣式、進場與一兩招、圖鑑的一個招式演示；其餘靠 `real_poses.mjs` 確認每一刻都畫得出來）——**好不好看要使用者實測**。
- 各區：敵人只有左右兩個朝向；沉鐘守衛照規格改成浮空的魚龍形；藤縛雲軀與逐光巨軀同一副身體（爪子改青綠）；凜冬獵王是直立的；裂牙斧客是側面駝背、斧頭丟出去後手上不畫；燎痕追跡者自爆沒有另外的姿勢。
- 特殊首領（造型跟舊圖差很多，照規格包文字）：曙核守望者＝浮空鎧甲巨人（原本是一顆光核）；暮顎吞誓者＝纖細黑色人形＋羽刃（原本四足甲獸；判定半徑 0.65 所以很小很暗）；棘契伴獸＝狼形；
  晝蝕雙相者獸相不再四足（同骨架換暗色材質＋爪、背刺、獨眼）；空殼巡獵者＝側面的大型異形獵手；無晝引路者拿骨杖；三誓斷界者＝白髮戰士、武器是獨立部件。
- 沒在正常的一場戰鬥裡看過（只在預覽世界直接叫出來、確認畫得出來）：暮顎的星災、巡獵者的蓄力衝鋒與大笑、黑曜承影。
- 沒有逐隻驗的：受擊／死亡沒有新動畫（沿用白閃、後仰、屍體淡出）；幻膚／獵人紅框／靈薄獄光環疊在新圖上只在暮穗林看過；貼牆與多人交疊沒有逐隻量。
- 特殊首領的繪製器測試不再寫死舊圖的寬高與錨點（改成合理範圍＋沒碰到畫布邊）。

## 外觀翻新 V2：八位角色照樣板 A 重畫、混合武器（2026-12-02，分支 mp/framework）——**做完，暫停等使用者實測**
使用者：「這批zone 1＋玩家角色的畫完，就先暫停讓我實測」；看了第一版角色後：「星屑是女的你畫的像男的。還有你的畫風怎麼跟當初模板a不太一樣？」；武器選「混合」。
- **第一版為什麼被退**：用「一個共用人形＋每位一份外觀資料」批次產生八位，比樣板 A 粗、沒有武器、星屑看不出是女性。那份 `hero_styled.js`（通用產生器）已整個換掉，不要再走這條路。
- **現在的做法**（細節 `docs/VISUAL_STYLE.md` 3.1）：`src/render/sprites/hero_kit.js`（共用：frame、arm、legs、face、wavyHair、sword、pole、done）＋一位一個檔案
  `hero_verdedge／flinttrail／rimeforge／rivetshade／leafstitch／mosswhisper／emberanvil／cinderloom.js`（正面、側面、背面）＋ `hero_styled.js`（登錄表）。
  女武神、鉚影的正面／側面是樣板 A 原樣搬進來（跟提交 `eb18552` 的 `demos/visual_styles/fig_heroes.js` 逐像素比對：待機、走路 0 個差異；揮劍的示意格有 1–3 個像素的浮點誤差，遊戲不用那些格），背面後補。
  其餘六位照角色圖逐一畫；星屑改成女性造型（窄肩、收腰、展開的外套下擺、細腿短跟靴、及下巴的短髮）。`demos/visual_styles/fig_heroes.js` 刪除（內容已在 `src/render/sprites/`）。
- **混合武器**（`draw_world.js`）：`styledHeroSprite` 算 `armed＝!h.action`；`armed`＝武器畫在圖裡的手上，否則圖裡不畫、手往前伸，`drawSword` 從繪製器回傳的 `hand` 畫跟著瞄準方向的武器。
  `WEAPONS` 新增／調整 longsword、slimBlade、rifle、crystalStaff、branchStaff、hammer、book、star（`back`＝手後面那一段、`gem`＝杖頭、`float`＝浮空）。舊圖的角色（伊芮、`?assets=alt`）走原本的路，沒變。
  新風格角色正面／背面不左右翻轉（只有側面翻）；走路 4 格、待機 16 格、每秒 8 格；發光點（鉚影紅眼、寒鑄冰晶、星屑星晶…）畫在發光層。
- **選角頭像** 48×56（`screen_select.js`、`style.css`）、圖鑑角色圖（`screen_codex.js`）用 `paintHeroById`；預覽頁 `demos/visual_styles/` 放八位角色＋棘足、裂冠。
- **驗證**：`sheet.mjs --check` 580608 個姿勢沒有被裁；`npm test` 1073 項全過（基準沒重錄）；瀏覽器（`?mute=1`）大廳頭像、八位角色在房間裡的正面站姿與朝下／右／上／左出手（武器從手的位置伸出去），console 無錯。
  補驗：護盾圈改成跟著身高（`s.top`）、格擋弧上移；面向上時浮空的書／星晶畫在身體前面（不然被帽子擋住）；圖鑑／頭像的繪製器對九位角色都不丟錯。
  注意：商人房燈旁邊很亮，淺色的角色（綴頁、輕語的白裙）會被照得偏白、臉不清楚；一般戰鬥房顏色正常。
  **沒驗的**：多人客端的畫面（沒有開兩個分頁）；綴頁的被動「稜瞳」照規格鎖住手動普攻、改成自動射擊（`heroes_more_bismuth.js`，不產生 `h.action`）→ 她普攻時書留在手邊，施放 Q／R 才會換到瞄準方向（跟其他人不一樣，要告訴使用者）；各技能施放時的樣子沒有逐一看。
- **要讓使用者知道的取捨**：出手時圖裡的武器（例：寒鑄 40 像素高的長杖）會換成比較短的瞄準武器（16＋12 像素），切換的那一格看得出來；
  正面／背面出手時武器都從同一隻手伸出去，瞄準另一側時會橫過身體；裂冠第二階段從「變橘」變成「更亮的冷藍」（提示比以前弱）；裂冠八招共用三種動作樣式。
- **接手清單**：1. **等使用者實測的回饋**（不要自己往別區做）。2. 回饋處理完才是 V3（其餘六區的敵人，照 `docs/VISUAL_STYLE.md` 的「接一隻新的敵人」）。3. 還沒推送（推 `mp/framework`＝重新部署，推之前要問）。
**四項影響**：單人基準＝不變（只動 `src/render/**`、`src/content/assets.js` 的綁定、`src/ui` 的頭像、demos、docs）；多玩家歸屬、同步、存檔＝沒有動。

## 外觀翻新 V1：選定樣板 A，棘足與裂冠接進遊戲（2026-12-02，分支 mp/framework）
使用者：「用樣板A，不過玩家角色為什麼現在看起來像插腰的姿勢？」「還有鉚影側面看起來像微蹲」。做法與規則全在 **docs/VISUAL_STYLE.md**（接手先看）。
- **兩個姿勢意見**（提交 `6291c16`）：手臂／腿的兩節比「肩到手／腰到腳」長，關節被往外頂 → 垂手、站立時幾乎伸直。寫成規則（VISUAL_STYLE 2.2 第 5 點）。
- **風格工具搬進遊戲**：`src/render/sprites/style.js`（樣板 A 的設定）、`style_kit.js`（`Sheet`、`motion`、`by`、`zig`、`finishSprite`）。樣板 B／C 的設定與三選一頁面拿掉（在 `6291c16`）。
- **動作對應** `src/render/enemy_anim.js`：模擬的招式階段 → 姿勢（蓄勢進度、出手定格、收回、走路 4 格、呼吸 16 格；全部切格）。只讀實體，不改模擬、不存狀態；多人客端同一套。
- **棘足**（`forest.js paintBristlefoot`）：苔綠覆葉、肩背隆起、長前臂大爪；蓄勢壓身收爪、出手前撲張口。素材綁定 `enemy.bristlefoot → bristlefoot`。
  **葉犬、月契狼**留在舊的 `hound`（四足犬，使用者說維持現在的外形）＝拆開完成。
- **裂冠**（`forest.js paintRiftcrown`）：黑甲、骨白頭、大彎角、層疊肩甲、長臂冷藍爪、灰腰布。八招共用三種動作樣式：砸地（踩踏、追蹤踩踏、大招）、爪擊（衝刺）、施法（飛彈、直線、召喚、閃現）。
  舊圖的裂痕光（蓄力變亮、二階段變橘）換成爪與眼的冷藍光變亮（`chargeGlow`），蓄力光環保留。舊的 `paintRiftcrown`（枝冠樹獸）刪除。
- **身高 `top`**：新圖會因為舉手變高，頭上的記號（幻膚、獵人、靈薄獄、特效的頭／胸）改讀 `s.top`（舊繪製器＝`ay`，沒有變化）。
- **預覽頁** `demos/visual_styles/` 改成樣板 A 的預覽（棘足、裂冠用遊戲的繪製器；女武神、鉚影還是樣板）；`sheet.mjs --check` 55296 個姿勢沒有被裁。
- **驗證**：`npm test` 1073 項全過（sp_baseline 29、replay 6 沒重錄）；瀏覽器（`?mute=1`）實際打裂冠（爪擊蓄勢／衝刺殘影／踩踏舉臂／砸地）、放棘足小頭目（1.3 倍、面向左、咬擊蓄勢與出手）、圖鑑敵人分頁，console 無錯。
  補驗（同一天）：棘足衝撞（收招只有 0.05 秒 → 收回動作改成招式結束後照樣收完，`enemy_anim.js lastStrike`）、裂冠飛彈的施法姿勢；用假網路對局確認**客端**拿到的動作資料算得出同樣的姿勢（階段名字有同步）；替代素材（`?assets=`）沒有用到這兩隻的色盤，不受影響。
  **沒驗的**：沒有實際開兩個分頁看客端的畫面；裂冠的直線／召喚沒在遊戲裡截圖（跟飛彈共用施法樣式）。
- **森林其餘四隻**（同一天，`forest.js`）：鈕甲（黑藍圓甲殼、紅眼點、粗彎尖足；啃咬前收足）、苔囊（細長綠針足、暗紫紅囊與紅色隆起；噴吐前抬頭鼓囊、出手收縮）、
  磐鉗（黑褐長腿蜘蛛、暗紅腹紋，沒有大鉗；出手前最前面一對足抬起再砸下）、榆槌（直立樹人、枝角、葉套前臂、根足；重擊前舉臂、落下枝葉下震）。
  舊圖的發光部位都有去處：鈕甲／磐鉗的眼 → 發光點；苔囊囊上的綠光 → 紅色隆起的發光點（蓄勢變亮）；榆槌胸口的蓄力光 `crack` 保留。舊的四個繪製器與色盤刪除，`characters.js` 只剩女武神舊圖與四足犬。
  瀏覽器看過一間戰鬥房（四種同場＋磐鉗、榆槌小頭目），console 無錯。**暮穗林整組完成。**
- **使用者 2026-12-02（做到一半時）**：「這批 zone 1＋玩家角色的畫完，就先暫停讓我實測」→ 接著做八位角色，做完停下來等實測，不往別區做。
- **接手清單**：見上一節（V2 角色已做完；這一行原本寫的「武器先維持另外畫」已被使用者的「混合」決定取代）。
**四項影響**：單人基準＝不變（只動 `src/render/**`、`src/content/assets.js` 的綁定、demos、docs）；多玩家歸屬、同步、存檔＝沒有動。

## 外觀翻新 V0：改名＋三種風格樣板（2026-12-02，分支 mp/framework；已選 A，見上一節）
使用者：「overhaul 遊戲的敵人／角色／boss 外觀跟加入一些動作，純外觀，不動遊玩」。規格包 `sodrecomp/deliverables/visual_overhaul 2/`。細節與做法在 **docs/VISUAL_STYLE.md**。
- **改名**（提交 `31121bf`）：青鋒 → 女武神、蘚語 → 輕語、赤砧 → 赤鐵、星屑匠 → 星屑（顯示名、記憶「女武神四連」「赤鐵錘」、星座「女武神之刃」、文件與註解；ID 不變）。規格包裡的名字寫反了，以使用者的話為準。
- **三種風格樣板**：獨立演示頁 `demos/visual_styles/`（不接遊戲）。同樣四個對象（女武神、鉚影、棘足、裂冠）各畫三種：A 精修現行、B 高挑繪本、C 粗框大頭；可切待機／走路／攻擊／受擊、正面／側面。
  做法：角色只寫「部件形狀＋底色」，明暗、外框、頭身、動作滑順度由風格設定（`profiles.js`）決定 → 選定後所有內容自動一致。
- **還沒做**：把選定的風格接進遊戲（`src/render/sprites/`）、其餘六位角色、58 個敵人與首領、角色背面、葉犬／月契狼拆出繪製器。遊戲本身的畫面這一輪沒有變。
- **接手清單**：1. 等使用者選 A／B／C（可能帶調整意見）→ 寫進 VISUAL_STYLE.md 第 5 節。2. 把 kit 與選定的設定搬進 `src/render/sprites/`，先接女武神、鉚影、森林整組。3. 英雄武器是「畫在圖裡」還是維持「另外畫、跟瞄準轉」要問使用者。
**四項影響**：單人基準＝不變（只改了顯示名與註解，1073 項測試全過）；多玩家歸屬、同步、存檔＝沒有動。

## 多人：預警留在地上（循環參照）、隊友震動調輕、魚鱗灰色血條、兩處文字（2026-12-02，分支 mp/framework）
使用者五項：「1. 多人有時候敵人攻擊的預警一直留在地上 2. 按鈕的字不要變兩行 3. 隊友造成的鏡頭震動調到最輕 4. 魚鱗扣掉的血變灰色留在條上 5. 星座盤不用寫全部已解鎖、內建夢屑之星」。
1. **預警留在地上——原因是循環參照**（用無頭對局重現：種子 23 直接 `Maximum call stack size exceeded`）。
   四個記憶把英雄物件存進自己的狀態（`memories_rare_b_rare.js` 翻身的 `critHero`、靜電的 `armorHero`，`_legendary`、`_unique` 各一個 `armorHero`）→ 英雄 → 技能 → 狀態 → 英雄。
   多人同步打包狀態（`snapshot.js plain`）無限遞迴 → 房主每個要送狀態的 tick 丟錯 → 主程式那一幀沒拿事件（下一個 tick 被蓋掉）→ 房主的畫面掉一半事件，「收掉預警」的事件也在裡面；客端完全收不到更新。
   修：四處改用 `WeakMap`（`memories_rare_b_kit.js setBuffOwner／isBuffOwner`，行為不變）；`skill.ether_loop` 把投射物實體存在狀態裡（不是循環但會被整份複製）也改掉。
   防護：`snapshot.js` 遇到循環略過那個欄位；`host.js` 打包／送出包在 try 裡（出錯只記 console，不影響房主自己的 tick）；`vfx.reconcile`（畫面每幀）把「範圍曾經在、現在不在了超過 0.6 秒」的預警收掉（只管對得到範圍實體的；詛咒、房間修飾器落雷等自訂編號的預警不碰）。
   排除掉的其他可能：一般同步路徑（乾淨與卡頓的假網路、9 場各 5 分鐘）沒有任何預警漏收。
   順便修到的多人問題：沒有焦點的計時器裡用 `world.hero === hero` 判斷（精華的 `loop`、星座的 `every`）→ 第二位以後的玩家精華循環會停；改成 `world.heroes.includes(hero)`＋以他為焦點執行。
2. **大廳右欄的按鈕不換行**（`.dejavu-buttons .btn`、`.lobby-side .btn`：`white-space: nowrap`、左右留白縮小、寬度依字數）。
3. **隊友的畫面回饋調輕**：`src/render/mate_feedback.js feedbackScale`——隊友的事件只留 12% 的鏡頭震動／全螢幕閃光／色差／縮放衝擊，衝擊波與褪色不套用；特效本身照播。
   照常的：打到自己的、自己倒下、首領的招式與首領倒下。小怪打隊友的範圍攻擊也算進「調輕」（我的取捨）。另外修掉「隊友被打，我的畫面也紅閃＋大震動」。`mp_session.js drawEvents` 把「這一段是不是隊友的」傳給 `renderer.handleEvents`；單人不經過這段。
4. **魚鱗的灰色血條**：HUD 與隊友框的血條多一段 `.lost`（整條＝原本的最大生命，右邊灰色斜紋＝被魚鱗扣掉的量；`fishScalesOf`）。
5. **星座盤文字**：提示拿掉「局外成長：全部已解鎖（最高等級）。」，「所有角色內建：夢屑之星…」整段拿掉（`star_board.js builtInNote` 刪除）。
測試：`net_snapshot` 加 2 項（循環參照不會讓打包無限遞迴；每個能施放的記憶施放後狀態裡沒有實體物件）、`net_core` 加 1 項（狀態有循環時房主照跑、事件不掉、客端照收）、新檔 `mate_feedback.test.mjs` 4 項。`net_core` 再加 1 項（魚鱗量同步到客端）。`npm test` 1073 通過；單人基準不變。
瀏覽器實測（`?mute=1`）：大廳按鈕單行（1440 寬）；星座盤只剩一句提示；魚鱗 80 點時血條右邊 32% 是灰色；房主＋電腦隊友打了兩間房，console 無錯、地上沒有殘留的預警。**兩台電腦之間沒有實測；隊友震動的「手感」要使用者自己判斷夠不夠輕（比例在 `MATE_FEEDBACK`）。**
**四項影響**：單人基準＝不變；多玩家歸屬＝精華／星座的計時器認對人；同步＝狀態格式沒變（通訊協定版本不用加）；存檔＝沒有新欄位。

## 小頭目照規格做完＋小怪招式檢查（2026-12-01，分支 mp/framework；已推送上線，通訊協定版本 4）
使用者：「檢查一下，小首領的招式是否有照規格做進去，我感覺沒有。小怪的招式也可以順便檢查」→「那把小首領的按照規格做進去」。
完整對照與清單在 **docs/ENEMY_MOVES_AUDIT.md**（第 1–2 節小頭目＝做完；第 3 節小怪＝只有檢查結果，還沒修）。
- **五種隨機特技**（規格 MiniBossEffect，之前完全沒有）：血棘、冰環、法球、旋箭、不穩爆裂。資料 `src/content/miniboss_effects.js`、模擬 `src/sim/miniboss_effects.js`、畫面 `src/render/miniboss_fx.js`。
  每隻小頭目生成時抽一個（自己的亂數，房間種子衍生）；多人照每位英雄處理；狀態是純資料（會同步到客端）。
- **通用強化補齊**：技能急速 +50（只縮短普攻以外的招式；`createEnemy` 的 `abilityHaste`／`basicMove`、`setCooldown`；區域包自己管充能的招式用 `moveCdTicks`）、決策每 0.25 秒（`thinkSeconds`）、小頭目取代整個區段的波次（`encounters.js`）。
- **個別強化照規格**：棘足與裂隙穿行獸的 3 格充能（冷卻完一次補滿）、燼角伏獸（撲咬冷卻 0、急速 +100）、囊砲重獸（急速 +80 只算近戰）、幽晶碎核三連彈 8°、熔脊候選加回燎痕追跡者（規格的小頭目狼會自爆）。
- **對規格的判讀（查過原始碼）**：命中半徑在 `DewCollider.json`（主刺 2、小刺 0.85、法球 1、爆炸 6）；蓄力時牠不能出招但照樣走（`e.noCastUntil`）、放完血棘／冰區才呆住（`e.holdUntil`）；
  小頭目永久不可阻擋，所以規格資料裡「自己緩速」「爆炸後自暈 1.5 秒」不會生效 → 沒做；牠的模型關掉時（閃步、瞬移、鑽地）特技計時重來。
- **畫面**：頭上顯示特技名稱（出現時的橫幅「小頭目・血棘」＋一行提示，使用者同一天說「不要有上面的提醒，原規格沒有這樣要求」→ 連同原本就有的「小頭目」橫幅一起拿掉）；特技的蓄力、法球、小刺、冰區、流血、爆炸各有 pixelfx 配方；會移動的預警用新事件 `telegraph.move`。
- **測試控制台**：`miniboss [特技] [敵人id]`。
- **測試**：`tests/miniboss_effects.test.mjs`（132 項：每種特技的行為、通用強化、24 種候選 × 5 種特技用真正的 AI 各打 25 秒〔單人＋雙人嚴格模式〕）、`net_core` 加 1 項（客端看得到特技與會移動的預警）。`npm test` 1065 通過。
- **單人基準重錄（使用者要求的玩法改動，必然會變）**：只重錄有小頭目的四個錄製——`tests/baseline/` 的 `edit_midcombat`、`hero_cinderloom_nightmare`，`tests/goldens`＋`cases` 的 `full_run_seed16`、`riposte_route_seed7`；其他 27 個逐 tick 基準沒有變（共用檔的改動只影響小頭目）。
  重錄後涵蓋範圍變小的兩個：`edit_midcombat`（機器人第一間就遇到小頭目陣亡；三次房內換裝仍在，之後的兩間沒有了）、`full_run_seed16`（32 間打過兩個首領 → 第 12 間的森林小頭目陣亡）。`riposte_route_seed7` 仍然走完 22 間兩個首領。
  平衡模擬（`node tools/balance.mjs 6 normal`，平均清房數，改之前 → 改之後）：15.3 → 15.3、18.0 → 17.8、14.2 → 11.3、14.7 → 15.0、7.3 → 7.3、10.0 → 9.0。
- **瀏覽器實測**（單人、`?mute=1`、測試指令放小頭目）：五種特技都看過——追人的主刺與彈出的小刺、冰環的圈與冰區、法球拋物線與落點、繞圈的箭、跟著牠走的爆炸預警與爆炸、橫幅與頭上名稱；console 無錯。**多人只有自動測試，沒在兩個分頁裡看過。**
- **四項影響**：單人基準＝上面四個重錄；多玩家歸屬＝特技按每位英雄（流血、箭的重複命中記在英雄身上）；同步＝實體多 `mbEffect`／`noCastUntil`／`holdUntil`，事件多 `miniboss.*`、`telegraph.move`（通訊協定版本 3 → 4：舊版客端收不到會移動的預警，會看到刺的預警停在原地而傷害落在別處，所以不讓新舊版混玩）；存檔＝沒有新欄位。
- **還沒做**：清醒夢「首領多一個小頭目特技」（權重仍 0）；小怪的差異清單（第 3 節）；「攻速只影響普攻」的共通規則；特技的專屬音效（docs/AUDIO_REQUESTS.md）。

## 多人：大廳加電腦隊友（2026-12-01，分支 mp/framework；已推送上線）
使用者：「大廳那邊點隊伍的『空位』以加入機器人，讓單機玩家也能玩多人模式。」
- **大廳**：隊伍區的空位（房主、或還沒有房間的人）是一顆「＋ 電腦隊友」：點一下加一位（還沒有房間就先建立一個）；電腦座位點一下換角色、按 × 移除；最多湊滿 4 個座位，朋友照樣可以加入剩下的空位。
  電腦永遠是準備好的，所以一位真人＋電腦就能按「全隊出發」。`lobby.js addBot／setBotHero／removeBot`（座位 `bot: true`、玩家 id `bot-N`）、`mp_boot.js addBot／cycleBot／removeBot`、`screen_lobby.js`。
- **遊戲中**（`host.js assignBot`）：電腦座位沒有連線，房主端每個 tick 用機器人（`src/bot/autopilot.js`）算他的命令。為了不拖累真人：
  有人提案過房 → 電腦馬上準備；有人想略過演出 → 跟著按；首領之魂 → 直接隨機升級一件（不然全隊的爆發獎勵出不來）；房間清完有隊友的遺魂 → 走過去救人；
  有真人還站著時電腦不提案過房（等真人決定去哪），全部真人都倒了才自己選路。人數難度係數照樣把電腦算成一位玩家。
- **續玩**：存檔裡 id 是 `bot-` 開頭的玩家回到大廳時直接坐回去（不用等人）。
- 測試：net_lobby 加 1 項（加／換角色／移除／客端看得到／續玩）、net_core 加 1 項（一人＋兩位電腦、沒有任何連線：起點房 → 提案 → 電腦自動準備 → 電腦清房 → 房主倒地被電腦救起）。`npm test` 932 通過，單人基準不變。
- 瀏覽器實測：大廳點空位加兩位電腦、換角色、全隊出發 → 起點房三位英雄 → 提案後立刻進戰鬥房、電腦在放技能；console 無錯。
- 已知限制：電腦用的是測試用的機器人（會打怪、撿東西、走出口，但不會買東西、不會用特殊祭壇、不太會閃招）；建立房間仍會連信令伺服器（沒有網路時房間碼那邊會顯示連線錯誤，但一個人＋電腦照樣能出發）。

## 多人：第三輪的小改動（2026-12-01，分支 mp/framework；已提交、還沒推送）
使用者實測後：「感覺移動有順很多」，接著要七項小改動＋「記錄一下目前多人系統做到哪裡」（→ 新文件 **docs/MULTIPLAYER_STATUS.md**，多人工作接手先看它）。七項都做完：
1. **起點房**（規格每區從起點房開始）：多人開局、換區、續玩先進起點房，在出口選下一個房間（任何人都能提案，不再是房主在地圖上替大家選）。`run.js hasStartRoom／enterStartRoom`（不算一次旅行：獵人不推進、詛咒步數不算）、
   `session.js enterStartIfAny`、`createSession({ startRoom })`（`mp_boot.js` 開；測試預設不開）。**單人不變**（單人進起點房要重凍基準，沒有做；使用者要的話再問）。
2. **過房準備**：提案後任何人在任何地方按 F＝準備（還沒準備的人 F 優先當準備）；橫幅「x / y 人準備」（`travelInfo().need／ready`）；全員準備＝馬上走（拿掉規格的 0.4 秒）；倒地／失聯的人不用準備。
3. **倒地觀看隊友**：`renderer.setFollow(實體)`；`main.js` 算要看誰（`spectate`，A／D 或 ←／→ 切換）；橫幅「正在觀看：某某」。
4. **戰敗時客端沒跳結算**：房主進結算的那個 tick 就送「離開房間」（以前要等下一個 tick，但主程式離開房間後就不再呼叫 `host.tick` → 客端永遠收不到，卡在房間裡顯示「房主沒有回應」）。
5. **房間碼 4 碼數字**；撞碼自動換一組。
6. **回到主畫面按鈕**：連線中／房主沒回應／不能加入／連線錯誤的橫幅都有。
7. **控制台** `op <座位> [off]`、`bot`、`bot <座位> [off]`（`host.js setOp／setBot`、一次性操作 `dev`、提示欄位 `ui.op`）。
另外修掉：客端比房主的第一個 tick 早報到時當掉（房主回「在房間裡」卻沒有資料 → 現在回「等一下」）；畫面迴圈包 try/catch（一個例外不再讓整個遊戲停住）。
測試：coop_run（起點房、準備規則）、net_core（戰敗通知、op、bot、提早報到）共加 5 項＋改寫；`npm test` 930 通過，單人基準不變。
瀏覽器實測（同機兩分頁）：正式大廳 4 碼房間碼 → 全隊出發 → 兩邊都在起點房 → 房主提案 → 客端橫幅「P1 要帶全隊前往『戰鬥』 5　1 / 2 人準備」→ 客端在遠處按 F → 兩邊立刻進戰鬥房；
倒地 → 橫幅「正在觀看：P1」、鏡頭跟隊友；兩人都倒地 → 客端跳「夢醒」結算。**op／bot 與回主畫面按鈕只有自動測試，沒在瀏覽器裡按過。**
**四項影響**：單人基準＝不變；多玩家歸屬＝提案、準備、指令權限都按座位；同步＝一次性操作多 `dev`，提示欄位多 `op`，`travel` 多 `need`；存檔＝沒有新欄位（起點房用既有的 roomEntry）。

## 多人：真實網路實測後——客端被拉回、敵人移動卡卡的（2026-12-01，分支 mp/framework）
使用者用線上版在兩台電腦之間測：「客端操作還是不流暢，常常有被拉回去的感覺，看敵人的移動也卡卡的」。同機兩分頁測不出來（幾乎零延遲、零抖動）。
**重現方式**：假網路加「偶爾卡一下」（`transport_memory.js` 新選項 `spike: { chance, ms }`＝每則訊息有機率多卡一段時間，後面的訊息被它擋住再一起到——可靠有序通道掉包重傳就是這樣）。
量測腳本的做法寫進了測試（`tests/net_core.test.mjs`「網路偶爾卡一下…」）。**原因有四個，都修了**：
0. **打擊停頓把客端的輸入吃掉**——戰鬥中被拉回的最大來源，**網路完全正常時也會發生**（每次重擊、每次擊殺都有 4 個 tick 以上的停頓）。
   停頓的 tick 模擬不更新英雄，但房主照樣用掉那位玩家的一筆輸入；客端已經照那筆輸入往前走了 → 被拉回一小段。而且快照把「停頓中」算成不能動，客端的預測整個歸零，停頓結束再彈回去。
   現在：停頓的 tick 房主**不吃輸入**（留到結束後補走），快照的 `net.free` 不再把停頓算成不能動。世界照樣全隊一起停（共用時鐘不變），只是客端自己的英雄在他的畫面上不會頓住、輸入不被丟掉。
   **這跟使用者決定的「打擊停頓全隊共用同一個時鐘」有一點出入**：客端的英雄在房主那邊是「停頓時停住、結束後快走幾步補回來」。使用者不接受的話可以改回（代價＝每次停頓客端被拉回）。
1. **房主的輸入排隊**（`host.js commandFor`）——被拉回的主因。以前：沒收到新輸入就「沿用上一筆繼續走」（多走的那幾步客端沒有對應的輸入 → 畫面被往前推）、輸入一次湧到超過 4 筆就「併成一筆」（少走幾步 → 被拉回去）。
   現在守住「一筆輸入＝英雄走一步」：等不到輸入的 tick 英雄**站著等**；輸入湧到時一個 tick **多補走**最多 2 筆（只補移動，用模擬同一個移動公式與碰撞；按鍵併進這個 tick 的命令，不會掉）；
   排隊裡留 1 筆當緩衝，常常「差一點」等不到就自動加大（最多 4 筆）、穩定後慢慢縮回。晚到／順序亂掉的輸入插回該在的位置。
2. **客端的畫面時鐘**（`client.js`）——敵人卡卡的主因。以前：別人的位置畫在「最新一份狀態到達的時間 − 3 tick」→ 封包到達忽快忽慢，畫面就一頓一頓。
   現在：用最近 4 秒的狀態估房主時鐘（速度用趨勢線——房主跑不滿 60 次／秒也估得到；基準取最快到的那 5%），畫面時間照自己的時鐘穩定前進、每幀最多校正 0.1 tick；
   buffer 依抖動自動調（3–12 tick）；狀態來不及時照最後的速度往前推最多 9 tick（150 毫秒），再久才停住等。瀏覽器裡用 `performance.now()` 記每份狀態真正到達的時間。
3. **客端每個 tick 都把所有還沒確認的輸入重送一次**（最多 30 筆 × 每秒 60 包）：在可靠通道上完全多餘，延遲越高上行越大，會把通道塞住。改成每筆只送一次（會掉包的測試假網路才重送，`transport.lossy`）。
**量到的數字**（客端繞圈走 30 秒／房主機器人打怪 30 秒；同一個假網路、同一個種子，改之前 → 改之後）：
| 網路 | 自己走路「倒退」的幀數 | 自己走路「忽快忽慢」的幀數 | 敵人「突然停住」的次數 |
|---|---|---|---|
| 20ms、無抖動 | 0 → 0 | 0 → 0 | 7 → 7（本來就有的自然停頓） |
| 20ms＋抖動 10＋2% 卡 100ms | 23 → 0 | 87 → 0 | 15 → 5 |
| 20ms＋抖動 10＋5% 卡 60ms | 19 → 0 | 106 → 0 | 67 → 10 |
| 40ms＋抖動 20＋2% 卡 150ms | 28 → 0 | 108 → 0 | 325 → 28 |
| 80ms＋抖動 40＋2% 卡 200ms | 106 → 0 | 277 → 0 | 386 → 15 |
**戰鬥情境**（房主機器人打怪、客端在旁邊繞圈走 30 秒；自己走路倒退／大跳的幀數，改之前 → 改之後）：
20ms 無抖動 9／13 → 1／1；20ms＋2% 卡 100ms 34／90 → 1／2；20ms＋5% 卡 60ms 26／79 → 2／2；40ms＋2% 卡 150ms 78／178 → 1／2；80ms＋2% 卡 200ms 84／183 → 2／2（剩下的是被擊退、被拉進戰鬥區段）。
位移進行中剛好卡住（後躍、閃避；客端的輸入晚 8 個 tick 到）：畫面不往回彈、最後位置跟房主一致（`net_predict` 新增一項）。
代價：卡住的那一小段時間，房主那邊的英雄是站著的（之後補走追上）——隊友會看到他頓一下再快走幾步；自己的畫面不受影響。排隊緩衝加大時（最多 4 筆）閃避等按鍵會晚最多 4 個 tick 才在房主那邊生效。
測試控制台 `mp` 多了診斷數字：房主看每個座位「等不到輸入幾次／補走幾筆／緩衝幾筆」，客端看「別人的位置晚幾毫秒／到達時間抖動／房主速度／往前推與停住等的幀數」——**還是卡的話請使用者把這幾行貼回來**。
通訊協定版本改成 2（新舊版不能一起玩：一邊沒重新整理會顯示「版本不同」，不會悄悄用舊的連線程式）。
測試：net_core 加 4 項（輸入排隊：站著等、補走一步不丟、湧到的按鍵照樣生效；卡頓網路下自己不倒退、敵人不急停；房主跑不滿 60 次／秒；打擊停頓不吃輸入）、net_predict 加 1 項。`npm test` 925 通過，單人基準不變。
**沒有驗證的**：這是用假網路重現的，真實網路的實際原因可能還有別的（例如房主分頁被擋住、其中一台電腦掉幀）；預覽面板隱藏時瀏覽器的計時不準，所以這次沒有瀏覽器裡的時間數字，只確認兩個分頁連線、進房、console 無錯。

## 多人：使用者手動測試後的第一輪（2026-12-01，分支 mp/framework）— 七項都做完了
使用者回報：①「還不是正式規則」的五項要照規格做（首領之魂每人一次、商店每人分開、過房目的地照規格、詛咒與清醒夢作用在所有人、Q/W/E/R 要預測）
②清醒夢、難度等只能由房主選 ③大廳右邊滑鼠移上去會一直抖。每一項各自提交（不推送）。**做完的打勾，沒打勾的＝還沒做**：
- [x] **大廳右欄抖動**：原因＝右欄的面板自己當捲動區，而面板的裝飾角（`.panel::after`，在框外 5px）讓它多出 5px 的捲動範圍 → 滑過按鈕時捲軸忽有忽無、內容寬度變來變去（按鈕文字換行又換回來）。
  修正：捲動移到內層 `.lobby-side-scroll`（`scrollbar-gutter: stable`），面板本身不捲動。瀏覽器裡用「每幀記錄版面」確認滑過各處版面不再改變（一般與選了靈薄獄的長內容都測過）。
- [x] **只有房主能選全隊的設定**（難度、幻膚、種子、靈薄獄、清醒夢）：客端的畫面照房主的顯示、控制項停用並標「由房主決定」（`screen_lobby.js followHost`、`state.hostLocked`）；
  房主一改就送出（以前只在大廳剛好重畫時才送，而且只送清醒夢的數量）；靈薄獄開局時房主這邊把每個人的既視感拿掉（`mp_boot.js startPlayers`）。大廳重畫（座位／設定變了）不再重播進場動畫、保留捲動位置。
  測試：net_lobby 加 1 項；兩個分頁實測（房主選困難 → 客端顯示困難、其他難度與靈薄獄／清醒夢／幻膚／種子都不能按）。
- [x] **首領之魂每人一次**（規格 BOSS_SOUL、COOP_RULES 第 4 節）：`run.js` 把首領之魂拆成「升級」「金幣夢塵」「專屬掉落」三段（單人照原順序一次做完，亂數不變）；多人 `bossSoulUse`（每人升級一次，`shrine.usedBy` 記玩家 id）、
  `bossSoulBurst`（全部還能作戰的英雄都用過才爆發一次：金幣夢塵抽一次、每人一份；專屬掉落每人各抽一次並保留給他）。session：`coopSoulUse`、每 tick `coopSoulBurstCheck`（倒地／失聯／離開的人不擋）。
  「請打開編輯面板」改成每個座位各一個（以前客端按 F 會打開房主的面板）：房主把次數放進那位玩家的提示（`loot.ui.editReq`），客端看到變大就開。新事件 `bossSoul.take`（祭壇上方浮字）。
  另外：`forPlayer(i)` 期間 `world.loot` 換成第 i 位的那一份（之前永遠是第一位的；商店每人一份需要）。
  **假設**：出口不因為還有人沒用首領之魂就鎖住（本作單人本來就能不拿直接走；規格是全員用過才解鎖出口）。測試：coop_run 加 1 項、net_core 加 1 項（客端走編輯面板）。存檔：祭壇多一個 `usedBy` 欄位（只有多人）。
- [x] **商店每人一份**（規格 COOP_RULES 第 3 節；驗收 shop.01、shop.04，shop.02 的「刷新只動自己的、重開不重抽」）：`shops` 改成每位玩家各一份（`players.js PLAYER_FIELDS`）。
  第一位照舊在 `enterNode` 進貨（亂數順序不變），其他人接著各進自己的（`run.js stockShopFor`，session.chooseNode 呼叫；用同一條掉落亂數、每個人自己的星座決定價格與件數）。
  買東西只扣自己的金幣、只少自己的貨，買到的掉在地上並保留給買的人（`claim`）；白金幣刷新只換自己的。換區時所有人的貨架一起清空。舊的多人存檔讀進來時補欄位（`migrateCoopRun`）。
  還沒做：規格的「重送同一個購買請求回原結果／過期的商品版本拒絕」（shop.03；買東西走的是按鍵 F，不是一次性請求）、出售（shop.05）沒有另外寫測試（本來就只能賣自己手上的）。測試：coop_run 加 1 項。
- [x] **詛咒與清醒夢作用在所有人**：詛咒與清醒夢是全隊共用的一份（房主選、一份世界狀態），效果照到每位英雄。
  - 詛咒（`src/sim/curses.js`）：英雄身上的效果（屬性、受傷加重、施法自傷…）本來建房時就每位英雄各套一次；這次把**計時與狀態**改成每位英雄各一份——心錨、誘夢病、淡憶、夢遊、觸電的冷卻、貪命／虛夢的冷卻、技能封鎖（靜夜、淡憶、僵夢病）、亂數。
    做法 `curseBag(world, hero)`：第一位英雄的資料仍放在 world 上原本的欄位（`slotLocks／curseState／curseRng／curseCd`，單人的狀態位置與亂數完全不變、基準不動），其他英雄放 `world.curseBags[英雄 id]`（亂數種子多帶英雄 id）。
    `slotLocked(world, slot, hero)`、`editLocked(world, op, hero)` 多一個英雄參數；`tickCurses` 逐位英雄跑（多人時以他為焦點）；誘夢病的落雷追被標記的那位；畫面 `curse_fx.js` 每位英雄各畫一個心錨（`curseAnchors`）；HUD 的封鎖圖示看自己的。
  - 清醒夢（`src/sim/lucid_dreams.js`）：魚鱗的累積量每位英雄各算各的（`fishScalesOf`；第一位用原欄位，其他人 `fishScales.more[座位]`；存檔 `run.lucidState.fishScales<座位>`，`lucid_run.js scalesKey`）；虛命繩清房後每位站著的英雄都回復；指引祭壇恢復的是使用者自己的魚鱗。深創、慎水母本來就每位英雄各掛。
  - session：提交之後如果詛咒變了（拿到／解除），**每個座位的英雄都重建**（以前只重建提交的人，隊友要等自己下次提交）；重建時保留倒地／失聯／離開的狀態。清房／離開時其他玩家的技能跨房狀態與魚鱗量也寫回（`syncPersist` 每位玩家）。
  - 假設：貪命／虛夢被打掉的金幣／夢塵，看的是被打那位身上的量，扣的是這個房間全隊要平分的那一筆。多人限定詛咒（暗慾、間歇爆裂）、虛命繩的倒地部分仍在第二版清單。
  - 還沒改的（PLAN「M4 還沒做的」仍列著）：`room_mods.js`、`batches/roommods_more.js`（房間修飾器的英雄加成、回血光環、黑雨落點）、`hunted.js`（迎接波位置）、`room_build.js`（刷怪點距離）、`encounter.js`（舊矩形房開戰線）——使用者這次沒點名，留在清單。
  - 測試：coop_run 加 2 項（詛咒 6 個檢查點、清醒夢 5 個）；單人基準 29/29、replay 6/6 不變。
- [x] **過房的目的地由提案的人選**（規格 COOP_RULES 第 7 節「目的地提案」；使用者決定 Q12；驗收 travel.01–03 的本作部分）：
  在出口按 F 的人被請去開地圖（`session.requestMap`，每個座位各一個；客端經 `loot.ui.mapReq`），房間不暫停；點相鄰的節點＝`session.proposeNode(節點)`（客端走一次性操作 `act: "travel"`，房主重新檢查：人在出口旁、還能作戰、節點相鄰、沒有首領）。
  提案帶目的地 → 倒數 6 秒（全員準備 0.4 秒）→ **全隊直接進那個房間，不再經過地圖畫面**。提案中別人在出口按 F＝準備；選了不同的目的地＝取消舊提案換新的（同時只有一個）；按住 G 取消；只剩一位能作戰＝選了就走。
  出口沒有得選的（首領房→下一區／下一週目、「初始之夢」裂隙、樞光庭指定的下一間、通關）＝不帶目的地的提案，跟之前一樣。
  介面：地圖畫面多一個「選擇模式」（`mapScreen(…, { picking: true })`：上方提示＋取消鈕，Esc 也能取消；`main.js pickingNode`）；橫幅顯示「某某要帶全隊前往『戰鬥』 n」（沒揭露的節點顯示未知；`hud_coop.js`）。
  **順便修掉的問題**：直接進下一間房時（以前只有樞光庭、裂隙、首領前廳會這樣），其他玩家的生命／等級是在「下一間房建好之後」才寫回，等於帶著舊值進房，而且他們的進房快照被清掉 → 存檔驗證失敗。
  現在一律在建下一間房之前寫回（`coopSyncPlayers`；換區的倒地解除與貨架清空在 `coopZoneReset`）。
  **假設（規格沒有對應）**：開局與換區後的第一張地圖沒有出口可以提案 → 仍由房主在地圖畫面選（客端看到「房主正在選下一個房間」）。規格「出口走得到的地上還有無主的記憶／精華就不能走」仍沒做。
  測試：coop_run 的過房測試改寫（目的地、拒絕不合法節點、換提案、等手上物品、只剩一位、倒地帶到下一間）、net_core 加 1 項（客端提案）並改寫換房間那項；測試用的機器人會自己選目的地（`answerMapRequests`、`net_harness`）。
  兩個分頁實測：客端在出口按 F → 地圖 → 點節點 → 兩邊橫幅「P2 要帶全隊前往『戰鬥』」→ 6 秒後兩邊都進了那一間，console 無錯。
- [x] **技能（Q/W/E/R）與各角色特殊位移的客端預測**：新檔 `src/net/predict_sandbox.js`。做法＝按下技能鍵的那一刻，拿「房主最新狀態」做一份用完就丟的複本，
  在上面跑**真正的** `updateHero`＋技能處理器（不是每個技能寫一份預測），得到：會不會施放（暈眩、沉默、封鎖、冷卻、再按、優先順序都是模擬自己判斷）、起手的動作姿勢、
  起手那個 tick 的特效事件（只收 `skill.fx／cast／swing／dodge`）、接下來每個 tick 技能造成的位移、冷卻。`client_predict.js` 把這些先在本機播：
  姿勢立刻擺、起手特效與音效立刻播、位移照每 tick 的量用同一份碰撞重走、技能列先顯示冷卻；房主的同一個事件到了丟掉不重播（比對 種類＋技能＋階段，不再只比種類）；
  房主確認後以房主為準，房主沒施放（或處理到那筆輸入卻沒有對應動作）就收掉。傷害、命中、擊殺、掉落一律只等房主。
  不預演的情況：手上拿著物品（技能鍵＝放進槽）、暈眩／被擊退（順便清掉舊的預演）、已經有一個技能在預演、房主超過輸入保留窗沒確認（停擺／斷線）、沙盒跑不動（丟錯誤＝等房主）。
  **量測**（`tests/net_predict.test.mjs` 第一項，新增技能／角色會自動涵蓋）：121 個可主動施放的技能（Q／R／通用／位移槽）用硝徑量一輪，再用 8 位可玩角色各自的起始 Q／R／位移技能量一輪，共 165 組；
  測試情境下房主真的施放了 152 組，152 組全部預演成功——動作種類、位移（誤差 < 0.3 格）跟房主一致；起手特效 143 組完全一樣，另外 9 組是房主多了「被動掛在施放上的觸發特效」（預演的都對得上、只是少那幾個，等房主送來再播）；
  房主沒施放的 13 組預演也都說不會施放；沒有當掉；預演前後房間（障礙物、關著的格子、區段狀態）不變。
  **普攻進行中按技能**（實戰最常見）：標準普攻的動作是純資料，沙盒照樣跑完它，按鍵緩衝也是模擬自己的規則 → 算出「再過幾個 tick 才起手」（近戰等揮擊判定、遠程等射完），本機的姿勢／特效／位移都延到那一刻。
  逐 tick 比對（近戰女武神、遠程硝徑 × 兩種技能 × 普攻開始後第 0–24 tick 按）：預演的延遲跟房主每一筆都相同。
  第一次逐角色量測時抓到葉綴整位角色預演不出來（他的被動永久替換普攻，沙盒一看到就放棄，而且是安靜地失敗）→ 改成只有「正在打被替換的普攻」時才放棄。
  機器人對打 40 秒的位置平均誤差（單程延遲 0／50／100／150ms）：0.03／0.18／0.41／0.62 格，跟加預演之前同級。
  已知限制：快照不含函式，沙盒裡的英雄沒有精華／星座掛的觸發（預演的是技能本體的起手）；只預演起手那個 tick 的特效，之後的階段（蓄力後發射、命中）等房主；
  英雄正在做別的動作（普攻以外）時不預演；事件配對用「種類＋技能＋階段」的時間窗，還不是輸入序號的精準配對。
  瀏覽器實測（客端加 100±20ms 延遲）：按 Q 的那一幀就有預演的姿勢、起手事件、冷卻，本機已前進 2 格時房主還在原地；console 無錯。**實際手感請使用者試**。
  參考了使用者提供的 `sodrecomp/deliverables/network_reference`（比較紀錄在 docs/MULTIPLAYER_HANDOFF.md 6.8）。測試：net_predict 5 項。

**這一輪的四項影響**：單人基準＝不變（sp_baseline 29/29、replay 6/6；沒有跑 goldens）；多玩家歸屬＝首領之魂、商店、詛咒／清醒夢的狀態、過房提案都按玩家／英雄；
同步＝新增一次性操作 `travel`、提示欄位 `editReq／mapReq`、事件 `bossSoul.take`、世界欄位 `curseBags`（自動隨快照送）；存檔＝多人玩家多 `shops`，祭壇多 `usedBy`，清醒夢狀態多 `fishScales<座位>`（舊多人存檔讀進來會補）。
**另外修掉的兩個問題**（走正式大廳實測時發現）：①客端從暫停選單「回到標題」後又被自動拉回剛離開的房間（離開頁面時會再記一次重連紀錄）→ 自己離開之後不再記；
②重新載入時連線方式跟當時不同（網址少了 `net=local`）會卡在「找不到房間」→ 重連紀錄記下連線方式，不同就不自動連。
瀏覽器實測（正式大廳、同機兩分頁）：建立 → 加入 → 準備 → 全隊出發 → 兩邊進地圖（客端橫幅「房主正在選下一個房間」）→ 房主選路 → 兩邊進同一間房、客端看到隊友框；單人從大廳選困難 → 踏入暮穗林 → 地圖顯示困難，設定都能按。console 無錯。
`npm test` 920 通過。**沒有推送**（推送＝重新部署線上版，要先問使用者）。
**下一步**：使用者再測一輪；PLAN「第一版還沒照規格做完的」剩下的（選項型祭壇每人候選、發獎批次、拒絕碼、地上有無主物品不能走、房間修飾器每位英雄、仇恨規則、遺魂選房）。


## 上線：GitHub Pages（2026-12-01）
使用者：「你要幫我弄上 repo 部署好 page」；repo 名稱 Dreambound、公開（用問答確認）。
- repo：<https://github.com/sces5504/Dreambound>（公開）。推了 `main` 與 `mp/framework`。**網站：<https://sces5504.github.io/Dreambound/>**，Pages 的來源＝`mp/framework` 分支根目錄（多人版本）。加了 `.nojekyll`。
  第一次推送被中斷（一次上傳 34 MB）→ 這個 repo 的 `http.postBuffer` 調大後成功。
- **推送 `mp/framework`＝重新部署網站**（約 1 分鐘；`gh run list --repo sces5504/Dreambound` 看進度）。瀏覽器會把模組快取 10 分鐘，剛部署完測試要強制重新整理。
- **線上實測抓到並修掉一個問題**：PeerJS 的 JSON 通道單一訊息超過約 16 KB 會丟「Message too big for JSON channel」，進房的完整狀態（加上地圖資料之後）超過了 → 客端一直停在「連線到房主」。
  修正：新檔 `src/net/chunks.js`（每則訊息切成最多 4000 字的段、對面組回來），`transport_webrtc.js` 收送都走它；測試加在 net_core。同機兩分頁（BroadcastChannel）沒有這個上限，所以之前沒發現。
- 修正後在線上版本用兩個分頁、WebRTC 實測：客端入座、進房、493 份狀態 0 次跳號、看得到隊友框、房間碼、聊天（含「失去連線／回來了」系統訊息）、特效；console 無錯。**不同網路、不同電腦還沒測**（這要使用者與朋友做）。
- 注意：公開 repo 裡的文件有本機路徑（`/Users/…`）與開發紀錄；提交的作者信箱是 GitHub 的 noreply 位址。
- `npm test` 906 通過。

## 多人 M6-②＋M7：聊天、略過投票、掉線重連、續玩、名牌、控制台指令、閃避與攻擊起手預測（2026-12-01，分支 mp/framework）
使用者：「這次應該是 M6、M7 都要做完」「指令台要有測試掉線的指令，你可以再按照你的意思加入別的指令」。
- **聊天**（R5／Q8）：按 T 開輸入框、Enter 送出、Esc 取消；訊息經房主發給所有人（protocol `chat`），左下角顯示、約 9 秒後淡出；輸入時遊戲不吃按鍵、Esc 不會變成暫停。系統訊息（失聯、回來、離開）也走這裡。
- **過場略過投票**（R4）：cutscene.js `skipAgreed`——多人要每位還能作戰的英雄都按才略過，上方橫幅顯示「略過演出 n / N」；單人照舊。
- **掉線與重連**（規格 COOP_RULES 第 9 節；protocol `AWAY_MS` 5 秒、`LEAVE_MS` 60 秒，用實際時鐘）：
  host.js 記每個座位最後一次收到訊息的時間。5 秒沒消息＝失聯：英雄留在場上、站著不動、會挨打（`hero.away`）；不參與發獎、過房提案、區段到齊、物品保留，人數係數算 N 不算 A。
  60 秒內用同一個玩家 id 從新的連線報到＝坐回原座位、拿到完整狀態（生命不回滿、輸入序號重來）；超過＝離開這一局（`hero.left`：移出、不畫、不算人數），之後不能再進來。陌生人一律拒絕。
  heroes.js 新增 `isPresentHero／presentHeroes／setHeroPresence`。客端：超過 3 秒沒收到房主訊息顯示「房主沒有回應…」；重新整理網頁後 60 秒內自動連回原房間（sessionStorage 記房間碼）。
- **多人續玩**：save.js 的驗證支援多人存檔（每位玩家的視角各驗一次）。大廳的隊伍區在「這個瀏覽器有沒打完的多人冒險、而且自己是原房主」時多一顆「繼續上次的冒險（N 人）」：
  座位照存檔排好，只有原本的隊友（同一個玩家 id）能坐回去、角色不能換，陌生人被拒絕；到場的人都準備了就能「繼續冒險」，沒來的人從存檔排除（`players.js keepPlayers`）。
- **名牌**（hud_coop.js，renderer 新增 `worldToScreen`）：隊友頭上顯示暱稱（倒地／失聯會註明）；隊友在畫面外時貼在畫面邊緣並有箭頭指向他；別人保留的地上物品標「某某的」。倒地／失聯的隊友畫成半透明，離開的不畫。
- **測試控制台的多人指令**（dev_console.js；`src/net/net_debug.js` 把每條傳輸包一層測試開關）：
  `mp` 連線狀態（座位、每位多久沒消息、模擬速度、收到幾份狀態）、`drop [秒]` 模擬這一邊斷線、`back` 恢復、`lag <毫秒> [抖動]` 加延遲、
  `dropseat <座位> [秒]`（房主：假裝某位玩家斷線，填 70 可以看他被移出）、`down [座位]`／`revive [座位]`（房主：讓英雄倒地／救起，測遺魂）。drop／back／lag／mp 客端也能用。
- **M7 預測**（新檔 `src/net/client_predict.js`，使用者決定 R6 的三層）：①移動、面向（原本就有，搬過來）②攻擊起手：按下攻擊本機就先擺出揮刀／舉槍姿勢、近戰先播揮擊事件（只有標準近戰／遠程普攻）
  ③閃避：按下閃避本機就先衝刺（同一條緩動曲線與碰撞；只有標準「快步」）並先播閃避事件。房主的同一個事件到了會丟掉不重播；房主確認後動作與位置以房主為準。
- **測試**：net_core 共 15 項（新增聊天、失聯／回來、重連、保留期到了離開、預測閃避、預測攻擊起手）、net_lobby 5 項（新增續玩大廳）、coop_run 10 項（新增續玩讀檔與排除）、multi_hero 15 項（新增略過投票）。`npm test` 905 通過，單人基準 29/29、replay 6/6 不變。
- **沒能在瀏覽器裡再確認的部分**：最後這一批（聊天輸入框、名牌與箭頭、控制台多人指令、閃避／攻擊預測的實際手感）做完時預覽面板被隱藏、瀏覽器不回應，只有自動測試，沒有截圖驗證。大廳、客端地圖、隊友框、橫幅、特效修正在那之前有實際看過。
- **規格 68 個驗收場景的對應**（自動測試涵蓋的家族）：solo（sp_baseline、replay、coop_rules 的單人中性）、altar（祭壇每人一件與保留）、item（保留、撿取歸屬）、economy（平分）、pickup（回復球）、travel（提案、取消、等手上物品、首領取消）、
  combat（F 與各倍率、區段、目標）、life（倒地、復活、遺魂、全滅）、network（掉包重要完整狀態、失聯、重連、離開、陌生人、續玩）、profile（結算畫面各自寫自己的進度）。還沒涵蓋：shop（每人一份）、pause（全隊暫停＝第二版）、world／content 的逐項對照（第二版）。

## 多人 M6-①：大廳、客端的地圖畫面、多人 HUD、客端特效修正（2026-12-01，分支 mp/framework）
- **使用者回饋**：「ui不要亂做，要符合遊戲風格及一致性（之後有要加其他ui也是）」→ 拿掉原本臨時的左下角狀態列（等寬字、行內樣式），改成正式的多人 HUD；新增的介面一律沿用 style.css 的變數與元件（.panel、.btn、.kbd、.prompt-line、.hp-bar、襯線標題），文字放 locale.js。已記進記憶。
- **客端特效不正常（使用者回報）**：原因＝客端每收到一份狀態就把實體換成新物件，而特效是抓著實體物件跟隨的（投射物本體還會檢查那個物件在不在 `world.entities` 裡）→ 馬上斷掉或停在原地。
  修正（client_view.js）：同一個 id 的實體一直是同一個物件，只更新內容。另外：事件也還原內容參照；多英雄時事件記 `heroId`（world.js emit，單人不加）；畫面處理事件時以「那位英雄」為焦點（mp_session.js `drawEvents`），
  特效跟著施放的人（fx_player.js 記英雄 id）；HUD 只吃自己的事件（`ownEvents`），音效全部都播。測試：net_core 加「實體物件不換」。實測客端看得到槍口火光、彈道、命中、傷害數字。
- **大廳**：`src/net/lobby.js`（連線邏輯：入座、暱稱、選角、準備、房主設定、開始、滿了、版本不同、離開；規格：改角色或房主改設定會清掉準備、可同角色、開始後不能加入）＋ `src/net/mp_boot.js` `createLobbyController`
  （6 碼房間碼、邀請連結 `?room=碼`、瀏覽器記玩家 id 與暱稱、開始後 `takeGame()` 交出 mp 物件）＋ 大廳畫面 `src/ui/screen_lobby.js` 的隊伍區（暱稱輸入、建立房間、房間碼輸入、加入房間；在房間裡顯示座位／角色／準備狀態、房間碼、複製邀請連結、離開；
  「出發」按鈕變成房主的「全隊出發」（全員準備才能按）或客端的「準備／取消準備」）。預設用 WebRTC；網址加 `?net=local` 用同機兩分頁。測試 `tests/net_lobby.test.mjs`（4 項，最後一項從大廳一路接到遊戲）。
- **客端看得到地圖與結算**：房主進房／回地圖時把「這位玩家看到的一局」（`players.js flatRun`）一起送（room／idle 訊息的 `run`），客端替身的 `view` 跟著房主（map／results）、`run` 就是這份資料 → 直接用原本的地圖畫面與結算畫面。客端不能選路（上方橫幅「房主正在選下一個房間」）。
- **多人 HUD** `src/ui/hud_coop.js`：隊友框（暱稱、等級、生命條、倒地）、房間碼、上方橫幅（過房提案倒數＋F 準備／G 取消的按鍵提示、等誰放好手上物品、連線中、連線有問題、自己倒地、房主模擬變慢）。資料來自替身的 `session.coopInfo()` 與 `world.party`（隊伍名單）。
- 多人時 Esc 選單不暫停模擬（規格：本地選單不暫停全隊）。離開多人＝重新載入回標題。
- 瀏覽器實測（兩個分頁、`?net=local`）：建立房間 → 另一分頁用邀請連結加入、輸入暱稱 → 準備 → 房主全隊出發 → 兩邊進地圖（客端有橫幅）→ 房主選路 → 兩邊進房，客端看到隊友框。console 無錯。`npm test` 896 通過。
- 還沒做（M6 其餘）：聊天、心跳／掉線／重連、多人存檔續玩、過場略過投票、隊友名牌與畫面外箭頭、倒地／保留物品的畫面標示；M7：攻擊起手與閃避的預測。

## 多人 M5-②：過房提案（2026-12-01，分支 mp/framework）
- session.js（多人）：有人在出口（或「初始之夢」裂隙）按 F＝提案，全隊倒數 6 秒後一起離開；全員都按了＝0.4 秒後走；提案中按住 G（旁邊沒有可拆的東西、手上沒東西）＝取消；
  只剩一位還能作戰＝直接走；場上還有首領＝取消；時間到了但有人手上拿著物品＝等他（不自動丟下，`travelInfo().waiting` 列出座位）。事件 travel.propose／travel.cancel／travel.go。
- 提示：畫面左下角的多人狀態列顯示「即將全隊離開房間：n 秒（已準備 k 人）　在出口按 F＝準備　按住 G＝取消」或「等第 n 位玩家把手上的物品放好」（房主讀 `session.travelInfo()`，客端讀房主放在 `loot.ui.travel` 的資料）。
- **跟決定／規格不同的地方（先記著）**：目的地是離開後由房主在地圖上選（使用者 Q12 決定「提案的人自己開地圖選」——要等客端有地圖畫面，M6）；
  規格「出口走得到的地上還有無主的記憶／精華就不能走」沒做（本作單人本來就能留下物品）；提案提示放在狀態列，還不是正式的 HUD 元件。
- 測試 `tests/coop_run.test.mjs` 加 1 項（6 秒才走、全員準備快走、G 取消、手上有物品要等）。`npm test` 891 通過。

## 多人 M5-①：客端的操作入口、祭壇每人一件、領取權（2026-12-01，分支 mp/framework）
- **一次性操作**（protocol.js `act`／`res`）：客端送 `{ id, kind: "edit", data }`，沒收到回覆每 0.3 秒重送；房主對同一個 id 只執行一次並回同一個結果（規格 COOP_RULES 第 2 節的重複請求）。
  目前只有編輯面板（`session.edit` 的 op）：客端的面板先當作成功，真正的結果由房主之後送來的配裝決定。測試：掉包 20% 下交換 Q／R 只換一次、房主的配裝沒被動到。
- **互動提示**：房主每次送狀態前幫每位玩家算好 `nearby／nearWell／editShrine／exitConfirming／loopExit`，放在他那份戰利品資料的 `ui` 裡（host.js `refreshUiHints`），客端的 HUD 直接讀。
- **祭壇每人一件**（session.js `coopShrine`）：記憶／精華祭壇啟動一次，0.5 秒後每位「還能作戰」的英雄各抽一件、排成一排，各自保留（`item.claim`＝玩家 id）。
  **領取權**（`reservedForOther`）：別人保留的物品不能撿也不能拆；保留的人倒地就放開。自己丟出來的東西沒有保留（預設可分享）。
- 測試：`tests/net_core.test.mjs` 加 1 項、`tests/coop_run.test.mjs` 加 1 項。`npm test` 890 通過。
- **M5 還沒做**：首領之魂每人一次（`usedPlayerIds`）、商店每人一份庫存、過房提案（6 秒、取消、阻擋檢查、手上有物品要等）、客端的地圖與結算畫面、選項型祭壇每人候選、發獎批次紀錄、拒絕碼。保留中的物品在畫面上還沒有標示是誰的。

## 多人 M4：戰鬥類合作規則（2026-12-01，分支 mp/framework）— 大部分完成
規格摘要 docs/spec/COOP.md 第 2、6 節。每一項單人都完全不變（sp_baseline 29/29、replay 6/6）：F＝0 時整段跳過、不多抽亂數。
- **人數難度** 新檔 `src/sim/coop_scaling.js`：F(d)＝max(A＋(N−A)×d−1, 0)。怪物生成時生命／威力（一般 +35%／+11%、小頭目 +120%／+14%、首領 +85%／+11%，每 1 F；enemies/common.js createEnemy）、
  波數 ×(1+0.125F) 與每波數量 ×(1+0.55F)（run/encounters.js，開房時依人數；run.js 傳 `coopPlayers`）、人口上限（全場用 F、區段用「區段裡的英雄數−1」，×0.35；encounter.js）、刷怪間隔 ×clamp(1−0.3F(0), 0.5, 1)。
- **經驗**：總量 ×(1+0.5×F(1))，除以人數後隨機取整一次，每位英雄拿同一個值（progression.js）→ 全隊一起升級。**回復球**：飛向最近的英雄，他撿起時範圍內的隊友（不含倒地）各得一份。
- **倒地與復活** 新檔 `src/sim/knockout.js`：多人時生命歸零＝倒地（不能行動、打不到、不被當目標、F 算 0.55 人）；全員倒地＝`flags.heroDead`（session 4 秒後結算）；
  首領倒下 1.3 秒後每 0.25 秒救起一位、生命 40%，之後療癒之花把全員補滿（boss_heal.js 改成每位站著的英雄，使用者決定 Q15）；
  **遺魂**（簡化）：房間清完後、倒地超過 1 秒，在祭壇旁出現魂火（道具 look "soul"），站著的隊友在旁邊按 F → 滿血救起、4 秒無敵；倒地會帶到下一間房（玩家欄位 `knockedOut`），換區解除並回滿。
- **區段開戰**（room_sections.js）：一般區段第一位走進去就開戰（假設：還在外面的隊友拉到他旁邊，不然會被關在門外）；標了 `everyone` 的（5 間首領房）要全員到齊。傳送祭壇每位英雄各自踩。`nearExit(world, hero)` 看正在處理的那位。
- **測試** `tests/coop_rules.test.mjs`（13 項）：F 的數值、怪物倍率、單人不多抽亂數、人口與刷怪間隔、經驗平分一起升級、回復球、倒地、全員倒地／單人死亡、復活、首領救起（間隔、40%、之後補滿）、遺魂、倒地帶到下一間、區段第一位／全員到齊。
- 機器人實測：兩人從第一間打到首領（全員到齊才開打）、進第二區，兩人同步升到 6 級、各自有金幣與配裝，`unfocusedReads`＝0。
- **四項影響**：單人基準＝不變；多玩家歸屬＝經驗／回復／倒地都按英雄；同步＝新事件 hero.down／hero.revive／soul.appear／soul.use 會經由事件流送到客端（還沒有對應的特效與提示）；存檔＝多人玩家欄位多 `knockedOut`。
- 還沒做的（詛咒、清醒夢、房間修飾器等仍只照顧第一位英雄；仇恨規則；遺魂選房；倒地的畫面與介面）列在 docs/PLAN.md「M4 還沒做的」。
- `npm test`：888 通過、0 失敗。

## 多人 M3-④：WebRTC 傳輸（2026-12-01，分支 mp/framework）
- 使用者同意下載 PeerJS：`src/vendor/peerjs/peerjs.min.js`（1.5.5、MIT、86,948 bytes、sha256 7604d8c3…；來源 npm 套件的 dist，經 unpkg）＋ LICENSE；src/vendor/README.md 有紀錄。只有多人用 WebRTC 時才載入。
- 新檔 `src/net/transport_webrtc.js`（PeerJS 資料通道，可靠有序、JSON；房主＝星狀中心，客端一律把房主叫 "host"；連上前的訊息先排隊；狀態 signaling／waiting／connecting／connected／failed＋中文失敗原因：代號被用了、找不到房間、連不上信令、兩邊無法直連…）、
  `src/net/ice_config.js`（ICE 伺服器清單：目前兩個公開 STUN；**預留 TURN**——之後只改這個函式，向自己的後端要短期憑證）。
- 入口：網址加 `&net=rtc` 用 WebRTC（跨電腦），不加＝同機兩分頁。例：房主 `?mp=host&room=代號&net=rtc`、客端 `?mp=join&room=代號&net=rtc`。房間代號會變成信令伺服器上的 id（`dreambound-<代號>-host`）——只送代號與連線資訊，遊戲資料不經過信令伺服器。
- 實測（預覽面板兩個分頁、`net=rtc`）：約 10 秒內連上，客端第 2 位、265 份狀態 0 次跳號、console 無錯。**同一台電腦的直連不代表跨網路一定連得上**（手機熱點對熱點可能需要 TURN）→ 真實裝置測試 #1 要測。
- 還沒做：斷線處理（心跳、座位保留、重連＝M6）、版本檢查、大廳。
- `npm test` 875 通過（傳輸層本身沒有自動測試：它只是把訊息交給瀏覽器的 WebRTC；房主／客端的邏輯由 net_core 測）。

## 多人 M3-③：瀏覽器整合——同機兩分頁能一起打（2026-12-01，分支 mp/framework）
**怎麼試**（`npm start` 之後，同一個瀏覽器開兩個分頁；正式的大廳在 M6，這是開發用入口）：
- 房主：`http://localhost:5173/?mp=host&room=t1&heroes=hero.verdedge,hero.flinttrail`（可加 `&seed=21`；`&demo=1`＝機器人代打）
- 客端：`http://localhost:5173/?mp=join&room=t1`（可加 `&lag=60&jitter=20`＝故意加延遲與抖動，看預測與平滑）
- 畫面左下角有一行狀態：房主顯示「玩家 n/m、模擬 N/秒」（切到背景時看它有沒有掉下來）；客端顯示連線中／等待房主選路／第幾位玩家。
- 新檔：`src/net/transport_local.js`（BroadcastChannel，同機兩分頁，可加延遲）、`src/net/host_clock.js`（背景 Worker 計時器每 1/60 秒推進模擬＋網頁鎖；只有多人房主用）、
  `src/net/mp_session.js`（給主程式與介面的 session 替身：`hostFacade`＝以房主座位操作真的多人 session；`clientFacade`＝world 是觀看世界、step 是送輸入）、`src/net/mp_boot.js`（依網址參數啟動、狀態列）。
  房主離開房間（選路、結算）會送 `idle`，客端顯示等待。
- **main.js 的改動全部在 `mp` 分支後面**（沒帶 `?mp=` 完全照舊）：session 換成替身、事件改由 `session.takeEvents()` 取、畫面／介面／音效用 `asLocal`（以自己的英雄為焦點）包起來、房主的模擬改由 `hostClock` 推進、客端每幀 `session.update(now)`。
- **實測**（Claude 的預覽面板，兩個分頁，房主機器人＋客端機器人，客端加 60±20ms 延遲）：連上、同一間房、兩位英雄與敵人都畫得出來、HUD 是自己角色的技能；30 秒後房主清房→選路→進第二間，客端跟著換房間（世代 2、1447 份狀態、0 次跳號、2 份完整狀態），客端 console 沒有錯誤；房主在背景分頁 57–60 tick/秒。
- **單人確認（經過主程式自己的迴圈）**：從標題 → 大廳 → 踏入暮穗林，示範機器人連清 5 間房，沒有錯誤，只寫單人存檔（沒有多人存檔）。`npm test` 875 通過。
- **發現的既有問題（不是多人造成的，沒有修）**：瀏覽器內建的畫面重播 `?replay=full_run_seed16` 會在第 26／60 步丟「現在不能選路（phase=room）」——切回開工前的 `main`（e4ec88e）跑同一個網址也一樣。Node 的 replay 測試是過的，
  所以是「瀏覽器裡的結果跟 Node 不同」：要查是畫面／介面有沒有改到模擬狀態，或兩邊數學函式結果不同（多人是房主權威，不受影響；但值得另外開一項查）。
- **目前客端還不能做的事**（M5／M6）：互動提示、編輯面板、選路、暫停選單裡的資料；客端看不到地圖與結算畫面（只顯示等待）；HUD 的詛咒／清醒夢徽章；另外三項規則簡化見 PLAN「M2 留下」。
- 房主的世界 `unfocusedReads` 會慢慢累積 1 之類的小數字（某個畫面／介面路徑沒包到 `asLocal`）→ 待查。
- **還沒做（要使用者同意）**：WebRTC 傳輸要下載 PeerJS 函式庫放進 `src/vendor/`；真實裝置測試 #1 需要把網站放上網（GitHub Pages）。兩件事都先問使用者。

## 多人 M3-②：房主端與客端的核心（無頭，2026-12-01，分支 mp/framework）
- 新檔：`src/net/protocol.js`（訊息格式：hello／in／need → room／snap；常數 SNAP_EVERY=2（30Hz）、INTERP_TICKS=3；`releasePresses`、`mergeCommands`）、
  `src/net/host.js`（`createHost({ session, transport, refs })`：座位、每個座位的輸入佇列（照序號、一個 tick 用一筆並回報 ack；沒新輸入沿用上一筆但放開按鍵；積超過 4 筆就併起來）、進房送完整狀態（世代 epoch＋1）、每 2 tick 送差異＋事件、被要求時重送完整狀態）、
  `src/net/client.js`（`createClient`：套差異、序號跳號就丟掉並要完整一份、事件照畫面時間播放、別人的位置在兩份狀態之間內插（晚 3 tick）、**自己的英雄預測移動**：從房主回報的位置重走還沒確認的輸入，用模擬的 `moveEntity` 與同一份房間碰撞；差很多直接對齊、差一點滑過去；面向跟自己的滑鼠）、
  `src/net/client_view.js`（觀看世界：長得像 world 的物件，房間幾何客端自己建，`world.hero`＝自己的英雄）、`src/net/transport_memory.js`（測試用假網路：延遲、抖動、掉包、保序與否，時間由測試推進）。
  快照多帶每位英雄的 `net: { speed, free }`（現在的移速、能不能自由移動）給預測用。
- 測試 `tests/net_core.test.mjs`（7 項，共用工具 `tests/net_harness.mjs`）：客端的機器人**只看觀看世界**出招。無延遲時鏡像＝房主、實體順序相同、房間幾何相同；延遲 80±30ms 兩人清房、輸入不堆積；
  延遲下只按一個 tick 的 Q 房主確實施放；掉包 10%＋不保序 → 偵測跳號、重新要完整狀態、網路恢復後收斂；換房間世代＋1、換新的觀看世界；同設定同種子結果相同。
- **量到的數字**（兩人、機器人、40 秒）：單程延遲 0／25／50／100／150ms 時，預測位置與房主「當下」位置的平均差 0.03／0.12／0.20／0.39／0.62 格（預測本來就走在房主前面；最大值出現在衝刺這類還沒預測的位移），
  雙向流量合計 27／31／39／53／67 KB/s（延遲越高，每包重複帶的未確認輸入越多）。
- 已知的簡化（列進 PLAN）：非位置欄位（生命、動作）用最新一份、位置與事件晚 3 tick，兩者有一點時間差；狀態與輸入都假設走可靠有序通道（不可靠通道＋基準確認是之後的最佳化）；衝刺／技能位移還沒預測（R6 第 3 層）。

## 多人 M3-①：狀態快照與差量（2026-12-01，分支 mp/framework）
照顧問建議，M3 的順序是「無頭先、瀏覽器最後」：①快照編碼 → ②房主／客端核心＋記憶體傳輸（可設延遲、抖動、掉包）→ ③瀏覽器。這一步是①。
- 新檔 `src/net/snapshot.js`：`captureState`（世界 → 純資料：丟掉函式／亂數／TypedArray；內容定義、它的 params、moves 換成 `{$c|$p|$m: id}` 參照；Infinity 換記號；實體用 id 當 key＋`order` 記繪製順序；
  房間只送會變的：區段狀態、進行中的區段、關著的房門格）、`diffState`（巢狀差異；陣列有變整個換；沒變＝undefined）、`applyDiff`、`reviveState`（客端把參照與記號換回真的物件）。
  用通用做法而不是逐欄位挑：上百種敵人／區域包的自訂欄位不會漏，新增內容不用改這裡。
- 測試 `tests/net_snapshot.test.mjs`（11 項）：8 份凍結腳本（含換配裝、重新整理、首領、特殊首領）＋雙英雄房間，每 2 tick 一份，一路套差異的結果每一份都等於房主的狀態；參照還原成同一個物件；純資料裡沒有函式。
  `tests/sp_trace.mjs` 多匯出 `replayScript(script, onTick)` 給這類測試借用凍結的腳本。
- **量到的數字**（單人腳本、30Hz）：平均 10–30 KB/s、單一差異最大約 5 KB、進房完整一份 5–37 KB、每份編碼 0.05–0.13 毫秒。流量最大的欄位是敵人的 `ai`（內部狀態）與 `action`、座標。夠用，先不做二進位或量化（延後清單）。
- 已知要在客端處理的事（顧問提醒，寫在這裡免得忘）：畫面比較 `until／hitTick` 與 `world.tick／enemyClock` → 客端要帶房主的時鐘；屍體要留到房主清掉為止；繪製順序跟 `world.entities` 的順序（重建英雄會把英雄移到最後）→ 已用 `order` 帶過去。

## 多人 M2：玩家狀態拆分（2026-12-01，分支 mp/framework）— 完成（規則簡化的部分列在 PLAN）
- **做法**：跟 M1 的焦點英雄同一個想法。新檔 `src/run/players.js`：`PLAYER_FIELDS`（每人一份的欄位）、`playerRun(run, i)`（玩家視角：讀寫每人欄位＝那位玩家的、其他＝共用的；單人＝run 自己）、
  `newCoopRun`（每位玩家各用 newRun 算起始狀態，物品 uid 錯開）、`spreadRoomEntry`（每人自己的進房快照）。**單人的 run 與存檔格式完全沒動。**
- **session.js**：`createSession({ coop: true })`。`s.run` 變成屬性（單人＝那一局；多人＝正在處理的玩家的視角）、`forPlayer(i, fn)`、`newCoopRun(opts)`、`step(命令陣列)`、
  `afterStepCoop`（每位玩家自己的 F／G → 共用流程 → 寫回其他人的英雄狀態、金幣夢塵平分）、`syncLoot` 每位玩家一份（`world.lootByPlayer`）、每位玩家自己的 `equipKey`。
  hero.js 多記 `hero.interactRequested／dismantleRequested`（多人看是誰按的）；combat.js `flags.heroDead`＝全員倒下；save.js `createSaveStore(storage, keys)`＋多人存檔 key。
  enemies/index.js：`updateEnemy` 自己設焦點（房間修飾器「夢魘幻影」直接叫它，三人測試抓到的）。
- **測試** `tests/coop_run.test.mjs`（7 項）：玩家視角的讀寫、uid 不重複、多人不碰單人存檔、兩位機器人打 3 間房（嚴格模式）、撿取算在按的人身上、三位玩家、同種子同命令結果一樣。
  實測（機器人）：2 人、3 人各連打 8 間房（含首領前廳），每人有自己的配裝與撿到的東西，`world.unfocusedReads`＝0。
- **四項影響**：單人基準＝不變（sp_baseline 29/29、replay 6/6）；多玩家歸屬＝互動／撿取／配裝提交算在按的人身上；同步＝還沒有；存檔＝單人不變，多人另存（還不能續玩）。
- 還沒照規格的地方（共用流程以第一位玩家的身分跑、經驗只給第一位、倒下、出口、金幣取整…）列在 docs/PLAN.md「M2 留下、M4／M5 要照規格補的」。
- `npm test`：857 通過、0 失敗。
- **下一步：M3 最小連線版本**（傳輸介面＋本機兩分頁 BroadcastChannel、房主權威包裝、狀態差量同步、客端觀看世界與平滑、移動預測）。

## 多人 M1：多英雄（2026-12-01，分支 mp/framework）— 完成
**做法**（跟顧問討論後定的）：模擬裡 `world.hero` 有 288 處、分散在 65 個檔案，其中敵人 AI 檔的每一行只有被基準跑到才算安全，所以**不逐處手改敵人檔**，改成「焦點英雄」：
- 新檔 `src/sim/heroes.js`：`world.heroes`（每位英雄，照座位）＋ `world.hero` 變成唯讀屬性＝「這段程式現在在處理的那位英雄」。規則寫在檔頭與 docs/ARCHITECTURE.md：
  更新英雄＝他自己；更新敵人＝牠的目標（`targetHero`）；計時器／範圍／投射物＝建立它的那一方（記 `focusEnemyId`／`focusHeroId`，執行時還原）；傷害結算＝出手的英雄或受傷的英雄；
  沒有焦點時單人＝唯一那位，多人＝測試丟錯（`world.strictHero`）、正式遊戲回傳第一位並累計 `world.unfocusedReads`。
- **明確改寫的核心**：world.js（`createWorld` 可收 `heroSetups`、`stepWorld` 可收命令陣列、每位英雄各自更新、敵人更新時設焦點、計時器與新實體記焦點、英雄之間不互推）、
  hero.js（`rebuildHero(world, setup, old)` 換掉座位上的物件）、combat.js（結算期間的焦點；擊殺效果算 `creditedHero`：出手的英雄或召喚物的擁有者）、
  projectiles／areas／statuses／mirage_skin（每個實體處理時對準焦點）、enemies/common.js 與 enemies/index.js（`distToHero／angleToHero／inRange`、出生面向、隱身判斷都問 `targetHero`）、
  ultimate_charge.js（召喚物擁有者用 id 查）、cutscene.js（推鏡保護每位英雄）、encounter.js（首領登場掛點以首領為主體呼叫）。
- **房間層級、還只照顧第一位英雄的系統**（11 個檔，`world.hero` → `primaryHero(world)`，檔頭有標記）：清單與要怎麼改寫在 docs/PLAN.md「M4 要改成每位英雄的地方」。
- **敵人選目標**：多人時最近的英雄、1–4 秒重新選敵（自己的亂數流 `world.targetRng`，不動房間亂數）、出招中不換、目標倒下立刻換。單人不記目標、不建亂數。規格其餘的仇恨規則列在 PLAN M4。
- **測試**：新檔 `tests/multi_harness.mjs`（用正常流程走到任一房間再建多英雄 world；機器人用 `withHero` 指定是哪一位）、`tests/multi_hero.test.mjs`（14 項：座位、各自命令、選目標、只打目標、擊殺算誰、受傷反應算誰、計時器焦點、重建英雄、鏡頭保護、重播一致、
  **嚴格模式掃 7 個區域的戰鬥房＋8 個區域首領＋5 個特殊首領＋四人房**——任何地方讀了「沒指定的英雄」就會失敗）。
- **四項影響**：單人基準＝完全不變（sp_baseline 29/29、replay 6/6，每改一組檔案就跑一次）；多玩家歸屬＝命中／擊殺／計時器／受傷反應算對人（上面的測試）；同步＝還沒有；存檔＝沒動。
- 基準補了 2 個情境（共 29）：`edit_midcombat`（戰鬥中換配裝→重建英雄）、`continue_midroom`（房間中途重新整理、清房後重新整理）。
- 瀏覽器（?mute=1）：開新局、進房、頁面內跑 600 tick 戰鬥，畫面正常、console 無錯。預覽分頁的續玩存檔被覆蓋。
- `npm test`：850 通過、0 失敗。
- 注意：音效工作樹（audio/overhaul）也有自己的 docs/AUDIO_REQUESTS.md，之後合併會是「兩邊都新增」的衝突，內容合在一起即可。
- **下一步：M2 玩家狀態拆分**（每位玩家的配裝、生命、金幣；session 的互動與編輯帶 playerId；單人存檔格式不變）。

## 多人 M0-③④：合作規格摘要、區段開戰欄位（2026-12-01，分支 mp/framework）→ M0 完成
- **docs/spec/COOP.md**：合作模式規格摘要（最高約束、身分、人數係數 F 與每個倍率、目標與歸屬、每種互動歸誰、過房提案與阻擋順序、倒地／遺魂／復活、斷線重連存檔、本作與規格不同的地方、68 個驗收場景的家族）。寫多人程式時先看這份，不夠再查規格包。
- **區段「全員到齊才開戰」**：規格 `Section_Monsters.activateCondition`（0 第一位進入、1 全員到齊）。轉換器 tools/import_spec_rooms.mjs 多輸出 `everyone: true`；重新產生後只有 5 間首領房多了這個欄位（room.0045 礦潮穴、0087 霜燧峰、0128 寂鐘原、0155 暮穗林、0183 靛痕庭；其餘位元組不變）。
  熔脊 0026、風桅 0058、樞光庭 0054 的首領區段在規格裡是「第一位進入」。特殊首領房 room.0001、room.0158 在規格也是全員到齊，但它們不在區域佈局檔裡（特殊首領房另外建）→ M4 接區段規則時一起處理。
  目前沒有程式讀這個欄位（單人不受影響）；M4 才用。
- 四項影響：單人基準＝不變（sp_baseline 27/27、replay 6/6）；多玩家歸屬＝無；同步＝無；存檔＝無。`npm test` 834 通過。
- **下一步：M1 多英雄**（`world.heroes[]`、敵人目標、每位玩家的命令）。

## 多人 M0-②：凍結更廣的單人逐 tick 基準（2026-12-01，分支 mp/framework）
目的：之後改 `world.hero` → 多英雄、玩家狀態拆分時，證明單人行為完全沒變（規格 CLAUDE_COOP_HANDOFF「先凍結單人行為基準」）。原本的回放基準只有 2 個案例、比每房摘要。
- **新檔**：`tests/sp_trace.mjs`（recordScenario 機器人錄腳本；traceScript 重播並把每個 tick 的「全部事件（照順序、含所有欄位）、房間裡每個亂數產生器的狀態、每個實體的位置／生命、英雄的生命／護盾／等級／狀態／每個技能的冷卻與充能、world.flags」滾進雜湊，每 300 tick 記一次方便定位）、
  `tests/sp_scenarios.mjs`（27 個情境）、`tests/sp_baseline.test.mjs`（比對；失敗會說「第幾間房、哪 300 個 tick 開始不同」）、`tools/freeze_sp_baseline.mjs`（凍結；已有的不覆蓋）、`tests/baseline/`（腳本 .json.gz＋摘要，共 480K）。
  harness.mjs 的 playFrames 多一個可選的 onTick 參數（其他測試不受影響）。
- **情境**（共約 19 萬 tick）：8 位可選角色各在不同區域、不同難度玩 4–5 間；靈薄獄第 3 層＋3 個惡清醒夢；混沌類清醒夢 6 個；惡性清醒夢；6 個詛咒；星座＋既視感；8 個區域首領（含靛痕庭夢魘、三誓斷界者）與 5 個特殊首領各打 45 秒（機器人無敵）。
  沒放：宿命沼（機器人不會選苦難之種）、教學、編輯面板操作（各有自己的測試）。
- **靈敏度檢查**：把 `angleToHero` 加 1e-12 → 27 個情境有 21 個失敗（其餘 6 個沒用到它）、原本的 replay 測試 6 個裡 3 個失敗；還原後全過。
- **過程中發現（既有行為，沒有改）**：機器人的命令會有「-0」，存成 JSON 變 0，而 `Math.atan2` 對兩者結果不同 → 「錄製當下那一局」跟「照檔案重播」可能差一點點。基準一律以檔案裡的腳本為準（recordScenario 回傳存檔後的樣子）。
  多人時命令經過網路（JSON）也會把 -0 變 0，房主是唯一權威所以沒問題，但寫測試時不要拿「本機直接跑」跟「經過編碼」的兩局互比。
- **規則**：這份基準凍結後不重生。`IGNORED_EVENT_FIELDS`（sp_trace.mjs）目前是空的；之後多人若要在事件加欄位（例如 playerId），只能把「封裝欄位」加進去並在這裡寫原因。
- `npm test`：834 通過、0 失敗（807＋27）。

## 多人 M0-①：刪除「見切」（2026-12-01，分支 mp/framework）
使用者指示：見切不在規格裡就刪掉（查過規格包 behavior/csharp、portable：只有選單慢動作與特效停格，沒有完美迴避）。
- 刪掉：`world.slowmo` 慢動作管線（world.js、roommods_more.js；本來就沒有任何地方會觸發）、`perfectDodge` 事件與 `hero.perfectThisDodge`（dodge_dash.js、heroes_more_b_util.js、heroes_more_b_extra.js）、`stats.perfectDodges`（world、run）、畫面特效與「見切」浮字（event_fx.js、fx_recipes.js）、結算「完美迴避」、locale 的 `fx.perfect`／`ui.results.perfect`／`reward.clean_read.*`、文件裡的說明。
- 留著：`hero.onEvade` 掛點（截刃步用它判定截擊成功）、`world.enemyClock`（打擊停頓時不走，很多敵人計時用它）、icons.js 的眼睛圖示（詛咒、伏擊在用）。
- 沒動：`src/audio/sfx.js` 的 perfectDodge 音效（音效工作的範圍）→ 寫進 docs/AUDIO_REQUESTS.md。
- **破例重生一次回放基準**（使用者同意，R2）。重生前用舊腳本驗證：兩個案例的房間順序、每房 hitTotal／rngState／ticks、結算都相同；關鍵事件只少了 perfectDodge；存檔雜湊因為少了 stats 欄位而不同。回放腳本（tests/cases）沒有變。`npm test` 807 通過、0 失敗。
- 舊存檔：`run.stats.perfectDodges` 多一個沒人讀的欄位，不影響讀檔。

## 多人合作：開工討論（2026-12-01；紀錄與計劃）
- 使用者要求先討論再實作。三輪逐題確認完（共 27 題），使用者 2026-12-01 說「開工」；授權在 `mp/framework` 分支每階段自行提交（不 push）。
- **決策全文**：docs/MULTIPLAYER_HANDOFF.md 第 6 節（6.2 第一輪、6.4 第二輪、6.3 現況調查、6.5 網路查證、6.6 第三輪）。**階段計劃與延後清單**：docs/PLAN.md「多人合作」章節（M0–M7）。
- 重點：GitHub Pages＋WebRTC、房主權威、客端是觀看端＋部分預測（移動／瞄準／起手動畫／閃避）、差量同步、規格 web_decision 全收、見切要刪（規格沒有）、單人結果不可變。
- **下一步（使用者確認共識後）**：開分支 `mp/framework` → M0（刪見切並破例重生一次基準 → 凍結更廣的單人基準 → docs/spec/COOP.md）。
- 開工基準：main e4ec88e，`npm test` 807 通過、0 失敗。

## 第十二輪（2026-12-01，主線）：按住分解、統一捲軸、兩份交接
- **按住 G 分解**：src/input/input.js 只在輸入層計時（按住 0.45 秒才送出原本的 dismantle 指令，中途放開取消；模擬、回放、機器人不變）。按住時：HUD 的 G 鍵外圈金色進度（#hud --hold）、物品上的金色進度圈（interact_marks.js drawHoldRing）、按住音效（音檔槽 dismantle_hold，沒檔用合成上升音）；分解成功：破碎音效（dismantle_break，沒檔用合成碎晶聲）。提示改「按住拆解」。
- **統一捲軸**：style.css 最後一段——全遊戲同一款像素金色捲軸（暗色軌道＋金色帶高光方形滑塊，滑過變亮；Firefox 用 scrollbar-color）；各面板只允許垂直捲動（拿掉跑出來的白色水平捲軸）。
- **聲音層掛點**（讓之後做音效的人不必改 main.js）：audio.handleEvents(events, world) 多傳房間；新增 audio.update({ view, session, world, paused }) 每幀掛點（目前空）。
- **AGENTS.md**（專案根目錄）：給 Codex 等代理的規範——黃金準則、通用規則、音效任務只能改 src/audio／assets/audio／音效測試與文件，需要別處配合寫 docs/AUDIO_REQUESTS.md。
- 兩份交接文件放在系統暫存資料夾：dreambound_handoff_audio_codex.md（音效重做）、dreambound_handoff_multiplayer.md（GitHub Pages＋WebRTC 多人）。

## 第十一輪回饋（2026-12-01，主線）
- **開新局確認框**跑版：一般 .btn 最小寬 260px，兩顆並排撐出對話框 → `.confirm-actions .btn` 改成均分、較小字。
- **拿不到的內容**（使用者：不用真的刪，讓它拿不到、選不到）：`src/content/unavailable.js`——截擊律、伊芮（角色＋專屬 Q/R/被動、普攻、迴避）、刻鋒砂、反芒環、返鋒珠、靜準針、終刻片、驚羽、淨潮盤、裂紋核、遠準釘、懸輝錨、寒漠鱗、鐵償片、紛爭果、金心砂（使用者寫「金心殺」，沒有這個名字，取最接近的金心砂）、純白羽。index.js 標 excludeFromPool＋unavailable、角色候選清單拿掉；大廳／選角／標題示範不出現伊芮；圖鑑照常看得到；舊存檔照常讀。
- **角色專屬記憶不進掉落池**（使用者確認；規格本來如此）：原本本作「假設」讓自己角色的 Q/R 專屬候選能從祭壇、商人掉 → 拿掉（run.js rollSkill、room_props.js rollSkillOf 只抽任何槽可裝的記憶）。本作沒有角色專屬精華（獨特精華只從首領掉）。測試 tests/availability.test.mjs。
- **冰拳架式**：重拳出擊——拳勁衝向落點、冰色衝擊環（大小＝打擊半徑）、白色重擊星芒、碎冰；畫面回饋 heavy（較大震動、波紋、冰色閃光，暴擊更重）。霜爆圓頂太白、拿掉。
- **大廳右欄**（既視感／靈薄獄／清醒夢）內容長時自己捲動（窄畫面時跟著整個大廳捲）。
- **靈薄獄**保留「第 N 層要剛好 N 個惡性清醒夢」（使用者：是）。
- 教學擴充（換記憶／精華、分解、升級之井、拖到地上）：完成，見下一節。

## 教學：配裝課程（2026-12-01，背景代理）
使用者：「教學還要教換記憶／精粹、分解等等機制」。玩家看到的字照遊戲現有用語寫「精華」。
- **流程**（`src/sim/tutorial.js`）：第一區打完 → `lesson1`（記憶課，第一道門關著）→ 開門 → 第二區兩波 → `lesson2`（精華課，兩道門關著）→ 開門 → 裂隙。課程完成由 run 層設 `tu.lessonDone`。
- **課程腳本** 新檔 `src/run/tutorial_lessons.js`（session.afterStep 只在 `run.tutorial` 呼叫）：每步一個提示（locale `tutorial.*`）＋檢查玩家真的做到（讀 run 配裝／手上／地上、session.log 的編輯操作），沒做到不前進：
  記憶課：記憶祭壇（F）→ 撿起進空槽 → 按那一槽施放（提示帶變數 `{slot}`＝實際按鍵）→ 編輯面板拖曳互換 → 槽滿撿起拿在手上 → 按技能鍵／點槽放進去（舊的掉地上）→ G 拆解地上的。
  精華課：精華祭壇 → 撿起（手上）→ 鑲進技能 → 再互換記憶（精華留在槽）→ 撿同種精華合併 → 編輯面板拆解 → 升級之井升級（夢塵不夠升級最便宜的一件時補到「價格＋10」）→ 拖到面板外丟地上（提示裡說明升級投入夢塵拆解退一半）。
  課程物品被拆掉／弄丟會再放一個（不會卡住）。物品：E 槽開局放疾掠（假設：讓槽會滿）、祭壇墨矢、手上凝霜扇、燼脈砂×2、滯環（都是常見、任何槽可裝、不在 unavailable 清單）。
- **小改動**：run.js `useShrine` 支援 `shrine.item`（固定掉落、不抽亂數；一般祭壇沒有這欄＝行為不變）；同一個節點用完的祭壇再出現新的一座時光柱會重新亮（draw_world.js：looping 播完才重生）；
  教學英雄保護改成每 tick 檢查重掛（換配裝 rebuildHero 會換新英雄，以前保護會掉）；HUD 的教學提示改成一直顯示在最上面、互動提示接在下面（以前靠近祭壇／物品時教學提示會消失）。
- **測試**：新檔 `tests/tutorial_lessons.test.mjs`（教學物品拿得到；記憶課、精華課每一步用 session 按鍵／edit 走完，含閒置不前進、弄丟再補、離井太遠不能升級、整個教學不寫存檔）；hunted_rooms 的教學流程測試改成跳過課程（設 lessonDone）。瀏覽器逐步驗過（真的 Ctrl 開面板、拖曳互換、拖到面板外、點升級）。
- `npm test`：800 過、7 失敗（replay 6、assets 1，同一個錯「現在不能選路（phase=room）」＝回放分岔）。原因是同時進行的掉落池改動（rollSkill 不再抽角色專屬 Q/R，上面一節）：在副本把本次的 useShrine 與 afterStep 掛點拿掉一樣失敗；本次的其他改動只在 run.tutorial／world.tutorial 時執行。基準沒有重生（交給那邊決定）。

## 靈薄獄（Limbo，深度 1–6）（2026-12-01，背景代理）
使用者：「實作靈薄獄；ui 入口放在既視感下面，選擇後會取代掉『難度』的選擇」。規格：GameMod_Limbo.cs、Se_LimboBossDecorator.cs、RoomMod_Limbo_Decorator.cs、LimboDepthState.cs、UI_Lobby_Limbo_*／UI_LimboDepthIcon／UI_InGame_(Result_)Difficulty、diffLimbo；摘要 **docs/spec/LIMBO.md**。
- **數值**：官方覆寫的 GameMod_Limbo 是 null → 用 assets 預製值（每層攻速移速 +2%（≤10%）、急速 +40、獵人 ×1.2、強度 +15%、護甲 +45、金幣花費 ×1.25、經驗 ×0.8、護盾 ×0.65、幻膚 +10%、元素持續 ×1.4、首領攻速移速 +20%、首領打人給迷惘 30／90），不是 C# 預設。資料 `src/content/limbo.js`。
- **難度 diffLimbo**：`src/run/difficulty.js DIFFICULTIES.limbo`（＝夢魘，只有首領／小頭目護甲 45）；每張按難度查的表都補了 limbo（LOOP_FACTORS、NODE_MULTIPLIER、幻膚 defaultOn（開）、熔燈獸 COMPANION_LOOP、三誓斷界者 difficultyStardust）。不在大廳的難度清單裡。
- **一局層** `src/run/limbo.js`：newRun opts.limbo（limboRunOptions：難度換 limbo、不帶既視感、只留惡清醒夢、**惡清醒夢數量 ≠ 深度就丟錯誤**＝規格開局條件）；run.limbo＝{ depth }（沒選不寫）；
  金幣花費 ×1.25（商人價格 run.js、指引祭壇 star_effects.js guidanceCost、末日之口／昇華 room_props.js editShrineCost）；獵人擴散（mapgen.js arriveAt 新參數 spreadMultiplier）；房間設定 roomSetup().limbo；結算 result.limboDepth；
  紀錄 recordLimbo → `profile.heroes[id].limboDepth`（只在勝利且更深時更新；mastery.js recordResult 回傳 limbo、歷史紀錄多存 limbo）。session 開局紀錄多 limbo 欄位（有選才有）。
- **房內** `src/sim/limbo.js`（world.limbo，沒選＝null、每個掛點第一行返回）：createEnemy（攻速、移速、急速、強度、護甲、首領裝飾標記 e.limboBoss）、applyRunEffects（護盾 ×0.65）、combat.js（深度 6 迷惘，燃燒除外）、progression.js（經驗）、statuses.js applyElement（元素持續）、initLimbo（幻膚機率）。
- **介面**：大廳小卡 `src/ui/limbo_card.js`（不進入／1–6 按鈕、已通過＝金色、這位角色的最深通過、所選深度的懲罰清單、「需要啟用剛好 N 個惡清醒夢（x/N）」）；選了深度：選角面板的難度欄換成「靈薄獄・第 N 層」（screen_select.js repaintDifficulty）、
  既視感按鈕停用並清掉、清醒夢視窗非惡的變灰不能點、數量不合「出發」停用。徽章列（HUD／地圖／暫停）第一個是靈薄獄（滑過看懲罰）；地圖標題的難度字改成深度；結算畫面顯示深度與紀錄（新紀錄金色）。
- 順手修：HUD 指引祭壇的提示改顯示實際扣的價格（guidanceCost：星座折扣＋靈薄獄；以前顯示原價）。召喚物用「母體 AD」當倍率時不再乘強度比值（母體已含），急速只加 +40。
- **畫面** `src/render/limbo_fx.js`：首領與小頭目腳下暗紅旋轉環＋餘燼（Se_LimboBossDecorator）；首領房以外的房間外圍放暗紅結晶、不畫螢火蟲（RoomMod_Limbo_Decorator，depthOverride 6＝每層同一套）。
- **沒做**（本作沒有的系統）：星塵、成就、外觀商店條件、名牌、多人、任務（Quest_Limbo）、LimboObject 場景開關、分難度勝場統計；解鎖條件（使用者：全部解鎖）。**假設**見 docs/spec/LIMBO.md（幻膚預設開、AD/AP 與急速換算、移速、金幣花費點、裝飾密度）。
- **測試** `tests/limbo.test.mjs`（12 項：數值、難度表、開局規則、價格與獵人、怪物加成每層（含召喚物不重複乘強度）、護盾與經驗、元素與幻膚、深度 6 迷惘（直接打＋實際首領戰的範圍／投射物）、紀錄、介面與續玩、深度 5 機器人兩次一致且比夢魘難）。`npm test` **802 通過、0 失敗**，**沒有重生 goldens**（沒選靈薄獄時重播完全相同）。
- 瀏覽器（?mute=1，自開分頁）看過：大廳選第 3 層 → 難度欄換掉、既視感停用、出發停用＋紅字 → 視窗裡勾 3 個惡夢（善／混沌變灰）→ 出發 → 地圖標題「靈薄獄・第 3 層」＋徽章 → 房內外圍結晶、HUD 徽章、首領紅環 → 倒下結算顯示深度與「還沒有通過」；console 無錯。預覽分頁的續玩存檔被覆蓋。

## 詛咒補齊（22 種）＋清醒夢（15 種）（2026-11-30 深夜，背景代理）
使用者：「先補齊所有缺少的詛咒，再實作完整的 15 種清醒夢」。規格：Se_Curse_*.cs、CurseStatusEffect.cs、Shrine_Hatred.cs、LucidDream_*.cs、Se_FishScales、Se_HarmlessWhispers*、Shrine_MarshOfDestiny_SeedOfTorment；數值＝official_parameter_overrides（Curses/*、LucidDreams/*）＞assets＞C#。
- **詛咒**（資料 `src/content/batches/curses.js`，舊的 CURSES 從 roommods_more.js 搬來、那邊改轉出；房內 `src/sim/curses.js`；詛咒池 `src/run/curse_pool.js`）。新增 14 種（本作命名）：
  痛滯 AmplifiedPain（受傷→攻速 −50%，2/4/8 秒，重設計時）、心錨 AnchorOfMind（1.25 秒後落錨，SmoothDamp 1.4 跟隨；>5.7 格→純傷害＝目前生命 12/18/24%（無視無敵）＋緩速）、
  無知之福 BlissOfIgnorance（HUD 生命顯示「? / ?」）、暗慾 DarkUrge（多人限定，單人權重 0）、誘夢病 DreamAfflictionInductive（戰鬥中每 4–7/3–6/2–4 秒在預測位置光擊：半徑 3、1.25 秒、最大生命 15/25/35% 光傷害）、
  僵夢病 DreamAfflictionParalytic（只有極；無法迴避）、帶電 Electrified（受傷暈 0.5/1/1.5，冷卻 1.75）、永劫 EternalLoop（永久迷惘 90 層）、淡憶 FaintMemory（每 8 秒封一個 Q/W/E/R 3/5/7 秒，不連續同一個；封住的槽也不能編輯）、
  間歇爆裂 IntermittentExplosion（多人限定）、失我 LossOfIdentity（只有極；建英雄時不裝被動，解除後裝回；run 配裝不動）、靜夜 SilentNight（用了 Q/W/E/R → 全部封 1/2/3 秒）、
  軟膚 SoftSkin（重／極；敵方傷害無視護甲與護盾；只在護甲 >20 或帶護盾類記憶／精華時抽得到）、夢遊 Somnambulism（戰鬥中每 8/5.5/3×Random(0.7,1.3) 秒自動朝隨機點施放一個能用的 Q/W/E/R／迴避）。
  - 詛咒池（`pickCurse`）：照規格 availableStrengths（1/2/4 旗標）、chanceWeight（暗慾 2、軟膚 1.5、永劫與僵夢病 0.5）、IsViable；**假設**：身上已有的不再抽（舊做法保留；規格允許重複）。來源：憎恨祭壇（不變，只換抽法）、宿命沼（新）；惶惶照舊由引路針給。
  - 解除：走過的房間數只算**第一次**去的房間（規格 !isRevisit；以前回訪也算）；擊殺數在首領房多算 9（規格首領＝10 次）。新類型 `travelZone`（進下一區解除）、`transient`（下一個房間就消失）。
  - 封鎖：`world.slotLocks[槽]`（hero.js tryUse／揮刀接技能／迴避取消都檢查；session.edit 用 `editLocked`）。HUD 封住的槽變暗。永劫的迷惘 HUD 顯示「∞」。
  - 計時狀態在 `world.curseState`、亂數 `world.curseRng`（房間種子衍生，沒有詛咒時不建）。
  - 解除來源補上**淨域**（記憶 skill.mass_cleanse，規格 Ai_E_MassCleanse 會銷毀所有 CurseStatusEffect）：施放時英雄在範圍內 → `world.flags.cleanseCurses` → run_events.js 清空 run.curses 並提示。規格 Primus_Ending／北辰首領戰也會清詛咒，但都在結局或專屬流程（本作結局後就結算），沒做。
  - 假設：淡憶的第一次封鎖在進房時就發生（規格的協程從詛咒建立起每 8 秒，跨房不中斷；本作每個房間重新計時）。
  - 假設：夢遊一律瞄準射程內隨機點（本作技能讀英雄瞄準點，不分規格的錐形／點／目標施放）；心錨的「100% 衰減緩速」以平均 50%、2.5 秒近似；誘夢病傷害型別用魔法（規格 Default）。
- **清醒夢**（資料 `src/content/batches/lucid_dreams.js`；房內 `src/sim/lucid_dreams.js`＝world.lucidFx；一局層 `src/run/lucid_run.js`＝run.lucidDreams／run.lucidState）。名稱全部本作命名：
  善：淡星湯 BlandStarSoup（怪物傷害不帶元素，在逆印之後）、一路順風 BonVoyage（hunter.disabled：獵人不出現）、虛命繩 FalseLifeline（第一次清房 0.4 秒後回復已損失生命 25%；多人倒地部分沒做）、溫甲犰狳 KindArmadillo（幻膚一律換堅殼，護盾不變、生命上限不降）。
  惡：魚鱗 FishScales（被怪物打傷→最大生命 −傷害×0.3（首領／小頭目 0.4；近戰 ×0.7）；護盾總量 ≤ 最大生命；指引祭壇恢復 20%（祝福 60%）×(累積＋最大生命)；進下一區歸零；跨房存 run.lucidState.fishScales、run.js heroMaxHp 同步扣）、
  深創 GrievousWounds（治療／護盾 ×0.5）、狂命 MadLife（所有 predictionStrength＝0.8+0.2×亂數；獵人增益的 AI 覆寫優先）、宿命沼 MarshOfDestiny（見下）、繁殖過盛 Overpopulation（每波人口與同時在場上限 ×1.5）、
  慎水母 PrudentJellyfish（覆寫 0.5/0.5/0.5：急速與等級冷卻縮減下限 50%（Lerp 夾住）、cutCooldown 的量 ×0.5，比例減冷卻與終極充能不受影響；敵人的急速倍率也有下限）。
  混沌：擁抱凡軀 EmbraceMortality（**確認規格**：任何實體打「別的」實體 ApplyAmplification(1)＝傷害 ×2，英雄怪物都一樣；打自己與沒有來源的環境傷害不變）、
  無害低語 HarmlessWhispers（出生完、會動的首領／小頭目：拿掉不可阻擋、生命 +15%、AD/AP +10%、韌性 50（控場時間 ÷1.5、緩速強度 ×0.5，statuses.js）；每 0.75 秒被控場 +1 怒氣，>6 → 生命 >35% 時 1.35 秒後扣 14% 生命換等量堅殼護盾）、
  閃夢瓶 SparklingDreamFlask（回復球改給 特殊夢塵×Random(0.9,1.1)×0.4、指引祭壇改給 ×1.2 的夢塵，不回血）、
  至暗衝動 TheDarkestUrge（怪物的範圍攻擊／投射物也打其他怪物（world.js victimsOf）；非首領怪物擊殺怪物→繼承對方加成＋135% 基礎生命、AD/AP +25%、攻速／移速 +10%、急速 +15、回滿）、
  狂野 WILD（非首領／小頭目的怪物都帶獵人增益＋獵人屬性（依獵殺等級），照樣掉金幣經驗；新地圖 skippedTurns 歸零、獵人立刻起步；每區獵殺等級本來就歸零）。
  - **宿命沼的苦難之種**：每區「第一個走進的房間」（**假設**：規格放在起點房，本作開局在地圖上沒有起點房；樞光庭不放）放 3 顆選項珠（source "marsh"，戰鬥房清房後才能選；選前出口鎖住 `flags.exitLocked`）。
    選項照 PopulateChoices：強或極強／中／弱，隨機一個本區限定（×2）；懲罰權重（護甲、生命 0.55，其他 1；幻膚滿了不出幻膚類；已開每房詛咒不再出）、
    護甲／生命懲罰＝(clamp(5÷擊殺時間, 1.4, 21)−1)×100×[0.25,0.5,1,1.25]（護甲 ×0.8，取 5 的倍數；擊殺時間＝最近 200 隻非首領非弱小怪的存活秒數，去頭尾 20% 平均×0.5＋中位數×0.5，存 run.lucidState.marsh.kills）；
    攻速／移速 +10/15/25/30%、幻膚 +5/10/15/20%（任意＝加到房間幻膚機率，只在幻膚開著時有用；指定幻膚＝出生後另外擲，本區表先、永久表後）、本區每房隨機詛咒、本區詛咒（強＝重、極強＝極，進下一區解除）。
    獎勵：混沌祭壇／記憶／精華（稀有度依強度）、金幣與夢塵（特殊金幣量 ×[0.3,0.75,1,1.2]±10%，夢塵也用金幣量＝規格原樣）、白金幣 1–4。
    **沒做**：首領的小頭目特技懲罰（本作沒有規格的 MiniBossEffect 系統，權重 0）；Evil 清醒夢的首領星塵 +3（本作沒有星塵）。幻膚關著時「幻膚機率 +N%」選項權重 0（假設，避免無效選項）。
  - 掛點全部「沒選就返回、不碰亂數」：world.js（initLucid、tickCurses、tickLucid、victimsOf）、combat.js（增傷、無元素、軟膚、護盾上限、擊殺）、enemies/common.js（生成、cdTicks 下限）、
    skill_common.js（冷卻下限、減冷卻）、statuses.js（韌性、cripple）、hero.js（封鎖、cripple 攻速）、progression.js（回復球）、mirage_skin.js（溫甲犰狳、customAmount）、5 個 predictionStrength、encounter.js populationCap、
    run.js（newRun opts.lucidDreams、heroSetupOf、heroMaxHp、enterNode、roomSetup、advanceZone）、session.js（新局紀錄、syncPersist 寫回、指引祭壇、編輯鎖）、room_props.js（pickChoice marsh、addCurse）。
  - 其他區域的相容性（腳本檢查，沒放進測試）：至暗衝動＋全部 60 多種敵人各跑 25 秒（旁邊站兩隻怪）沒有例外、怪物確實互傷；無害低語＋14 隻首領每 0.75 秒暈一次跑 15 秒後打死，結束情形（倒下／轉階段沒死）與沒選時相同；失我＋夢遊＋淡憶＋靜夜下 9 位角色都能清房。
    狂野＋伏擊：伏擊召來的獵手生成時已帶狂野的獵人增益，不再加第二次（假設；規格會不會重複不確定）。至暗衝動下怪物殺怪物不觸發英雄的擊殺效果。
- **介面**：大廳右欄「清醒夢」小卡（既視感下面，中間留了 `TODO(靈薄獄 Limbo)` 位置）＋勾選視窗（`src/ui/lucid_window.js`：善／惡／混沌三組、點一下切換、全部取消、右邊說明）；開局把 `lucidDreams` 交給 newRun（沒選不帶欄位）。
  徽章 `src/ui/run_badges.js`：HUD 左上（取代以前接在波次文字後面的詛咒字串）、地圖標題列、暫停選單；滑過看名稱、類型、說明、解除條件。苦難之種的選項珠提示「懲罰 → 獎勵」（清房前也看得到）。心錨的錨與錨鍊、curse.*／lucid.* 特效在 `src/render/curse_fx.js`（配方 fx_recipes.js EVENT_FX）。
  瀏覽器（?mute=1，自開分頁）看過：大廳勾 3 個 → 地圖標題列 3 個圖示 → 房內徽章、淡憶封住的槽、無知之福「? / ?」、苦難之種 3 顆珠與提示、暫停選單徽章；console 無錯。預覽分頁的續玩存檔被覆蓋。
- **測試**：新增 `tests/curses.test.mjs`（17 項：淨域解除、22 種對照規格池與覆寫值、詛咒池強度／權重／可行性、每個新詛咒的效果、第一批照舊、回訪不算房間數）、`tests/lucid_dreams.test.mjs`（22 項：資料與類型、開局欄位與存讀檔、15 種各自的效果、宿命沼流程與數值公式、宿命沼的詛咒懲罰與 session 獎勵（混沌／記憶）、幻膚關著時的指定幻膚、全部勾選機器人跑兩次完全一致）。
  `npm test`：783 通過、7 失敗＝replay 6 項＋assets 重播 1 項，**開工前就失敗**（基準過期，另一工作階段的 S18／獵人改動）；**沒有重生 goldens**。沒選清醒夢時：3 個種子（16／7／33）機器人跑 8 房的摘要雜湊改前改後完全相同。
  會讓舊重播不同的只有：憎恨祭壇抽詛咒（新池、強度與可行性）、詛咒走過房間數不算回訪、首領房擊殺數 +9——這些只在重播裡有詛咒時才有差。

## 第十輪回饋（2026-11-30 深夜，主線）
- **S18 人口曲線（使用者：規格從 50% 開始，我們從 70%）**：`src/run/encounters.js turnPopulation`＝Clamp(0.7+0.08×(本區第幾次房間旅行−1), 0, 1)，乘在每波預算上（run.js roomSetup 傳 turnIndex＝本區旅行次數）；同時在場人口上限 `src/sim/encounter.js populationCap`＝全域 4.5（原版房間的區段 3.75）×Clamp(1+0.03×區域索引, 1, 1.15)×難度 maxPopulation，嚴格小於才生成下一隻（小頭目不受限）。flow「首領勝利」改用簡單難度（驗證流程，不是勝率；S18 改了房間內容後種子 16 的機器人在普通難度會輸）。
- **結算畫面**：多一個「回主畫面」按鈕（再入夢境＝大廳）。
- **標題閒置**：`src/ui/title_idle.js`——10 秒沒操作，介面化灰（灰燼粒子從標題與按鈕飄起、元素褪灰淡出），底下脈動「按任意鍵開始」；按任何鍵／點滑鼠介面浮回（這一下不觸發按鈕；滑鼠移動只延後計時）。
- **高難度首領多出來的招式**：不是本作自創——全部是規格的首領第二招式池（abilityPools[1]／BOSS_POOL_RULES，高難變體區域；困難每週目 1 區、夢魘 2 區），各首領檔案都有出處註解。不改。
- **讀取畫面**（使用者：開遊戲先把該載入、該下載的弄好，要有進度條、風格符合遊戲）：畫面寫在 index.html（#loading，程式下載中就看得到；暗色暖光底、金色徽線、夢縛標題、金色進度條＋火花、飄起的像素餘燼、輪播小提示），`src/ui/loading_screen.js runLoading` 依權重合計：①所有 pixelfx 模組（renderer.preloadAllFx＝配方表＋素材清單＋直接用名稱的特效）②音檔（`src/audio/prefetch.js`：sounds.json／music.json 列到的檔案先下載成位元組，sfx.js／music.js 改用 cachedFetch，第一次點擊後直接解碼）③字型 ④先畫幾幀標題示範戰鬥暖快取；完成後淡出、主迴圈才開始。
- 背景代理：詛咒補齊＋15 種清醒夢（進行中）；之後是靈薄獄（Limbo）。

## 審查 B1／O1、S8、S9、S10、M5、M6（首領前廳＋教學房）（2026-11-30 深夜，背景代理）
- **S8 小頭目抵達擲骰**：`src/run/mapgen.js arriveAt` 改呼叫原樣移植的 `applyArrivalMiniboss`（room_assignment.js）：有主要修飾器（含 Hunted）的房只累計不擲；被佔領的房照規格累計（以前跳過不計）。
- **S9／S10 獵人**：地圖存規格原始座標 `map.points`（舊存檔沒有就退回正規化座標），傳給 advanceHunter；抵達順序照 ZoneManager 1340–1450：抽房 → 小頭目 → 獵人推進（currentIndex 仍是出發節點）→ 更新修飾器 → currentIndex＝目的地 → 已佔領就獵殺等級 +1。
- **M5 被獵人佔領的房間**（規格 HUNTER_PROGRESSION.md、RoomMod_Hunted、Se_HunterBuff、RoomMonsters.WelcomingSpawnRoutine、RoomMod_MerchantBackpack；數值＝assets＋官方覆寫，`src/content/hunted.js`）：
  - 修飾器（`updateModifiersByHunterStatus`，逐字照規格）：佔領（含非目的地的 AboutToBeTaken）→ 從末端拿掉一個主要修飾器（含抵達加的小頭目）、加 `roommod.hunted`；商人 → 加 `merchant_backpack`、`no_merchant`；狀態回到 None／AboutToBeTaken 拿掉 Hunted。三個新修飾器紀錄（chance −1／0，不會隨機放）。
  - 房內（`src/run/hunted_room.js`、`src/sim/hunted.js`）：波次人口 ×Clamp(1+0.075x,1,2)；每隻波次怪 Clamp01(0.2+0.125x) 機率帶獵人增益（移速 +10%、攻速 +15%、急速 +40；生命 +(0.2+0.035x)、攻擊／能力強度 +(0.2+0.06x)、體型 ×Clamp(1+0.065x,1,1.35)、Clamp(0.1(x−1),0,0.6) 機率 AI 預判覆寫；不掉金幣經驗＝PickupManager.HandleDeathDrop）；幻象機率沿用 mirage_skins.js。
  - 迎接波：已佔領節點每次進房（含回訪）延遲 0.5–1 秒（第一次再 +1.25），一般刷怪規則、人口 × 面積曲線（welcomingSpawnPopMultiplierByArea，面積＝可走格面積）× Hunted 倍率；迎接中出口鎖住（`flags.exitLocked`），迎接怪不擋區段清除。回訪清過的房間只有迎接波（取代以前「整房重刷＋10%×等級」）。
  - 商人撤離：不開店、商人不見，原地留下背包（清房後 F：40% 記憶、否則精華）。伏擊的獵手改用同一份 applyHunterBuff（多了體型、預判、急速、不掉錢；移速改乘法）。
  - 畫面：`src/render/hunter_fx.js` 紅色外框＋腳下紅環＋頭上紅三角，體型 `renderScale`；迎接開始／結束橫幅；地圖說明 `ui.map.huntedDesc` 改寫成真實行為；地圖修飾器清單不重複列 Hunted。
  - **假設／沒做**：規格的波次獵人照字面拿不到生命／攻擊／體型加成（onAfterSpawn 早於擲 HunterBuff，規格標「待驗收」），本作照指示給（`HUNTED.statBonusOnWaveHunters`，改 false＝字面）；AI 預判覆寫只對有用 `predictionStrength` 的 AI 有效（森林五種沒有預判）；獵人砲擊（Artillery）與暗影步（ShadowWalk）規格標待契約化，沒做；回訪的迎接怪沒有幻膚。
- **B1／O1 道具擺位**：新檔 `src/sim/prop_spots.js`：原版房間從戰鬥區段（離牆 ≥3 格）的可走格挑，離出口與入口 ≥4.5、祭壇 ≥3.5、彼此 ≥2.5；40 次都不合格取最不違規的。用在修飾器道具（run.js placeRoomProps 的 spot）、礦石（room_stones.js，出口距離從 3.5 提到 4.5）、伏擊召喚陣（末區段候選點）與夢魘之石（末區段、出口附近但 ≥4.5）。舊矩形房照舊比例。
  **出口 F 優先**（session.js nearbyTarget）：站在出口 1.8 格內、離出口比離道具／商人／裂隙近 → F＝離開，HUD 顯示「離開」。假設：地上物品與還沒用的獎勵祭壇照舊優先（原版首領房的首領之魂、掉落物與出口都在場地中心，誤按會直接離開這一區）；G 拆解不看出口。
- **M6 首領前廳與教學房**（docs/ROOM_LAYOUTS.md「首領前廳與教學房」）：轉換器 `--extra` 只寫新的 `room_layouts/extra.js`（7 間前廳＋教學房；各區域檔逐位元組不變）。
  - 前廳流程 `src/run/boss_antechamber.js`：進首領節點 → 前廳（沒怪、出口開著）→ 走進觸發圈 → 記 `roomEntry.anteDone`、存檔 → 首領房；續玩直接首領房。測試控制台 `boss` 直接進首領房（略過前廳）。
  - **教學入口：`session.startTutorial({ heroId?, seed? })`**（預設燧痕＝規格 Lacerta）：建教學專用 run（`run.tutorial`，存檔包一層永不寫入、不動原本的續玩存檔）、房間 room.spec_0147；腳本 `src/sim/tutorial.js`：甦醒（F，雕像回滿）→ 第一區關門刷 2 苔囊 → 第二區關兩道門刷磐鉗＋2 苔囊 → 再 2 磐鉗 → 開門 → 走進裂隙區段開裂隙 → F 離開＝`view "title"`、`tutorialDone true`。英雄保護（半血以下減傷、致命鎖 1）。提示文字 locale `tutorial.*`，HUD 在沒有其他提示時顯示 `world.tutorial.prompt`。假設：甦醒時沒有鎖移動、補血一次補滿；第二、三段教學（技能與精華、獵人）沒做。
- **測試**：新檔 `tests/hunted_rooms.test.mjs`（10 項：S9／S10 逐步對照規格順序＋原始座標、S8、修飾器替換、迎接波與出口鎖、獵人增益數值、商人背包、134 間戰鬥房道具距離、出口 F 優先、前廳（機器人走得到、續玩）、教學整段）；boss_heal 的整局測試改成先走過前廳。
  **goldens 已重生**：原因＝前廳（每個首領節點多一個 world）、獵人順序與座標（S9／S10 改變佔領的節點）、Hunted 改成拿掉一個主要修飾器＋迎接波、道具擺位與礦石位置。重生後 `npm test` 748 通過、0 失敗。

## 終極技充能、迎刃殘留特效、B3 施放完成順序、S11 雙衡劍半圓（2026-11-30 深夜，背景代理）
- **終極技充能**（使用者：「把終極技充能的機制做進去，並且所有終極技充能所需的降到一半」；**改掉了以前「終極技能維持時間冷卻」的決定**）。
  規格（`behavior/csharp/SkillTrigger.cs`）：終極技（SkillType.Ultimate）主配置 `ShouldTickCooldown` 回 false＝不隨時間冷卻；`ChargeUltimate(x)` 扣未縮放冷卻 x 單位
  （x ÷ sbCooldownMultiplier ÷ 能力急速倍率；`*100/cd` 與 `*cd/100` 互相抵消）；需求＝`configs[0].cooldownTime`；四個來源 `EntityEventOnAttackHit`（只有普攻 DoBasicAttackHit，0.2125×強度）、
  `ActorEventOnDealDamage`（對怪物 0.2125／元素狀態 0.0425 ＋傷害÷最大生命×類型係數）、`ActorEventOnKill`（次級／一般／小頭目／首領 0.1275／0.6375／12.75／42.5）、
  `EntityEventOnTakeDamage`（0.2125／0.0425 ＋25.5×傷害÷不含加成最大生命）；常數已含 Ult_GlobalChargeMultiplier 0.85。等級急速 0（GameManager.GetGainedSkillHastePerSkillLevel）；
  鎖冷卻（實例存續）時不充能；減冷卻 `ApplyCooldownReduction` 對終極技 ÷(100/需求)＝「減 N 秒」充 N%，`ByRatio`＝需求×比例。星座 Se_Star_D_UltimateChargeSpeed＝所有終極技 SkillBonus 1/(1+v)。
  - 新檔 `src/sim/ultimate_charge.js`；`skill.ultimate`（hero.js makeSkill；星座 `skillType` 可改：日常意志、常備架式→一般；拳意終章→終極）；`startCooldown`／`cutCooldown*`／`tickCharges` 對終極技改走充能；
    三個 `lockCooldown`、迴響圈、蛇紋祝禱的「+= 存續時間」改成 `ultLockUntil`（不充能）；外部把冷卻設成現在（nocd、預覽、星座重置）＝充滿；反過來已充滿卻被寫回「充能中」（首領鎖槽解鎖還原舊值）＝維持可施放。混沌精華（elDiscord）的暫代記憶不沿用原記憶的終極旗標。`monsterType` 從 progression.js 共用。combat.js 在每段傷害與擊殺呼叫充能。
  - **需求減半（使用者調整，資料標註）**：凜決 35、斷潮架式 50、歸炬 75、均衡裁光／彼方領域／湮滅戰吼／裁罪斷台／迴響圈 50、蛇紋祝禱 40、護爐境 60、崩星幕 40；已刪的劫火隕星、萬年封凍也改 50；拳意終章 100→50。
  - 跨房保存：`skill.state.ultLeft` 加進 `params.persistKeys`（session.syncPersist 原有機制寫 run.itemState，依 uid）；新局／新撿到的終極技是充滿的（規格 startCharges −1）。
  - 介面：HUD 終極技由下往上填金色＋已充百分比（style.css `.ult-charging`）；說明卡「戰鬥充能 N」、說明文字自動加一行「不隨時間冷卻，靠戰鬥充能…」（describe.js `isUltimateDef`、locale `ui.ultCharge`／`ui.ultChargeDesc`），各終極技說明拿掉「冷卻 N 秒」；
    天穹之星說明改「所有終極技能的充能速度」（以前只加 R 槽急速）。開隙鏡、回光槽對終極技改用需求×比例。解縛翼、雨芭的終極判斷改看 `skill.ultimate`。
  - 假設：本作普攻強度一律 1；召喚物（ownerId）的傷害／擊殺算英雄的；只有燃燒跳傷算「元素狀態」。沒做：戰意不止（Husk）的「每次命中終極充能 0.5%」仍是舊的固定延長。
- **迎刃原地殘留**：施放時 event_fx 另外在施放位置播 `cast.riposte`（impacts/shield-block，不跟隨）→ 刪掉（配方一起刪）；只留跟著英雄的 guard-arc。格擋閃光 `block` 改成跟著格擋者（迎刃事件多帶 `entityId`；敵人也會發 block：寒峰敵人帶 entityId＝跟著敵人，寂鐘原首領沒帶＝照事件位置）、反擊 `parry`（只有迎刃發）跟著英雄。瀏覽器看過：施放後移動 4 格，原地沒有東西；格擋反擊的閃光跟著英雄。
- **B3（施放完成在傷害之前）**：規格 `AbilityTrigger.OnCastComplete` → `OnCastCompleteBeforePrepare` 在建立實例的當下（channel 結束），迴響鉚（Gem_C_Responsibility）就是在那時開始收這個實例的傷害。
  用新測試逐一施放所有主動記憶，找出 **23 個「先命中才 castComplete」**：躍刺、斷風進、裂冰踏、雙衡劍、震壁拳、疾掠、燼口砲、交鋒（衝刺與旋轉）、裂顎撕咬、引燃烈性、電光步舞、換影、靜電逸散、裂界巨震、燼閃、裁罪斷台、灼步突進、沉默割喉、冥衝、蝕心重擊、寒潮俯衝、暖裂、封爐律。
  全部改成在實例建立時（channel 0 → use()；有 channel → 讀條結束那一刻；灼步突進 schedule 在 channel 0.125 秒）呼叫，傷害照舊。順序改變的副作用：這些記憶的「施放後」精華效果（增益、元素轉換…）現在會套到這一次的傷害（＝規格）。
- **S11 雙衡劍**：arcDeg 120 → 180（規格 11 點輪廓＝半徑 5 的半圓，原點在施放者）。特效從側視的 double-slash 改成新自製模組 `custom/arc-sweep`（俯視扇形掃斬，半徑與角度照判定、物理暖白／魔法冷青）；模擬在 strike 事件帶 `halfArc`。瀏覽器看過半圓蓋住判定範圍。
- **測試**：新增 `tests/ultimate_charge.test.mjs`（8 項：資料減半、11 個終極技 200 秒不回、來源數值、急速與天穹之星、鎖住不充能、N 秒＝N%、跨房、星座改類型、說明）、`tests/cast_complete_order.test.mjs`（所有主動記憶命中不早於施放完成；23 個修過的記憶鑲迴響鉚都會追擊；把舊 common_skills.js 換回去會抓到 4 個）；
  ultimate_charge 另有實際流程（戰鬥中換槽、清房走出去、存檔續玩都保留 ultLeft）、首領鎖槽不卡住、拳意終章放完進充能／日常意志是 14 秒時間冷卻；required_a 加 S11（側面 75° 打得到、後方 125° 打不到、特效事件帶 halfArc）；required_c／d／f 的終極冷卻斷言改成充能。
  **goldens 已重生**：原因＝終極技不再隨時間回復（機器人放完 R 之後要靠戰鬥充能）、需求減半、23 個記憶的施放完成提早（迴響鉚等觸發時機）、雙衡劍範圍變大、跨房存 ultLeft（存檔雜湊）。重生前只剩回放類失敗；只關掉充能（保留減半資料）時回放仍不同，所以改動確實來自本次。其他工作階段同時在改檔，沒有完全隔離驗證。`npm test` 750 通過、0 失敗（含其他工作階段的新測試）。
- 其他行為差異：天穹之星不再加快非終極的 R 槽記憶（例：迎刃）；`cutCooldownRatio`（剩餘×比例）對終極技是「剩餘充能×比例」（挨揍有理＋拳意終章時；規格 ByRatio 是需求×比例，沒改）；靜電逸散、冥衝的施放完成在按下時、開始冷卻仍在放出時。
- 預覽分頁（localhost:5174）開了一局新遊戲測 HUD，該分頁的續玩存檔被覆蓋。

## 規格經濟與難度（GAME_AUDIT S2 S3 S5 S6 S7 S15 S17 B4 B5 B6 B7 M3；2026-11-30 深夜，背景代理）
- **S2**：拆解夢塵倍率補角色專屬 1.25、被動 2、獨特 2；物品價值補角色專屬 160、獨特 225（精華 120／200），照規格 GSS-Default 對常見的比例（S1 的完整價值公式不在這次）。稀有度用 `room_props.js rarityOf`（改成 export；資料沒寫稀有度、slot≠any＝character）。
- **S3**：首領之魂 金幣 `randomRound(Range(20+20z, 30+20z))`、夢塵 `randomRound(Range(30+15z, 40+15z))`（Shrine_BossSoul.Explode；DropGold 給原數，不乘經濟倍率）；專屬掉落：記憶 `rollSkillLevel`、精華 `rollGemQuality`（loot_scaling.js，規格 SelectSkillAndLevel／SelectGemQuality），資料的 `bossDrop.quality: 100`（假設）不再使用。`randomRound` 移到 `src/sim/rng.js` 共用（progression.js 改用它；room_props.js 還有一份私有的，沒動）。
- **S5**：擊殺金幣 ×(1+0.15×區域索引)（GetAdjustedGoldAmount_Income → globalGoldEconomyMultiplierByZoneIndex）。
- **S6**：`difficulty.js` 補 healRaw（夢魘 0.55）、abilityHaste（−10／0／10／25）、miniBossArmor／bossArmor（夢魘 25）、maxPopulation（1／1／1.1／1.2）、score（1／1.5／2／4）。接線：
  - 治療：`heroSetupOf.healRaw` → `createHero` 乘進 `hero.healAmp`（規格 takenHealProcessor ApplyRawMultiplier）。首領戰後回滿（boss_heal.js，本作假設）不經 heal，不受影響。
  - 急速：`cooldownMultByHaste`＝Lerp(0, 1, 1/(1+h/100))，**Mathf.Lerp 夾 t，所以簡單的 −10 等於沒效果**（冷卻不會變長）；普通 1、困難 1/1.1、夢魘 0.8。`createEnemy` 存 `e.cooldownMult`，`setCooldown` 與新的 `cdTicks(e, 秒)` 乘上它；區域包自己的充能系統也改用 cdTicks（霜燧首領、礦潮首領、寂鐘原敵人、風桅 kit、熔脊 common、特殊首領 kit、Erebos 兩處＝與首領自己的急速相乘，近似）。最短間隔（minDelay）、SetCooldownTime、取消時的冷卻沒乘。
  - 護甲：`createEnemy` 首領＝bossArmor、小頭目＝miniBossArmor（規格 heroicBossArmor／miniBossArmor，依怪物類型）。
  - 沒接到的：用固定 `scale: { hp: 1, … }` 生成的召喚物（裂冠的增援、一般怪的召喚、Erebos／Obliviax 的幻影）沒有難度急速（規格它們也是 Monster，會吃難度）。
  - 人口：規格 maxPopulationMultiplier 只乘「場上人口上限」（GameManager.maxSpawnedPopulation＝4.5×…×難度倍率、At_Summon），不是刷怪預算。本作接到唯一有人口上限的地方：光元素首領召喚冷卻（zone_special_light_moves.js summonCooldownMult）。**全域人口閘門本作沒有**（S18 的一部分：還要回合曲線、區段上限 3.75、每條 MonsterSpawnRule 的 onOverPopulation Stall／Ignore、stallCancelTimeout 90），所以難度人口倍率在一般戰鬥房目前沒有作用，等 S18 一起做。
  - 分數：規格程式沒有讀 scoreMultiplier 的地方（沒有分數系統）；本作記在 `run.result.scoreMultiplier`，沒顯示。
- **S7**：選角難度四種（`screen_select.js` DIFFICULTY_ORDER），locale `ui.difficulty.nightmare`。規格夢魘數值（diffNightmare）**齊全**；規格包**沒有**的只有夢魘解鎖條件（使用者：預設全解鎖，不用）。規格有但本作沒用的（每個難度都一樣沒用）：predictionStrengthCurve（敵人預判，本作一條固定曲線）、positionSample*、bossKillBonusStardust（沒有星塵）、enableBleedOuts／lostSoulDistance（多人）。
- **B6**：難度說明改成照實際數值，由 `DIFFICULTIES` 填入（生命／傷害 %、每輪強化首領區數 hardBossZones：困難 1、夢魘 2；夢魘護甲 +25、受到治療 −45%）。
- **B7**：說明模板新佔位 `{zp.參數}`＝怪物生命參數 × 區域／難度生命倍率（describe.js；content_rules 認得）。伏擊說明改用它：地圖節點卡傳 `zoneHp`＝`difficultyScale(難度, 區域索引, 區域).hp`（與 mod_ambush 同一個倍率、同樣 Math.round）；圖鑑沒有區域 → 「1500（隨區域成長）」。房內沒有顯示修飾器說明的地方。
- **B4**：`run.roomsClearedBefore` 在 advanceZone 累計前幾區的 `cleared.length−1`，結算 roomsCleared 跨區（含週目）；`clearedCount`（刷怪池解鎖）照舊每區。
- **B5**：熟練度保底拿掉小頭目擊殺×1.5（使用者：不用記錄小頭目擊殺）；其他照規格。偏離寫在 mastery.js 檔頭。
- **S15**：全倒後 4 秒才結算（session.js DEFEAT_DELAY；規格 RUN_PROGRESSION「失敗與結局」）。
- **S17（只做「途中存檔要求已清房」；冷卻、充能不還原）**：`session.commit` 只在 `world.flags.cleared`（或不在房間）時寫存檔（`midRunSaveAllowed`，規格 IsEligibleForMidRunSave）。
  **戰鬥中的編輯現在怎麼運作**：戰鬥房／首領房還沒清房時，提交（編輯配裝、拆解、撿取、放槽、房內道具、worldFlags…）照樣立刻套用到記憶體裡的 run、記錄、重建英雄，只是不寫存檔；
  清房的那一刻（afterStep 清房分支的 store.save）連同這些編輯一起存。被獵人佔領的回訪房不走清房分支，`s.unsavedCommits` 會在 flags.cleared 後補存一次。
  戰鬥中重新整理＝讀回進房存檔、整間房重打，這場戰鬥裡的編輯／拆解／撿取跟戰鬥一起退回（全有或全無；存檔裡沒有半套用的狀態，uid 不會重複套用，「一次提交＝套用＋標記＋存檔」在清房那次存檔成立）。
  商人房、起點房、已清的房一進來就是 cleared，照常每次提交都存。結局與死亡的存檔（結算）不受影響。`restartRoom` 也一樣回到進房狀態。
- **M3**：新檔 `src/ui/confirm_dialog.js`（`confirmDialog`、`confirmNewRun(actions, start)`）：有續玩存檔時按「開始」先問「開始新的夢境？」覆蓋並開始／取消，**預設焦點在取消**，Esc／點背景＝取消。選角面板的開始按鈕呼叫（大廳包著同一個面板，瀏覽器看過：夢魘說明、對話框、Esc 取消後存檔不變）；main.js actions 加一行 `hasContinue`。
- **測試**：新檔 `tests/difficulty_economy.test.mjs`（10 項）；mastery、loop（死亡等 5 秒）跟著改。`npm test`：728 通過、7 失敗＝replay 6 項＋assets 重播 1 項（基準過期）。
  **goldens 沒有重生**：開工時基準是過的，但在我改模擬之前，另一個工作階段的獵人佔領房改動（hunted_room.js、encounters population）就讓 riposte_route_seed7 第 3 房（room.spec_0172）跑不完（「現在不能選路」）——把我的 S2 改動（一次）、敵人護甲／冷卻改動（另一次）分別暫時還原後都一樣失敗。我的改動也一定會改基準（S2 夢塵、S3／S5 金幣、S17 存檔序列、S15 多 2 秒、B4／scoreMultiplier 結算欄位）。
  用目前程式重錄兩個案例自我比對（重播、每個選路前重新整理、3 個房間戰鬥中重新整理）全部一致（full_run_seed16：25 房、跨到區域 2；riposte：14 房）。等獵人那邊收尾後再 `npm run goldens`。

## 大廳（M1）＋背景音樂槽（M7）（2026-11-30 深夜，背景代理）
- **大廳**（標題「新的夢境」／結算「再來一局」→ 大廳 → 開局）：新檔 `src/ui/screen_lobby.js` 把原本的選角面板（`screen_select.js`，沒改它）整個包進來，外加：上方大廳標題＋隊伍區（1/4，你＝房主＋3 個空位；**建立房間／加入房間按鈕停用**＝多人入口，TODO 指向 docs/MULTIPLAYER_HANDOFF.md 第 4 階段）、右側既視感、**教學按鈕（停用；`actions.startTutorial` 存在時自動啟用）**。`main.js` 的 view 改名 `lobby`（`actions.toLobby`；`toSelect` 保留為別名，標題與 M3 確認框照舊呼叫）；`ui.js` 的 `select()` 改 `lobby()`。選角面板的「出發」照舊呼叫 `actions.newRun`，大廳包一層補上 `dejavu`。不做解鎖、成就、星塵、清醒夢、禁用清單、2.1 秒開局延遲（使用者指示）。
- **既視感（免費）**：新檔 `src/run/dejavu.js`。規格 PlayGameManager.DoDejavuSpawn：記憶等級 1、精華品質 100；排除角色專屬／被動（本作 slot ≠ any）與 excludeFromPool。清單記憶、精華兩組各依稀有度排序；同一件點兩次取消（CONTROL_AND_LOBBY.md）。**假設**：規格掉在起點房間英雄腳邊；本作開局在地圖上沒有起點房間，所以直接裝上（記憶＝第一個空技能槽，開局是 W；精華＝第一個空插槽，在星座開局精華之後；都滿就拿在手上），同 star_effects 開局精華的做法。`newRun(opts.dejavu)`；沒選＝開局完全不變（回放不受影響）；`run.dejavu` 記 id。規格的成本表（Common 75…Legendary 350）、勝場解鎖（wins≤0 鎖住）、禁用確認都沒做。
- **清醒夢：沒做，等使用者決定**（規格 15 種、數值齊全；只有 MarshOfDestiny、FalseLifeline 碰到詛咒；詳見本次回報）。
- **背景音樂槽**：新檔 `src/audio/music.js`（槽位、退回順序、`pickMusicSlot` 選曲、播放器：循環、淡入淡出 `_crossfadeSeconds`、loopStart／loopEnd、同一首不重頭；沒填＝不發請求、讀不到＝警告一次後安靜）＋ `assets/audio/music.json`（23 格全空）＋ `assets/audio/music/` 資料夾。`sfx.js` 建獨立的音樂音量節點（不經過音效 master）並提供 `playMusic`／`setMusicVolume`／`musicState`；`main.js` 每幀 `audio.playMusic(pickMusicSlot({ view, session }))`。Esc → 設定加「音樂音量」（settings.js `music` 預設 0.5）。`?mute=1` 時音效、音樂都 0，改設定也不會打開。`sounds.json` 補上程式有用但清單漏的 `shot`、`levelup`、`shrine`、`pickup`。`assets/audio/README.md` 重寫：音樂槽表（檔名建議、何時播放、退回）、全部音效鍵。
- **測試**：新增 `tests/lobby.test.mjs`（6 項：清單範圍與排序、記憶進 W、精華品質 100、沒選／不合法＝開局不變、滿了拿手上、session 開局＋存讀檔）、`tests/audio_slots.test.mjs`（5 項：music.json＝程式槽位且 README 有列、sounds.json＝sfx.js 的 sample 鍵、選曲、退回、播放器在全空／清單讀不到／檔案 404／正常／換曲各情況）。瀏覽器（?mute=1）走過：標題 → 大廳 → 換角色 → 困難 → 既視感選精華 → 出發，開局精華鑲在 Q 第一格品質 100、音樂槽依序 lobby → zone_duskhusk、只有 music.json／sounds.json 兩個請求；1024 寬時右欄移到下方、沒有橫向捲動。

## 第九輪回饋（2026-11-30 深夜，主線）
- 使用者從 docs/GAME_AUDIT.md 選修：B1 B3 B4 B5（不記小頭目擊殺）B6 B7、S2 S3 S5 S6 S7 S8 S9 S10 S11 S15（4 秒）S17（只做「途中存檔要求已清房」）、M1（大廳；解鎖全開、既視感免費、清醒夢先查規格不做）M3 M5 M6（只做教學房、首領前廳）M7（音樂／音效空位）、終極技充能（所需減半）、迎刃原地殘留特效。四個背景代理分工進行中。
- **S18（先不改，等使用者決定）**：規格 `monsterSpawnPopulationMultiplierByTurnIndex＝Clamp(0.5+0.08×回合, 0, 1)`（catalogs/settings_and_pools.json；GameManager.GetAdjustedMonsterSpawnPopulation 乘在每波人口上；ZoneManager 每次房間旅行 currentTurnIndex+1、進新區域歸 0）。也就是每一區第 1 間房的怪只有一半，之後每間 +8%，第 7 間才滿。另有同時在場人口上限（全域 4.5、區段 3.75，×(1+0.03×環境等級) 最多 1.15）。本作的每波預算直接用規格刷怪規則的原始值（zones.js `budget`），沒有乘回合倍率、也沒有同時在場上限 → 每區前幾間房怪比規格多（第 1 間約 2 倍）。
- **O7（已修，不影響玩法）**：`world.events` 是「發生過但還沒被畫面取走」的事件清單；瀏覽器每幀取走，但無頭模擬／測試／之後的伺服器不取就會一直長（每房數萬筆、吃記憶體）。emit 加上限：超過 4000 筆只留最近 2000 筆。模擬裡唯一讀它的是星座擊殺金幣（只看同 tick 最後 12 筆），不受影響；回放測試全過。
- **多人開工指引**：docs/MULTIPLAYER_HANDOFF.md（鐵則、現況、P1–P5、五個階段、規格出處、連線方式比較：推薦自架 Node 權威伺服器＋WebSocket）。

## 回復球／首領回血／升級減冷卻／商人 6 件／星座（2026-11-30 深夜，背景代理）
- **回復球（規格有，本作數值修正＋看得見）**：掉落機率本來就照規格（GameplayExperienceSettings regenOrbDropChanceOn{Max,Low}Health：一般怪 滿血 2.5%→空血 5%、次級 0.25%→0.5%、小頭目／首領 100%，× 難度 簡單 1.6／普通 1／困難·夢魘 0.9 × 甘露之星）。
  修正：回復量照官方參數 `official_parameter_overrides.json` Ai_RegenOrb_Projectile **healRatio 0.125、ticks 1**（以前用 C# 預設 15%／6 次）；Pickup_RegenOrb 預製物：**出生 0.5 秒後才能撿、英雄 5 格內加速飛過去（10→30、最高 8 格／秒）、0.75 格撿起、沒人靠近累計 16 秒消失**（以前沒有吸引、1.1+半徑就撿）。
  看得見：`orb.drop` 配方＝holy/heal 一圈＋跟著球的 `pickups/heart-pickup` 跳動愛心（WORLD_OK 例外，回復球本身就是道具）；`orb.expire` 小煙。`dropRegenOrb()`（progression.js）給買賣藥香共用；藥錢星改成一筆＝一顆球。熔脈立柱照規格 type＝Lesser（以前算一般怪）。
- **打倒首領回滿血（假設，規格沒有）**：規格只有首領必掉回復球、換區時倒地隊友回滿（ZoneManager.cs）。新檔 `src/sim/boss_heal.js`：encounter.js 偵測 bossDefeated 時開始，3 秒內每 tick 補「缺少÷剩餘 tick」、最後補滿（不經 combat.heal、不吃治療減少、不觸發治療類效果），狀態在 world（撿首領之魂重建英雄也接著補；清房存檔時還在補就存滿血），結束發一次 heal 數字；事件 `hero.bossHeal` → `nature/healing-bloom` 跟著英雄（前景，dy 6：花開那 3 秒會蓋住英雄，放背景會被英雄擋住看不到）。瀏覽器看過花開。
- **記憶升級減冷卻**：模擬本來就有（每級 +6 急速）；全部 115 個主動技能 1 級 vs 11 級逐一施放比對，冷卻都有縮短。使用者看不到的原因是**說明卡與說明文字一律顯示資料冷卻**。修正：`levelCooldownMultiplier`（skill_common.js）＝規格 1/(1+0.06(L−1))，**改成跟其他急速相乘**（規格 SkillTrigger.cs 1474 各 SkillBonus 相乘；以前同一個分母相加），亂時帷換算跟著改；describe.js 的 `{p.cooldown}` 與 item_view 說明卡用 `skillCooldownAt`（卡片附「1 級 Xs」）；memories_common_rare_a_kit 的 lockCooldown 保底值也縮短（以前鎖住期間 HUD 顯示未縮短的總冷卻）。
  其他等級／品質成長稽核（對規格 catalogs/skills.json、essences.json 的 rawDescVars，**只比資料**）：技能 74 個「每級加值」變數都在 params 找得到數值、且參數名在 src/sim 有被讀（沒有逐一讀處理器）；183 個傷害係數的 m 全部＝規格 basicAddedMultiplierPerLevel÷0.25，回血／護盾係數寫死在處理器的 growth(skill, m) 抽查都吻合；精華 G(m) 品質成長的資料全部吻合（處理器有沒有用品質沒逐一查）。
  沒對到／沒查：還原（銅芒）規格給友軍回血 0.18 AP（單人只影響召喚物，未做）；燃拳 adBonusDmg（規格成長 0）找不到對應參數；規格 scalingType "unknown" 的 40 個技能、28 個精華變數是由其他變數算出來的運算式（例 ticks×interval），沒有獨立檢查。
  **規格差異沒改（請使用者決定）**：規格終極技（SkillType.Ultimate：R 槽角色大招、斷罪巨劍、萬年封凍、末日隕星、英雄歸來等）每級 0 急速，冷卻改用戰鬥充能（SkillTrigger.ChargeUltimate：攻擊命中、擊殺、造成／受到傷害充能）；本作沒有終極充能，所以終極技照樣每級 +6 急速。
- **商人 6 件、魅商之星 8 件**：規格 PropEnt_Merchant_Jonas skillTypeCount 3、gemTypeCount 3，Se_Star_I_MoreShopItems 每次加貨＝記憶、精華各 +1，最高等級 addChance 1（必定）。stockShop 改 3+3（記憶在前、精華在後；拿掉以前固定的一顆稀有精華、refreshShop 的 `i === 3` 耦合），魅商之星 8、再加挑剔客（燧痕）10。攤位：新檔 `src/run/shop_stands.js`（原本 4 個不動，其餘排外圈可走格），session.syncLoot 用它；沒有重跑房間轉換器（另一個工作階段在改）。
- **星座**：305 顆的等級數都＝規格 maxStarLevel；有 StarScalingValue（或說明 star 變數）的 188 顆 values 都吻合，**唯一錯的是奇點逆轉（星躍）[12,16,20] → [12,14,16]**；彈性星（1 級、數值在技能欄位）抽對規格欄位 97 個吻合，其餘多是開關（值 1）或本作換算，沒逐顆追：鍊金（Aurena）金幣 0.5（規格每秒 2）、燃燒彈爆炸、快手攻擊效果、乙太衝刺距離；耐火補上燃燒持續傷害的 burnDamageReduction（以前燃燒不減傷；starMods 的 takenAmp 可以是陣列、多 skill 條件）。越走越快把規格固定 ×1.3 乘進 values、健步 bonus＝values×0.5（照規格 amp 0.5），都對。戰意不止（Husk）規格是「每次命中延長 0.2 秒＋終極充能」，本作固定延長（舊假設，未改）。
  **夢屑之星內建**：資料 `builtIn: true`；applyStars 一律套用最高等級（18%／2 夢塵）且去掉 run.stars 裡的同一顆（舊存檔不重複）；fitStars 拒絕（不佔想像格）、starsForRun／星座盤略過，星座盤上方提示「所有角色內建：夢屑之星（…）」。
- **測試**：新增 cooldown_level、shop、boss_heal、stars_builtin（有規格包時逐顆比對星座數值）、progression 回復球三項；flow 拆解夢塵改看差值（內建夢屑之星會在清房時給夢塵）；fx_recipes WORLD_OK 加 heart-pickup。
  **goldens 已重生**：原因＝內建夢屑之星讓每次擊殺多擲一次 world.rng（所有回放後續戰鬥都變）、回復球數值與吸引、首領回血、商人貨架改 3+3、冷卻倍率改相乘、熔脈立柱改次級。注意：重生時其他工作階段也在改檔，「只因本次改動」是從改之前 687 通過／0 失敗的基準推斷，沒有隔離驗證。之後又加：清房存檔在首領回血中當作滿血（summarizeWorld）、攤位避開出生點／出口／商人／貓、orb.drop 愛心只給回復球（獵首牙的力量寶珠也用 orb.drop）——基準不變。`npm test` 706 通過、0 失敗。

## 首領與戰鬥回饋（2026-11-30 深夜，背景代理）
- **三誓斷界者：拿掉破壞地形**（使用者：「不要有那個破壞地形的機制」）：刪除 `src/sim/batches/zone_special_primus_arena.js`（8 塊片塊、打碎、救回扣半血、腳下受保護、倒下後復原）。轉換序列等 2 秒後直接進適應球／起身（不再落墜刃，轉換短約 1 秒、少用幾次 RNG）；斷域墜刃一律落在目標位置；拋離的刃只看房間可走格；資料拿掉 arena、keepUnbroken 等。場地、終局走廊、地板接縫（裝飾）照舊。交接：docs/zones/special.md「場地片塊（已拿掉）」、special_primus.md 開頭註記。
- **聚式光彈躲得掉**（傷害數值不變）：通道中畫瞄準線（跟著英雄、最後 0.3 秒鎖定）→ 直線光彈（速 10、半徑 0.35、射程 14，不追蹤），**碰到才算**，迴避無敵穿過；連鎖先畫 0.45 秒瞄準線，同一人時從命中點後方 4 格彈回；打空且 r2.75 內沒人就結束（規格會飛向隨機點）。新參數在資料標假設；`projectiles.js` 加 `onEnd(world, p, reason)`。
- **裂地冠龍・裂地震鏈不追蹤**：三條鏈沿起手方向直線前進（＝通道中的瞄準線），`chainTurnDeg` 保留不用（偏離規格，寫在資料與 docs/zones/despair.md）。
- **女武神被動震動變小**：event_fx.js `PASSIVE_SHAKE`（守鋒 guardedge、先鋒權 vanguardStack／vanguard 的命中，與 vanguard.finish）：shake × 0.58（位移＝shake²，約 1/3），暴擊／重擊附帶的畫面推近 zoomKick 與色差 × 1/3。其他技能不變。瀏覽器量過 camera.shake：守鋒暴擊 0.28→0.162、先鋒終結 0.5→0.29，其他技能暴擊 0.28、重擊暴擊 0.5、迎刃 parry 0.5 不變。
- **鏡頭被拉走時無敵**（使用者指示）：`src/sim/cutscene.js` 新增 `cameraCue`（取代所有首領的 `emit("camera.cue")`，49 處、21 個檔）。焦點不是英雄（首領、座標點；看英雄的拉遠鏡頭不算）→ `hero.cameraInvulnFrom/Until`：從 0.1 秒後（`CAMERA_LEAVE`：鏡頭真的離開；推鏡同一刻落下的判定是鏡頭還看著英雄時預警的，照常命中）到 推鏡秒數＋0.4（`CAMERA_RETURN`：renderer 每 tick 追 14%，鏡頭追回英雄）＋0.2 秒。
  演出（startCutscene）的鏡頭離開英雄的，結束（含略過）時補 0.6 秒（演出中本來就無敵）。`cameraProtected` 在 combat.js（傷害）與 statuses.js（敵方控場）檢查；不動迴避的無敵（不觸發迴避成功）。**不擋**沒有傷害的位移（拉人、擊退）。假設：0.1／0.4 秒。測試：新檔 tests/camera_invuln.test.mjs（含「模擬裡不能直接 emit camera.cue」守門）。
  **平衡影響**：首領大招前搖推鏡期間的命中會被擋掉，例如寂鐘原全場環弧踐踏第一波、翻滾起手 2.8 秒、空殼陣針反擊、熔脊與各特殊首領的推鏡招式。zone_despair／lavaland／obliviax 三個測試改成先斷言有鏡頭無敵、再清掉驗招式本身。
- **汲取之星沒有花**：stars.js 的回血原因改成 `starHealOnAttack`，event_fx.js 遇到它只顯示數字（其他回血照舊有花）。
- **盾類技能顯示真正的格擋範圍**：新自製模組 `src/render/fx_custom/guard-arc.js`（扇形光盾，邊線＝格擋分界、外面點線＝不看距離；halfArc ≥ π 畫整圈）。迎刃、震退屏障（正面 ±90°，模擬把 `halfArc` 帶在 skill.fx 事件）、截刃步（放大後身體半徑整圈）；fx_player 新欄位 `evOpts`。規則寫在 docs/FX_PIPELINE.md「盾類（格擋）技能的範圍」。
- **瀏覽器看過**（?mute=1）：迎刃上下左右＋斜 45°（送事件）、迎刃與斥盾**實際施放**（扇形朝施放方向、格擋結束就收）、斥盾跟著英雄移動、截刃步整圈、汲取之星（無花）對照一般星座回血（有花）、聚式光彈的瞄準線與飛行中的光彈、被動震動數值。鏡頭無敵只有測試驗證。
- **新測試**：camera_invuln（5 項）、聚式光彈（不動會中、鎖定後橫移躲掉、迴避穿過、打空後在終點附近找到英雄先畫線再彈回）、裂地震鏈 15 個落點都在起手直線上；oath_flow「衰減護盾」改成量測時英雄無敵、首領不出招（轉階時間變了，招式的無敵與命中停頓會混進來）。
- **goldens 已重生**：熔脊首領房（room.spec_0026，full_run_seed16 第 24 房）的 hitTotal 差 1——鏡頭無敵規則改了（另一個工作階段 20:53 重生基準時是這個功能的中間版本）。其他房間逐字相同。harness 的 KEY_EVENTS 沒有 skill.fx，格擋事件多帶 halfArc 不影響基準。`npm test` 706 通過、0 失敗。

## 第八輪回饋（2026-11-30 深夜，主線）
- **Esc 選單**：三個按鈕（繼續、設定、回到標題）一樣寬；移除「重打此房」（session.restartRoom 留給測試）。
- **拖到地板**：編輯面板裡把記憶或精華拖到面板外面放開＝卸下丟到地上（edit_panel.js 的 document dragover/drop；面板內拖曳照舊交換）。
- **地圖「危險」**：使用者說明——走太慢，獵人會一路佔領，後面的節點就變危險。不改移動速度（使用者：不要亂改）。地圖節點加滑鼠停留說明卡（房型、每個修飾器名稱＋類別＋效果說明、小頭目、獵人佔領／即將佔領）。
  - 規格 HUNTER_PROGRESSION.md 的被佔領房間：進房時迎接波（回訪也有）、依整局獵人等級機率給怪物「獵人增益」（生命／攻擊／能力強度 %、體型變大、AI 預判）、人口倍率、幻象機率、商人撤離；本作目前簡化成生命與強度 +10%×獵人等級（假設）。等使用者決定要不要照規格做。
- **即將被佔領的節點**（獵人下一回合會佔領，狀態 AboutToBeTaken）：橘色脈動光圈＋警示三角（迷霧中的節點也會標），圖例「即將危險」，說明卡寫「再走一步就會變成被佔領的危險房」。
- 三個背景代理進行中：規格玩法（血包、首領後回滿、記憶升級減冷卻與等級成長稽核、商人 6／8、星座滿級數值、夢屑之星內建）、首領與戰鬥（終局首領拿掉破壞地形、聚式光彈可躲、裂地震鏈不追蹤、女武神被動震動、鏡頭被拉走時無敵、汲取之星無花、盾類範圍）、全遊戲稽核（docs/GAME_AUDIT.md）。

## 特效稽核修正（2026-11-30 深夜，背景代理）
- 依使用者對 `docs/FX_TIMING_AUDIT.md` 的逐項決定修正；每項狀態寫在該檔最上面「處理結果」。規則與新機制寫進 `docs/FX_PIPELINE.md`（「手上偏移的補正」「持續型攻擊與時機」）。
- **A（時機）**：崩星幕分 3 顆星、封爐律分 2 下（總傷害不變，只有第一下有觸發／攻擊效果）；群靈滌淨、洞明眼、召雷鈴的傷害改到特效落地（schedule，延遲寫在 params 標假設）；
  天罰落槌、鱗雷祝、暴雪降臨改特效時機（暴雪降臨查規格：判定本來就是半徑 4 的圓，改的是畫面）；落頁改成丟出的飛盤、鈍感外殼從英雄丟出；勵嘯改成持續增益光、火芯裝填命中小火花、回澤輪拿掉特效。
  新的特效階段 `fall`（開始落下，seconds 後著地）。刪除中的 7 個記憶／精華不動。測試 required_c（0094、0074）、required_e（群靈滌淨）跟著改。
- **B（持續）**：新事件 `enemy.rush`（奔燧）、`enemy.roarPulse`（地龍咆哮）、`enemy.beamGrow`（聚光浮標）、`beast.bite`（燼角伏獸每口）；`boss.beam` 可帶 seconds＋laneId（凝視整段）；
  `ink.zone` 依 style 選地面（新自製模組 `src/render/fx_custom/ground-zone.js`：依半徑縮放）＋整段的 zone 外框；`spawnArea({ lasting: true })`＝持續範圍（不填滿、不閃白、到期不播命中）；
  吞星渦黑洞 7 秒、範圍命中先查傷害標籤（落星不再播黑洞）；配方 `perSpot`＝once 去重含位置（蝕霧行、暮雨）；化焰球 `hold: "action"`；精華觸發傳 seconds／r（反芒環）；緋痕流血跟著目標。
- **C（位置）**：`fx_player.handShift`＋`FX_ADJUST.hand` 補正側視手上特效（thrust、whip-crack、spell-charge、charge-up、sword-slash 整段；交叉斬、爪擊、連刺只補高度；槌擊轉不了→改 face）；
  arcane-beam → energy-beam（`sustain` 延長、長度＝距離）、arcane-missiles／life-steal 換掉、shield-block 改 `face`；槍口火花 dy、噴發從槍口、疾掠斬光跟著英雄。
  新配方欄位：`face`、`fitTo`、`sustain`、`hold: "action"`＋`action`。fx_bridge 的 follow 可以回傳 `opts`；renderer 的 sustains 可帶 `end()`。
- **瀏覽器看過**：刺擊四方向、鞭擊兩方向、敵人／首領蓄力光球、普攻刀光四方向＋鏡像、爪擊兩方向、交叉斬上下、連刺朝下、盾（朝左）、曙線光束、四種持續地面、奔燧地面、聚光浮標光束、黑洞（dy 66 置中）。
- 群靈滌淨：只有傷害延後到聖光落地，自己的淨化／回血／不可阻擋維持按鍵當下（代理原本連淨化一起延後，改回）。
- **請使用者手動確認**：盾朝上／下、交叉斬／連刺／槌擊、槍口火花、噴發位置、疾掠、裂界巨震光束、凝視光束整段、黑洞置中、換掉的吸血／飛彈特效外觀、勵嘯／暴雪的大小。
- **測試**：除了另一個工作階段正在改的流程造成的 8 個重播／流程失敗（「現在不能選路」、房間超時）外全過；把本次模擬改動還原後同樣失敗，所以沒有重生回放基準。
  **未決**：重播在比對前就丟錯，所以「傷害時機改動會不會讓基準變」還沒驗。重播恢復後重跑 `npm test`：只有用到群靈滌淨、洞明眼、召雷鈴、暴雪降臨、鈍感外殼、崩星幕、封爐律的回放可能變（新事件都不是 harness 的 KEY_EVENTS），變了才 `npm run goldens`。
- 已知小事：`ink.zone` 的地面與外框在出手者死後仍播完（凜冬獵王冰柱以前的預警會跟著首領死亡取消）。

## 第七輪回饋（2026-11-30 深夜，主線）
- **影連矢讓遊戲當掉**：原因在 vendor pixelfx `shadow/shadow-tendrils`（影連矢的命中特效）：某些隨機種子下觸手只露出尖端，尖端寬度 `Math.pow(1−u, 0.75)` 的 u 略大於 1 → NaN，畫池面邊線 `Painter.line(NaN…)` 的 Bresenham `for(;;)` 永遠不結束（種子 124611 必現）。修法不改 vendor：`src/render/pixelfx_guard.js` 包一層，座標非有限或超過 1e5 的線直接跳過（所有特效受保護）。用真實 painter 對全部 127 個用到的特效各跑 120 個種子掃過：只有這一個會卡（whirlpool、big-explosion 只是比較重，每幀 1.4／3 ms）。
- **夢塵石／金礦石（規格 defaultProps）**：每個戰鬥房第一次進入依區域擲骰（森林、靛痕、風桅、霜燧、熔脊、礦潮：金礦 35% 1–3、夢塵石 75% 1–2；寂鐘原固定 2–3＋2；暮穗林起點房各 1），金礦 2 下 10+3×區域、夢塵石 3 下 16+2×區域；放在戰鬥區段離牆夠遠的可走格（`src/run/room_stones.js`，獨立亂數）；一般獎勵被關的修飾器房不放。漆黑礦石（礦潮穴 5%）沒有內容，未做。
- **看得出來**：`src/render/interact_marks.js`——新的礦石畫法（金晶岩塊、紫色晶簇、閃光、裂痕）、礦石光源、所有可互動東西（祭壇、井、指引、商人的貓、選項…）腳下呼吸光圈＋頭上浮動小菱形。
- **小頭目 → 混沌漩渦**：照規格 DropChaosReward（3 選 1 屬性，CHAOS 表），星座太初之星多一座；外觀是浮空的混沌漩渦（直立橢圓門、旋臂、吸入的光點），選項珠浮在下方。假設：規格死亡後 1.5 秒出現，本作清房後才出現（清房前不改存檔）。伏擊／遙憶的混沌也是同一個漩渦。
- **測試指令 spawn**：`spawn <種類>`（不帶參數列出全部）在英雄前方放：混沌漩渦（一般／高品質／腐化）、記憶／精華祭壇、首領之魂、升級之井、指引、祝福指引、昇華、命運、末日之口、崩解、貪婪之壺、秘藏、憎恨、迷憶石、墜星、祈願祠、小魂祠、貓、金礦石、夢塵石。debug 浮動選單也有下拉選單。
- **刪除的記憶／精華**（使用者：「刪除就是從遊戲中刪除」）：劫火隕星、黯雷、蝕心、凝域脈、熾日瞳、霜闊劍、萬年封凍 → `src/content/removed.js`，index.js 濾掉（連帶從霜鑄的被動候選拿掉凝域脈），舊存檔讀檔時移除（被動換回角色第一個候選）。定義檔保留，要加回來從清單拿掉就好。兩個只測它們的測試刪除。
- room_props.js 的 rollSkillOf／rollEssenceOf 改用 loot_scaling（等級、品質隨區域索引成長；週目代理的交接）。
- **標題示範（使用者第二次指示，只限標題）**：不連續兩場同角色、同區域、兩場首領戰；首領 4 倍血（scale.bossHp；一開始誤乘了 hp 與 bossHp 兩次）；英雄 world.devGod 無敵、每 tick 補滿；**不再把最大生命設成 999999**（霜鑄的迴避等依最大生命的傷害會一下打掉 10 萬血＝之前「秒殺首領」的原因）；首領登場演出直接略過、cutscene／camera.cue 事件不交給畫面（沒有黑邊、名字卡）；renderer `rc.noText`（view＝title）時 overlay 不畫浮空字、橫幅、準星（傷害數字保留）；英雄直接站進第一個戰鬥區段；一般房最多 30 秒、首領 35 秒。
- 機器人修正：出口旁有自己換下來的物品時 F 會先撿（撿了又換、換了又掉的無限循環）→ 先拆掉再按 F（flow 測試卡在 room.spec_0166 的原因，礦石讓掉落位置變了才觸發）。回放基準已重生（房間多了礦石、特效稽核改了幾個技能的傷害時間）；686 通過。
- **標題畫面示範戰鬥**（使用者：不要永遠同一隻角色、同一張圖）：main.js randomDemoSetup——每場隨機角色（9 位）、記憶（Q/R 從角色候選、W/E 從常見池，等級 1–4）、被動、每槽 0–3 顆隨機精華、7 個一般區域隨機一間原版戰鬥房，約 1/4 是該區首領戰（一般血量）；英雄等級 2–5、不會倒下；清房或 70 秒換下一場。機器人無頭跑 20 場：0 錯誤，戰鬥房 10–40 秒清完、首領 26–70 秒。
- 週目代理完成（見下一段）；特效稽核修正代理還在做。

## 週目與難度成長照規格（2026-11-30 深夜，背景代理）
- 使用者要求「循環跟難度成長按照規格包做好」＝多週目。交接：**docs/spec/LOOPS.md**（數值、來源、假設、沒做的）。
- **週目**（新檔 `src/run/loop.js`）：寂鐘原（tier 3）首領走一般出口 → 按兩次 F 確認（「再按一次：進入第 N 週目」）→ `advanceZone` 呼叫 `startLoop`：loopIndex+1、重抽 4 區路線（`planZones(content, seed, loop)`，第 1 週目種子鍵不變）、清 spawnOncePerLoop 禁用名單、重選困難首領區域；區域索引繼續加（第 2 週目暮穗林＝4）。「初始之夢」裂隙每週目都在，樞光庭仍是結局。只打暮穗林的測試路線照舊直接結算。`leaveFinalZone` 只剩後備。
- **縮放**（difficulty.js）：zh／zd ＝ min(zi,4)×before ＋ max(zi−4,0)×after（float32），四種難度 before／after 係數照 settings_and_pools.json；係數改用 C# 全精度；超過 linearStart 改用規格的割線外插（以前是切線）。zi ≤ 4 的值與舊版差 < 1e−7。
- **困難首領區域**（規格 hardVariantBossZones：困難 1、夢魘 2，每週目選）：`run.hardBossZones` → `scale.hardBoss`。**行為改變**：以前困難／夢魘每個首領都用困難招式池，現在每週目只有 1／2 區。riftcrown 不再直接看 `difficulty === "hard"`。
- **掉落成長**（新檔 `src/run/loot_scaling.js`，規格 LootManager）：記憶等級 1+x … 1+2.2x、精華品質 25+5x … 80+40x＋隨機曲線；接在 run.js rollSkill／rollEssence。區域 0 的記憶仍是 1 級。room_props.js 的 rollSkillOf／rollEssenceOf 另一個 session 在改，**還沒接**。
- **其他**：mapgen 把區域索引傳給 assignZoneNodes（規格：區域 0 商人靠近起點，之後隨機；以前每區都當區域 0）；迷憶石 spawnOncePerLoop（進過就本週目不再生成）；森林三顆星座改看區域 id（`params.zone`），第 2 週目回到暮穗林也有效；encounter 多帶 `zoneId`。
- **介面**：地圖標題旁「第 N 週目」徽章（第 2 週目起）、區域進度點改看路線位置；HUD 房名後綴「・第 N 週目」；結算畫面多一行「抵達週目：第 N 週目・區域名」；`run.result.loopIndex／zoneIndex`。文字在 locale（ui.loop、ui.prompt.loopExit／loopConfirm、ui.results.loop／loopValue）。
- **存檔**：SAVE_SCHEMA 2 → 3（遷移：loopIndex 0、補選 hardBossZones）；RUN_SCHEMA 不變。
- **測試**：新增 tests/loop.test.mjs（10 項：zi 0..8 × 四難度對獨立實作的規格公式、打倒寂鐘原首領走出口進第 2 週目 zi 4、zi 5 after 段與存讀檔、結算週目、困難首領區域、spawnOncePerLoop、舊存檔遷移、掉落成長、森林星座）；pivotlight「不走裂隙」改成進第 2 週目；combat 困難首領測試改給 `scale.hardBoss`。**goldens 已重生**：原因＝run 多了 loopIndex／hardBossZones（存檔雜湊）、區域 1 起掉落等級品質與地圖商人位置改變、區域 0 史詩／傳說精華品質分布照曲線改變；兩個案例前 11／7 房的關鍵事件與舊基準逐字相同。`npm test` 689 通過、0 失敗。瀏覽器目視：地圖徽章、HUD 房名、結算畫面（預覽分頁的玩家檔案多了一局除錯紀錄；續玩存檔已還原）。
- **沒做**（規格有、本作沒有對應內容）：黑貓 Forest_LoopCat_Spawner（在各區起點房，本作不進起點房）、每週目一個神器（RoomMod_Artifact）、支線裂隙禁用；另外兩個 spawnOncePerLoop 修飾器本作沒有。規格沒有結局後的下一輪解鎖或跨局週目計數。
- **注意**：精華品質曲線在 u < 約 0.032 時略小於 0 → 剛好最小值 → 常見精華約 3% 是品質 20（RoundToInt(2.5)＝2，照規格）。結算的「通過房間」只算最後一區（`cleared` 每區重設，舊問題）。

## 第六輪回饋（2026-11-30 深夜，主線）
- **圖鑑支援階段**：codex_preview 多「戳」情境（每 0.5 秒 1 點真實傷害，受傷才檢查門檻的轉階）；致死才轉階的首領在資料寫 `params.codexPhases`（三誓斷界者 adapt／rage、晝蝕雙相者 monster：開場真的打倒 kills 次、等 wait 秒）。每招記錄出招時的階段（phaseOf：e.ai.phase → e.form → e.ai.stage），圖鑑依階段分組（名稱讀 `<id>.form.<階段>`），找不到的放「轉換中／特定條件」。首領招式 107 → 124／163（三誓 6→15／19、雙相者 5→13／19）。剩下的要特定條件（距離、場地、召喚物、困難池機率…），見下面待辦。
- **升級之井退還**：用井升級時記 `wellDust`（投入夢塵），拆解（地上或配裝）多退 50%（`wellRefund`，不吃星座拆解加成）；放進槽、卸下、精華合併都保留紀錄；HUD／編輯面板的拆解數字含退還。
- **斷風進只有一次**：重現不了（右鍵＝q 槽；三下 3→2→1→0、12 秒全回）。最可能是星座「綻夢」（斷風進充能 −2、冷卻 −6 秒）裝在星座盤上 → 剩 1 充能（照規格）。請使用者確認。
- **特效盤點完成**：`docs/FX_TIMING_AUDIT.md`（A 時機 11＋12 項預備延遲、B 持續 10 敵人＋7 記憶精粹、C 側視手部偏移約 85 處）。等使用者逐項看過再改。
- **規格查詢結果**（使用者問，還沒做）：
  1. 夢塵石／金礦石：規格每個戰鬥房都會依區域 defaultProps 放（森林等 35% 1–3 金礦、75% 1–2 夢塵石；寂鐘原固定 2–3＋2）；金礦 2 下、夢塵石 3 下；金 10+3×區域、夢塵 16+2×區域。本作只在遍地黃金／純夢才有，金礦被當 3 下、金 10 固定；礦潮穴漆黑礦石沒做。
  2. 小頭目獎勵規格是混沌祭壇（3 選 1 屬性，表已在 roommods_more.js CHAOS），本作目前掉稀有精華（假設）→ 應改成 addChaosChoices，死亡 1.5 秒後。
  3. 週目：~~本作走出口就結算勝利、zoneScaling 沒有 after 段~~ → **已做**（見最上面「週目與難度成長照規格」）。
  4. 多人：規格有 co-op 數值（F＝存活人數＋0.55×倒地−1；怪物生命 +35%/人、首領 +85%/人…、倒地與復活規則），本作完全沒有。

## 終局首領的配套房間與正常入口（2026-11-30 夜，背景代理）
- 使用者要求「最終boss+配套的房間做好」。交接：**docs/zones/special_primus.md「房間與正常入口」**、docs/ROOM_LAYOUTS.md「樞光庭」。
- **原版房間**：轉換器加 zone.0008 → `src/content/room_layouts/pivotlight.js`：起點 room.0057（刻度柱前庭）、門廊 room.0055（折面門廊，出口＝Shrine_PrimusDoor、disableRewards、沒有刷怪）、首領 room.0054（開口環：只留場地高度那層＋**終局區走廊平移到場地右邊**，門檻—光柱 51.98 照規格）。其他 7 區輸出逐位元組不變。`zone.pivotlight` 房間池改用它們，手做房間留在 legacyRoomPools。
- **片塊**：規格 Primus_Pizza 的朝向是 19.37°＋i×45° → 房間 `arena.sliceOffsetDeg`，arena.js 的 sliceAt／sliceCenter／sliceShape 加偏移；原版房間外半徑＋2 以外不算片塊。`zone_special_kit.js inRoom／pathable` 在原版房間看可走格（矩形房不變）。終局位置讀房間 `params.ending`（舊開口環照舊用首領資料）。
- **入口**（假設見交接）：tier 3（寂鐘原）首領清房且路線沒有下一區 → 不立刻結算；首領靈魂祭壇照常、出口照常（離開＝通關，沒有結局名），出口旁 6 格多一道「初始之夢」裂隙：F 一次要求確認、3 秒內再按 → 樞光庭起點房。樞光庭內不經地圖（3 節點同座標）：起點出口 → 門廊 → 敲門 → 首領房（`enterNode` 的 `direct`）。只打暮穗林的測試路線不受影響。
- **結算畫面**：有 `run.result.ending` 時多一行「結局・純白之夢」＋副標（batch locale）。HUD 裂隙提示。主題 pivotlight：`paintCanopy`（漂浮折面石板）、`glow: null`、ground_grid 呼叫主題 `paintFloor`（首領房同心環＋片塊接縫）。
- **測試**：新增 tests/pivotlight_rooms.test.mjs（4 項）；oath_flow 整局測試改走原版首領房；spec_rooms／zone_special 調整。`npm test` 678 通過、0 失敗；回放基準沒變（沒有重生 goldens）。瀏覽器目視：寂鐘原首領房的裂隙、樞光庭三間房、片塊碎裂、終局走廊的門檻與光柱、結算畫面結局名。
- **補做（同日，第二段）**：場地片塊偏移與外圈截斷確認完成（arena.js：偏移 19.37°、外半徑＋2 以外不算片塊、預警扇形半徑＝外半徑＋1）。
  1. 起點房設施（規格 level150）：無人商店（4 格攤位、可賣）、升級之井、祝福指引、昇華祭壇、神器給予者（拿走＝星塵 60 → 夢塵 24，假設）、兩根刻度柱；`room_props.js placeFixedProps`。
  2. 敲門（Shrine_PrimusDoor）：Daze → 暈 10 秒、推離門 1.25 → 1 秒後 4 秒演出（可略過）→ 解除暈眩、進首領房；`src/sim/batches/zone_special_primus_door.js`。
  3. 起點出口「是／取消」→ 按兩次 F（3 秒內），HUD「再按一次：前往折面門廊」。
  `npm test` 680 通過、0 失敗；回放基準沒變。其他 7 區的佈局檔逐位元組不變。瀏覽器目視起點房設施、門廊符文圈→敲門演出，無錯誤。
- 另外發現（不是這次造成）：首領靈魂祭壇甦醒時 HUD 左上顯示 `ui.shrineHere.bossSoul`（locale 缺這個鍵）。預覽分頁的玩家檔案多了幾局除錯通關紀錄（熟練度）。
- **使用者要求先收尾（2026-11-30 夜）**：本代理在最後微調（片塊偏移與外圈截斷）時被停止；停止時 `npm test` 678 全過。上面「沒做」的三項留待之後。

## 使用者 12 項回饋（2026-11-30 夜，主線）
- 使用者決定：合綴雙頁／未綴雙頁照規格（約每秒 9% 最大生命）。
- **測試控制台**：`clear`（直接通關目前房間：取消待生成、殺光、其餘區段標清除、照常清房；首領房要首領已出現）＝encounter.js forceClearRoom；`nocd`（world.devNoCd，hero.js 每 tick 清 Q/W/E/R 冷卻、補滿充能）；原本的「清空控制台」改名 `cls`。浮動選單多 nocd／clear 按鈕。
- **種子**：原本 ui.js 只在開網頁時骰一次 → 同一次開網頁連玩每局同一張圖、同樣掉落（使用者每局都拿到黯雷）。改成每次進選角都重骰。黯雷機率本身正常（2000 種子：第一個記憶 1.05%、前三個 4%）。
- **圖鑑**：換選取不再跳回最上面（ui.js show() 依 `data-keep-scroll` 保留捲動位置，離開去看預覽再回來也保留）。
- **首領之魂**：照規格 Shrine_BossSoul（EditSkillShrine）＝玩家自己選升級哪件（記憶 +1 級、精華 +80 品質）。瀏覽器 session（`chooseBossUpgrade: true`）按 F 打開編輯面板，按「升級 +1／+80」立刻升級並爆出金幣夢塵與專屬掉落；測試／機器人照舊加權隨機（回放不變）。
- **設定**：Esc → 設定（src/ui/settings.js，localStorage `dreambound.settings`）：鏡頭震動 輕 0.4／正常 1／重 1.6（renderer.setShakeScale，只影響顯示）、音效音量。
- **鉚影**：普攻刀光蓋滿打擊範圍（k 0.75→1.12，重擊多一道大刀光；判定範圍仍是規格 3 格 60°）。交鋒：HUD 圖示依型態換（衝刺型紅交叉刃、旋轉型藍旋環；規格星座 BlueFormOnly＝旋轉型是「藍」）；特效分型態上色，旋轉型改成自製 `custom/blade-cyclone`（俯視繞身一圈多的旋斬，大小＝r4.3）＋準備時藍光收束。
- **斷風進**：模擬本來就是一次補滿（測過：3 次 → 12 秒後 3 格全回，規格回復 999）；HUD 原本有剩充能時不顯示倒數，現在用小字顯示「多久全部回來」。
- **霜噬印記**：按下時不再播冰刺（ice-spikes 還是禁用的側視特效），強化普攻打中才爆霜花＋冰色火花。
- **凜冬獵王旋風**：新事件 `enemy.whirl`（整段 4 秒跟著首領的冰渦＋雪片）與 `enemy.whirlTick`（每 0.25 秒判定一道 blade-cyclone，大小＝r4.35）。
- **定星射**：原本 lightning/charge-up＋arcane/arcane-beam 都是側視「手上」的特效（手偏移 15,−21／−24 像素），俯視旋轉後跑位 → 槍口光球（plasma-shot，跟著瞄準）＋從槍口射出的 energy-beam（長度＝射程）。fx_player：`follow: true` 支援 `ahead`。
- **逐風幼影**：範圍命中震動 ×0.3（`ENEMY_FX[id].shake`，area_hit_fx 讀）。
- **之後再做（使用者：詳細 audit 晚點）**：特效時機／持續／位置的全面盤點（A 按下就播成效、B 持續攻擊沒有持續特效、C 側視手部偏移造成跑位）；盤點代理已停止，沒有產出檔案。已知：melee/thrust 也有手部偏移（HY −20），所有用 thrust 的配方都偏上約 1 格。

## 整合收尾（2026-11-30 晚，主線）
- **全部背景代理完成**：記憶／精粹 6 組（178 項：34 符合、140 修正、4 部分未完；各組 docs/batches/required_audit_a–f.md）、終局首領三相流程（docs/zones/special_primus.md）、房間佈局（docs/ROOM_LAYOUTS.md）、統一特效（docs/FX_PIPELINE.md）。
- **測試**：goldens 已重生（舊回放腳本在新的分區段房間裡會卡在「現在不能選路」）；672 通過、0 失敗。
- 主線修正：房內被地板包住的不可走區（導航網格的洞）原本畫成純黑 → ground_grid.js enclosedMask 用區域樹冠／岩柱填滿；星座「附咒射」改回規格（逐隙射子彈觸發攻擊效果，強度 0.15）。
- 瀏覽器目視：暮穗林規格房（多區段、樹叢障礙、門）、戰鬥特效（pixelfx）、圖鑑地圖分頁（小地圖）、首領點招式演示；無錯誤。
- **使用者已決定（不用再問）**：精華品質顯示照舊；~~終極技能維持時間冷卻~~（2026-11-30 使用者改決定：照規格做終極充能、需求減半，見最上面「終極技充能」）；不可碰撞顯示同無敵；技能不給自身減速／移動鎖。pixelfx 限定範圍只有攻擊、記憶、精粹的特效；白色轉場等其他畫面沒有限制。
- **待處理／待使用者決定**：
  1. 合綴雙頁／未綴雙頁：非綴頁持有者每次邏輯更新 10% 機率扣 1.5% 最大生命（規格明說不乘 dt）；本作 60Hz → 約每秒 9% 最大生命。規格沒寫邏輯更新頻率，維持照規格、等使用者決定。
  2. 暮雨按鍵放開才發射（需要輸入層的放開事件＋命令格式）；環羽羽毛跨房保留（身份槽沒有 uid）；蛇紋祝禱 ×1.4 大小。
  3. 循刻：規格是冷卻倍率「相乘」，共用 cooldownMultiplier 是「相加」（影響所有冷卻來源）。
  4. 三組代理各自寫了 lockCooldown 類輔助函式（memories_epic_legendary_a、heroes_more_b_util、memories_rare_b_kit），之後合併到 skill_common.js。
  5. 規格房間：側路／教學／樞光庭房未轉換；高度（坡、橋）沒用；門雙向關；首領前廳省略。房間變大、每房 2–3 段戰鬥，一局長很多，平衡未調。
  6. 終局首領：結算畫面仍是通用勝利文字（沒顯示結局名）；結局區域在競技場內重建（規格在同房遠處）。
  7. 品質盤點 docs/QUALITY_AUDIT.md 其餘項目（首領死亡慢動作與推鏡、預警依元素配色、特殊首領動作姿勢、受擊姿勢、音效與音樂、設定選單、手把、教學、隱藏首領入口、結局…）。

## 統一特效管線（2026-11-30，背景代理完成）
- 所有攻擊特效（普攻、記憶、精粹、敵人與首領招式、投射物本體與命中、受擊、死亡）改成同一套：資料 `src/content/fx_recipes.js`（EVENT_FX／HERO_FX／PROJECTILE_FX／AREA_FX／ZONE_FX／ENEMY_FX／MIRAGE_FX／SKILL_FALLBACK_FX）＋播放器 `src/render/fx_player.js`。詳細：**docs/FX_PIPELINE.md**。
- 刪掉 vfx.js 的 slash／thrust／beam／ring／impact／burst／decal 與粒子、焦痕；閃電鏈 transientChains／drawLightning；draw_world 的幾何投射物（只剩影子）。vfx.js 只剩預警與傷害數字。非攻擊的事件（撿取、升級、祭壇、房間修飾器）也一起改成配方。
- 自製 pixelfx 介面模組 `src/render/fx_custom/`：bolt-link（兩點閃電）、energy-beam（可調長度光束）、crescent-wave（飛行斬波）。
- 死亡、閃現、狀態特效用**敵人自己的精靈**當 pixelfx 的身體（fx_player.actorOf ← draw_world.spriteOf）：依區域燃盡／墨散／碎晶／燒灰／凍碎／魂升，首領瓦解。
- 新接上的事件：enemy.dash／jump／stalk／camo、boss.roar、lava.roar／breath／shield／shieldBreak／ground／chain、lampseer.stage、ink.spear、wall.slam、spin.end、summon.spawn、hero.spawn、dust.gain。
- 修正：pixelfx 鏡像刀光的角度（dir + π − 偏移）；pixelfx 碎石預設紫灰改土色。
- 測試：新增 tests/fx_recipes.test.mjs（名稱存在、禁用特效、身體類要 actor、render 沒有舊 vfx 呼叫）。全跑剩 7 個失敗都是房間佈局改動造成的回放基準（需要 `npm run goldens`，本代理沒有重生）。
- 還沒做：首領死亡慢動作／推鏡；預警依元素配色；mirage_fx 的聖庇連線與腳下色環仍是 canvas 線條（狀態標記，不算特效）。

## 房間佈局照規格（2026-11-30，背景代理完成）
- 7 個一般區域的房間池換成規格包原版房間 179 間（`room.spec_<房號>`，起點 7／戰鬥 134／商人 31／首領 7）；舊手做房間保留（舊存檔、圖鑑敵人預覽 `legacyRoomPools`）。詳細：**docs/ROOM_LAYOUTS.md**。
- 轉換器 `tools/import_spec_rooms.mjs` → `src/content/room_layouts/`（導航多邊形圖洪水填色、0.5 單位可走格、錨點、區段多邊形、房門方盒、寂鐘原傳送祭壇）。
- 模擬：可走格碰撞（world.js moveEntity／keepOnWalkable）、投射物撞深處的牆、BFS 流場尋路（敵人 walkToward、機器人）、區段戰鬥（進區段開戰關門、每區一組波次 `withSectionWaves`、全部清完才清房）、出口按 F。
- 畫面：`ground_grid.js`（主題地面＋邊界樹冠）、`room_fx.js`（房門／出口／傳送 pixelfx）、lighting 出口光；HUD「F 離開」。圖鑑「地圖」分頁依區域分組＋原版房間小地圖（`ui/room_minimap.js`）。
- 測試：新增 tests/spec_rooms.test.mjs；改了 flow（(10,10) 改成可走點）、stars_hooks（走進區段改用機器人 passive）的矩形房假設。**回放基準要重生**（`npm run goldens`：full_run_seed16、riposte_route_seed7 與 assets 重播會變；試錄兩個案例都能玩到結算且重播一致）。
- 假設與還沒做的列在 ROOM_LAYOUTS.md（鏡頭角度固定 0、首領前廳去掉、單向門沒做、支線／教學房沒轉、大房間的平衡沒調）。

## 目前狀態（2026-11-30，最新規格包：記憶／精粹、房間佈局、圖鑑、特效）
**使用者這輪要求**：最新規格包（`game_spec_pack 2`＝`game_spec_pack`，11-30 更新）把記憶、精粹做好；房間佈局照規格；圖鑑看不同地形房間、點首領看各招式；列出遊戲還缺什麼（目標 3A 商業品質）；首領扇形攻擊打下來沒特效必須處理；其他特效／打擊感不達標的列給使用者決定。
**使用者新規則**：**所有特效只能用 pixelfx（src/vendor/pixelfx），不要自製**（記在 memory）。使用者問「所有特效（記憶、精粹、攻擊、敵人）是不是統一作法」→ 答：不是（記憶／精粹走 skill_fx 配方＋自製粒子；敵人只有靛痕庭用 pixelfx，其他區域是自製塵土／環／光束；普攻刀光、投射物、死亡都是自製）。提議統一成一套 pixelfx 配方系統，**等使用者決定**。
- 規格包差異：11-29 之後只有終局首領（OATH_*.md、oath_flow_parameters.json、BOSS_PRIMUS.md）和必做清單整理是新的；敵人規格在區域包代理開工前就有。
- **扇形攻擊特效**（完成）：`src/render/area_hit_fx.js`（pixelfx：sword-slash＋鏡像刀光、ground-slam、元素圈），event_fx `area.hit` 與預警到期（visualOnly）都接；area.hit／telegraph 帶 element。pixelfx 鏡像（flip）是先鏡像再旋轉 → 角度要多加 π。
- **品質盤點**：`docs/QUALITY_AUDIT.md`（12 項特效／打擊感問題給使用者決定＋還沒做完的東西清單）。
- **圖鑑點招式看演示**（完成）：`src/run/codex_preview.js`（預覽世界、7 種情境、findEnemyMoves 背景模擬找每招第一次出現），main.js `actions.enemyMoves`／`previewMove`（重建同情境、快轉到出招前 0.6 秒），screen_codex 招式列可點（▶），重現不了的灰掉。首領 163 招中 109 招找得到（其餘要相位轉換等條件，三誓斷界者等代理做完再看）。特殊首領招式補名在 enemy_codex_text.js。
- **背景代理（進行中）**：
  - 記憶／精粹逐項核對 6 組（指南 docs/REQUIRED_AUDIT_GUIDE.md、工作表 docs/required_content_worklist.json＝tools/required_content_worklist.mjs）：A skills.js＋三角色技能檔、B heroes_more、C heroes_more_b、D memories_common_rare_a＋rare_b、E memories_epic_legendary＋essences.js、F essences_common_rare＋epic_legendary。結果寫 docs/batches/required_audit_<a–f>.md、tests/required_<a–f>.test.mjs。
  - 終局首領三相流程（OATH 五份契約）→ tests/oath_flow.test.mjs、docs/zones/special*.md。
  - 房間佈局照規格（導航網格→可走格、出入口、戰鬥區段、房門、尋路、地面畫法、圖鑑房間瀏覽）→ docs/ROOM_LAYOUTS.md、tests/spec_rooms.test.mjs。試做：room.0156 可走區 51×18 單位（遊戲原本房間 16×12），導航網格座標＝房間座標。
- **使用者決定統一所有特效**（「Yes, unify all」）：規格 docs/FX_PIPELINE.md（一份配方資料表 src/content/fx_recipes.js＋播放器 src/render/fx_player.js；vfx.js 只留預警與傷害數字）。使用者補充：要有變化、依說明做、手繪可以但要和 pixelfx 風格品質一致。已完成（見最上面「統一特效管線」）。
- 代理都完成後：整合審查、`npm test`、`npm run goldens`、瀏覽器目視、更新本段。

## 暫停點（2026-11-29 晚，使用者要求暫停並記錄）
- **6 個區域包全部完成**：礦潮穴、熔脊、霜燧峰（tier 1）、風桅群島（tier 2）、寂鐘原（tier 3）、特殊首領＋樞光庭（tier −1）。交接文件 docs/zones/*.md（special_*.md 每個特殊首領一份）。
- 特殊首領：三誓斷界者（樞光庭 開口環，18 招、轉階／適應／狂暴、純白之夢結局旗標）、晝蝕雙相者（Polaris）、暮顎吞誓者（Maw）、空殼巡獵者（Obliviax）、無晝引路者（Erebos）、曙核守望者（光元素）。**特殊首領的代理程式我沒審查**（只看它們的測試與報告）。
- 主線已接：特殊首領房 params.specialBoss → 遭遇換首領；spawnBoss 用 params.arena.center；zoneOrder 排除 tier<0；disableRoomModifiers；控制台 `fight <首領>`（roomEntry.devFight）、`zone <區域id>`。
- **測試**：goldens 已重生；最後全跑 466 通過、0 失敗（含 devFight 修正）。
- **還沒接（下次接手清單）**：
  1. 特殊首領的正常入口：寂鐘原首領後的「初始之夢」裂隙 → 樞光庭（advanceZone 覆寫，資料在 zone.pivotlight params.entry）；末日之口→Maw、獵人綁架→Obliviax、渡鴉／暮星織者 51% 介入→Erebos、輝光碎片→光元素、Jonas 房→Polaris（各 docs/zones/special_*.md）。
  2. session 結算：world.flags.ending==="pureWhiteDream" → 純白之夢結局；Polaris 戰後流程、Maw 祭壇旗標。首領靈魂祭壇：三誓／暮顎／雙相不出，其他隱藏首領獨特獎勵機率 1。
  3. ground.js 呼叫主題 paintFloor（樞光庭 8 片場地目前沒畫成環）；screen_map 特殊 3 節點座標重疊；樞光庭門廊門（params.primusDoor）。
  4. autopilot 依 e.hittable 過濾；平衡：機器人完整 4 區 0 勝（首領打到約 25% 才倒），數值照規格未改。
  5. CLAUDE.md 檔案地圖已有區域包的總說明，各 zone_*_*.js 細檔只列在 docs/zones/*.md。
- 使用者待回覆：精華品質要不要顯示成「%」。

## 目前狀態（2026-11-29，第 5 輪回饋＋敵人／首領／地圖）
**使用者這輪要求**：9 個小改動＋「敵人、首領規格都已補好，確認有讀到，然後把敵人、首領、地圖都做好」。另：記憶／精華的詳細能力使用者還在寫，**先不要改行為**；只確認讀到必做清單（之後會叫我照規格重做）。
- **必做清單**：規格包 `REQUIRED_CONTENT_CHECKLIST.md`＋`portable/required_content_manifest.json`（123 記憶＋55 精華）。178 項全部已在遊戲裡（依 sourceRef）。**名稱改成清單的原創名稱**（93 個，只改 locale 名稱鍵與幾處說明裡的引用）；息戰露依清單 projectRarityOverride 改 common。行為沒動（使用者交代）。
- **區域包架構**（docs/ZONE_PACK_GUIDE.md）：每區三個檔（content/batches/zone_*.js、sim/batches/zone_*.js、render/zone_packs/zone_*.js），已登記：darkcave、lavaland、snowmountain、sky、despair、special。ENEMY_AI 用 handlerTable 合併；assets.js 接 BATCH_ASSETS；ground／lighting／draw_world 讀區域包主題（地面色、樹冠或 paintCanopy、場景物件 props、環境光）；小頭目修改讀敵人 params.miniBoss。
- **一局的區域路線**：`run.zonePlan = planZones(content, seed)`，tier 0→1→2→3 每層抽一區（同層依規格資源順序 specOrder），某層沒有區域就跳過。舊存檔沒有 zonePlan → 用 params.order。
- **怪物縮放改用規格公式**（difficulty.js zoneScaling：Weak／Strong／Universal 三次式、各難度 Factor），對照 INK_ZONE.md 表格數值完全一致；區域資料不再寫 monsterScale。
- **運鏡系統**：sim/cutscene.js（startCutscene：鎖英雄＋無敵、全域 AI 暫停、可略過〔空白鍵／F，距結尾 0.5 秒內不可〕、結束後 0.7 秒恢復 AI，照規格 FOREST_ROOM_ENCOUNTERS）＋render/camera_director.js（鏡頭腳本 shots、縮放、電影黑邊、首領字卡、camera.cue 推鏡）。**每個首領登場自動 3.2 秒演出**（首領 params.intro 可覆寫，長度是假設）。演出中 HUD 淡出。
- **HUD**：可再按的記憶（處理器有 recast 且 state.recastUntil 未到）金框脈動＋「再按」標籤＋剩餘時間條；精華觸發（essence.proc 的 kind 對精華 fx.procKind）插槽閃；持續性記憶在玩家按下之外觸發（skill.fx 或帶 slot 的命中）技能圖示閃。
- **測試控制台** `~`：help、butcher、god、tp（自由傳送／指定節點）、debug（浮動選單：記憶／精粹／資源／升級）、gold、dust、give、up、heal、zone、boss、clear。src/ui/dev_console.js＋src/run/dev_tools.js（session.dev）。
- **圖鑑**：記憶依角色分組、其他依稀有度；精華依稀有度排序；敵人依區域（tier 順序）分組、首領排該區最後；選到敵人時小框內嵌預覽（敵人不會死、英雄繞圈引牠出招，首領會播登場運鏡）。
- **地圖**：直線、不寫節點文字（滑鼠停留有完整名稱）、房間修飾器用彩色徽章（獎勵金／祭壇紫／危險紅／增益青）、目前位置金色、可前往青色；標題旁顯示這一局的區域進度菱形。
- **問使用者**：精華升級＝品質（數值 × (1+0.01×m×品質)，品質是整數、顯示沒加 %）、記憶升級＝等級；規格（LootManager、BOSS_SOUL）也是這樣。等使用者確認要不要把品質顯示成「%」。
- **區域包完成 5／6**（各自交接在 docs/zones/*.md）：
  - 礦潮穴 zone.darkcave（tier 1）：灰絨掠翼、裂岩伏爪、幽晶碎核、霧尾潛行者、沉鐘守衛；首領洞燈司祭（＋迴聲幻軀，75／50／40% 解鎖招式，熄燈獵場全場變暗）；掉魂燈精華。
  - 熔脊 zone.kilnridge（tier 1）：裂焰行者、赤縫伏蛛、熔脈立柱、赤爐重拳、燎痕追跡者；首領赤燼泰坦（立柱護盾、噴焰、隕石、困難池 PowerBomb）；掉不熄薪火。
  - 霜燧峰 zone.frostflint（tier 1）：冰棱舞者、遊離晶簇、裂牙斧客、霜徑獵手、北境鐵誓；首領凜冬獵王（登場演出中吼叫、空襲、旋風、困難池八相冰刃雨）；掉極寒中樞。
  - 風桅群島 zone.windmast（tier 2）：折光奔影、逐光巨軀、藤縛雲軀、逐風幼影、墜星核心；首領暮星織者（2/3、1/3 換相位爆炸）。
  - 寂鐘原 zone.hushbell（tier 3）：裂隙穿行獸、躍棘甲蟲、灰針翅獸、裂囊奔鼠、囊砲重獸；首領裂冠地龍（規格原創名；翻滾＋石柱、孵化器、困難池咆哮）。
  - 主線補的共用掛點：bossDrop 可掉精華（帶 quality）、branchingMap 接受 tier、繪製器 pose.armorBroken／pose.flags（e.drawFlags）、e.alpha 半透明、world.flags.darkness 暗場、killEntity 的 e.onDeath、encounter 的 ENEMY_AI.onBossSpawn、機器人略過無敵目標、主題的草叢／光點／飄落物／光柱／光池／發光點、矩形主題道具影子位置。
  - 目視修正：風桅群島中央過曝（地面與光池調暗）、雲隙的方塊雲重畫成柔和雲絮；霜燧峰雪地略調暗。
- **平衡（機器人 skill 1，9 角色 × 3 種子，完整 4 區）**：0 勝。熔脊首領 15 死、風桅 5、礦潮 4、寂鐘 3；首領都打到約 25% 生命才倒。首領生命照規格（9600／10400／9200…），傷害主要來自大招（噴焰、黑洞、冰刃）。依使用者規則不改數值；flow 勝利測試改成只打暮穗林。之後可加強機器人對新招式的閃避。
- 特殊首領代理已完成（見最上面暫停點）。原本 6 個背景代理在做區域包（礦潮穴、熔脊、霜燧峰、風桅群島、寂鐘原、特殊首領＋樞光庭）。完成後要：整合檢查、ink_zone 測試改成不假設靛痕庭是第二區、重生 goldens、瀏覽器目視、平衡跑一輪、把特殊首領的入口掛點接到共用檔。

## 暫停點（2026-11-27，使用者要求暫停）
- 幻膚（GameMod_MirageSkin，6 種怪物詞綴含妄念）由背景代理實作完成（src/sim/mirage_skin.js、src/content/mirage_skins.js、tests/mirage_skin.test.mjs），寫進度紀錄時被暫停；主線尚未目視檢查與整合審查。275 項測試全過。下次接手：先看這三個檔案、在瀏覽器確認詞綴外觀，再確認清明之星是否已啟用。

# 進度紀錄

> 每完成一個階段就更新。新對話／compact 後先讀這裡與 PLAN.md。

## 幻膚 Mirage Skin（2026-11-27，背景代理）
- **規格結論**：`GameMod_MirageSkin` 每局都有（GameSettingsManager 自動加入、DewPersistence 舊檔補上），單人機率依區域索引 0%／0.5%／2%／10%／15%／20%，索引 ≤2 的池只有迷惘、堅殼只在索引 ≥9 出現 → 本作兩區照規格幾乎看不到。
  **本作設計**：改成整局選項 `run.mirageSkin`（只有開才寫進 run；舊存檔沒有＝關），困難／夢魘預設開、選角畫面可切換；開啟時第一區用規格索引 3（10%，迷惘＋一個 tier 0）、第二區用索引 9（20%，兩個隨機、六種都可能）。房間修飾器加機率照規格（墜星／艱難戰鬥 +10%、強敵試煉 +25%、獵殺 Clamp01(0.1×(等級−3))）。要改回「永遠開」只要改 `MIRAGE_RULES.defaultOn`。
- 新檔：`src/content/mirage_skins.js`（kind "mirage"，registry KINDS 加 mirage）、`src/sim/mirage_skin.js`、`src/render/mirage_fx.js`、`tests/mirage_skin.test.mjs`（12 項）。文字在 locale.js `mirage.*`。
- 共用：生命上限 ×0.35、護盾＝原生命 ×1.75、不可阻擋；護盾破 → 幻膚消失、生命上限恢復（比例不變）、暈眩 1 秒。只對一般怪（非首領／小頭目／次級）；召喚物、純夢雕像、遙憶幻影傳 `createEnemy(..., { mirage: false })`。亂數用房間種子衍生的獨立流（沒開時不碰 world.rng，普通難度重播不變）。
- 六種：堅殼（只有護盾）、迷惘（拋物線飛彈 0.7 AD；打中給迷惘：近戰 +30／遠程 +90 層，治療 −層數%）、忘語（減速變大穿牆的球，最大生命 5%→25%；封語 3 秒＝Q/W/E/R 不能放）、重壓（1.5 秒蓄力爆開 0.35 AD；打中暈 0.75 秒）、碎岳（停下踩長條震波 0.3 AD；擊退 2 格、打碎護盾＋暈 0.75 秒）、聖庇（5.5 格內最多 8 隻怪「庇護」＝免疫傷害，7 格斷線）。
  **假設**：爆炸／震波的形狀大小（規格碰撞體不在資料裡）、遠程英雄＝普攻 rangedBasic。
- 掛點：createEnemy 結尾擲骰；stepWorld 敵方 tick `tickMirage`；combat.js（庇護免傷、護盾破碎、怪打到英雄、heal 的迷惘減少）；hero.js（封語）；run.js roomSetup `mirage` 設定、newRun `mirageSkin` 選項；select 畫面開關；HUD 狀態列（迷惘 n%、封語）；圖鑑敵人頁列出六種；`__db.mirage(id?)` 除錯。
- **清明之星**啟用（`starIgnoreDelusion`）→ 星座 305／305 全部可裝。阿瑞娜「定論」與淨域照規格解除迷惘。
- 畫面：怪物染幻膚色＋腳下細環＋頭上菱形、護盾條（幻膚色）、預警色 `mirage`（粉紫）、聖庇金色連線、迷惘飛彈拋物線、迷惘時畫面邊緣泛粉紅；瀏覽器目視過六種（換掉像人形的 hit-flash、太亮的 mana-burst）。
- 獵人（伏擊）先算獵人加成再擲幻膚；清明之星冷卻與碎岳冷卻在房內換配裝時保留。新增困難整局錄製→重播（含遭遇中重新整理）一致的測試。
- 未做：幻膚事件沒有專屬音效；機器人（autopilot.js）不知道庇護中的怪打不動、封語時不能放技能。
- 275 項測試全過；基準未重生（普通難度不受影響）。困難機器人 4 種子跑完無例外（每局約 8–15 隻幻膚怪）。

## 精華 run 層＋星座開放（2026-11-27 晨，背景代理）
- **精華跨房狀態 gem.state**：applyEssences 第 6 個參數 `gem`（uid、slot、index、state、entry）；state 依 uid 存 hero.gemState → session syncPersist（提交／清房／出房）寫回 run.gemState → heroSetupOf 帶回。御暴冠（暴擊次數）、虔信燈（層數）、同行紀・未完（擊殺數）改成整局保留。
- **清房才寫回的收穫**：world.stats.gemQuality[uid]（血契珀永久犧牲、引路針充能、同行紀成長）、world.stats.ingredients（廚藝香）→ 新檔 `src/run/gem_effects.js` applyClearGains。遭遇中重開不會重複。
- **進房／進新區**（gem_effects.js）：遠途籌替同槽另一顆 +10（第一次抵達戰鬥／首領房，重打不重複）；贈禮花售價（精華欄位 sellGold／sellPerWorld，sellValue 讀）；廚藝香料理鍋＝商人旁兩顆選項珠（source "cooking"，屬性記 run.chaos）；
  引路針：第一次裝上→詛咒「惶惶」（run.curses，最大生命 −25%，sim 與 heroMaxHp 共用 gemMaxHpMultiplier）、身上沒有了進房解除、小頭目 +50／首領 +100、滿 500 充能；引路針・滿：進房在 3–5 步外標「北極星的指引」（roommod.guiding_rift），清掉那房給獨特記憶（**本作設計**，規格是北極星首領）。
- 贈禮花破碎 → 品質 10 的黯裂扣、新 uid，事件 quiet（不在戰鬥中重建英雄）。placeHeld 保留精華額外欄位（欄位順序不變）。
- **星座開放 13 顆**（41 → 28 unavailable）：命運交易、太初之星、序亂之星、淨口之星、買賣藥香、故人之禮、敲礦、富礦、初霜、知識之書、我們的故事、金屬晶、拆祠。掛點：room_props.js（混沌選項數／金幣、雙混沌、末日之口折扣與保護、崩解夢塵；都是一行呼叫 star_effects.js）、run.js（拆解、placeHeld、首領／小頭目）。
- 新測試 tests/gem_effects.test.mjs（12 項，含 session 跨房／重打）。240 項全過；用「掛點全關」的副本比對兩個重播的存檔雜湊序列＝完全相同（預設路徑不變）。基準在途中被另一個代理重生過（召喚物）。
- 剩下：28 顆星（18 顆要改技能／召喚物處理器、迷惘、白金幣、貓、地圖迷霧、打商人、隊友、召喚物擊殺金幣）；hud.js 的末日之口 F 提示價格沒套淨口之星折扣；引路針唯一來源是昇華祭壇（傳說→獨特）；料理鍋／引路針任務在地圖與 HUD 沒有專屬圖示（用選項珠與節點修飾器名稱）。

## 收尾決策（2026-11-27）
- 星座 304／305 可裝：新增「貓之友」（商人身旁的貓，每次造訪摸一次；本作設計）、「敲竹槓」（商人房生成看不見的商人身體，每下 4 金幣、上限依等級；金幣經 world.flags.runGold 直接進 run）。只剩「清明之星」：妄念（Delusion）只出現在本作沒有的區域／模式（GameMod_MirageSkin、Primus、Polaris），沒有來源。
- **決策（本作設計，依 /goal「可依試玩調整」與使用者「平衡照規格」）**：
  - 靛痕庭維持第二區（本作只有兩區；縮放用區域索引 1）。
  - 機器人遠程改成在理想距離繞圈橫移（不站樁）；之後 6 種子：女武神、赤鐵 5/6，寒鑄、鉚影 4/6，伊芮、星屑、輕語 3/6，硝徑、綴頁 2/6（31/54）。
  - 角色數值一律照規格不改。（改機器人前）6 種子實測（最佳機器人、普通）：女武神、赤鐵、寒鑄 5/6；伊芮、星屑、鉚影 3/6；綴頁、輕語 2/6；硝徑 1/6（都打到靛痕庭首領狂暴後才倒，差距主要是機器人不會玩遠程）。伊芮實測中等，不加強。
  - 殉光、燼環照規格（已處理）。

## 星座收尾（2026-11-27 上午）
- 305 顆星 302 顆可裝（剩：清明之星＝沒有「妄念」狀態、貓之友＝沒有貓、敲竹槓＝商人不是可攻擊實體）。技能掛點 skill.params.star.*（沒裝星＝undefined、行為不變）；召喚物＝「盟友」（本作設計）；白金幣刷新商店（run.refreshShop）。
- **地圖迷霧**（規格 ZoneManager）：只顯示走過的、相鄰的與首領節點，其他顯示「?」虛線圈；src/run/map_fog.js（只影響畫面）。修好幾顆從來沒生效的星（收割一槍、斷鏈、火心、群護、犬群之力）。
- 260 項測試全過，基準重生；機器人 2 種子 × 9 角色 10/18 勝，無崩潰。

## 接觸表目視（2026-11-27 上午）
- 用瀏覽器把 120 個主動記憶的命中瞬間畫成 6 張接觸表（每張 20 格）逐一目視。修掉：烈陽砸（hammer-smash 轉向後變直立光柱、蓄力 spirit-flame 是高火柱）、浴陽（big-explosion 太大太亮）、霜擋與連環壁（護盾泡泡過亮成白團 → divine-shield 發光上限 0.1、羽毛泡淡化）、霧遁與影行（毒霧被拉成一條橫槓 → 暗影火焰）、凍痕（status/frozen 把英雄變成白色冰人 → 腳下冰刺）。其餘 110+ 個可讀、不擋視野。
- 盾心卸下照規格回填生命（裝備時存比例，session commit 回填）。末日之口提示價格含星座折扣。殉光照規格（犧牲可致死、陣亡時爆炸 +150%；機器人血量 60% 以上才放）。燼環照規格固定空心環（技能測試讓敵人站在環帶上）。

## 晨間再一輪（2026-11-27）
- 芒童、熔心龍改成真的召喚物（heroes_more_summons.js 擴充：stationary、hover、dieOnUnequip…），新精靈 src/render/sprites/summons.js（發光童子、熔核幼龍）。
- **特效亮度普查**：瀏覽器逐一預覽 120 個主動記憶，量命中後畫面「亮像素比例」；中位數 1.4%，只有冥衝 14.6%、巨噬 12.4%（全畫面閃白 impacts/impact-frame）→ 禁用並換掉，降到 ~2%。其餘 ≤5%。迎刃要被打才觸發（預覽無命中屬正常）。
- 首領靈魂祭壇（規格 BOSS_SOUL.md）：非最後一區的首領倒下後出現；使用＝升級一件配裝（精華依品質加權 +80、否則記憶 +1 級；規格是玩家選，本作加權隨機）＋金幣夢塵，10% 掉首領專屬記憶（森林：狂爪 skill.hysteria，zones.js bossDrop）。
- 跨房保留：永久屬性 run.permStats（歸炬 AD/AP、寒衝與積霜楔最大生命、獵首牙）；技能狀態 run.itemState（技能資料 persistKeys：屠刃 amp、金爆 mult；session syncPersist 寫回、hero.js 讀）。permStats 不觸發重建英雄（避免打斷寒衝衝刺）。
- 機器人：避開持續危險地面（world.hazards：箭雨、落地矛區）。平衡 9 角色 × 4 種子 17/36 勝，每個角色至少 1 勝。
- 目視抽查新特效（焚柱、躍光鏈、斷罪巨劍、霜暴、淵核）：無光柱、無道具圖、無長時間白屏。228 項測試全過，基準重生。
- 剩下：3 顆星缺系統（見上）、精華 gem.state（御暴冠、虔信燈）、引路針／廚藝香／贈禮花售出、精華品質變更（血契珀、遠途籌）。

## 早上驗收前的接手清單（2026-11-27 晨）
**最後一輪驗證（顯示層）**：瀏覽器跑 full_run_seed16 重播（兩區、22 房、勝利、與基準一致、主控台無新錯誤、音效啟動）；164 個記憶的預覽逐一跑 300 tick 無例外；特效配方機械篩查後禁用 19 種擋視野／畫道具／把角色變石頭冰塊的 pixelfx（BANNED_PFX）並替換；配方發光上限 0.45、一次性 >3 秒特效自動 2.2 秒淡出（skill_fx.js）。226 項測試全過。
**已照規格處理**：殉光、燼環。**決策已定（見「收尾決策」）**。
**下一步（自動迭代時依序做）**：
1. 新內容的特效目視（約 170 個新記憶／精華配方沒在圖鑑預覽過；部分召喚物攻擊光太亮遮住精靈，例如輕語葉犬）。
2. 遠程／召喚角色的機器人（星屑、綴頁、輕語）與平衡實測。
3. run 層永久加成：歸炬／屠刃／金爆、寒衝、霜楔、gem.state（御暴冠、虔信燈…）、精華品質變更（血契珀、遠途籌）。
4. 首領魂祭壇（森林首領後掉獨特記憶，例：狂爪）、獨特精華來源、引路針、廚藝香、贈禮花售出。
5. 芒童／熔心龍精靈、商人攤位數、heroMaxHp 算特質最大生命、tickCharges maxCharges 1。

## 靛痕庭＋圖鑑內嵌預覽（2026-11-27 夜）— 完成
- **圖鑑特效預覽改內嵌**（使用者要求）：選到記憶就在詳情裡的小框播放，不切畫面。main.js 第二個 renderer（createRenderer 的 box 模式），screen_codex 的 `.cx-preview` 小框。
- **靛痕庭（第二區）**：`src/content/enemies_ink.js`（5 敵人＋2 首領，照 docs/spec/INK_ZONE.md）、`src/sim/enemies/ink_enemies.js`（AI＋共用：predictHero、predictionStrength、pullTo、persistentZone、跑位）、`ink_bosses.js`（相位：死亡攔截、65% 解鎖大招、35% 狂暴；A 踏弧／聚線重印／刻輪光掃／疊掌印／裂岩列／封印崩解安全圈；B 斜鋒步／曲線掠步／束線刺／落礫錘／懸鋒／折光列陣）；zone.inkcourt（order 1、縮放用區域索引 1：HP×1.47、首領×1.488、傷害×1.389——**假設：本作接在森林後**）；7 間 ink 房（theme "ink"：靛色石板、墨漬、冷色環境光）；首領 50/50 由房間種子擲；小頭目 HP 改照規格「(基礎+1300)×倍率」。
- 機器人：會跑進安全圈、躲刻輪光掃。修了一個真 bug：指引祭壇擺在祭壇上會搶走 F 鍵（道具改避開祭壇 3.5 格、互動取最近）。
- 精靈：`src/render/sprites/ink.js`（照 ink_boss_briefs 剪影色盤）；新事件特效（enemy.blink、ink.phantom、ink.zone、boss.sweep 旋轉光楔、boss.sealStrike…）在 event_fx；renderer 新增 sustains（每幀持續效果）。
- 2 區完整一局：機器人 4 個種子 2 勝（敗在靛痕庭首領）。87 測試通過，基準已重生（原因：一局變兩區）。
- 靛痕庭修飾器完成：祈願祠（累計 5 次 → 雙首領：A 半血時 B 進場、兩者 72%，一方倒下另一方狂暴）、小魂祠（run.smallSoul 層數，普攻命中追擊，離區清除）、黑雨（combat.js）、墨擊（room_mods tick）。首領相位改在 preUpdate 每 tick 檢查（受傷當下進相位）。tests/ink_zone.test.mjs（9 項）。
- **地圖星圖風格**完成（screen_map.js 重寫＋style.css「星圖」段）：星空底、曲線連線、線條圖示、目前位置青光、首領紫菱形、圖例。只改外觀。
- 又開兩批背景代理：stars_more（角色專屬星＋剩下的通用星；擁有 stars.js、sim/stars.js、star_board.js、run.validStars）、roommods_more（其餘約 45 種房間修飾器；整合期間擁有 run.js／session.js／encounters.js／draw_world drawRoomProp／hud／event_fx）。**主線在它們跑完前不要改這些檔案。**
- 批次 stars_more 完成：305 顆星（通用 63＋角色專屬 242），264 可裝、41 標「unavailable」（缺系統）；星座盤 4 欄（含 F）、每角色上限、玩家檔案改 starsByHero。新檔 src/run/star_effects.js。已知：tickCharges 不處理 maxCharges 1（stars 用輪詢繞過）、商人只有 4 個攤位、heroMaxHp 沒算特質給的最大生命。
- 批次 roommods_more 完成：18 種修飾器（伏擊、遙憶、純夢、逆印、亂時帷、扭曲力場、星塵遍地、各種祭壇、迷憶石→墜星、混沌／腐化混沌祭壇、選項珠）；新檔 src/run/room_props.js；只在沒有的區域（15）／區域 2+（5）／缺系統的跳過。
- **整合完成（2026-11-27 凌晨）**：
  - 處理器總表改用 `src/sim/handler_table.js`（Proxy 查找時合併本體＋批次，跟載入順序無關；修掉腳本同步建局時精華處理器不存在的崩潰）。
  - 掉落稀有度照規格表（run.js LOOT_RARITY、rollSkill(high)／rollEssence(minRarity→High 表)；獨特不掉落；tests/loot.test.mjs）。
  - `src/run/run_events.js`：歸炬銷毀、赤冥槍換高稀有記憶、精華 break／consume／killProgress、永久屬性 run.permStats（heroSetup→createHero、heroMaxHp）；world.huntLevel；tests/run_events.test.mjs。
  - 殘留指引光環照規格回復強度遞減（之前恆 ×3，靛痕庭弓手打不死）。編輯面板按鈕依祭壇（升級／餵食／昇華／重鑄＋單位）。機器人：劫火隕星不炸自己。
  - 226 項測試全過，基準重生（原因：大量新內容改變掉落與地圖修飾器）。
  - 平衡（最佳機器人、普通、兩區完整一局）：9 角色 × 4 種子 15/36 勝（女武神、赤鐵 4/4；星屑、綴頁、輕語 0/4——機器人不會玩遠程／召喚，人類待測）。掉落改規格表後裝備變弱是主因之一。
- **（已完成，見上）原整合待辦**：
  1. 掉落稀有度（規格 LootManager.json）：一般表 傳說 0.0125（精華 0.015）／史詩 0.135／稀有 0.3／其餘常見；High 表（高稀有祭壇、小頭目）傳說 0.075／史詩 0.35／稀有 0.575；獨特 0（只從特殊來源）。抽法：一個亂數，累積門檻嚴格小於。rollSkill／rollEssence 改用。
  2. world.flags.consumedSkills（歸炬）→ 從 run.equipment 移除；crimsonLanceLodged（赤冥槍）；essenceEvents（killProgress／break／consume／statGain）。
  3. roomSetup 傳 huntLevel 進 world（忘咆）；獵人生成標 hunter:true（獵首牙）。
  4. run 層永久加成（歸炬、屠刃、金爆、寒衝、霜楔、gem.state）。
  5. 機器人：劫火隕星別炸自己。重生基準、平衡、瀏覽器檢查。
- 批次 memories_rare_b 完成（28：稀有 11、傳說 10、獨特 7）。待整合（run 層）：**歸炬的記憶銷毀**（world.flags.consumedSkills 要從 run.equipment 移除，否則每房一次免費復活）、歸炬／屠刃／金爆的永久加成、忘咆讀 world.huntLevel（roomSetup 要傳）、芒童／熔心龍沒有精靈、rollSkill 依稀有度加權、狂爪是森林首領魂專屬掉落（首領魂祭壇未做）。已補 .r-unique 顏色。
- 批次 heroes_more 完成：伊芮 hero.iren（Aurena）、綴頁 hero.leafstitch（Bismuth）、輕語 hero.mosswhisper（Nachia）＋召喚系統（src/sim/batches/heroes_more_summons.js，type "summon"）。已接：素材綁定、召喚物繪製、召喚物受擊不閃紅、機器人暖裂／銅芒血量門檻。待決定：燼環（規格空心環）前 3 擊改由內向外擴、伊芮單人偏弱（規格數值未改）。
- 批次 essences_common_rare（34）、essences_epic_legendary（49）完成。修好全域 bug：emit() 的資料 kind 會蓋掉事件名稱（精華、掉落、首領大招橫幅的特效／音效從來沒播過）→ 改放 subKind。贈禮花破碎改成 essence.0001；精華掉落池排除 excludeFromPool。
  - 待整合（run 層）：world.flags.essenceEvents（killProgress／break／consume／statGain）、每顆精華的跨房狀態（gem.state）、引路針、廚藝香、獵人旗標 hunter:true、寒衝與霜楔的永久最大生命、精華品質變更。
- 批次 memories_epic_legendary 完成（史詩 22 個，sim 拆 _a/_b；交接 docs/batches/memories_epic_legendary.md）。
  - 待整合：赤冥槍（CrimsonLance）的「銷毀記憶＋首領獎勵」要在 session 讀 world.flags.crimsonLanceLodged（roommods 批次完成後做）。
  - 待使用者決定：殉光（FinalExplosion）低血時犧牲不致死又必得 +150%，要改回規格（可致死）還是拿掉加成？機器人會對附近放劫火隕星把自己炸到 1 血暈 3 秒（autopilot 待調）。
- 批次 heroes_more_b 完成：赤鐵 hero.emberanvil（Vesper）、星屑 hero.cinderloom（Yubar）＋現有四角色 6 個額外特質（本作分配）；素材綁定已加。限制：寒衝的永久最大生命只在當房（需 run 層儲存）。
- 批次 memories_common_rare_a 完成（23 個記憶；交接 docs/batches/memories_common_rare_a.md）。待目視：scifi/tractor-beam、status/petrified、spawn/shatter-death 的配方大小方向。掉落池已排除 excludeFromPool。
- 結算熟練度完成（`src/run/mastery.js`＋結算畫面熟練度條；tests/mastery.test.mjs）。批次處理器合併改成「最後合併、循環 import 時延到微任務」（避免批次檔 import essences.js 造成 TDZ）。
- 首領 pool 1 完成（`src/sim/enemies/ink_bosses_hard.js`：A 燧光步／煙返扇／合紋拳／奔燧，B 雙鋒迴手／短影移／背切影／返矛印；困難／夢魘使用——假設：規格是每輪部分區域）。投射物支援負加速度（minSpeed）。首領稱號各自（enemy.<id>.title）。靛痕庭樹冠墨色、墨漬改半透明。
- **規格內容補齊（夜間，背景代理並行）**：批次架構 `src/content/batches/*.js` ＋ `src/sim/batches/*.js`（index.js 自動合併資料、文字、行為驗證、特效配方、處理器），規則 `docs/BATCH_GUIDE.md`。7 批：memories_common_rare_a（常見 10＋稀有 13）、memories_rare_b（稀有 11＋傳說 10＋獨特 7）、memories_epic_legendary（史詩 22）、essences_common_rare（34）、essences_epic_legendary（49）、heroes_more（奧蕾娜、俾斯麥、娜琪亞）、heroes_more_b（薇絲珀、尤巴＋現有四角色剩下的專屬技能；唯一可改 heroes.js 的批次）。各批交接在 `docs/batches/<批次>.md`。完成後要做：素材綁定（新角色 heroFigure look）、掉落依稀有度加權、重生基準、平衡、瀏覽器檢查。
- 使用者睡前指示（2026-11-27 夜）：**把規格資料夾裡有的全部做進遊戲**（沒有完整行為規格就照已有的推測，自己的設計要標「本作設計」）；**地圖畫面外觀改成星圖風格**（參考圖：深藍紫星空、細線連接、圓形節點圖示、目前位置青色發光、首領菱形；只改外觀不改邏輯）。

## 第四次回饋（2026-11-27）— 完成
使用者回饋：商店不能賣、不能拆解記憶精華、記憶特效濫用同一個（聖光柱擋視野）、非斬擊卻用斬擊、要依名稱描述挑 pixelfx、預覽分頁要靜音。
- **賣出／拆解**：原本只能賣「手上」的、拆「地上」的（F/G 在真的商人房測過是正常的），配裝中的沒辦法處理。新增 run.js `dismantleEquipped`／`sellEquipped`（target：skill／essence／held），session.edit 的 `dismantle`／`sell` 操作；編輯面板每個物品有「拆解 +N」「賣出 +N」按鈕（賣出只在商人房），按一下變「確定？」再按才執行；商人旁沒拿東西時提示「按 Ctrl 開編輯面板賣出」。測試：flow「編輯模式：拆解…」「真的商人房：F…G…編輯面板賣出」。
- **特效**：光柱來源是通用架式特效（arcane/magic-circle-cast 有光柱＋holy/halo＋閃光），所有架式記憶共用。改成「特效配方」：`src/content/skill_fx_recipes.js` 每個技能依名稱與說明挑 pixelfx（可混合；at／turn／fit／life…），載入時合併到 def.fx.pfx；`skill_fx.js` 先播配方再退回通用表；投射物 `proj`（pixelfx 跟著飛並轉向）、命中 `hit`；精華 `ESSENCE_FX`（procKind 對 essence.proc）；迴刃每段改 melee/spin-slash；fx_bridge 改成按需載入＋preload＋skip＋跟隨轉向；循環特效預設 0.6 秒結束。禁用清單 `BANNED_PFX`（光柱、冰磚、moves/* 等）在 content_rules 檢查。新測試 tests/skill_fx.test.mjs（檔案存在、禁用、主特效 ≤3 個技能、非斬擊不用斬擊、精華 procKind 有事件）。瀏覽器逐一看過：霜牙（爪痕）、凝霜扇（寒風錐）、裂冰踏（地裂）、黯樁（刺＋暗影手）、燼口砲（噴火）、凜決（雷鳴環，無光柱）、斷潮（腳下漩渦）、墨釘（紫色長釘飛行）、迴刃（旋斬）、霧遁（紫霧）。
- **靜音**：`?mute=1` 網址參數；CLAUDE.md 規定 Claude 的預覽一律開。
- 87 項測試通過（模擬未變，基準不用重生）。
- 下一步：PLAN 20（墨境實作，照 docs/spec/INK_ZONE.md；區域索引採 1＝森林之後，假設）、21（角色專屬星）。

## 目前狀態（2026-11-27）— 第二版進行中（階段 6、7、8 完成；11 第一版完成）

> **壓縮後接手：先讀本節「接手清單」，再讀 docs/PLAN.md 第二版與 docs/spec/*.md。**

使用者回饋（2026-11-27）：要照規格（敵人、角色、技能／精粹）、技能可替換＋精粹插槽、鏡頭穩定、普攻不影響移動、角色更多、UI 商業級；做完沒回覆就自己繼續迭代；壓縮後要能接手。

### 已完成（有測試或已驗證）
- 階段 6：普攻／招式不影響移動；鏡頭在 tick 上跟隨＋整數像素對齊＋一般命中不震（實測 0–1 像素漂移）。
- 規格研究存檔：docs/spec/HEROES.md、ENEMIES.md、SKILL_SYSTEM.md、SKILLS_ESSENCES.md。
- 階段 7（規格敵人）：content/enemies.js（規格數值、MINIBOSS_RULES）、sim/enemies/{common,basic_enemies,riftcrown,index}.js 重寫（AI 決策週期、磐鉗、榆槌不可阻擋＋狂怒、首領普通／困難池）、content/zones.js（spawn_Forest_Default）、run/encounters.js、run/difficulty.js、sim/encounter.js（人口判斷）、mapgen 小頭目修飾器、run.difficulty。combat 測試已改規格版並通過（當時）。磐鉗精靈 paintSlatepincer、跳躍／狂怒／小頭目特效已接。
- 新檔：src/render/icons.js（程式像素圖示 iconUrl({shape,hue})）、src/render/sprites/heroes.js（九位角色外觀 HERO_LOOKS＋paintHeroFigure，**尚未接到 draw_world**）。

### 階段 8 核心已完成（Node 端，2026-11-27）
- **技能槽＋精華的資料模型與流程**（`src/run/run.js` schema 2）：run.equipment {slots q/w/e/r, gems 每槽 3, identity, movement}、run.items（節點 → 地上物品）、run.shrines、run.held、run.dust、run.rewardQueue、run.uidSeq、run.usedNodes。
  - 祭壇佇列照規格：首次 [技能,技能,無,無]、之後 [技能,精華,無,無]，房間 RNG 洗牌（onRoomCleared）。
  - F：撿最近的地上物品（1.6 格）→ 否則用祭壇（0.5 秒後掉物品）→ 否則營火／林間祠（useNode）→ 否則手上有東西就放下。G：拆解最近的地上物品（或手上的）。拿著東西時按技能鍵＝放進那個槽（不施放）。
  - 撿取規則：技能 → 自己類型空槽 → Q→W→E→R 空槽 → 全滿拿在手上；精華 → 同種合併 max(a+b,max+1) → 否則拿在手上。換下的技能掉地上；拆解夢塵公式照規格。
  - 編輯操作 `session.edit(op)`：swapSkills、swapGems、unequip、place、dropHeld（腳本可用 step.ops 重播）。
  - 每次變更＝`commit()`：紀錄＋rebuildHero＋存檔＋同步 world.loot。
- **session.js** 重寫（無 offer view）；**save.js** SAVE_SCHEMA 2、v0/v1 存檔讀取時清楚拒絕「舊版存檔（配裝系統已改版）」；validateRun 檢查配裝、插槽、地上物品、uid、loot RNG。
- world.js：world.loot（session 同步，顯示與機器人只讀）、miniBossDrops、重新整理後已清的戰鬥房直接開門；encounter.js 清房後出口不再等祭壇。
- commands.js 位元加 w=32、e=64、dismantle=128（舊位元不變）；input.js：右鍵=q、Q=w、E=e、R=r、F 互動、G 拆解。
- 機器人：用祭壇、撿物品、拿著技能放 E 槽、精華放第一個有空插槽的槽（否則拆）；施放撿來的 W/E 技能；首領放射飛彈時退到 7 格外；投射物危險判斷改成「沿飛行方向的橫向距離」（舊的角度判斷漏掉擦邊彈）。
- 測試全改新流程：flow（佇列、祭壇一次、撿取、合併、替換＋拆解＋重新整理、編輯操作、勝利／死亡、壞檔與舊版檔）、assets（只加資料的新精華 → 撿起 → 放 Q 槽 → 躍刺傷害提升）、replay（案例 riposte_route_seed7 改為 picks 刺擊＋迎刃＋先鋒、走最右路）。**33 項全過**。
- **基準已重生（2026-11-27）**：原因＝獎勵流程與存檔格式整個改版（舊 offer 流程刪除）。兩個案例都打到首領勝利。

#### 本階段的假設（規格沒寫明）
- 拿著東西時「按技能鍵＝放進該槽」；F 在沒目標時把手上的放下；走出房間時手上的自動放回地上。
- 小頭目掉落（稀有以上精華）延到**清房後**才落地：清房前不改存檔，遭遇中重開才會跟原本一致。
- 玩家換下／卸下／放下的物品標 `fromHero`（機器人不會再撿回去；存回槽時去掉）。
- 營火：回復 40% 最大生命（每個營火一次）；林間祠：付 20% 最大生命換一個稀有以上精華（掉在祠旁）。
- 抽技能池：常見技能＋本角色 Q/R 候選，排除已裝備的；精華稀有度 70% 常見／30% 稀有，品質照規格範圍取 10 的倍數。

### 階段 8 收尾＋階段 11 第一版（2026-11-27）
- **rebuildHero 修正**：保留同一個實體 id（敵人目標、追蹤彈有效）；冷卻／充能／技能 state 跟著技能 uid 走（交換 Q↔R 不重置凜決冷卻）；迴避充能不會因提交回滿；配裝 JSON 沒變就不重建（session.equipKey）。新增 2 個測試。
- **機器人重大 bug**：讀迴避充能的位置錯（skill.state.charges → 應為 skill.charges），之前機器人從來沒衝刺迴避。修正後 14 個種子全勝。
- **地上物品座標量化 1/16 格**：Node 與 Chrome 的 V8 三角函數會差 1 ulp，原始浮點座標讓瀏覽器重播的存檔雜湊不一致；量化後兩個案例在瀏覽器以同一 harness 驗證一致。
- 基準重生兩次（原因：機器人迴避修正、物品座標量化）。**npm test 35 項全過**；瀏覽器 `?replay=full_run_seed16&assets=alt`、`?replay=riposte_route_seed7&assets=missing` 都「✔ 一致」。
- **瀏覽器開機**：main.js（展示用配裝 demoEquipment、示範戰鬥新波次格式、刪 claim/offer、重播帶 picks/difficulty/ops、Ctrl/Tab 切換編輯、編輯時滑鼠留給介面）；draw_world（drawSword 用 arcDeg、祭壇依 world.loot.shrine 畫且分金／青、地上物品漂浮＋稀有度光柱、手上物品浮在頭上）；props.js paintGroundItem／paintShrineCore／RARITY_COLOR；lighting 物品光；event_fx＋sfx 新事件（shrine.appear/use、item.drop/pickup/dismantle、loadout.change、campfire.rest）；fx_bridge 0 大小畫布防護。
- **UI 拆檔重寫**（src/ui/）：ui.js 總管、screen_title/select/map/results/pause、hud.js、edit_panel.js、item_view.js、loadout_strip.js、dom.js；style.css 全面重寫（暗金面板、稀有度色、技能列 conic 冷卻、插槽菱形、說明卡）。input.js 匯出 KEY_LABELS。所有新文字進 locale.js（舊三選一字串已刪）。
  - 選角：每槽各選技能（圖示＋說明）、難度（普通／困難）、其他八位角色顯示剪影「尚未甦醒」。
  - HUD：迴避＋Q/W/E/R（每槽 3 插槽）＋被動、充能點、冷卻扇形、夢塵、地上物品說明卡（F 撿起／G 拆解＋夢塵數、同種精華顯示合併後品質）、手上物品卡（左下）、祭壇／營火／林間祠提示（林間祠寫明付 20% 生命）。
  - 編輯面板：拖曳交換技能／精華、右鍵卸下、手上物品點槽放入；以真實 DOM 事件驗證（右鍵卸下、拖曳 Q↔R）。真實 E 鍵把手上技能放進槽 3 也驗過。
- 文件已更新：README（按鍵、流程）、ACCEPTANCE（案例 1、3、5、腳本格式）、ARCHITECTURE（技能槽與精華、亂數流、存檔 v2）、CLAUDE.md 檔案地圖、assets/audio/README（shrine、pickup 音效鍵）。

### 審查後修正（2026-11-27，同日）
- 戰鬥中換裝測試（守鋒／先鋒權各一）：換裝後被動、荊環光環（延遲效果）、傷害都正常；冷卻跟著技能走。共 **36 項全過**。
- 不再假設技能在固定槽：機器人用 `skillBy(行為)` 找躍刺／凜決／迎刃；凜決架式光圈與符文圈改看任何槽的凜決。
- 常見技能與精華的畫面／音效：skill.strike（扇形、直線、圓形）、bomb.throw/explode、spin.tick、essence.proc、墨矢投射物、各技能施放音。
- rollEssence 修正：原本「常見」那一擲會抽到所有稀有度（實際稀有率約 55%）→ 現在常見 70%／稀有 30%。
- 拿著精華按到插槽已滿的槽 → loadout.denied 事件（橫幅＋音效），不再無聲失敗。
- 畫面浮字、按鍵名稱、標題按鍵說明都移進 locale.js（fx.*、key.*）。
- tools/balance.mjs 改新 API（picks）。PROGRESS 底部舊檔案地圖刪除（以 CLAUDE.md 為準）。
- 基準重生（原因：機器人找技能方式、掉落稀有度修正）。瀏覽器重播 alt 仍「✔ 一致」。
- **平衡發現**（`node tools/balance.mjs 4`）：完美機器人 100%；閃避 75% 的機器人勝率 0–25%、55% 全滅，全部死在首領。規格首領 8000 生命，但本作森林只有 6 個房間的配裝成長。

### 首領平衡＝補上規格的成長系統（2026-11-27）
- 讀規格原始碼找到漏掉的成長：**英雄等級**（Hero.cs：升級所需 floor((50+10L)·1.2^L)、上限 30；GameManager：擊殺經驗 5×類型倍率（次級 0.25／一般 1／小頭目 8／首領 16）×±10%，隨機取整；EntityStatus.OnLevelChanged：升級時目前生命加上最大生命增加量）、女武神成長（HP +25%/級、AD/AP +2、護甲 +1）、**回復球**（Ai_RegenOrb：15% 最大生命分 6 次；機率在低血 5%／滿血 2.5% 之間內插，小頭目與首領必掉）。
- 新檔 `src/sim/progression.js`（expToNext、statAtLevel、onEnemyKilled、gainExp、updatePickups）；鈕甲標 monsterType "lesser"；run.level／run.exp（進房時記在 roomEntry，遭遇中重開回到進房等級）；HUD 等級＋經驗條；升級特效／音效；回復球畫面與光。
- **難度照規格補齊**（diffEasy/Normal/Hard/Nightmare）：新增「簡單」（敵人 HP −15%、強度 −20%、移速 −10%、攻速 −15%、首領特殊技 ×0.1、回復球 ×1.6）；困難／夢魘的移速攻速加成；延遲突刺機率＝0.35×難度特殊技能倍率；首領困難池看 hardBoss。（規格的 *FactorBeforeLoop 乘在區域索引上，森林區域 0 沒有作用，已確認。）
- 地圖加長兩層（到首領前約 7 個房間；規格森林 22 節點、玩家會多探索；**假設**）。
- 機器人：格狀 BFS 尋路（非戰鬥時，避免卡在長斷牆後）；低血撿回復球。地上物品落點推出障礙物（settleItems）。
- 平衡（`node tools/balance.mjs 6 easy,normal`）：普通—閃避 75% 機器人勝率 83–100%、55% 為 0–33%；簡單—75% 為 83–100%、55% 為 50–67%。之前普通 75% 只有 0–25%。
- 測試新增 tests/progression.test.mjs（6 項），共 **42 項全過**；基準重生（原因：等級／回復球／地圖加長／尋路）。

### 第三版：階段 13–16 主體完成（2026-11-27）
- **13 三位規格角色**：硝徑（火槍：炮芯／回響連發、燼口砲／火芯裝填、逐隙射／定星射、側掠）、寒鑄（霜杖：霜脈／蓄雷鰭、霜穹／鑄霜投、霜擋／冰拳架式、冰跡閃）、鉚影（短刃：鋒勢／風痕、交鋒／墨釘、斷潮架式／霧遁、影步）。資料 `src/content/skills_{flinttrail,rimeforge,rivetshade}.js`，處理器 `src/sim/skills/hero_*.js`、`ranged_basic.js`。外觀用 HERO_LOOKS（assets 綁 painter "heroFigure"），武器依 look.weapon 畫（槍、叉杖、短刃）。選角可切換四位角色。
  - 新增掛點：hooks.onBasic／onBasicFire／onBasicHit／onDisplace；hero.basicOverride（架式換普攻）；action.handler；attackSpeedCap（鋒勢）；critWindowUntil；basicCritEvery；hero.stealthUntil（敵人 1.65 格外不追不打，假設）；dodgeDash 路徑傷害與 keepFacing。
  - 假設：定星射／鑄霜投「按下蓄力、再按放出」（輸入只有按下）；霜擋自動蓄滿；寒鑄杖彈不彎曲；斷潮波碰撞半徑取規格一半；風痕追加傷害合併成 1.75 AD 暗。
- **14 內容規約**：`docs/CONTENT_RULES.md`（怎麼新增記憶／精華）、`docs/DAMAGE_RULES.md`（統一傷害與能力類型規格）；`src/content/content_rules.js` 在載入時檢查（icon、fx、說明、params.dmg 係數、說明佔位都要對得到資料）。舊技能全部遷移到 params.dmg（handler 與說明同源；回放基準完全不變＝數值沒動）。`skill_common.specDamage`。
- **15 統一特效**：`src/sim/skills/skill_kit.js`（strike／skillProjectile／emitFx／cast／dashAction）發 `skill.fx`；`src/render/skill_fx.js` 依技能 fx（color＋style）畫起手、範圍命中（扇形／矩形／圓）、區域、蓄力、放出、架式符文圈、瞬移、標記；sfx 對應音效。所有 43 個技能都有 fx 資料；新測試 `tests/skills.test.mjs`：每個主動技能裝進 Q 施放都要發 skill.fx 並打到敵人（抓到並修好：緋痕、迴刃沒特效、墨釘瞬移崩潰）。
- **16 詳細說明**：`src/ui/describe.js` 把 {dmg.x}／{p.x}／{pct.x}／{g.x} 換成實際數值（依目前英雄 AD/AP、技能等級、精華品質），傷害依類型／元素上色並附係數；43 個技能與 20 個精華的說明全部改成數值模板。
- 機器人：遠程角色保持距離、蓄力技能會放出。**70 項測試全過**。

### 第三版：階段 17、18 完成（2026-11-27）
- **17 圖鑑**（`src/ui/screen_codex.js`，標題「圖鑑」）：角色、記憶、精華、星座、敵人、地圖六個分頁，全部讀 content.all(kind)，新增資料自動出現。記憶與精華用 describe 顯示實際數值（精華列品質 30／100／300；星座列每個等級）；敵人顯示像素圖、生命、AD/AP、每招傷害；房間畫俯視小地圖。
- **18 星座**：`src/content/stars.js`（34 顆通用星：毀滅 16、生命 12、想像 6；規格 catalogs/stars.json 的 values）、`src/sim/stars.js`（處理器、applyStars、starValue）。每類上限照規格最大格數（6／5／3），**預設全部解鎖、最高等級**（使用者指示）。選角畫面「星座」按鈕開星座盤（`src/ui/star_board.js`），選擇存在 localStorage `dreambound.profile`，開局寫進 run.stars（存檔、重建英雄、heroMaxHp 都會套）。
  - 新增機制：combat 受傷修正 incomingMods、致命保護 onFatal、治療／護盾放大 healAmp／shieldAmp；hooks.onLevelUp；擊殺夢塵（清房寫回 run.dust）；祭壇多掉、小頭目多掉、第一顆精華升級、起始技能等級、拆解加成。
  - 尚未收錄：需要商店／金幣／混沌的星、角色專屬（彈性 F）星。
- 測試新增 tests/stars.test.mjs；**76 項全過**；基準重生（原因：run 多了 stars 欄位）。

### 第三版：18b、18c 完成（2026-11-27，使用者第三次回饋）
- **18b 特效改用 pixelfx**：`src/render/skill_fx.js` 的 PFX 表＝風格 × 形狀 → pixelfx 特效（斬擊 melee/sword-slash、暗影 double-slash、矩形 melee/thrust、大範圍：寒冰 ice/snowflake-burst、暗 shadow/dark-explosion、光 holy/smite、火 fire/fire-ring、其他 lightning/thunderclap；小範圍 hit-spark／ice-shatter／bullet-impact；蓄力 arcane/spell-charge、放出 mana-burst、架式 magic-circle-cast＋holy/halo、瞬移 blink-out／blink-in、被動觸發 zap-hit），依技能 fx 顏色重新上色（ramp），自製形狀輪廓疊在上面保持可讀。fx_bridge 加 speed（長特效加速）與 paletteSize。
  - 視覺檢查：sword-slash 是「面向右」側視圖，加 angleOffset 0.75 讓弧心對準目標；ice/frost-nova 是側視（冰晶排成地平線）不用，改 snowflake-burst；大範圍特效 light 降到 0.22 避免過曝。
- **圖鑑特效預覽**：記憶詳情的「預覽特效」→ 主畫面跑一個預覽 world（`main.js` makePreview／stepPreview）：英雄對打不死的木樁每 2.5 秒施放（每輪重置冷卻、蓄力技自動放出），上方 preview-bar 可返回圖鑑。`__db.preview` 可取預覽 world。
- **18c 觸發規則框架**（docs/DAMAGE_RULES.md §8）：依規格 DamageData 與 105 個 Gem_*.cs 的事件歸納。
  - 每段傷害必填 `attackEffect`（0–1）、`proc`（0–1），可選 `chain`（連鎖，不觸發命中效果）；舊技能填入的是現行實際值（回放基準完全不變驗證）。skillDamage 讀這些欄位。
  - combat 新增 hooks.onAttackEffect（強度 > 0.001，type basicMain／basicSub／others，目標死亡也觸發）。
  - 精華必填 `trigger`（damageMod／cast／skillHit／basicFire／basicHit／attackEffect／takeDamage／kill／crit／heal／shield／status／passive）與 `scope`（skill／holder）；content_rules 檢查。
  - 描述標籤由資料自動推導（`src/content/content_tags.js`：終極、元素、攻擊效果、硬控、治療、護盾、位移）；凜決、斷潮架式標 skillType ultimate。
  - 說明卡（item_view rulesHtml）與圖鑑顯示標籤、每段傷害的攻擊效果／觸發係數／連鎖、精華的觸發時機與作用範圍；圖鑑新增「規則」頁（傷害公式、類型、攻擊效果、觸發係數、連鎖、普攻、元素、觸發時機）。
- **76 項測試全過**。

### 第三版：19 關卡還原規格（2026-11-27）
- **世界生成照規格**：`src/run/worldgen/`＝規格包 portable 參考的原樣移植（world_random、world_graph 拓撲 300 次候選評分、room_assignment 商人／起點／首領、hunter 獵人）；`src/run/mapgen.js` 包一層（快取同種子結果）。森林 22 節點、首領距起點約 6 步、商人 1–2、事件 0。**刪除自創的營火／林間祠節點與 room.wayshrine**。
  - 自由走動：可走任何相鄰節點（含走過的）；房間第一次抵達才從池抽（assignRoomOnArrival）；小頭目照規格曲線 0.2×(連續無小頭目戰鬥房數−2)；獵人每次旅行推進（擴散機率＝難度 hunterSpreadChance：簡單 0.7／普通 0.8／困難 0.85／夢魘 0.9），佔領的節點再進去會重新出現強化敵人（假設：每級 +10% 生命與強度、不出祭壇）。
  - 房間種子含造訪次數；roomEntry 記 hunted／huntLevel。
- **商人房**（room.merchant_glade）：第一次抵達進貨 2 記憶＋2 精華（假設），價格照規格常見技能 115／常見精華 85（其他稀有度倍率假設），F 購買（掉在攤位前再撿）、拿著物品對商人按 F 賣出（0.7 倍）。**金幣**：擊殺照規格 killGold（次級 0.15、一般 0.8、小頭目 30，±10%、隨機取整），清房寫回 run.gold。HUD／地圖顯示金幣。
- 地圖畫面改畫節點圖（位置來自拓撲）、獵人佔領（紅）、即將佔領（虛線）、距首領步數。
- 機器人選路 `src/bot/route.js`：先清約 7 間戰鬥房（避開獵人），再走最短路到首領；回放案例 riposte_route_seed7 改 targetRooms 5。
- 測試 76 項全過；基準重生（原因：世界生成整個換成規格、擊殺金幣消耗亂數）。實測 3 個種子都勝，每局 8–13 間房、等級 4。

### 第三版：19b 房間修飾器（2026-11-27）
- 平衡（規格地圖後重測，`node tools/balance.mjs 5 easy,normal`）：普通—閃避 75% 機器人 60–100%、55% 為 20–60%；簡單 100%。
- **修飾器放置照規格**：`src/run/worldgen/world_modifiers.js`（＋mono_list_sort.js）原樣移植；spawnType 0 每節點擲骰、1＝round(機率×候選數)、2＝round(機率)；主要／改獎勵互斥；difficultyScaling 1 乘難度有利節點倍率（簡單 1.5／普通 1／困難 0.8／夢魘 0.6）。地圖快取鍵含難度。
- **已實作 9 種**（`src/content/room_mods.js` 資料、kind "roommod"，圖鑑「地圖」分頁自動列出）：加速時空（恍惚＋攻速移速急速）、遍地黃金（金礦石 9–11 顆、每顆 10 金、敵人掉金、停用一般祭壇）、艱難戰鬥（敵人 +50% 生命 +60% 強度、體型 ×1.25、數量 ×0.7；必出高稀有度祭壇、記憶 +1 級／精華 +50 品質）、指引祭壇（30 金幣回復 50%）、升級之井（記憶 30+10×等級、精華 35+0.1×品質＋50 品質，花夢塵；站在井旁開編輯面板有「升級」按鈕）、林火（燃燒的樹灼傷）、葉犬群（全換棘足、數量 ×1.5、體型 0.7–1.5）、殘留的指引（全體持續回血＋指引祭壇）、小頭目（Count 0.04）。獵人（Hunted）早已實作。
  - 效果分布：敵人加成與換怪在 run/encounters.js；道具位置在 run.js placeRoomProps（第一次抵達）、互動在 session.js；房內效果在 `src/sim/room_mods.js`（金礦石是可打的 prop 實體：每次命中扣 1、碎掉給金幣、不給經驗）。
  - 假設：金礦石 3 下碎、林火灼傷每秒 4% 最大生命、高稀有度祭壇 50% 記憶／50% 稀有以上精華。
  - 未做：混沌祭壇類（命運、分解、憎恨、貪婪之壺、末日之口、祝福指引）、遙遠記憶、純夢、伏擊（區域 1 起）、其他區域專屬修飾器。
- 精華拆解改照規格乘稀有度倍率（gemDismantleDreamDustMultiplier）。
- 測試新增 tests/room_mods.test.mjs；**80 項全過**；基準重生（原因：修飾器改變地圖與遭遇、拆解公式）。

### 多區域架構＋回復球星座（2026-11-27）
- 規格的「potion」就是回復球：新增星座 甘露之星（回復球機率 +25–100%）、醇露之星（回復量 +55–85%）。
- **多區域**：zones 資料加 `order`、`specName`、`monsterScale`；run.zoneIndex／zoneId；`zoneOrder(content)`；非最後區的首領倒下 → run.zoneCleared，走出出口 → `advanceZone`（新世界、清掉舊區的地上物品／祭壇／商店／道具）；遭遇、經驗、擊殺金幣（1+0.4×區域）帶 zoneIndex；房間修飾器依 allowedZones 篩選。世界種子改為 `${seed}:world:${zoneIndex}`。
- 規格區域順序（RUN_PROGRESSION）：tier0 暮穗林 → tier1 礦潮穴／熔脊／霜燧峰 → tier2 靛痕庭／風桅群島 → tier3 寂鐘原；規格包只有森林與墨域（靛痕庭）的完整敵人資料 → **假設：森林之後直接進墨域，墨域首領為最終**（墨域內容製作中，見 docs/spec/INK_ZONE.md）。
- 80 項測試全過；基準重生（原因：世界種子格式改變）。

### 接手清單（下一步，依序）
**使用者第二次回饋（2026-11-27）→ 依 docs/PLAN.md「第三版階段」13–20 執行，優先於下列舊項目。**
1. **PLAN 階段 9／13：更多角色**（硝徑 hero.0005、寒鑄 0003、鉚影 0004，數值與技能見 docs/spec/HEROES.md）；接 sprites/heroes.js 的 HERO_LOOKS／paintHeroFigure 到 draw_world（目前只有女武神用舊圖）。選角畫面的角色列會自動列出 content.all("hero")。
2. UI 精緻化第二輪：技能列滑過顯示說明（目前只有編輯面板有說明卡）、地圖節點說明、結算動畫、字級在小視窗的縮放（800×600 時選角畫面需要捲動）。
3. 平衡：機器人全勝且房內幾乎不掉血 → 戰鬥房可能偏簡單；用 tools/balance.mjs（需先改成新 API：picks/equipment）跑不同技巧機器人。
4. PLAN 待辦：商人／升級之井（夢塵用途）、小頭目特效、規格世界生成（更多房間）、混沌／首領魂祭壇。

## 先前狀態（2026-11-26 晚）

- **階段 1 完成**：無頭核心，機器人可從選角玩到首領勝利。
- **階段 2 完成**：瀏覽器外殼可玩（`npm start`）：標題、選角、地圖、房間、獎勵卡、營火／祠、結算、暫停、HUD、首領血條。
- **階段 3 進行中**：WebGL 後製（光照、bloom、色差、衝擊波、白閃、暗角、顆粒）、程式像素角色／場景、pixelfx 特效、刀光、打擊停頓、震動、程式音效已接上。
- **驗收測試**：`npm test` 29 項全過（內容、戰鬥、流程、存檔、重播、遭遇中重開、換素材、資料驅動獎勵）。
- **瀏覽器端換素材重播**：`?replay=full_run_seed16&assets=alt` 與 `&assets=missing` 都顯示「✔ 一致」（2026-11-26 已驗）。
- **平衡第一輪**（tools/balance.mjs）：完美機器人全勝、首領戰約 55–80 秒；只閃 55% 危險的機器人勝率約 67–100%，多死在首領。
- **美術打磨第一輪**：俯視角衝擊（取代 pixelfx 側視爆炸的地平線）、首領受擊閃光減弱、殘影改青色、螢火蟲、光柱、飄葉、陽光下的亮草、首領血條置中、標籤中文化。
- **文件**：README、docs/ACCEPTANCE.md（驗收對照）、docs/ARCHITECTURE.md。
- **第二輪（審查後修正）**：
  - `npm start` 埠被占用時自動換埠並印出實際網址。
  - 真實鍵鼠走過：標題→選角（點配裝卡）→地圖（點節點）→房間（WASD、左鍵、Q、E、空白、F、Esc→重打此房）→獎勵卡（雙擊只領一次）→結算。修正：點一下左鍵也會揮刀（攻擊輸入緩衝 0.2 秒）。
  - 石膚測試改為「有／無獎勵」同一擊傷害比較（符合護甲公式）。瀏覽器重播改比對每個安全節點的存檔雜湊。
  - renderer.js 拆成 renderer / event_fx / draw_world / lighting / overlay；清掉殘留的 hack 與未用參數。
  - 迎刃無法格擋「從天而降的地面攻擊」（unblockable 標記），只能迴避；首領追蹤踩踏時會躍上半空。
  - 機器人改用探測式避障（不再卡在長斷牆）。
  - 效能：首領第二階段每幀（模擬＋繪製）平均約 2 ms、最高約 6 ms。
  - 林心修正：領取後房內上限同步，走出房間不再用過期上限覆寫 run.hp（新增迴歸測試，共 30 項）。
  - 命中／暴擊／凜決開場特效的光量下修，bloom 0.85；只載入實際用到的 pixelfx 特效。
- **使用者指示（2026-11-26）**：提供音效資源站（Sonniss GDC、ZapSplat、Freesound、freesfx）。這些站需登入或下載量極大，未代為下載；改做「可替換音檔槽」：`assets/audio/sounds.json` 填「音效鍵: 檔名」即取代合成音效，沒填或讀取失敗自動退回合成（已用暫時音檔驗證載入成功）。說明見 `assets/audio/README.md`。
- **即時驗證（2026-11-26）**：預覽分頁在背景時遊戲仍以每秒 60 tick、約 34 fps 即時執行，已用即時截圖確認戰鬥與特效；右鍵躍刺以真實滑鼠測過。Shift 迴避：自動化工具送出的 Shift 沒有 code/key（工具限制），程式同時接受 `ShiftLeft/ShiftRight` 與 `key === "Shift"`。
- **音效量測**：加了除錯用音量表（`__db.audio.peak()`）。真實點擊後音效引擎 running；環境音峰值約 0.07，命中瞬間升到約 0.40，確認有聲音輸出。Shift（左右）以標準 ShiftLeft/ShiftRight 鍵盤事件經輸入監聽器驗證會迴避。
- **打擊感補強**：敵人受擊時橫向擠壓並往後仰（重擊／暴擊更大，首領較小），0.14–0.2 秒彈回；敵人死亡改為白閃→往擊退方向傾倒→由上往下化為發光餘燼（純顯示層，`draw_world.js` 的 recoilOf / drawCorpse）。已在空曠的首領房單獨截圖確認：約 0.2 秒時只剩根足與煙塵；溶解邊緣改為 2 像素亮芯＋外暈，截圖可清楚看到金色切線。
- **標題示範戰鬥**：標題畫面背後由自動駕駛的女武神（不會倒下）在林間岔口／苔窪／傾頹迴廊輪流清怪，清完或 70 秒換一場；不出音效、不存檔（`main.js` 的 makeAttract）。
- **下一步（可選）**：放入真實音檔、更多角色動畫幀、更多房型與敵人、音樂。

### 已知問題／待辦
- 瀏覽器分頁在背景時 rAF 與 CSS 動畫會暫停；截圖驗證用 `__db.advance(n)`，介面淡入要等一下再截圖。
- pixelfx 的部分特效是側視角（有地平線），只挑「空中」類（命中火花、暴擊、格擋）使用；地面衝擊用自製 `vfx.impact`。
- `npm run goldens` 會先重生 replay 基準再跑其他測試。
- 截圖流程：`__db.freeze(true)` 凍結即時迴圈 → `__db.advance(n, 每幾 tick 畫一幀)` → 截圖。
- 未使用：agent-sprite-forge（需要外部影像生成 API，本環境沒有）、pixel-art-atlas 資料集（未下載、授權未查）。平衡來自機器人模擬，尚無真人長時間試玩。

## 檔案地圖

已移到 **CLAUDE.md 的「檔案地圖」**（唯一的一份，新增／搬移檔案時同步更新那裡）。

## 關鍵決策
- 1 格 = 16 像素；x 右、y 下。模擬 60Hz 固定步長。
- 種子流：地圖 `seed:map`、獎勵 `seed:reward`（存檔保存狀態）、房間 `seed:room:節點`（world.rng，進房重建）、遭遇 `roomSeed:encounter`。
- hitstop 在模擬內（world.hitstop）；見切慢動作用 `world.enemyClock`（敵方每 3 tick 走 1 步）。
- 戰鬥房：領祭壇獎勵後出口才充能開啟。非戰鬥房一進來就開。
- 存檔安全節點：開局、進房前、清房產生選項後、領獎後；結算後刪續玩、存 lastResult。
- 原創名稱沿用規格包的 Dreambound 原創名（女武神、暮穗林、裂冠…），ID 用自己的命名空間（`hero.verdedge` 等），`sourceRef` 只作出處註記。

## 執行
- 啟動：`npm start` → http://localhost:5173（Claude 預覽用 `.claude/launch.json` 的 dreambound）。
- 測試：`npm test`；重生回放基準：`npm run goldens`（平衡或流程改動後）。
- 瀏覽器重播：`?replay=full_run_seed16`、加 `&assets=alt` 驗證換素材；`?demo=1` 或 F9 自動示範。
- 除錯：`window.__db`（session、advance(n)、state()、setDemo）。

## 顯示層檔案
| 路徑 | 負責 |
|---|---|
| `src/main.js` | 入口與遊戲迴圈、控制器 actions、網址參數、重播模式、`__db` |
| `src/render/renderer.js` | 每幀繪製流程、鏡頭、素材查找、共用畫面狀態 rc |
| `src/render/event_fx.js` | 事件 → 特效／震動／閃光 |
| `src/render/draw_world.js` | 草、道具、英雄、敵人、投射物、祭壇、門、樹冠 |
| `src/render/lighting.js` / `overlay.js` | 光照圖／不受光的覆蓋層 |
| `src/render/post.js` | WebGL 後製 |
| `src/render/ground.js` | 房間地面預繪、草叢、邊界樹冠、靜態光源 |
| `src/render/vfx.js` | 預警、刀光、粒子、傷害數字、焦痕 |
| `src/render/fx_bridge.js` | pixelfx 特效橋接 |
| `src/render/sprites/*.js` | 程式像素角色與場景物件 |
| `src/render/pixel.js` | 像素緩衝、外框、雜訊 |
| `src/content/assets*.js` | 素材清單（預設 / alt / missing） |
| `src/audio/sfx.js` | WebAudio 程式音效＋可替換音檔槽 |
| `assets/audio/` | 自訂音檔與 `sounds.json` 對照表 |
| `src/input/input.js` | 鍵鼠 → 命令 |
| `src/ui/ui.js`, `style.css` | DOM 介面與 HUD |
| `src/run/commands.js` | 命令編碼（回放腳本） |
| `tests/*.test.mjs` | content / combat / flow / replay / assets |
| `src/render/ambient.js` | 螢火蟲、光柱、飄葉 |
| `tools/balance.mjs` | 平衡模擬（不同技巧的機器人勝率） |

## 接手筆記（2026-11-27，用量上限中斷）
- 角色專屬星（尚未實作）：規格 catalogs/stars.json 的鍵格式 `Se_Star_<Hero>_<D|L|I|F>_<Name>`；行為在 behavior/csharp/Se_Star_<Hero>_*.cs。
  - 本作角色對應：女武神 verdedge＝Mist（26 顆，F 類分 FL 疾刺／LG 突刺／PR 招架／UD 不屈）；其餘角色看 heroes.js 的 sourceRef 對 catalogs/travelers.json（Hero_Aurena…Hero_Yubar）。
  - Mist 數值已查（D_AttackDamage 3/6/9/12；D_BonusOnDash AD 5/8/11＋暴擊 0.1/0.15/0.2 持續 2.5 秒，衝刺或瞬移觸發；L_MovSpeed 3/6/9/12%，生命>90% 時 ×1.5；L_ArmorWithPenalty 護甲 15/25/35/45，受傷後停用 3 秒；L_AddedDodgeWithPenalty 閃避 +1 次、受傷增幅 0.25/0.15/0.05；F_FL_DecreasedCooldownAndCharge 冷卻 −6、充能 −2；F_LG_RangeAndSpeed 射程 ×(1+rangeAmp)；F_UD_HealLostHealth 不屈時回復 35% 已損生命（6 次／0.1 秒）；F_UD_ExplosionDamage 持續 −50%、爆炸 AP 係數 ×3；F_PR_AllDirections 招架任意方向、全技能冷卻 +1.5）。
  - 做法：stars.js 加 `heroId` 欄位與 F 類；STAR_SLOTS 改為依角色（Mist：D 3→6、L 2→5、I 1→3、F 2→4）；star_board／codex 只顯示所選角色的專屬星；run.validStars 過濾 heroId。
- 墨境區域：背景代理在寫 docs/spec/INK_ZONE.md（可能未完成，接手時先檢查檔案是否完整）；之後實作 zone.inkcourt（order 1）。
