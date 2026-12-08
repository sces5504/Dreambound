// 掃原始碼找「發出事件的位置」（架構整理第 3 輪：事件目錄）：src/sim 與 src/run 裡每一個 emit(世界, 名稱, 資料)。
//   字面名稱：名稱 → ["檔案:行", …]；
//   算出來的名稱：名稱不是字串（三元運算、r.event…）的位置，附上運算式裡寫出的名稱；
//   資料裡寫的名稱：房間道具互動、編輯操作的結果 { event: "…" }（src/run/session.js 用 r.event 發出）。
//   每個發出位置字面寫出的欄位（scanEmitFields）：資料是物件字面時的頂層欄位名稱、展開（...x）與整包變數另外標出來。
//   消費者提到的事件名稱（scanConsumerRefs）：畫面、介面、連線、聲音引擎、圖鑑、星座。
// 呼叫者：tools/event_inventory.mjs（盤點）、tools/audio/event_sites.mjs（事件發出位置）、tests/event_catalog.test.mjs（原始碼的名稱都在事件目錄、目錄的名稱都找得到發出處、字面欄位都在目錄）、
//   tests/event_consumers.test.mjs、tests/event_fx.test.mjs（消費者）。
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
    for (const m of src.matchAll(/\bemit\(\s*([\w.]+(?:\([^()]*\))?)\s*,\s*([^,)]{1,80})/g)) {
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

// ── 每個發出位置的欄位：括號配對解析 emit(…)／emitFx(…) 的參數（字串、樣板字串、註解都跳過）──
function skipString(s, i) {
  const q = s[i];
  for (i++; i < s.length && s[i] !== q; i++) {
    if (s[i] === "\\") i++;
    else if (q === "`" && s[i] === "$" && s[i + 1] === "{") i = closing(s, i + 1);
  }
  return i;
}
/** s[i] 是左括號：回傳對應右括號的位置。 */
function closing(s, i) {
  for (let depth = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'" || c === "`") { i = skipString(s, i); continue; }
    if (c === "/" && s[i + 1] === "/") { i = s.indexOf("\n", i); if (i < 0) return -1; continue; }
    if (c === "/" && s[i + 1] === "*") { i = s.indexOf("*/", i) + 1; continue; }
    if (c === "(" || c === "{" || c === "[") depth++;
    else if ((c === ")" || c === "}" || c === "]") && --depth === 0) return i;
  }
  return -1;
}
/** 依頂層的逗號切開（去掉註解）。 */
function splitTop(s) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'" || c === "`") { i = skipString(s, i); continue; }
    if (c === "/" && s[i + 1] === "/") { const e = s.indexOf("\n", i); s = s.slice(0, i) + (e < 0 ? "" : s.slice(e)); i--; continue; }
    if (c === "(" || c === "{" || c === "[") depth++;
    else if (c === ")" || c === "}" || c === "]") depth--;
    else if (c === "," && depth === 0) { out.push(s.slice(start, i)); start = i + 1; }
  }
  out.push(s.slice(start));
  return out.map((x) => x.trim()).filter(Boolean);
}

/**
 * 每個發出位置的欄位：[{ at: "檔案:行", name: 字面名稱或 null（算出來的）, expr: 名稱的原始碼, keys: [字面欄位], spreads: [展開的運算式], whole: 整包資料的運算式或 null }]。
 * emitFx(世界, 技能, 階段, 資料) 算成 skill.fx（emitFx 自己帶 skillId、phase，見 src/sim/skills/skill_kit.js）。
 * 欄位名稱照原始碼寫的：資料裡的 kind 發出後在 subKind，這裡還是 kind。
 */
