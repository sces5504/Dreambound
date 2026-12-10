// HD-2D 樞光庭（Zone_Primus，區域檔名 pivotlight，主題 "pivotlight"）的場景（issue #45；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/R8_PIVOTLIGHT.md（2026-12-09 重做）、E6_PIVOTLIGHT.md（舊做法））（各項見下面的規則與細節）。
// 紅燈時：訊息寫哪一間房、哪一個立牌。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「tests/hd2d_zone_pivotlight.test.mjs」。

import { describeLights } from "../src/render/hd2d/lights.js";
import { extents } from "../src/render/hd2d/placed.js";
import PLACEMENTS from "../src/content/scene_placements/pivotlight.js";
import SURFACES from "../src/content/scene_surfaces/pivotlight.js";
import { SURF } from "../src/render/hd2d/surface_field.js";
import { sharedContent, emptyRoom, bossArena, bossReady } from "./arena.mjs";
import { vertexAt as vertexOf } from "../src/render/hd2d/relief_kit.js";
import { zoneRuleTests, describeView, zoneScenery } from "./hd2d_zone_rules.mjs";
import { retire } from "./hd2d_retired.mjs";
import { visualOf } from "../src/render/hd2d/visual_data.js";
import { shapeOf, paintPlant } from "../src/render/hd2d/plant_sprites.js";
import { ZONE_SCENES } from "../src/render/zone_packs/index.js";
import { themeOf } from "../src/render/ground.js";
import { vertexNormals } from "../src/render/hd2d/three_measured.js";

const content = sharedContent();
const zone = content.get("zone.pivotlight");
const START = zone.params.roomPools.start[0], PORCH = zone.params.roomPools.combat[0], BOSS = zone.params.roomPools.boss[0];

const worldOf = (room, seed = 4145) => emptyRoom({ room, seed, encounter: "none" });
const sceneryOf = (room, seed = 4145) => zoneScenery(room, seed);
const placedOf = (sc) => sc.trees.filter((b) => b.id.startsWith("prop:"));

