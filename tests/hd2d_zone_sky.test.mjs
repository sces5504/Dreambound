// HD-2D 風桅群島（Zone_Sky，區域檔名 windmast，主題 "sky"）的場景（issue #43；做法 docs/hd2d/D1_ZONE_RECIPE.md；重做 docs/hd2d/R6_WINDMAST.md，舊做法 E4_WINDMAST.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs）：每間房建得出景物、不站在可走格上、鏡頭那一側沒有冒出來的東西、角色不被蓋住、視線不被擋；
//   2. 地形照補充包的逐邊分類（#60＋#63）：「基準面」的往下的崖＝低一層的島台（往下，basePlane "down"）、往上的牆＝明顯高、沒支撐的邊＝雲海的空隙（往下到霧裡、只有深處的雲）、
//      鏡頭那一側的架子塞滿頂端接近地板的岩塊與風剪松；大岩（Cliff_Formation、Rock_00x）壓進地形；
//   3. 使用者點名的兩件事：樹不長在石頭／磚牆上（土坡頂是草皮、不是石板的格子）、樹是這一區自己的（風剪松，青藍的針葉，不是別區的樹）；
//   4. 照擺放資料放：拱廊石柱整根（碰撞器只剩上面幾節的也畫）、浮在半空的碎石不畫、擋路的球＝星石、貼地的高柱＝風蝕立石；
//   5. 規格的地標：首領房外圍一圈斷桅（站得住的地方）、起點房的風旗與風燈；首領（暮織者）畫得出來；舊房間不會出錯；
//   6. 同一個畫風：每一格景物（雲除外）都有深色外框、不是亮的純色。
// 紅燈時：訊息寫哪一間房、哪一個立牌。測試的接縫＝buildScenery(world) 回傳的地形陣列（heights、surf、mat、walk、dist）與立牌、場景描述（同 #63 的測試）。

