// 區域包：寂鐘原（Zone_Despair，zone.0007，tier 3——一局的最後一般區域）的資料：敵人、首領與其衍生物、房間、區域定義、zh-TW 文字、行為驗證、素材綁定。
// 模擬（敵人 AI）在 src/sim/batches/zone_despair*.js，畫面（繪製器、地面主題）在 src/render/zone_packs/zone_despair*.js。規則見 docs/ZONE_PACK_GUIDE.md，交接見 docs/zones/despair.md。
// 規格來源：規格包 portable/DESPAIR_*.md、BOSS_AZURAK.md＋AZURAK_*.md、SPECIAL_AZURAK_SPAWNER.md、SPECIAL_ROLL_PILLAR.md、despair_enemy_parameters.json、boss_batch8_parameters.json。
// 寫法同 enemies_ink.js：channel 通道（前搖，受攻速）、delay 傷害延遲、post 收招、cooldown 冷卻、range AI 射程；coef 傷害係數、stat 用 AD 或 AP。
// knockback { dist, time } 與 knockup（本作：擊飛＝短暫暈眩）照規格數值。規格的 Arrow／Point 是 AI 射程與瞄準形狀。
import { specRoomPools } from "./spec_rooms.js";

const ENEMIES = [
  {
    // 裂隙穿行獸（enemy.0011 Mon_Despair_Displacer）：衝刺、瞬移（落點產蛋）、隨機產蛋、近身抓擊
    id: "enemy.despair_displacer", kind: "enemy", behavior: "despairDisplacer", nameKey: "enemy.despair_displacer.name", sourceRef: "enemy.0011",
    params: {
      hp: 270, ad: 20, ap: 40, speed: 7, radius: 0.6 /* 規格內 0.6／外 1.25 */, mass: 0.8, cost: 1, spawnTime: 0.8, miniBossCandidate: true,
      moves: {
        // 普攻：矩形 寬 1×長 2、中心前移 2，延遲 0.1 秒，1 AD，擊退 1.25／0.25（Arrow 長 2 寬 1.5）
        attack: { range: 2, cooldown: 1.25, channel: 0.6, post: 0.2, delay: 0.1, width: 1, length: 2, offset: 2, coef: 1, stat: "ad", knockback: { dist: 1.25, time: 0.25 } },
        // 衝刺：通道 1.35 → 0.3 秒沿方向 13 格（ease 2、受移速影響、不越地形），矩形 2×3.5 前移 0（偏移 0.5−0.5），寬限 0.075 秒，2 AD，擊退 1.25
        dash: { range: 13.5, cooldown: 4, channel: 1.35, post: 1, distance: 13, duration: 0.3, width: 2, length: 3.5, offset: 0, grace: 0.075, coef: 2, stat: "ad", knockback: { dist: 1.25, time: 0.25 } },
        // 瞬移：通道 0.35，預測目標（速度 20）＋隨機方向 2–3 格，時長＝距離／20，隱身不可碰撞；成功落地產蛋
        blink: { range: 12, cooldown: 3.5, channel: 0.35, chance: 0.3, minDistance: 3.5, speed: 20, offset: [2, 3] },
        // 產蛋（無通道）：每秒機率 0.05；蛋 0.3 秒後顯示預警，再 2 秒爆炸 r3、1.5 AP、向外擊退 2／0.35、擊飛 1
        egg: { cooldown: 4, chance: 0.05, delay: 0.3, fuse: 2, radius: 3, coef: 1.5, stat: "ap", knockback: { dist: 2, time: 0.35 }, knockup: 1 },
      },
      // 小頭目（規格 OnCreateAsMiniBoss）：衝刺冷卻 ×2、通道 ×0.5、3 充能；攻速 +50%、產蛋每秒機率 1、產蛋冷卻 1
      miniBoss: { attackSpeedBonus: 0.5, dashCooldownScale: 2, dashChannelScale: 0.5, dashCharges: 3, eggChance: 1, eggCooldown: 1 },
    },
  },
  {
    // 躍棘甲蟲（enemy.0012 Mon_Despair_DreadBug）：離太遠就前跳接近；你放技能時有機率向後跳開
    id: "enemy.despair_dreadbug", kind: "enemy", behavior: "despairDreadBug", nameKey: "enemy.despair_dreadbug.name", sourceRef: "enemy.0012",
    params: {
      hp: 300, ad: 35, ap: 35, speed: 3.8, radius: 0.7 /* 內 0.7／外 1.2 */, mass: 1, cost: 1, spawnTime: 0.8,
      moves: {
        // 普攻：沿方向突進 2.25 格（0.25 秒、ease 2、不受移速影響），矩形 2.5×4.5 中心前移 2.1，寬限 0.075 秒，1 AD，擊退 1.25（Arrow 長 4.3 寬 2）
        attack: { range: 4.3, cooldown: 2, channel: 1, post: 0.75, distance: 2.25, duration: 0.25, width: 2.5, length: 4.5, offset: 2.1, grace: 0.075, coef: 1, stat: "ad", knockback: { dist: 1.25, time: 0.25 } },
        // 前跳：距離平方 > 3 就跳（Point range 9）；落點距自身 < 3 時延長到 3；0.55 秒（擊飛視覺 0.8），落地 Daze 0.35（沒有傷害）
        jump: { minDistanceSq: 3, range: 9, minRange: 3, cooldown: 5, channel: 0.35, post: 1, duration: 0.55, height: 0.8, land: 0.35 },
        // 後跳（反應）：你施放非普攻、非位移技能時，機率 0.9×特殊技能倍率；遠離你 4.5 格、0.35 秒（擊飛視覺 0.5），落地 Daze 0.5；回避鎖 0.3 秒
        jumpBack: { cooldown: 6, chance: 0.9, distance: 4.5, duration: 0.35, height: 0.5, land: 0.5, lock: 0.3 },
      },
      // 規格：類別有 OnCreateAsMiniBoss（攻速 +15%），但沒有宣告 ISpawnableAsMiniBoss，所以本作不列入小頭目候選
      miniBoss: { attackSpeedBonus: 0.15 },
    },
  },
  {
    // 灰針翅獸（enemy.0013 Mon_Despair_ParalyticFly）：遠程毒彈（緩速＋持續傷害）、近身啄刺、麻痺射擊（暈眩＋麻痺）
    id: "enemy.despair_fly", kind: "enemy", behavior: "despairFly", nameKey: "enemy.despair_fly.name", sourceRef: "enemy.0013",
    params: {
      hp: 200, ad: 25, ap: 35, speed: 5, radius: 0.35 /* 內 0.25／外 0.45 */, mass: 0.4, cost: 1, spawnTime: 0.8, miniBossCandidate: true,
      moves: {
        // 普攻：毒彈（方向模式、最遠 10、半徑 0.45、速度 12、不因地形消散），1 AD＋毒（緩速 30%、2 秒，每 >0.5 秒 0.13 AP）
        attack: { range: 8, cooldown: 2, channel: 0.55, post: 1, speed: 12, radius: 0.45, maxDist: 10, front: 0.8, coef: 1, stat: "ad", venom: { slow: 0.3, seconds: 2, tick: 0.5, coef: 0.13 } },
        // 近戰：延遲 0.05 秒，矩形 寬 1×長 2、中心前移 1，1 AD，擊退 1.25
        melee: { range: 2, cooldown: 2.5, channel: 0.32, post: 1, delay: 0.05, width: 1, length: 2, offset: 1, coef: 1, stat: "ad", knockback: { dist: 1.25, time: 0.25 } },
        // 麻痺射擊：每秒機率 0.1；通道 1.45 → 子彈（長 20、前置 0.5、半徑 0.5、速度 85）1 AP、暈眩 1、麻痺（緩速 35%，每 0.5 秒 0.15 AP 共 3 次）、擊退 2.5／0.3
        paralyze: { range: 14, chance: 0.1, cooldown: 8, channel: 1.45, post: 1, speed: 85, radius: 0.5, maxDist: 20, front: 0.5, coef: 1, stat: "ap", stun: 1, knockback: { dist: 2.5, time: 0.3 }, paralysis: { slow: 0.35, ticks: 3, gap: 0.5, coef: 0.15 } },
      },
      // 小頭目：麻痺通道 ×0.5、麻痺機率每秒 1、普攻三發（+15°、0、−15°）、麻痺冷卻 ×0.4
      miniBoss: { paralyzeChannelScale: 0.5, paralyzeChance: 1, spreadDeg: 15, paralyzeCooldownScale: 0.4 },
    },
  },
  {
    // 裂囊奔鼠（enemy.0014 Mon_Despair_UnstableRat）：普攻冷卻時跑位，衝刺咬；死後延遲爆炸
    id: "enemy.despair_rat", kind: "enemy", behavior: "despairRat", nameKey: "enemy.despair_rat.name", sourceRef: "enemy.0014", monsterType: "lesser",
    params: {
      hp: 50, ad: 15, ap: 15, speed: 6.5, radius: 0.35 /* 內 0.3／外 0.65 */, mass: 0.4, cost: 0.25, spawnTime: 0.5,
      moves: {
        // 普攻：方向突進 5 格（0.25 秒、線性、不受移速影響），圓 r0.7 前移 0.65，寬限 0.075 秒，0.8 AD，不擊退（Arrow 長 5）
        attack: { range: 5, cooldown: 2.5, channel: 0.35, post: 0.35, distance: 5, duration: 0.25, radius: 0.7, offset: 0.65, grace: 0.075, coef: 0.8, stat: "ad" },
        // 跑位：普攻冷卻中跑 1–3 秒；每 >0.5 秒重選方向（遠離你 ±45°、5 格）；離你 > 7 就停下來追
        kite: { minTime: 1, maxTime: 3, redirect: 0.5, spreadDeg: 45, step: 5, giveUpDistance: 7 },
        // 死亡爆炸：延遲 1×Range(0.6, 0.8) 秒，圓 r2、1.2 AD，不擊退；施放者已死也不取消
        explosion: { delay: 1, delayScale: [0.6, 0.8], radius: 2, coef: 1.2, stat: "ad" },
      },
    },
  },
  {
    // 囊砲重獸（enemy.0015 Mon_Despair_WretchedArtillery）：不可阻擋；遠程三波砲擊（每發留下殘留圈），近身重擊
    id: "enemy.despair_artillery", kind: "enemy", behavior: "despairArtillery", nameKey: "enemy.despair_artillery.name", sourceRef: "enemy.0015",
    params: {
      hp: 637, ad: 80, ap: 40, speed: 3, radius: 1.6 /* 內 1.6／外 2.0 */, mass: 3, cost: 2, unstoppable: true, spawnTime: 1.2, miniBossCandidate: true,
      moves: {
        // 砲擊（追擊普攻）：預測 1.3 秒的點；3 波 × 4 發，每發落點＝原點＋隨機方向×(value×5)，距自身 < 3 推到 3；飛 Range(1, 1.3) 秒
        //   落地：r1、0.3 AP；之後殘留圈 r1，共 10 次（首次即時、每 0.15 秒），每圈對同一目標間隔 ≥ 0.25 秒：0.1 AP＋緩速 30%、0.4 秒
        barrage: { range: 12, cooldown: 8, channel: 0.25, post: 1.75, predict: 1.3, waves: 3, perWave: 4, waveGap: 0.15, scatter: 5, minFromSelf: 3, landTime: [1, 1.3], shellRadius: 1, shellCoef: 0.3, stat: "ap",
          pool: { radius: 1, ticks: 10, tick: 0.15, hitInterval: 0.25, coef: 0.1, slow: 0.3, slowTime: 0.4 } },
        // 近戰：通道 1.2，圓 r3.85 中心前移 1.5，延遲 0.05，1 AD、擊飛 2（Arrow 長 6.3）
        melee: { range: 6.3, cooldown: 2.25, channel: 1.2, post: 1.2, delay: 0.05, radius: 3.85, offset: 1.5, coef: 1, stat: "ad", knockup: 2, knockback: { dist: 1.25, time: 0.25 } },
      },
      // 小頭目：通用加成（規格傳入 0.35，本作通用加成固定，見 enemies.js MINIBOSS_RULES）＋攻速 +70%、技能急速 +80（冷卻 ÷1.8）
      miniBoss: { attackSpeedBonus: 0.7, abilityHaste: 80 }, // abilityHaste：跟通用的 +50 相加（共 130），只縮短近戰重擊；砲擊是普攻不吃急速
    },
  },
  // ---------------------------------------------------------------- 首領衍生物
  {
    // 裂巢孵化器（enemy.0008 Mon_Despair_AzurakMonsterSpawner）：地龍強化招式「生成孵化器」放出；固定不動、不可阻擋，最多同時 5 隻子怪
    id: "enemy.despair_spawner", kind: "enemy", behavior: "despairSpawner", nameKey: "enemy.despair_spawner.name", sourceRef: "enemy.0008",
    params: {
      hp: 1000, ad: 20, ap: 20, speed: 0, radius: 1.4 /* 規格障礙 2.74×1（局部），內 1.2／外 2 */, mass: 99, cost: 1, unstoppable: true, spawnTime: 1,
      moves: {
        // 每次間隔 Range(1.5, 10) 秒生成 1 隻（等機率：灰針翅獸、裂隙穿行獸、躍棘甲蟲、囊砲重獸），位置＝自身＋隨機方向×Range(4, 8)；生成後 Daze 0.65
        spawn: { max: 5, interval: [1.5, 10], radius: [4, 8], daze: 0.65, entries: ["enemy.despair_fly", "enemy.despair_displacer", "enemy.despair_dreadbug", "enemy.despair_artillery"] },
      },
    },
  },
  {
    // 碎輪石柱（enemy.0009 Mon_Despair_AzurakRollPillar）：地龍翻滾與咆哮的立柱；固定不動、不可阻擋、沒有招式（障礙）
    id: "enemy.despair_pillar", kind: "enemy", behavior: "despairPillar", nameKey: "enemy.despair_pillar.name", sourceRef: "enemy.0009",
    params: { hp: 2000, ad: 20, ap: 20, speed: 0, radius: 1 /* 規格障礙 extents 1 */, mass: 99, cost: 1, unstoppable: true, spawnTime: 0.6, moves: {} },
  },
  {
    // 裂隙蛋殼（本作命名；規格 Ai_Mon_Despair_Displacer_SpawnEgg 的蛋體）：只是畫面上的蛋，傷害在模擬的延遲判定區（不屬於施放者，施放者死了也會爆）
    id: "enemy.despair_egg", kind: "enemy", behavior: "despairEgg", nameKey: "enemy.despair_egg.name", sourceRef: "enemy.0011",
    params: { hp: 1, ad: 0, ap: 0, speed: 0, radius: 0.5, mass: 1, cost: 0, moves: {} },
  },
  // ---------------------------------------------------------------- 首領
  {
    // 裂冠地龍（enemy.0010 Mon_Despair_BossAzurak）：移速 0（只靠翻滾與鑽地移動）、永久不可阻擋。普通難度用 pool 0，困難／夢魘用 pool 1（替換普攻）。
    id: "enemy.despair_azurak", kind: "enemy", behavior: "despairAzurak", nameKey: "enemy.despair_azurak.name", titleKey: "enemy.despair_azurak.title", sourceRef: "enemy.0010", boss: true,
    params: {
      hp: 13200, ad: 45, ap: 45, speed: 0, radius: 3 /* 規格內外 3 */, mass: 99, cost: 2, unstoppable: true, thinkInterval: 0.25,
      // 首領登場：先看房間北側的無舌巨鐘，再推近地龍（本作設計的運鏡；出生 2.4 秒落在演出內）
      intro: { seconds: 3.6, shots: [{ t: 0, focus: { boss: true, dx: -8, dy: -5 }, zoom: 1.12, ease: 0.9 }, { t: 1.1, focus: { boss: true } /* 首領出生點（相對焦點，encounter.js bossRelativeShot） */, zoom: 1.4, ease: 0.6 }, { t: 3.0, focus: "hero", zoom: 1, ease: 0.45 }] },
      // 技能池（規格順序；chance 為每秒機率；hp＝生命比例嚴格在 (下限, 上限) 之間才可用）
      pools: [
        ["roll", "summonDisplacers", "stompBlock", "stompGlobal", "stompTarget"],
        ["roll", "spawnMonsters", "doubleStomp", "roarAtk", "stompProjectile"],
      ],
      basics: ["atk", "altAtk"],
      moves: {
        // ======== pool 0（普通）========
        // 普攻：通道 0.8 → 前方 5.66 的圓 r3.5（延遲 0.05）1 AD、擊飛 1.5；同時從該點依 −45°、+45°、0° 放出三條地震鏈：
        //   每段先等 0.275 秒，前進 3 格，圓 r1.65（延遲 0.05）0.5 AD、擊飛 1.25；共 5 段。規格每段朝最近英雄最多轉 chainTurnDeg 20°；
        //   使用者指示（2026-11-30）不追蹤：本作沿起手方向直線前進，chainTurnDeg 保留但不使用
        atk: { cooldown: 3, channel: 0.8, post: 1, offset: 5.66, radius: 3.5, delay: 0.05, coef: 1, stat: "ad", knockup: 1.5, knockback: { dist: 0.25, time: 1 },
          chainAngles: [-45, 45, 0], chainCount: 5, chainInterval: 0.275, chainTurnDeg: 20, chainGap: 3, subRadius: 1.65, subDelay: 0.05, subCoef: 0.5, subKnockup: 1.25, subKnockback: { dist: 0.125, time: 0.5 } },
        // 召喚穿行獸：通道 0.65 → 0.1 秒後半徑 20 內所有單位暈眩 1.7 → 1.4 秒後兩波各 round(3＋多人因子) 隻（英雄附近 ≤5 格），每隻間隔 Range(0.2, 0.4)，兩波之間 7.5 秒
        summonDisplacers: { chance: 0.2, hp: [0, 0.8], cooldown: 35, channel: 0.65, post: 3, stunDelay: 0.1, stunRadius: 20, stun: 1.7, spawnDelay: 1.4, count: 3, waves: 2, waveGap: 7.5, gap: [0.2, 0.4], offset: 5, summon: "enemy.despair_displacer" },
        // 防守踐踏：4 輪；每輪給最大生命 10% 護盾 2.5 秒、轉向你、準備 0.8 → 前方 4 的圓 r4.5：1.2 AP、擊飛 1.5 → 格擋 2.5 秒（正面 ±90° 免疫，等號也擋）同時連續砲擊 → 休息 0.5
        //   砲擊：每 Range(0.1, 0.2) 秒一發；目標型（機率 1）：23 格內的你、預測落點＋隨機 ≤4；距首領 < 3 推到 3；飛 Range(0.9, 1) 秒；落地圓 r2（延遲 0.05）0.7 AD
        stompBlock: { chance: 0.1, hp: [0, 0.4], cooldown: 25, channel: 0.1, post: 0.1, waves: 4, shieldRatio: 0.1, waveDuration: 2.5, prepare: 0.8, stompOffset: 4, stompRadius: 4.5, stompCoef: 1.2, stompStat: "ap", stompKnockup: 1.5, rest: 0.5, blockHalfArcDeg: 90,
          shootInterval: [0.1, 0.2], shootRange: [3, 23], landTime: [0.9, 1], targetedChance: 1, targetRange: 23, targetScatter: 4, minFromSelf: 3, shellRadius: 2, shellDelay: 0.05, shellCoef: 0.7, shellStat: "ad", shellKnockback: { dist: 1.25, time: 0.25 } },
        // 全場環弧踐踏：通道 1.7；波數 6＋整數 Range(−2, 2)（4–7 波），每波從 14 種圖案抽 1（不重複上一波，第一波也排除 0）；預警 1.2 秒 → 合併命中（每個單位每波一次）
        //   英雄：2 AP、擊飛 2、緩速 70% 1 秒、暈眩 0.25；怪物：最大生命 × Range(0.25, 0.5)、暈眩 0.5；每波後 0.45 秒，最後再等 2 秒
        //   圖案 [baseAngle, arc, innerRad, outerRad]（以鏡頭為準：0° 朝畫面上方、順時針）；圖案 1 的 innerRad 29 > outerRad 23 照原資料保留（等同 23–29 的環）
        //   heroAsPoint：使用者決定（2026-12-09，跟規格不同；票 #57）：命中判定把英雄當成一個點（不算英雄半徑，腳在環裡才算），
        //   圈與圈之間的空隙整段安全（規格算英雄半徑，躲避空間太小）。只有英雄；怪物照規格算自己的半徑。預警同時改成真正的大小（zone_despair_kit.js arcDonutTelegraph）。
        stompGlobal: { chance: 0.15, hp: [0, 0.7], cooldown: 20, channel: 1.7, post: 0.01, waveCount: 6, waveCountMagnitude: 2, telegraph: 1.2, perWavePost: 0.45, postDelay: 2, coef: 2, stat: "ap", knockup: 2, slow: 0.7, slowTime: 1, heroStun: 0.25, monsterStun: 0.5, monsterHpPct: [0.25, 0.5], heroAsPoint: true,
          patterns: [
            [[0, 360, 0, 8], [0, 360, 10, 14], [0, 360, 16, 23]],
            [[0, 360, 7, 10], [0, 360, 12, 17], [0, 360, 29, 23]],
            [[0, 360, 8, 12], [0, 360, 14, 18], [0, 360, 20, 24]],
            [[0, 360, 0, 6], [0, 360, 9, 12], [0, 360, 15, 18], [0, 360, 21, 24]],
            [[0, 360, 0, 8], [45, 45, 8, 23], [135, 45, 8, 23], [225, 45, 8, 23], [315, 45, 8, 23]],
            [[0, 360, 0, 8], [0, 45, 8, 23], [90, 45, 8, 23], [180, 45, 8, 23], [270, 45, 8, 23]],
            [[0, 360, 0, 14]],
            [[0, 360, 0, 6], [0, 30, 6, 9], [60, 30, 6, 9], [120, 30, 6, 9], [180, 30, 6, 9], [240, 30, 6, 9], [300, 30, 6, 9], [30, 30, 9, 12], [90, 30, 9, 12], [150, 30, 9, 12], [210, 30, 9, 12], [270, 30, 9, 12], [330, 30, 9, 12], [0, 30, 12, 18], [60, 30, 12, 18], [120, 30, 12, 18], [180, 30, 12, 18], [240, 30, 12, 18], [300, 30, 12, 18], [0, 360, 18, 23]],
            [[0, 360, 0, 6], [20, 30, 6, 9], [80, 30, 6, 9], [140, 30, 6, 9], [200, 30, 6, 9], [260, 30, 6, 9], [320, 30, 6, 9], [50, 30, 9, 12], [110, 30, 9, 12], [170, 30, 9, 12], [230, 30, 9, 12], [290, 30, 9, 12], [350, 30, 9, 12], [20, 30, 12, 18], [80, 30, 12, 18], [140, 30, 12, 18], [200, 30, 12, 18], [260, 30, 12, 18], [320, 30, 12, 18], [0, 360, 18, 23]],
            [[0, 360, 8, 23]],
            [[0, 360, 0, 4], [0, 100, 4, 23], [120, 100, 4, 23], [240, 100, 4, 23]],
            [[0, 360, 0, 4], [60, 100, 4, 23], [180, 100, 4, 23], [300, 100, 4, 23]],
            [[0, 360, 0, 4], [0, 40, 4, 6], [60, 40, 4, 7], [120, 40, 4, 7], [180, 40, 4, 7], [240, 40, 4, 7], [300, 40, 4, 7], [10, 40, 7, 10], [70, 40, 7, 10], [130, 40, 7, 10], [190, 40, 7, 10], [250, 40, 7, 10], [310, 40, 7, 10], [20, 40, 10, 13], [80, 40, 10, 13], [140, 40, 10, 13], [200, 40, 10, 13], [260, 40, 10, 13], [320, 40, 10, 13], [30, 40, 13, 17], [90, 40, 13, 17], [150, 40, 13, 17], [210, 40, 13, 17], [270, 40, 13, 17], [330, 40, 13, 17], [40, 40, 17, 20], [100, 40, 17, 20], [160, 40, 17, 20], [220, 40, 17, 20], [280, 40, 17, 20], [340, 40, 17, 20], [0, 360, 20, 23]],
            [[0, 360, 0, 4], [45, 40, 4, 6], [105, 40, 4, 7], [165, 40, 4, 7], [225, 40, 4, 7], [285, 40, 4, 7], [345, 40, 4, 7], [55, 40, 7, 10], [115, 40, 7, 10], [175, 40, 7, 10], [235, 40, 7, 10], [295, 40, 7, 10], [355, 40, 7, 10], [65, 40, 10, 13], [125, 40, 10, 13], [185, 40, 10, 13], [245, 40, 10, 13], [305, 40, 10, 13], [5, 40, 10, 13], [75, 40, 13, 17], [135, 40, 13, 17], [195, 40, 13, 17], [255, 40, 13, 17], [315, 40, 13, 17], [15, 40, 13, 17], [85, 40, 17, 20], [145, 40, 17, 20], [205, 40, 17, 20], [265, 40, 17, 20], [325, 40, 17, 20], [25, 40, 17, 20], [0, 360, 20, 23]],
          ] },
        // 定點踐踏：通道 0.65 → 你所在點的圓 r6.5（延遲 1 秒）2.25 AD、擊飛 4、沿施放方向擊退（Point range 100、瞄準 r4）
        stompTarget: { chance: 0.1, cooldown: 5, channel: 0.65, post: 2, range: 100, radius: 6.5, delay: 1, coef: 2.25, stat: "ad", knockup: 4, knockback: { dist: 0.25, time: 1.5 } },
        // 翻滾（兩池共用，生命 < 50%）：以自身為中心半徑 13 立 5 根碎輪石柱 → 0.75 秒起身、0.75 秒原地滾 → 速度 25 衝向你並穿越全場；
        //   每趟結束縮身、從場外另一側重新滾進來（速度 +3，最多 40）。滾動圓 r3：1.3 AP、擊退 4／0.35（同一目標 1.5 秒一次）；撞柱扣柱 50.1%（夢魘 33.4%）最大生命並減速重啟（×0.8）
        //   自己的 5 根柱全倒才停：等 1.1 秒 → 鑽地 1.1 秒 → 回到場地中央 → 出土 1 秒。翻滾期間護甲 +100（死亡中斷狀態）
        roll: { chance: 0.25, hp: [0, 0.5], cooldown: 60, channel: 0.1, post: 0.1, pillarCount: 5, pillarRadius: 13, curl: 0.75, spin: 0.75, initSpeed: 25, maxSpeed: 40, speedStep: 3, hitRadius: 3, hitInterval: 1.5, coef: 1.3, stat: "ap", knockback: { dist: 4, time: 0.35 },
          rest: 0.35, restJitter: [0.8, 1.2], targetScatter: 5, yawDeg: 60, pillarHit: 0.501, pillarHitHard: 0.334, restartScale: 0.8, afterStop: 1.1, burrow: 1.1, emerge: 1, armorBonus: 100, maxDuration: 45 /* 本作安全上限（柱打不到時） */ },
        // ======== pool 1（困難／夢魘）========
        // 螺旋普攻：通道 0.8 → 你所在點立即圓 r4：1 AD、擊飛 1.5 → 0.5 秒後從隨機起角放 4 條螺旋（各 8 個爆點：角度＋k×12°、距離 (k+1)×2.5），
        //   每 0.15 秒一個；每個爆點預警 0.85 秒 → 圓 r1.5：0.5 AD、擊飛 1.25
        altAtk: { cooldown: 3.7, channel: 0.8, post: 1, range: 100, radius: 4, coef: 1, stat: "ad", knockup: 1.5, knockback: { dist: 0.25, time: 1 }, startDelay: 0.5, dirCount: 4, perDir: 8, distanceStep: 2.5, angleStep: 12, interval: 0.15, burstRadius: 1.5, burstDelay: 0.85, burstCoef: 0.5, burstKnockup: 1.25, burstKnockback: { dist: 0.125, time: 0.35 } },
        // 生成孵化器：場地中央 10–15 格放 2 座裂巢孵化器（間隔 2 秒），兩座都被打倒後才開始冷卻 30 秒
        spawnMonsters: { chance: 0.2, hp: [0, 0.8], cooldown: 30, channel: 0.01, post: 0.01, count: 2, interval: 2, radius: [10, 15], spawner: "enemy.despair_spawner" },
        // 雙重踐踏蓄爆：不可阻擋；0.5 秒後 4 波 × 2 次標記（70% 預測 1 秒後的你，否則目前位置，再加隨機 ≤4），每次間隔 0.25、每波後 0.5；
        //   最後 1 秒後按建立順序每 0.01 秒逐個引爆：圓 r3：1.2 AD、擊飛 1.5、向外擊退 0.5／1；之後 1.5 秒結束
        doubleStomp: { chance: 0.1, hp: [0, 0.4], cooldown: 25, channel: 1.2, post: 1, startDelay: 0.5, waves: 4, pairGap: 0.25, waveGap: 0.5, predictChance: 0.7, predictTime: 1, scatter: 4, finalDelay: 1, detonateGap: 0.01, radius: 3, coef: 1.2, stat: "ad", knockup: 1.5, knockback: { dist: 0.5, time: 1 }, postDelay: 1.5 },
        // 咆哮安全區：不可阻擋；1 秒後在場地中央 14.5 格立 2 根柱（特殊技能倍率 ≥ 0.5 時 ×2），每根柱與每座孵化器背後投出安全影（遠離首領的梯形）；
        //   柱完 3.5 秒起跳、再 2 秒開始 12 次咆哮（每 0.25 秒）：不在安全影裡的你受 0.75 AP、擊退 1.25；未受保護的柱／孵化器受最大生命 1/12 純傷；其他怪物 0.75 AP ×6
        //   安全影：柱的局部座標（往後 2）六點多邊形 (−9.62, 23.38)(0.08, 23.58)(9.6, 23.38)(1.47, 1.79)(0.03, 1.82)(−1.44, 1.78)；離開後 0.15 秒仍算受保護
        roarAtk: { chance: 0.15, hp: [0, 0.7], cooldown: 25, channel: 1.5, post: 1, pillarCount: 2, pillarSpawnDelay: 1, pillarRadius: 14.5, pillarGap: 0.1, conflictRadius: 4, checks: 10, jumpDelay: 3.5, atkDelay: 5.5, pulses: 12, pulseGap: 0.25, radius: 50, coef: 0.75, stat: "ap", monsterAmp: 5, knockback: { dist: 1.25, time: 0.1 }, postDelay: 1, markerTime: 0.15,
          safeZone: { back: 2, points: [[-9.62, 23.38], [0.08, 23.58], [9.6, 23.38], [1.47, 1.79], [0.03, 1.82], [-1.44, 1.78]] } },
        // 環爆投射物：通道 0.45 → 3 圈（生命 < 50% 時 5 圈；首圈在你的位置，其餘 4–12 格），每 0.2 秒一圈：
        //   第一段：預警 0.85 → 圓 r3：1.5 AP、擊飛 1.2；第二段：同點預警 1 秒 → 圓 r4.8：1.5 AP、擊退 4／0.75，並放 12 發（每 30°，速度 15、長 60、半徑 0.5）1 AP、擊退 1.25＋毒（0.15 AP）
        stompProjectile: { chance: 0.1, cooldown: 7, channel: 0.45, post: 1.5, range: 100, rings: 3, lowHpExtra: 2, lowHp: 0.5, ringDist: [4, 12], ringGap: 0.2, firstRadius: 3, firstDelay: 0.85, firstCoef: 1.5, firstKnockup: 1.2, firstKnockback: { dist: 0.35, time: 0.75 },
          secondDelay: 1, secondRadius: 4.8, secondCoef: 1.5, secondKnockback: { dist: 4, time: 0.75 }, shots: 12, shotSpeed: 15, shotRange: 60, shotRadius: 0.5, shotCoef: 1, shotKnockback: { dist: 1.25, time: 0.25 }, stat: "ap", venom: { slow: 0.3, seconds: 2, tick: 0.5, coef: 0.15 } },
      },
    },
  },
];