export default retire("hd2d_zone_pivotlight", {
  "樞光庭沒有陽光的光柱（1.10 照陽光光池放的斜光在星空般的樞光庭是一條灰色半透明的帶子；只關新畫面，舊畫面照舊；審查修正 R9 #11，0057）": (t) => {
    for (const room of ["room.spec_0057", "room.spec_0054", "room.spec_0055"]) {
      const d = describeView(emptyRoom({ room, seed: 4100, encounter: "none" }), 1);
      t.eq(d.ambient.rays.length, 0, `${room} 沒有光柱`);
      t.ok(d.ambient.fireflies.length > 0, `${room} 的螢火蟲照舊`);
    }
  },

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
    t.ok([...start.trees, ...porch.trees].every((b) => /^(pivot|land\|pivotlight|plant\|pivotlight)\|/.test(b.frame)), "都是樞光庭自己的格（land|＝房間的碰撞障礙，舊畫面主題的畫法）");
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
    const fogLook = describeView(worldOf(START), 1).post.fog;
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
    // 量測地形：視覺包的地標疊在石台上會高一點（上限 1.2）
    for (const b of ring) { const k = vertexOf(ter, b.foot.x, b.foot.y); t.ok(ter.mat[k] && ter.rise[k] && b.footH > 0.2 && b.footH < (ter.measured ? 1.2 : 1), `${b.id} 站在石台上（腳底高 ${b.footH.toFixed(2)}）`); }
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
    for (const b of along) { const k = vertexOf(ter, b.foot.x, b.foot.y); t.ok(!ter.walk[k] && ter.surf?.[k] !== SURF.FOG && Math.abs(b.footH) < 0.1, `${b.id} 站在平台邊上（腳底高 ${b.footH.toFixed(2)}）`); }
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
    const d = describeView(w, 3);
    t.ok(d.billboards.some((b) => b.frame.startsWith("enemy.trioath|")), "三誓斷界者是立牌");
    t.ok(d.scenery.trees.some((b) => b.kind === "ringStone"), "首領房有開口環");
  },

  "手做的舊樞光庭房間（沒有原版可走格）畫得出來、不會出錯": (t) => {
    for (const id of ["room.pivot_gate", "room.pivot_porch", "room.pivot_ring"]) {
      const d = describeView(emptyRoom({ room: id, seed: 1, encounter: "none" }), 2);
      t.ok(d && d.scenery, id);
    }
  },

  "同一個畫風：每一格景物的外緣是深色外框（虛空的碎塊也是）、不是亮的純色": (t) => {
    const bad = [];
    for (const room of [START, PORCH, BOSS]) {
      const { atlas, sc } = sceneryOf(room);
      const vis = visualOf(room);
      for (const key of sc.frames.keys()) {
        const [kind, , proto, ws, hs] = key.split("|"), P = kind === "plant" && vis ? vis.protoOf(proto) : null;
        if (P && ["grass", "flower"].includes(shapeOf(P.family, Math.max(P.w, P.d) * +ws, P.h * +hs))) continue; // 草的葉片一像素寬、刻意不加外框（同舊畫面的地面草叢；plant_sprites.js THIN）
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

  // ── 第六輪樞光庭美術（量測地形的三間房；舊的手做房間 pivot_* 不變） ──

  "舊房間用的地形圖樣一個像素都沒變（moss、rock、face、rockface、cliff、deep 的雜湊釘在第六輪之前）；量測地形用自己的 m- 圖樣": (t) => {
    const sc = ZONE_SCENES.pivotlight, T = themeOf({ theme: "pivotlight" });
    const PINNED = { moss: 3129620705, rock: 3742955968, face: 1019316992, rockface: 209835759, cliff: 791288003, deep: 2534809997 }; // d03e30c 的 terrainPixel
    for (const [k, want] of Object.entries(PINNED)) {
      let h = 2166136261;
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) for (const v of sc.terrainPixel(T, k, x, y)) { h ^= Math.round(v); h = Math.imul(h, 16777619) >>> 0; }
      t.eq(h, want, `${k} 的圖樣`);
    }
    for (const k of ["ground", "rock", "low", "deep", "face"]) t.ok(sc.measured.kinds[k].startsWith("m-"), `${k} → ${sc.measured.kinds[k]}`);
  },

  "量測地形的圖樣不是方格紙、沒有黑線：岩塊頂面是不規則的切石板（縫是暗一階的石色）、45° 的坡貼切石層、虛空的底有星點；岩塊 > 地面 > 低處 > 虛空": (t) => {
    const sc = ZONE_SCENES.pivotlight, m = sc.measured, T = themeOf({ theme: "pivotlight" });
    t.ok(m.faceNy > Math.SQRT1_2, `faceNy ${m.faceNy}：比 45° 的法線高度分量（0.707）大`);
    const px = (k) => { const out = []; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) out.push(sc.terrainPixel(T, k, x, y)); return out; };
    const lumOf = (p) => p[0] * 0.3 + p[1] * 0.55 + p[2] * 0.15, avg = (k) => px(k).reduce((a, p) => a + lumOf(p), 0) / 4096;
    for (const k of [m.kinds.rock, m.kinds.ground, m.kinds.face]) {
      const darkest = Math.min(...px(k).map(lumOf));
      t.ok(darkest >= 30, `${k} 最暗的像素 ${darkest.toFixed(1)}：縫不是近黑的線（舊的方形石板縫是 ${lumOf([18, 21, 40]).toFixed(1)}）`);
    }
    // 不是方格：舊的 moss 每 16 像素一整排縫（同一排 64 個像素全是縫色）；m-rock 沒有一整排或一整欄同色
    const rock = px(m.kinds.rock), sameRow = (y) => rock.slice(y * 64, y * 64 + 64).every((p) => p.join() === rock[y * 64].join()), sameCol = (x) => [...Array(64).keys()].every((y) => rock[y * 64 + x].join() === rock[x].join());
    t.ok(![...Array(64).keys()].some((i) => sameRow(i) || sameCol(i)), "岩塊頂面沒有整排、整欄的直縫（不是方格）");
    const stars = px(m.kinds.deep).filter((p) => lumOf(p) > 90).length;
    t.ok(stars >= 10 && stars < 120, `虛空的底的星點 ${stars} 個`);
    t.ok(avg(m.kinds.rock) > avg(m.kinds.ground) && avg(m.kinds.ground) > avg(m.kinds.low) && avg(m.kinds.low) > avg(m.kinds.deep), "岩塊 > 地面 > 低處 > 虛空");
  },

  "量測地形的岩坡貼得到切石層：門廊東邊的岩丘（地板旁邊最陡 45°）兩成以上的頂點陡到貼切石層，預設的門檻（約 52°）比現在少": (t) => {
    const ter = sceneryOf(PORCH).sc.terrain, n = vertexNormals(ter.heights, ter.cols, ter.rows, ter.cell), faceNy = ZONE_SCENES.pivotlight.measured.faceNy;
    let slope = 0, now = 0, before = 0;
    for (let i = 0; i < ter.heights.length; i++) {
      if (ter.walk[i] || ter.dist[i] < 0.6 || ter.dist[i] > 4 || ter.heights[i] < 1) continue;
      slope++;
      if (n[i * 3 + 1] < faceNy) now++;
      if (n[i * 3 + 1] < 0.62) before++; // three_measured.js 的預設 FACE_NY
    }
    t.ok(ter.measured && slope > 150 && now / slope > 0.2 && now > before * 1.5, `門廊的岩坡 ${slope} 個頂點：貼切石層 ${now}（預設的門檻 ${before}）`);
  },

  "門廊視覺包的植物照位置放、畫成樞光庭的樣子：樹與灌木走色盤的 painter（切石柱幹＋多面晶冠、多面石叢），不是森林的圓樹冠；外框超過 24 單位的地標「樹」不放": (t) => {
    const { sc } = sceneryOf(PORCH), pal = ZONE_SCENES.pivotlight.plants;
    const measured = sc.trees.filter((b) => /^(m|mf|lm):/.test(b.id));
    t.ok(measured.filter((b) => b.kind === "shrub").length >= 300 && measured.filter((b) => b.kind === "tree").length >= 50, `門廊的量測植物：灌木 ${measured.filter((b) => b.kind === "shrub").length}、樹 ${measured.filter((b) => b.kind === "tree").length}`);
    const { painter, ...noPainter } = pal;
    for (const [fam, w, h] of [["unclassified", 1.4, 2.5], ["unclassified", 1.1, 0.7], ["tree", 5, 4.7], ["tree", 4.2, 9]]) {
      const kind = shapeOf(fam, w, h), own = painter(kind, w, h, 3, pal), a = paintPlant(fam, w, h, 3, pal).buf, b = paintPlant(fam, w, h, 3, noPainter).buf;
      t.ok(own && a.data.join() !== b.data.join(), `${fam} ${w}×${h}（${kind}）用樞光庭的畫法`);
      t.ok(a.w <= Math.round(w * 16) + 2 && a.h <= Math.round(h * 16) + 2, `${fam} ${w}×${h} 畫在量到的大小以內（${a.w}×${a.h}）`);
    }
    t.eq(painter("grass", 0.3, 0.5, 1, pal), null, "草照預設的畫法（一像素寬的葉片）");
    const marks = visualOf(PORCH).landmarks, extent = (b) => { const [ax, ay, bx, by] = marks[Number(b.id.slice(3))].b; return Math.max(bx - ax, by - ay); };
    const lm = sc.trees.filter((b) => b.id.startsWith("lm:"));
    t.ok(lm.every((b) => extent(b) <= 24), `放了外框 ${lm.map((b) => `${b.id} ${extent(b).toFixed(0)}`).join("、")} 的地標樹`);
    t.ok(marks.some((l) => l.k === "tree" && Math.max(l.b[2] - l.b[0], l.b[3] - l.b[1]) > 24), "門廊真的有上百單位的「樹」網格");
  },

  "量測的首領房：虛空裡照舊有幾根方石柱（壓進地形、鏡頭那一側頂端在地板以下、空隙看得出來），柱子不跨兩座島（終局島的地板跟場地差一百單位，跨過去會變成一道牆）": (t) => {
    const { sc } = sceneryOf(BOSS), ter = sc.terrain;
    t.ok(ter.measured && !ter.fieldFits, "首領房是量測地形、地板是網格的島");
    const navAt = (x, y) => ter.navRef[vertexOf(ter, x, y)];
    const marks = visualOf(BOSS).landmarks.filter(({ f, k, b: [ax, ay, bx, by, lo, hi] }) => !f && ["rock", "wall", "floor", "structure"].includes(k) && Math.max(bx - ax, by - ay) <= 24
      && hi >= navAt((ax + bx) / 2, (ay + by) / 2) - 14 && lo <= navAt((ax + bx) / 2, (ay + by) / 2) + 12); // 同 measured_terrain.js 真的會壓進地形的地標
    const inMark = (x, y) => marks.some(({ b: [ax, ay, bx, by] }) => x >= ax - 0.5 && x <= bx + 0.5 && y >= ay - 0.5 && y <= by + 0.5);
    let voidN = 0, spire = 0, bad = 0, high = [];
    for (let k = 0; k < ter.dist.length; k++) {
      if (ter.walk[k] || ter.dist[k] < 5.5 || ter.dist[k] > 14) continue;
      voidN++;
      if (ter.mat[k]) { spire++; if (!ter.rise[k] && ter.heights[k] > -0.2) bad++; }
      if (ter.heights[k] > 1.6) { const x = ter.x0 + (k % ter.cols) * ter.cell, y = ter.y0 + Math.floor(k / ter.cols) * ter.cell; if (!inMark(x, y)) high.push(`(${x}, ${y}) ${ter.heights[k].toFixed(1)}`); } // 視覺包自己壓進來的地標（終局島西北角那一塊）不算
    }
    t.ok(spire > 300, `虛空裡的方石柱 ${spire} 個頂點`);
    t.ok(spire / voidN < 0.3, `空隙看得出來：方石柱 ${spire}／虛空 ${voidN}`);
    t.eq(bad, 0, "鏡頭那一側的方石柱頂端在地板以下");
    t.ok(!high.length, `虛空裡沒有高過地板 1.6 的東西（跨島的柱子）：${high.slice(0, 5).join("、")}`);
    for (const room of [START, PORCH]) { // 起點房、門廊視覺包量到了真的地面：不加方石柱（只有視覺包的岩塊與擺放資料的大石）
      const base = sceneryOf(room).sc.terrain;
      t.ok(base.measured, `${room} 是量測地形`);
    }
  },

  "霧照房間給：手做的舊房間照舊（0.85、暗靛）；量測的起點房、門廊往下最多 0.6（南邊往下的岩塊看得到）；首領房的虛空維持暗靛、0.75": (t) => {
    const fogOf = (room) => describeView(emptyRoom({ room, seed: 1, encounter: "none" }), 1).post.fog;
    const old = fogOf("room.pivot_gate"), start = fogOf(START), boss = fogOf(BOSS);
    t.eq(old.belowMax, 0.85, "舊房間的往下的霧");
    t.eq(JSON.stringify(old.color), JSON.stringify([0.08, 0.09, 0.2]), "舊房間的霧色");
    t.ok(start.belowMax <= 0.6 && start.color[2] > start.color[0], `起點房的霧 ${JSON.stringify(start)}`);
    t.ok(boss.belowMax > start.belowMax && boss.belowMax < old.belowMax && boss.color[2] < 0.25, `首領房的霧 ${JSON.stringify(boss)}`);
  },
});
