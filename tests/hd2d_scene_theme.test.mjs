// HD-2D 的區域場景主題（issue #39；做法 docs/hd2d/D1_ZONE_RECIPE.md）：每區一份場景主題（地形貼圖、景物立牌、地面小物、光與霧），掛在區域包的畫面登記上（src/render/zone_packs/）。
//   1. 登記：ZONE_SCENES 是各區域包 scenes 欄位合起來的；暮穗林（forest）有一份、會種景物；
//   2. 主題決定一間房的景物：給一份測試用的主題，buildScenery 照它種、照它的草叢顏色、照它的地形貼圖；
//   3. 沒有登記場景的主題：只有地形與草叢，沒有景物立牌（跟 #32 一樣；用熔脊的房間、注入「沒有場景」，熔脊之後有自己的場景時這一條不用改）；
//   4. 地形貼圖的預設算法＝#32 的（數字釘在搬到主題之前的程式算的值）。
// 暮穗林搬到主題登記之後畫面不變：場景描述快照（tests/hd2d_scene/scenes.json）每一個鍵都一樣（hd2d_scene.test.mjs）。

import { ZONE_SCENES } from "../src/render/zone_packs/index.js";
import { sceneOf, terrainPixel } from "../src/render/hd2d/scene_theme.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { themeOf } from "../src/render/ground.js";
import { PixelBuffer, pack } from "../src/render/pixel.js";
import { sharedContent, emptyRoom } from "./arena.mjs";

const content = sharedContent();
const duskRoom = content.get("zone.duskhusk").params.roomPools.combat[0];
const kilnRoom = content.get("zone.kilnridge").params.roomPools.combat[0];
const worldFor = (id, seed = 5300) => emptyRoom({ room: id, seed, encounter: "none" });
const r3 = (v) => Math.round(v * 1000) / 1000;

export default {
  "登記：ZONE_SCENES 來自區域包的 scenes；暮穗林（forest）的主題會種景物，沒寫主題的房間當成暮穗林": (t) => {
    t.ok(ZONE_SCENES.forest && typeof ZONE_SCENES.forest.plant === "function", "forest 有場景主題、會種景物");
    t.ok(sceneOf("forest") === ZONE_SCENES.forest && sceneOf(undefined) === ZONE_SCENES.forest, "沒寫主題＝暮穗林");
    t.ok(sceneOf("no-such-theme").plant === undefined, "沒登記的主題：空的主題（不種景物）");
    const sc = buildScenery(worldFor(duskRoom), { atlas: createAtlas() });
    t.ok(sc.trees.length > 20 && sc.trees.every((b) => b.kind === "tree"), `暮穗林照主題種樹（${sc.trees.length}）`);
  },

  "主題決定一間房的景物：測試用的主題種一個石頭、草叢用它的顏色": (t) => {
    const rock = { buf: (() => { const b = new PixelBuffer(8, 6); for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) b.set(x, y, "#808080"); return b; })(), ax: 4, ay: 6 };
    const tufts = Array.from({ length: 4 }, () => ["#110000", "#220000", "#330000"]);
    const scene = {
      plant({ atlas, trees, frames }) {
        const f = atlas.cell("test|rock", () => rock);
        frames.set(f.key, { w: f.w, h: f.h, ax: f.ax, ay: f.ay });
        trees.push({ id: "rock:0", kind: "rock", frame: f.key, foot: { x: 3, y: 3 }, footH: 0, size: { w: 0.5, h: 0.375 }, anchor: { x: 0.5, y: 1 }, flipX: false, lean: 35, fade: 1, shade: 1, sortY: 3 });
      },
      clutter: { tufts },
    };
    const atlas = createAtlas();
    const sc = buildScenery(worldFor(duskRoom), { atlas, scene });
    t.eq(sc.trees.map((b) => b.id).filter((id) => !id.startsWith("obstacle:")), ["rock:0"], "景物立牌＝主題種的（加上房間自己的障礙物，#59）");
    t.ok(sc.frames.has("test|rock"), "格登記在 frames");
    const tuft = sc.clutter.items[0], cell = atlas.peek(tuft.frame), page = atlas.pages[cell.page], seen = new Set();
    for (let y = 0; y < cell.h; y++) for (let x = 0; x < cell.w; x++) { const v = page.words[(cell.y + y) * page.size + cell.x + x]; if (v) seen.add(v); }
    const want = new Set(tufts[tuft.tuft.set].map((h) => pack(h)));
    t.ok(seen.size && [...seen].every((v) => want.has(v)), "草叢的像素是主題給的顏色");
  },

  "沒有登記場景的主題：只有地形、草叢與房間自己的障礙物，沒有其他景物立牌": (t) => {
    const sc = buildScenery(worldFor(kilnRoom), { atlas: createAtlas(), scene: {} }); // 注入「沒有場景」（不靠熔脊還沒做：E 段做熔脊時這一條不用改）
    t.eq(sc.trees.filter((b) => !b.id.startsWith("obstacle:")).length, 0, "沒有景物立牌（房間自己的障礙物照畫，#59）");
    t.ok(sc.clutter.items.length > 0, "有草叢");
  },

  "地形貼圖的預設算法＝#32 的（深處、土坡苔地、斷崖土；數字是搬到主題之前的程式算的）": (t) => {
    const PIN = {
      forest: [["deep", 3, 5, [5.904, 9.184, 7.872]], ["moss", 17, 40, [27, 42, 36]], ["cliff", 60, 9, [45.88, 36.58, 26.04]], ["moss", 0, 63, [34, 53, 42]]],
      lavaland: [["deep", 3, 5, [6.122, 4.81, 6.778]], ["moss", 17, 40, [28, 22, 31]], ["cliff", 60, 9, [32.86, 26.66, 30.38]], ["moss", 0, 63, [36, 29, 39]]],
    };
    for (const [theme, list] of Object.entries(PIN)) {
      const T = themeOf({ theme });
      for (const [kind, x, y, rgb] of list) t.eq(terrainPixel(T, kind, x, y).map(r3), rgb, `${theme} ${kind} (${x}, ${y})`);
      if (theme === "forest") t.ok((sceneOf(theme).terrainPixel ?? terrainPixel) === terrainPixel, `${theme} 用預設的地形貼圖`); // 熔脊 #41 起有自己的地形貼圖；上面那幾個數字照樣在測預設算法（用熔脊的顏色）
    }
  },
};
