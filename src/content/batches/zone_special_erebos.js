// 無晝引路者（規格 Mon_Special_BossErebos，enemy.0056，隱藏首領 isHiddenBoss=1）與它的場上裝置（雙式浮標、置域黑渦）、首領房「無晝星庭」的資料。
// AI 在 src/sim/batches/zone_special_erebos*.js，畫面在 src/render/zone_packs/zone_special_erebos.js；由 zone_special.js 合併。交接見 docs/zones/special_erebos.md。
// 規格：portable/BOSS_EREBOS.md、EREBOS_*.md、erebos_parameters.json、behavior/csharp/*Erebos*.cs；入口：NYX_INTRUSION.md、Ge／Quest／RoomMod_TheConsortOfNight*.cs。
// 寫法同 zone_special_maw.js：channel 通道（At channel.duration）、post 收招（At postDelay）、cooldown 冷卻、range AI 射程（castMethod range）、
//   coef 係數、stat 用 AD 或 AP（AP→魔法）、element 元素；時間單位秒、距離單位格（＝規格的 Unity 單位）。
// 規格的多邊形環帶（遞進波紋三圈、折境移位強化段）照頂點的最小／最大半徑寫成 inner／outer，判定用距離區間（近似：頂點接縫的細部忽略）。

// ---------------------------------------------------------------- 首領

