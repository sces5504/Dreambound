# 批次 essences_epic_legendary（史詩／傳說／獨特精華）— 交接文件

> 2026-11-27 夜。檔案：
> - `src/content/batches/essences_epic_legendary.js`：49 筆精華資料、zh-TW 文字、行為驗證（`el*`）、精華特效配方（procKind `el*`）
> - `src/sim/batches/essences_epic_legendary.js`：49 個處理器（行為名都以 `el` 開頭）
> - `src/sim/batches/essences_epic_legendary_kit.js`：共用小工具（GemDefault 成長、重複計時器、暫時護甲／屬性、施放強化窗口、精華追加傷害、自身扣血、run 層事件）
>
> 數值照規格包 `spec/essences/Gem_*.md` 的 ScalingValue（`{ base, m }`，m＝basicAddedMultiplierPerLevel×100）與 `behavior/csharp/Gem_*.cs`、`Ai_*`、`Se_*`。
> 名稱：盾心（0096）、魂燈（0093）是規格包 portable 的原創名，其他都是本作命名（資料註解有寫）。
> 碰撞器半徑規格沒給數字的地方都寫了「假設」（資料檔註解）。

## 做了哪些（規格類別 → 本作 id／名稱）

### 史詩（29）

| 規格 | 本作 id | 名稱 | 狀態 |
|---|---|---|---|
| Gem_E_Aftershock (0018) | essence.frost_quake_core | 霜震核 | 完成（衝擊波半徑 4 假設） |
| Gem_E_Apathy (0019) | essence.cold_apathy_scale | 寒漠鱗 | 完成 |
| Gem_E_Blossom (0020) | essence.bloom_graft | 綻芽接 | 完成（單人：治療自己） |
| Gem_E_Clemency (0021) | essence.mercy_vein | 寬憫脈 | 完成 |
| Gem_E_Crimson (0022) | essence.crimson_bloom_core | 緋綻核 | 完成（基礎半徑 2 假設） |
| Gem_E_Direness (0023) | essence.dire_pulse_sand | 危脈砂 | 完成 |
| Gem_E_Domination (0024) | essence.dominion_crown | 御暴冠 | 完成（2026-11-27：暴擊次數存 gem.state.crits，整局保留） |
| Gem_E_Fangs (0025) | essence.twin_fang | 雙獠牙 | 完成 |
| Gem_E_Fever (0026) | essence.fever_seed | 熱疫種 | 完成 |
| Gem_E_Flexibility (0027) | essence.yield_reed_knot | 柔葦結 | 完成 |
| Gem_E_Insensitivity (0028) | essence.ember_step_mine | 燼步雷 | 完成（炸彈半徑 2 假設） |
| Gem_E_Insight (0029) | essence.clear_insight_eye | 洞明眼 | 完成 |
| Gem_E_Inversion (0030) | essence.invert_phase_prism | 逆相稜 | 部分：元素反轉是靜態的（依技能資料的元素反轉一次，見下） |
| Gem_E_Metal (0031) | essence.iron_toll_chip | 鐵償片 | 完成 |
| Gem_E_Might (0032) | essence.giant_poise_heart | 巨衡心 | 完成 |
| Gem_E_Obsidian (0033) | essence.obsidian_lure | 黑曜引 | 完成 |
| Gem_E_Omega (0034) | essence.final_mark | 終焉刻 | 完成 |
| Gem_E_Opportunity (0035) | essence.gap_feather | 乘隙羽 | 完成 |
| Gem_E_OurStory_Completed (0036) | essence.journey_tale_done | 同行紀・完 | 部分：AD/AP% 為假設成長值；「扭曲衝刺」加成本作無對應迴避 |
| Gem_E_OurStory_Unfinished (0037) | essence.journey_tale_draft | 同行紀・未完 | 完成（2026-11-27：擊殺數 gem.state.kills；品質 world.stats.gemQuality 清房套用、滿 500 升級） |
| Gem_E_Overload (0038) | essence.overload_wick | 超載芯 | 完成（治療加成略過，見下） |
| Gem_E_Pain (0039) | essence.pain_ripple_stone | 痛漣石 | 完成（範圍半徑 3 假設） |
| Gem_E_Predation (0040) | essence.prey_hunter_fang | 獵首牙 | 完成（整合時接上：寶珠屬性 statGain → run.permStats；伏擊的獵手帶 hunter 旗標） |
| Gem_E_Protection (0041) | essence.bulwark_sigil | 守壁符 | 完成 |
| Gem_E_Reflex (0042) | essence.reflex_frost_scale | 反霜鱗 | 完成（寒流 6×2.5 假設） |
| Gem_E_Thunder (0043) | essence.thunder_call_bell | 召雷鈴 | 完成（落雷半徑 1.75 假設） |
| Gem_E_Twilight (0044) | essence.nightfall_veil | 夜幕紗 | 部分：普攻改為「加 1 層暗」而非轉暗屬性傷害（見下） |
| Gem_E_Umbra (0045) | essence.umbra_shard | 影蝕片 | 完成 |
| Gem_E_Virtuousness (0046) | essence.virtue_seal | 德印 | 完成 |

