# 統一特效管線（2026-11-30 使用者決定：「遊戲的所有特效（記憶、精粹、攻擊、敵人）要統一作法」＋「特效只能用 pixelfx，不要自己亂做」）

## 規則

1. **範圍（使用者 2026-11-30 補充）**：限制只管**攻擊的特效**——英雄普攻、記憶、精粹、敵人與首領招式、投射物（本體與命中）、受擊、死亡。
   這些一律用 pixelfx（github.com/patch-gg/pixelfx，`src/vendor/pixelfx`，不要改 vendor），透過配方表播放。
   2026-12-08 起特效庫有**兩個來源**：原本的，加上擴充版（`src/vendor/pixelfx_ext`，名稱開頭 `ext/`）；怎麼找見下面「特效庫的兩個來源」。
   其他（撿取、掉落、升級、祭壇、房間修飾器、門、轉場、畫面淡入淡出、環境、介面）**沒有限制**；這次已經一起改成配方（能用就保留）。
2. **不要全部長一樣**：依招式／記憶／精粹／事件的**名稱與說明**（`locale.js`、`enemy_codex_text.js`、規格的演出描述）挑特效，
   用換色（`color`／`pal`）、大小（`fit`／`k`／`opts`）、速度（`speed`／`life`）、兩三個特效搭配做出差異；同一個特效不要到處重複。
3. **pixelfx 沒有合適的才自己做，而且要跟 pixelfx 同一個畫風**：寫成 pixelfx 介面的模組（`meta`／`create(o)`→`{ update, draw(p) }`），
   放在 `src/render/fx_custom/`（名稱 `custom/<檔名>`），用 vendor 的 painter／`fit` 色盤／遞色（`p.dot`、`a < 1` 自動 Bayer）／`p.glow` 光層，
   同樣的像素格（PX）、有限色階、俐落像素、相近的節奏。可以 import vendor 的 core 與各類 `_lib.js`（只讀，不改）。
   一般的 canvas 線條、圓環、模糊粒子（以前 `vfx.js` 那種）使用者不接受。
4. **不是特效、可以保留的**：預警形狀（`vfx.addTelegraph`）、傷害數字、文字標記／橫幅（markers）、HUD；
   畫面回饋（`shake`、`flash`、`wave`、`juice.aberration`、`zoomKick`、hitstop、`addLight`）；精靈本身的受擊白閃、後仰、殘影、屍體淡出；環境氛圍（`ambient.js`、主題）。
5. **已刪除**：`vfx.slash／thrust／beam／ring／impact／burst／decal`、粒子、焦痕、`transientChains`／`drawLightning`、1.10 draw_world 的幾何投射物（G 段 #50 整個舊畫面都刪了）。
   `vfx.js` 只剩預警與傷害數字；`tests/fx_recipes.test.mjs` 會擋下 `src/render` 裡任何舊呼叫。

## 架構：資料表 → 播放器

```
模擬事件 ──► event_fx.js ──► 查表（src/content/fx_recipes.js／skill_fx_recipes.js）──► fx_player.play() ──► hd2d/fx_store.js（pixelfx 模組的實例）──► hd2d/fx_paint.js（畫進特效頁，照擺法貼地／立起來）
              skill_fx.js（skill.fx、essence.proc）        area_hit_fx.js（area.hit）     mirage_fx.js（mirage.*）
              hd2d/fx_layer.js update ──► fx_player.ensureProjectile（投射物本體跟著飛；每幀呼叫）
```

