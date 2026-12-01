// 區域包：熔脊（Zone_LavaLand，tier 1）的資料——敵人、首領、房間、區域定義、文字、行為驗證、素材綁定。
// 模擬（敵人 AI）在 src/sim/batches/zone_lavaland*.js，畫面（繪製器、地面主題）在 src/render/zone_packs/zone_lavaland*.js。規則見 docs/ZONE_PACK_GUIDE.md。
// 數值照規格包 portable/LAVA_*.md、lava_enemy_parameters.json、BOSS_INFERNUS.md、boss_batch8_parameters.json（基礎值；區域縮放自動算）。
// 寫法同 enemies_ink.js：channel 前搖、post 收招、cooldown 冷卻、range AI 射程；coef 傷害係數、stat 用 AD 或 AP。
// 規格的多邊形判定以扇形（arc）或矩形（rect）近似，註明「近似」。招式鍵名加前綴（wolf／spider／forge／cinder／titan），避免跟共用的 move.* 文字撞名。
import { specRoomPools } from "./spec_rooms.js";

const need = (params, fields) => fields.filter((f) => typeof params[f] !== "number" || !Number.isFinite(params[f])).map((f) => `參數 ${f} 必須是數字`);
const needObject = (params, field) => (params[field] && typeof params[field] === "object" ? [] : [`參數 ${field} 必須是物件`]);
const enemyCheck = (p) => [...need(p, ["hp", "radius", "speed", "ad", "ap"]), ...needObject(p, "moves")];

