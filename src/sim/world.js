// 房間模擬的核心：一個房間＝一個 world。固定 60Hz 步進，輸入命令 → 狀態更新 → 事件。
// 顯示層只「讀」world 的實體與事件，不改它。存檔不存 world（遭遇中重開＝從進房節點重建）。
// 呼叫者：src/run/session.js（瀏覽器與測試共用）。

import { refreshOneShot } from "./one_shot_protection.js"; // 單次致命傷害保護（規格 Se_HeroOneShotProtection）
import { initTutorial, tickTutorial } from "./tutorial.js";
import { cutsceneCommand } from "./cutscene.js";
import { createRng } from "./rng.js";
import { circleRectPush, dist2 } from "./geometry.js";
import { buildRoomLayout } from "./room_build.js";
import { createHero, updateHero } from "./hero.js";
import { updateEnemy } from "./enemies/index.js";
import { updateProjectiles } from "./projectiles.js";
import { updateAreas } from "./areas.js";
import { updateStatuses } from "./statuses.js";
import { updateEncounter, startEncounterIfReady } from "./encounter.js";
import { updatePickups } from "./progression.js";
import { initRoomMods, tickRoomMods } from "./room_mods.js";
import { initMirage, tickMirage } from "./mirage_skin.js";
import { cellIndex, openFor, nearestOpen } from "./room_grid.js";
import { tickSectionRoom } from "./room_sections.js";
import { tickCurses } from "./curses.js"; // 詛咒的計時效果
import { initLucid, tickLucid } from "./lucid_dreams.js"; // 清醒夢
import { initLimbo } from "./limbo.js"; // 靈薄獄
import { focusedHero, seatHero, pushFocus, popFocus, pushTimerFocus, targetHero } from "./heroes.js";
import { knockOut, tickKnockout } from "./knockout.js"; // 多英雄：world.heroes 與焦點英雄 world.hero

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
/** 秒 → tick（四捨五入，最少 1）。 */
export const ticks = (seconds) => Math.max(1, Math.round(seconds * TICK_RATE));

/**
 * 建立房間 world。
 * @param {object} o
 * @param {object} o.content 內容登錄表
 * @param {string} o.roomId 房間 ID
 * @param {number} o.roomSeed 房間種子（同種子＝同障礙與遭遇）
 * @param {object} o.encounter 遭遇設定（src/run/encounters.js 產生）
 * @param {object} o.heroSetup { heroId, equipment, hp }（見 hero.js createHero）
 * @param {object[]} [o.heroSetups] 多人：每位英雄一份 heroSetup（照座位順序）；沒給＝只有 heroSetup 那一位
 * @param {number} o.depth 地圖深度（難度）
 * @param {object|null} o.mirage 幻膚設定（src/sim/mirage_skin.js mirageRoomConfig；null＝沒開）
 * @param {object|null} o.lucid 清醒夢設定（src/run/lucid_run.js lucidRoomConfig；null＝沒選）
 */
