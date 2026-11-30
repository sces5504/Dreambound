## 終局首領的配套房間與正常入口（2026-11-30 夜，背景代理）
- 使用者要求「最終boss+配套的房間做好」。交接：**docs/zones/special_primus.md「房間與正常入口」**、docs/ROOM_LAYOUTS.md「樞光庭」。
- **原版房間**：轉換器加 zone.0008 → `src/content/room_layouts/pivotlight.js`：起點 room.0057（刻度柱前庭）、門廊 room.0055（折面門廊，出口＝Shrine_PrimusDoor、disableRewards、沒有刷怪）、首領 room.0054（開口環：只留場地高度那層＋**終局區走廊平移到場地右邊**，門檻—光柱 51.98 照規格）。其他 7 區輸出逐位元組不變。`zone.pivotlight` 房間池改用它們，手做房間留在 legacyRoomPools。
- **片塊**：規格 Primus_Pizza 的朝向是 19.37°＋i×45° → 房間 `arena.sliceOffsetDeg`，arena.js 的 sliceAt／sliceCenter／sliceShape 加偏移；原版房間外半徑＋2 以外不算片塊。`zone_special_kit.js inRoom／pathable` 在原版房間看可走格（矩形房不變）。終局位置讀房間 `params.ending`（舊開口環照舊用首領資料）。
- **入口**（假設見交接）：tier 3（寂鐘原）首領清房且路線沒有下一區 → 不立刻結算；首領靈魂祭壇照常、出口照常（離開＝通關，沒有結局名），出口旁 6 格多一道「初始之夢」裂隙：F 一次要求確認、3 秒內再按 → 樞光庭起點房。樞光庭內不經地圖（3 節點同座標）：起點出口 → 門廊 → 敲門 → 首領房（`enterNode` 的 `direct`）。只打暮穗林的測試路線不受影響。
- **結算畫面**：有 `run.result.ending` 時多一行「結局・純白之夢」＋副標（batch locale）。HUD 裂隙提示。主題 pivotlight：`paintCanopy`（漂浮折面石板）、`glow: null`、ground_grid 呼叫主題 `paintFloor`（首領房同心環＋片塊接縫）。
- **測試**：新增 tests/pivotlight_rooms.test.mjs（4 項）；oath_flow 整局測試改走原版首領房；spec_rooms／zone_special 調整。`npm test` 678 通過、0 失敗；回放基準沒變（沒有重生 goldens）。瀏覽器目視：寂鐘原首領房的裂隙、樞光庭三間房、片塊碎裂、終局走廊的門檻與光柱、結算畫面結局名。
- **沒做**：起點房的設施（無人商店、升級之井、指引／昇華祭壇、神器給予者）；敲門演出（暈 10 秒、擊退、director）；起點出口的「是／取消」確認。（首領之魂甦醒提示缺的 locale 鍵已由主線補上。）
- **使用者要求先收尾（2026-11-30 夜）**：本代理在最後微調（片塊偏移與外圈截斷）時被停止；停止時 `npm test` 678 全過。上面「沒做」的三項留待之後。

## 使用者 12 項回饋（2026-11-30 夜，主線）
- 使用者決定：合綴雙頁／未綴雙頁照規格（約每秒 9% 最大生命）。
- **測試控制台**：`clear`（直接通關目前房間：取消待生成、殺光、其餘區段標清除、照常清房；首領房要首領已出現）＝encounter.js forceClearRoom；`nocd`（world.devNoCd，hero.js 每 tick 清 Q/W/E/R 冷卻、補滿充能）；原本的「清空控制台」改名 `cls`。浮動選單多 nocd／clear 按鈕。
- **種子**：原本 ui.js 只在開網頁時骰一次 → 同一次開網頁連玩每局同一張圖、同樣掉落（使用者每局都拿到黯雷）。改成每次進選角都重骰。黯雷機率本身正常（2000 種子：第一個記憶 1.05%、前三個 4%）。
- **圖鑑**：換選取不再跳回最上面（ui.js show() 依 `data-keep-scroll` 保留捲動位置，離開去看預覽再回來也保留）。
- **首領之魂**：照規格 Shrine_BossSoul（EditSkillShrine）＝玩家自己選升級哪件（記憶 +1 級、精華 +80 品質）。瀏覽器 session（`chooseBossUpgrade: true`）按 F 打開編輯面板，按「升級 +1／+80」立刻升級並爆出金幣夢塵與專屬掉落；測試／機器人照舊加權隨機（回放不變）。
- **設定**：Esc → 設定（src/ui/settings.js，localStorage `dreambound.settings`）：鏡頭震動 輕 0.4／正常 1／重 1.6（renderer.setShakeScale，只影響顯示）、音效音量。
- **鉚影**：普攻刀光蓋滿打擊範圍（k 0.75→1.12，重擊多一道大刀光；判定範圍仍是規格 3 格 60°）。交鋒：HUD 圖示依型態換（衝刺型紅交叉刃、旋轉型藍旋環；規格星座 BlueFormOnly＝旋轉型是「藍」）；特效分型態上色，旋轉型改成自製 `custom/blade-cyclone`（俯視繞身一圈多的旋斬，大小＝r4.3）＋準備時藍光收束。
- **斷風進**：模擬本來就是一次補滿（測過：3 次 → 12 秒後 3 格全回，規格回復 999）；HUD 原本有剩充能時不顯示倒數，現在用小字顯示「多久全部回來」。
- **霜噬印記**：按下時不再播冰刺（ice-spikes 還是禁用的側視特效），強化普攻打中才爆霜花＋冰色火花。
- **凜冬獵王旋風**：新事件 `enemy.whirl`（整段 4 秒跟著首領的冰渦＋雪片）與 `enemy.whirlTick`（每 0.25 秒判定一道 blade-cyclone，大小＝r4.35）。
- **定星射**：原本 lightning/charge-up＋arcane/arcane-beam 都是側視「手上」的特效（手偏移 15,−21／−24 像素），俯視旋轉後跑位 → 槍口光球（plasma-shot，跟著瞄準）＋從槍口射出的 energy-beam（長度＝射程）。fx_player：`follow: true` 支援 `ahead`。
- **逐風幼影**：範圍命中震動 ×0.3（`ENEMY_FX[id].shake`，area_hit_fx 讀）。
- **之後再做（使用者：詳細 audit 晚點）**：特效時機／持續／位置的全面盤點（A 按下就播成效、B 持續攻擊沒有持續特效、C 側視手部偏移造成跑位）；盤點代理已停止，沒有產出檔案。已知：melee/thrust 也有手部偏移（HY −20），所有用 thrust 的配方都偏上約 1 格。

## 整合收尾（2026-11-30 晚，主線）
- **全部背景代理完成**：記憶／精粹 6 組（178 項：34 符合、140 修正、4 部分未完；各組 docs/batches/required_audit_a–f.md）、終局首領三相流程（docs/zones/special_primus.md）、房間佈局（docs/ROOM_LAYOUTS.md）、統一特效（docs/FX_PIPELINE.md）。
- **測試**：goldens 已重生（舊回放腳本在新的分區段房間裡會卡在「現在不能選路」）；672 通過、0 失敗。
- 主線修正：房內被地板包住的不可走區（導航網格的洞）原本畫成純黑 → ground_grid.js enclosedMask 用區域樹冠／岩柱填滿；星座「附咒射」改回規格（逐隙射子彈觸發攻擊效果，強度 0.15）。
- 瀏覽器目視：暮穗林規格房（多區段、樹叢障礙、門）、戰鬥特效（pixelfx）、圖鑑地圖分頁（小地圖）、首領點招式演示；無錯誤。
- **使用者已決定（不用再問）**：精華品質顯示照舊；終極技能維持時間冷卻；不可碰撞顯示同無敵；技能不給自身減速／移動鎖。pixelfx 限定範圍只有攻擊、記憶、精粹的特效；白色轉場等其他畫面沒有限制。
- **待處理／待使用者決定**：
  1. 合綴雙頁／未綴雙頁：非綴頁持有者每次邏輯更新 10% 機率扣 1.5% 最大生命（規格明說不乘 dt）；本作 60Hz → 約每秒 9% 最大生命。規格沒寫邏輯更新頻率，維持照規格、等使用者決定。
  2. 暮雨按鍵放開才發射（需要輸入層的放開事件＋命令格式）；環羽羽毛跨房保留（身份槽沒有 uid）；蛇紋祝禱 ×1.4 大小。
  3. 循刻：規格是冷卻倍率「相乘」，共用 cooldownMultiplier 是「相加」（影響所有冷卻來源）。
  4. 三組代理各自寫了 lockCooldown 類輔助函式（memories_epic_legendary_a、heroes_more_b_util、memories_rare_b_kit），之後合併到 skill_common.js。
  5. 規格房間：側路／教學／樞光庭房未轉換；高度（坡、橋）沒用；門雙向關；首領前廳省略。房間變大、每房 2–3 段戰鬥，一局長很多，平衡未調。
  6. 終局首領：結算畫面仍是通用勝利文字（沒顯示結局名）；結局區域在競技場內重建（規格在同房遠處）。
  7. 品質盤點 docs/QUALITY_AUDIT.md 其餘項目（首領死亡慢動作與推鏡、預警依元素配色、特殊首領動作姿勢、受擊姿勢、音效與音樂、設定選單、手把、教學、隱藏首領入口、結局…）。

## 統一特效管線（2026-11-30，背景代理完成）
- 所有攻擊特效（普攻、記憶、精粹、敵人與首領招式、投射物本體與命中、受擊、死亡）改成同一套：資料 `src/content/fx_recipes.js`（EVENT_FX／HERO_FX／PROJECTILE_FX／AREA_FX／ZONE_FX／ENEMY_FX／MIRAGE_FX／SKILL_FALLBACK_FX）＋播放器 `src/render/fx_player.js`。詳細：**docs/FX_PIPELINE.md**。
- 刪掉 vfx.js 的 slash／thrust／beam／ring／impact／burst／decal 與粒子、焦痕；閃電鏈 transientChains／drawLightning；draw_world 的幾何投射物（只剩影子）。vfx.js 只剩預警與傷害數字。非攻擊的事件（撿取、升級、祭壇、房間修飾器）也一起改成配方。
- 自製 pixelfx 介面模組 `src/render/fx_custom/`：bolt-link（兩點閃電）、energy-beam（可調長度光束）、crescent-wave（飛行斬波）。
- 死亡、閃現、狀態特效用**敵人自己的精靈**當 pixelfx 的身體（fx_player.actorOf ← draw_world.spriteOf）：依區域燃盡／墨散／碎晶／燒灰／凍碎／魂升，首領瓦解。
- 新接上的事件：enemy.dash／jump／stalk／camo、boss.roar、lava.roar／breath／shield／shieldBreak／ground／chain、lampseer.stage、ink.spear、wall.slam、spin.end、summon.spawn、hero.spawn、dust.gain。
- 修正：pixelfx 鏡像刀光的角度（dir + π − 偏移）；pixelfx 碎石預設紫灰改土色。
- 測試：新增 tests/fx_recipes.test.mjs（名稱存在、禁用特效、身體類要 actor、render 沒有舊 vfx 呼叫）。全跑剩 7 個失敗都是房間佈局改動造成的回放基準（需要 `npm run goldens`，本代理沒有重生）。
- 還沒做：首領死亡慢動作／推鏡；預警依元素配色；mirage_fx 的聖庇連線與腳下色環仍是 canvas 線條（狀態標記，不算特效）。

