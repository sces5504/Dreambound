# 批次 essences_common_rare：常見／稀有精華 34 種（2026-11-27 夜）

檔案：
- 資料、文字、行為驗證、特效配方：`src/content/batches/essences_common_rare.js`
- 處理器：`src/sim/batches/essences_common_rare.js`（匯總）＋ `_a.js`（0001–0072）＋ `_b.js`（0073–0100）＋ `_kit.js`（共用小工具）
- behavior 名稱一律 `ecr*`；essence.proc 的 kind 一律 `ecr_*`（避免和其他批次撞名）。
- 規格：`game_spec_pack/portable/COMMON_ESSENCE_*.md`、`RARE_ESSENCE_*.md` 與同名 json（數值）、`spec/essences/Gem_*.md`（英文說明、Charcoal 數值）。

自我檢查（不在 npm test 裡）：`node tools/check_essences_common_rare.mjs [id 片段]`（`DARK=1` 先替敵人疊暗層、`ONE=1` 只留一隻敵人）。每顆精華裝在真技能（Q）／空槽（W）、品質 0／40／150、打 600 tick、中途重建英雄：檢查不丟例外、沒有 NaN、有特效的會發 proc 事件，並印出沉星帶攻速、靜準針暴擊率、羽刻急速、餘澤盞治療等狀態。
（CLAUDE.md 檔案地圖是共用檔，請協調者補上 `tools/check_essences_common_rare.mjs` 與 `src/sim/batches/essences_common_rare_{a,b,kit}.js`。）

## 完成清單（規格類別 → 本作 id／名稱）

