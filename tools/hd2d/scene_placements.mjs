// HD-2D 的擺放資料工具（issue #39）：把規格包每間原版房間的碰撞器（網格、方盒、膠囊、球）轉成「哪裡有什麼、多大、多高、朝哪邊」的擺放資料。
// 網格的多邊形不進遊戲（決定 15）：每個物件只留種類、名稱、佔地中心、長寬、朝向、頂端與底部離地板多高。畫成什麼樣子是每區場景主題的事（src/render/zone_packs/zone_<區>_scene.js）。
// 用法：
//   node tools/hd2d/scene_placements.mjs                 → 只寫每區的物件直方圖到 NOTES（預設 /Users/roy/Documents/ChatGPT/sod_hd2d_notes/zone_objects_<區>.md）
//   node tools/hd2d/scene_placements.mjs --write inkcourt [--write darkcave …]  → 另外寫 src/content/scene_placements/<區>.js（遊戲用的擺放資料；自動產生，不要手改）
//   --pack <規格包根目錄>、--notes <資料夾>
// 誰用：開發者手動執行（結果提交進專案；遊戲執行時不需要規格包）。座標換算、跳過的東西：tools/hd2d/scene_placements_core.mjs 與 docs/hd2d/D1_ZONE_RECIPE.md。

import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { localPoints, transformPoint, toGameFn, footprint, GENERIC_NAME, baseName, classify, dedupe } from "./scene_placements_core.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const PACK = opt("--pack", "/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/game_spec_pack");
const NOTES = opt("--notes", "/Users/roy/Documents/ChatGPT/sod_hd2d_notes");
const WRITE = new Set(args.flatMap((a, i) => (args[i - 1] === "--write" ? [a] : [])));
const P = path.join(PACK, "portable");
const OUT = path.join(ROOT, "src/content/scene_placements");

const { LAYOUTS_BY_ZONE, EXTRA_LAYOUTS } = await import(pathToFileURL(path.join(ROOT, "src/content/room_layouts/index.js")).href);
const { decodeMask } = await import(pathToFileURL(path.join(ROOT, "src/sim/room_grid.js")).href); // 佈局的可走格（同模擬的解碼）
const { decodeNavmesh } = await import(pathToFileURL(path.join(P, "navigation/decode_navmesh.mjs")).href);
const encounters = JSON.parse(fs.readFileSync(path.join(P, "room_encounter_index.json"), "utf8")).rooms;

/**
 * 跳過的名稱：地面、反射面、假太陽、看不見的擋牆、觸發區的殼、布（會動的旗子）、同一物件的低細節層級（LOD1 以上；LOD0 留著）。
 * docs/HD2D.md「規格包的碰撞網格夠不夠當場景」那一份清單，加上 #39 在靛痕庭看到的（fakeSun、ReflectionPlane、Cloth）。之後的區域在 SKIP_BY_ZONE 加自己的。
 */
const SKIP_NAME = /^(Plane|Ground Plane|Ground For Entities|Cube|temp|GameObject|Collider_Section|Quad|fakeSun|ReflectionPlane|Water|Ocean|Invisible|Blocker|KillZone|Trigger)\b|_LOD[1-9]\b|BlueRipple|LightProp|^Cloth\b/i;
const SKIP_BY_ZONE = {}; // 例：{ windmast: /^Cube/ }
const PAD = 20; // 房間外多留幾單位（同 src/render/hd2d/terrain.js 的 PAD：地形的範圍）
const MAX_AREA = 900, MAX_SPAN = 45; // 比這個大的是地形本身或整片牆殼，不是一個物件

const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

