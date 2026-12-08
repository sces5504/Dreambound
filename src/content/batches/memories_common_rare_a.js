// 內容批次「memories_common_rare_a」（規格資料夾補齊，2026-11-27 夜）。格式見 src/content/batches/index.js 檔頭。
// 掉落記憶（slot "any"）：規格 St_C_BeamOfLight … St_R_Inspire，共 23 個。處理器在 src/sim/batches/memories_common_rare_a_*.js。
// 數值照規格 assets/by_type/Ai_*／Se_*／Sum_*.json 的 ScalingValue：apFactor→ap、adFactor→ad、addedHpFactor→bonusHp、scalingMultiplier→m。
// 名稱：常見 9 個用規格包 portable（COMMON_LIGHT_AND_DARK／COMMON_TRAIL_BLEED／COMMON_ICE／COMMON_MELEE_GUARD／COMMON_RANGED_SUPPORT）的原創名；
// 影行與稀有 13 個規格包沒有原創名，為本作命名。規格沒寫的數值標「假設」。

import { onState, ringAura, glintAura, riseAura, heldFx } from "../buff_fx.js"; // 持續型增益的身上特效零件
const e = (fx, o = {}) => ({ fx, ...o });
const any = (id, behavior, rarity, sourceRef, icon, fx, params, extra = {}) => ({
  id: `skill.${id}`, kind: "skill", slot: "any", rarity, behavior, nameKey: `skill.${id}.name`, descKey: `skill.${id}.desc`, sourceRef, icon, fx, params, ...extra,
});

