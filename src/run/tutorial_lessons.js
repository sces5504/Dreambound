// 教學的配裝課程（使用者 2026-12-01「教學還要教換記憶／精華、分解等等機制」）：房內腳本（src/sim/tutorial.js）打完一段後停在
// lesson1／lesson2，這裡一步一步給提示、放祭壇與物品，確認玩家真的做到（讀 run 的配裝、session.log 的編輯操作）才進下一步；整堂課完成時設 tu.lessonDone。
//   記憶課（第一區）：記憶祭壇 → 撿起（進空槽）→ 施放 → 編輯面板互換 → 槽滿撿起（拿在手上）→ 放進槽（舊的掉地上）→ G 拆解地上的
//   精華課（第二區）：精華祭壇 → 撿起（手上）→ 鑲進技能 → 再互換記憶（精華留在槽）→ 撿同種精華合併 → 編輯面板拆解 → 升級之井 → 拖到面板外丟地上
// 玩家把課程要用的物品弄丟（拆掉、丟掉）時會再放一個，不會卡住。只有 run.tutorial 會跑。呼叫者：src/run/session.js afterStep。

import { emit } from "../sim/world.js";
import { nearestOpen } from "../sim/room_grid.js";
import { dropItem, upgradeCost, ACTIVE_SLOTS } from "./run.js";

/** 教學給的物品（常見、拿得到的記憶與精華）。 */
export const TUTORIAL_ITEMS = {
  starter: { kind: "skill", id: "skill.swift_slash", level: 1 }, // 開局就在 E 槽（src/run/tutorial.js）；也是「地上沒東西可拆」時補的
  memory: { kind: "skill", id: "skill.ink_bolt", level: 1 }, // 記憶祭壇（墨矢：沒有敵人也能施放）
  swap: { kind: "skill", id: "skill.frost_fan", level: 1 }, // 槽滿時撿起 → 拿在手上
  essence: { kind: "essence", id: "essence.ember_vein", quality: 30 }, // 精華祭壇
  essenceCopy: { kind: "essence", id: "essence.ember_vein", quality: 25 }, // 同種：合併
  spare: { kind: "essence", id: "essence.binding_ring", quality: 30 }, // 在編輯面板拆掉
};
const WELL_DUST = 10; // 升級之井：夢塵不夠升級最便宜的一件時，補到「價格＋這麼多」（假設）

const q16 = (v) => Math.round(v * 16) / 16;

/** 物品現在在哪：{ at:"ground"|"held"|"slot"|"gem", slot?, index? }；不見了＝null。 */
function locate(run, uid) {
  if (uid === undefined) return null;
  if ((run.items[run.currentNode] ?? []).some((i) => i.uid === uid)) return { at: "ground" };
  if (run.held?.uid === uid) return { at: "held" };
  for (const slot of ACTIVE_SLOTS) {
    if (run.equipment.slots[slot]?.uid === uid) return { at: "slot", slot };
    const index = run.equipment.gems[slot].findIndex((g) => g?.uid === uid);
    if (index >= 0) return { at: "gem", slot, index };
  }
  return null;
}
/** 身上某種精華（依 id）。 */
const gemOf = (run, id) => ACTIVE_SLOTS.map((s) => run.equipment.gems[s].find((g) => g?.id === id)).find(Boolean) ?? null;
const isAt = (c, key, at) => locate(c.run, c.L.uids[key])?.at === at;
/** 這一步開始後 session.log 有沒有這種操作。 */
const logged = (c, type, pred = () => true) => c.s.log.slice(c.L.mark).some((e) => e.type === type && pred(e));

/**
 * 每一步：prompt（locale 鍵）、enter（進這一步時做的事）、need（這一步要用的物品 key：不見了就再放一個）、
 * check（回傳 true＝完成；字串＝跳到那一步；其他＝還沒）、vars（提示的變數）。
 */
