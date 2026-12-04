// 行為處理器登錄表（內容層）：每個 behavior 名稱支援哪些內容種類、參數要怎麼驗證。
// 真正執行的程式在 src/sim/（招式在 sim/skills/、敵人在 sim/enemies/、精華在 sim/essences.js）。
// tests/content.test.mjs 會確認這裡登錄的每個行為在模擬裡都有對應處理器。
import { BATCH_BEHAVIORS } from "./batches/index.js";

const need = (params, fields) =>
  fields.filter((f) => typeof params[f] !== "number" || !Number.isFinite(params[f])).map((f) => `參數 ${f} 必須是數字`);

const needObject = (params, field) => (params[field] && typeof params[field] === "object" ? [] : [`參數 ${field} 必須是物件`]);

export const BEHAVIORS = {
  ...BATCH_BEHAVIORS, // 批次內容（src/content/batches/）
  // 角色
  duelist: { kinds: ["hero"], validate: (p) => need(p, ["maxHp", "attackDamage", "abilityPower", "moveSpeed", "radius"]) },

  // 房間修飾器（record＝規格放置欄位）
  ...Object.fromEntries(["accelerated_time", "gold_everywhere", "harder_fight", "spawn_guidance", "spawn_well", "engulfed_in_flame", "leaf_puppies", "lingering_guidance", "spawn_miniboss", "anitya", "small_soul", "black_rain", "ink_strike", "hunted", "no_merchant", "merchant_backpack"]
    .map((k) => [`mod_${k}`, { kinds: ["roommod"], validate: () => [] }])),
  // 星座（params.values＝各等級數值）
  ...Object.fromEntries(["starStatFlat", "starAttackSpeed", "starBossAmp", "starCritDamage", "starElementAmp", "starFireAmp", "starStackAmp", "starUltimateHaste", "starLowerAsHigherAd", "starScalingStat", "starHealOnKill", "starHealOnAttack", "starDodgeCooldown", "starHealAmp", "starHealthUpHealDown", "starFatalProtection", "starHitImmune", "starDustOnKill", "starRegenChance", "starRegenHeal", "starRun"]
    .map((name) => [name, { kinds: ["star"], validate: (p) => (Array.isArray(p?.values) && p.values.length ? [] : ["params.values 必須是各等級數值陣列"]) }])),
  // 招式（新角色；參數驗證只檢查關鍵欄位，傷害係數在 params.dmg）
  rangedBasic: { kinds: ["skill"], validate: (p) => need(p, ["cooldown", "channel", "range", "speed", "radius"]) },
  cannonCore: { kinds: ["skill"], validate: (p) => [...need(p, ["attackSpeedBase", "radius"]), ...needObject(p, "dmg")] },
  echoBurst: { kinds: ["skill"], validate: (p) => need(p, ["critBase", "maxStacks", "shootDelay"]) },
  emberMuzzle: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "nearLength", "farLength"]), ...needObject(p, "dmg")] },
  fireLoad: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "shots"]), ...needObject(p, "dmg")] },
  gapShot: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "charges", "speed"]), ...needObject(p, "dmg")] },
  fixStar: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "chargeTime", "timeout"]), ...needObject(p, "dmg")] },
  frostVein: { kinds: ["skill"], validate: (p) => [...need(p, ["maxStacks", "burstRadius"]), ...needObject(p, "dmg")] },
  stormFin: { kinds: ["skill"], validate: (p) => [...need(p, ["maxStacks", "apBase"]), ...needObject(p, "dmg")] },
  frostDome: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "radius", "ticks"]), ...needObject(p, "dmg")] },
  forgeThrow: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "chargeMax", "range"]), ...needObject(p, "dmg")] },
  frostGuard: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "radius", "arcDeg"]), ...needObject(p, "dmg")] },
  iceFistStance: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "duration"]), ...needObject(p, "dmg")] },
  edgeMomentum: { kinds: ["skill"], validate: (p) => need(p, ["convert", "critWindow"]) },
  windScar: { kinds: ["skill"], validate: (p) => [...need(p, ["critWindow", "duration", "length"]), ...needObject(p, "dmg")] },
  crossEdge: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "dashDistance", "spinRadius"]), ...needObject(p, "dmg")] },
  inkNail: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "length", "speed"]), ...needObject(p, "dmg")] },
  tideStance: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "duration"]), ...needObject(p, "dmg")] },
  mistVeil: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "stealth"]), ...needObject(p, "dmg")] },

  // 招式
  meleeBasic: { kinds: ["skill"], validate: (p) => need(p, ["cooldown", "range", "channel", "arcDeg"]) },
  dodgeDash: { kinds: ["skill"], validate: (p) => need(p, ["distance", "speed", "charges", "rechargeTime"]) },
  lunge: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "maxDistance", "speed"]), ...needObject(p, "dmg")] },
  fleche: { kinds: ["skill"], validate: (p) => [...need(p, ["cooldown", "charges", "range"]), ...needObject(p, "dmg")] },
  resolve: { kinds: ["skill"], validate: (p) => need(p, ["cooldown", "duration", "openingRadius", "echoRadius"]) },
  riposte: { kinds: ["skill"], validate: (p) => need(p, ["cooldown", "guardTime", "bladeBase"]) },
  // 常見技能
  ...Object.fromEntries(["backstep", "inkBolt", "duskStake", "frostFan", "glacierStomp", "crimsonMark", "frostFang", "twinBalance", "wallBreaker", "swiftSlash", "whirlBlade"]
    .map((name) => [name, { kinds: ["skill"], validate: (p) => need(p, ["cooldown"]) }])),
  // 精華（數值為 {base, m} 或數字，由 sim/essences.js 解讀）
  ...Object.fromEntries(["nearAmp", "skillHaste", "highHpAmp", "lowHpAmp", "castRegen", "echoSplit", "armedAmp", "armedFlat", "voidBurst", "castAttackSpeed", "castSpeed", "fireConvert", "castArrows", "skillSlow", "bladeFollowup", "attackCooldownCut", "critCrucible", "castAura", "speedAmp", "basicChain"]
    .map((name) => [name, { kinds: ["essence"], validate: (p) => (p && typeof p === "object" ? [] : ["params 必須是物件"]) }])),
  guardedge: { kinds: ["skill"], validate: (p) => [...need(p, ["scanRadius", "pips"]), ...needObject(p, "dmg")] },
  vanguard: { kinds: ["skill"], validate: (p) => need(p, ["scanRadius", "finisherAt"]) },

  // 敵人
  hound: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed"]), ...needObject(p, "moves")] },
  scarab: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed"]), ...needObject(p, "moves")] },
  spitter: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed"]), ...needObject(p, "moves")] },
  warrior: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed", "ad", "ap"]), ...needObject(p, "moves")] },
  treant: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed", "ad", "ap"]), ...needObject(p, "moves")] },
  riftcrown: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "ad", "ap"]), ...needObject(p, "moves")] },
  // 靛痕庭（src/sim/enemies/ink_enemies.js、ink_bosses.js）
  inkSword: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed"]), ...needObject(p, "moves")] },
  inkBlade: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed"]), ...needObject(p, "moves")] },
  inkSpear: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed"]), ...needObject(p, "moves")] },
  inkArcher: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed"]), ...needObject(p, "moves")] },
  inkBeast: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "speed"]), ...needObject(p, "moves")] },
  inkBossA: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "ad", "ap"]), ...needObject(p, "moves"), ...needObject(p, "phases")] },
  inkBossB: { kinds: ["enemy"], validate: (p) => [...need(p, ["hp", "radius", "ad", "ap"]), ...needObject(p, "moves"), ...needObject(p, "phases")] },

  // 房間與區域
  arena: { kinds: ["room"], validate: (p) => need(p, ["w", "h"]) },
  rest: { kinds: ["room"], validate: (p) => need(p, ["w", "h"]) },
  merchant: { kinds: ["room"], validate: (p) => [...need(p, ["w", "h"]), ...(Array.isArray(p.shopStands) ? [] : ["shopStands 必須是陣列"])] },
  branchingMap: { kinds: ["zone"], validate: (p) => [...(p.world?.numOfNodes ? [] : ["world.numOfNodes 必填（規格世界生成）"]), ...(typeof p.order === "number" || typeof p.tier === "number" ? [] : ["tier（區域層級）或 order（舊存檔的區域順序）必填"])] },

  // 幻膚（src/content/mirage_skins.js、src/sim/mirage_skin.js）
  mirageSkin: { kinds: ["mirage"], validate: (p, def) => [...need(p, ["maxHealthRatio", "shieldMaxHealthRatio", "breakStunDuration"]), ...(Number.isInteger(def.tier) ? [] : ["tier 必須是整數（規格區域池用）"]), ...(def.icon?.shape && def.color ? [] : ["需要 icon 與 color（怪物身上的標記色）"])] },

};
