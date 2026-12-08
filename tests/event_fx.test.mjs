// 事件 → 特效配方的挑選（src/render/event_fx.js）：真的由模擬發出事件，交給 handleEvents，看它查了哪一條配方。
// 畫面的東西都用假的（只記「播了哪個配方鍵」），所以在 node 裡就能跑。
// 起因（2026-12-08）：emit 會把資料裡的 kind 改放到 subKind，夢塵石破碎的專屬特效因為還在比 ev.kind 而從來沒播過。

import { createContent } from "../src/content/index.js";
import { createWorld } from "../src/sim/world.js";
import { breakProp } from "../src/sim/room_mods.js";
import { newRun } from "../src/run/run.js";
import { createEventFx } from "../src/render/event_fx.js";

const content = createContent();

/** 一個最小的房間（只為了有 world 可以發事件）。 */
function room() {
  const equipment = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  return createWorld({ content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 1, damage: 1 }, initialDelay: 0.1, waves: [] },
    heroSetup: { heroId: "hero.verdedge", equipment, hp: null } });
}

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
};
