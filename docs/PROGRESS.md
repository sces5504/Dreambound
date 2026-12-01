## 多人：真實網路實測後——客端被拉回、敵人移動卡卡的（2026-12-01，分支 mp/framework）
使用者用線上版在兩台電腦之間測：「客端操作還是不流暢，常常有被拉回去的感覺，看敵人的移動也卡卡的」。同機兩分頁測不出來（幾乎零延遲、零抖動）。
**重現方式**：假網路加「偶爾卡一下」（`transport_memory.js` 新選項 `spike: { chance, ms }`＝每則訊息有機率多卡一段時間，後面的訊息被它擋住再一起到——可靠有序通道掉包重傳就是這樣）。
量測腳本的做法寫進了測試（`tests/net_core.test.mjs`「網路偶爾卡一下…」）。**原因有三個，都修了**：
1. **房主的輸入排隊**（`host.js commandFor`）——被拉回的主因。以前：沒收到新輸入就「沿用上一筆繼續走」（多走的那幾步客端沒有對應的輸入 → 畫面被往前推）、輸入一次湧到超過 4 筆就「併成一筆」（少走幾步 → 被拉回去）。
   現在守住「一筆輸入＝英雄走一步」：等不到輸入的 tick 英雄**站著等**；輸入湧到時一個 tick **多補走**最多 2 筆（只補移動，用模擬同一個移動公式與碰撞；按鍵併進這個 tick 的命令，不會掉）；
   排隊裡留 1 筆當緩衝，常常「差一點」等不到就自動加大（最多 4 筆）、穩定後慢慢縮回。晚到／順序亂掉的輸入插回該在的位置。
2. **客端的畫面時鐘**（`client.js`）——敵人卡卡的主因。以前：別人的位置畫在「最新一份狀態到達的時間 − 3 tick」→ 封包到達忽快忽慢，畫面就一頓一頓。
   現在：用最近 4 秒的狀態估房主時鐘（速度用趨勢線——房主跑不滿 60 次／秒也估得到；基準取最快到的那 5%），畫面時間照自己的時鐘穩定前進、每幀最多校正 0.1 tick；
   buffer 依抖動自動調（3–12 tick）；狀態來不及時照最後的速度往前推最多 9 tick（150 毫秒），再久才停住等。瀏覽器裡用 `performance.now()` 記每份狀態真正到達的時間。
3. **客端每個 tick 都把所有還沒確認的輸入重送一次**（最多 30 筆 × 每秒 60 包）：在可靠通道上完全多餘，延遲越高上行越大，會把通道塞住。改成每筆只送一次（會掉包的測試假網路才重送，`transport.lossy`）。
**量到的數字**（客端繞圈走 30 秒／房主機器人打怪 30 秒；同一個假網路、同一個種子，改之前 → 改之後）：
| 網路 | 自己走路「倒退」的幀數 | 自己走路「忽快忽慢」的幀數 | 敵人「突然停住」的次數 |
|---|---|---|---|
| 20ms、無抖動 | 0 → 0 | 0 → 0 | 7 → 7（本來就有的自然停頓） |
| 20ms＋抖動 10＋2% 卡 100ms | 23 → 0 | 87 → 0 | 15 → 5 |
| 20ms＋抖動 10＋5% 卡 60ms | 19 → 0 | 106 → 0 | 67 → 10 |
| 40ms＋抖動 20＋2% 卡 150ms | 28 → 0 | 108 → 0 | 325 → 28 |
| 80ms＋抖動 40＋2% 卡 200ms | 106 → 0 | 277 → 0 | 386 → 15 |
代價：卡住的那一小段時間，房主那邊的英雄是站著的（之後補走追上）——隊友會看到他頓一下再快走幾步；自己的畫面不受影響。
測試控制台 `mp` 多了診斷數字：房主看每個座位「等不到輸入幾次／補走幾筆／緩衝幾筆」，客端看「別人的位置晚幾毫秒／到達時間抖動／房主速度／往前推與停住等的幀數」——**還是卡的話請使用者把這幾行貼回來**。
測試：net_core 加 3 項（輸入排隊：站著等、補走一步不丟、湧到的按鍵照樣生效；卡頓網路下自己不倒退、敵人不急停；房主跑不滿 60 次／秒）。`npm test` 923 通過，單人基準不變。
**沒有驗證的**：這是用假網路重現的，真實網路的實際原因可能還有別的（例如房主分頁被擋住、其中一台電腦掉幀）；預覽面板隱藏時瀏覽器的計時不準，所以這次沒有瀏覽器裡的時間數字，只確認兩個分頁連線、進房、console 無錯。

## 多人：使用者手動測試後的第一輪（2026-12-01，分支 mp/framework）— 七項都做完了
使用者回報：①「還不是正式規則」的五項要照規格做（首領之魂每人一次、商店每人分開、過房目的地照規格、詛咒與清醒夢作用在所有人、Q/W/E/R 要預測）
②清醒夢、難度等只能由房主選 ③大廳右邊滑鼠移上去會一直抖。每一項各自提交（不推送）。**做完的打勾，沒打勾的＝還沒做**：
- [x] **大廳右欄抖動**：原因＝右欄的面板自己當捲動區，而面板的裝飾角（`.panel::after`，在框外 5px）讓它多出 5px 的捲動範圍 → 滑過按鈕時捲軸忽有忽無、內容寬度變來變去（按鈕文字換行又換回來）。
  修正：捲動移到內層 `.lobby-side-scroll`（`scrollbar-gutter: stable`），面板本身不捲動。瀏覽器裡用「每幀記錄版面」確認滑過各處版面不再改變（一般與選了靈薄獄的長內容都測過）。
- [x] **只有房主能選全隊的設定**（難度、幻膚、種子、靈薄獄、清醒夢）：客端的畫面照房主的顯示、控制項停用並標「由房主決定」（`screen_lobby.js followHost`、`state.hostLocked`）；
  房主一改就送出（以前只在大廳剛好重畫時才送，而且只送清醒夢的數量）；靈薄獄開局時房主這邊把每個人的既視感拿掉（`mp_boot.js startPlayers`）。大廳重畫（座位／設定變了）不再重播進場動畫、保留捲動位置。
  測試：net_lobby 加 1 項；兩個分頁實測（房主選困難 → 客端顯示困難、其他難度與靈薄獄／清醒夢／幻膚／種子都不能按）。
- [x] **首領之魂每人一次**（規格 BOSS_SOUL、COOP_RULES 第 4 節）：`run.js` 把首領之魂拆成「升級」「金幣夢塵」「專屬掉落」三段（單人照原順序一次做完，亂數不變）；多人 `bossSoulUse`（每人升級一次，`shrine.usedBy` 記玩家 id）、
  `bossSoulBurst`（全部還能作戰的英雄都用過才爆發一次：金幣夢塵抽一次、每人一份；專屬掉落每人各抽一次並保留給他）。session：`coopSoulUse`、每 tick `coopSoulBurstCheck`（倒地／失聯／離開的人不擋）。
  「請打開編輯面板」改成每個座位各一個（以前客端按 F 會打開房主的面板）：房主把次數放進那位玩家的提示（`loot.ui.editReq`），客端看到變大就開。新事件 `bossSoul.take`（祭壇上方浮字）。
  另外：`forPlayer(i)` 期間 `world.loot` 換成第 i 位的那一份（之前永遠是第一位的；商店每人一份需要）。
  **假設**：出口不因為還有人沒用首領之魂就鎖住（本作單人本來就能不拿直接走；規格是全員用過才解鎖出口）。測試：coop_run 加 1 項、net_core 加 1 項（客端走編輯面板）。存檔：祭壇多一個 `usedBy` 欄位（只有多人）。
- [x] **商店每人一份**（規格 COOP_RULES 第 3 節；驗收 shop.01、shop.04，shop.02 的「刷新只動自己的、重開不重抽」）：`shops` 改成每位玩家各一份（`players.js PLAYER_FIELDS`）。
  第一位照舊在 `enterNode` 進貨（亂數順序不變），其他人接著各進自己的（`run.js stockShopFor`，session.chooseNode 呼叫；用同一條掉落亂數、每個人自己的星座決定價格與件數）。
  買東西只扣自己的金幣、只少自己的貨，買到的掉在地上並保留給買的人（`claim`）；白金幣刷新只換自己的。換區時所有人的貨架一起清空。舊的多人存檔讀進來時補欄位（`migrateCoopRun`）。
  還沒做：規格的「重送同一個購買請求回原結果／過期的商品版本拒絕」（shop.03；買東西走的是按鍵 F，不是一次性請求）、出售（shop.05）沒有另外寫測試（本來就只能賣自己手上的）。測試：coop_run 加 1 項。
- [x] **詛咒與清醒夢作用在所有人**：詛咒與清醒夢是全隊共用的一份（房主選、一份世界狀態），效果照到每位英雄。
  - 詛咒（`src/sim/curses.js`）：英雄身上的效果（屬性、受傷加重、施法自傷…）本來建房時就每位英雄各套一次；這次把**計時與狀態**改成每位英雄各一份——心錨、誘夢病、淡憶、夢遊、觸電的冷卻、貪命／虛夢的冷卻、技能封鎖（靜夜、淡憶、僵夢病）、亂數。
    做法 `curseBag(world, hero)`：第一位英雄的資料仍放在 world 上原本的欄位（`slotLocks／curseState／curseRng／curseCd`，單人的狀態位置與亂數完全不變、基準不動），其他英雄放 `world.curseBags[英雄 id]`（亂數種子多帶英雄 id）。
    `slotLocked(world, slot, hero)`、`editLocked(world, op, hero)` 多一個英雄參數；`tickCurses` 逐位英雄跑（多人時以他為焦點）；誘夢病的落雷追被標記的那位；畫面 `curse_fx.js` 每位英雄各畫一個心錨（`curseAnchors`）；HUD 的封鎖圖示看自己的。
  - 清醒夢（`src/sim/lucid_dreams.js`）：魚鱗的累積量每位英雄各算各的（`fishScalesOf`；第一位用原欄位，其他人 `fishScales.more[座位]`；存檔 `run.lucidState.fishScales<座位>`，`lucid_run.js scalesKey`）；虛命繩清房後每位站著的英雄都回復；指引祭壇恢復的是使用者自己的魚鱗。深創、慎水母本來就每位英雄各掛。
  - session：提交之後如果詛咒變了（拿到／解除），**每個座位的英雄都重建**（以前只重建提交的人，隊友要等自己下次提交）；重建時保留倒地／失聯／離開的狀態。清房／離開時其他玩家的技能跨房狀態與魚鱗量也寫回（`syncPersist` 每位玩家）。
  - 假設：貪命／虛夢被打掉的金幣／夢塵，看的是被打那位身上的量，扣的是這個房間全隊要平分的那一筆。多人限定詛咒（暗慾、間歇爆裂）、虛命繩的倒地部分仍在第二版清單。
  - 還沒改的（PLAN「M4 還沒做的」仍列著）：`room_mods.js`、`batches/roommods_more.js`（房間修飾器的英雄加成、回血光環、黑雨落點）、`hunted.js`（迎接波位置）、`room_build.js`（刷怪點距離）、`encounter.js`（舊矩形房開戰線）——使用者這次沒點名，留在清單。
  - 測試：coop_run 加 2 項（詛咒 6 個檢查點、清醒夢 5 個）；單人基準 29/29、replay 6/6 不變。
- [x] **過房的目的地由提案的人選**（規格 COOP_RULES 第 7 節「目的地提案」；使用者決定 Q12；驗收 travel.01–03 的本作部分）：
  在出口按 F 的人被請去開地圖（`session.requestMap`，每個座位各一個；客端經 `loot.ui.mapReq`），房間不暫停；點相鄰的節點＝`session.proposeNode(節點)`（客端走一次性操作 `act: "travel"`，房主重新檢查：人在出口旁、還能作戰、節點相鄰、沒有首領）。
  提案帶目的地 → 倒數 6 秒（全員準備 0.4 秒）→ **全隊直接進那個房間，不再經過地圖畫面**。提案中別人在出口按 F＝準備；選了不同的目的地＝取消舊提案換新的（同時只有一個）；按住 G 取消；只剩一位能作戰＝選了就走。
  出口沒有得選的（首領房→下一區／下一週目、「初始之夢」裂隙、樞光庭指定的下一間、通關）＝不帶目的地的提案，跟之前一樣。
  介面：地圖畫面多一個「選擇模式」（`mapScreen(…, { picking: true })`：上方提示＋取消鈕，Esc 也能取消；`main.js pickingNode`）；橫幅顯示「某某要帶全隊前往『戰鬥』 n」（沒揭露的節點顯示未知；`hud_coop.js`）。
  **順便修掉的問題**：直接進下一間房時（以前只有樞光庭、裂隙、首領前廳會這樣），其他玩家的生命／等級是在「下一間房建好之後」才寫回，等於帶著舊值進房，而且他們的進房快照被清掉 → 存檔驗證失敗。
  現在一律在建下一間房之前寫回（`coopSyncPlayers`；換區的倒地解除與貨架清空在 `coopZoneReset`）。
  **假設（規格沒有對應）**：開局與換區後的第一張地圖沒有出口可以提案 → 仍由房主在地圖畫面選（客端看到「房主正在選下一個房間」）。規格「出口走得到的地上還有無主的記憶／精華就不能走」仍沒做。
  測試：coop_run 的過房測試改寫（目的地、拒絕不合法節點、換提案、等手上物品、只剩一位、倒地帶到下一間）、net_core 加 1 項（客端提案）並改寫換房間那項；測試用的機器人會自己選目的地（`answerMapRequests`、`net_harness`）。
  兩個分頁實測：客端在出口按 F → 地圖 → 點節點 → 兩邊橫幅「P2 要帶全隊前往『戰鬥』」→ 6 秒後兩邊都進了那一間，console 無錯。
- [x] **技能（Q/W/E/R）與各角色特殊位移的客端預測**：新檔 `src/net/predict_sandbox.js`。做法＝按下技能鍵的那一刻，拿「房主最新狀態」做一份用完就丟的複本，
  在上面跑**真正的** `updateHero`＋技能處理器（不是每個技能寫一份預測），得到：會不會施放（暈眩、沉默、封鎖、冷卻、再按、優先順序都是模擬自己判斷）、起手的動作姿勢、
  起手那個 tick 的特效事件（只收 `skill.fx／cast／swing／dodge`）、接下來每個 tick 技能造成的位移、冷卻。`client_predict.js` 把這些先在本機播：
  姿勢立刻擺、起手特效與音效立刻播、位移照每 tick 的量用同一份碰撞重走、技能列先顯示冷卻；房主的同一個事件到了丟掉不重播（比對 種類＋技能＋階段，不再只比種類）；
  房主確認後以房主為準，房主沒施放（或處理到那筆輸入卻沒有對應動作）就收掉。傷害、命中、擊殺、掉落一律只等房主。
  不預演的情況：手上拿著物品（技能鍵＝放進槽）、暈眩／被擊退（順便清掉舊的預演）、已經有一個技能在預演、房主超過輸入保留窗沒確認（停擺／斷線）、沙盒跑不動（丟錯誤＝等房主）。
  **量測**（`tests/net_predict.test.mjs` 第一項，新增技能／角色會自動涵蓋）：121 個可主動施放的技能（Q／R／通用／位移槽）用硝徑量一輪，再用 8 位可玩角色各自的起始 Q／R／位移技能量一輪，共 165 組；
  測試情境下房主真的施放了 152 組，152 組全部預演成功——動作種類、位移（誤差 < 0.3 格）跟房主一致；起手特效 143 組完全一樣，另外 9 組是房主多了「被動掛在施放上的觸發特效」（預演的都對得上、只是少那幾個，等房主送來再播）；
  房主沒施放的 13 組預演也都說不會施放；沒有當掉；預演前後房間（障礙物、關著的格子、區段狀態）不變。
  **普攻進行中按技能**（實戰最常見）：標準普攻的動作是純資料，沙盒照樣跑完它，按鍵緩衝也是模擬自己的規則 → 算出「再過幾個 tick 才起手」（近戰等揮擊判定、遠程等射完），本機的姿勢／特效／位移都延到那一刻。
  逐 tick 比對（近戰青鋒、遠程硝徑 × 兩種技能 × 普攻開始後第 0–24 tick 按）：預演的延遲跟房主每一筆都相同。
  第一次逐角色量測時抓到葉綴整位角色預演不出來（他的被動永久替換普攻，沙盒一看到就放棄，而且是安靜地失敗）→ 改成只有「正在打被替換的普攻」時才放棄。
  機器人對打 40 秒的位置平均誤差（單程延遲 0／50／100／150ms）：0.03／0.18／0.41／0.62 格，跟加預演之前同級。
  已知限制：快照不含函式，沙盒裡的英雄沒有精華／星座掛的觸發（預演的是技能本體的起手）；只預演起手那個 tick 的特效，之後的階段（蓄力後發射、命中）等房主；
  英雄正在做別的動作（普攻以外）時不預演；事件配對用「種類＋技能＋階段」的時間窗，還不是輸入序號的精準配對。
  瀏覽器實測（客端加 100±20ms 延遲）：按 Q 的那一幀就有預演的姿勢、起手事件、冷卻，本機已前進 2 格時房主還在原地；console 無錯。**實際手感請使用者試**。
  參考了使用者提供的 `sodrecomp/deliverables/network_reference`（比較紀錄在 docs/MULTIPLAYER_HANDOFF.md 6.8）。測試：net_predict 5 項。

**這一輪的四項影響**：單人基準＝不變（sp_baseline 29/29、replay 6/6；沒有跑 goldens）；多玩家歸屬＝首領之魂、商店、詛咒／清醒夢的狀態、過房提案都按玩家／英雄；
同步＝新增一次性操作 `travel`、提示欄位 `editReq／mapReq`、事件 `bossSoul.take`、世界欄位 `curseBags`（自動隨快照送）；存檔＝多人玩家多 `shops`，祭壇多 `usedBy`，清醒夢狀態多 `fishScales<座位>`（舊多人存檔讀進來會補）。
**另外修掉的兩個問題**（走正式大廳實測時發現）：①客端從暫停選單「回到標題」後又被自動拉回剛離開的房間（離開頁面時會再記一次重連紀錄）→ 自己離開之後不再記；
②重新載入時連線方式跟當時不同（網址少了 `net=local`）會卡在「找不到房間」→ 重連紀錄記下連線方式，不同就不自動連。
瀏覽器實測（正式大廳、同機兩分頁）：建立 → 加入 → 準備 → 全隊出發 → 兩邊進地圖（客端橫幅「房主正在選下一個房間」）→ 房主選路 → 兩邊進同一間房、客端看到隊友框；單人從大廳選困難 → 踏入暮穗林 → 地圖顯示困難，設定都能按。console 無錯。
`npm test` 920 通過。**沒有推送**（推送＝重新部署線上版，要先問使用者）。
**下一步**：使用者再測一輪；PLAN「第一版還沒照規格做完的」剩下的（選項型祭壇每人候選、發獎批次、拒絕碼、地上有無主物品不能走、房間修飾器每位英雄、仇恨規則、遺魂選房）。


