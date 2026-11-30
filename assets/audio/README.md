# 音效與音樂資源（可替換）

遊戲沒有附任何音檔：音效預設用 WebAudio 即時合成，背景音樂預設是安靜的。
這個資料夾有兩份清單，填上檔名就會換成你的音檔：

| 清單 | 放檔案的地方 | 沒填時 | 程式 |
|---|---|---|---|
| `sounds.json`（音效） | `assets/audio/` | 用合成音效 | `src/audio/sfx.js` |
| `music.json`（背景音樂） | `assets/audio/music/` | 安靜（不發請求、不報錯） | `src/audio/music.js` |

格式建議 `.ogg`（全瀏覽器）或 `.mp3`；`.wav` 也可以但檔案大。改完重新整理遊戲即可。
音量：Esc → 設定 → 「音效音量」管音效，「音樂音量」管背景音樂（兩個分開，存在瀏覽器裡）。

---

## 背景音樂（music.json）

1. 把音檔放進 `assets/audio/music/`。
2. 在 `music.json` 的槽位填檔名，例如 `"title": "title_theme.ogg"`。
3. 進階寫法：`"boss": { "file": "boss.ogg", "volume": 0.8, "loopStart": 12.5, "loopEnd": 96 }`
   - `volume`：這首的音量（0–1，預設 1，再乘上設定的音樂音量）。
   - `loopStart`／`loopEnd`：秒數。有前奏的曲子設 `loopStart`，播完一次後從那裡開始循環；沒設就整首循環。
4. `_crossfadeSeconds`：換曲時舊曲淡出、新曲淡入的秒數（預設 1.5）。

規則：
- 全部循環播放；換畫面時淡入淡出。前後兩個槽是同一個檔案時（例如地圖 → 同區的房間）不會重頭放。
- 槽沒填時會「退回」：`zone_<區域>` → `zone_default`；`boss_<區域>`、`boss_final` → `boss`。所以最少只要填 `zone_default` 和 `boss` 就有基本配樂。
- 填了但檔案不存在或壞掉：瀏覽器主控台警告一次，那一首改成安靜，其他照常。
- 網址加 `?mute=1` 時音效和音樂都靜音。

| 槽位 | 何時播放 | 建議檔名 |
|---|---|---|
| `title` | 標題畫面 | `music/title.ogg` |
| `lobby` | 大廳（選角、既視感、星座）與圖鑑 | `music/lobby.ogg` |
| `zone_default` | 任何區域沒有自己的曲子時 | `music/zone_default.ogg` |
| `zone_duskhusk` | 暮穗林：地圖與一般房間 | `music/zone_duskhusk.ogg` |
| `zone_inkcourt` | 靛痕庭 | `music/zone_inkcourt.ogg` |
| `zone_darkcave` | 礦潮穴 | `music/zone_darkcave.ogg` |
| `zone_kilnridge` | 熔脊 | `music/zone_kilnridge.ogg` |
| `zone_frostflint` | 霜燧峰 | `music/zone_frostflint.ogg` |
| `zone_windmast` | 風桅群島 | `music/zone_windmast.ogg` |
| `zone_hushbell` | 寂鐘原 | `music/zone_hushbell.ogg` |
| `zone_pivotlight` | 樞光庭（最終區） | `music/zone_pivotlight.ogg` |
| `boss` | 首領戰（任何區域沒有自己的首領曲時；也包含特殊／隱藏首領） | `music/boss.ogg` |
| `boss_duskhusk` | 暮穗林首領戰（裂冠） | `music/boss_duskhusk.ogg` |
| `boss_inkcourt` | 靛痕庭首領戰 | `music/boss_inkcourt.ogg` |
| `boss_darkcave` | 礦潮穴首領戰 | `music/boss_darkcave.ogg` |
| `boss_kilnridge` | 熔脊首領戰 | `music/boss_kilnridge.ogg` |
| `boss_frostflint` | 霜燧峰首領戰 | `music/boss_frostflint.ogg` |
| `boss_windmast` | 風桅群島首領戰 | `music/boss_windmast.ogg` |
| `boss_hushbell` | 寂鐘原首領戰 | `music/boss_hushbell.ogg` |
| `boss_final` | 最終首領（樞光庭：三誓斷界者） | `music/boss_final.ogg` |
| `victory` | 結算：勝利 | `music/victory.ogg` |
| `defeat` | 結算：失敗 | `music/defeat.ogg` |

「首領戰」＝在首領房裡、房間還沒清完，或房裡有活著的首領。首領倒下、房間清完後回到該區的曲子。
建議檔名只是建議；`music.json` 裡填什麼檔名就讀什麼（路徑相對於 `assets/audio/music/`）。
新增區域時要在 `music.json` 補 `zone_<區域>`、`boss_<區域>` 兩格（`npm test` 的 audio_slots 測試會提醒）。

---

## 音效（sounds.json）

1. 把檔案放進 `assets/audio/`（和 `sounds.json` 同一層）。
2. 編輯 `sounds.json`，例如 `"hit": "sword_hit_01.ogg"`，或 `"hit": ["hit_a.ogg", "hit_b.ogg"]`（陣列＝每次隨機挑一個，自動加一點音高變化）。
3. 重新整理遊戲。沒填的鍵仍用合成音效；檔案讀取失敗也會自動退回合成音效。

格式：`{ "音效鍵": "檔名" | ["檔名", ...] }`；以 `_` 開頭的鍵是說明，不會被讀。

| 鍵 | 何時播放 |
|---|---|
| `swing` / `swing_heavy` | 普攻揮刀 / 暴擊揮刀 |
| `hit` / `crit` / `hit_hero` | 打中敵人 / 暴擊命中 / 英雄受傷 |
| `death` / `boss_death` | 敵人死亡 / 首領倒下 |
| `dodge` / `perfect_dodge` | 迴避 / 見切（完美迴避） |
| `parry` / `thrust` | 格擋成功 / 突刺 |
| `slam` | 敵方重擊、首領範圍攻擊落地 |
| `spit` | 敵人吐彈（苔囊等） |
| `shot` | 英雄射擊（遠程角色的普攻、綴頁之書的射擊） |
| `door_seal` / `room_clear` | 封門 / 清房 |
| `shrine` / `pickup` | 祭壇出現 / 撿起物品 |
| `dismantle_hold` | 按住 G 分解地上物品時（循環播放，放開或分解完就停） |
| `dismantle_break` | 物品真的被分解時的破碎聲 |
| `levelup` | 英雄升級 |
| `claim` / `ui_click` | 介面：領取獎勵 / 點擊按鈕 |
| `ambience_loop` | 環境音（循環；有填時取代合成的低音和弦，合成的風聲底噪與鳥叫仍會在） |

其他聲音（預警、技能、商店等）目前只有合成音效，沒有可替換的鍵；要加鍵時在 `src/audio/sfx.js` 該處先 `sample("新鍵")`，再把鍵補進 `sounds.json` 與上表（`npm test` 會檢查兩邊一致）。

建議來源（請遵守各站授權，部分需要登入下載）：Sonniss GDC 免費包、Freesound（注意 CC-BY 需署名）、ZapSplat、freesfx.co.uk。
使用 CC-BY 等需署名的素材時，請把作者與連結記在下方「署名」。

## 署名

（尚無）
