# HD-2D：預警畫真正的判定形狀（issue #33）

2026-12-09。分支 `hd2d`。網址加 `?view=hd2d` 才看得到；舊畫面不變（照舊壓扁 0.8）。

## 做了什麼

新畫面的預警貼在地面上，形狀＝模擬真正的判定形狀，沒有舊畫面假斜視的壓扁：

- 敵人招式的範圍預警（`telegraph` 事件；`src/sim/areas.js` 的 circle 圓、arc 扇、rect 矩形、ellipse 橢圓）。
- 持續區域的外框（`ink.zone` 事件：箭雨、燃燒地面、冰地…；顏色照 `ZONE_TELEGRAPH_STYLE`）。
- 蓄力記憶的放出範圍（`src/sim/skills/charge_preview.js`，只畫自己的英雄）。

外觀照舊畫面 `vfx.js` drawTelegraph 的數字：淡底色、隨進度長大的內層（圓／扇／橢圓的半徑乘進度；矩形從後緣往前長）、外框（1 像素＝1/16 格；首領 2 像素）、進度過 0.82 外框閃白；持續區域固定淡底、不長、不閃。
外框的閃爍原本用真實時間（`performance.now()`），新畫面改用畫面時間（同一個狀態畫兩次一樣）。

## 結構

| 檔案 | 負責 |
|---|---|
| `src/render/hd2d/telegraphs.js` | 預警的狀態：事件 → 加／移動／收掉（同 `event_fx.js`）；每幀的更新（後援收掉、持續區域到期、會移動的預警跟著模擬實體，同 `renderer.js` update 的順序）；`describe` 產生場景描述的 `telegraphs`（純資料）。存放直接用舊畫面的預警表 `createVfx()`（只用它的 telegraphs／add／remove／sync／reconcile），時機才會完全一樣 |
| `src/render/hd2d/telegraph_mesh.js` | 純函式：預警 → 貼地三角形。`shapeOutline(shape, p)` 外框多邊形、`telegraphMesh(list)` → 底色＋內層（一般混色）、外框＋閃白（加亮混色，代替舊畫面發光層的泛光）。頂點直接寫成 (x, 高度, y)，不經過旋轉 |
| `src/render/hd2d/three_scene.js` | 兩個網格、每幀換頂點（容量不夠才重配）；畫在地面之後、替身與立牌之前，不寫深度 |
| `src/render/hd2d/scene_desc.js` | 場景描述多一個鍵 `telegraphs`（畫的順序：持續區域 → 一般預警 → 自己的蓄力範圍） |
| `src/render/hd2d/view.js` | `handleEvents` 交給 telegraphs、`update` 推進、`setWorld` 清空 |
| `src/render/vfx.js` | 多 export 一個 `ZONE_TELEGRAPH_STYLE`（原本是 `event_fx.js` 裡的私有常數 ZONE_STYLE，搬過來兩邊共用；舊畫面行為不變） |

場景描述的一筆預警：

```js
{ id, source: "zone"|"area"|"charge", shape（模擬的判定形狀，原樣照抄）, style, p（0..1）,
  fill, inner（持續區域＝null）, edge（[r, g, b, a]，顏色 0–255）, edgeWidth（世界單位）, flash（閃白的透明度） }
```

## 測試（`tests/hd2d_telegraphs.test.mjs`）

都從 `tests/arena.mjs` 搭房間、經過真的新畫面（假的後端）：

1. **形狀原樣進場景描述**：用寫死的數字 `spawnArea` 圓、朝南的扇、超過半圈的扇、斜放的矩形、rx ≠ ry 的橢圓，場景描述的形狀跟寫死的一模一樣。
2. **貼地網格＝判定**：外框上的每一點往裡推 0.02 格在 `shapeHits` 裡、往外推在外面；底色每個三角形的重心在判定裡；高度是貼地的一點點。試過把圓壓扁 0.8、把矩形上下鏡像，這個測試都會紅。
3. **進度**：剛出現 0、30 tick 後 0.5（60 tick 的預警）、快命中閃白、命中那一下收掉、被取消收掉。
4. **時機跟舊畫面一樣**：曙核守望者（`enemy.light_warden`，圓、扇、矩形都有、同時最多十幾個）打 900 tick，同一個世界的事件同時交給舊畫面（`tests/render_rig.mjs`）與新畫面，每個 tick 比預警的編號與形狀；再丟一個持續 0.5 秒的區域，兩邊同一幀收掉。
5. **蓄力範圍＝放開的判定**：霜擋、烈陽砸、積霆，蓄力中場景描述的形狀＝放開後 `skill.fx` strike 的判定形狀（差一個 tick 的蓄力以內）。
6. **環形**：模擬沒有環形，用一圈矩形拼（`zone_special_erebos_kit.js` warnRing）；每一塊照原樣畫，拼起來 4 格處都蓋到、2.5 與 5.5 格處都沒有。
7. **後援收掉**：範圍在模擬裡不在了、卻沒收到收掉的事件（多人掉事件）→ 0.6 秒後收掉。

