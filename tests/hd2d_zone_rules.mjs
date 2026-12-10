// HD-2D 各區場景的共用規則（#39）：每一區的測試檔（tests/hd2d_zone_<區>.test.mjs）呼叫 zoneRuleTests(區域 id)，拿到一組測試，展開進自己的 export default。
// 規則（決定 15–18、docs/hd2d/D1_ZONE_RECIPE.md）：每間房（房間池＋首領前廳）都建得出景物、同一個種子結果一樣；景物立牌不站在可走格上、腳底貼地；
//   鏡頭那一側（往下掉的斷崖與地板外那一圈平地）沒有冒出地面的立牌；站在可走範圍邊上的角色立牌不被地形、也不被北邊的景物蓋住；從可走點往鏡頭的視線不被地形擋住。
// 另外放了幾個看畫面的幾何工具（hd2d_terrain.test.mjs 也用）：可走格、靠牆的可走格、視線碰到地形的點、立牌在畫面上的框、鏡頭跟隨。
// 各區測試共用的小工具也在這裡：describeView（一間房交給新畫面畫幾幀、拿場景描述）、zoneScenery（建一間房的景物）。房間一律從 tests/arena.mjs 搭。

import { createCameraDirector, ZOOM_RANGE } from "../src/render/camera_director.js";
import { createCameraRig } from "../src/render/hd2d/camera_rig.js";
import { cameraPose, groundToScreen, pointToScreen } from "../src/render/hd2d/camera.js";
import { terrainDepth, treeDepth, cardDepth } from "../src/render/hd2d/depth_rule.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { SKIRT } from "../src/render/hd2d/terrain.js";
import { floorIntrusion, INTRUDE_MAX } from "../src/render/hd2d/measured_props.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { createSceneryFade, atlasMask, EXIT_BODY } from "../src/render/hd2d/occlusion.js";
import { sharedContent, emptyRoom } from "./arena.mjs";
import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { vertexAt as vertexOf } from "../src/render/hd2d/relief_kit.js";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";

/** 搭好的世界交給新畫面（1280×720、假的後端）畫 ticks 幀，回傳最後一幀的場景描述。 */
export function describeView(world, ticks = 1) {
  const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
  try {
    const backend = fakeBackend();
    const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content: sharedContent(), backend });
    view.setWorld(world);
    for (let i = 0; i < ticks; i++) { view.tickCamera(world); view.render(world, DT, "game"); }
    return backend.last;
  } finally { fake.restore(); }
}

const zoneCache = new Map();
/** 一間房（沒有敵人）的景物：{ atlas, world, sc }；cached＝同一間房、同一個種子只建一次（測試不改它時用）。 */
export function zoneScenery(room, seed, { cached = false } = {}) {
  const key = `${room}|${seed}`;
  if (cached && zoneCache.has(key)) return zoneCache.get(key);
  const atlas = createAtlas(), world = emptyRoom({ room, seed, encounter: "none" }), out = { atlas, world, sc: buildScenery(world, { atlas }) };
  if (cached) zoneCache.set(key, out);
  return out;
}

/** 腳底 (x, y) 在房間的碰撞障礙上（手做房間的 rectObstacles／circleObstacles，邊上 margin 以內也算）：障礙本身畫成立牌，站在那裡是對的。 */
export function onObstacle(room, x, y, margin = 0.6) {
  for (const o of room.rectObstacles ?? []) if (x >= o.x - margin && x <= o.x + o.w + margin && y >= o.y - margin && y <= o.y + o.h + margin) return true;
  for (const o of room.circleObstacles ?? []) if (Math.hypot(x - o.x, y - o.y) <= o.r + margin) return true;
  return false;
}

/** 房間的可走格：原版房間＝模擬的 grid；手做的矩形房間（特殊首領房）沒有 grid＝房間矩形裡、不在碰撞障礙上的 0.5 單位格（同 terrain.js 的做法）。 */
export function gridOf(room) {
  if (room.grid) return room.grid;
  const cell = 0.5, cols = Math.ceil(room.w / cell), rows = Math.ceil(room.h / cell), walk = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) walk[r * cols + c] = onObstacle(room, (c + 0.5) * cell, (r + 0.5) * cell, 0) ? 0 : 1;
  return { cell, cols, rows, walk };
}