const LESSONS = {
  memory: { section: "first", steps: [
    { id: "altar", prompt: "tutorial.altarSkill", enter: (c) => c.altar("skill", "memory"), check: (c) => c.altarDone("memory") },
    { id: "pick", prompt: "tutorial.pickSkill", need: "memory", check: (c) => isAt(c, "memory", "slot") },
    { id: "cast", prompt: "tutorial.castSkill", vars: (c) => ({ slot: locate(c.run, c.L.uids.memory)?.slot }),
      check: (c) => {
        const at = locate(c.run, c.L.uids.memory);
        if (at?.at !== "slot") return "pick";
        const sk = c.w.hero.skills[at.slot];
        return !!sk && sk.uid === c.L.uids.memory && (sk.cooldownUntil > c.L.tick0 || (sk.maxCharges > 1 && sk.charges < sk.maxCharges));
      } },
    { id: "swap", prompt: "tutorial.swapSkills", check: (c) => logged(c, "swapSkills") },
    { id: "held", prompt: "tutorial.pickHeld", enter: (c) => c.give("swap"), need: "swap",
      check: (c) => (isAt(c, "swap", "held") ? true : isAt(c, "swap", "slot") ? "dismantle" : false) }, // 槽沒滿（玩家卸下過）就直接進了槽
    { id: "place", prompt: "tutorial.placeHeld", need: "swap", check: (c) => (isAt(c, "swap", "slot") ? true : isAt(c, "swap", "ground") ? "held" : false) },
    { id: "dismantle", prompt: "tutorial.dismantleGround", ground: "starter", check: (c) => logged(c, "dismantle", (e) => !e.target) },
  ] },
  essence: { section: "second", steps: [
    { id: "altar", prompt: "tutorial.altarEssence", enter: (c) => c.altar("essence", "essence"), check: (c) => c.altarDone("essence") },
    { id: "pick", prompt: "tutorial.pickEssence", need: "essence", check: (c) => c.run.held?.id === TUTORIAL_ITEMS.essence.id || !!gemOf(c.run, TUTORIAL_ITEMS.essence.id) },
    { id: "socket", prompt: "tutorial.socketEssence", need: "essence", check: (c) => !!gemOf(c.run, TUTORIAL_ITEMS.essence.id) || (c.run.held?.id === TUTORIAL_ITEMS.essence.id ? false : "pick") },
    { id: "keep", prompt: "tutorial.keepEssence", check: (c) => (!gemOf(c.run, TUTORIAL_ITEMS.essence.id) ? "socket" : logged(c, "swapSkills")) },
    { id: "merge", prompt: "tutorial.mergeEssence", enter: (c) => c.give("essenceCopy"),
      check: (c) => {
        const gem = gemOf(c.run, TUTORIAL_ITEMS.essence.id);
        if (!gem) return "socket";
        if (gem.quality > (c.L.q0 ?? Infinity) && !locate(c.run, c.L.uids.essenceCopy)) return true; // 撿起同種 → 合併（品質變高、地上那顆不見）
        c.L.q0 = gem.quality;
        if (!locate(c.run, c.L.uids.essenceCopy)) c.give("essenceCopy"); // 被拆掉了：再放一顆
        return false;
      } },
    { id: "dismantleEdit", prompt: "tutorial.dismantleEdit", enter: (c) => c.give("spare"), need: "spare", check: (c) => logged(c, "dismantle", (e) => !!e.target) },
    { id: "well", prompt: "tutorial.well", enter: (c) => c.well(), check: (c) => { c.topUpDust(); return logged(c, "upgrade"); } },
    { id: "drop", prompt: "tutorial.dropFloor", check: (c) => logged(c, "unequip") },
  ] },
};
const LESSON_OF_STAGE = { lesson1: "memory", lesson2: "essence" };

/** session.afterStep（教學 run）：推進課程。syncLoot：把 run 的祭壇／地上物品同步給 world。 */
export function tickTutorialLessons(s, w, syncLoot) {
  const tu = w.tutorial, run = s.run;
  if (!tu || !run?.tutorial || run.phase !== "room") return;
  const name = LESSON_OF_STAGE[tu.stage];
  if (!name || w.tick < tu.at || tu.lessonDone === name) return;
  if (tu.lesson?.name !== name) tu.lesson = { name, i: -1, uids: {}, mark: 0, tick0: 0 };
  const L = tu.lesson, lesson = LESSONS[name];
  const c = { s, w, run, tu, L, content: s.content, ...helpers(s, w, L, lesson, syncLoot) };
  if (L.i < 0) { enterStep(c, 0); return; }
  const step = lesson.steps[L.i];
  const r = step.check(c);
  if (r === true) {
    if (L.i + 1 < lesson.steps.length) enterStep(c, L.i + 1);
    else { tu.lessonDone = name; tu.lesson = null; tu.prompt = null; emit(w, "tutorial.lessonDone", { lesson: name }); }
    return;
  }
  if (typeof r === "string") { enterStep(c, lesson.steps.findIndex((x) => x.id === r)); return; }
  ensure(c, step);
  const vars = step.vars?.(c) ?? null; // 提示變數變了（例：施放的槽被換了）就更新
  if (JSON.stringify(vars) !== JSON.stringify(tu.promptVars ?? null)) tu.promptVars = vars;
}

