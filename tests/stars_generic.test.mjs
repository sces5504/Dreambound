// 通用星（star.0001–0063）照補充規格包修正後的行為（2026-12-04；對照表 docs/batches/stars_coverage.md）。
// 每項測「沒達條件不觸發、達到條件觸發、反覆事件」；角色專屬星在 stars_<組>.test.mjs。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld, ticks } from "../src/sim/world.js";
import { newRun, enterNode, placeHeld, useGuidance, onRoomCleared } from "../src/run/run.js";
import { dealDamage } from "../src/sim/combat.js";
import { applyElement } from "../src/sim/statuses.js";
import { createEnemy } from "../src/sim/enemies/common.js";

const content = createContent();
const max = (id) => content.get(id).params.values.length;
const full = (ids) => ids.map((id) => ({ id, level: max(id) }));
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
/** 練習場：英雄＋兩隻不會動手的敵人（生命很多），直接帶星座。 */
function arena(stars, heroId = "hero.verdedge") {
  const eq = newRun(content, { seed: 1, heroId }).equipment;
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", waves: [], scale: { hp: 1, damage: 1 } },
    heroSetup: { heroId, equipment: eq, hp: null, stars: full(stars) },
  });
  for (const dx of [-3, 3]) { const e = createEnemy(w, "enemy.buttonback", w.hero.x + dx, w.hero.y - 4, { scale: { hp: 50, damage: 0.01 }, spawnTime: 0.02 }); e.armor = 0; }
  for (let i = 0; i < 5; i++) stepWorld(w, idle());
  w.hero.oneShot = { eligible: false, expires: -1 }; // 不讓單次致命傷害保護（src/sim/one_shot_protection.js）先救
  return w;
}
const foes = (w) => w.entities.filter((e) => e.type === "enemy" && e.alive);
const hit = (w, target, extra = {}) => dealDamage(w, { source: w.hero, target, base: 100, type: "true", ...extra });
const fresh = (t) => { t.hp = t.maxHp; t.shields = []; t.statuses = {}; t.invulnUntil = 0; };