- **`src/content/fx_recipes.js`（資料）**
  - `HERO_FX`：英雄普攻 `swing`／`swing.heavy`、射擊槍口 `shot.<style>`、命中 `hit`（＋`hit.color`）、閃避 `dodge`、受擊 `hurt`；依角色 id 覆寫，`"*"` 通用。
  - `EVENT_FX`：事件 → 配方（命中、死亡通用、首領通用招式、熔脊 `lava.*`、`enemy.dash／jump／stalk／camo`、`boss.roar`、`ink.spear`、`wall.slam`、`spin.end`、等級／資源／物品、房間修飾器…）。
  - `PROJECTILE_FX`：投射物 style → `{ body, hit, fizzle, color }`；`heroDefault`／`enemyDefault` 接住沒列出的 style。
  - `AREA_FX`：敵方範圍攻擊的通用表（扇形／寬扇形／大扇形、矩形、首領寬直線、小圈、大圈 × 元素、元素附加、`styles.ink／holy`、`colors`）。
  - `ZONE_FX`：區域預設（`death` 死亡、`spawn` 出生）：暮穗林燃盡、靛痕庭墨散、礦潮穴碎晶、熔脊燒灰、霜燧峰凍碎、風桅魂升、寂鐘原灰散。
  - `ENEMY_FX`：個別敵人／首領：`area`（依形狀）、`<招式名>`（只限那一招，對 `source.action.name`）、`proj`、`death`、`spawn`、`intro`。
  - `MIRAGE_FX`：幻膚事件與 `area.<招式>`。`SKILL_FALLBACK_FX`：記憶沒寫配方的階段（phase × style）。
  - `allFxNames()`：全部表用到的名稱（`hd2d/fx_store.js` 預先載入、測試檢查）。
- **配方項目**（格式同 `skill_fx_recipes.js`）：`{ fx, at, turn, face, fit, fitTo, k, speed, skip, light, layer, follow, hold, action, life, once, perSpot, sustain, native, pal, color, opts, aim, actor, dy, ahead, flip, rot, chance }`。
  - `evOpts`：事件欄位原樣交給特效選項（例：`["halfArc"]`，格擋的真正角度由模擬帶在 skill.fx 事件裡）。
  - `at`：origin／hero／entity／target／from／to／start／near／mid／tip／end；`follow`：true（英雄）／"entity"／"target"／"event"；
    `hold`："stance"／"seconds"／"charge"／"alive"／"event"／秒數；`actor`："required" 用該敵人自己的精靈當 pixelfx 的身體（死亡、閃現、狀態），沒有精靈就不播（不會畫出 pixelfx 的假人）。
  - 顏色：`native` 原色 → `pal` → `color` → 呼叫者給的顏色（事件、元素、技能顏色、幻膚顏色）。
- **`src/render/fx_player.js`（播放器）**：`play(list, ev, world, col, key)`、`anchor`、`ensureProjectile`／`projectileSpawn`／`projectileEnd`、`enemyRecipe`（敵人 → 區域）、
  `actorOf`（敵人精靈 → pixelfx actor）、`fxRamp`、`hexToRgb`。每個特效自己的事（大小選項、角度偏移、亮度上限…）不在播放器裡，在特效事實（下一節）。
  pixelfx 的碎石預設紫灰，播放器統一換成土色。
