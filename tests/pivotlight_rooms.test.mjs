// 樞光庭的原版房間與正常入口（docs/zones/special_primus.md「房間與入口」、docs/ROOM_LAYOUTS.md「樞光庭」）：
// 佈局資料（room.0057 起點、room.0055 門廊、room.0054 首領房＋平移過來的終局區）、片塊角度、終局位置在可走格上、
// 寂鐘原（tier 3）首領清房 → 出口旁的「初始之夢」裂隙 → 樞光庭；不走裂隙從出口離開＝通關。
import { createContent } from "../src/content/index.js";
import { newRun, dreamZoneFor } from "../src/run/run.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { killEntity } from "../src/sim/combat.js";
import { makeGrid, isWalkable, cellIndex } from "../src/sim/room_grid.js";
import { layoutOf } from "../src/content/room_layouts/index.js";
import { sliceAt, sliceCenter } from "../src/sim/batches/zone_special_primus_arena.js";
import { nearExit } from "../src/sim/room_sections.js";

const content = createContent();
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });

/** 可走格上從 a 走得到的格（4 方向）。 */
function reach(grid, a) {
  const seen = new Uint8Array(grid.walk.length), st = [cellIndex(grid, a.x, a.y)];
  seen[st[0]] = 1;
  while (st.length) {
    const i = st.pop(), c = i % grid.cols;
    for (const j of [c > 0 ? i - 1 : -1, c < grid.cols - 1 ? i + 1 : -1, i - grid.cols, i + grid.cols]) if (j >= 0 && j < grid.walk.length && grid.walk[j] && !seen[j]) { seen[j] = 1; st.push(j); }
  }
  return (p) => !!seen[cellIndex(grid, p.x, p.y)];
}

