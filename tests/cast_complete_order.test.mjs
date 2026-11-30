// 施放完成（castComplete＝規格 AbilityTrigger.OnCastComplete → OnCastCompleteBeforePrepare）要在這次施放的傷害之前。
// GAME_AUDIT.md B3（2026-11-30 修）：以前有 23 個記憶在延遲回呼裡先造成傷害才 castComplete，精華「迴響鉚」（只收施放後的命中）因此永遠不觸發。
// 這裡對所有主動記憶逐一施放，檢查「第一次命中不早於施放完成」，並對修過的記憶實際鑲迴響鉚看它有沒有追擊。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld, drainEvents } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const ownerOf = (id) => content.all("hero").find((h) => Object.values(h.slots).some((l) => l.includes(id))) ?? content.get("hero.verdedge");
const ACTIVE = () => content.all("skill").filter((d) => !["basic", "movement", "identity"].includes(d.slot) && !d.passive);
// B3 修過的記憶（以前先傷害、後 castComplete）
const FIXED = ["skill.lunge", "skill.fleche", "skill.glacier_stomp", "skill.twin_balance", "skill.wall_breaker", "skill.swift_slash", "skill.ember_muzzle",
  "skill.cross_edge", "skill.chomp", "skill.ignite", "skill.lightning_dance", "skill.phase_shift", "skill.static_discharge", "skill.world_cracker",
  "skill.blink_burst", "skill.justice_guillotine", "skill.searing_charge", "skill.slice_throat", "skill.stygian_rush", "skill.vile_strike",
  "skill.winter_dive", "skill.warm_rift", "skill.vow_leap"];

/** Q 槽裝 skillId（可帶 Q 槽精華），前方三隻高血量敵人；回傳 world。 */
function arena(skillId, gems = []) {
  const hero = ownerOf(skillId);
  const eq = newRun(content, { seed: 1, heroId: hero.id }).equipment;
  eq.slots.q = { uid: 99, id: skillId, level: 1 };
  eq.gems.q = [0, 1, 2].map((i) => (gems[i] ? { uid: 900 + i, quality: 40, ...gems[i] } : null));
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 400, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.slatepincer" }, { id: "enemy.slatepincer" }, { id: "enemy.slatepincer" }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId: hero.id, equipment: eq, hp: null },
  });
  for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 }));
  for (let i = 0; i < 90; i++) stepWorld(w, idle());
  const h = w.hero;
  w.entities.filter((e) => e.type === "enemy" && e.alive).forEach((e, i) => { e.x = h.x + (i - 1) * 1.2; e.y = h.y - 2.5; e.spawning = false; });
  drainEvents(w);
  return w;
}
/** 按 Q（蓄力類 1 秒後再按一次放出），每 tick 呼叫 onTick；回傳 true 就停。 */
function play(w, ticksMax, onTick) {
  for (let i = 0; i < ticksMax; i++) {
    const t = w.entities.find((e) => e.type === "enemy" && e.alive);
    stepWorld(w, idle({ ax: t?.x ?? w.hero.x, ay: t?.y ?? w.hero.y - 3, q: i < 3 || (i > 60 && i < 63) }));
    if (onTick(i)) return;
  }
}

export default {
  "所有主動記憶：第一次命中不早於施放完成（castComplete）"(t) {
    const bad = [];
    for (const d of ACTIVE()) {
      const w = arena(d.id);
      const sk = w.hero.skills.q;
      if (!sk) continue;
      let seq = 0, cast = 0, hit = 0;
      sk.onCast.push(() => { cast ||= ++seq; });
      sk.onSkillHit.push((ww, hh, tg) => { if (tg.team !== hh.team) hit ||= ++seq; });
      play(w, 360, () => cast && hit);
      if (hit && (!cast || hit < cast)) bad.push(d.id);
    }
    t.eq(bad, [], "先命中才施放完成的記憶");
  },

  "B3：修過的記憶鑲「迴響鉚」都會追擊（以前目標清單是空的）"(t) {
    const none = [];
    for (const id of FIXED) {
      const w = arena(id, [{ id: "essence.echo_rivet" }]);
      let echoed = false;
      play(w, 360, () => (echoed ||= drainEvents(w).some((e) => e.kind === "hit" && e.tag === "echoRivet")));
      if (!echoed) none.push(id);
    }
    t.eq(none, [], "沒有迴響鉚追擊的記憶");
  },
};
