// 區域包：礦潮穴（Zone_DarkCave，tier 1）的資料——敵人、首領、房間、區域定義、文字、行為驗證、素材綁定。
// 模擬（敵人 AI）在 src/sim/batches/zone_darkcave.js（一般敵人）與 zone_darkcave_boss.js（首領），
// 畫面（繪製器、地面主題）在 src/render/zone_packs/zone_darkcave.js。規則見 docs/ZONE_PACK_GUIDE.md，交接見 docs/zones/darkcave.md。
// 規格：spec/enemies/Mon_DarkCave_*.md、portable/DARK_CAVE_*.md、BOSS_SEEKER.md、SEEKER_*.md、SPECIAL_SEEKER_CLONE.md。
// 寫法同 enemies_ink.js：channel 通道（預警）、delay 通道後到命中、post 收招、cooldown 冷卻、range AI 射程；coef 傷害係數、stat 用 AD 或 AP、element 元素。
// radius：規格內外半徑之間取值（本作碰撞只有一個半徑，假設）；mass 規格沒有（假設）。
import { specRoomPools } from "./spec_rooms.js";

const need = (params, fields) => fields.filter((f) => typeof params[f] !== "number").map((f) => `參數 ${f} 必須是數字`);
const needObject = (params, field) => (params[field] && typeof params[field] === "object" ? [] : [`參數 ${field} 必須是物件`]);
const enemyRule = (extra = []) => ({ kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed", "ad", "ap"]), ...needObject(p, "moves"), ...extra.flatMap((f) => needObject(p, f))] });

// 首領普攻（落燈連射）：首領與迴聲幻軀共用同一份數值（規格：幻軀技能槽引用首領普攻）
const LANTERN_VOLLEY = {
  range: 40, channel: 1, post: 0.3, cooldown: 5.5,
  waves: [2, 5], perWave: 4, perWaveHallucinating: 1, waveGap: 0.65, postDaze: 0.7,
  predictDelay: 0.25, scatter: 5.5, rise: 4, front: 3, speed: 5, maxSpeed: 300, accel: 150,
  explodeDelay: 0.9, radius: 2.4, coef: 0.8, stat: "ap", element: "dark", knockback: 0.5, knockbackTime: 0.15,
};

const ENEMIES = [
  {
    // 規格 Mon_DarkCave_CaveBat（enemy.0002，美術「灰絨掠翼」）
    id: "enemy.ashwing", kind: "enemy", behavior: "caveBat", monsterType: "lesser", nameKey: "enemy.ashwing.name", sourceRef: "enemy.0002",
    params: {
      hp: 40, ad: 15, ap: 15, speed: 7, radius: 0.4, mass: 0.4, cost: 0.25, spawnTime: 0.7, hover: true,
      moves: {
        // 普攻：0.3 秒通道 → 0.05 秒後矩形 0.8×1.3（前移 0.75）1×AD
        bite: { range: 1.25, channel: 0.3, delay: 0.05, post: 0.25, cooldown: 1, coef: 1, stat: "ad", length: 1.3, width: 0.8, offset: 0.75 },
        // 衝刺：每次 AI 擲骰 < 0.4×dt；通道 0.5 → 0.7 秒衝 7 格（EaseOutQuad），沿路圓 r0.6 每目標一次 1×AD
        dash: { chancePerSecond: 0.4, range: 6, channel: 0.5, post: 0, cooldown: 4, distance: 7, duration: 0.7, hitRadius: 0.6, coef: 1, stat: "ad" },
      },
    },
  },
  {
    // 規格 Mon_DarkCave_CaveSpider（enemy.0003，美術「裂岩伏爪」）；繼承森林近戰蜘蛛 AI
    id: "enemy.cragclaw", kind: "enemy", behavior: "caveSpider", nameKey: "enemy.cragclaw.name", sourceRef: "enemy.0003",
    params: {
      hp: 263, ad: 35, ap: 35, speed: 4.3, radius: 0.85, mass: 1.2, cost: 1, spawnTime: 0.5, miniBossCandidate: true,
      armor: { amount: 35, breakAt: 0.35 }, // 建立時 +35 固定護甲；生命 ≤ 35% 破甲（移除護甲並硬直，一次）
      moves: {
        // 突進：通道 0.75 → 0.25 秒向前 4 格，矩形 1.75×2.5（前移 1.5）1×AD、擊退 2.5／0.35 秒
        lunge: { range: 4, channel: 0.75, post: 1.5, cooldown: 1.65, coef: 1, stat: "ad", distance: 4, duration: 0.25, boxWidth: 1.75, boxLength: 2.5, boxOffset: 1.5, knockback: 2.5, knockbackTime: 0.35 },
        // 跳躍（森林配置）：每次 AI 擲骰 < 0.3（不乘 dt），目標不在普攻射程才跳；最短 5.5、射程 10、0.55 秒
        jump: { chancePerThink: 0.3, cooldown: 3.5, minimumDelay: 1, post: 0.5, range: 10, duration: 0.55, minDistance: 5.5, approach: 0.5, scatter: 1.5 },
      },
      // 小頭目：生命跨過 75／50／25% 各召 5 隻灰絨掠翼（規格覆寫森林的召喚種類為 enemy.0002）
      miniBoss: { summonAt: [0.75, 0.5, 0.25], summonCount: 5, summonId: "enemy.ashwing", summonGap: 0.15, summonRadius: 8 },
    },
  },
  {
    // 規格 Mon_DarkCave_DarkElemental（enemy.0004，美術「幽晶碎核」）
    id: "enemy.gloomshard", kind: "enemy", behavior: "caveElemental", nameKey: "enemy.gloomshard.name", sourceRef: "enemy.0004",
    params: {
      hp: 380, ad: 30, ap: 30, speed: 5.5, radius: 0.6, mass: 0.9, cost: 1.25, spawnTime: 0.7, hover: true, miniBossCandidate: true,
      moves: {
        // 普攻：通道 0.55 → 暗彈（初速 40 減到 10、r0.15、最遠 15）0.7×AP 暗
        bolt: { range: 7, channel: 0.55, post: 0.8, cooldown: 1.7, speed: 40, minSpeed: 10, accel: -80, r: 0.15, maxDist: 15, muzzle: 0.5, coef: 0.7, stat: "ap", element: "dark" },
        // 彈幕：每次 AI 擲骰 < 0.4×dt；10 發、每 0.125 秒一發，落在目標附近（≤2.75，離自己 ≥3），0.75 秒落地，圓 r1 0.5×AP 暗
        barrage: { chancePerSecond: 0.4, range: 12, post: 2.25, cooldown: 6, count: 10, gap: 0.125, spread: 2.75, minDist: 3, land: 0.75, radius: 1, coef: 0.5, stat: "ap", element: "dark" },
        // 傳送：最近 2 秒內受傷且生命 < 80% → 0.65 秒隱形移動到「離目標 4–6、離自己 ≥6」評分最高的點（10 個候選）
        teleport: { range: 8, cooldown: 5, recentHurt: 2, hpBelow: 0.8, duration: 0.65, samples: 10, minDist: 4, maxDist: 6, awayDist: 6 },
      },
      // 小頭目：普攻 3 發（±12°）、射程 +3；彈幕發數 ×2、散布 ×1.5、間隔 ×0.75
      miniBoss: { boltSpreadDeg: 8 /* 規格序列化值 addProjAngle 8（程式預設值才是 12） */, boltCount: 3, rangeBonus: 3, barrageCountScale: 2, barrageSpreadScale: 1.5, barrageGapScale: 0.75 },
    },
  },
  {
    // 規格 Mon_DarkCave_NightOlm（enemy.0005，美術「霧尾潛行者」）
    id: "enemy.misttail", kind: "enemy", behavior: "caveOlm", nameKey: "enemy.misttail.name", sourceRef: "enemy.0005",
    params: {
      hp: 220, ad: 36, ap: 36, speed: 7, radius: 0.6, mass: 1, cost: 1, spawnTime: 1.0,
      moves: {
        // 吐流：通道 1.3 → 2.875 秒不可打斷的頻道，15 發（每 0.125 秒，方向 ±5° 擺動）長 13、r1、穿透；同源每 0.125 秒最多命中一次 0.2×AP 暗
        stream: { range: 13, channel: 1.3, post: 0.7, cooldown: 6, shots: 15, gap: 0.125, extra: 1, wobbleDeg: 5, wobbleFreq: 10, length: 13, r: 1, muzzle: 1, speed: 55, minSpeed: 10, accel: -100, coef: 0.2, stat: "ap", element: "dark", hitGap: 0.125, knockback: 0.2, knockbackTime: 0.08 },
        // 跑位：距離 ≥11 時擲骰 >0.3 才跑；跑 2–4 秒，每 0.35 秒重選遠離方向 ±45°、5 格；目標 >13 就停並改慢速 2.5
        kite: { forceDistance: 11, forceChance: 0.3, minTime: 2, maxTime: 4, giveUpDistance: 13, redirect: 0.35, spreadDeg: 45, step: 5, slowSpeed: 2.5 },
        // 偽裝：攻擊開始後 3 秒、受傷當下解除；解除超過 1.5 秒重新偽裝（透明度 0.2，仍可被選取）
        camo: { attackOff: 3, back: 1.5, alpha: 0.2 },
      },
    },
  },
  {
    // 規格 Mon_DarkCave_Oppressor（enemy.0006，美術「沉鐘守衛」）：永久不可阻擋
    id: "enemy.bellwarden", kind: "enemy", behavior: "caveOppressor", nameKey: "enemy.bellwarden.name", sourceRef: "enemy.0006",
    params: {
      hp: 600, ad: 34, ap: 34, speed: 5, radius: 0.9, mass: 3, cost: 1.3, spawnTime: 0.7, unstoppable: true, miniBossCandidate: true,
      moves: {
        // 重擊：通道 0.5 → 0.05 秒後矩形 1×4.5（前移 0.35）1×AD 暗
        slam: { range: 2, channel: 0.5, delay: 0.05, post: 0.75, cooldown: 1, coef: 1, stat: "ad", element: "dark", length: 4.5, width: 1, offset: 0.35 },
        // 催眠：AI 半徑 4，實際圓 r5；通道 0.65 → 0.1 秒後 0.7×AP 暗。目標暗層 ≥5：暈眩 1 秒（各鎮壓獸共用 2 秒限流）；否則 60% 緩速 2 秒（衰減）
        hypnotize: { range: 4, channel: 0.65, delay: 0.1, post: 1, cooldown: 3, radius: 5, coef: 0.7, stat: "ap", element: "dark", stunAt: 5, stun: 1, stunGap: 2, slow: 0.6, slowTime: 2 },
      },
      miniBoss: { hypnoScale: 1.25 }, // 小頭目：催眠範圍 ×1.25（r6.25）
    },
  },
  // ---------------------------------------------------------------- 首領
  {
    // 規格 Mon_DarkCave_BossSeeker（enemy.0001，美術「洞燈司祭」）：永久不可阻擋；招式池依生命比例解鎖（沒有靛痕庭那種相位無敵）
    id: "enemy.lampseer", kind: "enemy", behavior: "caveSeeker", nameKey: "enemy.lampseer.name", titleKey: "enemy.lampseer.title", sourceRef: "enemy.0001", boss: true,
    params: {
      hp: 8800, ad: 50, ap: 50, speed: 5, radius: 0.8, mass: 99, cost: 2, unstoppable: true, thinkInterval: 0.25,
      // 登場演出（規格 DarkCaveCutSceneFogFadeOut：首領房的濃霧淡出；本作以鏡頭由房間中央拉到首領表現，時長假設）
      intro: {
        seconds: 3.6,
        shots: [
          // 首領由 encounter.js 生成在 (房寬/2, 房高×0.35)＝塌陷礦井 (23, 12.6)；先看整個礦井，再推近首領
          { t: 0, focus: { x: 23, y: 17 }, zoom: 0.9, ease: 1.2 },
          { t: 1.3, focus: { x: 23, y: 12.6 }, zoom: 1.4, ease: 0.7 },
          { t: 2.6, focus: { x: 23, y: 12.6 }, zoom: 1.55, ease: 0.4 },
          { t: 3.15, focus: "hero", zoom: 1, ease: 0.45 },
        ],
      },
      thresholds: { blinkStep: 0.1, barrage: 0.5, hallucination: 0.75, fissure: 0.75, tunnelVision: 0.4 },
      // 房間的 DarkCave_BlinkPosition 節點與 DarkCave_BossRoomCenter（本作寫在首領房 params.blinkPoints／center；位置假設）
      moves: {
        attack: LANTERN_VOLLEY, // 落燈連射（普攻）
        // 移燈閃身：初始無充能（開場 5 秒後才能用）；0.3 秒施法 → 0.55 秒隱形位移到隨機節點（排除最近的）；結束重置普攻冷卻
        blink: { cooldown: 5, startEmpty: true, channel: 0.3, duration: 0.55 },
        // 雙重移燈（生命 < 50%）：0.3 秒施法 → 0 秒、0.7 秒各一次移燈閃身，暈眩 1.4
        blinkBarrage: { cooldown: 10, channel: 0.3, count: 2, interval: 0.7 },
        // ---- pool 0（普通）----
        // 熄燈獵場（生命 < 40%）：隱身 2.5 秒 → 4 輪「出現在目標身後 → 假動作 0–2 次 → 爪擊（0.5 秒後 6 點多邊形 1×AP 暗）」→ 回中央
        tunnelVision: {
          cooldown: 50, channel: 0.25, initDelay: 2.5, baseCount: 2, perPlayer: 2, yaw: [120, 240], behind: 3, appear: 0.15,
          fakeChance: 0.65, maxFake: 2, fakeWait: [0.25, 0.75], fakeHide: [0.5, 1.15], specialBelow: 0.5,
          clawDelay: 0.5, clawCoef: 1, clawKnockback: 1.25, clawKnockbackTime: 0.25,
          disappearDelay: [0.95, 1.25], hardExtraDelay: 1.5, appearDelay: [0.35, 2.5], endDelay: 2, postDaze: 1.5,
          // pool 1 的真攻擊：首輪內圈（0.85 秒、圓 r7.5）、次輪外環（1.15 秒、半徑 5–40 的環），之後隨機；2.7×AP 暗
          second: { distance: 6, innerDelay: 0.85, innerRadius: 7.5, outerDelay: 1.15, outerInner: 5, outerOuter: 40, coef: 2.7 },
          stat: "ap", element: "dark",
        },
        // 六燈辨影（生命 < 75%）：消失 → 中央半徑 8 依序出現 6 席（1 真 5 幻）；打真身掉 >12% 生命就硬直 1.5 秒，幻軀掉 20% 自毀
        hallucination: { cooldown: 50, channel: 0.35, disappear: 1, disp: 0.7, ring: 8, seats: 6, seatGap: 0.15, push: 4, cloneThreshold: 0.2, realThreshold: 0.12, checkGap: 0.25, stagger: 1.5, cloneId: "enemy.echoshade" },
        // 赤燈裂地（生命 < 75%）：3 充能（12.5 秒補滿）；施法 1.3 → 0.025 秒後圓 r6：3.4×AP（暗＋火）、暈眩 1 秒
        redFissure: { charges: 3, cooldown: 12.5, range: 40, channel: 1.3, delay: 0.025, post: 1, radius: 6, coef: 3.4, stat: "ap", element: "dark", stun: 1 },
        // 逐影青燈：初始無充能；施法 1.2 → 追蹤光球（初速 4 減到 2），碰到或 4 秒後爆炸：圓 r5×強度、2.5×AP×強度、擊退 5（強度 0.5→1 隨存活時間）
        greenOrb: { cooldown: 8, startEmpty: true, range: 40, channel: 1.2, post: 2.5, speed: 4, minSpeed: 2, accel: -0.5, r: 1, life: 4, radius: 5, coef: 2.5, stat: "ap", delay: 0.05, knockback: 5, knockbackTime: 0.5 },
        // ---- pool 1（困難／夢魘）----
        // 受擊替燈：武裝後每次受傷 10% 機率 → 1 秒移燈到房間對側，原地留下迴聲幻軀（生命比例 −25% 時自毀）
        substitution: { cooldown: 20, channel: 0.01, chance: 0.1, blinkTime: 1, cloneBack: 4, cloneMove: 1.5, cloneDaze: 2.5, cloneThreshold: 0.25, cloneId: "enemy.echoshade" },
        // 五芒燈陣：施法 0.75 → 5 道主段（矩形 1.5×7，每 72°）0.55 秒後命中，再從末端延伸叉形子段 0.55 秒後命中；1.5×AP 光、擊退 2.5
        yellowDiagram: { cooldown: 15, range: 40, channel: 0.75, post: 2, count: 5, delay: 0.55, mainLength: 7, mainWidth: 1.5, mainOffset: 3, forward: 7, coef: 1.5, stat: "ap", element: "light", knockback: 2.5, knockbackTime: 0.35 },
        // 紫燈湧域：2 充能（最短間隔 3、15 秒補滿）；施法 1.35 → 圓 r6 2×AP、擊退 4；之後 3.5 秒內一波 2–3 個小圓（r1.4、0.85 秒）1.5×AP 暗
        purpleOrb: { charges: 2, minimumDelay: 3, cooldown: 15, range: 40, channel: 1.35, post: 2, radius: 6, coef: 2, knockback: 4, knockbackTime: 0.75, firstDelay: 0.5, duration: 3.5, count: [1, 2], shotGap: 0.075, waveGap: [0.15, 0.45], scatter: 8, targetChance: 0.2, predict: 0.5, jitter: 2, childDelay: 0.85, childRadius: 1.4, childCoef: 1.5, stat: "ap", element: "dark" },
      },
    },
  },
  {
    // 規格 Mon_DarkCave_SeekerHallucination（enemy.0007，美術「迴聲幻軀」）：首領的幻軀（不掉落、不可阻擋、人口 0）
    id: "enemy.echoshade", kind: "enemy", behavior: "caveEchoshade", nameKey: "enemy.echoshade.name", sourceRef: "enemy.0007",
    params: {
      hp: 1200, ad: 13, ap: 13, speed: 5, radius: 0.8, mass: 2, cost: 0, spawnTime: 0, unstoppable: true, thinkInterval: 0.25,
      moves: { attack: LANTERN_VOLLEY },
    },
  },
];

// ---------------------------------------------------------------- 房間（主題 darkcave：濕石地、礦脈、鐘乳石遮擋層）
// 自創矩形地標：mineShed（採掘棚）、minecart（礦車）、oreCrystal（晶簇）、brassScale（黃銅秤）、shaftRim（塌陷礦井井口）、stoneColumn（高石柱）。
// tree／rock 撒點在這個主題畫成石筍／礦石塊（見畫面主題 props）。
const ROOMS = [
  {
    id: "room.cave_dig", kind: "room", behavior: "rest", nameKey: "room.cave_dig.name",
    params: {
      type: "rest", theme: "darkcave", w: 30, h: 22,
      landmarks: [
        { type: "mineShed", x: 6, y: 5, w: 5, h: 2.4 },
        { type: "minecart", x: 20, y: 6, w: 2.4, h: 1.4 },
        { type: "brazier", x: 15, y: 10, r: 0.6 },
        { type: "oreCrystal", x: 23.5, y: 13, w: 1.4, h: 1.2 },
      ],
      scatter: { trees: 2, rocks: 4 },
      clearZones: [{ x: 10, y: 6, w: 10, h: 10 }],
      spawnZones: [],
      altar: { x: 15, y: 11 },
    },
  },
  {
    id: "room.cave_vein", kind: "room", behavior: "arena", nameKey: "room.cave_vein.name",
    params: {
      type: "combat", theme: "darkcave", w: 42, h: 28,
      landmarks: [
        { type: "stoneColumn", x: 11, y: 8, w: 1.8, h: 1.8 }, { type: "stoneColumn", x: 29, y: 8, w: 1.8, h: 1.8 },
        { type: "oreCrystal", x: 8, y: 19, w: 1.6, h: 1.2 }, { type: "oreCrystal", x: 32, y: 19, w: 1.6, h: 1.2 },
        { type: "rock", x: 21, y: 6, r: 1.1 },
      ],
      scatter: { trees: 4, rocks: 6 },
      clearZones: [{ x: 13, y: 9, w: 16, h: 10 }],
      spawnZones: [{ x: 8, y: 3, w: 26, h: 5 }, { x: 3, y: 10, w: 5, h: 8 }, { x: 34, y: 10, w: 5, h: 8 }],
      altar: { x: 21, y: 16 },
    },
  },
  {
    id: "room.cave_columns", kind: "room", behavior: "arena", nameKey: "room.cave_columns.name",
    params: {
      type: "combat", theme: "darkcave", w: 40, h: 32,
      landmarks: [
        { type: "stoneColumn", x: 9, y: 9, w: 2, h: 2 }, { type: "stoneColumn", x: 29, y: 9, w: 2, h: 2 },
        { type: "stoneColumn", x: 9, y: 22, w: 2, h: 2 }, { type: "stoneColumn", x: 29, y: 22, w: 2, h: 2 },
        { type: "brazier", x: 13, y: 6, r: 0.6 }, { type: "brazier", x: 26, y: 6, r: 0.6 },
      ],
      scatter: { trees: 3, rocks: 4 },
      clearZones: [{ x: 11, y: 10, w: 18, h: 12 }],
      spawnZones: [{ x: 11, y: 3, w: 18, h: 6 }, { x: 3, y: 12, w: 5, h: 8 }, { x: 32, y: 12, w: 5, h: 8 }],
      altar: { x: 20, y: 16 },
    },
  },
  {
    id: "room.cave_rails", kind: "room", behavior: "arena", nameKey: "room.cave_rails.name",
    params: {
      type: "combat", theme: "darkcave", w: 46, h: 28,
      landmarks: [
        { type: "minecart", x: 10, y: 8, w: 2.4, h: 1.4 }, { type: "minecart", x: 33, y: 18, w: 2.4, h: 1.4 },
        { type: "mineShed", x: 31, y: 5, w: 5, h: 2.4 },
        { type: "oreCrystal", x: 15, y: 19, w: 1.6, h: 1.2 },
        { type: "rock", x: 23, y: 13, r: 0.9 },
      ],
      scatter: { trees: 3, rocks: 5 },
      clearZones: [{ x: 15, y: 9, w: 16, h: 9 }],
      spawnZones: [{ x: 8, y: 3, w: 20, h: 5 }, { x: 3, y: 10, w: 6, h: 8 }, { x: 37, y: 10, w: 6, h: 8 }],
      altar: { x: 23, y: 16 },
    },
  },
  {
    id: "room.cave_hollow", kind: "room", behavior: "arena", nameKey: "room.cave_hollow.name",
    params: {
      type: "combat", theme: "darkcave", w: 44, h: 30,
      landmarks: [
        { type: "rock", x: 14, y: 10, r: 1.3 }, { type: "rock", x: 30, y: 19, r: 1.3 },
        { type: "oreCrystal", x: 10, y: 20, w: 1.8, h: 1.4 }, { type: "oreCrystal", x: 33, y: 8, w: 1.8, h: 1.4 },
        { type: "stoneColumn", x: 21, y: 5, w: 1.6, h: 1.6 },
      ],
      scatter: { trees: 5, rocks: 6 },
      clearZones: [{ x: 15, y: 10, w: 14, h: 10 }],
      spawnZones: [{ x: 6, y: 3, w: 32, h: 6 }, { x: 36, y: 12, w: 5, h: 8 }, { x: 3, y: 9, w: 5, h: 8 }],
      altar: { x: 22, y: 15 },
    },
  },
  {
    id: "room.cave_scale", kind: "room", behavior: "merchant", nameKey: "room.cave_scale.name",
    params: {
      type: "merchant", theme: "darkcave", w: 30, h: 22,
      landmarks: [
        { type: "brassScale", x: 14, y: 5.5, w: 2, h: 1.4 },
        { type: "brazier", x: 9.5, y: 8, r: 0.5 }, { type: "brazier", x: 20.5, y: 8, r: 0.5 },
      ],
      scatter: { trees: 2, rocks: 4 },
      clearZones: [{ x: 7, y: 5, w: 16, h: 12 }],
      spawnZones: [],
      altar: { x: 15, y: 8.5 },
      shopStands: [{ x: 10.5, y: 12 }, { x: 13.5, y: 12.6 }, { x: 16.5, y: 12.6 }, { x: 19.5, y: 12 }],
    },
  },
  {
    // 首領房：塌陷礦井。blinkPoints＝規格 DarkCave_BlinkPosition 節點、center＝DarkCave_BossRoomCenter（位置本作設計）
    id: "room.cave_shaft", kind: "room", behavior: "arena", nameKey: "room.cave_shaft.name",
    params: {
      type: "boss", theme: "darkcave", w: 46, h: 36,
      landmarks: [
        { type: "shaftRim", x: 4, y: 4, w: 4, h: 2 }, { type: "shaftRim", x: 38, y: 4, w: 4, h: 2 },
        { type: "stoneColumn", x: 5, y: 27, w: 2, h: 2 }, { type: "stoneColumn", x: 39, y: 27, w: 2, h: 2 },
      ],
      scatter: { trees: 2, rocks: 2 },
      clearZones: [{ x: 8, y: 5, w: 30, h: 26 }],
      spawnZones: [{ x: 21, y: 9, w: 4, h: 4 }],
      altar: { x: 23, y: 16 },
      center: { x: 23, y: 17 },
      blinkPoints: [{ x: 13, y: 9 }, { x: 33, y: 9 }, { x: 11, y: 19 }, { x: 35, y: 19 }, { x: 16, y: 27 }, { x: 30, y: 27 }, { x: 23, y: 11 }],
    },
  },
];

const ZONE = {
  // 礦潮穴（規格 Zone_DarkCave，catalogs/zones.json）：tier 1、規格資源順序 0（tier 1：礦潮穴 0、熔脊 1、霜燧峰 2）
  id: "zone.darkcave", kind: "zone", behavior: "branchingMap", nameKey: "zone.darkcave.name", sourceRef: "zone.0002",
  params: {
    tier: 1, specOrder: 0, specName: "Zone_DarkCave",
    bossDrop: { id: "essence.soul_lantern", chance: 0.1, quality: 100 }, // 規格獨特獎勵 Gem_U_SoulPrison（魂燈精華）；一般首領機率 0.1（BOSS_POOL_RULES）；品質 100 是假設
    world: { numOfNodes: { x: 22, y: 22 }, numOfMerchants: { x: 2, y: 3 }, numOfEvents: { x: 0, y: 0 }, specialNodes: 0 },
    roomPools: specRoomPools("zone.darkcave"), // 原版房間（規格佈局，2026-11-30）；舊的手做房間留在 legacyRoomPools（舊存檔、圖鑑敵人預覽）
    legacyRoomPools: {
      start: ["room.cave_dig"],
      combat: ["room.cave_vein", "room.cave_columns", "room.cave_rails", "room.cave_hollow"],
      merchant: ["room.cave_scale"],
      boss: ["room.cave_shaft"],
    },
    // 刷怪規則（規格 spawn_DarkCave_Default；minCleared＝條件 type 0 的下限）
    encounters: {
      combat: {
        waves: [2, 3], budget: [2.5, 3.5], nextWaveAtPopulation: [1, 3], nextWaveTimeout: [6, 10],
        initialDelay: [0, 0.5], spawnInterval: [0.1, 0.5],
        pool: [
          { enemy: "enemy.ashwing", chance: 0.5, count: [2, 5], minCleared: 0 },
          { enemy: "enemy.cragclaw", chance: 0.75, count: [1, 2], minCleared: 0 },
          { enemy: "enemy.gloomshard", chance: 0.75, count: [1, 3], minCleared: 1 },
          { enemy: "enemy.misttail", chance: 0.75, count: [1, 2], minCleared: 2 },
          { enemy: "enemy.bellwarden", chance: 0.5, count: [1, 2], minCleared: 3 },
        ],
        // 實作 ISpawnableAsMiniBoss 的：甲殼獸（繼承森林近戰蜘蛛）、浮游體、鎮壓獸
        miniBossCandidates: ["enemy.cragclaw", "enemy.gloomshard", "enemy.bellwarden"],
      },
      // 規格 spawn_DarkCave_Boss：只有洞燈司祭，initialDelay 0
      boss: { bosses: ["enemy.lampseer"], initialDelay: 0 },
    },
  },
  refs: {
    rooms: ROOMS.map((r) => r.id),
    enemies: ["enemy.ashwing", "enemy.cragclaw", "enemy.gloomshard", "enemy.misttail", "enemy.bellwarden", "enemy.lampseer"],
  },
};

const locale = {
  "zone.darkcave.name": "礦潮穴",
  "enemy.ashwing.name": "灰絨掠翼", "enemy.cragclaw.name": "裂岩伏爪", "enemy.gloomshard.name": "幽晶碎核",
  "enemy.misttail.name": "霧尾潛行者", "enemy.bellwarden.name": "沉鐘守衛",
  "enemy.lampseer.name": "洞燈司祭", "enemy.lampseer.title": "礦潮穴深處的守燈人", "enemy.echoshade.name": "迴聲幻軀",
  "room.cave_dig.name": "採掘棚", "room.cave_vein.name": "淺礦脈", "room.cave_columns.name": "石柱廳", "room.cave_rails.name": "礦車道",
  "room.cave_hollow.name": "滴水窟", "room.cave_scale.name": "黃銅秤攤", "room.cave_shaft.name": "塌陷礦井",
  // 首領大招字幕（event_fx 的 boss.ultimate 讀 fx.ult.<kind>）
  "fx.ult.tunnelVision": "熄燈獵場", "fx.ult.hallucination": "六燈辨影",
};

const behaviors = {
  caveBat: enemyRule(),
  caveSpider: enemyRule(["armor"]),
  caveElemental: enemyRule(),
  caveOlm: enemyRule(),
  caveOppressor: enemyRule(),
  caveSeeker: enemyRule(["thresholds"]),
  caveEchoshade: enemyRule(),
};

const PAINTERS = { "enemy.ashwing": "dcAshwing", "enemy.cragclaw": "dcCragclaw", "enemy.gloomshard": "dcGloomshard", "enemy.misttail": "dcMisttail", "enemy.bellwarden": "dcBellwarden", "enemy.lampseer": "dcLampseer", "enemy.echoshade": "dcEchoshade" };
const assets = Object.entries(PAINTERS).map(([contentId, painter]) => ({ contentId, event: "sprite", asset: { type: "sprite", painter } }));

export default {
  definitions: [...ENEMIES, ...ROOMS, ZONE],
  locale,
  behaviors,
  assets,
};