- **`src/render/fx_custom/_loop_cache.js`**（不是特效、沒有 `meta`）：循環特效的畫面快取。「沒有狀態、畫面只看時間與選項」又很花時間的地面特效（毒池的池面、毒霧）用 `loopFrame(名稱, o, t, 循環秒數, 畫法)` 把一格畫面錄起來重播（每秒 10 格、隨機種子收成 3 種）；新的同類特效變慢時照 `poison-fog.js` 包一層。
- **`src/render/fx_custom/`**：俯視的地面特效六個（照特效庫同名的側視特效改寫；地上的東西攤在一個橢圓上，前後 ÷ 左右 0.6，`radius`＝左右的半寬）：`toxic-pool`（毒池／熔岩池，照 `nature/toxic-puddle`）、`poison-fog`（貼地的毒霧，照 `nature/poison-cloud`）、`thorn-ring`（一圈荊棘，照 `nature/thorns`：荊棘精華）、`earth-spike`（石刺＋散在四周的碎石，照 `nature/earth-spike`；`height`＝石刺高度）、`icicle-drop`（冰錐落下＋散在四周的碎冰，照 `ice/icicle-fall`；落地時間跟原本一樣）、`dirt-burst`（土石爆炸，照 `explosions/dirt-explosion`）；`quake-ring`（俯視的地裂，`radius`＝判定半徑：裂縫從中心裂到邊緣、外圈弧形裂縫、石塊震起；照 `nature/quake` 改寫，碎骨衝撞）、`ground-zone`（依半徑縮放的持續危險地面：持續區域、奔燧身前、反芒環）、`bolt-link`（兩點間閃電：連鎖閃電、熔脊連鎖點燃、痛連）、`energy-beam`（可調長寬的光束：首領光束、刻輪光掃、逐光巨軀、定星射）、`crescent-wave`（飛行月牙斬波）、`sword-wave`（大片的飛行劍氣波，`radius`＝打擊半徑、`side`＝厚邊在哪一側：斷潮架式的暗潮波；crescent-wave 放大會被畫布切掉）、`claw-rake`（俯視爪擊，`length`×`width`＝矩形判定的長與寬，寬度選項登記在特效事實的 `width`：月契躍狼人的普攻；pixelfx 的 claw-swipe 是側視固定大小）、`spark-pop`（依半徑縮放的小爆點：逐風幼影的連環爆點；固定大小的命中特效放在半徑 0.35 格的爆點上會蓋住角色）、
  `ice-hammer`（俯視的冰槌砸下：影子變大、槌頭在 `fall` 秒落地 → 白閃、衝擊環、地裂、碎冰；`size`（槌頭寬的一半，像素）、`aim`、`fall`；冰川巨槌的起手 cast 配方，fall＝施放＋延遲，正好在判定那一刻落地）、
  `cone-wave`（俯視的扇形衝擊波：幾道弧形波前從原點推到判定半徑、掃過的扇形閃遞色光；`radius`（配方 `fit: true`）、`halfArc`（配方 `evOpts: ["halfArc"]`，事件沒有就讀判定形狀）、`aim`：湮滅戰吼的 20 格 60° 扇形）、
  `blade-cyclone`（俯視的繞身旋斬，radius＝打擊半徑：交鋒旋轉型、凜冬獵王旋風的每次判定；pixelfx 的 spin-slash 是側視扁環）、
  `fire-cone`（俯視的火焰錐：火團從原點沿扇形衝到邊緣、越外越冷，撕成火舌、冒煙、甩火星；照 vendor `fire/fire-breath` 改寫，做法同 `frost-cone`；`radius`＋`halfArc` 都由 `fit: true` 帶，`hot: true`＝近距離白熱的那一下、沒有煙；烈焰霰彈、燃燒之拳），
  `guard-wall`（格擋的盾牆：立在地上的弧形能量盾，圍在施放者前方，兩端＝擋得到的分界，`halfArc` ≥ π 圍成整圈；格紋、光澤照 vendor `impacts/shield-block`；`radius`＋`halfArc` 由 `fit: true` 帶；2026-12-08 起三個格擋記憶都用它），
  （舊）`guard-arc`（格擋範圍：朝 `aim` 張開 2×`halfArc` 的扇形光盾，兩條邊線＝擋得到的分界、邊線外點線＝不看距離；`halfArc` ≥ π 畫整圈。不用 painter 旋轉，邊線落在真正的螢幕角度）、
  `arc-sweep`（俯視的扇形掃斬：刀緣貼地從扇形一邊掃到另一邊、掃過的整片扇形閃遞色光＝真正的打擊範圍；`radius`（配方 `fit: true`）、`halfArc`、`aim`、`physical`（暖白／冷青）。雙衡劍：模擬在 strike 事件帶 `halfArc`，配方 `evOpts: ["halfArc", "physical"]`）、
  `buff-aura`（英雄身上的持續型增益，只畫身體周圍、不畫身體：`kind` orbit 繞身光點（`half` back／front 兩項，光點真的繞過身體）／rise 往上飄的光點／ring 腳下虛線環／glint 頭上小星；配方用 `src/content/buff_fx.js` 的零件，規則見 CONTENT_RULES「持續型增益期間身上要有特效」）。
- **事件入口不變**：模擬照樣發事件；畫面不改模擬。

## 特效事實（`src/content/fx_facts.js`，2026-12-08 架構整理第 2 輪）

**每個特效「自己的事」只寫在這一個檔**（跟哪個記憶用它無關的才算；哪一招播什麼還是寫在配方）。新增或換一個特效，只看這裡：

