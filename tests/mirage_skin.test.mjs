// 幻膚（src/sim/mirage_skin.js、src/content/mirage_skins.js）：整局選項與區域池、生成擲骰（同種子同結果）、
// 共用的護盾／破碎、六種幻膚各自的效果、英雄身上的迷惘（治療減少）與清明之星、舊存檔相容。
import { createContent } from "../src/content/index.js";
import { newRun, roomSetup, enterNode } from "../src/run/run.js";
import { validateRun } from "../src/run/save.js";
import { isAdjacent } from "../src/run/mapgen.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { dealDamage, heal, addShield } from "../src/sim/combat.js";
import { recordRun, replayRun } from "./harness.mjs";
import { mirageZonePool, mirageRoomConfig, applyMirageSkin, tickMirage, addDelusional, mirageDefaultOn } from "../src/sim/mirage_skin.js";

const content = createContent();
const SKINS = content.all("mirage").map((d) => d.id);
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });

/** 空房間（沒有波次），英雄站在中間；mirage＝房間的幻膚設定。 */
function room({ heroId = "hero.verdedge", mirage = null, stars = [] } = {}) {
  const eq = newRun(content, { seed: 1, heroId }).equipment;
  const w = createWorld({
    content, roomId: "room.ink_cloister", roomSeed: 11, nodeType: "combat", depth: 1, mirage,
    encounter: { kind: "waves", scale: { hp: 1, damage: 1 }, initialDelay: 99, waves: [] },
    heroSetup: { heroId, equipment: eq, hp: null, stars },
  });
  w.eventLog = [];
  return w;
}
/** 在英雄旁邊放一隻（已出生完的）敵人，可選擇直接披上幻膚。 */
function enemyNear(w, skin = null, id = "enemy.bristlefoot", dx = 2) {
  const e = createEnemy(w, id, w.hero.x + dx, w.hero.y, { scale: { hp: 1, damage: 1 }, mirage: false });
  e.spawning = false;
  if (skin) applyMirageSkin(w, e, skin);
  return e;
}
const hitHero = (w, source, base = 5) => { w.hero.invulnUntil = 0; return dealDamage(w, { source, target: w.hero, base, type: "physical" }); };
const events = (w, kind) => w.eventLog.filter((ev) => ev.kind === kind);

