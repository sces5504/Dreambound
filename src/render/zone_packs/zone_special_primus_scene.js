// 樞光庭（Zone_Primus，區域檔名 pivotlight，主題 "pivotlight"）的 HD-2D 場景主題（issue #45）：懸在虛空裡的同心石庭。
//   景物：先照規格包碰撞物件的擺放資料放（src/content/scene_placements/pivotlight.js：規格的場景是村落庭園——石堆、樹籬、箱桶、木屋、石像——
//         只拿位置與大小，換成樞光庭的樣子：石堆／箱桶／原木＝直角石稜、樹籬＝折面石屏、拱廊柱＝刻度柱、石像＝刻度碑；浮在半空的拱頂、碰撞小方塊不畫），
//         房間的碰撞障礙（起點房的多面刻度柱 pivotPillar；舊的手做房間還有折面門廊、直角石稜）照舊畫面的畫法立起來（zone_special_arena_scene.js 的 landmarkCards），
//         再補滿：離地板近的土坡（深色外環）種直角石稜與少數刻度柱；鏡頭那一側往下看是虛空，斷崖底下漂著折面石板碎塊（同舊畫面的邊界）。
//   規格的地標：首領房的大型開口環（場地外圍一圈環石，南邊鏡頭那一側是缺口）、終局區走道兩旁的刻度柱（淡金光，從門檻一路到光柱）、門廊的門兩旁的折面門廊石屏。
//   地形貼圖：土坡＝深色外環（暗的方形石板，偶爾一塊的上緣留一條亮線）；斷崖＝虛空（近黑的靛色、零星的星點）；霧＝暗靛、往下幾乎蓋滿。
// 呼叫者：zone_special.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/E6_PIVOTLIGHT.md。

import { hash2 } from "../pixel.js";
import { placeObjects } from "../hd2d/placed.js";
import { fillScenery } from "../hd2d/scenery_fill.js";
import { paintPrism, paintScreen, paintPost, paintRingStone, paintPivotStele, paintVoidShard } from "./zone_special_primus_scene_sprites.js";
import { landmarkCards } from "./zone_special_arena_scene.js";
import PLACEMENTS from "../../content/scene_placements/pivotlight.js";

/** 底部離地板超過這個高度的物件＝浮在半空的（規格的拱頂 Arch_Alley_Rounded，底部 4.9）：立牌的腳底一定貼地，不畫。 */
export const FLOATING_B = 1;
/** 刻度柱的淡金光（終局區走道、補滿的少數幾根）。 */
const POST_LIGHT = { r: 2.6, color: [1, 0.88, 0.62], intensity: 0.42, lift: 2.4 };

const PRISM = { kind: "prism", key: "pivot|prism", paint: (w, h, v) => paintPrism(w, h, v), variants: 3, maxPiece: 3.5, minW: 0.8, maxW: 3.5, minH: 0.6, maxH: 2.6, top: 0.45 };
const BLOCK = { ...PRISM, key: "pivot|block", maxPiece: 4.5, maxW: 4.5, minH: 1.6, maxH: 3.6 }; // 大的建築（規格的木屋、牆）：大塊的石稜
const SCREEN = { kind: "screen", key: "pivot|screen", paint: (w, h, v) => paintScreen(w, h, v), variants: 2, maxPiece: 3.5, minW: 1.5, maxW: 3.5, minH: 1.6, maxH: 3.4, top: 0.25 };
const POST = { kind: "pivotPillar", key: "pivot|post", paint: (w, h, v) => paintPost(w, h, v), variants: 3, minW: 1, maxW: 1.6, minH: 2.4, maxH: 4, top: 0.15, center: true };
const STELE = { kind: "stele", key: "pivot|stele", paint: (w, h, v) => paintPivotStele(w, h, v), minW: 1.2, maxW: 2, minH: 2, maxH: 3.6, top: 0.3, center: true };

/** 擺放資料的一個物件 → 怎麼畫（placed.js 的 look；null＝不畫）。 */
function look(o) {
  if (o.h < 0.5 || o.b > FLOATING_B) return null; // 平貼在地上的鋪石、草地；浮在半空的拱頂
  if (o.k === "bridge" || o.k === "stairs") return null;
  if (o.k === "bush") return SCREEN; // 樹籬
  if (o.k === "pillar") return POST; // 拱廊柱
  if (o.k === "statue") return STELE;
  if (o.k === "wall" || (o.k === "structure" && Math.max(o.w, o.d) > 6)) return BLOCK; // 大的建築（門廊的木屋另外處理：porchFacade）
  if (o.k === "other") return /^fi_vil_container_sack/.test(o.n) ? PRISM : null; // 麻袋堆照石稜畫；碰撞小方塊、膠囊、告示牌、長椅、樹的球不畫
  return PRISM; // 石堆、箱桶、推車、原木、柵欄
}

