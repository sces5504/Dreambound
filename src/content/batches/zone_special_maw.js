// 暮顎吞誓者（規格 Mon_Special_BossMaw，enemy.0058，隱藏首領 isHiddenBoss=1）與棘契伴獸（Sum_BossMaw_MoonlightPact_Fenrir）、首領房「噬誓窟」的資料。
// AI 在 src/sim/batches/zone_special_maw*.js，畫面在 src/render/zone_packs/zone_special_maw.js；由 zone_special.js 合併。交接見 docs/zones/special_maw.md。
// 規格：portable/BOSS_MAW.md、MAW_*.md、maw_parameters.json、behavior/csharp/*BossMaw*.cs；入口流程 Ge／Quest／RoomMod_CallOfTheRavenous.cs。
// 寫法同 zone_special_primus.js：channel 通道（預警）、delay 判定延遲、post 收招（Daze）、cooldown 冷卻、range AI 射程（At castMethod 的 length／range／radius）；
//   coef 係數、stat 用 AD 或 AP（AD→物理、AP→魔法；暗羽換位規格明寫 Physical 來源，另標 type）、element 元素。
// 多邊形判定以扇形（radius＋arcDeg）近似，註明「近似」（collider 的局部 Transform 全是 1 倍、無旋轉，只有 Chomp backRange 旋轉 180°）。

