// HD-2D 的量測地形（第六輪，全房間視覺包）：照原生地形高度＋靜態地標的高度長地形，不再用「邊緣往上／往下」的推論（docs/HD2D.md 決定 36）。純資料，node 裡可以跑。
// 呼叫者：scenery.js（這間房有視覺資料時，取代 terrain.js 的 buildTerrain）；回傳的欄位同 buildTerrain，three_scenery.js 照 measured＝true 用平滑的著色。
// 規則：可走格是平的（模擬的地板，高度 0）；外面＝量到的高度 − 附近邊界的導航高度，往外一小段平順接上；沒資料的地方＝低一點的不明地面（不補成深坑或牆）；鏡頭那一側壓在視線下面。

import { terrainGrid, losCap, shadeOf } from "./terrain.js";
import { obstacleProps } from "../ground_plan.js";
import { surfaceField } from "./surface_field.js";
import { CLS } from "./surface_codec.js";
import { hash2 } from "../pixel.js";
import { sceneOf } from "./scene_theme.js";

/** 可走格外面這麼近（單位）以內是平的（畫出來的地板），再到 BLEND_TO 平順接上量到的高度。 */
const FLAT_TO = 0.3, BLEND_TO = 1.1;
/** 離地板每遠 1 單位最多高幾單位（地板旁邊的唇；之後照量到的）。 */
const LIP = 1.0;
/** 被地板包住的障礙在地形裡最高多高（單位）。 */
const ENCLOSED_MAX = 0.35;
/** 沒資料的地方比地板低多少（單位）。 */
const UNKNOWN_DROP = -1.6;
/** 往下最深畫到這裡（單位；更深的交給霧）。 */
const DEEPEST = -14;
/** 地標的底比地板高這麼多（單位）＝天花板或遠景，不壓。 */
const TALL = 12;
/** 地標的外框比這個大（單位）＝背景的大平面或整片網格（外框只是包絡，裡面多半是空的，例：寂鐘原 0140），不壓進地形。 */
const HUGE = 24;
/** 地標的外框比這個小＝小東西（交給立牌，不壓進地形）。 */
const TINY = 0.6;
/** 壓進地形的地標種類（規格包的家族提示）。 */
const STAMP_KINDS = new Set(["rock", "wall", "floor", "structure"]);
/** 頂點的樣子（three_scenery.js 的貼圖）：地板、地面（平緩的土坡）、岩面（地標壓進來的或很陡）、低處（比地板低很多）。 */
export const MSURF = Object.freeze({ FLOOR: 0, GROUND: 1, ROCK: 2, LOW: 3, LAKE: 4 }); // LAKE＝網格冰湖的湖面（只有區域主題給 measured.meshLake 才有）

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * room＝world.room（有 grid 的原版房間）；vis＝visual_data.js 的 visualOf 回傳。
 * 回傳 buildTerrain 的欄位（cell、x0、y0、cols、rows、heights、shade、walk、rise、enclosed、dist、heightAt）再加：
 *   measured: true；msurf（每個頂點的樣子，MSURF）；navRef（每個頂點的參考地板高度，來源世界的 Y）；raw（量到的高度＋地標，來源世界的 Y，沒資料＝NaN）；cap（視線上限）；
 *   mat（1＝地標壓進來的岩塊；同 relief 的 mat，給既有的樹與草叢規則用）；low（1＝低處）。
 */