export function createWorld({ content, roomId, roomSeed, encounter, heroSetup, heroSetups = null, depth = 0, nodeType = "combat", mods = [], props = [], mirage = null, lucid = null, limbo = null }) {
  const roomDef = content.get(roomId);
  const world = {
    content,
    tick: 0,
    seq: 0,
    events: [],
    eventLog: null, // 測試時設為 [] 以保存全部事件
    rng: createRng(roomSeed),
    roomId,
    roomSeed,
    nodeType,
    depth,
    room: null,
    entities: [],
    nextId: 1,
    timers: [], // 延遲執行的效果（schedule）
    loot: { shrine: null, items: [], held: null, node: null }, // 祭壇與地上物品（session 從 run 同步過來，只供顯示與機器人讀）
    heroes: [], // 每一位英雄（照座位順序）；world.hero＝焦點英雄（見 src/sim/heroes.js）
    focus: null, // 焦點英雄（pushFocus／focusOn 設定；null＝沒指定、false＝正在建立英雄）
    focusEnemy: null, // 正在處理的敵人（牠排的計時器、放出的東西會記下牠）
    focusStack: [],
    encounter: { ...encounter, waveIndex: -1, state: "idle", timer: 0, spawnQueue: [] },
    hitstop: 0,
    enemyClock: 0, // 敵方時鐘：每個有更新的 tick +1（打擊停頓時不走）
    flags: { sealed: false, cleared: false, exitOpen: false, altarReady: false, heroDead: false, bossDefeated: false, miniBossDrops: [] },
    stats: { damageDealt: 0, damageTaken: 0, kills: 0, maxCombo: 0 },
  };
  Object.defineProperty(world, "hero", { get: () => focusedHero(world), enumerable: true, configurable: true });
  world.room = buildRoomLayout(world, roomDef);
  initMirage(world, mirage); // 幻膚（要在修飾器之前：修飾器可能生成敵人）
  initLucid(world, lucid); // 清醒夢（在幻膚之後：宿命沼會加幻膚機率；在英雄與敵人之前）
  initLimbo(world, limbo); // 靈薄獄（在幻膚之後：深度 4 加幻膚機率；在英雄與敵人之前；沒選＝world.limbo null）
  initRoomMods(world, mods, props); // 房間修飾器（要在英雄之前：英雄會套用修飾器加成）
  for (const setup of heroSetups ?? [heroSetup]) {
    world.focus = false; // 建立中：還沒有「這位英雄」
    const hero = createHero(world, setup);
    world.focus = null;
    seatHero(world, hero);
    spreadSpawn(world, hero, world.heroes.length - 1);
    if (setup.knockedOut && (heroSetups?.length ?? 1) > 1) knockOut(world, hero, null, { silent: true }); // 上一間倒地、還沒被救起
  }
  // 非戰鬥房（或重新整理後已清的戰鬥房）一進來就是「已清」：出口開
  if (!["combat", "boss"].includes(nodeType) || encounter.kind === "none") {
    world.flags.cleared = true;
    world.flags.exitOpen = true;
  }
  initTutorial(world); // 教學房（房間 params.tutorial；src/sim/tutorial.js）
  emit(world, "room.enter", { roomId, nodeType, w: world.room.w, h: world.room.h });
  return world;
}

/** 多人：第 2 位以後的英雄出生時往旁邊排開（第一位＝原本的位置，單人不受影響）。 */
function spreadSpawn(world, hero, index) {
  if (index <= 0) return;
  const a = (index - 1) * ((Math.PI * 2) / 3) + Math.PI / 6;
  moveEntity(world, hero, Math.cos(a) * 1.2, Math.sin(a) * 1.2);
}

/** 在 seconds 秒後執行 fn(world)（精華的延遲追擊等）。依 tick 排序、同 tick 依加入順序，可重播。 */
export function schedule(world, seconds, fn) {
  // heroId／enemyId：排程當下的焦點（英雄、正在處理的敵人），執行時還原（heroes.js pushTimerFocus）
  world.timers.push({ at: world.tick + ticks(seconds), seq: world.seq++, fn, heroId: world.focus ? world.focus.id : 0, enemyId: world.focusEnemy ? world.focusEnemy.id : 0 });
}

function runTimers(world) {
  if (!world.timers.length) return;
  const due = world.timers.filter((t) => t.at <= world.tick).sort((a, b) => a.at - b.at || a.seq - b.seq);
  if (!due.length) return;
  world.timers = world.timers.filter((t) => t.at > world.tick);
  for (const t of due) {
    pushTimerFocus(world, t);
    t.fn(world);
    popFocus(world);
  }
}

const EVENT_CAP = 4000; // world.events 沒被取走時的上限（見 emit）

// 測試用的掛點（架構整理第 3 輪：事件目錄，docs/arch/R3_EVENT_CATALOG.md）：平常是 null，遊戲不掛。
// tests/run_all.mjs 在開頭掛上「觀察」（盤點事件與欄位）或「檢查」（對事件目錄）。掛上去的函式只能讀事件：不能改它、不能改 world、不能丟例外。
let emitWatcher = null;
/** 換掉發出事件時的觀察函式（null＝不觀察）；回傳原本的，用完要還原。 */
export function setEmitWatcher(fn) {
  const prev = emitWatcher;
  emitWatcher = fn ?? null;
  return prev;
}