/** 一間房：佈局 layout（room_layouts）、規格房號 specId（"room.0183"／前廳 "room.0183a"）。回傳 { objects, stats }。 */
function convertRoom(specId, layout, zone) {
  const encId = specId.replace(/a$/, "");
  const enc = encounters[encId];
  const scene = readJson(path.join(PACK, enc.scene));
  const sceneDir = path.dirname(path.join(PACK, enc.scene));
  const nodeOf = new Map(scene.nodes.map((n) => [n.transformID, n]));
  const parentOf = (n) => { const p = n.parent; return p == null ? null : nodeOf.get(Array.isArray(p) ? p[1] : String(p)); };
  const toGame = toGameFn(layout.origin);
  const { cols, rows, cell } = layout;

  // ---- 地板高度：導航多邊形光柵化到佈局的可走格，每格取最接近整間房中位數的那一層；不可走的格取最近可走格的高度（多源 BFS）
  const walk = decodeMask(layout.mask, cols * rows);
  const nav = decodeNavmesh(new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(P, "navigation", enc.navigation)))));
  const cand = new Map();
  for (const t of nav.tiles) for (const p of t.polygons) {
    const pts = p.vertices.map((i) => toGame(t.vertices[i][0], t.vertices[i][2]));
    const y = p.vertices.reduce((a, i) => a + t.vertices[i][1], 0) / p.vertices.length;
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    const c0 = Math.max(0, Math.floor(Math.min(...xs) / cell)), c1 = Math.min(cols - 1, Math.floor(Math.max(...xs) / cell));
    const r0 = Math.max(0, Math.floor(Math.min(...ys) / cell)), r1 = Math.min(rows - 1, Math.floor(Math.max(...ys) / cell));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const i = r * cols + c;
      if (!walk[i] || !inPoly((c + 0.5) * cell, (r + 0.5) * cell, pts)) continue;
      if (!cand.has(i)) cand.set(i, []);
      cand.get(i).push(y);
    }
  }
  const all = [...cand.values()].flat().sort((a, b) => a - b);
  const median = all.length ? all[all.length >> 1] : 0;
  const floor = new Float32Array(cols * rows).fill(NaN), q = [];
  for (const [i, ys] of cand) { floor[i] = ys.reduce((best, y) => (Math.abs(y - median) < Math.abs(best - median) ? y : best)); q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], c = i % cols;
    for (const j of [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, i - cols, i + cols]) if (j >= 0 && j < floor.length && Number.isNaN(floor[j])) { floor[j] = floor[i]; q.push(j); }
  }
  const floorAt = (x, y) => {
    const c = Math.min(cols - 1, Math.max(0, Math.floor(x / cell))), r = Math.min(rows - 1, Math.max(0, Math.floor(y / cell)));
    const v = floor[r * cols + c];
    return Number.isNaN(v) ? median : v;
  };
  const walkAt = (x, y) => { const c = Math.floor(x / cell), r = Math.floor(y / cell); return c >= 0 && r >= 0 && c < cols && r < rows && walk[r * cols + c] === 1; };

  // 樞光庭首領房的終局區：平移過的那一塊（離門檻—光柱連線 14 單位內的物件用平移的換算）
  let island = null;
  if (layout.ending?.shift) {
    const [sx, sz] = layout.ending.shift, w = (g) => [g[0] - sx, sz - g[1]];
    island = { a: w(layout.ending.threshold), b: w(layout.ending.pillar), toGame: toGameFn(null, layout.ending.shift) };
  }
  const nearIsland = (X, Z) => {
    if (!island) return false;
    const [ax, az] = island.a, [bx, bz] = island.b, dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((X - ax) * dx + (Z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(X - ax - dx * t, Z - az - dz * t) <= 14;
  };

  const skipZone = SKIP_BY_ZONE[zone];
  const meshCache = new Map();
  const loadMesh = (rel) => {
    if (!meshCache.has(rel)) { const b = fs.readFileSync(path.join(sceneDir, rel)); meshCache.set(rel, new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); }
    return meshCache.get(rel);
  };
  const stats = { colliders: scene.colliders.length, inactive: 0, trigger: 0, name: 0, matrix: 0, outside: 0, huge: 0, below: 0, dupes: 0, kept: 0 };
  const objs = [];
  for (const c of scene.colliders) {
    const n = nodeOf.get(c.transformID);
    if (!n) continue;
    if (!n.activeInHierarchy || c.serialized?.m_Enabled === false) { stats.inactive++; continue; }
    if (c.serialized?.m_IsTrigger) { stats.trigger++; continue; }
    // 名稱：碰撞器節點自己的名字沒意義（Collider、col…）就往上找
    let named = n;
    while (named && GENERIC_NAME.test(named.gameObject.name) && parentOf(named)) named = parentOf(named);
    const raw = n.gameObject.name, name = named.gameObject.name;
    if (SKIP_NAME.test(raw) || SKIP_NAME.test(name) || skipZone?.test(name)) { stats.name++; continue; }
    if (c.type === "MeshCollider" && !c.resolvedMesh) { stats.name++; continue; }
    const m = n.matrixRowMajor;
    if (m.some((v) => !Number.isFinite(v)) || Math.abs(n.determinant) < 1e-9) { stats.matrix++; continue; }
    const pts = localPoints(c, c.type === "MeshCollider" ? loadMesh(c.resolvedMesh.positions) : null).map(([x, y, z]) => transformPoint(m, x, y, z));
    if (!pts.length) { stats.name++; continue; }
    const X = pts.reduce((s, p) => s + p[0], 0) / pts.length, Z = pts.reduce((s, p) => s + p[2], 0) / pts.length;
    const tg = nearIsland(X, Z) ? island.toGame : toGame;
    const [gx, gy] = tg(X, Z);
    const fp = footprint(pts, m, tg, floorAt(gx, gy));
    if (fp.x + fp.w / 2 < -PAD || fp.x - fp.w / 2 > layout.w + PAD || fp.y + fp.d / 2 < -PAD || fp.y - fp.d / 2 > layout.h + PAD) { stats.outside++; continue; }
    if (fp.w * fp.d > MAX_AREA || fp.h - fp.b > MAX_SPAN) { stats.huge++; continue; }
    if (fp.h < -2 || fp.b > 8) { stats.below++; continue; } // 整個在地板 2 單位以下（坑裡、地底）或飄在 8 單位以上（天空的裝飾）
    objs.push({ k: classify(name), n: baseName(name), ...fp, type: c.type });
  }
  // 去重：同種類（或沒分類的）、中心落在比它大的物件裡
  const byKind = new Map();
  for (const o of objs) { if (!byKind.has(o.k)) byKind.set(o.k, []); byKind.get(o.k).push({ ...o, name: o.n }); }
  const kept = [...byKind.values()].flatMap((list) => dedupe(list));
  stats.dupes = objs.length - kept.length;
  kept.sort((p, q) => p.y - q.y || p.x - q.x || (p.n < q.n ? -1 : 1));
  const objects = kept.map(({ k, n, x, y, w, d, a, h, b, type }) => ({ k, n, x, y, w, d, a, h, b, type }));
  stats.kept = objects.length;
  stats.onWalk = objects.filter((o) => walkAt(o.x, o.y)).length; // 對齊的檢查：佔地中心落在可走格上的應該很少（碰撞器會把導航網格挖掉）
  return { objects, stats, median };
}

function inPoly(px, py, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// ---------- 主流程 ----------
const zoneOf = (zoneId) => zoneId.slice(5);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
fs.mkdirSync(NOTES, { recursive: true });
for (const [zoneId, rooms] of Object.entries(LAYOUTS_BY_ZONE)) {
  const zone = zoneOf(zoneId);
  const entries = Object.entries(rooms);
  for (const [id, l] of Object.entries(EXTRA_LAYOUTS)) if (l.role === "antechamber" && rooms[id.replace(/a$/, "")]) entries.push([id, l]);
  const data = {}, totals = { colliders: 0, kept: 0, onWalk: 0 }, skips = {};
  const names = new Map();
  for (const [specId, layout] of entries) {
    let res;
    try { res = convertRoom(specId, layout, zone); } catch (err) { console.error(zone, specId, "失敗：", err.message); continue; }
    data[specId.slice(5)] = res.objects;
    totals.colliders += res.stats.colliders; totals.kept += res.stats.kept; totals.onWalk += res.stats.onWalk;
    for (const [k, v] of Object.entries(res.stats)) if (!["colliders", "kept", "onWalk"].includes(k)) skips[k] = (skips[k] ?? 0) + v;
    for (const o of res.objects) {
      if (!names.has(o.n)) names.set(o.n, { k: o.k, n: 0, rooms: new Set(), types: new Set(), w: [], d: [], h: [], b: [] });
      const e = names.get(o.n);
      e.n++; e.rooms.add(specId.slice(5)); e.types.add(o.type[0]); e.w.push(o.w); e.d.push(o.d); e.h.push(o.h); e.b.push(o.b);
    }
  }
  // 直方圖（給之後各區的實作者從這裡開始，不用重新摸索）
  const kinds = {};
  for (const e of names.values()) kinds[e.k] = (kinds[e.k] ?? 0) + e.n;
  const lines = [
    `# ${zone}（${zoneId}）的碰撞物件直方圖`, "",
    `自動產生：\`node tools/hd2d/scene_placements.mjs\`（${new Date().toISOString().slice(0, 10)}）。HD-2D 的區域場景（issue #39 起）每區從這份開始：哪些名字、多少個、多大多高、分成什麼種類（種類表在 \`tools/hd2d/scene_placements_core.mjs\` 的 KIND_RULES，對不上的是 other）。`,
    "做法與步驟：repo 的 `docs/hd2d/D1_ZONE_RECIPE.md`。遊戲用的擺放資料要另外 `--write " + zone + "`（寫進 `src/content/scene_placements/" + zone + ".js`）。", "",
    `- 房間 ${entries.length} 間（含首領前廳）；碰撞器 ${totals.colliders} 個 → 留下 ${totals.kept} 個物件（每間平均 ${(totals.kept / Math.max(1, entries.length)).toFixed(1)}）`,
    `- 跳過：${Object.entries(skips).map(([k, v]) => `${k} ${v}`).join("、")}（inactive＝沒啟用、trigger＝觸發區、name＝名稱在跳過清單、outside＝離房間超過 ${PAD} 單位、huge＝比 ${MAX_AREA} 平方單位大或高差超過 ${MAX_SPAN}、below＝整個在地板 2 單位以下或飄在 8 單位以上、dupes＝重複（細節層級、樹幹膠囊…））`,
    `- 對齊檢查：佔地中心落在可走格上的 ${totals.onWalk} 個（${((totals.onWalk / Math.max(1, totals.kept)) * 100).toFixed(1)}%；碰撞器會把導航網格挖掉，所以應該很少——多的話是座標換算或那一類東西本來就能走過去，例如橋、階梯、低矮的地磚）`,
    `- 種類：${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join("、")}`, "",
    "長寬高是中位數（單位；1 單位＝一格的兩倍，英雄身高約 1.4）。h＝頂端離附近地板多高、b＝底部（負的＝埋在地板下）。碰撞器：M 網格、B 方盒、C 膠囊、S 球。", "",
    "| 名稱 | 種類 | 個數 | 房間數 | 碰撞器 | 寬 w | 深 d | 高 h | 底 b |", "|---|---|---|---|---|---|---|---|---|",
    ...[...names.entries()].sort((a, b) => b[1].n - a[1].n).map(([n, e]) => `| ${n} | ${e.k} | ${e.n} | ${e.rooms.size} | ${[...e.types].join("")} | ${median(e.w)} | ${median(e.d)} | ${median(e.h)} | ${median(e.b)} |`),
    "",
  ];
  fs.writeFileSync(path.join(NOTES, `zone_objects_${zone}.md`), lines.join("\n"));
  console.error(zone, `房間 ${entries.length}｜物件 ${totals.kept}｜落在可走格 ${totals.onWalk}｜`, Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}×${v}`).join(" "));
  if (WRITE.has(zone)) {
    fs.mkdirSync(OUT, { recursive: true });
    const body = Object.entries(data).sort().map(([id, list]) => `  ${JSON.stringify(id)}: [\n${list.map(({ type, ...o }) => `    ${JSON.stringify(o)},`).join("\n")}\n  ],`).join("\n");
    const text = `// 自動產生（node tools/hd2d/scene_placements.mjs --write ${zone}），不要手改。規格包 ${zoneId} 每間原版房間（含首領前廳 "<房號>a"）的碰撞物件擺放資料：\n` +
      `// 鍵＝佈局的房號（src/content/room_layouts/）；每個物件 { k 種類, n 名稱, x, y 佔地中心（遊戲座標）, w, d 沿朝向 a（弧度）與垂直方向的全長, h 頂端／b 底部離附近地板多高 }。\n` +
      `// 只有畫面（HD-2D 的區域場景主題）用；模擬不讀。做法 docs/hd2d/D1_ZONE_RECIPE.md。\nexport default {\n${body}\n};\n`;
    fs.writeFileSync(path.join(OUT, `${zone}.js`), text);
    console.error("  寫入", path.relative(ROOT, path.join(OUT, `${zone}.js`)), Math.round(text.length / 1024) + "KB");
  }
}
