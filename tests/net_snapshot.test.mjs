// 多人同步的狀態快照（src/net/snapshot.js）：房主把房間變成純資料 → 只送差異 → 客端套用。
// 使用者要求「差量同步不能讓遊玩出問題」→ 這裡用凍結的單人腳本（tests/baseline）與雙英雄房間逐次驗證：
// 客端一路套差異得到的狀態，跟房主當下的狀態完全一樣；並量每秒流量。

import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { createContent } from "../src/content/index.js";
import { captureState, diffState, applyDiff, reviveState, contentRefs } from "../src/net/snapshot.js";
import { replayScript } from "./sp_trace.mjs";
import { multiWorld, runTicks } from "./multi_harness.mjs";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { baseRun, playerRuns } from "../src/run/players.js";
import { chooseNextNode } from "../src/bot/route.js";
import { SKILL_HANDLERS } from "../src/sim/skills/index.js";

const dir = fileURLToPath(new URL("./baseline/", import.meta.url));
const content = createContent(), refs = contentRefs(content);
const EVERY = 2; // 每 2 個 tick 一份（30Hz）
const wire = (x) => JSON.parse(JSON.stringify(x)); // 經過網路＝經過 JSON

function deepEq(a, b) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!(k in b) || !deepEq(a[k], b[k])) return false;
  return true;
}

/** 一路跟著某個 world：回傳統計。 */
function follower() {
  let world = null, prev = null, mirror = null;
  const stat = { snaps: 0, bytes: 0, maxDelta: 0, mismatches: 0, ticks: 0 };
  return {
    stat,
    onTick(session, w) {
      if (!w) return;
      stat.ticks++;
      if (w !== world) { world = w; prev = null; mirror = null; }
      if (w.tick % EVERY) return;
      const state = wire(captureState(w, refs));
      if (!prev) mirror = wire(state);
      else {
        const d = diffState(prev, state);
        if (d !== undefined) { const text = JSON.stringify(d); stat.bytes += text.length; stat.maxDelta = Math.max(stat.maxDelta, text.length); applyDiff(mirror, JSON.parse(text)); }
      }
      stat.snaps++;
      if (!deepEq(mirror, state)) stat.mismatches++;
      prev = state;
    },
  };
}

const tests = {};
for (const name of ["hero_verdedge_duskhusk", "hero_mosswhisper_windmast", "rules_limbo3", "edit_midcombat", "continue_midroom", "boss_winterking", "boss_trioath", "special_light_warden"]) {
  tests[`${name}：一路套差異＝房主的狀態（每 ${EVERY} tick 一份）`] = (t) => {
    const script = JSON.parse(gunzipSync(readFileSync(`${dir}${name}.script.json.gz`)).toString("utf8"));
    const f = follower();
    replayScript(script, f.onTick, content);
    t.ok(f.stat.snaps > 100, "有跑到");
    t.eq(f.stat.mismatches, 0, "還原出來的狀態跟房主不一樣");
    const kbps = f.stat.bytes / (f.stat.ticks / 60) / 1024;
    t.ok(kbps < 80, `平均流量太大：${kbps.toFixed(1)} KB/s`);
    t.ok(f.stat.maxDelta < 64 * 1024, `單一差異太大：${f.stat.maxDelta}`);
  };
}

tests["雙英雄房間：一路套差異＝房主的狀態；每位英雄、每位玩家的戰利品都在"] = (t) => {
  const w = multiWorld({ heroIds: ["hero.verdedge", "hero.flinttrail"], god: true });
  const f = follower();
  runTicks(w, 1500, { onTick: (x) => f.onTick(null, x) });
  t.eq(f.stat.mismatches, 0);
  const state = captureState(w, refs);
  t.eq(state.heroes, w.heroes.map((h) => h.id));
  t.ok(state.heroes.every((id) => state.entities[id]?.type === "hero"));
  t.ok(!("hero" in state) && !("content" in state) && !("timers" in state), "不送內容表、計時器、焦點");
};

tests["還原給畫面用：內容參照換回同一個物件、Infinity 換回來、沒有函式"] = (t) => {
  const w = multiWorld({ heroIds: ["hero.verdedge", "hero.rimeforge"], god: true });
  runTicks(w, 600);
  w.testInfinity = Infinity; w.testNegZero = -0;
  const state = wire(captureState(w, refs));
  const text = JSON.stringify(state);
  t.ok(!text.includes("null,null,null,null"), "沒有一串被 JSON 變成 null 的函式");
  const view = reviveState(state, refs);
  t.ok(view.testInfinity === Infinity && view.testNegZero === 0);
  const hero = view.entities[view.heroes[0]], real = w.heroes[0];
  t.ok(hero.skills.basic.def === real.skills.basic.def, "技能定義＝客端自己的那份內容物件");
  const foe = w.entities.find((e) => e.alive && e.type === "enemy");
  if (foe) t.ok(view.entities[foe.id].params === foe.params && view.entities[foe.id].moves === foe.moves, "敵人的 params／moves 也是參照");
  const hasFn = (v) => typeof v === "function" || (v && typeof v === "object" && Object.values(v).some(hasFn));
  t.ok(!hasFn(state), "純資料裡沒有函式");
};

