// 多人：記憶／精華裡「給隊友」的效果（規格 COOP_CONTENT_RULES.md「已確認的多人敏感例子」）。
// 護爐境（skill.0116）：場內的隊友各得一份護盾與一般份量的護甲／攻速，施放者是兩倍並且只有他不可阻擋；
//   增益的鍵＝場地＋受益者（兩塊場地不合併、離場後照自己的計時消退）。
// 魂燈（essence.0093）：致死攔截與消耗屬於持有者（兩人各有一顆時各自消耗）。
// 單人不變由 tests/sp_baseline.test.mjs 負責。
import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { baseRun, playerRuns } from "../src/run/players.js";
import { chooseNextNode } from "../src/bot/route.js";
import { SKILL_HANDLERS } from "../src/sim/skills/index.js";
import { withHero } from "../src/sim/heroes.js";
import { dealDamage } from "../src/sim/combat.js";

const content = createContent();
const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
const shieldOf = (h) => Math.round(h.shields.reduce((sum, s) => sum + s.amount, 0) * 100) / 100;
/** 身上還在計時的攻速增益總和（hero.buffs）。 */
const hasteOf = (w, h) => Math.round(h.buffs.reduce((sum, b) => sum + (b.stat === "attackSpeed" && b.until > w.tick ? b.amount : 0), 0) * 1000) / 1000;

/** 建一個多人房間；equip(第 i 位的 run, i) 可以在進房前改配裝。回傳 { session, world }（開嚴格模式、不會受傷以外的一切照常）。 */
function coopRoom(heroIds, equip) {
  const session = createSession({ content, storage: createMemoryStorage(), coop: true, onWorldCreated: (w) => { w.strictHero = true; } });
  session.newCoopRun({ seed: 21, players: heroIds.map((heroId, i) => ({ id: `p${i}`, heroId })) });
  playerRuns(baseRun(session.run)).forEach((p, i) => equip?.(p, i));
  session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
  return { session, world: session.world };
}