// ---------------------------------------------------------------- 房間（theme "despair"：乾灰泥、碎牆、鐘架；座標單位：格）
// 自創地標（矩形、有碰撞）：despairBell 無舌巨鐘、despairBellFrame 歪斜小鐘架、despairWall 低矮碎牆、despairBanner 商人白布旗、despairShard 碎鐘片、despairPost 鐘柱。
// 圓形地標用既有的 rock／tree（主題換成灰石與枯樹）。
const ROOMS = [
  {
    id: "room.despair_gate", kind: "room", behavior: "rest", nameKey: "room.despair_gate.name",
    params: {
      type: "rest", theme: "despair", w: 30, h: 22,
      landmarks: [
        { type: "despairBellFrame", x: 13.5, y: 7, w: 3, h: 1.4 },
        { type: "despairWall", x: 4, y: 5, w: 5, h: 1 }, { type: "despairWall", x: 21, y: 5, w: 5, h: 1 },
        { type: "despairShard", x: 7, y: 14, w: 2.2, h: 1.2 },
      ],
      scatter: { trees: 2, rocks: 4 },
      clearZones: [{ x: 10, y: 6, w: 10, h: 10 }],
      spawnZones: [],
      altar: { x: 15, y: 11 },
    },
  },
  {
    id: "room.despair_ashfield", kind: "room", behavior: "arena", nameKey: "room.despair_ashfield.name",
    params: {
      type: "combat", theme: "despair", w: 42, h: 28,
      landmarks: [
        { type: "despairWall", x: 7, y: 8, w: 7, h: 1.1 }, { type: "despairWall", x: 28, y: 19, w: 7, h: 1.1 },
        { type: "despairPost", x: 20.3, y: 12.3, w: 1.4, h: 1.4 },
        { type: "despairShard", x: 30, y: 7, w: 2.4, h: 1.3 },
      ],
      scatter: { trees: 4, rocks: 6 },
      clearZones: [{ x: 13, y: 9, w: 16, h: 10 }],
      spawnZones: [{ x: 8, y: 3, w: 26, h: 5 }, { x: 3, y: 10, w: 5, h: 8 }, { x: 34, y: 10, w: 5, h: 8 }],
      altar: { x: 21, y: 16 },
    },
  },
  {
    id: "room.despair_brokenwall", kind: "room", behavior: "arena", nameKey: "room.despair_brokenwall.name",
    params: {
      type: "combat", theme: "despair", w: 40, h: 32,
      landmarks: [
        { type: "despairWall", x: 8, y: 9, w: 6, h: 1.1 }, { type: "despairWall", x: 26, y: 9, w: 6, h: 1.1 },
        { type: "despairWall", x: 8, y: 22, w: 6, h: 1.1 }, { type: "despairWall", x: 26, y: 22, w: 6, h: 1.1 },
        { type: "despairPost", x: 19.3, y: 15.3, w: 1.4, h: 1.4 },
      ],
      scatter: { trees: 3, rocks: 5 },
      clearZones: [{ x: 11, y: 11, w: 18, h: 10 }],
      spawnZones: [{ x: 8, y: 3, w: 24, h: 5 }, { x: 3, y: 12, w: 5, h: 8 }, { x: 32, y: 12, w: 5, h: 8 }],
      altar: { x: 20, y: 18 },
    },
  },
  {
    id: "room.despair_bellposts", kind: "room", behavior: "arena", nameKey: "room.despair_bellposts.name",
    params: {
      type: "combat", theme: "despair", w: 46, h: 28,
      landmarks: [
        { type: "despairPost", x: 11, y: 8, w: 1.4, h: 1.4 }, { type: "despairPost", x: 17, y: 18, w: 1.4, h: 1.4 },
        { type: "despairPost", x: 28, y: 8, w: 1.4, h: 1.4 }, { type: "despairPost", x: 34, y: 18, w: 1.4, h: 1.4 },
        { type: "despairShard", x: 22, y: 12.5, w: 2.4, h: 1.3 },
      ],
      scatter: { trees: 3, rocks: 5 },
      clearZones: [{ x: 14, y: 9, w: 18, h: 9 }],
      spawnZones: [{ x: 8, y: 3, w: 30, h: 5 }, { x: 3, y: 10, w: 6, h: 8 }, { x: 37, y: 10, w: 6, h: 8 }],
      altar: { x: 23, y: 16 },
    },
  },
  {
    id: "room.despair_shardslope", kind: "room", behavior: "arena", nameKey: "room.despair_shardslope.name",
    params: {
      type: "combat", theme: "despair", w: 44, h: 30,
      landmarks: [
        { type: "despairShard", x: 12, y: 9, w: 2.6, h: 1.4 }, { type: "despairShard", x: 30, y: 19, w: 2.6, h: 1.4 },
        { type: "rock", x: 33, y: 9, r: 1.2 }, { type: "rock", x: 11, y: 20, r: 1.1 },
        { type: "despairWall", x: 19, y: 5, w: 6, h: 1 },
      ],
      scatter: { trees: 4, rocks: 5 },
      clearZones: [{ x: 15, y: 10, w: 14, h: 10 }],
      spawnZones: [{ x: 6, y: 3, w: 32, h: 6 }, { x: 36, y: 12, w: 5, h: 8 }, { x: 3, y: 9, w: 5, h: 8 }],
      altar: { x: 22, y: 15 },
    },
  },
  {
    id: "room.despair_hollow", kind: "room", behavior: "arena", nameKey: "room.despair_hollow.name",
    params: {
      type: "combat", theme: "despair", w: 40, h: 30,
      landmarks: [
        { type: "despairWall", x: 6, y: 13, w: 1.1, h: 5 }, { type: "despairWall", x: 33, y: 13, w: 1.1, h: 5 },
        { type: "despairBellFrame", x: 18.5, y: 6, w: 3, h: 1.4 },
        { type: "rock", x: 14, y: 20, r: 1 }, { type: "rock", x: 26, y: 20, r: 1 },
      ],
      scatter: { trees: 3, rocks: 4 },
      clearZones: [{ x: 11, y: 9, w: 18, h: 10 }],
      spawnZones: [{ x: 9, y: 2, w: 22, h: 4 }, { x: 2, y: 8, w: 4, h: 12 }, { x: 34, y: 8, w: 4, h: 12 }],
      altar: { x: 20, y: 15 },
    },
  },
  {
    id: "room.despair_flagmarket", kind: "room", behavior: "merchant", nameKey: "room.despair_flagmarket.name",
    params: {
      type: "merchant", theme: "despair", w: 30, h: 22,
      landmarks: [{ type: "despairBanner", x: 9, y: 7.5, w: 1, h: 0.8 }, { type: "despairBanner", x: 20, y: 7.5, w: 1, h: 0.8 }],
      scatter: { trees: 2, rocks: 4 },
      clearZones: [{ x: 7, y: 5, w: 16, h: 12 }],
      spawnZones: [],
      altar: { x: 15, y: 8.5 },
      shopStands: [{ x: 10.5, y: 12 }, { x: 13.5, y: 12.6 }, { x: 16.5, y: 12.6 }, { x: 19.5, y: 12 }],
    },
  },
  {
    // 首領房：地龍的場地中心＝房間中心 (26, 23)；石柱半徑 13／14.5、孵化器 10–15 都放得下（假設：規格場地半徑未提取，房間比原作小）
    id: "room.despair_greatbell", kind: "room", behavior: "arena", nameKey: "room.despair_greatbell.name",
    params: {
      type: "boss", theme: "despair", w: 52, h: 46,
      landmarks: [
        { type: "despairBell", x: 4, y: 2.5, w: 8, h: 3.5 }, // 無舌巨鐘（西北角）
        { type: "despairWall", x: 41, y: 4, w: 7, h: 1.1 }, { type: "despairWall", x: 3, y: 40, w: 7, h: 1.1 }, { type: "despairWall", x: 42, y: 40, w: 7, h: 1.1 },
        { type: "despairShard", x: 45, y: 22, w: 2.6, h: 1.4 },
      ],
      scatter: { trees: 0, rocks: 2 },
      clearZones: [{ x: 6, y: 6, w: 40, h: 34 }],
      spawnZones: [{ x: 24, y: 14, w: 4, h: 4 }],
      altar: { x: 26, y: 23 },
    },
  },
];

