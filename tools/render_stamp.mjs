// 畫面程式的指紋：把會影響畫面長相的資料夾（每個檔的相對路徑＋內容）雜湊成一串十六進位。只有這些檔改了指紋才變——截圖本身 commit 進去、改文件、改模擬以外的工具都不會。
// 呼叫者：tools/serve.mjs（GET /__build：區域場景對照頁拍截圖時記下、看截圖集時比對；demos/hd2d_zones/build_note.js）、tests/hd2d_zones_page.test.mjs。
// 用法：node tools/render_stamp.mjs → 印出指紋與檔數。

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
/** 會影響區域場景長相的資料夾（畫面、景物擺放資料、逐邊表面分類（#63）、原版房間佈局、three.js）。 */
export const STAMP_DIRS = ["src/render", "src/content/scene_placements", "src/content/scene_surfaces", "src/content/room_layouts", "src/vendor/three"];

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name), st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(m?js|json)$/.test(name)) out.push(p);
  }
  return out;
}

/** 回傳 { stamp（16 位十六進位）, files（幾個檔）, dirs }。 */
export function renderStamp(root = ROOT, dirs = STAMP_DIRS) {
  const files = dirs.flatMap((d) => walk(join(root, d), [])).map((p) => relative(root, p).split("\\").join("/")).sort();
  const h = createHash("sha1");
  for (const f of files) { h.update(f); h.update("\0"); h.update(readFileSync(join(root, f))); h.update("\0"); }
  return { stamp: h.digest("hex").slice(0, 16), files: files.length, dirs };
}

/** 伺服器的 /__build：{ commit（短的；不是 git 工作目錄＝null）, dirty（畫面相關的資料夾有沒提交的改動）, stamp }。 */
export function buildInfo(root = ROOT) {
  const git = (...args) => { try { return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; } };
  const commit = git("rev-parse", "--short", "HEAD");
  const dirty = commit ? !!git("status", "--porcelain", "--", ...STAMP_DIRS) : false;
  return { commit, dirty, stamp: renderStamp(root).stamp };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = renderStamp();
  console.log(`畫面程式的指紋 ${s.stamp}（${s.files} 個檔：${s.dirs.join("、")}）`);
}
