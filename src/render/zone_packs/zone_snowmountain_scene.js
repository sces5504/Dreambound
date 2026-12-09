// 霜燧峰（Zone_SnowMountain，主題 "snowmountain"）的 HD-2D 場景主題（issue #42）：積雪的山脊。
//   景物：先照規格包碰撞物件的擺放資料放（src/content/scene_placements/frostflint.js：碎岩、冰晶、黑曜石晶簇、圖騰柱、浮冰、雪崖、柵欄、木桶、柴堆），
//         再在土坡上補滿一層（積雪雪松、積雪岩、小冰晶；避開已經放了東西的地方），斷崖底下稀稀落落幾棵暗的雪松（看下去的山谷）；
//         規格的地標：首領房外圍一圈冰岩冠、起點房出生點旁的矮石避風牆。
//   地形貼圖：土坡＝低對比的雪面夾短短的藍灰石脊（比可走的壓實雪暗）；斷崖＝深裂縫（深藍的冰壁、幾道直的冰紋）；外圍深處更暗。
//   地面小物：草叢用區域主題的覆雪枯草（不另給）＋地板外那一圈平地的小雪堆與冰屑。光：大的冰晶發淡淡的冷光；霧＝冷的藍灰。
// 呼叫者：zone_snowmountain.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/E3_FROSTFLINT.md。

import { hash2, createVisualRng, PixelBuffer } from "../pixel.js";
import { placeObjects } from "../hd2d/placed.js";
import { fillScenery } from "../hd2d/scenery_fill.js";
import { paintStele, paintColumn, paintFence } from "../sprites/scenery_kit.js";
import {
  paintSnowPine, paintSnowRock, paintCrystal, paintTotem, paintIceFloe, paintBarrel, paintLogs, paintIceCrown, paintWindbreak, withSnow,
  FROST_KIT, FROST_ICE, FROST_OBSIDIAN, FROST_SNOW, FROST_WOOD, FROST_OUTLINE,
} from "./zone_snowmountain_scene_sprites.js";
import PLACEMENTS from "../../content/scene_placements/frostflint.js";
import { PITCH } from "../hd2d/camera.js";

const PINES = [0, 1, 2, 3].map((v) => ({ key: `snow|pine|${v}`, paint: () => paintSnowPine(v), kind: "tree" }));
const FILL_ROCKS = [[40, 32, 0], [56, 40, 1], [28, 24, 2]].map(([w, h, v]) => ({ key: `snow|rock|${w}x${h}|${v}`, paint: () => paintSnowRock(w, h, v), kind: "rock" }));
const FILL_ICE = [[24, 32, 0], [32, 40, 1]].map(([w, h, v]) => ({ key: `snow|ice|${w}x${h}|${v}`, paint: () => paintCrystal(w, h, v), kind: "crystal" }));
/** 補滿用的立牌（照雜湊平均挑：雪松多、岩石與冰晶少一點）。 */
const FILL = [...PINES, PINES[0], PINES[2], ...FILL_ROCKS, FILL_ICE[0]];
/** 大的冰晶發的冷光（每間房只有幾個，不搶英雄的光）。 */
const ICE_LIGHT = { r: 2.6, color: [0.55, 0.78, 1], intensity: 0.32, lift: 1 };

