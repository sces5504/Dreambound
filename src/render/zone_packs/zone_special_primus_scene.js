// 樞光庭（Zone_Primus，區域檔名 pivotlight，主題 "pivotlight"）的 HD-2D 場景主題（issue #45；2026-12-09 照新做法重做：docs/hd2d/R8_PIVOTLIGHT.md，舊做法 E6_PIVOTLIGHT.md）：懸在虛空裡的同心石庭。
// 呼叫者：zone_special.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「src/render/zone_packs/zone_special_primus_scene.js」。

import { hash2 } from "../pixel.js";
import { placeObjects, dropUnfit, standable as standAt } from "../hd2d/placed.js";
import { fillScenery } from "../hd2d/scenery_fill.js";
import { placedStamps, shelfMasses, surfacesOf, stampRule, vertexAt } from "../hd2d/relief_kit.js";
import { SURF } from "../hd2d/surface_field.js";
import { CLS } from "../hd2d/surface_codec.js";
import { paintPrism, paintScreen, paintPost, paintRingStone, paintPivotStele, paintPivotGrowth } from "./zone_special_primus_scene_sprites.js";
import { landmarkCards } from "./zone_special_arena_scene.js";
import PLACEMENTS from "../../content/scene_placements/pivotlight.js";
import SURFACES from "../../content/scene_surfaces/pivotlight.js";

/** 底部離地板超過這個高度的物件＝浮在半空的（規格的拱頂 Arch_Alley_Rounded，底部 4.9）：立牌的腳底一定貼地，不畫。 */
export const FLOATING_B = 1;
/** 刻度柱的淡金光（終局島走道、起點房的多面刻度柱）。 */
const POST_LIGHT = { r: 2.6, color: [1, 0.88, 0.62], intensity: 0.42, lift: 2.4 };

const xyOf = (ter, k) => ({ x: ter.x0 + (k % ter.cols) * ter.cell, y: ter.y0 + Math.floor(k / ter.cols) * ter.cell });
const inside = (ter, k) => k >= 0 && k < ter.dist.length;

// ---------------------------------------------------------------- 擺放資料 → 立牌

const PRISM = { kind: "prism", key: "pivot|prism", paint: (w, h, v) => paintPrism(w, h, v), variants: 3, maxPiece: 3.5, minW: 0.8, maxW: 3.5, minH: 0.6, maxH: 2.6, top: 0.45 };
const BLOCK = { ...PRISM, key: "pivot|block", maxPiece: 4.5, maxW: 4.5, minH: 1.6, maxH: 3.6 }; // 大的建築（規格的木屋、牆）：大塊的石稜
const SCREEN = { kind: "screen", key: "pivot|screen", paint: (w, h, v) => paintScreen(w, h, v), variants: 2, maxPiece: 3.5, minW: 1.5, maxW: 3.5, minH: 1.6, maxH: 3.4, top: 0.25 };
const POST = { kind: "pivotPillar", key: "pivot|post", paint: (w, h, v) => paintPost(w, h, v), variants: 3, minW: 1, maxW: 1.6, minH: 2.4, maxH: 4, top: 0.15, center: true };
const STELE = { kind: "stele", key: "pivot|stele", paint: (w, h, v) => paintPivotStele(w, h, v), minW: 1.2, maxW: 2, minH: 2, maxH: 3.6, top: 0.3, center: true };

/** 壓進地形的大石堆（issue #60）：規格的 BlockedRocks…（佔地長邊 ≥ 2.2、高 ≥ 1）；高 1–3（直角的方石，不畫成立牌）。 */
const stampOf = stampRule({ kinds: ["rock"], long: 2.2, high: 1, maxB: FLOATING_B, clamp: [1, 3] });

/** 擺放資料的一個物件 → 怎麼畫（placed.js 的 look；null＝不畫）。 */
function look(o) {
  if (o.h < 0.5 || o.b > FLOATING_B) return null; // 平貼在地上的鋪石、草地；浮在半空的拱頂
  if (stampOf(o)) return null; // 大石堆壓進地形
  if (o.k === "bridge" || o.k === "stairs") return null; // 規格唯一的「橋」是一疊平放的木板（h 0.1），不是橋
  if (o.k === "bush") return SCREEN; // 樹籬
  if (o.k === "pillar") return POST; // 拱廊柱
  if (o.k === "statue") return STELE;
  if (o.k === "wall" || (o.k === "structure" && Math.max(o.w, o.d) > 6)) return BLOCK; // 大的建築（門廊的木屋另外處理：porchFacade）
  if (o.k === "other") return /^fi_vil_container_sack/.test(o.n) ? PRISM : null; // 麻袋堆照石稜畫；碰撞小方塊、膠囊、告示牌、長椅、樹的球不畫
  return PRISM; // 小石堆、箱桶、推車、原木、柵欄
}

