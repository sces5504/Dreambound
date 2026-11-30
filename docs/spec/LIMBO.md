# 靈薄獄（Limbo）規格摘要

來源（規格包 `behavior/csharp/`）：`GameMod_Limbo.cs`（主邏輯）、`Se_LimboBossDecorator.cs`（首領裝飾）、`RoomMod_Limbo_Decorator.cs`（房間裝飾）、`LimboDepthState.cs`、`Quest_Limbo.cs`、`LimboObject.cs`；
介面 `behavior/csharp_ui/UI_Lobby_Limbo_DepthSelect*.cs`、`UI_LimboDepthIcon`、`UI_Lobby_SelectedHeroInfo_LimboProgress`、`UI_Lobby_DifficultyGroup`、`UI_InGame_Difficulty`、`UI_InGame_Result_Difficulty`；
難度 `catalogs/settings_and_pools.json` 的 `diffLimbo`；數值 `assets/by_type/GameMod_Limbo.json`（`data/official_parameter_overrides.json` 的 GameMod_Limbo 是 null → 用預製值，不用 C# 預設）。

本作實作：資料 `src/content/limbo.js`、一局層 `src/run/limbo.js`、房內 `src/sim/limbo.js`、大廳卡片 `src/ui/limbo_card.js`、畫面 `src/render/limbo_fx.js`、測試 `tests/limbo.test.mjs`。

## 模式與入口

- 規格：標題「靈薄獄」入口（`TitleManager.EnterSingleplayerLimbo`，加 GameMod_Limbo），大廳有深度選擇 1..`GetMaxDepths()`＝**6**。
- 本作：大廳右欄「既視感」下面的小卡（使用者指示），選了深度就**取代難度選擇**（規格 `UI_Lobby_DifficultyGroup.OnLimboGame` 只留 diffLimbo）。
- 規則（`OnStartServerLobby`／`EnforceGameRules`）：難度固定 **diffLimbo**；**不能用既視感**；**只能開「惡」清醒夢**（善／混沌會被移除）；
  開局條件：**啟用的惡清醒夢數量必須剛好等於深度**（不合不能出發）。禁用物品清單清空、多人中途加入限制（本作沒有這兩個系統）。
- 解鎖（本作不做，使用者「全部解鎖」）：規格要先解鎖 4 個惡清醒夢才能進靈薄獄；深度 > 該角色紀錄＋1 為 Locked。

## diffLimbo（與 diffNightmare 只差首領護甲）

生命 +25%、AD/AP +32%、移速 +15%、攻速 +20%、技能急速 +25、**小頭目／首領護甲 45**（夢魘 25）、受到治療 ×0.55、
人口上限 ×1.2、回復球 ×0.9、首領特招機率 ×1、每週目 2 區用困難首領、獵人擴散 0.9、有利節點 ×0.6、分數倍率 4、首領星塵 +7、
區域縮放係數 1/1.2/0.95/1.25（同夢魘）。預測曲線（predictionStrengthCurve）與夢魘略有不同；本作沒有依難度的預測曲線，沒做。

## 每層懲罰（累加；預製值）

| 深度 | 效果 |
|---|---|
| 全部 | 一般怪物（非首領／小頭目）攻速、移速 +min(2×深度, 10)%；首領與小頭目掛 Se_LimboBossDecorator（只有特效） |
| ≥1 | 所有怪物技能急速 +40（與難度 +25 相加）；獵人擴散倍率 ×1.2（`hunterSpreadMultiplier`） |
| ≥2 | 所有怪物 AD/AP +15%（StatBonus 百分比與難度 +32% 相加）、護甲 +45 |
| ≥3 | 金幣花費 ×1.25（`goldCostMultiplier` → 商人記憶／精華、祭壇服務費）；獲得經驗 ×0.8（`gainedExpMultiplier`）；英雄受到的護盾 ×0.65 |
| ≥4 | 每房幻膚機率 +10%（`addedMirageChance`，幻膚開著才有用）；元素狀態持續時間 ×1.4（所有 ElementalStatusEffect，敵我都是） |
| ≥5 | 首領與小頭目攻速 +20%、移速 +20% |
| ≥6 | 首領與小頭目造成傷害打到英雄（Se_Elm_Fire 燃燒除外）→ 迷惘：近戰英雄 30 層、遠程 90 層（已有就加層並重設時間） |

