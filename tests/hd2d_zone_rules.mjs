// HD-2D 各區場景的共用規則（#39）：每一區的測試檔（tests/hd2d_zone_<區>.test.mjs）呼叫 zoneRuleTests(區域 id)，拿到一組測試，展開進自己的 export default。
// 規則（決定 15–18、docs/hd2d/D1_ZONE_RECIPE.md）：每間房（房間池＋首領前廳）都建得出景物、同一個種子結果一樣；景物立牌不站在可走格上、腳底貼地；
//   鏡頭那一側（往下掉的斷崖與地板外那一圈平地）沒有冒出地面的立牌；站在可走範圍邊上的角色立牌不被地形、也不被北邊的景物蓋住；從可走點往鏡頭的視線不被地形擋住。
// 另外放了幾個看畫面的幾何工具（hd2d_terrain.test.mjs 也用）：可走格、靠牆的可走格、視線碰到地形的點、立牌在畫面上的框、鏡頭跟隨。
// 各區測試共用的小工具也在這裡：describeView（一間房交給新畫面畫幾幀、拿場景描述）、zoneScenery（建一間房的景物）。房間一律從 tests/arena.mjs 搭。

import { createCameraDirector } from "../src/render/camera_director.js";
import { createCameraRig } from "../src/render/hd2d/camera_rig.js";
import { cameraPose, groundToScreen, pointToScreen } from "../src/render/hd2d/camera.js";
import { terrainDepth, treeDepth, cardDepth } from "../src/render/hd2d/depth_rule.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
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

/** 模擬的可走格中心（跳著取，stride 格一個）。 */
export function walkCells(room, stride = 1) {
  const g = room.grid, out = [];
  for (let r = 0; r < g.rows; r += stride) for (let c = 0; c < g.cols; c += stride) if (g.walk[r * g.cols + c]) out.push({ c, r, x: (c + 0.5) * g.cell, y: (r + 0.5) * g.cell });
  return out;
}

/** 靠牆的可走格（8 單位內有不可走的格；跳著取）：立牌會不會被牆擋住只要看這些。 */
export function edgeCells(room) {
  const g = room.grid, k = Math.round(8 / g.cell), out = [];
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

/**
 * 一區的共用測試（決定 15–18）。回傳 { 測試名稱: (t) => … }，各區的測試檔展開進自己的 export default。
 * 選項：minBillboards＝每間房至少幾個景物立牌（預設 20）；sight＝要不要跑「視線不被地形擋住」（慢一點，預設 true）；minRooms＝這一區至少幾間房（預設 5；樞光庭只有 3 間）。
 */
export function zoneRuleTests(zoneId, { minBillboards = 20, sight = true, minRooms = 5 } = {}) {
  const ids = zoneRoomIds(zoneId), name = zoneId.replace("zone.", "");
  const worlds = new Map(), sceneries = new Map();
  const worldOf = (id) => { if (!worlds.has(id)) worlds.set(id, emptyRoom({ room: id, seed: 4100 + worlds.size, encounter: "none" })); return worlds.get(id); };
  const sceneryOf = (id) => { if (!sceneries.has(id)) sceneries.set(id, buildScenery(worldOf(id), { atlas: createAtlas() })); return sceneries.get(id); };

  return {
    [`${name}：每間房（房間池＋首領前廳）都建得出景物，同一個種子結果一樣`]: (t) => {
      t.ok(ids.length >= minRooms, `房間數 ${ids.length}`);
      for (const id of ids) {
        const sc = sceneryOf(id);
        t.ok(sc.trees.length >= minBillboards, `${id}：景物立牌只有 ${sc.trees.length} 個`);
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
          if (ter.walk[k]) bad.push(`${id}：${b.id}（${b.kind}）站在可走格 (${b.foot.x.toFixed(1)}, ${b.foot.y.toFixed(1)})`);
          if (Math.abs(b.footH - ter.heightAt(b.foot.x, b.foot.y)) > 0.01) bad.push(`${id}：${b.id} 腳底高 ${b.footH.toFixed(2)}，地形高 ${ter.heightAt(b.foot.x, b.foot.y).toFixed(2)}`);
          if (!ter.rise[k] && !ter.walk[k]) {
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

    [`${name}：站在可走範圍邊上的角色立牌（高到 6 單位）不被地形、也不被北邊的景物蓋住（深度照 depth_rule.js）`]: (t) => {
      const bad = [], H = 6, RAD = Math.PI / 180;
      for (const id of ids) {
        const world = worldOf(id), sc = sceneryOf(id), ter = sc.terrain;
        let maxH = 0;
        for (const h of ter.heights) maxH = Math.max(maxH, h);
        for (const p of edgeCells(world.room)) {
          const pose = cameraPose({ focus: { x: p.x, y: p.y }, aspect: 16 / 9, zoom: 0.8 });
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