/** 模擬的可走格中心（跳著取，stride 格一個）。 */
export function walkCells(room, stride = 1) {
  const g = gridOf(room), out = [];
  for (let r = 0; r < g.rows; r += stride) for (let c = 0; c < g.cols; c += stride) if (g.walk[r * g.cols + c]) out.push({ c, r, x: (c + 0.5) * g.cell, y: (r + 0.5) * g.cell });
  return out;
}

/** 靠牆的可走格（8 單位內有不可走的格；跳著取）：立牌會不會被牆擋住只要看這些。 */
export function edgeCells(room) {
  const g = gridOf(room), k = Math.round(8 / g.cell), out = [];
  for (const p of walkCells(room, 2)) {
    let near = false;
    for (let dr = -k; dr <= 2 && !near; dr += 2) for (let dc = -6; dc <= 6; dc += 2) {
      const r = p.r + dr, c = p.c + dc;
      if (r < 0 || c < 0 || r >= g.rows || c >= g.cols || !g.walk[r * g.cols + c]) { near = true; break; }
    }
    if (near) out.push(p);
  }
  return out;
}

/** 真的鏡頭跟隨規則（camera_rig.js）：英雄站在 (x, y) 時鏡頭停在哪裡（含房間邊界的限制）。 */
export function focusFor(world, aspect, x, y) {
  const rig = createCameraRig({ director: createCameraDirector({ dom: false }) });
  rig.aspect = aspect;
  const h = world.hero, saved = { x: h.x, y: h.y };
  h.x = x; h.y = y;
  rig.setWorld(world);
  h.x = saved.x; h.y = saved.y;
  return rig.focus;
}

/** 英雄可能站的幾個位置：可走範圍的最左、最右、最上、最下、四個斜角，再加幾個散開的點。 */
export function standSpots(room) {
  const cells = walkCells(room);
  const by = (f) => cells.reduce((a, b) => (f(b) < f(a) ? b : a));
  const spots = [by((p) => p.x), by((p) => -p.x), by((p) => p.y), by((p) => -p.y), by((p) => p.x + p.y), by((p) => p.x - p.y), by((p) => -p.x + p.y), by((p) => -p.x - p.y)];
  for (let i = 0; i < 6; i++) spots.push(cells[Math.floor(((i + 0.5) / 6) * cells.length)]);
  return spots;
}

/** 螢幕比例 (nx, ny) 那條視線第一次碰到地形的點 { x, h, y }（maxH＝地形最高多高，視線在那之上的部分跳過）。 */
export function rayHit(pose, ter, nx, ny, maxH) {
  const ndcX = nx * 2 - 1, ndcY = 1 - ny * 2, { forward: f, right: r, up: u, eye: E } = pose;
  const d = [0, 1, 2].map((i) => f[i] + r[i] * ndcX * pose.tanX + u[i] * ndcY * pose.tanY);
  const step = 0.05 / Math.hypot(d[0], d[2]);
  let k = Math.max(0, (E[1] - maxH - 0.1) / -d[1]);
  let prev = null;
  for (let i = 0; i < 4000; i++, k += step) {
    const x = E[0] + d[0] * k, h = E[1] + d[1] * k, y = E[2] + d[2] * k, th = ter.heightAt(x, y);
    if (h <= th) {
      if (!prev) return { x, h: th, y };
      const a = prev.h - prev.th, b = h - th, w = a / (a - b); // 兩步之間內插到地形表面
      const kx = prev.k + (k - prev.k) * w;
      const X = E[0] + d[0] * kx, Y = E[2] + d[2] * kx;
      return { x: X, h: ter.heightAt(X, Y), y: Y };
    }
    prev = { k, h, th };
  }
  return null;
}

/** 立牌（腳底 fx, fy、腳底高 h0、大小 w×h、腳底在格裡的比例 ax, ay、後仰 lean 度）在畫面上的框 { x0, x1, y0, y1 }（螢幕比例）。 */
export function screenBox(pose, fx, fy, h0, w, h, ax, ay, lean) {
  const c = Math.cos(lean * Math.PI / 180), s = Math.sin(lean * Math.PI / 180), r = { x0: 9, x1: -9, y0: 9, y1: -9 };
  for (const lx of [-ax * w, (1 - ax) * w]) for (const ly of [ay * h, -(1 - ay) * h]) {
    const p = pointToScreen(pose, fx + lx, h0 + ly * c, fy - ly * s);
    r.x0 = Math.min(r.x0, p.nx); r.x1 = Math.max(r.x1, p.nx); r.y0 = Math.min(r.y0, p.ny); r.y1 = Math.max(r.y1, p.ny);
  }
  return r;
}

