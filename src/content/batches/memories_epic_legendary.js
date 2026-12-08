// 內容批次「memories_epic_legendary」（規格資料夾補齊，2026-11-27 夜）。格式見 src/content/batches/index.js 檔頭。
// 本檔＝可掉落的史詩記憶 skill.0035–0056（規格 St_E_*，slot "any"、rarity "epic"）；傳說記憶由另一批次負責。
// 數值照規格包 spec/skills/St_E_*.md 與 assets/by_type/Ai_E_*／Se_E_*.json；ScalingValue 的 basicAddedMultiplierPerLevel ÷ 0.25 ＝ m。
// 名稱：規格包沒有原創名，全部「本作命名」。處理器在 src/sim/batches/memories_epic_legendary_a.js／_b.js（行為名以 ep 開頭）。

import { onState, orbitAura, riseAura, ringAura, glintAura, heldFx } from "../buff_fx.js"; // 持續型增益的身上特效零件
const e = (fx, o = {}) => ({ fx, ...o });
const need = (params, fields) => fields.filter((f) => typeof params[f] !== "number" || !Number.isFinite(params[f])).map((f) => `參數 ${f} 必須是數字`);
const needDmg = (params, names) => names.filter((n) => !params.dmg?.[n]).map((n) => `params.dmg.${n} 必須存在`);
const skill = (key, behavior, src, extra) => ({
  id: `skill.${key}`, kind: "skill", slot: "any", rarity: "epic", behavior, nameKey: `skill.${key}.name`, descKey: `skill.${key}.desc`, sourceRef: src, ...extra,
});

