// 內容批次「heroes_more」（規格資料夾補齊，2026-11-27 夜）：三位角色 伊芮（hero.0001）、綴頁（hero.0002）、輕語（hero.0007）
// 的角色資料、普攻、迴避、被動與全部角色技能。格式見 src/content/batches/index.js 檔頭。
// 規格來源：game_spec_pack/portable/AURENA_*.md、BISMUTH_*.md、NACHIA_*.md（＋同名 json）、hero_loadouts.json、hero_attack_parameters.json、
//           catalogs/travelers.json（基礎屬性）、assets/by_type/*（數值）。顯示名稱用 portable 文件與 art/hero_briefs.json 的原創名稱。
// 處理器在 src/sim/batches/heroes_more.js（拆成 heroes_more_aurena／bismuth／nachia／summons／common.js）。
// 規約：傷害係數放 params.dmg；說明用 {dmg.x}／{p.x}／{pct.x} 佔位（docs/CONTENT_RULES.md）。「本作設計」＝規格沒寫、自己決定的地方。

const need = (fields) => (p) => fields.filter((f) => typeof p[f] !== "number" || !Number.isFinite(p[f])).map((f) => `參數 ${f} 必須是數字`);
const needDmg = (fields) => (p) => [...need(fields)(p), ...(p.dmg && typeof p.dmg === "object" ? [] : ["參數 dmg 必須是物件"])];

const LIGHT = { color: "#ffe6a8", style: "light" };
const COPPER = { color: "#e0a060", style: "light" };
const PAGE = { color: "#d5ba87", style: "light" };
const INK = { color: "#a48cff", style: "shadow" };
const MOSS = { color: "#b4e493", style: "light" };

const skill = (id, slot, behavior, sourceRef, icon, fx, params, extra = {}) => ({
  id: `skill.${id}`, kind: "skill", slot, behavior, nameKey: `skill.${id}.name`, descKey: `skill.${id}.desc`, sourceRef, icon, fx, params, ...extra,
});

