> 2026-11-27 收尾：貓之友、敲竹槓已啟用（見 PROGRESS「收尾決策」）。
> 2026-11-27（幻膚）：清明之星啟用——迷惘來自新的幻膚系統（`src/sim/mirage_skin.js`，幻膚・迷惘的怪物打到你）；處理器 `starIgnoreDelusion`（`src/sim/batches/stars_more.js`）設 `hero.ignoreDelusion`，判定在 mirage_skin.js `addDelusional`（擋下新的迷惘、0.55 秒寬限、冷卻 15／12／10 秒從最後一次擋下起算）。阿瑞娜「定論」也照規格解除迷惘（onCast `removeDelusion`）。**305／305 全部可裝。**

# 批次 stars_more：星座（局外成長）全部補齊（2026-11-27 夜）

規格：`catalogs/stars.json`（305 顆）、`spec/stars/*.md`、`behavior/csharp/Se_Star_*.cs`、`catalogs/travelers.json`（每位角色的格數）。
結果：**305 顆全部收錄**（通用 63＋九位角色 242）；264 顆可在星座盤選用，41 顆標 `unavailable`（2026-11-27 再開放 13 顆 → 277 可用、28 unavailable；2026-11-27 晚再開放 25 顆 → **302 可用、3 unavailable**）（本作沒有那個系統或要改技能處理器本身，圖鑑看得到、星座盤灰掉）。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/stars.js` | 原本 36 顆通用星＋**每位角色格數 `HERO_STAR_SLOTS`**（規格 maxCount，以角色 `sourceRef` 為鍵）＋`starSlotsFor`、`starFitsHero`、`fitStars`（放格子的規則） |
| `src/content/batches/stars_more.js` | 其餘 27 顆通用星、zh-TW 文字、行為驗證（檢查 `values`、效果清單引用的參數鍵、彈性星要有 skillRef） |
| `src/content/batches/stars_more_heroes.js` | 九位角色的專屬星（D/L/I/F）。`heroRef`＝規格 hero.000X、`heroId`＝本作 id；彈性星 `skillRef`＝規格 skill.00xx |
| `src/sim/stars.js` | `applyStars`（擋掉別人的專屬星、彈性星沒裝技能就不套用、傳 `{ level, skill, stacks }`）、`starValue`（支援 `params.effects` 一星多效果）、`starMaxHp`（run 層最大生命） |
| `src/sim/batches/stars_more.js` | 處理器：`starMods`（資料驅動：永久／條件期間／事件後／條件增傷／受傷倍率）與特殊機制（金幣、首領獎勵、致命保護…）；`STAR_MAXHP_STEPS` |
| `src/sim/batches/stars_more_kit.js` | 效果清單引擎 `applyMods`（可撤銷）、`every` 輪詢、`onHurt`、`cutDodge`… |
| `src/sim/batches/stars_more_skill.js` | 彈性星 `starSkillMods`：改冷卻／充能／傷害／參數，命中後與施放後效果 |
| `src/run/star_effects.js`（新檔） | run 層效果：起始金幣／夢塵、每區金幣／夢塵／寒冷記憶、商店價格倍率與多進貨、拆解（加成、換金幣、拆解攻速層數）、指引祭壇折扣與增生 |
| `src/ui/star_board.js` | 星座盤：通用星＋**目前角色**的專屬星、四類格數、溢出到彈性格的標示、「需裝備：技能」、unavailable 灰掉；玩家檔案改為 `starsByHero[角色]`（舊的 `stars` 當預設） |
| `tests/stars_hooks.test.mjs`（新檔） | 21 項：技能處理器掛點（每顆星裝上後行為改變、沒裝不變）、叼金／護群／分光、地圖迷霧與預見／晶視、白金幣刷新貨架 |
| `src/run/map_fog.js`（新檔） | 地圖迷霧（規格 ZoneManager：走過的與相鄰節點、首領看得到；其餘顯示「？」）＋`hiddenNodes` |
| `tests/stars.test.mjs` | 17 項：資料完整、說明無殘留佔位、專屬／彈性限制、格數、最大生命一致、每位角色帶滿星打 15 秒無 NaN、金幣與商店、條件星 |

## 規則（本作設計，已寫在 content/stars.js 檔頭）

- 規格的彈性格可放任何星且不減弱；本作：星先放自己類別的格，滿了放彈性格；彈性星先放彈性格，滿了放任何空格；不做「放錯類別減弱」。
- 使用者指示「全部解鎖」：格數用 maxCount、星等用最高等級。
- 「前 N 個世界」限定的暫時星：用 `world.encounter.zoneIndex < N` 判斷（原本一律生效）。
- 「每進一個世界」類：第一個區域也算一次。
- 「沒有重複的旅人記憶」：2026-12-04 起照規格判斷（Q、R 可以裝同一個記憶，heroes_more_common.js sameTravelerMemory）；對隊友的效果只算自己或標 unavailable。

## 動到別人的檔案（最小改動，請合併時留意）

- `src/run/run.js`：除了我負責的 `validStars`、`heroMaxHp`、`stockShop`，另外加了**一行掛點**：`newRun`（`starsOnNewRun`）、`advanceZone`（`starsOnZoneEnter`）、`dismantle` 與 `dismantleEquipped`（夢塵計算改呼叫 `starsOnDismantle`；沒有星座時結果相同）、`useGuidance`（價格改 `guidanceCost`、成功後 `starsOnGuidance`）。`validStars` 多一個 `heroId` 參數。
- `src/ui/screen_select.js`：星座按鈕的數量與開新局改用 `starsForRun(content, loadProfile(), hero.id)`，`openStarBoard` 多傳 `heroId`（4 處小改）。
- 2026-11-27 晚（再開放 25 顆）動到的共用／別人的檔案（都是 opt-in：沒裝星時行為不變）：
  `src/sim/skills/hero_rimeforge.js`（frostDome 中心可移動＋chaseDome）、`hero_rivetshade.js`（inkNail starAmp／落空、crossEdge 藍之型蓄力＋recast）、
  `src/sim/batches/heroes_more_aurena.js`（暖裂 freeBurst、迫脈 canUse、迴響圈蓄力＋遍照，拆成 lockEchoCooldown／echoRingTicks）、
  `heroes_more_nachia.js`（葉旋步自己／護甲、葉犬攻速、月契躍 noCast、林息令瞬移）、`heroes_more_summons.js`（召喚物護甲加 buffs 的 armor，一行）、
  `heroes_more_b_yubar.js`（墜星劫 AD、以太突進、新星爆自爆；recast 拆出 explode）、`heroes_more_bismuth.js`（燼環 recast／step 衝刺＋hitsInside，燼環屬於主代理正在改的區域）、
  `src/sim/combat.js` heal（`target.onHealed` 掛點，一行）、`src/sim/hero.js`（itemState 有紀錄就照存的鍵帶回，一行）、`src/run/session.js`（syncPersist 讀 params.persistKeys；商人旁互動＝白金幣刷新）、
  `src/run/run.js`（`refreshShop`）、`src/ui/screen_map.js`＋`style.css`（地圖迷霧）、`src/ui/hud.js`（商人提示多一行白金幣刷新，主代理正在改的檔案）。
- `CLAUDE.md` 檔案地圖要補（2026-11-27 晚再加）：`src/run/map_fog.js`（地圖迷霧）、`tests/stars_hooks.test.mjs`。
- `CLAUDE.md` 檔案地圖要補：`src/run/star_effects.js`（星座的 run 層效果）、`src/sim/batches/stars_more_kit.js`／`stars_more_skill.js`、`src/content/batches/stars_more_heroes.js`。

## 需要改共用檔才能做的（建議）

- `src/sim/skills/skill_common.js` `tickCharges`：只處理 maxCharges > 1，迴避被星降到 1 次充能時不會回復。我在 kit 裡用輪詢補上（`watchSingleCharge`），共用檔修好後可刪。
- 金礦石（`src/sim/room_mods.js` breakProp）沒有掛點：Lacerta／Aurena 的 BonusFromStones 標 unavailable。加一個 `hero.hooks.onPropBreak` 就能做。
- 擊殺掛點 `hooks.onKill` 沒傳兇手：Nachia SummonKillGold 分不出是召喚物殺的。
- 撿精華流程（`pickUp` 的 firstGemBonus）：Cetus FirstColdGemQualityBoost 需要同樣的掛點（「第一顆寒冷精華」）。
- `rooms.js` 商人房只有 4 個 `shopStands`：多進貨的星（MoreShopItems、Lacerta ShopMoreItemsWithPenalty）多出的 2 件會疊在預設位置 (15,12)，建議再加 2 個攤位。
- `heroMaxHp`（run 層）不含角色被動加的最大生命（例：emberanvil 的被動 +80）。不是星座造成，但存檔的生命上限會比房內小。
- 圖鑑（`screen_codex.js`）星座分頁會列出全部 305 顆（含各角色專屬）；建議在卡片副標加上角色名（`heroRef` → 角色）與「需裝備：技能」、unavailable 提示，並可依角色篩選。

## 2026-11-27 晚：再開放 25 顆（技能處理器掛點、召喚物、迷霧、白金幣）

**掛點機制**：`starSkillMods` 多了 `flags { 名稱: 值 }`（寫進 `skill.params.star`）與 `dmgField { 段: { 欄位: 值 } }`。技能處理器讀 `skill.params.star?.<名稱>`；
沒裝星時是 undefined，行為完全不變（全套測試與重播基準不用重生）。值是 true 或 params 的鍵（依星等取值）。內容驗證會檢查 flags 引用的鍵存在。

| 星 | 處理器（檔案）| 掛點 | 備註 |
|---|---|---|---|
| 追霜 Cetus EM_ChaseTarget | frostDome（sim/skills/hero_rimeforge.js）| chaseSpeed 5、chaseRadius 15 | 中心追向 15 格內最近敵人，沒有就追自己（規格 ChaseTarget）|
| 宿印 Husk DE_HighAmpMissReset | inkNail（hero_rivetshade.js）| persistAmp、missReset；set ampPerHit 0.04、persistKeys ["starAmp"] | 增幅跨房跨區保留（本作原本每房重設）；整發落空歸零 |
| 藍之型 Husk LA_BlueFormOnly | crossEdge（hero_rivetshade.js）| blueOnly、invulnAdd 0.5、chargeRange 0.2、chargeTime 1 | 只剩旋轉型；蓄力（再按＝放開）提早結束無敵 |
| 蓄印 Aurena CR_ChargedCast | aurenaEchoRing（heroes_more_aurena.js）| chargeMax 3、rangeAmp 0.25、effectAmp 0.5 | 在腳下展開；echoRing 拆成 lockEchoCooldown／echoRingTicks（沒裝星時順序與數值相同）|
| 遍照 Aurena CR_GlobalHeal | 同上 | globalHeal 0.7 | 本作設計：旅人＝自己與召喚物 |
| 雙重理論 Aurena DT_TwiceWithPenalty | aurenaPressingPulse | empoweredOnly；set empowerCount 2；冷卻 +1 | |
| 閃金／淨金 Aurena GB_* | aurenaWarmRift（burstCost）| freeAfterDodge 3／freeNoWither | 「只在戰鬥中」＝房裡有活著的敵人 |
| 奔火 Bismuth IT_SmallerRingAddDisplacement | bismuthEmberRing（heroes_more_bismuth.js）| dashes 2、dashDistance 4、dashSpeed 25 | 新增 recast／step（只有星會設 recastUntil）|
| 芬里爾之誓 Nachia MP_StrongerFenrirNoCast | nachiaMoonPact | noCast；add fenrirArmorBase 60；dmgScale claw 0.3 | |
| 召返 Nachia NW_Teleport | nachiaGroveCommand | teleport | 不動的召喚物、跳躍中的月獸除外 |
| 葉犬咒牙 Nachia SC_AtkEffect | （資料）| dmgField bite.attackEffect 0.3 | 葉犬狂奔（SC_AtkSpd）的攻速部分也接上：spawnHaste／spawnHasteTime |
| 獨舞／鐵步舞／長舞 Nachia L_*Waltz | nachiaLeafWaltz；召喚物護甲讀 buffs（heroes_more_summons.js）| selfMul／armor 50＋scale buffRadius＋迴避冷卻／dodgeCharges −1＋scale buffTime | L 類但加 skillRef skill.0066（葉旋步）|
| 星墜之力 Yubar CC_IncreaseAD | starCataclysm（heroes_more_b_yubar.js）| adInstead | 攻擊力％取代法力％，再給同％攻速 |
| 以太突進 Yubar EI_DashNoProjectile | etherLoop | dash 9、dashTime 0.4、window 1.5 | 規格 _Dash prefab；判定寬＝乙太半徑（假設）|
| 自爆星 Yubar SN_AutoExplosion | novaBurst（recast 拆出 explode）| autoBurst | 沒有吟唱動作、蓄滿自動爆 |

**召喚物／友方星**（`src/sim/batches/stars_more.js`；本作設計：單人遊戲的友方＝自己的召喚物）：
叼金 `starSummonGold`（onHit 看 tags.summon 且這下打到 hp ≤ 0）、護群 `starAllyUnstoppable`（hmOnBenefit，每目標 5 秒、召喚物 ×1.7）、
分光 `starShareHeal`（combat.js heal 的 `target.onHealResult`；7 格內生命比例最低的友方，溢補也算，2026-12-04）。

**地圖迷霧＋預見／晶視**：`src/run/map_fog.js`（通用機制，規格 ZoneManager SetCurrentNodeIndexAndRevealAdjacent）＋`screen_map.js` 顯示「？」（`k-unknown` 樣式）；
星座在 `star_effects.js starsOnZoneEnter` 用種子雜湊從迷霧節點挑 n 個（不含首領）記在 `run.revealed = { zone, nodes }`。只影響畫面。

**白金幣**：`run.platinum`。白金之星（開局與每區 +n，最多 3）、白金戰利（首領／小頭目 30–60%，`starsOnBossKill`）。
在商人旁按互動鍵（手上沒東西時）呼叫 `run.js refreshShop`：沒賣出的每格換同類新貨（用掉落亂數、價格重算）。HUD 提示在 hud.js 商人分支（一行）。

**順手修正**：`stars_more_skill.js` 的 `cdrOnKill／cdrRatioOnKill` 原本永遠不觸發（onSkillHit 在 combat 設 result.killed 之前執行）→ 改看 `t.hp <= 0`（收割一槍、斷鏈現在真的會減冷卻）；
火心（IT_InnerDamage）原本設了 `hitsInside` 但燼環沒讀 → 燼環 filter 讀它。
群護（L_SummonBonus 的 summonsNear）與犬群之力（packAp）原本找 `summonerId`（敵人召喚物的欄位），英雄的召喚物用 `ownerId` → 永遠不生效；改成兩者都認。
擊殺類效果排除道具（金礦石）。

## 仍然 unavailable（3 顆）—— 舊紀錄，現在 0 顆

- ~~清明之星（L_IgnoreDelusion）~~：2026-11-27 啟用（幻膚系統）。
- 貓之友（Mist I_BonusOnCatPet）：本作沒有貓。
- 敲竹槓（Aurena I_GoldOnMerchantDamage）：商人不是可被攻擊的實體（只是 room.altar 一個點，道具實體一律畫成金礦石），且第一次進商人房時房內得到的金幣不會寫回 run（clearMark 只在已清房間建立）；要做需要商人實體與商人房的金幣寫回。

## 尚未做（unavailable，28 顆；2026-11-27 開放 13 顆，見下）—— 舊紀錄，晚上再開放 25 顆，見上

**2026-11-27 開放**（系統已存在：混沌祭壇、末日之口、崩解祭壇、礦石、精華的 run 層欄位）：命運交易、太初之星、序亂之星、淨口之星、買賣藥香、
Mist 故人之禮、Lacerta 敲礦、Aurena 富礦、Cetus 初霜、Bismuth 知識之書／我們的故事／金屬晶、Yubar 拆祠。
實作：run 層在 `src/run/star_effects.js`（startGem、chaosChoices、chaosGold、doubleChaos、mawDiscount、disintegrateDust、dismantleReroll、firstColdGem、knowledgeBook），
掛點在 `src/run/room_props.js`（混沌、末日之口、崩解）與 `src/run/run.js`（拆解、placeHeld、首領／小頭目）；房內在 `src/sim/batches/stars_more.js`（starStoneBonus、starTradePotion）。
本作設計：故人之禮／金屬晶／我們的故事的精華開局直接鑲進第一個空插槽（規格掉在腳邊）；知識之書直接讀掉；命運交易換到的物品放回原位；
買賣藥香「每次進商人房」計次（模擬讀不到 run）；淨口之星的 F 提示價格由 hud.js 自己算（沒打折，編輯面板的價格正確）。

仍然沒有的系統：迷惘（IgnoreDelusion）、白金幣與刷新貨架（ShopRefreshToken、Husk BossKillPlatinumCoin）、貓（Mist BonusOnCatPet）、地圖迷霧（Aurena／Bismuth RevealWorld）、
打商人（Aurena GoldOnMerchantDamage）、隊友（Aurena ShareHeal、Nachia AllyUnstoppable）。
缺掛點：Nachia SummonKillGold（onKill 分不出召喚物；召喚物檔案屬於另一個批次）。
要改技能／召喚物處理器本身（18 顆）：Cetus EM_ChaseTarget、Husk DE_HighAmpMissReset、LA_BlueFormOnly、Aurena CR_ChargedCast、CR_GlobalHeal、DT_TwiceWithPenalty、GB_NoSacrificeAfterDodge、GB_NoWitherNoSacrifice、Bismuth IT_SmallerRingAddDisplacement、Nachia MP_StrongerFenrirNoCast、NW_Teleport、SC_AtkEffect、SelfWaltz、WaltzArmor、WaltzDurationWithPenalty、Yubar CC_IncreaseAD、EI_DashNoProjectile、SN_AutoExplosion。

## 近似實作（可選，但說明裡寫了「假設」或「本作未做」）

約 60 顆：例如「每次命中延長持續時間」改為固定延長、「最遠距離命中才爆炸」改為每次命中爆炸、「不再治療」之類的代價沒做、致命保護改為每個房間一次。逐條見各星的說明文字（搜尋「假設」「本作」）。

## 已知

- `npm test`：星座 17 項全過；全套 212 通過、7 失敗，失敗的都是重播基準（replay／assets：「現在不能選路」）。驗證過：在副本裡只載入 stars_more 批次、並把我在 run.js 加的掛點全部拿掉，這 7 項照樣失敗，所以不是星座造成的（推測是其他批次改了掉落池／流程，需要 `npm run goldens` 重生）。

## 對照表（規格類別名 → 本作 id／名稱）

狀態：✓ 照規格、≈ 近似（說明裡寫了假設／本作未做）、✗ unavailable。

| 規格 | 本作 id | 名稱 | 角色 | 狀態 |
|---|---|---|---|---|
| Se_Star_Aurena_D_AbilityPower | star.aur_ability_power | 金思 | 伊芮 | ✓ |
| Se_Star_Aurena_D_AtkSpd | star.aur_attack_speed | 金腕 | 伊芮 | ✓ |
| Se_Star_Aurena_D_AttackDamage | star.aur_attack_damage | 金拳 | 伊芮 | ✓ |
| Se_Star_Aurena_D_BonusStatOnLowHp | star.aur_low_hp_power | 險中求 | 伊芮 | ✓ |
| Se_Star_Aurena_F_CR_ChargedCast | star.aur_chain_charged | 蓄印 | 伊芮 | ✓（2026-12-04：3 秒蓄滿、4 秒自動放出、90% 算滿；再按＝放開） |
| Se_Star_Aurena_F_CR_EarnGold | star.aur_chain_gold | 點金印 | 伊芮 | ✓（2026-12-04：每下 0.8＝每秒 2 × 0.4；小數累積代替隨機取整） |
| Se_Star_Aurena_F_CR_GlobalHeal | star.aur_chain_global | 遍照 | 伊芮 | ≈（旅人＝自己與召喚物） |
| Se_Star_Aurena_F_CR_NoHealCooldownReduction | star.aur_chain_cdr | 斷鏈 | 伊芮 | ✓（2026-12-04：不再治療；擊殺減需求 15%，圈存續的鎖定期間也減） |
| Se_Star_Aurena_F_DT_LowerThresholdBiggerHeals | star.aur_theory_low | 險論 | 伊芮 | ✓（2026-12-04：門檻 40%、強化治療 ×1.4） |
| Se_Star_Aurena_F_DT_TwiceWithPenalty | star.aur_theory_twice | 雙重理論 | 伊芮 | ✓（2026-11-27 晚接上） |
| Se_Star_Aurena_F_DT_UnstoppableAndRemoveDelusion | star.aur_theory_steady | 定論 | 伊芮 | ✓ |
| Se_Star_Aurena_F_GB_LessDamageLessSacrifice | star.aur_burst_light | 薄金 | 伊芮 | ✓ |
| Se_Star_Aurena_F_GB_NoSacrificeAfterDodge | star.aur_burst_dodge | 閃金 | 伊芮 | ✓（2026-12-04：一次迴避只免費一次；戰鬥判定在施放時） |
| Se_Star_Aurena_F_GB_NoWitherNoSacrifice | star.aur_burst_clean | 淨金 | 伊芮 | ✓（2026-11-27 晚接上） |
| Se_Star_Aurena_F_RE_AtkEffect | star.aur_reduce_effect | 碎金附咒 | 伊芮 | ✓（2026-12-04：每發只有第一個命中觸發） |
| Se_Star_Aurena_F_RE_CooldownButNoHeal | star.aur_reduce_cd | 冷還原 | 伊芮 | ✓（2026-12-04：不再碰撞／治療友方） |
| Se_Star_Aurena_F_RE_MoreProjMoreSacrifice | star.aur_reduce_more | 多屑 | 伊芮 | ✓ |
| Se_Star_Aurena_I_BonusFromStones | star.aur_stone_bonus | 富礦 | 伊芮 | ✓（輪詢倒下的礦石；2026-12-04 每房預設的夢塵石也算） |
| Se_Star_Aurena_I_GoldEveryZone | star.aur_zone_gold | 路費 | 伊芮 | ✓ |
| Se_Star_Aurena_I_GoldOnMerchantDamage | star.aur_merchant_hit | 敲竹槓 | 伊芮 | ✓（2026-12-04：上限記在星的跨房狀態，每位玩家、每位商人各算） |
| Se_Star_Aurena_I_PotionGold | star.aur_potion_gold | 藥錢 | 伊芮 | ✓ |
| Se_Star_Aurena_I_RevealWorld | star.aur_reveal | 預見 | 伊芮 | ✓（迷霧簡化：揭露即全顯示） |
| Se_Star_Aurena_L_Armor | star.aur_armor | 金甲 | 伊芮 | ✓ |
| Se_Star_Aurena_L_ArmorOnLowHp | star.aur_low_hp_armor | 危甲 | 伊芮 | ✓ |
| Se_Star_Aurena_L_HealAmpOnLowHp | star.aur_low_hp_heal | 危癒 | 伊芮 | ✓（2026-12-04：給友方的治療也放大 hero.healDealtAmp；暴擊標記沒做） |
| Se_Star_Aurena_L_HealAmpWithPenalty | star.aur_heal_risk | 以傷換癒 | 伊芮 | ✓（2026-12-04：給友方的治療也放大） |
| Se_Star_Aurena_L_ShareHeal | star.aur_share_heal | 分光 | 伊芮 | ✓（2026-12-04：7 格、含溢補、滿血友方也可；友方＝召喚物＋隊友） |
| Se_Star_Aurena_L_SpeedOnDamage | star.aur_hurt_speed | 驚走 | 伊芮 | ✓（2026-12-04：1.5 秒） |
| Se_Star_Bismuth_D_AtkSpd | star.bis_attack_speed | 晶弦 | 綴頁 | ✓ |
| Se_Star_Bismuth_D_AtkSpdFromDismantle | star.bis_dismantle_speed | 拆中悟 | 綴頁 | ✓（2026-12-04：角色記憶＝史詩、獨特＝傳說倍率；夢塵倍率相乘；重複記憶判定） |
| Se_Star_Bismuth_D_BonusAttackEffect | star.bis_bonus_arrow | 副矢 | 綴頁 | ✓（2026-12-04：箭只觸發攻擊效果、不造成傷害；箭沒有畫面） |
| Se_Star_Bismuth_D_Conquerer | star.bis_attune | 共鳴 | 綴頁 | ✓（2026-12-04：普攻命中才疊；層數每房重來） |
| Se_Star_Bismuth_D_SkillHasteAndAutoCast | star.bis_haste_auto | 自鳴 | 綴頁 | ✓（2026-12-04：戰鬥中自動輪流施放；一律要射程內有敵人、沒有預判提前量） |
| Se_Star_Bismuth_F_DM_BonusOnFullCharge | star.bis_mind_full | 滿弦 | 綴頁 | ✓（2026-12-04：只有蓄滿多 3 發） |
| Se_Star_Bismuth_F_DM_MoreShootNoMove | star.bis_mind_still | 定弦 | 綴頁 | ≈（2026-12-04：+4 發加在上限之後；「蓄力時不能移動」待使用者決定） |
| Se_Star_Bismuth_F_DM_NonFullChargeCooldown | star.bis_mind_quick | 急弦 | 綴頁 | ✓（2026-12-04：沒蓄滿才減最大冷卻 40%） |
| Se_Star_Bismuth_F_IN_Elementals | star.bis_soul_elements | 百色魂 | 綴頁 | ✓（2026-12-04：每頁的爆炸改成隨機元素） |
| Se_Star_Bismuth_F_IN_LessCooldownLessMissiles | star.bis_soul_quick | 簡魂 | 綴頁 | ✓ |
| Se_Star_Bismuth_F_IN_MoreProjByAtkSpd | star.bis_soul_speed | 疾魂 | 綴頁 | ✓（2026-12-04：多射出每秒普攻次數頁；重複記憶時冷卻 +2） |
| Se_Star_Bismuth_F_IT_AddedDurationOnHit | star.bis_tale_extend | 長篇 | 綴頁 | ✓（2026-12-04：每命中 +0.2 秒、最多 +2 秒；沒有抽亂數） |
| Se_Star_Bismuth_F_IT_InnerDamage | star.bis_tale_inner | 火心 | 綴頁 | ✓ |
| Se_Star_Bismuth_F_IT_SmallerRingAddDisplacement | star.bis_tale_dash | 奔火 | 綴頁 | ✓（2026-11-27 晚接上） |
| Se_Star_Bismuth_F_IT_SmallerRingMoreDamage | star.bis_tale_small | 緊環 | 綴頁 | ✓ |
| Se_Star_Bismuth_F_VH_FullCharge | star.bis_heart_refill | 滿心 | 綴頁 | ✓ |
| Se_Star_Bismuth_F_VH_ResetOnDodge | star.bis_heart_reset | 閃心 | 綴頁 | ✓（2026-12-04：最多打 2 個、沒有傷害代價；重置＝減一整個最大冷卻） |
| Se_Star_Bismuth_F_VH_Shield | star.bis_heart_shield | 心盾 | 綴頁 | ✓（2026-12-04：30%，沒有重複記憶 ×2） |
| Se_Star_Bismuth_I_DismantleMemoryDreamDust | star.bis_skill_dust | 記憶熔煉 | 綴頁 | ✓ |
| Se_Star_Bismuth_I_KnowledgeBook | star.bis_knowledge | 知識之書 | 綴頁 | ≈（書直接讀掉，加到 run.chaos；2026-12-04 重複記憶判定） |
| Se_Star_Bismuth_I_RevealWorld | star.bis_reveal | 晶視 | 綴頁 | ✓（迷霧簡化：揭露即全顯示） |
| Se_Star_Bismuth_I_SecretJournal | star.bis_journal | 我們的故事 | 綴頁 | ≈（扭曲疾走加成略過） |
| Se_Star_Bismuth_I_ShopDiscount | star.bis_shop_discount | 晶幣 | 綴頁 | ✓ |
| Se_Star_Bismuth_I_TreasureWithHealthPenalty | star.bis_crystal | 金屬晶 | 綴頁 | ✓ |
| Se_Star_Bismuth_L_ContinuousSpeed | star.bis_keep_moving | 越走越快 | 綴頁 | ✓（2026-12-04：連續爬升／停下 0.25 秒後 0.5 秒降回；單一加成） |
| Se_Star_Bismuth_L_DodgeNoDashMoreCharges | star.bis_dodge_stay | 原地扭曲 | 綴頁 | ✓（2026-12-04：原地迴避，無敵約 2 tick） |
| Se_Star_Bismuth_L_SecondWindWithPenalty | star.bis_second_wind | 破碎重生 | 綴頁 | ✓（2026-12-04：25% 生命＋無敵、隨機摧毀一個記憶（含被動）、整局一次） |
| Se_Star_Cetus_D_AdApUpByBonusHp | star.cet_hp_power | 厚積 | 寒鑄 | ✓（2026-12-04 即時重算） |
| Se_Star_Cetus_D_ApUpByColdSkillCounts | star.cet_cold_mind | 寒識 | 寒鑄 | ✓ |
| Se_Star_Cetus_D_StackStatsOnTakenDamage | star.cet_hurt_power | 愈挫愈堅 | 寒鑄 | ✓ |
| Se_Star_Cetus_D_StatsUpWhileShielded | star.cet_shield_power | 盾後之思 | 寒鑄 | ✓ |
| Se_Star_Cetus_F_BA_CdReductionOnKill | star.cet_guard_kill | 退散 | 寒鑄 | ✓ |
| Se_Star_Cetus_F_BA_ChargeMsNoShield | star.cet_guard_run | 衝陣 | 寒鑄 | ✓ |
| Se_Star_Cetus_F_BA_LightningEcho | star.cet_guard_echo | 雷鳴回響 | 寒鑄 | ✓ |
| Se_Star_Cetus_F_BI_FastChargeTakeDamageUp | star.cet_throw_fast | 急鍛 | 寒鑄 | ✓ |
| Se_Star_Cetus_F_BI_MaxChargeTimePerLevel | star.cet_throw_level | 厚鍛 | 寒鑄 | ✓ |
| Se_Star_Cetus_F_BI_SelfDamageAoeCold | star.cet_throw_aura | 寒焰鍛 | 寒鑄 | ✓ |
| Se_Star_Cetus_F_EM_ChaseTarget | star.cet_dome_chase | 追霜 | 寒鑄 | ✓（2026-11-27 晚接上） |
| Se_Star_Cetus_F_EM_DamageUpSelfDamage | star.cet_dome_power | 寒噬 | 寒鑄 | ✓ |
| Se_Star_Cetus_F_EM_InfiniteDuration | star.cet_dome_infinite | 長冬 | 寒鑄 | ✓（2026-12-04 戰鬥中不收尾） |
| Se_Star_Cetus_F_FR_CdReductionOnTakeDamage | star.cet_fist_hurt | 挨揍有理 | 寒鑄 | ✓ |
| Se_Star_Cetus_F_FR_ChangeToUltHitReset | star.cet_fist_ult | 拳意終章 | 寒鑄 | ✓（需求維持 50，使用者調整） |
| Se_Star_Cetus_F_FR_RecastCdrNoKnockback | star.cet_fist_recast | 連拳 | 寒鑄 | ✓ |
| Se_Star_Cetus_I_ColdDiscountFireSurcharge | star.cet_cold_discount | 寒客 | 寒鑄 | ✓ |
| Se_Star_Cetus_I_ColdSkillOnEnterWorld | star.cet_cold_gift | 霜禮 | 寒鑄 | ✓ |
| Se_Star_Cetus_I_FirstColdGemQualityBoost | star.cet_first_cold_gem | 初霜 | 寒鑄 | ✓（裝進插槽時） |
| Se_Star_Cetus_I_GetDreamDustOnBossKill | star.cet_boss_dust | 王之殘夢 | 寒鑄 | ✓ |
| Se_Star_Cetus_I_StartWithResources | star.cet_start_res | 備料 | 寒鑄 | ✓ |
| Se_Star_Cetus_L_ArmorBuffOnShield | star.cet_shield_armor | 鍛甲 | 寒鑄 | ✓ |
| Se_Star_Cetus_L_DodgeCdReductionOnHit | star.cet_dodge_on_hit | 借力 | 寒鑄 | ✓ |
| Se_Star_Cetus_L_FrostResistAndBuff | star.cet_frost_resist | 寒中自在 | 寒鑄 | ✓ |
| Se_Star_Cetus_L_HealOnApDamage | star.cet_ap_leech | 汲寒 | 寒鑄 | ✓ |
| Se_Star_Cetus_L_IncreaseDealtShield | star.cet_shield_amp | 厚盾 | 寒鑄 | ✓ |
| Se_Star_Cetus_L_MaxHpDamagePenalty | star.cet_hp_penalty | 壯骨 | 寒鑄 | ✓ |
| Se_Star_Cetus_L_ScalingHealth | star.cet_scaling_hp | 漸壯 | 寒鑄 | ✓ |
| Se_Star_D_AbilityPower | star.ability_power | 睿思之星 | 通用 | ✓ |
| Se_Star_D_AttackDamage | star.attack_damage | 鋒芒之星 | 通用 | ✓ |
| Se_Star_D_AttackSpeed | star.attack_speed | 疾風之星 | 通用 | ✓ |
| Se_Star_D_BossDamageAmp | star.boss_damage | 屠王之星 | 通用 | ✓ |
| Se_Star_D_CritChance | star.crit_chance | 銳眼之星 | 通用 | ✓ |
| Se_Star_D_CritDamage | star.crit_damage | 裂心之星 | 通用 | ✓ |
| Se_Star_D_CritUpHitDecay | star.crit_decay | 凝神之星 | 通用 | ≈ |
| Se_Star_D_DamageBonusOnAllElemental | star.all_elemental | 萬象之星 | 通用 | ✓ |
| Se_Star_D_DarkAmp | star.dark_amp | 永夜之星 | 通用 | ✓ |
| Se_Star_D_FireAmp | star.fire_amp | 燎原之星 | 通用 | ✓ |
| Se_Star_D_LightAmp | star.light_amp | 曙光之星 | 通用 | ✓ |
| Se_Star_D_LowerADScalingAP | star.soul_bloom | 魂綻之星 | 通用 | ✓ |
| Se_Star_D_LowerAPScalingAD | star.beast_form | 獸心之星 | 通用 | ✓ |
| Se_Star_D_LowerASHigherAD | star.slow_strong | 沉鋒之星 | 通用 | ✓ |
| Se_Star_D_RiftFirstCastDamageUp | star.rift_banner | 破門之旗 | 通用 | ✓ |
| Se_Star_D_ScalingAbilityPower | star.scaling_ap | 成長之思 | 通用 | ✓ |
| Se_Star_D_ScalingAttackDamage | star.scaling_ad | 成長之刃 | 通用 | ✓ |
| Se_Star_D_ScalingAttackSpeedWithPenalty | star.gathering_storm | 聚嵐之星 | 通用 | ✓ |
| Se_Star_D_ShieldDamageAmp | star.shield_breaker | 裂幕之星 | 通用 | ✓ |
| Se_Star_D_TempAbilityPower | star.temp_ap | 初陣之思 | 通用 | ✓ |
| Se_Star_D_TempAttackDamage | star.temp_ad | 初陣之刃 | 通用 | ✓ |
| Se_Star_D_UltimateChargeSpeed | star.ultimate_charge | 天穹之星 | 通用 | ✓ |
| Se_Star_Husk_D_AttackDamage | star.husk_attack_damage | 鉚鋒 | 鉚影 | ✓ |
| Se_Star_Husk_D_CritAmp | star.husk_crit_amp | 裂鉚 | 鉚影 | ✓ |
| Se_Star_Husk_D_DamageAmpOnLowHpTarget | star.husk_execute | 斬殘 | 鉚影 | ✓ |
| Se_Star_Husk_D_DamageOverTimeCritWithPenalty | star.husk_crit_dot | 裂傷 | 鉚影 | ✓ |
| Se_Star_Husk_D_DarkAttackWithPenalty | star.husk_dark_blade | 墨刃 | 鉚影 | ✓ |
| Se_Star_Husk_D_MovementSkillHaste | star.husk_dash_haste | 影步 | 鉚影 | ✓ |
| Se_Star_Husk_D_ScalingAdAndAtkSpd | star.husk_scaling | 百鍊 | 鉚影 | ✓ |
| Se_Star_Husk_F_AS_AddedDurationOnHit | star.husk_stance_extend | 戰意不止 | 鉚影 | ✓ |
| Se_Star_Husk_F_AS_NonUltimate | star.husk_stance_common | 常備架式 | 鉚影 | ✓ |
| Se_Star_Husk_F_AS_NoShockwaveFasterAttack | star.husk_stance_dodge | 影舞架式 | 鉚影 | ✓ |
| Se_Star_Husk_F_DC_EndMovespeedToBonusAttackspeed | star.husk_veil_haste | 影散疾攻 | 鉚影 | ✓ |
| Se_Star_Husk_F_DC_EnhanceMaxStealthTime | star.husk_veil_longer | 深霧 | 鉚影 | ✓ |
| Se_Star_Husk_F_DC_RecentDamageHoTWhileStealth | star.husk_veil_mend | 霧中療傷 | 鉚影 | ✓ |
| Se_Star_Husk_F_DE_HighAmpMissReset | star.husk_mark_persist | 宿印 | 鉚影 | ✓（2026-11-27 晚接上） |
| Se_Star_Husk_F_DE_HitHealMissPenalty | star.husk_mark_heal | 噬印 | 鉚影 | ✓ |
| Se_Star_Husk_F_DE_MarkHitDodgeCDR | star.husk_mark_dodge | 印步 | 鉚影 | ✓ |
| Se_Star_Husk_F_LA_BlueFormOnly | star.husk_cross_blue | 藍之型 | 鉚影 | ≈（再按＝放開；蓄力與斬後減速依使用者規則 6 略過） |
| Se_Star_Husk_F_LA_DodgeResetOnRed | star.husk_cross_reset | 交錯閃 | 鉚影 | ✓ |
| Se_Star_Husk_F_LA_QuickBlueForm | star.husk_cross_quick | 疾交錯 | 鉚影 | ✓ |
| Se_Star_Husk_F_LA_SingleTargetCooldown | star.husk_cross_single | 孤鋒 | 鉚影 | ✓ |
| Se_Star_Husk_I_BossKillPlatinumCoin | star.husk_platinum | 白金戰利 | 鉚影 | ≈（商人旁按互動鍵刷新） |
| Se_Star_Husk_I_ShopIntimidation | star.husk_intimidate | 威嚇 | 鉚影 | ✓ |
| Se_Star_Husk_L_DodgeChargesAndRangeWithPenalty | star.husk_dodge_long | 長影步 | 鉚影 | ✓ |
| Se_Star_Husk_L_DodgeCooldownOnKillOrAttack | star.husk_dodge_kill | 殺中步 | 鉚影 | ✓ |
| Se_Star_Husk_L_DodgeCooldownOnKillWithEmptyCharges | star.husk_dodge_empty | 絕地步 | 鉚影 | ✓ |
| Se_Star_Husk_L_FatalHitProtectionWithPenalty | star.husk_fatal | 殘影求生 | 鉚影 | ✓（2026-12-04 每局一次） |
| Se_Star_I_AdditionalChaosChance | star.chaos_extra | 太初之星 | 通用 | ✓（伏擊的混沌祭壇） |
| Se_Star_I_DismantleBonus | star.dismantle_bonus | 拾荒之星 | 通用 | ✓ |
| Se_Star_I_DismantleDustToBonusGold | star.reverse_thinking | 逆想之星 | 通用 | ✓ |
| Se_Star_I_DismantleReroll | star.dismantle_reroll | 命運交易 | 通用 | ≈（換到的物品放回原位） |
| Se_Star_I_DreamDustOnKillChance | star.dust_on_kill | 夢屑之星 | 通用 | ✓ |
| Se_Star_I_ExtraChaosOptionGoldOnUse | star.ordered_chaos | 序亂之星 | 通用 | ✓ |
| Se_Star_I_FirstBossGemDrop | star.first_boss_gem | 遺寶之星 | 通用 | ≈ |
| Se_Star_I_FirstGemUpgrade | star.first_gem_upgrade | 初光之星 | 通用 | ✓ |
| Se_Star_I_GemOnMiniBossKill | star.gem_on_miniboss | 獵首之星 | 通用 | ✓ |
| Se_Star_I_GoldPerCrit | star.pickpocket | 妙手之星 | 通用 | ✓ |
| Se_Star_I_GoldRiskAndReturn | star.glass_pocket | 玻璃口袋 | 通用 | ≈ |
| Se_Star_I_KillGoldBonus | star.hoarding | 積財之星 | 通用 | ✓ |
| Se_Star_I_MawDiscountAndProtection | star.maw_polish | 淨口之星 | 通用 | ✓（F 提示價格在 hud.js，未打折） |
| Se_Star_I_MoreShopItems | star.monster_charm | 魅商之星 | 通用 | ✓ |
| Se_Star_I_MoreShrineItems | star.more_shrine_items | 豐饒之星 | 通用 | ✓ |
| Se_Star_I_ShopDiscount | star.haggler | 議價之星 | 通用 | ✓ |
| Se_Star_I_ShopRefreshToken | star.refresh_token | 白金之星 | 通用 | ≈（商人旁按互動鍵刷新） |
| Se_Star_I_StartGold | star.start_gold | 行囊之星 | 通用 | ✓ |
| Se_Star_I_StartSkill | star.start_skill | 宿慧之星 | 通用 | ✓ |
| Se_Star_L_Armor | star.armor | 磐石之星 | 通用 | ✓ |
| Se_Star_L_ArmorOnTravel | star.armor_on_travel | 行旅之甲 | 通用 | ✓ |
| Se_Star_L_DamageReductionFromChilled | star.chill_guard | 寒息之盾 | 通用 | ✓ |
| Se_Star_L_DodgeCooldown | star.dodge_cooldown | 輕羽之星 | 通用 | ✓ |
| Se_Star_L_DodgeCooldownOnLowHealth | star.dodge_low_health | 絕境之星 | 通用 | ✓ |
| Se_Star_L_ElementalResistance | star.element_resist | 澄心之星 | 通用 | ✓ |
| Se_Star_L_FatalHitProtection | star.fatal_protection | 不屈之星 | 通用 | ✓ |
| Se_Star_L_GuidanceShrineDiscount | star.guidance_discount | 虔誠之星 | 通用 | ✓ |
| Se_Star_L_HealOnAttack | star.heal_on_attack | 汲取之星 | 通用 | ✓ |
| Se_Star_L_HealOnKill | star.heal_on_kill | 收割之星 | 通用 | ✓ |
| Se_Star_L_IgnoreDelusion | star.ignore_delusion | 清明之星 | 通用 | ✓（幻膚） |
| Se_Star_L_IncreaseMaxHealthByGuidance | star.guidance_growth | 引光增生 | 通用 | ✓ |
| Se_Star_L_MaxHealth | star.max_health | 繁茂之星 | 通用 | ✓ |
| Se_Star_L_MaxHealthUpHealDown | star.health_up_heal_down | 厚皮之星 | 通用 | ✓ |
| Se_Star_L_PeriodicScalingArmor | star.periodic_armor | 千里之甲 | 通用 | ✓ |
| Se_Star_L_PostHitDamageImmune | star.post_hit_immune | 霧鏡之星 | 通用 | ✓ |
| Se_Star_L_PotionChance | star.potion_chance | 甘露之星 | 通用 | ✓ |
| Se_Star_L_PotionHealAmount | star.potion_heal | 醇露之星 | 通用 | ✓ |
| Se_Star_L_PotionOnBuyOrSell | star.potion_on_trade | 買賣藥香 | 通用 | ≈（每次進商人房計次；以金幣變動判斷交易） |
| Se_Star_L_ReceivedHealingAndShieldBonus | star.heal_shield_bonus | 滋養之星 | 通用 | ✓ |
| Se_Star_L_ScalingMaxHealth | star.scaling_health | 年輪之星 | 通用 | ✓ |
| Se_Star_L_TempArmor | star.temp_armor | 初陣之盾 | 通用 | ✓ |
| Se_Star_Lacerta_D_AbilityPower | star.lac_ability_power | 燧心 | 硝徑 | ✓ |
| Se_Star_Lacerta_D_AttackDamage | star.lac_attack_damage | 燧鋒 | 硝徑 | ✓ |
| Se_Star_Lacerta_D_AttackRange | star.lac_attack_range | 遠瞄 | 硝徑 | ✓ |
| Se_Star_Lacerta_D_AttackSpeed | star.lac_attack_speed | 連扣 | 硝徑 | ✓ |
| Se_Star_Lacerta_F_HC_KnockbackAndSlow | star.lac_cannon_slow | 寬膛 | 硝徑 | ✓ |
| Se_Star_Lacerta_F_HC_NearDamage | star.lac_cannon_push | 重膛 | 硝徑 | ✓ |
| Se_Star_Lacerta_F_HC_NoDelayDoubleCast | star.lac_cannon_instant | 速膛 | 硝徑 | ✓ |
| Se_Star_Lacerta_F_HC_ResetOnDodge | star.lac_cannon_reset | 翻身膛 | 硝徑 | ✓ |
| Se_Star_Lacerta_F_IR_AoEDamage | star.lac_rounds_blast | 爆燃彈 | 硝徑 | ✓ |
| Se_Star_Lacerta_F_IR_MoreShots | star.lac_rounds_more | 滿匣 | 硝徑 | ✓ |
| Se_Star_Lacerta_F_IR_RechargeAmmoAmpBurnDamage | star.lac_rounds_burn | 灼芯彈 | 硝徑 | ✓ |
| Se_Star_Lacerta_F_PS_ChargeSpeed | star.lac_precision_fast | 速瞄 | 硝徑 | ✓ |
| Se_Star_Lacerta_F_PS_CooldownReset | star.lac_precision_reset | 收割一槍 | 硝徑 | ✓ |
| Se_Star_Lacerta_F_PS_SlowerStronger | star.lac_precision_heavy | 沉星 | 硝徑 | ✓ |
| Se_Star_Lacerta_F_QT_AddedCharges | star.lac_quick_refill | 整匣 | 硝徑 | ✓ |
| Se_Star_Lacerta_F_QT_AttackEffect | star.lac_quick_effect | 附咒射 | 硝徑 | ✓ |
| Se_Star_Lacerta_F_QT_RapidFire | star.lac_quick_rapid | 連珠 | 硝徑 | ✓ |
| Se_Star_Lacerta_I_BonusFromStones | star.lac_stone_bonus | 敲礦 | 硝徑 | ✓ |
| Se_Star_Lacerta_I_BossBounty | star.lac_boss_bounty | 懸賞 | 硝徑 | ✓ |
| Se_Star_Lacerta_I_ShopDiscount | star.lac_shop_discount | 熟客 | 硝徑 | ✓ |
| Se_Star_Lacerta_I_ShopMoreItemsWithPenalty | star.lac_shop_more | 挑剔客 | 硝徑 | ✓ |
| Se_Star_Lacerta_L_DodgeCharges | star.lac_dodge_charges | 多翻 | 硝徑 | ✓ |
| Se_Star_Lacerta_L_SpeedAfterDodge | star.lac_dodge_speed | 滑步 | 硝徑 | ✓ |
| Se_Star_Mist_D_AttackDamage | star.mist_attack_damage | 女武神之刃 | 女武神 | ✓ |
| Se_Star_Mist_D_BonusOnDash | star.mist_dash_edge | 疾影之鋒 | 女武神 | ✓ |
| Se_Star_Mist_D_BossDamageOnHighHp | star.mist_boss_high_hp | 從容挑王 | 女武神 | ✓ |
| Se_Star_Mist_D_HunterDamage | star.mist_hunter_bane | 逐獵之星 | 女武神 | ✓ |
| Se_Star_Mist_D_ScalingAD | star.mist_scaling_ad | 磨劍之星 | 女武神 | ✓ |
| Se_Star_Mist_F_FL_DecreasedCooldownAndCharge | star.mist_fleche_quick | 綻夢 | 女武神 | ✓ |
| Se_Star_Mist_F_FL_Lightning | star.mist_fleche_light | 雷刺 | 女武神 | ✓ |
| Se_Star_Mist_F_FL_MaxRangeExplosion | star.mist_fleche_burst | 遠刺爆裂 | 女武神 | ✓ |
| Se_Star_Mist_F_LG_ChainAttack | star.mist_lunge_chain | 連突 | 女武神 | ✓ |
| Se_Star_Mist_F_LG_IncreasedCooldownReduction | star.mist_lunge_mastery | 傳承之突 | 女武神 | ✓ |
| Se_Star_Mist_F_LG_RangeAndSpeed | star.mist_lunge_reach | 長突 | 女武神 | ✓ |
| Se_Star_Mist_F_LG_SingleTarget | star.mist_lunge_single | 一點突 | 女武神 | ✓ |
| Se_Star_Mist_F_PR_AllDirections | star.mist_parry_all | 八方格擋 | 女武神 | ✓ |
| Se_Star_Mist_F_PR_PerfectParry | star.mist_parry_perfect | 極意格擋 | 女武神 | ✓ |
| Se_Star_Mist_F_PR_ShieldAndCrit | star.mist_parry_shield | 返勢 | 女武神 | ✓ |
| Se_Star_Mist_F_UD_ExplosionDamage | star.mist_resolve_blast | 決意爆發 | 女武神 | ✓ |
| Se_Star_Mist_F_UD_HealLostHealth | star.mist_resolve_mend | 決意癒合 | 女武神 | ✓ |
| Se_Star_Mist_F_UD_NonUltimate | star.mist_resolve_common | 日常意志 | 女武神 | ✓ |
| Se_Star_Mist_I_BonusOnCatPet | star.mist_cat_friend | 貓之友 | 女武神 | ✗ |
| Se_Star_Mist_I_CamillasGift | star.mist_camilla_gift | 故人之禮 | 女武神 | ≈（開局直接鑲進插槽） |
| Se_Star_Mist_I_StartGoldWithPenalty | star.mist_start_gold | 盤纏 | 女武神 | ✓ |
| Se_Star_Mist_L_AddedDodgeWithPenalty | star.mist_dodge_extra | 輕身 | 女武神 | ✓ |
| Se_Star_Mist_L_ArmorWithPenalty | star.mist_armor_fragile | 脆甲 | 女武神 | ✓ |
| Se_Star_Mist_L_DodgeCooldownWithPenalty | star.mist_dodge_quick | 一閃 | 女武神 | ✓ |
| Se_Star_Mist_L_MovSpeed | star.mist_swift | 健步 | 女武神 | ✓ |
| Se_Star_Mist_L_PotionShield | star.mist_potion_shield | 藥盾 | 女武神 | ✓ |
| Se_Star_Nachia_D_AbilityPower | star.nac_ability_power | 林思 | 輕語 | ✓ |
| Se_Star_Nachia_D_CanineLover | star.nac_canine | 愛犬心 | 輕語 | ✓（2026-12-04 照補充包：犬類死亡觸發、只對犬類怪物減傷） |
| Se_Star_Nachia_D_SkillHaste | star.nac_skill_haste | 林語 | 輕語 | ✓ |
| Se_Star_Nachia_D_SummonAtkSpd | star.nac_summon_speed | 群獵 | 輕語 | ✓（2026-12-04 召喚物系統接上） |
| Se_Star_Nachia_F_MP_NachiaHeal | star.nac_pact_heal | 同契 | 輕語 | ✓（2026-12-04：落地每命中回血） |
| Se_Star_Nachia_F_MP_NoJump | star.nac_pact_slash | 迴斬契 | 輕語 | ✓（2026-12-04：不跳躍、原地撕裂） |
| Se_Star_Nachia_F_MP_StrongerFenrirNoCast | star.nac_pact_strong | 芬里爾之誓 | 輕語 | ✓（2026-11-27 晚接上） |
| Se_Star_Nachia_F_NW_LessCooldownLessAtkSpd | star.nac_whisper_quick | 輕語 | 輕語 | ✓ |
| Se_Star_Nachia_F_NW_MovSpeed | star.nac_whisper_speed | 風語 | 輕語 | ✓（2026-12-04：攻速 ×0.8 加移速） |
| Se_Star_Nachia_F_NW_Teleport | star.nac_whisper_tp | 召返 | 輕語 | ✓（2026-11-27 晚接上） |
| Se_Star_Nachia_F_SB_DurationBonus | star.nac_blessing_long | 長佑 | 輕語 | ✓ |
| Se_Star_Nachia_F_SB_SecondWind | star.nac_blessing_save | 蛇蛻 | 輕語 | ✓（2026-12-04：整段祝禱有效、召喚物也算） |
| Se_Star_Nachia_F_SB_StrongerBuffNoSelf | star.nac_blessing_strong | 獻佑 | 輕語 | ✓（2026-12-04：不祝禱第二目標） |
| Se_Star_Nachia_F_SC_AtkEffect | star.nac_call_effect | 葉犬咒牙 | 輕語 | ✓（2026-11-27 晚接上） |
| Se_Star_Nachia_F_SC_AtkSpd | star.nac_call_frenzy | 葉犬狂奔 | 輕語 | ✓（攻速部分 2026-11-27 晚接上） |
| Se_Star_Nachia_F_SC_MoreSummons | star.nac_call_more | 群犬 | 輕語 | ✓ |
| Se_Star_Nachia_F_SC_SummonDmgReduction | star.nac_call_pack | 犬群之力 | 輕語 | ✓（2026-12-04：只算葉犬、葉犬護甲 +40） |
| Se_Star_Nachia_I_ForestKillDreamDust | star.nac_forest_dust | 林中拾夢 | 輕語 | ✓ |
| Se_Star_Nachia_I_ForestShopDiscount | star.nac_forest_shop | 林中舊識 | 輕語 | ✓ |
| Se_Star_Nachia_I_ForestStartDreamDust | star.nac_forest_start | 歸林 | 輕語 | ✓ |
| Se_Star_Nachia_I_SummonKillGold | star.nac_summon_gold | 叼金 | 輕語 | ✓（2026-11-27 晚接上） |
| Se_Star_Nachia_L_AllyUnstoppable | star.nac_ally_unstoppable | 護群 | 輕語 | ✓（2026-12-04：自己也算；≈ 只算輕語技能給的治療／護盾／增益） |
| Se_Star_Nachia_L_HealAndShieldAmp | star.nac_heal_amp | 林之癒 | 輕語 | ✓（2026-12-04：給出去的治療護盾；≈ 不經 heroHeal 的自我治療不算） |
| Se_Star_Nachia_L_SelfWaltz | star.nac_self_waltz | 獨舞 | 輕語 | ✓（2026-11-27 晚接上） |
| Se_Star_Nachia_L_SummonBonus | star.nac_summon_armor | 群護 | 輕語 | ✓（2026-12-04：給召喚物的治療護盾 +45%） |
| Se_Star_Nachia_L_WaltzArmor | star.nac_waltz_armor | 鐵步舞 | 輕語 | ✓（2026-11-27 晚接上） |
| Se_Star_Nachia_L_WaltzDurationWithPenalty | star.nac_waltz_long | 長舞 | 輕語 | ✓（2026-11-27 晚接上） |
| Se_Star_Vesper_D_ADWithNearbyBurning | star.ves_burning_power | 觀火 | 赤鐵 | ✓（範圍 10；≈ 營火／熔岩沒有對應） |
| Se_Star_Vesper_D_AtkSpd | star.ves_attack_speed | 晨鐘 | 赤鐵 | ✓ |
| Se_Star_Vesper_D_AtkSpdWithPenalty | star.ves_speed_risk | 燃命急擊 | 赤鐵 | ✓ |
| Se_Star_Vesper_D_BossHunterAmpWithPenalty | star.ves_elite_amp | 誅強 | 赤鐵 | ✓ |
| Se_Star_Vesper_D_ConvertAPToAD | star.ves_ap_to_ad | 化思為力 | 赤鐵 | ✓（2026-12-04 隨時重算；≈ 沒有乘額外攻擊力%） |
| Se_Star_Vesper_F_BS_AddedDurationPerAtk | star.ves_sun_extend | 續日 | 赤鐵 | ✓（2026-12-04；≈ 延長沒有上限） |
| Se_Star_Vesper_F_BS_ADWithArmor | star.ves_sun_armor | 日甲 | 赤鐵 | ✓（2026-12-04） |
| Se_Star_Vesper_F_BS_ExplosionOnEnd | star.ves_sun_end | 落日 | 赤鐵 | ✓（2026-12-04） |
| Se_Star_Vesper_F_BS_MovSpd | star.ves_sun_speed | 日行 | 赤鐵 | ✓（2026-12-04） |
| Se_Star_Vesper_F_CS_ColdDamage | star.ves_cruel_cold | 寒陽 | 赤鐵 | ✓ |
| Se_Star_Vesper_F_CS_LingeringBenefits | star.ves_cruel_linger | 餘暉 | 赤鐵 | ✓（2026-12-04） |
| Se_Star_Vesper_F_CS_UnlockMoveWithPenalty | star.ves_cruel_move | 行日 | 赤鐵 | ≈（蓄力不加護甲的代價待使用者決定） |
| Se_Star_Vesper_F_DP_FarTargetBonus | star.ves_disc_far | 遠罰 | 赤鐵 | ✓（2026-12-04 起跳距離） |
| Se_Star_Vesper_F_DP_PointCast | star.ves_disc_point | 地罰 | 赤鐵 | ✓ |
| Se_Star_Vesper_F_DP_SwitchToMelee | star.ves_disc_melee | 近罰 | 赤鐵 | ✓ |
| Se_Star_Vesper_F_SE_FullOffense | star.ves_sanct_offense | 攻之聖域 | 赤鐵 | ✓（2026-12-04；≈ 第四擊提早只做施放者自己） |
| Se_Star_Vesper_F_SE_Invulnerability | star.ves_sanct_invuln | 無垢聖域 | 赤鐵 | ✓（2026-12-04 場內友方無敵） |
| Se_Star_Vesper_F_SE_PointCast | star.ves_sanct_point | 遠聖域 | 赤鐵 | ✓（2026-12-04；≈ 減冷卻在場地結束時才扣） |
| Se_Star_Vesper_I_ShopDiscount | star.ves_shop_discount | 晨市 | 赤鐵 | ✓ |
| Se_Star_Vesper_I_StartGold | star.ves_start_gold | 旅資 | 赤鐵 | ✓ |
| Se_Star_Vesper_L_Armor | star.ves_armor | 晨甲 | 赤鐵 | ✓ |
| Se_Star_Vesper_L_ArmorOnLowHealth | star.ves_low_hp_armor | 殘陽甲 | 赤鐵 | ✓ |
| Se_Star_Vesper_L_EmpowerDodgeShield | star.ves_heavy_shield | 重擊之盾 | 赤鐵 | ✓（2026-12-04 只改破陣踏） |
| Se_Star_Vesper_L_FireResistance | star.ves_fire_resist | 耐火 | 赤鐵 | ✓ |
| Se_Star_Vesper_L_Health | star.ves_health | 晨生 | 赤鐵 | ✓ |
| Se_Star_Vesper_L_ScalingArmor | star.ves_scaling_armor | 累甲 | 赤鐵 | ✓ |
| Se_Star_Vesper_L_ScalingHealth | star.ves_scaling_hp | 漸旺 | 赤鐵 | ✓ |
| Se_Star_Vesper_L_SlowSpeedMoreHealth | star.ves_slow_sturdy | 沉穩 | 赤鐵 | ✓ |
| Se_Star_Yubar_D_AbilityPower | star.yub_ability_power | 星思 | 星屑 | ✓ |
| Se_Star_Yubar_D_ADAPWithPenalty | star.yub_glass_power | 星燃 | 星屑 | ✓ |
| Se_Star_Yubar_D_APOnDodge | star.yub_dodge_ap | 星躍 | 星屑 | ✓（法力％以觸發當下的法力計算） |
| Se_Star_Yubar_D_APPerLightSkill | star.yub_light_mind | 聚光 | 星屑 | ✓ |
| Se_Star_Yubar_D_BonusDamageToLight | star.yub_light_bane | 灼目 | 星屑 | ✓ |
| Se_Star_Yubar_D_ConvertADToAP | star.yub_ad_to_ap | 化力為思 | 星屑 | ✓ |
| Se_Star_Yubar_D_ScalingAP | star.yub_scaling_ap | 星移 | 星屑 | ✓ |
| Se_Star_Yubar_D_SkillHaste | star.yub_skill_haste | 星速 | 星屑 | ✓ |
| Se_Star_Yubar_F_CC_DamageOverTime | star.yub_meteor_burn | 焦土 | 星屑 | ✓（2026-12-04：改為光屬性灼場；一次再按一個灼場） |
| Se_Star_Yubar_F_CC_IncreaseAD | star.yub_meteor_ad | 星墜之力 | 星屑 | ✓（2026-11-27 晚接上） |
| Se_Star_Yubar_F_CC_LongerDuration | star.yub_meteor_long | 長夜天災 | 星屑 | ✓ |
| Se_Star_Yubar_F_CC_MeteorPerLightSkill | star.yub_meteor_more | 群星天災 | 星屑 | ✓ |
| Se_Star_Yubar_F_EI_AutoExplosion | star.yub_ether_auto | 星爆 | 星屑 | ✓ |
| Se_Star_Yubar_F_EI_BiggerExplosion | star.yub_ether_big | 廣爆 | 星屑 | ✓ |
| Se_Star_Yubar_F_EI_DashNoProjectile | star.yub_ether_dash | 以太突進 | 星屑 | ✓（判定寬度假設） |
| Se_Star_Yubar_F_EI_NoRootMoreDamage | star.yub_ether_free | 無縛之觸 | 星屑 | ✓ |
| Se_Star_Yubar_F_SN_Artillery | star.yub_nova_far | 遠星 | 星屑 | ✓（2026-12-04：每 3 技能等級 +1 充能） |
| Se_Star_Yubar_F_SN_AutoExplosion | star.yub_nova_auto | 自爆星 | 星屑 | ✓（2026-11-27 晚接上） |
| Se_Star_Yubar_F_SN_DodgeReset | star.yub_nova_chain | 連星 | 星屑 | ✓（2026-12-04：下一次傷害累積、跨房保留） |
| Se_Star_Yubar_F_SN_PullEnemy | star.yub_nova_pull | 引力星 | 星屑 | ✓ |
| Se_Star_Yubar_F_TQ_EssenceCooldown | star.yub_calm_essence | 靜心 | 星屑 | ✓（2026-12-04：精粹冷卻登錄 gemTimer） |
| Se_Star_Yubar_F_TQ_LowerCooldownNoInvul | star.yub_calm_shield | 靜盾 | 星屑 | ✓（2026-12-04：改不可阻擋） |
| Se_Star_Yubar_F_TQ_ReducedCooldownAndDuration | star.yub_calm_short | 短寧 | 星屑 | ✓ |
| Se_Star_Yubar_I_DisintegrateDreamDust | star.yub_dismantle_shrine | 拆祠 | 星屑 | ✓ |
| Se_Star_Yubar_I_MoreDreamDustWithPenalty | star.yub_dust_risk | 夢塵癮 | 星屑 | ✓（2026-12-04：所有夢塵收入，star_effects.js dustIncome） |
| Se_Star_Yubar_I_StarCookie | star.yub_star_cookie | 星光餅乾 | 星屑 | ✓（直接給、不掉祭壇；隊友不能撿） |
| Se_Star_Yubar_L_DodgeChargeWithLongerCooldown | star.yub_dodge_charge | 星步 | 星屑 | ✓ |
| Se_Star_Yubar_L_DodgeCooldownWithShorterRange | star.yub_dodge_short | 碎步 | 星屑 | ✓ |
| Se_Star_Yubar_L_DodgeRange | star.yub_dodge_far | 流星步 | 星屑 | ✓ |
