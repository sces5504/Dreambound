# HD-2D：特效的擺法（貼地／立起來）（issue #34）

2026-12-09。分支 `hd2d`。網址加 `?view=hd2d` 才看得到；舊畫面的特效不變（特效解析快照只多一欄、事件快照與基準都沒動）。

## 做了什麼

- **擺法是特效事實**：每個用到的特效（143 個）在 `src/content/fx_placement.js` 登記一種擺法——`ground` 貼地（40 個）、`stand` 立起來（75 個）；**混合型 28 個**另外列在 `FX_MIXED`，值是暫時的擺法（13 個先貼地、15 個先立起來），#35 拆兩層。從 `fx_facts.js` 拿：`fxPlace(name)`、`placeOf(配方項目)`（配方的 `place` 優先）、`fxMixed(name)`、`placementProblems()`（載入時與測試都跑）。
- **配方可以蓋掉單一用法**：`src/content/buff_fx.js` 的 `ringAura`（腳下的虛線環）寫 `place: "ground"`，其他身上的光照特效事實立起來。內容規約擋寫錯的值（`placeRuleProblem`）。
- **播放器把擺法帶出來**：`fx_player.js` 交給特效橋接的 `extra` 多 `place`、`lift`（y 裡面「往上抬」的像素：配方的 dy、手的 lift、投射物的 −6、漂浮球的補正）、投射物本體多 `projectileId`。舊畫面的橋接三個都不讀。
- **新畫面畫特效**：同一份事件特效對應（`event_fx.js`）＋同一個播放器，接到 HD-2D 自己的橋接；每幀把看得到的特效照原本的像素畫法畫進一張特效頁，照擺法放進場景：
  - 貼地：整塊平鋪在地面上，一格 16 像素（跟舊畫面的座標一樣，所以方向、長度、大小跟判定一致）；往上抬的那一段（lift < 0）當離地的高度，不當成往北移。
  - 立起來：面向鏡頭的立牌（同角色），腳底＝特效原點扣掉 lift；身後的那一層（配方 `layer: "back"`）排在同一個腳底的角色後面，其他在前面。
  - 貼地的特效**不套用假斜視**：播放器為了舊畫面乘上去的「腳下圓環前後拉開」（特效事實 `flat` → `band`）除回來；自製模組自己畫進去的壓扁（新的特效事實 `tilt`：0.6 或 0.8，抄自模組的 SQ／SQUASH 常數）由貼地的那一塊前後拉長 1 ÷ tilt 拉回真的圓。
- 投射物的暫代光球（#31）換成真的特效本體；區域包自己畫的投射物、特效還沒載好的才用光球。

## 結構

| 檔案 | 負責 |
|---|---|
| `src/content/fx_placement.js`（新） | 擺法的資料：貼地、立起來、混合型（＋暫時的擺法） |
| `src/content/fx_facts.js` | `PLACES`、`fxPlace`、`placeOf`、`fxMixed`、`placementProblems`、`fxTilt`；`tilt` 事實（11 個自製模組） |
| `src/render/hd2d/fx_store.js`（新） | 特效橋接（介面同 `fx_bridge.js`）：活著的實例、推進、跟隨、結束；`version`（變了才重畫）。模組要先載好，spawn 不偷偷載入（node 裡結果固定）；瀏覽器 `autoLoad` |
| `src/render/hd2d/fx_paint.js`（新） | 特效頁：每個實例畫進 1024² 草稿（記下真的寫到的範圍）→ 只抄那一塊進頁（架子擺法、每幀重排）→ 清掉草稿那一塊。頁寬 2048：左半顏色、右半光。`paintScaleOf`、`groundStretch` |
| `src/render/hd2d/fx_layer.js`（新） | 共用畫面狀態 rc（同 renderer.js 的形狀）＋ `createEventFx`＋播放器＋幻膚／小頭目／詛咒；更新步驟；`describe` → 場景描述的 `effects` |
| `src/render/hd2d/fx_mesh.js`（新） | three.js：特效頁一張貼圖；貼地／立起來各兩個實例化網格（顏色一般混色、光加亮）；重畫過才上傳 |
| `scene_desc.js`／`view.js`／`three_scene.js`／`create_view.js` | 小掛點：`effects` 鍵、`handleEvents` 交給特效、`preloadAllFx` 真的載模組、`stats.fx*` |
| `tools/hd2d/fx_snapshot_place_diff.mjs`（新） | 證明特效解析快照只多擺法這一欄 |