把「預警跟著模擬實體移動」或「後援收掉」拿掉，對應的測試會紅。**沒有測到**：`telegraph.move` 事件（小頭目血棘主刺、冰環的圈）——照抄 event_fx.js 的一行，沒有專門的測試。

場景描述快照 `tests/hd2d_scene/scenes.json` 重寫了：差異只有每一幀多了 `telegraphs` 鍵（其他鍵一個字都沒變；11 幀有預警）。

## 踩過的坑

- **模擬裡沒有「環」**：`areas.js` 只有圓、扇、矩形、橢圓。環形預警在模擬裡是一圈矩形（warnRing）或扇環（arcDonutTelegraph）拼出來的，新畫面照每一塊原樣畫。
- **沒解決：絕望首領的扇環預警在模擬裡就壓扁了**：`src/sim/batches/zone_despair_kit.js` 的 `arcDonutTelegraph` 為了配合舊畫面的 0.8，把每一塊矩形的位置、方向、寬度都照 0.8 擺（真正的判定 `hitsArcDonut` 沒壓扁）。新畫面照原樣畫，看起來會是一個前後扁掉的環、跟判定對不上。要改模擬（這張票不能動）才修得好；畫面那邊不做「反壓扁」的猜測。等使用者決定要不要開票。
- **舊畫面的持續區域編號整個行程共用**（`event_fx.js` 的 zoneSeq 是模組變數）：測試在整套跑的時候編號跟新畫面不一樣。對照測試只比持續區域的形狀，不比編號。
- **舊畫面不畫橢圓**（`vfx.js` drawTelegraph 沒有 ellipse 分支）：新畫面會畫。目前模擬裡橢圓只用在英雄自己的判定（不發預警），所以看不出差別。
- **不要呼叫 `setGroundSquash`**：它是模組變數，同一頁的圖鑑小框還在用舊畫面。新畫面根本不經過舊的畫法，用不到它。
- 裂冠的預警很少（自動駕駛 1200 tick 只有 5–6 個矩形），對照測試改用曙核守望者。

## 怎麼在瀏覽器檢查

1. 在這個工作資料夾 `PORT=5193 node tools/serve.mjs`，開 `http://localhost:5193/?mute=1&view=hd2d`。
2. 主控台：`__db.actions.newRun({ heroId: "hero.verdedge", seed: 12345 }); __db.session.dev({ type: "god" }); __db.session.dev({ type: "boss" })`。
3. 走進首領區段（或 `__db.session.world.hero` 改位置），裂冠登場後出招：矩形從牠身上往英雄的方向伸出去、從後緣往前填滿、快命中閃白。
4. 五種形狀一次看：
   ```js
   const { spawnArea } = await import("/src/sim/areas.js"); const w = __db.session.world, h = w.hero;
   [{ kind: "circle", x: h.x + 5, y: h.y - 3, r: 2.5 }, { kind: "arc", x: h.x - 4, y: h.y - 2, r: 4, dir: Math.PI / 2, halfArc: 0.6 },
    { kind: "rect", x: h.x + 1, y: h.y + 3, dir: 0.3, offset: 2, length: 4, width: 1.5 }, { kind: "ellipse", x: h.x - 5, y: h.y + 4, r: 3, rx: 3, ry: 1.5 }]
     .forEach((shape) => spawnArea(w, { team: "enemy", shape, delay: 20, damage: 0, style: "boss" }));
   ```
   扇形朝畫面下方（南）、圓在透視下近大遠小但是真的圓。
5. 不加 `view` 開一次：舊畫面的預警照舊（壓扁 0.8）。

已在預覽分頁看過第 3、4 步（截圖時的位置與方向都對）。

## 量測

`/demos/perf/?view=hd2d&auto=1`，Claude 預覽分頁 1197×907、dpr 1（不是正式量法）：畫一幀 0.46／0.46／0.51 ms（骨架同樣條件 0.42／0.41／0.40）。正式數字由協調者照 `docs/HD2D.md` 的量法量。
