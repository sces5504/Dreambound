# G 段（#50）：預設改成新畫面、刪掉舊畫面與試作

2026-12-11。使用者 2026-12-11 說可以開始（「做G收尾」）。commit 只在 `hd2d`，沒有合併、沒有推送、沒有寫更新日誌（都要另外問）。
新畫面的結構與「新增一個特效／一隻敵人／一區場景要做哪幾步」寫在 `docs/ARCHITECTURE.md`「畫面」。

## 做了什麼（照 commit 順序）

1. **先凍結 1.10 的答案**（82189fc）：四個 HD-2D 測試拿舊畫面當對照答案，刪之前先存下來，之後新畫面跟存下來的比。
   - 畫面回饋每個 tick（白閃、色差、推近、衝擊波、褪色、震動、暫時光源）：一般戰鬥 600、裂冠 700、多人隊友 600 tick → `tests/hd2d_1_10/feedback_*.json`。
   - 曙核守望者首領戰每個 tick 的預警（編號＋形狀）＋持續區域的外框 → `tests/hd2d_1_10/telegraphs_warden.json`。
   - 敵人頭頂高度（血條錨點）：直接寫在 `tests/hd2d_overlay.test.mjs`（`HEAD_TOPS_1_10`）。
   - 螢火蟲的光的規則：抄進 `tests/hd2d_ambient.test.mjs`（螢火蟲與光柱本身用 `planAmbient`，還在）。
   - 連續一樣的值只存一次（`tests/hd2d_1_10.mjs`），四個檔共約 300 KB。存的那一次同時檢查「舊畫面＝存下來的」「新畫面＝舊畫面」，所以「新畫面＝存下來的」就等於原本的檢查。
2. **預設改新畫面**（cb02202）：`create_view.js` 只建 HD-2D（`loadView()`、`createView()`，沒有 `viewKind`）；`main.js`、量測頁、區域場景頁拿掉 `?view`。網址帶 `?view=hd2d` 也沒關係（不認得的參數不管）。
3. **刪舊畫面**（ce944c7）：
   - 整個檔：`renderer.js`、`post.js`、`lighting.js`、`fx_bridge.js`、`draw_world.js`（外面只用到它轉手的 `PAINTERS`／`STYLED` → 改成直接從 `sprite_registry.js` 拿）、`tests/render_rig.mjs`、`tests/render_update.test.mjs`。
   - 共用檔裡只給舊畫面的：`overlay.js createOverlay`、`ambient.js createAmbient`（飄落的葉子）、`interact_marks.js drawHalos／drawMarkers／drawHoldRing`、`vfx.js` 的畫預警（含假斜視的壓扁 `setGroundSquash`）與畫數字、`drawChargePreview`、`hunter_fx.js drawHunterMark`、幻膚的 `drawEnemy／drawTop／drawOverlay／update`、詛咒的 `drawTop`、靈薄獄的 `drawBossAura`、小頭目的 `drawName`、樞光庭的 `drawEndingOverlay`、`props.js paintShrine`。
   - 怎麼找的：import 的圖（檔案層級）＋每個頂層函式誰用到（去掉註解）反覆算到沒有新的孤兒；物件裡的方法（`rc.mirage.drawOverlay` 這種）另外用 grep 對過每個呼叫。
   - `buildGround` 在 node 裡要一張假畫布：`tests/canvas_rig.mjs`（從 `render_rig.mjs` 縮出來，只有 OffscreenCanvas／ImageData）。
   - 兩個寫死清單的測試跟著改：`event_consumers`（消費者清單的 `renderer.js` 換成 `hd2d/overlay_events.js`）、`fx_round2`（允許清單裡在舊畫面的那幾行刪了）。
   - 沒有 WebGL 時：原本會停在讀取畫面不動，現在讀取畫面上寫「這個瀏覽器沒辦法畫 3D 畫面…」（`loading.noWebgl`）。
4. **刪試作**：`demos/hd2d/`（三種俯角的丟棄式試作）、`tools/hd2d/export_room_scene.mjs`（只有試作用）。`demos/perf/scenes.js` 留著（量測頁、區域場景頁、快照共用）。
5. **區域場景頁**（`demos/hd2d_zones/`）：左邊的舊畫面沒了 → 只剩新畫面一格；截圖集裡 G 段之前拍的圖照舊是左舊右新（1.10 的樣子留在那裡），之後重拍的只有新畫面。**重截會用同樣的檔名蓋掉左舊右新的圖**，而且畫面程式的指紋變了，截圖集會把每張都標成「要重拍」；要留 1.10 的對照就先複製一份（README 有寫）。重截的程式（`capture.js`）只在瀏覽器裡試截過一張（1200×676、不是空白），沒有整批跑過。
6. **註解與文件**：檔頭的「呼叫者：renderer.js／draw_world.js／lighting.js…」、「兩套畫面共用」改成現在的呼叫者；「同 1.10 …」這種歷史說明留著。`src/sim` 的註解沒動（規則：模擬不動）。