### 傳說（14）

| 規格 | 本作 id | 名稱 | 狀態 |
|---|---|---|---|
| Gem_L_CamillasGift (0047) | essence.gift_blossom | 贈禮花 | 完成（2026-11-27：售價 sellGold、每區 +sellPerWorld；破碎換品質 10 的黯裂扣、不重建英雄；來源＝女武神星座「故人之禮」） |
| Gem_L_ChaosApple (0048) | essence.discord_apple | 紛爭果 | 完成（本作設計：每進房間換一次；同房間重建沿用；84 個 slot:any 記憶都測過能變形、施放、換回） |
| Gem_L_Culinary (0094) | essence.kitchen_spice | 廚藝香 | 完成（2026-11-27，本作設計：食材自動收進 world.stats.ingredients；商人旁的料理鍋＝兩顆選項珠，屬性記在 run.chaos） |
| Gem_L_DivineFaith (0049) | essence.devout_lamp | 虔信燈 | 完成（2026-11-27：層數 gem.state.stacks，整局保留） |
| Gem_L_Embertail (0050) | essence.ember_tail_plume | 燼尾羽 | 完成（彈跳 6、偵測 8 格假設） |
| Gem_L_HeartOfGold (0051) | essence.gold_heart_sand | 金心砂 | 完成（金幣讀 world.loot.gold＋本房收入；花費從 world.stats.goldGained 扣） |
| Gem_L_Liberty (0095) | essence.unbound_wing | 解縛翼 | 完成（只加生命上限，不補目前生命，假設） |
| Gem_L_MetalCrystal (0052) | essence.odd_sheen_crystal | 異彩晶 | 完成（規格本來就沒有效果） |
| Gem_L_Paranoia (0053) | essence.dread_eye | 疑懼瞳 | 完成（自動施放偵測 8 格假設） |
| Gem_L_Perfect (0054) | essence.flawless_facet | 完晶面 | 完成 |
| Gem_L_PureWhite (0055) | essence.pure_white_plume | 純白羽 | 完成 |
| Gem_L_SolarEye (0056) | essence.blaze_sun_eye | 熾日瞳 | 完成（範圍 10 假設） |
| Gem_L_Supersymmetry (0096) | essence.shield_heart | 盾心 | 部分：卸下後生命停在 1（回填比例需要 run 層） |
| Gem_L_SuppressedArcanum (0057) | essence.sealed_arcanum | 封秘金 | 完成（爆炸半徑 4 假設） |

### 獨特（6）

| 規格 | 本作 id | 名稱 | 狀態 |
|---|---|---|---|
| Gem_U_EternalFlame (0090) | essence.undying_flame | 不滅焰 | 完成 |
| Gem_U_GlacialCore (0091) | essence.abyss_ice_core | 冰淵核 | 完成（以每 tick 生命增加量累積「回復量」，溢補不算，假設） |
| Gem_U_GuidingCompass_Charged (0102) | essence.guiding_needle_full | 引路針・滿 | 完成（2026-11-27，本作設計的獎賞：規格的北極星首領本作沒有，清掉目的地房間給獨特記憶） |
| Gem_U_GuidingCompass_NotCharged (0103) | essence.guiding_needle | 引路針 | 完成（2026-11-27：詛咒「惶惶」−25% 最大生命、小頭目 +50／首領 +100、滿 500 充能；來源只有昇華祭壇（傳說→獨特），規格來源是本作沒有的「無星之路」模式） |
| Gem_U_LastStarlight (0092) | essence.last_starlight | 末星光 | 完成 |
| Gem_U_SoulPrison (0093) | essence.soul_lantern | 魂燈 | 部分：救命有；「之後毀壞」只發事件（kind "consume"），同房間只觸發一次 |


## 本作做法與差異（處理器註解也有寫）

