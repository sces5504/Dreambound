// HD-2D 的景物：一間房不會動的部分——地形（terrain.js）＋景物立牌（暮穗林＝樹）＋地面小物（clutter.js：草叢）。純資料，node 裡可以跑。
// 呼叫者：view.js（進房時建一次，照「房間＋種子」記住；每幀的場景描述帶同一份）；tests/hd2d_terrain.test.mjs、tests/hd2d_scene.mjs。
// 樹的像素圖放進立牌的貼圖集（atlas.js），跟會動的東西同一套格。
// 擺法（issue #32、docs/hd2d/S4_DUSKHUSK_TERRAIN.md）：樹只種在升高的土坡上（離可走格至少半棵樹寬＋半格，樹冠才不會蓋到地板的邊）、
// 被可走範圍包在中間的土丘上（窄的樹，issue #52）與斷崖底下（整棵在地面高度以下，只看得到樹頂）；位置、變體、翻不翻都由房間的地形與種子決定（同一間房同一個種子結果一樣）。

import { PX } from "../ground.js";
import { hash2 } from "../pixel.js";
import { PITCH } from "./camera.js";
import { buildTerrain } from "./terrain.js";
import { paintTree, treeKey, TREE_VARIANTS } from "./tree_sprites.js";
import { buildClutter } from "./clutter.js";

/** 樹後仰的角度：俯角的一半（docs/HD2D.md 決定 17：高的景物後仰一半）。 */
export const TREE_LEAN = PITCH / 2;
/** 斷崖下的樹比較暗（遠、在陰影裡）。 */
const PIT_SHADE = 0.62;

/** 中間的土丘用的樹：半寬（世界單位）不超過這個；樹幹離地板至少「半寬 × MID_TRUNK＋半格」。 */
const NARROW_HALF = 2.3, MID_TRUNK = 0.6;

/** 哪些地面主題種樹（之後的區域票各自加自己的景物）。 */
const TREE_THEMES = new Set(["forest", undefined]);

/**
 * world＝房間；atlas＝立牌的貼圖集（atlas.js；樹的像素圖放進去，後端照鍵拿）。
 * 回傳 { key, terrain, trees, frames, clutter }：
 *   trees＝景物立牌，欄位跟英雄的立牌一樣（id、kind、frame、foot、size、anchor、flipX、lean、fade、sortY）再加 footH（腳底的地形高度）與 shade（明暗）；
 *   frames＝樹用到的格（鍵 → { w, h, ax, ay }）；clutter＝地面小物（草叢，clutter.js 的 { items, frames }；不跟樹混在一起：影子、淡出只看樹）。
 */
export function buildScenery(world, { atlas }) {
  const room = world.room, seed = world.roomSeed >>> 0;
  const terrain = buildTerrain(room, seed);
  const trees = [], used = new Map();
  if (TREE_THEMES.has(room.theme)) plantTrees(terrain, seed, atlas, trees, used);
  trees.sort((a, b) => a.sortY - b.sortY || (a.id < b.id ? -1 : 1));
  const clutter = buildClutter(world, terrain, { atlas }); // 地面小物（草叢；每個區域都有，顏色照主題）：clutter.js，issue #58
  return { key: `${world.roomId}|${seed}`, terrain, trees, frames: used, clutter };
}

/** (x, y) 半徑 r 以內有沒有可走格的中心。 */
function nearWalk(ter, x, y, r) {
  const { cell, x0, y0, cols, rows, walk } = ter, k = Math.ceil(r / cell) + 1;
  const c0 = Math.round((x - x0) / cell), r0 = Math.round((y - y0) / cell);
  for (let rr = Math.max(0, r0 - k); rr <= Math.min(rows - 1, r0 + k); rr++) for (let cc = Math.max(0, c0 - k); cc <= Math.min(cols - 1, c0 + k); cc++) {
    if (walk[rr * cols + cc] && Math.hypot(x0 + cc * cell - x, y0 + rr * cell - y) < r) return true;
  }
  return false;
}

function plantTrees(ter, seed, atlas, trees, used) {
  const variants = [];
  for (let v = 0; v < TREE_VARIANTS; v++) {
    const f = atlas.cell(treeKey(v), () => paintTree(v));
    variants.push(f);
    used.set(f.key, { w: f.w, h: f.h, ax: f.ax, ay: f.ay });
  }
  const narrow = variants.filter((f) => f.w / PX / 2 <= NARROW_HALF); // 中間的小土丘只種窄的樹
  const cos = Math.cos((TREE_LEAN * Math.PI) / 180);
  const { cell, x0, y0, cols, rows } = ter;
  const lo = { x: x0 + 3, y: y0 + 3 }, hi = { x: x0 + (cols - 1) * cell - 3, y: y0 + (rows - 1) * cell - 3 };
  const STEP = 1.5; // 每 1.5 單位一個候選位置（再抖動）
  let n = 0;
  for (let gy = lo.y, j = 0; gy <= hi.y; gy += STEP, j++) for (let gx = lo.x, i = 0; gx <= hi.x; gx += STEP, i++) {
    const x = gx + (hash2(i, j, seed + 2) - 0.5) * STEP * 0.8, y = gy + (hash2(i, j, seed + 3) - 0.5) * STEP * 0.8;
    const c = Math.round((x - x0) / cell), r = Math.round((y - y0) / cell), k = r * cols + c;
    const d = ter.dist[k];
    const mid = ter.enclosed[k] === 1; // 被可走範圍包在中間的土丘（issue #52）
    const pool = mid ? narrow : variants;
    const f = pool[Math.floor(hash2(i, j, seed + 9) * pool.length)];
    const w = f.w / PX, h = f.h / PX, half = w * Math.max(f.ax / f.w, 1 - f.ax / f.w);
    const above = (f.ay / PX) * cos; // 腳底以上的高度（後仰之後）
    let shade = 1;
    if (mid) {
      // 中間的土丘：樹幹離地板夠遠就種（樹冠可以伸出土丘一點；蓋到角色時照 #46 淡出）
      const reach = half * MID_TRUNK + 0.5;
      if (d < reach || hash2(i, j, seed + 5) > 0.8) continue;
      if (ter.heightAt(x, y) < 0.3) continue;
      if (nearWalk(ter, x, y, reach)) continue;
    } else if (ter.rise[k]) {
      // 土坡：靠近地板密、深處疏
      if (d < half + 0.5 || hash2(i, j, seed + 5) > (d < half + 4 ? 0.62 : 0.42)) continue;
      if (ter.heightAt(x, y) < 0.3) continue; // 土坡跟斷崖的交界：不種
      if (nearWalk(ter, x, y, half + 0.5)) continue; // 近似距離不夠準：最後用真的距離再確認一次
    } else {
      // 斷崖底下：整棵樹（含後仰）都要在地面高度以下
      if (ter.dist[k] < 2 || hash2(i, j, seed + 41) > 0.5) continue;
      if (ter.heightAt(x, y) + above > -0.4) continue;
      shade = PIT_SHADE;
    }
    const footH = ter.heightAt(x, y);
    trees.push({
      id: `tree:${n++}`, kind: "tree", frame: f.key,
      foot: { x, y }, footH,
      size: { w, h }, anchor: { x: f.ax / f.w, y: f.ay / f.h },
      flipX: hash2(i, j, seed + 17) > 0.5, lean: TREE_LEAN, fade: 1, shade,
      sortY: y,
    });
  }
}