const EREBOS = {
  // 名稱「無晝引路者」照 portable/art/BOSS_BATCH8_ART.md enemy.0056；稱號本作命名
  id: "enemy.erebos", kind: "enemy", behavior: "erebosGuide", nameKey: "enemy.erebos.name", titleKey: "enemy.erebos.title", sourceRef: "enemy.0056", boss: true,
  params: {
    // 規格 EntityStatus.baseStats：maxHealth 13200、AD／AP 52、maxMana 100、armor 0；EntityControl：baseAgentSpeed 4.5、outerRadius 1.22。
    //   OnCreate：永久 Unstoppable＋Se_Mon_Ink_BossDeathInterrupt（轉階前致死鎖 1 血）。populationCost 1。決策 0.25 秒（本作首領的決策週期）。
    hp: 13200, ad: 52, ap: 52, mana: 100, armor: 0, speed: 4.5, radius: 1.22, mass: 99, cost: 1, unstoppable: true, thinkInterval: 0.25,
    // 登場演出（本作設計）：規格 dazeAfterSpawnDuration 2 → 演出 3.6 秒內吃掉。先看整座星庭 → 推近空白的兜帽 → 拉回英雄。
    intro: {
      seconds: 3.6,
      shots: [
        { t: 0, focus: { boss: true, dy: 3 }, zoom: 0.85, ease: 1 },
        { t: 1.3, focus: { boss: true, dy: -0.4 }, zoom: 1.55, ease: 0.7 },
        { t: 2.6, focus: { boss: true, dy: -0.4 }, zoom: 1.8, ease: 0.4 },
        { t: 3.15, focus: "hero", zoom: 1, ease: 0.45 },
      ],
    },
    // 規格 Mon_Special_BossErebos 的 chance 欄位（canonical）：每次決策擲 Random.value，嚴格 < chance × dt（dt＝決策間隔 0.25）。
    chances: { starRain: 0.65, teleport: 0.25, tormentor: 0.35, meteor: 0.15, ripple: 0.35, gaze: 0.25, blackhole: 0.15, antiGravity: 0.15 },
    // 血量門檻（嚴格小於）：凝視 < 0.75、浮標 < 0.9、逆墜群域 < 0.4（且已轉階）
    gates: { gaze: 0.75, tormentor: 0.9, antiGravity: 0.4 },
    // 轉階入口（規格 EntityEventOnTakeDamage）：生命嚴格 < 0.4（canonical phaseChangeHealthThreshold，非 C# 初值 0.5）→ 下一 tick 生命設 最大生命×0.4；
    //   遞進波紋 maxCharges／addedCharges 改 3（不重設冷卻）；AddStatBonus：護甲 flat 50、abilityHastePercentage 15（本作：冷卻 ÷ 1.15，假設）。
    phaseChange: {
      threshold: 0.4, armorFlat: 50, hastePct: 15, rippleCharges: 3,
      // 規格 Se_Mon_Special_BossErebos_PhaseChange（canonical）：stagger 2.5（固定）→ 隱藏模型 → spawnGazeDelay 1 → 傳送到中心；
      //   右／前／左／後四方向：外圈凝視（中心＋方向×mapRadius 22，方向指向下一個外圈點）→ 0.2 → 內圈凝視（中心＋方向×18.5，偶數縱向、奇數橫向）→ 0.2；
      //   八條都只覆寫 duration 17.5（其餘照凝視：castDelay 4、普通傷害）。→ spawnWhiteholeDelay 2.5 → 白渦 14 秒（排斥曲線，tick 與末爆照黑渦）
      //   → spawnSeedDelay 3 → 6 顆墜星核心（半徑 13、角度 60°×j、每 0.35，統一在「現在＋2」解除 Daze，依 j%幻膚數 套幻膚）→ 等白渦結束 → 現形 → postDelay 5 → 結束。
      //   whiteholeTelegraphDelay 1.25 有配置但序列沒讀（不額外等待）。
      stagger: 2.5, spawnGazeDelay: 1, mapRadius: 22, secondGazeDistance: 18.5, gazeSpawnInterval: 0.2, gazeDuration: 17.5,
      spawnWhiteholeDelay: 2.5, whiteholeDuration: 14, spawnSeedDelay: 3, seedCount: 6, seedDaze: 2, seedRadius: 13, seedInterval: 0.35, postDelay: 5,
      // 排斥曲線（keys：[時間, 值, 入切線, 出切線]，兩端夾住）：距離 5.5→3.5、生命週期 −1.5→−1.1（負值＝推開）
      repelByDist: [[0, 5.5, 0, 0], [1, 3.5, -4.5133, -4.5133]],
      repelOverLife: [[0, -1.5, 2.6364, 2.6364], [0.2, -1.1, 0, 0], [1, -1.1, 0, 0]],
      // 本作設計：只把「不能互動」的開場（stagger 2.5＋消失 1）做成電影運鏡 3.5 秒；之後的八道凝視、白渦、星核都是可閃躲的實際戰鬥（英雄不鎖、可受傷）。
      cutscene: 3.5,
    },
    // 規格 GetUniqueReward：Gem_U_LastStarlight（本作 essence.last_starlight「殘星守望」）；隱藏首領的獨特獎勵機率 1（同暮顎吞誓者）。首領靈魂照一般流程（規格沒有 skipBossSoulFlow）。
    death: { uniqueReward: "essence.last_starlight", uniqueChance: 1 },
    moves: {
      // ---- 普攻：弧列落星（At_Mon_Special_BossErebos_Atk → AtkSpawner → AtkInstance）----
      // At：1 充能（初始滿）、冷卻 4、Point range 9（radius 4）、施法 0.5、後延遲 0.5。
      // 生成器：dir＝normalize(落點−施放者)，弧心＝落點−dir×8；第 j 點＝弧心＋Yaw(50−25j)×(dir×8)（50、25、0、−25，不含 −50）；每 0.1 秒一份（末份也等）。
      // 子體：立即在點上預警，1 秒後圓 r3.5 1×AP 光、向外擊退 2.25／0.25；四份各自結算（可重複命中）。
      atk: { range: 9, cooldown: 4, channel: 0.5, post: 0.5, count: 4, interval: 0.1, curveRadius: 8, arcDeg: 100, delay: 1, radius: 3.5, coef: 1, stat: "ap", element: "light", knockback: 2.25, knockbackTime: 0.25 },
      // ---- 灼隕（At_Meteor → Ai_Meteor）----
      // 1 充能、初始 0（先走冷卻）、冷卻 35、實例存活鎖冷卻；Point range 20、施法 1、後延遲 1.35；預測 delay 8 秒（只用來選點）。
      // 子體：在點上預警＋隕體 12 秒（11.75 秒停隕體、0.25 秒後爆發）→ 圓 r11.5：3×AP＋目標最大生命 15%（相加）火；非 CC 免疫者擊飛 3（只是視覺擊飛）。
      meteor: { range: 20, cooldown: 35, startEmpty: true, channel: 1, post: 1.35, predict: 8, delay: 12, fallAt: 11.75, radius: 11.5, coef: 3, stat: "ap", maxHpRatio: 0.15, element: "fire", knockup: 3 },
      // ---- 遞進波紋（At_Ripple → Ai_Ripple）----
      // 1 充能（轉階後 3／補 3）、初始 0、冷卻 10、minimumDelay 1；Point range 13、施法 0.5、後延遲 0.01；預測 delay 1.25。
      // 依序四圈：預警 → 等 delay 1＋addedDelay 0.25×i → 命中（名目 1、2.25、3.75、5.5 秒）；傷害 1.5×AP×(1＋0.25i)、向外擊退 2.5／0.25。
      // 範圍：圓 r2、環帶 4.5–6、9–11、14–16.7（42／42／62 頂點多邊形，近似成距離區間）。
      ripple: { range: 13, cooldown: 10, startEmpty: true, minDelay: 1, channel: 0.5, post: 0.01, predict: 1.25, delay: 1, addedDelay: 0.25, coef: 1.5, coefStep: 0.25, stat: "ap", knockback: 2.5, knockbackTime: 0.25,
        rings: [{ inner: 0, outer: 2 }, { inner: 4.5, outer: 6 }, { inner: 9, outer: 11 }, { inner: 14, outer: 16.7 }] },
      // ---- 折境移位（At_Teleport → Ai_Teleport → Teleport_Instance）----
      // 1 充能、初始 0、冷卻 15、施法 0.65（施法中不可阻擋）、後延遲 0.15。選點：四角 中心＋(±22, ±22)，第一個距離 ≤ 18 的角 → 中心＋normalize(自己−角)×Range(0,5)＋單位圓×Range(0,10)；
      //   否則 8 格內最近的敵人 → 自己＋normalize(自己−敵人)×10；都沒有就用預設點（中心＋單位圓×Range(1, 10＋4)，亂數一定先耗）。
      // 實例：隱藏模型、Daze 0.65＋1.25＋0.5、無碰撞 0.65；0.01＋0.65 秒後在落點預警 → 1.25 秒後現身爆發：圓 r4.5 1×AP、向外擊退 2.5／0.25；
      //   已轉階：再預警 1 秒 → 環帶 6.5–10（42 頂點，近似）1×AP、向外擊退（SetDirection）。
      teleport: { cooldown: 15, startEmpty: true, channel: 0.65, post: 0.15, corner: 22, minCornerDistance: 18, cornerJitter: 5, cornerSpread: 10, distance: 10, searchRange: 8,
        teleportDuration: 0.65, endDelay: 1.25, extraDaze: 0.5, radius: 4.5, coef: 1, stat: "ap", knockback: 2.5, knockbackTime: 0.25, enhancedDelay: 1, enhancedInner: 6.5, enhancedOuter: 10 },
      // ---- 退步星瀑（At_StarRain → StarRain_Spawner → StarRain_Instance）----
      // 1 充能（初始滿）、冷卻 8、Target range 13、施法 0.6、後延遲 0.5。生成器：5 發／間隔 0.2（轉階：+3 發、間隔 5×0.2/8＝0.125，生成窗仍 1 秒）；
      //   頻道＝間隔×發數＋postDelay 0.8。距離 ≤ 8 先退步 10 格（Yaw −90…75 每 15° 找最遠可走方向；位移 N×I−0.1 秒、EaseInOutSine、可能走 3.5 橫偏曲線）。
      //   每發：落點＝目標簡單預測（整數強度 0／1、delay 1）＋單位圓×Range(0,5)；飛行 1 秒落地：圓 r1.8 1×AP、向外擊退 1.25／0.25。
      starRain: { range: 13, cooldown: 8, channel: 0.6, post: 0.5, count: 5, interval: 0.2, enhancedAdded: 3, innerPost: 0.8, minDistance: 8, backStep: 10, curveSize: 3.5,
        flight: 1, deviation: 5, radius: 1.8, coef: 1, stat: "ap", knockback: 1.25, knockbackTime: 0.25 },
      // ---- 穿域凝視（At_Gaze → Gaze_Spawner → Gaze_Instance）----
      // 1 充能（初始滿）、冷卻 35、實例存活鎖冷卻；施法／後延遲 0、alwaysCastImmediately（不佔動作，其他招進行中也能放）。
      // 生成器：3 條＋RoundToInt(特殊技能難度)；Poisson 抽點（間距 8、邊長 40、15 次、距離 [r,2r]）；方向＝baseAngle[0,360)＋Range(0.75,1.25)×(360/條數 整數除)×i；每 0.5 秒一條。
      // 子體：預警 castDelay 4 → 首擊 2×AP 光（擊退硬設 3.5／0.15，方向＝目標−中心）→ 持續 22 秒：每 >0.35 秒 0.35×AP 光（只打英雄／召喚物、沿線方向擊退 1／0.15）。
      //   光束長 60、SphereCast 半徑＝width 1.5（判定寬 3，近似成矩形，兩端半圓忽略）。
      gaze: { cooldown: 35, count: 3, minDistance: 8, area: 40, tries: 15, interval: 0.5, castDelay: 4, duration: 22, length: 60, width: 1.5, tickInterval: 0.35,
        initCoef: 2, tickCoef: 0.35, stat: "ap", element: "light", initKnockback: 3.5, knockbackTime: 0.15, tickKnockback: 1 },
      // ---- 雙式浮標（At_SpawnTormentor → SpawnTormentor_Spawner → _Slow／_Attacker）----
      // 1 充能（初始滿）、冷卻 35、實例存活鎖冷卻（生成器）；施法 1.5（不可阻擋）、後延遲 1。施法開始抽 Random.value > 0.5 → 緩速型，否則攻擊型（等號走攻擊型）。
      // 生成器：9 具、間隔 0.08；Poisson 抽點（間距 7、邊長 35、每 active 30 次、距離 [r,3r]；先試 5 個隨機點，都失敗就硬放一個）。
      tormentor: { cooldown: 35, channel: 1.5, post: 1, count: 9, interval: 0.08, minDistance: 7, area: 35, tries: 30, seedTries: 5, slowChance: 0.5, slow: "enemy.erebos_slowbuoy", attacker: "enemy.erebos_beambuoy" },
      // ---- 置域黑渦（At_SpawnBlackhole → Ai_SpawnBlackhole → SpawnBlackhole_Instance），已轉階才會用 ----
      // 1 充能（初始滿）、冷卻 45、實例存活鎖冷卻、施法／後延遲 0.01（不可阻擋）。生成點＝房間中心＋單位圓×Range(3,20)（沒有正規化）；頻道 castDelay 2＋postDelay 1.5。
      // 黑渦 9 秒：每 >0.1 秒 r3.5 內 最大生命 7.5%×傷害曲線(0.5→1)；吸引＝距離曲線(q)×生命曲線(u)（q＝clamp01((距離−4)/6)，沒有半徑截斷）；
      //   結束 r4 內 最大生命 55%。只打非怪物（不傷其他敵人）。
      blackhole: { cooldown: 45, channel: 0.01, post: 0.01, spawnRange: [3, 20], castDelay: 2, postDelay: 1.5, duration: 9, tickInterval: 0.1, tickRadius: 3.5, tickRatio: 0.075,
        distanceBounds: [4, 10], explodeRadius: 4, explodeRatio: 0.55, vortex: "enemy.erebos_vortex",
        dmgOverLife: [[0, 0.5, 1.4315, 1.4315], [1, 1, 0.1685, 0.1685]],
        attractByDist: [[0, 5.5, -1.5042, -1.5042], [0.2863, 4.5454, 0.8784, 0.8784], [0.5111, 5.576, -1.2793, -1.2793]], // 最後 key 約 0.511（不補到 1）
        attractOverLife: [[0, 1.5, 2.6364, 2.6364], [0.2, 1.1, 0, 0], [1, 1.1, 0, 0]] },
      // ---- 逆墜群域（At_AntiGravity → AntiGravity_Spawner → AntiGravity_Instance），已轉階且生命 < 0.4 ----
      // 1 充能（初始滿）、冷卻 45、實例存活鎖冷卻、施法／後延遲 0.01（不可阻擋）。生成器：10＋存活英雄數（單人 11）、間隔 0.08、startDelay 1、minCastDuration 4.2、postDelay 2.5；
      //   抽點：英雄 4.2 秒預測點當 initialPoints（規格取 Vector2(x, y)——y 是高度，所以落在 z＝−20 的邊上；照規格保留，見交接文件）＋Poisson（間距 8、邊長 40、30 次、[r,3r]）。
      // 子體：預警 2.5 → 半徑 7 內的人暈眩（浮空）1.5＋1.5＋0.15；下降時重新查範圍：2×AP、擊飛、暈眩 1（新進圈的也吃）。
      antiGravity: { cooldown: 45, channel: 0.01, post: 0.01, base: 10, interval: 0.08, startDelay: 1, minCastDuration: 4.2, postDelay: 2.5, area: 40, minDistance: 8, tries: 30,
        childDelay: 2.5, radius: 7, up: 1.5, float: 1.5, down: 0.15, endStun: 1, coef: 2, stat: "ap" },
    },
  },
};

