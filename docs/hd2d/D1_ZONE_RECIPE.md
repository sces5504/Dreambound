# D1：區域場景的固定做法＋靛痕庭（issue #39）

HD-2D 新畫面每一區的「場景」（地形上的景物立牌、地形貼圖、地面小物、景物的光、霧）都照同一套做法。暮穗林（#32、#52、#58）搬上這套做法，畫面一點都沒變；靛痕庭是第一個用它做的新區。E 段（#40–#45）每一區照這份文件做。

## 加一區要做的事（E 段的步驟）

1. **擺放資料**：`node tools/hd2d/scene_placements.mjs --write <區>`（區名＝`src/content/room_layouts/<區>.js` 的檔名，例 `inkcourt`、`darkcave`）→ `src/content/scene_placements/<區>.js`。
   - 不加參數＝重寫全部 8 區的分類統計 `/Users/roy/Documents/ChatGPT/sod_hd2d_notes/zone_objects_<區>.md`（先看這份：這一區有哪些物件、名字、多高、有幾個在可走格上）。
   - 資料一個物件 `{ k 種類, n 名字, x, y 佔地中心, w, d 長寬, a 朝向, h 頂端離地, b 底部離地 }`；種類由名字分（`tools/hd2d/scene_placements_core.mjs` 的 `KIND_RULES`，新區的名字分錯就補規則）。
2. **像素圖**：`src/render/zone_packs/zone_<區>_scene_sprites.js`。通用的岩石、石碑、柱子、柵欄用 `src/render/sprites/scenery_kit.js`（換色盤就好）；樹用 `sprites/props.js` 的 `paintTrunk`＋`paintCanopy(大小, 種子, 色盤)`。1 單位＝16 像素、深色外框、左上受光（跟暮穗林的樹同一套）。
3. **場景主題**：`src/render/zone_packs/zone_<區>_scene.js` export 一個物件（介面寫在 `src/render/hd2d/scene_theme.js` 檔頭）：
   - `plant(ctx)`：先 `placeObjects(ctx, 這間房的擺放資料, look)`（`src/render/hd2d/placed.js`），再 `fillScenery(ctx, 補滿的格, { avoid: placed.avoid })`（`scenery_fill.js`）。`look(物件)` 回傳怎麼畫（`null`＝不畫）。
   - `terrainPixel(T, kind, x, y)`（選用）：土坡 moss、斷崖 cliff、外圍深處 deep 的顏色。
   - `clutter: { tufts, extra }`（選用）：草叢的 4 組顏色；`extra(ctx)` 多放的小物（用自己的種子，**不要**在 `ground_plan.js` 那一串亂數裡插東西）。
   - `light: { ambient, ambientBoss, fog: { color, max, belowMax } }`（選用）；景物立牌帶 `light: { r, color, intensity, lift }` 就會發光。
   - `snapshot: { room, seed }`：這一區的固定房間（場景描述快照）。
4. **登記**：區域包 `src/render/zone_packs/zone_<區>.js` 加一行 `scenes: { <主題>: <區>_SCENE }`（已有區域包的區就加在原本那個檔；沒有的新開一個並在 `zone_packs/index.js` 的 `ALL` 加一個）。主題名＝房間的 `theme`（`zone.params.theme`）。
5. **測試**：`tests/hd2d_zone_<區>.test.mjs`，`export default { ...zoneRuleTests("zone.<區>"), …這一區自己的… }`（共用規則在 `tests/hd2d_zone_rules.mjs`）。
6. **快照**：`node tests/hd2d_scene.mjs --write` → 只多一個檔 `tests/hd2d_scene/zone_<主題>.json`（`scenes.json` 不變；確認 `git status` 只有新檔）。
7. **看畫面**：`/demos/perf/?view=hd2d&zone=zone.<區>&room=<房>&look=1&mute=1`（英雄站著、敵人拿掉；`__look.at(x, y)` 把英雄搬過去）。量時間：同一個網址拿掉 `&look=1`、加 `&auto=1`；建景物的時間 `node tools/hd2d/zone_scene_bench.mjs zone.<區>`。

共用的檔只動：`zone_packs/index.js` 一行（新區域包才要）。兩區平行做不會改到同一個檔。

**例外：熔脊（Kilnridge）**。`tests/hd2d_scene/scenes.json` 的 `crowd` 場景是熔脊的戰鬥房（跟量測頁同一間），熔脊有了場景主題後 `scenery:crowd`、`clutter:crowd`、`shade:crowd` 與 `crowd@*` 幾幀一定會變——做熔脊的那張票要重寫 `scenes.json`，在票上列出只有 `crowd` 的鍵變了（其他四個場景的鍵一個都不能變）。