// ---------------------------------------------------------------- 一般敵人
const ENEMIES = [
  {
    // 燼靈｜裂焰行者（Mon_LavaLand_FireElemental）
    id: "enemy.cinderwalker", kind: "enemy", behavior: "lavaElemental", nameKey: "enemy.cinderwalker.name", sourceRef: "enemy.0034",
    params: {
      hp: 360, ad: 38, ap: 38, speed: 5.75, radius: 0.45 /* 規格外半徑 1.0、內 0.4 */, mass: 0.9, cost: 1.5, spawnTime: 0.5, miniBossCandidate: true,
      // 小頭目：通用加成＋地點爆炸冷卻 ×0.5、不會自爆（maxCharges=0）、普攻收招 0.25、攻速 +50%
      miniBoss: { attackSpeedBonus: 0.5, explosionCooldownScale: 0.5, noDestruct: true, laserPost: 0.25 },
      moves: {
        // 線形普攻：前搖 1.7 → 矩形 1.5×13（前移 7）0.84×AP 火＋緩速 30% 1.5 秒；1 秒後末端圓 r2.5 同傷害＋擊退 1.25
        cinderLine: { range: 10, cooldown: 4, channel: 1.7, post: 1, coef: 0.84, stat: "ap", offset: 7, length: 13, width: 1.5, slow: 0.3, slowTime: 1.5, explosionDelay: 1, explosionAt: 13.5, explosionRadius: 2.5, explosionKnockback: 1.25 },
        // 地點爆炸：前搖 1.25 → 0.1 秒後圓 r3 1×AP 火、緩速 30% 3 秒、擊飛 → 殘留火池
        cinderBlast: { range: 10, cooldown: 10, channel: 1.25, post: 2, damageDelay: 0.1, radius: 3, coef: 1, stat: "ap", slow: 0.3, slowTime: 3, knockup: 1.5 },
        // 爆炸殘留（ExplosionSub）：r3、3.6 秒、每 0.5 秒 0.1×AP 火 DoT、緩速 50% 0.5 秒
        cinderResidue: { r: 3, seconds: 3.6, interval: 0.5, coef: 0.1, stat: "ap", slow: 0.5, slowTime: 0.5 },
        // 後撤：50%（按 AI 次數）、距離 < 4；充能 2、冷卻 12、兩次至少隔 3 秒；0.5 秒滑 6.5 格，結束發呆 0.25
        cinderBackstep: { charges: 2, cooldown: 12, minDelay: 3, chance: 0.5, trigger: 4, channel: 0.25, duration: 0.5, distance: 6.5, finish: 0.25 },
        // 低血移形自爆：生命 ≤ 35%；護盾＝缺失生命 × 0.3；0.65 秒移到目標身後 1.5；發呆 5 秒；0.1＋3 秒後圓 r5 1.5×AP 火
        cinderShift: { cooldown: 30, hpAt: 0.35, channel: 1.15, appear: 0.65, behind: 1.5, shieldRatio: 0.3, finish: 5, subDelay: 0.1, explodeDelay: 3, radius: 5, coef: 1.5, stat: "ap", knockback: 1, knockup: 1.5 },
      },
    },
  },
  {
    // 熔巢蛛｜赤縫伏蛛（Mon_LavaLand_InfernoSpider）
    id: "enemy.riftspider", kind: "enemy", behavior: "lavaSpider", nameKey: "enemy.riftspider.name", sourceRef: "enemy.0035",
    params: {
      hp: 220, ad: 13, ap: 13, speed: 5, radius: 0.6 /* 規格外 0.85、內 0.6 */, mass: 0.8, cost: 1, spawnTime: 0.5, miniBossCandidate: true,
      // 小頭目：通用加成、攻速 +15%、熔彈三發（+15°、原角、−15°）、射程 +5
      miniBoss: { attackSpeedBonus: 0.15, lavaCount: 3, lavaSpreadDeg: 15, lavaRangeBonus: 5 },
      moves: {
        // 前衝咬：前搖 0.75 → 0.25 秒衝 4 格，判定框 2.49×2.5（前移 1.5）1×AP（無元素）
        spiderBite: { range: 4, cooldown: 1.45, channel: 0.75, post: 1.5, coef: 1, stat: "ap", distance: 4, duration: 0.25, boxWidth: 2.49, boxLength: 2.5, boxOffset: 1.5 },
        // 熔彈：前搖 0.55 → 速 13.5、半徑 0.25、最遠 20，1×AP 火
        spiderShot: { range: 6, cooldown: 3.7, channel: 0.55, post: 0.3, speed: 13.5, radius: 0.25, maxDist: 20, startFront: 0.75, coef: 1, stat: "ap" },
        // 跳躍（森林共用 Ai_Mon_Forest_SpiderWarrior_Jump）：25%、冷卻 3.5、最短 5.5、0.55 秒；落點＝目標距離＋1，再加半徑 3 隨機偏移
        spiderJump: { cooldown: 3.5, minimumDelay: 1, post: 0.5, range: 10, duration: 0.55, chance: 0.25, minDistance: 5.5, scatter: 3, behind: 1, height: 1 },
      },
    },
  },
  {
    // 熔岩巨獸｜赤爐重拳（Mon_LavaLand_Magmadon）
    id: "enemy.forgefist", kind: "enemy", behavior: "lavaMagmadon", nameKey: "enemy.forgefist.name", sourceRef: "enemy.0037",
    params: {
      hp: 600, ad: 45, ap: 50, speed: 6, radius: 1.3 /* 規格外 1.8、內 1.3 */, mass: 3, cost: 1.5, unstoppable: true, spawnTime: 0.5, miniBossCandidate: true,
      miniBoss: {}, // 規格：通用加成＋一份全零 StatBonus
      moves: {
        // 普攻：前搖 1.35 → 五發落彈（−30…+30°，純表現）→ 0.1 秒後扇形（規格多邊形扇環 r≈2.5–7、±60°，近似扇形 r7 半角 60°）1×AP 火，4 格內 ×1.5，擊退 2.5
        forgeVolley: { range: 4.5, cooldown: 2.2, channel: 1.35, post: 1, maxAngle: 120, count: 5, startDist: 3, endDist: 5.5, shotSpeed: 40, atkDelay: 0.1, damageDelay: 0.05, coef: 1, stat: "ap", radius: 7, halfArcDeg: 60, closeDist: 4, closeMul: 1.5, knockback: 2.5 },
        // 環爆：前搖 1.6 → 圓 r5.5 1.6×AP 火、擊退 2.5 → 4 發落彈（起角隨機＋0/90/180/270、距離 7、速 5、每發隔 0.1）
        //   落彈：圓 r2 1×AP 火、擊退 1.25 → 火池（Charge_Magma）r2.5、4 秒、每 0.5 秒 0.05×AP、緩速 35% 0.4 秒
        forgeRing: { range: 6, cooldown: 10, channel: 1.6, post: 1.2, radius: 5.5, coef: 1.6, stat: "ap", knockback: 2.5, bombCount: 4, bombGap: 0.1, bombDistance: 7, bombSpeed: 5, bombRadius: 2, bombCoef: 1, bombKnockback: 1.25, poolRadius: 2.5, poolTime: 4, poolTick: 0.5, poolCoef: 0.05, poolSlow: 0.35, poolSlowTime: 0.4 },
      },
    },
  },
  {
    // 灼原狼｜燎痕追跡者（Mon_LavaLand_SuperheatedWolf）
    id: "enemy.scorchtracker", kind: "enemy", behavior: "lavaWolf", nameKey: "enemy.scorchtracker.name", sourceRef: "enemy.0038",
    params: {
      hp: 170, ad: 23, ap: 23, speed: 5.525, radius: 0.45 /* 規格外 0.45、內 0.25 */, mass: 0.7, cost: 1, spawnTime: 0.4, miniBossCandidate: true,
      miniBoss: { attackSpeedBonus: 0.3, moveSpeedBonus: 0.3 }, // 規格：通用加成、移速與攻速各 +30%
      moves: {
        // 普攻：前搖 0.45 → 0.05 秒後矩形 1.75×4（前移 2.25）1×AD（無元素）、擊退 1.25
        wolfBite: { range: 3.5, cooldown: 1.5, channel: 0.45, delay: 0.05, post: 1.25, coef: 1, stat: "ad", offset: 2.25, length: 4, width: 1.75, knockback: 1.25 },
        // 自爆：冷卻無窮（一次）；value < 0.2、生命 < 0.99、AI 射程 8；2 秒後（最後 0.2 秒自己發呆）圓 r5 3×AP 火、擊退 1.25，然後死亡
        //   （規格冷卻是正無窮，這裡用 once 表示；圖鑑才不會顯示「Infinity 秒」）
        //   傳播：0.1–0.35 秒後半徑 6 內的同型狼全部設立即自爆要求
        wolfBlast: { once: true /* 規格冷卻＝無窮 */, chance: 0.2, hpBelow: 0.99, range: 8, propagateRadius: 6, propagateDelay: [0.1, 0.35], explodeDelay: 2, radius: 5, coef: 3, stat: "ap", knockback: 1.25 },
      },
    },
  },
  {
    // 熔脊柱｜熔脈立柱（Mon_LavaLand_InfernusPillar）：首領的無敵柱，人口 0、不可阻擋、不會動；障礙半徑 0.7（NavMeshObstacle extents）；規格 type＝Lesser（次級：經驗、金幣、回復球機率都照次級，2026-11-30 補）
    id: "enemy.lava_pillar", kind: "enemy", behavior: "lavaPillar", monsterType: "lesser", nameKey: "enemy.lava_pillar.name", sourceRef: "enemy.0036",
    params: {
      hp: 250, ad: 20, ap: 20, speed: 0, radius: 0.7, mass: 999, cost: 0, unstoppable: true, spawnTime: 1,
      moves: { pillarBolt: { interval: 0.6, speed: 30, radius: 0.4 } }, // 每 0.6 秒（嚴格超過）朝首領射追蹤彈（純表現）
    },
  },
];

