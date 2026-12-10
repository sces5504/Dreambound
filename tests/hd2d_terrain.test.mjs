// HD-2D 暮穗林的地形與景物（issue #32；施工筆記 docs/hd2d/S4_DUSKHUSK_TERRAIN.md）。全部用暮穗林的每一間原版房（一般、商人、起點、首領房、首領前廳）：
//   1. 鏡頭那一側沒有升高的地形：從每個可走點往鏡頭（真的鏡頭姿態：三種寬高比、縮放 0.8／1）拉一條視線，沿路的地形都在視線下面；
//   2. 可走範圍的邊界跟模擬的碰撞一致：可走格（含畫出來的地板多出的一格）是平的；離可走格夠遠的地方看得出不能走（升高或下沉）；
//   3. 沒有破洞：鏡頭在房間裡任何位置（含被邊界擋住的角落、比畫面小的房間）看到的範圍都在地形裡，連最低的斷崖底也是；
//   4. 景物擺法：樹從地形資料決定——不站在可走範圍上、站在地面上（土坡上的樹腳底貼地；斷崖下的樹整棵在地面高度以下）；同一間房同一個種子結果一樣；
//   5. 進房時建一次：戰鬥中每一幀拿到的是同一份場景（同一個物件），換房才重建。
// 紅燈時：訊息寫哪一間房、哪一點被擋住／露出來。

