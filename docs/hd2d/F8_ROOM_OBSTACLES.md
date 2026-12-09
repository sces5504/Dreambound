# HD-2D：房間自己的障礙物（issue #59）

2026-12-09。工作樹分支（合併進 `hd2d` 前），網址 `?view=hd2d`。

## 問題

模擬把房間資料裡的障礙物變成碰撞（`room.circleObstacles`、`room.rectObstacles`，`src/sim/room_build.js`），1.10 每一個都畫（`renderer.js` setWorld 的 `props` → `draw_world.js` 的 `drawProp`，樹另外有 `ground_plan.js` 的樹冠）。新畫面只畫了商人房攤位中間的營火，其他都沒畫——角色被看不見的東西擋住：

- 七區（含寂鐘原）的起點房：營火（暮穗林）或火盆（其他區）只剩光，沒有底座與火焰。
- 地板中間的小洞（導航網格為規格的樹幹、石頭挖的洞，模擬當成圓形障礙 `hole`）：暮穗林是樹、其他區是石頭。盤點（`emptyRoom` 每間原版房間）：小洞 217 個，區域主題已經蓋住（有景物立牌的腳底落在洞裡）139 個（寂鐘原 17、樞光庭 2 全部，熔脊 63/76、礦潮穴 14/17…）；沒畫的 78 個：**暮穗林 13 個全部**、靛痕庭 26、熔脊 13、風桅群島 13、霜燧峰 10、礦潮穴 3。
- 樞光庭的刻度柱 `pivotPillar` 與小洞：#45 已經畫了（`zone_special_primus_scene.js` 的 `landmarkCards`），這張票沒動它，只是不重複畫。

## 做法

兩個地方，照東西的性質分：

| 東西 | 放在哪裡 | 為什麼 |
|---|---|---|
| 營火、火盆的底座 | `room_objects.js`（每幀的房間物件立牌，跟商人房的營火同一段） | 矮、站在可走的地板上（區域場景的規則不准景物站在可走格上），不需要淡出 |
| 營火、火盆的火焰 | `view.js` setWorld：照 `roomLightProps` 那一份清單（＝1.10 `renderer.js` 的 `props`）呼叫 `room_fx.js` 的 `propFireFx` | 跟 1.10 同一份 pixelfx（`fire/campfire`、`fire/brazier`），新畫面的循環特效快取本來就認得 |
| 小洞的樹與石頭、手做房間的樹石／遺跡柱／斷枝／主題道具 | 景物（`scenery.js` 進房建一次）：新檔 `room_obstacles.js` 的 `plantObstacles`，`buildScenery` 在區域主題種完之後呼叫 | 樹很高：要照 #46 擋到角色時淡出、照 #36 投影子，跟其他景物同一套 |

- **畫法同 1.10**：區域主題有 `theme.props[種類]` 就用它（礦潮穴、熔脊、霜燧峰、風桅群島的石頭與火盆），沒有就用 `sprites/props.js` 的樹幹、岩石、遺跡柱、斷枝、營火座、火盆。樹（tree、bigTree）＝樹幹＋樹冠拼成一張立牌：樹冠的大小、變體、顏色（靛痕庭的墨色 `INK_LEAF`、主題的 `canopy`／`paintCanopy`）同 `ground_plan.js`＋`drawCanopies`，位置在障礙中心以北 1.5（大樹 2）單位。1.10 的樹冠畫在最上層、樹幹在地上；新畫面是一張立牌（前後照腳底排，蓋到英雄時淡出到 0.22，同 1.10 樹冠的淡出）。
- **圓形障礙的腳底＝碰撞圓的中心**（不會落在可走格上、前後順序照它），圖往下挪到 1.10 blit 的位置（樹幹在中心往南 3 像素、岩石往南 0.6 個半徑；`anchor.y` 扣掉這段）。矩形的腳底在底邊中點（同 1.10、同 `landmarkCards`）。
- **不重複放**：區域主題已經在那裡放了東西就不放——圓形＝有景物立牌的腳底在圓裡（半徑＋0.25），矩形＝腳底在矩形裡（外擴 0.5）。這樣寂鐘原蓋住小洞的骨刺、樞光庭的直角石稜與刻度柱、熔脊照擺放資料放的岩石都留著；#60 重做暮穗林／靛痕庭時如果自己蓋住小洞，這裡自動讓開。營火、火盆不參加（永遠畫）。
- 起點房的營火／火盆的光本來就有（`lights.js` 的 `roomLightProps`），沒改。
- `INK_LEAF`（靛痕庭樹冠色）從 `draw_world.js` 的檔內常數搬到 `sprites/props.js` export（兩套畫面共用），舊畫面輸出不變。

