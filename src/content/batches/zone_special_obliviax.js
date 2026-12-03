// 空殼巡獵者（規格 Mon_Special_BossObliviax，enemy.0059，隱藏首領 isHiddenBoss=1、isHunter）與黑曜承影（Mon_Special_ObliviaxHallucination，enemy.0061）、
// 首領房「空殼獵巢」（規格 Room_Special_Obliviax_Nest，入口：被獵殺任務失敗 → 旅行途中被擄走）的資料。
// AI 在 src/sim/batches/zone_special_obliviax*.js，畫面在 src/render/zone_packs/zone_special_obliviax.js；由 zone_special.js 合併。交接見 docs/zones/special_obliviax.md。
// 規格：portable/BOSS_OBLIVIAX.md、OBLIVIAX_*.md、SUPPORT_OBLIVIAX_CLONE.md、obliviax_parameters.json、behavior/csharp/*Obliviax*.cs。
// 寫法同 zone_special_primus.js：channel 通道（At 的 channel.duration）、post 收招（Daze）、cooldown 冷卻、range AI 射程（At castMethod 的 length／range／radius）；
//   coef 係數、stat 用 AD 或 AP（AD→物理、AP→魔法）、element 元素。多邊形判定以矩形／扇形近似，註明「近似」（collider 的局部 Transform 全是 1 倍、無旋轉）。

