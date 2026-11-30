// 終極技戰鬥充能（規格 SkillTrigger.cs：ShouldTickCooldown 對終極技回 false、ChargeUltimate 與四個來源；src/sim/ultimate_charge.js）。
// 使用者 2026-11-30：「把終極技充能的機制做進去，並且所有終極技充能所需的降到一半」。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { dealDamage } from "../src/sim/combat.js";
import { cooldownMultiplier, cutCooldown, skillReady } from "../src/sim/skills/skill_common.js";
import { chargeUltimates, ultimateCharging, ultimateProgress } from "../src/sim/ultimate_charge.js";
import { describe } from "../src/ui/describe.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { autopilot } from "../src/bot/autopilot.js";
import { startUltimateCharge, CHARGING } from "../src/sim/ultimate_charge.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const ownerOf = (id) => content.all("hero").find((h) => Object.values(h.slots).some((l) => l.includes(id))) ?? content.get("hero.verdedge");
const ULTS = () => content.all("skill").filter((d) => d.skillType === "ultimate");
// 規格 configs[0].cooldownTime（catalogs/skills.json）；本作資料＝一半（使用者調整）
const SPEC_REQ = { "skill.resolve": 70, "skill.tide_stance": 100, "skill.heros_return": 150, "skill.beam_of_balance": 100, "skill.her_world": 100, "skill.shout_of_oblivion": 100,
  "skill.justice_guillotine": 100, "skill.echo_ring": 100, "skill.serpent_blessing": 80, "skill.anvil_sanctum": 120, "skill.star_cataclysm": 80 };

/** 英雄 Q 槽裝某技能，前方放敵人（hp 很多），回傳 world。 */
function arena(skillId, { level = 1, heroId, stars = [], itemState = null, enemies = 3 } = {}) {
  const hero = heroId ? content.get(heroId) : ownerOf(skillId);
  const run = newRun(content, { seed: 1, heroId: hero.id, stars });
  const eq = run.equipment;
  if (skillId) eq.slots.q = { uid: 99, id: skillId, level };
  const list = Array.from({ length: enemies }, () => ({ id: "enemy.slatepincer" }));
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 400, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: list, nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId: hero.id, equipment: eq, hp: null, stars: run.stars, itemState },
  });
  for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 }));
  for (let i = 0; i < 90; i++) stepWorld(w, idle());
  const h = w.hero;
  w.entities.filter((e) => e.type === "enemy" && e.alive).forEach((e, i) => { e.x = h.x + (i - 1) * 1.2; e.y = h.y - 2.5; e.spawning = false; });
  return w;
}
const foes = (w) => w.entities.filter((e) => e.type === "enemy" && e.alive);
/** 按一次 Q，接著等 seconds 秒（瞄準第一隻敵人）。 */
function castQ(w, seconds = 20) {
  for (let i = 0; i < seconds * 60; i++) {
    const t = foes(w)[0];
    stepWorld(w, idle({ ax: t?.x ?? w.hero.x, ay: t?.y ?? w.hero.y - 3, q: i < 3 }));
  }
}