場景描述的一筆特效：

```js
{ id, fx, place: "ground"|"stand", foot: { x, y }, size: { w, h }（世界單位）, anchor: { x, y }（原點在那一塊的比例，從左上）,
  layer（-1 後、+1 前）, sortY, height?（貼地：離地多高）, offset?（立起來：沿立牌往上抬） }
```

像素不在描述裡（在 `view.effects.page.slots.get(id)`），描述才是純資料。

## 給之後的票

- **`createEventFx` 在新畫面只建一份**，在 `fx_layer.js`。震動、閃光、色差、標記、傷害數字（`rc.vfx.number`）、暫時光源、受擊白閃、殘影都已經記在 `view.effects.rc` 裡、照時間收掉——#36（光源）、#37（覆蓋層：傷害數字、標記）、#47（震動）從這裡讀，**不要另外再建一份事件對應**（同一個事件會播兩次特效）。合併 #37 時如果它自己建了一份，要收成這一份。
- 混合型拆兩層（#35）：清單在 `FX_MIXED`；判斷「先用哪一種」的原則寫在檔頭。
- 房間物件的特效（房門的符文圈、荊棘、出口、祭壇光柱、營火、火盆）、區域包每幀生成的特效（`ZONE_DRAWS.update`）這張票沒接（#38、#39 起）；它們的擺法已經登記好。
- 多人隊友的回饋調輕（`mate_feedback.js`）沒接（#48）。

## 需要拆兩層的特效（28 個；值＝這張票暫時的擺法）

| 特效 | 地上那一層 | 往上長的那一層 | 暫時 |
|---|---|---|---|
| lightning/thunderclap | 很扁的衝擊波環（flat 0.18） | 分岔閃電、塵土 | 貼地 |
| impacts/ground-slam | 兩道新月衝擊波、裂縫（flat 0.16） | 高高的塵土、石塊 | 貼地 |
| impacts/heavy-landing | 兩圈滾出去的塵環（flat 0.18） | 跳起來的小石子 | 貼地 |
| shadow/shadow-tendrils | 暗池（flat 0.17） | 甩上來的觸手 | 貼地 |
| holy/heal-aoe | 滾出去的光環 | 往上飄的加號 | 貼地 |
| fire/fire-ring | 沿地面往外燒的火環 | 竄起的火舌 | 貼地 |
| spawn/spawn-portal | 地上的裂縫漩渦 | 噴上來的光點 | 貼地 |
| arcane/rune-circle | 透視畫的符文圈 | 往上冒的光點 | 貼地 |
| custom/dirt-burst | 0.6 的地面橢圓、坑 | 拋高的土塊 | 貼地 |
| custom/ice-spike-ring | 0.6 的冰刺環 | 冒出來的冰刺 | 貼地 |
| custom/thorn-ring | 0.6 的荊棘縫 | 刺出來的荊棘 | 貼地 |
| custom/poison-fog | 0.6 的地面橢圓 | 一層層的霧 | 貼地 |
| custom/flame-trail | 衝刺的路徑 | 竄起的火 | 貼地 |
| custom/earth-spike | 0.6 的裂地橢圓 | 石刺 | 立起來 |
| custom/icicle-drop | 0.6 的碎冰橢圓 | 落下的冰錐 | 立起來 |
| custom/ice-hammer | 變大的影子、衝擊環 | 落下的冰槌 | 立起來 |
| custom/guard-wall | 0.6 的地上弧 | 立起來的盾牆 | 立起來 |
| explosions/small-explosion | 衝擊環 | 火球、煙柱 | 立起來 |
| explosions/big-explosion | 白色圓頂、衝擊 | 蘑菇雲 | 立起來 |
| fire/meteor | 落點的火、碎石 | 從天上來的隕石 | 立起來 |
| arcane/star-fall | 地上的環 | 落下的星 | 立起來 |
| lightning/lightning-strike | 地上的符印、裂縫 | 落雷 | 立起來 |
| holy/smite | 地上的衝擊波、裂縫 | 落下的光柱 | 立起來 |
| holy/heal | 腳下的花瓣 | 往上的光圈 | 立起來 |
| nature/acid-splash | 腐蝕的坑 | 濺起的酸液、蒸氣 | 立起來 |
| nature/root-snare | 裂開的地 | 纏上來的根 | 立起來 |
| nature/thorns | 沿地面的縫 | 刺出來的荊棘 | 立起來 |
| shadow/grasping-hands | 暗池 | 伸出來的手 | 立起來 |

