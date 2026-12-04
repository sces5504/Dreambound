// 房間修飾器的「房內效果」（規格 behavior/csharp/RoomMod_*.cs；數值在 src/content/room_mods.js）。
// 敵人數量／換怪／生命強度加成在生成遭遇時處理（src/run/encounters.js）；獎勵變化在 src/run/run.js。
// 這裡處理：英雄加成（加速時空）、燃燒的樹（林火）、全體回血光環（殘留的指引）、金礦石與擊殺掉金（遍地黃金）、指引祭壇的回復大圈（guidanceBurst）。
// 呼叫者：world.js（createWorld → initRoomMods、stepWorld → tickRoomMods）、hero.js（applyRoomModsToHero）、progression.js（擊殺）。

// 多人（docs/PLAN.md M4）：這個檔案目前只照顧第一位英雄（primaryHero）；要改成「每位英雄」。
import { addEntity, emit, ticks, schedule } from "./world.js";
import { primaryHero, isActiveHero } from "./heroes.js";
import { int } from "./rng.js";
import { dist } from "./geometry.js";
import { heal, dealDamage } from "./combat.js";
import { applyStatus } from "./statuses.js";
import { BATCH_ROOMMOD_HANDLERS } from "./batches/index.js";
import { handlerTable } from "./handler_table.js";
import { HUNTED_HANDLERS } from "./hunted.js";
import { nextFloat, range as randRange } from "./rng.js";

/** 指引祭壇的回復範圍（規格 Shrine_Guidance：range 半徑 15、explodeDelay 1 秒、healDelayByDistance 0.02 秒／格）。 */
export const GUIDANCE_BURST = { radius: 15, delay: 1, delayPerTile: 0.02 };

/**
 * 指引祭壇啟動後：1 秒後在祭壇炸開一個半徑 15 格的回復大圈，圈裡每位還站著的英雄依距離晚一點（每格 0.02 秒）回復。
 * healFor(hero)＝那位英雄回復多少（祭壇比例 × 最大生命；清醒夢的魚鱗／閃夢瓶由呼叫者算好）。
 * 原本只有按的人當場回血（使用者 2026-12-04：「要像規格一樣有一個大圈圈恢復所有附近的人」）。
 * 呼叫者：src/run/session.js（按 F 用指引祭壇）。
 */
export function guidanceBurst(world, x, y, healFor) {
  const B = GUIDANCE_BURST;
  schedule(world, B.delay, (w) => {
    emit(w, "guidance.burst", { x, y, r: B.radius });
    for (const h of w.heroes ?? [w.hero]) {
      if (!isActiveHero(h)) continue;
      const d = dist(x, y, h.x, h.y);
      if (d > B.radius + (h.r ?? 0)) continue;
      schedule(w, Math.max(1 / 60, d * B.delayPerTile), (w2) => {
        if (!isActiveHero(h)) return;
        const amount = healFor(h);
        if (amount > 0) { heal(w2, h, amount, "guidance"); w2.flags.guidanceHealed = true; } // run 層：補過的血要寫回存檔（session.js afterStep）
      });
    }
  });
}