export default {
  "六種幻膚都載入；整局選項：困難預設開、普通預設關，可手動覆寫；關閉時 run 不寫欄位（舊存檔相容）"(t) {
    t.eq(SKINS.length, 6);
    t.ok(mirageDefaultOn("hard") && mirageDefaultOn("nightmare") && !mirageDefaultOn("normal") && !mirageDefaultOn("easy"));
    t.eq(newRun(content, { seed: 3, heroId: "hero.verdedge", difficulty: "hard" }).mirageSkin, true);
    t.ok(!("mirageSkin" in newRun(content, { seed: 3, heroId: "hero.verdedge" })), "普通：沒有欄位");
    t.ok(!("mirageSkin" in newRun(content, { seed: 3, heroId: "hero.verdedge", difficulty: "hard", mirageSkin: false })), "手動關");
    t.eq(newRun(content, { seed: 3, heroId: "hero.verdedge", mirageSkin: true }).mirageSkin, true, "手動開");
    // 舊存檔（沒有 mirageSkin）照樣通過驗證，房間沒有幻膚
    const old = newRun(content, { seed: 3, heroId: "hero.verdedge", difficulty: "hard" });
    delete old.mirageSkin;
    t.eq(validateRun(content, old), []);
    const next = old.map.nodes.find((n) => isAdjacent(old.map, old.currentNode, n.index) && n.type === "combat");
    t.eq(enterNode(content, old, next.index).mirage, null);
  },
  "區域池（規格 RefreshPool）：同種子同結果；第一區＝迷惘＋一個 tier 0，第二區兩個隨機（多種子合起來六種都會出現）"(t) {
    t.eq(mirageZonePool(content, 42, 0), mirageZonePool(content, 42, 0));
    const seen = new Set();
    for (let seed = 1; seed <= 60; seed++) {
      const a = mirageZonePool(content, seed, 0);
      t.eq(a.length, 2);
      t.eq(a[0], "mirage.delusion");
      t.eq(content.get(a[1]).tier, 0, `seed ${seed}`);
      t.ok(a[1] !== "mirage.delusion");
      const b = mirageZonePool(content, seed, 1);
      t.eq(b.length, 2);
      t.ok(b[0] !== b[1], "不重複");
      b.forEach((id) => seen.add(id));
    }
    t.eq([...seen].sort(), [...SKINS].sort(), "第二區池涵蓋六種");
  },
  "房間機率：第一區 10%、強敵試煉 +25%（規格不限基礎機率）、獵殺等級 5 +20%；沒開＝null"(t) {
    const run = newRun(content, { seed: 5, heroId: "hero.verdedge", mirageSkin: true });
    const entry = { roomSeed: 99, hunted: false, huntLevel: 0 };
    const node = { mods: [] };
    t.ok(Math.abs(mirageRoomConfig(content, run, node, entry).chance - 0.1) < 1e-9);
    t.ok(Math.abs(mirageRoomConfig(content, run, { mods: ["roommod.challenging_fight"] }, entry).chance - 0.35) < 1e-9);
    t.ok(Math.abs(mirageRoomConfig(content, run, node, { ...entry, hunted: true, huntLevel: 5 }).chance - 0.3) < 1e-9);
    run.zoneIndex = 1;
    t.ok(Math.abs(mirageRoomConfig(content, run, node, entry).chance - 0.2) < 1e-9, "第二區 20%");
    t.eq(mirageRoomConfig(content, { ...run, mirageSkin: undefined }, node, entry), null);
    // roomSetup 帶出設定（已清的房間不擲）
    const r2 = newRun(content, { seed: 5, heroId: "hero.verdedge", mirageSkin: true });
    const n2 = r2.map.nodes.find((n) => isAdjacent(r2.map, r2.currentNode, n.index) && n.type === "combat");
    const setup = enterNode(content, r2, n2.index);
    t.ok(setup.mirage && setup.mirage.pool.includes("mirage.delusion"));
    t.eq(roomSetup(content, r2).mirage.seed, setup.mirage.seed, "同一次進房＝同種子");
  },
  "生成擲骰：同房間種子同結果、不碰 world.rng；首領、小頭目、次級怪不會披上"(t) {
    const run = (seed) => {
      const w = room({ mirage: { seed, chance: 0.5, pool: ["mirage.delusion", "mirage.oblivion", "mirage.armor"] } });
      const before = JSON.stringify(w.rng);
      const out = [];
      for (let i = 0; i < 30; i++) out.push(createEnemy(w, "enemy.bristlefoot", 5 + (i % 6), 5 + Math.floor(i / 6)).mirage?.id ?? null);
      t.eq(JSON.stringify(w.rng), before, "world.rng 沒被動到");
      return out;
    };
    const a = run(7), b = run(7), c = run(8);
    t.eq(a, b);
    t.notEq(a, c);
    t.ok(a.some(Boolean) && a.some((x) => !x), "約一半");
    const w = room({ mirage: { seed: 1, chance: 1, pool: ["mirage.armor"] } });
    t.ok(!createEnemy(w, "enemy.buttonback", 6, 6).mirage, "次級怪");
    t.ok(!createEnemy(w, "enemy.bristlefoot", 6, 7, { miniBoss: true }).mirage, "小頭目");
    t.ok(!createEnemy(w, "enemy.riftcrown", 6, 8).mirage, "首領");
    t.ok(!createEnemy(w, "enemy.bristlefoot", 6, 9, { mirage: false }).mirage, "召喚物（mirage:false）");
    t.ok(createEnemy(w, "enemy.bristlefoot", 7, 9).mirage, "一般怪");
    // 沒開幻膚：完全沒有
    const off = room();
    t.ok(!createEnemy(off, "enemy.bristlefoot", 6, 6).mirage);
  },
  "共用：生命上限 ×0.35、護盾＝原生命 ×1.75、不可阻擋；護盾打破 → 幻膚消失、生命上限恢復（比例不變）、暈眩"(t) {
    const w = room();
    const e = enemyNear(w);
    const max = e.maxHp;
    applyMirageSkin(w, e, "mirage.armor");
    t.eq(e.maxHp, Math.round(max * 0.35));
    t.ok(Math.abs(e.shields[0].amount - max * 1.75) < 1e-6);
    t.ok(e.unstoppable);
    dealDamage(w, { source: w.hero, target: e, base: max * 1.0, type: "true" });
    t.ok(e.mirage && e.hp === e.maxHp, "護盾吸收，生命不動");
    dealDamage(w, { source: w.hero, target: e, base: max * 0.75 + 1, type: "true" });
    t.ok(!e.mirage, "幻膚消失");
    t.eq(e.maxHp, max);
    t.ok(e.hp < max && e.hp > max * 0.9, `溢出的 1 點按比例：${e.hp}/${max}`);
    t.ok(!e.unstoppable && e.statuses.stun, "破碎暈眩");
    t.eq(events(w, "mirage.break").length, 1);
  },
  "迷惘：特殊攻擊丟出拋物線飛彈（預警圈）；打中近戰英雄 +30 層、遠程 +90 層（上限 90），治療 −層數%、持續 4+0.03×層"(t) {
    const w = room();
    const e = enemyNear(w, "mirage.delusion");
    e.mirage.nextSpecial = 0;
    tickMirage(w);
    t.eq(events(w, "mirage.missile").length, 1);
    const area = w.entities.find((x) => x.type === "area" && x.tags.skill === "mirage.delusion");
    t.ok(area && area.style === "mirage" && area.shape.r > 0);
    hitHero(w, e);
    const d = w.hero.statuses.delusional;
    t.eq(d.stacks, 30, "近戰 30");
    t.eq(d.until - w.tick, Math.round((4 + 0.03 * 30) * 60));
    w.hero.hp = 100;
    heal(w, w.hero, 100);
    t.ok(Math.abs(w.hero.hp - 170) < 1e-6, `治療 −30%：${w.hero.hp}`);
    hitHero(w, e); hitHero(w, e); hitHero(w, e);
    t.eq(w.hero.statuses.delusional.stacks, 90, "上限 90");
    // 遠程英雄一次 90
    const w2 = room({ heroId: "hero.flinttrail" });
    const e2 = enemyNear(w2, "mirage.delusion");
    hitHero(w2, e2);
    e2.alive = false;
    t.eq(w2.hero.statuses.delusional.stacks, 90);
    // 時間到就消失
    for (let i = 0; i < 60 * 8; i++) stepWorld(w2, idle());
    t.ok(!w2.hero.statuses.delusional, "到時間消失");
  },
  "忘語：球會變大、0.8 秒內不撞人、傷害＝英雄最大生命 5%→25%；打中英雄封語 3 秒（Q/W/E/R 不能放，普攻與迴避可以）"(t) {
    const w = room();
    const e = enemyNear(w, "mirage.oblivion", "enemy.bristlefoot", 4);
    e.statuses = { ...e.statuses, stun: { until: w.tick + 600 } }; // 讓牠站著不動，只看球
    e.mirage.nextSpecial = 0;
    tickMirage(w);
    const orb = w.entities.find((x) => x.type === "projectile" && x.mirageOrb);
    t.ok(orb && orb.r === 0.4 && orb.passWalls, "減速、穿牆的球");
    const hp0 = w.hero.hp;
    let hitTick = -1;
    for (let i = 0; i < 120 && hitTick < 0; i++) { stepWorld(w, idle()); if (w.hero.hp < hp0) hitTick = i; }
    t.ok(hitTick >= 47, `0.8 秒寬限才撞到（第 ${hitTick} tick）`);
    t.ok(hp0 - w.hero.hp >= w.hero.maxHp * 0.05 - 1, "至少 5% 最大生命");
    t.ok(w.hero.statuses.silenced, "封語");
    // 封語：Q 放不出來；結束後可以
    const q = w.hero.skills.q;
    const cd0 = JSON.stringify(q.state);
    stepWorld(w, idle({ q: true }));
    t.eq(w.hero.action?.slot === "q", false, "封語中 Q 沒反應");
    t.eq(JSON.stringify(q.state), cd0);
    w.hero.statuses.silenced.until = w.tick; stepWorld(w, idle());
    for (let i = 0; i < 30; i++) stepWorld(w, idle({ q: i === 0 }));
    t.ok(JSON.stringify(q.state) !== cd0 || events(w, "skill.fx").length > 0, "封語結束後 Q 可以放");
  },
  "重壓：蓄力 1.5 秒（跟著怪物）後爆開；打中英雄暈眩 0.75 秒，每隻怪 2 秒一次"(t) {
    const w = room();
    const e = enemyNear(w, "mirage.oppression");
    e.mirage.nextSpecial = 0;
    e.action = null;
    tickMirage(w);
    const area = w.entities.find((x) => x.type === "area" && x.tags.skill === "mirage.oppression");
    t.ok(area && area.follow && area.hitTick - w.enemyClock === 90, "1.5 秒後、跟著怪物");
    hitHero(w, e);
    t.ok(w.hero.statuses.stun && w.hero.statuses.stun.until - w.tick === 45, "暈眩 0.75 秒");
    delete w.hero.statuses.stun;
    hitHero(w, e);
    t.ok(!w.hero.statuses.stun, "2 秒內不再暈");
    w.tick += 130;
    hitHero(w, e);
    t.ok(w.hero.statuses.stun, "2 秒後再暈");
  },
  "碎岳：英雄在 6.5 格內時停下踩出長條震波；打中英雄擊退 2 格、有護盾就整個打碎並暈眩 0.75 秒"(t) {
    const w = room();
    const e = enemyNear(w, "mirage.pulverization", "enemy.bristlefoot", 3);
    e.mirage.nextSpecial = 0;
    tickMirage(w);
    const area = w.entities.find((x) => x.type === "area" && x.tags.skill === "mirage.pulverization");
    t.ok(area && area.shape.kind === "rect" && e.action?.name === "mirageStomp", "停下踩震波");
    addShield(w, w.hero, 50, 5);
    hitHero(w, e);
    t.ok(w.hero.knock && Math.abs(w.hero.knock.remaining - 2) < 1e-6, "擊退 2 格");
    t.eq(w.hero.shields.length, 0, "護盾打碎");
    t.ok(w.hero.statuses.stun, "暈眩");
    t.eq(events(w, "mirage.shieldBreak").length, 1);
  },
  "聖庇：5.5 格內的其他怪物得到庇護（免疫傷害，連線）；聖庇的護盾破了 → 庇護解除"(t) {
    const w = room();
    const s = enemyNear(w, "mirage.sanctification", "enemy.bristlefoot", 3);
    const ally = enemyNear(w, null, "enemy.mossbladder", 5);
    const far = enemyNear(w, null, "enemy.mossbladder", -9);
    tickMirage(w);
    t.ok(ally.statuses.mirageProtected && !far.statuses.mirageProtected, "近的有、遠的沒有");
    t.eq(dealDamage(w, { source: w.hero, target: ally, base: 100, type: "true" }), null, "免疫傷害");
    t.eq(ally.hp, ally.maxHp);
    dealDamage(w, { source: w.hero, target: s, base: s.mirage.shieldMax + 1, type: "true" });
    t.ok(!s.mirage && !ally.statuses.mirageProtected, "破碎 → 解除");
    t.ok(dealDamage(w, { source: w.hero, target: ally, base: 10, type: "true" }), "又打得到了");
  },
  "清明之星：擋下第一次迷惘（0.55 秒內的也擋），冷卻 15 秒後再擋一次；沒裝星照常"(t) {
    const w = room({ stars: [{ id: "star.ignore_delusion", level: 1 }] });
    t.ok(!content.get("star.ignore_delusion").unavailable, "星座盤可以裝");
    t.ok(w.hero.ignoreDelusion, "處理器有套用");
    t.eq(addDelusional(w, w.hero, 30), null, "第一次被擋");
    w.tick += 20;
    t.eq(addDelusional(w, w.hero, 30), null, "0.55 秒內也擋");
    w.tick += 60;
    t.ok(addDelusional(w, w.hero, 30), "之後就中了");
    delete w.hero.statuses.delusional;
    w.tick += 60 * 16;
    t.eq(addDelusional(w, w.hero, 30), null, "冷卻好了再擋");
    t.eq(events(w, "mirage.delusionIgnored").length, 3);
    const plain = room();
    t.ok(addDelusional(plain, plain.hero, 30), "沒裝星");
  },
  "困難整局可重播：錄製 → 重播（含遭遇中重新整理讀檔）房間雜湊與存檔雜湊一致，且真的出現幻膚"(t) {
    const rec = recordRun({ seed: 202, difficulty: "hard", picks: { q: "skill.lunge", r: "skill.resolve", identity: "skill.guardedge" }, botOptions: { skill: 1 }, stopAfterRooms: 5 });
    const applied = rec.summary.rooms.reduce((n, r) => n + (r.counts["mirage.apply"] ?? 0), 0);
    t.ok(rec.session.run.mirageSkin && applied > 0, `出現幻膚 ${applied} 次`);
    const roomStep = rec.script.steps.findIndex((st, i) => st.type === "room" && rec.summary.rooms[rec.script.steps.slice(0, i).filter((x) => x.type === "room").length]?.counts["mirage.apply"]);
    const keyOf = (s) => JSON.stringify(s.rooms.map((x) => [x.roomId, x.key, x.hitTotal, x.rngState]));
    for (const refreshes of [[], roomStep >= 0 ? [{ stepIndex: roomStep, atTick: 120 }] : []]) {
      const rep = replayRun(rec.script, { refreshes });
      t.eq(rep.summary.finalSaveHash, rec.summary.finalSaveHash, `存檔雜湊（重新整理 ${refreshes.length}）`);
      if (!refreshes.length) { t.eq(keyOf(rep.summary), keyOf(rec.summary)); t.eq(rep.summary.saveHashes, rec.summary.saveHashes); }
    }
  },
  "完整房間：開了幻膚的房間跑一段不出錯、敵人照常被打倒"(t) {
    const eq = newRun(content, { seed: 2, heroId: "hero.verdedge" }).equipment;
    const w = createWorld({
      content, roomId: "room.ink_cloister", roomSeed: 3, nodeType: "combat", depth: 1,
      mirage: { seed: 5, chance: 1, pool: SKINS },
      encounter: { kind: "waves", scale: { hp: 1, damage: 0.2 }, initialDelay: 0.1, waves: [{ enemies: ["enemy.bristlefoot", "enemy.mossbladder", "enemy.slatepincer", "enemy.rentsleeve", "enemy.hookspear", "enemy.inkeave"].map((id) => ({ id })), nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
      heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null },
    });
    w.eventLog = [];
    for (let i = 0; i < 60 * 30; i++) {
      stepWorld(w, idle({ my: i < 40 ? -1 : 0, attack: true, ax: 0, ay: -1 }));
      w.hero.hp = w.hero.maxHp;
      if (i % 30 === 0) for (const e of w.entities) if (e.alive && e.type === "enemy" && !e.spawning) { e.invulnUntil = 0; dealDamage(w, { source: w.hero, target: e, base: 25, type: "true" }); }
    }
    t.ok(events(w, "mirage.apply").length >= 5, "都披上了");
    t.ok(events(w, "mirage.break").length >= 3, `有打破（${events(w, "mirage.break").length}）`);
    t.ok(!w.entities.some((e) => e.alive && e.type === "enemy"), "全部打倒");
  },
};