另外兩個「一個特效有時旋轉、有時不轉」的小問題（不是混合型，記著）：`impacts/blunt-hit`、`impacts/bullet-impact`、`impacts/parry`、`impacts/ricochet` 立起來，但少數配方寫 `turn: true`——朝南時圖樣會轉到腳底以下（被地面切掉的那部分改用「視線碰到地面的點」當深度，看得到，但方向是畫面上的方向）。需要的話在那幾個配方寫 `place: "ground"`。

## 效能與上傳

- 每幀：看得到的實例畫進草稿（記範圍）→ 抄進特效頁 → 一次上傳兩塊（顏色那半邊、光那半邊各傳用到的左上角那一塊；`copyTextureToTexture` 從記憶體裡同一頁傳，three.js r170 用 UNPACK_SKIP 只傳那一塊）。頁長高了才整張重傳。
- 沒變就不重畫、不上傳：特效的時間沒前進（暫停、凍結）、實例沒增減、看得到的那幾個沒變 → `page.version` 不變。
- **花時間的是 pixelfx 畫特效本身**（node 量：同樣 9 個特效，畫進特效頁 1.64 ms／幀，照舊畫面畫進整張螢幕大的緩衝 1.99 ms），草稿、記範圍、抄寫幾乎不花時間——跟舊畫面付的是同一筆錢。之後要再快：特效畫到 30 Hz、或搬到背景執行緒（要使用者決定）。
- 非正式試跑（Claude 預覽分頁被藏起來、視窗 1197×907、dpr 1、M3 Pro；同時段舊畫面 11.04／39.99／11.94，分頁藏起來數字很亂）：

| 場景 | 畫一幀 | 貼圖／立牌／特效／場景／其他 | 平均特效（像素） | 上傳 |
|---|---|---|---|---|
| 一般戰鬥 | 3.17（第二次 4.60） | 0.05／0.32／1.88／0.84／0.07 | 8.7（66,538） | 每幀 1 次約 1.07 MB（新格另計） |
| 首領戰 | 2.78（4.41） | 0.07／0.24／1.66／0.78／0.03 | 4.3（52,308） | 約 0.63 MB |
| 敵人多 | 4.56（7.95） | 0.04／0.38／3.08／1.02／0.04 | 9.7（90,697） | 約 1.45 MB |

  量測頁多了「特效」一段（`stats.fxPaint`，從立牌那一段扣出來）與每幀上傳 KB、平均特效數。正式數字（dpr 2、分頁顯示）由協調者量。

## 測試

- `tests/fx_placement.test.mjs`：每個用到的特效都有擺法（配方表、內容、素材清單、直接用的，加上畫面程式裡直接寫名字的）；漏寫、寫錯值、重複、不存在的特效 → 訊息指出是哪一個；代表性的特效；混合型清單；`ringAura` 蓋掉；配方的 `place` 寫錯 → 內容規約擋。
- `tests/hd2d_fx.test.mjs`（真的新畫面＋假的後端，特效模組先載好；把特效頁上亮著的像素照描述換算回世界座標，跟判定比）：
  1. 持續區域的地面＝判定的圓（左右半徑 0.85–1.25 倍、前後 ÷ 左右 0.88–1.12；舊畫面是 0.8 的橢圓）。
  2. 首領光束四個方向：沿著方向從原點到判定的長度（0.85–1.2 倍）、橫向窄。
  3. 投射物本體：貼地、腳底在投射物上、離地 0.375、主軸＝飛行方向；暫代光球不見。
  4. 火芯裝填的繞身光點：立起來、腳底在英雄腳下、身後半圈 layer −1／身前 +1；英雄移動後還在腳下。
  5. 立起來的特效圖樣往上長。
  6. 暫停（dt＝0）時特效頁不重畫，時間前進才重畫。
  7. 忘咆 20 格的扇形衝擊波整個畫進頁裡（沒被草稿切掉）。
  8. `paintScaleOf`／`groundStretch`：band 拿掉、tilt 由貼地的那一塊拉長、立起來的不拉。
  拿掉 tilt 的拉長、拿掉 lift 的處理，對應的測試會紅（試過）。
