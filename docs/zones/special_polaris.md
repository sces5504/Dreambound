# 晝蝕雙相者（特殊首領包）交接

規格 `Mon_Special_BossPolaris`（enemy.0060，無星之徑 StarlessPath 終局首領）→ 本作 **`enemy.polaris`「晝蝕雙相者」**（名稱照 `portable/art/BOSS_BATCH8_ART.md`）。
首領房 `Room_Special_StarlessPath_BossPolaris` → **`room.polaris_starless`「無星之徑」**（本作命名），主題 `polarisStarless`，`params.specialBoss = "enemy.polaris"`。
引導 NPC `Mon_Polaris`（enemy.0039）→ **`enemy.polaris_beacon`「銀輝信標」**：只有資料、AI（不可選取、不碰撞、只轉向）與畫面，本包不擺放。
召喚物直接用其他區域包的怪：熔地池 `forgefist／riftspider／cinderwalker／scorchtracker`、洞窟池 `bellwarden／gloomshard／cragclaw／misttail`、雪地池 `northoath／rimedancer／notchaxe／rimestalker`（順序照規格 spawnPool）；某池少於 2 種時改用森林怪（`summonFallback`）。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/zone_special_polaris.js` | 首領、信標、首領房的資料（每招數值旁註規格）；zh-TW 文字；`polarisBoss`／`polarisBeacon` 驗證；素材綁定 |
| `src/sim/batches/zone_special_polaris.js` | AI：建立、受傷掛點（首次受傷護甲、反制）、自適應出傷＋適應統計、晝相／獸相決策、致死轉形、死亡；`MOVES`、`adaptationStats` |
| `src/sim/batches/zone_special_polaris_holy.js` | 晝相 10 招（含群槍四圖案 `SPEAR_PATTERNS`、灼域點 `purgatoryPoints`、自淨分數 `cleanseScore`） |
| `src/sim/batches/zone_special_polaris_monster.js` | 獸相 8 招（`secondChance` 第二擊機率） |
| `src/sim/batches/zone_special_polaris_kit.js` | 序列（規格協程：`yield 秒數`／`yield { while }`）、驅動器（schedule 迴圈，每 tick 推進序列、位移、可移動判定、淨焰、流血、技能封鎖、護甲加成）、傷害包（可指定傷害類型） |
| `src/render/zone_packs/zone_special_polaris.js` | `polarisSprite`（晝相 64×88／獸相 80×80，讀 `pose.flags.form`）、`polarisBeaconSprite`、主題 `polarisStarless`（星柱、黯金碑、提案用 `paintFloor`） |
| `tests/zone_special_polaris.test.mjs` | 17 項測試（`node tests/run_all.mjs zone_special_polaris`） |

## 基礎數值

生命 18000、AD／AP 44、護甲 0、人口 1、晝相移速 5／獸相 7.5、半徑 0.7、永久不可阻擋、決策 0.25 秒。
- 建立（`onBossSpawn` 出生當下）：護盾＝最大生命 50%（36000 秒）。首次受傷（含被護盾吸收的命中）→ 三份**同強度**護甲加成，晝相 60、其他 50，各 32／16／8 秒（共 180→120→60；已對照 Mon_Special_BossPolaris.cs GrantOneTimeDecayingArmorsOnFirstHit）；換獸相後重新訂閱。護甲加成用加減，不覆蓋其他來源。
- 自適應出傷：首領**本體**打到英雄時加 `(最大生命×0.04＋目前生命×0.08＋護盾×0.2)×(原始傷害÷首領 AP)`；燃燒、淨焰、流血不加；轉場中傷害 ×0。召喚物不算（規格只認首領）。
- 適應（canonical）：有效戰鬥時間＝晝相、沒有免傷、不在演出、距上次受傷嚴格 < 8 秒才累加；出傷係數＝每次命中原始傷害÷AP。
  HP%＝clamp(160/時間×100−100, 10, 600)×0.8（8%～480%）；速度%＝Lerp(15, 0, (係數−1)/5)；傷害%＝Lerp(0, 150, (係數−12)/8)。

## AI（BOSS_POLARIS.md）

擲骰 `sample < 機率×dt`：dt＝0.25 秒；擲骰先於可用檢查，短路順序照原始碼。
- **晝相**：位移（0.75）→ 半血火雨 → 〔護盾 < 0.0001〕召喚 → 反制（0.5、range 10）→ 群槍（0.5、range 14）→ 自淨（分數 > 8）→ 灼域（0.5、range 20）→ 散焰（0.5、range 10）→ 追擊＋投焰普攻。裂隙召集後 10 秒不放技能（普攻照常）。
- **獸相**：咆哮（< 60%）→ 扇雷（< 40%）→ 重踏（< 75%、0.75、range 16）→ 斬衝（< 75%、0.75 或狂勢、range 20）→ 移衝（0.75 或狂勢、range 12、距離 > 4）→ 落擊（0.75、range 20）→ 環掃（range 3.5）→ 追擊＋雙揮。狂勢時左邊的擲骰照樣耗。
- 晝隙位移好位置：場中心每 25° 一點、半徑 Range(0.1,0.7)×場地半徑、離自己最多 8.5；分數 10−8 格內實體數、離自己 < 5 再 −5、×Range(0.9,1.1)，嚴格最高。

## 招式對照

| 規格 At | 本作 | 預警與時序／數值 |
|---|---|---|
| Holy_Atk | 投焰普攻 `holyAtk` | 冷卻 2.5、range 18；3 發（破盾 +2、半血 +2）；落點逐一亮出（每 0.065 秒），0.55 秒起丟光彈（速 70），落地圓 r1.6×Lerp(0.8,1.2,距離/13) 0.4 AP 物理、附淨焰 |
| Holy_Dash | 晝隙位移 `holyDash` | 2 充能／9 秒；施法 0.25（落點 aim 圈）→ 速 20 EaseOutQuad、隱去身形（仍可被打） |
| Holy_ShortInvul | 瞬護甲幕 `holyShortGuard` | 冷卻 30；施法 0.25 → +500 護甲 2 秒。**AI 不派送**（規格本體沒有入口），只能直接呼叫 |
| Holy_ScatterFire | 散焰 `holyScatter` | 冷卻 6；施法 0.65＋0.1 → 扇形 r12 半角 20°（四頂點多邊形近似）0.7 AP 魔法、擊退 3／0.5、附淨焰 |
| CleansingFlame | 淨焰 | 4 秒；每 1/3 秒 (0.007×最大生命＋0.017×目前生命＋0.1×護盾)；治療與護盾 ×0.5；再附著只刷新 |
| Holy_SelfCleanse | 自淨 `holyCleanse` | 冷卻 40；施法 0.75（holy 圈）→ 清自身元素狀態、對自己造成目前生命 5%（走傷害管線）；收 1.5 |
| Holy_CounterSpell | 受擊反制 `holyCounter` | 冷卻 50；施法 0.35 → 3 秒姿態 +500 護甲、擋動作；被 Q/W/E/R 技能打到 → 拆解彈（80→160、追蹤）命中暈 2 秒、該槽卸下（見近似）、首領定身 1；沒反制到就位移 |
| Holy_GoldenSpear | 群槍圖陣 `holyGoldenSpear` | 冷卻 7；側移 13 格 2.25 秒；目標至少 8 格；四圖案（V／Polaris／Spiral／Flames）依序號分組，每組 0.55/M；每支槍延遲 0–0.125、從首領身後 5 格加速飛到節點（速 0→100、加速 150、r0.45、0.7 AP）；通道期間先 aim 標出全部節點，每支槍有直線預警 |
| Holy_Purgatory | 灼域回流 `holyPurgatory` | 3 充能／20 秒；灼域數 1／3／4／6；預測點＋隨機點、十輪排斥（≤5 推 1.5）；1 秒後 r4 1.25 AP、擊飛 1；灼地 20 跳／0.2 秒 0.15 AP、同目標 0.3 秒一次；命中附淨焰＋治療球（速 13）回首領 1% |
| Holy_RainFire | 環軌火雨 `holyRainFire` | 冷卻 75、半血；無敵、1.5 秒到中心＋0.5；9 波（1.4→0.85）×8 方向×8 層（1.75＋2.5i、可走才建）；每點 r1.5 0.7 秒 1 AP、附淨焰，圈繞首領轉（50／−50／±30 度/秒）；主序列 13.125 秒＋定身 1 |
| Holy_Summon | 裂隙召集 `holySummon` | 冷卻 70、破盾；1.5 秒到中心前 1.5 → 裂隙（holy 圈）→ 1 秒 → 6 批（首型 ×2、再 4 批 Range(1,4)）每批 RandomRound(人口)；左右交錯出生；定身 1.5＋10 秒不放技能 |
| Monster_Atk | 獸相雙揮 `monsterAtk` | 冷卻 2、range 6；首擊 0.8 秒 1.3 AD 物理（扇 r6.7 半角 58°，八頂點多邊形 ×1.18 近似）→ 前移 1.5；0.25 秒後機率 2×缺血×倍率（狂勢 ×2）、距離 < 7 接第二擊 0.8 秒 1.4 AD、收 0.7 |
| Monster_Dash | 獸相移衝 `monsterDash` | 2 充能／4 秒、最短間隔 1；預測 1 秒、夾 12 格；時長 clamp(d/20,0.2,0.5)×0.75 EaseInOutQuad、無傷害（aim 路徑） |
| Monster_SlashDash | 帶傷斬衝 `monsterSlashDash` | 2 充能／8 秒、最短間隔 2；施法 0.9（矩形預警）→ 衝 16 格 0.375 秒，Box 6.5×3 沿途掃掠 1.5 AD 魔法、擊退 2／1；寬限 0.075；流血最大生命 30% 分 4 跳（純傷害） |
| Monster_CircularSwipe | 獸相環掃 `monsterCircularSwipe` | 冷卻 8；施法 0.65＋0.05 → 圓 r3.75×1.5＝5.6 1.2 AD 魔法 |
| Monster_JumpStomp | 跳躍重踏 `monsterJumpStomp` | 冷卻 40、< 75%；施法 0.8（r4 與 r10 預警）→ 0.25 秒跳 → r4 0.6 AP（擊飛 1.5、擊退 1.25）→ 0.8 秒 r10 1.6 AP（暈 1、擊退 4）→ 120 落星（每 0.05、20% 對準英雄）1.2 秒 r1.5 0.6 AP 光；定身 1.5 |
| Monster_PizzaLightning | 移衝扇雷 `monsterPizzaLightning` | 冷卻 70、< 40%；施法 2；首次狂勢（移速 +40%、攻速 +35%）；1.5 秒後 8−RandomRound(3×(1−倍率)) 波：移衝到中心外 (半徑−8) → min(1＋波,5) 道窄扇（r28.8 半角 10.2°，三角形 ×(1.35,1.6) 近似）從偏 15–60° 0.75 秒轉回、0.8 秒 1.35 AP 光、擊退 1；50%×倍率 再一組；全程無敵；首次結束加 4 份護甲 50（48／24／12／6） |
| Monster_Scream | 全域咆哮 `monsterScream` | 冷卻 80、< 60%；施法 2.5（r20 預警）→ 全場（含其他怪、排除自己）暈 1、緩速 3 秒；英雄迴避冷卻歸零、Q/W/E/R 隨機鎖 2 槽 9.5 秒 |
| Monster_Smite | 連續落擊 `monsterSmite` | 冷卻 7；預測 1 秒；三圖案（三直線／中＋±45°／十字），每線 6 點（4＋5i、間隔 0.075）；0.7 秒 r2.0（2.85×0.7）1 AP、暈 0.1、附火；殘留 27 跳／0.3 秒 0.25 AP 光、共用 0.58 秒命中冷卻 |
| Monster_CursedDive | 不做 | 規格空效果條目（POLARIS_MONSTER_CURSED_DIVE_STATUS.md） |

## 致死轉形時間軸（規格 Holy_PhaseShifter；t＝致死當下）

| t | 事件 |
|---|---|
| 0 | `onFatal`：生命鎖 1、無敵、排轉形；下一個 `preUpdate`：mainPhase＝轉場、停一切（動作、預警、序列、位移）、清場（殺召喚物、淨焰、灼地）、`boss.charge`＋`enemy.rage`；距中心嚴格 < 4 才 0.7 秒移中心（照原始碼）；轉向鏡頭 |
| 2.33 | 距中心嚴格 > 1 → 晝隙位移到中心（隱身） |
| 3.5 | 不可選取＋無碰撞；`startCutscene("polaris.phase", 9 秒)`：鎖英雄、英雄無敵、停所有敵人 AI（含 preUpdate）；鏡頭：首領 → 中心 → 慢推近 → 爆發拉遠 → 英雄；字卡「獸相・蝕醒／晝蝕雙相者」 |
| 3.85 | 傳送到中心、轉向鏡頭、蓄力 7 秒 |
| 10.85 | 爆發：再清場、`boss.sealStrike`／`boss.land`、字卡 `fx.ult.polarisMonster`、**SetMonsterPhase**（`e.drawFlags = { form: "monster" }`、移速 7.5、重新訂閱首次受傷護甲）、**ApplyAdaptationStats** |
| 12.5 | 演出結束（略過也會先補爆發）：清場、定身 0.75、恢復可選取、推鏡、8 跳回滿（第一跳立即、每 0.09375 秒，總量＝新最大生命）；最後一跳解除無敵 |

時間軸全部用 `schedule()`（世界時鐘）驅動，不靠 AI（演出中 AI 不會跑）。獸相致死＝真的死亡。

## 死亡與戰後（ENCOUNTER_VICTORY／ENDINGS）

- `onDeath`：清英雄身上的淨焰、流血、技能鎖、迷惘、封語、元素狀態（規格 OnDestroy）；死亡演出 `polaris.defeat` 9 秒（字卡「星滅」）；9 秒時英雄回滿、清狀態。
- `world.flags.polarisAfterFight = { ending: "starlessPath", bossId, tick, afterFightTick, npc, rift, heroes }`：**不是**直接結局。規格中結局要在戰後與出口裂隙互動並按「是」才結算 StarlessPath（另一條 EatPlayer 是一般 Game Over）。本包沒有設定 `world.flags.ending`。
- 召喚物 `summonerId = 首領`、`boss: false`、不擲幻膚 → 首領死亡時一起倒下，`bossDefeated` 正常成立。

## 主線要加的掛點（共用檔，本包沒有改）

1. **特殊房間生成首領**（`src/run/session.js`／`src/run/encounters.js generateEncounter`）：房間 `params.specialBoss` 有值時 `encounter = { kind: "boss", boss: "enemy.polaris", scale, initialDelay: 0 }`（同其他特殊首領）。
2. **入口（GameMod_StarlessPath）**：條件 `hasPolarisEndingUnlocked`（玩家檔案）；商人 Jonas 被殺 5%／逃走 2% 時掉 `Shrine_InvitationOfJonasMeeting` → 約拿斯密室 → 星之傳送（`Shrine_Polaris_Teleporter`）→ `room.polaris_starless`；進房時存 `didMeetPolaris = true`（存檔欄位＋`src/run/save.js` 遷移）。本包沒有建約拿斯密室與邀請祭壇。
3. **初遇與選擇（POLARIS_ENCOUNTER_ENTRY）**：房間先是 BeforeFight：擺 `enemy.polaris_beacon` 在 `params.anchors.polaris`；英雄靠近自動對話（CripplingAnxiety 詛咒有特別台詞並解除）；
   - **接受**：開「激流」出口裂隙（`exitToRapidsRift`）、可之後改變主意；
   - **拒絕／改變主意**：鎖控制 → 2 秒復活倒地者 → 7.5 秒白幕 → 11.125 秒 state=Fight、11.75 秒傳送到戰場、14 秒解除控制 → 才開始首領遭遇（`startEncounter`）。
   需要新的對話系統或簡化成兩個按鈕（locale 文本要原創）。
4. **戰後（POLARIS_ENCOUNTER_VICTORY）**：讀 `world.flags.polarisAfterFight`：12 秒時 state=AfterFight；英雄傳到 `heroes` 錨點、鎖所有技能施放與主要技能編輯（規格不解鎖）、緩速 12.5；NPC 換受傷待機、可互動；在 `rift` 建 `Shrine_StarlessPath_EndingRift`。
5. **出口與結局（ENDINGS）**：第一次互動出口＝中斷獨白（didInterrupt）；之後互動顯示「是／取消」（預設取消），選「是」→ 全員 Daze 10 → 結局演出 → **`GameManager.ConcludeStarlessPath`**＝結算結果 `StarlessPath`（結果 ID 101、增加勝場，見 RESULTS_AND_MASTERY.md），不需要一般勝利的 1.5 秒等待。NPC 對話的 EatPlayer 分支＝英雄全滅（一般 Game Over，不是成功結算）。
6. **獎勵**：規格 `skipBossSoulFlow = true` → 不建首領靈魂祭壇（`src/run/run.js` 約 223 行要跳過）；死亡時給星塵 `Range(ges.stardustBossSoulAmount.x, y+1)＋difficulty.bossKillBonusStardust`＋每個 Evil 型 LucidDream +3（同一數給每位玩家）。
7. **拆解彈卸裝**：`world.flags.polarisDisarm = [{ slot, x, y, tick }]`。規格把技能本體卸下丟到 (x, y)，撿起＝重新裝備。本包在模擬裡用「鎖住該槽直到英雄走到落點（最多 20 秒）」近似；若 session 實作真的卸裝，請移除 `zone_special_polaris_holy.js disarm()` 裡的 `lockSlot`。
8. **登場位置**（`src/sim/encounter.js spawnBoss`）：首領固定生成在 (w/2, h×0.35)；建議有 `params.arena.center` 時生成在中心附近。
9. **地面**（`src/render/ground.js`）：主題 `paintFloor`（星圖紋）目前不會被呼叫（同 pivotlight 的提案）。
10. **音樂**：規格轉形時切晝相／獸相音樂並調音量（RpcChangeMusic），本包沒有音樂掛點。
11. **`CLAUDE.md` 檔案地圖、`docs/PROGRESS.md`**：補上本包的檔案與這份文件。

## 近似與假設

- 晝相精靈寬 64、高 88（多出來的是頭頂金冠與 charge 時高舉的金槍）；獸相 80×80。
- 場地半徑規格沒有收錄 → **假設 22**（房間 52×52、中心 (26,26)）；戰後錨點由 managerAnchors 相對位置換算（近似）。
- 碰撞形狀套 Transform 局部縮放；多邊形以扇形近似（散焰、雙揮、扇雷）。DamageType Default 視為物理。
- 投焰普攻每點預測在施放當下一次算完（規格每點隔 0.065 秒取樣）。雙揮接擊的 0.25 秒等待留在動作內。
- 群槍：施放當下就抽圖案（規格在生成器建立時抽，亂數順序略不同），通道時先標出全部節點；生成器建立時的首領位置照側移曲線預先算；槍「0.15 秒後才可中途碰撞」沒做（整段飛行都能命中）。
- 治療球是 `team: "hero"` 的投射物（只對首領生效）。灼地／落擊殘留的畫面用既有 `ink.zone`（墨色霧，不是火色）。
- 咆哮：Slow 100 衰減 3 秒以平均 50% 緩速近似；**Cripple 30 沒做**（引擎沒有 cripple 狀態）；技能鎖用「把該槽冷卻撐到解鎖時間」實作。
- 反制只認 `tags.slot` 為 Q/W/E/R、且不是 proc 的英雄命中（規格的 SkillTrigger 祖先鏈＋CanReplaceSkill）。
- 轉形演出長度 9 秒、死亡演出 9 秒是本作設計（規格 director 時間軸未收錄）；判定時序（3.5／7／0.75）照規格。
- 英雄 OnCastStart 的 `lastImportantSpellTime`（規格本體 AI 不讀）沒做。召喚的人口倍率在單人時假設 1；召喚物用遭遇的 scale（規格 level 1）。
- 淨焰與流血的跳傷不給英雄 0.3 秒受擊無敵（本包在 DoT 前後保存／還原 `invulnUntil`）；否則淨焰每 1/3 秒一跳會讓晝相的直接攻擊幾乎打不到。引擎若之後給 DoT 統一的「不給無敵」旗標（例：`tags.dot` 時不設 `invulnUntil`），可移除 `dotDamage`。
- 技能鎖解除時還原上鎖前的冷卻（不會白送冷卻）。
- 流血 4 跳都算（規格「實際 tick 數取決於 timer 結束先後」）；淨焰傷害用魔法類型、流血用純傷害。

## 測試

`node tests/run_all.mjs zone_special_polaris`：17 項全過（規格數值、護盾與首次受傷護甲、晝相 20 秒、18 招逐一施放（AI 凍結、25 秒、結束狀態乾淨）、隨機分支（三召喚池／四群槍圖案／三落擊圖案）、完整戰鬥 AI 鏈（逐步扣血到死亡）、火雨、召喚不擋勝利、致死轉形完整時間軸、略過演出、獸相 20 秒＋死亡＋戰後標記、適應公式、灼域數／自淨分數／第二擊機率、咆哮鎖槽、淨焰治療倍率、反制拆解與撿回、兩形態畫面）。
全套 `npm test` 另有 7 項 replay／assets 失敗，錯誤是「節點 N 不相鄰」；曙核守望者交接文件也記過同樣的錯誤，本包的房間也不在任何區域房間池裡，所以看起來是別人的同時修改造成的。我沒有把本包換成空殼重跑來確認。
