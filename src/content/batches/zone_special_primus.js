// 樞光庭（規格 Zone_Primus，zone.0008，tier −1：一般選區池沒有它，只能從特殊裂隙「初始之夢」進入）與三誓斷界者（Mon_Primus_BossPrimusAeron，enemy.0040）的資料。
// AI 在 src/sim/batches/zone_special_primus*.js，畫面在 src/render/zone_packs/zone_special_primus.js。交接見 docs/zones/special.md。
// 規格：portable/BOSS_PRIMUS.md、PRIMUS_*.md、primus_parameters.json、OATH_*.md＋oath_flow_parameters.json（轉階、適應、拋離武器、結局；交接 docs/zones/special_primus.md）、behavior/csharp/Se_Mon_Primus_BossPrimusAeron_PhaseSwitcher.cs／_Adaptation.cs／_Rage_DecayingShield.cs、Primus_Ending.cs。
// 寫法同 enemies_ink.js：channel 通道（預警）、delay 通道後到命中、post 收招、cooldown 冷卻、range AI 射程；coef 係數、stat 用 AD 或 AP、element 元素。
// 多邊形判定以扇形（radius＋arcDeg）或矩形近似，註明「近似」：規格多邊形還有父 Transform 縮放鏈（colliderTransformChains），本作只套局部縮放。
import { specRoomPools } from "./spec_rooms.js";

