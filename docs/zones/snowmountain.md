# 霜燧峰（Zone_SnowMountain，zone.0004，tier 1）交接

日期：2026-11-29。這個區域包照 `docs/ZONE_PACK_GUIDE.md` 製作，只改自己的檔案。

> **注意**：機器人局走到霜燧峰時，在抽樣的 seed 4／5／6 都輸給凜冬獵王，主要死因是空襲的追人劍和旋風。所以主線重生基準後，路線若經過霜燧峰，仍不會出現勝利局，需要調整機器人或平衡（規格數值照抄）。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/zone_snowmountain.js` | 6 個敵人（5 一般＋首領）、7 間房、區域定義、zh-TW 文字、行為驗證、素材綁定 |
| `src/sim/batches/zone_snowmountain.js` | enemyAi 表（合併下面兩檔） |
| `src/sim/batches/zone_snowmountain_enemies.js` | 一般敵人 AI：`snowIceDancer`、`snowShards`、`snowScavenger`、`snowWolf`、`snowViking`；共用小工具（timeline 階段、傷害包、房間隨機點、移動預警同步） |
| `src/sim/batches/zone_snowmountain_boss.js` | 首領 `snowSkoll`（凜冬獵王）：兩個招式池、登場吼叫、捕捉 `capture()` |
| `src/render/zone_packs/zone_snowmountain.js` | 主題 `snowmountain`：地面色、積雪雪松樹冠、場景物件；繪製器表 |
| `src/render/zone_packs/zone_snowmountain_sprites.js` | 6 個敵人／首領的像素繪製器 |
| `tests/zone_snowmountain.test.mjs` | 19 個測試，涵蓋：區域資料、planZones、規格數值；5 種敵人各 20 秒出招並命中；首領每招直接施放都命中且之後正常現身；招式池的生命門檻與難度；登場吼叫與 onBossSpawn 掛點；Swipe 許可；斜向冰斬充能；正面減傷；慢行撲擊；捕捉；小頭目；繪製器 |

## 規格類名 → 本作

| 規格 | 本作 id | 原創名（art 文件） | behavior | painter |
|---|---|---|---|---|
| Mon_SnowMountain_IceElemental（enemy.0050） | `enemy.rimedancer` | 冰棱舞者 | `snowIceDancer` | `snowRimedancer` |
| Mon_SnowMountain_LivingShards（enemy.0051） | `enemy.driftshard` | 遊離晶簇（次級怪） | `snowShards` | `snowDriftshard` |
| Mon_SnowMountain_Scavenger（enemy.0052） | `enemy.notchaxe` | 裂牙斧客 | `snowScavenger` | `snowNotchaxe` |
| Mon_SnowMountain_SnowWolf（enemy.0053） | `enemy.rimestalker` | 霜徑獵手 | `snowWolf` | `snowRimestalker` |
| Mon_SnowMountain_VikingWarrior（enemy.0054） | `enemy.northoath` | 北境鐵誓 | `snowViking` | `snowNorthoath` |
| Mon_SnowMountain_BossSkoll（enemy.0049） | `enemy.winterking` | 凜冬獵王（外觀：霜牙巨狼） | `snowSkoll` | `snowWinterking` |
| Zone_SnowMountain（zone.0004） | `zone.frostflint` | 霜燧峰 | `branchingMap` | — |

房間都用主題 `snowmountain`，房名是本作命名，地標照 zone_briefs 擺放：
- 起點：`room.snow_windbreak` 避風石牆（矮石避風牆）
- 戰鬥：`room.snow_ridge` 霜脊、`room.snow_crevasse` 冰隙、`room.snow_icefall` 冰瀑坡、`room.snow_pass` 雪隘
- 商人：`room.snow_tent` 暖布帳（暖布包）
- 首領：`room.snow_crown` 冰岩冠，46×38，四角冰岩冠，四周懸浮冰劍（規格 `SnowMountain_SwordsAnimator`）

規格房間的場景幾何沒有提取，房間配置是本作設計。

區域定義的數值與來源：
- 22 節點、2 商人（catalogs/zones.json）。
- 刷怪照 `spawn_SnowMountain_Default`：波數 2–3、人口 2.5–3.5、下一波門檻 1–3、逾時 6–10，加上規格敵人池與 minCleared。首領房照 `spawn_SnowMountain_Boss`：initialDelay 0.25。
- 小頭目候選是 C# 中實作 `ISpawnableAsMiniBoss` 的冰棱舞者、裂牙斧客、霜徑獵手。
- `order: 12` 只是為了通過 branchingMap 驗證，並給沒有 zonePlan 的舊存檔用（礦潮穴是 10）。

## 一般敵人（portable/SNOW_*.md、snow_enemy_parameters.json）

**冰棱舞者**（生命 435）
- 普攻：前方 2.2 處圓 r1.3，1.1×AD，20% 帶寒冷。
- 雙揮：機率 0.25/秒，引導 0.7。兩揮間隔 0.6／0.45；每揮先判定扇形（五邊形近似為 r5.5、半角 40°），1×AP，再前衝 4 格。第二揮的預警會跟著前衝移動。
- 破冰：引導 0.8。前方圓 r2.75，1×AD，擊飛 1.5。之後 0.22 秒起沿 5+2.3i 依序 5 個子爆炸，每個圓 r1.5、0.7×AD，命中者往施放者方向拖 3.5 格。
- 小頭目：普攻射程改 9，每次普攻帶一串子爆炸（間隔 0.15）。

**遊離晶簇**（生命 80，次級怪）
- 普攻：點選目標位置（射程 5），1 秒後圓 r1.2，1×AP 寒冷。
- 普攻冷卻中跑位 2–4 秒：遠離目標 ±45°、距離 5，每 >1 秒重選一次；目標超過 12 就停。

**裂牙斧客**（生命 250）
- 普攻：矩形 1.25×3，1×AD。
- 每次決策先抽 <0.175：投擲就緒、在射程 20 內、不在普攻射程時擲斧（速 11、r0.75、1×AP）。沒擲才抽 <0.5 跳躍，落點夾在 5–5.4 格，落地恍惚 0.2。
- 小頭目：跳躍冷卻 0.65，而且必跳。

**霜徑獵手**（生命 209）
- 慢行：距離在 [6,9]（含端點）時發動，4.5 秒、自身緩速 60%。引導中、距離超出範圍或時間到就結束。結束時重置撲擊冷卻、加速 40%（3 秒線性衰減），目標在射程內就以預測方向直接撲擊。
- 撲擊：引導 0.65，0.4 秒前衝 5.5，身前矩形每個目標判定一次，1.5×AP。
- 普攻：0.8×AD。
- 小頭目：撲擊冷卻 ×0.35、射程 ×2、距離 ×1.5。

**北境鐵誓**（生命 530，AP 58，永久不可阻擋）
- 正面減傷 60%：用 `incomingMods` 實作。下列三項點積任一嚴格大於 0 就減傷：英雄位置、傷害方向的反向、傷害來源位置。引導中不減傷，持續傷害也不減。減傷時發 `block` 事件。
- 重擊：引導 1，矩形 4.5×5.5（前移 2），0.95×AD 寒冷。命中時暈眩 0.8、收招改 0.5、重置召劍冷卻。
- 召劍：射程 10，落點預警 1.5 秒＋0.1 秒，圓 r2.8，1×AP，70% 寒冷。
- 規格的舊投盾沒有啟用入口，沒做。

## 首領凜冬獵王（BOSS_SKOLL.md＋SKOLL_*.md、boss_batch8_parameters.json、Mon_SnowMountain_BossSkoll.cs）

基本數值：生命 9200、AD／AP 45、移速 4.4、半徑 0.85、人口 3、永久不可阻擋，每 0.25 秒決策一次。沒有相位，強招靠生命門檻解鎖（規格）。

| 順序 | pool 0（普通） | pool 1（困難／夢魘，`scale.hardBoss`） |
|---|---|---|
| 1 | Swipe（只走許可，不擲骰） | Swipe（同左） |
| 2 | 冰刃陣 `auraBlade` 0.4 | 斜向冰斬 `auraSlice` 0.45 |
| 3 | 召劍 `summonSword` 0.3 | 冰箭柱 `summonArrow` 0.35 |
| 4 | 空襲 `deathFromAbove` 1（生命 < 2/3） | 側向連爆 `auraExplosion` 0.4（生命 < 0.4444） |
| 5 | 旋風 `whirlwind` 1（生命 < 1/3） | 八相冰刃雨 `auraBladeRain` 1（生命 < 0.66667） |
| 沒選到招 | 追擊＋普攻 `attack` | 追擊＋同一個普攻（兩池 attackTriggerPrefab 都是空的） |

選招規則照規格 PoolAIUpdate（Monster.cs）：先抽 value，大於「機率×0.25」就跳過；再看冷卻、AI 射程、生命條件（嚴格大於下限、嚴格小於上限）。castMethod 是 None 的招（空襲、旋風、冰刃雨）不檢查 AI 射程，資料只留 `aiRadius` 作紀錄。

各招內容：
- **普攻**：衝到「距離 −2.5」處，不足 5 延長到 5（原距離不足 2.5 會反向），速度 30。準備 0.5 秒，期間預測目標角度，預警固定在原位與原方向。0.05 秒後判定（六點多邊形近似為 1.4×5.3），1.3×AD 寒冷，擊飛 1.5，擊退 2.5。之後抽 <0.7×(0.5＋特殊招式倍率×0.5)：成功就恍惚 0.25 並允許 Swipe（`allowSwipeTimeout` 0.8 秒內）；失敗就恍惚 0.6。
- **Swipe**：引導 0.7，大扇面（近似 r8、半角 65°），1.56×AD 寒冷。
- **冰刃陣**：8 道 23×2.25 地面橫刃，每道間隔 0.05 秒、1 秒後判定，2.5×AP 無元素，擊飛 1。第 1 道落在英雄位置，第 8 道落在預測點，其餘落在房間隨機點。
- **召劍**：預測 1.2 秒後的位置（射程 16），1 秒後圓 r3.3，1.65×AD 寒冷。
- **空襲**：
  - 升空後隱去：無敵、不可選取、不畫。
  - 劍雨：3 波圖案劍，圖案照規格 patterns 起始索引輪替，並保留那次沒用到的旋轉亂數；接著 2 波追人劍（英雄位置＋球面 ×3.5）。單人共 20 把，每把間隔 0.1，每波後等 0.8。
  - 再等 1.5 秒，落點預警出現在英雄附近 5 格內，1.85 秒間以速 4 追最近的英雄。落點有準星（`boss.mark` 跟著隱身的首領），預警圈每 0.25 秒更新一次位置。
  - 落地：圓 r4.5，1.65×AD 寒冷，擊飛 2、暈眩 1.5；之後恍惚 1，並重置旋風冷卻。
- **旋風**：引導 0.95（原地畫出 r4.35 預警），之後 4 秒追著英雄移動（旋轉中不再畫跟隨圈，見下方共用檔第 3 點）。每隔嚴格大於 0.25 秒判定一次圓 r4.35，0.75×AP 寒冷，可重複命中；最後恍惚 1。
- **斜向冰斬**：2 格充能、每格冷卻 12，兩次施放至少隔 3.5 秒（`_minimumDelay`，AbilityTrigger.SetMinimumDelay）。在目標點放 23×2.5 寬斬，方向是面向加上 `Random.Range(45, −45)`（保留參數順序），預警 0.7 秒。3×AP 寒冷，沿「首領→落點」方向擊退 2。
- **冰箭柱**：5 柱，每 0.25 秒一根，第 1 根落在預測點。預警 1.35 秒，再 0.15 秒後圓 r5.5，4×AP 寒冷。之後 8 秒 r4.5 冰圈，每目標每 ≥0.5 秒受 0.7×AP，所有柱共用這個限流（記在英雄 `skollArrowAt`，最後一柱結束時清除）。首擊後隔一幀才開始跳傷。冰圈有寫進 `world.hazards`。
- **側向連爆**：引導 1.45，中線 3.8×60，4×AP。0.55 秒後出 5 組左右側刃（距 3/6/9/12/15，每組間隔 0.15，每組重讀首領 right），每份 1 秒後 2.25×45，2.7×AP；最後恍惚 1.75。
- **八相冰刃雨**：
  - 冷卻在施放結束後才開始算（lockCooldownUntilKilled，AbilityTrigger 在實例存活期間鎖住冷卻）。
  - 隱去後跑 8 相，刃數 4/5/8/8/12/15/15/25，共 92 刃。
  - 非末相：先固定本相目標點，依 phase%4 選圖案：0 橫列、1 直列、2 每刃 ±45°、3 環形距 3。
  - 末相：首刃在英雄、末刃在預測點、其餘隨機，延遲 ×2（1.8 秒）。
  - 之後等 3.5 秒，再走追蹤落點，落地用空襲的 Land，恍惚 1.5。
- **捕捉**：兩池都沒有（規格），所以只匯出 `capture(world, e)`，有測試。引導 0.25＋0.05，弧形（近似 r7、半角 40°），1×AD 寒冷，擊飛 3。命中後抽 0.5–1 格與 0.75–1 秒，把目標拖到首領身前（照規格的等號分支）。

**登場吼叫**：規格是生成後等 spawnDuration 1＋cutSceneAnimationDelay 1.55＝2.55 秒，若仍在過場就播吼叫並恍惚動畫長度。
- 本作的登場過場用 `params.intro`，只改長度為 3.4 秒；鏡頭用 encounter 的預設（推近首領 → 拉回英雄），字卡副標是 `enemy.winterking.title`。
- 過場中 AI 不跑，所以吼叫放在 AI 恢復的第一刻：`camera.cue` 推鏡、`boss.land` 震波、吼叫姿勢（charge）恍惚 2.2 秒。2.2 秒是假設，規格的動畫長度沒有提取。
- **與規格的差異**：BOSS_SKOLL.md 要求保留這段封鎖的起點與長度。沒有掛點時，吼叫大約在生成後 4.1 秒（過場 3.4＋恢復 0.7）才開始，不是 2.55 秒。
- AI 另外匯出 `onBossSpawn(world, e)`：encounter 若在生成首領後呼叫它，就會照規格在 2.55 秒、過場中吼叫，並把過場延長到吼完。

**運鏡**：大招期間不用 `startCutscene`，因為會鎖英雄並暫停 AI，打亂判定時序；改用 `camera.cue` 推拉鏡頭（升空拉遠、落地推近、冰刃雨末相拉遠），也發 `boss.ultimate` 字幕：fx.ult.skollDeathFromAbove／skollBladeRain／skollWhirlwind。

## 畫面

**繪製器**：全部面向右畫。姿勢靠動作階段名對應：windup＝蓄力或預警、charge＝吼叫／升空／召喚、dash＝衝刺／撲擊／旋風。
- 冰棱舞者：半透明冰體、菱形頭、深藍核心、貼地旋渦、雙弧刃（蓄力時交叉舉起）。
- 遊離晶簇：5 枚冰片繞空心旋轉，攻擊時收緊並發光。
- 裂牙斧客：駝背、兜帽遮臉、大缺口斧（舉斧、蹬地）。
- 霜徑獵手：長腿低首的灰白狼（後腿下沉、撲擊伸展）。
- 北境鐵誓：矮壯，深鐵藍圓角大盾刻霜白菱紋，蓄力時盾紋亮起。
- 凜冬獵王：92×64 的冰白巨狼，背脊鋸齒鬃毛、肩頸冰晶、冰爪。吼叫時昂首張口吐寒光，蓄力時抬前爪。

**主題 snowmountain**：
- 地面：牆外與空地外是藍灰岩雪，空地與走道是低對比的壓實雪。另外撒雪粒閃光、石脊碎片、小冰晶。
- 樹冠換成積雪雪松（`paintCanopy`），邊界的大樹冠畫成 2–3 棵一叢。
- 場景物件：雪松樹幹、積雪岩、矮石避風牆 `snowWall`、冰晶簇 `frostSpire`、冰岩冠 `iceCrown`、暖布包 `warmBundle`、懸浮冰劍 `iceSword`。
- 環境光：冷藍 rgb(90,102,130)，首領房 rgb(78,86,120)。

## 假設與簡化

- 多邊形判定用扇形或矩形近似，各招註解都有寫。冰刃陣的地形高度檢查省略，因為本作房間是平的。
- 規格中 0 延遲的子爆炸（破冰、小頭目追加串），改成施放當下就畫預警，命中時刻不變，方便判讀。
- 規格的 Swipe 會連送兩次施放要求，但只有一格充能，第二次會失效，所以本作只揮一次。
- 斜向冰斬的 `_minimumDelay 3.5` 意義不明，沒有套用。
- 「視覺擊飛」照本作 DAMAGE_RULES 當成短暫暈眩（擊飛強度沿用規格）。冰箭柱首擊的「大擊飛」沒給強度，假設 2。
- 擊退只在規格 `doKnockback` 開啟時給（DamageInstance.cs）：北境鐵誓普攻、首領普攻、Swipe、側向連爆首擊。另外雙揮、斜向冰斬、冰箭柱有自己的擊退欄位。其他招的資料雖然有 1.25 的 knockbackSettings，但不生效。
- 從天而降或遠處地面的判定（召劍、冰刃、冰箭柱、斜向冰斬、側向連爆、落地、晶簇冰爆、子爆炸）標成 `unblockable`，照森林首領的慣例無法格擋，只能迴避。
- 首領房比原作小，所以 23 長的刃、45 與 60 長的線都會延伸到房間外。

## 沒做完／需要改共用檔

1. **首領獨特獎勵**：Gem_U_GlacialCore（深淵冰核 `essence.abyss_ice_core`）是精華，但 `run.js` 的 `bossDrop` 只會掉技能，所以設成 `null`。要支援的話，`bossDrop` 需要 `kind: "essence"`。
2. **吼叫時機**：建議在 `encounter.js spawnBoss` 生成首領後呼叫 `ENEMY_AI[boss.behavior].onBossSpawn?.(world, boss)`，吼叫就能照規格在登場過場中播放。
3. **顯示層**：
   - 雪山招式目前用通用的 `boss`、`danger`、`heavy` 預警色。可以考慮新增冰藍的 `frost` 預警樣式與 area.hit 特效。
   - 自訂事件 `boss.roar`、`enemy.stalk` 還沒有顯示處理。
   - 會移動的預警（追蹤落點、旋風圈、雙揮第二揮）是靠重發同 areaId 的 `telegraph` 事件更新位置。但每次重發都會觸發 sfx 的預警音，所以只能低頻更新（落點 0.25 秒一次），旋風的跟隨圈也因此拿掉。如果 `vfx.syncTelegraph` 能接上 follow 區域（不發新事件）會更好。
4. **主題限制**：草叢（`drawTufts`）、花莖、發光菇與陽光光池的顏色寫死在共用檔，雪地上仍會看到綠草與暖色光池。建議主題能帶草叢與光池顏色。
5. **區域房間修飾器**：RoomMod_SpawnPileOfSnow（雪堆祭壇）與 RoomMod_ArcticTerritory 只在雪山出現，屬於 roommods 批次，沒有做。
   **秘密場所**（SnowMountain_OpenSecretPlace＋SecretPlaceTriggerInstance）：場景裡隨機放 2 個可互動機關，都啟動後打開一道障礙。規格沒有提取它在哪個房間、門後有什麼，而且要在共用的房間道具／互動系統加新物件，所以沒做。
   **branchingMap 驗證**：共用的驗證強制要求 `order`，因此沒有 zonePlan 的舊存檔，會在靛痕庭之後依 order 走進 tier 1 區域包。
6. **CLAUDE.md 檔案地圖**：需要補上本區新增的檔案：`zone_snowmountain_enemies.js`、`zone_snowmountain_boss.js`、`zone_snowmountain_sprites.js`。
7. **既有測試會受影響**（預期）：
   - 多了 tier 1 區域，`replay` 與 `assets` 的 full_run 回放（「節點 N 不相鄰」）需要主線重生基準。
   - `flow › 首領勝利進入結算` 的機器人局會經過 tier 1。抽樣的 seed 4／5／6 走到霜燧峰時，機器人在凜冬獵王手上落敗（seed 16 則抽到熔脊、敗在熔脊首領）。規格數值照抄，若要讓機器人通關，需要調機器人或平衡。
