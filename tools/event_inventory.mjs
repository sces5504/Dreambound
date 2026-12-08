// 事件的盤點（架構整理第 3 輪：事件目錄，docs/arch/R3_EVENT_CATALOG.md）：掃原始碼，印出
//   發出事件的位置數、字面名稱、名稱是算出來的位置、音效對照表與畫面事件特效各自對不上的名稱、每個事件字面寫出的欄位。
// 這是開工前的初版（只有靜態掃描，用正規表示式，會漏跨行與變數）；票 #22 要把它補成正式的盤點工具（加「觀察」模式：跑測試記下真的發出的事件與欄位）。
// 用法：node tools/event_inventory.mjs（只印，不寫檔）。
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (f === "vendor" ? [] : walk(p)) : p.endsWith(".js") ? [p] : []; });

// ── 發出的位置：emit(world, 名稱, 資料) ──
const sites = {}, computed = [], byDir = {}, inExpr = {};
let calls = 0;
for (const f of walk(join(ROOT, "src"))) {
  const src = readFileSync(f, "utf8"), rel = relative(ROOT, f);
  for (const m of src.matchAll(/\bemit\(\s*([\w.]+)\s*,\s*([^,)]{1,80})/g)) {
    if (/function\s*$/.test(src.slice(Math.max(0, m.index - 10), m.index))) continue; // emit 自己的定義
    calls++;
    const top = rel.split("/").slice(0, 2).join("/");
    byDir[top] = (byDir[top] ?? 0) + 1;
    const lit = m[2].trim().match(/^"([\w.]+)"$/);
    if (lit) (sites[lit[1]] ??= new Set()).add(rel);
    else { computed.push(`${rel}: ${m[2].trim()}`); for (const q of m[2].matchAll(/(?<![=!]==\s*)"([\w.]+)"/g)) if (q.index > 0) (inExpr[q[1]] ??= new Set()).add(rel); } // 三元運算、?? 預設值裡寫出的名稱
  }
}
const names = Object.keys(sites).sort();
console.log(`發出位置 ${calls} 處；字面名稱 ${names.length} 個；名稱是算出來的 ${computed.length} 處`, byDir);
console.log("名稱是算出來的：\n  " + [...new Set(computed)].join("\n  "));

// 算出來的名稱的來源：資料裡寫 event: "…" 的地方（房間道具互動的結果等）
const fromData = {};
for (const f of [...walk(join(ROOT, "src/run")), ...walk(join(ROOT, "src/sim"))]) for (const m of readFileSync(f, "utf8").matchAll(/event:\s*(?:\w+\s*\?\s*)?"([\w.]+)"(?:\s*:\s*"([\w.]+)")?/g)) for (const n of [m[1], m[2]].filter(Boolean)) (fromData[n] ??= new Set()).add(relative(ROOT, f));
console.log("資料裡寫 event: 的名稱：", Object.entries(fromData).map(([n, s]) => `${n}（${[...s].join("、")}）`).join("；"));

// ── 音效對照表 ──
const { EVENT_SOUNDS } = await import(join(ROOT, "src/audio/event_sounds.js"));
const sound = new Set(EVENT_SOUNDS.map((r) => r.event));
const known = new Set([...names, ...Object.keys(fromData), ...Object.keys(inExpr)]);
console.log("算出來的那幾處裡寫出的名稱：", Object.keys(inExpr).join(", "));
console.log(`音效對照表 ${sound.size} 列（刻意安靜 ${EVENT_SOUNDS.filter((r) => r.silent).length}）`);
console.log("有發出、音效表沒有：", [...known].filter((n) => !sound.has(n)).join(", ") || "無");
console.log("音效表有、找不到發出處（含算出來的名稱，要人工看）：", [...sound].filter((n) => !known.has(n)).join(", ") || "無");

// ── 畫面的事件特效 ──
const fxSrc = readFileSync(join(ROOT, "src/render/event_fx.js"), "utf8");
const cases = [...new Set([...fxSrc.matchAll(/case "([\w.]+)"/g)].map((m) => m[1]))];
console.log(`event_fx 的 case ${cases.length} 個；找不到發出處：`, cases.filter((n) => !known.has(n)).join(", ") || "無");
console.log("純轉發的 case（只有 run(同名, ev, world)）：", [...fxSrc.matchAll(/^\s*((?:case "[^"]+":\s*)+)run\("([\w.]+)", ev, world\);\s*break;/gm)].map((m) => m[2]).join(", "));
const { EVENT_FX } = await import(join(ROOT, "src/content/fx_recipes.js"));
const keys = Object.keys(EVENT_FX);
console.log(`EVENT_FX 配方鍵 ${keys.length} 個；不是事件名稱的（事件＋欄位值組出來的、後援、或沒人用）：`, keys.filter((k) => !known.has(k)).join(", "));

// ── 欄位（只看字面寫出的物件；展開與變數看不到）──
const fields = {};
for (const f of [...walk(join(ROOT, "src/sim")), ...walk(join(ROOT, "src/run"))]) {
  for (const m of readFileSync(f, "utf8").matchAll(/\bemit\(\s*[\w.]+\s*,\s*"([\w.]+)"\s*(?:,\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\})?/g)) {
    const s = (fields[m[1]] ??= { n: 0, keys: new Set() });
    s.n++;
    for (const k of (m[2] ?? "").replace(/\{[^{}]*\}/g, "0").split(",")) { const key = k.trim().match(/^(\.\.\.)?(\w+)/); if (key) s.keys.add((key[1] ?? "") + key[2]); }
  }
}
console.log(`欄位名稱 ${new Set(Object.values(fields).flatMap((s) => [...s.keys])).size} 種；欄位最多的：`, Object.entries(fields).sort((a, b) => b[1].keys.size - a[1].keys.size).slice(0, 8).map(([k, s]) => `${k}（${s.keys.size} 個欄位、${s.n} 處）`).join("、"));
if (process.argv.includes("--fields")) for (const [k, s] of Object.entries(fields).sort()) console.log(`  ${k}: ${[...s.keys].join(", ")}`);