- **精華自己的追加傷害**一律是連鎖（`procs:false`、`tags.proc`），不再觸發命中類效果（DAMAGE_RULES §8.3），也不帶技能槽標籤，所以不會被同槽精華再放大。
- **施放強化**（終焉刻、超載芯、金心砂、純白羽）：規格是 OnCastCompleteBeforePrepare 只強化「這一次施放」。本作有的技能施放完成在命中前、有的在後，所以用 kit 的 `castEmpower`：「施放完成」或「此技能命中」先到者消耗一次；新的施放＝冷卻時間戳比上次消耗時變大（冷卻縮短只會變小，不算新施放），強化持續到下次施放或 4 秒。已確認超載芯在迅掠、迴刃、凝霜扇上每次施放只扣一次血。
- **跨重建保留的狀態**放 `skill.state`（rebuildHero 會沿用），而且每次用時重新取（不能在處理器裡先抓起來）；加在 `skill.haste` 的量記在技能實例 `skill.elHaste`（不在 state，因為重建時 haste 重算）。
- **暫時護甲**走 kit 的 `setArmorBonus`（同 key 只算一份；升級時 `onLevelUp` 補回，因為 progression.js 升級會把 hero.armor 重設）。
- **自身扣血**（超載芯、封秘金、柔葦結的分攤）直接改 hp，不經過 dealDamage（否則會給受擊無敵、會被格擋）。
- **逆相稜**：combat.js 的元素轉換是靜態的 `skill.convertElement`，所以依技能資料的元素反轉一次（多元素技能用第一個）。
- **夜幕紗**：規格把普攻改成暗屬性傷害；普攻沒有技能槽標籤、轉不了元素，改為普攻命中加 1 層暗。
- **超載芯／金心砂／燼尾羽／虔信燈的「治療也增加」**：本作沒有逐技能的治療修正（heal() 不知道來源技能），只做傷害部分。
- **冰淵核**：以每 tick 生命增加量當作回復量（模擬不能讀 `world.events`，顯示層每幀會清空，會讓結果依畫面時序而變）；溢補不算、升級補的生命也算（假設）。
- **盾心**：建英雄後下一 tick 才把最大生命改成 1（等其他精華加完最大生命）；之後每 0.1 秒檢查上限與 4 秒補滿。

## 2026-11-27 run 層整合（精華跨房狀態、品質變更、贈禮花、廚藝香、引路針）

- 處理器第 6 個參數 `gem`＝{ uid, id, quality, slot, index, state, entry }（src/sim/essences.js applyEssences）。`gem.state` 依 uid 存在 `hero.gemState`，
  session `syncPersist`（提交、清房、出房）寫回 `run.gemState`，下次建英雄由 `heroSetupOf(run).gemState` 帶回；rebuildHero 沿用房內最新值。
- 房內累積、要寫進存檔的收穫：`world.stats.gemQuality[uid]`（血契珀犧牲、引路針充能、同行紀擊殺成長）、`world.stats.ingredients`（廚藝香）→ 清房時 `src/run/gem_effects.js applyClearGains`。
- 進房（enterNode → gemsOnArrive）：遠途籌替同槽另一顆 +10（第一次抵達的戰鬥／首領房，種子雜湊選，重打不重複）、引路針任務、詛咒解除、料理鍋。進新區（gemsOnZoneEnter）：贈禮花漲價。
- 精華資料可帶額外欄位（placeHeld 保留）：sellGold、sellPerWorld（售價）、dustValue（拆解夢塵）、statPct（同行紀・完的 AD/AP%）、hpPct（金屬晶的最大生命補回）。
- run_events：事件可帶 uid；`quiet:true`（贈禮花破碎）只存檔不重建英雄；`compassCurse` 加詛咒；舊的 killProgress 事件已移除（改走 gemQuality）。

## 需要 run 層／共用檔的地方（原始交接，2026-11-27 已處理的標「已做」）

1. **`src/sim/world.js` emit 的 kind 被蓋掉（影響所有精華特效，不只本批）**：`emit(world, "essence.proc", { kind: "echo" })` 產生的事件是 `{ kind, ...data }`，所以事件的 kind 變成 "echo"，`event_fx.js` 的 `case "essence.proc"` 永遠進不去 → 精華特效配方（ESSENCE_FX）都不會播放。建議修法二選一：
   - event_fx.js 的 `default:` 加 `if (skillFx.essenceProc(ev, world)) break;`（最小改動：ev.kind 本來就是 procKind）；或
   - emit 改成 `{ ...data, seq, tick, kind }` 並把精華事件的 kind 改名為 `procKind`（要同步改 skill_fx.js essenceProc 與所有 emit）。