import { cameraPose, groundToScreen, pointToScreen } from "../src/render/hd2d/camera.js";
import { terrainDepth, treeDepth, cardDepth, pointFromDepth } from "../src/render/hd2d/depth_rule.js";
import { buildTerrain } from "../src/render/hd2d/terrain.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { sceneOf, reliefOf } from "../src/render/hd2d/scene_theme.js";
import { FLAT } from "../src/render/hd2d/terrain.js";
import { SURF } from "../src/render/hd2d/surface_field.js";
import { vertexAt } from "../src/render/hd2d/relief_kit.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { DT } from "../src/sim/world.js";
import { sharedContent, emptyRoom, advance, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { walkCells, edgeCells, focusFor, standSpots, rayHit, screenBox, zoneRoomIds, zoneRuleTests } from "./hd2d_zone_rules.mjs"; // 看畫面的幾何工具（各區共用，#39）
import { retire } from "./hd2d_retired.mjs";
import { describeView } from "./hd2d_zone_rules.mjs";
import { floorIntrusion, INTRUDE_MAX } from "../src/render/hd2d/measured_props.js";

const content = sharedContent();
const zone = content.get("zone.duskhusk");

/** 暮穗林的每一間原版房＋首領前廳。 */
const duskhuskRoomIds = () => zoneRoomIds("zone.duskhusk", content);
const worlds = new Map();
const worldOf = (id) => { if (!worlds.has(id)) worlds.set(id, emptyRoom({ room: id, seed: 4100 + worlds.size, encounter: "none" })); return worlds.get(id); };
const terrains = new Map();
const terrainOf = (id) => { if (!terrains.has(id)) { const w = worldOf(id); terrains.set(id, buildTerrain(w.room, w.roomSeed, reliefOf(sceneOf(w.room.theme), w.room))); } return terrains.get(id); };

const ASPECTS = [4 / 3, 16 / 9, 21 / 9];
const ZOOMS = [0.8, 1];

/** 從鏡頭沿螢幕比例 (nx, ny) 的視線往前走，直到碰到地形；回傳碰到的點、碰到之前有沒有一直在地形範圍裡。 */
function marchToTerrain(pose, ter, nx, ny, lo, hi) {
  const ndcX = nx * 2 - 1, ndcY = 1 - ny * 2;
  const { forward: f, right: r, up: u } = pose;
  const d = [0, 1, 2].map((i) => f[i] + r[i] * ndcX * pose.tanX + u[i] * ndcY * pose.tanY);
  const step = 0.25 / Math.hypot(d[0], d[2]);
  for (let k = 0; k < 1e4; k += step) {
    const x = pose.eye[0] + d[0] * k, h = pose.eye[1] + d[1] * k, y = pose.eye[2] + d[2] * k;
    if (h > 30) continue; // 還在很高的地方
    const inside = x >= lo.x && y >= lo.y && x <= hi.x && y <= hi.y;
    if (!inside) return { inside: false, x, y };
    if (h <= ter.heightAt(x, y)) return { inside: true, x, y };
  }
  return { inside: false, x: NaN, y: NaN };
}

const roomIds = duskhuskRoomIds();

/** 被可走格包圍的不可走區塊（模擬的格；連到格子外緣的不算）：[{ cells: [格的序號], box }]。 */
function enclosedPatches(room) {
  const g = room.grid, N = g.cols * g.rows, seen = new Uint8Array(N), out = [];
  for (let i = 0; i < N; i++) {
    if (g.walk[i] || seen[i]) continue;
    const cells = [], stack = [i]; seen[i] = 1;
    let edge = false;
    while (stack.length) {
      const j = stack.pop(), c = j % g.cols, r = (j / g.cols) | 0;
      cells.push(j);
      if (c === 0 || r === 0 || c === g.cols - 1 || r === g.rows - 1) edge = true;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dc, rr = r + dr, q = rr * g.cols + cc;
        if (cc >= 0 && rr >= 0 && cc < g.cols && rr < g.rows && !g.walk[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
      }
    }
    if (!edge) out.push({ cells });
  }
  return out;
}

const sceneries = new Map();
/** 這個世界的景物（fresh＝不用快取，重建一份）。 */
function sceneryOf(world, fresh = false) {
  if (fresh || !sceneries.has(world)) sceneries.set(world, buildScenery(world, { atlas: createAtlas() }));
  return sceneries.get(world);
}

export default retire("hd2d_terrain", {
  ...zoneRuleTests("zone.duskhusk"), // 各區共用的規則（決定 15–18、地形補充包 ACCEPTANCE 第 2、5、7 條；審查修正 R9 #4、#5）

  "暮穗林的房間齊全：一般、商人、起點、首領房、首領前廳都在測試範圍裡": (t) => {
    const types = new Set(roomIds.map((id) => worldOf(id).room.type ?? content.get(id).params.type));
    t.ok(roomIds.length >= 20, `房間數 ${roomIds.length}`);
    t.ok(roomIds.includes(zone.params.roomPools.boss[0]), "首領房");
    t.ok(roomIds.includes(content.get(zone.params.roomPools.boss[0]).params.antechamber), "首領前廳");
    t.ok(types.size >= 3, `房間種類 ${[...types].join("、")}`);
  },

  "鏡頭那一側的外緣沒有升高的地形：南邊再也沒有可走格的可走格，正南方 30 單位內都沒有高過地面（往下掉成斷崖；補充包判成往上的牆、低障礙的那幾段例外，高度壓在視線上限以下）": (t) => {
    const bad = [];
    for (const id of roomIds) {
      const world = worldOf(id), ter = terrainOf(id), g = world.room.grid;
      let below = 0;
      for (const p of walkCells(world.room)) {
        let inner = false; // 南邊（左右各 1 單位）還有可走格：中間的區塊、隔開兩條路的牆，可以升高（issue #52）
        for (let r = p.r + 1; r < g.rows && !inner; r++) for (let c = Math.max(0, p.c - 2); c <= Math.min(g.cols - 1, p.c + 2); c++) if (g.walk[r * g.cols + c]) { inner = true; break; }
        if (inner) continue;
        for (let dy = 0.5; dy <= 30; dy += 0.5) {
          const h = ter.heightAt(p.x, p.y + dy), kk = Math.round((p.y + dy - ter.y0) / ter.cell) * ter.cols + Math.round((p.x - ter.x0) / ter.cell);
          if (ter.surf?.[kk] === SURF.UP || ter.surf?.[kk] === SURF.RIM) break; // 逐邊分類（issue #63）：補充包量到往上的面
          if (h > 1e-6) { bad.push(`${id}：可走格 (${p.x}, ${p.y}) 南邊 ${dy} 單位高 ${h.toFixed(2)}`); break; }
          if (h < -1) below++;
        }
        if (bad.length > 20) break;
      }
      t.ok(below > 0, `${id}：鏡頭那一側應該有往下掉的斷崖`);
    }
    t.ok(!bad.length, `${bad.length} 處升高：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "不能走的邊緣一看就知道不能走（第五輪決定 24、32）：北邊外緣的地板再往北，過了平的那一圈 1.5 單位內——高起來的（往上的牆、沒判定）高到 1.8 以上，補充包判成往下的崖低到 −0.8 以下": (t) => {
    const bad = [];
    let up = 0, down = 0;
    for (const id of roomIds) {
      const world = worldOf(id), ter = terrainOf(id), g = world.room.grid;
      for (const p of walkCells(world.room, 2)) {
        let north = false; // 北邊 6 單位內（左右各 1 單位）還有可走格：不是北邊的外緣
        for (let r = p.r - 1; r >= Math.max(0, p.r - 12) && !north; r--) for (let c = Math.max(0, p.c - 2); c <= Math.min(g.cols - 1, p.c + 2); c++) if (g.walk[r * g.cols + c]) { north = true; break; }
        if (north) continue;
        let y = p.y; while (ter.dist[ter.cols * Math.round((y - 0.5 - ter.y0) / ter.cell) + Math.round((p.x - ter.x0) / ter.cell)] <= FLAT + 1e-6) y -= 0.5; // 走到平的那一圈外面
        const x = p.x, yy = y - 1, k = ter.cols * Math.round((yy - ter.y0) / ter.cell) + Math.round((x - ter.x0) / ter.cell);
        if (ter.surf[k] === SURF.FLOOR_LOW) { // 往下的崖（非鏡頭那一側）：低一層的地面
          down++;
          const h = Math.min(ter.heightAt(x, yy), ter.heightAt(x, yy - 0.5));
          if (h > -0.8) bad.push(`${id}：北邊往下的崖 (${x}, ${p.y}) 往北到 (${x}, ${yy}) 只低到 ${h.toFixed(2)}`);
          continue;
        }
        if (ter.surf[k] !== SURF.UP || !ter.cap || ter.cap[k] < 2.4) continue; // 視線上限壓到一階以下的地方（側邊、被包住的區塊）、低障礙、同高不可走不算
        up++;
        const h = Math.max(ter.heightAt(x, yy), ter.heightAt(x, yy - 0.5));
        if (h < 1.8) bad.push(`${id}：北邊外緣 (${x}, ${p.y}) 往北到 (${x}, ${yy}) 只有 ${h.toFixed(2)} 高`);
      }
    }
    t.ok(up + down > 100 && down > 50, `量了 ${up + down} 處北邊外緣（高起來 ${up}、往下 ${down}）`);
    t.ok(!bad.length, `${bad.length} 處看不出不能走：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "鏡頭那一側照暮穗林・戰鬥 7（第五輪決定 25）：南邊外緣往南 4 單位內，七成以上有一棵頂端接近地板（−0.6 以上）的樹冠（沒有架子的舊種法約三成）": (t) => {
    let edges = 0, packed = 0;
    const thin = [];
    for (const id of roomIds) {
      const world = worldOf(id), g = world.room.grid, trees = sceneryOf(world).trees.filter((b) => b.footH < 0);
      const tops = trees.map((b) => { const up = b.size.h * b.anchor.y, rad = (b.lean * Math.PI) / 180; return { x: b.foot.x, y: b.foot.y - up * Math.sin(rad), top: b.footH + up * Math.cos(rad), r: b.size.w * 0.45 }; }).filter((q) => q.top >= -0.6);
      let e = 0, p = 0;
      for (const c of walkCells(world.room, 4)) {
        let south = false;
        for (let r = c.r + 1; r < g.rows && !south; r++) if (g.walk[r * g.cols + c.c]) south = true;
        if (south) continue;
        e++;
        if (tops.some((q) => Math.abs(q.x - c.x) <= q.r + 0.5 && q.y > c.y && q.y - c.y <= 4)) p++;
      }
      edges += e; packed += p;
      if (e >= 4 && p / e < 0.5) thin.push(`${id}：${p}／${e}`);
    }
    t.ok(edges > 100, `量了 ${edges} 個南邊外緣`);
    t.ok(packed / edges >= 0.7, `${Math.round((packed / edges) * 100)}% 的南邊外緣前面有接近地板的樹冠（稀的房間：${thin.join("、")}）`);
  },

  "被可走範圍包在中間的不可走區塊一看就知道不能走（升高、或補充包判成往下的崖就低一層），大的區塊上有樹（issue #52、#63）": (t) => {
    const bad = [];
    let patches = 0, wooded = 0;
    for (const id of roomIds) {
      const world = worldOf(id), ter = terrainOf(id), g = world.room.grid;
      for (const p of enclosedPatches(world.room)) {
        let inner = 0, low = 0;
        for (const j of p.cells) {
          const x = ((j % g.cols) + 0.5) * g.cell, y = (((j / g.cols) | 0) + 0.5) * g.cell;
          if (ter.dist[vertexAt(ter, x, y)] < 2.5) continue; // 邊上平的那一圈
          inner++;
          const kk = vertexAt(ter, x, y), h = ter.heightAt(x, y);
          if (ter.surf[kk] === SURF.FLOOR_LOW ? h > -0.8 : h < 0.3) { low++; if (low === 1) bad.push(`${id}：包在中間的區塊 (${x}, ${y}) 高 ${h.toFixed(2)}`); }
        }
        if (!inner) continue;
        patches++;
        if (p.cells.length > 150) { // 大區塊（例：room.spec_0171、room.spec_0173 中間）：要種樹
          const xs = p.cells.map((j) => ((j % g.cols) + 0.5) * g.cell), ys = p.cells.map((j) => (((j / g.cols) | 0) + 0.5) * g.cell);
          const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
          const n = sceneryOf(world).trees.filter((b) => b.foot.x > box[0] && b.foot.x < box[2] && b.foot.y > box[1] && b.foot.y < box[3]).length;
          if (n) wooded++; else bad.push(`${id}：中間的大區塊 ${box.join(",")} 沒有樹`);
        }
      }
    }
    t.ok(patches >= 2, `暮穗林有夠大的中間區塊可以測（${patches}）`);
    t.ok(wooded >= 2, `大區塊上有樹（${wooded}）`);
    t.ok(!bad.length, `${bad.length} 處：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "從每個看得到的可走點往鏡頭的視線都不被地形擋住（真的鏡頭：三種寬高比、縮放 0.8／1；畫面角落的視線是斜的）": (t) => {
    const bad = [];
    for (const id of roomIds) {
      const world = worldOf(id), ter = terrainOf(id);
      let maxH = 0;
      for (const h of ter.heights) maxH = Math.max(maxH, h);
      const cells = walkCells(world.room, 2);
      for (const aspect of ASPECTS) for (const zoom of ZOOMS) for (const s of standSpots(world.room)) {
        const pose = cameraPose({ focus: focusFor(world, aspect, s.x, s.y), aspect, zoom });
        const [ex, ey, ez] = pose.eye;
        for (const p of cells) {
          const dx = ex - p.x, dz = ez - p.y, hor = Math.hypot(dx, dz);
          const sp = groundToScreen(pose, p.x, p.y);
          if (sp.nx < 0 || sp.nx > 1 || sp.ny < 0 || sp.ny > 1) continue; // 只檢查畫面裡看得到的點
          const step = 0.25 / hor;
          for (let k = step; k < 1; k += step) {
            const rayH = ey * k;
            if (rayH > maxH) break;
            const x = p.x + dx * k, y = p.y + dz * k;
            const h = ter.heightAt(x, y);
            if (h > rayH + 0.05) { bad.push(`${id}（寬高比 ${aspect.toFixed(2)}、縮放 ${zoom}）：可走點 (${p.x}, ${p.y}) 被 (${x.toFixed(1)}, ${y.toFixed(1)}) 高 ${h.toFixed(2)} 的地形擋住（視線在 ${rayH.toFixed(2)}）`); break; }
          }
          if (bad.length > 20) break;
        }
      }
    }
    t.ok(!bad.length, `${bad.length} 處被擋住：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "角色的立牌畫在牆之上：站在可走範圍裡任何位置、多高的立牌（到首領的 6 單位），那些像素上的地形與北邊的樹都排在它後面（深度照 depth_rule.js；issue #52）": (t) => {
    const bad = [];
    const H = 6, RAD = Math.PI / 180;
    for (const id of roomIds) {
      const world = worldOf(id), ter = terrainOf(id), sc = sceneryOf(world);
      let maxH = 0;
      for (const h of ter.heights) maxH = Math.max(maxH, h);
      for (const p of edgeCells(world.room)) for (const off of [[0, 0], [9, 7]]) {
        const pose = cameraPose({ focus: { x: p.x + off[0], y: p.y + off[1] }, aspect: 16 / 9, zoom: 0.8 });
        const mine = cardDepth(pose, p.x, p.y);
        for (let u = 0.25; u <= H; u += 0.5) { // 立牌上的一點（後仰＝俯角）
          const s = pointToScreen(pose, p.x, u * Math.cos(pose.pitch * RAD), p.y - u * Math.sin(pose.pitch * RAD));
          const hit = rayHit(pose, ter, s.nx, s.ny, maxH);
          if (hit && terrainDepth(pose, hit.x, hit.h, hit.y) < mine - 1e-6) { bad.push(`${id}：(${p.x}, ${p.y}) 的立牌高 ${u} 被 (${hit.x.toFixed(1)}, ${hit.y.toFixed(1)}) 高 ${hit.h.toFixed(2)} 的地形蓋住`); break; }
        }
        const box = screenBox(pose, p.x, p.y, 0, 2, H, 0.5, 1, pose.pitch);
        for (const b of sc.trees) {
          if (b.foot.y >= p.y - 0.3 || treeDepth(pose, b) >= mine) continue; // 南邊（與同一排 0.3 單位內）的樹本來就在前面（蓋到時照 #46 淡出）；排在後面的不管
          const r = screenBox(pose, b.foot.x, b.foot.y, b.footH, b.size.w, b.size.h, b.anchor.x, b.anchor.y, b.lean);
          if (r.x1 > box.x0 && r.x0 < box.x1 && r.y1 > box.y0 && r.y0 < box.y1) { bad.push(`${id}：(${p.x}, ${p.y}) 的立牌被北邊的樹 ${b.id}（${b.foot.x.toFixed(1)}, ${b.foot.y.toFixed(1)}）蓋住`); break; }
        }
        if (bad.length > 20) break;
      }
    }
    t.ok(!bad.length, `${bad.length} 處：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "樹牆整齊：畫面上疊在一起的兩棵樹，南邊那棵一定畫在前面（樹冠蓋住北邊的樹幹，不會北邊的樹幹插在南邊的樹冠上；issue #52）": (t) => {
    const bad = [];
    for (const id of roomIds) {
      const world = worldOf(id), sc = sceneryOf(world), trees = sc.trees;
      const g = world.room.grid;
      const pose = cameraPose({ focus: { x: world.room.w / 2, y: world.room.h / 2 }, aspect: 16 / 9, zoom: 0.8 });
      const boxes = trees.map((b) => screenBox(pose, b.foot.x, b.foot.y, b.footH, b.size.w, b.size.h, b.anchor.x, b.anchor.y, b.lean));
      for (let i = 0; i < trees.length && bad.length < 20; i++) for (let j = 0; j < trees.length; j++) {
        const a = trees[i], b = trees[j], ra = boxes[i], rb = boxes[j];
        if (b.foot.y <= a.foot.y + 0.01 || ra.x1 <= rb.x0 || ra.x0 >= rb.x1 || ra.y1 <= rb.y0 || ra.y0 >= rb.y1) continue; // b 在 a 南邊、畫面上疊在一起
        if (treeDepth(pose, b) >= treeDepth(pose, a)) { bad.push(`${id}：南邊的樹 ${b.id}（y ${b.foot.y.toFixed(1)}、高 ${b.footH.toFixed(1)}）排在北邊的樹 ${a.id}（y ${a.foot.y.toFixed(1)}、高 ${a.footH.toFixed(1)}）後面`); break; }
      }
      t.ok(g, id);
    }
    t.ok(!bad.length, `${bad.length} 處：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "後製從深度還原位置（depth_rule.js pointFromDepth，three_post.js 照同一個算法）：地形的像素還原到地形上那一點，立牌的像素還原到同一條視線上腳底那一排": (t) => {
    const id = roomIds[1], world = worldOf(id), ter = terrainOf(id);
    const pose = cameraPose({ focus: { x: world.room.w / 2, y: world.room.h / 3 }, aspect: 16 / 9, zoom: 1 });
    let maxH = 0, n = 0;
    for (const h of ter.heights) maxH = Math.max(maxH, h);
    for (let nx = 0.05; nx < 1; nx += 0.1) for (let ny = 0.05; ny < 1; ny += 0.1) {
      const hit = rayHit(pose, ter, nx, ny, maxH);
      const p = pointFromDepth(pose, nx, ny, terrainDepth(pose, hit.x, hit.h, hit.y));
      t.ok(Math.abs(p[0] - hit.x) < 0.02 && Math.abs(p[1] - hit.h) < 0.06 && Math.abs(p[2] - hit.y) < 1e-6, // 高度差一點點＝視線碰到地形的內插誤差（#60 的崖面很陡，內插誤差大一點）
         `畫面 (${nx.toFixed(2)}, ${ny.toFixed(2)})：地形 (${hit.x.toFixed(2)}, ${hit.h.toFixed(2)}, ${hit.y.toFixed(2)}) 還原成 ${p.map((v) => v.toFixed(2))}`);
      n++;
    }
    t.ok(n > 50 && ter.heights.some((h) => h > 1) && ter.heights.some((h) => h < -1), "取樣涵蓋土坡與斷崖");
    // 立牌：腳底 (20, 10)，高 3 的那一點的像素 → 同一條視線上、腳底那一排（世界 y 一樣）的點（後製在這種像素改用「真的深度」的舊算法找腳底，three_post.js）
    const P = [20, 3 * Math.cos(pose.pitch * Math.PI / 180), 10 - 3 * Math.sin(pose.pitch * Math.PI / 180)];
    const s = pointToScreen(pose, P[0], P[1], P[2]);
    const q = pointFromDepth(pose, s.nx, s.ny, pointToScreen(pose, 20, 0, 10).depth);
    const back = pointToScreen(pose, q[0], q[1], q[2]);
    t.ok(Math.abs(q[2] - 10) < 1e-6 && Math.abs(back.nx - s.nx) < 1e-6 && Math.abs(back.ny - s.ny) < 1e-6, `立牌的像素還原成 ${q.map((v) => v.toFixed(2))}`);
  },

  "可走範圍的邊界跟模擬的碰撞一致：可走格與畫出來的地板（多一格）是平的，離可走格 3 單位以上的地方看得出不能走": (t) => {
    const bad = [];
    for (const id of roomIds) {
      const world = worldOf(id), ter = terrainOf(id), g = world.room.grid, cell = g.cell;
      for (const p of walkCells(world.room)) {
        for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
          const x = p.x + ox * cell * 1.5, y = p.y + oy * cell * 1.5; // 格的四角再往外半格（地板＝可走格往外 1 格，ground_grid.js）
          const h = ter.heightAt(x, y);
          if (Math.abs(h) > 1e-6) { bad.push(`${id}：可走格 (${p.c}, ${p.r}) 旁的 (${x}, ${y}) 高 ${h.toFixed(3)}`); break; }
        }
        if (bad.length > 20) break;
      }
      // 離任何可走格至少 6 格（3 單位）的格子：看起來不能走（高或低至少 0.3）
      for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
        let near = false;
        for (let dr = -6; dr <= 6 && !near; dr++) for (let dc = -6; dc <= 6; dc++) {
          const rr = r + dr, cc = c + dc;
          if (rr >= 0 && cc >= 0 && rr < g.rows && cc < g.cols && g.walk[rr * g.cols + cc]) { near = true; break; }
        }
        if (near) continue;
        const x = (c + 0.5) * cell, y = (r + 0.5) * cell, h = ter.heightAt(x, y);
        if (Math.abs(h) < 0.3) { bad.push(`${id}：遠離可走範圍的 (${x}, ${y}) 高 ${h.toFixed(3)}，看起來像能走`); break; }
      }
    }
    t.ok(!bad.length, `${bad.length} 處不一致：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "沒有破洞：鏡頭在房間裡任何位置，畫面四角與四邊的視線都先碰到地形、不會穿出地形外": (t) => {
    const bad = [];
    const rooms = [...roomIds, "room.grove_crossing"]; // 加上沒有原版可走格的手做房間（標題的示範戰鬥）
    for (const id of rooms) {
      const world = id === "room.grove_crossing" ? emptyRoom({ room: id, encounter: "none" }) : worldOf(id);
      const ter = id === "room.grove_crossing" ? buildTerrain(world.room, world.roomSeed, reliefOf(sceneOf(world.room.theme), world.room)) : terrainOf(id); // 手做房間也是暮穗林的主題：照它的 relief（#60）
      const lo = { x: ter.x0, y: ter.y0 }, hi = { x: ter.x0 + (ter.cols - 1) * ter.cell, y: ter.y0 + (ter.rows - 1) * ter.cell };
      const spots = world.room.grid ? standSpots(world.room) : [{ x: 0, y: 0 }, { x: world.room.w, y: world.room.h }, { x: 0, y: world.room.h }, { x: world.room.w, y: 0 }];
      for (const aspect of ASPECTS) for (const zoom of ZOOMS) for (const s of spots) {
        const pose = cameraPose({ focus: focusFor(world, aspect, s.x, s.y), aspect, zoom });
        for (const [nx, ny] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]]) {
          const hit = marchToTerrain(pose, ter, nx, ny, lo, hi);
          if (!hit.inside) { bad.push(`${id}（寬高比 ${aspect.toFixed(2)}、縮放 ${zoom}）：畫面 (${nx}, ${ny}) 的視線在 (${hit.x.toFixed(1)}, ${hit.y.toFixed(1)}) 穿出地形（地形 (${lo.x}, ${lo.y})–(${hi.x}, ${hi.y})）`); break; }
        }
        if (bad.length > 20) break;
      }
    }
    t.ok(!bad.length, `${bad.length} 處露出地形外：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "景物擺法：暮穗林每間房都有樹；樹不站在可走範圍上（離可走格至少半棵樹寬＋半格；中間的土丘是樹寬的六成＋半格）、腳底貼著地形；鏡頭那一側的樹頂端在地板以下、平面上不落在地板上（issue #60 的架子）": (t) => {
    const bad = [];
    for (const id of roomIds) {
      const world = worldOf(id), sc = sceneryOf(world), ter = sc.terrain;
      const trees = sc.trees;
      t.ok(trees.length >= 20, `${id}：樹只有 ${trees.length} 棵`);
      const camSide = (b) => !ter.rise[Math.round((b.foot.y - ter.y0) / ter.cell) * ter.cols + Math.round((b.foot.x - ter.x0) / ter.cell)];
      t.ok(trees.some((b) => !camSide(b)) && trees.some((b) => camSide(b) && b.footH < 0), `${id}：土坡或低一層的地面上、鏡頭那一側的架子上都要有樹`);
      const walk = walkCells(world.room);
      for (const b of trees) {
        if (b.id.startsWith("obstacle:")) continue; // 房間自己的障礙物（小洞補的樹，#59）：站在模擬的碰撞圓上，不照種樹的距離規則（tests/hd2d_room_obstacles.test.mjs）
        const half = (b.size.w * Math.max(b.anchor.x, 1 - b.anchor.x));
        const near = walk.reduce((m, p) => Math.min(m, Math.hypot(p.x - b.foot.x, p.y - b.foot.y)), 1e9);
        const k = Math.round((b.foot.y - ter.y0) / ter.cell) * ter.cols + Math.round((b.foot.x - ter.x0) / ter.cell);
        const need = ter.enclosed[k] ? half * 0.6 + 0.5 : half + 0.5; // 被可走範圍包在中間的土丘：只要樹幹離地板夠遠（樹冠蓋到角色時照 #46 淡出）
        if (near < need) bad.push(`${id}：樹 ${b.id} 離可走格 ${near.toFixed(2)}（半棵樹寬 ${half.toFixed(2)}${ter.enclosed[k] ? "，中間的土丘" : ""}）`);
        const ground = ter.heightAt(b.foot.x, b.foot.y);
        if (Math.abs(b.footH - ground) > 0.01) bad.push(`${id}：樹 ${b.id} 腳底高 ${b.footH.toFixed(2)}，地形高 ${ground.toFixed(2)}`);
        if (b.footH < 0 && camSide(b)) { // 鏡頭那一側的架子（issue #60）：頂端在地板以下，往北推了後仰那一段也還在下沉處（不蓋到地板）；低一層的地面（#63，非鏡頭那一側）的樹冠照決定 24 高過地板
          const up = b.size.h * b.anchor.y, rad = (b.lean * Math.PI) / 180, top = b.footH + up * Math.cos(rad), ty = b.foot.y - up * Math.sin(rad);
          const kt = Math.round((ty - ter.y0) / ter.cell) * ter.cols + Math.round((b.foot.x - ter.x0) / ter.cell);
          if (top > -0.05) bad.push(`${id}：斷崖下的樹 ${b.id} 樹頂高 ${top.toFixed(2)}，會冒出地面`);
          if (ter.dist[kt] <= FLAT || ter.walk[kt]) bad.push(`${id}：斷崖下的樹 ${b.id} 樹頂在平面上 (${b.foot.x.toFixed(1)}, ${ty.toFixed(1)}) 落在地板上`);
        }
        if (!sc.frames.has(b.frame)) bad.push(`${id}：樹 ${b.id} 的格 ${b.frame} 不在場景的格清單裡`);
        if (bad.length > 20) break;
      }
    }
    t.ok(!bad.length, `${bad.length} 處：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "景物擺法照房間資料決定：同一間房同一個種子結果一樣，換一間房就不一樣；沒有場景主題的區域只長地形、不種樹": (t) => {
    const id = roomIds[1], a = sceneryOf(worldOf(id), true), b = sceneryOf(worldOf(id), true);
    t.eq(JSON.stringify(a.trees), JSON.stringify(b.trees), "同一間房、同一個種子");
    t.ok(JSON.stringify(sceneryOf(worldOf(roomIds[2])).trees) !== JSON.stringify(a.trees), "換一間房");
    const kiln = emptyRoom({ room: content.get("zone.kilnridge").params.roomPools.combat[0], encounter: "none" });
    const ks = buildScenery(kiln, { atlas: createAtlas(), scene: {} }); // 注入「沒有場景」（熔脊之後有自己的場景時這一條不用改，#39）
    t.eq(ks.trees.filter((b) => !b.id.startsWith("obstacle:")).length, 0, "沒有場景主題不種樹（只有房間自己的障礙物，#59）");
    t.ok(ks.terrain.heights.some((h) => h > 0) && ks.terrain.heights.some((h) => h < 0), "熔脊也有地形");
  },

  "進房時建一次：戰鬥中每一幀的場景描述拿到同一份景物（同一個物件），換房才重建": (t) => {
    const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
    try {
      const backend = fakeBackend();
      const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend });
      const w1 = emptyRoom({ room: roomIds[0], encounter: "none" });
      view.setWorld(w1);
      const seen = new Set(), terrains = new Set();
      for (let i = 0; i < 120; i++) {
        advance(w1, 1, idle({ mx: i < 60 ? 1 : -1 }));
        view.tickCamera(w1);
        view.render(w1, DT, "game");
        seen.add(backend.last.scenery); terrains.add(backend.last.scenery.terrain);
      }
      t.eq(seen.size, 1, "120 幀都是同一份景物");
      t.eq(terrains.size, 1, "同一份地形");
      t.ok(backend.last.scenery.trees.length > 0 && backend.last.scenery.key.startsWith(roomIds[0]), "景物是這間房的");
      const w2 = emptyRoom({ room: roomIds[3], encounter: "none" });
      view.setWorld(w2);
      view.render(w2, DT, "game");
      t.ok(backend.last.scenery !== [...seen][0] && backend.last.scenery.key.startsWith(roomIds[3]), "換房重建");
    } finally { fake.restore(); }
  },

  // ───── 第六輪的細部美術（量測地形的房間；0156 使用者看過，不動） ─────
  "量測地形很深的谷底不是一片灰霧：0162、0163、0164、0176、0181 的谷底有苔石與發光的菇（每間最多 6 叢光），都在低 7 以下、離地板 3 以上、頂端不蓋進地板；0156 沒有": (t) => {
    for (const room of ["room.spec_0162", "room.spec_0163", "room.spec_0164", "room.spec_0176", "room.spec_0181"]) {
      const sc = buildScenery(worldOf(room), { atlas: createAtlas() }), ter = sc.terrain, deep = sc.trees.filter((b) => b.id.startsWith("fill:"));
      const lit = deep.filter((b) => b.light), rocks = deep.filter((b) => b.kind === "rock");
      t.ok(ter.measured && rocks.length >= 5, `${room}：谷底的苔石 ${rocks.length} 顆`);
      t.ok(lit.length >= 1 && lit.length <= 6 && lit.every((b) => b.kind === "fungus"), `${room}：發光的菇 ${lit.length} 叢`);
      t.ok(deep.every((b) => { const k = vertexAt(ter, b.foot.x, b.foot.y); return !ter.walk[k] && ter.heights[k] <= -7 && ter.dist[k] >= 3; }), `${room}：都在谷底`);
      t.ok(deep.every((b) => floorIntrusion(ter, b) <= INTRUDE_MAX), `${room}：頂端不蓋進地板`);
    }
    for (const room of ["room.spec_0155", "room.spec_0155a"]) { // 首領房與前廳東西兩側的谷底（低 10 左右）
      const sc = buildScenery(worldOf(room), { atlas: createAtlas() }), deep = sc.trees.filter((b) => b.id.startsWith("fill:"));
      t.ok(deep.length > 0 && deep.every((b) => floorIntrusion(sc.terrain, b) <= INTRUDE_MAX), `${room}：谷底 ${deep.length} 個，頂端不蓋進地板`);
    }
    const s156 = buildScenery(worldOf("room.spec_0156"), { atlas: createAtlas() });
    t.eq(s156.trees.filter((b) => b.id.startsWith("fill:")).length, 0, "0156 沒有谷底，不放");
    t.ok(Math.min(...s156.terrain.heights) >= -1.61, `0156 最低的地形 ${Math.min(...s156.terrain.heights).toFixed(2)}（往下的霧從低 1.5 開始，霧改 0.45 在這間看不出來）`);
  },

  "被地板包住的坑（0171 中間低 3）：坑底有苔石（不是一個空的暗色方盒），都在坑裡、不在地板上": (t) => {
    const sc = buildScenery(worldOf("room.spec_0171"), { atlas: createAtlas() }), ter = sc.terrain, pit = sc.trees.filter((b) => b.id.startsWith("fill:"));
    t.ok(pit.filter((b) => b.kind === "rock").length >= 4, `坑裡的苔石 ${pit.filter((b) => b.kind === "rock").length} 顆`);
    t.ok(pit.every((b) => { const k = vertexAt(ter, b.foot.x, b.foot.y); return ter.enclosed[k] && !ter.walk[k] && ter.heights[k] < -1.5; }), "都在坑裡");
    t.ok(pit.every((b) => floorIntrusion(ter, b) <= INTRUDE_MAX), "頂端不蓋進地板（坑的北邊就是地板）");
  },

  "霧只在量測地形的房間變：原版房間往下的霧最多 0.45（谷底看得到）、霧的顏色與遠處的霧照舊；手做的舊房間照舊 0.7": (t) => {
    const fogOf = (room) => describeView(emptyRoom({ room, seed: 1, encounter: "none" }), 1).post.fog;
    const spec = fogOf("room.spec_0163"), old = fogOf("room.grove_crossing");
    t.eq(old.belowMax, 0.7, "舊房間的往下的霧（預設）");
    t.eq(spec.belowMax, 0.45, "量測房間的往下的霧");
    t.eq(JSON.stringify([spec.color, spec.max]), JSON.stringify([old.color, old.max]), "霧的顏色與遠處的霧一樣");
  },
});
