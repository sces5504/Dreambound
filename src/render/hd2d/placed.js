// HD-2D 景物立牌的「照規格包的擺放資料放」（#39 起；各區共用）＋地標與首領房一圈東西的位置、拿掉不合地形的立牌。純資料，node 裡可以跑。
// 呼叫者：各區場景主題的 plant（src/render/zone_packs/zone_<區>_scene.js）；擺放資料 src/content/scene_placements/<區>.js（tools/hd2d/scene_placements.mjs 產生）。
// 規則（格的大小、切塊、腳底在南緣、後仰、鏡頭那一側 −0.4、地板上的不放）：docs/hd2d/D1_ZONE_RECIPE.md。

import { hash2 } from "../pixel.js";
import { SCENERY_LEAN, PIT_SHADE, billboard, useCell } from "./scenery_fill.js";
import { vertexAt } from "./relief_kit.js";
import { SURF } from "./surface_field.js";

/** 格的像素對齊：96 以下每 8 像素一級，以上每 16 像素一級。 */
export const snapPx = (px) => (px <= 96 ? Math.max(8, Math.round(px / 8) * 8) : Math.round(px / 16) * 16);

/** 佔地（中心、長寬 w×d、朝向 a）在世界 x、y 方向的全長。 */
export function extents(w, d, a) {
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return { ex: w * c + d * s, ey: w * s + d * c };
}

/** (x, y) 是不是在可走的地板上（最近的地形頂點是可走格的中心）。 */
export function onFloor(ter, x, y) {
  const c = Math.round((x - ter.x0) / ter.cell), r = Math.round((y - ter.y0) / ter.cell);
  return c >= 0 && r >= 0 && c < ter.cols && r < ter.rows && ter.walk[r * ter.cols + c] === 1;
}

/** 佔地沿長邊切成幾塊（每塊不超過 maxPiece 單位長）：回傳每一塊的 { x, y, w, d, a }。 */
export function pieces(o, maxPiece) {
  const long = Math.max(o.w, o.d), k = Math.max(1, Math.ceil(long / maxPiece - 0.15));
  if (k === 1) return [{ x: o.x, y: o.y, w: o.w, d: o.d, a: o.a }];
  const along = o.w >= o.d ? [Math.cos(o.a), Math.sin(o.a)] : [-Math.sin(o.a), Math.cos(o.a)];
  const len = long / k;
  return Array.from({ length: k }, (_, i) => {
    const t = (i + 0.5) * len - long / 2;
    return o.w >= o.d ? { x: o.x + along[0] * t, y: o.y + along[1] * t, w: len, d: o.d, a: o.a } : { x: o.x + along[0] * t, y: o.y + along[1] * t, w: o.w, d: len, a: o.a };
  });
}

/**
 * ctx＝場景主題的 plant 拿到的 { terrain, atlas, trees, frames, px }；objects＝這間房的擺放資料；
 * look(o)＝這個物件怎麼畫（null＝不畫）：{
 *   kind（立牌的種類，例 "rock"）, key（格的鍵的開頭）, paint(wPx, hPx, variant)（畫一格 → { buf, ax, ay }）, variants（幾種變體，預設 3）,
 *   maxPiece（長邊超過幾單位就切塊，預設 6）, minW／maxW（格寬的範圍，單位）, minH／maxH（高度的範圍，單位）, top（頂面佔前後深度的幾成，預設 0.55）,
 *   fixed（{ key, paint }：不照佔地算大小、直接用這一格——樹這種畫法固定的）, center（腳底在佔地中心而不是南緣）, light（會發光：{ r, color, intensity, lift }）
 * }。
 * 回傳 { avoid(x, y, half), count }：avoid＝補滿的時候要不要避開 (x, y)（落在放了東西的佔地裡，含半個立牌寬）。
 */
