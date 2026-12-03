// 曙核守望者（規格 Mon_Special_BossLightElemental，enemy.0057，隱藏首領 isHiddenBoss=1）與首領房「曙光囚庭」的資料（＋召喚備援「曙塵」）。
// AI 在 src/sim/batches/zone_special_light*.js，畫面在 src/render/zone_packs/zone_special_light.js；由 zone_special.js 合併。交接見 docs/zones/special_light.md。
// 規格：portable/BOSS_LIGHT_ELEMENTAL.md、LIGHT_ELEMENTAL_BEAMS.md／_LIGHTNING.md／_SUMMON.md、light_elemental_parameters.json、
//   behavior/csharp/Mon_Special_BossLightElemental.cs、Ai_*BossLightElemental*.cs、At_*BossLightElemental*.cs、BossLightElementalKillBehavior.cs。
// 寫法同 zone_special_maw.js：telegraph 預警、daze 施放後首領被定住的時間（規格 StartDaze）、cooldown 冷卻、range AI 射程（At castMethod）；
//   coef 係數、stat 用 AD 或 AP（AP → 魔法）、element 元素。角度單位是「度」，正值＝順時針（規格 Unity yaw，俯視時與本作螢幕座標同向）。

const WARDEN = {
  // 名稱「曙核守望者」照 portable/art/BOSS_BATCH8_ART.md enemy.0057
  id: "enemy.light_warden", kind: "enemy", behavior: "lightWarden", nameKey: "enemy.light_warden.name", titleKey: "enemy.light_warden.title", sourceRef: "enemy.0057", boss: true,
  params: {
    // 規格 EntityStatus.baseStats：maxHealth 13200、AD／AP 55、mana 0、armor 0；EntityControl：baseAgentSpeed 0（不會走）、outerRadius 1.5；
    //   populationCost 2；OnStartServer 永久 Unstoppable（boss_unstoppable）；rotateSpeed 720°/秒。
    hp: 13200, ad: 55, ap: 55, armor: 0, speed: 0, radius: 1.5, mass: 99, cost: 2, unstoppable: true, thinkInterval: 0.25, rotateSpeed: 720, hiddenBoss: true,
    // 登場演出（本作設計）：先看整座光牢 → 推近懸浮光核 → 拉回英雄。首領在 onBossSpawn 移到場地中心。
    intro: {
      seconds: 3.6,
      shots: [
        { t: 0, focus: { boss: true, dy: 3 }, zoom: 0.85, ease: 1 },
        { t: 1.3, focus: { boss: true, dy: -0.4 }, zoom: 1.55, ease: 0.6 },
        { t: 2.6, focus: { boss: true, dy: -0.4 }, zoom: 1.75, ease: 0.5 },
        { t: 3.15, focus: "hero", zoom: 1, ease: 0.45 },
      ],
    },
    // ---- 主 AI（Mon_Special_BossLightElemental.AIUpdate）----
    //   召喚優先；Time.time − lastMain 嚴格 > mainSkillIntervalTime − 12×M（M＝特殊技能倍率，OnStartServer 快取）時：
    //   先抽 Random.value，< 0.75 且生命 < beamBarrageHpThreshold＋0.1×M → 掃射光陣；否則生命 < lightningHpThreshold → 追跡雷落；成功才記 lastMain。
    //   都沒有 → 定向光束（射程看普攻）。lastMain 初值＝建立時刻 − 35 ＋ 12。門檻精確浮點 0.8500000238418579／0.6600000262260437。
    startMainSkillDelayTime: 12, mainSkillIntervalTime: 35, mainSkillSpecialScale: 12,
    barrageChance: 0.75, barrageSpecialBonus: 0.1,
    lightningHpThreshold: 0.8500000238418579, beamBarrageHpThreshold: 0.6600000262260437,
    enabled: { beamAtk: true, summon: true, lightning: true, beamBarrage: true },
    // 獨特獎勵：St_U_WorldCracker（＝本作 skill.world_cracker 裂界巨震）；隱藏首領 GetUniqueRewardChance＝1。首領靈魂祭壇照一般流程（規格沒有 skipBossSoulFlow）。
    bossDrop: { id: "skill.world_cracker", chance: 1 },
    // 規格 BossLightElementalKillBehavior（房間清空時）：開 sunLight、jail 材質 Emission 在 fadeDuration 3 秒淡到黑、兩張 decal 的 ColorFactor 3 秒迴圈淡向 0.9。
    killFade: { fadeDuration: 3, alphaLoop: 3, decalTarget: 0.9 },
    // 共用光束子體（Ai_Mon_Special_BossLightElemental_Beam）：0.85×AP 光（Default 來源 → 本作算魔法）；EaseInQuad；front 1.25；
    //   Box 1.35×40（offset 20，Transform 1 倍）；每 0.025 秒查一次、同一光束對同一人間隔 0.25；age 嚴格 > duration 才銷毀；origin＝施放者位置。
    beam: { coef: 0.85, stat: "ap", element: "light", front: 1.25, length: 40, width: 1.35, checkInterval: 0.025, hitInterval: 0.25 },
    moves: {
      // 定向光束（At_BeamAtk＝attackAbilityPreset：充能 1、冷卻 3、castMethod None radius 40；Spawner range r40）：
      //   生命 ≤ 0.6 時偏角 [10,−10,0,20,−20]，其餘 [10,−10,0]（attacks[1].hpThreshold＝inf）；每位英雄以預測強度、時距 0.75 算預測角再加偏角。
      //   Daze 1.65、預警 0.75 → 每角一道光束（duration 0.15、damageMultiplier 1.35 → 1.1475×AP）。
      beamAtk: { range: 40, cooldown: 3, telegraph: 0.75, daze: 1.65, duration: 0.15, mult: 1.35, predictDelay: 0.75,
        attacks: [{ hp: 0.6000000238418579, angles: [10, -10, 0, 20, -20] }, { hp: Infinity, angles: [10, -10, 0] }] },
      // 掃射光陣（At_BeamBarrage：冷卻 4、Cone length 40、預測時距 0.5）：四段，每段「預警（只標起始角）→ 光束依角度對旋轉 → 段後」；
      //   damageMultiplier 不覆寫（1 → 0.85×AP）；外層 postDelay 1.5 只算 Daze（名目 17.55 秒、Daze 19.05 秒）。角度直接 Lerp，不取最短弧。
      //   cinematic：本作設計，放招前 1.6 秒的鎖定過場（之後才開始第一段預警，不改變任何預警→判定時間）。
      beamBarrage: { range: 40, cooldown: 4, predictDelay: 0.5, postDelay: 1.5, cinematic: 1.6,
        phases: [
          { telegraph: 1.2000000476837158, duration: 3, post: 0.5, angles: [[6, 160], [3, 140], [-3, -140], [-6, -160]] },
          { telegraph: 0.800000011920929, duration: 2.75, post: 0.5, angles: [[0, 90], [90, 180], [180, 270], [270, 360]] },
          { telegraph: 0.800000011920929, duration: 2.75, post: 0.5, angles: [[45, 135], [135, 225], [225, 315], [315, 405]] },
          { telegraph: 1, duration: 2.75, post: 1, angles: [[0, 90], [45, 135], [90, 180], [135, 225], [180, 270], [225, 315], [270, 360], [315, 405]] },
        ] },
      // 追跡雷落（At_Lightning：冷卻 4、Target range 40、施法 0.25）：Spawner targetRange r40、10 發、間隔 1（末發也等）、
      //   每發從 40 內的敵對目標均勻抽一個、預測（強度 Random.value、時距 0.8）＋平面化單位球×3；沒有目標沿用上一發（初值＝自己前方 3）。
      //   子體（InstantDamage）延遲 1.25、圓 r3、1.2×AP 魔法光、HitOnce、無擊退。Daze＝postDelay 1＋10×1＝11 秒（生成器 10 秒就結束）。
      lightning: { range: 40, cooldown: 4, channel: 0.25, count: 10, interval: 1, spread: 3, predictDelay: 0.8, postDelay: 1, front: 3, delay: 1.25, radius: 3, coef: 1.2, stat: "ap", element: "light" },
      // 環衛召集（At_Summon：冷卻 20、None radius 40；maxPopulation 6、冷卻倍率 Lerp(0.7, 4, (場上人口−自身 2)÷(6×難度人口倍率−2))，有 clamp）：
      //   entries 依序＝霜燧峰冰元素、礦潮穴暗元素、熔脊火元素（summonEntryTypes 順序）；數量＝entries 數＋英雄數（excludeDeadPlayers＝false）＝單人 4；
      //   每 0.35 秒一隻（末隻也等）、位置＝英雄＋隨機方向×Range(3, 5.5)（LinearSweep 校正）、面向英雄；等級＝環境等級＋3（本作沒有怪物等級，見交接文件）。
      //   每隻：召喚物護盾 0×最大生命（3 秒）＋首領自盾 0.075×最大生命（3 秒，每隻各一面、不合併）。Daze＝4×0.35＋6.5＝7.9 秒。
      //   本作對照：冰元素＝enemy.rimedancer（冰棱舞者）、暗元素＝enemy.gloomshard（幽晶碎核）、火元素＝enemy.cinderwalker（裂焰行者）；
      //   某個 id 在內容裡找不到時改召 fallback（本作的「曙塵」）。
      summon: { range: 40, cooldown: 20, entries: ["enemy.rimedancer", "enemy.gloomshard", "enemy.cinderwalker"], fallback: "enemy.light_mote",
        bonusLevel: 3, distance: [3, 5.5], interval: 0.3499999940395355, post: 6.5, excludeDead: false,
        selfShield: 0.07500000298023224, selfShieldTime: 3, summonShield: 0, summonShieldTime: 3,
        maxPopulation: 6, populationMultiplier: 1, cdMultEmpty: 0.699999988079071, cdMultFull: 4 },
    },
  },
};

