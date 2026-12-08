// 離線轉檔（HD-2D 試作用）：把規格包一間房的碰撞網格（岩石、懸崖、牆…）烘成一份「遊戲座標」的三角形資料。
// 用法：node tools/hd2d/export_room_scene.mjs room.0156 room.0027 [--pack 規格包根目錄]
//   → demos/hd2d/scenes/<房號>.json（說明：物件清單、各自的三角形範圍）＋ .pos.f32（x、高度、y 連續排）＋ .idx.u32
// 誰用：開發者手動執行；demos/hd2d/ 的試作頁載入結果。座標換算跟 tools/import_spec_rooms.mjs 一樣（遊戲 x＝世界 X−ox、遊戲 y＝oz−世界 Z）。
// 跳過的東西與原因見 docs/HD2D.md「規格包的碰撞網格夠不夠當場景」。

import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const packAt = args.indexOf("--pack");
const PACK = packAt >= 0 ? args[packAt + 1] : "/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/game_spec_pack";
const rooms = args.filter((a) => a.startsWith("room."));
const P = path.join(PACK, "portable");
const OUT = path.join(ROOT, "demos/hd2d/scenes");
const { ROOM_LAYOUTS } = await import(pathToFileURL(path.join(ROOT, "src/content/room_layouts/index.js")).href);
const { decodeNavmesh } = await import(pathToFileURL(path.join(P, "navigation/decode_navmesh.mjs")).href);
const encounters = JSON.parse(fs.readFileSync(path.join(P, "room_encounter_index.json"), "utf8")).rooms;

const SKIP_NAME = /^(Plane|Ground Plane|Cube|temp|GameObject|Collider_Section|Quad)\b|_LOD[1-9]|BlueRipple|LightProp/; // 地面、看不見的擋牆、同一物件的低細節版本
const MARGIN = 14; // 房間外多留幾單位的景物（再遠的不要）
const MAX_HEIGHT_SPAN = 60;
const gridAt = args.indexOf("--grid"), sufAt = args.indexOf("--suffix");
const SUFFIX = sufAt >= 0 ? args[sufAt + 1] : ""; // 檔名後面加的字（例：--grid 0.9 --suffix c → 0027c.*＝粗塊面版）
const GRID = gridAt >= 0 ? Number(args[gridAt + 1]) : 0.3; // 簡化：把頂點吸到 0.3 單位的格點上、合併同一格的頂點、丟掉扁掉的三角形（碰撞網格比畫面需要的細很多）

