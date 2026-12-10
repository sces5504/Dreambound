// HD-2D 霜燧峰（Zone_SnowMountain，主題 "snowmountain"）的場景（issue #42；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/E3_FROSTFLINT.md，重做 docs/hd2d/R4_FROSTFLINT.md）（各項見下面的規則與細節）。
// 紅燈時：訊息寫哪一間房、哪一個立牌。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「tests/hd2d_zone_snowmountain.test.mjs」。

import { describeLights } from "../src/render/hd2d/lights.js";
import { sharedContent, emptyRoom, bossArena, bossReady, advance, idle } from "./arena.mjs";
import { vertexAt as vertexOf } from "../src/render/hd2d/relief_kit.js";
import { zoneRuleTests, describeView, zoneScenery } from "./hd2d_zone_rules.mjs";
import { SURF } from "../src/render/hd2d/surface_field.js";
import { MATS } from "../src/render/hd2d/structures.js";
import { retire } from "./hd2d_retired.mjs";
import { MEASURED_STAND } from "../src/render/hd2d/placed.js";
import { floorIntrusion, INTRUDE_MAX } from "../src/render/hd2d/measured_props.js";
import { MSURF } from "../src/render/hd2d/measured_terrain.js";
import { ZONE_SCENES } from "../src/render/zone_packs/index.js";
import { themeOf } from "../src/render/ground.js";
import { vertexNormals } from "../src/render/hd2d/three_measured.js";

const content = sharedContent();
const zone = content.get("zone.frostflint");
const BOSS_ROOM = zone.params.roomPools.boss[0];
const START_ROOM = zone.params.roomPools.start[0];
const ANTE = content.get(BOSS_ROOM).params.antechamber;

const worldOf = (room, seed = 4142) => emptyRoom({ room, seed, encounter: "none" });
const sceneryOf = (room, seed = 4142) => zoneScenery(room, seed);
const placedOf = (sc) => sc.trees.filter((b) => !b.id.startsWith("tree:"));

