// 晝蝕雙相者（規格 Mon_Special_BossPolaris，enemy.0060；無星之徑 StarlessPath 終局首領）與首領房、銀輝信標（Mon_Polaris NPC）的資料。
// AI 在 src/sim/batches/zone_special_polaris*.js，畫面在 src/render/zone_packs/zone_special_polaris.js。交接見 docs/zones/special_polaris.md。
// 規格：portable/BOSS_POLARIS.md、POLARIS_*.md、SUPPORT_POLARIS.md、polaris_parameters.json、behavior/csharp/*Polaris*.cs、StarlessPath_BossPolarisManager.cs。
// 寫法同 zone_special_primus.js：channel 通道（施法，受攻速）、delay 通道後到命中、post 收招、cooldown 冷卻、charges 充能、range AI 射程；
//   coef 係數、stat 用 AD 或 AP、type 傷害類型（規格 DamageType 0 Default／1 Physical／2 Magic；本作 Default 視為物理，假設）、element 元素。
// 碰撞形狀：DewCollider × Transform 局部縮放（colliderTransforms）；多邊形以扇形近似（註明「近似」）。

const POLARIS = {
  // 名稱「晝蝕雙相者」照 portable/art/BOSS_BATCH8_ART.md「enemy.0060」
  id: "enemy.polaris", kind: "enemy", behavior: "polarisBoss", nameKey: "enemy.polaris.name", titleKey: "enemy.polaris.title", sourceRef: "enemy.0060", boss: true,
  params: {
    // 規格 EntityStatus.baseStats：maxHealth 18000、AD／AP 44、護甲 0；EntityControl：outerRadius 0.7、baseAgentSpeed 5（Holy）；人口 1
    hp: 18000, ad: 44, ap: 44, speed: 5, radius: 0.7, mass: 99, cost: 1, unstoppable: true, thinkInterval: 0.25,
    monsterSpeed: 7.5, // SetMonsterPhase：baseAgentSpeed 7.5
    initialShield: { ratio: 0.5, seconds: 36000 }, // OnCreate CallDelayed：GiveShield(maxHealth×0.5, 36000 秒)
    armorBoost: { holy: 60, other: 50, durations: [32, 16, 8] }, // 首次受傷：三份 ArmorBoost（三份定長效果分段到期）
    // 出傷 processor：flat＝(目標最大生命×0.04＋目前生命×0.08＋目前護盾×0.2)×(originalAmount÷首領 AP)；轉場中 ×0
    adaptiveDamage: { maxHp: 0.04, currentHp: 0.08, currentShield: 0.2 },
    // 規格 Se_..._Adaptation（canonical：desiredCombatTime 160、HP 10～600 再 ×0.8、低傷 factor 1～6 → 速度 15%→0%、高傷 factor 12～20 → 傷害 0%→150%）
    adaptation: { desiredCombatTime: 160, hpPctMin: 10, hpPctMax: 600, hpScale: 0.8, lowFactor: [1, 6], speedPct: [0, 15], highFactor: [12, 20], damagePct: [0, 150], hurtWindow: 8 },
    // 規格 Se_..._Holy_PhaseShifter（canonical：cutsceneInitialDelay 3.5、explodeDelayInCutscene 7）、HealOverTime（8 跳、間隔 0.75/8、總量＝當時最大生命）
    //   演出長度 cutsceneSeconds 規格沒有（DewCutsceneDirector 時間軸未收錄）→ 本作設計 9 秒（fade 0.35＋爆發前 7＋爆發後 1.65）
    phaseChange: { initialDelay: 3.5, explodeDelay: 7, nearCenter: 4, nearCenterTime: 0.7, dashMin: 1, fadeLead: 0.35, cutsceneSeconds: 9, postDaze: 0.75, healTicks: 8 },
    codexPhases: [{ id: "monster", kills: 1, wait: 16 }], // 圖鑑預覽：致死才轉形 → 開場真的打倒一次走完轉場（src/run/codex_preview.js）
    // 本作設計：死亡演出（規格 StartPolarisDeath：死亡光 4.5 → 白 fade 4＋0.5 → 戰後整理 → 3 秒後 AfterFight；名目 12 秒）
    death: { cutsceneSeconds: 9, afterFight: 12 },
    // 召喚池（規格 Holy_Summon.spawnPool：熔地／洞窟／雪地各四型；順序照規格）→ 本作對應各區域包的敵人 id；缺的 id 會換成 summonFallback
    summonPools: [
      ["enemy.forgefist", "enemy.riftspider", "enemy.cinderwalker", "enemy.scorchtracker"], // Mon_LavaLand_Magmadon／InfernoSpider／FireElemental／SuperheatedWolf
      ["enemy.bellwarden", "enemy.gloomshard", "enemy.cragclaw", "enemy.misttail"], // Mon_DarkCave_Oppressor／DarkElemental／CaveSpider／NightOlm
      ["enemy.northoath", "enemy.rimedancer", "enemy.notchaxe", "enemy.rimestalker"], // Mon_SnowMountain_VikingWarrior／IceElemental／Scavenger／SnowWolf
    ],
    summonFallback: ["enemy.slatepincer", "enemy.bristlefoot", "enemy.mossbladder", "enemy.burlmaul"], // 本作：其他區域包不在時用森林怪
    moves: {
      // ================ Holy（晝相）================
      // 投焰普攻（At Holy_Atk：1 充能、冷卻 2.5、range 18、post 0.15）：生成器 prepare 0.55／throwInterval 0.065／afterThrow 0.35（皆 ÷ 攻速）；
      //   3 發，護盾破 +2、半血 +2；每點＝預測（時距 prepare＋interval×j）＋onUnitSphere 平面化×(發數×0.75)；尺寸 Lerp(0.8,1.2, 距離/13)；
      //   光彈（速 70、前方 0.5）落地爆炸：圓 r1.6×尺寸、0.4 AP 物理、命中附淨焰
      holyAtk: { range: 18, cooldown: 2.5, post: 0.15, prepare: 0.55, interval: 0.065, afterThrow: 0.35, count: 3, shieldBonus: 2, hpBonus: 2, spread: 0.75,
        sizeMin: 0.8, sizeMax: 1.2, sizeDist: 13, speed: 70, front: 0.5, radius: 1.6, coef: 0.4, stat: "ap", type: "physical" },
      // 晝隙位移（At Holy_Dash：2 充能、冷卻 9、施法 0.25、不可阻擋；Se speed 20、EaseOutQuad、隱藏模型、仍可被打）
      holyDash: { charges: 2, cooldown: 9, channel: 0.25, speed: 20, chance: 0.75, candStep: 25, candRadius: [0.1, 0.7], clamp: 8.5, crowdRadius: 8, nearSelf: 5, jitter: [0.9, 1.1] },
      // 瞬護甲幕（At Holy_ShortInvul：冷卻 30、施法 0.25；Se 2 秒 +500 護甲，不是無敵）。規格本體 AI 沒有派送 → 不放進 AI 鏈，只保留行為
      holyShortGuard: { cooldown: 30, channel: 0.25, armor: 500, duration: 2 },
      // 散焰（At Holy_ScatterFire：冷卻 6、Cone length 10、施法 0.65、post 0.5）：0.1 秒後四頂點多邊形（近似扇形 r12 半角 20°）0.7 AP 魔法、擊退 3／0.5、附淨焰
      holyScatter: { range: 10, chance: 0.5, cooldown: 6, channel: 0.65, post: 0.5, delay: 0.1, radius: 12, arcDeg: 40, coef: 0.7, stat: "ap", type: "magic", knockback: 3, knockbackTime: 0.5 },
      // 淨焰（Se CleansingFlame）：4 秒、每 0.3333 秒 (0.007×最大生命＋0.017×目前生命＋0.1×護盾)；受治療／護盾 −50%；再附著只刷新時間
      flame: { duration: 4, interval: 1 / 3, maxHp: 0.007, currentHp: 0.017, shield: 0.1, healReduction: 0.5, shieldReduction: 0.5 },
      // 自淨（At Holy_SelfCleanse：冷卻 40、施法 0.75、post 1.5）：清掉自身元素狀態，再對自己造成目前生命 5% 的傷害；分數＝火＋光＋暗層數＋(寒冷?2:0) > 8
      holyCleanse: { cooldown: 40, channel: 0.75, post: 1.5, selfDamage: 0.05, threshold: 8, coldScore: 2 },
      // 受擊反制（At Holy_CounterSpell：冷卻 50、range 10、施法 0.35、post 1；Se 3 秒 +500 護甲、擋下所有動作）：被技能打到 → 拆解彈（80→160、加速 160）
      //   命中暈 2 秒並卸下該技能（落在 12 格外）；沒反制到就位移到好位置
      holyCounter: { range: 10, chance: 0.5, cooldown: 50, channel: 0.35, post: 1, duration: 3, armor: 500, daze: 1, speed: 80, maxSpeed: 160, accel: 160, stun: 2, dropDist: 16, dropMin: 12, tries: 30, tokenSpeed: 5, pickup: 1.3, lockMax: 20 },
      // 群槍圖陣（At Holy_GoldenSpear：冷卻 7、range 14、施法 0.7、post 1.2）：側移 13 格 2.25 秒 EaseInOutQuad；目標點至少 8 格；
      //   四圖案（V 14／Polaris 13／Spiral 17／Flames 21 節點，序號上限 3／2／16／4），每序列間隔 0.55/M（含末組）；每節點 Range(0,0.125) 後發槍：
      //   起點＝首領 −方向×5＋onUnitSphere 平面化×2，速 0→100、加速 150、r0.45、0.7 AP（Default→物理）
      holyGoldenSpear: { range: 14, chance: 0.5, cooldown: 7, channel: 0.7, post: 1.2, side: 13, sideTime: 2.25, minDist: 8, sequence: 0.55, jitter: 0.125, back: 5, scatter: 2,
        accel: 150, maxSpeed: 100, r: 0.45, coef: 0.7, stat: "ap", type: "physical" },
      // 灼域回流（At Holy_Purgatory：3 充能、冷卻 20、range 20、施法 0.25、post 0.9）：灼域數 1＋(護盾破?2)＋(半血?3)；預測點＋隨機點、十輪排斥（≤5 推 1.5）；
      //   1 秒後圓 r4 1.25 AP 魔法、擊飛 1；之後灼地 r4、0.15 AP 魔法、20 跳／0.2 秒、同目標 0.3 秒一次；命中附淨焰＋治療球（速 13）回首領最大生命 1%
      holyPurgatory: { range: 20, chance: 0.5, charges: 3, cooldown: 20, channel: 0.25, post: 0.9, predictDelay: 1, delay: 1, radius: 4, coef: 1.25, stat: "ap", type: "magic", knockup: 1,
        floorCoef: 0.15, floorTicks: 20, floorInterval: 0.2, floorCd: 0.3, rounds: 10, repel: 5, push: 1.5, orbSpeed: 13, orbHeal: 0.01 },
      // 環軌火雨（At Holy_RainFire：冷卻 75、半血以下）：無敵、1.5 秒移到場中心＋0.5；9 波（間隔 1.4→0.85，末波也等）× 8 方向 × 8 層（距離 1.75＋2.5i）；
      //   每點圓 r1.5 預警 0.7 秒 1 AP 魔法、命中附淨焰，判定圈繞首領旋轉（波 %3：50／−50／隨機 ±30 度/秒）；結束 1＋定身 1
      holyRainFire: { hp: 0.5, cooldown: 75, move: 1.5, afterMove: 0.5, waves: 9, intervals: [1.4, 0.85], angles: 8, layers: 8, step: 2.5, firstOffsets: [0, 22.5, 0], layerGap: 0.05,
        radius: 1.5, delay: 0.7, coef: 1, stat: "ap", type: "magic", spin: 50, spinRandom: 30, postLastWave: 1, daze: 1 },
      // 裂隙召集（At Holy_Summon：冷卻 70、護盾破才放）：1.5 秒移到中心前方 1.5 → 裂隙 → 1 秒 → 6 批（首型 ×2、再 4 批隨機 1–3 號型），每批間隔 0.1；
      //   每批人口 RandomRound(1×人口倍率)；出生點左右交錯 2 格＋隨機 1.5；結束定身 1.5，之後 10 秒不放技能
      holySummon: { cooldown: 70, move: 1.5, riftDelay: 1, batchGap: 0.1, batches: 6, firstBatches: 2, offset: 1.5, spread: 2, jitter: 1.5, endDaze: 1.5, abilityLock: 10, spawnTime: 0.6 },
      // ================ Monster（獸相）================
      // 獸相雙揮（At Monster_Atk：冷卻 2、Cone r6 120°、post 0.35）：首擊 channel 1.1／延遲 0.8 1.3 AD 物理；完成後 0.25 秒判定接第二擊：
      //   機率＝2×缺血比例×特殊技能倍率（狂勢 ×2）、距離嚴格 < 7 → 1 秒轉向、channel 0.8／延遲 0.8 1.4 AD 物理、收 0.7；每擊後前移 1.5（0.5 秒）。
      //   範圍：八頂點多邊形 ×1.18（近似扇形 r6.7 半角 58°）；首擊雖設擊退但基底路徑不執行（規格），兩擊都不擊退
      monsterAtk: { range: 6, cooldown: 2, firstChannel: 1.1, firstDelay: 0.8, firstCoef: 1.3, secondDelay: 0.25, secondChannel: 0.8, secondHitDelay: 0.8, secondCoef: 1.4, postDaze: 0.7,
        maxDistance: 7, chanceScale: 2, lunge: 1.5, lungeTime: 0.5, radius: 6.7, arcDeg: 116, stat: "ad", type: "physical" },
      // 獸相移衝（At Monster_Dash：2 充能、冷卻 4、最短間隔 1、range 12 夾住、預測 1 秒）：時長 clamp(距離/20, 0.2, 0.5)×0.75、EaseInOutQuad、無傷害
      monsterDash: { range: 12, chance: 0.75, charges: 2, cooldown: 4, minDelay: 1, minDistance: 4, predictDelay: 1, perSpeed: 20, clampTime: [0.2, 0.5], timeScale: 0.75 },
      // 帶傷斬衝（At Monster_SlashDash：2 充能、冷卻 8、最短間隔 2、施法 0.9、post 0.35、length 20）：衝 16 格 0.375 秒 EaseOutQuad，
      //   沿途 Box 6.5×3（offset 1.5）掃掠 1.5 AD 魔法、沿施放方向擊退 2／1；寬限 0.075；命中流血：最大生命 30% 分 4 跳、每秒一次（純傷害）
      monsterSlashDash: { hp: 0.75, range: 20, chance: 0.75, charges: 2, cooldown: 8, minDelay: 2, channel: 0.9, post: 0.35, distance: 16, duration: 0.375, grace: 0.075,
        width: 6.5, length: 3, coef: 1.5, stat: "ad", type: "magic", knockback: 2, knockbackTime: 1, bleedRatio: 0.3, bleedCount: 4, bleedInterval: 1 },
      // 獸相環掃（At Monster_CircularSwipe：冷卻 8、施法 0.65、post 0.3、cast radius 3.5）：0.05 秒後圓 r3.75×1.5＝5.6 1.2 AD 魔法（擊退設定不執行）
      monsterCircularSwipe: { range: 3.5, cooldown: 8, channel: 0.65, post: 0.3, delay: 0.05, radius: 5.625, coef: 1.2, stat: "ad", type: "magic" },
      // 跳躍重踏（At Monster_JumpStomp：冷卻 40、range 16、施法 0.8、生命 < 75%）：0.25 秒線性跳到目標點 → 首爆 r4（0.05 秒、0.6 AP 魔法、擊飛 1.5、擊退 1.25）
      //   → 擴爆 r10（再 0.8 秒、1.6 AP 魔法、暈眩 1、擊退 4／1）→ 120 顆落星（每 0.05 秒；20% 對準英雄 5.5 格內）：1.2 秒後 r1.5 0.6 AP 魔法光；落地定身 1.5
      monsterJumpStomp: { hp: 0.75, range: 16, chance: 0.75, cooldown: 40, channel: 0.8, jump: 0.25, jumpHeight: 3, postDaze: 1.5,
        radius: 4, delay: 0.05, coef: 0.6, knockup: 1.5, knockback: 1.25, knockbackTime: 0.25,
        bigRadius: 10, bigDelay: 0.8, bigCoef: 1.6, stun: 1, bigKnockback: 4, bigKnockbackTime: 1,
        starCount: 120, starGap: 0.05, targeted: 0.2, starSpread: 5.5, starRadius: 1.5, starDelay: 1.2, starCoef: 0.6, stat: "ap", type: "magic" },
      // 移衝扇雷（At Monster_PizzaLightning：冷卻 70、施法 2、生命 < 40%）：首次給狂勢（移速 +40%、攻速 +35%）；1.5 秒後 8−RandomRound(3×(1−倍率)) 波：
      //   每波移衝到場中心外 (半徑−8)、朝預測角放 min(1＋波,5) 道扇雷（間隔 50°、從偏 15–60° 0.75 秒轉回）：0.8 秒後 1.35 AP 魔法光、擊退 1／0.75；
      //   波後等 Lerp(0.7,0, 波/5)；50%×倍率 再一組（+1 道）。全程無敵；結束移衝回中心，首次加 4 份護甲 50（48／24／12／6 秒）。
      //   範圍：三角形 ×(1.35, 1.6)（近似扇形 r28.8 半角 10.2°）
      monsterPizzaLightning: { hp: 0.4, cooldown: 70, channel: 2, initDelay: 1.5, waves: 8, maxSkipped: 3, inset: 8, turn: [110, 180], angleDiff: 50, maxCount: 5,
        delay: 0.8, after: [0.7, 0], deviate: [15, 60], radius: 28.8, halfDeg: 10.2, coef: 1.35, stat: "ap", type: "magic", knockback: 1, knockbackTime: 0.75,
        endWait: 0.5, rageSpeed: 0.4, rageHaste: 0.35, rageArmor: 50, rageArmorDurations: [48, 24, 12, 6] },
      // 全域咆哮（At Monster_Scream：冷卻 80、施法 2.5、post 1.25、生命 < 60%）：全場（不分隊伍、排除自己）緩速 100 衰減 3 秒＋技能封鎖 9.5 秒：
      //   暈眩 1、迴避冷卻歸零、Q/W/E/R 隨機鎖 2 個、Cripple 30（本作未做，見交接）
      monsterScream: { hp: 0.6, cooldown: 80, channel: 2.5, post: 1.25, radius: 20, slow: 0.5, slowTime: 3, lock: 9.5, lockSlots: 2, stun: 1 },
      // 連續落擊（At Monster_Smite：冷卻 7、length 20、post 0.35、預測 1 秒）：三圖案（三直線／中＋±45°／十字四向），每線 6 點（4＋5i）、間隔 0.075；
      //   每點 0.7 秒後圓 r2.85×0.7＝2.0 1 AP（Default→物理）、暈 0.1、附火；之後殘留 27 跳／0.3 秒 0.25 AP 光、共用 0.58 秒命中冷卻、擊退 0.05
      monsterSmite: { range: 20, chance: 0.75, cooldown: 7, post: 0.35, predictDelay: 1, count: 6, start: 4, step: 5, interval: 0.075, delay: 0.7, radius: 1.995, coef: 1, stat: "ap", type: "physical", stun: 0.1,
        tickDelay: 0.05, ticks: 27, tickInterval: 0.3, tickCoef: 0.25, tickShare: 0.58, tickKnockback: 0.05, tickKnockbackTime: 0.2 },
      // 潛襲（At Monster_CursedDive）：規格空效果條目（spawnedInstanceRef 空），本作不加入（POLARIS_MONSTER_CURSED_DIVE_STATUS.md）
    },
  },
};

