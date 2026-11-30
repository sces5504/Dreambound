# 特效時機／持續／位置稽核（2026-11-30，只報告、沒改程式）

> **處理結果（2026-11-30，依使用者逐項決定）**：下面的原始報告保留不動，處理狀態寫在這一節。
> 標記：**已修**／**照使用者不改**／**刪除中**（該記憶／精華要從遊戲移除，由主線程處理）／**請手動確認**（改了，但沒用眼睛逐方向看過）。
> `npm test`：除了另一個工作階段正在改的流程（run.js／session.js／回放基準）造成的 8 個重播／流程失敗之外全過；把本次的模擬改動還原後同樣 8 個失敗，所以不是本次造成，回放基準沒有重生。
>
> **A 組**
> | 項目 | 狀態 | 做了什麼 |
> |---|---|---|
> | A1 劫火隕星、A2 黯雷、A5 蝕心、熾日瞳、霜闊劍、萬年封凍 | 刪除中 | 不動 |
> | A7 凝域脈 | 刪除中 | 不動 |
> | A3 崩星幕 | 已修 | 同樣總傷害分成 3 顆星（間隔 meteorGap 0.25 秒、每顆 ap/3，只有第一顆有觸發係數＝假設）；每顆提前 0.5 秒發 `fall` 播隕石，撞擊幀＝傷害 |
> | A4 勵嘯 | 已修 | 拿掉按鍵時的雷鳴與 status/rage；改成跟著英雄、整整 4 秒的 holy/sunburst 增益光 |
> | A10 火芯裝填 | 已修 | 強化彈命中加小火花（hit-spark＋很小的 small-explosion） |
> | A11 回澤輪 | 已修 | 拿掉錯時的回血花（proc 配方空） |
> | A11 殘星守望、A6 餘燼庇護、A8 凜決、A9 迴響鉚、遁土、碎骨撼擊 | 照使用者不改 | |
> | A12 鱗雷祝 | 已修 | lightning-strike `skip 0.7`：第一道雷落在傷害那一刻（原本晚 0.47 秒） |
> | A12 暴雪降臨 | 已修 | 規格查證：判定是圓（DewCollider shape 0、radius 4；selected_content_parameters_10.json instance.0007 shapeCode 0），模擬本來就是圓、不用改玩法；改畫面：整段的圓形冰渦地面＋每波 6 根冰錐（中心＋外圈）在傷害前 0.27 秒開始落下 |
> | A12 群靈滌淨、洞明眼、召雷鈴 | 已修 | 傷害改到特效落地那一刻（模擬 schedule；impactDelay 0.39／0.3、strikeDelay 0.475，假設）；群靈滌淨自己的淨化／回血／不可阻擋維持按鍵當下 |
> | A12 封爐律 | 已修 | 同樣總傷害分 2 下（第二下 secondDelay 0.36 秒後＝聖擊落地），只有第一下觸發攻擊效果與觸發 |
> | A12 天罰落槌 | 已修 | 聖擊從 0.5 秒的標記開始落下（speed 1.08），落地＝規格的傷害時間 |
> | A12 落頁 | 已修 | 改成丟向目標的飛盤（projectiles/energy-disc），抵達時羽毛爆散；傷害本來就在抵達時 |
> | A12 鈍感外殼 | 已修 | 從英雄丟出一顆只有外觀的彈到炸彈點，飛行時間＝引爆延遲；爆炸用 small-explosion |
>
> **B 組**
> | 項目 | 狀態 | 做了什麼 |
> |---|---|---|
> | B1 燧紋守者・奔燧 | 已修 | 引導時 `boss.charge`；衝撞 6 秒 `enemy.rush`＝跟著首領、標出身前判定區的灼燒地面；每次重新瞄準 `enemy.dash` |
> | B2 無晝引路者・凝視 | 已修 | 光束 `boss.beam` 帶 seconds，亮完整段（範圍被取消就一起收）；持續範圍改 `lasting`（不填滿、不閃白、到期不爆） |
> | B3 裂冠地龍・咆哮 | 已修 | 3 秒全房持續危險範圍（綠色安全影畫在上面）＋每一下 `enemy.roarPulse` 震波 |
> | B4 凜冬獵王・冰箭柱殘留 | 已修 | 預警圈換成 `ink.zone` style frost：冰地面＋外框，到期不爆 |
> | B5／B6 晝蝕雙相者 | 已修 | `ink.zone` 帶 style light／fire：依半徑縮放的地面＋外框，配色光／火 |
> | B7 暮星織者・吞星渦 | 已修 | 黑洞整整 7 秒（`ink.zone.hole`）；範圍命中改先查傷害標籤，最後爆發用 `nyxHoleBurst`，落星不再播黑洞；7 秒範圍改 lasting |
> | B8 聚光浮標 | 已修 | 光束 0.8 秒內從 1 長到 9.5 格（`enemy.beamGrow`，取代只有外觀的小飛盤） |
> | B9 燼角伏獸・連咬 | 已修 | 每一口 `beast.bite`（大口用暴擊火花）；抓住的爪擊改 `face`（不再固定往右） |
> | B10 墨簷哨箭雨、返矛印 | 已修 | 同 B5（墨色地面＋外框，箭雨保留落點） |
> | B11 蝕霧行、B12 暮雨 | 已修 | 配方 `perSpot`：`once` 去重的鍵含位置 |
> | B13 蝕心 | 刪除中 | 不動 |
> | B14 化焰球 | 已修 | 外觀 `hold: "action"`：跟著火球型態被延長或提早結束 |
> | B15 反芒環 | 已修 | 精華觸發傳 seconds／r；跟著英雄、3 秒、大小＝判定半徑的光環（ground-zone） |
> | B16 緋痕 | 已修 | 流血用目標自己的精靈、跟著目標、持續整段流血 |
> | B17 長增益只有短暫光 | 照使用者不改（低信心） | |
>
> **C 組**
> | 項目 | 狀態 | 做了什麼 |
> |---|---|---|
> | C0 thrust、spell-charge、charge-up、sword-slash | 已修 | `fx_player.handShift`：手的偏移轉到最後角度後扣掉（FX_PIPELINE.md「手上偏移的補正」）；thrust、敵人／首領蓄力、sword-slash（四方向＋鏡像）在瀏覽器看過 |
> | C0 arcane-beam（曙線、裂界巨震） | 已修 | 換 custom/energy-beam，`sustain` 每次判定延長、長度＝實際距離／判定長度 |
> | C0 arcane-missiles、life-steal | 已修 | 換成不帶方向的特效；痛連改兩點連線（bolt-link，長度＝這一跳） |
> | C0 shield-block | 已修，請手動確認 | 改 `face`：不旋轉、只左右鏡像；朝上／朝下時盾在身體左右側 |
> | C0 double-slash、claw-swipe、dagger-flurry | 已修，請手動確認 | 只補高度（往前的打擊距離是配方調的）；爪擊兩方向、交叉斬上下、連刺朝下看過（交叉斬因 angleOffset 0.4 會偏到判定矩形邊緣） |
> | C0 hammer-smash | 已修，請手動確認 | 地面＋重力的側視特效轉不了 → 榆槌、凜槌改 `face`（只左右鏡像，錨點 mid） |
> | C0 whip-crack | 已修 | 同 thrust 的補正；左、下兩方向看過 |
> | C1 槍口火花 | 已修，請手動確認 | `shot.*` 加 dy -6（子彈本體高度） |
> | C2 燼口砲、凝霜扇、霜擋 | 已修，請手動確認 | 從槍口／杖頭噴出（ahead＋dy -6）並跟著英雄 |
> | C3 曙線 | 已修 | 光束從英雄射到目標、跟著目標轉、長度＝距離；看過一個方向 |
> | C4 疾掠 | 已修，請手動確認 | 斬光跟著英雄衝，停在實際停下的位置 |

