# 區域包：特殊首領與樞光庭（交接）

日期：2026-11-29。規則見 `docs/ZONE_PACK_GUIDE.md`。各首領的詳細交接在同資料夾：
`special_maw.md`（暮顎吞誓者）、`special_obliviax.md`（空殼巡獵者）、`special_erebos.md`（無晝引路者）、`special_light.md`（曙核守望者）、`special_polaris.md`（晝蝕雙相者）。本檔是總表＋樞光庭／三誓斷界者的完整交接。

## 檔案

| 類 | 檔案 |
|---|---|
| 資料總表 | `src/content/batches/zone_special.js`（只合併下列各檔） |
| 資料 | `zone_special_primus.js`、`_polaris.js`、`_maw.js`、`_obliviax.js`、`_erebos.js`、`_light.js`（都在 `src/content/batches/`） |
| AI 總表 | `src/sim/batches/zone_special.js` |
| AI 共用工具 | `src/sim/batches/zone_special_kit.js`（strike／warnArea／afterEnemy＝敵方時鐘計時／sharedStrike＝共用命中冷卻／movePhase／displace／充能／clearTransient／可移動預警 addMover／banner；充能可設 added＝每次回復幾格） |
| 三誓斷界者 AI | `zone_special_primus.js`（建立、三相招式鏈）、`_phase.js`（轉階、適應、衰減護盾）、`_ending.js`（死亡、光柱、結局）、`_blades.js`（拋離的巨刃／雙刃）、`_moves.js`（18 招）；（`_arena.js` 場地片塊已依使用者指示刪除，2026-11-30）；終局流程契約交接見 `special_primus.md` |
| 其他首領 AI | `zone_special_<首領>*.js`（maw：kit／moves／moves_b；obliviax：kit／moves／charge；erebos：kit／moves／moves_b；light：moves；polaris：kit／holy／monster） |
| 畫面總表 | `src/render/zone_packs/zone_special.js` |
| 畫面 | `src/render/zone_packs/zone_special_<首領>.js`（繪製器＋主題） |
| 測試 | `tests/zone_special.test.mjs`（樞光庭＋三誓）、`tests/zone_special_<首領>.test.mjs` |

## 規格類名 → 本作

| 規格 | 本作 id | 原創名 | 入口房 |
|---|---|---|---|
| Zone_Primus（zone.0008，tier −1） | `zone.pivotlight` | 樞光庭 | 房：`room.pivot_gate` 刻度柱前庭、`room.pivot_porch` 折面門廊、`room.pivot_ring` 開口環 |
| Mon_Primus_BossPrimusAeron（enemy.0040） | `enemy.trioath` | 三誓斷界者 | `room.pivot_ring` |
| Mon_Special_BossPolaris（enemy.0060）／Mon_Polaris | `enemy.polaris`／`enemy.polaris_beacon` | 晝蝕雙相者／銀輝信標 | `room.polaris_starless` 無星之徑 |
| Mon_Special_BossMaw（enemy.0058） | `enemy.maw_devourer`（＋`enemy.maw_pactbeast`） | 暮顎吞誓者（棘契伴獸） | `room.maw_den` 噬誓窟 |
| Mon_Special_BossObliviax（enemy.0059）＋Hallucination | `enemy.obliviax_hunter`／`enemy.obliviax_phantom` | 空殼巡獵者／黑曜承影 | `room.obliviax_nest` 空殼獵巢 |
| Mon_Special_BossErebos（enemy.0056） | `enemy.erebos`（＋浮標、黑渦裝置） | 無晝引路者 | `room.erebos_starcourt` 無晝星庭 |
| Mon_Special_BossLightElemental（enemy.0057） | `enemy.light_warden`（＋備用 `enemy.light_mote`） | 曙核守望者 | `room.light_jail` 曙光囚庭 |

沒做：Mon_RedGiant／RedMan／GoldenLizard／DreamTeller（不屬於這些特殊首領戰，時間不夠）；Mon_Special_AmbushSpawner 已由房間修飾器「伏擊」處理；Ink／DarkCave 的 Hallucination 屬於各自區域首領。

## 樞光庭（zone.pivotlight）

