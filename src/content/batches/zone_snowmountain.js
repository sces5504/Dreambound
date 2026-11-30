// 區域包：霜燧峰（Zone_SnowMountain，zone.0004，tier 1）的資料——敵人、首領、房間、區域定義、文字、行為驗證、素材綁定。
// 模擬（敵人 AI）在 src/sim/batches/zone_snowmountain*.js，畫面（繪製器、地面主題）在 src/render/zone_packs/zone_snowmountain*.js。
// 規格來源：portable/SNOW_*.md、BOSS_SKOLL.md＋SKOLL_*.md、snow_enemy_parameters.json、boss_batch8_parameters.json、behavior/csharp/*SnowMountain*.cs。
// 寫法同 enemies_ink.js：channel 通道（受攻速）、delay 通道後到命中、post 收招（小頭目 ×0.5）、cooldown 冷卻、range AI 射程；
//   coef 傷害係數、stat 用 AD 或 AP、element "cold"＝寒冷；coldChance＝規格 elementalChance（每次命中抽一次是否帶寒冷）。
//   規格的多邊形判定以扇形（arc）或矩形（rect）近似，註明「近似」。交接文件：docs/zones/snowmountain.md。
import { specRoomPools } from "./spec_rooms.js";

const enemyRule = (extra = []) => ({
  kinds: ["enemy"],
  validate: (p) => [
    ...["hp", "radius", "speed", "ad", "ap", "mass", "cost"].filter((f) => typeof p[f] !== "number" || !Number.isFinite(p[f])).map((f) => `參數 ${f} 必須是數字`),
    ...(p.moves && typeof p.moves === "object" ? [] : ["參數 moves 必須是物件"]),
    ...extra.filter((f) => !p[f] || typeof p[f] !== "object").map((f) => `參數 ${f} 必須是物件`),
  ],
});

