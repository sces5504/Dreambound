# 區域場景頁（HD-2D 各區場景）

給使用者一次看完各區 HD-2D 場景用的開發頁：選一間房、英雄站在固定的點、敵人拿掉。
G 段（#50，2026-12-11）刪掉舊畫面之前，這一頁左邊是 1.10 舊畫面、右邊是新畫面；現在只有新畫面。1.10 的樣子留在截圖集裡 G 段之前拍的圖（左舊右新）。

**注意：重截會用同樣的檔名蓋掉這些左舊右新的圖**（之後只剩 git 歷史裡有 1.10 的樣子）。G 段改了畫面程式，截圖集會把每張都標成「要重拍」；要留 1.10 的對照，重截之前先把 `docs/img/hd2d/zones_compare/` 複製一份。

## 看

`npm start` → `/demos/hd2d_zones/?mute=1`

- 上面選區（有登記 HD-2D 場景主題的區自動出現，`src/render/zone_packs/` 的 `scenes`）、選房間（起點／戰鬥／商人／首領前廳／首領房）、上一間／下一間（鍵盤 ← →）。
- 點地板：英雄搬過去。「英雄回原位」回到預設的點；「打一場」：固定種子跑自動駕駛（戰鬥房與首領房）。
- 說明＝這間房的場景主題的 `about`（`{ title, text, notes }`，寫在 `src/render/zone_packs/zone_<區>_scene.js` 的主題裡；特殊首領房用自己的）。新區照 `docs/hd2d/D1_ZONE_RECIPE.md` 做、主題寫 `about`，這一頁不用改任何檔（#62）。
- 「截圖集」分頁：`docs/img/hd2d/zones_compare/` 的靜態圖（`index.json`）。
- 網址 `#zone.darkcave/room.spec_0117` 直接跳到那一間；`?gallery=1` 直接開截圖集。

## 重截圖片（新區合併後、或截圖集說「要重拍」時）

**一步**：`node tools/serve.mjs --save` 開著，瀏覽器開 `/demos/hd2d_zones/?mute=1&capture=1`（一進來就重截全部；代理可以呼叫 `await window.__zonesCapture()`）。細節：

1. 說明不用另外寫：截圖的 README 與截圖集直接用每區場景主題的 `about`。
2. 用存檔模式開伺服器：`node tools/serve.mjs --save`（或 `SAVE_CAPTURES=1 npm start`；可加 `PORT=5287`）。存檔只寫進 `docs/img/hd2d/zones_compare/`，檔名只能是英數字＋`.jpg`／`.json`／`.md`；平常的 `npm start` 不開。
3. 開 `/demos/hd2d_zones/?mute=1&capture=1`（或頁面上按「重截截圖」；代理可以呼叫 `await window.__zonesCapture()`，回傳 `{ images, warnings }`）。分頁在背景也能截（不靠 requestAnimationFrame）；6 區約 30 秒。
4. 狀態列出現「截圖完成：N 張」。每區截：起點、2 間戰鬥（第一間＝那一區場景快照的房間）、商人、首領前廳、首領房（沒有的種類跳過、列在 warnings）。同時重寫 `index.json`（截圖集讀）與 `README.md`（目錄＋每區說明）。
5. 截到一片空白的畫面會停下來並報錯（狀態列）。`git status` 看新增／改了哪些圖。

## 檔案

- `index.html` 排版；`page.js` 即時畫面（選單、點地板、打一場、說明＝場景主題的 about）；`gallery.js` 截圖集（每張圖的拍攝版本、要不要重拍）；`capture.js` 重截（拼圖、存檔、記版本、README）；`build_note.js` 拍攝版本 vs 現在的畫面程式（純函式）。
- `frame.html`＋`frame.js` 畫面：建房間用量測頁的 `demos/perf/scenes.js` `buildWorld`（`nodeType` 選用：起點、商人、前廳不打架）；對外 `window.__frame`。也可以單獨開：`frame.html?zone=zone.darkcave&room=room.spec_0117&mute=1`。
- `rooms.js` 區與房間的清單、英雄的位置（首領房＝場地北邊邊緣往南 6 單位、商人房＝攤位中間的營火往東 2.5、往南 1.5、戰鬥房＝第一個戰鬥區段中心、其他＝出生點）、截圖清單。測試 `tests/hd2d_zones_page.test.mjs`。

