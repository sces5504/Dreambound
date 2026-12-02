// 英雄等級與回復球（規格：Hero.cs maxExp、GameManager.GetExpDropFromEntity、EntityStatus.OnLevelChanged、
// PickupManager 回復球、Ai_RegenOrb_Projectile）。數值在 content/heroes.js（growth）與這裡的規格常數。
//   擊殺給經驗：5 × 1.2^min(區域×4, 30) × 類型倍率（次級 0.25、一般 1、小頭目 8、首領 16）× 隨機 ±10%，再隨機取整。
//   升級所需：floor((50 + 10·等級) × 1.2^等級)；上限 30 級。
//   升級：屬性依成長重算，目前生命加上「最大生命增加量」。
//   回復球：機率 lerp(低血機率, 滿血機率, 生命比例) × 難度倍率 × 星座（一般怪 5%→2.5%、次級 0.5%→0.25%、小頭目／首領 100%）；
//     規格 Pickup_RegenOrb：出生 0.5 秒後才能撿、英雄在 5 格內就飛過去（吸引）、0.75 格內撿起、沒人靠近累計 16 秒消失；
//     撿起放出 Ai_RegenOrb_Projectile 飛向英雄：一次回復 12.5% 最大生命（官方參數 healRatio 0.125、ticks 1；C# 預設 0.15／6 次是舊值）。
// 呼叫者：combat.js（擊殺時 onEnemyKilled）、hero.js（建立時 applyLevel）、world.js（updatePickups）。
// 假設：規格的經驗是會飛向英雄的經驗球；本作直接入帳（畫面另演出光點飛向英雄）。回復彈飛行時間本作固定 0.15 秒。

import { emit, addEntity, ticks, DT } from "./world.js";
import { primaryHero, heroesOf, isActiveHero, nearestHero, pushFocus, popFocus } from "./heroes.js";
import { coopFactor, COOP_SCALING } from "./coop_scaling.js";
import { nextFloat, range, randomRound } from "./rng.js";
import { dist2 } from "./geometry.js";
import { heal } from "./combat.js";
import { onModEnemyKilled } from "./room_mods.js";
import { lucidOrbPickup } from "./lucid_dreams.js"; // 清醒夢「閃夢瓶」
import { limboExpMult } from "./limbo.js"; // 靈薄獄

export const MAX_LEVEL = 30;
const EXP_TYPE = { lesser: 0.25, normal: 1, miniBoss: 8, boss: 16 };
const KILL_GOLD = { lesser: 0.15, normal: 0.8, miniBoss: 30, boss: 0 }; // 規格 ges.killGold（單人、森林區域倍率 1）
const REGEN_AT_MAX = { lesser: 0.0025, normal: 0.025, miniBoss: 1, boss: 1 };
const REGEN_AT_LOW = { lesser: 0.005, normal: 0.05, miniBoss: 1, boss: 1 };
// 回復球（規格 official_parameter_overrides.json：Ai_RegenOrb_Projectile healRatio 0.125、ticks 1；Pickup_RegenOrb 預製物 pickupDelay 0.5、
// attractionRange 5、pickupRange 0.75、expirationTime 16、maxVelocity 8、velocityAccelerationMin/Max 10/30）
const ORB_HEAL_RATIO = 0.125, ORB_TICKS = 1, ORB_INTERVAL = 0.35, ORB_FLIGHT = 0.15;
const ORB = { delay: 0.5, attract: 5, pickup: 0.75, expire: 16, maxSpeed: 8, accelMin: 10, accelMax: 30 };
export const REGEN_ORB = { atMaxHp: REGEN_AT_MAX, atLowHp: REGEN_AT_LOW, healRatio: ORB_HEAL_RATIO, ...ORB }; // 測試與說明用

/** 升到下一級需要的經驗（等級 L 時）。 */
export const expToNext = (level) => (level < MAX_LEVEL ? Math.floor((50 + 10 * level) * Math.pow(1.2, level)) : 0);

/** 依等級算英雄屬性：(基礎 + 每級固定值·n) × (1 + 每級百分比·n/100)，n = 等級 − 1。 */
export function statAtLevel(base, growth = {}, level = 1) {
  const n = Math.max(0, level - 1);
  return Object.fromEntries(Object.entries(base).map(([k, v]) => {
    const g = growth[k];
    if (!g || typeof v !== "number") return [k, v];
    return [k, (v + (g.flat ?? 0) * n) * (1 + ((g.pct ?? 0) * n) / 100)];
  }));
}

