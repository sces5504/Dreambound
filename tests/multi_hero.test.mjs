// 多英雄的模擬基礎（多人 M1；src/sim/heroes.js）：world.heroes、焦點英雄 world.hero、敵人選目標、命中與擊殺算誰的、
// 計時器還原焦點、兩位英雄各自的命令、重播一致，以及「嚴格模式」掃過每個區域與首領（讀 world.hero 卻沒指定是誰就丟錯）。
// 單人行為不變由 tests/sp_baseline.test.mjs 負責；這裡只管多位英雄時算對人。

import { multiWorld, runTicks, botCommands, digest, content } from "./multi_harness.mjs";
import { stepWorld, schedule } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { rebuildHero } from "../src/sim/hero.js";
import { targetHero, nearestHero, withHero, withEnemy, heroesOf, primaryHero } from "../src/sim/heroes.js";
import { protectHeroFromCamera, startCutscene } from "../src/sim/cutscene.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { newRun, heroSetupOf } from "../src/run/run.js";

const PAIR = ["hero.verdedge", "hero.flinttrail"];
const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
const zone = (id) => ({ type: "zone", id });
/** 在英雄旁邊放一隻森林敵人（出生動畫跳過）。 */
function foeAt(world, x, y, id = "enemy.bristlefoot") {
  const e = createEnemy(world, id, x, y);
  e.spawning = false;
  return e;
}

