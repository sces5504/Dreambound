// 寂鐘原（Zone_Despair，區域檔名 hushbell，主題 "despair"）的 HD-2D 場景主題（issue #44）：灰燼荒原上的亂石與廢墟。
//   景物：先照規格包碰撞物件的擺放資料放（src/content/scene_placements/hushbell.js：亂石峽谷的大石與切片岩、石牆房的矮石牆與骨質尖塔、
//         廢墟的斷柱、拱、碎牆、台基、碎地板；浮在頭上的牆段、平的網、埋在地下的藤、太大的塔頂不畫），再補滿土坡兩層：離地板近的照這間房的樣子
//         （峽谷＝灰石、切片岩、枯樹；石牆房多矮牆；廢墟多碎牆與斷柱；只有藤的房間＝荊棘與枯樹），遠的只留一部分（大房間才不會上千個立牌）；
//         規格的地標：首領房北邊土坡上的無舌巨鐘、起點的歪斜小鐘架、商人房的白布旗。
//   地形貼圖：土坡＝乾灰泥夾露出的石片；斷崖＝深色的空洞（規格「空洞保留清楚深色邊界及暗底」）；霧＝暗的灰紫。斷崖底下不種東西。
//   地面小物：草叢照舊畫面主題的灰紫枯草＋地板外那一圈平地的灰屑與碎鐘片。
// 呼叫者：zone_despair.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/E5_HUSHBELL.md。

import { hash2, createVisualRng } from "../pixel.js";
import { placeObjects, extents, onFloor } from "../hd2d/placed.js";
import { fillScenery } from "../hd2d/scenery_fill.js";
import { PITCH } from "../hd2d/camera.js";
import {
  paintAshBoulder, paintShard, paintLowWall, paintRuinWall, paintRuinColumn, paintArch, paintPlinth, paintFloorSlab, paintSpire, paintBramble, paintCharredTree, paintAshChip,
} from "./zone_despair_scene_sprites.js";
import { paintGreatBell, paintBellFrame, paintBanner } from "./zone_despair_props.js";
import PLACEMENTS from "../../content/scene_placements/hushbell.js";

/** 底部離地板超過這個高度的物件＝浮在頭上的牆段（廢墟的上半截）：立牌的腳底一定貼地，不畫。 */
export const FLOATING_B = 1.5;
/** 土坡離地板多遠以外是「遠的」補滿：只留 FAR_KEEP 的比例（寂鐘原的房間最大到 121×102，照原本的密度一間房會有三千個立牌）。 */
export const FAR_DIST = 8;
const FAR_KEEP = 0.4;
/** 不畫的名字：平的網（高 0）、埋在地下的藤（碰撞物在地板下十幾單位）、碎磚（太小，地面小物補）、13×18 的塔頂（一整塊蓋住房間的一角）。 */
const SKIP = /Webs|Liana|Brick|Tower/;

// 畫法（placed.js 的 look）：大小的範圍收窄、變體 2 種，格才不會多（全區要放得進一頁貼圖集）
const ROCK = { kind: "rock", key: "despair|rock", paint: paintAshBoulder, variants: 2, maxPiece: 4, minW: 1.5, maxW: 4, minH: 1, maxH: 3.5, top: 0.4 };
const SHARD = { kind: "shard", key: "despair|shard", paint: paintShard, variants: 2, maxPiece: 3.5, minW: 1.5, maxW: 3.5, minH: 1.5, maxH: 4, top: 0.2 };
const LOW_WALL = { kind: "lowWall", key: "despair|lowwall", paint: paintLowWall, variants: 2, maxPiece: 4, minW: 2, maxW: 4, minH: 1, maxH: 1.5, top: 0.35 };
const RUIN_WALL = { kind: "ruinWall", key: "despair|ruinwall", paint: paintRuinWall, variants: 2, maxPiece: 3, minW: 1.5, maxW: 3, minH: 1.5, maxH: 3.5, top: 0.25 };
const COLUMN = { kind: "column", key: "despair|column", paint: paintRuinColumn, variants: 2, minW: 1, maxW: 1.5, minH: 2, maxH: 5, top: 0.12, center: true };
const ARCH = { kind: "arch", key: "despair|arch", paint: (w, h, v) => paintArch(w, h, v), variants: 2, maxPiece: 4, minW: 2, maxW: 3.5, minH: 2.5, maxH: 4, top: 0.1 };
const TALL_ARCH = { kind: "arch", key: "despair|tallarch", paint: (w, h, v) => paintArch(w, h, v, true), variants: 2, maxPiece: 4, minW: 2.5, maxW: 4, minH: 4.5, maxH: 6, top: 0.1, center: true };
const PLINTH = { kind: "plinth", key: "despair|plinth", paint: paintPlinth, variants: 2, maxPiece: 4.5, minW: 2.5, maxW: 4.5, minH: 1.5, maxH: 3, top: 0.35 };
const FLOOR = { kind: "floorSlab", key: "despair|floor", paint: paintFloorSlab, variants: 2, maxPiece: 4, minW: 1.5, maxW: 4, minH: 0.5, maxH: 1, top: 0.3 };
const SPIRE = { kind: "spire", key: "despair|spire", paint: paintSpire, variants: 2, minW: 1, maxW: 2.5, minH: 1, maxH: 4.5, top: 0.1, center: true };