/** 發出一個事件（顯示層會依 kind 播放特效／音效）。 */
export function emit(world, kind, data = {}) {
  // 事件名稱永遠是 kind；資料裡若也有 kind（例：精華觸發的種類、掉落物是技能或精華），改放在 subKind（不覆蓋事件名稱）
  const event = { ...data, seq: ++world.seq, tick: world.tick, kind };
  if (data.kind !== undefined) event.subKind = data.kind;
  // 多人：事件記下「這件事是哪位英雄的」（當下的焦點英雄），畫面才知道特效要跟著誰。單人不加這個欄位（事件內容不變）。
  if (world.heroes.length > 1 && world.focus && event.heroId === undefined) event.heroId = world.focus.id;
  world.events.push(event);
  // 沒有人取走事件時（無頭模擬、測試、之後的伺服器）不要無限長大：超過 4000 筆只留最近 2000 筆。
  // 模擬裡唯一讀 world.events 的是星座的擊殺金幣（只看同一個 tick 的最後 12 筆），所以截掉舊的不影響玩法；瀏覽器每幀都會取走，碰不到上限。
  if (world.events.length > EVENT_CAP) world.events.splice(0, world.events.length - EVENT_CAP / 2);
  if (world.eventLog) world.eventLog.push(event);
  if (emitWatcher) emitWatcher(event, world);
  return event;
}

/** 取出並清空本 tick 以來的事件（顯示層每幀呼叫）。 */
export function drainEvents(world) {
  const out = world.events;
  world.events = [];
  return out;
}

export function addEntity(world, entity) {
  entity.id = world.nextId++;
  // 建立當下的焦點（投射物、範圍、召喚物之後處理時還原；heroes.js focusOn）
  if (world.focus && entity.focusHeroId === undefined) entity.focusHeroId = world.focus.id;
  if (world.focusEnemy && entity.focusEnemyId === undefined) entity.focusEnemyId = world.focusEnemy.id;
  entity.alive = true;
  entity.bornTick = world.tick;
  world.entities.push(entity);
  return entity;
}

export function findEntity(world, id) {
  return world.entities.find((e) => e.id === id && e.alive) ?? null;
}

/** 依隊伍取存活目標。 */
export function enemiesOf(world, team) {
  return world.entities.filter((e) => e.alive && e.hittable && e.team !== team && !e.spawning);
}

/** 範圍攻擊／投射物打得到的目標：一般＝其他隊伍；清醒夢「至暗衝動」時怪物的攻擊也打其他怪物（不打自己）。 */
export function victimsOf(world, team, sourceId = 0) {
  const list = enemiesOf(world, team);
  if (!(world.lucidFx?.urge && team === "enemy")) return list;
  return list.concat(world.entities.filter((e) => e.alive && e.hittable && !e.spawning && e.type === "enemy" && e.team === "enemy" && e.id !== sourceId && e.behavior !== "modInert"));
}

export function nearestEnemyOf(world, team, x, y, maxRange = Infinity) {
  let best = null, bestD = maxRange * maxRange;
  for (const e of enemiesOf(world, team)) {
    const d = dist2(x, y, e.x, e.y);
    if (d < bestD) { best = e; bestD = d; }
  }
  return best;
}

/** 所有「實心」矩形：牆、封住的門、方形障礙。 */
export function solidRects(world) {
  const list = world.room.walls.concat(world.room.rectObstacles);
  if (world.flags.sealed) list.push(...world.room.doorBlocks);
  if (!world.flags.exitOpen && world.room.exitBlock) list.push(world.room.exitBlock);
  return list;
}

/**
 * 移動一個圓形實體並解決碰撞（牆、障礙、門）。回傳是否撞到東西。
 * 位移拆成小步避免穿牆。
 */
