// HD-2D 礦潮穴的場景（issue #40；做法 docs/hd2d/D1_ZONE_RECIPE.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs）：每間房建得出景物、不站在可走格上、鏡頭那一側沒有冒出來的東西、角色不被蓋住、視線不被擋；
//   2. 擺放資料的名字分對：規格包的石筍叫 Stal1–Stal9（分成 stalactite，不是 other）；
//   3. 照規格包的擺放資料放：戰鬥房有石筍、礦晶簇、岩石；青／紫／白的礦晶發冷光；掛在洞頂的鐘乳石（底部離地 > 2.5）不畫；首領房與前廳有礦架、鐵籠；
//   4. 規格的地標：首領房外圍一圈斷續的「塌陷礦井」（斷掉的支架與岩柱；南邊鏡頭那一段不放）、起點房的採掘棚、商人房的黃銅秤；
//   5. 首領（提燈探者）在首領房畫得出來、首領前廳也是；手做的舊房間（沒有原版可走格）不會出錯；
//   6. 同一個畫風：每一格景物都有深色外框、顏色不是亮的純色（跟暮穗林的樹、靛痕庭的石頭同一套畫法）；
//   7. #40 重做（#60／#63 的新做法）：深坑只在補充包有「沒支撐的邊」的房間、深坑裡不種東西；基準面的往下的崖照補充包往下（低一層的洞底）、往上的牆多的地方岩壁比地板明顯高；
//      大石壓進地形；能走的鷹架與橋是木板構件；地標不站在坑裡；補滿只用這一區自己的東西（石筍、濕石、穴菇、晶簇），折梯不畫成石階。
// 紅燈時：訊息寫哪一間房、哪一個立牌。