/** 擺放資料的一個物件 → 怎麼畫（null＝不畫）。種類（k）只當備用：名字分得比 KIND_RULES 細（同 #42，照名字在這裡處理）。 */
export function look(o) {
  if (o.h < 0.5 || o.b > FLOATING_B || SKIP.test(o.n)) return null;
  const n = o.n;
  if (/^SlicedRocks/.test(n)) return SHARD;
  if (/^Stone_Wall/.test(n)) return LOW_WALL;
  if (/^(Broken_Wall|Broken_Entrance)/.test(n)) return RUIN_WALL;
  if (/^Column_Broken/.test(n)) return COLUMN;
  if (/^Arch_Flying/.test(n)) return ARCH;
  if (/^Arch_\d+_Broken/.test(n)) return TALL_ARCH;
  if (/^Base_Floor_Broken/.test(n)) return FLOOR;
  if (/^Base_Broken/.test(n)) return PLINTH;
  if (/^Bio/.test(n)) return SPIRE;
  if (o.k === "bones") return null; // 巨獸頭骨（Buffalo_Skull）：三個的中心都在鏡頭那一側的空洞裡，本來就不放
  if (o.k === "bush") return null;
  return ROCK; // Rock8A、ShattRocks 與其他
}

/**
 * 照這間房的地形決定怎麼畫（placed.js 拿到的 look）：佔地中心在鏡頭那一側（往下掉的空洞）的不放——沉在空洞裡看不清楚，也省立牌（巨獸頭骨三個都在這裡）；
 * 南緣（腳底）落在地板上、中心在土坡上的（靠地板的大石、牆段，導航網格為它挖了洞）：腳底改放在佔地中心，不然 placed.js 會整塊跳過、地板邊留一個缺口。
 */
function onSlope(ter, o) {
  const k = vertex(ter, o.x, o.y);
  if (!ter.rise[k] && !ter.walk[k]) return null;
  const lk = look(o);
  if (!lk || lk.center || lk.fixed) return lk;
  const { ey } = extents(o.w, o.d, o.a);
  return onFloor(ter, o.x, o.y + (ey / 2) * 0.85) ? { ...lk, center: true } : lk;
}

// ---------------------------------------------------------------- 補滿

