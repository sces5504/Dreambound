// HD-2D 風桅群島（Zone_Sky，區域檔名 windmast，主題 "sky"）的場景（issue #43；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/E4_WINDMAST.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs）：每間房建得出景物、不站在可走格上、鏡頭那一側沒有冒出來的東西、角色不被蓋住、視線不被擋；
//   2. 照規格包的擺放資料放：崖岩（room.spec_0065）、斷掉的拱廊柱（room.spec_0070）；浮在半空的碎石與拱頂不畫（立牌的腳底一定貼地，畫出來是插在地上的細石片）；
//      擋路的球（UniverseSphere／Sphere）畫成貼地的星石（導航網格為它挖了洞，不畫會被看不見的東西擋住）；
//   3. 看起來是浮在雲上的島：鏡頭那一側往下看是雲海（雲都在地面以下、只在斷崖底），土坡深處是雲堤、近處是島上的岩石與樹；往下的霧是天空的淡藍、幾乎蓋滿；
//   4. 規格的地標：首領房外圍一圈斷桅（站在土坡上）、起點房的短風旗與風燈（風燈發暖光）；
//   5. 首領（暮織者）在首領房（room.spec_0058）裡畫得出來、首領前廳也是；手做的舊風桅群島房間（沒有原版可走格）不會出錯；
//   6. 同一個畫風：每一格景物（雲除外：雲照舊畫面不描外框）都有深色外框、不是亮的純色。
// 紅燈時：訊息寫哪一間房、哪一個立牌。