C# 預設（不用）：3/15/50/0.2/0.15/20/0.25/0.2/0.35/0.2/0.4/20/20。預製值：2/10/40/0.2/0.15/45/0.25/0.2/0.35/0.1/0.4/20/20。

「首領」＝`IsAnyBoss`（BossMonster、MonsterType.Boss、MonsterType.MiniBoss）。

## 裝飾（純畫面）

- `Se_LimboBossDecorator`：首領／小頭目身上循環播放 fxLoop；不可淨化、不是增益、死亡時消失。本作：腳下暗紅旋轉虛線環＋往上飄的餘燼。
- `RoomMod_Limbo_Decorator`：世界生成後加到**首領房以外**的每個節點（visibilityOnWorld＝Hidden，地圖上看不到）；在房間外圍放裝飾、關掉其他環境粒子。
  官方覆寫 `depthOverride: 6` → 每一層都用最完整的一套（lv2＋lv4＋lv6）。本作：可走區域外圍的暗紅結晶碎片（密度 0.1×2.5）、不畫螢火蟲。
- `LimboObject`：場景物件在靈薄獄時顯示／隱藏（大廳地形材質、天空盒換掉 `UI_Lobby_LimboDecorator`）。本作沒做。

## 紀錄與結算

- `DewGameResult.limboDepth`＝深度；結算畫面用深度圖示取代難度圖示。
- 勝利時，若本地玩家角色的 `completedLimboDepth` < 深度 → 更新並存檔（觸發成就事件）。全體 `total.completedLimboDepth` 取各角色最大值（外觀商店條件 LimboMaxDepth）。
- 統計：Nightmare 與 Limbo 共用高難度勝場與夢魘擊殺數（`DewSave`、`StatisticsManager`）；預設偏好若是 diffLimbo 會被重設成 diffNormal。
- 本作：玩家檔案 `profile.heroes[id].limboDepth`（`src/run/mastery.js recordResult`，同一局只算一次）；大廳卡片顯示所選角色的最深通過、已通過的深度按鈕是金色；結算畫面顯示深度與紀錄。

## 本作沒做的（規格依賴本作沒有的系統）

星塵（首領星塵 +7）、成就（OnLimboDepthComplete）、外觀商店條件、名牌 Nametag_Limbo_PainBreedsVictory、多人（中途加入、隊友紀錄檢查）、
Quest_Limbo／Quest_ShapeOfDreams（空殼任務：靈薄獄銷毀「夢的形狀」任務、改開 Quest_Limbo；本作沒有任務系統）、分析紀錄、LimboObject 場景開關、Nightmare 共用勝場統計（本作沒有分難度的勝場統計）。

## 假設

- 幻膚：本作是整局開關；靈薄獄預設開（`MIRAGE_RULES.defaultOn.limbo`），讓深度 4 的 +10% 有作用；玩家仍可在大廳關掉。
- AD/AP 換算：規格 StatBonus 百分比相加 → 本作在已乘 (1+32%) 的值上再乘 (1+47%)/(1+32%)；小頭目的強度加成本作是另外相乘（沿用舊做法）。
- 技能急速：(難度急速＋40) 換成冷卻倍率後，以比值乘在怪物原本的冷卻倍率上（召喚物若沒帶難度倍率會略有出入）。
- 移速：規格 movementSpeedMultiplier += % → 本作加「基礎移速×%」。
- 金幣花費：套在商人記憶／精華價格、指引祭壇、末日之口、昇華祭壇（本作有的金幣花費點）；乘在四捨五入之前。
- 房間裝飾的密度在本作格子上 ×2.5（畫面調整，規格道具節點比本作格子稀）。
