// 區域包：風桅群島（Zone_Sky，zone.0003，tier 2，與靛痕庭二選一）的資料——敵人、首領、房間、區域定義、文字、行為驗證、素材綁定。
// 模擬（敵人 AI）在 src/sim/batches/zone_sky*.js，畫面（繪製器、地面主題）在 src/render/zone_packs/zone_sky*.js。規則見 docs/ZONE_PACK_GUIDE.md，
// 規格整理與假設見 docs/zones/sky.md。數值來源：規格包 portable/SKY_*.md、BOSS_NYX.md、NYX_*.md、sky_enemy_parameters.json、nyx_parameters.json、
// spec/enemies/Mon_Sky_*.md（基礎屬性、碰撞半徑、人口）、portable/room_encounter_index.json（spawn_Sky_Default／spawn_Sky_Boss）、catalogs/zones.json。
// 欄位寫法同 src/content/enemies_ink.js：channel 施放（受攻速）、delay 判定延遲、post 收招、cooldown 冷卻、range AI 射程、coef 係數、stat ad／ap、element 元素。
// 命中範圍一律用規格的碰撞器（collider），不是 castMethod 的施放指示範圍；規格多邊形以圓／矩形／扇形（或其聯集）近似，註明「近似」。
import { specRoomPools } from "./spec_rooms.js";

const DEG = 1; // 角度欄位一律寫「度」（AI 換算弧度）

// ---------------------------------------------------------------- 規格曲線（Unity AnimationCurve：[時間, 值, 入切線, 出切線]，Hermite 插值）
/** 巨軀光束前端距離（distanceCurve，0→1 的生命比例 → 距離）。 */
const BEAM_CURVE = [[0, 1, 0.287, 0.287], [1, 15, 27.3, 27.3]];
/** 逐風幼影爆點步長（stepDistByDistance：已知目標點到目前爆點的距離 → 這一步走多遠）。 */
const STEP_CURVE = [[0, 0.15, 0.85, 0.85], [1, 1, 0.114, 0.114], [10, 2, 0.111, 0.111]];
/** 吞星渦三條曲線（規格 Ai_Mon_Sky_BossNyx_Blackhole）。 */
const HOLE_TICK_CURVE = [[-0.00417, 0.1, 1.43, 1.43], [1, 1, 1.08, 1.08]];
const HOLE_PULL_BY_DIST = [[0, 5.5, -1.5, -1.5], [0.286, 4.55, 0.878, 0.878], [0.511, 5.58, -1.28, -1.28], [0.988, 12, 2.34, 2.34]];
const HOLE_PULL_OVER_LIFE = [[0, 3, 2.64, 2.64], [0.2, 0.05, 1.49, 1.49], [1, 1.8, 2.19, 2.19]];

