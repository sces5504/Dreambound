// 寂鐘原（Zone_Despair，區域檔名 hushbell，主題 "despair"）的 HD-2D 場景主題（issue #44；2026-12-09 照 #60／#63 的新做法重做）：灰燼荒原上的碎石台、斷牆與粗岩。
// 呼叫者：zone_despair.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md、施工筆記 docs/hd2d/R7_HUSHBELL.md。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「src/render/zone_packs/zone_despair_scene.js」。

import { hash2, createVisualRng } from "../pixel.js";
import { placeObjects, extents, onFloor, dropUnfit, nearSlope } from "../hd2d/placed.js";
import { fillScenery } from "../hd2d/scenery_fill.js";
import { PITCH } from "../hd2d/camera.js";
import { MATS } from "../hd2d/structures.js";
import { placedStamps, shelfMasses, surfacesOf, stampRule, splitBig, vertexAt } from "../hd2d/relief_kit.js";
import { SURF } from "../hd2d/surface_field.js";
import { CLS } from "../hd2d/surface_codec.js";
import {
  paintAshBoulder, paintShard, paintRuinColumn, paintArch, paintSpire, paintBramble, paintAshenTree, paintAshShrub, paintAshChip, paintAshGrowth,
} from "./zone_despair_scene_sprites.js";
import { paintGreatBell, paintBellFrame, paintBanner } from "./zone_despair_props.js";
import PLACEMENTS from "../../content/scene_placements/hushbell.js";
import SURFACES from "../../content/scene_surfaces/hushbell.js";

/** 底部離地板超過這個高度的物件＝浮在頭上的牆段（廢墟的上半截）：不畫。 */
export const FLOATING_B = 1.5;
/** 土坡離地板多遠以外是「遠的」補滿：只留 FAR_KEEP 的比例（寂鐘原的房間最大到 121×102）。 */
export const FAR_DIST = 8;
const FAR_KEEP = 0.4;
/** 不畫的名字：平的網（高 0）、埋在地下的藤（碰撞物在地板下十幾單位）、碎磚（太小）、13×18 的塔頂（一整塊蓋住房間的一角）。 */
const SKIP = /Webs|Liana|Brick|Tower/;

// ---------------------------------------------------------------- 壓進地形的大石、3D 石塊構件

/** 壓進地形的大石：Rock8A、ShattRocks、SlicedRocksGath_M1（長邊 ≥ 3、高 ≥ 0.8；小的一堆壓進去從上面看是一片碎）；高出所在地形 1.2–5。小的照舊是立牌。 */
export const stampOf = stampRule({ match: (o) => /^(Rock8A|ShattRocks|SlicedRocksGath_M)/.test(o.n), long: 3, high: 0.8, maxB: FLOATING_B, clamp: [1.2, 5] });

/** 畫成 3D 石塊構件的規格物件：矮石牆、碎牆、斷口、破碎石台、碎地板。 */
export const ruinKind = (o) => (o.b > FLOATING_B || o.h < 0.3 ? null
  : /^Stone_Wall/.test(o.n) ? "lowWall"
    : /^(Broken_Wall|Broken_Entrance)/.test(o.n) ? "ruinWall"
      : /^Base_Floor_Broken/.test(o.n) ? "floorSlab"
        : /^Base_Broken/.test(o.n) ? "plinth" : null);

/** 局部座標 (u 沿朝向 a、v 垂直) → 世界。 */
const at = (o, a, u, v) => ({ x: o.x + u * Math.cos(a) - v * Math.sin(a), y: o.y + u * Math.sin(a) + v * Math.cos(a) });

/**
 * 一塊方石（中心 c、長 w、寬 d、朝向 a、高出地面 h）→ 構件的方塊（推進 out）：底埋進最低的地面一點、頂＝最高的地面＋h，再壓在視線上限以下（地形不淡出、構件也不淡出：靠它保證角色看得到）；
 * 鏡頭那一側頂端一律在地板以下；落在空洞裡、被地形埋住的不放。佔地碰到可走格（貼著地板的牆腳、碎地板）就縮小、往離開地板的方向挪一點再試兩次，
 * 不然地板邊留一個缺口（舊做法的坑：E5_HUSHBELL.md）。回傳放了沒有。
 */
function stoneBlock(ter, out, c, w, d, a, h, mat = MATS.stone) {
  if (tryBlock(ter, out, c, w, d, a, h, mat)) return true;
  const g = (dx, dy) => ter.dist[vertexAt(ter, c.x + dx, c.y + dy)] ?? 0;
  let ux = g(0.5, 0) - g(-0.5, 0), uy = g(0, 0.5) - g(0, -0.5);
  const len = Math.hypot(ux, uy);
  if (!len) return false;
  ux /= len; uy /= len;
  for (const [k, s] of [[0.7, 0.35], [0.5, 0.65]]) if (tryBlock(ter, out, { x: c.x + ux * s, y: c.y + uy * s }, w * k, d * k, a, h, mat)) return true;
  return false;
}

function tryBlock(ter, out, c, w, d, a, h, mat) {
  const pts = [[0, 0], [-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([u, v]) => at(c, a, u * w, v * d));
  let gMin = Infinity, gMax = -Infinity, cap = Infinity;
  for (const p of pts) {
    const k = vertexAt(ter, p.x, p.y);
    if (k < 0 || k >= ter.heights.length || ter.walk[k]) return false;
    if (ter.surf?.[k] === SURF.FOG && ter.dist[k] > 2) return false;
    const g = ter.heightAt(p.x, p.y);
    gMin = Math.min(gMin, g); gMax = Math.max(gMax, g); cap = Math.min(cap, ter.cap ? ter.cap[k] : Infinity);
  }
  let z1 = Math.min(gMax + h, cap);
  if (!ter.rise[vertexAt(ter, c.x, c.y)]) z1 = Math.min(z1, -0.12);
  if (z1 - gMin < 0.3) return false; // 至少露出最低那一角 0.3（靠著土坡的牆腳，上坡那一邊可以埋進去）
  out.push({ x: c.x, y: c.y, w, d, a, z0: gMin - 0.25, z1, mat });
  return true;
}

/**
 * 規格的牆、石台、碎地板 → 方塊（純資料，ctx.structures）：
 *   矮石牆：沿長邊切成約 1.3 單位的幾段（高 0.8–1.5、偶爾缺一段）；碎牆：約 0.9 單位一段、高低參差（兩頭低、中間偶爾一道斷口）、最高 3.2；
 *   破碎石台：三層往上縮（總高 1.4–2.6）、最上層四塊缺一塊；碎地板：一塊塊 1.2 單位的鋪石、高低不一、缺幾塊。
 * 回傳放了的物件（補滿避開它們的佔地）。
 */
function ruinBlocks(ter, objects, out) {
  const used = [];
  for (const o of objects) {
    const kind = ruinKind(o);
    if (!kind) continue;
    const long = o.w >= o.d, L = long ? o.w : o.d, T = long ? o.d : o.w, a = long ? o.a : o.a + Math.PI / 2;
    const seed = Math.round(o.x * 13 + o.y * 7);
    const n0 = out.length;
    if (kind === "lowWall" || kind === "ruinWall") {
      const wall = kind === "lowWall", seg = wall ? 1.4 : 1.15, n = Math.max(1, Math.round(L / seg)), t = Math.min(wall ? 0.9 : 1.1, Math.max(0.55, T));
      const H = wall ? Math.min(1.5, Math.max(0.8, o.h)) : Math.min(3.2, Math.max(1.2, o.h));
      for (let i = 0; i < n; i++) {
        const r = hash2(i, seed, 211);
        if (n >= 3 && r < (wall ? 0.12 : 0.1)) continue; // 缺一段
        const u = -L / 2 + (i + 0.5) * (L / n), edge = Math.min(i + 0.5, n - i - 0.5) / (n / 2); // 0＝兩頭、1＝中間
        const h = wall ? H * (0.72 + r * 0.28) : H * (0.35 + 0.65 * Math.min(1, edge * 1.4) * (0.55 + r * 0.45));
        stoneBlock(ter, out, at(o, a, u, 0), (L / n) * (wall ? 0.97 : 0.94), t * (0.9 + hash2(i, seed, 212) * 0.2), a, h);
      }
    } else if (kind === "plinth") {
      const H = Math.min(2.6, Math.max(1.4, o.h * 0.55)), tiers = 3, skip = Math.floor(hash2(seed, 1, 213) * 4);
      let base = 0;
      for (let s = 0; s < tiers; s++) {
        const k = 1 - s * 0.18, th = (H / tiers) * (s === tiers - 1 ? 1.1 : 0.95);
        if (s < tiers - 1) stoneBlock(ter, out, o, L * k, T * k, a, base + th);
        else for (let q = 0; q < 4; q++) { // 最上層四塊、缺一塊
          if (q === skip) continue;
          const qu = (q % 2 ? 0.25 : -0.25) * L * k, qv = (q < 2 ? -0.25 : 0.25) * T * k;
          stoneBlock(ter, out, at(o, a, qu, qv), L * k * 0.48, T * k * 0.48, a, base + th * (0.75 + hash2(q, seed, 214) * 0.25));
        }
        base += th;
      }
    } else { // floorSlab
      const nu = Math.max(1, Math.round(L / 1.2)), nv = Math.max(1, Math.round(T / 1.2));
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const r = hash2(i + j * 7, seed, 215);
        if (r < 0.2) continue;
        stoneBlock(ter, out, at(o, a, -L / 2 + (i + 0.5) * (L / nu), -T / 2 + (j + 0.5) * (T / nv)), (L / nu) * 0.92, (T / nv) * 0.92, a, 0.2 + r * 0.35);
      }
    }
    if (out.length > n0) used.push(o);
  }
  return used;
}

