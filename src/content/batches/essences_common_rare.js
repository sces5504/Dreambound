// 內容批次「essences_common_rare」（規格資料夾補齊，2026-11-27 夜）：常見／稀有精華 34 種。格式見 src/content/batches/index.js 檔頭。
// 規格：game_spec_pack/portable/COMMON_ESSENCE_*.md、RARE_ESSENCE_*.md（＋同名 json 的數值）、spec/essences/Gem_*.md；原創名稱取自 portable json 的 name。
// 數值 { base, m }＝GemDefault 成長（DAMAGE_RULES §6）。處理器在 src/sim/batches/essences_common_rare_a.js／_b.js（behavior 名稱都以 ecr 開頭）。
// 交接與尚未接通的部分：docs/batches/essences_common_rare.md。

const G = (base, m = 1) => ({ base, m });
const gem = (id, sourceRef, rarity, trigger, scope, behavior, hue, params) => ({
  id: `essence.${id}`, kind: "essence", trigger, scope, behavior, rarity, sourceRef,
  nameKey: `essence.${id}.name`, descKey: `essence.${id}.desc`, icon: { shape: "gem", hue }, params,
});
const ok = (p) => (p && typeof p === "object" ? [] : ["params 必須是物件"]);

const definitions = [
  // ===== 常見 =====
  // 黯裂扣：規格 rarity common、excludeFromPool（傳說「青繫扣」破裂後的殘骸）。2026-11-30 改回規格的 common：掉落池（run.js rollEssence、room_props rollEssenceOf、星座換物）都排除 excludeFromPool。
  // ignoreFirstUpgrade：規格標記令「首次裝精華升級」略過它（run.js placeHeld）。
  { ...gem("sundered_clasp", "essence.0001", "common", "passive", "holder", "ecrInert", "#6a6070", { excludeFromPool: 1, replacementQuality: 10, ignoreFirstUpgrade: 1 }), excludeFromPool: true },
  // 炭燼片：規格沒有原創名稱（Gem_C_Charcoal），本作命名。投射物速度規格未寫（StandardProjectile 預設），假設 20。
  gem("charcoal_shard", "essence.0002", "common", "skillHit", "skill", "ecrCharcoal", "#5a4038", { delayMin: 0.05, delayMax: 0.145, speed: 20, proc: 0.5, apRatio: G(0.3), fireApRatio: G(0.5) }),
  gem("overflow_cup", "essence.0005", "common", "heal", "skill", "ecrOverflowCup", "#c8f0e8", { healAmp: G(0.2), shieldRatio: 0.3, shieldDuration: 2, window: 1 }),
  gem("twinbough_clasp", "essence.0007", "common", "heal", "skill", "ecrTwinbough", "#7ab070", { bonus: G(8), selfReduction: 0.5, duration: 2, window: 1 }),
  // 返鋒珠：規格類別 Gem_C_Vengeance，但 loot_inventory 標為 rare
  gem("rebound_pearl", "essence.0015", "rare", "takeDamage", "holder", "ecrRebound", "#c05060", { shootCount: 2, shootInterval: 0.1, empowerDuration: 5, amp: G(0.2, 0.7), radius: 9, rateMax: 4, ratePerSecond: 4, apRatio: G(0.55, 0.7), bonusHpRatio: G(0.022, 0.7), proc: 0.4, speed: 5, maxSpeed: 100, accel: 100 }),
  // ===== 稀有 =====
  gem("gloamtide_hook", "essence.0058", "rare", "skillHit", "skill", "ecrGloamtide", "#6a3a9a", { chancePerQuality: 0.0075, minStacks: 3, effectPower: 1 }),
  gem("farpoint_pin", "essence.0059", "rare", "skillHit", "skill", "ecrFarpoint", "#6a80d0", { distance: 4.5, ratio: G(0.25), speed: 10, maxSpeed: 50, accel: 100 }),
  gem("wayfarer_token", "essence.0060", "rare", "passive", "skill", "ecrWayfarer", "#c8a060", { gold: G(15, 0.25), delay: 0.6, qualityBonus: 10 }),
  gem("rimegap_awl", "essence.0062", "rare", "damageMod", "skill", "ecrRimegap", "#a8c8d8", { amp: G(0.25) }),
  gem("bloodbond_amber", "essence.0063", "rare", "takeDamage", "holder", "ecrBloodbond", "#c03030", { threshold: 0.4, minQuality: 10, maxSacrifice: 80, healRatio: 0.4, cooldown: 4 }),
  gem("glintfall_anchor", "essence.0064", "rare", "cast", "skill", "ecrGlintfall", "#f0e0a0", { cooldown: 8, castWindow: 1, stars: 4, firstDelay: 0.15, interval: 0.15, starDelay: 0.3, apRatio: G(0.65), proc: 0.5 }),
  gem("poise_needle", "essence.0065", "rare", "cast", "holder", "ecrPoise", "#5060b0", { crit: G(0.15), duration: 5 }),
  gem("dusktwine_pearl", "essence.0067", "rare", "cast", "holder", "ecrDusktwine", "#4a3a80", { duration: 5, shots: 2, interval: 0.125, radius: 2.5, adRatio: G(0.15), proc: 0.5, speed: 10, maxSpeed: 80, accel: 160 }),
  gem("aperture_mirror", "essence.0068", "rare", "cast", "holder", "ecrAperture", "#90c8f0", { cooldown: 10, ap: G(15, 0.5), duration: 5, refund: G(0.13) }),
  gem("lightreturn_channel", "essence.0069", "rare", "skillHit", "holder", "ecrLightreturn", "#e8e0c0", { ratio: G(0.04, 0.5), ultRatio: 0.4 }),
  gem("frostledger_wedge", "essence.0070", "rare", "skillHit", "skill", "ecrFrostledger", "#90a8c0", { delayMin: 0.2, delayMax: 0.4, perEnemyCooldown: 5, stun: 1.5, hpRatio: G(0.07, 0.4), gainedMaxHp: 1 }),
  gem("frostspread", "essence.0071", "rare", "cast", "skill", "ecrFrostspread", "#b0e0ff", { delay: 0.25, dashWait: 1, radius: 5, scaleBase: 0.7, scalePerLevel: 0.002, rings: 5, ringGap: 0.05, apRatio: G(0.8), proc: 0.5 }),
  gem("rimeglass_cup", "essence.0072", "rare", "shield", "holder", "ecrRimeglass", "#c0f0f8", { healRatio: G(0.1, 0.2), healAmpPerCold: G(0.15, 0.2), window: 1 }),
  gem("edgewell_bough", "essence.0073", "rare", "cast", "holder", "ecrEdgewell", "#a06040", { duration: 5, adPct: G(10, 0.5), heal: G(4, 0.6) }),
  // 熔印砣：castWindow＝「這次施放」的判定時間（規格以施放實例判斷，本作假設 1 秒）
  gem("meltmark_seal", "essence.0074", "rare", "cast", "skill", "ecrMeltmark", "#e06020", { cooldown: 4, castWindow: 1, maxPools: 5, radius: 3, ticks: 12, interval: 0.3333, apRatio: G(0.2), proc: 0.35, markDuration: 1, fireAmp: 0.3 }),
  gem("feather_etch", "essence.0100", "rare", "passive", "skill", "ecrFeatherEtch", "#a0d8d0", { haste: G(27), damageCut: 0.4 }),
  gem("lastmark_sliver", "essence.0076", "rare", "skillHit", "skill", "ecrLastmark", "#303038", { chance: G(0.006), executeDamage: 9999999 }),
  gem("sunkstar_band", "essence.0077", "rare", "skillHit", "skill", "ecrSunkstar", "#3a4a90", { perHit: G(5), maxNormal: G(10), maxDark: G(20), duration: 3 }),
  gem("startle_plume", "essence.0078", "rare", "takeDamage", "skill", "ecrStartle", "#b08060", { duration: 3, speedBase: 15, speedPerLevel: 0.05, haste: G(15) }),
  gem("clearwater_disc", "essence.0079", "rare", "cast", "holder", "ecrClearwater", "#80c0f0", { cooldown: 4, apPerStatus: G(1, 0.5) }),
  gem("wellturn_ring", "essence.0080", "rare", "cast", "skill", "ecrWellturn", "#d0f0d0", { cooldown: 15, window: 1.5, ratio: G(0.12, 0.2) }),
  gem("arcwake_shuttle", "essence.0081", "rare", "skillHit", "skill", "ecrArcwake", "#b0a070", { radius: 6, chancePerQuality: 0.01, ratio: G(0.6, 0.5), speed: 10, maxSpeed: 40, accel: 80 }),
  // 凝甲節：規格「共用堆疊上限」沒寫數值，假設上限＝寒冷單次量 × capHits
  gem("rimeplate_link", "essence.0082", "rare", "skillHit", "skill", "ecrRimeplate", "#5070b0", { shield: G(5, 0.75), duration: 2, coldMult: 1.8, capHits: 5 }),
  // 灼雨籽：落點半徑規格只給碰撞器引用，假設 1.5 格
  gem("cinderrain_seed", "essence.0083", "rare", "cast", "skill", "ecrCinderrain", "#c04020", { count: G(2, 0.5), range: 12, scatter: 2, impactRadius: 1.5, fallTime: 0.35, gap: 0.085, apRatio: G(0.35, 0.35), proc: 0.5 }),
  gem("snowcast_shuttle", "essence.0085", "rare", "shield", "holder", "ecrSnowcast", "#e8f0f8", { shield: G(20), recharge: 5, range: 7, intervalMax: 1.5, intervalMin: 0.2, fullRatio: 0.6, apRatio: G(0.4), proc: 0.5, speed: 25 }),
  gem("emberspin_shuttle", "essence.0086", "rare", "passive", "holder", "ecrEmberspin", "#d07030", { rate: G(1.2, 0.35), maxRate: 20, radius: 7.5, apRatio: G(0.6, 0.5), proc: 0.6, speed: 30 }),
  gem("stillflash_seal", "essence.0087", "rare", "cast", "skill", "ecrStillflash", "#f0f0e0", { cooldown: 5, delay: 0.25, radius: 5, scaleBase: 0.7, scalePerLevel: 0.0024, rings: 5, ringGap: 0.05, apRatio: G(1), proc: 0.5, stun: 2 }),
  gem("aftergold_scale", "essence.0088", "rare", "kill", "skill", "ecrAftergold", "#3a7050", { grace: 2, gold: G(1, 0.75), delay: 0.7, interval: 0.15, amountPerDrop: 4 }),
  gem("faultline_core", "essence.0089", "rare", "skillHit", "skill", "ecrFaultline", "#8a6aa0", { duration: 12, stages: 3, hitApRatio: G(0.25, 0.75), hitProc: 0.5, burstApRatio: G(1.1, 1.5), burstProc: 1, radius: 2.5 }),
];