// ---------------------------------------------------------------- 補滿

const PRISMS = [[32, 32, 0], [48, 40, 1], [24, 24, 2], [40, 48, 3]].map(([w, h, v]) => ({ key: `pivot|prism|${w}x${h}|${v}`, paint: () => paintPrism(w, h, v), kind: "prism" }));
const POSTS = [0, 1].map((v) => ({ key: `pivot|post|24x56|${v}`, paint: () => paintPost(24, 56, v), kind: "pivotPillar" }));
/** 深色外環的土坡（往上的牆、沒判定的北東西）：石稜多、刻度柱偶爾。 */
const FILL_NEAR = [...PRISMS, ...PRISMS, POSTS[0]];
/** 土坡離地板多遠以內才種（再遠留著暗的方形石板）。 */
const NEAR_DIST = 7;

/** 這一點站得住（地標用）：不在地板、不在鏡頭那一側、不在虛空、不在壓進地形的石上，高度不在地板以下（升高的土坡或地板外那一圈平台邊）。 */
const standable = (ter, x, y) => standAt(ter, x, y, { offRock: true });

// ---------------------------------------------------------------- 規格的地標

/** 首領房的場地（規格的場地沒有半徑時照房間大小估）。 */
const arenaOf = (room) => { const a = room.type === "boss" ? room.layout?.arena : null; return a ? { cx: a.at[0], cy: a.at[1], R: a.r ?? Math.min(room.w, room.h) * 0.4 } : null; };
/** 開口環的位置：場地外圍 24 個方向，各自從場地中心往外找第一個離地板 2.4 單位以上的點；鏡頭那一側（地形照 #32 的規則往下）沒有＝環的缺口。m＝地形或它的遮罩（有 dist、rise）。 */
const RING_N = 24, RING_GAP = 2.4;
function ringSpots(room, m) {
  const A = arenaOf(room), out = [];
  if (!A) return out;
  for (let i = 0; i < RING_N; i++) {
    const a = (i / RING_N) * Math.PI * 2;
    for (let r = A.R * 0.8; r < A.R * 1.6; r += 0.25) {
      const x = A.cx + Math.cos(a) * r, y = A.cy + Math.sin(a) * r, k = vertexAt(m, x, y);
      if (!inside(m, k) || m.walk[k] || m.dist[k] < RING_GAP) continue;
      if (m.rise[k]) out.push({ x, y, i });
      break;
    }
  }
  return out;
}
/** 環石的石台（壓進地形：從虛空升起、頂面接近地板高）。 */
const RING_PLINTH = { w: 2.6, d: 2, top: 0.4 };
function ringStones(ctx) {
  return ringSpots(ctx.room, ctx.terrain).map((s) => ({ k: "ringStone", n: "OpenRing", x: s.x, y: s.y, w: 1, d: 1, a: 0, h: 5, b: 0, v: s.i % 2 }));
}
const RINGS = [0, 1].map((v) => ({ kind: "ringStone", fixed: { key: `pivot|ring|${v}`, paint: () => paintRingStone(v) } }));

/** 終局島（首領房平移過來的那一段：門檻 → 光柱的走道）：每 6 單位一對刻度柱，各自從走道中線往外找第一個「站得住、離地板 1.8–3.4 單位」的點（走道兩旁的平台邊）。 */
function endingPosts(ctx) {
  const E = ctx.room.layout?.ending ?? null;
  if (!E) return [];
  const ter = ctx.terrain, [px] = E.pillar, lo = Math.min(E.pillar[1], E.threshold[1]), hi = Math.max(E.pillar[1], E.threshold[1]), out = [];
  for (let y = lo + 2; y <= hi; y += 6) for (const side of [-1, 1]) {
    for (let dx = 1; dx < 16; dx += 0.25) {
      const x = px + side * dx, k = vertexAt(ter, x, y);
      if (!inside(ter, k) || ter.dist[k] < 1.8 || ter.dist[k] > 3.4 || !standable(ter, x, y)) continue;
      out.push({ k: "post", n: "EndingPost", x, y, w: 1.4, d: 1.4, a: 0, h: 3.6, b: 0 });
      break;
    }
  }
  return out;
}
const ENDING_POST = { kind: "pivotPillar", fixed: { key: "pivot|post|ending", paint: () => paintPost(24, 64, 1) }, light: POST_LIGHT };

