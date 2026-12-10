# 架構說明

## 資料流

```
輸入（鍵鼠 / 機器人 / 回放腳本）
   │  每 tick 一份命令 { mx, my, ax, ay, attack, q, w, e, r, dodge, interact, dismantle }
   ▼
session.step(cmd) ──► sim/world.stepWorld ──► 事件 world.events（seq、tick、kind…）
   │                                             │
   │ 清房／撿取／換裝／死亡／出口 → run 狀態機 → 存檔         ├─► render/hd2d/view.handleEvents（特效、震動、光）
   ▼                                             └─► audio/sfx.handleEvents（音效）
src/run/run.js（純資料，可 JSON 化）
```

- **模擬（src/sim）是權威**：誰受傷、誰死、出口何時開，全由模擬裁決。顯示層只讀狀態與事件。
- **確定性**：固定 60Hz；所有抽樣走 `sim/rng.js`（xoshiro128**）；瞄準座標量化到 1/16 格；打擊停頓是模擬 tick 的一部分。
- **內容登錄（src/content/registry.js）**：所有資料用穩定 ID 引用；載入時檢查重複 ID、未登錄行為、參數、跨內容引用、在地化鍵、素材綁定。行為由處理器表執行（招式 `sim/skills/index.js`、敵人 `sim/enemies/index.js`、精華 `sim/essences.js`）。
- **素材介面（src/content/assets.js）**：以 `contentId + event` 綁定繪製器或 pixelfx 特效。缺素材時改用替代畫法（色塊、圓環），玩法資訊保留。

## 亂數流

| 流 | 種子 | 存在哪裡 |
|---|---|---|
| 地圖 | `seed:map` | 開局時用完（地圖本身存進 run） |
| 掉落 | `seed:loot` | run.rng.loot（祭壇、小頭目、林間祠掉落後存狀態） |
| 祭壇佇列 | `<房間種子>:queue` | 佇列用完時重抽並洗牌，存在 run.rewardQueue |
| 房間 | `seed:room:<節點>` | world.rng（不存；進房節點重建即可重現） |
| 遭遇波次 | `<房間種子>:encounter` | 由房間種子推導 |
| 顯示層 | 房間種子＋常數 / Math.random | 只影響畫面 |

## 技能槽與精華（規格 docs/spec/SKILL_SYSTEM.md）

- `run.equipment = { slots: {q,w,e,r: {uid,id,level}|null}, gems: {q:[3],w,e,r}, identity, movement }`。精華插槽屬於槽，換技能時留在原位。
- 地上物品 `run.items[節點]`、祭壇 `run.shrines[節點]`、手上 `run.held`、夢塵 `run.dust`。world 只拿到同步過來的唯讀副本 `world.loot`（畫面與機器人讀）。
- 所有變更走 `session` 的 `commit()`：紀錄 → （配裝有變才）`rebuildHero` → 存檔 → 同步 `world.loot`。`rebuildHero` 保留同一個實體 id，冷卻／充能／技能狀態跟著技能 uid 走。
- 互動來自模擬按鍵（F、G、拿著東西時的技能鍵），所以回放腳本只要錄命令；編輯面板的拖曳走 `session.edit(op)`。

## 存檔

- `localStorage["dreambound.continue"]`：`{ schemaVersion: 2, contentVersion, saveIndex, run }`。第 1 版（舊三選一獎勵）存檔讀取時清楚拒絕。
- 讀檔：解析 → 逐版遷移（`MIGRATIONS`）→ `validateRun` → 啟用。失敗時原檔不動。
- 結算後刪除續玩，結果存到 `dreambound.lastResult`。

## 畫面（HD-2D，G 段 2026-12-11 起唯一的一套）

1.10 的 2D 畫面（`renderer.js`、`draw_world.js`、`lighting.js`、`post.js`、`fx_bridge.js`）在 G 段（#50）刪掉了，沒有切換參數。
決定的來由：`docs/HD2D.md`、`docs/adr/0001-hd2d-rendering.md`；每一階段的做法：`docs/hd2d/`。

### 結構

