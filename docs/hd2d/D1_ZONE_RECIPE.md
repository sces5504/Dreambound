# D1：區域場景的固定做法（issue #39 起；#60 改成「高起來的邊緣」）

HD-2D 新畫面每一區的「場景」（地形、景物立牌、地形貼圖、地面小物、景物的光、霧）都照這一份做。
**2026-12-09 #60 改版**：照 `docs/HD2D.md` 第五輪決定 24–27，暮穗林與靛痕庭是樣本（施工筆記 `docs/hd2d/R1_RAISED_TERRAIN.md`）。其他六區還是 #39 的舊地形（場景主題沒有 `relief`），使用者看過樣本說可以之後，一區一張票照這份重做。

## 一區的樣子由什麼決定（全部是場景主題的資料，共用的程式不寫任何一區的東西）

| 要決定的事 | 寫在哪裡（`src/render/zone_packs/zone_<區>_scene.js` 的場景主題） | 共用的程式 |
|---|---|---|
| 不能走的邊緣多高、台階多高、南邊架子多深、真的低處多深 | `relief: { lip, climb, step, drop, shelf, pool }`（單位；省略＝`terrain_relief.js` 的 `RELIEF_DEFAULTS`） | `src/render/hd2d/terrain_relief.js` |
| 哪裡是真的低處（墨池、熔溝、雲海…） | `relief.low(x, y, edge)`；常用 `relief_kit.js` 的 `lowNear(dropHints(擺放資料, 判斷函式))` | `src/render/hd2d/relief_kit.js` |
| 逐段覆寫升高／下沉（之後照「地圖外觀補充包」的方向資料） | `relief.dir(x, y)` → `"up"`／`"down"`／`null` | `terrain_relief.js` |
| 哪些規格物件壓進地形變成 3D 大石／石牆 | `relief.stamps`：`placedStamps(擺放資料, pick)` | `relief_kit.js`、`terrain_relief.js` 的 `stamp` |
| 南邊架子上塞什麼 | 樹冠：`fillScenery(ctx, 立牌, { shelf: true })`；岩塊：`relief.stamps` 加 `shelfMasses(m, {...})` | `scenery_fill.js`、`relief_kit.js` |
| 崖面、大石側面、大石頂面、水面的顏色 | `relief.colors: { face, rockface（4 階）, rock（3 階）, pool（2 色）, moss }`（[r, g, b]） | `scene_theme.js` 的 `rockFacePixel`、`rockTopPixel`、`reliefPixel` |
| 崖面的花紋本身（不只換色） | `terrainPixel(T, kind, x, y)` 處理 `"face"`／`"rockface"`／`"rock"`／`"pool"`（`relief.colors` 沒寫的那幾種才問它） | `three_scenery.js` 的 `pattern` |
| 土坡、斷崖底、外圍深處的地面圖樣 | `terrainPixel` 的 `"moss"`／`"cliff"`／`"deep"` | 同上 |
| 樹、草、燈籠、小物的像素圖 | `zone_<區>_scene_sprites.js`（色盤放在檔案上面的常數；每區用自己的植物，不共用別區的樹） | `sprites/scenery_kit.js`、`sprites/props.js` |
| 規格物件畫成什麼立牌 | `look(物件)`（`placed.js`；`null`＝不畫；壓進地形的大石要回 `null`） | `src/render/hd2d/placed.js` |
| 草叢顏色、其他地面小物 | `clutter: { tufts, extra }` | `clutter.js` |
| 環境光、霧、景深 | `light: { ambient, ambientBoss, fog: { color, max, belowMax }, dof: { pitNear, pitFar, … } }` | `post_desc.js` |
| 地標（首領房的柱圈、起點的石盆…） | 主題自己的函式，產生擺放資料一樣的物件交給 `placeObjects` | `placed.js` |

## 地形的規則（`terrain.js` → `terrain_relief.js`；場景主題寫了 `relief` 才走這一套）

1. **可走範圍＋外面一圈（`FLAT` 1.5 單位）是平的**，高度 0（同 #32）。
2. **升高的地方**（北邊、側邊、被包住的區塊）：過了平的那一圈 0.45 單位內一道崖面（`lip`），再往裡慢慢爬高（`climb`），高度切成 `step` 一階一階——粗塊面的台地。
3. **鏡頭那一側的外緣**（南邊再也沒有可走格）：一道往下的崖面（`drop`）→ 一層架子（`shelf`，約一棵樹／一塊大石高），**架子上塞滿頂端接近地板（−0.9～−0.08）的樹冠或岩塊**。平面上頂端一定落在下沉處（後仰往北的那一段也算），所以從上面看是一片接到地板邊的森林或岩山，又不蓋到地板與角色（決定 25、暮穗林・戰鬥 7）。
4. **真的低處**（`low`）：一道崖面往下到一片平的水面（`pool`）。只照區域特色、只在規格房間有落差的跡象的地方（決定 26）；被包住的地方（橋的兩邊）也可以是低處。
5. **大石壓進地形**（`stamps`）：佔地裡照超橢圓＋粗塊的雜訊分三階升高（頂、肩、腳），材質記成 `mat`＝1（頂面貼 `rock`、側面貼 `rockface`）。鏡頭那一側的大石頂端一律壓在 −0.12 以下。
6. **升高的地形一律壓在視線下面**（`cap`：從可走點往鏡頭的視線，同 #32）——地形不會淡出，所以靠它保證角色永遠看得到；北邊沒有可走格擋視線，台地可以很高。
7. 結果多三個陣列：`low`（低處）、`mat`（大石）、`cap`（每個頂點最高能多高）。沒有 `relief` 的區域照舊，一個位元組都不變。

