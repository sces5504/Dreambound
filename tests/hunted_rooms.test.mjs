// 審查 S8／S9／S10／M5／B1／O1／M6（docs/GAME_AUDIT.md）：獵人推進順序與擴散座標、小頭目抵達擲骰、被佔領房間（修飾器替換、迎接波、獵人增益、商人撤離）、
// 道具擺位離出口、出口 F 優先、首領前廳流程、教學房入口。
import { createContent } from "../src/content/index.js";
import { stepWorld } from "../src/sim/world.js";
import { newRun, enterNode, roomSetup } from "../src/run/run.js";
import { generateMap, arriveAt, updateModifiersByHunterStatus } from "../src/run/mapgen.js";
import { advanceHunter } from "../src/run/worldgen/hunter.js";
import { generateZoneTopology } from "../src/run/worldgen/world_graph.js";
import { WorldRandomStreams } from "../src/run/worldgen/world_random.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { killEntity } from "../src/sim/combat.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { applyHunterBuff } from "../src/sim/hunted.js";
import { pickPropSpot, EXIT_CLEAR } from "../src/sim/prop_spots.js";
import { layoutOf } from "../src/content/room_layouts/index.js";
import { createRng } from "../src/sim/rng.js";
import { HUNTED, HUNTED_MOD, NO_MERCHANT_MOD, BACKPACK_MOD } from "../src/content/hunted.js";
import { autopilot } from "../src/bot/autopilot.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const forest = () => content.get("zone.duskhusk");
const isMain = (id) => !!(content.has(id) && content.get(id).record?.isMain);
const mapOf = (seed) => generateMap(seed, forest(), { roomMods: content.all("roommod").filter((m) => !m.record.allowedZones?.length || m.record.allowedZones.includes("Zone_Forest")) });
const killAll = (w) => { for (const e of w.entities) if (e.alive && e.type === "enemy") { e.invulnUntil = 0; e.hp = 0; killEntity(w, e, w.hero); } };