const MAW = {
  // 名稱「暮顎吞誓者」照 portable/art/BOSS_BATCH8_ART.md enemy.0058
  id: "enemy.maw_devourer", kind: "enemy", behavior: "mawDevourer", nameKey: "enemy.maw_devourer.name", titleKey: "enemy.maw_devourer.title", sourceRef: "enemy.0058", boss: true,
  params: {
    // 規格 EntityStatus.baseStats：maxHealth 12400、AD／AP 50、armor 0；EntityControl：baseAgentSpeed 5、outerRadius 0.65。永久 Unstoppable（OnCreate）。
    hp: 12400, ad: 50, ap: 50, armor: 0, speed: 5, radius: 0.65, mass: 99, cost: 2, unstoppable: true, thinkInterval: 0.25,
    // 登場：規格 OnCreate 原生協程等 4 秒，若此時還在演出中就吼叫並 Daze 1.5。本作把演出拉長到 5 秒，第 4 秒推近顎甲（吼）；Daze 落在演出＋恢復時間內。鏡頭本作設計。
    intro: {
      seconds: 5,
      shots: [
        { t: 0, focus: { boss: true, dy: 3 }, zoom: 0.9, ease: 1 },
        { t: 1.6, focus: { boss: true, dy: -0.4 }, zoom: 1.4, ease: 0.7 },
        { t: 3.9, focus: { boss: true, dy: -0.4 }, zoom: 1.9, ease: 0.25 }, // 吼
        { t: 4.5, focus: "hero", zoom: 1, ease: 0.45 },
      ],
    },
    roar: { at: 4, daze: 1.5 },
    // 規格 Mon_Special_BossMaw：totalSkillList 十項（順序、chance、checkRange、customRange 照 JSON），每場洗牌取前 maxSkillCountToUse=8；
    //   生命 < 0.35 用 8 項、< 0.75 用 phase1SkillCount 6、其餘 phase0SkillCount 4（嚴格小於，可回升）。每項抽 random < chance×dt（dt＝決策間隔 0.25）。
    skillList: [
      { move: "annihilation", chance: 0.2, checkRange: false, customRange: 0 },
      { move: "moonlightPact", chance: 0.4, checkRange: false, customRange: 0 },
      { move: "purgatory", chance: 0.45, checkRange: false, customRange: 0 },
      { move: "cataclysm", chance: 0.15, checkRange: false, customRange: 0 },
      { move: "scatterShot", chance: 0.45, checkRange: true, customRange: 0 },
      { move: "pillarOfFlame", chance: 0.3, checkRange: true, customRange: 0 },
      { move: "darkSpear", chance: 0.65, checkRange: true, customRange: 0 },
      { move: "precisionShot", chance: 0.25, checkRange: true, customRange: 0 },
      { move: "shadowOverdrive", chance: 0.35, checkRange: false, customRange: 10 },
      { move: "chainReaction", chance: 0.2, checkRange: true, customRange: 0 },
    ],
    maxSkills: 8, tiers: { phase1: 0.75, phase2: 0.35, counts: [4, 6, 8] }, shadowWalkChance: 0.4,
    // 規格 Se_..._ShieldConversion：每 0.25 秒把上限更新為 缺少生命×0.15；距上次受傷 > 6 秒且盾 < 上限時每秒補 最大生命×0.01。初始盾 0、計時欄位初值 0。
    shieldConversion: { ratio: 0.15, recharge: 6, perSecond: 0.01, update: 0.25 },
    // 規格 OnDeath：3.5 秒後在倒下處建立 Shrine_CallOfTheRavenous（噬願餘核），SetItemReward(St_U_BigChomp, 1)（隱藏首領 GetUniqueRewardChance=1）；skipBossSoulFlow=true（沒有首領靈魂祭壇）。
    //   祭壇：skillCount 3、skillBonusLevel 3、restoredSkillBonusLevel 3、maxTotalUseCount 1；「毀棄」還回被末日之口吞掉的記憶／「吸收」讓之後的末日之口變成 Shrine_ScaredMaw。見交接文件（session 掛點）。
    skipBossSoul: true,
    death: { shrineDelay: 3.5, shrine: "mawRemnantCore", uniqueReward: "skill.big_chomp", uniqueChance: 1, skillCount: 3, skillBonusLevel: 3, restoredSkillBonusLevel: 3 },
    moves: {
      // ---- 普攻（At_Atk，attackAbilityPreset）----
      // 雙段裂擊：At 冷卻 3、射程 castMethod length 4.5；Ai 第一段通道 0.7 → First：衝 2 格／0.15 秒、Box 4.5×5（offset 1）1×AD 暗、不擊退；
      //   第二段通道 0.3 → Second：衝 3 格／0.15 秒、同 Box 1.5×AD 暗、擊退 2.5／0.25（施放方向）；Daze 0.4。damageGracePeriod 0.075（本作：判定時刻＝衝刺開始＋0.075）。
      atk: { range: 4.5, cooldown: 3, first: 0.7, second: 0.3, post: 0.4, width: 4.5, length: 5, offset: 1, grace: 0.075, firstDash: 2, secondDash: 3, dashTime: 0.15, firstCoef: 1, secondCoef: 1.5, stat: "ad", element: "dark", knockback: 2.5, knockbackTime: 0.25 },
      // ---- 主 AI 在隨機表前先判定（At_ShadowWalk：充能 2、冷卻 3、射程 18、施放中不可阻擋）----
      // 暗羽換位：通道 0.3（不可選取＋無碰撞，沒有無敵）同時朝目標偏轉整數 Random.Range(30,−30)＝−29…30 度位移 4.5 格（EaseInOutQuad）；
      //   之後 7 輪、每 0.075 秒：落點＝隨機目標預測（強度 0.25–1、時距 0.35）＋平面單位球×6；預警 0.35 → 0.12 秒後圓 r1.5 0.8×AP（物理來源）暗、不擊退
      shadowWalk: { range: 18, cooldown: 3, charges: 2, initDelay: 0.3, dashDis: 4.5, yawMin: -29, yawMax: 30, count: 7, interval: 0.075, delay: 0.35, dmgDelay: 0.12, radius: 1.5, spread: 6, fallbackSpread: 2, predict: [0.25, 1], coef: 0.8, stat: "ap", type: "physical", element: "dark" },
      // ---- 隨機技能表 ----
      // 裂影刺：At 冷卻 8.5、通道 0.65、收 0.5、射程 length 13；Dash 5 格／0.2 秒、Box 2.5×10（offset 3.5）沿衝刺掃掠（近似：起點到終點的聯集矩形）1.8×AD 暗、不擊退；
      //   命中者暈眩 0.55，並在 0.075 秒內被移到「名目終點沿前方的投影點＋0.35 隨機」（拉到刺擊軸線上）
      darkSpear: { range: 13, cooldown: 8.5, channel: 0.65, post: 0.5, dash: 5, dashTime: 0.2, width: 2.5, length: 10, offset: 3.5, grace: 0.075, coef: 1.8, stat: "ad", element: "dark", stun: 0.55, displace: 0.075, jitter: 0.35 },
      // 燼柱飛種：At 冷卻 12、通道 0.5、收 1、射程 length 10；5 點：基準＝前方 3.5＋1，第 i 點再往前 3.5×i、i>0 橫偏 Random(0,3) 左右交替；
      //   同時射出 5 顆種火（飛行 0.5＋0.2×i 秒），抵達後 0.05 秒圓 r3.125 2.25×AP 火、擊飛 1
      pillarOfFlame: { range: 10, cooldown: 12, channel: 0.5, post: 1, count: 5, step: 3.5, deviation: 3, interval: 0.2, duration: 0.5, delay: 0.05, radius: 3.125, coef: 2.25, stat: "ap", element: "fire", knockup: 1 },
      // 遠近散羽：At 冷卻 15（施放到結束才開始算）、射程 radius 10；random < 0.5 遠射。近射通道 0.65、扇角 ±30；遠射通道 1.1、扇角 ×1.35＝±40.5；五發含兩端等分；
      //   近射：射程 8、速 90、r0.5、1.5×AD 暗、擊退 2／0.25；遠射：射程 18、速 70、r0.9、2×AD 暗、擊退 4／0.25；首撞即毀。近射把冷卻設成 8.5（scaled）。收 1.15。
      scatterShot: { range: 10, cooldown: 15, shortCooldown: 8.5, longChance: 0.5, shots: 5, maxAngle: 30, longAngleMul: 1.35, castShort: 0.65, castLong: 1.1, post: 1.15, front: 0.75, stat: "ad", element: "dark", knockbackTime: 0.25,
        short: { dist: 8, speed: 90, r: 0.5, coef: 1.5, knockback: 2 }, long: { dist: 18, speed: 70, r: 0.9, coef: 2, knockback: 4 } },
      // 聚束獵射：At 冷卻 24、射程 range 15、施放中不可阻擋；瞄準 2.5 秒（轉速 80×Lerp(5,1,距離/4) 度／秒、預測強度 0.5–1、自身 SmoothDamp 0.1）→ Daze 0.5，
      //   沿「平滑後角度」射出：前移 1、射程 18、速 200、r1、穿透、2.5×AP（魔法）、擊退 3／0.25、暈眩 1。本作：判定以沿線矩形一次結算（速 200 一 tick 走 3.3 格，彈體只畫外觀）
      precisionShot: { range: 15, cooldown: 24, aim: 2.5, post: 0.5, rotSpeed: 80, maxMult: 5, minMult: 1, threshold: 4, smooth: 0.1, predict: [0.5, 1], front: 1, dist: 18, speed: 200, r: 1, coef: 2.5, stat: "ap", knockback: 3, knockbackTime: 0.25, stun: 1 },
      // 連鎖曜爆：At 冷卻 30（結束才算）、射程 range 10；等 0.5 → 取 18 內目標預測 1 秒＋隨機方向×Range(0,4) 定點 → 預警 1 秒 → Daze 1.5 同時建立：
      //   圓 r5.5、每 0.4 秒一跳共 15 跳（0–5.6 秒）0.35×AP 光（魔法、DOT）；每跳若首領也在圈內，回復 缺少生命×0.02×圈內敵人數
      chainReaction: { range: 10, cooldown: 30, startDelay: 0.5, cast: 1, post: 1.5, maxRange: 18, deviation: 4, radius: 5.5, ticks: 15, interval: 0.4, coef: 0.35, stat: "ap", element: "light", heal: 0.02 },
      // 交錯裂弧：At 冷卻 25（結束才算）；通道 2.2；等 0.5 後 6 輪每 0.15 秒定一個角度（random > 0.5 隨機方向，否則預測；再偏 ±15°）並預警；
      //   通道完成後 Daze 1.5，每 0.15 秒左右交替射出一道裂弧（前移 0.5、射程 21.5、速 80→5 減速 110、r2.8、穿透）2×AP 暗；只打首領前方半空間的人；最後再等 0.6
      annihilation: { range: 15, cooldown: 25, channel: 2.2, startDelay: 0.5, count: 6, interval: 0.15, post: 1.5, maxRange: 18, randomChance: 0.5, yawJitter: 15, predict: [0.5, 1], front: 0.5, dist: 21.5, speed: 80, minSpeed: 5, accel: 110, r: 2.8, coef: 2, stat: "ap", element: "dark" },
      // 棘契伴獸：At 冷卻 20、冷卻與施放都鎖到伴獸死亡；不可阻擋 2 秒；0.75 秒後在身旁召喚伴獸（隨機朝向）→ 1.25 秒後變回原形
      moonlightPact: { cooldown: 20, summonDelay: 0.75, post: 1.25, summon: "enemy.maw_pactbeast", near: [2, 3.5] },
      // 噬回燼場：At 冷卻 18（結束才算）、通道 1.5、收 1.75、施放中不可阻擋；通道期間移到場地中心（EaseInOutQuad）；
      //   陷阱數＝5＋ceil(玩家數×0.5)＋RoundToInt(特殊技能倍率×2)（銀行家捨入），角度等分、半徑 Random[0.25R, 0.8R]，每 0.15 秒一個；
      //   陷阱繞中心 25°/秒（位置 SmoothDamp 0.25），>12 秒或 ≥0.65 秒後 r3 內有人就觸發 → 預警 0.7 → 圓 r3 1.8×AP、擊飛 0.8；每個被炸到的人放出一顆回復球飛向首領（4→30、加速 30），抵達時回復 當下缺少生命×0.05
      purgatory: { cooldown: 18, channel: 1.5, post: 1.75, base: 5, interval: 0.15, rMin: 0.25, rMax: 0.8, duration: 12, sense: 0.65, senseRadius: 3, rotation: 25, smooth: 0.25, delay: 0.7, radius: 3, coef: 1.8, stat: "ap", knockup: 0.8, orbSpeed: 4, orbMax: 30, orbAccel: 30, heal: 0.05 },
      // 落星災陣：At 冷卻 35（結束才算）；通道 4＋0.75＋0.75＝5.5 秒只封技能與普攻（可走），基礎移速 ×0.75（5→3.75）；護盾 最大生命×0.15（6 秒）、不可阻擋、AP +20%（6 秒）；
      //   0.75 秒後 5 顆、每 0.75 秒：落點＝15 內目標預測 1.5 秒＋隨機方向×Range(0,4.5)（沒有目標時身邊 15 內隨機）；每顆 2 秒後圓 r4 2.5×AP 光、擊飛 1；最後 0.75＋Daze 1
      cataclysm: { cooldown: 35, slow: 0.25, count: 5, maxRange: 15, interval: 0.75, deviation: 4.5, predictDelay: 1.5, cast: 4, transform: 0.75, afterMeteor: 0.75, post: 1, delay: 2, radius: 4, coef: 2.5, stat: "ap", element: "light", knockup: 1, shield: 0.15, buffTime: 6, apBonus: 0.2 },
      // 暗羽過載：At 冷卻 15、customRange 10；0.85 秒內護甲 +100、移速由 5 線性降到 0.5（只封技能與普攻）；結束後 0.35＋0.066×10 秒封技能，
      //   每 0.066 秒一枚飛彈：備用點＝身邊 Range(5,13)；8.5 內有人時 50% 改為預測（強度 0.55–1、1 秒）＋[0,3] 偏移，離首領 < 3 推到 3；飛 1 秒落地圓 r1.25 1×AP 暗、從落點擊退 1.25／0.25
      shadowOverdrive: { cooldown: 15, customRange: 10, maxSlow: 0.9, slowTime: 0.85, armor: 100, post: 0.35, count: 10, interval: 0.066, fallbackMin: 5, rangeMax: 13, rangeMin: 3, targetRange: 8.5, targetChance: 0.5, predict: [0.55, 1], predictDelay: 1, spread: 3, flight: 1, radius: 1.25, coef: 1, stat: "ap", element: "dark", knockback: 1.25, knockbackTime: 0.25 },
      // ---- 有配置但主 AI 不派送（規格：入口待驗）→ 本作同三誓斷界者的霜爪旋域：只保留行為，測試直接呼叫 ----
      // 追點吞咬：At 冷卻 20；起手把 5 格內的人擊退 4.5／0.55（無傷）；落點指示以 Lerp(8,6,t/2.5) 追目標 2.5 秒（離首領最多 20）→ 固定、0.15 秒後吞咬：
      //   Daze 2.55；0.25 秒後 0.3 秒衝到落點（衝刺中無敵）→ 0.15 秒後前方 9 點多邊形（近似扇形 r7 140°）、身後 14 點（近似扇形 r3.5 220°，旋轉 180°）2.5×AD、擊退 3／0.25；
      //   回復 缺少生命×0.1×前方命中數
      chomp: { cooldown: 20, pushRadius: 5, push: 4.5, pushTime: 0.55, track: 2.5, speed: [8, 6], maxRange: 20, fixDelay: 0.15, delay: 0.25, dashTime: 0.3, post: 2, atkDelay: 0.15, frontRadius: 7, frontArcDeg: 140, backRadius: 3.5, backArcDeg: 220, coef: 2.5, stat: "ad", knockback: 3, knockbackTime: 0.25, heal: 0.1 },
      // 越身連斬：At 冷卻 8.5、充能 2、射程 6.5；衝刺向量長＝距離−2.5（|長|<5 時改 5，近距會反向）、速 30；通道 1（預測 1 秒定向）→ 0.05 秒後
      //   外圈（18 點多邊形：近似 r4–5 的 170° 扇環）1.5×1.35×AD 暗、擊退 1.25／0.25、每命中回復 缺少生命×0.05；內圈（11 點：近似 r4 170° 扇形）1.5×AD（無元素、不回血）只打外圈沒打到的；
      //   Daze 1.75；0.5 秒後 random < 0.35×(0.5＋特殊技能倍率×0.5) 續斬：預測 0.75、通道 0.75 → 外圈（16 點：近似 r6.5 230°）1.5×2×AD 暗、擊退 2.5／0.3、回血；收 1
      sliceThroat: { range: 6.5, cooldown: 8.5, charges: 2, minDash: 5, lengthOffset: -2.5, dashSpeed: 30, channel: 1, post: 0.6, dmgDelay: 0.05, outerMin: 4, outerMax: 5, arcDeg: 170, innerRadius: 4, coef: 1.5, outerAmp: 1.35, stat: "ad", element: "dark", knockback: 1.25, knockbackTime: 0.25, heal: 0.05,
        daze: 1.75, rollDelay: 0.5, secondChance: 0.35, secondDelay: 0.75, second: { radius: 6.5, arcDeg: 230, amp: 2, knockback: 2.5, knockbackTime: 0.3, post: 1 } },
    },
  },
};

