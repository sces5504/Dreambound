// 原版房間的場景特效（一律 pixelfx，規則見 docs/FX_PIPELINE.md）：
//   區段房門關上時沿門線長出荊棘（nature/thorns）並一直亮著符文圈（arcane/rune-circle），打開時冒煙（spawn/poof）；
//   出口開啟後的傳送門（arcane/portal）；傳送祭壇（arcane/rune-circle）與傳送瞬間（blink-out／blink-in）。
// 狀態驅動：每幀比對 world 的房門／出口狀態，有變化才生成或停止特效（不靠事件，重新整理也正確）。
// 呼叫者：renderer.js（setWorld → reset；每幀 → update）、hd2d/view.js（同一份，接到新畫面的特效層 fx_layer.js 的 rc）。
// propFireFx（營火、火盆）、altarBeamFx（祭壇光柱）：兩套畫面共用；doorLine／pointsAlong：HD-2D 的房門荊棘（hd2d/room_objects.js）也用。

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

/** 場景物件的持續火焰（營火、火盆；1.10 renderer.setWorld）。rc＝共用畫面狀態（fx、asset、looping）；p＝{ kind, x, y }。兩套畫面共用。 */
export function propFireFx(rc, world, p) {
  if (p.kind === "campfire") rc.looping.set(`fire${p.x}`, rc.fx.spawn(rc.asset(world.roomId, "fire")?.effect ?? "fire/campfire", p.x * PX, p.y * PX + 2, { light: 0.35 }, { layer: "front" }));
  if (p.kind === "brazier") rc.looping.set(`fire${p.x}`, rc.fx.spawn("fire/brazier", p.x * PX, p.y * PX + 4, { light: 0.4 }, { layer: "front" }));
}

/** 祭壇的光柱（記憶祭壇金光、精華祭壇青光、首領之魂琥珀魂火）：亮著的祭壇沒有光柱就生成一個（每幀；1.10 draw_world.js 的更新步驟）。兩套畫面共用。 */
export function altarBeamFx(rc, world) {
  const shrine = world.loot.shrine;
  if (!shrine || !world.flags.altarReady) return;
  const a = shrine;
  const key = `altar${world.loot.node}`;
  if (!rc.looping.get(key) || rc.looping.get(key).fx.done()) { // 播完（用過）後同一個節點又出現祭壇（教學房的第二座）也會再亮
    const effect = rc.asset("*", "altar");
    const palette = shrine.type === "skill" ? ["#2a1a06", "#7a4e12", "#d49a3a", "#ffd27a", "#fff4d0"] : shrine.type === "bossSoul" ? ["#2a0e06", "#7a3010", "#e07a2a", "#ffc070", "#fff0d0"] : effect?.palette; // 首領之魂：琥珀魂火
    rc.looping.set(key, rc.fx.spawn(effect?.effect ?? "pickups/loot-beam", a.x * PX, a.y * PX - 6, { light: 0.45, ...(palette ? { palette } : {}) }, { until: () => !world.flags.altarReady || world.loot.node !== Number(key.slice(5)) }));
  }
}

/**
 * rc＝共用畫面狀態（fx、asset、looping）。runeSpacing＝關著的房門線上每幾格一個符文圈（舊畫面 3.2，同 1.10；
 * HD-2D 新畫面也是 3.2：hd2d/view.js 的 DOOR_RUNE_SPACING；#53 曾放寬到 5，2026-12-10 使用者說間隔太大改回）。
 */
export function createRoomFx(rc, { runeSpacing = 3.2 } = {}) {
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
          for (const p of pointsAlong(d.corners, runeSpacing)) { const inst = rc.fx.spawn("arcane/rune-circle", p.x * PX, p.y * PX, {}, { layer: "back" }); if (inst) list.push(inst); }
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