const HUNTER = {
  // 名稱「空殼巡獵者」照 portable/art/BOSS_BATCH8_ART.md enemy.0059
  id: "enemy.obliviax_hunter", kind: "enemy", behavior: "obliviaxHunter", nameKey: "enemy.obliviax_hunter.name", titleKey: "enemy.obliviax_hunter.title", sourceRef: "enemy.0059", boss: true,
  params: {
    // 規格 EntityStatus.baseStats：maxHealth 15000、AD／AP 70、armor 0；EntityControl：baseAgentSpeed 5.83、outerRadius 1。OnStartServer 永久 Unstoppable。
    hp: 15000, ad: 70, ap: 70, armor: 0, speed: 5.83, radius: 1, mass: 99, cost: 1, unstoppable: true, thinkInterval: 0.25,
    // 規格 Mon_Special_BossObliviax：skillChance 0.2（每次 AIUpdate p＝0.2×deltaTime；本作 deltaTime＝首領決策間隔 0.25，假設同 BOSS_POOL_RULES）
    skillChance: 0.2,
    // 週期暗隙換位：間隔 Random.Range(1.5, 6)；門檻＝普攻 effectiveRange（At_Atk length 5）＋1；近距機率 0.35、遠距 0.75；backStepChance 0.3 配置了但 AI 不讀
    shadowWalkInterval: [1.5, 6], shadowWalkCloseChance: 0.35, shadowWalkFarChance: 0.75, shadowWalkThresholdOffset: 1, backStepChance: 0.3,
    // 規格 EntityVisual：spawnDuration 0.3、spawnYOffset 10→0（從高處落下）、dazeAfterSpawnDuration 3.5（出生後定身 3.5 秒）
    spawnDaze: 3.5,
    // 登場演出：鏡頭先看獵巢中央 → 推近從高處落下的空殼面罩 → 拉回英雄。時長與鏡頭本作設計。
    intro: {
      seconds: 3.8,
      shots: [
        { t: 0, focus: { boss: true, dy: 3 }, zoom: 0.85, ease: 1 },
        { t: 1.3, focus: { boss: true, dy: -0.4 }, zoom: 1.5, ease: 0.6 },
        { t: 2.7, focus: { boss: true, dy: -0.4 }, zoom: 1.8, ease: 0.4 },
        { t: 3.3, focus: "hero", zoom: 1, ease: 0.45 },
      ],
    },
    // 規格 GetUniqueReward＝St_U_ShoutOfOblivion（本作 skill.shout_of_oblivion「湮滅戰吼」）；isHiddenBoss=1 → 首領靈魂祭壇的獨特獎勵機率 1（BOSS_POOL_RULES）。
    //   本類沒有 skipBossSoulFlow → 走一般首領靈魂流程（見交接文件：main 要讓靈魂祭壇讀這欄）。
    death: { uniqueReward: "skill.shout_of_oblivion", uniqueChance: 1, skipBossSoul: false },
    // 入口（規格 GameMod_Obliviax／Quest_HuntedByObliviax／Ge_Obliviax_InterruptTravelAndKidnap／Se_ObliviaxKidnap）：只給 run 層掛點讀的數值，見交接文件。
    entry: {
      huntLevel: 5, questDelay: 2, turnsMin: 2, turnsMax: 5, immunityAfterEscape: [2, 4], // Random.Range(2,4) 整數：2 或 3
      protect: 5, kidnapAt: 1.5, loadRoomAt: 3.6, room: "room.obliviax_nest", pool: "mpool_Obliviax",
    },
    moves: {
      // ---- 普攻（At_Atk）：左右突斬 ----
      // At 冷卻 1.6、通道 0.45、收 0.55、射程 castMethod length 5。Ai（DashAttackInstance）：前衝 5 格／0.25 秒（ease 2，假設 EaseOutQuad）、
      //   damageGracePeriod 0.075 後沿途掃掠 6 點多邊形（x −1.1…1、y −1.6…2.5）→ 近似：起點到終點的聯集矩形 寬 2.1、從 −1.6 到 5＋2.5；
      //   1.2×AD、擊退 2／0.15（施放方向）。銷毀時 random < 特殊技能倍率 → 記「連鎖請求」，1.5 秒內主 AI 接暗隙換位。左右＝(int)(animSelectValue×2)（假設 animSelectValue＝Random.value）
      atk: { range: 5, cooldown: 1.6, channel: 0.45, post: 0.55, dash: 5, dashTime: 0.25, grace: 0.075, width: 2.1, back: 1.6, front: 2.5, coef: 1.2, stat: "ad", knockback: 2, knockbackTime: 0.15, chainWindow: 1.5 },
      // ---- 直線貫衝（At_DashAtk → Spawner → Ai_DashAtk）----
      // At 冷卻 12、通道 0、收 0.1、射程 length 11（矩形 11×4 只是施放判斷）。最多三輪：第 i 輪速度 1＋0.3i、預警 0.8÷速度（0.8／0.615／0.5），
      //   每輪預測最近英雄方向、Box 5.5×16（offset 8）、衝到 前方 16−3＝13 格（0.3 秒、EaseOutQuad）、2×AD；擊退＝目標到終點距離＋3（0.5 秒、沿衝刺方向）；
      //   每輪結束重讀生命：生命 > 1−(i＋1)×0.3333 就停（高血一衝、中血兩衝、低血三衝）。四輪擴環掃描去重 → 近似：預警結束時整個矩形判定一次
      dashAtk: { range: 11, cooldown: 12, post: 0.1, waves: 3, speedStep: 0.3, hpStep: 0.3333, telegraph: 0.8, dashTime: 0.3, aiPost: 0.25, width: 5.5, length: 16, offset: 8, destBack: 3, coef: 2, stat: "ad", knockbackExtra: 3, knockbackTime: 0.5 },
      // ---- 環掃散種（At_TurnAtk → Ai_TurnAtk → Projectile → DelayedAtk）----
      // At 冷卻 15、通道 1、收 1、施放中不可阻擋、射程 radius 4。Ai 建立當下：圓 r6 1.8×AD、擊退 3／0.2（從首領）；轉身 360°／0.5 秒（視覺），
      //   0.05 秒後散種 max(8, ceil(12×特殊技能倍率)) 顆：起始角 [0,360)、步角＝整數 360÷顆數、各 ±10°、距離 6–12，
      //   end.sqrMagnitude − valid.sqrMagnitude < 0.5 才生成（規格照原樣比較座標平方，與世界原點有關；本作原點＝房間左上角），每顆間隔 0.05；
      //   種子（速 130→5）落地後 1 秒：圓 r3.5 2×AP、擊退 1.25／0.25（從落點）、緩速 80% 衰減 2.5 秒（本作以平均 40% 近似）
      turnAtk: { range: 4, cooldown: 15, channel: 1, post: 1, radius: 6, coef: 1.8, stat: "ad", knockback: 3, knockbackTime: 0.2, spinTime: 0.5, firstGap: 0.05, count: 12, minCount: 8, deviation: 10, distMin: 6, distMax: 12, margin: 0.5, gap: 0.05,
        speed: 130, endSpeed: 5, seedRadius: 3.5, seedDelay: 1, seedCoef: 2, seedStat: "ap", seedKnockback: 1.25, seedKnockbackTime: 0.25, slow: 0.4, slowTime: 2.5, cameraYaw: 220 },
      // ---- 定點獵射（At_TurretMode → Ai_TurretMode → Projectile）----
      // At 冷卻 20、通道 1、收 0、射程 50（主 AI 選最遠英雄）。20 發、每 0.125 秒（不可阻擋 2.5 秒、Daze 3.5 秒）：落點＝預測（強度 i/20＋0.1、時距 1）＋隨機方向×(Random.value×5)，
      //   離首領 < 4 推到 4、≥ 25 重抽 Range(25/1.5, 25)；彈（速 100→20、不途中碰撞）抵達後 0.75 秒：圓 r1.5 1.3×AP（魔法）、不擊退（配置有但沒呼叫）
      turretMode: { range: 50, cooldown: 20, channel: 1, post: 0, shots: 20, interval: 0.125, daze: 3.5, deviation: 5, minDist: 4, maxDist: 25, predictDelay: 1, predictBase: 0.1, speed: 100, endSpeed: 20, front: 1.5, delay: 0.75, radius: 1.5, coef: 1.3, stat: "ap" },
      // ---- 陣針反擊（At_NeedleAtk → Ready → NeedleAtk → AtkInstance）----
      // 0.125 < 生命 < 0.6666；At 冷卻 60、通道 1、射程 radius 8。蓄勢 4.5 秒（護甲 +200）：受擊（非元素、建立 ≥0.2 秒後、距上次 ≥0.175 秒）累計 4＋(英雄數−1)×2 次 → 反擊；
      //   蓄勢期滿沒打滿只 Daze 1。反擊：Daze 0.75 → 0.05 秒後全場（不看距離）每位英雄 min(2.5×AP, 目前生命×0.5)、擊退 3／0.25、暈眩 2；
      //   之後重設除了自己（與晝曜靈的光束）以外所有招式冷卻，收 0.55
      needleAtk: { range: 8, cooldown: 60, channel: 1, post: 0, hpMin: 0.125, hpMax: 0.6666, stance: 4.5, count: 4, perExtraHero: 2, armor: 200, startGrace: 0.2, hitGrace: 0.175, failDaze: 1,
        startDelay: 0.75, delay: 0.05, postDelay: 0.55, coef: 2.5, stat: "ap", hpCap: 0.5, knockback: 3, knockbackTime: 0.25, stun: 2, cameraYaw: 220 },
      // ---- 追跡落砲（At_Artillery → Ai_Artillery → Instance）----
      // 生命 < 0.7111；At 冷卻 18、通道 0.65、射程 radius 5。總長 0.075×40＝3 秒、Daze 3：每步發 RoundToInt(Lerp(0,40,經過/3))−已發 顆（取偶補發）；
      //   每顆備用點＝首領＋圓內×Range(2.5,14)；24% 改瞄半徑 14 內隨機目標（預測強度 0.5–1、時距 0.75）＋圓內×2；
      //   落點預警 0.75 → 0.05 秒後圓 r1.5 0.8×AP、緩速 50% 衰減 1 秒（本作平均 25% 近似）、不擊退
      artillery: { range: 5, cooldown: 18, channel: 0.65, post: 0, hp: 0.7111, count: 40, interval: 0.075, spread: [2.5, 14], search: 14, targeting: 0.24, predict: [0.5, 1], jitter: 2, delay: 0.75, dmgDelay: 0.05, radius: 1.5, coef: 0.8, stat: "ap", slow: 0.25, slowTime: 1, cameraYaw: 140 },
      // ---- 退步暗震（At_BackStep → Ai_BackStep → BackStep_Instance）----
      // 生命 < 0.4555、機率 2×p；At 冷卻 12（lockCooldownUntilKilled：父 Ai 銷毀後才開始算）、射程 range 15。目標 < 8 格 → 向後退 9 格（0.5 秒、EaseOutQuad）再施法，否則原地施法；
      //   子效果：0.2 秒後預警、再 1 秒命中（共 1.2）、Daze 2.25；6 點多邊形（扇形半徑 24、半角 37.5°）→ 扇形近似；2.8×AP 暗、擊退 5／1（從首領）、暈眩 1.25
      backStep: { range: 15, cooldown: 12, hp: 0.4555, chanceMul: 2, near: 8, distance: 9, moveTime: 0.5, post: 0.5, telegraphDelay: 0.2, cast: 1, castPost: 1.25, radius: 24, arcDeg: 75, coef: 2.8, stat: "ap", element: "dark", knockback: 5, knockbackTime: 1, stun: 1.25 },
      // ---- 暗隙換位（At_ShadowWalk → Ai_ShadowWalk）----
      // At 冷卻／通道／收 0、射程 20。random ≤ 0.8 → 這次 postDelay＝0（否則 0.35）；目的地＝目標＋(目標−首領 0.45 秒後的預測位置) 方向×4（起手定案）；
      //   消失（只藏模型＋不可阻擋，仍可被打、沒有無敵）→ 一步後 0.35 秒線性越地形位移 → 現身 → 0.1 秒
      shadowWalk: { range: 20, cooldown: 0, appearDistance: 4, start: 0, disappear: 0.35, appear: 0.1, post: 0.35, zeroPostChance: 0.8 },
      // ---- 幻影攻陣（At_ChargeSequence → Ready → Spawner → MissileAtk／幻軀 LinearAtk）----
      // 規格：主 AI 沒有派送這招（BOSS_OBLIVIAX.md「ChargeSequence 的自動觸發沒有在主 AI 找到」）→ 本作也不放進 AI 鏈，只保留行為（測試直接呼叫）。
      // At 冷卻 30、通道 1、射程 radius 8。蓄勢 4.5 秒：護盾＝最大生命 15%（4.5 秒），破盾 → 收勢 Daze 2、不出招；蓄滿 → 幻影攻陣：
      //   保護期＝initDelay＋fsDelay＋ssDelay＋ssAtkInterval×每波數×ssWaveInterval＋ssWaveInterval×波數＋tsDelay＋tsAtkDelay（規格公式，單人 12.58 秒）不可選取／隱身／無敵／無碰撞；
      //   一段：1.5 秒快照英雄位置 → 1 秒後在那裡放追逐標記（8 秒、速 3、r0.25、每 0.5 秒 0.3×AD）；
      //   二段：再 1 秒，3 波 × 4 道幻軀直衝（場中心外 20 格的 16 個起點，每道間隔 0.1、波後 1.2；2.2 秒後 Box 4×40 2×AD、擊退 1.25／0.25）；
      //   三段：再 3.5 秒落到隨機英雄位置（預警 1.5）→ 圓 r7 2.5×AP → 0.35 → 5 道擴散環預警（間隔 0.2）→ 1 秒 → 環 [7,10]…[19,22] 各 2×AP（間隔 0.1）；落地後 Daze 4
      chargeSequence: { range: 8, cooldown: 30, channel: 1, post: 0, shieldRatio: 0.15, charge: 4.5, cancelDaze: 2,
        initDelay: 1.5, fsDelay: 1, fsDuration: 8, missileSpeed: 3, missileRadius: 0.25, missileInterval: 0.5, missileCoef: 0.3, missileStat: "ad",
        ssDelay: 1, ssWaves: 3, ssPerWave: 4, ssPoints: 16, ssRadius: 20, ssAtkDelay: 2.2, ssInterval: 0.1, ssWaveInterval: 1.2, ssPredict: [0.7, 1], ssYaw: 20, cloneDaze: 3, cloneDash: 0.35,
        lineWidth: 4, lineLength: 40, lineDelay: 0.05, lineCoef: 2, lineStat: "ad", lineKnockback: 1.25, lineKnockbackTime: 0.25,
        tsDelay: 3.5, tsAtkDelay: 1.5, tsPostDelay: 4, firstRadius: 7, firstCoef: 2.5, firstStat: "ap", ringWait: 0.35, ringTelegraphGap: 0.2, ringPause: 1, rings: 5, ringAdd: 3, ringCoef: 2, ringStat: "ap" },
      // ---- 收尾（At_Laugh）：GameManager.isGameConcluded（本作：英雄倒下）且可用時自動施放；冷卻 36000、通道 0.5、Daze 3，沒有傷害 ----
      laugh: { cooldown: 36000, channel: 0.5, duration: 3 },
    },
  },
};