// ---------------------------------------------------------------- 場上裝置（規格是 AbilityInstance，不是實體）
// 本作做成「不能被打、沒有碰撞」的敵方實體，只為了有自己的像素外觀；summonerId＝首領（首領倒下一起消失）。不要標 boss。
// 傷害一律用首領的 AP（規格：實例的 CastInfo.caster＝首領）。hp 只是佔位（打不到）。

const SLOW_BUOY = {
  // 規格 Ai_Mon_Special_BossErebos_SpawnTormentor_Slow：存活 20 秒、半徑 4；每邏輯步範圍內的敵人（排除怪物、CC 免疫）
  //   給 Se_..._SpawnTormentor_Slow（slowAmount 50、狀態 timer 0.85，已有就重設 timer）。名稱本作命名（美術：低伏緩流）。
  id: "enemy.erebos_slowbuoy", kind: "enemy", behavior: "erebosSlowBuoy", nameKey: "enemy.erebos_slowbuoy.name", sourceRef: "Ai_Mon_Special_BossErebos_SpawnTormentor_Slow",
  params: { hp: 1, ad: 0, ap: 0, speed: 0, radius: 0.5, mass: 99, cost: 0, spawnTime: 0.35, thinkInterval: 0.25, duration: 20, field: 4, slow: 0.5, slowTimer: 0.85 },
};
const BEAM_BUOY = {
  // 規格 Ai_..._SpawnTormentor_Attacker：firstDelay 1.5、duration 20、radius 4、cooldownTime 4、atkUpDistance 2.25、beamCount 3（間距 15°）；
  //   光束（_Attacker_Instance）：castDelay 1（前方落地預警）→ beamDuration 0.8：長度曲線 1→9.5、半徑 0.35、每 ≥0.025 秒檢查、每人每道一次 0.75×AP 光。名稱本作命名（美術：直線聚光）。
  id: "enemy.erebos_beambuoy", kind: "enemy", behavior: "erebosBeamBuoy", nameKey: "enemy.erebos_beambuoy.name", sourceRef: "Ai_Mon_Special_BossErebos_SpawnTormentor_Attacker",
  params: {
    hp: 1, ad: 0, ap: 0, speed: 0, radius: 0.5, mass: 99, cost: 0, spawnTime: 0.35, thinkInterval: 0.25,
    firstDelay: 1.5, duration: 20, searchRadius: 4, cooldown: 4, upDistance: 2.25, beamCount: 3, spreadDeg: 15, predict: 1,
    beam: { castDelay: 1, duration: 0.8, interval: 0.025, radius: 0.35, hitBoxLength: 10, coef: 0.75, stat: "ap", element: "light", lengthCurve: [[0, 1, 0.2869, 0.2869], [1, 9.5, 18.206, 18.206]] },
  },
};
const VORTEX = {
  // 置域黑渦／白渦的中心（規格 SpawnBlackhole_Instance 的外觀）：本作用裝置實體畫旋轉暗核（白渦時換成蒼白、碎光外偏）。名稱本作命名。
  id: "enemy.erebos_vortex", kind: "enemy", behavior: "erebosVortex", nameKey: "enemy.erebos_vortex.name", sourceRef: "Ai_Mon_Special_BossErebos_SpawnBlackhole_Instance",
  params: { hp: 1, ad: 0, ap: 0, speed: 0, radius: 0.6, mass: 99, cost: 0, spawnTime: 0.3, thinkInterval: 0.25 },
};