const BASE_ROOM_MOD_HANDLERS = {
  mod_accelerated_time: {
    hero(world, hero, p) {
      hero.stats.attackSpeed += p.hero.attackSpeed / 100;
      hero.permanentMoveBonus += p.hero.moveSpeed / 100;
      for (const slot of ["q", "w", "e", "r"]) if (hero.skills[slot]) hero.skills[slot].haste += p.hero.haste;
    },
    init(world, def) { world.pendingDaze = def.params.daze; }, // 規格：進房時恍惚（英雄建立後套用）
  },
  mod_engulfed_in_flame: {
    init(world, def) {
      const trees = [...world.room.circleObstacles, ...(world.room.edgeTrees ?? [])].filter((c) => c.r >= 0.8); // 原版房間：邊界上的樹也算（room_build.js edgeTrees）
      world.burningTrees = trees.filter(() => nextFloat(world.rng) < def.params.treeFireChance).map((c) => ({ x: c.x, y: c.y, r: c.r }));
    },
    tick(world, def) {
      if (world.tick % 30 !== 0 || !primaryHero(world).alive) return;
      const h = primaryHero(world), p = def.params;
      if (world.burningTrees?.some((t) => dist(t.x, t.y, h.x, h.y) <= t.r + p.burnRadius + h.r)) {
        dealDamage(world, { source: null, target: h, base: h.maxHp * p.burnDps * 0.5, type: "true", element: "fire", tags: { skill: "engulfedInFlame", dot: true }, origin: { x: h.x, y: h.y } });
      }
    },
  },
  mod_lingering_guidance: {
    tick(world, def) {
      const p = def.params;
      if (world.tick % ticks(p.interval) !== 0) return;
      for (const e of world.entities) {
        if (!e.alive || (e.type !== "hero" && e.type !== "enemy") || e.spawning) continue;
        let k = e.type === "hero" ? p.heroFactor : e.boss || e.miniBoss ? 1 : e.monsterType === "lesser" ? p.lesser : p.normal / (e.unstoppable ? 3 : 1);
        const amount = (e.maxHp / 100) * p.healPct * k;
        // 規格 Se_LingeringAuraOfGuidance：回復強度從 3 開始，受傷時每次回復後遞減（怪物 −0.22、英雄 −0.125，夾在 0.2–3）；
        // 英雄脫戰時：清房後 ×8、未清房 ×1.5
        e.auraStrength = e.auraStrength ?? p.strength;
        heal(world, e, amount * e.auraStrength, "aura");
        if (e.type === "hero" && (world.flags.cleared || world.encounter?.state === "idle")) e.auraStrength = world.flags.cleared ? 8 : 1.5;
        else if (e.hp + amount * 0.25 < e.maxHp) e.auraStrength = Math.max(0.2, Math.min(3, e.auraStrength - (e.type === "enemy" ? 0.22 : 0.125)));
      }
    },
  },
  mod_gold_everywhere: {
    init(world) { world.goldOnDeath = true; }, // 金礦石在 initRoomMods 建；停用一般祭壇在 run.js
  },
  // ---- 靛痕庭 ----
  mod_black_rain: { init(world, def) { world.blackRain = def.params; } }, // 受到元素傷害 −50%、無元素 +50%（combat.js）
  mod_ink_strike: {
    // 墨擊：未清房時每 5–12 秒擲一次（0.7 × 房間面積曲線），在英雄附近預警 2.8 秒後圓 r7 擊飛＋緩速 65%（也會打到怪物），無傷害
    init(world, def) { world.inkStrikeAt = ticks(randRange(world.rng, ...def.params.initDelay)); },
    tick(world, def) {
      const p = def.params;
      if (world.flags.cleared || world.tick < world.inkStrikeAt || !primaryHero(world).alive) return;
      world.inkStrikeAt = world.tick + ticks(randRange(world.rng, ...p.interval));
      const area = world.room.w * world.room.h;
      const chance = p.baseChance * Math.max(0, Math.min(0.9, area <= 200 ? 0 : area <= 444 ? ((area - 200) / 244) * 0.526 : 0.526 + ((area - 444) / 92) * 0.374));
      if (nextFloat(world.rng) >= chance) return;
      const a = nextFloat(world.rng) * Math.PI * 2, r = nextFloat(world.rng) * p.spread;
      const x = primaryHero(world).x + Math.cos(a) * r, y = primaryHero(world).y + Math.sin(a) * r;
      emit(world, "telegraph", { areaId: -world.tick, shape: { kind: "circle", x, y, r: p.radius }, style: "ink", clock: "world", startTick: world.tick, hitTick: world.tick + ticks(p.warn) });
      schedule(world, p.warn + 0.1, (w) => {
        emit(w, "telegraph.cancel", { areaId: -(w.tick - ticks(p.warn + 0.1)) });
        emit(w, "inkStrike.hit", { x, y, r: p.radius });
        for (const e of w.entities) {
          if (!e.alive || (e.type !== "hero" && e.type !== "enemy") || e.unstoppable || e.spawning) continue;
          if (dist(e.x, e.y, x, y) > p.radius + e.r) continue;
          applyStatus(w, e, "stun", { duration: 0.6 });
          applyStatus(w, e, "slow", { duration: p.slowTime, amount: p.slow });
        }
      });
    },
  },
  mod_small_soul: {}, mod_anitya: {}, // 祠堂道具在 run.js placeRoomProps，互動在 session.js；小魂效果在 applyRoomModsToHero

  // 下列修飾器的效果不在房內模擬：艱難戰鬥（敵人加成在 encounters.js、高稀有獎勵在 run.js）、葉犬群（encounters.js）、
  // 指引祭壇與升級之井（道具在 run.js placeRoomProps，互動在 session.js）、小頭目（encounters.js）
  mod_harder_fight: {}, mod_leaf_puppies: {}, mod_spawn_guidance: {}, mod_spawn_well: {}, mod_spawn_miniboss: {},
};

