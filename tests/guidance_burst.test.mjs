// 指引祭壇的回復大圈（規格 Shrine_Guidance：1 秒後炸開、半徑 15、每格晚 0.02 秒；src/sim/room_mods.js guidanceBurst）。
// 使用者 2026-12-04：「引導祭壇（回血的）要像規格一樣有一個大圈圈恢復所有附近的人」。
import { multiWorld } from "./multi_harness.mjs";
import { stepWorld, ticks } from "../src/sim/world.js";
import { guidanceBurst, GUIDANCE_BURST } from "../src/sim/room_mods.js";

const idle = () => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false });

export default {
  "1 秒後炸開：圈內每位英雄都回復，圈外的不回復；越遠越晚"(t) {
    const w = multiWorld({ heroIds: ["hero.verdedge", "hero.rivetshade", "hero.flinttrail"], god: true, strict: false });
    for (const e of w.entities.filter((e) => e.type === "enemy")) { e.alive = false; e.hittable = false; }
    const [a, b, c] = w.heroes, x = a.x - 4, y = a.y; // 祭壇在 a 左邊 4 格
    b.x = a.x + 6; b.y = y; c.x = a.x + 30; c.y = y; // b 在圈內（10 格）；c 往右推到牆邊，離祭壇超過 15 格
    for (const h of w.heroes) h.hp = h.maxHp * 0.3;
    const log = [];
    w.eventLog = log;
    guidanceBurst(w, x, y, (h) => h.maxHp * 0.5);
    const cmds = () => w.heroes.map(idle);
    for (let i = 0; i < ticks(0.95); i++) stepWorld(w, cmds());
    t.ok(!log.some((e) => e.kind === "guidance.burst"), "還沒到 1 秒不炸");
    t.ok(Math.abs(a.hp - a.maxHp * 0.3) < 1, "還沒回復");
    for (let i = 0; i < ticks(0.5); i++) stepWorld(w, cmds());
    const burst = log.find((e) => e.kind === "guidance.burst");
    t.ok(burst && burst.r === GUIDANCE_BURST.radius, "炸開事件帶半徑 15（畫面照它畫圈）");
    const heals = log.filter((e) => e.kind === "heal" && e.reason === "guidance");
    const at = (h) => heals.find((e) => e.targetId === h.id);
    t.ok(at(a) && at(b), "圈內兩位都回復");
    const dc = Math.hypot(c.x - x, c.y - y);
    t.ok(dc > GUIDANCE_BURST.radius ? !at(c) : !!at(c), `圈外那位沒有回復（距離 ${dc.toFixed(1)}）`);
    t.ok(dc > GUIDANCE_BURST.radius, `測試：第三位真的在圈外（${dc.toFixed(1)}）`);
    t.ok(at(b).tick > at(a).tick, `遠的晚一點（${at(a).tick} → ${at(b).tick}）`);
    t.ok(a.hp >= a.maxHp * 0.79, "回復 50% 最大生命");
  },
};
