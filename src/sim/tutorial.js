// 教學房的腳本（規格 PlayTutorial_Tutorial_Intro、Se_PlayTutorialHeroProtection；房間 room.spec_0147＝規格 room.0147，錨點在房間 params.tutorial）：
//   甦醒（按 F，雕像回滿生命）→ 走到第一區（關門、刷 2 隻苔囊）→ 打完：記憶課程（lesson1，門先關著）→ 開門 → 第二區（關兩道門、磐鉗＋苔囊×2）
//   → 再一波（磐鉗×2）→ 精華課程（lesson2）→ 開門 → 走進裂隙區段 → 裂隙打開（按 F 離開＝教學完成，session 處理）。
// 課程（祭壇、撿取、編輯、拆解、升級之井）是 run 層的事：src/run/tutorial_lessons.js 推進，完成時設 tu.lessonDone，這裡才開門往下走。
// 英雄保護：生命低於一半時受到的非真實傷害 × 目前生命比例，致命傷鎖 1 滴血（換配裝會重建英雄，所以每 tick 檢查、重新掛上）。
// 每一步的提示（locale 鍵）放在 world.tutorial.prompt（變數 promptVars，例 { slot: "w" } → HUD 換成按鍵名稱），HUD 顯示。
// 呼叫者：world.js（createWorld → initTutorial、stepWorld → tickTutorial）。入口在 src/run/session.js startTutorial（src/run/tutorial.js）。

// 多人（docs/PLAN.md M4）：這個檔案目前只照顧第一位英雄（primaryHero）；要改成「每位英雄」。
import { emit, ticks, schedule } from "./world.js";
import { primaryHero } from "./heroes.js";
import { pointInPoly, doorCells, cellIndex, nearestOpen } from "./room_grid.js";
import { createEnemy } from "./enemies/common.js";
import { heal } from "./combat.js";

const SPITTER = "enemy.mossbladder"; // 規格 Mon_Forest_SpiderSpitter（苔囊）
const WARRIOR = "enemy.slatepincer"; // 規格 Mon_Forest_SpiderWarrior（磐鉗）
const SPAWN_GAP = 0.35; // 規格：每隻之間 0.35 秒

/** createWorld：房間有 params.tutorial 才啟用。 */
export function initTutorial(world) {
  const def = world.content.get(world.roomId).params.tutorial;
  if (!def || !world.room.grid) return;
  const grid = world.room.grid;
  world.tutorial = {
    def, stage: "wake", prompt: "tutorial.wake", at: 0, spawned: [],
    doors: { first: def.firstDoor ? doorCells(grid, def.firstDoor) : [], second: def.secondDoor ? doorCells(grid, def.secondDoor) : [] },
  };
  world.flags.exitOpen = false; // 裂隙要走到最後才打開
  world.flags.cleared = true; // 沒有一般遭遇（祭壇、清房流程都不用）
  protectHero(primaryHero(world));
}

/** 規格 Se_PlayTutorialHeroProtection：死亡攔截 → 生命 1；低血量減傷。同一個英雄只掛一次（重建後的新英雄再掛）。 */
function protectHero(hero) {
  if (!hero || hero.tutorialProtected) return;
  hero.tutorialProtected = true;
  const prev = hero.onFatal;
  hero.onFatal = (w, h) => prev?.(w, h) || true;
  (hero.incomingMods ??= []).push((w, h, hit, d) => (hit.type !== "true" && h.hp / h.maxHp < 0.5 ? d * (h.hp / h.maxHp) : d));
}

const inSection = (world, k) => { const s = world.room.sections[k]; return !!s && pointInPoly(primaryHero(world).x, primaryHero(world).y, s.poly); };
const allDead = (world) => world.tutorial.spawned.every((e) => !e.alive);

function setDoor(world, cells, closed) {
  const grid = world.room.grid;
  for (const i of cells) grid.closed[i] = closed ? 1 : 0;
  world.room.flows?.clear();
  if (closed) for (const e of world.entities) { // 被關在門格裡的推到最近的可走格
    if (!e.alive || e.type === "projectile") continue;
    const i = cellIndex(grid, e.x, e.y);
    if (i >= 0 && grid.closed[i]) { const p = nearestOpen(grid, e.x, e.y); if (p) { e.x = p.x; e.y = p.y; } }
  }
  emit(world, closed ? "door.seal" : "door.open", { tutorial: true });
}

