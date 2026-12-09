// 景物的指紋（審查修正 R9 的「純重構一個位元組都沒變」的證明）：8 區每間房＋5 間特殊首領房，HD-2D 的景物（地形每個陣列、立牌、構件、地面小物、貼圖集的像素）與舊畫面畫一幀的呼叫，各算雜湊。
// 用法：node tools/hd2d/scenery_fingerprint.mjs <專案資料夾> <輸出.json> [房間 id 的正規式]；改之前、改之後各跑一次，兩份 JSON 比對（docs/hd2d/R9_REVIEW_FIXES.md）。
// 誰用：開發者手動執行（重構時）；不在 npm test 裡（全部跑一次約 1 分鐘）。
import { createHash } from "node:crypto";
import fs from "node:fs";
const repo = process.argv[2], out = process.argv[3];
const imp = (p) => import(`${repo}/${p}`);
const { sharedContent, emptyRoom } = await imp("tests/arena.mjs");
const { buildScenery } = await imp("src/render/hd2d/scenery.js");
const { createAtlas } = await imp("src/render/hd2d/atlas.js");
const { zoneRoomIds } = await imp("tests/hd2d_zone_rules.mjs");
const content = sharedContent();
const sha = (x) => createHash("sha1").update(x).digest("hex").slice(0, 16);
const zoneIds = ["zone.duskhusk", "zone.inkcourt", "zone.darkcave", "zone.kilnridge", "zone.frostflint", "zone.windmast", "zone.hushbell", "zone.pivotlight"];
const ids = [];
for (const z of zoneIds) ids.push(...zoneRoomIds(z, content));
const ARENAS = ["lightJail", "mawden", "erebosnight", "obliviaxNest", "polarisStarless"];
const arenaRooms = content.all("room").filter((d) => ARENAS.includes(d.params?.theme)).map((d) => d.id);
ids.push(...arenaRooms);
if (process.env.ALL_ROOMS) for (const d of content.all("room")) if (!ids.includes(d.id)) ids.push(d.id); // 加上手做的舊房間（rooms.js 等）
const only = process.argv[4] ? new RegExp(process.argv[4]) : null;
const res = {};
const ta = (a) => sha(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
for (const id of ids) {
  if (only && !only.test(id)) continue;
  const world = emptyRoom({ room: id, seed: 4100, encounter: "none" });
  const atlas = createAtlas();
  const sc = buildScenery(world, { atlas });
  const t = sc.terrain, terr = {};
  for (const [k, v] of Object.entries(t)) if (ArrayBuffer.isView(v)) terr[k] = ta(v); else if (typeof v !== "function" && typeof v !== "object") terr[k] = v;
  res[id] = {
    terr: sha(JSON.stringify(terr)), trees: sha(JSON.stringify(sc.trees)), frames: sha(JSON.stringify([...sc.frames])),
    clutter: sha(JSON.stringify(sc.clutter)), structures: sha(JSON.stringify(sc.structures ?? null)) + sha(JSON.stringify(sc.structureColors ?? null)),
    atlas: sha(Buffer.concat(atlas.pages.map((p) => Buffer.from(p.data.buffer)))), n: sc.trees.length,
  };
}
const { createRenderRig } = await imp("tests/render_rig.mjs");
const { createRenderer } = await imp("src/render/renderer.js");
const { ASSETS_DEFAULT } = await imp("src/content/assets.js");
const { DT } = await imp("src/sim/world.js");
const rig = createRenderRig();
rig.install();
const old = {};
const r0 = Math.random;
try {
  let s = 1;
  Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (const id of ids) {
    if (only && !only.test(id)) continue;
    const world = emptyRoom({ room: id, seed: 4100, encounter: "none" });
    const renderer = createRenderer(rig.makeCanvas(), { assets: ASSETS_DEFAULT, content, box: true, post: rig.post });
    s = 1;
    renderer.setWorld(world);
    renderer.update(world, DT, "game");
    const fr = rig.captureFrame(() => renderer.drawFrame(world));
    old[id] = sha(fr.join("\n")) + ":" + fr.length;
  }
} finally { Math.random = r0; rig.restore(); }
fs.writeFileSync(out, JSON.stringify({ hd2d: res, old }, null, 1));
console.log("rooms", Object.keys(res).length, "arenas", arenaRooms.length);