## 畫法（`three_scenery.js`）

- 地形一張網格；**陡的面（法線高度分量 < 0.57）不用由上往下的貼圖**（會拉長），改用世界座標貼崖面圖樣（沿著崖 × 高度，1 格像素＝1/16 單位，跟立牌一樣大、最近點取樣），明暗只分三階（光從左前上方照：面向鏡頭的崖面看得清楚）。平緩的地方照舊（地面圖＋土坡苔地＋頂點明暗）。
- 深度照 #52 的地面深度（每一點寫正下方地面那一點的深度）：站在地板上的角色永遠畫在北邊的崖面、台地、大石之上。大石是地形的一部分，後製的「這個像素在不在地形上」、影子、景深都不用改。
- 景物立牌（樹、燈籠、柱子、小石頭）照舊走 `scenery.trees` 一條管線（後仰、淡出 #46、影子、後製）。

## 加一區（或重做一區）的步驟

1. **擺放資料**：`node tools/hd2d/scene_placements.mjs --write <區>` → `src/content/scene_placements/<區>.js`（不加參數＝重寫 8 區的分類統計 `/Users/roy/Documents/ChatGPT/sod_hd2d_notes/zone_objects_<區>.md`，先看這份）。
2. **場景主題** `zone_<區>_scene.js`：
   - `relief`：形狀數字＋`colors`；這一區有真的低處就寫 `low`（先決定「落差的跡象」是哪些規格物件，寫成一個判斷函式，記成假設）；大石用 `placedStamps`；南邊用樹冠（`shelf: true`）或岩塊（`shelfMasses`）。
   - `plant(ctx)`：`placeObjects(ctx, 這間房的擺放資料, look)` → `fillScenery(ctx, 補滿的立牌, { avoid, shelf: true })`。`avoid` 要避開大石（`terrain.mat`）與低處（`terrain.low`）。
   - `look(o)`：壓進地形的大石回 `null`；其餘照種類回立牌的畫法。
   - `light.dof: { pitNear: 3, pitFar: 10 }`（架子上的東西不糊；兩個樣本都用這個數字）。
   - `about: { title, text, notes }`：給人看的說明（演示頁 `/demos/hd2d_zones/` 與截圖集讀；`src/render/hd2d/scene_theme.js` 檔頭有欄位說明；#62）。外觀改了要一起改這段文字。
3. **登記**：區域包 `zone_<區>.js` 的 `scenes: { <主題>: <區>_SCENE }`（同 #39）。
4. **測試** `tests/hd2d_zone_<區>.test.mjs`：`...zoneRuleTests("zone.<區>")`（共用規則：立牌不站在可走格、鏡頭那一側的立牌頂端在地板以下而且平面上不落在地板上、角色不被地形與北邊的景物蓋住、視線不被擋）＋這一區自己的（低處只在有跡象的房間、大石是地形、南邊塞滿、植物的顏色）。
5. **快照**：`node tests/hd2d_scene.mjs --write`，`git diff --stat tests/hd2d_scene/` 只能有這一區的檔（暮穗林在 `scenes.json` 的 combat／boss／merchant／marked；熔脊是 `crowd`）。逐鍵比對、在票上列出改了哪些鍵。
6. **看畫面**：`/demos/hd2d_zones/?mute=1`（舊 ↔ 新）或 `/demos/perf/?view=hd2d&zone=zone.<區>&room=<房>&look=1&mute=1`；量時間拿掉 `&look=1`、加 `&auto=1`。

## 踩過的坑（#39 與 #60）

- 規格的碰撞器很多站在導航網格裡：只看中心不夠，長的物件切塊後每塊的腳底也要檢查。
- 地板外那一圈平地也算鏡頭那一側。
- `createVisualRng` 回傳 `{ next, … }`，不是函式。
- 貼圖集一排放不下會換排（`atlas_strip.js`）。
- 首領房的場地資料沒有半徑（`room.layout.arena.r` 是 null）。
- #60：崖面很陡，測試裡「視線碰到地形」的內插誤差變大（`hd2d_terrain.test.mjs` 的還原測試容許 0.06）。
- #60：台階用「四捨五入到一階」再壓在視線上限以下（無條件捨去會讓第一道崖面常常只剩兩階）。
- #60：舊的「鏡頭那一側的立牌頂端 ≤ −0.2」只看高度、沒看後仰往北的那一段；架子的樹冠可以到 −0.08，但平面上不能落在地板上（共用規則對有 relief 的區域多檢查這一條）。
- #60：規格包的 `Global Water` 節點沒有位置與高度，「落差的跡象」只能用船、橋、底部很深的大岩代替（假設）。地圖外觀補充包（`sodrecomp/deliverables/terrain_hd2d_supplement_2026-12-09 2`）的逐段方向之後可以接到 `relief.dir`。