/** 擺放資料的一個物件 → 怎麼畫（placed.js 的 look；null＝不畫）。名稱分錯的幾個在這裡照名稱改（KIND_RULES 不動）。 */
function look(o) {
  const name = o.n;
  if (o.k === "bridge" || o.k === "stairs") return null; // 能走
  if (/BridgeMiddle|IceLakeShore/.test(name)) return null; // 名字分到 crystal（Bridge「gem」iddle、Sh「ore」）：其實是橋與湖岸，能走
  if (o.h < 0.5) return null; // 平貼在地上的碎石、冰屑
  if (o.k === "other") {
    if (/^Pedestal/.test(name)) return { kind: "stele", key: "snow|pedestal", paint: (w, h, v) => withSnow(paintStele(w, h, v, FROST_KIT, "flat"), 2, v), minW: 1.2, maxW: 2, minH: 1.5, maxH: 3.6, top: 0.3, center: true };
    return null; // 碰撞小方塊、矛、晾魚架、看不出是什麼的
  }
  if (o.k === "crystal") {
    const obsidian = /obsidian/i.test(name);
    const big = !obsidian && o.h >= 2 && /mineral|icecrystal|metal|pillarshard/i.test(name);
    return {
      kind: "crystal", key: obsidian ? "snow|obsidian" : "snow|crystal", paint: (w, h, v) => paintCrystal(w, h, v, obsidian ? FROST_OBSIDIAN : FROST_ICE),
      maxPiece: 3, minW: 0.6, maxW: 3.5, minH: 0.6, maxH: 4, top: 0.25, center: o.w < 1.5,
      ...(big ? { light: ICE_LIGHT } : {}),
    };
  }
  if (o.k === "ice") {
    if (/floe/i.test(name)) return { kind: "ice", key: "snow|floe", paint: (w, h, v) => paintIceFloe(w, h, v), maxPiece: 3.5, minW: 1, maxW: 4, minH: 0.6, maxH: 1.6, top: 0.5 };
    // 雪崖、冰屑堆：大塊的積雪岩
    return { kind: "rock", key: "snow|cliffrock", paint: (w, h, v) => paintSnowRock(w, h, v), maxPiece: 5, minW: 1, maxW: 5.5, minH: 0.8, maxH: 4.5, top: 0.55 };
  }
  if (o.k === "pillar") {
    if (/totem/i.test(name)) return { kind: "totem", key: "snow|totem", paint: (w, h, v) => paintTotem(w, h, v), minW: 0.8, maxW: 1.6, minH: 2, maxH: 4.5, top: 0.15, center: true };
    return { kind: "post", key: "snow|post", paint: (w, h, v) => withSnow(paintColumn(w, h, v, { ...FROST_KIT, pal: FROST_WOOD }), 2, v), minW: 0.5, maxW: 0.8, minH: 1.5, maxH: 3, top: 0.15, center: true };
  }
  if (o.k === "fence") {
    if (/Rounded_Big/.test(name)) return null; // 繞場地一大圈的弧形欄杆：佔地是整個圓的外框，切塊會變成一條直線穿過場地（現在的切塊剛好都落在地板或斷崖被擋掉，這一行是保險）
    if (/Staircase/.test(name)) return null; // 往下走的樓梯兩旁的欄杆：模擬是平的、沒有樓梯，畫出來是斷崖邊上一個個側著的小柵欄
    return { kind: "fence", key: "snow|fence", paint: (w, h, v) => withSnow(paintFence(w, h, v, FROST_KIT), 1, v), maxPiece: 2.2, minW: 1, maxW: 2.4, minH: 0.9, maxH: 1.3, top: 0.1 };
  }
  if (o.k === "structure") {
    if (/barrel/i.test(name)) return { kind: "barrel", key: "snow|barrel", paint: (w, h, v) => paintBarrel(w, h, v), maxPiece: 2.4, minW: 0.8, maxW: 2.4, minH: 0.8, maxH: 1.4, top: 0.25, center: true };
    return null; // 船、鷹架、塔：只剩碰撞框，看不出樣子
  }
  if (o.k === "wall" || o.k === "tree") { // 原木牆、柴堆（pf_logpile 被分到 tree）
    if (o.b > 1) return null; // 浮在空中的那截牆角
    return { kind: "logs", key: "snow|logs", paint: (w, h, v) => paintLogs(w, h, v), maxPiece: 3, minW: 1, maxW: 3, minH: 0.8, maxH: 2.4, top: 0.35 };
  }
  if (/runestone/i.test(name) && o.h >= 1.2) return { kind: "stele", key: "snow|rune", paint: (w, h, v) => withSnow(paintStele(w, h, v, FROST_KIT, "round"), 2, v), minW: 1, maxW: 2.4, minH: 1.2, maxH: 3.2, top: 0.25 };
  // 岩石（碎岩、礫石）
  return { kind: "rock", key: "snow|rock", paint: (w, h, v) => paintSnowRock(w, h, v), maxPiece: 5, minW: 0.8, maxW: 5.5, minH: 0.6, maxH: 4, top: 0.55 };
}

