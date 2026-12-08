# HD-2D 第 2 階段：新畫面的骨架（issue #30）

2026-12-09。分支 `hd2d`。網址加 `?view=hd2d` 才看得到；不加還是舊畫面，玩家看不出差別。

## 做了什麼

網址 `?view=hd2d` 進暮穗林的房間：透視鏡頭俯角 70°、平的地面（貼進房時畫好的整張地面圖）、英雄是面向鏡頭的立牌，可以走、滑鼠指哪裡就瞄哪裡。敵人、投射物、召喚物、撿取物先畫成地上的圓點替身（紅＝敵人、黃＝投射物、青＝召喚物、綠＝撿取物），#31 換成立牌。特效、預警、光影、血條都還沒有（之後的票）。

## 結構（`src/render/hd2d/`，一個檔案一件事）

| 檔案 | 負責 | 用不用 three.js |
|---|---|---|
| `src/render/create_view.js` | 建立畫面的唯一入口：`viewKind`、`loadView`、`createView` | 否（HD-2D 時才動態載入 three_scene.js） |
| `hd2d/camera.js` | 鏡頭換算的純函式：`cameraPose`、`groundToScreen`、`screenToGround`；常數 `PITCH`＝70、`FOV`＝30、`VIEW_W`＝38.75 | 否 |
| `hd2d/camera_rig.js` | 鏡頭狀態：跟隨（tick 上追 14%）、運鏡導演的目標與縮放、房間邊界、震動；`screenToWorld`／`worldToScreen` | 否 |
| `hd2d/frames.js` | 立牌的格：一個姿勢畫一次（現有繪製器 → PixelBuffer）、照鍵快取；`heroFrame` | 否 |
| `hd2d/scene_desc.js` | 場景描述：`describeScene(world, { time, pose, frames, spriteAsset })` → 純資料 | 否 |
| `hd2d/view.js` | 新畫面本體：對外介面跟舊畫面一樣；每幀 update → 場景描述 → 交給後端 | 否（後端由外面給） |
| `hd2d/three_scene.js` | three.js 後端（薄的一層）：地面、立牌、替身；`applyPose` | 是 |
| `src/render/hero_pose.js` | 英雄的朝向與姿勢（從 `draw_world.js` 抽出來，兩套畫面共用） | 否 |

新畫面**不碰舊畫面的內部狀態**：不建立舊畫面、不讀 `internals.rc`、不借它的畫布。用到的共用模組都是有明確介面的獨立模組：運鏡導演 `camera_director.js`（新畫面自己建一個）、地面圖 `ground.js` 的 `buildGround`（給世界、回傳一張畫布）、角色繪製器 `paintStyledHero`、英雄姿勢 `hero_pose.js`。試作 `demos/hd2d/` 的結構完全沒有沿用，只用了它的數字（70°、視野 30°、38.75 單位寬）。

### 建立畫面的介面

```js
import { createView, loadView } from "./render/create_view.js";
await loadView(params.get("view"));            // ?view=hd2d 時先載 three.js；舊畫面什麼都不載
const renderer = createView(canvas, { assets, content, view: params.get("view") });
```

- 一張畫布只能有一種 context：`createView` 在任何東西碰 `#game` 之前決定用哪一套。
- `box: true`（圖鑑、大廳的小框預覽）到 #48 之前**一律用舊畫面**（`viewKind("hd2d", { box: true })` ＝ "2d"）。
- 新畫面對外的函式跟舊畫面一樣：`setWorld、render、update、drawFrame、handleEvents、tickCamera、screenToWorld、worldToScreen、resize、setShakeScale、setHoldMarker、setAssets、preloadAllFx、setFollow、size、camera、fxReady`，另外多一個 `gl`（量測頁等顯示卡做完用）。
- `createHd2dView(canvas, { assets, backend })`：後端一定要給。瀏覽器裡 `createView` 給 three.js 的後端；測試給假的（`tests/hd2d_rig.mjs`），所以 node 裡可以建出真的畫面、走真的鏡頭與場景描述。
- 主程式 `src/main.js` 與量測頁 `demos/perf/bench.js` 都改用 `createView`。`main.js` 在最上層 `await loadView(...)`（模組可以）。

## 鏡頭的算法（`camera.js`）

- 座標：世界 (x, y) ＝ three (x, 0, y)；地面是 y＝0；鏡頭在南邊（世界 y 大的那一側）往北、往下看。
- 姿態：`target = 焦點 + 震動位移`、`eye = target + (0, sin70°·d, cos70°·d)`。往前 `(0, −sin, −cos)`、往右 `(1, 0, 0)`、往上 `(0, cos, −sin)`。
- 距離 d：不縮放時焦點那一排剛好 38.75 單位寬：`d = 38.75 ÷ (2 · tan(15°) · 寬高比)`。
- 縮放：`tan(半視野) ÷ zoom`（鏡頭不動、視野變窄）＝ 1.10 的「從畫面中心放大」；three.js 的 `camera.zoom` 用的是同一個公式，所以 `applyPose` 直接把 zoom 交給它（有測試驗 three.js 投影＝純函式）。
- 螢幕點用 0–1 的比例 `{ nx, ny }`（左上 0）；換成視窗座標由 `camera_rig.js` 乘上畫布的 `getBoundingClientRect()`（畫布不在視窗左上角也對）。
- 70° 俯角下整個畫面都看得到地面（最上面那條視線仍往下 55°），`screenToGround` 不會落空。
- 16:9 的畫面看得到前後約 23 單位（1.10 是 21.8；地面前後在畫面上剩 94%）。