export function moveEntity(world, e, dx, dy) {
  const len = Math.hypot(dx, dy);
  const grid = world.room.grid;
  const steps = Math.max(1, Math.ceil(len / (e.r * 0.8)), grid ? Math.ceil(len / (grid.cell * 0.9)) : 0); // 原版房間：每小步不超過一格
  let bumped = false;
  const rects = solidRects(world);
  if (grid && !openFor(grid, e, cellIndex(grid, e.x, e.y))) { // 原版房間：本來就在牆裡（道具擺位、瞬移）→ 先推到最近的可走格
    const p = nearestOpen(grid, e.x, e.y);
    if (p) { e.x = p.x; e.y = p.y; bumped = true; }
  }
  for (let i = 0; i < steps; i++) {
    if (grid) {
      // 原版房間：實體中心不能進不可走格（導航網格本身已扣掉角色半徑）。分 X、Y 兩軸各自擋，貼牆時會沿牆滑。
      if (gridStep(grid, e, dx / steps, 0)) bumped = true;
      if (gridStep(grid, e, 0, dy / steps)) bumped = true;
    } else {
      e.x += dx / steps;
      e.y += dy / steps;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const rect of rects) {
        const push = circleRectPush(e.x, e.y, e.r, rect);
        if (push) { e.x += push.x; e.y += push.y; bumped = true; }
      }
      for (const c of world.room.circleObstacles) {
        const d2 = dist2(e.x, e.y, c.x, c.y), rr = e.r + c.r;
        if (d2 < rr * rr) {
          const d = Math.sqrt(d2) || 1e-6;
          e.x = c.x + ((e.x - c.x) / d) * rr;
          e.y = c.y + ((e.y - c.y) / d) * rr;
          bumped = true;
        }
      }
    }
  }
  return bumped;
}

/** 可走格上移動一小步（小於一格）：撞到不可走格就停在格邊上。回傳是否撞到。 */
function gridStep(grid, e, sx, sy) {
  const nx = e.x + sx, ny = e.y + sy;
  if (openFor(grid, e, cellIndex(grid, nx, ny))) { e.x = nx; e.y = ny; return false; }
  if (!openFor(grid, e, cellIndex(grid, e.x, e.y))) { e.x = nx; e.y = ny; return true; } // 本來就在牆裡（等 keepOnWalkable 拉回），先別卡住
  const cell = grid.cell, eps = 1e-4;
  if (sx > 0) e.x = Math.floor(nx / cell) * cell - eps;
  else if (sx < 0) e.x = (Math.floor(nx / cell) + 1) * cell + eps;
  if (sy > 0) e.y = Math.floor(ny / cell) * cell - eps;
  else if (sy < 0) e.y = (Math.floor(ny / cell) + 1) * cell + eps;
  if (!openFor(grid, e, cellIndex(grid, e.x, e.y))) { e.x = nx - sx; e.y = ny - sy; }
  return true;
}

/**
 * 原版房間的保險：實體被放到不可走格（首領 AI 用房間寬高比例瞬移、召喚、推擠、房門關上）時，拉回最近的可走格。
 * 投射物與預警區不管（它們可以在牆上）。
 */
function keepOnWalkable(world) {
  const grid = world.room.grid;
  if (!grid) return;
  for (const e of world.entities) {
    if (!e.alive || !(e.body || e.type === "hero") || e.type === "projectile") continue;
    if (openFor(grid, e, cellIndex(grid, e.x, e.y))) continue; // 晚到的英雄正在穿過房門：不拉
    const p = nearestOpen(grid, e.x, e.y);
    if (p) { e.x = p.x; e.y = p.y; }
  }
}

/** 角色之間的柔性推擠（避免疊在一起）。 */
function separateBodies(world) {
  const bodies = world.entities.filter((e) => e.alive && e.body && !e.phasing);
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      if (a.type === "hero" && b.type === "hero") continue; // 多人：英雄之間不互相推擠（假設；也讓客端預測自己的移動時不受隊友影響）
      const rr = a.r + b.r, d2 = dist2(a.x, a.y, b.x, b.y);
      if (d2 >= rr * rr || d2 < 1e-9) continue;
      const d = Math.sqrt(d2), overlap = (rr - d) * 0.5;
      const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
      const ma = a.mass ?? 1, mb = b.mass ?? 1, total = ma + mb;
      moveEntity(world, a, -nx * overlap * (mb / total) * 2, -ny * overlap * (mb / total) * 2);
      moveEntity(world, b, nx * overlap * (ma / total) * 2, ny * overlap * (ma / total) * 2);
    }
  }
}