使用者回報三種錯誤，這份文件找出同一類的其他地方，給使用者逐項手動確認。
- **A**：特效在錯的時機播。
- **B**：攻擊持續一段時間，但畫面只有一次性特效，或什麼都沒有。
- **C**：特效的位置不對。

**怎麼查的**
- 讀程式：先讀配方（`src/content/fx_recipes.js`、`skill_fx_recipes.js`、`batches/*.js` 的 fx 區塊），再讀模擬裡發事件或造成傷害的那幾行。
- 兩個無頭探針，放在暫存資料夾，沒有進專案：
  - `probe_skill.mjs`：每個記憶裝上後按一次、普攻 7 秒，記下每個 tick 的 `skill.fx` 與命中。
  - `probe_enemy.mjs`：用圖鑑預覽世界跑每隻敵人的 7 種情境，統計每招的命中裡有幾次前 6 tick 沒有任何特效事件（下面稱「裸命中」）。

**信心標記**
- **確認**：配方那行和模擬那行都打開讀過；文中引用的 `檔案:行` 也都用腳本比對過，那一行確實有該 id 或關鍵字。
- **可能**：讀過程式，但要用眼睛看才能確定。
- **不確定**。

**行號**：以 2026-11-30 13:45 之後的檔案為準。主線程同時在改檔，改動後行號可能位移。

---

## 0. 使用者回報的三個例子：根因與現況

| 例子 | 根因 | 現況 |
|---|---|---|
| 霜噬印記 `skill.frostbite` | 見下方 | **已修正（主線程）** |
| 凜冬獵王 `enemy.winterking`・旋風 `whirlwind` | 見下方 | **已修正（主線程）**，還沒在瀏覽器看過 |
| 定星射 `skill.fix_star` | 見下方 | **已修正（主線程）** |

**霜噬印記 `skill.frostbite`**
- 根因：
  - 按鍵時，`use()` 在英雄身上發 `buff`（`src/sim/batches/memories_common_rare_a_rare.js` 約 331 行）。
  - 強化普攻的追加傷害寫在 `hero.hooks.onAttackEffect` 裡，命中時才發 `stack`（約 320 行）。
  - 但配方的 `buff` 放的就是收尾特效 `ice/ice-spikes`，所以一按鍵就爆冰。
- 修正：現在 `memories_common_rare_a.js:190` 是 `buff: []`，`stack` 在目標身上播 snowflake-burst＋hit-spark。

**凜冬獵王・旋風**
- 根因：
  - 4 秒的旋轉階段在 `onTick` 裡直接呼叫 `dealDamage`，只發了 `boss.ultimate`（那只是文字橫幅）。
  - 起手時的跟隨圓圈是 `visualOnly`，起手結束就消失。
  - 配方 `ENEMY_FX[...].whirlwind` 只能經 `area_hit_fx` 的 `action.name` 查到，所以只在預警到期時播一次（變暗、只有第一個特效），之後 4 秒什麼都沒有。
- 修正：
  - 現在發 `enemy.whirl`（4 秒、跟著首領，`zone_snowmountain_boss.js:372`），每次判定再發 `enemy.whirlTick`（`:380`）。
  - 配方在 `fx_recipes.js:150-151`，處理在 `event_fx.js:255-256`。
- 下面 B 組的幾項可以直接沿用這兩個事件。