function enterStep(c, i) {
  const { L, tu, w, s } = c;
  const step = c.lesson.steps[i];
  L.i = i; L.mark = s.log.length; L.tick0 = w.tick; L.q0 = undefined;
  step.enter?.(c);
  ensure(c, step);
  tu.prompt = step.prompt;
  tu.promptVars = step.vars?.(c) ?? null;
  emit(w, "tutorial.step", { stage: tu.stage, prompt: step.prompt, lesson: L.name, step: step.id });
}

/** 這一步要用的物品不見了（被拆、被丟到哪都找不到）→ 再放一個；ground：地上至少要有一件可拆的。 */
function ensure(c, step) {
  if (step.need && !locate(c.run, c.L.uids[step.need])) c.give(step.need);
  if (step.ground && !(c.run.items[c.run.currentNode] ?? []).length && !c.run.held) c.give(step.ground);
}

function helpers(s, w, L, lesson, syncLoot) {
  const run = s.run, grid = w.room.grid;
  /** 夢塵不夠升級身上最便宜的一件：補到夠（教學送的）。 */
  const topUpDust = () => {
    const costs = ACTIVE_SLOTS.flatMap((slot) => [
      run.equipment.slots[slot] ? upgradeCost(s.content, { kind: "skill", ...run.equipment.slots[slot] }, null) : null,
      ...run.equipment.gems[slot].map((g) => (g ? upgradeCost(s.content, { kind: "essence", ...g }, null) : null)),
    ]).filter((v) => typeof v === "number");
    const need = costs.length ? Math.min(...costs) : 0;
    if (need && run.dust < need) { run.dust = need + WELL_DUST; syncLoot(); }
  };
  const goal = () => w.room.sections[w.tutorial.def.sections[lesson.section]].goal;
  /** 區段中心附近的可走點（dx, dy 格的偏移）。 */
  const spot = (dx, dy) => { const p = nearestOpen(grid, goal().x + dx, goal().y + dy) ?? goal(); return { x: q16(p.x), y: q16(p.y) }; };
  return {
    lesson,
    /** 放一座祭壇（同一個節點只有一座：上一座用過才換新的），掉落固定物品。 */
    altar(type, key) {
      const at = spot(0, -1.5);
      const item = { ...TUTORIAL_ITEMS[key], uid: run.uidSeq++ };
      L.uids[key] = item.uid;
      run.shrines[run.currentNode] = { type, x: at.x, y: at.y, used: false, item };
      syncLoot();
      emit(w, "shrine.appear", { x: at.x, y: at.y, type });
    },
    /** 祭壇用過、物品已經掉出來（session 在 0.5 秒後才掉）。 */
    altarDone: (key) => !!run.shrines[run.currentNode]?.used && s.shrineAt < 0 && !!locate(run, L.uids[key]),
    /** 在英雄旁邊掉一個教學物品（記下 uid）。 */
    give(key) {
      const h = w.hero, p = nearestOpen(grid, h.x + 1.2, h.y + 0.8) ?? h;
      const placed = dropItem(run, { ...TUTORIAL_ITEMS[key], uid: run.uidSeq++ }, p.x, p.y);
      L.uids[key] = placed.uid;
      syncLoot();
      emit(w, "item.drop", { x: placed.x, y: placed.y, kind: placed.kind, id: placed.id });
    },
    /** 升級之井（房間道具 kind "well"，跟一般房間的升級之井一樣在編輯面板升級）。 */
    well() {
      const at = spot(2.5, 1);
      run.roomProps = run.roomProps ?? {};
      const props = (run.roomProps[run.currentNode] ??= []);
      if (!props.some((p) => p.kind === "well")) props.push({ kind: "well", x: at.x, y: at.y, used: false });
      topUpDust();
      syncLoot();
      emit(w, "shrine.appear", { x: at.x, y: at.y, type: "well" }); // 跟祭壇出現同一個光效
    },
    topUpDust,
  };
}