const ZONE = {
  // 寂鐘原（規格 Zone_Despair）：tier 3（只有這一區，必定抽到）。怪物縮放照區域索引公式（src/run/difficulty.js zoneScaling）。
  id: "zone.hushbell", kind: "zone", behavior: "branchingMap", nameKey: "zone.hushbell.name", sourceRef: "zone.0007",
  params: {
    tier: 3, specOrder: 0, specName: "Zone_Despair",
    bossDrop: { id: "skill.burrow", chance: 0.1 }, // 規格：地龍的獨特獎勵 St_U_Burrow（遁土），一般首領機率 0.1
    // 世界生成照規格 catalogs/zones.json 的 Zone_Despair：28 個節點、商人 2–3、事件 0
    world: { numOfNodes: { x: 28, y: 28 }, numOfMerchants: { x: 2, y: 3 }, numOfEvents: { x: 0, y: 0 }, specialNodes: 0 },
    roomPools: specRoomPools("zone.hushbell"), // 原版房間（規格佈局，2026-11-30）；舊的手做房間留在 legacyRoomPools（舊存檔、圖鑑敵人預覽）
    legacyRoomPools: {
      start: ["room.despair_gate"],
      combat: ["room.despair_ashfield", "room.despair_brokenwall", "room.despair_bellposts", "room.despair_shardslope", "room.despair_hollow"],
      merchant: ["room.despair_flagmarket"],
      boss: ["room.despair_greatbell"],
    },
    // 刷怪規則（spawn_Despair_Default：2–3 波、每波人口 3–4、下一波門檻 2–3、逾時 6–10、初始延遲 0–0.5）
    encounters: {
      combat: {
        waves: [2, 3], budget: [3, 4], nextWaveAtPopulation: [2, 3], nextWaveTimeout: [6, 10],
        initialDelay: [0, 0.5], spawnInterval: [0.1, 0.5], // spawnInterval：規格規則沒有，沿用靛痕庭（假設）
        pool: [
          { enemy: "enemy.despair_rat", chance: 0.5, count: [2, 5], minCleared: 0 },
          { enemy: "enemy.despair_fly", chance: 0.7, count: [2, 2], minCleared: 0 },
          { enemy: "enemy.despair_displacer", chance: 0.75, count: [1, 2], minCleared: 2 },
          { enemy: "enemy.despair_dreadbug", chance: 0.6, count: [1, 2], minCleared: 3 },
          { enemy: "enemy.despair_artillery", chance: 0.3, count: [1, 1], minCleared: 4 },
        ],
        // 小頭目候選：規格宣告 ISpawnableAsMiniBoss 的三種（甲蟲沒有宣告，奔鼠沒有小頭目方法）
        miniBossCandidates: ["enemy.despair_displacer", "enemy.despair_fly", "enemy.despair_artillery"],
      },
      // 首領選擇器：mpool_Despair_Boss 只有裂冠地龍（chance 1）；暮星織者 Erebos 是風桅群島介入的特殊首領，不在這裡
      boss: { boss: "enemy.despair_azurak", initialDelay: 0 },
    },
  },
  refs: {
    rooms: ROOMS.map((r) => r.id),
    enemies: ["enemy.despair_displacer", "enemy.despair_dreadbug", "enemy.despair_fly", "enemy.despair_rat", "enemy.despair_artillery", "enemy.despair_azurak"],
  },
};

