// 遭遇生成（照規格 spawn_Forest_Default，見 docs/spec/ENEMIES.md「波次」）：
// 2–3 波；每波各自擲預算 2–3.5；刷怪池每輪洗牌，每項依機率與「本區已清節點數」條件生成數量範圍內的敵人，
// 嘗試的成本嚴格大於預算才停。小頭目修飾器：以一隻小頭目取代最後一波。同一個房間種子 → 同一組波次。

import { createRng, hashSeed, int, nextFloat, range, shuffle, pick, randomRound } from "../sim/rng.js";
import { COOP_SCALING, coopFactorOf } from "../sim/coop_scaling.js";
import { difficultyScale } from "./difficulty.js";

const rollRange = (rng, [a, b]) => range(rng, a, b);
const rollInt = (rng, [a, b]) => a + int(rng, b - a + 1);

/**
 * @param {object} o { nodeType, roomSeed, clearedCount, difficulty, miniBoss }
 */
/**
 * 規格 monsterSpawnPopulationMultiplierByTurnIndex＝Clamp(0.5+0.08×回合, 0, 1)（GameManager.GetAdjustedMonsterSpawnPopulation；
 * 回合＝本區第幾次房間旅行，進新區歸 0）。使用者 2026-11-30：「規格從 50% 開始，我們從 70% 開始」→ 本區第 1 間 70%，之後每間 +8%，第 5 間起滿。
 * turnIndex 沒給（測試、圖鑑、示範）＝不打折。
 */
export const TURN_POPULATION = { start: 0.7, perTurn: 0.08 };
export const turnPopulation = (turnIndex) => (turnIndex === undefined || turnIndex === null ? 1 : Math.max(0, Math.min(1, TURN_POPULATION.start + TURN_POPULATION.perTurn * Math.max(0, turnIndex - 1))));

