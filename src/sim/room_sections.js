// 原版房間的區段戰鬥（規格 COMBAT_SECTIONS.md、ROOM_TRAVEL_BINDINGS.md）：
//   英雄第一次走進某個戰鬥區段 → 關上該區段的房門（Room_Barrier）→ 刷這個區段的波次 → 全滅 → 開門、區段清除；
//   所有戰鬥區段都清除 → 清房（祭壇、出口充能）。出口要走到旁邊按 F（規格 Rift_RoomExit 是互動；session.js onInteract 用 nearExit）。
//   島與島之間的傳送祭壇（規格 Shrine_Despair）：走上去就傳到對面的目標點。
//   防呆（本作設計）：開戰中被關在門外、走不回來的敵人（傳送類招式落到門的另一邊）拉回戰鬥區，不然房間永遠清不了。
// 呼叫者：encounter.js（startEncounterIfReady → startSectionIfEntered；clearRoom → finishSection）、world.js（每 tick tickSectionRoom）。

import { emit, ticks } from "./world.js";
import { primaryHero, activeHeroes, presentHeroes } from "./heroes.js";
import { pointInPoly, nearestOpen, cellIndex, openCell } from "./room_grid.js";
import { flowField } from "./room_path.js";

const EXIT_RANGE = 1.8; // 離出口多近可以按 F 離開
const LINK_RANGE = 0.9; // 踩到傳送祭壇的距離
const STRANDED_EVERY = 30; // 每幾 tick 檢查一次有沒有敵人被關在門外（0.5 秒）
const STRANDED_GRACE = 3; // 連續幾秒都走不回來才拉（會自己傳送回來的敵人不用管）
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
  const enc = world.encounter, room = world.room;
  if (enc.state !== "idle" || enc.kind === "none" || world.flags.cleared) return false;
  if (!room.sections.some((s) => s.combat)) return startWithoutSection(world); // 沒有戰鬥區段的房間被當戰鬥房用（測試、測試控制台）
  // 誰算數：單人＝那位英雄；多人＝還能作戰的英雄（倒地的不算，規格 COOP_RULES 第 8 節）
  const multi = world.heroes.length > 1;
  const online = multi ? presentHeroes(world) : null;
  const heroes = multi ? (online.length ? online : activeHeroes(world)) : [primaryHero(world)]; // 多人：失聯的人不用到齊
  const inside = (s) => heroes.filter((h) => pointInPoly(h.x, h.y, s.poly));
  // 規格 CombatAreaActivateCondition：一般區段「第一位進入」就開戰；標了 everyone 的（首領房）要「全員到齊」
  const section = room.sections.find((s) => s.state === "idle" && (multi && s.everyone ? heroes.length > 0 && inside(s).length === heroes.length : inside(s).length > 0));
  if (!section) return false;
  // 多人：關門時還在外面的隊友不傳送（使用者 2026-12-03「讓大家自己走」；原本是拉到先進來的人旁邊）。
  // 假設：晚到的人（lateEntry）可以穿過這個區段關著的門走進來，進來之後就跟大家一樣出不去（tickLateEntry）。倒地、失聯的人也標，救起來、連回來之後一樣走進來。
  if (multi) for (const h of world.heroes) if (!pointInPoly(h.x, h.y, section.poly)) h.lateEntry = true;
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
  for (const h of world.heroes) if (h.lateEntry) delete h.lateEntry; // 門開了：不用再記誰晚到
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
    if (!e.alive || e.type === "projectile" || e.lateEntry) continue; // 晚到的英雄（還在區段外）：留在原地，自己走進來
    const i = cellIndex(grid, e.x, e.y);
    if (i < 0 || !grid.closed[i]) continue;
    const p = nearestOpen(grid, e.x, e.y, { filter: (j) => inside.has(j) }) ?? nearestOpen(grid, e.x, e.y); // 推進戰鬥區段這一側（英雄與敵人都是）
    if (p) { e.x = p.x; e.y = p.y; }
  }
}

/** 每 tick：傳送祭壇。 */
export function tickSectionRoom(world) {
  rescueStranded(world);
  tickLateEntry(world);
  if (world.heroes.length > 1) { for (const h of activeHeroes(world)) warpAtLink(world, h); return; } // 多人：每位英雄各自踩傳送祭壇
  warpAtLink(world, primaryHero(world));
}

/** 多人：晚到的英雄走進戰鬥區段（站在多邊形裡、而且不是門的格子上）→ 拿掉標記，門對他也關上。單人不會有這個標記。 */
function tickLateEntry(world) {
  if (world.heroes.length <= 1) return;
  const room = world.room, section = room.activeSection;
  for (const h of world.heroes) {
    if (!h.lateEntry) continue;
    if (!section) { delete h.lateEntry; continue; }
    const i = cellIndex(room.grid, h.x, h.y);
    if (i >= 0 && !room.grid.closed[i] && pointInPoly(h.x, h.y, section.poly)) delete h.lateEntry;
  }
}

/**
 * 開戰中的區段關著門：敵人如果跑到門外、而且走不回區段裡（傳送類的招式穿過門，例：幽晶碎核的「傳送拉開」），
 * 英雄打不到牠、房間清不了。每 0.5 秒檢查一次，連續 3 秒都這樣的敵人移到區段裡離牠最近的可走格（畫面播一次瞬移）。
 * 只管「閒著」的一般敵人：出招中、隱身、穿透、空中、出場中、被擊退中的先等牠閒下來；首領與首領房不管。
 * 在區段外但走得回來的（走廊）不算。平常沒有敵人在區段外時只查一次格子，不算路徑。
 */
function rescueStranded(world) {
  const room = world.room, grid = room.grid;
  if (!grid || world.tick % STRANDED_EVERY || world.nodeType === "boss") return; // 首領房不管：首領的召喚物、機關有自己的場地規則
  const section = room.sections.find((s) => s.state === "active" && s.doorCells?.length);
  if (!section) return;
  const inside = (section.cellSet ??= new Set(section.cells));
  let reach = null;
  for (const e of world.entities) {
    if (!e.alive || e.type !== "enemy" || e.boss) continue;
    const i = cellIndex(grid, e.x, e.y);
    let stranded = !inside.has(i);
    if (stranded) {
      reach ??= flowField(world, grid, section.cells.find((j) => openCell(grid, j)) ?? -1); // 從區段裡走得到哪些格
      stranded = i < 0 || reach[i] < 0;
    }
    if (!stranded) { if (e.strandedSince !== undefined) delete e.strandedSince; continue; }
    e.strandedSince ??= world.tick;
    if (world.tick - e.strandedSince < ticks(STRANDED_GRACE)) continue;
    if (e.action || e.hidden || e.phasing || e.airborne || e.spawning || e.knock || e.hittable === false) continue; // 等牠閒下來
    const p = nearestOpen(grid, e.x, e.y, { filter: (j) => inside.has(j) });
    if (!p) continue;
    delete e.strandedSince;
    emit(world, "enemy.blink", { entityId: e.id, fromX: e.x, fromY: e.y, toX: p.x, toY: p.y, style: "ink" });
    e.x = p.x; e.y = p.y;
  }
}

function warpAtLink(world, hero) {
  const room = world.room;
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
export const nearExit = (world, hero = world.focus || primaryHero(world)) => !!world.room.exitAt && world.flags.exitOpen && !world.flags.exitLocked && Math.hypot(hero.x - world.room.exitAt.x, hero.y - world.room.exitAt.y) <= EXIT_RANGE; // hero：沒給＝現在處理的那位（多人的 session 用 forPlayer）
