# 給音效工作的請求（其他工作需要 src/audio、assets/audio 配合時寫在這裡）

> 2026-12-08：音效已經做好並由 Claude 接手，`AGENTS.md` 已刪除（使用者：「Codex 的是廢案」）。現在需要改 `src/audio/**`、`assets/audio/**` 就直接改；這份只留作紀錄。

（舊規則）音效以外的工作不直接改 `src/audio/**`、`assets/audio/**`，需要配合的事項列在這份文件，由做音效的人處理後劃掉。

## 待處理

- **2026-12-01（多人工作 M0）移除「見切」音效**：使用者指示刪除見切（規格沒有這個機制）。模擬已不再送出 `perfectDodge` 事件，畫面特效與結算欄位也刪了。
  請移除 `src/audio/sfx.js` 裡的 `perfectDodge` 處理（約第 287 行）、音檔槽 `perfect_dodge`（`assets/audio/sounds.json`、README 的槽位表）與相關測試。留著不會出錯，只是永遠不會觸發。

- **2026-12-01 小頭目的隨機特技（新事件，目前沒有專屬音效）**：`src/sim/miniboss_effects.js` 新增事件
  `miniboss.cast`（`phase: "charge"｜"release"`、`effect`：blood_thorn／ice_aura／unstable_explosive／spinning_arrow）、`miniboss.orb`（法球拋出，每 0.35 秒一顆，很頻繁）、
  `miniboss.thornFly`、`miniboss.zone`、`miniboss.bleed`；`miniboss.spawn` 多了 `effect` 欄位。命中沿用 `area.hit`／`hit`（已有聲音）。
  旋箭的投射物 style 是新的 `mbArrow`（每秒 6 支；原本想用的 `blade` 有發射音，換了 style 之後沒有——要不要給聲音、多小聲請音效這邊決定）。
