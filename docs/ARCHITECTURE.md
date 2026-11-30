# 架構說明

## 資料流

```
輸入（鍵鼠 / 機器人 / 回放腳本）
   │  每 tick 一份命令 { mx, my, ax, ay, attack, q, w, e, r, dodge, interact, dismantle }
   ▼
session.step(cmd) ──► sim/world.stepWorld ──► 事件 world.events（seq、tick、kind…）
   │                                             │
   │ 清房／撿取／換裝／死亡／出口 → run 狀態機 → 存檔         ├─► render/renderer.handleEvents（特效、震動、光）
   ▼                                             └─► audio/sfx.handleEvents（音效）
src/run/run.js（純資料，可 JSON 化）
```

- **模擬（src/sim）是權威**：誰受傷、誰死、出口何時開，全由模擬裁決。顯示層只讀狀態與事件。
- **確定性**：固定 60Hz；所有抽樣走 `sim/rng.js`（xoshiro128**）；瞄準座標量化到 1/16 格；打擊停頓與見切慢動作都是模擬 tick 的一部分。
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

## 畫面管線（每幀）

1. `scene` 畫布：地面預繪 → 焦痕／預警 → 草叢 → 依 y 排序的物件、角色、投射物 → 特效 → 樹冠 → 光柱與飄葉。
2. `light` 畫布：暮色環境光 → 樹冠陰影 → 光源（陽光光池、英雄、營火、投射物、法術、螢火蟲…）加法疊加。
3. `emissive` 畫布：刀光、法術、發光部位（之後做 bloom）。
4. `overlay` 畫布：傷害數字、血條、標記（不受光照）。
5. `post.js`（WebGL）：scene × light ＋ emissive → bloom → 色調 → 暗角 → 色差 → 衝擊波扭曲 → 白閃 → 顆粒 → 疊上 overlay。

低解析度約 480 像素寬，依視窗整數倍放大，保持像素銳利。
