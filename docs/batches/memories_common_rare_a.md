# 批次 memories_common_rare_a（2026-11-27 夜）

掉落記憶（slot `"any"`）23 個，**全部完成**。`npm test` 的 skills 測試全部通過（每個都會施放、發出 skill.fx，有 `params.dmg` 的都打得到敵人）。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/memories_common_rare_a.js` | 資料（definitions）、zh-TW 文字（locale）、行為驗證（behaviors）、特效配方（fx） |
| `src/sim/batches/memories_common_rare_a.js` | 登錄表（合併下面兩個檔） |
| `src/sim/batches/memories_common_rare_a_common.js` | 常見記憶處理器 |
| `src/sim/batches/memories_common_rare_a_rare.js` | 稀有記憶處理器 |
| `src/sim/batches/memories_common_rare_a_kit.js` | 本批次的小工具：aimTarget（目標型）、aimPoint（地點型）、enemiesNear、inCombat、lockCooldown（效果結束才冷卻） |

## 對照表（規格類別 → 本作 id／名稱／behavior）

常見 9 個（skill.0002～0018）用規格包 portable 的原創名（COMMON_LIGHT_AND_DARK、COMMON_TRAIL_BLEED、COMMON_ICE、COMMON_MELEE_GUARD、COMMON_RANGED_SUPPORT）；影行與 13 個稀有在 portable 搜不到 loot id 或類別名，為本作命名。

| 規格 | loot | 稀有度 | 本作 id | 名稱 | behavior |
|---|---|---|---|---|---|
| St_C_BeamOfLight | skill.0002 | common | skill.beam_of_light | 曙線 | beamOfLight |
| St_C_CorrosiveTrails | skill.0003 | common | skill.corrosive_trail | 蝕霧行 | corrosiveTrail |
| St_C_IceBlock | skill.0009 | common | skill.ice_block | 冰殼 | iceBlockShield |
| St_C_MassProtection | skill.0012 | common | skill.mass_protection | 連環壁 | massProtection |
| St_C_Pew | skill.0013 | common | skill.pew | 熾弦 | pewShot |
| St_C_Purgatory | skill.0015 | common | skill.purgatory | 回焰井 | purgatoryStrike |
| St_C_Sneeze | skill.0016 | common | skill.sneeze | 霆息 | sneezeBlast |
| St_C_SparklingWaterGun | skill.0017 | common | skill.sparkling_water_gun | 淨泡 | sparklingWaterGun |
| St_C_Starfall | skill.0018 | common | skill.starfall | 墜星雨 | starfallRain |
| St_R_ShadowWalk | skill.0120 | common（掉落表） | skill.shadow_walk | 影行 | shadowWalkDash |
| St_R_AnnoyingBanner | skill.0150 | rare | skill.annoying_banner | 擾旗 | annoyingBanner |
| St_R_BlackArbalest | skill.0092 | rare | skill.black_arbalest | 黯弩 | blackArbalest |
| St_R_BoneCrusher | skill.0093 | rare | skill.bone_crusher | 裂骨衝 | boneCrusher |
| St_R_Chomp | skill.0096 | rare | skill.chomp | 獠噬 | chompBite |
| St_R_DancingBlades | skill.0097 | rare | skill.blade_storm | 刃嵐 | bladeStorm |
| St_R_DarkGrenade | skill.0099 | rare | skill.dark_grenade | 黯雷 | darkGrenade |
| St_R_FlamingWhip | skill.0100 | rare | skill.flaming_whip | 焰鞭 | flamingWhip |
| St_R_Frostbite | skill.0101 | rare | skill.frostbite | 凍痕 | frostbiteEmpower |
| St_R_GlacialHammer | skill.0102 | rare | skill.glacial_hammer | 凜槌 | glacialHammer |
| St_R_GreatFrostSword | skill.0103 | rare | skill.great_frost_sword | 霜闊劍 | greatFrostSword |
| St_R_Ignite | skill.0104 | rare | skill.ignite | 點燼 | igniteTarget |
| St_R_Immolation | skill.0105 | rare | skill.immolation | 焚身 | immolationAura |
| St_R_Inspire | skill.0106 | rare | skill.inspire | 勵嘯 | inspireRoar |

## 規格對應與決策

- 數值來源：`assets/by_type/Ai_*／Se_*／Sum_*.json` 的 ScalingValue（apFactor→ap、adFactor→ad、addedHpFactor→bonusHp、scalingMultiplier→m；lvlFactor 的寫成 `xxBase＋xxPerLevel`）。行為照 `behavior/csharp/` 同名檔。
- **使用者規則優先**：規格的自身緩速（曙線 selfSlow 22、裂骨衝撞牆後 80% 緩速）與施放後硬直（獠噬 postDaze、霜闊劍 daze）不做；非位移技能 `allowMove`。黯弩的後座力（selfKnockback 2.25 格）保留為短位移。
- **單人遊戲**：「友軍」治療／護盾都作用在自己（曙線、冰殼、連環壁、回焰井、淨泡、勵嘯）。淨泡「命中友軍治療並清火」改為施放時治療自己並清除自己的火焰層數（本作設計）。勵嘯自己受 200% 效果（規格 selfMultiplier）。
- **lockCooldownUntilKilled**（效果結束才開始冷卻）：曙線、蝕霧行、冰殼、裂骨衝、凍痕、焚身、勵嘯。施放時先用 `lockCooldown` 把冷卻顯示成「效果時間＋冷卻」當保底，效果結束時 `startCooldown`。
- 持續效果放 `skill.state` 由 handler 的 `tick` 推進（毒氣、冰殼護盾、連環壁衰減、擾旗、刃嵐、凍痕、焚身、勵嘯），重建英雄不會斷。
- 攻擊強化（凍痕、勵嘯）掛 `hero.hooks.onAttackEffect`（在 init 登錄），追加傷害是連鎖（chain，不再觸發命中效果）。同一 tick 的多個命中算同一次攻擊（本作假設）。
- 「依暴擊率機率強化」（影行、黯弩、黯雷）：`nextFloat(rng) < 暴擊率`（規格 empowerChance＝1×crit%）。
- 曙線：0.5 秒後再按可停止引導（規格 uncancellableTime 0.5）。點燼：`init` 設 `skill.refillAll = true`（規格 addedCharges 99＝一次補滿）。淨泡：不在戰鬥中時冷卻與充能暫停（規格 ShouldTickCooldown）。
- 焚身的自我傷害直接扣 `hero.hp`（規格 PureDamage 無視護甲護盾；用 dealDamage 會給受擊無敵），最低留 1。

### 本作設計／假設（規格沒有或引擎沒有）

- 擾旗：引擎沒有召喚物與仇恨系統 → 旗幟是不可被攻擊的區域（沒有 92 生命／100 護甲），「迫使敵人攻擊旗幟」以「每次噪音把敵人拉向旗幟 1.2 格」近似。
- 刃嵐：做成區域（不是召喚物）；判定半徑 3（規格施放指示 4，碰撞範圍未提供）。
- 裂骨衝：撞牆＝`moveEntity` 撞到牆或障礙；開放房間可能撞不到 → 最長 3 秒自動引爆、再按一次可提早引爆（allowMove 為否的動作不走 hero.js 的再按流程，所以在 step 裡用 consumePress 讀按鍵）；震波半徑 3.5、衝撞判定 2.5×3.5 為假設。
- 霆息：規格說「完全沒用」（原作只有天空區域才噴光束）→ 只有特效、沒有傷害。規格 `excludeFromPool: true`，資料已寫 `excludeFromPool: true`，**但 `src/run/run.js` 的掉落池（約第 213 行）目前不看這個欄位**，所以還是會掉。
- 規格 portable 值：蝕霧行氣團半徑 2.35；墜星雨施放條件 8 格、每顆在 9.5 格內挑目標、顆數 roundEven(3.15＋0.4×等級)。
- 其他假設半徑：影行碎片索敵 7、凜槌槌頭中心（5 格處、半徑 1.5）、點燼爆炸 2.5、焚身 4（施放指示）、黯雷手雷速度取 40（規格 30→50 加速）、回焰井治療球速度 15。

## 需要改共用檔的地方（沒改，交給整合者）

1. `src/run/run.js` 掉落池加 `&& !d.excludeFromPool`（霆息不該掉落，規格 excludeFromPool）。

## 測試狀態（2026-11-27 夜）

- skills 測試：本批 23 個全部通過。
- 失敗但把本批 definitions 清空後一樣失敗：replay／assets 回放基準、flow 首領勝利（時好時壞，依掉落而定）、skills › skill.ember_ring（heroes_more 批次）、skill_fx「impacts/hit-spark 被 5 個技能當主特效」（ink_bolt、fire_load、ink_nail、phase_shift、ether_loop，不含本批）。
- 本批主特效盡量挑沒人用的 pixelfx（tractor-beam、shatter-death、petrified、candle、portal、emp-blast、earth-spike、flare、torch…），寫入時每種 ≤4；之後別的批次加特效時注意不要超過 4。
- **特效配方沒有在瀏覽器圖鑑「預覽」實際看過**（CONTENT_RULES 要求），scifi/tractor-beam、status/petrified、spawn/shatter-death 等的大小方向可能需要微調。
- 回放基準：新增 23 個可掉落記憶本來就會改變掉落結果，整合後要 `npm run goldens`。