/** 門廊：敲門的門（room.exitAt，exitKind "primusDoor"）兩旁各一面折面石屏：門的左、右各往外找最近的「站得住、離地板 1–3 單位」的點。 */
function porchFolds(ctx) {
  const { room, terrain: ter } = ctx;
  if (room.exitKind !== "primusDoor" || !room.grid) return [];
  const door = room.exitAt, out = [];
  for (const side of [-1, 1]) {
    let best = null;
    for (let k = 0; k < ter.dist.length; k++) {
      if (ter.dist[k] < 1 || ter.dist[k] > 3) continue;
      const p = xyOf(ter, k);
      if ((p.x - door.x) * side < 1.5 || Math.abs(p.y - door.y) > 3 || !standable(ter, p.x, p.y)) continue;
      const d = Math.hypot(p.x - door.x, p.y - door.y);
      if (d < 7 && (!best || d < best.d)) best = { ...p, d };
    }
    if (best) out.push({ k: "porchFold", n: "PorchFold", x: best.x, y: best.y, w: 2.4, d: 1, a: 0, h: 4, b: 0 });
  }
  return out;
}
/**
 * 門廊的門面：規格的門廊是一棟木屋（CommonHouse，門開在它的南面），照佔地畫會是一大塊石稜擋在門前；改成門後一排折面石屏（門面），腳底在門的北邊一點，
 * 所以門的符文圈與站在門口的角色都在它前面。
 */
function porchFacade(ctx) {
  const { room } = ctx;
  if (room.exitKind !== "primusDoor") return [];
  return [{ k: "facade", n: "PorchFacade", x: room.exitAt.x, y: room.exitAt.y - 1.2, w: 11, d: 1, a: 0, h: 4, b: 0 }];
}
const FACADE = { kind: "screen", key: "pivot|facade", paint: (w, h, v) => paintScreen(w, h, v), variants: 2, maxPiece: 3, minW: 2, maxW: 3, minH: 3.4, maxH: 4.2, top: 0.1 };
const isHouse = (o) => /^CommonHouse/.test(o.n);

/**
 * 地板中間的小洞（導航網格為規格的樹挖的洞：門廊的兩棵山毛櫸，碰撞器是埋在地下的球）：模擬把它們當成圓形障礙（room.circleObstacles 的 hole），
 * 擺放資料裡那兩個物件太矮（h < 0.5）照規則不畫——不畫就是被看不見的東西擋住。照洞的大小立一塊直角石稜（腳底在洞的中心）。
 */
const holes = (ctx) => (ctx.room.circleObstacles ?? []).filter((c) => c.hole).map((c) => ({ k: "hole", n: "Hole", x: c.x, y: c.y, w: Math.max(1, c.r * 2), d: Math.max(1, c.r * 2), a: 0, h: 1.6, b: 0 }));
const HOLE = { ...PRISM, key: "pivot|hole", maxPiece: 4, center: true };

const FOLD = { kind: "porchFold", fixed: { key: "pivot|fold", paint: () => paintScreen(40, 72, 1) } };

// ---------------------------------------------------------------- 地形

/**
 * 高起來的邊緣（issue #60）＋逐邊表面分類（issue #63，地形補充包 V2）：要換樣子只改這一段。
 *   往上的牆＝深色外環（崖面一道、台地一階一階）；沒支撐的邊＝虛空（不給 open：往下到霧裡）；往下的崖＝低一層的外環／鏡頭那一側的架子；沒判定照決定 24–26。
 *   基準面（basePlane）：這一區的往下的崖只有 22 段、都不是「內外同一個低的面」，照預設 "down"（換成 "unresolved" 畫面幾乎一樣）。
 */
const PIVOT_RELIEF = {
  lip: 2.4, climb: 1.6, step: 0.8, drop: 2.2, shelf: 5,
  shelfMasses: { step: 2.8, size: [1.8, 3.4], top: [-0.15, -0.8], density: 0.75 }, // 鏡頭那一側的架子：頂端接近地板的方石塊
};
export const BASE_PLANE = "down";

/**
 * 虛空裡的方石柱（壓進地形）：沒支撐的邊（虛空）與非鏡頭那一側的低一層外環，離地板 3–14 單位，稀稀的（空隙要看得出來，補充包「空隙保留辨識」）；
 * 鏡頭那一側的頂端在地板以下，其他方向可以高過地板一點。避開開口環的石台。
 */