const TRIOATH = {
  // 名稱「三誓斷界者」照 portable/art/BOSS_BATCH8_ART.md
  id: "enemy.trioath", kind: "enemy", behavior: "primusTrioath", nameKey: "enemy.trioath.name", titleKey: "enemy.trioath.title", sourceRef: "enemy.0040", boss: true,
  params: {
    hp: 7000, ad: 50, ap: 50, speed: 3, radius: 0.85, mass: 99, cost: 2, unstoppable: true, thinkInterval: 0.25,
    codexPhases: [{ id: "adapt", kills: 1, wait: 16 }, { id: "rage", kills: 2, wait: 16 }], // 圖鑑預覽：致死才轉階 → 開場真的打倒 1／2 次走完轉換（src/run/codex_preview.js）
    // 登場演出：從高空落下（規格 spawnYOffset 20→0、spawnDuration 1.5）→ 推近面罩 → 拉回英雄。時長本作設計。
    intro: {
      seconds: 3.6,
      shots: [
        { t: 0, focus: { boss: true, dy: 3 }, zoom: 0.85, ease: 1 }, // 先看整座大型開口環
        { t: 1.2, focus: { boss: true, dy: -0.4 }, zoom: 1.5, ease: 0.6 },
        { t: 2.5, focus: { boss: true, dy: -0.4 }, zoom: 1.7, ease: 0.5 },
        { t: 3.15, focus: "hero", zoom: 1, ease: 0.45 },
      ],
    },
    // 規格 Se_..._Adaptation（portable/OATH_ADAPTATION.md、oath_flow_parameters.json roles.adaptation／adaptationOrb；canonical 覆寫了 C# 預設值：
    //   maxHealthPercentageMin 5、speedPercentageMax 20、speedPerChaos 2、damagePerChaos 8）。球數＝ceil(請求÷每球量)，末球不縮水；每球 1 秒後生效。
    adaptation: {
      maxHp: 0.02, currentHp: 0.04, currentShield: 0.1, // 出傷 flat：(目標最大生命×0.02＋目前生命×0.04＋護盾×0.1)×(原始傷害÷AP)
      desiredCombatTime: 90, hpPctMin: 5, hpPctMax: 300, hpPerOrb: 15, hpScale: 0.8,
      lowFactor: [1, 6], speedPct: [5, 20], speedPerOrb: 2,
      highFactor: [12, 20], damagePct: [5, 150], damagePerOrb: 8,
      orbDelay: 1, orbGaps: { hp: 0.1, damage: 0.125, speed: 0.155 }, hurtWindow: 8,
    },
    // 規格 Se_..._PhaseSwitcher（portable/OATH_PHASE_TRANSITIONS.md、oath_flow_parameters.json roles.phaseShift）：
    //   explodeRange 圓 r7（parameters 已收錄）、擊退 1.25／0.25、暈 1、afterExplodeDelay 2、downEndDuration 1、phaseChangePrepareDuration [0.65, 1.5]、postDaze 2.5；
    //   術式 5 跳治療（間隔 postDaze/10）。規格的片塊請求（間隔 0.35、進術式打到剩 4 塊、進雙刃最多 4 次）依使用者指示拿掉（2026-11-30「不要有那個破壞地形的機制」）。
    phaseSwitch: { explodeRadius: 7, knockback: 1.25, knockbackTime: 0.25, stun: 1, afterExplode: 2, downEnd: 1, prepare: [0.65, 1.5], postDaze: 2.5, healTicks: 5 },
    // 規格 Se_..._Rage_DecayingShield（roles.decayingGuard：bonusHpPercentage 80、shieldDuration 70）：Rage 開始生命設 5%（加成前的最大生命）、最大生命 +80%、
    //   護盾＝加成後的缺血（_initAmount），30 次×1/30 秒直接寫成 init×(i+1)/30；之後每秒扣 init/70（無敵中不扣；70 不是銷毀計時）
    rageShield: { startHp: 0.05, bonusHp: 0.8, ramp: 1, rampSteps: 30, duration: 70 },
    // 轉階拋出的巨刃、死亡拋出的雙刃（OATH_DROPPED_GREAT_BLADE.md／_TWIN_BLADES.md、roles.droppedGreatBlade／droppedTwinBlade）：
    //   共用 Point 投射物、初速＝平面距離 ÷ 1.5、目標速 5、加速度 0、碰撞半徑 0.25、途中不碰敵人、不因地形消散、完成銷毀、沒有傷害；
    //   垂直偏移曲線（AnimationCurve：時間, 值, 入切線, 出切線）0→6→0、不隨長度縮放（只給畫面用）。
    droppedBlades: {
      flight: 1.5, radius: 0.25,
      curve: [{ t: 0, v: 0, in: 23.286100387573242, out: 23.286100387573242 }, { t: 0.5, v: 6, in: 0, out: 0 }, { t: 1, v: 0, in: -29.380748748779297, out: -29.380748748779297 }],
      great: { distance: 7, tries: 10, minDistance: 5 }, // Random.insideUnitCircle.normalized×7、最多 10 次、平面距離 > 5 才提早接受
      // 世界偏移 (−4,−2,0)／(4,−2,0)：Y 是高度，所以平面上是 (∓4, 0)；最多 10 輪 j=0..9，擾動 j×0.5；> 4 才停；每把之後等 0.2
      twin: { offsets: [[-4, 0], [4, 0]], tries: 10, step: 0.5, minDistance: 4, gap: 0.2 },
    },
    // 規格的場地片塊（Primus_Pizza0／1 共 8 塊 45° 扇環、墜刃與轉階打碎、站在上面被救回扣 (生命＋護盾)×50%）：使用者指示（2026-11-30）整個拿掉，
    // 場地不會被破壞。地板的片塊接縫只剩畫面裝飾（src/render/zone_packs/zone_special_primus.js paintFloor）。
    moves: {
      // 登場震擊（Ai_Mon_Primus_SpawnAttack）：前方 3 格、圓 r6、1.6×AD、擊退 5／0.75。本作：登場演出結束後落地（預警 0.6 秒）
      spawnAttack: { offset: 3, radius: 6, delay: 0.6, coef: 1.6, stat: "ad", knockback: 5, knockbackTime: 0.75 },
      // 斷步（通用 Dash）：距離 8、0.45 秒、ease 5（假設 EaseOutQuad）；Force／Rage 偏轉 ±30°、Adapt ±90°；Rage 時長 ×0.4 且線性
      dash: { cooldown: 7.5, post: 0.2, distance: 8, duration: 0.45, yawForce: 30, yawAdapt: 90, rageDuration: 0.4, minDistance: 4, chance: 0.4 },
      // ---- Force（巨刃）----
      // 重刃壓擊（普攻）：通道 0.75 → 0.05 秒後 6 點多邊形（近似扇形 r6.5 半角 60°）1×AD、擊退 1.25／0.25
      forceAtk: { range: 6, cooldown: 3, channel: 0.75, delay: 0.05, post: 1, radius: 6.5, arcDeg: 120, coef: 1, stat: "ad", knockback: 1.25, knockbackTime: 0.25 },
      // 橫掃裂陣：通道 1 → 圓 r3.75（局部縮放 1.5＝5.6）1×AD、擊退 2／0.5
      swipe: { range: 4, chance: 0.4, cooldown: 5, channel: 1, delay: 0.05, post: 1.35, radius: 5.6, coef: 1, stat: "ad", knockback: 2, knockbackTime: 0.5 },
      // 鉗刃牽引：生命 < 80%、40%；通道 0.35 → 7 點多邊形（近似扇形 r15 半角 35°）內的人拉到身前 2–4 格（0.5–1 秒）、緩速 1.5 秒；沒有傷害
      grab: { range: 18, hp: 0.8, chance: 0.4, cooldown: 10, channel: 0.35, post: 0.35, radius: 15, arcDeg: 70, num: [2, 4], duration: [0.5, 1], near: 1, slow: 0.5, slowTime: 1.5 },
      // 躍刃震陣：生命 < 65%、35%；通道 0.35 → 0.75 秒躍到目標點前 2 格 → 原點圓 r4 1×AD 擊飛 1；同點 5 道扇（三角形近似扇形 r16.7 半角 10°）
      //   0.7 秒內旋轉 90° 後判定 1.6×AD、擊退 6／0.8，五道共用 0.25 秒命中冷卻；總共定身 0.75＋2
      jump: { range: 20, hp: 0.65, chance: 0.35, cooldown: 10, channel: 0.35, post: 0.5, gap: 2, dashTime: 0.75, daze: 2, jumpHeight: 3, radius: 4, coef: 1, stat: "ad", knockup: 1, knockback: 1.25, knockbackTime: 0.25, cones: 5, coneLength: 16.7, coneHalfDeg: 10, coneDelay: 0.7, coneRotateDeg: 90, coneCoef: 1.6, coneKnockback: 6, coneKnockbackTime: 0.8, share: 0.25 },
      // 斷域墜刃：生命 < 80%、20%；目標處圓 r4 預警 1.5 秒 1.65×AD（規格未破碎片塊多於 4 塊時改落片塊中心並打碎它：本作沒有片塊破碎）
      drop: { range: 20, hp: 0.8, chance: 0.2, cooldown: 18, delay: 1.5, radius: 4, coef: 1.65, stat: "ad" },
      // 裂空刃雨：生命 < 35%；消失 3 秒 → 3＋玩家數 波「在場中心外 6 格現身 → 0.6 秒後目標處圓 r4（1×AD、擊飛 2.5）＋沿線 7 個圓 r3（0.65×AD、擊飛 1.5）」
      //   波間消失 0.5；結束後重設躍刃震陣並向場中心施放。全程每 0.1–0.2 秒落一道刃雨（15% 對準英雄身邊 5 格）：圓 r1.5 預警 1 秒 0.65×AD
      goldRain: { hp: 0.35, cooldown: 50, channel: 0.45, post: 1, initialDisappear: 3, waves: 3, ring: 6, yawDeg: 45, atkDelay: 0.6, afterDash: 1.25, wait: 1.85, disappear: 0.5, end: 0.75,
        atkRadius: 4, atkCoef: 1, atkKnockup: 2.5, atkKnockback: 1.25, subCount: 7, subGap: 4, subStep: 0.1, subRadius: 3, subCoef: 0.65, subKnockup: 1.5,
        rainInterval: [0.1, 0.2], rainTargeted: 0.15, rainSpread: 5, rainRadius: 1.5, rainDelay: 1, rainCoef: 0.65, stat: "ad" },
      // ---- Adapt（術式）----
      // 聚式光彈（普攻）。規格：通道 0.9 → 光彈（速 160、追蹤）抵達時在 r7（打到人）／r2.75（打空）選下一個目標並立刻造成 0.5×AP 光；已打過的人只吃 15%；最多 6 次，每次間隔 0.05
      //   使用者指示（2026-11-30）改成躲得掉、（2026-12-02）連射三發、（2026-12-03）三發各自 100% 而且都會彈跳；以下是本作假設：瞄準線最後 lock 0.3 秒鎖定；
      //   直線光彈速 boltSpeed 10、半徑 0.35、射程 14，碰到才命中；連射 bolts 3 發，每發間隔 boltGap 0.4 秒（間隔中重新對準英雄、畫瞄準線）；
      //   彈跳前先畫 relink 0.45 秒瞄準線；同一人時從命中點後方 rebound 4 格彈回；彈跳的射程＝距離＋overshoot 3。hits／repeat 每一發各算各的。speed 160 是規格值（不再使用）。
      adaptAtk: { range: 11, cooldown: 3, channel: 0.9, post: 0.6, speed: 160, hits: 6, interval: 0.05, entityRadius: 7, groundRadius: 2.75, coef: 0.5, repeat: 0.15, stat: "ap", element: "light",
        lock: 0.3, boltSpeed: 10, boltRadius: 0.35, boltRange: 14, bolts: 3, boltGap: 0.4, relink: 0.45, rebound: 4, overshoot: 3 },
      // 環軌弩陣：生命 < 80%、40%；4 輪「瞄準 1.2 秒（轉速 60×lerp(3,1,距離/5) 度／秒，預測彈道）→ 射出穿透光栓（速 60、射程 20、r0.6）1×AP 暗、擊退 2／0.5 → 0.15」，最後 0.6
      arbalest: { range: 20, hp: 0.8, chance: 0.4, cooldown: 15, channel: 0.25, rounds: 4, aim: 1.2, after: 0.15, postDaze: 0.6, speed: 60, front: 1.2, maxDist: 20, r: 0.6, aimSpeed: 60, coef: 1, stat: "ap", element: "dark", knockback: 2, knockbackTime: 0.5 },
      // 折晶冰障：生命 < 90%、40%；護盾＝最大生命 5%、3 秒；盾破或到期時（還活著）在腳下圓 r3.5 1×AD 寒
      iceBlock: { hp: 0.9, chance: 0.4, cooldown: 13, channel: 0.35, ratio: 0.05, duration: 3, radius: 3.5, coef: 1, stat: "ad", element: "cold" },
      // 霜爪旋域：規格有配置但主 AI 沒有派送（可達性待驗）→ 本作也不放進 AI 鏈，只保留行為（測試直接呼叫）。
      //   準備 0.45 → 衝 2.5 格、8 點多邊形（近似扇形 r8 半角 40°）0.5×AD 寒 → 0.35 → 準備 0.65 → 衝 3.5 格、近似扇形 r12 半角 37° 1×AD 寒；
      //   每個被打到的人身上 0.5 秒後再吃一次霜擊 1×AD、暈眩 1（每人一次）
      iceClaw: { cooldown: 2, first: 0.45, firstDash: 2.5, firstRadius: 8, firstArcDeg: 80, firstCoef: 0.5, firstDaze: 0.35, second: 0.65, secondDash: 3.5, secondRadius: 12, secondArcDeg: 74, secondCoef: 1, dashTime: 0.25, frostDelay: 0.5, frostCoef: 1, frostStun: 1, post: 0.65, stat: "ad", element: "cold", knockback: 1.25, knockbackTime: 0.25 },
      // 巡空落擊：生命 < 75%、20%；斷步到場中心 → 1.5 秒後 7 波十字落雷（前 4 波 0／45／90／135°，後 3 波隨機），每條 10 個點（距離 3.5＋i×3.5），
      //   每點圓 r2.5 預警 1 秒 1×AD 光、擊退 0.5；點與點間隔 0.1、波末再 0.1；同類共用 0.5 秒命中冷卻；結束 1 秒＋定身 1
      smiteStorm: { hp: 0.75, chance: 0.2, cooldown: 35, lead: 1.5, waves: 7, fixed: [0, 45, 90, 135], count: 10, step: 3.5, gap: 0.1, waveGap: 0.1, radius: 2.5, delay: 1, coef: 1, stat: "ad", element: "light", knockback: 0.5, share: 0.5, postDelay: 1, daze: 1 },
      // 追跡星落：40%；4＋玩家數×3 顆，每 0.1 秒一顆落在英雄身邊 6.5 格內，以 3.2 格／秒追著英雄，1.2 秒後圓 r1.5 0.4×AD 光
      starfall: { chance: 0.4, cooldown: 9, post: 0.55, base: 4, perPlayer: 3, spread: 6.5, interval: 0.1, speed: 3.2, delay: 1.2, radius: 1.5, coef: 0.4, stat: "ad", element: "light" },
      // 墜曜終式：生命 < 50%；無敵、1.5 秒移到場中心 → 2 秒後 4 輪（每輪 2 顆、間隔 0.25、輪後 5 秒）隕星：圓 r5 預警 2 秒 4×AP 火、暈眩 1.5，
      //   命中後 4 波子火球（每波 round(24×lerp(0.7,1,特殊技能倍率)) 顆、錯開半格、每 0.175 秒）速 5、射程 35、0.65×AD 火；結束 3 秒＋定身 2
      doom: { hp: 0.5, cooldown: 110, move: 1.5, initDelay: 2, rounds: 4, perRound: 2, gap: 0.25, interval: 5, radius: 5, delay: 2, coef: 4, stat: "ap", element: "fire", stun: 1.5,
        subCount: 24, subMin: 0.7, subWaves: 4, subGap: 0.175, subSpeed: 5, subRange: 35, subR: 0.2, subCoef: 0.65, subStat: "ad", postDelay: 3, daze: 2 },
      // ---- Rage（雙刃）----
      // 雙刃交擊（普攻）：通道 0.65 → 第一斬 0.4×AD（無擊退）→ 通道 0.25 → 第二斬 0.8×AD 擊退 1.25；6 點多邊形近似扇形 r6.5 半角 55°；收 0.4
      rageAtk: { range: 6.5, cooldown: 4, first: 0.65, second: 0.25, delay: 0.05, post: 0.4, radius: 6.5, arcDeg: 110, firstCoef: 0.4, secondCoef: 0.8, stat: "ad", knockback: 1.25, knockbackTime: 0.25 },
      // 疾刃追衝：(生命＋護盾)/最大生命 < 75%、40%；通道 0.65 → 0.25 秒前衝 15 格，矩形 5.5×15 0.5×AD、擊退 2.5／0.65；
      //   命中者 0.05 秒後被拉回首領身旁（反向半徑 0.5–1）、擊飛 1.5，再 0.1 秒後第二包（規格係數 0）
      dashAttack: { range: 15, ratio: 0.75, chance: 0.4, cooldown: 8, channel: 0.65, distance: 15, duration: 0.25, width: 5.5, length: 15, delay: 0.05, coef: 0.5, stat: "ad", knockback: 2.5, knockbackTime: 0.65, unstoppable: 0.9, pullDelay: 0.05, pullTime: 0.6, pullRadius: [-1, -0.5], knockup: 1.5, secondDelay: 0.1, secondCoef: 0 },
      // 映界擾視：比例 < 50%；通道 2 → 全場擊退 2.5／0.85 → 0.2 秒後迷惘 90 層（要求 99，上限 90）16 秒：受到治療 −90%；收 1.5
      massDelusion: { ratio: 0.5, cooldown: 60, channel: 2, post: 1.5, knockback: 2.5, knockbackTime: 0.85, delay: 0.2, stacks: 90, duration: 16 },
      // 封式脈衝：比例 < 40%；7 個隨機落點，每隔 0.5–1.5 秒一個：圓 r3.5 預警 1.5 秒 0.2×AD 擊飛 1、封式 5 秒（Q/W/E/R 不能施放，已有就刷新）
      massSilence: { ratio: 0.4, cooldown: 16, count: 7, interval: 1, gapScale: [0.5, 1.5], delay: 1.5, radius: 3.5, coef: 0.2, stat: "ad", knockup: 1, silence: 5 },
    },
    // 死亡獎勵（BOSS_PRIMUS.md OnDeath）：星塵＝Range(16, 16＋1) 整數＋難度 bossKillBonusStardust（easy 0／normal 2／hard 4／nightmare 7；catalogs/settings_and_pools.json）
    //   ＋每個 Evil 清醒夢 3（本作沒有清醒夢＝0）。本作沒有星塵貨幣：照房間修飾器「星塵遍地」換成夢塵（×0.4）。
    death: { stardust: [16, 16], difficultyStardust: { easy: 0, normal: 2, hard: 4, nightmare: 7, limbo: 7 }, dustPerStardust: 0.4 },
    // 結局（OATH_ENDING_FLOW.md、oath_flow_parameters.json sceneSingleton）：真正死亡 → 4.5 秒白幕 → 再 4＋0.5 秒（t=9）傳送到門檻、回滿、Daze 4、無限 25% 緩速
    //   → 再 3 秒（t=12）鏡頭 5 秒 EaseInOutQuad 回原、移除白幕、可用光柱 → 使用光柱：全體 Daze beforeCutsceneDelay＋1、等 beforeCutsceneDelay 2.5 → 結局演出 → 完成才結算。
    // 規格的終局區在 room.0054（首領房本身）遠處：門檻 (20.84,123.1,−531.9)、光柱 (20.43,123.16,−479.92)，兩點相距約 52、光柱在門檻 forward（+Z）方向。
    //   原版首領房（room.spec_0054）：轉換器把這一段走廊平移到場地右邊（房間 params.ending，優先使用）。下面的 threshold／pillar 只給舊的手做開口環
    //   （room.pivot_ring：同一個開口環裡，門檻在下方片塊、光柱在上方片塊，相距 34）。鏡頭「縮放索引 7」假設＝1.6 倍。
    ending: {
      whiteFade: 4.5, recover: 4.5, walkArea: 3, // 4.5／4＋0.5／3 秒（名義 t=4.5、9、12）
      cameraZoom: 1.6, cameraBack: 5, daze: 4, slow: 0.25, jitter: 1.5, deathGuard: 3600,
      beforeCutsceneDelay: 2.5, pillarRange: 2.6, // 光柱互動距離＝一般祭壇（session INTERACT_RANGE）；OnUse 的「7 格內人數」不擋流程
      threshold: { x: 23, y: 41, dir: -Math.PI / 2 }, pillar: { x: 23, y: 7 },
      // 結局演出（規格 director，長度由 timeline 決定）：本作 7 秒，英雄走向光柱（依角色 id 對應動作，找不到用第一個）。完成回呼才標記 world.flags.ending。
      director: { seconds: 7, actions: [{ kind: "walkIn", seconds: 5 }], byHero: {} },
      flag: "pureWhiteDream",
    },
  },
};

