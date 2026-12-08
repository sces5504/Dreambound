// 內容批次「memories_rare_b」（規格資料夾補齊，2026-11-27 夜）：可掉落記憶（slot "any"）的稀有／傳說／獨特一批。
// 格式見 src/content/batches/index.js 檔頭；處理器在 src/sim/batches/memories_rare_b*.js；交接說明 docs/batches/memories_rare_b.md。
// 數值照規格包 spec/skills/St_*.md 與 assets/by_type/*.json（ScalingValue：AddedMultiplierPerLevel 0.25 → m 1、0.1875 → m 0.75、0.125 → m 0.5）。
// 名稱：規格包沒有原創名的都是「本作命名」；歸炬（skill.0142）是規格 portable/HERO_RETURN.md 的原創名。

import { onState, onBuff, brief, orbitAura, riseAura, frenzyAura } from "../buff_fx.js"; // 持續型增益的身上特效零件
const e = (fx, o = {}) => ({ fx, ...o });
const need = (p, fields) => fields.filter((f) => typeof p[f] !== "number" || !Number.isFinite(p[f])).map((f) => `參數 ${f} 必須是數字`);
const needDmg = (p) => (p.dmg && typeof p.dmg === "object" ? [] : ["參數 dmg 必須是物件"]);

/** 一筆可掉落記憶：id 去掉 "skill." 後的蛇形名決定 locale 鍵。 */
const memory = (key, sourceRef, rarity, behavior, icon, fx, params, extra = {}) => ({
  id: `skill.${key}`, kind: "skill", slot: "any", rarity, behavior, nameKey: `skill.${key}.name`, descKey: `skill.${key}.desc`, sourceRef, icon, fx, params, ...extra,
});

