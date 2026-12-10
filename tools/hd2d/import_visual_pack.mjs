// 全房間視覺包（2026-12-10，原生地形高度、地形繪製實例、靜態地標）→ 每間房一個 gzip 的 JSON（src/content/scene_visual/<房間 id>.json.gz），新畫面進房時讀。
// 用法：node tools/hd2d/import_visual_pack.mjs [--pack <路徑>] [--write] [--only room.spec_0156,...]；不加 --write＝只印統計。
// 只給畫面：不碰模擬、可走格、碰撞（規格包 DATA_CONTRACT.md「座標」「高度欄位」「繪製原型與實例」）。格式見 src/render/hd2d/visual_data.js 的檔頭。

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const PACK = opt("--pack", "/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/hd2d_visual_all_rooms_2026-12-10 2");
const WRITE = args.includes("--write");
const ONLY = opt("--only", "")?.split(",").filter(Boolean);
const OUT = path.resolve("src/content/scene_visual");

/** 高度存成 int16：值 × Q；沒有資料＝NO_DATA。範圍 ±512 單位（規格包最深 −50、最高 31）。 */
const Q = 64, NO_DATA = -32768;
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;

const readGz = (rel, base) => zlib.gunzipSync(fs.readFileSync(path.resolve(base, rel)));

function packField(h, base) {
  const g = h.grid, raw = readGz(h.heightFile, base), n = g.cols * g.rows;
  if (raw.length !== n * 4) throw new Error(`${h.fieldId}：長度 ${raw.length}，應該是 ${n * 4}`);
  const f = new Float32Array(raw.buffer, raw.byteOffset, n), q = new Int16Array(n);
  let finite = 0;
  for (let i = 0; i < n; i++) { const v = f[i]; if (!(v > -1e30) || !Number.isFinite(v)) q[i] = NO_DATA; else { q[i] = Math.max(-32767, Math.min(32767, Math.round(v * Q))); finite++; } }
  let ground = null;
  if (h.materialMapFile) { const m = readGz(h.materialMapFile, base); if (m.length === n) ground = Buffer.from(m).toString("base64"); }
  return { id: h.fieldId, x0: g.x0, y0: g.y0, cell: g.cell, cols: g.cols, rows: g.rows, q: Q, finite, h: Buffer.from(q.buffer).toString("base64"), ...(ground ? { ground } : {}) };
}

const VERDICT = { raised_terrain: 1, same_level: 0, lowered_terrain: -1, needs_mesh_or_runtime_confirmation: 9 };

function packRoom(entry) {
  const file = path.join(PACK, entry.data), d = JSON.parse(fs.readFileSync(file, "utf8")), base = path.dirname(file);
  const out = { id: d.runtimeRoomId ?? entry.runtimeRoomId, source: d.roomId ?? entry.id, zone: entry.zone, role: entry.role, legacy: entry.evidenceKind === "current_game_legacy_definition" };
  if (out.legacy) return out; // 59 間既有／特殊房間：沒有原生高度，畫面照現在的做法
  out.frame = { w: d.frame.w, h: d.frame.h, margin: d.frame.renderMargin };
  out.fields = (d.heightFields ?? []).filter((h) => h.grid && h.heightFile).map((h) => packField(h, base));
  out.instances = (d.paintedInstances ?? []).map((p) => [p.globalPrototypeId, r2(p.position[0]), r2(p.position[1]), r2(p.sourceHeight), r3(p.widthScale), r3(p.heightScale), r3(p.rotationRadians)]);
  // 地標：[種類, 外框 minX, minY, maxX, maxY, 低, 高, 世界矩陣前三列 12 個數]（f＝不是主框的座標框，例 0054 的終局島）
  out.landmarks = (d.visibleLandmarks ?? []).map((l) => { const b = l.gameBounds; const row = [l.kind, r2(b.min[0]), r2(b.min[1]), r2(b.max[0]), r2(b.max[1]), r2(b.heightMin), r2(b.heightMax), ...l.worldMatrixRowMajor.slice(0, 12).map(r3)]; if (l.coordinateFrame !== "layout_origin") row.push(l.coordinateFrame); return row; });
  // 邊界：中點、往外的方向、導航高度、原生剖面的判讀（1 升高、0 同高、−1 降低、9 要看網格）
  const edges = JSON.parse(fs.readFileSync(path.resolve(base, d.nativeBoundaryProfiles), "utf8")).edges ?? [];
  out.edges = edges.map((e) => [r2(e.midpoint[0]), r2(e.midpoint[1]), e.outward[0], e.outward[1], r3(e.navigationHeight), VERDICT[e.newRecommendation] ?? 9]);
  out.anchors = d.anchors ?? [];
  return out;
}

const index = JSON.parse(fs.readFileSync(path.join(PACK, "room_index.json"), "utf8"));
const rooms = index.rooms.filter((r) => !ONLY?.length || ONLY.includes(r.runtimeRoomId));
const stats = { rooms: 0, legacy: 0, fields: 0, instances: 0, landmarks: 0, bytes: 0 };
if (WRITE) fs.mkdirSync(OUT, { recursive: true });
const list = [];
for (const r of rooms) {
  const o = packRoom(r), text = JSON.stringify(o);
  stats.rooms++; if (o.legacy) stats.legacy++;
  stats.fields += o.fields?.length ?? 0; stats.instances += o.instances?.length ?? 0; stats.landmarks += o.landmarks?.length ?? 0; stats.bytes += text.length; const gz = zlib.gzipSync(text, { level: 9 }); stats.gz = (stats.gz ?? 0) + gz.length;
  list.push({ id: o.id, zone: o.zone, role: o.role, legacy: o.legacy });
  if (WRITE && !o.legacy) fs.writeFileSync(path.join(OUT, `${o.id}.json.gz`), gz);
}
if (WRITE && !ONLY?.length) {
  const protos = JSON.parse(fs.readFileSync(path.join(PACK, "catalog/painted_prototypes.json"), "utf8")).prototypes;
  const P = Object.fromEntries(protos.map((p) => [p.global_neutral_id, { family: p.family, w: r3(p.bounds_world_units.width_x), h: r3(p.bounds_world_units.height_y), d: r3(p.bounds_world_units.depth_z) }]));
  fs.writeFileSync(path.join(OUT, "_index.json"), JSON.stringify({ source: path.basename(PACK), q: Q, noData: NO_DATA, rooms: list, prototypes: P }));
}
console.log(stats, WRITE ? `→ ${OUT}` : "（沒加 --write，只印統計）");
