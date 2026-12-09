# E3：霜燧峰的場景（issue #42）

照 `docs/hd2d/D1_ZONE_RECIPE.md` 的固定做法做的第二個新區（第一個是靛痕庭 #39）。區域檔名 `frostflint`、地面主題（`room.theme`）`snowmountain`，所以場景主題掛在原本的區域包 `src/render/zone_packs/zone_snowmountain.js` 的 `scenes: { snowmountain: SNOW_SCENE }`。

## 檔案

- `src/content/scene_placements/frostflint.js`：擺放資料（`node tools/hd2d/scene_placements.mjs --write frostflint`；19 間房、738 個物件）。
- `src/render/zone_packs/zone_snowmountain_scene.js`：場景主題（look、地標、地形貼圖、小雪堆、霧、快照房間）。
- `src/render/zone_packs/zone_snowmountain_scene_sprites.js`：像素圖（雪松、冰晶簇、圖騰柱、浮冰、木桶、柴堆、冰岩冠、避風牆、`snowCap` 鋪雪、`padOutline` 多留一圈外框）。
- `tests/hd2d_zone_snowmountain.test.mjs`、`tests/hd2d_scene/zone_snowmountain.json`（快照房間 `room.spec_0088`、種子 4142）。
- 截圖 `docs/img/hd2d/e42/`。

## 樣子

- 規格色盤 #303A55 #536C86 #9AB6C7 #E2ECE9（`zone_briefs.json` zone.0004）：藍灰石、偏藍的雪、深藍綠的雪松、淺青的冰。
- **土坡**＝低對比的雪面（比可走的壓實雪暗，才分得出戰場）夾短短一段段藍灰石脊（規格「石脊露出短藍灰片」）；**斷崖**＝深裂縫（深藍的冰壁、幾道直的淺色冰紋；規格「深裂縫與冰牆用較深輪廓」）；霧＝冷的藍灰。
- **擺放資料**：碎岩（ShattRocks、Rock1*、SmRock）＝積雪岩；IceShard、Crystal_Mineral、CrystalMetal、PillarShard、IceCrystal＝冰晶簇（大的 Mineral／IceCrystal 發淡淡的冷光）；Crystal_Obsidian＝黑曜石晶簇；Totem＝圖騰柱（一段一張臉、褪色的紅藍顏料，高的頂上一對翹起來的翅膀）；ice_floe＝冰塊（共用 `paintRock` 換冰的色盤）；Cliff Snow、ice_pebbles＝大塊積雪岩；Pedestal＝平頂石碑；RuneStone（高的）＝圓頂石碑；prop_pillar＝細木柱；pf_fence＝柵欄；pf_barrel＝木桶；pf_logpile、pf_wall_logs＝柴堆／原木牆。全部頂上鋪一層雪（`snowCap`）。
- **補滿**：土坡上積雪雪松（4 種）為主、少量積雪岩與小冰晶；**斷崖底下照暮穗林種暗的雪松**（`pit` 用預設 true；看下去是霧裡的山谷森林）——靛痕庭是墨池所以不種，霜燧峰的裂縫下面種了比較像山。
- **規格的地標**：首領房外圍一圈冰岩冠（24 個位置每 3 個缺 1 個，站在離地板 1.6–4 單位、已經升高的土坡上，發冷光；南邊是鏡頭那一側的斷崖，所以實際只有北半圈與東西兩側）；起點房出生點北邊的矮石避風牆（5.5 單位寬，頂上厚雪）。商人的暖布包沒做（商人是 #38 的房間物件，同靛痕庭的布樣）。
- 地板照舊是舊畫面 `ground.js` 的 snowmountain 主題（壓實雪）；草叢用區域主題原本的覆雪枯草顏色（主題沒給 `clutter.tufts`）；地板外那一圈平地多了小雪堆與冰屑（`snowLumps`，自己的種子）。

## 擺放資料名字分錯的（KIND_RULES 沒動，在 look 裡照名字處理）

