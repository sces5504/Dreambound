// 測試執行器：node tests/run_all.mjs [--update-goldens] [--observe-events=<檔案>] [過濾字串]
// 依序執行 tests/*.test.mjs。每個測試檔 export default 一個 { name: async (t) => {} } 物件。
// t.eq / t.ok / t.notEq 是簡單斷言；t.updateGoldens 表示要重寫基準檔。
// --observe-events：整套測試期間觀察每個發出的事件（tests/event_observer.mjs），結束時把結果寫成 JSON（tools/event_inventory.mjs --observe 用）。

import { readdir, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const updateGoldens = args.includes("--update-goldens");
const filter = args.find((a) => !a.startsWith("--")) ?? "";
const observeFile = args.find((a) => a.startsWith("--observe-events="))?.slice("--observe-events=".length) ?? null;

// 事件觀察：掛在發出事件的函式上（同一個行程裡 import 每個測試檔，所以掛一次全部生效）
let observer = null;
if (observeFile) {
  const { setEmitWatcher } = await import("../src/sim/world.js");
  const { createEventObserver } = await import("./event_observer.mjs");
  observer = createEventObserver();
  setEmitWatcher(observer.watch);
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
    try {
      await fn(makeT());
      passed++;
      console.log(`  ✔ ${label} (${Date.now() - t0}ms)`);
    } catch (err) {
      failed++;
      console.log(`  ✘ ${label}\n    ${String(err.stack ?? err).split("\n").slice(0, 6).join("\n    ")}`);
    }
  }
}
if (observer) { await writeFile(observeFile, JSON.stringify({ filter, passed, failed, ...observer.result() })); console.log(`事件觀察已寫入 ${observeFile}`); }
console.log(`\n${passed} 通過，${failed} 失敗（${((Date.now() - started) / 1000).toFixed(1)} 秒）${updateGoldens ? "　〔已更新基準〕" : ""}`);
process.exit(failed ? 1 : 0);