// ---------------------------------------------------------------- 補滿

const PRISMS = [[32, 32, 0], [48, 40, 1], [24, 24, 2], [40, 48, 3]].map(([w, h, v]) => ({ key: `pivot|prism|${w}x${h}|${v}`, paint: () => paintPrism(w, h, v), kind: "prism" }));
const POSTS = [0, 1].map((v) => ({ key: `pivot|post|24x56|${v}`, paint: () => paintPost(24, 56, v), kind: "pivotPillar" }));
/** 離地板近的土坡（深色外環）：石稜多、刻度柱偶爾。 */
const FILL_NEAR = [...PRISMS, ...PRISMS, POSTS[0]];
/** 斷崖底下的虛空：漂浮的折面石板碎塊。 */
const FILL_VOID = [22, 28, 34, 40].map((s, v) => ({ key: `pivot|shard|${s}|${v}`, paint: () => paintVoidShard(s, v + 3), kind: "shard" }));
/** 土坡離地板多遠以內才種（深處留著暗的石板外環）。 */
const NEAR_DIST = 7;

const vertex = (ter, x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);
const xyOf = (ter, k) => ({ x: ter.x0 + (k % ter.cols) * ter.cell, y: ter.y0 + Math.floor(k / ter.cols) * ter.cell });
/** (x, y) 是不是「已經升高的土坡、離地板 lo–hi 單位」。 */
const onBank = (ter, x, y, lo, hi) => { const k = vertex(ter, x, y); return k >= 0 && k < ter.dist.length && ter.rise[k] && ter.dist[k] >= lo && ter.dist[k] <= hi && ter.heightAt(x, y) >= 0.3; };

// ---------------------------------------------------------------- 規格的地標

/** 首領房的大型開口環：場地外圍 24 個位置，各自往外找第一個「升高的土坡、離地板 1.6–4 單位」的點；南邊是鏡頭那一側（斷崖）找不到＝環的缺口。 */
function openRing(ctx) {
  const { room, terrain: ter } = ctx, arena = room.layout?.arena;
  if (room.type !== "boss" || !arena) return [];
  const [cx, cy] = arena.at, R = arena.r ?? Math.min(room.w, room.h) * 0.4, out = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (let r = R * 0.8; r < R * 1.6; r += 0.5) {
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (!onBank(ter, x, y, 1.6, 4)) { if (ter.dist[vertex(ter, x, y)] > 4) break; continue; }
      out.push({ k: "ringStone", n: "OpenRing", x, y, w: 1, d: 1, a: 0, h: 5, b: 0, v: i % 2 });
      break;
    }
  }
  return out;
}
const RINGS = [0, 1].map((v) => ({ kind: "ringStone", fixed: { key: `pivot|ring|${v}`, paint: () => paintRingStone(v) } }));

/** 終局區（首領房平移過來的那一段：門檻 → 光柱的走道）：每 6 單位一對刻度柱，各自從走道中線往外找第一個「升高的土坡、離地板 1.2–3 單位」的點。 */
function endingPosts(ctx) {
  const E = ctx.room.layout?.ending ?? null;
  if (!E) return [];
  const ter = ctx.terrain, [px] = E.pillar, lo = Math.min(E.pillar[1], E.threshold[1]), hi = Math.max(E.pillar[1], E.threshold[1]), out = [];
  for (let y = lo + 2; y <= hi; y += 6) for (const side of [-1, 1]) {
    for (let dx = 1; dx < 14; dx += 0.5) {
      const x = px + side * dx;
      if (!onBank(ter, x, y, 1.2, 3)) continue;
      out.push({ k: "post", n: "EndingPost", x, y, w: 1.4, d: 1.4, a: 0, h: 3.6, b: 0 });
      break;
    }
  }
  return out;
}
const ENDING_POST = { kind: "pivotPillar", fixed: { key: "pivot|post|ending", paint: () => paintPost(24, 64, 1) }, light: POST_LIGHT };

