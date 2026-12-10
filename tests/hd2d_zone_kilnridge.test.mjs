// HD-2D 熔脊的場景（issue #41；做法 docs/hd2d/D1_ZONE_RECIPE.md）（各項見下面的規則與細節）。
// 紅燈時：訊息寫哪一間房、哪一個立牌。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「tests/hd2d_zone_kilnridge.test.mjs」。

import { describeLights } from "../src/render/hd2d/lights.js";
import { sceneOf } from "../src/render/hd2d/scene_theme.js";
import { themeOf } from "../src/render/ground.js";
import PLACEMENTS from "../src/content/scene_placements/kilnridge.js";
import { sharedContent, emptyRoom, bossArena, bossReady, advance, idle } from "./arena.mjs";
import { zoneRuleTests, zoneRoomIds, describeView, zoneScenery } from "./hd2d_zone_rules.mjs";
import { SURF } from "../src/render/hd2d/surface_field.js";
import { retire } from "./hd2d_retired.mjs";
import { MEASURED_STAND } from "../src/render/hd2d/placed.js";
import { floorIntrusion, INTRUDE_MAX } from "../src/render/hd2d/measured_props.js";
import { vertexAt } from "../src/render/hd2d/relief_kit.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";

const content = sharedContent();
const zone = content.get("zone.kilnridge");
const BOSS_ROOM = zone.params.roomPools.boss[0];
const ANTE = content.get(BOSS_ROOM).params.antechamber;

const sceneryOf = (room, seed = 4141) => zoneScenery(room, seed);
const props = (sc) => sc.trees.filter((b) => b.id.startsWith("prop:"));
/** (x, y) 在擺放資料物件 o 的佔地裡嗎（含 margin）。 */
const inside = (o, x, y, margin = 0) => {
  const ux = Math.cos(o.a), uy = Math.sin(o.a), dx = x - o.x, dy = y - o.y;
  return Math.abs(dx * ux + dy * uy) <= o.w / 2 + margin && Math.abs(-dx * uy + dy * ux) <= o.d / 2 + margin;
};

