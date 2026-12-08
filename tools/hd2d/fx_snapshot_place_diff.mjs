// 證明「特效解析快照只多了擺法（place）這一欄」（HD-2D 票 #34，docs/hd2d/S6_FX_PLACEMENT.md）：
// 把新的基準 tests/fx_snapshot/resolved.json 每一筆紀錄的 place 拿掉（recipe／body 的紀錄直接刪欄位；cast／gem／enemy 摘要的 kinds 鍵去掉 place 再合併次數），
// 跟 git 裡某個版本（預設 HEAD）的舊基準比，要一模一樣；另外印出每一種擺法各幾筆。
// 用法：node tools/hd2d/fx_snapshot_place_diff.mjs [舊版本，預設 HEAD]
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const rev = process.argv[2] ?? "HEAD";
const before = JSON.parse(execFileSync("git", ["show", `${rev}:tests/fx_snapshot/resolved.json`], { cwd: ROOT, maxBuffer: 1 << 28 }).toString());
const after = JSON.parse(fs.readFileSync(new URL("tests/fx_snapshot/resolved.json", `file://${ROOT}`), "utf8"));

const places = {}, missing = [];
const count = (key, p, n = 1) => { if (p === undefined) missing.push(key); else places[p] = (places[p] ?? 0) + n; };
const dropRec = (key, r) => { const { place, ...rest } = r; count(key, place); return rest; };
function strip(key, v) {
  if (key === "#counts") return v;
  if (key.startsWith("body:")) return v.map((r) => dropRec(key, r));
  if (key.startsWith("recipe:")) return Object.fromEntries(Object.entries(v).map(([shape, recs]) => [shape, recs.map((r) => dropRec(key, r))]));
  const kinds = {}; // cast／gem／enemy：摘要
  for (const [k, n] of Object.entries(v.kinds)) { const { place, ...rest } = JSON.parse(k); count(key, place, n); const kk = JSON.stringify(rest); kinds[kk] = (kinds[kk] ?? 0) + n; }
  return { ...v, kinds: Object.fromEntries(Object.entries(kinds).sort(([a], [b]) => (a < b ? -1 : 1))) };
}

const diffs = [];
const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
for (const k of keys) {
  if (!(k in before) || !(k in after)) { diffs.push(`${k}：只有${k in before ? "舊的" : "新的"}有`); continue; }
  if (JSON.stringify(strip(k, after[k])) !== JSON.stringify(before[k])) diffs.push(`${k}：拿掉 place 之後還是不一樣`);
}
console.log(`鍵：舊 ${Object.keys(before).length}、新 ${Object.keys(after).length}`);
console.log(`紀錄的擺法：${JSON.stringify(places)}；沒有擺法的紀錄 ${missing.length} 筆${missing.length ? `（${[...new Set(missing)].slice(0, 5).join("、")}…）` : ""}`);
console.log(diffs.length ? `不一樣的 ${diffs.length} 個：\n  ${diffs.slice(0, 20).join("\n  ")}` : "拿掉 place 之後跟舊的基準完全一樣：差異只有多出擺法這一欄");
process.exit(diffs.length || missing.length ? 1 : 0);