const L = (id, name, desc) => ({ [`essence.${id}.name`]: name, [`essence.${id}.desc`]: desc });
const locale = {
  "rarity.unique": "獨特",
  ...L("sundered_clasp", "破碎精華", "破碎的精華，已失去所有效果。"),
  ...L("charcoal_shard", "炭屑精華", "此技能命中敵人時射出炭屑：{g.apRatio} AP 傷害；目標燃燒中改為 {g.fireApRatio} AP 火焰傷害。"),
  ...L("overflow_cup", "治療精華", "此技能的治療 +{gpct.healAmp}；溢出的治療有 {pct.shieldRatio} 轉為護盾，持續 {p.shieldDuration} 秒。"),
  ...L("twinbough_clasp", "活力精華", "此技能回復生命或給予護盾時，攻擊速度與移動速度 +{g.bonus}%，持續 {p.duration} 秒（對自己效果 ×{p.selfReduction}）。"),
  ...L("rebound_pearl", "反擊精華", "受到傷害時，向 {p.radius} 格內的敵人射出 {p.shootCount} 枚飛刺：各 {g.apRatio} AP＋{g.bonusHpRatio} 額外生命 傷害；之後 {p.empowerDuration} 秒內此技能的傷害（暴擊）與治療 +{gpct.amp}。"),
  ...L("gloamtide_hook", "暗影精華", "此技能的傷害轉為暗屬性。命中暗屬性 {p.minStacks} 層以上的敵人時，有機率觸發攻擊效果（品質越高機率越高）。"),
  ...L("farpoint_pin", "遠射精華", "此技能傷害 {p.distance} 格外的敵人時，追加一枚投射物：該次傷害的 {gpct.ratio}（同類型、同元素）。"),
  ...L("wayfarer_token", "旅人精華", "每次初次進入戰鬥房間時，獲得 {g.gold} 金幣，並使此技能槽的另一顆精華品質 +{p.qualityBonus}。"),
  ...L("rimegap_awl", "趁虛精華", "此技能對寒冷、緩速、定身或暈眩中的敵人傷害 +{gpct.amp} 並暴擊。"),
  ...L("bloodbond_amber", "保命精華", "生命降到 {pct.threshold} 以下時，永久犧牲此精華最多 {p.maxSacrifice} 品質（至少保留 {p.minQuality}），回復最大生命 × {pct.healRatio} × 犧牲品質 ÷ {p.maxSacrifice}（{p.cooldown} 秒一次）。"),
  ...L("glintfall_anchor", "落星精華", "每 {p.cooldown} 秒，此技能的下一次施放被強化：命中的每個敵人頭上落下 {p.stars} 顆星，各 {g.apRatio} AP 光屬性傷害。"),
  ...L("poise_needle", "專注精華", "施放此技能後 {p.duration} 秒內暴擊率 +{gpct.crit}；受到敵人傷害時提前結束。"),
  ...L("dusktwine_pearl", "暗刃精華", "施放此技能後 {p.duration} 秒內，每次攻擊效果射出 {p.shots} 枚暮片，打向受擊者 {p.radius} 格內的敵人：各 {g.adRatio} AD 暗屬性傷害。"),
  ...L("aperture_mirror", "法力精華", "施放此技能後 {p.duration} 秒內法術強度 +{g.ap}；若此技能是終極技能，立即返還冷卻 1−1/(1+{g.refund})（{p.cooldown} 秒一次）。"),
  ...L("lightreturn_channel", "回光精華", "你造成光屬性傷害時，此技能冷卻縮短 {gpct.ratio}（乘該次觸發係數；終極技能 ×{p.ultRatio}）。"),
  ...L("frostledger_wedge", "冰封精華", "此技能造成寒冷傷害後，暈眩目標 {p.stun} 秒並造成最大生命 {gpct.hpRatio} 的寒冷傷害（每個敵人 {p.perEnemyCooldown} 秒一次）；每次觸發最大生命 +{p.gainedMaxHp}。"),
  ...L("frostspread", "寒氣精華", "施放此技能 {p.delay} 秒後，放出向外擴散的寒氣：{g.apRatio} AP 寒冷傷害。範圍約 {p.radius} 格，品質越高越大。"),
  ...L("rimeglass_cup", "護盾回血石", "戰鬥中得到護盾時，回復護盾量 {gpct.healRatio} 的生命。你每裝備一個寒冷技能，此技能的治療 +{gpct.healAmpPerCold}。"),
  ...L("edgewell_bough", "戰意精華", "施放此技能後 {p.duration} 秒內攻擊力 +{g.adPct}%，每次攻擊效果回復 {g.heal} 生命。"),
  ...L("meltmark_seal", "熔岩精華", "每 {p.cooldown} 秒，此技能的下一次施放被強化：第一次造成火焰傷害時在目標腳下留下熔岩（最多 {p.maxPools} 處），每 {p.interval} 秒造成 {g.apRatio} AP 火焰傷害；踩到的敵人受到的火焰傷害 +{pct.fireAmp} 並暴擊。"),
  ...L("feather_etch", "輕羽精華", "此技能獲得 {g.haste} 技能急速，但傷害 −{pct.damageCut}。"),
  ...L("lastmark_sliver", "處決精華", "此技能命中時有 {gpct.chance} 機率處決非首領、非小頭目的敵人。"),
  ...L("sunkstar_band", "連擊精華", "此技能每次命中，攻擊速度 +{g.perHit}%（最多 +{g.maxNormal}%；暗屬性傷害最多 +{g.maxDark}%），持續 {p.duration} 秒，你的攻擊效果會刷新時間。"),
  ...L("startle_plume", "受驚精華", "受到傷害時，{p.duration} 秒內此技能獲得 {g.haste} 技能急速，移動速度 +{p.speedBase}%（品質越高越多）。"),
  ...L("clearwater_disc", "淨化精華", "施放此技能時清除你身上所有元素狀態，每清除一種回復 {g.apPerStatus} AP 生命（{p.cooldown} 秒一次）。"),
  ...L("wellturn_ring", "回血石", "每 {p.cooldown} 秒，此技能的下一次施放被強化：之後 {p.window} 秒內此技能造成傷害的 {gpct.ratio} 轉為生命。"),
  ...L("arcwake_shuttle", "彈射精華", "此技能的傷害有機率（品質越高越高）彈向 {p.radius} 格內另一個敵人：該次傷害的 {gpct.ratio}（同類型、同元素）。"),
  ...L("rimeplate_link", "冰甲精華", "此技能命中時得到 {g.shield} 點護盾（乘觸發係數，可疊加），持續 {p.duration} 秒；寒冷傷害時 ×{p.coldMult}。"),
  ...L("cinderrain_seed", "火雨精華", "施放此技能時向 {p.range} 格內的敵人降下約 {g.count} 顆火球，各 {g.apRatio} AP 火焰傷害。"),
  ...L("snowcast_shuttle", "雪球精華", "得到 {g.shield} 點護盾，{p.recharge} 秒沒受傷就會回充。有護盾時定期向 {p.range} 格內的敵人丟雪球：{g.apRatio} AP 寒冷傷害；護盾越厚丟得越快。"),
  ...L("emberspin_shuttle", "漩渦精華", "每秒 {g.rate} 次，向 {p.radius} 格內隨機敵人射出火球：{g.apRatio} AP 火焰傷害。"),
  ...L("stillflash_seal", "閃光精華", "每 {p.cooldown} 秒，此技能的下一次施放被強化：放出擴散的光，造成 {g.apRatio} AP 光屬性傷害並暈眩 {p.stun} 秒。範圍約 {p.radius} 格，品質越高越大。"),
  ...L("aftergold_scale", "賞金精華", "被此技能傷害過的敵人在 {p.grace} 秒內死亡時，掉落 {g.gold} 金幣。"),
  ...L("faultline_core", "裂紋精華", "此技能傷害敵人時留下裂紋（{p.duration} 秒）。你對它的前兩次攻擊效果各造成 {g.hitApRatio} AP 傷害，第三次裂紋爆裂：對 {p.radius} 格內敵人造成 {g.burstApRatio} AP 傷害並暴擊。"),
};

