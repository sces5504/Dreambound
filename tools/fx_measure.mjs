// 量每個特效的「原始大小」：特效庫（src/vendor/pixelfx/fx/）、自製模組（src/render/fx_custom/）、擴充特效庫（src/vendor/pixelfx_ext/fx/，
// 只算原本的特效庫沒有的名稱，記成 "ext/<分類>/<名>"）全部用預設選項離線播一次，
// 記下它有哪些大小選項（預設值）與整段時間實際畫到的範圍（相對原點的像素），寫成 src/content/fx_measured.js。
// 特效庫的描述（meta）只有畫布大小，沒有「實際畫多大」，所以要量；特效事實（src/content/fx_facts.js）讀這份資料。
// 用法：node tools/fx_measure.mjs（重寫資料檔）；node tools/fx_measure.mjs --check（只比對，不一樣就失敗）。
// 什麼時候重跑：新增自製模組、更新特效庫之後。背景：docs/arch/R2_FX_FACTS.md。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { footprint } from "./fx_compare/render.mjs";
import { loadFxModule } from "../src/render/pixelfx_cores.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "src/content/fx_measured.js");
/** 看起來像「大小」的選項名稱（數字的才記）。 */
const SIZE_OPTIONS = ["radius", "reach", "length", "size", "width", "height", "range", "distance"];

/** 一個特效庫資料夾（fx/<分類>/<名>.js）裡的名稱（"<分類>/<名>"，照字母排）。 */
function libNames(dir) {
  const out = [];
  for (const cat of fs.readdirSync(dir).sort()) {
    if (!fs.statSync(path.join(dir, cat)).isDirectory()) continue;
    for (const f of fs.readdirSync(path.join(dir, cat)).sort()) if (f.endsWith(".js")) out.push(`${cat}/${f.slice(0, -3)}`);
  }
  return out;
}

/** 磁碟上全部特效的名稱（給這支工具與 tests/fx_facts.test.mjs 用）：特效庫、自製、擴充特效庫（同名的以原本的特效庫為準，不重複算）。順序固定，新來源加在最後。 */
export function listFx() {
  const lib = libNames(path.join(ROOT, "src/vendor/pixelfx/fx"));
  const custom = fs.readdirSync(path.join(ROOT, "src/render/fx_custom")).sort().filter((f) => f.endsWith(".js")).map((f) => `custom/${f.slice(0, -3)}`);
  const have = new Set(lib);
  const ext = libNames(path.join(ROOT, "src/vendor/pixelfx_ext/fx")).filter((n) => !have.has(n)).map((n) => `ext/${n}`);
  return [...lib, ...custom, ...ext];
}

async function measureAll() {
  const rows = {};
  const verbose = process.argv.includes("--verbose"); // 每個特效印一行（卡住時看得出是哪一個）
  for (const name of listFx()) {
    if (verbose) process.stderr.write(`${name}\n`);
    const mod = await loadFxModule(name);
    if (!mod.meta) continue; // 不是特效模組（共用函式檔）
    const opts = {};
    for (const k of SIZE_OPTIONS) if (typeof mod.meta.options?.[k] === "number") opts[k] = mod.meta.options[k];
    const box = footprint(new Map([[name, mod]]), [{ name, x: 0, y: 0, opts: {}, extra: {} }], { x: 0, y: 0 });
    rows[name] = { ...(Object.keys(opts).length ? { opts } : {}), box: box ? [box.left, box.right, box.up, box.down] : null, ...(mod.meta.loop ? { loop: true } : {}) };
  }
  return rows;
}

function render(rows) {
  const lines = Object.entries(rows).map(([name, r]) => `  ${JSON.stringify(name)}: ${JSON.stringify(r)},`);
  return `// 自動產生（node tools/fx_measure.mjs），不要手改。每個特效用預設選項播一次量到的東西：
//   opts＝它有的大小選項與預設值（像素）；box＝整段時間畫到的範圍 [左, 右, 上, 下]（相對原點的像素；循環特效量前 3 秒）；loop＝循環特效。
// 這份也是「有哪些特效」的清單（特效庫＋自製模組）。讀它的只有 src/content/fx_facts.js。
export const FX_MEASURED = {
${lines.join("\n")}
};
`;
}

if (process.argv[1] !== fileURLToPath(import.meta.url)) { /* 被別的檔案 import（只借 listFx）：不量測 */ } else {
const text = render(await measureAll());
if (process.argv.includes("--check")) {
  if (fs.readFileSync(OUT, "utf8") !== text) { console.error("src/content/fx_measured.js 跟現在量到的不一樣：重跑 node tools/fx_measure.mjs"); process.exit(1); }
  console.log("fx_measured.js 是最新的");
} else {
  fs.writeFileSync(OUT, text);
  console.log(`寫入 ${path.relative(ROOT, OUT)}（${text.split("\n").length - 6} 個特效）`);
}
}
