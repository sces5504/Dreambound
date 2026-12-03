// 本機靜態伺服器：npm start → http://localhost:5173
// 只提供專案資料夾內的檔案（瀏覽器的 ES module 不能從 file:// 載入，所以需要它）。
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const PREFERRED_PORT = Number(process.env.PORT) || 5173;
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png",
  ".svg": "image/svg+xml", ".woff2": "font/woff2", ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".ico": "image/x-icon",
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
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
server.on("listening", () => console.log(`\nDreambound 已啟動：用 Chrome 開 http://localhost:${port}\n（按 Ctrl+C 停止）`));
server.listen(port);
