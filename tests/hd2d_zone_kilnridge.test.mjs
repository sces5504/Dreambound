// HD-2D 熔脊的場景（issue #41；做法 docs/hd2d/D1_ZONE_RECIPE.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs）：每間房建得出景物、不站在可走格上、鏡頭那一側沒有冒出來的東西、角色不被蓋住、視線不被擋；
//   2. 照規格包的擺放資料放：玄武岩堆、尖柱（規格的石筍 Stal*）、燒焦的枯樹（TRUNK、SM_DT*）、火棘叢（Plant）、商人房的木桶木箱；熔溝上的熱氣扭曲體積（Distortion）不畫；
//   3. 規格包的岩堆很大：佔地切成幾塊，不是只有南緣一排；
//   4. 規格的地標：起點房的冷灰舊窯（不發光）、商人房商人旁的鐵鉤燈箱（發暖光）、首領房一圈斷續的低矮破爐環（南邊鏡頭那一段不放）；地標旁邊的規格岩石讓開；
//   5. 熔溝（鏡頭那一側的斷崖）：冷卻的黑殼為主、一小部分是壓低亮度的暗橙熔流；
//   6. 首領（赤燼泰坦）在首領房畫得出來、首領前廳也是；手做的舊熔脊房間不會出錯；
//   7. 同一個畫風：每一格景物都有深色外框、很飽和的亮色很少（跟暮穗林的樹、靛痕庭的石頭、礦潮穴的礦晶同一套畫法）。
// 紅燈時：訊息寫哪一間房、哪一個立牌。

