// 靈薄獄（Limbo）的房內效果（規格 GameMod_Limbo.OnActorAdd／GetStatBonus、Se_LimboBossDecorator；數值 src/content/limbo.js）。
// world.limbo＝{ depth, powerMult, hasteMult, hasteMultBare }（沒選＝null，下面每個掛點第一行就返回、不碰任何亂數 → 沒選靈薄獄時重播完全不變）。
// 掛點（呼叫者）：
//   initLimbo …………………… world.js createWorld（設定來自 src/run/limbo.js limboRoomConfig；在幻膚之後：深度 4 加幻膚機率）
//   limboOnEnemySpawn ……… enemies/common.js createEnemy（所有怪物的屬性加成、首領裝飾標記）
//   limboOnHero ………………… batches/roommods_more.js applyRunEffects（深度 3：英雄受到的護盾 ×0.65）
//   limboOnHeroHit ……………… combat.js dealDamage（深度 6：首領／小頭目打到英雄 → 迷惘）
//   limboExpMult ……………… progression.js onEnemyKilled（深度 3：經驗 ×0.8）
//   limboElementDecay ……… statuses.js applyElement（深度 4：元素狀態持續 ×1.4）
// 規格「首領」＝IsAnyBoss（首領與小頭目）。首領裝飾（Se_LimboBossDecorator）只是特效：e.limboBoss，畫在 src/render/limbo_fx.js。

import { LIMBO, limboMonsterSpeed } from "../content/limbo.js";
import { addDelusional, isRangedHero } from "./mirage_skin.js";

/** cfg（src/run/limbo.js limboRoomConfig）：{ depth, powerMult, hasteMult, hasteMultBare }；沒選＝null。 */
export function initLimbo(world, cfg) {
  world.limbo = cfg?.depth ? { depth: cfg.depth, powerMult: cfg.powerMult ?? 1, hasteMult: cfg.hasteMult ?? 1, hasteMultBare: cfg.hasteMultBare ?? 1 } : null;
  if (!world.limbo) return;
  // 深度 4：這個房間的幻膚機率 +10%（規格 Room.monsters.addedMirageChance；只在幻膚開著時有作用）
  if (world.limbo.depth >= 4 && world.mirage) world.mirage.chance += LIMBO.d4MirageSkinChance;
}

const anyBoss = (e) => !!(e.boss || e.miniBoss); // 規格 IsAnyBoss

/**
 * 怪物生成（規格 OnActorAdd → AddStatBonus(GetStatBonus)）。規格的 StatBonus 百分比與平值都和難度的加成「相加」：
 *   攻速：attackSpeedMultiplier += %；移速：movementSpeedMultiplier += %（相對基礎移速）；
 *   攻擊／能力強度：×(1+(難度%+15%)) → 本作已乘過 (1+難度%)，再乘比值；技能急速：(難度急速＋40) 換成冷卻倍率（比值都在 run/limbo.js 算好）。
 * scale：createEnemy 拿到的倍率。帶難度的（difficultyScale，有 cooldownMult）才乘強度比值——召喚物常用「母體目前的 AD」當倍率
 *   （riftcrown、basic_enemies），母體已經含靈薄獄加成，再乘會重複；沒帶難度急速的召喚物只加 +40。
 */
export function limboOnEnemySpawn(world, e, scale = null) {
  const L = world.limbo;
  if (!L) return;
  const d = L.depth;
  const boss = anyBoss(e);
  const speedPct = boss ? (d >= 5 ? LIMBO.d5BossAtkSpd : 0) : limboMonsterSpeed(d);
  const movePct = boss ? (d >= 5 ? LIMBO.d5BossMovSpd : 0) : limboMonsterSpeed(d);
  if (speedPct) e.attackSpeed += speedPct / 100;
  if (movePct) e.speed += (e.params?.speed ?? e.speed) * (movePct / 100);
  const fromDifficulty = scale?.cooldownMult !== undefined;
  if (d >= 1) e.cooldownMult = (e.cooldownMult ?? 1) * (fromDifficulty ? L.hasteMult : L.hasteMultBare);
  if (d >= 2) {
    if (fromDifficulty) { e.ad *= L.powerMult; e.ap *= L.powerMult; }
    e.armor = (e.armor ?? 0) + LIMBO.d2Armor;
  }
  if (boss) e.limboBoss = true; // 規格 Se_LimboBossDecorator（每一層都有；只是特效）
}

/** 深度 3：英雄受到的護盾 ×(1−0.35)（規格 takenShieldProcessor ApplyReduction）。建英雄／重建後呼叫。 */
export function limboOnHero(world, hero) {
  const L = world.limbo;
  if (!L || L.depth < 3) return;
  hero.shieldAmp = (hero.shieldAmp ?? 1) * (1 - LIMBO.d3ShieldReduction);
}

/**
 * 深度 6：首領／小頭目打到英雄（不含火焰燃燒的跳傷）→ 迷惘：近戰英雄 30 層、遠程 90 層（已有就加層並重設時間）。
 * 規格 ActorEvent_OnDealDamage（Se_Elm_Fire 除外）。
 */
export function limboOnHeroHit(world, source, hero, hit) {
  const L = world.limbo;
  if (!L || L.depth < 6 || !source || !anyBoss(source) || hero.type !== "hero") return;
  if (hit?.tags?.skill === "burn") return;
  addDelusional(world, hero, isRangedHero(hero) ? LIMBO.d6DelusionRanged : LIMBO.d6DelusionMelee); // 特效走迷惘本身的 mirage.delusional 事件
}

/** 深度 3：擊殺經驗倍率（規格 GameManager.gainedExpMultiplier，在 RandomRoundToInt 之前）。 */
export const limboExpMult = (world) => (world.limbo?.depth >= 3 ? 1 - LIMBO.d3ExpReduction : 1);

/** 深度 4：元素狀態（火焰、寒冷、光、暗）的持續時間倍率（規格 ElementalStatusEffect.decayTime ×1.4，敵我都是）。 */
export const limboElementDecay = (world) => (world.limbo?.depth >= 4 ? 1 + LIMBO.d4ElementalDurationAmp : 1);
