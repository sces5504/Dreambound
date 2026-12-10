// HD-2D 寂鐘原（Zone_Despair，區域檔名 hushbell，主題 "despair"）的場景（issue #44；2026-12-09 照 #60／#63 的新做法重做；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/R7_HUSHBELL.md）（各項見下面的規則與細節）。
// 紅燈時：訊息寫哪一間房、哪一個立牌。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「tests/hd2d_zone_despair.test.mjs」。

import { sharedContent, emptyRoom, bossArena, bossReady, advance, idle } from "./arena.mjs";
import { vertexAt as vertexOf } from "../src/render/hd2d/relief_kit.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { extents } from "../src/render/hd2d/placed.js";
import { sceneOf } from "../src/render/hd2d/scene_theme.js";
import { themeOf } from "../src/render/ground.js";
import PLACEMENTS from "../src/content/scene_placements/hushbell.js";
import { zoneRuleTests, zoneRoomIds, describeView, zoneScenery } from "./hd2d_zone_rules.mjs";
import { SURF } from "../src/render/hd2d/surface_field.js";
import { retire } from "./hd2d_retired.mjs";
import { floorIntrusion, INTRUDE_MAX } from "../src/render/hd2d/measured_props.js";
import { visualOf } from "../src/render/hd2d/visual_data.js";

const content = sharedContent();
const zone = content.get("zone.hushbell");
const BOSS_ROOM = zone.params.roomPools.boss[0];
const START_ROOM = zone.params.roomPools.start[0];
const ANTE = content.get(BOSS_ROOM).params.antechamber;
/** 每間房最多幾個景物立牌（暮穗林最多的一間約 1770；寂鐘原的房間大到暮穗林的四倍，補滿要疏一點）。 */
const MAX_BILLBOARDS = 1800;

const worldOf = (room, seed = 4144) => emptyRoom({ room, seed, encounter: "none" });
const sceneryOf = (room, seed = 4144) => zoneScenery(room, seed);
/** 照擺放資料放的立牌（補滿的是 tree:／far:）。 */
const placedOf = (sc) => sc.trees.filter((b) => b.id.startsWith("prop:"));
const listOf = (room) => PLACEMENTS[room.replace("room.spec_", "")];
/** 物件畫出來的立牌（切塊的每一塊腳底都在佔地裡＋半格）。 */
const drawnNear = (props, o) => { const { ex, ey } = extents(o.w, o.d, o.a); return props.some((b) => Math.abs(b.foot.x - o.x) <= ex / 2 + 0.5 && Math.abs(b.foot.y - o.y) <= ey / 2 + 0.5); };
const topOf = (b) => b.size.h * b.anchor.y * Math.cos((b.lean * Math.PI) / 180);
/** 方盒（構件）的中心在物件的佔地裡（＋半格）。 */
const boxesIn = (boxes = [], o) => { const { ex, ey } = extents(o.w, o.d, o.a); return boxes.filter((s) => Math.abs(s.x - o.x) <= ex / 2 + 0.5 && Math.abs(s.y - o.y) <= ey / 2 + 0.5); };
/** 物件的佔地裡有壓進地形的大石（mat）頂點。 */
const stampedIn = (ter, o) => { const { ex, ey } = extents(o.w, o.d, o.a); for (let y = o.y - ey / 2; y <= o.y + ey / 2; y += ter.cell) for (let x = o.x - ex / 2; x <= o.x + ex / 2; x += ter.cell) { const k = vertexOf(ter, x, y); if (k >= 0 && k < ter.mat.length && ter.mat[k]) return true; } return false; };
/** 站得住的地方：不在可走格、不在空洞、不在大石上、不比地板低（鏡頭那一側往下的地方不算）。 */
const standable = (ter, x, y) => { const k = vertexOf(ter, x, y); return !ter.walk[k] && ter.surf?.[k] !== SURF.FOG && !ter.mat[k] && ter.heights[k] >= -0.05; };
/** 這一區自己的植物。 */
const PLANTS = new Set(["tree", "shrub", "bramble"]);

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

