// HD-2D 霜燧峰（Zone_SnowMountain，主題 "snowmountain"）的場景（issue #42；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/E3_FROSTFLINT.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs）：每間房建得出景物、不站在可走格上、鏡頭那一側沒有冒出來的東西、角色不被蓋住、視線不被擋；
//   2. 照規格包的擺放資料放：碎岩、冰晶、黑曜石晶簇、圖騰柱、浮冰；名字分錯的（橋、湖岸、繞場地一圈的弧形欄杆）不畫；大的冰晶發冷光；
//   3. 規格的地標：首領房外圍一圈冰岩冠、起點房出生點北邊的矮石避風牆；
//   4. 首領（冬王）在首領房（room.spec_0087）裡畫得出來、首領前廳也是；手做的舊霜燧峰房間（沒有原版可走格）不會出錯；
//   5. 同一個畫風：每一格景物都有深色外框、不是亮的純色，石頭與冰是冷色（藍 ≥ 紅）。
// 紅燈時：訊息寫哪一間房、哪一個立牌。

import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { describeLights } from "../src/render/hd2d/lights.js";
import { sharedContent, emptyRoom, bossArena, bossReady, advance, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { zoneRuleTests } from "./hd2d_zone_rules.mjs";

const content = sharedContent();
const zone = content.get("zone.frostflint");
const BOSS_ROOM = zone.params.roomPools.boss[0];
const START_ROOM = zone.params.roomPools.start[0];

/** 搭好的世界交給新畫面畫幾幀，回傳最後一幀的場景描述。 */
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
const worldOf = (room, seed = 4142) => emptyRoom({ room, seed, encounter: "none" });
const sceneryOf = (room, seed = 4142) => { const atlas = createAtlas(), world = worldOf(room, seed); return { atlas, world, sc: buildScenery(world, { atlas }) }; };
const placedOf = (sc) => sc.trees.filter((b) => !b.id.startsWith("tree:"));

export default {
  ...zoneRuleTests("zone.frostflint"),

  "照規格包的擺放資料放（碎岩 room.spec_0088、冰原 room.spec_0095、首領前廳）：岩石、冰晶、黑曜石、圖騰柱、浮冰都有": (t) => {
    const { sc } = sceneryOf("room.spec_0088");
    const kinds = new Set(placedOf(sc).map((b) => b.kind));
    for (const k of ["rock", "crystal", "totem"]) t.ok(kinds.has(k), `room.spec_0088 少了 ${k}（有：${[...kinds].join("、")}）`);
    t.ok(placedOf(sc).some((b) => b.frame.startsWith("snow|obsidian|")), "room.spec_0088 的黑曜石晶簇");
    t.ok(placedOf(sceneryOf("room.spec_0095").sc).some((b) => b.kind === "ice"), "room.spec_0095 的浮冰");
    t.ok(sc.trees.some((b) => b.id.startsWith("tree:") && b.frame.startsWith("snow|pine|")), "擺放資料以外的土坡補滿了積雪雪松");
    t.ok(placedOf(sc).every((b) => b.lean === sc.trees[0].lean), "擺放的立牌跟補滿的同一個後仰（決定 17）");
    const ante = content.get(BOSS_ROOM).params.antechamber;
    t.ok(placedOf(sceneryOf(ante).sc).length >= 10, `首領前廳 ${ante} 照擺放資料放了東西`);
  },

  "名字分錯的不畫：首領房繞場地一圈的弧形欄杆（佔地是整圈的外框）不會切成一條直線放在場地附近": (t) => {
    const { sc, world } = sceneryOf(BOSS_ROOM);
    const [cx, cy] = world.room.layout.arena.at;
    const near = sc.trees.filter((b) => b.kind === "fence" && Math.hypot(b.foot.x - cx, b.foot.y - cy) < 18);
    t.eq(near.length, 0, `場地中心 18 單位內的柵欄：${near.map((b) => `${b.id}@(${b.foot.x.toFixed(1)}, ${b.foot.y.toFixed(1)})`).join("、")}`);
  },

  "大的冰晶與冰岩冠會發冷光：景物立牌帶 light，光源清單裡是冷色（藍 > 紅）": (t) => {
    for (const room of ["room.spec_0088", BOSS_ROOM]) {
      const { sc, world } = sceneryOf(room);
      const glowing = sc.trees.filter((b) => b.light);
      t.ok(glowing.length >= 3, `${room}：發光的景物 ${glowing.length} 個`);
      const lights = describeLights(world, { time: 1, scenery: sc }).filter((l) => l.source === "scenery");
      t.eq(lights.length, glowing.length, `${room}：每個發光的景物一個光源`);
      t.ok(lights.every((l) => l.color[2] > l.color[0]), `${room}：冷色`);
    }
  },

  "規格的地標：首領房外圍一圈冰岩冠（站在土坡上、不在鏡頭那一側）；起點房出生點北邊有矮石避風牆": (t) => {
    const { sc } = sceneryOf(BOSS_ROOM);
    const crowns = sc.trees.filter((b) => b.kind === "crown"), ter = sc.terrain;
    t.ok(crowns.length >= 6, `首領房的冰岩冠 ${crowns.length} 個`);
    for (const b of crowns) {
      const k = Math.round((b.foot.y - ter.y0) / ter.cell) * ter.cols + Math.round((b.foot.x - ter.x0) / ter.cell);
      t.ok(ter.rise[k] && b.footH > 0.2, `${b.id} 站在土坡上（腳底高 ${b.footH.toFixed(2)}）`);
    }
    const start = sceneryOf(START_ROOM), spawn = start.world.room.heroSpawn;
    const walls = start.sc.trees.filter((b) => b.frame.startsWith("snow|windbreak|"));
    t.eq(walls.length, 1, `${START_ROOM} 一道避風牆`);
    t.ok(walls.every((b) => b.foot.y < spawn.y && b.footH > 0.2), `避風牆在出生點北邊的土坡上（${walls.map((b) => `(${b.foot.x.toFixed(1)}, ${b.foot.y.toFixed(1)}) 高 ${b.footH.toFixed(2)}`)}）`);
  },

  "首領（冬王）在首領房畫得出來（首領是立牌、景物是霜燧峰的），首領前廳也是": (t) => {
    const boss = zone.params.encounters.boss.bosses[0];
    const w = bossArena(boss, { room: BOSS_ROOM, seed: 4142, scale: { hp: 1, damage: 0 } });
    bossReady(w, boss, { walk: 160, keepAlive: true }); // 出生點在場地南邊的入口：要往北走一段才進場地
    advance(w, 30, idle());
    const d = describe(w, 3);
    t.ok(d.billboards.some((b) => b.frame.startsWith(`${boss}|`)), `${boss} 要是立牌`);
    t.ok(d.scenery.trees.some((b) => b.kind === "crown"), `${boss} 的房間有冰岩冠`);
    const ante = content.get(BOSS_ROOM).params.antechamber;
    const da = describe(worldOf(ante), 2);
    t.ok(da.scenery.trees.some((b) => b.frame.startsWith("snow|")), `首領前廳 ${ante} 是霜燧峰的景物`);
  },

  "手做的舊霜燧峰房間（沒有原版可走格）畫得出來、不會出錯": (t) => {
    const ids = content.all("room").map((r) => r.id).filter((id) => id.startsWith("room.snow_"));
    t.ok(ids.length >= 5, `舊房間 ${ids.length} 間`);
    for (const id of ids) {
      const d = describe(emptyRoom({ room: id, seed: 1, encounter: "none" }), 2);
      t.ok(d && d.scenery, `${id}`);
    }
  },

  "同一個畫風：每一格景物的外緣是深色外框、不是亮的純色；石頭、冰、雪松是冷色（藍 ≥ 紅）": (t) => {
    const bad = [];
    const WOOD = /^snow\|(totem|barrel|logs|post|fence)\|/; // 木頭的（圖騰、木桶、柴堆、柱、柵欄）是暖的灰褐
    for (const room of ["room.spec_0088", "room.spec_0095", BOSS_ROOM, START_ROOM, "room.spec_0101"]) {
      const { atlas, sc } = sceneryOf(room);
      for (const key of sc.frames.keys()) {
        if (!key.startsWith("snow|")) continue;
        const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize;
        const px = (x, y) => (x < 0 || y < 0 || x >= f.w || y >= f.h ? null : page.data.subarray(((f.y + y) * S + f.x + x) * 4, ((f.y + y) * S + f.x + x) * 4 + 4));
        let edge = 0, dark = 0, opaque = 0, sat = 0, warm = 0;
        for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
          const p = px(x, y);
          if (!p || p[3] < 128) continue;
          opaque++;
          const mx = Math.max(p[0], p[1], p[2]), mn = Math.min(p[0], p[1], p[2]);
          if (mx > 60 && (mx - mn) / mx > 0.75) sat++;
          if (p[0] > p[2] + 4) warm++;
          const isEdge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const q = px(x + dx, y + dy); return !q || q[3] < 128; });
          if (!isEdge) continue;
          edge++;
          if (p[0] + p[1] + p[2] < 3 * 48) dark++;
        }
        if (!opaque) continue;
        if (dark / edge < 0.85) bad.push(`${room} ${key}：外緣只有 ${Math.round((dark / edge) * 100)}% 是深色外框`);
        if (sat / opaque > 0.05) bad.push(`${room} ${key}：${Math.round((sat / opaque) * 100)}% 是很飽和的亮色`);
        if (!WOOD.test(key) && warm / opaque > 0.08) bad.push(`${room} ${key}：${Math.round((warm / opaque) * 100)}% 是暖色`);
      }
    }
    t.ok(!bad.length, `${bad.length} 格：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },
};
