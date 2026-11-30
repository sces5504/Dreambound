# 必做精粹核對：F 組（essences_common_rare.js＋essences_epic_legendary.js，41 項）

> 2026-11-30。依 docs/REQUIRED_AUDIT_GUIDE.md 逐項對照規格包 portable/*.md（＋參數 json、contract、test_*.mjs）。
> 測試：`tests/required_f.test.mjs`（41 個案例，每項一個；`node tests/run_all.mjs required_f`）。
> 結果：**符合 8／已修正 30／部分未完成 3**（已修正但還有一段規格沒做完的列為「部分未完成」）。
> 資料：`src/content/batches/essences_common_rare.js`、`essences_epic_legendary.js`；處理器：`src/sim/batches/essences_common_rare_{a,b,kit}.js`、`essences_epic_legendary{,_kit}.js`。
> 演出：沒有新增任何手繪特效；全部沿用各精華既有的 pixelfx 配方（essenceFx，procKind 對 essence.proc），部分事件多帶了判定半徑 `r`。

## 共用檔的小幅增量修改（其他組也可用）

| 檔案 | 加了什麼 | 用途 |
|---|---|---|
| `src/sim/combat.js` dealDamage | hitMods 回傳 `element` 可改寫這一下的元素；結果多 `element`（結算後元素）、`discarded`（打死時溢出量） | 逆序法環逐擊翻轉、暮光交界普攻轉暗；息戰露／陰影棲所不算溢出 |
| `src/sim/combat.js` heal | 第 5 參數 `opts`（{ skill }）；`target.healMods`（治療處理器）、`target.onHealResult`（{ amount, gained, overflow }，滿血也會呼叫） | 餘澤盞溢補轉盾、連枝扣、返鋒珠／滿溢電荷／神恩信標／餘燼長尾的治療放大、極寒中樞存量、魂燈溢出 |
| `src/sim/combat.js` addShield | 第 5 參數 `opts`；`target.shieldMods`、`target.onShielded` | 封緘秘術低血護盾 +50%、連枝扣「給盾」 |
| `src/sim/skills/skill_common.js` cooldownMultiplier | 乘上 `skill.cdMults` 的所有值（規格 SkillBonus 的獨立冷卻倍率） | 危弦核、逆序法環、餘燼長尾、疑影纏心（以前折成加法急速，疊加時錯） |
| `src/run/room_props.js` rollEssenceOf | 排除 `excludeFromPool` | 黯裂扣改回 common 後不會被祭壇抽到（同時修正同行紀、青繫扣） |
| `tests/gem_effects.test.mjs` | 鎮域璽改存累積量 `acc`、暴傷改 ×(1+累積) | 跟著 0024 的修正 |

「此技能的治療／護盾」歸屬：heal()/addShield() 帶 `opts.skill` 時精確；目前多數技能呼叫不帶來源，所以 `skillHealFilter`（common kit）再用「reason＝技能行為名或施放視窗」近似。

## 逐項

| specId | 名稱 | 結果 | 改了什麼 | 證據（測試） | 未完成原因 |
|---|---|---|---|---|---|
| essence.0001 | 黯裂扣（sundered_clasp） | 已修正 | 稀有度 unique → 規格 common＋頂層 excludeFromPool；加 ignoreFirstUpgrade（首次裝精華升級略過） | 0001 黯裂扣 | |
| essence.0002 | 燼墨回響（charcoal_shard） | 符合 | （延遲 0.05–0.145、非燃燒 0.3 AP 不乘強度、燃燒 0.5 AP×強度火焰、proc 0.5×強度皆符合 contract） | 0002 燼墨回響 | 投射物速度規格沒寫（假設 20） |
| essence.0005 | 餘澤盞（overflow_cup） | 已修正 | 改用 healMods／onHealResult：治療封包 ×(1+amp)，溢補（含滿血）30% 進專屬堆疊盾；舊版滿血時永遠不觸發 | 0005 餘澤盞 | 治療歸屬為近似（見上） |
| essence.0007 | 連枝扣（twinbough_clasp） | 已修正 | 每次此技能治療／給盾（量 0 也算）觸發；已有狀態只刷新時間、不重設強度；自身 ×(1−selfReduction) | 0007 連枝扣 | 歸屬近似 |
| essence.0015 | 返鋒珠（rebound_pearl） | 已修正 | 射擊改成序列：沒目標或頻率不足就整段結束；強化中傷害加暴擊旗標、只對敵人；此技能治療也放大 | 0015 返鋒珠 | 治療暴擊本作沒有 |
| essence.0058 | 黯潮鉤（gloamtide_hook） | 符合 | （轉暗、先抽樣再看暗層 ≥3、強度＝proc×1） | 0058 黯潮鉤 | |
| essence.0067 | 暮弦珠（dusktwine_pearl） | 已修正 | 每輪改查受害者「當下」位置；序列開始後不再因強化過期中止 | 0067 暮弦珠 | |
| essence.0068 | 開隙鏡（aperture_mirror） | 已修正 | 終極返還改用配置的未縮放冷卻 × (1−1/(1+g)) | 0068 開隙鏡 | |
| essence.0069 | 回光槽（lightreturn_channel） | 部分未完成 | 比例減冷卻改用未縮放冷卻 × 0.04 成長 × proc（終極 ×0.4） | 0069 回光槽 | 「此技能收到的減冷卻轉送給同槽精華」需要統一的精華冷卻介面（共用核心），未做 |
| essence.0073 | 飲鋒枝（edgewell_bough） | 符合 | （AD +10% 成長 5 秒、攻擊效果 4 成長×強度 治療，主／次命中皆可） | 0073 飲鋒枝 | |
| essence.0077 | 沉星帶（sunkstar_band） | 符合 | （每次 +5、上限 10／暗 20、超過上限保留、3 秒、攻擊效果刷新） | 0077 沉星帶 | |
| essence.0085 | 雪鑄梭（snowcast_shuttle） | 符合 | （上限 20 成長、5 秒未受傷回充 上限×dt、全部護盾決定射速、空掃描半間隔重試） | 0085 雪鑄梭 | |
| essence.0086 | 旋燼梭（emberspin_shuttle） | 已修正 | 每 tick 檢查（等號可）；舊版每 2 tick 檢查，射速 20 時只有 15 發／秒 | 0086 旋燼梭 | |
| essence.0088 | 尾金秤（aftergold_scale） | 已修正 | 金幣分份：每份 4（或 roundEven(總額/3)），0.7 秒後每 0.15 秒一份，末份取餘額 | 0088 尾金秤 | |
| essence.0021 | 息戰露（mercy_vein） | 已修正 | 回復量改用 已結算傷害−溢出；只對敵人；common 稀有度（已符合） | 0021 息戰露 | |
| essence.0023 | 危弦核（dire_pulse_sand） | 已修正 | 改寫獨立冷卻倍率 1−r×q（與急速相乘），不再折成加法急速 | 0023 危弦核 | |
| essence.0024 | 鎮域璽（dominion_crown） | 已修正 | 存累積量 acc（舊存檔的 crits 自動換算）；未封頂 +0.003 不夾上限、下次暴擊夾回；暴傷改 ×(1+累積) | 0024 鎮域璽、gem_effects 跨房 | |
| essence.0025 | 追痕齒（twin_fang） | 已修正 | 門檻改為普攻暴擊且攻擊效果強度 ≥0.999（不再看 primary） | 0025 追痕齒 | |
| essence.0026 | 赤脈珠（fever_seed） | 已修正 | A＝0.1s>0.25 設暴擊旗標；目標提早死亡（狀態銷毀）時立即在死亡位置爆 | 0026 赤脈珠 | |
| essence.0027 | 百變身法（yield_reed_knot） | 部分未完成 | 門檻改「充能未回滿」；<0.7 仍減傷只不延後；最後一筆滿 10 跳才合併；嚴格 >0.4 秒、逆序結算；Default 傷害（過護甲、護盾先吸收）；待付清單存 gem.state（重建英雄不清） | 0027 百變身法 | 真正卸下時一次付清 Pure 未做（本作換配裝＝重建英雄，分不出「卸下」） |
| essence.0028 | 鈍感外殼（ember_step_mine） | 已修正 | 半徑 2 → 2.8；重施放累積 max(原,1)；沿線段插值候選點；先等 0–0.15 秒再抽單位球偏移，之後 0.5 秒爆 | 0028 鈍感外殼 | |
| essence.0030 | 逆序法環（invert_phase_prism） | 已修正 | 逐擊翻轉元素（hitMods element）、只對敵人放大；有 −2000 轉換（黯潮鉤等）時以轉換為準；冷卻 ×1.2 改獨立倍率 | 0030 逆序法環 | |
| essence.0032 | 巨力脈輪（giant_poise_heart） | 已修正 | 增幅改為每 ≥1 秒更新的快取（不逐擊重算），只對敵人 | 0032 巨力脈輪 | |
| essence.0033 | 黑曜壁壘（obsidian_lure） | 已修正 | 普攻冷卻以比例 1 重設；同一下普攻的每個受害者都追加；冷卻縮減只一次；proc×強度 | 0033 黑曜壁壘 | |
| essence.0036 | 合綴雙頁（journey_tale_done） | 已修正 | 疾頁行（綴頁迴避）移速／攻速 ×(1+dodgeAmp)；非綴頁持有代價（每 tick 抽 <0.1 → 1.5% 最大生命 Pure） | 0036 合綴雙頁 | 假設：邏輯更新＝60Hz；dodgeAmp 物品沒帶時由 statPct 依星座三階表推回 |
| essence.0037 | 未綴雙頁（journey_tale_draft） | 已修正 | 加上與完成態相同的持有代價（其餘計數、+50、500 轉換原本就符合） | 0037 未綴雙頁 | |
| essence.0038 | 滿溢電荷（overload_wick） | 已修正 | 生命支付改 5 跳（首跳立即、0.125 秒），每跳夾到生命−1；強化只對敵人；此技能治療也放大 | 0038 滿溢電荷 | 治療暴擊本作沒有 |
| essence.0041 | 庇護結界（bulwark_sigil） | 符合 | （護甲 +20 成長、不可阻擋 3 秒、5 秒固定冷卻） | 0041 庇護結界 | |
| essence.0044 | 暮光交界（nightfall_veil） | 已修正 | 普攻改成暗屬性傷害（舊版：直接加 1 層暗）；消耗流程符合 | 0044 暮光交界 | |
| essence.0045 | 陰影棲所（umbra_shard） | 已修正 | 暗傷治療用結算元素與 已結算−溢出；放大只對敵人 | 0045 陰影棲所 | |
| essence.0046 | 清明誓約（virtue_seal） | 符合 | （充能 +1+品質/150 整數除法） | 0046 清明誓約 | |
| essence.0047 | 青繫扣（gift_blossom） | 已修正 | 破碎門檻 < → ≤0.5 | 0047 青繫扣 | |
| essence.0049 | 神恩信標（devout_lamp） | 已修正 | 此技能治療 +0.4%/層；傷害放大只對敵人；死亡的目標不再登記 | 0049 神恩信標 | |
| essence.0050 | 餘燼長尾（ember_tail_plume） | 已修正 | 彈火 6 → 5 格、燃燒偵測 8 → 15 格、投射物 1／60／60、proc 0.5×強度；冷卻改獨立倍率 100/(100+hB)；嚴格 >0.6 秒；治療也放大 | 0050 餘燼長尾 | |
| essence.0053 | 疑影纏心（dread_eye） | 已修正 | 搜尋 0.25 → 嚴格 >0.5 秒、8 → 10 格且只算 Enemy；冷卻改獨立倍率；瞄準技能射程內最近敵人 | 0053 疑影纏心 | 假設：本作技能沒有施法類型欄位，一律以最近敵人為目標點 |
| essence.0054 | 無瑕定式（flawless_facet） | 符合 | （六項屬性與單位） | 0054 無瑕定式 | |
| essence.0057 | 封緘秘術（sealed_arcanum） | 已修正 | 半徑 4 → 4.5；傷害免疫中不付生命；低血 +50% 改成「此技能的護盾」處理器（shieldMods） | 0057 封緘秘術（52.89375） | |
| essence.0090 | 不熄薪火（undying_flame） | 已修正 | 薪火期間英雄方任何傷害（含連鎖、精華）都抽樣加火層（掛在目標 incomingMods）；每個精華實例各自一份；放大只對敵人 | 0090 不熄薪火 | |
| essence.0091 | 極寒中樞（abyss_ice_core） | 已修正 | 回復改「延遲後檢查就緒才開始冷卻」；存量改 heal 結果（實際＋溢出）分組；射擊額度照 selectStoredHealShot、間隔用三節點曲線、沒目標也消耗；冰片 Default 類型；轉換 m 0.08925、15.5 | 0091 極寒中樞 | 反應鏈分組本作沒有：每次治療一組 |
| essence.0092 | 殘星守望（last_starlight） | 已修正 | 位置照 60°／120°／360° 距離排序，找不到就前方 10 格；每 tick 吸引 5×dt；嚴格 >0.2 秒跳傷（5 秒 24 跳） | 0092 殘星守望 | 假設：在施放完成時觸發（沒有開始施放掛點）；沒有 Target／Point 類型欄位 |
| essence.0093 | 魂燈精華（soul_lantern） | 部分未完成 | 已用記在 gem.state（同房間重建不再救）；已有保命無敵時只鎖血不消耗；溢出用 heal 結果；事件帶 uid | 0093 魂燈精華 | 保命盾無敵附帶的「取消位移、頻道與範圍控場」未做 |

## 給之後的人

- `npm test`：本組 41 項全過、gem_effects 全過。其餘失敗（flow／assets／room_mods／progression／mirage_skin／stars_hooks「現在不能選路（phase=room）」、房間超時、沒有生成敵人，以及 zone_lavaland 繪製器）的堆疊都不經過本組檔案，來自其他代理正在改的流程／房間檔。回放基準（replay）的漂移有一部分是本組造成的（精華行為、冷卻倍率、治療掛點都改了），屬預期，需主線最後統一重生。
- 自我檢查：每顆精華裝在 Q、品質 1／150、600 tick、中途重建英雄 → 沒有例外或 NaN。
