// HD-2D 的景物：一間房不會動的部分——地形（terrain.js）＋景物立牌（樹、岩石、石燈籠…）＋地面小物（clutter.js：草叢…）。純資料，node 裡可以跑。
// 呼叫者：view.js（進房時建一次，照「房間＋種子」記住；每幀的場景描述帶同一份）；tests/hd2d_terrain.test.mjs、tests/hd2d_scene.mjs。
// 景物立牌與地面小物長什麼樣、種在哪裡，由這間房的區域場景主題決定（scene_theme.js 的 sceneOf(room.theme)，登記在 src/render/zone_packs/ 各區的 scenes；#39）：
//   暮穗林＝土坡與斷崖底下密密種樹（scenery_fill.js；#32、#52）；靛痕庭＝規格包碰撞物件的擺放資料（placed.js）＋補滿；沒有登記的區域只有地形與草叢。
// 立牌的像素圖放進立牌的貼圖集（atlas.js），跟會動的東西同一套格。景物立牌一律放在 trees（名字是 #32 留下來的；影子、淡出、後製都照這一份）。

import { PX } from "../ground.js";
import { buildTerrain } from "./terrain.js";
import { buildClutter } from "./clutter.js";
import { sceneOf, reliefOf } from "./scene_theme.js";
import { SCENERY_LEAN } from "./scenery_fill.js";
import { plantObstacles } from "./room_obstacles.js";
import { MATS } from "./structures.js";
import { visualOf, visualVersion } from "./visual_data.js";
import { buildMeasuredTerrain } from "./measured_terrain.js";
import { plantMeasured, floorIntrusion, coversExit, INTRUDE_MAX, drop } from "./measured_props.js";

/** 區域主題「補滿」的立牌（id 的開頭）：量測的房間裡植物由視覺包取代（PLANT_KINDS），其他照放。 */
const FILLER = /^(tree|bank|far|shelf|rim|fill):/;
/** 主題補滿的立牌裡算植物的種類（量測的房間由視覺包的植物取代）。 */
const PLANT_KINDS = new Set(["tree", "shrub", "grass", "bramble", "stump"]);

/** 樹（高的景物立牌）後仰的角度：俯角的一半（docs/HD2D.md 決定 17）。three_post.js 用它從深度還原樹上的點。 */
export const TREE_LEAN = SCENERY_LEAN;

/**
 * world＝房間；atlas＝立牌的貼圖集（景物的像素圖放進去，後端照鍵拿）；scene＝場景主題（不給＝這間房的地面主題登記的那一份；測試可以給一份自己的）。
 * 回傳 { key, terrain, trees, frames, clutter, structures? }：
 *   trees＝景物立牌，欄位跟英雄的立牌一樣（id、kind、frame、foot、size、anchor、flipX、lean、fade、sortY）再加 footH（腳底的地形高度）與 shade（明暗）；選用 light（會發光的景物）；
 *   frames＝景物立牌用到的格（鍵 → { w, h, ax, ay }）；clutter＝地面小物（clutter.js 的 { items, frames }；不跟景物立牌混在一起：影子、淡出只看 trees）；
 *   structures＝構件的方塊（橋、階梯、木樁、船；structures.js，issue #63；沒有＝沒有這個鍵）、structureColors＝主題給構件的顏色。
 */