export function buildMeasuredTerrain(room, vis, { stamps = [], surfaces = null, basePlane } = {}) {
  const G = terrainGrid(room), { cell, cols, rows, x0, y0, N, walk, dist, cone } = G;
  const navRef = navReference(G, vis, room);
  const raw = new Float32Array(N).fill(NaN), mat = new Uint8Array(N);
  // 地形欄位跟地板對不上（地板是另一層網格，例：樞光庭 0054 的島、地形在底下很遠）：不用地形，只用靠近地板高度的地標（DATA_CONTRACT「主框原生 heightFields 不能直接當成這塊 mesh 島的地板」）
  const fieldFits = fieldMatchesFloor(G, vis, navRef);
  if (fieldFits) for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) raw[r * cols + c] = vis.heightAt(x0 + c * cell, y0 + r * cell);
  stampLandmarks(G, vis.landmarks, raw, mat, navRef);
  // 沒資料的地方（地形的洞、欄位外）：不是深坑、也不是牆——地形配得上地板＝低一點的「不明地面」（暗、交給霧，記成待確認）；配不上＝島外的虛空
  for (let i = 0; i < N; i++) if (raw[i] !== raw[i]) raw[i] = navRef[i] + (fieldFits ? UNKNOWN_DROP : DEEPEST);
  if (!fieldFits && surfaces) flatBand(G, surfaces, basePlane, raw, navRef); // 地板是網格的房間（終局島…）：視覺包量不到地板旁邊的平台邊，照地形補充包 V2 的「同高不可走」那一圈補成地板高度
  const lake = fieldFits ? null : meshLake(G, vis, navRef, raw, mat, sceneOf(room.theme).measured?.meshLake); // 選用：地板是結冰湖面的網格（霜燧峰 0095–0097）；沒給＝null，跟以前一樣
  stampPlaced(G, placedRocks(stamps, G), raw, mat, navRef); // 區域主題壓進地形的大石與石台（規格包的碰撞物件，第五輪決定 27）：視覺包的大岩多是合併過的網格（外框很大、不能用），照舊從擺放資料壓

  const heights = new Float32Array(N), cap = new Float32Array(N), low = new Uint8Array(N), msurf = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    cap[i] = losCap(cone[i]);
    if (walk[i]) continue;
    let h = raw[i] - navRef[i];
    if (!(h === h)) h = 0;
    h = Math.max(DEEPEST, h) * smooth(FLAT_TO, BLEND_TO, dist[i]);
    cap[i] = Math.min(cap[i], Math.max(0, dist[i] - FLAT_TO) * LIP); // 地板旁邊往上最陡 45°：畫面邊上的可走點看鏡頭是斜的，緊貼地板的直立牆會擋住它
    if (G.enclosed[i]) cap[i] = Math.min(cap[i], ENCLOSED_MAX); // 被地板包住的障礙（柱、岩）：地形只留矮矮的底，本體是立牌（room_obstacles.js，擋到英雄會淡出；地形不會淡）
    if (h > cap[i]) h = cap[i]; // 鏡頭那一側：不擋地板（畫面這一層切掉，記在 docs/hd2d/V1_MEASURED.md）
    heights[i] = h;
  }
  flattenObstacles(heights, room, G); // 房間自己的障礙物（碰撞的樹、岩、柱）腳下是地板高度：立牌站在上面（room_obstacles.js）
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (walk[i] || dist[i] <= FLAT_TO) { msurf[i] = MSURF.FLOOR; continue; }
    if (lake?.[i] && !mat[i]) { msurf[i] = MSURF.LAKE; continue; }
    const hx = (heights[r * cols + Math.min(cols - 1, c + 1)] - heights[r * cols + Math.max(0, c - 1)]) / (2 * cell);
    const hy = (heights[Math.min(rows - 1, r + 1) * cols + c] - heights[Math.max(0, r - 1) * cols + c]) / (2 * cell);
    const steep = Math.hypot(hx, hy) > 1.25; // 約 51° 以上
    if (heights[i] < -1.2) { low[i] = 1; msurf[i] = steep || mat[i] ? MSURF.ROCK : MSURF.LOW; }
    else msurf[i] = mat[i] || steep ? MSURF.ROCK : MSURF.GROUND;
  }
  const shade = shadeOf(heights, cols, rows, cell);
  function heightAt(x, y) {
    const fx = Math.min(cols - 1, Math.max(0, (x - x0) / cell)), fy = Math.min(rows - 1, Math.max(0, (y - y0) / cell));
    const c0 = Math.min(cols - 2, Math.floor(fx)), r0 = Math.min(rows - 2, Math.floor(fy)), tx = fx - c0, ty = fy - r0;
    const at = (c, r) => heights[r * cols + c];
    return (at(c0, r0) * (1 - tx) + at(c0 + 1, r0) * tx) * (1 - ty) + (at(c0, r0 + 1) * (1 - tx) + at(c0 + 1, r0 + 1) * tx) * ty;
  }
  return { cell, x0, y0, cols, rows, heights, shade, walk, rise: G.rise, enclosed: G.enclosed, dist, heightAt, measured: true, fieldFits, msurf, navRef, raw, cap, mat, low };
}

