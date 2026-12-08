// 掃原始碼找「發出事件的位置」（架構整理第 3 輪：事件目錄）：src/sim 與 src/run 裡每一個 emit(世界, 名稱, 資料)。
//   字面名稱：名稱 → ["檔案:行", …]；
//   算出來的名稱：名稱不是字串（三元運算、r.event…）的位置，附上運算式裡寫出的名稱；
//   資料裡寫的名稱：房間道具互動、編輯操作的結果 { event: "…" }（src/run/session.js 用 r.event 發出）。
// 呼叫者：tools/event_inventory.mjs（盤點）、tests/event_catalog.test.mjs（原始碼的名稱都在事件目錄、目錄的名稱都找得到發出處）。
// 用正規表示式：emit 的第二個參數是字串就算字面名稱（可以跨行）；變數名稱一律列進「算出來的」，由事件目錄的 COMPUTED 說明它會產生哪些名稱。

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") ? [p] : []; });
const lineOf = (src, index) => src.slice(0, index).split("\n").length;

/** 掃 src/sim、src/run：{ calls, byDir, sites: 名稱 → ["檔案:行"], computed: [{ file, line, expr, names }], fromData: 名稱 → ["檔案:行"] }。 */
export function scanEmitSites() {
  const sites = {}, computed = [], byDir = {}, fromData = {};
  let calls = 0;
  for (const f of [...walk(join(ROOT, "src/sim")), ...walk(join(ROOT, "src/run"))]) {
    const src = readFileSync(f, "utf8"), rel = relative(ROOT, f);
    for (const m of src.matchAll(/\bemit\(\s*([\w.]+)\s*,\s*([^,)]{1,80})/g)) {
      if (/function\s*$/.test(src.slice(Math.max(0, m.index - 10), m.index))) continue; // emit 自己的定義
      calls++;
      const top = rel.split("/").slice(0, 2).join("/");
      byDir[top] = (byDir[top] ?? 0) + 1;
      const line = lineOf(src, m.index), lit = m[2].trim().match(/^"([\w.]+)"$/);
      if (lit) (sites[lit[1]] ??= []).push(`${rel}:${line}`);
      else computed.push({ file: rel, line, expr: m[2].trim(), names: [...m[2].matchAll(/(?<![=!]==\s*)"([\w.]+)"/g)].filter((q) => q.index > 0).map((q) => q[1]) }); // 三元運算、?? 預設值裡寫出的名稱
    }
    for (const m of src.matchAll(/\bevent:\s*(?:\w+\s*\?\s*)?"([\w.]+)"(?:\s*:\s*"([\w.]+)")?/g)) for (const n of [m[1], m[2]].filter(Boolean)) (fromData[n] ??= []).push(`${rel}:${lineOf(src, m.index)}`);
  }
  return { calls, byDir, sites, computed, fromData };
}