function voidSpires(m, room, ring) {
  const out = [], seed = Math.round(room.w * 17 + room.h * 5), step = 3.4;
  if (!m.field) return out;
  for (let gy = m.y0 + 2, j = 0; gy < m.y0 + (m.rows - 1) * m.cell - 2; gy += step, j++) for (let gx = m.x0 + 2, i = 0; gx < m.x0 + (m.cols - 1) * m.cell - 2; gx += step, i++) {
    const x = gx + (hash2(i, j, seed + 1) - 0.5) * step * 0.6, y = gy + (hash2(i, j, seed + 2) - 0.5) * step * 0.6, k = vertexAt(m, x, y);
    if (!inside(m, k) || m.walk[k] || m.dist[k] < 3 || m.dist[k] > 14 || hash2(i, j, seed + 3) > 0.42) continue;
    const cls = m.field.far[k] - 1;
    if (cls !== CLS.unsupported_edge && !(cls === CLS.downward_cliff && m.rise[k])) continue;
    if (ring.some((s) => Math.hypot(s.x - x, s.y - y) < 3.2)) continue;
    const h = hash2(i, j, seed + 4), w = 1.4 + hash2(i, j, seed + 5) * 1.6, d = 1.4 + hash2(i, j, seed + 6) * 1.6;
    out.push({ x, y, w, d, a: hash2(i, j, seed + 7) > 0.5 ? 0 : Math.PI / 2, top: m.rise[k] ? -1.2 + h * 2.6 : -0.4 - h * 1.1 });
  }
  return out;
}

/**
 * 量測地形（第六輪）的虛空方石柱：只在首領房（地板是網格的島、四周量不到地面＝整圈虛空，視覺包的岩塊都在地板下面一百單位以上）。
 * 量測地形給 stamps 的遮罩沒有逐邊分類（m.field），改成只看離地板多遠：離地板 5.5–14（終局島走道旁的平台邊與刻度柱在 3.4 以內，方石柱最寬半邊約 2，不碰）、每 3.4 單位一個候選留四成、
 * 避開開口環的石台；鏡頭那一側頂端在地板以下，其他方向可以高過地板一點（同 voidSpires）。起點房、門廊視覺包量到了真的地面，不放。
 */
function measuredSpires(m, room, ring) {
  const out = [], seed = Math.round(room.w * 17 + room.h * 5), step = 3.4, near = nearestIsland(m);
  const oneIsland = (s) => { // 整根柱子都靠同一座島（兩座島的地板高度差一百單位：跨過交界的柱子在另一邊會變成一道牆）
    const r = Math.hypot(s.w, s.d) / 2 + m.cell, at = near[vertexAt(m, s.x, s.y)];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, k = vertexAt(m, s.x + Math.cos(a) * r, s.y + Math.sin(a) * r); if (inside(m, k) && near[k] !== at) return false; }
    return true;
  };
  for (let gy = m.y0 + 2, j = 0; gy < m.y0 + (m.rows - 1) * m.cell - 2; gy += step, j++) for (let gx = m.x0 + 2, i = 0; gx < m.x0 + (m.cols - 1) * m.cell - 2; gx += step, i++) {
    const x = gx + (hash2(i, j, seed + 1) - 0.5) * step * 0.6, y = gy + (hash2(i, j, seed + 2) - 0.5) * step * 0.6, k = vertexAt(m, x, y);
    if (!inside(m, k) || m.walk[k] || m.dist[k] < 5.5 || m.dist[k] > 14 || hash2(i, j, seed + 3) > 0.42) continue;
    if (ring.some((s) => Math.hypot(s.x - x, s.y - y) < 3.2)) continue;
    const h = hash2(i, j, seed + 4), w = 1.4 + hash2(i, j, seed + 5) * 1.6, d = 1.4 + hash2(i, j, seed + 6) * 1.6;
    const s = { x, y, w, d, a: hash2(i, j, seed + 7) > 0.5 ? 0 : Math.PI / 2, top: m.rise[k] ? -1.2 + h * 2.6 : -0.25 - h * 0.6 }; // 鏡頭那一側的頂端比舊房間淺一點（−0.25～−0.85）：再深就被景深糊成一團
    if (oneIsland(s)) out.push(s);
  }
  return out;
}

/** 每個頂點最近的是哪一塊可走範圍（可走格連成一塊一塊編號，再一層一層往外擴；同 measured_terrain.js 的地板高度照最近的邊）。 */
function nearestIsland(m) {
  const N = m.cols * m.rows, C = m.cols, lab = new Int32Array(N).fill(-1), queue = new Int32Array(N), stack = new Int32Array(N);
  let qn = 0, id = 0;
  const visit = (i, push) => { // 四個鄰居（不配置陣列：一間房五萬多個頂點）
    const c = i % C;
    if (c > 0) push(i - 1); if (c < C - 1) push(i + 1); if (i >= C) push(i - C); if (i + C < N) push(i + C);
  };
  for (let s = 0; s < N; s++) {
    if (!m.walk[s] || lab[s] >= 0) continue;
    let sn = 0; lab[s] = id; stack[sn++] = s;
    const push = (j) => { if (m.walk[j] && lab[j] < 0) { lab[j] = id; stack[sn++] = j; } };
    while (sn) { const i = stack[--sn]; queue[qn++] = i; visit(i, push); }
    id++;
  }
  for (let q = 0; q < qn; q++) { const i = queue[q]; visit(i, (j) => { if (lab[j] < 0) { lab[j] = lab[i]; queue[qn++] = j; } }); }
  return lab;
}

