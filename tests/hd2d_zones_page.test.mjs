// 區域場景對照頁（demos/hd2d_zones/）的房間清單：有場景的區都在（從區域包的登記讀）、每區的截圖清單（起點、2 間戰鬥、商人、前廳、首領房；沒有的跳過）、英雄站的點走得到（還沒有場景的區也建得起來）、
// 量測頁的 buildWorld 多了不打架的房間（nodeType）。頁面本身（兩個畫面、點地板、截圖）在瀏覽器裡跑：demos/hd2d_zones/README.md。
import { sharedContent } from "./arena.mjs";
import { sceneZones, captureRooms, heroSpot, aboutOf, buildZoneOf } from "../demos/hd2d_zones/rooms.js";
import { buildNote } from "../demos/hd2d_zones/build_note.js";
import { renderStamp } from "../tools/render_stamp.mjs";
import { buildWorld } from "../demos/perf/scenes.js";
import { ZONE_SCENES } from "../src/render/zone_packs/index.js";
import { isWalkable } from "../src/sim/room_grid.js";

const content = sharedContent();
const worldOf = (z, r) => buildWorld(content, { zone: buildZoneOf(z, r), room: r.id, nodeType: r.nodeType, boss: r.nodeType === "boss", seed: 4100, cleared: 3, zoneIndex: 3 });

export default {
  "每個場景主題（各區＋特殊首領房）都有給人看的說明 about：{ title, text, notes[] }（演示頁與截圖集從這裡讀；#62）"(t) {
    const themes = Object.keys(ZONE_SCENES);
    t.ok(themes.length >= 13, `${themes.length} 個場景主題`);
    for (const theme of themes) {
      const a = ZONE_SCENES[theme].about;
      t.ok(a && typeof a.title === "string" && a.title.length > 1 && typeof a.text === "string" && a.text.length > 10, `${theme} 有 about.title 與 about.text`);
      t.ok(Array.isArray(a?.notes) && a.notes.every((n) => typeof n === "string" && n.length > 0), `${theme} 的 about.notes 是一串字`);
      t.ok(!/規格|本作|假設/.test(a?.title ?? ""), `${theme} 的標題是給人看的`);
    }
  },
  "一間房的說明照它自己的地面主題（特殊首領房用自己的；沒有場景的主題＝提示還沒有場景）"(t) {
    t.eq(aboutOf(content, "room.light_jail").title, ZONE_SCENES.lightJail.about.title, "曙光囚庭");
    t.eq(aboutOf(content, content.get("zone.duskhusk").params.roomPools.combat[0]), ZONE_SCENES.forest.about, "暮穗林的戰鬥房");
    t.ok(/還沒有/.test(aboutOf(content, "room.grove_crossing", { theme: "no_such_theme" }).text), "沒有場景主題的房間");
  },
  "截圖的版本：拍的時候記下 commit 與畫面程式的指紋；指紋跟現在不一樣＝要重拍，沒記＝不知道是哪一版"(t) {
    const now = { commit: "abc1234", stamp: "s2" };
    t.eq(buildNote({ commit: "abc1234", stamp: "s2" }, now).stale, false, "同一份畫面程式");
    t.eq(buildNote({ commit: "0ff1ce0", stamp: "s1", date: "2026-12-09" }, now).stale, true, "畫面程式改過");
    t.ok(/0ff1ce0/.test(buildNote({ commit: "0ff1ce0", stamp: "s1" }, now).text), "顯示拍的時候的 commit");
    t.eq(buildNote(undefined, now).stale, true, "舊的截圖沒記版本：當成要重拍");
    t.eq(buildNote({ commit: "abc1234", stamp: "s2" }, null).stale, null, "伺服器不給現在的指紋（例：線上版）：不知道");
  },
  "畫面程式的指紋：同一份程式兩次一樣、是一串十六進位；只看畫面相關的資料夾"(t) {
    const a = renderStamp(), b = renderStamp();
    t.eq(a.stamp, b.stamp, "兩次一樣");
    t.ok(/^[0-9a-f]{12,}$/.test(a.stamp), a.stamp);
    t.ok(a.files > 100 && a.dirs.includes("src/render"), `${a.files} 個檔：${a.dirs.join("、")}`);
  },
  "有場景主題的區都列出來（每個登記的主題各一區），有中文名字與說明"(t) {
    const zones = sceneZones(content).filter((z) => !z.special); // 特殊首領房那一組另外測（R9 #14）
    const withScene = content.all("zone").filter((z) => ZONE_SCENES[content.get(z.params.roomPools.start[0]).params.theme]).map((z) => z.id);
    t.eq(zones.map((z) => z.id).sort(), withScene.sort(), "起點房的主題有登記場景的區＝清單");
    t.ok(zones.length >= 6, `${zones.length} 區`);
    t.ok(zones.some((z) => z.id === "zone.duskhusk") && zones.some((z) => z.id === "zone.windmast"));
    for (const z of zones) t.ok(!z.name.startsWith("zone."), `${z.id} 有名字：${z.name}`);
    for (const z of zones) t.ok(z.about === ZONE_SCENES[z.theme].about && z.about.title, `${z.id} 的說明＝它的場景主題的 about（${z.about?.title}）`);
  },
  "截圖清單：起點、2 間戰鬥（第一間＝場景快照的房間）、商人、首領前廳、首領房；那一區沒有的種類跳過（樞光庭只有 1 間戰鬥、沒有商人與前廳）"(t) {
    for (const z of sceneZones(content, { all: true }).filter((x) => !x.special)) {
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
        t.ok(w.room.grid ? isWalkable(w.room.grid, p.x, p.y) : p.x > 0 && p.y > 0 && p.x < w.room.w && p.y < w.room.h, `${r.id} (${p.x}, ${p.y}) 走得到`); // 手做的特殊首領房沒有可走格：整個矩形都是地板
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
  "五間特殊首領房（不在任何區域的房間池）也在清單裡，截圖清單五間都有；建得起來、打一場的首領是那位特殊首領（審查修正 R9 #14）"(t) {
    const special = content.all("room").filter((d) => d.params.specialBoss).map((d) => d.id).sort();
    t.eq(special.length, 5, "registry 裡五間特殊首領房");
    const zones = sceneZones(content), z = zones.find((x) => x.rooms.some((r) => special.includes(r.id)));
    t.ok(z, "有一組列出特殊首領房");
    t.eq(z.rooms.map((r) => r.id).sort(), special, "五間都在");
    t.eq(captureRooms(z).map((r) => r.id).sort(), special, "截圖清單五間都有");
    for (const r of z.rooms) {
      t.eq(r.group, "boss", `${r.id} 是首領房`);
      const w = buildWorld(content, { zone: r.zone ?? z.id, room: r.id, nodeType: r.nodeType, boss: true, seed: 4100, cleared: 3, zoneIndex: 3 });
      t.eq(w.roomId, r.id, `${r.id} 建得起來`);
      t.ok(w.encounter?.boss === content.get(r.id).params.specialBoss || JSON.stringify(w.encounter ?? {}).includes(content.get(r.id).params.specialBoss), `${r.id} 的首領＝${content.get(r.id).params.specialBoss}`);
      t.eq(aboutOf(content, r.id).title, ZONE_SCENES[content.get(r.id).params.theme].about.title, `${r.id} 的說明照它自己的主題`);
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