const cell = (key, paint, kind) => ({ key: `despair|fill|${key}`, paint, kind });
const BOULDERS = [[48, 40, 0], [64, 48, 1], [36, 32, 0]].map(([w, h, v]) => cell(`rock|${w}x${h}|${v}`, () => paintAshBoulder(w, h, v), "rock"));
const SHARDS = [[40, 56, 0], [32, 48, 1]].map(([w, h, v]) => cell(`shard|${w}x${h}|${v}`, () => paintShard(w, h, v), "shard"));
const TREES = [0, 1, 2].map((v) => cell(`tree|${v}`, () => paintCharredTree(v), "tree"));
const LOW_WALLS = [[56, 24, 0], [48, 24, 1]].map(([w, h, v]) => cell(`lowwall|${w}x${h}|${v}`, () => paintLowWall(w, h, v), "lowWall"));
const RUIN_WALLS = [[40, 48, 0], [48, 40, 1], [32, 56, 0]].map(([w, h, v]) => cell(`ruinwall|${w}x${h}|${v}`, () => paintRuinWall(w, h, v), "ruinWall"));
const COLUMNS = [[20, 56, 0], [20, 40, 1]].map(([w, h, v]) => cell(`column|${w}x${h}|${v}`, () => paintRuinColumn(w, h, v), "column"));
const BRAMBLES = [[40, 24, 0], [32, 20, 1], [48, 28, 2]].map(([w, h, v]) => cell(`bramble|${w}x${h}|${v}`, () => paintBramble(w, h, v), "bramble"));
const SPIRES = [[24, 48, 0]].map(([w, h, v]) => cell(`spire|${w}x${h}|${v}`, () => paintSpire(w, h, v), "spire"));

/** 這間房補滿的樣子（照擺放資料裡有什麼）：近的一份、遠的一份（遠的都是大塊的：碎牆堆、大石）。 */
const FLAVORS = {
  canyon: { near: [...BOULDERS, ...SHARDS, ...SHARDS, TREES[0], TREES[1]], far: [BOULDERS[0], BOULDERS[1], SHARDS[0]] },
  walled: { near: [...BOULDERS, ...LOW_WALLS, ...LOW_WALLS, SHARDS[0], ...TREES, SPIRES[0]], far: [BOULDERS[0], BOULDERS[1], LOW_WALLS[0]] },
  ruins: { near: [...RUIN_WALLS, ...RUIN_WALLS, ...COLUMNS, BOULDERS[0], BOULDERS[2], TREES[0], TREES[2]], far: [RUIN_WALLS[0], RUIN_WALLS[1], BOULDERS[1]] },
  thorns: { near: [...BRAMBLES, ...BRAMBLES, ...TREES, BOULDERS[0], BOULDERS[2], RUIN_WALLS[1]], far: [BOULDERS[0], BOULDERS[1], RUIN_WALLS[1], TREES[1]] },
};
/** 擺放資料 → 補滿的樣子。 */
export function flavorOf(objects) {
  if (objects.some((o) => /^(Arch|Column_Broken|Broken_Wall)/.test(o.n))) return "ruins";
  if (objects.some((o) => /^Stone_Wall/.test(o.n))) return "walled";
  if (objects.some((o) => /^(Rock8A|ShattRocks|SlicedRocks)/.test(o.n))) return "canyon";
  return "thorns"; // 只有埋在地下的藤（規格這幾間的邊界是荊棘）、或手做的舊房間
}

const vertex = (ter, x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);

// ---------------------------------------------------------------- 規格的地標

/** 地標放在 (ax, ay) 附近：最近的「已經升高的土坡、離地板 lo–hi 單位」的點（北邊優先：南邊是鏡頭那一側，算遠一點）。 */
function nearSlope(ter, ax, ay, lo, hi, north = 2) {
  let best = null;
  for (let k = 0; k < ter.dist.length; k++) {
    if (!ter.rise[k] || ter.dist[k] < lo || ter.dist[k] > hi) continue;
    const x = ter.x0 + (k % ter.cols) * ter.cell, y = ter.y0 + Math.floor(k / ter.cols) * ter.cell;
    if (ter.heightAt(x, y) < 0.3) continue;
    const d = Math.hypot(x - ax, (y - ay) * (y > ay ? north : 1));
    if (!best || d < best.d) best = { x, y, d };
  }
  return best;
}