const definitions = [
  // 倒懸（本作命名）← St_E_AntiGravity
  skill("anti_gravity", "epAntiGravity", "skill.0035", {
    icon: { shape: "orb", hue: "#b9a0ff" }, fx: { color: "#c4adff", style: "light" },
    params: { cooldown: 14, channel: 0.1, range: 8, radius: 4.2, liftTime: 1.55, descendTime: 0.1, dmgDelay: 0.08, bindPost: 0.5, dmg: { slam: { ap: 4, attackEffect: 0, proc: 0.65 } } },
  }),
  // 燼閃（本作命名）← St_E_Blink
  skill("blink_burst", "epBlinkBurst", "skill.0036", {
    icon: { shape: "wind", hue: "#ff9050" }, fx: { color: "#ff8a40", style: "fire" },
    params: { cooldown: 5.5, blinkDelay: 0.1, range: 4.75, radius: 2.5, cooldownCutPerEnemy: 0.13, dmg: { burst: { ap: 2.44, element: "fire", attackEffect: 0, proc: 1 } } },
  }),
  // 躍光鏈（本作命名）← St_E_ChainLightning
  skill("chain_lightning", "epChainLightning", "skill.0037", {
    icon: { shape: "bolt", hue: "#fff0a0" }, fx: { color: "#fff4b0", style: "light" },
    params: { cooldown: 16, channel: 0.15, post: 0.1, range: 10, speed: 140, maxChains: 5, chainRadius: 6 /* 規格 chainRange 半徑 6 */, chainDelay: 0.05,
      dmg: { first: { ap: 4, element: "light", attackEffect: 0, proc: 1 }, chain: { ap: 1.85, element: "light", attackEffect: 0, proc: 0.5 } } },
  }),
  // 血蔓攫（本作命名）← St_E_ClutchesOfMalice
  skill("clutches_of_malice", "epClutches", "skill.0038", {
    icon: { shape: "heart", hue: "#c03050" }, fx: { color: "#d04060", style: "shadow" },
    params: { cooldown: 11, channel: 0.1, post: 0.1, range: 10, radiusBase: 4, radiusPerLevel: 0.36, targetsBase: 3, targetsPerLevel: 0.5, sustain: 1, extraRoot: 1, lineTime: 0.25, pullTime: 0.1, pullScatter: 1.25,
      dmg: { grab: { ap: 0.8, attackEffect: 0, proc: 0.8 }, pull: { ap: 2, attackEffect: 0, proc: 0.8 } } },
  }),
  // 赤冥槍（本作命名）← St_E_CrimsonLance
  skill("crimson_lance", "epCrimsonLance", "skill.0039", {
    icon: { shape: "thrust", hue: "#c02040" }, fx: { color: "#e03050", style: "shadow" },
    params: { cooldown: 16, channel: 0.5, length: 11, radius: 1.3, speed: 40, bossHpRatio: 0.15, dmg: { lance: { ad: 4.5, element: "dark", attackEffect: 0, proc: 1 } } },
  }),
  // 劫火隕星（本作命名）← St_E_DoomsdayMeteor（終極）
  skill("doomsday_meteor", "epDoomsdayMeteor", "skill.0040", {
    skillType: "ultimate",
    icon: { shape: "flame", hue: "#ff5020" }, fx: { color: "#ff6a30", style: "fire" },
    params: { cooldown: 50 /* 使用者調整：終極充能需求減半（規格 100） */, channel: 3, post: 0.25, range: 15, radius: 7, fallDelay: 2, stun: 3, knockback: 1.25, subCount: 16, subSpeed: 5, subRadius: 0.5, subRange: 35,
      dmg: { meteor: { ap: 16, element: "fire", attackEffect: 0, proc: 1 }, ember: { ap: 1.5, m: 0, element: "fire", attackEffect: 0, proc: 1 } } },
  }),
  // 殉光（本作命名）← St_E_FinalExplosion
  skill("final_explosion", "epFinalExplosion", "skill.0041", {
    icon: { shape: "star", hue: "#fff0b0" }, fx: { color: "#fff2c0", style: "light" },
    params: { cooldown: 3, duration: 2, speedBase: 20, speedPerLevel: 5, armorBase: 60, armorPerLevel: 15, selfDamageRatio: 0.4, selfDamageMax: 0.8, selfSlowTime: 1, radius: 6.5, blastDelay: 0.125, stun: 2.5, deadAmp: 1.5,
      dmg: { blast: { ap: 8.5, bonusHp: 1, element: "light", attackEffect: 0, proc: 1 } } },
  }),
  // 焰流（本作命名）← St_E_FlameJet
  skill("flame_jet", "epFlameJet", "skill.0042", {
    icon: { shape: "flame", hue: "#ffa040" }, fx: { color: "#ff9a3a", style: "fire" },
    params: { cooldown: 11.5, channel: 0.125, waves: 20, waveGap: 0.125, duration: 2.5, turnDegPerSec: 70, uncancellable: 0.5, startFront: 1.2, length: 10, width: 2.7, minHitInterval: 0.125,
      dmg: { jet: { ap: 0.42, element: "fire", attackEffect: 0, proc: 0.375 } } },
  }),
  // 刈印（本作命名）← St_E_Harvest
  skill("harvest_mark", "epHarvest", "skill.0043", {
    icon: { shape: "leaf", hue: "#d8c070" }, fx: { color: "#e0c878", style: "steel" },
    params: { cooldown: 12.5, ampPerStrength: 0.25, slow: 0.6, slowTime: 1.5, healAd: 0.2, healM: 0.75, dmg: { detonate: { ad: 1, attackEffect: 0, proc: 1 } } },
  }),
  // 斷罪巨劍（本作命名）← St_E_JusticeGuillotine（終極）
  skill("justice_guillotine", "epJusticeGuillotine", "skill.0044", {
    skillType: "ultimate",
    icon: { shape: "blade", hue: "#e8d080" }, fx: { color: "#ffe090", style: "steel" },
    params: { cooldown: 50 /* 使用者調整：終極充能需求減半（規格 100） */, range: 7.5, radius: 3.2 /* 規格 range 碰撞半徑（施放提示 3） */, dashTime: 0.6, destGap: 2.5, descendTime: 0.08, postDelay: 0.15, dmgAmplitude: 2, maxTotal: 4, critThreshold: 1.2,
      dmg: { slam: { ad: 8, type: "physical", attackEffect: 0, proc: 0.5 } } },
  }),
  // 鱗雷祝（本作命名）← St_E_LizardlyBlessing
  skill("lizardly_blessing", "epLizardly", "skill.0045", {
    icon: { shape: "paw", hue: "#8fe0a0" }, fx: { color: "#c0ffb0", style: "light" },
    params: { cooldown: 8, duration: 6, speed: 25, hasteBase: 20, hastePerLevel: 5, takenBase: 0.07, takenPerLevel: 0.03, goldBase: 1.5, goldPerLevel: 0.5,
      dmg: { shock: { ap: 1.25, element: "light", attackEffect: 0, proc: 1, chain: true } } },
  }),
  // 淨域（本作命名）← St_E_MassCleanse
  skill("mass_cleanse", "epMassCleanse", "skill.0046", {
    icon: { shape: "heart", hue: "#fff0d0" }, fx: { color: "#fff6d8", style: "light" },
    params: { cooldown: 10, range: 9, radius: 3.5, unstoppable: 1.5, healAp: 0.8,
      impactDelay: 0.39, // 假設（2026-11-30）：規格是立即命中；改成畫面 holy/smite 落地（HIT 0.54 ÷ speed 1.4）時才結算，傷害數值不變
      dmg: { cleanse: { ap: 3, element: "light", attackEffect: 0, proc: 1 } } },
  }),
  // 祕匕（本作命名）← St_E_MysticDagger
  skill("mystic_dagger", "epMysticDagger", "skill.0047", {
    icon: { shape: "blade", hue: "#c0a0ff" }, fx: { color: "#c8b0ff", style: "steel" },
    params: { cooldown: 6, channel: 0.1, length: 10, radius: 0.75, speed: 30, cutBase: 0.9, cutPerLevel: 0.1, dmg: { dagger: { ap: 3.5, m: 0.75, attackEffect: 1, proc: 1 } } },
  }),
  // 永霜境（本作命名）← St_E_Permafrost（終極）
  skill("permafrost", "epPermafrost", "skill.0048", {
    skillType: "ultimate",
    icon: { shape: "frost", hue: "#a0e0ff" }, fx: { color: "#b0e8ff", style: "frost" },
    params: { cooldown: 50 /* 使用者調整：終極充能需求減半（規格 100） */, castDelay: 0.5, postDelay: 0.75, radius: 25, shieldAp: 3, armor: 100, maxLayers: 3, shieldTime: 10, chilledAmp: 1, stun: 15, dmg: { freeze: { ap: 5, element: "cold", attackEffect: 0, proc: 0.35 } } },
  }),
  // 回溯（本作命名）← St_E_Rewind
  skill("rewind_memory", "epRewind", "skill.0049", {
    icon: { shape: "spin", hue: "#c0d8ff" }, fx: { color: "#d0e0ff", style: "light" },
    params: { cooldown: 12, cutBase: 4, cutPerLevel: 1.5, duration: 8, armedTime: 3 /* 假設：本作沒有施放實例，以被消耗後 3 秒內該槽的命中代表「追蹤中的實例」 */, echoDelay: 0.25, dmg: { echo: { ap: 1.6, attackEffect: 0, proc: 1, chain: true } } },
  }),
  // 焰刃突（本作命名）← St_E_SearingCharge
  skill("searing_charge", "epSearingCharge", "skill.0050", {
    icon: { shape: "wind", hue: "#ff7040" }, fx: { color: "#ff7a40", style: "fire" },
    params: { cooldown: 9, channel: 0.125, windup: 0.1, length: 7.5, dashTime: 0.15, radius: 1.5, knockback: 0.75, secondDelay: 0.35, killGrace: 0.5,
      dmg: { slash: { ap: 0.6, element: "fire", attackEffect: 0, proc: 1 }, sear: { ap: 2.4, element: "fire", attackEffect: 0, proc: 1 } } },
  }),
  // 影連矢（本作命名）← St_E_ShadowVolley
  skill("shadow_volley", "epShadowVolley", "skill.0051", {
    icon: { shape: "arrow", hue: "#9070d0" }, fx: { color: "#a080ff", style: "shadow" },
    params: { cooldown: 10, durationBase: 1.2, durationPerLevel: 0.1, shotsBase: 6, shotsPerLevel: 0.5, length: 16, radius: 0.75, speed: 40, startFront: 1.15,
      dmg: { bolt: { ad: 0.6, element: "dark", attackEffect: 0, proc: 1 } } },
  }),
  // 暗弧刃（本作命名）← St_E_SliceThroat
  skill("slice_throat", "epSliceThroat", "skill.0052", {
    icon: { shape: "blade", hue: "#8a60d0" }, fx: { color: "#9a70e0", style: "shadow" },
    params: { cooldown: 7, channel: 0.5, arcDeg: 120, radius: 5, innerRadius: 4.5, outerFrom: 4 /* 規格 outerRange 前緣帶 4–5、range 扇形 4.5 */, healMissingPerHit: 0.08, cooldownCutPerHit: 0.2,
      dmg: { inner: { ad: 0.65, element: "dark", attackEffect: 0, proc: 1 }, outer: { ad: 2.5, element: "dark", attackEffect: 0.5, proc: 1 } } },
  }),
  // 冥衝（本作命名）← St_E_StygianRush
  skill("stygian_rush", "epStygianRush", "skill.0053", {
    icon: { shape: "fist", hue: "#8050c0" }, fx: { color: "#9060e0", style: "shadow" },
    params: { cooldown: 11, chargeTime: 1.2, timeout: 3.5, cancelRefund: 0.7, fullGrace: 0.95, lengthMin: 3, lengthMax: 8.5, dashSpeed: 50, radius: 2.5 /* 假設 */, stun: 1, knockback: 1.25,
      shieldAd: 0.6, shieldM: 0.75, shieldTime: 3, shieldBossAmp: 2,
      dmg: { min: { ad: 1, type: "physical", element: "dark", attackEffect: 1, proc: 1 }, max: { ad: 6, type: "physical", element: "dark", attackEffect: 1, proc: 1 } } },
  }),
  // 幽鋒（本作命名）← St_E_UmbralEdge
  skill("umbral_edge", "epUmbralEdge", "skill.0054", {
    icon: { shape: "eye", hue: "#9070e0" }, fx: { color: "#a080f0", style: "shadow" },
    params: { cooldown: 10, duration: 7, critBase: 0.2, critPerLevel: 0.05, meleeAmp: 0.25, hitDelay: 0.15, dmg: { edge: { ad: 0.3, m: 0.6, element: "dark", attackEffect: 0, proc: 0.66, chain: true } } },
  }),
  // 隱斬（本作命名）← St_E_VileStrike
  skill("vile_strike", "epVileStrike", "skill.0055", {
    icon: { shape: "spin", hue: "#a050c0" }, fx: { color: "#b060d0", style: "shadow" },
    params: { cooldown: 6, range: 11, radius: 2.5, dashTime: 0.25, strikeDelay: 0.1, stun: 1, lowHp: 0.5, lowHpAmp: 0.5, dmg: { slash: { ad: 2, element: "dark", attackEffect: 1, proc: 1 } } },
  }),
  // 凜墜（本作命名）← St_E_WinterDive
  skill("winter_dive", "epWinterDive", "skill.0056", {
    icon: { shape: "frost", hue: "#c0f0ff" }, fx: { color: "#c8f0ff", style: "frost" },
    params: { cooldown: 12, channel: 0.1, range: 10, radius: 4.6 /* 規格 range 碰撞半徑（施放提示 4.5） */, airTime: 0.35, descendTime: 0.05, stun: 1.5, dmg: { dive: { ap: 3.4, element: "cold", attackEffect: 0, proc: 1 } } },
  }),
];

