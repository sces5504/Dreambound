// HD-2D 的量測擺件（第六輪）：全房間視覺包的地形繪製實例（樹、灌木、草、花、岩…）照原本的基點、縮放、群落放成景物立牌；地標裡的樹也放。純資料，node 裡可以跑。
// 呼叫者：scenery.js（這間房有視覺資料時，取代場景主題的種樹）。像素圖在 plant_sprites.js（每個原型 × 大小 × 變體一格）。
// 規格：ART_AND_COMPOSITION.md「每間房怎麼做」——保留高矮差、大小差、群落、空隙與基部高度；不能均勻稀釋、不能一圈通用的樹牆。

import { paintPlant, shapeOf, tintFor, PX, FOREST_PLANTS } from "./plant_sprites.js";
import { billboard, useCell } from "./scenery_fill.js";
import { hash2 } from "../pixel.js";

/** 實例縮放分成幾個大小（同一個原型的格；縮放差一點點的共用一格，像素不會被拉歪）。 */
const SIZE_STEP = 0.15;
/** 每個原型 × 大小幾個變體（同一種樹不會全部長得一樣）。 */
const VARIANTS = 3;
/** 正南邊（地板南邊、鏡頭那一側）只留這麼矮（單位）以下的擺件。 */
export const SOUTH_MAX_H = 2.2;
/** 出口前面（南邊 y、左右 x 單位內）不放量測的擺件。 */
const EXIT_CLEAR = { x: 3, y: 4 };

/**
 * ctx＝scenery.js 的建景物狀態（terrain、atlas、trees、frames）；vis＝visual_data.js 的這間房；pal＝區域主題的色盤（沒給＝暮穗林）。
 * 回傳放了幾個。沒畫的（沒有原型尺寸的）記在 ctx.measuredSkipped。
 */
export function plantMeasured(ctx, vis, { pal = FOREST_PLANTS, theme = "forest" } = {}) {
  const ter = ctx.terrain, n0 = ctx.trees.length;
  const zoneObjs = ctx.trees.filter((b) => b.size.h >= 1); // 區域主題已經放的物件（規格擺放資料的樹、岩、燈籠…）：同一個點不再放一棵量測的（不然兩棵疊在一起）
  const taken = (x, y, w) => zoneObjs.some((b) => Math.hypot(b.foot.x - x, b.foot.y - y) < Math.max(0.8, (b.size.w + w) * 0.3));
  const ex = ctx.room.exitAt, blocksExit = (x, y) => !!ex && Math.abs(x - ex.x) < EXIT_CLEAR.x && y > ex.y - 0.3 && y < ex.y + EXIT_CLEAR.y; // 出口（門、傳送門）前面不放：要看得到
  let skipped = 0;
  vis.instances.forEach((p, i) => {
    const P = vis.protoOf(p.proto);
    if (!P) { skipped++; return; }
    const ws = Math.max(0.3, Math.round(p.ws / SIZE_STEP) * SIZE_STEP), hs = Math.max(0.3, Math.round(p.hs / SIZE_STEP) * SIZE_STEP);
    const w = Math.max(P.w, P.d) * ws, h = P.h * hs;
    if (vertex(ter, p.x, p.y) < 0 || onWalk(ter, p.x, p.y)) return; // 地形格子外（畫面外、沒有地形可站）、可走格上：不放（地板上的草叢由 clutter.js 畫）
    if ((h >= 1 && taken(p.x, p.y, w)) || blocksExit(p.x, p.y)) return;
    if (h > SOUTH_MAX_H && dueSouth(ter, p.x, p.y)) return; // 使用者 2026-12-10：正南邊（鏡頭那一側）很高的樹擋視野，拆掉（矮的留著）
    const v = Math.floor(hash2(i, p.proto.length, 17) * VARIANTS);
    const key = `plant|${theme}|${p.proto}|${ws.toFixed(2)}|${hs.toFixed(2)}|${v}`;
    const f = useCell(ctx, key, () => paintPlant(P.family, w, h, v * 31 + p.proto.length, tintFor(pal, p.proto)));
    ctx.trees.push(billboard(f, { id: `m:${i}`, kind: kindOf(P.family, w, h), foot: { x: p.x, y: p.y }, footH: ter.heightAt(p.x, p.y), px: PX, flipX: hash2(i, 3, 19) > 0.5, shade: shadeAt(ter, p.x, p.y) }));
  });
  vis.landmarks.forEach((l, i) => { // 地標裡的樹（靜態網格的樹）：外框的大小
    if (l.k !== "tree" || l.f) return;
    const [ax, ay, bx, by, lo, hi] = l.b, h = Math.min(9, hi - lo), w = Math.min(6, h * 0.75, Math.max(bx - ax, by - ay)); // 外框很大的（多半是幾棵樹一個網格）縮成一棵正常大小的樹
    if (h < 1) return;
    const x = (ax + bx) / 2, y = (ay + by) / 2;
    if (vertex(ter, x, y) < 0 || onWalk(ter, x, y) || taken(x, y, w) || blocksExit(x, y)) return;
    const f = useCell(ctx, `plant|${theme}|landmark|${w.toFixed(1)}|${h.toFixed(1)}`, () => paintPlant("tree", w, h, i, pal));
    ctx.trees.push(billboard(f, { id: `lm:${i}`, kind: "tree", foot: { x, y }, footH: ter.heightAt(x, y), px: PX, shade: shadeAt(ter, x, y) }));
  });
  ctx.measuredSkipped = skipped;
  return ctx.trees.length - n0;
}

/** 景物立牌的 kind（影子、淡出照這個）：高的叫 tree（會淡出），矮的叫 shrub、rock、grass。 */
function kindOf(family, w, h) {
  const s = shapeOf(family, w, h);
  return s === "tree" || s === "tall" ? "tree" : s === "rock" ? "rock" : s === "grass" || s === "flower" ? "grass" : "shrub";
}

function vertex(ter, x, y) {
  const c = Math.round((x - ter.x0) / ter.cell), r = Math.round((y - ter.y0) / ter.cell);
  return c < 0 || r < 0 || c >= ter.cols || r >= ter.rows ? -1 : r * ter.cols + c;
}
/** 在不在地板的正南邊：那一欄最南的可走格再往南（terrain.js 的 rise＝0），而且不是可走格。 */
export const dueSouth = (ter, x, y) => { const k = vertex(ter, x, y); return k >= 0 && !ter.walk[k] && ter.rise[k] === 0; };
const onWalk = (ter, x, y) => { const k = vertex(ter, x, y); return k >= 0 && ter.walk[k] === 1; };
const shadeAt = (ter, x, y) => { const k = vertex(ter, x, y); return k < 0 ? 1 : Math.min(1.08, Math.max(0.7, 0.55 + ter.shade[k] * 0.45)); };