**定星射**
- 根因有四個：
  1. 放出時，`arcane/arcane-beam` 錨在英雄腳底並且旋轉。這個 pixelfx 是側視人物「手上」的特效，手在原點 (15, −24) px，旋轉後會繞著腳底偏 24 px（見 C0）。
  2. 光束長度固定 168 px，跟這次的射程無關。
  3. 投射物沒有 `proj` 配方，所以用通用光彈。
  4. `skillProjectile` 不發 `shot`，所以沒有槍口閃光。
- 修正：現在改成 `plasma-shot` 槍口蓄力，加上從槍口（`ahead 0.8`、`dy −6/−8`）射出的 `custom/energy-beam`（`fit: length`），見 `skill_fx_recipes.js:52-55`。

---

## A. 特效在錯的時機播（共 17 項）

| # | 名稱 | 配方 | 模擬 | 現在看到的 vs 說明的意思 | 信心 |
|---|---|---|---|---|---|
| A1 | 劫火隕星 `skill.doomsday_meteor`（終極） | `batches/memories_epic_legendary.js:222`：`zone: [], release: [], strike: [fire/meteor{speed 1.2}, big-explosion]` | `sim/batches/memories_epic_legendary_a.js:275` 發 `zone`（5 秒等待）；`:279` 結算傷害 | 5 秒等待期間 7 格目標區什麼都沒畫；隕石在傷害那一刻才開始落下，約晚 0.52 秒才著地（撞擊點 0.62 s ÷ speed 1.2）。 | 確認 |
| A2 | 黯雷 `skill.dark_grenade` | `memories_common_rare_a.js:188`：`release: [explosions/grenade{1.5}], hit: []` | `memories_common_rare_a_rare.js:256`：在 grenadeExplode 裡發 `release`，碎片同一 tick 已經造成傷害 | grenade 特效自己還要拋、彈、引信，約 1.08 秒後才爆，比實際傷害晚很多。 | 確認 |
| A3 | 崩星幕 `skill.star_cataclysm`（終極） | `batches/heroes_more_b.js:376`：`mark: [fire/meteor]`、`strike: [arcane/star-fall, dirt-explosion]` | `heroes_more_b_yubar.js:217` 發 `mark`；`:221` 在 `p.delay`（1 秒）後才打 | 隕石比傷害早約 0.5 秒落地；傷害那一刻又開始第二次下落（star-fall），落地更晚。 | 確認 |
| A4 | 勵嘯 `skill.inspire` | `memories_common_rare_a.js:195`：`buff: [status/rage（循環，沒有 hold）, thunderclap]` | `memories_common_rare_a_rare.js:476` 發 `buff`；每次攻擊追加傷害在 onAttackEffect（`:466`），沒有發任何特效 | 一按鍵就雷鳴爆發；怒氣光只亮 0.6 秒（buff 有 4 秒）。說明寫「每次攻擊追加 {dmg.bonus}」，但追加傷害完全看不到（探針：9 次裸命中，都和普攻同一 tick）。 | 確認 |
| A5 | 蝕心 `skill.mental_corruption` | `memories_rare_b.js:189`：有 `hit: [shadow/curse]`，沒有 `proj` | 投射物命中後，`memories_rare_b_legendary.js:290` 只發一次 mark；`:304` 每 0.5 秒 `skillDamage(p.dmg.rot)`，不發特效 | 沒有 `proj`，所以 `hit` 配方被播放器忽略、彈體是通用光彈；「直到死亡」的持續傷害只有一個停在原地 1.2 秒的 hex-sigil（另見 B 組）。 | 確認 |
| A6 | 餘燼庇護 `skill.mercy_hammer` | `heroes_more_b.js:371`：`stack: [nature/healing-bloom @hero]` | `heroes_more_b_vesper.js:359` 每疊一層就發 `stack`；真正回血只在疊滿時（`:360`） | 幾乎每次攻擊都開一朵大的回血花（6 秒 15 次），真正回血時看起來一樣。 | 確認 |
| A7 | 凝域脈 `skill.ice_cold_presence`＋霜沿行 `skill.ice_dash` | `heroes_more_b.js:382`（`buff: ice/freeze`）、`:383`（ice_dash 的 frost-nova） | `heroes_more_b_extra.js:124`：冰衝刺爆發用擁有者技能（凝域脈）呼叫 `strike()`；`:165` 衝刺可用時發 `buff` | ① 爆發事件帶的是凝域脈的 id，那裡沒有 strike 配方，改播通用雪花；霜沿行自己的配方永遠不會播。② 每次衝刺轉好就在英雄身上播 `ice/freeze`（把角色「凍成冰塊」），看起來像英雄被冰凍。 | 確認 |
| A8 | 凜決 `skill.resolve`（終極） | `skill_fx_recipes.js:30`：`buff: thunderclap{fit reach}` | `sim/skills/resolve.js:73` 按鍵發 `buff`；4 格開場傷害在 0.6 秒後（`:77`，探針 strike@39） | 大爆發早 0.6 秒；真正命中時沒有 strike 配方，改播通用 `strike.big`（holy/smite），是另一個特效。 | 可能（配方註解說 thunderclap 就是開場爆發） |
| A9 | 迴響鉚 `essence.echo_rivet` | `skill_fx_recipes.js:85`：`proc: water/ripples @hero` | `sim/essences.js:97` 施放時發 proc；1.2 秒後的分裂傷害在 `:105`（`dealDamage`），沒有特效 | 說明寫「施放此技能 {p.delay} 秒後追加傷害」，可是延遲後的那一下看不到。 | 確認 |
| A10 | 火芯裝填 `skill.fire_load` | `skill_fx_recipes.js:48`：`buff: fire-ring @hero`、`strike: hit-spark` | `sim/skills/hero_flinttrail.js:159` 按鍵發 `buff`；4 發強化火彈在 `:146` | 火環在按鍵時出現；真正的強化彈命中只有一般火花。 | 可能（偏輕微） |
| A11 | 小精華（3 項，見下） | | | | 可能 |

