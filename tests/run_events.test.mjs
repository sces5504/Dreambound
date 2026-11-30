// 房內留給 run 層的事件（src/run/run_events.js）：歸炬銷毀記憶、精華破碎變形／消耗／擊殺成長、永久屬性。
import { createContent } from "../src/content/index.js";
import { newRun, onRoomCleared, useShrine, petCat } from "../src/run/run.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { dealDamage } from "../src/sim/combat.js";
import { applyWorldFlags } from "../src/run/run_events.js";
import { applyClearGains } from "../src/run/gem_effects.js";
import { createWorld } from "../src/sim/world.js";
import { heroSetupOf } from "../src/run/run.js";

const content = createContent();
const setup = () => {
  const run = newRun(content, { seed: 3, heroId: "hero.verdedge" });
  return { run, world: { flags: {}, entities: [] } };
};

export default {
  "商人的貓：每次造訪摸一次；有「貓之友」時給金幣夢塵"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge", stars: [{ id: "star.mist_cat_friend", level: 2 }] });
    const m = run.map.nodes.find((n) => n.type === "merchant");
    run.currentNode = m.index; run.roomProps = { [m.index]: [{ kind: "cat", x: 1, y: 1, used: false }] };
    const g0 = run.gold;
    t.ok(petCat(content, run, 0).ok);
    t.eq(run.gold - g0, 1200, "貓之友 2 級");
    t.eq(petCat(content, run, 0).ok, false, "這次造訪摸過了");
  },
  "敲竹槓：商人房可以打商人，每下 4 金幣、上限 40"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 16, heroId: "hero.iren", stars: [{ id: "star.aur_merchant_hit", level: 1 }] });
    const map = s.run.map, m = map.nodes.find((n) => n.type === "merchant");
    if (!map.nodes[0].edges.includes(m.index)) { map.nodes[0].edges.push(m.index); m.edges.push(0); }
    s.chooseNode(m.index);
    const w = s.world, body = w.entities.find((e) => e.kind === "merchantBody");
    t.ok(body, "有商人身體");
    const g0 = s.run.gold;
    for (let i = 0; i < 15; i++) { dealDamage(w, { source: w.hero, target: body, base: 10, type: "physical", tags: { basic: true } }); s.step({ mx: 0, my: 0, ax: 0, ay: 0 }); }
    t.eq(s.run.gold - g0, 40, "上限 40");
  },
  "首領靈魂祭壇：森林首領倒下後出現；使用時升級一件配裝、給金幣夢塵"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" });
    const boss = run.map.nodes.find((n) => n.type === "boss");
    run.phase = "room"; run.currentNode = boss.index; boss.roomId = "room.riftcrown_clearing";
    run.roomEntry = { nodeIndex: boss.index, roomSeed: 7, hp: 250 };
    run.equipment.gems.q[0] = { uid: 50, id: "essence.cycle_mark", quality: 40 };
    onRoomCleared(content, run, { heroHp: 200 }, { x: 10, y: 10 });
    t.eq(run.shrines[boss.index]?.type, "bossSoul");
    const gold0 = run.gold, dust0 = run.dust;
    const r = useShrine(content, run, boss.index);
    t.ok(r.ok && r.upgraded, "有升級");
    t.eq(run.equipment.gems.q[0].quality, 120, "唯一的精華品質 +80");
    t.ok(run.gold > gold0 && run.dust > dust0, "給金幣與夢塵");
  },
  "首領靈魂祭壇：指定目標時升級玩家選的那一件（記憶 +1 級、精華 +80 品質）"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" });
    const boss = run.map.nodes.find((n) => n.type === "boss");
    run.phase = "room"; run.currentNode = boss.index; boss.roomId = "room.riftcrown_clearing";
    run.roomEntry = { nodeIndex: boss.index, roomSeed: 7, hp: 250 };
    run.equipment.gems.q[0] = { uid: 50, id: "essence.cycle_mark", quality: 40 };
    onRoomCleared(content, run, { heroHp: 200 }, { x: 10, y: 10 });
    const lv0 = run.equipment.slots.q.level ?? 1;
    const r = useShrine(content, run, boss.index, { kind: "skill", slot: "q" });
    t.ok(r.ok && r.upgraded?.kind === "skill", "升級記憶");
    t.eq(run.equipment.slots.q.level, lv0 + 1, "Q 記憶 +1 級");
    t.eq(run.equipment.gems.q[0].quality, 40, "精華沒動");
  },
  "歸炬：施放後從配裝移除"(t) {
    const { run, world } = setup();
    run.equipment.slots.w = { uid: 901, id: "skill.heros_return", level: 1 };
    world.flags.consumedSkills = [{ uid: 901, id: "skill.heros_return", slot: "w" }];
    t.ok(applyWorldFlags(content, run, world));
    t.eq(run.equipment.slots.w, null);
  },
  "精華：破碎變形、用完消失、擊殺累積品質後完成"(t) {
    const { run, world } = setup();
    run.equipment.gems.q = [{ uid: 101, id: "essence.gift_blossom", quality: 50 }, { uid: 102, id: "essence.soul_lantern", quality: 50 }, { uid: 103, id: "essence.journey_tale_draft", quality: 40 }];
    world.flags.essenceEvents = [{ id: "essence.gift_blossom", kind: "break", intoSourceRef: "essence.0001" }, { id: "essence.soul_lantern", kind: "consume" }];
    applyWorldFlags(content, run, world);
    t.eq(run.equipment.gems.q[0].id, content.all("essence").find((d) => d.sourceRef === "essence.0001").id, "贈禮花 → 破損版");
    t.eq(run.equipment.gems.q[1], null, "魂燈用完消失");
    applyClearGains(content, run, { gemQuality: { 103: 460 } }, { x: 10, y: 10 });
    t.eq(run.equipment.gems.q[2].id, "essence.journey_tale_done", "品質達標後完成（清房時套用）");
    t.eq(run.equipment.gems.q[2].quality, 500);
  },
  "跨房保留：屠刃的增傷（itemState）與永久屬性（permStats）在新房間的英雄上"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" });
    run.equipment.slots.w = { uid: 77, id: "skill.butchers_strike", level: 1 };
    run.itemState = { 77: { amp: 0.3 } };
    run.permStats = { attackDamage: 5 };
    const base = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 1, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: { ...heroSetupOf(run, 200), permStats: null } });
    const w = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 1, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: heroSetupOf(run, 200) });
    t.eq(w.hero.skills.w.state.amp, 0.3);
    t.eq(w.hero.stats.attackDamage - base.hero.stats.attackDamage, 5);
  },
  "永久屬性：寫進 run.permStats"(t) {
    const { run, world } = setup();
    world.flags.essenceEvents = [{ id: "essence.prey_hunter_fang", kind: "statGain", stat: "attackDamage", amount: 3 }];
    applyWorldFlags(content, run, world);
    t.eq(run.permStats.attackDamage, 3);
  },
};
