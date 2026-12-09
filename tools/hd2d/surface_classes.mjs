// HD-2D 地形補充包 V2 → 遊戲用的逐邊表面分類（issue #63）：每一區一個檔 src/content/scene_surfaces/<區>.js，鍵＝目前房間的 id（runtimeRoomId，例 "room.spec_0156"、首領前廳 "room.spec_0183a"）。
// 只帶畫面要的東西（分類、落差、牆面位置、低障礙多高、旗標），一段一段合併（格式 src/render/hd2d/surface_codec.js）；模擬不讀、可走格不改。
// 用法：
//   node tools/hd2d/surface_classes.mjs                         → 只印每區的統計（不寫檔）
//   node tools/hd2d/surface_classes.mjs --write duskhusk --write inkcourt   → 寫那幾區的檔
//   --pack <補充包資料夾>（預設 sodrecomp/deliverables/terrain_hd2d_supplement_2026-12-09_v2 2）
// 人工覆寫：tools/hd2d/surface_overrides.mjs（房號＋邊的 id → 分類），寫檔前套用。做法與規則：docs/hd2d/R2_SURFACE_CLASSES.md。
// 誰用：開發者手動執行（結果提交進專案；遊戲執行時不需要補充包）。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const PACK = opt("--pack", "/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/terrain_hd2d_supplement_2026-12-09_v2 2");
const WRITE = new Set(args.flatMap((a, i) => (args[i - 1] === "--write" ? [a] : [])));
const OUT = path.join(ROOT, "src/content/scene_surfaces");

const { LAYOUTS_BY_ZONE, EXTRA_LAYOUTS } = await import(pathToFileURL(path.join(ROOT, "src/content/room_layouts/index.js")).href);
const { CLS, encodeRuns, segmentCell, FLAG_BASE, FLAG_OVERRIDE } = await import(pathToFileURL(path.join(ROOT, "src/render/hd2d/surface_codec.js")).href);
const { default: OVERRIDES } = await import(pathToFileURL(path.join(ROOT, "tools/hd2d/surface_overrides.mjs")).href);

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const OUTS = ["0.5", "1.0", "2.0", "3.0"];

/**
 * 一段邊 → { cls, p, f }（p 照分類，量化過才合併得起來）：
 *   往下的崖：落差＝行走高度 − 外側落點高度的中位數（× 10，取到 0.5 單位）；內側（−0.25）也量到同一個面＝FLAG_BASE；
 *   往上的牆：實際牆面（sampledFaceAnchor）離格邊多遠（× 100，取到 0.25 單位）；
 *   低障礙：近地的面比行走面高多少（raisedGroundY 的最大值；× 10，取到 0.2）。
 */
function edgeOf(seg, override) {
  const cls = CLS[override?.surfaceClass ?? seg.surfaceClass];
  if (cls === undefined) throw new Error(`不認得的分類 ${override?.surfaceClass ?? seg.surfaceClass}（${seg.id}）`);
  const ev = seg.surfaceEvidence ?? {}, nav = ev.navigationHeight ?? 0;
  let p = 0, f = override ? FLAG_OVERRIDE : 0;
  if (cls === CLS.downward_cliff) {
    const outs = OUTS.map((k) => ev.groundY?.[k]).filter((v) => v != null);
    const g = median(outs);
    p = g == null ? 20 : Math.max(5, Math.round(((nav - g) * 10) / 5) * 5);
    const gin = ev.groundY?.["-0.25"];
    if (gin != null && outs.length && outs.every((v) => Math.abs(v - gin) < 0.3)) f |= FLAG_BASE;
  } else if (cls === CLS.upward_wall && seg.sampledFaceAnchor) {
    const mx = (seg.a[0] + seg.b[0]) / 2, my = (seg.a[1] + seg.b[1]) / 2;
    const off = (seg.sampledFaceAnchor[0] - mx) * seg.outward[0] + (seg.sampledFaceAnchor[1] - my) * seg.outward[1];
    p = Math.max(0, Math.round((off * 100) / 25) * 25);
  } else if (cls === CLS.low_obstacle) {
    const hs = (ev.raisedGroundY ?? []).filter((v) => v != null).map((v) => v - nav);
    p = hs.length ? Math.max(2, Math.round((Math.max(...hs) * 10) / 2) * 2) : 6;
  }
  return { cls, p, f };
}

const zoneName = (zoneId) => (zoneId === "zone.duskhusk" ? "duskhusk" : zoneId.slice(5));

for (const [zoneId, rooms] of Object.entries(LAYOUTS_BY_ZONE)) {
  const zone = zoneName(zoneId);
  const ids = [...Object.keys(rooms), ...Object.keys(EXTRA_LAYOUTS).filter((k) => EXTRA_LAYOUTS[k].zone === zoneId || (k.endsWith("a") && rooms[k.slice(0, -1)]))];
  const out = {}, totals = {}, missing = [];
  let overridden = 0;
  for (const specId of ids) {
    const file = path.join(PACK, "rooms", `${specId}.json`);
    if (!fs.existsSync(file)) { missing.push(specId); continue; }
    const d = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!d.runtimeRoomId) { missing.push(specId); continue; }
    const layout = rooms[specId] ?? EXTRA_LAYOUTS[specId];
    const ov = OVERRIDES[specId] ?? {};
    const edges = [], counts = {};
    for (const seg of d.boundarySegments) {
      const e = { ...segmentCell(seg, layout.cell), ...edgeOf(seg, ov[seg.id]) };
      if (ov[seg.id]) overridden++;
      edges.push(e);
      const name = ov[seg.id]?.surfaceClass ?? seg.surfaceClass;
      counts[name] = (counts[name] ?? 0) + 1;
      totals[name] = (totals[name] ?? 0) + 1;
    }
    out[d.runtimeRoomId] = { n: edges.length, counts, runs: encodeRuns(edges) };
  }
  const nEdges = Object.values(totals).reduce((a, b) => a + b, 0);
  console.error(zone, `房間 ${Object.keys(out).length}｜邊 ${nEdges}｜覆寫 ${overridden}｜缺 ${missing.join(",") || "無"}｜`, Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}×${v}`).join(" "));
  if (!WRITE.has(zone)) continue;
  fs.mkdirSync(OUT, { recursive: true });
  const body = Object.entries(out).sort().map(([id, e]) => `  ${JSON.stringify(id)}: { n: ${e.n}, counts: ${JSON.stringify(e.counts)}, runs: [${e.runs.join(",")}] },`).join("\n");
  const text = `// 自動產生（node tools/hd2d/surface_classes.mjs --write ${zone}），不要手改。地形補充包 V2（${path.basename(PACK)}）${zoneId} 每一間房的逐邊表面分類：\n` +
    `// 鍵＝目前房間的 id（runtimeRoomId）；n＝邊數、counts＝各分類幾段（照補充包，含人工覆寫 tools/hd2d/surface_overrides.mjs）、runs＝一段一段（格式 src/render/hd2d/surface_codec.js）。\n` +
    `// 只有畫面（HD-2D 的地形）用；模擬不讀、可走格不改。做法 docs/hd2d/R2_SURFACE_CLASSES.md。\n` +
    `export default {\n  totals: ${JSON.stringify(totals)},\n  rooms: {\n${body.replace(/^/gm, "  ")}\n  },\n};\n`;
  fs.writeFileSync(path.join(OUT, `${zone}.js`), text);
  console.error("  寫入", path.relative(ROOT, path.join(OUT, `${zone}.js`)), Math.round(text.length / 1024) + "KB");
}
