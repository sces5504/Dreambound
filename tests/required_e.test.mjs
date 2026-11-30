// 必做核對 E 組（docs/batches/required_audit_e.md）：史詩記憶 memories_epic_legendary（15 項）＋精華 essences.js（14 項）。
// 每項至少一個規格案例（portable/SELECTED_MEMORIES_07–10.md、COMMON_ESSENCE_*.md、RARE_ESSENCE_*.md 與 test_*.mjs）。
// 執行：node tests/run_all.mjs required_e

import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun, heroSetupOf } from "../src/run/run.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { applyStatus } from "../src/sim/statuses.js";
import { dealDamage } from "../src/sim/combat.js";
import { gemValue, hermiteCurve } from "../src/sim/essences.js";
import { cooldownMultiplier } from "../src/sim/skills/skill_common.js";
import { applyWorldFlags } from "../src/run/run_events.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const near = (a, b, eps = 1e-4) => Math.abs(a - b) < eps;

/** 測試房：Q 槽裝 skillId（或預設），Q 槽精華 gems＝[[id, 品質], …]。 */
function setup({ q = null, w: wSkill = null, gems = [], level = 1, heroId = "hero.verdedge" } = {}) {
  const run = newRun(content, { seed: 7, heroId });
  if (q) run.equipment.slots.q = { uid: 500, id: q, level };
  if (wSkill) run.equipment.slots.w = { uid: 501, id: wSkill, level: 1 };
  run.equipment.gems.q = [0, 1, 2].map((i) => (gems[i] ? { uid: 800 + i, id: gems[i][0], quality: gems[i][1] } : null));
  const w = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 1, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: heroSetupOf(run, null) });
  w.eventLog = [];
  return { run, w, hero: w.hero };
}
/** 不會動、不會死的木樁（暈眩 999 秒）。 */
function dummy(w, dx, dy, { hp = 1e6, id = "enemy.buttonback" } = {}) {
  const e = createEnemy(w, id, w.hero.x + dx, w.hero.y + dy, { spawnTime: 0.02, mirage: false });
  e.hp = e.maxHp = hp;
  e.unstoppable = false;
  applyStatus(w, e, "stun", { duration: 999 });
  return e;
}
const steps = (w, n, cmd = idle()) => { for (let i = 0; i < n; i++) stepWorld(w, typeof cmd === "function" ? cmd(i) : cmd); };
const hitsOn = (w, filter = () => true) => w.eventLog.filter((e) => e.kind === "hit" && e.targetTeam === "enemy" && filter(e));
/** 按一下 Q（瞄準 x,y），再走 n tick。 */
function castQ(w, x, y, n = 1, key = "q") { stepWorld(w, idle({ [key]: true, ax: x, ay: y })); steps(w, n, idle({ ax: x, ay: y })); }

