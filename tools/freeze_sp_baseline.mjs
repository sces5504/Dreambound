// 凍結單人逐 tick 基準：node tools/freeze_sp_baseline.mjs [情境名稱…] [--force]
// 每個情境：機器人玩一次錄腳本（tests/baseline/<名稱>.script.json.gz）→ 重播兩次確認結果一致 → 寫摘要（<名稱>.trace.json）。
// **已經有檔案的情境不會覆蓋**（除非 --force）。多人工作期間不要用 --force：基準是用來證明單人沒被改到的。
// 情境清單 tests/sp_scenarios.mjs；工具 tests/sp_trace.mjs；比對 tests/sp_baseline.test.mjs。

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { createContent } from "../src/content/index.js";
import { SCENARIOS } from "../tests/sp_scenarios.mjs";
import { recordScenario, traceScript } from "../tests/sp_trace.mjs";

const dir = fileURLToPath(new URL("../tests/baseline/", import.meta.url));
const args = process.argv.slice(2);
const force = args.includes("--force");
const only = args.filter((a) => !a.startsWith("--"));
mkdirSync(dir, { recursive: true });

const content = createContent();
for (const spec of SCENARIOS) {
  if (only.length && !only.includes(spec.name)) continue;
  const scriptPath = `${dir}${spec.name}.script.json.gz`, tracePath = `${dir}${spec.name}.trace.json`;
  if (!force && existsSync(scriptPath) && existsSync(tracePath)) { console.log(`略過（已凍結）${spec.name}`); continue; }
  const t0 = Date.now();
  const script = recordScenario(spec, content);
  const a = traceScript(script, content), b = traceScript(script, content);
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${spec.name}：同一份腳本重播兩次結果不同（模擬不確定？）`);
  writeFileSync(scriptPath, gzipSync(JSON.stringify(script)));
  writeFileSync(tracePath, JSON.stringify(a, null, 1) + "\n");
  const ticks = a.rooms.reduce((n, r) => n + r.ticks, 0);
  console.log(`凍結 ${spec.name}：${a.rooms.length} 間、${ticks} tick、結束在 ${a.view}${a.result ? "（" + a.result.outcome + "）" : ""}（${((Date.now() - t0) / 1000).toFixed(1)} 秒）`);
}