export function buildScenery(world, { atlas, scene = sceneOf(world.room.theme), dropLog = null }) {
  const room = world.room, seed = world.roomSeed >>> 0;
  // 第六輪：有全房間視覺包資料的房間照量測的地形與擺件（measured_terrain.js、measured_props.js；docs/HD2D.md 決定 36）；資料還在載＝先用舊的，載好再重建
  const vis = room.grid ? visualOf(world.roomId) : false;
  const relief = reliefOf(scene, room), terrain = vis ? buildMeasuredTerrain(room, vis, { stamps: relief?.stamps, surfaces: relief?.surfaces, basePlane: relief?.basePlane }) : buildTerrain(room, seed, relief); // 高起來的邊緣（issue #60；場景主題沒寫 relief＝#32 的舊地形）
  const trees = [], used = new Map();
  const structures = []; // 構件（橋、階梯、木樁、船：structures.js，issue #63；場景主題的 plant 推進來，three_structures.js 建一張網格）
  const ctx = { world, room, seed, terrain, atlas, trees, frames: used, px: PX, structures, dropLog }; // dropLog：除錯用，記下沒放的量測擺件（measured_props.js drop）
  if (vis) {
    // 第六輪：植物照量測的實例；區域主題做好的物件（規格碰撞物件的立牌、地標、橋與階梯…）照舊放，主題自己補滿的樹不要（決定 40）
    scene.plant?.(ctx);
    for (let i = ctx.trees.length - 1; i >= 0; i--) { const b = ctx.trees[i]; if (FILLER.test(b.id) && PLANT_KINDS.has(b.kind) && inPack(vis, b.foot.x, b.foot.y)) ctx.trees.splice(i, 1); } // 主題補滿的植物：視覺包量到的範圍裡照視覺包（空的就是原作本來空的），範圍外照舊（決定 40：缺的要補）；不是植物的（礦晶、穴菇、石筍、岩柱、雲海…）是做好的物件，照放
    plantMeasured(ctx, vis, scene.plants ? { pal: scene.plants, theme: room.theme } : {});
  } else scene.plant?.(ctx);
  plantObstacles(ctx); // 房間自己的障礙物（小洞補的樹／石頭、手做房間的樹石；區域主題已經蓋住的不重複放）：room_obstacles.js，issue #59
  if (vis) for (let i = ctx.trees.length - 1; i >= 0; i--) { const b = ctx.trees[i]; if (b.id.startsWith("obstacle:")) continue; const why = !onGrid(terrain, b.foot.x, b.foot.y) ? "offGrid" : !(MEASURED_ID.test(b.id) || FILLER.test(b.id)) ? null : floorIntrusion(terrain, b) > INTRUDE_MAX ? "south" : coversExit(b, room.exitAt) ? "exit" : null; if (why) { drop(ctx, b.id, b.foot, why); ctx.trees.splice(i, 1); } } // 房間自己的障礙物（碰撞）一定畫，不然是看不見的牆 // 決定 41（2026-12-10 修正）：視覺包的植物與樹（和主題補滿的物件），頂端在畫面上蓋進地板太深、或蓋到出口的才拆，南邊其他的照放（區域的物件照它自己的規則：鏡頭那一側本來就壓低）；地形格子外的（沒有地形可站、畫面外）也不放
  trees.sort((a, b) => a.sortY - b.sortY || (a.id < b.id ? -1 : 1));
  const clutter = buildClutter(world, terrain, { atlas, scene }); // 地面小物（草叢；每個區域都有，顏色照主題）：clutter.js，issue #58
  if (structures.length) clutter.items = clutter.items.filter((c) => !onDeck(structures, c.foot.x, c.foot.y)); // 橋面上不長草（issue #63）
  return { key: sceneryKey(world), terrain, trees, frames: used, clutter, ...(structures.length ? { structures, structureColors: scene.structureColors } : {}) };
}

/** 視覺包的植物與樹，和照它們補在範圍外的（measured_props.js）。 */
const MEASURED_ID = /^(m|lm|mf):/;

/** (x, y) 在不在視覺包量到的範圍裡（任何一片高度資料的矩形）。 */
const inPack = (vis, x, y) => vis.fields.some((f) => x >= f.x0 && y >= f.y0 && x <= f.x0 + (f.cols - 1) * f.cell && y <= f.y0 + (f.rows - 1) * f.cell);

/** (x, y) 在不在地形的格子裡。 */
const onGrid = (t, x, y) => { const c = Math.round((x - t.x0) / t.cell), r = Math.round((y - t.y0) / t.cell); return c >= 0 && r >= 0 && c < t.cols && r < t.rows; };

/** 景物的鍵（view.js 照它決定要不要重建）：房間＋種子＋視覺資料載好了沒（還在載的房間載好之後鍵會變）。 */
export const sceneryKey = (world) => `${world.roomId}|${world.roomSeed >>> 0}|${world.room?.grid ? visualVersion() : 0}`;

/** (x, y) 在不在某一塊橋面（構件的 deck）的佔地裡。 */
function onDeck(boxes, x, y) {
  for (const b of boxes) {
    if (b.mat !== MATS.deck) continue;
    const c = Math.cos(b.a), s = Math.sin(b.a), dx = x - b.x, dy = y - b.y;
    if (Math.abs(dx * c + dy * s) <= b.w / 2 && Math.abs(-dx * s + dy * c) <= b.d / 2) return true;
  }
  return false;
}