/** 原版首領房裡的三誓斷界者（傷害低）。 */
function specRing() {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const encounter = { kind: "boss", boss: "enemy.trioath", scale: { hp: 1, damage: 0.05, specialSkill: 0.25 }, initialDelay: 0.1 };
  return createWorld({ content, roomId: "room.spec_0054", roomSeed: 11, nodeType: "boss", depth: 1, encounter, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
}

export default {
  "佈局：三間原版房間都在、區域房間池用它們，舊的手做房間留在 legacyRoomPools"(t) {
    const z = content.get("zone.pivotlight");
    t.eq(z.params.roomPools, { start: ["room.spec_0057"], combat: ["room.spec_0055"], merchant: [], boss: ["room.spec_0054"] });
    t.eq(z.params.legacyRoomPools.boss, ["room.pivot_ring"]);
    for (const id of ["room.pivot_gate", "room.pivot_porch", "room.pivot_ring"]) t.ok(content.has(id), `舊房間 ${id} 還在（舊存檔）`);
    for (const num of ["0054", "0055", "0057"]) {
      const l = layoutOf(num), g = makeGrid(l);
      t.eq(l.zone, "zone.0008");
      t.ok(isWalkable(g, l.hero[0], l.hero[1]), `${num} 英雄出生點可走`);
      t.ok(l.exits.length || l.role === "boss", `${num} 有出口`);
      for (const e of l.exits) t.ok(reach(g, { x: l.hero[0], y: l.hero[1] })({ x: e.at[0], y: e.at[1] }), `${num} 出口走得到`);
      t.eq(content.get(`room.spec_${num}`).params.theme, "pivotlight");
    }
    t.eq(layoutOf("0055").exits[0].kind, "primusDoor", "門廊的出口＝規格 Shrine_PrimusDoor 的位置");
    t.ok(content.get("room.spec_0055").params.disableRewards, "門廊 disableRewards");
  },

  "首領房：場地圓、片塊角度照 Primus_Pizza（19.37°）、終局門檻與光柱在可走格上、和場地不相連"(t) {
    const l = layoutOf("0054"), g = makeGrid(l), def = content.get("room.spec_0054").params;
    const c = def.arena.center;
    t.eq(def.arena.sliceOffsetDeg, 19.37);
    const fromArena = reach(g, c);
    for (let a = 0; a < 16; a++) { // 場地：半徑 16 都可走、走得到（規格 Room_BossArena 半徑 18.5，導航網格邊緣不是正圓）
      const p = { x: c.x + Math.cos(a / 16 * Math.PI * 2) * 18, y: c.y + Math.sin(a / 16 * Math.PI * 2) * 16 };
      t.ok(isWalkable(g, p.x, p.y) && fromArena(p), `場地 ${a}`);
    }
    const th = def.ending.threshold, pl = def.ending.pillar;
    t.ok(isWalkable(g, th.x, th.y) && isWalkable(g, pl.x, pl.y), "門檻、光柱可走");
    t.ok(reach(g, th)(pl), "門檻走得到光柱");
    t.ok(!fromArena(th), "終局區和場地不相連（傳送過去）");
    t.ok(Math.abs(Math.hypot(pl.x - th.x, pl.y - th.y) - 51.98) < 0.5, "門檻—光柱距離照規格（約 52）");
    t.ok(pl.y < th.y && Math.abs(def.ending.threshold.dir + Math.PI / 2) < 0.01, "光柱在門檻 forward（畫面上方）");
    const w = specRing();
    for (let i = 0; i < 60 * 12 && !w.primusArena; i++) stepWorld(w, idle({ my: i < 50 ? -1 : 0 }));
    t.ok(w.primusArena, "首領出場、建立場地");
    const b = w.entities.find((e) => e.contentId === "enemy.trioath");
    for (const s of w.primusArena.slices) { const p = sliceCenter(w, s, b); t.eq(sliceAt(w, p.x, p.y), s, `片塊 ${s.index} 的中心在自己身上`); t.ok(isWalkable(g, p.x, p.y), `片塊 ${s.index} 中心可走`); }
    t.eq(sliceAt(w, th.x, th.y), null, "終局區不屬於任何片塊");
  },

  "入口：只有最後一區（tier 3）首領之後才有裂隙；兩次 F 進樞光庭（地圖 3 節點）"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 5, heroId: "hero.verdedge" });
    t.eq(dreamZoneFor(content, s.run), null, "暮穗林（tier 0）沒有");
    s.run.zonePlan = ["zone.duskhusk", "zone.hushbell"]; // 第二區就是最後一區（寂鐘原 tier 3）
    t.ok(s.dev({ type: "zone" }).ok && s.run.zoneId === "zone.hushbell");
    t.eq(dreamZoneFor(content, s.run), "zone.pivotlight");
    t.ok(s.dev({ type: "boss" }).ok);
    const w = s.world;
    const goal = w.room.sections.find((x) => x.combat)?.goal ?? w.room.heroSpawn;
    w.hero.x = goal.x; w.hero.y = goal.y;
    let boss = null;
    for (let i = 0; i < 60 * 30 && !(boss = w.entities.find((e) => e.alive && e.boss && !e.spawning)); i++) s.step(idle());
    t.ok(boss, "寂鐘原首領出場");
    for (let i = 0; i < 60 * 30 && !w.flags.cleared; i++) { const b = w.entities.find((e) => e.alive && e.boss); if (b && !b.spawning) killEntity(w, b, w.hero); w.hero.hp = w.hero.maxHp; s.step(idle()); }
    t.ok(w.flags.cleared && s.run.phase === "room", "清房但還沒結算（要選出口或裂隙）");
    t.ok(s.run.dreamRift && w.loot.dreamRift, "出口旁有「初始之夢」裂隙");
    t.ok(s.run.shrines[s.run.currentNode]?.type === "bossSoul", "首領靈魂祭壇照常");
    const r = w.loot.dreamRift;
    t.ok(Math.hypot(r.x - w.room.exitAt.x, r.y - w.room.exitAt.y) > 2.6 && Math.hypot(r.x - w.room.altar.x, r.y - w.room.altar.y) > 2.6, "離出口與祭壇夠遠（F 不會搶）");
    w.hero.x = r.x; w.hero.y = r.y + 0.5;
    s.step(idle({ interact: true })); s.step(idle());
    t.eq(s.view, "room", "第一次 F 只要求確認");
    t.ok(s.nearby()?.kind === "dreamRift" && s.nearby().confirm, "提示「再按一次」");
    s.step(idle({ interact: true })); s.step(idle());
    t.eq([s.view, s.run.zoneId, s.world?.roomId], ["room", "zone.pivotlight", "room.spec_0057"], "直接進樞光庭的起點房（規格 TravelToZone）");
    t.ok(!s.run.dreamRift && s.log.some((l) => l.type === "dreamRift"));
    // 起點出口 → 門廊（規格 nextNodeIndex 1）→ 敲門 → 首領房（LoadNode 2），都不經地圖（三個節點同一點）
    const press = () => { s.step(idle({ interact: true })); s.step(idle()); };
    let ex = s.world.room.exitAt;
    t.ok(s.world.flags.exitOpen, "起點房出口開著");
    s.world.hero.x = ex.x; s.world.hero.y = ex.y;
    press();
    t.eq([s.view, s.world?.roomId, s.run.currentNode], ["room", "room.spec_0055", 1]);
    t.ok(s.world.flags.exitOpen && !s.run.shrines[s.run.currentNode], "門廊進房即清、沒有祭壇（disableRewards）");
    ex = s.world.room.exitAt;
    s.world.hero.x = ex.x; s.world.hero.y = ex.y + 1;
    t.ok(nearExit(s.world), "門口可以按 F（敲門）");
    press();
    t.eq([s.view, s.world?.roomId, s.run.currentNode], ["room", "room.spec_0054", 2]);
    t.eq(s.world.nodeType, "boss");
  },

  "不走裂隙：最後一區首領房從一般出口離開＝通關（沒有結局名）"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 6, heroId: "hero.verdedge" });
    s.run.zonePlan = ["zone.duskhusk", "zone.hushbell"];
    s.dev({ type: "zone" }); s.dev({ type: "boss" });
    const w = s.world;
    const goal = w.room.sections.find((x) => x.combat)?.goal ?? w.room.heroSpawn;
    w.hero.x = goal.x; w.hero.y = goal.y;
    for (let i = 0; i < 60 * 60 && !w.flags.exitOpen; i++) { const b = w.entities.find((e) => e.alive && e.boss); if (b && !b.spawning) killEntity(w, b, w.hero); w.hero.hp = w.hero.maxHp; s.step(idle()); }
    t.ok(w.flags.exitOpen, "出口開了");
    w.flags.altarReady = false; // 原版首領房的出口和首領靈魂祭壇都在場地中心：這裡略過祭壇
    w.hero.x = w.room.exitAt.x; w.hero.y = w.room.exitAt.y;
    s.step(idle({ interact: true })); s.step(idle());
    t.eq(s.view, "results");
    t.eq([s.run.result.outcome, s.run.result.ending ?? null], ["victory", null]);
  },
};