/**
 * 每個頂點的參考地板高度：最近的邊界那一段的導航高度（多層的房間各自用自己附近的；不用全房間一個數）。
 * 沒有邊界資料＝可走格量到的高度的中位數；再沒有＝0。
 */
function navReference({ cols, rows, cell, x0, y0, N }, vis, room) {
  const ref = new Float32Array(N).fill(NaN), queue = [];
  for (const e of vis.edges) {
    const c = Math.round((e.x - x0) / cell), r = Math.round((e.y - y0) / cell);
    if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
    const i = r * cols + c;
    if (ref[i] !== ref[i]) { ref[i] = e.nav; queue.push(i); }
  }
  if (!queue.length) { ref.fill(medianWalkHeight(vis, room)); return ref; }
  for (let q = 0; q < queue.length; q++) { // 一層一層往外（最近的邊界）
    const i = queue[q], c = i % cols;
    for (const j of [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, i - cols, i + cols]) if (j >= 0 && j < N && ref[j] !== ref[j]) { ref[j] = ref[i]; queue.push(j); }
  }
  return ref;
}

function medianWalkHeight(vis, room) {
  const g = room.grid, hs = [];
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) if (g.walk[r * g.cols + c]) { const h = vis.heightAt((c + 0.5) * g.cell, (r + 0.5) * g.cell); if (h === h) hs.push(h); }
  hs.sort((a, b) => a - b);
  return hs.length ? hs[hs.length >> 1] : 0;
}

/**
 * 靜態地標壓進地形（岩塊、牆、地板網格、結構）：外框裡照圓角的方形往中間升到它的頂（外框不是精確的形狀，邊緣收圓、不是方塊）。
 * 太大的（背景的大平面）、太小的（交給立牌）、樹（交給立牌）、沒分類的不壓。只取比原本的地形高的那部分。
 */
function stampLandmarks({ cols, rows, cell, x0, y0 }, landmarks, raw, mat, navRef) {
  for (const l of landmarks) {
    if (l.f || !STAMP_KINDS.has(l.k)) continue; // 不是主框的座標（終局島另一個框）、樹、沒分類的（unknown、decor：規格說不能憑外框生成山壁）：不壓
    const [ax, ay, bx, by, lo, hi] = l.b, w = bx - ax, d = by - ay;
    if (Math.max(w, d) > HUGE || Math.max(w, d, hi - lo) < TINY) continue;
    const cx = (ax + bx) / 2, cy = (ay + by) / 2, hx = w / 2, hy = d / 2;
    const c0 = Math.max(0, Math.floor((ax - x0) / cell)), c1 = Math.min(cols - 1, Math.ceil((bx - x0) / cell));
    const r0 = Math.max(0, Math.floor((ay - y0) / cell)), r1 = Math.min(rows - 1, Math.ceil((by - y0) / cell));
    const thin = hi - lo < 0.4; // 地板一類的薄網格：整片同高
    const ref = navRef[Math.min(rows - 1, Math.max(0, Math.round((cy - y0) / cell))) * cols + Math.min(cols - 1, Math.max(0, Math.round((cx - x0) / cell)))];
    if (hi < ref + DEEPEST || lo > ref + TALL) continue; // 整個在地板很下面（底下另一層）或很上面（天花板、遠景）：不壓
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const u = Math.abs((x0 + c * cell - cx) / Math.max(0.25, hx)), v = Math.abs((y0 + r * cell - cy) / Math.max(0.25, hy));
      const q = Math.pow(u ** 4 + v ** 4, 0.25); // 圓角方形的「半徑」：0 中心、1 外框
      if (q >= 1) continue;
      const top = thin ? hi : lo + (hi - lo) * (1 - smooth(0.55, 1, q));
      const i = r * cols + c;
      if (!(raw[i] >= top)) { raw[i] = top; if (!thin) mat[i] = 1; }
    }
  }
}

/**
 * 區域主題的 measured.meshLake（選用，單位）：地板是另一層網格、底下的地形是湖底（霜燧峰冰原 0095–0097：冰面網格在 11.5、湖底在 0、岸邊高到 18）——
 * 從可走格往外、地形比地板低（湖底）連成一片的地方＝湖面（比地板低 meshLake，地標壓進來的岩塊照舊）；其他地方照量到的地形（岸上的樹站在岸上，不是掉進虛空）。
 * 沒給＝null（照舊：只用地標，其他是虛空）。
 */