import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { describeLights } from "../src/render/hd2d/lights.js";
import { sharedContent, emptyRoom, bossArena, advance, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { extents } from "../src/render/hd2d/placed.js";
import PLACEMENTS from "../src/content/scene_placements/windmast.js";
import { zoneRuleTests } from "./hd2d_zone_rules.mjs";

const content = sharedContent();
const zone = content.get("zone.windmast");
const BOSS_ROOM = zone.params.roomPools.boss[0];
const START_ROOM = zone.params.roomPools.start[0];
const ANTE = content.get(BOSS_ROOM).params.antechamber;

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
const vertexOf = (ter, x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);
const worldOf = (room, seed = 4143) => emptyRoom({ room, seed, encounter: "none" });
const sceneryOf = (room, seed = 4143) => { const atlas = createAtlas(), world = worldOf(room, seed); return { atlas, world, sc: buildScenery(world, { atlas }) }; };
/** 照擺放資料放的立牌（補滿的是 tree:／bank:／under:）。 */
const placedOf = (sc) => sc.trees.filter((b) => b.id.startsWith("prop:"));

export default {
  ...zoneRuleTests("zone.windmast"),

  "照規格包的擺放資料放：崖岩（room.spec_0065）、斷掉的拱廊柱（room.spec_0070）都有，跟補滿的同一個後仰": (t) => {
    const { sc } = sceneryOf("room.spec_0065");
    t.ok(placedOf(sc).filter((b) => b.kind === "rock").length >= 15, `room.spec_0065 的崖岩 ${placedOf(sc).length} 個`);
    t.ok(placedOf(sc).every((b) => b.lean === sc.trees[0].lean), "擺放的立牌跟補滿的同一個後仰（決定 17）");
    const cols = placedOf(sceneryOf("room.spec_0070").sc).filter((b) => b.kind === "column");
    t.ok(cols.length >= 2, `room.spec_0070 的斷柱 ${cols.length} 根`);
  },

  "浮在半空的碎石與拱頂（底部離地 > 1）不畫：浮空物件畫出來的腳底位置（佔地中心或南緣）上沒有立牌": (t) => {
    for (const room of ["room.spec_0065", "room.spec_0066", "room.spec_0070", "room.spec_0082"]) {
      const list = PLACEMENTS[room.replace("room.spec_", "")], floating = list.filter((o) => o.b > 1 && o.h >= 0.5 && o.k !== "other");
      t.ok(floating.length >= 3, `${room} 本來就有浮空的物件（${floating.length} 個；測試才有意義）`);
      const props = placedOf(sceneryOf(room).sc);
      for (const o of floating) {
        const feet = [{ x: o.x, y: o.y }, { x: o.x, y: o.y + (extents(o.w, o.d, o.a).ey / 2) * 0.85 }];
        const hit = props.find((b) => feet.some((f) => Math.hypot(b.foot.x - f.x, b.foot.y - f.y) < 0.05));
        t.ok(!hit, `${room}：浮空的 ${o.n}（底部 ${o.b}）被畫成 ${hit?.id}`);
      }
    }
  },

  "擋路的球（UniverseSphere／Sphere）畫成貼地的星石：導航網格為它挖的洞（地板邊上的缺口、地板中間的小洞）上都有立牌，不會被看不見的東西擋住": (t) => {
    let checked = 0;
    for (const [id, list] of Object.entries(PLACEMENTS)) {
      const spheres = list.filter((o) => /Sphere/.test(o.n));
      if (!spheres.length) continue;
      const { sc } = sceneryOf(`room.spec_${id}`), ter = sc.terrain;
      const orbs = sc.trees.filter((b) => b.kind === "orb");
      for (const o of spheres) {
        const k = vertexOf(ter, o.x, o.y);
        if (ter.walk[k] || ter.dist[k] > 1.5 || !ter.rise[k]) continue; // 只看挖在地板邊上、地板中間的（鏡頭那一側照規則不放高的東西）
        checked++;
        t.ok(orbs.some((b) => Math.hypot(b.foot.x - o.x, b.foot.y - o.y) < 0.05), `room.spec_${id}：${o.n} @(${o.x}, ${o.y}) 沒有畫出來`);
      }
    }
    t.ok(checked >= 40, `檢查了 ${checked} 顆`);
  },

  "浮在雲上的島：鏡頭那一側往下看是雲海——雲只在斷崖底（不在土坡上）、整朵在地面 0.4 以下；土坡近處是島上的岩石與樹，深處是雲堤": (t) => {
    for (const room of ["room.spec_0065", "room.spec_0079", START_ROOM, BOSS_ROOM]) {
      const { sc } = sceneryOf(room), ter = sc.terrain, cos = Math.cos((sc.trees[0].lean * Math.PI) / 180);
      const under = sc.trees.filter((b) => b.id.startsWith("under:")), banks = sc.trees.filter((b) => b.id.startsWith("bank:")), near = sc.trees.filter((b) => b.id.startsWith("tree:"));
      t.ok(under.length >= 30, `${room}：雲海 ${under.length} 朵`);
      for (const b of under) {
        const k = vertexOf(ter, b.foot.x, b.foot.y), top = b.footH + b.size.h * b.anchor.y * cos;
        if (ter.rise[k] || top > -0.4) { t.ok(false, `${room}：${b.id} 在土坡上或冒出地面（頂端 ${top.toFixed(2)}）`); break; }
      }
      t.ok(banks.length >= 30 && banks.every((b) => b.kind === "cloud" && ter.rise[vertexOf(ter, b.foot.x, b.foot.y)]), `${room}：土坡深處的雲堤 ${banks.length} 朵，都在土坡上`);
      t.ok(near.length >= 10 && near.every((b) => b.kind !== "cloud"), `${room}：土坡近處的島上景物 ${near.length} 個，沒有雲`);
      t.ok(Math.min(...banks.map((b) => ter.dist[vertexOf(ter, b.foot.x, b.foot.y)])) > Math.max(...near.map((b) => ter.dist[vertexOf(ter, b.foot.x, b.foot.y)])) - 1, `${room}：雲堤比島上的景物離地板遠`);
    }
  },

  "往下的霧是天空的淡藍（藍 > 紅）、斷崖底下幾乎蓋滿（belowMax ≥ 0.85）：島的岩壁沒進天空裡": (t) => {
    const fog = describe(worldOf("room.spec_0065"), 1).post.fog;
    t.ok(fog.color[2] > fog.color[0] && fog.color[2] > 0.5, `霧的顏色 ${fog.color}`);
    t.ok(fog.belowMax >= 0.85, `belowMax ${fog.belowMax}`);
  },

  "規格的地標：首領房外圍一圈斷桅（站在土坡上）；起點房有短風旗與一盞發暖光的風燈": (t) => {
    const { sc } = sceneryOf(BOSS_ROOM), ter = sc.terrain;
    const masts = sc.trees.filter((b) => b.id.startsWith("prop:") && b.kind === "mast");
    t.ok(masts.length >= 6, `首領房的斷桅 ${masts.length} 根`);
    for (const b of masts) t.ok(ter.rise[vertexOf(ter, b.foot.x, b.foot.y)] && b.footH > 0.2, `${b.id} 站在土坡上（腳底高 ${b.footH.toFixed(2)}）`);
    const start = sceneryOf(START_ROOM);
    const flag = start.sc.trees.filter((b) => b.kind === "flag"), lamp = start.sc.trees.filter((b) => b.kind === "lamp");
    t.eq([flag.length, lamp.length], [1, 1], `${START_ROOM} 一支風旗、一盞風燈`);
    t.ok([...flag, ...lamp].every((b) => b.footH > 0.2), "風旗與風燈在土坡上");
    const lights = describeLights(start.world, { time: 1, scenery: start.sc }).filter((l) => l.source === "scenery");
    t.ok(lights.length === 1 && lights[0].color[0] > lights[0].color[2], `風燈的暖光（${JSON.stringify(lights.map((l) => l.color))}）`);
  },

  "首領（暮織者）在首領房畫得出來（首領是立牌、景物是風桅群島的），首領前廳也是": (t) => {
    const boss = zone.params.encounters.boss.bosses[0];
    const w = bossArena(boss, { room: BOSS_ROOM, seed: 4143, scale: { hp: 1, damage: 0 } });
    advance(w, 400, idle({ my: 1 })); // 出生點在場地北邊的入口：往南走進場地，首領才開始（bossReady 只會往北走、等的 ai.init 暮織者沒有）
    t.ok(w.entities.some((e) => e.alive && e.contentId === boss), `${boss} 出場了`);
    const d = describe(w, 3);
    t.ok(d.billboards.some((b) => b.frame.startsWith(`${boss}|`)), `${boss} 要是立牌`);
    t.ok(d.scenery.trees.some((b) => b.kind === "mast" && b.id.startsWith("prop:")), `${boss} 的房間有斷桅`);
    const da = describe(worldOf(ANTE), 2);
    t.ok(da.scenery.trees.some((b) => b.frame.startsWith("sky|")), `首領前廳 ${ANTE} 是風桅群島的景物`);
  },

  "手做的舊風桅群島房間（沒有原版可走格）畫得出來、不會出錯": (t) => {
    const ids = content.all("room").map((r) => r.id).filter((id) => id.startsWith("room.sky_"));
    t.ok(ids.length >= 5, `舊房間 ${ids.length} 間`);
    for (const id of ids) {
      const d = describe(emptyRoom({ room: id, seed: 1, encounter: "none" }), 2);
      t.ok(d && d.scenery, `${id}`);
    }
  },

  "同一個畫風：每一格景物的外緣是深色外框（雲除外）、不是亮的純色": (t) => {
    const bad = [];
    for (const room of ["room.spec_0065", "room.spec_0070", BOSS_ROOM, START_ROOM, "room.spec_0079"]) {
      const { atlas, sc } = sceneryOf(room);
      for (const key of sc.frames.keys()) {
        if (!key.startsWith("sky|")) continue;
        const cloud = /^sky\|(bank|under)\|/.test(key);
        const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize;
        const px = (x, y) => (x < 0 || y < 0 || x >= f.w || y >= f.h ? null : page.data.subarray(((f.y + y) * S + f.x + x) * 4, ((f.y + y) * S + f.x + x) * 4 + 4));
        let edge = 0, dark = 0, opaque = 0, sat = 0;
        for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
          const p = px(x, y);
          if (!p || p[3] < 128) continue;
          opaque++;
          const mx = Math.max(p[0], p[1], p[2]), mn = Math.min(p[0], p[1], p[2]);
          if (mx > 60 && (mx - mn) / mx > 0.75) sat++;
          const isEdge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const q = px(x + dx, y + dy); return !q || q[3] < 128; });
          if (!isEdge) continue;
          edge++;
          if (p[0] + p[1] + p[2] < 3 * 48) dark++;
        }
        if (!opaque) continue;
        if (!cloud && dark / edge < 0.85) bad.push(`${room} ${key}：外緣只有 ${Math.round((dark / edge) * 100)}% 是深色外框`);
        if (sat / opaque > 0.05) bad.push(`${room} ${key}：${Math.round((sat / opaque) * 100)}% 是很飽和的亮色`);
      }
    }
    t.ok(!bad.length, `${bad.length} 格：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },
};
