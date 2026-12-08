// 事件 → 特效配方的挑選（src/render/event_fx.js）：真的由模擬發出事件，交給 handleEvents，看它查了哪一條配方。
// 畫面的東西都用假的（只記「播了哪個配方鍵」），所以在 node 裡就能跑。
// 起因（2026-12-08）：emit 會把資料裡的 kind 改放到 subKind，夢塵石破碎的專屬特效因為還在比 ev.kind 而從來沒播過。
// 預設查表（架構整理第 3 輪 #26；子模組 curse_fx.js 是 #27）：沒有專屬分支的事件，配方表有同名的配方就播；分派裡不能再寫「只轉給同名配方」的分支。
import { readFileSync } from "node:fs";
import { EVENT_FX } from "../src/content/fx_recipes.js";
import { allEvents } from "../src/sim/event_catalog.js";
import { scanConsumerRefs } from "../tools/event_scan.mjs";

import { breakProp } from "../src/sim/room_mods.js";
import { createEventFx } from "../src/render/event_fx.js";
import { createCurseFx } from "../src/render/curse_fx.js";
import { emptyRoom } from "./arena.mjs";

/** 一個最小的房間（只為了有 world 可以發事件）。 */
const room = () => emptyRoom({ initialDelay: 0.1 });

/** 假的畫面狀態：播放器只記下配方鍵，其餘都是不做事的替身。 */
function fakeScreen() {
  const played = [];
  const noop = () => {};
  const rc = {
    corpses: [], recoil: new Map(), vfx: {}, juice: { time: 0, aberration: 0, zoomKick: 0 }, markers: [], flashUntil: new Map(), afterimages: [], looping: new Map(), sustains: new Map(),
    shake: noop, flash: noop, addLight: noop, wave: noop, entityById: (world, id) => world.entities.find((e) => e.id === id),
    fxp: { play: (recipe, ev, world, col, key) => { played.push(key); return []; } },
  };
  return { rc, played };
}

/** 直接把幾個事件交給分派（不經過 emit），回傳查了哪些配方鍵。 */
function keysFor(events) {
  const world = room();
  const { rc, played } = fakeScreen();
  createEventFx(rc).handleEvents(events.map((ev, i) => ({ seq: i + 1, tick: 0, x: 5, y: 5, ...ev })), world);
  return played;
}

/** 事件特效的大分派裡有專屬分支的事件名稱。 */
const BRANCHES = new Set(scanConsumerRefs().filter((r) => r.at.startsWith("src/render/event_fx.js") && r.how === "case").map((r) => r.name));
const SUB_MODULES = ["mirage.", "miniboss.", "curse.", "lucid."]; // 這些前綴先交給子模組（mirage_fx.js、miniboss_fx.js、curse_fx.js）

/** 打碎一個道具，回傳畫面為它查的配方鍵。 */
function keysForBrokenProp(kind, extra) {
  const world = room();
  world.events.length = 0;
  breakProp(world, { x: 5, y: 5, kind, ...extra });
  const { rc, played } = fakeScreen();
  createEventFx(rc).handleEvents(world.events, world);
  return played;
}

export default {
  "夢塵石破碎播紫色晶屑，金礦石破碎播金幣（兩種石頭的特效不一樣）"(t) {
    t.eq(keysForBrokenProp("dreamStone", { dust: 3, propIndex: 0 }), ["prop.break.dust"], "夢塵石");
    t.eq(keysForBrokenProp("goldStone", { gold: 5, propIndex: 1 }), ["prop.break"], "金礦石");
  },

  "預設查表：沒有專屬分支、配方表有同名配方的事件，發出後播那份配方（例：經驗、金幣、英雄出現）"(t) {
    for (const kind of ["exp.gain", "gold.gain", "hero.spawn"]) {
      t.ok(!BRANCHES.has(kind) && EVENT_FX[kind], `${kind} 應該沒有專屬分支、配方表有同名配方`);
      t.eq(keysFor([{ kind, amount: 3 }]), [kind], kind);
    }
  },

  "預設查表：配方表沒有同名配方、也沒有專屬分支的事件不會出錯，什麼都不播"(t) {
    const quiet = allEvents().map((e) => e.name).filter((n) => !BRANCHES.has(n) && !EVENT_FX[n] && !SUB_MODULES.some((p) => n.startsWith(p)));
    t.ok(quiet.length > 0, "找不到這種事件（目錄裡全部都有分支或配方？）");
    t.eq(keysFor(quiet.map((kind) => ({ kind }))), [], `這些事件不該播任何配方：${quiet.join(", ")}`);
  },

  "詛咒與清醒夢的子模組也有預設查表：沒有專屬分支的 curse.*／lucid.* 事件播同名配方"(t) {
    const world = room();
    const { rc, played } = fakeScreen();
    const fx = createCurseFx(rc);
    for (const kind of ["curse.zap", "lucid.lifeline", "lucid.whispersAnger"]) {
      t.ok(EVENT_FX[kind], `${kind} 應該有同名配方`);
      fx.handle({ kind, x: 5, y: 5 }, world);
    }
    fx.handle({ kind: "curse.anchorDrop", x: 5, y: 5 }, world); // 沒有配方：不播、不出錯
    t.eq(played, ["curse.zap", "lucid.lifeline", "lucid.whispersAnger"]);
  },

  "分派（含子模組）裡沒有「只把事件轉給同名配方」的分支（那種事件靠預設查表：在配方表 EVENT_FX 加一筆就好）"(t) {
    for (const file of ["event_fx.js", "curse_fx.js", "miniboss_fx.js"]) {
      const src = readFileSync(new URL(`../src/render/${file}`, import.meta.url), "utf8");
      const forwarding = [
        ...[...src.matchAll(/^\s*case "([\w.]+)":\s*run\("\1", ev, world\);\s*break;/gm)].map((m) => m[1]), // case "x": run("x", …)
        ...[...src.matchAll(/((?:case "[\w.]+":\s*)+)run\(ev\.kind, ev, world\);\s*break;/g)].flatMap((m) => [...m[1].matchAll(/"([\w.]+)"/g)].map((q) => q[1])), // 一或多個 case 疊在一起：run(ev.kind, …)
      ];
      t.eq(forwarding, [], `src/render/${file} 有純轉發的分支：刪掉它，在 src/content/fx_recipes.js 的 EVENT_FX 加同名的配方就會播（預設查表）`);
    }
  },
};