export const monsterType = (e) => (e.boss ? "boss" : e.miniBoss ? "miniBoss" : e.monsterType ?? "normal"); // 規格 Monster.MonsterType（ultimate_charge.js 也用）


/** 敵人死亡：給經驗（可能升級）、可能掉回復球。召喚物不給（規格：召喚不掉寶）。 */
export function onEnemyKilled(world, enemy) {
  const heroes = heroesOf(world);
  const hero = heroes.find(isActiveHero) ?? primaryHero(world); // 掉落機率看的那位英雄（單人＝唯一那位；多人＝第一位還站著的，假設）
  if (!hero?.alive || enemy.noDrops) return;
  const type = monsterType(enemy);
  const zone = world.encounter.zoneIndex ?? 0;
  let raw = 5 * Math.pow(1.2, Math.min(zone * 4, 30)) * (EXP_TYPE[type] ?? 1) * range(world.rng, 0.9, 1.1);
  if (world.limbo) raw *= limboExpMult(world); // 靈薄獄深度 3：經驗 ×0.8（規格 gainedExpMultiplier，在取整之前）
  // 多人（規格 COOP_RULES 第 6 節）：總量 ×(1 + 0.5 × F(1))，除以人數後隨機取整「一次」，每位英雄拿同一個值
  if (heroes.length > 1) raw *= 1 + COOP_SCALING.expPerF * coopFactor(world, 1);
  const each = randomRound(world.rng, raw / heroes.length);
  for (const h of heroes) gainExp(world, h, each, enemy);
  // 擊殺金幣（規格 GetKillGoldAmount：killGold × 區域倍率 × 全域經濟倍率 × ±10%，隨機取整；清房時寫回 run）
  // 規格 killGoldMultiplierByZoneIndex 1+0.4x；GetAdjustedGoldAmount_Income → globalGoldEconomyMultiplierByZoneIndex 1+0.15x（goldIncomeMultiplier 1）
  const gold = randomRound(world.rng, (KILL_GOLD[type] ?? 0) * (1 + 0.4 * zone) * (1 + 0.15 * zone) * range(world.rng, 0.9, 1.1)) + onModEnemyKilled(world, enemy); // 含遍地黃金的掉金
  if (gold > 0) { world.stats.goldGained = (world.stats.goldGained ?? 0) + gold; emit(world, "gold.gain", { x: enemy.x, y: enemy.y, amount: gold }); }
  // 星座「夢塵」：擊殺有機率得到夢塵（清房時寫回 run）
  if (hero.dustOnKill && nextFloat(world.rng) < hero.dustOnKill.chance) {
    world.stats.dustGained = (world.stats.dustGained ?? 0) + hero.dustOnKill.amount;
    emit(world, "dust.gain", { x: enemy.x, y: enemy.y, amount: hero.dustOnKill.amount });
  }
  const ratio = hero.hp / hero.maxHp;
  const low = REGEN_AT_LOW[type] ?? 0, high = REGEN_AT_MAX[type] ?? 0;
  const chance = (low + (high - low) * ratio) * (world.encounter.scale?.regenOrb ?? 1) * (1 + (hero.regenChanceBonus ?? 0));
  if (nextFloat(world.rng) < chance) {
    dropRegenOrb(world, enemy.x, enemy.y);
  }
}

/** 在 (x, y) 放一顆回復球（擊殺掉落、星座「買賣藥香」共用）。 */
export function dropRegenOrb(world, x, y) {
  const orb = addEntity(world, { type: "pickup", kind: "regenOrb", team: "neutral", x, y, r: 0.3, bornTick: world.tick, idle: 0, vel: 0 });
  emit(world, "orb.drop", { x, y, entityId: orb.id, regen: true }); // regen：回復球（獵首牙的力量寶珠也用 orb.drop，沒有這個旗標）
  return orb;
}

export function gainExp(world, hero, amount, from = null) {
  if (amount <= 0 || hero.level >= MAX_LEVEL) return;
  hero.exp += amount;
  world.stats.expGained = (world.stats.expGained ?? 0) + amount;
  emit(world, "exp.gain", { amount, x: from?.x ?? hero.x, y: from?.y ?? hero.y });
  while (hero.level < MAX_LEVEL && hero.exp >= expToNext(hero.level)) {
    hero.exp -= expToNext(hero.level);
    levelUp(world, hero);
  }
  if (hero.level >= MAX_LEVEL) hero.exp = 0;
}

