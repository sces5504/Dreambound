// 單人逐 tick 基準（多人改造的安全網）：照凍結的腳本重播，每房的逐 tick 雜湊（事件順序、亂數、實體、英雄）、
// 流程紀錄、每次存檔、最後的 run 都要跟凍結時一模一樣。**失敗＝單人行為被改到了，不可以重新凍結來讓它通過。**
// 情境 tests/sp_scenarios.mjs；工具 tests/sp_trace.mjs；凍結 tools/freeze_sp_baseline.mjs（基準檔在 tests/baseline/）。

import { readFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { createContent } from "../src/content/index.js";
import { SCENARIOS } from "./sp_scenarios.mjs";
import { traceScript, CHUNK } from "./sp_trace.mjs";

const dir = fileURLToPath(new URL("./baseline/", import.meta.url));
const content = createContent();

/** 找出第一個不同的地方，講成人看得懂的一句話。 */
function firstDifference(now, frozen) {
  for (let i = 0; i < Math.max(now.rooms.length, frozen.rooms.length); i++) {
    const a = now.rooms[i], b = frozen.rooms[i];
    if (!a || !b) return `房間數不同：現在 ${now.rooms.length} 間、基準 ${frozen.rooms.length} 間`;
    if (a.roomId !== b.roomId) return `第 ${i + 1} 間房間不同：現在 ${a.roomId}、基準 ${b.roomId}`;
    const c = a.chunks.findIndex((h, k) => h !== b.chunks[k]);
    if (c >= 0) return `第 ${i + 1} 間（${a.roomId}）在 tick ${c * CHUNK + 1}–${(c + 1) * CHUNK} 之間開始不同`;
    if (a.ticks !== b.ticks) return `第 ${i + 1} 間（${a.roomId}）長度不同：現在 ${a.ticks} tick、基準 ${b.ticks} tick`;
    if (a.final !== b.final) return `第 ${i + 1} 間（${a.roomId}）在最後不到 ${CHUNK} 個 tick 內不同`;
    if (a.events !== b.events) return `第 ${i + 1} 間（${a.roomId}）事件數不同`;
  }
  if (JSON.stringify(now.saves) !== JSON.stringify(frozen.saves)) return "房間內容相同，但存檔內容不同";
  if (now.flow !== frozen.flow) return "房間內容相同，但流程紀錄（session.log）不同";
  if (now.finalRun !== frozen.finalRun) return "房間內容相同，但最後的 run 狀態不同";
  return JSON.stringify(now) === JSON.stringify(frozen) ? null : "摘要的其他欄位不同";
}

const tests = {};
for (const spec of SCENARIOS) {
  tests[`${spec.name}：逐 tick 與凍結的基準一致`] = (t) => {
    const scriptPath = `${dir}${spec.name}.script.json.gz`, tracePath = `${dir}${spec.name}.trace.json`;
    t.ok(existsSync(scriptPath) && existsSync(tracePath), `缺基準檔：node tools/freeze_sp_baseline.mjs ${spec.name}`);
    const script = JSON.parse(gunzipSync(readFileSync(scriptPath)).toString("utf8"));
    const frozen = JSON.parse(readFileSync(tracePath, "utf8"));
    const diff = firstDifference(traceScript(script, content), frozen);
    t.ok(diff === null, `單人行為改變：${diff}`);
  };
}
export default tests;
