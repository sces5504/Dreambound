// 本機靜態伺服器：npm start → http://localhost:5173
// 只提供專案資料夾內的檔案（瀏覽器的 ES module 不能從 file:// 載入，所以需要它）。
// 開發用的存檔（預設關）：node tools/serve.mjs --save（或 SAVE_CAPTURES=1）→ POST /__save/<檔名> 把內容寫進 docs/img/hd2d/zones_compare/（區域場景對照頁的截圖，demos/hd2d_zones/README.md）。
// GET /__build：{ commit, dirty, stamp }＝現在的版本與畫面程式的指紋（tools/render_stamp.mjs；截圖記下它、截圖集用它判斷要不要重拍）。
import { createServer } from "node:http";
import { readFile, stat, writeFile, mkdir } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildInfo } from "./render_stamp.mjs";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const PREFERRED_PORT = Number(process.env.PORT) || 5173;
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png",
  ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".md": "text/markdown; charset=utf-8", ".woff2": "font/woff2", ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".ico": "image/x-icon",
};

const SAVE = process.argv.includes("--save") || process.env.SAVE_CAPTURES === "1";
const SAVE_DIR = join(ROOT, "docs/img/hd2d/zones_compare");
const SAVE_NAME = /^[a-z0-9][a-z0-9_.-]*\.(jpg|json|md)$/i, SAVE_MAX = 8 * 1024 * 1024;

/** POST /__save/<檔名>：只在 --save 時開、只寫進 SAVE_DIR、檔名只能是英數字＋.jpg／.json／.md、最大 8 MB。 */
async function save(req, res, name) {
  if (!SAVE || req.method !== "POST" || !SAVE_NAME.test(name)) { res.writeHead(SAVE ? 400 : 403, { "Content-Type": "text/plain; charset=utf-8" }); return res.end(SAVE ? "bad request" : "存檔沒開（node tools/serve.mjs --save）"); }
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > SAVE_MAX) { res.writeHead(413); return res.end("too large"); } chunks.push(c); }
  await mkdir(SAVE_DIR, { recursive: true });
  await writeFile(join(SAVE_DIR, name), Buffer.concat(chunks));
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("ok");
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.startsWith("/__save/")) return await save(req, res, decodeURIComponent(url.pathname.slice(8)));
    if (url.pathname === "/__build") { res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); return res.end(JSON.stringify(buildInfo(ROOT))); }
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, "");
    if (path === "" || path.endsWith("/")) path += "index.html";
    const file = join(ROOT, path);
    if (!file.startsWith(ROOT)) throw Object.assign(new Error("forbidden"), { code: 403 });
    const info = await stat(file);
    if (!info.isFile()) throw Object.assign(new Error("not found"), { code: 404 });
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    res.end(await readFile(file));
  } catch (err) {
    res.writeHead(err.code === 403 ? 403 : 404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(err.code === 403 ? "403" : "404 找不到檔案");
  }
});

// 預設埠被占用時，自動往後找空的埠（最多試 20 個）
let port = PREFERRED_PORT;
server.on("error", (err) => {
  if (err.code === "EADDRINUSE" && port < PREFERRED_PORT + 20) {
    console.log(`埠 ${port} 已被使用，改試 ${port + 1}…`);
    server.listen(++port);
  } else {
    console.error("伺服器啟動失敗：", err.message);
    process.exit(1);
  }
});
server.on("listening", () => console.log(`\nDreambound 已啟動：用 Chrome 開 http://localhost:${port}\n（按 Ctrl+C 停止）${SAVE ? "\n存檔開著：POST /__save/<檔名> → docs/img/hd2d/zones_compare/" : ""}`));
server.listen(port);
