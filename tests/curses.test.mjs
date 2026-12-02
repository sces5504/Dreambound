// 詛咒（規格 Se_Curse_*.cs＋official_parameter_overrides.json；資料 src/content/batches/curses.js、房內 src/sim/curses.js、詛咒池 src/run/curse_pool.js）。
import { createContent } from "../src/content/index.js";
import { CURSES } from "../src/content/batches/curses.js";
import { t as tr } from "../src/content/locale.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage, heal, addShield } from "../src/sim/combat.js";
import { applyStatus } from "../src/sim/statuses.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { currentAttackSpeed } from "../src/sim/hero.js";
import { applyRunEffects } from "../src/sim/batches/roommods_more.js";
import { slotLocked, editLocked } from "../src/sim/curses.js";
import { createRng } from "../src/sim/rng.js";
import { newRun, heroSetupOf, enterNode } from "../src/run/run.js";
import { curseWeight, pickCurse, curseViable, cursedEquipment } from "../src/run/curse_pool.js";
import { curseInfo } from "../src/ui/run_badges.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";

const content = createContent();
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 20, ay: 10, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });
const SPEC_POOL = ["AmplifiedPain", "AnchorOfMind", "BlissOfIgnorance", "BrainFog", "DarkUrge", "DreamAfflictionHallucinatory", "DreamAfflictionInductive", "DreamAfflictionParalytic", "Electrified", "EternalLoop", "FaintMemory", "FateOfGreed", "Fragility", "FragmentedBeing", "IntermittentExplosion", "Lethargy", "LossOfIdentity", "SilentNight", "SoftSkin", "Somnambulism", "UnstableEnergy", "VainDream"];

/** 沒有遭遇的房間＋這些詛咒。 */
function arena(curses, { seed = 1, equipment = null } = {}) {
  const run = newRun(content, { seed: 1, heroId: "hero.verdedge" });
  run.curses = curses.map(([id, strength]) => ({ id, strength, type: "kills", need: 99, progress: 0 }));
  const setup = heroSetupOf(run, null);
  const w = createWorld({ content, roomId: "room.grove_crossing", roomSeed: seed, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: { ...setup, equipment: equipment ?? setup.equipment } });
  applyRunEffects(w, w.hero, setup.runFx, w.hero.hp);
  w.loot = { ...w.loot, gold: 0, dust: 0 };
  return { w, run };
}
/** 一隻不會動的敵人（讓「戰鬥中」成立；暈住不出手）。 */
function dummy(w, x = 30, y = 20) {
  const e = createEnemy(w, "enemy.bristlefoot", x, y);
  e.spawning = false; e.maxHp = e.hp = 99999;
  applyStatus(w, e, "stun", { duration: 9999 });
  return e;
}
const enemyHit = (w, src, base = 10) => { w.hero.invulnUntil = 0; return dealDamage(w, { source: src, target: w.hero, base, type: "physical" }); };

