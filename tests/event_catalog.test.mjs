// 事件目錄（src/sim/event_catalog.js；架構整理第 3 輪）：目錄自己的格式、檢查函式的例子（名稱、少欄位、多欄位、kind／subKind、多人的 heroId）、手寫樣本的欄位、跟原始碼對得上
// （原始碼裡每個發出位置的名稱都在目錄、目錄每個名稱都找得到發出處、名稱是算出來的每一處都登記了它會產生哪些名稱）。
// 執行時那一半（整套測試期間每個發出的事件都要在目錄）在 tests/run_all.mjs。
import { readFileSync } from "node:fs";
import { allEvents, eventInfo, checkEvent, catalogProblems, COMPUTED, DATA_EVENTS, COMMON_FIELDS } from "../src/sim/event_catalog.js";
import { emit } from "../src/sim/world.js";
import { withHero } from "../src/sim/heroes.js";
import { scanEmitSites, scanEmitFields } from "../tools/event_scan.mjs";
import { emptyRoom, startingGear } from "./arena.mjs";

const scan = scanEmitSites();

export default {
  "目錄自己沒有寫錯：名稱不重複、格式對、發出者認得、每個都有說明、算出來的名稱都登記了"(t) {
    const problems = catalogProblems();
    t.ok(!problems.length, `事件目錄有問題：\n    ${problems.join("\n    ")}`);
    t.ok(allEvents().length >= 212, `目錄只有 ${allEvents().length} 個事件（2026-12-08 是 212 個）`);
    for (const e of allEvents()) t.ok(e.section && e.desc && e.from.length, `${e.name} 的資料不完整`);
  },

  "檢查函式：認得的名稱沒問題；不認得的名稱回一句話、指到目錄"(t) {
    const w = emptyRoom();
    t.eq(checkEvent(emit(w, "exit.open", { x: 1, y: 2 })), null, "登記過的名稱、欄位齊全：沒問題");
    const msg = checkEvent({ kind: "hit.typo", seq: 1, tick: 0 });
    t.ok(msg && msg.includes("hit.typo") && msg.includes("src/sim/event_catalog.js"), `訊息要說是哪個事件、去哪裡登記：${msg}`);
    t.ok(checkEvent({ seq: 1, tick: 0 }), "沒有名稱的事件也是問題");
    t.eq(eventInfo("hit.typo"), null);
    t.eq(eventInfo("rmm.use").computedAt.length, 1, "只從算出來的地方發出的名稱：有記下是哪一處");
  },

  "檢查函式：少了一定有的欄位、多了目錄沒寫的欄位，訊息指出事件與欄位"(t) {
    // 直接檢查物件（不經過 emit：經過 emit 的話測試執行器的掛點會把它當成這個測試的問題）
    const ok = { kind: "exit.open", seq: 1, tick: 0, x: 1, y: 2 };
    t.eq(checkEvent(ok), null);
    const { y, ...noY } = ok;
    const missing = checkEvent(noY);
    t.ok(missing && missing.includes("exit.open") && missing.includes("少了") && /\by\b/.test(missing), `少欄位要說事件與欄位：${missing}`);
    const extra = checkEvent({ ...ok, colour: "red" });
    t.ok(extra && extra.includes("exit.open") && extra.includes("colour") && extra.includes("目錄沒寫"), `多欄位要說事件與欄位：${extra}`);
    t.ok(checkEvent({ kind: "exit.open", tick: 0, x: 1, y: 2 }), "共通欄位（seq）也是一定有");
    t.eq(checkEvent({ ...ok, heroId: "hero.verdedge" }), null, "heroId 是共通的有時有：每個事件都可以帶");
    const info = eventInfo("hit");
    t.ok(info.must.includes("targetId") && info.may.includes("targetType") && !info.must.includes("seq"), "eventInfo 給 must／may（不含共通欄位）");
    t.ok(COMMON_FIELDS.must.includes("seq") && COMMON_FIELDS.may.includes("heroId"), "共通欄位只寫在 COMMON_FIELDS");
  },

  "檢查函式：資料裡的 kind 發出後在 subKind（目錄寫 subKind）"(t) {
    const w = emptyRoom();
    const ev = emit(w, "prop.break", { kind: "dreamStone", x: 1, y: 1, gold: 0, dust: 3 });
    t.eq(ev.subKind, "dreamStone");
    t.eq(checkEvent(ev), null, "prop.break：名稱仍是 prop.break、種類在 subKind");
    const asKind = checkEvent({ kind: "exit.open", seq: 1, tick: 0, x: 1, y: 2, subKind: "door" });
    t.ok(asKind && asKind.includes("subKind"), `沒登記 subKind 的事件帶了 subKind：要指出來（${asKind}）`);
    t.ok(checkEvent({ kind: "prop.break", seq: 1, tick: 0, x: 1, y: 1, gold: 0, dust: 3 }).includes("subKind"), "prop.break 的 subKind 是一定有");
  },

  "檢查函式：多人時 emit 自動加的 heroId 沒問題；發出處自己一定帶 heroId 的事件少了它要報"(t) {
    const seat = (heroId) => ({ heroId, equipment: startingGear(heroId), hp: null });
    const w = emptyRoom({ encounter: "none", heroSetups: [seat("hero.verdedge"), seat("hero.flinttrail")] });
    const ev = withHero(w, w.heroes[1], () => emit(w, "exit.open", { x: 1, y: 2 })); // 發出時的焦點英雄（模擬裡每位英雄的動作都在 withHero 裡）
    t.eq(ev.heroId, w.heroes[1].id);
    t.ok("heroId" in ev, "多人世界：emit 自動加 heroId");
    t.eq(checkEvent(ev), null);
    t.ok(eventInfo("cast").must.includes("heroId"), "cast 的 heroId 是發出處自己帶的（單人也有）");
    const msg = checkEvent({ kind: "cast", seq: 1, tick: 0, skill: "dodge", x: 0, y: 0 });
    t.ok(msg && msg.includes("heroId"), `cast 少了 heroId：${msg}`);
  },

  "手寫的事件樣本（整套測試發不出來的，tests/event_snapshots/samples.json 的 synthetic）也對得上目錄的欄位"(t) {
    const file = JSON.parse(readFileSync(new URL("./event_snapshots/samples.json", import.meta.url), "utf8"));
    const bad = [];
    for (const [name, data] of Object.entries(file.synthetic)) {
      const { kind, ...rest } = data; // 重發時 emit 把資料裡的 kind 改放 subKind
      const p = checkEvent({ ...rest, ...(kind !== undefined ? { subKind: kind } : {}), kind: name, seq: 1, tick: 0 });
      if (p) bad.push(p);
    }
    t.ok(!bad.length, `手寫樣本跟目錄對不上：\n    ${bad.join("\n    ")}`);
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

  "原始碼每個發出位置字面寫出的欄位都在目錄；資料全是字面的發出位置帶齊了一定有的欄位（測試沒跑到的發出處也檢查）"(t) {
    const bad = [];
    for (const site of scanEmitFields()) {
      const names = site.name ? [site.name] : COMPUTED.find((c) => site.at.startsWith(c.at + ":") && c.expr === site.expr)?.names ?? [];
      if (!names.length) { bad.push(`${site.at}：名稱是算出來的（${site.expr}），在 COMPUTED 查不到它會產生哪些名稱，欄位沒辦法檢查`); continue; }
      const keys = site.keys.map((k) => (k === "kind" ? "subKind" : k)); // 資料裡的 kind 發出後在 subKind
      if (site.via === "emitFx") keys.push("skillId", "phase"); // emitFx 自己帶的
      const literalOnly = !site.spreads.length && !site.whole;
      for (const name of names) {
        const info = eventInfo(name);
        if (!info) continue; // 名稱不在目錄：上面那條報
        const allowed = new Set([...COMMON_FIELDS.must, ...COMMON_FIELDS.may, ...info.must, ...info.may]);
        const extra = keys.filter((k) => !allowed.has(k));
        const missing = literalOnly ? info.must.filter((k) => !keys.includes(k)) : [];
        if (extra.length) bad.push(`${site.at} ${name}：目錄沒寫的欄位 ${extra.join("、")}`);
        if (missing.length) bad.push(`${site.at} ${name}：少了一定有的欄位 ${missing.join("、")}`);
      }
    }
    t.ok(!bad.length, `發出位置的欄位跟目錄對不上（發出處漏帶就補上，目錄寫漏就補欄位）：\n    ${bad.join("\n    ")}`);
  },

  "名稱寫在資料裡的（event: \"…\"）跟目錄的 DATA_EVENTS 一樣：名稱與檔案"(t) {
    const now = Object.fromEntries(Object.entries(scan.fromData).map(([n, at]) => [n, [...new Set(at.map((a) => a.split(":")[0]))].sort()]).sort(([a], [b]) => (a < b ? -1 : 1)));
    const listed = Object.fromEntries(Object.entries(DATA_EVENTS).map(([n, f]) => [n, [...f].sort()]).sort(([a], [b]) => (a < b ? -1 : 1)));
    t.eq(listed, now, "資料裡寫 event: 的名稱變了：更新 src/sim/event_catalog.js 的 DATA_EVENTS（新的名稱也要登記進目錄）");
  },
};
