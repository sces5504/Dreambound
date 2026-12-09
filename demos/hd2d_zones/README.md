# 區域場景對照頁（HD-2D 各區場景：舊畫面 ↔ 新畫面）

給使用者一次看完各區 HD-2D 場景用的開發頁。左邊舊畫面（1.10）、右邊新畫面（HD-2D），同一間房、英雄站同一個點、敵人拿掉。

## 看

`npm start` → `/demos/hd2d_zones/?mute=1`

- 上面選區（有登記 HD-2D 場景主題的區自動出現，`src/render/zone_packs/` 的 `scenes`）、選房間（起點／戰鬥／商人／首領前廳／首領房）、上一間／下一間（鍵盤 ← →）。
- 點任一邊的地板：兩邊的英雄一起搬過去。「英雄回原位」回到預設的點；「打一場」：兩邊用同一個種子跑自動駕駛（戰鬥房與首領房）。
- 每區的說明在 `captions.js`（新區合併後補一筆，鍵＝區域 id；沒寫的會顯示「說明還沒寫」）。
- 「截圖集」分頁：`docs/img/hd2d/zones_compare/` 的靜態圖（`index.json`）。
- 網址 `#zone.darkcave/room.spec_0117` 直接跳到那一間；`?gallery=1` 直接開截圖集。

## 重截圖片（新區合併後，例：寂鐘原 #44、樞光庭 #45）

1. 先在 `captions.js` 補那一區的說明（照那一區的施工筆記 `docs/hd2d/E5_*.md`、`E6_*.md`）。
2. 用存檔模式開伺服器：`node tools/serve.mjs --save`（或 `SAVE_CAPTURES=1 npm start`；可加 `PORT=5287`）。存檔只寫進 `docs/img/hd2d/zones_compare/`，檔名只能是英數字＋`.jpg`／`.json`／`.md`；平常的 `npm start` 不開。
3. 開 `/demos/hd2d_zones/?mute=1&capture=1`（或頁面上按「重截截圖」；代理可以呼叫 `await window.__zonesCapture()`，回傳 `{ images, warnings }`）。分頁在背景也能截（不靠 requestAnimationFrame）；6 區約 30 秒。
4. 狀態列出現「截圖完成：N 張」。每區截：起點、2 間戰鬥（第一間＝那一區場景快照的房間）、商人、首領前廳、首領房（沒有的種類跳過、列在 warnings）。同時重寫 `index.json`（截圖集讀）與 `README.md`（目錄＋每區說明）。
5. 截到一片空白的畫面會停下來並報錯（狀態列）。`git status` 看新增／改了哪些圖。

## 檔案

- `index.html` 排版；`page.js` 即時對照（選單、點地板、打一場）；`gallery.js` 截圖集；`capture.js` 重截（拼圖、存檔、README）。
- `frame.html`＋`frame.js` 一個畫面（`?view=hd2d`＝新畫面，其他＝舊畫面）：建房間用量測頁的 `demos/perf/scenes.js` `buildWorld`（`nodeType` 選用：起點、商人、前廳不打架）；對外 `window.__frame`。也可以單獨開：`frame.html?view=hd2d&zone=zone.darkcave&room=room.spec_0117&mute=1`。
- `rooms.js` 區與房間的清單、英雄的位置（首領房＝場地北邊邊緣往南 6 單位、商人房＝攤位中間的營火往東 2.5、往南 1.5、戰鬥房＝第一個戰鬥區段中心、其他＝出生點）、截圖清單。測試 `tests/hd2d_zones_page.test.mjs`。
