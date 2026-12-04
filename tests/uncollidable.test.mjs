// 迴避＝不可碰撞，不是無敵（規格 UncollidableEffect；使用者 2026-12-04「把迴避無敵拿掉（改成跟規格一樣）」；src/sim/uncollidable.js）：
// 迴避中敵人的範圍判定與投射物打不到，但身上已有狀態的跳傷害（流血、燃燒…）照樣會吃到；迴避結束後一樣會被打到；規格另外給無敵的位移（閃星）照舊無敵。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld, ticks } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { spawnArea } from "../src/sim/areas.js";
import { spawnProjectile } from "../src/sim/projectiles.js";
import { dealDamage } from "../src/sim/combat.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
function arena(heroId = "hero.verdedge") {
  const equipment = newRun(content, { seed: 1, heroId }).equipment;
  const w = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1, encounter: { kind: "waves", waves: [], scale: { hp: 1, damage: 1 } }, heroSetup: { heroId, equipment, hp: null } });
  w.hero.oneShot = { eligible: false, expires: -1 }; // 不讓單次致命傷害保護先救
  return w;
}
const dodge = (w) => { const h = w.hero; stepWorld(w, idle({ mx: 1, ax: h.x + 5, ay: h.y, dodge: true })); };
const enemyHit = (w, h) => dealDamage(w, { source: { team: "enemy", x: h.x + 1, y: h.y, alive: true }, target: h, base: 20, type: "physical", tags: { skill: "test" } });

export default {
  "迴避中：敵方命中打不到、而且不是無敵（invulnUntil 沒動）"(t) {
    const w = arena(), h = w.hero;
    dodge(w);
    t.ok(h.uncollidableUntil > w.tick, "迴避給不可碰撞");
    t.ok(!(h.invulnUntil > w.tick), "迴避不給無敵");
    const hp = h.hp;
    t.eq(enemyHit(w, h), null, "敵方的碰撞判定選不到");
    t.eq(h.hp, hp);
  },
  "迴避中：身上的流血照樣跳傷害（狀態的跳傷害不是碰撞判定）"(t) {
    const w = arena(), h = w.hero;
    dodge(w);
    h.statuses.bleed = { until: w.tick + ticks(2), nextTick: w.tick + 1, ticksLeft: 20, gap: 1 / 60, perTick: 3, sourceId: 0 };
    const hp = h.hp, until = h.uncollidableUntil;
    while (w.tick < until) stepWorld(w, idle());
    t.ok(h.hp < hp, `迴避期間流血扣了 ${(hp - h.hp).toFixed(1)}`);
  },
  "迴避中：敵方範圍判定落下也打不到；迴避結束後同樣的判定打得到"(t) {
    const w = arena(), h = w.hero;
    dodge(w);
    spawnArea(w, { team: "enemy", shape: { kind: "circle", x: h.x, y: h.y, r: 6 }, delay: 0, damage: 30, type: "physical", tags: { skill: "test" } });
    const hp = h.hp;
    stepWorld(w, idle());
    t.eq(h.hp, hp, "迴避中範圍判定沒打到");
    while (h.uncollidableUntil > w.tick || h.action) stepWorld(w, idle());
    spawnArea(w, { team: "enemy", shape: { kind: "circle", x: h.x, y: h.y, r: 6 }, delay: 0, damage: 30, type: "physical", tags: { skill: "test" } });
    stepWorld(w, idle());
    t.ok(h.hp < hp, "迴避結束後打得到");
  },
  "迴避中：敵方投射物穿過去（沒消失），迴避結束前沒扣血"(t) {
    const w = arena(), h = w.hero;
    dodge(w);
    const p = spawnProjectile(w, { team: "enemy", x: h.x - 1.5, y: h.y, dir: 0, speed: 30, r: 0.5, maxDist: 12, damage: 25, type: "physical", tags: { skill: "test" } });
    const hp = h.hp;
    for (let i = 0; i < 4 && h.uncollidableUntil > w.tick; i++) stepWorld(w, idle());
    t.eq(h.hp, hp);
    t.ok(p.hitIds.includes(h.id) && p.alive, "投射物碰到了但穿過去");
  },
  "閃星（規格 Se_M_Flicker：無敵＋不可碰撞）照舊無敵"(t) {
    const w = arena("hero.cinderloom"), h = w.hero;
    dodge(w);
    t.ok(h.invulnUntil > w.tick && h.uncollidableUntil > w.tick, "兩個都有");
  },
};