const definitions = [
  // ================================================================ 稀有（rare）
  memory("lightning_dance", "skill.0107", "rare", "lightningDance", { shape: "bolt", hue: "#ffe680" }, { color: "#fff2a0", style: "light" }, // 本作命名：躍霆（St_R_LightningDance）
    { cooldown: 13, channel: 0.1, range: 7.5, bounces: 4, bounceInterval: 0.15, bounceRadius: 3.5, cdRatioOnAttack: 0.05, dmg: { bolt: { ap: 1.2, element: "light", attackEffect: 0, proc: 1 } } }),
  memory("orb_of_light", "skill.0109", "rare", "orbOfLight", { shape: "orb", hue: "#fff0b0" }, { color: "#fff4c0", style: "light" }, // 本作命名：曦珠（St_R_OrbOfLight）
    { cooldown: 8, channel: 0.1, front: 1, speed: 25, decel: 30 /* 假設：規格 25→5、加速度 35，本作投射物沒有最低速，以減速 30 近似 */, radius: 1.25, range: 9.5, returnSpeed: 40, bossWeight: 3, heal: { ap: 0.25, m: 0.75 }, dmg: { orb: { ap: 2, element: "light", attackEffect: 0, proc: 1 } } }),
  memory("phase_shift", "skill.0111", "rare", "phaseShift", { shape: "eye", hue: "#c8b0ff" }, { color: "#d0c0ff", style: "light" }, // 本作命名：換影（St_R_PhaseShift）
    { cooldown: 9, channel: 0.1, range: 7.5, stun: 1.25, shockDelay: 0.5, shockRadius: 4.5 /* 假設：衝擊波範圍取施放指示半徑 */, knockup: 1, pullTime: 0.75, dmg: { swap: { ap: 2, type: "magic", attackEffect: 0, proc: 1 }, shock: { ap: 1.35, type: "magic", attackEffect: 0, proc: 0.75 } } }),
  memory("pillar_of_flame", "skill.0112", "rare", "pillarOfFlame", { shape: "flame", hue: "#ff8040" }, { color: "#ff9050", style: "fire" }, // 本作命名：焚柱（St_R_PillarOfFlame）
    { cooldown: 11, channel: 0.1, range: 8.5, radius: 3.125, delay: 0.2, ticks: 12, tickInterval: 0.2, knockup: 1.2, dmg: { burst: { ap: 2.5, element: "fire", attackEffect: 0, proc: 1 }, burn: { ap: 2.75, element: "fire", attackEffect: 0, proc: 0.225 } } }),
  memory("repulsive_shield", "skill.0115", "rare", "repulsiveShield", { shape: "shield", hue: "#a0d8ff" }, { color: "#b0e0ff", style: "steel" }, // 本作命名：斥盾（St_R_RepulsiveShield）
    { cooldown: 9, durationBase: 1.6, durationPerLevel: 0.25, arcDeg: 120, radius: 6.5, rateCount: 4, rateTime: 0.75, targetLimit: 4, projSpeed: 30, projRange: 8, projRadius: 0.25, uncancellable: 0.5, dashKnockback: 1.5, dashKnockTime: 0.25,
      poly: [[5.6292, 3.25], [3.25, 5.6292], [0, 6.5], [-3.25, 5.6292], [-5.6292, 3.25], [-1, 0], [1, 0]], // 規格反擊查詢：七點多邊形
      dmg: { repel: { ap: 2.4, attackEffect: 0, proc: 0.5 } } }),
  memory("scattershot", "skill.0117", "rare", "scattershot", { shape: "gun", hue: "#a080ff" }, { color: "#b090ff", style: "shadow" }, // 本作命名：散影彈（St_R_Scattershot）
    { cooldown: 8, channel: 0.125, post: 0.075, spreadDeg: 17, front: 0.75, count: 5, empowerCount: 4, empowerAmp: 0.2, speed: 70, radius: 0.65, range: 8, dmg: { bullet: { ad: 1, element: "dark", attackEffect: 0.5, proc: 1 } } }),
  memory("shadow_overdrive", "skill.0119", "rare", "shadowOverdrive", { shape: "wind", hue: "#9a70e0" }, { color: "#a880f0", style: "shadow" }, // 本作命名：影馳（St_R_ShadowOverdrive）
    { cooldown: 10, speedTime: 0.7, speedBase: 26, speedPerLevel: 4, hasteBase: 16, hastePerLevel: 4, hasteTime: 3, missiles: 5, empowerMissiles: 5, missileGap: 0.05, missileRange: 8.5, missileSpeed: 5, missileAccel: 40, missileMaxSpeed: 20, dmg: { missile: { ad: 0.5, element: "dark", attackEffect: 0, proc: 1 } } }),
  memory("smite", "skill.0121", "rare", "smite", { shape: "bolt", hue: "#fff0a0" }, { color: "#fff6b0", style: "light" }, // 本作命名：霆罰（St_R_Smite）
    { cooldown: 13, channel: 0.1, range: 12, radius: 2.5, delay: 0.5, stun: 1, fireChance: 0.5, dmg: { bolt: { ap: 4, element: "light", attackEffect: 0, proc: 1 } } }),
  memory("somersault", "skill.0122", "rare", "somersault", { shape: "wind", hue: "#c8f0ff" }, { color: "#d0f4ff", style: "steel" }, // 本作命名：騰翻（St_R_Somersault）
    { cooldown: 10, jump: 0.5, post: 0.15, speed: 70, speedTime: 1, critBase: 0.2, critPerLevel: 0.1, critTime: 4, cdCutOnAttack: 0.3 }),
  memory("static_discharge", "skill.0123", "rare", "staticDischarge", { shape: "bolt", hue: "#a8e0ff" }, { color: "#c0ecff", style: "light" }, // 本作命名：積霆（St_R_StaticDischarge）
    { cooldown: 8.5, chargeTime: 1, maxCharge: 2.25, armorBase: 37, armorPerLevel: 3, armorLinger: 1, radius: 5, minScale: 0.5 /* 規格 scaleMultiplier 曲線 0.5+0.5q */, slow: 60, slowTime: 2, knockNear: 3, knockEnd: 0.15, knockFar: 5.5, knockTime: 0.55,
      dmg: { min: { ap: 1.5, element: "light", attackEffect: 0, proc: 1 }, max: { ap: 7.8, element: "light", attackEffect: 0, proc: 1 } } }),
  memory("little_baam", "skill.0124", "rare", "summonLittleBaam", { shape: "star", hue: "#ffe8a0" }, { color: "#fff0b0", style: "light" }, // 本作命名：芒童（St_R_SummonLittleBaam）
    { cooldown: 14, charges: 3, range: 10, duration: 20, maxCount: 10, baamHp: 92, baamArmor: 40, baamRadius: 0.35 /* 假設 */, firstAttack: 0.5 /* 假設 */, attackRange: 5.5, attackCooldown: 1.5, attackWindup: 0.35,
      dmg: { zap: { ap: 0.85, element: "light", attackEffect: 0 /* 芒童自己的攻擊：觸發芒童的攻擊效果，不觸發英雄的 */, proc: 1 } } }),
  // ================================================================ 傳說（legendary）
  memory("blizzard", "skill.0057", "legendary", "blizzard", { shape: "frost", hue: "#a8e0ff" }, { color: "#c0ecff", style: "frost" }, // 本作命名：霜暴（St_L_Blizzard）
    { cooldown: 14.5, range: 12, radius: 4, wavesBase: 3.1, wavesPerLevel: 0.5, waveInterval: 0.7, hitDelay: 0.27, maxConcurrent: 10, shield: { ap: 0.6, m: 0.75 }, shieldTime: 3.5,
      // 規格 Ai_L_Blizzard_Instance：range＝DewCollider shape 0（圓）radius 4.0（portable/selected_content_parameters_10.json instance.0007、assets/by_type/DewCollider.json pathID 313123525461289326）、damageDelay 0.27
      icicles: 6, // 假設（畫面）：每波落下的冰錐數（圓心 1＋半徑 0.6 處 5 根）
      dmg: { wave: { ap: 1.8, element: "cold", attackEffect: 0, proc: 1 } } }),
  memory("butchers_strike", "skill.0058", "legendary", "butchersStrike", { shape: "blade", hue: "#e05a4a" }, { color: "#ff7a60", style: "steel" }, // 本作命名：屠刃（St_L_ButchersStrike）
    { cooldown: 8, channel: 0.05, post: 0.125, hitDelay: 0.05, length: 6, width: 1.5, slow: 30, slowTime: 2, killWindow: 3, meatLife: 30, pickRadius: 2 /* 規格：X/Z 距離嚴格 < 2 */, pickDelay: 0.65, ampPerMeat: 0.01, heal: { ap: 0.25, m: 0.75 }, dmg: { cleave: { ad: 2, attackEffect: 0, proc: 1 } } }),
  memory("coin_explosion", "skill.0059", "legendary", "coinExplosion", { shape: "gem", hue: "#ffd060" }, { color: "#ffe080", style: "light" }, // 本作命名：金爆（St_L_CoinExplosion）
    { cooldown: 5, channel: 0.1, goldCost: 0.01, speed: 20, coinRadius: 0.5, range: 8, radius: 2.5 /* 假設：爆炸範圍未提供 */, knockback: 0.5, stun: 1, dmg: { blast: { ap: 1.5, element: "light", attackEffect: 0, proc: 1 } } }),
  memory("heros_return", "skill.0142", "legendary", "herosReturn", { shape: "crown", hue: "#e8b070" }, { color: "#ffc080", style: "fire" }, // 歸炬（規格原創名，portable/HERO_RETURN.md）
    { cooldown: 75 /* 使用者調整：終極充能需求減半（規格 150） */, channel: 1, post: 0.75, aliveHeal: { ap: 4, m: 0.5 }, reviveHeal: { ap: 8, m: 0.5 }, statBase: 8, statPerLevel: 2, reviveInvuln: 6.5, reviveTime: 4.5, afterInvuln: 3 }, { skillType: "ultimate" }),
  memory("light_explosion", "skill.0060", "legendary", "lightExplosion", { shape: "star", hue: "#fff4b0" }, { color: "#fff8c8", style: "light" }, // 本作命名：輝爆（St_L_LightExplosion）
    { cooldown: 13, range: 8, delay: 1.5, radius: 4.5 /* 規格子爆發實際半徑（施法提示 3.5） */, burstDelay: 0.05, grace: 0.4, stun: 1, dmg: { burst: { ap: 4, element: "light", attackEffect: 0, proc: 1 } } }),
  memory("mental_corruption", "skill.0061", "legendary", "mentalCorruption", { shape: "eye", hue: "#9060d0" }, { color: "#a878e8", style: "shadow" }, // 本作命名：蝕心（St_L_MentalCorruption）
    { cooldown: 16, channel: 0.05, range: 6.5, spreadRadius: 5, boltSpeed: 1, boltAccel: 35, boltMaxSpeed: 35, tickInterval: 0.5, minGap: 0.125, refund: 0.5,
      dmg: { hit: { ap: 2, element: "dark", attackEffect: 0, proc: 1 }, rot: { ap: 0.6, element: "dark", attackEffect: 0, proc: 0.5 } } }),
  memory("multishot", "skill.0062", "legendary", "multishot", { shape: "arrow", hue: "#c8e8a0" }, { color: "#d8f0b0", style: "bullet" }, // 本作命名：連羽（St_L_Multishot）
    { cooldown: 11, duration: 6, hasteBase: 12, hastePerLevel: 3, speed: 10, arrows: 3, firstDelay: 0.125, arrowGap: 0.075, subRange: 2.5 /* 規格 subTargetRange */, arrowSpeed: 15, dmg: { arrow: { ap: 0.35, attackEffect: 1, proc: 0.25 } } }),
  memory("pyrana_fireball", "skill.0063", "legendary", "pyranaFireball", { shape: "flame", hue: "#ff7030" }, { color: "#ff8840", style: "fire" }, // 本作命名：化焰球（St_L_PyranasFireball）
    { cooldown: 11, baseDuration: 3, armorBase: 40, armorPerLevel: 10, radius: 2, checkInterval: 0.1, hitInterval: 0.55, extendBase: 0.1, extendPerLevel: 0.1, maxExtraBase: 2.5, maxExtraPerLevel: 0.5, recastDelay: 0.75, moveSpeed: 10,
      dmg: { burn: { ap: 2.2, element: "fire", attackEffect: 0, proc: 1 } } }),
  memory("small_molten_core", "skill.0143", "legendary", "smallMoltenCore", { shape: "paw", hue: "#ff9050" }, { color: "#ffa060", style: "fire" }, // 本作命名：熔心龍（St_L_SmallMoltenCore）
    { cooldown: 10, respawnCooldown: 10 /* 規格 config 1：幼龍死後冷卻 10 秒再召喚 */, dragonHp: 250 /* 規格基礎生命，再乘怪物傷害成長 f((L−1)/3) */, dragonArmor: 100, dragonRadius: 0.45 /* 假設 */, healRatio: 0.05,
      empowerTime: 4, empowerAmp: 1, explosionRadius: 2.5, breathSpeed: 30, breathAccel: 10, breathMaxSpeed: 40, flySpeed: 6 /* 假設 */, leash: 5, dmg: { breath: { ap: 0.4, element: "fire", attackEffect: 0 /* 幼龍自己的攻擊，不觸發英雄的攻擊效果 */, proc: 1 } } }),
  memory("spectre_bullet", "skill.0064", "legendary", "spectreBullet", { shape: "gun", hue: "#b8c8ff" }, { color: "#c8d8ff", style: "bullet" }, // 本作命名：魂彈（St_L_SpectreBullet）
    { cooldown: 6, channel: 0.15, post: 0.1, range: 7.5, speed: 30, grace: 0.5, dustBase: 4, dustPerLevel: 1, dmg: { shot: { ad: 3, attackEffect: 1, proc: 1 } } }),

  // ================================================================ 獨特（unique）
  memory("beam_of_balance", "skill.0127", "unique", "beamOfBalance", { shape: "crown", hue: "#fff0c0" }, { color: "#fff4d0", style: "light" }, // 本作命名：衡光（St_U_BeamOfBalance）
    { cooldown: 50 /* 使用者調整：終極充能需求減半（規格 100） */, channel: 0.65, range: 15, radius: 3, duration: 6, hitInterval: 0.25, checkInterval: 0.05, beamSpeed: 15, smoothTime: 0.5, heal: { ap: 2, m: 0.75 }, dmg: { beam: { ap: 4.6 /* 每秒；每擊 ×0.25 */, attackEffect: 0, proc: 0.25 /* 規格 ApplyStrength：預設 1 × hitInterval */ } } }, { skillType: "ultimate" }),
  memory("big_chomp", "skill.0154", "unique", "bigChomp", { shape: "paw", hue: "#e07050" }, { color: "#ff9070", style: "steel" }, // 本作命名：巨噬（St_U_BigChomp）
    { cooldown: 8, channel: 0.5, hitDelay: 0.05, arcDeg: 180, radius: 4, allyReduction: 0.8,
      poly: [[-4, 0], [-3.7588, 1.3681], [-3.0642, 2.5712], [-2, 3.4641], [-0.6946, 3.9392], [0.6946, 3.9392], [2, 3.4641], [3.0642, 2.5712], [3.7588, 1.3681], [4, 0], [0, 0]], // 規格十一點前半圓
      bossMult: 2.5, cdPerHit: 1, heal: { ad: 0.25, m: 0.75 }, shield: { ad: 0.3, m: 0.75 }, shieldTime: 3, dmg: { bite: { ad: 3.7, attackEffect: 0, proc: 1 } } }),
  memory("burrow", "skill.0128", "unique", "burrow", { shape: "fist", hue: "#c09060" }, { color: "#d8a870", style: "steel" }, // 本作命名：遁土（St_U_Burrow）
    { cooldown: 12, channel: 0.15, duration: 2.5, speedBase: 25, speedPerLevel: 5, radius: 4, knockup: 1.5, stun: 1, dmg: { emerge: { ap: 5.5, attackEffect: 0, proc: 1 } } }),
  memory("her_world", "skill.0129", "unique", "herWorld", { shape: "orb", hue: "#e0d0ff" }, { color: "#e8dcff", style: "light" }, // 本作命名：淵核（St_U_HerWorld）
    { cooldown: 50 /* 使用者調整：終極充能需求減半（規格 100） */, channel: 0.7, duration: 7, armorBase: 100, armorPerLevel: 20, tickInterval: 0.25, touchRadius: 2.5, pullNear: 5, pullFar: 20, pullCurve: [0, 6.5, -1.5042, 0.9875, 12, 2.3415] /* 規格 attractStrengthByDist：Hermite 兩鍵（時間、值、斜率） */, blastRadius: 4.5, blastDelay: 0.05, stun: 2.5,
      dmg: { touch: { ap: 1.25, element: "light", attackEffect: 0, proc: 0.5 }, blast: { ap: 12, element: "light", attackEffect: 0, proc: 1 } } }, { skillType: "ultimate" }),
  memory("hysteria", "skill.0130", "unique", "hysteria", { shape: "paw", hue: "#9050c0" }, { color: "#a868d8", style: "shadow" }, // 本作命名：狂爪（St_U_Hysteria）
    { cooldown: 15, channel: 0.5, duration: 6, clawInterval: 0.55, dashDistance: 1.6, dashTime: 0.125, hitDelay: 0.05, radius: 5, arcDeg: 120 /* 只給特效 */,
      poly: [[0.09, -1.11], [2.12, 0.02], [3.07, 4.12], [0, 5], [-3.07, 4.12], [-2.12, -0.02]], // 規格爪範圍：六點多邊形（最前 5、左右 ±3.07、身後 1.11）
      knockback: 1.25, closeDist: 2, closeMult: 2.5, healThreshold: 0.4, healAmp: 1.5,
      heal: { ad: 0.125, m: 0.35 }, dmg: { claw: { ad: 1, type: "magic", element: "dark", attackEffect: 1, proc: 0.6 } } }),
  memory("shout_of_oblivion", "skill.0131", "unique", "shoutOfOblivion", { shape: "eye", hue: "#8040b0" }, { color: "#9858c8", style: "shadow" }, // 本作命名：忘咆（St_U_ShoutOfOblivion）
    { cooldown: 50 /* 使用者調整：終極充能需求減半（規格 100） */, channel: 1, afterInvuln: 1, arcDeg: 60, radius: 20, hitDelay: 0.05, maxThreat: 5,
      poly: [[6.828, 18.8], [3.46, 19.699], [0, 20], [-3.46, 19.699], [-6.828, 18.8], [-10, 17.322], [-1, -1], [1, -1], [10, 17.322]], // 規格九點多邊形
      knockback: 2.5, knockTime: 0.5, closeDist: 8, closeMult: 2, stun: 3, ampPerThreat: 0.25, recoil: 4, recoilTime: 0.4,
      dmg: { shout: { ad: 13, type: "magic", element: "dark", attackEffect: 0, proc: 1 } } }, { skillType: "ultimate" }),
  memory("world_cracker", "skill.0132", "unique", "worldCracker", { shape: "star", hue: "#fff8d0" }, { color: "#fffae0", style: "light" }, // 本作命名：裂界光（St_U_WorldCracker）
    { cooldown: 13, channel: 0.6, front: 1.25, length: 20 /* 施法提示 */, maxDistance: 100, wallExtra: 2, width: 1.6 /* SphereCast 半徑 0.8 */, checkInterval: 0.05, damageInterval: 0.2, angleSpeed: 60, uncancellable: 0.5, maxTime: 3600 /* 規格內部上限 3600 秒 */, botTime: 3,
      dmg: { beam: { ap: 1.15, element: "light", attackEffect: 0, proc: 0.5 } } }),
];