export default {
  "護爐境：場內的隊友各一份護盾、一般份量的護甲與攻速；施放者兩倍＋不可阻擋；不在場內、倒地的人沒有"(t) {
    const SANCTUM = "skill.anvil_sanctum";
    const { session, world: w } = coopRoom(["hero.emberanvil", "hero.verdedge", "hero.verdedge", "hero.verdedge"], (p, i) => { if (i === 0) p.equipment.slots.r = { uid: 9001, id: SANCTUM, level: 1 }; });
    const [caster, inside, outside, down] = w.heroes;
    const at = { x: caster.x, y: caster.y };
    const place = () => { inside.x = at.x + 1; inside.y = at.y; down.x = at.x - 1; down.y = at.y; outside.x = at.x + 9; outside.y = at.y; caster.x = at.x; caster.y = at.y; };
    place();
    down.knockedOut = true;
    const skill = caster.skills.r, p = skill.params, base = w.heroes.map((h) => h.armor);
    t.eq(skill.def.id, SANCTUM, "施放者帶著護爐境");
    withHero(w, caster, () => SKILL_HANDLERS[skill.def.behavior].use(w, caster, skill, "r"));
    const one = p.shieldAp * caster.stats.abilityPower;
    const r2 = (v) => Math.round(v * 100) / 100;
    t.eq([shieldOf(caster), shieldOf(inside)], [r2(one * 2), r2(one)], "施放者兩份護盾、場內的隊友一份");
    t.eq([shieldOf(outside), shieldOf(down)], [0, 0], "場外與倒地的人沒有");
    for (let i = 0; i < 12; i++) { session.step(w.heroes.map(() => idle)); place(); }
    const armor = p.armorBase + p.armorPerLevel, haste = (p.hasteBase + p.hastePerLevel) / 100;
    t.eq(w.heroes.map((h, i) => h.armor - base[i]), [armor * 2, armor, 0, 0], "護甲：施放者兩倍、隊友一倍");
    t.eq(hasteOf(w, inside), haste, "隊友的攻速是一般份量");
    t.eq([!!caster.unstoppable, !!inside.unstoppable], [true, false], "只有施放者不可阻擋");
    // 離場：0.4 秒後自己消退
    const leave = () => { place(); inside.x = at.x + 9; };
    for (let i = 0; i < 40; i++) { leave(); session.step(w.heroes.map(() => idle)); leave(); }
    t.eq([inside.armor - base[1], hasteOf(w, inside)], [0, 0], "離場後增益消退");
    t.eq(caster.armor - base[0], armor * 2, "施放者還在場內，增益還在");
  },

  "護爐境：兩位各開一塊場地 → 站在兩塊裡的隊友兩份都有（不同場地不合併），也不會互相蓋掉"(t) {
    const SANCTUM = "skill.anvil_sanctum";
    const { session, world: w } = coopRoom(["hero.emberanvil", "hero.emberanvil", "hero.verdedge"], (p, i) => { if (i < 2) p.equipment.slots.r = { uid: 9001 + i, id: SANCTUM, level: 1 }; });
    const [a, b, mate] = w.heroes, at = { x: a.x, y: a.y };
    const place = () => { a.x = at.x; a.y = at.y; b.x = at.x + 1; b.y = at.y; mate.x = at.x + 0.5; mate.y = at.y + 0.5; };
    place();
    const base = w.heroes.map((h) => h.armor), p = a.skills.r.params;
    for (const h of [a, b]) withHero(w, h, () => SKILL_HANDLERS.anvilSanctum.use(w, h, h.skills.r, "r"));
    for (let i = 0; i < 12; i++) { session.step(w.heroes.map(() => idle)); place(); }
    const armor = p.armorBase + p.armorPerLevel;
    t.eq(mate.armor - base[2], armor * 2, "隊友：兩塊場地各一份");
    t.eq([a.armor - base[0], b.armor - base[1]], [armor * 3, armor * 3], "兩位施放者：自己的兩倍＋對方場地的一倍");
    for (let i = 0; i < 60 * 11; i++) { session.step(w.heroes.map(() => idle)); place(); }
    t.eq(w.heroes.map((h, i) => h.armor - base[i]), [0, 0, 0], "場地結束後全部歸零");
    t.eq([!!a.unstoppable, !!b.unstoppable, !!mate.unstoppable], [false, false, false], "不可阻擋也解除");
  },

  "魂燈：兩人各有一顆 → 誰受到致命傷害就消耗誰的那一顆，另一位的還在；被救的人不會倒地"(t) {
    const LANTERN = "essence.soul_lantern";
    const { session, world: w } = coopRoom(["hero.verdedge", "hero.verdedge"], (p, i) => { p.equipment.gems.q[0] = { uid: 9100 + i, id: LANTERN, quality: 100 }; });
    const [a, b] = w.heroes, runs = playerRuns(baseRun(session.run));
    b.invulnUntil = 0;
    dealDamage(w, { source: null, target: b, base: 99999, type: "true" });
    t.eq([b.alive, !!b.knockedOut, b.hp >= 1], [true, false, true], "第二位被救起來（沒有倒地）");
    for (let i = 0; i < 5; i++) session.step(w.heroes.map(() => idle));
    t.eq(runs[1].equipment.gems.q[0], null, "第二位的魂燈用掉了");
    t.eq(runs[0].equipment.gems.q[0]?.id, LANTERN, "第一位的魂燈還在");
    t.eq([a.alive, !!a.knockedOut], [true, false], "第一位沒事");
    // 第二位已經用掉 → 再來一次致命傷害就會倒地；第一位的魂燈不會替他擋
    const again = w.heroes[1]; // 魂燈消失 → 配裝變了 → 英雄重建成新的物件
    again.invulnUntil = 0;
    dealDamage(w, { source: null, target: again, base: 99999, type: "true" });
    t.ok(again.knockedOut, "第二位這次倒地");
    t.eq(runs[0].equipment.gems.q[0]?.id, LANTERN, "第一位的魂燈沒有被隊友用掉");
  },
};
