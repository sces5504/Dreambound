# 事件盤點（自動產生）

> `node tools/event_inventory.mjs --observe` 產生，不要手改。拿來對事件目錄（`src/sim/event_catalog.js`）：目錄沒涵蓋的名稱或欄位、「一定有／有時有」寫得對不對。
> 觀察＝整套測試（1392 個測試通過、0 個失敗）期間每個真的被發出的事件；欄位是**發出之後**的樣子（事件名稱在 `kind`，資料裡原本的 `kind` 在 `subKind`，另有 `seq`、`tick`，多人時自動加 `heroId`）。

## 數字

- 發出位置 704 處（`src/sim` 649、`src/run` 55）
- 字面名稱 193 個；名稱是算出來的 6 處，可能產生 26 個名稱，其中 19 個只從那裡來；合計 212 個名稱
- 整套測試發出過 194 個名稱、共 720,099 筆事件（多人世界裡 124,867 筆）
- 原始碼裡有、整套測試沒發出過：18 個（見最後一節）
- 發出過、原始碼掃描找不到的：無

## 名稱是算出來的

| 位置 | 運算式 | 可能產生的名稱 |
|---|---|---|
| `src/sim/batches/zone_despair_boss_hard.js:208` | `i % 4 === 0 ? "boss.land" : "enemy.land"` | `boss.land`、`enemy.land` |
| `src/sim/curses.js:100` | `gold ? "rmm.goldLoss" : "rmm.dustLoss"` | `rmm.goldLoss`＊、`rmm.dustLoss`＊ |
| `src/sim/tutorial.js:55` | `closed ? "door.seal" : "door.open"` | `door.seal`、`door.open` |
| `src/run/session.js:176` | `op.type === "sell" ? "item.sell" : "item.dismantle"` | `item.sell`、`item.dismantle` |
| `src/run/session.js:177` | `r.event` | `rmm.chaos`＊、`lucid.marsh`＊、`rmm.hatredChoose`＊、`rmm.identity`＊、`rmm.pot`＊、`rmm.disintegrate`＊、`rmm.stash`＊、`item.drop`、`rmm.strayMemory`＊、`rmm.open`＊、`rmm.artifact`＊、`rmm.gold`＊、`rmm.dust`＊、`rmm.devoured`＊、`rmm.mawUpgrade`＊、`rmm.ascend`＊、`rmm.destinyReroll`＊ |
| `src/run/session.js:1011` | `r.event ?? "rmm.use"` | `rmm.use`＊、`rmm.chaos`＊、`lucid.marsh`＊、`rmm.hatredChoose`＊、`rmm.identity`＊、`rmm.pot`＊、`rmm.disintegrate`＊、`rmm.stash`＊、`item.drop`、`rmm.strayMemory`＊、`rmm.open`＊、`rmm.artifact`＊、`rmm.gold`＊、`rmm.dust`＊、`rmm.devoured`＊、`rmm.mawUpgrade`＊、`rmm.ascend`＊、`rmm.destinyReroll`＊ |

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
| `area.hit` | 70,332（6,263） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `areaId` 一定有、`shape` 一定有、`style` 一定有、`tag` 一定有、`team` 一定有、`element` 94.8%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 8.9%〔多人〕 |
| `beast.bite` | 309（210） | coop_enemy_hits › 抓咬：燼角伏獸撲過來時，撲到的兩位英雄都被抓住、暈眩，每一口兩位都咬到 | `big` 一定有、`dir` 一定有、`entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 68%〔多人〕 |
| `beast.grab` | 120（38） | coop_enemy_hits › 抓咬：燼角伏獸撲過來時，撲到的兩位英雄都被抓住、暈眩，每一口兩位都咬到 | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 31.7%〔多人〕 |
| `block` | 66 | cast_complete_order › 所有主動記憶：第一次命中不早於施放完成（castComplete） | `dir` 一定有、`x` 一定有、`y` 一定有、`entityId` 66.7%、`first` 65.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 65.2% |
| `bomb.explode` | 1,390（167） | buff_fx › 每個看狀態的配方：事件發出後條件真的成立，增益結束後條件消失、特效收掉，全程每個項目最多一份 | `r` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 12%〔多人〕 |
| `bomb.throw` | 408（246） | buff_fx › 每個看狀態的配方：事件發出後條件真的成立，增益結束後條件消失、特效收掉，全程每個項目最多一份 | `fromX` 一定有、`fromY` 一定有、`seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 60.3%〔多人〕 |
| `boss.beam` | 95 | combat › 首領（困難難度）：困難池（召喚、直線波、追蹤踩踏、低血特殊攻擊） | `dir` 一定有、`length` 一定有、`x` 一定有、`y` 一定有、`laneId` 96.8%、`seconds` 96.8%、`entityId` 3.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `boss.blades` | 10 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `count` 一定有、`entityId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `boss.blink` | 191（3） | combat › 首領（普通難度）：只用普通池，每次命中都有足夠早的預警 | `entityId` 一定有、`fromX` 一定有、`fromY` 一定有、`toX` 一定有、`toY` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 1.6%〔多人〕 |
| `boss.burst` | 125（5） | combat › 首領（普通難度）：只用普通池，每次命中都有足夠早的預警 | `count` 一定有、`entityId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 4%〔多人〕 |
| `boss.charge` | 2,379（10） | combat › 首領（普通難度）：只用普通池，每次命中都有足夠早的預警 | `entityId` 一定有、`seconds` 一定有、`move` 2%、`x` 0.4%、`y` 0.4%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 0.4%〔多人〕 |
| `boss.intro` | 473（15） | arena › 首領場：首領房、bossReady 走到開戰（首領在場、AI 已開始） | `contentId` 一定有、`entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `boss.jump` | 643（9） | arena › 首領場：首領房、bossReady 走到開戰（首領在場、AI 已開始） | `entityId` 一定有、`toX` 4.2%、`toY` 4.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 1.4%〔多人〕 |
| `boss.land` | 664（4） | combat › 首領（困難難度）：困難池（召喚、直線波、追蹤踩踏、低血特殊攻擊） | `x` 一定有、`y` 一定有、`entityId` 14.9%、`wallStun` 5.7%、`shieldBreak` 0.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 0.6%〔多人〕 |
| `boss.mark` | 64（2） | combat › 首領（困難難度）：困難池（召喚、直線波、追蹤踩踏、低血特殊攻擊） | `seconds` 一定有、`targetId` 一定有、`entityId` 42.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 3.1%〔多人〕 |
| `boss.phase` | 32（1） | coop_enemy_hits › 首領的全場判定：封印崩解的每一波，兩位不在安全圈裡的英雄都中 | `entityId` 一定有、`rage` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 3.1%〔多人〕 |
| `boss.roar` | 33（1） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 3%〔多人〕 |
| `boss.sealStrike` | 131（6） | coop_enemy_hits › 首領的全場判定：封印崩解的每一波，兩位不在安全圈裡的英雄都中 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 4.6%〔多人〕 |
| `boss.sealWave` | 16（4） | coop_enemy_hits › 首領的全場判定：封印崩解的每一波，兩位不在安全圈裡的英雄都中 | `circles` 一定有、`entityId` 一定有、`seconds` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 25%〔多人〕 |
| `boss.sweep` | 184（5） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`length` 一定有、`seconds` 一定有、`start` 一定有、`sweep` 一定有、`width` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 2.7%〔多人〕 |
| `boss.ultimate` | 2,925（11） | coop_enemy_hits › 首領的全場判定：封印崩解的每一波，兩位不在安全圈裡的英雄都中 | `entityId` 2.1%、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 0.4%〔多人〕 |
| `bossSoul.burst` | 4（3） | coop_run › 首領之魂：每人各升級一次（不能用兩次）；全部站著的人都用過才爆發一次，金幣夢塵每人一份；倒地的人不擋爆發 | `dust` 一定有、`gold` 一定有、`upgraded` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `bossSoul.take` | 6（5） | coop_run › 首領之魂：每人各升級一次（不能用兩次）；全部站著的人都用過才爆發一次，金幣夢塵每人一份；倒地的人不擋爆發 | `upgraded` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `camera.cue` | 356（9） | camera_invuln › 推鏡看遠處的首領：鏡頭離開（0.1 秒）後無敵到 推鏡秒數＋鏡頭追回＋0.2 秒，之後恢復 | `focus` 一定有、`seconds` 一定有、`zoom` 一定有、`shape` 2.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 2.5%〔多人〕 |
| `cast` | 5,357（1,071） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `skill` 一定有、`x` 一定有、`y` 一定有、`dir` 92.4%、`distance` 20.3%、`targetId` 5.5%、`duration` 4.1%、`stage` 3.6%、`physical` 0.2%、`seconds` 0.2%、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `chain` | 10 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `points` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `chaos.appear` | 17（4） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 23.5%〔多人〕 |
| `coop.give` | 4（3） | coop_run › 給隊友金幣／夢塵：從自己扣、加到隊友；不能給自己、不能超過自己有的、不能是負數或小數；世界上留一個事件；單人沒有這個操作 | `amount` 一定有、`currency` 一定有、`from` 一定有、`to` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `curse.anchorDrop` | 18（2） | coop_run › 詛咒作用在每位英雄：屬性類兩人都吃；心錨每人一個；靜夜只封施放的人；淡憶各封各的；詛咒解除後兩人的英雄都重建 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 11.1%〔多人〕 |
| `curse.anchorSnap` | 11 | curses › 心錨：1.25 秒後落錨；離錨超過 5.7 格 → 失去目前生命 18%（無敵中也會）、緩速，1.25 秒後再落錨 | `ax` 一定有、`ay` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `curse.seal` | 20（2） | coop_run › 詛咒作用在每位英雄：屬性類兩人都吃；心錨每人一個；靜夜只封施放的人；淡憶各封各的；詛咒解除後兩人的英雄都重建 | `seconds` 一定有、`slot` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 10%〔多人〕 |
| `curse.silence` | 4（1） | coop_run › 詛咒作用在每位英雄：屬性類兩人都吃；心錨每人一個；靜夜只封施放的人；淡憶各封各的；詛咒解除後兩人的英雄都重建 | `seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 25%〔多人〕 |
| `curse.sleepwalk` | 4 | curses › 夢遊：戰鬥中約每 3 秒（極）自動施放一個能用的技能；不在戰鬥不會 | `slot` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `curse.smite` | 13 | curses › 誘夢病：戰鬥中 2–4 秒（極）在預測位置降下光擊，1.25 秒後命中，傷害＝最大生命 35%、光元素；不在戰鬥不會降 | `r` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `curse.zap` | 20 | curses › 帶電：受傷暈眩 1 秒（重），1.75 秒內不再暈 | `seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `cutscene.end` | 580（18） | arena › 首領場：首領房、bossReady 走到開戰（首領在場、AI 已開始） | `id` 一定有、`skipped` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 3.1%〔多人〕 |
| `cutscene.skip` | 5（1） | camera_invuln › 演出：期間本來就無敵；結束（含略過）後補鏡頭追回＋0.2 秒；全程看英雄的演出不補 | `id` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 20%〔多人〕 |
| `cutscene.start` | 587（19） | arena › 首領場：首領房、bossReady 走到開戰（首領在場、AI 已開始） | `id` 一定有、`letterbox` 一定有、`seconds` 一定有、`shots` 一定有、`skippable` 一定有、`title` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 0.5%〔多人〕 |
| `cutscene.vote` | 3（2） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `id` 一定有、`need` 一定有、`votes` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `death` | 7,418（1,219） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `boss` 一定有、`contentId` 一定有、`miniBoss` 一定有、`targetId` 一定有、`team` 一定有、`x` 一定有、`y` 一定有、`vanish` 0.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 16.4%〔多人〕 |
| `dodge` | 3,739（685） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `dir` 一定有、`distance` 一定有、`skillId` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `door.open` | 637（86） | arena › 空房間（預設＝空的波次）：只有英雄，還沒清房；走進去之後才算清完 | `section` 45.7%、`tutorial` 1.1%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 1.6%〔多人〕 |
| `door.seal` | 3,038（243） | arena › 空房間（預設＝空的波次）：只有英雄，還沒清房；走進去之後才算清完 | `doors` 21.5%、`section` 21.5%、`tutorial` 0.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `dreamRift.appear` | 6 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `dreamRift.confirm` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `dust.gain` | 1,141（250） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `amount` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 21.2%〔多人〕 |
| `encounter.start` | 3,031（243） | arena › 空房間（預設＝空的波次）：只有英雄，還沒清房；走進去之後才算清完 | `waves` 一定有、`section` 21.6%、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有 |
| `enemy.action` | 36,779（3,080） | arena › 首領場：首領房、bossReady 走到開戰（首領在場、AI 已開始） | `action` 一定有、`entityId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 8.4%〔多人〕 |
| `enemy.beamGrow` | 105 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `dir` 一定有、`entityId` 一定有、`from` 一定有、`seconds` 一定有、`to` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `enemy.blink` | 1,758（118） | coop_enemy_hits › 首領的全場判定：封印崩解的每一波，兩位不在安全圈裡的英雄都中 | `entityId` 一定有、`fromX` 一定有、`fromY` 一定有、`toX` 一定有、`toY` 一定有、`style` 71.6%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 6.7%〔多人〕 |
| `enemy.camo` | 114 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`on` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `enemy.charge` | 1,499（200） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `entityId` 一定有、`seconds` 一定有、`rage` 4.5%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 13.3%〔多人〕 |
| `enemy.dash` | 7,711（712） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `dir` 一定有、`entityId` 一定有、`boss` 14.1%、`x` 1.4%、`y` 1.4%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 9.2%〔多人〕 |
| `enemy.interrupt` | 1,265（55） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `action` 一定有、`entityId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 4.3%〔多人〕 |
| `enemy.jump` | 247（26） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `entityId` 一定有、`fromX` 一定有、`fromY` 一定有、`seconds` 一定有、`toX` 一定有、`toY` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 10.5%〔多人〕 |
| `enemy.land` | 3,158（234） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `x` 一定有、`y` 一定有、`entityId` 27.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 7.4%〔多人〕 |
| `enemy.rage` | 139（1） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `entityId` 一定有、`x` 54.7%、`y` 54.7%、`seconds` 45.3%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 0.7%〔多人〕 |
| `enemy.roarPulse` | 61 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `enemy.rush` | 9 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `ahead` 一定有、`dir` 一定有、`entityId` 一定有、`r` 一定有、`seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `enemy.stalk` | 71（5） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`seconds` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 7%〔多人〕 |
| `enemy.summon` | 852（50） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 5.9%〔多人〕 |
| `enemy.whirl` | 6 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `element` 一定有、`entityId` 一定有、`r` 一定有、`seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `enemy.whirlTick` | 96 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `element` 一定有、`entityId` 一定有、`r` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `essence.proc` | 481（10） | buff_fx › 每個看狀態的配方：事件發出後條件真的成立，增益結束後條件消失、特效收掉，全程每個項目最多一份 | `x` 一定有、`y` 一定有、`dir` 10%、`r` 6.4%、`seconds` 1.9%、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 2.1%〔多人〕 |
| `exit.confirm` | 7 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `exit.open` | 312（33） | arena › bossReady：until 換掉「準備好了」的條件、each 在檢查之前、keepAlive 補血；等不到就丟錯 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 0.3%〔多人〕 |
| `exp.gain` | 8,074（2,658） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `amount` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 31.4%〔多人〕 |
| `gold.gain` | 3,519（516） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `amount` 一定有、`x` 一定有、`y` 一定有、`star` 2.6%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 13.2%〔多人〕 |
| `gold.lose` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `amount` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `guidance.burst` | 4（1） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `r` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `guidance.use` | 4 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `heal` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `heal` | 1,721（101） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `amount` 一定有、`reason` 一定有、`targetId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 4.9%〔多人〕 |
| `hero.bossHeal` | 15（3） | boss_heal › 首領倒下 → 發 hero.bossHeal（療癒之花）、3 秒內慢慢補到滿血、最後只發一次 heal 數字 | `seconds` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hero.death` | 42（3） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 4.8%〔多人〕 |
| `hero.down` | 13（12） | coop_ally_effects › 魂燈：兩人各有一顆 → 誰受到致命傷害就消耗誰的那一顆，另一位的還在；被救的人不會倒地 | `byId` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hero.levelUp` | 213（42） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `level` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hero.oneShotSave` | 25（12） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hero.pay` | 51（2） | cast_complete_order › 所有主動記憶：第一次命中不早於施放完成（castComplete） | `amount` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hero.rebuild` | 220（55） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hero.revive` | 6（5） | coop_rules › 復活：回到指定比例的生命、4 秒無敵、又能作戰 | `ratio` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hero.spawn` | 4,858（91） | arena › 內容：共用一份（只建一次） | `x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hit` | 109,786（16,537） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `absorbed` 一定有、`amount` 一定有、`crit` 一定有、`dir` 一定有、`dmgType` 一定有、`dot` 一定有、`element` 一定有、`heavy` 一定有、`slot` 一定有、`sourceId` 一定有、`tag` 一定有、`targetId` 一定有、`targetTeam` 一定有、`x` 一定有、`y` 一定有、`targetType` 99.9%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 15.1%〔多人〕 |
| `hunter.buff` | 754 | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hunter.welcome` | 58 | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `waves` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `hunter.welcomeDone` | 51 | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `ink.phantom` | 265 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `seconds` 一定有、`x` 一定有、`y` 一定有、`dir` 90.9%、`sourceId` 90.9%、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `ink.spear` | 5 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `ink.volley` | 53（20） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `tx` 一定有、`ty` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 37.7%〔多人〕 |
| `ink.zone` | 650（24） | coop_enemy_hits › 持續的地面區域：站在同一個區域裡的兩位英雄，每一跳都各受一次傷 | `r` 一定有、`seconds` 一定有、`x` 一定有、`y` 一定有、`sourceId` 98.6%、`style` 98.6%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 3.7%〔多人〕 |
| `inkStrike.hit` | 4 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `r` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `item.buy` | 3（2） | coop_run › 商店每人一份：每位玩家有自己的貨架；A 買東西只扣 A 的金幣、只少 A 的貨，買到的東西保留給 A；錢不夠買不了；刷新只換自己的；存檔每人一份 | `id` 一定有、`price` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有 |
| `item.dismantle` | 8 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `gained` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `item.drop` | 147（31） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `id` 一定有、`x` 一定有、`y` 一定有、`unique` 76.2%、`claim` 21.1%〔多人〕、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 19%〔多人〕 |
| `item.pickup` | 141（26） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `held` 一定有、`merged` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 18.4%〔多人〕 |
| `item.sell` | 5 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `gained` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lampseer.stage` | 21（1） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`stage` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 4.8%〔多人〕 |
| `lava.breath` | 5 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`seconds` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lava.chain` | 23（1） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `fromId` 一定有、`toId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 4.3%〔多人〕 |
| `lava.ground` | 480（90） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `r` 一定有、`seconds` 一定有、`skill` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 18.8%〔多人〕 |
| `lava.roar` | 10 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lava.shield` | 5 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`pillars` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lava.shieldBreak` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `link.warp` | 10 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `fromX` 一定有、`fromY` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `loadout.change` | 212（54） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 25.5%〔多人〕 |
| `loadout.denied` | 7（3） | coop_run › 首領之魂：每人各升級一次（不能用兩次）；全部站著的人都用過才爆發一次，金幣夢塵每人一份；倒地的人不擋爆發 | `reason` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 42.9%〔多人〕 |
| `lucid.levelUp` | 3 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`level` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lucid.lifeline` | 6（2） | coop_run › 清醒夢作用在每位英雄：魚鱗各算各的（被打的人才累積、才扣最大生命）並各自存檔；虛命繩清房後兩人都回復 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lucid.marsh` | 4 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `curse` 一定有、`dust` 一定有、`gold` 一定有、`hpCost` 一定有、`id` 一定有、`jackpot` 一定有、`node` 一定有、`option` 一定有、`strength` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有 |
| `lucid.scales` | 85（1） | coop_run › 清醒夢作用在每位英雄：魚鱗各算各的（被打的人才累積、才扣最大生命）並各自存檔；虛命繩清房後兩人都回復 | `amount` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 1.2%〔多人〕 |
| `lucid.whispers` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `lucid.whispersAnger` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mark` | 915 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `targetId` 一定有、`stacks` 97.4%、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `marks.refill` | 217（37） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `miniboss.bleed` | 308（230） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `seconds` 一定有、`targetId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 74.7%〔多人〕 |
| `miniboss.cast` | 905（424） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `effect` 一定有、`entityId` 一定有、`phase` 一定有、`x` 一定有、`y` 一定有、`seconds` 60.3%、`r` 15.1%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 46.9%〔多人〕 |
| `miniboss.orb` | 5,497（2,530） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`seconds` 一定有、`tx` 一定有、`ty` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 46%〔多人〕 |
| `miniboss.spawn` | 281（127） | arena › 區域敵人場：指定的敵人走進去才出來；可以是小頭目、可以一次好幾隻 | `contentId` 一定有、`effect` 一定有、`entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 0.4%〔多人〕 |
| `miniboss.thornFly` | 1,300（594） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `seconds` 一定有、`tx` 一定有、`ty` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 45.7%〔多人〕 |
| `miniboss.zone` | 246（114） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `areaId` 一定有、`r` 一定有、`seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 46.3%〔多人〕 |
| `mirage.apply` | 175 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`skin` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.break` | 57 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `dir` 一定有、`entityId` 一定有、`skin` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.charge` | 81 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`r` 一定有、`seconds` 一定有、`skin` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.delusionIgnored` | 4 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.delusional` | 75 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `first` 一定有、`stacks` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.healReduced` | 10 | curses › 永劫：永久迷惘 90 層，治療 −90%；幻膚的迷惘也不會讓它變成有時限；解除後拿掉 | `stacks` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.heroStun` | 74 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.missile` | 414 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`seconds` 一定有、`skin` 一定有、`tx` 一定有、`ty` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.protect` | 161 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`sourceId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.protectedHit` | 195 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`sourceId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.shieldBreak` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `amount` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.silenced` | 69 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `seconds` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `mirage.stomp` | 110 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `dir` 一定有、`entityId` 一定有、`seconds` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `orb.drop` | 177（27） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `entityId` 一定有、`regen` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 13%〔多人〕 |
| `orb.expire` | 7（1） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `orb.pickup` | 143（23） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `parry` | 21 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `blades` 一定有、`dir` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `pip` | 16,799（2,148） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `pips` 一定有、`targetId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 12.8%〔多人〕 |
| `primusDoor.knock` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `projectile.end` | 39,090（7,699） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `projId` 一定有、`reason` 一定有、`style` 一定有、`team` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 19.7%〔多人〕 |
| `projectile.spawn` | 40,027（7,975） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `dir` 一定有、`projId` 一定有、`style` 一定有、`team` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 19.9%〔多人〕 |
| `prop.break` | 298（47） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `dust` 一定有、`gold` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 15.8%〔多人〕 |
| `resolve.end` | 153（31） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.ambushShot` | 18 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `tx` 一定有、`ty` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.artifact` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `curse` 一定有、`dust` 一定有、`gold` 一定有、`hpCost` 一定有、`id` 一定有、`jackpot` 一定有、`node` 一定有、`option` 一定有、`strength` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有 |
| `rmm.ascend` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `cost` 一定有、`event` 一定有、`from` 一定有、`ok` 一定有、`to` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.chaos` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `curse` 一定有、`dust` 一定有、`gold` 一定有、`hpCost` 一定有、`id` 一定有、`jackpot` 一定有、`node` 一定有、`option` 一定有、`strength` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有 |
| `rmm.curseLifted` | 3 | curses › 淨域（規格 Ai_E_MassCleanse）：身上的詛咒全部解除（run 層移除並提示） | `id` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.destinyReroll` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `cost` 一定有、`destroyed` 一定有、`event` 一定有、`offer` 一定有、`ok` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.disintegrate` | 4 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `curse` 一定有、`dust` 一定有、`gold` 一定有、`hpCost` 一定有、`id` 一定有、`jackpot` 一定有、`node` 一定有、`option` 一定有、`strength` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有 |
| `rmm.dreamBurst` | 15 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `big` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.hunterArrive` | 18 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `id` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.mawUpgrade` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `cost` 一定有、`destroyed` 一定有、`event` 一定有、`ok` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.pot` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `curse` 一定有、`dust` 一定有、`gold` 一定有、`hpCost` 一定有、`id` 一定有、`jackpot` 一定有、`node` 一定有、`option` 一定有、`strength` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有 |
| `rmm.spawnerBroken` | 2 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.stardust` | 696（9） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 1.3%〔多人〕 |
| `rmm.starfall` | 1,917（37） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `r` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 1.9%〔多人〕 |
| `rmm.stoneBroken` | 3 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `rmm.warp` | 73 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `d` 一定有、`dir` 一定有、`id` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `room.clear` | 339（37） | arena › 空房間（預設＝空的波次）：只有英雄，還沒清房；走進去之後才算清完 | `altar` 一定有、`boss` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 2.9%〔多人〕 |
| `room.enter` | 3,893（709） | arena › 內容：共用一份（只建一次） | `h` 一定有、`nodeType` 一定有、`roomId` 一定有、`w` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `section.clear` | 291（49） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `left` 一定有、`section` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `shield` | 10,197（1,237） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `amount` 99.8%、`targetId` 99.8%、`x` 0.2%、`y` 0.2%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 12.1%〔多人〕 |
| `shop.refresh` | 3（1） | coop_run › 商店每人一份：每位玩家有自己的貨架；A 買東西只扣 A 的金幣、只少 A 的貨，買到的東西保留給 A；錢不夠買不了；刷新只換自己的；存檔每人一份 | `left` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 33.3%〔多人〕 |
| `shot` | 6,003（1,730） | buff_fx › 每個看狀態的配方：事件發出後條件真的成立，增益結束後條件消失、特效收掉，全程每個項目最多一份 | `crit` 一定有、`dir` 一定有、`empowered` 一定有、`extra` 一定有、`style` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `shrine.appear` | 158（13） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `type` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 8.2%〔多人〕 |
| `shrine.use` | 129（18） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `type` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 14%〔多人〕 |
| `skill.fx` | 30,420（5,999） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `phase` 一定有、`skillId` 一定有、`shape` 60.1%、`x` 40.5%、`y` 40.5%、`dir` 23.6%、`seconds` 22.1%、`quiet` 19.7%、`distance` 6.9%、`summonId` 6.4%、`stacks` 3.5%、`length` 2.4%、`targetId` 2.1%、`inner` 1.7%、`secondary` 1.6%、`form` 1.3%、`stage` 0.7%、`power` 0.7%、`halfArc` 0.5%、`r` 0.2%、`crit` 0.1%、`heavy` 0.1%、`charge` 0.1%、`count` 0.1%、`index` 0.1%、`tx` 0%、`ty` 0%、`physical` 0%、`empowered` 0%、`reveal` 0%、`centerX` 0%、`centerY` 0%、`entityId` 0%、`squash` 0%、`success` 0%、`variant` 0%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 19.7%〔多人〕 |
| `soul.appear` | 5（4） | coop_rules › 遺魂：房間清完後出現在祭壇旁；站著的隊友在旁邊按 F → 滿血救起；倒地未滿 1 秒不會出現 | `entityId` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `soul.use` | 3（2） | coop_rules › 遺魂：房間清完後出現在祭壇旁；站著的隊友在旁邊按 F → 滿血救起；倒地未滿 1 秒不會出現 | `byId` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `spawn` | 13,491（1,540） | arena › placeEnemy：在英雄旁邊放一隻敵人（木樁） | `boss` 一定有、`contentId` 一定有、`elite` 一定有、`entityId` 一定有、`miniBoss` 一定有、`spawnTicks` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 0.4%〔多人〕 |
| `spawn.done` | 12,861（1,424） | arena › 技能測試場：配裝正確、三隻敵人已經出來、暖身完成（130 tick、已封門） | `entityId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 11.1%〔多人〕 |
| `spin.end` | 7（1） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `spin.tick` | 41（10） | cast_complete_order › 所有主動記憶：第一次命中不早於施放完成（castComplete） | `r` 一定有、`ry` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `stagger` | 108（8） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `entityId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 7.4%〔多人〕 |
| `status` | 18,954（3,100） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `on` 一定有、`status` 一定有、`targetId` 一定有、`stacks` 34.7%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 16.4%〔多人〕 |
| `summon.spawn` | 204（44） | cast_complete_order › 所有主動記憶：第一次命中不早於施放完成（castComplete） | `contentId` 一定有、`entityId` 一定有、`x` 一定有、`y` 一定有、`teleport` 2%、`kind` 一定有、`seq` 一定有、`subKind` 一定有、`tick` 一定有、`heroId` 21.6%〔多人〕 |
| `swing` | 8,932（1,038） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `arcDeg` 一定有、`dir` 一定有、`heavy` 一定有、`index` 一定有、`range` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `swing.resolve` | 8,672（1,013） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `dir` 一定有、`hits` 一定有、`index` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `telegraph` | 89,414（8,574） | arena › 首領場：首領房、bossReady 走到開戰（首領在場、AI 已開始） | `areaId` 一定有、`clock` 一定有、`hitTick` 一定有、`shape` 一定有、`startTick` 一定有、`style` 一定有、`sourceId` 99.9%、`element` 98.1%、`team` 98.1%、`beam` 1.2%、`zone` 0.4%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 9.6%〔多人〕 |
| `telegraph.cancel` | 25,490（2,047） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `areaId` 一定有、`expired` 79.8%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 8%〔多人〕 |
| `telegraph.move` | 73,195（33,962） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `areaId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 46.4%〔多人〕 |
| `thrust` | 1,393（191） | assets › 換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變 | `dir` 一定有、`hits` 一定有、`length` 一定有、`width` 一定有、`x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `travel.cancel` | 3（2） | coop_run › 過房提案（帶目的地）：在出口按 F 的人選下一個房間 → 倒數 6 秒全隊直接前往；全員準備＝0.4 秒後走；按 G 取消；換目的地＝換提案；手上有物品要等；不合法的節點被拒絕 | `by` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 33.3%〔多人〕 |
| `travel.go` | 30（29） | coop_run › 多人 session：不碰單人的續玩存檔（用自己的 key） | `by` 一定有、`dest` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `travel.propose` | 33（32） | coop_run › 多人 session：不碰單人的續玩存檔（用自己的 key） | `by` 一定有、`dest` 一定有、`seconds` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `travel.ready` | 24（23） | coop_run › 多人 session：不碰單人的續玩存檔（用自己的 key） | `by` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `trioath.ending` | 27（6） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `stage` 一定有、`seconds` 14.8%、`x` 14.8%、`y` 14.8%、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 22.2%〔多人〕 |
| `tutorial.lessonDone` | 3 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `lesson` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `tutorial.statue` | 4 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `tutorial.step` | 41 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `prompt` 一定有、`stage` 一定有、`lesson` 43.9%、`step` 43.9%、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `vanguard.finish` | 41 | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `targetId` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `wave.start` | 3,356（364） | arena › 技能測試場：配裝正確、三隻敵人已經出來、暖身完成（130 tick、已封門） | `count` 一定有、`index` 一定有、`total` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `well.hint` | 4（3） | coop_run › 首領之魂：每人各升級一次（不能用兩次）；全部站著的人都用過才爆發一次，金幣夢塵每人一份；倒地的人不擋爆發 | `x` 一定有、`y` 一定有、`heroId` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有 |
| `windTrail` | 8,891（3,921） | event_snapshots › 畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…） | `dir` 一定有、`length` 一定有、`x` 一定有、`y` 一定有、`kind` 一定有、`seq` 一定有、`tick` 一定有、`heroId` 44.1%〔多人〕 |

## 原始碼裡有、整套測試沒發出過

不算錯（有些要很特定的情境才會發生）；目錄照樣收，欄位以原始碼為準（下面附原始碼字面寫出的欄位；`tests/event_catalog.test.mjs` 靜態檢查它們）。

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