import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { describeLights } from "../src/render/hd2d/lights.js";
import { sceneOf } from "../src/render/hd2d/scene_theme.js";
import { themeOf } from "../src/render/ground.js";
import PLACEMENTS from "../src/content/scene_placements/kilnridge.js";
import { sharedContent, emptyRoom, bossArena, bossReady, advance, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { zoneRuleTests } from "./hd2d_zone_rules.mjs";

const content = sharedContent();
const zone = content.get("zone.kilnridge");
const BOSS_ROOM = zone.params.roomPools.boss[0];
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
const sceneryOf = (room, seed = 4141) => { const atlas = createAtlas(); const world = emptyRoom({ room, seed, encounter: "none" }); return { atlas, world, sc: buildScenery(world, { atlas }) }; };
const props = (sc) => sc.trees.filter((b) => b.id.startsWith("prop:"));
/** (x, y) 在擺放資料物件 o 的佔地裡嗎（含 margin）。 */
const inside = (o, x, y, margin = 0) => {
  const ux = Math.cos(o.a), uy = Math.sin(o.a), dx = x - o.x, dy = y - o.y;
  return Math.abs(dx * ux + dy * uy) <= o.w / 2 + margin && Math.abs(-dx * uy + dy * ux) <= o.d / 2 + margin;
};

export default {
  ...zoneRuleTests("zone.kilnridge"),

  "照規格包的擺放資料放：戰鬥房有玄武岩與尖柱、枯樹房有燒焦的枯樹、火棘叢房有火棘叢、商人房 0049 有木桶與木箱；擺放資料以外的土坡也補滿了": (t) => {
    const want = { "room.spec_0027": ["rock", "spire"], "room.spec_0033": ["tree"], "room.spec_0039": ["shrub"], "room.spec_0049": ["barrel", "crate"] };
    for (const [room, kinds] of Object.entries(want)) {
      const { sc } = sceneryOf(room);
      const have = new Set(props(sc).map((b) => b.kind));
      for (const k of kinds) t.ok(have.has(k), `${room} 少了 ${k}（有：${[...have].join("、")}）`);
      t.ok(sc.trees.some((b) => b.id.startsWith("tree:")), `${room} 補滿的立牌`);
    }
  },

  "熔溝上的熱氣扭曲體積（規格包的 Distortion，20 單位見方）不畫：那幾個佔地中心附近沒有照擺放資料放的立牌": (t) => {
    let n = 0;
    for (const [id, objs] of Object.entries(PLACEMENTS)) {
      const ds = objs.filter((o) => o.n === "Distortion");
      if (!ds.length) continue;
      const { sc } = sceneryOf(`room.spec_${id}`);
      const others = objs.filter((o) => o.n !== "Distortion");
      for (const d of ds) for (const b of props(sc)) {
        if (Math.hypot(b.foot.x - d.x, b.foot.y - d.y) > 0.3) continue;
        t.ok(others.some((o) => inside(o, b.foot.x, b.foot.y, 1)), `room.spec_${id}：${b.id} 站在 Distortion 的中心 (${d.x}, ${d.y})`);
        n++;
      }
    }
    t.ok(Object.values(PLACEMENTS).flat().filter((o) => o.n === "Distortion").length >= 5, "擺放資料裡有 Distortion（不然這條測不到東西）");
    t.eq(n, 0, "Distortion 的中心沒有立牌");
  },

  "熔溝裡（鏡頭那一側往下掉的斷崖底）沒有照擺放資料放的石頭（規格那幾塊是溝壁；放在溝底會被霧糊成浮在熔岩上的灰團）": (t) => {
    const bad = [];
    for (const room of ["room.spec_0053", "room.spec_0027", "room.spec_0033", "room.spec_0039", BOSS_ROOM]) {
      const { sc } = sceneryOf(room);
      for (const b of props(sc)) if (b.footH < -1) bad.push(`${room} ${b.id}（${b.kind}）腳底高 ${b.footH.toFixed(2)}`);
    }
    t.ok(!bad.length, `${bad.length} 個：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "規格包的大岩堆（佔地 > 10 單位）切成幾塊：佔地裡的立牌不只南緣一排（room.spec_0028）": (t) => {
    const { sc } = sceneryOf("room.spec_0028");
    const big = PLACEMENTS["0028"].filter((o) => o.k === "rock" && o.w > 10 && o.d > 8);
    t.ok(big.length >= 3, `room.spec_0028 的大岩堆 ${big.length} 個`);
    // 長邊大致東西向的岩堆：只切長邊的話每塊的腳底都在佔地的南緣，佔地「裡面」（離南北邊 2 單位以上）幾乎沒有腳底；切成幾塊的話大部分在裡面
    let all = 0, core = 0;
    for (const o of big.filter((o) => Math.abs(Math.sin(o.a)) < 0.35)) {
      const mine = props(sc).filter((b) => inside(o, b.foot.x, b.foot.y, 0.5));
      all += mine.length;
      core += mine.filter((b) => inside({ ...o, w: o.w - 2, d: o.d - 4 }, b.foot.x, b.foot.y)).length;
    }
    t.ok(all >= 50, `東西向的大岩堆裡有 ${all} 個立牌`);
    t.ok(core / all > 0.5, `佔地裡面的腳底佔 ${Math.round((core / all) * 100)}%（只有南緣一排的話約兩成）`);
    t.ok(props(sc).some((b) => b.kind === "spire" && big.some((o) => inside(o, b.foot.x, b.foot.y))), "岩堆裡夾著幾根尖柱（不是一整片一樣的石頭）");
  },

  "規格的地標：起點房有冷灰舊窯（不發光）、每間商人房的商人旁有鐵鉤燈箱（發暖光）；地標旁邊沒有規格的岩石擋著": (t) => {
    const start = zone.params.roomPools.start[0];
    const { sc: s0 } = sceneryOf(start);
    const kiln = s0.trees.find((b) => b.kind === "kiln");
    t.ok(kiln, `${start} 要有冷灰舊窯`);
    t.ok(!kiln.light, "冷灰舊窯是熄的（不發光）");
    t.ok(!props(s0).some((b) => Math.hypot(b.foot.x - kiln.foot.x, b.foot.y - kiln.foot.y) < 2.5), "舊窯旁邊 2.5 單位內沒有規格的岩石");
    for (const room of zone.params.roomPools.merchant) {
      const { sc, world } = sceneryOf(room), at = content.get(room).params.altar;
      const lamp = sc.trees.find((b) => b.kind === "lantern");
      t.ok(lamp && Math.hypot(lamp.foot.x - at.x, lamp.foot.y - at.y) < 6, `${room} 要有鐵鉤燈箱、在商人旁邊（6 單位內）`);
      const lights = describeLights(world, { time: 1, scenery: sc }).filter((l) => l.source === "scenery");
      t.eq(lights.length, 1, `${room} 的景物光只有燈箱那一盞`);
      t.ok(lights[0].color[0] > lights[0].color[2], "暖色（紅 > 藍）");
    }
  },

  "首領房：一圈斷續的低矮破爐環（至少 10 段、南邊鏡頭那一段不放）；破爐環旁邊的規格岩石讓開": (t) => {
    const { sc, world } = sceneryOf(BOSS_ROOM);
    const ring = sc.trees.filter((b) => b.id.startsWith("furnace:"));
    t.ok(ring.length >= 10, `首領房的破爐環 ${ring.length} 段`);
    const [, cy] = world.room.layout.arena.at, R = world.room.layout.arena.r;
    t.ok(ring.every((b) => b.foot.y < cy + R * 0.75), "南邊那一段（鏡頭那一側、入口走道）沒有破爐環");
    t.ok(ring.every((b) => b.size.h <= 2.6), "低矮的（立牌高不超過 2.6 單位）");
    const near = props(sc).filter((b) => ring.some((r) => Math.hypot(b.foot.x - r.foot.x, b.foot.y - r.foot.y) < 2.5));
    t.eq(near.length, 0, `破爐環旁邊 2.5 單位內的規格岩石：${near.map((b) => b.id).join("、")}`);
  },

  "戰鬥房沒有發光的景物（熔脊只有商人房的燈箱發光；量測頁的「敵人多」這一間保持便宜）": (t) => {
    for (const room of ["room.spec_0027", "room.spec_0028", "room.spec_0039"]) t.eq(sceneryOf(room).sc.trees.filter((b) => b.light).length, 0, room);
  },

  "熔溝（斷崖的貼圖）：冷卻的黑殼為主、暗橙熔流佔一小部分（3–30%）、整體壓低亮度；土坡是暗玄武岩": (t) => {
    const theme = sceneOf("lavaland"), T = themeOf({ theme: "lavaland" });
    t.ok(theme.terrainPixel, "熔脊有自己的地形貼圖");
    let lava = 0, sum = 0, moss = 0;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const [r, g, b] = theme.terrainPixel(T, "cliff", x, y);
      if (r > 90 && r > g * 1.8 && r > b * 2.5) lava++;
      sum += (r + g + b) / 3;
      const m = theme.terrainPixel(T, "moss", x, y);
      moss += (m[0] + m[1] + m[2]) / 3;
    }
    const n = 64 * 64;
    t.ok(lava / n > 0.03 && lava / n < 0.3, `熔流佔 ${Math.round((lava / n) * 100)}%`);
    t.ok(sum / n < 45, `熔溝平均亮度 ${Math.round(sum / n)}（壓低亮度）`);
    t.ok(moss / n < 70, `土坡平均亮度 ${Math.round(moss / n)}（暗玄武岩）`);
  },

  "首領（赤燼泰坦）在首領房畫得出來（首領是立牌、景物是熔脊的），首領前廳也是": (t) => {
    const boss = "enemy.cinder_titan";
    const w = bossArena(boss, { room: BOSS_ROOM, seed: 4141, scale: { hp: 1, damage: 0 } });
    const [ax, ay] = w.room.layout.arena.at;
    w.hero.x = ax; w.hero.y = ay + 6; // 首領房的入口在場地南邊很遠：直接站到場地上
    bossReady(w, boss, { walk: 20, keepAlive: true });
    advance(w, 30, idle());
    const d = describe(w, 3);
    t.ok(d.billboards.some((b) => b.frame.startsWith(`${boss}|`)), `${boss} 要是立牌`);
    t.ok(d.scenery.trees.some((b) => b.frame.startsWith("kr|")), "首領房要是熔脊的景物");
    const da = describe(emptyRoom({ room: ANTE, seed: 4141, encounter: "none" }), 2);
    t.ok(da.scenery.trees.filter((b) => b.id.startsWith("prop:")).length >= 10, `首領前廳 ${ANTE} 照擺放資料放了東西`);
  },

  "手做的舊熔脊房間（沒有原版可走格）畫得出來、不會出錯": (t) => {
    const ids = content.all("room").filter((r) => r.params.theme === "lavaland" && !r.id.startsWith("room.spec_")).map((r) => r.id);
    t.ok(ids.length >= 3, `舊房間 ${ids.length} 間`);
    for (const id of ids) {
      const d = describe(emptyRoom({ room: id, seed: 1, encounter: "none" }), 2);
      t.ok(d && d.scenery, `${id}`);
    }
  },

  "同一個畫風：熔脊每一格景物的外緣是深色外框、很飽和的亮色很少": (t) => {
    const bad = [];
    for (const room of ["room.spec_0027", "room.spec_0033", "room.spec_0039", BOSS_ROOM, zone.params.roomPools.start[0], "room.spec_0049"]) {
      const { atlas, sc } = sceneryOf(room);
      for (const key of sc.frames.keys()) {
        if (!key.startsWith("kr|")) continue;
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
        if (dark / edge < 0.85) bad.push(`${room} ${key}：外緣只有 ${Math.round((dark / edge) * 100)}% 是深色外框`);
        if (sat / opaque > 0.08) bad.push(`${room} ${key}：${Math.round((sat / opaque) * 100)}% 是很飽和的亮色`);
      }
    }
    t.ok(!bad.length, `${bad.length} 格：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },
};