export function generateEncounter(content, zoneDef, { nodeType, roomSeed, clearedCount = 0, difficulty = "normal", zoneIndex = 0, miniBoss = false, mods = [], hardBoss, population = 1, turnIndex = null, coopPlayers = 1 }) {
  const coopF = coopFactorOf(coopPlayers); // 多人的人數係數（單人 0：下面兩處完全跳過、不多抽亂數）
  const table = zoneDef.params.encounters[nodeType];
  const scale = difficultyScale(difficulty, zoneIndex, zoneDef, { hardBoss }); // hardBoss：這一區是不是困難首領區域（src/run/loop.js；沒給＝難度預設）
  const zoneId = zoneDef.id; // 星座「在暮穗林…」看區域本身（規格比對 Zone_Forest），不看區域索引（週目後森林是索引 4、8…）
  if (!table) return { kind: "none", scale, difficulty, zoneIndex, zoneId };
  const rng = createRng(hashSeed(`${roomSeed}:encounter`));
  // 首領：bosses 有多個時依房間種子擲（靛痕庭 50% A／50% B）
  if (table.boss || table.bosses) return { kind: "boss", boss: table.bosses ? pick(rng, table.bosses) : table.boss, scale, difficulty, zoneIndex, zoneId, initialDelay: table.initialDelay };

  const costOf = (id) => content.get(id).params.cost;
  let waveCount = rollInt(rng, table.waves);
  if (coopF > 0) waveCount = Math.max(1, randomRound(rng, waveCount * (1 + COOP_SCALING.wavesPerF * coopF))); // 多人：波數 ×(1 + 0.125F)（假設：小數隨機取整）
  // 房間修飾器（src/content/room_mods.js）：數量倍率、換怪、敵人加成
  const modDefs = mods.filter((id) => content.has(id)).map((id) => content.get(id));
  const popMult = modDefs.reduce((k, d) => k * (d.params.population ?? 1), population); // population：被獵人佔領的人口倍率、迎接波的面積倍率（src/run/hunted_room.js）
  const override = modDefs.find((d) => d.params.monster && typeof d.params.monster === "string")?.params;
  const waves = [];
  for (let w = 0; w < waveCount; w++) {
    const budget = rollRange(rng, table.budget) * popMult * turnPopulation(turnIndex) * (1 + COOP_SCALING.spawnPerF * coopF); // 多人：每波數量 ×(1 + 0.55F)
    const enemies = [];
    let spent = 0;
    // 逐輪洗牌刷怪池，直到嘗試的成本超過預算
    for (let pass = 0; pass < 8 && spent <= budget; pass++) {
      const pool = shuffle(rng, table.pool.filter((p) => clearedCount >= p.minCleared));
      for (const entry of pool) {
        if (spent > budget) break;
        if (nextFloat(rng) >= entry.chance) continue;
        const n = rollInt(rng, entry.count);
        for (let i = 0; i < n && spent <= budget; i++) {
          spent += costOf(entry.enemy);
          enemies.push(override ? { id: override.monster, sizeRange: override.size, hpBase: override.hpBase, hpPerSize: override.hpPerSize } : { id: entry.enemy });
        }
      }
    }
    if (!enemies.length) enemies.push({ id: "enemy.buttonback" }, { id: "enemy.buttonback" });
    waves.push({
      enemies,
      nextAtPopulation: rollRange(rng, table.nextWaveAtPopulation),
      timeout: rollRange(rng, table.nextWaveTimeout),
      spawnInterval: rollRange(rng, table.spawnInterval),
    });
  }
  // 強敵試煉（貪婪之壺的代價，規格 RoomMod_ChallengingFight）：最靠近出口的區段改刷 2 隻小頭目
  const miniBossCount = Math.max(miniBoss ? 1 : 0, ...modDefs.map((d) => d.params.miniBossCount ?? 0));
  if (miniBossCount > 0) {
    // 規格（Section_Monsters.ActivateCombatRoutine 的 spawnMiniBossInstead）：這個區段「改刷小頭目、不刷一般波次」——整組波次換成一波小頭目
    // （2026-12-01 對照規格後修正：以前只換掉最後一波，前面的一般怪照刷）。多隻之間隔 0.5 秒。
    const enemies = Array.from({ length: miniBossCount }, () => ({ id: pick(rng, table.miniBossCandidates), miniBoss: true }));
    waves.splice(0, waves.length, { enemies, nextAtPopulation: 0, timeout: 9999, spawnInterval: 0.5, miniBoss: true });
  }
  // 敵人加成（艱難戰鬥、遍地黃金、加速時空）
  const s = { ...scale };
  for (const d of modDefs) {
    const p = d.params, m = p.monster && typeof p.monster === "object" ? p.monster : null;
    if (p.hp !== undefined && p.power !== undefined) { s.hp *= 1 + p.hp / 100; s.damage *= 1 + p.power / 100; }
    if (m) { s.hp *= 1 + (m.hp ?? 0) / 100; s.damage *= 1 + (m.power ?? 0) / 100; s.moveSpeed = (s.moveSpeed ?? 0) + (m.moveSpeed ?? 0) / 100; s.attackSpeed = (s.attackSpeed ?? 0) + (m.attackSpeed ?? 0) / 100; }
    if (p.size) s.sizeScale = (s.sizeScale ?? 1) * (Array.isArray(p.size) ? 1 : p.size);
  }
  // 這個房間可出現的敵人（純夢的雕像、遙憶的幻影、伏擊召來的獵手從這裡抽；src/sim/batches/roommods_more.js）
  const pool = [...new Set(table.pool.filter((p) => clearedCount >= p.minCleared).map((p) => p.enemy))];
  return {
    kind: "waves", waves, scale: s, difficulty, mods, zoneIndex, zoneId, pool,
    initialDelay: rollRange(rng, table.initialDelay),
  };
}

/**
 * 原版房間有好幾個戰鬥區段（規格：每個戰鬥區段各自刷一整組波次，見 COMBAT_SECTIONS.md）：
 * 第 k 區用房間種子＋k 另外產生一組波次，放進 encounter.sectionWaves（sim/room_sections.js 依序取用）。
 * 小頭目只放在最後一個區段。只有一個區段時照舊（不改變原本的遭遇）。
 */
export function withSectionWaves(content, zoneDef, encounter, opts, sectionCount) {
  if (encounter.kind !== "waves" || !(sectionCount > 1)) return encounter;
  const sectionWaves = [];
  for (let k = 0; k < sectionCount; k++) {
    const last = k === sectionCount - 1;
    const e = k === 0 && !opts.miniBoss ? encounter : generateEncounter(content, zoneDef, { ...opts, roomSeed: hashSeed(`${opts.roomSeed}:section:${k}`), miniBoss: last && opts.miniBoss });
    sectionWaves.push(e.waves);
  }
  return { ...encounter, waves: sectionWaves[0], sectionWaves };
}