const definitions = [
  // ═════════════ 角色 ═════════════
  {
    id: "hero.iren", kind: "hero", behavior: "duelist", nameKey: "hero.iren.name", sourceRef: "hero.0001",
    // catalogs/travelers.json Hero_Aurena：HP 220（+20%/級）、AD 28（+2）、AP 36（+2）、護甲 3（+1）、移速 5、半徑 0.4
    params: { maxHp: 220, attackDamage: 28, abilityPower: 36, armor: 3, critChance: 0, critMultiplier: 2, moveSpeed: 5.0, attackSpeed: 1.0, radius: 0.4 },
    growth: { maxHp: { pct: 20 }, attackDamage: { flat: 2 }, abilityPower: { flat: 2 }, armor: { flat: 1 } },
    refs: { basicAttack: "skill.iren_claw", movement: "skill.feather_step" },
    slots: { q: ["skill.warm_rift", "skill.copper_glint"], r: ["skill.pressing_pulse", "skill.echo_ring"], identity: ["skill.rending_claw", "skill.ring_feathers"] },
  },
  {
    id: "hero.leafstitch", kind: "hero", behavior: "duelist", nameKey: "hero.leafstitch.name", sourceRef: "hero.0002",
    // Hero_Bismuth：HP 170（+20%）、AD 26（+1）、AP 41（+1）、護甲 0、移速 4.7、半徑 0.3
    params: { maxHp: 170, attackDamage: 26, abilityPower: 41, armor: 0, critChance: 0, critMultiplier: 2, moveSpeed: 4.7, attackSpeed: 1.0, radius: 0.3 },
    growth: { maxHp: { pct: 20 }, attackDamage: { flat: 1 }, abilityPower: { flat: 1 } },
    refs: { basicAttack: "skill.page_stone", movement: "skill.page_sprint" },
    // 規格：Q、R 是同一組四個候選（各自選）。R 的順序本作設計：從第二項開始，讓預設配裝不是同一招兩次。
    slots: {
      q: ["skill.falling_pages", "skill.ember_ring", "skill.open_slash", "skill.dusk_rain"],
      r: ["skill.ember_ring", "skill.open_slash", "skill.dusk_rain", "skill.falling_pages"],
      identity: ["skill.prism_eyes"],
    },
  },
  {
    id: "hero.mosswhisper", kind: "hero", behavior: "duelist", nameKey: "hero.mosswhisper.name", sourceRef: "hero.0007",
    // Hero_Nachia：HP 190（+20%）、AD 33（+0）、AP 46（+2）、護甲 0、移速 5、半徑 0.46
    params: { maxHp: 190, attackDamage: 33, abilityPower: 46, armor: 0, critChance: 0, critMultiplier: 2, moveSpeed: 5.0, attackSpeed: 1.0, radius: 0.46 },
    growth: { maxHp: { pct: 20 }, abilityPower: { flat: 2 } },
    refs: { basicAttack: "skill.moss_staff", movement: "skill.leaf_waltz" },
    slots: { q: ["skill.leaf_hound_call", "skill.moon_pact_leap"], r: ["skill.grove_command", "skill.serpent_blessing"], identity: ["skill.pack_heart", "skill.life_circle"] },
  },

  // ═════════════ 伊芮 ═════════════
  // 普攻 attack.0001：冷卻 0.95、射程 3.1、通道 0.2（兩配置相同）；12 點前方半圓（暴擊配置是半徑 1.1 的整圓，本作簡化為同一半圓）
  skill("iren_claw", "basic", "meleeBasic", "attack.0001", { shape: "paw", hue: "#e9e0c4" }, { color: "#f6e6b8", style: "steel" },
    { cooldown: 0.95, range: 3.1, channel: 0.2, critChannel: 0.2, arcDeg: 180, mainRatio: 1, otherRatio: 0.5 }),
  // 羽刃 attack.0010（環羽啟用時替換普攻）：冷卻 0.95、通道 0.1、射程 6.5、初速 45、碰撞半徑 0.85
  skill("iren_feather", "basic", "rangedBasic", "attack.0010", { shape: "arrow", hue: "#e9e0c4" }, { color: "#f6f0de", style: "light" },
    { cooldown: 0.95, channel: 0.1, critChannel: 0.1, range: 6.5, endDistance: 8, speed: 45, critSpeed: 45, radius: 0.425, muzzle: 0.5, style: "feather", ratio: 1 }),
  // 羽步 skill.0068：冷卻 3.25、2 充能、點選 4（夾限）、速度 18、最短 2、線性、重置普攻
  skill("feather_step", "movement", "dodgeDash", "skill.0068", { shape: "wind", hue: "#f6f0de" }, { color: "#fffbe8", style: "light" },
    { distance: 4, minDistance: 2, speed: 18, ease: "linear", charges: 2, rechargeTime: 3.25, resetsBasic: true }),
  // 裂甲 skill.0026：每次攻擊效果 自療 0.16 AD（g×1.1）＋追加 0.68 AD 物理（g×1.2，proc 0.5×強度）；首領 bossAmp 1 並暴擊。
  //   低血增幅 clamp01((1−生命比例)/(1−maxAmpHpThreshold))，> 0.35 暴擊、×(1+maxAmp×比例)；正式 prefab threshold -100、maxAmp 0（保留配置，實際不生效）
  skill("rending_claw", "identity", "aurenaRendClaw", "skill.0026", { shape: "paw", hue: "#b78044" }, COPPER,
    { healAd: 0.16, healM: 1.1, bossAmp: 1, maxAmpHpThreshold: -100, maxAmp: 0, dmg: { claw: { ad: 0.68, m: 1.2, type: "physical", attackEffect: 0, proc: 0.5, chain: true } } }),
  // 環羽 skill.0023：0–6 羽、不衰減；技能 +2；有羽 Haste 20；同目標 0.05 秒；羽片 初速 5→100（加速 100）、0.9 AP、自療 0.135 AP（g×0.75）、友方治療 0.22 AP（g×0.75）
  skill("ring_feathers", "identity", "aurenaRingFeathers", "skill.0023", { shape: "star", hue: "#e9e0c4" }, LIGHT,
    {
      maxStacks: 6, stacksPerCast: 2, haste: 20, hitCooldown: 0.05, featherAttack: "skill.iren_feather",
      featherSpeed: 5, featherAccel: 100, featherMaxSpeed: 100, featherRadius: 0.25, selfHealAp: 0.135, selfHealM: 0.75, allyHealAp: 0.22, allyHealM: 0.75,
      dmg: { feather: { ap: 0.9, attackEffect: 0, proc: 1, chain: true } },
    }),
  // 暖裂 skill.0077：冷卻 0.25、65° 扇形半徑 6.336；1.1 AP 光（g×1.15）；自傷 (0.05+0.07×枯竭)×最大生命；單目標 +1 暴擊、多目標 proc 0.75；枯竭每層 +1 放大；枯竭最多 3、3.5 秒一次清空
  skill("warm_rift", "q", "aurenaWarmRift", "skill.0077", { shape: "flame", hue: "#ffe0a0" }, LIGHT,
    {
      cooldown: 0.25, channel: 0, radius: 6.336, arcDeg: 65, rangePerStack: 0.1, costBase: 0.05, costPerStack: 0.07, maxStacks: 3, witherTime: 3.5,
      singleAmp: 1, perStackAmp: 1, multiProc: 0.75, healAp: 0.275, healM: 1,
      dmg: { burst: { ap: 1.1, m: 1.15, element: "light", attackEffect: 0, proc: 1 } },
    }),
  // 銅芒 skill.0083：冷卻 4、通道 0.01；生命比例 > 0.08；自傷 8% 最大生命；3 發、間隔 0.0769；速度 40、碰撞半徑 0.85、長 14、穿透；0.95 AP
  skill("copper_glint", "q", "aurenaCopperGlint", "skill.0083", { shape: "arrow", hue: "#c88a4a" }, COPPER,
    {
      cooldown: 4, channel: 0.01, minHpRatio: 0.08, sacrifice: 0.08, shots: 3, interval: 0.0769, jitter: 0.5, speed: 40, radius: 0.85, length: 14,
      dmg: { shot: { ap: 0.95, attackEffect: 0, proc: 1 } },
      allyHealAp: 0.18, allyHealM: 0.75, // 命中友方時的治療（規格 Ai_Q_Reduction_Projectile healAmount；多人的隊友、友方召喚物）
    }),
  // 迫脈 skill.0098：冷卻 7.5、點選 3.5（夾限）；羽步速度 ×1.1；生命 < 60% 強化（冷卻縮減比率 0.25）；4 秒、1 次；擊退 1.5（0.35 秒）；1.25 AD；強化治療 0.67 AP（g×0.75）；bossAmp 1、lowAmp 1
  skill("pressing_pulse", "r", "aurenaPressingPulse", "skill.0098", { shape: "wind", hue: "#d8b070" }, COPPER,
    {
      cooldown: 7.5, range: 3.5, minDistance: 2, dashSpeed: 18, dashMul: 1.1, threshold: 0.6, cutRatio: 0.25, duration: 4, empowerCount: 1,
      knockback: 1.5, knockbackTime: 0.35, bossAmp: 1, lowAmp: 1, healAp: 0.67, healM: 0.75,
      dmg: { pulse: { ad: 1.25, type: "physical", attackEffect: 0, proc: 1, chain: true } },
    }),
  // 迴響圈 skill.0095（終極）：冷卻 100、通道 0.25、點選 12、半徑 5.5；15 次 × 0.4 秒、0.6 AP；bossAmp 2（首領權重 3）；每敵治療 0.175 AP
  skill("echo_ring", "r", "aurenaEchoRing", "skill.0095", { shape: "crown", hue: "#e0b878" }, COPPER,
    { cooldown: 50 /* 使用者調整：終極充能需求減半（規格 100） */, channel: 0.25, range: 12, radius: 5.5, ticks: 15, interval: 0.4, bossAmp: 2, healAp: 0.175, dmg: { tick: { ap: 0.6, attackEffect: 0, proc: 1 } } },
    { skillType: "ultimate" }),

  // ═════════════ 綴頁 ═════════════
  // 普攻 attack.0002：冷卻 1.1、通道 0.2、射程 5.5、初速 20（暴擊 30）、碰撞半徑 0.25、終點 8
  skill("page_stone", "basic", "rangedBasic", "attack.0002", { shape: "gem", hue: "#d2e0ec" }, { color: "#d2e0ec", style: "light" },
    { cooldown: 1.1, channel: 0.2, critChannel: 0.2, range: 5.5, endDistance: 8, speed: 20, critSpeed: 30, radius: 0.25, muzzle: 0.5, style: "pageStone", ratio: 1 }),
  // 疾頁行 skill.0072（St_M_Sprint）：冷卻 3.5、2 充能、點選 2.75（夾限）、速度 20、EaseInQuad、最短 2；位移本身不重置普攻（resetsBasic false），
  //   Se_M_Sprint 1 秒 速度 75、Haste 100（不衰減），狀態建立時重置普攻（處理器做）
  skill("page_sprint", "movement", "bismuthSprint", "skill.0072", { shape: "wind", hue: "#66649a" }, PAGE,
    { distance: 2.75, minDistance: 2, speed: 20, ease: "inQuad", charges: 2, rechargeTime: 3.5, resetsBasic: false, speedBonus: 75, hasteBonus: 100, buffTime: 1 }),
  // 稜瞳 skill.0031：Haste 10+10L；查詢半徑＝普攻射程+2；稜彈 鎖定、速度 60、半徑 0.25；追加 0.7 AP 魔法（proc 1，不繼承暴擊）
  skill("prism_eyes", "identity", "bismuthPrismEyes", "skill.0031", { shape: "eye", hue: "#d5ba87" }, PAGE,
    { hasteBase: 10, hastePerLevel: 10, extraRange: 2, shotSpeed: 60, shotRadius: 0.25, dmg: { bonus: { ap: 0.7, attackEffect: 0, proc: 1, chain: true } } }),
  // 落頁 skill.0088（St_QR_Innocence）：冷卻 7；發數 roundEven(2.51+0.4L)≤8；索敵 11；0.4 秒內射完；散射 ×2；點投射物 初速 5→50（加速 50）；爆炸 r2.5、1.08 AP 光（g×0.4）、緩速 60 1 秒
  skill("falling_pages", "q", "bismuthFallingPages", "skill.0088", { shape: "book", hue: "#ffe8b0" }, LIGHT,
    {
      cooldown: 7, countBase: 2.51, countPerLevel: 0.4, maxCount: 8, targetRange: 11, window: 0.4, scatter: 2, shotSpeed: 5, shotAccel: 50, shotMaxSpeed: 50,
      radius: 2.5, slowAmount: 60, slowTime: 1, dmg: { blast: { ap: 1.08, m: 0.4, element: "light", attackEffect: 0, proc: 1 } },
    }),
  // 燼環 skill.0087（St_QR_InfernalTales）：冷卻 5；環 內 4／外 5.5，跟著英雄；30 次 × 0.1 秒；同目標 200 ms；0.7 AP 火焰、proc 0.375。
  //   同目標間隔照規格 bookRingStamp（處理器 ringStamp）。grow＞0 可讓前幾次判定由內向外擴張（目前 0＝照規格固定空心環）
  skill("ember_ring", "q", "bismuthEmberRing", "skill.0087", { shape: "flame", hue: "#ff9a4a" }, { color: "#ff9a4a", style: "fire" },
    { cooldown: 5, inner: 4, outer: 5.5, ticks: 30, interval: 0.1, hitCooldown: 0.2, grow: 0 /* 規格：固定空心環（內 4～外 5.5），貼身的敵人打不到 */, dmg: { ring: { ap: 0.7, element: "fire", attackEffect: 0, proc: 0.375 } } }),
  // 開卷斬 skill.0089（St_QR_ValiantHeart）：冷卻 4.5、2 充能；索敵 6.5；等 0.1 秒；矩形 長 4.5、寬 2.5、中心偏移 2.25；2.4 AD 物理；擊退 1.25（0.25 秒）；首個命中 速度 13+2L 1 秒
  skill("open_slash", "q", "bismuthOpenSlash", "skill.0089", { shape: "blade", hue: "#c49863" }, { color: "#e8c890", style: "steel" },
    {
      cooldown: 4.5, charges: 2, targetRange: 6.5, bookRange: 10, bookClamp: 2, delay: 0.1, length: 4.5, width: 2.5, knockback: 1.25, knockbackTime: 0.25,
      speedBase: 13, speedPerLevel: 2, speedTime: 1, dmg: { slash: { ad: 2.4, type: "physical", attackEffect: 0, proc: 1 } },
    }),
  // 暮雨 skill.0086（St_QR_DistortedMind）：冷卻 8；蓄力 1 秒滿、1.5 秒自動結束、自身緩速 15；發數上限 min(roundEven(3+0.6667L),12)；
  //   0.25 秒後索敵 13；單位球散射；每點間隔 0.1；落點 r1、0.1 秒後 1.7 AD 暗屬性、proc 1。放開按鍵＝模擬收到再按一次（輸入層 src/input/input.js 在放開時送出）
  skill("dusk_rain", "q", "bismuthDuskRain", "skill.0086", { shape: "orb", hue: "#8a70d0" }, INK,
    {
      cooldown: 8, chargeFull: 1, chargeMax: 1.5, selfSlow: 15, countBase: 3, countPerLevel: 0.6667, countCap: 12, startDelay: 0.25, targetRange: 13,
      scatter: 1, gap: 0.1, hitDelay: 0.1, radius: 1, dmg: { drop: { ad: 1.7, type: "physical", element: "dark", attackEffect: 0, proc: 1 } },
    }),

  // ═════════════ 輕語 ═════════════
  // 普攻 attack.0007：冷卻 1、通道 0.35、射程 6、初速 80（暴擊 120）、碰撞半徑 0.25、終點 8
  skill("moss_staff", "basic", "rangedBasic", "attack.0007", { shape: "leaf", hue: "#b4c493" }, MOSS,
    { cooldown: 1, channel: 0.35, critChannel: 0.35, range: 6, endDistance: 8, speed: 80, critSpeed: 120, radius: 0.25, muzzle: 0.5, style: "mossMote", ratio: 1 }),
  // 葉旋步 skill.0066：冷卻 3.7、2 充能、點選 5（夾限）、速度 25、最短 2、線性、重置普攻；結束時 r4 增益圈：護盾 8% 最大生命、Haste 15，3 秒，召喚物 ×2，基礎不含自己
  skill("leaf_waltz", "movement", "nachiaLeafWaltz", "skill.0066", { shape: "leaf", hue: "#92e0c0" }, MOSS,
    { distance: 5, minDistance: 2, speed: 25, ease: "linear", charges: 2, rechargeTime: 3.7, resetsBasic: true, buffRadius: 4, buffTime: 3, shieldRatio: 0.08, haste: 15, summonMul: 2 }),
  // 群心 skill.0029：結契 10 秒、每目標新建間隔 0.25 秒；爆發 r2、延遲 0.15、1.4 AP 光（g×1.35）× 攻擊效果強度
  skill("pack_heart", "identity", "nachiaPackHeart", "skill.0029", { shape: "heart", hue: "#f4daac" }, MOSS,
    { bondTime: 10, bondGap: 0.25, burstDelay: 0.15, burstRadius: 2, dmg: { burst: { ap: 1.4, m: 1.35, element: "light", attackEffect: 0, proc: 1, chain: true } } }),
  // 生息環 skill.0024：分享比例 0.35+0.15L；攻擊效果 → 召喚物治療 (0.02+0.01L) 最大生命、延長 0.2+0.1L 秒
  skill("life_circle", "identity", "nachiaLifeCircle", "skill.0024", { shape: "leaf", hue: "#6b8d60" }, MOSS,
    { shareBase: 0.35, sharePerLevel: 0.15, healBase: 0.02, healPerLevel: 0.01, addBase: 0.2, addPerLevel: 0.1 }),
  // 葉犬令 skill.0085：冷卻 9、2 充能、通道 0.1、點選 14；落點 延遲 0.05、r2、2 AP、擊飛 0.7、暈眩 0.4；最多 5 隻。
  //   葉犬：生命 140、移速 8、護甲 23+7L、25 秒；普攻 冷卻 1、通道 0.3（＋傷害延遲 0.05）、射程 1.5、矩形 1.75×2（中心 1.25）、0.6 AP（g×0.7）
  skill("leaf_hound_call", "q", "nachiaLeafHoundCall", "skill.0085", { shape: "paw", hue: "#9ad070" }, MOSS,
    {
      cooldown: 9, charges: 2, channel: 0.1, range: 14, maxCount: 5, landDelay: 0.05, landRadius: 2, knockup: 0.7, landStun: 0.4,
      houndHp: 140, houndArmorBase: 23, houndArmorPerLevel: 7, houndSpeed: 8, houndRadius: 0.5, houndLife: 25,
      biteCooldown: 1, biteChannel: 0.35, biteRange: 1.5, biteLength: 2, biteWidth: 1.75, biteOffset: 1.25,
      dmg: { land: { ap: 2, attackEffect: 0, proc: 1 }, bite: { ap: 0.6, m: 0.7, attackEffect: 0, proc: 1 } },
    }),
  // 月契躍 skill.0082：配置 0 冷卻 11、點選 12（夾限）；配置 1 重生冷卻 15。月獸 生命 350、移速 6.6、護甲 20+20L、半徑 0.7、無時限；
  //   普攻 冷卻 1、通道 0.1（＋0.05）、射程 2.5、矩形 2×3.3（中心 1.5）、1.3 AP（g×1.4）、召喚者攻擊效果 0.5；每次出手 冷卻 −1 秒。
  //   跳躍 準備 0.2、時長 clamp(距離/15, 0.3, 0.6)、EaseOutQuad；落地 硬直 0.3、r8 找目標、5 幀後建立落地實例（延遲 0.05）r3.3、2 AP、擊退 1.25、暈眩 0.5、
  //   每命中治療月獸 (0.07+0.01L) 最大生命。技能等級改變時月獸重建（護甲依新等級）
  skill("moon_pact_leap", "q", "nachiaMoonPact", "skill.0082", { shape: "paw", hue: "#c8d4e0" }, { color: "#c8e0ff", style: "light" }, // 月光不是冰：style 原本是 frost，沒有配方的階段會放雪花（使用者指示 2026-12-03）
    {
      cooldown: 11, respawnCooldown: 15, range: 12, leapSpeed: 15, leapMin: 0.3, leapMax: 0.6, leapPrep: 0.2, landStagger: 0.3, aggroRadius: 8,
      landDelay: 0.05, landRadius: 3.3, landKnockback: 1.25, landStun: 0.5, landHealBase: 0.07, landHealPerLevel: 0.01,
      fenrirHp: 350, fenrirArmorBase: 20, fenrirArmorPerLevel: 20, fenrirSpeed: 6.6, fenrirRadius: 0.7,
      clawCooldown: 1, clawChannel: 0.15, clawRange: 2.5, clawLength: 3.3, clawWidth: 2, clawOffset: 1.5, cutPerAttack: 1,
      dmg: { land: { ap: 2, attackEffect: 0, proc: 1 }, claw: { ap: 1.3, m: 1.4, attackEffect: 0.5, proc: 1 } },
    }),
  // 林息令 skill.0108：冷卻 8、點選 20（夾限）；施放點 r3 找最近敵人；增益 3 秒 Haste 12+6L；指令投射物 初速 30→60（加速 100）。指令持續秒數本作設計（集中 5、移動 3）
  skill("grove_command", "r", "nachiaGroveCommand", "skill.0108", { shape: "leaf", hue: "#e8f0b0" }, MOSS,
    { cooldown: 8, range: 20, searchRadius: 3, hasteBase: 12, hastePerLevel: 6, buffTime: 3, focusTime: 5, moveTime: 3, markSpeed: 30, markAccel: 100, markMaxSpeed: 60 }),
  // 蛇紋祝禱 skill.0118（終極）：冷卻 80、射程 13；自施放時 r10 內最近的非自身友方為第二目標；12 秒 護甲 50+5L、Haste 20+5L、召喚物回復 25%；
  //   攻擊效果 → 追蹤彈 初速 30→90（加速 90）、半徑 0.25、暈眩 0.5×強度、1 AP×強度、治療受益者 (0.02+0.005L) 最大生命×強度。選目標的游標半徑本作設計（1.5）
  skill("serpent_blessing", "r", "nachiaSerpentBlessing", "skill.0118", { shape: "crown", hue: "#4a8a5a" }, { color: "#6ad08a", style: "light" },
    {
      cooldown: 40 /* 使用者調整：終極充能需求減半（規格 80） */, range: 13, pickRadius: 1.5, secondRadius: 10, duration: 12, armorBase: 50, armorPerLevel: 5, hasteBase: 20, hastePerLevel: 5, summonHeal: 0.25,
      boltSpeed: 30, boltAccel: 90, boltMaxSpeed: 90, boltRadius: 0.25, boltStun: 0.5, boltHealBase: 0.02, boltHealPerLevel: 0.005,
      dmg: { bolt: { ap: 1, attackEffect: 0, proc: 1, chain: true } },
    },
    { skillType: "ultimate" }),
];

