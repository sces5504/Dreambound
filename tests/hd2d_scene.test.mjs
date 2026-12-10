// HD-2D 的場景描述（issue #30、#31）：
//   1. 快照（tests/hd2d_scene.mjs）跟凍結的基準 tests/hd2d_scene/scenes.json 一樣；快照真的涵蓋到該有的東西（三個場景、運鏡拉近、四個方向、左右翻、敵人立牌、預警）；
//   2. 小規則：立牌的前後順序照腳底位置（不同種類混在一起也一樣）；出手中的武器跟身體同一個腳底、面向上在身體後面；倒地的隊友半透明；
//   3. 每種會動的東西都是立牌（暮穗林五種小怪、裂冠、八位角色、召喚物、投射物、地上物品、回復球），格都是真的繪製器畫的；
//   4. 穩定狀態沒有重傳：暖好的貼圖集再跑一次同一個場景，一格都不用再上傳；
//   5. 沒有原版可走格的房間（標題的示範戰鬥 room.grove_crossing）、沒有房間（世界是 null）都畫得出來。
// 紅燈時：訊息列出哪幾個鍵變了。畫面本來就該變的票確認差異正好是點名的項目後，用 node tests/hd2d_scene.mjs --write 重寫基準。

import fs from "node:fs";
import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { buildSceneSnapshot, diffSnapshot, BASELINE_URL, buildZoneSnapshot, zoneSnapshotThemes, zoneBaselineUrl, buildCoopSnapshot, COOP_BASELINE_URL } from "./hd2d_scene.mjs";
import { sceneryKey } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { sharedContent, emptyRoom, enemyArena, bossArena, startingGear, advance, idle, foesOf } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";

const content = sharedContent();
const zone = content.get("zone.duskhusk");
let snap = null;
const snapshot = () => (snap ??= buildSceneSnapshot());

/** 搭好的世界交給新畫面畫一幀，回傳那一幀的場景描述。 */
function describe(world, ticks = 1) {
  const fake = installFakeWindow();
  try {
    const backend = fakeBackend();
    const view = createHd2dView(new FakeCanvas(), { assets: ASSETS_DEFAULT, content, backend });
    view.setWorld(world);
    for (let i = 0; i < ticks; i++) { view.tickCamera(world); view.render(world, DT, "game"); }
    return backend.last;
  } finally { fake.restore(); }
}

const FOREST = ["enemy.bristlefoot", "enemy.buttonback", "enemy.mossbladder", "enemy.slatepincer", "enemy.burlmaul"];
const HEROES = ["hero.verdedge", "hero.flinttrail", "hero.rimeforge", "hero.rivetshade", "hero.leafstitch", "hero.mosswhisper", "hero.emberanvil", "hero.cinderloom"];
/** 只給畫面看的實體（召喚物、投射物、回復球：讓一個場景同時有每一種；模擬不會讀到它們，世界不再往前走）。 */
let fakeId = 9000;
const showOnly = (world, type, extra) => { const e = { id: fakeId++, type, alive: true, x: world.hero.x + 2, y: world.hero.y + 1, dir: 0, r: 0.3, ...extra }; world.entities.push(e); return e; };

