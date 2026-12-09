# D1：區域場景的固定做法（issue #39 起；#60 改成「高起來的邊緣」；#63 加上「逐邊表面分類」與構件）

HD-2D 新畫面每一區的「場景」（地形、景物立牌、地形貼圖、地面小物、景物的光、霧）都照這一份做。
**2026-12-09 #60 改版**：照 `docs/HD2D.md` 第五輪決定 24–27，暮穗林與靛痕庭是樣本（施工筆記 `docs/hd2d/R1_RAISED_TERRAIN.md`）。其他六區還是 #39 的舊地形（場景主題沒有 `relief`），一區一張票照這份重做（決定 33：不等樣本審查）。
**2026-12-09 #63 改版**：地形照使用者的地形補充包 V2（`sodrecomp/deliverables/terrain_hd2d_supplement_2026-12-09_v2 2/`）逐段長——每一段不能走的邊有一個表面分類（往上的牆、往下的崖、沒支撐、低障礙…），轉成每區一個小資料檔，地形照分類長；橋、階梯、木樁、船畫成粗塊的 3D 構件。暮穗林與靛痕庭是樣本（施工筆記 `docs/hd2d/R2_SURFACE_CLASSES.md`，裡面有分類 → 樣子的對照表）。#60 的做法變成「這間房沒有補充包資料時」的後備。

## 一區的樣子由什麼決定（全部是場景主題的資料，共用的程式不寫任何一區的東西）

| 要決定的事 | 寫在哪裡（`src/render/zone_packs/zone_<區>_scene.js` 的場景主題） | 共用的程式 |
|---|---|---|
| 不能走的邊緣多高、台階多高、南邊架子多深、真的低處多深 | `relief: { lip, climb, step, drop, shelf, pool }`（單位；省略＝`terrain_relief.js` 的 `RELIEF_DEFAULTS`） | `src/render/hd2d/terrain_relief.js` |
| 哪裡是真的低處（墨池、熔溝、雲海…） | `relief.low(x, y, edge)`；常用 `relief_kit.js` 的 `lowNear(dropHints(擺放資料, 判斷函式))` | `src/render/hd2d/relief_kit.js` |
| **每段邊照補充包長（#63）** | `relief.surfaces: surfacesOf(SURFACES, room)`（`src/content/scene_surfaces/<區>.js`）＋`basePlane`（`"down"`／`"unresolved"`）＋`open`（`"pool"`＝沒支撐的邊是水；不給＝往下的霧） | `surface_field.js`（邊 → 每個頂點的分類）、`terrain_relief.js` 的 `classLook` |
| 同高不可走畫成淺的冰面／水面（#42 重做） | `relief.flat: "pool"`（深＝`pool`、貼圖＝`terrainPixel("pool")`）＋`flatReach`（鋪到離邊幾單位，預設 2.4；霜燧峰 7）；不寫＝平的 | `terrain_relief.js` 的 `classLook` |
| 手動改某一段邊的分類 | `tools/hd2d/surface_overrides.mjs`：`{ "<房號>": { "<邊 id>": { surfaceClass, why } } }`，重跑工具 | `tools/hd2d/surface_classes.mjs` |
| 橋、階梯、木樁、船（粗塊的 3D） | `plant` 裡 `structures(ctx.terrain, 擺放資料, ctx.structures, { pool })`；顏色 `structureColors: { wood, stone }`；`look` 對這些回 `null` | `structures.js`、`three_structures.js` |
| 逐段覆寫升高／下沉（舊的掛點，#63 起用 `surfaces`） | `relief.dir(x, y)` → `"up"`／`"down"`／`null` | `terrain_relief.js` |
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

## 共用零件（2026-12-09 審查修正 R9：寫一區之前先看這張表，有的直接用，不要在區域檔裡再寫一份）