- `BridgeMiddle`（9×32.5 的橋）被分到 crystal：「Bridge**geM**iddle」裡有 gem。`IceLakeShore`（湖岸）也是 crystal：「Sh**ore**」。兩個都不畫（能走）。
- `pf_logpile_01` 被分到 tree（log）：畫成柴堆，不是樹。`pf_plankpile_*` 是 bridge：照規則不畫。
- `Railing_Rounded_Big_01`（首領房繞場地一大圈的弧形欄杆）：佔地是整個圓的外框（24.6×24.6），切塊會變成一條直線穿過場地，不畫。現在的切塊剛好都落在地板或斷崖、本來就被擋掉（畫不畫結果一樣），這一行是保險，沒有測試。
- `Railing_Staircase_Broken_01`（首領房入口、首領前廳往下走的樓梯兩旁的欄杆，長邊南北、底部離地 −4.7～1.4）：模擬是平的、沒有樓梯，畫出來是斷崖邊上一個個側著的小柵欄（像 H），不畫（有測試）。
- `pf_build_wall_corner_01` 底部離地 3.3（浮在空中的牆角）：`b > 1` 的牆不畫。
- `col`、`collider1`、矛、劍（86 單位長）、晾魚架、`Macrorganism`：other，不畫。船、鷹架、塔（structure）只剩碰撞框，不畫。

## 踩過的坑

- **`snowCap` 蓋掉外框**：斜的輪廓在同一行往下疊好幾格外框，只換「最上面那格下面幾格」會把側邊的外框換成雪（畫風測試抓到外緣只有 80% 是深色）。改成跳過外框色的像素。
- **共用 `paintRock` 的鋸齒會畫到格邊**：最外面那一排像素沒有外框（靛痕庭的石色最暗兩階剛好夠暗，測試沒抓到；霜燧峰的石色第 2 階平均 52，比門檻 48 亮）。`padOutline` 四邊多留 1 像素再描一次框（岩石、冰晶、從 `scenery_kit.js` 拿的石碑／柱／柵欄）。共用的 `paintRock` 沒改（改了靛痕庭的快照會變）。
- **避風牆的位置**：最近的「土坡、離地板 1.2–2.6」候選點在土坡跟斷崖的交界、高度還是 0，腳底那一格算鏡頭那一側被擋掉，整道牆沒放。加上「這一點與南邊半格都要升高 0.3 以上」，再讓左右的距離算重一點（北邊優先）。冰岩冠也加了「已經升高 0.3」。
- **首領房的出生點在場地南邊的入口**：測試的 `bossReady` 要往北走 160 tick 首領才開始（靛痕庭 40 就夠）。
- **共用的擺放資料測試**：`tests/hd2d_placements.test.mjs` 的「高的實心物件站在可走格上 < 3%」霜燧峰是 6%（17/282）：13 個是 `prop_pillar_03`（0.1–0.3 寬的細桿子，導航網格不會為它挖洞）。測試加一條「比一格還細的不算」，剩 4 個（橋、湖岸、浮在空中的牆角）＝1.5%。靛痕庭照樣過。
- **暫存資料夾跟另一個代理共用**：草稿檔名要加自己的前綴（`sheet.mjs` 被礦潮穴的覆蓋過）。

## 量測（非正式；M3 Pro、1024×768、dpr 2、畫布 2048×1536、景深影子都開；同時段還有另一個代理在跑）

- 建景物（node，`node tools/hd2d/zone_scene_bench.mjs zone.frostflint`）：每間 3.5–55 ms（第一次畫到的格算在那一間；平均約 20 ms）；一間 600–1600 個立牌（跟暮穗林的 800–1050、靛痕庭的 580–1100 同一級；斷崖底下種的佔多少沒有分開量）；全區 287 格、1 頁。
- 量測頁 `&zone=zone.frostflint&auto=1`：
  - 戰鬥房 `room.spec_0088`：每幀平均 5.8 ms（中位 5.3、95% 9.9）、進房建畫面 280 ms；拆解 場景 3.0、特效 1.9、立牌 0.6。
  - 首領房 `room.spec_0087`（冬王）：每幀平均 8.1–8.2 ms（中位 7.4、95% 13.6）、進房建畫面 406–413 ms；拆解 場景 4.4、特效 2.5、立牌 0.7。
  - 對照（同時段、同一個分頁）：靛痕庭首領房 `room.spec_0183` 5.3 ms（#39 記的是 3.9 → 這個時段整體慢約 35%）、場景 3.8、特效 0.95。冬王房多的主要是特效那一段（+1.6 ms；每幀 13.9 個實例對 3 個——從拆解推的，猜是冬王的招式與入口門線的符文，沒有逐項分開量），場景只多 0.6 ms。
- 正式的三個場景沒量（協調者合併後在 `hd2d` 上量）。

## 截圖（`docs/img/hd2d/e42/`）

01 碎岩戰鬥房（積雪岩、冰晶、圖騰）、02 冰原（冰塊）、03 圖騰與木桶、04 起點的避風牆、05 商人房、10 首領房北邊的冰岩冠、11 首領房南邊的入口（斷崖下霧裡的雪松）、12 首領房東側的山脊、13 首領前廳（石碑與圖騰夾道；樓梯欄杆拿掉之後）、14 首領戰（冬王）。

