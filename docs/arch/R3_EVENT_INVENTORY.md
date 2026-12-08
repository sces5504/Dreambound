# 事件盤點（自動產生）

> `node tools/event_inventory.mjs --observe` 產生，不要手改。架構整理第 3 輪（事件目錄）的依據：票 #23 寫名稱、#24 寫欄位。
> 觀察＝整套測試（1368 個測試通過、0 個失敗）期間每個真的被發出的事件；欄位是**發出之後**的樣子（事件名稱在 `kind`，資料裡原本的 `kind` 在 `subKind`，另有 `seq`、`tick`，多人時自動加 `heroId`）。

## 數字

- 發出位置 704 處（`src/run` 55、`src/sim` 649）
- 字面名稱 193 個；名稱是算出來的 6 處，可能產生 26 個名稱，其中 19 個只從那裡來；合計 212 個名稱
- 整套測試發出過 194 個名稱、共 668,499 筆事件（多人世界裡 124,865 筆）
- 原始碼裡有、整套測試沒發出過：18 個（見最後一節）
- 發出過、原始碼掃描找不到的：無

## 名稱是算出來的

| 位置 | 運算式 | 可能產生的名稱 |
|---|---|---|
| `src/run/session.js:176` | `op.type === "sell" ? "item.sell" : "item.dismantle"` | `item.sell`、`item.dismantle` |
| `src/run/session.js:177` | `r.event` | `rmm.chaos`＊、`lucid.marsh`＊、`rmm.hatredChoose`＊、`rmm.identity`＊、`rmm.pot`＊、`rmm.disintegrate`＊、`rmm.stash`＊、`item.drop`、`rmm.strayMemory`＊、`rmm.open`＊、`rmm.artifact`＊、`rmm.gold`＊、`rmm.dust`＊、`rmm.devoured`＊、`rmm.mawUpgrade`＊、`rmm.ascend`＊、`rmm.destinyReroll`＊ |
| `src/run/session.js:1011` | `r.event ?? "rmm.use"` | `rmm.use`＊、`rmm.chaos`＊、`lucid.marsh`＊、`rmm.hatredChoose`＊、`rmm.identity`＊、`rmm.pot`＊、`rmm.disintegrate`＊、`rmm.stash`＊、`item.drop`、`rmm.strayMemory`＊、`rmm.open`＊、`rmm.artifact`＊、`rmm.gold`＊、`rmm.dust`＊、`rmm.devoured`＊、`rmm.mawUpgrade`＊、`rmm.ascend`＊、`rmm.destinyReroll`＊ |
| `src/sim/batches/zone_despair_boss_hard.js:208` | `i % 4 === 0 ? "boss.land" : "enemy.land"` | `boss.land`、`enemy.land` |
| `src/sim/curses.js:100` | `gold ? "rmm.goldLoss" : "rmm.dustLoss"` | `rmm.goldLoss`＊、`rmm.dustLoss`＊ |
| `src/sim/tutorial.js:55` | `closed ? "door.seal" : "door.open"` | `door.seal`、`door.open` |

＊＝只從這裡來（原始碼沒有字面發出）。`r.event` 的名稱寫在資料裡（`event: "…"`）：

- `item.drop`：`src/run/room_props.js`
- `lucid.marsh`：`src/run/lucid_run.js`
- `rmm.artifact`：`src/run/room_props.js`
- `rmm.ascend`：`src/run/room_props.js`
- `rmm.chaos`：`src/run/gem_effects.js`、`src/run/room_props.js`
- `rmm.destinyReroll`：`src/run/room_props.js`
- `rmm.devoured`：`src/run/room_props.js`
- `rmm.disintegrate`：`src/run/room_props.js`
- `rmm.dust`：`src/run/room_props.js`
- `rmm.gold`：`src/run/room_props.js`
- `rmm.hatredChoose`：`src/run/room_props.js`
- `rmm.identity`：`src/run/room_props.js`
- `rmm.mawUpgrade`：`src/run/room_props.js`
- `rmm.open`：`src/run/room_props.js`
- `rmm.pot`：`src/run/room_props.js`
- `rmm.stash`：`src/run/room_props.js`
- `rmm.strayMemory`：`src/run/room_props.js`

## 每個事件的欄位（觀察）

欄位後面：「一定有」＝每一筆都有；百分比＝有時有（出現的比例）；〔多人〕＝只在多人世界出現。共通欄位（`kind`、`seq`、`tick`，以及會出現時的 `subKind`、`heroId`）照樣列出，方便看比例。