// 樞光庭的手做房間（舊版：舊存檔、圖鑑預覽、測試用；現在的房間池是原版房間 room.spec_0057／0055／0054，見 spec_rooms.js）
// theme "pivotlight"：無反光方形石板、同心結構、外框亮線；色盤 #282C47 #505D7D #9BABC1 #F4DDAB，見 zone_briefs.json
const ROOMS = [
  {
    // 規格 Room_Primus_Start_0：起點有多面刻度柱
    id: "room.pivot_gate", kind: "room", behavior: "rest", nameKey: "room.pivot_gate.name",
    params: {
      type: "rest", theme: "pivotlight", w: 30, h: 24,
      landmarks: [
        { type: "pivotPillar", x: 7.2, y: 6.2, w: 1.6, h: 1.6 }, { type: "pivotPillar", x: 21.2, y: 6.2, w: 1.6, h: 1.6 },
        { type: "pivotPillar", x: 14.2, y: 9.2, w: 1.6, h: 1.6 },
      ],
      scatter: { trees: 0, rocks: 0 },
      clearZones: [{ x: 9, y: 4, w: 12, h: 14 }],
      spawnZones: [],
      altar: { x: 15, y: 13 },
    },
  },
  {
    // 規格 Room_Primus_Combat_0：途中以折面門廊辨識（規格房間沒有刷怪規則、disableRewards＝true、出口靠「敲門」：Shrine_PrimusDoor，見交接文件）
    id: "room.pivot_porch", kind: "room", behavior: "rest", nameKey: "room.pivot_porch.name",
    params: {
      type: "rest", theme: "pivotlight", w: 24, h: 36,
      landmarks: [
        { type: "porchFold", x: 5, y: 7, w: 2.4, h: 4 }, { type: "porchFold", x: 16.6, y: 7, w: 2.4, h: 4 },
        { type: "porchFold", x: 5, y: 16, w: 2.4, h: 4 }, { type: "porchFold", x: 16.6, y: 16, w: 2.4, h: 4 },
        { type: "porchFold", x: 5, y: 25, w: 2.4, h: 4 }, { type: "porchFold", x: 16.6, y: 25, w: 2.4, h: 4 },
      ],
      scatter: { trees: 0, rocks: 0 },
      clearZones: [{ x: 8, y: 2, w: 8, h: 32 }],
      spawnZones: [],
      altar: { x: 12, y: 6 },
      primusDoor: { x: 12, y: 3.2, knockDelay: 1.5, stun: 10, knockback: 6, cutscene: 4 }, // 規格 Shrine_PrimusDoor（delay、knockback 未收錄數值，假設）
    },
  },
  {
    // 規格 Room_Primus_Boss_0：首領房使用大型開口環；中央平台半徑 9.2，外圈 8 塊可破碎扇環到半徑 20
    id: "room.pivot_ring", kind: "room", behavior: "arena", nameKey: "room.pivot_ring.name",
    params: {
      type: "boss", theme: "pivotlight", w: 46, h: 46,
      arena: { center: { x: 23, y: 23 }, radius: 20 },
      landmarks: [
        { type: "ringPrism", x: 1, y: 1, w: 4, h: 4 }, { type: "ringPrism", x: 41, y: 1, w: 4, h: 4 },
        { type: "ringPrism", x: 1, y: 41, w: 4, h: 4 }, { type: "ringPrism", x: 41, y: 41, w: 4, h: 4 },
      ],
      scatter: { trees: 0, rocks: 0 },
      clearZones: [{ x: 3, y: 3, w: 40, h: 40 }],
      spawnZones: [{ x: 21, y: 14, w: 4, h: 4 }],
      altar: { x: 23, y: 23 },
    },
  },
];