/** 首領房的無舌巨鐘（場地正北的土坡上）、起點的歪斜小鐘架（出生點旁）、商人房的白布旗（商人旁）。 */
function landmarks(ctx) {
  const { room, terrain: ter } = ctx;
  const arena = room.layout?.arena;
  if (room.type === "boss" && arena) {
    const R = arena.r ?? Math.min(room.w, room.h) * 0.4;
    const p = nearSlope(ter, arena.at[0], arena.at[1] - R, 2.5, 5, 6);
    if (p) return [{ k: "greatBell", n: "GreatBell", x: p.x, y: p.y, w: 6, d: 2.5, a: 0, h: 6, b: 0 }];
  }
  if (room.type === "rest" && room.heroSpawn && !room.specRoom?.endsWith("a")) {
    const p = nearSlope(ter, room.heroSpawn.x, room.heroSpawn.y, 1.6, 3.2);
    if (p) return [{ k: "bellFrame", n: "BellFrame", x: p.x, y: p.y, w: 3.4, d: 1, a: 0, h: 3, b: 0 }];
  }
  if (room.type === "merchant" && room.altar) {
    const p = nearSlope(ter, room.altar.x, room.altar.y, 1, 2.4);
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

// ---------------------------------------------------------------- 地形與地面小物

/** 地形貼圖（scene_theme.js 的 terrainPixel）：土坡＝乾灰泥夾露出的石片；斷崖＝深色的空洞（往下越來越暗的灰紫岩層）；外圍深處＝更暗。T＝zone_despair.js 的 despair 主題。 */
function terrainPixel(T, kind, x, y) {
  const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "moss") { // 乾灰泥（主題的泥色，比可走的路面暗）＋一片片露出的石片（偏亮的灰粉、有一條暗的下緣）＋細的乾裂
    // 石片：每 16×8 的一格裡最多一片，位置與大小照雜湊抖動（不排成一排，才不會像磚牆）；下緣一排暗
    for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      const cx = (x >> 4) + ox, cy = (y >> 3) + oy, hx = cx & 3, hy = cy & 7; // 圖樣 64×64 會重複貼：雜湊照重複後的格算，接縫才連得起來
      if (hash2(hx, hy, 17) > 0.42) continue;
      const px = cx * 16 + 3 + hash2(hx, hy, 18) * 10, py = cy * 8 + 2 + hash2(hx, hy, 19) * 4, rx = 2.5 + hash2(hx, hy, 20) * 3, ry = 1.2 + hash2(hx, hy, 21) * 1.2;
      const dx = (x + 0.5 - px) / rx, dy = (y + 0.5 - py) / ry;
      if (dx * dx + dy * dy > 1) continue;
      if (dy > 0.55) return [44, 40, 52];
      const k = 0.88 + fine * 0.1 + (dy < -0.4 ? 0.08 : 0);
      return [104 * k, 90 * k, 98 * k];
    }
    const crack = hash2(x >> 1, y >> 3, 19) > 0.94 || hash2(x >> 3, y >> 1, 23) > 0.95;
    const b = T.dirt[Math.min(2, Math.floor(n * 2.2 + fine * 0.5))], k = (crack ? 0.55 : 0.78) + fine * 0.08;
    return [b[0] * k, b[1] * k, b[2] * k];
  }
  if (kind === "cliff") { // 空洞：暗灰紫的岩層，一層比一層暗（近黑）；偶爾一道直的裂縫
    const band = ((y + Math.round(hash2(x >> 3, 1, 29) * 2)) >> 2) % 3;
    if (hash2(x >> 1, y >> 4, 31) > 0.95) return [10, 9, 13];
    const k = (band === 0 ? 1.2 : band === 1 ? 1 : 0.8) * (0.85 + fine * 0.15);
    return [26 * k, 23 * k, 32 * k];
  }
  const k = 0.6 + fine * 0.15;
  return [18 * k, 16 * k, 23 * k];
}

/** 灰屑與碎鐘片（地面小物）：地板外那一圈平地上，自己的種子（不插進 planGround 那一串）。 */
function chips({ seed, terrain: ter, atlas, px: PX }) {
  const { next: rng } = createVisualRng((seed ^ 0xde5a1) >>> 0), out = [];
  const cells = [0, 1, 2].map((v) => atlas.cell(`despair|chip|${v}`, () => paintAshChip(v)));
  const { cell: cs, x0, y0, cols, rows } = ter;
  for (let r = 0; r < rows; r += 2) for (let c = 0; c < cols; c += 2) {
    const k = r * cols + c;
    if (ter.walk[k] || ter.heights[k] !== 0 || ter.dist[k] < 0.6) continue;
    if (rng() > 0.2) continue;
    const x = x0 + c * cs + (rng() - 0.5) * cs, y = y0 + r * cs + (rng() - 0.5) * cs, f = cells[rng() < 0.15 ? 2 : Math.floor(rng() * 2)];
    out.push({ id: `chip:${out.length}`, kind: "chip", frame: f.key, foot: { x, y }, footH: ter.heightAt(x, y), size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h }, lean: PITCH, sortY: y });
  }
  return out;
}