const PACT_BEAST = {
  // 規格 Sum_BossMaw_MoonlightPact_Fenrir：HP 1000、AD／AP 0（Summon 把施放者 AD／AP 同步成平值加成 → 本作召喚時複製首領的 AD／AP）、baseAgentSpeed 5.5、outerRadius 0.7、
  //   maxDuration ∞、5 格內索敵、無目標時跟隨首領。名稱與外觀原創（非狼型：懸浮多面甲核、短棱晶肢、環形尾片，照 BOSS_BATCH8_ART.md）。
  id: "enemy.maw_pactbeast", kind: "enemy", behavior: "mawPactBeast", nameKey: "enemy.maw_pactbeast.name", sourceRef: "Sum_BossMaw_MoonlightPact_Fenrir",
  params: {
    hp: 1000, ad: 0, ap: 0, speed: 5.5, radius: 0.7, mass: 3, cost: 0, spawnTime: 0.4, thinkInterval: 0.25, aggroRange: 5, followDistance: 3,
    moves: {
      // 棘契爪擊（At_MoonlightPact_Atk）：冷卻 2.5、通道 0.75、收 0.5、射程 length 2；0.05 秒後 Box 4×3（offset 1.5）1×AP（以伴獸自己的 AP）、無元素、不擊退
      atk: { range: 2, cooldown: 2.5, channel: 0.75, post: 0.5, delay: 0.05, width: 4, length: 3, offset: 1.5, coef: 1, stat: "ap" },
    },
  },
};