### 決定：瞄準不含震動、含縮放

- **滑鼠瞄準與隊友名牌（`screenToWorld`／`worldToScreen`）用不含震動的姿態**，畫出來的姿態才有震動。跟 1.10 一樣：畫面震的時候瞄準不抖；`input.js` 檔頭寫的「不含鏡頭震動，重播一致」照舊成立。兩個方向用同一個姿態，所以畫面層的來回換算也不偏。
- **運鏡的縮放兩邊都算**：1.10 的瞄準沒算縮放（縮放在後製做），推鏡時滑鼠會偏一點；新畫面修正成指哪裡打哪裡。
- 測試：純函式的來回換算在「震動放在同一個姿態裡」時不偏；畫面層「震動中同一個滑鼠位置瞄到的地面點不變」。

### 鏡頭跟隨（`camera_rig.js`）

照 1.10：每個模擬 tick 追上 14%；焦點在英雄上方半格（英雄稍微偏下）；運鏡導演有目標時照它的速度追、縮放照它的；房間邊界＝鏡頭看到的範圍不超出房間外 7 格再往內半格（左右看焦點那一排、上下看畫面中間那一直排）。震動的公式跟 1.10 一樣（像素 ÷ 16 換成世界單位）。**這一版還沒有任何東西讓鏡頭震**：1.10 的震動來自事件特效（`event_fx.js`，綁在舊畫面的共用狀態上），#47 接。

## 場景描述（`scene_desc.js`）

```js
{
  room: "room.spec_0156",
  camera: { eye, target, pitch, fov, aspect, zoom, dist, forward, right, up, tanY, tanX },  // 畫出來的姿態（含震動）
  ground: { key: "房間|種子", x: -7, y: -7, w: 房間寬 + 14, h: 房間高 + 14 },             // 平的地面
  billboards: [{ id, kind: "hero", frame: "格的鍵", foot: { x, y }, size: { w, h }（世界單位）,
                 anchor: { x, y }（腳底在格裡的比例，從左上）, flipX, lean: 70, fade, sortY }], // 照 sortY（腳底 y）由遠到近
  standIns: [{ id, kind: "enemy"|"summon"|"projectile"|"pickup", x, y, r }],                 // #31 換成立牌
}
```

- 1 格像素＝1/16 世界單位（跟 1.10 一樣大）；立牌整片後仰 70°（＝俯角，面向鏡頭；決定 17）。
- 英雄的格鍵跟舊畫面的精靈快取鍵一樣（`heroStyled|角色|朝向|移動|第幾格|武器在手上`），姿勢規則是同一份 `hero_pose.js`。
- 倒地的隊友 `fade` 0.35、失聯 0.55、已離開的不畫（同 1.10）。
- 沒有房間＝`null`（後端畫底色）。

### 立牌怎麼畫（`three_scene.js`）

一片 1×1 方塊＋自己的著色器：在頂點著色器裡照格的大小與腳底錨點擺好、後仰，**深度一律用腳底那一點的深度**（試作的做法）——前後順序照腳底，上半身不會插進後面的東西。貼圖：每一格一張 `DataTexture`，照格的鍵快取，只上傳一次（#31 換成貼圖集）。地面：整張 `buildGround` 的畫布當一張貼圖（放大用最近點、縮小用 mipmap）。色彩空間不轉換（輸出 `LinearSRGBColorSpace`），顏色跟 1.10 的像素數值一樣。內部解析度寬 1240（`RENDER_W`：像素圖 1 格像素＝畫面 2×2）。

## 測試

- `tests/hd2d_camera.test.mjs`（純函式）：焦點在正中、焦點那一排左右剛好 ±19.375、畫面往上＝世界 y 變小、透視（遠的窄）、16:9 看得到前後約 23 單位、zoom 2 只看到一半寬、震動讓焦點偏掉；來回換算 7 種情況（三種寬高比、縮放 0.8／1.35、震動、縮放＋震動）× 49 個螢幕點（含四角與邊緣）都不偏。
- `tests/hd2d_view.test.mjs`（真的畫面＋假的後端）：
  - **滑鼠指到的地面點＝送進模擬的瞄準點**：`worldToScreen` 拿到地面點的視窗座標 → 對假的視窗發 mousemove → 真的 `createInput` 取命令 → 模擬走一步 → `hero.input.ax/ay` 剛好等於那個點、瞄準方向對。
  - 螢幕 → 地面 → 螢幕（畫布不在視窗左上角）；震動中瞄準不變、畫出來的鏡頭有震；畫出來的鏡頭把英雄的腳放在 `worldToScreen` 說的位置；three.js 的投影＝純函式（含縮放、震動）；`viewKind` 與介面的函式齊全。