const definitions = [
  // ---------------------------------------------------------------- 常見
  any("beam_of_light", "beamOfLight", "common", "skill.0002", { shape: "star", hue: "#ffe9a0" }, { color: "#ffe9a0", style: "light" }, {
    cooldown: 10, channel: 0.15, range: 6.75, retargetRadius: 8, uncancellable: 0.5, maxDistance: 14, tickInterval: 0.15, ticks: 12, ticksM: 0.2,
    dmg: { tick: { ap: 0.76, m: 0.4, element: "light", attackEffect: 0, proc: 0.45 } }, healAp: 0.11, healM: 0.3,
  }),
  any("corrosive_trail", "corrosiveTrail", "common", "skill.0003", { shape: "leaf", hue: "#9ad86a" }, { color: "#a8e070", style: "shadow" }, {
    cooldown: 10, duration: 4, speedBase: 12, speedPerLevel: 3, gasGap: 1.8, gasLinger: 4, gasTick: 0.2,
    gasRadius: 2.35, // 規格 COMMON_TRAIL_BLEED：氣團半徑 2.35
    poisonDuration: 3, poisonTick: 0.5, dmg: { poison: { ap: 0.5, attackEffect: 0, proc: 0.5, chain: true } },
  }),
  any("ice_block", "iceBlockShield", "common", "skill.0009", { shape: "shield", hue: "#a8e0ff" }, { color: "#a8e0ff", style: "frost" }, {
    cooldown: 6, duration: 3, shieldAp: 1.3, shieldM: 0.75, breakBelow: 0.001 /* 規格：剩餘量嚴格小於 0.001 才算破 */, radius: 3.5, knockback: 1.25, knockbackTime: 0.25,
    dmg: { burst: { ap: 1.6, element: "cold", attackEffect: 0, proc: 1 } }, healAp: 0.6, healM: 0.75,
  }),
  any("mass_protection", "massProtection", "common", "skill.0012", { shape: "shield", hue: "#fff0b0" }, { color: "#fff0b0", style: "light" }, {
    cooldown: 7, postDaze: 0.2, radius: 6, shieldAp: 2.5, shieldM: 0.65, shieldDuration: 1.5,
  }),
  any("pew", "pewShot", "common", "skill.0013", { shape: "flame", hue: "#ff9a4a" }, { color: "#ffa050", style: "fire" }, {
    cooldown: 10, chargeFull: 1.35, chargeMax: 2, widthMin: 0.5, widthMax: 2, fullGrace: 0.95, refundMax: 0.8, critThreshold: 0.5, length: 11, speed: 60,
    dmg: { min: { ap: 1.5, element: "fire", attackEffect: 0, proc: 1 }, max: { ap: 4, element: "fire", attackEffect: 0, proc: 1 } },
  }),
  any("purgatory", "purgatoryStrike", "common", "skill.0015", { shape: "orb", hue: "#ff8a6a" }, { color: "#ff9070", style: "fire" }, {
    cooldown: 11, channel: 0.05, range: 13, radius: 3.1, delay: 0.65, knockup: 1.25, dmg: { blast: { ap: 2.8, attackEffect: 0, proc: 1 } },
    healAp: 0.45, healM: 0.75, bossHealMultiplier: 3, healOrbSpeed: 15, // 假設：治療球飛行速度（規格 4→30 加速）取平均
  }),
  any("sneeze", "sneezeBlast", "common", "skill.0016", { shape: "wind", hue: "#d8f0e8" }, { color: "#e0f4ec", style: "light" }, {
    cooldown: 2, channel: 0.15, length: 4, width: 2,
  }, { excludeFromPool: true }), // 規格 excludeFromPool：不會從祭壇掉落（需要 run.js 的掉落池支援這個欄位）
  any("sparkling_water_gun", "sparklingWaterGun", "common", "skill.0017", { shape: "orb", hue: "#8ad8ff" }, { color: "#90dcff", style: "steel" }, { // 水不是冰：style 不用 frost（沒有配方的階段會放雪花）
    cooldown: 4, charges: 3, channel: 0.05, length: 12, radius: 1, speed: 30, startFront: 1.25, stun: 1.5, healAp: 0.7, healM: 1,
  }),
  any("starfall", "starfallRain", "common", "skill.0018", { shape: "star", hue: "#fff2a8" }, { color: "#fff2a8", style: "light" }, {
    cooldown: 8, radius: 8, searchRadius: 9.5, countBase: 3.15, countPerLevel: 0.4, interval: 0.075, fallTime: 0.65 /* 規格：高 20 格、速度 30 */, starRadius: 0.6,
    dmg: { star: { ap: 0.7, m: 0.45, element: "light", attackEffect: 0, proc: 0.7 } },
  }),
  any("shadow_walk", "shadowWalkDash", "common", "skill.0120", { shape: "wind", hue: "#a07ad8" }, { color: "#a884e0", style: "shadow" }, {
    cooldown: 7.5, distance: 4.5, dashTime: 0.3, disappear: 0.25, initDelay: 0.2, shards: 3, empoweredShards: 3, shardInterval: 0.125, shardSpeed: 40,
    seekRadius: 11, shardRadius: 0.05, // 規格 SELECTED_MEMORIES_15：每次以角色當下位置半徑 11 重新找目標、碰撞半徑 0.05
    dmg: { shard: { ad: 0.65, element: "dark", attackEffect: 0.5, proc: 1 } },
  }),

  // ---------------------------------------------------------------- 稀有
  any("annoying_banner", "annoyingBanner", "rare", "skill.0150", { shape: "crown", hue: "#e8c070" }, { color: "#f0c870", style: "steel" }, {
    cooldown: 12, channel: 0.3, range: 10, duration: 10, tickInterval: 1.5, pulseRadius: 5, dmg: { pulse: { ap: 1, attackEffect: 0, proc: 1 } },
    pull: 1.2, // 本作設計：沒有仇恨系統，以「拉向旗幟」代替「迫使攻擊旗幟」
  }),
  any("black_arbalest", "blackArbalest", "rare", "skill.0092", { shape: "arrow", hue: "#9a70e0" }, { color: "#a07ae8", style: "shadow" }, {
    cooldown: 11, channel: 0.1, length: 20, radius: 1, speed: 80, startFront: 1.2, ampPerHit: 0.35, knockback: 1.25, knockbackTime: 0.25,
    recoil: 2.25, recoilTime: 0.25, empoweredAmp: 1, empoweredDarkStacks: 5,
    dmg: { bolt: { ad: 2.5, element: "dark", attackEffect: 1, proc: 1 } },
  }),
  any("bone_crusher", "boneCrusher", "rare", "skill.0093", { shape: "fist", hue: "#e0d0b0" }, { color: "#f0dcb8", style: "steel" }, {
    cooldown: 12, initSpeed: 7, targetSpeed: 10.5, accel: 4.5, turnRateDeg: 60,
    maxTime: 10, // 假設：安全上限（規格內部 36000 秒、不能鬆鍵或再按停止；房間四周有牆，10.5 格／秒一定先撞到）
    contactRadius: 1.75, contactFront: 0.65, carryMin: 1.25, carryMax: 2, carrySide: 1.3, // 規格：拖行觸敵圓 r1.75、中心前移 0.65；帶到前方 1.25～2、橫向 ±1.3
    blastRadius: 3.5, blastKnockback: 0.5, knockup: 1, stun: 1.5,
    shieldBase: 0.16, shieldPerLevel: 0.04, shieldLinger: 3,
    dmg: { charge: { ap: 1.35, attackEffect: 0, proc: 1 }, blast: { ap: 4.2, bonusHp: 0.22, attackEffect: 0, proc: 1 } },
  }),
  any("chomp", "chompBite", "rare", "skill.0096", { shape: "paw", hue: "#e07070" }, { color: "#f08080", style: "shadow" }, {
    cooldown: 6, range: 5, dashSpeed: 20, goalDistance: 1, cancelTime: 3, healAp: 0.75, healM: 0.75,
    dmg: { bite: { ap: 3.7, attackEffect: 0, proc: 1 } },
  }),
  any("blade_storm", "bladeStorm", "rare", "skill.0097", { shape: "spin", hue: "#d0e0f0" }, { color: "#d8e8f8", style: "steel" }, {
    cooldown: 13, channel: 0.05, range: 8, ticks: 8, interval: 0.5, firstDelay: 0.04, radius: 4 /* 規格 SELECTED_MEMORIES_13：實際傷害圓半徑 4 */, seekRadius: 10, attractSpeed: 5.5,
    dmg: { magic: { ap: 0.85, type: "magic", attackEffect: 0, proc: 1 }, physical: { ad: 0.85, attackEffect: 0, proc: 1 } },
  }),
  any("dark_grenade", "darkGrenade", "rare", "skill.0099", { shape: "orb", hue: "#8a60c8" }, { color: "#9a70d8", style: "shadow" }, {
    cooldown: 9, channel: 0.05, range: 13, grenadeSpeed: 40 /* 規格 30→50 加速，取 40 */, shards: 7, empoweredShards: 4, shardSpeed: 70, shardRadius: 0.6, shardRange: 5,
    repeatMultiplier: 0.5, stun: 1, dmg: { shard: { ad: 1.5, element: "dark", attackEffect: 0.5, proc: 1 } },
  }),
  any("flaming_whip", "flamingWhip", "rare", "skill.0100", { shape: "flame", hue: "#ff7a3a" }, { color: "#ff8040", style: "fire" }, {
    cooldown: 4.5, channel: 0.1, delay: 0.05, arcDeg: 120, radius: 5,
    poly: [[4.6194, 1.9134], [3.5355, 3.5355], [1.9134, 4.6194], [0, 5], [-1.9134, 4.6194], [-3.5355, 3.5355], [-4.6194, 1.9134], [0, 0]], // 規格實際碰撞：八點多邊形（外緣 ±67.5°），提示仍是 120°
    knockback: 0.75, knockbackTime: 0.15, slow: 0.75, slowTime: 1.5,
    dmg: { whip: { ap: 2, element: "fire", attackEffect: 0, proc: 0.75 } },
  }),
  any("frostbite", "frostbiteEmpower", "rare", "skill.0101", { shape: "frost", hue: "#9ad8ff" }, { color: "#a0dcff", style: "frost" }, {
    cooldown: 6.5, duration: 8, haste: 35, shieldAp: 1.1, shieldM: 0.75, shieldTime: 2,
    dmg: { first: { ap: 0.5, element: "cold", attackEffect: 0, proc: 1, chain: true }, second: { ap: 1.8, element: "cold", attackEffect: 0, proc: 1, chain: true } },
  }),
  any("glacial_hammer", "glacialHammer", "rare", "skill.0102", { shape: "fist", hue: "#b0e4ff" }, { color: "#b8e8ff", style: "frost" }, {
    cooldown: 9, channel: 0.1, post: 0.15, delay: 0.35, arcDeg: 50, radius: 7,
    poly: [[3.4, 6.292], [0, 7.26], [-3.4, 6.292], [-2.42, 2.42], [0, 0], [2.42, 2.42]], // 規格主範圍：六點多邊形（最前 7.26、左右 ±3.4）
    centerAt: 4.11, centerRadius: 2.2, // 規格中心範圍：半徑 2.2、前移 4.11 的圓
    centerAmp: 0.75, knockup: 1, pullGoal: [0.5, 1], pullTime: [0.75, 1],
    dmg: { hammer: { ap: 2, bonusHp: 0.08, element: "cold", attackEffect: 0, proc: 1 } },
  }),
  any("great_frost_sword", "greatFrostSword", "rare", "skill.0103", { shape: "blade", hue: "#a8dcff" }, { color: "#b0e0ff", style: "frost" }, {
    cooldown: 9, windup: 0.45 /* 規格 castingDuration 0.35 + 0.1 */, post: 0.1, arcDeg: 150, radius: 5.5, knockback: 4, knockbackTime: 0.5, singleTargetAmp: 3.5,
    dmg: { sword: { ap: 2.4, bonusHp: 0.12, element: "cold", attackEffect: 0, proc: 1 } },
  }),
  any("ignite", "igniteTarget", "rare", "skill.0104", { shape: "flame", hue: "#ff6a3a" }, { color: "#ff7040", style: "fire" }, {
    cooldown: 10, charges: 3, range: 7, burstRadius: 3.5 /* 規格 SELECTED_MEMORIES_14：爆心半徑 3.5 */, burstAmp: 0.5,
    dmg: { hit: { ap: 1.15, element: "fire", attackEffect: 0, proc: 1 } },
  }),
  any("immolation", "immolationAura", "rare", "skill.0105", { shape: "flame", hue: "#ff8a40" }, { color: "#ff9048", style: "fire" }, {
    cooldown: 9, duration: 3.5, sacrifice: 0.12, selfTicks: 5, speedBase: 17, speedPerLevel: 3, radius: 4 /* 假設：取施放指示 4 格 */, burnInterval: 0.33, burnTicks: 11,
    dmg: { burn: { ap: 0.5, bonusHp: 0.03, element: "fire", attackEffect: 0, proc: 0.5 } },
  }),
  any("inspire", "inspireRoar", "rare", "skill.0106", { shape: "crown", hue: "#ffd070" }, { color: "#ffd878", style: "light" }, {
    cooldown: 7, duration: 4, radius: 6, hasteBase: 8, hastePerLevel: 2, selfMultiplier: 2,
    dmg: { bonus: { ap: 0.125, attackEffect: 0, proc: 1, chain: true } },
  }),
];

