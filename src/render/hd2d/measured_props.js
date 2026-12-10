// HD-2D 的量測擺件（第六輪）：全房間視覺包的地形繪製實例（樹、灌木、草、花、岩…）照原本的基點、縮放、群落放成景物立牌；地標裡的樹也放。純資料，node 裡可以跑。
// 呼叫者：scenery.js（這間房有視覺資料時，取代場景主題的種樹）。像素圖在 plant_sprites.js（每個原型 × 大小 × 變體一格）。
// 規格：ART_AND_COMPOSITION.md「每間房怎麼做」——保留高矮差、大小差、群落、空隙與基部高度；不能均勻稀釋、不能一圈通用的樹牆。

import { paintPlant, shapeOf, tintFor, PX, FOREST_PLANTS } from "./plant_sprites.js";
import { billboard, useCell, SCENERY_LEAN } from "./scenery_fill.js";
import { hash2 } from "../pixel.js";
import { PITCH } from "./camera.js";

/** 實例縮放分成幾個大小（同一個原型的格；縮放差一點點的共用一格，像素不會被拉歪）。 */
const SIZE_STEP = 0.15;
/** 每個原型 × 大小幾個變體（同一種樹不會全部長得一樣）。 */
const VARIANTS = 3;
/** 正南邊（地板南邊、鏡頭那一側）只留這麼矮（單位）以下的擺件。 */
/** 擋到地板的立牌：頂端在畫面上蓋進地板超過這麼深（單位）才拆（使用者 2026-12-10：只拆特別突出來擋到的，南邊原本該有的留著）。 */
export const INTRUDE_MAX = 0.5;
/** 出口前面（南邊 y、左右 x 單位內）不放量測的擺件。 */
const EXIT_CLEAR = { x: 3, y: 4 };

/**
 * ctx＝scenery.js 的建景物狀態（terrain、atlas、trees、frames）；vis＝visual_data.js 的這間房；pal＝區域主題的色盤（沒給＝暮穗林；選用 noFlip＝不左右翻、marginFill: false＝範圍外不補）。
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
    const ws0 = Math.max(0.3, Math.round(p.ws / SIZE_STEP) * SIZE_STEP), hs0 = Math.max(0.3, Math.round(p.hs / SIZE_STEP) * SIZE_STEP);
    const w = Math.max(P.w, P.d) * ws0, h = P.h * hs0;
    if (vertex(ter, p.x, p.y) < 0) return drop(ctx, `m:${i}`, p, "offGrid"); // 地形格子外（畫面外、沒有地形可站）
    if (onWalk(ter, p.x, p.y)) return drop(ctx, `m:${i}`, p, "walk"); // 可走格上不放（地板上的草叢由 clutter.js 畫）
    if (h >= 1 && taken(p.x, p.y, w)) return drop(ctx, `m:${i}`, p, "taken");
    if (blocksExit(p.x, p.y)) return drop(ctx, `m:${i}`, p, "exit");
    const v = Math.floor(hash2(i, p.proto.length, 17) * VARIANTS);
    const make = (k) => { // k＝縮小的比例（1＝原大小）：{ w, h, build（真的畫、記進貼圖集） }
      const hs = Math.max(0.3, Math.round((hs0 * k) / SIZE_STEP) * SIZE_STEP), ws = Math.max(0.3, Math.round((ws0 * Math.max(0.7, k)) / SIZE_STEP) * SIZE_STEP);
      const w2 = Math.max(P.w, P.d) * ws, h2 = P.h * hs;
      return { w: w2, h: h2, build: () => billboard(useCell(ctx, `plant|${theme}|${p.proto}|${ws.toFixed(2)}|${hs.toFixed(2)}|${v}`, () => paintPlant(P.family, w2, h2, v * 31 + p.proto.length, tintFor(pal, p.proto))), { id: `m:${i}`, kind: kindOf(P.family, w2, h2), foot: { x: p.x, y: p.y }, footH: ter.heightAt(p.x, p.y), px: PX, flipX: !pal.noFlip && hash2(i, 3, 19) > 0.5, shade: shadeAt(ter, p.x, p.y) }) };
    };
    const b = fitSouth(ter, make, { x: p.x, y: p.y });
    if (!b) return drop(ctx, `m:${i}`, p, "south");
    ctx.trees.push(b);
  });
  vis.landmarks.forEach((l, i) => { // 地標裡的樹（靜態網格的樹）：外框的大小
    if (l.k !== "tree" || l.f) return;
    const [ax, ay, bx, by, lo, hi] = l.b, h = Math.min(9, hi - lo), w = Math.min(6, h * 0.75, Math.max(bx - ax, by - ay)); // 外框很大的（多半是幾棵樹一個網格）縮成一棵正常大小的樹
    if (h < 1) return;
    if (pal.landmarkTreeMax && Math.max(bx - ax, by - ay) > pal.landmarkTreeMax) return drop(ctx, `lm:${i}`, { x: (ax + bx) / 2, y: (ay + by) / 2 }, "huge"); // 色盤的 landmarkTreeMax（選用）：外框比這個大的「樹」不是一棵樹（礦潮穴：上百單位的洞窟網格），不放
    const x = (ax + bx) / 2, y = (ay + by) / 2;
    const why = vertex(ter, x, y) < 0 ? "offGrid" : onWalk(ter, x, y) ? "walk" : taken(x, y, w) ? "taken" : blocksExit(x, y) ? "exit" : null;
    if (why) return drop(ctx, `lm:${i}`, { x, y }, why);
    const make = (k) => {
      const h2 = Math.max(1, Math.round(h * k * 2) / 2), w2 = Math.max(1, Math.round(w * Math.max(0.7, k) * 2) / 2);
      return { w: w2, h: h2, build: () => billboard(useCell(ctx, `plant|${theme}|landmark|${w2.toFixed(1)}|${h2.toFixed(1)}`, () => paintPlant("tree", w2, h2, i, pal)), { id: `lm:${i}`, kind: "tree", foot: { x, y }, footH: ter.heightAt(x, y), px: PX, shade: shadeAt(ter, x, y) }) };
    };
    const b = fitSouth(ter, make, { x, y });
    if (!b) return drop(ctx, `lm:${i}`, { x, y }, "south");
    ctx.trees.push(b);
  });
  fillMargin(ctx, vis, { pal, theme, taken, blocksExit });
  ctx.measuredSkipped = skipped;
  return ctx.trees.length - n0;
}

/** 視覺包量到的範圍外補的擺件：每 MARGIN_STEP 單位一個候選點（抖動），MARGIN_FILL 的機率放、照 MARGIN_REACH 單位內最近的視覺包植物（同種、同大小）。 */
const MARGIN_STEP = 2.2, MARGIN_FILL = 0.5, MARGIN_REACH = 14; // 約每平方單位 0.1 個＝暮穗林 0156 視覺包的平均密度

