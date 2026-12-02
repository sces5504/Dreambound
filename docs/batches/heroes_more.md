# 批次 heroes_more：伊芮、綴頁、輕語（2026-11-27 夜）

> 給之後接手的人：三位規格角色已做成可選、可玩。檔案只有本批次自己的：
> - 資料／文字／驗證／特效配方：`src/content/batches/heroes_more.js`
> - 處理器：`src/sim/batches/heroes_more.js`（總表）→ `heroes_more_aurena.js`、`heroes_more_bismuth.js`、`heroes_more_nachia.js`、
>   `heroes_more_summons.js`（召喚物系統，本作設計）、`heroes_more_common.js`（共用小工具）
>
> 規格來源：game_spec_pack/portable/AURENA_*.md、BISMUTH_*.md、NACHIA_*.md（＋bismuth_*.json、nachia_*.json）、hero_loadouts.json、
> hero_attack_parameters.json、catalogs/travelers.json、assets/by_type/*（數值），名稱來自 portable 文件與 art/hero_briefs.json。

## 做了哪些（規格類別 → 本作 id／名稱）

### 伊芮 Iren — `hero.iren`（hero.0001，Hero_Aurena）
屬性：HP 220（+20%/級）、AD 28（+2）、AP 36（+2）、護甲 3（+1）、移速 5、半徑 0.4。

| 規格 | 本作 id | 名稱 | 處理器 |
|---|---|---|---|
| attack.0001 At_Atk_AurenaSwipe | skill.iren_claw | 銅翼爪（本作命名） | meleeBasic（半圓 180°、射程 3.1、冷卻 0.95、通道 0.2） |
| attack.0010 At_Atk_AurenaFeather | skill.iren_feather | 羽刃（本作命名） | rangedBasic 參數；由環羽替換普攻時使用 |
| skill.0068 St_M_FeatheryDash | skill.feather_step | 羽步 | dodgeDash |
| skill.0026 St_D_DisintegratingClaw | skill.rending_claw | 裂甲 | aurenaRendClaw |
| skill.0023 St_D_BeautifulThreat | skill.ring_feathers | 環羽 | aurenaRingFeathers |
| skill.0077 St_Q_GoldenBurst | skill.warm_rift | 暖裂 | aurenaWarmRift |
| skill.0083 St_Q_Reduction | skill.copper_glint | 銅芒 | aurenaCopperGlint |
| skill.0098 St_R_DangerousTheory | skill.pressing_pulse | 迫脈 | aurenaPressingPulse |
| skill.0095 St_R_ChainReaction | skill.echo_ring | 迴響圈（終極） | aurenaEchoRing |

### 綴頁 Leafstitch — `hero.leafstitch`（hero.0002，Hero_Bismuth）
屬性：HP 170（+20%）、AD 26（+1）、AP 41（+1）、護甲 0、移速 4.7、半徑 0.3。

| 規格 | 本作 id | 名稱 | 處理器 |
|---|---|---|---|
| attack.0002 At_Atk_BismuthRock | skill.page_stone | 稜石（本作命名） | rangedBasic（有稜瞳時由稜瞳自動施放） |
| skill.0072 St_M_Sprint | skill.page_sprint | 躍頁（本作命名） | bismuthSprint |
| skill.0031 St_D_PrismaticEyes | skill.prism_eyes | 稜瞳 | bismuthPrismEyes |
| skill.0088 St_QR_Innocence | skill.falling_pages | 落頁 | bismuthFallingPages |
| skill.0087 St_QR_InfernalTales | skill.ember_ring | 燼環 | bismuthEmberRing |
| skill.0089 St_QR_ValiantHeart | skill.open_slash | 開卷斬 | bismuthOpenSlash |
| skill.0086 St_QR_DistortedMind | skill.dusk_rain | 暮雨 | bismuthDuskRain |

四個 Q／R 同時列在 q 與 r 候選（規格：兩槽同一組、各自選）。資料的 slot 寫 "q"。

### 輕語 Mosswhisper — `hero.mosswhisper`（hero.0007，Hero_Nachia）
屬性：HP 190（+20%）、AD 33（+0）、AP 46（+2）、護甲 0、移速 5、半徑 0.46。

| 規格 | 本作 id | 名稱 | 處理器 |
|---|---|---|---|
| attack.0007 At_Atk_NachiaStaff | skill.moss_staff | 苔環杖（本作命名） | rangedBasic |
| skill.0066 St_M_DreamyWaltz | skill.leaf_waltz | 葉旋步 | nachiaLeafWaltz |
| skill.0029 St_D_HeartOfThePack | skill.pack_heart | 群心 | nachiaPackHeart |
| skill.0024 St_D_CircleOfLife | skill.life_circle | 生息環 | nachiaLifeCircle |
| skill.0085 St_Q_SylvanCall | skill.leaf_hound_call | 葉犬令 | nachiaLeafHoundCall |
| skill.0082 St_Q_MoonlightPact | skill.moon_pact_leap | 月契躍 | nachiaMoonPact |
| skill.0108 St_R_NaturesWhisper | skill.grove_command | 林息令 | nachiaGroveCommand |
| skill.0118 St_R_SerpentineBlessing | skill.serpent_blessing | 蛇紋祝禱（終極） | nachiaSerpentBlessing |

## 召喚物系統（本作設計，heroes_more_summons.js）

- 實體 `type: "summon"`、`team: "hero"`、`summonTag: "heroes_more"`、`kind: "leafHound" | "fenrir"`、`contentId` = 召喚它的技能 ID（素材綁定用）。
  欄位仿敵人（`dir`、`moving`、`action.phaseName`、`statuses`、`jumpHeight`），所以 `drawEnemy` 可以直接畫。
- 驅動：`stepWorld` 只更新英雄與敵人，所以第一次召喚時掛一個每 tick 重新排程的 `schedule()`（hitstop 期間一起停）。
- AI：有指令目標（林息令／月獸落地）就追打；否則找 9 格內最近的敵人；沒有就跟在英雄 2.2 格內；離英雄 13 格以上先回來。
- 普攻：起手（通道 ÷ 攻速）→ 前方矩形 `strike()`，傷害以英雄為來源、原點在召喚物（用英雄 AP、技能等級成長，說明卡數值一致）。
  葉犬的召喚者攻擊效果 0、月獸 0.5（規格 summonerAttackEffect；技能傷害＝Others 類型）。命中後觸發召喚物「自己的」攻擊效果（群心結契、蛇紋祝禱）。
- 召喚物可被敵人的範圍與投射物打到（有生命、護甲、護盾、狀態）；英雄的招式打不到它。房間換了就消失（每房重建 world）。
- 月契躍：裝備時自動召喚月獸；死亡後 15 秒（受技能急速）重生；卸下技能時月獸消失。
- 葉犬：最多 5 隻（超過殺最舊）、25 秒；卸下技能後已召喚的葉犬會待到時間到。

## 規格沒寫清楚、本作決定的地方（程式／資料註解有標）

- 伊芮普攻暴擊配置是半徑 1.1 的整圓：本作兩配置都用 180° 半圓（meleeBasic 只支援一種扇形）。
- 伊芮、綴頁、輕語的技能命中 `attackEffect` 多數為 0：規格的傷害實例（DamageInstance 類、GoldenBurst、Reduction、ValiantHeart）沒有呼叫攻擊效果，資料明寫的 0 照用。
  所以裂甲、環羽、群心、生息環、蛇紋祝禱主要由普攻觸發（規格行為）。
- 暖裂／銅芒的生命支付：直接扣血（`payHealth`，不經 dealDamage，避免受擊無敵），計入 damageTaken，發 `hero.pay` 事件（目前沒有畫面處理）。
- 環羽的「技能使用事件」＝施放完成（onCast）＋迴避（onDodge）。治療事件只由本批次的治療（`heroHeal`）觸發。
- 燼環：規格是固定的空心環（內 4、外 5.5），貼身敵人永遠打不到；本作讓前 3 次判定由內向外擴張（`params.grow`），之後才是規格空心環。
- 暮雨：規格是放開按鍵放出；本作沒有放開事件，改為「再按一次」或 1.5 秒自動放出（同定星射）。預測目標速度（0.1×強度）沒做（敵人沒有速度向量）。
- 落頁／暮雨：發射點、散射用平面圓盤取代 insideUnitSphere；落頁點投射物純顯示，到點才判定。
- 開卷斬：書本位置＝朝 10 格內最近敵人偏移最多 2 格（規格 targetPosClamped），斬面從這裡展開。
- 稜瞳：自動普攻在「普攻就緒＋射程+2 內有敵人」時發射，不看手動輸入；蓄力（暮雨）期間不射。別的效果暫時替換普攻後會恢復鎖定。
- 林息令：指令持續秒數（集中 5 秒、移動 3 秒）本作設計；指令投射物只是呈現。
- 蛇紋祝禱：選目標＝游標 1.5 格內的召喚物，否則自己（並分給 10 格內最近的召喚物）；體型 ×1.4 沒做。
- 召喚物生命、護甲不受區域／難度倍率影響（規格沒寫召喚物屬性繼承）。
- 葉犬落點與月獸跳躍終點：從施放者／月獸沿直線走到點選位置，被牆或障礙擋住就停在前面（`walkablePoint`；規格的導航取樣簡化，月獸不會越過地形）。

## 沒做完／待辦

1. **召喚物看不到（需要改共用檔）**：`src/render/renderer.js` 的 drawables 只畫 hero／enemy／projectile／pickup／prop。
   建議在 `else if (e.type === "enemy")` 之後加 `else if (e.type === "summon") drawables.push({ y: e.y, draw: () => drawEnemy(sctx, ectx, e, c, world) });`
   並在 `src/content/assets.js` 加兩筆綁定（下面「素材綁定」）。沒加之前召喚物仍會戰鬥，但畫面上只看到牠們的特效。
2. **召喚物被打時的畫面回饋（需要改共用檔）**：`src/render/event_fx.js` 的 `hit` 與 `src/audio/sfx.js` 的 `hit` 用 `targetTeam === "hero"` 判定「英雄受傷」
   → 召喚物被打也會紅閃＋震動＋受傷音效。建議改成 `ev.targetId === world.hero.id`（音效同理）。
3. **伊芮單人偏弱（平衡，待使用者決定）**：腳本試玩裡伊芮比其他角色容易陣亡，**不放 Q 也一樣**——規格基礎屬性低（AD 28、普攻 0.95 秒），
   治療多半是給友方（合作模式的設計），單人時只有裂甲／環羽的小量自療。數值照規格沒改。另外機器人（src/bot/autopilot.js，共用檔）
   「其他主動技能近身就放」會連按暖裂（冷卻 0.25、每次付生命），建議 behavior `aurenaWarmRift` 只在生命 > 50% 時放、`aurenaCopperGlint` 生命 > 30% 時放。
4. 星辰（star.0097–0109、0226–0238 等角色專屬星辰）不在本批次範圍，沒做。燼環的再施放位移（配置 1）只在 star.0105 時出現，所以也沒做。
5. 綴頁「HasSameTravelerMemory」（同一招裝兩次的星辰條件）沒做（只有星辰用到）。
6. 蛇紋祝禱的「最多 4 個同類狀態」：每個實體只存一個祝禱（冷卻 80 秒、持續 12 秒，實際不會重疊）。
7. 伊芮暖裂／銅芒「可命中友方並治療」：只有召喚物算友方（伊芮自己沒有召喚物），銅芒的投射物不會命中友方。
8. docs/spec/HEROES.md 與 CLAUDE.md 檔案地圖沒有改（共用檔）；請把上面三位角色的摘要與下列檔案加進去。

## 素材綁定（src/content/assets.js，共用檔，請代加）

```js
{ contentId: "hero.iren", event: "sprite", asset: { type: "sprite", painter: "heroFigure", look: "hero.0001" } },
{ contentId: "hero.leafstitch", event: "sprite", asset: { type: "sprite", painter: "heroFigure", look: "hero.0002" } },
{ contentId: "hero.mosswhisper", event: "sprite", asset: { type: "sprite", painter: "heroFigure", look: "hero.0007" } },
// 召喚物（renderer 加 summon 之後才會用到；contentId 是召喚它的技能）
{ contentId: "skill.leaf_hound_call", event: "sprite", asset: { type: "sprite", painter: "hound", palette: ["#31453C", "#6B8D60", "#B4C493", "#F4DAAC"] } },
{ contentId: "skill.moon_pact_leap", event: "sprite", asset: { type: "sprite", painter: "hound", palette: ["#2E3345", "#7A8896", "#C8D4E0", "#F0F6FF"] } },
```

## CLAUDE.md 檔案地圖建議新增

```
src/content/batches/heroes_more.js   伊芮／綴頁／輕語：角色、技能資料、文字、驗證、特效配方
src/sim/batches/heroes_more.js       三位角色的處理器總表 → heroes_more_aurena／bismuth／nachia.js
src/sim/batches/heroes_more_summons.js 召喚物系統（type "summon"，本作設計）；heroes_more_common.js 共用小工具
```

## 驗證

- `npm test`：本批次的每個主動技能都能施放並打到敵人（skills.test）、被動撐過戰鬥、內容規約與特效配方都通過。
  其他失敗（replay／flow／assets 重播「現在不能選路」、stars 數量上限、hit-spark 用量）在把本批次清空後仍然存在，來自其他批次。
- 2026-11-27 最後一次 main `npm test`：186 通過、8 失敗；失敗的全是 replay／assets 重播（「現在不能選路」）與 stars 數量上限，把本批次清空後同樣失敗，來自其他批次。
- 腳本試玩（每種起始配裝 30 秒戰鬥、機器人整局，在只留本批次的副本裡跑）：沒有例外；綴頁與輕語可打到第一區首領／第二區，伊芮見待辦 3。
- 瀏覽器煙霧測試（三位角色各開一局打 10 秒）：沒有主控台錯誤，HUD 正常；召喚物在加 renderer 那一行之前看不到本體。