const locale = {
  "skill.beam_of_light.name": "聖光射線", // 規格 portable 原創名
  "skill.beam_of_light.desc": "對 {p.range} 格內的敵人引導光束 {p.ticks} 次（每 {p.tickInterval} 秒），每次造成 {dmg.tick}，並回復自己 {pct.healAp} 法力的生命。目標倒下時轉向附近的敵人；引導中不能攻擊或施放其他記憶（{p.uncancellable} 秒後再按可停止），結束後才開始冷卻 {p.cooldown} 秒。",
  "skill.corrosive_trail.name": "毒霧足跡", // 規格 portable 原創名
  "skill.corrosive_trail.desc": "{p.duration} 秒內在走過的路上留下毒氣（持續 {p.gasLinger} 秒），碰到的敵人中毒 {p.poisonDuration} 秒、每 {p.poisonTick} 秒受到 {dmg.poison}；期間移速 +{p.speedBase}%（每級 +{p.speedPerLevel}%）。結束後冷卻 {p.cooldown} 秒。",
  "skill.ice_block.name": "冰殼爆裂", // 規格 portable 原創名
  "skill.ice_block.desc": "獲得 {pct.shieldAp} 法力的冰殼護盾 {p.duration} 秒。護盾破裂或到期時，對 {p.radius} 格內的敵人造成 {dmg.burst} 並擊退，每命中一個敵人回復 {pct.healAp} 法力的生命。冷卻 {p.cooldown} 秒（護盾消失後開始）。",
  "skill.mass_protection.name": "魔力護盾", // 規格 portable 原創名
  "skill.mass_protection.desc": "獲得 {pct.shieldAp} 法力的護盾，在 {p.shieldDuration} 秒內逐漸消散。冷卻 {p.cooldown} 秒。",
  "skill.pew.name": "蓄力火彈", // 規格 portable 原創名
  "skill.pew.desc": "按住蓄力、放開射出火彈（{p.chargeMax} 秒自動射出），穿透命中的所有敵人，依蓄力造成 {dmg.min}～{dmg.max}；蓄滿 {p.chargeFull} 秒時最寬、最痛，蓄力過半標為暴擊。未蓄滿就射出返還最多 {pct.refundMax} 冷卻。冷卻 {p.cooldown} 秒。",
  "skill.purgatory.name": "煉獄烈焰", // 規格 portable 原創名
  "skill.purgatory.desc": "{p.delay} 秒後對 {p.range} 格內指定地點（半徑 {p.radius} 格）的所有敵人造成 {dmg.blast} 並擊飛；每命中一個敵人回復 {pct.healAp} 法力的生命，首領 ×{p.bossHealMultiplier}。冷卻 {p.cooldown} 秒。",
  "skill.sneeze.name": "大噴嚏", // 規格 portable 原創名
  "skill.sneeze.desc": "一個巨大又清爽的噴嚏的記憶：朝前方用力打一個噴嚏。這個記憶完全沒有用。冷卻 {p.cooldown} 秒。",
  "skill.sparkling_water_gun.name": "氣泡水槍", // 規格 portable 原創名
  "skill.sparkling_water_gun.desc": "射出 {p.length} 格的穿透汽泡水柱：敵人受 1 點純粹傷害並暈眩 {p.stun} 秒；自己回復 {pct.healAp} 法力的生命並清除火焰層數，被水柱碰到的隊友也一樣。{p.charges} 格充能，冷卻 {p.cooldown} 秒，只在戰鬥中減少。",
  "skill.starfall.name": "流星雨", // 規格 portable 原創名
  "skill.starfall.desc": "周圍 {p.radius} 格內有敵人時才能施放：對 {p.searchRadius} 格內的隨機敵人（生命越高越容易被選中）降下約 4 顆星星（{p.countBase}＋每級 {p.countPerLevel} 顆），每顆造成 {dmg.star}。冷卻 {p.cooldown} 秒。",
  "skill.shadow_walk.name": "潛影突進", // 本作命名
  "skill.shadow_walk.desc": "快速前衝 {p.distance} 格並短暫消失（無敵），之後朝附近敵人射出 {p.shards} 片暗影碎片，每片造成 {dmg.shard}（攻擊效果 50%）。依暴擊率機率強化：多射 {p.empoweredShards} 片、射得更快並標為暴擊。冷卻 {p.cooldown} 秒。",
  "skill.annoying_banner.name": "吵鬧戰旗", // 本作命名
  "skill.annoying_banner.desc": "在 {p.range} 格內指定地點插下吵鬧的旗幟 {p.duration} 秒，每 {p.tickInterval} 秒發出噪音：對 {p.pulseRadius} 格內的敵人造成 {dmg.pulse}，並把它們拉向旗幟。冷卻 {p.cooldown} 秒。",
  "skill.black_arbalest.name": "後撤重弩", // 本作命名
  "skill.black_arbalest.desc": "射出貫穿 {p.length} 格的弩箭並向後退開：造成 {dmg.bolt}、擊退並觸發攻擊效果；每貫穿一個敵人，下一個受到的傷害 +{pct.ampPerHit}（第 3 個起標為暴擊）。依暴擊率機率強化：傷害 +{pct.empoweredAmp} 並施加 {p.empoweredDarkStacks} 層暗。冷卻 {p.cooldown} 秒。",
  "skill.bone_crusher.name": "碎骨衝撞", // 本作命名
  "skill.bone_crusher.desc": "不可阻擋地往前衝（可用滑鼠微調方向），撞到的敵人受到 {dmg.charge} 並被拖著走，一直衝到撞牆才停下並釋放震波，對 {p.blastRadius} 格內造成 {dmg.blast} 並暈眩 {p.stun} 秒。衝刺時獲得最大生命 {pct.shieldBase}（每級 +{pct.shieldPerLevel}）的護盾，衝刺結束 {p.shieldLinger} 秒後消失。冷卻 {p.cooldown} 秒。",
  "skill.chomp.name": "飛撲撕咬", // 本作命名
  "skill.chomp.desc": "衝向 {p.range} 格內的目標敵人咬一口，造成 {dmg.bite}，並回復 {pct.healAp} 法力的生命。冷卻 {p.cooldown} 秒。",
  "skill.blade_storm.name": "刀刃風暴", // 本作命名
  "skill.blade_storm.desc": "在 {p.range} 格內指定地點召喚刀刃風暴 {p.ticks} 段（每 {p.interval} 秒），快速斬擊 {p.radius} 格內的敵人，每段造成 {dmg.magic} 或 {dmg.physical}（取高者），並追著最近的敵人移動。冷卻 {p.cooldown} 秒。",
  "skill.dark_grenade.name": "黯雷", // 本作命名
  "skill.dark_grenade.desc": "往 {p.range} 格內指定地點丟出暗影手雷，爆開時向四周射出 {p.shards} 片碎片，每片對第一個碰到的敵人造成 {dmg.shard}（攻擊效果 50%）；同一敵人被多片打中時，之後的只有 {pct.repeatMultiplier}。依暴擊率機率強化：多 {p.empoweredShards} 片並暈眩 {p.stun} 秒。冷卻 {p.cooldown} 秒。",
  "skill.flaming_whip.name": "火舌長鞭", // 本作命名
  "skill.flaming_whip.desc": "向前甩出火焰長鞭，對 {p.radius} 格扇形內的敵人造成 {dmg.whip}、擊退，並緩速 {pct.slow} {p.slowTime} 秒。施放其他記憶（迴避除外）時，焰鞭冷卻立刻重置。冷卻 {p.cooldown} 秒。",
  "skill.frostbite.name": "凍傷雙擊", // 本作命名
  "skill.frostbite.desc": "重置普攻，接下來 2 次攻擊攻速 +{p.haste}% 並強化（最多 {p.duration} 秒）：第 1 次追加 {dmg.first} 並獲得 {pct.shieldAp} 法力的護盾 {p.shieldTime} 秒；第 2 次追加 {dmg.second}（標為暴擊）。用完後才開始冷卻 {p.cooldown} 秒。",
  "skill.glacial_hammer.name": "冰川巨槌", // 本作命名
  "skill.glacial_hammer.desc": "在前方 {p.radius} 格砸下冰槌，造成 {dmg.hammer}、擊飛並把敵人拉到身邊；槌頭正中（{p.centerAt} 格處）的敵人傷害 +{pct.centerAmp}（標為暴擊）。冷卻 {p.cooldown} 秒。",
  "skill.great_frost_sword.name": "霜闊劍", // 本作命名
  "skill.great_frost_sword.desc": "召喚巨大的霜劍橫掃前方 {p.radius} 格，造成 {dmg.sword} 並擊退；只斬中一個敵人時傷害 +{pct.singleTargetAmp}（標為暴擊）。冷卻 {p.cooldown} 秒。",
  "skill.ignite.name": "引燃爆破", // 本作命名
  "skill.ignite.desc": "對 {p.range} 格內的目標造成 {dmg.hit}；目標已在燃燒時改為 {p.burstRadius} 格範圍爆炸，傷害 +{pct.burstAmp}（標為暴擊）。{p.charges} 格充能，冷卻 {p.cooldown} 秒時一次補滿。",
  "skill.immolation.name": "引火燒身", // 本作命名
  "skill.immolation.desc": "點燃自己 {p.duration} 秒：分 {p.selfTicks} 次失去目前生命的 {pct.sacrifice}（不會致死），移速 +{p.speedBase}%（每級 +{p.speedPerLevel}%），每 {p.burnInterval} 秒對 {p.radius} 格內的敵人造成 {dmg.burn}。結束後才開始冷卻 {p.cooldown} 秒。",
  "skill.inspire.name": "鼓舞戰吼", // 本作命名
  "skill.inspire.desc": "怒吼鼓舞自己與 {p.radius} 格內的隊友 {p.duration} 秒並重置普攻：攻速 +{p.hasteBase}%（每級 +{p.hastePerLevel}%），每次攻擊追加 {dmg.bonus}；自己受到 {p.selfMultiplier} 倍效果。結束後才開始冷卻 {p.cooldown} 秒。",
};

