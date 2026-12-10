// 全房間視覺資料的載入（只給畫面）：src/content/scene_visual/<房間 id>.json.gz（tools/hd2d/import_visual_pack.mjs 產生）→ 解開成高度欄位、擺件、地標、邊界剖面。
// 呼叫者：scenery.js（進房建景物時拿；還沒載入就先發請求、回傳 null，view.js 載好後重建）；測試用 setVisualFetcher 換成同步讀檔。
// 規格：全房間視覺包 DATA_CONTRACT.md——高度是來源世界的 Y（不減最低點）、沒資料不是深坑、多個欄位都要留、雙線性內插跨洞＝未定。

/** 檔案在哪裡（相對這個模組）。 */
const BASE = new URL("../../content/scene_visual/", import.meta.url);

const cache = new Map(); // 房間 id → 解開的資料｜null（沒有這間）
const pending = new Map(); // 房間 id → Promise
let index = null, indexPromise = null;
let fetcher = defaultFetcher;
let version = 0; // 每載好一間 +1（view.js 照它決定要不要重建景物）

/** 換掉讀檔的方式（測試：同步回傳 Uint8Array 的函式；回傳 null＝沒有這個檔）。 */
export function setVisualFetcher(fn) { fetcher = fn; cache.clear(); pending.clear(); index = null; indexPromise = null; version++; }

/** 載好的次數（景物的鍵帶這個數，載好就重建）。 */
export const visualVersion = () => version;

/** 讀檔：node 裡同步讀（測試、工具建景物的結果跟瀏覽器一樣、不用等）；瀏覽器用 fetch。 */
function defaultFetcher(name) {
  const node = typeof process !== "undefined" && process.getBuiltinModule;
  if (node) {
    const fs = process.getBuiltinModule("node:fs"), zlib = process.getBuiltinModule("node:zlib"), file = new URL(name, BASE);
    if (!fs.existsSync(file)) return null;
    const b = fs.readFileSync(file);
    return name.endsWith(".gz") ? zlib.gunzipSync(b) : b;
  }
  return fetch(new URL(name, BASE)).then(async (res) => (res.ok ? new Uint8Array(await res.arrayBuffer()) : null)).catch(() => null);
}

/** gzip 的位元組 → 字串（瀏覽器用 DecompressionStream；伺服器已經解開的直接當文字）。 */
async function gunzipText(bytes) {
  if (!(bytes[0] === 0x1f && bytes[1] === 0x8b)) return new TextDecoder().decode(bytes);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
}

function settle(name, raw, decode) {
  if (raw && typeof raw.then === "function") return raw.then((b) => (b ? (b instanceof Uint8Array ? gunzipText(b) : b) : null)).then((t) => (t == null ? null : decode(JSON.parse(t))));
  if (raw == null) return null;
  return decode(JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw)));
}

/** 索引（哪些房間有資料、原型的大小）。同步的讀法（測試）直接回傳；瀏覽器第一次回傳 null 並開始載。 */
export function visualIndex() {
  if (index) return index;
  if (indexPromise) return null;
  const r = settle("_index.json", fetcher("_index.json"), (j) => j);
  if (r && typeof r.then === "function") { indexPromise = r.then((j) => { index = j ?? { rooms: [], prototypes: {} }; version++; return index; }); return null; }
  index = r ?? { rooms: [], prototypes: {} };
  return index;
}

/**
 * 這間房的視覺資料；還沒載入＝null（同時開始載，載好 visualVersion 加一）；沒有這間（既有／特殊房間、手做房間）＝false。
 * 回傳 { id, zone, role, fields, instances, landmarks, edges, anchors, heightAt(x, y), protoOf(id) }。
 */
export function visualOf(roomId) {
  if (!roomId) return false;
  if (cache.has(roomId)) return cache.get(roomId) ?? false;
  const idx = visualIndex();
  if (!idx) return null;
  const entry = idx.rooms.find((r) => r.id === roomId);
  if (!entry || entry.legacy) { cache.set(roomId, null); return false; }
  if (pending.has(roomId)) return null;
  const r = settle(`${roomId}.json.gz`, fetcher(`${roomId}.json.gz`), (j) => decodeRoom(j, idx));
  if (r && typeof r.then === "function") { pending.set(roomId, r.then((d) => { cache.set(roomId, d); pending.delete(roomId); version++; return d; })); return null; }
  cache.set(roomId, r);
  return r ?? false;
}

/** 等這間房載好（演示頁、量測頁先等再建）。 */
export async function loadVisual(roomId) {
  for (let i = 0; i < 3; i++) {
    const v = visualOf(roomId);
    if (v !== null) return v;
    await (indexPromise ?? pending.get(roomId));
  }
  return visualOf(roomId);
}

function decodeField(f, noData) {
  const bin = atobBytes(f.h), q = new Int16Array(bin.buffer, bin.byteOffset, f.cols * f.rows), h = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) h[i] = q[i] === noData ? NaN : q[i] / f.q;
  return { id: f.id, x0: f.x0, y0: f.y0, cell: f.cell, cols: f.cols, rows: f.rows, h, ground: f.ground ? atobBytes(f.ground) : null };
}

function atobBytes(b64) {
  if (typeof Buffer !== "undefined") { const b = Buffer.from(b64, "base64"); const out = new Uint8Array(b.length); out.set(b); return out; }
  const s = atob(b64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** 一個欄位在 (x, y) 的雙線性高度；四角有一個沒資料或超出＝NaN（不跨洞補面）。 */
export function fieldHeight(f, x, y) {
  const fx = (x - f.x0) / f.cell, fy = (y - f.y0) / f.cell;
  const c = Math.floor(fx), r = Math.floor(fy);
  if (c < 0 || r < 0 || c >= f.cols - 1 || r >= f.rows - 1) return NaN;
  const tx = fx - c, ty = fy - r, i = r * f.cols + c;
  const a = f.h[i], b = f.h[i + 1], d = f.h[i + f.cols], e = f.h[i + f.cols + 1];
  return (a * (1 - tx) + b * tx) * (1 - ty) + (d * (1 - tx) + e * tx) * ty; // 有 NaN 就是 NaN
}

function decodeRoom(j, idx) {
  const fields = (j.fields ?? []).map((f) => decodeField(f, idx.noData ?? -32768));
  const protos = idx.prototypes ?? {};
  return {
    id: j.id, source: j.source, zone: j.zone, role: j.role, frame: j.frame, fields,
    instances: (j.instances ?? []).map(([proto, x, y, base, ws, hs, rot]) => ({ proto, x, y, base, ws, hs, rot })),
    landmarks: (j.landmarks ?? []).map((l) => ({ k: l[0], b: l.slice(1, 7), m: l.slice(7, 19), f: l[19] ?? null })),
    edges: (j.edges ?? []).map(([x, y, ox, oy, nav, v]) => ({ x, y, ox, oy, nav, v })),
    anchors: j.anchors ?? [],
    /** 第一個在 (x, y) 有資料的欄位的高度（多欄位的房間各自保留，不平均）；都沒有＝NaN。 */
    heightAt(x, y) { for (const f of fields) { const v = fieldHeight(f, x, y); if (v === v) return v; } return NaN; },
    protoOf: (id) => protos[id] ?? null,
  };
}