const ENEMIES = [
  {
    // 折光奔影（Mon_Sky_Baam）：瞬移預測下砸＋完成後機率跑位
    id: "enemy.prismrunner", kind: "enemy", behavior: "skyRunner", nameKey: "enemy.prismrunner.name", sourceRef: "enemy.0043",
    params: {
      hp: 250, ad: 37, ap: 37, speed: 7, radius: 0.7, mass: 0.9, cost: 1, spawnTime: 1.0, miniBossCandidate: true,
      moves: {
        // 普攻：施放 0.5 → 0.05 秒後矩形（寬 2.5、長 2，自身前方 0–2；碰撞器 size 2.5×2、offset 1）1×AD，擊退 1.25／0.25 秒
        attack: { range: 2, channel: 0.5, delay: 0.05, cooldown: 1.5, post: 0.2, width: 2.5, length: 2, offset: 1, coef: 1, stat: "ad", knockback: 1.25, kbTime: 0.25 },
        // 瞬移下砸：射程 14、就緒時 ≤0.7 機率；預測 1.25 秒（內層頻道 1＋現身 0.25）後的位置；頻道 1 秒 → 0.25 秒位移 → 圓 r2.5 1.2×AP 光、擊退 1.5／0.55；之後暈眩 1 秒
        teleport: { range: 14, chance: 0.7, cooldown: 6, charges: 1, channel: 1, appear: 0.25, finish: 1, radius: 2.5, coef: 1.2, stat: "ap", element: "light", knockback: 1.5, kbTime: 0.55, runChance: 0.5 },
        // 跑位：持續 Range(2,4.5) 秒；每 1 秒重選一次方向（遠離目標 ±45°、距離 5）；目標距離 >12 就放棄
        run: { duration: [2, 4.5], redirect: 1, distance: 5, spreadDeg: 45 * DEG, maxDistance: 12 },
      },
      // 小頭目：跑位時長 0、瞬移冷卻 18 且 3 充能
      miniBoss: { runDuration: [0, 0], teleportCooldown: 18, teleportCharges: 3, effectsWhileHidden: true }, // effectsWhileHidden：規格的瞬移沒有關掉模型（不像閃步、鑽地），小頭目的隨機特技不因此暫停（src/sim/miniboss_effects.js）
    },
  },
  {
    // 逐光巨軀（Mon_Sky_BigBaam_Regular）：光束普攻＋近戰突刺＋退避
    id: "enemy.lumenhulk", kind: "enemy", behavior: "skyHulk", nameKey: "enemy.lumenhulk.name", sourceRef: "enemy.0044",
    params: {
      hp: 500, ad: 50, ap: 50, speed: 5, radius: 0.9, mass: 2.5, cost: 1.5, spawnTime: 1.0, miniBossCandidate: true,
      moves: {
        beam: { range: 14, cooldown: 4, channel: 0.55, duration: 0.8, curve: BEAM_CURVE, startOffset: 1.3, radius: 0.35, hitLength: 3, coef: 1, stat: "ap", element: "light", endDaze: 0.75, warnLength: 14, warnWidth: 1 },
        // 近戰：施放 0.5 → 0.05 秒後前方細長多邊形（z 0.37–5.07、最寬 1.34；近似矩形 1.3×4.7）1×AP 光，擊退 3／0.35
        melee: { range: 4, channel: 0.5, delay: 0.05, cooldown: 1, post: 0.75, offset: 0.37, length: 4.7, width: 1.3, coef: 1, stat: "ap", element: "light", knockback: 3, kbTime: 0.35 },
        // 退避：距上次 >6 秒、每秒機率約 0.35、距離 <5.5；選點距離 Range(4,7)、遠離目標 ±50° 均分 6 個候選
        flee: { cooldown: 6, chance: 0.35, trigger: 5.5, distance: [4, 7], spreadDeg: 50 * DEG, candidates: 6, disable: 1.5, look: 0.5 /* fleeLookDuration 規格未提取，假設 0.5 */ },
      },
      // 小頭目：光束三發（+15°、0、−15°），每發傷害 ×0.6
      miniBoss: { beamCount: 3, beamSpreadDeg: 15, beamDamageScale: 0.6 },
    },
  },
  {
    // 藤縛雲軀（Mon_Sky_BigBaam_Rooter）：主技能（緩速區 → 光爆定身）優先於一切，之後同巨軀
    id: "enemy.vinehulk", kind: "enemy", behavior: "skyHulk", nameKey: "enemy.vinehulk.name", sourceRef: "enemy.0045",
    params: {
      hp: 400, ad: 50, ap: 50, speed: 5, radius: 0.9, mass: 2.5, cost: 1.5, spawnTime: 1.0, miniBossCandidate: true,
      moves: {
        beam: { range: 14, cooldown: 4, channel: 0.55, duration: 0.8, curve: BEAM_CURVE, startOffset: 1.3, radius: 0.35, hitLength: 3, coef: 1, stat: "ap", element: "light", endDaze: 0.75, warnLength: 14, warnWidth: 1 },
        melee: { range: 4, channel: 0.5, delay: 0.05, cooldown: 1, post: 0.75, offset: 0.37, length: 4.7, width: 1.3, coef: 1, stat: "ap", element: "light", knockback: 3, kbTime: 0.35 },
        flee: { cooldown: 6, chance: 0.35, trigger: 5.5, distance: [4, 7], spreadDeg: 50 * DEG, candidates: 6, disable: 2.5, look: 0.5 },
        // 根縛：射程 12（施放點 clamp）、施放 0.1；圓 r3.8（碰撞器，castMethod 指示 r3）。0.4 秒起每 0.2 秒緩速 50%／0.3 秒；
        // 1.8 秒光爆 0.7×AP 光 → 定身 1.5 秒；命中就重置光束冷卻並接普攻
        root: { range: 12, channel: 0.1, cooldown: 4, radius: 3.8, slowDelay: 0.4, slowInterval: 0.2, slow: 0.5, slowTime: 0.3, explode: 1.8, coef: 0.7, stat: "ap", element: "light", root: 1.5 },
      },
      // 小頭目：光束三發（沒有 0.6 傷害倍率）、根縛冷卻 ×0.5
      miniBoss: { beamCount: 3, beamSpreadDeg: 15, rootCooldownScale: 0.5 },
    },
  },
  {
    // 逐風幼影（Mon_Sky_LittleBaam）：出生後召喚 2 隻同型（人口 0）、12 連爆點、射程外就跳到目標另一側
    id: "enemy.gustling", kind: "enemy", behavior: "skyGustling", monsterType: "lesser", nameKey: "enemy.gustling.name", sourceRef: "enemy.0047",
    params: {
      hp: 60, ad: 15, ap: 15, speed: 2, radius: 0.45, mass: 0.4, cost: 0.35, spawnTime: 0.75,
      moves: {
        // 召喚：0.3 秒後開始，共 2 隻、每隻間隔 0.3；候選＝列表點＋單位圓×1.5，與既有點 <1 就重試，第 6 次放行
        summon: { delay: 0.3, count: 2, gap: 0.3, scatter: 1.5, minDist: 1, tries: 5 },
        // 連爆：射程 10、冷卻 3.7、施放 0.4、收招 2；12 個爆點、每 0.2 秒一個；每步偏 ±45°、最多轉 75°、步長查曲線；爆點圓 r0.35 0.3×AP 光
        attack: { range: 10, channel: 0.4, cooldown: 3.7, post: 2, count: 12, interval: 0.2, deviationDeg: 45 * DEG, maxTurnDeg: 75 * DEG, stepCurve: STEP_CURVE, radius: 0.35, coef: 0.3, stat: "ap", element: "light" },
        // 重新定位：射程 17（clamp）、施放 0.25、冷卻 4；落點＝施放點往外 Range(5,9)＋隨機 2.5；隱身 Range(0.1,0.3) 秒，0.4 秒後落地；自身暈眩 1.5
        reposition: { range: 17, channel: 0.25, cooldown: 4, daze: 1.5, distance: [5, 9], jitter: 2.5, hide: [0.1, 0.3], land: 0.4 },
      },
    },
  },
  {
    // 墜星核心（Mon_Sky_StarSeed）：近身爆發；自毀（10 道放射星片）只有生成時啟用 canSelfDestruct 才會用（暮星織者的布種星核）
    id: "enemy.starseed", kind: "enemy", behavior: "skyStarSeed", nameKey: "enemy.starseed.name", sourceRef: "enemy.0048",
    params: {
      hp: 185, ad: 40, ap: 40, speed: 8, radius: 0.65, mass: 0.7, cost: 1, spawnTime: 0.5, miniBossCandidate: true,
      canSelfDestruct: false, // 規格 canonical 普通配置＝false
      moves: {
        // 近身爆發：AI 半徑 2.25、施放 0.85 → 0.05 秒後圓 r3（碰撞器）1×AD 光，擊退 1／0.15
        attack: { range: 2.25, channel: 0.85, delay: 0.05, cooldown: 4, post: 1, radius: 3, coef: 1, stat: "ad", element: "light", knockback: 1, kbTime: 0.15 },
        // 自毀：建立後 >6 秒、冷卻 10、施放 1.4（期間不可阻擋）→ 10 道放射星片（起角整數 0–359、每 36°）：長 30、前置 0.5、r0.35、速 10→35（加速 20）、穿地形、1.6×AP 光
        selfDestruct: { after: 6, cooldown: 10, channel: 1.4, count: 10, length: 30, front: 0.5, radius: 0.35, speed: 10, maxSpeed: 35, accel: 20, coef: 1.6, stat: "ap", element: "light" },
      },
      // 小頭目：移速 +100%、普攻施放 ×1.55、超級爆發（範圍 ×1.5）
      miniBoss: { moveSpeedBonus: 1, attackChannelScale: 1.55, megaScale: 1.5 },
    },
  },
  // ---------------------------------------------------------------- 首領
  {
    // 暮星織者（Mon_Sky_BossNyx）：兩個階段欄位（受傷時 beforeChange、轉相爆發後 currentPhase）、兩個招式池（pool 1＝困難／夢魘）
    id: "enemy.duskweaver", kind: "enemy", behavior: "skyNyx", nameKey: "enemy.duskweaver.name", titleKey: "enemy.duskweaver.title", sourceRef: "enemy.0046", boss: true,
    params: {
      hp: 10400, ad: 46, ap: 46, speed: 3.5, radius: 1.2 /* 規格外半徑 1.22、內 0.85 */, mass: 99, cost: 1, unstoppable: true /* 永久不可阻擋 */, thinkInterval: 0.25, hover: true,
      // 首領登場（本作運鏡）：推近 → 停在星紗 → 拉回英雄。資料裡拿不到實體 id，用首領出生點座標（encounter.js：房間寬/2、高×0.35＝斷桅環 (23, 12.6)）
      intro: { seconds: 3.6, shots: [{ t: 0, focus: { x: 23, y: 12.6 }, zoom: 1.3, ease: 0.9 }, { t: 1.7, focus: { x: 23, y: 11.8 }, zoom: 1.6, ease: 0.35 }, { t: 3.0, focus: "hero", zoom: 1, ease: 0.45 }] },
      phases: { first: 2 / 3, second: 1 / 3, starfallChance: [0.5, 0.7, 1] },
      pools: {
        // 規格 abilityPools[0]／[1] 的順序與 chance；pool 1 另把普攻換成巡行星束
        normal: [["blackhole", 1], ["createSeeds", 1], ["starfall", 1], ["teleport", 1], ["stellarDash", 1], ["swipe", 1]],
        hard: [["blackhole", 1], ["starBuff", 1], ["starfall", 1], ["altTeleport", 0.5], ["lineAtk", 0.35], ["pullAtk", 0.65]],
        basic: { normal: "pillar", hard: "laser" },
      },
      moves: {
        // 星柱點名（普攻）：射程 8、冷卻 3、收招 1.25；英雄外另加 9 格內的其他英雄；預測 0.6 秒；預警 0.6 → 10 輪每 0.2 秒圓 r1.75：首次 1.3×AP、之後 0.4×AP
        pillar: { range: 8, cooldown: 3, post: 1.25, maxRange: 9, delay: 0.6, ticks: 10, tick: 0.2, radius: 1.75, firstCoef: 1.3, tickCoef: 0.4, stat: "ap" },
        // 越身移星：冷卻 10、施放 0.75、收招 0.15；瞬移到英雄另一側 4 格；雙閃機率 0.35×特殊技能倍率（階段 ≥1）；70% 重置弧紗橫掃；距離 ≥15 強制瞬移
        teleport: { cooldown: 10, charges: 1, channel: 0.75, post: 0.15, away: 4, travel: 0.05, delay: 0.5, doubleChance: 0.35, swipeResetChance: 0.7, forceDistance: 15 },
        // 弧紗橫掃：施放 0.7 → 0.1 秒後判定 1.6×AP、擊退 3／0.35。普通 11 頂點多邊形（近似：圓 r4.9＋前方 3×16.5 長條）；強化 16 頂點（再加左右後三條，成十字）
        swipe: { range: 7, cooldown: 6, charges: 3, minDelay: 1, channel: 0.7, delay: 0.1, post: 1, coef: 1.6, stat: "ap", knockback: 3, kbTime: 0.35, coreRadius: 4.9, laneLength: 16.5, laneWidth: 3 },
        // 星衝掃徑：射程 15、冷卻 10、施放 0.6；距離 >12 直接衝，否則延伸到 12（校正後 >10 才衝）；速度 25、r1 沿路每目標一次 0.9×AP＋緩速 50%／1.5 秒（遞減）；結束重置弧紗橫掃
        stellarDash: { range: 15, cooldown: 10, charges: 1, channel: 0.6, speed: 25, minDistance: 12, radius: 1, coef: 0.9, stat: "ap", slow: 0.5, slowTime: 1.5 },
        // 散落星雨：冷卻 15、收招 1.5；3 波 × 15 顆、每顆間隔 0.066；每顆 1 秒後圓 r2.35 0.8×AP 光
        starfall: { cooldown: 15, charges: 1, post: 1.5, waves: 3, count: 15, interval: 0.066, delay: 1, radius: 2.35, coef: 0.8, stat: "ap", element: "light", heroSpread: 4.5, nodeSpread: 1.5, predictDelay: 0.05 },
        // 布種星核：冷卻 20、收招 1.5；3 顆（角度步長固定 360/3）、距離 6、間隔 0.3；生成的墜星核心 canSelfDestruct=true
        createSeeds: { cooldown: 20, charges: 1, post: 1.5, count: 3, distance: 6, interval: 0.3 },
        // 吞星渦（階段 2）：冷卻 50；1 秒移到房間中心 → 7 秒黑洞（吸引、每 0.1 秒 3.5 格內最大生命 7.5%×曲線；3 次 30 顆星雨）→ 爆炸 4 格最大生命 55% → 2 秒
        blackhole: { cooldown: 50, charges: 1, displace: 1, duration: 7, after: 2, tick: 0.1, tickRadius: 3.5, tickRatio: 0.075, tickCurve: HOLE_TICK_CURVE, pullByDist: HOLE_PULL_BY_DIST, pullOverLife: HOLE_PULL_OVER_LIFE, distanceBounds: [4, 14], explodeRadius: 4, explodeRatio: 0.55, starfalls: 3, starfallCount: 30 },
        // 轉相（受傷建立的狀態）：清場、無敵；失衡 2.35 → 移到中心 1.4（與準備 1.75 並行）→ 圓 r8 3×AP、擊退 3／0.5 → 階段 +1、護盾 20%／6 秒；暈眩共 5.85 秒
        phaseChange: { stagger: 2.35, prepare: 1.75, after: 1.75, displace: 1.4, radius: 8, coef: 3, stat: "ap", knockback: 3, kbTime: 0.5, shieldRatio: 0.2, shieldTime: 6 },
        // ---- pool 1（困難／夢魘）----
        // 巡行星束（普攻）：射程 15、冷卻 2.8、施放 0.5；6（階段 2：12）顆、間隔 0.05/攻速、末延遲 1/攻速；期間 3 次移到 5–10 格外（移速 ×0.65）；
        // 落點：35% 目標旁 1.5、否則 25% 預測 0.75 秒、否則固定基準點（自身前方射程處）半徑 4 內；每顆預警 0.75 → 圓 r1.5 1×AP、擊退 0.75／0.15
        laser: { range: 15, cooldown: 2.8, channel: 0.5, count: 6, interval: 0.05, post: 1, maxRadius: 4, move: [5, 10], speedMult: 0.65, nearChance: 0.35, predictChance: 0.25, spread: 1.5, delay: 0.75, radius: 1.5, coef: 1, stat: "ap", knockback: 0.75, kbTime: 0.15 },
        // 星躍放射：射程 25、2 充能、冷卻 15、最短間隔 3.5、施放 0.01、收招 1；預測位移 0.45 秒（最長 15）→ 6（階段 2：12）條放射線（每條轉 105°）＋自身圓 r4
        //   線：前方細長多邊形（近似矩形 1.4×18）0.55 秒後 2×AP 光、擊退 3.5；圓：1.5×AP 光、擊退 2.5；建立 1 秒後暈眩自己 1 秒
        lineAtk: { range: 25, cooldown: 15, charges: 2, minDelay: 3.5, channel: 0.01, post: 1, count: 6, dash: 0.45, maxDistance: 15, jitter: 4, forward: 2, angleDeg: 105, delay: 0.55, length: 18, width: 1.4, coef: 2, stat: "ap", element: "light", knockback: 3.5, ringRadius: 4, ringCoef: 1.5, ringKnockback: 2.5, daze: 1 },
        // 交織引星：射程 10、冷卻 15、施放 0.01、收招 1.5；預測 0.75 秒定方向；兩片相向的扇形（12 頂點多邊形，近似扇形 r15 半角 35°，頂點離中心 ±1.5）
        //   0.75 秒後 1×AP、拉到身前 2 格（時長 max(0.75−距離/100, 0.1)，同時暈眩）→ 餘波：0.75＋0.25 秒後圓 r8 2.3×AP 光、擊飛 2；沒拉到就收招 0.75
        pullAtk: { range: 10, cooldown: 15, channel: 0.01, post: 1.5, delay: 0.75, wedgeRadius: 15, wedgeHalfDeg: 35, wedgeOffset: 1.5, coef: 1, stat: "ap", away: 2, pullSpeed: 100, total: 0.75, afterTelegraph: 0.75, afterDelay: 0.25, afterPost: 0.75, afterRadius: 8, afterCoef: 2.3, element: "light", knockup: 2, failPost: 0.75 },
        // 連躍星扇：冷卻 22、施放 0.45；連躍 1–maxTeleportCount 次（階段 0/1/2：1/2/3）到英雄另一側 3 格、每次 0.15 秒＋間隔 0.25；
        //   之後 35% 扇形 4 條星躍線（−30、−15、0、+15°）、否則 35% 交織引星、否則直接餘波；收招 1.25
        altTeleport: { cooldown: 22, charges: 1, channel: 0.45, away: 3, travel: 0.15, gap: 0.25, lineChance: 0.35, pullChance: 0.35, lineCount: 4, lineAngleDeg: 60, post: 1.25 },
        // 披星巡獵（階段 ≥1）：冷卻 35、施放 1.5、收招 0.15；護盾 20%、移速 −30%、不可阻擋，走向英雄約 7.65 秒；3 波 × 4 條星躍線（每條 0.35、每波 1 秒）；
        //   星束雨每 0.05–0.135 秒一顆（30%×英雄數 落在英雄 6 格內，否則自身 25 格內）
        starBuff: { cooldown: 35, charges: 1, channel: 1.5, post: 0.15, startDelay: 1, seqPost: 1.5, shieldRatio: 0.2, speed: -0.3, waves: 3, perWave: 4, waveGap: 1, lineGap: 0.35, lineOffset: 10, rainInterval: [0.05, 0.135], rainChance: 0.3, rainSpread: 6, rainRange: 25 },
      },
    },
  },
];