```
src/render/create_view.js   唯一的入口：loadView() 先載 three.js → createView(canvas, { box, quality… })
  └ hd2d/view.js            對外的介面：setWorld、update、drawFrame（render＝兩個接著做）、handleEvents、screenToWorld…
      update（改畫面狀態，不畫）：camera_rig.js（跟隨、運鏡、震動）、enemy_pose.js（姿勢）、telegraphs.js（預警表）、
                                fx_layer.js（事件 → event_fx.js → fx_player.js → fx_store.js 特效實例）、overlay.js、occlusion.js（樹淡出）、room_fx.js
      drawFrame（只讀）：scene_desc.js 產生「場景描述」（純資料、node 可跑、有快照）
                         ├ 立牌 billboards（frames.js 決定這一刻用哪一格 → atlas.js 貼圖集）
                         ├ 景物 scenery（進房建一次：terrain.js／measured_terrain.js 地形、scenery.js 立牌、structures.js 構件、clutter.js 草叢）
                         ├ 預警 telegraphs（判定的真形狀）、特效 effects（fx_paint.js 畫進特效頁，擺法貼地／立起來＝src/content/fx_placement.js）
                         ├ 光 lights、後製 post（景深、霧、泛光、回饋）、覆蓋層 overlay（血條、數字、記號表 overlay_marks.js）
                         └ → three_scene.js（three.js 後端：實例化網格、貼圖上傳）→ three_post.js（合成、景深、泛光）
                           → overlay_canvas.js（後製之後的 2D 畫布：字與血條不糊）
```

- **規則**：模擬只讀；更新步驟才能改畫面狀態，畫一幀不改任何狀態（`tests/hd2d_view.test.mjs`）。顯示層的亂數不碰模擬。
- **場景描述是接縫**：測試給假的後端（`tests/hd2d_rig.mjs`），拿場景描述驗形狀、位置、前後；`tests/hd2d_scene/` 是快照。
- **1.10 留下來、HD-2D 照用的畫法**：繪製器（`sprite_registry.js`、`sprites/`、`zone_packs/` 的 painters）、英雄與敵人的姿勢（`hero_pose.js`、`enemy_pose.js`、`enemy_anim.js`）、武器（`hero_weapon.js`）、特效播放器與事件對應（`fx_player.js`、`event_fx.js`、`skill_fx.js`、`area_hit_fx.js`、`mirage_fx.js`…）、運鏡導演（`camera_director.js`）、光源清單（`light_sources.js`）、地面圖（`ground.js`／`ground_grid.js`＝HD-2D 的地面貼圖）、房間物件與記號的畫法（`room_object_art.js`、`interact_marks.js`、`overlay.js`）。這些檔在 `src/render/` 最上層；只給新畫面的在 `src/render/hd2d/`。
- 內部解析度：主畫面最寬 2480（`view.js RENDER_W`，模糊照參考寬 1240 算）；小框預覽 1240、拉近到 20 單位寬。

### 新增一個特效

1. 配方寫在 `src/content/skill_fx_recipes.js`（記憶、精華）或 `src/content/fx_recipes.js`（事件、敵人、投射物…）；規則 `docs/CONTENT_RULES.md`、`docs/FX_PIPELINE.md`。大小照判定：配方寫 `fit: true`（換算在 `src/content/fx_facts.js` 的 `hitSize`／`fxFit`）。
2. 用到新的特效名稱 → 在 `src/content/fx_placement.js` 登記擺法：貼地 `ground`（地上的圓、扇、地面的東西）或立起來 `stand`（往上的光柱、身上的東西）；兩種都有的寫進 `FX_MIXED`／`FX_SPLIT`（`docs/hd2d/S12_FX_COMPARE.md`）。沒登記 `tests/fx_placement.test.mjs` 會指出是哪一個。
3. 新的自製模組（`src/render/fx_custom/`）→ `node tools/fx_measure.mjs` 重量大小（寫進 `src/content/fx_measured.js`）。
4. 看：`/demos/hd2d_fx/?mute=1#<記憶 id>`（全部技能的對照頁，判定框線＋擺法標籤）；`npm test` 的 `fx_snapshot`、`fx_size`、`hd2d_fx` 會抓到大小或位置跑掉。

### 新增一隻敵人（或首領）

1. 模擬照 `docs/ZONE_PACK_GUIDE.md`（資料在 `src/content/batches/zone_*.js`、AI 在 `src/sim/batches/zone_*.js`）。
2. 繪製器：`src/render/zone_packs/zone_<區>_sprites.js` 寫 `paintXxx(pose, palette?) → { buf, ax, ay, top }`（新風格的畫法 `docs/VISUAL_STYLE.md`），在區域包的 `painters` 登記；要動畫姿勢就在 `styled` 登記招式樣式。素材綁定在 `src/content/batches/zone_<區>.js`。
3. 新畫面不用另外接：`frames.js` 照姿勢把繪製器畫進貼圖集的一格、當立牌放（頭頂高度＝`top`，血條與頭上記號照它疊）。
4. 招式的特效寫配方（上一節）；預警由模擬的範圍自動畫成真的形狀。看：`/demos/visual_styles/`（造型）、圖鑑的敵人預覽、`npm test`（`hd2d_scene` 快照有變就檢查後 `node tests/hd2d_scene.mjs --write`）。