// 銀輝信標（規格 Mon_Polaris，enemy.0039）：無星之徑的引導 NPC；不可選取、不可碰撞、不會攻擊（Smite 只由外部流程觸發）。
//   本包只提供資料與畫面，給主線的初遇／戰後流程擺放（見交接文件）。
const BEACON = {
  id: "enemy.polaris_beacon", kind: "enemy", behavior: "polarisBeacon", nameKey: "enemy.polaris_beacon.name", sourceRef: "enemy.0039",
  params: {
    hp: 15000, ad: 40, ap: 40, speed: 0, radius: 0.6, mass: 99, cost: 0, spawnTime: 0.4, unstoppable: true,
    // 規格 Mon_Polaris Smite：冷卻 8、施法 0.7；3 秒暈眩後 1.5 AP 光，打怪物 ×7（外部指令才放）
    moves: { smite: { cooldown: 8, channel: 0.7, stun: 3, coef: 1.5, monsterMult: 7 } },
  },
};

// 首領房「無星之徑」（規格 Room_Special_StarlessPath_BossPolaris，scene level7，地圖約 155×85、單一相機角 0、清房開出口）。
//   場地圓（Room_BossArena）半徑規格沒有收錄 → 假設 22（環軌火雨最外圈 19.25、灼域 range 20）；房間 52×52、中心 (26,26)。
//   theme "polarisStarless"（本作設計：墨藍夜色石面、銀白星痕、黯金裂光）。
const ROOMS = [
  {
    id: "room.polaris_starless", kind: "room", behavior: "arena", nameKey: "room.polaris_starless.name",
    params: {
      type: "boss", theme: "polarisStarless", w: 52, h: 52,
      arena: { center: { x: 26, y: 26 }, radius: 22 },
      specialBoss: "enemy.polaris", // 主線：特殊房間依這欄生成首領（見交接文件）
      // 戰後場景錨點（規格 managerAnchors 的相對位置，換算到本房間；本作近似）：NPC、出口裂隙、戰後站位
      anchors: { polaris: { x: 22.5, y: 14 }, rift: { x: 26.5, y: 7 }, afterFight: { x: 27.5, y: 42 } },
      landmarks: [
        // 外圈斷裂的星柱（矩形障礙，畫法在主題 props.polarisStarPillar）與四角的黯金碑
        { type: "polarisStarPillar", x: 3, y: 12, w: 2, h: 2 }, { type: "polarisStarPillar", x: 47, y: 12, w: 2, h: 2 },
        { type: "polarisStarPillar", x: 3, y: 37, w: 2, h: 2 }, { type: "polarisStarPillar", x: 47, y: 37, w: 2, h: 2 },
        { type: "polarisMonolith", x: 1.5, y: 1.5, w: 3, h: 3 }, { type: "polarisMonolith", x: 47.5, y: 1.5, w: 3, h: 3 },
        { type: "polarisMonolith", x: 1.5, y: 47.5, w: 3, h: 3 }, { type: "polarisMonolith", x: 47.5, y: 47.5, w: 3, h: 3 },
      ],
      scatter: { trees: 0, rocks: 0 },
      clearZones: [{ x: 5, y: 3, w: 42, h: 46 }],
      spawnZones: [{ x: 24, y: 16, w: 4, h: 4 }],
      altar: { x: 26, y: 26 },
    },
  },
];