const PHANTOM = {
  // 名稱「黑曜承影」照 portable/SUPPORT_OBLIVIAX_CLONE.md／art/SUPPORT_ACTOR_ART.md enemy.0061。
  // 規格：生命 100、AD 60、AP 80、護甲 0、移速 5、outerRadius 0.45、技能槽空；永久 Unstoppable／Untargetable／Invisible／Invulnerable／Uncollidable。
  // 只由幻影攻陣生成（summonerId＝首領，不是 boss），可見演出與行進由首領序列驅動；線性攻擊的傷害以首領為來源。
  id: "enemy.obliviax_phantom", kind: "enemy", behavior: "obliviaxPhantom", nameKey: "enemy.obliviax_phantom.name", sourceRef: "enemy.0061",
  // spawnTime：規格 spawnDuration 被序列改成 ssAtkDelay 2.2；本作淡入 0.75 秒後站著等到 2.2 秒（draw_world 的出生動畫只顯示最後 45 tick，本作設計）
  params: { hp: 100, ad: 60, ap: 80, armor: 0, speed: 5, radius: 0.45, mass: 99, cost: 0, unstoppable: true, spawnTime: 0.75, moves: {} },
};

// 首領房（規格 Room_Special_Obliviax_Nest：單一大場地、disableEnvSpawn、clearRoomOnClearAllCombatAreas、spawn_Obliviax 只有首領）
//   theme "obliviaxNest"（本作設計：石墨灰碎殼地面、暗青綠甲片殘骸、琥珀縫光）。場地中心＝Obliviax_BossRoomCenter；
//   幻軀起點半徑 20、擴散環到 22 → 本作 50×50、場地半徑 22（假設）。
const ROOMS = [
  {
    id: "room.obliviax_nest", kind: "room", behavior: "arena", nameKey: "room.obliviax_nest.name",
    params: {
      type: "boss", theme: "obliviaxNest", w: 50, h: 50,
      arena: { center: { x: 25, y: 25 }, radius: 22 },
      specialBoss: "enemy.obliviax_hunter", // 主線：特殊房間依這欄生成首領（見交接文件）
      landmarks: [
        // 四角：折疊的空殼背甲殘骸（矩形障礙，畫法在主題 props.obliviaxHusk）；外圈：斷裂的帆骨（props.obliviaxSpine）。都在場地半徑 22 外。
        { type: "obliviaxHusk", x: 2, y: 2, w: 4, h: 3 }, { type: "obliviaxHusk", x: 44, y: 2, w: 4, h: 3 },
        { type: "obliviaxHusk", x: 2, y: 45, w: 4, h: 3 }, { type: "obliviaxHusk", x: 44, y: 45, w: 4, h: 3 },
        { type: "obliviaxSpine", x: 1.2, y: 22, w: 1.6, h: 6 }, { type: "obliviaxSpine", x: 47.2, y: 22, w: 1.6, h: 6 },
      ],
      scatter: { trees: 0, rocks: 0 },
      clearZones: [{ x: 3, y: 3, w: 44, h: 44 }],
      spawnZones: [{ x: 23, y: 15, w: 4, h: 4 }],
      altar: { x: 25, y: 25 },
    },
  },
];