// 首領房「噬誓窟」（規格 Room_Special_CallOfTheRavenous_Boss，scene level9：地圖約 53.75×52.5、單一相機角、清房開出口、規則 spawn_CallOfTheRavenous_Boss）。
//   theme "mawden"（本作設計：煤黑地面、灰紫甲骨、暗紅燼縫）。場地圓（Room_BossArena）半徑規格沒有收錄 → 假設 17（噬回燼場的陷阱半徑 4.25–13.6）。
const ROOMS = [
  {
    id: "room.maw_den", kind: "room", behavior: "arena", nameKey: "room.maw_den.name",
    params: {
      type: "boss", theme: "mawden", w: 44, h: 44,
      arena: { center: { x: 22, y: 22 }, radius: 17 },
      specialBoss: "enemy.maw_devourer", // 主線：特殊房間依這欄生成首領（見交接文件）
      landmarks: [
        // 外圈的巨顎肋骨（矩形障礙，畫法在主題 props.mawRib）與四角的斷牙
        { type: "mawRib", x: 3, y: 9, w: 2, h: 5 }, { type: "mawRib", x: 39, y: 9, w: 2, h: 5 },
        { type: "mawRib", x: 3, y: 28, w: 2, h: 5 }, { type: "mawRib", x: 39, y: 28, w: 2, h: 5 },
        { type: "mawFang", x: 2, y: 2, w: 3, h: 3 }, { type: "mawFang", x: 39, y: 2, w: 3, h: 3 },
        { type: "mawFang", x: 2, y: 39, w: 3, h: 3 }, { type: "mawFang", x: 39, y: 39, w: 3, h: 3 },
      ],
      scatter: { trees: 0, rocks: 0 },
      clearZones: [{ x: 5, y: 3, w: 34, h: 38 }],
      spawnZones: [{ x: 20, y: 13, w: 4, h: 4 }],
      altar: { x: 22, y: 22 },
    },
  },
];