const locale = {
  "enemy.polaris.name": "晝蝕雙相者", "enemy.polaris.title": "守在無星之徑盡頭的雙相之影", // 稱號本作命名
  "enemy.polaris.form.holy": "晝相", "enemy.polaris.form.monster": "獸相・蝕醒", // 本作命名
  "enemy.polaris.defeated": "星滅", // 本作命名（死亡演出字卡）
  "enemy.polaris_beacon.name": "銀輝信標", // 規格 SUPPORT_ACTOR_ART.md 命名
  "room.polaris_starless.name": "無星之徑", // 本作命名（StarlessPath）
  "fx.ult.polarisMonster": "獸相・蝕醒", "fx.ult.polarisRainFire": "環軌火雨", "fx.ult.polarisSummon": "裂隙召集",
  "fx.ult.polarisGoldenSpear": "群槍圖陣", "fx.ult.polarisPurgatory": "灼域回流", "fx.ult.polarisCounter": "受擊反制",
  "fx.ult.polarisCleanse": "自淨", "fx.ult.polarisGuard": "瞬護甲幕", "fx.ult.polarisDisarm": "技能被卸下！",
  "fx.ult.polarisPizza": "移衝扇雷", "fx.ult.polarisScream": "全域咆哮", "fx.ult.polarisJump": "跳躍重踏",
  "fx.ult.polarisRage": "狂勢", "fx.ult.polarisDefeated": "星滅",
};

