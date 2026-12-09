// HD-2D 礦潮穴的場景（issue #40；做法 docs/hd2d/D1_ZONE_RECIPE.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs）：每間房建得出景物、不站在可走格上、鏡頭那一側沒有冒出來的東西、角色不被蓋住、視線不被擋；
//   2. 擺放資料的名字分對：規格包的石筍叫 Stal1–Stal9（分成 stalactite，不是 other）；
//   3. 照規格包的擺放資料放：戰鬥房有石筍、礦晶簇、岩石；青／紫／白的礦晶發冷光；掛在洞頂的鐘乳石（底部離地 > 2.5）不畫；首領房與前廳有礦架、鐵籠；
//   4. 規格的地標：首領房外圍一圈斷續的「塌陷礦井」（斷掉的支架與岩柱；南邊鏡頭那一段不放）、起點房的採掘棚、商人房的黃銅秤；
//   5. 首領（提燈探者）在首領房畫得出來、首領前廳也是；手做的舊房間（沒有原版可走格）不會出錯；
//   6. 同一個畫風：每一格景物都有深色外框、顏色不是亮的純色（跟暮穗林的樹、靛痕庭的石頭同一套畫法）。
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
  ...zoneRuleTests("zone.darkcave"),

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
};