// ---------------------------------------------------------------- 一般敵人（規格 enemy.0050–0054）
const ENEMIES = [
  {
    // 冰棱舞者（Mon_SnowMountain_IceElemental，SNOW_ICE_ELEMENTAL.md）：普攻、雙揮（兩段前衝斬）、破冰（一路裂冰爆把人往回拉）
    id: "enemy.rimedancer", kind: "enemy", behavior: "snowIceDancer", nameKey: "enemy.rimedancer.name", sourceRef: "enemy.0050",
    params: {
      hp: 435, ad: 28, ap: 28, speed: 5.5, radius: 0.6 /* 規格外半徑 1.15、內 0.4，取中間 */, mass: 1, cost: 1.25, spawnTime: 0.8 /* 出生 0.55＋出生後恍惚 0.25 */,
      moves: {
        // 普攻：Arrow 長 3；0.05 秒後圓 r1.3（前方 2.2 處）1.1×AD，20% 帶寒冷（doKnockback 關：資料的 1.25 擊退不生效）
        attack: { range: 3, cooldown: 1.75, channel: 0.6, delay: 0.05, post: 1.2, radius: 1.3, reach: 2.2, coef: 1.1, stat: "ad", coldChance: 0.2 },
        // 雙揮：機率 0.25/秒（規格 value < dt×0.25）；兩揮間隔 0.6、0.45，每揮先判定五邊形（近似扇形 r5.5 半角 40°）1×AP、20% 寒冷、擊退 2.5，再前衝 4 格（0.15、0.2 秒）
        doubleSwipe: { chance: 0.25, range: 7, cooldown: 12, channel: 0.7, post: 0, intervals: [0.6, 0.45], dashes: [[4, 0.15], [4, 0.2]], radius: 5.5, arcDeg: 80, coef: 1, stat: "ap", coldChance: 0.2, knockback: 2.5 },
        // 破冰：Arrow 長 8；立刻圓 r2.75（前方 2.5）1×AD 擊飛 1.5 → 0.22 秒後沿前方 5+2.3i 依序 5 個子爆炸（每 0.22 秒）圓 r1.5 0.7×AD 擊飛 1.2，
        //   命中者往施放者方向拖 3.5 格（0.6 秒）；20% 寒冷
        iceBreaker: { chance: 0.25, range: 8, cooldown: 8, channel: 0.8, post: 1.75, radius: 2.75, reach: 2.5, coef: 1, stat: "ad", knockup: 1.5, coldChance: 0.2,
          initDelay: 0.22, count: 5, start: 5, step: 2.3, interval: 0.22, subRadius: 1.5, subCoef: 0.7, subKnockup: 1.2, pull: 3.5, pullTime: 0.6 },
      },
      // 小頭目（規格）：普攻 Arrow 長改 9；每次普攻在普攻位置再加一串子爆炸（初延遲與間隔 0.15）
      miniBoss: { attackRange: 9, flavourDelay: 0.15, flavourInterval: 0.15 },
    },
  },
  {
    // 遊離晶簇（Mon_SnowMountain_LivingShards，SNOW_LIVING_SHARDS.md）：次級怪；延遲地點冰爆，冷卻中跑位
    id: "enemy.driftshard", kind: "enemy", behavior: "snowShards", monsterType: "lesser", nameKey: "enemy.driftshard.name", sourceRef: "enemy.0051",
    params: {
      hp: 80, ad: 20, ap: 20, speed: 4.4, radius: 0.35, mass: 0.4, cost: 0.35, spawnTime: 1.25 /* 出生 1＋恍惚 0.25 */, hover: 0.3,
      moves: {
        // 普攻：Point 射程 5；在目標點預警 1 秒（castDelay）→ 圓 r1.2（規格傷害碰撞器；選點半徑 2 只用於 AI）1×AP 寒冷
        attack: { range: 5, cooldown: 4, channel: 0, delay: 1, post: 1, radius: 1.2, coef: 1, stat: "ap", element: "cold" },
        // 跑位（規格 Kite，與奔鼠共用）：2–4 秒；目標 > 12 放棄；每 > 1 秒重選「遠離目標 ±45°、距離 5」的點
        kite: { minTime: 2, maxTime: 4, giveUpDistance: 12, refresh: 1, spreadDeg: 45, distance: 5 },
      },
    },
  },
  {
    // 裂牙斧客（Mon_SnowMountain_Scavenger，SNOW_SCAVENGER.md）：近身劈砍、擲斧、跳躍逼近
    id: "enemy.notchaxe", kind: "enemy", behavior: "snowScavenger", nameKey: "enemy.notchaxe.name", sourceRef: "enemy.0052",
    params: {
      hp: 250, ad: 22, ap: 22, speed: 5, radius: 0.45, mass: 0.9, cost: 1, spawnTime: 0.4,
      moves: {
        // 普攻：Arrow 長 3；0.05 秒後矩形 1.25×3（前方 0–3）1×AD
        attack: { range: 3, cooldown: 1.25, channel: 0.4, delay: 0.05, post: 0.6, length: 3, width: 1.25, coef: 1, stat: "ad" },
        // 擲斧：每次 AI 決策抽 < 0.175（不乘 dt）、在 20 內且不在普攻射程；投射物速 11、最長 30、半徑 0.75，1×AP
        throw: { chance: 0.175, range: 20, cooldown: 4.5, channel: 0.5, post: 1.5, speed: 11, maxDist: 30, radius: 0.75, coef: 1, stat: "ap" },
        // 跳躍：抽 < 0.5、不在普攻射程；落點＝自身朝目標（距離+2）＋圓內散布 ×3，夾在 5–5.4；0.275 秒，落地恍惚 0.2（無傷害）
        jump: { chance: 0.5, cooldown: 4, range: 5.4, minRange: 5, extra: 2, scatter: 3, duration: 0.275, daze: 0.2 },
      },
      miniBoss: { jumpCooldown: 0.65, jumpChance: 1 }, // 規格：小頭目跳躍冷卻約 0.65、必跳
    },
  },
  {
    // 霜徑獵手（Mon_SnowMountain_SnowWolf，SNOW_WOLF.md）：距離 6–9 時慢行逼近（4.5 秒、自身緩速 60%），結束時重置撲擊並加速、直接撲
    id: "enemy.rimestalker", kind: "enemy", behavior: "snowWolf", nameKey: "enemy.rimestalker.name", sourceRef: "enemy.0053",
    params: {
      hp: 209, ad: 21, ap: 21, speed: 5.25, radius: 0.5, mass: 1, cost: 1, spawnTime: 0.4,
      moves: {
        // 普攻：Arrow 長 2 寬 1；0.075 秒後矩形 1×2（前方 0–2）0.8×AD
        attack: { range: 2, cooldown: 1.2, channel: 0.3, delay: 0.075, post: 1, length: 2, width: 1, coef: 0.8, stat: "ad" },
        // 撲擊：Arrow 長 6.5；0.4 秒前衝 5.5（ease 2）、身前矩形 1.25×2.25（前移 1.5）沿路判定一次 1.5×AP
        pounce: { range: 6.5, cooldown: 7.5, channel: 0.65, post: 0.75, distance: 5.5, duration: 0.4, length: 2.25, width: 1.25, reach: 1.5, coef: 1.5, stat: "ap" },
        // 慢行：Target 射程 20、距離 [6,9]（含端點）；4.5 秒緩速 60%；結束給 40% 加速 3 秒（衰減）
        stalk: { cooldown: 3.5, range: 20, minDistance: 6, maxDistance: 9, duration: 4.5, slow: 0.6, speedOnEnd: 0.4, speedTime: 3 },
      },
      miniBoss: { pounceCooldown: 0.35, pounceRange: 2, pounceDistance: 1.5 }, // 規格：撲擊冷卻 ×0.35、Arrow 長 ×2、衝刺距離 ×1.5
    },
  },
  {
    // 北境鐵誓（Mon_SnowMountain_VikingWarrior，SNOW_VIKING.md）：永久不可阻擋；正面減傷 60%（引導中無效）；重擊命中暈眩並重置召劍
    id: "enemy.northoath", kind: "enemy", behavior: "snowViking", nameKey: "enemy.northoath.name", sourceRef: "enemy.0054",
    params: {
      hp: 530, ad: 30, ap: 58, speed: 3, radius: 1.0, mass: 2.5, cost: 1.5, spawnTime: 1.5 /* 出生 1＋恍惚 0.5 */, unstoppable: true,
      moves: {
        // 普攻：Arrow 長 4 寬 5；引導 1 秒 → 0.05 秒後矩形 4.5×5.5（前移 2，即 −0.75～4.75）0.95×AD 寒冷，擊退 1.25；
        //   命中：收招改 0.5、目標暈眩 0.8、重置召劍冷卻
        attack: { range: 4, cooldown: 4, channel: 1, delay: 0.05, post: 1, hitPost: 0.5, length: 5.5, width: 4.5, offset: 2, coef: 0.95, stat: "ad", element: "cold", stun: 0.8, knockback: 1.25 },
        // 召劍：Point 射程 10；目標點預警 1.5 秒（自身恍惚 1.5）→ 劍落下 0.1 秒後圓 r2.8 1×AP，70% 寒冷
        sword: { range: 10, cooldown: 10, post: 1.5, delay: 1.5, hitDelay: 0.1, radius: 2.8, coef: 1, stat: "ap", coldChance: 0.7 },
        guard: { reduction: 0.6 }, // 正面減傷（Se_Mon_SnowMountain_VikingWarrior_DmgReducer，ApplyReduction 約 0.6）
      },
    },
  },
  // ---------------------------------------------------------------- 首領（enemy.0049）
  {
    // 凜冬獵王（Mon_SnowMountain_BossSkoll，BOSS_SKOLL.md＋SKOLL_*.md）。外觀照 BOSS_BATCH8_ART：霜牙巨狼。
    // 一般池（pool 0）：Swipe（只靠普攻後的許可）、冰刃陣 0.4、召劍 0.3、空襲 1（生命 < 2/3）、旋風 1（生命 < 1/3）
    // 強化池（pool 1，困難／夢魘）：Swipe、斜向冰斬 0.45、冰箭柱 0.35、側向連爆 0.4（生命 < 0.4444）、八相冰刃雨 1（生命 < 0.66667）
    // 兩池都保留普通普攻（attackTriggerPrefab 為空）。捕捉 Capture 在技能表裡但兩池都沒有（規格），只做成可呼叫的招式。
    id: "enemy.winterking", kind: "enemy", behavior: "snowSkoll", nameKey: "enemy.winterking.name", titleKey: "enemy.winterking.title", sourceRef: "enemy.0049", boss: true,
    params: {
      hp: 9200, ad: 45, ap: 45, speed: 4.4, radius: 0.85, mass: 99, cost: 3, unstoppable: true, thinkInterval: 0.25,
      allowSwipeTimeout: 0.8, // 規格 canonical JSON 0.8（BOSS_SKOLL.md 寫 1、C# 預設 1，以資料值為準）
      // 登場吼叫（規格 OnStartServer：等 spawnDuration 1＋cutSceneAnimationDelay 1.55＝2.55 秒，若仍在過場就播吼叫特效＋動畫並恍惚動畫長度）。
      //   過場中 AI 不跑，所以本作在 AI 恢復的第一刻吼叫（推鏡＋震波＋恍惚），見 zone_snowmountain_boss.js roar()。
      roar: { at: 2.55, daze: 2.2 /* 假設：規格動畫長度（rawClipDuration）沒有提取 */, zoom: 1.6, cue: 1.3 },
      intro: { seconds: 3.4 }, // 登場演出長度（encounter.js spawnBoss 讀 params.intro；鏡頭用預設：推近首領 → 拉回英雄）
      moves: {
        // 普攻（At_…_Atk）：Target 射程 8、冷卻 2。衝到「距離 −2.5」（不足 5 延到 5），速 30 → 準備 0.5（預測 0.5 秒後目標角度、固定位置與方向的預警）
        //   → 0.05 秒後六點多邊形（近似矩形 1.4×5.3，前方 0.2–5.5）1.3×AD 寒冷、擊飛 1.5、擊退 2.5／0.5。
        //   之後抽 < 0.7×(0.5＋特殊招式倍率×0.5)：恍惚 0.25 並允許 Swipe（0.8 秒內）；否則恍惚 0.6。準備被打斷時普攻冷卻設 1。
        attack: { range: 8, cooldown: 2, dashOffset: -2.5, dashMin: 5, dashSpeed: 30, prepare: 0.5, delay: 0.05, length: 5.3, width: 1.4, reach: 0.2, coef: 1.3, stat: "ad", element: "cold", knockup: 1.5, knockback: 2.5, knockTime: 0.5, swipeChance: 0.7, beforeSwipeDaze: 0.25, postDaze: 0.6 },
        // 揮擊（Swipe）：Arrow 長 12；引導 0.7 → 0.05 秒後六點扇面（近似扇形 r8 半角 65°）1.56×AD 寒冷、擊退 1.5／0.35；收招 0.7
        swipe: { range: 12, cooldown: 8, channel: 0.7, delay: 0.05, post: 0.7, radius: 8, arcDeg: 130, coef: 1.56, stat: "ad", element: "cold", knockback: 1.5, knockTime: 0.35 },
        // 冰刃陣：Point 射程 10、引導 0.5、收招 2；8 道地面橫刃（23×2.25），第 1 道在目標、第 8 道在預測點、其餘房間隨機點＋1.5 散布，
        //   隨機角度；每道間隔 0.05、各 1 秒後 2.5×AP（無元素）擊飛 1。施放期間不可阻擋。
        auraBlade: { chance: 0.4, range: 10, cooldown: 15, channel: 0.5, post: 2, count: 8, delay: 1, interval: 0.05, width: 23, thick: 2.25, scatter: 1.5, coef: 2.5, stat: "ap", knockup: 1 },
        // 召劍：Point 射程 16（預測 1.2 秒）；劍落下 1 秒後圓 r3.3 1.65×AD 寒冷；收招 0.5
        summonSword: { chance: 0.3, range: 16, cooldown: 6, channel: 0, post: 0.5, predict: 1.2, radius: 3.3, delay: 1, coef: 1.65, stat: "ad", element: "cold" },
        // 空襲：生命 < 2/3、AI 半徑 20、冷卻 50、引導 0.65。升空 0.25（無敵、不可選取、隱身）→ 0.75 → 3 波圖案劍（每波 4 把、每把 0.1、波後 0.8）
        //   → 2 波追人劍（英雄位置＋球面 ×3.5）→ 1.5 → 落點預警（英雄附近 5 內）以速 4 追最近英雄 1.85 秒 → 下降 0.1 → 落地圓 r4.5 1.65×AD 寒冷、
        //   擊飛 2、暈眩 1.5 → 恍惚 1；完成後重置旋風冷卻
        deathFromAbove: { chance: 1, hp: [0, 2 / 3], aiRadius: 20 /* castMethod None：AI 不檢查射程 */, cooldown: 50, channel: 0.65, ascend: 0.25, delay0: 0.75, patternWaves: 3, perWave: 4,
          patterns: [[[-6, 0], [-2, 0], [2, 0], [6, 0]], [[5, 0], [0, 5], [-5, 0], [0, -5]], [[0, 0], [0, 6.35], [6, -2], [-6, -2]]],
          heroWaves: 2, heroMag: 3.5, swordGap: 0.1, waveGap: 0.8, delay1: 1.5, follow: 1.85, followMag: 5, followSpeed: 4, descend: 0.1,
          landDelay: 0.05, landRadius: 4.5, landCoef: 1.65, stat: "ad", element: "cold", landKnockup: 2, landStun: 1.5, postDaze: 1 },
        // 旋風：生命 < 1/3、AI 半徑 7、冷卻 20、引導 0.95；4 秒追著最近英雄移動，每 > 0.25 秒圓 r4.35 0.75×AP 寒冷（可重複命中）；之後恍惚 1
        whirlwind: { chance: 1, hp: [0, 1 / 3], aiRadius: 7 /* castMethod None：AI 不檢查射程 */, cooldown: 20, channel: 0.95, duration: 4, tick: 0.25, radius: 4.35, coef: 0.75, stat: "ap", element: "cold", post: 1 },
        // ---- 強化池（困難／夢魘）----
        // 斜向冰斬：Point 射程 12；2 格充能、每格冷卻 12、兩次施放至少隔 3.5 秒（_minimumDelay）；在目標點以「面向 ±45°」的寬斬（矩形 23×2.5）預警 0.7 秒 → 3×AP 寒冷、沿首領→落點方向擊退 2／0.2；收招 0.25
        auraSlice: { chance: 0.45, range: 12, cooldown: 12, charges: 2, minDelay: 3.5, delay: 0.7, post: 0.25, width: 23, thick: 2.5, spreadDeg: 45, coef: 3, stat: "ap", element: "cold", knockback: 2, knockTime: 0.2 },
        // 冰箭柱：Target 射程 30、引導 0.7、收招 0.5；5 柱每 0.25 秒一根（第 1 根落在預測點，其餘房間隨機點），各預警 1.35 秒、再 0.15 秒後
        //   圓 r5.5 4×AP 寒冷、向外擊退 1.5；之後半徑 4.5 冰圈 8 秒，每個目標每 0.5 秒 0.7×AP 寒冷（所有柱共用限流）
        summonArrow: { chance: 0.35, range: 30, cooldown: 20, channel: 0.7, post: 0.5, count: 5, gap: 0.25, delay: 1.35, after: 0.15, radius: 5.5, coef: 4, stat: "ap", element: "cold", knockback: 1.5, knockTime: 0.15, knockup: 2 /* 規格「視覺大擊飛」沒給強度，假設 2 */,
          duration: 8, zoneRadius: 4.5, tickGap: 0.5, tickCoef: 0.7 },
        // 側向連爆：生命 < 0.4444、Arrow 長 8、冷卻 20、引導 1.45；首擊中線矩形 3.8×60 4×AP 寒冷、擊飛 2、擊退 2.5 →
        //   0.55 秒後 5 組左右對稱側刃（距 3、6、9、12、15，每組 0.15 秒），各 1 秒後矩形 2.25×45 2.7×AP 寒冷、擊飛 2 → 恍惚 1.75
        auraExplosion: { chance: 0.4, hp: [0, 0.4444], range: 8, cooldown: 20, channel: 1.45, delay: 0.05, width: 3.8, length: 60, coef: 4, stat: "ap", element: "cold", knockup: 2, knockback: 2.5,
          firstDelay: 0.55, groups: 5, step: 3, interval: 0.15, sideDelay: 1, sideWidth: 2.25, sideLength: 45, sideCoef: 2.7, endDelay: 0.15, daze: 1.75 },
        // 八相冰刃雨：生命 < 0.66667、AI 半徑 20、冷卻 50（施放結束後才開始算）、引導 0.65；升空 0.25 → 1 秒 → 8 相（刃數 4/5/8/8/12/15/15/25，
        //   相前等待 0/1.2/1/0.75/0.6/0.55/0.55/1.55），每刃矩形 23×2.25、0.9 秒後 2×AP 寒冷擊飛 1.5（末相延遲 ×2）→ 3.5 → 追蹤落點 1.85 → 空襲落地 → 恍惚 1.5
        auraBladeRain: { chance: 1, hp: [0, 0.66667], aiRadius: 20 /* castMethod None：AI 不檢查射程 */, cooldown: 50, channel: 0.65, ascend: 0.25, start: 1,
          counts: [4, 5, 8, 8, 12, 15, 15, 25], intervals: [0, 1.2, 1, 0.75, 0.6, 0.55, 0.55, 1.55], width: 23, thick: 2.25, coef: 2, stat: "ap", element: "cold", knockup: 1.5, delay: 0.9, lastDelayScale: 2, scatter: 1.5,
          descendDelay: 3.5, follow: 1.85, followMag: 5, followSpeed: 4, descend: 0.1, post: 1.5 },
        // 捕捉（Capture）：不在任何池（規格）。引導 0.25 → 0.05 秒後六點弧（近似扇形 r7 半角 40°）1×AD 寒冷、擊飛 3，命中後在 0.75–1 秒內拖到首領身前 0.5–1 格
        capture: { cooldown: 4, channel: 0.25, delay: 0.05, radius: 7, arcDeg: 80, coef: 1, stat: "ad", element: "cold", knockup: 3, pullGoal: [0.5, 1], pullTime: [0.75, 1] },
      },
    },
  },
];