**A11 的三個小精華**
- 回澤輪 `essence.wellturn_ring`：施放時在英雄身上播回血花（模擬 `sim/batches/essences_common_rare_b.js:135`，配方 `batches/essences_common_rare.js:123`），吸血要到後面命中才發生。
- 殘星守望 `essence.last_starlight`：black-hole `life 5` 從發事件那一刻就開始（`essences_epic_legendary.js:999`）；漩渦實際在 0.75～5.75 秒，所以畫面早到、也早結束。
- 熾日瞳 `essence.blaze_sun_eye`：1.5 秒內 10 次傷害，只播一顆隕石（約在 `:825` 發事件後 0.31 秒落地）。

**A12 組：自帶前搖的特效在「傷害那一刻」才開始播，所以撞擊畫面比傷害晚**

晚多少＝特效內的撞擊時間 ÷ speed。`fx_bridge.js:60` 已經支援 `skip`，可以跳過前搖；通用 `strike.big` 的 smite 已經用 `skip 0.45`。全部確認。

| 名稱 | 特效 | 晚多少 | 配方 |
|---|---|---|---|
| 萬年封凍 `skill.permafrost` | icicle-fall（speed 1） | 約 0.94 s | `memories_epic_legendary.js:230` |
| 鱗雷祝 `skill.lizardly_blessing` | lightning-strike | 約 0.47 s | `memories_epic_legendary.js:227` |
| 霜闊劍 `skill.great_frost_sword` | icicle-fall | 約 0.47 s | `memories_common_rare_a.js:192` |
| 暴雪降臨 `skill.blizzard` | icicle-fall | 每波約 0.43 s | `memories_rare_b.js:184` |
| 群靈滌淨 `skill.mass_cleanse` | holy/smite | 約 0.39 s | `memories_epic_legendary.js:228` |
| 封爐律 `skill.vow_leap` | holy/smite | 約 0.36 s | `heroes_more_b.js:367` |
| 天罰落槌 `skill.smite` | holy/smite | 約 0.34 s | `memories_rare_b.js:179`；模擬 `memories_rare_b_rare.js:281-284`（已經有 0.5 s 的 mark 可以拿來當起點） |
| 落頁 `skill.falling_pages` | holy/smite | 約 0.30 s | `heroes_more.js:277` |
| 遁土 `skill.burrow`、碎骨撼擊 `skill.bone_crusher` | earth-spike | 約 0.2 s（輕微） | |
| 鈍感外殼 `essence.ember_step_mine` | grenade | 約 0.9 s | `batches/essences_epic_legendary.js:168`；模擬 `sim/batches/essences_epic_legendary.js:228` |
| 召雷鈴 `essence.thunder_call_bell` | | 約 0.47 s | 配方 `:179`；模擬 `:524` |
| 洞明眼 `essence.clear_insight_eye` | | 約 0.3 s | 配方 `:169`；模擬 `:269` |

**查過、沒問題**
- 約 60 個記憶讀過處理器，另約 60 個只看探針加配方，沒有發現 A 類問題。
- 74 個 `essence.proc` 發送點全部對過，每個 procKind 都有事件。
- 探針裡「沒發出的配方鍵」都是條件觸發（要閃避、擊殺、格擋或等 10 秒）；沒有死掉的鍵。

---

## B. 長時間攻擊沒有持續的畫面（敵人 10 項＋英雄 7 項）

### 敵人／首領

