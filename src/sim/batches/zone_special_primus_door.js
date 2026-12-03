// 樞光庭門廊的「敲門」（規格 behavior/csharp/Shrine_PrimusDoor.cs，數值 zone.pivotlight params.primusDoor）：
//   只能用一次（_didUse）→ 全員 Daze（delay＋2）→ delay 秒後全員暈 10 秒、門口範圍內的英雄被推離門 → 1 秒後播 director（演出）
//   → 完成回呼：解除暈眩、前往節點 2（本作：world.flags.exitReached，session 依房間出口的 next＝2 直接進首領房）。
// 呼叫者：src/run/session.js onInteract（原版房間的出口種類是 "primusDoor" 時，按 F 改呼叫這裡）。

import { emit, schedule } from "../world.js";
import { applyStatus } from "../statuses.js";
import { hitHeroes } from "../heroes.js";
import { startCutscene } from "../cutscene.js";

const ID = "trioath.door";

/** 敲門。回傳是否開始（已經敲過＝false）。 */
export function knockPrimusDoor(world) {
  if (world.primusDoor) return false;
  const P = world.content.get("zone.pivotlight").params.primusDoor;
  const door = world.room.exitAt;
  const state = (world.primusDoor = { start: world.tick, done: false });
  const heroes = () => hitHeroes(world).filter((h) => h?.alive); // 門前的每一位英雄（單人＝那一位）
  emit(world, "primusDoor.knock", { x: door.x, y: door.y });
  for (const h of heroes()) applyStatus(world, h, "stun", { duration: P.delay + P.dazeExtra, source: null }); // Daze（本作用暈眩表示動不了）
  schedule(world, P.delay, (w) => {
    for (const h of heroes()) {
      applyStatus(w, h, "stun", { duration: P.stun, source: null });
      const dx = h.x - door.x, dy = h.y - door.y, d = Math.hypot(dx, dy);
      if (d > P.range) continue;
      const dir = d > 0.01 ? Math.atan2(dy, dx) : Math.PI / 2; // 推離門（站在門上就往下推）
      h.knock = { dir, remaining: P.knockback, speed: P.knockback / P.knockbackTime };
    }
    schedule(w, P.directorDelay, (w2) => {
      startCutscene(w2, {
        id: ID, seconds: P.director, skippable: true, aiResumeDelay: 0,
        shots: [{ t: 0, focus: { x: door.x, y: door.y }, zoom: 1.35, ease: 1.2 }, { t: P.director - 1.2, focus: { x: door.x, y: door.y - 2 }, zoom: 1.7, ease: 1 }],
      });
      const poll = (w3) => {
        if (w3.cutscene?.id === ID) return schedule(w3, 1 / 60, poll);
        state.done = true;
        for (const h of heroes()) if (h.statuses?.stun) { delete h.statuses.stun; emit(w3, "status", { targetId: h.id, status: "stun", on: false }); } // 解除這次的暈眩
        w3.flags.exitReached = true; // 規格 LoadNode(to = 2)：session 走房間出口指定的下一個節點
      };
      schedule(w2, 1 / 60, poll);
    });
  });
  return true;
}