function meshLake({ cols, rows, cell, x0, y0, N, walk }, vis, navRef, raw, mat, depth) {
  if (depth === undefined) return null;
  const navs = vis.edges.map((e) => e.nav).sort((p, q) => p - q), level = navs[navs.length >> 1]; // 冰面一個高度（邊的導航高度的中位數）：少數幾條邊量到湖底（導航高度 0），照它算岸會高出 11 單位
  for (let i = 0; i < N; i++) if (navRef[i] < level - 3) navRef[i] = level;
  const lake = new Uint8Array(N), field = new Float32Array(N), queue = [];
  const R = Math.ceil(4 / cell); // 視覺包的植物長在比冰面低很多的地方＝那裡是湖外的低地、不是冰下（0095 東北角的樹林）：植物 4 單位以內不算湖
  for (const p of vis.instances) {
    if (!(p.base < level - 2)) continue;
    const pc = Math.round((p.x - x0) / cell), pr = Math.round((p.y - y0) / cell);
    for (let r = Math.max(0, pr - R); r <= Math.min(rows - 1, pr + R); r++) for (let c = Math.max(0, pc - R); c <= Math.min(cols - 1, pc + R); c++) if ((r - pr) ** 2 + (c - pc) ** 2 <= R * R) lake[r * cols + c] = 2;
  }
  for (let i = 0; i < N; i++) {
    field[i] = vis.heightAt(x0 + (i % cols) * cell, y0 + Math.floor(i / cols) * cell);
    if (walk[i]) { lake[i] = 1; queue.push(i); }
  }
  for (let q = 0; q < queue.length; q++) { // 從地板往外，湖底（比冰面低，可以越過高一點點的湖岸）連在一起的那一片
    const i = queue[q], c = i % cols;
    for (const j of [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, i - cols, i + cols]) if (j >= 0 && j < N && !lake[j] && field[j] < navRef[j] + 0.5) { lake[j] = 1; queue.push(j); }
  }
  for (let i = 0; i < N; i++) {
    if (lake[i] === 2 || (lake[i] && !walk[i] && !(field[i] < navRef[i]))) lake[i] = 0; // 植物旁邊、比冰面高的岸邊是陸地（岸邊的草與樹站在上面）
    if (walk[i] || mat[i]) continue;
    if (lake[i]) raw[i] = navRef[i] - depth;
    else if (field[i] === field[i]) raw[i] = Math.max(field[i], raw[i] === raw[i] ? raw[i] : -Infinity);
  }
  return lake;
}

/** 地形欄位在可走格量到的高度跟導航高度差不多（中位數差 ≤ 3 單位）＝地板就在地形上；不然地板是另一層網格。 */
function fieldMatchesFloor({ cols, rows, cell, x0, y0, walk }, vis, navRef) {
  const d = [];
  for (let r = 0; r < rows; r += 2) for (let c = 0; c < cols; c += 2) {
    const i = r * cols + c;
    if (!walk[i]) continue;
    const h = vis.heightAt(x0 + c * cell, y0 + r * cell);
    d.push(h === h ? Math.abs(h - navRef[i]) : 99);
  }
  d.sort((a, b) => a - b);
  return d.length > 0 && d[d.length >> 1] <= 3;
}

/** 被地板包住的房間障礙物（碰撞的圓或矩形，外擴半格）底下的頂點壓回地板高度。只動被包住的（enclosed）頂點：房間邊上的障礙物照量到的地形。 */
function flattenObstacles(heights, room, G) {
  const { cell, cols, rows, x0, y0, enclosed } = G;
  for (const p of obstacleProps(room)) {
    const ax = p.circle ? p.x - p.r : p.x, ay = p.circle ? p.y - p.r : p.y, bx = p.circle ? p.x + p.r : p.x + p.w, by = p.circle ? p.y + p.r : p.y + p.h;
    for (let r = Math.max(0, Math.floor((ay - 0.5 - y0) / cell)); r <= Math.min(rows - 1, Math.ceil((by + 0.5 - y0) / cell)); r++)
      for (let c = Math.max(0, Math.floor((ax - 0.5 - x0) / cell)); c <= Math.min(cols - 1, Math.ceil((bx + 0.5 - x0) / cell)); c++) {
        const i = r * cols + c, x = x0 + c * cell, y = y0 + r * cell;
        if (!enclosed[i]) continue;
        const inside = p.circle ? Math.hypot(x - p.x, y - p.y) <= p.r + 0.5 : x >= ax - 0.5 && x <= bx + 0.5 && y >= ay - 0.5 && y <= by + 0.5;
        if (inside) heights[i] = 0;
      }
  }
}