/** (x, y) 在 objs 任一個的佔地裡嗎（含 margin＋半個立牌寬的一部分）。 */
const footprintAvoid = (objs) => (x, y, half = 0) => objs.some((o) => {
  const ux = Math.cos(o.a), uy = Math.sin(o.a), dx = x - o.x, dy = y - o.y, m = half * 0.6 + 0.4;
  return Math.abs(dx * ux + dy * uy) <= o.w / 2 + m && Math.abs(-dx * uy + dy * ux) <= o.d / 2 + m;
});

// ---------------------------------------------------------------- 照擺放資料放的立牌

// 畫法（placed.js 的 look）：大小的範圍收窄、變體 2 種，格才不會多（全區要放得進一頁貼圖集）
const ROCK = { kind: "rock", key: "despair|rock", paint: paintAshBoulder, variants: 2, maxPiece: 2.5, minW: 1, maxW: 2.5, minH: 0.8, maxH: 2.4, top: 0.4 };
const SHARD = { kind: "shard", key: "despair|shard", paint: paintShard, variants: 2, maxPiece: 3.5, minW: 1.5, maxW: 3.5, minH: 1.5, maxH: 4, top: 0.2 };
const COLUMN = { kind: "column", key: "despair|column", paint: paintRuinColumn, variants: 2, minW: 1, maxW: 1.5, minH: 2, maxH: 5, top: 0.12, center: true };
const ARCH = { kind: "arch", key: "despair|arch", paint: (w, h, v) => paintArch(w, h, v), variants: 2, maxPiece: 4, minW: 2, maxW: 3.5, minH: 2.5, maxH: 4, top: 0.1 };
const TALL_ARCH = { kind: "arch", key: "despair|tallarch", paint: (w, h, v) => paintArch(w, h, v, true), variants: 2, maxPiece: 4, minW: 2.5, maxW: 4, minH: 4.5, maxH: 6, top: 0.1, center: true };
const SPIRE = { kind: "spire", key: "despair|spire", paint: paintSpire, variants: 2, minW: 1, maxW: 2.5, minH: 1, maxH: 4.5, top: 0.1, center: true };

/** 擺放資料的一個物件 → 怎麼畫（null＝不畫：壓進地形的大石、3D 構件、浮在頭上的、看不出是什麼的）。 */
export function look(o) {
  if (o.h < 0.5 || o.b > FLOATING_B || SKIP.test(o.n)) return null;
  if (stampOf(o) || ruinKind(o)) return null; // 大石是地形、牆與石台是 3D 構件
  const n = o.n;
  if (/^SlicedRocks/.test(n)) return SHARD;
  if (/^Column_Broken/.test(n)) return COLUMN;
  if (/^Arch_Flying/.test(n)) return ARCH;
  if (/^Arch_\d+_Broken/.test(n)) return TALL_ARCH;
  if (/^Bio/.test(n)) return SPIRE;
  if (o.k === "bones" || o.k === "bush") return null; // 巨獸頭骨三個都在鏡頭那一側往下的地方；埋在地下的藤
  return ROCK; // 小的 Rock8A、ShattRocks 與其他
}

/** 物件的佔地裡有沒有壓進地形的大石頂點（stamp 在平的那一圈裡不升高：貼著地板的大石壓不進去）。 */
function stamped(ter, o) {
  const { ex, ey } = extents(o.w, o.d, o.a);
  for (let y = o.y - ey / 2; y <= o.y + ey / 2; y += ter.cell) for (let x = o.x - ex / 2; x <= o.x + ex / 2; x += ter.cell) {
    const k = vertexAt(ter, x, y);
    if (k >= 0 && k < ter.mat.length && ter.mat[k]) return true;
  }
  return false;
}

/**
 * 照這間房的地形決定怎麼畫（placed.js 拿到的 look）：該壓進地形、卻貼著地板壓不進去的大石照舊畫成立牌（不然地板邊留一個缺口）；
 * 南緣（腳底）落在地板上、中心不在地板上的（靠地板的牆腳石、導航網格為它挖了洞）：腳底改放在佔地中心，不然 placed.js 會整塊跳過。
 */
function onSlope(ter, o) {
  const lk = stampOf(o) && !stamped(ter, o) ? { ...(/^Sliced/.test(o.n) ? SHARD : ROCK), maxPiece: 6 } : look(o); // 不切塊：切開的那一塊常常落在地板上被跳過
  if (!lk || lk.center || lk.fixed) return lk;
  const { ey } = extents(o.w, o.d, o.a);
  return onFloor(ter, o.x, o.y + (ey / 2) * 0.85) ? { ...lk, center: true } : lk;
}

// ---------------------------------------------------------------- 補滿