const ZONE = {
  // 規格 Zone_Primus（catalogs/zones.json）：3 節點特殊生成（useSpecialGeneration、specialNodes 3）、無商人／事件、停用房間修飾器、zoneTier −1
  id: "zone.pivotlight", kind: "zone", behavior: "branchingMap", nameKey: "zone.pivotlight.name", sourceRef: "zone.0008",
  params: {
    tier: -1, specOrder: 0, specName: "Zone_Primus",
    order: 99, // branchingMap 驗證必填；也會讓沒有 zonePlan 的舊存檔路線多一區（見交接文件：zoneOrder 應排除 tier −1）
    disableRoomModifiers: true, // 規格 disableRoomModifiers=1（run.js roomModsFor 需要讀這欄，見交接文件）
    bossDrop: null, // 規格 skipBossSoulFlow=true：沒有首領靈魂祭壇
    ending: "pureWhiteDream", // 首領倒下後的結局（規格 Primus_Ending → GameManager.ConcludePureWhiteDream）
    entry: { rift: "Rift_Sidetrack_TheDream", afterTier: 3 }, // 規格 RoomRifts：最後一區（寂鐘原）首領房出口旁出現「初始之夢」支線裂隙
    world: { numOfNodes: { x: 3, y: 3 }, numOfMerchants: { x: 0, y: 0 }, numOfEvents: { x: 0, y: 0 }, specialNodes: 3, useSpecialGeneration: true },
    // 原版房間（規格 room.0057 起點、room.0055 門廊、room.0054 首領房，tools/import_spec_rooms.mjs 轉換）；舊的手做房間留在 legacyRoomPools
    roomPools: specRoomPools("zone.pivotlight"),
    legacyRoomPools: { start: ["room.pivot_gate"], combat: ["room.pivot_porch"], merchant: [], boss: ["room.pivot_ring"] },
    // 規格 spawn_Primus_Boss：只有三誓斷界者、initialDelay 1。門廊房沒有刷怪規則 → 不寫 combat（generateEncounter 回傳 none＝進房即清）
    encounters: { boss: { bosses: ["enemy.trioath"], initialDelay: 1 } },
    // 敲門（規格 Shrine_PrimusDoor.cs＋official_parameter_overrides：delay 0、knockback 1.25／0.25、maxTotalUseCount 1）：
    //   全員 Daze delay＋2 → delay 秒後暈 10 秒、門口範圍內的英雄被推離門 → 1 秒後播 director → 完成回呼：解除暈眩、LoadNode(to = 2)。
    //   假設：範圍 DewCollider 半徑沒收錄（4）；director 長度由 timeline 決定（4 秒，可略過）。src/sim/batches/zone_special_primus_door.js
    primusDoor: { delay: 0, dazeExtra: 2, stun: 10, knockback: 1.25, knockbackTime: 0.25, range: 4, directorDelay: 1, director: 4 },
  },
  refs: { rooms: ROOMS.map((r) => r.id), enemies: ["enemy.trioath"] },
};