| 要做的事 | 用這個 | 在哪個檔 |
|---|---|---|
| 離 (x, y) 最近的地形頂點序號 | `vertexAt(ter, x, y)`（地形或它的遮罩都可以） | `relief_kit.js` |
| 哪些規格物件壓進地形 | `stampRule({ kinds 或 match, skip, long, high, maxB, clamp })` → 給 `placedStamps` | `relief_kit.js` |
| 很大的岩堆切成幾塊 | `splitBig(objects, isStamp, { big, piece })` | `relief_kit.js` |
| 一個景物立牌（欄位順序固定，快照照它記） | `billboard(格, { id, kind, foot, footH, px, flipX, shade, dropPx, light })` | `scenery_fill.js` |
| 拿貼圖集的一格並記進場景的格 | `useCell(ctx, key, paint)` | `scenery_fill.js` |
| 坑邊（深坑、熔溝）稀稀種一點小東西 | `rimFill(ctx, avoid, { cells, edge, skip })` | `scenery_fill.js` |
| 擺放資料放下去後拿掉不合地形的 | `dropUnfit(ctx, from, { skip(b, k), rim })` | `placed.js` |
| 地標放在錨點附近（升高的那一側，遠很多就站平地） | `nearSlope(ter, ax, ay, lo, hi, { north, slack, skip, slope, flat })` | `placed.js` |
| 這一點站得住（地標用） | `standable(ter, x, y, { offRock })` | `placed.js` |
| 首領房場地外圍一圈東西的位置 | `arenaRing(ctx, { count, gap, south, from, to, step }, probe)` | `placed.js` |
| 大石側面「斜斜碎開的岩塊」 | `slantBlockPixel(ramp, x, y, { toneSalt, fleckSalt, seam })` | `scene_theme.js` |
| 樹冠的葉色與畫法（舊畫面也用） | `canopyLook(theme, size, variant)` | `src/render/canopy_look.js` |
| 房間碰撞障礙 → 場景物件、小障礙的樹冠（舊畫面也用） | `obstacleProps(room)`、`obstacleCanopy(...)` | `src/render/ground_plan.js` |
| 補充包一段的參數換成單位 | `dropOf`、`faceOffsetOf`、`obstacleHeightOf` | `surface_codec.js` |
| 人做的直立東西（架子、梯子、籠子）不浮在崖邊外 | `dropFloating(ctx, from, { kinds, dip, shift })`（往北挪到撐得住的地方，挪不到就不放） | `placed.js` |
| 離地板遠的岩脊／架子跟水面的交界不要是直線 | 主題的 `relief.ragged: { reach, far }`（熔脊） | `terrain_relief.js` |
| 四周全是水面的小塊高地沉進水裡 | 主題的 `relief.drown: true`（靛痕庭） | `terrain_relief.js` |
| 新畫面不放陽光的光柱 | 主題的 `ambient: { rays: false }`（樞光庭；舊畫面照舊） | `ambient_desc.js` |
| 往上的牆從補充包量到的牆面開始升高 | 自動（`sampledFaceAnchor` → `faceOffsetOf(p)`；`wallStarts`） | `terrain_relief.js` |
| 光與影子取哪一點（地形取自己、立牌取腳底）；構件不糊 | `lightSpot(...)`、`cocAt(..., { structure: true })`（著色器同） | `post_desc.js`、`three_post.js` |
| 測試：新畫面畫一幀拿場景描述、建一間房的景物 | `describeView(world)`、`zoneScenery(room, seed)` | `tests/hd2d_zone_rules.mjs` |
| 測試：一組房間（例：特殊首領房）跑共用規則；16:9／21:9 × 遊戲的縮放範圍 | `roomRuleTests(name, ids, opts)`、`VIEWS`（`ZOOM_RANGE`，camera_director.js）；手做房間 `gridOf`、`onObstacle` | `tests/hd2d_zone_rules.mjs` |

## 地形的規則（`terrain.js` → `terrain_relief.js`；場景主題寫了 `relief` 才走這一套）