// ---------------------------------------------------------------- 房間（theme "snowmountain"：雪面、藍灰石脊、壓實雪路、雪松與冰晶，見 render/zone_packs/zone_snowmountain.js）
// 規格房間：Start_0、Combat_0/0_1/0_2/2/2_1/2_2/3/3_1/3_2/4/4_1/4_2、Shop_0/1/2/4、Boss_0（場景幾何沒有提取，本作依 zone_briefs 自行配置）。
// 自訂地標（矩形障礙，畫法在主題 props）：snowWall 矮石避風牆、frostSpire 冰晶簇、iceCrown 冰岩冠、warmBundle 暖布包、iceSword 懸浮冰劍。
const ROOMS = [
  {
    id: "room.snow_windbreak", kind: "room", behavior: "rest", nameKey: "room.snow_windbreak.name",
    params: {
      type: "rest", theme: "snowmountain", w: 30, h: 22,
      landmarks: [
        { type: "snowWall", x: 6, y: 6, w: 6, h: 1.2 }, { type: "snowWall", x: 18, y: 6, w: 6, h: 1.2 },
        { type: "brazier", x: 15, y: 10, r: 0.6 },
        { type: "rock", x: 7, y: 15, r: 1 }, { type: "rock", x: 23, y: 14, r: 0.9 },
      ],
      scatter: { trees: 3, rocks: 3 },
      clearZones: [{ x: 10, y: 7, w: 10, h: 9 }],
      spawnZones: [],
      altar: { x: 15, y: 12 },
    },
  },
  {
    id: "room.snow_ridge", kind: "room", behavior: "arena", nameKey: "room.snow_ridge.name",
    params: {
      type: "combat", theme: "snowmountain", w: 42, h: 28,
      landmarks: [
        { type: "frostSpire", x: 12, y: 9, w: 1.8, h: 1.6 }, { type: "frostSpire", x: 28.5, y: 9, w: 1.8, h: 1.6 },
        { type: "snowWall", x: 7, y: 19, w: 6, h: 1.2 }, { type: "snowWall", x: 29, y: 19, w: 6, h: 1.2 },
        { type: "rock", x: 21, y: 6, r: 1.1 },
      ],
      scatter: { trees: 5, rocks: 5 },
      clearZones: [{ x: 13, y: 9, w: 16, h: 10 }],
      spawnZones: [{ x: 8, y: 3, w: 26, h: 5 }, { x: 3, y: 10, w: 5, h: 8 }, { x: 34, y: 10, w: 5, h: 8 }],
      altar: { x: 21, y: 15 },
    },
  },
  {
    id: "room.snow_crevasse", kind: "room", behavior: "arena", nameKey: "room.snow_crevasse.name",
    params: {
      type: "combat", theme: "snowmountain", w: 40, h: 32,
      landmarks: [
        { type: "iceCrown", x: 8, y: 9, w: 3, h: 1.6 }, { type: "iceCrown", x: 29, y: 21, w: 3, h: 1.6 },
        { type: "frostSpire", x: 30, y: 8, w: 1.6, h: 1.6 }, { type: "frostSpire", x: 9, y: 22, w: 1.6, h: 1.6 },
        { type: "rock", x: 20, y: 9, r: 0.9 },
      ],
      scatter: { trees: 4, rocks: 5 },
      clearZones: [{ x: 11, y: 11, w: 18, h: 11 }],
      spawnZones: [{ x: 11, y: 3, w: 18, h: 5 }, { x: 3, y: 12, w: 5, h: 8 }, { x: 32, y: 12, w: 5, h: 8 }],
      altar: { x: 20, y: 17 },
    },
  },
  {
    id: "room.snow_icefall", kind: "room", behavior: "arena", nameKey: "room.snow_icefall.name",
    params: {
      type: "combat", theme: "snowmountain", w: 44, h: 30,
      landmarks: [
        { type: "frostSpire", x: 10, y: 8, w: 2, h: 1.8 }, { type: "frostSpire", x: 32, y: 20, w: 2, h: 1.8 },
        { type: "rock", x: 15, y: 20, r: 1.2 }, { type: "rock", x: 29, y: 9, r: 1.1 },
        { type: "iceSword", x: 21.5, y: 5, w: 1, h: 1 },
      ],
      scatter: { trees: 5, rocks: 4 },
      clearZones: [{ x: 14, y: 10, w: 16, h: 10 }],
      spawnZones: [{ x: 6, y: 3, w: 32, h: 5 }, { x: 36, y: 11, w: 5, h: 8 }, { x: 3, y: 11, w: 5, h: 8 }],
      altar: { x: 22, y: 15 },
    },
  },
  {
    id: "room.snow_pass", kind: "room", behavior: "arena", nameKey: "room.snow_pass.name",
    params: {
      type: "combat", theme: "snowmountain", w: 46, h: 28,
      landmarks: [
        { type: "snowWall", x: 9, y: 8, w: 7, h: 1.2 }, { type: "snowWall", x: 30, y: 8, w: 7, h: 1.2 },
        { type: "iceCrown", x: 21.5, y: 18, w: 3, h: 1.6 },
        { type: "frostSpire", x: 6, y: 18, w: 1.6, h: 1.6 }, { type: "frostSpire", x: 38, y: 18, w: 1.6, h: 1.6 },
      ],
      scatter: { trees: 5, rocks: 5 },
      clearZones: [{ x: 15, y: 9, w: 16, h: 8 }],
      spawnZones: [{ x: 8, y: 3, w: 30, h: 4 }, { x: 3, y: 10, w: 6, h: 7 }, { x: 37, y: 10, w: 6, h: 7 }],
      altar: { x: 23, y: 14 },
    },
  },
  {
    id: "room.snow_tent", kind: "room", behavior: "merchant", nameKey: "room.snow_tent.name",
    params: {
      type: "merchant", theme: "snowmountain", w: 30, h: 22,
      landmarks: [
        { type: "brazier", x: 9.5, y: 8, r: 0.5 }, { type: "brazier", x: 20.5, y: 8, r: 0.5 },
        { type: "warmBundle", x: 5, y: 12, w: 2, h: 1.2 }, { type: "warmBundle", x: 23, y: 12, w: 2, h: 1.2 },
      ],
      scatter: { trees: 3, rocks: 3 },
      clearZones: [{ x: 7, y: 5, w: 16, h: 12 }],
      spawnZones: [],
      altar: { x: 15, y: 8.5 },
      shopStands: [{ x: 10.5, y: 12 }, { x: 13.5, y: 12.6 }, { x: 16.5, y: 12.6 }, { x: 19.5, y: 12 }],
    },
  },
  {
    // 首領房（規格 Room_SnowMountain_Boss_0）：冰岩冠環繞、四周懸浮冰劍（規格 SnowMountain_SwordsAnimator 的上下浮動冰劍）
    id: "room.snow_crown", kind: "room", behavior: "arena", nameKey: "room.snow_crown.name",
    params: {
      type: "boss", theme: "snowmountain", w: 46, h: 38,
      landmarks: [
        { type: "iceCrown", x: 4, y: 5, w: 3.2, h: 1.8 }, { type: "iceCrown", x: 38.8, y: 5, w: 3.2, h: 1.8 },
        { type: "iceCrown", x: 4, y: 30, w: 3.2, h: 1.8 }, { type: "iceCrown", x: 38.8, y: 30, w: 3.2, h: 1.8 },
        { type: "iceSword", x: 2.5, y: 17, w: 1, h: 1 }, { type: "iceSword", x: 42.5, y: 17, w: 1, h: 1 },
        { type: "iceSword", x: 14, y: 2.5, w: 1, h: 1 }, { type: "iceSword", x: 31, y: 2.5, w: 1, h: 1 },
      ],
      scatter: { trees: 2, rocks: 2 },
      clearZones: [{ x: 7, y: 5, w: 32, h: 28 }],
      spawnZones: [{ x: 21, y: 10, w: 4, h: 4 }],
      altar: { x: 23, y: 17 },
    },
  },
];

