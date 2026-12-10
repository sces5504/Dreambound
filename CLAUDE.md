# Dreambound（幻夢深境；舊名「夢縛」）— 專案守則與導覽（每次新對話自動載入）

## 這個專案在做什麼

單人桌機瀏覽器的**俯視角動作 Roguelite**（純 JavaScript，無建置步驟，`npm start` 開本機伺服器）。
玩家選角色與起始技能 → 在「暮穗林」分岔地圖選路 → 戰鬥房分波清怪 → 祭壇掉落「記憶（技能）」與「精華」→ 首領「裂冠」→ 結算，可存檔續玩。
畫面以 Dimraeth 為美術參考（暗色森林、暖色光、強光效與打擊感），全部素材程式繪製、名稱原創。

**規格來源（遊戲內容一律照這裡，盡量 1:1）**：`/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/game_spec_pack/`
- 開工頁：`CLAUDE_QUICKSTART.md`；本專案整理好的規格摘要在 **`docs/spec/`**（HEROES、ENEMIES、SKILL_SYSTEM、SKILLS_ESSENCES），先看這些，不夠再回規格包查。

## 新對話／壓縮後的接手順序（必做）

0. **畫面改成 HD-2D 的工作先看 `docs/HD2D.md`**（分支 `hd2d`；使用者的決定、盤點到的事實、進度）；**架構整理（重構、把共用做法收成一套）的工作先看 `docs/ARCH_REVIEW_2026-12-08.md`**，再看進行中那一輪的施工筆記 `docs/arch/`（第 1–3 輪已在 1.10 合併進 main；第 4、5 輪等 HD-2D 合併後再開新分支）；**外觀翻新（角色／敵人／首領的造型與動作）的工作先看 `docs/VISUAL_STYLE.md`**；**多人合作的工作先看 `docs/MULTIPLAYER_STATUS.md`**（現況總覽：做到哪、怎麼運作、不能破壞的東西、踩過的坑、進行中的項目）。
1. **`docs/PROGRESS.md`** 最上面的「目前狀態」與「接手清單」——現在做到哪、哪些寫了還沒接通、下一步。
2. **`docs/PLAN.md`** 第二版的階段表與待辦（使用者回饋、優先順序）；「先記著、等使用者決定的」那一節是使用者說先不做的事（自動迭代不要取用）。
3. 需要數值或行為時看 `docs/spec/*.md`；需要架構時看 `docs/ARCHITECTURE.md`；驗收看 `docs/ACCEPTANCE.md`。
4. 動手前 `npm test` 看目前狀態。

## 使用者交代的規則（必守）

1. **Keep this app organized so a beginner can read it. Before writing anything new, check if it already exists.**
   - 新增函式／檔案前先 `grep` 專案（`src/`、`tests/`、`docs/`）；有就擴充，不要重寫一份。
   - 一個檔案只做一件事，檔頭 2–5 行註解說明「負責什麼、誰呼叫它」。命名直白；資料放 `src/content/`、邏輯放 `src/sim/`、畫面放 `src/render/`。
2. **避免 context compact 流失資訊：每做完一個階段就記錄進度。** 每階段結束更新 `docs/PROGRESS.md`（做了什麼、接手清單、決策、下一步）；計劃在 `docs/PLAN.md`，可隨製作與使用者指示調整（寫明日期與原因）。
3. **以規格為準**：敵人、角色、技能／精華的設計與數值照規格包；規格沒寫的才自行決定，並在 docs 或程式註解標「假設」。玩家可見名稱用規格包的原創名稱——**記憶與精華例外**：2026-12-04 使用者要求全面改成直白的名字（對照 docs/RENAMES_2026-12-04.md；精華叫「xx精華／xx石」，名字跟效果對應）。
4. **內容規約**：新增記憶／精華照 docs/CONTENT_RULES.md（傷害係數放 params.dmg、命中用 strike／skillProjectile 自動有特效、說明用數值佔位）；傷害公式只看 docs/DAMAGE_RULES.md。
5. **技能系統**：Q/W/E/R 四個可替換技能槽，每槽下方 3 個精華插槽（屬於槽）；見 `docs/spec/SKILL_SYSTEM.md`。
6. **普攻與招式不影響移動**（使用者指示優先於規格的攻擊減速）。
7. **自動迭代**：做完一個階段而使用者沒回覆時，從 `docs/PLAN.md` 待辦取最上面一項繼續做，不要只回報狀態。
8. **每次新對話要能知道專案在幹嘛、每個東西的位置**：維持本檔的檔案地圖正確（新增／搬移檔案時同步更新）。

## 檔案地圖