| 事件 | 次數（多人） | 第一個發出它的測試 | 欄位 |
|---|---|---|---|
| `area.hit` | 66,807（6,263） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `areaId` 一定有、`shape` 一定有、`style` 一定有、`tag` 一定有、`team` 一定有、`element` 94.7%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 9.4%〔多人〕 |
| `beast.bite` | 309（210） | coop_enemy_hits › 抓咬：燼角伏獸撲過來時，撲到的兩位英雄都被抓住、暈眩，每一口兩位都咬到 | `big` 一定有、`dir` 一定有、`entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 68%〔多人〕 |
| `beast.grab` | 117（38） | coop_enemy_hits › 抓咬：燼角伏獸撲過來時，撲到的兩位英雄都被抓住、暈眩，每一口兩位都咬到 | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 32.5%〔多人〕 |
| `block` | 64 | cast_complete_order › 所有主動記憶：第一次命中不早於施放完成（castComplete） | `dir` 一定有、`x` 一定有、`y` 一定有、`entityId` 65.6%、`first` 64.1%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 64.1% |
| `bomb.explode` | 1,257（167） | buff_fx › 每個看狀態的配方：事件發出後條件真的成立，增益結束後條件消失、特效收掉，全程每個項目最多一份 | `r` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 13.3%〔多人〕 |
| `bomb.throw` | 360（246） | buff_fx › 每個看狀態的配方：事件發出後條件真的成立，增益結束後條件消失、特效收掉，全程每個項目最多一份 | `fromX` 一定有、`fromY` 一定有、`seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 68.3%〔多人〕 |
| `boss.beam` | 95 | combat › 首領（困難難度）：困難池（召喚、直線波、追蹤踩踏、低血特殊攻擊） | `dir` 一定有、`length` 一定有、`x` 一定有、`y` 一定有、`laneId` 96.8%、`seconds` 96.8%、`entityId` 3.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `boss.blades` | 10 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `count` 一定有、`entityId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `boss.blink` | 188（3） | combat › 首領（普通難度）：只用普通池，每次命中都有足夠早的預警 | `entityId` 一定有、`fromX` 一定有、`fromY` 一定有、`toX` 一定有、`toY` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 1.6%〔多人〕 |
| `boss.burst` | 120（5） | combat › 首領（普通難度）：只用普通池，每次命中都有足夠早的預警 | `count` 一定有、`entityId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 4.2%〔多人〕 |
| `boss.charge` | 2,353（10） | combat › 首領（普通難度）：只用普通池，每次命中都有足夠早的預警 | `entityId` 一定有、`seconds` 一定有、`move` 2%、`x` 0.3%、`y` 0.3%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 0.4%〔多人〕 |
| `boss.intro` | 459（15） | arena › 首領場：首領房、bossReady 走到開戰（首領在場、AI 已開始） | `contentId` 一定有、`entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `boss.jump` | 613（9） | arena › 首領場：首領房、bossReady 走到開戰（首領在場、AI 已開始） | `entityId` 一定有、`toX` 4.1%、`toY` 4.1%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 1.5%〔多人〕 |
| `boss.land` | 645（4） | combat › 首領（困難難度）：困難池（召喚、直線波、追蹤踩踏、低血特殊攻擊） | `x` 一定有、`y` 一定有、`entityId` 15%、`wallStun` 5.9%、`shieldBreak` 0.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 0.6%〔多人〕 |
| `boss.mark` | 63（2） | combat › 首領（困難難度）：困難池（召喚、直線波、追蹤踩踏、低血特殊攻擊） | `seconds` 一定有、`targetId` 一定有、`entityId` 42.9%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 3.2%〔多人〕 |
| `boss.phase` | 31（1） | coop_enemy_hits › 首領的全場判定：封印崩解的每一波，兩位不在安全圈裡的英雄都中 | `entityId` 一定有、`rage` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 3.2%〔多人〕 |
| `boss.roar` | 32（1） | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 3.1%〔多人〕 |
| `boss.sealStrike` | 130（6） | coop_enemy_hits › 首領的全場判定：封印崩解的每一波，兩位不在安全圈裡的英雄都中 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 4.6%〔多人〕 |
| `boss.sealWave` | 16（4） | coop_enemy_hits › 首領的全場判定：封印崩解的每一波，兩位不在安全圈裡的英雄都中 | `circles` 一定有、`entityId` 一定有、`seconds` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 25%〔多人〕 |
| `boss.sweep` | 179（5） | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `entityId` 一定有、`length` 一定有、`seconds` 一定有、`start` 一定有、`sweep` 一定有、`width` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 2.8%〔多人〕 |
| `boss.ultimate` | 2,909（11） | coop_enemy_hits › 首領的全場判定：封印崩解的每一波，兩位不在安全圈裡的英雄都中 | `entityId` 2.1%、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 0.4%〔多人〕 |
| `bossSoul.burst` | 3（3） | coop_run › 首領之魂：每人各升級一次（不能用兩次）；全部站著的人都用過才爆發一次，金幣夢塵每人一份；倒地的人不擋爆發 | `dust` 一定有〔多人〕、`gold` 一定有〔多人〕、`upgraded` 一定有〔多人〕、`x` 一定有〔多人〕、`y` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`tick` 一定有〔多人〕 |
| `bossSoul.take` | 5（5） | coop_run › 首領之魂：每人各升級一次（不能用兩次）；全部站著的人都用過才爆發一次，金幣夢塵每人一份；倒地的人不擋爆發 | `upgraded` 一定有〔多人〕、`x` 一定有〔多人〕、`y` 一定有〔多人〕、`heroId` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`tick` 一定有〔多人〕 |
| `camera.cue` | 348（9） | camera_invuln › 推鏡看遠處的首領：鏡頭離開（0.1 秒）後無敵到 推鏡秒數＋鏡頭追回＋0.2 秒，之後恢復 | `focus` 一定有、`seconds` 一定有、`zoom` 一定有、`shape` 2.3%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 2.6%〔多人〕 |
| `cast` | 4,908（1,071） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `skill` 一定有、`x` 一定有、`y` 一定有、`dir` 92.2%、`distance` 20.4%、`targetId` 6%、`duration` 4.2%、`stage` 3.9%、`physical` 0.2%、`seconds` 0.2%、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `chain` | 10 | fx_round2 › 畫面快取：同一格、同樣的選項只算一次；選項不同、時間換格才重算；亮度不算、種子收成 3 種 | `points` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `chaos.appear` | 16（4） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 25%〔多人〕 |
| `coop.give` | 3（3） | coop_run › 給隊友金幣／夢塵：從自己扣、加到隊友；不能給自己、不能超過自己有的、不能是負數或小數；世界上留一個事件；單人沒有這個操作 | `amount` 一定有〔多人〕、`currency` 一定有〔多人〕、`from` 一定有〔多人〕、`to` 一定有〔多人〕、`heroId` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`tick` 一定有〔多人〕 |
| `curse.anchorDrop` | 11（2） | coop_run › 詛咒作用在每位英雄：屬性類兩人都吃；心錨每人一個；靜夜只封施放的人；淡憶各封各的；詛咒解除後兩人的英雄都重建 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 18.2%〔多人〕 |
| `curse.anchorSnap` | 6 | curses › 心錨：1.25 秒後落錨；離錨超過 5.7 格 → 失去目前生命 18%（無敵中也會）、緩速，1.25 秒後再落錨 | `ax` 一定有、`ay` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `curse.seal` | 12（2） | coop_run › 詛咒作用在每位英雄：屬性類兩人都吃；心錨每人一個；靜夜只封施放的人；淡憶各封各的；詛咒解除後兩人的英雄都重建 | `seconds` 一定有、`slot` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 16.7%〔多人〕 |
| `curse.silence` | 3（1） | coop_run › 詛咒作用在每位英雄：屬性類兩人都吃；心錨每人一個；靜夜只封施放的人；淡憶各封各的；詛咒解除後兩人的英雄都重建 | `seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 33.3%〔多人〕 |
| `curse.sleepwalk` | 3 | curses › 夢遊：戰鬥中約每 3 秒（極）自動施放一個能用的技能；不在戰鬥不會 | `slot` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `curse.smite` | 7 | curses › 誘夢病：戰鬥中 2–4 秒（極）在預測位置降下光擊，1.25 秒後命中，傷害＝最大生命 35%、光元素；不在戰鬥不會降 | `r` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `curse.zap` | 11 | curses › 帶電：受傷暈眩 1 秒（重），1.75 秒內不再暈 | `seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `cutscene.end` | 565（18） | arena › 首領場：首領房、bossReady 走到開戰（首領在場、AI 已開始） | `id` 一定有、`skipped` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 3.2%〔多人〕 |
| `cutscene.skip` | 4（1） | camera_invuln › 演出：期間本來就無敵；結束（含略過）後補鏡頭追回＋0.2 秒；全程看英雄的演出不補 | `id` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 25%〔多人〕 |
| `cutscene.start` | 572（19） | arena › 首領場：首領房、bossReady 走到開戰（首領在場、AI 已開始） | `id` 一定有、`letterbox` 一定有、`seconds` 一定有、`shots` 一定有、`skippable` 一定有、`title` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 0.5%〔多人〕 |
| `cutscene.vote` | 2（2） | multi_hero › 過場略過：多人要每位站著的英雄都按才略過（顯示票數）；單人按了就略過 | `id` 一定有〔多人〕、`need` 一定有〔多人〕、`votes` 一定有〔多人〕、`heroId` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`tick` 一定有〔多人〕 |
| `death` | 6,281（1,219） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `boss` 一定有、`contentId` 一定有、`miniBoss` 一定有、`targetId` 一定有、`team` 一定有、`x` 一定有、`y` 一定有、`vanish` 0.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 19.4%〔多人〕 |
| `dodge` | 3,106（685） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `dir` 一定有、`distance` 一定有、`skillId` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `door.open` | 541（86） | arena › 空房間（預設＝空的波次）：只有英雄，還沒清房；走進去之後才算清完 | `section` 44.5%、`tutorial` 1.3%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 1.8%〔多人〕 |
| `door.seal` | 2,847（243） | arena › 空房間（預設＝空的波次）：只有英雄，還沒清房；走進去之後才算清完 | `doors` 19.1%、`section` 19.1%、`tutorial` 0.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `dreamRift.appear` | 5 | loop › 寂鐘原首領 → 一般出口按兩次 F → 第 2 週目：區域索引 4、暮穗林、重抽路線、縮放照 zi 4 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `dreamRift.confirm` | 1 | pivotlight_rooms › 入口：只有最後一區（tier 3）首領之後才有裂隙；兩次 F 進樞光庭（地圖 3 節點） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `dust.gain` | 944（250） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `amount` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 25.6%〔多人〕 |
| `encounter.start` | 2,840（243） | arena › 空房間（預設＝空的波次）：只有英雄，還沒清房；走進去之後才算清完 | `waves` 一定有、`section` 19.2%、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有 |
| `enemy.action` | 34,334（3,080） | arena › 首領場：首領房、bossReady 走到開戰（首領在場、AI 已開始） | `action` 一定有、`entityId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 9%〔多人〕 |
| `enemy.beamGrow` | 93 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `dir` 一定有、`entityId` 一定有、`from` 一定有、`seconds` 一定有、`to` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `enemy.blink` | 1,474（118） | coop_enemy_hits › 首領的全場判定：封印崩解的每一波，兩位不在安全圈裡的英雄都中 | `entityId` 一定有、`fromX` 一定有、`fromY` 一定有、`toX` 一定有、`toY` 一定有、`style` 67.4%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 8%〔多人〕 |
| `enemy.camo` | 96 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `entityId` 一定有、`on` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `enemy.charge` | 1,447（200） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `entityId` 一定有、`seconds` 一定有、`rage` 4.6%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 13.8%〔多人〕 |
| `enemy.dash` | 7,188（712） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `dir` 一定有、`entityId` 一定有、`boss` 14.4%、`x` 1.3%、`y` 1.3%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 9.9%〔多人〕 |
| `enemy.interrupt` | 1,048（55） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `action` 一定有、`entityId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 5.2%〔多人〕 |
| `enemy.jump` | 218（26） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `entityId` 一定有、`fromX` 一定有、`fromY` 一定有、`seconds` 一定有、`toX` 一定有、`toY` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 11.9%〔多人〕 |
| `enemy.land` | 2,825（234） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `x` 一定有、`y` 一定有、`entityId` 25.4%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 8.3%〔多人〕 |
| `enemy.rage` | 135（1） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `entityId` 一定有、`x` 54.8%、`y` 54.8%、`seconds` 45.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 0.7%〔多人〕 |
| `enemy.roarPulse` | 60 | zone_despair › 首領：普通難度只用 pool 0、困難用 pool 1（替換普攻）；招式依生命條件出現 | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `enemy.rush` | 8 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `ahead` 一定有、`dir` 一定有、`entityId` 一定有、`r` 一定有、`seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `enemy.stalk` | 43（5） | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `entityId` 一定有、`seconds` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 11.6%〔多人〕 |
| `enemy.summon` | 756（50） | flow › 首領勝利進入結算並清除續玩存檔 | `entityId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 6.6%〔多人〕 |
| `enemy.whirl` | 6 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `element` 一定有、`entityId` 一定有、`r` 一定有、`seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `enemy.whirlTick` | 96 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `element` 一定有、`entityId` 一定有、`r` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `essence.proc` | 481（10） | buff_fx › 每個看狀態的配方：事件發出後條件真的成立，增益結束後條件消失、特效收掉，全程每個項目最多一份 | `x` 一定有、`y` 一定有、`dir` 10%、`r` 6.4%、`seconds` 1.9%、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 2.1%〔多人〕 |
| `exit.confirm` | 6 | loop › 寂鐘原首領 → 一般出口按兩次 F → 第 2 週目：區域索引 4、暮穗林、重抽路線、縮放照 zi 4 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `exit.open` | 264（32） | arena › bossReady：until 換掉「準備好了」的條件、each 在檢查之前、keepAlive 補血；等不到就丟錯 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `exp.gain` | 6,984（2,658） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `amount` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 36.3%〔多人〕 |
| `gold.gain` | 2,890（516） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `amount` 一定有、`x` 一定有、`y` 一定有、`star` 3.1%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 16.1%〔多人〕 |
| `gold.lose` | 1 | stars_generic › 玻璃口袋：受傷失去持有金幣的 2%（至少 1），先扣本房間的再扣 run 的 | `amount` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `guidance.burst` | 3（1） | guidance_burst › 1 秒後炸開：圈內每位英雄都回復，圈外的不回復；越遠越晚 | `r` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `guidance.use` | 3 | lucid_dreams › 閃夢瓶：回復球不回血改給夢塵（特殊夢塵 ×0.4±10%）；指引祭壇改給夢塵（×1.2） | `heal` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `heal` | 1,527（101） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `amount` 一定有、`reason` 一定有、`targetId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 5.6%〔多人〕 |
| `hero.bossHeal` | 14（3） | boss_heal › 首領倒下 → 發 hero.bossHeal（療癒之花）、3 秒內慢慢補到滿血、最後只發一次 heal 數字 | `seconds` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hero.death` | 37（3） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 5.4%〔多人〕 |
| `hero.down` | 12（12） | coop_ally_effects › 魂燈：兩人各有一顆 → 誰受到致命傷害就消耗誰的那一顆，另一位的還在；被救的人不會倒地 | `byId` 一定有〔多人〕、`x` 一定有〔多人〕、`y` 一定有〔多人〕、`heroId` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`tick` 一定有〔多人〕 |
| `hero.levelUp` | 175（42） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `level` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hero.oneShotSave` | 24（12） | limbo › 深度 6：實際的首領戰（範圍／投射物攻擊）也會給迷惘 | `x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hero.pay` | 51（2） | cast_complete_order › 所有主動記憶：第一次命中不早於施放完成（castComplete） | `amount` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hero.rebuild` | 196（55） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hero.revive` | 5（5） | coop_rules › 復活：回到指定比例的生命、4 秒無敵、又能作戰 | `ratio` 一定有〔多人〕、`x` 一定有〔多人〕、`y` 一定有〔多人〕、`heroId` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`tick` 一定有〔多人〕 |
| `hero.spawn` | 4,672（91） | arena › 內容：共用一份（只建一次） | `x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hit` | 100,345（16,537） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `absorbed` 一定有、`amount` 一定有、`crit` 一定有、`dir` 一定有、`dmgType` 一定有、`dot` 一定有、`element` 一定有、`heavy` 一定有、`slot` 一定有、`sourceId` 一定有、`tag` 一定有、`targetId` 一定有、`targetTeam` 一定有、`x` 一定有、`y` 一定有、`targetType` 99.8%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 16.5%〔多人〕 |
| `hunter.buff` | 734 | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hunter.welcome` | 57 | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `waves` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hunter.welcomeDone` | 50 | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `ink.phantom` | 265 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `seconds` 一定有、`x` 一定有、`y` 一定有、`dir` 90.9%、`sourceId` 90.9%、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `ink.spear` | 5 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `ink.volley` | 53（20） | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `tx` 一定有、`ty` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 37.7%〔多人〕 |
| `ink.zone` | 645（24） | coop_enemy_hits › 持續的地面區域：站在同一個區域裡的兩位英雄，每一跳都各受一次傷 | `r` 一定有、`seconds` 一定有、`x` 一定有、`y` 一定有、`sourceId` 98.8%、`style` 98.8%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 3.7%〔多人〕 |
| `inkStrike.hit` | 4 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `r` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `item.buy` | 2（2） | coop_run › 商店每人一份：每位玩家有自己的貨架；A 買東西只扣 A 的金幣、只少 A 的貨，買到的東西保留給 A；錢不夠買不了；刷新只換自己的；存檔每人一份 | `id` 一定有〔多人〕、`price` 一定有〔多人〕、`x` 一定有〔多人〕、`y` 一定有〔多人〕、`heroId` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`subKind` 一定有〔多人〕、`tick` 一定有〔多人〕 |
| `item.dismantle` | 7 | flow › 手上拿技能（四槽全滿）：按 E 替換，舊技能掉地上；G 拆解成夢塵；重新整理後一致 | `gained` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `item.drop` | 126（31） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `id` 一定有、`x` 一定有、`y` 一定有、`unique` 72.2%、`claim` 24.6%〔多人〕、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 22.2%〔多人〕 |
| `item.pickup` | 120（26） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `held` 一定有、`merged` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 21.7%〔多人〕 |
| `item.sell` | 4 | flow › 編輯模式：拆解配裝中的精華與技能換夢塵；賣出只在商人房，換金幣 | `gained` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lampseer.stage` | 20（1） | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `entityId` 一定有、`stage` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 5%〔多人〕 |
| `lava.breath` | 5 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `entityId` 一定有、`seconds` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lava.chain` | 17（1） | miniboss_effects › 實戰 enemy.scorchtracker × unstable_explosive：單人與雙人（嚴格模式）各打 25 秒，特技與原本的招式都有放 | `fromId` 一定有、`toId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 5.9%〔多人〕 |
| `lava.ground` | 467（90） | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `r` 一定有、`seconds` 一定有、`skill` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 19.3%〔多人〕 |
| `lava.roar` | 10 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lava.shield` | 5 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `entityId` 一定有、`pillars` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lava.shieldBreak` | 1 | zone_lavaland › 首領 pool 0：重拳、踐踏、跳躍；生命 < 66.7% 召喚無敵柱（普通 2 根）→ 柱子全倒才解除無敵；< 33.3% 噴火 | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `link.warp` | 5 | sp_baseline › hero_emberanvil_hushbell：逐 tick 與凍結的基準一致 | `fromX` 一定有、`fromY` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `loadout.change` | 188（54） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 28.7%〔多人〕 |
| `loadout.denied` | 6（3） | coop_run › 首領之魂：每人各升級一次（不能用兩次）；全部站著的人都用過才爆發一次，金幣夢塵每人一份；倒地的人不擋爆發 | `reason` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 50%〔多人〕 |
| `lucid.levelUp` | 2 | lucid_dreams › 至暗衝動：怪物的範圍攻擊打到別的怪物；怪物殺了怪物就升級（135% 基礎生命、+25% AD、回滿） | `entityId` 一定有、`level` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lucid.lifeline` | 5（2） | coop_run › 清醒夢作用在每位英雄：魚鱗各算各的（被打的人才累積、才扣最大生命）並各自存檔；虛命繩清房後兩人都回復 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lucid.marsh` | 3 | lucid_dreams › 宿命沼：每區第一個房間有苦難之種（3 個選項：強／極強、中、弱，一個本區限定）；清房後選一個 → 懲罰與獎勵；選完才能離開；本區懲罰在下一區清掉 | `curse` 一定有、`dust` 一定有、`gold` 一定有、`hpCost` 一定有、`id` 一定有、`jackpot` 一定有、`node` 一定有、`option` 一定有、`strength` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有 |
| `lucid.scales` | 66（1） | coop_run › 清醒夢作用在每位英雄：魚鱗各算各的（被打的人才累積、才扣最大生命）並各自存檔；虛命繩清房後兩人都回復 | `amount` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 1.5%〔多人〕 |
| `lucid.whispers` | 1 | lucid_dreams › 無害低語：出生完的首領失去不可阻擋、生命 +15%、AD +10%、韌性 50（暈眩 ÷1.5）；被控場 7 次以上 → 1.35 秒後用 14% 生命換一層堅殼護盾 | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lucid.whispersAnger` | 1 | lucid_dreams › 無害低語：出生完的首領失去不可阻擋、生命 +15%、AD +10%、韌性 50（暈眩 ÷1.5）；被控場 7 次以上 → 1.35 秒後用 14% 生命換一層堅殼護盾 | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mark` | 915 | flow › 戰鬥中換裝：交換技能後繼續打，被動、精華延遲效果與傷害都正常 | `targetId` 一定有、`stacks` 97.4%、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `marks.refill` | 201（37） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `miniboss.bleed` | 307（230） | miniboss_effects › 血棘：1.75 秒後蓄力 1.5 秒（不能出招）→ 放完呆 1.5 秒； 長出至少 3 根主刺，其中一根追英雄；3 秒後命中 1.8 AP 並流血（4 秒共最大生命 30%）；爆開後彈出 3 根小刺（夢魘 4 根） | `seconds` 一定有、`targetId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 74.9%〔多人〕 |
| `miniboss.cast` | 902（424） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `effect` 一定有、`entityId` 一定有、`phase` 一定有、`x` 一定有、`y` 一定有、`seconds` 60.2%、`r` 15.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 47%〔多人〕 |
| `miniboss.orb` | 5,452（2,530） | miniboss_effects › 通用加成：技能急速 +50 只縮短普攻以外的招式（個別再加：燼角伏獸共 150、囊砲重獸共 130）；決策每 0.25 秒；棘足的衝鋒用掉第一格就開始冷卻、冷卻完一次補滿 3 格 | `entityId` 一定有、`seconds` 一定有、`tx` 一定有、`ty` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 46.4%〔多人〕 |
| `miniboss.spawn` | 279（127） | arena › 區域敵人場：指定的敵人走進去才出來；可以是小頭目、可以一次好幾隻 | `contentId` 一定有、`effect` 一定有、`entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 0.4%〔多人〕 |
| `miniboss.thornFly` | 1,299（594） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `seconds` 一定有、`tx` 一定有、`ty` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 45.7%〔多人〕 |
| `miniboss.zone` | 243（114） | flow › 首領勝利進入結算並清除續玩存檔 | `areaId` 一定有、`r` 一定有、`seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 46.9%〔多人〕 |
| `mirage.apply` | 158 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `entityId` 一定有、`skin` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.break` | 40 | limbo › 決定性：深度 5（宿命沼以外的 5 個惡清醒夢）機器人跑兩次完全相同；比夢魘難 | `dir` 一定有、`entityId` 一定有、`skin` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.charge` | 78 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `entityId` 一定有、`r` 一定有、`seconds` 一定有、`skin` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.delusionIgnored` | 3 | mirage_skin › 清明之星：擋下第一次迷惘（0.55 秒內的也擋），冷卻 15 秒後再擋一次；沒裝星照常 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.delusional` | 74 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `first` 一定有、`stacks` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.healReduced` | 7 | curses › 永劫：永久迷惘 90 層，治療 −90%；幻膚的迷惘也不會讓它變成有時限；解除後拿掉 | `stacks` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.heroStun` | 73 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.missile` | 395 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `entityId` 一定有、`seconds` 一定有、`skin` 一定有、`tx` 一定有、`ty` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.protect` | 115 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `entityId` 一定有、`sourceId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.protectedHit` | 98 | mirage_skin › 聖庇：5.5 格內的其他怪物得到庇護（免疫傷害，連線）；聖庇的護盾破了 → 庇護解除 | `entityId` 一定有、`sourceId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.shieldBreak` | 1 | mirage_skin › 碎岳：英雄在 6.5 格內時停下踩出長條震波；打中英雄擊退 2 格、有護盾就整個打碎並暈眩 0.75 秒 | `amount` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.silenced` | 69 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.stomp` | 91 | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `dir` 一定有、`entityId` 一定有、`seconds` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `orb.drop` | 153（27） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `entityId` 一定有、`regen` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 15%〔多人〕 |
| `orb.expire` | 5（1） | net_snapshot › hero_mosswhisper_windmast：一路套差異＝房主的狀態（每 2 tick 一份） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `orb.pickup` | 122（23） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `parry` | 20 | replay › riposte_route_seed7：重播與基準一致（房間順序、關鍵事件、存檔） | `blades` 一定有、`dir` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `pip` | 16,056（2,148） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `pips` 一定有、`targetId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 13.4%〔多人〕 |
| `primusDoor.knock` | 1 | pivotlight_rooms › 入口：只有最後一區（tier 3）首領之後才有裂隙；兩次 F 進樞光庭（地圖 3 節點） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `projectile.end` | 35,892（7,699） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `projId` 一定有、`reason` 一定有、`style` 一定有、`team` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 21.5%〔多人〕 |
| `projectile.spawn` | 36,809（7,975） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `dir` 一定有、`projId` 一定有、`style` 一定有、`team` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 21.7%〔多人〕 |
| `prop.break` | 244（47） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `dust` 一定有、`gold` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 19.3%〔多人〕 |
| `resolve.end` | 140（31） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.ambushShot` | 17 | room_mods › 結構房（遙憶、伏擊、純夢、憎恨、末日之口、星塵、扭曲、亂時、逆印）機器人都能清房走出去 | `tx` 一定有、`ty` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.artifact` | 1 | pivotlight_rooms › 入口：只有最後一區（tier 3）首領之後才有裂隙；兩次 F 進樞光庭（地圖 3 節點） | `curse` 一定有、`dust` 一定有、`gold` 一定有、`hpCost` 一定有、`id` 一定有、`jackpot` 一定有、`node` 一定有、`option` 一定有、`strength` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有 |
| `rmm.ascend` | 1 | room_mods › 編輯面板「升級」：末日之口／昇華／命運祭壇鎖到清房；清房後經 session.edit 生效，換上的記憶照常施放 | `cost` 一定有、`event` 一定有、`from` 一定有、`ok` 一定有、`to` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.chaos` | 1 | room_mods › 遙憶：幻影打不到；打碎夢魘之石清房 → 腐化混沌選一個 → 屬性跨房保留、存檔讀檔後還在 | `curse` 一定有、`dust` 一定有、`gold` 一定有、`hpCost` 一定有、`id` 一定有、`jackpot` 一定有、`node` 一定有、`option` 一定有、`strength` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有 |
| `rmm.curseLifted` | 2 | curses › 淨域（規格 Ai_E_MassCleanse）：身上的詛咒全部解除（run 層移除並提示） | `id` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.destinyReroll` | 1 | room_mods › 編輯面板「升級」：末日之口／昇華／命運祭壇鎖到清房；清房後經 session.edit 生效，換上的記憶照常施放 | `cost` 一定有、`destroyed` 一定有、`event` 一定有、`offer` 一定有、`ok` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.disintegrate` | 3 | room_mods › 崩解祭壇：付 25% 生命換金幣，第二次 40%；重打此房不退回生命 | `curse` 一定有、`dust` 一定有、`gold` 一定有、`hpCost` 一定有、`id` 一定有、`jackpot` 一定有、`node` 一定有、`option` 一定有、`strength` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有 |
| `rmm.dreamBurst` | 14 | room_mods › 結構房（遙憶、伏擊、純夢、憎恨、末日之口、星塵、扭曲、亂時、逆印）機器人都能清房走出去 | `big` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.hunterArrive` | 17 | room_mods › 結構房（遙憶、伏擊、純夢、憎恨、末日之口、星塵、扭曲、亂時、逆印）機器人都能清房走出去 | `id` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.mawUpgrade` | 1 | room_mods › 編輯面板「升級」：末日之口／昇華／命運祭壇鎖到清房；清房後經 session.edit 生效，換上的記憶照常施放 | `cost` 一定有、`destroyed` 一定有、`event` 一定有、`ok` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.pot` | 1 | room_mods › 貪婪之壺：給金幣；下一個普通戰鬥房變成強敵試煉（最後一波 2 隻小頭目） | `curse` 一定有、`dust` 一定有、`gold` 一定有、`hpCost` 一定有、`id` 一定有、`jackpot` 一定有、`node` 一定有、`option` 一定有、`strength` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有 |
| `rmm.spawnerBroken` | 1 | room_mods › 結構房（遙憶、伏擊、純夢、憎恨、末日之口、星塵、扭曲、亂時、逆印）機器人都能清房走出去 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.stardust` | 685（9） | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 1.3%〔多人〕 |
| `rmm.starfall` | 1,863（37） | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `r` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 2%〔多人〕 |
| `rmm.stoneBroken` | 2 | room_mods › 結構房（遙憶、伏擊、純夢、憎恨、末日之口、星塵、扭曲、亂時、逆印）機器人都能清房走出去 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.warp` | 62 | mirage_skin › 困難整局可重播：錄製 → 重播（含遭遇中重新整理讀檔）房間雜湊與存檔雜湊一致，且真的出現幻膚 | `d` 一定有、`dir` 一定有、`id` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `room.clear` | 293（37） | arena › 空房間（預設＝空的波次）：只有英雄，還沒清房；走進去之後才算清完 | `altar` 一定有、`boss` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 3.4%〔多人〕 |
| `room.enter` | 3,732（708） | arena › 內容：共用一份（只建一次） | `h` 一定有、`nodeType` 一定有、`roomId` 一定有、`w` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `section.clear` | 241（49） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `left` 一定有、`section` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `shield` | 9,413（1,237） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `amount` 99.8%、`targetId` 99.8%、`x` 0.2%、`y` 0.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 13.1%〔多人〕 |
| `shop.refresh` | 2（1） | coop_run › 商店每人一份：每位玩家有自己的貨架；A 買東西只扣 A 的金幣、只少 A 的貨，買到的東西保留給 A；錢不夠買不了；刷新只換自己的；存檔每人一份 | `left` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 50%〔多人〕 |
| `shot` | 4,487（1,730） | buff_fx › 每個看狀態的配方：事件發出後條件真的成立，增益結束後條件消失、特效收掉，全程每個項目最多一份 | `crit` 一定有、`dir` 一定有、`empowered` 一定有、`extra` 一定有、`style` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `shrine.appear` | 137（13） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `type` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 9.5%〔多人〕 |
| `shrine.use` | 108（18） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `type` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 16.7%〔多人〕 |
| `skill.fx` | 25,240（5,999） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `phase` 一定有、`skillId` 一定有、`shape` 59.5%、`x` 41.7%、`y` 41.7%、`dir` 24.7%、`seconds` 22.5%、`quiet` 19.5%、`distance` 7.5%、`summonId` 5.5%、`stacks` 3.2%、`length` 2.6%、`targetId` 2%、`secondary` 1.7%、`inner` 1.5%、`form` 1%、`stage` 0.9%、`power` 0.6%、`halfArc` 0.5%、`r` 0.2%、`crit` 0.1%、`heavy` 0.1%、`count` 0.1%、`index` 0.1%、`charge` 0.1%、`tx` 0.1%、`ty` 0.1%、`physical` 0%、`empowered` 0%、`reveal` 0%、`centerX` 0%、`centerY` 0%、`entityId` 0%、`squash` 0%、`success` 0%、`variant` 0%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 23.8%〔多人〕 |
| `soul.appear` | 4（4） | coop_rules › 遺魂：房間清完後出現在祭壇旁；站著的隊友在旁邊按 F → 滿血救起；倒地未滿 1 秒不會出現 | `entityId` 一定有〔多人〕、`x` 一定有〔多人〕、`y` 一定有〔多人〕、`heroId` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`tick` 一定有〔多人〕 |
| `soul.use` | 2（2） | coop_rules › 遺魂：房間清完後出現在祭壇旁；站著的隊友在旁邊按 F → 滿血救起；倒地未滿 1 秒不會出現 | `byId` 一定有〔多人〕、`x` 一定有〔多人〕、`y` 一定有〔多人〕、`heroId` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`tick` 一定有〔多人〕 |
| `spawn` | 12,103（1,540） | arena › placeEnemy：在英雄旁邊放一隻敵人（木樁） | `boss` 一定有、`contentId` 一定有、`elite` 一定有、`entityId` 一定有、`miniBoss` 一定有、`spawnTicks` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 0.4%〔多人〕 |
| `spawn.done` | 11,473（1,424） | arena › 技能測試場：配裝正確、三隻敵人已經出來、暖身完成（130 tick、已封門） | `entityId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 12.4%〔多人〕 |
| `spin.end` | 7（1） | flow › 戰鬥中換裝：交換技能後繼續打，被動、精華延遲效果與傷害都正常 | `heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `spin.tick` | 41（10） | cast_complete_order › 所有主動記憶：第一次命中不早於施放完成（castComplete） | `r` 一定有、`ry` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `stagger` | 90（8） | multi_hero › 嚴格模式掃過每個區域的戰鬥房（兩位機器人，各 30 秒）：沒有任何地方讀了「沒指定的英雄」 | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 8.9%〔多人〕 |
| `status` | 16,930（3,100） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `on` 一定有、`status` 一定有、`targetId` 一定有、`stacks` 33.4%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 18.3%〔多人〕 |
| `summon.spawn` | 170（44） | cast_complete_order › 所有主動記憶：第一次命中不早於施放完成（castComplete） | `contentId` 一定有、`entityId` 一定有、`x` 一定有、`y` 一定有、`teleport` 1.8%、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 25.9%〔多人〕 |
| `swing` | 8,162（1,038） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `arcDeg` 一定有、`dir` 一定有、`heavy` 一定有、`index` 一定有、`range` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `swing.resolve` | 7,935（1,013） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `dir` 一定有、`hits` 一定有、`index` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `telegraph` | 84,717（8,574） | arena › 首領場：首領房、bossReady 走到開戰（首領在場、AI 已開始） | `areaId` 一定有、`clock` 一定有、`hitTick` 一定有、`shape` 一定有、`startTick` 一定有、`style` 一定有、`sourceId` 99.9%、`element` 98.1%、`team` 98.1%、`beam` 1.2%、`zone` 0.5%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 10.1%〔多人〕 |
| `telegraph.cancel` | 23,946（2,047） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `areaId` 一定有、`expired` 80.5%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 8.5%〔多人〕 |
| `telegraph.move` | 72,864（33,962） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `areaId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 46.6%〔多人〕 |
| `thrust` | 1,283（191） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `dir` 一定有、`hits` 一定有、`length` 一定有、`width` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `travel.cancel` | 2（2） | coop_run › 過房提案（帶目的地）：在出口按 F 的人選下一個房間 → 倒數 6 秒全隊直接前往；全員準備＝0.4 秒後走；按 G 取消；換目的地＝換提案；手上有物品要等；不合法的節點被拒絕 | `by` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`tick` 一定有〔多人〕、`heroId` 50%〔多人〕 |
| `travel.go` | 29（29） | coop_run › 多人 session：不碰單人的續玩存檔（用自己的 key） | `by` 一定有〔多人〕、`dest` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`tick` 一定有〔多人〕 |
| `travel.propose` | 32（32） | coop_run › 多人 session：不碰單人的續玩存檔（用自己的 key） | `by` 一定有〔多人〕、`dest` 一定有〔多人〕、`seconds` 一定有〔多人〕、`heroId` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`tick` 一定有〔多人〕 |
| `travel.ready` | 23（23） | coop_run › 多人 session：不碰單人的續玩存檔（用自己的 key） | `by` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`tick` 一定有〔多人〕 |
| `trioath.ending` | 26（6） | oath_flow › 致死轉階：重刃→術式、術式→雙刃設生命 1；轉換中致死只設 1 不再轉；雙刃相是真正死亡 | `stage` 一定有、`seconds` 15.4%、`x` 15.4%、`y` 15.4%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 23.1%〔多人〕 |
| `tutorial.lessonDone` | 2 | tutorial_lessons › 記憶課程：祭壇 → 撿起進空槽 → 施放 → 編輯互換 → 槽滿拿在手上 → 放進槽（舊的掉地上）→ G 拆解 | `lesson` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `tutorial.statue` | 3 | hunted_rooms › M6：教學房入口 session.startTutorial——不寫存檔、腳本跑完走進裂隙回標題 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `tutorial.step` | 40 | hunted_rooms › M6：教學房入口 session.startTutorial——不寫存檔、腳本跑完走進裂隙回標題 | `prompt` 一定有、`stage` 一定有、`lesson` 45%、`step` 45%、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `vanguard.finish` | 41 | fx_round2 › 畫面快取：同一格、同樣的選項只算一次；選項不同、時間換格才重算；亮度不算、種子收成 3 種 | `targetId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `wave.start` | 3,026（364） | arena › 技能測試場：配裝正確、三隻敵人已經出來、暖身完成（130 tick、已封門） | `count` 一定有、`index` 一定有、`total` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `well.hint` | 3（3） | coop_run › 首領之魂：每人各升級一次（不能用兩次）；全部站著的人都用過才爆發一次，金幣夢塵每人一份；倒地的人不擋爆發 | `x` 一定有〔多人〕、`y` 一定有〔多人〕、`heroId` 一定有〔多人〕、`kind` 一定有〔多人〕、`seq` 一定有〔多人〕、`tick` 一定有〔多人〕 |
| `windTrail` | 8,776（3,921） | fx_snapshot › 解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人） | `dir` 一定有、`length` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 44.7%〔多人〕 |