// ---------------------------------------------------------------- 首領
const BOSS = {
  // 炎冠巨王｜赤燼泰坦（Mon_LavaLand_BossInfernus）
  id: "enemy.cinder_titan", kind: "enemy", behavior: "lavaInfernus", nameKey: "enemy.cinder_titan.name", titleKey: "enemy.cinder_titan.title", sourceRef: "enemy.0033", boss: true,
  params: {
    hp: 9600, ad: 40, ap: 40, speed: 5.5, radius: 1.0 /* 規格外 1.0、內 0.6 */, mass: 99, cost: 5, unstoppable: true, thinkInterval: 0.25,
    intro: { seconds: 3.4 }, // 登場演出稍長一點（本作設計；鏡頭腳本用 encounter.js 預設：推近首領 → 拉回英雄）
    moves: {
      // ---- pool 0 普攻 ----
      // 重拳：前搖 0.8 → 扇形（8 點多邊形，近似扇形 r7.2、半角 62°）0.92×AD 火 → 撞牆擊退
      titanPunch: { range: 7, cooldown: 2.2, channel: 0.8, post: 0.75, coef: 0.92, stat: "ad", radius: 7.2, halfArcDeg: 62 },
      // ---- pool 1 普攻 ----
      // 強化重拳：充能 2、冷卻 2.2、兩次隔 1 秒；前搖 0.6 → 0.05 秒後扇環（近似矩形 6.4×5 前移 5.6）1×AD 火、擊飛 1 → 撞牆擊退＋2 格
      titanAltPunch: { range: 8, charges: 2, cooldown: 2.2, minDelay: 1, channel: 0.6, damageDelay: 0.05, post: 0.45, coef: 1, stat: "ad", offset: 5.6, length: 5, width: 6.4, knockup: 1, addDist: 2 },
      // 撞牆擊退（WallStunKnockback）：最遠 6 × max(0.25, 特殊技能倍率)、速 25；撞牆 0.7×AP、暈眩 0.5
      titanWallStun: { maxDist: 6, speed: 25, wallCoef: 0.7, wallStat: "ap", stunTime: 0.5 },
      // 踐踏：開場在冷卻（startCharges 0）、冷卻 10、前搖 0.85、收招 1.5；圓 r4.75 0.8×AD、擊飛 1.25、暈眩 0.75
      //   噴發：圖樣 9 向（每 40°）或前方 5 向（−30…30°）；6 波、半徑 3＋2.5×波、每波隔 0.035；r1.6、0.7 秒後 1.5×AP 火、擊飛 1.2、擊退 4.25；同目標 1.5 秒限流
      titanStomp: {
        range: 13.5, cooldown: 10, startCharges: 0, channel: 0.85, damageDelay: 0.05, post: 1.5, predict: 1.4, radius: 4.75, coef: 0.8, stat: "ad", knockup: 1.25, stun: 0.75,
        patterns: [{ angles: [0, 40, 80, 120, 160, 200, 240, 280, 320], local: false }, { angles: [-30, -15, 0, 15, 30], local: true }],
        startDistance: 3, stepDistance: 2.5, waves: 6, waveInterval: 0.035, eruptRadius: 1.6, eruptDelay: 0.7, eruptCoef: 1.5, eruptStat: "ap", eruptKnockup: 1.2, eruptKnockback: 4.25, eruptHitCooldown: 1.5,
      },
      // 跳躍：開場在冷卻、冷卻 12、前搖 0.2；升空 0.2＋0.1 → 預警 1 秒 → 落下 0.1 → 圓 r4 2×AP、擊飛 1.25、暈眩 1 → 25 顆隕石 → 發呆 0.7
      titanJump: { cooldown: 12, startCharges: 0, channel: 0.2, ascend: 0.2, beforeTelegraph: 0.1, telegraph: 1, landRandom: 3, descend: 0.1, landRadius: 4, landDelay: 0.05, landCoef: 2, landStat: "ap", landKnockup: 1.25, landStun: 1, meteorCount: 25, postDaze: 0.7 },
      // 隕石：15% 瞄準（預測 0.7 秒、強度 0.25–1）、否則場上隨機；散布 1.5、每顆隔 0.05；r1.5、0.7 秒後 1×AD（無元素）
      titanMeteor: { targetedChance: 0.15, interval: 0.05, scatter: 1.5, radius: 1.5, delay: 0.7, coef: 1, stat: "ad" },
      // 咆哮（pool 1 跳躍後 50%）：封鎖 1 秒 → 7 顆環彈（整數 51° 增角、速 2.5、最遠 40、半徑 2.25），受害者每 0.2 秒 0.7×AP、擊退 0.75 → 發呆 2
      titanRoar: { count: 7, delay: 1, post: 2, front: 0.2, speed: 2.5, maxDist: 40, radius: 2.25, interval: 0.2, coef: 0.7, stat: "ap", knockback: 0.75, knockbackTime: 0.075 },
      // 噴火（生命 < 33.3%）：冷卻 24、前搖 1.3；32 道火流、每 0.15 秒；轉速 60→120 °/秒；火流速 50→5（減速 100）、最遠 15、半徑 0.4→1.8；
      //   1×AP 火 DoT（觸發係數 0.375、同目標 0.125 秒限流）；結束發呆 1
      titanBreath: { range: 12, cooldown: 24, channel: 1.3, spawns: 32, interval: 0.15, rotate: [60, 120], endDaze: 1, front: 2, speed: 50, targetSpeed: 5, accel: 100, maxDist: 15, jetRadius: [0.4, 1.8], coef: 1, stat: "ap", proc: 0.375, minHitInterval: 0.125, warnHalfArcDeg: 16 },
      // 無敵柱（生命 < 66.7%）：冷卻 45（柱子全倒後才開始算）、前搖 1、收招 2；柱數 clamp(2＋英雄數, 3, 5)，特殊技能倍率 < 0.9 再 −1
      titanShield: { cooldown: 45, lockCooldown: true, channel: 1, post: 2, pillarSpawn: 1 },
      // 突進（pool 1）：充能 2、冷卻 8、兩次隔 3；前搖 0.75 → 矩形 4×12（前移 6）2×AD 火 → 0.25 秒衝 10 → 命中：0.75 秒後橫掃、發呆 1.5；落空：發呆 1
      titanDash: { range: 10, charges: 2, cooldown: 8, minDelay: 3, channel: 0.75, post: 0.35, distance: 10, duration: 0.25, width: 4, length: 12, offset: 6, coef: 2, stat: "ad", addDist: 4, delay: 0.75, postDelay: 1 },
      // 橫掃（pool 1，機率 0）：前搖 0.75 → 圓 r6 2×AD 火 → 撞牆擊退
      titanSwipe: { range: 6, cooldown: 8, channel: 0.75, damageDelay: 0.05, post: 1, radius: 6, coef: 2, stat: "ad" },
      // 火柱爆發（pool 1，生命 < 60%）：開場在冷卻、冷卻 40（招式結束後才算）；前搖 1.75 → 圓 r7 3.5×AD 火（撞牆擊退加倍）
      //   → 0.55 秒後每 0.2 秒一根火柱（12＋round(特殊技能倍率×3)）：r2.5、2 秒後 2.3×AP 火＋大擊飛，之後 50 跳 × 0.4 秒 0.4×AP 火（觸發係數 0.25）
      titanBomb: { cooldown: 40, startCharges: 0, lockCooldown: true, channel: 1.75, damageDelay: 0.05, post: 1.5, radius: 7, coef: 3.5, stat: "ad", spawnStartDelay: 0.55, spawnCount: 12, spawnInterval: 0.2, instPost: 3, pillarRadius: 2.5, initDelay: 2, firstCoef: 2.3, tickCoef: 0.4, tickCount: 50, tickInterval: 0.4, tickProc: 0.25 },
    },
  },
};