- 規格 Zone_Primus：`useSpecialGeneration`、`specialNodes 3`（寫在 `params.world`，mapgen 會傳給 worldgen）→ 起點、門廊（Combat 節點）、首領三節點；無商人／事件；`disableRoomModifiers`；tier −1（`planZones` 只抽 0–3，永遠抽不到）。
- 門廊房：規格沒有刷怪規則、disableRewards → 不寫 `encounters.combat`，`generateEncounter` 回傳 none＝進房即清。規格的「敲門」（Shrine_PrimusDoor）放在房間 `params.primusDoor`，沒有接（見掛點）。
- 主題 `pivotlight`：色盤 #282C47 #505D7D #9BABC1 #F4DDAB；場景物件 pivotPillar（多面刻度柱）、porchFold（折面門廊）、ringPrism（直角石稜）；`paintFloor`（同心圓與片塊接縫，ground.js 尚未呼叫）。
- 不符指南「≥4 戰鬥房＋商人」：照規格只有 3 間房。

## 三誓斷界者（enemy.trioath）

數值：生命 7000、AD／AP 50、移速 3、半徑 0.85、永久不可阻擋、決策 0.25 秒（擲骰不乘 dt）。登場：演出 3.6 秒（看整個開口環 → 推近面罩），之後登場震擊（前方 3 格圓 r6、1.6×AD、擊退 5）。

| 相 | 招式（規格 → 函式） | 預警與數值 |
|---|---|---|
| 共用 | 斷步 Dash → `dash` | 8 格／0.45 秒；Force／Rage ±30°、Adapt ±90°；Rage 時長 ×0.4 線性；重設普攻與橫掃；Adapt／Rage 2 充能 |
| Force | 重刃壓擊 Force_Atk（普攻）→ `forceAtk` | 扇形 r6.5 120°（近似 6 點多邊形）通道 0.75＋0.05，1×AD、擊退 1.25 |
| | 橫掃裂陣 Force_Swipe → `swipe` | 圓 r5.6（3.75×局部 1.5）通道 1，1×AD、擊退 2 |
| | 鉗刃牽引 Force_Grab → `grab` | 扇形 r15 70° 預警 0.35；拉到身前 2–4 格（近距離時落在身邊 1 格內），緩速；無傷害；重設普攻與橫掃 |
| | 躍刃震陣 Force_JumpAttack → `jump` | 落點圓 r4 預警整段起跳；0.75 秒躍到點前 2 格；原點圓 1×AD 擊飛 1；5 道扇 r16.7 半角 10°（標最後角度）0.7 秒 1.6×AD、擊退 6、共用 0.25 秒命中冷卻；落地後定身 2 |
| | 斷域墜刃 Force_DropGiantSword → `castDrop`／`dropSword` | 目標處圓 r4 預警 1.5 秒 1.65×AD；AI 分支不 return。**偏離規格**：規格未破碎 > 4 塊時改落片塊中心並打碎，本作沒有片塊破碎（使用者指示） |
| | 裂空刃雨 Force_GoldRain → `goldRain` | 消失 3 秒 → 4 波（3＋1 玩家）中心外 6 格現身，目標處圓 r4（1×AD 擊飛 2.5）＋沿線 7 圓 r3（0.65×AD），走不到就停 → 收尾向中心躍刃震陣；全程刃雨每 0.1–0.2 秒圓 r1.5（15% 落在英雄 5 格內） |
| Adapt | 聚式光彈 Adapt_Atk（普攻）→ `adaptAtk` | 規格：通道 0.9 → 光彈連鎖最多 6 次，0.5×AP 光、重複目標 ×0.15。**偏離規格（使用者指示）**：2026-11-30「目前躲不到，改成能躲掉的」→ 通道中畫瞄準線（最後 0.3 秒鎖定）、直線光彈速 10、半徑 0.35、射程 14，碰到才算、迴避無敵穿過；2026-12-02「改成連續射三發，每發都往玩家方向射」→ 連射 3 發、間隔 0.4 秒，每發重新對準英雄並畫瞄準線；2026-12-03「同一目標第二、三發都用一樣 100% 傷害，而且也要彈跳」→ 三發各算各的（各自的命中名單與最多 6 次彈跳）：每發第一次打到人 100%；彈跳前畫 0.45 秒瞄準線，同一人時從命中點後方 4 格彈回。**假設**：同一發彈回來再打到同一人照規格 ×0.15（站著不動全吃＝2.625×AP） |
| | 環軌弩陣 Adapt_Arbalest → `arbalest` | 4 輪瞄準 1.2 秒：瞄準線每 tick 跟著預測點轉（60×lerp(3,1,d/5) 度／秒＋0.1 秒平滑）→ 穿透光栓 1×AP 暗 |
| | 折晶冰障 Adapt_IceBlock → `iceBlock` | 5% 最大生命護盾 3 秒（腳下圓 r3.5 跟隨預警）；盾破或到期 → 圓 r3.5 1×AD 寒 |
| | 霜爪旋域 Adapt_IceClaw → `iceClaw` | **規格主 AI 沒派送**：實作並直接測試，不放進 AI 鏈 |
| | 巡空落擊 Adapt_SmiteStorm → `smiteStorm` | 斷步到中心 → 1.5 秒後 7 波十字（前 4 波固定角）×10 點，每點圓 r2.5 預警 1 秒、共用 0.5 秒冷卻、不可達跳過；結束 1＋定身 1 |
| | 追跡星落 Adapt_Starfall → `starfall` | 7 顆，每 0.1 秒落在英雄 6.5 格內，預警圈以 3.2 格／秒追著英雄移動，1.2 秒後圓 r1.5 0.4×AD 光 |
| | 墜曜終式 Adapt_Doom → `doom` | 無敵、1.5 秒移到中心；2 秒後 4 輪×2 顆隕星（每輪後 5 秒，含末輪）圓 r5 預警 2 秒 4×AP 火、暈 1.5；命中後 4 波子火球（每波 round(24×lerp(0.7,1,特殊倍率))、錯開半格） |
| Rage | 雙刃交擊 Rage_Atk（普攻）→ `rageAtk` | 兩段扇形 0.65／0.25：0.4×AD、0.8×AD（擊退從首領算） |
| | 疾刃追衝 Rage_DashAttack → `dashAttack` | 矩形 5.5×15 預警 0.65 → 0.25 秒衝 15 格；起點矩形 0.5×AD → 0.05 秒後命中者被拉回首領身旁（負半徑）、擊飛；第二包係數 0 不送出 |
| | 映界擾視 Rage_MassDelusion → `massDelusion` | 通道 2（全場粉紅預警）→ 擊退 2.5 → 0.2 秒後迷惘 90 層（要求 99、上限 90）16 秒＝受治療 −90% |
| | 封式脈衝 Rage_MassSilence → `massSilence` | 7 個隨機落點，間隔 0.5–1.5 秒：圓 r3.5 預警 1.5 秒 0.2×AD、擊飛 1、封語 5 秒；不佔首領動作 |