function pivotRelief(room) {
  const objects = PLACEMENTS[room.specRoom?.slice(5)] ?? [];
  const placed = placedStamps(objects, stampOf);
  return {
    ...PIVOT_RELIEF, surfaces: surfacesOf(SURFACES, room), basePlane: BASE_PLANE,
    stamps: (m) => {
      const ring = ringSpots(room, m);
      const spires = !m.field && room.specRoom && room.layout?.ending ? measuredSpires(m, room, ring) : voidSpires(m, room, ring); // 量測地形的遮罩沒有 field（voidSpires 回傳空的）
      return [...placed, ...ring.map((s) => ({ x: s.x, y: s.y, ...RING_PLINTH, a: Math.atan2(s.y - arenaOf(room).cy, s.x - arenaOf(room).cx) + Math.PI / 2 })), ...spires,
        ...shelfMasses(m, { ...PIVOT_RELIEF.shelfMasses, seed: Math.round(room.w * 31 + room.h) })];
    },
  };
}

/** 石色（暗 → 亮）：規格 #282C47 → #505D7D 一帶，亮線 #9BABC1、淡金 #F4DDAB。 */
const STONE = [[18, 21, 40], [30, 35, 62], [42, 49, 80], [56, 65, 102], [74, 86, 124], [96, 110, 148]];
const LINE = [155, 171, 193], GOLD = [196, 178, 140];

/**
 * 地形貼圖（scene_theme.js 的 terrainPixel）：材質只有兩種——方形切石（外環的頂面、崖面、壓進地形的方石）與虛空。
 *   moss＝外環的頂面：暗的方形石板（16 像素一塊，每塊左上緣亮一點、右下緣暗，縫近黑；同心地每隔幾塊一塊亮一點的）；
 *   face＝崖面（世界座標：y＝0 是地板的高度）：大塊的切石（32×32、縫細），地板高度那一排是亮線（虛空的崖邊＝平台的外框，「亮線留在外框」），牆腳一排暗；
 *   rockface＝壓進地形的方石側面：同一種切石、塊小一點、偶爾一道淡金刻槽；rock＝方石的頂面：亮一點的方形石板；
 *   cliff＝虛空的底（近黑的靛色、零星星點）；deep＝更暗。
 */
function terrainPixel(T, kind, x, y) {
  if (kind.startsWith("m-")) return measuredPixel(kind, x, y);
  const fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "moss") return slabPixel(x, y, 0);
  if (kind === "rock") return slabPixel(x, y, 1);
  if (kind === "face") return ashlarPixel(x, y, 32, 0);
  if (kind === "rockface") return ashlarPixel(x, y, 16, 1);
  if (kind === "cliff") {
    if (hash2(x, y, 31) > 0.996) return hash2(x, y, 37) > 0.6 ? [190, 176, 140] : [130, 144, 170];
    const k = 0.8 + fine * 0.2;
    return [12 * k, 13 * k, 26 * k];
  }
  const k = 0.75 + fine * 0.2;
  return [10 * k, 11 * k, 20 * k];
}

/** 方形石板（64×64 重複）：16 像素一塊；縫近黑、左上緣亮一點、右下緣暗；塊的深淺照雜湊（偶爾一塊亮）。lift＝整體亮一階（方石的頂面）。 */
function slabPixel(x, y, lift) {
  const col = x >> 4, row = y >> 4, u = x & 15, v = y & 15, h = hash2(col, row, 17 + lift);
  const base = 2 + lift + (h > 0.86 ? 1 : 0);
  if (u === 0 || v === 0) return STONE[0];
  if (u === 1 || v === 1) return h > 0.86 && v === 1 ? LINE.map((c) => c * 0.55) : STONE[base + 1];
  if (u === 15 || v === 15) return STONE[Math.max(0, base - 1)];
  const n = hash2(x >> 1, y >> 1, 19 + lift);
  return n > 0.93 ? STONE[base + 1] : n < 0.06 ? STONE[Math.max(0, base - 1)] : STONE[base];
}

/** 切石的崖面（64×64 重複；x 沿著崖、y 往下，y＝0 是地板的高度）：size 像素一塊（每排錯開半塊）；地板高度那兩排是亮線、牆腳（y 62–63）暗；salt 1 偶爾一道淡金刻槽。 */
function ashlarPixel(x, y, size, salt) {
  if (y <= 1) return y === 0 ? LINE : LINE.map((c) => c * 0.62); // 平台的外框（虛空的崖邊就在地板的高度）
  if (y >= 62) return STONE[0];
  const row = Math.floor((y - 2) / size), off = (row & 1) * (size >> 1), col = Math.floor((x + off) / size) & 63, u = (x + off) % size, v = (y - 2) % size;
  const h = hash2(col, row, 23 + salt);
  if (u === 0 || v === 0) return STONE[0];
  if (v === 1 || u === 1) return STONE[h > 0.5 ? 4 : 3];
  if (salt === 1 && h > 0.8 && v === (size >> 1)) return GOLD;
  const n = hash2(x >> 1, y >> 1, 29 + salt), tone = h > 0.66 ? 3 : h > 0.25 ? 2 : 1;
  return n > 0.92 ? STONE[tone + 1] : n < 0.05 ? STONE[tone - 1] : STONE[tone];
}