// ---------------------------------------------------------------- 首領房

// 規格 Room_Special_TheConsortOfNight_Boss（怪物池 mpool_TheConsortOfNIght_Boss、規則 spawn_TheConsortOfNight_Boss，只有無晝引路者）。
//   場地中心 Erebos_BossRoomCenter；招式用到的距離：四角 ±22、凝視外圈 22、凝視／逆墜抽點區 40×40、浮標 35×35 → 本作 50×50、中心 (25,25)、場地半徑 22（假設：規格沒收錄場地圓）。
//   theme "erebosnight"（本作設計：煤黑星砂地、黯紫星脈、冷白刻線）；四角斷裂的星軌碑當地標（矩形障礙，畫法在主題 props）。
const ROOMS = [
  {
    id: "room.erebos_starcourt", kind: "room", behavior: "arena", nameKey: "room.erebos_starcourt.name",
    params: {
      type: "boss", theme: "erebosnight", w: 50, h: 50,
      arena: { center: { x: 25, y: 25 }, radius: 22 },
      specialBoss: "enemy.erebos", // 主線：特殊房間依這欄生成首領（見交接文件）
      landmarks: [
        { type: "erebosMonolith", x: 1, y: 1, w: 3, h: 3 }, { type: "erebosMonolith", x: 46, y: 1, w: 3, h: 3 },
        { type: "erebosMonolith", x: 1, y: 46, w: 3, h: 3 }, { type: "erebosMonolith", x: 46, y: 46, w: 3, h: 3 },
        { type: "erebosShard", x: 1.4, y: 22.5, w: 1.6, h: 5 }, { type: "erebosShard", x: 47, y: 22.5, w: 1.6, h: 5 },
      ],
      scatter: { trees: 0, rocks: 0 },
      clearZones: [{ x: 4, y: 3, w: 42, h: 44 }],
      spawnZones: [{ x: 23, y: 15, w: 4, h: 4 }],
      altar: { x: 25, y: 25 },
    },
  },
];