2. **`src/run/run.js` rollEssence**：
   - 要過濾 `def.excludeFromPool`（本批：同行紀・完、同行紀・未完、贈禮花、異彩晶、兩個引路針）。
   - 目前 minRarity="rare"（小頭目、林間祠、商人）會從「稀有以上」抽，所以史詩／傳說已經會掉落；普通祭壇仍只有常見／稀有。若要照規格加史詩／傳說權重需要調整（規格 LOOT_POOLS.md）。
   - 獨特（unique）不在 order 裡，不會掉落；規格的獨特精華來源是事件／任務（之後要另外的掉落來源）。
3. **`world.flags.essenceEvents`**（本批新增的約定，session 尚未讀取）：模擬發 `{ tick, id, kind, ... }`，給 run 層在清房／離房時套用：
   - `killProgress`（同行紀・未完：每殺一個；run 層累積 every=75 → 品質 +50，品質 ≥500 換成 `upgradeTo`）
   - `break`（贈禮花：換成 sourceRef essence.0015 的破損版，屬於 essences_common_rare 批次）
   - `consume`（魂燈：移除這個精華）
   - `statGain`（獵首牙寶珠：永久 +AD／AP／最大生命）
   - `ingredient`（廚藝香：料理食材，等料理鍋）
4. **（已做）整局保留的層數**：御暴冠（暴擊傷害累積）、虔信燈（信仰層數）目前只在同一房間內累積；要整局保留需要 run 層把層數存進精華實例（例如 gem.state）並在建英雄時傳給處理器（applyEssences 目前只傳 params 與品質）。
5. **盾心卸下回填**：卸下後生命停在 1；規格是回填裝備時記下的生命比例（需要 run 層記錄）。
6. **（已做）獵人旗標**：獵首牙判斷 `t.hunter`／`t.boss`／`t.miniBoss`；目前敵人沒有 `hunter` 旗標（獵人生成在 run/mapgen），要在建獵人時設 `hunter: true`。
7. **（已做）** 引路針兩種（任務／詛咒）、廚藝香的料理鍋、贈禮花的商店販賣。

## 驗證

- `npm test`（最後一次）：186 通過、8 失敗：回放基準×6、assets 重播、stars 上限——都來自別的批次或內容池變大。中途驗證過：把本批 definitions 清空重跑，失敗項目相同，所以不是本批造成；回放基準需要所有批次完成後再 `npm run goldens`（本批沒有重生）。精華配方 procKind 測試已由別人擴充成也掃 `src/sim/batches/`，本批通過。
- 另外用 scratchpad 腳本把每個精華裝在 Q（冰霜扇／墨矢／迅掠／迴刃，必要時加燼脈砂轉火）與空槽，跑戰鬥房（敵人加血、定期受擊、中途換裝重建）：49 個都沒有丟錯，hp／護甲／急速沒有 NaN。
  - 觀察到發出事件並打到敵人的：霜震核、寒漠鱗、綻芽接、緋綻核、雙獠牙、熱疫種、柔葦結、燼步雷、洞明眼、鐵償片、黑曜引、終焉刻、乘隙羽、超載芯、痛漣石、守壁符、反霜鱗、召雷鈴、夜幕紗、贈禮花、紛爭果、虔信燈、燼尾羽、解縛翼、疑懼瞳（自動施放）、純白羽、熾日瞳、盾心（1 血＋護盾、受擊後 4 秒補滿）、封秘金、不滅焰、冰淵核、末星光、魂燈（致命→1 血、無敵、回復＋溢出護盾）。
  - 沒有實際觀察到的路徑：寬憫脈／影蝕片的治療特效事件（有節流，治療本身有發生）、御暴冠滿層事件、獵首牙的力量寶珠（測試房沒有首領／獵人）、金心砂扣 run 金幣（測試時 run 金幣為 0）。
  - 因為上面第 1 點（emit 的 kind 被蓋掉），**目前畫面上看不到任何精華特效配方**；配方本身通過 pixelfx 存在檢查，但還沒在畫面上確認過。
- **紛爭果**：變形後的記憶用自己的 uid（`原uid:chaos:記憶id`），rebuildHero 沿用 state 時不會和原記憶混在一起；換回原記憶前補做 init（原記憶建英雄時不在槽上）。

> 2026-11-30：必做精粹核對（F 組）改了本批次多項行為，逐項結果見 docs/batches/required_audit_f.md（以那份為準）。