/**
 * 範圍外補滿（決定 40：缺的要補）：視覺包的高度資料只量到房間外 12 單位，鏡頭在房間邊上會看到更外面——那裡照附近原本長的植物補（id "mf:"）。
 * 附近沒有視覺包植物（整間房沒有實例）就不補。
 */
function fillMargin(ctx, vis, { pal, theme, taken, blocksExit }) {
  const ter = ctx.terrain, src = vis.instances.map((p, i) => ({ p, i, P: vis.protoOf(p.proto) })).filter((o) => o.P && o.P.h * o.p.hs >= 0.8);
  if (!src.length || pal.marginFill === false) return; // 色盤的 marginFill: false（選用）＝範圍外不補（風桅群島：範圍外是雲海，不是地）
  const inPack = (x, y) => vis.fields.some((f) => x >= f.x0 && y >= f.y0 && x <= f.x0 + (f.cols - 1) * f.cell && y <= f.y0 + (f.rows - 1) * f.cell);
  const x0 = ter.x0, y0 = ter.y0, x1 = ter.x0 + (ter.cols - 1) * ter.cell, y1 = ter.y0 + (ter.rows - 1) * ter.cell;
  let n = 0;
  for (let gy = y0; gy <= y1; gy += MARGIN_STEP) for (let gx = x0; gx <= x1; gx += MARGIN_STEP) {
    const j = Math.round(gx * 3.1 + gy * 7.7);
    if (hash2(j, 1, 41) > MARGIN_FILL) continue;
    const x = gx + (hash2(j, 2, 41) - 0.5) * MARGIN_STEP * 0.8, y = gy + (hash2(j, 3, 41) - 0.5) * MARGIN_STEP * 0.8;
    if (inPack(x, y) || vertex(ter, x, y) < 0 || onWalk(ter, x, y) || blocksExit(x, y)) continue;
    let best = null, bd = MARGIN_REACH;
    for (const o of src) { const d = Math.hypot(o.p.x - x, o.p.y - y); if (d < bd) { bd = d; best = o; } }
    if (!best) continue;
    const { p, P } = best, v = Math.floor(hash2(j, 4, 41) * VARIANTS);
    const ws0 = Math.max(0.3, Math.round(p.ws / SIZE_STEP) * SIZE_STEP), hs0 = Math.max(0.3, Math.round(p.hs / SIZE_STEP) * SIZE_STEP);
    if (P.h * hs0 >= 1 && taken(x, y, Math.max(P.w, P.d) * ws0)) continue;
    const id = `mf:${n++}`;
    const make = (k) => {
      const hs = Math.max(0.3, Math.round((hs0 * k) / SIZE_STEP) * SIZE_STEP), ws = Math.max(0.3, Math.round((ws0 * Math.max(0.7, k)) / SIZE_STEP) * SIZE_STEP);
      const w2 = Math.max(P.w, P.d) * ws, h2 = P.h * hs;
      return { w: w2, h: h2, build: () => billboard(useCell(ctx, `plant|${theme}|${p.proto}|${ws.toFixed(2)}|${hs.toFixed(2)}|${v}`, () => paintPlant(P.family, w2, h2, v * 31 + p.proto.length, tintFor(pal, p.proto))), { id, kind: kindOf(P.family, w2, h2), foot: { x, y }, footH: ter.heightAt(x, y), px: PX, flipX: !pal.noFlip && hash2(j, 5, 41) > 0.5, shade: shadeAt(ter, x, y) }) };
    };
    const b = fitSouth(ter, make, { x, y });
    if (b) ctx.trees.push(b);
  }
}

