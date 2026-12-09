// HD-2D 樞光庭（Zone_Primus，區域檔名 pivotlight，主題 "pivotlight"）的場景（issue #45；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/R8_PIVOTLIGHT.md（2026-12-09 重做）、E6_PIVOTLIGHT.md（舊做法））：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs；樞光庭只有 3 間房：起點 0057、門廊 0055、首領房 0054）；
//   2. 地形照地形補充包 V2：首領房的場地與終局島四周是虛空（沒支撐的邊）、往上的牆比地板明顯高、終局島走道兩旁是高 0 的平台邊；
//   3. 虛空裡稀稀的方石柱（壓進地形）、規格的大石堆壓進地形、鏡頭那一側的架子塞頂端接近地板的方石；
//   4. 照規格包的擺放資料放（換成樞光庭的樣子：直角石稜、折面石屏、刻度柱）；浮在半空的拱頂不畫；起點房的多面刻度柱、門廊地板中間的小洞畫得出來；
//   5. 規格的地標：首領房的大型開口環（環石站在從虛空升起的石台上，南邊缺口）、終局島平台邊的刻度柱（發淡金光）、門廊的門兩旁的折面石屏與門面；
//   6. 首領（三誓斷界者）在首領房畫得出來；手做的舊樞光庭房間不會出錯；
//   7. 同一個畫風：每一格景物的外緣是深色外框。
// 紅燈時：訊息寫哪一間房、哪一個立牌。

import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { describeLights } from "../src/render/hd2d/lights.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { extents } from "../src/render/hd2d/placed.js";
import PLACEMENTS from "../src/content/scene_placements/pivotlight.js";
import SURFACES from "../src/content/scene_surfaces/pivotlight.js";
import { SURF } from "../src/render/hd2d/surface_field.js";
import { sharedContent, emptyRoom, bossArena, bossReady } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { zoneRuleTests } from "./hd2d_zone_rules.mjs";

const content = sharedContent();
const zone = content.get("zone.pivotlight");
const START = zone.params.roomPools.start[0], PORCH = zone.params.roomPools.combat[0], BOSS = zone.params.roomPools.boss[0];

function describe(world, ticks = 1) {
  const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
  try {
    const backend = fakeBackend();
    const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend });
    view.setWorld(world);
    for (let i = 0; i < ticks; i++) { view.tickCamera(world); view.render(world, DT, "game"); }
    return backend.last;
  } finally { fake.restore(); }
}
const vertexOf = (ter, x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);
const worldOf = (room, seed = 4145) => emptyRoom({ room, seed, encounter: "none" });
const sceneryOf = (room, seed = 4145) => { const atlas = createAtlas(), world = worldOf(room, seed); return { atlas, world, sc: buildScenery(world, { atlas }) }; };
const placedOf = (sc) => sc.trees.filter((b) => b.id.startsWith("prop:"));