## 上線：GitHub Pages（2026-12-01）
使用者：「你要幫我弄上 repo 部署好 page」；repo 名稱 Dreambound、公開（用問答確認）。
- repo：<https://github.com/sces5504/Dreambound>（公開）。推了 `main` 與 `mp/framework`。**網站：<https://sces5504.github.io/Dreambound/>**，Pages 的來源＝`mp/framework` 分支根目錄（多人版本）。加了 `.nojekyll`。
  第一次推送被中斷（一次上傳 34 MB）→ 這個 repo 的 `http.postBuffer` 調大後成功。
- **推送 `mp/framework`＝重新部署網站**（約 1 分鐘；`gh run list --repo sces5504/Dreambound` 看進度）。瀏覽器會把模組快取 10 分鐘，剛部署完測試要強制重新整理。
- **線上實測抓到並修掉一個問題**：PeerJS 的 JSON 通道單一訊息超過約 16 KB 會丟「Message too big for JSON channel」，進房的完整狀態（加上地圖資料之後）超過了 → 客端一直停在「連線到房主」。
  修正：新檔 `src/net/chunks.js`（每則訊息切成最多 4000 字的段、對面組回來），`transport_webrtc.js` 收送都走它；測試加在 net_core。同機兩分頁（BroadcastChannel）沒有這個上限，所以之前沒發現。
- 修正後在線上版本用兩個分頁、WebRTC 實測：客端入座、進房、493 份狀態 0 次跳號、看得到隊友框、房間碼、聊天（含「失去連線／回來了」系統訊息）、特效；console 無錯。**不同網路、不同電腦還沒測**（這要使用者與朋友做）。
- 注意：公開 repo 裡的文件有本機路徑（`/Users/…`）與開發紀錄；提交的作者信箱是 GitHub 的 noreply 位址。
- `npm test` 906 通過。

## 多人 M6-②＋M7：聊天、略過投票、掉線重連、續玩、名牌、控制台指令、閃避與攻擊起手預測（2026-12-01，分支 mp/framework）
使用者：「這次應該是 M6、M7 都要做完」「指令台要有測試掉線的指令，你可以再按照你的意思加入別的指令」。
- **聊天**（R5／Q8）：按 T 開輸入框、Enter 送出、Esc 取消；訊息經房主發給所有人（protocol `chat`），左下角顯示、約 9 秒後淡出；輸入時遊戲不吃按鍵、Esc 不會變成暫停。系統訊息（失聯、回來、離開）也走這裡。
- **過場略過投票**（R4）：cutscene.js `skipAgreed`——多人要每位還能作戰的英雄都按才略過，上方橫幅顯示「略過演出 n / N」；單人照舊。
- **掉線與重連**（規格 COOP_RULES 第 9 節；protocol `AWAY_MS` 5 秒、`LEAVE_MS` 60 秒，用實際時鐘）：
  host.js 記每個座位最後一次收到訊息的時間。5 秒沒消息＝失聯：英雄留在場上、站著不動、會挨打（`hero.away`）；不參與發獎、過房提案、區段到齊、物品保留，人數係數算 N 不算 A。
  60 秒內用同一個玩家 id 從新的連線報到＝坐回原座位、拿到完整狀態（生命不回滿、輸入序號重來）；超過＝離開這一局（`hero.left`：移出、不畫、不算人數），之後不能再進來。陌生人一律拒絕。
  heroes.js 新增 `isPresentHero／presentHeroes／setHeroPresence`。客端：超過 3 秒沒收到房主訊息顯示「房主沒有回應…」；重新整理網頁後 60 秒內自動連回原房間（sessionStorage 記房間碼）。
- **多人續玩**：save.js 的驗證支援多人存檔（每位玩家的視角各驗一次）。大廳的隊伍區在「這個瀏覽器有沒打完的多人冒險、而且自己是原房主」時多一顆「繼續上次的冒險（N 人）」：
  座位照存檔排好，只有原本的隊友（同一個玩家 id）能坐回去、角色不能換，陌生人被拒絕；到場的人都準備了就能「繼續冒險」，沒來的人從存檔排除（`players.js keepPlayers`）。
- **名牌**（hud_coop.js，renderer 新增 `worldToScreen`）：隊友頭上顯示暱稱（倒地／失聯會註明）；隊友在畫面外時貼在畫面邊緣並有箭頭指向他；別人保留的地上物品標「某某的」。倒地／失聯的隊友畫成半透明，離開的不畫。
- **測試控制台的多人指令**（dev_console.js；`src/net/net_debug.js` 把每條傳輸包一層測試開關）：
  `mp` 連線狀態（座位、每位多久沒消息、模擬速度、收到幾份狀態）、`drop [秒]` 模擬這一邊斷線、`back` 恢復、`lag <毫秒> [抖動]` 加延遲、
  `dropseat <座位> [秒]`（房主：假裝某位玩家斷線，填 70 可以看他被移出）、`down [座位]`／`revive [座位]`（房主：讓英雄倒地／救起，測遺魂）。drop／back／lag／mp 客端也能用。
- **M7 預測**（新檔 `src/net/client_predict.js`，使用者決定 R6 的三層）：①移動、面向（原本就有，搬過來）②攻擊起手：按下攻擊本機就先擺出揮刀／舉槍姿勢、近戰先播揮擊事件（只有標準近戰／遠程普攻）
  ③閃避：按下閃避本機就先衝刺（同一條緩動曲線與碰撞；只有標準「快步」）並先播閃避事件。房主的同一個事件到了會丟掉不重播；房主確認後動作與位置以房主為準。
- **測試**：net_core 共 15 項（新增聊天、失聯／回來、重連、保留期到了離開、預測閃避、預測攻擊起手）、net_lobby 5 項（新增續玩大廳）、coop_run 10 項（新增續玩讀檔與排除）、multi_hero 15 項（新增略過投票）。`npm test` 905 通過，單人基準 29/29、replay 6/6 不變。
- **沒能在瀏覽器裡再確認的部分**：最後這一批（聊天輸入框、名牌與箭頭、控制台多人指令、閃避／攻擊預測的實際手感）做完時預覽面板被隱藏、瀏覽器不回應，只有自動測試，沒有截圖驗證。大廳、客端地圖、隊友框、橫幅、特效修正在那之前有實際看過。
- **規格 68 個驗收場景的對應**（自動測試涵蓋的家族）：solo（sp_baseline、replay、coop_rules 的單人中性）、altar（祭壇每人一件與保留）、item（保留、撿取歸屬）、economy（平分）、pickup（回復球）、travel（提案、取消、等手上物品、首領取消）、
  combat（F 與各倍率、區段、目標）、life（倒地、復活、遺魂、全滅）、network（掉包重要完整狀態、失聯、重連、離開、陌生人、續玩）、profile（結算畫面各自寫自己的進度）。還沒涵蓋：shop（每人一份）、pause（全隊暫停＝第二版）、world／content 的逐項對照（第二版）。

## 多人 M6-①：大廳、客端的地圖畫面、多人 HUD、客端特效修正（2026-12-01，分支 mp/framework）
- **使用者回饋**：「ui不要亂做，要符合遊戲風格及一致性（之後有要加其他ui也是）」→ 拿掉原本臨時的左下角狀態列（等寬字、行內樣式），改成正式的多人 HUD；新增的介面一律沿用 style.css 的變數與元件（.panel、.btn、.kbd、.prompt-line、.hp-bar、襯線標題），文字放 locale.js。已記進記憶。
- **客端特效不正常（使用者回報）**：原因＝客端每收到一份狀態就把實體換成新物件，而特效是抓著實體物件跟隨的（投射物本體還會檢查那個物件在不在 `world.entities` 裡）→ 馬上斷掉或停在原地。
  修正（client_view.js）：同一個 id 的實體一直是同一個物件，只更新內容。另外：事件也還原內容參照；多英雄時事件記 `heroId`（world.js emit，單人不加）；畫面處理事件時以「那位英雄」為焦點（mp_session.js `drawEvents`），
  特效跟著施放的人（fx_player.js 記英雄 id）；HUD 只吃自己的事件（`ownEvents`），音效全部都播。測試：net_core 加「實體物件不換」。實測客端看得到槍口火光、彈道、命中、傷害數字。
- **大廳**：`src/net/lobby.js`（連線邏輯：入座、暱稱、選角、準備、房主設定、開始、滿了、版本不同、離開；規格：改角色或房主改設定會清掉準備、可同角色、開始後不能加入）＋ `src/net/mp_boot.js` `createLobbyController`
  （6 碼房間碼、邀請連結 `?room=碼`、瀏覽器記玩家 id 與暱稱、開始後 `takeGame()` 交出 mp 物件）＋ 大廳畫面 `src/ui/screen_lobby.js` 的隊伍區（暱稱輸入、建立房間、房間碼輸入、加入房間；在房間裡顯示座位／角色／準備狀態、房間碼、複製邀請連結、離開；
  「出發」按鈕變成房主的「全隊出發」（全員準備才能按）或客端的「準備／取消準備」）。預設用 WebRTC；網址加 `?net=local` 用同機兩分頁。測試 `tests/net_lobby.test.mjs`（4 項，最後一項從大廳一路接到遊戲）。
- **客端看得到地圖與結算**：房主進房／回地圖時把「這位玩家看到的一局」（`players.js flatRun`）一起送（room／idle 訊息的 `run`），客端替身的 `view` 跟著房主（map／results）、`run` 就是這份資料 → 直接用原本的地圖畫面與結算畫面。客端不能選路（上方橫幅「房主正在選下一個房間」）。
- **多人 HUD** `src/ui/hud_coop.js`：隊友框（暱稱、等級、生命條、倒地）、房間碼、上方橫幅（過房提案倒數＋F 準備／G 取消的按鍵提示、等誰放好手上物品、連線中、連線有問題、自己倒地、房主模擬變慢）。資料來自替身的 `session.coopInfo()` 與 `world.party`（隊伍名單）。
- 多人時 Esc 選單不暫停模擬（規格：本地選單不暫停全隊）。離開多人＝重新載入回標題。
- 瀏覽器實測（兩個分頁、`?net=local`）：建立房間 → 另一分頁用邀請連結加入、輸入暱稱 → 準備 → 房主全隊出發 → 兩邊進地圖（客端有橫幅）→ 房主選路 → 兩邊進房，客端看到隊友框。console 無錯。`npm test` 896 通過。
- 還沒做（M6 其餘）：聊天、心跳／掉線／重連、多人存檔續玩、過場略過投票、隊友名牌與畫面外箭頭、倒地／保留物品的畫面標示；M7：攻擊起手與閃避的預測。

## 多人 M5-②：過房提案（2026-12-01，分支 mp/framework）
- session.js（多人）：有人在出口（或「初始之夢」裂隙）按 F＝提案，全隊倒數 6 秒後一起離開；全員都按了＝0.4 秒後走；提案中按住 G（旁邊沒有可拆的東西、手上沒東西）＝取消；
  只剩一位還能作戰＝直接走；場上還有首領＝取消；時間到了但有人手上拿著物品＝等他（不自動丟下，`travelInfo().waiting` 列出座位）。事件 travel.propose／travel.cancel／travel.go。
- 提示：畫面左下角的多人狀態列顯示「即將全隊離開房間：n 秒（已準備 k 人）　在出口按 F＝準備　按住 G＝取消」或「等第 n 位玩家把手上的物品放好」（房主讀 `session.travelInfo()`，客端讀房主放在 `loot.ui.travel` 的資料）。
- **跟決定／規格不同的地方（先記著）**：目的地是離開後由房主在地圖上選（使用者 Q12 決定「提案的人自己開地圖選」——要等客端有地圖畫面，M6）；
  規格「出口走得到的地上還有無主的記憶／精華就不能走」沒做（本作單人本來就能留下物品）；提案提示放在狀態列，還不是正式的 HUD 元件。
- 測試 `tests/coop_run.test.mjs` 加 1 項（6 秒才走、全員準備快走、G 取消、手上有物品要等）。`npm test` 891 通過。

## 多人 M5-①：客端的操作入口、祭壇每人一件、領取權（2026-12-01，分支 mp/framework）
- **一次性操作**（protocol.js `act`／`res`）：客端送 `{ id, kind: "edit", data }`，沒收到回覆每 0.3 秒重送；房主對同一個 id 只執行一次並回同一個結果（規格 COOP_RULES 第 2 節的重複請求）。
  目前只有編輯面板（`session.edit` 的 op）：客端的面板先當作成功，真正的結果由房主之後送來的配裝決定。測試：掉包 20% 下交換 Q／R 只換一次、房主的配裝沒被動到。
- **互動提示**：房主每次送狀態前幫每位玩家算好 `nearby／nearWell／editShrine／exitConfirming／loopExit`，放在他那份戰利品資料的 `ui` 裡（host.js `refreshUiHints`），客端的 HUD 直接讀。
- **祭壇每人一件**（session.js `coopShrine`）：記憶／精華祭壇啟動一次，0.5 秒後每位「還能作戰」的英雄各抽一件、排成一排，各自保留（`item.claim`＝玩家 id）。
  **領取權**（`reservedForOther`）：別人保留的物品不能撿也不能拆；保留的人倒地就放開。自己丟出來的東西沒有保留（預設可分享）。
- 測試：`tests/net_core.test.mjs` 加 1 項、`tests/coop_run.test.mjs` 加 1 項。`npm test` 890 通過。
- **M5 還沒做**：首領之魂每人一次（`usedPlayerIds`）、商店每人一份庫存、過房提案（6 秒、取消、阻擋檢查、手上有物品要等）、客端的地圖與結算畫面、選項型祭壇每人候選、發獎批次紀錄、拒絕碼。保留中的物品在畫面上還沒有標示是誰的。

## 多人 M4：戰鬥類合作規則（2026-12-01，分支 mp/framework）— 大部分完成
規格摘要 docs/spec/COOP.md 第 2、6 節。每一項單人都完全不變（sp_baseline 29/29、replay 6/6）：F＝0 時整段跳過、不多抽亂數。
- **人數難度** 新檔 `src/sim/coop_scaling.js`：F(d)＝max(A＋(N−A)×d−1, 0)。怪物生成時生命／威力（一般 +35%／+11%、小頭目 +120%／+14%、首領 +85%／+11%，每 1 F；enemies/common.js createEnemy）、
  波數 ×(1+0.125F) 與每波數量 ×(1+0.55F)（run/encounters.js，開房時依人數；run.js 傳 `coopPlayers`）、人口上限（全場用 F、區段用「區段裡的英雄數−1」，×0.35；encounter.js）、刷怪間隔 ×clamp(1−0.3F(0), 0.5, 1)。
- **經驗**：總量 ×(1+0.5×F(1))，除以人數後隨機取整一次，每位英雄拿同一個值（progression.js）→ 全隊一起升級。**回復球**：飛向最近的英雄，他撿起時範圍內的隊友（不含倒地）各得一份。
- **倒地與復活** 新檔 `src/sim/knockout.js`：多人時生命歸零＝倒地（不能行動、打不到、不被當目標、F 算 0.55 人）；全員倒地＝`flags.heroDead`（session 4 秒後結算）；
  首領倒下 1.3 秒後每 0.25 秒救起一位、生命 40%，之後療癒之花把全員補滿（boss_heal.js 改成每位站著的英雄，使用者決定 Q15）；
  **遺魂**（簡化）：房間清完後、倒地超過 1 秒，在祭壇旁出現魂火（道具 look "soul"），站著的隊友在旁邊按 F → 滿血救起、4 秒無敵；倒地會帶到下一間房（玩家欄位 `knockedOut`），換區解除並回滿。
- **區段開戰**（room_sections.js）：一般區段第一位走進去就開戰（假設：還在外面的隊友拉到他旁邊，不然會被關在門外）；標了 `everyone` 的（5 間首領房）要全員到齊。傳送祭壇每位英雄各自踩。`nearExit(world, hero)` 看正在處理的那位。
- **測試** `tests/coop_rules.test.mjs`（13 項）：F 的數值、怪物倍率、單人不多抽亂數、人口與刷怪間隔、經驗平分一起升級、回復球、倒地、全員倒地／單人死亡、復活、首領救起（間隔、40%、之後補滿）、遺魂、倒地帶到下一間、區段第一位／全員到齊。
- 機器人實測：兩人從第一間打到首領（全員到齊才開打）、進第二區，兩人同步升到 6 級、各自有金幣與配裝，`unfocusedReads`＝0。
- **四項影響**：單人基準＝不變；多玩家歸屬＝經驗／回復／倒地都按英雄；同步＝新事件 hero.down／hero.revive／soul.appear／soul.use 會經由事件流送到客端（還沒有對應的特效與提示）；存檔＝多人玩家欄位多 `knockedOut`。
- 還沒做的（詛咒、清醒夢、房間修飾器等仍只照顧第一位英雄；仇恨規則；遺魂選房；倒地的畫面與介面）列在 docs/PLAN.md「M4 還沒做的」。
- `npm test`：888 通過、0 失敗。

## 多人 M3-④：WebRTC 傳輸（2026-12-01，分支 mp/framework）
- 使用者同意下載 PeerJS：`src/vendor/peerjs/peerjs.min.js`（1.5.5、MIT、86,948 bytes、sha256 7604d8c3…；來源 npm 套件的 dist，經 unpkg）＋ LICENSE；src/vendor/README.md 有紀錄。只有多人用 WebRTC 時才載入。
- 新檔 `src/net/transport_webrtc.js`（PeerJS 資料通道，可靠有序、JSON；房主＝星狀中心，客端一律把房主叫 "host"；連上前的訊息先排隊；狀態 signaling／waiting／connecting／connected／failed＋中文失敗原因：代號被用了、找不到房間、連不上信令、兩邊無法直連…）、
  `src/net/ice_config.js`（ICE 伺服器清單：目前兩個公開 STUN；**預留 TURN**——之後只改這個函式，向自己的後端要短期憑證）。