/**
 * 決定 41（使用者 2026-12-10：只拆特別突出來擋到的，南邊原本該有的要有；兩段路中間的樹蓋到北邊的路也一樣）：頂端蓋進地板太深的先縮小（每次 0.75 倍，最多縮到原本的 0.3），
 * 縮到不擋為止；連最小的都擋才不放（null）。make(k)＝照比例 k 的 { w, h, build }；foot＝腳底。
 */
function fitSouth(ter, make, foot) {
  const footH = ter.heightAt(foot.x, foot.y);
  for (const k of [1, 0.75, 0.56, 0.42, 0.3]) {
    const m = make(k), est = { foot, footH, size: { w: m.w, h: m.h * EST_PAD }, anchor: { x: 0.5, y: 1 }, lean: SCENERY_LEAN };
    if (floorIntrusion(ter, est) > INTRUDE_MAX) continue; // 先用估的大小試（不畫，貼圖集不多記試過的大小）
    const b = m.build();
    if (floorIntrusion(ter, b) <= INTRUDE_MAX) return b;
  }
  return null;
}
/** 估立牌大小時多算一點（畫出來的格比量到的高一點：外框、留白）。 */
const EST_PAD = 1.08;

/** 景物立牌的 kind（影子、淡出照這個）：高的叫 tree（會淡出），矮的叫 shrub、rock、grass。 */
function kindOf(family, w, h) {
  const s = shapeOf(family, w, h);
  return s === "tree" || s === "tall" ? "tree" : s === "rock" ? "rock" : s === "grass" || s === "flower" ? "grass" : "shrub";
}

function vertex(ter, x, y) {
  const c = Math.round((x - ter.x0) / ter.cell), r = Math.round((y - ter.y0) / ter.cell);
  return c < 0 || r < 0 || c >= ter.cols || r >= ter.rows ? -1 : r * ter.cols + c;
}
/** 立牌的頂端（往北後仰之後）沿鏡頭視線落到地面（高度 0）的 y；頂端在地板以下＝null。鏡頭俯角 PITCH：高 H 的點看起來跟往北 H·cot(PITCH) 的地面同一個位置。 */
function projectedTopY(b) {
  const up = b.size.h * b.anchor.y, L = (b.lean * Math.PI) / 180, H = b.footH + up * Math.cos(L);
  return H <= 0 ? null : b.foot.y - up * Math.sin(L) - H / Math.tan((PITCH * Math.PI) / 180);
}

/** 量測的立牌在畫面上蓋到出口（石環、傳送門：寬 2.2）：腳底在出口南邊、左右夠近、頂端落到出口以北。 */
export function coversExit(b, ex) {
  if (!ex || b.foot.y <= ex.y || Math.abs(b.foot.x - ex.x) > b.size.w / 2 + 1.1) return false;
  const y = projectedTopY(b);
  return y != null && y < ex.y + 0.3;
}

/** 除錯：ctx.dropLog（陣列）在的話記下沒放的擺件與原因（tools/hd2d/measured_drops.mjs 畫成圖）；平常不記。 */
export function drop(ctx, id, p, why) { ctx.dropLog?.push({ id, x: p.x, y: p.y, why }); }

/**
 * 這個立牌的頂端在畫面上蓋進地板多深（單位）：頂端沿鏡頭視線落到地面的 y，比那一欄地板的南緣往北多少（樹冠左中右三欄取最深）；沒蓋到＝0。
 */
export function floorIntrusion(ter, b) {
  const k = vertex(ter, b.foot.x, b.foot.y);
  if (k < 0 || ter.walk[k]) return 0; // 站在地板外的都看：鏡頭那一側，和兩段地板中間的那一條（樹冠蓋到北邊那段路，使用者 2026-12-10 截圖的 bug）
  const yTop = projectedTopY(b);
  if (yTop == null) return 0; // 頂端在地板以下：蓋不到
  let worst = 0;
  for (const dx of [-b.size.w / 4, 0, b.size.w / 4]) { // 樹冠左、中、右三欄：往北找這一欄地板的南緣
    const x = b.foot.x + dx;
    for (let y = b.foot.y; y > b.foot.y - 14; y -= 0.25) if (onWalk(ter, x, y)) { worst = Math.max(worst, y - yTop); break; }
  }
  return worst;
}
const onWalk = (ter, x, y) => { const k = vertex(ter, x, y); return k >= 0 && ter.walk[k] === 1; };
const shadeAt = (ter, x, y) => { const k = vertex(ter, x, y); return k < 0 ? 1 : Math.min(1.08, Math.max(0.7, 0.55 + ter.shade[k] * 0.45)); };
