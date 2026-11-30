// 精華的 run 層效果（src/run/gem_effects.js、run_events.js、session syncPersist）與這批開放的星座（src/run/star_effects.js）。
// 跨房狀態走真的 session（進房 → 房內重建 → 出房 → 下一房）；其餘直接呼叫 run 層函式。

import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { newRun, enterNode, heroMaxHp, heroSetupOf, sellValue, advanceZone, placeHeld, dismantle, dustValue, onRoomCleared } from "../src/run/run.js";
import { applyWorldFlags } from "../src/run/run_events.js";
import { applyClearGains } from "../src/run/gem_effects.js";
import { useRoomProp, addChaosChoices, useEditShrine, editShrineCost } from "../src/run/room_props.js";
import { doubleChaos, starsOnBossKill } from "../src/run/star_effects.js";
import { createWorld, stepWorld, addEntity } from "../src/sim/world.js";
import { applyRunEffects } from "../src/sim/batches/roommods_more.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const maxLv = (id) => content.get(id).params.values.length;
const star = (id) => ({ id, level: maxLv(id) });
const world = (run, hp = 200) => createWorld({ content, roomId: "room.grove_crossing", roomSeed: 1, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: heroSetupOf(run, hp) });
/** 從目前節點走到某個節點（測試用：直接把起點設成它的鄰居）。 */
function walkTo(run, index) {
  run.phase = "map";
  if (!run.map.nodes[run.currentNode].edges.includes(index)) { run.currentNode = run.map.nodes[index].edges[0]; run.visited.push(run.currentNode); }
  return enterNode(content, run, index);
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

export default {
  "跨房狀態（session）：御暴冠暴傷、虔信燈層數在房內重建與下一個房間都保留"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 16, heroId: "hero.verdedge" });
    s.run.equipment.gems.q[0] = { uid: 900, id: "essence.dominion_crown", quality: 40 };
    s.run.equipment.gems.q[1] = { uid: 901, id: "essence.devout_lamp", quality: 40 };
    s.chooseNode(s.run.map.nodes[0].edges[0]);
    const crit0 = s.world.hero.stats.critMultiplier, hp0 = s.world.hero.maxHp;
    s.world.hero.gemState[900].acc = 0.03; // 房內累積（等同 10 次普攻暴擊 × 0.003；2026-11-30 改存累積量，F 組）
    s.world.hero.gemState[901].stacks = 3;
    s.edit({ type: "swapGems", from: { slot: "q", index: 0 }, to: { slot: "w", index: 0 } }); // 換插槽＝重建英雄
    t.ok(near(s.world.hero.stats.critMultiplier / crit0, 1.03), `重建後暴傷 ×1.03（實際 ${s.world.hero.stats.critMultiplier / crit0}）`);
    t.eq(s.world.hero.maxHp - hp0, 12, "虔信燈 3 層 → 最大生命 +12");
    s.world.flags.exitReached = true;
    s.step(idle());
    t.eq(s.view, "map");
    t.ok(near(s.run.gemState[900].acc, 0.03), "出房時寫回 run.gemState");
    s.chooseNode(s.run.map.nodes[s.run.currentNode].edges[0]);
    t.ok(near(s.world.hero.stats.critMultiplier / crit0, 1.03), "下一個房間的英雄也有");
    t.eq(s.world.hero.maxHp - hp0, 12);
  },
  "遠途籌：第一次進戰鬥房，同槽另一顆精華 +10；重打此房不再加；沒有遠途籌時什麼都不變"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 16, heroId: "hero.verdedge" });
    s.run.equipment.gems.q = [{ uid: 910, id: "essence.wayfarer_token", quality: 40 }, { uid: 911, id: "essence.cycle_mark", quality: 40 }, null];
    s.run.equipment.gems.w = [{ uid: 912, id: "essence.cycle_mark", quality: 40 }, null, null];
    const node = s.run.map.nodes.find((n) => n.type === "combat" && s.run.map.nodes[0].edges.includes(n.index));
    s.chooseNode(node.index);
    t.eq(s.run.equipment.gems.q[1].quality, 50, "同槽的另一顆 +10");
    t.eq(s.run.equipment.gems.w[0].quality, 40, "別的槽不變");
    t.ok(s.restartRoom(), "可以重打");
    t.eq(s.run.equipment.gems.q[1].quality, 50, "重打不重複加");
  },
  "血契珀：犧牲的品質記在 world.stats，清房時永久扣掉"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" });
    run.equipment.gems.q[0] = { uid: 920, id: "essence.bloodbond_amber", quality: 90 };
    const w = world(run);
    w.hero.hp = w.hero.maxHp * 0.3;
    for (const f of w.hero.incomingMods ?? []) f(w, w.hero, { source: { team: "enemy" } }, 1);
    stepWorld(w, idle()); stepWorld(w, idle());
    t.eq(w.stats.gemQuality?.[920], -80, "犧牲 80 品質");
    run.phase = "room"; run.roomEntry = { nodeIndex: run.currentNode, roomSeed: 1, hp: 100 };
    applyClearGains(content, run, { gemQuality: w.stats.gemQuality }, { x: 10, y: 10 });
    t.eq(run.equipment.gems.q[0].quality, 10);
    // 清房前卸下（拿在手上）也照扣
    run.held = { kind: "essence", uid: 921, id: "essence.bloodbond_amber", quality: 90 };
    applyClearGains(content, run, { gemQuality: { 921: -80 } }, { x: 10, y: 10 });
    t.eq(run.held.quality, 10, "手上的也扣");
  },
  "贈禮花：固定售價、每進一區上漲、放進插槽保留欄位；破碎換成品質 10 的黯裂扣（不重建英雄）"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" });
    run.held = { kind: "essence", uid: 930, id: "essence.gift_blossom", quality: 100, sellGold: 100, sellPerWorld: 200 };
    run.phase = "room";
    t.ok(placeHeld(content, run, "q", { x: 0, y: 0 }).ok);
    const gem = run.equipment.gems.q[0];
    t.eq(sellValue(content, { kind: "essence", ...gem }), 100);
    run.phase = "map";
    t.ok(advanceZone(content, run));
    t.eq(sellValue(content, { kind: "essence", ...run.equipment.gems.q[0] }), 300, "進下一區 +200");
    const out = {};
    applyWorldFlags(content, run, { flags: { essenceEvents: [{ id: "essence.gift_blossom", uid: 930, kind: "break", intoSourceRef: "essence.0001", quality: 10, quiet: true }] }, entities: [] }, out);
    t.eq(run.equipment.gems.q[0].id, "essence.sundered_clasp");
    t.eq(run.equipment.gems.q[0].quality, 10);
    t.ok(out.quiet, "quiet：不在戰鬥中重建英雄");
  },
  "廚藝香：清房收食材；商人旁出現料理鍋（兩道菜），選一道用掉全部食材"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" });
    run.phase = "room"; run.roomEntry = { nodeIndex: 0, roomSeed: 1, hp: 100 };
    applyClearGains(content, run, { ingredients: 4 }, null);
    t.eq(run.ingredients, 4);
    const m = run.map.nodes.find((n) => n.type === "merchant");
    if (!m) return;
    walkTo(run, m.index);
    const pot = run.roomProps[m.index].filter((p) => p.kind === "choice" && p.source === "cooking");
    t.eq(pot.length, 2, "兩道菜");
    const gold0 = run.gold, hp0 = heroMaxHp(content, run);
    const r = useRoomProp(content, run, run.roomProps[m.index].indexOf(pot[0]), { x: pot[0].x, y: pot[0].y, hp: 100, maxHp: 100 });
    t.ok(r.ok);
    t.eq(run.ingredients, 0, "食材用完");
    t.ok(run.gold > gold0 || Object.values(run.chaos ?? {}).some((v) => v > 0) || heroMaxHp(content, run) > hp0, "得到屬性或金幣");
    t.ok(pot.every((p) => p.used), "整組消失");
  },
  "引路針：裝上帶來詛咒（最大生命 −25%，run 層與英雄一致）；身上沒有了進房解除；充能到 500 變成引路針・滿"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" });
    const hp0 = heroMaxHp(content, run);
    run.equipment.gems.q[0] = { uid: 940, id: "essence.guiding_needle", quality: 50 };
    const w = world(run, hp0);
    t.ok((w.flags.essenceEvents ?? []).some((e) => e.kind === "compassCurse"), "第一次裝上發事件");
    applyWorldFlags(content, run, w);
    t.ok(run.curses.some((c) => c.id === "crippling_anxiety"));
    t.eq(heroMaxHp(content, run), Math.round(hp0 * 0.75));
    t.eq(world(run, hp0).hero.maxHp, heroMaxHp(content, run), "英雄身上一樣");
    run.equipment.gems.q[0].quality = 400;
    run.phase = "room";
    applyClearGains(content, run, { gemQuality: { 940: 100 } }, { x: 10, y: 10 });
    t.eq(run.equipment.gems.q[0].id, "essence.guiding_needle_full", "500 → 充能");
    run.equipment.gems.q[0] = null;
    walkTo(run, run.map.nodes[run.currentNode].edges[0]);
    t.ok(!run.curses.some((c) => c.id === "crippling_anxiety"), "沒有引路針 → 解除");
  },
  "引路針・滿：進房時在 3–5 步外標上任務；清掉那個房間得到獨特記憶；之後 8 個房間不再觸發"(t) {
    const run = newRun(content, { seed: 5, heroId: "hero.verdedge" });
    run.equipment.gems.q[0] = { uid: 950, id: "essence.guiding_needle_full", quality: 500 };
    walkTo(run, run.map.nodes[0].edges[0]);
    const q = run.compassQuest;
    t.ok(q, "開始任務");
    t.ok(run.map.nodes[q.node].mods.includes("roommod.guiding_rift"), "目的地標記");
    t.eq(run.gemState[950].cooldown, 8);
    // 真的走進目的地（節點帶 roommod.guiding_rift）：房間能建、能跑
    const w = createWorld(walkTo(run, q.node));
    for (let i = 0; i < 120; i++) stepWorld(w, idle());
    t.ok(w.hero.alive);
    run.items[q.node] = [];
    applyClearGains(content, run, {}, { x: 10, y: 10 });
    t.eq(run.compassQuest, null);
    t.eq(content.get(run.items[q.node][0].id).rarity, "unique", "獎賞：獨特記憶");
  },
  "星座：故人之禮／我們的故事開局帶精華；金屬晶的扣血在鑲著時補回"(t) {
    const mist = newRun(content, { seed: 3, heroId: "hero.verdedge", stars: [star("star.mist_camilla_gift")] });
    const gift = mist.equipment.gems.q[0];
    t.eq([gift.id, gift.quality, gift.sellGold, gift.sellPerWorld], ["essence.gift_blossom", 300, 150, 300]);
    const plain = newRun(content, { seed: 3, heroId: "hero.leafstitch" });
    const bis = newRun(content, { seed: 3, heroId: "hero.leafstitch", stars: [star("star.bis_crystal"), star("star.bis_journal")] });
    t.eq(bis.equipment.gems.q.map((g) => g?.id), ["essence.odd_sheen_crystal", "essence.journey_tale_draft", null]);
    t.eq(bis.equipment.gems.q[1].statPct, 30);
    t.ok(Math.abs(heroMaxHp(content, bis) - heroMaxHp(content, plain)) <= 1, "鑲著金屬晶：最大生命不變");
    t.eq(bis.hp, heroMaxHp(content, bis), "開局滿血");
    t.eq(world(bis, 500).hero.maxHp, heroMaxHp(content, bis), "英雄身上一樣");
    bis.chaos = { maxHp: 60 }; // 混沌／料理的生命：倍率在它之前（sim 也是）
    const wc = world(bis, 500);
    applyRunEffects(wc, wc.hero, heroSetupOf(bis, 500).runFx, 500); // session 建英雄後套混沌屬性與詛咒
    t.eq(wc.hero.maxHp, heroMaxHp(content, bis), "有混沌生命時也一樣");
    delete bis.chaos;
    t.eq(sellValue(content, { kind: "essence", ...bis.equipment.gems.q[0] }), 400);
    t.eq(dustValue(content, { kind: "essence", ...bis.equipment.gems.q[0] }), 200);
    bis.equipment.gems.q[0] = null;
    t.ok(Math.abs(heroMaxHp(content, bis) - heroMaxHp(content, plain) * 0.85) <= 1, "賣掉後 −15%");
  },
  "星座：命運交易（每區前 N 次拆解換物）、初霜（第一顆寒冷精華）、知識之書"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge", stars: [star("star.dismantle_reroll")] });
    run.phase = "room";
    const here = run.currentNode;
    run.items[here] = [{ uid: 960, kind: "essence", id: "essence.cycle_mark", quality: 40, x: 3, y: 3 }];
    const sameRarity = content.all("essence").filter((d) => d.rarity === content.get("essence.cycle_mark").rarity && !d.excludeFromPool && d.id !== "essence.cycle_mark");
    run.equipment.gems.q = sameRarity.slice(0, 3).map((d, i) => ({ uid: 600 + i, id: d.id, quality: 40 })); // 身上已有的不會換到
    const r = dismantle(content, run, 960);
    t.ok(r.rerolled && r.rerolled.id !== "essence.cycle_mark", "換成另一顆");
    t.ok(!run.equipment.gems.q.some((g) => g.id === r.rerolled.id), "不換到身上已有的");
    t.eq(content.get(r.rerolled.id).rarity, content.get("essence.cycle_mark").rarity, "同稀有度");
    t.eq(run.items[here].length, 1, "放在原地");
    for (let i = 0; i < 2; i++) { run.items[here].push({ uid: 961 + i, kind: "essence", id: "essence.cycle_mark", quality: 40, x: 3, y: 3 }); dismantle(content, run, 961 + i); }
    const dust0 = run.dust;
    run.items[here].push({ uid: 970, kind: "essence", id: "essence.cycle_mark", quality: 40, x: 3, y: 3 });
    t.ok(dismantle(content, run, 970).gained > 0 && run.dust > dust0, "用完 3 次後就是一般拆解");

    const cet = newRun(content, { seed: 3, heroId: "hero.rimeforge", stars: [star("star.cet_first_cold_gem")] });
    cet.phase = "room";
    cet.held = { kind: "essence", uid: 980, id: "essence.frostspread", quality: 40 };
    placeHeld(content, cet, "q", { x: 0, y: 0 });
    t.eq(cet.equipment.gems.q[0].quality, 180, "+140");
    cet.held = { kind: "essence", uid: 981, id: "essence.rimegap_awl", quality: 40 };
    placeHeld(content, cet, "q", { x: 0, y: 0 });
    t.eq(cet.equipment.gems.q[1].quality, 40, "只有第一顆");

    const book = newRun(content, { seed: 3, heroId: "hero.leafstitch", stars: [star("star.bis_knowledge")] });
    const got = starsOnBossKill(content, book, 0);
    t.ok(got.length >= 1 && got.length <= 4, `${got.length} 本書`);
    t.ok(Object.values(book.chaos).every((v) => v >= 1));
    t.eq(starsOnBossKill(content, newRun(content, { seed: 3, heroId: "hero.leafstitch" }), 0).length, 0, "沒有星座：沒有書");
  },
  "星座：序亂之星（混沌選項 +1、使用得金幣）、太初之星、淨口之星、拆祠"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.cinderloom", stars: [star("star.ordered_chaos"), star("star.maw_polish"), star("star.yub_dismantle_shrine")] });
    run.phase = "room"; run.roomProps = { [run.currentNode]: [] };
    const group = addChaosChoices(content, run, run.currentNode, { x: 10, y: 10 });
    const opts = run.roomProps[run.currentNode].filter((p) => p.group === group);
    t.eq(opts.length, 4, "4 個選項");
    const gold0 = run.gold;
    t.ok(useRoomProp(content, run, run.roomProps[run.currentNode].indexOf(opts[0]), { x: 10, y: 10, hp: 100, maxHp: 100 }).ok);
    t.eq(run.gold - gold0, 25, "使用得 25 金幣");
    // 太初之星：機率型，用種子雜湊擲（不同節點結果不同，平均約 20%）
    const rolls = Array.from({ length: 60 }, (_, i) => doubleChaos(content, { ...run, stars: [star("star.chaos_extra")] }, i));
    t.ok(rolls.some(Boolean) && !rolls.every(Boolean), "有時多一座");
    t.ok(!doubleChaos(content, newRun(content, { seed: 3, heroId: "hero.cinderloom" }), 0), "沒有星座：不擲");
    // 淨口之星：價格 −50%；吞掉時改成重設
    run.equipment.slots.w = { uid: 990, id: "skill.ink_bolt", level: 5 };
    const maw = { kind: "maw", x: 10, y: 10, uses: 6, locked: false, used: false };
    run.roomProps[run.currentNode].push(maw);
    t.eq(editShrineCost(content, maw, { kind: "skill", ...run.equipment.slots.w }, run), Math.round(content.get("roommod.maw_of_doom").params.costPerUse * 6 * 0.5));
    run.gold = 1e6;
    let devoured = false;
    for (let i = 0; i < 40 && !devoured; i++) devoured = useEditShrine(content, run, run.roomProps[run.currentNode].indexOf(maw), { kind: "skill", slot: "w" }).destroyed;
    t.ok(devoured, "吞了一次");
    t.ok(run.equipment.slots.w && run.equipment.slots.w.level === 1, "記憶還在，重設為 1 級");
    // 拆祠：崩解祭壇另得夢塵
    const dis = { kind: "disintegration", x: 5, y: 5, uses: 0, used: false };
    run.roomProps[run.currentNode].push(dis);
    const dust0 = run.dust;
    const r = useRoomProp(content, run, run.roomProps[run.currentNode].indexOf(dis), { x: 5, y: 5, hp: 1000, maxHp: 1000 });
    t.ok(r.ok);
    t.eq(run.dust - dust0, Math.round(r.gold * 1.5));
  },
  "星座（房內）：敲礦（金礦石另得金幣夢塵）、買賣藥香（商人房金幣變動掉回復球）"(t) {
    const lac = newRun(content, { seed: 3, heroId: "hero.flinttrail", stars: [star("star.lac_stone_bonus")] });
    const w = world(lac);
    const stone = addEntity(w, { type: "prop", kind: "goldStone", team: "enemy", x: 5, y: 5, r: 0.5, hp: 1, maxHp: 1, gold: 10, statuses: {}, shields: [] });
    stone.alive = false;
    for (let i = 0; i < 3; i++) stepWorld(w, idle());
    t.eq(w.stats.goldGained, 12);
    t.eq(w.stats.dustGained, 12);
    const trader = newRun(content, { seed: 3, heroId: "hero.verdedge", stars: [star("star.potion_on_trade")] });
    const m = createWorld({ content, roomId: "room.merchant_glade", roomSeed: 1, nodeType: "merchant", encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: heroSetupOf(trader, 200) });
    m.loot = { gold: 100, merchant: { x: 15, y: 8.5 } };
    for (let i = 0; i < 12; i++) stepWorld(m, idle());
    m.loot.gold = 40; // 買了東西
    for (let i = 0; i < 12; i++) stepWorld(m, idle());
    t.eq(m.entities.filter((e) => e.type === "pickup" && e.kind === "regenOrb").length, 1, "掉一個回復球");
  },
  "清房摘要：沒有這些精華時 onRoomCleared 不加任何欄位"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" });
    const node = run.map.nodes.find((n) => n.type === "combat");
    run.phase = "room"; run.currentNode = node.index; run.roomEntry = { nodeIndex: node.index, roomSeed: 9, hp: 200 };
    onRoomCleared(content, run, { heroHp: 200 }, { x: 10, y: 10 });
    t.ok(!("ingredients" in run) && !("compassQuest" in run) && !("gemState" in run));
  },
};
