// 多英雄測試用的房間：用正常的一局流程（session）走到指定的房間，再用同一份房間設定建一個「多位英雄」的 world。
// strict＝讀 world.hero 卻沒有指定是哪位英雄就丟錯（src/sim/heroes.js 規則 4），用來抓漏改的地方。
// 呼叫者：tests/multi_hero.test.mjs。

import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { roomSetup, newRun, heroSetupOf } from "../src/run/run.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { withHero } from "../src/sim/heroes.js";
import { autopilot } from "../src/bot/autopilot.js";
import { chooseNextNode } from "../src/bot/route.js";

export const content = createContent();

/**
 * 建一個多英雄房間。heroIds：每位英雄的角色（第一位用來走流程）；dev：進房前的測試指令（zone／boss／fight）；
 * 沒給 dev 就選地圖上的下一個節點。回傳 world（已開 strictHero）。
 */
export function multiWorld({ heroIds, seed = 11, difficulty = "normal", dev = [], god = false, strict = true }) {
  const session = createSession({ content, storage: createMemoryStorage() });
  session.newRun({ seed, heroId: heroIds[0], difficulty });
  for (const op of dev) { const r = session.dev(op); if (r && r.ok === false) throw new Error(`測試指令失敗 ${JSON.stringify(op)}：${r.reason}`); }
  if (session.view === "map") session.chooseNode(chooseNextNode(session.run, { targetRooms: 7 }));
  const setup = roomSetup(content, session.run);
  const others = heroIds.slice(1).map((heroId, i) => { const run = newRun(content, { seed: seed + 1 + i, heroId, difficulty }); return heroSetupOf(run, run.hp); });
  const world = createWorld({ ...setup, heroSetups: [setup.heroSetup, ...others] });
  world.devGod = god;
  world.strictHero = strict;
  return world;
}

/** 每位英雄各用機器人算一個命令（機器人讀 world.hero → 用 withHero 指定是哪一位）。 */
export const botCommands = (world) => world.heroes.map((h) => (h.alive ? withHero(world, h, () => autopilot(world)) : null));

/** 跑 n 個 tick（或到房間清空）。onTick(world) 可選。 */
export function runTicks(world, n, { untilCleared = false, commands = botCommands, onTick = null } = {}) {
  for (let t = 0; t < n; t++) {
    stepWorld(world, commands(world));
    world.events.length = 0;
    onTick?.(world);
    if (untilCleared && world.flags.cleared) break;
    if (world.heroes.every((h) => !h.alive)) break;
  }
  return world;
}

/** 目前狀態的文字摘要（比對兩次執行是否一樣）。 */
export const digest = (world) => world.entities.map((e) => `${e.id},${e.type},${e.x},${e.y},${e.hp ?? ""},${e.alive ? 1 : 0}`).join("|") + `#${world.rng.s.join(",")}/${world.rng.draws}`;
