# 週目（規格的 loop）與難度成長

程式：`src/run/loop.js`（路線、週目開始、困難首領區域、spawnOncePerLoop）、`src/run/difficulty.js`（怪物縮放）、`src/run/loot_scaling.js`（掉落等級／品質）。測試：`tests/loop.test.mjs`。

## 流程（規格 portable/RUN_PROGRESSION.md「選下一區」、ZoneManager.cs LoadNextZoneByContentSettings／OnLoopStart）

- 每個 tier 配額 `[1,1,1,1]` → 每週目 4 區：暮穗林（tier 0）→ 礦潮穴／熔脊／霜燧峰（tier 1）→ 靛痕庭／風桅群島（tier 2）→ 寂鐘原（tier 3）。
- 寂鐘原首領倒下後：
  - **一般出口**＝下一週目。規格「普通版在迴圈最後區顯示開始下一輪確認」預設否 → 本作按一次 F 顯示「再按一次：進入第 N 週目」，3 秒內再按才走（同樞光庭起點出口）。
  - **「初始之夢」裂隙**＝樞光庭（終局首領、結局、一局結束）。每個週目的寂鐘原都有。
- 下一週目開始（`startLoop`，在區域索引 +1 之前）：`loopIndex+1`、tier 歸 0、**重抽 4 區路線**（規格每輪重新列舉洗牌；種子鍵 `${seed}:zones:${loop}`，第 1 週目維持 `${seed}:zones`）、清本週目禁用的房間修飾器、重選困難首領區域。
- **區域索引不歸零**（規格 currentZoneIndex 一直加；ambientLevel＝索引＋1）：第 2 週目的暮穗林是索引 4，第 3 週目是 8。
- 存檔：`run.loopIndex`（存檔 schema 3，舊存檔遷移成 0）、`run.hardBossZones`、`run.loopBannedMods`（有才寫）。

## 怪物縮放（DewDifficultySettings.GetScaledZoneIndex、GameManager.Get*MultiplierByScaling）

```
num = 4（每週目區數）
zh = min(zi,4)×healthBefore + max(zi−4,0)×healthAfter      zd 同理用 damageBefore／damageAfter（float32）
一般怪 HP = lerp(Weak(zh), Strong(zh), 0.15)；小頭目 lerp(…, 0.7)；首領 Strong(zh)；傷害（三種）= Universal(zd)
超過 linearStart：F(ls) + (F(ls+1) − F(ls))·(x − ls)（割線，不是切線）
```

| 難度 | healthBefore | healthAfter | damageBefore | damageAfter | hardVariantBossZones |
|---|---|---|---|---|---|
| 簡單 | 0.65 | 1.0 | 0.70 | 0.90 | 0 |
| 普通 | 0.80 | 1.0 | 0.75 | 0.90 | 0 |
| 困難 | 1.00 | 1.15 | 0.8875 | 1.15 | 1 |
| 夢魘 | 1.00 | 1.20 | 0.95 | 1.25 | 2 |

來源：`catalogs/settings_and_pools.json` DewDifficultySettings（diffEasy／diffNormal／diffHard／diffNightmare）。另外的 enemyHealth／PowerPercentage（−15／−20、0、+10／+13、+25／+32）照舊乘在上面。

普通難度一般怪生命倍率：zi 0 ×1.00、1 ×1.47、2 ×2.53、3 ×4.21、4 ×6.53、5 ×10.37、6 ×15.31、8 ×28.67。

## 困難首領區域（ZoneManager.SelectHardVariantBossZones、Monster.SelectAbilityPool）

每週目開始時從 `currentZoneIndex+1` 起 4 個索引洗牌取前 n 個（n＝hardVariantBossZones）；那些區域的首領用 pool 1。第 1 週目開始時 currentZoneIndex＝−1 → 候選 0..3；第 2 週目 → 4..7。
本作：`run.hardBossZones` → `roomSetup` 傳 `hardBoss` → `encounter.scale.hardBoss`（各首領 AI 讀這個）。**改變**：以前困難／夢魘的每個首領都用 pool 1；現在困難每週目 1 個、夢魘 2 個。樞光庭（索引 4、8…）不在第 1 週目的候選裡（照規格）。假設：洗牌用 `${seed}:hardBoss:${loop}`（規格是全域 DewRandom）。

## 掉落成長（LootManager.SelectSkillLevel／SelectGemQuality）

```
記憶等級 = clamp(RoundToInt(lerp(min(zi), max(zi), skillCurve(u))), 1, 100)
精華品質 = clamp(RoundToInt(lerp(min(zi), max(zi), gemCurve(u)) / 10) × 10, 10, 2000)
```

