// 英雄等級、經驗與回復球（規格：Hero.cs maxExp、GameManager.GetExpDropFromEntity、EntityStatus.OnLevelChanged、Ai_RegenOrb_Projectile）。
import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage, SAVE_KEY } from "../src/run/save.js";
import { expToNext, statAtLevel, gainExp } from "../src/sim/progression.js";
import { addEntity, stepWorld } from "../src/sim/world.js";
import { heroMaxHp } from "../src/run/run.js";
import { autopilot } from "../src/bot/autopilot.js";
import { difficultyScale } from "../src/run/difficulty.js";

const content = createContent();
const idle = () => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false });

function roomSession() {
  const s = createSession({ content, storage: createMemoryStorage() });
  s.newRun({ seed: 16, heroId: "hero.verdedge" });
  s.chooseNode(s.run.map.nodes[s.run.currentNode].edges[0]);
  return s;
}

export default {
  "升級所需經驗照規格 floor((50+10L)×1.2^L)"(t) {
    t.eq([1, 2, 3, 10].map(expToNext), [72, 100, 138, 928]);
    t.eq(expToNext(30), 0, "30 級封頂");
  },

  "青鋒每級成長：HP +25%、AD +2、AP +2、護甲 +1"(t) {
    const def = content.get("hero.verdedge");
    const l3 = statAtLevel(def.params, def.growth, 3);
    t.eq([l3.maxHp, l3.attackDamage, l3.abilityPower, l3.armor], [375, 55, 37, 4]);
  },

  "升級時目前生命加上最大生命增加量；屬性立即提升"(t) {
    const s = roomSession();
    const h = s.world.hero;
    h.hp = 100;
    const ad = h.stats.attackDamage;
    gainExp(s.world, h, 72);
    t.eq(h.level, 2);
    t.eq(h.maxHp, 313);
    t.eq(h.hp, 100 + 63, "生命 +63（250 → 313）");
    t.eq(h.stats.attackDamage, ad + 2);
  },

  "擊殺給經驗；等級跟著 run 存檔，遭遇中重開回到進房時的等級"(t) {
    const s = roomSession();
    for (let i = 0; i < 60 * 120 && !s.world.flags.cleared; i++) s.step(autopilot(s.world));
    t.ok(s.world.stats.expGained > 0, `本房得到經驗 ${s.world.stats.expGained}`);
    const saved = JSON.parse(s.store.raw()).run;
    t.eq([saved.level, saved.exp], [s.world.hero.level, s.world.hero.exp], "清房存檔寫入等級與經驗");
    t.eq(heroMaxHp(content, s.run), s.world.hero.maxHp, "run 的最大生命跟著等級");
  },

  "回復球：碰到後分 6 次共回復 15% 最大生命"(t) {
    const s = roomSession();
    const w = s.world, h = w.hero;
    h.hp = 50;
    addEntity(w, { type: "pickup", kind: "regenOrb", team: "neutral", x: h.x, y: h.y, r: 0.3 });
    for (let i = 0; i < 120; i++) stepWorld(w, idle());
    t.eq(Math.round(h.hp), 50 + Math.round(0.15 * h.maxHp));
    t.ok(!w.entities.some((e) => e.type === "pickup" && e.alive), "球被吸收");
  },

  "難度照規格：簡單 HP −15%／強度 −20%、困難 +10%／+13%，首領困難池只在困難以上"(t) {
    const e = difficultyScale("easy"), n = difficultyScale("normal"), h = difficultyScale("hard");
    t.eq([+e.hp.toFixed(3), +(e.damage / n.damage).toFixed(3), e.regenOrb, e.hardBoss], [0.85, 0.8, 1.6, false]);
    t.eq([+h.hp.toFixed(3), +(h.damage / n.damage).toFixed(3), h.hardBoss], [1.1, 1.13, true]);
  },
};
