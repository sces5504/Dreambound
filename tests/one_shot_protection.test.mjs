// 單次致命傷害保護（規格 Se_HeroOneShotProtection；照規格包 portable/test_hero_hit_protection.mjs 的情境）：
// 生命 > 80% 時 0.7 秒內被打到 ≤ 15% → 留 15%、每房一次；窗口沒過之前連打也不會死；碎身／易碎／盾心關掉；錨鍊斷裂（IgnoreDamageImmunity）擋不住。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { dealDamage } from "../src/sim/combat.js";
import { rebuildHero } from "../src/sim/hero.js";
import { ONE_SHOT } from "../src/sim/one_shot_protection.js";
import { applyRunEffects } from "../src/sim/batches/roommods_more.js";

const content = createContent();
const idle = () => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false });
function makeWorld(curses = []) {
  const hero = content.get("hero.verdedge");
  const equipment = newRun(content, { seed: 1, heroId: hero.id }).equipment;
  const heroSetup = { heroId: hero.id, equipment, hp: null, runFx: { curses } };
  const w = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1, encounter: { kind: "waves", waves: [], scale: { hp: 1, damage: 1 }, difficulty: "normal" }, heroSetup });
  applyRunEffects(w, w.hero, heroSetup.runFx, w.hero.hp); // 詛咒（session 在每次建英雄後呼叫）
  w.eventLog = [];
  const foe = createEnemy(w, "enemy.bristlefoot", w.hero.x + 30, w.hero.y, { spawnTime: 0.01 });
  foe.ai = { ...foe.ai, frozen: true };
  return { w, foe, setup: heroSetup };
}
const hit = (w, foe, base, tags = {}) => dealDamage(w, { source: foe, target: w.hero, base, type: "true", tags: { skill: "test", ...tags } });

export default {
  "滿血被一下打死 → 留 15% 生命，這個房間用掉（第二次就死）"(t) {
    const { w, foe } = makeWorld();
    stepWorld(w, idle());
    const h = w.hero;
    hit(w, foe, h.maxHp * 5);
    t.ok(h.alive && Math.abs(h.hp - h.maxHp * ONE_SHOT.floor) < 1e-6, `留 15%（${h.hp}/${h.maxHp}）`);
    t.eq(w.eventLog.filter((e) => e.kind === "hero.oneShotSave").length, 1, "發一次救命事件");
    for (let i = 0; i < 60; i++) stepWorld(w, idle()); // 窗口過了
    h.hp = h.maxHp; for (let i = 0; i < 3; i++) stepWorld(w, idle()); // 回滿也不會再有（每房一次）
    hit(w, foe, h.maxHp * 5);
    t.ok(h.hp <= 0 || !h.alive, "同一房間第二次不保護");
  },

  "保護窗裡連打也不會死：從 > 80% 被打下來後 0.7 秒內都留 15%；過了就沒有"(t) {
    const { w, foe } = makeWorld();
    stepWorld(w, idle());
    const h = w.hero;
    hit(w, foe, h.maxHp * 0.5); // 50%：不到 15%，不用掉
    t.ok(h.oneShot.eligible, "沒打到 15% 不算用掉");
    for (let i = 0; i < 30; i++) stepWorld(w, idle()); // 0.5 秒：還在窗口裡
    hit(w, foe, h.maxHp); hit(w, foe, h.maxHp);
    t.ok(h.alive && Math.abs(h.hp - h.maxHp * 0.15) < 1e-6, "窗口裡被連打兩下都留 15%");
    const { w: w2, foe: f2 } = makeWorld();
    stepWorld(w2, idle());
    hit(w2, f2, w2.hero.maxHp * 0.5);
    for (let i = 0; i < 50; i++) stepWorld(w2, idle()); // 0.83 秒：窗口過了
    hit(w2, f2, w2.hero.maxHp);
    t.ok(w2.hero.hp <= 0 || !w2.hero.alive, "從 80% 以下（窗口過了）被打死就死");
  },

  "剛好 80% 不算（規格要 > 80%）；重建英雄（換配裝）保留用掉的狀態"(t) {
    const { w, foe, setup } = makeWorld();
    w.hero.hp = w.hero.maxHp * 0.8;
    stepWorld(w, idle());
    hit(w, foe, w.hero.maxHp * 5);
    t.ok(w.hero.hp <= 0 || !w.hero.alive, "80% 整不啟動");
    const { w: w2, foe: f2, setup: s2 } = makeWorld();
    stepWorld(w2, idle());
    hit(w2, f2, w2.hero.maxHp * 5);
    const hero = rebuildHero(w2, s2);
    applyRunEffects(w2, hero, s2.runFx, hero.hp);
    t.eq(hero.oneShot.eligible, false, "換配裝後還是用掉的");
    void setup;
  },

  "碎身、易碎關掉保護（盾心同一個欄位）；心錨錨鍊斷裂（IgnoreDamageImmunity）擋不住"(t) {
    for (const id of ["fragmented_being", "fragility"]) {
      const { w } = makeWorld([{ id, strength: 1 }]);
      t.eq(w.hero.oneShotOff, 1, `${id} 關掉保護`);
    }
    const { w, foe } = makeWorld();
    stepWorld(w, idle());
    hit(w, foe, w.hero.maxHp * 5, { ignoreImmunity: true });
    t.ok(w.hero.hp <= 0 || !w.hero.alive, "ignoreImmunity 的傷害不保護");
  },
};