/** 首領房：場地外圍一圈冰岩冠（規格「首領房以冰岩冠環繞」）；站在土坡上、離可走格 1.6–4 單位，每隔一段缺一個。 */
function bossCrowns(ctx) {
  const { room, terrain: ter } = ctx;
  const arena = room.layout?.arena;
  if (room.type !== "boss" || !arena) return [];
  const [cx, cy] = arena.at, out = [];
  const R = arena.r ?? Math.min(room.w, room.h) * 0.4; // 規格的場地沒有半徑：照房間大小估
  for (let i = 0; i < 24; i++) {
    if (i % 3 === 2) continue;
    const a = (i / 24) * Math.PI * 2;
    for (let r = R * 0.6; r < R * 1.6; r += 0.5) { // 從場地往外找第一個「土坡上、離地板夠遠」的點
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      const c = Math.round((x - ter.x0) / ter.cell), rr = Math.round((y - ter.y0) / ter.cell), k = rr * ter.cols + c;
      if (k < 0 || k >= ter.dist.length || !ter.rise[k] || ter.dist[k] < 1.6 || ter.heightAt(x, y) < 0.3) continue;
      if (ter.dist[k] > 4) break;
      out.push({ k: "crown", n: "IceCrown", x, y, w: 2.6, d: 1.6, a: 0, h: 2.4 + hash2(i, 5, 79) * 0.8, b: 0 });
      break;
    }
  }
  return out;
}
const CROWN = { kind: "crown", key: "snow|crown", paint: (w, h, v) => paintIceCrown(w, h, v), variants: 2, minW: 2.6, maxW: 2.6, minH: 2.4, maxH: 3.2, top: 0.3, center: true, light: { r: 3, color: [0.55, 0.8, 1], intensity: 0.4, lift: 1.2 } };

/** 起點房：英雄出生點旁的矮石避風牆（規格「起點設矮石避風牆」）：離出生點最近的「土坡上、離地板 1.2–2.6 單位」的點（北邊優先）。 */
function startWindbreak(ctx) {
  const { room, terrain: ter } = ctx;
  if (room.type !== "rest" || !room.heroSpawn || room.specRoom?.endsWith("a")) return [];
  let best = null;
  for (let k = 0; k < ter.dist.length; k++) {
    if (!ter.rise[k] || ter.dist[k] < 1.2 || ter.dist[k] > 2.6) continue;
    const x = ter.x0 + (k % ter.cols) * ter.cell, y = ter.y0 + Math.floor(k / ter.cols) * ter.cell;
    if (ter.heightAt(x, y) < 0.3 || ter.heightAt(x, y + 0.5) < 0.3) continue; // 土坡跟斷崖的交界（還沒升高）：牆會掉到鏡頭那一側
    const d = Math.hypot((x - room.heroSpawn.x) * 1.4, (y - room.heroSpawn.y) * (y > room.heroSpawn.y ? 2 : 1)); // 北邊優先（畫面上方看得清楚；南邊是鏡頭那一側）
    if (!best || d < best.d) best = { x, y, d };
  }
  return best ? [{ k: "windbreak", n: "Windbreak", x: best.x, y: best.y, w: 5.5, d: 1, a: 0, h: 1.2, b: 0 }] : [];
}
const WINDBREAK = { kind: "wall", key: "snow|windbreak", paint: (w, h, v) => paintWindbreak(w, h, v), variants: 1, maxPiece: 6, minW: 5.5, maxW: 5.5, minH: 1.2, maxH: 1.2, top: 0.4 };

/** 地形貼圖（scene_theme.js 的 terrainPixel）：土坡＝低對比的雪面夾藍灰石脊；斷崖＝深裂縫的冰壁；外圍深處更暗。T＝ground.js 的 snowmountain 主題。 */
function terrainPixel(T, kind, x, y) {
  const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "moss") { // 雪面：低對比的顆粒；偶爾一段短短的藍灰石脊（斜的一條，2 像素高）
    const ridge = hash2(x >> 4, y >> 3, 19) > 0.78 && Math.abs(((x + (y >> 1)) & 15) - 8) < 4 && (y & 3) < 2;
    if (ridge) return fine > 0.5 ? [58, 70, 96] : [46, 56, 80];
    const k = 0.84 + n * 0.1 + fine * 0.06;
    return [96 * k, 114 * k, 138 * k];
  }
  if (kind === "cliff") { // 深裂縫：深藍的冰壁，幾道直的淺色冰紋
    const streak = hash2(x >> 1, 3, 23) > 0.86 && hash2(x >> 1, y >> 3, 29) > 0.3;
    if (streak) return [54, 78, 104];
    const k = 0.75 + n * 0.25;
    return [22 * k, 30 * k, 48 * k];
  }
  const k = 0.6 + fine * 0.15;
  return [12 * k, 15 * k, 26 * k];
}