export function placeObjects(ctx, objects, look, { idPrefix = "prop" } = {}) {
  const { terrain: ter, trees, px: PX } = ctx;
  const cos = Math.cos((SCENERY_LEAN * Math.PI) / 180);
  const taken = []; // 放了東西的佔地（補滿時避開）
  let n = 0;
  for (const o of objects) {
    const lk = look(o);
    if (!lk) continue;
    if (onFloor(ter, o.x, o.y)) continue; // 佔地中心在可走的地板上（規格的碰撞器沒挖掉導航網格、或本作的可走格比較寬）：角色會穿過它，不放
    taken.push(o);
    for (const p of lk.fixed ? [o] : pieces(o, lk.maxPiece ?? 6)) {
      const { ex, ey } = extents(p.w, p.d, p.a);
      let f, w, h;
      const variant = Math.floor(hash2(Math.round(p.x * 4), Math.round(p.y * 4), 913) * (lk.variants ?? 3));
      if (lk.fixed) {
        f = useCell(ctx, lk.fixed.key, lk.fixed.paint);
      } else {
        const wu = Math.min(lk.maxW ?? 10, Math.max(lk.minW ?? 0.5, ex));
        const hu = Math.min(lk.maxH ?? 10, Math.max(lk.minH ?? 0.5, o.h)) + Math.min(ey, lk.maxW ?? 10) * (lk.top ?? 0.55);
        w = snapPx(wu * PX); h = snapPx(hu * PX);
        const key = `${lk.key}|${w}x${h}|${variant}`;
        f = useCell(ctx, key, () => lk.paint(w, h, variant));
      }
      const foot = lk.center || lk.fixed ? { x: p.x, y: p.y } : { x: p.x, y: p.y + ey / 2 * 0.85 };
      if (onFloor(ter, foot.x, foot.y)) continue; // 這一塊的腳底在地板上（長的石堆有一截伸到可走範圍）：這一塊不放
      const footH = ter.heightAt(foot.x, foot.y);
      const k = vertexAt(ter, foot.x, foot.y);
      const pit = !ter.walk[k] && !ter.rise[k]; // 鏡頭那一側（往下掉的斷崖，含地板外那一圈平地）
      const above = (f.ay / PX) * cos;
      if (pit && footH + above > -0.4) continue; // 決定 18：靠鏡頭那一側不放會冒出地面的東西
      trees.push(billboard(f, { id: `${idPrefix}:${n++}`, kind: lk.kind, foot, footH, px: PX, flipX: hash2(Math.round(p.x * 4), Math.round(p.y * 4), 917) > 0.5, shade: pit ? PIT_SHADE : 1, light: lk.light }));
    }
  }
  const avoid = (x, y, half = 0) => taken.some((o) => {
    const ux = Math.cos(o.a), uy = Math.sin(o.a), dx = x - o.x, dy = y - o.y, m = half * 0.6 + 0.5;
    return Math.abs(dx * ux + dy * uy) <= o.w / 2 + m && Math.abs(-dx * uy + dy * ux) <= o.d / 2 + m;
  });
  return { avoid, count: n };
}

/**
 * 拿掉 ctx.trees 從 from 開始那一批裡不合新地形的立牌（擺放資料是照規格的地形擺的）：skip(b, k)＝這一區自己的（例：腳底在深坑、熔溝、雲海裡；k＝腳底的頂點）；
 * 鏡頭那一側頂端往北推了後仰那一段、平面上落在地板或離地板 rim 單位以內的也拿掉（共用規則 tests/hd2d_zone_rules.mjs：架子上的東西頂端可以接近地板，但不蓋到地板）。
 */
export function dropUnfit(ctx, from, { skip = null, rim = 1.5 } = {}) {
  const ter = ctx.terrain, keep = ctx.trees.slice(0, from);
  for (const b of ctx.trees.slice(from)) {
    const k = vertexAt(ter, b.foot.x, b.foot.y);
    if (skip?.(b, k)) continue;
    if (!ter.rise[k] && !ter.walk[k]) {
      const up = b.size.h * b.anchor.y, rad = (b.lean * Math.PI) / 180, kt = vertexAt(ter, b.foot.x, b.foot.y - up * Math.sin(rad));
      if (ter.walk[kt] || ter.dist[kt] <= rim) continue;
    }
    keep.push(b);
  }
  ctx.trees.length = 0;
  ctx.trees.push(...keep);
}

/**
 * ctx.trees[from…] 裡 kinds 的立牌（人做的直立東西：架子、梯子、籠子）底邊不能浮在空中：底邊下面（左右各 0.4 寬、往前 0.6 單位）的地形比腳底低 dip 以上
 * （站在崖邊、坡上，前面或一側掉下去）就往北（離開鏡頭那一側）挪，每次 0.25、最多 shift 單位，挪到撐得住的地方、腳底改成那裡的高度；挪不到就不放。
 * 立牌是平的、不能跟著地形彎（審查修正 R9 #10）。
 */
export function dropFloating(ctx, from, { kinds, dip = 0.5, shift = 2 }) {
  const ter = ctx.terrain, keep = ctx.trees.slice(0, from);
  const lowest = (b, x, y) => {
    let low = Infinity;
    for (const dx of [-0.4, -0.2, 0, 0.2, 0.4]) for (const dy of [0, 0.3, 0.6]) low = Math.min(low, ter.heightAt(x + dx * b.size.w, y + dy));
    return low;
  };
  for (const b of ctx.trees.slice(from)) {
    if (!kinds.includes(b.kind) || lowest(b, b.foot.x, b.foot.y) >= b.footH - dip) { keep.push(b); continue; }
    for (let s = 0.25; s <= shift + 1e-9; s += 0.25) {
      const x = b.foot.x, y = b.foot.y - s, h = ter.heightAt(x, y), k = vertexAt(ter, x, y);
      if (ter.walk[k] || lowest(b, x, y) < h - dip) continue;
      keep.push({ ...b, foot: { x, y }, footH: h, sortY: y });
      break;
    }
  }
  ctx.trees.length = 0;
  ctx.trees.push(...keep);
}