// ---------------------------------------------------------------- 行為驗證
const need = (p, keys) => keys.filter((k) => p[k] === undefined).map((k) => `缺少參數 ${k}`);
const needObject = (p, key) => (p[key] && typeof p[key] === "object" ? [] : [`${key} 必須是物件`]);
const enemyCheck = (p) => [...need(p, ["hp", "radius", "speed", "ad", "ap"]), ...needObject(p, "moves")];
const BEHAVIORS = {
  despairDisplacer: { kinds: ["enemy"], validate: (p) => [...enemyCheck(p), ...["attack", "dash", "blink", "egg"].filter((m) => !p.moves?.[m]).map((m) => `moves.${m} 必填`)] },
  despairDreadBug: { kinds: ["enemy"], validate: (p) => [...enemyCheck(p), ...["attack", "jump", "jumpBack"].filter((m) => !p.moves?.[m]).map((m) => `moves.${m} 必填`)] },
  despairFly: { kinds: ["enemy"], validate: (p) => [...enemyCheck(p), ...["attack", "melee", "paralyze"].filter((m) => !p.moves?.[m]).map((m) => `moves.${m} 必填`)] },
  despairRat: { kinds: ["enemy"], validate: (p) => [...enemyCheck(p), ...["attack", "kite", "explosion"].filter((m) => !p.moves?.[m]).map((m) => `moves.${m} 必填`)] },
  despairArtillery: { kinds: ["enemy"], validate: (p) => [...enemyCheck(p), ...["barrage", "melee"].filter((m) => !p.moves?.[m]).map((m) => `moves.${m} 必填`)] },
  despairSpawner: { kinds: ["enemy"], validate: (p) => [...enemyCheck(p), ...(Array.isArray(p.moves?.spawn?.entries) ? [] : ["moves.spawn.entries 必須是陣列"])] },
  despairPillar: { kinds: ["enemy"], validate: (p) => enemyCheck(p) },
  despairEgg: { kinds: ["enemy"], validate: (p) => need(p, ["radius"]) },
  despairAzurak: {
    kinds: ["enemy"],
    validate: (p) => [
      ...enemyCheck(p),
      ...(Array.isArray(p.pools) && p.pools.length === 2 ? [] : ["pools 必須是兩個招式池"]),
      ...(p.pools ?? []).flat().concat(p.basics ?? []).filter((m) => !p.moves?.[m]).map((m) => `moves.${m} 必填`),
      ...(Array.isArray(p.moves?.stompGlobal?.patterns) && p.moves.stompGlobal.patterns.length === 14 ? [] : ["stompGlobal.patterns 必須是 14 種圖案"]),
    ],
  },
};