## 房間佈局照規格（2026-11-30，背景代理完成）
- 7 個一般區域的房間池換成規格包原版房間 179 間（`room.spec_<房號>`，起點 7／戰鬥 134／商人 31／首領 7）；舊手做房間保留（舊存檔、圖鑑敵人預覽 `legacyRoomPools`）。詳細：**docs/ROOM_LAYOUTS.md**。
- 轉換器 `tools/import_spec_rooms.mjs` → `src/content/room_layouts/`（導航多邊形圖洪水填色、0.5 單位可走格、錨點、區段多邊形、房門方盒、寂鐘原傳送祭壇）。
- 模擬：可走格碰撞（world.js moveEntity／keepOnWalkable）、投射物撞深處的牆、BFS 流場尋路（敵人 walkToward、機器人）、區段戰鬥（進區段開戰關門、每區一組波次 `withSectionWaves`、全部清完才清房）、出口按 F。
- 畫面：`ground_grid.js`（主題地面＋邊界樹冠）、`room_fx.js`（房門／出口／傳送 pixelfx）、lighting 出口光；HUD「F 離開」。圖鑑「地圖」分頁依區域分組＋原版房間小地圖（`ui/room_minimap.js`）。
- 測試：新增 tests/spec_rooms.test.mjs；改了 flow（(10,10) 改成可走點）、stars_hooks（走進區段改用機器人 passive）的矩形房假設。**回放基準要重生**（`npm run goldens`：full_run_seed16、riposte_route_seed7 與 assets 重播會變；試錄兩個案例都能玩到結算且重播一致）。
- 假設與還沒做的列在 ROOM_LAYOUTS.md（鏡頭角度固定 0、首領前廳去掉、單向門沒做、支線／教學房沒轉、大房間的平衡沒調）。

## 目前狀態（2026-11-30，最新規格包：記憶／精粹、房間佈局、圖鑑、特效）
**使用者這輪要求**：最新規格包（`game_spec_pack 2`＝`game_spec_pack`，11-30 更新）把記憶、精粹做好；房間佈局照規格；圖鑑看不同地形房間、點首領看各招式；列出遊戲還缺什麼（目標 3A 商業品質）；首領扇形攻擊打下來沒特效必須處理；其他特效／打擊感不達標的列給使用者決定。
**使用者新規則**：**所有特效只能用 pixelfx（src/vendor/pixelfx），不要自製**（記在 memory）。使用者問「所有特效（記憶、精粹、攻擊、敵人）是不是統一作法」→ 答：不是（記憶／精粹走 skill_fx 配方＋自製粒子；敵人只有靛痕庭用 pixelfx，其他區域是自製塵土／環／光束；普攻刀光、投射物、死亡都是自製）。提議統一成一套 pixelfx 配方系統，**等使用者決定**。
- 規格包差異：11-29 之後只有終局首領（OATH_*.md、oath_flow_parameters.json、BOSS_PRIMUS.md）和必做清單整理是新的；敵人規格在區域包代理開工前就有。
- **扇形攻擊特效**（完成）：`src/render/area_hit_fx.js`（pixelfx：sword-slash＋鏡像刀光、ground-slam、元素圈），event_fx `area.hit` 與預警到期（visualOnly）都接；area.hit／telegraph 帶 element。pixelfx 鏡像（flip）是先鏡像再旋轉 → 角度要多加 π。
- **品質盤點**：`docs/QUALITY_AUDIT.md`（12 項特效／打擊感問題給使用者決定＋還沒做完的東西清單）。
- **圖鑑點招式看演示**（完成）：`src/run/codex_preview.js`（預覽世界、7 種情境、findEnemyMoves 背景模擬找每招第一次出現），main.js `actions.enemyMoves`／`previewMove`（重建同情境、快轉到出招前 0.6 秒），screen_codex 招式列可點（▶），重現不了的灰掉。首領 163 招中 109 招找得到（其餘要相位轉換等條件，三誓斷界者等代理做完再看）。特殊首領招式補名在 enemy_codex_text.js。
- **背景代理（進行中）**：
  - 記憶／精粹逐項核對 6 組（指南 docs/REQUIRED_AUDIT_GUIDE.md、工作表 docs/required_content_worklist.json＝tools/required_content_worklist.mjs）：A skills.js＋三角色技能檔、B heroes_more、C heroes_more_b、D memories_common_rare_a＋rare_b、E memories_epic_legendary＋essences.js、F essences_common_rare＋epic_legendary。結果寫 docs/batches/required_audit_<a–f>.md、tests/required_<a–f>.test.mjs。
  - 終局首領三相流程（OATH 五份契約）→ tests/oath_flow.test.mjs、docs/zones/special*.md。
  - 房間佈局照規格（導航網格→可走格、出入口、戰鬥區段、房門、尋路、地面畫法、圖鑑房間瀏覽）→ docs/ROOM_LAYOUTS.md、tests/spec_rooms.test.mjs。試做：room.0156 可走區 51×18 單位（遊戲原本房間 16×12），導航網格座標＝房間座標。
- **使用者決定統一所有特效**（「Yes, unify all」）：規格 docs/FX_PIPELINE.md（一份配方資料表 src/content/fx_recipes.js＋播放器 src/render/fx_player.js；vfx.js 只留預警與傷害數字）。使用者補充：要有變化、依說明做、手繪可以但要和 pixelfx 風格品質一致。已完成（見最上面「統一特效管線」）。
- 代理都完成後：整合審查、`npm test`、`npm run goldens`、瀏覽器目視、更新本段。