| 事實 | 欄位／函式 | 誰讀 |
|---|---|---|
| 照判定縮放時設定哪個選項、長方形的寬交給哪個選項、預設倍率 | `size`、`width`、`k` | `fxFit()`（配方 `fit: true`） |
| 沒有大小選項時的原始半徑（像素）、圖樣中心浮在原點上方多高 | `raw`、`rise` | `fxFit()`（整個特效照「判定大小 ÷ raw」縮放） |
| 這次判定多大 | `hitSize()` | 播放器 |
| 原圖方向偏移、手的位置與抬高、只在旋轉時補 | `angleOffset`、`hand`、`lift`、`turnOnly`；`handShift()` | 播放器 |
| 腳下的圓環太扁（像一條線）：播放時把貼地那一層前後拉開到 0.3（斜視角） | `flat`（＋`flatR`：圓環的半徑，量到的寬度比圓環大很多時才寫）；`fxGround()` | 播放器 → `pixelfx_scale.js` 的 `band` |
| 亮度上限、漂浮高度（當投射物本體時往下補） | `maxLight`、`float` | 播放器 |
| 聲音家族（命中震動的輕重也看它） | `family`，沒寫的看分類；`fxFamily()` | `src/audio/fx_sounds.js`、`src/render/skill_fx.js` |
| 會畫出身體（配方要寫 `actor`） | `body`；`drawsDummy()` | 內容規約 |
| 不能當技能特效 | 檔內的禁用清單；`fxBanned()` | 內容規約、測試 |
| 不經配方直接用（要預載） | `direct`；`directFx()` | `hd2d/fx_store.js` |
| 有哪些特效、大小選項的預設值、實際畫到的範圍 | `fxKnown()`、`fxMeasured()` | 內容規約（打錯名稱載入就失敗）、測試 |
| HD-2D 新畫面的擺法：貼地 `ground`／立起來 `stand`；混合型（要拆兩層，先用一種）；配方的 `place` 蓋掉單一用法（2026-12-09 票 #34） | 資料在 `src/content/fx_placement.js`；`fxPlace()`、`placeOf()`、`fxMixed()`、`placementProblems()` | 播放器（`extra.place`）→ `src/render/hd2d/`；舊畫面不讀 |
| 自製模組自己畫進去的假斜視壓扁（前後 ÷ 左右，0.6／0.8） | `tilt`；`fxTilt()` | HD-2D 貼地時前後拉長 1 ÷ tilt（`src/render/hd2d/fx_paint.js`） |

### 特效庫的兩個來源（2026-12-08，票 #17）

| 來源 | 資料夾 | 配方裡的名稱 | 數量 |
|---|---|---|---|
| 原本的 pixelfx | `src/vendor/pixelfx/fx/<分類>/<名>.js` | `<分類>/<名>`（例 `ice/frost-nova`） | 244 |
| 擴充版 pixelfx-extended | `src/vendor/pixelfx_ext/fx/<分類>/<名>.js` | `ext/<分類>/<名>`（例 `ext/lightning/storm-sigil`） | 172 |
| 專案自製 | `src/render/fx_custom/<名>.js` | `custom/<名>` | 26 |

