// 戰鬥面的 bug（2026-12-02 全遊戲稽核抓到的）：別的技能動作中「再按」不能弄壞那個動作、升級不能洗掉暫時護甲、
// 護甲 −100 不能除以零、燃燒的跳傷害不給受擊無敵、裂界光束不穿牆、地面持續傷害 0.3 秒一跳。每個測試都用真的房間與真的技能處理器跑。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { gainExp, expToNext } from "../src/sim/progression.js";
import { dealDamage } from "../src/sim/combat.js";
import { applyElement } from "../src/sim/statuses.js";
import { rebuildHero } from "../src/sim/hero.js";
import { grantUnstoppable } from "../src/sim/skills/skill_kit.js";
import { wallDistance } from "../src/sim/batches/memories_rare_b_kit.js";
import { multiWorld } from "./multi_harness.mjs";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const foes = (w) => w.entities.filter((e) => e.type === "enemy" && e.alive);

/** 英雄帶指定的 Q／W 記憶站在林間房，旁邊一隻不會打人的怪。 */
function arena(heroId, { q = null, w = null } = {}) {
  const eq = structuredClone(newRun(content, { seed: 1, heroId }).equipment);
  eq.slots.q = q ? { uid: 91, id: q, level: 1 } : null;
  eq.slots.w = w ? { uid: 92, id: w, level: 1 } : null;
  eq.slots.e = eq.slots.r = null;
  const world = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 50, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }], nextAtPopulation: 0, timeout: 9999, spawnInterval: 0.05 }] },
    heroSetup: { heroId, equipment: eq, hp: null } });
  world.heroSetup = { heroId, equipment: eq, hp: null }; // 測試用：重建英雄（＝房內換配裝）時用同一份設定
  world.devGod = true;
  for (let i = 0; i < 130; i++) stepWorld(world, idle({ my: i < 40 ? -1 : 0 }));
  return world;
}
/** 跑 n 個 tick；press(i) 回傳這個 tick 按的鍵。怪每 20 tick 拉回英雄旁邊，瞄準牠。 */
function run(world, n, press = () => null) {
  for (let i = 0; i < n; i++) {
    const h = world.hero, e = foes(world)[0];
    if (e && i % 20 === 0) { e.x = h.x + 2.5; e.y = h.y; e.spawning = false; }
    stepWorld(world, idle({ ax: e?.x ?? h.x + 3, ay: e?.y ?? h.y, ...(press(i) ?? {}) }));
  }
}

