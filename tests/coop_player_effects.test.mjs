// 多人：「房間之間」的星座／精華效果要算在對的玩家身上（2026-12-03 多人 bug 搜尋抓到的：以前只算到第一位玩家）。
// 換區（每區金幣的星座、贈禮花漲價、引路針任務）、房裡留給 run 層的事件（一次性記憶銷毀、永久屬性、精華破碎）、
// 清房的收穫（精華品質變化、食材）。單人不變由 tests/sp_baseline.test.mjs 負責。
import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { advanceZone } from "../src/run/run.js";
import { playerRun, playerRuns, baseRun } from "../src/run/players.js";
import { applyWorldFlags } from "../src/run/run_events.js";
import { applyClearGains } from "../src/run/gem_effects.js";
import { seatTag } from "../src/sim/heroes.js";

const content = createContent();
const ZONE_GOLD = { id: "star.aur_zone_gold", level: 1 }; // 伊芮的星座「路費」：每進一區 +60 金幣
const TWO = [{ id: "host", heroId: "hero.iren", stars: [ZONE_GOLD] }, { id: "guest", heroId: "hero.iren", stars: [ZONE_GOLD] }];

function coopSession(players = TWO, seed = 31) {
  const s = createSession({ content, storage: createMemoryStorage(), coop: true });
  s.newCoopRun({ seed, players, difficulty: "normal" });
  return s;
}
/** 放一顆精華到某位玩家的 Q 槽第一格，回傳它。 */
function giveGem(run, seat, gem) {
  const p = playerRun(run, seat), base = baseRun(run);
  const g = { uid: base.uidSeq++, quality: 100, ...gem };
  p.equipment.gems.q[0] = g;
  return g;
}
/** 放一個記憶到某位玩家的 Q 槽，回傳它。 */
function giveSkill(run, seat, id) {
  const p = playerRun(run, seat), base = baseRun(run);
  const sk = { uid: base.uidSeq++, id, level: 1 };
  p.equipment.slots.q = sk;
  return sk;
}
const fakeWorld = (flags) => ({ flags, heroes: [{}, {}], hero: null, entities: [], tick: 0, events: [] });

export default {
  "換區：每位玩家的「每進一區」星座都給金幣、每個人的贈禮花都漲價、每個人的引路針任務都清掉"(t) {
    const s = coopSession();
    const [a, b] = playerRuns(s.run);
    t.eq([a.stars.length, b.stars.length], [1, 1], "兩位都帶著星座（沒有被濾掉）");
    const flower = giveGem(s.run, 1, { id: "essence.gift_blossom", sellGold: 100, sellPerWorld: 200 });
    b.compassQuest = { node: 3, zoneIndex: 0 };
    const gold = [a.gold, b.gold];
    baseRun(s.run).zonePlan = ["zone.duskhusk", "zone.inkcourt"];
    t.ok(s.forPlayer(0, () => advanceZone(content, s.run)), "由第一位的視角換區（跟實際流程一樣）");
    t.eq([a.gold - gold[0], b.gold - gold[1]], [60, 60], "兩位都拿到路費");
    t.eq(flower.sellGold, 300, "第二位的贈禮花也漲價");
    t.eq(b.compassQuest, null, "第二位的引路針任務清掉");
    t.eq([a.shops, b.shops], [{}, {}], "每個人的貨架都清空");
  },

  "房裡留給 run 層的事件：一次性記憶從施放的人身上移除、永久屬性記在得到的人身上、精華破碎換的是主人的那一顆"(t) {
    const s = coopSession();
    const [a, b] = playerRuns(s.run);
    const torch = giveSkill(s.run, 1, "skill.heros_return");
    const flower = giveGem(s.run, 1, { id: "essence.gift_blossom" });
    const w = fakeWorld({
      consumedSkills: [{ uid: torch.uid, id: torch.id, slot: "q" }],
      essenceEvents: [
        { id: "perm", kind: "statGain", stat: "maxHp", amount: 7, seat: 1 },
        { id: "essence.gift_blossom", uid: flower.uid, kind: "break", intoSourceRef: "essence.0001", quality: 10, quiet: true },
      ],
    });
    t.ok(s.forPlayer(0, () => applyWorldFlags(content, s.run, w)), "有變更");
    t.eq(b.equipment.slots.q, null, "第二位的一次性記憶被移除");
    t.eq([a.permStats?.maxHp ?? 0, b.permStats?.maxHp ?? 0], [0, 7], "永久生命記在第二位身上");
    t.ok(b.equipment.gems.q[0] && b.equipment.gems.q[0].uid !== flower.uid && b.equipment.gems.q[0].quality === 10, "第二位的贈禮花換成破損版");
    t.eq(a.equipment.gems.q[0], null, "第一位的配裝沒被動到");
  },

  "seatTag：單人不加欄位（事件資料跟以前一樣）；多人標出是第幾位"(t) {
    const h0 = {}, h1 = {};
    t.eq(seatTag({ heroes: [h0], hero: h0 }), {});
    t.eq(seatTag({ heroes: [h0, h1], hero: h1 }), { seat: 1 });
    t.eq(seatTag({ heroes: [h0, h1] }, h0), { seat: 0 });
  },

  "清房的收穫：精華的品質變化算在裝著它的人身上；食材給裝著廚藝香的人"(t) {
    const s = coopSession();
    const [a, b] = playerRuns(s.run);
    const amber = giveGem(s.run, 1, { id: "essence.kitchen_spice", quality: 300 });
    s.forPlayer(0, () => applyClearGains(content, s.run, { gemQuality: { [amber.uid]: -40 }, ingredients: 3 }, { x: 10, y: 10 }));
    t.eq(amber.quality, 260, "第二位的精華品質有扣到");
    t.eq([a.ingredients ?? 0, b.ingredients ?? 0], [0, 3], "食材給第二位（他裝著廚藝香）");
  },
};