- 擴充版是原本那個特效庫的延伸版（github.com/hanhandi-git/pixelfx-extended，MIT；授權與來源聲明在資料夾裡的 `LICENSE`、`NOTICE.md`），整份原樣放進來，**有自己的核心程式**（`src/vendor/pixelfx_ext/core/`，比原本的新）。兩邊都不要改。
- **兩邊都有的特效（244 個）一律用原本的**：`ext/` 只登記原本沒有的 172 個。擴充版資料夾裡同名的檔案留著不用（其中 `fire/fireball`、`ui/combo-counter` 內容跟原本的不同）。
- 名稱 → 檔案只有一份對應：`fxFile(name)`（寫在 `src/content/fx_files.js`，從 `fx_facts.js` 拿）。兩套核心各畫各的：`src/render/pixelfx_cores.js`（`ext/` 的特效用擴充版的 `createFx`；擴充版的核心第一次用到才下載；護欄與通用縮放兩邊都裝了，所以 `fit: true`、`scale` 對 `ext/` 一樣有效）。
- **挑特效怎麼找**：先看原本的，再看 `ext/`。`src/content/fx_measured.js` 列出全部 442 個名稱與每個實際畫到的範圍（`box`＝[左, 右, 上, 下]）；想知道樣子：每個特效檔案的 `meta`（或開頭的註解）有一段英文描述；要看圖就用 `tools/fx_compare/render.mjs` 的 `renderStrip` 離線畫成 PNG。
- 擴充版多的分類與能不能當技能特效（禁用清單在 `fx_facts.js`，規則先去掉 `ext/` 再比）：
  - 可以用：`melee`（12 個新的刀光）、`lightning`（7）、`arcane`、`impacts`、`spawn`、`thrown`（飛行的暗器）、`ninjutsu`、`senjutsu`、`dragonball`、`kami`、`fanren`、`konosuba`、`miku`、`dnf`——個別禁用的除外（畫物件或人物的、整個畫面閃白的）。
  - 不能當技能特效：`weapons`（武器擺設）、`world`（整張戰鬥地圖）、`mobs`（小怪本體）、`pickups`、`ui`。這些留在庫裡，場景、介面、過場可以直接用。
  - 有幾個分類的名字來自現成作品：那只是資料夾名稱，玩家看不到。**玩家看得到的記憶、精華、招式名稱照舊要原創**，配方的註解與說明文字不要拿這些分類名當招式名。
- 新分類的聲音家族也在 `fx_facts.js`（分類 → 家族；分類裡混了別種元素的個別寫）。用到一個 `ext/` 特效之前先看它的家族對不對。

- 最後一列的資料在 `src/content/fx_measured.js`，由 `node tools/fx_measure.mjs` 產生（每個特效用預設選項離線播一次；`--check` 只比對）。**新增自製模組或更新特效庫之後要重跑**，不然 `fx_facts.js` 與內容規約會說「沒有這個特效」。
- 這個檔只有資料與純函式（不碰畫面、不載入特效模組），放在 `src/content/` 是因為內容規約、音效、畫面三邊都要讀它。模擬不讀它。
- 測試：`tests/fx_facts.test.mjs`。

### 特效大小跟著判定（`fit`）

配方只寫**意圖**：`fit: true`＝這個特效的大小跟著這次判定，可加 `k`（倍率微調）。怎麼做到由特效事實決定，全遊戲只有 `fx_facts.js` 的 `hitSize`＋`fxFit` 這一份規則（記憶、精華、敵人範圍攻擊、投射物本體都經過它）：

| 判定 | 代表大小 | 另外對上的 |
|---|---|---|
| 圓形、橢圓 | 半徑（橢圓＝橫向的；上下比較扁的部分用配方的 `stretchY`） | — |
| 扇形 | 半徑 | 張角：特效事實登記了 `arc`（張角選項的名稱）的特效，寫 `fit: true` 就一起帶（先看事件自己的 `halfArc`，再看判定形狀）；配方 `opts` 寫死的張角優先。登記的：`custom/crescent-slash`、`frost-cone`、`fire-cone`、`cone-wave`、`arc-sweep` |
| 長方形 | 長 | 寬：特效事實有登記 `width` 的自動帶 |
| 沒有形狀 | 事件的 `r` → `length` → 配方的 `size`（格） | — |
| 配方寫 `fitTo: "欄位"` | 事件的那個欄位（例：衝刺的 `distance`） | — |
| 投射物本體 | 投射物半徑（大小選項的下限 2 像素） | — |