| 規格類別 | 編號 | 本作 id | 名稱 | 稀有度 | trigger／scope | 備註 |
|---|---|---|---|---|---|---|
| Gem_C_CamillasGiftRuined | 0001 | essence.sundered_clasp | 黯裂扣 | unique（規格 common＋excludeFromPool） | passive／holder | 無效果；用 unique 讓掉落池不抽到 |
| Gem_C_Charcoal | 0002 | essence.charcoal_shard | 炭燼片（本作命名） | common | skillHit／skill | 投射物速度 20 為假設 |
| Gem_C_Guidance | 0005 | essence.overflow_cup | 餘澤盞 | common | heal／skill | 治療歸屬近似（見下） |
| Gem_C_Love | 0007 | essence.twinbough_clasp | 連枝扣 | common | heal／skill | 治療歸屬近似；單人只有「對自己 ×0.5」 |
| Gem_C_Vengeance | 0015 | essence.rebound_pearl | 返鋒珠 | rare（loot_inventory） | takeDamage／holder | 「強化中治療暴擊」未做（治療沒有暴擊概念） |
| Gem_R_Abyss | 0058 | essence.gloamtide_hook | 黯潮鉤 | rare | skillHit／skill | 以 hooks.onAttackEffect 觸發攻擊效果 |
| Gem_R_Accuracy | 0059 | essence.farpoint_pin | 遠準釘 | rare | skillHit／skill | |
| Gem_R_Adventure | 0060 | essence.wayfarer_token | 遠途籌 | rare | passive／skill | 金幣在房內；同槽另一顆 +10 品質在 run 層（gem_effects.js gemsOnArrive，2026-11-27） |
| Gem_R_Bleak | 0062 | essence.rimegap_awl | 凜隙錐 | rare | damageMod／skill | |
| Gem_R_Blood | 0063 | essence.bloodbond_amber | 血契珀 | rare | takeDamage／holder | 犧牲是永久的（world.stats.gemQuality → 清房扣品質，2026-11-27） |
| Gem_R_Celestial | 0064 | essence.glintfall_anchor | 懸輝錨 | rare | cast／skill | 「這次施放」＝施放後 1 秒內（假設） |
| Gem_R_Composure | 0065 | essence.poise_needle | 靜準針 | rare | cast／holder | |
| Gem_R_Dusk | 0067 | essence.dusktwine_pearl | 暮弦珠 | rare | cast／holder | |
| Gem_R_Epiphany | 0068 | essence.aperture_mirror | 開隙鏡 | rare | cast／holder | 終極返還＝冷卻總長 × (1−1/(1+g)) |
| Gem_R_Flow | 0069 | essence.lightreturn_channel | 回光槽 | rare | skillHit／holder | 「冷卻縮減轉送同槽精華」未做 |
| Gem_R_Frost | 0070 | essence.frostledger_wedge | 積霜楔 | rare | skillHit／skill | 最大生命 +1 永久（statGain → run.permStats，整合時接上） |
| Gem_R_Glaciate | 0071 | essence.frostspread | 霜展 | rare | cast／skill | 半徑 5×clamp(0.7+0.002×(品質+1)) |
| Gem_R_Glass | 0072 | essence.rimeglass_cup | 霜鏡杯 | rare | shield／holder | 護盾→治療用觀察器；技能治療增幅用歸屬近似 |
| Gem_R_Insatiable | 0073 | essence.edgewell_bough | 飲鋒枝 | rare | cast／holder | |
| Gem_R_Lava | 0074 | essence.meltmark_seal | 熔印砣 | rare | cast／skill | 「這次施放」＝施放後 1 秒內（假設） |
| Gem_R_Lightweight | 0100 | essence.feather_etch | 羽刻 | rare | passive／skill | |
| Gem_R_Mortality | 0076 | essence.lastmark_sliver | 終刻片 | rare | skillHit／skill | |
| Gem_R_NightSky | 0077 | essence.sunkstar_band | 沉星帶 | rare | skillHit／skill | |
| Gem_R_Panic | 0078 | essence.startle_plume | 驚羽 | rare | takeDamage／skill | |
| Gem_R_Purity | 0079 | essence.clearwater_disc | 淨潮盤 | rare | cast／holder | |
| Gem_R_Rejuvenation | 0080 | essence.wellturn_ring | 回澤輪 | rare | cast／skill | |
| Gem_R_Ricochet | 0081 | essence.arcwake_shuttle | 迴弧梭 | rare | skillHit／skill | 只做傷害彈射（治療彈射單人沒有對象） |
| Gem_R_Rigidity | 0082 | essence.rimeplate_link | 凝甲節 | rare | skillHit／skill | 堆疊上限假設＝寒冷單次量×5 |
| Gem_R_Scorched | 0083 | essence.cinderrain_seed | 灼雨籽 | rare | cast／skill | 落點半徑 1.5 假設；沒做移動預測 |
| Gem_R_Snow | 0085 | essence.snowcast_shuttle | 雪鑄梭 | rare | shield／holder | 專屬護盾 key＝ecrSnowcast |
| Gem_R_Spiral | 0086 | essence.emberspin_shuttle | 旋燼梭 | rare | passive／holder | |
| Gem_R_Stillness | 0087 | essence.stillflash_seal | 定光印 | rare | cast／skill | 半徑 5×clamp(0.7+0.0024×(品質+1)) |
| Gem_R_Wealth | 0088 | essence.aftergold_scale | 尾金秤 | rare | kill／skill | 金幣一次給（規格分包掉落） |
| Gem_R_Wound | 0089 | essence.faultline_core | 裂紋核 | rare | skillHit／skill | |

全部 34 項都有資料、說明、處理器；有可見效果的 26 項有 essenceFx 配方（procKind＝`ecr_*`）。

## 本作近似／假設（程式註解也有標）

- **治療／護盾歸屬**：`heal()`、`addShield()` 不帶技能來源，所以「此技能的治療」用 `_kit.js` 的 `trackSkillWindow`（此技能動作中、此技能架式／持續效果中，或施放完成後 1 秒內）＋ `watchGains`（每 tick 比對生命增加與新護盾）近似。用在餘澤盞、連枝扣、霜鏡杯。
- **「這次施放」**：懸輝錨、熔印砣以「施放完成後 castWindow（1 秒）內此技能的命中」代表規格的施放實例。
- **（已改為永久，2026-11-27）**：血契珀犧牲的品質（world.stats.gemQuality → 清房扣）、積霜楔加的最大生命（run.permStats）。
- 遠途籌：「初訪」＝房間 tick 0 建立、戰鬥／首領房、有遭遇、不是獵人再清；金幣跟擊殺金幣一樣在清房時入帳。

