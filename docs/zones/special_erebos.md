# 特殊首領：無晝引路者（2026-11-29）

規格 `Mon_Special_BossErebos`（enemy.0056，隱藏首領 isHiddenBoss=1）→ 本作 **`enemy.erebos` 無晝引路者**（名稱照 BOSS_BATCH8_ART.md）。
場上裝置（規格是 AbilityInstance）：`SpawnTormentor_Slow` → **`enemy.erebos_slowbuoy` 緩流浮標**、`SpawnTormentor_Attacker` → **`enemy.erebos_beambuoy` 聚光浮標**、`SpawnBlackhole_Instance` 的外觀 → **`enemy.erebos_vortex` 黑渦之核**（三者本作命名）。
首領房 `Room_Special_TheConsortOfNight_Boss`（池 `mpool_TheConsortOfNIght_Boss`）→ **`room.erebos_starcourt` 無晝星庭**（theme `erebosnight`，`params.specialBoss: "enemy.erebos"`）。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/zone_special_erebos.js` | 首領／三種裝置資料（數值與規格出處在註解）、無晝星庭、zh-TW 文字、行為驗證、素材綁定 |
| `src/sim/batches/zone_special_erebos.js` | AI：決策（凝視獨立擲骰＋招式鏈）、死亡中斷、白渦轉階時間軸、死亡；匯出 `MOVES`、`decide`、`canCast`、`startPhaseChange` |
| `src/sim/batches/zone_special_erebos_moves.js` | 招式（上）：弧列落星（普攻）、灼隕、遞進波紋、折境移位、退步星瀑；匯出 `atkPoints`、`teleportDestination`、`backStepPlan` |
| `src/sim/batches/zone_special_erebos_moves_b.js` | 招式（下）：穿域凝視（`gazeLane`）、雙式浮標（＋浮標 AI）、置域黑渦（`vortex`，白渦共用）、逆墜群域 |
| `src/sim/batches/zone_special_erebos_kit.js` | 充能（初始 0、minimumDelay、實例存活鎖冷卻、急速）、Unity 曲線、預測、Poisson 抽點、環帶預警／判定、持續物件、裝置生成／收回 |
| `src/render/zone_packs/zone_special_erebos.js` | 繪製器 `erebosGuideSprite`（64×84）、`erebosSlowBuoySprite`、`erebosBeamBuoySprite`、`erebosVortexSprite`（黑／白）、主題 `erebosnight`（星軌碑、星晶殘片） |
| `tests/zone_special_erebos.test.mjs` | 17 項（`node tests/run_all.mjs zone_special_erebos`），含轉階後 90 秒實戰 soak |

## 基礎數值與 AI

- 生命 13200、AD／AP 52、mana 100、護甲 0、移速 4.5、半徑 1.22、永久不可阻擋、人口 1；決策每 0.25 秒（dt＝0.25）。
- 決策在 `preUpdate` 跑（出招中也擲骰，因為凝視 alwaysCastImmediately 可以插在其他招中間）：
  1. 凝視（獨立 if）：`Random.value < 0.25×dt` → 生命 < 0.75 → 可施放。成功也繼續往下。
  2. 鏈（if／else-if，第一個成功就停）：已轉階＆黑渦 0.15 → 折境移位 0.25 → 退步星瀑 0.65（射程 13）→ 遞進波紋 0.35（射程 13）→ 雙式浮標 0.35（生命 < 0.9）→ 灼隕 0.15 → 已轉階＆逆墜群域 0.15（生命 < 0.4）→ 追擊／普攻。
  - 每個機率嚴格 <；短路順序照 C#（`_isPhaseChanged &&` 在擲骰前，所以轉階前不耗黑渦／逆墜的亂數；其餘先擲骰再看血量／可施放）。
- 充能：普攻、星瀑、凝視、浮標、黑渦、逆墜初始滿；灼隕、波紋、折境移位初始 0（先走冷卻）；波紋 minimumDelay 1。凝視、浮標、黑渦、逆墜、灼隕「實例存活鎖冷卻」（生成器／子體結束才開始算）。
- 普攻（追擊時）：射程 9 內且可用 → 弧列落星；否則走近到約 6.6 格。

## 招式對照

| 規格 | 函式 | 預警 | 數值 |
|---|---|---|---|
| At_Atk 弧列落星（普攻） | `atk` | 4 個圓 r3.5（各 1 秒，依序每 0.1 秒出現）holy | 施法 0.5／收 0.5、冷卻 4；弧心＝落點−dir×8，角度 50／25／0／−25；1×AP 光、擊退 2.25 |
| At_Meteor 灼隕 | `meteor` | 圓 r11.5（12 秒）heavy＋最後 0.25 秒落下的燃星 | 施法 1／收 1.35、冷卻 35（初始 0、落下才算）；選點＝8 秒預測（夾射程 20）；3×AP＋目標最大生命 15% 火、擊飛 3；字卡＋推鏡 |
| At_Ripple 遞進波紋 | `ripple` | 依序：圓 r2 → 環 4.5–6 → 9–11 → 14–16.7（放射矩形畫環）ink | 施法 0.5、冷卻 10（初始 0）；命中 1／2.25／3.75／5.5 秒；1.5×AP×(1＋0.25i)、擊退 2.5；轉階後 3 充能／補 3 |
| At_Teleport 折境移位 | `teleport` | 落點圓 r4.5（1.25 秒）；轉階後環 6.5–10（1 秒） | 施法 0.65、冷卻 15（初始 0）；四角規則（≤18）→ 最近敵人 8 格內反向 10 → 預設點；隱藏模型（仍可被打）、無碰撞 0.65；1×AP、擊退 2.5 |
| At_StarRain 退步星瀑 | `starRain` | 每發圓 r1.8（1 秒）＋飛行星彈 | 施法 0.6、冷卻 8；5 發／0.2（轉階 8 發／0.125）；≤8 格先退步 10（Yaw −90…75 掃最遠、可能走 3.5 橫偏曲線）；整數預測強度 0／1、偏移 Range(0,5)；1×AP、擊退 1.25 |
| At_Gaze 穿域凝視 | `gaze` → `gazeLane` | 60×3 光束矩形（4 秒）→ 持續光束範圍 | 不佔動作、冷卻 35（生成器結束才算）；3＋RoundToInt(特殊技能難度) 條、Poisson（間距 8、40×40）、角度 base＋Range(0.75,1.25)×(360/n)×i；首擊 2×AP 光（擊退 3.5，方向＝目標−中心）＋22 秒每 >0.35 秒 0.35×AP 光（沿線擊退 1）；字卡 |
| At_SpawnTormentor 雙式浮標 | `tormentor` | 緩流：圓 r4 持續 20 秒；聚光：每道光束矩形 9.5×0.7（1 秒） | 施法 1.5／收 1、冷卻 35；Random.value > 0.5 → 緩速型（等號攻擊型）；9 具、每 0.08；Poisson（間距 7、35×35、先試 5 個隨機點）。緩流：r4 內緩速 50%（殘留 0.85）。聚光：1.5 秒後啟用、冷卻 4、4 格內有人才射 3 道（間距 15°）、長度 1→9.5（0.8 秒）每人每道 0.75×AP 光；字卡 |
| At_SpawnBlackhole 置域黑渦（轉階後） | `blackhole` → `vortex` | 生成點 r3.5（2 秒）→ 末爆圓 r4（9 秒） | 冷卻 45（黑渦結束才算）；中心＋單位圓×Range(3,20)；吸引＝距離曲線×生命曲線（沒有半徑截斷）；r3.5 每 >0.1 秒 最大生命 7.5%×(0.5→1)；末爆 r4 最大生命 55%；字卡 |
| At_AntiGravity 逆墜群域（轉階後、<0.4） | `antiGravity` → `antiGravityChild` | 每圈 r7（2.5 秒）→ 落地 r7（3.15 秒）heavy | 冷卻 45；整段頻道 1＋11×0.08＋4.2＋2.5；11 圈（第一圈照規格的 xy 軸向落在南緣，見下）；捕捉：暈眩 3.15（浮空標記防重疊）；下降重新查範圍 2×AP、擊飛、暈眩 1；任一子體結束清全場標記；字卡 |

字卡：`fx.ult.erebosWhitehole`、`erebosReturn`、`erebosMeteor`、`erebosGaze`、`erebosTormentor`、`erebosBlackhole`、`erebosAntiGravity`。

## 死亡中斷與白渦轉階

- 轉階前（`_isPhaseChanged=false`）：`e.onFatal` 回傳 true（規格 Se_Mon_Ink_BossDeathInterrupt 致死鎖 1 血）。轉階後回傳 false → 正常死亡。
- 入口（`preUpdate`：生命嚴格 < 40%）：設旗標、下一 tick 生命設 40%、波紋 maxCharges／addedCharges 3（不重設冷卻）、護甲 +50、急速 15%（本作：冷卻 ÷1.15，假設）。
- 序列（全部用 `schedule`，world 時鐘；相對轉階開始）：
  - 0：銷毀首領的所有子實例（預警、持續物件、浮標、星彈、鎖住的冷卻解開）；無敵、不可選取、無碰撞；`startCutscene("erebos.phase", 3.5 秒)`，演出字卡 `enemy.erebos.phase`「白渦轉階」。
  - 2.5：隱藏模型。3.5：移到中心；八道凝視（外圈中心＋方向×22 指向下一外圈點／內圈 ×18.5 偶數縱向、奇數橫向，每 0.2 秒，duration 17.5）。
  - 7.6：白渦 14 秒（排斥曲線，tick 與末爆照黑渦；字卡＋推鏡）。10.6：6 顆墜星核心（`enemy.starseed`，半徑 13、每 60°、每 0.35；同步在 12.6 解除暈眩；依 j%6 套幻膚；summonerId＝首領）。
  - 21.6：現形、字卡「無晝回歸」、推鏡。26.6：結束（可被打、恢復決策，`drawFlags.phase=2`）。
- **本作設計**：電影運鏡只包「不能互動」的開場 3.5 秒（stagger 2.5＋消失 1）。全程 26.6 秒都鎖英雄會讓八道凝視、白渦、星核完全打不到人；之後是可閃躲的實戰（首領隱身無敵在中心）。

## 規格近似／假設

- 多邊形環帶（波紋三圈、折境移位強化段）以頂點最小／最大半徑的距離區間判定；預警用一圈放射矩形畫（areas.js 沒有環形）。
- 凝視 SphereCast 以 60×3 矩形近似（兩端半圓忽略）。光束的「掃描段起點＝max(長度−10,0)」照規格保留。
- 退步星瀑的 Bezier 橫偏以正弦弧近似；LinearSweep 以每 0.25 格試走近似；位移不穿進障礙。
- 折境移位隱藏模型時仍可被打（規格沒有整段無敵）；GetValidAgentDestination_Closest 近似為「夾在房間內，落在障礙就回中心」。
- 逆墜群域 initialPoints 照規格取 `Vector2(result.x, result.y)`（y 是高度），第一圈落在「英雄的 x、場地南緣」——規格明說要保留為整合驗證項。浮空只做暈眩＋`boss.mark`，不升高座標（規格也沒位移）。
- 百分比傷害（黑渦、灼隕的最大生命部分）以魔法傷害計（吃護甲；規格 SourceType.Default）。AP 招式＝魔法。
- 星核的 Daze 用暈眩近似（先暈再套幻膚的不可阻擋）；幻膚順序用內容登錄順序（規格 DewResources.FindAllByType 的順序未知）。
- 場地中心 (25,25)、半徑 22、房間 50×50（規格沒收錄場地圓；依四角 ±22、抽點區 40×40 推定）。
- 浮標與黑渦之核做成「打不到、沒有碰撞、不給經驗」的敵方裝置實體（收回不走 killEntity，連同它們的預警一起收）；傷害用首領 AP。
- 套了「聖庇」幻膚的星核會庇護其他非首領敵人（mirage_skin.js 的 sanctify 不排除裝置；裝置本來就打不到，無實際影響；首領被排除）。

## 沒做完／原因

- **入口流程（暮星織者介入）**：需要主線與風桅群島包配合（見下方掛點）；本包只提供首領房與首領。
- **RoomMod_GazeOfErebos**（房間修飾器版凝視：(最大生命＋護盾)×比例的傷害、不綁施放者死亡）：屬於房間修飾器批次，`gazeLane` 目前沒有 roomModifier 模式。
- 預熱（ContributeMonsterPrewarm）不適用本作。

## 主線需要加的掛點（共用檔）

1. **事件與任務**（`src/run/run.js`／`src/run/session.js`、房間修飾器批次）：規格 `RoomMod_TheConsortOfNight_Raven` 在房間放 `Shrine_TheConsortOfNight`（渡鴉祭壇，不需清房、放在最後區段、使用後移除修飾器）；使用 → 找／建 `Ge_TheConsortOfNight` 計數＋1（第 1 次開始 `Quest_TheConsortOfNight`，其他節點加 `_Raven_Marker`）。計數 ≥ 3（countForAction）時殺光房內怪物、清房、開 `Shrine_TheConsortOfNight_Rift`（通往下一區）、聊天提示。任務：旅行進出口首領房時計數 ≠ 3 → 計數歸零、任務失敗；區域旅行開始銷毀 Ge。建議 run 狀態 `run.flags.consortOfNight = { count, countForAction: 3 }`，進首領房時把 `erebosEnabled` 傳給 world（例 `world.flags.erebosEnabled`）。ExitBoss 節點載入時若已達條件加房間告示 `Special_TheConsortOfNight_Warning`。
2. **暮星織者介入**（風桅群島包 `src/sim/batches/zone_sky_boss.js` 的 `skyNyx`，由 sky 代理或主線加）：`world.flags.erebosEnabled` 時，Nyx 生命嚴格 < 0.51 → 移除其轉階、Intrude 狀態（無敵、無碰撞、不可選取、Daze 30）、下一 tick 生命設 50%；1 秒後 `startCutscene` 8 秒；之後在 Sky_BossRoomCenter 建吸引黑洞（先 r6 擊退 8／0.25，1.5 秒後開始拉，曲線正規化 20 秒），英雄進入半徑 6 → 1 秒後設 `world.flags.sidetrack = { roomId: "room.erebos_starcourt" }`。Nyx 的死亡中斷（致死鎖 1）在 Erebos 啟用時也要有。
3. **session 載入特殊房**（`src/run/session.js`）：讀 `world.flags.sidetrack` → 建 world：`roomId: "room.erebos_starcourt"`、`nodeType: "boss"`、`encounter: { kind: "boss", boss: room.params.specialBoss, scale: <當區首領倍率>, initialDelay: 1 }`（規格 spawn_TheConsortOfNight_Boss）。清房後照原本的區域出口流程（規格是支線房，Nyx 那場戰鬥視為結束）。
4. **獨特獎勵**（`src/run/session.js` 首領魂流程）：首領死亡時 `world.flags.uniqueBossReward = { contentId: "enemy.erebos", reward: "essence.last_starlight", chance: 1, x, y }`。規格 BOSS_POOL_RULES：Shrine_BossSoul 的獨特獎勵一般機率 0.1、isHiddenBoss=true 時 1 → 首領魂祭壇給「殘星守望」（Gem_U_LastStarlight）。首領魂照一般流程（規格沒有 skipBossSoulFlow）。
5. **機器人**（`src/bot/autopilot.js:149`）：選目標時請加 `e.hittable` 過濾，否則會去追打不到的浮標／黑渦之核。
6. full_run 回放：本包沒有放進任何區域的房間池或刷怪表。已驗證：把本包內容暫時換成空的，`replay`（6 項）與 `assets`（1 項）的失敗完全一樣 → 失敗來自其他代理同時在改（未跑 `npm run goldens`）。
7. **CLAUDE.md 檔案地圖**：補上 `src/content/batches/zone_special_erebos.js`、`src/sim/batches/zone_special_erebos*.js`（AI、moves、moves_b、kit）、`src/render/zone_packs/zone_special_erebos.js`、`docs/zones/special_erebos.md`。
8. （可選）`src/sim/areas.js`＋`src/render/vfx.js` 加環形 shape（`{ kind: "ring", x, y, inner, outer }`）：目前環帶預警用一圈放射矩形代畫、判定在本包手算。