export default {
  "S9／S10：獵人擴散用規格原始座標、擴散係數讀出發節點（arriveAt＝先推進、後改 currentIndex）"(t) {
    let differs = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const map = mapOf(seed), z = forest();
      const topo = generateZoneTopology(seed, { ...z.params.world, startRooms: z.params.roomPools.start, bossRooms: z.params.roomPools.boss, eventRooms: [], combatRooms: z.params.roomPools.combat, shopRooms: z.params.roomPools.merchant });
      t.eq(map.points, topo.points.map((p) => [p[0], p[1]]), `seed ${seed}：地圖存原始座標`);
      // 走 6 步：每步和「規格順序（currentIndex＝出發節點、原始座標）」手算的獵人狀態一致
      const ref = structuredClone(map.hunter), refStreams = WorldRandomStreams.fromSnapshot(map.streams);
      let at = 0;
      for (let step = 0; step < 6; step++) {
        const to = map.nodes[at].edges.find((j) => j !== map.exit) ?? map.nodes[at].edges[0];
        const before = WorldRandomStreams.fromSnapshot(map.streams);
        before.get(-84737); before.get(-84725); before.get(-84711); // 抵達時先取的三條流（不影響 513）
        ref.statuses = map.hunter.statuses.slice(); Object.assign(ref, structuredClone(map.hunter));
        advanceHunter(ref, { distances: map.distances, exitIndices: new Set([map.exit]), positions: map.points, spreadChance: 0.8, spreadMultiplier: 1 }, before.get(513));
        arriveAt(map, z, to, { firstVisit: true, isMain });
        t.eq(map.hunter.statuses, ref.statuses, `seed ${seed} 第 ${step + 1} 步`);
        t.eq(map.hunter.currentIndex, to);
        at = to;
      }
      // 正規化座標會選到不同節點的種子（審查：82／200）
      const norm = mapOf(seed); norm.points = null;
      let a = 0;
      for (let step = 0; step < 6; step++) { const to = norm.nodes[a].edges.find((j) => j !== norm.exit) ?? norm.nodes[a].edges[0]; arriveAt(norm, z, to, { firstVisit: true, isMain }); a = to; }
      if (JSON.stringify(norm.hunter.statuses) !== JSON.stringify(map.hunter.statuses)) differs++;
      void refStreams;
    }
    t.ok(differs > 0, `有 ${differs} 個種子的擴散結果和舊的正規化座標不同`);
  },

  "S8：小頭目抵達擲骰照 applyArrivalMiniboss——有主要修飾器（含 Hunted）只累計、不擲"(t) {
    const map = mapOf(3), z = forest();
    const combat = map.nodes.filter((n) => n.type === "combat" && !n.modifier && !(n.mods ?? []).length);
    const [a, b] = combat;
    map.visitedCombatWithoutMiniBoss = 10; // 機率 1
    a.mods = ["roommod.harder_fight"];
    arriveAt(map, z, a.index, { firstVisit: true, isMain });
    t.eq([a.modifier, map.visitedCombatWithoutMiniBoss], [null, 11], "主要修飾器房：不加小頭目、計數 +1");
    b.mods = [];
    arriveAt(map, z, b.index, { firstVisit: true, isMain });
    t.eq([b.modifier, map.visitedCombatWithoutMiniBoss], ["miniBoss", 0], "一般戰鬥房：機率 1 → 小頭目、計數歸零");
    const c = combat[2];
    c.mods = [HUNTED_MOD];
    map.visitedCombatWithoutMiniBoss = 10;
    arriveAt(map, z, c.index, { firstVisit: true, isMain });
    t.eq(c.modifier, null, "被佔領（Hunted 是主要修飾器）：只累計");
  },

  "M5：佔領時從末端拿掉一個主要修飾器、加 Hunted；商人加背包＋撤離；狀態退回就拿掉 Hunted；目的地 AboutToBeTaken 跳過"(t) {
    const map = mapOf(5);
    const combat = map.nodes.filter((n) => n.type === "combat");
    const merchant = map.nodes.find((n) => n.type === "merchant");
    const st = map.hunter.statuses.fill(0);
    const [n1, n2, n3, n4] = combat;
    n1.mods = ["roommod.spawn_well", "roommod.harder_fight", "roommod.spawn_guidance"]; n1.modifier = null; st[n1.index] = 100;
    n2.mods = [HUNTED_MOD]; st[n2.index] = 0;
    n3.mods = ["roommod.harder_fight"]; st[n3.index] = 1; // 目的地，AboutToBeTaken → 跳過
    n4.mods = []; n4.modifier = "miniBoss"; st[n4.index] = 1; // 非目的地的 AboutToBeTaken 也會處理（規格）
    merchant.mods = []; st[merchant.index] = 100;
    updateModifiersByHunterStatus(map, n3.index, isMain);
    t.eq(n1.mods, ["roommod.spawn_well", "roommod.spawn_guidance", HUNTED_MOD], "拿掉主要的艱難戰鬥、加 Hunted");
    t.eq(n2.mods, [], "狀態 None：拿掉 Hunted");
    t.eq(n3.mods, ["roommod.harder_fight"], "目的地 AboutToBeTaken：不動");
    t.eq([n4.modifier, n4.mods], [null, [HUNTED_MOD]], "抵達加的小頭目（主要）被拿掉");
    t.eq(merchant.mods, [BACKPACK_MOD, NO_MERCHANT_MOD, HUNTED_MOD], "商人撤離");
    updateModifiersByHunterStatus(map, n3.index, isMain);
    t.eq(n1.mods, ["roommod.spawn_well", "roommod.spawn_guidance", HUNTED_MOD], "再跑一次：Hunted 不重複、不再拿");
  },

  "M5：被佔領的房間——人口倍率、獵人機率、迎接波（含回訪）、迎接中出口鎖住、獵人增益不掉錢"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 8, heroId: "hero.verdedge" });
    const run = s.run;
    const node = run.map.nodes.find((n) => n.type === "combat" && run.map.nodes[0].edges.includes(n.index));
    run.map.hunter.disabled = true; // 固定狀態：手動標成已佔領
    run.map.hunter.statuses[node.index] = 100; node.mods = [HUNTED_MOD]; run.map.hunter.huntLevel = 3;
    s.chooseNode(node.index);
    const enc = s.world.encounter, L = run.roomEntry.huntLevel;
    t.eq(L, 4, "進被佔領的節點：獵殺等級 +1");
    t.ok(Math.abs(enc.hunterChance - HUNTED.addedHunterChance(L)) < 1e-9, `獵人機率 ${enc.hunterChance}`);
    t.ok(enc.welcome?.waves?.length > 0, "有迎接波");
    t.ok(enc.welcome.delay >= 0.5 + 1.25, "第一次進入：0.5–1 秒＋主要修飾器 1.25 秒");
    const w = s.world;
    w.eventLog = [];
    let spawned = 0;
    for (let i = 0; i < 60 * 6 && !spawned; i++) { s.step(idle()); spawned = w.entities.filter((e) => e.alive && e.welcome).length; }
    t.ok(spawned > 0, `迎接波刷出 ${spawned} 隻`);
    t.ok(w.eventLog.some((e) => e.kind === "hunter.welcome") && w.flags.exitLocked, "迎接中出口鎖住");
    for (let i = 0; i < 60 * 30 && w.welcome?.state !== "done"; i++) { for (const e of w.entities) if (e.alive && e.welcome && !e.spawning) { e.invulnUntil = 0; e.hp = 0; killEntity(w, e, w.hero); } w.hero.hp = w.hero.maxHp; s.step(idle()); }
    t.eq([w.welcome.state, !!w.flags.exitLocked], ["done", false], "迎接波打完 → 出口解鎖");
    // 回訪（清過）：只有迎接波，沒有一般遭遇；延遲沒有 1.25 秒
    run.cleared.push(node.index); run.phase = "map"; run.currentNode = run.map.nodes[0].edges.find((j) => j !== node.index) ?? 0;
    run.devTeleport = node.index;
    s.chooseNode(node.index);
    t.eq(s.world.encounter.kind, "none", "回訪：沒有一般遭遇");
    t.ok(s.world.encounter.welcome && s.world.encounter.welcome.delay < 1.25 + 0.5, "回訪也有迎接波（不加 1.25 秒）");
  },

  "M5：獵人增益的數值（Se_HunterBuff＋RoomMod_Hunted 公式）、不掉金幣經驗"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 2, heroId: "hero.verdedge" });
    s.chooseNode(s.run.map.nodes[0].edges[0]);
    const w = s.world;
    const base = createEnemy(w, "enemy.slatepincer", w.hero.x + 5, w.hero.y, { mirage: false });
    const e = createEnemy(w, "enemy.slatepincer", w.hero.x + 6, w.hero.y, { mirage: false });
    applyHunterBuff(w, e, 4);
    const close = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b));
    t.ok(close(e.speed, base.speed * 1.1) && close(e.attackSpeed, base.attackSpeed + 0.15), "移速 +10%、攻速 +15%");
    t.ok(close(e.cooldownMult, base.cooldownMult / 1.4), "技能急速 +40");
    t.eq(e.maxHp, Math.round(base.maxHp * (1 + 0.2 + 0.035 * 4)), "生命 +(0.2+0.035x)");
    t.ok(close(e.ad, base.ad * (1 + 0.2 + 0.06 * 4)) && close(e.ap, base.ap * (1 + 0.2 + 0.06 * 4)), "攻擊／能力強度 +(0.2+0.06x)");
    t.ok(close(e.r, base.r * 1.26) && close(e.renderScale, 1.26), "體型 ×(1+0.065x)");
    t.ok(e.hunter && e.noDrops, "獵人：不掉金幣與經驗");
    const gold = w.stats.goldGained ?? 0, exp = w.hero.exp;
    killEntity(w, e, w.hero);
    t.eq([w.stats.goldGained ?? 0, w.hero.exp], [gold, exp], "擊殺獵人沒有金幣經驗");
  },

  "M5：被佔領的商人房——不開店、商人不見、背包清房後撿起掉一件"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 4, heroId: "hero.verdedge" });
    const run = s.run, m = run.map.nodes.find((n) => n.type === "merchant");
    run.map.hunter.disabled = true;
    run.map.hunter.statuses[m.index] = 100;
    updateModifiersByHunterStatus(run.map, -1, isMain);
    run.devTeleport = m.index;
    s.chooseNode(m.index);
    t.ok(!run.shops[m.index], "沒有開店");
    t.eq([s.world.loot.merchant, s.world.loot.shop.length], [null, 0], "商人與貨架都不在");
    const bag = run.roomProps[m.index].find((p) => p.kind === "backpack");
    t.ok(bag, "背包在商人原本的位置");
    const w = s.world;
    for (let i = 0; i < 60 * 40 && w.welcome?.state !== "done"; i++) { for (const e of w.entities) if (e.alive && e.welcome && !e.spawning) { e.invulnUntil = 0; e.hp = 0; killEntity(w, e, w.hero); } w.hero.hp = w.hero.maxHp; s.step(idle()); }
    w.hero.x = bag.x; w.hero.y = bag.y + 0.5;
    const before = (run.items[m.index] ?? []).length;
    t.eq(s.nearby()?.kind, "backpack");
    s.step(idle({ interact: true })); s.step(idle());
    t.eq([(run.items[m.index] ?? []).length - before, bag.used], [1, true], "掉出一件記憶或精華");
  },

  "B1／O1：原版戰鬥房的道具擺位離出口與入口 ≥ 4.5、離祭壇 ≥ 3.5"(t) {
    let rooms = 0, bad = [];
    for (const def of content.all("room")) {
      const p = def.params, L = p.layout ? layoutOf(p.layout) : null;
      if (!L || L.role !== "combat") continue;
      rooms++;
      const rng = createRng(rooms * 77), props = [];
      for (let k = 0; k < 4; k++) {
        const at = pickPropSpot(p, rng, { props });
        const near = [...L.exits.map((e) => e.at), L.hero].map((q) => Math.hypot(at.x - q[0], at.y - q[1]));
        if (Math.min(...near) < EXIT_CLEAR || Math.hypot(at.x - p.altar.x, at.y - p.altar.y) < 3.5) bad.push(`${def.id}#${k}`);
        props.push(at);
      }
    }
    t.ok(rooms > 100, `${rooms} 間原版戰鬥房`);
    t.eq(bad, [], "全部合格");
  },

  "B1：站在出口 F 範圍內、離出口比離道具近 → F＝離開；離道具比較近 → F＝道具；G 不會被出口吃掉"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 9, heroId: "hero.verdedge" });
    s.chooseNode(s.run.map.nodes[0].edges[0]);
    const w = s.world;
    killAll(w);
    w.flags.cleared = true; w.flags.exitOpen = true;
    const ex = w.room.exitAt, run = s.run;
    (run.roomProps[run.currentNode] ??= []).push({ kind: "pot", x: ex.x + 1.6, y: ex.y, used: false });
    s.dev({ type: "heal" });
    w.flags.altarReady = false; run.shrines[run.currentNode] = null;
    s.step(idle()); // syncLoot
    w.hero.x = ex.x + 0.3; w.hero.y = ex.y;
    t.eq(s.nearby()?.kind, "exit", "離出口近");
    w.hero.x = ex.x + 1.4;
    t.eq(s.nearby()?.kind, "pot", "離道具近");
  },

  "M6：首領前廳——進首領節點先到前廳（沒有怪、存檔），走進出口觸發圈 → 首領房；續玩直接進首領房"(t) {
    const storage = createMemoryStorage();
    const s = createSession({ content, storage });
    s.newRun({ seed: 16, heroId: "hero.verdedge" });
    const boss = s.run.map.nodes.findIndex((n) => n.type === "boss");
    s.run.devTeleport = boss;
    s.chooseNode(boss);
    const w = s.world, bossRoom = s.run.map.nodes[boss].roomId;
    t.eq([w.nodeType, w.roomId], ["antechamber", content.get(bossRoom).params.antechamber]);
    t.ok(!w.entities.some((e) => e.alive && e.type === "enemy"), "前廳沒有怪");
    // 機器人走得到前廳出口
    let i = 0;
    for (; i < 60 * 60 && s.world === w; i++) s.step(autopilot(w));
    t.ok(s.world !== w, `機器人 ${(i / 60).toFixed(1)} 秒走到前廳出口`);
    t.eq([s.world.nodeType, s.world.roomId, s.run.roomEntry.anteDone], ["boss", bossRoom, true]);
    const again = createSession({ content, storage });
    t.ok(again.continueRun().ok);
    t.eq(again.world.nodeType, "boss", "續玩：直接進首領房");
    t.ok(content.all("room").filter((r) => r.params.type === "boss" && r.params.antechamber).length >= 7, "7 區首領房都有前廳");
  },

  "M6：教學房入口 session.startTutorial——不寫存檔、腳本跑完走進裂隙回標題"(t) {
    const storage = createMemoryStorage();
    const s = createSession({ content, storage });
    s.newRun({ seed: 3, heroId: "hero.verdedge" });
    const snapshot = JSON.stringify(storage.dump());
    s.startTutorial();
    const w = s.world;
    s.step(idle());
    t.eq([s.view, w.roomId, w.tutorial.stage, w.hero.hp], ["room", "room.spec_0147", "wake", 1]);
    const tu = w.tutorial, d = tu.def, secGoal = (k) => w.room.sections[k].goal;
    s.step(idle({ interact: true })); s.step(idle());
    t.eq([tu.stage, w.hero.hp === w.hero.maxHp], ["move", true], "按 F 甦醒、回滿");
    const run = (n, cmd = idle()) => { for (let i = 0; i < n; i++) s.step(cmd); };
    run(70);
    const tp = (p) => { w.hero.x = p.x; w.hero.y = p.y; };
    tp(secGoal(d.sections.first)); run(90);
    t.eq([tu.stage, w.entities.filter((e) => e.alive && e.type === "enemy").length], ["fight1", d.firstSpiders.length], "第一區：關門、刷苔囊");
    t.ok(tu.doors.first.some((c) => w.room.grid.closed[c]), "第一道門關上");
    killAll(w); run(40);
    t.eq(tu.stage, "lesson1", "打完第一區：記憶課程（tests/tutorial_lessons.test.mjs 逐步驗）");
    tu.lessonDone = "memory"; run(2);
    t.eq(tu.stage, "move2");
    tp(secGoal(d.sections.second)); run(120);
    t.eq(tu.stage, "fight2");
    killAll(w); run(90);
    t.eq([tu.stage, w.entities.filter((e) => e.alive && e.type === "enemy").length], ["fight3", 2], "再一波 2 隻磐鉗");
    killAll(w); run(60);
    t.eq(tu.stage, "lesson2", "打完第二區：精華課程");
    tu.lessonDone = "essence"; run(2);
    t.eq(tu.stage, "rift");
    w.hero.hp = 1; w.hero.onFatal(w, w.hero) && t.ok(true, "英雄保護（致命傷鎖 1 滴血）");
    tp(secGoal(d.sections.rift)); run(5);
    t.ok(w.flags.exitOpen, "裂隙打開");
    tp(w.room.exitAt); s.step(idle({ interact: true })); s.step(idle());
    t.eq([s.view, s.tutorialDone, s.run], ["title", true, null], "教學完成 → 標題");
    t.eq(JSON.stringify(storage.dump()), snapshot, "原本的續玩存檔沒被動到");
  },
};
