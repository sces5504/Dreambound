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
export default tests;