const locale = {
  "skill.lightning_dance.name": "電光連閃",
  "skill.lightning_dance.desc": "化為無敵的閃電衝向 {p.range} 格內的目標，在目標與附近敵人之間彈跳 {p.bounces} 次，每次造成 {dmg.bolt}。每次攻擊（攻擊效果）縮減此記憶冷卻 {pct.cdRatioOnAttack}。冷卻 {p.cooldown} 秒。",
  "skill.orb_of_light.name": "生命光球",
  "skill.orb_of_light.desc": "向前射出穿透的光球，對沿途敵人造成 {dmg.orb}。光球打中過敵人時，生命之火會飛回你身邊，每命中一個敵人回復 {p.heal.ap} AP 的生命（首領算 {p.bossWeight} 個）。冷卻 {p.cooldown} 秒。",
  "skill.phase_shift.name": "移形換位",
  "skill.phase_shift.desc": "與 {p.range} 格內的敵人互換位置，對它造成 {dmg.swap} 並暈眩 {p.stun} 秒（不可阻擋的目標不會被交換）。{p.shockDelay} 秒後原地爆出 {p.shockRadius} 格衝擊波，把附近敵人擊飛並拉向中心，造成 {dmg.shock}。冷卻 {p.cooldown} 秒。",
  "skill.pillar_of_flame.name": "炎柱升騰",
  "skill.pillar_of_flame.desc": "在 {p.range} 格內的目標地點升起 {p.radius} 格火柱：立即造成 {dmg.burst} 並擊飛，之後每 {p.tickInterval} 秒燃燒一次，共再造成 {dmg.burn}。冷卻 {p.cooldown} 秒。",
  "skill.repulsive_shield.name": "震退屏障",
  "skill.repulsive_shield.desc": "舉起斥盾 {p.durationBase}＋{p.durationPerLevel}/級 秒，擋下來自正面的所有傷害；每擋下一次，向前方最多 {p.targetLimit} 個敵人射出斥力彈，各造成 {dmg.repel}。{p.uncancellable} 秒後再按可收盾；收盾後才開始冷卻 {p.cooldown} 秒。",
  "skill.scattershot.name": "暗影散射",
  "skill.scattershot.desc": "向前方扇形射出 {p.count} 發暗影彈，每發造成 {dmg.bullet}。依暴擊率有機會多射 {p.empowerCount} 發，且每發都暴擊並增傷 {pct.empowerAmp}。冷卻 {p.cooldown} 秒。",
  "skill.shadow_overdrive.name": "影能狂飆",
  "skill.shadow_overdrive.desc": "蓄勢 {p.speedTime} 秒，移動速度 +{p.speedBase}%＋{p.speedPerLevel}%/級，期間不能攻擊與施放。結束時攻擊速度 +{p.hasteBase}%＋{p.hastePerLevel}%/級{p.hasteTime} 秒，並向 {p.missileRange} 格內的隨機敵人射出 {p.missiles} 枚追蹤暗彈，每枚 {dmg.missile}；依暴擊率有機會多射 {p.empowerMissiles} 枚且全部暴擊。冷卻 {p.cooldown} 秒。",
  "skill.smite.name": "天罰落雷",
  "skill.smite.desc": "{p.delay} 秒後在 {p.range} 格內的目標地點落雷（{p.radius} 格），造成 {dmg.bolt} 並暈眩 {p.stun} 秒；每個敵人有 {pct.fireChance} 機率被點燃。冷卻 {p.cooldown} 秒。",
  "skill.somersault.name": "騰空翻",
  "skill.somersault.desc": "躍起 {p.jump} 秒，期間無敵並可穿過敵人，移動速度 +{p.speed}%（{p.speedTime} 秒內衰減）。暴擊率 +{pct.critBase}＋{pct.critPerLevel}/級，持續 {p.critTime} 秒。每次攻擊（攻擊效果）縮減此記憶冷卻 {p.cdCutOnAttack} 秒。冷卻 {p.cooldown} 秒。",
  "skill.static_discharge.name": "靜電逸散",
  "skill.static_discharge.desc": "按住蓄積閃電（放開放出，最長 {p.maxCharge} 秒），蓄力期間護甲 +{p.armorBase}＋{p.armorPerLevel}/級。放出時引爆，依蓄力時間造成 {dmg.min}～{dmg.max}；蓄力 {p.chargeTime} 秒時傷害與範圍最大（{p.radius} 格），擊退並使敵人移動速度 −{p.slow}% {p.slowTime} 秒。護甲在引爆 {p.armorLinger} 秒後消失。冷卻 {p.cooldown} 秒。",
  "skill.little_baam.name": "召喚芒童",
  "rarity.unique": "獨特", // 獨特稀有度的顯示名（與 essences_common_rare 批次相同）
  "skill.little_baam.desc": "在 {p.range} 格內的目標地點召喚不會移動的芒童（{p.baamHp} 生命、{p.baamArmor} 護甲），持續 {p.duration} 秒，每 {p.attackCooldown} 秒攻擊 {p.attackRange} 格內最近的敵人，造成 {dmg.zap}。最多同時 {p.maxCount} 隻。{p.charges} 充能，冷卻一次補滿全部充能。冷卻 {p.cooldown} 秒。",
  "skill.blizzard.name": "暴雪降臨",
  "skill.blizzard.desc": "在 {p.range} 格內的目標地點召喚暴風雪（{p.radius} 格），每 {p.waveInterval} 秒一波（{p.wavesBase}＋{p.wavesPerLevel}/級 波，四捨五入），每波造成 {dmg.wave}；你站在範圍內時每波得到 {p.shield.ap} AP 的護盾 {p.shieldTime} 秒。冷卻 {p.cooldown} 秒。",
  "skill.butchers_strike.name": "屠場重斬",
  "skill.butchers_strike.desc": "向前揮出屠刃（長 {p.length} 格），造成 {dmg.cleave}，使敵人移動速度 −{p.slow}% {p.slowTime} 秒，並重置普攻。被砍中的敵人 {p.killWindow} 秒內死亡會掉落肉塊，撿到回復 {p.heal.ap} AP 的生命，並使此記憶傷害 +{pct.ampPerMeat}（可累積）。冷卻 {p.cooldown} 秒。",
  "skill.coin_explosion.name": "金幣炸彈",
  "skill.coin_explosion.desc": "花掉目前金幣的 {pct.goldCost} 擲出金幣，碰到第一個敵人時爆炸（{p.radius} 格），造成 {dmg.blast} 並暈眩 {p.stun} 秒。每次爆炸後有 50% 機率讓此記憶的爆炸傷害翻倍（可一直累積，且會暴擊），否則累積歸零。沒有金幣時也能擲出。冷卻 {p.cooldown} 秒。",
  "skill.heros_return.name": "英雄歸來",
  "skill.heros_return.desc": "讀條 {p.channel} 秒（期間無敵）後回復 {p.aliveHeal.ap} AP 的生命，並永久獲得 {p.statBase}＋{p.statPerLevel}/級 攻擊力與法力，然後此記憶銷毀。受到致命傷時自動施放：倒地 {p.reviveTime} 秒（無敵）後起身並回復 {p.reviveHeal.ap} AP 的生命，此記憶銷毀。",
  "skill.light_explosion.name": "連鎖光爆",
  "skill.light_explosion.desc": "指定 {p.range} 格內的敵人（附近沒有敵人時指定自己），{p.delay} 秒後在其位置產生光爆（{p.radius} 格），造成 {dmg.burst} 並暈眩 {p.stun} 秒。若這次光爆打中的敵人有倒下的，就在原地重新預警、再爆一次（可一直連爆）。冷卻 {p.cooldown} 秒。",
  "skill.mental_corruption.name": "蝕心",
  "skill.mental_corruption.desc": "侵蝕 {p.range} 格內的目標與其周圍 {p.spreadRadius} 格內所有敵人的心智：各造成 {dmg.hit}，之後每 {p.tickInterval} 秒受到 {dmg.rot} 直到死亡（重複中彈會疊層、跳得更快）。中彈的敵人死亡時，此記憶冷卻縮減 {pct.refund}。冷卻 {p.cooldown} 秒。",
  "skill.multishot.name": "萬矢齊發",
  "skill.multishot.desc": "{p.duration} 秒內攻擊速度 +{p.hasteBase}%＋{p.hastePerLevel}%/級、移動速度 +{p.speed}%，並重置普攻。期間每次攻擊（攻擊效果）射出 {p.arrows} 支追蹤箭，每支造成 {dmg.arrow}（乘上攻擊效果強度），第一支會觸發攻擊效果。效果結束後才開始冷卻 {p.cooldown} 秒。",
  "skill.pyrana_fireball.name": "化身火球",
  "skill.pyrana_fireball.desc": "化為火球 {p.baseDuration} 秒：移動速度大增、護甲 +{p.armorBase}＋{p.armorPerLevel}/級、免疫火焰傷害與控場，期間不能施放其他記憶。碰到的敵人受到 {dmg.burn}（同一敵人每 {p.hitInterval} 秒一次），每次命中延長 {p.extendBase}＋{p.extendPerLevel}/級 秒（最多延長 {p.maxExtraBase}＋{p.maxExtraPerLevel}/級 秒）。{p.recastDelay} 秒後可再按提早結束。冷卻 {p.cooldown} 秒。",
  "skill.small_molten_core.name": "幼火龍",
  "skill.small_molten_core.desc": "被動：召喚一隻跟著你的幼火龍（{p.dragonHp} 生命、{p.dragonArmor} 護甲），你的普攻每命中一個敵人，牠就向該敵人吐火，造成 {dmg.breath}，並回復自己 {pct.healRatio} 最大生命。幼龍倒下後 {p.respawnCooldown} 秒重新召喚。施放：{p.empowerTime} 秒內幼龍的攻擊傷害 +{pct.empowerAmp}，並在命中處爆炸（{p.explosionRadius} 格）。冷卻 {p.cooldown} 秒。",
  "skill.spectre_bullet.name": "收魂彈",
  "skill.spectre_bullet.desc": "對 {p.range} 格內的目標射出魂彈，造成 {dmg.shot} 並觸發攻擊效果。若這一擊讓目標死亡，獲得 {p.dustBase}＋{p.dustPerLevel}/級 夢塵。冷卻 {p.cooldown} 秒。",
  "skill.beam_of_balance.name": "平衡光柱",
  "skill.beam_of_balance.desc": "讀條 {p.channel} 秒後升空 {p.duration} 秒並無敵，操控朝游標緩慢移動的平衡光柱（{p.radius} 格）：每秒對光柱內的敵人造成 {dmg.beam}；你站在光柱內時每秒回復 {p.heal.ap} AP 的生命。",
  "skill.big_chomp.name": "巨顎吞噬",
  "skill.big_chomp.desc": "讀條 {p.channel} 秒後咬向前方（{p.arcDeg}°、{p.radius} 格），造成 {dmg.bite}。每咬中一個目標回復 {p.heal.ad} AD 的生命、得到 {p.shield.ad} AD 的護盾 {p.shieldTime} 秒，並縮減冷卻 {p.cdPerHit} 秒；咬中首領時這些效果 +{pct.bossMult}。也會咬到你的召喚物（傷害減免 {pct.allyReduction}，同樣算一個目標）。冷卻 {p.cooldown} 秒。",
  "skill.burrow.name": "鑽地突襲",
  "skill.burrow.desc": "鑽入地下最多 {p.duration} 秒：無敵、可穿過敵人，移動速度 +{p.speedBase}%＋{p.speedPerLevel}%/級，期間不能施放其他記憶；再按可提早鑽出。鑽出時把 {p.radius} 格內的敵人擊飛並暈眩 {p.stun} 秒，造成 {dmg.emerge}。冷卻 {p.cooldown} 秒。",
  "skill.her_world.name": "化身黑洞",
  "skill.her_world.desc": "讀條 {p.channel} 秒後化為黑洞 {p.duration} 秒：護甲 +{p.armorBase}＋{p.armorPerLevel}/級、不可阻擋且不會死亡，期間不能施放其他記憶。所有敵人被拉向你，{p.touchRadius} 格內的敵人每 {p.tickInterval} 秒受到 {dmg.touch}。結束時黑洞爆炸（{p.blastRadius} 格），造成 {dmg.blast} 並暈眩 {p.stun} 秒。",
  "skill.hysteria.name": "狂亂爪擊",
  "skill.hysteria.desc": "讀條 {p.channel} 秒後狂暴 {p.duration} 秒（不可阻擋，期間不能普攻與施放其他記憶，迴避可以）：持續朝游標前衝並揮爪（攻速越高越快），每爪造成 {dmg.claw}，每爪中一個敵人回復 {p.heal.ad} AD 的生命；生命低於 {pct.healThreshold} 時回復 +{pct.healAmp}。每爪的第一個目標觸發攻擊效果。冷卻 {p.cooldown} 秒。",
  "skill.shout_of_oblivion.name": "湮滅戰吼",
  "skill.shout_of_oblivion.desc": "讀條 {p.channel} 秒（期間無敵）後向前方 {p.arcDeg}° 發出遺忘之咆（{p.radius} 格），對所有敵人造成 {dmg.shout} 並暈眩 {p.stun} 秒，自己向後退開。目前每一級獵殺威脅使傷害 +{pct.ampPerThreat} 並暴擊。",
  "skill.world_cracker.name": "毀滅光束",
  "skill.world_cracker.desc": "讀條 {p.channel} 秒後放出長 {p.length} 格的強力光束，每 {p.damageInterval} 秒對光束上的所有敵人造成 {dmg.beam}；光束會慢慢轉向游標。{p.uncancellable} 秒後再按停止，結束後才開始冷卻。冷卻 {p.cooldown} 秒。",
};

