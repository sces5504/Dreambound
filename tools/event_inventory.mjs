// 事件的盤點（架構整理第 3 輪：事件目錄，docs/arch/R3_EVENT_CATALOG.md、票 #22）。兩種用法：
//   node tools/event_inventory.mjs            靜態掃描：發出位置數、字面名稱、名稱是算出來的位置與它可能產生的名稱、
//                                             音效對照表與畫面事件特效各自對不上的名稱、純轉發的分支、每個事件字面寫出的欄位（只印）。
//   node tools/event_inventory.mjs --observe  另外跑整套測試（tests/run_all.mjs --observe-events），記下真的發出的每個事件：
//                                             出現次數、每個欄位出現的比例（一定有／有時有）、單人／多人、整套測試沒發出過的名稱；
//                                             寫成 docs/arch/R3_EVENT_INVENTORY.md（給人看；下一張票寫目錄的依據）。
//     --observed=<檔案>                       不重跑測試，讀之前 --observe-events 寫出的 JSON。
//     --write-samples                         另外把每個名稱的一筆樣本寫進 tests/event_snapshots/samples.json
//                                             （事件輸出快照的 sample: 部分；只有要補新樣本時才重寫，寫了要重跑 node tests/event_snapshots.mjs 看差異）。
// 靜態掃描用正規表示式：名稱是變數的看不到（所以另外列出「算出來的」那幾處與它們的來源）。

import { readFileSync, readdirSync, statSync, writeFileSync, existsSync, mkdtempSync } from "node:fs";
import { join, relative } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (f === "vendor" ? [] : walk(p)) : p.endsWith(".js") ? [p] : []; });
const lineOf = (src, index) => src.slice(0, index).split("\n").length;

// ── 發出的位置：emit(world, 名稱, 資料) ──
/** 掃 src/：{ calls, byDir, sites: 名稱 → Set(檔案), computed: [{ at, expr, names }], fromData: 名稱 → Set(檔案) } */
export function scanSources() {
  const sites = {}, computed = [], byDir = {};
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
      else computed.push({ at: `${rel}:${lineOf(src, m.index)}`, expr: m[2].trim(), names: [...m[2].matchAll(/(?<![=!]==\s*)"([\w.]+)"/g)].filter((q) => q.index > 0).map((q) => q[1]) }); // 三元運算、?? 預設值裡寫出的名稱
    }
  }
  // 名稱寫在資料裡的：房間道具互動、編輯操作的結果 { event: "…" }（session.js 用 r.event 發出）
  const fromData = {};
  for (const f of [...walk(join(ROOT, "src/run")), ...walk(join(ROOT, "src/sim"))]) for (const m of readFileSync(f, "utf8").matchAll(/event:\s*(?:\w+\s*\?\s*)?"([\w.]+)"(?:\s*:\s*"([\w.]+)")?/g)) for (const n of [m[1], m[2]].filter(Boolean)) (fromData[n] ??= new Set()).add(relative(ROOT, f));
  for (const c of computed) if (/\br\.event\b/.test(c.expr)) c.names = [...new Set([...c.names, ...Object.keys(fromData)])];
  return { calls, byDir, sites, computed, fromData };
}

