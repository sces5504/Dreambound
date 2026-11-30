# 批次 memories_epic_legendary：可掉落的史詩記憶（2026-11-27 夜）

這一批只做**史詩**記憶（規格 `St_E_*`，loot `skill.0035–0056`）。傳說記憶由另一個批次負責。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/memories_epic_legendary.js` | 22 筆技能資料（slot `any`、rarity `epic`）、zh-TW 名稱與說明、行為驗證、特效配方 |
| `src/sim/batches/memories_epic_legendary.js` | 合併處理器（行為名一律 `ep` 開頭，避免和其他批次撞名） |
| `src/sim/batches/memories_epic_legendary_a.js` | 0035–0045 的處理器＋本批次共用小工具（targetPoint、targetEnemy、syncBonus、selfDamage…） |
| `src/sim/batches/memories_epic_legendary_b.js` | 0046–0056 的處理器 |

數值來源：`spec/skills/St_E_*.md`（冷卻、充能、說明係數）＋ `assets/by_type/Ai_E_*／Se_E_*.json`（實際參數，優先於 C# 預設值）＋ `behavior/csharp/*.cs`（行為）。
ScalingValue 的 `basicAddedMultiplierPerLevel ÷ 0.25 = m`；`base + lvlFactor × 等級` 寫成 `xBase／xPerLevel`。

## 完成清單（規格類別 → 本作 id／名稱，名稱都是本作命名）

| 規格 | 本作 id | 名稱 | 行為 |
|---|---|---|---|
| St_E_AntiGravity | skill.anti_gravity | 倒懸 | epAntiGravity |
| St_E_Blink | skill.blink_burst | 燼閃 | epBlinkBurst |
| St_E_ChainLightning | skill.chain_lightning | 躍光鏈 | epChainLightning |
| St_E_ClutchesOfMalice | skill.clutches_of_malice | 血蔓攫 | epClutches |
| St_E_CrimsonLance | skill.crimson_lance | 赤冥槍 | epCrimsonLance |
| St_E_DoomsdayMeteor | skill.doomsday_meteor | 劫火隕星（終極） | epDoomsdayMeteor |
| St_E_FinalExplosion | skill.final_explosion | 殉光 | epFinalExplosion |
| St_E_FlameJet | skill.flame_jet | 焰流 | epFlameJet |
| St_E_Harvest | skill.harvest_mark | 刈印 | epHarvest |
| St_E_JusticeGuillotine | skill.justice_guillotine | 斷罪巨劍（終極） | epJusticeGuillotine |
| St_E_LizardlyBlessing | skill.lizardly_blessing | 鱗雷祝 | epLizardly |
| St_E_MassCleanse | skill.mass_cleanse | 淨域 | epMassCleanse |
| St_E_MysticDagger | skill.mystic_dagger | 祕匕 | epMysticDagger |
| St_E_Permafrost | skill.permafrost | 永霜境（終極） | epPermafrost |
| St_E_Rewind | skill.rewind_memory | 回溯 | epRewind |
| St_E_SearingCharge | skill.searing_charge | 焰刃突 | epSearingCharge |
| St_E_ShadowVolley | skill.shadow_volley | 影連矢 | epShadowVolley |
| St_E_SliceThroat | skill.slice_throat | 暗弧刃 | epSliceThroat |
| St_E_StygianRush | skill.stygian_rush | 冥衝 | epStygianRush |
| St_E_UmbralEdge | skill.umbral_edge | 幽鋒 | epUmbralEdge |
| St_E_VileStrike | skill.vile_strike | 隱斬 | epVileStrike |
| St_E_WinterDive | skill.winter_dive | 凜墜 | epWinterDive |

22 個都通過 `tests/skills.test.mjs`（能施放、發出 skill.fx、打到敵人），內容規約與特效配方檢查也都通過。

## 本作設計／假設（偏離規格或規格沒寫的地方）

- **使用者規則「招式不影響移動」**：劫火隕星的 3 秒引導（規格要站著不動）、焰流噴火時自身緩速 40%、冥衝蓄力時自身緩速 15%、幽鋒開場自身緩速 30%，本作都不套用。
- **單人遊戲的「友方」＝英雄**：淨域只有英雄站在淨化範圍內才得到不可阻擋與淨化；永霜境的護盾與護甲直接給英雄。
- **劫火隕星**：規格目標含自己（targets 15＝Self|Neutral|Enemy|Ally），所以英雄站在落點內也會受到同樣傷害與暈眩；本作設計：自傷**不會致死**（剩 1 點生命）、不附加火焰層；16 顆小火球只打敵人。
- **殉光**：犧牲 40% 最大生命時最多扣到剩 1 點（單人遊戲死亡即結束）；若犧牲原本足以致命，爆炸傷害 +150%（規格是「已死或被犧牲殺死時」）。
- **赤冥槍**：命中英雄級首領（`enemy.boss`）時額外 15% 最大生命傷害並暴擊、槍停在首領身上；規格「摧毀這個記憶、擊殺首領得到其獨特記憶／精華」屬於 run 層，**尚未接通**：模擬目前只把技能在本房間停用（`skill.state.spent`），並寫入 `world.flags.crimsonLanceLodged = { uid, skillId, level, bossId }`。
- **回溯**：規格要求先用過其他記憶才能施放；本作設計：沒有可回溯的記憶時也能施放（只給強化），這時下一次普攻命中也能觸發強化（否則測試場裡無法驗證）。「該次施放」以施放後 3 秒內該技能槽的傷害判定（`armedTime`，規格是那次施放的實例存活期間）。
- **斷罪巨劍**：規格說明寫「生命 ≤30% 時倍率最大」，但行為程式是 `lerp(1, 2, 失去生命比例)`、沒用到門檻值；本作照行為程式。
- **暗弧刃**：外緣判定距離 ≥3.5 格（規格碰撞體尺寸沒給，假設）。
- **冥衝**：命中後的打擊範圍半徑 2.5（規格碰撞體尺寸沒給，假設）；蓄力逾時 3.5 秒取消並返還 70% 冷卻。
- **躍光鏈**：彈跳範圍 6 格取施放指示半徑（假設）；彈跳挑選照規格分數（被打次數少、其中最遠）。
- **焰流**：火焰彈以每 0.125 秒一次的長方形範圍即時判定（規格是減速飛行的火焰彈；本作簡化，每個敵人每 0.125 秒最多受一次傷害）。
- **燼閃**：規格資料 `enableGoBack = 0`，所以沒有「返回原位」第二段。
- **鱗雷祝**：金幣直接加到 `world.stats.goldGained` 並發 `gold.gain`（同 progression.js 擊殺金幣）。
- 限時護甲／暴擊率用 `syncBonus`（每 tick 同步，換裝重建英雄後自動補上、到期移除）；升級時 progression.js 會把 `hero.armor` 重設，所以殉光與永霜境在 init 掛了 `onLevelUp` 清旗標（`armorBonusSurvivesLevelUp`），下一個 tick 重新加上，到期不會扣成負護甲。
- **焰流**：噴火 0.5 秒後可以用迴避中斷（規格 cancelable、uncancellableTime 0.5）。劫火隕星的引導、影連矢的連射、冥衝的蓄力期間不能迴避（規格也不能取消）。

## 請使用者決定的地方

- **殉光在 1 點生命時**：因為「犧牲不致死」，生命很低時犧牲幾乎沒有代價，卻固定得到 +150% 爆炸傷害（冷卻只有 3 秒）。若覺得太強，可改成「犧牲致命時照樣致死」（照規格）或拿掉 +150%。
- **劫火隕星自傷**：機器人（autopilot）會對近處敵人施放，自己剩 1 點生命並暈眩 3 秒；掉落 RNG 改變後可能影響 `flow › 首領勝利` 或平衡模擬。
- **特效沒有在圖鑑預覽過**：為了不超過「同一主特效最多 4 個技能」，有幾個配方是挑用量少的特效（燼閃落點用 nature/tornado 上色成火焰、鱗雷祝電擊用 lightning/lightning-strike、赤冥槍投射物用 projectiles/flare＋ice-lance、躍光鏈的 chain-lightning 沒有依距離縮放）。請在圖鑑按「預覽」看一次再調。

## 需要改共用檔的地方（給整合的人）

1. **赤冥槍的 run 層**：在 `src/run/session.js`（或 run.js）讀 `world.flags.crimsonLanceLodged`：首領被擊殺時從配裝移除該 uid 的記憶，並掉落首領的獨特記憶／精華（沒有就掉一把同等級的赤冥槍；規格 `Se_E_CrimsonLance_BossDrop`）。
2. **循環 import 注意**：批次檔 import `../hero.js` 或 `../essences.js` 會讓 `essences.js`／`room_mods.js` 在 `batches/index.js` 初始化前執行（`BATCH_*_HANDLERS` TDZ 錯誤）。本批次因此在 `_a.js` 自己寫了 `aimAngle`、`addBuff`、`attackSpeedNow`。BATCH_GUIDE 說「可以 import essences.js 的 addBuff」在目前的載入順序下不安全，建議改指南或讓 `ESSENCE_HANDLERS` 等延遲合併批次。
3. **回放基準**：新增可掉落記憶會改變掉落 RNG，`replay`／`assets` 測試需要 `npm run goldens`（等所有批次完成後一起重生）。
4. 特效主特效上限（4 個）是所有批次共用的；本批次已盡量挑用量少的特效當第一個，整合後若超過請再調整。
5. `CLAUDE.md` 檔案地圖與 `docs/PROGRESS.md`：加上 `src/sim/batches/memories_epic_legendary_a.js／_b.js` 與本說明檔（本批次沒有改共用檔）。

## 沒做完

無（22 個史詩記憶全部完成）。