- 特效有大小選項（事實的 `size`）→ 選項＝代表大小 × 16 × 倍率（下限 4 像素）。
- 沒有大小選項但登記了原始半徑（`raw`）→ 整個特效縮放，倍率＝代表大小 × 16 × 倍率 ÷ `raw`（夾在 0.25–2.5）。放大超過 1.5 倍左右，粒子多的特效會變成點狀，看圖決定要不要換特效。
- 圖樣浮在原點上方的特效（事實的 `rise`，例：咒印）：整體縮放時自動往下補 `rise × 倍率`，圖樣的中心落在判定的中心。
- 兩個都沒有＝不能照判定縮放：寫了 `fit` 載入就失敗（內容規約 `fitRuleProblem`）。換一個特效、登記它，或拿掉 `fit`。
- `fit: "scale"`＝有大小選項也指定整個縮放（屠場重斬遠端的砸地）。
- **不能寫**：特效庫的選項名稱（`fit: "radius"`）、原始像素半徑（`fitScale: 105`）、`fitWidth`。內容規約與 `tests/fx_facts.test.mjs` 會擋。
- 讓一個新特效能跟著判定：在 `fx_facts.js` 登記 `size`（它 `meta.options` 裡的大小選項，預設值可在 `fx_measured.js` 的 `opts` 查）；沒有選項就登記 `raw`（`fx_measured.js` 的 `box` 左右較大的那邊，或看圖調）。
- 改了大小要看圖：`node tools/fx_compare/capture.mjs after <key>`（對照頁 `demos/fx_compare/`）。
- **自動檢查**（票 #16）：`tests/fx_size.test.mjs`＋量法 `tests/fx_size.mjs`——每個記憶真的放一次（蓄力類多一輪馬上放開）、每個精華插在秘法匕首上打一段，帶判定形狀的事件播出來的特效裡最大的那一個 ÷ 判定，圓與扇形要在 0.6–1.6、長方形 0.4–1.6（圓形特效放在長方形上，半徑約等於長的一半）。這一輪之前就對不上、還沒修的 28 筆在豁免清單 `tests/fx_size_exempt.json`（每筆有量到的比例、最大的特效、原因）；清單以外嚴格，修好一筆要把它從清單刪掉（過期的項目也會讓測試失敗）。`node tests/fx_size.mjs` 印現況。**沒涵蓋**：敵人與首領的招式、要特定條件才觸發的精華、事件沒帶形狀的階段。

## 手上偏移的補正（2026-11-30 稽核 C0，`fx_facts.handShift`）

- pixelfx 很多特效是側視人物「手上」的：發射點在原點右 HX、上 HY 像素。painter 先鏡像再旋轉（`toX = tx + x·fx·cos − y·sin`），
  所以這段偏移會跟著方向轉：朝左掛到腳下、朝上下偏到側邊，刺擊、鞭擊整條偏出判定區 1.25 格。
- 播放器的補正：特效事實的 `hand: [hx, hy]`。產生時把 (±hx, hy)（鏡像時 hx 取負）轉到**最後的角度**（含 angleOffset、rot、鏡像的 +π）後扣掉，
  發射點就落在配方的錨點上（判定形狀的起點／中心），再往上抬 `lift` 像素（配方有 `dy` 就用 `dy`）。`follow` 的每幀位置與投射物本體也一樣補。
  `turnOnly: true`＝只有旋轉（`turn`）時才補（不旋轉的用法本來就是側視的手高）。
- 目前有補的：
  | 特效 | hand | 說明 |
  |---|---|---|
  | melee/thrust | [9, -20] | 刺擊從判定矩形起點沿中線出去（瀏覽器四方向看過） |
  | melee/whip-crack | [11, -21] | 同上 |
  | arcane/spell-charge、lightning/charge-up | [15, -22]／[15, -21] | 光球在施放者身體中央（敵人 dy -12、首領 -30；瀏覽器看過） |
  | melee/sword-slash | [6, -26] | 弧心落在打擊扇形的圓心（四方向＋鏡像看過） |
  | melee/double-slash、claw-swipe、dagger-flurry | [0, -23]／[0, -21]／[0, -26]（turnOnly） | 只補垂直方向的高度：交叉點／爪痕在原點前方 24–39 像素，配方把它當成往前的打擊距離（`at: "origin"` 的爪擊靠它離開身體），保留 |
