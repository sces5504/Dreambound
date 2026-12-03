# 礦潮穴（Zone_DarkCave，zone.0002，tier 1）交接

日期：2026-11-29。照 `docs/ZONE_PACK_GUIDE.md` 做的區域包，只動自己的檔案。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/zone_darkcave.js` | 7 個敵人（5 一般＋首領＋幻軀）、7 間房、區域定義、zh-TW 文字、行為驗證、素材綁定 |
| `src/sim/batches/zone_darkcave.js` | 一般敵人 AI：`caveBat`、`caveSpider`、`caveElemental`、`caveOlm`、`caveOppressor`（併入首領 AI 後 export） |
| `src/sim/batches/zone_darkcave_boss.js` | 首領 `caveSeeker`（洞燈司祭）與幻軀 `caveEchoshade`（迴聲幻軀） |
| `src/render/zone_packs/zone_darkcave.js` | 主題 `darkcave`（地面色、鐘乳石懸岩取代樹冠、石筍／礦石塊／鐵火籃、自創地標）＋繪製器表 |
| `src/render/zone_packs/zone_darkcave_sprites.js` | 7 個敵人／首領的像素繪製器 |
| `tests/zone_darkcave.test.mjs` | 19 個測試（數值、區域、planZones、各敵人 20 秒出招、特殊招、破甲、小頭目召喚、催眠分支、潛行者通道被打斷後冷卻正常、多塊判定（叉形／外環安全圈）、首領普通池／困難池、熄燈獵場普通與困難都跑完回中央） |

## 規格類名 → 本作

| 規格 | 本作 id | 原創名 | behavior |
|---|---|---|---|
| Mon_DarkCave_CaveBat（enemy.0002） | `enemy.ashwing` | 灰絨掠翼 | `caveBat` |
| Mon_DarkCave_CaveSpider（enemy.0003） | `enemy.cragclaw` | 裂岩伏爪 | `caveSpider` |
| Mon_DarkCave_DarkElemental（enemy.0004） | `enemy.gloomshard` | 幽晶碎核 | `caveElemental` |
| Mon_DarkCave_NightOlm（enemy.0005） | `enemy.misttail` | 霧尾潛行者 | `caveOlm` |
| Mon_DarkCave_Oppressor（enemy.0006） | `enemy.bellwarden` | 沉鐘守衛 | `caveOppressor` |
| Mon_DarkCave_BossSeeker（enemy.0001） | `enemy.lampseer` | 洞燈司祭 | `caveSeeker` |
| Mon_DarkCave_SeekerHallucination（enemy.0007） | `enemy.echoshade` | 迴聲幻軀 | `caveEchoshade` |
| Zone_DarkCave（zone.0002） | `zone.darkcave` | 礦潮穴 | `branchingMap` |

房間（主題 `darkcave`）：起點 `room.cave_dig` 採掘棚；戰鬥 `room.cave_vein` 淺礦脈、`room.cave_columns` 石柱廳、`room.cave_rails` 礦車道、`room.cave_hollow` 滴水窟；商人 `room.cave_scale` 黃銅秤攤；首領 `room.cave_shaft` 塌陷礦井（房名是本作命名，地標照 zone_briefs：採掘棚、黃銅秤、塌陷礦井）。

## 規格來源

- 數值：`spec/enemies/Mon_DarkCave_*.md`（hp、AD/AP、移速、內外半徑、人口、spawnDuration）、`portable/dark_cave_enemy_parameters.json`（森林跳躍配置：射程 10、最短 5.5、0.55 秒、冷卻 3.5）。
- 行為：`portable/DARK_CAVE_BAT/SPIDER/ELEMENTAL/OLM/OPPRESSOR.md`、`BOSS_SEEKER.md`、`SEEKER_*.md`（10 組逐招）、`SPECIAL_SEEKER_CLONE.md`、`seeker_parameters.json`（PurpleOrb countPerAtk [1,2]、爪形與叉形多邊形頂點）、招式池生命範圍（`Mon_DarkCave_BossSeeker.md` abilityPools）。
- 刷怪：`portable/room_encounter_index.json` 的 `spawn_DarkCave_Default`（2–3 波、人口 2.5–3.5、下一波門檻 1–3、逾時 6–10；池：掠翼 0.5×2–5、伏爪 0.75×1–2、碎核 0.75×1–3（清 ≥1 房）、潛行者 0.75×1–2（≥2）、守衛 0.5×1–2（≥3））與 `spawn_DarkCave_Boss`（只有洞燈司祭、initialDelay 0）。
- 區域：`catalogs/zones.json` Zone_DarkCave（22 節點、商人 2–3、事件 0、zoneTier 1）。
- 小頭目候選：實作 ISpawnableAsMiniBoss 的伏爪（繼承森林近戰蜘蛛）、碎核、守衛（`behavior/csharp/Mon_DarkCave_*.cs`）。
- 美術：`portable/art/DARK_CAVE_ENEMY_ART.md`、`BOSS_BATCH8_ART.md`、`SPECIAL_ENEMY_ART.md`、`zone_briefs.json`（色盤 #222C3A #374C57 #6B8A8B #D7B779）。
- 演出：`behavior/csharp/DarkCaveCutSceneFogFadeOut.cs`（首領房濃霧淡出）、`BossSeekerKillBehavior.cs`（擊殺時燈火熄滅、天光照下）。

## 一般敵人

- **灰絨掠翼**：普攻矩形 0.8×1.3（通道 0.3＋0.05）；每次決策先抽亂數 < 0.4×dt，再看衝刺就緒、射程 6 → 通道 0.5（方向提示線）→ 0.7 秒 EaseOutQuad 衝 7 格，當下圓 r0.6 每目標一次 1×AD。
- **裂岩伏爪**：開場 +35 護甲；生命 ≤35% 移除護甲、硬直（一次，回血不重裝）。30%（不乘 dt）且不在普攻射程才跳；突進 4 格矩形 1.75×2.5 擊退 2.5。小頭目：跨 75/50/25% 各召 5 隻掠翼（共用 `warriorMiniBossSummons`）。
- **幽晶碎核**：傳送優先（最近 2 秒受非持續傷害、生命 <80%；10 個候選評分，嚴格更高才換）；否則抽 < 0.4×dt 放彈幕（10 發、每 0.125 秒、落點 0.75 秒、圓 r1、離自己 ≥3）；普攻暗彈 40→10 速。小頭目：普攻 3 發 ±12°、射程 +3，彈幕 ×2 發數、×1.5 散布、×0.75 間隔。
- **霧尾潛行者**：距離 <11 略過亂數、否則 >0.3 才通過；普攻冷卻中跑位 2–4 秒（每 0.35 秒重選遠離 ±45°、5 格），目標 >13 停跑並改移速 2.5。吐流：通道 1.3（方向預警）→ 2.875 秒不可阻擋頻道 15 發（±5° 正弦擺動），同源每 0.125 秒最多命中一次 0.2×AP 暗；冷卻在頻道結束後才開始（lockCooldownUntilKilled）。偽裝：攻擊開始 +3 秒、受傷當下解除，解除 >1.5 秒重新偽裝（`e.camouflaged`、`e.alpha`）。
- **沉鐘守衛**：永久不可阻擋；重擊矩形 1×4.5；催眠 AI 半徑 4、實際圓 r5（小頭目 ×1.25）。命中後讀暗層：≥5 層暈眩 1 秒（記在受害者身上、所有守衛共用 2 秒嚴格限流；控場免疫不消耗）；否則 60% 緩速 2 秒（分 8 階衰減）。

## 首領 洞燈司祭：招式與「相位」對照

規格沒有靛痕庭那種相位無敵或死亡攔截；「換相位」＝招式池依生命比例解鎖（`e.ai.stage` 0→3，發 `lampseer.stage` 事件）。決策每 0.25 秒：

| 優先 | 條件 | pool 0（普通） | pool 1（困難／夢魘） |
|---|---|---|---|
| 1 | 六燈辨影進行中 | 只追擊 | 同左 |
| 1 | 熄燈獵場進行中 | 不做事 | 同左 |
| 2 | 上次閃身後生命又掉 ≥10%、生命 <50% | 雙重移燈（0／0.7 秒兩次閃身） | 同左 |
| 2 | 同上、生命 ≥50% | 移燈閃身（初始無充能、冷卻 5） | 受擊替燈（武裝後每次受傷 10% 移燈到對側並留下幻軀） |
| 3 | 生命 <40% | 熄燈獵場（冷卻 50） | 熄燈獵場（真攻擊換內圈／外環） |
| 3 | 生命 <75% | 六燈辨影（冷卻 50） | 同左 |
| 3 | 生命 <75% | 赤燈裂地（3 充能、圓 r6、暗＋火、暈眩 1） | 五芒燈陣（5 主段＋叉形子段、光） |
| 3 | 無條件 | 逐影青燈（初始無充能、冷卻 8） | 紫燈湧域（2 充能、最短 3 秒） |
| 4 | — | 落燈連射（普攻，射程 40）＋追擊 | 同左 |

- 每項池招 chance 1×dt（每次決策 25%）、生命條件嚴格在範圍內。
- **落燈連射**：波數＝Range(2,5) 半整數取偶；每波 >半血 4、正好半血 6、<半血 7（幻軀 1）；每 0.65 秒一波，落點＝預測點＋insideUnitSphere×5.5，落地 0.9 秒後圓 r2.4 0.8×AP 暗。
- **六燈辨影**：消失 0.75 秒 → 中央半徑 8 隨機角度 → 0.25 秒後依序 6 席（每 0.15 秒），真身在第 realIndex 席出現、幻軀在 +60°…+300°；全部向外 4 格位移。之後每 0.25 秒檢查：幻軀全滅 → 回中央；真身從基準掉 >12% → 硬直 1.5 秒 → 回中央。幻軀生命＝首領當下比例×上限、掉 20% 自毀（替燈生成的掉 25%）。
- **熄燈獵場**：隱身 2.5 秒 → 4 輪（預測點×隨機強度＋目標面向旋轉 120–240°×3 → 0.15 秒現身 → 規格在普通難度可能 0–2 次假動作（GetSpecialSkillChanceMultiplier<0.5 且 <0.65）——**本作拿掉（使用者指示 2026-12-03「不要假動作，每次都要實際攻擊」）**→ 真攻擊）→ 末輪等 2 秒回中央、暈眩 1.5。pool 1 真攻擊：首輪內圈（0.85 秒、r7.5）、次輪外環（1.15 秒、半徑 5–40，預警畫成安全圈 r5）、之後隨機；規格沒有傷害來源點，所以不擊退。
- **演出**：登場用 `params.intro` 的鏡頭（先看整個礦井、再推近首領，對應規格的濃霧淡出）；第一次跌破 75%、六燈辨影、熄燈獵場、裂地落下、光球爆炸、首領倒下用 `camera.cue`（不鎖操作、不改判定時序）。`boss.ultimate` 字幕：「六燈辨影」「熄燈獵場」。

## 假設（規格沒寫清楚或本作簡化）

- 碰撞半徑取規格內外半徑之間；mass 本作設定。
- 首領房的 `blinkPoints`（DarkCave_BlinkPosition）與 `center`（DarkCave_BossRoomCenter）位置本作設計（寫在 `room.cave_shaft` params）。
- 多邊形判定近似：熄燈爪擊（六頂點）→ 矩形 4.6×6.1；五芒燈陣子段（十頂點叉形）→ 三個矩形（同一目標只算一次）；外環（42 頂點）→ 圓環判定。
- 落燈連射的落點預測：規格是 float32 數值搜尋，本作用運動學解近似；落彈飛行外觀用不判定的投射物（`onHitRaw` 回傳 false），傷害由地面區域判定。
- 五芒燈陣、赤燈裂地、紫燈湧域的地面預警從施法開始就畫出（命中時間照規格）。
- 逐影青燈爆炸前的 0.05 秒延遲照規格；另畫一個跟著光球的最大爆炸範圍預警（r5）。
- 紅燈裂地、紫燈湧域「startCharges=-1」視為開場滿充能；充能每次補滿。
- 受擊替燈：武裝中不重複武裝；六燈辨影／熄燈獵場進行中觸發則保留到之後。
- 浮游體傳送：只關渲染（規格），仍可被打。潛行者跑位的「世界原點反射」分支改成出界時反向（房間座標不同）。
- 鎮壓獸緩速的「衰減」以 8 階遞減近似。
- `order: 10`：`branchingMap` 驗證要求 `order`，所以填一個排在既有區域後面的值（只影響沒有 zonePlan 的舊存檔）。

## 沒做完／需要改共用檔

1. **首領獨特掉落**：規格 Gem_U_SoulPrison＝精華 `essence.soul_lantern`（魂燈），但 `src/run/run.js` 的首領靈魂祭壇只會以 `kind: "skill"` 發 `bossDrop.id`。所以 `bossDrop: null`。要支援：`bossDrop` 加 `kind`（或依 id 前綴判斷），精華用品質而不是等級。
2. **`branchingMap` 驗證**（`src/content/behaviors.js`）：要求 `order`，但區域包只有 tier/specOrder。建議改成「有 `order` 或 `tier` 即可」，之後可拿掉 `order: 10`。
3. **繪製器拿不到實體狀態**：sprite 快取鍵只有 action／frame／facing／elite，所以伏爪破甲後的裂殼（`e.armorBroken`）、潛行者偽裝透明度（`e.alpha`、`e.camouflaged`）畫不出來。需要 `draw_world.js drawEnemy` 讀 `e.alpha`（globalAlpha）或把狀態放進 pose。
4. **熄燈獵場的「玩家光源」**：規格整場變暗、只剩玩家周圍的燈光；`lighting.js` 沒有可由模擬控制的暗場開關（例如讀 `world.flags.darkness`）。目前只有隱身＋推鏡。
5. **草叢顏色**：`draw_world.js drawTufts` 的草叢顏色寫死成綠色，不讀主題（洞窟裡會有綠色草叢，當作苔蘚）。
6. **擊殺演出**：規格 BossSeekerKillBehavior 是燈熄、天光照下；目前只有推鏡。要做光效需要 event_fx／lighting 支援自訂事件。
7. **`CLAUDE.md` 檔案地圖**：新增了 `src/sim/batches/zone_darkcave_boss.js`、`src/render/zone_packs/zone_darkcave_sprites.js`，請主線更新檔案地圖。

## 測試狀態

- `node tests/run_all.mjs zone_darkcave`：19 通過。
- 交件時共用樹上 `zone_special.js` 引用了還不存在的 `zone_special_primus.js`（別的代理正在寫），整個 `npm test` 無法載入；我在 scratchpad 複本補空殼後跑全套：336 通過、12 失敗，沒有一個來自本區域：
  - replay／assets 的回放基準（「節點 N 不相鄰」）：tier 1 新區域加入局內路線後的預期變化（主線重生 goldens）。
  - `flow › 首領勝利進入結算`：種子 16 現在走霜燧峰。
  - `content › primusTrioath 沒有處理器`：複本的空殼造成（zone_special）。
  - `zone_snowmountain` 三項：霜燧峰的測試。
- 機器人實跑（抽到礦潮穴的 8 個種子）：7 個打過礦潮穴首領，1 個死在首領房。
- 主線還要在 `docs/PROGRESS.md` 記一筆（本區域只寫了這份交接）。