/** 小雪堆與冰屑（地面小物）：地板外那一圈平地上，自己的種子（不插進 planGround 那一串）。 */
function snowLumps({ seed, terrain: ter, atlas, px: PX }) {
  const { next: rng } = createVisualRng((seed ^ 0x5a0f1) >>> 0), out = [];
  const cells = [0, 1, 2].map((v) => atlas.cell(`snow|lump|${v}`, () => paintLump(v)));
  const { cell, x0, y0, cols, rows } = ter;
  for (let r = 0; r < rows; r += 2) for (let c = 0; c < cols; c += 2) {
    const k = r * cols + c;
    if (ter.walk[k] || ter.heights[k] !== 0 || ter.dist[k] < 0.6) continue;
    if (rng() > 0.2) continue;
    const x = x0 + c * cell + (rng() - 0.5) * cell, y = y0 + r * cell + (rng() - 0.5) * cell, f = cells[Math.floor(rng() * cells.length)];
    out.push({ id: `lump:${out.length}`, kind: "lump", frame: f.key, foot: { x, y }, footH: ter.heightAt(x, y), size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h }, lean: PITCH, sortY: y });
  }
  return out;
}
/** 小雪堆（變體 0、1）或一小塊冰屑（變體 2）。 */
function paintLump(v) {
  const w = 6 + v * 2, h = 3 + v, b = new PixelBuffer(w + 2, h + 2);
  const P = v === 2 ? [FROST_ICE[2], FROST_ICE[3], FROST_ICE[4]] : [FROST_SNOW[1], FROST_SNOW[3], FROST_SNOW[4]];
  b.ellipse(1 + w / 2, 1 + h / 2, w / 2, h / 2, P[1], (dx, dy) => (dx + dy < -0.4 ? P[2] : dx + dy < 0.3 ? P[1] : P[0]));
  b.outline(FROST_OUTLINE);
  return { buf: b, ax: Math.round(1 + w / 2), ay: h + 1 };
}

export const SNOW_SCENE = {
  // 給人看的說明（演示頁 /demos/hd2d_zones/ 與截圖集讀；#62）
  about: {
    title: "霜燧峰",
    text: "雪山：積雪的雪松、冰晶、圖騰柱，東西頂上都鋪一層雪。鏡頭那一側是深裂縫，裂縫底下是霧裡的暗色雪松（像山谷）。",
    notes: [
      "土坡上的雪畫得比可走的雪暗，戰場才分得出來（沒有畫成全白）。",
      "首領房外圍一圈發冷光的冰岩冠，只有北半圈；起點加避風石牆。",
      "首領房與起點房南半邊幾乎都是裂縫，畫面下半是一大片糊掉的雪松。",
      "往下走的樓梯兩旁的欄杆不畫（遊戲裡沒有樓梯）。",
    ],
  },
  plant(ctx) {
    const objects = [...(PLACEMENTS[ctx.room.specRoom?.slice(5)] ?? []), ...bossCrowns(ctx)];
    const placed = placeObjects(ctx, objects, (o) => (o.k === "crown" ? CROWN : look(o)));
    const wall = placeObjects(ctx, startWindbreak(ctx), () => WINDBREAK, { idPrefix: "windbreak" });
    fillScenery(ctx, FILL, { avoid: (x, y, half) => placed.avoid(x, y, half) || wall.avoid(x, y, half) });
  },
  terrainPixel,
  clutter: { extra: snowLumps },
  light: { fog: { color: [0.16, 0.2, 0.28], max: 0.45, belowMax: 0.8 } },
  snapshot: { room: "room.spec_0088", seed: 4142 },
};
