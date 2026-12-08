// 共用測試場地（tests/arena.mjs）自己的測試：每種場景建出來的東西符合說明。
// 其他測試檔靠它搭場地，所以這裡壞了要先修。

import { stepWorld } from "../src/sim/world.js";
import { sharedContent, idle, advance, startingGear, emptyRoom, placeEnemy } from "./arena.mjs";

export default {
  "idle：什麼都不按；給的欄位會蓋過去；每次都是新的物件"(t) {
    t.eq(idle(), { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false });
    t.eq(idle({ q: true, mx: 1 }).q, true);
    t.eq(idle({ q: true, mx: 1 }).mx, 1);
    t.ok(idle() !== idle(), "不共用同一個物件");
  },
  "內容：共用一份（只建一次）"(t) {
    t.ok(sharedContent() === sharedContent());
    t.ok(emptyRoom().content === sharedContent());
  },
  "startingGear：角色的起始配裝，每次都是新的一份（測試可以直接改）"(t) {
    const a = startingGear("hero.verdedge"), b = startingGear("hero.verdedge");
    t.eq(a, b);
    t.ok(a !== b && a.slots !== b.slots, "不共用");
    t.ok(a.slots.q?.id, "有起始記憶");
  },
  "空房間（預設＝空的波次）：只有英雄，還沒清房；走進去之後才算清完"(t) {
    const w = emptyRoom();
    t.eq(w.roomId, "room.grove_crossing");
    t.eq([w.tick, w.depth, w.nodeType], [0, 1, "combat"]);
    t.eq(w.hero.contentId, "hero.verdedge");
    t.eq(w.entities.filter((e) => e.type === "enemy").length, 0);
    t.eq([w.flags.cleared, w.flags.exitOpen], [false, false]);
    t.eq(w.eventLog, null, "沒要求就不記事件");
    advance(w, 40, idle({ my: -1 }));
    advance(w, 120);
    t.ok(w.flags.cleared, "走進去、等一下 → 清房");
  },
  "空房間（沒有遭遇）：一建好就是已清、出口開"(t) {
    const w = emptyRoom({ encounter: "none" });
    t.eq([w.flags.cleared, w.flags.exitOpen], [true, true]);
    t.eq(w.encounter.kind, "none");
  },
  "空房間：角色、種子、房間、倍率、配裝、英雄設定、事件紀錄都可以指定"(t) {
    const gear = startingGear("hero.flinttrail");
    gear.slots.q = { uid: 91, id: gear.slots.q.id, level: 3 };
    const w = emptyRoom({ heroId: "hero.flinttrail", equipment: gear, seed: 1234, scale: { hp: 1, damage: 0 }, hero: { level: 4 }, log: true });
    t.eq(w.hero.contentId, "hero.flinttrail");
    t.eq(w.roomSeed, 1234);
    t.eq(w.encounter.scale.damage, 0);
    t.eq([w.hero.skills.q.uid, w.hero.skills.q.level], [91, 3]);
    t.eq(w.hero.level, 4);
    t.eq(w.eventLog, []);
    t.throws(() => emptyRoom({ encounter: "boss" }), /encounter/);
  },
  "同樣的設定建兩次，起始狀態一樣（亂數也一樣）"(t) {
    const a = emptyRoom({ seed: 9 }), b = emptyRoom({ seed: 9 });
    t.eq([a.hero.x, a.hero.y, a.rng.s, a.rng.draws], [b.hero.x, b.hero.y, b.rng.s, b.rng.draws]);
  },
  "placeEnemy：在英雄旁邊放一隻敵人（木樁）"(t) {
    const w = emptyRoom();
    const e = placeEnemy(w, "enemy.buttonback", 3, -4, { spawnTime: 0.02 });
    t.eq([e.x, e.y], [w.hero.x + 3, w.hero.y - 4]);
    t.eq(e.contentId, "enemy.buttonback");
    const w2 = emptyRoom({ enemies: [{ id: "enemy.buttonback", dx: 3, dy: -4, spawnTime: 0.02 }] });
    const e2 = w2.entities.find((x) => x.type === "enemy");
    t.eq([e2.x, e2.y, e2.hp], [e.x, e.y, e.hp]);
  },
  "advance：推進 N 個 tick；可以每個 tick 給不同的按鍵"(t) {
    const w = emptyRoom();
    advance(w, 7);
    t.eq(w.tick, 7);
    const y0 = w.hero.y;
    advance(w, 10, (i) => idle({ my: i < 5 ? -1 : 0 }));
    t.eq(w.tick, 17);
    t.ok(w.hero.y < y0, "前 5 個 tick 往上走");
    const twin = emptyRoom();
    for (let i = 0; i < 7; i++) stepWorld(twin, idle());
    for (let i = 0; i < 10; i++) stepWorld(twin, idle({ my: i < 5 ? -1 : 0 }));
    t.eq([w.hero.x, w.hero.y], [twin.hero.x, twin.hero.y], "跟自己一步一步走一樣");
  },
};