// ---------------------------------------------------------------- 房間（主題 "sky"：灰白石板浮台、雲隙、斷桅）
// 自創地標（矩形障礙，畫法在 src/render/zone_packs/zone_sky_props.js）：skyGap 雲隙（浮台間的裂口）、skyRuin 碎石台、skyCrate 貨箱、skyFlag 短風旗、skyAwning 帆布棚。
// 圓形地標：tree＝斷桅（樹冠換成破帆），rock＝浮石，brazier＝風燈。
const ROOMS = [
  {
    id: "room.sky_landing", kind: "room", behavior: "rest", nameKey: "room.sky_landing.name",
    params: {
      type: "rest", theme: "sky", w: 30, h: 22,
      landmarks: [
        { type: "skyFlag", x: 9, y: 7, w: 0.8, h: 0.8 }, { type: "skyFlag", x: 20.2, y: 7, w: 0.8, h: 0.8 },
        { type: "brazier", x: 15, y: 9.5, r: 0.5 },
        { type: "skyGap", x: 2, y: 13, w: 4, h: 3 }, { type: "skyGap", x: 24, y: 4, w: 4, h: 3 },
      ],
      scatter: { trees: 1, rocks: 3 },
      clearZones: [{ x: 9, y: 6, w: 12, h: 10 }],
      spawnZones: [],
      altar: { x: 15, y: 11 },
    },
  },
  {
    id: "room.sky_dock", kind: "room", behavior: "arena", nameKey: "room.sky_dock.name",
    params: {
      type: "combat", theme: "sky", w: 44, h: 30,
      landmarks: [
        { type: "skyGap", x: 6, y: 9, w: 5, h: 4 }, { type: "skyGap", x: 33, y: 17, w: 5, h: 4 },
        { type: "skyCrate", x: 15, y: 19, w: 2, h: 1.6 }, { type: "skyCrate", x: 28, y: 8, w: 2, h: 1.6 },
        { type: "tree", x: 22, y: 6, r: 0.8 },
        { type: "brazier", x: 12, y: 15, r: 0.5 }, { type: "brazier", x: 32, y: 14, r: 0.5 },
      ],
      scatter: { trees: 2, rocks: 5 },
      clearZones: [{ x: 15, y: 10, w: 14, h: 9 }],
      spawnZones: [{ x: 8, y: 2.5, w: 28, h: 5 }, { x: 3, y: 15, w: 5, h: 8 }, { x: 37, y: 6, w: 5, h: 8 }],
      altar: { x: 22, y: 15 },
    },
  },
  {
    id: "room.sky_ridge", kind: "room", behavior: "arena", nameKey: "room.sky_ridge.name",
    params: {
      type: "combat", theme: "sky", w: 40, h: 32,
      landmarks: [
        { type: "skyGap", x: 3, y: 20, w: 6, h: 4 }, { type: "skyGap", x: 31, y: 7, w: 6, h: 4 },
        { type: "skyRuin", x: 12, y: 9, w: 2.2, h: 1.6 }, { type: "skyRuin", x: 26, y: 21, w: 2.2, h: 1.6 },
        { type: "tree", x: 9, y: 13, r: 0.8 }, { type: "tree", x: 31, y: 18, r: 0.8 },
      ],
      scatter: { trees: 1, rocks: 4 },
      clearZones: [{ x: 13, y: 11, w: 14, h: 10 }],
      spawnZones: [{ x: 10, y: 2.5, w: 20, h: 5 }, { x: 3, y: 9, w: 5, h: 8 }, { x: 32, y: 14, w: 5, h: 8 }],
      altar: { x: 20, y: 16 },
    },
  },
  {
    id: "room.sky_spires", kind: "room", behavior: "arena", nameKey: "room.sky_spires.name",
    params: {
      type: "combat", theme: "sky", w: 46, h: 28,
      landmarks: [
        { type: "skyRuin", x: 11, y: 7, w: 1.6, h: 2.4 }, { type: "skyRuin", x: 18, y: 18, w: 1.6, h: 2.4 },
        { type: "skyRuin", x: 27, y: 8, w: 1.6, h: 2.4 }, { type: "skyRuin", x: 34, y: 18, w: 1.6, h: 2.4 },
        { type: "skyGap", x: 20, y: 3, w: 6, h: 2.5 },
        { type: "tree", x: 6, y: 20, r: 0.8 }, { type: "tree", x: 40, y: 8, r: 0.8 },
      ],
      scatter: { trees: 1, rocks: 4 },
      clearZones: [{ x: 15, y: 10, w: 16, h: 8 }],
      spawnZones: [{ x: 4, y: 3, w: 12, h: 5 }, { x: 30, y: 3, w: 12, h: 5 }, { x: 3, y: 10, w: 5, h: 7 }, { x: 38, y: 11, w: 5, h: 7 }],
      altar: { x: 23, y: 15 },
    },
  },
  {
    id: "room.sky_rift", kind: "room", behavior: "arena", nameKey: "room.sky_rift.name",
    params: {
      type: "combat", theme: "sky", w: 42, h: 32,
      landmarks: [
        { type: "skyGap", x: 18, y: 6, w: 6, h: 3 }, { type: "skyGap", x: 6, y: 18, w: 4, h: 5 }, { type: "skyGap", x: 32, y: 18, w: 4, h: 5 },
        { type: "skyCrate", x: 13, y: 10, w: 1.8, h: 1.5 }, { type: "skyCrate", x: 28, y: 24, w: 1.8, h: 1.5 },
        { type: "brazier", x: 21, y: 13, r: 0.5 },
        { type: "tree", x: 10, y: 26, r: 0.8 },
      ],
      scatter: { trees: 1, rocks: 5 },
      clearZones: [{ x: 13, y: 12, w: 16, h: 10 }],
      spawnZones: [{ x: 4, y: 3, w: 12, h: 5 }, { x: 26, y: 3, w: 12, h: 5 }, { x: 36, y: 10, w: 4, h: 7 }, { x: 2, y: 9, w: 4, h: 7 }],
      altar: { x: 21, y: 17 },
    },
  },
  {
    id: "room.sky_canvas", kind: "room", behavior: "merchant", nameKey: "room.sky_canvas.name",
    params: {
      type: "merchant", theme: "sky", w: 30, h: 22,
      landmarks: [{ type: "skyAwning", x: 11, y: 5.6, w: 8, h: 1.2 }, { type: "brazier", x: 9.5, y: 9, r: 0.5 }, { type: "brazier", x: 20.5, y: 9, r: 0.5 }, { type: "skyGap", x: 2, y: 4, w: 4, h: 3 }],
      scatter: { trees: 1, rocks: 3 },
      clearZones: [{ x: 7, y: 5, w: 16, h: 12 }],
      spawnZones: [],
      altar: { x: 15, y: 9 },
      shopStands: [{ x: 10.5, y: 12 }, { x: 13.5, y: 12.6 }, { x: 16.5, y: 12.6 }, { x: 19.5, y: 12 }],
    },
  },
  {
    // 首領房：環繞斷桅（zone_briefs），中央留空給吞星渦與轉相（Sky_BossRoomCenter＝房間中心）
    id: "room.sky_mastring", kind: "room", behavior: "arena", nameKey: "room.sky_mastring.name",
    params: {
      type: "boss", theme: "sky", w: 46, h: 36,
      landmarks: [
        { type: "tree", x: 7, y: 7, r: 0.9 }, { type: "tree", x: 39, y: 7, r: 0.9 }, { type: "tree", x: 4.5, y: 18, r: 0.9 }, { type: "tree", x: 41.5, y: 18, r: 0.9 },
        { type: "tree", x: 7, y: 29, r: 0.9 }, { type: "tree", x: 39, y: 29, r: 0.9 },
      ],
      scatter: { trees: 0, rocks: 2 },
      clearZones: [{ x: 9, y: 5, w: 28, h: 26 }],
      spawnZones: [{ x: 21, y: 9, w: 4, h: 4 }],
      altar: { x: 23, y: 16 },
    },
  },
];