1. **可走範圍＋外面一圈（`FLAT` 1.5 單位）是平的**，高度 0（同 #32）。
2. **升高的地方**（北邊、側邊、被包住的區塊）：過了平的那一圈 0.45 單位內一道崖面（`lip`），再往裡慢慢爬高（`climb`），高度切成 `step` 一階一階——粗塊面的台地。
3. **鏡頭那一側的外緣**（南邊再也沒有可走格）：一道往下的崖面（`drop`）→ 一層架子（`shelf`，約一棵樹／一塊大石高），**架子上塞滿頂端接近地板（−0.9～−0.08）的樹冠或岩塊**。平面上頂端一定落在下沉處（後仰往北的那一段也算），所以從上面看是一片接到地板邊的森林或岩山，又不蓋到地板與角色（決定 25、暮穗林・戰鬥 7）。
4. **真的低處**（`low`）：一道崖面往下到一片平的水面（`pool`）。只照區域特色、只在規格房間有落差的跡象的地方（決定 26）；被包住的地方（橋的兩邊）也可以是低處。
5. **大石壓進地形**（`stamps`）：佔地裡照超橢圓＋粗塊的雜訊分三階升高（頂、肩、腳），材質記成 `mat`＝1（頂面貼 `rock`、側面貼 `rockface`）。鏡頭那一側的大石頂端一律壓在 −0.12 以下。
6. **升高的地形一律壓在視線下面**（`cap`：從可走點往鏡頭的視線，同 #32）——地形不會淡出，所以靠它保證角色永遠看得到；北邊沒有可走格擋視線，台地可以很高。
7. 結果多三個陣列：`low`（低處）、`mat`（大石）、`cap`（每個頂點最高能多高）。沒有 `relief` 的區域照舊，一個位元組都不變。
8. **有 `relief.surfaces`（#63）**：每段邊的分類先擴散成每個頂點「離它最近的那段邊是什麼」（`surface_field.js`），再照下表長（細節與數字在 `R2_SURFACE_CLASSES.md`）。結果多一個陣列 `surf`（每個頂點用了哪一種，`SURF`）。
   - 往上的牆 → 第 2 條（升高）。往下的崖 → 鏡頭那一側＝第 3 條（架子，深度取補充包量到的落差和 `shelf` 的較小值）；其他方向＝低一層的地面（樹從那裡長上來、樹冠高過地板；深度一樣最多到 `shelf`，再深會被景深與霧弄成一團灰）。
   - 沒支撐的邊 → `open: "pool"` 的區是第 4 條的水面，其他區往下到霧裡。
   - 低障礙 → 一圈矮的石塊（`mat`＝1，高度照補充包量到的，最高 1.6）；同高不可走 → 平的（`relief.flat: "pool"` 的區＝淺的冰面／水面，鋪到 `flatReach`，#42 重做）。
   - 沒判定（`unresolved`）→ **照決定 24–26**（北、東、西升高，南邊架子），不照補充包的「低矮邊緣」。它只管離自己 4 單位內；更遠、而且附近有往下的崖或沒支撐的邊時，換成那一種（不然橋邊的「沒判定」會在水裡長出一塊楔子）。
   - 固體障礙、版面邊界、懸空／不規則 → 不自己決定，照旁邊的邊。
   - 橋、船兩邊一律是低處（`relief.low`，`dropHints` 的判斷函式換成只認橋與船）。

## 畫法（`three_scenery.js`）

- 地形一張網格；**陡的面（法線高度分量 < 0.57）不用由上往下的貼圖**（會拉長），改用世界座標貼崖面圖樣（沿著崖 × 高度，1 格像素＝1/16 單位，跟立牌一樣大、最近點取樣），明暗只分三階（光從左前上方照：面向鏡頭的崖面看得清楚）。平緩的地方照舊（地面圖＋土坡苔地＋頂點明暗）。
- 深度照 #52 的地面深度（每一點寫正下方地面那一點的深度）：站在地板上的角色永遠畫在北邊的崖面、台地、大石之上。大石是地形的一部分，後製的「這個像素在不在地形上」、影子、景深都不用改。
- 景物立牌（樹、燈籠、柱子、小石頭）照舊走 `scenery.trees` 一條管線（後仰、淡出 #46、影子、後製）。
- 構件（#63，`scenery.structures`：方盒 `{ x, y, w, d, a, z0, z1, mat }`）全部合成一個網格（`three_structures.js`）：像素圖樣（木板、木頭、石頭、石階）、明暗三階、同樣的地面深度規則；alpha 寫 `STRUCT_MARK`（`depth_rule.js`）讓後製當成地形。能走的橋面高 0.06、往兩邊延伸到地形真的往下的地方，下面插橋墩；不能走的拱橋畫在半空，鏡頭那一側壓在視線上限以下；在地板上的階梯是貼地的石階條、不在地板上的一階一階往下。草叢不長在橋面上。

## 加一區（或重做一區）的步驟

1. **擺放資料**：`node tools/hd2d/scene_placements.mjs --write <區>` → `src/content/scene_placements/<區>.js`（不加參數＝重寫 8 區的分類統計 `/Users/roy/Documents/ChatGPT/sod_hd2d_notes/zone_objects_<區>.md`，先看這份）。
   **表面分類（#63）**：`node tools/hd2d/surface_classes.mjs --write <區>` → `src/content/scene_surfaces/<區>.js`（區名同擺放資料，例 `duskhusk`、`inkcourt`；不加 `--write` 只印每間房的分類統計）。先看統計：這一區哪一種多（暮穗林九成往下的崖、靛痕庭一半沒支撐＝水）。要改某一段就寫 `tools/hd2d/surface_overrides.mjs` 再重跑。