export default retire("hd2d_zone_despair", {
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

  "照規格包的擺放資料放：亂石峽谷的大石壓進地形、切片岩是立牌；石牆房的矮石牆是 3D 石塊、骨質尖塔是立牌；廢墟的斷柱與拱是立牌，碎牆與台基是 3D 石塊": (t) => {
    const kinds = (sc) => { const k = {}; for (const b of placedOf(sc)) k[b.kind] = (k[b.kind] ?? 0) + 1; return k; };
    const boxesOf = (sc, room, re) => listOf(room).filter((o) => re.test(o.n)).reduce((a, o) => a + boxesIn(sc.structures, o).length, 0);
    const canyon = sceneryOf("room.spec_0130").sc, ck = kinds(canyon);
    t.ok(canyon.terrain.mat.reduce((a, v) => a + v, 0) > 500 && ck.shard >= 4, `0130 亂石峽谷：大石頂點 ${canyon.terrain.mat.reduce((a, v) => a + v, 0)}、${JSON.stringify(ck)}`);
    t.ok(!placedOf(canyon).some((b) => b.kind === "rock" && b.size.w > 3), "0130：沒有寬 > 3 的岩石立牌（大的壓進地形）");
    const walled = sceneryOf("room.spec_0137").sc, wk = kinds(walled), walls = boxesOf(walled, "room.spec_0137", /^Stone_Wall/);
    t.ok(walls >= 20 && wk.spire >= 2 && !wk.lowWall, `0137 石牆房：矮石牆的石塊 ${walls}、${JSON.stringify(wk)}`);
    const ruins = sceneryOf("room.spec_0140").sc, rk = kinds(ruins);
    const rw = boxesOf(ruins, "room.spec_0140", /^(Broken_Wall|Broken_Entrance)/), pl = boxesOf(ruins, "room.spec_0140", /^Base_Broken/);
    t.ok(rk.column >= 10 && rk.arch >= 10 && rw >= 40 && pl >= 6 && !rk.ruinWall && !rk.plinth, `0140 廢墟 ${JSON.stringify(rk)}、碎牆石塊 ${rw}、台基石塊 ${pl}`);
    t.ok(placedOf(ruins).every((b) => b.lean === ruins.trees[0].lean), "擺放的立牌跟補滿的同一個後仰（決定 17）");
  },

  "3D 石塊（構件）不擋路也不擋角色：不壓在可走格上、頂端不超過視線上限、鏡頭那一側頂端在地板以下；每間房 ≤ 1500 塊": (t) => {
    for (const room of ["room.spec_0137", "room.spec_0140", "room.spec_0141", "room.spec_0152", BOSS_ROOM]) {
      const { sc } = sceneryOf(room), ter = sc.terrain, bad = [];
      sc.structures ??= [];
      t.ok(sc.structures.length > 20 && sc.structures.length <= 1500, `${room}：${sc.structures.length} 塊`);
      for (const s of sc.structures) {
        const k = vertexOf(ter, s.x, s.y);
        if (ter.walk[k]) bad.push(`(${s.x.toFixed(1)}, ${s.y.toFixed(1)}) 在可走格上`);
        else if (s.z1 > ter.cap[k] + 0.05) bad.push(`(${s.x.toFixed(1)}, ${s.y.toFixed(1)}) 頂 ${s.z1.toFixed(2)} > 視線上限 ${ter.cap[k].toFixed(2)}`);
        else if (!ter.rise[k] && s.z1 > -0.1) bad.push(`(${s.x.toFixed(1)}, ${s.y.toFixed(1)}) 鏡頭那一側頂 ${s.z1.toFixed(2)}`);
      }
      t.ok(!bad.length, `${room}：${bad.length} 塊\n    ${bad.slice(0, 6).join("\n    ")}`);
    }
  },

  "靠地板的擋路物件（土坡上、離地板 1.5 單位以內，導航網格為它挖了洞；南緣不在鏡頭那一側）都畫出來（立牌、3D 石塊或壓進地形的大石）：台基、碎地板、斷口、骨質結構、大石、牆": (t) => {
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
        if (!drawnNear(props, o) && !boxesIn(sc.structures, o).length && !stampedIn(ter, o)) miss.push(`${room}：${o.n} @(${o.x}, ${o.y})`);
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

  "鏡頭那一側的架子塞滿頂端接近地板的粗岩、切片岩與灰枯樹（決定 25；往下的崖多的 0135、0140、首領房：地板南緣往南 2.5–6 單位有架子的欄六成以上，頂端 −0.9～−0.05）": (t) => {
    for (const room of ["room.spec_0135", "room.spec_0140", BOSS_ROOM]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      let cols = 0, filled = 0;
      for (let c = 0; c < ter.cols; c += 4) {
        let edge = -1;
        for (let r = ter.rows - 1; r >= 0; r--) if (ter.walk[r * ter.cols + c]) { edge = r; break; }
        if (edge < 0) continue;
        const ks = [];
        for (let r = edge + 1; r < Math.min(ter.rows, edge + 13); r++) { const k = r * ter.cols + c; if (ter.surf[k] === SURF.SHELF && ter.dist[k] >= 2.5) ks.push(k); }
        if (ks.length < 3) continue;
        cols++;
        const x = ter.x0 + c * ter.cell, ys = ks.map((k) => ter.y0 + Math.floor(k / ter.cols) * ter.cell);
        const mass = ks.some((k) => ter.mat[k] && ter.heights[k] >= -0.9 && ter.heights[k] <= -0.05);
        const tall = sc.trees.some((b) => Math.abs(b.foot.x - x) < 1.2 && b.foot.y >= ys[0] - 0.5 && b.foot.y <= ys[ys.length - 1] + 0.5 && b.footH + topOf(b) >= -0.9 && b.footH + topOf(b) <= -0.05);
        if (mass || tall) filled++;
      }
      t.ok(cols >= 8 && filled / cols >= 0.6, `${room}：南邊架子 ${filled}/${cols} 欄塞了頂端接近地板的東西`);
    }
  },

  "往下的霧是暗的灰紫；低一層的地面與架子（cliff）比台地頂（moss）暗；架子上的東西不糊（景深 pitNear ≥ 3）": (t) => {
    const theme = sceneOf("despair"), T = themeOf({ theme: "despair" });
    const mean = (kind) => { let s = 0; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const p = theme.terrainPixel(T, kind, x, y); s += p[0] + p[1] + p[2]; } return s / 4096 / 3; };
    t.ok(mean("cliff") < mean("moss") * 0.85, `低處 ${mean("cliff").toFixed(0)} 比台地頂 ${mean("moss").toFixed(0)} 暗`);
    const post = describeView(worldOf("room.spec_0130"), 1).post;
    t.ok(post.fog.color[2] >= post.fog.color[1] && post.fog.color[0] + post.fog.color[1] + post.fog.color[2] < 0.9, `霧的顏色 ${post.fog.color}`);
    for (const room of [{ specRoom: "room.0130" }, {}]) { // 光可以是房間的函式（量測地形的房間另一組）：兩組都不糊
      const L = typeof theme.light === "function" ? theme.light(room) : theme.light;
      t.ok(L.dof.pitNear >= 3, `景深 pitNear ${L.dof.pitNear}`);
    }
  },

  // ── 第六輪寂鐘原美術（量測地形的房間；手做的舊房間 room.despair_* 不變） ──

  "地板靠牆那一圈不是黑框：舊畫面地面圖的「牆外色」（主題 floor，近黑）在量測地形換成灰燼色，原本就亮的路面不動": (t) => {
    const m = sceneOf("despair").measured, T = themeOf({ theme: "despair" });
    const rgb = (c) => (Array.isArray(c) ? c.map(Math.round) : [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))); // themeOf 的顏色是 [r, g, b]
    const pack = ([r, g, b]) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0, unpack = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255];
    const L = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b, ash = L(rgb(T.dirt[0]));
    for (const c of T.floor.slice(1)) {
      const out = unpack(m.floorPixel(pack(rgb(c))));
      t.ok(L(out) >= ash * 0.9, `${c} → rgb(${out}) 亮度 ${L(out).toFixed(0)}（路面最暗 ${ash.toFixed(0)}）`);
    }
    for (const c of T.dirt.slice(1)) t.eq(m.floorPixel(pack(rgb(c))), pack(rgb(c)), `${c}（路面）不動`);
  },

  "量測地形的樣子是寂鐘原自己的（three_measured.js 的 measured 選項）：45° 的坡也貼崖面、四種頂點各用 m- 開頭的圖樣（舊房間的 relief 用的 moss、rock、cliff 不動）；岩塊頂 > 灰燼地 > 空洞、灰燼地比舊的低處亮（不是一片黑）、空洞還是暗的；地板的明暗低對比但看得出石板": (t) => {
    const sc = sceneOf("despair"), m = sc.measured, T = themeOf({ theme: "despair" });
    t.ok(m.faceNy > Math.SQRT1_2, `faceNy ${m.faceNy}：比 45° 的法線高度分量（0.707）大`);
    for (const k of ["ground", "rock", "low", "deep"]) t.ok(m.kinds[k].startsWith("m-"), `${k} → ${m.kinds[k]}`);
    const lum = (k) => { let s = 0; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const p = sc.terrainPixel(T, k, x, y); s += p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11; } return s / 4096; };
    t.ok(lum(m.kinds.rock) > lum(m.kinds.low) && lum(m.kinds.low) > lum(m.kinds.deep), `岩塊頂 ${lum(m.kinds.rock).toFixed(0)} > 灰燼地 ${lum(m.kinds.low).toFixed(0)} > 空洞 ${lum(m.kinds.deep).toFixed(0)}`);
    t.ok(lum(m.kinds.low) > lum("cliff") + 6, `灰燼地 ${lum(m.kinds.low).toFixed(0)} 比舊的低處 ${lum("cliff").toFixed(0)} 亮`);
    t.ok(lum(m.kinds.deep) < 40 && lum(m.kinds.deep) > lum("deep") + 8, `空洞是暗底但看得出形狀（${lum(m.kinds.deep).toFixed(0)}；舊的外圍深處 ${lum("deep").toFixed(0)}）`);
    const ft = m.floorTile(), lo = Math.min(...ft.mul), hi = Math.max(...ft.mul);
    t.ok(lo >= 0.85 && hi <= 1.08 && hi - lo > 0.1, `地板的明暗低對比、看得出石板（${lo.toFixed(2)}–${hi.toFixed(2)}）`);
  },

  "霧只在量測地形的房間變：原版房間往下最多 0.6（空洞看得出形狀）；手做的舊房間照舊 0.85": (t) => {
    const fogOf = (room) => describeView(emptyRoom({ room, seed: 1, encounter: "none" }), 1).post.fog;
    const old = content.all("room").map((r) => r.id).find((id) => id.startsWith("room.despair_"));
    const spec = fogOf("room.spec_0130"), legacy = fogOf(old);
    t.eq(legacy.belowMax, 0.85, `${old} 的往下的霧`);
    t.eq(JSON.stringify(legacy.color), JSON.stringify([0.13, 0.12, 0.17]), `${old} 的霧色`);
    t.ok(spec.belowMax <= 0.6 && spec.color[2] >= spec.color[1], `量測房間的霧 ${JSON.stringify(spec)}`);
  },

  "視覺包的樹與灌木畫成這一區的灰枯樹、枯灌木、荊棘（不是圓的葉團）；外框超過 24 單位的「樹」網格不放": (t) => {
    const p = sceneOf("despair").plants;
    t.ok(p.painter("shrub", 2, 1.3, 0) && p.painter("tree", 5, 5, 0) && p.painter("tall", 2, 5, 0), "樹與灌木走這一區的畫法");
    t.ok(p.painter("grass", 1, 0.5, 0) === null && p.painter("rock", 1, 1, 0) === null, "草與岩照預設畫法（色盤是灰粉）");
    for (const room of ["room.spec_0140", "room.spec_0141", "room.spec_0144", "room.spec_0146"]) {
      const { sc } = sceneryOf(room), lm = sc.trees.filter((b) => b.id.startsWith("lm:")), marks = visualOf(room).landmarks;
      const extent = (b) => { const [ax, ay, bx, by] = marks[Number(b.id.slice(3))].b; return Math.max(bx - ax, by - ay); };
      t.ok(lm.every((b) => extent(b) <= 24), `${room}：放了外框 ${lm.map((b) => `${b.id} ${extent(b).toFixed(0)}`).join("、")} 的地標樹`);
      t.ok(marks.some((l) => l.k === "tree" && Math.max(l.b[2] - l.b[0], l.b[3] - l.b[1]) > 24), `${room} 真的有上百單位的「樹」網格`);
    }
  },

  "石台下的灰燼地（量測地形）稀稀放灰岩、切片岩、骨刺：0144 一大片平地上有，都不在地板上、不在空洞裡、頂端不蓋進地板；手做的舊房間沒有": (t) => {
    const { sc } = sceneryOf("room.spec_0144"), ter = sc.terrain, ash = sc.trees.filter((b) => b.id.startsWith("fill:"));
    t.ok(ash.length >= 15 && ash.every((b) => ["rock", "shard", "spire"].includes(b.kind)), `0144 灰燼地上 ${ash.length} 個（${[...new Set(ash.map((b) => b.kind))]}）`);
    t.ok(ash.every((b) => { const k = vertexOf(ter, b.foot.x, b.foot.y); return !ter.walk[k] && ter.heights[k] >= -6.5; }), "不在地板上、不在空洞裡");
    t.ok(ash.every((b) => floorIntrusion(ter, b) <= INTRUDE_MAX), "頂端不蓋進地板");
    const old = content.all("room").map((r) => r.id).find((id) => id.startsWith("room.despair_"));
    t.ok(!buildScenery(worldOf(old), { atlas: createAtlas() }).trees.some((b) => b.id.startsWith("fill:")), `${old} 沒有`);
  },

  "使用者點名：植物是這一區自己的（灰枯樹、灰粉枯灌木、荊棘），不長在大石與 3D 石塊上；景物的格都是 despair| 開頭（不借別區、不用共用的岩石畫法）；台地頂與崖面的貼圖不是一排排的磚縫": (t) => {
    for (const room of ["room.spec_0130", "room.spec_0137", "room.spec_0140", "room.spec_0144", BOSS_ROOM, START_ROOM]) {
      const { atlas, sc } = sceneryOf(room), ter = sc.terrain;
      const foreign = [...sc.frames.keys()].filter((k) => !k.startsWith("despair|"));
      t.ok(!foreign.length, `${room}：不是寂鐘原的格 ${foreign.slice(0, 4).join("、")}`);
      const onRock = sc.trees.filter((b) => PLANTS.has(b.kind) && (ter.mat[vertexOf(ter, b.foot.x, b.foot.y)] || (sc.structures ?? []).some((s) => Math.hypot(s.x - b.foot.x, s.y - b.foot.y) < Math.min(s.w, s.d) / 2)));
      t.ok(!onRock.length, `${room}：長在石頭上的植物 ${onRock.slice(0, 4).map((b) => b.id).join("、")}`);
      for (const key of new Set(sc.trees.filter((b) => PLANTS.has(b.kind)).map((b) => b.frame))) { // 沒有綠色
        const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize;
        let px = 0, green = 0;
        for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
          const o = ((f.y + y) * S + f.x + x) * 4, [r, g, b, a] = page.data.subarray(o, o + 4);
          if (a < 128 || r + g + b < 3 * 40) continue;
          px++;
          if (g > r + 6 && g > b) green++;
        }
        t.ok(px > 20 && green / px < 0.02, `${key}：${px} 像素裡 ${green} 個偏綠`);
      }
    }
    const theme = sceneOf("despair"), T = themeOf({ theme: "despair" }), lum = (p) => p[0] * 0.3 + p[1] * 0.55 + p[2] * 0.15;
    // 一排裡超過一成五的像素比上下兩排都暗 15%＝一道橫的灰縫；相鄰的幾排算同一道（斜的裂縫）。砌的石、磚、石板每 8–16 像素一道（hd2d 9daec9b 的 WIP 崖面量到 4 道、大石側面 8 道）
    for (const kind of ["moss", "face", "rockface"]) {
      const px = (x, y) => lum(theme.terrainPixel(T, kind, x & 63, y & 63)), seams = [];
      let prev = false;
      for (let y = 0; y < 64; y++) {
        let dark = 0;
        for (let x = 0; x < 64; x++) if (px(x, y) < px(x, y - 1) * 0.85 && px(x, y) < px(x, y + 1) * 0.85) dark++;
        const seam = dark > 64 * 0.15;
        if (seam && !prev) seams.push(y);
        prev = seam;
      }
      t.ok(seams.length <= 1, `${kind} 的圖樣有 ${seams.length} 道橫的灰縫（${seams.join(", ")}）：看起來像磚牆`);
    }
  },

  "規格的地標：首領房北邊台地上的無舌巨鐘、起點的歪斜小鐘架、商人房的白布旗（都站得住：不在地板、空洞、大石上，不比地板低）": (t) => {
    const boss = sceneryOf(BOSS_ROOM), ter = boss.sc.terrain, at = boss.world.room.layout.arena.at;
    const bell = boss.sc.trees.filter((b) => b.kind === "greatBell");
    t.eq(bell.length, 1, "首領房一口巨鐘");
    t.ok(bell[0].foot.y < at[1] && ter.rise[vertexOf(ter, bell[0].foot.x, bell[0].foot.y)] && bell[0].footH > 0.2, `巨鐘在場地北邊的台地上（${bell[0].foot.x.toFixed(1)}, ${bell[0].foot.y.toFixed(1)}；高 ${bell[0].footH.toFixed(2)}；場地中心 ${at}）`);
    const start = sceneryOf(START_ROOM).sc, frame = start.trees.filter((b) => b.kind === "bellFrame");
    t.ok(frame.length === 1 && standable(start.terrain, frame[0].foot.x, frame[0].foot.y), `${START_ROOM} 一座小鐘架站得住`);
    for (const room of zone.params.roomPools.merchant) {
      const sc = sceneryOf(room).sc, flags = sc.trees.filter((b) => b.kind === "banner");
      t.ok(flags.length >= 1 && flags.every((b) => standable(sc.terrain, b.foot.x, b.foot.y)), `${room} 有白布旗、站得住（${flags.map((b) => `(${b.foot.x.toFixed(1)}, ${b.foot.y.toFixed(1)}) 高 ${b.footH.toFixed(2)}`).join("、")}）`);
    }
  },

  "首領（裂冠地龍）在首領房畫得出來（首領是立牌、景物是寂鐘原的），首領前廳也是": (t) => {
    const boss = zone.params.encounters.boss.boss;
    const w = bossArena(boss, { room: BOSS_ROOM, seed: 4144, scale: { hp: 1, damage: 0 } });
    bossReady(w, boss);
    t.ok(w.entities.some((e) => e.alive && e.contentId === boss), `${boss} 出場了`);
    const d = describeView(w, 3);
    t.ok(d.billboards.some((b) => b.frame.startsWith(`${boss}|`)), `${boss} 要是立牌`);
    t.ok(d.scenery.trees.some((b) => b.kind === "greatBell"), "首領房有巨鐘");
    const da = describeView(worldOf(ANTE), 2);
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
      const d = describeView(emptyRoom({ room: id, seed: 1, encounter: "none" }), 2);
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
});