const ZONE = {
  // 風桅群島（規格 Zone_Sky，zone.0003）：tier 2，與靛痕庭二選一（specOrder 1）
  id: "zone.windmast", kind: "zone", behavior: "branchingMap", nameKey: "zone.windmast.name", sourceRef: "zone.0003",
  params: {
    tier: 2, specOrder: 1, specName: "Zone_Sky",
    bossDrop: { id: "skill.her_world", chance: 0.1 }, // 暮星織者的獨特獎勵 St_U_HerWorld（skill.her_world 彼方領域）；機率照一般首領約 0.1（假設）
    // 世界生成照 catalogs/zones.json 的 Zone_Sky：28 節點、商人 2、事件 0
    world: { numOfNodes: { x: 28, y: 28 }, numOfMerchants: { x: 2, y: 2 }, numOfEvents: { x: 0, y: 0 }, specialNodes: 0 },
    roomPools: specRoomPools("zone.windmast"), // 原版房間（規格佈局，2026-11-30）；舊的手做房間留在 legacyRoomPools（舊存檔、圖鑑敵人預覽）
    legacyRoomPools: {
      start: ["room.sky_landing"],
      combat: ["room.sky_dock", "room.sky_ridge", "room.sky_spires", "room.sky_rift"],
      merchant: ["room.sky_canvas"],
      boss: ["room.sky_mastring"],
    },
    // 刷怪規則（spawn_Sky_Default）：波數 2–3、每波人口 3–3.5、剩 2–3 人口或 6–10 秒進下一波、開場 0–0.5 秒
    encounters: {
      combat: {
        waves: [2, 3], budget: [3, 3.5], nextWaveAtPopulation: [2, 3], nextWaveTimeout: [6, 10],
        initialDelay: [0, 0.5], spawnInterval: [0.1, 0.5] /* 規格未列，照靛痕庭 */,
        pool: [
          { enemy: "enemy.gustling", chance: 0.5, count: [2, 3], minCleared: 0 },
          { enemy: "enemy.prismrunner", chance: 0.7, count: [2, 2], minCleared: 0 },
          { enemy: "enemy.starseed", chance: 0.75, count: [1, 2], minCleared: 2 },
          { enemy: "enemy.lumenhulk", chance: 0.6, count: [1, 2], minCleared: 3 },
          { enemy: "enemy.vinehulk", chance: 0.35, count: [1, 1], minCleared: 4 },
        ],
        // 小頭目候選：一般型（type 1）；逐風幼影是 lesser（type 0）不能當小頭目
        miniBossCandidates: ["enemy.prismrunner", "enemy.lumenhulk", "enemy.vinehulk", "enemy.starseed"],
      },
      // spawn_Sky_Boss：只有暮星織者（initialDelay 1）
      boss: { bosses: ["enemy.duskweaver"], initialDelay: 1 },
    },
  },
  refs: {
    rooms: ["room.sky_landing", "room.sky_dock", "room.sky_ridge", "room.sky_spires", "room.sky_rift", "room.sky_canvas", "room.sky_mastring"],
    enemies: ["enemy.gustling", "enemy.prismrunner", "enemy.starseed", "enemy.lumenhulk", "enemy.vinehulk", "enemy.duskweaver"],
  },
};