## 截圖是哪一版拍的、要不要重拍（#62）

- 拍的時候 `capture.js` 向伺服器要 `/__build`（`tools/serve.mjs`）：`commit`（短的）、`dirty`（畫面相關的資料夾有沒提交的改動）、`stamp`＝**畫面程式的指紋**（`tools/render_stamp.mjs`：`src/render`、`src/content/scene_placements`、`src/content/room_layouts`、`src/vendor/three` 每個檔的路徑＋內容的雜湊）。記進 `index.json`（整份的 `build` 與每張圖的 `build`）與截圖的 `README.md`。
- 「截圖集」分頁再要一次現在的 `/__build`，每張圖下面標「拍攝版本 …：跟現在的畫面程式一樣」或「畫面程式之後改過，請重拍」；有要重拍的，最上面一條橘色提示（`build_note.js`）。
- 指紋只看會影響畫面長相的檔：截圖本身 commit 進去、改文件、改測試都不會變成「過期」；改了場景主題的 `about` 會（截圖的 README 也要跟著重寫）。
- `#62` 之前拍的截圖沒記版本：一律提示要重拍。線上版（靜態網站）沒有 `/__build`：顯示「無法比對」。
- 看現在的指紋：`node tools/render_stamp.mjs`。

## 給協調者（#62）

- 進度一行：**#62 做完**：區域場景對照頁的說明從場景主題的 `about` 讀（13 個主題：八區＋五間特殊首領房都寫了；原本 `captions.js` 的文字原樣搬進去、樞光庭與特殊首領房照 E6 的筆記新寫），`captions.js` 刪掉；新區照 D1 做、主題寫 `about` 就自動出現。截圖記下拍攝版本（commit＋畫面程式的指紋，伺服器 `/__build`），截圖集逐張標出、跟現在的程式不一樣就提示要重拍；一步重拍＝`node tools/serve.mjs --save` ＋ `/demos/hd2d_zones/?mute=1&capture=1`。測試：每個場景主題都有 `about`、房間的說明照自己的主題、版本比對、指紋。
- **截圖集沒有重拍**（#60 重做暮穗林／靛痕庭之後會整批過期、圖會跟 #60 衝突）：現在的 36 張是 #62 之前拍的、沒記版本，截圖集會提示「要重拍」。#60 合併後重拍一次就好（寂鐘原、樞光庭也會第一次進截圖集）。
- 檔案地圖：`demos/hd2d_zones/` 那一行把「captions.js 每區的說明」換成「說明＝場景主題的 about（rooms.js aboutOf）、build_note.js 截圖的拍攝版本 vs 現在」；`tools/` 加「`render_stamp.mjs` 畫面程式的指紋（src/render、景物擺放資料、房間佈局、three.js；serve.mjs 的 GET /__build）」；`tools/serve.mjs` 那一行加「GET /__build」。
- **D1_ZONE_RECIPE.md 要加一行**（#60 在改這個檔，這裡沒動）：「主題寫 `about: { title, text, notes }`（演示頁與截圖集讀；`src/render/hd2d/scene_theme.js` 檔頭有欄位說明）」。
- 代替使用者決定的：說明的欄位叫 `about { title, text, notes }`（原本的 look／decisions）；「過期」只看畫面相關的四個資料夾的內容（改場景主題的 `about` 也算，因為截圖的 README 會帶它）；特殊首領房不在對照頁的選單裡（不在任何區域的房間池；跟之前一樣），`about` 先寫好、之後要放進對照頁再說。
