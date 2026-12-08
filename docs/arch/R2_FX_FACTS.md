# 架構整理第 2 輪：特效的事實收在一處、大小跟著判定——施工筆記

> 給做這一輪票的人（新對話）看的。規格與票在 GitHub，這份放規格裡不寫的東西：檔名、盤點數字、清單、風險。
> 整體背景：`docs/ARCH_REVIEW_2026-12-08.md`（候選 C1）。數字是 2026-12-08 在 `4981d31` 上量的，動手前自己再量。

## 規格與票

規格：[#9 規格：特效的事實收在一處、大小跟著判定](https://github.com/sces5504/Dreambound/issues/9)

| 票 | 內容 | 要等誰 | 狀態 |
|---|---|---|---|
| #10 | 安全網（解析結果快照）＋「改之前」的畫面＋對照頁骨架 | 無 | **做完（2026-12-08）** |
| #11 | 特效事實 module（只搬事實，畫面不變） | #10 | **做完（2026-12-08）** |
| #12 | 判定形狀 → 特效大小；配方不再寫特效庫的選項名稱（修 12 筆無效設定） | #11 | **做完（2026-12-08）** |
| **#17** | 擴充特效庫（pixelfx-extended）——2026-12-08 使用者回饋後新增 | #12 | **做完（2026-12-08）** |
| **#18** | 水平線的圓形特效加上垂直軸（冰殼爆裂、碎骨衝撞這類）——同上新增 | #17 | **做完（2026-12-08）；「其他同類」12 個特效列在對照頁，等使用者點名** |
| **#19** | 腳下有圓環的特效前後拉開一點（砸地、雷鳴）——使用者看過 #18 的清單後新增 | #18 | **做完（2026-12-08）；使用者確認拉開的程度可以** |
| **#20** | 剩下 10 個水平線的地面特效也換成有前後的版本——使用者看過清單後：「也換成新版本」 | #19 | **做完（2026-12-08）；等使用者看對照頁最下面那一區** |
| #13 | 修稽核清單的圓形、區域與精華（A2、A4） | #20 | **做完（2026-12-08）** |
| #14 | 修稽核清單的扇形與長方形（A1、A3） | #13 | **做完（2026-12-08）** |
| #15 | 手寫的技能畫面換成特效配方——**範圍縮小：只換格擋的弧線**（見下面的回饋） | #14 | **做完（2026-12-08）；盾牆的樣子等使用者看對照頁** |
| #16 | 收尾（自動檢查＋指南＋對照頁給使用者看＋程式審查） | #15 | **檢查、指南、審查做完（2026-12-08）；票還開著，等使用者看對照頁** |

**順序：#17 → #18 → #13 → #14 → #15 → #16**（不是照編號）。一張一張做，不平行。每張做完：`npm test` 全過 → commit 到 `arch/refactor`（不推送）→ 在票上留言 → 關票 → 更新這張表。**規格 #9 要等使用者看過對照頁、說可以才關。**

## 使用者的決定（2026-12-08，原話）

開工前問了三題：

1. 畫面要改到什麼程度？→「**修壞的＋稽核清單**」（現在看起來對的招式一個像素都不變；只修 12 筆沒作用的設定，加上稽核文件裡記著大小不對的約 20 招）。
2. 怎麼驗收？→「**做一頁前後對照**」（每招改之前／改之後，疊上判定範圍的框線，全部做完看一次，不喜歡的再調）。
3. 手寫畫面（格擋弧線、護盾圈、殘影、蓄力武器光線、準星圈）要不要一起換成配方？→「**一起換掉，一樣要有對照的給我看。以後這種跟外觀有關的改動，需要用眼睛看的，都要給我對照**」。

第 3 題的後半句是長期規則：以後任何要用眼睛判斷的外觀改動，都要先截「改之前」、做完給對照。

## 使用者的回饋（2026-12-08，看過 #12 的對照與手寫畫面的「改之前」之後）

原話：

1. 「手寫的技能畫面換成特效配方 -> 目前這幾個我看過，可以保留，除了格擋」
2. 「pixelfx庫除了原本的以外，額外擴充到：https://github.com/hanhandi-git/pixelfx-extended 」
3. 「冰殼爆裂、碎骨衝撞這類特效本身是水平線的，可能要把它稍微傾斜變成類似聖土庇護、迴響法陣這種有垂直軸的」

這推翻了上面第 3 題的一部分（「一起換掉」）。現在的決定：

- **手寫畫面只換格擋的弧線**。架式的腳下光、護盾圈、殘影、蓄力時武器上的光線、標記的準星圈保留手寫，不要動。#15 只做格擋；#16 的「手寫技能畫面」檢查把這五項列成允許清單。下面「手寫畫面在哪」那張表除了第一列都只是紀錄。
- **特效庫多一個來源**（票 #17）。「只能用特效庫」的特效庫現在包含擴充版。2026-12-08 查到的（沒下載，只看了 repo 的資料）：
  - 它是現有特效庫上游（`patch-gg/pixelfx`）的 fork，MIT，預設分支 `dev/cocos`，有 `LICENSE` 與 `NOTICE.md`（部分特效改寫自別的 MIT 專案）。
  - `src/fx/` 約 416 個特效（專案現有 244 個）。多的分類：`weapons` 38、`thrown` 8、`world` 9、`mobs` 10，以及以現成作品命名的 `dnf`、`dragonball`、`fanren`、`konosuba`、`miku`、`ninjutsu`、`senjutsu`、`kami`。**使用者 2026-12-08 決定：「全部都加」**（這幾個分類也加進來；我原本建議不加）。特效模組的名稱玩家看不到；玩家看得到的記憶、精華、招式名稱照舊要原創，配方註解與說明文字不要拿這些分類名當招式名。
  - **使用者同一天補充：「側視人物動作、天氣、轉場、介面、畫物件的 -> 這些可以保留在庫裡，以後做別的東西搞不好用的到」**。所以加進來時**不要刪減任何分類或檔案**；禁用清單只管「不能寫進技能／精華的特效配方」，不是「不放進庫裡」。場景、介面、過場之類的用途以後可以直接用（照現有的做法：`fx_facts.js` 標 `direct`，或場景事件的配方）。既有分類的數量也變了（`melee` 24、`lightning` 18、`pickups` 24、`ui` 25…），裡面有新的。
  - 它的 `src/core/` 可能比 `src/vendor/pixelfx/core/` 新：不能換掉現有的核心（會改到現有特效的畫面），先確認新特效在現有核心上畫得出來。
  - 加進來之後要重跑 `node tools/fx_measure.mjs`，`fx_facts.js` 的禁用清單與分類 → 聲音家族要涵蓋新分類；`tools/fx_measure.mjs`、`fx_bridge.js` 的 `fxModulePath`、`recorder.mjs` 的 `fxModuleUrl`、`tests/fx_facts.test.mjs` 的 `onDisk` 都假設「特效庫一個資料夾＋自製一個資料夾」，放法決定後這四處要一起改。
- **畫成一條水平線的圓形特效要有垂直軸**（票 #18）。#12 只把寬度對上，樣子還是側視的一條線。被點名的：冰殼爆裂、寒冰衝刺（同一個 `ice/frost-nova`）、碎骨衝撞（`nature/quake`）。對照組（他說好的樣子）：聖土庇護的 `holy/heal-aoe`、迴響法陣的 `arcane/rune-circle`。
  - 「這類」可能很大：`impacts/ground-slam` 也是水平線，三十幾處在用。**不要自己全改**，列清單給使用者點名（票上寫了）。
  - 整體上下拉伸（`stretchY`）做不到：一條線拉伸還是一條線。要嘛換成本來就有橢圓地面的特效（#17 進來後多一批可以找），要嘛照特效庫圖樣改寫成自製模組。
  - 對照頁的「改之前」維持最原始那張；#12 的結果會被 #18 的「改之後」蓋掉。
- 這三點也留言在 GitHub：規格 #9（全文）、#13、#14、#15、#16。

## 怎麼做一張票

1. `gh issue view <票號> --repo sces5504/Dreambound` 讀票，再讀規格 #9 與這份筆記、`docs/FX_PIPELINE.md`、`docs/FX_AUDIT_2026-12-04.md`。
2. 先寫測試再寫程式（`tdd`）。測試用共用的測試場地 `tests/arena.mjs` 搭房間（第 1 輪的結果；自己建房間會被 `tests/arena_guard.mjs` 擋）。
3. **會改到畫面的項目，先確認 #10 存的「改之前」有這一項**；沒有就先補截再改。
4. 每張票結束前：`npm test` 全過；解析結果快照的差異正好是這張票點名的項目；`git diff <開工前> -- src/sim src/run src/net tests/baseline tests/goldens tests/cases` 是空的（這一輪不碰模擬與基準）。開工前＝`4981d31`。
5. 預覽分頁一律 `?mute=1`；截圖前 `__db.freeze(true)` 再 `__db.advance(n)`。
6. 稽核文件用的是 2026-12-04 改名前的舊名字（冰殼＝冰殼爆裂…），對照表 `docs/RENAMES_2026-12-04.md`；票的留言與對照頁用現在的名字加 id。

## 盤點（2026-12-08）

量測腳本是一次性的（沒進 repo）：建 `createContent()`，走每個記憶的 `def.fx.pfx`、每個精華的 `def.fx`，以及 `src/content/fx_recipes.js` 所有 `*_FX` 表，收集帶 `fx` 名稱的項目。

- **配方項目**：技能＋精華 456 筆；其他表（`AREA_FX`、`ENEMY_FX`、`EVENT_FX`、`HERO_FX`、`MIRAGE_FX`、`PROJECTILE_FX`、`SKILL_FALLBACK_FX`、`ZONE_FX`）496 筆。共用到 **134 個特效**（19 個 `custom/`）。
- **大小的寫法**：`fit: true` 38 筆（用 `FX_ADJUST[名稱].size` 當選項）、`fit: "選項名稱"` 140 筆、`fitScale`（原始像素半徑 → 倍率）4 筆、`fitWidth` 2 筆、`evOpts` 12 筆、`stretchY` 2 筆；在 `opts` 裡直接寫像素大小（`radius`／`reach`／`length`／`size`…）154 筆；完全沒有大小設定 630 筆。
- **特效庫的描述**（每個模組 export `act`、`create`、`meta`）：`meta` 有 `size`（畫布寬高）、`origin`、`duration`、`loop`、`bg`、`actor`、`options`（預設值）。**沒有「特效實際多大」**；只有帶大小選項的看得到預設值（例：`ice/frost-nova` 的 `reach: 104`、`nature/quake` 的 `reach: 118`）。134 個裡只有 54 個有像大小的選項。沒有選項的要量測——2026-12-04 的稽核做過「pixelfx 離線畫出來疊圖」（`docs/HITBOX_FX_AUDIT.md` 開頭），所以 node 裡離線畫是可行的；那次的腳本沒進 repo。
- **12 筆大小設定無效**（`fit` 指到該特效沒有的選項）：

  | 記憶（現在的名字） | 階段 | 特效 | 寫的選項 | 實際 |
  |---|---|---|---|---|
  | 冰殼爆裂 `skill.ice_block` | strike | `ice/frost-nova` | radius | 選項叫 reach |
  | 寒冰衝刺 `skill.ice_dash` | strike | `ice/frost-nova` | radius | 選項叫 reach |
  | 碎骨衝撞 `skill.bone_crusher` | strike | `nature/quake` | radius | 選項叫 reach |
  | 聖土庇護 `skill.anvil_sanctum` | zone | `holy/heal-aoe` | radius | 選項叫 reach |
  | 化身黑洞 `skill.her_world` | strike | `shadow/dark-explosion` | reach | 沒有大小選項 |
  | 蓄力墨雨 `skill.dusk_rain` | zone | `shadow/hex-sigil` | radius | 沒有大小選項 |
  | 燃血暖光 `skill.warm_rift` | strike | `holy/sunburst` | radius | 要查 |
  | 迴響法陣 `skill.echo_ring` | zone | `arcane/rune-circle` | radius | 要查 |
  | 毒霧足跡 `skill.corrosive_trail` | zone | `nature/toxic-puddle` | radius | 要查 |
  | 煉獄烈焰 `skill.purgatory` | zone | `shadow/shadow-flames` | radius | 要查 |
  | 召喚葉犬 `skill.leaf_hound_call` | zone | `nature/leaf-storm` | radius | 要查 |
  | 巨冰投擲 `skill.forge_throw` | strike | `ice/snowflake-burst` | radius | 要查 |

  ARCH_REVIEW 原本寫 13 筆：多的是 `skill.great_frost_sword`（`melee/heavy-cleave` 寫 `fit: "reach"`，它的選項只有 `palette`／`stone`／`seed`）。它的配方還在 `src/content/batches/memories_common_rare_a.js`，但這個記憶不在 `createContent()` 的內容裡（已從遊戲移除），所以走內容的量測沒算到。#12 改配方寫法時它的配方也要一起改，但不用進對照頁。

## 現在的五處（#11 要收起來的）

| 事實 | 現在在哪 |
|---|---|
| 大小選項、倍率、方向偏移、手的位置與抬高、亮度上限、漂浮高度、只在旋轉時補 | `src/render/fx_player.js` 的 `FX_ADJUST`（26 個特效，17 個有 `size`）與 `handShift` |
| 特效 → 聲音家族 | `src/audio/fx_sounds.js` 的 `BY_NAME`／`BY_CATEGORY`（`fxFamily`、`familyOf`、`recipeFamily`）。`src/render/skill_fx.js` 的命中震動輕重也讀它 |
| 不能當技能特效的、會畫身體的 | `src/content/content_rules.js` 的 `BANNED_PFX`、`BODY_PFX`、`drawsDummy` |
| 不經配方直接用的 | `src/render/fx_bridge.js` 的 `DIRECT_FX` |
| 原始半徑（像素） | 個別配方裡的 `fitScale: <數字>`（4 筆） |

**算大小的地方有三條路**，都要經過新的換算：`fx_player.js` 約 255 行（`fit` → 選項＝`a.reach × 16 × k`，下限 4）與 277 行（`fitScale` → 倍率，夾在 0.25–2.5）；`fx_player.js` 約 341 行（投射物本體：`fit` 只認 `"radius"`／`"size"`，用投射物半徑，下限 2）；`src/render/area_hit_fx.js`（敵人範圍攻擊）。另外 `src/content/buff_fx.js` 的零件、`src/render/pixelfx_scale.js`（通用縮放）、`evOpts`（把事件欄位原樣交給特效，例 `halfArc`）、`fitWidth`（長方形的寬）。

（#11 已決定：`src/content/fx_facts.js`。）分層要注意：`content_rules.js` 在 `src/content/`、`fx_sounds.js` 在 `src/audio/`、播放器在 `src/render/`。事實 module 要放在三邊都能 import 的地方，而且**載入時不能碰 DOM、不能 import 特效庫的模組**（node 測試與內容檢查都會載入它）。原始大小因此要是寫在事實裡的資料（量測工具產生），不是執行時去讀 `meta`。放哪一層由 #11 決定並記在這裡；`src/content/` 已經放了配方表，是最自然的位置。

## 設計上已經決定的

- 配方只寫意圖（跟著判定，可帶倍率 `k`）。`fit: "radius"` 這類字串、`fitScale: 數字` 都要消失。
- **畫面不變的證明＝解析結果快照**：假的特效橋接（記錄 `spawn` 收到的名稱、選項、`extra`）＋真正的 `fx_player`。參考現有用假畫面的測試：`tests/buff_fx.test.mjs`、`tests/event_fx.test.mjs`、`tests/skill_fx.test.mjs`、`tests/mate_feedback.test.mjs`。快照要用**真的模擬事件**的形狀（施放每個記憶、收 `skill.fx` 事件），沒有事件的配方表（`AREA_FX`…）用代表性的形狀。
- 亂數：`fx_player` 的 `chance` 用 `Math.random()`（顯示層可以）；錄快照時要固定或跳過，不然兩次結果不一樣。
- **不新增、不改動模擬事件**（#15 尤其）。持續型的手寫畫面改用「看模擬狀態」的做法：`fx_player` 已有 `hold: "state"／"buff"／"override"` 與 `heroBuffActive`，`src/content/buff_fx.js` 是零件，`tests/buff_fx.test.mjs` 是測法。
- 換特效名稱會連帶改聲音家族與命中震動（`recipeFamily` → `skill_fx.js` 的 `impact`）。優先調大小、不換名稱；要換就在對照頁寫出前後的家族。
- 使用者只接受特效庫或「照特效庫圖樣改寫」的自製模組，不接受純幾何光片（稽核 B2 把 `arc-sweep`、`cone-wave`、`claw-rake`、`guard-arc`、`ground-zone`、`spark-pop`、`buff-aura` 歸在可疑的一類）。#14、#15 挑特效時先找特效庫（`src/vendor/pixelfx/fx/` 約 260 個）。
- 收尾的「大小接近判定」檢查會掃到很多這一輪沒修的配方（154 筆寫死像素、630 筆沒設定）。**不要修它們**（使用者選的範圍不含）：產生豁免清單（帶量測比例與原因），只對新項目嚴格。

## 手寫畫面在哪（#15：2026-12-08 起只換第一列的格擋，其餘保留）

| 畫面 | 位置 | 現在怎麼觸發 | 備註 |
|---|---|---|---|
| 格擋的青銅弧 | `src/render/draw_world.js` `drawHeroBody` | `h.guard.until > world.tick`，用 `h.guard.dir`／`halfArc` | 已有 `custom/guard-arc`（屬於可疑的幾何類），先找特效庫的 |
| 架式的腳下青光 | 同上 | 有 `behavior === "resolve"` 的技能且 `state.activeUntil > tick` | 跟 `EVENT_FX` 的 `cast.resolve`（rune-circle）重複 |
| 護盾的橢圓圈 | 同上 | `h.shields.length` | 另有 `holy/divine-shield` 等配方在某些技能上；注意不要疊兩份 |
| 殘影 | 同上（`ghosts`／`afterimages`） | `skill_fx.js` 的 `feedback`：`dash`、`blink` 階段 | 用角色精靈染色淡出；要用 `actor` 才拿得到精靈 |
| 蓄力時武器上的光線 | `draw_world.js` `drawSword` 的 `glow` | `a.kind === "charge"`（還有 `lunge`、普攻揮擊也會亮） | 只換蓄力的；武器本體是角色造型，不動 |
| 標記的準星圈 | `src/render/overlay.js`（`markers` 的 `reticle`） | `skill_fx.js` 的 `feedback`：`mark` 階段 | 在覆蓋層（不受光）；配方播在場景層，外觀會不同 |

`drawHeroBody` 是每位英雄各畫一次，所以現在隊友也有格擋弧與護盾圈；殘影與準星圈由 `skill.fx` 事件驅動（多人時 `mp_session.drawEvents` 會把焦點換成發事件的那位英雄）。換成配方後要用兩位英雄驗證（`tests/arena.mjs` 的 `heroSetups`、`tests/multi_harness.mjs`）。

不在這一輪：`overlay.js` 的守鋒破綻小刀與先鋒權斷環、`src/render/curse_fx.js` 的心錨、稽核 B4 列為允許的項目。

## #10 做完留下的東西（2026-12-08）

### 解析結果快照

- 工具 `tests/fx_snapshot.mjs`、基準 `tests/fx_snapshot/resolved.json`（約 2.4 MB，一行一個鍵）、測試 `tests/fx_snapshot.test.mjs`（約 8 秒）。假的特效橋接在 `tools/fx_compare/recorder.mjs`：`meta` 用特效庫模組自己的，播放器、`event_fx`、`skill_fx`、`area_hit_fx`、幻膚／小頭目／詛咒的畫面模組都是真的。
- 五個部分（鍵的開頭）：
  - `recipe:<表或 id>/<階段>#<第幾項>:<特效>`——每一筆配方項目各自交給播放器，配 8 種固定的事件（沒有形狀、小圓 r1.5、大圓 r4、窄扇、寬扇、長方形、鏡像的第二下、受益者是自己）；結果一樣的形狀併成一筆（鍵像 `"circleS|circleB"`）。**906 筆**（記憶與精華 428＋其他表 478）。
  - `body:`——投射物本體（`ensureProjectile`）：27 個記憶的 `proj`、`PROJECTILE_FX` 12 種樣式＋兩種預設＋左右交替的斬波、`ENEMY_FX` 6 隻敵人自己的樣式。46 筆本體項目都播到（906＋46＝952，跟盤點的 456＋496 對得上）。
  - `cast:<記憶 id>`——158 個記憶各真的放一次（Q 槽按一下、70 tick 後再按；普攻按住；被動＝一直普攻＋放一次別的記憶），事件經過真正的 `handleEvents`。存摘要：次數、整段的雜湊（含位置與角度）、去掉位置角度後每種各幾次。6,423 次播放。
  - `gem:<精華 id>`——101 個精華插在秘法匕首上打一段。7,991 次。
  - `enemy:<敵人 id>`——60 隻敵人／首領在圖鑑預覽世界的每種情境各跑 30／60 秒，併成一筆。92,470 次。
- 亂數：錄的時候把 `Math.random` 換成固定的（`recipe`／`body` 一律回 0，所以寫 `chance` 的項目一定播；其他用固定種子）。色盤記成「幾色:雜湊」。等於預設值的欄位（倍率 1、速度 1、前景…）不寫。
- 兩個行程各跑一次結果一樣。紅燈看過：把冰殼爆裂的 `fit: "radius"` 改成 `"reach"` → 測試列出 `recipe:skill.ice_block/strike#1:ice/frost-nova` 與 `cast:skill.ice_block` 兩個鍵（前後內容都印出來），還原後變綠。
- **之後的票怎麼用**：`node tests/fx_snapshot.mjs` 印出跟基準的差異；差異正好是這張票點名的項目時 `node tests/fx_snapshot.mjs --write` 重寫基準，`git diff tests/fx_snapshot/resolved.json` 就是要貼在票上的清單。`npm run goldens` 不會動到這個檔。
- 寫 `sustain` 的配方（事件一直來就更新同一個實例的大小與角度，不重播；3 筆）：`recipe:` 那一部分會再送一次判定大 1.5 倍的同一個事件，把實例最後的選項記在 `final`；真的事件那幾部分記在 `finalOpts`。
- 沒涵蓋的：`event_fx` 裡隨時間播的東西（`rc.sustains`，例如墨區的落點）不跑，只有它們的配方在 `recipe:`；配方用的 `actor` 是假精靈（只記「有身體」）；`room_fx.js`、首領終局、營火這些不經配方直接 `fx.spawn` 的不在裡面（#11 的 `DIRECT_FX` 那一類）。
- 順帶看到的（沒動）：冰拳架式的拳衝每打到一個敵人，事件帶 `quiet: true`，但記憶自己有 `strike` 配方，所以還是整套重拳特效（稽核 A2 最後一項還在，圖 `ice_fist_touch`）。

### 「改之前」的圖與對照頁

- 對照頁 `demos/fx_compare/`（`npm start` 後開 `/demos/fx_compare/`）：`index.html`＋`compare.js` 只排版，讀 `before.json`／`after.json`。照票分組，每格有名稱、id、判定大小、哪裡不對、交給特效庫的東西、聲音家族；「改之後」還沒有的顯示「還沒改」。
- 項目清單 `tools/fx_compare/items.mjs`（`ITEMS` 45 項＋`SCREENSHOTS` 6 項）。**之後的票要多改一項：先在這裡加一筆、跑 `before` 補截，再改。**
- 配方類 45 張：`node tools/fx_compare/capture.mjs before` → `docs/img/fx_compare/before/<key>.png`＋`demos/fx_compare/before.json`。做法＝真的在技能測試場把那一項做出來，錄下那個事件交給特效庫的東西，用特效庫離線畫成橫向 7 格（6 個時間點＋最後一格整段疊起來），疊上模擬事件的判定框線（白）與英雄位置（青色菱形）。已經有的「改之前」不會被覆蓋（要重截加 `--force`，而且要在還沒改的 commit 上跑）。
  - 改完之後：`node tools/fx_compare/capture.mjs after [key…]` → `docs/img/fx_compare/after/`＋`after.json`，對照頁右欄就會出現，聲音家族有變會標橘色。
  - 跟遊戲畫面的差別：沒有地面、角色、光暈後製；配方用角色精靈當身體的地方畫的是特效庫的灰色替身。
  - 判定大小都取自模擬事件的形狀；只有猩紅爆裂、暗爆精華的事件沒帶半徑，用資料的 `params.radius`（清單裡有標）。

  | 票 | 項目（key） |
  |---|---|
  | #12 | `ice_block`、`ice_dash`、`bone_crusher_touch`／`_final`、`anvil_sanctum_zone`、`her_world`、`dusk_rain_zone`、`warm_rift`、`echo_ring_zone`、`corrosive_trail_zone`、`purgatory_zone`、`leaf_hound_call_zone`、`forge_throw_min`／`_full`（12 筆設定、14 張） |
  | #13 A2 | `mist_veil`、`phase_shift`、`clutches_of_malice`、`anti_gravity_zone`、`anti_gravity`、`nova_burst_min`／`_full`、`ether_loop`、`ice_fist_touch`（跟 #12 重疊的不重複截） |
  | #13 A4 | `gem_crimson_bloom_core`、`gem_fever_seed`（插在火舌長鞭上才觸發）、`gem_ember_step_mine`、`gem_dusk_core`、`gem_stillflash_seal`、`gem_sealed_arcanum` |
  | #14 A1 | `frost_fan`、`ember_muzzle`（近區＋遠區兩個框）、`searing_charge`、`mercy_hammer`、`steadfast_anvil`、`flaming_whip` |
  | #14 A3 | `wall_breaker`、`scorch_slam_min`／`_full`、`burning_fist`、`justice_guillotine` |
  | 備用 | `spare_frost_guard_min`／`_full`、`spare_slice_throat`（這兩招 12-05 已修）、`spare_glacial_hammer`、`spare_shout_of_oblivion`（大小對、畫法是平塗扇形；#14 有動到才需要） |

  鐵砧之心（`steadfast_anvil`）現在的配方是 `strike: []`（使用者 2026-12-05 拿掉盾牌），所以「改之前」只有框線、沒有特效。
- 手寫畫面 6 張（#15）：從遊戲畫面截，步驟寫在 `items.mjs` 的 `SCREENSHOTS`（每張用哪個記憶、等什麼條件、多走幾個 tick）。用圖鑑的全畫面預覽（`__db.actions.previewSkill(id)`），不開新局，不會動到存檔。這次用 Playwright 的截圖工具存檔（它直接寫檔；內建預覽分頁的截圖不會存成檔），截完以畫面中心裁成 300×220（`sips -c 220 300 --cropOffset 105 210`，視窗 720×450）。

  | key | 記憶 | 條件 |
  |---|---|---|
  | `hand_guard_arc` | 格擋飛刃 `skill.riposte` | `hero.guard.until > tick`，再走 6 tick |
  | `hand_resolve_glow` | 爆裂架式 `skill.resolve` | `state.activeUntil > tick`，再走 20 tick |
  | `hand_shield_ring` | 冰霜扇擊 `skill.frost_fan` | `hero.shields.length > 0`，再走 40 tick（冰殼爆裂的冰殼會把圈蓋住，不用它） |
  | `hand_afterimage` | 追風步 `skill.quickstep` | `hero.action.kind === "dash"` 而且 `t >= 4` |
  | `hand_charge_glow` | 霜盾橫掃 `skill.frost_guard` | `hero.action.kind === "charge"` 而且 `t >= 30`（亮線很細，沿著杖身；巨冰投擲蓄力時的大冰晶會把它蓋住，不用它） |
  | `hand_mark_reticle` | 追影飛釘 `skill.ink_nail` | `state.markId` 有值，再走 3 tick（圈很細，要放大看） |

- `tools/fx_compare/render.mjs` 的 `footprint()`（一批特效整段時間畫到的範圍）是給 #11 量原始大小用的起點，還沒有人呼叫。

## #11 做完留下的東西（2026-12-08）

- **特效事實 module＝`src/content/fx_facts.js`**（放 `src/content/`：內容規約、音效、畫面都要讀；只有資料與純函式，唯一的 import 是量測資料）。說明表在 `docs/FX_PIPELINE.md`「特效事實」。
  - 一張表 `FACTS`（82 個特效有登記）：`size`、`k`、`raw`、`angleOffset`、`hand`、`lift`、`turnOnly`、`maxLight`、`float`、`family`、`body`、`direct`。兩條規則留在檔內：分類 → 聲音家族、禁用清單（開頭符合就算）。
  - 函式：`fxFacts`、`fxKnown`／`unknownFx`、`fxMeasured`、`allKnownFx`、`fxFamily`、`fxBanned`、`drawsDummy`、`directFx`、`handShift`。
  - 載入時自我檢查：登記了不存在的特效就丟錯。
- **量測**：`tools/fx_measure.mjs` → `src/content/fx_measured.js`（263 個特效：特效庫 244＋自製 19；約 18 秒，兩次結果一樣）。每個特效記 `opts`（大小選項預設值）、`box`（[左, 右, 上, 下] 實際畫到的像素範圍；循環特效量前 3 秒）、`loop`。用的是 `tools/fx_compare/render.mjs` 的 `footprint()`（640×640 的畫面，全螢幕型的天氣／轉場會頂到 320）。
  - 特效庫的模組有兩種寫法（export `create`，或 export `draw`／`drawBack`），都有 `meta`；量測只看有沒有 `meta`（`_lib.js` 沒有）。
- **五處舊表都刪了**：`fx_player.js` 的 `FX_ADJUST`／`handShift`、`fx_sounds.js` 的 `BY_NAME`／`BY_CATEGORY`／`fxFamily`、`content_rules.js` 的 `BANNED_PFX`／`BODY_PFX`／`drawsDummy`、`fx_bridge.js` 與 `recorder.mjs` 的 `DIRECT_FX`、4 筆配方的 `fitScale: 數字`（改成 `fitScale: true`，數字搬到事實的 `raw`：內爆 85、暗爆 105、砸地 60）。`familyOf`／`recipeFamily`（走配方的邏輯）留在 `fx_sounds.js`。
  - 刪之前逐一比對過：263 個特效＋幾個假名稱，舊表與新 module 的家族、調整項、手的位移、禁用、畫身體、直接用，全部一樣。
- **不存在的名稱會報錯**：記憶的配方在內容規約（載入就失敗）；其他配方表、素材清單在 `tests/fx_facts.test.mjs`。播放時（`fxFacts`）不丟錯，回空物件。
- 內容規約多一條：`fitScale` 只能寫 `true`，而且那個特效要登記 `raw`。
- 解析結果快照完全一樣；`npm test` 1349 過（多 8 個）。瀏覽器看過：遊戲載入沒有錯誤、營火模組有預載、圖鑑預覽能放招。
- **給 #12 的盤點**（跑過一次性腳本，走內容＋全部配方表＋已移除內容留下的配方，共 969 筆項目）：
  - 大小設定無效的正好是那 12 筆＋已移除的 `skill.great_frost_sword`，沒有別的（其他配方表裡沒有）。
  - **沒有任何特效被兩種「都有效」的選項名稱縮放**，所以每個特效登記一個 `size` 就夠。還沒登記、但配方用字串寫著的：`custom/crescent-slash`／`ice-spike-ring`／`frost-cone`／`sword-wave`／`arc-sweep`／`spark-pop`／`jaw-chomp`／`cone-wave`＝radius、`custom/cleave-crack`／`claw-rake`＝length、`custom/flame-trail`＝distance、`nature/toxic-puddle`＝width、`water/water-orb`／`scifi/emp-blast`＝radius、`projectiles/plasma-shot`＝size、`projectiles/laser-bolt`＝length、`fire/flamethrower`＝reach。**登記時只加 `size`、不要加 `k`**（`it.k ?? 事實的 k ?? 1` 對字串寫法也生效，加了會變）。
  - `impacts/ground-slam` 同時有 `size: "reach"` 與 `raw: 60`：屠場重斬故意用整體縮放（`fitScale`）而不是選項，#12 的寫法要能表達「用整體縮放」。
- 沒動的重複：`tests/fx_recipes.test.mjs` 自己列了一份「死亡／閃現要寫 `actor: "required"`」的名單（要求比 `body` 嚴，範圍比較小），是測試的規則，不是事實。

## #12 做完留下的東西（2026-12-08）

- **換算只有一份**：`src/content/fx_facts.js` 的 `hitSize(it, ev)`（這次判定多大：圓／扇／橢圓＝半徑、長方形＝長＋寬、沒有形狀看事件、`fitTo` 看指定欄位）＋`fxFit(it, hit, px, min)`（有大小選項 → 設選項；沒有但有 `raw` → 整體倍率，夾 0.25–2.5；都沒有 → null）。
  **模擬的判定形狀只有 circle／arc／rect／ellipse 四種，沒有環形**（票與規格寫的「環形」不存在；`tools/fx_compare/render.mjs` 的框線程式有畫 ring 的分支，用不到）。扇形只對半徑，張角照舊由配方的 `evOpts: ["halfArc"]` 帶（#14 接手）。
  播放器的三條路都經過它：`play()` 的選項、`play()` 的整體縮放、投射物本體（選項下限 2；沒有選項的也會整體縮放，目前沒有項目用到）。敵人範圍攻擊本來就走 `play()`。說明在 `docs/FX_PIPELINE.md`「特效大小跟著判定」。
- **配方的寫法**：只剩 `fit: true`（＋`k`）與 `fit: "scale"`（有選項也指定整體縮放；只有屠場重斬遠端的砸地用）。全部配方表的 `fit: "選項名稱"`（140 筆）、`fitScale`（4 筆）、`fitWidth`（2 筆）都沒了。
  長方形的寬改成自動：特效事實登記 `width` 的（`custom/claw-rake`、`custom/cleave-crack`）寫了 `fit` 就一起帶。
- **新登記的事實**：17 個特效的 `size`（#11 盤點列的那些，都沒加 `k`）；6 個沒有大小選項的 `raw`：`holy/sunburst` 47、`arcane/rune-circle` 50、`nature/leaf-storm` 50、`shadow/shadow-flames` 20、`ice/snowflake-burst` 51（量測值）、`shadow/hex-sigil` 28（符環的半徑，特效庫程式的 `RO`；量到的 56 含往內收的光線）。
  另一個新欄位 `rise`（圖樣的中心浮在原點上方幾像素；只有 `shadow/hex-sigil: 50`）：整體縮放時 `fxFit` 多回一個 `dy`＝`rise × 倍率`，播放器往下補，圖樣的中心才會落在判定的中心。**#13 挑特效時先看 `fx_measured.js` 的 `box`：上（第 3 個數字）遠大於下的是浮在空中的，要不要登記 `rise` 看它是不是「貼地的圖樣」。**
- **擋錯**：`content_rules.js` 的 `fitRuleProblem(it)`——寫選項名稱、舊寫法、特效不能縮放都回一句說明。記憶在載入時檢查；其他配方表、精華、已移除內容留下的配方在 `tests/fx_facts.test.mjs`（182 筆寫 fit 的項目；`FX_FACTS_COUNT=1 node tests/run_all.mjs fx_facts` 會印）。
- 已移除的 `skill.great_frost_sword`：`melee/heavy-cleave` 不能縮放，原本的 `fit` 沒作用，拿掉（畫面不變）。
- **快照差異正好 12 筆配方項目**（＋它們真的施放的 11 個 `cast:` 鍵；化身黑洞的爆炸在施放腳本裡沒發生所以沒有 `cast:` 差異），基準已重寫。其他 1250 個鍵一樣。
- **12 筆的大小**（半寬＝特效左右一半的寬度，像素；一格 16 像素）：

| 記憶 | 特效 | 判定（像素） | 改之前 | 改之後 |
|---|---|---|---|---|
| 冰殼爆裂 `skill.ice_block` | `ice/frost-nova` | 圓 3.5 格＝56 | 選項 reach 用預設 104 | reach 56 |
| 寒冰衝刺 `skill.ice_dash` | `ice/frost-nova` | 圓 5.5 格＝88 | 選項 reach 用預設 104 | reach 88 |
| 碎骨衝撞 `skill.bone_crusher`（拖行接觸） | `nature/quake` | 圓 1.8 格＝28 | 選項 reach 用預設 118 | reach 28 |
| 碎骨衝撞 `skill.bone_crusher`（最後爆炸） | `nature/quake` | 圓 3.5 格＝56 | 選項 reach 用預設 118 | reach 56 |
| 聖土庇護 `skill.anvil_sanctum` | `holy/heal-aoe` | 圓 5 格＝79.2 | 選項 reach 用預設 104 | reach 79.2 |
| 化身黑洞 `skill.her_world` | `shadow/dark-explosion` | 圓 4.5 格＝72 | 原始大小（半寬約 105） | 整體 ×0.69（半寬約 72） |
| 蓄力墨雨 `skill.dusk_rain` | `shadow/hex-sigil` | 圓 1 格＝16 | 原始大小（半寬約 28） | 整體 ×0.57（半寬約 16） |
| 燃血暖光 `skill.warm_rift` | `holy/sunburst` | 扇形 6.3 格＝101.4 | 原始大小（半寬約 47） | 整體 ×1.29（半寬約 60.8） |
| 迴響法陣 `skill.echo_ring` | `arcane/rune-circle` | 圓 5.5 格＝88 | 原始大小（半寬約 50） | 整體 ×1.76（半寬約 88） |
| 毒霧足跡 `skill.corrosive_trail` | `nature/toxic-puddle` | 圓 2.4 格＝37.6 | 選項 width 用預設 42 | width 37.6 |
| 煉獄烈焰 `skill.purgatory` | `shadow/shadow-flames` | 圓 3.1 格＝49.6 | 原始大小（半寬約 20） | 整體 ×1.74（半寬約 34.7） |
| 召喚葉犬 `skill.leaf_hound_call` | `nature/leaf-storm` | 圓 2 格＝32 | 原始大小（半寬約 50） | 整體 ×0.64（半寬約 32） |
| 巨冰投擲 `skill.forge_throw`（最小蓄力） | `ice/snowflake-burst` | 圓 1.5 格＝24.6 | 原始大小（半寬約 51） | 整體 ×0.48（半寬約 24.6） |
| 巨冰投擲 `skill.forge_throw`（滿蓄） | `ice/snowflake-burst` | 圓 2.2 格＝34.6 | 原始大小（半寬約 51） | 整體 ×0.68（半寬約 34.6） |

- 順手調的兩筆（都在這 12 筆裡，對照頁「改了什麼」有寫）：
  - 蓄力墨雨：咒印原本浮在落點上方約 3 格（特效本身畫在原點上方 50 像素）。用上面的 `rise` 補（不是配方寫死的 `dy`：判定半徑變了也對），圓心落在落點上。
  - 煉獄烈焰：暗焰是瘦高的，放到跟落點一樣寬（2.48 倍）會高出畫面一大截，配方寫 `k: 0.7`（1.74 倍）。**放大後火焰變成點狀**（整體縮放把粒子的間距也拉開），使用者看對照頁時可能會要換特效。
- 對照頁：14 張「改之後」在 `docs/img/fx_compare/after/`；`items.mjs` 的項目多一個 `fixed` 欄位（改了什麼、要注意什麼），顯示在卡片上（綠字）。之後的票照樣填。
- `npm test` 1352 過。瀏覽器看過：對照頁；遊戲載入沒有錯誤；圖鑑預覽放煉獄烈焰，放大的暗焰在真正的畫面上有出現（一樣是點狀）。**蓄力墨雨的咒印沒有在遊戲畫面上截到**（只閃 0.2 秒、半徑 1 格），只看過離線畫的圖。

## #17 做完留下的東西（2026-12-08）

- **放法**：擴充版整份原樣放在 `src/vendor/pixelfx_ext/`（`core/`＋`fx/`＋`LICENSE`＋`NOTICE.md`，4.4 MB）。來源 `github.com/hanhandi-git/pixelfx-extended`，分支 `dev/cocos`，commit **`af58e6b276e5c7fa98277d19fd9cd0e6a5c01d45`**（2026-11-10）。沒帶進來的只有不是特效的東西：`gallery/`（裡面的字型不是 MIT）、`cocos/`、`tools/`、`tests/`、`docs/`、`skills/`、`src/encounters/`。
- **跟票上寫的不一樣的地方**：票說「先確認新特效在現有核心上畫得出來」。實際上新特效用到新核心才有的東西（`path`、`fields`、`SDF`、武器、角色…），五個分類的共用檔也不同，所以不拿舊核心硬跑：擴充版帶**自己的核心**，兩套核心並存，原本的一個位元都沒動。**沒有因為技術原因加不進來的特效**（172 個全部量得到）。
- **名稱**：擴充的特效叫 `ext/<分類>/<名>`。兩邊都有的 244 個只用原本的（擴充版的同名檔案留在資料夾裡不登記；其中 `fire/fireball`、`ui/combo-counter` 內容不同，另外 4 個分類共用檔與 `categories.js`、`index.js` 不同）。所以新登記的是 **172 個**：`weapons` 38、`pickups` 13、`ui` 13、`melee` 12、`ninjutsu` 12、`dnf` 11、`mobs` 10、`world` 9、`dragonball` 8、`thrown` 8、`lightning` 7、`fanren` 6、`senjutsu` 6、`miku` 5、`kami` 4、`konosuba` 4、`spawn` 4、`arcane` 1、`impacts` 1。
- **程式**：
  - `src/content/fx_facts.js`：`fxFile(name)`（名稱 → 檔案，全專案唯一的一份）、`fxFromExt(name)`；聲音家族與禁用的規則先去掉 `ext/` 再比。
  - `src/render/pixelfx_cores.js`（新）：`loadFxModule(name)`、`createFxFor(name, mod, opts)`。擴充版的核心第一次用到才載入（沒有配方用到 `ext/` 時遊戲不會下載它）；它的 `Painter` 也裝上護欄（`pixelfx_guard.js` 的 `guardPainter`）與通用縮放（`pixelfx_scale.js` 的 `scalePainter`）。
  - 原本六處寫死路徑的地方都改成讀 `fxFile`／`loadFxModule`：`fx_bridge.js`、`tools/fx_compare/recorder.mjs`、`render.mjs`、`tools/fx_measure.mjs`、`tests/fx_facts.test.mjs`（磁碟清單改用量測工具 export 的 `listFx()`）、`tests/fx_recipes.test.mjs`、`tests/skill_fx.test.mjs`。
  - `tools/fx_measure.mjs`：多量擴充版（加在資料檔最後，既有 263 筆一個字都沒變）；`--verbose` 每個特效印一行。`render.mjs` 的 `footprint()` 改成沿用同一個實例往後播（幾張 `world` 地圖建立一次要一兩秒，原本每個時間點重建會跑十幾分鐘）；現在整份量測約 36 秒。
- **分類**（看過每個不確定的特效離線畫的圖；只看了前 1.6 秒）：
  - 聲音家族（分類）：`dnf`、`thrown`＝blade；`dragonball`＝beam；`konosuba`＝explosion；`kami`＝holy；`fanren`、`miku`、`ninjutsu`、`senjutsu`＝arcane；跟原本同名的分類沿用。個別改的 14 個寫在 `FACTS` 最後一段（雷、火、水、土、風刃…）。`weapons`／`world`／`mobs` 沒有家族。
  - 禁用（不能寫進記憶／精華配方；檔案都留著）：整個分類 `weapons/`、`world/`、`mobs/`（＋原本就禁的 `pickups/`、`ui/`）；個別 11 個：`dnf/blood-cleaver`、`chain-blade`、`hell-cannon`（武器擺設）、`dnf/dust-gunner`、`ghost-slayer`（角色）、`fanren/palm-heaven-bottle`（瓶子）、`ninjutsu/shadow-clone`（畫出人）、`konosuba/explosion-strike`、`explosion-ritual`、`dragonball/solar-flash`（整個畫面閃白）、`miku/encore`（數字與舞台燈）。
  - **`meta.actor` 不能拿來判斷「是不是人物動作」**：`ext/melee` 12 個、`ninjutsu`、`senjutsu`、`dragonball`、`thrown` 都標 `actor: 2`，但畫出來只有刀光／光束／暗器，沒有人（原本的 `melee/sword-slash` 也是這樣）。所以這幾類沒有整類禁用。
  - 拿不準、沒禁的：`ninjutsu/earth-wall`、`water-wall`（一道牆，可能擋視野）、`spawn/goblin-death`、`impacts/goblin-hit`（帶血）。真的要用時再看。
- **給 #18 的線索**（本來就畫成橢圓地面、有上下厚度的）：`ext/konosuba/explosion-chant`（紅色法陣，循環）、`ext/konosuba/explosion-crater`（焦黑的坑）、`ext/arcane/flow-seal`、`ext/lightning/storm-sigil`、`ext/lightning/static-cage`、`ext/spawn/talisman-suppression`、`ext/spawn/shanhaijing-summon`（火圈）、`ext/kami/magatama-six`、`ext/miku/vocal-burst`、`ext/dnf/awakening-burst`（腳下的圈）。冰與土的還沒看到現成的；`fx_measured.js` 的 `box` 可以篩（下＝第 4 個數字明顯大於 0 的才有前後厚度）。
- **字型的事**：擴充版 `core/font-han-data.js` 是 5×5 的中文字點陣，檔頭寫由 `tools/gen-han-glyphs.py` 產生（那支工具從系統字型轉成點陣；沒帶進來）。只有畫文字的介面特效會用到，遊戲目前沒有用。
- 驗證：`git diff -- src/vendor/pixelfx` 空的；解析結果快照跟基準完全一樣；`fx_measured.js` 只有新增 172 行；`npm test` 1354 過（多 2 個）；模擬與基準沒動。瀏覽器（`?mute=1`）用真正的 `fx_bridge` 播過 4 個 `ext/` 特效＋1 個原本的，倍率 1 與 1.6 都畫得出來、寬度照倍率變。離線也量過 `ext/` 特效縮放 0.5／1.6 的範圍。

## #18 做完留下的東西（2026-12-08）

- **點名的三個記憶（四張對照）換成俯視的樣子**，寬度照舊跟著判定（`fit: true`）：

| 記憶 | 改之前（#12 之後） | 改之後 | 聲音家族 |
|---|---|---|---|
| 冰殼爆裂 `skill.ice_block`（strike 第 2 項） | `ice/frost-nova` | `custom/ice-spike-ring`（半徑＝判定 56 像素） | ice → ice |
| 寒冰衝刺 `skill.ice_dash` | `ice/frost-nova` | `custom/ice-spike-ring`（88 像素） | ice → ice |
| 碎骨衝撞 `skill.bone_crusher`（拖行接觸 28 像素、最後爆炸 56 像素） | `nature/quake` | `custom/quake-ring`（新） | slam → slam |

- **冰**：兩個特效庫都沒有俯視的冰環，用現成的自製模組 `custom/ice-spike-ring`（寒潮俯衝、冰霜穹頂在用；冰刺用特效庫 `ice/_lib` 的畫法）。沒有另外寫新的。現在有四招用同一個圓形冰刺（速度不同）；使用者覺得太像再做變化。
- **土**：沒有現成的，新寫 `src/render/fx_custom/quake-ring.js`——照 `nature/quake` 改寫（裂縫的畫法、震起的石板、碎石與塵土；石塊用 `nature/_lib` 的 `stoneShape`／`drawRock`）：裂縫從圓心往四面八方裂到半徑、外圈幾段弧形裂縫、兩次震動、邊緣揚塵、最後合上。選項 `radius`（12–150）、`palette`、`glow`、`seed`；半徑小於 36 像素（拖行中的每次接觸）畫少一點。事實登記 `size: "radius"`、`family: "slam"`。
- 快照差異正好這三個記憶（3 筆配方項目＋3 個 `cast:` 鍵），基準已重寫。四張「改之後」重截（`docs/img/fx_compare/after/`）；「改之前」沒動，還是最原始那張。`items.mjs` 的 `fixed` 寫了 #12 與 #18 各改了什麼。
- **其他同類的清單（等使用者點名，沒有改）**：對照頁最下面多一區「其他同樣畫成一條水平線的地面特效」，12 個特效，每個有圖（預設大小，白圈＝同寬的圓形判定）、量到的範圍、誰在用。產生它的工具 `tools/fx_compare/flat_list.mjs` → `demos/fx_compare/flat.json`＋`docs/img/fx_compare/flat/`。
  - 清單是看圖挑的（寫在工具裡的 `FLAT`）。**量測分不出「橢圓的地面」與「一條線」**：聖土庇護的 `holy/heal-aoe` 原點以下也只有 22 像素（半寬 107），冰環是 16（半寬 124）；差別在一個畫了橢圓的輪廓、一個是沿線排開的冰刺。所以沒有自動的判斷。
  - 12 個與使用處數量：`ice/frost-nova` 3（冰川巨槌、寒氣精華、寒霜震波）、`nature/quake` 5（鑽地突襲、榆槌、裂冠、裂冠地龍、首領落地）、`impacts/ground-slam` 43、`lightning/thunderclap` 14、`impacts/heavy-landing` 16、`explosions/dirt-explosion` 2、`nature/earth-spike` 4、`nature/thorns` 1、`ice/icicle-fall` 4、`nature/poison-cloud` 3、`nature/toxic-puddle` 5、`shadow/shadow-tendrils` 6。
  - 使用者點了之後：冰的換 `custom/ice-spike-ring`、土的換 `custom/quake-ring`（敵人的配方原本有寫死 `opts: { reach }` 的要改成 `fit: true` 或對應的 `radius`）；砸地、雷鳴這類要另外找或另外寫。改完重跑 `flat_list.mjs`。
- **順手改的結構**：名稱 → 檔案的對應搬到 `src/content/fx_files.js`（不 import 任何東西），`fx_facts.js` 轉手 export。原因：量測工具經過 `pixelfx_cores.js` 會載入 `fx_facts.js`，而 `fx_facts.js` 在「登記了還沒量的新模組」時會丟錯——新增自製模組時量測工具自己就跑不起來。現在先登記或先量測都可以。
- 驗證：`npm test` 1354 過；模擬、基準、兩個特效庫都沒動。瀏覽器：對照頁新區塊 12 張圖都載得到；遊戲載入沒有錯誤、兩個自製模組在真正的橋接裡載入成功。**新的地裂沒有在遊戲畫面上截到**（圖鑑預覽裡沒抓到那一幀），只看過離線畫的圖。

## 使用者看過 #18 之後的回饋與處理（2026-12-08，票 #19）

原話（附了砸地、雷鳴兩張圖）：「這種本身就有一個圓而不是一條線的，只要把圓的垂直軸稍微拉大就可以，不用真的改成平面圓（可以想像遊戲本身並不是垂直往下看，而是斜視角）」。

- **意思**：腳下本來就畫了一個圓環、只是太扁的特效，不用換、不用重畫，把那個圓環前後拉開一點就好。地上的圓不必畫成正圓（斜視角：前後比左右扁是對的）。
- **做法**：特效事實多一個欄位 `flat`＝特效庫把腳下圓環畫成的「前後 ÷ 左右」比例（抄自特效庫的程式：`impacts/ground-slam` 0.16、`lightning/thunderclap` 0.18）。`fx_facts.js` 的 `fxGround(name, opts)` 算出「貼地那一層」的厚度與上下倍率，目標比例 `GROUND_TILT = 0.3`（對照組：聖土庇護約 0.21、迴響法陣約 0.31）。播放器每次播都問一次，交給 `extra.scaleY`＋`extra.band`。
  - `pixelfx_scale.js` 的 `setPaintScale(k, ky, band)`：只有原點上下 `band` 像素以內用 `ky`，更高的部分只是跟著往上移、不拉長（所以煙柱、石頭、閃電不會變瘦高）。試過整個特效一起上下拉（現成的 `stretchY`）：煙柱會被拉高一倍，不用。
  - 試過 0.3 與 0.4 兩檔：0.4 貼地的塵土會被拉成一條一條、雷鳴的環上緣會被切平，所以用 0.3。
- **影響範圍**：所有用到這兩個特效的地方一起變（砸地 43 處、雷鳴 14 處）——快照差異＝63 筆配方項目＋16 個 `cast:`＋24 個 `enemy:`，都只多了 `scaleY`／`band`，基準已重寫。對照頁最下面那一區這兩張有「改之前／改之後」。
- **還沒處理的**：清單上其餘 10 個是真的沿一條線排開的（沒有圓環可以拉），照舊等使用者點名。之後看到「有圓環但太扁」的特效：在 `fx_facts.js` 登記 `flat` 就好，不用寫新模組。**#18 換掉的冰與地震是「一條線」那一類，沒有動。**
- 已知的小毛病：拉開之後很細的圓環邊線在左右兩端會變成虛線（一像素的線被拉開）；貼地的塵土跟著被拉高一點。

## 會出事的地方

- 特效庫模組的 import 在 node 裡可行（量測腳本做過），但 `fx_bridge.js` 要畫布；快照用假的橋接，不要載入真的。
- `fx_player.js` 的下限與夾值（選項下限 4、投射物下限 2、倍率 0.25–2.5）是現有畫面的一部分，#12 搬規則時要原樣保留，不然快照會變。
- `it.k ?? adj.k ?? 1`：倍率先看配方、再看特效的預設。`fit: "字串"` 的項目現在**不會**吃到 `FX_ADJUST` 的 `size`，但會吃到 `k`；改成統一寫法時每一筆都要對快照。
- `fit` 寫字串、而且字串跟 `FX_ADJUST[名稱].size` 不一樣、兩個選項又都存在的情況（故意挑另一個選項）：搬之前先列出來，一筆一筆決定。
- 換算用的是 `anchor()` 回傳的 `a.reach`（各種形狀怎麼變成一個數字在 `fx_player.js` 的 `anchor`）；扇形的張角現在只靠 `evOpts: ["halfArc"]` 傳給少數自製模組。
- `audio_events` 測試會檢查每個技能的聲音家族；`event_sites` 是自動產生的，這一輪不動事件所以不用重跑，但動了 `src/audio/fx_sounds.js` 的 import 路徑要確認它沒過期。
- 內容規約在載入時就跑（`createContent()`），事實 module 一壞整個遊戲與全部測試都起不來。

## 兩個俯視的自製特效改成橢圓（2026-12-08，使用者回饋）

使用者：「俯視版本也用成類似橢圓的，不要這麼正圓」。

- `custom/ice-spike-ring`（前後原本 0.92）與 `custom/quake-ring`（原本 0.9）的前後比例都改成 **0.6**。先試過 0.8（跟預警的橢圓一樣），跟原本幾乎看不出差別，所以用 0.6。
- 用到的記憶：寒潮俯衝、冰殼爆裂、寒冰衝刺（冰刺環）、碎骨衝撞（地裂）。判定仍是正圓，所以特效的前後比判定短一截，左右照舊貼齊。
- 只改這兩個模組的畫法：解析結果快照跟基準完全一樣；量測資料重跑；對照頁的 `ice_block`、`ice_dash`、`bone_crusher_final` 重截。
- 之後新做俯視的地面特效，前後比例照 0.6。

## #20 做完留下的東西（2026-12-08）

使用者看過對照頁最下面那一區（12 個「畫成一條水平線」的地面特效）之後：「也換成新版本」。剩下的 10 個全部改了，兩種改法：

| 特效（改之前） | 改法 | 用到的地方 |
|---|---|---|
| `impacts/heavy-landing` | 登記 `flat: 0.18`（往外滾的兩圈塵土前後拉開） | 16 處，全部一起變 |
| `shadow/shadow-tendrils` | 登記 `flat: 0.17`、`flatR: 47`（觸手冒出來的那一灘暗池拉開） | 6 處 |
| `ice/frost-nova` | 換成現成的 `custom/ice-spike-ring` | 冰川巨槌（半徑 35）、寒氣精華、寒霜震波（半徑 104） |
| `nature/quake` | 換成現成的 `custom/quake-ring` | 鑽地突襲（118）、榆槌（70）、裂冠（80）、裂冠地龍（100）、首領落地（90） |
| `explosions/dirt-explosion` | 新模組 `custom/dirt-burst` | 反重力、月狼飛撲 |
| `nature/earth-spike` | 新模組 `custom/earth-spike` | 碎骨衝撞（拖行）、鑽地突襲、小頭目血棘的主刺與小刺 |
| `nature/thorns` | 新模組 `custom/thorn-ring` | 荊棘精華（`fit: true`，跟著光環的半徑） |
| `ice/icicle-fall` | 新模組 `custom/icicle-drop` | 暴雪降臨、遊離晶簇、北境鐵誓、凜冬獵王 |
| `nature/poison-cloud` | 新模組 `custom/poison-fog` | 毒霧足跡、苔囊、`AREA_FX` 的毒 |
| `nature/toxic-puddle` | 新模組 `custom/toxic-pool` | 毒霧足跡的毒池、熔岩精華、囊砲重獸、熔岩池、預設的火區域 |

- **大小沒有重新對判定**：原本寫死多少像素就換成同樣的 `radius`（`reach: 70` → `radius: 70`）；沒寫的用新模組的預設值（跟原本特效的寬度一樣）；原本有 `fit` 的照舊。重新對判定是 #13、#14 的事。
- **六個新模組都是照特效庫同名的特效改寫**（各自的檔頭有寫）：往上的東西（石刺、冰錐、土柱、荊棘本身）照特效庫原樣畫；落在地上的東西（碎石、碎冰、土塊、塵土、池面、霧）攤在橢圓上（前後 ÷ 左右 0.6），後半先畫（`drawBack`）、前半後畫。`earth-spike`、`icicle-drop`、`dirt-burst` 的做法一樣：地上的粒子照舊跑特效庫側視的物理（x＝走多遠、y＝高度），每顆多帶一個方向，畫的時候才投到橢圓上——所以時間軸跟原本一模一樣（冰錐的落地時間 0.944 秒沒變，配方的 `skip`／`speed` 不用動）。
- 選項名稱與色盤都跟原本一樣（配方的 `pal` 照舊生效），多一個 `radius`（特效事實登記 `size: "radius"`；`earth-spike` 的石刺大小只看 `height`）。聲音家族都跟原本一樣。
- **特效事實多一個欄位 `flatR`**：腳下圓環的半徑（沒有大小選項、而且量到的寬度比圓環大很多時寫，用來算貼地那一層多厚）。
- **沒動的**：區段房門沿門線長的荊棘（`room_fx.js` 直接用 `nature/thorns`）——門本來就是一條線。已移除的記憶（萬年封凍、霜闊劍）的配方也一起換了名稱。
- **改掉的一個行為**：碎骨衝撞拖行時的石刺原本寫 `turn: true`（側視的石刺跟著衝刺方向轉）；新的石刺地面是橢圓，轉了會歪，所以拿掉，石刺一律直立。
- 土石爆炸先試過登記 `flat`：那一圈拉開了，但土塊與塵土還是落在一條線上，所以改成寫新模組。
- **驗證**：快照差異＝76 筆配方項目＋158 個 `cast:`＋100 個 `gem:`＋39 個 `enemy:`（每個記憶與精華的腳本都會閃避，閃避的塵土是 `impacts/heavy-landing`），逐一比過：變的都只是這 10 個特效的名稱、選項或 `scaleY`／`band`，播放次數一樣。基準已重寫。`npm test` 1355 過；模擬、基準、兩個特效庫沒動。
- **對照**：對照頁最下面那一區 12 個特效都有「改之前／改之後」（`flat_list.mjs` 的 `FLAT` 多了 `to`／`radius`）；「毒霧足跡」的毒池在上面那一區重截。瀏覽器看過對照頁；遊戲裡（圖鑑預覽）看過毒霧足跡的新毒池是橢圓的。**其他新模組只看過離線畫的圖，沒有在遊戲畫面上看過。**
- **已知的弱點**（模組作者回報的）：
  - 毒池：熔岩的用法只換了 `palette`，池面上還有預設的紫／青色油光（`sheen`）——原本的特效也是這樣，沒動；半徑 100 像素畫一幀約 13 毫秒（node 裡量的），毒霧足跡一次好幾灘要注意。
  - 毒霧：看得出橫向的分層（用側視的霧一排排疊出來的）；半徑 60 左右時左右邊緣比判定短一成。
  - 荊棘環：半徑 24 以下很擠，前排會蓋住角色的腳；冒出來那一下的閃光畫在角色上面。
  - 石刺、冰錐、土石爆炸：火花與部分碎塊不跟著 `radius` 縮，半徑很小時還是比判定大；半徑超過約 125 會畫出 `meta.size`（量測沒問題，遊戲裡的畫布夠不夠沒有驗證）。
  - 後半的碎塊走 `drawBack`：飛起來時會被站在那裡的角色擋住。

## #13 做完留下的東西（2026-12-08）

稽核 A2 剩下的 7 招（9 張對照）與 A4 的 6 個精華都修了；都保留原本的特效、只調大小（只有冰拳的拳衝多一條小配方）。

| 項目 | 判定（像素） | 改之前 | 改之後 |
|---|---|---|---|
| 煙霧瞬移 `skill.mist_veil` | 圓 56 | `shadow/dark-explosion` 原始大小 | `fit: true, k: 1.25` → 整體 ×0.67 |
| 換影 `skill.phase_shift` | 圓 72 | `scifi/emp-blast` 預設 radius 56 | radius 72 |
| 血色觸手 `skill.clutches_of_malice` | 圓 70 | 手與觸手原始大小（半寬約 50／47） | `fit: true, k: 0.9` → ×1.26／×1.34 |
| 反重力 `skill.anti_gravity`（區域） | 圓 67 | 符文圈原始大小（50） | 符文圈 ×1.34；上方的黑洞沒動（浮在空中、大小接近） |
| 反重力（落地） | 圓 67 | 土石爆炸固定大小 | `custom/dirt-burst` radius 67（#20 換的模組） |
| 星核爆發 `skill.nova_burst` | 圓 20–47 | 兩個特效原始大小 | ×0.43（最小蓄力）–×0.98（滿蓄） |
| 迴乙光 `skill.ether_loop` | 圓 40 | `explosions/plasma-explosion` 原始大小 | ×0.83 |
| 冰拳架式 `skill.ice_fist`（拳衝每打到一個敵人） | 圓 9 | 整套重拳（4 個特效）各播一次 | 一個 `impacts/blunt-hit` |
| 猩紅爆裂 `essence.crimson_bloom_core` | 圓 32（資料） | `shadow/dark-explosion` 原始大小 | 固定 `scale: 0.4` |
| 熱疫種子 `essence.fever_seed` | 圓 31–46 | `explosions/small-explosion` 原始大小 | ×0.65–×0.95 |
| 步步為雷 `essence.ember_step_mine` | 圓 45 | 同上，寫死 `size: 1.3` | ×0.93 |
| 暗爆精華 `essence.dusk_core` | 圓 32（資料） | `explosions/implosion` 原始大小 | 固定 `scale: 0.4` |
| 閃光精華 `essence.stillflash_seal` | 圓 66 | `holy/sunburst` 原始大小（47） | ×1.4 |
| 金光爆裂 `essence.sealed_arcanum` | 圓 72 | 同上 | ×1.53 |

- **新登記的原始半徑**：`explosions/small-explosion` 48、`explosions/plasma-explosion` 48、`arcane/mana-burst` 48、`shadow/grasping-hands` 50、`shadow/shadow-tendrils` 47。**爆炸類的是看圖量的「火球／光球本體」**：量測的 `box` 含飛出去的碎屑與煙，大一倍，直接拿來用會縮得太小。`arcane/mana-burst` 的 48 是照光球估的（假設）。
- **事件沒帶半徑的兩個精華**（猩紅爆裂、暗爆精華）：不能改模擬事件，所以配方寫固定的 `scale`（註解寫了怎麼算）。資料的半徑改了要跟著改；猩紅爆裂的半徑會隨暴擊率變大，取 1.3 倍的餘量。
- **冰拳的拳衝**：模擬的事件本來就標 `quiet: true`，但 `skill_fx.js` 選配方時沒看它。現在 `recipeFor` 多一條：命中事件標 quiet、而且記憶寫了 `strike.quiet`，就播那一條；沒寫的記憶照舊（所以其他記憶完全不變）。冰拳架式加了 `strike.quiet`。這一項沒有對應的 `cast:` 快照差異（施放腳本裡拳衝沒打到敵人），證據是對照頁的 `ice_fist_touch`（真的事件錄下來的：兩個敵人各一個鈍擊）。聲音家族 blade → blunt。
- 其餘都沒換特效名稱，聲音家族不變。
- **沒處理的**：`shadow/dark-explosion` 的中心在原點上方一截（煙霧瞬移、猩紅爆裂縮小後看得出爆炸浮在判定上方）。登記 `rise` 會動到所有用它的招（化身黑洞、冥衝…），留給使用者看對照頁決定。
- 快照差異＝16 筆配方項目（＋新的 `strike.quiet` 一筆）＋6 個 `cast:`＋5 個 `gem:`，都是這張票點名的；基準已重寫。`npm test` 1355 過；模擬與基準沒動。

### #20、#13 收尾時補查的（2026-12-08）

- **遊戲裡不會被 `meta.size` 切掉**：`fx_bridge.js` 把特效直接畫在整個場景大小的畫布上，不看模組的 `meta.size`，所以新模組半徑放大（冰刺環 104、地裂 118）不會被切。離線量測用的畫面是 640×640，也沒切到。
- **票 #13 留言要求「也看樣子是不是一條水平線」**：15 項都看過。用到 #20 那 10 個特效的（反重力、血色觸手）已經跟著改；其餘是爆炸、光芒、內爆這類本來就不是貼地一條線的。只有換影的 `scifi/emp-blast` 是側視的半球＋很扁的地面環：它的程式裡沒有單一的地面圓環比例可以登記 `flat`，沒動，留給使用者看對照頁決定。
- **`strike.quiet` 沒有專屬的測試**：`cast:` 快照的施放腳本裡拳衝沒打到敵人，走不到那一條；目前的證據是對照頁 `ice_fist_touch`（真的事件）與 `recipe:skill.ice_fist/strike.quiet` 那筆快照。#16 收尾時補一個小測試。
- **#20 換掉、但大小還是寫死的**（俯視之後地上的橢圓看起來像判定範圍，所以比以前顯眼；#16 的「大小接近判定」檢查要嘛改成 `fit: true`、要嘛列進豁免清單）：`AREA_FX` 的毒與苔囊的 `custom/poison-fog`（預設半徑 100 像素）、遊離晶簇／北境鐵誓／凜冬獵王／暴雪降臨的 `custom/icicle-drop`（64）、鑽地突襲與小頭目血棘的 `custom/earth-spike`（90／50）、榆槌／裂冠／裂冠地龍／首領落地／鑽地突襲的 `custom/quake-ring`（70–118）、寒氣精華／寒霜震波的 `custom/ice-spike-ring`（104）、熔岩精華與囊砲重獸的 `custom/toxic-pool`（42／30）。

## 毒霧足跡的足跡改用毒霧＋循環特效的畫面快取（2026-12-08，使用者回饋）

使用者看過 #20 之後說：「毒霧足跡留下的足跡也用 poison cloud」「目前用的那個（毒池）有嚴重的效能問題」。

- **配方**：`skill.corrosive_trail` 的 `zone` 從 `custom/toxic-pool` 換成 `custom/poison-fog`（`fit: true`、`once: 4`、`perSpot`、`layer: "back"`）。快照只動這個記憶的兩個鍵。
- **效能的原因**：毒池與毒霧是「沒有狀態、畫面只看時間與選項」的循環特效，每一格都要對橢圓裡每個像素算雜訊；足跡一次在地上放很多個，每個每幀都重算。
- **做法**：`src/render/fx_custom/_loop_cache.js`（共用、沒有 `meta`，不是特效）。把一格畫面錄成一卷帶子（`Tape`：記下對 Painter 的呼叫），同樣選項、同一格時間直接重播。
  - 時間切成每秒 10 格（半徑 > 64 的每秒 5 格），整個循環算過一次就不再算。
  - 播放器給每個特效的隨機 `seed` 收成 3 種樣子（不然每個都不一樣、快取沒用）；`light` 不進鍵。
  - 上限 1200 萬個數字（約 48 MB），超過丟最久沒用的。
  - 毒池只快取池面（`drawBack`），泡泡與蒸氣照舊每幀畫；毒霧前後兩層都快取。
- **量到的**（離線直接呼叫，每格毫秒，第一次算 → 快取後）：毒池半徑 38：2.63 → 0.19；半徑 100：7.51 → 0.86；毒霧半徑 38：1.20 → 0.22；半徑 100：3.92 → 1.47。
- **快取真的有用到**（圖鑑預覽、沒凍結、毒霧足跡連放）：`loopStats`（`_loop_cache.js` 匯出的計數）前 2 秒重播 428 次、重算 20 次，之後重算只慢慢增加（新的時間格），沒有一直重算。種子是整數（`fx_bridge.js`），選項建立後不變，兩個模組都不讀 `light`。
- **更正（票 #16 的程式審查）**：上面那次確認不夠——當時的鍵把橋接每幀寫進選項的螢幕位置 `x`、`y` 也算進去，圖鑑預覽鏡頭不動、足跡又在同一個位置附近，所以看起來有用；真的房間裡鏡頭一動就每格重算。鍵改成不算 `x`、`y`、`angle`、`light` 之後重驗（圖鑑預覽、毒霧足跡連放、把實際寫進快取的鍵攔下來看）：鍵裡只剩 `palette`、`spread`、`radius`、`seed`；兩種半徑 × 3 種花紋 × 40 格填滿之後，20 秒只多重算 9 次。還是沒有在真的戰鬥房間裡量幀率。
- **要請使用者看的**：畫面變成每秒 10 格（很大的 5 格）——熔岩地面等其他用毒池的地方也一樣；對照頁是靜止圖，看不出順不順。
- **還在用毒池的地方**：熔岩地面、熔岩精華、囊砲重獸、火焰區域的後援配方（都吃到同一個快取）。
- **沒做的**：沒有在真的戰鬥裡量幀率（只有離線計時＋圖鑑預覽看過、沒有錯誤）；`_loop_cache.js` 沒有自己的測試（收尾的票 #16 可以補：同一格重播的呼叫跟直接畫的一樣）。
- 之後有別的「沒有狀態的循環地面特效」變慢，照 `poison-fog.js` 的寫法包一層 `loopFrame` 就好。

## #14 做完留下的東西（2026-12-08）

稽核 A1（扇形）6 項與 A3（長方形）4 項。九項修了，一項寫明不修。

| 項目 | 判定（像素） | 改之前 | 改之後 | 聲音家族 |
|---|---|---|---|---|
| 冰霜扇擊 `skill.frost_fan` | 扇形 半徑 104、半角 40° | `ice/frost-breath` 固定大小、±31° | `custom/frost-cone` 半徑 104、半角 0.698 | ice → ice |
| 烈焰霰彈 `skill.ember_muzzle` | 近區 半徑 46、半角 30°；遠區 半徑 102、半角 30° | `fire/fire-breath` 固定大小、±14°；遠區沒有配方 | 遠區（`strike.secondary`）＝`custom/fire-cone` 半徑 102；近區（`strike`）＝同一個模組 `hot: true` 半徑 46 | fire → fire |
| 烈焰突斬 `skill.searing_charge` | 扇形 半徑 32、半角 90° | `melee/sword-slash` 側視、偏到一邊 | `custom/crescent-slash` 半徑 32、半角 π/2；火環照舊 | blade → blade |
| 光弧重錘 `skill.mercy_hammer`（被動第四下） | 扇形 半徑 93、半角 101° | `melee/spear-sweep` 側視、固定 | `custom/crescent-slash` 半徑 93、半角 1.771；羽毛照舊 | blade → blade |
| 鐵砧之心 `skill.steadfast_anvil` | 同上 | 沒有特效 | **不修**：使用者 2026-12-05 拿掉了這一下的盾牌（「1/4 盾特效移除」），配方照舊 `strike: []` | — |
| 火舌長鞭 `skill.flaming_whip` | 扇形 半徑 80、半角 60° | 一條鞭線＋鞭梢小火爆 | 多一道細的火色 `custom/crescent-slash`（半徑 76、寬 6） | blunt → blunt |
| 破牆重掌 `skill.wall_breaker` | 長方形 96×80 | 砸地固定 40、放在近端 | 砸地放正中間、`fit: true, k: 0.5`＝半徑 48 | blunt → blunt |
| 烈陽重錘 `skill.scorch_slam` | 長方形 64×30（最小蓄力）–146×54（滿蓄） | 落地塵土＋火環固定 40 | 多一道 `custom/cleave-crack`（長寬＝判定，火色）；火環 `fit: true, k: 0.2`（13–29） | slam → slam |
| 燃燒之拳 `skill.burning_fist`（被動） | 長方形 152×72 | 鈍擊、火苗、`melee/uppercut`，都固定 | uppercut 換成 `melee/thrust`（長 152）＋窄的 `custom/fire-cone`（長 152、半角 0.3） | blunt → blunt |
| 審判巨劍 `skill.justice_guillotine` | 圓 半徑 51 | `melee/heavy-cleave` 側視、往前偏 | `custom/cleave-crack` 從近緣砍到遠緣（`ahead: -3.2`、`k: 2`＝長 102、寬 30）；砸地照舊 | **blade → slam** |

- **扇形的張角跟著 `fit` 自動帶**（#12 留下來的那一半）：特效事實多一個欄位 `arc`（張角選項的名稱），`hitSize` 多回 `halfArc`（先看事件自己帶的，再看判定形狀——跟原本 `evOpts` 的順序一樣），`fxFit` 一起設。配方 `opts` 寫死的張角優先（巨顎吞噬、開卷斬、燃燒之拳的火）。登記的五個：`custom/crescent-slash`、`frost-cone`、`fire-cone`、`cone-wave`、`arc-sweep`。
  - 霜牙雙掃、雙衡劍、霜盾橫掃、狂亂失序、湮滅戰吼、沉默割喉配方裡的 `evOpts: ["halfArc"]` 拿掉了（快照跟基準完全一樣才拿的）。格擋類的 `custom/guard-arc` 照舊寫 `evOpts`（沒有登記 `arc`）；冰川巨槌的 `custom/arc-sweep` 當時漏了，程式審查點出來後在 #16 拿掉（快照一樣）。
  - 第一版只看判定形狀，快照抓到一筆（事件沒有形狀、自己帶 `halfArc` 時張角不見了），所以改成先看事件。
- **新模組 `src/render/fx_custom/fire-cone.js`**：兩個特效庫都沒有俯視、能照判定縮放的火焰錐（擴充版的 `ninjutsu/great-fireball`、`phoenix-flower`、`great-breakthrough` 都是側視、沒有大小選項）。照 `fire/fire-breath` 改寫（火團、火舌、煙、火星、餘燼都用 `fire/_lib` 的畫法），做法同 `frost-cone`。選項 `radius`、`halfArc`、`hot`（近距離白熱的一下、沒有煙）、`aim`。配方寫 `native: true`（用特效自己的火色）。
- **寫死在配方裡、資料改了要跟著改的兩個數字**（測試 `fx_facts.test.mjs` 會擋第一個）：審判巨劍的 `ahead: -3.2`＝`params.radius`；燃燒之拳火焰的 `halfArc: 0.3`≈ atan(寬 ÷ 2 ÷ 長)。
- **長方形用圓形特效時的 `k`**：`fit` 給長方形的是「長」，所以圓形的特效要自己乘（破牆重掌 0.5＝長的一半；烈陽重錘的火環 0.2≈寬的一半）。
- **沒用的**：`arc-sweep`、`cone-wave`、`claw-rake`（稽核 B2 的幾何光片）。燃燒之拳先試過 `custom/flame-trail`（寬度上限 30 像素、火苗稀疏，蓋不滿 72 寬的判定），換成窄的火焰錐。
- **驗證**：快照差異＝這 9 個記憶的配方項目＋9 個 `cast:` 鍵，基準已重寫；`tests/fx_facts.test.mjs` 多兩個測試（張角的規則；十項交給特效的半徑／張角／長／寬等於判定，蓄力的最小與滿蓄）；`npm test` 1357 過；模擬與基準沒動；量測資料多一行（`custom/fire-cone`）。
- **真的畫面**（圖鑑預覽，`?mute=1`）：烈焰霰彈的火焰錐、烈陽重錘滿蓄的地裂都看過，沒有錯誤。其餘只看過離線畫的對照圖。
- **要請使用者看的**：
  - 烈陽重錘、審判巨劍的 `cleave-crack` 砍下去那一瞬間是一大片白亮的楔形（跟屠場重斬一樣），滿蓄時會蓋住角色一下。
  - 審判巨劍的聲音從刀刃類變成重擊類（`skill_blade` → `skill_slam`）。
  - 烈焰突斬一次放會有三個命中事件，月牙斬疊三道（原本的刀光也是三道）。
  - 火舌長鞭多的那道細火光是稽核標「低優先」的項目，不喜歡可以拿掉。

## #15 做完留下的東西（2026-12-08）

範圍照使用者縮小後的：只換格擋。其餘五種手寫畫面（架式的腳下光、護盾圈、殘影、蓄力時武器上的光線、準星圈）沒動。

- **改之前其實有兩樣東西疊在一起**：`draw_world.js` 手寫的青銅弧線（貼著英雄、很細），加上配方播的 `custom/guard-arc`（扇形的遞色光片——使用者看到的那張圖主要是它）。兩樣都換掉。
- **改之後**：新模組 `src/render/fx_custom/guard-wall.js`——立在地上的弧形盾牆，圍在英雄前方，兩端就是擋得到／擋不到的分界；張角 ≥ 180° 圍成整圈（截刃步）。圖樣照特效庫 `impacts/shield-block` 改寫（玻璃質的底、菱形格紋、側面變亮、往上掃的光澤、貼地的亮線、牆頂飄起的光點）。地上的弧前後壓扁 0.6；在英雄後面的那一段較暗。
  - 兩個特效庫找過：`impacts/shield-block`（側視的半圓頂，只能左右鏡像）、`scifi/force-field` 與 `holy/divine-shield`（整圈的罩子，看不出只擋正面）、`impacts/parry`（一次性的刀劍相擊）、`ext/ninjutsu/earth-wall`／`water-wall`（側視的牆）——沒有能表示「正面幾度」的，所以照 shield-block 的格紋自己畫。
  - 三個記憶的配方換名稱：格擋飛刃 `skill.riposte`、震退屏障 `skill.repulsive_shield`、截刃步 `skill.parry_guard`。半徑、張角、跟著英雄、格擋結束就收（`hold: "action"`）都照舊；聲音家族 holy → holy。配方照舊放 `layer: "back"`（整道牆畫在英雄下面：後段在英雄身後，前段在腳下方，不會蓋住英雄）。
  - `draw_world.js` 的手寫弧線刪掉。**沒有動模擬**（`src/sim` 裡三處註解還寫著 guard-arc，這一輪不碰模擬檔，留著）。
- **`custom/guard-arc` 的檔案與事實登記還留著**，沒有配方在用。使用者看過盾牆說可以之後再刪（#16 或之後）；不喜歡盾牆的話改回去只要把三筆配方的名稱換回來。
- **多人**：機制沒變（事件 → 配方，`hold: "action"` 看那位英雄的動作）。`tests/buff_fx.test.mjs` 多一個測試：兩位英雄同時格擋各有一份、方向與張角是各自的、隊友格擋結束只收隊友的、自己換動作就收。**客端沒有另外在瀏覽器驗證**（客端原本就靠同一筆配方畫格擋範圍；少掉的只有手寫的弧線）。
- **「格擋中再放不疊加」沒有測**：`hold: "action"` 的項目不是「每位英雄一份」的那一類（`isHeroHeld` 不含它），連播兩次會有兩份。模擬裡格擋中不能再放同一招（冷卻、再按＝收盾），所以實際上不會發生；這是原本就有的行為，沒改。
- 快照差異＝三個記憶的三筆配方項目＋三個 `cast:` 鍵，基準已重寫。對照頁 `hand_guard_arc` 有「改之後」（圖鑑預覽的遊戲畫面，內建預覽分頁截圖、裁成 300×220）。`npm test` 1358 過；模擬與基準沒動。
- **內建預覽分頁的截圖其實會存成檔**（工具結果裡的 `[Image: source: …]` 路徑），用 `sips -s format png -c 220 300 --cropOffset <上> <左> <來源> --out <目的>` 裁就好，不必另外開 Playwright（#10 的筆記寫不會存檔，是舊的）。

## #16 做完留下的東西（2026-12-08）

**票還開著**：驗收條件有一條「專案擁有者看過對照頁並回覆」。他點名不喜歡的項目在這張票裡調，調完更新對照頁；他說可以之後關 #16 與規格 #9。

### 四項自動檢查（都看過紅燈）

| 檢查 | 在哪 | 紅燈怎麼看的 |
|---|---|---|
| 配方寫特效庫的選項名稱／原始像素半徑／舊寫法 → 失敗 | 內容規約 `fitRuleProblem`（載入時）＋`tests/fx_facts.test.mjs`（#12 做的） | #12 時看過 |
| 特效大小接近判定（真的模擬事件） | `tests/fx_size.test.mjs`＋量法 `tests/fx_size.mjs` | 把冰霜扇擊改成寫死 `radius: 30` → 列出 `skill.frost_fan|strike|arc：0.29`；還原 |
| 豁免清單（帶比例與原因）、過期的項目要刪 | `tests/fx_size_exempt.json`（28 筆）＋同一個測試 | 往清單加一筆已經對上的 → 「從清單刪掉」；還原 |
| 畫面程式裡手寫技能畫面 → 失敗 | `tests/fx_round2.test.mjs`（掃 `src/render/` 最上層，允許清單 9 項附原因） | 在 `overlay.js` 加一行 `if (hero.guard)` → 列出那一行；還原 |

- **大小的量法**：每個記憶放一次（蓄力類多一輪「馬上放開」），每個精華插在秘法匕首上打一段。帶判定形狀的事件（`skill.fx` 的 `shape`、`essence.proc` 的 `r`）播出來的特效裡**最大的那一個**的代表大小 ÷ 判定。代表大小＝大小選項的值（沒設用預設值）；沒有選項＝原始半徑（`raw`，沒有就用量到的半寬）× 整體倍率。容許：圓、扇形 0.6–1.6；長方形 0.4–1.6（圓形特效放在長方形上，半徑≈長的一半）。量到 104 個階段，超出範圍 28 筆（全部進豁免清單）。約 1.6 秒。
  - 28 筆大多是「判定很小（單一目標）、播一般大小的命中特效」與「沒有大小設定」。審判巨劍那一筆不是沒對上（刀痕的長＝直徑），原因欄有寫。
  - **筆記原本預估會掃到幾百筆（154 筆寫死像素、630 筆沒設定），實際只有 28 筆**：那些數字算的是配方項目，大部分是小的點綴（火花、命中閃光），而檢查只看每個階段最大的那一個，而且只看帶判定形狀的事件。
  - **沒涵蓋**：敵人與首領的招式（`AREA_FX`／`ENEMY_FX`）、要特定條件才觸發的精華、事件沒帶形狀的階段、#20 換掉但大小還寫死的敵方地面特效（上面「#20、#13 收尾時補查的」列的那些）。這些還是要用眼睛看。
  - 精華的 `essence.proc` 事件沒帶精華 id：量的時候一次只插一個精華，所以那一輪的 proc 都算它的。
- **手寫技能畫面的掃法**：找「畫面程式直接讀技能／戰鬥狀態」的寫法（`.def.behavior ===`、`.guard`、`.shields`、`skills.x.state`、寫死的 `"skill.xxx"`、`glow = a.kind ===`、殘影、準星圈）。不掃播放器與事件對應（`fx_player.js`、`skill_fx.js`、`event_fx.js`：讀狀態是它們的工作）、`enemy_anim.js`、子資料夾（角色造型、特效模組、區域包）。武器的姿勢（`drawSword` 照動作擺）不算技能畫面。允許清單＝使用者保留的五種＋突刺時武器發亮＋幻膚護盾條兩處＋先鋒權的斷環。
- **補的測試**（同一個檔）：安靜命中（`strike.quiet`：冰拳架式只播一個小的；沒寫的記憶 quiet 與不 quiet 播的一樣）；畫面快取（帶子重播＝直接畫；同一格只算一次、亮度不進鍵、種子收成 3 種、換格／換選項才重算）。

### 指南

- `docs/CONTENT_RULES.md` 新一節「特效大小跟著判定、新特效在哪裡登記」（寫法＋三個範例、特效事實、新增自製模組的步驟、地上的特效要看得出前後、自動檢查、前後對照怎麼做）。
- `docs/BATCH_GUIDE.md`、`docs/ZONE_PACK_GUIDE.md` 各加一條指過去；`docs/FX_PIPELINE.md` 加自動檢查的說明。

### 程式審查

整輪（`4981d31..HEAD`）交給一個獨立的子任務唯讀審查。換算（`hitSize`／`fxFit`／`fxGround`）與自製模組（半徑上下限、迴圈有界、實例之間不共用狀態）沒找到問題；點出來的都處理了：

| 審查點出的 | 處理 |
|---|---|
| **畫面快取在真的遊戲裡每一格都重算**（嚴重）：鍵是整份選項，可是橋接每幀把螢幕位置寫進 `options.x／y`（`fx_bridge.js`），鏡頭一動、或兩個池子在不同位置，鍵就不一樣。之前在圖鑑預覽驗的，那裡鏡頭不動，所以看起來有用 | `_loop_cache.js` 的鍵不算 `x`、`y`、`angle`、`light`（`NOT_PICTURE`）；`fx_round2.test.mjs` 多一條「螢幕位置與方向不算進鍵」 |
| 毒池的漣漪照原本的 seed 算岸線，池面卻是照收成 3 種之一的 seed 畫的，漣漪會超出或碰不到畫出來的岸邊 | `_loop_cache.js` 匯出 `loopSeed`，`toxic-pool.js` 的岸線用它 |
| 冰川巨槌的 `custom/arc-sweep` 還留著多餘的 `evOpts: ["halfArc"]`（#14 漏的） | 拿掉；快照跟基準完全一樣 |
| 「事件的張角先於形狀」的測試沒有兩邊都有的例子（順序寫反也會過） | `fx_facts.test.mjs` 補一個兩邊都有、數值不同的例子 |
| 對照頁：五張「順便確認沒變」的卡（霜盾橫掃 ×2、冰川巨槌、割喉暗刃、湮滅戰吼）寫「還沒改」 | 補畫「改之後」（跟改之前一樣，本來就該一樣） |
| 過期的字：配方註解的「FX_ADJUST float」、`FX_PIPELINE.md` 的「播放器 fitWidth」 | 改成現在的說法 |

還留著、沒有壞的：`sustain` 的配方如果用的是「整個放大」的特效，後續事件不會更新倍率；現在三個 `sustain`（`divine-shield`、兩個 `energy-beam`）都有大小選項，所以沒事。之後有人把 `sustain` 用在只能整個放大的特效上要補。

### 對照頁

`npm start` 後開 `/demos/fx_compare/`。照票分組：#12（14 張）、#13（15 張）、#14（11 張）、手寫畫面（6 張「改之前」，只有格擋有「改之後」）、備用（已修的舊項目）、最下面「畫成一條水平線的地面特效」12 個。每格有名稱、id、判定大小、哪裡不對、改了什麼、交給特效庫的東西、聲音家族有沒有變。
