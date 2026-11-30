// 英雄等級與回復球（規格：Hero.cs maxExp、GameManager.GetExpDropFromEntity、EntityStatus.OnLevelChanged、
// PickupManager 回復球、Ai_RegenOrb_Projectile）。數值在 content/heroes.js（growth）與這裡的規格常數。
//   擊殺給經驗：5 × 1.2^min(區域×4, 30) × 類型倍率（次級 0.25、一般 1、小頭目 8、首領 16）× 隨機 ±10%，再隨機取整。
//   升級所需：floor((50 + 10·等級) × 1.2^等級)；上限 30 級。
//   升級：屬性依成長重算，目前生命加上「最大生命增加量」。
//   回復球：機率在 lerp(低血機率, 滿血機率, 生命比例) × 難度倍率；碰到後 6 次共回復 15% 最大生命。
// 呼叫者：combat.js（擊殺時 onEnemyKilled）、hero.js（建立時 applyLevel）、world.js（updatePickups）。
// 假設：規格的經驗是會飛向英雄的經驗球；本作直接入帳（畫面另演出光點飛向英雄）。回復球每次間隔 0.25 秒（規格沒寫）。

import { emit, addEntity, ticks } from "./world.js";
import { nextFloat, range } from "./rng.js";
import { dist2 } from "./geometry.js";
import { heal } from "./combat.js";
import { onModEnemyKilled } from "./room_mods.js";

export const MAX_LEVEL = 30;
const EXP_TYPE = { lesser: 0.25, normal: 1, miniBoss: 8, boss: 16 };
const KILL_GOLD = { lesser: 0.15, normal: 0.8, miniBoss: 30, boss: 0 }; // 規格 ges.killGold（單人、森林區域倍率 1）
const REGEN_AT_MAX = { lesser: 0.0025, normal: 0.025, miniBoss: 1, boss: 1 };
const REGEN_AT_LOW = { lesser: 0.005, normal: 0.05, miniBoss: 1, boss: 1 };
const ORB_HEAL_RATIO = 0.15, ORB_TICKS = 6, ORB_INTERVAL = 0.25, ORB_PICKUP_RANGE = 1.1;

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

const monsterType = (e) => (e.boss ? "boss" : e.miniBoss ? "miniBoss" : e.monsterType ?? "normal");

/** 隨機取整（規格 DewMath.RandomRoundToInt）：小數部分當機率進位。 */
const randomRound = (rng, v) => Math.floor(v) + (nextFloat(rng) < v - Math.floor(v) ? 1 : 0);

/** 敵人死亡：給經驗（可能升級）、可能掉回復球。召喚物不給（規格：召喚不掉寶）。 */
export function onEnemyKilled(world, enemy) {
  const hero = world.hero;
  if (!hero?.alive || enemy.noDrops) return;
  const type = monsterType(enemy);
  const zone = world.encounter.zoneIndex ?? 0;
  const raw = 5 * Math.pow(1.2, Math.min(zone * 4, 30)) * (EXP_TYPE[type] ?? 1) * range(world.rng, 0.9, 1.1);
  gainExp(world, hero, randomRound(world.rng, raw), enemy);
  // 擊殺金幣（規格 GetKillGoldAmount：killGold × 區域倍率 × ±10%，隨機取整；清房時寫回 run）
  const gold = randomRound(world.rng, (KILL_GOLD[type] ?? 0) * (1 + 0.4 * zone) * range(world.rng, 0.9, 1.1)) + onModEnemyKilled(world, enemy); // 規格 killGoldMultiplierByZoneIndex 1+0.4x // 含遍地黃金的掉金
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
    addEntity(world, { type: "pickup", kind: "regenOrb", team: "neutral", x: enemy.x, y: enemy.y, r: 0.3 });
    emit(world, "orb.drop", { x: enemy.x, y: enemy.y });
  }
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

/** 升一級：各屬性加上「這一級的成長量」（保留精華等加成），目前生命加上最大生命增加量。 */
function levelUp(world, hero) {
  const def = world.content.get(hero.contentId);
  const before = statAtLevel(def.params, def.growth, hero.level);
  hero.level++;
  const after = statAtLevel(def.params, def.growth, hero.level);
  for (const k of ["attackDamage", "abilityPower", "armor"]) hero.stats[k] += after[k] - before[k];
  const oldMax = hero.maxHp;
  hero.stats.maxHp += after.maxHp - before.maxHp;
  hero.maxHp = Math.round(hero.stats.maxHp);
  hero.armor = hero.stats.armor;
  if (hero.maxHp > oldMax) hero.hp += hero.maxHp - oldMax;
  for (const fn of hero.hooks.onLevelUp ?? []) fn(world, hero);
  emit(world, "hero.levelUp", { heroId: hero.id, level: hero.level, x: hero.x, y: hero.y });
}

/** 回復球：英雄靠近就吸收，之後分 6 次回復。 */
export function updatePickups(world) {
  const hero = world.hero;
  if (!hero?.alive) return;
  for (const p of world.entities) {
    if (p.type !== "pickup" || !p.alive || p.kind !== "regenOrb") continue;
    if (dist2(p.x, p.y, hero.x, hero.y) > (ORB_PICKUP_RANGE + hero.r) ** 2) continue;
    p.alive = false;
    emit(world, "orb.pickup", { x: p.x, y: p.y });
    const per = (ORB_HEAL_RATIO * hero.maxHp * (1 + (hero.orbHealAmp ?? 0))) / ORB_TICKS;
    hero.regenTicks = (hero.regenTicks ?? []).concat(Array.from({ length: ORB_TICKS }, (_, i) => ({ at: world.tick + ticks(ORB_INTERVAL) * i, amount: per })));
  }
  if (hero.regenTicks?.length) {
    const due = hero.regenTicks.filter((r) => r.at <= world.tick);
    if (due.length) {
      hero.regenTicks = hero.regenTicks.filter((r) => r.at > world.tick);
      heal(world, hero, due.reduce((s, r) => s + r.amount, 0), "orb");
    }
  }
}