/**
 * 地標放在 (ax, ay) 附近：最近的「slope(k) 為真（預設：升高、高 ≥ 0.3）、離地板 lo–hi 單位」的頂點（北邊優先：南邊是鏡頭那一側，距離乘 north）；
 * 那種點比 flat(k, x, y)（預設：地板外那一圈平地，離地板 0.6–1.4、高 0）的點遠 slack 單位以上就站在平地上。skip(k)＝不考慮（預設：可走格）。回傳 { x, y, d } 或 null。
 */
export function nearSlope(ter, ax, ay, lo, hi, { north = 2, slack = 2, skip = (k) => ter.walk[k], slope = (k) => ter.rise[k] && ter.heights[k] >= 0.3, flat = (k) => ter.heights[k] === 0 && ter.dist[k] >= 0.6 && ter.dist[k] <= 1.4 } = {}) {
  if (ter.measured) { // 量測地形（第六輪）：各區照舊地形寫的條件（台地、分類、高度 0 的平地）找不到點；用同一個——站得住的地面（不在地板、虛空裡）
    skip = (k) => ter.walk[k];
    slope = (k) => ter.rise[k] && ter.heights[k] >= MEASURED_STAND;
    flat = (k) => ter.rise[k] && ter.dist[k] >= 0.6 && ter.dist[k] <= 1.4 && ter.heights[k] >= MEASURED_STAND;
  }
  let best = null, near = null;
  for (let k = 0; k < ter.dist.length; k++) {
    if (skip(k)) continue;
    const x = ter.x0 + (k % ter.cols) * ter.cell, y = ter.y0 + Math.floor(k / ter.cols) * ter.cell;
    const d = Math.hypot(x - ax, (y - ay) * (y > ay ? north : 1));
    if (slope(k) && ter.dist[k] >= lo && ter.dist[k] <= hi) { if (!best || d < best.d) best = { x, y, d }; }
    else if (flat(k, x, y)) { if (!near || d < near.d) near = { x, y, d }; }
  }
  return best && (!near || best.d <= near.d + slack) ? best : near ?? best;
}

/** (x, y) 站得住（地標用）：升高那一側、不在地板上、不在沒支撐的邊（霧）裡、高度不在地板以下；offRock＝也不站在壓進地形的大石上。 */
export function standable(ter, x, y, { offRock = false } = {}) {
  const k = vertexAt(ter, x, y);
  return k >= 0 && k < ter.dist.length && ter.rise[k] && !ter.walk[k] && !(offRock && ter.mat[k]) && ter.surf?.[k] !== SURF.FOG && ter.heightAt(x, y) >= (ter.measured ? MEASURED_STAND : -0.05);
}

/** 量測地形（第六輪）：比地板低這麼多以內都是真的地面（低一層的岩台），再低才是虛空或不明的地方。 */
export const MEASURED_STAND = -3;

/** 量測地形的一圈地標：離地板 1.1–4 單位、站得住就放（可以站在壓進地形的大石上：礦井的支架、岩柱）。 */
const measuredProbe = (ter, x, y, k) => (ter.dist[k] < 1.1 ? null : ter.dist[k] > 4 ? "stop" : standable(ter, x, y) ? "here" : null);

/**
 * 首領房場地外圍一圈的位置（規格的地標：塌陷礦井、破爐環、墨柱、斷桅、冰岩冠）：count 個方向，每 gap 個缺一個（斷續）；south＝sin(角度) 大於它的（南邊鏡頭那一側）不放（null＝都放）。
 * 每個方向從場地中心 R × from 往外每 step 走到 R × to，probe(x, y, k) 回 "here"（放這裡）、"stop"（這個方向不放）、"rim"（記成退路、繼續找）、其他（繼續）；沒找到 "here" 用第一個退路。
 * 場地沒有半徑（room.layout.arena.r 是 null）時照房間大小估。回傳 [{ i, x, y }]（i＝第幾個方向）。不是首領房＝[]。
 */
export function arenaRing(ctx, { count, gap = 4, south = 0.45, from = 0.6, to = 1.6, step = 0.5 }, probe) {
  const { room, terrain: ter } = ctx;
  const arena = room.layout?.arena;
  if (room.type !== "boss" || !arena) return [];
  const [cx, cy] = arena.at, out = [];
  const R = arena.r ?? Math.min(room.w, room.h) * 0.4;
  for (let i = 0; i < count; i++) {
    if (i % gap === gap - 1) continue;
    const a = (i / count) * Math.PI * 2;
    if (south != null && Math.sin(a) > south) continue;
    let spot = null, rim = null;
    for (let r = R * from; r < R * to; r += step) {
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, k = vertexAt(ter, x, y);
      if (k < 0 || k >= ter.dist.length) continue;
      const v = ter.measured ? measuredProbe(ter, x, y, k) : probe(x, y, k); // 量測地形：各區的探測（照舊的抬高／往下規則）不準，用同一個
      if (v === "rim") { rim ??= { x, y }; continue; }
      if (v === "here") spot = { x, y };
      if (v === "here" || v === "stop") break;
    }
    const p = spot ?? rim;
    if (p) out.push({ i, x: p.x, y: p.y });
  }
  return out;
}