for (const roomId of rooms) {
  const layout = ROOM_LAYOUTS[roomId];
  if (!layout) { console.error("沒有這間房的佈局：", roomId); continue; }
  const [ox, oz] = layout.origin;
  const enc = encounters[roomId];
  const scene = JSON.parse(fs.readFileSync(path.join(PACK, enc.scene), "utf8"));
  const sceneDir = path.dirname(path.join(PACK, enc.scene));
  // 地面高度：導航網格頂點高度的中位數（可走的那一層）
  const nav = decodeNavmesh(new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(P, "navigation", enc.navigation)))));
  const ys = nav.tiles.flatMap((t) => t.vertices.map((v) => v[1])).sort((a, b) => a - b);
  const groundY = ys[ys.length >> 1];

  const nodeOf = new Map(scene.nodes.map((n) => [n.transformID, n]));
  const pos = [], idx = [], objects = [];
  const skipped = { name: 0, inactive: 0, trigger: 0, matrix: 0, outside: 0, notMesh: 0 };
  const cache = new Map();
  const load = (rel, Type) => { if (!cache.has(rel)) { const b = fs.readFileSync(path.join(sceneDir, rel)); cache.set(rel, new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); } return cache.get(rel); };
  for (const c of scene.colliders) {
    const n = nodeOf.get(c.transformID);
    if (!n) continue;
    if (c.type !== "MeshCollider" || !c.resolvedMesh) { skipped.notMesh++; continue; }
    if (!n.activeInHierarchy || !c.serialized.m_Enabled) { skipped.inactive++; continue; }
    if (c.serialized.m_IsTrigger) { skipped.trigger++; continue; }
    if (SKIP_NAME.test(n.gameObject.name)) { skipped.name++; continue; }
    const m = n.matrixRowMajor;
    if (m.some((v) => !Number.isFinite(v)) || Math.abs(n.determinant) < 1e-9) { skipped.matrix++; continue; }
    const p = load(c.resolvedMesh.positions, Float32Array), ix = load(c.resolvedMesh.indices, Uint32Array);
    const base = pos.length / 3, start = idx.length;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minH = 1e9, maxH = -1e9;
    const local = [];
    for (let i = 0; i < p.length; i += 3) {
      const X = m[0] * p[i] + m[1] * p[i + 1] + m[2] * p[i + 2] + m[3];
      const Y = m[4] * p[i] + m[5] * p[i + 1] + m[6] * p[i + 2] + m[7];
      const Z = m[8] * p[i] + m[9] * p[i + 1] + m[10] * p[i + 2] + m[11];
      const gx = X - ox, gy = oz - Z, h = Y - groundY;
      local.push(gx, h, gy);
      minX = Math.min(minX, gx); maxX = Math.max(maxX, gx); minY = Math.min(minY, gy); maxY = Math.max(maxY, gy); minH = Math.min(minH, h); maxH = Math.max(maxH, h);
    }
    if (maxX < -MARGIN || minX > layout.w + MARGIN || maxY < -MARGIN || minY > layout.h + MARGIN || maxH < -1 || maxH - minH > MAX_HEIGHT_SPAN) { skipped.outside++; continue; }
    // 頂點吸到格點並合併
    const remap = new Uint32Array(local.length / 3), seen = new Map();
    let made = 0;
    for (let v = 0; v < remap.length; v++) {
      const qx = Math.round(local[v * 3] / GRID), qh = Math.round(local[v * 3 + 1] / GRID), qy = Math.round(local[v * 3 + 2] / GRID);
      const key = `${qx},${qh},${qy}`;
      let at = seen.get(key);
      if (at === undefined) { at = made++; seen.set(key, at); pos.push(qx * GRID, qh * GRID, qy * GRID); }
      remap[v] = at;
    }
    const flip = n.determinant > 0; // Z 軸翻了一次：原本正的行列式變成鏡像，繞向要反過來
    const tris = new Set();
    for (let i = 0; i + 2 < ix.length; i += 3) {
      const a = remap[ix[i]], b = remap[ix[flip ? i + 2 : i + 1]], c = remap[ix[flip ? i + 1 : i + 2]];
      if (a === b || b === c || a === c) continue;
      const lo = Math.min(a, b, c), key = lo === a ? `${a},${b},${c}` : lo === b ? `${b},${c},${a}` : `${c},${a},${b}`;
      if (tris.has(key)) continue;
      tris.add(key);
      idx.push(base + a, base + b, base + c);
    }
    objects.push({ name: n.gameObject.name, start, count: idx.length - start, box: [minX, minY, maxX, maxY].map((v) => Math.round(v * 10) / 10), h: [Math.round(minH * 10) / 10, Math.round(maxH * 10) / 10] });
  }
  const id = roomId.replace("room.", "") + SUFFIX;
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${id}.pos.f32`), Buffer.from(new Float32Array(pos).buffer));
  fs.writeFileSync(path.join(OUT, `${id}.idx.u32`), Buffer.from(new Uint32Array(idx).buffer));
  fs.writeFileSync(path.join(OUT, `${id}.json`), JSON.stringify({ room: roomId, scene: enc.source, groundY: Math.round(groundY * 100) / 100, vertices: pos.length / 3, triangles: idx.length / 3, objects }));
  console.log(roomId, enc.source, `地面高度 ${groundY.toFixed(2)}｜物件 ${objects.length}｜頂點 ${pos.length / 3}｜三角形 ${idx.length / 3}｜跳過`, JSON.stringify(skipped));
  const names = {};
  for (const o of objects) { const k = o.name.replace(/[ _(]*\d*\)?$/, ""); names[k] = (names[k] ?? 0) + 1; }
  console.log("  ", Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 12).map((x) => x.join("×")).join("  "));
}