const locale = {
  "enemy.maw_devourer.name": "暮顎吞誓者", "enemy.maw_devourer.title": "吞下被毀之願的隱匿巨顎", // 稱號本作命名
  "enemy.maw_pactbeast.name": "棘契伴獸", // 規格美術文件命名
  "room.maw_den.name": "噬誓窟", // 本作命名
  "fx.ult.mawTier1": "暮顎・飢醒", "fx.ult.mawTier2": "暮顎・噬盡", // 技能數提升（本作命名）
  "fx.ult.mawAnnihilation": "交錯裂弧", "fx.ult.mawPact": "棘契伴獸", "fx.ult.mawPurgatory": "噬回燼場", "fx.ult.mawCataclysm": "落星災陣",
  "fx.ult.mawPrecision": "聚束獵射", "fx.ult.mawChain": "連鎖曜爆", "fx.ult.mawOverdrive": "暗羽過載",
  "fx.ult.mawChomp": "追點吞咬", "fx.ult.mawSlice": "越身連斬",
  "mawRemnantCore.name": "噬願餘核", // 戰後祭壇（規格 Shrine_CallOfTheRavenous；名稱照 MAW_REWARD_SHRINE.md）
  "mawRemnantCore.destroy": "毀棄：取回被吞下的記憶（+3 級）", "mawRemnantCore.absorb": "吸收：之後的末日之口不再吞噬", // 本作文案
};