const locale = {
  "zone.pivotlight.name": "樞光庭",
  "room.pivot_gate.name": "刻度柱前庭", "room.pivot_porch.name": "折面門廊", "room.pivot_ring.name": "開口環", // 本作命名（依 zone_briefs 地標描述）
  "enemy.trioath.name": "三誓斷界者", "enemy.trioath.title": "守在初始之夢門前的界域守衛", // 稱號本作命名
  "enemy.trioath.form.force": "第一誓・巨刃", "enemy.trioath.form.adapt": "第二誓・術式", "enemy.trioath.form.rage": "第三誓・雙刃", // 本作命名
  "enemy.trioath.ending": "純白之夢", // 規格結局 PureWhiteDream
  "enemy.trioath.pillar": "F　走入光柱", "enemy.trioath.threshold": "初始之夢的門檻", // 本作命名（終局光柱的互動提示）
  // 入口：寂鐘原（tier 3）首領房清房後出口旁的「初始之夢」裂隙（src/run/session.js、hud.js）；本作文字（規格提示 meetTheBeginning）
  "ui.prompt.dreamRift": "觸碰初始之夢的裂隙", "ui.prompt.dreamRiftConfirm": "再按一次：前往樞光庭（回不來）",
  // 樞光庭的出口：門廊的門（規格 InGame_Interact_Knock「敲門」）、起點房出口的確認（規格「是／取消」，本作再按一次 F）
  "ui.prompt.knock": "敲門", "ui.prompt.exitConfirm": "再按一次：前往折面門廊",
  // 樞光庭起點房的神器給予者（規格 Shrine_ArtifactGiver「看一看」、Artifact_ATaleOfTheChamber；名稱本作命名）
  "ui.prompt.rmm.artifact": "看一看：{name}（星塵 60 → 夢塵）", "artifact.taleOfTheChamber.name": "密室的故事",
  // 結算畫面的結局名（run.result.ending；src/ui/screen_results.js）
  "ui.results.ending.pureWhiteDream": "結局・純白之夢", "ui.results.endingSub.pureWhiteDream": "三誓斷界者倒下，你走進了初始之夢的光裡",
  "fx.ult.trioathAdapt": "第二誓・術式", "fx.ult.trioathRage": "第三誓・雙刃",
  "fx.ult.trioathGoldRain": "裂空刃雨", "fx.ult.trioathDoom": "墜曜終式", "fx.ult.trioathSmite": "巡空落擊",
  "fx.ult.trioathDelusion": "映界擾視", "fx.ult.trioathSilence": "封式脈衝",
};

const need = (p, fields) => fields.filter((f) => typeof p[f] !== "number").map((f) => `參數 ${f} 必須是數字`);
const behaviors = {
  primusTrioath: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed", "ad", "ap"]), ...["moves", "adaptation", "phaseSwitch", "rageShield", "droppedBlades", "death", "ending"].filter((k) => !p[k] || typeof p[k] !== "object").map((k) => `參數 ${k} 必須是物件`)] },
};

const assets = [{ contentId: "enemy.trioath", event: "sprite", asset: { type: "sprite", painter: "spTrioath" } }];

export default { definitions: [TRIOATH, ...ROOMS, ZONE], locale, behaviors, assets };
