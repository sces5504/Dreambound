# 熔脊（Zone_LavaLand）區域包交接（2026-11-29）

規格：`game_spec_pack/portable/LAVA_*.md`、`lava_enemy_parameters.json`、`BOSS_INFERNUS.md`、`boss_batch8_parameters.json`、
`art/LAVA_ENEMY_ART.md`、`art/BOSS_BATCH8_ART.md`、`art/zone_briefs.json`、`catalogs/zones.json`、`room_encounter_index.json`、
`behavior/csharp/AbilityTrigger.cs`（startCharges／lockCooldownUntilKilled 語義）、`assets/by_type/LavaLand_Lava.json`。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/zone_lavaland.js` | 5 敵人＋首領資料、8 房間、區域 `zone.kilnridge`、zh-TW 文字、行為驗證、素材綁定 |
| `src/sim/batches/zone_lavaland.js` | enemyAi 總表 |
| `src/sim/batches/zone_lavaland_common.js` | 敵方時鐘延遲 `later`、充能式冷卻 `charges`、火焰地面 `fireGround`、撞牆擊退 `wallStun`、位移 `dashPhase` |
| `src/sim/batches/zone_lavaland_enemies.js` | 狼、蛛、重拳、行者、立柱 AI（＋立柱發射 `pillarFire`） |
| `src/sim/batches/zone_lavaland_boss.js` | 首領赤燼泰坦 AI（pool 0／pool 1） |
| `src/render/zone_packs/zone_lavaland.js` | painters／themes 總表 |
| `src/render/zone_packs/zone_lavaland_sprites.js` | 6 個繪製器（敵人 30–60 px、首領 84×96） |
| `src/render/zone_packs/zone_lavaland_theme.js` | 主題 `lavaland`：地面色、邊界玄武岩崖（paintCanopy）、8 種場景物件 |
| `tests/zone_lavaland.test.mjs` | 16 項測試 |

## 對照（規格類名 → 本作 id／原創名）

| 規格 | id | 名稱 | behavior |
|---|---|---|---|
| Mon_LavaLand_FireElemental（enemy.0034） | enemy.cinderwalker | 裂焰行者 | lavaElemental |
| Mon_LavaLand_InfernoSpider（0035） | enemy.riftspider | 赤縫伏蛛 | lavaSpider |
| Mon_LavaLand_InfernusPillar（0036） | enemy.lava_pillar | 熔脈立柱 | lavaPillar |
| Mon_LavaLand_Magmadon（0037） | enemy.forgefist | 赤爐重拳 | lavaMagmadon |
| Mon_LavaLand_SuperheatedWolf（0038） | enemy.scorchtracker | 燎痕追跡者 | lavaWolf |
| Mon_LavaLand_BossInfernus（0033） | enemy.cinder_titan | 赤燼泰坦（字卡副標：熔脊的炎冠巨王） | lavaInfernus |
| Mon_Forest_Scarab（0019，刷怪池） | enemy.buttonback（既有） | 鈕甲 | — |
| Zone_LavaLand（zone.0001） | zone.kilnridge | 熔脊 | branchingMap，tier 1、specOrder 1 |

名稱用 portable 契約的名字（同靛痕庭）。房間：冷窯（起點）、玄武階／熔渣岔口／噴口庭／燼原／黑曜門（戰鬥）、鉤燈驛（商人）、破爐環（首領）。

## 一般敵人重點

- 裂焰行者：普攻 1.7 秒火痕（矩形 1.5×13）→ 1 秒後末端 r2.5 爆燃（兩段獨立）、緩速 30%；地點爆炸 r3＋3.6 秒火池（0.1×AP/0.5 秒、緩速 50%）；50% 後撤（充能 2、冷卻 12、間隔 3）；生命 ≤ 35% 移形自爆（護盾＝缺失生命×0.3、身後 1.5、3 秒預警 r5、爆前被殺取消）。小頭目：爆炸冷卻×0.5、不自爆、收招 0.25、攻速 +50%。
- 赤縫伏蛛：不在近身範圍就熔彈（速 13.5、20 格、撞牆消散）；25% 跳到目標距離＋1 再加 r3 偏移；前衝咬 4 格。小頭目：三發 ±15°、射程 +5、攻速 +15%。
- 赤爐重拳：永久不可阻擋；普攻五發落彈（純演出，−30…+30°）＋扇形 1×AP（4 格內 ×1.5）；環爆 r5.5 1.6×AP → 四向落彈（飛 1.4 秒、落點預警）→ r2 1×AP ＋ 4 秒火池。
- 燎痕追跡者：受傷後每次決策 20% 自爆（跟著狼走的 r5 預警、2 秒、最後 0.2 秒發呆、3×AP 火、然後死亡）；0.1–0.35 秒後半徑 6 內同型狼全部「立即自爆」（略過機率／血量／射程，仍須就緒）。小頭目：移速／攻速 +30%。
- 熔脈立柱：人口 0、不可阻擋、不會動（每 tick 釘回原位）；首領存活時每 0.6 秒（嚴格超過）朝首領射追蹤能量彈（純表現，規格衍生類沒有傷害函式）。

## 首領招式與相位對照

選池：普通／簡單＝pool 0，困難／夢魘（`scale.hardBoss`）＝pool 1。每 0.25 秒依序擲骰（≤ 機率×0.25 通過，含等號）、就緒、有施放範圍才檢查射程、生命條件嚴格在區間內。
開場在冷卻（startCharges 0）：踐踏、跳躍、火柱爆發。冷卻鎖（施放後到招式結束才開始算冷卻）：無敵柱、火柱爆發。

| 池 | 招式 | 條件 | 內容 |
|---|---|---|---|
| 0 普攻 | 重拳 titanPunch | 射程 7 | 0.8 秒扇形（近似 r7.2、半角 62°）0.92×AD 火 → 撞牆擊退 |
| 0 | 無敵柱 titanShield | 生命 < 66.7% | 無敵＋柱子 clamp(2+1,3,5)−(特殊倍率<0.9 ? 1:0)（普通 2、夢魘 3），柱子全倒才解除；第一次有 2 秒多的運鏡 |
| 0 | 噴火 titanBreath | 生命 < 33.3%、射程 12 | 1.3 秒預警 → 4.8 秒 32 道火流追蹤轉向（60→120°/秒），半徑 0.4→1.8、1×AP 火 DoT（0.125 秒限流）→ 發呆 1 |
| 0/1 | 踐踏 titanStomp | 射程 13.5 | r4.75 0.8×AD＋暈眩 0.75 → 9 向或前 5 向 × 6 波噴發（0.7 秒預警、1.5×AP 火、擊退 4.25、同目標 1.5 秒限流） |
| 0/1 | 跳躍 titanJump | — | 升空無敵隱身 → r4 預警 1 秒 → 落地 2×AP＋暈眩 1（camera.cue）→ 25 隕石（pool 1：50% 改咆哮 7 環彈） |
| 1 普攻 | 強化重拳 titanAltPunch | 射程 8、充能 2 | 0.65 秒扇環（近似矩形）1×AD 火、擊飛 → 撞牆擊退（施放者→受害者、+2） |
| 1 | 火柱爆發 titanBomb | 生命 < 60% | 1.75 秒 r7 3.5×AD 火（撞牆加倍）→ 12+round(倍率×3) 根火柱（2 秒預警 2.3×AP、之後 20 秒每 0.4 秒 0.4×AP）（camera.cue） |
| 1 | 橫掃 titanSwipe | 機率 0 | 只在突進命中後出現：r6 2×AD 火 → 撞牆擊退 |
| 1 | 突進 titanDash | 機率 0.6、射程 10、充能 2 | 0.75 秒 4×12 預警 → 原地判定 2×AD 火（撞牆 ×1.5、+4）→ 衝 10 格 → 命中接橫掃 |

撞牆擊退：距離 6×max(0.25, 特殊倍率)（普通 1.5、困難 3、夢魘 6）、速度 25；撞到牆／障礙停下並受 0.7×AP、暈眩 0.5。命中時英雄剛拿到 0.3 秒受擊無敵，撞牆時（不是迴避無敵）先清掉，否則撞牆傷害永遠被吞。

規格沒有過場的首領：登場用 encounter.js 預設運鏡（`params.intro.seconds` 3.4）；無敵柱第一次施放用 `startCutscene`（看首領 → 逐一看柱子 → 回英雄，在前搖結束、柱子升起時開始，不影響判定）；落地、火柱爆發、護盾破碎、咆哮用 `camera.cue`。護盾中首領身邊有金色圈（visualOnly 預警圈跟隨）、光暈變亮（`ai.phase2`）、立柱的能量彈持續流向首領。

## 假設（規格沒寫或引擎做不到）

- 多邊形判定以扇形／矩形近似（各招註解）。
- 本作沒有可走的熔岩地形：規格 `LavaLand_Lava`（站上去每 0.25 秒受 3% 最大生命火焰傷害、每層 ×1.025）未實作；熔岩畫成不可走的熔溝地標 `lavaTrench`；裂焰行者的「熔岩分支」與火焰地面的「落在熔岩上就銷毀」略過。
- 火焰地面的畫面：用 visualOnly 的橘色預警圈（`fireGround`，source=null 不隨施放者消失）；判定每 interval 由敵方時鐘計時。
- 踐踏「貼地高度差 > 2 停用方向」改為「出房間或撞進障礙就停用」。
- 柱位（規格柱位置管理器）＝首領房 `params.pillarSpots` 6 點；火柱落點的「場地半徑」＝房間短邊一半 −1.5。
- 咆哮環彈銷毀時清除共用限流記錄（規格）未做。
- 小頭目候選：赤縫伏蛛、燎痕追跡者、裂焰行者、赤爐重拳（規格：房間刷怪池裡實作 ISpawnableAsMiniBoss 的怪，`mpool_LavaLand_Default` 含燎痕追跡者）。
  2026-12-01 改：以前以為規格沒寫候選、把燎痕追跡者排除（牠當小頭目也會自爆、等於白送獎勵）；使用者要求小頭目照規格做，所以加回來——規格的小頭目狼就是會自爆。
- 燎痕追跡者自爆的規格冷卻是正無窮，資料寫成 `once: true`（圖鑑才不會顯示「Infinity 秒」）。
- 被打斷保護：暈眩／幻膚破盾會直接清掉 `e.action`（不跑 onEnd），各 AI 的 preUpdate 會在沒有動作時復原隱身、穿透、跳躍高度、不可選取；自爆預警被取消就結束自爆流程。
- 本作英雄受擊後 0.3 秒無敵，噴火 0.125 秒限流實際上被這個上限蓋過（不繞過）。
- 自訂事件（`lava.ground`、`lava.chain`、`lava.shield`、`lava.shieldBreak`、`lava.breath`、`lava.roar`）目前沒有特效，留給 event_fx 接。

## 沒做完／需要主線改共用檔

1. **首領獨特掉落**：規格 Gem_U_EternalFlame＝`essence.undying_flame`（已存在），但 `run.js` 的 bossDrop 只會掉 `kind:"skill"`。建議 bossDrop 支援 `{ id, kind, chance }`，之後把 `zone.kilnridge.params.bossDrop` 設成 `{ id: "essence.undying_flame", kind: "essence", chance: 0.1 }`。
2. **branchingMap 驗證要求 `params.order`**：已填 11 通過驗證，但舊存檔（沒有 zonePlan）的 `zoneOrder` 會把本區接在靛痕庭後面。建議 order 改成選填、或 zoneOrder 只取舊區。
3. **機器人**：`src/bot/autopilot.js` 永遠先打首領，護盾中打不動也不去打立柱，種子 16 會一直耗到死在首領房，所以 `flow › 首領勝利進入結算` 失敗（種子 16 現在走 暮穗林→熔脊→風桅群島→寂鐘原）。
   在 scratchpad 試過改機器人（不改共用檔）：首領優先與最近敵人都跳過 `invulnUntil > tick` 的目標、全都無敵時退回打首領 → 機器人約 10 秒清掉兩根柱子，把首領打到 1193/14289 才死（6 級、563 生命；主要吃踐踏噴發 312、隕石 104）。也就是目標選擇修好後這場打得贏但很緊；種子 3 同樣死在首領房。
   建議主線把 autopilot 的目標選擇改成：`enemies.find((e) => e.boss && !(e.invulnUntil > world.tick))`，最近敵人迴圈也跳過無敵者，最後 `target ??= boss ?? enemies[0]`。
4. **主題缺的掛點**（共用畫面寫死森林）：綠色草叢（draw_world drawTufts）、螢火蟲／飄葉／光柱（ambient.js）、發光菇與陽光光池（ground.js）會出現在熔脊房間。建議主題加 `tufts`、`ambientParticles`、`sunPools: false`、`mushrooms: false` 欄位。
5. **draw_world 主題物件的影子**：`themeProp` 路徑對矩形地標把影子畫在左上角（應該在佔地中央），熔溝左上會有一塊淡影。
6. **熔岩地形**：要做規格的可走熔岩需要房間層級的地形 tick（傷害）與地面繪製掛點。
7. CLAUDE.md 檔案地圖、docs/PROGRESS.md 要列入本區檔案（共用檔，未改）。

## 沒在瀏覽器看過（不能用畫面驗證）

- 火池用預警圈畫：到期前外框會閃白；火柱爆發時同時有十幾個火池，每個預警圈在 lighting.js 都會加一盞紅光，可能偏亮。
- 首領 84×96 的大小與火冠發光、熔溝在環境光下的亮度、邊界玄武岩崖的覆蓋感、各敵人姿勢的辨識度，都只用 PNG 預覽（放大）看過。

## 測試

`node tests/run_all.mjs zone_lavaland`：數值、區域／planZones（第二層）、首領 pool 0（柱子數、護盾、解除、噴火）、pool 1（強化重拳、突進、火柱爆發）、撞牆擊退（牆邊有傷害與暈眩、空地沒有）、噴發限流（兩波都蓋到只中一次）、狼連鎖自爆、行者移形自爆與取消、小頭目四種、幻膚＋打斷後狀態復原、同種子重播、繪製器／主題、四種敵人各 20 秒出招並打到英雄。
預期失敗（不是本包能修的）：`replay`／`assets` 的回放基準（新 tier-1 區域改變路線）、`flow › 首領勝利`（見上 3）。