```
index.html                 進入點（載入 src/main.js）
GLOSSARY.md                專案用語（事件、事件目錄、預設查表、純轉發分支、刻意安靜、快照…；架構整理第 3 輪起，用到才加）
package.json               npm start / npm test / npm run goldens
demos/visual_styles/       新風格（樣板 A）的預覽頁與檢查工具（npm start 後開 /demos/visual_styles/）：demo.js 上半的舞台（八位角色＋棘足、裂冠）、roster.js 下半「全部敵人與首領」60 張自動輪播的小卡、sheet.mjs 檢查工具（放大圖、邊緣檢查）、real_poses.mjs（用圖鑑預覽世界真的跑每個單位、每一刻的姿勢都畫）；做法紀錄 docs/VISUAL_STYLE.md
demos/hd2d/                HD-2D 試作頁（npm start 後開 /demos/hd2d/；丟棄式，正式版重寫）：proto.js 主程式（真的模擬＋借用舊畫面的精靈與特效畫法做成立牌、三種俯角、量測）、scene.js 場景（從可走範圍長地形、立牌樹、碰撞網格岩石、光）、post.js 後製（景深、泛光）、scenes/ 轉出來的岩石網格；tools/hd2d/export_room_scene.mjs＝把規格包一間房的碰撞網格轉成試作用的場景資料；tools/hd2d/fx_snapshot_place_diff.mjs＝證明特效解析快照只多了擺法一欄（#34）；tools/hd2d/scene_placements.mjs（＋scene_placements_core.mjs 純函式）＝規格包任何一區的碰撞物件 → 場景的擺放資料（--write <區> → src/content/scene_placements/；不加參數＝8 區的分類統計寫到 sod_hd2d_notes/；#39）；tools/hd2d/surface_classes.mjs＝補充包 V2 的逐邊表面分類 → src/content/scene_surfaces/<區>.js（--write <區>；不加＝印統計；#63）、surface_overrides.mjs＝手動改某段邊的分類（房號＋邊 id）；tools/hd2d/zone_scene_bench.mjs＝node 量一區每間房建景物多久（#39）；tools/hd2d/import_visual_pack.mjs＝全房間視覺包 → src/content/scene_visual/（--write；第六輪）；tools/hd2d/measured_drops.mjs＝一間量測房間的俯視圖（放了的、沒放的與原因、視覺包範圍）；tools/hd2d/room_checklist.mjs＝249 間的檢查表 → docs/hd2d/v6_room_checklist.csv；tools/hd2d/scenery_fingerprint.mjs＝每間房景物（地形陣列、立牌、構件、貼圖集像素）＋舊畫面一幀的雜湊（純重構前後比對；ALL_ROOMS=1 含手做房間；R9）；tools/hd2d/fx_paint_bench.mjs＝node 量特效頁（量測頁三個場景，指名 stress 量壓力場景：每幀畫進特效頁幾毫秒、每個特效名稱各花多久、循環快取命中；S13；--nohold＝一次性特效每幀都畫，#53）；紀錄 docs/HD2D.md「試作」
demos/hd2d_fx/              HD-2D 全部技能的對照頁（npm start 後開 /demos/hd2d_fx/?mute=1；#<id> 跳到那一項）：page.js＝一個真的新畫面輪流放每個記憶與精華（施放場同特效解析快照）、擺法標籤（貼地／立起來／混合型／拆兩層）、判定框線、掃描全部、window.__fx.show(id, tick)；做法 docs/hd2d/S12_FX_COMPARE.md
demos/hd2d_despair/        絕望首領環形預警的對照頁（npm start 後開 /demos/hd2d_despair/?mute=1；票 #54、#57）：scene.js 真的模擬（寂鐘原首領房、直接放環弧踐踏、固定圖案）、data.js 扇環預警的擺法照抄（現在的＋#57 之前壓扁的）＋真正判定的外框與半徑（tests/hd2d_despair_page.test.mjs）、page.js 新畫面＋框線、差異格點、「看改之前的預警」開關；紀錄 docs/hd2d/F4_DESPAIR_PAGE.md、docs/hd2d/F6_DESPAIR_STOMP.md
demos/hd2d_zones/          各區 HD-2D 場景的對照頁（npm start 後開 /demos/hd2d_zones/?mute=1）：左舊畫面、右新畫面（frame.html＋frame.js 一個畫面，建房間用 demos/perf/scenes.js 的 buildWorld）、同一間房同一個點、點地板兩邊一起搬、打一場；rooms.js 有場景的區（從 ZONE_SCENES 讀）與房間、說明＝場景主題的 about（rooms.js aboutOf；#62）、gallery.js 截圖集（每張圖的拍攝版本、要不要重拍）、build_note.js 截圖的拍攝版本 vs 現在、capture.js 重截圖片 → docs/img/hd2d/zones_compare/（伺服器 node tools/serve.mjs --save；步驟 demos/hd2d_zones/README.md）；測試 tests/hd2d_zones_page.test.mjs
demos/perf/                幀時間量測頁（npm start 後開 /demos/perf/；?view=hd2d 量 HD-2D 新畫面）：scenes.js 三個固定場景（固定種子＋自動駕駛；HD-2D 試作與場景描述快照共用）＋壓力場景 STRESS（&scene=stress：40 隻敵人＋四個技能連發同時；不在過關標準裡）、bench.js 量畫一幀、模擬一步、進房建畫面各花幾毫秒（?view=hd2d 多拆解：貼圖／立牌／場景／其他＋貼圖上傳次數；&res=full＝裝置全解析度、&res=1240＝指定內部解析度的寬；&zone=區&room=房＝只量那一間，加 &look=1 只畫不量，#39）；HD-2D 每階段跟 1.10 的基準對照（docs/HD2D.md「效能基準」）
tools/serve.mjs            本機靜態伺服器（埠被占用會自動換）；serve_save.mjs＝開發用的截圖存檔（--save 才開，POST /__save/<檔名>）；--save＝開發用存檔 POST /__save/<檔名>（只寫進 docs/img/hd2d/zones_compare/，區域場景對照頁的截圖）；GET /__build＝現在的 commit＋畫面程式的指紋（截圖記拍攝版本，#62）
tools/render_stamp.mjs     畫面程式的指紋（src/render、景物擺放資料、房間佈局、three.js 每個檔的路徑＋內容雜湊；serve.mjs 的 GET /__build 用；#62）
tools/audio/               音效／音樂製作（2026-12-03 起，ElevenLabs）：prompts.mjs 每個音檔的提示詞與用途、generate.mjs 呼叫 ElevenLabs 生成候選（原始檔在 assets/audio/_raw/，不進 git；金鑰在 ~/.config/elevenlabs/api_key）、process.mjs 切靜音／音量對齊／無縫循環 → assets/audio/takes/（不進 git）、elevenlabs.mjs API 包裝、promote.mjs 把選好的候選放進遊戲（sounds.json／music.json、README 音效表；--marks＝試聽頁匯出的選擇）、event_sites.mjs 事件（以事件目錄為準，含算出來的名稱）與介面音的發出位置 → src/audio/event_sites.js＋docs/AUDIO.md
demos/audio_preview/       音效／音樂試聽頁（npm start 後開 /demos/audio_preview/）：聽每個候選、標記用哪個／重做、匯出給 Claude；「事件對照」分頁列出每個事件播什麼、在哪裡觸發
tools/fx_compare/           特效「改之前／改之後」對照的工具（架構整理第 2 輪，docs/arch/R2_FX_FACTS.md）：recorder.mjs 假的特效橋接＋真的播放器（記下交給特效庫的東西）、items.mjs 對照頁的項目清單（everyItem＝全部記憶與精華照圖鑑分組，HD-2D 對照頁用，瀏覽器也能載入）、capture.mjs 照清單錄下來畫成圖（node tools/fx_compare/capture.mjs before｜after）、flat_list.mjs「畫成一條水平線的地面特效」12 個的改之前／改之後（→ flat.json）、render.mjs 離線畫特效＋判定框線＋寫 PNG
demos/fx_compare/           特效前後對照頁（npm start 後開 /demos/fx_compare/）：index.html＋compare.js 排版，before.json／after.json 與 docs/img/fx_compare/ 的圖由 capture.mjs 產生
tools/event_scan.mjs        掃原始碼找發出事件的位置（字面名稱＋檔案:行、名稱是算出來的位置、資料裡寫的 event:）、每個發出位置寫的欄位（scanEmitFields）、消費者提到的事件名稱（scanConsumerRefs）；事件盤點、事件目錄與消費者的測試、事件發出位置的工具共用
tools/event_inventory.mjs   事件的盤點（架構整理第 3 輪，docs/arch/R3_EVENT_CATALOG.md）：不加參數＝掃原始碼印出發出位置、名稱、算出來的名稱與來源、音效表與畫面事件特效對不上的地方、純轉發的分支、字面寫出的欄位；--observe＝跑整套測試觀察真的發出的事件（次數、欄位一定有／有時有、單人／多人、沒發出過的名稱）→ docs/arch/R3_EVENT_INVENTORY.md（自動產生）；--write-samples＝重寫事件輸出快照的樣本
tools/fx_measure.mjs        量每個特效的原始大小（特效庫＋擴充特效庫＋自製模組全部離線播一次；listFx＝磁碟上有哪些特效）→ src/content/fx_measured.js；新增自製模組或更新特效庫後重跑（--check 只比對）
tools/required_content_worklist.mjs  必做記憶／精粹對照工作表（規格 ID → 本作定義、處理器、規格文件）→ docs/required_content_worklist.json
tools/stars_coverage.mjs    305 顆星座的覆蓋盤點表（補充規格包 ↔ 本作 id、稽核、狀態、指名的測試）→ docs/batches/stars_coverage.md；稽核報告在 docs/batches/star_audit/
tools/freeze_sp_baseline.mjs 凍結單人逐 tick 基準（tests/baseline/；已凍結的不覆蓋；多人工作期間不要 --force）
tools/balance.mjs          平衡模擬：node tools/balance.mjs 6 easy,normal（不同技巧的機器人勝率）
tools/import_spec_rooms.mjs 原版房間轉換器（規格包導航網格＋場景錨點 → src/content/room_layouts/；--extra 只產生首領前廳＋教學房 extra.js；docs/ROOM_LAYOUTS.md）
src/main.js                瀏覽器入口：遊戲迴圈、控制器 actions、網址參數（?replay= ?assets= ?demo=1 ?mute=1 ?view=hd2d＝HD-2D 新畫面；多人開發入口 ?mp=host｜join&room=代號，見 src/net/mp_boot.js）、除錯 window.__db
src/content/               ── 遊戲資料（穩定 ID）──
  heroes.js                角色（基礎屬性、起始配裝候選 slots）
  skills.js                技能：女武神專屬＋常見技能（任何槽可裝）
  skills_flinttrail.js / skills_rimeforge.js / skills_rivetshade.js  三位規格角色的技能資料
  skill_fx_recipes.js      每個技能／精華的 pixelfx 特效配方（依名稱與說明挑選，可混合；規則見 docs/CONTENT_RULES.md）
  scene_placements/        HD-2D 景物的擺放資料（自動產生，tools/hd2d/scene_placements.mjs；一區一個檔：每間房的物件種類、佔地、朝向、高度；inkcourt.js #39、darkcave.js #40、frostflint.js #42、kilnridge.js #41、windmast.js #43、hushbell.js #44、pivotlight.js #45；docs/hd2d/D1_ZONE_RECIPE.md）
  scene_visual/            HD-2D 第六輪的視覺資料（自動產生，tools/hd2d/import_visual_pack.mjs；一間房一個 <房>.json.gz＋_index.json：高度場、繪製實例、地標、邊的導航高度；不要手改；docs/hd2d/V1_MEASURED.md）
  scene_surfaces/          HD-2D 逐邊表面分類（自動產生，tools/hd2d/surface_classes.mjs；只給畫面、不要手改；duskhusk、inkcourt #63，darkcave #40、frostflint #42、kilnridge #41、windmast #43、hushbell #44、pivotlight #45 重做；docs/hd2d/R2_SURFACE_CLASSES.md）
  fx_placement.js          特效的擺法（HD-2D 新畫面：貼地 ground／立起來 stand；混合型 FX_MIXED＝要拆兩層、先用一種；拆成兩層 FX_SPLIT：band＝特效庫的照地上那一層的厚度畫兩次、part＝自製模組自己分開畫；新畫面整張的擺法覆寫 FX_PAINT_PLACE（雷鳴整張立起來），docs/hd2d/S12_FX_COMPARE.md）；從 fx_facts.js 拿（fxPlace、placeOf、fxMixed、fxSplit）
  fx_facts.js              特效事實：每個特效「自己的事」只寫在這裡（照判定縮放的選項與倍率、原始半徑、方向偏移、手的位置、亮度上限、聲音家族、會不會畫身體、能不能當技能特效、不經配方直接用的）、名稱 → 檔案的對應（fxFile：原本的特效庫／擴充版 ext/／自製 custom/），以及「判定形狀 → 特效大小」唯一的一份換算（hitSize、fxFit；配方只寫 fit: true）；播放器、音效、內容規約都讀它（docs/FX_PIPELINE.md「特效事實」）；fx_files.js＝特效名稱 → 模組檔案的唯一對應（原本的特效庫／擴充版 ext/／自製 custom/；fx_facts.js 轉手 export）；fx_measured.js＝量測工具產生的資料（有哪些特效、大小選項預設值、實際畫到的範圍；不要手改）
  buff_fx.js               持續型增益「身上特效」的配方零件（orbitAura、riseAura、ringAura、glintAura、heldFx；hold 看模擬狀態 onState／onBuff／ON_OVERRIDE；規則見 docs/CONTENT_RULES.md）
  fx_recipes.js            其他所有戰鬥特效的配方：事件 EVENT_FX、英雄普攻 HERO_FX、投射物 PROJECTILE_FX、敵方範圍 AREA_FX、區域 ZONE_FX、個別敵人 ENEMY_FX、幻膚 MIRAGE_FX（docs/FX_PIPELINE.md）
  content_tags.js          描述標籤（由資料推導：終極、元素、攻擊效果、硬控…）
  content_rules.js         內容規約檢查（載入時：icon、fx、說明佔位、params.dmg），見 docs/CONTENT_RULES.md
  essences.js              精華（插在技能槽下）
  stars.js                 星座（局外成長）通用星＋HERO_STAR_SLOTS（每位角色 D/L/I/F 上限）；其餘 271 顆在 batches/stars_more*.js（共 305，角色專屬、F 彈性星需裝備對應技能）
  room_mods.js             房間修飾器（規格紀錄＋數值；NODE_MULTIPLIER 難度倍率）
  room_stones.js           每房預設礦石（夢塵石、金礦石）的區域規則與數值（規格 PropSpawnRule）
  hunted.js                被獵人佔領的房間數值（RoomMod_Hunted 公式、Se_HunterBuff、迎接波面積曲線、商人背包）與修飾器 id
  removed.js               使用者從遊戲中刪除的記憶／精華（index.js 組內容時濾掉、讀檔時移除）
  unavailable.js           使用者設為「拿不到、選不到」的內容（不刪除；index.js 標 excludeFromPool＋unavailable，角色選單隱藏）
  mirage_skins.js          幻膚（kind "mirage"：六種怪物詞綴的數值、整局機率表、區域池規則、迷惘／封語／庇護數值）
  miniboss_effects.js      小頭目的五種隨機特技（血棘、冰環、法球、旋箭、不穩爆裂）的數值與文字（規格 MiniBossEffect；docs/ENEMY_MOVES_AUDIT.md）
  limbo.js                 靈薄獄（深度 1–6）的數值（GameMod_Limbo 預製值；docs/spec/LIMBO.md）
  batches/curses.js        詛咒 22 種＋惶惶（數值、強度、權重、名稱說明）；batches/lucid_dreams.js 清醒夢 15 種（善／惡／混沌、數值、苦難之種 MARSH、文字）
  enemies.js               森林敵人與首領（規格數值）、小頭目規則
  enemies_ink.js           靛痕庭（第二區）5 敵人＋2 首領（docs/spec/INK_ZONE.md）
  batches/                 規格內容補齊批次（記憶、精華、角色、星座、房間修飾器；規則 docs/BATCH_GUIDE.md，index.js 自動合併）
                           zone_*.js＝區域包（礦潮穴、熔脊、霜燧峰、風桅群島、寂鐘原、特殊首領／樞光庭：敵人、首領、房間、區域、素材綁定；規則 docs/ZONE_PACK_GUIDE.md）
  rooms.js / zones.js      手做矩形房間（舊存檔、圖鑑預覽用）、區域（規格世界參數、房間池 roomPools＝原版房間、刷怪池）
  room_layouts/            原版房間佈局（自動產生：可走格、出生點、區段、房門、出口、傳送；index.js 合併；7 區＋樞光庭 pivotlight.js：首領房含平移過來的終局區；extra.js＝首領前廳 room.<房號>a 與教學房 room.0147，--extra 產生）；batches/spec_rooms.js 由它建 room.spec_<房號> 與各區房間池
  locale.js                所有玩家可見文字（zh-TW；玩家看得到的字不要寫「規格／本作／假設」）；skill_briefs.js＝角色專屬記憶的精簡說明（<id>.brief，大廳平常顯示、按住 Ctrl 看完整數值）；enemy_codex_text.js＝圖鑑的敵人說明與招式名（<敵人 id>.desc、<敵人 id>.move.<招式>）
  behaviors.js             行為登錄表（每個 behavior 的參數驗證）
  registry.js / index.js   載入檢查（缺引用即報錯）／組裝預設內容
  assets.js / assets_alt.js 素材清單（contentId+event → 繪製器／特效）
src/sim/                   ── 權威模擬（60Hz、種子 RNG、可重播；禁止 Math.random/時鐘）──
  world.js                 房間 world：建立、stepWorld、事件 emit（setEmitWatcher＝測試用的掛點，平常是 null）、碰撞、schedule 計時器、hitstop
  event_catalog.js         事件目錄（架構整理第 3 輪）：模擬發出的每個事件的名稱、誰發出（房間模擬／一局流程）、什麼時候發出、欄位（must／may；共通欄位 COMMON_FIELDS）；名稱是算出來的位置 COMPUTED、資料裡寫的名稱 DATA_EVENTS；checkEvent（tests/run_all.mjs 掛到 emit 上，整套測試期間每個事件的名稱與欄位都要對得上這裡）。新增事件先在這裡登記
  hero.js                  英雄建立（槽 basic/movement/identity/q/w/e/r）、輸入處理、rebuildHero
  coop_scaling.js          多人的人數難度係數 F 與各倍率（怪物生命／威力、波數、人口、刷怪間隔、經驗；單人 F＝0）
  knockout.js              多人的倒地與復活（倒地、全員倒地＝失敗、首領後 40% 救起、遺魂、建房時還原倒地）
  heroes.js                多英雄的共用函式（多人的基礎）：world.heroes、焦點英雄 world.hero 的規則、敵人目標 targetHero、敵人範圍攻擊自己判定命中時要檢查的英雄 hitHeroes、多人時事件要標是第幾位 seatTag、命中／擊殺算誰的 creditedHero、pushFocus／popFocus／withHero／withEnemy；matesOf＝「給友方」的效果找隊友（在場、沒倒地、可限範圍；單人＝空）、playersOf／standingOf＝首領公式裡的玩家數／還站著的人數（單人＝1）、敵人被嘲諷時 targetHero 看 tauntHeroId
  skills/                  技能處理器：index.js 登錄表、skill_common.js（成長、冷卻、specDamage）、charge_preview.js（蓄力記憶「放開會打到哪裡」的形狀與進度，只讀；畫面 renderer.js → vfx.js drawChargePreview）、skill_kit.js（strike／skillProjectile／emitFx＝統一特效事件；skillProjectile 的 onAllyHit＝多人時穿過隊友的效果；grantUnstoppable／holdUnstoppable／releaseUnstoppable＝英雄的不可阻擋，各來源各記各的）、
                           melee_basic、ranged_basic、dodge_dash、lunge、fleche、resolve、riposte、passives、common_skills、hero_flinttrail／hero_rimeforge／hero_rivetshade
  essences.js              精華處理器（掛到技能或角色）
  enemies/                 敵人 AI：common.js（createEnemy、startAction 階段表＋ unstoppable／onInterrupt、interruptEnemy 被打斷的善後）、basic_enemies.js（森林五種）、riftcrown.js（森林首領）、ink_enemies.js（靛痕庭五種＋共用：預測、拉人、持續區域、跑位）、ink_bosses.js（靛痕庭雙首領：相位、狂暴、大招、雙首領挑戰）、ink_bosses_hard.js（首領 pool 1，困難／夢魘）、index.js
  cutscene.js              過場演出（運鏡）的模擬部分：startCutscene、鎖英雄、暫停 AI、略過；首領登場自動播（encounter.js）；cameraCue＝首領推鏡（鏡頭被拉離英雄時給英雄無敵，所有推鏡都要經過它）
  batches/                 規格內容補齊批次的處理器（zone_*.js＝區域包的敵人 AI，合併進 enemies/index.js 的 ENEMY_AI；三誓斷界者＝zone_special_primus.js＋_phase（轉階／適應）／_ending（死亡／光柱／結局）／_blades／_moves／_door（樞光庭門廊的敲門；場地片塊破碎依使用者指示刪除），交接 docs/zones/special_primus.md；對應 content/batches；大批次拆成 <批次>_*.js 輔助檔，index.js 合併進 SKILL_HANDLERS／ESSENCE_HANDLERS／STAR_HANDLERS／ROOM_MOD_HANDLERS）
                           星座：stars_more.js（通用與角色星的處理器）＋stars_more_kit.js（效果清單 starMods 的共用工具）＋stars_more_skill.js（彈性星改指定技能 starSkillMods）＋stars_more_bismuth.js（葉縫的自鳴、越走越快、破碎重生）；305 顆的對照表 docs/batches/stars_coverage.md
  combat.js                傷害結算（護甲、暴擊、精華修正、元素、護盾、格擋、擊退、死亡）
  progression.js           英雄等級／經驗、升級成長、回復球（規格 Hero.cs、GameManager）
  gem_stacks.js            精粹的層數給畫面看（showGemStacks → hero.gemStacks[uid]；HUD 在插槽下方畫數字）
  uncollidable.js          不可碰撞（規格 UncollidableEffect；迴避與衝刺類位移）：grantUncollidable、passesThrough（自己算碰撞的敵方攻擊跳過迴避中的英雄）、missesUncollidable（combat.js）；不是無敵，身上狀態的跳傷害照樣扣
  one_shot_protection.js   單次致命傷害保護（規格 Se_HeroOneShotProtection：生命 > 80% 時 0.7 秒內被打到 ≤ 15% → 留 15%、每房一次；碎身／易碎／盾心關掉；combat.js 扣血後、world.js 每 tick）
  boss_heal.js             打倒首領後 3 秒回滿血（療癒之花事件 hero.bossHeal；使用者指示，規格沒有）
  stars.js                 星座效果處理器（applyStars、starValue）
  ultimate_charge.js       終極技戰鬥充能（規格 SkillTrigger.ChargeUltimate：普攻命中／造成傷害／擊殺／受傷充能、不隨時間冷卻、跨房保存；需求＝params.cooldown，使用者調整減半）
  curses.js                詛咒的房內效果（applyCurses 英雄效果、tickCurses 心錨／誘夢病／淡憶／夢遊、技能封鎖）；每位英雄各一份狀態（curseBag：第一位＝world 上原本的欄位，其他人 world.curseBags）
  lucid_dreams.js          清醒夢的房內效果（initLucid、英雄／怪物生成／擊殺／每 tick 掛點；world.lucidFx＝null 時完全不動）
  limbo.js                 靈薄獄的房內效果（world.limbo：怪物加成、首領裝飾標記、護盾、經驗、元素持續、深度 6 迷惘）
  mirage_skin.js           幻膚：區域池與房間機率（roomSetup）、生成擲骰（createEnemy）、特殊攻擊與聖庇（stepWorld）、護盾破碎／打到英雄的效果／迷惘治療減少（combat.js）
  miniboss_effects.js      小頭目的隨機特技：生成時抽一個（giveMiniBossEffect）、每 tick 放招（tickMiniBossEffect）、牠死了清掉（onMiniBossDeath）；特技蓄力時牠不能出招（noCastUntil）、放完呆住（holdUntil）
  hunted.js                被獵人佔領：獵人增益 applyHunterBuff／rollHunter、迎接波（出口鎖 flags.exitLocked）；prop_spots.js 道具擺位（戰鬥區段可走格、離出口 4.5）；tutorial.js 教學房腳本
  room_mods.js             房間修飾器的房內效果（英雄加成、燃燒的樹、回血光環、金礦石、指引祭壇 1 秒後的半徑 15 回復圈 guidanceBurst）
  statuses.js              狀態（暈眩、定身、緩速、流血、元素層數）
  areas.js / projectiles.js 延遲判定區（預警；形狀 circle／ring／fan／rect／ellipse）／投射物
  encounter.js / room_build.js 房內刷怪流程／房間佈局（原版房間走 buildSpecLayout）
  room_grid.js / room_path.js / room_sections.js 原版房間的可走格（碰撞、房門格）／BFS 流場尋路（reachableSpot＝瞬移落點要走得到）／區段戰鬥（進區段開戰、關門、出口按 F、傳送祭壇；rescueStranded＝被關在門外的敵人拉回來；多人：晚到的人 hero.lateEntry 可以穿過關著的門自己走進來，room_grid.js openFor）
  rng.js / geometry.js     種子亂數／幾何
src/run/                   ── 一局的流程與存檔 ──
  run.js                   一局狀態機（純資料）：配裝 equipment、祭壇佇列、地上物品、撿取／合併／替換／拆解／編輯操作、planZones（每局每個 tier 抽一區）
  codex_preview.js         圖鑑的敵人／首領預覽世界（7 種情境）與 findEnemyMoves（背景模擬找每招第一次出現 → 點招式看演示）
  dejavu.js                既視感：大廳選一件記憶／精華，開局直接裝上（本作免費；清單 dejavuPool、applyDejavu）
  dev_tools.js             測試控制台的操作（butcher、miniboss 放一隻指定特技的小頭目、god、tp、give、gold/dust、upgrade、zone、boss；session.dev）
  session.js               流程驅動（瀏覽器與測試共用）：run＋world 串接、F/G 互動、commit（存檔＋rebuildHero）、edit(op)；多人（createSession({ coop: true })）：forPlayer(i, fn)、newCoopRun、step(命令陣列)、
                           祭壇每人一件、首領之魂每人一次（coopSoulUse）、過房提案（在出口按 F → requestMap → proposeNode(節點)）、每位玩家狀態的寫回（coopSyncPlayers）
  players.js               多人：每位玩家各自一份的一局狀態（PLAYER_FIELDS）、玩家視角 playerRun(run, i)、newCoopRun、giveCurrency（把自己的金幣／夢塵給隊友）；單人的 run 不變
  hunted_room.js           被佔領房間的 run 層：人口倍率、獵人機率、迎接波產生、商人撤離與背包；boss_antechamber.js 首領前廳流程；tutorial.js 教學入口（session.startTutorial）；tutorial_lessons.js 教學的配裝課程（祭壇、編輯、拆解、升級之井，逐步檢查）
  run_events.js            房內留給 run 層的事件（world.flags：歸炬銷毀、赤冥槍、精華破碎／消耗／詛咒、永久屬性）
  gem_effects.js           精華的 run 層效果：進房（遠途籌、引路針任務與詛咒、料理鍋）、進新區（贈禮花漲價）、清房（食材、品質變化 world.stats.gemQuality）
  save.js                  版本化存檔、驗證、遷移
  star_effects.js          星座的 run 層效果（起始金幣／夢塵、每區獎勵、商店價格與貨量、拆解與命運交易、指引祭壇、混沌／末日之口／崩解祭壇、開局精華、知識之書、迷霧揭露、白金幣）
  room_stones.js           每房預設礦石的擺放（戰鬥區段的可走格；run.js placeRoomProps 呼叫）
  room_props.js            房間道具與獎勵（混沌祭壇、選項珠、詛咒、命運／末日之口／昇華等祭壇，房間修飾器批次）
  curse_pool.js            詛咒池（強度、權重、可行性 IsViable、失我拿掉被動）
  lucid_run.js             清醒夢的一局層（run.lucidDreams／lucidState、獵人、人口、宿命沼的苦難之種、指引祭壇、房內 → run 寫回）
  shop_stands.js           商人攤位位置（房間存 4 個，6–10 件貨的其餘攤位排在外圈可走格）
  limbo.js                 靈薄獄的一局層（run.limbo、開局規則：diffLimbo／無既視感／惡清醒夢數＝深度、金幣花費、獵人擴散、房間設定、最深通過紀錄）
  mastery.js               結算紀錄與角色熟練度（規格公式；玩家檔案最近 20 局、累計統計）
  loop.js                  週目（規格 loop）：每週目區域路線 planZones、寂鐘原之後 startLoop（重抽路線、困難首領區域、spawnOncePerLoop 禁用名單）；docs/spec/LOOPS.md
  loot_scaling.js          掉落的記憶等級／精華品質隨區域索引成長（規格 LootManager 公式與隨機曲線）
  mapgen.js                地圖（規格世界生成的包裝：arriveAt 抵達流程、獵人、小頭目曲線）
  map_fog.js               地圖迷霧（走過的與相鄰節點、首領看得到，其餘顯示「？」；星座預見／晶視多揭露）
  worldgen/                規格包 portable 參考的原樣移植：world_random、world_graph（拓撲）、room_assignment、hunter、world_modifiers＋mono_list_sort（不要改演算法）
  encounters.js / difficulty.js / commands.js 波次生成／難度（簡單／普通／困難／夢魘＋區域索引縮放 zoneScaling：週目前 before、週目後 after 段，照規格）／命令編碼
src/render/                ── 畫面（只讀模擬）──
  renderer.js              每幀流程：update（更新畫面狀態，不畫）→ drawFrame（只讀、畫一幀），render＝兩個接著做；鏡頭、共用畫面狀態 rc；商人房攤位中間的裝飾營火（shopFire；地上的貨不畫）
  create_view.js           建立畫面的唯一入口（main.js、量測頁）：?view=hd2d → hd2d/view.js，其他 → renderer.js；圖鑑／大廳的小框預覽（box）跟主畫面同一套（#48：新畫面的小框跟著畫布大小、拉近、不出過場疊層）；loadView 先載 three.js
  hd2d/                    HD-2D 新畫面（開發中，docs/HD2D.md；施工筆記 docs/hd2d/）：camera.js 鏡頭換算的純函式（姿態、螢幕 ↔ 地面、空中的點與立牌上的點 → 畫面）、camera_rig.js 鏡頭狀態（跟隨、運鏡、邊界、震動與暴擊推近；瞄準不含震動與推近、含運鏡縮放）、
                           atlas.js 精靈貼圖集（2048² 的頁、架子擺法、一個姿勢畫一次、只排新格的上傳；換房時超過 3 頁清掉重畫，view.js ATLAS_KEEP_PAGES，#49；node 可跑）、frames.js 每種東西這一刻用哪一格（英雄、出手的武器 48 個角度格、敵人與召喚物、地上物品、回復球、暫代的投射物）、
                           scene_desc.js 場景描述（給 three.js 之前的純資料：立牌、影子、預警、特效、替身；node 可跑、有快照）、view.js 新畫面本體（介面同 renderer.js；stats＝量測頁的拆解）、three_scene.js three.js 後端（薄的一層：每頁一個實例化網格、只傳新格、WebGL 上傳計數）、
                           telegraphs.js 預警（敵人招式、持續區域、蓄力範圍：出現與收掉的時機同舊畫面、場景描述的 telegraphs＝模擬真正的判定形狀，不壓扁）、telegraph_mesh.js 預警 → 貼地三角形的純函式（圓、扇、矩形、橢圓）、
                           景物（#32，進房建一次）：terrain.js 地形（SKIRT＝網格外再往外拉一圈，畫面的角不會看出去，R9；從可走格長出高度圖：只有鏡頭那一側的外緣往下掉、壓在視線下面；被可走範圍包住的區塊 enclosed 升高，#52；場景主題有 relief 就交給 terrain_relief.js，多回傳 low／mat／cap）、terrain_relief.js 高起來的邊緣的高度規則（#60：過了地板一道崖面＋往裡一階一階的台地、鏡頭那一側往下一道崖面＋架子、真的低處、大石三階、視線上限；docs/hd2d/R1_RAISED_TERRAIN.md；classLook＝每種表面分類的樣子，relief.open "pool"＝沒支撐的邊是水、relief.flat "pool"／flatReach＝同高不可走畫成淺的冰面（霜燧峰））、relief_kit.js 場景主題拼 relief 的零件（vertexAt 頂點序號、落差的跡象 → 低處、stampRule／placedStamps 規格大石 → stamps、splitBig、架子上的岩塊 shelfMasses；共用零件表在 D1_ZONE_RECIPE.md）、逐邊表面分類（#63，docs/hd2d/R2_SURFACE_CLASSES.md）：surface_codec.js 分類清單、邊 → 可走格、壓縮的段，surface_field.js 邊 → 每個頂點最近的分類（SURF），structures.js 橋、階梯、木樁、船 → 方盒（純資料），three_structures.js 構件的 three.js 網格、scenery.js 景物（地形＋這一區的場景主題種的立牌＋房間自己的障礙物，純資料；格在貼圖集裡）、room_obstacles.js 房間自己的障礙物（#59：room.circleObstacles／rectObstacles 的小洞樹石、手做房間的樹石與遺跡柱、區域主題的道具 → 景物立牌；scenery.js 在區域主題種完之後呼叫、主題已經蓋住的不重複；營火、火盆的底座在 room_objects.js、火焰是 room_fx.js 的 propFireFx；docs/hd2d/F8_ROOM_OBSTACLES.md）、scene_theme.js 區域場景主題的介面（plant／terrainPixel／relief／clutter／light（含 dof）／snapshot／about＝給人看的說明；sceneOf 從 zone_packs 的 scenes 拿、reliefOf；#39，docs/hd2d/D1_ZONE_RECIPE.md）、scenery_fill.js 補滿土坡與斷崖下的立牌（原本的種樹；包住的區塊種窄的；shelf＝架子上頂端接近地板的樹冠，#60；billboard＝一個立牌的欄位、useCell、rimFill＝坑邊稀稀種）、placed.js 照規格包的擺放資料放立牌（切塊、格的大小對齊、不站在地板上、鏡頭那一側不冒出來、會發光的；dropUnfit、nearSlope、standable、arenaRing＝首領房一圈地標）、tree_sprites.js 樹的像素圖（新畫面自己畫的暮穗林樹：分叉樹幹、葉簇、暮色亮邊；格的大小同舊的拼法，R9 #6）、three_scenery.js 地形網格與樹的 InstancedMesh（three.js 那一層；淡掉的樹第二次畫、排在角色之後；地形貼圖把升高那一側的暗邊換成苔地，用 ground_grid.js 的 floorMask；有 relief 的地形另一組著色器：陡的面貼世界座標的像素崖面圖樣、明暗三階，#60）、depth_rule.js 地面深度（#52：地形與樹寫進深度的是正下方地面那一點的深度、立牌照舊是腳底，前後只看南北＝1.10 的 sortY；pointFromDepth＝後製從深度還原世界位置；docs/hd2d/F2_TERRAIN_FIXES.md）、地面小物（#58，docs/hd2d/F7_GRASS.md）：clutter.js 草叢的立牌（位置照舊畫面同一份擺法 ground_plan.js、樣子照 tuft_look.js；每一種一格放進貼圖集；scenery.clutter）、three_clutter.js 全部草叢一個 InstancedMesh（擺動與英雄推開在著色器裡、每幀只改 uniform；深度＝depth_rule.js 的 clutterDepth：地板之上、同一點的角色之下）、atlas_strip.js 把貼圖集的幾格抄成一張小貼圖（景物與草叢共用；超過 2048 寬換排）
                           第六輪：照全房間視覺包量測的地形與擺件（docs/hd2d/V1_MEASURED.md；190 間原生房，其他 59 間照舊）：visual_data.js 視覺資料（visualOf：瀏覽器非同步載、node 同步讀；visualVersion 變了景物重建）、measured_terrain.js 量測的地形（地板高度＝最近的邊的導航高度、地形配不配得上地板、地標與區域的大石壓進去、沒資料＝不明地面、網格地板的房間補平台邊）、measured_props.js 視覺包的植物立牌（不放的原因 dropLog、南邊蓋進地板的縮小 floorIntrusion、出口前面不放、範圍外照附近補滿）、plant_sprites.js 植物的像素圖（區域色盤 plants、樹／針葉／枯樹／灌木／草／岩／菇；四邊留白畫完再切）、three_measured.js 量測地形的網格與著色器
                           覆蓋層（#37，docs/hd2d/S7_OVERLAY.md；畫在後製之後、不被景深與泛光弄糊）：overlay.js 狀態＋場景描述的 overlay（錨點用畫出來的鏡頭投影）＋畫、overlay_marks.js 記號表＝接口（頭上記號 HEAD_MARKS 自動往上疊、釘在世界的 WORLD_MARKS、固定在畫面的 SCREEN_MARKS；其他票加一筆就好）、
                           overlay_events.js 事件 → 傷害數字、浮空字、準星、橫幅、overlay_canvas.js 疊在 #game 上面的 2D 畫布（CSS .hd2d-overlay）
                           景物淡出（#46）：occlusion.js 高的景物立牌在畫面上蓋到英雄、敵人或出口（EXIT_BODY，R9）時淡出（判斷＝投到畫面的框＋著色器的深度＋樹的不透明像素；每棵樹的淡出值在更新步驟算、不改景物；場景描述的 sceneryFade）
                           螢火蟲與光柱（#61，docs/hd2d/F9_FIREFLIES_SHAFTS.md）：ambient_desc.js 場景描述的 ambient（1.10 ambient.js 的 planAmbient 同一份資料，進房跟景物一起建；螢火蟲浮在地形上方；fireflyLights＝螢火蟲的光進光源清單）、three_ambient.js three.js 那一層（螢火蟲的實例化網格、光柱的斜四邊形；自發光那一層，每幀只改時間）
                           區域包的流程畫面（#45）：zone_marks.js 區域包的 draws 接到新畫面（updateZoneDraws＝每幀呼叫 update（特效、光源）、marks 加進覆蓋層的記號表；三誓斷界者的刃、適應球、門檻、光柱、裂隙、白幕）
                           特效（#34，照特效事實的擺法貼地或立起來；docs/hd2d/S6_FX_PLACEMENT.md）：fx_layer.js 戰鬥特效（新畫面唯一一份 event_fx＋播放器；共用畫面狀態 rc 記著震動、閃光、標記、傷害數字；場景描述的 effects）、fx_store.js 特效橋接（介面同 fx_bridge.js：活著的實例、推進；version＝變了才重畫）、fx_paint.js 特效頁（照原本的像素畫法畫進草稿、只抄畫到的那一塊；左半顏色右半光；貼地不套用假斜視；layersOf＝拆成兩層的特效一個實例畫成好幾塊，#35）、fx_loop_cache.js 循環特效的畫面快取（房門符文圈、傳送門、營火…畫過的格直接抄回特效頁；30 格／秒、花紋 2 種；S13 效能優化，docs/hd2d/S13_PERF_PASS.md）、fx_mesh.js three.js 特效網格（貼地／立起來 × 顏色／光，重畫過才上傳）
                           光影與後製（#36，docs/hd2d/S8_LIGHT_POST.md）：畫面回饋讀 fx_layer.js 的 rc（白閃、色差、推近、衝擊波、褪色、震動、暫時光源；view.js 交給後製與鏡頭）、lights.js 場景描述的 lights（光源清單）、shadows.js 景物的影子（進房算一次）、post_desc.js 場景描述的 post（景深、影子、霧、泛光、回饋；「腳底」規則 footOf、景深 cocAt）、three_lights.js 貼地的光照圖、three_post.js 後製管線（場景畫兩次：一般那一層＋自發光那一層 markEmissive（特效的光、預警外框，同 1.10 的 emissive）；合成＝顏色 × 光＋自發光、霧、景深、景深模糊、泛光、最後同 1.10 的 FINAL；模糊的畫面照參考寬 POST_REF_W 1240 算；手感常數在 post_desc.js 的 LOOK，#51 docs/hd2d/F1_LIGHTING.md）
                           房間物件與特殊記號（#38，docs/hd2d/S10_ROOM_OBJECTS.md）：room_objects.js 房間物件 → 立牌（出口／傳送祭壇的石環、祭壇、礦石、商人、貓、營火柴堆、修飾器道具、漩渦、遺魂、幻影、燃燒的樹、靈薄獄結晶；會動的切成固定幾格循環）、marks_special.js 幻膚／獵人／小頭目／靈薄獄／心錨的記號（疊在敵人上的染色與外框、地面記號、加進記號表的頭上記號與迷惘邊緣）、canvas_cell.js 假的 2D context（舊畫面直接畫在畫布上的畫法 → 貼圖集的一格；剪影、外框的衍生格）、ground_marks.js 地面記號（環、圓片、線、虛線環 → 三角形；three_scene.js 兩個網格）
  hero_pose.js             英雄的朝向與姿勢（舊畫面 draw_world.js 與 HD-2D 共用）
  hero_weapon.js           英雄出手時的武器：WEAPONS 長度與顏色、weaponPose 角度／長度／握的位置（舊畫面 drawSword 與 HD-2D 共用）
  enemy_pose.js            敵人與召喚物的畫面姿勢 enemyPose 與快取鍵 poseFrameKey（兩套畫面共用；會記最後一次出手，只在更新步驟呼叫）
  sprite_registry.js       繪製器登錄表 PAINTERS／STYLED（兩套畫面共用；draw_world.js 照舊 re-export）
  enemy_anim.js            敵人的動作狀態（只給畫面用）：模擬的招式階段 → 新風格繪製器的姿勢（state／t／cycle／move）；階段分類 windup／hold／loop／strike／rest（可只改某一招的某個階段）；summonAnim＝英雄召喚物（葉犬、月契狼）的姿勢；draw_world.js 的 enemyPose 呼叫
  camera_director.js       運鏡導演：cutscene.*／camera.cue 事件 → 鏡頭目標與縮放、電影黑邊、首領名稱字卡；ZOOM_RANGE＝遊戲用到的縮放範圍（0.8–2.1，HD-2D 地形驗收用）
  zone_packs/              區域包的畫面（敵人繪製器 painters、新風格登記 styled（招式樣式、階段分類、外觀旗標）、地面／樹冠／場景物件主題 themes；選用 projectiles＝投射物 style 畫法、draws＝每幀 top／overlay），index.js 合併進 draw_world／ground／lighting／renderer；選用 scenes＝HD-2D 的場景主題（zone_forest.js＋zone_forest_scene.js 暮穗林、zone_ink.js＋zone_ink_scene.js＋zone_ink_scene_sprites.js 靛痕庭；#39；zone_darkcave_scene.js＋zone_darkcave_scene_sprites.js 礦潮穴（#40 重做：relief＋逐邊分類、岩層岩壁、深坑、3D 大石、鷹架與橋的構件、採掘棚／黃銅秤／塌陷礦井；_sprites＝色盤與立牌：石筍、礦晶簇、濕石岩塊 paintCaveRock、穴菇叢 paintFungus、礦架、鐵籠、塌掉的坑道口 paintShaftGate、岩柱、木梯、量測房間的洞窟植物 paintCaveGrowth（色盤的 painter），也是舊畫面區域包的色盤）；zone_snowmountain_scene.js＋zone_snowmountain_scene_sprites.js 霜燧峰（#42 重做：地形照補充包（山壁、架子、深裂縫、冰湖 relief.flat）、積雪 3D 大石、木橋與首領房欄杆、雪松／矮杜松／冰晶／圖騰柱、冰岩冠、避風牆、商人的布包）；zone_lavaland_scene.js＋zone_lavaland_scene_sprites.js 熔脊（#41 重做：relief＋逐邊分類、柱狀玄武岩岩脊、熔溝、3D 大岩堆、冷灰舊窯／鐵鉤燈箱／破爐環；像素圖＝玄武岩塊 paintBasaltRock、玄武岩柱叢、燒焦的枯樹、火棘叢、樹樁、木桶木箱、HD-2D 版的冷灰舊窯 paintColdKilnHd 與破爐環 paintFurnaceRuin，色盤與三個地標的畫法從舊畫面的 zone_lavaland_theme.js 拿）；zone_sky_scene.js＋zone_sky_scene_sprites.js 風桅群島（#43 重做：relief＋逐邊分類——起伏岩層的島岩壁、低一層的島台、雲海的空隙、南邊架子的島底岩塊、3D 大岩、整根的拱廊石柱、首領房的斷桅一圈、起點的風旗；像素圖＝風剪松、風穗草、雲苔墊、島岩、拱廊石柱、風蝕立石、星石；斷桅、雲、風燈借用 zone_sky_props.js 的舊畫法）；zone_despair_scene.js 寂鐘原（#44 重做：relief＋逐邊分類——風化粗岩台地、矮石緣、石台旁低一層的灰燼地、鏡頭那一側的架子、深色空洞、3D 大石；矮石牆／碎牆／破碎石台／碎地板是 3D 石塊（構件的方盒）；地板小洞的蓋子、無舌巨鐘、小鐘架、白布旗；像素圖 zone_despair_scene_sprites.js：灰枯樹、灰粉枯灌木、荊棘、切片岩、灰岩、斷柱、拱、骨質尖塔；zone_despair_props.js＝舊畫面主題的色盤、碎牆石面、場景物件與樹冠遮擋物，從 zone_despair.js 搬出來、新畫面共用）；zone_special.js 的 scenes＝HD-2D 的場景主題：樞光庭 zone_special_primus_scene.js（#45 重做：relief＋逐邊分類——虛空裡的首領場地與終局島、深色外環、地板高度的亮線、虛空的方石柱、大石堆壓進地形、開口環的石台與環石、終局島平台邊的刻度柱、門廊的門面；像素圖 zone_special_primus_scene_sprites.js：直角石稜、折面石屏、刻度柱、環石、刻度碑）、五位特殊首領的手做首領房 zone_special_arena_scene.js（landmarkCards＝房間的碰撞障礙照舊畫面主題的畫法立成景物立牌；relief 照決定 24–26、主題色的崖面與架子岩塊；arenaExitFx 傳送門在觸發區靠房間那一邊）；暮穗林與靛痕庭的主題有 relief（高起來的邊緣，#60）；每個主題都寫 about（對照頁的說明，#62））；zone_special_primus.js 的 endingFade／pillarPrompt＝白幕與光柱提示（兩套畫面共用），draws 的 marks＝新畫面覆蓋層的記號；各區敵人的新風格繪製器在 zone_<區>_sprites.js，特殊首領一位一個 zone_special_<首領>_sprites.js（zone_special_<首領>.js 只留主題、場景物件、流程畫面）
  interact_marks.js        「可以互動」的畫面提示：礦石本體、腳下呼吸光圈、頭上小菱形、混沌漩渦（3 選 1 上方）；小菱形、分解進度圈的畫法與可互動名單也給 HD-2D 覆蓋層用
  pixelfx_guard.js         pixelfx 安全護欄：vendor Painter.line 遇到 NaN 座標不再無限迴圈（影連矢當機）
  pixelfx_cores.js         兩套特效庫核心的入口（原本的＋擴充版 ext/）：照名稱載入特效模組、用對的核心建立實例；fx_bridge.js 與離線工具都經過它
  pixelfx_scale.js         pixelfx 通用縮放（Painter 座標多乘倍率；配方 scale／fit／stretchY，fx_bridge 畫之前設定；band＝只把貼地那一層前後拉開：腳下圓環太扁的特效，特效事實的 flat）
  event_fx.js              事件 → 查配方表（fx_recipes.js）播特效＋震動、閃光、標記（不自己畫）
  light_sources.js         光源清單（兩套畫面共用）：模擬狀態來的光 eachWorldLight（英雄、營火、投射物、首領、祭壇、礦石、出口、房門）、環境光 ambientStyle、暗場 nextDarkness、商人房營火 shopFire；lighting.js 與 hd2d/lights.js 用
  fx_player.js             特效配方播放器（全遊戲共用）：位置／方向／大小／顏色、跟隨、敵人精靈當特效身體、投射物本體與命中；英雄身上的持續型增益（hold "state"／"buff"／"override" 讀模擬狀態，heroBuffActive）
  fx_custom/               自製 pixelfx 介面模組（custom/bolt-link 閃電鏈、energy-beam 光束、crescent-wave 斬波、blade-cyclone 俯視繞身旋斬、ground-zone 依半徑縮放的持續危險地面、guard-wall 格擋的弧形盾牆（照特效庫 shield-block 的格紋；格擋飛刃、震退屏障、截刃步）、guard-arc 舊的格擋範圍扇形（幾何光片；2026-12-08 起沒有配方在用，等使用者看過盾牆再刪）、arc-sweep 俯視扇形掃斬（依半徑與角度）、crescent-slash 俯視月牙斬（雙衡劍、開卷斬；claws 爪痕＝狂亂失序／霜牙雙掃／迴斬契，squash 橢圓）、ice-spike-ring 身體為中心的圓形冰刺（寒潮俯衝、冰殼爆裂、寒冰衝刺）、quake-ring 俯視的地裂（裂縫從中心裂到判定邊緣；碎骨衝撞）、cleave-crack 重斬裂地（屠場重斬）、jaw-chomp 巨顎咬合（巨顎吞噬）、flame-trail 衝刺火焰拖影（灼步突進）、frost-cone 照判定半徑與角度噴滿扇形的寒霜錐（霜盾橫掃、冰霜扇擊）、fire-cone 同樣做法的火焰錐（烈焰霰彈、燃燒之拳）、spark-pop 依半徑縮放的小爆點（逐風幼影的連環爆點）、sword-wave 依打擊半徑縮放的大片劍氣波（斷潮架式）、claw-rake 依矩形判定縮放的俯視爪擊（月契躍的狼人）、cone-wave 依半徑與角度縮放的扇形衝擊波（湮滅戰吼）、ice-hammer 俯視的巨大冰槌從高處砸下（冰川巨槌的起手，fall 秒正好落地）、俯視的地面特效六個（照特效庫同名的側視特效改寫，地上的東西攤在橢圓上：toxic-pool 毒池、poison-fog 毒霧、thorn-ring 荊棘環、earth-spike 石刺、icicle-drop 冰錐落下、dirt-burst 土石爆炸；_loop_cache.js＝循環特效的畫面快取（不是特效：毒池、毒霧把一格畫面錄起來重播，省掉每幀重算））、buff-aura 英雄身上的持續型增益（繞身光點、往上飄的光點、腳下虛線環、頭上小星、frenzy 血性狂亂；不畫身體））
  area_hit_fx.js           敵方範圍攻擊命中：敵人招式 → 風格 → 形狀查 AREA_FX／ENEMY_FX
  curse_fx.js              詛咒與清醒夢的畫面（心錨的錨鍊、curse.*／lucid.* 事件特效；沒有專屬分支的照預設查表播同名配方）
  limbo_fx.js              靈薄獄的畫面：首領／小頭目的暗紅光環、房間外圍結晶（首領房除外）、關螢火蟲
  mirage_fx.js             幻膚的畫面：怪物染色與記號、護盾條、聖庇連線、mirage.* 事件（配方 MIRAGE_FX）、迷惘畫面邊緣
  miniboss_fx.js           小頭目隨機特技的畫面：miniboss.* 事件與命中（配方在 fx_recipes.js EVENT_FX）、頭上的特技名稱
  mate_feedback.js         多人：隊友造成的畫面回饋（鏡頭震動、閃光、色差）只留一點點的規則（feedbackScale；dispatchWithMates＝事件交給畫面時套用，舊畫面 renderer.js 與 HD-2D hd2d/view.js 共用）
  hunter_fx.js             獵人增益怪物的紅色外框、光環、頭上三角（標記）
  skill_fx.js              技能特效：先播配方（skill_fx_recipes.js），沒有才用 fx_recipes.js 的 SKILL_FALLBACK_FX；精華觸發
  draw_world.js            草、道具、英雄、敵人、投射物、祭壇、門、樹冠
  room_object_art.js       房間物件的畫法（兩套畫面共用；從 draw_world.js 搬出）：遺魂與修飾器的不動實體、修飾器的祭壇、燃燒的樹、地上的影子
  lighting.js / overlay.js / post.js 光照圖／不受光覆蓋層（血條、浮空字…的畫法 paint* 兩套畫面共用）／WebGL 後製
  ground.js / ambient.js / vfx.js / fx_bridge.js 地面預繪／螢火蟲光柱（planAmbient／fireflyAt 兩套畫面共用）／預警與傷害數字（不能畫特效；reconcile＝範圍已經不在的預警自動收掉；drawChargePreview＝蓄力記憶的放出範圍；ZONE_TELEGRAPH_STYLE＝持續區域的外框顏色，HD-2D 共用）／pixelfx 橋接（名稱由 fx_recipes.allFxNames 自動預載）
  ground_plan.js           地面圖的擺法（純資料、不碰畫布）：地上細節、草叢、邊界樹冠、陽光光池放在哪裡（planGround；gridField＝原版房間的地板範圍；obstacleProps／obstacleCanopy＝房間碰撞障礙的場景物件與小障礙的樹冠，兩套畫面共用）；舊畫面照它畫地面圖、HD-2D 照它立草叢（issue #58）
  canopy_look.js           樹冠的樣子（地面主題 → 葉色與畫法；舊畫面 draw_world.js 與 HD-2D room_obstacles.js 共用）
  tuft_look.js             草叢的樣子：區域主題的顏色 tuftColors、陽光下 isSunlit、草葉的像素 eachTuftPixel（舊畫面 drawTufts 與 HD-2D clutter.js 共用）
  ground_grid.js / room_fx.js 原版房間的地面與邊界預繪（照 ground_plan.js 的擺法畫細節 paintMarks；另外回傳 floorMask：每個像素是地板、描邊還是邊界，新畫面的地形貼圖用）／房門、出口、傳送祭壇的 pixelfx（兩套畫面共用；propFireFx 營火與火盆、altarBeamFx 祭壇光柱）
  icons.js / pixel.js      程式像素圖示／像素繪圖工具
  sprites/                 characters.js（女武神舊圖（?assets=alt 用））、heroes.js（舊的人形：伊芮、選角畫面鎖住角色的剪影）、props.js（場景物件、地上物品、祭壇晶核）、summons.js（英雄召喚物：芒童、熔心幼龍）、scenery_kit.js（HD-2D 景物的通用畫法：岩石、石碑、柱子、柵欄，換色盤用；#39）、summons_styled.js（新風格的英雄召喚物：輕語的葉犬、月契躍的狼人 paintMoonWolf）、merchant_styled.js（新風格的商人與商人的貓）
                           新風格（外觀翻新，docs/VISUAL_STYLE.md；逐隻進度 docs/VISUAL_UNITS.md）：style.js 風格設定、style_kit.js 共用繪圖工具（Sheet、motion、finishSprite）、creature_kit.js 敵人共用的肢體畫法（節肢腿、四足、人形的腿與手臂、袍子、尾巴、直刃、錐刺、浮空飄動）、forest.js 暮穗林的新繪製器（五隻小怪＋裂冠）、ink.js 靛痕庭的新繪製器（五隻＋兩位首領）
                           新風格的角色：hero_kit.js 共用畫法（frame、arm、legs、face…）、hero_<角色>.js 一位一個檔案（八位：正面／側面／背面＋武器）、hero_styled.js 登錄表（角色 id → 繪製器＋出手時的武器；paintHeroById 給選角與圖鑑；伊芮走 heroes.js 的舊圖）
src/audio/sfx.js           聲音引擎（純顯示層）：讀 assets/audio/sounds.json、模擬事件 → 對照表 → 混音播放、介面音 ui（固定一個檔案）、區域環境音（只在房間）、按住分解的循環聲、音量；prefetch.js＝讀取畫面預先下載（音效＋標題音樂；大廳曲、環境音、其他曲子之後背景下載）；format.js＝.ogg／.m4a 自動選
src/audio/event_sounds.js  模擬事件 → 播哪個聲音的唯一對照表（每個事件有聲音或標刻意安靜；多人分自己／隊友）；materials.js＝敵人 → 肉質（受擊／死亡聲）；mixer.js＝同時發聲上限 24、優先順序；boss_moves.js＝首領每一招的類型與屬性 → 起手／出手／命中／大招聲（每幀看 e.action）；fx_sounds.js＝記憶與精華的特效配方 → 聲音家族（每個特效屬於哪個家族寫在 src/content/fx_facts.js）；event_sites.js＝自動產生的事件發出位置（tools/audio/event_sites.mjs）；人看的總表 docs/AUDIO.md
src/audio/music.js         背景音樂槽（assets/audio/music.json → assets/audio/music/）：pickMusicSlot 選曲、循環、淡入淡出；槽位表在 assets/audio/README.md
src/input/input.js         鍵鼠 → 命令；KEY_LABELS（按鍵顯示名稱，介面共用）；蓄力＝按住（蓄力中放開按鍵＝送一次再按，main.js chargingOf）
src/ui/                    ── DOM 介面 ──
  ui.js                    總管：決定顯示哪個畫面、每幀更新 HUD 與編輯面板
  screen_lobby.js          大廳（標題 → 大廳 → 開局）：包住 screen_select 的選角面板＋隊伍區（多人：建立／加入房間）＋既視感＋清醒夢（lucid_window.js）＋教學（停用）；多人時全隊的設定只有房主能選（followHost）
  lobby_help.js            大廳標題旁的「？」手把手導覽（一步圈亮一個地方＋一句話、最後提示教學關）＋第一次進大廳的提示泡泡
  screen_title / screen_select / screen_map（星圖風格；多人在出口選下一個房間也用它，picking 模式）/ screen_results / screen_pause .js  各畫面
  screen_profile.js        個人檔案（標題的按鈕）：玩家檔案的總覽、最常玩的角色（大張形象圖 assets/img/heroes/）、每位角色的熟練度、最近 20 局（profileSummary）
  mates_panel.js           多人：編輯配裝面板右邊的隊友欄（頭像、角色、等級、記憶與精華、金幣／夢塵；可摺疊；把自己的金幣／夢塵給隊友）；edit_panel.js 呼叫
  hud_coop.js              多人的 HUD（隊友框、房間碼、上方橫幅：過房提案、連線狀態、倒地…；沿用 HUD 的元件樣式）
  hud.js                   房間 HUD（生命、技能列＋精華插槽、提示、手上物品、首領血條；可再按的記憶發亮（要等的：處理器 recastWait → 暗著倒數；蓄力中標「放開」）、精華／持續記憶觸發時圖示閃）
  dev_console.js           測試控制台（~ 鍵；平常只有 reset＝刪除存檔重來（要輸入 yes 確認），輸入隱藏指令 cton 才開放下列全部：clear 通關房間、nocd 無冷卻、scout 地圖全揭露、spawn 放互動要素、miniboss 放小頭目、cls 清空控制台；多人：mp 連線狀態、drop／back 模擬斷線、lag 加延遲、dropseat、down／revive、op 給其他玩家指令權限、bot 電腦代打）與 debug 浮動選單（拿記憶／精華、加金幣夢塵、升降等級品質）
  loading_screen.js        開遊戲的讀取畫面（進度條、餘燼、小提示；main.js runLoading 先載特效模組、音檔、字型）
  title_idle.js            標題閒置 10 秒：介面化灰、顯示「按任意鍵開始」，按任何鍵浮回
  settings.js              玩家設定（localStorage：鏡頭震動 輕／正常／重、音效音量、游標樣式）；畫面在 screen_pause.js（Esc → 設定）；cursors.js＝遊戲畫面的游標樣式（程式畫的 SVG）
  limbo_card.js            大廳的靈薄獄小卡（深度按鈕、最深通過、懲罰清單、開局條件）；選了深度 → screen_select 難度欄換掉
  edit_panel.js            編輯配裝（Ctrl/Tab；拖曳交換、右鍵卸下；商人在旁時右邊多一欄「商人的貨」＝商店選單，買東西走 edit op buy、白金幣刷新走 edit op refreshShop）
  confirm_dialog.js        確認對話框；confirmNewRun＝開新局會覆蓋續玩存檔時先問（預設取消）
  screen_codex.js          圖鑑（直接讀 content registry；記憶依角色／稀有度分組、敵人依區域分組；選到記憶或敵人時詳情小框內嵌預覽）；star_board.js 星座盤＋玩家檔案（localStorage）；feature_lock.js 星座／既視感／清醒夢／靈薄獄「開過一場才解鎖」（玩家檔案 runsStarted）
  item_view.js             技能／精華圖示與說明卡；describe.js 說明數值填入；loadout_strip.js 配裝小條；dom.js 小工具
  run_badges.js            清醒夢與詛咒的徽章＋說明（HUD 左上、地圖上方、暫停選單；installBadgeTips＝滑過立刻出現的說明框）；lucid_window.js 大廳的清醒夢小卡與勾選視窗
  room_minimap.js          圖鑑「地圖」分頁的原版房間俯視小地圖
  style.css                全部樣式
src/net/                   ── 多人連線（docs/MULTIPLAYER_HANDOFF.md、docs/spec/COOP.md）──
  protocol.js              訊息格式與共用常數（房主與客端）
  snapshot.js              房間狀態 → 純資料、差異、套用、還原（只處理資料，不碰網路）
  host.js                  房主端：跑多人 session、每個座位的輸入排隊（一筆輸入＝走一步：等不到就站著等、湧到就補走）與 ack、送完整狀態／差異／事件
  client.js                客端：套差異、掉包重要完整狀態、別人位置平滑（估房主時鐘、buffer 依抖動自動調、來不及時短暫外推）、自己的移動預測、事件照畫面時間播放
  client_view.js           客端的觀看世界（長得像 world，給畫面與介面讀；同一個 id 的實體一直是同一個物件）
  chunks.js                大訊息切段／組回（WebRTC 通道單一訊息約 16 KB 的上限）
  client_predict.js        客端對自己英雄的預測：移動、面向、攻擊起手、標準閃避、技能（Q/W/E/R 與特殊位移）；本機先播的事件不重播
  predict_sandbox.js       技能預演的沙盒：拿房主狀態的複本試跑真正的 updateHero＋技能處理器（起手姿勢、起手特效、位移、冷卻；只給畫面用）
  net_debug.js             連線測試開關（模擬斷線、加延遲；測試控制台的 drop／back／lag 用）
  transport_memory.js      測試用假網路（延遲、抖動、掉包、偶爾卡一下 spike）
  transport_local.js       同機兩分頁的傳輸（BroadcastChannel；開發用，可加延遲）
  transport_webrtc.js      跨電腦的傳輸（WebRTC 資料通道，PeerJS＋公開信令；網址 &net=rtc）；ice_config.js＝STUN／TURN 清單（預留 TURN）
  host_clock.js            房主的模擬時鐘（背景 Worker 計時器＋網頁鎖；分頁在背景也照跑）
  mp_session.js            給主程式與介面的 session 替身（hostFacade、clientFacade）
  lobby.js                 多人大廳的連線邏輯（入座、暱稱、選角、準備、房主設定、開始、電腦隊友座位 addBot）
  mp_boot.js               多人的啟動：大廳控制器（房間碼、邀請連結 ?room=碼、開始後交出 mp 物件）＋開發用入口（?mp=host｜join&room=代號）
src/bot/autopilot.js       確定性機器人（測試與示範）；route.js 機器人選路（自由地圖）
src/vendor/pixelfx/        第三方 MIT 像素特效庫（不要直接改）
src/vendor/pixelfx_ext/    第三方 MIT 擴充特效庫 pixelfx-extended（整份原樣，有自己的核心；不要直接改）：配方裡的名稱開頭 "ext/"，只用原本沒有的 172 個；docs/FX_PIPELINE.md「特效庫的兩個來源」
src/vendor/three/          第三方 MIT 3D 繪圖函式庫 three.js r170（不要直接改；只有 HD-2D 的畫面用，docs/HD2D.md）
src/vendor/peerjs/         第三方 MIT WebRTC 函式庫 PeerJS 1.5.5（不要直接改；只有多人用 WebRTC 時載入）
tests/                     run_all.mjs 執行器、harness.mjs（錄製／重播）、*.test.mjs、cases/（回放腳本）、goldens/（基準）；
                           共用的測試場地（測試一律從這裡搭房間，缺場景就擴充它）：arena.mjs（emptyRoom 空房間、skillArena 技能測試場、castWorld＋castTick＋castScript 技能特效的施放場（特效快照、大小檢查、HD-2D 對照頁共用；瀏覽器也能載入）、enemyArena 區域敵人場、bossArena＋bossReady 首領場、zoneArena 區域原版房間＋一局的波次生成（量測頁的固定場景同做法）、heroSetups 多位英雄、markedRoom 幻膚／獵人／小頭目／靈薄獄／心錨都有的房間、runRoom 從真的一局走進某種節點（商人房…）；idle 不按鍵的輸入、advance 推進 N 個 tick、startingGear／equip 配裝）、arena.test.mjs（它自己的測試）、arena_guard.mjs（自動檢查：測試檔自己建房間或自己再寫一份不按鍵輸入就失敗；例外清單附原因）；用法範例 docs/BATCH_GUIDE.md「測試怎麼寫」；
                           單人逐 tick 基準（多人改造的安全網）：sp_scenarios.mjs（29 個情境）、sp_trace.mjs（錄製＋逐 tick 雜湊）、sp_baseline.test.mjs、baseline/（凍結的腳本與摘要）；
                           事件的輸出快照（架構整理第 3 輪的安全網）：event_snapshots.mjs（真的事件一筆一筆交給畫面的事件特效與音效對照表，記下每個事件播的特效＋震動、閃光、標記…，以及回傳的聲音；跟特效解析結果快照共用同一次執行；--write 重寫基準）、event_snapshots/（feedback.json、sound.json 基準；samples.json＝其他部分沒出現過的事件各一筆樣本，synthetic＝整套測試發不出來的手寫樣本）、event_snapshots.test.mjs；發出事件的掛點開關不影響模擬：emit_watcher.test.mjs；事件目錄自己的格式、檢查函式、跟原始碼對得上（名稱、算出來的名稱、資料裡的名稱、每個發出位置字面寫的欄位）：event_catalog.test.mjs；消費者（畫面、介面、連線、聲音、圖鑑、星座）提到的事件名稱都在目錄、目錄每個事件在音效表有一列、EVENT_FX 每個鍵都有人用：event_consumers.test.mjs（執行時的檢查在 run_all.mjs：每個發出的事件都要在目錄，最後列出目錄裡整套測試沒發出過的名稱）；事件觀察（run_all.mjs --observe-events）：event_observer.mjs；
                           舊畫面在 node 裡跑：render_rig.mjs（假的畫布、視窗、後製，記下每張畫布畫了什麼）、render_update.test.mjs（跳過畫一幀只更新再畫＝每幀都畫、畫一幀不改畫面狀態；HD-2D 第 1 階段）；
                           特效的解析結果快照（架構整理第 2 輪的安全網：播放器最後交給特效庫的名稱、位置、選項、倍率一項都不能變）：fx_snapshot.mjs（工具；--write 重寫基準）、fx_snapshot/resolved.json（基準）、fx_snapshot.test.mjs；特效大小接近判定（每個記憶與精華用真的事件量；架構整理第 2 輪的自動檢查）：fx_size.mjs（量法；--write 重寫豁免清單）、fx_size.test.mjs、fx_size_exempt.json（還沒修的舊項目，帶比例與原因）；第 2 輪收尾的檢查 fx_round2.test.mjs（畫面程式裡不能手寫技能畫面＋允許清單、安靜命中 strike.quiet、循環特效的畫面快取）；特效事實：fx_facts.test.mjs（用到的特效都查得到、量測資料跟檔案對得上、家族／禁用／畫身體／手的位置、三個來源的名稱）；
                           HD-2D 新畫面：hd2d_camera.test.mjs（鏡頭純函式的來回換算）、hd2d_camera_fx.test.mjs（#47：事件讓鏡頭震、5 像素換算、玩家設定、隊友只留一點點、推近與瞄準、每種事件都不出錯；首領登場與略過在 boss_intro_camera.test.mjs）、hd2d_view.test.mjs（滑鼠指的地面點＝送進模擬的瞄準點、震動不影響瞄準、three.js 投影＝純函式、小框預覽的大小與拉近（#48）、換房時貼圖集超過上限清掉重畫（#49））、hd2d_scene.mjs＋hd2d_scene.test.mjs＋hd2d_scene/scenes.json（場景描述的快照：暮穗林戰鬥、裂冠、敵人多的熔脊、商人房、幻膚／獵人房；多人客端另一個檔 hd2d_scene/coop.json（#48：客端的觀看世界、跟房主同一刻一致）；--write 重寫；另測腳底排序、武器前後、每種會動的東西都是立牌、暖好的貼圖集 0 上傳）、hd2d_atlas.test.mjs（貼圖集）、hd2d_telegraphs.test.mjs（預警的形狀＝判定、貼地網格的外框在判定的邊上、進度、出現與收掉的時機跟舊畫面逐 tick 一樣、蓄力範圍＝放開的判定、環形）、hd2d_overlay.test.mjs（覆蓋層：空中的點投影＝three.js、血條錨點＝敵人頭頂投影（移動、縮放、震動都不漂）、傷害數字的壽命與顏色、每次一樣、互動提示、頭上記號的接口、畫到畫布）、hd2d_rig.mjs（假的視窗、畫布、後端）、hd2d_surfaces.test.mjs（#63 逐邊表面分類：每種分類的樣子、橋與階梯、建景物不碰模擬）、hd2d_placements.test.mjs（#39 擺放工具：碰撞器換算、分類、去重、已提交的三區擺放資料）、hd2d_scene_theme.test.mjs（#39 場景主題的登記、注入的主題真的被用、地形貼圖釘在搬之前的數字）、hd2d_zone_rules.mjs（#39 各區共用的場景規則 zoneRuleTests＋看畫面的幾何工具）、hd2d_zone_ink.test.mjs（#39 靛痕庭：共用規則、擺放、石燈籠的光、墨柱與石盆、兩位首領、手做房間、畫風）、hd2d_zone_darkcave.test.mjs（#40 礦潮穴：共用規則＋重做的深坑、岩壁高度與基準面、大石、構件、Stal 的分類、礦晶的光、掛在洞頂的不畫、礦架與鐵籠、三個地標、首領房、畫風）、hd2d_zone_snowmountain.test.mjs（#42 霜燧峰：共用規則＋冰湖、裂縫、大石、架子、構件、擺放的種類、名字分錯的不畫、冰晶冷光、冰岩冠與避風牆、冬王、舊房間、冷色畫風）、hd2d_zone_kilnridge.test.mjs（#41 熔脊：共用規則＋重做的熔溝、岩脊高度與基準面、大岩堆、照擺放資料放的種類、Distortion 不畫、熔溝底不放、大岩堆切塊、三個地標與讓開、只有燈箱發光、熔溝的貼圖、首領房、舊房間、同一個畫風）、hd2d_zone_sky.test.mjs（#43 風桅群島：共用規則＋地形照補充包（基準面往下、往上的牆、空隙只有深處的雲、架子）、大岩、樹不長在石頭與磚牆上、樹是這一區自己的、拱廊石柱整根、星石、地標、暮織者、舊房間、畫風）、hd2d_zone_despair.test.mjs（#44 寂鐘原：共用規則＋立牌與石塊的預算、擺放（大石壓進地形、牆與石台是 3D 石塊、靠地板的擋路物件都畫）、石塊不擋路不擋角色、地形照補充包（北東西高、空洞、架子）、植物是這一區自己的、貼圖不是磚縫、地標站得住、裂冠地龍、舊房間、畫風）、hd2d_zone_pivotlight.test.mjs（#45 樞光庭：共用規則（minRooms 3）＋地形照補充包（虛空、往上的牆）、終局島的平台邊、虛空的方石柱、大石堆壓進地形與架子、開口環的石台、終局刻度柱、擺放資料換樣子、刻度柱、小洞、門廊、三誓斷界者、舊房間、畫風）、hd2d_zone_special_arenas.test.mjs（#45 五間特殊首領房：每個障礙都有立牌、補滿、光、霧、草叢顏色、首領、地形照決定 24–26、出口傳送門站在平地上）、hd2d_primus_flow.test.mjs（#45 新畫面演得出三誓斷界者的轉階、拋離的刃、適應球、白幕、門檻、光柱與提示、結局）、hd2d_room_obstacles.test.mjs（#59：起點房的營火／火盆、每個小洞都有東西、有 relief 的區障礙物腳底在地板高度、暮穗林 0182 的樹）、hd2d_retired.mjs（第六輪退役的舊外觀測試：名稱與原因，各區測試檔用 retire() 拿掉）、hd2d_ambient.test.mjs（#61：螢火蟲、光、靈薄獄、光柱跟 1.10 對照）、hd2d_scene/zone_<主題>.json（各區固定房間的場景描述基準：zone_ink、zone_darkcave、zone_snowmountain、zone_lavaland、zone_sky）、hd2d_clutter.test.mjs（#58 草叢：不用畫布的擺法跟舊畫面 buildGround 一模一樣、景物列出草叢與陽光下那幾叢、顏色照主題、進房建一次、前後順序、一個實例化網格）、hd2d_terrain.test.mjs（暮穗林每間房：地形照主題的 relief 建、北邊外緣高起來、南邊架子塞滿樹冠、視線不被擋、可走範圍＝平的、沒有破洞、樹的擺法、進房建一次）、hd2d_occlusion.test.mjs（景物蓋到英雄 → 那個立牌的淡出值慢慢降到 0.22、只蓋到敵人 0.45、沒蓋到不變、離開回到 1、多人每位英雄都算、只算不透明的像素）、hd2d_fx_loop_cache.test.mjs（循環特效的畫面快取：抄回來的＝直接畫的、同一幀第二個直接抄、30 格／秒、淡出不記、有狀態的不進快取）、hd2d_fx_hold.test.mjs（一次性特效照 30 fps 畫：畫一幀抄一幀、新的第一幀畫、單雙錯開、播完清掉、新畫面預設打開；#53）、hd2d_fx.test.mjs（特效擺法：貼地的大小與方向＝判定、沒有假斜視壓扁、投射物本體、持續增益跟著英雄、暫停不重畫、大特效不被切掉；拆成兩層：每一塊各擺各的、地上那一層成真的圓、立起來那一層在地上之上、身後／身前兩層）、hd2d_rig.mjs（假的視窗、畫布、後端）；特效擺法的登記：fx_placement.test.mjs（每個用到的特效都有擺法、寫錯指出是哪個、配方的 place）；光影與後製：hd2d_light_post.test.mjs（畫面回饋跟 1.10 逐 tick 一樣、光源清單、景物的影子、景深焦點＝英雄、戰鬥範圍不糊）、hd2d_light_split.test.mjs（#51：特效的光那一半在自發光那一層、顏色那一半受光；合成與泛光的算法同 1.10）、hd2d_settings.test.mjs（景深、影子開關的預設、存檔、立刻生效）；房間物件與特殊記號：hd2d_room_objects.test.mjs（每種房間物件都是真的畫出來的立牌、互動提示對上、房門／出口／傳送祭壇的特效跟著狀態、幻膚／獵人／小頭目／靈薄獄／心錨的記號、循環格數有上限、浮空字與迷惘邊緣）；
                           HD-2D 全部技能對照頁的項目清單：hd2d_fx_page.test.mjs；多英雄：multi_harness.mjs（建多位英雄的房間、嚴格模式）、multi_hero.test.mjs；敵人的動作狀態（外觀翻新；含多人客端的姿勢）：enemy_anim.test.mjs；稽核修正的回歸測試：run_save_fixes.test.mjs（清房後存檔、迎接波、商人、拆解數字）、audit_sim_fixes.test.mjs（再按、暫時護甲、不可阻擋重疊、換配裝）、enemy_interrupt.test.mjs（敵人招式被打斷的善後、轉相）；小頭目特技：miniboss_effects.test.mjs（每種特技＋全部候選怪 × 5 種特技的實戰）；多人的一局：coop_run.test.mjs；首領登場鏡頭對到首領：boss_intro_camera.test.mjs；合作規則：coop_rules.test.mjs；敵人的範圍攻擊打到範圍裡的每一位英雄：coop_enemy_hits.test.mjs；房間之間的星座／精華效果算在對的玩家身上：coop_player_effects.test.mjs；給隊友的記憶效果（護爐境、伊芮的治療、葉旋步、蛇紋祝禱、淨域、勵嘯、淨泡、綻芽接、分光、嘲諷）與魂燈各自消耗：coop_ally_effects.test.mjs；持續型增益的身上特效（配方看的模擬狀態真的存在、不疊加、用掉／倒下就收）：buff_fx.test.mjs；單次致命傷害保護：one_shot_protection.test.mjs；指引祭壇的回復圈：guidance_burst.test.mjs；個人檔案數字、再按的等待、scout、穹頂半徑：profile_recast_scout.test.mjs；迴避＝不可碰撞：uncollidable.test.mjs；星座照補充規格包（2026-12-04）：stars_generic.test.mjs（通用星）＋ stars_aurbis／stars_cethusk／stars_lacmist／stars_nacves／stars_yub.test.mjs（各角色星）；被動升級：identity_level.test.mjs；所有角色迴避＝移動方向：dodge_direction.test.mjs；蓄力記憶的放出範圍（預覽＝真正的判定、不改模擬）：charge_preview.test.mjs；事件挑哪條特效配方（夢塵石／金礦石破碎、預設查表、分派與子模組不能有純轉發分支）：event_fx.test.mjs；隊友震動與預警後援：mate_feedback.test.mjs；同步：net_snapshot.test.mjs（含「每個記憶施放後狀態裡沒有實體物件」）、net_core.test.mjs（共用 net_harness.mjs）、net_lobby.test.mjs、net_predict.test.mjs（逐技能量測預演準不準＋預演的連線流程）；聲音：audio_slots.test.mjs（清單與檔案、選曲）、audio_events.test.mjs（每個事件都有對照、每隻敵人有肉質、自己／隊友分開、event_sites 沒過期、首領招式、技能特效聲）、audio_mixer.test.mjs（同時發聲上限）
docs/                      PROGRESS、PLAN、HD2D（畫面改成 HD-2D：使用者的決定、規格包與現在畫面的事實、進度；HD-2D 工作先看）、hd2d/（HD-2D 每階段的施工筆記：S1_UPDATE_DRAW_SPLIT＝第 1 階段把舊畫面的更新狀態跟畫一幀分開，搬了哪些狀態、踩過的坑、怎麼在瀏覽器檢查；S2_SKELETON＝第 2 階段新畫面的骨架；S3_ATLAS＝第 3 階段貼圖集：什麼整格快取、上傳怎麼證明、效能拆解的定義；S4_DUSKHUSK_TERRAIN＝#32 暮穗林的地形與景物（規則、量測、踩過的坑）；S5_TELEGRAPHS＝#33 預警畫真正的判定形狀；S7_OVERLAY＝#37 覆蓋層：做法、記號表的接口（給 #38、#47）、踩過的坑、怎麼檢查；S8_LIGHT_POST＝#36 光影、景深、泛光、霧與設定開關（做法、腳底規則、量測、踩過的坑）；S9_OCCLUSION_FADE＝#46 景物擋住角色時淡出（判斷、平順、兩次畫、為什麼暮穗林很少遇到）；S6_FX_PLACEMENT＝#34 特效的擺法：做法、要拆兩層的混合型清單、上傳與效能、踩過的坑；S12_FX_COMPARE＝#35 全部技能的對照頁與拆成兩層：兩種做法、成本、適用範圍、試過沒採用的；S11_CAMERA_FX＝#47 運鏡、震動與縮放：震動換算、瞄準、黑邊與字卡；S10_ROOM_OBJECTS＝#38 房間物件與特殊記號：逐項清單、做法、64 個立牌的坑、效能；D1_ZONE_RECIPE＝#39 區域場景的固定做法（#60 改寫成高起來的邊緣；加一區的步驟、做法、坑、量測）；R1_RAISED_TERRAIN＝#60 高起來的邊緣、3D 地形與大石（暮穗林＋靛痕庭的樣本：做法、使用者先看哪裡、數字、外觀的旋鈕）；R2_SURFACE_CLASSES＝#63 補充包 V2 的逐邊表面分類與構件（分類 → 樣子、決定、數字）；R3_DARKCAVE＝#40 重做礦潮穴；R4_FROSTFLINT＝#42 重做霜燧峰；R5_KILNRIDGE＝#41 重做熔脊；R6_WINDMAST＝#43 重做風桅群島；R7_HUSHBELL＝#44 重做寂鐘原；R8_PIVOTLIGHT＝#45 重做樞光庭與特殊首領房（各區：分類 → 樣子、決定、數字；舊做法的筆記是 E1–E4）；E1_DARKCAVE＝#40 礦潮穴的場景（樣子、不畫的東西、踩過的坑、量測）；E3_FROSTFLINT＝#42 霜燧峰的場景（樣子、名字分錯的、踩過的坑、量測）；E2_KILNRIDGE＝#41 熔脊的場景（樣子、不畫的東西、踩過的坑、量測）；E4_WINDMAST＝#43 風桅群島的場景（樣子、浮空的物件、踩過的坑、量測）；E5_HUSHBELL＝#44 寂鐘原的場景（四種房間、效能的做法、不畫的、踩過的坑、量測）；E6_PIVOTLIGHT＝#45 樞光庭與特殊首領的場景、三誓斷界者的流程畫面（樣子、做法、踩過的坑、量測）；F8_ROOM_OBSTACLES＝#59 房間自己的障礙物；F9_FIREFLIES_SHAFTS＝#61 螢火蟲與光柱；S13_PERF_PASS＝C 段收尾的效能優化：node 的量法、找到的原因、循環特效快取、解析度與後製的決定、試過沒採用的、量測數字；P1_MP_BOX_TITLE＝#48 多人客端、圖鑑與大廳的小框預覽、標題（小框模式、同一間房沿用地面、成本與資源量測）；P2_PERF_FINAL＝#49 效能收尾（最終數字、長時間遊玩的貼圖集上限、進房）；V1_MEASURED＝第六輪照全房間視覺包量測的地形與擺件（資料、規則、決定 35–41、測試、工具、還沒做的）；v6_room_checklist.csv＝249 間的檢查表；R9_REVIEW_FIXES＝2026-12-09 審查修正（每一項改了什麼、證明、數字）、R9_HEADER_DETAILS＝縮短的新檔檔頭原文）、ARCH_REVIEW_2026-12-08（架構整理：八個候選、一輪一個的做法、順序與進度、每份規格的固定條件；架構工作先看）、arch/（架構整理每一輪的施工筆記：R1_TEST_ARENA＝第 1 輪測試場地的票、盤點、分批名單、風險；R3_EVENT_CATALOG＝第 3 輪事件目錄的票、盤點數字、消費者在哪、對不上的名單、風險、三份快照怎麼用；R3_EVENT_INVENTORY＝自動產生的事件盤點（每個事件的欄位、沒發出過的名稱）；R2_FX_FACTS＝第 2 輪特效事實的票、使用者的決定、盤點、手寫畫面的位置、風險、快照與對照頁怎麼用、「改之前」的圖的清單）、FX_AUDIT_2026-12-04（特效跟判定大小不符、非 pixelfx 畫法的第二輪稽核：只回報）、RENAMES_2026-12-04（記憶／精華改名對照）（含「多人合作」階段 M0–M7 與延後清單）、VISUAL_STYLE（外觀翻新：風格樣板、做法紀錄、使用者的決定；外觀工作先看）、VISUAL_UNITS（外觀翻新逐項紀錄：60 個敵人／首領的舊圖尺寸、招式、動作樣式、狀態；最後一節＝V4 驗收紀錄）、MULTIPLAYER_STATUS（多人現況總覽，接手先看）、MULTIPLAYER_HANDOFF（多人開工指引；第 6 節＝2026-12-01 逐題確認的決策、現況調查、網路查證）、HITBOX_FX_AUDIT（打擊判定 vs 特效稽核，2026-12-04，證據圖 docs/img/hitfx/）、GAME_AUDIT（全遊戲稽核；最後一節＝2026-12-03 第二輪：已修的、還沒修的 bug、規格不符、視覺問題）、ENEMY_MOVES_AUDIT（小頭目與小怪的招式對照規格：小頭目已做完、小怪的差異清單待修）、ARCHITECTURE、ACCEPTANCE、NUMBERS_REFERENCE、CONTENT_RULES（新增內容規約）、DAMAGE_RULES（傷害規格）、BATCH_GUIDE（批次補齊規則）、batches/（各批次交接）、
                           ZONE_PACK_GUIDE（區域包規則）、ROOM_LAYOUTS（原版房間佈局）、zones/（各區域包交接）、spec/（含 INK_ZONE.md 靛痕庭規格摘要、LOOPS.md 週目與難度成長、LIMBO.md 靈薄獄、COOP.md 合作模式規格摘要）、AUDIO_REQUESTS（需要音效工作配合的事項）、AUDIO（自動產生：每個聲音在哪裡觸發）、agents/（給工程技能讀的設定：issue-tracker.md＝issue 放 GitHub、triage-labels.md＝triage 標籤、domain.md＝GLOSSARY／ADR 的閱讀規則；見最後的「Agent skills」）
assets/img/heroes/         角色形象圖（8 位，600×900 JPEG；原圖在使用者的下載資料夾；個人檔案用）
assets/audio/              音檔（ElevenLabs 生成）：sounds.json＋sfx/（音效）、music.json＋music/（背景音樂；.ogg＋.m4a）；README 有全部鍵、槽位、製作步驟與來源
```

