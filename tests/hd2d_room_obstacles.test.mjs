// HD-2D 房間自己的障礙物（issue #59）：起點房的營火／火盆（底座＋火焰）、地板小洞補的樹／石頭（room.circleObstacles 的 hole）在新畫面看得到。
// 驗的是對外行為：真的新畫面＋假的後端 → 場景描述（底座是立牌、火焰是特效）；景物（scenery.js，進房建一次）→ 每個小洞上都站著一個立牌。
// 房間一律從 tests/arena.mjs 搭；施工筆記 docs/hd2d/F8_ROOM_OBSTACLES.md。

import { DT, drainEvents } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { sharedContent, emptyRoom, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { loadFxModules } from "../tools/fx_compare/recorder.mjs";
import { loadFxModule } from "../src/render/pixelfx_cores.js";

const content = sharedContent();
const modules = await loadFxModules(content);
for (const n of ["fire/campfire", "fire/brazier"]) if (!modules.has(n)) modules.set(n, await loadFxModule(n));

/** 有原版房間的區（房間池裡有 layout 的房間）。 */
const ZONES = content.all("zone").filter((z) => (z.params.roomPools?.start ?? []).some((id) => content.has(id) && content.get(id).params.layout));
const startRoom = (z) => z.params.roomPools.start.find((id) => content.get(id).params.layout);
const FIRES = new Set(["campfire", "brazier"]);

function frameOf(world) {
  const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
  try {
    const backend = fakeBackend();
    const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend, fxModules: modules });
    view.setWorld(world);
    view.tickCamera(world); view.handleEvents(drainEvents(world), world); view.render(world, DT, "game");
    return { desc: backend.last, atlas: backend.lastFrames };
  } finally { fake.restore(); }
}
function painted(atlas, key) {
  const c = atlas.peek(key), page = atlas.pages[c.page];
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (page.words[(c.y + y) * page.size + c.x + x] >>> 24) return true;
  return false;
}
const near = (p, x, y, eps) => Math.hypot(p.x - x, p.y - y) <= eps;

export default {
  "每一區的起點房：營火／火盆的底座是立牌（格是真的畫出來的）、火焰是同一份 pixelfx（fire/campfire、fire/brazier）"(t) {
    t.ok(ZONES.length >= 7, `有原版房間的區 ${ZONES.length} 個`);
    let fires = 0;
    for (const z of ZONES) {
      const world = emptyRoom({ room: startRoom(z), seed: 7, encounter: "none" });
      const props = world.room.circleObstacles.filter((o) => FIRES.has(o.type));
      if (!props.length) continue;
      const { desc, atlas } = frameOf(world);
      for (const o of props) {
        fires++;
        const base = desc.billboards.find((b) => b.kind === o.type && near(b.foot, o.x, o.y, 1e-6));
        t.ok(base, `${z.id} ${world.roomId}：${o.type} (${o.x}, ${o.y}) 有底座立牌`);
        if (base) t.ok(painted(atlas, base.frame), `${z.id}：${o.type} 的格有畫東西`);
        t.ok(desc.effects.some((f) => f.fx === `fire/${o.type}` && near(f.foot, o.x, o.y, 0.5)), `${z.id}：${o.type} 上有 fire/${o.type} 的火焰`);
      }
    }
    t.ok(fires >= 7, `起點房的營火／火盆 ${fires} 個（六區＋寂鐘原）`);
  },

  "地板小洞（room.circleObstacles 的 hole）：每間原版房間的每個小洞上都站著一個景物立牌（區域主題已經蓋住的不重複放）"(t) {
    const atlas = createAtlas(), bad = [];
    let holes = 0;
    for (const def of content.all("room")) {
      if (!def.params.layout) continue;
      const world = emptyRoom({ room: def.id, seed: 1, encounter: "none" });
      const list = world.room.circleObstacles.filter((o) => o.hole);
      if (!list.length) continue;
      const sc = buildScenery(world, { atlas });
      for (const o of list) {
        holes++;
        const on = sc.trees.filter((b) => near(b.foot, o.x, o.y, o.r + 0.25));
        if (!on.length) bad.push(`${def.id} (${o.x.toFixed(1)}, ${o.y.toFixed(1)}) r${o.r.toFixed(2)}`);
        if (on.filter((b) => String(b.id).startsWith("obstacle:")).length > 1) bad.push(`${def.id} (${o.x.toFixed(1)}, ${o.y.toFixed(1)}) 放了兩個`);
      }
    }
    t.ok(holes > 100, `小洞 ${holes} 個`);
    t.ok(!bad.length, `${bad.length} 個小洞沒有東西：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "有高起來的邊緣（relief，#60）的區（暮穗林、靛痕庭）：障礙物的立牌都種上了，腳底在地板高度（沒有被台地或架子吃掉）"(t) {
    const atlas = createAtlas(), bad = [];
    let n = 0;
    for (const def of content.all("room")) {
      if (!def.params.layout) continue;
      const world = emptyRoom({ room: def.id, seed: 1, encounter: "none" });
      if (world.room.theme !== "forest" && world.room.theme !== "ink") continue;
      for (const b of buildScenery(world, { atlas }).trees.filter((b) => String(b.id).startsWith("obstacle:"))) {
        n++;
        if (Math.abs(b.footH) > 0.1) bad.push(`${def.id} ${b.kind} (${b.foot.x.toFixed(1)}, ${b.foot.y.toFixed(1)}) 腳底高度 ${b.footH.toFixed(2)}`);
      }
    }
    t.ok(n >= 20, `兩區的障礙物立牌 ${n} 個（第五輪：暮穗林 13＋靛痕庭 26；第六輪量測的房間很多障礙物上本來就站著視覺包的樹（2 單位以上），不重複放）`);
    t.ok(!bad.length, `${bad.length} 個不在地板高度：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "暮穗林 起點 0182 的小洞 (10.8, 21.8)：是一棵樹（樹幹＋樹冠，同 1.10 的畫法）"(t) {
    const world = emptyRoom({ room: "room.spec_0182", seed: 1, encounter: "none" });
    const hole = world.room.circleObstacles.find((o) => o.hole && near(o, 10.8, 21.8, 0.6));
    t.ok(hole, "0182 在 (10.8, 21.8) 有小洞");
    const sc = buildScenery(world, { atlas: createAtlas() });
    const tree = sc.trees.find((b) => near(b.foot, hole.x, hole.y, hole.r + 0.25));
    t.ok(tree && tree.kind === "tree", `小洞上是樹（${tree?.kind}）`);
    t.ok(tree && tree.size.h > 2.5, `樹比人高（${tree?.size.h.toFixed(2)} 單位）`);
  },
};