// ---------------------------------------------------------------- 文字（zh-TW）
const LOCALE = {
  "zone.hushbell.name": "寂鐘原",
  "enemy.despair_displacer.name": "裂隙穿行獸",
  "enemy.despair_dreadbug.name": "躍棘甲蟲",
  "enemy.despair_fly.name": "灰針翅獸",
  "enemy.despair_rat.name": "裂囊奔鼠",
  "enemy.despair_artillery.name": "囊砲重獸",
  "enemy.despair_spawner.name": "裂巢孵化器",
  "enemy.despair_pillar.name": "碎輪石柱",
  "enemy.despair_egg.name": "裂隙蛋殼", // 本作命名
  "enemy.despair_azurak.name": "裂冠地龍",
  "enemy.despair_azurak.title": "寂鐘原地底的盤首", // 本作命名（字卡副標）
  "room.despair_gate.name": "斜鐘架", "room.despair_ashfield.name": "灰燼原", "room.despair_brokenwall.name": "斷垣", // 房間名：本作命名
  "room.despair_bellposts.name": "鐘柱道", "room.despair_shardslope.name": "碎鐘坡", "room.despair_hollow.name": "空鳴窪",
  "room.despair_flagmarket.name": "白旗攤", "room.despair_greatbell.name": "無舌巨鐘",
  // 首領大招字卡（render/event_fx.js 的 boss.ultimate 讀 fx.ult.<subKind>）
  "fx.ult.despairRoll": "碎輪翻滾", "fx.ult.despairRoar": "躲進石柱的影子！", "fx.ult.despairGlobal": "環弧踐踏", "fx.ult.despairBlock": "正面格擋——繞到背後！",
};

// ---------------------------------------------------------------- 素材綁定（繪製器在 src/render/zone_packs/zone_despair*.js）
const PAINTER_OF = {
  "enemy.despair_displacer": "despairDisplacer", "enemy.despair_dreadbug": "despairDreadBug", "enemy.despair_fly": "despairFly", "enemy.despair_rat": "despairRat",
  "enemy.despair_artillery": "despairArtillery", "enemy.despair_spawner": "despairSpawner", "enemy.despair_pillar": "despairPillar", "enemy.despair_egg": "despairEgg",
  "enemy.despair_azurak": "despairAzurak",
};
const ASSETS = Object.entries(PAINTER_OF).map(([contentId, painter]) => ({ contentId, event: "sprite", asset: { type: "sprite", painter } }));

export default {
  definitions: [...ENEMIES, ...ROOMS, ZONE],
  locale: LOCALE,
  behaviors: BEHAVIORS,
  assets: ASSETS,
};