const locale = {
  "skill.anti_gravity.name": "反重力",
  "skill.anti_gravity.desc": "反轉目標地點（{p.range} 格內）的重力：半徑 {p.radius} 格內的敵人浮空 {p.liftTime} 秒（暈眩），之後被猛力摔下，受到 {dmg.slam}。冷卻 {p.cooldown} 秒。",
  "skill.blink_burst.name": "閃現爆破",
  "skill.blink_burst.desc": "{p.blinkDelay} 秒後瞬移到游標處（最遠 {p.range} 格），對周圍 {p.radius} 格的敵人造成 {dmg.burst}；每命中一個敵人，冷卻縮減 {pct.cooldownCutPerEnemy}。冷卻 {p.cooldown} 秒。",
  "skill.chain_lightning.name": "連鎖閃電",
  "skill.chain_lightning.desc": "對 {p.range} 格內的目標放出閃電：首擊 {dmg.first}，之後在 {p.chainRadius} 格內彈跳最多 {p.maxChains} 次，每次 {dmg.chain}（優先跳向被打最少的敵人）。冷卻 {p.cooldown} 秒。",
  "skill.clutches_of_malice.name": "血色觸手",
  "skill.clutches_of_malice.desc": "在目標地點（{p.range} 格內）召喚血觸手，抓住半徑 {p.radiusBase} 格（每級 +{p.radiusPerLevel}）內生命最高的 {p.targetsBase} 個敵人（每級 +{p.targetsPerLevel}）並定身：觸手連上時 {dmg.grab}，{p.sustain} 秒後把它們拉到中心再造成 {dmg.pull}。冷卻 {p.cooldown} 秒。",
  "skill.crimson_lance.name": "赤紅巨槍",
  "skill.crimson_lance.desc": "{p.channel} 秒後擲出貫穿的巨大長槍（{p.length} 格）：{dmg.lance}。命中首領時額外造成其最大生命 {pct.bossHpRatio} 的傷害並暴擊，長槍插在首領身上、這個記憶隨即消失；首領倒下時掉出首領的專屬獎勵（沒有就還你這把長槍，等級不變）。冷卻 {p.cooldown} 秒。",
  "skill.doomsday_meteor.name": "劫火隕星",
  "skill.doomsday_meteor.desc": "引導 {p.channel} 秒（可移動），{p.fallDelay} 秒後巨大火球砸向目標地點（{p.range} 格內、半徑 {p.radius} 格）：{dmg.meteor} 並暈眩 {p.stun} 秒，再向四周散出 {p.subCount} 顆小火球，各 {dmg.ember}。站在落點範圍內的自己也會受到同樣的傷害（不會致死）與暈眩。",
  "skill.final_explosion.name": "捨身自爆",
  "skill.final_explosion.desc": "蓄力 {p.duration} 秒：移速 +{p.speedBase}%（每級 +{p.speedPerLevel}%）、護甲 +{p.armorBase}（每級 +{p.armorPerLevel}）。之後犧牲 {pct.selfDamageRatio} 最大生命引發爆炸（半徑 {p.radius} 格）：{dmg.blast} 並暈眩 {p.stun} 秒。若爆炸時你已倒下，爆炸傷害 +{pct.deadAmp}（犧牲無視護盾與無敵，會致死，小心使用）。蓄力結束後才開始冷卻 {p.cooldown} 秒。",
  "skill.flame_jet.name": "烈焰噴流",
  "skill.flame_jet.desc": "噴出火焰 {p.duration} 秒（長 {p.length} 格，方向緩慢追向游標；可移動）：火焰中的敵人每 {p.minHitInterval} 秒受到 {dmg.jet}。噴完才開始冷卻 {p.cooldown} 秒。",
  "skill.harvest_mark.name": "收割時刻",
  "skill.harvest_mark.desc": "裝備時：攻擊效果會在敵人身上留下可無限疊加的印記。施放：引爆所有印記，造成 {dmg.detonate}，每多 1 點強度傷害 +{pct.ampPerStrength}（3 點以上暴擊），並緩速 {pct.slow} {p.slowTime} 秒；被引爆而死的敵人讓你回復 {p.healAd} AD 生命。沒有印記時無法施放。冷卻 {p.cooldown} 秒。",
  "skill.justice_guillotine.name": "審判巨劍",
  "skill.justice_guillotine.desc": "衝向 {p.range} 格內的目標敵人（不可阻擋），在它的位置砸下巨劍：半徑 {p.radius} 格內 {dmg.slam} 並擊飛。依目標失去的生命最多 ×{p.dmgAmplitude}、依自己失去的生命最多 ×{p.dmgAmplitude}（兩者相乘，最多 ×{p.maxTotal}；超過 ×1.2 暴擊）。",
  "skill.lizardly_blessing.name": "冒險狂熱",
  "skill.lizardly_blessing.desc": "{p.duration} 秒內：移速 +{p.speed}%、攻速 +{p.hasteBase}%（每級 +{p.hastePerLevel}%），但受到敵人的傷害 +{pct.takenBase}（每級 +{pct.takenPerLevel}）。期間第一次傷害每個敵人時放出電擊，造成 {dmg.shock}；每擊敗一個敵人得到 {p.goldBase} 金幣（每級 +{p.goldPerLevel}）。冷卻 {p.cooldown} 秒。",
  "skill.mass_cleanse.name": "群體淨化",
  "skill.mass_cleanse.desc": "淨化目標地點（{p.range} 格內、半徑 {p.radius} 格）：敵人受到 {dmg.cleanse} 並被短暫擊飛；站在範圍內的你與隊友得到 {p.unstoppable} 秒不可阻擋、移除大部分負面狀態，每移除一種元素狀態回復 {p.healAp} AP 生命。冷卻 {p.cooldown} 秒。",
  "skill.mystic_dagger.name": "秘法飛刀",
  "skill.mystic_dagger.desc": "擲出秘法飛刀（{p.length} 格）：對第一個命中的敵人造成 {dmg.dagger} 並觸發攻擊效果；命中時所有記憶的冷卻減少 {p.cutBase} 秒（每級 +{p.cutPerLevel}）。冷卻 {p.cooldown} 秒。",
  "skill.permafrost.name": "萬年封凍",
  "skill.permafrost.desc": "得到 {p.shieldAp} AP 護盾與 +{p.armor} 護甲 {p.shieldTime} 秒（效果中再施放：刷新時間、護甲最多疊 {p.maxLayers} 層、護盾補回首次的量），{p.castDelay} 秒後以自己為中心釋放極寒（半徑 {p.radius} 格）：{dmg.freeze}，已寒冷的敵人傷害 +{pct.chilledAmp}，並冰凍暈眩 {p.stun} 秒（期間持續寒冷）。",
  "skill.rewind_memory.name": "時光回溯",
  "skill.rewind_memory.desc": "上一個使用的記憶（Q/W/E/R）冷卻減少 {p.cutBase} 秒（每級 +{p.cutPerLevel}）；{p.duration} 秒內施放的下一個記憶被強化：第一次打到每個敵人時，{p.echoDelay} 秒後再造成 {dmg.echo}。還沒用過其他記憶時無法施放。冷卻 {p.cooldown} 秒。",
  "skill.searing_charge.name": "烈焰突斬",
  "skill.searing_charge.desc": "以火焰劍向前突進斬過敵人（{p.length} 格）：{dmg.slash} 並擊退，{p.secondDelay} 秒後再受 {dmg.sear}。突進距離與傷害隨移速倍率提高；被突進打到的敵人在第二擊後 {p.killGrace} 秒內死亡則重置冷卻。冷卻 {p.cooldown} 秒。",
  "skill.shadow_volley.name": "暗影連射",
  "skill.shadow_volley.desc": "引導 {p.durationBase} 秒（每級 +{p.durationPerLevel}；攻速越高越短，可移動），連續射出 {p.shotsBase} 發暗影彈（每級 +{p.shotsPerLevel}，再 ×(1+暴擊率)），每發對第一個命中的敵人造成 {dmg.bolt}。冷卻 {p.cooldown} 秒。",
  "skill.slice_throat.name": "割喉暗刃",
  "skill.slice_throat.desc": "{p.channel} 秒後向前揮出 {p.arcDeg}° 暗影刃（{p.innerRadius} 格）：{dmg.inner}；被刃的前緣（{p.outerFrom}～{p.radius} 格）打到的敵人改受 {dmg.outer} 並暴擊、觸發攻擊效果，每個前緣命中回復 {pct.healMissingPerHit} 已失去生命、冷卻縮減 {pct.cooldownCutPerHit}。冷卻 {p.cooldown} 秒。",
  "skill.stygian_rush.name": "黑暗衝鋒",
  "skill.stygian_rush.desc": "按住蓄積黑暗（可移動，最多 {p.timeout} 秒），放開向前衝刺 {p.lengthMin}–{p.lengthMax} 格，撞上第一個敵人時打擊它與周圍的敵人：{dmg.min}～{dmg.max}（依蓄力時間，{p.chargeTime} 秒最大），暈眩 {p.stun} 秒並觸發攻擊效果；每命中一個敵人得到 {p.shieldAd} AD 護盾 {p.shieldTime} 秒（首領 ×3）。冷卻 {p.cooldown} 秒。",
  "skill.umbral_edge.name": "黑暗之刃",
  "skill.umbral_edge.desc": "重置普攻；{p.duration} 秒內武器帶有黑暗之力：暴擊率 +{pct.critBase}（每級 +{pct.critPerLevel}），每次觸發攻擊效果時追加 {dmg.edge}（依攻擊效果強度；近戰角色 +{pct.meleeAmp}）。效果結束才開始冷卻 {p.cooldown} 秒。",
  "skill.vile_strike.name": "瞬身暗殺",
  "skill.vile_strike.desc": "隱身瞬間移動到目標地點（最遠 {p.range} 格，移動期間無敵），{p.strikeDelay} 秒後斬擊周圍 {p.radius} 格的敵人：{dmg.slash}、暈眩 {p.stun} 秒並觸發攻擊效果；對生命低於 {pct.lowHp} 的敵人傷害 +{pct.lowHpAmp} 並暴擊。冷卻 {p.cooldown} 秒。",
  "skill.winter_dive.name": "寒潮俯衝",
  "skill.winter_dive.desc": "躍上高空（無敵），落向目標地點（最遠 {p.range} 格）：半徑 {p.radius} 格內 {dmg.dive}，擊飛並暈眩 {p.stun} 秒。冷卻 {p.cooldown} 秒。",
};