- 入口：網址加 `&net=rtc` 用 WebRTC（跨電腦），不加＝同機兩分頁。例：房主 `?mp=host&room=代號&net=rtc`、客端 `?mp=join&room=代號&net=rtc`。房間代號會變成信令伺服器上的 id（`dreambound-<代號>-host`）——只送代號與連線資訊，遊戲資料不經過信令伺服器。
- 實測（預覽面板兩個分頁、`net=rtc`）：約 10 秒內連上，客端第 2 位、265 份狀態 0 次跳號、console 無錯。**同一台電腦的直連不代表跨網路一定連得上**（手機熱點對熱點可能需要 TURN）→ 真實裝置測試 #1 要測。
- 還沒做：斷線處理（心跳、座位保留、重連＝M6）、版本檢查、大廳。
- `npm test` 875 通過（傳輸層本身沒有自動測試：它只是把訊息交給瀏覽器的 WebRTC；房主／客端的邏輯由 net_core 測）。

## 多人 M3-③：瀏覽器整合——同機兩分頁能一起打（2026-12-01，分支 mp/framework）
**怎麼試**（`npm start` 之後，同一個瀏覽器開兩個分頁；正式的大廳在 M6，這是開發用入口）：
- 房主：`http://localhost:5173/?mp=host&room=t1&heroes=hero.verdedge,hero.flinttrail`（可加 `&seed=21`；`&demo=1`＝機器人代打）
- 客端：`http://localhost:5173/?mp=join&room=t1`（可加 `&lag=60&jitter=20`＝故意加延遲與抖動，看預測與平滑）
- 畫面左下角有一行狀態：房主顯示「玩家 n/m、模擬 N/秒」（切到背景時看它有沒有掉下來）；客端顯示連線中／等待房主選路／第幾位玩家。
- 新檔：`src/net/transport_local.js`（BroadcastChannel，同機兩分頁，可加延遲）、`src/net/host_clock.js`（背景 Worker 計時器每 1/60 秒推進模擬＋網頁鎖；只有多人房主用）、
  `src/net/mp_session.js`（給主程式與介面的 session 替身：`hostFacade`＝以房主座位操作真的多人 session；`clientFacade`＝world 是觀看世界、step 是送輸入）、`src/net/mp_boot.js`（依網址參數啟動、狀態列）。
  房主離開房間（選路、結算）會送 `idle`，客端顯示等待。
- **main.js 的改動全部在 `mp` 分支後面**（沒帶 `?mp=` 完全照舊）：session 換成替身、事件改由 `session.takeEvents()` 取、畫面／介面／音效用 `asLocal`（以自己的英雄為焦點）包起來、房主的模擬改由 `hostClock` 推進、客端每幀 `session.update(now)`。
- **實測**（Claude 的預覽面板，兩個分頁，房主機器人＋客端機器人，客端加 60±20ms 延遲）：連上、同一間房、兩位英雄與敵人都畫得出來、HUD 是自己角色的技能；30 秒後房主清房→選路→進第二間，客端跟著換房間（世代 2、1447 份狀態、0 次跳號、2 份完整狀態），客端 console 沒有錯誤；房主在背景分頁 57–60 tick/秒。
- **單人確認（經過主程式自己的迴圈）**：從標題 → 大廳 → 踏入暮穗林，示範機器人連清 5 間房，沒有錯誤，只寫單人存檔（沒有多人存檔）。`npm test` 875 通過。
- **發現的既有問題（不是多人造成的，沒有修）**：瀏覽器內建的畫面重播 `?replay=full_run_seed16` 會在第 26／60 步丟「現在不能選路（phase=room）」——切回開工前的 `main`（e4ec88e）跑同一個網址也一樣。Node 的 replay 測試是過的，
  所以是「瀏覽器裡的結果跟 Node 不同」：要查是畫面／介面有沒有改到模擬狀態，或兩邊數學函式結果不同（多人是房主權威，不受影響；但值得另外開一項查）。
- **目前客端還不能做的事**（M5／M6）：互動提示、編輯面板、選路、暫停選單裡的資料；客端看不到地圖與結算畫面（只顯示等待）；HUD 的詛咒／清醒夢徽章；另外三項規則簡化見 PLAN「M2 留下」。
- 房主的世界 `unfocusedReads` 會慢慢累積 1 之類的小數字（某個畫面／介面路徑沒包到 `asLocal`）→ 待查。
- **還沒做（要使用者同意）**：WebRTC 傳輸要下載 PeerJS 函式庫放進 `src/vendor/`；真實裝置測試 #1 需要把網站放上網（GitHub Pages）。兩件事都先問使用者。

## 多人 M3-②：房主端與客端的核心（無頭，2026-12-01，分支 mp/framework）
- 新檔：`src/net/protocol.js`（訊息格式：hello／in／need → room／snap；常數 SNAP_EVERY=2（30Hz）、INTERP_TICKS=3；`releasePresses`、`mergeCommands`）、
  `src/net/host.js`（`createHost({ session, transport, refs })`：座位、每個座位的輸入佇列（照序號、一個 tick 用一筆並回報 ack；沒新輸入沿用上一筆但放開按鍵；積超過 4 筆就併起來）、進房送完整狀態（世代 epoch＋1）、每 2 tick 送差異＋事件、被要求時重送完整狀態）、
  `src/net/client.js`（`createClient`：套差異、序號跳號就丟掉並要完整一份、事件照畫面時間播放、別人的位置在兩份狀態之間內插（晚 3 tick）、**自己的英雄預測移動**：從房主回報的位置重走還沒確認的輸入，用模擬的 `moveEntity` 與同一份房間碰撞；差很多直接對齊、差一點滑過去；面向跟自己的滑鼠）、
  `src/net/client_view.js`（觀看世界：長得像 world 的物件，房間幾何客端自己建，`world.hero`＝自己的英雄）、`src/net/transport_memory.js`（測試用假網路：延遲、抖動、掉包、保序與否，時間由測試推進）。
  快照多帶每位英雄的 `net: { speed, free }`（現在的移速、能不能自由移動）給預測用。
- 測試 `tests/net_core.test.mjs`（7 項，共用工具 `tests/net_harness.mjs`）：客端的機器人**只看觀看世界**出招。無延遲時鏡像＝房主、實體順序相同、房間幾何相同；延遲 80±30ms 兩人清房、輸入不堆積；
  延遲下只按一個 tick 的 Q 房主確實施放；掉包 10%＋不保序 → 偵測跳號、重新要完整狀態、網路恢復後收斂；換房間世代＋1、換新的觀看世界；同設定同種子結果相同。
- **量到的數字**（兩人、機器人、40 秒）：單程延遲 0／25／50／100／150ms 時，預測位置與房主「當下」位置的平均差 0.03／0.12／0.20／0.39／0.62 格（預測本來就走在房主前面；最大值出現在衝刺這類還沒預測的位移），
  雙向流量合計 27／31／39／53／67 KB/s（延遲越高，每包重複帶的未確認輸入越多）。
- 已知的簡化（列進 PLAN）：非位置欄位（生命、動作）用最新一份、位置與事件晚 3 tick，兩者有一點時間差；狀態與輸入都假設走可靠有序通道（不可靠通道＋基準確認是之後的最佳化）；衝刺／技能位移還沒預測（R6 第 3 層）。

## 多人 M3-①：狀態快照與差量（2026-12-01，分支 mp/framework）
照顧問建議，M3 的順序是「無頭先、瀏覽器最後」：①快照編碼 → ②房主／客端核心＋記憶體傳輸（可設延遲、抖動、掉包）→ ③瀏覽器。這一步是①。
- 新檔 `src/net/snapshot.js`：`captureState`（世界 → 純資料：丟掉函式／亂數／TypedArray；內容定義、它的 params、moves 換成 `{$c|$p|$m: id}` 參照；Infinity 換記號；實體用 id 當 key＋`order` 記繪製順序；
  房間只送會變的：區段狀態、進行中的區段、關著的房門格）、`diffState`（巢狀差異；陣列有變整個換；沒變＝undefined）、`applyDiff`、`reviveState`（客端把參照與記號換回真的物件）。
  用通用做法而不是逐欄位挑：上百種敵人／區域包的自訂欄位不會漏，新增內容不用改這裡。
- 測試 `tests/net_snapshot.test.mjs`（11 項）：8 份凍結腳本（含換配裝、重新整理、首領、特殊首領）＋雙英雄房間，每 2 tick 一份，一路套差異的結果每一份都等於房主的狀態；參照還原成同一個物件；純資料裡沒有函式。
  `tests/sp_trace.mjs` 多匯出 `replayScript(script, onTick)` 給這類測試借用凍結的腳本。
- **量到的數字**（單人腳本、30Hz）：平均 10–30 KB/s、單一差異最大約 5 KB、進房完整一份 5–37 KB、每份編碼 0.05–0.13 毫秒。流量最大的欄位是敵人的 `ai`（內部狀態）與 `action`、座標。夠用，先不做二進位或量化（延後清單）。
- 已知要在客端處理的事（顧問提醒，寫在這裡免得忘）：畫面比較 `until／hitTick` 與 `world.tick／enemyClock` → 客端要帶房主的時鐘；屍體要留到房主清掉為止；繪製順序跟 `world.entities` 的順序（重建英雄會把英雄移到最後）→ 已用 `order` 帶過去。

## 多人 M2：玩家狀態拆分（2026-12-01，分支 mp/framework）— 完成（規則簡化的部分列在 PLAN）
- **做法**：跟 M1 的焦點英雄同一個想法。新檔 `src/run/players.js`：`PLAYER_FIELDS`（每人一份的欄位）、`playerRun(run, i)`（玩家視角：讀寫每人欄位＝那位玩家的、其他＝共用的；單人＝run 自己）、
  `newCoopRun`（每位玩家各用 newRun 算起始狀態，物品 uid 錯開）、`spreadRoomEntry`（每人自己的進房快照）。**單人的 run 與存檔格式完全沒動。**
- **session.js**：`createSession({ coop: true })`。`s.run` 變成屬性（單人＝那一局；多人＝正在處理的玩家的視角）、`forPlayer(i, fn)`、`newCoopRun(opts)`、`step(命令陣列)`、
  `afterStepCoop`（每位玩家自己的 F／G → 共用流程 → 寫回其他人的英雄狀態、金幣夢塵平分）、`syncLoot` 每位玩家一份（`world.lootByPlayer`）、每位玩家自己的 `equipKey`。
  hero.js 多記 `hero.interactRequested／dismantleRequested`（多人看是誰按的）；combat.js `flags.heroDead`＝全員倒下；save.js `createSaveStore(storage, keys)`＋多人存檔 key。
  enemies/index.js：`updateEnemy` 自己設焦點（房間修飾器「夢魘幻影」直接叫它，三人測試抓到的）。
- **測試** `tests/coop_run.test.mjs`（7 項）：玩家視角的讀寫、uid 不重複、多人不碰單人存檔、兩位機器人打 3 間房（嚴格模式）、撿取算在按的人身上、三位玩家、同種子同命令結果一樣。
  實測（機器人）：2 人、3 人各連打 8 間房（含首領前廳），每人有自己的配裝與撿到的東西，`world.unfocusedReads`＝0。
- **四項影響**：單人基準＝不變（sp_baseline 29/29、replay 6/6）；多玩家歸屬＝互動／撿取／配裝提交算在按的人身上；同步＝還沒有；存檔＝單人不變，多人另存（還不能續玩）。
- 還沒照規格的地方（共用流程以第一位玩家的身分跑、經驗只給第一位、倒下、出口、金幣取整…）列在 docs/PLAN.md「M2 留下、M4／M5 要照規格補的」。
- `npm test`：857 通過、0 失敗。
- **下一步：M3 最小連線版本**（傳輸介面＋本機兩分頁 BroadcastChannel、房主權威包裝、狀態差量同步、客端觀看世界與平滑、移動預測）。

## 多人 M1：多英雄（2026-12-01，分支 mp/framework）— 完成
**做法**（跟顧問討論後定的）：模擬裡 `world.hero` 有 288 處、分散在 65 個檔案，其中敵人 AI 檔的每一行只有被基準跑到才算安全，所以**不逐處手改敵人檔**，改成「焦點英雄」：
- 新檔 `src/sim/heroes.js`：`world.heroes`（每位英雄，照座位）＋ `world.hero` 變成唯讀屬性＝「這段程式現在在處理的那位英雄」。規則寫在檔頭與 docs/ARCHITECTURE.md：
  更新英雄＝他自己；更新敵人＝牠的目標（`targetHero`）；計時器／範圍／投射物＝建立它的那一方（記 `focusEnemyId`／`focusHeroId`，執行時還原）；傷害結算＝出手的英雄或受傷的英雄；
  沒有焦點時單人＝唯一那位，多人＝測試丟錯（`world.strictHero`）、正式遊戲回傳第一位並累計 `world.unfocusedReads`。
- **明確改寫的核心**：world.js（`createWorld` 可收 `heroSetups`、`stepWorld` 可收命令陣列、每位英雄各自更新、敵人更新時設焦點、計時器與新實體記焦點、英雄之間不互推）、
  hero.js（`rebuildHero(world, setup, old)` 換掉座位上的物件）、combat.js（結算期間的焦點；擊殺效果算 `creditedHero`：出手的英雄或召喚物的擁有者）、
  projectiles／areas／statuses／mirage_skin（每個實體處理時對準焦點）、enemies/common.js 與 enemies/index.js（`distToHero／angleToHero／inRange`、出生面向、隱身判斷都問 `targetHero`）、
  ultimate_charge.js（召喚物擁有者用 id 查）、cutscene.js（推鏡保護每位英雄）、encounter.js（首領登場掛點以首領為主體呼叫）。
- **房間層級、還只照顧第一位英雄的系統**（11 個檔，`world.hero` → `primaryHero(world)`，檔頭有標記）：清單與要怎麼改寫在 docs/PLAN.md「M4 要改成每位英雄的地方」。
- **敵人選目標**：多人時最近的英雄、1–4 秒重新選敵（自己的亂數流 `world.targetRng`，不動房間亂數）、出招中不換、目標倒下立刻換。單人不記目標、不建亂數。規格其餘的仇恨規則列在 PLAN M4。
- **測試**：新檔 `tests/multi_harness.mjs`（用正常流程走到任一房間再建多英雄 world；機器人用 `withHero` 指定是哪一位）、`tests/multi_hero.test.mjs`（14 項：座位、各自命令、選目標、只打目標、擊殺算誰、受傷反應算誰、計時器焦點、重建英雄、鏡頭保護、重播一致、
  **嚴格模式掃 7 個區域的戰鬥房＋8 個區域首領＋5 個特殊首領＋四人房**——任何地方讀了「沒指定的英雄」就會失敗）。
- **四項影響**：單人基準＝完全不變（sp_baseline 29/29、replay 6/6，每改一組檔案就跑一次）；多玩家歸屬＝命中／擊殺／計時器／受傷反應算對人（上面的測試）；同步＝還沒有；存檔＝沒動。
- 基準補了 2 個情境（共 29）：`edit_midcombat`（戰鬥中換配裝→重建英雄）、`continue_midroom`（房間中途重新整理、清房後重新整理）。
- 瀏覽器（?mute=1）：開新局、進房、頁面內跑 600 tick 戰鬥，畫面正常、console 無錯。預覽分頁的續玩存檔被覆蓋。
- `npm test`：850 通過、0 失敗。
- 注意：音效工作樹（audio/overhaul）也有自己的 docs/AUDIO_REQUESTS.md，之後合併會是「兩邊都新增」的衝突，內容合在一起即可。
- **下一步：M2 玩家狀態拆分**（每位玩家的配裝、生命、金幣；session 的互動與編輯帶 playerId；單人存檔格式不變）。

## 多人 M0-③④：合作規格摘要、區段開戰欄位（2026-12-01，分支 mp/framework）→ M0 完成
- **docs/spec/COOP.md**：合作模式規格摘要（最高約束、身分、人數係數 F 與每個倍率、目標與歸屬、每種互動歸誰、過房提案與阻擋順序、倒地／遺魂／復活、斷線重連存檔、本作與規格不同的地方、68 個驗收場景的家族）。寫多人程式時先看這份，不夠再查規格包。
- **區段「全員到齊才開戰」**：規格 `Section_Monsters.activateCondition`（0 第一位進入、1 全員到齊）。轉換器 tools/import_spec_rooms.mjs 多輸出 `everyone: true`；重新產生後只有 5 間首領房多了這個欄位（room.0045 礦潮穴、0087 霜燧峰、0128 寂鐘原、0155 暮穗林、0183 靛痕庭；其餘位元組不變）。
  熔脊 0026、風桅 0058、樞光庭 0054 的首領區段在規格裡是「第一位進入」。特殊首領房 room.0001、room.0158 在規格也是全員到齊，但它們不在區域佈局檔裡（特殊首領房另外建）→ M4 接區段規則時一起處理。
  目前沒有程式讀這個欄位（單人不受影響）；M4 才用。
- 四項影響：單人基準＝不變（sp_baseline 27/27、replay 6/6）；多玩家歸屬＝無；同步＝無；存檔＝無。`npm test` 834 通過。
- **下一步：M1 多英雄**（`world.heroes[]`、敵人目標、每位玩家的命令）。

## 多人 M0-②：凍結更廣的單人逐 tick 基準（2026-12-01，分支 mp/framework）
目的：之後改 `world.hero` → 多英雄、玩家狀態拆分時，證明單人行為完全沒變（規格 CLAUDE_COOP_HANDOFF「先凍結單人行為基準」）。原本的回放基準只有 2 個案例、比每房摘要。
- **新檔**：`tests/sp_trace.mjs`（recordScenario 機器人錄腳本；traceScript 重播並把每個 tick 的「全部事件（照順序、含所有欄位）、房間裡每個亂數產生器的狀態、每個實體的位置／生命、英雄的生命／護盾／等級／狀態／每個技能的冷卻與充能、world.flags」滾進雜湊，每 300 tick 記一次方便定位）、
  `tests/sp_scenarios.mjs`（27 個情境）、`tests/sp_baseline.test.mjs`（比對；失敗會說「第幾間房、哪 300 個 tick 開始不同」）、`tools/freeze_sp_baseline.mjs`（凍結；已有的不覆蓋）、`tests/baseline/`（腳本 .json.gz＋摘要，共 480K）。
  harness.mjs 的 playFrames 多一個可選的 onTick 參數（其他測試不受影響）。
- **情境**（共約 19 萬 tick）：8 位可選角色各在不同區域、不同難度玩 4–5 間；靈薄獄第 3 層＋3 個惡清醒夢；混沌類清醒夢 6 個；惡性清醒夢；6 個詛咒；星座＋既視感；8 個區域首領（含靛痕庭夢魘、三誓斷界者）與 5 個特殊首領各打 45 秒（機器人無敵）。
  沒放：宿命沼（機器人不會選苦難之種）、教學、編輯面板操作（各有自己的測試）。