/** createWorld 時呼叫：記下修飾器、建立金礦石等道具。 */
export function initRoomMods(world, ids = [], props = []) {
  world.mods = ids.filter((id) => world.content.has(id)).map((id) => world.content.get(id));
  world.roomPropSpots = props.filter((p) => !p.used).map((p) => ({ x: p.x, y: p.y })); // 修飾器的不動實體擺位要避開這些道具（src/sim/prop_spots.js）
  for (const def of world.mods) ROOM_MOD_HANDLERS[def.behavior]?.init?.(world, def);
  // 礦石（金礦石：遍地黃金與每房預設；夢塵石：每房預設，src/run/room_stones.js）：打一下扣 1，碎了掉金幣／夢塵；
  // 碎掉的記在 run（session 同步），重新整理不會再出現
  props.forEach((p, index) => {
    if ((p.kind !== "goldStone" && p.kind !== "dreamStone") || p.used) return;
    addEntity(world, { type: "prop", kind: p.kind, team: "enemy", hittable: true, body: true, mass: 999, x: p.x, y: p.y, r: 0.55, hp: p.hits, maxHp: p.hits, armor: 0, oneDamage: true, statuses: {}, shields: [], propIndex: index, gold: p.gold ?? 0, dust: p.dust ?? 0, unstoppable: true });
  });
}

/** 建英雄時套用修飾器的英雄效果（重建英雄也會重新套，所以數值一致）。 */
export function applyRoomModsToHero(world, hero, setup = {}) {
  for (const def of world.mods ?? []) ROOM_MOD_HANDLERS[def.behavior]?.hero?.(world, hero, def.params);
  // 小魂（靛痕庭小魂祠，跨房保留、離開區域清除）：每次普攻命中，0.15 秒後每層各打 0.5×AD，層間 0.1 秒
  const souls = setup.smallSoul ?? 0;
  if (souls > 0 && world.content.has("roommod.small_soul")) {
    const p = world.content.get("roommod.small_soul").params;
    hero.smallSoul = souls;
    hero.hooks.onHit.push((w, h, t, hit) => {
      if (!hit.tags?.basic || hit.tags?.proc) return;
      for (let i = 0; i < Math.min(p.maxStacks, souls); i++) schedule(w, p.delay + i * p.gap, (w2) => {
        if (!t.alive) return;
        dealDamage(w2, { source: h, target: t, base: h.stats.attackDamage * p.adRatio, type: "physical", tags: { proc: true, skill: "smallSoul" }, procs: false });
        emit(w2, "smallSoul.hit", { x: t.x, y: t.y, i });
      });
    });
  }
  if (world.pendingDaze) { applyStatus(world, hero, "stun", { duration: world.pendingDaze }); world.pendingDaze = 0; }
}

export function tickRoomMods(world) {
  for (const def of world.mods ?? []) ROOM_MOD_HANDLERS[def.behavior]?.tick?.(world, def);
}

/** 敵人倒下時（遍地黃金）：掉 4–6 金幣（次級怪 ×0.5）。 */
export function onModEnemyKilled(world, enemy) {
  if (!world.goldOnDeath || enemy.noDrops) return 0;
  const def = world.mods.find((d) => d.behavior === "mod_gold_everywhere");
  const [lo, hi] = def.params.deathGold;
  let n = lo + int(world.rng, hi - lo + 1);
  if (enemy.monsterType === "lesser") n *= def.params.lesserGold;
  return Math.round(n);
}

/** 道具被打碎（金礦石、夢塵石）：金幣／夢塵入帳（清房時寫回 run）。純夢的夢塵石（沒有 propIndex）由純夢自己付夢塵。 */
export function breakProp(world, prop) {
  const gold = prop.gold ?? 0, dust = prop.propIndex !== undefined ? prop.dust ?? 0 : 0;
  if (gold) world.stats.goldGained = (world.stats.goldGained ?? 0) + gold;
  if (dust) world.stats.dustGained = (world.stats.dustGained ?? 0) + dust;
  if (prop.propIndex !== undefined) world.flags.propsBroken = [...(world.flags.propsBroken ?? []), prop.propIndex];
  emit(world, "prop.break", { x: prop.x, y: prop.y, kind: prop.kind, gold, dust });
}

/** 總表：本體＋批次內容的處理器（查找時合併，見 handler_table.js）。 */
export const ROOM_MOD_HANDLERS = handlerTable(BASE_ROOM_MOD_HANDLERS, () => ({ ...HUNTED_HANDLERS, ...BATCH_ROOMMOD_HANDLERS })); // HUNTED_HANDLERS：獵人佔領的迎接波（src/sim/hunted.js）