const need = (p, fields) => fields.filter((f) => typeof p[f] !== "number").map((f) => `參數 ${f} 必須是數字`);
const obj = (p, fields) => fields.filter((k) => !p[k] || typeof p[k] !== "object").map((k) => `參數 ${k} 必須是物件`);
export const POLARIS_MOVES = [
  "holyAtk", "holyDash", "holyShortGuard", "holyScatter", "holyCleanse", "holyCounter", "holyGoldenSpear", "holyPurgatory", "holyRainFire", "holySummon",
  "monsterAtk", "monsterDash", "monsterSlashDash", "monsterCircularSwipe", "monsterJumpStomp", "monsterPizzaLightning", "monsterScream", "monsterSmite",
];
const behaviors = {
  polarisBoss: {
    kinds: ["enemy"],
    validate: (p) => [
      ...need(p, ["hp", "radius", "speed", "ad", "ap", "monsterSpeed"]),
      ...obj(p, ["moves", "adaptation", "phaseChange", "adaptiveDamage", "armorBoost", "initialShield", "death"]),
      ...(p.moves ? POLARIS_MOVES.filter((m) => !p.moves[m]).map((m) => `缺少招式 ${m}`) : []),
      ...(Array.isArray(p.summonPools) && p.summonPools.length === 3 && p.summonPools.every((x) => x.length === 4) ? [] : ["summonPools 必須是 3 池 × 4 型"]),
    ],
  },
  polarisBeacon: { kinds: ["enemy"], validate: (p) => need(p, ["hp", "radius"]) },
};

const assets = [
  { contentId: "enemy.polaris", event: "sprite", asset: { type: "sprite", painter: "polarisSprite" } },
  { contentId: "enemy.polaris_beacon", event: "sprite", asset: { type: "sprite", painter: "polarisBeaconSprite" } },
];

export default { definitions: [POLARIS, BEACON, ...ROOMS], locale, behaviors, assets };