const locale = {
  // ---- 角色（名稱：art/hero_briefs.json；稱號本作命名）----
  "hero.iren.name": "伊芮", "hero.iren.title": "銅翼療者",
  "hero.leafstitch.name": "綴頁", "hero.leafstitch.title": "懸書旅人",
  "hero.mosswhisper.name": "輕語", "hero.mosswhisper.title": "林伴召者",
  // ---- 伊芮 ----
  "skill.iren_claw.name": "銅翼爪", // 本作命名
  "skill.iren_claw.desc": "前臂翼片向前半圓揮出（{p.range} 格）：主目標 1 AD 物理（{dmg.basic}），其他目標一半。",
  "skill.iren_feather.name": "羽刃", // 本作命名
  "skill.iren_feather.desc": "（羽翼環繞啟用時的普攻）射出一片羽刃：1 AD 物理（{dmg.basic}）。射程 {p.range} 格。",
  "skill.feather_step.name": "羽步",
  "skill.feather_step.desc": "朝移動方向輕掠 {p.distance} 格（最短 {p.minDistance}），途中不受碰撞（敵人的攻擊與投射物會穿過你，身上的燃燒、流血照樣扣血），並重置普攻。{p.charges} 充能、每 {p.rechargeTime} 秒補 1。",
  "skill.rending_claw.name": "嗜血利爪",
  "skill.rending_claw.desc": "每次攻擊效果命中（依強度）：回復 {p.healAd} AD 生命，並對目標追加 {dmg.claw}。對首領兩者 +{pct.bossAmp} 並標記暴擊。",
  "skill.ring_feathers.name": "羽翼環繞",
  "skill.ring_feathers.desc": "身邊環繞最多 {p.maxStacks} 片羽；每次施放技能或迴避 +{p.stacksPerCast} 片。有羽時 Haste +{p.haste}，普攻改為射出羽刃。每次攻擊效果命中都射出一片追蹤羽：{dmg.feather}，命中後你回復 {p.selfHealAp} AP；你治療未滿血的友方時，也送出一片羽為其回復 {p.allyHealAp} AP。",
  "skill.warm_rift.name": "燃血暖光",
  "skill.warm_rift.desc": "付出 {pct.costBase}＋{pct.costPerStack}×枯竭層數 的最大生命（生命要高於代價），朝前方 {p.arcDeg}° 扇形（{p.radius} 格，每層枯竭範圍 +{pct.rangePerStack}）推出暖光：{dmg.burst}，扇形裡的友方回復 {p.healAp} AP。只打到一個目標時 +{pct.singleAmp} 並暴擊；已有枯竭時再 +{pct.perStackAmp}×層數 並暴擊。施放後枯竭 +1（最多 {p.maxStacks} 層，{p.witherTime} 秒後清空）。冷卻 {p.cooldown} 秒。",
  "skill.copper_glint.name": "銅羽連射",
  "skill.copper_glint.desc": "生命高於 {pct.minHpRatio} 才能施放：付出 {pct.sacrifice} 最大生命，朝游標連射 {p.shots} 發穿透的銅羽連射（{p.length} 格）：每發 {dmg.shot}；穿過友方時為其回復 {p.allyHealAp} AP。射擊期間暫停普攻。冷卻 {p.cooldown} 秒。",
  "skill.pressing_pulse.name": "絕境衝擊",
  "skill.pressing_pulse.desc": "以羽步衝向點選位置（{p.range} 格內），重置普攻並給一次必定暴擊。{p.duration} 秒內下一次普攻命中時擊退目標並追加 {dmg.pulse}（首領 +{pct.bossAmp} 並暴擊）。生命低於 {pct.threshold}（施放時再放寬 2%）時強化：本招冷卻 −{pct.cutRatio}，追加傷害 +{pct.lowAmp} 並暴擊，且回復 {p.healAp} AP 生命。冷卻 {p.cooldown} 秒。",
  "skill.echo_ring.name": "迴響法陣",
  "skill.echo_ring.desc": "終極。點選 {p.range} 格內展開半徑 {p.radius} 的迴響法陣，{p.ticks} 次 × 每 {p.interval} 秒造成 {dmg.tick}（首領 ×3 並暴擊）。每次依圈內敵人數（首領算 3）治療圈內的你與友方 {p.healAp} AP×人數。迴響法陣持續期間不充能。",
  // ---- 綴頁 ----
  "skill.page_stone.name": "稜石彈", // 本作命名
  "skill.page_stone.desc": "書頁送出一顆稜石：1 AD 物理（{dmg.basic}）。射程 {p.range} 格。裝備「自動瞄準」時改為自動施放。",
  "skill.page_sprint.name": "書頁衝刺", // 本作命名
  "skill.page_sprint.desc": "向前加速衝刺 {p.distance} 格（最短 {p.minDistance}），之後 {p.buffTime} 秒移速 +{p.speedBonus}%、Haste +{p.hasteBonus}，並重置普攻。{p.charges} 充能、每 {p.rechargeTime} 秒補 1。",
  "skill.prism_eyes.name": "自動瞄準",
  "skill.prism_eyes.desc": "Haste +{p.hasteBase}＋{p.hastePerLevel}/級。普攻改為自動：普攻就緒且射程 +{p.extraRange} 格內有敵人時，書本自動射出鎖定的稜彈（普攻傷害），命中再追加 {dmg.bonus}。施放 Q／R 會花掉一次普攻。",
  "skill.falling_pages.name": "書頁轟炸",
  "skill.falling_pages.desc": "對 {p.targetRange} 格內的敵人輪流投下光頁（發數 {p.countBase}＋{p.countPerLevel}×等級 取整，最多 {p.maxCount}；沒有敵人時落在游標處）：每頁落點 {p.radius} 格爆炸 {dmg.blast}，緩速 {p.slowAmount}% {p.slowTime} 秒。冷卻 {p.cooldown} 秒。",
  "skill.ember_ring.name": "灼熱火環",
  "skill.ember_ring.desc": "以自己為中心展開跟著你的灼熱火環（內緣 {p.inner}、外緣 {p.outer} 格；環內的空區打不到）持續 {p.ticks} 次判定 × {p.interval} 秒，環上的敵人每 {p.hitCooldown} 秒受到 {dmg.ring}。冷卻 {p.cooldown} 秒（環存在時不計）。",
  "skill.open_slash.name": "開卷斬",
  "skill.open_slash.desc": "書頁朝 {p.targetRange} 格內最近的敵人（沒有就朝游標）展開斬面：{p.delay} 秒後前方 {p.length}×{p.width} 格 {dmg.slash}，擊退。第一個命中使你移速 +{p.speedBase}%＋{p.speedPerLevel}%/級 {p.speedTime} 秒。{p.charges} 充能、冷卻 {p.cooldown} 秒。",
  "skill.dusk_rain.name": "蓄力墨雨",
  "skill.dusk_rain.desc": "按住蓄力（可移動、自身緩速 {p.selfSlow}%；{p.chargeFull} 秒蓄滿、{p.chargeMax} 秒自動放出），放開放出。蓄越久墨點越多（1 到 {p.countBase}＋{p.countPerLevel}×等級 發）：{p.startDelay} 秒後輪流落在 {p.targetRange} 格內的敵人身上，每點 {p.radius} 格 {dmg.drop}。冷卻 {p.cooldown} 秒。",
  // ---- 輕語 ----
  "skill.moss_staff.name": "苔光杖", // 本作命名
  "skill.moss_staff.desc": "杖頭送出一團苔光：1 AD 物理（{dmg.basic}）。射程 {p.range} 格。",
  "skill.leaf_waltz.name": "葉旋步",
  "skill.leaf_waltz.desc": "迴避 {p.distance} 格並重置普攻。結束時 {p.buffRadius} 格內的友方得到 {p.buffTime} 秒護盾（最大生命 {pct.shieldRatio}）與 Haste +{p.haste}，召喚物兩項都 ×{p.summonMul}。{p.charges} 充能、每 {p.rechargeTime} 秒補 1。",
  "skill.pack_heart.name": "結契爆發",
  "skill.pack_heart.desc": "你治療、護盾或增益友方（含自己）時，對方結契 {p.bondTime} 秒。結契者的普攻類攻擊效果命中時消耗結契，在目標處 {p.burstDelay} 秒後爆發（{p.burstRadius} 格）：{dmg.burst}（依攻擊效果強度）。",
  "skill.life_circle.name": "召喚共生",
  "skill.life_circle.desc": "召喚物分享你 {pct.shareBase}＋{pct.sharePerLevel}/級 的額外攻速、額外移速與護甲。你每次普攻類攻擊效果命中時，所有召喚物回復 {pct.healBase}＋{pct.healPerLevel}/級 最大生命，有時限的召喚物延長 {p.addBase}＋{p.addPerLevel}/級 秒。",
  "skill.leaf_hound_call.name": "召喚葉犬",
  "skill.leaf_hound_call.desc": "點選 {p.range} 格內召喚葉犬：落地 {p.landRadius} 格 {dmg.land}，擊飛並暈眩 {p.landStun} 秒。葉犬（生命 {p.houndHp}、護甲 {p.houndArmorBase}＋{p.houndArmorPerLevel}/級、存在 {p.houndLife} 秒）追咬附近敵人：每咬 {dmg.bite}。最多 {p.maxCount} 隻（超過時最舊的消失）。{p.charges} 充能、冷卻 {p.cooldown} 秒。",
  "skill.moon_pact_leap.name": "月狼飛撲",
  "skill.moon_pact_leap.desc": "裝備時召喚月獸（生命 {p.fenrirHp}、護甲 {p.fenrirArmorBase}＋{p.fenrirArmorPerLevel}/級、不限時）追咬敵人：每擊 {dmg.claw}，每次出手使本技能冷卻 −{p.cutPerAttack} 秒；月獸倒下後 {p.respawnCooldown} 秒重生。施放：月獸躍向點選位置（{p.range} 格內），落地 {p.landRadius} 格 {dmg.land}、擊退並暈眩 {p.landStun} 秒，每命中一個敵人回復月獸 {pct.landHealBase}＋{pct.landHealPerLevel}/級 最大生命。冷卻 {p.cooldown} 秒。",
  "skill.grove_command.name": "集火號令",
  "skill.grove_command.desc": "點選 {p.range} 格內下令：{p.searchRadius} 格內有敵人時所有召喚物集中攻擊它，否則移動到該處。你與召喚物 {p.buffTime} 秒 Haste +{p.hasteBase}＋{p.hastePerLevel}/級。冷卻 {p.cooldown} 秒。",
  "skill.serpent_blessing.name": "蛇紋祝禱",
  "skill.serpent_blessing.desc": "終極。祝福游標處的召喚物或隊友（沒有就祝福自己，並分給 {p.secondRadius} 格內最近的召喚物或隊友；祝福別人時自己也得到）{p.duration} 秒：護甲 +{p.armorBase}＋{p.armorPerLevel}/級、Haste +{p.hasteBase}＋{p.hastePerLevel}/級，召喚物立即回復 {pct.summonHeal} 生命。受祝福者每次普攻類攻擊效果命中都射出蛇紋彈：{dmg.bolt}（依強度）並暈眩 {p.boltStun} 秒，再為受祝福者回復 {pct.boltHealBase}＋{pct.boltHealPerLevel}/級 最大生命。祝福期間不充能。",
};