const BEHAVIOR_FIELDS = {
  lightningDance: ["cooldown", "range", "bounces"], orbOfLight: ["cooldown", "speed", "range"], phaseShift: ["cooldown", "range", "shockRadius"],
  pillarOfFlame: ["cooldown", "radius", "ticks"], repulsiveShield: ["cooldown", "durationBase", "targetLimit"], scattershot: ["cooldown", "count", "speed"],
  shadowOverdrive: ["cooldown", "missiles", "missileRange"], smite: ["cooldown", "radius", "delay"], somersault: ["cooldown", "jump", "critBase"],
  staticDischarge: ["cooldown", "chargeTime", "maxCharge"], summonLittleBaam: ["cooldown", "duration", "attackRange"],
  blizzard: ["cooldown", "radius", "waveInterval"], butchersStrike: ["cooldown", "length", "width"], coinExplosion: ["cooldown", "range", "radius"],
  herosReturn: ["cooldown", "channel", "reviveTime"], lightExplosion: ["cooldown", "delay", "radius"], mentalCorruption: ["cooldown", "range", "tickInterval"],
  multishot: ["cooldown", "duration", "arrows"], pyranaFireball: ["cooldown", "baseDuration", "radius"], smallMoltenCore: ["cooldown", "empowerTime", "explosionRadius"],
  spectreBullet: ["cooldown", "range", "speed"], beamOfBalance: ["cooldown", "duration", "radius"], bigChomp: ["cooldown", "radius", "arcDeg"],
  burrow: ["cooldown", "duration", "radius"], herWorld: ["cooldown", "duration", "touchRadius"], hysteria: ["cooldown", "duration", "clawInterval"],
  shoutOfOblivion: ["cooldown", "radius", "arcDeg"], worldCracker: ["cooldown", "length", "damageInterval"],
};
const NO_DMG = new Set(["somersault", "herosReturn"]);
const behaviors = Object.fromEntries(Object.entries(BEHAVIOR_FIELDS).map(([name, fields]) => [name, { kinds: ["skill"], validate: (p) => [...need(p, fields), ...(NO_DMG.has(name) ? [] : needDmg(p))] }]));