const need = (fields) => (p) => fields.filter((f) => typeof p[f] !== "number" || !Number.isFinite(p[f])).map((f) => `參數 ${f} 必須是數字`);
const behaviors = Object.fromEntries(definitions.map((d) => [d.behavior, { kinds: ["skill"], validate: need(["cooldown"]) }]));

// 特效配方（docs/CONTENT_RULES.md「特效配方」）：依名稱與說明挑 pixelfx；空陣列＝這個階段只用通用光點。
const fx = {
  // 曙線：每次判定延長同一道光束（sustain：從英雄射到目標、長度＝距離、跟著目標轉），停止引導 0.25 秒後消失＋命中光點。
  //   原本 arcane/arcane-beam 是側視「手上」的特效（長度固定 168 px、從腳底偏 24 px，稽核 C0／C3）。
  "skill.beam_of_light": { cast: [], release: [], strike: [e("custom/energy-beam", { at: "hero", dy: -8, turn: true, fit: true, fitTo: "length", sustain: true, life: 0.25, light: 0.35, opts: { width: 7 } }), e("impacts/bullet-impact", { speed: 1.6, light: 0.25 })], end: [] },
  "skill.corrosive_trail": { cast: [], buff: [e("custom/poison-fog", { at: "hero", speed: 1.4, life: 1 })], zone: [e("custom/poison-fog", { fit: true, once: 4, perSpot: true, layer: "back", light: 0.15 })] }, // 蝕霧行：腳下毒氣；留下的足跡也是毒霧（使用者 2026-12-08；原本是毒池）
  "skill.ice_block": { cast: [e("ice/freeze", { at: "hero", follow: true, hold: 3, light: 0.25 })], strike: [e("ice/snowflake-burst", { at: "hero", speed: 1.6 }), e("custom/ice-spike-ring", { fit: true, speed: 1.6, light: 0.35 })] }, // 冰殼：冰殼＋碎裂寒爆（俯視的圓形冰刺：看得出前後的範圍；原本的 ice/frost-nova 是一條水平線，2026-12-08）
  "skill.mass_protection": { cast: [], buff: [e("holy/divine-shield", { at: "hero", follow: true, life: 1.5 }), e("holy/feather-burst", { at: "hero", speed: 1.6, life: 0.8, light: 0.12 })] }, // 連環壁：石化般的護壁＋羽光
  "skill.pew": { charge: [e("arcane/spell-charge", { at: "hero", follow: true, hold: "charge", light: 0.3 })], release: [], proj: [e("fire/fireball", { turn: true })], hit: [] }, // 熾弦：手上蓄火＋火彈
  "skill.purgatory": { cast: [], zone: [e("shadow/shadow-flames", { fit: true, k: 0.7, once: 0.65, layer: "back", light: 0.2 })] /* k 0.7：火焰是瘦高的，放到跟落點一樣寬會高出畫面一大截 */, strike: [e("fire/fire-ring", { fit: true, k: 1.05, skip: 0.25, speed: 1.8, life: 0.8, light: 0.35 }), e("explosions/small-explosion", { speed: 1.8, life: 0.7, light: 0.35, opts: { size: 0.5 } })], proc: [] }, // 回焰井：落點的火井預警 → 落點火焰爆發；回復到身上時不播特效（使用者 2026-12-04）
  "skill.sneeze": { cast: [], release: [e("spawn/poof", { at: "tip", speed: 1.5 })] }, // 霆息：噴嚏煙團
  "skill.sparkling_water_gun": { cast: [e("water/water-jet", { at: "hero", turn: true, dy: -6, speed: 1.6, light: 0.3, opts: { length: 200 } }) /* 水柱：從手上噴到射程盡頭（1.25＋12 格 ≈ 200 像素） */], buff: [e("water/splash", { at: "hero", speed: 1.5, life: 0.8 })], proj: [e("water/water-orb", { fit: true, k: 0.6, light: 0.25 }), e("projectiles/plasma-shot", { turn: true, fit: true, k: 0.5 })], hit: [e("water/splash", { speed: 1.6 })] }, // 淨泡：水柱＋氣泡（水球是漂浮型特效，靠 fx_player FX_ADJUST float 對準判定；原本 turn＋沒補高度，畫在判定上方約 3 格，使用者 2026-12-04）
  "skill.starfall": { cast: [], mark: [e("arcane/star-fall", { speed: 1.4, light: 0.3 })], strike: [] }, // 墜星雨：墜落的星星
  "skill.shadow_walk": { dash: [e("shadow/shadow-flames", { at: "hero", speed: 1.6, light: 0.1 })], proj: [e("shadow/void-orb", { light: 0.2 })], hit: [] }, // 影行（暗影球；漂浮型，靠 FX_ADJUST float 對準判定。原本 magic-missile：那是一整段自己會飛的飛彈動畫，當本體會飛在判定前面，2026-12-04 換掉）：煙霧中消失＋暗影碎片
  "skill.annoying_banner": { cast: [], zone: [e("status/confused", { once: 10, light: 0.1 })], strike: [e("scifi/emp-blast", { fit: true, speed: 1.6, light: 0.2 })], end: [] }, // 擾旗：煩人的旗幟（暈頭符號）＋噪音脈衝
  "skill.black_arbalest": { cast: [], dash: [], proj: [e("projectiles/arrow", { turn: true })], hit: [e("impacts/ricochet", { speed: 1.4 })] }, // 黯弩：弩箭
  "skill.bone_crusher": { dash: [e("custom/earth-spike", { at: "hero", speed: 1.6, opts: { radius: 40 } })], "strike.rect": [e("melee/uppercut", { at: "tip", turn: true, speed: 1.6 })], strike: [e("custom/quake-ring", { fit: true, speed: 1.5, light: 0.3 })] }, // 裂骨衝：衝撞＋震波（俯視的地裂：裂縫往四面八方裂到判定邊緣；原本的 nature/quake 是一條水平線，2026-12-08）
  "skill.chomp": { dash: [], strike: [e("shadow/grasping-hands", { speed: 2.2, life: 0.6, light: 0.2 }), e("impacts/crit-hit", { speed: 1.5 }), e("nature/healing-bloom", { at: "hero", speed: 2.4, life: 0.6, light: 0.2 })] }, // 獠噬：咬住＋咬痕＋英雄回血（原本 life-steal 血球永遠從右邊 6.5 格外飛來，稽核 C0）
  "skill.blade_storm": { cast: [], zone: [], strike: [e("melee/spin-slash", { fit: true, speed: 1.8, light: 0.2 })] }, // 刃嵐：旋轉刀刃
  "skill.dark_grenade": { cast: [], release: [e("explosions/grenade", { speed: 1.5, light: 0.35 })], proj: [e("shadow/void-orb", { turn: true })], hit: [] }, // 黯雷：暗影手雷與碎片（暗色球）＋爆炸
  "skill.flaming_whip": { cast: [e("melee/whip-crack", { at: "hero", follow: true, turn: true, fit: true, size: 5, k: 0.95, speed: 1.4, light: 0.45, color: "#ff7a2a" })], strike: [e("impacts/hit-flash", { at: "tip", speed: 1.4, light: 0.35, color: "#ff9a40" }), e("explosions/small-explosion", { at: "tip", speed: 2, life: 0.6, light: 0.35, opts: { size: 0.35 } }), e("custom/crescent-slash", { at: "hero", aim: true, fit: true, k: 0.95, light: 0.25, color: "#ff7a2a", opts: { width: 6 } })], proc: [] }, // 鞭梢掃過整個扇形的一道細火光（原本扇形兩側沒有東西，稽核 A1，票 #14）；焰鞭：施放瞬間甩出約 5 格長的火鞭（whip-crack 有長度選項；1.4 倍速＝甩響落在傷害那一刻 0.15 秒），鞭梢迸出小火爆（原本 vine-whip 不能縮放、甩響比傷害晚半秒，使用者 2026-12-04）
  // 霜噬印記：兩次強化普攻還沒用完的期間，頭上冰色小星＋腳下冰環（使用者指示 2026-12-03：持續型增益期間身上要有特效；按下當下仍然沒有爆發特效）
  "skill.frostbite": { buff: [...glintAura(onState("until")), ...ringAura(onState("until"), { radius: 11 })], stack: [e("ice/snowflake-burst", { speed: 2.2, light: 0.3, opts: { count: 7 } }), e("impacts/hit-spark", { aim: true, speed: 1.4, light: 0.35, color: "#bfeaff", opts: { height: 14 } })], end: [] }, // 霜噬印記：按下時沒有特效（只是強化接下來的普攻；2026-11-30 使用者），強化普攻打中才爆霜花
  // 凜槌：起手時一柄巨大冰槌從高處落向槌頭中心（4.11 格處，fall＝施放 0.1＋延遲 0.35，正好在判定那一刻砸到地面、裂地、碎冰；使用者 2026-12-03「還要加上巨錘錘下的特效」），
  //   命中時槌頭中心範圍（半徑 2.2）的寒霜衝擊（聲音家族＝冰）＋照判定大小（7 格、50°）掃過的冰光
  "skill.glacial_hammer": { cast: [e("custom/ice-hammer", { at: "origin", ahead: 4.11, aim: true, light: 0.4, opts: { size: 30, fall: 0.45 } })], strike: [e("custom/ice-spike-ring", { at: "origin", ahead: 4.11, speed: 1.6, light: 0.3, opts: { radius: 35 } }), e("custom/arc-sweep", { at: "origin", aim: true, fit: true, evOpts: ["halfArc"], speed: 0.9, light: 0.3 })] },
  "skill.great_frost_sword": { cast: [], strike: [e("melee/heavy-cleave", { at: "hero", turn: true }), e("custom/icicle-drop", { at: "tip", speed: 2 })] }, // 霜闊劍：巨劍橫掃
  "skill.ignite": { cast: [], "strike.small": [e("custom/spark-pop", { fit: true, k: 2, light: 0.12, color: "#ff8a3a" }), e("impacts/hit-spark", { speed: 1.4, light: 0.15, color: "#ff8a3a", opts: { height: 12 } })], strike: [e("explosions/small-explosion", { speed: 1.5, life: 1.1, light: 0.45, opts: { size: 0.8 } })] }, // 點燼：單體點火＝火花與小火苗（不爆炸）；目標已在燃燒才觸發的爆炸（半徑 3.5）＝爆炸（略大於判定；使用者 2026-12-04「有觸發爆炸才播放爆炸特效」）
  "skill.immolation": { buff: [...riseAura({ hold: 3.5 }, { count: 8, color: "#ff8a3a" }), ...heldFx("fire/spirit-flame", { hold: 3.5 }, { layer: "back", light: 0.3 }), e("fire/fire-ring", { at: "hero", speed: 1.5, light: 0.3 })], strike: [], end: [] }, // 焚身：全身著火＋火環
  // 勵嘯：整段增益（seconds＝p.duration）在英雄身後亮一圈金色光芒、跟著英雄（2026-11-30 使用者指示：按鍵不再雷鳴爆發，只要身上的增益特效）。
  //   不用 status/rage：pixelfx 的 status/* 會畫出自己的假人（stock actor）的臉與身體像素，疊在英雄上。
  "skill.inspire": { buff: [e("holy/sunburst", { at: "hero", follow: true, dy: -12, hold: "seconds", layer: "back", light: 0.2, opts: { rays: 6 } })] },
};

export default { definitions, locale, behaviors, fx, essenceFx: {} };