| # | 名稱・招式 | 模擬 | 配方 | 時長與範圍 | 現在看到的 → 應該看到的 | 信心 |
|---|---|---|---|---|---|---|
| B1 | 燧紋守者 `enemy.flintseal`（首領，困難池）・奔燧 `flintRush` | `sim/enemies/ink_bosses_hard.js:119-145`，傷害 `:139` `dealDamage(... skill: "flintRush")` | 沒有 | 引導 1 秒，再衝 6 秒（每 0.45 秒重新瞄準）；前方 6×6 方框每 0.1 秒造成 0.25×AD | 什麼都沒有：沒有預警、沒有 `enemy.dash`、衝刺期間沒有任何事件（探針：132 次命中有 111 次是裸命中）。階段名 channel／rush 也對不到繪製器的姿勢，首領看起來只是在走路。→ 應該有引導光，以及跟著首領 6 秒、標出前方方框的衝刺特效 | 確認 |
| B2 | 無晝引路者 `enemy.erebos`・凝視 `gaze` | `zone_special_erebos_moves_b.js:57` warnArea；`:58` `boss.beam`；`:71` 每次傷害 `erebosGazeTick` | `fx_recipes.js:146` `boss.beam`＝`custom/energy-beam`，`life 0.7` | 3 條以上 60×3 的光線；預警 4 秒後先打 2×AP，接著每 0.35 秒 0.35×AP，持續 22 秒 | 光束只出現 0.7 秒，之後只剩一條慢慢填滿 22 秒、最後還閃白的預警（像是要爆炸），到期再播一次變暗的命中。→ 光束應該亮完整段（energy-beam 本來就循環，用 `hold: "seconds"` 就行） | 確認 |
| B3 | 裂冠地龍 `enemy.despair_azurak`（首領，困難池）・咆哮 `roarAtk` | `zone_despair_boss_hard.js:197-214`；`:203` 發 `boss.land`／`enemy.land`；`:208` `dealDamage(azurakRoar)` | 沒有（`EVENT_FX["boss.roar"]` 存在但沒用到） | 12 次 × 0.25 s＝3 秒；r50（整個房間）；不在柱子的綠色安全影子裡，每次 0.75×AP | 紅色全房預警剛好在咆哮開始時消失，之後每一下只有腳下一團塵土，只剩綠色安全區留在畫面上。→ 每一下要有震波，3 秒內全房有危險色 | 確認 |
| B4 | 凜冬獵王 `enemy.winterking`・冰箭柱 `summonArrow` 的殘留區 | `zone_snowmountain_boss.js:425`（`visualOnly`、delay 8 s、r4.5）；傷害在 `tickPillars`（約 227 行，`skollArrowZone`） | 沒有 | 5 個區域，r4.5，持續 8 秒，每 0.5 秒 0.7×AP | 一個慢慢填滿 8 秒、最後閃白的預警，看起來像會延遲爆炸；到期時播一次變暗的雪花命中，但其實什麼都沒發生。→ 應該是持續的冰地面加外框，到期不要爆 | 確認 |
| B5 | 晝蝕雙相者 `enemy.polaris`・蝕相天擊 `monsterSmite` 的殘留 | `zone_special_polaris_monster.js:310` 發 `ink.zone`；`:316` `hitNow(polarisSmiteTick)` | `fx_recipes.js:156` `ink.zone`＝`nature/poison-cloud`，`hold: "seconds"`，沒有 `fit` | 每次天擊（一條線 6 次、好幾條線）留下 r≈2 的區域 8.15 秒，每 0.3 秒 0.25×AP | 墨紫色的側視毒霧，沒有外框；大小固定（半寬約 96 px，約 13×2 格），是 r2 的 3 倍寬，顏色也不對（應該是光／火）。→ 要依 r 縮放的地面特效加外框 | 確認 |
| B6 | 晝蝕雙相者 `enemy.polaris`・煉淨聖域 `holyPurgatory` 的燃燒地面 | `zone_special_polaris_holy.js:341` 發 `ink.zone`；`:346` `hitNow(polarisFloor)` | 同 B5 | 1～6 塊地面，r4，持續 4 秒，每 0.2 秒一次 | 同 B5 | 確認 |
| B7 | 暮星織者 `enemy.duskweaver`（二階段）・吞星渦 `blackhole` | `zone_sky_boss.js:335` 發 `ink.zone`（7 秒）；`:338` 爆發；`:366` `dealDamage(nyxHole)` | `fx_recipes.js:338` `ENEMY_FX[duskweaver].blackhole`＝`shadow/black-hole`，`life 1` | 7 秒，r3.5 內每 0.1 秒傷害並拉人，最後 r4 爆發 55% 最大生命 | 黑洞特效只在範圍命中時播 1 秒，平常只看到通用墨霧。另外 `area_hit_fx.js:33-34` 用 `action.name` 查配方，整招期間名稱都是 "blackhole"，所以 90 顆落星（`:340`）和最後爆發也各播一次黑洞。→ 黑洞要持續 7 秒；配方鍵改名（例如 `holeBurst`），落星才會用自己的特效 | 確認（預覽沒觸發，只讀程式） |
| B8 | 聚光浮標 `enemy.erebos_beambuoy`（無晝引路者「折磨者」召出）・光束 | `zone_special_erebos_moves_b.js:171` `spawnProjectile`（style "blade"）；`:181` `hurt(erebosBeam)` | `fx_recipes.js:217` `PROJECTILE_FX.blade`＝`energy-disc` | 3 條光束（夾角 15°），0.8 秒內從 1 長到 9.5；浮標存在 20 秒、每 4 秒射一次 | 預警後只看到一顆小飛盤，光束本身沒畫（探針：4/4 裸命中）。繪製器（`zone_special_erebos.js:175`）只畫浮標本體。→ energy-beam 依長度縮放、持續 0.8 秒 | 確認 |
| B9 | 燼角伏獸 `enemy.emberhorn`（菁英）・撲咬 `pounce` 抓住後連咬 | `sim/enemies/ink_enemies.js:362-363`：`beast.grab` 只發一次，之後排程三口咬（`beastBite`） | `fx_recipes.js:160` `beast.grab`＝一次 claw-swipe | 抓住 1.2 秒，在 0.10／0.38／1.0 秒各咬一口 | 只有抓住那一下有爪痕，第 2、3 口只有英雄受擊的火花。→ 每口都要有特效，或抓取特效持續 1.2 秒 | 確認 |
| B10 | 墨簷哨 `enemy.inkeave`・落點箭雨；折鋒游衛 `enemy.foldedge`・返矛印殘留 | 都走 `persistentZone`（`ink_enemies.js:66` 發 `ink.zone`，`:72` 傷害）；箭雨在 `:283`（r3、2.5 秒）；矛區在 `ink_bosses_hard.js:243`（r3.5） | `fx_recipes.js:156` | | 預警結束後沒有外框，固定大小約 13 格的霧也誇大了範圍（箭雨的落箭還算有一點提示）。→ 加外框，或依區域大小縮放 | 確認（影響較小） |

**敵人：查過、不算**
- 短的單次衝撞：棘足、懸刃侍、灰絨掠翼、霜徑獵手、裂隙穿行獸、躍棘甲蟲、裂囊奔鼠、暮星織者的星衝。
- 已經有持續畫面：
  - 刻輪光掃（`boss.sweep` 跟著首領）、曙核守望者的光束、赤燼泰坦的 infernusRoar、地龍翻滾。
  - lava.ground／lava.breath、霧尾吐流、無晝的黑白洞、暮顎的連鎖曜爆。
- 逐光巨軀／藤縛雲軀的「逐光光束」只有 0.8 秒、一次命中，不算 B 類；只有顏色不對（用了英雄的薄荷色 `windTrail`，`fx_recipes.js:95`）。

