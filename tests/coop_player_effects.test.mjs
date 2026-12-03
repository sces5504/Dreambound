// 多人：「房間之間」的星座／精華效果要算在對的玩家身上（2026-12-03 多人 bug 搜尋抓到的：以前只算到第一位玩家）。
// 換區（每區金幣的星座、贈禮花漲價、引路針任務）、房裡留給 run 層的事件（一次性記憶銷毀、永久屬性、精華破碎）、
// 清房的收穫（精華品質變化、食材）、料理鍋（每人一個，只用自己的食材）。單人不變由 tests/sp_baseline.test.mjs 負責。
import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { advanceZone, enterNode } from "../src/run/run.js";
import { useRoomProp } from "../src/run/room_props.js";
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
  "料理鍋：每位有食材的玩家各有自己的鍋；別人的鍋不能用；煮了只用掉自己的食材"(t) {
    const s = coopSession();
    const base = baseRun(s.run), [a, b] = playerRuns(s.run);
    a.ingredients = 4; b.ingredients = 2;
    const m = base.map.nodes.find((n) => n.type === "merchant");
    t.ok(m, "這張地圖有商人");
    s.forPlayer(0, () => { s.run.phase = "map"; s.run.devTeleport = m.index; enterNode(content, s.run, m.index); });
    const pots = base.roomProps[m.index].filter((p) => p.kind === "choice" && p.source === "cooking");
    t.eq(pots.map((p) => p.owner), ["host", "host", "guest", "guest"], "兩位各兩道菜，記著是誰的");
    const mine = pots.filter((p) => p.owner === "guest"), theirs = pots.filter((p) => p.owner === "host");
    const use = (run, prop) => useRoomProp(content, run, base.roomProps[m.index].indexOf(prop), { x: prop.x, y: prop.y, hp: 100, maxHp: 100 });
    const wrong = use(b, theirs[0]);
    t.eq([wrong.ok, wrong.reason], [false, "not-yours"], "用別人的鍋：拒絕");
    t.ok(theirs.every((p) => !p.used), "被拒絕時別人的鍋沒有被用掉");
    t.ok(use(b, mine[0]).ok, "用自己的鍋");
    t.eq([a.ingredients, b.ingredients], [4, 0], "只用掉自己的食材");
    t.ok(mine.every((p) => p.used) && theirs.every((p) => !p.used), "自己的那一組消失，別人的還在");
    // 只有一位有食材：只有他有鍋
    const s2 = coopSession(TWO, 32), base2 = baseRun(s2.run);
    playerRuns(s2.run)[1].ingredients = 3;
    const m2 = base2.map.nodes.find((n) => n.type === "merchant");
    s2.forPlayer(0, () => { s2.run.phase = "map"; s2.run.devTeleport = m2.index; enterNode(content, s2.run, m2.index); });
    t.eq(base2.roomProps[m2.index].filter((p) => p.source === "cooking").map((p) => p.owner), ["guest", "guest"], "沒有食材的人沒有鍋");
  },
};