export default {
  "多人客端（#48）：客端的觀看世界交給新畫面＝基準 tests/hd2d_scene/coop.json；跟房主同一刻的畫面一致（同一份景物、同樣的英雄與敵人、位置只差平滑的那一點）": (t) => {
    const cs = buildCoopSnapshot();
    const diff = diffSnapshot(JSON.parse(fs.readFileSync(COOP_BASELINE_URL, "utf8")), cs);
    t.ok(!diff.length, `多人客端的場景描述跟基準不一樣（${diff.length} 個鍵）：\n    ${diff.slice(0, 6).join("\n    ")}`);
    t.ok(cs.counts.frames === 5 && cs.counts.heroes === 2, `記了 ${cs.counts.frames} 幀、畫面上最多 ${cs.counts.heroes} 位英雄`);
    t.ok(sceneryKey(cs.clientWorld) === sceneryKey(cs.hostWorld), `景物的鍵：客端 ${sceneryKey(cs.clientWorld)}、房主 ${sceneryKey(cs.hostWorld)}`);
    t.ok(cs.clientLast.scenery.trees.length === cs.hostLast.scenery.trees.length && cs.clientLast.scenery.terrain.heights.every((v, i) => v === cs.hostLast.scenery.terrain.heights[i]), "客端與房主的景物是同一份（樹的數量、地形高度）");
    const actors = (d) => new Map(d.billboards.filter((b) => b.kind === "hero" || b.kind === "enemy").map((b) => [`${b.kind}:${b.id}`, b]));
    const host = actors(cs.hostLast), client = actors(cs.clientLast);
    const missing = [...host.keys()].filter((k) => !client.has(k)), extra = [...client.keys()].filter((k) => !host.has(k));
    t.ok(host.size >= 2 && !missing.length && !extra.length, `房主畫了 ${host.size} 個角色；客端少了 ${missing.join("、") || "無"}、多了 ${extra.join("、") || "無"}`);
    let worst = 0;
    for (const [k, b] of host) { const c = client.get(k); if (c) worst = Math.max(worst, Math.hypot(c.foot.x - b.foot.x, c.foot.y - b.foot.y)); }
    t.ok(worst < 1.5, `同一個角色在客端與房主的腳底最多差 ${worst.toFixed(2)} 格（客端有平滑與預測，不會完全一樣）`);
  },

  "場景描述跟基準完全一樣（暮穗林戰鬥房、裂冠首領房、敵人多的熔脊戰鬥房）": (t) => {
    const baseline = JSON.parse(fs.readFileSync(BASELINE_URL, "utf8"));
    const diff = diffSnapshot(baseline, snapshot());
    t.ok(!diff.length, `場景描述跟基準不一樣（${diff.length} 個鍵）：\n    ${diff.slice(0, 10).join("\n    ")}`);
  },

  "各區的固定房間（場景主題的 snapshot；#39）跟各自的基準 tests/hd2d_scene/zone_<主題>.json 完全一樣，而且真的有景物與光": (t) => {
    const themes = zoneSnapshotThemes();
    t.ok(themes.includes("ink"), `有固定房間的主題：${themes.join("、")}`);
    for (const theme of themes) {
      const url = zoneBaselineUrl(theme);
      if (!fs.existsSync(url)) { t.ok(false, `${theme}：還沒有基準檔（node tests/hd2d_scene.mjs --write）`); continue; }
      const snap = buildZoneSnapshot(theme), diff = diffSnapshot(JSON.parse(fs.readFileSync(url, "utf8")), snap);
      t.ok(!diff.length, `${theme} 跟基準不一樣（${diff.length} 個鍵）：\n    ${diff.slice(0, 6).join("\n    ")}`);
      t.ok(snap.entries.get("scenery").n > 20 && snap.counts.frames === 3, // #63：靛痕庭碑林 0009 照補充包四周多是墨池，景物從一百多個變 85 個；第六輪：熔脊的固定房間照視覺包只有 36 個
         `${theme}：景物 ${snap.entries.get("scenery").n} 個、${snap.counts.frames} 幀`);
    }
  },

  "快照真的涵蓋到：三個場景（敵人多的跟量測頁同一間）、首領登場的拉近、英雄四個方向（含左右翻）、出手中的姿勢與武器、敵人立牌、預警": (t) => {
    const entries = [...snapshot().entries].filter(([k]) => !k.startsWith("frame:") && !k.startsWith("scenery:") && !k.startsWith("shade:") && !k.startsWith("clutter:") && !k.startsWith("ambient:"));
    const descs = entries.map(([, v]) => v);
    const rooms = (name) => [...new Set(entries.filter(([k]) => k.startsWith(`${name}@`)).map(([, v]) => v.room))];
    t.eq(rooms("combat"), ["room.spec_0156"]); t.eq(rooms("boss"), ["room.spec_0155"]); t.eq(rooms("crowd"), ["room.spec_0027"], "敵人多＝量測頁的熔脊戰鬥房");
    t.ok(descs.some((d) => d.billboards.some((b) => b.frame.startsWith("enemy.riftcrown|riftcrown|"))), "裂冠是立牌");
    t.ok(entries.some(([k, d]) => k.startsWith("crowd@") && d.billboards.filter((b) => b.kind === "enemy").length >= 4), "敵人多的場景有好幾隻敵人");
    t.ok(descs.some((d) => d.billboards.some((b) => b.kind === "weapon")), "出手中的武器");
    t.ok(descs.some((d) => d.telegraphs.length), "預警");
    t.ok(descs.some((d) => d.camera.zoom > 1.3), "首領登場的運鏡應該拉近");
    const heroes = descs.flatMap((d) => d.billboards.filter((b) => b.kind === "hero"));
    for (const facing of ["up", "down", "side"]) t.ok(heroes.some((b) => b.frame.includes(`|${facing}|`)), `英雄應該出現 ${facing}`);
    t.ok(heroes.some((b) => b.flipX) && heroes.some((b) => b.frame.includes("|side|") && !b.flipX), "側面朝左（翻）與朝右都要有");
    t.ok(heroes.some((b) => b.frame.endsWith("|0")), "出手中（武器不在手上）的姿勢");
    t.ok(descs.every((d) => !d.standIns.some((s) => s.kind === "enemy")), "敵人不再是替身");
    for (const name of ["combat", "boss"]) { // #32：景物立牌（樹）與地形
      const sc = snapshot().entries.get(`scenery:${name}`);
      t.ok(sc && sc.trees.some((b) => b.kind === "tree") && sc.trees.every((b) => sc.frames[b.frame]), `${name} 的景物立牌`); // 第六輪：量測的房間還有草、灌木、花
      t.ok(sc.terrain.min < 0 && sc.terrain.max > 0, `${name} 的地形有高有低`);
    }
    const crowd = snapshot().entries.get("scenery:crowd");
    t.ok(crowd && crowd.trees.length > 0 && crowd.trees.every((b) => (b.frame.startsWith("kr|") || b.frame.startsWith("plant|") || b.id.startsWith("obstacle:")) && crowd.frames[b.frame]) && crowd.terrain.max > 0, "熔脊的景物立牌（#41：熔脊的場景主題）與地形");
    for (const name of ["combat", "boss", "crowd"]) { // #58：草叢（每個區域都有，熔脊用自己的顏色）
      const cl = snapshot().entries.get(`clutter:${name}`);
      t.ok(cl && cl.n > 0 && cl.first.every((c) => c.kind === "tuft" && cl.frames[c.frame]), `${name} 有草叢`);
    }
    t.ok(snapshot().entries.get("clutter:crowd").first.every((c) => c.frame.startsWith("clutter|tuft|lavaland")), "熔脊的草叢用熔脊主題的格");
  },

  "立牌的前後順序照腳底位置（遠的先畫）；倒地的隊友半透明": (t) => {
    const setups = ["hero.verdedge", "hero.flinttrail", "hero.rimeforge"].map((heroId) => ({ heroId, equipment: startingGear(heroId), hp: null }));
    const world = emptyRoom({ heroSetups: setups, encounter: "none" });
    const [a, b, c] = world.heroes;
    a.y = b.y + 2; c.y = b.y - 1.5; c.x = b.x + 1; a.x = b.x - 1;
    b.knockedOut = true;
    const d = describe(world);
    t.eq(d.billboards.map((x) => x.id), [c.id, b.id, a.id], "照腳底的 y 由小到大（遠到近）");
    t.eq(d.billboards.map((x) => x.sortY), [c.y, b.y, a.y]);
    t.eq(d.billboards.find((x) => x.id === b.id).fade, 0.35, "倒地的隊友半透明（同 1.10）");
  },

  "不同種類的立牌混在一起也照腳底排（敵人、地上物品、投射物、英雄）": (t) => {
    const world = enemyArena(FOREST, { room: "room.grove_crossing", scale: { hp: 50, damage: 0 } });
    advance(world, 40, idle({ my: -1 })); advance(world, 60);
    const h = world.hero;
    world.loot.items.push({ id: "skill.lunge", kind: "skill", uid: 3, x: h.x - 1, y: h.y - 0.3 });
    showOnly(world, "projectile", { team: "enemy", x: h.x + 0.5, y: h.y + 0.2 });
    const d = describe(world);
    t.ok(new Set(d.billboards.map((b) => b.kind)).size >= 4, "至少四種");
    const ys = d.billboards.map((b) => b.foot.y);
    t.eq(ys, [...ys].sort((a, b) => a - b), "整份清單照腳底的 y 由小到大（遠到近）");
    t.ok(d.billboards.every((b) => b.sortY === b.foot.y), "排序依據就是腳底");
  },

  "出手中的武器：跟身體同一個腳底；面向上排在身體前面一格（畫在後面），其他方向排在後面一格（畫在前面）": (t) => {
    for (const [ay, behind] of [[-5, true], [5, false]]) {
      const world = emptyRoom({ heroId: "hero.verdedge", encounter: "none" });
      const h = world.hero;
      advance(world, 3, idle({ ax: h.x, ay: h.y + ay, attack: true }));
      const d = describe(world);
      const i = d.billboards.findIndex((b) => b.kind === "hero"), j = d.billboards.findIndex((b) => b.kind === "weapon");
      t.ok(j >= 0, `出手中要有武器（瞄準 ${ay > 0 ? "下" : "上"}）`);
      const body = d.billboards[i], wpn = d.billboards[j];
      t.eq([wpn.foot, wpn.sortY], [body.foot, body.sortY], "同一個腳底");
      t.eq(j, behind ? i - 1 : i + 1, behind ? "面向上：武器在身體前面一格（先畫＝在後面）" : "面向下：武器在身體後面一格（後畫＝在前面）");
      t.eq(wpn.layer, behind ? -1 : 1);
      t.ok(wpn.offset && wpn.offset.y > 0.3, "握的位置在腳底上方（手上）");
    }
  },

  "每種會動的東西都是立牌、格是真的繪製器畫的：八位角色、暮穗林五種小怪、裂冠、召喚物、投射物、地上物品、回復球": (t) => {
    const kindsSeen = new Set(), framesSeen = new Set();
    const check = (d, what) => {
      for (const b of d.billboards) { kindsSeen.add(b.kind); framesSeen.add(b.frame); t.ok(!b.frame.startsWith("fallback") && b.frame !== "hero-fallback", `${what}：${b.kind} 用的是替代圖（${b.frame}）`); }
      t.eq(d.standIns.filter((s) => ["enemy", "summon", "projectile", "pickup"].includes(s.kind)), [], `${what}：會動的東西不該是替身`);
    };
    for (const heroId of HEROES) {
      const world = enemyArena(FOREST, { heroId, room: "room.grove_crossing", scale: { hp: 50, damage: 0 } });
      advance(world, 40, idle({ my: -1 })); advance(world, 60);
      t.eq(foesOf(world).map((e) => e.contentId).sort(), [...FOREST].sort(), "五種小怪都出來了");
      const h = world.hero;
      advance(world, 4, idle({ ax: h.x + 3, ay: h.y, attack: true })); // 出手中：武器
      world.loot.items.push({ id: "skill.lunge", kind: "skill", uid: 1, x: h.x - 2, y: h.y }, { id: world.content.all("essence")[0].id, kind: "essence", uid: 2, x: h.x - 3, y: h.y });
      showOnly(world, "summon", { contentId: "skill.leaf_hound_call", team: "hero" });
      showOnly(world, "summon", { contentId: "skill.little_baam", team: "hero", x: h.x + 3 });
      showOnly(world, "projectile", { team: "enemy" }); showOnly(world, "projectile", { team: "hero", x: h.x - 1 });
      showOnly(world, "pickup", { kind: "regen" }); showOnly(world, "pickup", { kind: "stardust", x: h.x + 1 });
      const d = describe(world);
      check(d, heroId);
      t.ok(d.billboards.some((b) => b.kind === "hero" && b.frame.startsWith(`heroStyled|${heroId}|`)), `${heroId} 的立牌`);
    }
    const boss = bossArena("enemy.riftcrown", { room: zone.params.roomPools.boss[0], seed: 4102, scale: { hp: 1, damage: 0 } });
    advance(boss, 300, (i) => idle({ my: i < 130 ? -1 : 0, dodge: !!boss.cutscene && i % 2 === 0 }));
    check(describe(boss), "裂冠");
    for (const k of ["hero", "weapon", "enemy", "summon", "projectile", "item", "pickup"]) t.ok(kindsSeen.has(k), `看得到 ${k} 的立牌`);
    for (const id of [...FOREST, "enemy.riftcrown"]) t.ok([...framesSeen].some((f) => f.startsWith(`${id}|`)), `${id} 的格`);
    t.ok([...framesSeen].some((f) => f.startsWith("skill.leaf_hound_call|leafHound|")) && [...framesSeen].some((f) => f.startsWith("skill.little_baam|littleBaam|")), "新舊兩種召喚物");
  },

  "穩定狀態沒有重傳：每一格只上傳一次；暖好的貼圖集再跑一次同一個場景，一格都不用再上傳": (t) => {
    const atlas = createAtlas();
    const run = () => {
      const fake = installFakeWindow();
      try {
        const world = enemyArena(FOREST, { room: "room.grove_crossing", seed: 4101, scale: { hp: 50, damage: 0 } });
        const backend = fakeBackend();
        const view = createHd2dView(new FakeCanvas(), { assets: ASSETS_DEFAULT, content, backend, atlas });
        view.setWorld(world);
        for (let i = 0; i < 400; i++) {
          advance(world, 1, i < 60 ? idle({ my: -1 }) : idle({ ax: world.hero.x + Math.cos(i / 20) * 3, ay: world.hero.y + Math.sin(i / 20) * 3, attack: i % 90 < 30, mx: i % 200 < 100 ? 0.5 : -0.5 }));
          world.hero.hp = world.hero.maxHp;
          view.render(world, DT, "game");
        }
        return backend.uploads;
      } finally { fake.restore(); }
    };
    const first = run();
    const total = first.reduce((a, b) => a + b, 0);
    t.ok(total > 50, `第一次跑會畫進很多格（${total}）`);
    t.eq(total, atlas.size, "上傳的筆數＝格數（每一格只上傳一次）");
    const second = run();
    t.eq(second.reduce((a, b) => a + b, 0), 0, "同一個場景再跑一次：沒有任何上傳");
  },

  "沒有原版可走格的房間（標題的示範戰鬥）與沒有房間都畫得出來": (t) => {
    const world = enemyArena(["enemy.bristlefoot", "enemy.buttonback"], { room: "room.grove_crossing" });
    advance(world, 90);
    const d = describe(world, 5);
    t.ok(d && d.room === "room.grove_crossing" && d.billboards.length === 1, "英雄的立牌");
    t.ok(d.ground.w === world.room.w + 14 && d.ground.h === world.room.h + 14, "地面＝房間＋外圍 7 格");
    t.eq(describe(null), null, "沒有房間：交給後端的描述是 null（後端畫底色）");
  },
};
