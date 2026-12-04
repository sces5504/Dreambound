# 星座覆蓋盤點（305 顆；2026-12-04 照補充規格包）

由 `node tools/stars_coverage.mjs` 產生，不要手改。
補充包：`/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/star_spec_supplement_2026-12-04 2`（ACCEPTANCE.md 第 1 條：逐項記錄）。
「稽核」＝改之前跟規格比對的結果（OK／VALUE 數值／BEHAVIOR 行為／MISSING 缺／TEXT 說明），報告在 docs/batches/star_audit/；「狀態」＝現在。
「測試」＝指名這顆星的測試檔（218／305 顆有）；「—」＝沒有單獨指名，只有全部星座共用的檢查（tests/stars.test.mjs：305 顆都收錄、處理器存在、每級說明填得出數值、每位角色帶滿能用的星打 15 秒不出錯）。
處理器所在：src/sim/stars.js、src/sim/batches/stars_more.js（＋_kit、_skill、_bismuth）、各角色技能檔的 params.star 掛點、run 層 src/run/star_effects.js。
滿級取值：資料的 values 最後一格＝補充包 maxValues（不另外升級、解鎖、購買）。

| 規格 | 本作 id | 名稱 | 組 | 處理器 | 稽核 | 狀態 | 測試 |
|---|---|---|---|---|---|---|---|
| star.0001 | star.ability_power | 睿思之星 | 通用 | starStatFlat | OK | 沿用（核對一致） | — |
| star.0002 | star.attack_damage | 鋒芒之星 | 通用 | starStatFlat | OK | 沿用（核對一致） | stars、stars_builtin |
| star.0003 | star.attack_speed | 疾風之星 | 通用 | starAttackSpeed | OK | 沿用（核對一致） | — |
| star.0004 | star.boss_damage | 屠王之星 | 通用 | starBossAmp | BEHAVIOR TEXT | 已補正 | stars_generic |
| star.0005 | star.crit_chance | 銳眼之星 | 通用 | starStatFlat | OK | 沿用（核對一致） | — |
| star.0006 | star.crit_damage | 裂心之星 | 通用 | starCritDamage | OK | 沿用（核對一致） | — |
| star.0007 | star.crit_decay | 凝神之星 | 通用 | starCritDecay | BEHAVIOR TEXT | 已補正 | stars_generic |
| star.0008 | star.all_elemental | 萬象之星 | 通用 | starMods | BEHAVIOR TEXT | 已補正 | stars_generic |
| star.0009 | star.dark_amp | 永夜之星 | 通用 | starStackAmp | OK | 沿用（核對一致） | — |
| star.0010 | star.fire_amp | 燎原之星 | 通用 | starFireAmp | BEHAVIOR TEXT | 已補正 | stars_generic |
| star.0011 | star.light_amp | 曙光之星 | 通用 | starStackAmp | OK | 沿用（核對一致） | — |
| star.0012 | star.soul_bloom | 魂綻之星 | 通用 | starMods | VALUE TEXT | 已補正 | — |
| star.0013 | star.beast_form | 獸心之星 | 通用 | starMods | VALUE TEXT | 已補正 | — |
| star.0014 | star.slow_strong | 沉鋒之星 | 通用 | starLowerAsHigherAd | VALUE | 已補正 | stars_generic |
| star.0015 | star.rift_banner | 破門之旗 | 通用 | starFirstCastAmp | BEHAVIOR TEXT | 已補正 | stars_generic |
| star.0016 | star.scaling_ap | 成長之思 | 通用 | starScalingStat | VALUE TEXT | 已補正 | stars_generic |
| star.0017 | star.scaling_ad | 成長之刃 | 通用 | starScalingStat | VALUE TEXT | 已補正 | — |
| star.0018 | star.gathering_storm | 聚嵐之星 | 通用 | starMods | VALUE TEXT | 已補正 | — |
| star.0019 | star.shield_breaker | 裂幕之星 | 通用 | starMods | BEHAVIOR TEXT | 已補正 | stars_generic |
| star.0020 | star.temp_ap | 初陣之思 | 通用 | starStatFlat | OK | 沿用（核對一致） | — |
| star.0021 | star.temp_ad | 初陣之刃 | 通用 | starStatFlat | OK | 沿用（核對一致） | — |
| star.0022 | star.ultimate_charge | 天穹之星 | 通用 | starUltimateHaste | OK | 沿用（核對一致） | ultimate_charge |
| star.0023 | star.dismantle_reroll | 命運交易 | 通用 | starRunEffect | OK | 沿用（核對一致） | gem_effects |
| star.0024 | star.chaos_extra | 太初之星 | 通用 | starRunEffect | OK | 沿用（核對一致） | gem_effects |
| star.0025 | star.dismantle_bonus | 拾荒之星 | 通用 | starRun | OK | 沿用（核對一致） | stars |
| star.0026 | star.reverse_thinking | 逆想之星 | 通用 | starRunEffect | OK | 沿用（核對一致） | stars |
| star.0027 | star.dust_on_kill | 夢屑之星 | 通用 | starDustOnKill | OK | 沿用（核對一致） | stars_builtin |
| star.0028 | star.ordered_chaos | 序亂之星 | 通用 | starRunEffect | OK | 沿用（核對一致） | gem_effects |
| star.0029 | star.first_boss_gem | 遺寶之星 | 通用 | starRunEffect | BEHAVIOR TEXT | 已補正 | stars_generic |
| star.0030 | star.first_gem_upgrade | 初光之星 | 通用 | starRun | BEHAVIOR TEXT | 已補正 | stars_generic |
| star.0031 | star.gem_on_miniboss | 獵首之星 | 通用 | starRun | OK | 沿用（核對一致） | — |
| star.0032 | star.pickpocket | 妙手之星 | 通用 | starCritGold | BEHAVIOR TEXT | 已補正 | stars_generic |
| star.0033 | star.glass_pocket | 玻璃口袋 | 通用 | starKillGold | BEHAVIOR TEXT | 已補正 | stars_generic |
| star.0034 | star.hoarding | 積財之星 | 通用 | starKillGold | OK | 沿用（核對一致） | — |
| star.0035 | star.maw_polish | 淨口之星 | 通用 | starRunEffect | OK | 沿用（核對一致） | gem_effects |
| star.0036 | star.monster_charm | 魅商之星 | 通用 | starRunEffect | OK | 沿用（核對一致） | shop |
| star.0037 | star.more_shrine_items | （已刪除） | 通用 |  | BEHAVIOR | 已刪除（使用者 2026-12-04；src/content/removed.js） | stars_lacmist |
| star.0038 | star.haggler | 議價之星 | 通用 | starRunEffect | OK | 沿用（核對一致） | stars |
| star.0039 | star.refresh_token | 白金之星 | 通用 | starRunEffect | OK | 沿用（核對一致） | stars_hooks |
| star.0040 | star.start_gold | 行囊之星 | 通用 | starRunEffect | OK | 沿用（核對一致） | stars |
| star.0041 | star.start_skill | 宿慧之星 | 通用 | starRun | BEHAVIOR TEXT | 已補正 | stars |
| star.0042 | star.armor | 磐石之星 | 通用 | starStatFlat | OK | 沿用（核對一致） | stars |
| star.0043 | star.armor_on_travel | 行旅之甲 | 通用 | starMods | OK | 沿用（核對一致） | — |
| star.0044 | star.chill_guard | 寒息之盾 | 通用 | starMods | OK | 沿用（核對一致） | — |
| star.0045 | star.dodge_cooldown | 輕羽之星 | 通用 | starDodgeCooldown | OK | 沿用（核對一致） | — |
| star.0046 | star.dodge_low_health | 絕境之星 | 通用 | starDodgeCooldown | BEHAVIOR | 已補正 | — |
| star.0047 | star.element_resist | 澄心之星 | 通用 | starElementResist | BEHAVIOR | 已補正 | stars_generic |
| star.0048 | star.fatal_protection | 不屈之星 | 通用 | starFatalProtection | BEHAVIOR TEXT | 部分：暈眩＋擊退的範圍用 4 格（規格包沒寫碰撞範圍，假設） | stars、stars_generic |
| star.0049 | star.guidance_discount | 虔誠之星 | 通用 | starRunEffect | OK | 沿用（核對一致） | — |
| star.0050 | star.heal_on_attack | 汲取之星 | 通用 | starHealOnAttack | VALUE | 已補正 | stars_generic |
| star.0051 | star.heal_on_kill | 收割之星 | 通用 | starHealOnKill | OK | 沿用（核對一致） | — |
| star.0052 | star.ignore_delusion | 清明之星 | 通用 | starIgnoreDelusion | OK | 沿用（核對一致） | mirage_skin |
| star.0053 | star.guidance_growth | 引光增生 | 通用 | starEntryStacks | BEHAVIOR | 已補正 | stars、stars_generic |
| star.0054 | star.max_health | 繁茂之星 | 通用 | starStatFlat | OK | 沿用（核對一致） | stars |
| star.0055 | star.health_up_heal_down | 厚皮之星 | 通用 | starHealthUpHealDown | OK | 沿用（核對一致） | stars |
| star.0056 | star.periodic_armor | 千里之甲 | 通用 | starMods | OK | 沿用（核對一致） | — |
| star.0057 | star.post_hit_immune | 霧鏡之星 | 通用 | starHitImmune | BEHAVIOR TEXT | 已補正 | stars |
| star.0058 | star.potion_chance | 甘露之星 | 通用 | starRegenChance | VALUE | 未改：規格程式碼乘 1.0（沒效果）、說明寫 +100%；現在照說明 → 使用者決定 | — |
| star.0059 | star.potion_heal | 醇露之星 | 通用 | starRegenHeal | OK | 沿用（核對一致） | — |
| star.0060 | star.potion_on_trade | 買賣藥香 | 通用 | starRunEffect | BEHAVIOR TEXT | 已補正 | gem_effects |
| star.0061 | star.heal_shield_bonus | 滋養之星 | 通用 | starHealAmp | OK | 沿用（核對一致） | — |
| star.0062 | star.scaling_health | 年輪之星 | 通用 | starScalingStat | VALUE TEXT | 已補正 | stars、stars_generic |
| star.0063 | star.temp_armor | 初陣之盾 | 通用 | starStatFlat | OK | 沿用（核對一致） | — |
| star.0064 | star.aur_ability_power | 金思 | 伊芮／葉縫 | starStatFlat | OK | 沿用（核對一致） | — |
| star.0065 | star.aur_attack_speed | 金腕 | 伊芮／葉縫 | starAttackSpeed | OK | 沿用（核對一致） | — |
| star.0066 | star.aur_attack_damage | 金拳 | 伊芮／葉縫 | starStatFlat | OK | 沿用（核對一致） | — |
| star.0067 | star.aur_low_hp_power | 險中求 | 伊芮／葉縫 | starMods | OK | 沿用（核對一致） | — |
| star.0068 | star.aur_chain_charged | 蓄印 | 伊芮／葉縫 | starSkillMods | VALUE／TEXT | 已補正 | stars_aurbis、stars_hooks |
| star.0069 | star.aur_chain_gold | 點金印 | 伊芮／葉縫 | starSkillMods | VALUE／TEXT | 已補正 | stars_aurbis |
| star.0070 | star.aur_chain_global | 遍照 | 伊芮／葉縫 | starSkillMods | BEHAVIOR／TEXT | 未改：圈外治療也給召喚物（先前的設計）→ 使用者決定 | stars_hooks |
| star.0071 | star.aur_chain_cdr | 斷鏈 | 伊芮／葉縫 | starSkillMods | BEHAVIOR／MISSING／TEXT | 已補正 | stars_aurbis |
| star.0072 | star.aur_theory_low | 險論 | 伊芮／葉縫 | starSkillMods | VALUE／BEHAVIOR／TEXT | 已補正 | stars_aurbis |
| star.0073 | star.aur_theory_twice | 雙重理論 | 伊芮／葉縫 | starSkillMods | OK | 沿用（核對一致） | stars_hooks |
| star.0074 | star.aur_theory_steady | 定論 | 伊芮／葉縫 | starSkillMods | TEXT | 已補正 | — |
| star.0075 | star.aur_burst_light | 薄金 | 伊芮／葉縫 | starSkillMods | TEXT | 已補正 | — |
| star.0076 | star.aur_burst_dodge | 閃金 | 伊芮／葉縫 | starSkillMods | BEHAVIOR／TEXT | 部分：「在戰鬥中」在施放時檢查（規格在迴避當下；只差迴避後才出現敵人的情況） | stars_aurbis、stars_hooks |
| star.0077 | star.aur_burst_clean | 淨金 | 伊芮／葉縫 | starSkillMods | OK | 沿用（核對一致） | stars_hooks |
| star.0078 | star.aur_reduce_effect | 碎金附咒 | 伊芮／葉縫 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_aurbis |
| star.0079 | star.aur_reduce_cd | 冷還原 | 伊芮／葉縫 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_aurbis |
| star.0080 | star.aur_reduce_more | 多屑 | 伊芮／葉縫 | starSkillMods | TEXT | 已補正 | — |
| star.0081 | star.aur_stone_bonus | 富礦 | 伊芮／葉縫 | starStoneBonus | VALUE | 已補正 | stars_aurbis |
| star.0082 | star.aur_zone_gold | 路費 | 伊芮／葉縫 | starRunEffect | OK | 沿用（核對一致） | coop_player_effects |
| star.0083 | star.aur_merchant_hit | 敲竹槓 | 伊芮／葉縫 | starMerchantHit | BEHAVIOR | 部分：每位玩家各自上限、再訪同一位商人照算已做；持續傷害等不觸發攻擊效果的傷害不算（規格算所有傷害） | run_events、stars_aurbis |
| star.0084 | star.aur_potion_gold | 藥錢 | 伊芮／葉縫 | starPotion | OK | 沿用（核對一致） | — |
| star.0085 | star.aur_reveal | 預見 | 伊芮／葉縫 | starRunEffect | OK | 沿用（核對一致） | stars_hooks |
| star.0086 | star.aur_armor | 金甲 | 伊芮／葉縫 | starStatFlat | OK | 沿用（核對一致） | — |
| star.0087 | star.aur_low_hp_armor | 危甲 | 伊芮／葉縫 | starMods | OK | 沿用（核對一致） | stars |
| star.0088 | star.aur_low_hp_heal | 危癒 | 伊芮／葉縫 | starMods | BEHAVIOR | 已補正 | — |
| star.0089 | star.aur_heal_risk | 以傷換癒 | 伊芮／葉縫 | starMods | BEHAVIOR | 已補正 | stars_aurbis |
| star.0090 | star.aur_share_heal | 分光 | 伊芮／葉縫 | starShareHeal | VALUE／BEHAVIOR | 已補正 | coop_ally_effects、stars_aurbis、stars_hooks |
| star.0091 | star.aur_hurt_speed | 驚走 | 伊芮／葉縫 | starMods | VALUE | 已補正 | stars_aurbis |
| star.0092 | star.bis_attack_speed | 晶弦 | 伊芮／葉縫 | starAttackSpeed | OK | 沿用（核對一致） | — |
| star.0093 | star.bis_dismantle_speed | 拆中悟 | 伊芮／葉縫 | starEntryStacks | VALUE／BEHAVIOR | 已補正 | stars_aurbis |
| star.0094 | star.bis_bonus_arrow | 副矢 | 伊芮／葉縫 | starBonusArrow | BEHAVIOR／TEXT | 部分：機率、不造成傷害、觸發攻擊效果已做；箭用「距離 ÷ 速度 20」的延遲表示，沒有真的飛行物（不被牆擋、沒有彎曲） | stars_aurbis |
| star.0095 | star.bis_attune | 共鳴 | 伊芮／葉縫 | starMods | BEHAVIOR | 部分：層數在每次重建英雄（進房、換配裝）時歸零（規格整局保留） | stars |
| star.0096 | star.bis_haste_auto | 自鳴 | 伊芮／葉縫 | starAutoCast | MISSING／TEXT | 部分：每個記憶都要射程內有敵人才自動放（本作記憶沒有施放方式資料）；讀不到射程用 6 格 | stars_aurbis |
| star.0097 | star.bis_mind_full | 滿弦 | 伊芮／葉縫 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_aurbis |
| star.0098 | star.bis_mind_still | 定弦 | 伊芮／葉縫 | starSkillMods | VALUE／BEHAVIOR／TEXT | 部分：多 4 發已做；蓄力時不能移動略過（使用者規則：招式不影響移動） | stars_aurbis |
| star.0099 | star.bis_mind_quick | 急弦 | 伊芮／葉縫 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_aurbis |
| star.0100 | star.bis_soul_elements | 百色魂 | 伊芮／葉縫 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_aurbis |
| star.0101 | star.bis_soul_quick | 簡魂 | 伊芮／葉縫 | starSkillMods | TEXT | 已補正 | — |
| star.0102 | star.bis_soul_speed | 疾魂 | 伊芮／葉縫 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_aurbis |
| star.0103 | star.bis_tale_extend | 長篇 | 伊芮／葉縫 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_aurbis |
| star.0104 | star.bis_tale_inner | 火心 | 伊芮／葉縫 | starSkillMods | TEXT | 已補正 | — |
| star.0105 | star.bis_tale_dash | 奔火 | 伊芮／葉縫 | starSkillMods | OK | 沿用（核對一致） | stars_hooks |
| star.0106 | star.bis_tale_small | 緊環 | 伊芮／葉縫 | starSkillMods | TEXT | 已補正 | stars_aurbis |
| star.0107 | star.bis_heart_refill | 滿心 | 伊芮／葉縫 | starSkillMods | TEXT | 已補正 | — |
| star.0108 | star.bis_heart_reset | 閃心 | 伊芮／葉縫 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_aurbis |
| star.0109 | star.bis_heart_shield | 心盾 | 伊芮／葉縫 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_aurbis |
| star.0110 | star.bis_skill_dust | 記憶熔煉 | 伊芮／葉縫 | starRunEffect | VALUE | 已補正 | stars_aurbis |
| star.0111 | star.bis_knowledge | 知識之書 | 伊芮／葉縫 | starRunEffect | BEHAVIOR | 已補正 | gem_effects、stars_aurbis |
| star.0112 | star.bis_reveal | 晶視 | 伊芮／葉縫 | starRunEffect | OK | 沿用（核對一致） | stars_hooks |
| star.0113 | star.bis_journal | 我們的故事 | 伊芮／葉縫 | starRunEffect | OK | 沿用（核對一致） | gem_effects |
| star.0114 | star.bis_shop_discount | 晶幣 | 伊芮／葉縫 | starRunEffect | OK | 沿用（核對一致） | — |
| star.0115 | star.bis_crystal | 金屬晶 | 伊芮／葉縫 | starMods | OK | 沿用（核對一致） | gem_effects |
| star.0116 | star.bis_keep_moving | 越走越快 | 伊芮／葉縫 | starRampSpeed | BEHAVIOR／TEXT | 已補正 | stars_aurbis |
| star.0117 | star.bis_dodge_stay | 原地扭曲 | 伊芮／葉縫 | starMods | BEHAVIOR／TEXT | 已補正 | stars_aurbis |
| star.0118 | star.bis_second_wind | 破碎重生 | 伊芮／葉縫 | starSecondWind | BEHAVIOR／TEXT | 已補正 | stars_aurbis、stars_generic |
| star.0119 | star.cet_hp_power | 厚積 | 寒鑄／鉚影 | starMods | BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0120 | star.cet_cold_mind | 寒識 | 寒鑄／鉚影 | starMods | BEHAVIOR | 已補正 | stars_cethusk |
| star.0121 | star.cet_hurt_power | 愈挫愈堅 | 寒鑄／鉚影 | starMods | BEHAVIOR | 已補正 | stars_cethusk |
| star.0122 | star.cet_shield_power | 盾後之思 | 寒鑄／鉚影 | starMods | OK | 沿用（核對一致） | — |
| star.0123 | star.cet_guard_kill | 退散 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0124 | star.cet_guard_run | 衝陣 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0125 | star.cet_guard_echo | 雷鳴回響 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR | 已補正 | stars_cethusk |
| star.0126 | star.cet_throw_fast | 急鍛 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0127 | star.cet_throw_level | 厚鍛 | 寒鑄／鉚影 | starSkillMods | OK | 沿用（核對一致） | — |
| star.0128 | star.cet_throw_aura | 寒焰鍛 | 寒鑄／鉚影 | starSkillMods | VALUE／BEHAVIOR | 已補正 | stars_cethusk |
| star.0129 | star.cet_dome_chase | 追霜 | 寒鑄／鉚影 | starSkillMods | VALUE | 已補正 | stars_hooks |
| star.0130 | star.cet_dome_power | 寒噬 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0131 | star.cet_dome_infinite | 長冬 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0132 | star.cet_fist_hurt | 挨揍有理 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0133 | star.cet_fist_ult | 拳意終章 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR／TEXT | 需求維持 50（使用者例外） | stars_cethusk、ultimate_charge |
| star.0134 | star.cet_fist_recast | 連拳 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR | 已補正 | stars_cethusk |
| star.0135 | star.cet_cold_discount | 寒客 | 寒鑄／鉚影 | starRunEffect | BEHAVIOR | 已補正 | stars_cethusk |
| star.0136 | star.cet_cold_gift | 霜禮 | 寒鑄／鉚影 | starRunEffect | BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0137 | star.cet_first_cold_gem | 初霜 | 寒鑄／鉚影 | starRunEffect | OK | 沿用（核對一致） | gem_effects |
| star.0138 | star.cet_boss_dust | 王之殘夢 | 寒鑄／鉚影 | starBossReward | BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0139 | star.cet_start_res | 備料 | 寒鑄／鉚影 | starRunEffect | OK | 沿用（核對一致） | — |
| star.0140 | star.cet_shield_armor | 鍛甲 | 寒鑄／鉚影 | starMods | BEHAVIOR | 已補正（觸發改成「你給出護盾」；目前只有給自己的護盾會觸發，沒有技能把護盾給隊友） | stars_cethusk |
| star.0141 | star.cet_dodge_on_hit | 借力 | 寒鑄／鉚影 | starHurtDodge | BEHAVIOR | 已補正 | — |
| star.0142 | star.cet_frost_resist | 寒中自在 | 寒鑄／鉚影 | starMods | MISSING／TEXT | 已補正 | stars_cethusk |
| star.0143 | star.cet_ap_leech | 汲寒 | 寒鑄／鉚影 | starHealOnDamage | BEHAVIOR | 已補正 | stars_cethusk |
| star.0144 | star.cet_shield_amp | 厚盾 | 寒鑄／鉚影 | starMods | BEHAVIOR | 已補正（放大「你給出的護盾」；給隊友的部分同 0140） | stars_cethusk |
| star.0145 | star.cet_hp_penalty | 壯骨 | 寒鑄／鉚影 | starMods | OK | 沿用（核對一致） | stars |
| star.0146 | star.cet_scaling_hp | 漸壯 | 寒鑄／鉚影 | starScalingStat | VALUE／TEXT | 已補正 | stars、stars_cethusk |
| star.0147 | star.husk_attack_damage | 鉚鋒 | 寒鑄／鉚影 | starStatFlat | OK | 沿用（核對一致） | — |
| star.0148 | star.husk_crit_amp | 裂鉚 | 寒鑄／鉚影 | starCritDamage | OK | 沿用（核對一致） | — |
| star.0149 | star.husk_execute | 斬殘 | 寒鑄／鉚影 | starMods | BEHAVIOR | 已補正 | stars_cethusk |
| star.0150 | star.husk_crit_dot | 裂傷 | 寒鑄／鉚影 | starCritDot | BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0151 | star.husk_dark_blade | 墨刃 | 寒鑄／鉚影 | starMods | BEHAVIOR | 已補正 | stars、stars_cethusk |
| star.0152 | star.husk_dash_haste | 影步 | 寒鑄／鉚影 | starMods | BEHAVIOR | 已補正 | stars_cethusk |
| star.0153 | star.husk_scaling | 百鍊 | 寒鑄／鉚影 | starMods | VALUE／TEXT | 已補正 | stars_cethusk |
| star.0154 | star.husk_stance_extend | 戰意不止 | 寒鑄／鉚影 | starSkillMods | VALUE／BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0155 | star.husk_stance_dodge | 影舞架式 | 寒鑄／鉚影 | starSkillMods | MISSING／TEXT | 部分：波的削弱、架式期間迴避充能與急速、擊敗首領永久加急速已做；規格另外恢復普攻的射程檢查，沒做 | stars_cethusk |
| star.0156 | star.husk_stance_common | 常備架式 | 寒鑄／鉚影 | starSkillMods | OK | 沿用（核對一致） | — |
| star.0157 | star.husk_veil_haste | 影散疾攻 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR | 已補正 | stars_cethusk |
| star.0158 | star.husk_veil_longer | 深霧 | 寒鑄／鉚影 | starSkillMods | OK | 沿用（核對一致） | — |
| star.0159 | star.husk_veil_mend | 霧中療傷 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0160 | star.husk_mark_persist | 宿印 | 寒鑄／鉚影 | starSkillMods | OK | 沿用（核對一致） | stars_hooks |
| star.0161 | star.husk_mark_heal | 噬印 | 寒鑄／鉚影 | starSkillMods | MISSING／TEXT | 已補正 | stars_cethusk |
| star.0162 | star.husk_mark_dodge | 印步 | 寒鑄／鉚影 | starSkillMods | MISSING／BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0163 | star.husk_cross_blue | 藍之型 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR | 部分：蓄力減速、斬後減速略過（使用者規則：招式不影響移動） | stars_cethusk、stars_hooks |
| star.0164 | star.husk_cross_reset | 交錯閃 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_cethusk |
| star.0165 | star.husk_cross_quick | 疾交錯 | 寒鑄／鉚影 | starSkillMods | MISSING／TEXT | 已補正 | stars_cethusk |
| star.0166 | star.husk_cross_single | 孤鋒 | 寒鑄／鉚影 | starSkillMods | BEHAVIOR | 已補正 | — |
| star.0167 | star.husk_platinum | 白金戰利 | 寒鑄／鉚影 | starRunEffect | OK | 沿用（核對一致） | stars_hooks |
| star.0168 | star.husk_intimidate | 威嚇 | 寒鑄／鉚影 | starRunEffect | OK | 沿用（核對一致） | — |
| star.0169 | star.husk_dodge_long | 長影步 | 寒鑄／鉚影 | starMods | OK | 沿用（核對一致） | — |
| star.0170 | star.husk_dodge_kill | 殺中步 | 寒鑄／鉚影 | starKillDodge | BEHAVIOR | 已補正 | stars_cethusk |
| star.0171 | star.husk_dodge_empty | 絕地步 | 寒鑄／鉚影 | starKillDodge | BEHAVIOR | 已補正 | — |
| star.0172 | star.husk_fatal | 殘影求生 | 寒鑄／鉚影 | starFatalMods | BEHAVIOR／TEXT | 已補正 | stars、stars_cethusk、stars_generic |
| star.0173 | star.lac_ability_power | 燧心 | 燧痕／霧刃 | starStatFlat | OK | 沿用（核對一致） | — |
| star.0174 | star.lac_attack_damage | 燧鋒 | 燧痕／霧刃 | starStatFlat | OK | 沿用（核對一致） | stars、stars_lacmist |
| star.0175 | star.lac_attack_range | 遠瞄 | 燧痕／霧刃 | starMods | OK | 沿用（核對一致） | — |
| star.0176 | star.lac_attack_speed | 連扣 | 燧痕／霧刃 | starAttackSpeed | OK | 沿用（核對一致） | — |
| star.0177 | star.lac_cannon_slow | 寬膛 | 燧痕／霧刃 | starSkillMods | TEXT | 已補正 | — |
| star.0178 | star.lac_cannon_push | （已刪除） | 燧痕／霧刃 |  | BEHAVIOR／MISSING／TEXT | 已刪除（使用者 2026-12-04；src/content/removed.js） | stars_lacmist |
| star.0179 | star.lac_cannon_instant | 速膛 | 燧痕／霧刃 | starSkillMods | BEHAVIOR | 已補正 | stars_lacmist |
| star.0180 | star.lac_cannon_reset | 翻身膛 | 燧痕／霧刃 | starSkillMods | OK, TEXT | 沿用（核對一致） | — |
| star.0181 | star.lac_rounds_blast | 爆燃彈 | 燧痕／霧刃 | starSkillMods | VALUE／BEHAVIOR／TEXT | 已補正 | stars_lacmist |
| star.0182 | star.lac_rounds_more | 滿匣 | 燧痕／霧刃 | starSkillMods | OK, TEXT | 沿用（核對一致） | — |
| star.0183 | star.lac_rounds_burn | 灼芯彈 | 燧痕／霧刃 | starSkillMods | MISSING／TEXT | 已補正 | stars_lacmist |
| star.0184 | star.lac_precision_fast | 速瞄 | 燧痕／霧刃 | starSkillMods | VALUE | 已補正 | stars_lacmist |
| star.0185 | star.lac_precision_reset | 收割一槍 | 燧痕／霧刃 | starSkillMods | BEHAVIOR | 已補正 | stars_lacmist |
| star.0186 | star.lac_precision_heavy | 沉星 | 燧痕／霧刃 | starSkillMods | VALUE／TEXT | 已補正 | stars_lacmist |
| star.0187 | star.lac_quick_refill | 整匣 | 燧痕／霧刃 | starSkillMods | OK, TEXT | 沿用（核對一致） | — |
| star.0188 | star.lac_quick_effect | 附咒射 | 燧痕／霧刃 | starSkillMods | VALUE／TEXT | 已補正 | stars_lacmist |
| star.0189 | star.lac_quick_rapid | 連珠 | 燧痕／霧刃 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_lacmist |
| star.0190 | star.lac_stone_bonus | 敲礦 | 燧痕／霧刃 | starStoneBonus | OK | 沿用（核對一致） | gem_effects |
| star.0191 | star.lac_boss_bounty | 懸賞 | 燧痕／霧刃 | starBossReward | BEHAVIOR | 已補正 | stars_lacmist |
| star.0192 | star.lac_shop_discount | 熟客 | 燧痕／霧刃 | starRunEffect | VALUE | 已補正 | stars_lacmist |
| star.0193 | star.lac_shop_more | 挑剔客 | 燧痕／霧刃 | starRunEffect | OK | 沿用（核對一致） | shop、stars_lacmist |
| star.0194 | star.lac_dodge_charges | 多翻 | 燧痕／霧刃 | starMods | OK | 沿用（核對一致） | — |
| star.0195 | star.lac_dodge_speed | 滑步 | 燧痕／霧刃 | starMods | OK | 沿用（核對一致） | — |
| star.0196 | star.mist_lunge_chain | 連突 | 燧痕／霧刃 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_lacmist |
| star.0197 | star.mist_camilla_gift | 故人之禮 | 燧痕／霧刃 | starRunEffect | OK | 沿用（核對一致） | gem_effects |
| star.0198 | star.mist_potion_shield | 藥盾 | 燧痕／霧刃 | starPotion | BEHAVIOR／TEXT | 已補正 | stars_lacmist |
| star.0199 | star.mist_attack_damage | 女武神之刃 | 燧痕／霧刃 | starStatFlat | OK | 沿用（核對一致） | stars |
| star.0200 | star.mist_dash_edge | 疾影之鋒 | 燧痕／霧刃 | starMods | BEHAVIOR | 已補正 | stars、stars_lacmist |
| star.0201 | star.mist_boss_high_hp | 從容挑王 | 燧痕／霧刃 | starMods | BEHAVIOR／VALUE | 已補正 | stars_lacmist |
| star.0202 | star.mist_hunter_bane | 逐獵之星 | 燧痕／霧刃 | starMods | BEHAVIOR／TEXT | 已補正 | stars_lacmist |
| star.0203 | star.mist_scaling_ad | 磨劍之星 | 燧痕／霧刃 | starScalingStat | VALUE | 已補正 | stars_lacmist |
| star.0204 | star.mist_fleche_quick | 綻夢 | 燧痕／霧刃 | starSkillMods | OK | 沿用（核對一致） | stars |
| star.0205 | star.mist_fleche_light | 雷刺 | 燧痕／霧刃 | starSkillMods | MISSING／TEXT | 已補正 | stars_lacmist |
| star.0206 | star.mist_fleche_burst | 遠刺爆裂 | 燧痕／霧刃 | starSkillMods | BEHAVIOR／VALUE／TEXT | 已補正 | stars_lacmist |
| star.0207 | star.mist_lunge_mastery | 傳承之突 | 燧痕／霧刃 | starSkillMods | OK, TEXT | 沿用（核對一致） | — |
| star.0208 | star.mist_lunge_reach | 長突 | 燧痕／霧刃 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_lacmist |
| star.0209 | star.mist_lunge_single | 一點突 | 燧痕／霧刃 | starSkillMods | BEHAVIOR／MISSING／TEXT | 已補正 | stars_lacmist |
| star.0210 | star.mist_parry_all | 八方格擋 | 燧痕／霧刃 | starSkillMods | OK, TEXT | 沿用（核對一致） | — |
| star.0211 | star.mist_parry_perfect | 極意格擋 | 燧痕／霧刃 | starSkillMods | OK, TEXT | 沿用（核對一致） | — |
| star.0212 | star.mist_parry_shield | 返勢 | 燧痕／霧刃 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_lacmist |
| star.0213 | star.mist_resolve_blast | 決意爆發 | 燧痕／霧刃 | starSkillMods | OK, TEXT | 沿用（核對一致） | — |
| star.0214 | star.mist_resolve_mend | 決意癒合 | 燧痕／霧刃 | starSkillMods | BEHAVIOR , TEXT | 已補正 | stars_lacmist |
| star.0215 | star.mist_resolve_common | 日常意志 | 燧痕／霧刃 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_lacmist、ultimate_charge |
| star.0216 | star.mist_cat_friend | 貓之友 | 燧痕／霧刃 | starRunEffect | BEHAVIOR | 未改：商人的貓（先前的設計）→ 使用者決定 | run_events |
| star.0217 | star.mist_start_gold | 盤纏 | 燧痕／霧刃 | starRunEffect | OK | 沿用（核對一致） | stars、stars_lacmist |
| star.0218 | star.mist_dodge_extra | 輕身 | 燧痕／霧刃 | starMods | OK | 沿用（核對一致） | stars |
| star.0219 | star.mist_armor_fragile | 脆甲 | 燧痕／霧刃 | starMods | OK | 沿用（核對一致） | stars_lacmist |
| star.0220 | star.mist_dodge_quick | 一閃 | 燧痕／霧刃 | starMods | OK | 沿用（核對一致） | stars |
| star.0221 | star.mist_swift | 健步 | 燧痕／霧刃 | starMods | VALUE | 已補正 | stars_lacmist |
| star.0222 | star.nac_ability_power | 林思 | 苔語／燼砧 | starStatFlat | OK | 沿用（核對一致） | — |
| star.0223 | star.nac_canine | 愛犬心 | 苔語／燼砧 | starCanineLover | BEHAVIOR／TEXT | 已補正 | stars_nacves |
| star.0224 | star.nac_skill_haste | 林語 | 苔語／燼砧 | starMods | OK | 沿用（核對一致） | — |
| star.0225 | star.nac_summon_speed | 群獵 | 苔語／燼砧 | starSummonBonus | MISSING／TEXT | 已補正 | stars_nacves |
| star.0226 | star.nac_pact_heal | 同契 | 苔語／燼砧 | starSkillMods | BEHAVIOR／VALUE／TEXT | 已補正 | stars_nacves |
| star.0227 | star.nac_pact_slash | 迴斬契 | 苔語／燼砧 | starSkillMods | MISSING／TEXT | 已補正 | stars_nacves |
| star.0228 | star.nac_pact_strong | 芬里爾之誓 | 苔語／燼砧 | starSkillMods | OK | 沿用（核對一致） | stars_hooks |
| star.0229 | star.nac_whisper_quick | 輕語 | 苔語／燼砧 | starSkillMods | TEXT | 已補正 | — |
| star.0230 | star.nac_whisper_speed | 風語 | 苔語／燼砧 | starSkillMods | VALUE／BEHAVIOR／TEXT | 已補正 | stars_nacves |
| star.0231 | star.nac_whisper_tp | 召返 | 苔語／燼砧 | starSkillMods | OK | 沿用（核對一致） | stars_hooks |
| star.0232 | star.nac_blessing_long | 長佑 | 苔語／燼砧 | starSkillMods | TEXT | 已補正 | — |
| star.0233 | star.nac_blessing_save | 蛇蛻 | 苔語／燼砧 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_nacves |
| star.0234 | star.nac_blessing_strong | 獻佑 | 苔語／燼砧 | starSkillMods | MISSING／TEXT | 已補正 | stars_nacves |
| star.0235 | star.nac_call_effect | 葉犬咒牙 | 苔語／燼砧 | starSkillMods | OK | 沿用（核對一致） | stars_hooks |
| star.0236 | star.nac_call_frenzy | 葉犬狂奔 | 苔語／燼砧 | starSkillMods | VALUE | 已補正 | — |
| star.0237 | star.nac_call_more | 群犬 | 苔語／燼砧 | starSkillMods | TEXT | 已補正 | — |
| star.0238 | star.nac_call_pack | 犬群之力 | 苔語／燼砧 | starSkillMods | MISSING／BEHAVIOR／TEXT | 已補正 | stars_nacves |
| star.0239 | star.nac_forest_dust | 林中拾夢 | 苔語／燼砧 | starKillDust | OK | 沿用（核對一致） | — |
| star.0240 | star.nac_forest_shop | 林中舊識 | 苔語／燼砧 | starRunEffect | OK | 沿用（核對一致） | — |
| star.0241 | star.nac_forest_start | 歸林 | 苔語／燼砧 | starRunEffect | OK | 沿用（核對一致） | loop |
| star.0242 | star.nac_summon_gold | 叼金 | 苔語／燼砧 | starSummonGold | OK | 沿用（核對一致） | stars_hooks |
| star.0243 | star.nac_ally_unstoppable | 護群 | 苔語／燼砧 | starAllyUnstoppable | BEHAVIOR | 已補正 | stars_hooks、stars_nacves |
| star.0244 | star.nac_heal_amp | 林之癒 | 苔語／燼砧 | starHealDealt | BEHAVIOR／TEXT | 已補正 | stars_nacves |
| star.0245 | star.nac_self_waltz | 獨舞 | 苔語／燼砧 | starSkillMods | OK | 沿用（核對一致） | stars_hooks |
| star.0246 | star.nac_summon_armor | 群護 | 苔語／燼砧 | starHealDealt | MISSING／TEXT | 已補正 | stars_hooks、stars_nacves |
| star.0247 | star.nac_waltz_armor | 鐵步舞 | 苔語／燼砧 | starSkillMods | OK | 沿用（核對一致） | stars_hooks |
| star.0248 | star.nac_waltz_long | 長舞 | 苔語／燼砧 | starSkillMods | OK | 沿用（核對一致） | stars_hooks |
| star.0249 | star.ves_burning_power | 觀火 | 苔語／燼砧 | starMods | VALUE | 部分：只看燃燒狀態；規格還算營火與熔岩（本作場景沒有對應物件） | stars_nacves |
| star.0250 | star.ves_attack_speed | 晨鐘 | 苔語／燼砧 | starAttackSpeed | OK | 沿用（核對一致） | — |
| star.0251 | star.ves_speed_risk | 燃命急擊 | 苔語／燼砧 | starMods | OK | 沿用（核對一致） | stars |
| star.0252 | star.ves_elite_amp | 誅強 | 苔語／燼砧 | starMods | VALUE | 已補正 | stars_nacves |
| star.0253 | star.ves_ap_to_ad | 化思為力 | 苔語／燼砧 | starLiveConvert | BEHAVIOR | 部分：即時換算已做；不乘「額外攻擊力%」（本作沒有這個屬性） | stars_nacves |
| star.0254 | star.ves_sun_armor | 日甲 | 苔語／燼砧 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_nacves |
| star.0255 | star.ves_sun_extend | 續日 | 苔語／燼砧 | starSkillMods | BEHAVIOR／TEXT | 部分：延長沒有上限（規格是否限在最長時間內不確定） | stars_nacves |
| star.0256 | star.ves_sun_end | 落日 | 苔語／燼砧 | starSkillMods | BEHAVIOR／MISSING／TEXT | 已補正 | stars_nacves |
| star.0257 | star.ves_sun_speed | 日行 | 苔語／燼砧 | starSkillMods | VALUE／TEXT | 已補正 | stars_nacves |
| star.0258 | star.ves_cruel_cold | 寒陽 | 苔語／燼砧 | starSkillMods | MISSING／TEXT | 已補正 | stars_nacves |
| star.0259 | star.ves_cruel_linger | 餘暉 | 苔語／燼砧 | starSkillMods | MISSING／TEXT | 已補正 | stars_nacves |
| star.0260 | star.ves_cruel_move | 行日 | 苔語／燼砧 | starSkillMods | MISSING／TEXT | 已補正（蓄力時不加護甲；能移動是使用者規則，全部角色都一樣） | stars_nacves |
| star.0261 | star.ves_disc_far | 遠罰 | 苔語／燼砧 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars、stars_nacves |
| star.0262 | star.ves_disc_point | 地罰 | 苔語／燼砧 | starSkillMods | TEXT | 已補正 | stars_nacves |
| star.0263 | star.ves_disc_melee | 近罰 | 苔語／燼砧 | starSkillMods | MISSING／TEXT | 已補正 | stars_nacves |
| star.0264 | star.ves_sanct_offense | 攻之聖域 | 苔語／燼砧 | starSkillMods | MISSING／TEXT | 部分：「每 4 擊起點 +1」照混沌祭壇的顯示解讀成每 3 擊一次強化擊 | stars_nacves |
| star.0265 | star.ves_sanct_invuln | 無垢聖域 | 苔語／燼砧 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_nacves |
| star.0266 | star.ves_sanct_point | 遠聖域 | 苔語／燼砧 | starSkillMods | MISSING／BEHAVIOR／TEXT | 部分：指定地點施放與兩種減冷卻已做；減冷卻在場地結束時一次扣（終極技鎖住期間扣不了；規格在開場與爆炸當下） | stars_nacves |
| star.0267 | star.ves_shop_discount | 晨市 | 苔語／燼砧 | starRunEffect | OK | 沿用（核對一致） | — |
| star.0268 | star.ves_start_gold | 旅資 | 苔語／燼砧 | starRunEffect | OK | 沿用（核對一致） | — |
| star.0269 | star.ves_armor | 晨甲 | 苔語／燼砧 | starStatFlat | OK | 沿用（核對一致） | — |
| star.0270 | star.ves_low_hp_armor | 殘陽甲 | 苔語／燼砧 | starMods | OK | 沿用（核對一致） | — |
| star.0271 | star.ves_heavy_shield | 重擊之盾 | 苔語／燼砧 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_nacves |
| star.0272 | star.ves_fire_resist | 耐火 | 苔語／燼砧 | starMods | VALUE | 已補正 | stars_nacves |
| star.0273 | star.ves_health | 晨生 | 苔語／燼砧 | starStatFlat | OK | 沿用（核對一致） | stars |
| star.0274 | star.ves_scaling_armor | 累甲 | 苔語／燼砧 | starScalingStat | VALUE | 已補正 | stars_nacves |
| star.0275 | star.ves_scaling_hp | 漸旺 | 苔語／燼砧 | starScalingStat | VALUE | 已補正 | stars_nacves |
| star.0276 | star.ves_slow_sturdy | 沉穩 | 苔語／燼砧 | starMods | OK | 沿用（核對一致） | stars |
| star.0277 | star.yub_dodge_ap | 星躍 | 星屑 | starMods | OK | 沿用（核對一致） | — |
| star.0278 | star.yub_glass_power | 星燃 | 星屑 | starMods | OK | 沿用（核對一致） | — |
| star.0279 | star.yub_light_mind | 聚光 | 星屑 | starMods | BEHAVIOR | 已補正 | stars_yub |
| star.0280 | star.yub_ability_power | 星思 | 星屑 | starStatFlat | OK | 沿用（核對一致） | — |
| star.0281 | star.yub_light_bane | 灼目 | 星屑 | starMods | BEHAVIOR | 已補正 | stars_yub |
| star.0282 | star.yub_ad_to_ap | 化力為思 | 星屑 | starMods | BEHAVIOR | 部分：即時換算已做；不乘「額外法力%」（本作沒有這個屬性） | stars_yub |
| star.0283 | star.yub_scaling_ap | 星移 | 星屑 | starScalingStat | BEHAVIOR | 已補正 | stars_yub |
| star.0284 | star.yub_skill_haste | 星速 | 星屑 | starMods | OK | 沿用（核對一致） | — |
| star.0285 | star.yub_meteor_burn | 焦土 | 星屑 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_yub |
| star.0286 | star.yub_meteor_ad | 星墜之力 | 星屑 | starSkillMods | OK | 沿用（核對一致） | stars_hooks |
| star.0287 | star.yub_meteor_long | 長夜天災 | 星屑 | starSkillMods | TEXT | 已補正 | — |
| star.0288 | star.yub_meteor_more | 群星天災 | 星屑 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_yub |
| star.0289 | star.yub_ether_auto | 星爆 | 星屑 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_yub |
| star.0290 | star.yub_ether_big | 廣爆 | 星屑 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_yub |
| star.0291 | star.yub_ether_dash | 以太突進 | 星屑 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_hooks、stars_yub |
| star.0292 | star.yub_ether_free | 無縛之觸 | 星屑 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_yub |
| star.0293 | star.yub_nova_far | 遠星 | 星屑 | starSkillMods | MISSING／TEXT | 已補正 | stars_yub |
| star.0294 | star.yub_nova_auto | 自爆星 | 星屑 | starSkillMods | BEHAVIOR | 已補正 | stars_hooks、stars_yub |
| star.0295 | star.yub_nova_chain | 連星 | 星屑 | starSkillMods | MISSING／BEHAVIOR／TEXT | 已補正 | stars_yub |
| star.0296 | star.yub_nova_pull | 引力星 | 星屑 | starSkillMods | MISSING／TEXT | 部分：拉向中心已做；擊飛用暈眩代替（本作沒有擊飛狀態） | stars_yub |
| star.0297 | star.yub_calm_essence | 靜心 | 星屑 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_yub |
| star.0298 | star.yub_calm_shield | 靜盾 | 星屑 | starSkillMods | BEHAVIOR／TEXT | 已補正 | stars_yub |
| star.0299 | star.yub_calm_short | 短寧 | 星屑 | starSkillMods | TEXT | 已補正 | — |
| star.0300 | star.yub_dismantle_shrine | 拆祠 | 星屑 | starRunEffect | OK | 沿用（核對一致） | gem_effects |
| star.0301 | star.yub_dust_risk | 夢塵癮 | 星屑 | starMods | BEHAVIOR／TEXT | 已補正 | stars_yub |
| star.0302 | star.yub_star_cookie | 星光餅乾 | 星屑 | starCookie | VALUE／BEHAVIOR／TEXT | 已補正 | stars_yub |
| star.0303 | star.yub_dodge_charge | 星步 | 星屑 | starMods | OK | 沿用（核對一致） | — |
| star.0304 | star.yub_dodge_short | 碎步 | 星屑 | starMods | OK | 沿用（核對一致） | — |
| star.0305 | star.yub_dodge_far | 流星步 | 星屑 | starMods | OK | 沿用（核對一致） | — |