- 沒辦法補的（長度或目標固定、不能旋轉）就換掉：
  - `arcane/arcane-beam`（長 168 px 固定）→ `custom/energy-beam`（`fit: true`）：曙線、裂界巨震。
  - `arcane/arcane-missiles`（永遠往右飛 137 px）、`shadow/life-steal`（血球從右邊 104 px 飛回）→ 不帶方向的特效（法力爆發、光環、內爆、連線）。
  - `impacts/shield-block`（立起來的半圓頂，轉成俯視會橫躺）、`melee/hammer-smash`（砸在地面線上、碎石往下掉，旋轉後重力也跟著轉）→ 配方 `face: true`：不旋轉、只依左右面向鏡像。
- 新增手上特效時：讀 vendor 程式裡的 `HX/HY`（或 `CX/CY`），登記在特效事實（`fx_facts.js` 的 `hand`／`lift`），再用瀏覽器看 0、π/2、π、−π/2 四個方向是否落在判定形狀上。

## 持續型攻擊與時機（2026-11-30 稽核 A／B）

- **持續攻擊要有整段的畫面**：模擬發開始事件（帶 `seconds`、`r`、`entityId`）＋每次判定事件；配方 `hold: "seconds"`＋`follow: "entity"`。
  例：`enemy.whirl`／`enemy.whirlTick`（凜冬獵王旋風）、`enemy.rush`（燧紋守者奔燧，`follow: "entity"`＋`ahead`＝身前判定區）、`enemy.roarPulse`（裂冠地龍咆哮每一下）、
  `enemy.beamGrow`（聚光浮標：event_fx 每幀經 follow 回傳 `opts.length`，特效橋接（hd2d/fx_store.js）會把 `opts` 寫進特效選項）、`beast.bite`（燼角伏獸每一口）。
- **持續範圍**（地面一直有傷害）：模擬發 `ink.zone`（`x, y, r, seconds, style`）。畫面＝`custom/ground-zone`（依半徑縮放的地面）＋ event_fx 畫一圈 `zone` 外框
  （vfx 預警的 `zone: true`：固定淡底、不填滿、不閃白、到期不播命中）。`style` 選配方 `ink.zone.<style>`：ink／rain（箭雨，另有落點）／light／fire／frost／hole（黑洞）。
- 只是標範圍的預警區域如果其實是「持續中」：`spawnArea({ …, lasting: true })`（或 zone_special_kit 的 `warnArea(..., { lasting: true })`）→ 同樣的 zone 外框。
- **引導光束**每次判定都發事件：配方 `sustain: true` 延長同一個實例、更新長度與角度（曙線、裂界巨震）。
- **英雄型態會被延長**：`hold: "action"`＋`action: "<hero.action.kind>"`（化焰球）。
- **精華觸發**（`essence.proc`）也會傳 `seconds`、`r`、`entityId`、`targetId`，精華配方可以用 hold／fit／跟隨（反芒環）。
- **once 去重**：預設同一個配方還在播就不重播；加 `perSpot: true` 時鍵含位置（每次落在不同地方的：蝕霧行沿路毒霧、暮雨墨點）。跟著英雄重複發的區域不要加。
- **落下類**：模擬在落下開始時發 `skill.fx` 的 `fall` 階段（`seconds` 後著地＝傷害）；配方用 `speed`／`skip` 讓撞擊幀對上傷害（特效內撞擊時間 ÷ speed＝延遲）。
- 敵人範圍命中查 `ENEMY_FX[敵人]` 的順序：傷害標籤（area.hit 的 `tag`）→ 招式名 → `area`。同一招裡不同判定要不同特效時用標籤（例：吞星渦最後爆發 `nyxHoleBurst`）。

## 位置的坑（2026-11-30 定星射回報）

- 很多 pixelfx 是「側視人物手上」的特效（meta 有 `actor`、程式裡 `HX/HY`＝手的位置，常見在原點右 9–15、上 20–24 像素）：
  arcane/arcane-beam、lightning/charge-up、arcane/spell-charge、melee/thrust……。俯視角旋轉後這段偏移也跟著轉，位置會跑掉。
  槍口／手上的東西改用沒有手部偏移的特效（custom/energy-beam、projectiles/plasma-shot），位置用 `ahead`（往面向前推）＋`dy`；
  `follow: true` 時 `ahead` 會跟著英雄面向（fx_player.followFn）。
