# HD-2D：覆蓋層——血條、傷害數字、互動提示、頭上的記號（issue #37）

2026-12-09。分支 `hd2d`。網址加 `?view=hd2d` 才看得到；舊畫面的輸出逐幀不變。

## 做了什麼

新畫面多一層「覆蓋層」：畫在三維場景（以及之後的後製）**之後**，位置跟著 3D 裡的東西。

- 敵人血條（受傷、出生完、不是首領才有，同 1.10）、守鋒破綻的三把小刀尖、先鋒權的六格進度。首領血條本來就是介面（`hud.js` 的 DOM），兩種畫面都一樣。
- 傷害數字（打到敵人、召喚物、英雄的三種顏色＋治療的綠色；暴擊放大、0.7／0.95 秒）。
- 浮空字（格擋、破勢、首領轉階）、準星（首領標記、幻象現身點）、橫幅（清房）。
- 互動提示：可以按 F 的東西（沒用過的房間道具、甦醒的祭壇、混沌漩渦、礦石）腳下的呼吸光圈、頭上的小菱形；按住 G 分解的進度圈（`setHoldMarker`，骨架時先存著不畫）。

## 做法

| 檔案 | 負責 |
|---|---|
| `src/render/hd2d/overlay.js` | 覆蓋層的狀態（數字、標記、進度圈）、`describe` 產生場景描述的 `overlay`（純資料）、`paint` 照記號表畫；`headTopOf`＝敵人頭頂高度 |
| `src/render/hd2d/overlay_marks.js` | **記號表（接口）**：每一種東西一筆（怎麼收、怎麼畫） |
| `src/render/hd2d/overlay_events.js` | 事件 → 浮空字、準星、橫幅（照 `event_fx.js` 同一個分支的格式、顏色、文字、壽命）。傷害數字 2026-12-11 起由 `event_fx.js` 經 `fx_layer.js` 的 `onNumber` 直接交進 `overlay.store.number`（只有一份） |
| `src/render/hd2d/overlay_canvas.js` | 疊在 `#game` 上面的 2D 畫布（CSS `.hd2d-overlay`：`position: fixed`、不擋滑鼠）；`create_view.js` 建立、交給 `view.js` 的 `overlayLayer` |
| `src/render/hd2d/camera.js` | 多兩個純函式：`pointToScreen(pose, x, 高度, y)`（空中的點）、`liftToScreen(pose, x, y, up)`（立牌上的點：腳底往上 up 個世界單位）；`groundToScreen` 改成 `pointToScreen` 高度 0（結果一樣） |
| `src/render/hd2d/view.js` | 四個小掛點：`setWorld` 清空、`handleEvents` 交給覆蓋層、`update` 推進、`drawFrame` 把 `overlay` 放進場景描述＋畫到覆蓋層的畫布；`setHoldMarker` 交給覆蓋層 |

