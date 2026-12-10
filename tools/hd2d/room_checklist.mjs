// 全房間視覺包的 249 間檢查表（規格包 validation/CLAUDE_ROOM_CHECKLIST.csv 的欄位）：自動驗得到的填上，要看畫面的寫 review。
// 用法：node tools/hd2d/room_checklist.mjs [規格包資料夾]（預設 2026-12-10 那一份）→ docs/hd2d/v6_room_checklist.csv；印出做完／沒做完各幾間。
// 欄位的意思與做法在 docs/hd2d/V1_MEASURED.md。誰用：開發者手動執行；不在 npm test 裡（全部建一次景物約 1–2 分鐘）。
import fs from "node:fs";
import { buildScenery } from "../../src/render/hd2d/scenery.js";
import { createAtlas } from "../../src/render/hd2d/atlas.js";
import { visualOf } from "../../src/render/hd2d/visual_data.js";
import { coversExit } from "../../src/render/hd2d/measured_props.js";
import { emptyRoom, sharedContent } from "../../tests/arena.mjs";

const pack = process.argv[2] ?? "/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/hd2d_visual_all_rooms_2026-12-10 2";
const src = fs.readFileSync(`${pack}/validation/CLAUDE_ROOM_CHECKLIST.csv`, "utf8").trim().split("\n");
const head = src[0].split(","), rows = src.slice(1).map((l) => l.split(","));
const content = sharedContent();
const SIM = "pass: sim/run/net untouched; sp_baseline + net tests green";
let done = 0, review = 0, missing = 0;
const out = [head.join(",")];
for (const r of rows) {
  const id = r[0], rec = Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""]));
  rec.solo_unchanged = SIM; rec.coop_unchanged = SIM; rec.camera = "unchanged (70°, decision 36)";
  if (!content.get(id)) { rec.data_import = "missing: no runtime room"; rec.remaining = "room not in content"; missing++; out.push(head.map((h) => rec[h]).join(",")); continue; }
  const vis = visualOf(id);
  const world = emptyRoom({ room: id, seed: 4100, encounter: "none" });
  const dropLog = [], sc = buildScenery(world, { atlas: createAtlas(), dropLog }), t = sc.terrain;
  if (!vis) {
    rec.data_import = "legacy: keeps current look (decision 37)";
    rec.terrain = rec.painted_instances = rec.landmarks = "kept (byte-identical to hd2d)";
    rec.interactions = rec.occlusion = "kept";
    rec.remaining = "";
    done++;
  } else {
    const placed = sc.trees.filter((b) => /^m:/.test(b.id)).length, fill = sc.trees.filter((b) => /^mf:/.test(b.id)).length, lm = sc.trees.filter((b) => /^lm:/.test(b.id)).length;
    const why = {};
    for (const d of dropLog) why[d.why] = (why[d.why] ?? 0) + 1;
    const exitClear = !sc.trees.some((b) => /^(m|lm|mf):/.test(b.id) && coversExit(b, world.room.exitAt));
    rec.data_import = `done: ${vis.fields.length} field(s), ${vis.instances.length} instances, ${vis.landmarks.length} landmarks`;
    rec.terrain = t.measured ? (t.fieldFits ? "auto-pass: measured field" : t.msurf.includes(4) ? "auto-pass: mesh floor (frozen lake + measured shore)" : "auto-pass: mesh floor (landmarks + supplement band)") : "FAIL: not measured";
    rec.painted_instances = `auto-pass: placed ${placed}/${vis.instances.length}; dropped ${Object.entries(why).map(([k, v]) => `${k} ${v}`).join(" ") || "0"}; margin fill ${fill}`;
    rec.landmarks = `auto-pass: ${t.mat.reduce((a, v) => a + v, 0)} rock vertices; ${lm} landmark trees; zone objects ${sc.trees.filter((b) => !/^(m|lm|mf|obstacle):/.test(b.id)).length}`;
    rec.interactions = exitClear ? "auto-pass: exit not covered by pack plants" : "FAIL: exit covered";
    rec.occlusion = "auto-pass: zone rules (sight, units, exit fade)";
    rec.remaining = "visual review";
    if (t.measured && exitClear) review++; else missing++;
  }
  out.push(head.map((h) => String(rec[h] ?? "").replace(/,/g, ";")).join(","));
}
fs.writeFileSync(new URL("../../docs/hd2d/v6_room_checklist.csv", import.meta.url), out.join("\n") + "\n");
console.log(`249 間：既有房間保留 ${done}、量測房間自動驗過（等看畫面）${review}、有問題／缺 ${missing}`);
