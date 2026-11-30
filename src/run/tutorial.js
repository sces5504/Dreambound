// 教學（規格教學房 room.0147，PlayTutorial_Tutorial_Intro）：獨立入口，不經地圖、不寫續玩存檔、沒有結算。
// tutorialRun 建一局只給教學用的 run（run.tutorial＝true；session 的存檔包一層，看到這個旗標就不寫），tutorialSetup 給 createWorld 的房間設定。
// 房內腳本在 src/sim/tutorial.js；配裝課程（祭壇、編輯、拆解、升級之井）在 src/run/tutorial_lessons.js。呼叫者：src/run/session.js startTutorial（大廳／標題畫面呼叫）。

import { newRun, heroSetupOf } from "./run.js";
import { difficultyScale } from "./difficulty.js";
import { hashSeed } from "../sim/rng.js";
import { TUTORIAL_ITEMS } from "./tutorial_lessons.js";

export const TUTORIAL_ROOM = "room.spec_0147";
export const TUTORIAL_HERO = "hero.flinttrail"; // 規格教學用 Lacerta（hero.0005＝燧痕）

/** 教學用的 run（簡單難度、起始配裝；phase 直接是 room）。 */
export function tutorialRun(content, { heroId = TUTORIAL_HERO, seed = 1 } = {}) {
  const run = newRun(content, { seed, heroId: content.has(heroId) ? heroId : TUTORIAL_HERO, difficulty: "easy" });
  run.tutorial = true;
  if (!run.equipment.slots.e) run.equipment.slots.e = { uid: run.uidSeq++, id: TUTORIAL_ITEMS.starter.id, level: 1 }; // 假設：E 先放一個記憶，記憶課程撿第二個時槽才會滿（拿在手上）
  run.phase = "room";
  run.roomEntry = { nodeIndex: run.currentNode, roomSeed: hashSeed(`${seed}:tutorial`), hp: run.hp, level: run.level, exp: run.exp, clearedCount: 0, hunted: false, huntLevel: 0 };
  return run;
}

/** createWorld 的設定（nodeType "tutorial"：沒有一般遭遇；腳本自己刷怪、開關門、最後開裂隙）。 */
export function tutorialSetup(content, run) {
  return {
    content, roomId: TUTORIAL_ROOM, roomSeed: run.roomEntry.roomSeed, nodeType: "tutorial", depth: 1, alreadyCleared: true,
    encounter: { kind: "none", scale: difficultyScale("easy", 0, content.get(run.zoneId)) },
    mods: [], props: [], mirage: null,
    heroSetup: heroSetupOf(run, run.hp),
  };
}