// ───────────── 第六輪：量測地形的圖樣（three_measured.js 照 PIVOT_SCENE.measured 的 kind 名字要；舊房間的 relief 不用這幾種） ─────────────

/**
 * 一塊一塊不規則的石板（照 period 像素一圈接起來，每格 size 像素、中心抖動）：距離用「方的與菱形的混合」，板子是有直邊與斜角的多邊形（切石，不是圓的卵石）。
 * 回傳 { tone（這一塊的明暗 0–1）, edge（離縫多近：0＝縫上）, ux, uy（離中心的方向，算受光的斜邊）, id（這一塊的雜湊） }。
 */
function plateCell(x, y, size, salt, period = 64) { // period / size 要是整數（接得起來）
  const n = period / size, gx = Math.floor(x / size), gy = Math.floor(y / size);
  const dist = (dx, dy) => Math.max(Math.abs(dx), Math.abs(dy)) * 0.7 + (Math.abs(dx) + Math.abs(dy)) * 0.3;
  let d1 = 1e9, d2 = 1e9, best = null;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = gx + i, cy = gy + j, wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n;
    const px = (cx + 0.2 + hash2(wx, wy, salt) * 0.6) * size, py = (cy + 0.2 + hash2(wy, wx, salt + 1) * 0.6) * size;
    const d = dist(x + 0.5 - px, y + 0.5 - py);
    if (d < d1) { d2 = d1; d1 = d; best = { wx, wy, px, py }; } else if (d < d2) d2 = d;
  }
  return { tone: hash2(best.wx, best.wy, salt + 2), edge: d2 - d1, ux: (x + 0.5 - best.px) / size, uy: (y + 0.5 - best.py) / size, id: hash2(best.wy, best.wx, salt + 3) };
}

/**
 * 量測地形的五種圖樣（x、y＝圖樣裡的像素 0–63）。原本的方形石板（16 像素的方格、近黑的縫）鋪在量到的起伏上會像扭曲的方格紙，這幾種改成：
 *   m-rock＝岩塊（視覺包的岩石地標壓進來的，起點房、門廊幾乎整圈都是）的頂面：大塊不規則的切石板（約 21 像素：64 的三分之一）、縫是暗一階的石色（不是黑線）、左上斜邊受光、
 *          少數縫裡嵌一段暗的亮線、偶爾一點淡金；低對比，比地板暗。
 *   m-ground＝平緩的地面：同樣大小、更淡的石板，縫只有一點點。m-low＝低一層：同 m-ground 再暗一點。
 *   m-deep＝很深的地方（虛空的底）：近黑的靛色、一條一條淡淡的星雲、零星星點（灰藍與淡金）——看得出是往下很深的虛空，不是一片死黑。
 *   m-face＝45° 以上的坡、崖面（世界座標，64 像素＝4 單位一圈；第 0 排正好在地板高度下面）：一層一層的切石（每層 16 像素、塊寬不一、縫是暗一階的石色），
 *          每層上緣亮一排；第 0 排是暗一點的亮線（平台的崖邊在地板高度一條亮的外框，同舊房間的 face）。
 */