AI 鏈照 BOSS_PRIMUS.md：Force（刃雨 → 墜刃[不 return] → 躍擊／橫掃／斷步(距離>4)／牽引 → 追擊）、Adapt（終式 → 落擊 → 星落 → 冰障 → 弩陣 → 斷步 → 追擊）、Rage（比例＝(生命＋護盾)/最大生命：封式 → 擾視 → 追衝 → 斷步 → 追擊）。

### 轉階、適應、結局（2026-11-30 依 OATH_* 流程契約重做）

詳見 **`special_primus.md`**（逐份契約結果、簡化、共用檔改動）。重點：雙刃相致死是真正死亡；新相位寫入後鎖到 postDaze 結束；（片塊破碎已拿掉）；適應附加傷害在護甲前（首領 `globalHitMods`）、轉換中 0 傷害；巨刃／雙刃拋離是無傷投射物；死亡後白幕 → 門檻 → 光柱 → 結局演出完成才由 session 結算勝利（`run.result.ending = "pureWhiteDream"`）。

### 場地片塊（已拿掉）

使用者指示（2026-11-30）：「不要有那個破壞地形的機制」。規格的 8 塊 Primus_Pizza 扇環（墜刃與轉階打碎、站在上面被救回扣 (生命＋護盾)×50%、首領腳下受保護、倒下後復原）整個刪除：
`src/sim/batches/zone_special_primus_arena.js` 刪掉，轉換序列不再落下墜刃（轉換因此短約 1 秒），斷域墜刃一律落在目標位置，拋離的刃線性掃掠只看房間可走格。
場地本身、終局走廊、地板的片塊接縫（只是裝飾）照舊。

## 主線要接的共用檔掛點

