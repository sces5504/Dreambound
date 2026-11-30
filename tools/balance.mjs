// 平衡模擬（開發工具）：用不同「技巧」的機器人跑多個種子，統計勝率、首領戰時間、受傷量。
// 用法：node tools/balance.mjs [種子數=8] [難度=normal，可用逗號列多個]
// skill = 機器人看見並閃避危險的比例（1 = 完美；0.6 約為普通玩家）。

import { recordRun } from "../tests/harness.mjs";

const seeds = Number(process.argv[2] ?? 8);
// 起始技能組合（技能槽 1、技能槽 4、被動），對應 heroes.js 的 slots 候選
const builds = {
  "躍刺＋凜決": { q: "skill.lunge", r: "skill.resolve", identity: "skill.guardedge" },
  "閃刺＋迎刃": { q: "skill.fleche", r: "skill.riposte", identity: "skill.vanguard" },
};
const difficulties = (process.argv[3] ?? "normal").split(","); // 例：node tools/balance.mjs 6 easy,normal
for (const difficulty of difficulties) for (const skill of [1, 0.75, 0.55]) {
  for (const [name, picks] of Object.entries(builds)) {
    let wins = 0, bossTicks = 0, bossFights = 0, taken = 0, deaths = [], roomsDone = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const { summary } = recordRun({ seed: seed * 101, picks, difficulty, botOptions: { skill } });
      const r = summary.result;
      if (r.outcome === "victory" || (r.loopIndex ?? 0) >= 1) wins++; // 打完寂鐘原走一般出口會進第 2 週目（src/run/loop.js）：進到第 2 週目也算通關
      else deaths.push(summary.roomOrder.at(-1).replace("room.", ""));
      const boss = summary.rooms.find((x) => x.roomId === "room.riftcrown_clearing");
      if (boss) { bossTicks += boss.ticks; bossFights++; }
      taken += r.stats.damageTaken;
      roomsDone += r.roomsCleared;
    }
    console.log(`${difficulty} skill ${skill} ${name} 勝率 ${(wins / seeds * 100).toFixed(0).padStart(3)}%  首領戰平均 ${(bossTicks / Math.max(1, bossFights) / 60).toFixed(0)}s  平均受傷 ${(taken / seeds).toFixed(0)}  平均清房 ${(roomsDone / seeds).toFixed(1)}  陣亡於 ${deaths.join(",")}`);
  }
}
