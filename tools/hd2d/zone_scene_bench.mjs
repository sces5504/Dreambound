// 量一區每間房「進房建景物」要多久（node，不用瀏覽器；#39）：node tools/hd2d/zone_scene_bench.mjs zone.inkcourt
// 印每間房：種類、建景物幾毫秒（地形＋景物立牌＋草叢；同一個貼圖集，第一次畫到的格算在那一間）、立牌數、用到幾格、地面小物數、每一種立牌幾個；最後印貼圖集總共幾格、幾頁。
// 每幀的時間要在瀏覽器量：/demos/perf/?view=hd2d&zone=<區>&room=<房>（不加 room＝第一間戰鬥房）；只看畫面加 &look=1。
const R = new URL("../../", import.meta.url).pathname;
const { buildScenery } = await import(R + "src/render/hd2d/scenery.js");
const { createAtlas } = await import(R + "src/render/hd2d/atlas.js");
const { sharedContent, emptyRoom } = await import(R + "tests/arena.mjs");
const { zoneRoomIds } = await import(R + "tests/hd2d_zone_rules.mjs");

const zoneId = process.argv[2] ?? "zone.inkcourt";
const content = sharedContent(), atlas = createAtlas(), t0 = performance.now();
for (const id of zoneRoomIds(zoneId, content)) {
  const w = emptyRoom({ room: id, seed: 4100, encounter: "none" });
  const s = performance.now(), sc = buildScenery(w, { atlas }), ms = performance.now() - s;
  const kinds = {};
  for (const b of sc.trees) { const k = `${b.id.split(":")[0]}/${b.kind}`; kinds[k] = (kinds[k] ?? 0) + 1; }
  console.log(`${id}  ${w.room.type}  ${ms.toFixed(1)} ms  立牌 ${sc.trees.length}  格 ${sc.frames.size}  小物 ${sc.clutter.items.length}  ${JSON.stringify(kinds)}`);
}
console.log(`貼圖集 ${atlas.size} 格、${atlas.pages.length} 頁；全部 ${(performance.now() - t0).toFixed(0)} ms`);