/**
 * 升一級：各屬性加上「這一級的成長量」（保留精華等加成），目前生命加上最大生命增加量。
 * 護甲也是「加上成長量」，不是重設成基礎值：重設會把身上還在計時的暫時護甲洗掉，之後效果到期再扣一次，護甲就變成負的
 *（例：灼砸蓄力中升級 → 護甲 −60、受到的傷害 ×2.5；2026-12-02 稽核）。
 */
function levelUp(world, hero) {
  const def = world.content.get(hero.contentId);
  const before = statAtLevel(def.params, def.growth, hero.level);
  hero.level++;
  const after = statAtLevel(def.params, def.growth, hero.level);
  for (const k of ["attackDamage", "abilityPower", "armor"]) hero.stats[k] += after[k] - before[k];
  const oldMax = hero.maxHp;
  hero.stats.maxHp += after.maxHp - before.maxHp;
  hero.maxHp = Math.round(hero.stats.maxHp);
  hero.armor += after.armor - before.armor;
  if (hero.maxHp > oldMax) hero.hp += hero.maxHp - oldMax;
  pushFocus(world, hero); // 升級效果裡 world.hero＝升級的那位
  for (const fn of hero.hooks.onLevelUp ?? []) fn(world, hero);
  popFocus(world);
  emit(world, "hero.levelUp", { heroId: hero.id, level: hero.level, x: hero.x, y: hero.y });
}

/** 回復球：出生 0.5 秒後，英雄 5 格內就加速飛向英雄，0.75 格內撿起（回復彈 0.15 秒後回復）；沒有吸引對象時累計 16 秒消失。 */
export function updatePickups(world) {
  if (!heroesOf(world).some(isActiveHero)) return;
  for (const p of world.entities) {
    if (p.type !== "pickup" || !p.alive || p.kind !== "regenOrb") continue;
    const hero = nearestHero(world, p.x, p.y); // 飛向最近的英雄，由他撿起
    const born = p.bornTick ?? -Infinity;
    const d = Math.sqrt(dist2(p.x, p.y, hero.x, hero.y));
    const usable = world.tick - born > ticks(ORB.delay);
    if (!usable || d > ORB.attract) { // 規格 PickupInstance：沒有目標時才累計消失計時
      p.vel = Math.max(0, (p.vel ?? 0) - 12 * DT);
      p.idle = (p.idle ?? 0) + DT;
      if (p.idle > ORB.expire) { p.alive = false; emit(world, "orb.expire", { x: p.x, y: p.y }); }
      continue;
    }
    if (d >= ORB.pickup) { // 吸引：距離越近加速越快（10→30），最高 8 格／秒
      const k = Math.min(1, Math.max(0, 1 - (d - ORB.pickup) / (ORB.attract - ORB.pickup)));
      p.vel = Math.min(ORB.maxSpeed, (p.vel ?? 0) + (ORB.accelMin + (ORB.accelMax - ORB.accelMin) * k) * DT);
      const step = Math.min(d, p.vel * DT);
      p.x += ((hero.x - p.x) / d) * step;
      p.y += ((hero.y - p.y) / d) * step;
      continue;
    }
    p.alive = false;
    emit(world, "orb.pickup", { x: p.x, y: p.y });
    if (world.lucidFx && lucidOrbPickup(world, hero, p)) continue; // 清醒夢「閃夢瓶」：回復球改給夢塵（src/sim/lucid_dreams.js）
    // 規格：撿的人是來源，球範圍內的自己與隊友（不含倒地的）各得一份回復（假設：範圍＝吸引距離）
    for (const h of heroesOf(world)) {
      if (!isActiveHero(h) || (h !== hero && dist2(p.x, p.y, h.x, h.y) > ORB.attract * ORB.attract)) continue;
      const per = (ORB_HEAL_RATIO * h.maxHp * (1 + (h.orbHealAmp ?? 0))) / ORB_TICKS;
      const first = world.tick + ticks(ORB_FLIGHT);
      h.regenTicks = (h.regenTicks ?? []).concat(Array.from({ length: ORB_TICKS }, (_, i) => ({ at: first + ticks(ORB_INTERVAL) * i, amount: per })));
    }
  }
  for (const hero of heroesOf(world)) {
    if (!hero.alive || !hero.regenTicks?.length) continue;
    const due = hero.regenTicks.filter((r) => r.at <= world.tick);
    if (due.length) {
      hero.regenTicks = hero.regenTicks.filter((r) => r.at > world.tick);
      heal(world, hero, due.reduce((s, r) => s + r.amount, 0), "orb");
    }
  }
}