### 英雄（記憶／精華）

| # | 名稱 | 配方 | 模擬 | 問題 | 信心 |
|---|---|---|---|---|---|
| B11 | 蝕霧行 `skill.corrosive_trail` | `memories_common_rare_a.js:174`：`zone: [toxic-puddle{once: 4}]` | `memories_common_rare_a_common.js:92` 每走 1.8 格發一次 `zone`；毒傷在 `:113` | `fx_player.js:166` 用「技能 id:階段:序號」判斷 `once` 是否已在播，沒看位置，所以第一灘毒霧會擋掉後面 4 秒內（＝整條路）的每一灘。結果只看到起點一團霧，說明卻寫「在走過的路上留下毒氣」。 | 確認（讀程式；探針英雄沒移動） |
| B12 | 暮雨 `skill.dusk_rain` | `heroes_more.js:280`：`zone: hex-sigil{once: 0.2}` | `heroes_more_bismuth.js:277` 每 0.1 秒在不同位置落下 | 同 B11 的原因：一半的落點印記被略過。 | 確認 |
| B13 | 蝕心 `skill.mental_corruption` | `memories_rare_b.js:189` | `memories_rare_b_legendary.js:304` 每 0.5 秒傷害直到目標死亡 | 只有一次 1.2 秒、停在原地的 hex-sigil，不跟著目標，也不會持續。 | 確認 |
| B14 | 化焰球 `skill.pyrana_fireball` | `memories_rare_b.js:191`：burning＋fireball `hold: "stance"` | `memories_rare_b_legendary.js:373` 發 `seconds: p.baseDuration`（3 秒）；每次命中延長（`:393` `st.until +=`，最多再加 2.5～3 秒） | 持續時間在按鍵時就定了，延長後火球外觀先消失，英雄還在火球型態造成傷害。 | 確認 |
| B15 | 反芒環 `essence.thorn_halo` | `skill_fx_recipes.js:89`：一次性、不跟隨的 `nature/thorns @hero`（約 1.7 秒） | `sim/essences.js:255`：3 秒、跟著英雄、每 0.5 秒一跳的光環 | 光環沒有持續畫面，也不跟著英雄。另外 `skill_fx.js` 的 essenceProc 只傳 x/y/dir、丟掉了 `ev.seconds`，所以任何精華配方都沒辦法用 `hold`／`once: "seconds"`。 | 確認 |
| B16 | 緋痕 `skill.crimson_mark` | `skill_fx_recipes.js:38`：`status/bleeding` 循環、沒有 hold（0.6 秒） | 流血 8 × 0.15 s＝1.2 秒（`common_skills.js:218`） | 流血畫面比流血短；`status` 事件裡的 bleed 在 `event_fx.js:151` 被忽略（只處理 burn／stun）。 | 確認（輕微） |
| B17 | 長時間增益只有短暫光效（參考，不是持續傷害） | | | 多重射擊 6 秒／光 1.2 秒；鱗雷祝 6 秒／約 1 秒；暗界鋒芒 7 秒／0.8 秒；冰拳架式 7 秒／1.65 秒；sun_rite 6 秒／無；崩星幕護盾 12 秒／1.2 秒。 | 低 |

**英雄：查過、沒問題**
- 彼方領域 `her_world`：黑洞用 `hold: stance`，蓋住了接觸傷害。
- 炎柱升騰 `pillar_of_flame`：fire-ring `life 2.4` 蓋住 2.2 秒燃燒（勉強）。
- 迴刃 `whirl_blade`：每段都發 `spin.tick`。
- 裂界巨震 `world_cracker`：每次判定都有 strike（但位置有 C0 的問題）。

---

## C. 特效位置不對

### C0（系統性根因）：側視人物「手上」的 pixelfx 被旋轉或放在俯視角

**原理**
- pixelfx 的特效是為側視角色畫的：發射點在原點右邊 HX、上面 HY 像素（手或腰的高度）。
- 播放器把原點放在英雄或敵人的腳底，再用 `turn` 依方向旋轉。painter 的換算是 `toX = tx + x·cos − y·sin`、`toY = ty + x·sin + y·cos`（`src/vendor/pixelfx/core/painter.js:37-38`），所以 (HX, HY) 會跟著方向一起轉。
- 以 HY = −20 為例，發射點相對錨點的位置：

| 朝向 | 發射點位置 |
|---|---|
| 朝右 | 上方 20 px（看起來剛好像手的高度） |
| 朝左 | 腳底下方 20 px |
| 朝下 | 右邊 20 px |
| 朝上 | 左邊 20 px |

- 鏡像（`ev.mirror`／第二段，角度 + π）時，偏移換到另一側。
- `FX_ADJUST`（`fx_player.js:25`）只修正刀光的角度，沒有處理這個位移。
- 對照：英雄手的位置是 (x + 3 px, y − 11 px)（`draw_world.js:225`）；槍口約在前方 1.06 格、上方 11 px。

**直線類：整條會偏到判定區外面，最明顯**