// ---------------------------------------------------------------- 房間（theme "lavaland"：玄武岩步道、熔溝邊界，見 src/render/zone_packs/zone_lavaland.js）
// 地標：lavaTrench 熔溝（不可走，畫成發光的熔岩溝）、basaltColumn 玄武岩柱、coldKiln 冷灰舊窯（起點）、hookLantern 鐵鉤燈箱（商人）、
//       furnaceSegment 破爐環殘段（首領房）；rock＝玄武岩塊、brazier＝熔岩噴口（會發光）。scatter 不撒樹（樹冠只留在邊界）。
// 假設：規格的 LavaLand_Lava（站上去每 0.25 秒受 3% 最大生命火焰傷害、層層加重）需要共用的房間地形系統；本作把熔岩畫成不可走的熔溝。
const ROOMS = [
  {
    id: "room.lava_cold_kiln", kind: "room", behavior: "rest", nameKey: "room.lava_cold_kiln.name",
    params: {
      type: "rest", theme: "lavaland", w: 30, h: 22,
      landmarks: [
        { type: "coldKiln", x: 12.4, y: 4.6, w: 5.2, h: 2.6 },
        { type: "rock", x: 7, y: 9, r: 0.9 }, { type: "rock", x: 23.5, y: 13, r: 0.8 },
        { type: "lavaTrench", x: 2.5, y: 15, w: 7, h: 1.4 }, { type: "lavaTrench", x: 21, y: 6, w: 6.5, h: 1.4 },
        { type: "brazier", x: 9.5, y: 14.2, r: 0.5 }, { type: "brazier", x: 20.6, y: 7.5, r: 0.5 },
      ],
      scatter: { trees: 0, rocks: 3 },
      clearZones: [{ x: 10, y: 7, w: 10, h: 9 }],
      spawnZones: [],
      altar: { x: 15, y: 11 },
    },
  },
  {
    id: "room.lava_basalt_steps", kind: "room", behavior: "arena", nameKey: "room.lava_basalt_steps.name",
    params: {
      type: "combat", theme: "lavaland", w: 40, h: 28,
      landmarks: [
        { type: "basaltColumn", x: 12, y: 9.5, w: 1.8, h: 1.8 }, { type: "basaltColumn", x: 26.2, y: 9.5, w: 1.8, h: 1.8 },
        { type: "basaltColumn", x: 12, y: 18, w: 1.8, h: 1.8 }, { type: "basaltColumn", x: 26.2, y: 18, w: 1.8, h: 1.8 },
        { type: "lavaTrench", x: 2.5, y: 13, w: 6.5, h: 1.5 }, { type: "lavaTrench", x: 31, y: 13, w: 6.5, h: 1.5 },
        { type: "brazier", x: 20, y: 5, r: 0.55 },
      ],
      scatter: { trees: 0, rocks: 6 },
      clearZones: [{ x: 13, y: 9, w: 14, h: 11 }],
      spawnZones: [{ x: 8, y: 3, w: 24, h: 5 }, { x: 3, y: 16, w: 6, h: 7 }, { x: 31, y: 16, w: 6, h: 7 }],
      altar: { x: 20, y: 14.5 },
    },
  },
  {
    id: "room.lava_slag_fork", kind: "room", behavior: "arena", nameKey: "room.lava_slag_fork.name",
    params: {
      type: "combat", theme: "lavaland", w: 44, h: 28,
      landmarks: [
        { type: "lavaTrench", x: 9, y: 8, w: 1.5, h: 9 }, { type: "lavaTrench", x: 33.5, y: 11, w: 1.5, h: 9 },
        { type: "basaltColumn", x: 21.2, y: 6, w: 1.6, h: 1.6 },
        { type: "rock", x: 16, y: 18, r: 1.0 }, { type: "rock", x: 28, y: 9, r: 1.0 },
        { type: "brazier", x: 11.6, y: 8.6, r: 0.5 }, { type: "brazier", x: 32.4, y: 19.4, r: 0.5 },
      ],
      scatter: { trees: 0, rocks: 6 },
      clearZones: [{ x: 15, y: 10, w: 14, h: 8 }],
      spawnZones: [{ x: 12, y: 2.5, w: 20, h: 5 }, { x: 2.5, y: 9, w: 5, h: 10 }, { x: 37, y: 6, w: 5, h: 12 }],
      altar: { x: 22, y: 14 },
    },
  },
  {
    id: "room.lava_vent_court", kind: "room", behavior: "arena", nameKey: "room.lava_vent_court.name",
    params: {
      type: "combat", theme: "lavaland", w: 40, h: 30,
      landmarks: [
        { type: "brazier", x: 11, y: 9, r: 0.6 }, { type: "brazier", x: 29, y: 9, r: 0.6 },
        { type: "brazier", x: 11, y: 21, r: 0.6 }, { type: "brazier", x: 29, y: 21, r: 0.6 },
        { type: "basaltColumn", x: 19.2, y: 14.2, w: 1.6, h: 1.6 },
        { type: "lavaTrench", x: 2.5, y: 6, w: 5, h: 1.4 }, { type: "lavaTrench", x: 32.5, y: 23, w: 5, h: 1.4 },
      ],
      scatter: { trees: 0, rocks: 5 },
      clearZones: [{ x: 12, y: 10, w: 16, h: 10 }],
      spawnZones: [{ x: 10, y: 3, w: 20, h: 5 }, { x: 3, y: 10, w: 5, h: 10 }, { x: 32, y: 8, w: 5, h: 12 }],
      altar: { x: 20, y: 18.5 },
    },
  },
  {
    id: "room.lava_cinder_flats", kind: "room", behavior: "arena", nameKey: "room.lava_cinder_flats.name",
    params: {
      type: "combat", theme: "lavaland", w: 46, h: 28,
      landmarks: [
        { type: "lavaTrench", x: 4, y: 5, w: 9, h: 1.5 }, { type: "lavaTrench", x: 33, y: 21, w: 9, h: 1.5 },
        { type: "basaltColumn", x: 15, y: 15, w: 1.4, h: 2.4 }, { type: "basaltColumn", x: 30, y: 9, w: 1.4, h: 2.4 },
        { type: "rock", x: 23, y: 20, r: 0.9 },
        { type: "brazier", x: 14, y: 6.8, r: 0.5 }, { type: "brazier", x: 32, y: 20, r: 0.5 },
      ],
      scatter: { trees: 0, rocks: 7 },
      clearZones: [{ x: 17, y: 9, w: 12, h: 9 }],
      spawnZones: [{ x: 14, y: 2.5, w: 18, h: 5 }, { x: 3, y: 9, w: 7, h: 9 }, { x: 37, y: 8, w: 6, h: 10 }],
      altar: { x: 23, y: 14 },
    },
  },
  {
    id: "room.lava_obsidian_gate", kind: "room", behavior: "arena", nameKey: "room.lava_obsidian_gate.name",
    params: {
      type: "combat", theme: "lavaland", w: 42, h: 30,
      landmarks: [
        { type: "basaltColumn", x: 15, y: 6, w: 1.8, h: 2.2 }, { type: "basaltColumn", x: 25.2, y: 6, w: 1.8, h: 2.2 },
        { type: "lavaTrench", x: 6, y: 15, w: 1.5, h: 8 }, { type: "lavaTrench", x: 34.5, y: 15, w: 1.5, h: 8 },
        { type: "rock", x: 13, y: 21, r: 1.0 }, { type: "rock", x: 29, y: 21, r: 1.0 },
        { type: "brazier", x: 21, y: 4.5, r: 0.55 },
      ],
      scatter: { trees: 0, rocks: 5 },
      clearZones: [{ x: 12, y: 10, w: 18, h: 10 }],
      spawnZones: [{ x: 10, y: 9, w: 22, h: 4 }, { x: 2.5, y: 4, w: 9, h: 8 }, { x: 30, y: 4, w: 9, h: 8 }],
      altar: { x: 21, y: 16 },
    },
  },
  {
    // 商人房：吊在鐵鉤下的燈箱（zone_briefs）
    id: "room.lava_lantern_post", kind: "room", behavior: "merchant", nameKey: "room.lava_lantern_post.name",
    params: {
      type: "merchant", theme: "lavaland", w: 30, h: 22,
      landmarks: [
        { type: "hookLantern", x: 9, y: 7.4, w: 1, h: 1 }, { type: "hookLantern", x: 20, y: 7.4, w: 1, h: 1 },
        { type: "brazier", x: 5, y: 15, r: 0.5 }, { type: "lavaTrench", x: 22, y: 15.5, w: 5.5, h: 1.3 },
      ],
      scatter: { trees: 0, rocks: 3 },
      clearZones: [{ x: 7, y: 5, w: 16, h: 12 }],
      spawnZones: [],
      altar: { x: 15, y: 8.5 },
      shopStands: [{ x: 10.5, y: 12 }, { x: 13.5, y: 12.6 }, { x: 16.5, y: 12.6 }, { x: 19.5, y: 12 }],
    },
  },
  {
    // 首領房：低矮的破爐環（zone_briefs）。pillarSpots＝無敵柱的柱位（規格「柱位置管理器」，本作設計的 6 個位置）
    id: "room.lava_broken_forge", kind: "room", behavior: "arena", nameKey: "room.lava_broken_forge.name",
    params: {
      type: "boss", theme: "lavaland", w: 46, h: 36,
      landmarks: [
        { type: "furnaceSegment", x: 5, y: 5, w: 4.5, h: 1.6 }, { type: "furnaceSegment", x: 36.5, y: 5, w: 4.5, h: 1.6 },
        { type: "furnaceSegment", x: 3.5, y: 15, w: 1.6, h: 5 }, { type: "furnaceSegment", x: 40.9, y: 15, w: 1.6, h: 5 },
        { type: "furnaceSegment", x: 6, y: 29, w: 4.5, h: 1.6 }, { type: "furnaceSegment", x: 35.5, y: 29, w: 4.5, h: 1.6 },
        { type: "brazier", x: 16, y: 4, r: 0.55 }, { type: "brazier", x: 30, y: 4, r: 0.55 },
      ],
      scatter: { trees: 0, rocks: 2 },
      clearZones: [{ x: 7, y: 5, w: 32, h: 26 }],
      spawnZones: [{ x: 21, y: 9, w: 4, h: 4 }],
      altar: { x: 23, y: 16 },
      pillarSpots: [{ x: 13, y: 10 }, { x: 33, y: 10 }, { x: 10, y: 19 }, { x: 36, y: 19 }, { x: 15, y: 27 }, { x: 31, y: 27 }],
    },
  },
];

