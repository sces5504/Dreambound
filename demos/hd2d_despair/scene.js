// 環形預警對照頁（票 #54）的模擬場景：寂鐘原首領房＋裂冠地龍（真的模擬，tests/arena.mjs 的 bossArena，跟 tests/zone_despair.test.mjs 同一套）。
// 首領登場、鑽地到中央之後鎖住思考（不自己出招），頁面直接呼叫 AZURAK_MOVES.stompGlobal（環弧踐踏）。
// 「固定圖案」與「拿掉推鏡無敵」：把這隻首領自己的招式表換成一份複本，圖案表只剩選的那一個（放兩份：模擬的抽法會排除上一波，一份會一直抽不到）、只打一波。不改模擬的程式。
// 呼叫者：demos/hd2d_despair/page.js；tests/hd2d_despair_page.test.mjs。

import { bossArena, idle } from "../../tests/arena.mjs";
import { stepWorld } from "../../src/sim/world.js";
import { AZURAK_MOVES } from "../../src/sim/batches/zone_despair_boss.js";
import { hitsArcDonut, screenAngle } from "../../src/sim/batches/zone_despair_kit.js";

export const BOSS_ID = "enemy.despair_azurak";

/** 首領房，首領已經在場地中央、閒著、不會自己出招。回傳 { world, boss }。怪物傷害 ×0：英雄被打到不會痛（命中事件照樣有）。 */
export function despairWorld() {
  const world = bossArena(BOSS_ID, { room: "room.despair_greatbell", seed: 7, scale: { hp: 1, damage: 0 } });
  let boss = null;
  for (let i = 0; i < 60 * 9; i++) {
    stepWorld(world, idle({ my: i < 50 ? -1 : 0 }));
    boss = world.entities.find((e) => e.contentId === BOSS_ID && e.alive) ?? boss;
  }
  for (let i = 0; i < 60 * 30 && boss.action; i++) stepWorld(world, idle());
  lockBoss(boss);
  return { world, boss };
}

/** 不讓首領自己出招（思考與每一招的冷卻都鎖住）。 */
export function lockBoss(boss) {
  boss.ai.nextThink = Infinity;
  for (const k of Object.keys(boss.cooldowns)) boss.cooldowns[k] = Infinity;
}

/** 放一次環弧踐踏、固定第 idx 個圖案、一波。回傳這一波的圖案。 */
export function castPattern(world, boss, idx) {
  const m = boss.moves.stompGlobal;
  const pattern = (boss.ai.allPatterns ??= m.patterns)[idx];
  boss.moves = { ...boss.moves, stompGlobal: { ...m, patterns: [pattern, pattern], waveCount: 1, waveCountMagnitude: 0 } }; // 複本：共用的內容資料不動
  AZURAK_MOVES.stompGlobal(world, boss);
  lockBoss(boss);
  // 這一招開頭的推鏡（cameraCue，2.4 秒）給英雄 3 秒無敵，第一波在敵方時鐘 2.9 秒命中：英雄沒打出停頓時，第一波落在無敵裡（已知的設計，docs/PROGRESS.md 推鏡無敵那一條）。
  // 頁面只打一波，要看得到「真的被打到」，所以把這次推鏡的無敵拿掉（只改這一頁的世界）。
  for (const h of world.heroes) h.cameraInvulnUntil = 0;
  return pattern;
}

/** 這一招的時間點（tick，從施放那一刻算）：預警出現、命中。 */
export function castTimes(boss) {
  const m = boss.moves.stompGlobal;
  const call = Math.round(m.channel * 60), hit = call + Math.round(m.telegraph * 60);
  return { telegraph: call, hit, end: hit + Math.round((m.perWavePost + m.postDelay) * 60) };
}

/** 點 (x, y)（半徑 r）會不會被這個圖案打到：模擬命中用的同一個函式 hitsArcDonut（圖案裡任何一塊碰到就算）。 */
export const patternHits = (boss, pattern, x, y, r = 0) => pattern.some(([base, arc, inner, outer]) => hitsArcDonut(boss.x, boss.y, inner, outer, screenAngle(base), arc, x, y, r));