2. **場景主題** `zone_<區>_scene.js`：
   - `relief`：寫成 `(room) => ({ ...形狀數字, surfaces: surfacesOf(SURFACES, room), basePlane, open, low, stamps })`；形狀數字＋`colors`；「沒支撐的邊」是水的區寫 `open: "pool"`，否則不寫（往下到霧裡）；有橋或船就寫 `low: lowNear(dropHints(擺放資料, 只認橋與船))`；大石用 `placedStamps`；南邊用樹冠（`shelf: true`）或岩塊（`shelfMasses`）。`basePlane` 先用 `"down"`，看截圖決定（決定 24 想要北邊高起來的話換 `"unresolved"`），記在 `about.notes`。
   - 構件：`plant` 裡呼叫 `structures(ctx.terrain, objects, ctx.structures, { pool: -形狀的 pool })`，主題寫 `structureColors`（木頭、石頭各 4 階）；`look` 對橋、階梯、構件回 `null`。
   - `plant(ctx)`：`placeObjects(ctx, 這間房的擺放資料, look)` → `fillScenery(ctx, 補滿的立牌, { avoid, shelf: true })`。`avoid` 要避開大石（`terrain.mat`）與低處（`terrain.low`）。
   - `look(o)`：壓進地形的大石回 `null`；其餘照種類回立牌的畫法。
   - `light.dof: { pitNear: 3, pitFar: 10 }`（架子上的東西不糊；兩個樣本都用這個數字）。
   - `about: { title, text, notes }`：給人看的說明（演示頁 `/demos/hd2d_zones/` 與截圖集讀；`src/render/hd2d/scene_theme.js` 的 THEME_FIELDS 註解有欄位說明；#62）。外觀改了要一起改這段文字。
3. **登記**：區域包 `zone_<區>.js` 的 `scenes: { <主題>: <區>_SCENE }`（同 #39）。
4. **測試** `tests/hd2d_zone_<區>.test.mjs`：`...zoneRuleTests("zone.<區>")`（共用規則：立牌不站在可走格、鏡頭那一側的立牌頂端在地板以下而且平面上不落在地板上、角色不被地形與北邊的景物蓋住、視線不被擋）＋這一區自己的（低處只在有跡象的房間、大石是地形、南邊塞滿、植物的顏色）。
5. **快照**：`node tests/hd2d_scene.mjs --write`，`git diff --stat tests/hd2d_scene/` 只能有這一區的檔（暮穗林在 `scenes.json` 的 combat／boss／merchant／marked；熔脊是 `crowd`）。逐鍵比對、在票上列出改了哪些鍵。
6. **看畫面**：`/demos/hd2d_zones/?mute=1`（舊 ↔ 新）或 `/demos/perf/?view=hd2d&zone=zone.<區>&room=<房>&look=1&mute=1`；量時間拿掉 `&look=1`、加 `&auto=1`。

## 踩過的坑（#39、#60、#63）

- 規格的碰撞器很多站在導航網格裡：只看中心不夠，長的物件切塊後每塊的腳底也要檢查。
- 地板外那一圈平地也算鏡頭那一側。
- `createVisualRng` 回傳 `{ next, … }`，不是函式。
- 貼圖集一排放不下會換排（`atlas_strip.js`）。
- 首領房的場地資料沒有半徑（`room.layout.arena.r` 是 null）。
- #60：崖面很陡，測試裡「視線碰到地形」的內插誤差變大（`hd2d_terrain.test.mjs` 的還原測試容許 0.06）。
- #60：台階用「四捨五入到一階」再壓在視線上限以下（無條件捨去會讓第一道崖面常常只剩兩階）。
- #60：舊的「鏡頭那一側的立牌頂端 ≤ −0.2」只看高度、沒看後仰往北的那一段；架子的樹冠可以到 −0.08，但平面上不能落在地板上（共用規則對有 relief 的區域多檢查這一條）。
- #60：規格包的 `Global Water` 節點沒有位置與高度，「落差的跡象」只能用船、橋、底部很深的大岩代替（假設）。#63 起由補充包的「沒支撐的邊」取代。
- #63：補充包的橋欄杆常被判成「低障礙」、橋頭是「沒判定」——橋、船兩邊一定要用 `relief.low` 蓋成水，不然橋邊長出一圈矮石或楔子。
- #63：暮穗林的「往下的崖」大多內外量到同一個低的面（工具標成 `FLAG_BASE`），那是「基準面」而不一定是真的懸崖；樣本照往下畫，`basePlane: "unresolved"` 可以一鍵換成高起來。
- #63：平的那一圈（`FLAT` 1.5）保留：補充包的錨點比 1.5 近的地方照 1.5 開始變（共用規則與視線測試需要）。
- #63：構件的網格要 `DoubleSide`＋`polygonOffset`（橋面跟地形同高時會打架、背面剔除會讓橋面不見）。
- #63：很多房間四周都是水，能種東西的地很少——共用規則的立牌數量下限可以照區調（`zoneRuleTests(區, { minBillboards })`）。
- #63：首領房在相機邊界外的構件（靛痕庭首領房南邊 20 單位外的階梯）畫了也看不到，不用特別處理。
