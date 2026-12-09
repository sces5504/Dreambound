// HD-2D 樞光庭（Zone_Primus，區域檔名 pivotlight，主題 "pivotlight"）的場景（issue #45；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/E6_PIVOTLIGHT.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs；樞光庭只有 3 間房：起點 0057、門廊 0055、首領房 0054）；
//   2. 照規格包的擺放資料放（換成樞光庭的樣子：直角石稜、折面石屏、刻度柱）；浮在半空的拱頂不畫；
//   3. 起點房的多面刻度柱（房間的碰撞障礙 pivotPillar）畫得出來（不畫會被看不見的東西擋住）；
//   4. 虛空：鏡頭那一側往下看是暗靛的霧與漂浮的折面石板碎塊（都在地面以下、只在斷崖底）；
//   5. 規格的地標：首領房的大型開口環（場地外圍一圈石稜，留一個缺口）、終局區走道兩旁的刻度柱（發淡金光）、門廊的門兩旁的折面石屏；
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

  "虛空：鏡頭那一側往下看是漂浮的折面石板碎塊（只在斷崖底、整塊在地面 0.4 以下）、霧是暗靛色而且往下幾乎蓋滿": (t) => {
    for (const room of [START, PORCH, BOSS]) {
      const { sc } = sceneryOf(room), ter = sc.terrain, cos = Math.cos((sc.trees[0].lean * Math.PI) / 180);
      const shards = sc.trees.filter((b) => b.id.startsWith("void:"));
      t.ok(shards.length >= 20, `${room}：虛空的碎塊 ${shards.length} 塊`);
      for (const b of shards) {
        const k = vertexOf(ter, b.foot.x, b.foot.y), top = b.footH + b.size.h * b.anchor.y * cos;
        if (ter.rise[k] || top > -0.4) { t.ok(false, `${room}：${b.id} 在土坡上或冒出地面（頂端 ${top.toFixed(2)}）`); break; }
      }
    }
    const fog = describe(worldOf(START), 1).post.fog;
    t.ok(fog.color[2] > fog.color[0] && fog.color[2] < 0.5, `霧的顏色（暗靛）${fog.color}`);
    t.ok(fog.belowMax >= 0.8, `belowMax ${fog.belowMax}`);
  },

  "首領房的大型開口環：場地外圍一圈石稜（站在土坡上、離場地中心差不多一樣遠），留一個缺口": (t) => {
    const { world, sc } = sceneryOf(BOSS), ter = sc.terrain;
    const ring = sc.trees.filter((b) => b.kind === "ringStone");
    t.ok(ring.length >= 8, `開口環的石稜 ${ring.length} 塊`);
    for (const b of ring) t.ok(ter.rise[vertexOf(ter, b.foot.x, b.foot.y)] && b.footH > 0.2, `${b.id} 站在土坡上（腳底高 ${b.footH.toFixed(2)}）`);
    const [cx, cy] = world.room.layout.arena.at;
    const angles = ring.map((b) => Math.atan2(b.foot.y - cy, b.foot.x - cx)).sort((a, b) => a - b);
    let gap = 0;
    for (let i = 0; i < angles.length; i++) gap = Math.max(gap, ((angles[(i + 1) % angles.length] - angles[i]) + Math.PI * 2) % (Math.PI * 2) || Math.PI * 2);
    t.ok(gap > Math.PI / 4, `有一個缺口（最大的空隙 ${(gap * 180 / Math.PI).toFixed(0)}°）`);
  },

  "終局區：走道兩旁有刻度柱（站在土坡上、發淡金光），從門檻一路到光柱": (t) => {
    const E = content.get(BOSS).params.ending;
    const { world, sc } = sceneryOf(BOSS), ter = sc.terrain;
    const posts = sc.trees.filter((b) => b.kind === "pivotPillar");
    const lo = Math.min(E.pillar.y, E.threshold.y), hi = Math.max(E.pillar.y, E.threshold.y);
    const along = posts.filter((b) => b.foot.y >= lo - 3 && b.foot.y <= hi + 3 && Math.abs(b.foot.x - E.pillar.x) < 12);
    t.ok(along.length >= 6, `終局區走道的刻度柱 ${along.length} 根`);
    t.ok(along.some((b) => b.foot.x < E.pillar.x) && along.some((b) => b.foot.x > E.pillar.x), "兩旁都有");
    for (const b of along) t.ok(ter.rise[vertexOf(ter, b.foot.x, b.foot.y)] && b.footH > 0.2, `${b.id} 站在土坡上`);
    const lights = describeLights(world, { time: 1, scenery: sc }).filter((l) => l.source === "scenery");
    t.ok(lights.length >= along.length / 2 && lights.every((l) => l.color[0] >= l.color[2]), `刻度柱的淡金光 ${lights.length} 盞`);
  },

  "門廊：門（敲門的地方）兩旁各一面折面石屏（站在土坡上）、門後一排石屏當門面，門前沒有景物擋住門": (t) => {
    const { world, sc } = sceneryOf(PORCH), ter = sc.terrain, door = world.room.exitAt;
    const near = sc.trees.filter((b) => b.kind === "porchFold" && Math.hypot(b.foot.x - door.x, b.foot.y - door.y) < 7);
    t.ok(near.some((b) => b.foot.x < door.x) && near.some((b) => b.foot.x > door.x), `門 (${door.x}, ${door.y}) 兩旁的石屏 ${near.length} 面`);
    for (const b of near) t.ok(!ter.walk[vertexOf(ter, b.foot.x, b.foot.y)] && b.footH > 0.2, `${b.id} 站在土坡上`);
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
