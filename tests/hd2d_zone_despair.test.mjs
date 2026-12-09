// HD-2D 寂鐘原（Zone_Despair，區域檔名 hushbell，主題 "despair"）的場景（issue #44；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/E5_HUSHBELL.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs）：每間房建得出景物、不站在可走格上、鏡頭那一側沒有冒出來的東西、角色不被蓋住、視線不被擋；
//   2. 效能的預算（這一區碰撞物件最多：每間平均 215 個）：每間房的景物立牌不超過暮穗林最多的那一間（約 1800）、全區的格放得進一頁貼圖集；
//   3. 照規格包的擺放資料放：亂石峽谷（大石、切片岩）、石牆房（矮石牆、巨獸頭骨、骨質尖塔）、廢墟（斷柱、拱、碎牆、台基、碎地板）；
//      靠地板的擋路物件（導航網格為它挖了洞）一定畫；浮在頭上的牆段、平的網、埋在地下的藤、太大的塔頂不畫；高的拱與柱有上限；
//   4. 鏡頭那一側是深色的空洞（規格「空洞保留清楚深色邊界及暗底」）：斷崖底下不種東西、斷崖貼圖比土坡暗、往下的霧是暗的灰紫；
//   5. 規格的地標：首領房的無舌巨鐘（北邊的土坡上）、起點的歪斜小鐘架、商人房的白布旗；
//   6. 首領（裂冠地龍）在首領房畫得出來、首領前廳也是；手做的舊寂鐘原房間不會出錯；同一個畫風（深色外框、不是亮的純色）。
// 紅燈時：訊息寫哪一間房、哪一個立牌。

import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { sharedContent, emptyRoom, bossArena, bossReady, advance, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { extents } from "../src/render/hd2d/placed.js";
import { sceneOf } from "../src/render/hd2d/scene_theme.js";
import { themeOf } from "../src/render/ground.js";
import PLACEMENTS from "../src/content/scene_placements/hushbell.js";
import { zoneRuleTests, zoneRoomIds } from "./hd2d_zone_rules.mjs";
import { SURF } from "../src/render/hd2d/surface_field.js";

const content = sharedContent();
const zone = content.get("zone.hushbell");
const BOSS_ROOM = zone.params.roomPools.boss[0];
const START_ROOM = zone.params.roomPools.start[0];
const ANTE = content.get(BOSS_ROOM).params.antechamber;
/** 每間房最多幾個景物立牌（暮穗林最多的一間約 1770；寂鐘原的房間大到暮穗林的四倍，補滿要疏一點）。 */
const MAX_BILLBOARDS = 1800;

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
const worldOf = (room, seed = 4144) => emptyRoom({ room, seed, encounter: "none" });
const sceneryOf = (room, seed = 4144) => { const atlas = createAtlas(), world = worldOf(room, seed); return { atlas, world, sc: buildScenery(world, { atlas }) }; };
/** 照擺放資料放的立牌（補滿的是 tree:／far:）。 */
const placedOf = (sc) => sc.trees.filter((b) => b.id.startsWith("prop:"));
const listOf = (room) => PLACEMENTS[room.replace("room.spec_", "")];
/** 物件畫出來的立牌（切塊的每一塊腳底都在佔地裡＋半格）。 */
const drawnNear = (props, o) => { const { ex, ey } = extents(o.w, o.d, o.a); return props.some((b) => Math.abs(b.foot.x - o.x) <= ex / 2 + 0.5 && Math.abs(b.foot.y - o.y) <= ey / 2 + 0.5); };
const topOf = (b) => b.size.h * b.anchor.y * Math.cos((b.lean * Math.PI) / 180);

/** 被可走格整個包住（不碰到房間邊）的不可走小塊（< 400 格）：每塊回傳格的序號。 */
function enclosedHoles(g) {
  const seen = new Uint8Array(g.cols * g.rows), out = [];
  for (let i = 0; i < seen.length; i++) {
    if (g.walk[i] || seen[i]) continue;
    const q = [i], cells = [];
    let edge = false;
    seen[i] = 1;
    while (q.length) {
      const j = q.pop(), c = j % g.cols, r = Math.floor(j / g.cols);
      cells.push(j);
      if (c === 0 || r === 0 || c === g.cols - 1 || r === g.rows - 1) edge = true;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dc, rr = r + dr, k = rr * g.cols + cc;
        if (cc >= 0 && rr >= 0 && cc < g.cols && rr < g.rows && !g.walk[k] && !seen[k]) { seen[k] = 1; q.push(k); }
      }
    }
    if (!edge && cells.length < 400) out.push(cells);
  }
  return out;
}