## 做法

- **一條立牌管線**：岩石、石燈籠、石塔、柱子……全部放在 `scenery.trees`（每個帶 `kind`），後仰同樹（`SCENERY_LEAN`＝俯角的一半，決定 17）。所以景物淡出（#46）、影子（#36）、樹的網格、後製的「樹平面還原」不用改就適用。
- **擺放資料只決定位置、大小、高度**（決定 15）：格寬＝佔地在畫面上的寬，格高＝高度＋前後深度 × `top`（微俯視看得到的頂面）；長的物件沿長邊切成幾塊（`maxPiece`）。格的大小對齊到 8 像素（96 以上 16 像素），同大小同變體共用一格——靛痕庭 31 間房共 254 格、1 頁。
- **腳底在佔地的南緣**（石燈籠、柱子、石像這種直立的在中心），所以站在它北邊的角色排在後面（地面深度 #52）。
- **不放的**：橋、階梯、沒分類的（能走或看不出是什麼）；高度 < 0.5 的平石；佔地中心或腳底在可走的地板上（規格的碰撞器沒挖掉導航網格，角色會穿過去）；鏡頭那一側（不是土坡也不是地板）會冒出地面的（決定 18）。
- **補滿**：擺放資料只蓋到房間附近；離地板遠的土坡照暮穗林的做法補滿（避開已經放了東西的佔地）。靛痕庭的鏡頭那一側是墨池，不補（`pit: false`）。
- **規格的地標**（`portable/art/zone_briefs.json`）：靛痕庭首領房外圍一圈斷續的墨柱（每 4 根缺一根，站在土坡上離地板 1.8–4 單位）、起點房出生點旁的清洗石盆。

## 靛痕庭的樣子

- 夜色的石庭：低飽和的靛灰石（規格色盤 #272741 #48436C #796590 #DBB2AC），松（藍綠）、櫻（#DBB2AC 的粉）、枯樹；石燈籠發暖光（半徑 3.2、強度 0.55）。
- 土坡＝靛色苔地夾一小塊一小塊的灰白碎石；斷崖＝墨池（近黑的靛色、淡淡的波光）；霧＝壓低亮度的靛色。草叢是靛紫色；地板外那一圈平地多一些小石子。
- 地板照舊是舊畫面 `ground.js` 的 ink 主題（石板）；舊畫面一點都沒動。

## 踩過的坑

- 規格包的碰撞器很多**站在導航網格裡**（踏石、矮牆、石堆的一截）：只看中心不夠，長的物件切塊後每塊的腳底也要檢查（不然石堆有一截插進地板）。
- 地板外那一圈平地（`dist` 小、不升高也不下沉）也算鏡頭那一側：一開始只擋「往下掉」的，柱子在南邊的平地上冒出來擋住地板。
- `createVisualRng` 回傳的是 `{ next, … }`，不是函式。
- 一排放不下：`atlas_strip.js` 原本把格排成一排，靛痕庭一間房 40 幾格會超過貼圖上限；改成超過 2048 寬就換排（只有一排時跟之前一模一樣，暮穗林的快照沒變）。
- 首領房的場地資料沒有半徑（`room.layout.arena.r` 是 null），墨柱的圈用房間大小估。

## 量測（非正式；M3 Pro、1024×768、dpr 2、畫布 2048×1536、景深影子都開）

- 建景物（node，`zone_scene_bench.mjs`）：每間 3–68 ms（第一次畫到的格算在那一間；平均約 15 ms）；暮穗林一間約 5–10 ms。
- 量測頁 `&zone=zone.inkcourt`：碑林 `room.spec_0009` 每幀平均 5.2 ms（95% 7.4）、進房建畫面 203 ms；首領房 `room.spec_0183` 每幀 3.9 ms、進房 425 ms（冷的貼圖集與特效）。暮穗林三個場景（S13）是 5.1–6.6／4.1／5.4 ms。

## 截圖

`docs/img/hd2d/d39/`：01 第一版（地板上還有石頭、柱子）、02–04 戰鬥房、05 起點的石盆、06 商人房、07 戰鬥房（長石堆切塊後每塊的腳底也檢查之後）、10 首領房的墨柱、11 首領前廳、12 首領戰（燧印）。摺鋒只有 node 的測試（畫得出來），沒有截圖。02–06 是「切塊的腳底檢查」之前截的（差別只在少數長石堆的一截）。

**用來檢查換排**：`atlas_strip.js` 的 `MAX_W` 暫時改成 256，碑林與暮穗林的畫面跟沒換排時一樣（只在瀏覽器確認過一次；node 的測試在 `tests/hd2d_atlas.test.mjs`）。