const ROOM_IDS = ROOMS.map((r) => r.id);

// ---------------------------------------------------------------- 區域
const ZONE = {
  // 熔脊（規格 Zone_LavaLand，zone.0001）：tier 1（礦潮穴／熔脊／霜燧峰 三選一），規格資源順序 1
  id: "zone.kilnridge", kind: "zone", behavior: "branchingMap", nameKey: "zone.kilnridge.name", sourceRef: "zone.0001",
  params: {
    tier: 1, specOrder: 1, specName: "Zone_LavaLand",
    // 首領獨特獎勵是精華「不滅焰」（Gem_U_EternalFlame＝essence.undying_flame），但 run.js 的 bossDrop 目前只會掉記憶（kind:"skill"）→ 先不放（見交接文件）
    bossDrop: { id: "essence.undying_flame", chance: 0.1, quality: 100 }, // 主線補（run.js 已支援精華掉落）；品質 100 是假設
    // 世界生成照規格 catalogs/zones.json 的 Zone_LavaLand：22 個節點、商人 2、事件 0
    world: { numOfNodes: { x: 22, y: 22 }, numOfMerchants: { x: 2, y: 2 }, numOfEvents: { x: 0, y: 0 }, specialNodes: 0 },
    roomPools: specRoomPools("zone.kilnridge"), // 原版房間（規格佈局，2026-11-30）；舊的手做房間留在 legacyRoomPools（舊存檔、圖鑑敵人預覽）
    legacyRoomPools: {
      start: ["room.lava_cold_kiln"],
      combat: ["room.lava_basalt_steps", "room.lava_slag_fork", "room.lava_vent_court", "room.lava_cinder_flats", "room.lava_obsidian_gate"],
      merchant: ["room.lava_lantern_post"],
      boss: ["room.lava_broken_forge"],
    },
    // 刷怪規則（規格 spawn_LavaLand_Default，portable/room_encounter_index.json）。Mon_Forest_Scarab（enemy.0019）＝鈕甲 enemy.buttonback
    encounters: {
      combat: {
        waves: [2, 3], budget: [2.5, 3.5], nextWaveAtPopulation: [1, 3], nextWaveTimeout: [6, 10],
        initialDelay: [0, 0.5], spawnInterval: [0.1, 0.5],
        pool: [
          { enemy: "enemy.buttonback", chance: 0.5, count: [2, 5], minCleared: 0 },
          { enemy: "enemy.riftspider", chance: 0.75, count: [1, 2], minCleared: 0 },
          { enemy: "enemy.scorchtracker", chance: 0.75, count: [1, 2], minCleared: 2 },
          { enemy: "enemy.cinderwalker", chance: 0.75, count: [1, 2], minCleared: 3 },
          { enemy: "enemy.forgefist", chance: 0.25, count: [1, 1], minCleared: 4 },
        ],
        // 規格：房間刷怪池裡實作 ISpawnableAsMiniBoss 的都能當小頭目（熔脊四種都是；燎痕追跡者小頭目會自爆，照規格也在名單裡）
        miniBossCandidates: ["enemy.riftspider", "enemy.scorchtracker", "enemy.cinderwalker", "enemy.forgefist"], // 2026-12-01 對照規格：SuperheatedWolf 也實作 ISpawnableAsMiniBoss、也在 mpool_LavaLand_Default（以前漏了）
      },
      boss: { boss: "enemy.cinder_titan", initialDelay: 1 }, // 規格 spawn_LavaLand_Boss：只有赤燼泰坦
    },
  },
  refs: { rooms: ROOM_IDS, enemies: ["enemy.buttonback", "enemy.riftspider", "enemy.scorchtracker", "enemy.cinderwalker", "enemy.forgefist", "enemy.lava_pillar", "enemy.cinder_titan"] },
};