export default {
  "屠王之星：首領與小頭目 +16%，一般敵人不加"(t) {
    const w = arena(["star.boss_damage"]);
    const [a] = foes(w);
    const plain = hit(w, a).amount;
    a.miniBoss = true; fresh(a);
    t.eq(hit(w, a).amount, Math.round(plain * 1.16));
  },
  "萬象之星：四種元素都在才 +24% 並算暴擊；少一種不加"(t) {
    const w = arena(["star.all_elemental"]);
    const [a] = foes(w);
    for (const el of ["fire", "cold", "light"]) applyElement(w, a, el, 1, w.hero);
    const r3 = hit(w, a);
    t.ok(!r3.crit, "三種元素：沒有效果");
    applyElement(w, a, "dark", 1, w.hero);
    const r4 = hit(w, a);
    t.ok(r4.crit && r4.amount > r3.amount, "四種元素：加傷並算暴擊");
  },
  "燎原之星：只放大燃燒傷害（fireAmp），直接的火焰命中不加"(t) {
    const w = arena(["star.fire_amp"]);
    t.eq(w.hero.fireAmp, 0.45);
    const [a] = foes(w);
    const base = hit(w, a, { element: "fire" }).amount;
    t.eq(base, 100, "火焰命中不放大");
  },
  "沉鋒之星：攻速 −20 個百分點（加法）"(t) {
    const plain = arena([]).hero.stats.attackSpeed;
    t.ok(Math.abs(arena(["star.slow_strong"]).hero.stats.attackSpeed - (plain - 0.2)) < 1e-9);
  },
  "凝神之星：受傷永久減少、0.55 秒內只算一次、燃燒不算，換房（重建）後保留"(t) {
    const w = arena(["star.crit_decay"]);
    const h = w.hero, c0 = h.stats.critChance;
    const enemy = { team: "enemy", x: h.x + 1, y: h.y, alive: true };
    dealDamage(w, { source: enemy, target: h, base: 1, type: "true" });
    dealDamage(w, { source: enemy, target: h, base: 1, type: "true" });
    t.ok(Math.abs(h.stats.critChance - (c0 - 0.01)) < 1e-9, "同一時間只扣一次");
    for (let i = 0; i < ticks(0.6); i++) stepWorld(w, idle());
    dealDamage(w, { source: enemy, target: h, base: 1, type: "true", tags: { skill: "burn", dot: true } });
    t.ok(Math.abs(h.stats.critChance - (c0 - 0.01)) < 1e-9, "燃燒不算");
    t.eq(h.starState["star.crit_decay"].count, 1, "記在跨房狀態");
    const again = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 6, nodeType: "combat", depth: 1, encounter: { kind: "waves", waves: [], scale: { hp: 1, damage: 1 } }, heroSetup: { heroId: "hero.verdedge", equipment: newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment, hp: null, stars: full(["star.crit_decay"]), starState: structuredClone(h.starState) } });
    t.ok(Math.abs(again.hero.stats.critChance - (c0 - 0.01)) < 1e-9, "下一個房間還是少 1%");
  },
  "裂幕之星：只放大打在護盾上的部分並算暴擊；沒有護盾不加"(t) {
    const w = arena(["star.shield_breaker"]);
    const [a] = foes(w);
    t.ok(!hit(w, a).crit, "沒有護盾：沒有效果");
    fresh(a); a.shields = [{ amount: 30 }];
    const r = hit(w, a);
    t.ok(r.crit, "有護盾：算暴擊");
    t.eq(a.maxHp - a.hp, 100 - 20, "護盾 30 吃掉 20 點傷害（×1.5），其餘照常");
  },
  "開戰旗幟：每房第一次施放的記憶，那次施放的命中 +150% 並算暴擊；換配裝不會重新備好"(t) {
    const w = arena(["star.rift_banner"]);
    const h = w.hero, [a] = foes(w);
    const plain = hit(w, a, { tags: { slot: "q" } });
    t.ok(!plain.crit, "還沒施放：沒有效果");
    for (const fn of h.hooks.onCast) fn(w, h, h.skills.q);
    fresh(a);
    const amped = hit(w, a, { tags: { slot: "q" } });
    t.ok(amped.crit && amped.amount === Math.round(plain.amount * 2.5), `那次施放 ×2.5（${amped.amount}）`);
    fresh(a);
    t.ok(!hit(w, a, { tags: { slot: "w" } }).crit, "別的槽不算");
    t.eq(h.starState["star.rift_banner"].armed, false, "用掉了");
  },
  "妙手之星：只算普攻暴擊、每個敵人一次"(t) {
    const w = arena(["star.pickpocket"]);
    const [a] = foes(w);
    const gold = () => w.stats.goldGained ?? 0;
    hit(w, a, { critFlag: true, tags: { slot: "q" } });
    t.eq(gold(), 0, "技能暴擊不算");
    for (let i = 0; i < 3; i++) hit(w, a, { critFlag: true, tags: { basic: true } });
    t.eq(gold(), 1, "普攻暴擊：1.3 金幣（小數累積），同一隻只算一次");
  },
  "玻璃口袋：受傷失去持有金幣的 2%（至少 1），先扣本房間的再扣 run 的"(t) {
    const w = arena(["star.glass_pocket"]);
    const h = w.hero;
    w.loot = { gold: 500 };
    w.stats.goldGained = 4;
    dealDamage(w, { source: { team: "enemy", x: h.x + 1, y: h.y, alive: true }, target: h, base: 1, type: "true" });
    t.eq(w.stats.goldGained, 0, "本房間的 4 先扣光");
    t.eq(w.flags.runGold, -6, "再從 run 扣 6（504 × 2% ≈ 10）");
  },
  "澄心之星：寒冷的持續時間每次刷新都縮短"(t) {
    const plain = arena([]), resist = arena(["star.element_resist"]);
    const dur = (w) => { applyElement(w, w.hero, "cold", 1, null); applyElement(w, w.hero, "cold", 1, null); return w.hero.statuses.el_cold.until - w.tick; };
    t.ok(Math.abs(dur(resist) / dur(plain) - 0.45) < 0.05, "刷新後仍是 45%");
  },
  "汲取之星：回復量 × 普攻倍率，暴擊 ×2.5"(t) {
    const w = arena(["star.heal_on_attack"]);
    const h = w.hero, [a] = foes(w);
    const gain = (extra) => { h.hp = 1; hit(w, a, extra); fresh(a); return h.hp - 1; };
    const main = gain({ tags: { basic: true, effect: 1 } });
    t.ok(Math.abs(gain({ tags: { basic: true, effect: 0.5 } }) - main / 2) <= 1, "旁邊被掃到的（倍率 0.5）回一半");
    t.ok(Math.abs(gain({ critFlag: true, tags: { basic: true, effect: 1 } }) - main * 2.5) <= 1, "暴擊 ×2.5");
    t.eq(gain({ tags: { slot: "q" } }), 0, "技能不算");
  },
  "初光之星：第一顆「裝上」的精華品質 +130，撿起不算"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge", stars: full(["star.first_gem_upgrade"]) });
    run.held = { kind: "essence", uid: 900, id: "essence.cycle_mark", quality: 50 };
    placeHeld(content, run, "q", { x: 0, y: 0 });
    t.eq(run.equipment.gems.q.find((g) => g?.uid === 900).quality, 180);
    run.held = { kind: "essence", uid: 901, id: "essence.cycle_mark", quality: 50 };
    placeHeld(content, run, "w", { x: 0, y: 0 });
    t.eq(run.equipment.gems.w.find((g) => g?.uid === 901).quality, 50, "第二顆不加");
  },
  "遺寶之星：第一次打倒首領掉 3 顆品質 10 的普通精華，之後不再掉"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge", stars: full(["star.first_boss_gem"]) });
    const node = run.map.nodes.find((n) => n.type === "boss");
    run.phase = "room"; run.currentNode = node.index; run.roomEntry = { nodeIndex: node.index, roomSeed: 9, hp: 200 };
    onRoomCleared(content, run, { heroHp: 200 }, { x: 10, y: 10 });
    const gems = (run.items[node.index] ?? []).filter((i) => i.kind === "essence");
    t.eq(gems.length, 3);
    t.ok(gems.every((g) => g.quality === 10 && (content.get(g.id).rarity ?? "common") === "common"), "品質 10、普通");
    t.ok(run.firstBossGemDone, "用掉了");
  },
  "引光增生：一般指引祭壇 +35、受祝福的 +80"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge", stars: full(["star.guidance_growth"]) });
    run.phase = "room";
    run.gold = 9999;
    run.roomProps = { [run.currentNode]: [{ kind: "guidance", cost: 0, healRatio: 0.3 }, { kind: "guidance", cost: 0, healRatio: 0.3, blessed: true }] };
    useGuidance(content, run, 0, 100);
    useGuidance(content, run, 1, 100);
    const entry = run.stars.find((s) => s.id === "star.guidance_growth");
    t.ok(Math.abs(entry.stacks * 35 - (35 + 80)) < 1e-3, `累積 ${entry.stacks} 層 × 35`);
  },
  "成長之思：5／10／15／20 級各一段（30 級也只有 4 段）；年輪之星：(等級−1)×24"(t) {
    const w = arena(["star.scaling_ap", "star.scaling_health"]);
    const h = w.hero, ap1 = h.stats.abilityPower, hp1 = h.maxHp;
    t.eq(h.level, 1);
    h.level = 30;
    for (const fn of h.hooks.onLevelUp) fn(w, h);
    t.ok(Math.abs(h.stats.abilityPower - ap1 - 4 * 3.5) < 1e-9, "法力 +14（4 段）");
    t.eq(h.maxHp - hp1, 29 * 24, "最大生命 +696（29 級）");
  },
  "保命效果串起來：不屈之星＋殘影求生／破碎重生各救一次，不會互相蓋掉"(t) {
    for (const [heroId, other] of [["hero.rivetshade", "star.husk_fatal"], ["hero.leafstitch", "star.bis_second_wind"]]) {
      const w = arena(["star.fatal_protection", other], heroId);
      const h = w.hero, src = { team: "enemy", x: h.x + 1, y: h.y, alive: true };
      const lethal = () => { h.invulnUntil = 0; dealDamage(w, { source: src, target: h, base: 999999, type: "true" }); };
      lethal();
      t.ok(h.hp > 1, `${heroId} 第一次被救`);
      for (let i = 0; i < 10; i++) stepWorld(w, idle());
      lethal();
      t.ok(h.hp > 1, `${heroId} 第二次被另一顆救`);
      t.ok(h.starState["star.fatal_protection"].used && h.starState[other].used, `兩顆都用掉了 ${JSON.stringify(h.starState)}`);
      for (let i = 0; i < 10; i++) stepWorld(w, idle());
      lethal();
      t.ok(h.hp <= 1, "第三次沒有了");
    }
  },
};