const need = (p, fields) => fields.filter((f) => typeof p[f] !== "number").map((f) => `參數 ${f} 必須是數字`);
const obj = (p, fields) => fields.filter((k) => !p[k] || typeof p[k] !== "object").map((k) => `參數 ${k} 必須是物件`);
const MAW_MOVES = ["atk", "shadowWalk", "darkSpear", "pillarOfFlame", "scatterShot", "precisionShot", "chainReaction", "annihilation", "moonlightPact", "purgatory", "cataclysm", "shadowOverdrive", "chomp", "sliceThroat"];
const behaviors = {
  mawDevourer: {
    kinds: ["enemy"],
    validate: (p) => [
      ...need(p, ["hp", "radius", "speed", "ad", "ap", "maxSkills", "shadowWalkChance"]),
      ...obj(p, ["moves", "tiers", "shieldConversion", "death"]),
      ...(Array.isArray(p.skillList) && p.skillList.length === 10 ? [] : ["skillList 必須是 10 項"]),
      ...(p.moves ? MAW_MOVES.filter((m) => !p.moves[m]).map((m) => `缺少招式 ${m}`) : []),
      ...(p.skillList ?? []).filter((s) => !p.moves?.[s.move]).map((s) => `skillList 引用不存在的招式 ${s.move}`),
    ],
  },
  mawPactBeast: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed"]), ...obj(p, ["moves"]), ...(p.moves?.atk ? [] : ["缺少招式 atk"])] },
};

const assets = [
  { contentId: "enemy.maw_devourer", event: "sprite", asset: { type: "sprite", painter: "spMawDevourer" } },
  { contentId: "enemy.maw_pactbeast", event: "sprite", asset: { type: "sprite", painter: "spMawPactBeast" } },
];

export default { definitions: [MAW, PACT_BEAST, ...ROOMS], locale, behaviors, assets };