const ZONE = {
  // 霜燧峰（規格 Zone_SnowMountain，catalogs/zones.json）：tier 1、規格資源順序 2（tier 1：礦潮穴 0、熔脊 1、霜燧峰 2）
  id: "zone.frostflint", kind: "zone", behavior: "branchingMap", nameKey: "zone.frostflint.name", sourceRef: "zone.0004",
  params: {
    tier: 1, specOrder: 2, specName: "Zone_SnowMountain",
    bossDrop: { id: "essence.abyss_ice_core", chance: 0.1, quality: 100 }, // 規格獨特獎勵 Gem_U_GlacialCore（極寒中樞）；主線補（run.js 已支援精華掉落）；品質 100 是假設
    world: { numOfNodes: { x: 22, y: 22 }, numOfMerchants: { x: 2, y: 2 }, numOfEvents: { x: 0, y: 0 }, specialNodes: 0 },
    roomPools: specRoomPools("zone.frostflint"), // 原版房間（規格佈局，2026-11-30）；舊的手做房間留在 legacyRoomPools（舊存檔、圖鑑敵人預覽）
    legacyRoomPools: {
      start: ["room.snow_windbreak"],
      combat: ["room.snow_ridge", "room.snow_crevasse", "room.snow_icefall", "room.snow_pass"],
      merchant: ["room.snow_tent"],
      boss: ["room.snow_crown"],
    },
    // 刷怪規則（規格 spawn_SnowMountain_Default；minCleared＝條件 type 0 的下限）
    encounters: {
      combat: {
        waves: [2, 3], budget: [2.5, 3.5], nextWaveAtPopulation: [1, 3], nextWaveTimeout: [6, 10],
        initialDelay: [0, 0.5], spawnInterval: [0.1, 0.5],
        pool: [
          { enemy: "enemy.driftshard", chance: 0.5, count: [2, 4], minCleared: 0 },
          { enemy: "enemy.rimestalker", chance: 0.75, count: [1, 2], minCleared: 0 },
          { enemy: "enemy.notchaxe", chance: 0.75, count: [1, 2], minCleared: 2 },
          { enemy: "enemy.rimedancer", chance: 0.5, count: [1, 2], minCleared: 3 },
          { enemy: "enemy.northoath", chance: 0.25, count: [1, 1], minCleared: 4 },
        ],
        // 實作 ISpawnableAsMiniBoss 的（behavior/csharp）：冰棱舞者、裂牙斧客、霜徑獵手
        miniBossCandidates: ["enemy.rimedancer", "enemy.notchaxe", "enemy.rimestalker"],
      },
      boss: { bosses: ["enemy.winterking"], initialDelay: 0.25 }, // 規格 spawn_SnowMountain_Boss：initialDelay 0.25
    },
  },
  refs: {
    rooms: ROOMS.map((r) => r.id),
    enemies: ENEMIES.map((e) => e.id),
  },
};

