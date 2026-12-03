// 所有角色的迴避方向（使用者 2026-12-03「所有角色閃避方向都是移動方向決定，像女武神那樣」）：
// 一邊往右走、游標在上方按迴避 → 往右衝；站著不動 → 朝游標。原本星屑的閃星、赤鐵的破陣踏一律朝游標。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
function arena(heroId) {
  const equipment = newRun(content, { seed: 1, heroId }).equipment;
  return createWorld({ content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1, encounter: { kind: "waves", waves: [], scale: { hp: 1, damage: 1 } }, heroSetup: { heroId, equipment, hp: null } });
}

export default {
  "每位角色：移動中迴避＝移動方向，站著＝游標方向"(t) {
    for (const h of content.all("hero").filter((x) => !x.unavailable)) {
      const w = arena(h.id), hero = w.hero;
      for (let i = 0; i < 5; i++) stepWorld(w, idle({ mx: 1, ax: hero.x, ay: hero.y - 5 }));
      const x0 = hero.x, y0 = hero.y;
      stepWorld(w, idle({ mx: 1, ax: hero.x, ay: hero.y - 5, dodge: true }));
      for (let i = 0; i < 25; i++) stepWorld(w, idle({ ax: hero.x, ay: hero.y - 5 }));
      t.ok(hero.x - x0 > 1.5 && Math.abs(hero.y - y0) < 1, `${h.id}：往右走時迴避往右（dx ${(hero.x - x0).toFixed(2)}、dy ${(hero.y - y0).toFixed(2)}）`);
      const w2 = arena(h.id), h2 = w2.hero;
      for (let i = 0; i < 40; i++) stepWorld(w2, idle({ ax: h2.x, ay: h2.y - 5 }));
      const sy = h2.y;
      stepWorld(w2, idle({ ax: h2.x, ay: h2.y - 5, dodge: true }));
      for (let i = 0; i < 25; i++) stepWorld(w2, idle({ ax: h2.x, ay: h2.y - 5 }));
      t.ok(sy - h2.y > 1, `${h.id}：站著時迴避朝游標（往上 ${(sy - h2.y).toFixed(2)}）`);
    }
  },
};
