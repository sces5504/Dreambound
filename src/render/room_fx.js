// 原版房間的場景特效（一律 pixelfx，規則見 docs/FX_PIPELINE.md）：
//   區段房門關上時沿門線長出荊棘（nature/thorns）並一直亮著符文圈（arcane/rune-circle），打開時冒煙（spawn/poof）；
//   出口開啟後的傳送門（arcane/portal）；傳送祭壇（arcane/rune-circle）與傳送瞬間（blink-out／blink-in）。
// 狀態驅動：每幀比對 world 的房門／出口狀態，有變化才生成或停止特效（不靠事件，重新整理也正確）。
// 呼叫者：renderer.js（setWorld → reset；每幀 → update）。doorLine／pointsAlong：HD-2D 的房門（hd2d/room_objects.js）也用。

import { PX } from "./ground.js";

export const ROOM_FX_NAMES = ["nature/thorns", "arcane/rune-circle", "spawn/poof", "arcane/portal", "arcane/blink-out", "arcane/blink-in"];

/** 房門的兩端點（方盒四角取最長邊的中線）。兩套畫面共用（HD-2D：hd2d/room_objects.js）。 */
export function doorLine(corners) {
  const [a, b, c, d] = corners;
  const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(d[0] - a[0], d[1] - a[1]);
  return l1 >= l2
    ? [[(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]]
    : [[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [(d[0] + c[0]) / 2, (d[1] + c[1]) / 2]];
}
/** 沿門線每 spacing 格取一點。兩套畫面共用。 */
export function pointsAlong(corners, spacing) {
  const [p, q] = doorLine(corners), len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const n = Math.max(1, Math.round(len / spacing));
  return Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return { x: p[0] + (q[0] - p[0]) * t, y: p[1] + (q[1] - p[1]) * t }; });
}

export function createRoomFx(rc) {
  let world = null, doorLoops = new Map(), exitLoop = null, linkLoops = [], warpSeen = null;
  rc.fx.preload?.(ROOM_FX_NAMES);

  function stopAll() {
    for (const list of doorLoops.values()) for (const inst of list) rc.fx.stop(inst);
    doorLoops = new Map();
    if (exitLoop) rc.fx.stop(exitLoop);
    exitLoop = null;
    for (const inst of linkLoops) rc.fx.stop(inst);
    linkLoops = [];
  }

  function reset(w) {
    stopAll();
    world = w?.room?.grid ? w : null;
    warpSeen = null;
    if (!world) return;
    for (const l of world.room.links) {
      const inst = rc.fx.spawn("arcane/rune-circle", l.from.x * PX, l.from.y * PX, {}, { layer: "back" });
      if (inst) linkLoops.push(inst);
    }
  }

  function update(w) {
    if (!w?.room?.grid) return;
    if (w !== world) reset(w);
    const room = w.room;
    // 房門：關著的區段 → 符文圈；剛關 → 荊棘；剛開 → 煙
    for (const s of room.sections) {
      const closed = room.activeSection === s && s.doors.length > 0;
      const has = doorLoops.has(s.index);
      if (closed && !has) {
        const list = [];
        for (const d of s.doors) {
          for (const p of pointsAlong(d.corners, 7)) rc.fx.spawn("nature/thorns", p.x * PX, p.y * PX, { count: 4 }, { layer: "front" });
          for (const p of pointsAlong(d.corners, 3.2)) { const inst = rc.fx.spawn("arcane/rune-circle", p.x * PX, p.y * PX, {}, { layer: "back" }); if (inst) list.push(inst); }
        }
        doorLoops.set(s.index, list);
      } else if (!closed && has) {
        for (const inst of doorLoops.get(s.index)) rc.fx.stop(inst);
        doorLoops.delete(s.index);
        for (const d of s.doors) for (const p of pointsAlong(d.corners, 3)) rc.fx.spawn("spawn/poof", p.x * PX, p.y * PX, {}, { layer: "front" });
      }
    }
    // 出口：開了以後是傳送門
    // 樞光庭門廊的門（exitKind "primusDoor"）：敲門前是地上的符文圈（門還關著），敲了才開成傳送門（src/sim/batches/zone_special_primus_door.js）
    const door = room.exitKind === "primusDoor", fxName = door && !w.primusDoor ? "arcane/rune-circle" : "arcane/portal";
    if (exitLoop && exitLoop.fxName !== fxName) { rc.fx.stop(exitLoop); exitLoop = null; }
    if (w.flags.exitOpen && !exitLoop) { exitLoop = rc.fx.spawn(fxName, room.exitAt.x * PX, room.exitAt.y * PX, {}, { layer: "back" }); if (exitLoop) exitLoop.fxName = fxName; }
    if (!w.flags.exitOpen && exitLoop) { rc.fx.stop(exitLoop); exitLoop = null; }
    // 傳送：英雄的傳送冷卻變了＝剛傳送
    const until = w.hero?.linkUntil ?? 0;
    if (warpSeen !== null && until !== warpSeen && until > w.tick) {
      rc.fx.spawn("arcane/blink-in", w.hero.x * PX, w.hero.y * PX, {}, { layer: "front" });
    }
    warpSeen = until;
  }

  return { reset, update };
}
