// 靛痕庭（墨域）敵人與首領資料（照規格包，見 docs/spec/INK_ZONE.md）。behavior 對應 src/sim/enemies/ink_enemies.js、ink_bosses.js。
// 寫法同 enemies.js：channel 通道、delay 通道後到命中、post 收招、cooldown 冷卻、range AI 射程；coef 傷害係數、stat 用 AD 或 AP、
// element 元素（dark 暗、light 光、fire 火）。規格的多邊形判定以扇形（arc）或矩形（rect）近似，註明「近似」。

export const INK_ENEMIES = [
  {
    id: "enemy.hangblade", kind: "enemy", behavior: "inkSword", monsterType: "lesser", nameKey: "enemy.hangblade.name", sourceRef: "enemy.0030",
    params: {
      hp: 40, ad: 7, ap: 7, speed: 8, radius: 0.45, mass: 0.5, cost: 0.25, spawnTime: 0.8, hover: 0.4,
      moves: {
        // 衝鋒普攻：0.3 秒衝 10 格（可越地形），沿路圓 r0.7 每目標 1 次
        charge: { range: 10, channel: 1.5, cooldown: 4, post: 0, distance: 10, duration: 0.3, hitStart: 0.075, hitRadius: 0.7, coef: 1, stat: "ad" },
        kite: { minTime: 3, maxTime: 6, giveUpDistance: 15, spreadDeg: 45 },
      },
    },
  },
  {
    id: "enemy.rentsleeve", kind: "enemy", behavior: "inkBlade", nameKey: "enemy.rentsleeve.name", sourceRef: "enemy.0031",
    params: {
      hp: 235, ad: 38, ap: 38, speed: 3.2, radius: 0.35, mass: 0.9, cost: 0.85, spawnTime: 0.5, miniBossCandidate: true,
      moves: {
        // 近身雙斬：0.05 秒、再 0.2 秒各一斬 0.5×AD 暗（6 點多邊形 x±2、y 0–2.5，近似扇形 r2.5 半角 40°）
        double: { range: 2, channel: 0.65, cooldown: 2, post: 0.35, gap: 0.2, coef: 0.5, stat: "ad", element: "dark", radius: 2.6, arcDeg: 80 },
        // 閃步斬：瞬移到目標前 1.5 → 等 1.2/攻速 → 斬波（飛 11、速 10、r1、穿透）＋近身斬 1.6×AD（近似扇形 r4 半角 45°）
        blink: { range: 7, chance: 0.8, channel: 0.3, cooldown: 6, travel: 0.15, behind: 1.5, wait: 1.2, waveSpeed: 10, waveRange: 11, waveRadius: 1, waveCoef: 0.5, slashCoef: 1.6, slashRadius: 4, slashArcDeg: 90, stat: "ad", element: "dark", knockback: 2.5, waveKnockback: 1.25, recover: 1.9 },
      },
    },
  },
  {
    id: "enemy.hookspear", kind: "enemy", behavior: "inkSpear", nameKey: "enemy.hookspear.name", sourceRef: "enemy.0032",
    params: {
      hp: 260, ad: 32, ap: 32, speed: 5.0, radius: 0.45, mass: 1, cost: 1, spawnTime: 0.5, miniBossCandidate: true,
      moves: {
        // 普攻：65% 掃矛（近似扇形 r3.5 半角 75°）、否則突刺（矩形 1.5×15 前移 6.5）
        attack: { range: 3, cooldown: 4, sweepChance: 0.65, sweepWindup: 1, thrustWindup: 1.3, extraWindup: 0.2, sweepCoef: 1, thrustCoef: 1.55, stat: "ad", element: "dark", sweepRadius: 3.5, sweepArcDeg: 150, thrustLength: 15, thrustWidth: 1.5, thrustOffset: 6.5, knockback: 2.5, post: 0.2 },
        dash: { range: 5.5, channel: 0.25, cooldown: 4, post: 0.15, distance: 5, duration: 0.15, resetChance: 0.2 },
      },
    },
  },
  {
    id: "enemy.inkeave", kind: "enemy", behavior: "inkArcher", nameKey: "enemy.inkeave.name", sourceRef: "enemy.0024",
    params: {
      hp: 190, ad: 42, ap: 42, speed: 4.0, radius: 0.6, mass: 0.9, cost: 1, spawnTime: 1.0, miniBossCandidate: true,
      moves: {
        // 落點箭雨：預警 1.5 秒 → 圓 r3 持續 2.5 秒，每 0.175 秒 0.22×AD 暗
        rain: { range: 15, channel: 1.2, cooldown: 6.5, post: 1, warn: 1.5, radius: 3, duration: 2.5, tick: 0.175, coef: 0.22, stat: "ad", element: "dark" },
        // 後撤攻擊：扇形（近似 r5 半角 45°）1×AD、擊退 4，然後向後 7.5 格
        retreat: { range: 3, channel: 0.6, cooldown: 11, post: 1, coef: 1, stat: "ad", radius: 5, arcDeg: 90, knockback: 4, distance: 7.5, duration: 1 },
        kite: { minTime: 2, maxTime: 3, giveUpDistance: 25, spreadDeg: 20 },
      },
    },
  },
  {
    id: "enemy.emberhorn", kind: "enemy", behavior: "inkBeast", nameKey: "enemy.emberhorn.name", sourceRef: "enemy.0029",
    params: {
      hp: 635, ad: 48, ap: 48, speed: 5.5, radius: 1.5 /* 規格外半徑 2.0、內 1.5：碰撞用內半徑 */, mass: 4, cost: 1.5, unstoppable: true, spawnTime: 1.4, miniBossCandidate: true,
      basicMove: "swipe", // 普攻是哪一招（moves 的第一招 entry 是入場踏擊）：小頭目的技能急速不縮短普攻
      moves: {
        entry: { warn: 1.4, radius: 3.5, coef: 1.5, stat: "ap", knockback: 3.5, knockup: 1.2 },
        // 普攻：6 點多邊形（近似扇形 r3.5 半角 50°）1×AD
        swipe: { range: 3.5, channel: 0.85, delay: 0.05, cooldown: 2, post: 0.75, coef: 1, stat: "ad", radius: 3.8, arcDeg: 100, knockback: 0.5 },
        // 撲咬：向前 7.5，矩形 3.2×13 前移 6 抓人 → 拖到前方、暈眩 1 秒、咬 0.5+0.5+1 ×AP
        pounce: { range: 8, channel: 1.25, cooldown: 8, post: 1.5, distance: 7.5, duration: 0.35, width: 3.2, length: 13, offset: 6, drag: 4, stun: 1, bites: [[0.101, 0.5], [0.381, 0.5], [1.0, 1]], stat: "ap", missRefund: 0.5 },
        // 落火：7 個落點距自身 2.5–7.5、彼此 ≥1.5；各預警 0.8 秒，圓 r2 1.2×AP 火
        fireRain: { range: 7, channel: 1.4, cooldown: 15, post: 2.5, count: 7, minDist: 2.5, maxDist: 7.5, spacing: 1.5, gap: 0.2, warn: 0.8, radius: 2, coef: 1.2, stat: "ap", element: "fire" },
      },
    },
  },
  // ---------------------------------------------------------------- 首領
  {
    id: "enemy.flintseal", kind: "enemy", behavior: "inkBossA", nameKey: "enemy.flintseal.name", sourceRef: "enemy.0027", boss: true,
    params: {
      hp: 10800, ad: 45, ap: 45, speed: 5.0, radius: 0.75, mass: 99, cost: 2, unstoppable: true, thinkInterval: 0.25, spawnStun: 1.5,
      phases: { unlock: 0.65, rage: 0.35, push: 5, stall: 3.5 },
      rage: { attackSpeed: 0.2, moveSpeed: 0.2, armor: 35, damage: 0.2 },
      moves: {
        // 踏弧（普攻）：衝到目標距離+1.5（≤8）→ 引導 0.65 → 矩形 2.3×6.5 前移 2.5：1.7×AD 暗
        stepArc: { range: 8, cooldown: 2, post: 1, dashSpeed: 30, windup: 0.65, width: 2.3, length: 6.5, offset: 2.5, coef: 1.7, stat: "ad", element: "dark", knockback: 4, recover: 0.55, rageBolts: [3, 6, 9, 12, 15], rageBoltGap: 0.15, rageBoltRadius: 1.5, rageBoltCoef: 0.8, rageBoltDelay: 0.55 },
        // 聚線重印：施放點預警 1.35 → 矩形 16×5：2.8×AP，拉到軸線並暈眩 1.5
        gatherSeal: { chance: 0.3, range: 7, cooldown: 15, channel: 1.35, post: 1.5, length: 16, width: 5, coef: 2.8, stat: "ap", stun: 1.5 },
        // 刻輪光掃：瞬移到目標後方 2 → 1.2 秒預警 → 1.2 秒掃 180°（長楔約 17.5，近似矩形寬 3）：首次 1.7×AP 光，之後每 0.15 秒 0.3×AP
        wheelSweep: { chance: 0.3, range: 9, cooldown: 25, channel: 0.3, blink: 0.5, stand: 1, warn: 1.2, sweepTime: 1.2, sweepDeg: 180, rageSweepTime: 4, rageSweepDeg: 360, length: 17.5, width: 3.2, firstCoef: 1.7, tickCoef: 0.3, tick: 0.15, stat: "ap", element: "light", post: 1.5 },
        // 疊掌印：蓄力 1 秒，預測位置一掌（近似圓 r3）1.8×AP 擊飛；狂暴 5 掌
        palms: { chance: 0.7, range: 9, cooldown: 3, charge: 1, radius: 3, coef: 1.8, stat: "ap", knockup: 1, ragePalms: 5, rageGap: 0.155, rageStep: [5, 8] },
        // 裂岩列（狂暴）：最多 12 塊矩形 4×16，預警 2 秒，1.5×AD
        rockLines: { cooldown: 30, count: 12, gap: [0.2, 0.5], warn: 2, width: 4, length: 16, coef: 1.5, stat: "ad", knockback: 8, ring: [5, 18] /* 規格 5–35；本作房間較小，假設 5–18 */ },
        // ---- pool 1（困難變體，本作：困難／夢魘難度使用）----
        // 燧光步（普攻）：位移後朝預測點發光矛（飛 25、速 30→7、r2、穿透）1.7×AD 光
        lightSpear: { range: 8.5, cooldown: 2.8, post: 1, move: 5, moveTime: 0.55, speed: 30, minSpeed: 7, accel: -50, radius: 2, maxDist: 25, coef: 1.7, stat: "ad", element: "light", knockback: 2, phantoms: 3 },
        // 煙返扇：瞬移到目標後 3 → 扇形（近似扇形 r8 半角 60°）預警 1 秒，每 0.1 秒 4 次 0.25×AD 暗
        smokeFan: { chance: 0.3, range: 9, cooldown: 10, blink: 0.15, stand: 1, warn: 1, radius: 8, arcDeg: 120, ticks: 4, tick: 0.1, coef: 0.25, stat: "ad", element: "dark", post: 1.8 },
        // 合紋拳：扇形拉引（近似扇形 r17 半角 20°）1×AD 拉到面前 → 0.55 秒後矩形 3×18：2.5×AD
        unionFist: { chance: 0.3, range: 15, cooldown: 15, channel: 1, pullRadius: 17, pullArcDeg: 40, pullCoef: 1, punchDelay: 0.55, width: 3, length: 18, punchCoef: 2.5, stat: "ad", knockback: 8, post: 1 },
        // 奔燧：6 秒霸體衝撞（可移動），每 0.45 秒重新朝英雄衝，方盒 6×6 每 0.1 秒 0.25×AD
        flintRush: { chance: 0.7, range: 6.5, cooldown: 20, channel: 1, duration: 6, redirect: 0.45, speedBonus: 0.25, box: 6, tick: 0.1, coef: 0.25, stat: "ad", knockback: 0.5, post: 1.5 },
        // 封印崩解（大招）：4 波安全圈（半徑 4/3.4/2.8/2.2），圈外 2×AP、擊退 4、暈眩 1.5
        sealCollapse: { cooldown: 80, waves: 4, radii: [4, 3.4, 2.8, 2.2], charge: 3.5, gapAfter: 1, rageGap: 0.5, extraCircles: 7, nearRange: [7.8, 12], farRange: [9, 15] /* 規格 17–25；房間較小，假設 */, coef: 2, stat: "ap", knockback: 4, stun: 1.5 },
      },
    },
  },
  {
    id: "enemy.foldedge", kind: "enemy", behavior: "inkBossB", nameKey: "enemy.foldedge.name", sourceRef: "enemy.0025", boss: true,
    params: {
      hp: 9600, ad: 56, ap: 56, speed: 3.5, radius: 0.75, mass: 99, cost: 2, unstoppable: true, thinkInterval: 0.25, spawnStun: 2.2,
      phantomPower: 30 / 56, // 幻象用自己的 AD/AP（30），以母體比例換算
      phases: { unlock: 0.65, rage: 0.35, push: 5, stall: 3.5 },
      rage: { attackSpeed: 0.2, moveSpeed: 0.2, armor: 35, damage: 0.2 },
      moves: {
        // 斜鋒步（普攻）：隱身衝到距目標 3.5 → 引導 0.85 → 寬刀弧（近似扇形 r6 半角 70°）1×AD 擊退 2
        slantStep: { range: 10, cooldown: 3, channel: 0.8, standOff: 3.5, windup: 0.85, radius: 6.2, arcDeg: 140, coef: 1, stat: "ad", knockback: 2, recover: 2, rage: { cooldown: 4, channel: 0.4, range: 12, windup: 0.75, recover: 0.5, phantomChance: 0.8, phantomWarn: 1, phantomRadius: 4.2, phantomArcDeg: 120 } },
        // 曲線掠步：曲線移動 → 0.75 秒後前衝 7 格，尖形（近似矩形 1.8×10.9）1.5×AD
        curveStep: { chance: 0.7, range: 9, cooldown: 8, channel: 0.05, curveSpeed: 8, wait: 0.75, dash: 7, dashTime: 0.2, width: 1.8, length: 10.9, coef: 1.5, stat: "ad", knockback: 4, post: 0.5 },
        // 束線刺：追蹤 2.3 秒 → 矩形 1.5×20 突刺，前衝 22，命中拖到終點並暈眩 1.5，2×AD
        lineThrust: { chance: 0.3, range: 15, cooldown: 25, track: 2.3, lock: 0.35, width: 1.5, length: 20, dash: 20, coef: 2, stat: "ad", stun: 1.5, ragePhantoms: 4, rageGap: 0.5 },
        // 落礫錘：2.7 秒霸體，躍起落在 1.2 秒預測點，圓 r5：2.5×AD 擊飛 2；狂暴另有 4 波十字地裂
        rockHammer: { chance: 0.5, range: 14, minDistance: 3.5, cooldown: 8, total: 2.7, jumpAt: 0.8, airTime: 0.5, radius: 5, coef: 2.5, stat: "ad", knockup: 2, post: 1.5, rageWaves: [3, 8, 13, 18], rageRadius: 2.8, rageCoef: 1.5 },
        // 懸鋒（狂暴）：5 把浮劍依序落在預測點 + [0,3]，圓 r2：1.5×AD
        hangingBlades: { range: 11, cooldown: 18, count: 5, first: 1, gap: 0.25, warn: 1, radius: 2, coef: 1.5, stat: "ad", knockback: 2.5 },
        // ---- pool 1（困難變體）----
        // 雙鋒迴手（普攻）：兩段斬（近似扇形 r4.7 半角 60°）各 1×AD，之後隨機後續（後撤突刺／橫掃／躍擊）
        twinReturn: { range: 7, cooldown: 4, channel: 0.55, gap: 0.2, step: 2.25, radius: 4.7, arcDeg: 120, coef: 1, stat: "ad", knockback: 2, post: 1, sweepWidth: 3, sweepLength: 18, leapRadius: 3.5, leapCoef: 1 },
        // 短影移：無傷害的兩段位移（拉開距離 → 瞬移到你身邊）
        shadowShift: { chance: 0.5, range: 25, cooldown: 12, channel: 0.1, first: [6, 7], firstSpeed: 10, second: 0.3, post: 1 },
        // 背切影：穿過目標瞬移到身後 8 格，0.55 秒後弧形（近似扇形 r9.8 半角 40°）1×AD
        backCut: { chance: 0.2, range: 12, cooldown: 4, behind: 8, blink: 0.25, warn: 0.55, radius: 9.8, arcDeg: 80, coef: 1, stat: "ad", knockback: 4, post: 1 },
        // 返矛印：擲矛 18 格（飛行中圓 r3.5 0.2×AD），落地區 5 次 0.25×AD，60% 瞬移到矛：圓 r7.5 2×AD 擊飛
        spearMark: { chance: 0.4, range: 20, cooldown: 20, channel: 0.75, distance: 18, flyCoef: 0.2, flyRadius: 3.5, zoneRadius: 3.5, zoneTicks: 5, zoneTick: 0.25, zoneCoef: 0.25, teleportChance: 0.6, slamRadius: 7.5, slamWarn: 0.65, slamCoef: 2, stat: "ad", knockup: 2, post: 0.75 },
        // 折光列陣（大招）：5 波 × 10 個幻象長條 1.4×70（房間內裁切），2.35×AP 暗（幻象 AP）、暈眩 0.8
        refractArray: { cooldown: 80, waves: 5, perWave: 10 /* 規格 10；本作房間較小，實際數量見 ink_bosses.js */, ring: [15, 22], warn: 1.1, gap: 0.5, width: 1.4, length: 60, coef: 2.35, stat: "ap", element: "dark", stun: 0.8, knockback: 4 },
      },
    },
  },
];

/** 靛痕庭小頭目的個別修改（加進 MINIBOSS_RULES.perEnemy，見 enemies.js）。 */
export const INK_MINIBOSS = {
  "enemy.rentsleeve": { attackSpeedBonus: 0.4, waveCount: 3, waveSpreadDeg: 20 },
  "enemy.hookspear": { attackSpeedBonus: 0.5 },
  "enemy.inkeave": { attackSpeedBonus: 0.4, rainRadius: 4.2, rainWarn: 0.6 },
  "enemy.emberhorn": { pounceChannelScale: 0.7, pounceCooldown: 0, fireCount: 21, abilityHaste: 100 }, // 規格 Mon_Ink_DivineAnimal：撲咬冷卻 0、技能急速再 +100（跟通用 +50 相加）
};