/** 擊退（由 combat.js 設定 knock 狀態，這裡逐 tick 執行）。 */
function updateKnockback(world, e, dt) {
  if (!e.knock) return;
  const k = e.knock;
  const step = Math.min(k.remaining, k.speed * dt);
  const bumped = moveEntity(world, e, Math.cos(k.dir) * step, Math.sin(k.dir) * step);
  k.remaining -= step;
  if (bumped && k.onWall) { const fn = k.onWall; k.onWall = null; fn(world); } // 撞牆（震壁拳）
  if (k.remaining <= 1e-4) e.knock = null;
}

/**
 * 推進一個 tick。command 由輸入層（或測試腳本、機器人）提供；多人時是陣列（照 world.heroes 的座位順序，沒有的那位給 null）。
 * hitstop 期間只計時不更新實體（打擊停頓屬於模擬的一部分，才能重播一致）。
 */
export function stepWorld(world, command) {
  world.tick++;
  const heroes = world.heroes;
  const commands = Array.isArray(command) ? command.slice() : [command];
  for (let i = 0; i < heroes.length; i++) {
    const hero = heroes[i];
    pushFocus(world, hero);
    commands[i] = cutsceneCommand(world, commands[i] ?? null); // 過場演出中鎖住英雄（src/sim/cutscene.js）
    popFocus(world);
    if (hero.alive) hero.input = commands[i] ?? hero.input;
    refreshOneShot(world, hero); // 單次致命傷害保護：生命 > 80% 時保護窗往後推（停頓期間也照算，規格看的是真實時間）
  }

  if (world.hitstop > 0) {
    world.hitstop--;
    // 停頓期間仍記住按鍵，停頓結束後才出招
    for (let i = 0; i < heroes.length; i++) if (heroes[i].alive && commands[i]) bufferHeroPresses(heroes[i], commands[i], world.tick);
    return;
  }

  world.enemyClock++;

  for (let i = 0; i < heroes.length; i++) {
    const hero = heroes[i];
    if (!hero.alive || hero.knockedOut || hero.left) continue; // 倒地（src/sim/knockout.js）或已經離開這一局的英雄不行動
    pushFocus(world, hero);
    updateHero(world, hero, commands[i], DT);
    updateKnockback(world, hero, DT);
    popFocus(world);
  }
  for (const e of world.entities.slice()) {
    if (!e.alive || e.type !== "enemy") continue;
    pushFocus(world, targetHero(world, e), e); // 更新敵人時 world.hero＝牠的目標
    world.actingEnemy = e; // 正在行動的敵人（獵人 AI 預判覆寫讀，src/sim/hunted.js）
    updateEnemy(world, e, DT);
    world.actingEnemy = null;
    updateKnockback(world, e, DT);
    popFocus(world);
  }
  tickMirage(world); // 幻膚的特殊攻擊與聖庇（敵方時鐘）
  runTimers(world);
  tickRoomMods(world);
  tickCurses(world); // 詛咒（心錨、誘夢病、淡憶、夢遊；沒有詛咒時什麼都不做）
  tickLucid(world); // 清醒夢（沒選時什麼都不做）
  tickTutorial(world); // 教學房腳本（沒有就什麼都不做）
  tickKnockout(world); // 多人：遺魂與救人（單人什麼都不做）
  updatePickups(world);
  updateProjectiles(world, DT, DT);
  updateAreas(world, DT, DT);
  updateStatuses(world, DT, DT);
  separateBodies(world);
  keepOnWalkable(world); // 原版房間：被推進牆裡的拉回來
  tickSectionRoom(world); // 原版房間：傳送祭壇（出口按 F 在 session.js）

  startEncounterIfReady(world);
  updateEncounter(world, DT);

  // 清掉死亡實體（保留一點時間給顯示層播死亡動畫：顯示層靠 death 事件，不需要實體還在）
  if (world.tick % 30 === 0) world.entities = world.entities.filter((e) => e.alive);
}

/** hitstop 時暫存「按下」的動作，避免玩家輸入被吃掉。 */
export function bufferHeroPresses(hero, command, tick) {
  for (const key of ["q", "w", "e", "r", "dodge", "interact", "dismantle", "attack"]) {
    if (command[key]) hero.buffer[key] = tick;
  }
}
