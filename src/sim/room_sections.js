// 原版房間的區段戰鬥（規格 COMBAT_SECTIONS.md、ROOM_TRAVEL_BINDINGS.md）：
//   英雄第一次走進某個戰鬥區段 → 關上該區段的房門（Room_Barrier）→ 刷這個區段的波次 → 全滅 → 開門、區段清除；
//   所有戰鬥區段都清除 → 清房（祭壇、出口充能）。出口要走到旁邊按 F（規格 Rift_RoomExit 是互動；session.js onInteract 用 nearExit）。
//   島與島之間的傳送祭壇（規格 Shrine_Despair）：走上去就傳到對面的目標點。
// 呼叫者：encounter.js（startEncounterIfReady → startSectionIfEntered；clearRoom → finishSection）、world.js（每 tick tickSectionRoom）。

// 多人（docs/PLAN.md M4）：這個檔案目前只照顧第一位英雄（primaryHero）；要改成「每位英雄」。
import { emit, ticks } from "./world.js";
import { primaryHero } from "./heroes.js";
import { pointInPoly, nearestOpen, cellIndex } from "./room_grid.js";

const EXIT_RANGE = 1.8; // 離出口多近可以按 F 離開
const LINK_RANGE = 0.9; // 踩到傳送祭壇的距離
const LINK_COOLDOWN = 2; // 傳送後幾秒內不再觸發（規格單向門的 2 秒冷卻，假設沿用）

/** 這一場戰鬥用哪一組波次：第 k 個戰鬥區段用 encounter.sectionWaves[k]（run 層產生），沒有就用整房的波次。 */
function wavesFor(world, section) {
  const enc = world.encounter;
  const k = world.room.sections.filter((s) => s.combat).indexOf(section);
  enc.baseWaves = enc.baseWaves ?? enc.waves;
  return enc.sectionWaves?.[k] ?? enc.baseWaves;
}

/** 英雄走進還沒打過的戰鬥區段 → 開戰。回傳是否開戰了。 */
export function startSectionIfEntered(world) {
  const enc = world.encounter, room = world.room, hero = primaryHero(world);
  if (enc.state !== "idle" || enc.kind === "none" || world.flags.cleared) return false;
  if (!room.sections.some((s) => s.combat)) return startWithoutSection(world); // 沒有戰鬥區段的房間被當戰鬥房用（測試、測試控制台）
  const section = room.sections.find((s) => s.state === "idle" && pointInPoly(hero.x, hero.y, s.poly));
  if (!section) return false;
  section.state = "active";
  room.activeSection = section;
  setDoors(world, section, true);
  world.flags.sealed = true;
  if (enc.kind !== "boss") enc.waves = wavesFor(world, section);
  enc.state = "active";
  enc.timer = 0;
  enc.waveIndex = -1;
  enc.spawnQueue = [];
  enc.waveDelay = Math.max(1, ticks(enc.initialDelay ?? 0.5));
  emit(world, "door.seal", { section: section.index, doors: section.doors.map((d) => d.corners) });
  emit(world, "encounter.start", { kind: enc.kind, waves: enc.waves?.length ?? 1, section: section.index });
  return true;
}

function startWithoutSection(world) {
  const enc = world.encounter;
  world.flags.sealed = true;
  enc.state = "active";
  enc.timer = 0;
  enc.waveDelay = Math.max(1, ticks(enc.initialDelay ?? 0.5));
  emit(world, "encounter.start", { kind: enc.kind, waves: enc.waves?.length ?? 1, section: -1 });
  return true;
}

/**
 * 一個區段的波次打完時（encounter.js clearRoom 之前）呼叫：開門、標記清除。
 * 還有沒打過的戰鬥區段 → 回到等待狀態並回傳 true（還不清房）；全部打完回傳 false（照常清房）。
 */
export function finishSection(world) {
  const room = world.room, enc = world.encounter;
  const section = room.activeSection;
  if (section) {
    section.state = "cleared";
    setDoors(world, section, false);
    room.activeSection = null;
  }
  // 不是區段戰鬥結束的清房（房間修飾器自己的清房條件：遙憶、伏擊…）→ 整間清掉
  if (!section) { for (const s of room.sections) if (s.state === "idle") s.state = "cleared"; return false; }
  const left = room.sections.some((s) => s.state === "idle");
  if (!left || enc.kind === "boss") return false;
  world.flags.sealed = false;
  enc.state = "idle";
  emit(world, "section.clear", { section: section?.index ?? -1, left: room.sections.filter((s) => s.state === "idle").length });
  emit(world, "door.open", { section: section?.index ?? -1 });
  return true;
}

/** 開關某區段的房門格；關門時站在門上的實體推到區段裡最近的可走格（避免被關在門外打不到）。 */
function setDoors(world, section, closed) {
  const grid = world.room.grid;
  for (const i of section.doorCells) grid.closed[i] = closed ? 1 : 0;
  world.room.flows?.clear(); // 流場要重算
  if (!closed) return;
  const inside = new Set(section.cells);
  for (const e of world.entities) {
    if (!e.alive || e.type === "projectile") continue;
    const i = cellIndex(grid, e.x, e.y);
    if (i < 0 || !grid.closed[i]) continue;
    const p = nearestOpen(grid, e.x, e.y, { filter: (j) => inside.has(j) }) ?? nearestOpen(grid, e.x, e.y); // 推進戰鬥區段這一側（英雄與敵人都是）
    if (p) { e.x = p.x; e.y = p.y; }
  }
}

/** 每 tick：傳送祭壇。 */
export function tickSectionRoom(world) {
  const room = world.room, hero = primaryHero(world);
  if (!room.grid || !hero?.alive) return;
  // 出口：開了以後在旁邊按 F 離開——由 session.js onInteract 處理（旁邊沒有物品、祭壇等其他互動時才算，見 nearExit）
  // 傳送祭壇（單向：from → to）
  if (room.links.length && !(hero.linkUntil > world.tick) && !world.flags.sealed) {
    for (const l of room.links) {
      if (Math.hypot(hero.x - l.from.x, hero.y - l.from.y) > LINK_RANGE) continue;
      emit(world, "link.warp", { fromX: hero.x, fromY: hero.y, x: l.to.x, y: l.to.y });
      hero.x = l.to.x; hero.y = l.to.y;
      hero.linkUntil = world.tick + ticks(LINK_COOLDOWN);
      break;
    }
  }
}

/** 英雄離出口夠近、可以按 F 離開（HUD 提示、機器人用）。 */
export const nearExit = (world) => !!world.room.exitAt && world.flags.exitOpen && !world.flags.exitLocked && Math.hypot(primaryHero(world).x - world.room.exitAt.x, primaryHero(world).y - world.room.exitAt.y) <= EXIT_RANGE;