const tests = {
  "裂界光束量牆的距離：原版房間的牆也算（原本只看矩形障礙，光束會穿牆）"(t) {
    const world = multiWorld({ heroIds: ["hero.verdedge"] }); // 一般流程走到的第一間原版房間
    t.ok(world.room.grid, "是原版房間（有可走格）");
    const h = world.heroes[0];
    for (let i = 0; i < 8; i++) {
      const d = wallDistance(world, h.x, h.y, (i / 8) * Math.PI * 2, 100);
      t.ok(d < 100, `方向 ${i}：${d.toFixed(1)} 格內有牆`);
    }
  },
  "鑄擲蓄力中按霜牙的第二段：蓄力不會被換掉，護甲與不可阻擋不會留在身上"(t) {
    const w = arena("hero.rimeforge", { q: "skill.forge_throw", w: "skill.frost_fang" });
    const armor = w.hero.armor;
    run(w, 400, (i) => ({ w: i === 5 || i === 45, q: i === 40 })); // 霜牙第一段 → 開始蓄鑄擲 → 再按霜牙
    t.eq([w.hero.armor, !!w.hero.unstoppable, Object.keys(w.hero.unstoppableHolds ?? {}).length], [armor, false, 0], "蓄力結束後護甲、不可阻擋都還原");
    t.ok(w.hero.skills.q.cooldownUntil > w.tick, "鑄擲有進冷卻（沒有變成可以無限重放）");
  },
  "兩個不可阻擋重疊：先結束的不會把另一個關掉，全部結束後也不會留著關不掉"(t) {
    // 限時（精華「壁壘印」那一類）＋持續（蓄力）：直接用共用函式疊起來檢查
    const w = arena("hero.rimeforge", { q: "skill.forge_throw" });
    const h = w.hero;
    grantUnstoppable(w, h, 1); // 1 秒
    run(w, 10, (i) => ({ q: i === 2 })); // 開始蓄鑄擲（持續型）
    t.ok(h.unstoppable, "兩個都在");
    run(w, 70); // 限時的到期，蓄力還在（鑄擲最多蓄 2 秒多）
    t.ok(h.action?.kind === "charge" && h.unstoppable, "限時的到期後，蓄力中仍然不可阻擋");
    run(w, 400);
    t.eq(!!h.unstoppable, false, "蓄力結束：解除");
    // 反過來：蓄力先結束，限時的還沒到
    run(w, 600); h.skills.q.cooldownUntil = 0;
    run(w, 5, (i) => ({ q: i === 2 }));
    grantUnstoppable(w, h, 10);
    run(w, 500);
    t.ok(h.action?.kind !== "charge" && h.unstoppable, `蓄力放完後，限時的還在（動作 ${h.action?.kind}，不可阻擋 ${h.unstoppable}）`);
    run(w, 120);
    t.eq(!!h.unstoppable, false, "限時的到期：解除");
  },
  "升級不洗掉身上的暫時護甲：效果到期後護甲回到基礎值，不會變成負的"(t) {
    const w = arena("hero.rimeforge", { q: "skill.forge_throw" });
    const h = w.hero, base = h.armor;
    run(w, 10, (i) => ({ q: i === 2 })); // 開始蓄力：護甲 +20
    const buffed = h.armor;
    t.ok(buffed > base, `蓄力中有護甲加成（${base} → ${buffed}）`);
    const before = h.stats.armor;
    gainExp(w, h, expToNext(h.level));
    const growth = h.stats.armor - before;
    t.eq(h.armor, buffed + growth, "升級：加成還在，再加上這一級的成長");
    run(w, 400);
    t.eq(h.armor, base + growth, "蓄力結束：回到基礎值");
  },
  "護甲 −100 以下：傷害最多 ×10，不會除以零一擊必死"(t) {
    const w = arena("hero.verdedge");
    w.devGod = false;
    const h = w.hero, e = foes(w)[0];
    for (const armor of [-100, -150]) {
      h.hp = h.maxHp = 100000; h.armor = armor; h.invulnUntil = 0;
      dealDamage(w, { source: e, target: h, base: 20, type: "physical", tags: { skill: "test" } });
      t.eq(100000 - h.hp, 200, `護甲 ${armor}：20 傷害 → 200`);
    }
  },
  "身上著火不會變成擋掉攻擊：燃燒的跳傷害不給受擊無敵"(t) {
    let landed = 0;
    for (let offset = 0; offset < 30; offset++) {
      const w = arena("hero.verdedge");
      w.devGod = false;
      const h = w.hero, e = foes(w)[0];
      h.hp = h.maxHp = 100000;
      applyElement(w, h, "fire", 1, e);
      for (let i = 0; i < 20 + offset; i++) stepWorld(w, idle());
      const before = h.hp;
      dealDamage(w, { source: e, target: h, base: 100, type: "physical", tags: { skill: "test" } });
      if (before - h.hp >= 50) landed++;
    }
    t.eq(landed, 30, "30 個不同時間點的攻擊全部命中");
  },
  "地面持續傷害（使用者指示 2026-12-03）：不給受擊無敵、每位英雄 0.3 秒吃一跳，所以傷害量不變、別的攻擊照樣打得到"(t) {
    const w = arena("hero.verdedge");
    w.devGod = false;
    const h = w.hero, e = foes(w)[0];
    h.hp = h.maxHp = 100000;
    let ground = 0, normal = 0;
    for (let i = 0; i < 180; i++) { // 3 秒：地面每 0.1 秒判一次（比 0.3 秒密），每秒一次普通攻擊（緊接在地面那一跳之後）
      if (i % 6 === 0 && dealDamage(w, { source: null, target: h, base: 10, type: "true", tags: { skill: "zone", dot: true } })) ground++;
      if (i % 60 === 7 && dealDamage(w, { source: e, target: h, base: 10, type: "true", tags: { skill: "test" } })) normal++;
      stepWorld(w, idle());
    }
    t.eq(normal, 3, "三次普通攻擊都打得到（原本會被地面那一跳給的受擊無敵擋掉）");
    t.ok(ground >= 7 && ground <= 10, `地面 3 秒吃到 ${ground} 跳（0.3 秒一跳＝最多 10 跳；普通攻擊給的受擊無敵會再擋掉幾跳）`);
    // 兩個不同的地面區域疊在一起：共用同一個 0.3 秒，不會變成兩倍
    const w2 = arena("hero.verdedge");
    w2.devGod = false;
    const h2 = w2.hero; h2.hp = h2.maxHp = 100000;
    let both = 0;
    for (let i = 0; i < 180; i++) {
      for (const skill of ["zoneA", "zoneB"]) if (i % 6 === 0 && dealDamage(w2, { source: null, target: h2, base: 10, type: "true", tags: { skill, dot: true } })) both++;
      stepWorld(w2, idle());
    }
    t.eq(both, 10, "兩個區域重疊 3 秒：一共 10 跳（跟一個區域一樣）");
  },
  "房內換配裝（重建英雄）之後，記憶照常運作：緋印照樣上流血、星聚的攻擊加成照樣生效"(t) {
    const bleeds = (rebuild) => {
      const w = arena("hero.verdedge", { q: "skill.crimson_mark" });
      if (rebuild) rebuildHero(w, w.heroSetup);
      w.eventLog = [];
      run(w, 200, (i) => ({ q: i === 5, attack: i > 10 && i < 120 }));
      return w.eventLog.filter((e) => e.kind === "hit" && e.tag === "crimsonMark").length;
    };
    const normal = bleeds(false);
    t.ok(normal > 0, `沒重建：緋印的流血有跳（${normal} 次）`);
    t.eq(bleeds(true), normal, "重建後一樣");
    const w = arena("hero.verdedge", { q: "skill.crimson_mark" });
    const before = w.hero.skills.q.state;
    rebuildHero(w, w.heroSetup);
    t.ok(w.hero.skills.q.state === before, "技能狀態是同一個物件（閉包、計時器都看得到）");
  },
};

export default tests;