function measuredPixel(kind, x, y) {
  const fine = hash2(x >> 1, y >> 1, 501);
  if (kind === "m-rock") {
    const c = plateCell(x, y, 64 / 3, 503);
    if (c.edge < 1.1) return c.id > 0.86 && c.edge < 0.6 ? LINE.map((v) => v * 0.48) : STONE[1]; // 縫（少數嵌一段暗的亮線）
    let t = 2 + Math.floor(c.tone * 1.7); // 2–3（縫是 1：每一塊都看得出邊）
    if (c.edge < 2.4 && c.ux + c.uy < -0.08) t += 1; // 受光的左上斜邊
    else if (c.edge < 2.4 && c.ux + c.uy > 0.2) t -= 1; // 背光的右下斜邊
    if (hash2(x, y, 507) > 0.9975) return GOLD.map((v) => v * 0.75);
    if (fine > 0.95) t += 1; else if (fine < 0.04) t -= 1;
    return STONE[Math.max(1, Math.min(4, t))];
  }
  if (kind === "m-ground" || kind === "m-low") {
    const c = plateCell(x, y, 64 / 3, 511), m = kind === "m-low" ? 0.8 : 1;
    let t = 1 + Math.floor(c.tone * 1.8 + fine * 0.3); // 1–2
    if (c.edge < 0.9) t = 1;
    else if (c.edge < 2 && c.ux + c.uy < -0.1) t += 1;
    const s = STONE[Math.min(3, t)];
    return [s[0] * m, s[1] * m, s[2] * m];
  }
  if (kind === "m-deep") {
    if (hash2(x, y, 521) > 0.993) return hash2(x, y, 523) > 0.65 ? [170, 156, 124] : [112, 126, 156];
    const P = Math.PI / 32, band = Math.sin(x * P + 1) * Math.sin((y + x * 0.5) * P * 2 + 2) + 0.4 * Math.sin((y - x) * P + 3), k = 0.85 + fine * 0.15; // 一團一團的淡星雲（64 像素接得起來）
    return band > 0.55 ? [16 * k, 18 * k, 36 * k] : [11 * k, 12 * k, 25 * k];
  }
  if (kind === "m-face") {
    if (y === 0) return LINE.map((v) => v * 0.66); // 地板高度下面那一排：平台的外框（每 4 單位重複一次，太亮在起伏的岩丘上像等高線）
    if (y === 1) return STONE[4];
    const course = y >> 4, v = y & 15, off = Math.floor(hash2(course, 7, 531) * 16), w = 14 + Math.floor(hash2(course, 3, 533) * 12);
    const u = (x + off) % w, col = Math.floor((x + off) / w), h = hash2(col, course, 535);
    if (v === 0 || (u === 0 && h > 0.25)) return STONE[1]; // 縫：暗一階（不是黑線）
    const tone = h > 0.62 ? 3 : 2;
    if (v === 1) return STONE[tone + 1]; // 每層上緣受光
    if (v === 15) return STONE[tone - 1];
    return fine > 0.93 ? STONE[tone + 1] : fine < 0.05 ? STONE[tone - 1] : STONE[tone];
  }
  return STONE[1];
}

/** 草叢（地面小物）：石縫裡的藍灰細草，陽光下那一組帶淡金（舊畫面的主題沒給，照預設是暮穗林的綠草；只給新畫面）。 */
const TUFTS = [
  ["#181c30", "#262c48", "#3a4466"],
  ["#1a1a30", "#2a2a4a", "#424468"],
  ["#161e2c", "#233040", "#364a5e"],
  ["#3a3a4a", "#6e6a6a", "#b8a984"],
];

/** 光與霧：dof＝架子上的方石頂端接近地板，不糊（issue #60）。舊的手做房間（pivot_*）照這一組。 */
const LIGHT = { fog: { color: [0.08, 0.09, 0.2], max: 0.3, belowMax: 0.85 }, dof: { pitNear: 3, pitFar: 10 } };
/**
 * 量測地形的起點房、門廊：南邊往下的岩塊（0057 低到 −14）原本被 0.85 的近黑霧吃成鏡頭前一團一團的黑影；往下最多 0.6、霧偏藍一點，
 * 看得出往下一層一層的切石與深處的星雲。
 */
const MEASURED_LIGHT = { fog: { color: [0.09, 0.1, 0.22], max: 0.3, belowMax: 0.6 }, dof: { pitNear: 3, pitFar: 10 } };
/** 首領房（島＋終局島）：四周本來就是虛空，維持暗靛色；往下 0.75（方石柱往下沉進霧裡、虛空的星雲隱約看得到）。 */
const VOID_LIGHT = { fog: { color: [0.08, 0.09, 0.2], max: 0.3, belowMax: 0.75 }, dof: { pitNear: 3, pitFar: 10 } };