## 給協調者

### 共用檔案的改動

- `tests/hd2d_placements.test.mjs`：`COMMITTED` 加 `frostflint`（多一行 import）；「高的實心物件站在可走格上」跳過比一格還細的物件（`Math.max(o.w, o.d) < l.cell`）。**礦潮穴（#40）大概也會在同一行加自己的區**，合併時兩個都留。
- 其他共用檔（`scenery_kit.js`、`placed.js`、`scenery_fill.js`、`scene_theme.js`、`KIND_RULES`、`hd2d_zone_rules.mjs`、atlas）都沒動；`scenes.json`、`zone_ink.json` 沒變。
- 冰晶的畫法 `paintCrystal` 寫在霜燧峰自己的檔（`zone_snowmountain_scene_sprites.js`）；礦潮穴大概也寫了一個，之後可以收進 `scenery_kit.js`。`padOutline`、`snowCap` 也在霜燧峰的檔，別區要用再搬進共用的地方。

### 進度（給 docs/PROGRESS.md）

- 2026-12-09 HD-2D #42 霜燧峰的場景（分支 `worktree-agent-afdc22e02a27892cc`）：照 D1 的固定做法，擺放資料 `scene_placements/frostflint.js`、場景主題 `zone_snowmountain_scene.js`（積雪岩、冰晶與黑曜石晶簇、圖騰柱、冰塊、柴堆、木桶；土坡補滿積雪雪松、斷崖底下霧裡的雪松；首領房外圍冰岩冠、起點的矮石避風牆；雪面夾石脊的土坡、深裂縫的斷崖、冷的霧）、測試 `hd2d_zone_snowmountain.test.mjs`、快照 `zone_snowmountain.json`。建景物每間 3.5–55 ms；量測頁戰鬥房 5.8 ms、首領房 8.1 ms（同時段靛痕庭首領房 5.3）、進房 280／410 ms。筆記 `docs/hd2d/E3_FROSTFLINT.md`、截圖 `docs/img/hd2d/e42/`。

### 檔案地圖（給 CLAUDE.md）

- `src/render/zone_packs/` 那一段：zone_snowmountain.js 的說明加「HD-2D 的場景主題在 zone_snowmountain_scene.js（積雪岩、冰晶、圖騰柱、冰岩冠、避風牆…；像素圖 zone_snowmountain_scene_sprites.js）」。
- `src/content/` 的 scene_placements：多 `frostflint.js`。
- `tests/` 的 HD-2D 那一段：多 `hd2d_zone_snowmountain.test.mjs`（霜燧峰：共用規則＋擺放資料的種類、名字分錯的不畫、冰晶冷光、冰岩冠與避風牆、冬王、舊房間、畫風是冷色）。
- `docs/hd2d/` 那一段：多 `E3_FROSTFLINT.md`（#42 霜燧峰的場景：樣子、名字分錯的、踩過的坑、量測）。

### 「D、E 段要回報的決定」（給 docs/HD2D.md）

- #42：**霜燧峰的斷崖底下種了暗的雪松**（照暮穗林，`pit` 預設）：看下去是霧裡的山谷森林；靛痕庭是墨池不種。首領房與起點房的南半邊幾乎都是斷崖，所以畫面下半是一大片糊掉的雪松。
- #42：**土坡的雪比可走的壓實雪暗**（藍灰），戰場才分得出來；規格寫「雪面低對比」，所以沒有畫成白的。
- #42：**名字分錯的在場景主題裡照名字處理**（`BridgeMiddle`、`IceLakeShore` 不畫、`pf_logpile` 畫成柴堆、首領房的弧形大欄杆不畫），`KIND_RULES` 沒改（另一區並行時不會撞）。
- #42：**往下走的樓梯兩旁的欄杆不畫**（首領房入口、首領前廳）：模擬沒有樓梯，畫出來是斷崖邊上側著的小柵欄。
- #42：**規格沒有、自己加的**：圖騰柱的臉與顏料、冰晶的冷光（大的冰晶與冰岩冠）、地板外的小雪堆與冰屑。冰岩冠只有北半圈（南邊是鏡頭那一側）。
- #42：冬王的首領房每幀比靛痕庭首領房慢約 3 ms（同時段 8.1 對 5.3）：特效那一段 +1.6、場景 +0.6（從拆解推的，特效是哪幾個沒逐項量）；正式量測時要注意。
