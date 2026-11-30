// 驗收 4：固定種子＋同一組輸入，能重跑選角、探索、戰鬥、祭壇掉落／撿取／放槽與存檔續玩；另跑一次遭遇中重開。
// 比對：房間順序、每房關鍵戰鬥事件、命中總量、房間 RNG 狀態、每個安全節點的存檔雜湊、最後存檔。
// 基準檔：tests/cases/<案例>.json（腳本）、tests/goldens/<案例>.json（摘要）。npm run goldens 重生。

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { recordRun, replayRun } from "./harness.mjs";

const dir = fileURLToPath(new URL(".", import.meta.url));
export const CASES = {
  full_run_seed16: { seed: 16, picks: {}, policy: {} },
  // 閃刺＋迎刃＋先鋒權、首領前只清 5 間戰鬥房
  riposte_route_seed7: {
    seed: 7, picks: { q: "skill.fleche", r: "skill.riposte", identity: "skill.vanguard" },
    policy: { targetRooms: 5 },
  },
};

/** 只保留要比對的欄位。 */
export const comparable = (s) => ({
  roomOrder: s.roomOrder,
  rooms: s.rooms.map((r) => ({ roomId: r.roomId, key: r.key, hitTotal: r.hitTotal, rngState: r.rngState, ticks: r.ticks })),
  saveHashes: s.saveHashes,
  finalSaveHash: s.finalSaveHash,
  result: s.result,
});

export function loadCase(name) {
  const casePath = `${dir}cases/${name}.json`, goldenPath = `${dir}goldens/${name}.json`;
  return { script: JSON.parse(readFileSync(casePath, "utf8")), golden: JSON.parse(readFileSync(goldenPath, "utf8")) };
}

function ensureCase(t, name) {
  const casePath = `${dir}cases/${name}.json`, goldenPath = `${dir}goldens/${name}.json`;
  if (t.updateGoldens || !existsSync(casePath) || !existsSync(goldenPath)) {
    const spec = CASES[name];
    const { script, summary } = recordRun({ seed: spec.seed, picks: spec.picks, policy: spec.policy });
    writeFileSync(casePath, JSON.stringify(script));
    writeFileSync(goldenPath, JSON.stringify(comparable(summary), null, 1));
  }
  return loadCase(name);
}

const tests = {};
for (const name of Object.keys(CASES)) {
  tests[`${name}：重播與基準一致（房間順序、關鍵事件、存檔）`] = (t) => {
    const { script, golden } = ensureCase(t, name);
    const a = comparable(replayRun(script).summary);
    t.eq(a.roomOrder, golden.roomOrder, "房間順序");
    t.eq(a.rooms, golden.rooms, "每房關鍵事件");
    t.eq(a.saveHashes, golden.saveHashes, "每個安全節點的存檔");
    t.eq(a.finalSaveHash, golden.finalSaveHash, "最後存檔");
    t.eq(a.result, golden.result, "結算");
    t.ok(golden.result?.outcome, "這個案例玩到結算");
  };

  tests[`${name}：在選路前重新整理續玩，結果不變`] = (t) => {
    const { script, golden } = ensureCase(t, name);
    const nodeSteps = script.steps.map((s, i) => (s.type === "node" ? i : -1)).filter((i) => i > 0);
    const refreshes = nodeSteps.map((stepIndex) => ({ stepIndex }));
    const a = comparable(replayRun(script, { refreshes }).summary);
    t.ok(refreshes.length >= 4, "至少在 4 個安全節點重新整理");
    t.eq(a.rooms, golden.rooms);
    t.eq(a.saveHashes, golden.saveHashes);
    t.eq(a.result, golden.result);
  };
}

tests["遭遇中重新整理：從進房節點重打，同一組輸入得到同樣的戰鬥"] = (t) => {
  const { script, golden } = ensureCase(t, "full_run_seed16");
  // 找第二個戰鬥房，在打到一半時重新整理
  const roomSteps = script.steps.map((s, i) => (s.type === "room" ? i : -1)).filter((i) => i >= 0);
  const target = roomSteps.find((i, k) => k >= 1 && script.steps[i].ticks > 600);
  const { summary } = replayRun(script, { refreshes: [{ stepIndex: target, atTick: Math.floor(script.steps[target].ticks / 2) }] });
  const a = comparable(summary);
  t.eq(a.rooms, golden.rooms, "重打的房間事件與原本完全相同");
  t.eq(a.saveHashes, golden.saveHashes, "存檔序列相同");
  t.eq(a.result, golden.result);
};

tests["同一腳本連跑兩次完全相同（含 RNG 狀態）"] = (t) => {
  const { script } = ensureCase(t, "full_run_seed16");
  t.eq(comparable(replayRun(script).summary), comparable(replayRun(script).summary));
};

export default tests;