import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { describeLights } from "../src/render/hd2d/lights.js";
import { sharedContent, emptyRoom, bossArena, advance, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { extents } from "../src/render/hd2d/placed.js";
import { SURF } from "../src/render/hd2d/surface_field.js";
import { themeOf } from "../src/render/ground.js";
import { SKY_SCENE } from "../src/render/zone_packs/zone_sky_scene.js";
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
const cache = new Map();
const sceneryOf = (room, seed = 4143) => {
  const key = `${room}|${seed}`;
  if (!cache.has(key)) { const atlas = createAtlas(), world = worldOf(room, seed); cache.set(key, { atlas, world, sc: buildScenery(world, { atlas }) }); }
  return cache.get(key);
};
/** 照擺放資料放的立牌（補滿的是 tree:／cloud:…）。 */
const placedOf = (sc) => sc.trees.filter((b) => b.id.startsWith("prop:"));
/** 立牌頂端的高度（腳底＋後仰之後的高度）。 */
const topOf = (b) => b.footH + b.size.h * b.anchor.y * Math.cos((b.lean * Math.PI) / 180);
const PLANTS = new Set(["tree", "grass", "shrub"]);

export default {
  ...zoneRuleTests("zone.windmast", { minBillboards: 4 }), // 0075、0084 是雲海裡的小島：四周都是空隙，能種東西的地很少

  "地形照補充包：基準面的往下的崖＝低一層的島台（0060、起點 0086：北、東、西離地板 2–3 單位的頂點八成以上 ≤ −0.8）；往上的牆明顯高（0070：≥ 1.6）": (t) => {
    for (const room of ["room.spec_0060", START_ROOM]) {
      const ter = sceneryOf(room).sc.terrain;
      let n = 0, low = 0;
      for (let k = 0; k < ter.dist.length; k++) if (ter.rise[k] && !ter.walk[k] && ter.dist[k] >= 2 && ter.dist[k] <= 3) { n++; if (ter.heights[k] <= -0.8) low++; }
      t.ok(n > 40 && low / n >= 0.8, `${room}：北、東、西 ${low}/${n} 是低一層的島台`);
    }
    const ter = sceneryOf("room.spec_0070").sc.terrain;
    let n = 0, hi = 0;
    for (let k = 0; k < ter.dist.length; k++) if (ter.surf[k] === SURF.UP && ter.dist[k] >= 2 && ter.dist[k] <= 3 && ter.cap[k] >= 2) { n++; if (ter.heights[k] >= 1.6) hi++; }
    t.ok(n > 40 && hi / n >= 0.8, `room.spec_0070：往上的牆 ${hi}/${n} ≥ 1.6`);
  },

  "沒支撐的邊＝雲海的空隙（0076、0075、首領房）：往下到霧裡（離地板 3 單位外 ≤ −2），空隙裡只有雲、雲的頂端在地板 1.5 以下（空隙看得出來）": (t) => {
    for (const room of ["room.spec_0076", "room.spec_0075", BOSS_ROOM]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      let n = 0, deep = 0;
      for (let k = 0; k < ter.dist.length; k++) if (ter.surf[k] === SURF.FOG && ter.dist[k] >= 3 && ter.dist[k] <= 8) { n++; if (ter.heights[k] <= -2) deep++; }
      t.ok(n > 100 && deep / n >= 0.9, `${room}：空隙 ${deep}/${n} 往下到霧裡`);
      const inGap = sc.trees.filter((b) => ter.surf[vertexOf(ter, b.foot.x, b.foot.y)] === SURF.FOG);
      const bad = inGap.filter((b) => b.kind !== "cloud" || topOf(b) > -1.5);
      t.ok(!bad.length, `${room}：空隙裡不是深處的雲 ${bad.slice(0, 4).map((b) => `${b.id}(${b.kind}, 頂 ${topOf(b).toFixed(2)})`).join("、")}`);
      t.ok(inGap.length >= 4, `${room}：空隙裡的雲 ${inGap.length} 朵`);
    }
  },

  "鏡頭那一側的架子塞滿頂端接近地板的岩塊與風剪松（0065、0068、0063：地板南緣往南 2.5–6 單位有架子的欄六成以上，頂端 −0.9～−0.05）": (t) => {
    for (const room of ["room.spec_0065", "room.spec_0068", "room.spec_0063"]) { // 首領房的南邊大半是雲海的空隙（沒支撐的邊），架子很窄
      const { sc } = sceneryOf(room), ter = sc.terrain;
      let cols = 0, filled = 0;
      for (let c = 0; c < ter.cols; c += 4) {
        let edge = -1;
        for (let r = ter.rows - 1; r >= 0; r--) if (ter.walk[r * ter.cols + c]) { edge = r; break; }
        if (edge < 0) continue;
        const ks = [];
        for (let r = edge + 1; r < Math.min(ter.rows, edge + 13); r++) { const k = r * ter.cols + c; if (ter.surf[k] === SURF.SHELF && ter.dist[k] >= 2.5) ks.push(k); } // 地板南緣往南 2.5–6 單位
        if (ks.length < 3) continue;
        cols++;
        const x = ter.x0 + c * ter.cell, ys = ks.map((k) => ter.y0 + Math.floor(k / ter.cols) * ter.cell);
        const mass = ks.some((k) => ter.mat[k] && ter.heights[k] >= -0.9 && ter.heights[k] <= -0.05);
        const tree = sc.trees.some((b) => Math.abs(b.foot.x - x) < 1.2 && b.foot.y >= ys[0] - 0.5 && b.foot.y <= ys[ys.length - 1] + 0.5 && topOf(b) >= -0.9 && topOf(b) <= -0.05);
        if (mass || tree) filled++;
      }
      t.ok(cols >= 4 && filled / cols >= 0.6, `${room}：南邊架子 ${filled}/${cols} 欄塞了頂端接近地板的東西`);
    }
  },

  "大岩壓進地形（0064、0065：Rock_009、Cliff_Formation 是地形的 mat），沒有寬 > 3 的岩石立牌": (t) => {
    for (const room of ["room.spec_0064", "room.spec_0065"]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      const mats = ter.mat.reduce((a, v) => a + v, 0);
      t.ok(mats > 60, `${room}：大岩的頂點 ${mats}`);
      const wide = sc.trees.filter((b) => b.kind === "rock" && b.size.w > 3);
      t.ok(!wide.length, `${room}：寬的岩石立牌 ${wide.map((b) => `${b.id} ${b.size.w.toFixed(1)}`).join("、")}`);
    }
  },

  "使用者點名：樹不長在石頭與磚牆上——植物的腳底不在大岩（mat）上，土坡頂的貼圖不是石板的格子（沒有一排排整齊的灰縫）": (t) => {
    for (const room of ["room.spec_0065", "room.spec_0070", "room.spec_0060", "room.spec_0079", BOSS_ROOM]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      const onRock = sc.trees.filter((b) => PLANTS.has(b.kind) && ter.mat[vertexOf(ter, b.foot.x, b.foot.y)]);
      t.ok(!onRock.length, `${room}：長在大岩上的植物 ${onRock.slice(0, 4).map((b) => b.id).join("、")}`);
    }
    // 土坡頂（moss）的 64×64 圖樣：舊的做法每 8 像素一排灰縫（石板，hd2d 83b85fe 的圖樣量到 6 排）；一排裡超過一成五的像素比上下兩排都暗 15% 以上＝灰縫
    const T = themeOf({ theme: "sky" }), lum = (p) => p[0] * 0.3 + p[1] * 0.55 + p[2] * 0.15;
    const px = (x, y) => lum(SKY_SCENE.terrainPixel(T, "moss", x & 63, y & 63));
    const seams = [];
    for (let y = 0; y < 64; y++) {
      let dark = 0;
      for (let x = 0; x < 64; x++) if (px(x, y) < px(x, y - 1) * 0.85 && px(x, y) < px(x, y + 1) * 0.85) dark++;
      if (dark > 64 * 0.15) seams.push(y);
    }
    t.ok(seams.length <= 1, `土坡頂的圖樣有 ${seams.length} 排灰縫（${seams.join(", ")}）：看起來像磚牆`);
  },

  "使用者點名：樹是這一區自己的——補滿的樹都是風剪松（sky|pine|），針葉是青藍（綠 ≥ 紅、藍 ≥ 紅），不是暮穗林的樹": (t) => {
    let pines = 0;
    for (const room of ["room.spec_0065", "room.spec_0060", "room.spec_0070", BOSS_ROOM]) {
      const { atlas, sc } = sceneryOf(room);
      const trees = sc.trees.filter((b) => b.kind === "tree");
      t.ok(trees.every((b) => b.frame.startsWith("sky|pine|")), `${room}：不是風剪松的樹 ${trees.filter((b) => !b.frame.startsWith("sky|pine|")).map((b) => b.frame).slice(0, 3).join("、")}`);
      pines += trees.length;
      for (const key of new Set(trees.map((b) => b.frame))) {
        const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize;
        let leaf = 0, warm = 0;
        for (let y = 0; y < f.h * 0.6; y++) for (let x = 0; x < f.w; x++) {
          const o = ((f.y + y) * S + f.x + x) * 4, [r, g, b, a] = page.data.subarray(o, o + 4);
          if (a < 128 || r + g + b < 3 * 50 || g < r) continue; // 只看針葉（亮一點、偏綠的）
          leaf++;
          if (b < r) warm++;
        }
        t.ok(leaf > 40 && warm / leaf < 0.05, `${key}：針葉 ${leaf} 像素、偏暖 ${warm}`);
      }
    }
    t.ok(pines >= 30, `四間房的風剪松 ${pines} 棵`);
  },

  "照擺放資料放：拱廊石柱整根（0070：碰撞器只剩上面幾節的位置也有柱子，一根一個立牌）；浮在半空的碎石不畫": (t) => {
    const list = PLACEMENTS["0070"].filter((o) => /Column_Arch|cath_pillar/.test(o.n));
    const spots = [];
    for (const o of list) if (!spots.some((s) => Math.hypot(s.x - o.x, s.y - o.y) < 1)) spots.push(o);
    const { sc } = sceneryOf("room.spec_0070"), ter = sc.terrain;
    const cols = placedOf(sc).filter((b) => b.kind === "column");
    const reachable = spots.filter((o) => !ter.walk[vertexOf(ter, o.x, o.y)] && ter.dist[vertexOf(ter, o.x, o.y)] < 6 && ter.rise[vertexOf(ter, o.x, o.y)]);
    t.ok(reachable.length >= 4, `0070 地板附近的柱子位置 ${reachable.length}`);
    for (const o of reachable) t.ok(cols.some((b) => Math.hypot(b.foot.x - o.x, b.foot.y - o.y) < 1.2), `0070：(${o.x}, ${o.y}) 的柱子沒畫（底 ${o.b}）`);
    t.ok(cols.some((b) => b.size.h > 4.2), "有一根整根的高柱");
    for (const room of ["room.spec_0065", "room.spec_0066", "room.spec_0082"]) {
      const floating = PLACEMENTS[room.slice(10)].filter((o) => /^rock_001/.test(o.n) && o.b > 1.5);
      const props = placedOf(sceneryOf(room).sc);
      for (const o of floating) {
        const hit = props.find((b) => Math.hypot(b.foot.x - o.x, b.foot.y - o.y) < 0.6 || Math.hypot(b.foot.x - o.x, b.foot.y - (o.y + extents(o.w, o.d, o.a).ey / 2)) < 0.6);
        t.ok(!hit, `${room}：浮空的 ${o.n}（底 ${o.b}）被畫成 ${hit?.id}`);
      }
    }
  },

  "擋路的球（UniverseSphere／Sphere）畫成貼地的星石：地板邊上、地板中間的小洞都有立牌": (t) => {
    let checked = 0;
    for (const [id, list] of Object.entries(PLACEMENTS)) {
      const spheres = list.filter((o) => /Sphere/.test(o.n));
      if (!spheres.length) continue;
      const { sc } = sceneryOf(`room.spec_${id}`), ter = sc.terrain;
      const orbs = sc.trees.filter((b) => b.kind === "orb");
      for (const o of spheres) {
        const k = vertexOf(ter, o.x, o.y);
        if (ter.walk[k] || ter.dist[k] > 1.4 || !ter.rise[k]) continue; // 只看挖在地板邊上、地板中間的（鏡頭那一側照規則不放高的東西）
        checked++;
        t.ok(orbs.some((b) => Math.hypot(b.foot.x - o.x, b.foot.y - o.y) < 0.05), `room.spec_${id}：${o.n} @(${o.x}, ${o.y}) 沒有畫出來`);
      }
    }
    t.ok(checked >= 30, `檢查了 ${checked} 顆`);
  },

  "往下的霧是天空的淡藍（藍 > 紅），架子上的東西不糊（景深 pitNear ≥ 3）": (t) => {
    const d = describe(worldOf("room.spec_0065"), 1);
    t.ok(d.post.fog.color[2] > d.post.fog.color[0] && d.post.fog.color[2] > 0.4, `霧的顏色 ${d.post.fog.color}`);
    t.ok(SKY_SCENE.light.dof?.pitNear >= 3, `景深 ${JSON.stringify(SKY_SCENE.light.dof)}`);
  },

  "規格的地標：首領房外圍一圈斷桅（站在地板外、不在空隙裡、不在鏡頭那一側）；起點房有短風旗與一盞發暖光的風燈": (t) => {
    const { sc } = sceneryOf(BOSS_ROOM), ter = sc.terrain;
    const masts = sc.trees.filter((b) => b.id.startsWith("prop:") && b.kind === "mast");
    t.ok(masts.length >= 6, `首領房的斷桅 ${masts.length} 根`);
    for (const b of masts) {
      const k = vertexOf(ter, b.foot.x, b.foot.y);
      t.ok(!ter.walk[k] && ter.rise[k] && ter.surf[k] !== SURF.FOG && b.footH > -0.1, `${b.id} 站得住（腳底高 ${b.footH.toFixed(2)}、surf ${ter.surf[k]}）`);
    }
    const start = sceneryOf(START_ROOM);
    const flag = start.sc.trees.filter((b) => b.kind === "flag"), lamp = start.sc.trees.filter((b) => b.kind === "lamp");
    t.eq([flag.length, lamp.length], [1, 1], `${START_ROOM} 一支風旗、一盞風燈`);
    t.ok([...flag, ...lamp].every((b) => b.footH > -0.1), "風旗與風燈站在地板外那一圈平地上");
    const sp = start.world.room.heroSpawn;
    t.ok(Math.hypot(flag[0].foot.x - sp.x, flag[0].foot.y - sp.y) < 22, `風旗離出生點 ${Math.hypot(flag[0].foot.x - sp.x, flag[0].foot.y - sp.y).toFixed(1)} 單位`);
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

  "手做的舊風桅群島房間（沒有原版可走格、沒有補充包資料）畫得出來、不會出錯": (t) => {
    const ids = content.all("room").map((r) => r.id).filter((id) => id.startsWith("room.sky_"));
    t.ok(ids.length >= 5, `舊房間 ${ids.length} 間`);
    for (const id of ids) {
      const d = describe(emptyRoom({ room: id, seed: 1, encounter: "none" }), 2);
      t.ok(d && d.scenery, `${id}`);
    }
  },

  "同一個畫風：每一格景物的外緣是深色外框（雲除外）、不是亮的純色": (t) => {
    const bad = [];
    for (const room of ["room.spec_0065", "room.spec_0070", BOSS_ROOM, START_ROOM, "room.spec_0079", "room.spec_0076"]) {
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
