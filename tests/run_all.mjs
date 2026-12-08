// 測試執行器：node tests/run_all.mjs [--update-goldens] [--observe-events=<檔案>] [過濾字串]
// 依序執行 tests/*.test.mjs。每個測試檔 export default 一個 { name: async (t) => {} } 物件。
// t.eq / t.ok / t.notEq 是簡單斷言；t.updateGoldens 表示要重寫基準檔。
// 每個發出的事件都要對得上事件目錄（src/sim/event_catalog.js：名稱、一定有的欄位、沒有多出來的欄位），不對就讓那個測試失敗。
// --observe-events：改成觀察每個發出的事件（tests/event_observer.mjs，只記錄不檢查），結束時把結果寫成 JSON（tools/event_inventory.mjs --observe 用）。

import { readdir, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const updateGoldens = args.includes("--update-goldens");
const filter = args.find((a) => !a.startsWith("--")) ?? "";
const observeFile = args.find((a) => a.startsWith("--observe-events="))?.slice("--observe-events=".length) ?? null;

// 發出事件的掛點（同一個行程裡 import 每個測試檔，所以掛一次全部生效；遊戲本身不掛）：
//   平常＝事件目錄的檢查（src/sim/event_catalog.js checkEvent）：問題先記下來，那個測試跑完再讓它失敗（不丟例外進模擬）；
//   --observe-events＝觀察（盤點用），只記錄不報錯。
const { setEmitWatcher } = await import("../src/sim/world.js");
const { checkEvent, allEvents } = await import("../src/sim/event_catalog.js");
let observer = null;
const eventProblems = new Map(); // 這個測試裡事件目錄的問題 → 次數
const emitted = new Set(); // 整套測試發出過的名稱（最後列出目錄裡沒發出過的）
if (observeFile) {
  const { createEventObserver } = await import("./event_observer.mjs");
  observer = createEventObserver();
  setEmitWatcher(observer.watch);
} else {
  setEmitWatcher((event) => {
    emitted.add(event.kind);
    const p = checkEvent(event);
    if (p) eventProblems.set(p, (eventProblems.get(p) ?? 0) + 1);
  });
}

class AssertionError extends Error {}
const makeT = () => ({
  updateGoldens,
  ok(cond, msg = "預期為真") { if (!cond) throw new AssertionError(msg); },
  eq(a, b, msg = "") {
    const sa = JSON.stringify(a), sb = JSON.stringify(b);
    if (sa !== sb) throw new AssertionError(`${msg}\n  實際：${sa?.slice(0, 400)}\n  預期：${sb?.slice(0, 400)}`);
  },
  notEq(a, b, msg = "") { if (JSON.stringify(a) === JSON.stringify(b)) throw new AssertionError(`${msg}（不應相等）`); },
  throws(fn, pattern, msg = "預期丟出錯誤") {
    try { fn(); } catch (err) { if (!pattern || pattern.test(err.message)) return err; throw new AssertionError(`${msg}：錯誤訊息不符 ${err.message}`); }
    throw new AssertionError(msg);
  },
});

const files = (await readdir(here)).filter((f) => f.endsWith(".test.mjs")).sort();
// 重生基準時先跑 replay（其他測試會讀它產生的基準檔）
if (updateGoldens) files.sort((a, b) => (b === "replay.test.mjs") - (a === "replay.test.mjs"));
let passed = 0, failed = 0;
const started = Date.now();
for (const file of files) {
  const mod = await import(pathToFileURL(join(here, file)).href);
  for (const [name, fn] of Object.entries(mod.default)) {
    const label = `${file.replace(".test.mjs", "")} › ${name}`;
    if (filter && !label.includes(filter)) continue;
    const t0 = Date.now();
    observer?.setLabel(label);
    eventProblems.clear();
    try {
      await fn(makeT());
      if (eventProblems.size) throw new AssertionError(`事件目錄的檢查沒過（src/sim/event_catalog.js）：\n      ${[...eventProblems].map(([p, n]) => `${p}（${n} 次）`).join("\n      ")}`);
      passed++;
      console.log(`  ✔ ${label} (${Date.now() - t0}ms)`);
    } catch (err) {
      failed++;
      console.log(`  ✘ ${label}\n    ${String(err.stack ?? err).split("\n").slice(0, 6).join("\n    ")}`);
    }
  }
}
// 報告（不算失敗）：事件目錄裡整套測試沒發出過的名稱（有些要很特定的情境才會發生；它們靠 tests/event_catalog.test.mjs 的原始碼檢查）
if (!observer && !filter) { const never = allEvents().map((e) => e.name).filter((n) => !emitted.has(n)); if (never.length) console.log(`\n事件目錄裡整套測試沒發出過的 ${never.length} 個（報告，不算失敗）：${never.join(", ")}`); }
if (observer) { await writeFile(observeFile, JSON.stringify({ filter, passed, failed, ...observer.result() })); console.log(`事件觀察已寫入 ${observeFile}`); }
console.log(`\n${passed} 通過，${failed} 失敗（${((Date.now() - started) / 1000).toFixed(1)} 秒）${updateGoldens ? "　〔已更新基準〕" : ""}`);
process.exit(failed ? 1 : 0);