- 終刻片：規格是 9999999 純傷害，本作改成「剩餘生命＋護盾＋1」的純傷害（結果一樣必死，但不會灌爆總傷害統計）。
- 自動瞄準（返鋒珠、暮弦珠、迴弧梭、灼雨籽、雪鑄梭、旋燼梭）只挑怪物，不挑金礦石；範圍傷害（熔岩、爆裂）照樣打得到道具。
- 雪鑄梭、旋燼梭與治療觀察器是常駐循環（每 2–3 tick 一次的 schedule），`world.timers` 因此不會清空；換配裝重建英雄時舊循環自動停止。
- 特效配方的大小：`skill_fx.js essenceProc` 只傳 x、y、dir，所以霜展、定光印、熔岩、裂紋爆裂、灼雨的特效沒有依判定半徑縮放，尚未在圖鑑預覽確認大小。

## 需要改共用檔才能完全照規格（請協調者處理）

1. （已由協調者修好：procKind 測試現在也掃 `src/sim/batches/*.js`。）
2. **`emit()` 會被 data.kind 蓋掉事件種類**：`emit(world, "essence.proc", { kind: "echo" })` 產生的事件 `kind` 變成 `"echo"`，`render/event_fx.js` 的 `case "essence.proc"` 永遠進不去，所有精華觸發特效（含本體既有的）都不會播。建議 `emit` 對 essence.proc 把 data.kind 存成 `procKind`（或處理器改用別的欄位）並同步改 `skill_fx.js essenceProc` 與上面的測試；本批次照現有慣例寫 `kind:`，改法統一後一起換。
3. **治療／護盾掛點**：`heal(world, target, amount, reason, { skill })`、`addShield(..., { skill })` 帶技能來源，並提供 `hero.hooks.onHealed`（含溢補量）／`onShielded`，就能把餘澤盞、連枝扣、霜鏡杯改成精確版本，並做返鋒珠「強化中治療暴擊」。
4. **（已做 2026-11-27，改走 world.stats.gemQuality＋清房套用）精華品質變更**：`applyEssences` 傳入 gem 物件（uid、slot、index），並提供「請 session 修改某顆精華品質」的旗標（例如 `world.flags.gemQualityDelta.push({ uid, delta })`，session commit 時套用＋存檔）：血契珀永久扣品質、遠途籌替同槽另一顆精華 +10 品質。
5. **（已做：statGain → run.permStats）run 層永久最大生命**：積霜楔每次觸發永久 +1 最大生命（例如 `world.stats.maxHpGained`，run 在清房時累加到存檔）。
6. **掉落池排除**：`rollEssence`／商店若支援 `excludeFromPool`，黯裂扣就能改回規格的 common。
7. **回光槽「冷卻縮減也套用到同槽精華」**：精華沒有共用的冷卻物件，需要統一的精華冷卻介面。
8. 加入新精華會改變掉落抽選，`npm run goldens` 需要在所有批次完成後重生（回放基準 riposte_route_seed7 等目前因此失敗）。

## 跨批次注意（最重要）

- **黯裂扣是 essence.0001（Gem_C_CamillasGiftRuined）＝ `essence.sundered_clasp`**。`src/sim/batches/essences_epic_legendary.js` 的贈禮花（elGift）破碎時寫 `intoSourceRef: "essence.0015"`，但 0015 是返鋒珠（Gem_C_Vengeance，本批次 `essence.rebound_pearl`），照 loot_inventory.json 應改成 `essence.0001`／`essence.sundered_clasp`，否則破碎後會換成返鋒珠。

## 測試狀態

`npm test`：本批次的內容規約、行為登錄、procKind 檢查都通過；最後一次執行 186 通過、8 失敗：7 項 goldens 回放（掉落池變了，需要全部批次完成後 `npm run goldens`）＋ 1 項 stars 批次的測試，都不是本批次。
冒煙腳本：34 顆 × 真技能／空槽 × 品質 0/40/150 共 204 組都沒丟例外、沒有 NaN；有特效的都看得到 proc 事件（終刻片、迴弧梭、黯潮鉤是機率型，品質 150 或預先疊暗層時才觸發）。

> 2026-11-30：必做精粹核對（F 組）改了本批次多項行為，逐項結果見 docs/batches/required_audit_f.md（以那份為準）。