// ---------------------------------------------------------------- 文字（zh-TW）
const LOCALE = {
  "zone.kilnridge.name": "熔脊",
  "enemy.cinderwalker.name": "裂焰行者", "enemy.cinderwalker.desc": "火舌般的半透明行者，劃出直線火痕、在落點爆燃，低血時移形到你身後自爆。",
  "enemy.riftspider.name": "赤縫伏蛛", "enemy.riftspider.desc": "黑鐵甲殼的熔巢蛛，遠了吐熔彈、近了前衝撲咬，還會跳到你背後。",
  "enemy.forgefist.name": "赤爐重拳", "enemy.forgefist.desc": "不可阻擋的熔岩巨獸，扇形重拳與環爆，拋出的落彈會留下火池。",
  "enemy.scorchtracker.name": "燎痕追跡者", "enemy.scorchtracker.desc": "灼熱的狼。受傷後可能引爆自己，附近的同伴會跟著連鎖爆炸。",
  "enemy.lava_pillar.name": "熔脈立柱", "enemy.lava_pillar.desc": "赤燼泰坦召喚的立柱，持續把熔流送進首領的護盾。全部擊碎才能傷到首領。",
  "enemy.cinder_titan.name": "赤燼泰坦", "enemy.cinder_titan.title": "熔脊的炎冠巨王",
  "enemy.cinder_titan.desc": "火山脊般的巨人。重拳會把你轟向牆壁；血量降低後召喚熔脈立柱護身，最後噴出追蹤你的烈焰。",
  "room.lava_cold_kiln.name": "冷窯", "room.lava_basalt_steps.name": "玄武階", "room.lava_slag_fork.name": "熔渣岔口", "room.lava_vent_court.name": "噴口庭",
  "room.lava_cinder_flats.name": "燼原", "room.lava_obsidian_gate.name": "黑曜門", "room.lava_lantern_post.name": "鉤燈驛", "room.lava_broken_forge.name": "破爐環",
  "fx.lava.shield": "熔脈立柱", "fx.lava.shieldSub": "擊碎立柱才能傷到赤燼泰坦",
  // 招式名稱（圖鑑）
  "move.cinderLine": "裂焰火痕", "move.cinderBlast": "地點爆燃", "move.cinderResidue": "殘焰", "move.cinderBackstep": "後撤", "move.cinderShift": "移形自爆",
  "move.spiderBite": "前衝撲咬", "move.spiderShot": "熔彈", "move.spiderJump": "躍擊",
  "move.forgeVolley": "落彈重拳", "move.forgeRing": "環爆",
  "move.wolfBite": "撕咬", "move.wolfBlast": "燎痕自爆",
  "move.pillarBolt": "熔流",
  "move.titanPunch": "炎拳", "move.titanAltPunch": "強化炎拳", "move.titanWallStun": "撞牆", "move.titanStomp": "踐踏噴發", "move.titanJump": "天降",
  "move.titanMeteor": "隕火", "move.titanRoar": "咆哮環焰", "move.titanBreath": "噴火", "move.titanShield": "熔脈護盾", "move.titanDash": "突進", "move.titanSwipe": "橫掃", "move.titanBomb": "火柱爆發",
};