/** 這一區的每一間原版房（房間池）＋首領前廳。 */
export function zoneRoomIds(zoneId, content = sharedContent()) {
  const ids = new Set(Object.values(content.get(zoneId).params.roomPools).flat());
  for (const id of [...ids]) { const ante = content.get(id).params.antechamber; if (ante) ids.add(ante); }
  return [...ids];
}

/** 畫面的兩種比例（16:9、21:9）× 遊戲裡的縮放範圍的兩端（camera_director.js ZOOM_RANGE）：地形補充包 ACCEPTANCE 第 5 條。 */
export const VIEWS = [16 / 9, 21 / 9].flatMap((aspect) => ZOOM_RANGE.map((zoom) => ({ aspect, zoom })));
const viewName = (v) => `${v.aspect > 2 ? "21:9" : "16:9"}／縮放 ${v.zoom}`;

/** 世界裡模擬看得到的部分（建景物前後要一樣：ACCEPTANCE 第 2、7 條）。 */
const simSnap = (w) => JSON.stringify({ rng: w.rng, walk: w.room.grid ? [...w.room.grid.walk] : null, room: { ...w.room, grid: undefined }, hero: [w.hero.x, w.hero.y], tick: w.tick, flags: w.flags, n: w.entities.length });

/**
 * 一區的共用測試（決定 15–18、地形補充包 ACCEPTANCE 第 2、5、7 條）。回傳 { 測試名稱: (t) => … }，各區的測試檔展開進自己的 export default。
 * 選項：minBillboards＝每間房至少幾個景物立牌（預設 20）；sight＝要不要跑「視線不被地形擋住」（慢一點，預設 true）；minRooms＝這一區至少幾間房（預設 5；樞光庭只有 3 間）。
 */
export function zoneRuleTests(zoneId, opts = {}) {
  return roomRuleTests(zoneId.replace("zone.", ""), zoneRoomIds(zoneId), { ...opts, zoneId });
}

