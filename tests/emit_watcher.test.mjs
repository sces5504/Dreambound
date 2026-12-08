// 發出事件的掛點（src/sim/world.js setEmitWatcher；架構整理第 3 輪：事件目錄）開著與關著，同一段模擬要完全一樣：
// 事件（含順序、seq、tick、每個欄位）、單人逐 tick 基準的雜湊。掛點只能讀事件。
// 這個測試會暫時換掉掛點（關掉＝null、開著＝會讀遍每個欄位的觀察＋事件目錄的檢查），結束一定還原（之後的測試可能靠它做檢查）。

import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { setEmitWatcher } from "../src/sim/world.js";
import { traceScript } from "./sp_trace.mjs";
import { createEventObserver } from "./event_observer.mjs";
import { checkEvent } from "../src/sim/event_catalog.js";
import { sharedContent, skillArena, advance, idle } from "./arena.mjs";

/** 在 fn 執行期間把掛點換成 watcher（null＝關掉），結束還原原本的。 */
function withWatcher(watcher, fn) {
  const prev = setEmitWatcher(watcher);
  try { return fn(); } finally { setEmitWatcher(prev); }
}

/** 開著時掛的：觀察＋事件目錄的檢查（tests/run_all.mjs 平常掛的就是檢查）。 */
const both = (obs) => (event, world) => { obs.watch(event, world); checkEvent(event); };

/** 技能測試場打 600 tick（普攻＋放技能），回傳全部事件的文字。 */
function arenaEvents() {
  const w = skillArena({ heroId: "hero.verdedge", line: 2.5, log: true });
  for (let i = 0; i < 600; i++) advance(w, 1, idle({ attack: i % 90 < 60, q: i % 120 === 0, w: i % 150 === 10, ax: w.hero.x + 2, ay: w.hero.y - 1 }));
  return JSON.stringify(w.eventLog);
}

const script = (name) => JSON.parse(gunzipSync(readFileSync(new URL(`./baseline/${name}.script.json.gz`, import.meta.url))).toString("utf8"));

export default {
  "掛點開著與關著：同一段戰鬥的事件完全一樣，觀察真的看到了事件"(t) {
    const off = withWatcher(null, arenaEvents);
    const obs = createEventObserver();
    const on = withWatcher(both(obs), arenaEvents);
    t.ok(off.length > 1000, "有發出事件");
    t.eq(on, off, "掛上觀察之後事件不一樣");
    t.ok(Object.keys(obs.result().events).length > 5, "觀察沒有看到事件");
  },

  "掛點開著與關著：單人逐 tick 基準的雜湊完全一樣（也跟凍結的一樣）"(t) {
    const content = sharedContent();
    for (const name of ["rules_curses", "boss_riftcrown"]) {
      const s = script(name);
      const off = withWatcher(null, () => traceScript(s, content));
      const on = withWatcher(both(createEventObserver()), () => traceScript(s, content));
      const frozen = JSON.parse(readFileSync(new URL(`./baseline/${name}.trace.json`, import.meta.url), "utf8"));
      t.eq(JSON.stringify(on), JSON.stringify(off), `${name}：掛上觀察之後逐 tick 雜湊不一樣`);
      t.eq(JSON.stringify(off.rooms), JSON.stringify(frozen.rooms), `${name}：跟凍結的基準不一樣`);
    }
  },

  "掛點會還原：換掉再換回來，拿到的是原本那個"(t) {
    const mine = () => {};
    const prev = setEmitWatcher(mine);
    t.ok(setEmitWatcher(prev) === mine, "拿回來的不是剛剛掛上的");
  },
};
