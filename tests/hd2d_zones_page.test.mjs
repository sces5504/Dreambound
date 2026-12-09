// 區域場景對照頁（demos/hd2d_zones/）的房間清單：有場景的區都在（從區域包的登記讀）、每區的截圖清單（起點、2 間戰鬥、商人、前廳、首領房；沒有的跳過）、英雄站的點走得到（還沒有場景的區也建得起來）、
// 量測頁的 buildWorld 多了不打架的房間（nodeType）。頁面本身（兩個畫面、點地板、截圖）在瀏覽器裡跑：demos/hd2d_zones/README.md。
import { sharedContent } from "./arena.mjs";
import { sceneZones, captureRooms, heroSpot } from "../demos/hd2d_zones/rooms.js";
import { buildWorld } from "../demos/perf/scenes.js";
import { ZONE_SCENES } from "../src/render/zone_packs/index.js";
import { isWalkable } from "../src/sim/room_grid.js";
import { CAPTIONS } from "../demos/hd2d_zones/captions.js";

const content = sharedContent();
const worldOf = (z, r) => buildWorld(content, { zone: z.id, room: r.id, nodeType: r.nodeType, boss: r.nodeType === "boss", seed: 4100, cleared: 3, zoneIndex: 3 });

export default {
  "有場景主題的區都列出來（每個登記的主題各一區），有中文名字與說明"(t) {
    const zones = sceneZones(content);
    const withScene = content.all("zone").filter((z) => ZONE_SCENES[content.get(z.params.roomPools.start[0]).params.theme]).map((z) => z.id);
    t.eq(zones.map((z) => z.id).sort(), withScene.sort(), "起點房的主題有登記場景的區＝清單");
    t.ok(zones.length >= 6, `${zones.length} 區`);
    t.ok(zones.some((z) => z.id === "zone.duskhusk") && zones.some((z) => z.id === "zone.windmast"));
    for (const z of zones) t.ok(!z.name.startsWith("zone."), `${z.id} 有名字：${z.name}`);
    for (const z of zones) t.ok(CAPTIONS[z.id] || z.id === "zone.hushbell" || z.id === "zone.pivotlight", `${z.id} 有說明（captions.js）`);
  },
  "截圖清單：起點、2 間戰鬥（第一間＝場景快照的房間）、商人、首領前廳、首領房；那一區沒有的種類跳過（樞光庭只有 1 間戰鬥、沒有商人與前廳）"(t) {
    for (const z of sceneZones(content, { all: true })) {
      const list = captureRooms(z), has = (g) => z.rooms.filter((r) => r.group === g).length;
      const want = ["start", ...Array(Math.min(2, has("combat"))).fill("combat"), "merchant", "antechamber", "boss"].filter((g) => has(g));
      t.eq(list.map((r) => r.group), want, z.id);
      const combat = list.filter((r) => r.group === "combat");
      if (z.scene.snapshot) t.eq(combat[0].id, z.scene.snapshot.room, `${z.id} 第一間戰鬥房＝快照`);
      t.eq(new Set(combat.map((r) => r.id)).size, combat.length, "兩間戰鬥房不同");
      for (const r of list.filter((x) => x.group === "antechamber")) t.ok(r.id.endsWith("a"), "前廳是 room.spec_<首領房>a");
    }
    const pivot = captureRooms(sceneZones(content, { all: true }).find((z) => z.id === "zone.pivotlight"));
    t.eq(pivot.map((r) => r.group), ["start", "combat", "boss"], "樞光庭");
  },
  "每間截圖房間（含還沒有場景的寂鐘原、樞光庭）：建得起來、英雄站的點是可走格；不打架的房間沒有敵人、一進來就已清"(t) {
    for (const z of sceneZones(content, { all: true })) {
      for (const r of captureRooms(z)) {
        const w = worldOf(z, r), p = heroSpot(w, r.group);
        t.ok(isWalkable(w.room.grid, p.x, p.y), `${r.id} (${p.x}, ${p.y}) 走得到`);
        if (r.group !== "combat" && r.group !== "boss") {
          t.eq(w.entities.filter((e) => e.type === "enemy").length, 0, `${r.id} 沒有敵人`);
          t.ok(w.flags.cleared && w.flags.exitOpen, `${r.id} 已清、出口開`);
        }
      }
    }
  },
  "首領房的英雄站在場地北半邊（看得到外圍那一圈），不在南邊的入口走道"(t) {
    for (const z of sceneZones(content, { all: true })) {
      const r = captureRooms(z).find((x) => x.group === "boss"), c = r && content.get(r.id).params.arena?.center;
      if (c) t.ok(heroSpot(worldOf(z, r), "boss").y <= c.y + 3.5, `${r.id}`);
    }
  },
  "商人房的英雄不站在攤位中間的營火上"(t) {
    for (const z of sceneZones(content, { all: true })) {
      const r = captureRooms(z).find((x) => x.group === "merchant");
      if (!r) continue;
      const w = worldOf(z, r), st = content.get(r.id).params.shopStands.slice(0, 4), p = heroSpot(w, "merchant");
      const fire = { x: st.reduce((a, q) => a + q.x, 0) / st.length, y: st.reduce((a, q) => a + q.y, 0) / st.length };
      t.ok(Math.hypot(p.x - fire.x, p.y - fire.y) > 1.5, `${r.id} 離營火 ${Math.hypot(p.x - fire.x, p.y - fire.y).toFixed(1)}`);
    }
  },
};