| 特效 | 局部發射點 | 用到的配方（檔案:行） | 偏多少 |
|---|---|---|---|
| `arcane/arcane-beam` | (15, −24)，長度固定 168 px | 曙線 `skill.beam_of_light` `memories_common_rare_a.js:173`（`fit: "length"` 對這個特效無效）；裂界巨震 `skill.world_cracker` `memories_rare_b.js:201` | 光束從腳底偏 24 px 起，朝左時在腳下、朝上下時偏到側邊；長度固定 10.5 格，跟射程無關。曙線的 `life 1.7` 也不跟著英雄或目標。**確認** |
| `melee/thrust` | (9, −20) 到 (9+reach, −20) | 躍刺 `skill.lunge`(`skill_fx_recipes.js:28`)、斷風進 `skill.fleche`(29)、黯樁 `skill.dusk_stake`(35)、冰拳架式 `skill.ice_fist` strike.rect(62)、交鋒 `skill.cross_edge` strike.rect(69)；舊事件 `thrust`(`fx_recipes.js:80`)、幻影突刺 `phantom`(94)、常見技能 `skill.strike.rect`(109)、通用 `AREA_FX.rect`(244)、`styles.ink.rect`(265)、`SKILL_FALLBACK_FX strike.rect`(389)；敵人：鉤矛 `enemy.hookspear`(305)、凜冬獵王 rect(331)、折光奔影 `enemy.prismrunner`(333)、躍棘甲蟲 `enemy.despair_dreadbug`(341)、暮顎吞誓者 `enemy.maw_devourer`(348)、空殼巡獵者 `enemy.obliviax_hunter`(349) | 刺擊光束偏離判定矩形中線 20 px（1.25 格）；矩形寬度通常只有 1～2 格，所以光束常常落在判定區外。**確認（數學）** |
| `melee/whip-crack` | (11, −21) | 風痕 `skill.wind_scar`(`skill_fx_recipes.js:65`)、舊事件 `windTrail`(`fx_recipes.js:95`，也被逐光巨軀／藤縛雲軀的光束用到)、鉤矛(305) | 同上，偏 21 px。**確認（數學）** |
| `impacts/shield-block` | 半圓頂：前緣 x 3～31、由地面往上立 44 px | 迎刃 `skill.riposte`(`skill_fx_recipes.js:31`)、`cast.riposte`(`fx_recipes.js:84`)、格擋 `block`(91)、北境鐵誓 `enemy.northoath`(330)、砧心誓 `skill.steadfast_anvil`(`heroes_more_b.js:370`)、截刃步 `skill.parry_guard`(381) | 朝右時是一面立起 44 px 的牆；朝下時整片橫躺到右側 44 px；朝左時掛在腳下 44 px。**確認（數學）** |

**沒有旋轉、但永遠偏右上**

| 特效 | 局部發射點 | 用到的配方 | 偏多少 |
|---|---|---|---|
| `arcane/spell-charge` | (15, −22) | 敵人蓄力 `enemy.charge`(`fx_recipes.js:133`，dy −6)、首領蓄力 `boss.charge`(142，dy −20)、幻膚重壓蓄力 `MIRAGE_FX.charge`(359)、記憶通用 `SKILL_FALLBACK_FX.charge`(409)；熾弦 `skill.pew`(`memories_common_rare_a.js:177`)、暮雨 `skill.dusk_rain`(`heroes_more.js:280`)、劫火隕星(`memories_epic_legendary.js:222`)、萬年封凍(230)、開隙鏡 `essence.aperture_mirror`(`essences_common_rare.js:113`) | 光球永遠在角色右邊 15 px、腳上 22 px（敵人 28 px、首領 42 px）。角色面向左時，光球在背後。全遊戲的敵人蓄力都受影響，**最常見**。**確認** |
| `lightning/charge-up` | (15, −21) | 裂界巨震(`memories_rare_b.js:201`)、灼輪壓 `skill.scorch_slam`(`heroes_more_b.js:366`)、聚界心 `skill.star_convergence`(388) | 同上，固定在右邊 15 px。**確認** |
| `arcane/arcane-missiles` | 從手 (15, −24) 飛到 (152, −22) | 環羽 `skill.ring_feathers` stack(`heroes_more.js:270`，跟隨英雄)、回溯刻度 `skill.rewind_memory` strike(`memories_epic_legendary.js:231`) | 沒有旋轉，所以飛彈永遠往右飛 137 px（約 8.5 格），跟瞄準方向和目標無關。**確認** |
| `shadow/life-steal` | 血球從 (104, −24) 飛回手 (1, −20) | 裂顎撕咬 `skill.chomp`(`memories_common_rare_a.js:186`)、暗界鋒芒 `skill.umbral_edge`(`memories_epic_legendary.js:236`)、血契珀 `essence.bloodbond_amber`(`essences_common_rare.js:110`)；有旋轉的：蛇紋祝禱 `skill.serpent_blessing` proj(`heroes_more.js:287`)、共傷契 `skill.shared_pain`(`heroes_more_b.js:387`) | 沒旋轉的版本，血球永遠從右邊約 6.5 格外飛來，跟被咬的目標無關。**確認** |

**刀光、爪擊、槌擊類：中心偏 21～26 px**

可能有問題，但因為弧形本身很大，要用眼睛確認。FX_PIPELINE.md 寫過普攻已在瀏覽器看過左右兩方向和鏡像。