export default {
  // ---------------------------------------------------------------- 精華
  "近磐 essence.0003：距離 3.5＋目標外半徑（等號可觸發）才 +0.2 成長增傷並暴擊"(t) {
    const { w, hero } = setup({ gems: [["essence.near_bastion", 100]] });
    const e = dummy(w, 3.5, 0);
    const mod = hero.skills.q.hitMods[0];
    e.x = hero.x + 3.5 + e.r;
    const r = mod(w, hero, e, {}, null);
    t.ok(r && r.critFlag, "邊界上觸發並設暴擊旗標");
    t.ok(near(r.amp, 0.2 * (1 + 0.00999999 * 100)), `增幅 ${r.amp}`);
    e.x += 0.01;
    t.eq(mod(w, hero, e, {}, null), null, "超出邊界不觸發");
  },

  "循刻 essence.0004：冷卻倍率 1/(1+H/100)，品質 0 與 1 相同；品質 1＝0.84617、品質 100＝0.73529（技能 1 級）"(t) {
    for (const [q, want] of [[0, 0.8461668491363525], [1, 0.8461668491363525], [100, 0.7352941632270813]]) {
      const { hero } = setup({ gems: [["essence.cycle_mark", q]] });
      t.ok(near(cooldownMultiplier(hero.skills.q), want, 1e-5), `品質 ${q}：${cooldownMultiplier(hero.skills.q)}`);
    }
  },

  "破曉楔 essence.0006：目標生命比例恰為 70% 仍生效、低於則否；品質 100 放大倍率 1.6"(t) {
    const { w, hero } = setup({ gems: [["essence.dawn_wedge", 100]] });
    const e = dummy(w, 2, 0, { hp: 100 });
    const mod = hero.skills.q.hitMods[0];
    e.hp = 70;
    const r = mod(w, hero, e, {}, null);
    t.ok(r && r.critFlag && near(1 + r.amp, 1.6, 1e-5), `70%：${JSON.stringify(r)}`);
    e.hp = 69.99;
    t.eq(mod(w, hero, e, {}, null), null, "69.99% 不生效");
  },

  "逐汐滴 essence.0008：施放或此技能造成火焰傷害（含燼脈砂轉火）時刷新移速狀態，不疊第二份"(t) {
    const { w, hero } = setup({ gems: [["essence.tide_drop", 100], ["essence.ember_vein", 30]] });
    const e = dummy(w, 2, 0);
    steps(w, 3);
    const sk = hero.skills.q;
    for (const fn of sk.onCast) fn(w, hero, sk);
    const buffs = () => hero.buffs.filter((b) => b.key === "tideq");
    t.eq(buffs().length, 1);
    t.ok(near(buffs()[0].amount, (20 * (1 + 0.00999999 * 0.5 * 100)) / 100), `強度 ${buffs()[0].amount}`);
    steps(w, 60);
    const before = buffs()[0].until;
    dealDamage(w, { source: hero, target: e, base: 10, type: "physical", tags: { slot: "q", effect: 1 } }); // 燼脈砂把 Q 的命中轉成火
    t.eq(buffs().length, 1, "只有一份");
    t.ok(buffs()[0].until > before, "火焰傷害刷新了時間");
  },

  "回芽芯 essence.0009：戰鬥中施放 → 14 跳、每跳間隔嚴格大於 0.357 秒（22 tick）；再施放重建不疊加"(t) {
    const { w, hero } = setup({ gems: [["essence.sprout_core", 30]] });
    dummy(w, 6, 0);
    steps(w, 3);
    hero.hp = 1;
    const sk = hero.skills.q;
    for (const fn of sk.onCast) fn(w, hero, sk);
    steps(w, 30);
    for (const fn of sk.onCast) fn(w, hero, sk); // 0.5 秒後再施放：重建
    steps(w, 60 * 8);
    const heals = w.eventLog.filter((e) => e.kind === "heal" && e.targetId === hero.id && e.reason === "regen");
    const ticksAt = heals.map((e) => e.tick);
    t.eq(heals.length, 15, `第一次跳 1 次後被重建，重建後 14 跳（共 ${heals.length}）`);
    t.ok(ticksAt.slice(2).every((x, i) => x - ticksAt[i + 1] === 22), `間隔 22 tick：${ticksAt.join(",")}`);
  },

  "迴響鉚 essence.0010：施放即開始 8 秒冷卻；1.2 秒後總傷 2 AD 平分給命中目標，逐一間隔 0.25/人數；沒有命中則重設冷卻"(t) {
    const { w, hero } = setup({ gems: [["essence.echo_rivet", 0]] });
    const a = dummy(w, 2, 0), b = dummy(w, -2, 0);
    steps(w, 3);
    const sk = hero.skills.q;
    for (const fn of sk.onCast) fn(w, hero, sk);
    t.ok(sk.state.echoRivet.readyAt > w.tick, "施放即進冷卻");
    steps(w, 75);
    t.eq(sk.state.echoRivet.readyAt, 0, "沒有命中：重設冷卻");
    for (const fn of sk.onCast) fn(w, hero, sk);
    const t0 = w.tick;
    for (const target of [a, b, a]) dealDamage(w, { source: hero, target, base: 1, type: "physical", tags: { slot: "q", effect: 1 } });
    steps(w, 90);
    const echo = hitsOn(w, (e) => e.tag === "echoRivet");
    t.eq(echo.map((e) => e.targetId), [a.id, b.id], "首次命中順序、同一目標只記一次");
    t.eq(echo[0].tick - t0, 72, "1.2 秒後");
    t.ok(Math.abs(echo[1].tick - echo[0].tick - 7.5) <= 1, `間隔 0.25/2 秒（${echo[1].tick - echo[0].tick} tick）`);
    const armor = 100 / (100 + (a.armor ?? 0));
    t.ok(Math.abs(echo[0].amount - Math.round((hero.stats.attackDamage * 2 * (1 + 0.00999999) / 2) * armor)) <= 1, `每人 ${echo[0].amount}`);
  },

  "弦翎 essence.0011：0.3 秒後 5 槽、每槽 0.15 秒；箭速固定 15、Target 模式只打選中的目標、0.45 AP"(t) {
    const { w, hero } = setup({ gems: [["essence.string_plume", 0]] });
    const e = dummy(w, 5, 0);
    steps(w, 3);
    const sk = hero.skills.q;
    for (const fn of sk.onCast) fn(w, hero, sk);
    steps(w, 18);
    const arrows = w.entities.filter((x) => x.type === "projectile" && x.style === "blade");
    t.eq(arrows.length, 1, "0.3 秒時射出第一支");
    t.eq([arrows[0].speed, arrows[0].maxSpeed, arrows[0].accel], [15, 15, 0], "速率固定 15");
    steps(w, 120);
    const hits = hitsOn(w, (x) => x.tag === "stringPlume");
    t.eq(hits.length, 5, "5 支都命中選中的目標");
    t.ok(hits.every((x) => x.targetId === e.id));
  },

  "燼脈砂 essence.0013：此技能命中改成火焰並 +0.075 成長增傷"(t) {
    const { w, hero } = setup({ gems: [["essence.ember_vein", 100]] });
    const e = dummy(w, 2, 0);
    steps(w, 3);
    dealDamage(w, { source: hero, target: e, base: 100, type: "physical", tags: { slot: "q", effect: 1 } });
    const hit = hitsOn(w).at(-1);
    t.eq(hit.element, "fire");
    const armor = 100 / (100 + (e.armor ?? 0));
    t.ok(Math.abs(hit.amount - Math.round(100 * (1 + 0.075 * (1 + 0.00999999 * 100)) * armor)) <= 1, `傷害 ${hit.amount}`);
  },

  "暮核 essence.0016：施放後 4 秒內下一次攻擊效果在受害者處爆 2 格暗元素 0.75 AD×強度；普攻次命中不觸發"(t) {
    const { w, hero } = setup({ gems: [["essence.dusk_core", 0]] });
    const a = dummy(w, 2, 0), b = dummy(w, 3, 0);
    steps(w, 3);
    const sk = hero.skills.q;
    for (const fn of sk.onCast) fn(w, hero, sk);
    dealDamage(w, { source: hero, target: a, base: 1, type: "physical", tags: { basic: true, primary: false, effect: 0.5 } });
    t.eq(hitsOn(w, (x) => x.tag === "duskCore").length, 0, "basicSub 不觸發");
    dealDamage(w, { source: hero, target: a, base: 1, type: "physical", tags: { basic: true, primary: true, effect: 0.5 } });
    const burst = hitsOn(w, (x) => x.tag === "duskCore");
    t.eq(burst.map((x) => x.targetId).sort(), [a.id, b.id].sort(), "半徑 2 內兩個都中");
    t.ok(burst.every((x) => x.element === "dark"), "暗元素");
    dealDamage(w, { source: hero, target: a, base: 1, type: "physical", tags: { basic: true, primary: true, effect: 1 } });
    t.eq(hitsOn(w, (x) => x.tag === "duskCore").length, 2, "只有一次額度");
  },

  "連風環 essence.0017：施放 → 攻速 +22（成長 0.5）5 秒；重新施放先銷毀舊狀態"(t) {
    const { w, hero } = setup({ gems: [["essence.gale_ring", 100]] });
    const sk = hero.skills.q;
    for (const fn of sk.onCast) fn(w, hero, sk);
    steps(w, 10);
    for (const fn of sk.onCast) fn(w, hero, sk);
    const b = hero.buffs.filter((x) => x.stat === "attackSpeed");
    t.eq(b.length, 1);
    t.ok(near(b[0].amount, 0.22 * (1 + 0.00999999 * 0.5 * 100)) && b[0].until - w.tick === 300);
  },

  "回鋒鉚 essence.0061：段數四捨五入（中點取偶）、段間隔＝曲線在段數的值；同一敵人 2 秒（等號可觸發）"(t) {
    const keys = content.get("essence.return_rivet").params.intervalCurve;
    t.ok(near(hermiteCurve(keys, 2), 0.17625), `2 段 ${hermiteCurve(keys, 2)}`);
    t.ok(near(hermiteCurve(keys, 3), 0.1639, 1e-3), `3 段 ${hermiteCurve(keys, 3)}`);
    t.ok(near(hermiteCurve(keys, 4), 0.15) && near(hermiteCurve(keys, 0), 0.2));
    const { w, hero } = setup({ gems: [["essence.return_rivet", 100]] });
    const e = dummy(w, 2, 0);
    steps(w, 3);
    dealDamage(w, { source: hero, target: e, base: 1, type: "physical", tags: { slot: "q", effect: 1 } });
    steps(w, 120);
    dealDamage(w, { source: hero, target: e, base: 1, type: "physical", tags: { slot: "q", effect: 1 } }); // 2 秒整：可觸發
    steps(w, 120);
    const blades = hitsOn(w, (x) => x.tag === "returnRivet");
    t.eq(blades.length, 6, "品質 100：3 段 ×2 次");
    t.ok(Math.abs(blades[1].tick - blades[0].tick - Math.round(hermiteCurve(keys, 3) * 60)) <= 1, "段間隔照曲線");
  },

  "續拍輪 essence.0075：任何攻擊效果 → 所在技能減冷卻 成長後 0.2 秒 × 強度（成長係數 1.2）"(t) {
    const { w, hero } = setup({ gems: [["essence.beat_wheel", 50]] });
    const e = dummy(w, 2, 0);
    steps(w, 3);
    const sk = hero.skills.q;
    sk.cooldownUntil = w.tick + 600;
    dealDamage(w, { source: hero, target: e, base: 1, type: "physical", tags: { basic: true, primary: false, effect: 0.5 } });
    const want = Math.round(gemValue({ base: 0.2, m: 1.2 }, 50) * 0.5 * 60);
    t.eq(w.tick + 600 - sk.cooldownUntil, want, "普攻次命中強度 0.5 也算");
  },

  "躍弧扣 essence.0084：第四擊主命中放電弧，總段數 2＋floor((暴擊率+0.1)/0.2)；單一敵人每段都回打它"(t) {
    for (const [crit, want] of [[0, 2], [0.3, 4]]) {
      const { w, hero } = setup({ gems: [["essence.arc_clasp", 0]] });
      const e = dummy(w, 2, 0);
      steps(w, 3);
      hero.stats.critChance = crit;
      for (const fn of hero.hooks.onBasic) fn(w, hero, { dir: 0, crit: false, index: 3 });
      dealDamage(w, { source: hero, target: e, base: 1, type: "physical", tags: { basic: true, primary: true, effect: 1 } });
      steps(w, 60);
      const arcs = hitsOn(w, (x) => x.tag === "arcClasp");
      t.eq(arcs.length, want, `暴擊率 ${crit}`);
      t.ok(arcs.every((x) => x.targetId === e.id && x.element === "light"));
    }
  },

  "流棱 essence.0101：持有者移速 +10；此技能增幅 max(0, 移速倍率−1)×成長後 0.5"(t) {
    const { w, hero } = setup({ gems: [["essence.flow_prism", 100]] });
    const e = dummy(w, 2, 0);
    t.ok(near(hero.currentMoveMultiplier(w), 1.1), "+10% 移速");
    const r = hero.skills.q.hitMods[0](w, hero, e, {}, null);
    t.ok(near(r.amp, 0.1 * 0.5 * (1 + 0.00999999 * 100)), `增幅 ${r.amp}`);
  },

  // ---------------------------------------------------------------- 記憶
  "連環雷網 skill.0037：首擊後最多再串 5 次（共 6 筆），單一敵人每段都回打；各段分開時點"(t) {
    const { w, hero } = setup({ q: "skill.chain_lightning" });
    const e = dummy(w, 4, 0);
    steps(w, 3);
    castQ(w, e.x, e.y, 120);
    const hits = hitsOn(w, (x) => x.slot === "q");
    t.eq(hits.length, 6, "首擊＋5 次串聯");
    t.ok(hits.every((x) => x.targetId === e.id && x.element === "light"));
    t.ok(new Set(hits.map((x) => x.tick)).size === 6, "每段不同 tick");
  },

  "赤曜長鋒 skill.0039：命中首領時記憶立刻銷毀；首領倒下 → 首領專屬獎勵，沒有則退回赤曜長鋒（原等級）"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" });
    run.equipment.slots.q = { uid: 4242, id: "skill.crimson_lance", level: 3 };
    const fake = (zoneId) => {
      run.zoneId = zoneId;
      run.items = {};
      return { flags: { consumedSkills: [{ uid: 4242 }], crimsonLanceLodged: { uid: 4242, skillId: "skill.crimson_lance", level: 3, bossId: 9 } },
        entities: [{ id: 9, alive: false, x: 10, y: 10, contentId: "enemy.none" }], hero: { alive: true, x: 20, y: 10 } };
    };
    const noDrop = content.all("zone").find((z) => !z.params?.bossDrop);
    applyWorldFlags(content, run, fake(noDrop.id));
    t.eq(run.equipment.slots.q, null, "記憶已銷毀");
    const item = Object.values(run.items).flat()[0];
    t.eq([item.id, item.level], ["skill.crimson_lance", 3], "退回同等級的赤曜長鋒");
    t.ok(near(item.x, 13, 0.01) && near(item.y, 10, 0.01), "首領朝英雄方向 3 格");
    const withDrop = content.all("zone").find((z) => z.params?.bossDrop && content.has(z.params.bossDrop.id));
    run.equipment.slots.q = { uid: 4242, id: "skill.crimson_lance", level: 3 };
    applyWorldFlags(content, run, fake(withDrop.id));
    t.eq(Object.values(run.items).flat()[0].id, withDrop.params.bossDrop.id, "有首領專屬獎勵就給它");
    t.eq(content.get("skill.crimson_lance").params.bossHpRatio, 0.15);
  },

  "終局爆燃 skill.0041：2 秒狀態期間鎖冷卻；結束自傷 40% 最大生命（無視護盾與無敵）、半徑 6.5 爆發沒有擊退；之後才開始 3 秒冷卻"(t) {
    const { w, hero } = setup({ q: "skill.final_explosion" });
    const e = dummy(w, 3, 0);
    steps(w, 3);
    castQ(w, e.x, e.y, 1);
    const sk = hero.skills.q;
    t.ok(sk.cooldownUntil - w.tick >= 118 && sk.cooldownUntil - w.tick <= 120, "冷卻鎖在狀態結束");
    hero.shields.push({ amount: 9999, until: w.tick + 9999 });
    const hp0 = hero.hp;
    steps(w, 118);
    hero.invulnUntil = w.tick + 30;
    steps(w, 3);
    t.ok(Math.abs(hp0 - hero.hp - Math.round(0.4 * hero.maxHp)) <= 1, `自傷 ${hp0 - hero.hp}／${hero.maxHp}`);
    t.ok(hero.shields[0].amount === 9999, "護盾沒吸收");
    t.ok(sk.cooldownUntil - w.tick > 170, `狀態結束後開始 3 秒冷卻（剩 ${sk.cooldownUntil - w.tick}）`);
    steps(w, 10);
    const blast = hitsOn(w, (x) => x.slot === "q");
    t.eq(blast.length, 1);
    t.ok(!e.knock, "沒有擊退");
    t.ok(e.statuses.stun, "暈眩");
  },

  "烈焰噴流 skill.0042：噴射期間鎖冷卻（結束才開始 11.5 秒）；同一敵人兩次命中至少隔 0.125 秒"(t) {
    const { w, hero } = setup({ q: "skill.flame_jet" });
    const e = dummy(w, 4, 0);
    steps(w, 3);
    castQ(w, e.x, e.y, 60);
    const sk = hero.skills.q;
    t.ok(hero.action?.jet, "還在噴");
    t.ok(sk.cooldownUntil - w.tick < 120, "冷卻還沒正式開始（只鎖到噴射結束）");
    steps(w, 120, idle({ ax: e.x, ay: e.y }));
    t.ok(!hero.action, "噴完");
    t.ok(sk.cooldownUntil - w.tick > 600, `冷卻開始（剩 ${sk.cooldownUntil - w.tick}）`);
    const ticksHit = hitsOn(w, (x) => x.slot === "q").map((x) => x.tick);
    t.ok(ticksHit.length >= 15 && ticksHit.slice(1).every((x, i) => x - ticksHit[i] >= 7), `命中 ${ticksHit.length} 次、間隔 ≥ 0.125 秒`);
  },

  "收割時刻 skill.0043：攻擊效果累積強度（不是次數）；強度 2.99 暴擊、傷害 ×(1+0.25×(S−1))，引爆後清零"(t) {
    const { w, hero } = setup({ q: "skill.harvest_mark" });
    const e = dummy(w, 2, 0);
    steps(w, 3);
    for (const s of [1, 1, 0.99]) dealDamage(w, { source: hero, target: e, base: 1, type: "physical", tags: { basic: true, primary: true, effect: s } });
    const sk = hero.skills.q;
    t.ok(near(sk.state.marks[e.id].strength, 2.99) && sk.state.marks[e.id].count === 3);
    castQ(w, e.x, e.y, 2);
    const hit = hitsOn(w, (x) => x.slot === "q").at(-1);
    t.ok(hit.crit, "強度 ≥2.99 暴擊");
    const armor = 100 / (100 + (e.armor ?? 0));
    t.ok(Math.abs(hit.amount - Math.round(hero.stats.attackDamage * (1 + 0.25 * 1.99) * armor)) <= 1, `傷害 ${hit.amount}`);
    t.eq(Object.keys(sk.state.marks).length, 0, "清零");
  },

  "裁罪斷台 skill.0044：M＝(1+目標缺血)×(1+自身缺血)、>1.2 暴擊；落擊半徑 3.2（不是提示的 3）"(t) {
    const { w, hero } = setup({ q: "skill.justice_guillotine" });
    const e = dummy(w, 5, 0, { hp: 1000 });
    const side = dummy(w, 5, 3.1, { hp: 1000 });
    steps(w, 3);
    e.hp = 500; hero.hp = Math.round(hero.maxHp / 2);
    castQ(w, e.x, e.y, 90);
    const hits = hitsOn(w, (x) => x.slot === "q");
    t.ok(hits.some((x) => x.targetId === e.id && x.crit), "主目標暴擊");
    t.ok(hits.some((x) => x.targetId === side.id), "3.1 格外的敵人也在 3.2 範圍內");
    t.eq(content.get("skill.justice_guillotine").params.radius, 3.2);
  },

  "群靈滌淨 skill.0046：先打 3 AP 光（擊飛、無水平擊退），範圍內自己淨化，每個元素狀態回復 0.8 AP"(t) {
    const { w, hero } = setup({ q: "skill.mass_cleanse" });
    const e = dummy(w, 3, 0);
    steps(w, 3);
    applyStatus(w, hero, "slow", { duration: 5, amount: 0.3 });
    hero.statuses.el_fire = { stacks: 3, until: w.tick + 300 };
    hero.statuses.el_cold = { stacks: 1, until: w.tick + 300 };
    hero.hp = 1;
    castQ(w, hero.x + 1, hero.y, 2);
    t.ok(hitsOn(w, (x) => x.slot === "q" && x.targetId === e.id && x.element === "light").length === 1, "敵人受光傷");
    t.ok(!e.knock, "沒有水平擊退");
    t.ok(!hero.statuses.slow && !hero.statuses.el_fire && !hero.statuses.el_cold, "淨化");
    const healed = w.eventLog.filter((x) => x.kind === "heal" && x.targetId === hero.id).reduce((a, b) => a + (b.amount ?? 0), 0);
    t.ok(Math.abs(healed - 2 * 0.8 * hero.stats.abilityPower) <= 1.5, `回復 ${healed}（2 個元素狀態）`);
  },

  "秘儀飛匕 skill.0047：命中後 Q/W/E/R/身份各減冷卻 0.9+0.1×等級 秒（不含迴避）"(t) {
    const { w, hero } = setup({ q: "skill.mystic_dagger", w: "skill.chain_lightning" });
    const e = dummy(w, 4, 0);
    steps(w, 3);
    hero.skills.w.cooldownUntil = w.tick + 600;
    hero.skills.movement.cooldownUntil = w.tick + 600;
    const wEnd = hero.skills.w.cooldownUntil, mEnd = hero.skills.movement.cooldownUntil;
    castQ(w, e.x, e.y, 30);
    t.eq(hitsOn(w, (x) => x.slot === "q").length, 1);
    t.eq(wEnd - hero.skills.w.cooldownUntil, 60, "W 減 1 秒（1 級）");
    t.eq(mEnd, hero.skills.movement.cooldownUntil, "迴避不減");
  },

  "萬年封凍 skill.0048：給 3 AP 盾＋100 護甲；效果中再施放 → 護甲疊到 200、盾只補回首次量；英雄沒有不可阻擋；寒冷目標 ×2"(t) {
    const { w, hero } = setup({ q: "skill.permafrost" });
    const cold = dummy(w, 6, 0), plain = dummy(w, -6, 0);
    steps(w, 3);
    cold.statuses.el_cold = { stacks: 1, until: w.tick + 999 };
    const armor0 = hero.armor;
    castQ(w, hero.x, hero.y - 3, 2);
    t.ok(!hero.unstoppable, "沒有不可阻擋（規格只有 Daze）");
    t.eq(hero.armor - armor0, 100);
    const shield0 = hero.shields.find((s) => s.epPermafrost).amount;
    hero.shields.find((s) => s.epPermafrost).amount = shield0 / 2;
    steps(w, 80);
    const [hc, hp] = [hitsOn(w, (x) => x.targetId === cold.id)[0], hitsOn(w, (x) => x.targetId === plain.id)[0]];
    t.ok(Math.abs(hc.amount / hp.amount - 2) < 0.05, `寒冷 ×2（${hc.amount}/${hp.amount}）`);
    hero.skills.q.cooldownUntil = w.tick; hero.skills.q.state.cdLockUntil = 0;
    castQ(w, hero.x, hero.y - 3, 2);
    t.eq(hero.armor - armor0, 200, "第二層");
    t.eq(hero.shields.filter((s) => s.epPermafrost).length, 1, "不另加一份盾");
    t.ok(near(hero.shields.find((s) => s.epPermafrost).amount, shield0), "補回首次盾量");
  },

  "回溯刻度 skill.0049：沒有記錄的槽不能施放；記錄 Q 後施放 → Q 減冷卻 4+1.5×等級，下一個 Q/W/E/R 命中每個敵人追加一次 1.6 AP"(t) {
    const { w, hero } = setup({ q: "skill.mystic_dagger", w: "skill.rewind_memory" });
    const e = dummy(w, 4, 0);
    steps(w, 3);
    const H = content.get("skill.rewind_memory");
    castQ(w, e.x, e.y, 15, "w"); // 等按鍵緩衝（0.2 秒）過期
    t.ok(hero.skills.w.cooldownUntil <= w.tick, "還沒記錄技能：不能施放");
    castQ(w, e.x, e.y, 30);
    hero.skills.q.cooldownUntil = w.tick + 1200;
    const qEnd = hero.skills.q.cooldownUntil;
    castQ(w, e.x, e.y, 1, "w");
    t.eq(qEnd - hero.skills.q.cooldownUntil, Math.round((H.params.cutBase + H.params.cutPerLevel) * 60), "Q 減 5.5 秒");
    hero.skills.q.cooldownUntil = w.tick;
    castQ(w, e.x, e.y, 60);
    const echo = hitsOn(w, (x) => x.slot === "w" && x.targetId === e.id);
    t.eq(echo.length, 1, "追加一次");
  },

  "灼步突進 skill.0050：位移距離與兩段傷害 ×max(1,移速倍率)；名單中有人死亡（第二擊前也算）→ 重設冷卻"(t) {
    const { w, hero } = setup({ q: "skill.searing_charge" });
    const e = dummy(w, 3, 0, { hp: 1 });
    steps(w, 3);
    castQ(w, e.x + 3, e.y, 30);
    t.ok(!e.alive, "第一擊打死");
    t.ok(hero.skills.q.cooldownUntil <= w.tick, "冷卻重設");
  },

  "沉默割喉 skill.0052：強化區（前緣 4–5）暴擊並減冷卻 0.2×N（完整冷卻比例）、回復缺血×0.08×N；普通區（4.5 扇形）不重複命中"(t) {
    const { w, hero } = setup({ q: "skill.slice_throat" });
    const band = dummy(w, 4.4, 0), inner = dummy(w, 2, 0.5);
    steps(w, 3);
    hero.hp = hero.maxHp - 100;
    castQ(w, hero.x + 5, hero.y, 40);
    const hits = hitsOn(w, (x) => x.slot === "q");
    t.eq(hits.filter((x) => x.targetId === band.id).length, 1, "交疊者只吃一筆");
    t.ok(hits.find((x) => x.targetId === band.id).crit, "強化區暴擊");
    t.ok(!hits.find((x) => x.targetId === inner.id).crit, "普通區不強制暴擊");
    const heal = w.eventLog.filter((x) => x.kind === "heal" && x.targetId === hero.id).reduce((a, b) => a + (b.amount ?? 0), 0);
    t.ok(Math.abs(heal - 8) <= 1, `回復 100×0.08×1＝${heal}`);
  },

  "暗界鋒芒 skill.0054：7 秒狀態期間鎖冷卻、暴擊率 +0.20+0.05×等級；結束後才開始 10 秒冷卻"(t) {
    const { w, hero } = setup({ q: "skill.umbral_edge" });
    steps(w, 3);
    const crit0 = hero.stats.critChance;
    castQ(w, hero.x, hero.y - 3, 2);
    t.ok(near(hero.stats.critChance - crit0, 0.25), "1 級 +25%");
    const sk = hero.skills.q;
    t.ok(sk.cooldownUntil - w.tick <= 420, "只鎖到狀態結束");
    steps(w, 420);
    t.ok(near(hero.stats.critChance, crit0), "結束移除暴擊");
    t.ok(sk.cooldownUntil - w.tick > 500, `之後才開始冷卻（剩 ${sk.cooldownUntil - w.tick}）`);
  },

  "蝕心重擊 skill.0055：只有位移期間無敵；在終點 0.1 秒後判定，生命嚴格 <50% 才暴擊×1.5，沒有擊退、全部暈眩"(t) {
    const { w, hero } = setup({ q: "skill.vile_strike" });
    const half = dummy(w, 6, 0, { hp: 1000 }), low = dummy(w, 6, 1, { hp: 1000 });
    steps(w, 3);
    half.hp = 500; low.hp = 499;
    castQ(w, hero.x + 6, hero.y, 15);
    t.ok(hero.invulnUntil <= w.tick + 1, "到點後不再無敵");
    steps(w, 10);
    const hits = hitsOn(w, (x) => x.slot === "q");
    t.ok(!hits.find((x) => x.targetId === half.id).crit, "恰 50% 不暴擊");
    t.ok(hits.find((x) => x.targetId === low.id).crit, "49.9% 暴擊");
    t.ok(!half.knock && !low.knock, "沒有擊退");
  },

  "寒潮俯衝 skill.0056：0.75 秒無敵（0.35+0.05+0.35）；落擊實際半徑 4.6（不是提示的 4.5）、寒冷、暈眩 1.5 秒"(t) {
    const { w, hero } = setup({ q: "skill.winter_dive" });
    const e = dummy(w, 6, 0);
    steps(w, 3);
    const ax = hero.x + 6 - (4.6 + e.r - 0.05);
    castQ(w, ax, hero.y, 60);
    const hit = hitsOn(w, (x) => x.slot === "q" && x.targetId === e.id)[0];
    t.ok(hit && hit.element === "cold", "4.55＋半徑內被打到");
    t.eq(content.get("skill.winter_dive").params.radius, 4.6);
  },
};