| 稀有度 | 等級 min | 等級 max | 品質 min | 品質 max |
|---|---|---|---|---|
| 常見 | 1+x | 1+1.55x | 25+5x | 30+20x |
| 稀有 | 1+x | 1+1.70x | 35+7x | 45+25x |
| 史詩 | 1+x | 1+1.95x | 50+9x | 65+30x |
| 傳說 | 1+x | 1+2.20x | 60+12x | 80+40x |

曲線（assets/by_type/LootManager.json，Hermite）：skillLevelRandomCurve (0,0,斜率 0.1226)→(1.00418,1,斜率 3.2765)；gemQualityRandomCurve (0,0,0)→(1,1,3.0332)。品質曲線在 u < 約 0.032 時略小於 0 → Lerp 夾住 → 剛好 min；常見 25 → RoundToInt(2.5)＝2 → **品質 20**（約 3%，規格同樣）。
套用：`run.js rollSkill／rollEssence`（記憶／精華祭壇、商人貨架、小頭目掉落、星座多掉…）。首領專屬掉落仍是本作的 1+區域索引 級（假設）。假設：範圍只有一個值（區域 0 的記憶）時不擲亂數。`room_props.js rollSkillOf／rollEssenceOf`（藏寶、命運交易等指定稀有度的抽法）**還沒接**，仍是 1 級／區域 0 品質。

## 其他隨區域索引的曲線（都是線性、不封頂，週目後繼續加）

- 擊殺金幣 `1+0.4x`（progression.js，已有）；經驗 `5×1.2^min(4x,30)`（已有，規格 GameManager.GetExpDropFromEntity 第 1079 行；4x 封頂 30 → zi ≥ 8 經驗不再成長）。
- 人口上限 `maxGlobal／maxSectionPopulationMultiplierByAmbientLevel = Clamp(1+0.03x, 1, 1.15)`（x＝ambientLevel−1＝區域索引）：本作的遭遇用預算刷怪、沒有全域人口上限，**沒有接**。
- 金礦石 `10+3x`、夢塵石 `16+2x`（規格；本作純夢的夢塵石有 16+2x，金礦石目前固定 10，見 PROGRESS「規格查詢結果 1」）；悔鏡祭壇 `2+0.4x` 級、`100+30x` 品質（本作沒有這個祭壇）。
- globalGoldEconomy `1+0.15x`、generalServiceGoldPrice `1+0.25x`（本作的服務價格用自己的公式，沒有逐項對照，待查）。
- 世界生成：`assignZoneNodes` 的商人位置在區域 0 靠近起點、之後隨機（mapgen 現在有傳區域索引）。

## 只在週目時有的內容

- `RoomMod_StrayMemory_StartProp`（迷憶石）`spawnOncePerLoop`：房間載入時記進本週目禁用名單，之後的區域不再放；下一週目清空。另外兩個 spawnOncePerLoop（FragmentOfRadiance_StartProp、TheConsortOfNight_Raven）本作沒有這兩個修飾器。
- `Forest_LoopCat_Spawner`（loopIndex ≥ 1、非回訪、50%：在**各區起點房**生出黑貓）：本作不進起點房（從地圖節點 0 直接選路），沒有做；本作的貓在商人房（本作設計）。
- QuestManager `didCollectArtifactThisLoop`（每週目一個神器）：本作沒有 RoomMod_Artifact。
- 支線裂隙的本週目禁用（bannedSidetracksForCurrentLoop）：本作沒有支線房。
- 結局之後（查過 GameResultManager.cs、DewSave.ConsumeGameResult、Primus_Ending）：結局（PureWhiteDream／StarlessPath／UnknownFate）只播製作名單、記角色統計（pureWhiteDreams、夢魘勝場、maxVisitedWorlds…）；**沒有**「結局後進下一輪」或跨局週目計數，loopIndex 只在 ZoneManager 與黑貓生成器用到，週目只存在於一局之內。
- 跨局的「越來越難」在規格是另一個模式 **GameMod_Limbo（深淵層數 depth）**：每層加攻速移速、技能急速、傷害、護甲、物價、經驗減少…，通關記 `completedLimboDepth`（每角色）。content_availability 把它列在 excludedFromPoolObjects，規格包沒有摘要文件；本作沒有做（要做需要另外的選單與規格整理）。
- 成就 ACH_BLACKCAT_DEJAVU（摸週目黑貓）：本作沒有成就系統。

## 星座

- 「在暮穗林…」三顆（Nachia ForestStartDreamDust／ForestKillDreamDust／ForestShopDiscount）規格比對 `Zone_Forest`：改成 `params.zone: "zone.duskhusk"`，第 2 週目回到暮穗林也有效。
- 「首個首領掉精華」（FirstBossGemDrop）規格是整局第一個首領（之後銷毀）→ 維持 `zoneIndex: 0`。