## 暫停點（2026-11-29 晚，使用者要求暫停並記錄）
- **6 個區域包全部完成**：礦潮穴、熔脊、霜燧峰（tier 1）、風桅群島（tier 2）、寂鐘原（tier 3）、特殊首領＋樞光庭（tier −1）。交接文件 docs/zones/*.md（special_*.md 每個特殊首領一份）。
- 特殊首領：三誓斷界者（樞光庭 開口環，18 招、轉階／適應／狂暴、純白之夢結局旗標）、晝蝕雙相者（Polaris）、暮顎吞誓者（Maw）、空殼巡獵者（Obliviax）、無晝引路者（Erebos）、曙核守望者（光元素）。**特殊首領的代理程式我沒審查**（只看它們的測試與報告）。
- 主線已接：特殊首領房 params.specialBoss → 遭遇換首領；spawnBoss 用 params.arena.center；zoneOrder 排除 tier<0；disableRoomModifiers；控制台 `fight <首領>`（roomEntry.devFight）、`zone <區域id>`。
- **測試**：goldens 已重生；最後全跑 466 通過、0 失敗（含 devFight 修正）。
- **還沒接（下次接手清單）**：
  1. 特殊首領的正常入口：寂鐘原首領後的「初始之夢」裂隙 → 樞光庭（advanceZone 覆寫，資料在 zone.pivotlight params.entry）；末日之口→Maw、獵人綁架→Obliviax、渡鴉／暮星織者 51% 介入→Erebos、輝光碎片→光元素、Jonas 房→Polaris（各 docs/zones/special_*.md）。
  2. session 結算：world.flags.ending==="pureWhiteDream" → 純白之夢結局；Polaris 戰後流程、Maw 祭壇旗標。首領靈魂祭壇：三誓／暮顎／雙相不出，其他隱藏首領獨特獎勵機率 1。
  3. ground.js 呼叫主題 paintFloor（樞光庭 8 片場地目前沒畫成環）；screen_map 特殊 3 節點座標重疊；樞光庭門廊門（params.primusDoor）。
  4. autopilot 依 e.hittable 過濾；平衡：機器人完整 4 區 0 勝（首領打到約 25% 才倒），數值照規格未改。
  5. CLAUDE.md 檔案地圖已有區域包的總說明，各 zone_*_*.js 細檔只列在 docs/zones/*.md。
- 使用者待回覆：精華品質要不要顯示成「%」。

## 目前狀態（2026-11-29，第 5 輪回饋＋敵人／首領／地圖）
**使用者這輪要求**：9 個小改動＋「敵人、首領規格都已補好，確認有讀到，然後把敵人、首領、地圖都做好」。另：記憶／精華的詳細能力使用者還在寫，**先不要改行為**；只確認讀到必做清單（之後會叫我照規格重做）。
- **必做清單**：規格包 `REQUIRED_CONTENT_CHECKLIST.md`＋`portable/required_content_manifest.json`（123 記憶＋55 精華）。178 項全部已在遊戲裡（依 sourceRef）。**名稱改成清單的原創名稱**（93 個，只改 locale 名稱鍵與幾處說明裡的引用）；息戰露依清單 projectRarityOverride 改 common。行為沒動（使用者交代）。
- **區域包架構**（docs/ZONE_PACK_GUIDE.md）：每區三個檔（content/batches/zone_*.js、sim/batches/zone_*.js、render/zone_packs/zone_*.js），已登記：darkcave、lavaland、snowmountain、sky、despair、special。ENEMY_AI 用 handlerTable 合併；assets.js 接 BATCH_ASSETS；ground／lighting／draw_world 讀區域包主題（地面色、樹冠或 paintCanopy、場景物件 props、環境光）；小頭目修改讀敵人 params.miniBoss。
- **一局的區域路線**：`run.zonePlan = planZones(content, seed)`，tier 0→1→2→3 每層抽一區（同層依規格資源順序 specOrder），某層沒有區域就跳過。舊存檔沒有 zonePlan → 用 params.order。
- **怪物縮放改用規格公式**（difficulty.js zoneScaling：Weak／Strong／Universal 三次式、各難度 Factor），對照 INK_ZONE.md 表格數值完全一致；區域資料不再寫 monsterScale。
- **運鏡系統**：sim/cutscene.js（startCutscene：鎖英雄＋無敵、全域 AI 暫停、可略過〔空白鍵／F，距結尾 0.5 秒內不可〕、結束後 0.7 秒恢復 AI，照規格 FOREST_ROOM_ENCOUNTERS）＋render/camera_director.js（鏡頭腳本 shots、縮放、電影黑邊、首領字卡、camera.cue 推鏡）。**每個首領登場自動 3.2 秒演出**（首領 params.intro 可覆寫，長度是假設）。演出中 HUD 淡出。
- **HUD**：可再按的記憶（處理器有 recast 且 state.recastUntil 未到）金框脈動＋「再按」標籤＋剩餘時間條；精華觸發（essence.proc 的 kind 對精華 fx.procKind）插槽閃；持續性記憶在玩家按下之外觸發（skill.fx 或帶 slot 的命中）技能圖示閃。
- **測試控制台** `~`：help、butcher、god、tp（自由傳送／指定節點）、debug（浮動選單：記憶／精粹／資源／升級）、gold、dust、give、up、heal、zone、boss、clear。src/ui/dev_console.js＋src/run/dev_tools.js（session.dev）。
- **圖鑑**：記憶依角色分組、其他依稀有度；精華依稀有度排序；敵人依區域（tier 順序）分組、首領排該區最後；選到敵人時小框內嵌預覽（敵人不會死、英雄繞圈引牠出招，首領會播登場運鏡）。
- **地圖**：直線、不寫節點文字（滑鼠停留有完整名稱）、房間修飾器用彩色徽章（獎勵金／祭壇紫／危險紅／增益青）、目前位置金色、可前往青色；標題旁顯示這一局的區域進度菱形。
- **問使用者**：精華升級＝品質（數值 × (1+0.01×m×品質)，品質是整數、顯示沒加 %）、記憶升級＝等級；規格（LootManager、BOSS_SOUL）也是這樣。等使用者確認要不要把品質顯示成「%」。
- **區域包完成 5／6**（各自交接在 docs/zones/*.md）：
  - 礦潮穴 zone.darkcave（tier 1）：灰絨掠翼、裂岩伏爪、幽晶碎核、霧尾潛行者、沉鐘守衛；首領洞燈司祭（＋迴聲幻軀，75／50／40% 解鎖招式，熄燈獵場全場變暗）；掉魂燈精華。
  - 熔脊 zone.kilnridge（tier 1）：裂焰行者、赤縫伏蛛、熔脈立柱、赤爐重拳、燎痕追跡者；首領赤燼泰坦（立柱護盾、噴焰、隕石、困難池 PowerBomb）；掉不熄薪火。
  - 霜燧峰 zone.frostflint（tier 1）：冰棱舞者、遊離晶簇、裂牙斧客、霜徑獵手、北境鐵誓；首領凜冬獵王（登場演出中吼叫、空襲、旋風、困難池八相冰刃雨）；掉極寒中樞。
  - 風桅群島 zone.windmast（tier 2）：折光奔影、逐光巨軀、藤縛雲軀、逐風幼影、墜星核心；首領暮星織者（2/3、1/3 換相位爆炸）。
  - 寂鐘原 zone.hushbell（tier 3）：裂隙穿行獸、躍棘甲蟲、灰針翅獸、裂囊奔鼠、囊砲重獸；首領裂冠地龍（規格原創名；翻滾＋石柱、孵化器、困難池咆哮）。
  - 主線補的共用掛點：bossDrop 可掉精華（帶 quality）、branchingMap 接受 tier、繪製器 pose.armorBroken／pose.flags（e.drawFlags）、e.alpha 半透明、world.flags.darkness 暗場、killEntity 的 e.onDeath、encounter 的 ENEMY_AI.onBossSpawn、機器人略過無敵目標、主題的草叢／光點／飄落物／光柱／光池／發光點、矩形主題道具影子位置。
  - 目視修正：風桅群島中央過曝（地面與光池調暗）、雲隙的方塊雲重畫成柔和雲絮；霜燧峰雪地略調暗。
- **平衡（機器人 skill 1，9 角色 × 3 種子，完整 4 區）**：0 勝。熔脊首領 15 死、風桅 5、礦潮 4、寂鐘 3；首領都打到約 25% 生命才倒。首領生命照規格（9600／10400／9200…），傷害主要來自大招（噴焰、黑洞、冰刃）。依使用者規則不改數值；flow 勝利測試改成只打暮穗林。之後可加強機器人對新招式的閃避。
- 特殊首領代理已完成（見最上面暫停點）。原本 6 個背景代理在做區域包（礦潮穴、熔脊、霜燧峰、風桅群島、寂鐘原、特殊首領＋樞光庭）。完成後要：整合檢查、ink_zone 測試改成不假設靛痕庭是第二區、重生 goldens、瀏覽器目視、平衡跑一輪、把特殊首領的入口掛點接到共用檔。

## 暫停點（2026-11-27，使用者要求暫停）
- 幻膚（GameMod_MirageSkin，6 種怪物詞綴含妄念）由背景代理實作完成（src/sim/mirage_skin.js、src/content/mirage_skins.js、tests/mirage_skin.test.mjs），寫進度紀錄時被暫停；主線尚未目視檢查與整合審查。275 項測試全過。下次接手：先看這三個檔案、在瀏覽器確認詞綴外觀，再確認清明之星是否已啟用。

# 進度紀錄

> 每完成一個階段就更新。新對話／compact 後先讀這裡與 PLAN.md。

## 幻膚 Mirage Skin（2026-11-27，背景代理）
- **規格結論**：`GameMod_MirageSkin` 每局都有（GameSettingsManager 自動加入、DewPersistence 舊檔補上），單人機率依區域索引 0%／0.5%／2%／10%／15%／20%，索引 ≤2 的池只有迷惘、堅殼只在索引 ≥9 出現 → 本作兩區照規格幾乎看不到。
  **本作設計**：改成整局選項 `run.mirageSkin`（只有開才寫進 run；舊存檔沒有＝關），困難／夢魘預設開、選角畫面可切換；開啟時第一區用規格索引 3（10%，迷惘＋一個 tier 0）、第二區用索引 9（20%，兩個隨機、六種都可能）。房間修飾器加機率照規格（墜星／艱難戰鬥 +10%、強敵試煉 +25%、獵殺 Clamp01(0.1×(等級−3))）。要改回「永遠開」只要改 `MIRAGE_RULES.defaultOn`。
- 新檔：`src/content/mirage_skins.js`（kind "mirage"，registry KINDS 加 mirage）、`src/sim/mirage_skin.js`、`src/render/mirage_fx.js`、`tests/mirage_skin.test.mjs`（12 項）。文字在 locale.js `mirage.*`。
- 共用：生命上限 ×0.35、護盾＝原生命 ×1.75、不可阻擋；護盾破 → 幻膚消失、生命上限恢復（比例不變）、暈眩 1 秒。只對一般怪（非首領／小頭目／次級）；召喚物、純夢雕像、遙憶幻影傳 `createEnemy(..., { mirage: false })`。亂數用房間種子衍生的獨立流（沒開時不碰 world.rng，普通難度重播不變）。
- 六種：堅殼（只有護盾）、迷惘（拋物線飛彈 0.7 AD；打中給迷惘：近戰 +30／遠程 +90 層，治療 −層數%）、忘語（減速變大穿牆的球，最大生命 5%→25%；封語 3 秒＝Q/W/E/R 不能放）、重壓（1.5 秒蓄力爆開 0.35 AD；打中暈 0.75 秒）、碎岳（停下踩長條震波 0.3 AD；擊退 2 格、打碎護盾＋暈 0.75 秒）、聖庇（5.5 格內最多 8 隻怪「庇護」＝免疫傷害，7 格斷線）。
  **假設**：爆炸／震波的形狀大小（規格碰撞體不在資料裡）、遠程英雄＝普攻 rangedBasic。
- 掛點：createEnemy 結尾擲骰；stepWorld 敵方 tick `tickMirage`；combat.js（庇護免傷、護盾破碎、怪打到英雄、heal 的迷惘減少）；hero.js（封語）；run.js roomSetup `mirage` 設定、newRun `mirageSkin` 選項；select 畫面開關；HUD 狀態列（迷惘 n%、封語）；圖鑑敵人頁列出六種；`__db.mirage(id?)` 除錯。
- **清明之星**啟用（`starIgnoreDelusion`）→ 星座 305／305 全部可裝。阿瑞娜「定論」與淨域照規格解除迷惘。
- 畫面：怪物染幻膚色＋腳下細環＋頭上菱形、護盾條（幻膚色）、預警色 `mirage`（粉紫）、聖庇金色連線、迷惘飛彈拋物線、迷惘時畫面邊緣泛粉紅；瀏覽器目視過六種（換掉像人形的 hit-flash、太亮的 mana-burst）。
- 獵人（伏擊）先算獵人加成再擲幻膚；清明之星冷卻與碎岳冷卻在房內換配裝時保留。新增困難整局錄製→重播（含遭遇中重新整理）一致的測試。
- 未做：幻膚事件沒有專屬音效；機器人（autopilot.js）不知道庇護中的怪打不動、封語時不能放技能。
- 275 項測試全過；基準未重生（普通難度不受影響）。困難機器人 4 種子跑完無例外（每局約 8–15 隻幻膚怪）。

## 精華 run 層＋星座開放（2026-11-27 晨，背景代理）
- **精華跨房狀態 gem.state**：applyEssences 第 6 個參數 `gem`（uid、slot、index、state、entry）；state 依 uid 存 hero.gemState → session syncPersist（提交／清房／出房）寫回 run.gemState → heroSetupOf 帶回。御暴冠（暴擊次數）、虔信燈（層數）、同行紀・未完（擊殺數）改成整局保留。
- **清房才寫回的收穫**：world.stats.gemQuality[uid]（血契珀永久犧牲、引路針充能、同行紀成長）、world.stats.ingredients（廚藝香）→ 新檔 `src/run/gem_effects.js` applyClearGains。遭遇中重開不會重複。
- **進房／進新區**（gem_effects.js）：遠途籌替同槽另一顆 +10（第一次抵達戰鬥／首領房，重打不重複）；贈禮花售價（精華欄位 sellGold／sellPerWorld，sellValue 讀）；廚藝香料理鍋＝商人旁兩顆選項珠（source "cooking"，屬性記 run.chaos）；
  引路針：第一次裝上→詛咒「惶惶」（run.curses，最大生命 −25%，sim 與 heroMaxHp 共用 gemMaxHpMultiplier）、身上沒有了進房解除、小頭目 +50／首領 +100、滿 500 充能；引路針・滿：進房在 3–5 步外標「北極星的指引」（roommod.guiding_rift），清掉那房給獨特記憶（**本作設計**，規格是北極星首領）。
- 贈禮花破碎 → 品質 10 的黯裂扣、新 uid，事件 quiet（不在戰鬥中重建英雄）。placeHeld 保留精華額外欄位（欄位順序不變）。
- **星座開放 13 顆**（41 → 28 unavailable）：命運交易、太初之星、序亂之星、淨口之星、買賣藥香、故人之禮、敲礦、富礦、初霜、知識之書、我們的故事、金屬晶、拆祠。掛點：room_props.js（混沌選項數／金幣、雙混沌、末日之口折扣與保護、崩解夢塵；都是一行呼叫 star_effects.js）、run.js（拆解、placeHeld、首領／小頭目）。
- 新測試 tests/gem_effects.test.mjs（12 項，含 session 跨房／重打）。240 項全過；用「掛點全關」的副本比對兩個重播的存檔雜湊序列＝完全相同（預設路徑不變）。基準在途中被另一個代理重生過（召喚物）。
- 剩下：28 顆星（18 顆要改技能／召喚物處理器、迷惘、白金幣、貓、地圖迷霧、打商人、隊友、召喚物擊殺金幣）；hud.js 的末日之口 F 提示價格沒套淨口之星折扣；引路針唯一來源是昇華祭壇（傳說→獨特）；料理鍋／引路針任務在地圖與 HUD 沒有專屬圖示（用選項珠與節點修飾器名稱）。

## 收尾決策（2026-11-27）
- 星座 304／305 可裝：新增「貓之友」（商人身旁的貓，每次造訪摸一次；本作設計）、「敲竹槓」（商人房生成看不見的商人身體，每下 4 金幣、上限依等級；金幣經 world.flags.runGold 直接進 run）。只剩「清明之星」：妄念（Delusion）只出現在本作沒有的區域／模式（GameMod_MirageSkin、Primus、Polaris），沒有來源。
- **決策（本作設計，依 /goal「可依試玩調整」與使用者「平衡照規格」）**：
  - 靛痕庭維持第二區（本作只有兩區；縮放用區域索引 1）。
  - 機器人遠程改成在理想距離繞圈橫移（不站樁）；之後 6 種子：青鋒、赤砧 5/6，寒鑄、鉚影 4/6，伊芮、星屑匠、蘚語 3/6，硝徑、綴頁 2/6（31/54）。
  - 角色數值一律照規格不改。（改機器人前）6 種子實測（最佳機器人、普通）：青鋒、赤砧、寒鑄 5/6；伊芮、星屑匠、鉚影 3/6；綴頁、蘚語 2/6；硝徑 1/6（都打到靛痕庭首領狂暴後才倒，差距主要是機器人不會玩遠程）。伊芮實測中等，不加強。
  - 殉光、燼環照規格（已處理）。

## 星座收尾（2026-11-27 上午）
- 305 顆星 302 顆可裝（剩：清明之星＝沒有「妄念」狀態、貓之友＝沒有貓、敲竹槓＝商人不是可攻擊實體）。技能掛點 skill.params.star.*（沒裝星＝undefined、行為不變）；召喚物＝「盟友」（本作設計）；白金幣刷新商店（run.refreshShop）。
- **地圖迷霧**（規格 ZoneManager）：只顯示走過的、相鄰的與首領節點，其他顯示「?」虛線圈；src/run/map_fog.js（只影響畫面）。修好幾顆從來沒生效的星（收割一槍、斷鏈、火心、群護、犬群之力）。
- 260 項測試全過，基準重生；機器人 2 種子 × 9 角色 10/18 勝，無崩潰。

## 接觸表目視（2026-11-27 上午）
- 用瀏覽器把 120 個主動記憶的命中瞬間畫成 6 張接觸表（每張 20 格）逐一目視。修掉：烈陽砸（hammer-smash 轉向後變直立光柱、蓄力 spirit-flame 是高火柱）、浴陽（big-explosion 太大太亮）、霜擋與連環壁（護盾泡泡過亮成白團 → divine-shield 發光上限 0.1、羽毛泡淡化）、霧遁與影行（毒霧被拉成一條橫槓 → 暗影火焰）、凍痕（status/frozen 把英雄變成白色冰人 → 腳下冰刺）。其餘 110+ 個可讀、不擋視野。
- 盾心卸下照規格回填生命（裝備時存比例，session commit 回填）。末日之口提示價格含星座折扣。殉光照規格（犧牲可致死、陣亡時爆炸 +150%；機器人血量 60% 以上才放）。燼環照規格固定空心環（技能測試讓敵人站在環帶上）。

## 晨間再一輪（2026-11-27）
- 芒童、熔心龍改成真的召喚物（heroes_more_summons.js 擴充：stationary、hover、dieOnUnequip…），新精靈 src/render/sprites/summons.js（發光童子、熔核幼龍）。
- **特效亮度普查**：瀏覽器逐一預覽 120 個主動記憶，量命中後畫面「亮像素比例」；中位數 1.4%，只有冥衝 14.6%、巨噬 12.4%（全畫面閃白 impacts/impact-frame）→ 禁用並換掉，降到 ~2%。其餘 ≤5%。迎刃要被打才觸發（預覽無命中屬正常）。
- 首領靈魂祭壇（規格 BOSS_SOUL.md）：非最後一區的首領倒下後出現；使用＝升級一件配裝（精華依品質加權 +80、否則記憶 +1 級；規格是玩家選，本作加權隨機）＋金幣夢塵，10% 掉首領專屬記憶（森林：狂爪 skill.hysteria，zones.js bossDrop）。
- 跨房保留：永久屬性 run.permStats（歸炬 AD/AP、寒衝與積霜楔最大生命、獵首牙）；技能狀態 run.itemState（技能資料 persistKeys：屠刃 amp、金爆 mult；session syncPersist 寫回、hero.js 讀）。permStats 不觸發重建英雄（避免打斷寒衝衝刺）。
- 機器人：避開持續危險地面（world.hazards：箭雨、落地矛區）。平衡 9 角色 × 4 種子 17/36 勝，每個角色至少 1 勝。
- 目視抽查新特效（焚柱、躍光鏈、斷罪巨劍、霜暴、淵核）：無光柱、無道具圖、無長時間白屏。228 項測試全過，基準重生。
- 剩下：3 顆星缺系統（見上）、精華 gem.state（御暴冠、虔信燈）、引路針／廚藝香／贈禮花售出、精華品質變更（血契珀、遠途籌）。

## 早上驗收前的接手清單（2026-11-27 晨）
**最後一輪驗證（顯示層）**：瀏覽器跑 full_run_seed16 重播（兩區、22 房、勝利、與基準一致、主控台無新錯誤、音效啟動）；164 個記憶的預覽逐一跑 300 tick 無例外；特效配方機械篩查後禁用 19 種擋視野／畫道具／把角色變石頭冰塊的 pixelfx（BANNED_PFX）並替換；配方發光上限 0.45、一次性 >3 秒特效自動 2.2 秒淡出（skill_fx.js）。226 項測試全過。
**已照規格處理**：殉光、燼環。**決策已定（見「收尾決策」）**。
**下一步（自動迭代時依序做）**：
1. 新內容的特效目視（約 170 個新記憶／精華配方沒在圖鑑預覽過；部分召喚物攻擊光太亮遮住精靈，例如蘚語葉犬）。
2. 遠程／召喚角色的機器人（星屑匠、綴頁、蘚語）與平衡實測。
3. run 層永久加成：歸炬／屠刃／金爆、寒衝、霜楔、gem.state（御暴冠、虔信燈…）、精華品質變更（血契珀、遠途籌）。
4. 首領魂祭壇（森林首領後掉獨特記憶，例：狂爪）、獨特精華來源、引路針、廚藝香、贈禮花售出。
5. 芒童／熔心龍精靈、商人攤位數、heroMaxHp 算特質最大生命、tickCharges maxCharges 1。

## 靛痕庭＋圖鑑內嵌預覽（2026-11-27 夜）— 完成
- **圖鑑特效預覽改內嵌**（使用者要求）：選到記憶就在詳情裡的小框播放，不切畫面。main.js 第二個 renderer（createRenderer 的 box 模式），screen_codex 的 `.cx-preview` 小框。
- **靛痕庭（第二區）**：`src/content/enemies_ink.js`（5 敵人＋2 首領，照 docs/spec/INK_ZONE.md）、`src/sim/enemies/ink_enemies.js`（AI＋共用：predictHero、predictionStrength、pullTo、persistentZone、跑位）、`ink_bosses.js`（相位：死亡攔截、65% 解鎖大招、35% 狂暴；A 踏弧／聚線重印／刻輪光掃／疊掌印／裂岩列／封印崩解安全圈；B 斜鋒步／曲線掠步／束線刺／落礫錘／懸鋒／折光列陣）；zone.inkcourt（order 1、縮放用區域索引 1：HP×1.47、首領×1.488、傷害×1.389——**假設：本作接在森林後**）；7 間 ink 房（theme "ink"：靛色石板、墨漬、冷色環境光）；首領 50/50 由房間種子擲；小頭目 HP 改照規格「(基礎+1300)×倍率」。
- 機器人：會跑進安全圈、躲刻輪光掃。修了一個真 bug：指引祭壇擺在祭壇上會搶走 F 鍵（道具改避開祭壇 3.5 格、互動取最近）。
- 精靈：`src/render/sprites/ink.js`（照 ink_boss_briefs 剪影色盤）；新事件特效（enemy.blink、ink.phantom、ink.zone、boss.sweep 旋轉光楔、boss.sealStrike…）在 event_fx；renderer 新增 sustains（每幀持續效果）。
- 2 區完整一局：機器人 4 個種子 2 勝（敗在靛痕庭首領）。87 測試通過，基準已重生（原因：一局變兩區）。
- 靛痕庭修飾器完成：祈願祠（累計 5 次 → 雙首領：A 半血時 B 進場、兩者 72%，一方倒下另一方狂暴）、小魂祠（run.smallSoul 層數，普攻命中追擊，離區清除）、黑雨（combat.js）、墨擊（room_mods tick）。首領相位改在 preUpdate 每 tick 檢查（受傷當下進相位）。tests/ink_zone.test.mjs（9 項）。
- **地圖星圖風格**完成（screen_map.js 重寫＋style.css「星圖」段）：星空底、曲線連線、線條圖示、目前位置青光、首領紫菱形、圖例。只改外觀。
- 又開兩批背景代理：stars_more（角色專屬星＋剩下的通用星；擁有 stars.js、sim/stars.js、star_board.js、run.validStars）、roommods_more（其餘約 45 種房間修飾器；整合期間擁有 run.js／session.js／encounters.js／draw_world drawRoomProp／hud／event_fx）。**主線在它們跑完前不要改這些檔案。**
- 批次 stars_more 完成：305 顆星（通用 63＋角色專屬 242），264 可裝、41 標「unavailable」（缺系統）；星座盤 4 欄（含 F）、每角色上限、玩家檔案改 starsByHero。新檔 src/run/star_effects.js。已知：tickCharges 不處理 maxCharges 1（stars 用輪詢繞過）、商人只有 4 個攤位、heroMaxHp 沒算特質給的最大生命。
- 批次 roommods_more 完成：18 種修飾器（伏擊、遙憶、純夢、逆印、亂時帷、扭曲力場、星塵遍地、各種祭壇、迷憶石→墜星、混沌／腐化混沌祭壇、選項珠）；新檔 src/run/room_props.js；只在沒有的區域（15）／區域 2+（5）／缺系統的跳過。
- **整合完成（2026-11-27 凌晨）**：
  - 處理器總表改用 `src/sim/handler_table.js`（Proxy 查找時合併本體＋批次，跟載入順序無關；修掉腳本同步建局時精華處理器不存在的崩潰）。
  - 掉落稀有度照規格表（run.js LOOT_RARITY、rollSkill(high)／rollEssence(minRarity→High 表)；獨特不掉落；tests/loot.test.mjs）。
  - `src/run/run_events.js`：歸炬銷毀、赤冥槍換高稀有記憶、精華 break／consume／killProgress、永久屬性 run.permStats（heroSetup→createHero、heroMaxHp）；world.huntLevel；tests/run_events.test.mjs。
  - 殘留指引光環照規格回復強度遞減（之前恆 ×3，靛痕庭弓手打不死）。編輯面板按鈕依祭壇（升級／餵食／昇華／重鑄＋單位）。機器人：劫火隕星不炸自己。
  - 226 項測試全過，基準重生（原因：大量新內容改變掉落與地圖修飾器）。
  - 平衡（最佳機器人、普通、兩區完整一局）：9 角色 × 4 種子 15/36 勝（青鋒、赤砧 4/4；星屑匠、綴頁、蘚語 0/4——機器人不會玩遠程／召喚，人類待測）。掉落改規格表後裝備變弱是主因之一。
- **（已完成，見上）原整合待辦**：
  1. 掉落稀有度（規格 LootManager.json）：一般表 傳說 0.0125（精華 0.015）／史詩 0.135／稀有 0.3／其餘常見；High 表（高稀有祭壇、小頭目）傳說 0.075／史詩 0.35／稀有 0.575；獨特 0（只從特殊來源）。抽法：一個亂數，累積門檻嚴格小於。rollSkill／rollEssence 改用。
  2. world.flags.consumedSkills（歸炬）→ 從 run.equipment 移除；crimsonLanceLodged（赤冥槍）；essenceEvents（killProgress／break／consume／statGain）。
  3. roomSetup 傳 huntLevel 進 world（忘咆）；獵人生成標 hunter:true（獵首牙）。
  4. run 層永久加成（歸炬、屠刃、金爆、寒衝、霜楔、gem.state）。
  5. 機器人：劫火隕星別炸自己。重生基準、平衡、瀏覽器檢查。
- 批次 memories_rare_b 完成（28：稀有 11、傳說 10、獨特 7）。待整合（run 層）：**歸炬的記憶銷毀**（world.flags.consumedSkills 要從 run.equipment 移除，否則每房一次免費復活）、歸炬／屠刃／金爆的永久加成、忘咆讀 world.huntLevel（roomSetup 要傳）、芒童／熔心龍沒有精靈、rollSkill 依稀有度加權、狂爪是森林首領魂專屬掉落（首領魂祭壇未做）。已補 .r-unique 顏色。
- 批次 heroes_more 完成：伊芮 hero.iren（Aurena）、綴頁 hero.leafstitch（Bismuth）、蘚語 hero.mosswhisper（Nachia）＋召喚系統（src/sim/batches/heroes_more_summons.js，type "summon"）。已接：素材綁定、召喚物繪製、召喚物受擊不閃紅、機器人暖裂／銅芒血量門檻。待決定：燼環（規格空心環）前 3 擊改由內向外擴、伊芮單人偏弱（規格數值未改）。
- 批次 essences_common_rare（34）、essences_epic_legendary（49）完成。修好全域 bug：emit() 的資料 kind 會蓋掉事件名稱（精華、掉落、首領大招橫幅的特效／音效從來沒播過）→ 改放 subKind。贈禮花破碎改成 essence.0001；精華掉落池排除 excludeFromPool。
  - 待整合（run 層）：world.flags.essenceEvents（killProgress／break／consume／statGain）、每顆精華的跨房狀態（gem.state）、引路針、廚藝香、獵人旗標 hunter:true、寒衝與霜楔的永久最大生命、精華品質變更。
- 批次 memories_epic_legendary 完成（史詩 22 個，sim 拆 _a/_b；交接 docs/batches/memories_epic_legendary.md）。
  - 待整合：赤冥槍（CrimsonLance）的「銷毀記憶＋首領獎勵」要在 session 讀 world.flags.crimsonLanceLodged（roommods 批次完成後做）。
  - 待使用者決定：殉光（FinalExplosion）低血時犧牲不致死又必得 +150%，要改回規格（可致死）還是拿掉加成？機器人會對附近放劫火隕星把自己炸到 1 血暈 3 秒（autopilot 待調）。
- 批次 heroes_more_b 完成：赤砧 hero.emberanvil（Vesper）、星屑匠 hero.cinderloom（Yubar）＋現有四角色 6 個額外特質（本作分配）；素材綁定已加。限制：寒衝的永久最大生命只在當房（需 run 層儲存）。
- 批次 memories_common_rare_a 完成（23 個記憶；交接 docs/batches/memories_common_rare_a.md）。待目視：scifi/tractor-beam、status/petrified、spawn/shatter-death 的配方大小方向。掉落池已排除 excludeFromPool。
- 結算熟練度完成（`src/run/mastery.js`＋結算畫面熟練度條；tests/mastery.test.mjs）。批次處理器合併改成「最後合併、循環 import 時延到微任務」（避免批次檔 import essences.js 造成 TDZ）。
- 首領 pool 1 完成（`src/sim/enemies/ink_bosses_hard.js`：A 燧光步／煙返扇／合紋拳／奔燧，B 雙鋒迴手／短影移／背切影／返矛印；困難／夢魘使用——假設：規格是每輪部分區域）。投射物支援負加速度（minSpeed）。首領稱號各自（enemy.<id>.title）。靛痕庭樹冠墨色、墨漬改半透明。
- **規格內容補齊（夜間，背景代理並行）**：批次架構 `src/content/batches/*.js` ＋ `src/sim/batches/*.js`（index.js 自動合併資料、文字、行為驗證、特效配方、處理器），規則 `docs/BATCH_GUIDE.md`。7 批：memories_common_rare_a（常見 10＋稀有 13）、memories_rare_b（稀有 11＋傳說 10＋獨特 7）、memories_epic_legendary（史詩 22）、essences_common_rare（34）、essences_epic_legendary（49）、heroes_more（奧蕾娜、俾斯麥、娜琪亞）、heroes_more_b（薇絲珀、尤巴＋現有四角色剩下的專屬技能；唯一可改 heroes.js 的批次）。各批交接在 `docs/batches/<批次>.md`。完成後要做：素材綁定（新角色 heroFigure look）、掉落依稀有度加權、重生基準、平衡、瀏覽器檢查。
- 使用者睡前指示（2026-11-27 夜）：**把規格資料夾裡有的全部做進遊戲**（沒有完整行為規格就照已有的推測，自己的設計要標「本作設計」）；**地圖畫面外觀改成星圖風格**（參考圖：深藍紫星空、細線連接、圓形節點圖示、目前位置青色發光、首領菱形；只改外觀不改邏輯）。

## 第四次回饋（2026-11-27）— 完成
使用者回饋：商店不能賣、不能拆解記憶精華、記憶特效濫用同一個（聖光柱擋視野）、非斬擊卻用斬擊、要依名稱描述挑 pixelfx、預覽分頁要靜音。
- **賣出／拆解**：原本只能賣「手上」的、拆「地上」的（F/G 在真的商人房測過是正常的），配裝中的沒辦法處理。新增 run.js `dismantleEquipped`／`sellEquipped`（target：skill／essence／held），session.edit 的 `dismantle`／`sell` 操作；編輯面板每個物品有「拆解 +N」「賣出 +N」按鈕（賣出只在商人房），按一下變「確定？」再按才執行；商人旁沒拿東西時提示「按 Ctrl 開編輯面板賣出」。測試：flow「編輯模式：拆解…」「真的商人房：F…G…編輯面板賣出」。
- **特效**：光柱來源是通用架式特效（arcane/magic-circle-cast 有光柱＋holy/halo＋閃光），所有架式記憶共用。改成「特效配方」：`src/content/skill_fx_recipes.js` 每個技能依名稱與說明挑 pixelfx（可混合；at／turn／fit／life…），載入時合併到 def.fx.pfx；`skill_fx.js` 先播配方再退回通用表；投射物 `proj`（pixelfx 跟著飛並轉向）、命中 `hit`；精華 `ESSENCE_FX`（procKind 對 essence.proc）；迴刃每段改 melee/spin-slash；fx_bridge 改成按需載入＋preload＋skip＋跟隨轉向；循環特效預設 0.6 秒結束。禁用清單 `BANNED_PFX`（光柱、冰磚、moves/* 等）在 content_rules 檢查。新測試 tests/skill_fx.test.mjs（檔案存在、禁用、主特效 ≤3 個技能、非斬擊不用斬擊、精華 procKind 有事件）。瀏覽器逐一看過：霜牙（爪痕）、凝霜扇（寒風錐）、裂冰踏（地裂）、黯樁（刺＋暗影手）、燼口砲（噴火）、凜決（雷鳴環，無光柱）、斷潮（腳下漩渦）、墨釘（紫色長釘飛行）、迴刃（旋斬）、霧遁（紫霧）。
- **靜音**：`?mute=1` 網址參數；CLAUDE.md 規定 Claude 的預覽一律開。
- 87 項測試通過（模擬未變，基準不用重生）。
- 下一步：PLAN 20（墨境實作，照 docs/spec/INK_ZONE.md；區域索引採 1＝森林之後，假設）、21（角色專屬星）。

## 目前狀態（2026-11-27）— 第二版進行中（階段 6、7、8 完成；11 第一版完成）

> **壓縮後接手：先讀本節「接手清單」，再讀 docs/PLAN.md 第二版與 docs/spec/*.md。**

使用者回饋（2026-11-27）：要照規格（敵人、角色、技能／精粹）、技能可替換＋精粹插槽、鏡頭穩定、普攻不影響移動、角色更多、UI 商業級；做完沒回覆就自己繼續迭代；壓縮後要能接手。

### 已完成（有測試或已驗證）
- 階段 6：普攻／招式不影響移動；鏡頭在 tick 上跟隨＋整數像素對齊＋一般命中不震（實測 0–1 像素漂移）。
- 規格研究存檔：docs/spec/HEROES.md、ENEMIES.md、SKILL_SYSTEM.md、SKILLS_ESSENCES.md。
- 階段 7（規格敵人）：content/enemies.js（規格數值、MINIBOSS_RULES）、sim/enemies/{common,basic_enemies,riftcrown,index}.js 重寫（AI 決策週期、磐鉗、榆槌不可阻擋＋狂怒、首領普通／困難池）、content/zones.js（spawn_Forest_Default）、run/encounters.js、run/difficulty.js、sim/encounter.js（人口判斷）、mapgen 小頭目修飾器、run.difficulty。combat 測試已改規格版並通過（當時）。磐鉗精靈 paintSlatepincer、跳躍／狂怒／小頭目特效已接。
- 新檔：src/render/icons.js（程式像素圖示 iconUrl({shape,hue})）、src/render/sprites/heroes.js（九位角色外觀 HERO_LOOKS＋paintHeroFigure，**尚未接到 draw_world**）。

### 階段 8 核心已完成（Node 端，2026-11-27）
- **技能槽＋精華的資料模型與流程**（`src/run/run.js` schema 2）：run.equipment {slots q/w/e/r, gems 每槽 3, identity, movement}、run.items（節點 → 地上物品）、run.shrines、run.held、run.dust、run.rewardQueue、run.uidSeq、run.usedNodes。
  - 祭壇佇列照規格：首次 [技能,技能,無,無]、之後 [技能,精華,無,無]，房間 RNG 洗牌（onRoomCleared）。
  - F：撿最近的地上物品（1.6 格）→ 否則用祭壇（0.5 秒後掉物品）→ 否則營火／林間祠（useNode）→ 否則手上有東西就放下。G：拆解最近的地上物品（或手上的）。拿著東西時按技能鍵＝放進那個槽（不施放）。
  - 撿取規則：技能 → 自己類型空槽 → Q→W→E→R 空槽 → 全滿拿在手上；精華 → 同種合併 max(a+b,max+1) → 否則拿在手上。換下的技能掉地上；拆解夢塵公式照規格。
  - 編輯操作 `session.edit(op)`：swapSkills、swapGems、unequip、place、dropHeld（腳本可用 step.ops 重播）。
  - 每次變更＝`commit()`：紀錄＋rebuildHero＋存檔＋同步 world.loot。
- **session.js** 重寫（無 offer view）；**save.js** SAVE_SCHEMA 2、v0/v1 存檔讀取時清楚拒絕「舊版存檔（配裝系統已改版）」；validateRun 檢查配裝、插槽、地上物品、uid、loot RNG。
- world.js：world.loot（session 同步，顯示與機器人只讀）、miniBossDrops、重新整理後已清的戰鬥房直接開門；encounter.js 清房後出口不再等祭壇。
- commands.js 位元加 w=32、e=64、dismantle=128（舊位元不變）；input.js：右鍵=q、Q=w、E=e、R=r、F 互動、G 拆解。
- 機器人：用祭壇、撿物品、拿著技能放 E 槽、精華放第一個有空插槽的槽（否則拆）；施放撿來的 W/E 技能；首領放射飛彈時退到 7 格外；投射物危險判斷改成「沿飛行方向的橫向距離」（舊的角度判斷漏掉擦邊彈）。
- 測試全改新流程：flow（佇列、祭壇一次、撿取、合併、替換＋拆解＋重新整理、編輯操作、勝利／死亡、壞檔與舊版檔）、assets（只加資料的新精華 → 撿起 → 放 Q 槽 → 躍刺傷害提升）、replay（案例 riposte_route_seed7 改為 picks 刺擊＋迎刃＋先鋒、走最右路）。**33 項全過**。
- **基準已重生（2026-11-27）**：原因＝獎勵流程與存檔格式整個改版（舊 offer 流程刪除）。兩個案例都打到首領勝利。

#### 本階段的假設（規格沒寫明）
- 拿著東西時「按技能鍵＝放進該槽」；F 在沒目標時把手上的放下；走出房間時手上的自動放回地上。
- 小頭目掉落（稀有以上精華）延到**清房後**才落地：清房前不改存檔，遭遇中重開才會跟原本一致。
- 玩家換下／卸下／放下的物品標 `fromHero`（機器人不會再撿回去；存回槽時去掉）。
- 營火：回復 40% 最大生命（每個營火一次）；林間祠：付 20% 最大生命換一個稀有以上精華（掉在祠旁）。
- 抽技能池：常見技能＋本角色 Q/R 候選，排除已裝備的；精華稀有度 70% 常見／30% 稀有，品質照規格範圍取 10 的倍數。

### 階段 8 收尾＋階段 11 第一版（2026-11-27）
- **rebuildHero 修正**：保留同一個實體 id（敵人目標、追蹤彈有效）；冷卻／充能／技能 state 跟著技能 uid 走（交換 Q↔R 不重置凜決冷卻）；迴避充能不會因提交回滿；配裝 JSON 沒變就不重建（session.equipKey）。新增 2 個測試。
- **機器人重大 bug**：讀迴避充能的位置錯（skill.state.charges → 應為 skill.charges），之前機器人從來沒衝刺迴避。修正後 14 個種子全勝。
- **地上物品座標量化 1/16 格**：Node 與 Chrome 的 V8 三角函數會差 1 ulp，原始浮點座標讓瀏覽器重播的存檔雜湊不一致；量化後兩個案例在瀏覽器以同一 harness 驗證一致。
- 基準重生兩次（原因：機器人迴避修正、物品座標量化）。**npm test 35 項全過**；瀏覽器 `?replay=full_run_seed16&assets=alt`、`?replay=riposte_route_seed7&assets=missing` 都「✔ 一致」。
- **瀏覽器開機**：main.js（展示用配裝 demoEquipment、示範戰鬥新波次格式、刪 claim/offer、重播帶 picks/difficulty/ops、Ctrl/Tab 切換編輯、編輯時滑鼠留給介面）；draw_world（drawSword 用 arcDeg、祭壇依 world.loot.shrine 畫且分金／青、地上物品漂浮＋稀有度光柱、手上物品浮在頭上）；props.js paintGroundItem／paintShrineCore／RARITY_COLOR；lighting 物品光；event_fx＋sfx 新事件（shrine.appear/use、item.drop/pickup/dismantle、loadout.change、campfire.rest）；fx_bridge 0 大小畫布防護。
- **UI 拆檔重寫**（src/ui/）：ui.js 總管、screen_title/select/map/results/pause、hud.js、edit_panel.js、item_view.js、loadout_strip.js、dom.js；style.css 全面重寫（暗金面板、稀有度色、技能列 conic 冷卻、插槽菱形、說明卡）。input.js 匯出 KEY_LABELS。所有新文字進 locale.js（舊三選一字串已刪）。
  - 選角：每槽各選技能（圖示＋說明）、難度（普通／困難）、其他八位角色顯示剪影「尚未甦醒」。
  - HUD：迴避＋Q/W/E/R（每槽 3 插槽）＋被動、充能點、冷卻扇形、夢塵、地上物品說明卡（F 撿起／G 拆解＋夢塵數、同種精華顯示合併後品質）、手上物品卡（左下）、祭壇／營火／林間祠提示（林間祠寫明付 20% 生命）。
  - 編輯面板：拖曳交換技能／精華、右鍵卸下、手上物品點槽放入；以真實 DOM 事件驗證（右鍵卸下、拖曳 Q↔R）。真實 E 鍵把手上技能放進槽 3 也驗過。
- 文件已更新：README（按鍵、流程）、ACCEPTANCE（案例 1、3、5、腳本格式）、ARCHITECTURE（技能槽與精華、亂數流、存檔 v2）、CLAUDE.md 檔案地圖、assets/audio/README（shrine、pickup 音效鍵）。

### 審查後修正（2026-11-27，同日）
- 戰鬥中換裝測試（守鋒／先鋒權各一）：換裝後被動、荊環光環（延遲效果）、傷害都正常；冷卻跟著技能走。共 **36 項全過**。
- 不再假設技能在固定槽：機器人用 `skillBy(行為)` 找躍刺／凜決／迎刃；凜決架式光圈與符文圈改看任何槽的凜決。
- 常見技能與精華的畫面／音效：skill.strike（扇形、直線、圓形）、bomb.throw/explode、spin.tick、essence.proc、墨矢投射物、各技能施放音。
- rollEssence 修正：原本「常見」那一擲會抽到所有稀有度（實際稀有率約 55%）→ 現在常見 70%／稀有 30%。
- 拿著精華按到插槽已滿的槽 → loadout.denied 事件（橫幅＋音效），不再無聲失敗。
- 畫面浮字、按鍵名稱、標題按鍵說明都移進 locale.js（fx.*、key.*）。
- tools/balance.mjs 改新 API（picks）。PROGRESS 底部舊檔案地圖刪除（以 CLAUDE.md 為準）。
- 基準重生（原因：機器人找技能方式、掉落稀有度修正）。瀏覽器重播 alt 仍「✔ 一致」。
- **平衡發現**（`node tools/balance.mjs 4`）：完美機器人 100%；閃避 75% 的機器人勝率 0–25%、55% 全滅，全部死在首領。規格首領 8000 生命，但本作森林只有 6 個房間的配裝成長。

### 首領平衡＝補上規格的成長系統（2026-11-27）
- 讀規格原始碼找到漏掉的成長：**英雄等級**（Hero.cs：升級所需 floor((50+10L)·1.2^L)、上限 30；GameManager：擊殺經驗 5×類型倍率（次級 0.25／一般 1／小頭目 8／首領 16）×±10%，隨機取整；EntityStatus.OnLevelChanged：升級時目前生命加上最大生命增加量）、青鋒成長（HP +25%/級、AD/AP +2、護甲 +1）、**回復球**（Ai_RegenOrb：15% 最大生命分 6 次；機率在低血 5%／滿血 2.5% 之間內插，小頭目與首領必掉）。
- 新檔 `src/sim/progression.js`（expToNext、statAtLevel、onEnemyKilled、gainExp、updatePickups）；鈕甲標 monsterType "lesser"；run.level／run.exp（進房時記在 roomEntry，遭遇中重開回到進房等級）；HUD 等級＋經驗條；升級特效／音效；回復球畫面與光。
- **難度照規格補齊**（diffEasy/Normal/Hard/Nightmare）：新增「簡單」（敵人 HP −15%、強度 −20%、移速 −10%、攻速 −15%、首領特殊技 ×0.1、回復球 ×1.6）；困難／夢魘的移速攻速加成；延遲突刺機率＝0.35×難度特殊技能倍率；首領困難池看 hardBoss。（規格的 *FactorBeforeLoop 乘在區域索引上，森林區域 0 沒有作用，已確認。）
- 地圖加長兩層（到首領前約 7 個房間；規格森林 22 節點、玩家會多探索；**假設**）。
- 機器人：格狀 BFS 尋路（非戰鬥時，避免卡在長斷牆後）；低血撿回復球。地上物品落點推出障礙物（settleItems）。
- 平衡（`node tools/balance.mjs 6 easy,normal`）：普通—閃避 75% 機器人勝率 83–100%、55% 為 0–33%；簡單—75% 為 83–100%、55% 為 50–67%。之前普通 75% 只有 0–25%。
- 測試新增 tests/progression.test.mjs（6 項），共 **42 項全過**；基準重生（原因：等級／回復球／地圖加長／尋路）。

### 第三版：階段 13–16 主體完成（2026-11-27）
- **13 三位規格角色**：硝徑（火槍：炮芯／回響連發、燼口砲／火芯裝填、逐隙射／定星射、側掠）、寒鑄（霜杖：霜脈／蓄雷鰭、霜穹／鑄霜投、霜擋／冰拳架式、冰跡閃）、鉚影（短刃：鋒勢／風痕、交鋒／墨釘、斷潮架式／霧遁、影步）。資料 `src/content/skills_{flinttrail,rimeforge,rivetshade}.js`，處理器 `src/sim/skills/hero_*.js`、`ranged_basic.js`。外觀用 HERO_LOOKS（assets 綁 painter "heroFigure"），武器依 look.weapon 畫（槍、叉杖、短刃）。選角可切換四位角色。
  - 新增掛點：hooks.onBasic／onBasicFire／onBasicHit／onDisplace；hero.basicOverride（架式換普攻）；action.handler；attackSpeedCap（鋒勢）；critWindowUntil；basicCritEvery；hero.stealthUntil（敵人 1.65 格外不追不打，假設）；dodgeDash 路徑傷害與 keepFacing。
  - 假設：定星射／鑄霜投「按下蓄力、再按放出」（輸入只有按下）；霜擋自動蓄滿；寒鑄杖彈不彎曲；斷潮波碰撞半徑取規格一半；風痕追加傷害合併成 1.75 AD 暗。
- **14 內容規約**：`docs/CONTENT_RULES.md`（怎麼新增記憶／精華）、`docs/DAMAGE_RULES.md`（統一傷害與能力類型規格）；`src/content/content_rules.js` 在載入時檢查（icon、fx、說明、params.dmg 係數、說明佔位都要對得到資料）。舊技能全部遷移到 params.dmg（handler 與說明同源；回放基準完全不變＝數值沒動）。`skill_common.specDamage`。
- **15 統一特效**：`src/sim/skills/skill_kit.js`（strike／skillProjectile／emitFx／cast／dashAction）發 `skill.fx`；`src/render/skill_fx.js` 依技能 fx（color＋style）畫起手、範圍命中（扇形／矩形／圓）、區域、蓄力、放出、架式符文圈、瞬移、標記；sfx 對應音效。所有 43 個技能都有 fx 資料；新測試 `tests/skills.test.mjs`：每個主動技能裝進 Q 施放都要發 skill.fx 並打到敵人（抓到並修好：緋痕、迴刃沒特效、墨釘瞬移崩潰）。
- **16 詳細說明**：`src/ui/describe.js` 把 {dmg.x}／{p.x}／{pct.x}／{g.x} 換成實際數值（依目前英雄 AD/AP、技能等級、精華品質），傷害依類型／元素上色並附係數；43 個技能與 20 個精華的說明全部改成數值模板。
- 機器人：遠程角色保持距離、蓄力技能會放出。**70 項測試全過**。

### 第三版：階段 17、18 完成（2026-11-27）
- **17 圖鑑**（`src/ui/screen_codex.js`，標題「圖鑑」）：角色、記憶、精華、星座、敵人、地圖六個分頁，全部讀 content.all(kind)，新增資料自動出現。記憶與精華用 describe 顯示實際數值（精華列品質 30／100／300；星座列每個等級）；敵人顯示像素圖、生命、AD/AP、每招傷害；房間畫俯視小地圖。
- **18 星座**：`src/content/stars.js`（34 顆通用星：毀滅 16、生命 12、想像 6；規格 catalogs/stars.json 的 values）、`src/sim/stars.js`（處理器、applyStars、starValue）。每類上限照規格最大格數（6／5／3），**預設全部解鎖、最高等級**（使用者指示）。選角畫面「星座」按鈕開星座盤（`src/ui/star_board.js`），選擇存在 localStorage `dreambound.profile`，開局寫進 run.stars（存檔、重建英雄、heroMaxHp 都會套）。
  - 新增機制：combat 受傷修正 incomingMods、致命保護 onFatal、治療／護盾放大 healAmp／shieldAmp；hooks.onLevelUp；擊殺夢塵（清房寫回 run.dust）；祭壇多掉、小頭目多掉、第一顆精華升級、起始技能等級、拆解加成。
  - 尚未收錄：需要商店／金幣／混沌的星、角色專屬（彈性 F）星。
- 測試新增 tests/stars.test.mjs；**76 項全過**；基準重生（原因：run 多了 stars 欄位）。

### 第三版：18b、18c 完成（2026-11-27，使用者第三次回饋）
- **18b 特效改用 pixelfx**：`src/render/skill_fx.js` 的 PFX 表＝風格 × 形狀 → pixelfx 特效（斬擊 melee/sword-slash、暗影 double-slash、矩形 melee/thrust、大範圍：寒冰 ice/snowflake-burst、暗 shadow/dark-explosion、光 holy/smite、火 fire/fire-ring、其他 lightning/thunderclap；小範圍 hit-spark／ice-shatter／bullet-impact；蓄力 arcane/spell-charge、放出 mana-burst、架式 magic-circle-cast＋holy/halo、瞬移 blink-out／blink-in、被動觸發 zap-hit），依技能 fx 顏色重新上色（ramp），自製形狀輪廓疊在上面保持可讀。fx_bridge 加 speed（長特效加速）與 paletteSize。
  - 視覺檢查：sword-slash 是「面向右」側視圖，加 angleOffset 0.75 讓弧心對準目標；ice/frost-nova 是側視（冰晶排成地平線）不用，改 snowflake-burst；大範圍特效 light 降到 0.22 避免過曝。
- **圖鑑特效預覽**：記憶詳情的「預覽特效」→ 主畫面跑一個預覽 world（`main.js` makePreview／stepPreview）：英雄對打不死的木樁每 2.5 秒施放（每輪重置冷卻、蓄力技自動放出），上方 preview-bar 可返回圖鑑。`__db.preview` 可取預覽 world。
- **18c 觸發規則框架**（docs/DAMAGE_RULES.md §8）：依規格 DamageData 與 105 個 Gem_*.cs 的事件歸納。
  - 每段傷害必填 `attackEffect`（0–1）、`proc`（0–1），可選 `chain`（連鎖，不觸發命中效果）；舊技能填入的是現行實際值（回放基準完全不變驗證）。skillDamage 讀這些欄位。
  - combat 新增 hooks.onAttackEffect（強度 > 0.001，type basicMain／basicSub／others，目標死亡也觸發）。
  - 精華必填 `trigger`（damageMod／cast／skillHit／basicFire／basicHit／attackEffect／takeDamage／kill／crit／heal／shield／status／passive）與 `scope`（skill／holder）；content_rules 檢查。
  - 描述標籤由資料自動推導（`src/content/content_tags.js`：終極、元素、攻擊效果、硬控、治療、護盾、位移）；凜決、斷潮架式標 skillType ultimate。
  - 說明卡（item_view rulesHtml）與圖鑑顯示標籤、每段傷害的攻擊效果／觸發係數／連鎖、精華的觸發時機與作用範圍；圖鑑新增「規則」頁（傷害公式、類型、攻擊效果、觸發係數、連鎖、普攻、元素、觸發時機）。
- **76 項測試全過**。

### 第三版：19 關卡還原規格（2026-11-27）
- **世界生成照規格**：`src/run/worldgen/`＝規格包 portable 參考的原樣移植（world_random、world_graph 拓撲 300 次候選評分、room_assignment 商人／起點／首領、hunter 獵人）；`src/run/mapgen.js` 包一層（快取同種子結果）。森林 22 節點、首領距起點約 6 步、商人 1–2、事件 0。**刪除自創的營火／林間祠節點與 room.wayshrine**。
  - 自由走動：可走任何相鄰節點（含走過的）；房間第一次抵達才從池抽（assignRoomOnArrival）；小頭目照規格曲線 0.2×(連續無小頭目戰鬥房數−2)；獵人每次旅行推進（擴散機率＝難度 hunterSpreadChance：簡單 0.7／普通 0.8／困難 0.85／夢魘 0.9），佔領的節點再進去會重新出現強化敵人（假設：每級 +10% 生命與強度、不出祭壇）。
  - 房間種子含造訪次數；roomEntry 記 hunted／huntLevel。
- **商人房**（room.merchant_glade）：第一次抵達進貨 2 記憶＋2 精華（假設），價格照規格常見技能 115／常見精華 85（其他稀有度倍率假設），F 購買（掉在攤位前再撿）、拿著物品對商人按 F 賣出（0.7 倍）。**金幣**：擊殺照規格 killGold（次級 0.15、一般 0.8、小頭目 30，±10%、隨機取整），清房寫回 run.gold。HUD／地圖顯示金幣。
- 地圖畫面改畫節點圖（位置來自拓撲）、獵人佔領（紅）、即將佔領（虛線）、距首領步數。
- 機器人選路 `src/bot/route.js`：先清約 7 間戰鬥房（避開獵人），再走最短路到首領；回放案例 riposte_route_seed7 改 targetRooms 5。
- 測試 76 項全過；基準重生（原因：世界生成整個換成規格、擊殺金幣消耗亂數）。實測 3 個種子都勝，每局 8–13 間房、等級 4。

### 第三版：19b 房間修飾器（2026-11-27）
- 平衡（規格地圖後重測，`node tools/balance.mjs 5 easy,normal`）：普通—閃避 75% 機器人 60–100%、55% 為 20–60%；簡單 100%。
- **修飾器放置照規格**：`src/run/worldgen/world_modifiers.js`（＋mono_list_sort.js）原樣移植；spawnType 0 每節點擲骰、1＝round(機率×候選數)、2＝round(機率)；主要／改獎勵互斥；difficultyScaling 1 乘難度有利節點倍率（簡單 1.5／普通 1／困難 0.8／夢魘 0.6）。地圖快取鍵含難度。
- **已實作 9 種**（`src/content/room_mods.js` 資料、kind "roommod"，圖鑑「地圖」分頁自動列出）：加速時空（恍惚＋攻速移速急速）、遍地黃金（金礦石 9–11 顆、每顆 10 金、敵人掉金、停用一般祭壇）、艱難戰鬥（敵人 +50% 生命 +60% 強度、體型 ×1.25、數量 ×0.7；必出高稀有度祭壇、記憶 +1 級／精華 +50 品質）、指引祭壇（30 金幣回復 50%）、升級之井（記憶 30+10×等級、精華 35+0.1×品質＋50 品質，花夢塵；站在井旁開編輯面板有「升級」按鈕）、林火（燃燒的樹灼傷）、葉犬群（全換棘足、數量 ×1.5、體型 0.7–1.5）、殘留的指引（全體持續回血＋指引祭壇）、小頭目（Count 0.04）。獵人（Hunted）早已實作。
  - 效果分布：敵人加成與換怪在 run/encounters.js；道具位置在 run.js placeRoomProps（第一次抵達）、互動在 session.js；房內效果在 `src/sim/room_mods.js`（金礦石是可打的 prop 實體：每次命中扣 1、碎掉給金幣、不給經驗）。
  - 假設：金礦石 3 下碎、林火灼傷每秒 4% 最大生命、高稀有度祭壇 50% 記憶／50% 稀有以上精華。
  - 未做：混沌祭壇類（命運、分解、憎恨、貪婪之壺、末日之口、祝福指引）、遙遠記憶、純夢、伏擊（區域 1 起）、其他區域專屬修飾器。
- 精華拆解改照規格乘稀有度倍率（gemDismantleDreamDustMultiplier）。
- 測試新增 tests/room_mods.test.mjs；**80 項全過**；基準重生（原因：修飾器改變地圖與遭遇、拆解公式）。

### 多區域架構＋回復球星座（2026-11-27）
- 規格的「potion」就是回復球：新增星座 甘露之星（回復球機率 +25–100%）、醇露之星（回復量 +55–85%）。
- **多區域**：zones 資料加 `order`、`specName`、`monsterScale`；run.zoneIndex／zoneId；`zoneOrder(content)`；非最後區的首領倒下 → run.zoneCleared，走出出口 → `advanceZone`（新世界、清掉舊區的地上物品／祭壇／商店／道具）；遭遇、經驗、擊殺金幣（1+0.4×區域）帶 zoneIndex；房間修飾器依 allowedZones 篩選。世界種子改為 `${seed}:world:${zoneIndex}`。
- 規格區域順序（RUN_PROGRESSION）：tier0 暮穗林 → tier1 礦潮穴／熔脊／霜燧峰 → tier2 靛痕庭／風桅群島 → tier3 寂鐘原；規格包只有森林與墨域（靛痕庭）的完整敵人資料 → **假設：森林之後直接進墨域，墨域首領為最終**（墨域內容製作中，見 docs/spec/INK_ZONE.md）。
- 80 項測試全過；基準重生（原因：世界種子格式改變）。

### 接手清單（下一步，依序）
**使用者第二次回饋（2026-11-27）→ 依 docs/PLAN.md「第三版階段」13–20 執行，優先於下列舊項目。**
1. **PLAN 階段 9／13：更多角色**（硝徑 hero.0005、寒鑄 0003、鉚影 0004，數值與技能見 docs/spec/HEROES.md）；接 sprites/heroes.js 的 HERO_LOOKS／paintHeroFigure 到 draw_world（目前只有青鋒用舊圖）。選角畫面的角色列會自動列出 content.all("hero")。
2. UI 精緻化第二輪：技能列滑過顯示說明（目前只有編輯面板有說明卡）、地圖節點說明、結算動畫、字級在小視窗的縮放（800×600 時選角畫面需要捲動）。
3. 平衡：機器人全勝且房內幾乎不掉血 → 戰鬥房可能偏簡單；用 tools/balance.mjs（需先改成新 API：picks/equipment）跑不同技巧機器人。
4. PLAN 待辦：商人／升級之井（夢塵用途）、小頭目特效、規格世界生成（更多房間）、混沌／首領魂祭壇。

## 先前狀態（2026-11-26 晚）

- **階段 1 完成**：無頭核心，機器人可從選角玩到首領勝利。
- **階段 2 完成**：瀏覽器外殼可玩（`npm start`）：標題、選角、地圖、房間、獎勵卡、營火／祠、結算、暫停、HUD、首領血條。
- **階段 3 進行中**：WebGL 後製（光照、bloom、色差、衝擊波、白閃、暗角、顆粒）、程式像素角色／場景、pixelfx 特效、刀光、打擊停頓、震動、程式音效已接上。
- **驗收測試**：`npm test` 29 項全過（內容、戰鬥、流程、存檔、重播、遭遇中重開、換素材、資料驅動獎勵）。
- **瀏覽器端換素材重播**：`?replay=full_run_seed16&assets=alt` 與 `&assets=missing` 都顯示「✔ 一致」（2026-11-26 已驗）。
- **平衡第一輪**（tools/balance.mjs）：完美機器人全勝、首領戰約 55–80 秒；只閃 55% 危險的機器人勝率約 67–100%，多死在首領。
- **美術打磨第一輪**：俯視角衝擊（取代 pixelfx 側視爆炸的地平線）、首領受擊閃光減弱、殘影改青色、螢火蟲、光柱、飄葉、陽光下的亮草、首領血條置中、標籤中文化。
- **文件**：README、docs/ACCEPTANCE.md（驗收對照）、docs/ARCHITECTURE.md。
- **第二輪（審查後修正）**：
  - `npm start` 埠被占用時自動換埠並印出實際網址。
  - 真實鍵鼠走過：標題→選角（點配裝卡）→地圖（點節點）→房間（WASD、左鍵、Q、E、空白、F、Esc→重打此房）→獎勵卡（雙擊只領一次）→結算。修正：點一下左鍵也會揮刀（攻擊輸入緩衝 0.2 秒）。
  - 石膚測試改為「有／無獎勵」同一擊傷害比較（符合護甲公式）。瀏覽器重播改比對每個安全節點的存檔雜湊。
  - renderer.js 拆成 renderer / event_fx / draw_world / lighting / overlay；清掉殘留的 hack 與未用參數。
  - 迎刃無法格擋「從天而降的地面攻擊」（unblockable 標記），只能迴避；首領追蹤踩踏時會躍上半空。
  - 機器人改用探測式避障（不再卡在長斷牆）。
  - 效能：首領第二階段每幀（模擬＋繪製）平均約 2 ms、最高約 6 ms。
  - 林心修正：領取後房內上限同步，走出房間不再用過期上限覆寫 run.hp（新增迴歸測試，共 30 項）。
  - 命中／暴擊／凜決開場特效的光量下修，bloom 0.85；只載入實際用到的 pixelfx 特效。
- **使用者指示（2026-11-26）**：提供音效資源站（Sonniss GDC、ZapSplat、Freesound、freesfx）。這些站需登入或下載量極大，未代為下載；改做「可替換音檔槽」：`assets/audio/sounds.json` 填「音效鍵: 檔名」即取代合成音效，沒填或讀取失敗自動退回合成（已用暫時音檔驗證載入成功）。說明見 `assets/audio/README.md`。
- **即時驗證（2026-11-26）**：預覽分頁在背景時遊戲仍以每秒 60 tick、約 34 fps 即時執行，已用即時截圖確認戰鬥與特效；右鍵躍刺以真實滑鼠測過。Shift 迴避：自動化工具送出的 Shift 沒有 code/key（工具限制），程式同時接受 `ShiftLeft/ShiftRight` 與 `key === "Shift"`。
- **音效量測**：加了除錯用音量表（`__db.audio.peak()`）。真實點擊後音效引擎 running；環境音峰值約 0.07，命中瞬間升到約 0.40，確認有聲音輸出。Shift（左右）以標準 ShiftLeft/ShiftRight 鍵盤事件經輸入監聽器驗證會迴避。
- **打擊感補強**：敵人受擊時橫向擠壓並往後仰（重擊／暴擊更大，首領較小），0.14–0.2 秒彈回；敵人死亡改為白閃→往擊退方向傾倒→由上往下化為發光餘燼（純顯示層，`draw_world.js` 的 recoilOf / drawCorpse）。已在空曠的首領房單獨截圖確認：約 0.2 秒時只剩根足與煙塵；溶解邊緣改為 2 像素亮芯＋外暈，截圖可清楚看到金色切線。
- **標題示範戰鬥**：標題畫面背後由自動駕駛的青鋒（不會倒下）在林間岔口／苔窪／傾頹迴廊輪流清怪，清完或 70 秒換一場；不出音效、不存檔（`main.js` 的 makeAttract）。
- **下一步（可選）**：放入真實音檔、更多角色動畫幀、更多房型與敵人、音樂。

### 已知問題／待辦
- 瀏覽器分頁在背景時 rAF 與 CSS 動畫會暫停；截圖驗證用 `__db.advance(n)`，介面淡入要等一下再截圖。
- pixelfx 的部分特效是側視角（有地平線），只挑「空中」類（命中火花、暴擊、格擋）使用；地面衝擊用自製 `vfx.impact`。
- `npm run goldens` 會先重生 replay 基準再跑其他測試。
- 截圖流程：`__db.freeze(true)` 凍結即時迴圈 → `__db.advance(n, 每幾 tick 畫一幀)` → 截圖。
- 未使用：agent-sprite-forge（需要外部影像生成 API，本環境沒有）、pixel-art-atlas 資料集（未下載、授權未查）。平衡來自機器人模擬，尚無真人長時間試玩。

## 檔案地圖

已移到 **CLAUDE.md 的「檔案地圖」**（唯一的一份，新增／搬移檔案時同步更新那裡）。

## 關鍵決策
- 1 格 = 16 像素；x 右、y 下。模擬 60Hz 固定步長。
- 種子流：地圖 `seed:map`、獎勵 `seed:reward`（存檔保存狀態）、房間 `seed:room:節點`（world.rng，進房重建）、遭遇 `roomSeed:encounter`。
- hitstop 在模擬內（world.hitstop）；見切慢動作用 `world.enemyClock`（敵方每 3 tick 走 1 步）。
- 戰鬥房：領祭壇獎勵後出口才充能開啟。非戰鬥房一進來就開。
- 存檔安全節點：開局、進房前、清房產生選項後、領獎後；結算後刪續玩、存 lastResult。
- 原創名稱沿用規格包的 Dreambound 原創名（青鋒、暮穗林、裂冠…），ID 用自己的命名空間（`hero.verdedge` 等），`sourceRef` 只作出處註記。

## 執行
- 啟動：`npm start` → http://localhost:5173（Claude 預覽用 `.claude/launch.json` 的 dreambound）。
- 測試：`npm test`；重生回放基準：`npm run goldens`（平衡或流程改動後）。
- 瀏覽器重播：`?replay=full_run_seed16`、加 `&assets=alt` 驗證換素材；`?demo=1` 或 F9 自動示範。
- 除錯：`window.__db`（session、advance(n)、state()、setDemo）。

## 顯示層檔案
| 路徑 | 負責 |
|---|---|
| `src/main.js` | 入口與遊戲迴圈、控制器 actions、網址參數、重播模式、`__db` |
| `src/render/renderer.js` | 每幀繪製流程、鏡頭、素材查找、共用畫面狀態 rc |
| `src/render/event_fx.js` | 事件 → 特效／震動／閃光 |
| `src/render/draw_world.js` | 草、道具、英雄、敵人、投射物、祭壇、門、樹冠 |
| `src/render/lighting.js` / `overlay.js` | 光照圖／不受光的覆蓋層 |
| `src/render/post.js` | WebGL 後製 |
| `src/render/ground.js` | 房間地面預繪、草叢、邊界樹冠、靜態光源 |
| `src/render/vfx.js` | 預警、刀光、粒子、傷害數字、焦痕 |
| `src/render/fx_bridge.js` | pixelfx 特效橋接 |
| `src/render/sprites/*.js` | 程式像素角色與場景物件 |
| `src/render/pixel.js` | 像素緩衝、外框、雜訊 |
| `src/content/assets*.js` | 素材清單（預設 / alt / missing） |
| `src/audio/sfx.js` | WebAudio 程式音效＋可替換音檔槽 |
| `assets/audio/` | 自訂音檔與 `sounds.json` 對照表 |
| `src/input/input.js` | 鍵鼠 → 命令 |
| `src/ui/ui.js`, `style.css` | DOM 介面與 HUD |
| `src/run/commands.js` | 命令編碼（回放腳本） |
| `tests/*.test.mjs` | content / combat / flow / replay / assets |
| `src/render/ambient.js` | 螢火蟲、光柱、飄葉 |
| `tools/balance.mjs` | 平衡模擬（不同技巧的機器人勝率） |

## 接手筆記（2026-11-27，用量上限中斷）
- 角色專屬星（尚未實作）：規格 catalogs/stars.json 的鍵格式 `Se_Star_<Hero>_<D|L|I|F>_<Name>`；行為在 behavior/csharp/Se_Star_<Hero>_*.cs。
  - 本作角色對應：青鋒 verdedge＝Mist（26 顆，F 類分 FL 疾刺／LG 突刺／PR 招架／UD 不屈）；其餘角色看 heroes.js 的 sourceRef 對 catalogs/travelers.json（Hero_Aurena…Hero_Yubar）。
  - Mist 數值已查（D_AttackDamage 3/6/9/12；D_BonusOnDash AD 5/8/11＋暴擊 0.1/0.15/0.2 持續 2.5 秒，衝刺或瞬移觸發；L_MovSpeed 3/6/9/12%，生命>90% 時 ×1.5；L_ArmorWithPenalty 護甲 15/25/35/45，受傷後停用 3 秒；L_AddedDodgeWithPenalty 閃避 +1 次、受傷增幅 0.25/0.15/0.05；F_FL_DecreasedCooldownAndCharge 冷卻 −6、充能 −2；F_LG_RangeAndSpeed 射程 ×(1+rangeAmp)；F_UD_HealLostHealth 不屈時回復 35% 已損生命（6 次／0.1 秒）；F_UD_ExplosionDamage 持續 −50%、爆炸 AP 係數 ×3；F_PR_AllDirections 招架任意方向、全技能冷卻 +1.5）。
  - 做法：stars.js 加 `heroId` 欄位與 F 類；STAR_SLOTS 改為依角色（Mist：D 3→6、L 2→5、I 1→3、F 2→4）；star_board／codex 只顯示所選角色的專屬星；run.validStars 過濾 heroId。
- 墨境區域：背景代理在寫 docs/spec/INK_ZONE.md（可能未完成，接手時先檢查檔案是否完整）；之後實作 zone.inkcourt（order 1）。