const behaviors = {
  // 伊芮
  aurenaRendClaw: { kinds: ["skill"], validate: needDmg(["healAd", "bossAmp"]) },
  aurenaRingFeathers: { kinds: ["skill"], validate: needDmg(["maxStacks", "stacksPerCast", "haste", "hitCooldown"]) },
  aurenaWarmRift: { kinds: ["skill"], validate: needDmg(["cooldown", "radius", "arcDeg", "costBase", "costPerStack"]) },
  aurenaCopperGlint: { kinds: ["skill"], validate: needDmg(["cooldown", "shots", "interval", "speed", "length"]) },
  aurenaPressingPulse: { kinds: ["skill"], validate: needDmg(["cooldown", "range", "duration", "threshold"]) },
  aurenaEchoRing: { kinds: ["skill"], validate: needDmg(["cooldown", "radius", "ticks", "interval"]) },
  // 綴頁
  bismuthPrismEyes: { kinds: ["skill"], validate: needDmg(["hasteBase", "extraRange", "shotSpeed"]) },
  bismuthSprint: { kinds: ["skill"], validate: need(["distance", "speed", "charges", "rechargeTime", "buffTime"]) },
  bismuthFallingPages: { kinds: ["skill"], validate: needDmg(["cooldown", "countBase", "maxCount", "radius"]) },
  bismuthEmberRing: { kinds: ["skill"], validate: needDmg(["cooldown", "inner", "outer", "ticks", "interval"]) },
  bismuthOpenSlash: { kinds: ["skill"], validate: needDmg(["cooldown", "length", "width", "delay"]) },
  bismuthDuskRain: { kinds: ["skill"], validate: needDmg(["cooldown", "chargeFull", "chargeMax", "countBase", "countCap"]) },
  // 輕語
  nachiaLeafWaltz: { kinds: ["skill"], validate: need(["distance", "speed", "charges", "rechargeTime", "buffRadius"]) },
  nachiaPackHeart: { kinds: ["skill"], validate: needDmg(["bondTime", "burstRadius"]) },
  nachiaLifeCircle: { kinds: ["skill"], validate: need(["shareBase", "healBase", "addBase"]) },
  nachiaLeafHoundCall: { kinds: ["skill"], validate: needDmg(["cooldown", "range", "maxCount", "houndHp", "houndLife"]) },
  nachiaMoonPact: { kinds: ["skill"], validate: needDmg(["cooldown", "respawnCooldown", "range", "fenrirHp"]) },
  nachiaGroveCommand: { kinds: ["skill"], validate: need(["cooldown", "range", "searchRadius", "buffTime"]) },
  nachiaSerpentBlessing: { kinds: ["skill"], validate: needDmg(["cooldown", "duration", "armorBase", "hasteBase"]) },
};