/**
 * 區域主題的大石（relief.stamps：{ x, y, w, d, a, h }，h＝比腳下高多少）壓進量測的高度：圓角的粗塊（頂面平、往外一圈斜下來，不是舊做法的三階），邊緣抖一點。
 * 腳下＝那一點的高度（沒資料的地方已經補成不明地面或虛空）。只往上壓（不挖洞）。
 */
/** relief.stamps（陣列，或 (遮罩) → 陣列，同 terrain.js）裡規格擺放的大石與石台；架子上的岩塊（shelf，第五輪決定 25 的鏡頭那一側架子）不要。 */
function placedRocks(stamps, G) {
  const { cols, rows, cell, x0, y0, walk, dist, rise, enclosed, cone } = G;
  const list = typeof stamps === "function" ? stamps({ cols, rows, cell, x0, y0, walk, dist, rise, enclosed, cap: cone.map(losCap) }) : stamps;
  return (list ?? []).filter((s) => !s.shelf);
}

function stampPlaced({ cols, rows, cell, x0, y0, walk }, stamps, raw, mat, navRef) {
  for (const s of stamps) {
    const cc = Math.round((s.x - x0) / cell), cr = Math.round((s.y - y0) / cell);
    if (cc < 0 || cr < 0 || cc >= cols || cr >= rows) continue;
    const ci = cr * cols + cc, base = raw[ci], top = s.top != null ? navRef[ci] + s.top : base + (s.h ?? 2); // top＝跟地板比的絕對高度（石台、虛空的方石柱）
    const ca = Math.cos(s.a ?? 0), sa = Math.sin(s.a ?? 0), hw = Math.max(0.25, s.w / 2), hd = Math.max(0.25, s.d / 2), ext = Math.hypot(hw, hd) + cell;
    const seed = Math.round(s.x * 7 + s.y * 13);
    for (let r = Math.max(0, Math.floor((s.y - ext - y0) / cell)); r <= Math.min(rows - 1, Math.ceil((s.y + ext - y0) / cell)); r++)
      for (let c = Math.max(0, Math.floor((s.x - ext - x0) / cell)); c <= Math.min(cols - 1, Math.ceil((s.x + ext - x0) / cell)); c++) {
        const i = r * cols + c;
        if (walk[i]) continue;
        const dx = x0 + c * cell - s.x, dy = y0 + r * cell - s.y;
        const u = (dx * ca + dy * sa) / hw, v = (-dx * sa + dy * ca) / hd;
        const q = Math.cbrt(Math.abs(u) ** 3 + Math.abs(v) ** 3) + (hash2(c >> 1, r >> 1, seed) - 0.5) * 0.2;
        if (q >= 1) continue;
        const h = base + (top - base) * (1 - smooth(0.6, 1, q));
        if (!(raw[i] >= h)) { raw[i] = h; mat[i] = 1; }
      }
  }
}

/** 補充包的「同高不可走／低障礙」那一圈（離邊 BAND_W 以內、比任何決定遠處的邊都近，同 terrain_relief.js classLook）→ 地板高度。 */
const BAND_W = 2.4;
function flatBand(G, surfaces, basePlane, raw, navRef) {
  const { cols, rows, cell, walk, pad, N } = G;
  const f = surfaceField({ cols, rows, cell, walk }, surfaces, pad, { basePlane });
  for (let i = 0; i < N; i++) {
    if (walk[i] || !f.band[i] || f.bandD[i] > BAND_W || f.bandD[i] > f.farD[i]) continue;
    const cls = f.band[i] - 1;
    if (cls === CLS.flat_nonwalkable || cls === CLS.low_obstacle) raw[i] = Math.max(raw[i], navRef[i]);
  }
}
