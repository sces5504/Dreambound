// 角色熟練度（規格 RESULTS_AND_MASTERY.md／mastery_reference.mjs）：分段加權、首領擊殺下限、等級門檻、同一局只記一次。
import { rewardedMasteryPoints, runMastery, addMastery, recordResult, requiredMasteryPoints } from "../src/run/mastery.js";

export default {
  "分段加權邊界：20／40／60 分鐘"(t) {
    t.eq(rewardedMasteryPoints(20), Math.trunc(20 * 1.55 * 1000 * 1.6));
    t.eq(rewardedMasteryPoints(40), Math.trunc((20 * 1.55 + 20 * 1.35) * 1000 * 1.6));
    t.ok(Math.abs(rewardedMasteryPoints(60) - (20 * 1.55 + 20 * 1.35 + 20 * 1.2) * 1600) <= 2);
  },
  "首領擊殺下限：時間很短也至少有 首領×7 分鐘"(t) {
    t.eq(runMastery({ combatSeconds: 10, bossKills: 2, miniBossKills: 0 }), rewardedMasteryPoints(14));
  },
  "等級門檻與升級"(t) {
    const m = { level: 0, current: 0, total: 0 };
    t.eq(addMastery(m, 7280 + 7280 + 10), 2);
    t.eq([m.level, m.current], [2, 10]);
    t.eq(requiredMasteryPoints(99), 30600);
  },
  "同一局重複結算只記一次；最多保留 20 筆紀錄"(t) {
    const profile = {};
    const run = (seed) => ({ seed, heroId: "hero.verdedge", zoneIndex: 1, difficulty: "normal", result: { outcome: "victory", stats: { ticks: 60 * 600, kills: 50 }, level: 6, gold: 100, dust: 40 } });
    const a = recordResult(profile, run(1)); recordResult(profile, run(1));
    t.eq(profile.heroes["hero.verdedge"].runs, 1);
    t.ok(a.points > 0);
    for (let i = 2; i < 30; i++) recordResult(profile, run(i));
    t.eq(profile.history.length, 20);
  },
};