- **靈敏度檢查**：把 `angleToHero` 加 1e-12 → 27 個情境有 21 個失敗（其餘 6 個沒用到它）、原本的 replay 測試 6 個裡 3 個失敗；還原後全過。
- **過程中發現（既有行為，沒有改）**：機器人的命令會有「-0」，存成 JSON 變 0，而 `Math.atan2` 對兩者結果不同 → 「錄製當下那一局」跟「照檔案重播」可能差一點點。基準一律以檔案裡的腳本為準（recordScenario 回傳存檔後的樣子）。
  多人時命令經過網路（JSON）也會把 -0 變 0，房主是唯一權威所以沒問題，但寫測試時不要拿「本機直接跑」跟「經過編碼」的兩局互比。
- **規則**：這份基準凍結後不重生。`IGNORED_EVENT_FIELDS`（sp_trace.mjs）目前是空的；之後多人若要在事件加欄位（例如 playerId），只能把「封裝欄位」加進去並在這裡寫原因。
- `npm test`：834 通過、0 失敗（807＋27）。

## 多人 M0-①：刪除「見切」（2026-12-01，分支 mp/framework）
使用者指示：見切不在規格裡就刪掉（查過規格包 behavior/csharp、portable：只有選單慢動作與特效停格，沒有完美迴避）。
- 刪掉：`world.slowmo` 慢動作管線（world.js、roommods_more.js；本來就沒有任何地方會觸發）、`perfectDodge` 事件與 `hero.perfectThisDodge`（dodge_dash.js、heroes_more_b_util.js、heroes_more_b_extra.js）、`stats.perfectDodges`（world、run）、畫面特效與「見切」浮字（event_fx.js、fx_recipes.js）、結算「完美迴避」、locale 的 `fx.perfect`／`ui.results.perfect`／`reward.clean_read.*`、文件裡的說明。
- 留著：`hero.onEvade` 掛點（截刃步用它判定截擊成功）、`world.enemyClock`（打擊停頓時不走，很多敵人計時用它）、icons.js 的眼睛圖示（詛咒、伏擊在用）。
- 沒動：`src/audio/sfx.js` 的 perfectDodge 音效（音效工作的範圍）→ 寫進 docs/AUDIO_REQUESTS.md。
- **破例重生一次回放基準**（使用者同意，R2）。重生前用舊腳本驗證：兩個案例的房間順序、每房 hitTotal／rngState／ticks、結算都相同；關鍵事件只少了 perfectDodge；存檔雜湊因為少了 stats 欄位而不同。回放腳本（tests/cases）沒有變。`npm test` 807 通過、0 失敗。
- 舊存檔：`run.stats.perfectDodges` 多一個沒人讀的欄位，不影響讀檔。

## 多人合作：開工討論（2026-12-01；紀錄與計劃）
- 使用者要求先討論再實作。三輪逐題確認完（共 27 題），使用者 2026-12-01 說「開工」；授權在 `mp/framework` 分支每階段自行提交（不 push）。
- **決策全文**：docs/MULTIPLAYER_HANDOFF.md 第 6 節（6.2 第一輪、6.4 第二輪、6.3 現況調查、6.5 網路查證、6.6 第三輪）。**階段計劃與延後清單**：docs/PLAN.md「多人合作」章節（M0–M7）。
- 重點：GitHub Pages＋WebRTC、房主權威、客端是觀看端＋部分預測（移動／瞄準／起手動畫／閃避）、差量同步、規格 web_decision 全收、見切要刪（規格沒有）、單人結果不可變。
- **下一步（使用者確認共識後）**：開分支 `mp/framework` → M0（刪見切並破例重生一次基準 → 凍結更廣的單人基準 → docs/spec/COOP.md）。
- 開工基準：main e4ec88e，`npm test` 807 通過、0 失敗。

## 第十二輪（2026-12-01，主線）：按住分解、統一捲軸、兩份交接
- **按住 G 分解**：src/input/input.js 只在輸入層計時（按住 0.45 秒才送出原本的 dismantle 指令，中途放開取消；模擬、回放、機器人不變）。按住時：HUD 的 G 鍵外圈金色進度（#hud --hold）、物品上的金色進度圈（interact_marks.js drawHoldRing）、按住音效（音檔槽 dismantle_hold，沒檔用合成上升音）；分解成功：破碎音效（dismantle_break，沒檔用合成碎晶聲）。提示改「按住拆解」。
- **統一捲軸**：style.css 最後一段——全遊戲同一款像素金色捲軸（暗色軌道＋金色帶高光方形滑塊，滑過變亮；Firefox 用 scrollbar-color）；各面板只允許垂直捲動（拿掉跑出來的白色水平捲軸）。
- **聲音層掛點**（讓之後做音效的人不必改 main.js）：audio.handleEvents(events, world) 多傳房間；新增 audio.update({ view, session, world, paused }) 每幀掛點（目前空）。
- **AGENTS.md**（專案根目錄）：給 Codex 等代理的規範——黃金準則、通用規則、音效任務只能改 src/audio／assets/audio／音效測試與文件，需要別處配合寫 docs/AUDIO_REQUESTS.md。
- 兩份交接文件放在系統暫存資料夾：dreambound_handoff_audio_codex.md（音效重做）、dreambound_handoff_multiplayer.md（GitHub Pages＋WebRTC 多人）。

## 第十一輪回饋（2026-12-01，主線）
- **開新局確認框**跑版：一般 .btn 最小寬 260px，兩顆並排撐出對話框 → `.confirm-actions .btn` 改成均分、較小字。
- **拿不到的內容**（使用者：不用真的刪，讓它拿不到、選不到）：`src/content/unavailable.js`——截擊律、伊芮（角色＋專屬 Q/R/被動、普攻、迴避）、刻鋒砂、反芒環、返鋒珠、靜準針、終刻片、驚羽、淨潮盤、裂紋核、遠準釘、懸輝錨、寒漠鱗、鐵償片、紛爭果、金心砂（使用者寫「金心殺」，沒有這個名字，取最接近的金心砂）、純白羽。index.js 標 excludeFromPool＋unavailable、角色候選清單拿掉；大廳／選角／標題示範不出現伊芮；圖鑑照常看得到；舊存檔照常讀。
- **角色專屬記憶不進掉落池**（使用者確認；規格本來如此）：原本本作「假設」讓自己角色的 Q/R 專屬候選能從祭壇、商人掉 → 拿掉（run.js rollSkill、room_props.js rollSkillOf 只抽任何槽可裝的記憶）。本作沒有角色專屬精華（獨特精華只從首領掉）。測試 tests/availability.test.mjs。
- **冰拳架式**：重拳出擊——拳勁衝向落點、冰色衝擊環（大小＝打擊半徑）、白色重擊星芒、碎冰；畫面回饋 heavy（較大震動、波紋、冰色閃光，暴擊更重）。霜爆圓頂太白、拿掉。
- **大廳右欄**（既視感／靈薄獄／清醒夢）內容長時自己捲動（窄畫面時跟著整個大廳捲）。
- **靈薄獄**保留「第 N 層要剛好 N 個惡性清醒夢」（使用者：是）。
- 教學擴充（換記憶／精華、分解、升級之井、拖到地上）：完成，見下一節。

## 教學：配裝課程（2026-12-01，背景代理）
使用者：「教學還要教換記憶／精粹、分解等等機制」。玩家看到的字照遊戲現有用語寫「精華」。
- **流程**（`src/sim/tutorial.js`）：第一區打完 → `lesson1`（記憶課，第一道門關著）→ 開門 → 第二區兩波 → `lesson2`（精華課，兩道門關著）→ 開門 → 裂隙。課程完成由 run 層設 `tu.lessonDone`。
- **課程腳本** 新檔 `src/run/tutorial_lessons.js`（session.afterStep 只在 `run.tutorial` 呼叫）：每步一個提示（locale `tutorial.*`）＋檢查玩家真的做到（讀 run 配裝／手上／地上、session.log 的編輯操作），沒做到不前進：
  記憶課：記憶祭壇（F）→ 撿起進空槽 → 按那一槽施放（提示帶變數 `{slot}`＝實際按鍵）→ 編輯面板拖曳互換 → 槽滿撿起拿在手上 → 按技能鍵／點槽放進去（舊的掉地上）→ G 拆解地上的。
  精華課：精華祭壇 → 撿起（手上）→ 鑲進技能 → 再互換記憶（精華留在槽）→ 撿同種精華合併 → 編輯面板拆解 → 升級之井升級（夢塵不夠升級最便宜的一件時補到「價格＋10」）→ 拖到面板外丟地上（提示裡說明升級投入夢塵拆解退一半）。
  課程物品被拆掉／弄丟會再放一個（不會卡住）。物品：E 槽開局放疾掠（假設：讓槽會滿）、祭壇墨矢、手上凝霜扇、燼脈砂×2、滯環（都是常見、任何槽可裝、不在 unavailable 清單）。
- **小改動**：run.js `useShrine` 支援 `shrine.item`（固定掉落、不抽亂數；一般祭壇沒有這欄＝行為不變）；同一個節點用完的祭壇再出現新的一座時光柱會重新亮（draw_world.js：looping 播完才重生）；
  教學英雄保護改成每 tick 檢查重掛（換配裝 rebuildHero 會換新英雄，以前保護會掉）；HUD 的教學提示改成一直顯示在最上面、互動提示接在下面（以前靠近祭壇／物品時教學提示會消失）。
- **測試**：新檔 `tests/tutorial_lessons.test.mjs`（教學物品拿得到；記憶課、精華課每一步用 session 按鍵／edit 走完，含閒置不前進、弄丟再補、離井太遠不能升級、整個教學不寫存檔）；hunted_rooms 的教學流程測試改成跳過課程（設 lessonDone）。瀏覽器逐步驗過（真的 Ctrl 開面板、拖曳互換、拖到面板外、點升級）。
- `npm test`：800 過、7 失敗（replay 6、assets 1，同一個錯「現在不能選路（phase=room）」＝回放分岔）。原因是同時進行的掉落池改動（rollSkill 不再抽角色專屬 Q/R，上面一節）：在副本把本次的 useShrine 與 afterStep 掛點拿掉一樣失敗；本次的其他改動只在 run.tutorial／world.tutorial 時執行。基準沒有重生（交給那邊決定）。

## 靈薄獄（Limbo，深度 1–6）（2026-12-01，背景代理）
使用者：「實作靈薄獄；ui 入口放在既視感下面，選擇後會取代掉『難度』的選擇」。規格：GameMod_Limbo.cs、Se_LimboBossDecorator.cs、RoomMod_Limbo_Decorator.cs、LimboDepthState.cs、UI_Lobby_Limbo_*／UI_LimboDepthIcon／UI_InGame_(Result_)Difficulty、diffLimbo；摘要 **docs/spec/LIMBO.md**。
- **數值**：官方覆寫的 GameMod_Limbo 是 null → 用 assets 預製值（每層攻速移速 +2%（≤10%）、急速 +40、獵人 ×1.2、強度 +15%、護甲 +45、金幣花費 ×1.25、經驗 ×0.8、護盾 ×0.65、幻膚 +10%、元素持續 ×1.4、首領攻速移速 +20%、首領打人給迷惘 30／90），不是 C# 預設。資料 `src/content/limbo.js`。
- **難度 diffLimbo**：`src/run/difficulty.js DIFFICULTIES.limbo`（＝夢魘，只有首領／小頭目護甲 45）；每張按難度查的表都補了 limbo（LOOP_FACTORS、NODE_MULTIPLIER、幻膚 defaultOn（開）、熔燈獸 COMPANION_LOOP、三誓斷界者 difficultyStardust）。不在大廳的難度清單裡。
- **一局層** `src/run/limbo.js`：newRun opts.limbo（limboRunOptions：難度換 limbo、不帶既視感、只留惡清醒夢、**惡清醒夢數量 ≠ 深度就丟錯誤**＝規格開局條件）；run.limbo＝{ depth }（沒選不寫）；
  金幣花費 ×1.25（商人價格 run.js、指引祭壇 star_effects.js guidanceCost、末日之口／昇華 room_props.js editShrineCost）；獵人擴散（mapgen.js arriveAt 新參數 spreadMultiplier）；房間設定 roomSetup().limbo；結算 result.limboDepth；
  紀錄 recordLimbo → `profile.heroes[id].limboDepth`（只在勝利且更深時更新；mastery.js recordResult 回傳 limbo、歷史紀錄多存 limbo）。session 開局紀錄多 limbo 欄位（有選才有）。
- **房內** `src/sim/limbo.js`（world.limbo，沒選＝null、每個掛點第一行返回）：createEnemy（攻速、移速、急速、強度、護甲、首領裝飾標記 e.limboBoss）、applyRunEffects（護盾 ×0.65）、combat.js（深度 6 迷惘，燃燒除外）、progression.js（經驗）、statuses.js applyElement（元素持續）、initLimbo（幻膚機率）。
- **介面**：大廳小卡 `src/ui/limbo_card.js`（不進入／1–6 按鈕、已通過＝金色、這位角色的最深通過、所選深度的懲罰清單、「需要啟用剛好 N 個惡清醒夢（x/N）」）；選了深度：選角面板的難度欄換成「靈薄獄・第 N 層」（screen_select.js repaintDifficulty）、
  既視感按鈕停用並清掉、清醒夢視窗非惡的變灰不能點、數量不合「出發」停用。徽章列（HUD／地圖／暫停）第一個是靈薄獄（滑過看懲罰）；地圖標題的難度字改成深度；結算畫面顯示深度與紀錄（新紀錄金色）。
- 順手修：HUD 指引祭壇的提示改顯示實際扣的價格（guidanceCost：星座折扣＋靈薄獄；以前顯示原價）。召喚物用「母體 AD」當倍率時不再乘強度比值（母體已含），急速只加 +40。
- **畫面** `src/render/limbo_fx.js`：首領與小頭目腳下暗紅旋轉環＋餘燼（Se_LimboBossDecorator）；首領房以外的房間外圍放暗紅結晶、不畫螢火蟲（RoomMod_Limbo_Decorator，depthOverride 6＝每層同一套）。
- **沒做**（本作沒有的系統）：星塵、成就、外觀商店條件、名牌、多人、任務（Quest_Limbo）、LimboObject 場景開關、分難度勝場統計；解鎖條件（使用者：全部解鎖）。**假設**見 docs/spec/LIMBO.md（幻膚預設開、AD/AP 與急速換算、移速、金幣花費點、裝飾密度）。
- **測試** `tests/limbo.test.mjs`（12 項：數值、難度表、開局規則、價格與獵人、怪物加成每層（含召喚物不重複乘強度）、護盾與經驗、元素與幻膚、深度 6 迷惘（直接打＋實際首領戰的範圍／投射物）、紀錄、介面與續玩、深度 5 機器人兩次一致且比夢魘難）。`npm test` **802 通過、0 失敗**，**沒有重生 goldens**（沒選靈薄獄時重播完全相同）。
- 瀏覽器（?mute=1，自開分頁）看過：大廳選第 3 層 → 難度欄換掉、既視感停用、出發停用＋紅字 → 視窗裡勾 3 個惡夢（善／混沌變灰）→ 出發 → 地圖標題「靈薄獄・第 3 層」＋徽章 → 房內外圍結晶、HUD 徽章、首領紅環 → 倒下結算顯示深度與「還沒有通過」；console 無錯。預覽分頁的續玩存檔被覆蓋。