const fillCell = (key, paint, kind) => ({ key: `despair|fill|${key}`, paint, kind });
const BOULDERS = [[40, 34, 0], [46, 38, 1], [30, 26, 2]].map(([w, h, v]) => fillCell(`rock|${w}x${h}|${v}`, () => paintAshBoulder(w, h, v), "rock"));
const SHARDS = [[36, 56, 0], [28, 44, 1]].map(([w, h, v]) => fillCell(`shard|${w}x${h}|${v}`, () => paintShard(w, h, v), "shard"));
const TREES = [[56, 80, 0], [64, 92, 1], [44, 64, 2]].map(([w, h, v]) => fillCell(`tree|${w}x${h}|${v}`, () => paintAshenTree(w, h, v), "tree"));
const COLUMNS = [[20, 56, 0], [20, 40, 1]].map(([w, h, v]) => fillCell(`column|${w}x${h}|${v}`, () => paintRuinColumn(w, h, v), "column"));
const BRAMBLES = [[40, 26, 0], [32, 22, 1], [48, 30, 2]].map(([w, h, v]) => fillCell(`bramble|${w}x${h}|${v}`, () => paintBramble(w, h, v), "bramble"));
const SHRUBS = [[34, 24, 0], [26, 20, 1]].map(([w, h, v]) => fillCell(`shrub|${w}x${h}|${v}`, () => paintAshShrub(w, h, v), "shrub"));
const SPIRES = [[24, 48, 0]].map(([w, h, v]) => fillCell(`spire|${w}x${h}|${v}`, () => paintSpire(w, h, v), "spire"));
/** 架子上（−5）與低一層的地面要高的才冒得到地板邊：高的切片岩、高的焦黑枯樹（腳底到頂 88–104 像素）。 */
const TALL = [
  ...[[36, 88, 3], [30, 100, 4], [40, 104, 5]].map(([w, h, v]) => fillCell(`shard|${w}x${h}|${v}`, () => paintShard(w, h, v), "shard")),
  ...[[64, 100, 3]].map(([w, h, v]) => fillCell(`tree|${w}x${h}|${v}`, () => paintAshenTree(w, h, v), "tree")),
];

/** 這間房補滿台地的樣子（照擺放資料裡有什麼）：近的一份、遠的一份（遠的都是大塊的）。 */
const FLAVORS = {
  canyon: { near: [...BOULDERS, ...SHARDS, ...SHARDS, TREES[0], SHRUBS[0]], far: [BOULDERS[0], BOULDERS[1], SHARDS[0]] },
  walled: { near: [...BOULDERS, SHARDS[0], ...TREES, ...SHRUBS, SPIRES[0]], far: [BOULDERS[0], BOULDERS[1], TREES[1]] },
  ruins: { near: [...COLUMNS, ...COLUMNS, BOULDERS[0], BOULDERS[2], TREES[0], TREES[2], SHRUBS[1]], far: [COLUMNS[0], BOULDERS[1]] },
  thorns: { near: [...BRAMBLES, ...BRAMBLES, ...TREES, ...SHRUBS, BOULDERS[0]], far: [BOULDERS[0], TREES[1], BRAMBLES[2]] },
};
/** 低一層的灰燼地（往下的崖、非鏡頭那一側）：高的灰枯樹與切片岩從下面長上來（荊棘房多樹、其他多岩片）。 */
const LOW_FILL = { canyon: [TALL[0], TALL[1], TALL[2], TALL[3]], walled: [TALL[0], TALL[3], TALL[3]], ruins: [TALL[1], TALL[3], COLUMNS[0]], thorns: [TALL[3], TALL[3], TALL[2]] };
/** 鏡頭那一側的架子：每個位置挑頂端最接近地板的那一種（高的岩片、灰枯樹、近的岩石）；粗岩塊在地形裡（relief.shelfMasses）。 */
const SHELF_FILL = [...TALL, TREES[1], TREES[0], SHARDS[0]];
/** 擺放資料 → 補滿的樣子。 */
export function flavorOf(objects) {
  if (objects.some((o) => /^(Arch|Column_Broken|Broken_Wall)/.test(o.n))) return "ruins";
  if (objects.some((o) => /^Stone_Wall/.test(o.n))) return "walled";
  if (objects.some((o) => /^(Rock8A|ShattRocks|SlicedRocks)/.test(o.n))) return "canyon";
  return "thorns"; // 只有埋在地下的藤（規格這幾間的邊界是荊棘）、或手做的舊房間
}

// ---------------------------------------------------------------- 規格的地標

/** 站得住的台地（往上的牆、沒判定的升高；不是矮石緣、大石、低一層的地面）。 */
const onPlateau = (ter, k) => ter.rise[k] && !ter.mat[k] && (ter.surf?.[k] === SURF.UP || !ter.surf?.[k]) && ter.heights[k] >= 0.3;

/** 地標放在 (ax, ay) 附近（placed.js nearSlope）：台地上離地板 lo–hi 單位的點（南邊的距離乘 north）；台地比地板外那一圈平地遠很多（3 單位）就站在平地上。空洞裡不放。 */
const landmarkSpot = (ter, ax, ay, lo, hi, north = 2) => nearSlope(ter, ax, ay, lo, hi, {
  north, slack: 3, skip: (k) => ter.walk[k] || ter.surf?.[k] === SURF.FOG, slope: (k) => onPlateau(ter, k),
  flat: (k) => ter.rise[k] && ter.heights[k] === 0 && ter.dist[k] >= 0.6 && ter.dist[k] <= 1.4,
});

/** 首領房的無舌巨鐘（場地正北的台地上）、起點的歪斜小鐘架（出生點旁）、商人房的白布旗（商人旁）。 */
function landmarks(ctx) {
  const { room, terrain: ter } = ctx;
  const arena = room.layout?.arena;
  if (room.type === "boss" && arena) {
    const R = arena.r ?? Math.min(room.w, room.h) * 0.4;
    const p = landmarkSpot(ter, arena.at[0], arena.at[1] - R, 2.5, 5, 6);
    if (p) return [{ k: "greatBell", n: "GreatBell", x: p.x, y: p.y, w: 6, d: 2.5, a: 0, h: 6, b: 0 }];
  }
  if (room.type === "rest" && room.heroSpawn && !room.specRoom?.endsWith("a")) {
    const p = landmarkSpot(ter, room.heroSpawn.x, room.heroSpawn.y, 1.6, 3.2);
    if (p) return [{ k: "bellFrame", n: "BellFrame", x: p.x, y: p.y, w: 3.4, d: 1, a: 0, h: 3, b: 0 }];
  }
  if (room.type === "merchant" && room.altar) {
    const p = landmarkSpot(ter, room.altar.x, room.altar.y, 1, 2.4);
    if (p) return [{ k: "banner", n: "WhiteBanner", x: p.x, y: p.y, w: 1, d: 0.6, a: 0, h: 3, b: 0 }];
  }
  return [];
}
const LANDMARK = {
  greatBell: { kind: "greatBell", fixed: { key: "despair|greatbell", paint: () => paintGreatBell({ w: 6, h: 2, variant: 0 }) } },
  bellFrame: { kind: "bellFrame", fixed: { key: "despair|bellframe", paint: () => paintBellFrame({ w: 3.4, h: 1.4 }) } },
  banner: { kind: "banner", fixed: { key: "despair|banner", paint: () => paintBanner({ variant: 1 }) } },
};

// ---------------------------------------------------------------- 地板上的小洞

/**
 * 被可走格整個包住的小洞（導航網格為規格裡平的網 BioWebs、埋在地下的藤挖的洞；規格那裡沒有看得到的東西）：不蓋住就是地板上一塊塊黑洞。
 * 每個洞照 1.5 單位分塊，每塊在最南那一排放一個矮的立牌（腳底在洞裡、寬照那一塊）：峽谷與石牆房＝骨質的小尖刺、荊棘房＝荊棘、廢墟＝碎石塊。
 */