- `tests/fx_size.test.mjs` 多一項：同樣的量法在新畫面下跑（只看貼地的特效、地上的大小），豁免清單同一份。
- 特效解析快照 `tests/fx_snapshot/resolved.json` **重寫一次**：`node tools/hd2d/fx_snapshot_place_diff.mjs` 把新的每一筆拿掉 `place` 跟 git 裡舊的比——**完全一樣**；紀錄的擺法 stand 72,896 筆、ground 37,925 筆、沒有擺法 0 筆。摘要的雜湊不含擺法（所以 cast／gem／enemy 的 `n`、`hash` 沒變，只有 `kinds` 的鍵多了 place）。
- 事件輸出快照不含擺法（`tests/event_snapshots.mjs` 的種類字串與雜湊拿掉 place）；`tests/event_snapshots/`、`tests/baseline/`、`tests/goldens/` 沒動。
- 場景描述快照 `tests/hd2d_scene/scenes.json` 重寫：每一幀多一個 `effects: []`（快照不載特效模組，所以是空的；其他一個字都沒變，腳本比過）。

## 踩過的坑

- **前後放大重畫會留空行**：本來用 `setPaintScale(k, k ÷ tilt)` 把 0.6 的橢圓重畫成圓，一排一排畫的特效（毒池的池面）中間出現掃描線。改成貼地的那一塊前後拉長（像素變高一點，但不會有洞）。
- **事件快照的特效紀錄是之後會被改的物件**（`sealFinals` 補 `final`）：拿掉 place 時不能先複製一份（會漏掉 final），要在算雜湊、種類字串的時候才拿掉。
- 測試用的跑法 `node tests/run_all.mjs <名稱>` 只吃一個過濾字。
- 光束的光層會往外暈一兩格：比長度時只看顏色層。

## 怎麼在瀏覽器檢查

1. 工作資料夾 `PORT=5195 node tools/serve.mjs`，開 `http://localhost:5195/?mute=1&view=hd2d`，開新局（`__db.actions.newRun({ heroId: "hero.verdedge", seed: 12345 })`，在地圖上 `__db.session.dev({ type: "tp", node: 1 })`），`__db.setDemo(true)` 讓自動駕駛打：刀光、命中、死亡、身上的光都看得到。
2. 固定幾個看：
   ```js
   const w = __db.session.world, h = w.hero, P = __db.renderer.effects.rc.fxp;
   P.play([{ fx: "custom/toxic-pool", fit: true, hold: 30 }], { x: h.x - 4, y: h.y, r: 2.5 }, w);          // 貼地：真的圓
   P.play([{ fx: "melee/sword-slash", turn: true, fit: true, speed: 0.5 }], { shape: { kind: "arc", x: h.x, y: h.y + 2.5, r: 3, dir: 0.4, halfArc: 0.8 } }, w);
   P.play([{ fx: "explosions/plasma-explosion", life: 3 }], { x: h.x + 1, y: h.y - 3 }, w);                // 立起來
   __db.renderer.handleEvents([{ kind: "boss.beam", x: h.x - 2, y: h.y + 1, dir: 2.4, length: 8, seconds: 5 }], w);
   ```
3. `__db.renderer.stats`（`fx`、`fxPaint`、`fxPixels`、`uploads`）、`__db.renderer.effects.page.stats`。
4. 不加 `view` 開一次：舊畫面一切照舊。
