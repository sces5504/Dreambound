// 量每個特效的「原始大小」：特效庫（src/vendor/pixelfx/fx/）與自製模組（src/render/fx_custom/）全部用預設選項離線播一次，
// 記下它有哪些大小選項（預設值）與整段時間實際畫到的範圍（相對原點的像素），寫成 src/content/fx_measured.js。
// 特效庫的描述（meta）只有畫布大小，沒有「實際畫多大」，所以要量；特效事實（src/content/fx_facts.js）讀這份資料。
// 用法：node tools/fx_measure.mjs（重寫資料檔）；node tools/fx_measure.mjs --check（只比對，不一樣就失敗）。
// 什麼時候重跑：新增自製模組、更新特效庫之後。背景：docs/arch/R2_FX_FACTS.md。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { footprint } from "./fx_compare/render.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "src/content/fx_measured.js");
/** 看起來像「大小」的選項名稱（數字的才記）。 */
const SIZE_OPTIONS = ["radius", "reach", "length", "size", "width", "height", "range", "distance"];

/** 全部特效：名稱 → 模組檔案。 */
function listFx() {
  const out = [];
  const vendor = path.join(ROOT, "src/vendor/pixelfx/fx");
  for (const cat of fs.readdirSync(vendor).sort()) {
    const dir = path.join(vendor, cat);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const f of fs.readdirSync(dir).sort()) if (f.endsWith(".js")) out.push([`${cat}/${f.slice(0, -3)}`, path.join(dir, f)]);
  }
  const custom = path.join(ROOT, "src/render/fx_custom");
  for (const f of fs.readdirSync(custom).sort()) if (f.endsWith(".js")) out.push([`custom/${f.slice(0, -3)}`, path.join(custom, f)]);
  return out;
}

async function measureAll() {
  const rows = {};
  for (const [name, file] of listFx()) {
    const mod = await import(pathToFileURL(file).href);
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

const text = render(await measureAll());
if (process.argv.includes("--check")) {
  if (fs.readFileSync(OUT, "utf8") !== text) { console.error("src/content/fx_measured.js 跟現在量到的不一樣：重跑 node tools/fx_measure.mjs"); process.exit(1); }
  console.log("fx_measured.js 是最新的");
} else {
  fs.writeFileSync(OUT, text);
  console.log(`寫入 ${path.relative(ROOT, OUT)}（${text.split("\n").length - 6} 個特效）`);
}