const locale = {
  "enemy.obliviax_hunter.name": "空殼巡獵者", "enemy.obliviax_hunter.title": "循著夢縛氣味而來的無主獵殼", // 稱號本作命名
  "enemy.obliviax_phantom.name": "黑曜承影",
  "room.obliviax_nest.name": "空殼獵巢", // 本作命名
  "enemy.obliviax_hunter.phantomTitle": "幻影攻陣", // 幻影攻陣過場字卡
  "fx.ult.obliviaxDash": "三重貫衝", "fx.ult.obliviaxTurret": "定點獵射", "fx.ult.obliviaxNeedle": "陣針反擊", "fx.ult.obliviaxNeedleBurst": "陣針・全域穿刺",
  "fx.ult.obliviaxArtillery": "追跡落砲", "fx.ult.obliviaxBackStep": "退步暗震", "fx.ult.obliviaxPhantom": "幻影攻陣", "fx.ult.obliviaxLanding": "回場・擴散環",
  "fx.ult.obliviaxShieldBroken": "蓄勢被打斷", "fx.ult.obliviaxLaugh": "空殼的笑聲", // 本作文案
  // 入口任務（規格 Quest_HuntedByObliviax 的 UI 字串；文字本作撰寫）
  "obliviax.quest.title": "被空殼盯上了", "obliviax.quest.desc": "在 {n} 次旅行內抵達區域首領或回到起點，否則空殼巡獵者會把你擄走。",
  "obliviax.quest.coming": "它來了。", "obliviax.warning": "有什麼東西正在追蹤你的足跡……",
};