export const DESPAIR_SCENE = {
  // 給人看的說明（演示頁 /demos/hd2d_zones/ 與截圖集讀；#62）
  about: {
    title: "寂鐘原",
    text: "灰燼荒原：亂石峽谷（大石、切片岩）、矮石牆圍出的石牆房、斷柱與斷拱的廢墟、只有荊棘與焦黑枯樹的荊棘地。鏡頭那一側是深色的空洞，底下什麼都沒有。",
    notes: [
      "這一區原本的東西最多：遠一點的坡只留四成、只放大塊的（不然大房間會有三千多個）。",
      "地板中間被包住的小洞蓋上矮的骨刺、荊棘或碎石（原本是平的網，不蓋會是黑洞）；原本的巨獸頭骨都在空洞那一側，所以看不到。",
      "首領房北邊加了無舌的巨鐘（鐘前面的碎牆讓開）；起點加歪斜的小鐘架、商人旁加白布旗。高的拱與柱有高度上限。",
    ],
  },
  plant(ctx) {
    const ter = ctx.terrain, objects = PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? [];
    const placed = placeObjects(ctx, objects, (o) => onSlope(ter, o));
    const marks = placeObjects(ctx, landmarks(ctx), (o) => LANDMARK[o.k], { idPrefix: "landmark" });
    const flavorName = flavorOf(objects), flavor = FLAVORS[flavorName];
    placeObjects(ctx, holeFillers(ctx), () => HOLE_OF[flavorName], { idPrefix: "hole" });
    const taken = (x, y, half) => placed.avoid(x, y, half) || marks.avoid(x, y, half + 1.5);
    const distAt = (x, y) => ter.dist[vertex(ter, x, y)] ?? 0;
    // 鏡頭那一側是深色的空洞：斷崖底下不種東西（pit: false）
    fillScenery(ctx, flavor.near, { avoid: (x, y, half) => distAt(x, y) >= FAR_DIST || taken(x, y, half), pit: false });
    fillScenery(ctx, flavor.far, { avoid: (x, y, half) => distAt(x, y) < FAR_DIST || hash2(Math.round(x * 2), Math.round(y * 2), 447) > FAR_KEEP || taken(x, y, half), pit: false, idPrefix: "far" });
    // 首領房的巨鐘前面（南邊）讓出來：碎牆、斷柱擋在鐘前面就看不到地標
    const bell = ctx.trees.find((b) => b.kind === "greatBell");
    if (bell) for (let i = ctx.trees.length - 1; i >= 0; i--) { const b = ctx.trees[i]; if (b !== bell && Math.abs(b.foot.x - bell.foot.x) < bell.size.w / 2 + 0.5 && b.foot.y > bell.foot.y - 0.5 && b.foot.y < bell.foot.y + 4) ctx.trees.splice(i, 1); }
    // 鏡頭那一側（往下掉的空洞）不留任何立牌：長的物件切塊後有幾塊的腳底掉進空洞（照規則在地面以下，看不清楚），一起拿掉省立牌
    for (let i = ctx.trees.length - 1; i >= 0; i--) { const b = ctx.trees[i], k = vertex(ter, b.foot.x, b.foot.y); if (!ter.rise[k] && !ter.walk[k]) ctx.trees.splice(i, 1); }
  },
  terrainPixel,
  clutter: { extra: chips }, // 草叢照舊畫面主題的灰紫枯草（zone_despair.js 的 tufts）
  light: { fog: { color: [0.13, 0.12, 0.17], max: 0.3, belowMax: 0.85 } },
  snapshot: { room: "room.spec_0143", seed: 4144 },
};