1. **特殊房間的遭遇**（`src/run/encounters.js` generateEncounter 或 `session.js`）：房間 `params.specialBoss` 有值時，遭遇＝`{ kind: "boss", boss: params.specialBoss, scale, initialDelay }`、nodeType "boss"（maw、obliviax、erebos、light、polaris 的房間都有這欄）。
2. **`src/sim/encounter.js` spawnBoss**：房間有 `params.arena.center` 時在中心附近生成（現在固定 (w/2, h×0.35)；曙核守望者自己搬回中心，登場法陣會偏）。
3. **進入樞光庭**（規格 RoomRifts／Rift_Sidetrack_TheDream）：最後一區（tier 3 寂鐘原）首領房清房後，出口旁多一道「初始之夢」支線裂隙 → `TravelToZone("zone.pivotlight")`（run.js advanceZone 要能指定區域，或 `nextZoneOverride`）。`zone.pivotlight.params.entry` 有資料。
4. **`src/run/run.js`**：`roomModsFor` 讀 `params.disableRoomModifiers` 時回傳 []；`zoneOrder`（舊存檔路線）排除 tier < 0 的區域（樞光庭為了驗證寫了 `order: 99`）；首領靈魂祭壇：樞光庭、暮顎、雙相 `skipBossSoulFlow`（不出），其他隱藏首領用房間的獨特獎勵、機率 1（見各首領文件：skill.big_chomp、skill.shout_of_oblivion、essence.last_starlight、skill.world_cracker）。
5. **結局**（`session.js`）：**已接**（2026-11-30，見 special_primus.md）：world.flags.ending → `run.js concludeEnding` 結算勝利；雙相讀 `world.flags.polarisAfterFight`（戰後出口互動後才 StarlessPath，見 special_polaris.md）。
6. **地面**：`src/render/ground.js` 呼叫主題的 `paintFloor(ctx, room, toPx)`（pivotlight、mawden、obliviaxNest…都有提供）。（片塊破碎已拿掉，沒有動態地板的需求。）
7. **門廊「敲門」**（Shrine_PrimusDoor）：房間 `params.primusDoor`；互動後英雄定身、擊退、播演出，結束後直接前往首領節點（目前門廊進房即清、走出口回地圖）。
8. **地圖畫面**：特殊生成的 3 個節點座標相同（mapgen 正規化後都在 0），`screen_map.js` 需要把它們排成一列。
9. **其他首領的入口流程**（詳見各文件）：暮顎＝末日之口吞記憶 → Ge_CallOfTheRavenous 任務 → 支線；空殼＝獵人等級綁架；無晝＝渡鴉事件 3 次 → 暮星織者 <51% 介入（sky 包的 skyNyx）；曙核＝光之碎片祭壇 → 神秘之地 → 支線；雙相＝約拿斯密室 → 無星之徑（對話接受／拒絕）。
10. **`src/bot/autopilot.js`**：目標要過濾 `e.hittable`（無晝的浮標、空殼的幻影打不到）。
11. **CLAUDE.md 檔案地圖、docs/PROGRESS.md**：補上本包所有檔案（我沒改）。

## 測試與已知狀態

`node tests/run_all.mjs zone_special` 全過（樞光庭 12 項＋各首領）。全套 `npm test` 另有 7 項 replay／assets 失敗（「節點 N 不相鄰」），來自其他區域包加入 tier 1–3 後地圖改變（本包動手前的基準 npm test 就已有這些 replay／assets 失敗；曙核、無晝的代理把內容換成空殼重跑也一樣；樞光庭 tier −1 不會進路線）。回放基準由主線重生。

## 已知小事

- 工具 `afterEnemy` 用一個不打人的隱形判定區當敵方時鐘計時器（好處：施放者死掉或被 clearTransient 時一起取消）；到時會發一個位在 (−999,−999)、樣式 aim 的 area.hit（畫面只在畫面外撒灰、沒有音效、沒有震動）。
- 預警光：lighting.js 把非英雄的預警一律打紅光（曙核代理建議 holy 改暖白）。

## 假設一覽（樞光庭／三誓）

- 多邊形判定以扇形／矩形近似（只套局部縮放，父鏈沒重建）。PhaseSwitcher 爆震半徑 7 已由 oath_flow_parameters.json 確認。
- 鉗刃 Slow 100 衰減以平均 50% 緩速 1.5 秒近似。
- 戰鬥時間、適應計數以單人（存活英雄數 1）計。
- 演出長度（登場 3.6、轉階 2、結局演出 7 秒）本作設計；判定時序照規格（終局 4.5／9／12 秒照規格）。
- 霜爪旋域、Doom 追蹤火球（PyranasFireball）規格無派送證據：前者實作不派送，後者不做。