// ---------------------------------------------------------------- 行為驗證（照 behaviors.js 的 inkSword 寫法）
const BEHAVIORS = {
  lavaElemental: { kinds: ["enemy"], validate: enemyCheck },
  lavaSpider: { kinds: ["enemy"], validate: enemyCheck },
  lavaMagmadon: { kinds: ["enemy"], validate: enemyCheck },
  lavaWolf: { kinds: ["enemy"], validate: enemyCheck },
  lavaPillar: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "ad", "ap"]), ...(p.moves?.pillarBolt ? [] : ["moves.pillarBolt 必填"])] },
  lavaInfernus: { kinds: ["enemy"], validate: (p) => [...enemyCheck(p), ...["titanPunch", "titanAltPunch", "titanWallStun", "titanStomp", "titanJump", "titanMeteor", "titanRoar", "titanBreath", "titanShield", "titanDash", "titanSwipe", "titanBomb"].filter((k) => !p.moves?.[k]).map((k) => `moves.${k} 必填`)] },
};

// ---------------------------------------------------------------- 素材綁定（繪製器在 src/render/zone_packs/zone_lavaland*.js）
const ASSETS = [
  ["enemy.cinderwalker", "lavaCinderwalker"], ["enemy.riftspider", "lavaRiftspider"], ["enemy.forgefist", "lavaForgefist"],
  ["enemy.scorchtracker", "lavaScorchtracker"], ["enemy.lava_pillar", "lavaPillar"], ["enemy.cinder_titan", "lavaCinderTitan"],
].map(([contentId, painter]) => ({ contentId, event: "sprite", asset: { type: "sprite", painter } }));

export default {
  definitions: [...ENEMIES, BOSS, ...ROOMS, ZONE],
  locale: LOCALE,
  behaviors: BEHAVIORS,
  assets: ASSETS,
};
