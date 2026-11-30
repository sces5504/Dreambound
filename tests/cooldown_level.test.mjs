// 記憶升級減冷卻（規格 SkillTrigger.GetCooldownMultiplierOfSkillHastePerLevelBonus：每級 +6 技能急速，獨立 SkillBonus 跟其他加成相乘）：
// 模擬的冷卻、鎖冷卻的保底值、說明卡與說明文字的冷卻都要隨等級變短。2026-11-30 使用者回饋「記憶升級沒有減冷卻」。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { levelCooldownMultiplier, cooldownMultiplier } from "../src/sim/skills/skill_common.js";
import { describe, skillCooldownAt } from "../src/ui/describe.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const ownerOf = (id) => content.all("hero").find((h) => Object.values(h.slots).some((l) => l.includes(id))) ?? content.get("hero.verdedge");

/** 英雄 Q 槽裝某技能（某等級），前方放三隻敵人，按一次 Q，回傳之後看到的最大冷卻總長（tick）。 */
function cooldownAfterCast(skillId, level) {
  const hero = ownerOf(skillId);
  const eq = newRun(content, { seed: 1, heroId: hero.id }).equipment;
  eq.slots.q = { uid: 99, id: skillId, level };
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 40, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }, { id: "enemy.buttonback" }, { id: "enemy.slatepincer" }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId: hero.id, equipment: eq, hp: null },
  });
  for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 }));
  for (let i = 0; i < 90; i++) stepWorld(w, idle());
  const h = w.hero;
  w.entities.filter((e) => e.type === "enemy" && e.alive).forEach((e, i) => { e.x = h.x + (i - 1) * 1.2; e.y = h.y - 2.5; e.spawning = false; });
  let total = 0;
  for (let i = 0; i < 600; i++) {
    const t = w.entities.find((e) => e.type === "enemy" && e.alive);
    stepWorld(w, idle({ ax: t?.x ?? h.x, ay: t?.y ?? h.y - 3, q: i === 0 }));
    total = Math.max(total, w.hero.skills.q.cooldownTotal ?? 0);
  }
  return total;
}

export default {
  "等級倍率：1/(1+0.06×(等級−1))；跟精華急速相乘（規格 SkillTrigger.cs 各 SkillBonus 相乘）"(t) {
    t.eq(levelCooldownMultiplier(1), 1);
    t.eq(+levelCooldownMultiplier(11).toFixed(4), 0.625);
    const k = cooldownMultiplier({ level: 11, haste: 36, cdMults: {} });
    t.eq(+k.toFixed(4), +((1 / 1.6) * (1 / 1.36)).toFixed(4), "等級 11 × 36 急速＝相乘");
  },

  "施放後的冷卻隨等級變短：一般技能、有充能的技能、鎖到效果結束才冷卻的技能"(t) {
    // 獠影擊（一般）、凝霜扇（充能）、光之束（memories_common_rare_a_kit.lockCooldown：施放當下的保底值也要縮短）
    for (const id of ["skill.ink_bolt", "skill.frost_fan", "skill.beam_of_light", "skill.corrosive_trail"]) {
      const a = cooldownAfterCast(id, 1), b = cooldownAfterCast(id, 11);
      t.ok(a > 0 && Math.abs(b / a - 0.625) < 0.01, `${id}：1 級 ${a} tick、11 級 ${b} tick（應為 62.5%）`);
    }
  },

  "說明文字的冷卻跟著等級（說明卡 item_view.js 用同一個 skillCooldownAt）"(t) {
    const def = content.get("skill.ember_muzzle"); // 說明有「冷卻 {p.cooldown} 秒」
    t.eq(skillCooldownAt(def.params.cooldown, 1), def.params.cooldown);
    const at11 = skillCooldownAt(def.params.cooldown, 11);
    t.eq(at11, Math.round(def.params.cooldown * 0.625 * 10) / 10);
    t.ok(describe(content, def, { level: 11 }).includes(`>${at11}<`), "說明文字的冷卻是 11 級的值");
    t.ok(describe(content, def, { level: 1 }).includes(`>${def.params.cooldown}<`), "1 級照資料");
  },
};
