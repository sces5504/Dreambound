// 被獵人佔領的房間（房內，規格 RoomMod_Hunted、Se_HunterBuff、RoomMonsters.WelcomingSpawnRoutine；數值 src/content/hunted.js）：
//   applyHunterBuff：怪物帶獵人增益（移速／攻速／急速，生命／攻擊／能力強度 %、體型、AI 預判覆寫；不掉金幣經驗）；
//   rollHunter：波次怪物依 encounter.hunterChance 擲骰（encounter.js 每隻生成後呼叫；機率 0 時不擲，不動到沒被佔領的房間的亂數）；
//   迎接波（encounter.welcome，run 層 src/run/hunted_room.js 產生）：進房後延遲刷一組波次（不屬於任何區段、不擋區段清除），刷完打完前出口鎖住。
// 呼叫者：room_mods.js（ROOM_MOD_HANDLERS.mod_hunted）、encounter.js（rollHunter）、batches/roommods_more.js（伏擊的獵手）。

// 多人（docs/PLAN.md M4）：這個檔案目前只照顧第一位英雄（primaryHero）；要改成「每位英雄」。
import { emit, ticks } from "./world.js";
import { primaryHero } from "./heroes.js";
import { nextFloat, int, range } from "./rng.js";
import { createEnemy } from "./enemies/common.js";
import { pickSpawnPoint } from "./room_build.js";
import { HUNTED, HUNTER_BUFF } from "../content/hunted.js";

/**
 * 怪物加上獵人增益（Se_HunterBuff＋RoomMod_Hunted.ApplyHunterStatBonusAndAIPrediction）。
 * level：整局獵殺等級；stats：要不要加生命／攻擊／體型／預判（伏擊照規格一定加；波次見 HUNTED.statBonusOnWaveHunters）。
 * 數值直接改在實體上（之後幻膚用加成後的生命算護盾）。
 */
export function applyHunterBuff(world, e, level, { stats = true, buff = true } = {}) {
  if (buff) {
    e.speed *= 1 + HUNTER_BUFF.moveSpeed / 100;
    e.attackSpeed += HUNTER_BUFF.attackSpeed / 100;
    e.cooldownMult = (e.cooldownMult ?? 1) / (1 + HUNTER_BUFF.abilityHaste / 100); // 技能急速 +40
  }
  e.hunter = true;
  e.noDrops = true; // 規格 PickupManager.HandleDeathDrop：帶 HunterBuff 的怪不掉金幣與經驗
  if (!stats) return e;
  const hp = HUNTED.hunterHealthAmp(level), dmg = HUNTED.hunterDamageAmp(level), size = HUNTED.hunterSizeMultiplier(level);
  e.maxHp = Math.round(e.maxHp * (1 + hp)); e.hp = Math.round(e.hp * (1 + hp));
  e.ad *= 1 + dmg; e.ap *= 1 + dmg;
  e.r *= size; e.renderScale = (e.renderScale ?? 1) * size; // 外圈半徑與畫面大小（render/draw_world.js 讀 renderScale）
  if (nextFloat(world.rng) < HUNTED.smartMonsterRatio(level)) e.smartPrediction = true; // AI 預判覆寫：每次取預判值都另外擲 0–1（enemies/ink_enemies.js predictionStrength）
  return e;
}

/** 波次生成的怪物：依 hunterChance 擲獵人增益（首領不擲；規格 SpawnMonstersRoutine 每隻生成後 s.random.Value() < hunterChance）。 */
export function rollHunter(world, e, hunterChance, level) {
  if (!(hunterChance > 0) || e.boss || e.hunter) return false;
  if (nextFloat(world.rng) >= hunterChance) return false;
  applyHunterBuff(world, e, level, { stats: HUNTED.statBonusOnWaveHunters });
  emit(world, "hunter.buff", { entityId: e.id, x: e.x, y: e.y });
  return true;
}

// ---------------------------------------------------------------- 迎接波

