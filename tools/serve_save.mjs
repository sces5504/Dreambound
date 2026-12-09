// 本機伺服器的開發用存檔（預設關；node tools/serve.mjs --save 或 SAVE_CAPTURES=1）：POST /__save/<檔名> 把內容寫進 docs/img/hd2d/zones_compare/（區域場景對照頁的截圖，demos/hd2d_zones/README.md）。
// 呼叫者：tools/serve.mjs。只寫進那個資料夾、檔名只能是英數字＋.jpg／.json／.md、最大 8 MB。

import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const SAVE_NAME = /^[a-z0-9][a-z0-9_.-]*\.(jpg|json|md)$/i, SAVE_MAX = 8 * 1024 * 1024;

/** root＝專案資料夾；enabled＝存檔有沒有開。回傳 save(req, res, 檔名)。 */
export function createSaver(root, enabled) {
  const dir = join(root, "docs/img/hd2d/zones_compare");
  return async function save(req, res, name) {
    if (!enabled || req.method !== "POST" || !SAVE_NAME.test(name)) { res.writeHead(enabled ? 400 : 403, { "Content-Type": "text/plain; charset=utf-8" }); return res.end(enabled ? "bad request" : "存檔沒開（node tools/serve.mjs --save）"); }
    const chunks = [];
    let size = 0;
    for await (const c of req) { size += c.length; if (size > SAVE_MAX) { res.writeHead(413); return res.end("too large"); } chunks.push(c); }
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, name), Buffer.concat(chunks));
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("ok");
  };
}
