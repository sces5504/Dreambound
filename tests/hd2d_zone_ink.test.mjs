// HD-2D 靛痕庭的場景（issue #39；做法 docs/hd2d/D1_ZONE_RECIPE.md）（各項見下面的規則與細節）。
// 紅燈時：訊息寫哪一間房、哪一個立牌。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「tests/hd2d_zone_ink.test.mjs」。

import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { describeLights } from "../src/render/hd2d/lights.js";
import { sharedContent, emptyRoom, bossArena, bossReady, advance, idle } from "./arena.mjs";
import { zoneRuleTests, zoneRoomIds, describeView, zoneScenery } from "./hd2d_zone_rules.mjs";
import { SURF } from "../src/render/hd2d/surface_field.js";
import { retire } from "./hd2d_retired.mjs";
import { floorIntrusion, INTRUDE_MAX } from "../src/render/hd2d/measured_props.js";
import { ZONE_SCENES } from "../src/render/zone_packs/index.js";
import { themeOf } from "../src/render/ground.js";
import { visualOf } from "../src/render/hd2d/visual_data.js";
import { vertexNormals } from "../src/render/hd2d/three_measured.js";
import { shapeOf } from "../src/render/hd2d/plant_sprites.js";

const content = sharedContent();
const zone = content.get("zone.inkcourt");
const BOSS_ROOM = zone.params.roomPools.boss[0];

const sceneryOf = (room, seed = 4139) => zoneScenery(room, seed);