## 硬性約束

- 模擬裡**禁止** `Math.random()`、`Date.now()`、`performance.now()`；用 `src/sim/rng.js`。顯示層用自己的亂數。
- 改變遊戲時序的東西（hitstop）放在模擬 tick 內；純視覺（震動、閃光）只在顯示層。
- 獎勵／撿取／配裝變更＝一次提交（套用＋標記＋存檔），以實例 uid 冪等。
- 玩家可見文字寫在 `src/content/locale.js`。
- 改平衡或流程後重跑 `npm test`，必要時 `npm run goldens` 並在 PROGRESS 記錄原因。

## 指令

- 啟動：`npm start` → 用 Chrome 開印出的網址（預設 http://localhost:5173）
- 線上版：<https://sces5504.github.io/Dreambound/>（GitHub Pages，來源＝`main` 分支；repo <https://github.com/sces5504/Dreambound>）。推送 `main`＝重新部署，**推送前先問使用者**。平常在 `main` 上工作（2026-12-03 起；`mp/framework` 是多人合作開發時的舊分支，已合併進 main）。**版本 1.10（2026-12-08）：架構整理第 1–3 輪已合併進 main、分支 `arch/refactor` 已刪；更新日誌寫在 GitHub Releases（繁體中文、給玩家看；標籤 `v主.次.0`）。畫面改成 HD-2D 的大改動在分支 `hd2d`：commit 只進這個分支，使用者確認可以才合併到 main；架構整理第 4、5 輪等它合併後再開新分支**
- 測試控制台：遊戲中按 `~`（先輸入 `cton` 開放完整功能；help 看指令；debug 叫出浮動選單）
- 測試：`npm test`；重生回放基準：`npm run goldens`
- Claude 預覽：`.claude/launch.json` 的 `dreambound`；**一律開 `?mute=1`（使用者要求：預覽分頁要靜音）**；截圖前 `__db.freeze(true)` 再 `__db.advance(n)`

## Agent skills

### Issue tracker

Issue 與規格放在 GitHub Issues（`sces5504/Dreambound`，公開 repo；用 `gh`）。見 `docs/agents/issue-tracker.md`。

### Triage labels

沿用預設的五個標籤（`needs-triage`、`needs-info`、`ready-for-agent`、`ready-for-human`、`wontfix`）。見 `docs/agents/triage-labels.md`。

### Domain docs

單一情境（single-context）：根目錄 `GLOSSARY.md` ＋ `docs/adr/`（第一份：`0001-hd2d-rendering.md`）。見 `docs/agents/domain.md`。