const behaviors = Object.fromEntries([...new Set(definitions.map((d) => d.behavior))].map((name) => [name, { kinds: ["essence"], validate: ok }]));

// 精華觸發特效（procKind＝處理器發出的 essence.proc kind；color 也是精華投射物的顏色）
import { onBuff, brief, orbitAura, riseAura } from "../buff_fx.js"; // 持續型增益的身上特效零件
const e = (fx, o = {}) => ({ fx, ...o });
const FX = (id, color, procKind, proc) => ({ [`essence.${id}`]: { color, procKind, proc } });
const essenceFx = {
  ...FX("charcoal_shard", "#ff8a3a", "ecr_charcoal", [e("impacts/hit-spark", { speed: 1.5, light: 0.3 })]), // 炭屑擊中的火星
  ...FX("twinbough_clasp", "#9fe08a", "ecr_twinbough", [...orbitAura(onBuff("ecrTwinbough"), { count: 2, speed: 1.6 })]), // 雙枝的加速：加成期間兩顆光點繞身（使用者指示 2026-12-03：持續型增益期間身上要有特效；原本的 status/haste 會把替身人形的殘影畫在英雄身上）
  ...FX("rebound_pearl", "#e0708a", "ecr_rebound", [e("impacts/parry", { at: "hero", turn: true, speed: 1.6 })]), // 受擊反彈飛刺
  ...FX("gloamtide_hook", "#9a6ad0", "ecr_gloamtide", [e("shadow/curse", { speed: 1.6, light: 0.3 })]), // 暗潮觸發
  ...FX("farpoint_pin", "#9ab0ff", "ecr_farpoint", [e("impacts/bullet-impact", { speed: 1.4 })]), // 遠距標釘命中
  ...FX("wayfarer_token", "#ffe0a0", "ecr_wayfarer", [e("holy/feather-burst", { at: "hero", speed: 1.4, light: 0.3 })]), // 抵達獎勵
  ...FX("bloodbond_amber", "#e04050", "ecr_bloodbond", [e("explosions/implosion", { at: "hero", speed: 2, life: 0.7, light: 0.3 })]), // 以血換命：血往身上收（原本 life-steal 固定從右邊飛來，稽核 C0）
  ...FX("glintfall_anchor", "#fff2b0", "ecr_glintfall", [e("arcane/star-fall", { speed: 1.6, light: 0.4 })]), // 落星
  ...FX("dusktwine_pearl", "#b088ff", "ecr_dusktwine", [e("impacts/hit-spark", { speed: 1.8, light: 0.3 })]), // 暮片命中
  ...FX("sunkstar_band", "#8090e0", "ecr_sunkstar", [...orbitAura(onBuff("ecrSunkstar"), { count: 2, speed: 1.3 })]), // 沉星帶：攻速加成期間兩顆星藍光點繞身（使用者指示 2026-12-03：持續型增益期間身上要有特效；加成建立時模擬才發事件）
  ...FX("aperture_mirror", "#a8d8ff", "ecr_aperture", [e("arcane/spell-charge", { at: "hero", speed: 1.6, light: 0.3 }), ...riseAura(onBuff("ecrAperture"), { count: 9 })]), // 法力湧現；加成期間往上飄的藍色光點（使用者指示 2026-12-03：持續型增益期間身上要有特效）
  ...FX("lightreturn_channel", "#fff0b0", "ecr_lightreturn", [e("lightning/zap-hit", { at: "hero", speed: 2, light: 0.2 })]), // 光回流
  ...FX("frostledger_wedge", "#a8e0ff", "ecr_frostledger", [e("ice/freeze", { speed: 1.5, light: 0.3 })]), // 凍結暈眩
  ...FX("frostspread", "#b8e8ff", "ecr_frostspread", [e("custom/ice-spike-ring", { speed: 1.2, light: 0.35, opts: { radius: 104 } })]), // 寒氣擴散
  ...FX("rimeglass_cup", "#bff0ff", "ecr_rimeglass", [e("holy/heal", { at: "hero", speed: 1.4 })]), // 盾化為生命
  ...FX("edgewell_bough", "#e0a070", "ecr_edgewell", [...riseAura(onBuff("ecrEdgewell"), { count: 9, speed: 1.3 })]), // 飲鋒：攻擊力上升期間往上飄的銅色光點（使用者指示 2026-12-03：持續型增益期間身上要有特效；原本的 status/rage 會把替身人形畫在英雄身上）
  ...FX("meltmark_seal", "#ff7030", "ecr_meltmark", [e("custom/toxic-pool", { life: 4, layer: "back", light: 0.35 })]), // 地上熔岩
  ...FX("lastmark_sliver", "#f0f0f0", "ecr_lastmark", [e("impacts/crit-hit", { speed: 1.3, light: 0.4 })]), // 處決
  ...FX("startle_plume", "#e0c090", "ecr_startle", [...orbitAura(brief(0.6), { count: 2, speed: 2 })]), // 受驚加速（繞身的兩顆光點；原本的 status/haste 會畫出替身人形）
  ...FX("clearwater_disc", "#80c8ff", "ecr_clearwater", [e("water/splash", { at: "hero", speed: 1.4 })]), // 淨水洗去元素
  ...FX("wellturn_ring", "#c0f0a0", "ecr_wellturn", []), // 回澤：不播特效（2026-11-30 使用者指示：施放時的回血花時機不對，吸血在之後的命中；只留 HUD 圖示閃）
  ...FX("arcwake_shuttle", "#d0e8ff", "ecr_arcwake", [e("impacts/ricochet", { turn: true, speed: 1.3 })]), // 彈射
  ...FX("cinderrain_seed", "#ff8040", "ecr_cinderrain", [e("fire/meteor", { speed: 1.6, light: 0.4 })]), // 火雨落下
  ...FX("snowcast_shuttle", "#e0f4ff", "ecr_snowcast", [e("ice/snowflake-burst", { speed: 2.2, light: 0.25 })]), // 雪球命中
  ...FX("emberspin_shuttle", "#ff9a40", "ecr_emberspin", [e("explosions/small-explosion", { speed: 2, opts: { size: 0.5 }, light: 0.3 })]), // 火球命中
  ...FX("stillflash_seal", "#fffbe0", "ecr_stillflash", [e("holy/sunburst", { fit: true, speed: 1.5, light: 0.5 })]), // 定光爆發
  ...FX("faultline_core", "#ff9a60", "ecr_faultline", [e("explosions/plasma-explosion", { speed: 1.4, light: 0.4 })]), // 裂紋爆裂
};

export default { definitions, locale, behaviors, fx: {}, essenceFx };