const need = (p, fields) => fields.filter((f) => typeof p[f] !== "number").map((f) => `參數 ${f} 必須是數字`);
const obj = (p, fields) => fields.filter((k) => !p[k] || typeof p[k] !== "object").map((k) => `參數 ${k} 必須是物件`);
export const OBLIVIAX_MOVES = ["atk", "dashAtk", "turnAtk", "turretMode", "needleAtk", "artillery", "backStep", "shadowWalk", "chargeSequence", "laugh"];
const behaviors = {
  obliviaxHunter: {
    kinds: ["enemy"],
    validate: (p) => [
      ...need(p, ["hp", "radius", "speed", "ad", "ap", "skillChance", "spawnDaze", "shadowWalkCloseChance", "shadowWalkFarChance", "shadowWalkThresholdOffset"]),
      ...obj(p, ["moves", "death", "entry", "shadowWalkInterval"]),
      ...(p.moves ? OBLIVIAX_MOVES.filter((m) => !p.moves[m]).map((m) => `缺少招式 ${m}`) : []),
      ...(p.moves ? OBLIVIAX_MOVES.filter((m) => p.moves[m] && typeof p.moves[m].cooldown !== "number").map((m) => `招式 ${m} 缺少 cooldown`) : []),
    ],
  },
  obliviaxPhantom: { kinds: ["enemy"], validate: (p) => need(p, ["hp", "radius", "speed", "ad", "ap"]) },
};

const assets = [
  { contentId: "enemy.obliviax_hunter", event: "sprite", asset: { type: "sprite", painter: "obliviaxHunter" } },
  { contentId: "enemy.obliviax_phantom", event: "sprite", asset: { type: "sprite", painter: "obliviaxPhantom" } },
];

export default { definitions: [HUNTER, PHANTOM, ...ROOMS], locale, behaviors, assets };