const alive = (world) => world.entities.filter((e) => e.alive && e.type === "enemy" && e.welcome);
const population = (world) => alive(world).reduce((sum, e) => sum + (e.params.cost ?? 1), 0);

/** 英雄附近 3–10 格的出生點（迎接波不屬於任何區段：原版房間不用進行中區段的格子）。 */
function welcomeSpot(world, radius) {
  const room = world.room, g = room.grid, h = primaryHero(world);
  if (!g) return pickSpawnPoint(world, radius, 3, 10);
  const need = Math.ceil(radius / g.cell), cells = [];
  const c0 = Math.floor(h.x / g.cell), r0 = Math.floor(h.y / g.cell), R = Math.ceil(10 / g.cell);
  for (let r = Math.max(0, r0 - R); r <= Math.min(g.rows - 1, r0 + R); r++) for (let c = Math.max(0, c0 - R); c <= Math.min(g.cols - 1, c0 + R); c++) {
    const i = r * g.cols + c;
    if (!g.walk[i] || g.closed?.[i] || g.clear[i] < need) continue;
    const x = (c + 0.5) * g.cell, y = (r + 0.5) * g.cell, d = Math.hypot(x - h.x, y - h.y);
    if (d >= 3 && d < 10) cells.push({ x, y });
  }
  return cells.length ? cells[int(world.rng, cells.length)] : { x: h.x, y: h.y };
}

/** 每 tick（room_mods.js mod_hunted.tick）：迎接波的延遲 → 依序刷波次 → 全滅才解鎖出口。 */
export function tickWelcome(world) {
  const plan = world.encounter.welcome;
  if (!plan || !primaryHero(world)) return;
  const st = (world.welcome ??= { state: "wait", at: world.tick + ticks(plan.delay), wave: -1, queue: [], timer: 0 });
  if (st.state === "done") return;
  world.flags.exitLocked = true; // 規格：迎接期間鎖住 Rift（room_sections.js nearExit、hero.js 舊出口都看這個）
  if (st.state === "wait") {
    if (world.tick < st.at) return;
    st.state = "active";
    emit(world, "hunter.welcome", { x: primaryHero(world).x, y: primaryHero(world).y, waves: plan.waves.length });
    startWave(world, plan, st, 0);
    return;
  }
  while (st.queue.length && st.queue[0].at <= world.tick) {
    const spec = st.queue.shift(), def = world.content.get(spec.id);
    const at = welcomeSpot(world, def.params.radius);
    const e = createEnemy(world, spec.id, at.x, at.y, { scale: plan.scale, spec });
    e.welcome = true; // 不擋區段清除（encounter.js 只看區段自己的怪）
    rollHunter(world, e, plan.hunterChance, plan.hunterLevel);
  }
  st.timer += 1 / 60;
  const wave = plan.waves[st.wave], last = st.wave >= plan.waves.length - 1;
  if (!last && !st.queue.length) {
    if (population(world) <= wave.nextAtPopulation || st.timer >= wave.timeout) startWave(world, plan, st, st.wave + 1);
  } else if (last && !st.queue.length && !alive(world).length) {
    st.state = "done";
    world.flags.exitLocked = false;
    emit(world, "hunter.welcomeDone", { x: primaryHero(world).x, y: primaryHero(world).y });
  }
}

function startWave(world, plan, st, index) {
  st.wave = index; st.timer = 0;
  const wave = plan.waves[index];
  // 規格：每隻之間 0.1–0.5 秒（這裡用波次的生成間隔，和一般波次一樣）
  const gap = wave.spawnInterval ?? range(world.rng, 0.1, 0.5);
  st.queue.push(...wave.enemies.map((spec, i) => ({ ...spec, at: world.tick + Math.round(ticks(gap) * i) })));
}

/** 房間修飾器處理器（src/sim/room_mods.js 合併）：Hunted 的房內效果＝迎接波；商人撤離／背包的效果在 run 層。 */
export const HUNTED_HANDLERS = {
  mod_hunted: { tick: (world) => tickWelcome(world) },
  mod_no_merchant: {}, mod_merchant_backpack: {},
};