export function scanEmitFields() {
  const out = [];
  for (const f of [...walk(join(ROOT, "src/sim")), ...walk(join(ROOT, "src/run"))]) {
    const src = readFileSync(f, "utf8"), rel = relative(ROOT, f);
    for (const m of src.matchAll(/\b(emit|emitFx)\(/g)) {
      if (/function\s*$/.test(src.slice(Math.max(0, m.index - 10), m.index))) continue; // 定義本身
      const open = m.index + m[1].length, end = closing(src, open);
      let args = splitTop(src.slice(open + 1, end));
      if (m[1] === "emitFx") args = [args[0], '"skill.fx"', args[3]]; // 資料是第 4 個參數
      const name = args[1]?.match(/^"([\w.]+)"$/)?.[1] ?? null;
      const site = { at: `${rel}:${lineOf(src, m.index)}`, name, expr: args[1], keys: [], spreads: [], whole: null, via: m[1] };
      const data = args[2];
      if (data?.startsWith("{")) {
        for (const p of splitTop(data.slice(1, closing(data, 0)))) {
          const key = p.match(/^(?:"(\w+)"|([\w$]+))\s*(?::|$)/);
          if (p.startsWith("...")) site.spreads.push(p.slice(3).trim());
          else if (key) site.keys.push(key[1] ?? key[2]);
          else site.spreads.push(p); // 看不懂的寫法：當成展開（不檢查「一定有」）
        }
      } else if (data) site.whole = data;
      out.push(site);
    }
  }
  return out;
}

// ── 消費者：顯示端（畫面、介面、連線、聲音的引擎）與少數讀事件的模擬／一局流程，在哪裡提到哪個事件名稱 ──
/** 拿到事件的檔案（從 drainEvents／client.frame 追下去的；多的資料夾整個掃）。 */
export const CONSUMER_FILES = ["src/render", "src/ui", "src/net", "src/audio/sfx.js", "src/main.js", "src/run/codex_preview.js", "src/sim/batches/stars_more.js"];

/**
 * 消費者提到的事件名稱：[{ at: "檔案:行", name, how }]。how：
 *   compare＝ev.kind === "…"（變數叫 ev／e／event；e 也常是實體，實體的種類由測試的 NOT_EVENTS 排除）；
 *   prefix＝ev.kind.startsWith("…")（name 是前綴）；case＝switch (ev.kind) 的 case（巢狀的 switch 不算）；
 *   local＝連線預測在本機先做出來的事件（localEvents／expecting.push({ kind: "…" })）；set＝連線預演的事件名單（COSMETIC）。
 */
export function scanConsumerRefs() {
  const out = [];
  const files = CONSUMER_FILES.flatMap((p) => (p.endsWith(".js") ? [join(ROOT, p)] : walk(join(ROOT, p)))).filter((f) => !f.includes("/vendor/"));
  for (const f of files) {
    const src = readFileSync(f, "utf8"), rel = relative(ROOT, f);
    const add = (index, name, how) => out.push({ at: `${rel}:${lineOf(src, index)}`, name, how });
    for (const m of src.matchAll(/\b(?:ev|e|event)\.kind\s*[!=]==?\s*"([\w.]+)"/g)) add(m.index, m[1], "compare");
    for (const m of src.matchAll(/\b(?:ev|e|event)\.kind\.startsWith\(\s*"([\w.]+)"\s*\)/g)) add(m.index, m[1], "prefix");
    for (const m of src.matchAll(/\b(?:localEvents|expecting)\.push\(\{\s*kind:\s*"([\w.]+)"/g)) add(m.index, m[1], "local");
    for (const m of src.matchAll(/\bCOSMETIC\s*=\s*new Set\(\[([^\]]*)\]/g)) for (const q of m[1].matchAll(/"([\w.]+)"/g)) add(m.index, q[1], "set");
    for (const m of src.matchAll(/\bswitch\s*\(\s*(?:ev|e|event)\.kind\s*\)\s*\{/g)) {
      const open = m.index + m[0].length - 1, end = closing(src, open);
      let body = src.slice(open + 1, end);
      for (const n of [...body.matchAll(/\bswitch\s*\([^)]*\)\s*\{/g)].reverse()) {
        const s0 = n.index + n[0].length - 1, s1 = closing(body, s0);
        body = body.slice(0, n.index) + body.slice(n.index, s1 + 1).replace(/[^\n]/g, " ") + body.slice(s1 + 1);
      }
      for (const c of body.matchAll(/\bcase\s+"([\w.]+)"\s*:/g)) add(open + 1 + c.index, c[1], "case");
    }
  }
  return out;
}
