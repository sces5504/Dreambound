// HD-2D 的螢火蟲與光柱（丁達爾光；issue #61）：1.10 的 src/render/ambient.js 有、新畫面原本沒有。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「tests/hd2d_ambient.test.mjs」。

import { DT, drainEvents } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { planAmbient, fireflyAt } from "../src/render/ambient.js";
import { planGround } from "../src/render/ground_plan.js";
import { themeOf, BORDER } from "../src/render/ground.js";
import { sharedContent, emptyRoom, idle, advance } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";

const content = sharedContent();

/** 新畫面接上 world，跑 n 幀，回傳最後一幀的場景描述。 */
function frames(world, n = 1) {
  const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
  try {
    const backend = fakeBackend();
    const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend });
    view.setWorld(world);
    for (let i = 0; i < n; i++) { advance(world, 1, idle()); view.tickCamera(world); view.handleEvents(drainEvents(world), world); view.render(world, DT, "game"); }
    return { desc: backend.last, time: view.camera.time };
  } finally { fake.restore(); }
}
/** 1.10 的那一份：螢火蟲與光柱＝planAmbient(world, 地面圖)（地面圖的光池＝ground_plan.js）；
 *  螢火蟲的光＝舊畫面 createAmbient 的 addLights（G 段刪舊畫面時把規則抄在這裡：亮到 0.5 以上、半徑 1.3、強度 0.25 × 亮度）。 */
const oldAmbient = (world) => {
  const a = planAmbient(world, planGround(world.room, world.roomSeed >>> 0, themeOf(world.room), { BORDER }));
  const addLights = (time, lightAt) => {
    for (const f of a.fireflies) {
      const { x, y, blink } = fireflyAt(f, time, a.rise, world.room.h);
      if (blink > 0.5) lightAt(x, y, 1.3, f.hue.map((v) => v / 255), 0.25 * blink);
    }
  };
  return { ...a, addLights };
};
const room = (zoneId, pool = "combat") => content.get(zoneId).params.roomPools[pool][0];

export default {
  "螢火蟲：位置、相位、速度、顏色、數量跟 1.10 一模一樣（暮穗林、熔脊的往上飄的火星、礦潮穴的冷光）"(t) {
    for (const z of ["zone.duskhusk", "zone.kilnridge", "zone.darkcave"]) {
      const world = emptyRoom({ room: room(z), seed: 11, encounter: "none" });
      const { desc } = frames(world);
      const old = oldAmbient(world);
      t.ok(desc.ambient, `${z}：場景描述有 ambient`);
      t.ok(old.fireflies.length > 10, `${z}：1.10 有 ${old.fireflies.length} 隻`);
      t.eq(desc.ambient.fireflies.map((f) => [f.x, f.y, f.phase, f.speed, f.hue.join(",")]), old.fireflies.map((f) => [f.x, f.y, f.phase, f.speed, f.hue.join(",")]), `${z}：每一隻都一樣`);
    }
  },

  "螢火蟲的光：進光源清單（source ambient），同 1.10 的 addLights（亮到 0.5 以上、半徑 1.3、強度 0.25 × 亮度）"(t) {
    const world = emptyRoom({ room: room("zone.duskhusk"), seed: 11, encounter: "none" });
    const { desc, time } = frames(world, 30);
    const old = oldAmbient(world), want = [];
    old.addLights(time, (x, y, r, color, intensity) => want.push([x, y, r, intensity]));
    const got = desc.lights.filter((l) => l.source === "ambient").map((l) => [l.x, l.y, l.r, l.intensity]);
    t.ok(want.length > 0, `1.10 這一刻有 ${want.length} 隻在發光`);
    t.eq(got.length, want.length, "發光的隻數");
    for (let i = 0; i < want.length; i++) t.ok(got[i].every((v, k) => Math.abs(v - want[i][k]) < 2e-3), `第 ${i} 隻：${got[i]} ≈ ${want[i]}`);
    t.ok(fireflyAt(old.fireflies[0], time, old.rise, world.room.h).blink >= 0, "1.10 的位置算法有 export（新畫面的著色器照同一份）");
  },

  "靈薄獄的裝飾房間：只藏起螢火蟲的光點（規格 disableOtherEnvParticles），它們的光照舊（同 1.10：lighting.js 照樣 addLights、只有 drawFireflies 跳過；審查修正 R9 #8）；首領房照舊有"(t) {
    const limbo = emptyRoom({ room: room("zone.duskhusk"), seed: 11, encounter: "none", world: { limbo: { depth: 2 } } });
    const { desc, time } = frames(limbo, 30);
    t.ok(desc.ambient.hideDots, "靈薄獄戰鬥房藏起螢火蟲的光點");
    const old = oldAmbient(limbo), want = [];
    old.addLights(time, (x, y, r, color, intensity) => want.push([x, y, r, intensity]));
    const got = desc.lights.filter((l) => l.source === "ambient").map((l) => [l.x, l.y, l.r, l.intensity]);
    t.ok(want.length > 0, `1.10 這一刻有 ${want.length} 隻的光`);
    t.eq(got.length, want.length, "螢火蟲的光的數量同 1.10");
    for (let i = 0; i < want.length; i++) t.ok(got[i].every((v, k) => Math.abs(v - want[i][k]) < 2e-3), `第 ${i} 隻：${got[i]} ≈ ${want[i]}`);
    const boss = emptyRoom({ room: room("zone.duskhusk", "boss"), seed: 11, encounter: "none", nodeType: "boss", world: { limbo: { depth: 2 } } });
    const bd = frames(boss).desc.ambient;
    t.ok(bd.fireflies.length > 0 && !bd.hideDots, "靈薄獄的首領房（沒有裝飾）有螢火蟲");
  },

  "光柱：每個陽光光池 3 道（首領房 5 道）、顏色同 1.10；主題關掉光柱的區（礦潮穴）沒有；是 3D 的斜光：底邊貼地、頂端在空中"(t) {
    const world = emptyRoom({ room: room("zone.duskhusk"), seed: 11, encounter: "none" });
    const { desc } = frames(world);
    const old = oldAmbient(world);
    t.ok(old.rays.length >= 3, `1.10 有 ${old.rays.length} 道`);
    t.eq(desc.ambient.rays.map((r) => [r.x, r.y, r.w, r.phase, r.alpha]), old.rays.map((r) => [r.x, r.y, r.w, r.phase, r.alpha]), "每一道的位置、寬、相位、亮度同 1.10");
    t.eq(desc.ambient.rayColor, [255, 214, 150], "暮穗林的光柱顏色（1.10 的預設）");
    const top = desc.ambient.rayTop;
    t.ok(top && top.up > 5 && Math.hypot(top.x, top.y) > 1, `頂端在空中、往旁邊斜（${JSON.stringify(top)}）`);
    const cave = emptyRoom({ room: room("zone.darkcave"), seed: 11, encounter: "none" });
    t.eq(frames(cave).desc.ambient.rays.length, 0, "礦潮穴關掉光柱（主題 rays: false）");
  },
};