function holeFillers(ctx) {
  const g = ctx.world.room.grid;
  if (!g) return [];
  const seen = new Uint8Array(g.cols * g.rows), out = [], B = 1.5;
  for (let i = 0; i < seen.length; i++) {
    if (g.walk[i] || seen[i]) continue;
    const q = [i], cells = [];
    let edge = false;
    seen[i] = 1;
    while (q.length) {
      const j = q.pop(), c = j % g.cols, r = Math.floor(j / g.cols);
      cells.push(j);
      if (c === 0 || r === 0 || c === g.cols - 1 || r === g.rows - 1) edge = true;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dc, rr = r + dr, k = rr * g.cols + cc;
        if (cc >= 0 && rr >= 0 && cc < g.cols && rr < g.rows && !g.walk[k] && !seen[k]) { seen[k] = 1; q.push(k); }
      }
    }
    if (edge || cells.length >= 400) continue;
    const buckets = new Map();
    for (const j of cells) {
      const x = ((j % g.cols) + 0.5) * g.cell, y = (Math.floor(j / g.cols) + 0.5) * g.cell, key = `${Math.floor(x / B)},${Math.floor(y / B)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ x, y });
    }
    for (const pts of buckets.values()) {
      const x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x)), south = Math.max(...pts.map((p) => p.y));
      const mid = (x0 + x1) / 2, foot = pts.filter((p) => p.y === south).reduce((a, p) => (Math.abs(p.x - mid) < Math.abs(a.x - mid) ? p : a));
      out.push({ k: "hole", n: "HoleFill", x: foot.x, y: foot.y, w: x1 - x0 + 0.7, d: 0.6, a: 0, h: 1.4, b: 0 });
    }
  }
  return out;
}
const HOLE = {
  spire: { kind: "spire", key: "despair|holespire", paint: paintSpire, variants: 2, minW: 1, maxW: 2.5, minH: 1.2, maxH: 1.6, top: 0, center: true },
  bramble: { kind: "bramble", key: "despair|holebramble", paint: paintBramble, variants: 2, minW: 1, maxW: 2.5, minH: 1.2, maxH: 1.6, top: 0, center: true },
  rubble: { kind: "rock", key: "despair|holerubble", paint: paintAshBoulder, variants: 2, minW: 1, maxW: 2.5, minH: 1, maxH: 1.4, top: 0.2, center: true },
};
const HOLE_OF = { canyon: HOLE.spire, walled: HOLE.spire, thorns: HOLE.bramble, ruins: HOLE.rubble };

// ---------------------------------------------------------------- 地形

/** 形狀（要換樣子只改這一段）：預設的台地；南邊架子 −5，架子上一片頂端接近地板的粗岩塊。 */
const HB_RELIEF = {
  lip: 2.4, climb: 2.4, step: 0.8, drop: 2.2, shelf: 5, pool: 1.6,
  shelfMasses: { step: 2.6, size: [2.2, 4.4], top: [-0.2, -0.85], density: 0.75 },
};
/**
 * 補充包的基準面（往下的崖、內外量到同一個低的面）只在首領房 0128 有（它的往下的崖六成多）：使用者 2026-12-10 決定照補充包往下，
 * 首領房北邊是低一層的灰燼地；換成 "unresolved" 就是一道高起來的台地（對照 docs/img/hd2d/r44/r44_ab_*）。
 */
const BASE_PLANE = "down";

/** 低一層的地方（往下的崖）只壓離地板這麼近的大石（單位）。 */
const LOW_STAMP_REACH = 6;

function despairRelief(room) {
  const objects = PLACEMENTS[room.specRoom?.slice(5)] ?? [];
  const placed = placedStamps(splitBig(objects, stampOf), stampOf);
  const seed = Math.round(room.w * 37 + room.h);
  return {
    ...HB_RELIEF, surfaces: surfacesOf(SURFACES, room), basePlane: BASE_PLANE, // 沒支撐的邊不給 open：往下沉進霧裡（深色的空洞）
    stamps: (m) => {
      const skip = (s) => { // 中心落在空洞那一側的大石不壓（不然一大塊石頭把空洞填掉）；低一層的地方只壓靠近地板的（遠處一片碎石堆會把「比較低」填平，看不出落差）
        const k = vertexAt(m, s.x, s.y);
        if (k < 0 || k >= m.dist.length || !m.field) return false;
        const cls = m.field.far[k] - 1;
        return (cls === CLS.unsupported_edge && m.dist[k] > 2) || (cls === CLS.downward_cliff && m.dist[k] > LOW_STAMP_REACH);
      };
      return [...placed.filter((s) => !skip(s)), ...shelfMasses(m, { ...HB_RELIEF.shelfMasses, seed })];
    },
  };
}

// ---------------------------------------------------------------- 地形貼圖

/** 色盤（規格 zone.0007：#292836 #4E4657 #8A7379 #D3AE9D）延伸：崖面的粗岩 5 階（暗 → 亮）、風化的灰粉色塊、大石側面 4 階。 */
const FACE = [[24, 22, 31], [50, 47, 62], [70, 64, 82], [94, 84, 102], [122, 108, 122]];
const WEATHER = [[96, 80, 88], [138, 115, 121]];
const ROCKFACE = [[32, 29, 40], [58, 53, 68], [82, 74, 90], [112, 100, 112]];

/** 接得起來的雜訊（64 像素一圈）：格大小 c（64 的因數）、雙線性內插、值 0–1。 */
function tileNoise(x, y, c, salt) {
  const n = 64 / c, fx = (((x % 64) + 64) % 64) / c, fy = (((y % 64) + 64) % 64) / c, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
  const h = (i, j) => hash2(((i % n) + n) % n, ((j % n) + n) % n, salt);
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  return (h(ix, iy) * (1 - sx) + h(ix + 1, iy) * sx) * (1 - sy) + (h(ix, iy + 1) * (1 - sx) + h(ix + 1, iy + 1) * sx) * sy;
}

/** 64×64 裡 n×n 個抖動很大的中心（接得起來的 Voronoi）：每塊一個切面（tone 0–2）、塊與塊之間的縫只有一部分畫出來（seam）。 */
const sitesOf = (n, salt) => Array.from({ length: n * n }, (_, i) => ({
  x: ((i % n) + 0.1 + hash2(i, 1, salt) * 0.8) * (64 / n), y: (Math.floor(i / n) + 0.1 + hash2(i, 2, salt) * 0.8) * (64 / n),
  tone: Math.floor(hash2(i, 3, salt) * 3), i,
}));
/** (x, y) 最近與第二近的切面（環狀距離，64 一圈；sx 橫向拉長）：{ a, b, edge＝離交界多遠 }。 */
function facetAt(sites, x, y, sx = 1) {
  let a = null, b = null, da = Infinity, db = Infinity;
  for (const s of sites) {
    const dx = ((x - s.x + 96) % 64) - 32, dy = ((y - s.y + 96) % 64) - 32, d = Math.hypot(dx / sx, dy);
    if (d < da) { db = da; b = a; da = d; a = s; } else if (d < db) { db = d; b = s; }
  }
  return { a, b, edge: db - da };
}
const FACE_SITES = sitesOf(3, 501), ROCK_SITES = sitesOf(4, 521);
/** 交界那一段要不要畫縫（每一對切面一個雜湊：大約一半的交界只看得出明暗不同，不是一圈圈的砌縫）。 */
const seamed = (a, b, salt) => hash2(Math.min(a.i, b.i), Math.max(a.i, b.i), salt) > 0.45;

/**
 * 台地的崖面（天然的山壁，規格「粗岩與風化色塊」）：幾個很大、不規則的岩面（照雜湊各一個明暗），交界只有一部分是暗的裂縫（裂縫上側一條亮），
 * 其他交界只看得出明暗不同；岩面上一兩道直的細節理、灰粉的風化色塊是一片片的雜訊（不是整塊）。x＝沿著崖、y＝往下（64 像素接得起來）。
 */
function facePixel(x, y) {
  const wob = (tileNoise(x, y, 8, 517) - 0.5) * 5;
  const { a, b, edge } = facetAt(FACE_SITES, x + wob, y - wob * 0.4, 1.35);
  const seam = seamed(a, b, 523);
  if (seam && edge < 1.1) return FACE[0];
  let t = 1 + a.tone;
  if (seam && edge < 2.2 && y < a.y) t += 1; // 裂縫上側受光
  const joint = (x + Math.round(a.x * 7)) % 23 === 0 && hash2(a.i, y >> 3, 525) > 0.4; // 直的細節理（斷斷續續）
  if (joint) t -= 1;
  if (hash2(x >> 1, y >> 1, 515) > 0.92) t -= 1;
  const weathered = tileNoise(x, y, 8, 527) * 0.6 + tileNoise(x, y, 4, 529) * 0.4 > 0.66; // 風化色塊（一小片一小片）
  if (weathered && t >= 1) return WEATHER[Math.min(1, t - 1)].map((v, j) => v * 0.85 + FACE[t][j] * 0.15);
  return FACE[Math.max(0, Math.min(4, t))];
}

/** 大石的側面：比崖面小一號的切面（4×4、明暗差大一點）、交界只有一部分是縫、偶爾一道斜裂；縫裡一點灰粉。跟崖面、構件的方石都不同。 */
function rockfacePixel(x, y) {
  const wob = (tileNoise(x, y, 8, 531) - 0.5) * 4;
  const { a, b, edge } = facetAt(ROCK_SITES, x + wob, y + wob * 0.3, 1.2);
  if (seamed(a, b, 533) && edge < 1) return hash2(x, y, 321) > 0.85 ? WEATHER[0] : ROCKFACE[0];
  let t = a.tone + 1;
  if (edge < 2 && y < a.y && x < a.x) t += 1; // 左上的稜受光
  if (hash2(x >> 1, y >> 1, 325) > 0.93) t -= 1;
  return ROCKFACE[Math.max(0, Math.min(3, t))];
}

/**
 * 地形貼圖（scene_theme.js 的 terrainPixel）：T＝zone_despair.js 的 despair 主題。
 *   moss＝台地頂（乾灰泥夾一片片露出的石片、細的乾裂）；face＝台地的崖面（風化的粗岩）；rockface／rock＝大石的側面與頂面（灰石、風化色塊）；
 *   cliff＝低一層的地面、架子、空洞的底（灰燼碎石：比台地暗、看得出石頭，暗交給霧）；deep＝外圍深處。
 */
function terrainPixel(T, kind, x, y) {
  if (kind === "face") return facePixel(x, y);
  if (kind === "rockface") return rockfacePixel(x, y);
  if (kind.startsWith("m-")) return measuredPixel(T, kind, x, y);
  const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "moss") { // 乾灰泥（主題的泥色，比可走的路面暗）＋一片片露出的石片（偏亮的灰粉、有一條暗的下緣）＋細的乾裂
    for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      const cx = (x >> 4) + ox, cy = (y >> 3) + oy, hx = cx & 3, hy = cy & 7; // 圖樣 64×64 會重複貼：雜湊照重複後的格算，接縫才連得起來
      if (hash2(hx, hy, 17) > 0.42) continue;
      const px = cx * 16 + 3 + hash2(hx, hy, 18) * 10, py = cy * 8 + 2 + hash2(hx, hy, 19) * 4, rx = 2.5 + hash2(hx, hy, 20) * 3, ry = 1.2 + hash2(hx, hy, 21) * 1.2;
      const dx = (x + 0.5 - px) / rx, dy = (y + 0.5 - py) / ry;
      if (dx * dx + dy * dy > 1) continue;
      if (dy > 0.55) return [52, 46, 60];
      const k = 0.9 + fine * 0.1 + (dy < -0.4 ? 0.1 : 0);
      return [130 * k, 112 * k, 116 * k];
    }
    const crack = hash2(x >> 1, y >> 3, 19) > 0.94 || hash2(x >> 3, y >> 1, 23) > 0.95;
    const b = T.dirt[1 + Math.min(2, Math.floor(n * 2.2 + fine * 0.5))], k = (crack ? 0.6 : 0.9) + fine * 0.08; // 比崖面亮一階：從上面看得出台地頂跟崖面
    return [b[0] * k, b[1] * k, b[2] * k];
  }
  if (kind === "rock") { // 大石的頂面：灰石，零星幾片灰粉的風化色塊
    if (tileNoise(x, y, 8, 61) * 0.6 + tileNoise(x, y, 4, 63) * 0.4 > 0.68) return fine > 0.6 ? WEATHER[1] : WEATHER[0];
    return [ROCKFACE[1], ROCKFACE[2], ROCKFACE[3]][Math.min(2, Math.floor(n * 2 + fine * 0.8))];
  }
  if (kind === "pool") return [16, 14, 20]; // 這一區沒有水面（沒支撐的邊是霧）；留一個暗色
  if (kind === "cliff") { // 低一層的地面、架子：灰燼碎石（一顆一顆的小石頭，亮的上緣）
    const pebble = hash2(x >> 2, y >> 2, 41) > 0.74, edge = pebble && !(hash2(x >> 2, (y - 1) >> 2, 41) > 0.74);
    if (edge) return [84, 72, 82];
    if (pebble) return [56, 50, 62];
    if (fine > 0.95) return [74, 64, 72];
    const k = 0.75 + n * 0.2;
    return [40 * k, 36 * k, 46 * k];
  }
  const k = 0.6 + fine * 0.15;
  return [18 * k, 16 * k, 23 * k];
}

// ───────────── 第六輪：量測地形的樣子（three_measured.js 照 DESPAIR_SCENE.measured 的 kind 名字要；舊房間的 relief 不用這幾種） ─────────────

/** 接得起來的一塊一塊（period 像素一圈，每格 size 像素、中心抖動）：{ tone（這一塊的明暗 0–1）, edge（離縫多近：0＝縫上）, ux, uy（離中心的方向） }。 */
function slabCell(x, y, size, salt, period = 64) {
  const n = period / size, gx = Math.floor(x / size), gy = Math.floor(y / size);
  let d1 = 1e9, d2 = 1e9, best = null;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = gx + i, cy = gy + j, wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n;
    const px = (cx + 0.2 + hash2(wx, wy, salt) * 0.6) * size, py = (cy + 0.2 + hash2(wy, wx, salt + 1) * 0.6) * size;
    const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
    if (d < d1) { d2 = d1; d1 = d; best = { wx, wy, px, py }; } else if (d < d2) d2 = d;
  }
  return { tone: hash2(best.wx, best.wy, salt + 2), edge: d2 - d1, ux: (x + 0.5 - best.px) / size, uy: (y + 0.5 - best.py) / size };
}

/** 灰燼地的顏色（暗 → 亮）：比可走的灰粉路面暗一點，但看得出是地面（不是近黑的「牆外色」）。 */
const ASH_GROUND = [[40, 36, 48], [46, 42, 55], [53, 48, 62], [61, 55, 69], [76, 68, 78]];

/**
 * 量測地形的四種圖樣（x、y＝圖樣裡的像素 0–63）：
 *   m-rock＝岩塊頂與高起來的台地頂（地標壓進來的大石、碎牆、石台；陡的面另外貼 face 的崖面）：風化的大岩板（受光的左上斜邊、彎的暗縫）、一片片灰粉的風化色塊，比崖面亮一階——從上面看得出「高起來的石台」，不是一片灰的雜點；
 *   m-ash＝跟地板差不多高的地面：乾灰泥夾露出的石片（同舊房間台地頂的畫法，亮一點）；
 *   m-ashlow＝比地板低一點的灰燼地（量不到的地方是比地板低 1.6 的「不明地面」）：一片片軟的灰燼、零星的小石子（亮的上緣）與碎骨，看得出是石台下面的地；
 *   m-deep＝深色的空洞（地形底面、很深的低處）：暗底，幾道淡的灰燼紋與暗的大岩塊——還是暗的（規格「空洞保留清楚深色邊界及暗底」），但看得出形狀。
 */
function measuredPixel(T, kind, x, y) {
  const fine = hash2(x >> 1, y >> 1, 601);
  const T64 = (Math.PI * 2) / 64, wx = x + 2.5 * Math.sin(y * T64 * 2 + 1) + 1.5 * Math.sin(y * T64 * 5), wy = y + 2.5 * Math.sin(x * T64 * 3 + 2) + 1.5 * Math.sin(x * T64 * 7); // 縫彎彎曲曲（天然的裂）
  const W = (v) => ((v % 64) + 64) % 64;
  if (kind === "m-rock") {
    const c = slabCell(W(wx), W(wy), 16, 603);
    if (c.edge < 1.1) return FACE[1]; // 縫
    let t = 1 + Math.floor(c.tone * 2.4); // 1–3
    if (c.edge < 2.6 && c.ux + c.uy < -0.05) t += 1; // 受光的左上斜邊
    else if (c.edge < 2.6 && c.ux + c.uy > 0.18) t -= 1; // 背光的右下斜邊
    const weathered = tileNoise(x, y, 8, 607) * 0.6 + tileNoise(x, y, 4, 609) * 0.4 > 0.64;
    if (weathered && t >= 2) return WEATHER[fine > 0.55 ? 1 : 0];
    if (fine > 0.985) return FACE[4];
    return [ROCKFACE[1], ROCKFACE[2], ROCKFACE[3], FACE[4], FACE[4]][Math.max(0, Math.min(4, t - 1))];
  }
  if (kind === "m-deep") {
    const c = slabCell(W(wx), W(wy), 16, 611);
    if (c.edge < 1.2) return [16, 14, 21];
    const streak = tileNoise(x, y * 2, 8, 613) > 0.7; // 吹進來的灰燼紋
    const t = c.tone * 0.6 + (c.ux + c.uy < 0 && c.edge < 2.5 ? 0.3 : 0) + fine * 0.1;
    if (streak) return [42, 38, 48];
    return t > 0.75 ? [36, 32, 44] : t > 0.45 ? [30, 27, 37] : [24, 22, 30];
  }
  if (kind === "m-ashlow") {
    const drift = tileNoise(x, y, 16, 621) * 0.55 + tileNoise(x, y, 8, 623) * 0.3 + fine * 0.15; // 一片片軟的灰燼（大的明暗）
    const p = slabCell(W(wx), W(wy), 8, 625), pebble = p.tone > 0.86 && p.edge > 1.6; // 稀稀的小石子（多了、亮了，糊掉以後是一格一格重複的亮點）
    if (pebble && p.uy < -0.2) return [74, 66, 76]; // 小石子的上緣受光
    if (pebble) return p.tone > 0.97 ? BONE_CHIP : [54, 49, 60];
    return ASH_GROUND[Math.max(0, Math.min(4, Math.floor(drift * 4.2)))];
  }
  // m-ash：同舊房間的台地頂（乾灰泥＋石片＋細的乾裂），整體亮一點
  const [r, g, b] = terrainPixel(T, "moss", x, y);
  return [r * 1.08, g * 1.08, b * 1.08];
}
/** 石台下的灰燼地（量測地形）：離地板 ASH_NEAR–ASH_FAR 單位、比地板低 0.5–6（再深是空洞：規格的暗底，不放）；每 ASH_STEP 單位一個候選點。 */
const ASH_NEAR = 3, ASH_FAR = 16, ASH_STEP = 4;
/**
 * 量測地形的灰燼地（比地板低一點、往外一大片）：照雜湊稀稀放風化的灰岩（12%）、斜立的切片岩（6%）、骨刺（3%）——擺放資料的物件格式（placeObjects 用）。
 * 原本一大片平的暗地（0144–0149、0153 的石台四周），看不出起伏。只是裝飾：不碰模擬、不改地形；id 是 fill:（頂端蓋進地板的由 scenery.js 的決定 41 拿掉）。
 */
function ashScatter(ter, seed) {
  const out = [], { cell, x0, y0, cols, rows } = ter;
  for (let gy = y0 + 1, j = 0; gy < y0 + (rows - 1) * cell - 1; gy += ASH_STEP, j++) for (let gx = x0 + 1, i = 0; gx < x0 + (cols - 1) * cell - 1; gx += ASH_STEP, i++) {
    const x = gx + (hash2(i, j, seed + 81) - 0.5) * ASH_STEP * 0.8, y = gy + (hash2(i, j, seed + 82) - 0.5) * ASH_STEP * 0.8, k = vertexAt(ter, x, y);
    if (k < 0 || ter.walk[k] || ter.mat?.[k] || ter.heights[k] > -0.5 || ter.heights[k] < -6 || ter.dist[k] < ASH_NEAR || ter.dist[k] > ASH_FAR) continue;
    const r = hash2(i, j, seed + 83), s = hash2(j, i, seed + 84);
    if (r < 0.12) out.push({ k: "ashRock", n: "AshRock", x, y, w: 1.2 + s * 1.1, d: 1, a: 0, h: 0.8 + s * 0.6, b: 0 });
    else if (r < 0.18) out.push({ k: "ashShard", n: "AshShard", x, y, w: 1.5 + s, d: 0.8, a: 0, h: 1.6 + s * 1.4, b: 0 });
    else if (r < 0.21) out.push({ k: "ashSpire", n: "AshSpire", x, y, w: 1 + s * 0.8, d: 0.8, a: 0, h: 1.2 + s * 1.2, b: 0 });
  }
  return out;
}
const ASH_LOOK = { ashRock: ROCK, ashShard: SHARD, ashSpire: SPIRE };

/** 灰燼地上偶爾一點碎骨（米灰）。 */
const BONE_CHIP = [112, 102, 98];

/** 地板的明暗圖（量測地形的 measured.floorTile）：256 像素（16 單位）一圈。 */
const FLOOR_TILE = 256;
let floorTileCache = null;
/**
 * 量測地形的地板乘上的明暗（three_measured.js）：地板是一塊大石台——一大塊一大塊磨平的石板（約 2 單位、彎彎的細縫、縫的左上一點影），每塊稍微亮暗不同，
 * 幾片吹上來的灰燼（亮一點、軟的）。低對比（0.88–1.07），角色與預警照樣清楚；原本的地面圖是一片雲斑。
 */
function floorTile() {
  if (floorTileCache) return floorTileCache;
  const S = FLOOR_TILE, mul = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const T = (Math.PI * 2) / S, wx = x + 4 * Math.sin(y * T * 3 + 1) + 2 * Math.sin(y * T * 11), wy = y + 4 * Math.sin(x * T * 4 + 2) + 2 * Math.sin(x * T * 9);
    const c = slabCell(((wx % S) + S) % S, ((wy % S) + S) % S, 32, 631, S);
    const ash = hash2(x >> 5, y >> 5, 633) * 0.5 + hash2((x + 16) >> 4, (y + 16) >> 4, 635) * 0.5; // 吹上來的灰燼
    let m = 0.96 + c.tone * 0.07 + (ash > 0.8 ? 0.04 : 0);
    if (c.edge < 1) m = 0.88; // 縫
    else if (c.edge < 2 && c.ux + c.uy < 0) m *= 0.93; // 縫的影
    mul[y * S + x] = m;
  }
  return (floorTileCache = { size: S, mul });
}

/** 地面圖靠牆那一圈的顏色（主題的 floor＝牆外與空洞的近黑色）換成灰燼色：這個亮度以下的像素換掉（漸進，接得起來）。 */
const DARK_L = 60, FLOOR_LIFT = new Map();
/**
 * 量測地形的地板換色（measured.floorPixel；v＝0xAABBGGRR）：舊畫面的地面圖靠牆 2–3 單位是主題的「牆外色」（#1b1a22–#322f3e，近黑），
 * 舊畫面四周更黑看不出來；新畫面四周是亮的地形，地板就多了一圈黑框（使用者不要黑的描邊）。換成灰燼色（保留原本的明暗變化，對比收一點）；本來就亮的像素不動。
 */
function floorPixel(v) {
  let out = FLOOR_LIFT.get(v);
  if (out !== undefined) return out;
  const r = v & 255, g = (v >>> 8) & 255, b = (v >>> 16) & 255, L = 0.3 * r + 0.59 * g + 0.11 * b;
  const k = Math.max(0, Math.min(1, (DARK_L - L) / 18));
  if (k <= 0) out = v;
  else {
    const lift = (c, base) => Math.round(c * (1 - k) + (base * 0.9 + c * 0.3) * k); // 換完比灰燼地亮一點：石台跟旁邊的地分得開
    out = ((v & 0xff000000) | (lift(b, 68) << 16) | (lift(g, 54) << 8) | lift(r, 58)) >>> 0;
  }
  FLOOR_LIFT.set(v, out);
  return out;
}

/** 光與霧：dof＝架子上的岩塊頂端接近地板，不糊（issue #60）。舊房間（手做的房間）照這一組。 */
const LIGHT = { fog: { color: [0.13, 0.12, 0.17], max: 0.3, belowMax: 0.85 }, dof: { pitNear: 3, pitFar: 10 } };
/**
 * 量測地形的房間（原版房間）：0.85 的近黑霧把地板以下（空洞、低一層的灰燼地）整片吃成黑的。霧亮一點、往下最多 0.6：
 * 空洞還是暗的（規格的暗底），但看得出底下的形狀；石台下的灰燼地看得清楚。
 */
const MEASURED_LIGHT = { fog: { color: [0.15, 0.14, 0.19], max: 0.3, belowMax: 0.6 }, dof: { pitNear: 3, pitFar: 10 } };

/** 灰屑與碎鐘片（地面小物）：地板外那一圈平地上，自己的種子（不插進 planGround 那一串）；量測地形另外在石台下的灰燼地撒一些（另一串種子，舊房間不變）。 */
function chips({ seed, terrain: ter, atlas, px: PX }) {
  const { next: rng } = createVisualRng((seed ^ 0xde5a1) >>> 0), out = [];
  const cells = [0, 1, 2].map((v) => atlas.cell(`despair|chip|${v}`, () => paintAshChip(v)));
  const { cell: cs, x0, y0, cols, rows } = ter;
  const push = (x, y, f) => out.push({ id: `chip:${out.length}`, kind: "chip", frame: f.key, foot: { x, y }, footH: ter.heightAt(x, y), size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h }, lean: PITCH, sortY: y });
  for (let r = 0; r < rows; r += 2) for (let c = 0; c < cols; c += 2) {
    const k = r * cols + c;
    if (ter.walk[k] || ter.heights[k] !== 0 || ter.dist[k] < 0.6) continue;
    if (rng() > 0.2) continue;
    const x = x0 + c * cs + (rng() - 0.5) * cs, y = y0 + r * cs + (rng() - 0.5) * cs, f = cells[rng() < 0.15 ? 2 : Math.floor(rng() * 2)];
    push(x, y, f);
  }
  if (ter.measured) { // 石台下的灰燼地（比地板低 0.3–3、離地板 8 單位內、不在大石上）：碎石子與碎鐘片
    const { next: r2 } = createVisualRng((seed ^ 0xa5b1e) >>> 0);
    for (let r = 1; r < rows; r += 2) for (let c = 1; c < cols; c += 2) {
      const k = r * cols + c, h = ter.heights[k];
      if (ter.walk[k] || h > -0.3 || h < -3 || ter.dist[k] > 8 || ter.mat?.[k]) continue;
      if (r2() > 0.14) continue;
      const x = x0 + c * cs + (r2() - 0.5) * cs, y = y0 + r * cs + (r2() - 0.5) * cs;
      push(x, y, cells[r2() < 0.1 ? 2 : Math.floor(r2() * 2)]);
    }
  }
  return out;
}

export const DESPAIR_SCENE = {
  // 給人看的說明（演示頁 /demos/hd2d_zones/ 與截圖集讀；#62）
  // 量測擺件（第六輪 measured_props.js）的色盤：葉暗 → 亮、亮邊、樹皮、外框、花、岩、菇傘；painter＝視覺包的樹與灌木畫成這一區的灰枯樹、枯灌木與荊棘（預設的灌木是圓的葉團）；
  // landmarkTreeMax＝視覺包地標裡外框超過 24 單位的「樹」不放（上百單位合併的網格，不是一棵樹：0141、0144–0149、0153）
  plants: Object.freeze({ style: "bare", leaf: ["#2e262c", "#4a3c44", "#6e5a62", "#8e7478", "#b0908a", "#ccae9e"], rim: ["#ad9089", "#c9a796"], bark: ["#1c1820", "#302a33", "#4a414a", "#655a62", "#857780"], outline: "#0e0c12", flower: ["#c8b4a6", "#e2d2c4", "#a08e88"], rock: ["#2c2a37", "#3d3948", "#524a5c", "#8a7a86"], cap: ["#3d3948", "#6c6070", "#a8949a"], painter: paintAshGrowth, landmarkTreeMax: 24 }),
  // 量測地形（three_measured.js）：45° 的坡也貼崖面（地板旁邊最陡 45°，原本 52° 以上才貼，坡都是一片平的雜點）；每種頂點用這一區自己的圖樣（m-…，舊房間的 relief 不變）；
  // 地板加上大石板的細縫、靠牆那一圈近黑的牆外色換成灰燼色
  measured: { faceNy: 0.8, kinds: { ground: "m-ash", rock: "m-rock", low: "m-ashlow", deep: "m-deep", face: "face" }, deepBelow: 7, floorTile, floorPixel },
  about: {
    title: "寂鐘原",
    text: "灰燼荒原上的碎石台、斷牆與粗岩。地板照地形補充包：北、東、西是風化粗岩的台地（比地板明顯高），不少邊是一圈矮石緣；廢墟與石牆房的矮石牆、碎牆、破碎石台與碎地板是粗塊的 3D 石塊，大石壓進地形。量到真落差的房間，地板是一塊石台：旁邊是低一層的灰燼地，高的灰枯樹與岩片從下面長上來；鏡頭那一側往下一層架子，塞滿頂端接近地板的粗岩、岩片與灰枯樹。外面量不到地面的地方是深色的空洞，底下什麼都沒有。植物只有扭轉的灰枯樹、荊棘與灰粉的枯灌木（這一區自己的，沒有綠色）。",
    notes: [
      "補充包的「往下的崖」裡內外量到同一個低的面（基準面）只在首領房有：照補充包往下畫成低一層的灰地。改成高起來的台地只要把 BASE_PLANE 換成 \"unresolved\"（對照圖 docs/img/hd2d/r44/r44_ab_*；北邊本來就被規格的碎牆圍住，差別很小）。",
      "其他房間的「往下的崖」內外量到的不是同一個面（不是基準面、是真的落差），照往下畫：規格的「空洞保留清楚深色邊界及暗底」。",
      "牆、石台、碎地板從立牌換成 3D 石塊（頂端壓在視線以下，不擋角色）；斷柱、拱、骨質尖塔、切片岩還是立牌（重畫過）。這一區沒有橋與階梯。",
      "原本的東西最多：遠一點的坡只留四成。地板中間被包住的小洞蓋上矮的骨刺、荊棘或碎石（原本是平的網，不蓋會是黑洞；洞邊是矮石緣的放碎石）。",
      "立牌全部重畫、不借別區或共用的岩石畫法；崖面與大石側面改成大片的岩面（第一版是一排排的方石，像砌的牆）。",
      "首領房北邊台地上的無舌巨鐘（鐘前面讓開）；起點的歪斜小鐘架、商人旁的白布旗。高的拱與柱有高度上限。",
      "量測地形的房間（第六輪）：坡貼風化的崖面、岩塊頂是一塊塊有縫的風化岩板、地板是磨平的大石板；地板靠牆那一圈原本近黑的牆外色（新畫面裡像一圈黑框）換成灰燼色；石台下的灰燼地看得清楚、稀稀放灰岩、切片岩與骨刺；空洞還是暗底但看得出形狀；視覺包的樹與灌木畫成灰枯樹、枯灌木與荊棘，上百單位的「樹」網格不當成樹；地板小洞的骨刺換成荊棘叢。",
    ],
  },
  plant(ctx) {
    const ter = ctx.terrain, objects = PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? [];
    const blocks = ruinBlocks(ter, objects, ctx.structures);
    const stones = objects.filter((o) => stampOf(o));
    const from = ctx.trees.length;
    const placed = placeObjects(ctx, objects, (o) => onSlope(ter, o));
    dropUnfit(ctx, from, { skip: (b, k) => ter.surf?.[k] === SURF.FOG && !ter.walk[k] }); // 空洞裡的拿掉
    const marks = placeObjects(ctx, landmarks(ctx), (o) => LANDMARK[o.k], { idPrefix: "landmark" });
    const flavorName = flavorOf(objects), flavor = FLAVORS[flavorName];
    // 洞邊是矮石緣的放碎石（植物不長在石頭上）；量測地形的洞裡畫得到地面（不是黑洞），骨刺一排排站在洞的南緣像小柵欄：換成荊棘叢（洞是規格平的網、埋著的藤）
    const holeLook = ter.measured && HOLE_OF[flavorName] === HOLE.spire ? HOLE.bramble : HOLE_OF[flavorName];
    placeObjects(ctx, holeFillers(ctx), (o) => (ter.mat[vertexAt(ter, o.x, o.y)] ? HOLE.rubble : holeLook), { idPrefix: "hole" });
    const onBlock = footprintAvoid(blocks), onStone = footprintAvoid(stones);
    const bad = (x, y) => { const k = vertexAt(ter, x, y); return ter.mat?.[k] === 1 || ter.surf?.[k] === SURF.FOG || ter.surf?.[k] === SURF.RIM; };
    const taken = (x, y, half) => placed.avoid(x, y, half) || marks.avoid(x, y, half + 1.5) || onBlock(x, y, half) || onStone(x, y, half) || bad(x, y);
    const distAt = (x, y) => ter.dist[vertexAt(ter, x, y)] ?? 0, surfAt = (x, y) => ter.surf?.[vertexAt(ter, x, y)];
    const farOut = (x, y) => distAt(x, y) >= FAR_DIST && hash2(Math.round(x * 2), Math.round(y * 2), 447) > FAR_KEEP; // 遠的只留一部分
    // ①台地（往上的牆、沒判定的升高）：照這間房的樣子，近的一份、遠的一份
    let n = fillScenery(ctx, flavor.near, { avoid: (x, y, half) => distAt(x, y) >= FAR_DIST || surfAt(x, y) === SURF.FLOOR_LOW || taken(x, y, half), pit: false });
    fillScenery(ctx, flavor.far, { avoid: (x, y, half) => distAt(x, y) < FAR_DIST || farOut(x, y) || surfAt(x, y) === SURF.FLOOR_LOW || taken(x, y, half), pit: false, idPrefix: "far" });
    // ②低一層的灰燼地：高的灰枯樹與切片岩從下面長上來
    n = fillScenery(ctx, LOW_FILL[flavorName], { avoid: (x, y, half) => surfAt(x, y) !== SURF.FLOOR_LOW || farOut(x, y) || taken(x, y, half), pit: false, start: n });
    // ③鏡頭那一側的架子：頂端接近地板（決定 25）
    fillScenery(ctx, SHELF_FILL, { avoid: (x, y, half) => surfAt(x, y) !== SURF.SHELF || taken(x, y, half), shelf: true, start: n });
    // ④量測地形：石台下的灰燼地稀稀放灰岩、切片岩、骨刺（不是植物，scenery.js 照放；一大片平的暗地看得出起伏）
    if (ter.measured) placeObjects(ctx, ashScatter(ter, ctx.seed).filter((o) => !taken(o.x, o.y, o.w / 2)), (o) => ASH_LOOK[o.k], { idPrefix: "fill" });
    // 首領房的巨鐘前面（南邊）讓出來：斷柱、拱、碎牆擋在鐘前面就看不到地標
    const bell = ctx.trees.find((b) => b.kind === "greatBell");
    if (bell) {
      const inFront = (x, y) => Math.abs(x - bell.foot.x) < bell.size.w / 2 + 0.5 && y > bell.foot.y - 0.5 && y < bell.foot.y + 4;
      for (let i = ctx.trees.length - 1; i >= 0; i--) { const b = ctx.trees[i]; if (b !== bell && inFront(b.foot.x, b.foot.y)) ctx.trees.splice(i, 1); }
      for (let i = ctx.structures.length - 1; i >= 0; i--) { const s = ctx.structures[i]; if (inFront(s.x, s.y)) ctx.structures.splice(i, 1); }
    }
  },
  terrainPixel,
  relief: despairRelief,
  structureColors: { // 構件（3D 石塊）：廢墟的灰粉石材（比台地的粗岩亮一點）；木頭沒用到（這一區沒有橋），給一份灰褐的
    stone: [[38, 34, 46], [74, 66, 80], [104, 92, 104], [138, 120, 126]],
    wood: [[30, 24, 22], [51, 40, 42], [76, 60, 56], [106, 86, 80]],
  },
  clutter: { extra: chips }, // 草叢照舊畫面主題的灰紫枯草（zone_despair.js 的 tufts）
  light: (room) => (room.specRoom ? MEASURED_LIGHT : LIGHT),
  snapshot: { room: "room.spec_0143", seed: 4144 },
};