1. **分開的 2D 畫布，不是 WebGL 裡的最後一道**：疊在 WebGL 畫布上面，之後 #36 的景深、泛光只處理 WebGL 畫布，碰不到它。也不用每幀把覆蓋層上傳成貼圖（試作被懷疑最貴的就是每幀上傳）。它放在 `#hud`、`#ui` 前面（DOM 順序），介面與過場黑邊（`.cinema`）在它上面。
2. **位置＝用「畫出來的鏡頭」投影**：場景描述裡的 `camera`（含震動、縮放）。不能用瞄準用的鏡頭（`rig.aimPose`、`worldToScreen`）：那個不含震動，覆蓋層會跟立牌差一個震動的位移（測試會紅）。
3. **頭上的點沿著立牌往上**：立牌後仰的角度＝俯角（面向鏡頭），所以「腳底往上 up」的那一點跟腳底同一直排、同一個深度（`liftToScreen`，式子跟 `three_scene.js` 立牌著色器同一條）。敵人頭頂高度照 1.10 的 `headTopOf`：**待機姿勢第 0 格**的精靈高度 × 小頭目 1.3 × 獵人體型（不跟著出招跳動；沒有繪製器＝判定半徑 × 2.6）。格從貼圖集拿（`enemyFrame` 用最小的待機姿勢）。
4. **像素大小照 1.10**：覆蓋層的邏輯寬度 620 像素（`OVERLAY_W`，焦點那一排 1 世界單位＝16 像素），字與血條跟 1.10 一樣大；畫布的實際像素＝視窗 × pixelRatio（跟 three.js 的畫布一樣），畫的時候 `setTransform(k)`。**位置對齊到實際像素**，不是 620 的格：對齊到 620 的格會跟立牌差到 1 格、鏡頭移動時一格一格跳。
5. **推鏡時大小不變、位置跟著**：縮放只改投影（位置），字與血條不放大（1.10 是整張畫面放大）。
6. **畫法兩套畫面共用**：從舊畫面原樣抽出 `paintHpBar`、`paintGuardPips`、`paintVanguardStacks`、`paintReticle`、`paintFloatingText`、`paintBanner`（`overlay.js`）、`paintFloatingNumber`、`numberRecord`、`stepNumbers`（`vfx.js`）、`paintDiamond`、`paintHoldRing`，並 export `interactables`、`stones`、`colorOf`（`interact_marks.js`）。舊畫面改呼叫它們，**輸出逐幀不變**（見「測試」）。
7. **腳下光圈是地面上真的圓**（32 段多邊形，每一點投影過去），不是 1.10 壓扁 0.45 的橢圓——新畫面有真的鏡頭（記憶：斜視的假壓扁只適用舊畫面）。注意：它畫在覆蓋層，**會蓋在角色的腳上**（1.10 是畫在角色下面的發光層）；光圈很淡、只有 1 像素寬，先這樣，使用者看了覺得怪再改成貼地的網格（那樣會被景深與泛光處理）。
8. **數字不用 `Math.random`**：數字往旁邊飄的速度用覆蓋層自己的固定亂數（進房重設），同一段事件每次一樣，才能進場景描述的快照。
9. **空的時候不清畫布**：這一幀沒有東西、上一幀也沒有 → 什麼都不做。

### 場景描述的 `overlay`

```js
overlay: { items: [
  { mark: "hp", id: 敵人 id, slot: 0, at: { x, y, up }, s: { nx, ny }, room: 6, hp, maxHp, r, elite },  // 頭上記號：slot＝從頭頂往上已經疊了幾像素
  { mark: "number", at: { x, y, up: 0 }, s, text, t, life, crit, color, scale },                       // 釘在世界的東西
  { mark: "banner", text, color, k },                                                                   // 固定在畫面的東西（沒有 at、s）
  …
] }
```

`at`＝世界裡的點（`up`＝沿著立牌往上幾個世界單位）；`s`＝它用 `camera` 投影到畫面的比例（0–1，左上 0）。畫的時候 `x = s.nx × W`、`y = s.ny × H − slot`（覆蓋層像素）。資料裡只放純資料，不放實體。

## 接口：記號表（給 #38、#47 與之後的票）

`src/render/hd2d/overlay_marks.js` 三張表，**加一筆就好，不用改 `overlay.js`**：

```js
// 頭上的記號（每隻敵人：活著、出生完、不是首領；照表的順序從頭頂往上疊，互不重疊）
HEAD_MARKS.push({
  key: "hunter",                                        // 不要叫 kind（tools/event_scan.mjs 會把 x.kind === "…" 當成事件）
  of: (e, env) => (e.hunter ? { room: 7, ... } : null), // room＝佔幾像素高；null＝這隻沒有
  paint: (ctx, item, x, y, env) => { ... },             // (x, y)＝這一格的底邊中心（覆蓋層像素）；這一格是 [y − room, y]
});
// 釘在世界裡的東西（order 小的先畫；頭上記號整組在 HEAD_ORDER＝30）
WORLD_MARKS.push({ key, order, collect: (world, env) => [{ at: { x, y, up }, ...資料 }], paint: (ctx, item, x, y, env) => { ... } });
// 固定在畫面上的東西
SCREEN_MARKS.push({ key, collect: (world, env) => [資料], paint: (ctx, item, env) => { ... } });
```