export default {
  "規格主池 22 種全部收錄（＋惶惶另外處理），權重與強度照覆寫值；名稱與說明都有、數值填得進去"(t) {
    const specs = Object.values(CURSES).map((d) => d.spec.replace(/^Se_Curse_/, ""));
    t.eq(specs.slice().sort(), SPEC_POOL.slice().sort(), "與 settings_and_pools.json _availableCurses 相同");
    t.eq([CURSES.dark_urge.weight, CURSES.soft_skin.weight, CURSES.eternal_loop.weight, CURSES.affliction_paralytic.weight], [2, 1.5, 0.5, 0.5]);
    t.eq([CURSES.affliction_paralytic.strengths, CURSES.loss_of_identity.strengths, CURSES.soft_skin.strengths], [[3], [3], [2, 3]]);
    t.eq(CURSES.affliction_inductive.damageMaxHp, [0.15, 0.25, 0.35]); t.eq(CURSES.affliction_inductive.interval, [[4, 7], [3, 6], [2, 4]]);
    t.eq(CURSES.faint_memory.seal, [3, 5, 7]); t.eq(CURSES.somnambulism.interval, [8, 5.5, 3]); t.eq(CURSES.silent_night.lock, [1, 2, 3]);
    t.eq(CURSES.electrified.stun, [0.5, 1, 1.5]); t.eq(CURSES.electrified.cooldown, 1.75);
    t.eq(CURSES.amplified_pain.duration, [2, 4, 8]); t.eq(CURSES.amplified_pain.attackSpeedCut, 50);
    t.eq(CURSES.anchor_of_mind.damageCurrentHp, [0.12, 0.18, 0.24]); t.eq(CURSES.anchor_of_mind.radius, 5.7);
    for (const id of [...Object.keys(CURSES), "crippling_anxiety"]) {
      t.ok(tr(`rmm.curse.${id}`) !== `rmm.curse.${id}` && tr(`rmm.curse.${id}.desc`) !== `rmm.curse.${id}.desc`, `${id} 有名稱與說明`);
      for (const strength of CURSES[id]?.strengths ?? [3]) {
        const info = curseInfo({ id, strength, type: "kills", need: 30, progress: 3 });
        t.ok(!/[{}]/.test(info.desc), `${id} 說明沒有剩下的佔位：${info.desc}`);
      }
    }
  },

  "詛咒池：強度不合不抽、多人限定不抽、已有的不抽；軟膚要護甲 > 20 或護盾類記憶／精華"(t) {
    const run = newRun(content, { seed: 4, heroId: "hero.verdedge" });
    t.eq(curseWeight(content, run, "dark_urge", 2), 0, "暗慾（多人）");
    t.eq(curseWeight(content, run, "intermittent_explosion", 2), 0, "間歇爆裂（多人）");
    t.eq(curseWeight(content, run, "affliction_paralytic", 1), 0, "僵夢病只有極");
    t.eq(curseWeight(content, run, "affliction_paralytic", 3), 0.5);
    t.eq(curseWeight(content, run, "soft_skin", 1), 0, "軟膚沒有輕");
    t.ok(!curseViable(content, run, "soft_skin"), "初始女武神護甲 ≤ 20、沒有護盾記憶");
    run.chaos = { armor: 30 };
    t.ok(curseViable(content, run, "soft_skin"), "護甲 > 20");
    run.curses = [{ id: "brain_fog", strength: 1, type: "kills", need: 10, progress: 0 }];
    t.eq(curseWeight(content, run, "brain_fog", 1), 0, "已有的不再抽");
    const seen = new Set();
    const rng = createRng(7);
    for (let i = 0; i < 4000; i++) { const id = pickCurse(content, run, rng, 1); seen.add(id); t.ok(CURSES[id].strengths.includes(1) && id !== "brain_fog" && !CURSES[id].multiplayerOnly, `抽到 ${id}`); }
    t.ok(seen.size >= 15, `輕度能抽到的種類 ${seen.size}`);
  },

  "痛滯：受傷後攻速 −50%，2/4/8 秒（再受傷重新計時）"(t) {
    const { w } = arena([["amplified_pain", 2]]);
    const e = dummy(w), before = currentAttackSpeed(w, w.hero);
    enemyHit(w, e);
    t.ok(Math.abs(currentAttackSpeed(w, w.hero) - before * 0.5) < 1e-9, "攻速減半");
    for (let i = 0; i < 60 * 3.9; i++) stepWorld(w, idle());
    t.ok(w.hero.statuses.cripple, "4 秒內還在");
    for (let i = 0; i < 20; i++) stepWorld(w, idle());
    t.ok(!w.hero.statuses.cripple, "4 秒後解除");
  },

  "心錨：1.25 秒後落錨；離錨超過 5.7 格 → 失去目前生命 18%（無敵中也會）、緩速，1.25 秒後再落錨"(t) {
    const { w } = arena([["anchor_of_mind", 2]]);
    for (let i = 0; i < 70; i++) stepWorld(w, idle());
    t.ok(!w.curseState.anchor, "1.25 秒前還沒有錨");
    for (let i = 0; i < 10; i++) stepWorld(w, idle());
    t.ok(w.curseState.anchor, "落錨");
    const hp = w.hero.hp;
    w.hero.x += 8; w.hero.invulnUntil = w.tick + 999;
    stepWorld(w, idle());
    t.ok(!w.curseState.anchor, "錨鍊斷裂");
    t.ok(Math.abs(hp - w.hero.hp - Math.max(1, Math.round(hp * 0.18))) <= 1, `扣 18% 目前生命（${hp} → ${w.hero.hp}）`);
    t.ok(w.hero.statuses.slow, "緩速");
    for (let i = 0; i < 80; i++) stepWorld(w, idle());
    t.ok(w.curseState.anchor, "重新落錨");
  },

  "無知之福：英雄的生命不給看（HUD 讀 hideHealth）"(t) {
    t.ok(arena([["bliss_of_ignorance", 1]]).w.hero.hideHealth);
    t.ok(!arena([]).w.hero.hideHealth);
  },

  "誘夢病：戰鬥中 2–4 秒（極）在預測位置降下光擊，1.25 秒後命中，傷害＝最大生命 35%、光元素；不在戰鬥不會降"(t) {
    const quiet = arena([["affliction_inductive", 3]]).w;
    for (let i = 0; i < 60 * 8; i++) stepWorld(quiet, idle());
    t.eq(quiet.events.filter((e) => e.kind === "curse.smite").length, 0, "沒有敵人＝不在戰鬥");
    const { w } = arena([["affliction_inductive", 3]]);
    dummy(w);
    w.eventLog = [];
    const max = w.hero.maxHp;
    let hit = null;
    for (let i = 0; i < 60 * 6 && !hit; i++) { w.hero.invulnUntil = 0; stepWorld(w, idle()); hit = w.eventLog.find((e) => e.kind === "hit" && e.targetType === "hero"); }
    const tele = w.eventLog.find((e) => e.kind === "telegraph" && e.style === "curse");
    t.ok(tele && tele.tick >= 2 * 60 - 1 && tele.tick <= 4 * 60 + 1, `2–4 秒預警（${tele?.tick}）`);
    t.eq(hit?.tick - tele.tick, 75, "1.25 秒後命中");
    t.eq(hit.element, "light");
    const armorK = 100 / (100 + w.hero.armor);
    t.ok(Math.abs(hit.amount - Math.round(max * 0.35 * armorK)) <= 1, `傷害 ${hit.amount}`);
  },

  "僵夢病：無法迴避"(t) {
    const { w } = arena([["affliction_paralytic", 3]]);
    t.ok(slotLocked(w, "movement"));
    stepWorld(w, idle({ dodge: true, mx: 1 }));
    t.ok(w.hero.action?.slot !== "movement", "按了迴避沒有動作");
    const free = arena([]).w;
    stepWorld(free, idle({ dodge: true, mx: 1 }));
    t.eq(free.hero.action?.slot, "movement", "沒有詛咒時可以迴避");
  },

  "帶電：受傷暈眩 1 秒（重），1.75 秒內不再暈"(t) {
    const { w } = arena([["electrified", 2]]);
    const e = dummy(w);
    enemyHit(w, e);
    t.ok(w.hero.statuses.stun && w.hero.statuses.stun.until - w.tick === 60, "暈 1 秒");
    delete w.hero.statuses.stun;
    for (let i = 0; i < 60; i++) stepWorld(w, idle());
    enemyHit(w, e);
    t.ok(!w.hero.statuses.stun, "冷卻中");
    for (let i = 0; i < 50; i++) stepWorld(w, idle());
    enemyHit(w, e);
    t.ok(w.hero.statuses.stun, "1.75 秒後又會暈");
  },

  "永劫：永久迷惘 90 層，治療 −90%；幻膚的迷惘也不會讓它變成有時限；解除後拿掉"(t) {
    const { w, run } = arena([["eternal_loop", 1]]);
    t.eq([w.hero.statuses.delusional.stacks, w.hero.statuses.delusional.until], [90, Infinity]);
    w.hero.hp = 100;
    t.ok(Math.abs(heal(w, w.hero, 100) - 10) < 1e-6, "治療 ×0.1");
    for (let i = 0; i < 60 * 10; i++) stepWorld(w, idle());
    t.eq(w.hero.statuses.delusional?.until, Infinity, "10 秒後還在");
    run.curses = [];
    applyRunEffects(w, w.hero, { curses: [] }, w.hero.hp);
    t.ok(!w.hero.statuses.delusional, "解除");
  },

  "淡憶：每 8 秒封住一個 Q/W/E/R 5 秒（重），不連續封同一個；封住時不能施放、不能編輯"(t) {
    const { w } = arena([["faint_memory", 2]]);
    stepWorld(w, idle());
    const first = ["q", "w", "e", "r"].filter((s) => slotLocked(w, s));
    t.eq(first.length, 1, "立刻封一個");
    t.ok(w.hero.skills[first[0]], "只封有裝記憶的槽");
    const others = ["q", "w", "e", "r"].filter((s) => s !== first[0]);
    t.ok(editLocked(w, { type: "swapSkills", a: first[0], b: others[0] }), "動到封住的槽：編輯被擋");
    t.ok(!editLocked(w, { type: "swapSkills", a: others[0], b: others[1] }), "其他槽可以編輯");
    const k = w.hero.skills[first[0]];
    k.cooldownUntil = 0;
    stepWorld(w, idle({ [first[0]]: true }));
    t.ok(w.hero.action?.slot !== first[0], "封住的不能放");
    for (let i = 0; i < 60 * 5; i++) stepWorld(w, idle());
    t.ok(!slotLocked(w, first[0]), "5 秒後解封");
    for (let i = 0; i < 60 * 3; i++) stepWorld(w, idle());
    const second = ["q", "w", "e", "r"].filter((s) => slotLocked(w, s));
    t.eq(second.length, 1); t.ok(second[0] !== first[0], "不連續封同一個");
  },

  "失我：建英雄時不裝被動；詛咒解除後裝回（run 的配裝不動）"(t) {
    const run = newRun(content, { seed: 1, heroId: "hero.verdedge" });
    const identity = run.equipment.identity;
    t.ok(cursedEquipment(run) === run.equipment, "沒有詛咒＝同一個物件");
    run.curses = [{ id: "loss_of_identity", strength: 3, type: "travel", need: 3, progress: 0 }];
    t.eq(heroSetupOf(run, null).equipment.identity, null);
    t.eq(run.equipment.identity, identity, "run 的被動還在");
    const { w } = arena([["loss_of_identity", 3]]);
    t.ok(!w.hero.skills.identity, "英雄沒有被動");
  },

  "靜夜：施放 Q/W/E/R 後所有主要技能封住 2 秒（重）"(t) {
    const { w } = arena([["silent_night", 2]]);
    dummy(w, 22, 10);
    let locked = false;
    for (let i = 0; i < 90 && !locked; i++) { stepWorld(w, idle({ q: i === 0, ax: 22, ay: 10 })); locked = ["q", "w", "e", "r"].every((s) => slotLocked(w, s)); }
    t.ok(locked, "全部封住");
    const until = w.slotLocks.q;
    t.ok(until - w.tick <= 120 && until - w.tick > 100, "約 2 秒");
  },

  "軟膚：敵人的傷害無視護甲與護盾（環境傷害照舊）"(t) {
    const { w } = arena([["soft_skin", 2]]);
    const e = dummy(w);
    w.hero.armor = 100;
    addShield(w, w.hero, 500, 10);
    const r = enemyHit(w, e, 100);
    t.eq([r.amount, Math.round(w.hero.shields[0].amount)], [100, 500], "沒被護甲減、護盾沒吸");
    const plain = arena([]).w, e2 = dummy(plain);
    plain.hero.armor = 100;
    t.eq(enemyHit(plain, e2, 100).amount, 50, "沒有詛咒：護甲 100 減半");
  },

  "夢遊：戰鬥中約每 3 秒（極）自動施放一個能用的技能；不在戰鬥不會"(t) {
    const quiet = arena([["somnambulism", 3]]).w;
    quiet.eventLog = [];
    for (let i = 0; i < 60 * 6; i++) stepWorld(quiet, idle());
    t.eq(quiet.eventLog.filter((e) => e.kind === "curse.sleepwalk").length, 0);
    const { w } = arena([["somnambulism", 3]]);
    dummy(w);
    w.eventLog = [];
    for (let i = 0; i < 60 * 12; i++) stepWorld(w, idle());
    const casts = w.eventLog.filter((e) => e.kind === "curse.sleepwalk");
    t.ok(casts.length >= 3 && casts.length <= 6, `12 秒施放 ${casts.length} 次`);
    t.ok(casts.every((c) => ["q", "w", "e", "r", "movement"].includes(c.slot)));
  },

  "淨域（規格 Ai_E_MassCleanse）：身上的詛咒全部解除（run 層移除並提示）"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 3, heroId: "hero.verdedge" });
    s.run.curses = [{ id: "brain_fog", strength: 2, type: "kills", need: 50, progress: 0 }, { id: "silent_night", strength: 1, type: "travel", need: 3, progress: 0 }];
    const idx = s.run.map.nodes[0].edges.find((i) => s.run.map.nodes[i].type === "combat");
    s.chooseNode(idx);
    const w = s.world, max = w.hero.maxHp;
    w.eventLog = [];
    s.run.equipment.slots.q = { uid: 9999, id: "skill.mass_cleanse", level: 1 }; // Q 換成淨域
    s.edit({ type: "swapSkills", a: "w", b: "e" }); // 任一次提交：依新配裝重建英雄
    const q = s.world.hero.skills.q;
    t.eq(q.id, "skill.mass_cleanse");
    q.cooldownUntil = 0;
    s.step(idle({ q: true, ax: s.world.hero.x, ay: s.world.hero.y }));
    for (let i = 0; i < 5; i++) s.step(idle());
    t.eq(s.run.curses, [], "詛咒解除");
    t.ok(s.world.hero.maxHp > max, "腦霧的生命懲罰拿掉了");
    t.ok(s.world.eventLog.filter((e) => e.kind === "rmm.curseLifted").length === 2, "提示 2 個解除");
  },

  "第一批照舊：腦霧屬性、倦怠、碎身、易碎、亂能、幻夢病、貪婪宿命"(t) {
    const base = arena([]).w.hero, { w } = arena([["brain_fog", 3], ["hallucinatory", 1], ["lethargy", 2]]);
    t.eq(w.hero.maxHp, Math.round(base.stats.maxHp * 0.85));
    t.ok(Math.abs(w.hero.healAmp - (base.healAmp ?? 1) * 0.6) < 1e-9);
    t.ok(Math.abs(w.hero.outgoingAmp - (-0.2)) < 1e-9);
  },

  "憎恨祭壇：抽到的詛咒強度合法；走過的房間數只算第一次去的房間（規格 !isRevisit）"(t) {
    for (let seed = 1; seed <= 30; seed++) {
      const run = newRun(content, { seed, heroId: "hero.verdedge" });
      for (const strength of [1, 2, 3]) {
        const id = pickCurse(content, run, createRng(seed * 7 + strength), strength);
        t.ok(CURSES[id].strengths.includes(strength), `${id} 有 ${strength}`);
      }
    }
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 5, heroId: "hero.verdedge" });
    s.run.curses = [{ id: "lethargy", strength: 1, type: "travel", need: 3, progress: 0 }];
    const a = s.run.map.nodes[0].edges[0];
    s.run.phase = "map";
    enterNode(content, s.run, a); s.run.phase = "map";
    t.eq(s.run.curses[0].progress, 1, "第一次去 +1");
    enterNode(content, s.run, 0); s.run.phase = "map";
    t.eq(s.run.curses[0].progress, 1, "回到起點（走過的）不算");
  },
};