tests["差異的基本規則：沒變＝undefined、巢狀只留有變的、刪掉的欄位、陣列整個換"] = (t) => {
  const a = { x: 1, o: { p: 1, q: [1, 2], gone: true }, list: [{ a: 1 }] };
  const b = { x: 1, o: { p: 2, q: [1, 2] }, list: [{ a: 2 }], fresh: "y" };
  t.eq(diffState(a, wire(a)), undefined);
  const d = diffState(a, b);
  t.eq(Object.keys(d).sort(), ["fresh", "list", "o"]);
  t.eq(Object.keys(d.o).sort(), ["gone", "p"]);
  t.ok(deepEq(applyDiff(wire(a), wire(d)), b));
};
/** 實體的狀態裡有沒有存「別的實體物件」（或自己）：回傳找到的路徑。同步時這種欄位會被整份複製，存到自己或互相存就是循環參照。 */
function entityRefs(world) {
  const ents = new Set([...world.entities, ...world.heroes]), found = new Set();
  for (const root of ents) {
    const stack = new Set();
    (function walk(v, path, depth) {
      if (v === null || typeof v !== "object" || depth > 12 || v instanceof Map || v instanceof Set || v instanceof WeakMap || ArrayBuffer.isView(v)) return;
      if (depth > 0 && ents.has(v)) { found.add(`${root.type}${path.replace(/\.\d+/g, ".#")} → ${v.type}`); return; }
      if (stack.has(v)) return;
      stack.add(v);
      for (const k of Object.keys(v)) if (k !== "def" && k !== "params" && k !== "moves" && k !== "hooks" && k !== "input") walk(v[k], `${path}.${k}`, depth + 1);
      stack.delete(v);
    })(root, "", 0);
  }
  return [...found];
}

tests["循環參照不會讓打包狀態無限遞迴：自己包含自己的欄位被略過，其他照常"] = (t) => {
  const w = multiWorld({ heroIds: ["hero.verdedge", "hero.rimeforge"], god: true });
  runTicks(w, 30);
  const hero = w.heroes[0];
  hero.skills.q.state.selfRef = hero; // 以前有記憶這樣寫（st.armorHero = hero）：房主每個 tick 丟錯、畫面掉事件、預警留在地上
  const loop = { name: "a" }; loop.me = loop; hero.testLoop = [loop];
  t.eq(entityRefs(w).filter((p) => p.includes("selfRef")).length, 1, "檢查工具抓得到這種欄位");
  const state = wire(captureState(w, refs));
  const h = state.entities[hero.id];
  t.ok(h && !("selfRef" in h.skills.q.state) && h.testLoop[0].name === "a" && !("me" in h.testLoop[0]), "循環的欄位略過，其他欄位還在");
  t.ok(h.skills.q.cooldownUntil !== undefined && state.entities[w.heroes[1].id], "其餘狀態完整");
};

tests["每個能施放的記憶：施放之後，狀態裡沒有存任何實體物件（英雄、敵人…）——用 id 或另外的表記"] = (t) => {
  const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
  const skills = content.all("skill").filter((d) => ["q", "r", "any", "movement"].includes(d.slot) && SKILL_HANDLERS[d.behavior]?.use && !d.unavailable);
  const heroOf = (d) => content.all("hero").find((h) => JSON.stringify(h.params.slots ?? h.params).includes(d.id))?.id ?? "hero.flinttrail";
  const bad = [];
  for (const def of skills) {
    const session = createSession({ content, storage: createMemoryStorage(), coop: true });
    session.newCoopRun({ seed: 21, players: [{ id: "a", heroId: "hero.verdedge" }, { id: "b", heroId: heroOf(def) }] });
    const guest = playerRuns(baseRun(session.run))[1];
    const key = def.slot === "movement" ? "dodge" : "q";
    if (def.slot === "movement") guest.equipment.movement = def.id; else guest.equipment.slots.q = { uid: 9001, id: def.id, level: 1 };
    session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
    const w = session.world;
    w.devGod = true;
    for (let i = 0; i < 90; i++) session.step([idle, idle]);
    const hero = w.heroes[1], enemy = w.entities.find((e) => e.type === "enemy" && e.alive);
    if (enemy) { hero.x = enemy.x - 2.5; hero.y = enemy.y; }
    const aim = { ...idle, ax: enemy?.x ?? hero.x + 3, ay: enemy?.y ?? hero.y };
    const refsSeen = new Set();
    // 按一下、放開、過一會再按一下（蓄力放開、再次施放），中間每 5 個 tick 檢查一次
    for (let i = 0; i < 240 && session.view === "room" && session.world === w; i++) {
      session.step([idle, { ...aim, [key]: i === 0 || i === 1 || i === 50 || i === 51 || i === 120 }]);
      w.events.length = 0;
      if (i % 5 === 0) for (const p of entityRefs(w)) refsSeen.add(p);
    }
    if (refsSeen.size) bad.push(`${def.id}：${[...refsSeen].join("、")}`);
    else captureState(w, refs);
  }
  t.eq(bad, [], `有記憶把實體物件存進狀態（${bad.length} 個）`);
};

export default tests;
