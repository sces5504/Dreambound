// 結算紀錄與角色熟練度（規格 portable/RESULTS_AND_MASTERY.md、mastery_reference.mjs）：
//   本局熟練度＝依「有效分鐘」分段加權（前 20 分 ×1.55、次 20 ×1.35、第三段 ×1.2、其餘 ×1）×1000×1.6；
//   有效分鐘＝max(戰鬥秒數÷60×1.3, 首領擊殺×7)。等級門檻查表（30 級以上 30600）。
//   與規格不同（使用者 2026-11-30：「不用記錄小頭目擊殺」）：規格的保底還有「＋小頭目擊殺×1.5」，本作不記錄小頭目擊殺、拿掉這一項。
//   玩家檔案（localStorage，見 ui/star_board.js 的 loadProfile）另存最近 20 局紀錄與每位角色的累計統計。
//   靈薄獄：勝利時記下這位角色通過的最深深度（hs.limboDepth，src/run/limbo.js recordLimbo）；歷史紀錄多存 limbo 深度。
// 純函式，介面（ui/screen_results.js）呼叫 recordResult 一次並顯示回傳的摘要。

import { recordLimbo, limboDepth } from "./limbo.js";

const f = Math.fround;

export const MASTERY_LEVEL_COSTS = Object.freeze([
  7280, 7280, 8190, 8190, 9100, 10500, 11550, 11550, 12600, 12600,
  15680, 15680, 16800, 16800, 17920, 19040, 20230, 20230, 21420, 21420,
  21420, 21420, 21420, 21420, 21420, 21420, 21420, 21420, 21420, 21420,
  30600,
]);

export function rewardedMasteryPoints(minutes) {
  let remaining = f(minutes), weighted = 0;
  for (const [size, eff] of [[20, 1.55], [20, 1.35], [20, 1.2], [Infinity, 1]]) {
    const take = Math.min(remaining, size);
    weighted = f(weighted + f(take * f(eff)));
    remaining = f(remaining - take);
  }
  return Math.trunc(f(f(weighted * 1000) * f(1.6)));
}

export function runMastery({ combatSeconds, bossKills }) {
  const minutes = f(f(f(combatSeconds) / 60) * f(1.3));
  const floor = f(f(bossKills) * 7); // 規格另有 小頭目擊殺×1.5（本作不記錄，見檔頭）
  return rewardedMasteryPoints(Math.max(minutes, floor));
}

export const requiredMasteryPoints = (level) => MASTERY_LEVEL_COSTS[Math.max(0, Math.min(MASTERY_LEVEL_COSTS.length - 1, level))];

/** 把點數加到角色熟練度（{ level, current, total }），回傳升了幾級。 */
export function addMastery(m, points) {
  m.total += points;
  m.current += points;
  let ups = 0;
  while (m.current >= requiredMasteryPoints(m.level)) { m.current -= requiredMasteryPoints(m.level); m.level++; ups++; }
  return ups;
}

/**
 * 結算時記錄一次（同一局重複呼叫不會重複加）。profile：玩家檔案物件（會被修改，呼叫者負責存檔）。
 * 回傳 { points, level, current, need, ups, wins, runs, limbo: { depth, record, newRecord } }。
 */
export function recordResult(profile, run) {
  const r = run.result;
  const runId = `${run.seed}:${run.heroId}:${r.stats.ticks}:${r.outcome}`;
  profile.heroes = profile.heroes ?? {};
  const hs = (profile.heroes[run.heroId] = profile.heroes[run.heroId] ?? { runs: 0, wins: 0, kills: 0, gold: 0, dust: 0, bestLevel: 0, bestZone: 0, mastery: { level: 0, current: 0, total: 0 } });
  profile.history = profile.history ?? [];
  const win = r.outcome === "victory";
  const zonesCleared = win ? (run.zoneIndex ?? 0) + 1 : run.zoneIndex ?? 0;
  const points = runMastery({ combatSeconds: r.stats.ticks / 60, bossKills: zonesCleared });
  let ups = 0, limbo;
  if (profile.lastRunId !== runId) {
    limbo = recordLimbo(hs, run); // 靈薄獄最深通過（只在勝利時更新）
    profile.lastLimboNew = limbo.newRecord;
    profile.lastRunId = runId;
    hs.runs++; if (win) hs.wins++;
    hs.kills += r.stats.kills ?? 0; hs.gold += r.gold ?? 0; hs.dust += r.dust ?? 0;
    hs.bestLevel = Math.max(hs.bestLevel, r.level ?? 1); hs.bestZone = Math.max(hs.bestZone, zonesCleared);
    ups = addMastery(hs.mastery, points);
    profile.history.unshift({ runId, heroId: run.heroId, outcome: r.outcome, difficulty: run.difficulty ?? "normal", ...(limboDepth(run) ? { limbo: limboDepth(run) } : {}), seconds: Math.round(r.stats.ticks / 60), kills: r.stats.kills ?? 0, zone: zonesCleared, level: r.level ?? 1 });
    profile.history = profile.history.slice(0, 20); // 規格：最多 20 筆
    profile.lastUps = ups;
  } else {
    ups = profile.lastUps ?? 0;
    limbo = { depth: limboDepth(run), record: hs.limboDepth ?? 0, newRecord: !!profile.lastLimboNew };
  }
  return { points, level: hs.mastery.level, current: hs.mastery.current, need: requiredMasteryPoints(hs.mastery.level), ups, wins: hs.wins, runs: hs.runs, limbo };
}