- 收的時候的 `env`：`hero`、`time`（畫面時間）、`headTop(e)`（敵人頭頂離腳下幾個世界單位）、`hold`、`numbers`、`markers`（格式同舊畫面的 `rc.markers`）、`noText`（標題的示範戰鬥＝true）。
- 畫的時候的 `env`：`W`、`H`（覆蓋層像素）、`time`、`project(x, y, up)` → `{ x, y }`（要畫多個點的東西用：連線、地上的圈）。
- 1.10 的頭上順序是「血條 → 幻膚護盾條 → 幻膚菱形 → 獵人三角」（`draw_world.js`）：#38 照這個順序接在 `hp`、`guardedge` 後面。小頭目的特技名稱（1.10 畫在血條位置往上 8 像素，不管有沒有血條）也是一筆頭上記號。
- 幻膚的「迷惘時畫面邊緣泛粉紅」是畫面上的東西 → `SCREEN_MARKS`；聖庇連線 → `WORLD_MARKS`（`project` 兩個點連線）。
- #47 的首領名稱字卡與電影黑邊現在是運鏡導演的 DOM（`camera_director.js` 的 `.cinema`，兩種畫面都有）；要改畫在畫布上才用 `SCREEN_MARKS`。

## 還沒接的（刻意）

- `event_fx.js` 裡其他會加浮空字或橫幅的分支：詛咒與清醒夢（`curse_fx.js`）、首領之魂、小魂、商店買賣、升級、阿尼達、狂怒…。`overlay_events.js` 只接了命中、治療、格擋、破勢、首領標記、首領轉階、幻象現身點、清房。
  - **如果之後新畫面直接跑 `event_fx.js`**（特效那一套，#34／#47 可能這樣做）：把 `overlay.store` 當成它的 `markers` 與 `vfx.number` 交給它（格式一樣），然後刪掉 `overlay_events.js`。
- 敵人蓄力時的發光（`markers` 的 `"charge"`）不是覆蓋層的東西（是身體的發光），留給特效那一邊。
- 幻膚、獵人、小頭目、靈薄獄的記號：#38 用記號表接。

## 測試

`tests/hd2d_overlay.test.mjs`（10 個；房間從 `tests/arena.mjs` 搭、經過真的新畫面＋假的後端）：

1. 空中的點：`pointToScreen`＝three.js 的投影（`applyPose` 之後；縮放、震動、寬高比四種）；高度 0＝`groundToScreen`。
2. 立牌上的點：跟腳底同一直排，畫面上的高度＝up ÷（2 × 腳底深度 × tan 半視野）（獨立推出來的式子）。
3. **血條的錨點＝敵人頭頂投影到畫面**：頭頂高度用**舊畫面**量的 `headTopOf`（獨立的答案），鏡頭移動、推鏡拉近（1.5）、震動四種情況都對；跟立牌腳底同一直排。把錨點改用瞄準用的鏡頭、或拿掉小頭目的 1.3 倍，這個測試都會紅（試過）。
4. 血條只畫受傷、出生完、不是首領的。
5. 傷害數字：數字與顏色、釘在打中那一點、0.68 秒還在、0.73 秒只剩暴擊、0.96 秒都沒了。
6. 同一段真的戰鬥跑兩次，數字（含飄的速度）一模一樣（改用 `Math.random` 會紅，試過）。
7. 互動提示：光圈與小菱形的位置（小菱形＝沿著立牌往上 30 像素）、用過的不畫、站在旁邊淡、進度圈出現與消失。
8. 接口：表裡多一筆就疊在血條上面（slot 6）、資料原樣帶出、`of` 回傳 null 的不畫；三張表各 `push` 一筆，收得到、也真的畫出來（表在模組載入時先建好對照的寫法會紅：一開始就是這樣寫的，改成每次從陣列現查）。
9. 畫到畫布（假的 2D context）：這一幀出現的九種記號都畫得出來、血條畫在投影的位置、橫幅與準星有畫。