export default retire("hd2d_zone_ink", {
  "墨池裡沒有孤零零的小石台：高起來的地形一小塊、四周全是墨池的不留（審查修正 R9 #13，商人房 0019 的石板）": (t) => {
    const bad = [];
    for (const id of zoneRoomIds("zone.inkcourt")) {
      const ter = zoneScenery(id, 4100).sc.terrain, { cols, rows, heights, low, walk } = ter, seen = new Uint8Array(cols * rows);
      for (let s = 0; s < seen.length; s++) {
        if (seen[s] || heights[s] <= 0.3 || walk[s] || low[s]) continue;
        const comp = [s], around = new Set();
        seen[s] = 1;
        for (let q = 0; q < comp.length; q++) {
          const i = comp[q], c = i % cols, r = (i / cols) | 0;
          for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const cc = c + dc, rr = r + dr, j = rr * cols + cc;
            if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
            if (heights[j] > 0.3 && !walk[j] && !low[j]) { if (!seen[j]) { seen[j] = 1; comp.push(j); } } else around.add(j);
          }
        }
        if (comp.length < 80 && [...around].every((j) => low[j])) bad.push(`${id}：(${(ter.x0 + (s % cols) * ter.cell).toFixed(1)}, ${(ter.y0 + ((s / cols) | 0) * ter.cell).toFixed(1)}) 一塊 ${comp.length} 個頂點`);
      }
    }
    t.ok(!bad.length, `${bad.length} 塊：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  ...zoneRuleTests("zone.inkcourt", { minBillboards: 4 }), // #63：補充包說靛痕庭很多房間四周都是墨池（例 0025：238 段邊有 206 段是水；0019 是棧板旁的小島），能種東西的地很少

  "照規格包的擺放資料放（碑林 room.spec_0009、首領前廳）：石燈籠、石塔、石像、柱子、岩石、柵欄都有": (t) => {
    const { sc } = sceneryOf("room.spec_0009");
    const placed = sc.trees.filter((b) => b.id.startsWith("prop:"));
    const kinds = new Set(placed.map((b) => b.kind));
    for (const k of ["lantern", "pagoda", "statue", "pillar", "rock"]) t.ok(kinds.has(k), `少了 ${k}（有：${[...kinds].join("、")}）`);
    t.ok(sceneryOf(content.get(BOSS_ROOM).params.antechamber).sc.trees.some((b) => b.kind === "fence"), "首領前廳的柵欄");
    t.ok(sc.terrain.measured || sc.trees.some((b) => b.id.startsWith("tree:")), "擺放資料以外的土坡也補滿了（松、櫻、岩石）"); // 第六輪（量測地形）：補滿照視覺包的實例（這間沒有實例＝不補）
    t.ok(placed.every((b) => b.lean === sc.trees[0].lean), "擺放的立牌跟補滿的同一個後仰（決定 17：淡出、影子、後製同一套）");
  },

  "石燈籠會發光：景物立牌帶 light，光源清單裡多了暖色的景物光": (t) => {
    const w = emptyRoom({ room: "room.spec_0009", seed: 4139, encounter: "none" });
    const sc = buildScenery(w, { atlas: createAtlas() });
    const lanterns = sc.trees.filter((b) => b.kind === "lantern");
    t.ok(lanterns.length >= 3 && lanterns.every((b) => b.light), `石燈籠 ${lanterns.length} 個，都要帶 light`);
    const lights = describeLights(w, { time: 1, scenery: sc }).filter((l) => l.source === "scenery");
    t.eq(lights.length, lanterns.length, "每個石燈籠一個光源");
    t.ok(lights.every((l) => l.color[0] > l.color[2]), "暖色（紅 > 藍）");
  },

  "規格的地標：首領房外圍一圈斷續的墨柱（不站在場地上）；起點房有清洗石盆": (t) => {
    const { sc } = sceneryOf(BOSS_ROOM);
    const pillars = sc.trees.filter((b) => b.kind === "pillar");
    t.ok(pillars.length >= 8, `首領房的墨柱 ${pillars.length} 根`);
    const start = zone.params.roomPools.start?.[0] ?? zone.params.roomPools.rest?.[0];
    t.ok(start, "靛痕庭有起點房");
    t.ok(sceneryOf(start).sc.trees.some((b) => b.kind === "basin"), `${start} 要有清洗石盆`);
  },

  "兩位首領（燧印、摺鋒）在首領房都畫得出來（首領是立牌、景物是靛痕庭的），首領前廳也是": (t) => {
    for (const boss of ["enemy.flintseal", "enemy.foldedge"]) {
      const w = bossArena(boss, { room: BOSS_ROOM, seed: 4139, scale: { hp: 1, damage: 0 } });
      bossReady(w, boss, { walk: 40, keepAlive: true });
      advance(w, 30, idle());
      const d = describeView(w, 3);
      t.ok(d.billboards.some((b) => b.frame.startsWith(`${boss}|`)), `${boss} 要是立牌`);
      t.ok(d.scenery.trees.some((b) => b.frame.startsWith("ink|")), `${boss} 的房間要是靛痕庭的景物`);
    }
    const ante = content.get(BOSS_ROOM).params.antechamber;
    const d = describeView(emptyRoom({ room: ante, seed: 4139, encounter: "none" }), 2);
    t.ok(d.scenery.trees.filter((b) => b.id.startsWith("prop:")).length >= 10, `首領前廳 ${ante} 照擺放資料放了東西`);
  },

  "手做的舊靛痕庭房間（沒有原版可走格）畫得出來、不會出錯": (t) => {
    for (const id of content.all("room").map((r) => r.id).filter((id) => id.startsWith("room.ink_"))) {
      const d = describeView(emptyRoom({ room: id, seed: 1, encounter: "none" }), 2);
      t.ok(d && d.scenery, `${id}`);
    }
  },

  "同一個畫風：靛痕庭每一格景物的外緣是深色外框、顏色是低飽和的靛灰（不是亮的純色）": (t) => {
    const bad = [];
    for (const room of ["room.spec_0009", "room.spec_0013", BOSS_ROOM, "room.spec_0025"]) {
      const { atlas, sc } = sceneryOf(room);
      for (const key of sc.frames.keys()) {
        if (!key.startsWith("ink|")) continue;
        const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize;
        const px = (x, y) => (x < 0 || y < 0 || x >= f.w || y >= f.h ? null : page.data.subarray(((f.y + y) * S + f.x + x) * 4, ((f.y + y) * S + f.x + x) * 4 + 4));
        let edge = 0, dark = 0, opaque = 0, sat = 0;
        for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
          const p = px(x, y);
          if (!p || p[3] < 128) continue;
          opaque++;
          const mx = Math.max(p[0], p[1], p[2]), mn = Math.min(p[0], p[1], p[2]);
          if (mx > 60 && (mx - mn) / mx > 0.75) sat++; // 很飽和的亮色（燈籠的火、櫻花例外：只算比例）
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

  "墨池照地形補充包（issue #63）：「沒支撐的邊」（外面 24 單位內量不到地面＝水面）與橋、船兩邊是墨池；補充包沒有這種邊、也沒有橋的房間沒有墨池": (t) => {
    const lowOf = (room) => { const n = sceneryOf(room).sc.terrain.low; return n ? n.reduce((a, v) => a + v, 0) : -1; };
    for (const room of ["room.spec_0005", "room.spec_0006", BOSS_ROOM]) t.ok(lowOf(room) > 200, `${room} 有沒支撐的邊：墨池 ${lowOf(room)} 個頂點`);
    for (const room of ["room.spec_0002", "room.spec_0020", "room.spec_0189", "room.spec_0183a"]) t.eq(lowOf(room), 0, `${room} 沒有沒支撐的邊、也沒有橋：不該有墨池`);
    const { sc } = sceneryOf("room.spec_0005"), ter = sc.terrain;
    let flat = 0, n = 0;
    for (let i = 0; i < ter.low.length; i++) if (ter.low[i] && ter.dist[i] > 2.5) { n++; if (Math.abs(ter.heights[i] + 1.6) < 0.01) flat++; }
    t.ok(n > 0 && flat === n, `墨池是一片平的水面（${flat}／${n} 個頂點在 −1.6）`);
  },

  "大石壓進地形（第五輪決定 27：粗塊面的 3D）：碑林的大石是地形的一部分（mat＝1、高出地面），不再是立牌": (t) => {
    const { sc } = sceneryOf("room.spec_0009"), ter = sc.terrain;
    let rock = 0;
    for (let i = 0; i < ter.mat.length; i++) if (ter.mat[i] && ter.heights[i] > 0.5) rock++;
    t.ok(rock > 40, `大石的頂點 ${rock}`);
    const big = sc.trees.filter((b) => b.kind === "rock" && b.size.w > 3);
    t.eq(big.length, 0, `大石不再畫成立牌（還有 ${big.map((b) => b.id).join("、")}）`);
  },

  "鏡頭那一側（不是墨池的地方）塞滿頂端接近地板的岩塊（暮穗林・戰鬥 7 的樣子，換成岩塊；#63 起首領房整圈是墨池，改看補充包判成往下的崖的 0189）": (t) => {
    const { sc } = sceneryOf("room.spec_0189"), ter = sc.terrain;
    let tops = 0;
    for (let i = 0; i < ter.mat.length; i++) if (ter.mat[i] && !ter.rise[i] && ter.heights[i] > -1.2 && ter.heights[i] < -0.1) tops++;
    t.ok(tops > 60, `0189 南邊架子上的岩塊頂端 ${tops} 個頂點`);
    const raised = (i) => ter.surf[i] === SURF.UP || ter.surf[i] === SURF.RIM; // 補充包量到往上的面、低障礙（壓在視線上限以下）
    t.ok(!ter.heights.some((h, i) => !ter.rise[i] && !ter.walk[i] && ter.dist[i] > 1.5 && h > -0.05 && !raised(i)), "鏡頭那一側沒有高過地板的東西（補充包的往上的牆、低障礙除外）");
  },

  // ── 第六輪靛痕庭美術（量測地形的房間；舊的手做房間 ink_* 不變） ──

  "視覺包寬的樹畫成庭園的松（雲朵狀的松針墊、樹冠下面露出樹幹；高瘦的照舊是針葉松），灌木與矮的小樹是一叢一叢的矮灌木（沒有樹幹）": (t) => {
    const BARK = [[0x3f, 0x2f, 0x40], [0x56, 0x42, 0x4f], [0x2b, 0x20, 0x30]]; // INK_SCENE.plants.bark 的中間三階
    const cells = new Map();
    for (const room of ["room.spec_0004", "room.spec_0016", "room.spec_0025"]) {
      const { atlas, sc } = sceneryOf(room);
      const vis = visualOf(room);
      for (const b of sc.trees) {
        const [, , proto, ws, hs] = b.frame.split("|"), P = /^(m|mf):/.test(b.id) ? vis.protoOf(proto) : null;
        if (P) cells.set(b.frame, { atlas, shape: shapeOf(P.family, Math.max(P.w, P.d) * Number(ws), P.h * Number(hs)), h: P.h * Number(hs) });
      }
    }
    const bark = (atlas, key) => {
      const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize;
      let n = 0;
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const i = ((f.y + y) * S + f.x + x) * 4, p = page.data; if (p[i + 3] > 128 && BARK.some((c) => c[0] === p[i] && c[1] === p[i + 1] && c[2] === p[i + 2])) n++; }
      return n;
    };
    const trees = [...cells].filter(([, c]) => c.shape === "tree" && c.h >= 2.5), shrubs = [...cells].filter(([, c]) => c.shape === "shrub" || (c.shape === "tree" && c.h < 2.5));
    t.ok(trees.length >= 4 && shrubs.length >= 3, `量測的寬樹 ${trees.length} 種、灌木與矮的小樹 ${shrubs.length} 種`);
    const trunkShows = (atlas, key) => { // 樹冠下面露出樹幹：最下面 22% 那一段（扣掉根部 4 行）每一行不透明的寬度都 ≤ 最寬那一行（樹冠）的 40%、或 10 像素以內（雪松的樹冠一路垂到底，過不了）
      const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize;
      const rowW = (y) => { let n = 0; for (let x = 0; x < f.w; x++) if (page.data[((f.y + y) * S + f.x + x) * 4 + 3] > 128) n++; return n; };
      let widest = 0;
      for (let y = 0; y < f.h; y++) widest = Math.max(widest, rowW(y));
      for (let y = Math.floor(f.h * 0.78); y < f.h - 4; y++) if (rowW(y) > Math.max(10, widest * 0.4)) return false;
      return true;
    };
    const bad = trees.filter(([k, c]) => !trunkShows(c.atlas, k) || bark(c.atlas, k) < 6).map(([k]) => k);
    t.ok(!bad.length, `樹冠下面沒露出樹幹的樹（還是一層一層垂到底的雪松？）：${bad.slice(0, 4).join("、")}`);
    t.ok(shrubs.every(([k, c]) => bark(c.atlas, k) === 0), "灌木是一叢葉，沒有樹幹");
  },

  "上百單位大的合併網格不當成樹：0005、0008 的視覺包地標「樹」只放外框 ≤ 24 單位的": (t) => {
    for (const room of ["room.spec_0005", "room.spec_0008"]) {
      const { sc } = sceneryOf(room), lm = sc.trees.filter((b) => b.id.startsWith("lm:")), marks = visualOf(room).landmarks;
      const extent = (b) => { const [ax, ay, bx, by] = marks[Number(b.id.slice(3))].b; return Math.max(bx - ax, by - ay); };
      t.ok(lm.every((b) => extent(b) <= 24), `${room}：放了外框 ${lm.filter((b) => extent(b) > 24).map((b) => `${b.id} ${extent(b).toFixed(0)}`).join("、")} 的地標樹`);
      t.ok(marks.some((l) => l.k === "tree" && Math.max(l.b[2] - l.b[0], l.b[3] - l.b[1]) > 24), `${room} 真的有上百單位的「樹」網格`);
    }
  },

  "往下很深的地方（墨淵）不是一片黑：0019、0025 的深處立著幾根墨柱，都在深處、不在地板上、頂端不蓋進地板": (t) => {
    for (const room of ["room.spec_0019", "room.spec_0025", "room.spec_0189"]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      const deep = sc.trees.filter((b) => b.id.startsWith("fill:") && b.kind === "pillar");
      t.ok(deep.length >= 3, `${room}：墨淵的墨柱 ${deep.length} 根`);
      t.ok(deep.every((b) => b.footH <= -5), `${room}：都在深處（最高的腳底 ${Math.max(...deep.map((b) => b.footH)).toFixed(2)}）`);
      t.ok(deep.every((b) => floorIntrusion(ter, b) <= INTRUDE_MAX), `${room}：頂端不蓋進地板`);
    }
    t.eq(sceneryOf("room.spec_0016").sc.trees.filter((b) => b.id.startsWith("fill:")).length, 0, "沒有深處的房間（0016）不立墨柱");
  },

  "霧只在量測地形的房間變：原版房間偏靛紫、亮一點、往下最多 0.6（墨淵看得到）；手做的舊房間（ink_*）照舊 0.82": (t) => {
    const fogOf = (room) => describeView(emptyRoom({ room, seed: 1, encounter: "none" }), 1).post.fog;
    const old = content.all("room").map((r) => r.id).find((id) => id.startsWith("room.ink_"));
    const spec = fogOf("room.spec_0019"), was = fogOf(old);
    t.eq(was.belowMax, 0.82, `舊房間 ${old} 的往下的霧`);
    t.eq(JSON.stringify(was.color), JSON.stringify([0.075, 0.07, 0.14]), "舊房間的霧色");
    t.ok(spec.belowMax <= 0.6 && spec.color[2] > was.color[2], `量測房間的霧 ${JSON.stringify(spec)}`);
  },

  "量測地形的岩坡貼得到石壁的圖樣（靛痕庭的 measured.faceNy）：0009 地板旁邊往下的岩坡（最陡 45°）大半的頂點陡到貼石壁，用預設的門檻（約 52°）貼不到多少": (t) => {
    const ter = sceneryOf("room.spec_0009").sc.terrain, n = vertexNormals(ter.heights, ter.cols, ter.rows, ter.cell), faceNy = ZONE_SCENES.ink.measured.faceNy;
    let slope = 0, now = 0, before = 0;
    for (let i = 0; i < ter.heights.length; i++) {
      if (ter.walk[i] || ter.dist[i] < 0.6 || ter.dist[i] > 2 || Math.abs(ter.heights[i]) < 0.4) continue; // 地板旁邊的岩坡（往上或往下）
      slope++;
      if (n[i * 3 + 1] < faceNy) now++;
      if (n[i * 3 + 1] < 0.62) before++; // three_measured.js 的預設 FACE_NY
    }
    t.ok(slope > 200 && now / slope > 0.4 && now > before * 1.5, `岩坡 ${slope} 個頂點：貼石壁 ${now}（預設的門檻只有 ${before}）`);
  },

  "量測地形的樣子是靛痕庭自己的：五種頂點各用 m- 開頭的圖樣（舊房間的 relief 用的 face、rock、moss、cliff 不動）；墨淵比舊的墨池亮（霧裡看得出濃淡）、池面比地面暗、石壁有墨痕、平地低對比": (t) => {
    const sc = ZONE_SCENES.ink, m = sc.measured, T = themeOf({ theme: "ink" });
    t.ok(m.faceNy > Math.SQRT1_2, `faceNy ${m.faceNy}：比 45° 的法線高度分量（0.707）大`);
    for (const k of ["ground", "rock", "low", "deep", "face"]) t.ok(m.kinds[k].startsWith("m-"), `${k} → ${m.kinds[k]}`);
    const px = (k) => { const out = []; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) out.push(sc.terrainPixel(T, k, x, y)); return out; };
    const lum = (k) => px(k).reduce((s, p) => s + p[0] * 0.3 + p[1] * 0.55 + p[2] * 0.15, 0) / 4096;
    t.ok(lum(m.kinds.deep) > lum("cliff") + 3, `墨淵比舊的墨池亮（${lum(m.kinds.deep).toFixed(1)} vs ${lum("cliff").toFixed(1)}）`);
    t.ok(lum(m.kinds.low) < lum(m.kinds.ground) && lum(m.kinds.ground) < lum(m.kinds.rock), `池面 < 地面 < 岩塊頂面（${[m.kinds.low, m.kinds.ground, m.kinds.rock].map((k) => lum(k).toFixed(1)).join(" < ")}）`);
    const trace = px(m.kinds.face).filter((p) => p[2] > p[0] * 1.7 && p[0] < 40).length;
    t.ok(trace > 64 * 64 * 0.05, `石壁上的墨痕 ${trace} 像素`);
    const g = px(m.kinds.ground).map((p) => p[0] * 0.3 + p[1] * 0.55 + p[2] * 0.15), spread = Math.max(...g) - Math.min(...g);
    t.ok(spread < 40, `平地低對比（最亮與最暗差 ${spread.toFixed(1)}）：大片平地（首領房 0183）不會看出一格一格的亮點`);
  },

  "靛痕庭不用綠色的樹（使用者：「靛痕庭為什麼有綠色的樹？」）：每一種樹的樹冠都不是綠色調": (t) => {
    const { atlas, sc } = sceneryOf("room.spec_0009");
    const bad = [];
    for (const key of sc.frames.keys()) {
      if (!/^ink\|(pine|sakura|deadtree)/.test(key)) continue;
      const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize;
      let green = 0, colored = 0;
      for (let y = 0; y < f.h * 0.7; y++) for (let x = 0; x < f.w; x++) {
        const o = ((f.y + y) * S + f.x + x) * 4, [r, g, b, a] = page.data.subarray(o, o + 4);
        if (a < 128) continue;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (mx < 30 || mx - mn < 12) continue;
        colored++;
        if (g === mx || (g > r && Math.abs(g - b) < 14)) green++; // 綠或藍綠
      }
      if (colored && green / colored > 0.2) bad.push(`${key}：${Math.round((green / colored) * 100)}% 是綠色調`);
    }
    t.ok(sc.frames.size > 0 && !bad.length, `${bad.length} 種：${bad.join("；")}`);
  },
});