function spawnWave(world, list) {
  const tu = world.tutorial;
  list.forEach(([id, at], i) => schedule(world, SPAWN_GAP * i, (w) => {
    const e = createEnemy(w, id, at.x, at.y, { scale: w.encounter.scale ?? { hp: 1, damage: 1 }, mirage: false });
    tu.spawned.push(e);
  }));
  tu.pending = list.length;
  tu.at = world.tick + ticks(SPAWN_GAP * list.length + 0.1);
}

/** 每 tick（stepWorld，遭遇之前）。 */
export function tickTutorial(world) {
  const tu = world.tutorial;
  if (!tu || !primaryHero(world)?.alive) return;
  const d = tu.def, hero = primaryHero(world);
  protectHero(hero); // 換配裝（session commit → rebuildHero）後的新英雄
  const go = (stage, prompt, wait = 0) => { tu.stage = stage; tu.prompt = prompt; tu.promptVars = null; tu.at = world.tick + ticks(wait); emit(world, "tutorial.step", { stage, prompt }); };
  if (world.tick < tu.at) return;
  switch (tu.stage) {
    case "wake": // 按 F 甦醒（英雄的 F 會設 interactRequested，session 之後才清）
      if (!tu.laid) { tu.laid = true; hero.hp = 1; } // 規格：躺在雕像前、生命 1（第一個 tick 才設：session 建好 world 後還會套局內效果、重設生命）
      else if (world.flags.interactRequested || hero.input?.interact) {
        emit(world, "tutorial.statue", { x: d.statue.x, y: d.statue.y });
        heal(world, hero, hero.maxHp, "tutorialStatue"); // 規格：雕像 0.8 秒內補滿（Se_GenericHealOverTime 8 次）；這裡一次補滿
        go("move", "tutorial.move", 1);
      }
      break;
    case "move":
      if (inSection(world, d.sections.first)) {
        setDoor(world, tu.doors.first, true);
        spawnWave(world, d.firstSpiders.map((at) => [SPITTER, at]));
        go("fight1", "tutorial.attack");
        tu.at = world.tick + ticks(0.5 + SPAWN_GAP * d.firstSpiders.length);
      }
      break;
    case "fight1":
      if (allDead(world)) go("lesson1", null, 0.35); // 記憶課程（src/run/tutorial_lessons.js 換提示）
      break;
    case "lesson1":
      if (tu.lessonDone === "memory") { setDoor(world, tu.doors.first, false); go("move2", "tutorial.forward"); }
      break;
    case "move2":
      if (inSection(world, d.sections.second)) {
        setDoor(world, tu.doors.second, true); setDoor(world, tu.doors.first, true);
        spawnWave(world, d.secondSpiders.map((at, j) => [j === 0 ? WARRIOR : SPITTER, at]));
        go("fight2", "tutorial.skills", 0.5 + SPAWN_GAP * d.secondSpiders.length);
      }
      break;
    case "fight2":
      if (allDead(world)) { // 規格：第二波用前 n−1 個點，前兩隻是磐鉗
        spawnWave(world, d.secondSpiders.slice(0, -1).map((at, j) => [j <= 1 ? WARRIOR : SPITTER, at]));
        go("fight3", "tutorial.skills", SPAWN_GAP * d.secondSpiders.length);
      }
      break;
    case "fight3":
      if (allDead(world)) go("lesson2", null, 0.5); // 精華、拆解、升級之井課程（src/run/tutorial_lessons.js）
      break;
    case "lesson2":
      if (tu.lessonDone === "essence") { setDoor(world, tu.doors.second, false); setDoor(world, tu.doors.first, false); go("rift", "tutorial.rift"); }
      break;
    case "rift":
      if (inSection(world, d.sections.rift)) {
        world.flags.exitOpen = true;
        emit(world, "exit.open", world.room.exitAt);
        go("done", "tutorial.leave");
      }
      break;
  }
}