/** 門廊：敲門的門（room.exitAt，exitKind "primusDoor"）兩旁各一面折面門廊石屏：門的左、右各往外找第一個「升高的土坡、離地板 1–3 單位」的點。 */
function porchFolds(ctx) {
  const { room, terrain: ter } = ctx;
  if (room.exitKind !== "primusDoor" || !room.grid) return [];
  const door = room.exitAt, out = [];
  for (const side of [-1, 1]) {
    let best = null;
    for (let k = 0; k < ter.dist.length; k++) {
      const p = xyOf(ter, k);
      if ((p.x - door.x) * side < 1.5 || Math.abs(p.y - door.y) > 3 || !onBank(ter, p.x, p.y, 1, 3)) continue;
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

const FOLD = { kind: "porchFold", fixed: { key: "pivot|fold", paint: () => paintScreen(40, 72, 1) } }; // 舊畫面的 paintPorchFold 貼著格邊畫、左右沒有外框：新畫面用同樣樣子的折面石屏（高一點）

// ---------------------------------------------------------------- 地形

/** 地形貼圖（scene_theme.js 的 terrainPixel）：土坡＝深色外環（暗的方形石板，偶爾一塊的上緣一條亮線）；斷崖＝虛空（近黑的靛、零星星點）；外圍深處更暗。 */
function terrainPixel(T, kind, x, y) {
  const fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "moss") {
    const col = x >> 4, row = y >> 4, seam = (x & 15) === 0 || (y & 15) === 0;
    const k = 0.86 + hash2(col, row, 17) * 0.18 + fine * 0.06;
    if (seam) return [16, 18, 32];
    if ((y & 15) === 1 && hash2(col, row, 23) > 0.8) return [70, 82, 110]; // 外框的亮線（暗一點，不搶可走的地板）
    return [28 * k, 32 * k, 54 * k];
  }
  if (kind === "cliff") {
    const star = hash2(x, y, 31) > 0.996;
    if (star) return hash2(x, y, 37) > 0.6 ? [190, 176, 140] : [130, 144, 170];
    const k = 0.8 + fine * 0.2;
    return [12 * k, 13 * k, 26 * k];
  }
  const k = 0.75 + fine * 0.2;
  return [10 * k, 11 * k, 20 * k];
}

/** 草叢（地面小物）：石縫裡的藍灰細草，陽光下那一組帶淡金（舊畫面的主題沒給，照預設是暮穗林的綠草；只給新畫面）。 */
const TUFTS = [
  ["#181c30", "#262c48", "#3a4466"],
  ["#1a1a30", "#2a2a4a", "#424468"],
  ["#161e2c", "#233040", "#364a5e"],
  ["#3a3a4a", "#6e6a6a", "#b8a984"],
];

export const PIVOT_SCENE = {
  // 給人看的說明（演示頁 /demos/hd2d_zones/ 與截圖集讀；#62）
  about: {
    title: "樞光庭",
    text: "懸在虛空裡的同心石庭：方形石板、直角石稜、斜折的石屏、帶淡金刻度的六角柱。土坡是深色的外環，鏡頭那一側是近黑的虛空，漂著折面石板的碎塊、零星星點。",
    notes: [
      "原本的資料是村落庭園（石堆、樹籬、木箱、木屋），只拿位置與大小，換成樞光庭的樣子；平貼在地上的鋪石、浮在半空的拱頂不畫。",
      "起點房的多面刻度柱帶淡金光；門廊的木屋不畫，改成門後一排折面石屏，門的兩旁再各一面。",
      "首領房外圍一圈高的環石，南邊（鏡頭那一側）是缺口＝規格的「開口環」；終局走道兩旁每 6 單位一對發光的刻度柱。",
      "石縫裡的草是藍灰色（舊畫面照預設是綠草）。",
    ],
  },
  plant(ctx) {
    const ter = ctx.terrain, room = ctx.room;
    const objects = [...(PLACEMENTS[room.specRoom?.slice(5)] ?? []).filter((o) => !isHouse(o)), ...openRing(ctx), ...endingPosts(ctx), ...porchFolds(ctx), ...porchFacade(ctx), ...holes(ctx)];
    const placed = placeObjects(ctx, objects, (o) => (o.k === "ringStone" ? RINGS[o.v] : o.k === "post" ? ENDING_POST : o.k === "porchFold" ? FOLD : o.k === "facade" ? FACADE : o.k === "hole" ? HOLE : look(o)));
    const marks = landmarkCards(ctx, { pivotPillar: POST_LIGHT }); // 房間的碰撞障礙（起點房的多面刻度柱，淡金光）
    const taken = (x, y, half) => placed.avoid(x, y, half) || marks.avoid(x, y, half);
    const distAt = (x, y) => ter.dist[vertex(ter, x, y)] ?? 0;
    fillScenery(ctx, FILL_NEAR, { avoid: (x, y, half) => distAt(x, y) > NEAR_DIST || hash2(Math.round(x * 2), Math.round(y * 2), 457) > 0.55 || taken(x, y, half), pit: false });
    fillScenery(ctx, FILL_VOID, { avoid: (x, y) => ter.rise[vertex(ter, x, y)] === 1 || distAt(x, y) < 3.5 || hash2(Math.round(x * 2), Math.round(y * 2), 461) > 0.5, idPrefix: "void" });
  },
  terrainPixel,
  clutter: { tufts: TUFTS },
  light: { fog: { color: [0.1, 0.11, 0.22], max: 0.3, belowMax: 0.88 } },
  snapshot: { room: "room.spec_0055", seed: 4145 }, // 門廊（房間池裡唯一一間 combat；樞光庭頁面的「第一間戰鬥房＝快照」）
};