## 測試

`tests/hd2d_room_obstacles.test.mjs`（真的新畫面＋假的後端）：
1. 每一區的起點房：營火／火盆的底座是立牌、格真的有畫、上面有 `fire/campfire`／`fire/brazier` 的火焰（7 個）。
2. 每間原版房間的每個小洞上都站著一個景物立牌（區域主題已經蓋住的不重複放，`obstacle:` 的不會兩個）。
3. 暮穗林 起點 0182 的小洞 (10.8, 21.8) 是一棵樹、比人高。

改了的舊測試（行為本來就該變）：`hd2d_terrain`、`hd2d_scene_theme` 的「沒有場景主題不種樹」改成「只有房間自己的障礙物」；暮穗林種樹的距離規則跳過 `obstacle:`（它們站在模擬的碰撞圓上）；`hd2d_scene` 的「熔脊的景物立牌都是 kr| 的格」放行 `obstacle:`（熔脊主題的石頭畫法）。

### 場景描述快照（只多不改）

`node tests/hd2d_scene.mjs --write` 之後逐鍵比對（工具：比較兩份 JSON，景物檢查「拿掉 `obstacle:` 立牌之後跟基準一模一樣、舊的格一個都沒變」）：

- `scenes.json`：`scenery:combat`（+1 棵樹）、`scenery:merchant`（+2）、`scenery:marked`（+1）、`scenery:crowd`（+2 顆熔脊石頭）——拿掉 `obstacle:` 之後跟基準完全一樣；對應的 `shade:*` 4 個（多了障礙物的影子）；`merchant@0040/0080/0120`、`marked@0040/0080/0120` 的 `sceneryFade`（新的那棵樹蓋到英雄而淡出；原本的樹的淡出值不變，只是序號因為插進一棵樹而位移）。其他鍵不變。
- `zone_lavaland.json`：`scenery`（+2 顆石頭的格、數量與雜湊）、`shade`。其他七區的檔不變（那幾間房的小洞已經被主題蓋住或沒有小洞）。

舊畫面：`draw_world.js` 只改了 `INK_LEAF` 的出處；整套測試（含舊畫面的逐幀測試）全綠。

## 截圖

`docs/img/hd2d/fix59_61/`：`before_*_01_start_*.jpg`（改之前的演示頁截圖集：左 1.10、右新畫面）、`after_*`（改之後）。

## 還沒做／風險

- 1.10 的樹冠會左右輕晃（`drawCanopies` 的 sway）；新畫面的障礙物樹不晃（跟其他景物的樹一樣）。
- 手做房間（舊存檔、圖鑑預覽）的 `shrine`、`stump` 1.10 也沒有畫法（`drawProp` 的 default），這裡一樣不畫。
- 手做房間的主題沒有 `props.tree` 時，`tree` 的地標（landmark，沒有自己的變體）在 1.10 樹冠變體是 NaN；這裡用 1。

## 給協調者

- 進度一行：**#59 做完**：新畫面畫出房間自己的障礙物——起點房的營火／火盆（底座立牌＋同一份 pixelfx 火焰）、地板小洞補的樹與石頭（217 個裡主題沒蓋住的 78 個，暮穗林 13 棵樹全部補上）、手做房間的樹石與遺跡柱；樞光庭的刻度柱維持 #45 的畫法、不重複。快照只多不改（scenes.json 的 4 個景物鍵＋4 個影子鍵＋6 幀的淡出、zone_lavaland 的景物與影子）。筆記 `docs/hd2d/F8_ROOM_OBSTACLES.md`。
- 檔案地圖：`src/render/hd2d/` 那一段加「`room_obstacles.js` 房間自己的障礙物（room.circleObstacles／rectObstacles：小洞的樹石、手做房間的樹石與遺跡柱、區域主題的道具）→ 景物立牌（scenery.js 在區域主題種完之後呼叫；主題已經蓋住的不重複；營火、火盆的底座在 room_objects.js、火焰是 room_fx.js 的 propFireFx）」；tests 那一段加「`hd2d_room_obstacles.test.mjs`（#59：起點房的營火／火盆、每個小洞都有東西、暮穗林 0182 的樹）」。
- **合併注意（#60）**：`scenery.js` 的 `buildScenery` 多一行 `plantObstacles(ctx)`（區域主題 `plant` 之後），`ctx` 改成先建一個物件再傳；#60 改這個檔時保留這一行。
- 代替使用者決定的：障礙物的樹是一張立牌（1.10 樹冠在最上層、樹幹在地上），蓋到角色時照 #46 淡出；樹冠不晃。
