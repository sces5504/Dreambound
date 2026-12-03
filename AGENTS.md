# AGENTS.md — 給 Codex 做音效／音樂用的專案規範（Dreambound／幻夢深境）

> 這份只給 **Codex 做音效與音樂** 時使用。Claude（以及其他工作，例如多人遊戲）照 `CLAUDE.md`，不讀這份。

> **黃金準則（最優先）**
> **Keep this app organized so a beginner can read it. Before writing anything new, check if it already exists.**
> 讓這個專案保持整齊，新手也讀得懂。寫任何新東西之前，先確認它是不是已經存在（先 grep `src/`、`tests/`、`docs/`、`assets/`，有就擴充，不要另寫一份）。

這是一個純 JavaScript、無建置步驟的俯視角動作 Roguelite（`npm start` 開本機伺服器，`npm test` 跑全部測試）。
完整的檔案地圖、守則與目前進度在 **`CLAUDE.md`**（檔案地圖）與 **`docs/PROGRESS.md`**（最上面＝最新）。開工前先讀這兩份。

---

## 1. 通用規則（所有任務）

1. **一個檔案只做一件事**；檔頭 2–5 行註解說明「負責什麼、誰呼叫它」。命名直白。資料放 `src/content/`、模擬邏輯放 `src/sim/`、流程放 `src/run/`、畫面放 `src/render/`、介面放 `src/ui/`、聲音放 `src/audio/`。
2. **玩家看得到的文字**一律寫在 `src/content/locale.js`（繁體中文）。
3. **模擬必須可決定**：`src/sim`、`src/run`、`src/content` 裡禁止 `Math.random()`、`Date.now()`、`performance.now()`（用 `src/sim/rng.js`）。顯示層與聲音層可以用自己的亂數。
4. **測試**：改完一定跑 `npm test`，必須全部通過。`npm run goldens`（重生回放基準）只有在遊戲邏輯真的改變時才可以跑，而且要在 `docs/PROGRESS.md` 寫原因。
5. **紀錄**：每完成一個階段，在 `docs/PROGRESS.md` 最上面加一段（做了什麼、還沒做什麼、假設）。新增／搬移檔案要同步更新 `CLAUDE.md` 的檔案地圖。
6. **別的 AI 同時在改這個專案**：只動你的任務範圍內的檔案；不要重排、重新格式化、搬移或「順手修」別人的檔案；不要回復你沒寫的改動。
7. **Git**：在自己的分支工作，只提交你範圍內的檔案；不要動 `.claude/`、`tests/goldens/`、`tests/cases/`（除非任務就是它們）。
8. 瀏覽器預覽一律加 `?mute=1`（使用者要求預覽分頁要靜音）。

---

## 2. 音效／音樂任務的專屬規範（最重要：只能改聲音）

**你只能新增或修改下列路徑：**

| 可以動 | 用途 |
|---|---|
| `src/audio/**` | 所有聲音程式：`sfx.js`（事件 → 音效、合成音、音檔槽）、`music.js`（背景音樂槽與選曲）、`prefetch.js`（讀取畫面預先下載）；可以新增檔案（例：`src/audio/sound_recipes.js` 音效配方表、`src/audio/ambience.js` 環境音） |
| `assets/audio/**` | 音檔、`sounds.json`、`music.json`、`README.md`、`CREDITS.md`（來源與授權） |
| `tests/audio_*.test.mjs` | 聲音相關的測試（可新增） |
| `docs/AUDIO.md`、`docs/AUDIO_REQUESTS.md` | 聲音設計文件；需要別的檔案配合時寫在 REQUESTS（見下） |
| `docs/PROGRESS.md`（只在最上面加自己的一段）、`CLAUDE.md`（只改 `src/audio`／`assets/audio` 那幾行檔案地圖） | 紀錄 |

**絕對不可以改：** `src/sim/**`、`src/run/**`、`src/content/**`（含 locale）、`src/render/**`、`src/ui/**`、`src/main.js`、`src/input/**`、`index.html`、其他測試、回放基準、工具腳本。
聲音不能影響遊戲的任何其他行為：不改數值、不改時序、不改畫面、不改存檔。**如果你發現需要別的檔案多傳一個資料或多一個呼叫點**，不要自己改，寫進 `docs/AUDIO_REQUESTS.md`（要什麼、為什麼、建議改哪一行），由主線處理。

**聲音層已有的掛點（都是唯讀輸入）：**
- `audio.handleEvents(events, world)`：每個 tick 的模擬事件（`{ kind, …資料 }`）＋事件所在的房間 `world`（查 `world.entities`、`world.content` 用）。
- `audio.ui(kind)`：介面音（hover、click、open、close、equip、deny、start、claim）。
- `audio.update({ view, session, world, paused })`：每幀呼叫，給環境音、選單氛圍用。
- `audio.playMusic(slot)` ＋ `src/audio/music.js` 的 `pickMusicSlot`：背景音樂選曲。
- `audio.dismantleHold(p)`：按住 G 分解的進度（0–1）。
- 音量：`audio.setVolume`（音效）、`audio.setMusicVolume`（音樂），由 Esc → 設定控制。`?mute=1` 必須完全安靜。

**品質與一致性：**
- 整個遊戲要有**一致的音色**（暗色森林、溫暖光、像素奇幻；跟特效一樣「依招式／效果不同而不同」，但聽起來是同一套）。
- 來源（使用者已授權自行下載）：jsfxr（https://github.com/grumdrig/jsfxr ）、Freesound（https://freesound.org ）；也可以自製，但品質要好。
  每個檔案在 `assets/audio/CREDITS.md` 記來源網址、作者、授權。**優先 CC0**；CC-BY 要寫署名；**不要用 NC（禁止商用）或 Sampling+ 授權**的素材（遊戲目標是商業品質）。jsfxr 產生的音效把參數存下來（可重做）。
- 格式：`.ogg`（Vorbis／Opus），44.1 或 48 kHz；音效峰值約 −3 dBFS、彼此響度一致；音樂整體響度一致、可無縫循環（可用 `music.json` 的 `loopStart`／`loopEnd`）。控制總大小（讀取畫面會先全部下載）。
- 同時發聲要節制（`sfx.js` 已有 `throttle`），大量命中時不能爆音。

**測試：** `npm test` 必須全過（尤其 `tests/audio_slots.test.mjs`：`sounds.json` 的鍵要等於 `sfx.js` 裡 `sample()` 用到的鍵、README 要列每個鍵）。不要跑 `npm run goldens`。
