# 批次 roommods_more：其餘房間修飾器（2026-11-27 夜）

規格：`portable/world_modifier_inventory.json`（66 筆，排除 4 筆後 62 筆在池裡）、`behavior/csharp/RoomMod_*.cs`、`Shrine_*.cs`、`Se_*`、`assets/by_type/*.json`、`portable/CHAOS_REWARDS.md`。
本作有的區域：Zone_Forest（區域索引 0）、Zone_Ink（區域索引 1）。名稱全部是本作命名（規格包沒有原創名）。

> **先說明**：交辦清單提到的 **ToxicArea（Zone_Despair）與 RiskOfMeteors（Zone_LavaLand）沒有做**——規格紀錄的 allowedZones 只允許那兩個本作沒有的區域（照「尊重 allowedZones」的規則）。FallenStar 有做（chance 0，由迷憶石任務生成）。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/roommods_more.js` | 18 個修飾器的資料（record 由腳本從 JSON 抄出，含 zoneIndexRange）、文字、行為驗證；`SPEC_ORDER`（規格資源順序）、`CHAOS`（混沌祭壇）、`CORRUPTED`（腐化混沌）、`CURSES`（詛咒） |
| `src/sim/batches/roommods_more.js` | 房內效果（roomMods）＋`applyRunEffects`（混沌屬性、詛咒，跨房） |
| `src/run/room_props.js`（新檔） | 道具放置、F 互動、編輯面板「升級」祭壇、選項珠、詛咒進度、貪婪之壺／迷憶石的地圖效果、特殊獎勵金額 |
| 整合（共用檔，小改） | `run.js`（roomModsFor 加區域索引與規格排序、placeRoomProps、onRoomCleared 停用一般祭壇／修飾器獎勵／詛咒擊殺進度、enterNode 貪婪之壺與詛咒步數、heroSetupOf.runFx、heroMaxHp、upgradeCost 依祭壇、dropItem 匯出、summarizeWorld.modRewardAt）、`session.js`（新道具 F、編輯面板升級分派、建英雄後套 runFx、清房後的夢塵／金幣同步、詛咒解除提示）、`encounters.js`（強敵試煉 2 隻小頭目、encounter.pool）、`draw_world.js`（drawModLook、drawMoreRoomProp、星塵、幻影）、`event_fx.js`（rmm.* 事件）、`hud.js`（提示、詛咒顯示）、`tests/room_mods.test.mjs`（14 項新測試） |
| **共用檔（清單外）** | `src/sim/combat.js` 加一行 `world.elementFilter`（逆印改元素用）。若被覆蓋，逆印會失效（測試「逆印」會抓到）。<br>`src/content/room_mods.js`：林火、葉犬群、殘留的指引三筆紀錄補上規格的 `allowedZones: ["Zone_Forest"]`（原本漏了；roomModsFor 以前不檢查所以沒差，現在會檢查 → 這三個不再出現在靛痕庭。發現原因：種子 33 在靛痕庭的殘留的指引房，弓手生命 2208、回血光環每 0.5 秒 +30% 最大生命，機器人打不死卡住）。檔頭「未收錄」註解改指向本批次。 |

## 做了哪些（規格類別 → 本作 id／名稱）

| 規格 | 本作 | 說明 |
|---|---|---|
| RoomMod_StrayMemory_StartProp | roommod.stray_memory 迷憶石 | 清房後 F → 2–4 步外、偏向出口、沒有主要修飾器的戰鬥房加上墜星（Quest_StrayMemory） |
| RoomMod_FallenStar（chance 0，迷憶石生成） | roommod.fallen_star 墜星 | 敵人生命 +50%、強度 +60%、數量 ×1.5；清房後墜星殘片 → 選本角色的其他被動（本作設計，見下） |
| RoomMod_ChallengingFight（chance 0，貪婪之壺生成） | roommod.challenging_fight 強敵試煉 | 最後一波改 2 隻小頭目、數量 ×1.25 |
| RoomMod_Ambush（區域 ≥1） | roommod.ambush 伏擊 | 召喚陣 1500 生命×區域倍率，每 12 秒召來獵手（3,3,2,2,2,2,1…；第 w 波生命 +6w×1.03^w %、傷害 +8w%…＋獵人加成）；打碎 → 所有敵人消失、清房、混沌祭壇；無一般祭壇、不封門 |
| RoomMod_DistantMemories | roommod.distant_memories 遙憶 | 無戰鬥；幻影（面積/450 隻，至少 2；緩速 50%、打不到、無碰撞）遊蕩攻擊；打碎出口旁的夢魘之石（15 下，假設）→ 幻影消散、清房、腐化的混沌祭壇 |
| RoomMod_PureDream | roommod.pure_dream 純夢 | 無一般祭壇；敵人生命 +30%、強度 +10%、移速 −10%，倒下掉 1–2 夢塵（次級 ×0.5）；夢塵石 2–4 顆（16+2×區域）；夢之雕像 3–4 隻（不動、生命 −50%、5–15 夢塵） |
| RoomMod_InversionSigil | roommod.inversion_sigil 逆印 | 火↔寒、光↔暗；無元素的隨機給一種（元素狀態的持續傷害除外） |
| RoomMod_UnstableVeilOfTime | roommod.unstable_veil 亂時帷 | 英雄：Q/W/E/R 隨機一個冷卻 ×0.15，其餘 ×5（換算成等效急速）；敵人：每隻隨機一個招式 ×0.15，其餘 ×5（改 e.cooldowns 的剩餘時間） |
| RoomMod_WarpingField | roommod.warping_field 扭曲力場 | 清房前每 tick 1% 把生物扭到 3–5 格外（0.25 秒；英雄期間無敵；不可阻擋的不受影響） |
| RoomMod_StardustEverywhere | roommod.stardust_everywhere 星塵遍地 | 20 顆星塵（走過去撿）；清房前星屑每 0.1–1.5 秒落下（10% 落在英雄 0–5 格，否則 5–15 格），1 秒後 16% 最大生命純傷害（敵人 ×2） |
| RoomMod_SpawnBlessedGuidance | roommod.blessed_guidance 祝福指引 | 免費回滿生命的指引祭壇（金色） |
| RoomMod_SpawnPotOfGreed | roommod.pot_of_greed 貪婪之壺 | F：4–5 袋金幣（每袋 特殊金幣×0.1）；下一個第一次抵達、沒有主要修飾器、沒被獵人佔領的戰鬥房加上強敵試煉 |
| RoomMod_SpawnDisintegration | roommod.spawn_disintegration 崩解祭壇 | F 最多 5 次：付 min(90, 25+15×次數)% 生命 → 特殊金幣×0.275×(1+0.3×(次數−1))；付掉的生命也從 roomEntry.hp 扣（重打不退） |
| RoomMod_SpawnHiddenStash | roommod.hidden_stash 秘藏 | 清房後 F：六種結果（3 記憶／記憶+2 精華／3 精華／金幣+精華／夢塵+精華／稀有記憶 +5 級），高稀有度；分數 ≥6 顯示「大獎」 |
| RoomMod_SpawnDestiny | roommod.spawn_destiny 命運祭壇 | 清房後：F 領取展示的精華；編輯面板對精華按「升級」＝獻祭（扣 max(20, …)×(1+0.25×次數) 品質，<10 就毀掉）→ 重抽（稀有度 ≥ 獻祭的） |
| RoomMod_SpawnMawOfDoom | roommod.maw_of_doom 末日之口 | 無一般祭壇；清房後編輯面板「升級」：金幣 20×次數、吞掉機率 min(0.08×次數, 0.5)（精華 <0.2 時 −0.03）；成功記憶 +1 級、精華 +50 品質 |
| RoomMod_SpawnAscension（區域 ≥1） | roommod.spawn_ascension 昇華祭壇 | 清房後編輯面板「升級」：金幣 30/60/120/150×(1+0.1×次數)，換成下一稀有度的隨機同類（等級／品質不變），最多 4 次；角色專屬記憶不行 |
| RoomMod_SpawnHatred | roommod.spawn_hatred 憎恨祭壇 | 無一般祭壇；清房後 F → 3 個強度選項珠（四選三，規格加權刪除）→ 詛咒＋憎恨的獎賞（金幣／夢塵／記憶／精華／混沌祭壇，依強度） |
| Shrine_Chaos（伏擊、憎恨的獎賞） | 混沌祭壇（選項珠 source "chaos"） | 稀有度累積權重、洗牌取 3；生命／攻擊力／攻速%／能力強度／急速／護甲／精華升級／記憶升級 |
| Shrine_CorruptedChaos（遙憶） | 腐化混沌（source "corrupted"） | 收錄 6/12：迴避急速 +20、迴避充能 +1、暴擊率 +25%、燃燒 +30%、立刻升 3 級、移速 +5%＋急速 +5 |
| Se_Curse_*（憎恨） | 8 種詛咒 | 腦霧、倦怠、碎身、易碎、亂能、幻夢病、貪婪宿命、虛夢；解除：50% 擊殺數（28+2z／34+3z／50+3z）、50% 走過房間數（3／4／4） |

## 沒做的修飾器（原因）

- **區域不在本作**（allowedZones）：FragmentOfRadiance_StartProp（DarkCave/LavaLand/SnowMountain）、TheConsortOfNight_Raven（Sky）、DarkCondensationZone、VeilOfDark（DarkCave）、SymbioteHabitat、**ToxicArea**、UnstableRatSwarm（Despair）、FireDevil、MeteoricLife、**RiskOfMeteors**（LavaLand）、GazeOfErebos、GravityTraining、StarCookie（Sky）、ArcticTerritory、SpawnPileOfSnow（SnowMountain）。
- **區域索引 ≥2**：SpawnJonasChamberRift、SpawnAltarOfCleansing、SpawnEntanglement、SpawnMirrorOfRemorse、SpawnParadox。
- **chance ≤ 0、由其他系統生成且本作沒有那個系統**：CorruptedChaos_AuraOfPain（GameMod_CorruptedChaos）、FragmentOfRadiance_MysteriousPlace（Quest_FragmentOfRadiance）、TheConsortOfNight_Raven_Marker、SuspiciousTreasureLocation（藏寶圖任務）、Tutorial_Voice、GuidingCompass_SpawnRift（羅盤任務）、HeroSoul、Hunted（獵人佔領已由 run.js 處理）。
- **本作沒有的系統**：Artifact、DreamTeller（神器系統）、GiftMerchant（寶物／紀念品商人）。

## 本作設計／假設（規格沒寫或本作沒有對應系統）

- 選擇介面：混沌祭壇、腐化混沌、憎恨強度、墜星被動都做成地上的「選項珠」，F 選一個，整組消失（HUD 提示顯示選項文字）。
- 混沌的「升級記憶／精華」自動套到等級最低的記憶／品質最低的精華。
- 墜星殘片：規格是從全遊戲的被動池選（等級 +2–3）；本作被動沒有等級、也沒有共用被動池 → 在本角色的其他被動裡選一個換上；沒有其他被動就給一顆稀有以上精華。
- 秘藏第 6 種結果：規格固定給「噴嚏」記憶 +5 級，本作沒有 → 隨機稀有記憶 +5 級。
- 高稀有度抽法權重（稀有 0.6、史詩 0.3、傳說 0.1）、夢魘之石 15 下、夢塵石 3 下、伏擊第一次召喚 1.5 秒、場上 12 隻上限、星屑半徑 1.5：假設。
- 星塵：本作沒有星塵貨幣 → 每顆（5 星塵）換 2 夢塵；改成走過去自動撿。
- 特殊獎勵金額（GetSpecialRewardAmount_Gold）用本作 itemValue 的稀有精華中位品質價值；夢塵用升級之井的精華公式。
- 亂時帷：英雄冷卻換算成等效急速，之後精華加的急速照常疊加。
- 純夢的雕像是不會動的敵人，也要打碎才清房（規格人口 0，但本作清房條件是場上沒有敵人）。
- 伏擊：獵手由召喚陣附近 0.6 秒後出現（規格是飛行投射物落地生成）。
- 腐化混沌沒收錄的 6 種：多一個精華插槽（存檔驗證要求每槽 3 格）、普攻第幾下加成（EveryFourAttack）、普攻射程、寒冷效果增幅、暗／光層數上限 +3（本作沒有對應數值）。
- 詛咒沒收錄的：AmplifiedPain、AnchorOfMind、BlissOfIgnorance、DarkUrge（只在多人有效）、DreamAfflictionInductive／Paralytic、Electrified、EternalLoop、FaintMemory、IntermittentExplosion、LossOfIdentity、SilentNight、SoftSkin、Somnambulism。

## 機制備註（給接手的人）

- 修飾器放置順序：`roomModsFor` 依 `SPEC_ORDER`（規格資源順序）排序，並套 zoneIndexRange。→ 既有種子的地圖修飾器會變，**重播基準需要重生**（`npm run goldens`）。
- 鎖到清房的道具（`locked: true`）：清房前 nearbyTarget 回傳 `{ kind: "locked" }`（HUD 顯示「清房後才能使用」），畫面變暗（syncLoot 加 `lockedNow`）。
- 遙憶／伏擊把 `world.encounter.state` 設成 `"hold"`（不刷波次、不封門），石頭／召喚陣碎掉才改 `"clearing"`。獎勵位置經 `world.flags.modRewardAt` → summarizeWorld → onRoomCleared。
- 不動實體（夢魘之石、召喚陣、雕像）是 `type: "enemy"`、`behavior: "modInert"`（執行時加到 ENEMY_AI），機器人與技能會打它；幻影是 `type: "prop"`、`kind: "phantom"`，AI 由遙憶的 tick 推進。
- 清房後才拿到的夢塵／金幣（星塵、清房後打碎的金礦石）：session `syncAfterClear` 直接寫回 run（順便修了金礦石清房後打碎不入帳的舊問題）。
- 跨房效果：`run.chaos`、`run.curses`、`run.potOfGreed`（新欄位，舊存檔沒有也可用）；`heroSetupOf().runFx` → session 建／重建英雄後 `applyRunEffects`；`equipKey` 包含這些，變了就重建英雄。

## 測試

`tests/room_mods.test.mjs` 新增 16 項：區域條件、9 種結構房機器人清房、遙憶（幻影、石頭、腐化混沌、存檔讀檔）、混沌屬性跨房、逆印、亂時帷、貪婪之壺→強敵試煉、崩解（付生命、重打不退）、末日之口、昇華、命運、憎恨＋詛咒、迷憶石→墜星、星塵清房後入帳、編輯面板升級（session.edit，鎖到清房、昇華後新 uid 可施放）、升級之井價格不受顯示用祭壇影響。
注意：「結構房機器人清房」會撿到別的批次的物品；如果別的批次的精華／記憶還沒有處理器，那項測試會因為他們的處理器缺失而失敗（不是本批次的問題）。

## 需要主線處理的共用檔

1. `src/ui/edit_panel.js`：「升級」按鈕文字固定是「升級」。可用 `session.editShrine()?.kind`（well／maw／ascension／destiny）換成「餵給末日之口」「昇華」「獻祭」，價格單位（夢塵／金幣／品質）也可依 kind 顯示。命運祭壇不能對記憶用（按了會被拒絕）。
2. `CLAUDE.md` 檔案地圖：加 `src/run/room_props.js`（房間修飾器的道具、獎勵、詛咒）。
3. 重生重播基準（地圖修飾器變了）。
4. 小頭目掉落目前是「稀有以上精華」（舊假設）；規格是混沌祭壇（DropChaosReward），要改可直接呼叫 `addChaosChoices`。