舊畫面逐幀不變：臨時腳本用 `tests/render_rig.mjs` 錄暮穗林戰鬥房與裂冠首領房各 600 幀（自動駕駛、塞兩個互動道具、按住分解的圈、格擋與清房的事件），每一幀所有畫布呼叫的雜湊改之前／改之後完全相同；故意改血條顏色、小菱形、數字位置，雜湊就變（證明錄得到）。腳本沒留下。

場景描述快照 `tests/hd2d_scene/scenes.json` **重寫**：每一幀多了 `overlay` 鍵，其他鍵一個字都沒變（腳本比過 44 幀）；快照裡有血條 40、守鋒破綻 62、傷害數字 68 筆。

## 踩過的坑

- **記號表不能在模組載入時先建好對照表**（例：`new Map(HEAD_MARKS.map(…))`）：其他票用 `push` 加的那一筆會被收進場景描述、畫的時候卻找不到而丟錯。現在每次從陣列現查（項目很少，不影響效能）。

- `skillArena` 在原版房間裡暖身不會走進戰鬥區段（S2 的坑）→ 沒有敵人可打。測試改用 `emptyRoom` 直接放敵人。
- 舊畫面的 `vfx.drawOverlay` 是「每個數字設 globalAlpha，全部畫完才設回 1」：抽出來的 `paintFloatingNumber` 不能自己設回 1，不然畫布呼叫多了幾筆（像素一樣，但逐幀對照會不同）。
- 用 Python 的 `str.replace` 改測試檔時，`"};\n"` 一次換掉所有出現的地方——改大段時直接重寫整個檔案比較穩。
- 預覽分頁藏起來時 `requestAnimationFrame` 不跑：看畫面要 `__db.freeze(true)` ＋ `__db.advance(n)`。

## 量測

量測頁 `/demos/perf/?view=hd2d&auto=1`，Claude 預覽分頁（**沒在畫面上**、視窗 1197×907、dpr 1、M3 Pro；不是正式量法）：

| 場景 | 有覆蓋層 | 同時段拿掉覆蓋層 | 「其他」（含畫覆蓋層） |
|---|---|---|---|
| 一般戰鬥 | 0.53／0.55 | 0.59 | 0.02 |
| 首領戰 | 0.56／0.55 | 0.62 | 0.01 |
| 敵人多 | 0.59／0.58 | 0.59 | 0.03 |

有沒有覆蓋層的差別在誤差內（兩次有、一次沒有，同一個時段）。畫覆蓋層的時間算在拆解的「其他」，另外記在 `stats.overlay`。同時段舊畫面 10.56／40.07（分頁藏起來時節流，不可信）／11.28。

## 怎麼在瀏覽器檢查

1. `npm start`，開 `http://localhost:5173/?mute=1&view=hd2d`，開新局進暮穗林戰鬥房（`__db.setDemo(true)` 讓自動駕駛打）：打到敵人有數字、受傷的敵人頭上有血條（小頭目在更高的地方）、清房有「清除」橫幅、祭壇甦醒後腳下有光圈、頭上有小菱形。
2. 鏡頭震動：`__db.renderer.camera.shake = 1`，血條與數字跟著立牌一起震、不漂。
3. 首領房（`__db.session.dev({ type: "boss" })`）：登場推鏡拉近時，`__db.renderer.overlay.store.number(x, y, 999, { crit: true })` 放一個數字在首領腳下，位置對、字不放大；過場黑邊蓋在覆蓋層上面。
4. 不加 `view` 開一次，舊畫面一切照舊。