const MOTE = {
  // 本作設計（召喚備援）：規格三種元素的內容 id 若被改名或移除，環衛召集改召這個。懸浮的小光塵，靠近後原地脈衝。名稱本作命名。
  id: "enemy.light_mote", kind: "enemy", behavior: "lightMote", nameKey: "enemy.light_mote.name", sourceRef: "enemy.0057.summonFallback",
  params: {
    hp: 300, ad: 30, ap: 30, speed: 4.2, radius: 0.5, mass: 0.6, cost: 1, spawnTime: 0.5, thinkInterval: 0.25,
    moves: {
      // 脈衝：2 格內、預警 0.6 秒、圓 r1.6、1×AD 光、冷卻 2.5、收 0.4（本作設計）
      pulse: { range: 2, cooldown: 2.5, delay: 0.6, post: 0.4, radius: 1.6, coef: 1, stat: "ad", element: "light" },
    },
  },
};

// 首領房「曙光囚庭」（規格 Room_Special_FragmentOfRadiance_Boss，scene level10：刷怪規則 spawn_Underground_Boss → mpool_Underground_Boss（只有曙核守望者）、
//   initialDelay 0、清房開出口、清房時播 BossLightElementalKillBehavior；地圖格範圍約 91×95，實際可走區規格沒有收錄）。
//   theme "lightJail"（本作設計：地底暗石、淡金光紋、薄青陰影，外圈 8 根光牢稜柱）。場地圓半徑規格沒有收錄 → 假設 17。
const ROOMS = [
  {
    id: "room.light_jail", kind: "room", behavior: "arena", nameKey: "room.light_jail.name", sourceRef: "Room_Special_FragmentOfRadiance_Boss",
    params: {
      type: "boss", theme: "lightJail", w: 44, h: 44,
      arena: { center: { x: 22, y: 22 }, radius: 17 },
      specialBoss: "enemy.light_warden", // 主線：特殊房間依這欄生成首領（見交接文件）
      bossDrop: { id: "skill.world_cracker", chance: 1 }, // 主線：這個房間的首領靈魂祭壇改用這個獨特掉落（見交接文件）
      landmarks: [
        // 光牢稜柱：在場地圓外（半徑約 19.5），角度 22.5°＋45°×k，正下方留出入口
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
          const a = ((22.5 + 45 * k) * Math.PI) / 180;
          return { type: "lightJailPrism", x: +(22 + Math.cos(a) * 19.5 - 0.8).toFixed(2), y: +(22 + Math.sin(a) * 19.5 - 0.8).toFixed(2), w: 1.6, h: 1.6 };
        }),
        // 四角的碎晶簇
        { type: "lightShardCluster", x: 1.2, y: 1.2, w: 3, h: 2.4 }, { type: "lightShardCluster", x: 39.8, y: 1.2, w: 3, h: 2.4 },
        { type: "lightShardCluster", x: 1.2, y: 40.4, w: 3, h: 2.4 }, { type: "lightShardCluster", x: 39.8, y: 40.4, w: 3, h: 2.4 },
      ],
      scatter: { trees: 0, rocks: 0 },
      clearZones: [{ x: 4, y: 4, w: 36, h: 36 }],
      spawnZones: [{ x: 20, y: 20, w: 4, h: 4 }],
      altar: { x: 22, y: 22 },
    },
  },
];

