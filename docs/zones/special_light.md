# 曙核守望者（特殊首領包）交接

規格 `Mon_Special_BossLightElemental`（enemy.0057，隱藏首領）→ 本作 **`enemy.light_warden`「曙核守望者」**（名稱照 `portable/art/BOSS_BATCH8_ART.md`）。
首領房 `Room_Special_FragmentOfRadiance_Boss` → **`room.light_jail`「曙光囚庭」**（本作命名），主題 `lightJail`。
召喚物直接用其他區域包的元素：冰＝`enemy.rimedancer`（冰棱舞者，enemy.0050）、暗＝`enemy.gloomshard`（幽晶碎核，enemy.0004）、火＝`enemy.cinderwalker`（裂焰行者，enemy.0034）。
某個 id 在內容裡找不到時（被改名或移除），改召本包自己的備援 **`enemy.light_mote`「曙塵」**（本作設計）。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/zone_special_light.js` | 首領、曙塵、首領房的資料；zh-TW 文字；`lightWarden`／`lightMote` 驗證；素材綁定 |
| `src/sim/batches/zone_special_light.js` | AI：建立（OnStartServer）、驅動器、決策順序、掃射光陣的放招過場、死亡演出 |
| `src/sim/batches/zone_special_light_moves.js` | 四組招式、光束子體、實例系統（獨立於 AI 的協程）、召喚冷卻（人口倍率）、曙塵 AI |
| `src/render/zone_packs/zone_special_light.js` | 繪製器 `lightWardenSprite`（80×88，六種姿態）、`lightMoteSprite`；主題 `lightJail`（光牢稜柱、碎晶簇、提案用的 `paintFloor`） |
| `tests/zone_special_light.test.mjs` | 15 項測試（`node tests/run_all.mjs zone_special_light`） |

## 基礎數值與 AI

- 生命 13200、AD／AP 55、mana 0、護甲 0、人口 2、移速 0（baseAgentSpeed 0：**不會走**，只轉向，720°/秒）、半徑 1.5、永久不可阻擋。
- `onBossSpawn`（＝規格 OnStartServer）：移到場地中心 (22, 22)、快取特殊技能倍率 M（`world.encounter.scale.specialSkill`）、
  `lastMain＝建立時刻 − 35 ＋ 12`、召喚初始可用、開驅動器。
- 決策（每 0.25 秒，照 C# 的順序與短路）：
  1. 召喚可用且英雄在 40 內 → **環衛召集**，return。
  2. `now − lastMain` **嚴格大於** `35 − 12×M`：先抽一次 Random.value；`< 0.75` 且生命 `< 0.66 + 0.1×M` → **掃射光陣**；否則生命 `< 0.85` → **追跡雷落**。成功才記 lastMain 並 return。
  3. 定向光束可用、在普攻射程（40）→ **定向光束**。
  - 滿血時永遠不放主技能（規格如此）。普通難度 M＝0.25 時，建立後 9 秒才可能放第一次主技能。
- 驅動器：生成時開一個 `schedule` 迴圈，每個敵方時鐘 tick 推進招式實例與召喚冷卻；首領 AI 被過場暫停時，已放出的光束照樣照時間轉動與判定（規格的生成器／子體本來就獨立於 AI）。
- **沒有相位**（規格 abilityPools 空、沒有相位切換）；只有生命門檻：≤ 0.6 定向光束變五道、< 0.85 可放追跡雷落、< 0.66＋0.1×M 可放掃射光陣（嚴格小於、可回升）。
- 不會走：驅動器每 tick 把首領釘回生成點（擊退與推擠不會移動它）。
- 首領被定住（規格 StartDaze）＝`startAction` 一個只擋住 AI 的動作；姿態給繪製器的是 `e.drawFlags = { mode }`。

## 招式對照

| 規格 | 本作 | 時序與數值 |
|---|---|---|
| At/Ai BeamAtk（attackAbilityPreset） | 定向光束 `beamAtk` | 冷卻 3；對 40 內每位英雄算預測角（GetPredictionStrength 曲線、時距 0.75）＋偏角：生命 ≤ 0.6（等號通過）`[10,−10,0,20,−20]`，否則 `[10,−10,0]`；轉向第一角；Daze 1.65；每角一道長矩形預警 0.75 秒 → 光束 0.15 秒、×1.35（＝1.1475×AP 光） |
| At/Ai BeamBarrage | 掃射光陣 `beamBarrage` | 冷卻 4；施放角＝預測角（時距 0.5）；四段：預警 1.2／0.8／0.8／1（只標角度對的起始角）→ 光束依角度對旋轉 3／2.75／2.75／2.75 秒（EaseInQuad、直接 Lerp 不取最短弧，315→405 會跨 360）→ 段後 0.5／0.5／0.5／1；光束倍率 1（0.85×AP）；名目 17.55 秒、Daze 19.05 秒 |
| Ai Beam（共用子體） | `spawnBeam` | 矩形：前方 1.25 起、長 40、寬 1.35；建立當下先查一次，之後 age 嚴格 > duration 才銷毀、距上次查 ≥ 0.025 秒才查；同一光束對同一目標 ≥ 0.25 秒才再打（每道光束各自記錄、不跨光束去重）；origin＝施放者 |
| At/Ai Lightning（＋InstantDamage 子體） | 追跡雷落 `lightning` | 冷卻 4；施法 0.25 → 生成器（揭露隱形、Daze 11）：10 發、每 1 秒（末發也等）；每發從 40 內敵對目標均勻抽一個、預測（強度 Random.value、時距 0.8）＋平面化單位球×3；沒有目標沿用上一發（初值＝首領前方 3）；每發圓 r3 預警 1.25 秒、1.2×AP 魔法光、無擊退 |
| At/Ai Summon | 環衛召集 `summon` | 冷卻 20 × 人口倍率 `Lerp(0.7, 4, (場上人口 − 2) ÷ (6×1 − 2))`（有 clamp；每 tick 依當下人口推進冷卻）；數量＝3 種＋英雄數＝單人 4（冰、暗、火、冰）；每 0.35 秒一隻，英雄身旁 Range(3, 5.5)（LinearSweep 校正）、面向英雄；召喚物盾 0、首領自盾 7.5% 最大生命 ×3 秒（每隻一面、不合併）；Daze 7.9 秒；召喚物 `summonerId`＝首領、不擲幻膚、不是 boss |
| BossLightElementalKillBehavior | 光牢消融 `killBehavior` | 首領倒下時：收掉判定與實例、字卡「光牢消融」、推鏡 3 秒、`world.flags.lightJailFade = { startTick, x, y, fadeDuration: 3, alphaLoop: 3, decalTarget: 0.9 }` |

演出（本作設計，不改變任何預警→判定時間）：
- 掃射光陣：AI 選中後先開 **1.6 秒鎖定過場**（拉遠看整個光陣、黑邊），AI 恢復後的第一次決策才真的施放；施放時鏡頭跟著英雄拉遠 17.55 秒（不鎖操作，鏡頭不離開英雄）、字卡「掃射光陣」。
- 追跡雷落：字卡＋短推鏡；最後一發落地時 `boss.sealStrike`（雷鳴閃光）。
- 環衛召集：字卡＋`boss.charge`；每隻召喚物 `enemy.summon` 光環＋落地光環預警（holy，只是畫面，持續該召喚物的出生時間）。
- 正在照射的光束＝填滿發亮的 holy 判定區（`area.shape` 每 tick 跟著角度改，顯示層每幀讀取）；定向光束正中那道再補一道 `boss.sweep`（掃角 0＝固定光柱）。

## 入口流程（規格 C#；本包沒有做，交主線）

1. **起點道具**：`RoomMod_FragmentOfRadiance_StartProp`（`world_modifier_inventory.json`：allowedZones `Zone_DarkCave`／`Zone_LavaLand`／`Zone_SnowMountain`，spawnType 1、chance 0.02、isMain 0）。
   新房間時選一個區段：第一次進入時，若是戰鬥區就等清空後在英雄附近的好位置放 `Shrine_FragmentOfRadiance`；不是戰鬥區就直接放。祭壇用過移除修飾器。
2. **祭壇** `Shrine_FragmentOfRadiance.OnUse` → `Quest_FragmentOfRadiance`。
3. **任務**：`AddStepGoal_ReachNode`：距離 2–4 個節點、偏向出口、避開主修飾器；目的節點加 `RoomMod_FragmentOfRadiance_MysteriousPlace`、房間改成 `Room_Special_FragmentOfRadiance_MysteriousPlace`；到達＝完成，失敗＝任務失敗。
4. **神秘之地**（level11，約 47.5×42.5，清房開出口）：刷怪規則 `spawn_Special_FragmentOfRadiance_MysteriusPlace`：
   initialDelay 0–0.5、3–4 波、每波人口 2.5–3.5、下一波門檻 1–2、逾時 6–10、生成距離 3–10；池：暗元素／火元素／冰元素各 0.33、每次 1–2 隻。
   修飾器 `OnCreate` 把房間的支線裂隙清空，只開 `Rift_Sidetrack_FragmentOfRadiance`。
5. **首領房**：`Room_Special_FragmentOfRadiance_Boss`＝`room.light_jail`；刷怪規則 `spawn_Underground_Boss`（池 `mpool_Underground_Boss`，只有曙核守望者；initialDelay 0、isBossSpawn）。
   清房（`onRoomClear`）時播 `BossLightElementalKillBehavior`。
6. **獎勵**：一般首領靈魂祭壇流程（規格沒有 skipBossSoulFlow）；`GetUniqueReward()`＝`St_U_WorldCracker`＝本作 **`skill.world_cracker`**；隱藏首領的獨特掉落機率＝1（BOSS_POOL_RULES）。

## 主線要加的掛點（共用檔，本包沒有改）

1. **特殊房間生成首領**（`src/run/session.js` 進房建立 world 的地方／`src/run/encounters.js generateEncounter`）：房間 `params.specialBoss` 有值時，`encounter = { kind: "boss", boss: params.specialBoss, scale, initialDelay: 0 }`、nodeType `"boss"`（同暮顎吞誓者的掛點；`room.light_jail.params.specialBoss = "enemy.light_warden"`）。
2. **獨特掉落**（`src/run/run.js` 約 223 行，建立首領靈魂祭壇 `run.shrines[node.index] = { type: "bossSoul", …, bossDrop }`）：目前只讀 `content.get(run.zoneId).params.bossDrop`；特殊首領房要改讀 **房間的 `params.bossDrop`**（`room.light_jail.params.bossDrop = { id: "skill.world_cracker", chance: 1 }`；首領資料 `params.bossDrop` 也有同一份）。
2b. **登場位置**（`src/sim/encounter.js spawnBoss`）：首領固定生成在 (w/2, h×0.35) 並在該處發 `boss.intro`（符文圈特效）；本包在 `onBossSpawn` 把首領移到場地中心 (22, 22)，所以登場符文圈會偏在中心上方 6 格。建議 `spawnBoss` 有 `params.arena.center` 時直接生成在那裡。
3. **入口流程**（上面 1–5）：新房間修飾器 `roommod.fragment_of_radiance_start`（2%，只在 tier 1 三區）、祭壇、任務（距離 2–4 的節點）、神秘之地房間與刷怪規則、支線裂隙到 `room.light_jail`；存檔欄位（任務進度）與 `src/run/save.js` 遷移。神秘之地房間本包沒有建（只有交接數據）。
4. **光牢消融的畫面**：`world.flags.lightJailFade` 給顯示層：3 秒內把場景的光牢稜柱（`lightJailPrism`）發光淡掉、開一盞暖色「日光」（主題 `sun` 加強）、地面 decal 淡到 0.9。主題的 `props` 目前只拿到靜態地標，需要 `draw_world.js drawProp` 或 `lighting.js` 讀這個旗標。
5. **持續光束的音效**：正在照射的光束會發一次 `telegraph` 事件（帶 `beam: true`，startTick 在過去＝填滿）。若要光束的嗡鳴音效，可在 `src/audio/sfx.js` 的 `telegraph` 依 `ev.beam` 換音色。
6. **`src/render/ground.js`**：主題的 `paintFloor`（同 pivotlight／mawden 的提案）目前不會被呼叫；`lightJail.paintFloor` 畫場地圓的淡金封印紋。
7. **`src/render/lighting.js`**：非英雄預警的光一律是紅色（`[1,0.25,0.15]`）；holy 樣式（光屬性）若改成暖白會更像光束。
8. **`CLAUDE.md` 檔案地圖、`docs/PROGRESS.md`**：補上本包的檔案與這份文件。
9. 回放基準不受影響（新房間不在任何區域的房間池裡）：`npm test` 目前 7 項 replay／assets 失敗（「節點 6 不相鄰」）；已驗證把本包資料暫時換成空殼後 replay／assets 失敗完全相同，與本包無關。

## 假設與近似

- 場地圓半徑規格沒有收錄（level10 地圖格範圍約 91×95）→ 假設房間 44×44、場地圓中心 (22, 22)、半徑 17；首領生成後移到中心（encounter 預設生成在 (w/2, h×0.35)）。
- 光束的地面 Raycast 只裁顯示長度、不裁判定（規格如此）；本作房間平坦，判定長度固定 40。yOffset 1（高度）忽略。
- GetPredictionStrength 用 `src/sim/mirage_skin.js` 同一條普通難度曲線（本包自己的拷貝，用模擬主亂數）；PredictPoint／Angle＝英雄位置＋移動方向×移速×時距×強度。掃射光陣的施放角以「預測強度曲線＋時距 0.5」近似 At 的 Cone 預測。
- 召喚冷卻：`GetCooldownTimeMultiplier` 以「每 tick 冷卻走 dt ÷ 倍率」近似；難度的 `maxPopulationMultiplier` 本作沒有 → 1。
- 召喚物等級（環境等級＋3）：本作沒有怪物等級，召喚物用首領房的遭遇倍率（`world.encounter.scale`）。
- Lightning 的目標包含英雄的召喚物（規格 tvDefaultHarmfulEffectTargets、includeUncollidable）；定向光束只算英雄（規格 `entity is Hero`）。
- 傷害型別：AP 招式＝魔法（Default 來源）；雷落規格明寫 Magic。
- 死亡演出規格在「清房」時播；本作在首領倒下當下開始（清房只晚 2.2 秒）。
- 掃射光陣的 1.6 秒放招過場、各招的推鏡與字卡、曙塵（召喚備援）都是本作設計。
- 預測方向的召喚生成：規格先算距離再取方向，本作照順序各抽一次亂數；LinearSweep 以 0.25 格步進找最後一個可走點。

## 驗證狀態

- `node tests/run_all.mjs zone_special_light`：17 項全過——規格數值、傷害倍率（×1.35 對 ×1、光屬性魔法）、首領被推擠／擊退仍釘在原地、時間表與偏角組（等號）、20 秒實戰（召喚優先、定向光束、預警 sourceId、打到英雄、首領不會走）、四招直接施放、
  定向光束（預警數、0.75 秒、Daze）、光束子體（0.25 秒節奏、EaseInQuad、跨 360 Lerp）、掃射光陣（放招過場 → 施放、4 道預警 1.2 秒、站在起始角被打、Daze 19.05、20 道光束）、
  主技能門檻與嚴格大於、只抽一次亂數、追跡雷落（10 發、沿用落點、瞄準英雄、Daze 11.25）、環衛召集（順序、位置、自盾 4 面、Daze 7.9）、人口冷卻倍率、
  三種外區元素在囚庭裡活動 10 秒、備援解析與曙塵、首領倒下（召喚物一起倒、勝利、光牢旗標、判定收掉、清房）、低血量 150 秒實戰 3 個種子、繪製器。
- **沒有在瀏覽器裡看過**（任務禁止）：精靈只在離線輸出的精靈表 PNG 上檢查過（六種姿態、浮動、場景物件）；光束的實際觀感、鏡頭與過場請主線在遊戲裡確認。
