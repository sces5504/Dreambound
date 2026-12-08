// 事件目錄（src/sim/event_catalog.js；架構整理第 3 輪）：目錄自己的格式、檢查函式的例子、跟原始碼對得上
// （原始碼裡每個發出位置的名稱都在目錄、目錄每個名稱都找得到發出處、名稱是算出來的每一處都登記了它會產生哪些名稱）。
// 執行時那一半（整套測試期間每個發出的事件都要在目錄）在 tests/run_all.mjs。
import { allEvents, eventInfo, checkEvent, catalogProblems, COMPUTED, DATA_EVENTS } from "../src/sim/event_catalog.js";
import { emit } from "../src/sim/world.js";
import { scanEmitSites } from "../tools/event_scan.mjs";
import { emptyRoom } from "./arena.mjs";

const scan = scanEmitSites();

export default {
  "目錄自己沒有寫錯：名稱不重複、格式對、發出者認得、每個都有說明、算出來的名稱都登記了"(t) {
    const problems = catalogProblems();
    t.ok(!problems.length, `事件目錄有問題：\n    ${problems.join("\n    ")}`);
    t.ok(allEvents().length >= 212, `目錄只有 ${allEvents().length} 個事件（2026-12-08 是 212 個）`);
    for (const e of allEvents()) t.ok(e.section && e.desc && e.from.length, `${e.name} 的資料不完整`);
  },

  "檢查函式：認得的名稱沒問題；不認得的名稱回一句話、指到目錄；資料裡的 kind 改放 subKind 不影響名稱"(t) {
    const w = emptyRoom();
    t.eq(checkEvent(emit(w, "hit", { targetId: 1 })), null, "登記過的名稱不該有問題");
    t.eq(checkEvent(emit(w, "prop.break", { kind: "dreamStone", x: 1, y: 1 })), null, "資料帶 kind 的事件：名稱仍是 prop.break");
    const msg = checkEvent({ kind: "hit.typo", seq: 1, tick: 0 });
    t.ok(msg && msg.includes("hit.typo") && msg.includes("src/sim/event_catalog.js"), `訊息要說是哪個事件、去哪裡登記：${msg}`);
    t.ok(checkEvent({ seq: 1, tick: 0 }), "沒有名稱的事件也是問題");
    t.eq(eventInfo("hit.typo"), null);
    t.eq(eventInfo("rmm.use").computedAt.length, 1, "只從算出來的地方發出的名稱：有記下是哪一處");
  },

  "原始碼裡每個發出位置的名稱都在目錄"(t) {
    const missing = Object.entries(scan.sites).filter(([n]) => !eventInfo(n)).map(([n, at]) => `${n}（${at.slice(0, 2).join("、")}）`);
    t.ok(!missing.length, `這些名稱有發出、目錄沒有（到 src/sim/event_catalog.js 登記）：\n    ${missing.join("\n    ")}`);
  },

  "目錄每個名稱都找得到發出處（字面的發出位置，或登記的算出來的位置）"(t) {
    const computed = new Set(COMPUTED.flatMap((c) => c.names));
    const orphans = allEvents().map((e) => e.name).filter((n) => !scan.sites[n] && !computed.has(n));
    t.ok(!orphans.length, `目錄裡這些名稱找不到發出處（刪掉，或補登記它是從哪裡算出來的）：${orphans.join(", ")}`);
  },

  "名稱是算出來的每一處都登記了（檔案與運算式一字不差），登記的每一處原始碼都還在"(t) {
    const key = (file, expr) => `${file}｜${expr}`;
    const inSource = new Set(scan.computed.map((c) => key(c.file, c.expr)));
    const inCatalog = new Set(COMPUTED.map((c) => key(c.at, c.expr)));
    const unlisted = [...inSource].filter((k) => !inCatalog.has(k));
    const stale = [...inCatalog].filter((k) => !inSource.has(k));
    t.ok(!unlisted.length, `這些發出位置的名稱是算出來的，但目錄的 COMPUTED 沒有登記（寫下它會產生哪些名稱）：\n    ${unlisted.join("\n    ")}`);
    t.ok(!stale.length, `目錄的 COMPUTED 登記的位置在原始碼找不到了（運算式改了？）：\n    ${stale.join("\n    ")}`);
    for (const c of scan.computed) {
      const entry = COMPUTED.find((x) => x.at === c.file && x.expr === c.expr);
      for (const n of c.names) t.ok(entry?.names.includes(n), `${c.file}：運算式裡寫了「${n}」，COMPUTED 那一筆沒列`);
    }
  },

  "名稱寫在資料裡的（event: \"…\"）跟目錄的 DATA_EVENTS 一樣：名稱與檔案"(t) {
    const now = Object.fromEntries(Object.entries(scan.fromData).map(([n, at]) => [n, [...new Set(at.map((a) => a.split(":")[0]))].sort()]).sort(([a], [b]) => (a < b ? -1 : 1)));
    const listed = Object.fromEntries(Object.entries(DATA_EVENTS).map(([n, f]) => [n, [...f].sort()]).sort(([a], [b]) => (a < b ? -1 : 1)));
    t.eq(listed, now, "資料裡寫 event: 的名稱變了：更新 src/sim/event_catalog.js 的 DATA_EVENTS（新的名稱也要登記進目錄）");
  },
};