/** 一組房間（任何房間 id，例：不在房間池裡的特殊首領房）的共用測試；name＝測試名稱的開頭。選項同 zoneRuleTests。 */
export function roomRuleTests(name, ids, { minBillboards = 20, sight = true, minRooms = 5, zoneId = null } = {}) {
  const worlds = new Map(), sceneries = new Map(), pristine = new Map();
  const worldOf = (id) => {
    if (!worlds.has(id)) { const w = emptyRoom({ room: id, seed: 4100 + worlds.size, encounter: "none" }); worlds.set(id, w); pristine.set(id, simSnap(w)); }
    return worlds.get(id);
  };
  const atlases = new Map();
  const sceneryOf = (id) => { if (!sceneries.has(id)) { const atlas = createAtlas(); atlases.set(id, atlas); sceneries.set(id, buildScenery(worldOf(id), { atlas })); } return sceneries.get(id); };

  return {
    [`${name}：每間房（房間池＋首領前廳）都建得出景物，同一個種子結果一樣`]: (t) => {
      t.ok(ids.length >= minRooms, `房間數 ${ids.length}`);
      for (const id of ids) {
        const sc = sceneryOf(id);
        if (!sc.terrain.measured) t.ok(sc.trees.length >= minBillboards, `${id}：景物立牌只有 ${sc.trees.length} 個`); // 量測的房間照資料（沒有樹的房間不套森林：全房間視覺包 ART_AND_COMPOSITION）
        for (const b of sc.trees) if (!sc.frames.has(b.frame)) { t.ok(false, `${id}：${b.id} 的格 ${b.frame} 不在場景的格清單裡`); break; }
      }
      const again = buildScenery(worldOf(ids[1]), { atlas: createAtlas() });
      t.eq(JSON.stringify(again.trees), JSON.stringify(sceneryOf(ids[1]).trees), "同一間房、同一個種子");
    },

    [`${name}：景物立牌不站在可走格上、腳底貼著地形；鏡頭那一側沒有冒出地面的立牌（決定 18）`]: (t) => {
      const bad = [];
      for (const id of ids) {
        const sc = sceneryOf(id), ter = sc.terrain;
        for (const b of sc.trees) {
          const k = vertexOf(ter, b.foot.x, b.foot.y);
          if (ter.walk[k] && !onObstacle(worldOf(id).room, b.foot.x, b.foot.y)) bad.push(`${id}：${b.id}（${b.kind}）站在可走格 (${b.foot.x.toFixed(1)}, ${b.foot.y.toFixed(1)})`);
          if (Math.abs(b.footH - ter.heightAt(b.foot.x, b.foot.y)) > 0.01) bad.push(`${id}：${b.id} 腳底高 ${b.footH.toFixed(2)}，地形高 ${ter.heightAt(b.foot.x, b.foot.y).toFixed(2)}`);
          if (ter.measured) { // 第六輪（量測地形）：頂端在畫面上蓋進地板不超過 INTRUDE_MAX（決定 41，2026-12-10 修正：只拆特別突出來擋到的）
            const d = floorIntrusion(ter, b);
            if (d > INTRUDE_MAX && /^(m|lm|mf):/.test(b.id)) bad.push(`${id}：${b.id}（${b.kind}）的頂端蓋進地板 ${d.toFixed(2)} 單位`);
          } else if (!ter.rise[k] && !ter.walk[k]) {
            // 頂端在地板以下；往北推了後仰那一段，平面上也不能落在地板上（issue #60 的架子：樹冠頂端可以接近地板，但不蓋到地板）
            const up = b.size.h * b.anchor.y, rad = (b.lean * Math.PI) / 180, top = b.footH + up * Math.cos(rad), kt = vertexOf(ter, b.foot.x, b.foot.y - up * Math.sin(rad));
            if (top > (ter.cap ? -0.05 : -0.2)) bad.push(`${id}：鏡頭那一側的 ${b.id}（${b.kind}）頂端高 ${top.toFixed(2)}，會冒出地面`);
            if (ter.cap && (ter.walk[kt] || ter.dist[kt] <= 1.5)) bad.push(`${id}：鏡頭那一側的 ${b.id}（${b.kind}）頂端在平面上落在地板上`);
          }
          if (bad.length > 20) break;
        }
      }
      t.ok(!bad.length, `${bad.length} 處：\n    ${bad.slice(0, 8).join("\n    ")}`);
    },

    [`${name}：站在可走範圍邊上的角色立牌（高到 6 單位）不被地形、也不被北邊的景物蓋住（深度照 depth_rule.js；16:9／21:9 × 縮放 ${ZOOM_RANGE.join("／")}）`]: (t) => {
      const bad = [], H = 6, RAD = Math.PI / 180;
      for (const id of ids) {
        const world = worldOf(id), sc = sceneryOf(id), ter = sc.terrain;
        let maxH = 0;
        for (const h of ter.heights) maxH = Math.max(maxH, h);
        for (const [pi, p] of edgeCells(world.room).entries()) for (const v of pi % 3 ? [VIEWS[0]] : VIEWS) { // 每三個點有一個四種畫面都看（16:9、21:9 × 最遠、最近），其他只看 16:9 最遠
          const pose = cameraPose({ focus: { x: p.x, y: p.y }, aspect: v.aspect, zoom: v.zoom });
          const mine = cardDepth(pose, p.x, p.y);
          for (let u = 0.25; u <= H; u += 0.5) {
            const s = pointToScreen(pose, p.x, u * Math.cos(pose.pitch * RAD), p.y - u * Math.sin(pose.pitch * RAD));
            const hit = rayHit(pose, ter, s.nx, s.ny, maxH);
            if (hit && terrainDepth(pose, hit.x, hit.h, hit.y) < mine - 1e-6) { bad.push(`${id}：(${p.x}, ${p.y}) 的立牌高 ${u} 被地形蓋住`); break; }
          }
          const box = screenBox(pose, p.x, p.y, 0, 2, H, 0.5, 1, pose.pitch);
          for (const b of sc.trees) {
            if (b.foot.y >= p.y - 0.3 || treeDepth(pose, b) >= mine) continue;
            const r = screenBox(pose, b.foot.x, b.foot.y, b.footH, b.size.w, b.size.h, b.anchor.x, b.anchor.y, b.lean);
            if (r.x1 > box.x0 && r.x0 < box.x1 && r.y1 > box.y0 && r.y0 < box.y1) { bad.push(`${id}：(${p.x}, ${p.y}) 的立牌被北邊的 ${b.id}（${b.kind}）蓋住`); break; }
          }
          if (bad.length > 20) break;
        }
      }
      t.ok(!bad.length, `${bad.length} 處：\n    ${bad.slice(0, 8).join("\n    ")}`);
    },

    [`${name}：建景物只改畫面——每間房建景物前後，模擬的世界（可走格、房間、旗標、出生點、亂數）一個位元組都不變（ACCEPTANCE 第 2、7 條）`]: (t) => {
      for (const id of ids) {
        worldOf(id);
        const sc = sceneryOf(id);
        t.ok(sc.terrain, `${id} 建得出地形`);
        t.ok(simSnap(worldOf(id)) === pristine.get(id), `${id}：建景物動到了模擬的世界或亂數`);
      }
    },

    [`${name}：16:9 與 21:9、最遠與最近的縮放（${ZOOM_RANGE.join("／")}），英雄站在房間各處時畫面四邊都看得到地形（沒有破洞、沒有亮縫；ACCEPTANCE 第 5 條）`]: (t) => {
      const bad = [];
      for (const id of ids) {
        const world = worldOf(id), ter = sceneryOf(id).terrain;
        let maxH = 0;
        for (const h of ter.heights) maxH = Math.max(maxH, h);
        const X0 = ter.x0 - SKIRT, Y0 = ter.y0 - SKIRT, X1 = ter.x0 + (ter.cols - 1) * ter.cell + SKIRT, Y1 = ter.y0 + (ter.rows - 1) * ter.cell + SKIRT; // 網格＋外面那一圈（three_scenery.js 畫出來的範圍）
        const border = [];
        for (let i = 0; i <= 12; i++) border.push([i / 12, 0.002], [i / 12, 0.998]);
        for (let i = 1; i < 8; i++) border.push([0.002, i / 8], [0.998, i / 8]);
        const spots = standSpots(world.room).filter((_, i) => i % 2 === 0);
        for (const v of VIEWS) for (const s of spots) {
          const pose = cameraPose({ focus: focusFor(world, v.aspect, s.x, s.y), aspect: v.aspect, zoom: v.zoom });
          for (const [nx, ny] of border) {
            const hit = rayHit(pose, ter, nx, ny, maxH);
            if (!hit || hit.x < X0 || hit.x > X1 || hit.y < Y0 || hit.y > Y1) { bad.push(`${id}（${viewName(v)}）：英雄在 (${s.x}, ${s.y}) 時畫面 (${nx.toFixed(2)}, ${ny.toFixed(2)}) 看出地形外面`); break; }
          }
          if (bad.length > 20) break;
        }
      }
      t.ok(!bad.length, `${bad.length} 處：\n    ${bad.slice(0, 8).join("\n    ")}`);
    },

    [`${name}：16:9 與 21:9、最遠與最近的縮放，出口不被地形蓋住；它前面（南邊）冒出地面、畫面上蓋到出口的景物立牌會淡出（ACCEPTANCE 第 5 條：高物件不遮出口，用淡出處理）`]: (t) => {
      const bad = [], RAD = Math.PI / 180;
      let faded = 0;
      for (const id of ids) {
        const world = worldOf(id), sc = sceneryOf(id), ter = sc.terrain, ex = world.room.exitAt;
        if (!ex) continue;
        let maxH = 0;
        for (const h of ter.heights) maxH = Math.max(maxH, h);
        const mask = atlasMask(atlases.get(id)), onlyExit = { room: world.room, heroes: [], entities: [] }; // 只看出口：英雄不在，淡出的只會是蓋到出口的
        for (const v of VIEWS) {
          const pose = cameraPose({ focus: focusFor(world, v.aspect, ex.x, ex.y), aspect: v.aspect, zoom: v.zoom });
          const mine = cardDepth(pose, ex.x, ex.y);
          for (const u of [0.1, 0.8, 1.5]) { // 出口的石環／傳送門：地上到 1.5 單位高
            const s = pointToScreen(pose, ex.x, u * Math.cos(pose.pitch * RAD), ex.y - u * Math.sin(pose.pitch * RAD));
            const hit = rayHit(pose, ter, s.nx, s.ny, maxH);
            if (hit && terrainDepth(pose, hit.x, hit.h, hit.y) < mine - 1e-6) { bad.push(`${id}（${viewName(v)}）：出口 (${ex.x}, ${ex.y}) 高 ${u} 被地形蓋住`); break; }
          }
          const fader = createSceneryFade({ atlas: atlases.get(id) });
          for (let k = 0; k < 90; k++) fader.update(onlyExit, sc, pose, 1 / 60); // 1.5 秒：淡出追得上
          const fade = new Array(sc.trees.length).fill(1);
          for (const f of fader.faded() ?? []) fade[f.tree] = f.fade;
          const box = screenBox(pose, ex.x, ex.y, 0, EXIT_BODY.w, EXIT_BODY.h, 0.5, 1, pose.pitch);
          // 出口身上的取樣點（左右 11 × 高 6）投到畫面
          const pts = [];
          for (let dx = -1; dx <= 1.001; dx += 0.2) for (const up of [0.1, 0.35, 0.6, 0.85, 1.1, 1.35]) pts.push(pointToScreen(pose, ex.x + dx, up * Math.cos(pose.pitch * RAD), ex.y - up * Math.sin(pose.pitch * RAD)));
          sc.trees.forEach((b, i) => {
            if (b.foot.y <= ex.y + 0.3 || treeDepth(pose, b) >= mine || b.footH + b.size.h * b.anchor.y * Math.cos(b.lean * RAD) <= 0.05) return; // 前面、而且冒出地面的才算（架子上的頂端在地板以下）
            const topUp = b.size.h * b.anchor.y, top = pointToScreen(pose, b.foot.x, b.footH + topUp * Math.cos(b.lean * RAD), b.foot.y - topUp * Math.sin(b.lean * RAD));
            if (top.depth <= 0.5) return; // 頂端在鏡頭後面（鏡頭那一側很遠的高地）：畫不出來，不算
            const r = screenBox(pose, b.foot.x, b.foot.y, b.footH, b.size.w, b.size.h, b.anchor.x, b.anchor.y, b.lean);
            if (!(r.x1 > box.x0 && r.x0 < box.x1 && r.y1 > box.y0 && r.y0 < box.y1)) return;
            // 取樣點落在立牌框裡、照框的比例去讀景物格的像素（近似：透視的梯形當成方框），不透明的有幾個
            const hid = pts.filter((q) => {
              if (q.nx < r.x0 || q.nx >= r.x1 || q.ny < r.y0 || q.ny >= r.y1) return false;
              let u = (q.nx - r.x0) / (r.x1 - r.x0);
              if (b.flipX) u = 1 - u;
              return mask(b, u, (q.ny - r.y0) / (r.y1 - r.y0));
            }).length;
            if (hid < 2) return;
            if (fade[i] <= 0.5) faded++;
            else bad.push(`${id}（${viewName(v)}）：出口被前面的 ${b.id}（${b.kind}）蓋住 ${hid}/${pts.length} 個點、淡出值 ${fade[i]}`);
          });
        }
      }
      t.ok(!bad.length, `${bad.length} 處：\n    ${bad.slice(0, 8).join("\n    ")}`);
      if (faded) t.ok(true, `${faded} 個蓋到出口的景物淡出`);
    },

    ...(sight ? {
      [`${name}：從看得到的可走點往鏡頭的視線不被地形擋住（16:9、縮放 0.8／1）`]: (t) => {
        const bad = [];
        for (const id of ids) {
          const world = worldOf(id), ter = sceneryOf(id).terrain;
          let maxH = 0;
          for (const h of ter.heights) maxH = Math.max(maxH, h);
          const cells = walkCells(world.room, 3);
          for (const zoom of [0.8, 1]) for (const s of standSpots(world.room)) {
            const pose = cameraPose({ focus: focusFor(world, 16 / 9, s.x, s.y), aspect: 16 / 9, zoom });
            const [ex, ey, ez] = pose.eye;
            for (const p of cells) {
              const sp = groundToScreen(pose, p.x, p.y);
              if (sp.nx < 0 || sp.nx > 1 || sp.ny < 0 || sp.ny > 1) continue;
              const dx = ex - p.x, dz = ez - p.y, step = 0.25 / Math.hypot(dx, dz);
              for (let k = step; k < 1; k += step) {
                const rayH = ey * k;
                if (rayH > maxH) break;
                const h = ter.heightAt(p.x + dx * k, p.y + dz * k);
                if (h > rayH + 0.05) { bad.push(`${id}：可走點 (${p.x}, ${p.y}) 被地形擋住`); break; }
              }
              if (bad.length > 20) break;
            }
          }
        }
        t.ok(!bad.length, `${bad.length} 處：\n    ${bad.slice(0, 8).join("\n    ")}`);
      },
    } : {}),
  };
}