const enemyCheck = (need) => (p) => [
  ...need.filter((f) => typeof p[f] !== "number").map((f) => `參數 ${f} 必須是數字`),
  ...(p.moves && typeof p.moves === "object" ? [] : ["參數 moves 必須是物件"]),
];

export default {
  definitions: [...ENEMIES, ...ROOMS, ZONE],
  locale: {
    "zone.windmast.name": "風桅群島",
    "enemy.prismrunner.name": "折光奔影", "enemy.lumenhulk.name": "逐光巨軀", "enemy.vinehulk.name": "藤縛雲軀",
    "enemy.gustling.name": "逐風幼影", "enemy.starseed.name": "墜星核心",
    "enemy.duskweaver.name": "暮星織者", "enemy.duskweaver.title": "斷桅之上的星紗", // 副標：本作命名
    "room.sky_landing.name": "繫旗台", "room.sky_dock.name": "雲泊", "room.sky_ridge.name": "風脊", "room.sky_spires.name": "斷柱浮台",
    "room.sky_rift.name": "雲隙渡口", "room.sky_canvas.name": "帆布棚", "room.sky_mastring.name": "斷桅環", // 房間名：本作命名
    "fx.ult.nyxPhase": "暮星轉相", "fx.ult.nyxBlackhole": "吞星渦", "fx.ult.nyxStarBuff": "披星巡獵", "fx.ult.nyxStarfall": "散落星雨", // 招式名照規格包契約標題
  },
  behaviors: {
    skyRunner: { kinds: ["enemy"], validate: enemyCheck(["hp", "radius", "speed"]) },
    skyHulk: { kinds: ["enemy"], validate: enemyCheck(["hp", "radius", "speed"]) },
    skyGustling: { kinds: ["enemy"], validate: enemyCheck(["hp", "radius", "speed"]) },
    skyStarSeed: { kinds: ["enemy"], validate: enemyCheck(["hp", "radius", "speed"]) },
    skyNyx: { kinds: ["enemy"], validate: (p) => [...enemyCheck(["hp", "radius", "ad", "ap"])(p), ...(p.pools && p.phases ? [] : ["skyNyx 需要 pools 與 phases"])] },
  },
  assets: [
    { contentId: "enemy.prismrunner", event: "sprite", asset: { type: "sprite", painter: "skyPrismrunner" } },
    { contentId: "enemy.lumenhulk", event: "sprite", asset: { type: "sprite", painter: "skyLumenhulk" } },
    { contentId: "enemy.vinehulk", event: "sprite", asset: { type: "sprite", painter: "skyVinehulk" } },
    { contentId: "enemy.gustling", event: "sprite", asset: { type: "sprite", painter: "skyGustling" } },
    { contentId: "enemy.starseed", event: "sprite", asset: { type: "sprite", painter: "skyStarseed" } },
    { contentId: "enemy.duskweaver", event: "sprite", asset: { type: "sprite", painter: "skyDuskweaver" } },
  ],
};