const locale = {
  "enemy.light_warden.name": "曙核守望者", "enemy.light_warden.title": "囚於地底光牢的曙光之核", // 稱號本作命名
  "enemy.light_mote.name": "曙塵", // 本作命名（召喚備援）
  "room.light_jail.name": "曙光囚庭", // 本作命名
  // 招式名照規格包文件標題（LIGHT_ELEMENTAL_*.md）；死亡演出本作命名
  "fx.ult.lightBarrage": "掃射光陣", "fx.ult.lightStorm": "追跡雷落", "fx.ult.lightSummon": "環衛召集", "fx.ult.lightDawn": "光牢消融",
};

const need = (p, fields) => fields.filter((f) => typeof p[f] !== "number").map((f) => `參數 ${f} 必須是數字`);
const obj = (p, fields) => fields.filter((k) => !p[k] || typeof p[k] !== "object").map((k) => `參數 ${k} 必須是物件`);
export const LIGHT_MOVES = ["beamAtk", "beamBarrage", "lightning", "summon"];
const behaviors = {
  lightWarden: {
    kinds: ["enemy"],
    validate: (p) => [
      ...need(p, ["hp", "radius", "speed", "ad", "ap", "startMainSkillDelayTime", "mainSkillIntervalTime", "lightningHpThreshold", "beamBarrageHpThreshold"]),
      ...obj(p, ["moves", "beam", "enabled"]),
      ...(p.moves ? LIGHT_MOVES.filter((m) => !p.moves[m]).map((m) => `缺少招式 ${m}`) : []),
      ...(Array.isArray(p.moves?.beamBarrage?.phases) && p.moves.beamBarrage.phases.length ? [] : ["beamBarrage.phases 必須是非空陣列"]),
      ...(Array.isArray(p.moves?.summon?.entries) && p.moves.summon.entries.length ? [] : ["summon.entries 必須是非空陣列"]),
    ],
  },
  lightMote: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed"]), ...obj(p, ["moves"]), ...(p.moves?.pulse ? [] : ["缺少招式 pulse"])] },
};

const assets = [
  { contentId: "enemy.light_warden", event: "sprite", asset: { type: "sprite", painter: "lightWardenSprite" } },
  { contentId: "enemy.light_mote", event: "sprite", asset: { type: "sprite", painter: "lightMoteSprite" } },
];

export default { definitions: [WARDEN, MOTE, ...ROOMS], locale, behaviors, assets };
