// 多人：敵人「範圍型」的攻擊要打到範圍裡的每一位英雄，不是只打牠瞄準的那一位（src/sim/heroes.js 的 hitHeroes）。
// 挑三種有代表性的「自己判定命中」的招式，兩位英雄都站在範圍裡，檢查兩位都中：
// 持續的地面區域（persistentZone）、衝撞路線（棘足的衝撞）、首領的全場判定（燧紋守者的封印崩解）。
// 單人的行為由 sp_baseline／replay 測試把關（一位英雄時 hitHeroes 就是原本的 world.hero）。

import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld, ticks } from "../src/sim/world.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { ENEMY_AI } from "../src/sim/enemies/index.js";
import { persistentZone } from "../src/sim/enemies/ink_enemies.js";
import { withEnemy, playersOf, standingOf } from "../src/sim/heroes.js";
import { newRun, heroSetupOf } from "../src/run/run.js";

const content = createContent();
const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
ENEMY_AI.modInert ??= { think: () => false, act: () => {} }; // 站著不動、不出招的敵人（當「範圍的來源」用）

/** 安靜的房間（沒有波次）＋兩位不會死的英雄，放在 spots 指定的位置。嚴格模式：沒指定英雄就讀 world.hero 會丟錯。 */
function arena(roomId, spots) {
  const setups = ["hero.verdedge", "hero.flinttrail"].map((heroId, i) => { const run = newRun(content, { seed: 3 + i, heroId }); return heroSetupOf(run, run.hp); });
  const world = createWorld({ content, roomId, roomSeed: 7, nodeType: "rest", depth: 0, encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: setups[0], heroSetups: setups });
  world.strictHero = true;
  world.devGod = true;
  world.heroes.forEach((h, i) => { h.x = spots[i][0]; h.y = spots[i][1]; });
  world.events.length = 0;
  return world;
}

/**
 * 跑到 done(hits) 為真或 seconds 秒到。回傳每位英雄被 tag 這招打中的次數 [第一位, 第二位]。
 * pin＝每個 tick 把英雄放回原位（被擊退、被推開也照樣站在範圍裡，結果才好讀）。
 */
function countHits(world, tag, seconds, { done = () => false, pin = null } = {}) {
  const hits = world.heroes.map(() => 0);
  for (let i = 0; i < ticks(seconds) && !done(hits); i++) {
    if (pin) world.heroes.forEach((h, k) => { h.x = pin[k][0]; h.y = pin[k][1]; h.knock = null; });
    stepWorld(world, world.heroes.map(() => idle));
    for (const ev of world.events.splice(0)) {
      if (ev.kind !== "hit" || ev.targetType !== "hero" || ev.tag !== tag) continue;
      hits[world.heroes.findIndex((h) => h.id === ev.targetId)]++;
    }
  }
  return hits;
}

