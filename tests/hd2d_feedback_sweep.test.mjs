// HD-2D 的畫面回饋（src/render/hd2d/feedback.js）走過全部事件不會出錯（issue #36）：
// 它把事件交給舊畫面的 event_fx.js，特效庫換成「什麼都不播」的假橋接——播放器、事件對應會走到錄製器（tools/fx_compare/recorder.mjs）沒走過的路（特效的描述是空的、沒有精靈）。
// 一個事件丟錯誤＝那一幀整個畫不出來，所以這裡把整套測試的事件來源都餵一次：施放每個記憶、每個精華（插在秘法匕首上）、事件樣本（tests/event_snapshots/samples.json，含手寫的）。
// 呼叫者：tests/run_all.mjs。房間從 tests/arena.mjs 搭（castWorld、castTick 跟特效解析快照同一份）。

import fs from "node:fs";
import { emit, setEmitWatcher, DT } from "../src/sim/world.js";
import { createFeedback } from "../src/render/hd2d/feedback.js";
import { withFixedRandom } from "../tools/fx_compare/recorder.mjs";
import { castWorld, castTick } from "./fx_snapshot.mjs";
import { SAMPLES_URL } from "./event_snapshots.mjs";
import { sharedContent, skillArena } from "./arena.mjs";

const content = sharedContent();

let seen = 0; // 交出去的事件總數（確認真的有在餵）
/** 一個房間跑 total 個 tick，每個 tick 的事件交給新的畫面回饋；回傳出錯的訊息（沒有＝null）。 */
function sweep(world, total, keys) {
  const fb = createFeedback({ cam: { shake: 0 } });
  try {
    withFixedRandom(() => { for (let i = 0; i < total; i++) { const evs = castTick(world, keys(i)); seen += evs.length; fb.handleEvents(evs, world); fb.update(DT); } });
    return null;
  } catch (err) { return err.stack?.split("\n").slice(0, 3).join(" ← ") ?? String(err); }
}

/** 照槽位按鍵（同 tests/fx_snapshot.mjs 的 castScript，短一點）。 */
function keysFor(def) {
  if (def.slot === "basic") return { total: 120, keys: (i) => ({ attack: i < 100 }) };
  if (def.slot === "movement") return { total: 120, keys: (i) => ({ dodge: i === 0 || i === 60, mx: 1 }) };
  if (def.slot === "identity") return { total: 160, keys: (i) => ({ attack: i < 140, w: i === 30 }) };
  return { total: 160, keys: (i) => ({ q: i === 0 || i === 70 }) };
}

export default {
  "施放每個記憶：畫面回饋處理每個事件都不出錯"(t) {
    const bad = [], n0 = seen;
    for (const def of content.all("skill")) {
      const { total, keys } = keysFor(def);
      const err = sweep(castWorld(def.id), total, keys);
      if (err) bad.push(`${def.id}：${err}`);
    }
    t.ok(seen - n0 > 5000, `應該餵了很多事件（${seen - n0}）`);
    t.ok(!bad.length, `出錯的記憶（${bad.length}）：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "每個精華（插在秘法匕首上、普攻＋放 Q）：畫面回饋處理每個事件都不出錯"(t) {
    const bad = [];
    for (const def of content.all("essence")) {
      const err = sweep(castWorld("skill.mystic_dagger", [def.id]), 160, (i) => ({ attack: i < 140, q: i === 0 || i === 70 }));
      if (err) bad.push(`${def.id}：${err}`);
    }
    t.ok(!bad.length, `出錯的精華（${bad.length}）：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },

  "事件樣本（每種事件各一筆，含整套測試發不出來的手寫樣本）：畫面回饋都不出錯"(t) {
    const file = JSON.parse(fs.readFileSync(SAMPLES_URL, "utf8"));
    const samples = { ...file.synthetic, ...file.samples };
    const bad = [];
    for (const name of Object.keys(samples).sort()) {
      const world = skillArena({ heroId: "hero.verdedge", line: 2.5 });
      const { seq, tick, kind, subKind, ...data } = samples[name];
      if (subKind !== undefined) data.kind = subKind;
      const n0 = world.events.length;
      const prev = file.samples[name] ? undefined : setEmitWatcher(null); // 手寫的樣本不讓「整套測試沒發出過」的報告以為發過了（同 event_snapshots.mjs）
      try { emit(world, name, data); } finally { if (prev !== undefined) setEmitWatcher(prev); }
      const fb = createFeedback({ cam: { shake: 0 } });
      try { withFixedRandom(() => { fb.handleEvents(world.events.slice(n0), world); for (let i = 0; i < 30; i++) fb.update(DT); }); }
      catch (err) { bad.push(`${name}：${err.message}`); }
    }
    t.ok(Object.keys(samples).length > 50, "樣本夠多");
    t.ok(!bad.length, `出錯的事件（${bad.length}）：\n    ${bad.slice(0, 8).join("\n    ")}`);
  },
};