/** 畫面事件特效（event_fx.js）的 case 與純轉發的 case。 */
function scanEventFx() {
  const fxSrc = readFileSync(join(ROOT, "src/render/event_fx.js"), "utf8");
  const cases = [...new Set([...fxSrc.matchAll(/case "([\w.]+)"/g)].map((m) => m[1]))];
  const forwarding = [...fxSrc.matchAll(/^\s*((?:case "[^"]+":\s*)+)run\("([\w.]+)", ev, world\);\s*break;/gm)].map((m) => m[2]);
  return { cases, forwarding };
}

const scan = scanSources();
const literal = Object.keys(scan.sites).sort();
const computedNames = [...new Set(scan.computed.flatMap((c) => c.names))].sort();
const known = new Set([...literal, ...computedNames]);
const { EVENT_SOUNDS } = await import(join(ROOT, "src/audio/event_sounds.js"));
const sound = new Set(EVENT_SOUNDS.map((r) => r.event));
const { cases, forwarding } = scanEventFx();
const { EVENT_FX } = await import(join(ROOT, "src/content/fx_recipes.js"));
const fxKeys = Object.keys(EVENT_FX);

const lines = [];
const say = (s = "") => { lines.push(s); console.log(s); };
say(`發出位置 ${scan.calls} 處（${Object.entries(scan.byDir).map(([d, n]) => `${d} ${n}`).join("、")}）；字面名稱 ${literal.length} 個；名稱是算出來的 ${scan.computed.length} 處（可能產生 ${computedNames.length} 個名稱，其中 ${computedNames.filter((n) => !scan.sites[n]).length} 個只從那裡來）`);
say(`音效對照表 ${sound.size} 列（刻意安靜 ${EVENT_SOUNDS.filter((r) => r.silent).length}）；event_fx 的 case ${cases.length} 個（純轉發 ${forwarding.length} 個）；EVENT_FX 配方鍵 ${fxKeys.length} 個`);

// ── 欄位（只看字面寫出的物件；展開與變數看不到）──
const fields = {};
for (const f of [...walk(join(ROOT, "src/sim")), ...walk(join(ROOT, "src/run"))]) {
  for (const m of readFileSync(f, "utf8").matchAll(/\bemit\(\s*[\w.]+\s*,\s*"([\w.]+)"\s*(?:,\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\})?/g)) {
    const s = (fields[m[1]] ??= { n: 0, keys: new Set() });
    s.n++;
    for (const k of (m[2] ?? "").replace(/\{[^{}]*\}/g, "0").split(",")) { const key = k.trim().match(/^(\.\.\.)?(\w+)/); if (key) s.keys.add((key[1] ?? "") + key[2]); }
  }
}

if (!args.includes("--observe") && !args.some((a) => a.startsWith("--observed="))) {
  say("名稱是算出來的：");
  for (const c of scan.computed) say(`  ${c.at}: ${c.expr}  →  ${c.names.join(", ")}`);
  say(`有發出、音效表沒有：${[...known].filter((n) => !sound.has(n)).join(", ") || "無"}`);
  say(`音效表有、找不到發出處：${[...sound].filter((n) => !known.has(n)).join(", ") || "無"}`);
  say(`event_fx 的 case 找不到發出處：${cases.filter((n) => !known.has(n)).join(", ") || "無"}`);
  say(`純轉發的 case：${forwarding.join(", ")}`);
  say(`EVENT_FX 配方鍵不是事件名稱的：${fxKeys.filter((k) => !known.has(k)).join(", ")}`);
  say(`字面寫出的欄位名稱 ${new Set(Object.values(fields).flatMap((s) => [...s.keys])).size} 種；欄位最多的：${Object.entries(fields).sort((a, b) => b[1].keys.size - a[1].keys.size).slice(0, 8).map(([k, s]) => `${k}（${s.keys.size} 個欄位、${s.n} 處）`).join("、")}`);
  if (args.includes("--fields")) for (const [k, s] of Object.entries(fields).sort()) say(`  ${k}: ${[...s.keys].join(", ")}`);
  process.exit(0);
}

// ── 觀察：跑整套測試，記下真的發出的事件 ──
let observedFile = args.find((a) => a.startsWith("--observed="))?.slice("--observed=".length);
if (!observedFile) {
  observedFile = join(mkdtempSync(join(tmpdir(), "events-")), "observed.json");
  console.log(`跑整套測試並觀察事件（約一分鐘）…`);
  const r = spawnSync(process.execPath, [join(ROOT, "tests/run_all.mjs"), `--observe-events=${observedFile}`], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"] });
  if (!existsSync(observedFile)) { console.error(`測試沒有寫出觀察結果（結束碼 ${r.status}）`); process.exit(1); }
}
const observed = JSON.parse(readFileSync(observedFile, "utf8"));
const ev = observed.events;
const seen = Object.keys(ev).sort();
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const COMMON = ["kind", "seq", "tick", "subKind", "heroId"];

/** 一個事件的欄位表：名稱 → { n, single, multi, types }（單人＋多人合計）。 */
function fieldTable(s) {
  const out = {};
  for (const [side, p] of [["single", s.single], ["multi", s.multi]]) for (const [k, f] of Object.entries(p.fields)) {
    const o = (out[k] ??= { n: 0, single: 0, multi: 0, types: {} });
    o.n += f.n; o[side] += f.n;
    for (const [ty, c] of Object.entries(f.types)) o.types[ty] = (o.types[ty] ?? 0) + c;
  }
  return out;
}

const md = [];
md.push("# 事件盤點（自動產生）", "");
md.push(`> \`node tools/event_inventory.mjs --observe\` 產生，不要手改。架構整理第 3 輪（事件目錄）的依據：票 #23 寫名稱、#24 寫欄位。`);
md.push(`> 觀察＝整套測試（${observed.passed} 個測試通過、${observed.failed} 個失敗${observed.filter ? `、只跑「${observed.filter}」` : ""}）期間每個真的被發出的事件；欄位是**發出之後**的樣子（事件名稱在 \`kind\`，資料裡原本的 \`kind\` 在 \`subKind\`，另有 \`seq\`、\`tick\`，多人時自動加 \`heroId\`）。`, "");
md.push("## 數字", "");
md.push(`- 發出位置 ${scan.calls} 處（${Object.entries(scan.byDir).map(([d, n]) => `\`${d}\` ${n}`).join("、")}）`);
md.push(`- 字面名稱 ${literal.length} 個；名稱是算出來的 ${scan.computed.length} 處，可能產生 ${computedNames.length} 個名稱，其中 ${computedNames.filter((n) => !scan.sites[n]).length} 個只從那裡來；合計 ${known.size} 個名稱`);
md.push(`- 整套測試發出過 ${seen.length} 個名稱、共 ${Object.values(ev).reduce((a, s) => a + s.n, 0).toLocaleString("en")} 筆事件（多人世界裡 ${Object.values(ev).reduce((a, s) => a + s.multi.n, 0).toLocaleString("en")} 筆）`);
md.push(`- 原始碼裡有、整套測試沒發出過：${known.size - seen.filter((n) => known.has(n)).length} 個（見最後一節）`);
md.push(`- 發出過、原始碼掃描找不到的：${seen.filter((n) => !known.has(n)).map((n) => `\`${n}\``).join("、") || "無"}`, "");
md.push("## 名稱是算出來的", "");
md.push("| 位置 | 運算式 | 可能產生的名稱 |", "|---|---|---|");
for (const c of scan.computed) md.push(`| \`${c.at}\` | \`${c.expr.replace(/\|/g, "\\|")}\` | ${c.names.map((n) => `\`${n}\`${scan.sites[n] ? "" : "＊"}`).join("、")} |`);
md.push("", "＊＝只從這裡來（原始碼沒有字面發出）。`r.event` 的名稱寫在資料裡（`event: \"…\"`）：", "");
for (const [n, s] of Object.entries(scan.fromData).sort()) md.push(`- \`${n}\`：${[...s].map((f) => `\`${f}\``).join("、")}`);
md.push("", "## 每個事件的欄位（觀察）", "");
md.push("欄位後面：「一定有」＝每一筆都有；百分比＝有時有（出現的比例）；〔多人〕＝只在多人世界出現。共通欄位（`kind`、`seq`、`tick`，以及會出現時的 `subKind`、`heroId`）照樣列出，方便看比例。", "");
md.push("| 事件 | 次數（多人） | 第一個發出它的測試 | 欄位 |", "|---|---|---|---|");
for (const name of seen) {
  const s = ev[name], ft = fieldTable(s);
  const cols = Object.keys(ft).sort((a, b) => (COMMON.includes(a) - COMMON.includes(b)) || (ft[b].n - ft[a].n) || (a < b ? -1 : 1)).map((k) => {
    const f = ft[k], tag = f.n === s.n ? "一定有" : `${pct(f.n, s.n)}%`, multiOnly = !f.single && f.multi ? "〔多人〕" : "";
    return `\`${k}\` ${tag}${multiOnly}`;
  });
  md.push(`| \`${name}\` | ${s.n.toLocaleString("en")}${s.multi.n ? `（${s.multi.n.toLocaleString("en")}）` : ""} | ${(s.firstIn ?? "").replace(/\|/g, "\\|")} | ${cols.join("、")} |`);
}
md.push("", "## 原始碼裡有、整套測試沒發出過", "");
md.push("不算錯（有些要很特定的情境才會發生），#23 的目錄照樣要收；#24 寫欄位時要讀原始碼補（下面附原始碼字面寫出的欄位）。", "");
for (const n of [...known].filter((n) => !ev[n]).sort()) md.push(`- \`${n}\`${scan.sites[n] ? `（${[...scan.sites[n]].map((f) => `\`${f}\``).join("、")}；字面欄位：${[...(fields[n]?.keys ?? [])].join(", ") || "無"}）` : "（名稱是算出來的）"}`);
const out = join(ROOT, "docs/arch/R3_EVENT_INVENTORY.md");
writeFileSync(out, md.join("\n") + "\n");
say(`整套測試發出過 ${seen.length} 個名稱；原始碼裡有、沒發出過 ${[...known].filter((n) => !ev[n]).length} 個；發出過、掃描找不到 ${seen.filter((n) => !known.has(n)).length} 個`);
say(`已寫入 ${relative(ROOT, out)}`);

if (args.includes("--write-samples")) {
  const samples = {};
  for (const name of seen) if (ev[name].sample && !ev[name].sample["#tooBig"]) samples[name] = ev[name].sample;
  const file = join(ROOT, "tests/event_snapshots/samples.json");
  const note = "每個事件名稱一筆整套測試裡觀察到的真的事件（tools/event_inventory.mjs --observe --write-samples 產生）。tests/event_snapshots.mjs 用它補「其他部分都沒出現過的名稱」。";
  // 「synthetic」是手寫的（整套測試發不出來的事件，照原始碼的欄位寫）：重寫時原樣保留
  const kept = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const block = (o) => Object.entries(o).map(([n, v]) => `  ${JSON.stringify(n)}: ${JSON.stringify(v)}`).join(",\n"); // 一行一筆，git diff 看得出哪一筆變了
  writeFileSync(file, `{\n"#說明": ${JSON.stringify(note)},\n"#synthetic": ${JSON.stringify(kept["#synthetic"] ?? "")},\n"samples": {\n${block(samples)}\n},\n"synthetic": {\n${block(kept.synthetic ?? {})}\n}\n}\n`);
  say(`已寫入 ${relative(ROOT, file)}（${Object.keys(samples).length} 筆）`);
}