export default {
  "資料：11 個終極技的充能需求＝規格 cooldownTime 的一半（使用者調整）"(t) {
    const ults = ULTS();
    t.eq(ults.map((d) => d.id).sort(), Object.keys(SPEC_REQ).sort(), "終極技清單（劫火隕星、萬年封凍已從遊戲刪除）");
    for (const d of ults) t.eq(d.params.cooldown, SPEC_REQ[d.id] / 2, d.id);
  },

  "每個終極技：放完不隨時間回復（等 200 秒仍在充能），戰鬥充能到需求就能再放"(t) {
    for (const d of ULTS()) {
      const w = arena(d.id);
      castQ(w, 25);
      const sk = w.hero.skills.q;
      if (!sk) continue; // 歸炬：施放後銷毀
      t.ok(ultimateCharging(w, sk), `${d.id}：施放後進入充能（ultLeft ${sk.state.ultLeft}）`);
      const before = sk.state.ultLeft;
      for (const e of foes(w)) { e.alive = false; } // 不經 killEntity：不給擊殺充能
      for (let i = 0; i < 200 * 60; i++) stepWorld(w, idle());
      t.ok(ultimateCharging(w, sk) && sk.state.ultLeft === before && !skillReady(w, sk), `${d.id}：200 秒沒有戰鬥，充能不變（${before} → ${sk.state.ultLeft}）`);
      chargeUltimates(w, w.hero, sk.state.ultReq / 2);
      t.ok(Math.abs(ultimateProgress(w, sk) - (1 - sk.state.ultLeft / sk.state.ultReq)) < 1e-9 && ultimateCharging(w, sk), `${d.id}：充一部分還不能放`);
      chargeUltimates(w, w.hero, sk.state.ultReq);
      t.ok(!ultimateCharging(w, sk) && skillReady(w, sk), `${d.id}：充滿就能再放`);
    }
  },

  "充能來源與數值（規格常數已含 ×0.85）：造成傷害、普攻命中、擊殺、受傷、燃燒跳傷"(t) {
    const w = arena("skill.her_world");
    const h = w.hero, sk = h.skills.q;
    castQ(w, 12); // 淵核 7 秒＋讀條後開始充能
    for (const k of Object.keys(h.hooks)) h.hooks[k] = []; // 只量充能本身（不讓被動的追加傷害也充能）
    h.globalHitMods = [];
    t.ok(ultimateCharging(w, sk) && w.tick >= (sk.state.ultLockUntil ?? 0), "淵核結束、開始充能");
    const [a, b] = foes(w);
    const left = () => sk.state.ultLeft;
    let l0 = left();
    let r = dealDamage(w, { source: h, target: a, base: 30, type: "true", tags: { skill: "test" } });
    t.ok(Math.abs(l0 - left() - (0.2125 + (r.amount / a.maxHp) * 0.255)) < 1e-9, `技能傷害：0.2125＋傷害/最大生命×0.255（${l0 - left()}）`);
    l0 = left();
    r = dealDamage(w, { source: h, target: a, base: 30, type: "true", tags: { basic: true } });
    t.ok(Math.abs(l0 - left() - (0.2125 * 2 + (r.amount / a.maxHp) * 0.255)) < 1e-9, "普攻：多 0.2125（攻擊命中）");
    l0 = left();
    r = dealDamage(w, { source: h, target: a, base: 30, type: "magic", tags: { skill: "burn", dot: true } });
    t.ok(Math.abs(l0 - left() - (0.0425 + (r.amount / a.maxHp) * 0.255)) < 1e-9, "燃燒跳傷：0.0425（元素狀態）");
    l0 = left();
    r = dealDamage(w, { source: h, target: b, base: b.hp + 10, type: "true", tags: { skill: "test" } });
    t.ok(r.killed && Math.abs(l0 - left() - (0.2125 + (r.amount / b.maxHp) * 0.255 + 0.6375)) < 1e-9, "擊殺一般怪：+0.6375");
    l0 = left();
    h.invulnUntil = 0;
    r = dealDamage(w, { source: a, target: h, base: 20, type: "true" });
    t.ok(Math.abs(l0 - left() - (0.2125 + (25.5 * r.amount) / h.baseMaxHp)) < 1e-9, "受傷：0.2125＋25.5×傷害/不含加成的最大生命");
  },

  "沒有等級急速；技能急速與星座「天穹之星」加快充能"(t) {
    t.eq(cooldownMultiplier({ level: 11, haste: 0, cdMults: {}, ultimate: true }), 1, "終極技 11 級冷卻倍率 1（規格每級 0 急速）");
    const one = arena("skill.her_world");
    castQ(one, 12);
    const sk = one.hero.skills.q, l0 = sk.state.ultLeft;
    chargeUltimates(one, one.hero, 1);
    t.ok(Math.abs(l0 - sk.state.ultLeft - 1) < 1e-9, "1 級：充 1");
    const starred = arena("skill.her_world", { level: 11, stars: [{ id: "star.ultimate_charge", level: 5 }] });
    castQ(starred, 12);
    const s2 = starred.hero.skills.q, m0 = s2.state.ultLeft;
    t.eq(s2.state.ultReq, s2.params.cooldown, "11 級需求不變");
    s2.haste = 25;
    chargeUltimates(starred, starred.hero, 1);
    t.ok(Math.abs(m0 - s2.state.ultLeft - 1.4 * 1.25) < 1e-9, `天穹之星 5 級 ×1.4、急速 25 ×1.25（${m0 - s2.state.ultLeft}）`);
  },

  "效果存續期間（lockCooldownUntilKilled）不充能；減冷卻：N 秒＝N%、比例＝需求 × 比例"(t) {
    const w = arena("skill.her_world");
    castQ(w, 2); // 淵核期間
    const sk = w.hero.skills.q, l0 = sk.state.ultLeft;
    t.ok(w.tick < sk.state.ultLockUntil, "淵核期間鎖住");
    chargeUltimates(w, w.hero, 5);
    t.eq(sk.state.ultLeft, l0, "鎖住時不充能");
    t.eq(ultimateProgress(w, sk), 0);
    for (let i = 0; i < 12 * 60; i++) stepWorld(w, idle());
    const l1 = sk.state.ultLeft;
    cutCooldown(w, sk, 10);
    t.ok(Math.abs(l1 - sk.state.ultLeft - sk.state.ultReq * 0.1) < 1e-9, "減 10 秒＝充能 10%");
  },

  "跨房保存（run.itemState 依 uid）"(t) {
    const w = arena("skill.her_world");
    castQ(w, 12);
    const sk = w.hero.skills.q;
    t.ok(sk.params.persistKeys.includes("ultLeft"), "persistKeys 含 ultLeft（session.syncPersist 寫回 run.itemState）");
    const next = arena("skill.her_world", { itemState: { 99: { ultLeft: 12 } } });
    const s2 = next.hero.skills.q;
    t.ok(ultimateCharging(next, s2) && s2.state.ultLeft === 12, "下一房帶回充能進度");
    const fresh = arena("skill.her_world");
    t.ok(skillReady(fresh, fresh.hero.skills.q), "沒有紀錄＝充滿（規格 startCharges −1）");
  },

  "實際流程：充能進度跨房、存檔續玩、戰鬥中換槽都保留（session.syncPersist → run.itemState）"(t) {
    const storage = createMemoryStorage();
    const s = createSession({ content, storage });
    s.newRun({ seed: 16, heroId: "hero.verdedge" });
    const combatEdge = (ss) => ss.run.map.nodes[ss.run.currentNode].edges.find((e) => ss.run.map.nodes[e].type === "combat") ?? ss.run.map.nodes[ss.run.currentNode].edges[0];
    s.chooseNode(combatEdge(s));
    const r = () => s.world.hero.skills.r;
    startUltimateCharge(s.world, r(), r().params.cooldown); // 當作剛放完凜決
    r().state.ultLeft = 12;
    t.ok(s.edit({ type: "swapSkills", a: "q", b: "r" }).ok && s.world.hero.skills.q.state.ultLeft === 12, "戰鬥中換槽（重建英雄）：進度跟著記憶走");
    s.edit({ type: "swapSkills", a: "q", b: "r" });
    t.ok(s.dev({ type: "clear" }).ok);
    for (let i = 0; i < 60 * 60 && s.view === "room"; i++) s.step(autopilot(s.world));
    t.eq(s.view, "map", "走出房間");
    s.chooseNode(combatEdge(s));
    t.ok(ultimateCharging(s.world, r()) && r().state.ultLeft === 12, `下一房還在充能（ultLeft ${r().state.ultLeft}）`);
    const s2 = createSession({ content, storage });
    t.ok(s2.continueRun().ok, "續玩");
    if (s2.view === "map") s2.chooseNode(combatEdge(s2));
    const r2 = s2.world.hero.skills.r;
    t.ok(ultimateCharging(s2.world, r2) && r2.state.ultLeft === 12, `存檔續玩後還在充能（ultLeft ${r2.state.ultLeft}）`);
  },

  "首領鎖槽：鎖住期間充滿，解鎖還原舊的 cooldownUntil 也不會卡住"(t) {
    const w = arena("skill.her_world");
    castQ(w, 12);
    const sk = w.hero.skills.q;
    const orig = sk.cooldownUntil; // CHARGING
    t.eq(orig, CHARGING);
    chargeUltimates(w, w.hero, sk.state.ultReq);
    sk.cooldownUntil = Math.max(orig, w.tick); // zone_special_polaris_kit 解鎖：max(lock.orig, tick)
    stepWorld(w, idle());
    t.ok(skillReady(w, sk), "仍可施放");
  },

  "星座改類型：日常意志（凜決變一般記憶，時間冷卻）、拳意終章（冰拳變終極，需求減半）"(t) {
    const mist = arena("skill.resolve", { heroId: "hero.verdedge", stars: [{ id: "star.mist_resolve_common", level: 1 }] });
    t.eq(mist.hero.skills.q.ultimate, false, "日常意志：不是終極");
    const cet = arena("skill.ice_fist", { heroId: "hero.rimeforge", stars: [{ id: "star.cet_fist_ult", level: 1 }] });
    const fist = cet.hero.skills.q;
    t.ok(fist.ultimate && fist.params.cooldown === 50, "拳意終章：終極、需求 50（規格 100）");
    castQ(cet, 20);
    t.ok(ultimateCharging(cet, fist) && fist.state.ultReq === 50, "冰拳放完進入終極充能");
    const res = mist.hero.skills.q;
    castQ(mist, 14);
    t.ok(!res.state.ultLeft && res.cooldownUntil > mist.tick && res.cooldownUntil < mist.tick + 60 * 15, "日常意志：凜決放完是 14 秒內的時間冷卻");
  },

  "說明：終極技寫「靠戰鬥充能」與需求，不隨等級縮短"(t) {
    for (const d of ULTS()) {
      const text = describe(content, d, { level: 11 });
      t.ok(text.includes("戰鬥充能") && text.includes(`>${d.params.cooldown}<`), `${d.id}：說明含戰鬥充能與需求 ${d.params.cooldown}`);
      t.ok(!/冷卻 <b class="val">/.test(text), `${d.id}：沒有「冷卻 N 秒」`);
    }
  },
};