export default retire("hd2d_zone_kilnridge", {
  "離地板遠的岩脊跟熔溝的交界不是一條長的直線（兩段邊的分類在那裡換手：0053 右邊岩脊的底是一道水平的直邊；審查修正 R9 #9）": (t) => {
    const bad = [];
    for (const id of zoneRoomIds("zone.kilnridge")) {
      const ter = zoneScenery(id, 4100).sc.terrain, { cols, rows, heights, low, walk, dist, cell } = ter;
      const raised = (i) => heights[i] > -1.8 && !low[i] && !walk[i]; // 比熔溝的岩漿面（-2.4）高的：岩脊、架子、架子上的岩塊
      const longest = (step, across, n, m) => { // 沿 step 方向數「這一格高、across 那一格是熔溝」連續幾格
        let worst = 0;
        for (let a = 0; a < m; a++) {
          let run = 0;
          for (let b = 0; b < n; b++) {
            const i = step(a, b), j = i + across;
            if (j >= 0 && j < heights.length && raised(i) && low[j] && dist[i] > 4) worst = Math.max(worst, ++run); else run = 0;
          }
        }
        return worst * cell;
      };
      const row = longest((r, c) => r * cols + c, cols, cols, rows - 1), col = longest((c, r) => r * cols + c, 1, rows, cols - 1);
      if (Math.max(row, col) >= 8) bad.push(`${id}：一條直的交界 ${Math.max(row, col)} 單位（${row >= col ? "水平" : "垂直"}）`);
    }
    t.ok(!bad.length, `${bad.length} 間：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  ...zoneRuleTests("zone.kilnridge", { minBillboards: 10 }), // 幾乎整圈都是熔溝的商人房 0049 只剩 16 個（熔溝裡不種東西）

  "照規格包的擺放資料放：戰鬥房有玄武岩與尖柱、枯樹房有燒焦的枯樹、火棘叢房有火棘叢、商人房 0049 有木桶與木箱；擺放資料以外的土坡也補滿了": (t) => {
    const want = { "room.spec_0027": ["rock", "spire"], "room.spec_0033": ["tree"], "room.spec_0039": ["shrub"], "room.spec_0049": ["barrel", "crate"] };
    for (const [room, kinds] of Object.entries(want)) {
      const { sc } = sceneryOf(room);
      const have = new Set(props(sc).map((b) => b.kind));
      for (const k of kinds) t.ok(have.has(k), `${room} 少了 ${k}（有：${[...have].join("、")}）`);
      t.ok(sc.terrain.measured || sc.trees.some((b) => /^(tree|rim):/.test(b.id)), `${room} 補滿的立牌（土坡上、或熔溝邊那一圈平地）`); // 第六輪（量測地形）：補滿照視覺包的實例（沒有實例的房間＝不補）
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


  "首領（赤燼泰坦）在首領房畫得出來（首領是立牌、景物是熔脊的），首領前廳也是": (t) => {
    const boss = "enemy.cinder_titan";
    const w = bossArena(boss, { room: BOSS_ROOM, seed: 4141, scale: { hp: 1, damage: 0 } });
    const [ax, ay] = w.room.layout.arena.at;
    w.hero.x = ax; w.hero.y = ay + 6; // 首領房的入口在場地南邊很遠：直接站到場地上
    bossReady(w, boss, { walk: 20, keepAlive: true });
    advance(w, 30, idle());
    const d = describeView(w, 3);
    t.ok(d.billboards.some((b) => b.frame.startsWith(`${boss}|`)), `${boss} 要是立牌`);
    t.ok(d.scenery.trees.some((b) => b.frame.startsWith("kr|")), "首領房要是熔脊的景物");
    const da = describeView(emptyRoom({ room: ANTE, seed: 4141, encounter: "none" }), 2);
    t.ok(da.scenery.terrain.measured ? da.scenery.trees.every((b) => /^(kr|plant\|lavaland|land\|lavaland)\|/.test(b.frame) || b.id.startsWith("obstacle:")) : da.scenery.trees.filter((b) => b.frame.startsWith("kr|")).length >= 10, `首領前廳 ${ANTE} 是熔脊的景物`); // 第六輪：視覺包的實例用熔脊的色盤畫（plant|lavaland|）
    const ta = sceneryOf(ANTE).sc.terrain;
    t.ok(ta.mat.filter((v) => v).length > 200, `首領前廳 ${ANTE} 的規格大岩堆壓進地形`);
  },

  "手做的舊熔脊房間（沒有原版可走格）畫得出來、不會出錯": (t) => {
    const ids = content.all("room").filter((r) => r.params.theme === "lavaland" && !r.id.startsWith("room.spec_")).map((r) => r.id);
    t.ok(ids.length >= 3, `舊房間 ${ids.length} 間`);
    for (const id of ids) {
      const d = describeView(emptyRoom({ room: id, seed: 1, encounter: "none" }), 2);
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

  "熔溝照地形補充包（#41 重做，決定 26：熔脊的熔溝）：「沒支撐的邊」多的房間（商人 0049、戰鬥 0032、0028）有一片往下的熔溝（平的熔岩面，比地板低 2 單位以上）、熔溝裡沒有立牌；補充包沒有這種邊的房間（0047、0048、0050）沒有熔溝": (t) => {
    for (const room of ["room.spec_0049", "room.spec_0032", "room.spec_0028"]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      let pool = 0, deep = 0;
      for (let i = 0; i < ter.surf.length; i++) if (ter.surf[i] === SURF.POOL) { pool++; if (ter.heights[i] < -2) deep++; }
      t.ok(pool > 3000 && deep / pool > 0.85, `${room}：熔溝 ${pool} 個頂點、低 2 單位以上的 ${deep}`);
      const inPool = sc.trees.filter((b) => ter.low[Math.round((b.foot.y - ter.y0) / ter.cell) * ter.cols + Math.round((b.foot.x - ter.x0) / ter.cell)]);
      t.eq(inPool.length, 0, `${room}：熔溝裡不種東西（${inPool.slice(0, 4).map((b) => b.id).join("、")}）`);
    }
    for (const room of ["room.spec_0047", "room.spec_0048", "room.spec_0050"]) t.eq(sceneryOf(room).sc.terrain.surf.filter((v) => v === SURF.POOL).length, 0, `${room} 沒有沒支撐的邊：不該有熔溝`);
  },

  "熔溝的貼圖（pool）：冷卻的黑殼為主、暗橙熔流佔一小部分（3–30%）、最亮的熔光也壓在預警以下；低一層的地面（cliff）是炭黑的碎石、沒有熔流（沒有來源依據的地方不加熔岩）": (t) => {
    const theme = sceneOf("lavaland"), T = themeOf({ theme: "lavaland" });
    let lava = 0, sum = 0, peak = 0, lowLava = 0, moss = 0;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const [r, g, b] = theme.terrainPixel(T, "pool", x, y);
      if (r > 90 && r > g * 1.8 && r > b * 2.5) lava++;
      sum += (r + g + b) / 3; peak = Math.max(peak, r);
      const c = theme.terrainPixel(T, "cliff", x, y);
      if (c[0] > 90 && c[0] > c[1] * 1.8) lowLava++;
      const m = theme.terrainPixel(T, "moss", x, y);
      moss += (m[0] + m[1] + m[2]) / 3;
    }
    const n = 64 * 64;
    t.ok(lava / n > 0.03 && lava / n < 0.3, `熔流佔 ${Math.round((lava / n) * 100)}%`);
    t.ok(sum / n < 45, `熔溝平均亮度 ${Math.round(sum / n)}（壓低亮度）`);
    t.ok(peak <= 200, `最亮的熔光紅色 ${Math.round(peak)}（預警比它亮）`);
    t.eq(lowLava, 0, "低一層的地面沒有熔流");
    t.ok(moss / n < 70, `升高的岩脊頂平均亮度 ${Math.round(moss / n)}（暗玄武岩）`);
  },

  "往上的牆多的 0047、0048、首領房岩脊比地板明顯高（決定 24）：地板外 1.5–3 單位升高那一側的頂點，七成以上高 ≥ 1.6；補充包八成是基準面的 0037 照補充包往下（使用者 2026-12-10，BASE_PLANE \"down\"）": (t) => {
    for (const room of ["room.spec_0047", "room.spec_0048", BOSS_ROOM]) {
      const ter = sceneryOf(room).sc.terrain;
      let n = 0, high = 0;
      for (let i = 0; i < ter.heights.length; i++) {
        if (!ter.rise[i] || ter.dist[i] < 1.5 || ter.dist[i] > 3 || [SURF.POOL, SURF.FOG, SURF.FLOOR_LOW, SURF.RIM, SURF.FLAT].includes(ter.surf[i])) continue;
        n++;
        if (ter.heights[i] >= 1.6 || ter.heights[i] >= ter.cap[i] - 0.81) high++; // 視線上限壓到一階以下的地方除外（同 hd2d_terrain.test.mjs）
      }
      t.ok(n > 100 && high / n > 0.7, `${room}：岩脊 ${high}／${n} 個頂點高 ≥ 1.6`);
    }
    // 0037 的基準面照補充包往下：地板外 1.5–3 單位那一圈將近六成是「低一層的地面」（當沒判定的話不到兩成五）
    const ter = sceneryOf("room.spec_0037").sc.terrain;
    let n = 0, low = 0;
    for (let i = 0; i < ter.heights.length; i++) { if (!ter.rise[i] || ter.dist[i] < 1.5 || ter.dist[i] > 3) continue; n++; if (ter.surf[i] === SURF.FLOOR_LOW) low++; }
    t.ok(low / n > 0.45, `0037：低一層的地面 ${low}／${n}`);
  },

  "大岩堆壓進地形（第五輪決定 27）：規格的大岩堆（SlicedRocksGath…）是地形的一部分（mat＝1、高出地面），不再是一片寬的立牌；也不蓋住熔溝": (t) => {
    for (const room of ["room.spec_0027", "room.spec_0028", BOSS_ROOM]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      let rock = 0, buried = 0;
      for (let i = 0; i < ter.mat.length; i++) { if (ter.mat[i] && ter.heights[i] > 0.5) rock++; if (ter.mat[i] && ter.surf[i] === SURF.POOL) buried++; }
      t.ok(rock > 200, `${room}：大石的頂點 ${rock}`);
      t.eq(buried, 0, `${room}：熔溝裡沒有壓進去的大石`);
      const big = sc.trees.filter((b) => b.kind === "rock" && b.size.w > 3.8);
      t.eq(big.length, 0, `${room}：大石不再畫成立牌（還有 ${big.slice(0, 4).map((b) => b.id).join("、")}）`);
    }
  },

  "地標不站在熔溝裡：冷灰舊窯、鐵鉤燈箱、破爐環的腳底都不低於地板（幾乎整圈都是熔溝的商人房 0049、0052 也一樣）": (t) => {
    const marks = [];
    for (const room of [zone.params.roomPools.start[0], ...zone.params.roomPools.merchant, BOSS_ROOM]) {
      for (const b of sceneryOf(room).sc.trees) if (["kiln", "lantern", "furnace"].includes(b.kind)) marks.push([room, b]);
    }
    t.ok(marks.length >= 10, `地標 ${marks.length} 個`);
    const low = marks.filter(([r, b]) => b.footH < (sceneryOf(r).sc.terrain.measured ? MEASURED_STAND : -0.1)); // 量測地形：低一層的岩台是真的地面，只有虛空不能站
    t.eq(low.length, 0, low.map(([r, b]) => `${r} ${b.id} 腳底 ${b.footH.toFixed(2)}`).join("；"));
  },

  "補滿只用這一區自己的東西（決定 27：每區自己的植物）：景物的格都是 kr| 開頭（不借別區的樹、不用共用的石頭畫法）、有燒焦的枯樹與火棘叢": (t) => {
    for (const room of ["room.spec_0027", "room.spec_0044", "room.spec_0039"]) {
      const { sc } = sceneryOf(room);
      const other = [...sc.frames.keys()].filter((k) => !k.startsWith("kr|") && !k.startsWith("obstacle|")); // obstacle|＝房間障礙物（#59，舊畫面的畫法），不是補滿
      t.eq(other.length, 0, `${room}：別區的格 ${other.slice(0, 4).join("、")}`);
      t.ok(sc.trees.some((b) => b.kind === "tree"), `${room}：有枯樹`);
      t.ok(sc.trees.some((b) => b.kind === "shrub"), `${room}：有火棘叢`);
    }
  },

  // ── 第六輪熔脊美術（量測地形的房間；手做的舊房間不變） ──

  "視覺包的樹與灌木在熔脊畫成燒焦的枯樹與火棘叢（焦黑的木頭色），不是森林畫法的棕色樹幹與橘色圓球：0040、0044 每一格量測的樹／灌木都有焦木的顏色、沒有大片的橘色": (t) => {
    const CHAR = [[0x2c, 0x22, 0x24], [0x3d, 0x30, 0x32], [0x54, 0x42, 0x3f]]; // zone_lavaland_scene_sprites.js CHAR 的中間三階
    for (const room of ["room.spec_0040", "room.spec_0044"]) {
      const { atlas, sc } = sceneryOf(room);
      const cells = new Set(sc.trees.filter((b) => /^(m|mf|lm):/.test(b.id) && (b.kind === "tree" || b.kind === "shrub")).map((b) => b.frame));
      t.ok(cells.size >= 5, `${room}：量測的樹／灌木格 ${cells.size} 種`);
      const bad = [];
      for (const key of cells) {
        const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize;
        let char = 0, orange = 0, opaque = 0;
        for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
          const i = ((f.y + y) * S + f.x + x) * 4, p = page.data;
          if (p[i + 3] < 128) continue;
          opaque++;
          if (CHAR.some((c) => c[0] === p[i] && c[1] === p[i + 1] && c[2] === p[i + 2])) char++;
          if (p[i] > 140 && p[i] > p[i + 2] * 2.2 && p[i + 1] > 60) orange++; // 森林畫法的橘色葉團
        }
        if (char < 2 || orange > opaque * 0.2) bad.push(`${key}（焦木 ${char}、橘 ${orange}/${opaque}）`);
      }
      t.ok(!bad.length, `${room}：${bad.slice(0, 4).join("、")}`);
    }
  },

  "往下很深的地方（地形底面）不是一片黑：0026a、0032、0035、0047 的深處稀稀長玄武岩柱與岩塊——都在深處、不發光、頂端不蓋進地板": (t) => {
    for (const room of [ANTE, "room.spec_0032", "room.spec_0035", "room.spec_0047"]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      const deep = sc.trees.filter((b) => b.id.startsWith("fill:"));
      t.ok(deep.filter((b) => b.kind === "spire").length >= 10, `${room}：深處的玄武岩柱 ${deep.filter((b) => b.kind === "spire").length} 根`);
      t.ok(deep.every((b) => b.footH <= -5), `${room}：都在深處（最高的腳底 ${Math.max(...deep.map((b) => b.footH)).toFixed(2)}）`);
      t.ok(deep.every((b) => !b.light), `${room}：深處的東西不發光（熔脊只有商人房的燈箱發光）`);
      t.ok(deep.every((b) => floorIntrusion(ter, b) <= INTRUDE_MAX), `${room}：頂端不蓋進地板`);
    }
  },

  "補滿的岩柱、岩塊、深處的東西讓給視覺包的植物（決定 36）：沒有一個視覺包的植物因為被補滿的東西佔走而不放（measured_props.js 的 taken；照擺放資料放的物件與地標不算）": (t) => {
    for (const room of ["room.spec_0040", "room.spec_0043", "room.spec_0044", "room.spec_0035"]) {
      const dropLog = [], world = emptyRoom({ room, seed: 4141, encounter: "none" }), sc = buildScenery(world, { atlas: createAtlas(), dropLog });
      const fillers = sc.trees.filter((b) => /^(tree|rim|fill):/.test(b.id) && b.size.h >= 1);
      const bad = dropLog.filter((d) => d.why === "taken").filter((d) => fillers.some((b) => Math.hypot(b.foot.x - d.x, b.foot.y - d.y) < Math.max(0.8, b.size.w * 0.6)));
      t.ok(!bad.length, `${room}：${bad.length} 個被補滿的東西佔走（${bad.slice(0, 3).map((d) => `${d.id} (${d.x.toFixed(1)}, ${d.y.toFixed(1)})`).join("、")}）`);
    }
  },

  "量測地形的岩塊上稀稀長岩柱與岩塊（不是一片光禿的平台，也不照補滿的密度種滿）：0050 岩塊上有、每間房的岩柱與岩塊立牌不超過 400 個": (t) => {
    const { sc } = sceneryOf("room.spec_0050"), ter = sc.terrain;
    const onRock = sc.trees.filter((b) => b.id.startsWith("tree:") && ter.mat[vertexAt(ter, b.foot.x, b.foot.y)] === 1);
    t.ok(onRock.length >= 5, `0050 岩塊上 ${onRock.length} 個`);
    const heavy = [];
    for (const id of zoneRoomIds("zone.kilnridge")) {
      const n = sceneryOf(id).sc.trees.filter((b) => b.id.startsWith("tree:") && (b.kind === "spire" || b.kind === "rock")).length;
      if (n > 400) heavy.push(`${id} ${n}`);
    }
    t.ok(!heavy.length, `太多：${heavy.join("、")}`);
  },

  "霧只在量測地形的房間變：原版房間暖一點、往下最多 0.55（深處看得到）；手做的舊房間（lava_*）照舊 0.8": (t) => {
    const fogOf = (room) => describeView(emptyRoom({ room, seed: 1, encounter: "none" }), 1).post.fog;
    const spec = fogOf("room.spec_0035"), old = fogOf("room.lava_basalt_steps");
    t.eq(old.belowMax, 0.8, "舊房間的往下的霧");
    t.eq(JSON.stringify(old.color), JSON.stringify([0.1, 0.055, 0.042]), "舊房間的霧色");
    t.ok(spec.belowMax < 0.7 && spec.color[0] > spec.color[2], `量測房間的霧 ${JSON.stringify(spec)}`);
  },

  "量測地形的樣子是熔脊自己的（three_measured.js 的 measured 選項）：45° 的岩坡貼崖面、五種圖樣都是 m- 開頭（舊房間的 relief 用的 face、rock、moss、cliff、pool 不動）、岩塊頂面 > 地面 > 低處、深處比舊的熔溝亮但最亮的殼縫不超過舊熔溝的熔光、圖樣左右上下接得起來": (t) => {
    const sc = sceneOf("lavaland"), m = sc.measured, T = themeOf({ theme: "lavaland" });
    t.ok(m.faceNy > Math.SQRT1_2, `faceNy ${m.faceNy}：比 45° 的法線高度分量（0.707）大`);
    for (const k of ["ground", "rock", "low", "deep", "face"]) t.ok(m.kinds[k].startsWith("m-"), `${k} → ${m.kinds[k]}`);
    const px = (k, x, y) => sc.terrainPixel(T, k, x, y), L = (p) => p[0] * 0.3 + p[1] * 0.55 + p[2] * 0.15;
    const lum = (k) => { let s = 0; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) s += L(px(k, x, y)); return s / 4096; };
    const peak = (k) => { let s = 0; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) s = Math.max(s, L(px(k, x, y))); return s; };
    t.ok(lum("m-rock") > lum("m-ground") && lum("m-ground") > lum("m-low"), `岩塊頂面 ${lum("m-rock").toFixed(1)} > 地面 ${lum("m-ground").toFixed(1)} > 低處 ${lum("m-low").toFixed(1)}`);
    t.ok(lum("m-deep") > lum("pool") + 5, `深處比舊的熔溝亮（${lum("m-deep").toFixed(1)} vs ${lum("pool").toFixed(1)}）：霧裡看得出殼`);
    t.ok(peak("m-deep") <= peak("pool"), `深處最亮的殼縫 ${peak("m-deep").toFixed(1)} 不超過舊熔溝的熔光 ${peak("pool").toFixed(1)}（壓在預警以下）`);
    for (const k of ["m-rock", "m-ground", "m-low", "m-deep", "m-face"]) { // 圖樣 64 像素重複鋪：接縫那一排（63 → 0）的明暗差不比裡面任何相鄰兩排大（格狀的圖樣，格與格的交界本來就在幾排上）
      const step = (a, b, horiz) => { let s = 0; for (let i = 0; i < 64; i++) s += Math.abs(L(horiz ? px(k, a, i) : px(k, i, a)) - L(horiz ? px(k, b, i) : px(k, i, b))); return s / 64; };
      for (const horiz of [true, false]) {
        let inner = 0;
        for (let a = 0; a < 63; a++) inner = Math.max(inner, step(a, a + 1, horiz));
        const seam = step(63, 0, horiz);
        t.ok(seam <= inner * 1.15 + 0.5, `${k}：${horiz ? "左右" : "上下"}的接縫 ${seam.toFixed(1)}，裡面最大 ${inner.toFixed(1)}`);
      }
    }
  },
});
