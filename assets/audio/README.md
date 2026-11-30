# 音效資源（可替換）

遊戲預設全部用 WebAudio 即時合成。想換成真實音檔：

1. 把檔案（.ogg / .mp3 / .wav）放進這個資料夾。
2. 編輯 `sounds.json`，例如 `"hit": "sword_hit_01.ogg"`，或 `"hit": ["hit_a.ogg", "hit_b.ogg"]`（隨機挑，自動加一點音高變化）。
3. 重新整理遊戲。沒填的鍵仍用合成音效；檔案讀取失敗也會自動退回合成音效。

| 鍵 | 何時播放 |
|---|---|
| swing / swing_heavy | 普攻揮刀 / 暴擊揮刀 |
| hit / crit / hit_hero | 打中敵人 / 暴擊 / 英雄受傷 |
| death / boss_death | 敵人死亡 / 首領倒下 |
| dodge / perfect_dodge | 迴避 / 見切 |
| parry / thrust | 迎刃格擋成功 / 躍刺 |
| slam | 重擊落地（首領踩踏、榆槌重錘） |
| spit | 苔囊吐彈 |
| door_seal / room_clear / ui_click | 封門 / 清房 / 介面點擊 |
| shrine / pickup | 祭壇甦醒 / 撿起物品 |
| ambience_loop | 森林環境音（循環） |

建議來源（請遵守各站授權，部分需要登入下載）：Sonniss GDC 免費包、Freesound（注意 CC-BY 需署名）、ZapSplat、freesfx.co.uk。
使用 CC-BY 等需署名的素材時，請把作者與連結記在下方「署名」。

## 署名

（尚無）
