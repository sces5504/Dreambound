// 共用測試場地（tests/arena.mjs）自己的測試：每種場景建出來的東西符合說明。
// 其他測試檔靠它搭場地，所以這裡壞了要先修。
// 最後兩個測試是「大家都用共用場地」的自動檢查（規則與例外清單在 tests/arena_guard.mjs）。

import { stepWorld } from "../src/sim/world.js";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { arenaViolations, ARENA_EXCEPTIONS } from "./arena_guard.mjs";
import { sharedContent, idle, advance, startingGear, equip, fullStars, foesOf, lineUp, emptyRoom, placeEnemy, skillArena, enemyArena, bossArena, bossReady, zoneArena, markedRoom, runRoom } from "./arena.mjs";
import { curseAnchors } from "../src/sim/curses.js";

export default {
  "idle：什麼都不按；給的欄位會蓋過去；每次都是新的物件"(t) {
    t.eq(idle(), { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false });
    t.eq(idle({ q: true, mx: 1 }).q, true);
    t.eq(idle({ q: true, mx: 1 }).mx, 1);
    t.ok(idle() !== idle(), "不共用同一個物件");
  },
  "內容：共用一份（只建一次）"(t) {
    t.ok(sharedContent() === sharedContent());
    t.ok(emptyRoom().content === sharedContent());
  },
  "fullStars：每顆星都點到最高等級"(t) {
    const id = "star.mist_scaling_ad";
    t.eq(fullStars([id]), [{ id, level: sharedContent().get(id).params.values.length }]);
    t.ok(fullStars([id])[0].level >= 1);
    t.eq(fullStars([]), []);
  },
  "startingGear：角色的起始配裝，每次都是新的一份（測試可以直接改）"(t) {
    const a = startingGear("hero.verdedge"), b = startingGear("hero.verdedge");
    t.eq(a, b);
    t.ok(a !== b && a.slots !== b.slots, "不共用");
    t.ok(a.slots.q?.id, "有起始記憶");
  },
  "空房間（預設＝空的波次）：只有英雄，還沒清房；走進去之後才算清完"(t) {
    const w = emptyRoom();
    t.eq(w.roomId, "room.grove_crossing");
    t.eq([w.tick, w.depth, w.nodeType], [0, 1, "combat"]);
    t.eq(w.hero.contentId, "hero.verdedge");
    t.eq(w.entities.filter((e) => e.type === "enemy").length, 0);
    t.eq([w.flags.cleared, w.flags.exitOpen], [false, false]);
    t.eq(w.eventLog, null, "沒要求就不記事件");
    advance(w, 40, idle({ my: -1 }));
    advance(w, 120);
    t.ok(w.flags.cleared, "走進去、等一下 → 清房");
  },
  "空房間（沒有遭遇）：一建好就是已清、出口開"(t) {
    const w = emptyRoom({ encounter: "none" });
    t.eq([w.flags.cleared, w.flags.exitOpen], [true, true]);
    t.eq(w.encounter.kind, "none");
  },
  "空房間：角色、種子、房間、倍率、配裝、英雄設定、事件紀錄都可以指定"(t) {
    const gear = startingGear("hero.flinttrail");
    gear.slots.q = { uid: 91, id: gear.slots.q.id, level: 3 };
    const w = emptyRoom({ heroId: "hero.flinttrail", equipment: gear, seed: 1234, scale: { hp: 1, damage: 0 }, hero: { level: 4 }, log: true });
    t.eq(w.hero.contentId, "hero.flinttrail");
    t.eq(w.roomSeed, 1234);
    t.eq(w.encounter.scale.damage, 0);
    t.eq([w.hero.skills.q.uid, w.hero.skills.q.level], [91, 3]);
    t.eq(w.hero.level, 4);
    t.eq(w.eventLog, []);
    t.throws(() => emptyRoom({ encounter: "boss" }), /encounter/);
    t.ok(!("scale" in emptyRoom({ scale: null }).encounter), "scale: null＝不帶倍率");
  },
  "同樣的設定建兩次，起始狀態一樣（亂數也一樣）"(t) {
    const a = emptyRoom({ seed: 9 }), b = emptyRoom({ seed: 9 });
    t.eq([a.hero.x, a.hero.y, a.rng.s, a.rng.draws], [b.hero.x, b.hero.y, b.rng.s, b.rng.draws]);
  },
  "placeEnemy：在英雄旁邊放一隻敵人（木樁）"(t) {
    const w = emptyRoom();
    const e = placeEnemy(w, "enemy.buttonback", 3, -4, { spawnTime: 0.02 });
    t.eq([e.x, e.y], [w.hero.x + 3, w.hero.y - 4]);
    t.eq(e.contentId, "enemy.buttonback");
    const w2 = emptyRoom({ enemies: [{ id: "enemy.buttonback", dx: 3, dy: -4, spawnTime: 0.02 }] });
    const e2 = w2.entities.find((x) => x.type === "enemy");
    t.eq([e2.x, e2.y, e2.hp], [e.x, e.y, e.hp]);
  },
  "advance：推進 N 個 tick；可以每個 tick 給不同的按鍵"(t) {
    const w = emptyRoom();
    advance(w, 7);
    t.eq(w.tick, 7);
    const y0 = w.hero.y;
    advance(w, 10, (i) => idle({ my: i < 5 ? -1 : 0 }));
    t.eq(w.tick, 17);
    t.ok(w.hero.y < y0, "前 5 個 tick 往上走");
    const twin = emptyRoom();
    for (let i = 0; i < 7; i++) stepWorld(twin, idle());
    for (let i = 0; i < 10; i++) stepWorld(twin, idle({ my: i < 5 ? -1 : 0 }));
    t.eq([w.hero.x, w.hero.y], [twin.hero.x, twin.hero.y], "跟自己一步一步走一樣");
  },
  "equip：字串＝等級 1 的記憶（固定編號 q 91／r 92）、物件＝自己指定、null＝清空、沒寫＝保留起始記憶"(t) {
    const base = startingGear("hero.verdedge");
    const eq = equip(startingGear("hero.verdedge"), { q: "skill.mystic_dagger", r: { id: "skill.mystic_dagger", level: 3, uid: 7 }, w: null, identity: "skill.x" });
    t.eq(eq.slots.q, { uid: 91, id: "skill.mystic_dagger", level: 1 });
    t.eq(eq.slots.r, { uid: 7, id: "skill.mystic_dagger", level: 3 });
    t.eq(eq.slots.w, null);
    t.eq(eq.slots.e, base.slots.e, "沒寫的槽不動");
    t.eq(eq.identity, "skill.x");
    t.eq(equip(startingGear("hero.verdedge"), { q: undefined }).slots.q, base.slots.q, "undefined 也算沒寫");
    t.throws(() => equip(base, { x: "skill.mystic_dagger" }), /槽/);
  },
  "技能測試場：配裝正確、三隻敵人已經出來、暖身完成（130 tick、已封門）"(t) {
    const eq = equip(startingGear("hero.verdedge"), { q: "skill.mystic_dagger" });
    const w = skillArena({ equipment: eq, log: true });
    t.eq(w.hero.skills.q.id, "skill.mystic_dagger");
    t.eq(w.tick, 130);
    t.ok(w.flags.sealed && !w.flags.cleared, "已經開戰");
    t.eq(foesOf(w).map((e) => e.contentId), ["enemy.buttonback", "enemy.buttonback", "enemy.slatepincer"]);
    t.eq(w.encounter.scale, { hp: 20, damage: 0 });
    t.ok(w.eventLog.length > 0, "暖身前就開始記事件");
  },
  "技能測試場：line 把敵人排在英雄前方；可以換敵人、倍率、不暖身"(t) {
    const w = skillArena({ line: 3, enemies: ["enemy.buttonback"], scale: { hp: 4, damage: 1 } });
    const h = w.hero, [e] = foesOf(w);
    t.eq(foesOf(w).length, 1);
    t.eq([e.x, e.y, e.spawning], [h.x - 1.2, h.y - 3, false]);
    lineUp(w, 5);
    t.eq(e.y, h.y - 5);
    e.action = { kind: "x" }; e.hp = 1;
    lineUp(w, 4, { gap: 2, hold: true });
    t.eq([e.x, e.y, e.action, e.hp], [h.x - 2, h.y - 4, null, e.maxHp * 0.5], "hold：取消出招、生命補到一半");
    const cold = skillArena({ warmup: false });
    t.eq([cold.tick, foesOf(cold).length, cold.eventLog], [0, 0, null]);
  },
  "區域敵人場：指定的敵人走進去才出來；可以是小頭目、可以一次好幾隻"(t) {
    const w = enemyArena("enemy.bristlefoot");
    t.eq(foesOf(w).length, 0, "還沒進場");
    advance(w, 40, idle({ my: -1 })); advance(w, 30);
    t.eq(foesOf(w).map((e) => e.contentId), ["enemy.bristlefoot"]);
    t.ok(!foesOf(w)[0].miniBoss);
    const mb = enemyArena({ id: "enemy.bristlefoot", miniBoss: true }, { seed: 3 });
    advance(mb, 40, idle({ my: -1 })); advance(mb, 30);
    t.ok(foesOf(mb)[0].miniBoss, "小頭目");
    const many = enemyArena(["enemy.bristlefoot", "enemy.buttonback"]);
    advance(many, 40, idle({ my: -1 })); advance(many, 30);
    t.eq(foesOf(many).map((e) => e.contentId).sort(), ["enemy.bristlefoot", "enemy.buttonback"]);
  },
  "區域原版房間：照一局的波次生成（量測頁的固定場景）；英雄站在第一個戰鬥區段的中心、不會倒；敵人變耐打"(t) {
    const w = zoneArena("zone.kilnridge", { seed: 4103, cleared: 8, zoneIndex: 5, tough: 12 });
    t.eq(w.roomId, sharedContent().get("zone.kilnridge").params.roomPools.combat[0], "這一區戰鬥房池的第一間");
    t.eq(w.roomId, "room.spec_0027");
    const sec = w.room.sections.find((x) => x.combat);
    t.eq([w.hero.x, w.hero.y], [sec.pivot.x, sec.pivot.y], "英雄在第一個戰鬥區段的中心");
    t.ok(w.devGod, "英雄不會倒");
    t.eq(w.hero.level, 5);
    const plain = zoneArena("zone.kilnridge", { seed: 4103, cleared: 8, zoneIndex: 5 });
    t.eq(w.encounter.scale.hp, plain.encounter.scale.hp * 12, "tough：敵人生命乘上去");
    t.ok(w.encounter.waves.length >= 2, "照區域的波次生成（不只一波）");
    advance(w, 120);
    t.ok(foesOf(w).length >= 3, `敵人出來了（${foesOf(w).length}）`);
    const boss = zoneArena("zone.duskhusk", { boss: true, seed: 4102, cleared: 6 });
    t.eq([boss.roomId, boss.encounter.kind], ["room.spec_0155", "boss"]);
    t.eq(boss.encounter.initialDelay, 0.2);
  },
  "區域敵人場：倍率整份給、後面幾波、開戰延遲與其他遭遇欄位"(t) {
    const w = enemyArena("enemy.buttonback", { laterWaves: [["enemy.bristlefoot"]], scale: { hp: 2, damage: 0.4, hardBoss: true }, initialDelay: null, spawnInterval: 0.2, encounterExtra: { difficulty: "hard" }, log: true });
    const enc = w.encounter;
    t.eq(enc.scale, { hp: 2, damage: 0.4, hardBoss: true });
    t.eq(enc.waves.map((x) => x.enemies.map((e) => e.id)), [["enemy.buttonback"], ["enemy.bristlefoot"]]);
    t.eq(enc.waves[0].spawnInterval, 0.2);
    t.ok(!("initialDelay" in enc), "不帶開戰延遲");
    t.eq(enc.difficulty, "hard");
    t.eq(w.eventLog, []);
  },
  "首領場：首領房、bossReady 走到開戰（首領在場、AI 已開始）"(t) {
    const w = bossArena("enemy.trioath", { room: "room.pivot_ring", seed: 11, scale: { hp: 1, damage: 0.3, specialSkill: 0.25 } });
    t.eq(w.nodeType, "boss");
    t.ok(!w.entities.some((e) => e.boss), "還沒開戰");
    const b = bossReady(w, "enemy.trioath");
    t.ok(b.alive && b.boss && b.contentId === "enemy.trioath" && b.ai.init, "已開戰");
  },
  "bossReady：until 換掉「準備好了」的條件、each 在檢查之前、keepAlive 補血；等不到就丟錯"(t) {
    const w = bossArena("enemy.riftcrown", { room: "room.riftcrown_clearing", seed: 1234, scale: { hp: 1, damage: 0 }, initialDelay: null });
    let seen = 0;
    const b = bossReady(w, "enemy.riftcrown", { walk: 60, keepAlive: true, each: () => { seen++; }, until: (x) => !x.spawning });
    t.ok(b.boss && !b.spawning && seen >= 1);
    t.eq(w.hero.hp, w.hero.maxHp);
    t.throws(() => bossReady(emptyRoom(), "enemy.riftcrown"), /沒有開始/);
  },
  "多位英雄：heroSetups 每位一份，照座位順序；每一波可以另外帶欄位"(t) {
    const seat = (heroId) => ({ heroId, equipment: startingGear(heroId), hp: null });
    const w = emptyRoom({ encounter: "none", heroSetups: [seat("hero.verdedge"), seat("hero.flinttrail")] });
    t.eq(w.heroes.map((h) => h.contentId), ["hero.verdedge", "hero.flinttrail"]);
    const b = bossArena("enemy.trioath", { room: "room.pivot_ring", heroSetups: [seat("hero.flinttrail"), seat("hero.verdedge")] });
    t.eq(b.heroes.map((h) => h.contentId), ["hero.flinttrail", "hero.verdedge"]);
    const e = enemyArena("enemy.buttonback", { waveExtra: { timeout: 99, miniBoss: true } });
    t.eq([e.encounter.waves[0].timeout, e.encounter.waves[0].miniBoss], [99, true]);
  },
  "markedRoom：聖庇幻膚（庇護旁邊兩隻）、迷惘幻膚、獵人、獵人＋幻膚、帶指定特技的小頭目；每隻都受了點傷；靈薄獄與心錨照選項"(t) {
    const w = markedRoom({ limbo: 2, effect: "orb_spitter" });
    const foes = foesOf(w);
    t.eq(foes.filter((e) => e.mirage).map((e) => e.mirage.id).sort(), ["mirage.delusion", "mirage.oblivion", "mirage.sanctification"]);
    t.eq(foes.filter((e) => e.hunter).length, 2, "兩隻獵人（一隻也有幻膚）");
    t.ok(foes.some((e) => e.hunter && e.mirage), "獵人＋幻膚");
    t.ok(foes.filter((e) => e.statuses.mirageProtected).length >= 2, "聖庇在庇護旁邊的怪物");
    const mb = foes.find((e) => e.miniBoss);
    t.eq(mb.mbEffect.id, "orb_spitter", "小頭目的特技照選項");
    t.ok(mb.limboBoss && w.limbo?.depth === 2, "靈薄獄：小頭目有首領裝飾");
    t.ok(foes.every((e) => e.hp < e.maxHp && !e.spawning), "都受了點傷、出生演出結束");
    t.eq(curseAnchors(w).length, 1, "心錨落下");
    const plain = markedRoom({ curses: [] });
    t.ok(!plain.limbo && curseAnchors(plain).length === 0, "不給就沒有靈薄獄、沒有詛咒");
  },
  "runRoom：從真的一局走進商人房；商人、攤位、商人的貓都是 session 同步的"(t) {
    const { session, world } = runRoom("merchant");
    t.ok(session.world === world && world.nodeType === "merchant");
    t.eq(world.loot.merchant, world.room.altar, "商人站在房間的祭壇位置（session syncLoot）");
    t.ok(world.loot.shop.length > 0, "有貨");
    t.ok(world.loot.props.some((p) => p.kind === "cat"), "商人的貓");
    t.throws(() => runRoom("nope"), /沒有 nope 節點/);
  },
  "自動檢查：自己建房間、自己定義不按鍵輸入都會被抓到，訊息指到共用場地"(t) {
    const build = ["import { create", "World } from \"../src/sim/world.js\";\nconst w = create", "World({ roomId: \"room.x\" });"].join("");
    const own = arenaViolations("new.test.mjs", build, {});
    t.eq(own.length, 1);
    t.ok(/new\.test\.mjs/.test(own[0]) && /tests\/arena\.mjs/.test(own[0]) && /擴充/.test(own[0]), own[0]);
    const keys = "mx: 0, my: 0, " + "ax: 0, ay: 0";
    for (const src of [`const idle = (o = {}) => ({ ${keys}, attack: false, ...o });`, `const still = { ${keys} };`, `s.step({${keys.replaceAll(" ", "")}});`, `const still = { ay: 0, "ax": 0, my: 0, mx: 0 };`, `const none = { mx: 0, my: 0, ax: 20, ay: 10, ` + `attack: false, q: false, dodge: false };`]) {
      const v = arenaViolations("new.test.mjs", src, {});
      t.eq(v.length, 1, src);
      t.ok(/tests\/arena\.mjs/.test(v[0]) && /idle/.test(v[0]), v[0]);
    }
    t.eq(arenaViolations("ok.test.mjs", "import { idle as idleKeys, emptyRoom } from \"./arena.mjs\";\nconst idle = idleKeys();\ns.step({ mx: 0, my: 0, ax: foe.x, ay: foe.y });", {}), [], "用共用場地、某一步自己瞄準的輸入＝沒事");
    t.eq(arenaViolations("ok.test.mjs", "s.step({ mx: 0, my: 0, ax: 0.5, ay: 0 });", {}), [], "瞄準 0.5 不是 0");
    const allow = { "old.test.mjs": { rooms: 2, reason: "x" } };
    t.eq(arenaViolations("old.test.mjs", build, allow), [], "例外清單裡的次數剛好＝通過");
    t.eq(arenaViolations("old.test.mjs", build + build, allow).length, 1, "例外的檔再多建一個＝失敗");
    t.eq(arenaViolations("old.test.mjs", "const x = 1;", allow).length, 1, "已經搬走了＝要把例外拿掉");
  },
  "自動檢查：tests/ 裡只有例外清單上的檔直接建房間或自己定義不按鍵輸入；每項例外都有原因"(t) {
    const dir = fileURLToPath(new URL(".", import.meta.url));
    const files = readdirSync(dir).filter((f) => f.endsWith(".mjs")).sort();
    const bad = files.flatMap((f) => arenaViolations(f, readFileSync(dir + f, "utf8")));
    t.eq(bad, [], bad.join("\n"));
    for (const [file, ex] of Object.entries(ARENA_EXCEPTIONS)) {
      t.ok(files.includes(file), `例外清單裡的 ${file} 不存在`);
      t.ok(typeof ex.reason === "string" && ex.reason.length >= 10, `${file} 的例外要寫原因`);
    }
  },
};
