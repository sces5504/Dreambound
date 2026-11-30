// 記憶（技能）規約的執行檢查（docs/CONTENT_RULES.md）：每個主動技能都能裝進 Q 槽、在敵人旁施放，
// 並發出統一的 skill.fx 特效事件；有傷害係數的技能要真的打到敵人。被動技能要能初始化並撐過一場戰鬥。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";

const content = createContent();
const idle = (extra = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...extra });
const ownerOf = (skillId) => content.all("hero").find((h) => Object.values(h.slots).some((list) => list.includes(skillId))) ?? content.get("hero.verdedge");

/** 讓英雄裝上某技能（Q 槽或被動），站在三隻鈕甲前面。 */
function arena(skillId) {
  const def = content.get(skillId);
  const hero = ownerOf(skillId);
  const eq = newRun(content, { seed: 1, heroId: hero.id }).equipment;
  if (def.slot === "identity") eq.identity = skillId; else eq.slots.q = { uid: 99, id: skillId, level: 1 };
  if (NEEDS_OTHER_CAST.has(def.behavior)) eq.slots.w = { uid: 98, id: "skill.mystic_dagger", level: 1 }; // 回溯刻度：要先用過別的記憶才能施放（規格 skill.0049）
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 4, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }, { id: "enemy.buttonback" }, { id: "enemy.slatepincer" }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId: hero.id, equipment: eq, hp: null },
  });
  w.eventLog = [];
  for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 })); // 走進去觸發封門
  for (let i = 0; i < 90; i++) stepWorld(w, idle());
  // 把敵人排到英雄前方 2.5 格
  const h = w.hero;
  const d = def.params.inner ? (def.params.inner + def.params.outer) / 2 : 2.5; // 空心環技能（燼環）：敵人站在環帶上
  w.entities.filter((e) => e.type === "enemy" && e.alive).forEach((e, i) => { e.x = h.x + (i - 1) * 1.2; e.y = h.y - d; e.spawning = false; });
  return w;
}

const tests = {};
const active = content.all("skill").filter((d) => ["q", "r", "any"].includes(d.slot));
const NO_DIRECT_DAMAGE = new Set(["riposte", "epRewind"]); // 迎刃要被打才會反擊；回溯刻度的追加傷害要下一個記憶命中存活目標（tests/required_e.test.mjs 驗證）
const NEEDS_OTHER_CAST = new Set(["epRewind"]); // 先按 W 放別的記憶，再按 Q（必做核對 E 組）
for (const def of active) {
  tests[`${def.id}：施放後發出統一特效${def.params.dmg && !NO_DIRECT_DAMAGE.has(def.behavior) ? "並造成傷害" : ""}`] = (t) => {
    const w = arena(def.id);
    const h = () => w.hero;
    for (let i = 0; i < 360; i++) {
      const target = w.entities.find((e) => e.type === "enemy" && e.alive);
      const aim = target ? { ax: target.x, ay: target.y } : { ax: h().x, ay: h().y - 3 };
      // 第 1 tick 施放；之後每 70 tick 再按一次（再按／蓄力放出／架式衝拳），並持續普攻（觸發普攻類技能）
      stepWorld(w, idle({ ...aim, q: i === 0 || i % 70 === 69, w: NEEDS_OTHER_CAST.has(def.behavior) && (i === 0 || i === 100), attack: i > 5 }));
      for (const e of w.entities) if (e.type === "enemy" && e.alive) { e.hp = Math.max(e.hp, e.maxHp * 0.5); }
    }
    const fx = w.eventLog.filter((e) => e.kind === "skill.fx" && e.skillId === def.id);
    t.ok(fx.length > 0, `${def.id} 沒有發出 skill.fx`);
    if (def.params.dmg && !NO_DIRECT_DAMAGE.has(def.behavior)) {
      const hits = w.eventLog.filter((e) => e.kind === "hit" && e.targetTeam === "enemy" && (e.slot === "q" || e.tag === def.behavior));
      t.ok(hits.length > 0, `${def.id} 沒有打到敵人`);
    }
  };
}

tests["每個被動都能初始化並撐過 6 秒戰鬥"] = (t) => {
  for (const def of content.all("skill").filter((d) => d.slot === "identity")) {
    const w = arena(def.id);
    for (let i = 0; i < 360; i++) {
      const target = w.entities.find((e) => e.type === "enemy" && e.alive);
      stepWorld(w, idle({ ax: target?.x ?? 0, ay: target?.y ?? 0, attack: true, dodge: i === 100 }));
    }
    t.ok(w.hero.alive, def.id);
  }
};

export default tests;