## 詛咒補齊（22 種）＋清醒夢（15 種）（2026-11-30 深夜，背景代理）
使用者：「先補齊所有缺少的詛咒，再實作完整的 15 種清醒夢」。規格：Se_Curse_*.cs、CurseStatusEffect.cs、Shrine_Hatred.cs、LucidDream_*.cs、Se_FishScales、Se_HarmlessWhispers*、Shrine_MarshOfDestiny_SeedOfTorment；數值＝official_parameter_overrides（Curses/*、LucidDreams/*）＞assets＞C#。
- **詛咒**（資料 `src/content/batches/curses.js`，舊的 CURSES 從 roommods_more.js 搬來、那邊改轉出；房內 `src/sim/curses.js`；詛咒池 `src/run/curse_pool.js`）。新增 14 種（本作命名）：
  痛滯 AmplifiedPain（受傷→攻速 −50%，2/4/8 秒，重設計時）、心錨 AnchorOfMind（1.25 秒後落錨，SmoothDamp 1.4 跟隨；>5.7 格→純傷害＝目前生命 12/18/24%（無視無敵）＋緩速）、
  無知之福 BlissOfIgnorance（HUD 生命顯示「? / ?」）、暗慾 DarkUrge（多人限定，單人權重 0）、誘夢病 DreamAfflictionInductive（戰鬥中每 4–7/3–6/2–4 秒在預測位置光擊：半徑 3、1.25 秒、最大生命 15/25/35% 光傷害）、
  僵夢病 DreamAfflictionParalytic（只有極；無法迴避）、帶電 Electrified（受傷暈 0.5/1/1.5，冷卻 1.75）、永劫 EternalLoop（永久迷惘 90 層）、淡憶 FaintMemory（每 8 秒封一個 Q/W/E/R 3/5/7 秒，不連續同一個；封住的槽也不能編輯）、
  間歇爆裂 IntermittentExplosion（多人限定）、失我 LossOfIdentity（只有極；建英雄時不裝被動，解除後裝回；run 配裝不動）、靜夜 SilentNight（用了 Q/W/E/R → 全部封 1/2/3 秒）、
  軟膚 SoftSkin（重／極；敵方傷害無視護甲與護盾；只在護甲 >20 或帶護盾類記憶／精華時抽得到）、夢遊 Somnambulism（戰鬥中每 8/5.5/3×Random(0.7,1.3) 秒自動朝隨機點施放一個能用的 Q/W/E/R／迴避）。
  - 詛咒池（`pickCurse`）：照規格 availableStrengths（1/2/4 旗標）、chanceWeight（暗慾 2、軟膚 1.5、永劫與僵夢病 0.5）、IsViable；**假設**：身上已有的不再抽（舊做法保留；規格允許重複）。來源：憎恨祭壇（不變，只換抽法）、宿命沼（新）；惶惶照舊由引路針給。
  - 解除：走過的房間數只算**第一次**去的房間（規格 !isRevisit；以前回訪也算）；擊殺數在首領房多算 9（規格首領＝10 次）。新類型 `travelZone`（進下一區解除）、`transient`（下一個房間就消失）。
  - 封鎖：`world.slotLocks[槽]`（hero.js tryUse／揮刀接技能／迴避取消都檢查；session.edit 用 `editLocked`）。HUD 封住的槽變暗。永劫的迷惘 HUD 顯示「∞」。
  - 計時狀態在 `world.curseState`、亂數 `world.curseRng`（房間種子衍生，沒有詛咒時不建）。
  - 解除來源補上**淨域**（記憶 skill.mass_cleanse，規格 Ai_E_MassCleanse 會銷毀所有 CurseStatusEffect）：施放時英雄在範圍內 → `world.flags.cleanseCurses` → run_events.js 清空 run.curses 並提示。規格 Primus_Ending／北辰首領戰也會清詛咒，但都在結局或專屬流程（本作結局後就結算），沒做。
  - 假設：淡憶的第一次封鎖在進房時就發生（規格的協程從詛咒建立起每 8 秒，跨房不中斷；本作每個房間重新計時）。
  - 假設：夢遊一律瞄準射程內隨機點（本作技能讀英雄瞄準點，不分規格的錐形／點／目標施放）；心錨的「100% 衰減緩速」以平均 50%、2.5 秒近似；誘夢病傷害型別用魔法（規格 Default）。
- **清醒夢**（資料 `src/content/batches/lucid_dreams.js`；房內 `src/sim/lucid_dreams.js`＝world.lucidFx；一局層 `src/run/lucid_run.js`＝run.lucidDreams／run.lucidState）。名稱全部本作命名：
  善：淡星湯 BlandStarSoup（怪物傷害不帶元素，在逆印之後）、一路順風 BonVoyage（hunter.disabled：獵人不出現）、虛命繩 FalseLifeline（第一次清房 0.4 秒後回復已損失生命 25%；多人倒地部分沒做）、溫甲犰狳 KindArmadillo（幻膚一律換堅殼，護盾不變、生命上限不降）。
  惡：魚鱗 FishScales（被怪物打傷→最大生命 −傷害×0.3（首領／小頭目 0.4；近戰 ×0.7）；護盾總量 ≤ 最大生命；指引祭壇恢復 20%（祝福 60%）×(累積＋最大生命)；進下一區歸零；跨房存 run.lucidState.fishScales、run.js heroMaxHp 同步扣）、
  深創 GrievousWounds（治療／護盾 ×0.5）、狂命 MadLife（所有 predictionStrength＝0.8+0.2×亂數；獵人增益的 AI 覆寫優先）、宿命沼 MarshOfDestiny（見下）、繁殖過盛 Overpopulation（每波人口與同時在場上限 ×1.5）、
  慎水母 PrudentJellyfish（覆寫 0.5/0.5/0.5：急速與等級冷卻縮減下限 50%（Lerp 夾住）、cutCooldown 的量 ×0.5，比例減冷卻與終極充能不受影響；敵人的急速倍率也有下限）。
  混沌：擁抱凡軀 EmbraceMortality（**確認規格**：任何實體打「別的」實體 ApplyAmplification(1)＝傷害 ×2，英雄怪物都一樣；打自己與沒有來源的環境傷害不變）、
  無害低語 HarmlessWhispers（出生完、會動的首領／小頭目：拿掉不可阻擋、生命 +15%、AD/AP +10%、韌性 50（控場時間 ÷1.5、緩速強度 ×0.5，statuses.js）；每 0.75 秒被控場 +1 怒氣，>6 → 生命 >35% 時 1.35 秒後扣 14% 生命換等量堅殼護盾）、
  閃夢瓶 SparklingDreamFlask（回復球改給 特殊夢塵×Random(0.9,1.1)×0.4、指引祭壇改給 ×1.2 的夢塵，不回血）、
  至暗衝動 TheDarkestUrge（怪物的範圍攻擊／投射物也打其他怪物（world.js victimsOf）；非首領怪物擊殺怪物→繼承對方加成＋135% 基礎生命、AD/AP +25%、攻速／移速 +10%、急速 +15、回滿）、
  狂野 WILD（非首領／小頭目的怪物都帶獵人增益＋獵人屬性（依獵殺等級），照樣掉金幣經驗；新地圖 skippedTurns 歸零、獵人立刻起步；每區獵殺等級本來就歸零）。
  - **宿命沼的苦難之種**：每區「第一個走進的房間」（**假設**：規格放在起點房，本作開局在地圖上沒有起點房；樞光庭不放）放 3 顆選項珠（source "marsh"，戰鬥房清房後才能選；選前出口鎖住 `flags.exitLocked`）。
    選項照 PopulateChoices：強或極強／中／弱，隨機一個本區限定（×2）；懲罰權重（護甲、生命 0.55，其他 1；幻膚滿了不出幻膚類；已開每房詛咒不再出）、
    護甲／生命懲罰＝(clamp(5÷擊殺時間, 1.4, 21)−1)×100×[0.25,0.5,1,1.25]（護甲 ×0.8，取 5 的倍數；擊殺時間＝最近 200 隻非首領非弱小怪的存活秒數，去頭尾 20% 平均×0.5＋中位數×0.5，存 run.lucidState.marsh.kills）；
    攻速／移速 +10/15/25/30%、幻膚 +5/10/15/20%（任意＝加到房間幻膚機率，只在幻膚開著時有用；指定幻膚＝出生後另外擲，本區表先、永久表後）、本區每房隨機詛咒、本區詛咒（強＝重、極強＝極，進下一區解除）。
    獎勵：混沌祭壇／記憶／精華（稀有度依強度）、金幣與夢塵（特殊金幣量 ×[0.3,0.75,1,1.2]±10%，夢塵也用金幣量＝規格原樣）、白金幣 1–4。
    **沒做**：首領的小頭目特技懲罰（本作沒有規格的 MiniBossEffect 系統，權重 0）；Evil 清醒夢的首領星塵 +3（本作沒有星塵）。幻膚關著時「幻膚機率 +N%」選項權重 0（假設，避免無效選項）。
  - 掛點全部「沒選就返回、不碰亂數」：world.js（initLucid、tickCurses、tickLucid、victimsOf）、combat.js（增傷、無元素、軟膚、護盾上限、擊殺）、enemies/common.js（生成、cdTicks 下限）、
    skill_common.js（冷卻下限、減冷卻）、statuses.js（韌性、cripple）、hero.js（封鎖、cripple 攻速）、progression.js（回復球）、mirage_skin.js（溫甲犰狳、customAmount）、5 個 predictionStrength、encounter.js populationCap、
    run.js（newRun opts.lucidDreams、heroSetupOf、heroMaxHp、enterNode、roomSetup、advanceZone）、session.js（新局紀錄、syncPersist 寫回、指引祭壇、編輯鎖）、room_props.js（pickChoice marsh、addCurse）。
  - 其他區域的相容性（腳本檢查，沒放進測試）：至暗衝動＋全部 60 多種敵人各跑 25 秒（旁邊站兩隻怪）沒有例外、怪物確實互傷；無害低語＋14 隻首領每 0.75 秒暈一次跑 15 秒後打死，結束情形（倒下／轉階段沒死）與沒選時相同；失我＋夢遊＋淡憶＋靜夜下 9 位角色都能清房。
    狂野＋伏擊：伏擊召來的獵手生成時已帶狂野的獵人增益，不再加第二次（假設；規格會不會重複不確定）。至暗衝動下怪物殺怪物不觸發英雄的擊殺效果。
- **介面**：大廳右欄「清醒夢」小卡（既視感下面，中間留了 `TODO(靈薄獄 Limbo)` 位置）＋勾選視窗（`src/ui/lucid_window.js`：善／惡／混沌三組、點一下切換、全部取消、右邊說明）；開局把 `lucidDreams` 交給 newRun（沒選不帶欄位）。
  徽章 `src/ui/run_badges.js`：HUD 左上（取代以前接在波次文字後面的詛咒字串）、地圖標題列、暫停選單；滑過看名稱、類型、說明、解除條件。苦難之種的選項珠提示「懲罰 → 獎勵」（清房前也看得到）。心錨的錨與錨鍊、curse.*／lucid.* 特效在 `src/render/curse_fx.js`（配方 fx_recipes.js EVENT_FX）。
  瀏覽器（?mute=1，自開分頁）看過：大廳勾 3 個 → 地圖標題列 3 個圖示 → 房內徽章、淡憶封住的槽、無知之福「? / ?」、苦難之種 3 顆珠與提示、暫停選單徽章；console 無錯。預覽分頁的續玩存檔被覆蓋。
- **測試**：新增 `tests/curses.test.mjs`（17 項：淨域解除、22 種對照規格池與覆寫值、詛咒池強度／權重／可行性、每個新詛咒的效果、第一批照舊、回訪不算房間數）、`tests/lucid_dreams.test.mjs`（22 項：資料與類型、開局欄位與存讀檔、15 種各自的效果、宿命沼流程與數值公式、宿命沼的詛咒懲罰與 session 獎勵（混沌／記憶）、幻膚關著時的指定幻膚、全部勾選機器人跑兩次完全一致）。
  `npm test`：783 通過、7 失敗＝replay 6 項＋assets 重播 1 項，**開工前就失敗**（基準過期，另一工作階段的 S18／獵人改動）；**沒有重生 goldens**。沒選清醒夢時：3 個種子（16／7／33）機器人跑 8 房的摘要雜湊改前改後完全相同。
  會讓舊重播不同的只有：憎恨祭壇抽詛咒（新池、強度與可行性）、詛咒走過房間數不算回訪、首領房擊殺數 +9——這些只在重播裡有詛咒時才有差。

## 第十輪回饋（2026-11-30 深夜，主線）
- **S18 人口曲線（使用者：規格從 50% 開始，我們從 70%）**：`src/run/encounters.js turnPopulation`＝Clamp(0.7+0.08×(本區第幾次房間旅行−1), 0, 1)，乘在每波預算上（run.js roomSetup 傳 turnIndex＝本區旅行次數）；同時在場人口上限 `src/sim/encounter.js populationCap`＝全域 4.5（原版房間的區段 3.75）×Clamp(1+0.03×區域索引, 1, 1.15)×難度 maxPopulation，嚴格小於才生成下一隻（小頭目不受限）。flow「首領勝利」改用簡單難度（驗證流程，不是勝率；S18 改了房間內容後種子 16 的機器人在普通難度會輸）。
- **結算畫面**：多一個「回主畫面」按鈕（再入夢境＝大廳）。
- **標題閒置**：`src/ui/title_idle.js`——10 秒沒操作，介面化灰（灰燼粒子從標題與按鈕飄起、元素褪灰淡出），底下脈動「按任意鍵開始」；按任何鍵／點滑鼠介面浮回（這一下不觸發按鈕；滑鼠移動只延後計時）。
- **高難度首領多出來的招式**：不是本作自創——全部是規格的首領第二招式池（abilityPools[1]／BOSS_POOL_RULES，高難變體區域；困難每週目 1 區、夢魘 2 區），各首領檔案都有出處註解。不改。
- **讀取畫面**（使用者：開遊戲先把該載入、該下載的弄好，要有進度條、風格符合遊戲）：畫面寫在 index.html（#loading，程式下載中就看得到；暗色暖光底、金色徽線、夢縛標題、金色進度條＋火花、飄起的像素餘燼、輪播小提示），`src/ui/loading_screen.js runLoading` 依權重合計：①所有 pixelfx 模組（renderer.preloadAllFx＝配方表＋素材清單＋直接用名稱的特效）②音檔（`src/audio/prefetch.js`：sounds.json／music.json 列到的檔案先下載成位元組，sfx.js／music.js 改用 cachedFetch，第一次點擊後直接解碼）③字型 ④先畫幾幀標題示範戰鬥暖快取；完成後淡出、主迴圈才開始。
- 背景代理：詛咒補齊＋15 種清醒夢（進行中）；之後是靈薄獄（Limbo）。

## 審查 B1／O1、S8、S9、S10、M5、M6（首領前廳＋教學房）（2026-11-30 深夜，背景代理）
- **S8 小頭目抵達擲骰**：`src/run/mapgen.js arriveAt` 改呼叫原樣移植的 `applyArrivalMiniboss`（room_assignment.js）：有主要修飾器（含 Hunted）的房只累計不擲；被佔領的房照規格累計（以前跳過不計）。
- **S9／S10 獵人**：地圖存規格原始座標 `map.points`（舊存檔沒有就退回正規化座標），傳給 advanceHunter；抵達順序照 ZoneManager 1340–1450：抽房 → 小頭目 → 獵人推進（currentIndex 仍是出發節點）→ 更新修飾器 → currentIndex＝目的地 → 已佔領就獵殺等級 +1。
- **M5 被獵人佔領的房間**（規格 HUNTER_PROGRESSION.md、RoomMod_Hunted、Se_HunterBuff、RoomMonsters.WelcomingSpawnRoutine、RoomMod_MerchantBackpack；數值＝assets＋官方覆寫，`src/content/hunted.js`）：
  - 修飾器（`updateModifiersByHunterStatus`，逐字照規格）：佔領（含非目的地的 AboutToBeTaken）→ 從末端拿掉一個主要修飾器（含抵達加的小頭目）、加 `roommod.hunted`；商人 → 加 `merchant_backpack`、`no_merchant`；狀態回到 None／AboutToBeTaken 拿掉 Hunted。三個新修飾器紀錄（chance −1／0，不會隨機放）。
  - 房內（`src/run/hunted_room.js`、`src/sim/hunted.js`）：波次人口 ×Clamp(1+0.075x,1,2)；每隻波次怪 Clamp01(0.2+0.125x) 機率帶獵人增益（移速 +10%、攻速 +15%、急速 +40；生命 +(0.2+0.035x)、攻擊／能力強度 +(0.2+0.06x)、體型 ×Clamp(1+0.065x,1,1.35)、Clamp(0.1(x−1),0,0.6) 機率 AI 預判覆寫；不掉金幣經驗＝PickupManager.HandleDeathDrop）；幻象機率沿用 mirage_skins.js。
  - 迎接波：已佔領節點每次進房（含回訪）延遲 0.5–1 秒（第一次再 +1.25），一般刷怪規則、人口 × 面積曲線（welcomingSpawnPopMultiplierByArea，面積＝可走格面積）× Hunted 倍率；迎接中出口鎖住（`flags.exitLocked`），迎接怪不擋區段清除。回訪清過的房間只有迎接波（取代以前「整房重刷＋10%×等級」）。
  - 商人撤離：不開店、商人不見，原地留下背包（清房後 F：40% 記憶、否則精華）。伏擊的獵手改用同一份 applyHunterBuff（多了體型、預判、急速、不掉錢；移速改乘法）。
  - 畫面：`src/render/hunter_fx.js` 紅色外框＋腳下紅環＋頭上紅三角，體型 `renderScale`；迎接開始／結束橫幅；地圖說明 `ui.map.huntedDesc` 改寫成真實行為；地圖修飾器清單不重複列 Hunted。
  - **假設／沒做**：規格的波次獵人照字面拿不到生命／攻擊／體型加成（onAfterSpawn 早於擲 HunterBuff，規格標「待驗收」），本作照指示給（`HUNTED.statBonusOnWaveHunters`，改 false＝字面）；AI 預判覆寫只對有用 `predictionStrength` 的 AI 有效（森林五種沒有預判）；獵人砲擊（Artillery）與暗影步（ShadowWalk）規格標待契約化，沒做；回訪的迎接怪沒有幻膚。
- **B1／O1 道具擺位**：新檔 `src/sim/prop_spots.js`：原版房間從戰鬥區段（離牆 ≥3 格）的可走格挑，離出口與入口 ≥4.5、祭壇 ≥3.5、彼此 ≥2.5；40 次都不合格取最不違規的。用在修飾器道具（run.js placeRoomProps 的 spot）、礦石（room_stones.js，出口距離從 3.5 提到 4.5）、伏擊召喚陣（末區段候選點）與夢魘之石（末區段、出口附近但 ≥4.5）。舊矩形房照舊比例。
  **出口 F 優先**（session.js nearbyTarget）：站在出口 1.8 格內、離出口比離道具／商人／裂隙近 → F＝離開，HUD 顯示「離開」。假設：地上物品與還沒用的獎勵祭壇照舊優先（原版首領房的首領之魂、掉落物與出口都在場地中心，誤按會直接離開這一區）；G 拆解不看出口。
- **M6 首領前廳與教學房**（docs/ROOM_LAYOUTS.md「首領前廳與教學房」）：轉換器 `--extra` 只寫新的 `room_layouts/extra.js`（7 間前廳＋教學房；各區域檔逐位元組不變）。
  - 前廳流程 `src/run/boss_antechamber.js`：進首領節點 → 前廳（沒怪、出口開著）→ 走進觸發圈 → 記 `roomEntry.anteDone`、存檔 → 首領房；續玩直接首領房。測試控制台 `boss` 直接進首領房（略過前廳）。
  - **教學入口：`session.startTutorial({ heroId?, seed? })`**（預設燧痕＝規格 Lacerta）：建教學專用 run（`run.tutorial`，存檔包一層永不寫入、不動原本的續玩存檔）、房間 room.spec_0147；腳本 `src/sim/tutorial.js`：甦醒（F，雕像回滿）→ 第一區關門刷 2 苔囊 → 第二區關兩道門刷磐鉗＋2 苔囊 → 再 2 磐鉗 → 開門 → 走進裂隙區段開裂隙 → F 離開＝`view "title"`、`tutorialDone true`。英雄保護（半血以下減傷、致命鎖 1）。提示文字 locale `tutorial.*`，HUD 在沒有其他提示時顯示 `world.tutorial.prompt`。假設：甦醒時沒有鎖移動、補血一次補滿；第二、三段教學（技能與精華、獵人）沒做。
- **測試**：新檔 `tests/hunted_rooms.test.mjs`（10 項：S9／S10 逐步對照規格順序＋原始座標、S8、修飾器替換、迎接波與出口鎖、獵人增益數值、商人背包、134 間戰鬥房道具距離、出口 F 優先、前廳（機器人走得到、續玩）、教學整段）；boss_heal 的整局測試改成先走過前廳。
  **goldens 已重生**：原因＝前廳（每個首領節點多一個 world）、獵人順序與座標（S9／S10 改變佔領的節點）、Hunted 改成拿掉一個主要修飾器＋迎接波、道具擺位與礦石位置。重生後 `npm test` 748 通過、0 失敗。

## 終極技充能、迎刃殘留特效、B3 施放完成順序、S11 雙衡劍半圓（2026-11-30 深夜，背景代理）
- **終極技充能**（使用者：「把終極技充能的機制做進去，並且所有終極技充能所需的降到一半」；**改掉了以前「終極技能維持時間冷卻」的決定**）。
  規格（`behavior/csharp/SkillTrigger.cs`）：終極技（SkillType.Ultimate）主配置 `ShouldTickCooldown` 回 false＝不隨時間冷卻；`ChargeUltimate(x)` 扣未縮放冷卻 x 單位
  （x ÷ sbCooldownMultiplier ÷ 能力急速倍率；`*100/cd` 與 `*cd/100` 互相抵消）；需求＝`configs[0].cooldownTime`；四個來源 `EntityEventOnAttackHit`（只有普攻 DoBasicAttackHit，0.2125×強度）、
  `ActorEventOnDealDamage`（對怪物 0.2125／元素狀態 0.0425 ＋傷害÷最大生命×類型係數）、`ActorEventOnKill`（次級／一般／小頭目／首領 0.1275／0.6375／12.75／42.5）、
  `EntityEventOnTakeDamage`（0.2125／0.0425 ＋25.5×傷害÷不含加成最大生命）；常數已含 Ult_GlobalChargeMultiplier 0.85。等級急速 0（GameManager.GetGainedSkillHastePerSkillLevel）；
  鎖冷卻（實例存續）時不充能；減冷卻 `ApplyCooldownReduction` 對終極技 ÷(100/需求)＝「減 N 秒」充 N%，`ByRatio`＝需求×比例。星座 Se_Star_D_UltimateChargeSpeed＝所有終極技 SkillBonus 1/(1+v)。
  - 新檔 `src/sim/ultimate_charge.js`；`skill.ultimate`（hero.js makeSkill；星座 `skillType` 可改：日常意志、常備架式→一般；拳意終章→終極）；`startCooldown`／`cutCooldown*`／`tickCharges` 對終極技改走充能；
    三個 `lockCooldown`、迴響圈、蛇紋祝禱的「+= 存續時間」改成 `ultLockUntil`（不充能）；外部把冷卻設成現在（nocd、預覽、星座重置）＝充滿；反過來已充滿卻被寫回「充能中」（首領鎖槽解鎖還原舊值）＝維持可施放。混沌精華（elDiscord）的暫代記憶不沿用原記憶的終極旗標。`monsterType` 從 progression.js 共用。combat.js 在每段傷害與擊殺呼叫充能。
  - **需求減半（使用者調整，資料標註）**：凜決 35、斷潮架式 50、歸炬 75、均衡裁光／彼方領域／湮滅戰吼／裁罪斷台／迴響圈 50、蛇紋祝禱 40、護爐境 60、崩星幕 40；已刪的劫火隕星、萬年封凍也改 50；拳意終章 100→50。
  - 跨房保存：`skill.state.ultLeft` 加進 `params.persistKeys`（session.syncPersist 原有機制寫 run.itemState，依 uid）；新局／新撿到的終極技是充滿的（規格 startCharges −1）。
  - 介面：HUD 終極技由下往上填金色＋已充百分比（style.css `.ult-charging`）；說明卡「戰鬥充能 N」、說明文字自動加一行「不隨時間冷卻，靠戰鬥充能…」（describe.js `isUltimateDef`、locale `ui.ultCharge`／`ui.ultChargeDesc`），各終極技說明拿掉「冷卻 N 秒」；
    天穹之星說明改「所有終極技能的充能速度」（以前只加 R 槽急速）。開隙鏡、回光槽對終極技改用需求×比例。解縛翼、雨芭的終極判斷改看 `skill.ultimate`。
  - 假設：本作普攻強度一律 1；召喚物（ownerId）的傷害／擊殺算英雄的；只有燃燒跳傷算「元素狀態」。沒做：戰意不止（Husk）的「每次命中終極充能 0.5%」仍是舊的固定延長。
- **迎刃原地殘留**：施放時 event_fx 另外在施放位置播 `cast.riposte`（impacts/shield-block，不跟隨）→ 刪掉（配方一起刪）；只留跟著英雄的 guard-arc。格擋閃光 `block` 改成跟著格擋者（迎刃事件多帶 `entityId`；敵人也會發 block：寒峰敵人帶 entityId＝跟著敵人，寂鐘原首領沒帶＝照事件位置）、反擊 `parry`（只有迎刃發）跟著英雄。瀏覽器看過：施放後移動 4 格，原地沒有東西；格擋反擊的閃光跟著英雄。
- **B3（施放完成在傷害之前）**：規格 `AbilityTrigger.OnCastComplete` → `OnCastCompleteBeforePrepare` 在建立實例的當下（channel 結束），迴響鉚（Gem_C_Responsibility）就是在那時開始收這個實例的傷害。
  用新測試逐一施放所有主動記憶，找出 **23 個「先命中才 castComplete」**：躍刺、斷風進、裂冰踏、雙衡劍、震壁拳、疾掠、燼口砲、交鋒（衝刺與旋轉）、裂顎撕咬、引燃烈性、電光步舞、換影、靜電逸散、裂界巨震、燼閃、裁罪斷台、灼步突進、沉默割喉、冥衝、蝕心重擊、寒潮俯衝、暖裂、封爐律。
  全部改成在實例建立時（channel 0 → use()；有 channel → 讀條結束那一刻；灼步突進 schedule 在 channel 0.125 秒）呼叫，傷害照舊。順序改變的副作用：這些記憶的「施放後」精華效果（增益、元素轉換…）現在會套到這一次的傷害（＝規格）。
- **S11 雙衡劍**：arcDeg 120 → 180（規格 11 點輪廓＝半徑 5 的半圓，原點在施放者）。特效從側視的 double-slash 改成新自製模組 `custom/arc-sweep`（俯視扇形掃斬，半徑與角度照判定、物理暖白／魔法冷青）；模擬在 strike 事件帶 `halfArc`。瀏覽器看過半圓蓋住判定範圍。
- **測試**：新增 `tests/ultimate_charge.test.mjs`（8 項：資料減半、11 個終極技 200 秒不回、來源數值、急速與天穹之星、鎖住不充能、N 秒＝N%、跨房、星座改類型、說明）、`tests/cast_complete_order.test.mjs`（所有主動記憶命中不早於施放完成；23 個修過的記憶鑲迴響鉚都會追擊；把舊 common_skills.js 換回去會抓到 4 個）；
  ultimate_charge 另有實際流程（戰鬥中換槽、清房走出去、存檔續玩都保留 ultLeft）、首領鎖槽不卡住、拳意終章放完進充能／日常意志是 14 秒時間冷卻；required_a 加 S11（側面 75° 打得到、後方 125° 打不到、特效事件帶 halfArc）；required_c／d／f 的終極冷卻斷言改成充能。
  **goldens 已重生**：原因＝終極技不再隨時間回復（機器人放完 R 之後要靠戰鬥充能）、需求減半、23 個記憶的施放完成提早（迴響鉚等觸發時機）、雙衡劍範圍變大、跨房存 ultLeft（存檔雜湊）。重生前只剩回放類失敗；只關掉充能（保留減半資料）時回放仍不同，所以改動確實來自本次。其他工作階段同時在改檔，沒有完全隔離驗證。`npm test` 750 通過、0 失敗（含其他工作階段的新測試）。
- 其他行為差異：天穹之星不再加快非終極的 R 槽記憶（例：迎刃）；`cutCooldownRatio`（剩餘×比例）對終極技是「剩餘充能×比例」（挨揍有理＋拳意終章時；規格 ByRatio 是需求×比例，沒改）；靜電逸散、冥衝的施放完成在按下時、開始冷卻仍在放出時。
- 預覽分頁（localhost:5174）開了一局新遊戲測 HUD，該分頁的續玩存檔被覆蓋。

## 規格經濟與難度（GAME_AUDIT S2 S3 S5 S6 S7 S15 S17 B4 B5 B6 B7 M3；2026-11-30 深夜，背景代理）
- **S2**：拆解夢塵倍率補角色專屬 1.25、被動 2、獨特 2；物品價值補角色專屬 160、獨特 225（精華 120／200），照規格 GSS-Default 對常見的比例（S1 的完整價值公式不在這次）。稀有度用 `room_props.js rarityOf`（改成 export；資料沒寫稀有度、slot≠any＝character）。
- **S3**：首領之魂 金幣 `randomRound(Range(20+20z, 30+20z))`、夢塵 `randomRound(Range(30+15z, 40+15z))`（Shrine_BossSoul.Explode；DropGold 給原數，不乘經濟倍率）；專屬掉落：記憶 `rollSkillLevel`、精華 `rollGemQuality`（loot_scaling.js，規格 SelectSkillAndLevel／SelectGemQuality），資料的 `bossDrop.quality: 100`（假設）不再使用。`randomRound` 移到 `src/sim/rng.js` 共用（progression.js 改用它；room_props.js 還有一份私有的，沒動）。
- **S5**：擊殺金幣 ×(1+0.15×區域索引)（GetAdjustedGoldAmount_Income → globalGoldEconomyMultiplierByZoneIndex）。
- **S6**：`difficulty.js` 補 healRaw（夢魘 0.55）、abilityHaste（−10／0／10／25）、miniBossArmor／bossArmor（夢魘 25）、maxPopulation（1／1／1.1／1.2）、score（1／1.5／2／4）。接線：
  - 治療：`heroSetupOf.healRaw` → `createHero` 乘進 `hero.healAmp`（規格 takenHealProcessor ApplyRawMultiplier）。首領戰後回滿（boss_heal.js，本作假設）不經 heal，不受影響。
  - 急速：`cooldownMultByHaste`＝Lerp(0, 1, 1/(1+h/100))，**Mathf.Lerp 夾 t，所以簡單的 −10 等於沒效果**（冷卻不會變長）；普通 1、困難 1/1.1、夢魘 0.8。`createEnemy` 存 `e.cooldownMult`，`setCooldown` 與新的 `cdTicks(e, 秒)` 乘上它；區域包自己的充能系統也改用 cdTicks（霜燧首領、礦潮首領、寂鐘原敵人、風桅 kit、熔脊 common、特殊首領 kit、Erebos 兩處＝與首領自己的急速相乘，近似）。最短間隔（minDelay）、SetCooldownTime、取消時的冷卻沒乘。
  - 護甲：`createEnemy` 首領＝bossArmor、小頭目＝miniBossArmor（規格 heroicBossArmor／miniBossArmor，依怪物類型）。
  - 沒接到的：用固定 `scale: { hp: 1, … }` 生成的召喚物（裂冠的增援、一般怪的召喚、Erebos／Obliviax 的幻影）沒有難度急速（規格它們也是 Monster，會吃難度）。
  - 人口：規格 maxPopulationMultiplier 只乘「場上人口上限」（GameManager.maxSpawnedPopulation＝4.5×…×難度倍率、At_Summon），不是刷怪預算。本作接到唯一有人口上限的地方：光元素首領召喚冷卻（zone_special_light_moves.js summonCooldownMult）。**全域人口閘門本作沒有**（S18 的一部分：還要回合曲線、區段上限 3.75、每條 MonsterSpawnRule 的 onOverPopulation Stall／Ignore、stallCancelTimeout 90），所以難度人口倍率在一般戰鬥房目前沒有作用，等 S18 一起做。
  - 分數：規格程式沒有讀 scoreMultiplier 的地方（沒有分數系統）；本作記在 `run.result.scoreMultiplier`，沒顯示。
- **S7**：選角難度四種（`screen_select.js` DIFFICULTY_ORDER），locale `ui.difficulty.nightmare`。規格夢魘數值（diffNightmare）**齊全**；規格包**沒有**的只有夢魘解鎖條件（使用者：預設全解鎖，不用）。規格有但本作沒用的（每個難度都一樣沒用）：predictionStrengthCurve（敵人預判，本作一條固定曲線）、positionSample*、bossKillBonusStardust（沒有星塵）、enableBleedOuts／lostSoulDistance（多人）。
- **B6**：難度說明改成照實際數值，由 `DIFFICULTIES` 填入（生命／傷害 %、每輪強化首領區數 hardBossZones：困難 1、夢魘 2；夢魘護甲 +25、受到治療 −45%）。
- **B7**：說明模板新佔位 `{zp.參數}`＝怪物生命參數 × 區域／難度生命倍率（describe.js；content_rules 認得）。伏擊說明改用它：地圖節點卡傳 `zoneHp`＝`difficultyScale(難度, 區域索引, 區域).hp`（與 mod_ambush 同一個倍率、同樣 Math.round）；圖鑑沒有區域 → 「1500（隨區域成長）」。房內沒有顯示修飾器說明的地方。
- **B4**：`run.roomsClearedBefore` 在 advanceZone 累計前幾區的 `cleared.length−1`，結算 roomsCleared 跨區（含週目）；`clearedCount`（刷怪池解鎖）照舊每區。
- **B5**：熟練度保底拿掉小頭目擊殺×1.5（使用者：不用記錄小頭目擊殺）；其他照規格。偏離寫在 mastery.js 檔頭。
- **S15**：全倒後 4 秒才結算（session.js DEFEAT_DELAY；規格 RUN_PROGRESSION「失敗與結局」）。
- **S17（只做「途中存檔要求已清房」；冷卻、充能不還原）**：`session.commit` 只在 `world.flags.cleared`（或不在房間）時寫存檔（`midRunSaveAllowed`，規格 IsEligibleForMidRunSave）。
  **戰鬥中的編輯現在怎麼運作**：戰鬥房／首領房還沒清房時，提交（編輯配裝、拆解、撿取、放槽、房內道具、worldFlags…）照樣立刻套用到記憶體裡的 run、記錄、重建英雄，只是不寫存檔；
  清房的那一刻（afterStep 清房分支的 store.save）連同這些編輯一起存。被獵人佔領的回訪房不走清房分支，`s.unsavedCommits` 會在 flags.cleared 後補存一次。
  戰鬥中重新整理＝讀回進房存檔、整間房重打，這場戰鬥裡的編輯／拆解／撿取跟戰鬥一起退回（全有或全無；存檔裡沒有半套用的狀態，uid 不會重複套用，「一次提交＝套用＋標記＋存檔」在清房那次存檔成立）。
  商人房、起點房、已清的房一進來就是 cleared，照常每次提交都存。結局與死亡的存檔（結算）不受影響。`restartRoom` 也一樣回到進房狀態。
- **M3**：新檔 `src/ui/confirm_dialog.js`（`confirmDialog`、`confirmNewRun(actions, start)`）：有續玩存檔時按「開始」先問「開始新的夢境？」覆蓋並開始／取消，**預設焦點在取消**，Esc／點背景＝取消。選角面板的開始按鈕呼叫（大廳包著同一個面板，瀏覽器看過：夢魘說明、對話框、Esc 取消後存檔不變）；main.js actions 加一行 `hasContinue`。
- **測試**：新檔 `tests/difficulty_economy.test.mjs`（10 項）；mastery、loop（死亡等 5 秒）跟著改。`npm test`：728 通過、7 失敗＝replay 6 項＋assets 重播 1 項（基準過期）。
  **goldens 沒有重生**：開工時基準是過的，但在我改模擬之前，另一個工作階段的獵人佔領房改動（hunted_room.js、encounters population）就讓 riposte_route_seed7 第 3 房（room.spec_0172）跑不完（「現在不能選路」）——把我的 S2 改動（一次）、敵人護甲／冷卻改動（另一次）分別暫時還原後都一樣失敗。我的改動也一定會改基準（S2 夢塵、S3／S5 金幣、S17 存檔序列、S15 多 2 秒、B4／scoreMultiplier 結算欄位）。
  用目前程式重錄兩個案例自我比對（重播、每個選路前重新整理、3 個房間戰鬥中重新整理）全部一致（full_run_seed16：25 房、跨到區域 2；riposte：14 房）。等獵人那邊收尾後再 `npm run goldens`。

## 大廳（M1）＋背景音樂槽（M7）（2026-11-30 深夜，背景代理）
- **大廳**（標題「新的夢境」／結算「再來一局」→ 大廳 → 開局）：新檔 `src/ui/screen_lobby.js` 把原本的選角面板（`screen_select.js`，沒改它）整個包進來，外加：上方大廳標題＋隊伍區（1/4，你＝房主＋3 個空位；**建立房間／加入房間按鈕停用**＝多人入口，TODO 指向 docs/MULTIPLAYER_HANDOFF.md 第 4 階段）、右側既視感、**教學按鈕（停用；`actions.startTutorial` 存在時自動啟用）**。`main.js` 的 view 改名 `lobby`（`actions.toLobby`；`toSelect` 保留為別名，標題與 M3 確認框照舊呼叫）；`ui.js` 的 `select()` 改 `lobby()`。選角面板的「出發」照舊呼叫 `actions.newRun`，大廳包一層補上 `dejavu`。不做解鎖、成就、星塵、清醒夢、禁用清單、2.1 秒開局延遲（使用者指示）。
- **既視感（免費）**：新檔 `src/run/dejavu.js`。規格 PlayGameManager.DoDejavuSpawn：記憶等級 1、精華品質 100；排除角色專屬／被動（本作 slot ≠ any）與 excludeFromPool。清單記憶、精華兩組各依稀有度排序；同一件點兩次取消（CONTROL_AND_LOBBY.md）。**假設**：規格掉在起點房間英雄腳邊；本作開局在地圖上沒有起點房間，所以直接裝上（記憶＝第一個空技能槽，開局是 W；精華＝第一個空插槽，在星座開局精華之後；都滿就拿在手上），同 star_effects 開局精華的做法。`newRun(opts.dejavu)`；沒選＝開局完全不變（回放不受影響）；`run.dejavu` 記 id。規格的成本表（Common 75…Legendary 350）、勝場解鎖（wins≤0 鎖住）、禁用確認都沒做。
- **清醒夢：沒做，等使用者決定**（規格 15 種、數值齊全；只有 MarshOfDestiny、FalseLifeline 碰到詛咒；詳見本次回報）。
- **背景音樂槽**：新檔 `src/audio/music.js`（槽位、退回順序、`pickMusicSlot` 選曲、播放器：循環、淡入淡出 `_crossfadeSeconds`、loopStart／loopEnd、同一首不重頭；沒填＝不發請求、讀不到＝警告一次後安靜）＋ `assets/audio/music.json`（23 格全空）＋ `assets/audio/music/` 資料夾。`sfx.js` 建獨立的音樂音量節點（不經過音效 master）並提供 `playMusic`／`setMusicVolume`／`musicState`；`main.js` 每幀 `audio.playMusic(pickMusicSlot({ view, session }))`。Esc → 設定加「音樂音量」（settings.js `music` 預設 0.5）。`?mute=1` 時音效、音樂都 0，改設定也不會打開。`sounds.json` 補上程式有用但清單漏的 `shot`、`levelup`、`shrine`、`pickup`。`assets/audio/README.md` 重寫：音樂槽表（檔名建議、何時播放、退回）、全部音效鍵。
- **測試**：新增 `tests/lobby.test.mjs`（6 項：清單範圍與排序、記憶進 W、精華品質 100、沒選／不合法＝開局不變、滿了拿手上、session 開局＋存讀檔）、`tests/audio_slots.test.mjs`（5 項：music.json＝程式槽位且 README 有列、sounds.json＝sfx.js 的 sample 鍵、選曲、退回、播放器在全空／清單讀不到／檔案 404／正常／換曲各情況）。瀏覽器（?mute=1）走過：標題 → 大廳 → 換角色 → 困難 → 既視感選精華 → 出發，開局精華鑲在 Q 第一格品質 100、音樂槽依序 lobby → zone_duskhusk、只有 music.json／sounds.json 兩個請求；1024 寬時右欄移到下方、沒有橫向捲動。

## 第九輪回饋（2026-11-30 深夜，主線）
- 使用者從 docs/GAME_AUDIT.md 選修：B1 B3 B4 B5（不記小頭目擊殺）B6 B7、S2 S3 S5 S6 S7 S8 S9 S10 S11 S15（4 秒）S17（只做「途中存檔要求已清房」）、M1（大廳；解鎖全開、既視感免費、清醒夢先查規格不做）M3 M5 M6（只做教學房、首領前廳）M7（音樂／音效空位）、終極技充能（所需減半）、迎刃原地殘留特效。四個背景代理分工進行中。
- **S18（先不改，等使用者決定）**：規格 `monsterSpawnPopulationMultiplierByTurnIndex＝Clamp(0.5+0.08×回合, 0, 1)`（catalogs/settings_and_pools.json；GameManager.GetAdjustedMonsterSpawnPopulation 乘在每波人口上；ZoneManager 每次房間旅行 currentTurnIndex+1、進新區域歸 0）。也就是每一區第 1 間房的怪只有一半，之後每間 +8%，第 7 間才滿。另有同時在場人口上限（全域 4.5、區段 3.75，×(1+0.03×環境等級) 最多 1.15）。本作的每波預算直接用規格刷怪規則的原始值（zones.js `budget`），沒有乘回合倍率、也沒有同時在場上限 → 每區前幾間房怪比規格多（第 1 間約 2 倍）。
- **O7（已修，不影響玩法）**：`world.events` 是「發生過但還沒被畫面取走」的事件清單；瀏覽器每幀取走，但無頭模擬／測試／之後的伺服器不取就會一直長（每房數萬筆、吃記憶體）。emit 加上限：超過 4000 筆只留最近 2000 筆。模擬裡唯一讀它的是星座擊殺金幣（只看同 tick 最後 12 筆），不受影響；回放測試全過。
- **多人開工指引**：docs/MULTIPLAYER_HANDOFF.md（鐵則、現況、P1–P5、五個階段、規格出處、連線方式比較：推薦自架 Node 權威伺服器＋WebSocket）。

## 回復球／首領回血／升級減冷卻／商人 6 件／星座（2026-11-30 深夜，背景代理）
- **回復球（規格有，本作數值修正＋看得見）**：掉落機率本來就照規格（GameplayExperienceSettings regenOrbDropChanceOn{Max,Low}Health：一般怪 滿血 2.5%→空血 5%、次級 0.25%→0.5%、小頭目／首領 100%，× 難度 簡單 1.6／普通 1／困難·夢魘 0.9 × 甘露之星）。
  修正：回復量照官方參數 `official_parameter_overrides.json` Ai_RegenOrb_Projectile **healRatio 0.125、ticks 1**（以前用 C# 預設 15%／6 次）；Pickup_RegenOrb 預製物：**出生 0.5 秒後才能撿、英雄 5 格內加速飛過去（10→30、最高 8 格／秒）、0.75 格撿起、沒人靠近累計 16 秒消失**（以前沒有吸引、1.1+半徑就撿）。
  看得見：`orb.drop` 配方＝holy/heal 一圈＋跟著球的 `pickups/heart-pickup` 跳動愛心（WORLD_OK 例外，回復球本身就是道具）；`orb.expire` 小煙。`dropRegenOrb()`（progression.js）給買賣藥香共用；藥錢星改成一筆＝一顆球。熔脈立柱照規格 type＝Lesser（以前算一般怪）。
- **打倒首領回滿血（假設，規格沒有）**：規格只有首領必掉回復球、換區時倒地隊友回滿（ZoneManager.cs）。新檔 `src/sim/boss_heal.js`：encounter.js 偵測 bossDefeated 時開始，3 秒內每 tick 補「缺少÷剩餘 tick」、最後補滿（不經 combat.heal、不吃治療減少、不觸發治療類效果），狀態在 world（撿首領之魂重建英雄也接著補；清房存檔時還在補就存滿血），結束發一次 heal 數字；事件 `hero.bossHeal` → `nature/healing-bloom` 跟著英雄（前景，dy 6：花開那 3 秒會蓋住英雄，放背景會被英雄擋住看不到）。瀏覽器看過花開。
- **記憶升級減冷卻**：模擬本來就有（每級 +6 急速）；全部 115 個主動技能 1 級 vs 11 級逐一施放比對，冷卻都有縮短。使用者看不到的原因是**說明卡與說明文字一律顯示資料冷卻**。修正：`levelCooldownMultiplier`（skill_common.js）＝規格 1/(1+0.06(L−1))，**改成跟其他急速相乘**（規格 SkillTrigger.cs 1474 各 SkillBonus 相乘；以前同一個分母相加），亂時帷換算跟著改；describe.js 的 `{p.cooldown}` 與 item_view 說明卡用 `skillCooldownAt`（卡片附「1 級 Xs」）；memories_common_rare_a_kit 的 lockCooldown 保底值也縮短（以前鎖住期間 HUD 顯示未縮短的總冷卻）。
  其他等級／品質成長稽核（對規格 catalogs/skills.json、essences.json 的 rawDescVars，**只比資料**）：技能 74 個「每級加值」變數都在 params 找得到數值、且參數名在 src/sim 有被讀（沒有逐一讀處理器）；183 個傷害係數的 m 全部＝規格 basicAddedMultiplierPerLevel÷0.25，回血／護盾係數寫死在處理器的 growth(skill, m) 抽查都吻合；精華 G(m) 品質成長的資料全部吻合（處理器有沒有用品質沒逐一查）。
  沒對到／沒查：還原（銅芒）規格給友軍回血 0.18 AP（單人只影響召喚物，未做）；燃拳 adBonusDmg（規格成長 0）找不到對應參數；規格 scalingType "unknown" 的 40 個技能、28 個精華變數是由其他變數算出來的運算式（例 ticks×interval），沒有獨立檢查。
  **規格差異沒改（請使用者決定）**：規格終極技（SkillType.Ultimate：R 槽角色大招、斷罪巨劍、萬年封凍、末日隕星、英雄歸來等）每級 0 急速，冷卻改用戰鬥充能（SkillTrigger.ChargeUltimate：攻擊命中、擊殺、造成／受到傷害充能）；本作沒有終極充能，所以終極技照樣每級 +6 急速。
- **商人 6 件、魅商之星 8 件**：規格 PropEnt_Merchant_Jonas skillTypeCount 3、gemTypeCount 3，Se_Star_I_MoreShopItems 每次加貨＝記憶、精華各 +1，最高等級 addChance 1（必定）。stockShop 改 3+3（記憶在前、精華在後；拿掉以前固定的一顆稀有精華、refreshShop 的 `i === 3` 耦合），魅商之星 8、再加挑剔客（燧痕）10。攤位：新檔 `src/run/shop_stands.js`（原本 4 個不動，其餘排外圈可走格），session.syncLoot 用它；沒有重跑房間轉換器（另一個工作階段在改）。
- **星座**：305 顆的等級數都＝規格 maxStarLevel；有 StarScalingValue（或說明 star 變數）的 188 顆 values 都吻合，**唯一錯的是奇點逆轉（星躍）[12,16,20] → [12,14,16]**；彈性星（1 級、數值在技能欄位）抽對規格欄位 97 個吻合，其餘多是開關（值 1）或本作換算，沒逐顆追：鍊金（Aurena）金幣 0.5（規格每秒 2）、燃燒彈爆炸、快手攻擊效果、乙太衝刺距離；耐火補上燃燒持續傷害的 burnDamageReduction（以前燃燒不減傷；starMods 的 takenAmp 可以是陣列、多 skill 條件）。越走越快把規格固定 ×1.3 乘進 values、健步 bonus＝values×0.5（照規格 amp 0.5），都對。戰意不止（Husk）規格是「每次命中延長 0.2 秒＋終極充能」，本作固定延長（舊假設，未改）。
  **夢屑之星內建**：資料 `builtIn: true`；applyStars 一律套用最高等級（18%／2 夢塵）且去掉 run.stars 裡的同一顆（舊存檔不重複）；fitStars 拒絕（不佔想像格）、starsForRun／星座盤略過，星座盤上方提示「所有角色內建：夢屑之星（…）」。
- **測試**：新增 cooldown_level、shop、boss_heal、stars_builtin（有規格包時逐顆比對星座數值）、progression 回復球三項；flow 拆解夢塵改看差值（內建夢屑之星會在清房時給夢塵）；fx_recipes WORLD_OK 加 heart-pickup。
  **goldens 已重生**：原因＝內建夢屑之星讓每次擊殺多擲一次 world.rng（所有回放後續戰鬥都變）、回復球數值與吸引、首領回血、商人貨架改 3+3、冷卻倍率改相乘、熔脈立柱改次級。注意：重生時其他工作階段也在改檔，「只因本次改動」是從改之前 687 通過／0 失敗的基準推斷，沒有隔離驗證。之後又加：清房存檔在首領回血中當作滿血（summarizeWorld）、攤位避開出生點／出口／商人／貓、orb.drop 愛心只給回復球（獵首牙的力量寶珠也用 orb.drop）——基準不變。`npm test` 706 通過、0 失敗。

## 首領與戰鬥回饋（2026-11-30 深夜，背景代理）
- **三誓斷界者：拿掉破壞地形**（使用者：「不要有那個破壞地形的機制」）：刪除 `src/sim/batches/zone_special_primus_arena.js`（8 塊片塊、打碎、救回扣半血、腳下受保護、倒下後復原）。轉換序列等 2 秒後直接進適應球／起身（不再落墜刃，轉換短約 1 秒、少用幾次 RNG）；斷域墜刃一律落在目標位置；拋離的刃只看房間可走格；資料拿掉 arena、keepUnbroken 等。場地、終局走廊、地板接縫（裝飾）照舊。交接：docs/zones/special.md「場地片塊（已拿掉）」、special_primus.md 開頭註記。
- **聚式光彈躲得掉**（傷害數值不變）：通道中畫瞄準線（跟著英雄、最後 0.3 秒鎖定）→ 直線光彈（速 10、半徑 0.35、射程 14，不追蹤），**碰到才算**，迴避無敵穿過；連鎖先畫 0.45 秒瞄準線，同一人時從命中點後方 4 格彈回；打空且 r2.75 內沒人就結束（規格會飛向隨機點）。新參數在資料標假設；`projectiles.js` 加 `onEnd(world, p, reason)`。
- **裂地冠龍・裂地震鏈不追蹤**：三條鏈沿起手方向直線前進（＝通道中的瞄準線），`chainTurnDeg` 保留不用（偏離規格，寫在資料與 docs/zones/despair.md）。
- **青鋒被動震動變小**：event_fx.js `PASSIVE_SHAKE`（守鋒 guardedge、先鋒權 vanguardStack／vanguard 的命中，與 vanguard.finish）：shake × 0.58（位移＝shake²，約 1/3），暴擊／重擊附帶的畫面推近 zoomKick 與色差 × 1/3。其他技能不變。瀏覽器量過 camera.shake：守鋒暴擊 0.28→0.162、先鋒終結 0.5→0.29，其他技能暴擊 0.28、重擊暴擊 0.5、迎刃 parry 0.5 不變。
- **鏡頭被拉走時無敵**（使用者指示）：`src/sim/cutscene.js` 新增 `cameraCue`（取代所有首領的 `emit("camera.cue")`，49 處、21 個檔）。焦點不是英雄（首領、座標點；看英雄的拉遠鏡頭不算）→ `hero.cameraInvulnFrom/Until`：從 0.1 秒後（`CAMERA_LEAVE`：鏡頭真的離開；推鏡同一刻落下的判定是鏡頭還看著英雄時預警的，照常命中）到 推鏡秒數＋0.4（`CAMERA_RETURN`：renderer 每 tick 追 14%，鏡頭追回英雄）＋0.2 秒。
  演出（startCutscene）的鏡頭離開英雄的，結束（含略過）時補 0.6 秒（演出中本來就無敵）。`cameraProtected` 在 combat.js（傷害）與 statuses.js（敵方控場）檢查；不動迴避的無敵（不觸發迴避成功）。**不擋**沒有傷害的位移（拉人、擊退）。假設：0.1／0.4 秒。測試：新檔 tests/camera_invuln.test.mjs（含「模擬裡不能直接 emit camera.cue」守門）。
  **平衡影響**：首領大招前搖推鏡期間的命中會被擋掉，例如寂鐘原全場環弧踐踏第一波、翻滾起手 2.8 秒、空殼陣針反擊、熔脊與各特殊首領的推鏡招式。zone_despair／lavaland／obliviax 三個測試改成先斷言有鏡頭無敵、再清掉驗招式本身。
- **汲取之星沒有花**：stars.js 的回血原因改成 `starHealOnAttack`，event_fx.js 遇到它只顯示數字（其他回血照舊有花）。
- **盾類技能顯示真正的格擋範圍**：新自製模組 `src/render/fx_custom/guard-arc.js`（扇形光盾，邊線＝格擋分界、外面點線＝不看距離；halfArc ≥ π 畫整圈）。迎刃、震退屏障（正面 ±90°，模擬把 `halfArc` 帶在 skill.fx 事件）、截刃步（放大後身體半徑整圈）；fx_player 新欄位 `evOpts`。規則寫在 docs/FX_PIPELINE.md「盾類（格擋）技能的範圍」。
- **瀏覽器看過**（?mute=1）：迎刃上下左右＋斜 45°（送事件）、迎刃與斥盾**實際施放**（扇形朝施放方向、格擋結束就收）、斥盾跟著英雄移動、截刃步整圈、汲取之星（無花）對照一般星座回血（有花）、聚式光彈的瞄準線與飛行中的光彈、被動震動數值。鏡頭無敵只有測試驗證。
- **新測試**：camera_invuln（5 項）、聚式光彈（不動會中、鎖定後橫移躲掉、迴避穿過、打空後在終點附近找到英雄先畫線再彈回）、裂地震鏈 15 個落點都在起手直線上；oath_flow「衰減護盾」改成量測時英雄無敵、首領不出招（轉階時間變了，招式的無敵與命中停頓會混進來）。
- **goldens 已重生**：熔脊首領房（room.spec_0026，full_run_seed16 第 24 房）的 hitTotal 差 1——鏡頭無敵規則改了（另一個工作階段 20:53 重生基準時是這個功能的中間版本）。其他房間逐字相同。harness 的 KEY_EVENTS 沒有 skill.fx，格擋事件多帶 halfArc 不影響基準。`npm test` 706 通過、0 失敗。

## 第八輪回饋（2026-11-30 深夜，主線）
- **Esc 選單**：三個按鈕（繼續、設定、回到標題）一樣寬；移除「重打此房」（session.restartRoom 留給測試）。
- **拖到地板**：編輯面板裡把記憶或精華拖到面板外面放開＝卸下丟到地上（edit_panel.js 的 document dragover/drop；面板內拖曳照舊交換）。
- **地圖「危險」**：使用者說明——走太慢，獵人會一路佔領，後面的節點就變危險。不改移動速度（使用者：不要亂改）。地圖節點加滑鼠停留說明卡（房型、每個修飾器名稱＋類別＋效果說明、小頭目、獵人佔領／即將佔領）。
  - 規格 HUNTER_PROGRESSION.md 的被佔領房間：進房時迎接波（回訪也有）、依整局獵人等級機率給怪物「獵人增益」（生命／攻擊／能力強度 %、體型變大、AI 預判）、人口倍率、幻象機率、商人撤離；本作目前簡化成生命與強度 +10%×獵人等級（假設）。等使用者決定要不要照規格做。
- **即將被佔領的節點**（獵人下一回合會佔領，狀態 AboutToBeTaken）：橘色脈動光圈＋警示三角（迷霧中的節點也會標），圖例「即將危險」，說明卡寫「再走一步就會變成被佔領的危險房」。
- 三個背景代理進行中：規格玩法（血包、首領後回滿、記憶升級減冷卻與等級成長稽核、商人 6／8、星座滿級數值、夢屑之星內建）、首領與戰鬥（終局首領拿掉破壞地形、聚式光彈可躲、裂地震鏈不追蹤、青鋒被動震動、鏡頭被拉走時無敵、汲取之星無花、盾類範圍）、全遊戲稽核（docs/GAME_AUDIT.md）。

## 特效稽核修正（2026-11-30 深夜，背景代理）
- 依使用者對 `docs/FX_TIMING_AUDIT.md` 的逐項決定修正；每項狀態寫在該檔最上面「處理結果」。規則與新機制寫進 `docs/FX_PIPELINE.md`（「手上偏移的補正」「持續型攻擊與時機」）。
- **A（時機）**：崩星幕分 3 顆星、封爐律分 2 下（總傷害不變，只有第一下有觸發／攻擊效果）；群靈滌淨、洞明眼、召雷鈴的傷害改到特效落地（schedule，延遲寫在 params 標假設）；
  天罰落槌、鱗雷祝、暴雪降臨改特效時機（暴雪降臨查規格：判定本來就是半徑 4 的圓，改的是畫面）；落頁改成丟出的飛盤、鈍感外殼從英雄丟出；勵嘯改成持續增益光、火芯裝填命中小火花、回澤輪拿掉特效。
  新的特效階段 `fall`（開始落下，seconds 後著地）。刪除中的 7 個記憶／精華不動。測試 required_c（0094、0074）、required_e（群靈滌淨）跟著改。
- **B（持續）**：新事件 `enemy.rush`（奔燧）、`enemy.roarPulse`（地龍咆哮）、`enemy.beamGrow`（聚光浮標）、`beast.bite`（燼角伏獸每口）；`boss.beam` 可帶 seconds＋laneId（凝視整段）；
  `ink.zone` 依 style 選地面（新自製模組 `src/render/fx_custom/ground-zone.js`：依半徑縮放）＋整段的 zone 外框；`spawnArea({ lasting: true })`＝持續範圍（不填滿、不閃白、到期不播命中）；
  吞星渦黑洞 7 秒、範圍命中先查傷害標籤（落星不再播黑洞）；配方 `perSpot`＝once 去重含位置（蝕霧行、暮雨）；化焰球 `hold: "action"`；精華觸發傳 seconds／r（反芒環）；緋痕流血跟著目標。
- **C（位置）**：`fx_player.handShift`＋`FX_ADJUST.hand` 補正側視手上特效（thrust、whip-crack、spell-charge、charge-up、sword-slash 整段；交叉斬、爪擊、連刺只補高度；槌擊轉不了→改 face）；
  arcane-beam → energy-beam（`sustain` 延長、長度＝距離）、arcane-missiles／life-steal 換掉、shield-block 改 `face`；槍口火花 dy、噴發從槍口、疾掠斬光跟著英雄。
  新配方欄位：`face`、`fitTo`、`sustain`、`hold: "action"`＋`action`。fx_bridge 的 follow 可以回傳 `opts`；renderer 的 sustains 可帶 `end()`。
- **瀏覽器看過**：刺擊四方向、鞭擊兩方向、敵人／首領蓄力光球、普攻刀光四方向＋鏡像、爪擊兩方向、交叉斬上下、連刺朝下、盾（朝左）、曙線光束、四種持續地面、奔燧地面、聚光浮標光束、黑洞（dy 66 置中）。
- 群靈滌淨：只有傷害延後到聖光落地，自己的淨化／回血／不可阻擋維持按鍵當下（代理原本連淨化一起延後，改回）。
- **請使用者手動確認**：盾朝上／下、交叉斬／連刺／槌擊、槍口火花、噴發位置、疾掠、裂界巨震光束、凝視光束整段、黑洞置中、換掉的吸血／飛彈特效外觀、勵嘯／暴雪的大小。
- **測試**：除了另一個工作階段正在改的流程造成的 8 個重播／流程失敗（「現在不能選路」、房間超時）外全過；把本次模擬改動還原後同樣失敗，所以沒有重生回放基準。
  **未決**：重播在比對前就丟錯，所以「傷害時機改動會不會讓基準變」還沒驗。重播恢復後重跑 `npm test`：只有用到群靈滌淨、洞明眼、召雷鈴、暴雪降臨、鈍感外殼、崩星幕、封爐律的回放可能變（新事件都不是 harness 的 KEY_EVENTS），變了才 `npm run goldens`。
- 已知小事：`ink.zone` 的地面與外框在出手者死後仍播完（凜冬獵王冰柱以前的預警會跟著首領死亡取消）。

## 第七輪回饋（2026-11-30 深夜，主線）
- **影連矢讓遊戲當掉**：原因在 vendor pixelfx `shadow/shadow-tendrils`（影連矢的命中特效）：某些隨機種子下觸手只露出尖端，尖端寬度 `Math.pow(1−u, 0.75)` 的 u 略大於 1 → NaN，畫池面邊線 `Painter.line(NaN…)` 的 Bresenham `for(;;)` 永遠不結束（種子 124611 必現）。修法不改 vendor：`src/render/pixelfx_guard.js` 包一層，座標非有限或超過 1e5 的線直接跳過（所有特效受保護）。用真實 painter 對全部 127 個用到的特效各跑 120 個種子掃過：只有這一個會卡（whirlpool、big-explosion 只是比較重，每幀 1.4／3 ms）。
- **夢塵石／金礦石（規格 defaultProps）**：每個戰鬥房第一次進入依區域擲骰（森林、靛痕、風桅、霜燧、熔脊、礦潮：金礦 35% 1–3、夢塵石 75% 1–2；寂鐘原固定 2–3＋2；暮穗林起點房各 1），金礦 2 下 10+3×區域、夢塵石 3 下 16+2×區域；放在戰鬥區段離牆夠遠的可走格（`src/run/room_stones.js`，獨立亂數）；一般獎勵被關的修飾器房不放。漆黑礦石（礦潮穴 5%）沒有內容，未做。
- **看得出來**：`src/render/interact_marks.js`——新的礦石畫法（金晶岩塊、紫色晶簇、閃光、裂痕）、礦石光源、所有可互動東西（祭壇、井、指引、商人的貓、選項…）腳下呼吸光圈＋頭上浮動小菱形。
- **小頭目 → 混沌漩渦**：照規格 DropChaosReward（3 選 1 屬性，CHAOS 表），星座太初之星多一座；外觀是浮空的混沌漩渦（直立橢圓門、旋臂、吸入的光點），選項珠浮在下方。假設：規格死亡後 1.5 秒出現，本作清房後才出現（清房前不改存檔）。伏擊／遙憶的混沌也是同一個漩渦。
- **測試指令 spawn**：`spawn <種類>`（不帶參數列出全部）在英雄前方放：混沌漩渦（一般／高品質／腐化）、記憶／精華祭壇、首領之魂、升級之井、指引、祝福指引、昇華、命運、末日之口、崩解、貪婪之壺、秘藏、憎恨、迷憶石、墜星、祈願祠、小魂祠、貓、金礦石、夢塵石。debug 浮動選單也有下拉選單。
- **刪除的記憶／精華**（使用者：「刪除就是從遊戲中刪除」）：劫火隕星、黯雷、蝕心、凝域脈、熾日瞳、霜闊劍、萬年封凍 → `src/content/removed.js`，index.js 濾掉（連帶從霜鑄的被動候選拿掉凝域脈），舊存檔讀檔時移除（被動換回角色第一個候選）。定義檔保留，要加回來從清單拿掉就好。兩個只測它們的測試刪除。
- room_props.js 的 rollSkillOf／rollEssenceOf 改用 loot_scaling（等級、品質隨區域索引成長；週目代理的交接）。
- **標題示範（使用者第二次指示，只限標題）**：不連續兩場同角色、同區域、兩場首領戰；首領 4 倍血（scale.bossHp；一開始誤乘了 hp 與 bossHp 兩次）；英雄 world.devGod 無敵、每 tick 補滿；**不再把最大生命設成 999999**（霜鑄的迴避等依最大生命的傷害會一下打掉 10 萬血＝之前「秒殺首領」的原因）；首領登場演出直接略過、cutscene／camera.cue 事件不交給畫面（沒有黑邊、名字卡）；renderer `rc.noText`（view＝title）時 overlay 不畫浮空字、橫幅、準星（傷害數字保留）；英雄直接站進第一個戰鬥區段；一般房最多 30 秒、首領 35 秒。
- 機器人修正：出口旁有自己換下來的物品時 F 會先撿（撿了又換、換了又掉的無限循環）→ 先拆掉再按 F（flow 測試卡在 room.spec_0166 的原因，礦石讓掉落位置變了才觸發）。回放基準已重生（房間多了礦石、特效稽核改了幾個技能的傷害時間）；686 通過。
- **標題畫面示範戰鬥**（使用者：不要永遠同一隻角色、同一張圖）：main.js randomDemoSetup——每場隨機角色（9 位）、記憶（Q/R 從角色候選、W/E 從常見池，等級 1–4）、被動、每槽 0–3 顆隨機精華、7 個一般區域隨機一間原版戰鬥房，約 1/4 是該區首領戰（一般血量）；英雄等級 2–5、不會倒下；清房或 70 秒換下一場。機器人無頭跑 20 場：0 錯誤，戰鬥房 10–40 秒清完、首領 26–70 秒。
- 週目代理完成（見下一段）；特效稽核修正代理還在做。

## 週目與難度成長照規格（2026-11-30 深夜，背景代理）
- 使用者要求「循環跟難度成長按照規格包做好」＝多週目。交接：**docs/spec/LOOPS.md**（數值、來源、假設、沒做的）。
- **週目**（新檔 `src/run/loop.js`）：寂鐘原（tier 3）首領走一般出口 → 按兩次 F 確認（「再按一次：進入第 N 週目」）→ `advanceZone` 呼叫 `startLoop`：loopIndex+1、重抽 4 區路線（`planZones(content, seed, loop)`，第 1 週目種子鍵不變）、清 spawnOncePerLoop 禁用名單、重選困難首領區域；區域索引繼續加（第 2 週目暮穗林＝4）。「初始之夢」裂隙每週目都在，樞光庭仍是結局。只打暮穗林的測試路線照舊直接結算。`leaveFinalZone` 只剩後備。
- **縮放**（difficulty.js）：zh／zd ＝ min(zi,4)×before ＋ max(zi−4,0)×after（float32），四種難度 before／after 係數照 settings_and_pools.json；係數改用 C# 全精度；超過 linearStart 改用規格的割線外插（以前是切線）。zi ≤ 4 的值與舊版差 < 1e−7。
- **困難首領區域**（規格 hardVariantBossZones：困難 1、夢魘 2，每週目選）：`run.hardBossZones` → `scale.hardBoss`。**行為改變**：以前困難／夢魘每個首領都用困難招式池，現在每週目只有 1／2 區。riftcrown 不再直接看 `difficulty === "hard"`。
- **掉落成長**（新檔 `src/run/loot_scaling.js`，規格 LootManager）：記憶等級 1+x … 1+2.2x、精華品質 25+5x … 80+40x＋隨機曲線；接在 run.js rollSkill／rollEssence。區域 0 的記憶仍是 1 級。room_props.js 的 rollSkillOf／rollEssenceOf 另一個 session 在改，**還沒接**。
- **其他**：mapgen 把區域索引傳給 assignZoneNodes（規格：區域 0 商人靠近起點，之後隨機；以前每區都當區域 0）；迷憶石 spawnOncePerLoop（進過就本週目不再生成）；森林三顆星座改看區域 id（`params.zone`），第 2 週目回到暮穗林也有效；encounter 多帶 `zoneId`。
- **介面**：地圖標題旁「第 N 週目」徽章（第 2 週目起）、區域進度點改看路線位置；HUD 房名後綴「・第 N 週目」；結算畫面多一行「抵達週目：第 N 週目・區域名」；`run.result.loopIndex／zoneIndex`。文字在 locale（ui.loop、ui.prompt.loopExit／loopConfirm、ui.results.loop／loopValue）。
- **存檔**：SAVE_SCHEMA 2 → 3（遷移：loopIndex 0、補選 hardBossZones）；RUN_SCHEMA 不變。
- **測試**：新增 tests/loop.test.mjs（10 項：zi 0..8 × 四難度對獨立實作的規格公式、打倒寂鐘原首領走出口進第 2 週目 zi 4、zi 5 after 段與存讀檔、結算週目、困難首領區域、spawnOncePerLoop、舊存檔遷移、掉落成長、森林星座）；pivotlight「不走裂隙」改成進第 2 週目；combat 困難首領測試改給 `scale.hardBoss`。**goldens 已重生**：原因＝run 多了 loopIndex／hardBossZones（存檔雜湊）、區域 1 起掉落等級品質與地圖商人位置改變、區域 0 史詩／傳說精華品質分布照曲線改變；兩個案例前 11／7 房的關鍵事件與舊基準逐字相同。`npm test` 689 通過、0 失敗。瀏覽器目視：地圖徽章、HUD 房名、結算畫面（預覽分頁的玩家檔案多了一局除錯紀錄；續玩存檔已還原）。
- **沒做**（規格有、本作沒有對應內容）：黑貓 Forest_LoopCat_Spawner（在各區起點房，本作不進起點房）、每週目一個神器（RoomMod_Artifact）、支線裂隙禁用；另外兩個 spawnOncePerLoop 修飾器本作沒有。規格沒有結局後的下一輪解鎖或跨局週目計數。
- **注意**：精華品質曲線在 u < 約 0.032 時略小於 0 → 剛好最小值 → 常見精華約 3% 是品質 20（RoundToInt(2.5)＝2，照規格）。結算的「通過房間」只算最後一區（`cleared` 每區重設，舊問題）。

## 第六輪回饋（2026-11-30 深夜，主線）
- **圖鑑支援階段**：codex_preview 多「戳」情境（每 0.5 秒 1 點真實傷害，受傷才檢查門檻的轉階）；致死才轉階的首領在資料寫 `params.codexPhases`（三誓斷界者 adapt／rage、晝蝕雙相者 monster：開場真的打倒 kills 次、等 wait 秒）。每招記錄出招時的階段（phaseOf：e.ai.phase → e.form → e.ai.stage），圖鑑依階段分組（名稱讀 `<id>.form.<階段>`），找不到的放「轉換中／特定條件」。首領招式 107 → 124／163（三誓 6→15／19、雙相者 5→13／19）。剩下的要特定條件（距離、場地、召喚物、困難池機率…），見下面待辦。
- **升級之井退還**：用井升級時記 `wellDust`（投入夢塵），拆解（地上或配裝）多退 50%（`wellRefund`，不吃星座拆解加成）；放進槽、卸下、精華合併都保留紀錄；HUD／編輯面板的拆解數字含退還。
- **斷風進只有一次**：重現不了（右鍵＝q 槽；三下 3→2→1→0、12 秒全回）。最可能是星座「綻夢」（斷風進充能 −2、冷卻 −6 秒）裝在星座盤上 → 剩 1 充能（照規格）。請使用者確認。
- **特效盤點完成**：`docs/FX_TIMING_AUDIT.md`（A 時機 11＋12 項預備延遲、B 持續 10 敵人＋7 記憶精粹、C 側視手部偏移約 85 處）。等使用者逐項看過再改。
- **規格查詢結果**（使用者問，還沒做）：
  1. 夢塵石／金礦石：規格每個戰鬥房都會依區域 defaultProps 放（森林等 35% 1–3 金礦、75% 1–2 夢塵石；寂鐘原固定 2–3＋2）；金礦 2 下、夢塵石 3 下；金 10+3×區域、夢塵 16+2×區域。本作只在遍地黃金／純夢才有，金礦被當 3 下、金 10 固定；礦潮穴漆黑礦石沒做。
  2. 小頭目獎勵規格是混沌祭壇（3 選 1 屬性，表已在 roommods_more.js CHAOS），本作目前掉稀有精華（假設）→ 應改成 addChaosChoices，死亡 1.5 秒後。
  3. 週目：~~本作走出口就結算勝利、zoneScaling 沒有 after 段~~ → **已做**（見最上面「週目與難度成長照規格」）。
  4. 多人：規格有 co-op 數值（F＝存活人數＋0.55×倒地−1；怪物生命 +35%/人、首領 +85%/人…、倒地與復活規則），本作完全沒有。

## 終局首領的配套房間與正常入口（2026-11-30 夜，背景代理）
- 使用者要求「最終boss+配套的房間做好」。交接：**docs/zones/special_primus.md「房間與正常入口」**、docs/ROOM_LAYOUTS.md「樞光庭」。
- **原版房間**：轉換器加 zone.0008 → `src/content/room_layouts/pivotlight.js`：起點 room.0057（刻度柱前庭）、門廊 room.0055（折面門廊，出口＝Shrine_PrimusDoor、disableRewards、沒有刷怪）、首領 room.0054（開口環：只留場地高度那層＋**終局區走廊平移到場地右邊**，門檻—光柱 51.98 照規格）。其他 7 區輸出逐位元組不變。`zone.pivotlight` 房間池改用它們，手做房間留在 legacyRoomPools。
- **片塊**：規格 Primus_Pizza 的朝向是 19.37°＋i×45° → 房間 `arena.sliceOffsetDeg`，arena.js 的 sliceAt／sliceCenter／sliceShape 加偏移；原版房間外半徑＋2 以外不算片塊。`zone_special_kit.js inRoom／pathable` 在原版房間看可走格（矩形房不變）。終局位置讀房間 `params.ending`（舊開口環照舊用首領資料）。
- **入口**（假設見交接）：tier 3（寂鐘原）首領清房且路線沒有下一區 → 不立刻結算；首領靈魂祭壇照常、出口照常（離開＝通關，沒有結局名），出口旁 6 格多一道「初始之夢」裂隙：F 一次要求確認、3 秒內再按 → 樞光庭起點房。樞光庭內不經地圖（3 節點同座標）：起點出口 → 門廊 → 敲門 → 首領房（`enterNode` 的 `direct`）。只打暮穗林的測試路線不受影響。
- **結算畫面**：有 `run.result.ending` 時多一行「結局・純白之夢」＋副標（batch locale）。HUD 裂隙提示。主題 pivotlight：`paintCanopy`（漂浮折面石板）、`glow: null`、ground_grid 呼叫主題 `paintFloor`（首領房同心環＋片塊接縫）。
- **測試**：新增 tests/pivotlight_rooms.test.mjs（4 項）；oath_flow 整局測試改走原版首領房；spec_rooms／zone_special 調整。`npm test` 678 通過、0 失敗；回放基準沒變（沒有重生 goldens）。瀏覽器目視：寂鐘原首領房的裂隙、樞光庭三間房、片塊碎裂、終局走廊的門檻與光柱、結算畫面結局名。
- **補做（同日，第二段）**：場地片塊偏移與外圈截斷確認完成（arena.js：偏移 19.37°、外半徑＋2 以外不算片塊、預警扇形半徑＝外半徑＋1）。
  1. 起點房設施（規格 level150）：無人商店（4 格攤位、可賣）、升級之井、祝福指引、昇華祭壇、神器給予者（拿走＝星塵 60 → 夢塵 24，假設）、兩根刻度柱；`room_props.js placeFixedProps`。
  2. 敲門（Shrine_PrimusDoor）：Daze → 暈 10 秒、推離門 1.25 → 1 秒後 4 秒演出（可略過）→ 解除暈眩、進首領房；`src/sim/batches/zone_special_primus_door.js`。
  3. 起點出口「是／取消」→ 按兩次 F（3 秒內），HUD「再按一次：前往折面門廊」。
  `npm test` 680 通過、0 失敗；回放基準沒變。其他 7 區的佈局檔逐位元組不變。瀏覽器目視起點房設施、門廊符文圈→敲門演出，無錯誤。
- 另外發現（不是這次造成）：首領靈魂祭壇甦醒時 HUD 左上顯示 `ui.shrineHere.bossSoul`（locale 缺這個鍵）。預覽分頁的玩家檔案多了幾局除錯通關紀錄（熟練度）。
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
- **使用者已決定（不用再問）**：精華品質顯示照舊；~~終極技能維持時間冷卻~~（2026-11-30 使用者改決定：照規格做終極充能、需求減半，見最上面「終極技充能」）；不可碰撞顯示同無敵；技能不給自身減速／移動鎖。pixelfx 限定範圍只有攻擊、記憶、精粹的特效；白色轉場等其他畫面沒有限制。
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
