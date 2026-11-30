// 週目（規格的 loop）：一局的區域路線與「跑完 4 區 → 下一週目」。純資料，不碰畫面。
// 規格：portable/RUN_PROGRESSION.md「選下一區」、behavior/csharp/ZoneManager.cs LoadNextZoneByContentSettings／OnLoopStart／SelectHardVariantBossZones。
//   每個 tier 配額 [1,1,1,1]（每週目 4 區）；寂鐘原（tier 3）首領走一般出口 → tier 歸 0、loopIndex+1、OnLoopStart：
//   清「本週目禁用的房間修飾器」（spawnOncePerLoop）、重選困難首領區域；每週目重新洗牌抽區域。區域索引一直往上加（不歸零）。
// 呼叫者：run.js（newRun、advanceZone、enterNode、roomSetup、onRoomCleared）、save.js（舊存檔遷移）、session.js（出口確認）。

import { createRng, hashSeed, int, shuffle } from "../sim/rng.js";
import { DIFFICULTIES } from "./difficulty.js";

/** 規格 zoneCountByTier（每個 tier 抽幾區）。總和＝每週目區數（GetScaledZoneIndex 的 num）。 */
export const ZONE_TIERS = [0, 1, 2, 3];
export const ZONES_PER_LOOP = ZONE_TIERS.length;
const LAST_TIER = ZONE_TIERS[ZONE_TIERS.length - 1];

/**
 * 某週目的區域路線（規格「選下一區」：tier 0→1→2→3，每層配額 1）：
 * 每層的候選依規格資源順序（zone_selection.json）排好，用種子抽一個；某層沒有區域就跳過。
 * 假設：規格用 DewRandom 洗牌＋Unity 全域亂數，本作用局種子的 hashSeed 抽（分布相同、序列不同）。
 * 第 1 週目的種子鍵維持 `${seed}:zones`（舊存檔與回放不變），之後每週目 `${seed}:zones:${loop}` 重抽（規格每輪重新列舉、洗牌）。
 */
export function planZones(content, seed, loopIndex = 0) {
  const rng = createRng(hashSeed(loopIndex ? `${seed}:zones:${loopIndex}` : `${seed}:zones`));
  const byRef = (a, b) => (a.params.specOrder ?? 0) - (b.params.specOrder ?? 0) || a.id.localeCompare(b.id);
  const plan = [];
  for (const tier of ZONE_TIERS) {
    const options = content.all("zone").filter((z) => z.params.tier === tier).sort(byRef);
    if (options.length) plan.push(options[options.length === 1 ? 0 : int(rng, options.length)].id);
  }
  return plan;
}

/**
 * 困難首領區域（規格 SelectHardVariantBossZones，週目開始時選）：從 currentZoneIndex+1 起的 4 個區域索引洗牌，取前 n 個
 * （n＝難度的 hardVariantBossZones：簡單／普通 0、困難 1、夢魘 2）。那些區域的首領用 pool 1（困難招式池）。
 * 第 1 週目開始時規格的 currentZoneIndex＝−1 → 候選 0..3；第 2 週目在寂鐘原（索引 3）之後 → 4..7。
 * 假設：規格用全域 DewRandom 洗牌，本作用 `${seed}:hardBoss:${loop}`。
 */
export function hardBossZonesFor(seed, difficulty, loopIndex, currentZoneIndex) {
  const n = Math.max(0, Math.min(DIFFICULTIES[difficulty]?.hardBossZones ?? 0, ZONES_PER_LOOP));
  if (!n) return [];
  const list = Array.from({ length: ZONES_PER_LOOP }, (_, j) => currentZoneIndex + 1 + j);
  return shuffle(createRng(hashSeed(`${seed}:hardBoss:${loopIndex}`)), list).slice(0, n).sort((a, b) => a - b);
}

/** 目前區域的首領用不用困難招式池（規格 isCurrentZoneHardVariant）。舊存檔沒有 hardBossZones：照舊看難度。 */
export function isHardBossZone(run) {
  if (!Array.isArray(run.hardBossZones)) return !!DIFFICULTIES[run.difficulty ?? "normal"]?.hardBoss;
  return run.hardBossZones.includes(run.zoneIndex ?? 0);
}

/** 目前區域是週目的最後一區（最後一個 tier，而且路線上沒有下一區）＝首領之後走一般出口會進下一週目。 */
export function isLoopEnd(content, run, plan) {
  const tier = content.get(run.zoneId).params.tier;
  return tier === LAST_TIER && !plan[plan.indexOf(run.zoneId) + 1];
}

/**
 * 開始下一週目（規格 LoadNextZoneByContentSettings 的 tier 歸零＋OnLoopStart）。在 advanceZone 增加區域索引「之前」呼叫。
 * 換掉 zonePlan（每週目只放那一輪的 4 區；indexOf 才不會找到上一輪的同名區域）、清本週目禁用的修飾器、重選困難首領區域。
 */
export function startLoop(content, run) {
  run.loopIndex = (run.loopIndex ?? 0) + 1;
  run.zonePlan = planZones(content, run.seed, run.loopIndex);
  run.loopBannedMods = [];
  run.hardBossZones = hardBossZonesFor(run.seed, run.difficulty ?? "normal", run.loopIndex, run.zoneIndex ?? 0);
}

/**
 * 規格 RoomModifierBase.spawnOncePerLoop：這種修飾器的房間載入時，把它記進本週目禁用名單，
 * 之後的區域生成地圖時不再放（ZoneManager.LoadModifierLightPrefabsOfCurrentZone）；下一週目清空。
 */
export function banOncePerLoopMods(content, run, node) {
  for (const id of node.mods ?? []) {
    const type = content.has(id) ? content.get(id).record?.type : null;
    if (!type || !content.get(id).record.spawnOncePerLoop) continue;
    run.loopBannedMods = run.loopBannedMods ?? [];
    if (!run.loopBannedMods.includes(type)) run.loopBannedMods.push(type);
  }
}

/** 畫面顯示的週目數（第 1 週目＝loopIndex 0）。 */
export const loopNumber = (run) => (run?.loopIndex ?? 0) + 1;
