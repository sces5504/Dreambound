# 風桅群島（Zone_Sky，zone.0003）區域包交接

> 2026-11-29。tier 2，與靛痕庭二選一（specOrder 1）。規則見 `docs/ZONE_PACK_GUIDE.md`。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/zone_sky.js` | 敵人／首領資料（規格數值）、7 個房間、`zone.windmast`、zh-TW 文字、行為驗證、素材綁定 |
| `src/sim/batches/zone_sky.js` | enemyAi 總表（skyRunner、skyHulk、skyGustling、skyStarSeed、skyNyx） |
| `src/sim/batches/zone_sky_kit.js` | 共用工具：敵人自己的計時器（敵方時鐘、演出中暫停、可隨打斷取消）、充能制冷卻、AnimationCurve Hermite、聯集範圍一次命中、落點校正 |
| `src/sim/batches/zone_sky_enemies.js` | 五種一般敵人 AI |
| `src/sim/batches/zone_sky_boss.js` | 暮星織者：階段、招式池掃描、pool 0 招式、吞星渦 |
| `src/sim/batches/zone_sky_boss_hard.js` | 暮星織者 pool 1（困難／夢魘）招式 |
| `src/render/zone_packs/zone_sky.js` | painters／themes 總表 |
| `src/render/zone_packs/zone_sky_sprites.js` | 6 個繪製器（painter 名稱加 `sky` 前綴，避免蓋掉英雄召喚物 `littleBaam`） |
| `src/render/zone_packs/zone_sky_props.js` | 主題 `sky`：地面色、雲堤／破帆（paintCanopy）、斷桅、浮石、風燈、雲隙、碎石台、貨箱、短風旗、帆布棚 |
| `tests/zone_sky.test.mjs` | 15 項測試 |

## 對照（規格類名 → 本作 id／原創名）

| 規格 | id | 名稱 | behavior | 重點 |
|---|---|---|---|---|
| Mon_Sky_Baam（enemy.0043） | enemy.prismrunner | 折光奔影 | skyRunner | HP250 AD/AP37 速7 人口1；普攻矩形 2.5×2 1×AD；瞬移：就緒＋14 格內 ≤0.7 機率，預測 1.25 秒、頻道 1＋現身 0.25、圓 r2.5 1.2×AP 光、之後暈眩 1；50% 跑位 2–4.5 秒（每 1 秒換向、>12 格放棄）；小頭目跑位 0、瞬移冷卻 18／3 充能 |
| Mon_Sky_BigBaam_Regular（0044） | enemy.lumenhulk | 逐光巨軀 | skyHulk | HP500 AD/AP50 速5 人口1.5；光束普攻（施放 0.55、0.8×攻速秒、前端沿曲線 1→15、判定前端往回 3 格 r0.35、每目標一次 1×AP 光、結束暈眩 0.75）；近戰細長突刺 1×AP 光 擊退 3；退避（>6 秒、0.35/秒、<5.5 格、±50° 六候選）後暫停 1.5 秒；小頭目三發 ×0.6 |
| Mon_Sky_BigBaam_Rooter（0045） | enemy.vinehulk | 藤縛雲軀 | skyHulk | HP400；主技能優先：射程 12、圓 r3.8（碰撞器）0.4 秒起每 0.2 秒緩速 50%／0.3 秒，1.8 秒光爆 0.7×AP→定身 1.5、命中重置光束冷卻；退避暫停 2.5；小頭目三發、主技能冷卻 ×0.5 |
| Mon_Sky_LittleBaam（0047） | enemy.gustling | 逐風幼影 | skyGustling | lesser；HP60 AD/AP15 速2 人口0.35；出生 0.3 秒後召喚 2 隻同型（人口 0、不再召喚，位置重試第 6 次放行）；12 連爆點（±45°、最多轉 75°、步長查曲線、r0.35 0.3×AP 光）；射程 10 外就重新定位到目標另一側 5–9 格 |
| Mon_Sky_StarSeed（0048） | enemy.starseed | 墜星核心 | skyStarSeed | HP185 AD/AP40 速8 人口1；近身爆發 r3 1×AD 光；canSelfDestruct（一般 false，暮星織者召喚 true）：>6 秒自毀，施放 1.4 不可阻擋，10 道星片（整數起角、每 36°、速 10→35、穿地形）1.6×AP 光，然後死亡；小頭目移速 +100%、施放 ×1.55、爆發 ×1.5 |
| Mon_Sky_BossNyx（0046） | enemy.duskweaver | 暮星織者 | skyNyx | HP10400 AD/AP46 速3.5、永久不可阻擋；首領房只出牠（spawn_Sky_Boss 只有一項，Polaris／曙核守望者不屬於本區一般首領） |

## 暮星織者招式與階段

- **兩個階段欄位**：受傷當下判斷——beforeChange <2 且生命 <1/3 → 2（星雨機率 1）；否則 <1 且 <2/3 → 1（機率 0.7）；都建立「轉相」。一次大傷害可直接跳到 beforeChange=2，但轉相只讓 phase（規格 _currentPhase）+1，所以會停在 phase 1。沒有死亡攔截。
- **轉相**：清掉其他怪、無敵到爆發；失衡 2.35 → 移到房間中心 1.4（與準備 1.75 並行）→ 圓 r8 3×AP 擊退 3 → phase+1、hook、護盾 20%／6 秒、重置星衝；暈眩共 5.85。本作在失衡時播 1.5 秒鏡頭演出（startCutscene，落在失衡時間內）。
- **階段 hook**：星雨／布種星核／披星巡獵 phase≥1 才有充能；越身移星、連躍星扇 phase≥1 冷卻 ×2/3（每次呼叫累乘）且 2 充能；連躍次數上限 1/2/3；弧紗 phase≥1 強化、2 充能（phase 2 每次補 2）；星衝 phase 2 三充能；吞星渦 phase 2 才有；星束／星躍線 phase 2 數量 12。
- **pool 0（普通）**：吞星渦 → 布種星核 → 散落星雨 → 越身移星 → 星衝掃徑 → 弧紗橫掃；普攻星柱點名（預測 0.6 秒、10 輪、首次 1.3／之後 0.4×AP）。
- **pool 1（困難／夢魘，`scale.hardBoss`）**：吞星渦 → 披星巡獵 → 散落星雨 → 連躍星扇 → 星躍放射 → 交織引星；普攻巡行星束。
- 規格覆寫：散落星雨（就緒且 ≤ starfallChance）、越身移星（雙閃 0.35×特殊技能倍率、70% 重置弧紗、≥15 格強制）、連躍星扇（就緒就放；否則 ≥15 格重置連躍並派普通越身）、星衝（>12 直衝，否則延伸到 12 且 >10 才衝）不走 chance×dt；其餘照共用池。等著放披星巡獵／吞星渦時站著不追（規格 AIUpdate）。

## 假設與簡化（程式內也有註解）

- 規格多邊形以圓／矩形／扇形近似；多個形狀時用「聯集」，同一目標只受一次（`unionStrike`）：弧紗普通＝扇形 r4.9 半角 108°＋前方 3×16.5；強化＝前半圓＋十字四條；交織引星＝兩片 r15 半角 35° 的相向扇形；星躍線＝矩形 1.4×18；巨軀近戰＝矩形 1.3×4.7。
- 預警：逐風幼影每個爆點預警 0.2 秒（＝把規格的 0.2 秒間隔用作預警，每點延後 0.2 秒、總長不變）；墜星核心自毀的起角在施放開始就抽（才畫得出 10 道預警線）；巨軀光束預警 14×1。
- 星片的左右擺動曲線（horizontalOffsetOverTrajectory）沒做：共用投射物只飛直線。
- 越身移星雙閃寫成同一個動作連放兩次（規格兩次派送後回傳 false）；困難模式下普通越身仍可被連躍分支派送（規格是否掛在實體上未確認）。
- 轉相時取消暮星織者自己還沒落下的攻擊與計時器（規格 CancelOngoingChannels 的延伸，也讓鏡頭演出安全）。
- 藤縛的根縛區被暈眩打斷時會跟著取消（規格只綁施放者死亡）。
- 星衝的遞減緩速改成固定 1.5 秒；吞星渦吸引不越過中心；百分比傷害照一般魔法傷害（吃護甲）。
- 吞星渦最後 0.35 秒不再跳持續傷害（本作設計）：英雄受擊後有 0.3 秒無敵，否則結尾 55% 爆炸幾乎都被吃掉。
- 同理，星柱每 0.2 秒一輪、黑洞每 0.1 秒一跳的實際命中次數會被英雄受擊無敵稀釋（星柱名目 4.9×AP，實際較低）。
- 布種星核召喚的墜星核心自毀走 killEntity，會算擊殺並給經驗／回復球（和一般擊殺相同，假設可接受）。
- 連躍星扇直接建立交織引星時不消耗交織引星的充能。
- ResetCooldown 解讀為「充能補滿」。
- 光束時間 ×攻速倍率（規格原文：怪物 OnPrepare 乘當時攻速倍率）。
- 首領 bossDrop＝skill.her_world（St_U_HerWorld），機率 0.1 照一般首領（假設）。
- `order: 12`：branchingMap 驗證必填；只影響沒有 zonePlan 的舊存檔路線。
- 退避的 fleeLookDuration 規格未提取，用 0.5 秒。

## 沒做的

- **外來者介入**（Ge_TheConsortOfNight／Sky_BossIntruder／IntrudeErebos、死亡中斷、轉到特殊首領房）：需要特殊事件「暮之伴侶」與外來者首領（無晝引路者），本作還沒有這個事件。
- Mon_Sky_StellaMatter 不在本區刷怪池，沒做。

## 畫面

- 主題 `sky`：外圍板岩藍、中央灰白石板（色盤 #34415C #769DB2 #BED3CF #ECE3BD）；邊界樹冠換成雲堤，房內 tree＝斷桅＋破帆；雲隙（skyGap）是浮台裂口；起點短風旗、商人帆布棚、首領房環繞六根斷桅；環境光偏冷亮，首領房偏暮紫。
- 特效只用既有事件（enemy.blink、windTrail、rmm.starfall／stardust、boss.ultimate＋本區文字 `fx.ult.nyx*`、boss.land、boss.charge、enemy.charge、enemy.land、enemy.summon、ink.zone、camera.cue）與預警樣式 holy（光屬性）／ink（暮星）。

## 未在遊戲中確認（只有離線把繪製器拼成一張圖看過）

- 地面主題配色、雲堤／破帆樹冠、雲隙（skyGap）的繪製順序與陰影、首領黑洞期間隱身的畫面、轉相鏡頭演出——都沒在瀏覽器裡看過（本次不用預覽分頁）。

## 測試與已知影響

- `node tests/run_all.mjs zone_sky`：15 項全過（含黑洞結尾爆炸打得到）。
- 動工前沒有拿到 `npm test` 的基準（當時其他代理也在改）。
- 新區域加入 planZones 後，`replay`／`assets` 的回放基準與 `flow › 首領勝利`（seed 16 現在走 熔脊 → 風桅群島，機器人死在熔脊首領）會變——預期，由主線統一 `npm run goldens`。機器人在風桅群島能清完戰鬥房，死在暮星織者，和靛痕庭首領的表現相近。

## 需要改共用檔的地方（建議，未改）

- `docs/PROGRESS.md`：記錄風桅群島完成（主線統一寫）。
- `CLAUDE.md` 檔案地圖：補上 `src/content/batches/zone_sky.js`、`src/sim/batches/zone_sky*.js`、`src/render/zone_packs/zone_sky*.js`、`docs/zones/sky.md`。
- （可選）`areas.js` 支援多邊形 shape、`projectiles.js` 支援橫向擺動曲線，就能 1:1 還原規格多邊形與星片軌跡。
- （可選）`event_fx.js` 加專屬事件（光束持續體、黑洞漩渦）會更好看；目前用 windTrail／ink.zone 代替。