- 持續型攻擊（旋風、引導）要有「整段時間」的特效：模擬發開始事件（帶 seconds、r）＋每次判定事件，配方用 `hold: "seconds"`＋`follow: "entity"`（例：`enemy.whirl`／`enemy.whirlTick`）。
- 敵人的範圍命中震動可以用 `ENEMY_FX[id].shake` 調倍率（逐風幼影連爆 0.3）。

## 方向的坑

- pixelfx 刀光是側視「面向右」、弧形偏上：特效事實的 `angleOffset`（sword-slash 0.75、double-slash 0.4）。
- 鏡像（第二段、交替揮擊 `ev.mirror`／`ev.stage === 1`）：pixelfx **先鏡像再旋轉** → 角度 = `dir + π − offset`（播放器自動處理，2026-11-30 修正舊的反向問題）。
- 不用：柱狀光（holy-pillar、respawn-beam、loot-beam、magic-circle-cast）、側視人物動作（moves/*）、側視「從頭頂劈到地上」類（heavy-cleave、earth-spike、ice-spikes、spear-sweep 在俯視角看起來不對）、帶英文字的 ui/*。

## 驗收

- `tests/fx_recipes.test.mjs`：每個名稱都存在（兩個特效庫或 fx_custom）、場景事件不用禁用特效（例外 WORLD_OK：碎裂死亡、收集光點、回復球上的愛心 `pickups/heart-pickup`——回復球本身就是道具，`orb.drop` 跟著球、球沒了就停）、身體類特效都有 `actor: "required"`、記憶與精華配方都存在、`src/render` 沒有舊 vfx 手畫呼叫。
- 瀏覽器（`?mute=1`、`__db.freeze(true)`、直接 `__db.renderer.handleEvents([...], world)` 送事件再 `renderer.render` 推幀）看過：普攻（兩個方向＋鏡像）、記憶投射物、精粹觸發、敵人扇形（榆槌）、首領光束／刻輪光掃／吼叫、連鎖閃電、敵人衝刺與閃現（用自己的精靈）、八種投射物本體與命中、一般與首領死亡（精靈燃盡／瓦解）、受擊、掉落、撿取、升級、熔脊護盾／熔岩池。
- 效能：25 發首領光彈同時在場約 12 ms／幀（推 1/30 秒、含 pixelfx 120 Hz 子步）；一般場面 < 2 ms。

## 盾類（格擋）技能的範圍（2026-11-30 使用者：「盾類的技能（如迎刃、震退屏障），特效要正確顯示能擋的範圍」）

- 模擬的格擋（`combat.js` 的 `hero.guard`）**只看角度、不看距離**：攻擊原點或出手者在 `guard.dir` ±`halfArc` 內就擋。迎刃、斥盾（震退屏障）都是正面 ±90°（半個平面）。
- 畫面：`custom/guard-wall`（弧形盾牆；2026-12-08 票 #15 取代扇形光片的 `custom/guard-arc` 與 1.10 `draw_world.js` 手寫的青銅弧線），配方 `{ at: "hero", follow: true, aim: true, fit: true, size: 2, hold: "action", action: "guard", layer: "back" }`（張角跟著 `fit` 自動帶事件的 `halfArc`）：
  方向＝施放當下的 `guard.dir`（事件 dir，格擋中不轉）、角度＝事件 `halfArc`、跟著英雄、`hero.action.kind` 不再是 guard（成功後提早結束、斥盾再按收盾、時間到）就收。
  半徑 2 格只是畫面大小；兩條邊線才是重點，邊線外的點線表示整個正面都擋。
- 截刃步（卸鋒，skill.parry_guard）：0.3 秒無敵＋身體半徑 ×1.4，擋得到的是碰到放大身體的攻擊 → 事件 `r`＝放大後半徑、`halfArc: π`，畫整圈（`action: "parry"`）。原本側視的盾（只朝左右）拿掉。
- 瀏覽器看過：迎刃上下左右＋斜 45°、斥盾斜向＋英雄移動時跟著走、截刃步整圈。