- `tests/hd2d_scene.mjs`＋`tests/hd2d_scene.test.mjs`＋基準 `tests/hd2d_scene/scenes.json`：**場景描述的快照**（照特效解析快照的做法：一行一個鍵、`--write` 重寫）。兩個場景都從 `tests/arena.mjs` 搭：暮穗林原版戰鬥房 `room.spec_0156`（走進戰鬥區段、四個方向、普攻）、裂冠首領房 `room.spec_0155`（登場運鏡拉近到 1.44）。另外測：快照真的涵蓋到該有的東西、立牌照腳底排序、倒地半透明、沒有原版可走格的房間（標題的示範戰鬥 `room.grove_crossing`）與沒有房間都畫得出來。
- `tests/hd2d_rig.mjs`：假的視窗（EventTarget，會收滑鼠事件）、假的畫布、假的後端。
- 抽出 `hero_pose.js` 前後，用舊畫面的測試台（`tests/render_rig.mjs`）錄三位角色各 400 幀，每一幀的畫布呼叫雜湊都相同（臨時腳本，沒留下）。
- `npm test` 1411 全過；特效解析快照、事件快照、單人與回放基準沒重寫；`src/sim`、`src/run`、`src/net`、`src/vendor` 沒動。

## 踩過的坑

- 16:9 才是 1.10「看得到前後 21.8 單位」的條件；4:3 時是 29 單位。測試別拿 4:3 對 21.8。
- `skillArena` 在原版房間裡暖身不會走進戰鬥區段（英雄出生點離區段中心 9 格）→ 沒有敵人。快照的戰鬥場景先走到第一個戰鬥區段的中心。
- 裂冠的登場要往前走約 110 tick 才觸發；只走 60 tick 什麼都不會發生。
- three.js 的 `DataTexture` 第 0 列在貼圖的下緣（v＝0），所以著色器取樣用 `1 − v`；地面的 `CanvasTexture` 預設 `flipY`，平放後圖的上緣在世界 y 小的那邊，剛好對。
- 透視鏡頭下遠的那一排比焦點那一排寬：房間靠右或靠左時，畫面上方會露出地面圖外的底色（平的地面只有房間＋7 格）。#32 的地形會補。

## 量測

量測頁 `demos/perf/?view=hd2d`（`&auto=1` 自動開始）量新畫面；不加 `view` 量舊畫面。新畫面的 `gl` 給量測頁等顯示卡做完。
在 Claude 預覽分頁（視窗 1197×907、dpr 2、M3 Pro，**不是正式量法的 1024×768**）試跑一次：三個場景畫一幀平均都是 0.42 ms（95% 0.6–0.7）、進房建畫面 71／93／171 ms。骨架只畫地面與一張立牌，這個數字沒有參考價值，只證明量測頁能量新畫面；正式數字由協調者照「每階段的量測紀錄」的量法量。敵人多的場景是熔脊（不是暮穗林）：地面圖照熔脊的主題畫，其他照骨架的做法。

## 怎麼在瀏覽器檢查（給協調者）

1. `npm start`，開 `http://localhost:5173/?mute=1&view=hd2d`。標題的示範戰鬥就是新畫面（看得到透視的地面）。
2. 開新局進一間暮穗林戰鬥房：WASD 走動（鏡頭跟著、到房間邊緣停）、滑鼠移到不同方向（英雄轉身：上＝背面、下＝正面、左右＝側面且朝左會翻）、左鍵普攻（往滑鼠的方向揮，敵人的紅點被打掉）。`__db.renderer.camera.focus` 看鏡頭焦點；`__db.renderer.screenToWorld(x, y)` 跟 `__db.session.world.hero.input.ax/ay` 應該一樣。
3. 進裂冠首領房：登場運鏡推到首領、拉近，演完回到英雄。
4. 不加 `view` 開一次，確認是舊畫面、一切照舊；圖鑑的小框預覽在兩種網址下都是舊畫面。
5. 量測頁 `/demos/perf/?view=hd2d&auto=1` 與不加 `view` 的各量一次。

## 還沒做（之後的票）

- 敵人等的立牌、貼圖集、出手中跟著瞄準方向的武器（#31）；地形（#32）；預警（#33）；特效（#34）；光影、景深、泛光（#36）；血條、傷害數字、按住分解的進度圈（#37，`setHoldMarker` 先存著不畫）；房間物件（#38）；鏡頭震動與閃光的來源（#47）；小框預覽、多人客端、標題（#48）。
- 這一版的 `handleEvents` 只看運鏡（過場、推鏡）。
