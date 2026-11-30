# 空殼巡獵者（特殊首領）交接

2026-11-29。規格：`portable/BOSS_OBLIVIAX.md`、`OBLIVIAX_*.md`（ATTACK／BACKSTEP／DASH_ATTACK／TURN_ATTACK／NEEDLE_ATTACK／SHADOW_WALK／TURRET_MODE／ARTILLERY／CHARGE_SEQUENCE）、`SUPPORT_OBLIVIAX_CLONE.md`、`obliviax_parameters.json`（At 配置、Ai 欄位、colliders）、`behavior/csharp/*Obliviax*.cs`、`art/BOSS_BATCH8_ART.md`「enemy.0059」＋招式補充、`art/SUPPORT_ACTOR_ART.md`「enemy.0061」。入口：`Ge_Obliviax_InterruptTravelAndKidnap.cs`、`Se_ObliviaxKidnap.cs`、`GameMod_Obliviax.cs`、`Quest_HuntedByObliviax.cs`。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/zone_special_obliviax.js` | 首領 `enemy.obliviax_hunter`、幻軀 `enemy.obliviax_phantom`、首領房 `room.obliviax_nest`（theme `obliviaxNest`、`params.specialBoss`）、zh-TW、行為驗證、素材綁定 |
| `src/sim/batches/zone_special_obliviax.js` | 主 AI（`decide()`＝規格 AIUpdate 順序）、`MOVES`（10 個 At）、匯出 `enemyAi: { obliviaxHunter, obliviaxPhantom }` |
| `src/sim/batches/zone_special_obliviax_moves.js` | 9 招（普攻、貫衝、環掃、獵射、陣針、落砲、退步、換位、笑） |
| `src/sim/batches/zone_special_obliviax_charge.js` | 幻影攻陣（蓄勢盾 → Spawner 時間表 → 追逐標記 → 幻軀直衝 → 落地與擴散環）、黑曜承影 AI |
| `src/sim/batches/zone_special_obliviax_kit.js` | 形狀、Unity 偏航換算、LinearSweep 近似、自身預測、預測強度曲線、純外觀投射物 |
| `src/render/zone_packs/zone_special_obliviax.js` | 繪製器 `obliviaxHunter`（72×84）、`obliviaxPhantom`（40×56）、主題 `obliviaxNest`（場景物件 `obliviaxHusk`／`obliviaxSpine`、`paintFloor`） |
| `tests/zone_special_obliviax.test.mjs` | 19 個測試（`node tests/run_all.mjs zone_special_obliviax`） |

## 對照

| 規格 | 本作 |
|---|---|
| Mon_Special_BossObliviax（enemy.0059） | `enemy.obliviax_hunter`「空殼巡獵者」：生命 15000、AD／AP 70、護甲 0、移速 5.83、半徑 1、永久不可阻擋、決策 0.25 秒 |
| Mon_Special_ObliviaxHallucination（enemy.0061） | `enemy.obliviax_phantom`「黑曜承影」：生命 100、AD 60、AP 80、移速 5、半徑 0.45；不可選取、無碰撞、不可阻擋；`summonerId`＝首領、**不是 boss** |
| Room_Special_Obliviax_Nest | `room.obliviax_nest`「空殼獵巢」（本作命名）：50×50、場地中心 (25,25) 半徑 22 |
| St_U_ShoutOfOblivion | 已有的 `skill.shout_of_oblivion`「湮滅戰吼」，寫在 `params.death.uniqueReward`（機率 1） |

## 招式

| 規格 At | 函式 | 預警 | 數值與備註 |
|---|---|---|---|
| Atk（普攻）左右突斬 | `atk` | 矩形 2.1×9.1（通道 0.45＋grace 0.075） | 冷卻 1.6、收 0.55、前衝 5／0.25 秒、1.2×AD、擊退 2（施放方向）。多邊形沿衝刺掃掠以聯集矩形近似。結束時 random < 特殊技能倍率 → 連鎖請求 |
| DashAtk 直線貫衝 | `dashAtk` | 矩形 5.5×16（每輪 0.8／0.615／0.5） | 冷卻 12、2×AD、衝 13 格／0.3 秒；擊退＝到終點距離＋3（0.5 秒）；每輪後重讀生命（>1−(i+1)×0.3333 停）。四輪擴環掃描近似成預警結束時整塊判定一次。大招：第三輪打字卡 |
| TurnAtk 環掃散種 | `turnAtk` | 圓 r6（通道 1）＋每顆種子圓 r3.5 | 冷卻 15、1.8×AD 擊退 3；種子 max(8, ceil(12×倍率))、步角整數、±10°、6–12 格、平方差 <0.5 原樣篩選；落地 1 秒後 2×AP、擊退 1.25、緩速（80% 衰減 2.5 秒 → 平均 40%） |
| TurretMode 定點獵射 | `turretMode` | 每發落點圓 r1.5（`aim`） | 冷卻 20、通道 1、20 發／0.125、1.3×AP（魔法）、不擊退；落點夾 4…25（上限等號重抽）。打字卡＋鎖定標記＋推鏡 |
| NeedleAtk 陣針反擊 | `needleAtk`／`needleBurst` | 蓄勢 r8 地紋 4.5 秒；反擊全場圓（0.8 秒） | 冷卻 60、0.125 < 生命 < 0.6666；護甲 +200；受擊計數（0.2／0.175 秒 grace、等號通過、元素 DOT 不算）滿 4 次 → min(2.5×AP, 生命×0.5)、擊退 3、暈眩 2，重設其他招式冷卻；沒打滿 Daze 1。打字卡＋推鏡 |
| Artillery 追跡落砲 | `artillery` | 每發圓 r1.5（0.75＋0.05） | 冷卻 18、生命 < 0.7111、3 秒 40 發（RoundToInt 取偶補發）、24% 瞄準、0.8×AP、緩速（50%／1 秒 → 平均 25%）。打字卡 |
| BackStep 退步暗震 | `backStep` | 扇形 r24 半角 37.5°（子效果 0.2 秒後、1 秒） | 冷卻 12（父 Ai 0.5 秒後才開始）、生命 < 0.4555、機率 2p；<8 格後退 9 格。2.8×AP 暗、擊退 5／1、暈眩 1.25。打字卡＋推鏡 |
| ShadowWalk 暗隙換位 | `shadowWalk` | 落點標記圓 r1.2（`ink`，沒有傷害） | 目的地＝目標＋(目標−首領 0.45 秒預測) 方向×4（首領上一步有在追才往面向推：`e.ai.chasedTick`，因為 updateEnemy 在 think 前清掉 `e.moving`）；只藏模型（**仍可被打**）；80% postDelay 0 |
| ChargeSequence 幻影攻陣 | `chargeSequence`／`startSpawner` | 標記、12 道 4×40 直衝、落地 r7、5 道環（沿中線一圈小圓） | **不在 AI 鏈**（見下）。盾 15%（破盾 Daze 2）；保護期公式 12.58；追逐標記 0.3×AD／0.5 秒；幻軀 2×AD；落地 2.5×AP；環 [7,10]…[19,22] 各 2×AP。開頭 1.4 秒過場演出（startCutscene，initDelay 內沒有判定） |
| Laugh 收尾 | `laugh` | 無（沒有傷害） | 英雄倒下（＝規格 isGameConcluded）時在 preUpdate 自動施放：通道 0.5、Daze 3 |

**決策順序**（`decide()`，照規格逐段短路、先抽亂數再看可否施放／射程）：連鎖請求（<1.5 秒）→ 貫衝 → 環掃 → 獵射（成功抽到就 return，不論有沒有目標）→ 陣針（<0.6666 才抽、最後才檢查 >0.125）→ 落砲（<0.7111）→ 退步（<0.4555、2p）→ 週期換位（到期就重設時鐘與間隔；中心距離 < 普攻射程 5＋1 用 0.35，否則 0.75；`random > 機率` 失敗）→ 追擊（act：普攻在 5 格內就出手）。p＝0.2×0.25。

**相位**：規格沒有相位與死亡攔截，走一般首領死亡流程（首領倒下時幻軀一起消失，`bossDefeated`）。出生後定身 3.5 秒（`dazeAfterSpawnDuration`）。

## 沒做／假設

- **幻影攻陣不在主 AI 鏈**：規格明寫主 AI 沒有派送 At_ChargeSequence、自動觸發未證實、不能捏造血量觸發。行為完整實作並在測試直接呼叫；黑曜承影只會從這招生成，所以實戰看不到。若之後證實入口，在 `decide()` 加一段即可。
- 幻軀瞄準的旋轉照規格原樣用 `Vector3.Angle`（沒有正負號）→ 英雄在起點左半邊時鏡像；預警畫的是實際判定範圍（規格的預警圖位置用未鏡像方向，本作不重現這個視覺差異）。
- 規格直接改欄位的地方（環掃顆數、換位 postDelay、每波幻軀數、陣針上限）本作都用每次施放的區域變數，不會跨施放累積。
- 緩速「衰減」以平均強度近似（80%→40%、50%→25%）；落地 Big 擊飛只是視覺，不加暈眩。
- 投射物飛行：初速→末速以等減速近似（種子 130→5、獵射 100→20），命中時刻＝飛行時間＋延遲；預警從發射就畫（規格在落地才畫），命中時刻不變。
- 環形判定：areas.js 沒有環形，預警用沿中線的一圈 r1.5 小圓、命中自己算內外徑。英雄受擊後 0.3 秒無敵會吃掉間隔 0.1 秒的相鄰環（引擎規則）。
- LinearSweep 近似：每 0.25 格走、遇障礙或房間邊停。平方差篩選用本作座標（原點＝房間左上角）。
- 預測：貫衝用 `GetPredictionStrength`（普通難度曲線，同 mirage_skin.js）、時距取該輪預警（規格沒寫時距）。
- `animSelectValue` 假設＝Random.value（左右突斬）。ease 2 假設＝EaseOutQuad。
- 幻影攻陣的時間表用世界時鐘 `schedule()`（見切慢動作時不會一起變慢，同三誓斷界者）；擴散環的命中改用 `afterEnemy`（跟預警同一個敵方時鐘，打擊停頓時不會比預警早）。
- 黑曜承影：規格 spawnDuration＝ssAtkDelay 2.2；本作出生淡入 0.75 秒（draw_world 的長出動畫只顯示最後 45 tick），之後站著等到 2.2 秒才衝（本作設計）。
- 場地半徑 22、50×50 房間、房間名「空殼獵巢」、稱號、打字卡文案、配色（石墨灰／暗青綠／琥珀）為本作設計。

## 主線要加的掛點（共用檔）

1. **首領房生成**（同暮顎 `specialBoss`）：`src/sim/encounter.js` 或 session 進特殊房時，讀 `room.params.specialBoss`（`enemy.obliviax_hunter`）建立 `{ kind: "boss", boss, initialDelay: 0 }`（規格 spawn_Obliviax initialDelay 0、單一首領）。首領出生點目前是 `spawnBoss` 的 (w/2, h×0.35)＝(25,17.5)，可接受。
2. **入口（被擄走）**：`src/run/run.js`／`src/run/session.js`／`src/run/mapgen.js`
   - GameMod_Obliviax：旅行進房（`arriveAt` 回傳 `hunted`）且本區不是上次任務的區或下一區、`map.hunter.huntLevel ≥ 5`、免疫回合數為 0 → 2 秒後開「被空殼盯上了」任務（`params.entry.huntLevel`、`questDelay`）。免疫回合 > 0 時只扣 1。
   - Quest_HuntedByObliviax：剩餘回合＝clamp(到區域首領的節點距離＋1, 2, 5)；每次旅行（非支線）−1；抵達區域首領房或首次進起點 → 完成、免疫＝Random.Range(2,4)；歸零 → 失敗、免疫＝∞、建立擄走效果。文字 `obliviax.quest.*`、`obliviax.warning`。
   - Ge_Obliviax_InterruptTravelAndKidnap：攔下下一次旅行；英雄 5 秒無碰撞＋死亡攔截（鎖 1 血）；1.5 秒後 Se_ObliviaxKidnap（無敵、不可選取、定身、暈眩、封技、停音樂、鎖操作）；3.6 秒後載入支線房 `room.obliviax_nest`（不是一般節點，打完回原路線）。數值在 `params.entry`。
3. **獨特獎勵**：首領靈魂祭壇（BOSS_SOUL）在這隻首領倒下時讀 `params.death.uniqueReward`（`skill.shout_of_oblivion`）與 `uniqueChance`（1，規格 isHiddenBoss）。`skipBossSoul: false`＝走一般靈魂流程（跟暮顎不同）。
4. **共用工具升級（建議）**：`predict`、`roundEven`、`intRange`、`endProjectileNow`、`zone`（擊退可指定方向）、`hero`／`face`／`circle`／`arc`／`box` 目前從 `zone_special_maw_kit.js` import（`insideCircle`／`resetCooldown` 從 `zone_special_kit.js`）；本檔的 `sweepTo`（LinearSweep）、`yawToDir`／`unsignedYaw`、`predictionStrength`、`visualShot`（純外觀投射物）也可以搬進 `zone_special_kit.js`。
5. **areas.js 建議加環形 `{ kind: "ring", x, y, inner, outer }`**（shapeHits＋vfx 預警），幻影攻陣的擴散環就能用一個預警。
6. `CLAUDE.md` 檔案地圖：`src/sim/batches/` 多了 `zone_special_obliviax*.js`（4 個），由 `zone_special.js` 合併。
7. 回放基準：本包只加特殊房與首領，不改一般區域；replay／assets 測試目前的失敗（節點不相鄰）來自別的區域包，與本包無關。