const locale = {
  "zone.frostflint.name": "霜燧峰",
  "enemy.rimedancer.name": "冰棱舞者", "enemy.driftshard.name": "遊離晶簇", "enemy.notchaxe.name": "裂牙斧客",
  "enemy.rimestalker.name": "霜徑獵手", "enemy.northoath.name": "北境鐵誓",
  "enemy.winterking.name": "凜冬獵王", "enemy.winterking.title": "霜燧峰的冰冠之主", // 副標：本作命名
  "room.snow_windbreak.name": "避風石牆", "room.snow_ridge.name": "霜脊", "room.snow_crevasse.name": "冰隙", "room.snow_icefall.name": "冰瀑坡",
  "room.snow_pass.name": "雪隘", "room.snow_tent.name": "暖布帳", "room.snow_crown.name": "冰岩冠", // 房間名：本作命名
  // 首領大招字幕（event_fx 的 boss.ultimate 讀 fx.ult.<kind>）
  "fx.ult.skollDeathFromAbove": "空襲", "fx.ult.skollBladeRain": "八相冰刃雨", "fx.ult.skollWhirlwind": "旋風",
};

const behaviors = {
  snowIceDancer: enemyRule(),
  snowShards: enemyRule(),
  snowScavenger: enemyRule(),
  snowWolf: enemyRule(),
  snowViking: enemyRule(),
  snowSkoll: enemyRule(["roar"]),
};

const PAINTERS = {
  "enemy.rimedancer": "snowRimedancer", "enemy.driftshard": "snowDriftshard", "enemy.notchaxe": "snowNotchaxe",
  "enemy.rimestalker": "snowRimestalker", "enemy.northoath": "snowNorthoath", "enemy.winterking": "snowWinterking",
};
const assets = Object.entries(PAINTERS).map(([contentId, painter]) => ({ contentId, event: "sprite", asset: { type: "sprite", painter } }));

export default {
  definitions: [...ENEMIES, ...ROOMS, ZONE],
  locale,
  behaviors,
  assets,
};
