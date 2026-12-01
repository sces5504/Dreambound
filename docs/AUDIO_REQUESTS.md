# 給音效工作的請求（其他工作需要 src/audio、assets/audio 配合時寫在這裡）

規則見 AGENTS.md：音效以外的工作不直接改 `src/audio/**`、`assets/audio/**`，需要配合的事項列在這份文件，由做音效的人處理後劃掉。

## 待處理

- **2026-12-01（多人工作 M0）移除「見切」音效**：使用者指示刪除見切（規格沒有這個機制）。模擬已不再送出 `perfectDodge` 事件，畫面特效與結算欄位也刪了。
  請移除 `src/audio/sfx.js` 裡的 `perfectDodge` 處理（約第 287 行）、音檔槽 `perfect_dodge`（`assets/audio/sounds.json`、README 的槽位表）與相關測試。留著不會出錯，只是永遠不會觸發。