export default {
  ...zoneRuleTests("zone.pivotlight", { minRooms: 3 }),

  "地形照補充包（#63）：首領房的場地與終局島四周是虛空（沒支撐的邊＝往下到霧裡），起點房往上的牆比地板明顯高": (t) => {
    const ring = (ter, lo, hi) => { let n = 0, deep = 0; for (let k = 0; k < ter.dist.length; k++) if (!ter.walk[k] && ter.dist[k] >= lo && ter.dist[k] <= hi && !ter.mat[k]) { n++; if (ter.heights[k] <= -2) deep++; } return { n, deep }; };
    const boss = sceneryOf(BOSS).sc.terrain, b = ring(boss, 4, 8);
    t.ok(b.n > 200 && b.deep / b.n >= 0.9, `${BOSS}：離地板 4–8 單位 ${b.deep}/${b.n} 在 −2 以下（虛空）`);
    t.ok(boss.surf && boss.surf.some((s) => s === SURF.FOG), "首領房有 FOG（沒支撐的邊）");
    const start = sceneryOf(START).sc.terrain, sf = SURFACES.rooms[START];
    let up = 0, high = 0;
    for (let k = 0; k < start.dist.length; k++) if (start.surf[k] === SURF.UP && start.dist[k] >= 2.2 && start.dist[k] <= 3.5) { up++; if (start.heights[k] >= 1.6) high++; }
    t.ok(sf && up > 40 && high / up >= 0.75, `${START}：往上的牆離地板 2.2–3.5 單位 ${high}/${up} ≥ 1.6`);
  },

  "終局島：走道兩旁是同高不可走的一圈平台邊（高度 0），再往外才是虛空": (t) => {
    const E = content.get(BOSS).params.ending, ter = sceneryOf(BOSS).sc.terrain;
    let flat = 0, n = 0;
    for (let y = E.pillar.y + 4; y < E.threshold.y - 4; y += 2) for (const x of [54.5, 74]) { const k = vertexOf(ter, x, y); n++; if (ter.surf[k] === SURF.FLAT && Math.abs(ter.heights[k]) < 0.05) flat++; }
    t.ok(n > 10 && flat / n >= 0.8, `走道兩旁的平台邊 ${flat}/${n}`);
    const k = vertexOf(ter, 50, 40);
    t.ok(ter.heights[k] <= -2, `走道外 (50, 40) 是虛空（${ter.heights[k].toFixed(2)}）`);
  },

  "照規格包的擺放資料放：起點房的石堆變成直角石稜、門廊的樹籬變成折面石屏，跟補滿的同一個後仰": (t) => {
    const start = sceneryOf(START).sc;
    t.ok(placedOf(start).filter((b) => b.kind === "prism").length >= 15, `${START} 的石稜 ${placedOf(start).filter((b) => b.kind === "prism").length} 個`);
    t.ok(placedOf(start).every((b) => b.lean === start.trees[0].lean), "擺放的立牌跟補滿的同一個後仰（決定 17）");
    const porch = sceneryOf(PORCH).sc;
    t.ok(placedOf(porch).filter((b) => b.kind === "screen").length >= 8, `${PORCH} 的折面石屏 ${placedOf(porch).filter((b) => b.kind === "screen").length} 個`);
    t.ok([...start.trees, ...porch.trees].every((b) => /^(pivot|land\|pivotlight)\|/.test(b.frame)), "都是樞光庭自己的格（land|＝房間的碰撞障礙，舊畫面主題的畫法）");
  },

  "浮在半空的拱頂（底部離地 > 1）不畫": (t) => {
    const list = PLACEMENTS[START.slice(10)], floating = list.filter((o) => o.b > 1 && o.h >= 0.5);
    t.ok(floating.length >= 1, `起點房本來就有浮空的物件（${floating.map((o) => o.n)}）`);
    const props = placedOf(sceneryOf(START).sc);
    for (const o of floating) {
      const feet = [{ x: o.x, y: o.y }, { x: o.x, y: o.y + (extents(o.w, o.d, o.a).ey / 2) * 0.85 }];
      const hit = props.find((b) => feet.some((f) => Math.hypot(b.foot.x - f.x, b.foot.y - f.y) < 0.05));
      t.ok(!hit, `浮空的 ${o.n}（底部 ${o.b}）被畫成 ${hit?.id}`);
    }
  },

  "起點房的多面刻度柱（房間的碰撞障礙）畫得出來：每一根的佔地底邊中點都有刻度柱的立牌": (t) => {
    const { world, sc } = sceneryOf(START);
    const pillars = world.room.rectObstacles.filter((o) => o.type === "pivotPillar");
    t.ok(pillars.length >= 2, `刻度柱 ${pillars.length} 根`);
    for (const o of pillars) {
      const b = sc.trees.find((c) => c.kind === "pivotPillar" && Math.hypot(c.foot.x - (o.x + o.w / 2), c.foot.y - (o.y + o.h)) < 0.05);
      t.ok(b, `刻度柱 @(${o.x.toFixed(1)}, ${o.y.toFixed(1)}) 沒有畫出來`);
    }
  },

  "地板中間的小洞（模擬的圓形障礙，門廊的兩棵山毛櫸）上有立牌：不會被看不見的東西擋住": (t) => {
    const { world, sc } = sceneryOf(PORCH);
    const holes = world.room.circleObstacles.filter((c) => c.hole);
    t.ok(holes.length >= 2, `門廊的小洞 ${holes.length} 個`);
    for (const c of holes) t.ok(sc.trees.some((b) => Math.hypot(b.foot.x - c.x, b.foot.y - c.y) < 0.05), `小洞 @(${c.x.toFixed(1)}, ${c.y.toFixed(1)}) 沒有立牌`);
  },

  "虛空：幾根從虛空升起的方石柱（壓進地形、鏡頭那一側頂端在地板以下）、空隙看得出來（虛空大部分沒有東西）；霧是暗靛色而且往下幾乎蓋滿": (t) => {
    const { sc } = sceneryOf(BOSS), ter = sc.terrain;
    let fog = 0, spire = 0, bad = 0;
    for (let k = 0; k < ter.dist.length; k++) {
      if (ter.surf[k] !== SURF.FOG || ter.dist[k] < 3 || ter.dist[k] > 14) continue;
      fog++;
      if (ter.mat[k]) { spire++; if (!ter.rise[k] && ter.heights[k] > -0.1) bad++; }
    }
    t.ok(spire > 20, `${BOSS}：虛空裡的方石柱 ${spire} 個頂點`);
    t.ok(spire / fog < 0.3, `空隙看得出來：方石柱 ${spire}／虛空 ${fog} 個頂點`);
    t.eq(bad, 0, "鏡頭那一側的方石柱頂端在地板以下");
    t.ok(!sc.trees.some((b) => ter.surf[vertexOf(ter, b.foot.x, b.foot.y)] === SURF.FOG && !ter.mat[vertexOf(ter, b.foot.x, b.foot.y)]), "虛空裡沒有立牌（沒有地）");
    const fogLook = describe(worldOf(START), 1).post.fog;
    t.ok(fogLook.color[2] > fogLook.color[0] && fogLook.color[2] < 0.5, `霧的顏色（暗靛）${fogLook.color}`);
    t.ok(fogLook.belowMax >= 0.8, `belowMax ${fogLook.belowMax}`);
  },

  "規格的大石堆（BlockedRocks…）壓進地形變成 3D 的方石，不畫成寬的立牌；鏡頭那一側的架子塞頂端接近地板的方石": (t) => {
    for (const room of [START, PORCH]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      const mat = ter.mat.reduce((a, v) => a + v, 0);
      t.ok(mat > 60, `${room}：壓進地形的方石 ${mat} 個頂點`);
      const wide = sc.trees.filter((b) => b.kind === "prism" && b.size.w > 3.8);
      t.ok(!wide.length, `${room}：寬的石稜立牌 ${wide.map((b) => b.id)}`);
    }
    const ter = sceneryOf(START).sc.terrain;
    let shelf = 0, filled = 0;
    const topNear = (k) => { const c0 = k % ter.cols, r0 = (k / ter.cols) | 0; for (let dr = -3; dr <= 3; dr++) for (let dc = -3; dc <= 3; dc++) { const j = (r0 + dr) * ter.cols + c0 + dc; if (ter.mat[j] && ter.heights[j] > -0.95 && ter.heights[j] < 0) return true; } return false; };
    for (let k = 0; k < ter.dist.length; k++) if (ter.surf[k] === SURF.SHELF && ter.dist[k] >= 3 && ter.dist[k] <= 8) { shelf++; if (topNear(k)) filled++; }
    t.ok(shelf > 30 && filled / shelf > 0.5, `${START}：架子上 1.5 單位內有頂端 −0.95～0 的方石 ${filled}/${shelf}`);
  },


  "首領房的大型開口環：場地外圍一圈環石，各自站在從虛空升起的石台上（壓進地形、頂面接近地板），南邊鏡頭那一側是缺口": (t) => {
    const { world, sc } = sceneryOf(BOSS), ter = sc.terrain;
    const ring = sc.trees.filter((b) => b.kind === "ringStone");
    t.ok(ring.length >= 10, `開口環的環石 ${ring.length} 塊`);
    for (const b of ring) { const k = vertexOf(ter, b.foot.x, b.foot.y); t.ok(ter.mat[k] && ter.rise[k] && b.footH > 0.2 && b.footH < 1, `${b.id} 站在石台上（腳底高 ${b.footH.toFixed(2)}）`); }
    const [cx, cy] = world.room.layout.arena.at;
    const angles = ring.map((b) => Math.atan2(b.foot.y - cy, b.foot.x - cx)).sort((a, b) => a - b);
    let gap = 0, at = 0;
    for (let i = 0; i < angles.length; i++) { const g = ((angles[(i + 1) % angles.length] - angles[i]) + Math.PI * 2) % (Math.PI * 2) || Math.PI * 2; if (g > gap) { gap = g; at = angles[i] + g / 2; } }
    t.ok(gap > Math.PI / 4, `有一個缺口（最大的空隙 ${(gap * 180 / Math.PI).toFixed(0)}°）`);
    t.ok(Math.sin(at) > 0.5, `缺口在南邊（鏡頭那一側），方向 ${(at * 180 / Math.PI).toFixed(0)}°`);
  },


  "終局島：走道兩旁的平台邊上有刻度柱（站得住、發淡金光），從門檻一路到光柱": (t) => {
    const E = content.get(BOSS).params.ending;
    const { world, sc } = sceneryOf(BOSS), ter = sc.terrain;
    const posts = sc.trees.filter((b) => b.kind === "pivotPillar");
    const lo = Math.min(E.pillar.y, E.threshold.y), hi = Math.max(E.pillar.y, E.threshold.y);
    const along = posts.filter((b) => b.foot.y >= lo - 3 && b.foot.y <= hi + 3 && Math.abs(b.foot.x - E.pillar.x) < 12);
    t.ok(along.length >= 12, `終局島走道的刻度柱 ${along.length} 根`);
    t.ok(along.some((b) => b.foot.x < E.pillar.x) && along.some((b) => b.foot.x > E.pillar.x), "兩旁都有");
    for (const b of along) { const k = vertexOf(ter, b.foot.x, b.foot.y); t.ok(!ter.walk[k] && ter.surf[k] !== SURF.FOG && Math.abs(b.footH) < 0.1, `${b.id} 站在平台邊上（腳底高 ${b.footH.toFixed(2)}）`); }
    const lights = describeLights(world, { time: 1, scenery: sc }).filter((l) => l.source === "scenery");
    t.ok(lights.length >= along.length / 2 && lights.every((l) => l.color[0] >= l.color[2]), `刻度柱的淡金光 ${lights.length} 盞`);
  },


  "門廊：門（敲門的地方）兩旁各一面折面石屏（站得住）、門後一排石屏當門面，門前沒有景物擋住門": (t) => {
    const { world, sc } = sceneryOf(PORCH), ter = sc.terrain, door = world.room.exitAt;
    const near = sc.trees.filter((b) => b.kind === "porchFold" && Math.hypot(b.foot.x - door.x, b.foot.y - door.y) < 7);
    t.ok(near.some((b) => b.foot.x < door.x) && near.some((b) => b.foot.x > door.x), `門 (${door.x}, ${door.y}) 兩旁的石屏 ${near.length} 面`);
    for (const b of near) t.ok(!ter.walk[vertexOf(ter, b.foot.x, b.foot.y)] && b.footH >= -0.05, `${b.id} 站得住（不在地板上、腳底高 ${b.footH.toFixed(2)}）`);
    const front = sc.trees.filter((b) => b.foot.y > door.y - 0.3 && b.foot.y < door.y + 4 && Math.abs(b.foot.x - door.x) < 3);
    t.ok(!front.length, `門前（門的南邊、左右 3 單位內）不能有景物擋住門：${front.map((b) => `${b.id}(${b.kind})`).join(", ")}`);
    t.ok(sc.trees.some((b) => b.kind === "screen" && b.foot.y < door.y && Math.abs(b.foot.x - door.x) < 6), "門後有一排折面石屏（門面）");
  },

  "首領（三誓斷界者）在首領房畫得出來（首領是立牌、景物是樞光庭的）": (t) => {
    const w = bossArena("enemy.trioath", { room: BOSS, seed: 4145, scale: { hp: 1, damage: 0 } });
    bossReady(w, "enemy.trioath", { keepAlive: true });
    const d = describe(w, 3);
    t.ok(d.billboards.some((b) => b.frame.startsWith("enemy.trioath|")), "三誓斷界者是立牌");
    t.ok(d.scenery.trees.some((b) => b.kind === "ringStone"), "首領房有開口環");
  },

  "手做的舊樞光庭房間（沒有原版可走格）畫得出來、不會出錯": (t) => {
    for (const id of ["room.pivot_gate", "room.pivot_porch", "room.pivot_ring"]) {
      const d = describe(emptyRoom({ room: id, seed: 1, encounter: "none" }), 2);
      t.ok(d && d.scenery, id);
    }
  },

  "同一個畫風：每一格景物的外緣是深色外框（虛空的碎塊也是）、不是亮的純色": (t) => {
    const bad = [];
    for (const room of [START, PORCH, BOSS]) {
      const { atlas, sc } = sceneryOf(room);
      for (const key of sc.frames.keys()) {
        const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize;
        const px = (x, y) => (x < 0 || y < 0 || x >= f.w || y >= f.h ? null : page.data.subarray(((f.y + y) * S + f.x + x) * 4, ((f.y + y) * S + f.x + x) * 4 + 4));
        let edge = 0, dark = 0;
        for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
          const p = px(x, y);
          if (!p || p[3] === 0) continue;
          const out = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const q = px(x + dx, y + dy); return !q || q[3] === 0; });
          if (!out) continue;
          edge++;
          if (p[0] + p[1] + p[2] < 150) dark++;
        }
        if (edge && dark / edge < 0.85) bad.push(`${room} ${key}：外緣深色 ${dark}/${edge}`);
      }
    }
    t.ok(!bad.length, bad.slice(0, 8).join("\n    "));
  },
};