// 特效配方（依名稱與說明挑 pixelfx；規則見 docs/CONTENT_RULES.md「特效配方」）
import { onBuff, selfOnly, orbitAura, ringAura } from "../buff_fx.js"; // 持續型增益的身上特效零件
const e = (fx, o = {}) => ({ fx, ...o });
const fx = {
  // 伊芮
  "skill.rending_claw": { strike: [e("melee/claw-swipe", { turn: true, speed: 1.6 })] }, // 裂甲：爪擊追加
  "skill.ring_feathers": { stack: [e("holy/halo", { at: "hero", follow: true, speed: 2.2, life: 0.6, light: 0.15 })] /* 原本 arcane-missiles 永遠往右飛 8.5 格（稽核 C0） */, proc: [e("holy/heal", { speed: 1.6 })], proj: [e("projectiles/arrow", { turn: true, light: 0.35 })], hit: [] }, // 環羽：追蹤羽（羽箭；原本 magic-missile 是自己會飛的整段動畫、跟判定對不上，2026-12-04 換掉）
  "skill.warm_rift": { cast: [], stack: [], strike: [e("holy/sunburst", { at: "mid", fit: true, k: 0.6, speed: 1.8, light: 0.3 })] }, // 暖裂：暖光扇
  "skill.copper_glint": { cast: [], proj: [e("projectiles/laser-bolt", { turn: true })], hit: [e("impacts/ricochet", { speed: 1.5 })] }, // 銅芒：三連飛芒
  "skill.pressing_pulse": { dash: [e("holy/feather-burst", { at: "hero", speed: 1.6 })], buff: [], strike: [e("holy/feather-burst", { speed: 1.8, life: 0.8 }), e("impacts/hit-spark")] }, // 迫脈：羽步＋強化一擊
  "skill.echo_ring": { cast: [], zone: [e("arcane/rune-circle", { fit: true, once: 6, light: 0.2 })], strike: [] }, // 迴響圈：淡銅外環
  // 綴頁
  "skill.prism_eyes": { cast: [], proj: [e("projectiles/energy-disc", { turn: true, opts: { size: 3 } })], hit: [e("lightning/zap-hit", { speed: 1.6 })] }, // 稜瞳：稜彈
  // 落頁：淡金光頁從英雄飛到落點（旋轉的光片）→ 到點時（傷害那一刻）光頁散開成羽片＋小火花。
  //   2026-11-30 使用者指示：不要從天而降的雷擊（holy/smite 在傷害後 0.3 秒才落下），要「丟出去、飛過去」的東西；arcane-orb 沒有 size 選項、太小看不出來。
  "skill.falling_pages": { cast: [], proj: [e("projectiles/energy-disc", { light: 0.45, opts: { size: 6, teeth: 4 } })], strike: [e("holy/feather-burst", { speed: 1.4, light: 0.35, opts: { glow: "#ffe6a8" } }), e("impacts/hit-spark", { speed: 1.4, light: 0.3, opts: { height: 14 } })] },
  "skill.ember_ring": { zone: [e("fire/fire-ring", { at: "hero", follow: true, fit: true, k: 0.95, skip: 0.5, speed: 1.1, life: 0.85, light: 0.3 })], strike: [] }, // 燼環：繞身火環——每 0.5 秒（zone 事件）重播一次、跳過擴張的開頭，前後疊著覆蓋整段 3 秒（使用者 2026-12-04）
  "skill.open_slash": { cast: [], strike: [e("custom/crescent-slash", { at: "start", aim: true, fit: true, k: 0.95, light: 0.4, color: "#f2e2b8", opts: { halfArc: 0.5, width: 14 } }), e("impacts/hit-spark", { at: "tip", speed: 1.5, light: 0.3, color: "#fff0c8", opts: { height: 14 } })] }, // 開卷斬：從書本往前掃出一道書頁色的新月刀光（長度＝矩形 4.5 格，前緣寬約 4 格；原本 spear-sweep 沒縮放、一段畫在身後，使用者 2026-12-04）
  "skill.dusk_rain": { charge: [e("arcane/spell-charge", { at: "hero", follow: true, life: 1.2 })], release: [], zone: [e("shadow/hex-sigil", { fit: true, dy: 29, once: 0.2, perSpot: true, layer: "back" })] /* dy：符環原本浮在原點上方，照判定（半徑 1 格）縮小後往下補，圓心才會在落點上 */, strike: [e("water/ripples", { speed: 1.5 })] }, // 暮雨：墨點落下（落點預兆）＋地面墨圈
  // 輕語
  "skill.pack_heart": { stack: [], mark: [], strike: [e("explosions/plasma-explosion", { speed: 1.6, light: 0.3 })] }, // 群心：暖白爆發圈
  "skill.life_circle": {}, // 生息環：只有治療事件（由舊事件處理）
  "skill.leaf_hound_call": { cast: [], zone: [e("nature/leaf-storm", { once: 0.5, fit: true })], strike: [e("melee/claw-swipe", { at: "tip", turn: true, speed: 1.4, light: 0.25 })], "strike.rect": [e("melee/uppercut", { at: "mid", turn: true, speed: 1.6 })] }, // 葉犬令：落地＋葉犬撲咬
  "skill.moon_pact_leap": { cast: [], zone: [e("water/ripples", { once: 0.5 })], "strike.big": [e("explosions/dirt-explosion", { speed: 1.6, light: 0.2 }), e("impacts/ground-slam", { fit: true, speed: 1.6, light: 0.3 })], "strike.spin": [e("custom/crescent-slash", { at: "entity", follow: "entity", aim: true, fit: true, k: 1.05, evOpts: ["squash"], light: 0.25, color: "#b8d8ff", opts: { halfArc: Math.PI, claws: 3, twin: true, twinSame: true, twinDelay: 0.18 } }), e("impacts/hit-spark", { at: "entity", speed: 1.4, light: 0.3, color: "#e0f0ff", opts: { height: 16 } })], "strike.rect": [e("custom/claw-rake", { at: "start", turn: true, fit: true, light: 0.35 })] }, // 月契躍：落地的震波照實際半徑 3.3 格；狼人的爪擊＝三道爪痕耙過實際的矩形判定（長 3.3 × 寬 2；原本是地上長荊棘＋固定大小的側視爪痕，跟打擊範圍對不起來，使用者 2026-12-03）；星座「迴斬契」（不跳）＝月獸原地轉兩圈的三道爪痕（strike.spin，使用者 2026-12-04）
  // 林息令：Haste 期間三顆葉色光點繞身（使用者指示 2026-12-03：持續型增益期間身上要有特效；召喚物位置也會發 buff 事件，英雄身上只會有一份）
  "skill.grove_command": { proj: [e("nature/vine-whip", { turn: true })], mark: [], zone: [], buff: [...orbitAura(onBuff("groveCommand"), { count: 3, speed: 1.3 })] }, // 林息令：指令光路
  // 蛇紋祝禱：受祝福的是英雄自己時，整段期間腳下蛇綠虛線環＋兩顆光點繞身（使用者指示 2026-12-03：持續型增益期間身上要有特效；祝福召喚物的那次事件不會畫在英雄身上）
  "skill.serpent_blessing": { buff: [e("critters/snake", { speed: 1.5, life: 0.9 }), ...ringAura(selfOnly(onBuff("serpentBlessing")), { radius: 13 }), ...orbitAura(selfOnly(onBuff("serpentBlessing")), { count: 2, speed: 0.9 })], proj: [e("projectiles/laser-bolt", { turn: true })] /* 原本 life-steal 當彈體：血球從前方 6.5 格外飛回（稽核 C0） */, hit: [e("nature/acid-splash", { speed: 1.6 })] }, // 蛇紋祝禱：蛇紋環與追擊彈
};

export default {
  definitions, // 技能／精華／角色資料（同 skills.js、essences.js、heroes.js 的格式）
  locale, // 玩家可見文字（zh-TW），鍵同 locale.js
  behaviors, // 行為驗證（同 behaviors.js 的格式）
  fx, // 技能特效配方（同 skill_fx_recipes.js 的 SKILL_FX；精華用 ESSENCE_FX 格式放 essenceFx）
  essenceFx: {},
};