export default {
  ...zoneRuleTests("zone.hushbell"),

  "效能的預算：每間房的景物立牌 ≤ 1800（暮穗林最多的那一間）；全區用到的格放得進一頁貼圖集": (t) => {
    const atlas = createAtlas(), counts = [];
    for (const id of zoneRoomIds("zone.hushbell", content)) {
      const sc = buildScenery(worldOf(id), { atlas });
      counts.push(`${id.slice(10)}:${sc.trees.length}`);
      t.ok(sc.trees.length <= MAX_BILLBOARDS, `${id}：景物立牌 ${sc.trees.length} 個`);
    }
    t.eq(atlas.pages.length, 1, `全區 ${atlas.size} 格（${counts.join(" ")}）`);
  },

  "照規格包的擺放資料放：亂石峽谷的大石與切片岩、石牆房的矮石牆與骨質尖塔、廢墟的斷柱與拱與碎牆與台基": (t) => {
    const kinds = (room) => { const k = {}; for (const b of placedOf(sceneryOf(room).sc)) k[b.kind] = (k[b.kind] ?? 0) + 1; return k; };
    const canyon = kinds("room.spec_0130");
    t.ok(canyon.rock >= 20 && canyon.shard >= 10, `0130 亂石峽谷 ${JSON.stringify(canyon)}`);
    const walled = kinds("room.spec_0137");
    t.ok(walled.lowWall >= 20 && walled.spire >= 2, `0137 石牆房 ${JSON.stringify(walled)}`);
    const ruins = kinds("room.spec_0140");
    t.ok(ruins.column >= 10 && ruins.arch >= 10 && ruins.ruinWall >= 20 && ruins.plinth >= 3, `0140 廢墟 ${JSON.stringify(ruins)}`);
    const sc = sceneryOf("room.spec_0140").sc;
    t.ok(placedOf(sc).every((b) => b.lean === sc.trees[0].lean), "擺放的立牌跟補滿的同一個後仰（決定 17）");
  },

  "靠地板的擋路物件（土坡上、離地板 1.5 單位以內，導航網格為它挖了洞；南緣不在鏡頭那一側）都畫出來：台基、碎地板、斷口、骨質結構、大石、牆": (t) => {
    let checked = 0;
    const miss = [];
    for (const id of Object.keys(PLACEMENTS)) {
      const room = `room.spec_${id}`, { sc } = sceneryOf(room), ter = sc.terrain, props = placedOf(sc);
      for (const o of PLACEMENTS[id]) {
        if (o.h < 0.8 || o.b > 1.5 || /Webs|Liana|Brick|Tower/.test(o.n)) continue;
        const k = vertexOf(ter, o.x, o.y);
        if (ter.walk[k] || !ter.rise[k] || ter.dist[k] > 1.5) continue;
        const s = vertexOf(ter, o.x, o.y + (extents(o.w, o.d, o.a).ey / 2) * 0.85);
        if (!ter.rise[s] && !ter.walk[s]) continue; // 南緣在鏡頭那一側（地板外往下掉的那一圈）：照決定 18 不放高的東西
        checked++;
        if (!drawnNear(props, o)) miss.push(`${room}：${o.n} @(${o.x}, ${o.y})`);
      }
    }
    t.ok(checked >= 150, `檢查了 ${checked} 個`);
    t.ok(!miss.length, `${miss.length} 個沒畫：\n    ${miss.slice(0, 8).join("\n    ")}`);
  },

  "被可走格整個包住的小洞（導航網格為平的網、埋在地下的藤挖的洞，規格沒有看得到的東西）都有立牌蓋住，地板上不會有一塊塊黑洞": (t) => {
    const miss = [];
    let holes = 0;
    for (const room of zoneRoomIds("zone.hushbell", content)) {
      const w = worldOf(room), g = w.room.grid, sc = buildScenery(w, { atlas: createAtlas() });
      for (const cells of enclosedHoles(g)) {
        holes++;
        const pts = cells.map((j) => ({ x: ((j % g.cols) + 0.5) * g.cell, y: (Math.floor(j / g.cols) + 0.5) * g.cell }));
        const bare = pts.filter((p) => !sc.trees.some((b) => Math.abs(b.foot.x - p.x) <= b.size.w / 2 + 0.3 && b.foot.y >= p.y - 0.5 && b.foot.y - topOf(b) * 0.6 <= p.y + 0.3));
        if (bare.length > cells.length * 0.25) miss.push(`${room}：${cells.length} 格的洞 @(${pts[0].x}, ${pts[0].y}) 有 ${bare.length} 格沒蓋到`);
      }
    }
    t.ok(holes >= 15, `小洞 ${holes} 個`);
    t.ok(!miss.length, `${miss.length} 個：\n    ${miss.slice(0, 8).join("\n    ")}`);
  },

  "不畫的：浮在頭上的牆段（底部離地 > 1.5）、平的網、埋在地下的藤、太大的塔頂；擺放的立牌最高 6.5 單位（高的拱與柱有上限）": (t) => {
    for (const room of ["room.spec_0140", "room.spec_0141", "room.spec_0152", "room.spec_0144", "room.spec_0130"]) {
      const { sc } = sceneryOf(room), props = placedOf(sc), list = listOf(room);
      const skip = list.filter((o) => (o.b > 1.5 && o.h > 0.5) || /Webs|Liana|Tower/.test(o.n));
      t.ok(skip.length >= 1, `${room} 本來就有不畫的物件（${skip.length} 個；測試才有意義）`);
      for (const o of skip) {
        const hit = props.find((b) => Math.hypot(b.foot.x - o.x, b.foot.y - o.y) < 0.05);
        t.ok(!hit, `${room}：${o.n}（底 ${o.b}、高 ${o.h}）被畫成 ${hit?.id}`);
      }
      const tall = props.filter((b) => topOf(b) > 6.5);
      t.ok(!tall.length, `${room}：太高的 ${tall.map((b) => `${b.id}(${b.kind} ${topOf(b).toFixed(1)})`).join(", ")}`);
    }
  },

  "鏡頭那一側是深色的空洞：斷崖底下不種東西；斷崖貼圖比土坡暗；往下的霧是暗的灰紫": (t) => {
    for (const room of ["room.spec_0130", "room.spec_0140", START_ROOM, BOSS_ROOM]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      const pit = sc.trees.filter((b) => { const k = vertexOf(ter, b.foot.x, b.foot.y); return !ter.rise[k] && !ter.walk[k]; });
      t.eq(pit.length, 0, `${room}：斷崖底下的立牌 ${pit.slice(0, 3).map((b) => b.id).join(", ")}`);
    }
    const theme = sceneOf("despair"), T = themeOf({ theme: "despair" });
    const mean = (kind) => { let s = 0; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const p = theme.terrainPixel(T, kind, x, y); s += p[0] + p[1] + p[2]; } return s / 4096 / 3; };
    t.ok(mean("cliff") < mean("moss") * 0.7, `斷崖 ${mean("cliff").toFixed(0)} 比土坡 ${mean("moss").toFixed(0)} 暗`);
    const fog = describe(worldOf("room.spec_0130"), 1).post.fog;
    t.ok(fog.color[2] >= fog.color[1] && fog.color[0] + fog.color[1] + fog.color[2] < 0.9, `霧的顏色 ${fog.color}`);
  },

  "規格的地標：首領房北邊土坡上的無舌巨鐘、起點的歪斜小鐘架、商人房的白布旗（都站在土坡上）": (t) => {
    const boss = sceneryOf(BOSS_ROOM), ter = boss.sc.terrain, at = boss.world.room.layout.arena.at;
    const bell = boss.sc.trees.filter((b) => b.kind === "greatBell");
    t.eq(bell.length, 1, "首領房一口巨鐘");
    t.ok(bell[0].foot.y < at[1] && ter.rise[vertexOf(ter, bell[0].foot.x, bell[0].foot.y)] && bell[0].footH > 0.2, `巨鐘在場地北邊的土坡上（${bell[0].foot.x.toFixed(1)}, ${bell[0].foot.y.toFixed(1)}；場地中心 ${at}）`);
    const frame = sceneryOf(START_ROOM).sc.trees.filter((b) => b.kind === "bellFrame");
    t.ok(frame.length === 1 && frame[0].footH > 0.2, `${START_ROOM} 一座小鐘架在土坡上`);
    for (const room of zone.params.roomPools.merchant) {
      const flags = sceneryOf(room).sc.trees.filter((b) => b.kind === "banner");
      t.ok(flags.length >= 1 && flags.every((b) => b.footH > 0.2), `${room} 有白布旗（${flags.length}）`);
    }
  },

  "首領（裂冠地龍）在首領房畫得出來（首領是立牌、景物是寂鐘原的），首領前廳也是": (t) => {
    const boss = zone.params.encounters.boss.boss;
    const w = bossArena(boss, { room: BOSS_ROOM, seed: 4144, scale: { hp: 1, damage: 0 } });
    bossReady(w, boss);
    t.ok(w.entities.some((e) => e.alive && e.contentId === boss), `${boss} 出場了`);
    const d = describe(w, 3);
    t.ok(d.billboards.some((b) => b.frame.startsWith(`${boss}|`)), `${boss} 要是立牌`);
    t.ok(d.scenery.trees.some((b) => b.kind === "greatBell"), "首領房有巨鐘");
    const da = describe(worldOf(ANTE), 2);
    t.ok(da.scenery.trees.some((b) => b.frame.startsWith("despair|")), `首領前廳 ${ANTE} 是寂鐘原的景物`);
  },

  "北、東、西比地板明顯高（決定 24；地形補充包 V2 的往上的牆＋沒判定）：0130、0140、0154、首領房地板外 1.5–3 單位升高那一側的頂點，七成以上高 ≥ 1.6": (t) => {
    for (const room of ["room.spec_0130", "room.spec_0140", START_ROOM, BOSS_ROOM]) {
      const ter = sceneryOf(room).sc.terrain;
      t.ok(ter.surf, `${room}：地形照逐邊分類長（terrain.surf）`);
      if (!ter.surf) continue;
      let n = 0, high = 0;
      for (let i = 0; i < ter.heights.length; i++) {
        if (!ter.rise[i] || ter.dist[i] < 1.5 || ter.dist[i] > 3 || [SURF.POOL, SURF.FOG, SURF.FLOOR_LOW, SURF.RIM, SURF.FLAT].includes(ter.surf[i])) continue;
        n++;
        if (ter.heights[i] >= 1.6 || ter.heights[i] >= ter.cap[i] - 0.81) high++; // 視線上限壓到一階以下的地方除外（同 hd2d_terrain.test.mjs）
      }
      t.ok(n > 100 && high / n > 0.7, `${room}：升高 ${high}／${n} 個頂點高 ≥ 1.6`);
    }
  },

  "補充包「沒支撐的邊」是深色的空洞（規格「空洞保留清楚深色邊界及暗底」）：往下沉進霧裡（不是水面）、空洞裡不種東西": (t) => {
    for (const room of ["room.spec_0140", "room.spec_0144", "room.spec_0153"]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      let fog = 0, deep = 0;
      for (let i = 0; i < ter.heights.length; i++) if (ter.surf?.[i] === SURF.FOG) { fog++; if (ter.heights[i] < -1.5) deep++; }
      t.ok(fog > 200 && deep / fog > 0.7, `${room}：空洞 ${fog} 個頂點、低 1.5 以上 ${deep}`);
      t.eq(ter.surf.filter((v) => v === SURF.POOL).length, 0, `${room}：沒有水面`);
      const inVoid = sc.trees.filter((b) => { const k = vertexOf(ter, b.foot.x, b.foot.y); return ter.surf[k] === SURF.FOG && ter.dist[k] > 2 && !ter.walk[k]; });
      t.eq(inVoid.length, 0, `${room}：空洞裡的立牌 ${inVoid.slice(0, 4).map((b) => b.id).join("、")}`);
    }
  },

  "手做的舊寂鐘原房間（沒有原版可走格）畫得出來、不會出錯": (t) => {
    const ids = content.all("room").map((r) => r.id).filter((id) => id.startsWith("room.despair_"));
    t.ok(ids.length >= 5, `舊房間 ${ids.length} 間`);
    for (const id of ids) {
      const d = describe(emptyRoom({ room: id, seed: 1, encounter: "none" }), 2);
      t.ok(d && d.scenery, `${id}`);
    }
  },

  "同一個畫風：每一格景物的外緣是深色外框、不是亮的純色": (t) => {
    const bad = [];
    for (const room of ["room.spec_0130", "room.spec_0137", "room.spec_0140", BOSS_ROOM, START_ROOM, "room.spec_0151"]) {
      const { atlas, sc } = sceneryOf(room);
      for (const key of sc.frames.keys()) {
        if (!key.startsWith("despair|")) continue;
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
        if (sat / opaque > 0.05) bad.push(`${room} ${key}：${Math.round((sat / opaque) * 100)}% 是很飽和的亮色`);
      }
    }
    t.ok(!bad.length, `${bad.length} 格：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },
};