const fx = {
  // ===== 稀有 =====
  "skill.lightning_dance": { cast: [e("lightning/zap-hit", { at: "hero", speed: 1.6, light: 0.4 }), ...orbitAura(brief(0.4), { count: 3, speed: 2.6 })], strike: [e("lightning/zap-hit", { speed: 1.6, light: 0.45 })], end: [] }, // 躍霆：化為閃電、每次彈跳電擊
  "skill.orb_of_light": { cast: [], proj: [e("arcane/arcane-orb", { light: 0.4 })], proc: [e("fire/spirit-flame", { speed: 1.5, life: 0.7, light: 0.4 })], buff: [e("holy/heal", { at: "hero", speed: 1.4 })] }, // 曦珠：光球＋飛回的生命之火
  "skill.phase_shift": { cast: [], blink: [e("scifi/warp-out", { actor: "hero", at: "hero", speed: 2.2, life: 0.6 }), e("arcane/blink-in", { actor: "hero", at: "end", speed: 1.6 })], "strike.secondary": [], strike: [e("scifi/emp-blast", { speed: 2.4, life: 0.9, light: 0.35 })] }, // 換影：易位＋衝擊波
  "skill.pillar_of_flame": { cast: [], mark: [], strike: [e("impacts/ground-slam", { fit: "reach", speed: 1.8, light: 0.3 }), e("fire/fire-ring", { speed: 1.4, life: 2.4, light: 0.45 })], zone: [] }, // 焚柱：火焰旋柱持續燃燒（不用高聳的 flame-pillar 以免擋視野）
  // 斥盾：格擋範圍用 custom/guard-arc（正面 ±90°，照事件 halfArc；跟著英雄、收盾就收），原本的整圈力場看起來像全方位（使用者指示：盾類要正確顯示能擋的範圍）
  "skill.repulsive_shield": { buff: [e("custom/guard-arc", { at: "hero", follow: true, aim: true, fit: true, size: 2, evOpts: ["halfArc"], hold: "action", action: "guard", layer: "back", light: 0.25 })], proc: [e("impacts/parry", { at: "hero", turn: true, speed: 2 })], proj: [e("projectiles/energy-disc", { turn: true, opts: { size: 6 } })], end: [] }, // 斥盾：力場盾＋斥力圓盤
  "skill.scattershot": { cast: [], release: [e("impacts/bullet-impact", { at: "hero", turn: true, speed: 2, life: 0.5 })], proj: [e("projectiles/plasma-shot", { turn: true, opts: { size: 3 } })] }, // 散影彈：散射暗彈
  // 影能狂飆：從蓄勢到攻速加成結束，兩顆暗紫光點繞身快轉（使用者指示 2026-12-03：持續型增益期間身上要有特效；看的是蓄勢後才出現的攻速加成，
  //   蓄勢的 0.75 秒在播放器「等增益出現」的寬限內，所以光點從按下就有、不會在兩段加成之間斷掉）
  "skill.shadow_overdrive": { cast: [e("shadow/shadow-flames", { at: "hero", follow: true, hold: 0.7, layer: "back", light: 0.3 }), ...orbitAura(onBuff("shadowOverdriveHaste"), { count: 2, speed: 2 })] }, // 影馳：暗焰蓄勢＋追蹤暗彈
  // 霆罰（2026-11-30 時機修正）：holy/smite 從預警（mark，傷害前 p.delay＝0.5 秒）就開始落下，speed 1.08 → 落地（HIT 0.54 s）剛好是傷害那一刻；strike 不再重播一次。
  "skill.smite": { cast: [], mark: [e("arcane/rune-circle", { hold: 0.5, layer: "back", light: 0.2 }), e("holy/smite", { speed: 1.08, light: 0.5 })], strike: [] }, // 霆罰：預警符環＋落雷
  "skill.somersault": { buff: [e("arcane/blink-out", { actor: "hero", at: "hero", speed: 2 })], end: [e("impacts/heavy-landing", { at: "hero", speed: 2 })] }, // 騰翻：躍起與落地
  "skill.static_discharge": { charge: [...orbitAura({ hold: "charge" }, { count: 3, speed: 2.4, light: 0.35 }), ...riseAura({ hold: "charge" }, { count: 6 })], release: [], strike: [e("lightning/thunderclap", { at: "hero", fit: "reach", speed: 1.5, light: 0.45 })] }, // 積霆：蓄電＋雷鳴爆發
  "skill.little_baam": { zone: [e("critters/wisp", { life: 1.2, light: 0.35 }), e("holy/heal", { speed: 1.8, light: 0.3 })], "strike.secondary": [e("projectiles/laser-bolt", { at: "tip", turn: true, fit: "length", life: 0.2, light: 0.3 }), e("lightning/zap-hit", { at: "tip", speed: 1.8 })] }, // 芒童：召喚光＋芒童射向敵人的光束
  // ===== 傳說 =====
  // 霜暴（2026-11-30 修正）：場地＝俯視的冰色旋渦（圓心＝目標點，寬約 4 格＝判定半徑）整段持續；每波 fall＝圓內 6 根冰錐開始掉（skip 0.58 從斷裂前開始，speed 1.35 → 0.27 秒後著地＝傷害）；
  //   命中 strike＝貼地冰霜衝擊環（大小＝判定半徑）＋雪花。原本 poison-cloud 固定大小、icicle-fall 在傷害那一刻才開始掉（晚 0.43 秒）、只有一根。
  "skill.blizzard": { zone: [e("water/whirlpool", { hold: "seconds", layer: "back", light: 0.15, pal: ["#0c1430", "#162c5c", "#1f4f94", "#2f7fcc", "#58b4ec", "#9bdcff", "#d8f4ff", "#ffffff"] })], fall: [e("ice/icicle-fall", { skip: 0.58, speed: 1.35, light: 0.3 })], strike: [e("impacts/ground-slam", { fit: "reach", k: 1, speed: 1.6, light: 0.2, pal: ["#0c1430", "#162c5c", "#2f7fcc", "#58b4ec", "#9bdcff", "#d8f4ff", "#ffffff"] }), e("ice/snowflake-burst", { speed: 1.8, light: 0.3 })] }, // 霜暴：暴風雪旋渦＋每波冰錐
  "skill.butchers_strike": { cast: [], "strike.rect": [e("custom/cleave-crack", { at: "start", turn: true, fit: "length", fitWidth: "width", light: 0.45, color: "#e03a2a" }), e("impacts/ground-slam", { at: "tip", fitScale: true, k: 0.35, speed: 1.6, light: 0.3 }), e("impacts/crit-hit", { at: "mid", speed: 1.3, light: 0.35 })], strike: [], mark: [e("nature/healing-bloom", { speed: 1.2, light: 0.3 })], buff: [e("holy/heal", { at: "hero", speed: 1.4 })] }, // 屠刃：粗大的楔形刀光沿判定砍下 → 地面裂開、碎石與塵土往兩側噴＋遠端砸地與重擊星芒（原本 heavy-cleave 太小、像沒砍到，使用者 2026-12-04）＋肉塊
  "skill.coin_explosion": { cast: [], strike: [e("explosions/cartoon-pow", { speed: 1.8, light: 0.45 }), e("impacts/hit-spark")], stack: [e("impacts/crit-hit", { speed: 1.5 })], end: [] }, // 金爆：金幣炸開
  "skill.heros_return": { cast: [e("fire/spirit-flame", { at: "hero", follow: true, hold: 1, light: 0.35 })], charge: [e("fire/spirit-flame", { at: "hero", follow: true, hold: 4.5, light: 0.35 })], release: [e("holy/feather-burst", { at: "hero", speed: 1.5, light: 0.4 })] }, // 歸炬：腳下燈芯之火＋起身
  "skill.light_explosion": { cast: [], mark: [e("holy/halo", { life: 1.5, light: 0.3 })], strike: [e("holy/sunburst", { speed: 2.5, life: 0.8, light: 0.55 }), e("impacts/ground-slam", { fit: "reach", speed: 1.8, light: 0.3 })] }, // 輝爆：光環預警＋光爆
  "skill.mental_corruption": { cast: [], mark: [e("shadow/hex-sigil", { speed: 2.2, life: 1.2, light: 0.3 })], hit: [e("shadow/curse", { speed: 2, life: 1.2 })] }, // 蝕心：咒印
  // 萬矢齊發：整段期間四顆光點繞身（使用者指示 2026-12-03：持續型增益期間身上要有特效；原本的 status/haste 只有 1.2 秒，而且會把替身人形的殘影畫在英雄身上）
  "skill.multishot": { buff: [...orbitAura(onState("until"), { count: 4, speed: 1.4 })], proj: [e("projectiles/arrow", { turn: true })] }, // 連羽：追蹤箭
  "skill.pyrana_fireball": { buff: [...riseAura({ hold: "action", action: "fireball" }, { count: 8, color: "#ff8a3a" }), e("fire/fireball", { at: "hero", follow: true, hold: "action", action: "fireball", light: 0.45 })], strike: [], end: [] }, // 化焰球：化身火球（hold "action"：火球型態被命中延長、或再按提早結束，外觀都跟著；原本只看按鍵時的 3 秒，稽核 B14）
  "skill.small_molten_core": { buff: [e("explosions/implosion", { speed: 1.6, light: 0.4 })], zone: [e("fire/spirit-flame", { life: 1, light: 0.3 })], proc: [], proj: [e("fire/fireball", { turn: true })], "strike.small": [], strike: [e("explosions/small-explosion", { speed: 2, light: 0.3 })] }, // 熔心龍：幼龍吐火
  "skill.spectre_bullet": { cast: [], proj: [e("projectiles/bullet-tracer", { turn: true, opts: { length: 30 } })], hit: [e("critters/ghost", { speed: 2, life: 0.8 })], proc: [e("critters/ghost", { speed: 1.6, life: 0.9, dy: -4 })] }, // 魂彈：幽魂子彈
  // ===== 獨特 =====
  "skill.beam_of_balance": { cast: [], buff: [e("holy/halo", { at: "hero", follow: true, hold: 6, light: 0.3 })], zone: [e("arcane/rune-circle", { life: 0.3, layer: "back", light: 0.35 })], strike: [], end: [] }, // 衡光：升空光環＋移動的光圈
  "skill.big_chomp": { cast: [e("custom/jaw-chomp", { at: "hero", follow: true, aim: true, fit: "radius", size: 4, k: 1.05, light: 0.4, opts: { halfArc: Math.PI / 2, openTime: 0.3, holdOpen: 0.17 } })], strike: [e("impacts/crit-hit", { at: "tip", speed: 1.1 })] }, // 巨噬：讀條時兩排尖牙的巨顎在前方 180° 慢慢張開，傷害那一刻（讀條 0.5＋0.05 秒）猛力咬合、往內吸、迸出碎屑與血（使用者 2026-12-04「要有吞噬的感覺」）
  "skill.burrow": { cast: [], buff: [e("nature/quake", { at: "hero", speed: 1.8, life: 0.8, light: 0.2 })], zone: [], strike: [e("nature/earth-spike", { speed: 1.8, light: 0.3 }), e("impacts/ground-slam", { fit: "reach", speed: 1.6, light: 0.3 })] }, // 遁土：鑽地＋破土
  "skill.her_world": { cast: [], buff: [e("shadow/black-hole", { at: "hero", follow: true, hold: "stance", layer: "back", light: 0.35 })], strike: [e("shadow/dark-explosion", { fit: "reach", speed: 1.3, light: 0.5 }), e("impacts/ground-slam", { fit: "reach", speed: 1.5, light: 0.3 })] }, // 淵核：黑洞＋爆炸
  "skill.hysteria": { cast: [], buff: [...frenzyAura({ hold: "stance" }, { color: "#e02a2a" }), ...riseAura({ hold: "stance" }, { count: 6, color: "#ff5a4a" })], strike: [e("custom/crescent-slash", { at: "hero", aim: true, fit: "radius", k: 0.95, evOpts: ["halfArc", "stage"], light: 0.25, color: "#e8302a", opts: { claws: 3, blood: true } }), e("impacts/hit-spark", { at: "tip", speed: 1.6, light: 0.3, color: "#ff6050" })], end: [] }, // 狂爪：三道血紅爪痕甩出血滴（左右交替），狂暴期間身上心跳紅光、血色熱氣、血滴與怒紋（使用者 2026-12-04）
  "skill.shout_of_oblivion": { cast: [e("shadow/eclipse", { at: "hero", follow: true, hold: 1, light: 0.3 })], strike: [e("custom/cone-wave", { at: "origin", aim: true, fit: "radius", evOpts: ["halfArc"], light: 0.35 })], dash: [] }, // 忘咆：蝕日讀條＋照判定大小推出去的扇形衝擊波（原本固定大小的暗影觸手只蓋到 20 格扇形的一小塊）
  "skill.world_cracker": { cast: [e("lightning/charge-up", { at: "hero", follow: true, hold: 0.6 })], buff: [], strike: [e("custom/energy-beam", { at: "hero", dy: -8, follow: true, ahead: 1.25, turn: true, fit: "length", sustain: true, life: 0.15, light: 0.45, opts: { width: 12 } })], end: [] }, // 裂界光：持續光束（sustain：每 0.05 秒的判定延長同一道光束，長度＝判定長度、跟著英雄；原本 arcane-beam 長度固定且偏離，稽核 C0）
};

// 跨房保留的技能狀態（src/sim/hero.js 讀、src/run/session.js 寫回 run.itemState）：屠刃的肉增傷、金爆的倍率
for (const d of definitions) { if (d.id === "skill.butchers_strike") d.persistKeys = ["amp"]; if (d.id === "skill.coin_explosion") d.persistKeys = ["mult"]; }

export default { definitions, locale, behaviors, fx, essenceFx: {} };