// 行為驗證：關鍵數值與傷害段
const v = (fields, dmg = []) => ({ kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", ...fields]), ...needDmg(p, dmg)] });
const behaviors = {
  epAntiGravity: v(["range", "radius", "liftTime"], ["slam"]),
  epBlinkBurst: v(["range", "radius", "cooldownCutPerEnemy"], ["burst"]),
  epChainLightning: v(["range", "maxChains", "chainRadius"], ["first", "chain"]),
  epClutches: v(["range", "radiusBase", "targetsBase", "sustain"], ["grab", "pull"]),
  epCrimsonLance: v(["length", "speed", "bossHpRatio"], ["lance"]),
  epDoomsdayMeteor: v(["channel", "radius", "fallDelay", "subCount"], ["meteor", "ember"]),
  epFinalExplosion: v(["duration", "selfDamageRatio", "radius"], ["blast"]),
  epFlameJet: v(["waves", "waveGap", "length", "width"], ["jet"]),
  epHarvest: v(["ampPerStrength", "slow"], ["detonate"]),
  epJusticeGuillotine: v(["range", "radius", "dmgAmplitude"], ["slam"]),
  epLizardly: v(["duration", "speed", "hasteBase"], ["shock"]),
  epMassCleanse: v(["range", "radius", "unstoppable"], ["cleanse"]),
  epMysticDagger: v(["length", "speed", "cutBase"], ["dagger"]),
  epPermafrost: v(["castDelay", "radius", "stun"], ["freeze"]),
  epRewind: v(["cutBase", "duration"], ["echo"]),
  epSearingCharge: v(["length", "dashTime", "radius"], ["slash", "sear"]),
  epShadowVolley: v(["durationBase", "shotsBase", "speed"], ["bolt"]),
  epSliceThroat: v(["channel", "radius", "outerFrom"], ["inner", "outer"]),
  epStygianRush: v(["chargeTime", "timeout", "lengthMax"], ["min", "max"]),
  epUmbralEdge: v(["duration", "critBase"], ["edge"]),
  epVileStrike: v(["range", "radius", "dashTime"], ["slash"]),
  epWinterDive: v(["range", "radius", "airTime"], ["dive"]),
};

// 特效配方（依名稱與說明挑 pixelfx；第一個特效盡量不和其他技能重複）
const fx = {
  "skill.anti_gravity": { cast: [], zone: [e("shadow/black-hole", { once: 1.7, layer: "back", light: 0.2 }), e("arcane/rune-circle", { fit: true, once: 1.7, layer: "back", light: 0.2 })], strike: [e("custom/dirt-burst", { fit: true, speed: 1.3, light: 0.3 }), e("impacts/heavy-landing", { speed: 1.3, light: 0.3 })] }, // 倒懸：重力反轉的漩渦＋摔落
  "skill.blink_burst": { cast: [], blink: [e("arcane/blink-in", { actor: "hero", at: "end", speed: 1.6 }), e("arcane/blink-out", { actor: "hero", speed: 1.6 })], strike: [e("arcane/blink-out", { actor: "hero", speed: 2, life: 0.5, light: 0.45 }), e("fire/fire-ring", { speed: 2.2, opts: { reach: 34 }, light: 0.3 })] }, // 燼閃：瞬移＋火環爆發
  "skill.chain_lightning": { cast: [], strike: [e("lightning/chain-lightning", { at: "mid", turn: true, speed: 1.6, light: 0.35 }), e("lightning/zap-hit", { at: "tip", speed: 1.5 })], "strike.secondary": [e("lightning/chain-lightning", { at: "mid", turn: true, speed: 2, light: 0.25 }), e("lightning/zap-hit", { at: "tip", speed: 1.8 })] }, // 躍光鏈：彈跳閃電
  "skill.clutches_of_malice": { cast: [], strike: [e("shadow/grasping-hands", { fit: true, k: 0.9, speed: 1.3, light: 0.25 }), e("shadow/shadow-tendrils", { fit: true, k: 0.9, speed: 1.3 })], "strike.secondary": [e("status/bleeding", { speed: 1.6 })] }, // 血蔓攫：血觸手抓取＋拉回
  "skill.crimson_lance": { cast: [], proj: [e("ice/ice-lance", { turn: true, opts: { length: 34 } })], hit: [e("impacts/bullet-impact", { speed: 1.4 }), e("shadow/dark-explosion", { speed: 1.8, light: 0.3 })], mark: [] }, // 赤冥槍：赤色巨槍
  "skill.doomsday_meteor": { cast: [e("arcane/spell-charge", { at: "hero", follow: true, hold: 3, light: 0.3 })], charge: [], zone: [], release: [], strike: [e("fire/meteor", { speed: 1.2, light: 0.6 }), e("explosions/big-explosion", { light: 0.5 })], proj: [e("fire/fireball", { turn: true, opts: { radius: 2 } })] }, // 劫火隕星：引導＋隕石＋散射火球
  "skill.final_explosion": { buff: [e("holy/halo", { at: "hero", follow: true, hold: 2, light: 0.3 })], strike: [e("explosions/big-explosion", { speed: 1.2, light: 0.5 }), e("holy/sunburst", { life: 0.7, light: 0.6 })] }, // 殉光：蓄光＋自爆光爆
  "skill.flame_jet": { cast: [], zone: [e("fire/flamethrower", { at: "hero", turn: true, follow: true, fit: true, life: 0.45, light: 0.35 })], strike: [] }, // 焰流：噴火
  "skill.harvest_mark": { cast: [], mark: [e("status/cursed", { life: 1.2 })], strike: [e("shadow/necro-skulls", { life: 0.5, speed: 1.5, light: 0.3 }), e("explosions/implosion", { speed: 1.5, light: 0.35 })] }, // 刈印：印記＋引爆
  "skill.justice_guillotine": { dash: [], strike: [e("custom/cleave-crack", { ahead: -3.2, turn: true, fit: true, k: 2, light: 0.4, opts: { width: 30 } }), e("impacts/ground-slam", { fit: true, speed: 1.4, light: 0.4 })] }, // 審判巨劍：巨劍從圓形判定的近緣砍到遠緣（ahead＝-半徑 params.radius、長＝直徑）＋砸地（原本側視的 heavy-cleave 往前偏、不在判定上，稽核 A3，票 #14）
  // 鱗雷祝：整段期間兩顆電光繞身快轉（使用者指示 2026-12-03：持續型增益期間身上要有特效；原本的 lightning/electrified 只有 1.2 秒，而且會把替身人形畫在英雄身上）
  "skill.lizardly_blessing": { buff: [e("lightning/ball-lightning", { at: "hero", follow: true, life: 1, light: 0.25 }), ...orbitAura(onState("until"), { count: 2, speed: 2.2 })], strike: [e("lightning/lightning-strike", { skip: 0.7, speed: 1.6, light: 0.3 })] }, // 鱗雷祝：帶電祝福＋電擊（skip 0.7：略過前導，第一道雷 0.76 s 在傷害後約 0.04 秒落下；2026-11-30 時機修正）
  "skill.mass_cleanse": { fall: [e("holy/smite", { speed: 1.4, light: 0.5 })], strike: [e("nature/healing-bloom", { speed: 1.4, light: 0.4 })], buff: [e("holy/feather-burst", { at: "hero", speed: 1.4 })] }, // 淨域：聖光落下（fall，按鍵時開始，impactDelay 後落地）→ 落地時傷害＋淨化之花
  "skill.mystic_dagger": { cast: [], proj: [e("projectiles/energy-disc", { turn: true, opts: { size: 5 } })], hit: [e("impacts/hit-flash")], proc: [e("arcane/mana-burst", { at: "hero", speed: 2, light: 0.3 })] }, // 祕匕：飛旋匕首＋冷卻回流
  "skill.permafrost": { cast: [e("arcane/spell-charge", { at: "hero", follow: true, life: 0.7, light: 0.3 })], strike: [e("custom/icicle-drop", { at: "hero", light: 0.4 }), e("custom/ice-spike-ring", { at: "hero", opts: { radius: 140 }, light: 0.5 }), e("ice/freeze", { speed: 1.2 })] }, // 永霜境：暴風雪聚集＋冰爆
  // 回溯刻度：「下一個記憶被強化」還沒用掉的期間，頭上小星＋腳下虛線環（使用者指示 2026-12-03：持續型增益期間身上要有特效）
  "skill.rewind_memory": { buff: [e("arcane/time-stop", { at: "hero", speed: 1.3, light: 0.3 }), ...glintAura(onState("empowerUntil")), ...ringAura(onState("empowerUntil"))], strike: [e("arcane/mana-burst", { speed: 2.2, life: 0.8, light: 0.35 })] }, // 回溯：時間回捲＋強化追擊（目標身上的迴響爆發；原本 arcane-missiles 永遠往右飛，稽核 C0）
  "skill.searing_charge": { cast: [], dash: [e("custom/flame-trail", { aim: true, fitTo: "distance", fit: true, evOpts: ["seconds"], light: 0.35, layer: "back" })], strike: [e("custom/crescent-slash", { aim: true, fit: true, light: 0.35 }), e("fire/fire-ring", { life: 0.4, speed: 2, fit: true })], "strike.secondary": [e("fire/fireball", { life: 0.35, speed: 2, light: 0.25, opts: { radius: 3 } })] }, // 焰刃突：火焰劍突進斬
  "skill.shadow_volley": { cast: [], proj: [e("shadow/void-orb", { life: 0.45 })], hit: [e("shadow/shadow-tendrils", { speed: 2.2 })] }, // 影連矢：暗影連射
  "skill.slice_throat": { cast: [], strike: [e("custom/crescent-slash", { at: "origin", aim: true, fit: true, k: 0.95, light: 0.3, color: "#a868ff", opts: { width: 14 } }), e("impacts/crit-hit", { at: "tip", color: "#c8a0ff" })], "strike.secondary": [] }, // 割喉暗刃：照判定大小（外緣 5 格、120°）的暗紫月牙斬（原本 arc-sweep 平塗扇形＋shadow/curse 會在英雄身上畫出 pixelfx 的替身人形，使用者 2026-12-04「不是 pixelfx，要改」）
  "skill.stygian_rush": { charge: [e("shadow/eclipse", { at: "hero", follow: true, hold: "charge", light: 0.2 })], release: [], dash: [], strike: [e("explosions/implosion", { speed: 1.5, light: 0.3, fit: "scale", k: 1.3 }), e("shadow/dark-explosion", { speed: 1.6, light: 0.3, fit: "scale", k: 1.3, dy: 18 })] }, // 冥衝：蓄暗＋衝撞；內爆與暗爆照判定（半徑 2.5）縮小、略大一點（使用者 2026-12-04）
  // 暗界鋒芒：整段期間腳邊暗焰＋往上飄的紫色光點（使用者指示 2026-12-03：持續型增益期間身上要有特效）
  "skill.umbral_edge": { buff: [e("shadow/hex-sigil", { at: "hero", follow: true, layer: "back", life: 0.8, speed: 1.4, light: 0.2 }), ...heldFx("shadow/shadow-flames", onState("until"), { layer: "back", light: 0.15 }), ...riseAura(onState("until"), { count: 8 })] /* 暗影附刃（原本 life-steal 血球從右邊 6.5 格外飛來，稽核 C0） */, strike: [e("melee/dagger-flurry", { speed: 1.6 })] }, // 幽鋒：暗影附刃＋追擊
  "skill.vile_strike": { blink: [e("arcane/blink-out", { actor: "hero", speed: 1.5 })], strike: [e("melee/spin-slash", { fit: true, speed: 1.4 }), e("shadow/dark-explosion", { speed: 1.8, fit: "scale", k: 1.25, dy: 22 })] }, // 隱斬：煙幕消失＋迴旋斬；暗爆照判定（半徑 3.5）縮小、略大一點（原始大小約 2 倍，使用者 2026-12-04）
  "skill.winter_dive": { cast: [], dash: [], blink: [], strike: [e("custom/ice-spike-ring", { fit: true, light: 0.3 }), e("impacts/heavy-landing", { speed: 1.5 })] }, // 凜墜：躍空＋落地時以身體為中心冒出一圈冰刺（原本一條往右竄的冰刺線，使用者 2026-12-04）
};

export default { definitions, locale, behaviors, fx, essenceFx: {} };