const locale = {
  "enemy.erebos.name": "無晝引路者", "enemy.erebos.title": "從長夜之外前來接走星辰的引路者", // 稱號本作命名
  "enemy.erebos.phase": "白渦轉階", // 規格文件名稱（EREBOS_PHASE_CHANGE.md）
  "enemy.erebos_slowbuoy.name": "緩流浮標", "enemy.erebos_beambuoy.name": "聚光浮標", "enemy.erebos_vortex.name": "黑渦之核", // 本作命名
  "room.erebos_starcourt.name": "無晝星庭", // 本作命名
  // 大招字卡（招式名稱照規格文件標題）
  "fx.ult.erebosWhitehole": "白渦・排星", "fx.ult.erebosReturn": "無晝回歸",
  "fx.ult.erebosMeteor": "灼隕", "fx.ult.erebosGaze": "穿域凝視", "fx.ult.erebosTormentor": "雙式浮標",
  "fx.ult.erebosBlackhole": "置域黑渦", "fx.ult.erebosAntiGravity": "逆墜群域",
};

const need = (p, fields) => fields.filter((f) => typeof p[f] !== "number").map((f) => `參數 ${f} 必須是數字`);
const obj = (p, fields) => fields.filter((k) => !p[k] || typeof p[k] !== "object").map((k) => `參數 ${k} 必須是物件`);
const EREBOS_MOVES = ["atk", "meteor", "ripple", "teleport", "starRain", "gaze", "tormentor", "blackhole", "antiGravity"];
const behaviors = {
  erebosGuide: {
    kinds: ["enemy"],
    validate: (p) => [
      ...need(p, ["hp", "radius", "speed", "ad", "ap"]),
      ...obj(p, ["moves", "chances", "gates", "phaseChange", "death"]),
      ...(p.moves ? EREBOS_MOVES.filter((m) => !p.moves[m]).map((m) => `缺少招式 ${m}`) : []),
      ...(p.moves?.ripple?.rings?.length === 4 ? [] : ["遞進波紋必須有 4 圈"]),
    ],
  },
  erebosSlowBuoy: { kinds: ["enemy"], validate: (p) => need(p, ["hp", "radius", "duration", "slow", "slowTimer"]) },
  erebosBeamBuoy: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "firstDelay", "duration", "cooldown", "beamCount"]), ...obj(p, ["beam"])] },
  erebosVortex: { kinds: ["enemy"], validate: (p) => need(p, ["hp", "radius"]) },
};

const assets = [
  { contentId: "enemy.erebos", event: "sprite", asset: { type: "sprite", painter: "erebosGuideSprite" } },
  { contentId: "enemy.erebos_slowbuoy", event: "sprite", asset: { type: "sprite", painter: "erebosSlowBuoySprite" } },
  { contentId: "enemy.erebos_beambuoy", event: "sprite", asset: { type: "sprite", painter: "erebosBeamBuoySprite" } },
  { contentId: "enemy.erebos_vortex", event: "sprite", asset: { type: "sprite", painter: "erebosVortexSprite" } },
];

export default { definitions: [EREBOS, SLOW_BUOY, BEAM_BUOY, VORTEX, ...ROOMS], locale, behaviors, assets };