## 驗證

- `npm test`：1770 通過、0 失敗（之前 1773；少的 3 個是舊畫面自己的 `render_update`）。單人基準、回放基準、事件快照、特效快照的基準檔沒有重寫。
- 瀏覽器（`?mute=1`）：標題的示範戰鬥、圖鑑的記憶預覽（小框）、大廳的預覽、重播一整局（`?replay=full_run_seed16`，記憶體存檔、不碰續玩）、區域場景頁、`?assets=missing`（只有刻意不存在的特效那一個 404）、`/demos/visual_styles/`、`/demos/hd2d_fx/`、`/demos/hd2d_despair/`、`/demos/fx_compare/`；主控台沒有錯誤。
- `git diff fa70816..HEAD` 在 `src/sim`、`src/run`、`src/net`、`src/vendor` 與所有基準檔（單人、回放、事件快照、特效快照、大小豁免、場景描述快照）是空的。
- 量測頁（1024×768、dpr 2、畫布 2048×1536、M3 Pro、預覽顯示中）：**4.74／3.77／4.81 ms**（95%：8.0／5.6／7.5；進房建畫面 192／158／295 ms）。F 段 4.61／3.82／4.88，在雜訊裡；1.10 8.7／6.4／9.4。

## 發現了但這次沒做（交給使用者）

刪舊畫面時才看清楚的：

1. **1.10 有、新畫面沒有的三種手寫畫面**：架式（resolve）的腳下青光、英雄護盾的橢圓圈、迴避與位移的殘影。這三種是使用者 2026-12-08 決定保留的；新畫面的特效層有記殘影（`fx_layer.js afterimages`）但沒畫。要補的話照特效擺法做成立牌或貼地網格。
2. **飄落的葉子**（1.10 `ambient.js` 的 leaves）新畫面沒有；區域主題的 `falling`／`fallSpeed`／`fallCount` 現在沒有人讀。
3. **假斜視的資料路徑還在**：特效事實的 `flat`（band）、`tilt`（自製模組畫進去的 0.6／0.8 壓扁）、`pixelfx_scale.js` 的 band。新畫面是「拿到之後再拉回真的圓」。要整條拿掉得重寫特效快照與大小檢查的基準（`tests/fx_snapshot/resolved.json`、`fx_size_exempt.json`），要使用者同意。
4. **「舊的地面預繪」沒刪**：`ground.js buildGround`／`ground_grid.js` 現在是新畫面的地面貼圖（地板、描邊、floorMask），不是舊畫面專用。
5. ~~**傷害數字記兩份**~~ → 2026-12-11 收成一份：`event_fx.js` 的 `vfx.number` 經 `fx_layer.js` 的 `onNumber` 直接交進覆蓋層的 `store.number`，`overlay_events.js` 的數字與顏色規則刪掉。
6. **架構整理第 2 輪的特效對照工具**（`tools/fx_compare/`、`demos/fx_compare/`）畫的是 1.10 的平面樣子（離線、不靠舊畫面的程式，照樣能跑）；要不要改成新畫面或刪掉，使用者決定。
7. **`src/sim` 有十來個註解還寫著 `draw_world.js`／`renderer.js`**（模擬不動的規則，沒改）。
8. 沒有 WebGL 時只有一句話，沒有備用畫面；那一句話**沒有實際測過**（這台電腦一定有 WebGL）。
9. 本機還有試作轉出來的 `demos/hd2d/scenes/0027*`（被 `.gitignore` 擋住、不在 git 裡，約 9 MB）；`.gitignore` 那一行也還在。要的話可以一起刪。
10. 舊的施工筆記（`docs/hd2d/S*.md`、`R*.md`…）裡的 `?view=hd2d` 沒改（歷史紀錄；網址照樣能開）。
11. 之前就列著、還沒做的（外觀取捨、要改共用部分）：樞光庭 0054 地板外緣階梯狀、景深糊掉矮石柱與熔脊 0053 的高台、視覺包範圍外 12 單位的邊；寂鐘原首領房的招式特效（12.4 ms）；第一次的著色器編譯（暮穗林第一間房約 55 ms）；壓力場景特效佔六成；#55、#56。
12. 早就沒人用的匯出（跟舊畫面無關）：`icons.js ICON_SHAPES`、`scenery_kit.js tintPal`。