const tests = {
  "持續的地面區域：站在同一個區域裡的兩位英雄，每一跳都各受一次傷"(t) {
    const spots = [[17, 22], [18.5, 22]];
    const world = arena("room.riftcrown_clearing", spots);
    const foe = createEnemy(world, "enemy.bristlefoot", 30, 22, {});
    foe.behavior = "modInert"; foe.spawning = false; foe.speed = 0;
    // 區域由敵人放（跟實戰一樣：計時器記下「這隻敵人」，執行時的焦點＝牠瞄準的那一位英雄）
    withEnemy(world, foe, () => persistentZone(world, foe, { x: 17.75, y: 22, r: 3, seconds: 2, tick: 0.5, damage: 5, tags: { skill: "inkRain" } }));
    const [a, b] = countHits(world, "inkRain", 2.5, { pin: spots });
    t.eq(a, 4, "第一位英雄：4 跳都中");
    t.eq(b, 4, "第二位英雄（不是敵人瞄準的那位）：4 跳也都中");
  },

  "衝撞路線：棘足衝撞時，路線上的兩位英雄各被撞一次"(t) {
    // 牠在右邊，兩位英雄排在同一條線上：近的那位是目標，遠的那位在牠衝過去的路上（衝撞距離 11）
    const world = arena("room.riftcrown_clearing", [[18, 22], [15, 22]]);
    const foe = createEnemy(world, "enemy.bristlefoot", 24, 22, {});
    foe.spawning = false;
    const [a, b] = countHits(world, "charge", 12, { done: (hits) => hits[0] > 0 && hits[1] > 0 });
    t.ok(a > 0, "目標被撞到");
    t.ok(b > 0, "站在衝撞路線上的隊友也被撞到");
  },

  "首領的全場判定：封印崩解的每一波，兩位不在安全圈裡的英雄都中"(t) {
    // 房間中央 (23, 18)。安全圈離目標至少 7.8、離中央至少 9，半徑最大 4 → 站在中央旁邊 1.5 的兩位英雄永遠不在安全圈裡。
    const spots = [[24.5, 18], [21.5, 18]];
    const world = arena("room.ink_throne", spots);
    const boss = createEnemy(world, "enemy.flintseal", 23, 18, {});
    boss.spawning = false;
    stepWorld(world, world.heroes.map(() => idle)); // 讓首領先初始化（大招上鎖），再把血壓到解鎖門檻以下 → 轉相 → 解鎖大招
    boss.hp = Math.round(boss.maxHp * 0.6);
    const waves = boss.moves.sealCollapse.waves;
    const [a, b] = countHits(world, "sealCollapse", 90, { done: (hits) => hits[0] >= waves || hits[1] >= waves, pin: spots });
    t.eq(a, waves, "第一位英雄：每一波都中");
    t.eq(b, waves, "第二位英雄（不是首領瞄準的那位）：每一波也都中");
  },

  "抓咬：燼角伏獸撲過來時，撲到的兩位英雄都被抓住、暈眩，每一口兩位都咬到"(t) {
    // 兩位英雄並排站在牠撲過來的路上（撲咬判定寬 3.2）
    const world = arena("room.riftcrown_clearing", [[18, 21.3], [18, 22.7]]);
    const foe = createEnemy(world, "enemy.emberhorn", 24.5, 22, {});
    foe.spawning = false;
    let stunned = [false, false];
    const hits = world.heroes.map(() => 0);
    // 三口裡的第二口會被「剛受傷的短暫無敵」擋掉（單人也是這樣）→ 每位實際中 2 口
    for (let i = 0; i < ticks(8) && hits.some((n) => n < 2); i++) {
      stepWorld(world, world.heroes.map(() => idle));
      world.heroes.forEach((h, k) => { if (h.statuses?.some?.((st) => st.id === "stun") || h.statuses?.stun) stunned[k] = true; });
      for (const ev of world.events.splice(0)) if (ev.kind === "hit" && ev.targetType === "hero" && ev.tag === "beastBite") hits[world.heroes.findIndex((h) => h.id === ev.targetId)]++;
    }
    t.eq(hits, [2, 2], "兩位被咬到的次數一樣（跟單人一樣是 2 口）");
    t.eq(stunned, [true, true], "兩位都被暈住");
  },

  "人數公式：playersOf＝沒離開的玩家數（倒地也算）、standingOf＝還站著的英雄數；單人永遠是 1"(t) {
    const world = arena("room.riftcrown_clearing", [[17, 22], [19, 22]]);
    t.eq([playersOf(world), standingOf(world)], [2, 2]);
    world.heroes[1].knockedOut = true;
    t.eq([playersOf(world), standingOf(world)], [2, 1], "倒地：玩家數不變，站著的少一位");
    world.heroes[1].knockedOut = false; world.heroes[1].left = true;
    t.eq([playersOf(world), standingOf(world)], [1, 1], "離開：兩個都不算");
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" });
    const solo = createWorld({ content, roomId: "room.riftcrown_clearing", roomSeed: 7, nodeType: "rest", depth: 0, encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: heroSetupOf(run, run.hp) });
    t.eq([playersOf(solo), standingOf(solo)], [1, 1], "單人");
  },
};

export default tests;