export const PIVOT_SCENE = {
  // 給人看的說明（演示頁 /demos/hd2d_zones/ 與截圖集讀；#62）
  // 量測擺件（第六輪 measured_props.js）的色盤：葉暗 → 亮、亮邊、樹皮、外框、花、岩、菇傘；painter＝視覺包的樹與灌木畫成切石柱幹＋多面晶冠、多面石叢（不是森林的圓樹冠，門廊 0055）；
  // landmarkTreeMax＝視覺包地標裡外框超過 24 單位的「樹」不放（門廊有幾個上百單位的整片網格）
  plants: Object.freeze({ leaf: ["#141729", "#1c2138", "#262c47", "#323a5c", "#505d7d", "#9babc1"], rim: ["#9babc1", "#cdd6e2"], bark: ["#1c1d26", "#2c2e3a", "#40434f", "#5a5d68", "#787b84"], outline: "#080912", flower: ["#9babc1", "#cdd6e2", "#505d7d"], rock: ["#1c2138", "#323a5c", "#505d7d", "#9babc1"], cap: ["#323a5c", "#505d7d", "#9babc1"], painter: paintPivotGrowth, landmarkTreeMax: 24 }),
  // 量測地形（three_measured.js）：45° 的坡也貼切石層（原本 52° 以上才貼，起點房、門廊的岩坡是扭曲的方格）；每種頂點用樞光庭自己的圖樣（m-…，舊房間的 relief 不變）
  measured: { faceNy: 0.8, kinds: { ground: "m-ground", rock: "m-rock", low: "m-low", deep: "m-deep", face: "m-face" }, deepBelow: 7 },
  about: {
    title: "樞光庭",
    text: "懸在虛空裡的同心石庭：不能走的邊緣照地形補充包長——往上是深色外環（方形石板的台地，崖面是大塊的切石），補充包「沒支撐的邊」是虛空：首領房的場地與終局島四周往下沉進暗靛的霧，只有幾根從虛空升起的方石柱；平台的崖邊在地板高度有一條亮線（亮線留在外框）。大石堆壓進地形變成 3D 的方石；立牌是直角石稜、折面石屏、帶淡金刻度的六角柱，材質只有石與虛空。",
    notes: [
      "原本的資料是村落庭園（石堆、樹籬、木箱、木屋），只拿位置與大小，換成樞光庭的樣子；平貼在地上的鋪石、浮在半空的拱頂不畫。",
      "首領房的場地與終局島四周照補充包全是「沒支撐的邊」，畫成虛空；開口環的環石立在從虛空升起的石台上，南邊（鏡頭那一側）是缺口＝規格的「開口環」。",
      "終局島的走道兩旁是一圈平台邊（補充包「同高不可走」），每 6 單位一對發淡金光的刻度柱站在上面。",
      "這一區自己不種植物（規格沒寫；材質只留石與虛空），門廊視覺包量到的植物照位置放、畫成石的樣子；石縫裡的細草是藍灰色。",
      "門廊的木屋不畫，改成門後一排折面石屏，門的兩旁再各一面；起點房的多面刻度柱帶淡金光。",
      "量測地形的房間（第六輪）：岩塊的頂面是大塊不規則的切石板（縫是暗一階的石色，不是方格與黑線）、45° 以上的坡是一層一層的切石；門廊視覺包的植物畫成切石柱幹＋多面晶冠、多面石叢；首領房四周的虛空裡照舊幾根方石柱，虛空的底有淡淡的星雲。",
    ],
  },
  plant(ctx) {
    const ter = ctx.terrain, room = ctx.room, from = ctx.trees.length;
    const objects = [...(PLACEMENTS[room.specRoom?.slice(5)] ?? []).filter((o) => !isHouse(o)), ...ringStones(ctx), ...endingPosts(ctx), ...porchFolds(ctx), ...porchFacade(ctx), ...holes(ctx)];
    const placed = placeObjects(ctx, objects, (o) => (o.k === "ringStone" ? RINGS[o.v] : o.k === "post" ? ENDING_POST : o.k === "porchFold" ? FOLD : o.k === "facade" ? FACADE : o.k === "hole" ? HOLE : look(o)));
    dropUnfit(ctx, from, { skip: (b, k) => ter.surf?.[k] === SURF.FOG && !ter.mat[k], rim: 1.6 }); // 虛空裡沒有地（環石站在壓進地形的石台上不算）
    const marks = landmarkCards(ctx, { pivotPillar: POST_LIGHT }); // 房間的碰撞障礙（起點房的多面刻度柱，淡金光）
    const taken = (x, y, half) => placed.avoid(x, y, half) || marks.avoid(x, y, half);
    const distAt = (x, y) => ter.dist[vertexAt(ter, x, y)] ?? 0;
    const bare = (x, y) => { const k = vertexAt(ter, x, y); return ter.mat?.[k] === 1 || ter.surf?.[k] === SURF.FOG || ter.surf?.[k] === SURF.FLOOR_LOW; };
    fillScenery(ctx, FILL_NEAR, { avoid: (x, y, half) => distAt(x, y) > NEAR_DIST || bare(x, y) || hash2(Math.round(x * 2), Math.round(y * 2), 457) > 0.55 || taken(x, y, half), pit: false });
  },
  terrainPixel,
  relief: pivotRelief,
  clutter: { tufts: TUFTS },
  ambient: { rays: false }, // 陽光的光柱在樞光庭是一條灰色半透明的帶子（0057 右上）：新畫面不放（審查修正 R9 #11）
  light: (room) => (!room.specRoom ? LIGHT : room.layout?.ending ? VOID_LIGHT : MEASURED_LIGHT),
  snapshot: { room: "room.spec_0055", seed: 4145 }, // 門廊（房間池裡唯一一間 combat；樞光庭頁面的「第一間戰鬥房＝快照」）
};