## 原始碼裡有、整套測試沒發出過

不算錯（有些要很特定的情境才會發生），#23 的目錄照樣要收；#24 寫欄位時要讀原始碼補（下面附原始碼字面寫出的欄位）。

- `anitya.pray`（`src/run/session.js`；字面欄位：x, y, count, need, challenge）
- `boss.partnerDown`（`src/sim/combat.js`；字面欄位：x, y, survivorId）
- `cat.pet`（`src/run/session.js`；字面欄位：x, y, gained）
- `gold.spend`（`src/sim/batches/memories_rare_b_legendary.js`；字面欄位：x, y, amount）
- `rmm.devoured`（名稱是算出來的）
- `rmm.dust`（名稱是算出來的）
- `rmm.dustLoss`（名稱是算出來的）
- `rmm.gold`（名稱是算出來的）
- `rmm.goldLoss`（名稱是算出來的）
- `rmm.hatredChoose`（名稱是算出來的）
- `rmm.identity`（名稱是算出來的）
- `rmm.open`（名稱是算出來的）
- `rmm.stash`（名稱是算出來的）
- `rmm.strayMemory`（名稱是算出來的）
- `rmm.use`（名稱是算出來的）
- `smallSoul.gain`（`src/run/session.js`；字面欄位：x, y, stacks）
- `smallSoul.hit`（`src/sim/room_mods.js`；字面欄位：x, y, i）
- `wall.slam`（`src/sim/skills/common_skills.js`；字面欄位：x, y）