export default {
  "一位英雄：world.hero 就是他（單人不受影響），沒有焦點也讀得到"(t) {
    const w = multiWorld({ heroIds: ["hero.verdedge"] });
    t.eq(w.heroes.length, 1);
    t.ok(w.hero === w.heroes[0] && primaryHero(w) === w.hero, "world.hero＝唯一的英雄");
    t.eq(w.unfocusedReads ?? 0, 0, "單人不算「沒指定」");
  },

  "兩位英雄：座位順序、各自的實體 id、出生位置排開；嚴格模式下沒指定英雄就讀 world.hero 會丟錯"(t) {
    const w = multiWorld({ heroIds: PAIR });
    const [a, b] = heroesOf(w);
    t.eq([a.contentId, b.contentId], PAIR, "照座位順序");
    t.ok(a.id !== b.id && a.team === "hero" && b.team === "hero");
    t.ok(Math.hypot(a.x - b.x, a.y - b.y) > 0.5, "第二位往旁邊排開");
    t.throws(() => w.hero, /沒有指定是哪一位/);
    t.ok(withHero(w, b, () => w.hero) === b, "withHero 指定之後讀得到");
    w.strictHero = false;
    t.ok(w.hero === a && w.unfocusedReads === 1, "正式遊戲：回傳第一位並記一筆（除錯用）");
  },

  "每位英雄吃自己的命令：一位往右走、一位不動"(t) {
    const w = multiWorld({ heroIds: PAIR });
    const [a, b] = w.heroes, ax = a.x, bx = b.x, by = b.y;
    for (let i = 0; i < 30; i++) stepWorld(w, [{ ...idle, mx: 1, ax: a.x + 5, ay: a.y }, { ...idle, ax: b.x, ay: b.y - 2 }]);
    t.ok(a.x > ax + 0.5, "第一位有移動");
    t.eq([b.x, b.y], [bx, by], "第二位沒動");
    stepWorld(w, { ...idle, mx: -1 }); // 只給一個命令＝第一位的；第二位沿用上一個輸入
    t.ok(a.input.mx === -1 && b.input.mx === 0);
  },

  "敵人選目標：最近的英雄；出招中不換；目標倒下才換；過了重新選敵時間換成更近的；不抽房間亂數"(t) {
    const w = multiWorld({ heroIds: PAIR });
    const [a, b] = w.heroes;
    a.x = 10; a.y = 10; b.x = 20; b.y = 10;
    const e = foeAt(w, 18, 10);
    t.ok(nearestHero(w, 18, 10) === b);
    t.ok(targetHero(w, e) === b, "選最近的");
    e.action = { name: "busy" };
    b.x = 40; e.retargetAt = 0;
    t.ok(targetHero(w, e) === b, "出招中不換目標");
    e.action = null;
    t.ok(targetHero(w, e) === a, "不在出招、到了重新選敵時間 → 換成更近的");
    t.ok(e.retargetAt > w.tick, "排了下一次重新選敵時間（1–4 秒）");
    a.alive = false;
    t.ok(targetHero(w, e) === b, "目標倒下 → 馬上換");
    const before = w.rng.draws; targetHero(w, e); e.retargetAt = 0; a.alive = true; targetHero(w, e);
    t.eq(w.rng.draws, before, "選目標不動房間的亂數");
    const solo = multiWorld({ heroIds: ["hero.verdedge"] });
    const e2 = foeAt(solo, 5, 5);
    t.ok(targetHero(solo, e2) === solo.heroes[0] && solo.targetRng === undefined && e2.targetHeroId === undefined, "單人：不記目標、不建亂數產生器");
  },

  "敵人只打牠的目標：第一位倒下後，第二位會受傷、房間照常進行"(t) {
    const w = multiWorld({ heroIds: PAIR });
    const [a, b] = w.heroes;
    runTicks(w, 600, { commands: botCommands, onTick: (x) => { if (x.entities.some((e) => e.alive && e.type === "enemy" && !e.spawning)) x.stop = true; } });
    a.alive = false; // 第一位退出戰鬥（M4 才有正式的倒地）
    const hpA = a.hp, hpB = b.hp;
    let hitB = 0;
    for (let i = 0; i < 1500 && b.alive; i++) {
      stepWorld(w, [null, { ...idle, ax: b.x, ay: b.y - 2 }]);
      for (const ev of w.events) if (ev.kind === "hit" && ev.targetId === b.id) hitB++;
      for (const ev of w.events) if (ev.kind === "hit" && ev.targetId === a.id) t.ok(false, "倒下的英雄不該再被打");
      w.events.length = 0;
    }
    t.ok(hitB > 0 && b.hp < hpB, "第二位被打到了");
    t.eq(a.hp, hpA, "第一位沒有再受傷");
  },

  "擊殺與命中效果算在出手的英雄頭上（召喚物算擁有者）"(t) {
    const w = multiWorld({ heroIds: PAIR });
    const [a, b] = w.heroes;
    const kills = { a: 0, b: 0 }, focusSeen = [];
    a.hooks.onKill.push(() => { kills.a++; });
    b.hooks.onKill.push((world) => { kills.b++; focusSeen.push(world.hero); });
    const e1 = foeAt(w, b.x + 1, b.y), e2 = foeAt(w, b.x + 2, b.y), e3 = foeAt(w, b.x + 3, b.y);
    dealDamage(w, { source: b, target: e1, base: 99999, type: "true" });
    t.eq(kills, { a: 0, b: 1 }, "第二位殺的＝第二位的擊殺效果");
    t.ok(focusSeen[0] === b, "擊殺效果裡 world.hero＝出手的英雄");
    dealDamage(w, { source: { type: "summon", team: "hero", ownerId: b.id, x: b.x, y: b.y }, target: e2, base: 99999, type: "true" });
    t.eq(kills, { a: 0, b: 2 }, "召喚物殺的算擁有者");
    dealDamage(w, { source: a, target: e3, base: 99999, type: "true" });
    t.eq(kills, { a: 1, b: 2 });
  },

  "敵人打英雄：受傷反應裡 world.hero＝被打的那位"(t) {
    const w = multiWorld({ heroIds: PAIR });
    const [a, b] = w.heroes;
    const e = foeAt(w, a.x + 1, a.y);
    e.targetHeroId = a.id; e.retargetAt = Infinity;
    let seen = null;
    b.incomingMods = [...(b.incomingMods ?? []), (world, target, hit, dealt) => { seen = world.hero; return dealt; }];
    withEnemy(w, e, () => dealDamage(w, { source: e, target: b, base: 5, type: "physical" })); // 敵人的目標是第一位，但這一下（範圍）打到第二位
    t.ok(seen === b, "反應算在被打的人身上，不是敵人的目標");
  },

  "計時器還原焦點：英雄排的＝那位英雄；敵人排的＝那隻敵人現在的目標"(t) {
    const w = multiWorld({ heroIds: PAIR });
    const [a, b] = w.heroes;
    const seen = {};
    withHero(w, b, () => schedule(w, 0.05, (world) => { seen.hero = world.hero; }));
    const e = foeAt(w, a.x + 1, a.y);
    e.targetHeroId = a.id; e.retargetAt = Infinity;
    withEnemy(w, e, () => schedule(w, 0.05, (world) => { seen.enemy = world.hero; }));
    e.targetHeroId = b.id; // 排程之後敵人換了目標
    for (let i = 0; i < 6; i++) stepWorld(w, [idle, idle]);
    t.ok(seen.hero === b, "英雄排的計時器");
    t.ok(seen.enemy === b, "敵人排的計時器用牠「現在」的目標");
    t.eq(w.focusStack.length, 0, "焦點堆疊有進有出");
  },

  "換配裝重建英雄：座位與實體 id 不變，另一位不受影響"(t) {
    const w = multiWorld({ heroIds: PAIR });
    const [a, b] = w.heroes, idB = b.id;
    const run = newRun(content, { seed: 3, heroId: PAIR[1] });
    const b2 = rebuildHero(w, heroSetupOf(run, run.hp), b);
    t.ok(w.heroes[0] === a && w.heroes[1] === b2 && b2 !== b && b2.id === idB && !b.alive);
    t.eq(w.entities.filter((e) => e.alive && e.type === "hero").length, 2);
  },

  "首領推鏡的鏡頭保護：每位英雄都有"(t) {
    const w = multiWorld({ heroIds: PAIR });
    protectHeroFromCamera(w, 1);
    t.ok(w.heroes.every((h) => h.cameraInvulnUntil > w.tick));
  },

  "兩位英雄、同樣的輸入 → 兩次執行完全一樣（可重播）"(t) {
    const run = () => digest(runTicks(multiWorld({ heroIds: PAIR }), 1500));
    t.eq(run(), run());
  },

  "嚴格模式掃過每個區域的戰鬥房（兩位機器人，各 30 秒）：沒有任何地方讀了「沒指定的英雄」"(t) {
    const cases = [
      [PAIR, []], [["hero.rimeforge", "hero.rivetshade"], [zone("zone.inkcourt")]], [["hero.leafstitch", "hero.mosswhisper"], [zone("zone.darkcave")]],
      [["hero.emberanvil", "hero.cinderloom"], [zone("zone.kilnridge")]], [["hero.verdedge", "hero.rimeforge"], [zone("zone.frostflint")]],
      [["hero.flinttrail", "hero.leafstitch"], [zone("zone.windmast")]], [["hero.rivetshade", "hero.emberanvil"], [zone("zone.hushbell")]],
    ];
    for (const [heroIds, dev] of cases) {
      const w = runTicks(multiWorld({ heroIds, dev, god: true }), 1800);
      t.eq(w.focusStack.length, 0, "焦點堆疊有進有出");
    }
  },

  "嚴格模式掃過每個首領與特殊首領（兩位機器人，各 30 秒）"(t) {
    const boss = { type: "boss" };
    const cases = [
      [PAIR, [boss]], [["hero.rimeforge", "hero.rivetshade"], [zone("zone.inkcourt"), boss]], [["hero.leafstitch", "hero.mosswhisper"], [zone("zone.darkcave"), boss]],
      [["hero.emberanvil", "hero.cinderloom"], [zone("zone.kilnridge"), boss]], [["hero.verdedge", "hero.rimeforge"], [zone("zone.frostflint"), boss]],
      [["hero.flinttrail", "hero.leafstitch"], [zone("zone.windmast"), boss]], [["hero.rivetshade", "hero.emberanvil"], [zone("zone.hushbell"), boss]],
      [["hero.cinderloom", "hero.verdedge"], [zone("zone.pivotlight"), boss]],
      ...["enemy.polaris", "enemy.maw_devourer", "enemy.obliviax_hunter", "enemy.erebos", "enemy.light_warden"].map((id) => [["hero.verdedge", "hero.mosswhisper"], [{ type: "fight", id }]]),
    ];
    for (const [heroIds, dev] of cases) runTicks(multiWorld({ heroIds, dev, god: true }), 1800);
  },

  "四位英雄也跑得動（嚴格模式，30 秒）"(t) {
    const w = runTicks(multiWorld({ heroIds: ["hero.verdedge", "hero.flinttrail", "hero.rimeforge", "hero.leafstitch"], god: true }), 1800);
    t.eq(w.heroes.length, 4);
  },

  "過場略過：多人要每位站著的英雄都按才略過（顯示票數）；單人按了就略過"(t) {
    const press = { ...idle, interact: true };
    const w = multiWorld({ heroIds: PAIR });
    startCutscene(w, { id: "test", seconds: 8 });
    stepWorld(w, [press, idle]);
    t.ok(w.cutscene && !w.cutscene.skipped && w.cutscene.votes.length === 1 && w.cutscene.need === 2, "一位按了：1／2，還沒略過");
    stepWorld(w, [press, idle]);
    t.eq(w.cutscene.votes.length, 1, "同一個人再按不重複算");
    stepWorld(w, [idle, press]);
    t.ok(w.cutscene?.skipped || !w.cutscene, "兩位都按了：略過");
    const solo = multiWorld({ heroIds: ["hero.verdedge"] });
    startCutscene(solo, { id: "test", seconds: 8 });
    stepWorld(solo, press);
    t.ok(solo.cutscene?.skipped || !solo.cutscene, "單人：按了就略過");
  },
};
