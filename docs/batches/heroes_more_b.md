# 批次 heroes_more_b — 交接筆記（2026-11-27 夜）

兩位新角色（赤砧＝規格 Hero_Vesper、星屑匠＝規格 Hero_Yubar）完整可玩，另加既有四位角色的 6 個額外特性（含 2 個替換用迴避）。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/heroes_more_b.js` | 2 位角色、24 個技能資料（16 個新角色＋8 個額外特性）、zh-TW 文字、行為驗證、特效配方 |
| `src/sim/batches/heroes_more_b.js` | 彙整處理器（skills） |
| `src/sim/batches/heroes_more_b_vesper.js` | 赤砧的 8 個處理器 |
| `src/sim/batches/heroes_more_b_yubar.js` | 星屑匠的 7 個處理器（普攻共用 rangedBasic） |
| `src/sim/batches/heroes_more_b_extra.js` | 既有角色額外特性的 8 個處理器 |
| `src/sim/batches/heroes_more_b_util.js` | 共用小工具的複本（見「循環載入」） |
| `src/content/heroes.js` | 只在四位既有角色的 `slots.identity` 後面加了新特性 ID |

## 做了哪些（規格類別 → 本作 ID／名稱；名稱全為本作命名，規格包沒有這些原創名）

### 赤砧 `hero.emberanvil`（Hero_Vesper，hero.0008）
HP 280／AD 54／AP 33／護甲 3／移速 4.9／半徑 0.55；每級 HP +25%、AD +2、AP +1、護甲 +2。

| 規格 | 本作 | 槽 |
|---|---|---|
| At_Atk_VesperMace（attack.0008） | `skill.anvil_mace` 赤砧錘（behavior `maceBasic`） | 普攻 |
| St_M_Charge（skill.0065） | `skill.anvil_charge` 砧衝（`anvilCharge`） | 迴避 |
| St_Q_CruelSun（0073） | `skill.scorch_slam` 烈陽砸（`scorchSlam`） | Q |
| St_Q_Discipline（0074） | `skill.vow_leap` 戒躍擊（`vowLeap`） | Q |
| St_R_SanctuaryOfEl（0116，終極） | `skill.anvil_sanctum` 聖砧域（`anvilSanctum`） | R |
| St_R_BaptismOfSun（0091） | `skill.sun_rite` 浴陽（`sunRite`） | R |
| St_D_Resolve（0032） | `skill.steadfast_anvil` 堅砧（`steadfastAnvil`） | 被動 |
| St_D_MercyOfEl（0030） | `skill.mercy_hammer` 慈光錘（`mercyHammer`） | 被動 |

### 星屑匠 `hero.cinderloom`（Hero_Yubar，hero.0009）
HP 180／AD 32／AP 43／護甲 0／移速 5.1／半徑 0.35；每級 HP +20%、AP +3。

| 規格 | 本作 | 槽 |
|---|---|---|
| At_Atk_YubarStardust（attack.0009） | `skill.stardust_shot` 星屑彈（`rangedBasic`） | 普攻 |
| St_M_Flicker（0070） | `skill.star_flicker` 閃星（`starFlicker`） | 迴避 |
| St_Q_EtherealInfluence（0075） | `skill.ether_loop` 迴乙光（`etherLoop`） | Q |
| St_Q_SuperNova（0084） | `skill.nova_burst` 新星爆（`novaBurst`） | Q |
| St_R_Cataclysm（0094，終極） | `skill.star_cataclysm` 墜星劫（`starCataclysm`） | R |
| St_R_Tranquility（0125） | `skill.still_breath` 靜息（`stillBreath`） | R |
| St_D_ExoticMatter（0028） | `skill.exotic_core` 異質核（`exoticCore`） | 被動 |
| St_D_ConvergencePoint（0025） | `skill.star_convergence` 匯星點（`starConvergence`） | 被動 |

### 既有角色的額外特性（規格 Identity 特性 skill.0133–0146）
規格包**沒有寫這些特性屬於誰**（所有角色的 loadout 都沒列，`traveler` 欄位空白）。0134／0137／0140 已是寒鑄、鉚影的特性；
其餘 6 個依主題分配（本作設計），加到 `heroes.js` 該角色 `slots.identity` 的最後：

| 規格 | 本作 | 分配給 |
|---|---|---|
| St_D_ParryMaster（0138）＋St_M_ParryMaster（0146） | `skill.parry_master` 卸鋒式＋`skill.parry_guard` 卸鋒（換掉迴避） | 青鋒 |
| St_D_ExplosionArtist（0135） | `skill.blast_artist` 爆炎步 | 硝徑 |
| St_D_BurningFist（0133） | `skill.burning_fist` 燃拳 | 硝徑 |
| St_D_IceColdPresence（0136）＋St_M_IceColdPresence（0145） | `skill.ice_cold_presence` 寒息＋`skill.ice_dash` 寒衝（每 10 秒換掉迴避） | 寒鑄 |
| St_D_SharedPain（0141） | `skill.shared_pain` 痛連 | 寒鑄 |
| St_D_QuartetOfDeath（0139） | `skill.death_quartet` 四重殞 | 鉚影 |

任務清單裡其他候選（St_M_DreamyWaltz、St_QR_*、St_Q_GoldenBurst/Reduction/SylvanCall/MoonlightPact、St_R_ChainReaction/DangerousTheory/NaturesWhisper/SerpentineBlessing、
St_D_BeautifulThreat/DisintegratingClaw/HeartOfThePack/CircleOfLife/PrismaticEyes、St_M_FeatheryDash、St_M_Sprint）屬於伊芮、綴頁、蘚語，由另一批次負責，這裡沒做。
四位既有角色的 loadout 技能原本就全部做完了。

## 假設與本作設計（程式與資料註解都有標）

- **星屑彈彈速**：規格 200／80 格／秒，模擬每 tick 判定一次會穿過目標，改 60／40。
- **規格沒給的判定範圍**：砧衝撞擊半徑 2、戒躍擊擊地半徑 2.1（取施放指示）、堅砧推擊與慈光錘光弧（前方 3.5 格、124° 扇形）、
  迴乙光爆炸 2.5、新星爆星體基礎半徑 1（×1→3）、異質核爆炸 2.5、匯星點彈射 4、寒衝爆發 3、爆炎步兩種爆炸 3、燃拳拳擊 2。
- **使用者規則（施放不影響移動）**：烈陽砸蓄力、新星爆吟唱、靜息吟唱、卸鋒都可邊走邊放（規格原本鎖移動或自減速 30%）。
  新星爆吟唱與靜息期間仍照規格不能普攻與施放記憶；新星爆期間可以迴避（迴避會結束吟唱動作，但星體留著、再按仍可引爆）。
- **目標選取**：沒有點選目標的操作，戒躍擊取游標 2.5 格內的敵人（沒有就跳到游標點）；閃星、聖砧域、新星爆、墜星劫用游標點（夾在射程內）。
- **嘲諷**（浴陽）：單人遊戲敵人本來就追英雄，只記錄 `tauntUntil`。
- **砧衝傷害**：規格 DefaultDamage（最大生命 15%）以物理傷害表示。
- **痛連**：以最終傷害直接傳導（純粹傷害，不再算護甲），沿用原元素；「一次施放」以「技能冷卻開始的時間」辨識。
- **寒衝的最大生命成長**只保留在當前房間（重建英雄會補回，但換房時 createHero 是全新狀態）。真正跨房保存需要 run 層（`src/run/run.js`／存檔）支援每個技能的永久資料——**需要改共用檔**。
- **爆炎步**用規格特性欄位的 4 秒冷卻限制觸發頻率。

## 循環載入（重要，其他批次也會遇到）

批次檔**不能** import `src/sim/essences.js`、`src/sim/hero.js`、`src/sim/skills/melee_basic.js`、`ranged_basic.js`、`dodge_dash.js`：
`combat.js → room_mods.js → batches/index.js → 批次 → essences.js → batches/index.js（尚未初始化）` 會在載入時丟 `Cannot access 'BATCH_ESSENCE_HANDLERS' before initialization`。
所以 `heroes_more_b_util.js` 放了 `aimAngle`、`currentAttackSpeed`、`addBuff`、`assistedAngle`、`rollBasicCrit`、迴避流程的複本（原版改了要同步）。
BATCH_GUIDE.md 寫可以 import essences.js 的 addBuff，實測會壞，建議更正指南。

## 需要共用檔配合的地方

1. **素材綁定**（`src/content/assets.js`，`ASSETS_DEFAULT.bindings`）：
   ```js
   { contentId: "hero.emberanvil", event: "sprite", asset: { type: "sprite", painter: "heroFigure", look: "hero.0008" } },
   { contentId: "hero.cinderloom", event: "sprite", asset: { type: "sprite", painter: "heroFigure", look: "hero.0009" } },
   ```
2. 寒衝最大生命的跨房保存（見上）。
3. BATCH_GUIDE.md 的循環載入說明。

## 驗證

- `npm test`：本批次的 7 個主動技能都「施放後發出統一特效並造成傷害」通過；被動初始化、特效配方規約通過。
  其他失敗來自別的批次（寫作當下：回放基準因別批次改了掉落與流程而不同、fire/fireball 被 5 個技能當主特效、stars 數量上限；之前也出現過精華處理器缺漏 elOurStoryDone 等）。本批次改 heroes.js 只在 identity 候選尾端加 ID，不影響預設配裝與回放。
- 用機器人跑完整局（暫時排除別批次壞掉的精華）：赤砧兩種配裝、星屑匠兩種配裝都能從頭打到結束、沒有例外，勝率與既有角色相近。

## 還沒做／可以改進

- 規格的「星座」（Se_Star_Vesper_*／Se_Star_Yubar_*，角色專屬星座）沒做（不在這批範圍）。
- 普攻、技能的動畫用通用 `heroFigure` 畫法；赤砧的錘擊仍發一般 `swing` 事件（顯示層畫成揮擊弧）。
- 星屑匠普攻規格需要指定目標（allowNonTargetedCast 0）與連線光束；本作用游標方向＋瞄準輔助。
- 聖砧域的地面移動用指數趨近代替 SmoothDamp。