import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { describeLights } from "../src/render/hd2d/lights.js";
import { classify } from "../tools/hd2d/scene_placements_core.mjs";
import PLACEMENTS from "../src/content/scene_placements/darkcave.js";
import { sharedContent, emptyRoom, bossArena, bossReady, advance, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { zoneRuleTests } from "./hd2d_zone_rules.mjs";
import { SURF } from "../src/render/hd2d/surface_field.js";
import { MATS } from "../src/render/hd2d/structures.js";

const content = sharedContent();
const zone = content.get("zone.darkcave");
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
const sceneryOf = (room, seed = 4140) => { const atlas = createAtlas(); return { atlas, sc: buildScenery(emptyRoom({ room, seed, encounter: "none" }), { atlas }) }; };

export default {
  ...zoneRuleTests("zone.darkcave", { minBillboards: 5 }), // #40 重做：補充包說商人房 0123、0124、0126 幾乎整圈是「沒支撐的邊」（深坑，不種東西），只剩黃銅秤與坑邊的幾個小東西

  "擺放資料的名字：規格包的石筍 Stal1–Stal9C 分成 stalactite（不是 other）": (t) => {
    for (const name of ["Stal1", "Stal7", "Stal9C", "Stal9A"]) t.eq(classify(name), "stalactite", name);
    t.eq(classify("Stalactite_03"), "stalactite", "原本的規則照舊");
    t.eq(classify("Stall_Merchant"), "other", "不是 Stal＋數字的不算");
  },

  "照規格包的擺放資料放（room.spec_0117）：石筍、礦晶簇、岩石都有；擺放資料以外的土坡也補滿了": (t) => {
    const { sc } = sceneryOf("room.spec_0117");
    const placed = sc.trees.filter((b) => b.id.startsWith("prop:"));
    const kinds = new Set(placed.map((b) => b.kind));
    for (const k of ["stalagmite", "crystal", "rock"]) t.ok(kinds.has(k), `少了 ${k}（有：${[...kinds].join("、")}）`);
    t.ok(sc.trees.some((b) => b.id.startsWith("tree:")), "補滿的立牌");
    t.ok(placed.every((b) => b.lean === sc.trees[0].lean), "擺放的立牌跟補滿的同一個後仰（決定 17）");
  },

  "青、紫、白的礦晶發冷光（光源清單裡多了藍 > 紅的景物光）；黑曜、金屬礦晶不發光": (t) => {
    const w = emptyRoom({ room: "room.spec_0112", seed: 4140, encounter: "none" });
    const sc = buildScenery(w, { atlas: createAtlas() });
    const lit = sc.trees.filter((b) => b.light);
    t.ok(lit.length >= 5, `room.spec_0112 發光的礦晶 ${lit.length} 個`);
    t.ok(lit.every((b) => b.kind === "crystal" && /blue|purple|white/.test(b.frame)), "只有青、紫、白的礦晶發光");
    const lights = describeLights(w, { time: 1, scenery: sc }).filter((l) => l.source === "scenery");
    t.eq(lights.length, lit.length, "每個發光的礦晶一個光源");
    t.ok(lights.every((l) => l.color[2] > l.color[0]), "冷色（藍 > 紅）");
  },

  "掛在洞頂的鐘乳石（底部離地 > 2.5）不畫：起點房 room.spec_0127 那幾根的位置沒有石筍立牌": (t) => {
    const hanging = PLACEMENTS["0127"].filter((o) => o.k === "stalactite" && o.b > 2.5);
    t.ok(hanging.length >= 3, `room.spec_0127 掛在洞頂的有 ${hanging.length} 根`);
    const { sc } = sceneryOf("room.spec_0127");
    for (const o of hanging) t.ok(!sc.trees.some((b) => b.kind === "stalagmite" && b.id.startsWith("prop:") && Math.hypot(b.foot.x - o.x, b.foot.y - o.y) < 0.5), `${o.n} (${o.x}, ${o.y}) 不畫`);
  },

  "首領房與前廳：規格包的高架子畫成礦架、籠子畫成鐵籠": (t) => {
    for (const room of [BOSS_ROOM, ANTE]) {
      const kinds = new Set(sceneryOf(room).sc.trees.map((b) => b.kind));
      for (const k of ["rack", "cage"]) t.ok(kinds.has(k), `${room} 少了 ${k}（有：${[...kinds].join("、")}）`);
    }
  },

  "規格的地標：首領房外圍一圈斷續的塌陷礦井（支架與岩柱，不站在場地上）；起點房有採掘棚、商人房有黃銅秤": (t) => {
    const ring = sceneryOf(BOSS_ROOM).sc.trees.filter((b) => b.id.startsWith("shaft:"));
    t.ok(ring.length >= 10, `首領房的塌陷礦井 ${ring.length} 個`);
    t.ok(ring.some((b) => b.kind === "shoring") && ring.some((b) => b.kind === "pillar"), "支架與岩柱都有");
    const br = content.get(BOSS_ROOM).params, cy = emptyRoom({ room: BOSS_ROOM, seed: 1, encounter: "none" }).room.layout.arena.at[1], R = Math.min(br.w, br.h) * 0.4;
    t.ok(ring.every((b) => b.foot.y < cy + R * 0.75), "南邊那一段（鏡頭那一側、入口走道）沒有支架與岩柱");
    const start = zone.params.roomPools.start[0];
    const shed = sceneryOf(start).sc.trees.find((b) => b.kind === "shed");
    t.ok(shed && shed.light, `${start} 要有採掘棚（銅燈發光）`);
    for (const room of zone.params.roomPools.merchant) { // 商人站在 room.altar（src/run/session.js 的 loot.merchant）
      const scale = sceneryOf(room).sc.trees.find((b) => b.kind === "scale"), at = content.get(room).params.altar;
      t.ok(scale && Math.hypot(scale.foot.x - at.x, scale.foot.y - at.y) < 6, `${room} 要有黃銅秤、在商人旁邊的土坡上（6 單位內）`);
    }
  },

  "首領（提燈探者）在首領房畫得出來（首領是立牌、景物是礦潮穴的），首領前廳也是": (t) => {
    const boss = "enemy.lampseer";
    const w = bossArena(boss, { room: BOSS_ROOM, seed: 4140, scale: { hp: 1, damage: 0 } });
    const [ax, ay] = w.room.layout.arena.at;
    w.hero.x = ax; w.hero.y = ay + 6; // 首領房的入口在場地南邊 25 單位外：直接站到場地上
    bossReady(w, boss, { walk: 20, keepAlive: true });
    advance(w, 30, idle());
    const d = describe(w, 3);
    t.ok(d.billboards.some((b) => b.frame.startsWith(`${boss}|`)), `${boss} 要是立牌`);
    t.ok(d.scenery.trees.some((b) => b.frame.startsWith("dc|")), "首領房要是礦潮穴的景物");
    const da = describe(emptyRoom({ room: ANTE, seed: 4140, encounter: "none" }), 2);
    t.ok(da.scenery.trees.filter((b) => b.id.startsWith("prop:")).length >= 10, `首領前廳 ${ANTE} 照擺放資料放了東西`);
  },

  "手做的舊礦潮穴房間（沒有原版可走格）畫得出來、不會出錯": (t) => {
    const ids = content.all("room").filter((r) => r.params.theme === "darkcave" && !r.id.startsWith("room.spec_")).map((r) => r.id);
    for (const id of ids) {
      const d = describe(emptyRoom({ room: id, seed: 1, encounter: "none" }), 2);
      t.ok(d && d.scenery, `${id}`);
    }
  },

  "同一個畫風：礦潮穴每一格景物的外緣是深色外框、很飽和的亮色很少": (t) => {
    const bad = [];
    for (const room of ["room.spec_0117", "room.spec_0112", BOSS_ROOM, "room.spec_0127", "room.spec_0123"]) {
      const { atlas, sc } = sceneryOf(room);
      for (const key of sc.frames.keys()) {
        if (!key.startsWith("dc|")) continue;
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

  "深坑照地形補充包（#40 重做，決定 26：礦潮穴的深坑）：「沒支撐的邊」多的房間（0109、0123）有一大片往下沉的深坑、坑裡沒有立牌；補充包沒有這種邊的房間（0111、0113）沒有深坑": (t) => {
    for (const room of ["room.spec_0109", "room.spec_0123"]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      let pit = 0, deep = 0;
      for (let i = 0; i < ter.surf.length; i++) if (ter.surf[i] === SURF.FOG) { pit++; if (ter.heights[i] < -2) deep++; }
      t.ok(pit > 5000 && deep / pit > 0.9, `${room}：深坑 ${pit} 個頂點、往下 2 單位以上的 ${deep}`);
      const inPit = sc.trees.filter((b) => { const k = Math.round((b.foot.y - ter.y0) / ter.cell) * ter.cols + Math.round((b.foot.x - ter.x0) / ter.cell); return ter.surf[k] === SURF.FOG; });
      t.eq(inPit.length, 0, `${room}：深坑裡不種東西（${inPit.slice(0, 4).map((b) => b.id).join("、")}）`);
    }
    for (const room of ["room.spec_0111", "room.spec_0113"]) t.eq(sceneryOf(room).sc.terrain.surf.filter((v) => v === SURF.FOG).length, 0, `${room} 沒有沒支撐的邊：不該有深坑`);
  },

  "基準面的往下的崖照補充包往下（使用者 2026-12-10，BASE_PLANE \"down\"）：基準面多的 0114、0120 地板外 1.5–3 單位那一圈多半是低一層的洞底": (t) => {
    for (const [room, min] of [["room.spec_0114", 0.6], ["room.spec_0120", 0.5]]) {
      const ter = sceneryOf(room).sc.terrain;
      let n = 0, low = 0;
      for (let i = 0; i < ter.heights.length; i++) { if (!ter.rise[i] || ter.dist[i] < 1.5 || ter.dist[i] > 3) continue; n++; if (ter.surf[i] === SURF.FLOOR_LOW) low++; }
      t.ok(n > 100 && low / n > min, `${room}：低一層的洞底 ${low}／${n}`);
    }
  },

  "往上的牆多的首領房仍比地板明顯高（決定 24）：地板外 1.5–3 單位升高那一側的頂點，七成以上高 ≥ 1.6": (t) => {
    for (const room of [BOSS_ROOM]) {
      const ter = sceneryOf(room).sc.terrain;
      let n = 0, high = 0;
      for (let i = 0; i < ter.heights.length; i++) {
        if (!ter.rise[i] || ter.dist[i] < 1.5 || ter.dist[i] > 3 || ter.surf[i] === SURF.FOG || ter.surf[i] === SURF.FLOOR_LOW || ter.surf[i] === SURF.RIM || ter.surf[i] === SURF.FLAT) continue;
        n++;
        if (ter.heights[i] >= 1.6 || ter.heights[i] >= ter.cap[i] - 0.81) high++; // 視線上限壓到一階以下的地方除外（同 hd2d_terrain.test.mjs）
      }
      t.ok(n > 100 && high / n > 0.7, `${room}：岩壁 ${high}／${n} 個頂點高 ≥ 1.6`);
    }
  },

  "大石壓進地形（第五輪決定 27）：規格的大岩石（ShattRocks、Cliff Cave…）是地形的一部分（mat＝1、高出地面），不再是寬的立牌": (t) => {
    for (const room of ["room.spec_0117", "room.spec_0127"]) {
      const { sc } = sceneryOf(room), ter = sc.terrain;
      let rock = 0;
      for (let i = 0; i < ter.mat.length; i++) if (ter.mat[i] && ter.heights[i] > 0.5) rock++;
      t.ok(rock > 40, `${room}：大石的頂點 ${rock}`);
      const big = sc.trees.filter((b) => b.kind === "rock" && b.size.w > 3.8);
      t.eq(big.length, 0, `${room}：大石不再畫成立牌（還有 ${big.map((b) => b.id).join("、")}）`);
    }
  },

  "能走的鷹架（規格 Scaffolding_01）與橋（0118 Module23_Bridge）是木板構件：橋面貼著地板（高 0.06），鷹架的木板延伸到崖外、下面有木柱；0118 的橋有欄杆": (t) => {
    const scaf = sceneryOf("room.spec_0119").sc.structures ?? [];
    const decks = scaf.filter((s) => s.mat === MATS.deck);
    t.ok(decks.length >= 8 && decks.every((s) => Math.abs(s.z1 - 0.06) < 1e-9), `0119 的鷹架木板 ${decks.length} 塊（每塊高 0.06）`);
    t.ok(scaf.some((s) => s.mat === MATS.wood && s.z0 < -1), "鷹架下面有插到坑底的木柱");
    const br = sceneryOf("room.spec_0118").sc.structures ?? [];
    t.ok(br.some((s) => s.mat === MATS.deck) && br.filter((s) => s.mat === MATS.wood && s.z1 > 0.5).length >= 4, `0118 的橋：橋面＋扶手與欄杆柱（${br.length} 個方塊）`);
  },

  "地標不站在坑裡：採掘棚、黃銅秤、塌陷礦井的腳底都不低於地板（四周都是深坑的商人房 0124、0126 的黃銅秤站在坑邊）": (t) => {
    const marks = [];
    for (const room of [zone.params.roomPools.start[0], ...zone.params.roomPools.merchant, BOSS_ROOM]) {
      for (const b of sceneryOf(room).sc.trees) if (["shed", "scale"].includes(b.kind) || b.id.startsWith("shaft:")) marks.push([room, b]);
    }
    t.ok(marks.length >= 15, `地標 ${marks.length} 個`);
    const low = marks.filter(([, b]) => b.footH < -0.1); // 坑邊的平地內插起來可能低一點點（−0.02）；坑底在 −2 以下
    t.eq(low.length, 0, low.map(([r, b]) => `${r} ${b.id} 腳底 ${b.footH.toFixed(2)}`).join("；"));
  },

  "補滿只用這一區自己的東西（決定 27：每區自己的植物）：景物的格都是 dc| 開頭（不借別區的樹）、有洞窟的穴菇；折梯畫成木梯、不是石階": (t) => {
    for (const room of ["room.spec_0117", "room.spec_0115"]) {
      const { sc } = sceneryOf(room);
      const other = [...sc.frames.keys()].filter((k) => !k.startsWith("dc|"));
      t.eq(other.length, 0, `${room}：別區的格 ${other.slice(0, 4).join("、")}`);
      t.ok(sc.trees.some((b) => b.kind === "fungus"), `${room}：有穴菇`);
    }
    const ante = sceneryOf(ANTE).sc;
    t.ok(ante.trees.some((b) => b.kind === "ladder"), "首領前廳的折梯是木梯立牌");
    t.ok(!(ante.structures ?? []).some((s) => s.mat === MATS.step), "折梯不畫成石階");
  },
};