export default retire("hd2d_zone_snowmountain", {
  ...zoneRuleTests("zone.frostflint", { minBillboards: 3 }), // 補充包說起點 0106、商人 0104／0105 幾乎四周都是「沒支撐的邊」（裂縫）：島上能種東西的地很少

  "照規格包的擺放資料放（碎岩 room.spec_0088、冰原 room.spec_0095、首領前廳）：冰晶、黑曜石、圖騰柱、浮冰都有": (t) => {
    const { sc } = sceneryOf("room.spec_0088");
    const kinds = new Set(placedOf(sc).map((b) => b.kind));
    for (const k of ["crystal", "totem"]) t.ok(kinds.has(k), `room.spec_0088 少了 ${k}（有：${[...kinds].join("、")}）`);
    t.ok(placedOf(sc).some((b) => b.frame.startsWith("snow|obsidian|")), "room.spec_0088 的黑曜石晶簇");
    t.ok(placedOf(sceneryOf("room.spec_0095").sc).some((b) => b.kind === "ice"), "room.spec_0095 的浮冰");
    t.ok(sc.trees.some((b) => (b.id.startsWith("tree:") && b.frame.startsWith("snow|pine|")) || b.id.startsWith("m:")), "擺放資料以外的土坡補滿了積雪雪松"); // 第六輪（量測地形）：補滿＝視覺包的實例 m:
    t.ok(placedOf(sc).every((b) => b.lean === sc.trees[0].lean), "擺放的立牌跟補滿的同一個後仰（決定 17）");
    const ante = content.get(BOSS_ROOM).params.antechamber;
    t.ok(placedOf(sceneryOf(ante).sc).length >= 10, `首領前廳 ${ante} 照擺放資料放了東西`);
  },

  "往下走的樓梯欄杆不畫（模擬是平的、沒有樓梯；畫出來是斷崖邊上一個個側著的小柵欄）：首領房與首領前廳沒有柵欄": (t) => {
    for (const room of [BOSS_ROOM, content.get(BOSS_ROOM).params.antechamber]) {
      const fences = sceneryOf(room).sc.trees.filter((b) => b.kind === "fence");
      t.eq(fences.length, 0, `${room} 的柵欄：${fences.map((b) => `${b.id}@(${b.foot.x.toFixed(1)}, ${b.foot.y.toFixed(1)})`).join("、")}`);
    }
  },

  "大的冰晶與冰岩冠會發冷光：景物立牌帶 light，光源清單裡是冷色（藍 > 紅）": (t) => {
    for (const room of ["room.spec_0088", BOSS_ROOM]) {
      const { sc, world } = sceneryOf(room);
      const glowing = sc.trees.filter((b) => b.light);
      // 量測地形：首領房 0087 的場地是架高的網格平台、四周的地形在 30 單位以下（視覺包 plates/room.0087.png），冰岩冠只有一處站得住
      t.ok(glowing.length >= (room === BOSS_ROOM && sc.terrain.measured ? 1 : 3), `${room}：發光的景物 ${glowing.length} 個`);
      const lights = describeLights(world, { time: 1, scenery: sc }).filter((l) => l.source === "scenery");
      t.eq(lights.length, glowing.length, `${room}：每個發光的景物一個光源`);
      t.ok(lights.every((l) => l.color[2] > l.color[0]), `${room}：冷色`);
    }
  },

  "規格的地標：首領房外圍一圈冰岩冠（不在鏡頭那一側、不站在場地上）；起點房出生點北邊有矮石避風牆（起點是四周都是裂縫的島：站在北邊地板外那一圈平地上）": (t) => {
    const { sc } = sceneryOf(BOSS_ROOM);
    const crowns = sc.trees.filter((b) => b.kind === "crown"), ter = sc.terrain;
    t.ok(crowns.length >= (ter.measured ? 1 : 6), `首領房的冰岩冠 ${crowns.length} 個`); // 量測地形：場地是架高的網格平台、四周在很下面（視覺包 plates/room.0087.png）
    for (const b of crowns) {
      const k = vertexOf(ter, b.foot.x, b.foot.y);
      t.ok(ter.rise[k] && !ter.walk[k] && b.footH >= (ter.measured ? MEASURED_STAND : -0.05), `${b.id} 不在鏡頭那一側、不在場地上、不在低處（腳底高 ${b.footH.toFixed(2)}）`);
    }
    const start = sceneryOf(START_ROOM), spawn = start.world.room.heroSpawn;
    const walls = start.sc.trees.filter((b) => b.frame.startsWith("snow|windbreak|"));
    t.eq(walls.length, 1, `${START_ROOM} 一道避風牆`);
    t.ok(walls.every((b) => start.sc.terrain.rise[vertexOf(start.sc.terrain, b.foot.x, b.foot.y)] && b.footH >= (start.sc.terrain.measured ? MEASURED_STAND : -0.05) && b.foot.y < spawn.y && Math.hypot(b.foot.x - spawn.x, b.foot.y - spawn.y) < 22), `避風牆在出生點北邊、不在鏡頭那一側、不在裂縫裡（${walls.map((b) => `(${b.foot.x.toFixed(1)}, ${b.foot.y.toFixed(1)}) 高 ${b.footH.toFixed(2)}`)}；出生點 (${spawn.x}, ${spawn.y})）`);
  },

  "同高不可走（冰原 0095／0096／0097、商人 0103）＝一片淺的冰湖：低處、深 0.3、鋪到離地板 5 單位以上，補滿不種在上面": (t) => {
    for (const room of ["room.spec_0095", "room.spec_0096", "room.spec_0097", "room.spec_0103"]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      let pool = 0, deep = 0, far = 0;
      for (let i = 0; i < ter.surf.length; i++) if (ter.surf[i] === SURF.POOL) { pool++; if (ter.dist[i] > 2 && Math.abs(ter.heights[i] + 0.3) > 0.02) deep++; far = Math.max(far, ter.dist[i]); }
      t.ok(pool >= 150, `${room}：冰面頂點 ${pool} 個`);
      t.ok(far >= 5, `${room}：冰面鋪到離地板 ${far.toFixed(1)} 單位（一片冰湖，不是一條細邊）`);
      t.eq(deep, 0, `${room}：冰面離地板 2 單位以外都是 −0.3`);
      const onIce = sc.trees.filter((b) => b.id.startsWith("tree:") && ter.low[vertexOf(ter, b.foot.x, b.foot.y)]); // 規格擺在那裡的浮冰、晶簇可以立在冰面上；補滿的不種
      t.eq(onIce.length, 0, `${room}：冰面上補滿的立牌 ${onIce.map((b) => b.id).join("、")}`);
    }
  },

  "沒支撐的邊（起點 0106、商人 0104）＝裂縫：往下到地板 2 單位以下、裂縫裡不種東西": (t) => {
    for (const room of [START_ROOM, "room.spec_0104"]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      let fog = 0, shallow = 0;
      for (let i = 0; i < ter.surf.length; i++) if (ter.surf[i] === SURF.FOG) { fog++; if (ter.dist[i] > 3 && ter.heights[i] > -2) shallow++; }
      t.ok(fog >= 300, `${room}：裂縫的頂點 ${fog} 個`);
      t.ok(shallow <= fog * 0.02, `${room}：離地板 3 單位以外還不到 −2 的有 ${shallow} 個`);
      const inside = sc.trees.filter((b) => ter.surf[vertexOf(ter, b.foot.x, b.foot.y)] === SURF.FOG);
      t.eq(inside.length, 0, `${room}：裂縫裡的立牌 ${inside.map((b) => b.id).join("、")}`);
    }
  },

  "大的碎岩、雪崖壓進地形（3D 大石，mat＝1）；剩下的岩石立牌都不寬（< 3 單位）": (t) => {
    for (const room of ["room.spec_0088", "room.spec_0092"]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      t.ok(ter.mat.reduce((a, v) => a + v, 0) >= 40, `${room}：大石的頂點 ${ter.mat.reduce((a, v) => a + v, 0)} 個`);
      const wide = sc.trees.filter((b) => b.kind === "rock" && b.size.w >= 3);
      t.eq(wide.length, 0, `${room}：寬的岩石立牌 ${wide.map((b) => `${b.id} ${b.size.w}`).join("、")}`);
    }
  },

  "鏡頭那一側的架子（往下的崖）塞滿頂端接近地板的雪松：南邊外緣往南 4 單位內六成以上有頂端 −0.9～−0.05 的立牌": (t) => {
    for (const room of ["room.spec_0102", "room.spec_0101", "room.spec_0098"]) { // 南邊是往下的崖的房間（0088 的南邊大多是裂縫，不種）
      const { sc } = sceneryOf(room), ter = sc.terrain, g = sc.terrain;
      const shelf = sc.trees.filter((b) => ter.surf[vertexOf(ter, b.foot.x, b.foot.y)] === SURF.SHELF);
      t.ok(shelf.some((b) => b.frame.startsWith("snow|pine")), `${room}：架子上有雪松`);
      // 南邊外緣：每一欄最南的可走格往南 1.5–5.5 單位（架子上）有沒有立牌的頂端
      let cols = 0, hit = 0;
      for (let c = 0; c < g.cols; c += 2) {
        let r0 = -1;
        for (let r = g.rows - 1; r >= 0; r--) if (g.walk[r * g.cols + c]) { r0 = r; break; }
        if (r0 < 0) continue;
        const x = g.x0 + c * g.cell, y = g.y0 + r0 * g.cell;
        const k = vertexOf(ter, x, y + 3);
        if (ter.surf[k] !== SURF.SHELF) continue;
        cols++;
        if (sc.trees.some((b) => { const up = b.size.h * b.anchor.y, rad = (b.lean * Math.PI) / 180, top = b.footH + up * Math.cos(rad), ty = b.foot.y - up * Math.sin(rad); return top > -0.9 && top < -0.05 && Math.abs(b.foot.x - x) < 1.6 && ty > y && ty < y + 5.5; })) hit++;
      }
      t.ok(cols >= 5, `${room}：南邊有架子的欄 ${cols}`);
      t.ok(hit >= cols * 0.6, `${room}：架子上頂端接近地板的 ${hit}/${cols} 欄`);
    }
  },

  "構件：首領前廳的橋（BridgeMiddle）有橋面與欄杆；首領房場地邊一圈欄杆（鏡頭那一側壓矮）；木板堆是立牌、不是橋面": (t) => {
    const ante = sceneryOf(ANTE).sc;
    const decks = (ante.structures ?? []).filter((s) => s.mat === MATS.deck);
    t.ok(decks.some((s) => Math.max(s.w, s.d) > 20), `${ANTE}：長的橋面（${decks.map((s) => `${s.w.toFixed(1)}×${s.d.toFixed(1)}`).join("、")}）`);
    const boss = sceneryOf(BOSS_ROOM).sc, ter = boss.terrain;
    const rails = (boss.structures ?? []).filter((s) => s.mat === MATS.wood && s.z0 >= -0.1);
    t.ok(rails.length >= 40, `${BOSS_ROOM}：場地邊的欄杆與柱 ${rails.length} 個`);
    for (const s of rails) {
      const k = vertexOf(ter, s.x, s.y);
      t.ok(!ter.walk[k], `欄杆 (${s.x.toFixed(1)}, ${s.y.toFixed(1)}) 不在場地上`);
      if (!ter.rise[k]) t.ok(s.z1 <= Math.max(0.2, ter.cap[k]) + 1e-6, `鏡頭那一側的欄杆 (${s.x.toFixed(1)}, ${s.y.toFixed(1)}) 高 ${s.z1.toFixed(2)}、視線上限 ${ter.cap[k].toFixed(2)}`);
    }
    for (const room of ["room.spec_0099", "room.spec_0101"]) {
      const sc = sceneryOf(room).sc;
      t.ok(sc.trees.some((b) => b.kind === "pile"), `${room}：木板堆是立牌`);
      t.ok(!(sc.structures ?? []).some((s) => s.mat === MATS.deck && Math.max(s.w, s.d) < 4 && Math.min(s.w, s.d) > 1.2), `${room}：木板堆沒有變成橋面`);
    }
  },

  "首領（冬王）在首領房畫得出來（首領是立牌、景物是霜燧峰的），首領前廳也是": (t) => {
    const boss = zone.params.encounters.boss.bosses[0];
    const w = bossArena(boss, { room: BOSS_ROOM, seed: 4142, scale: { hp: 1, damage: 0 } });
    bossReady(w, boss, { walk: 160, keepAlive: true }); // 出生點在場地南邊的入口：要往北走一段才進場地
    advance(w, 30, idle());
    const d = describeView(w, 3);
    t.ok(d.billboards.some((b) => b.frame.startsWith(`${boss}|`)), `${boss} 要是立牌`);
    t.ok(d.scenery.trees.some((b) => b.kind === "crown"), `${boss} 的房間有冰岩冠`);
    const ante = content.get(BOSS_ROOM).params.antechamber;
    const da = describeView(worldOf(ante), 2);
    t.ok(da.scenery.trees.some((b) => b.frame.startsWith("snow|")), `首領前廳 ${ante} 是霜燧峰的景物`);
  },

  "手做的舊霜燧峰房間（沒有原版可走格）畫得出來、不會出錯": (t) => {
    const ids = content.all("room").map((r) => r.id).filter((id) => id.startsWith("room.snow_"));
    t.ok(ids.length >= 5, `舊房間 ${ids.length} 間`);
    for (const id of ids) {
      const d = describeView(emptyRoom({ room: id, seed: 1, encounter: "none" }), 2);
      t.ok(d && d.scenery, `${id}`);
    }
  },

  "同一個畫風：每一格景物的外緣是深色外框、不是亮的純色；石頭、冰、雪松是冷色（藍 ≥ 紅）": (t) => {
    const bad = [];
    const WOOD = /^snow\|(totem|barrel|logs|post|fence|planks|cloth)\|/; // 木頭的（圖騰、木桶、柴堆、木板堆、柱、柵欄）是暖的灰褐；商人的暖布包照規格是暖色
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

  // ── 第六輪霜燧峰美術（量測地形的房間；手做的舊房間不變） ──

  "視覺包的樹在霜燧峰畫成積雪的雪松（每一格都有雪），不是沒有雪的深色針葉樹：room.spec_0098、room.spec_0105 量測的樹": (t) => {
    const SNOW = [[0xe6, 0xee, 0xef], [0xd3, 0xe0, 0xe6], [0xb9, 0xcb, 0xd8]]; // zone_snowmountain_scene_sprites.js FROST_SNOW 亮的三階
    for (const room of ["room.spec_0098", "room.spec_0105"]) {
      const { atlas, sc } = sceneryOf(room);
      const cells = new Set(sc.trees.filter((b) => /^(m|mf|lm):/.test(b.id) && b.kind === "tree").map((b) => b.frame));
      t.ok(cells.size >= 4, `${room}：量測的樹格 ${cells.size} 種`);
      const bad = [];
      for (const key of cells) {
        const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize;
        let snow = 0, opaque = 0;
        for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
          const i = ((f.y + y) * S + f.x + x) * 4, p = page.data;
          if (p[i + 3] < 128) continue;
          opaque++;
          if (SNOW.some((c) => c[0] === p[i] && c[1] === p[i + 1] && c[2] === p[i + 2])) snow++;
        }
        if (snow / opaque < 0.08) bad.push(`${key} 雪 ${Math.round((snow / opaque) * 100)}%`);
      }
      t.ok(!bad.length, `${room}：沒有積雪的樹格：${bad.slice(0, 4).join("、")}`);
    }
  },

  "往下很深的雪谷（地形底面）不是一片黑：0088 西邊、首領房四周有積雪岩石與發冷光的霜柱（每間最多 6 個光），都在深處、頂端不蓋進地板": (t) => {
    for (const room of ["room.spec_0088", BOSS_ROOM]) {
      const { sc } = sceneryOf(room), ter = sc.terrain, deep = sc.trees.filter((b) => b.id.startsWith("fill:")), lit = deep.filter((b) => b.light);
      t.ok(deep.filter((b) => b.kind === "rock").length >= 10, `${room}：深處的岩石 ${deep.filter((b) => b.kind === "rock").length} 塊`);
      t.ok(lit.length >= 3 && lit.length <= 6 && lit.every((b) => b.kind === "crystal" && b.light.color[2] > b.light.color[0]), `${room}：深處發冷光的霜柱 ${lit.length} 個`);
      t.ok(deep.every((b) => b.footH <= -5), `${room}：都在深處（最高的腳底 ${Math.max(...deep.map((b) => b.footH)).toFixed(2)}）`);
      t.ok(deep.every((b) => floorIntrusion(ter, b) <= INTRUDE_MAX), `${room}：頂端不蓋進地板`);
    }
  },

  "霧只在量測地形的房間變：原版房間是淡的冷灰藍、往下最多 0.55（谷底看得到）；手做的舊房間（snow_*）照舊 0.8": (t) => {
    const fogOf = (room) => describeView(emptyRoom({ room, seed: 1, encounter: "none" }), 1).post.fog;
    const old = fogOf("room.snow_windbreak"), spec = fogOf("room.spec_0088");
    t.eq(old.belowMax, 0.8, "舊房間的往下的霧");
    t.eq(JSON.stringify(old.color), JSON.stringify([0.16, 0.2, 0.28]), "舊房間的霧色");
    t.ok(spec.belowMax < 0.7 && spec.color[2] > old.color[2], `量測房間的霧 ${JSON.stringify(spec)}`);
  },

  "冰原 0095–0097 的地板是冰面網格：連著地板、比地板低的那一片是冰湖（平的、比地板低 measured.meshLake）、岸照量到的高度（不高過量到的最高點），岸上的樹站在岸上（不是掉進 −14 的虛空、也不站在冰上）": (t) => {
    const depth = ZONE_SCENES.snowmountain.measured.meshLake;
    for (const room of ["room.spec_0095", "room.spec_0096", "room.spec_0097"]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      let lake = 0, flat = 0, shoreTop = -Infinity;
      for (let i = 0; i < ter.msurf.length; i++) {
        if (ter.msurf[i] === MSURF.LAKE) { lake++; if (ter.dist[i] < 1.2 || Math.abs(ter.heights[i] + depth) < 0.01) flat++; }
        else if (!ter.mat[i]) shoreTop = Math.max(shoreTop, ter.heights[i]);
      }
      t.ok(lake >= (room === "room.spec_0096" ? 300 : 1000) && flat === lake, `${room}：冰湖的頂點 ${lake}（平的 ${flat}）`); // 0096 的可走範圍幾乎就是整個湖：冰湖只有地板邊一圈
      t.ok(shoreTop <= 7.6, `${room}：岸最高 ${shoreTop.toFixed(2)}（量到的地形最高約比冰面高 7.3；幾條量到湖底的邊不能把岸墊高）`);
      const plants = sc.trees.filter((b) => b.id.startsWith("m:") && b.kind === "tree"), shore = plants.filter((b) => b.footH > -1);
      t.ok(plants.length >= 50 && shore.length / plants.length > 0.8, `${room}：視覺包的樹 ${plants.length} 棵，站在岸上 ${shore.length}`);
      const onIce = plants.filter((b) => ter.msurf[Math.round((b.foot.y - ter.y0) / ter.cell) * ter.cols + Math.round((b.foot.x - ter.x0) / ter.cell)] === MSURF.LAKE);
      t.eq(onIce.length, 0, `${room}：站在冰上的樹 ${onIce.slice(0, 4).map((b) => b.id).join("、")}`);
    }
    const ter = sceneryOf("room.spec_0088").sc.terrain; // 地形配得上地板的房間沒有冰湖
    t.ok(!ter.msurf.includes(MSURF.LAKE), "0088 沒有冰湖的頂點");
  },

  "量測地形的雪坡貼得到山壁的岩層（霜燧峰的 measured.faceNy）：0102 北邊往上的雪坡（地板旁邊最陡 45°）大半的頂點陡到貼岩層，用預設的門檻（約 52°）幾乎貼不到": (t) => {
    const ter = sceneryOf("room.spec_0102").sc.terrain, n = vertexNormals(ter.heights, ter.cols, ter.rows, ter.cell), faceNy = ZONE_SCENES.snowmountain.measured.faceNy;
    let slope = 0, now = 0, before = 0;
    for (let i = 0; i < ter.heights.length; i++) {
      if (ter.walk[i] || ter.dist[i] < 0.6 || ter.dist[i] > 3 || ter.heights[i] < 1) continue;
      slope++;
      if (n[i * 3 + 1] < faceNy) now++;
      if (n[i * 3 + 1] < 0.62) before++; // three_measured.js 的預設 FACE_NY
    }
    t.ok(slope > 150 && now / slope > 0.5 && before / slope < 0.25, `雪坡 ${slope} 個頂點：貼岩層 ${now}（預設的門檻只有 ${before}）`);
  },

  "量測地形的圖樣：雪谷比舊的裂縫底亮、岩坡頂面 > 雪地 > 低處、地板的明暗低對比；舊房間的圖樣（moss、pool、face、cliff）一個像素都沒變": (t) => {
    const sc = ZONE_SCENES.snowmountain, m = sc.measured, T = themeOf({ theme: "snowmountain" });
    const lum = (k) => { let s = 0; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const p = sc.terrainPixel(T, k, x, y); s += p[0] * 0.3 + p[1] * 0.55 + p[2] * 0.15; } return s / 4096; };
    t.ok(lum(m.kinds.deep) > lum("x") + 40, `雪谷比舊的裂縫底亮（${lum(m.kinds.deep).toFixed(1)} vs ${lum("x").toFixed(1)}）`);
    t.ok(lum(m.kinds.rock) > lum(m.kinds.ground) && lum(m.kinds.low) < lum(m.kinds.ground), "岩坡頂面 > 雪地 > 低處");
    const ft = m.floorTile(), lo = Math.min(...ft.mul), hi = Math.max(...ft.mul);
    t.ok(lo >= 0.9 && hi <= 1.06 && hi - lo > 0.04, `地板的明暗低對比、看得出風紋（${lo.toFixed(2)}–${hi.toFixed(2)}）`);
    let h = 2166136261; // 舊房間用的幾種（第六輪之前 d03e30c 量的雜湊）
    for (const k of ["moss", "pool", "face", "cliff", "rock", "x"]) for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) for (const v of sc.terrainPixel(T, k, x, y)) { h ^= Math.round(v * 100); h = Math.imul(h, 16777619) >>> 0; }
    t.eq(h, 2359535478, "舊房間的地形圖樣雜湊");
  },
});