| 特效 | 局部中心 | 用到的配方 |
|---|---|---|
| `melee/sword-slash` | 弧心 (6, −26)，另有角度偏移 0.75 | 所有普攻 `swing`／`swing.heavy`(`fx_recipes.js:43-61`)、`skill.strike.arc`(108)、`AREA_FX.arc`／`arc.wide`(240-241)、`styles.ink`／`holy`(265-266)、裂冠(302)、鉤矛(305)、裂焰行者(319)、赤燼泰坦(323)、裂牙斧客(328)、凜冬獵王(331)、晝蝕雙相者(347)、`SKILL_FALLBACK_FX strike.arc`(388)、疾掠 `skill.swift_slash`(`skill_fx_recipes.js:42`)、灼步突進 `skill.searing_charge`(`memories_epic_legendary.js:232`) |
| `melee/double-slash` | 交叉點 (34, −23) | 雙衡劍 `skill.twin_balance`(40)、交鋒(69)、鉚影重擊(`fx_recipes.js:61`)、裂袖刀影 `enemy.rentsleeve`(304)、冰棱舞者 `enemy.rimedancer`(326)、`SKILL_FALLBACK_FX` shadow(388) |
| `melee/claw-swipe` | 爪痕約 (31～47, −23～−19) | `claw()` 輔助函式(`fx_recipes.js:296`)，用在磐鉗、燼角伏獸、灰絨掠翼、裂岩伏爪、赤縫伏蛛、霜徑獵手、凜冬獵王、裂隙穿行獸、裂囊奔鼠；霜牙雙掃 `skill.frost_fang`(`skill_fx_recipes.js:39`)、裂甲 `skill.rending_claw`(`heroes_more.js:269`)、葉犬令(284)、月契躍(285)、狂亂失序 `skill.hysteria`(`memories_rare_b.js:199`)；`beast.grab`(`fx_recipes.js:160`，沒有旋轉，固定往右 39 px) |
| `melee/hammer-smash` | 弧心 (5, −25) | 榆槌 `enemy.burlmaul`(301)、冰川巨槌 `skill.glacial_hammer`(`memories_common_rare_a.js:191`)、裂牙斧客 circle(328，沒有旋轉) |
| `melee/dagger-flurry` | 大斬 (24, −26) | 回鋒鉚 `essence.return_rivet`(`skill_fx_recipes.js:88`)、暗界鋒芒 strike(`memories_epic_legendary.js:236`，沒有旋轉) |

**沒問題的對照**
- `fire/fire-breath`、`ice/frost-breath`、`fire/flamethrower`、`water/water-jet`：發射點在原點（嘴），旋轉不會偏。
- 所有 `projectiles/*`、`ice/ice-lance`、`custom/*`：中心在原點。
- `melee/spin-slash`：(0, −17)，沒有旋轉使用，只是在腰的高度。

### C 組個別項目（共 4 項）

| # | 名稱 | 配方 | 模擬 | 現在 vs 應該 | 信心 |
|---|---|---|---|---|---|
| C1 | 所有遠程普攻的槍口閃光（硝跡等，`shot.*`） | `fx_recipes.js:45-49`（沒有 dy） | `sim/skills/ranged_basic.js:67` 在 `p.muzzle` 前方發 `shot`（`:52`） | 閃光畫在腳底高度（dy 0），子彈本體在 −6 px（`fx_player.js:224`），畫出來的槍在 −11 px（`draw_world.js:225`）。槍口火花比槍低約 11 px。 | 確認 |
| C2 | 燼口砲 `skill.ember_muzzle`、凝霜扇 `skill.frost_fan`、霜擋 `skill.frost_guard` 的噴發 | `skill_fx_recipes.js:47`、`:36`、`:61`：`at: "hero", turn: true`，沒有 dy／ahead | strike 事件 | 火焰／寒風從腳底噴出，不是從槍口或杖頭（低 11 px、後面約 1 格）。`life 0.55` 不跟著英雄。 | 可能（輕微） |
| C3 | 曙線 `skill.beam_of_light` | `memories_common_rare_a.js:173` | `memories_common_rare_a_common.js:33` 發 `release` 時帶 `length` 和 `seconds` | 除了 C0 的偏移：光束 1.7 秒不跟著英雄移動，也不跟著目標轉；長度固定，沒有依 `length` 縮放。 | 確認 |
| C4 | 衝刺類的 `at: "end"`（疾掠 `skill.swift_slash`：`skill_fx_recipes.js:42`） | | `dashAction` 在衝刺開始時就用預計距離發事件（`skill_kit.js`） | 撞牆或衝刺被截短時，終點斬擊畫在原本預計的位置，不是實際停下的位置。 | 可能 |

---

## 統計與最明顯的 10 項

| 組別 | 數量 |
|---|---|
| A | 17 項（A1–A11，另 A12 組 12 個記憶／精華） |
| B | 敵人 10 項、英雄 7 項 |
| C | 1 個系統性根因（約 85 個配方項目受影響；直線類＋沒旋轉的光球／飛彈約 40 個）＋ 4 個個別項目 |

使用者回報的 3 項已由主線程修正。

**最明顯的 10 項**
1. C0 `arcane/spell-charge` 敵人／首領蓄力：全遊戲的蓄力光球都固定在右上方（`fx_recipes.js:133`、`:142`）。
2. C0 `melee/thrust`／`whip-crack`：所有突刺類（英雄與敵人）偏離判定區 1.25 格。
3. B1 燧紋守者・奔燧：6 秒衝刺，完全沒有特效。
4. B2 無晝引路者・凝視：22 秒光束只畫 0.7 秒。
5. A1 劫火隕星：5 秒沒有標示，隕石落地又晚。
6. B3 裂冠地龍・咆哮：3 秒全房 12 次傷害，只有腳下塵土。
7. C0 曙線／裂界巨震的 arcane-beam：和定星射修正前同一個問題。
8. A4 勵嘯：按鍵時爆發，每次攻擊的追加傷害看不到。
9. B11 蝕霧行：毒霧路線只畫起點一團（`once` 去重沒看位置）。
10. B7 暮星織者・吞星渦：黑洞只閃 1 秒，而且 90 顆落星都誤播黑洞。

---

**附註**
- 依使用者「只報告、先不改」的指示，這次只新建了本檔；沒有更新 `docs/PROGRESS.md` 和 CLAUDE.md 的檔案地圖（跟 CLAUDE.md「每階段記錄進度」的規則衝突，以使用者這次的指示為準）。
- 探針腳本在暫存資料夾：`probe_skill.mjs`、`probe_enemy.mjs`、`c_offsets.mjs`、`e_cover.mjs`。