### 新增一區的場景

照 `docs/hd2d/D1_ZONE_RECIPE.md`「加一區（或重做一區）的步驟」：擺放資料與表面分類（工具產生）→ 場景主題 `zone_<區>_scene.js`（`relief`、`plant`、`look`、`light`、`about`）→ 區域包登記 `scenes` → 測試 `tests/hd2d_zone_<區>.test.mjs` → 快照 → 看 `/demos/hd2d_zones/?mute=1`、量 `/demos/perf/?zone=zone.<區>&mute=1`。
有全房間視覺包量測資料的房間（第六輪，`src/content/scene_visual/`）地形照量測高度（`docs/hd2d/V1_MEASURED.md`）。

### 效能怎麼量

`/demos/perf/?mute=1`：三個固定場景、每幀時間＋拆解（貼圖、立牌、特效、場景、其他）。一次只量一個分頁、預覽要看得到（背景分頁會被降速）。1.10 的基準 8.7／6.4／9.4 ms；G 段 4.7／3.8／4.8 ms（`docs/HD2D.md`「效能基準」）。

## 多位英雄與「焦點英雄」（多人 M1，2026-12-01）

- `world.heroes`＝房間裡每一位英雄（照座位順序）。單人只有一位。`stepWorld(world, 命令)` 的命令可以是一個（第一位的）或陣列（照座位）。
- `world.hero` 是唯讀屬性＝**這段程式現在在處理的那位英雄**（焦點英雄）。規則（`src/sim/heroes.js` 檔頭）：
  1. 更新某位英雄時＝他自己；
  2. 更新某隻敵人時＝牠現在的目標（`targetHero`），所以敵人 AI 裡的 `world.hero` 就是「我在打的那位」；
  3. 延遲執行的東西（`schedule` 計時器、範圍判定、投射物）＝建立它的那一方（敵人建立的用那隻敵人「現在」的目標；英雄建立的用那位英雄）；
  4. 傷害結算期間：英雄這邊出手＝出手的英雄；敵人打英雄＝受傷的那位；
  5. 其他地方沒有焦點：只有一位英雄時就是他；多位時測試（`world.strictHero`）會丟錯，正式遊戲回傳第一位並累計 `world.unfocusedReads`。
- 這是一座橋：60 多個敵人與招式檔不用改就支援多位英雄，而且單人逐 tick 基準完全不變。**新程式請把英雄當參數傳**，房間層級的系統用 `heroesOf／primaryHero／nearestHero`，不要讀 `world.hero`。
- 英雄之間不互相推擠（假設）。換配裝重建英雄：座位與實體 id 不變。
- 還只照顧第一位英雄的房間層級系統（檔頭有「多人（docs/PLAN.md M4）」標記）列在 docs/PLAN.md 的 M4。

## 多人的一局：每位玩家各自一份的狀態（多人 M2，2026-12-01）

- 單人的 `run` 與存檔格式**完全不變**。多人的 `run` 多一個 `run.players＝[{ id, name, …每人欄位 }]`，每人欄位（`PLAYER_FIELDS`：角色、星座、配裝、生命、等級、經驗、手上物品、金幣、夢塵…）不放在 `run` 上；其餘（地圖、房間、地上物品、祭壇、詛咒、亂數）全隊共用。
- 現有的一局邏輯都寫 `run.equipment`、`run.gold`，所以多人時給它「玩家視角」`playerRun(run, i)`（src/run/players.js）：讀寫每人欄位＝第 i 位玩家的，其他＝共用的。單人時就是 `run` 自己。
- 多人的 session（`createSession({ coop: true })`）：`s.run` 在處理某位玩家時是他的視角（`forPlayer(i, fn)` 同時把 `world.hero` 對準他的英雄），其他時候是共用的 run——上面沒有配裝、金幣，漏用視角的程式會直接出錯而不是悄悄用到第一位玩家。
- 每 tick：每位玩家自己的 F／G（`hero.interactRequested`）→ 以他的身分處理；共用流程（祭壇掉落、清房、失敗、出口）以第一位玩家的身分跑一次；清房／離開時把其他人的英雄狀態寫回各自的那份，房裡的金幣夢塵平分。
- 存檔：多人用自己的 key（`dreambound.coop.continue`），不碰單人續玩。
- `world.lootByPlayer[i]`＝第 i 位玩家看到的祭壇／物品／手上物品／配裝（`world.loot`＝第一位的）。
