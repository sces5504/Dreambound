// 伊芮（Aurena，hero.iren，star.0064–0092）與綴頁（Bismuth，hero.leafstitch，star.0093–0118）的星座照規格補齊（2026-12-04）：
// 「Q、R 裝同一個記憶」的判定、彈性星改每一份技能、副矢只觸發攻擊效果、自鳴自動施放、越走越快、破碎重生、暮雨／落頁／燼環／開卷斬的星、
// 伊芮的迴響圈／迫脈／暖裂／銅芒的星、給友方的治療倍率、分光、敲竹槓的上限跨造訪。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage, heal } from "../src/sim/combat.js";
import { newRun, heroMaxHp } from "../src/run/run.js";
import { starsOnDismantle, dismantlePreview, starsOnBossKill } from "../src/run/star_effects.js";
import { applyWorldFlags } from "../src/run/run_events.js";
import { sameTravelerMemory, hasSameTravelerMemory, heroHeal } from "../src/sim/batches/heroes_more_common.js";
import { validateRun, createMemoryStorage } from "../src/run/save.js";
import { createSession } from "../src/run/session.js";
import { currentAttackSpeed } from "../src/sim/hero.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const full = (ids) => ids.map((id) => ({ id, level: content.get(id).params.values.length }));

/** 英雄（q／r 指定技能、帶星座）站在三隻敵人前 dist 格（敵人不打人）。 */
function arena(heroId, { q, r } = {}, stars = [], dist = 3, { starState = null } = {}) {
  const eq = newRun(content, { seed: 1, heroId }).equipment;
  if (q) eq.slots.q = { uid: 91, id: q, level: 1 };
  if (r) eq.slots.r = { uid: 92, id: r, level: 1 };
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 20, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }, { id: "enemy.buttonback" }, { id: "enemy.slatepincer" }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId, equipment: eq, hp: null, stars: full(stars), starState },
  });
  w.eventLog = [];
  for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 }));
  for (let i = 0; i < 90; i++) stepWorld(w, idle());
  pin(w, dist);
  return w;
}
function pin(w, d = 3) {
  const h = w.hero;
  w.entities.filter((e) => e.type === "enemy" && e.alive).forEach((e, i) => { e.x = h.x + (i - 1) * 1.2; e.y = h.y - d; e.spawning = false; e.action = null; e.hp = Math.max(e.hp, e.maxHp * 0.5); });
}
const foes = (w) => w.entities.filter((e) => e.type === "enemy" && e.alive);
/** 跑 n tick；press＝{ tick: { q: true, ... } }；敵人每 tick 固定住、不出招、不會死。 */
function run(w, n, press = {}, aim = null, input = {}) {
  for (let i = 0; i < n; i++) {
    const f = foes(w)[0];
    const a = aim ?? { ax: f?.x ?? w.hero.x, ay: f?.y ?? w.hero.y - 3 };
    stepWorld(w, idle({ ...a, ...input, ...(press[i] ?? {}) }));
    for (const e of foes(w)) { e.action = null; e.hp = Math.max(e.hp, e.maxHp * 0.5); }
  }
}
const fxOf = (w, skillId, phase) => w.eventLog.filter((e) => e.kind === "skill.fx" && e.skillId === skillId && (!phase || e.phase === phase));
const hitsOf = (w, slot) => w.eventLog.filter((e) => e.kind === "hit" && e.slot === slot && e.targetTeam === "enemy");

export default {
  // ───────────── 共用：同一個記憶裝兩格、彈性星改每一份 ─────────────

  "同一個角色記憶裝兩格：Q＝R 才算，通用記憶不算"(t) {
    t.ok(sameTravelerMemory(content, ["skill.ember_ring", null, null, "skill.ember_ring"]));
    t.ok(!sameTravelerMemory(content, ["skill.ember_ring", null, null, "skill.open_slash"]));
    const any = content.all("skill").find((d) => d.slot === "any").id;
    t.ok(!sameTravelerMemory(content, [any, any]), "通用記憶不算旅人記憶");
    const w = arena("hero.leafstitch", { q: "skill.ember_ring", r: "skill.ember_ring" });
    t.ok(hasSameTravelerMemory(w, w.hero), "英雄身上的版本");
  },

  "彈性星改每一份：Q＝R＝燼環時「緊環」兩格都縮小；只有一格時只改那一格"(t) {
    const two = arena("hero.leafstitch", { q: "skill.ember_ring", r: "skill.ember_ring" }, ["star.bis_tale_small"]).hero;
    t.ok(Math.abs(two.skills.q.params.outer - 5.5 * 0.65) < 1e-9 && Math.abs(two.skills.r.params.outer - 5.5 * 0.65) < 1e-9, `${two.skills.q.params.outer} / ${two.skills.r.params.outer}`);
    const one = arena("hero.leafstitch", { q: "skill.ember_ring", r: "skill.open_slash" }, ["star.bis_tale_small"]).hero;
    t.ok(Math.abs(one.skills.q.params.outer - 5.5 * 0.65) < 1e-9);
  },

  // ───────────── 綴頁 ─────────────

  "拆中悟：角色記憶算史詩倍率、沒有重複記憶 ×1.5；夢塵倍率跟記憶熔煉相乘"(t) {
    const r = newRun(content, { seed: 3, heroId: "hero.leafstitch", stars: full(["star.bis_dismantle_speed", "star.bis_skill_dust"]) });
    r.equipment.slots.q = { uid: 1, id: "skill.ember_ring", level: 1 };
    r.equipment.slots.r = { uid: 2, id: "skill.open_slash", level: 1 };
    const item = { kind: "skill", id: "skill.falling_pages", level: 1 };
    t.eq(dismantlePreview(content, r, item, 100), Math.round(100 * 0.65 * 1.35), "0.65 × 1.35（相乘）");
    starsOnDismantle(content, r, item, 100);
    const atk = r.stars.find((s) => s.id === "star.bis_dismantle_speed");
    t.ok(Math.abs(atk.stacks - 5 * 1.5 * 1.5) < 1e-9, `角色記憶 ×1.5、沒重複 ×1.5：${atk.stacks}`);
    r.equipment.slots.r = { uid: 3, id: "skill.ember_ring", level: 1 };
    starsOnDismantle(content, r, item, 100);
    t.ok(Math.abs(atk.stacks - 5 * 1.5 * 1.5 - 5 * 1.5) < 1e-9, `Q＝R 時沒有 ×1.5：${atk.stacks}`);
  },

  "副矢：只觸發攻擊效果不造成傷害；Q＝R 時最大生命 −15%（房內與 run 層一致）"(t) {
    const w = arena("hero.leafstitch", {}, ["star.bis_bonus_arrow"], 9); // 9 格：稜瞳不會自動普攻
    const h = w.hero, e = foes(w)[0];
    let effects = 0;
    h.hooks.onAttackEffect.push((ww, hh, tt, info) => { if (info.hit?.tags?.starArrow) effects++; });
    for (let i = 0; i < 40; i++) dealDamage(w, { source: h, target: e, base: 0.001, type: "true", tags: { basic: true, effect: 1 } });
    const before = e.hp, hitsOn = () => w.eventLog.filter((x) => x.kind === "hit" && x.targetId === e.id).length, hits0 = hitsOn();
    for (let i = 0; i < 40; i++) stepWorld(w, idle()); // 箭飛 9 格＝0.45 秒
    t.ok(effects > 15 && effects < 40, `75% 機率：${effects}/40`);
    t.eq(e.hp, before, "箭本身不扣血");
    t.eq(hitsOn(), hits0, "沒有命中事件");
    const base = newRun(content, { seed: 1, heroId: "hero.leafstitch", stars: full(["star.bis_bonus_arrow"]) });
    base.equipment.slots.q = { uid: 91, id: "skill.ember_ring", level: 1 };
    base.equipment.slots.r = { uid: 92, id: "skill.ember_ring", level: 1 };
    const dup = arena("hero.leafstitch", { q: "skill.ember_ring", r: "skill.ember_ring" }, ["star.bis_bonus_arrow"]).hero;
    const solo = arena("hero.leafstitch", { q: "skill.ember_ring", r: "skill.open_slash" }, ["star.bis_bonus_arrow"]).hero;
    t.ok(Math.abs(dup.maxHp - Math.round(solo.maxHp * 0.85)) <= 1, `${dup.maxHp} vs ${solo.maxHp}`);
    t.ok(Math.abs(heroMaxHp(content, base) - dup.maxHp) <= 1, `run 層 ${heroMaxHp(content, base)} 對 房內 ${dup.maxHp}`);
  },

  "自鳴：戰鬥中射程內有敵人時自動施放；沒裝星不會"(t) {
    const w = arena("hero.leafstitch", { q: "skill.open_slash" }, ["star.bis_haste_auto"]);
    run(w, 60);
    t.ok(hitsOf(w, "q").length > 0, "開卷斬自己放了");
    const n = arena("hero.leafstitch", { q: "skill.open_slash" });
    run(n, 60);
    t.eq(hitsOf(n, "q").length, 0, "沒裝星不放");
    t.eq(w.hero.skills.q.haste - n.hero.skills.q.haste, 20, "技能急速 +20");
  },

  "滿弦／定弦／急弦：蓄滿才多 3 發；1 級就多 4 發；沒蓄滿放出減最大冷卻的 40%"(t) {
    const drops = (stars, hold) => {
      const w = arena("hero.leafstitch", { q: "skill.dusk_rain" }, stars, 6);
      run(w, hold, { 0: { q: true } });
      if (w.hero.action?.kind === "charge") run(w, 2, { 0: { q: true } });
      const rel = fxOf(w, "skill.dusk_rain", "release")[0];
      return { n: rel?.count, w };
    };
    t.eq(drops([], 70).n, 4, "沒裝星蓄滿 4 發（1 級）");
    t.eq(drops(["star.bis_mind_full"], 70).n, 7, "滿弦：蓄滿 4＋3");
    t.eq(drops(["star.bis_mind_full"], 30).n, drops([], 30).n, "滿弦：沒蓄滿不加");
    t.eq(drops(["star.bis_mind_still"], 70).n, 8, "定弦：4＋4");
    const q = drops(["star.bis_mind_quick"], 20).w, n = drops([], 20).w;
    const left = (w) => w.hero.skills.q.cooldownUntil - w.tick;
    t.ok(Math.abs(left(n) - left(q) - Math.round(n.hero.skills.q.cooldownTotal * 0.4)) <= 1, `急弦：${left(n)} → ${left(q)}`);
    const f = drops(["star.bis_mind_quick"], 70).w, nf = drops([], 70).w;
    t.eq(left(f), left(nf), "急弦：蓄滿不減");
  },

  "百色魂：落頁每一頁擲一種元素（不再一律光）"(t) {
    const w = arena("hero.leafstitch", { q: "skill.falling_pages" }, ["star.bis_soul_elements"], 4);
    for (let k = 0; k < 4; k++) { run(w, 2, { 0: { q: true } }); run(w, 120); w.hero.skills.q.cooldownUntil = 0; }
    const els = new Set(hitsOf(w, "q").map((e) => e.element));
    t.ok(els.size >= 2 && [...els].every((x) => ["fire", "cold", "light", "dark"].includes(x)), [...els].join(","));
  },

  "疾魂：多射出「每秒普攻次數」頁；Q＝R 時冷卻 +2 秒"(t) {
    const pages = (stars) => {
      const w = arena("hero.leafstitch", { q: "skill.falling_pages" }, stars, 4);
      run(w, 2, { 0: { q: true } });
      run(w, 90);
      return { n: fxOf(w, "skill.falling_pages", "strike").length, w };
    };
    const a = pages(["star.bis_soul_speed"]), b = pages([]);
    const extra = Math.round(currentAttackSpeed(a.w, a.w.hero) / a.w.hero.skills.basic.params.cooldown);
    t.ok(extra >= 1, `每秒普攻 ${extra} 次`);
    t.eq(a.n, b.n + extra, `${b.n} → ${a.n}`);
    const dup = arena("hero.leafstitch", { q: "skill.falling_pages", r: "skill.falling_pages" }, ["star.bis_soul_speed"], 4);
    const solo = arena("hero.leafstitch", { q: "skill.falling_pages" }, ["star.bis_soul_speed"], 4);
    run(dup, 2, { 0: { q: true } });
    run(solo, 2, { 0: { q: true } });
    const k = solo.hero.skills.q.cooldownTotal / 420; // 7 秒的實際倍率（等級、急速）
    t.ok(Math.abs(dup.hero.skills.q.cooldownTotal - Math.round(540 * k)) <= 1, `Q＝R：冷卻 7＋2 秒 ${dup.hero.skills.q.cooldownTotal} / ${solo.hero.skills.q.cooldownTotal}`);
  },

  "長篇：燼環每命中一次延長 0.2 秒（最多 2 秒）；沒裝星固定 3 秒"(t) {
    const life = (stars) => {
      const w = arena("hero.leafstitch", { q: "skill.ember_ring" }, stars, 4.6);
      run(w, 2, { 0: { q: true } });
      return w.hero.skills.q.state.activeUntil - w.tick;
    };
    const base = life([]);
    const w = arena("hero.leafstitch", { q: "skill.ember_ring" }, ["star.bis_tale_extend"], 4.6);
    run(w, 2, { 0: { q: true } });
    const start = w.hero.skills.q.state.activeUntil;
    run(w, 200);
    const added = w.hero.skills.q.state.activeUntil - start;
    t.ok(added > 0 && added <= 120, `延長 ${added} tick（最多 120）`);
    t.ok(base > 170 && base <= 181, `沒裝星：${base}`);
    const lastHit = Math.max(...hitsOf(w, "q").map((e) => e.tick ?? 0));
    t.ok(hitsOf(w, "q").length > 15, `環在延長的時間內還在打：${hitsOf(w, "q").length} 下 ${lastHit}`);
  },

  "閃心：開卷斬最多打 2 個；迴避補回一格充能（不是全部補滿）、多的進度留給下一格"(t) {
    const w = arena("hero.leafstitch", { q: "skill.open_slash" }, ["star.bis_heart_reset"], 2);
    for (const e of foes(w)) { e.x = w.hero.x + (e.x - w.hero.x) * 0.4; }
    run(w, 30, { 0: { q: true } });
    const ids = new Set(hitsOf(w, "q").map((e) => e.targetId));
    t.ok(ids.size <= 2 && ids.size >= 1, `打到 ${ids.size} 個`);
    const sk = w.hero.skills.q;
    sk.charges = 0; sk.rechargeAt = w.tick + 100; sk.cooldownUntil = sk.rechargeAt;
    run(w, 2, { 0: { dodge: true } });
    t.eq(sk.charges, 1, "補回一格");
    t.ok(sk.rechargeAt > w.tick && sk.rechargeAt - w.tick <= 100, `下一格的進度保留：${sk.rechargeAt - w.tick}`);
  },

  "心盾：護盾＝傷害 30%，沒有重複記憶 ×2"(t) {
    const ratio = (picks) => {
      const w = arena("hero.leafstitch", picks, ["star.bis_heart_shield"], 2);
      const h = w.hero, e = foes(w)[0];
      h.shields = [];
      const r = dealDamage(w, { source: h, target: e, base: 100, type: "true", tags: { slot: "q" } });
      return h.shields.reduce((sum, x) => sum + x.amount, 0) / r.amount;
    };
    t.ok(Math.abs(ratio({ q: "skill.open_slash" }) - 0.6) < 1e-6, "沒重複：60%");
    t.ok(Math.abs(ratio({ q: "skill.open_slash", r: "skill.open_slash" }) - 0.3) < 1e-6, "Q＝R：30%");
  },

  "越走越快：移動 5 秒升到 +32.5%（沒有重複記憶）；停下 0.25 秒後 0.5 秒內歸零"(t) {
    const w = arena("hero.leafstitch", {}, ["star.bis_keep_moving"]);
    const bonus = () => w.hero.buffs.filter((b) => b.key === "starRampSpeed" && b.until > w.tick).reduce((s, b) => s + b.amount, 0);
    run(w, 150, {}, { ax: 0, ay: 0 }, { mx: 1 });
    t.ok(bonus() > 0.1 && bonus() < 0.2, `2.5 秒：${bonus()}`);
    run(w, 160, {}, { ax: 0, ay: 0 }, { mx: -1 });
    t.ok(Math.abs(bonus() - 0.325) < 1e-6, `5 秒後到頂：${bonus()}`);
    run(w, 14);
    t.ok(Math.abs(bonus() - 0.325) < 0.01, `停下 0.25 秒內不掉：${bonus()}`);
    run(w, 36);
    t.eq(bonus(), 0, "再 0.5 秒歸零");
  },

  "原地扭曲：迴避多 2 次充能，但不位移"(t) {
    const w = arena("hero.leafstitch", {}, ["star.bis_dodge_stay"]);
    const n = arena("hero.leafstitch", {});
    t.eq(w.hero.skills.movement.maxCharges - n.hero.skills.movement.maxCharges, 2);
    const x0 = w.hero.x, y0 = w.hero.y;
    run(w, 20, { 0: { dodge: true } }, { ax: x0 + 6, ay: y0 }); // 站著迴避：原本會朝游標衝最短 2 格
    t.ok(w.eventLog.some((e) => e.kind === "dodge"), "有迴避");
    t.ok(Math.hypot(w.hero.x - x0, w.hero.y - y0) < 0.05, `不位移：${Math.hypot(w.hero.x - x0, w.hero.y - y0).toFixed(3)}`);
    const n2 = arena("hero.leafstitch", {});
    const nx = n2.hero.x;
    run(n2, 20, { 0: { dodge: true } }, { ax: nx + 6, ay: n2.hero.y });
    t.ok(n2.hero.x - nx > 1.5, "沒裝星會衝出去");
  },

  "破碎重生：致命傷改為 25% 生命＋無敵 3 秒，摧毀一個記憶；整局一次"(t) {
    const w = arena("hero.leafstitch", { q: "skill.ember_ring", r: "skill.open_slash" }, ["star.bis_second_wind"]);
    const h = w.hero;
    h.hp = h.maxHp * 0.5; // 生命 80% 以上（含之後 0.7 秒）會先被「單次致命傷害保護」接住
    run(w, 50);
    dealDamage(w, { source: foes(w)[0], target: h, base: h.hp + 100, type: "true" });
    t.ok(h.alive && h.hp === Math.round(h.maxHp * 0.25), `生命 ${h.hp}/${h.maxHp}`);
    t.ok(h.invulnUntil - w.tick >= 179, "無敵 3 秒");
    const d = w.flags.destroySkills?.[0];
    t.ok(d && ["q", "r", "identity"].includes(d.slot), `摧毀 ${d?.slot}`);
    t.eq(h.starState["star.bis_second_wind"].used, true);
    // run 層：從配裝移除，存檔仍有效
    const r = newRun(content, { seed: 1, heroId: "hero.leafstitch" });
    r.equipment.slots.q = { uid: 91, id: "skill.ember_ring", level: 1 };
    r.equipment.slots.r = { uid: 92, id: "skill.open_slash", level: 1 };
    t.ok(applyWorldFlags(content, r, w), "run 有變");
    t.ok(d.slot === "identity" ? r.equipment.identity === null : r.equipment.slots[d.slot] === null, "記憶被摧毀");
    t.eq(validateRun(content, { ...r, equipment: { ...r.equipment, identity: null } }).length, 0, "沒有被動的存檔也有效");
    // 第二次：星已經用掉（state 跨房保留）
    const w2 = arena("hero.leafstitch", { q: "skill.ember_ring" }, ["star.bis_second_wind"], 3, { starState: { "star.bis_second_wind": { used: true } } });
    w2.hero.hp = w2.hero.maxHp * 0.5;
    run(w2, 50);
    dealDamage(w2, { source: foes(w2)[0], target: w2.hero, base: w2.hero.hp + 100, type: "true" });
    t.ok(!w2.hero.alive, "用過就不再救");
  },

  "破碎重生（session）：房內觸發 → 配裝少一個記憶、英雄重建後仍無敵、星的狀態寫回 run"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 16, heroId: "hero.leafstitch", stars: [{ id: "star.bis_second_wind", level: 3 }] });
    const m = s.run.map.nodes.find((n) => n.type === "combat" && s.run.map.nodes[0].edges.includes(n.index));
    s.chooseNode(m.index);
    const still = { mx: 0, my: 0, ax: 0, ay: 0 };
    for (let i = 0; i < 60; i++) s.step(still);
    s.world.hero.hp = s.world.hero.maxHp * 0.5;
    for (let i = 0; i < 50; i++) s.step(still);
    const count = () => Object.values(s.run.equipment.slots).filter(Boolean).length + (s.run.equipment.identity ? 1 : 0);
    const n0 = count();
    dealDamage(s.world, { source: null, target: s.world.hero, base: s.world.hero.hp + 50, type: "true" });
    s.step(still); s.step(still);
    const h = s.world.hero;
    t.eq(count(), n0 - 1, "少一個記憶");
    t.ok(h.alive && h.invulnUntil - s.world.tick > 170, "重建後仍然無敵");
    t.eq(s.run.starState["star.bis_second_wind"].used, true, "用過了（跨房保留）");
  },

  "破碎重生摧毀被動：英雄重建、存檔讀回、繼續打都正常"(t) {
    const storage = createMemoryStorage();
    const s = createSession({ content, storage });
    s.newRun({ seed: 16, heroId: "hero.leafstitch", stars: [{ id: "star.bis_second_wind", level: 3 }] });
    const m = s.run.map.nodes.find((n) => n.type === "combat" && s.run.map.nodes[0].edges.includes(n.index));
    s.chooseNode(m.index);
    const still = { mx: 0, my: 0, ax: 0, ay: 0 };
    for (let i = 0; i < 30; i++) s.step(still);
    const idSkill = s.world.hero.skills.identity;
    t.ok(idSkill, "一開始有被動");
    s.world.flags.destroySkills = [{ slot: "identity", uid: idSkill.uid ?? 0, id: idSkill.id, seat: 0 }];
    s.step(still);
    t.eq(s.run.equipment.identity, null, "配裝的被動被移除");
    t.ok(!s.world.hero.skills.identity, "重建後的英雄沒有被動");
    for (let i = 0; i < 300; i++) s.step({ ...still, basic: i % 20 === 0, q: i === 100 });
    t.ok(s.world.hero.alive, "沒有被動也能繼續打");
    s.dev({ type: "clear" }); // 戰鬥中不寫續玩存檔：清房時才存
    for (let i = 0; i < 30; i++) s.step(still);
    const s2 = createSession({ content, storage });
    const res = s2.continueRun();
    t.ok(res.ok, `存檔讀回 ${res.error ?? ""}`);
    for (let i = 0; i < 60; i++) s2.step(still);
    t.eq(s2.run.equipment.identity, null, "讀回的存檔也沒有被動");
  },

  "知識之書：Q＝R 時沒有 ×1.5"(t) {
    const amount = (dup) => {
      const r = newRun(content, { seed: 3, heroId: "hero.leafstitch", stars: full(["star.bis_knowledge"]) });
      r.equipment.slots.q = { uid: 1, id: "skill.ember_ring", level: 1 };
      r.equipment.slots.r = { uid: 2, id: dup ? "skill.ember_ring" : "skill.open_slash", level: 1 };
      return starsOnBossKill(content, r, 0).reduce((s, x) => s + x.amount, 0);
    };
    t.ok(amount(false) > amount(true), `${amount(false)} > ${amount(true)}`);
  },

  // ───────────── 伊芮 ─────────────

  "蓄印：3 秒蓄滿、4 秒自動放出，超過 90% 算滿"(t) {
    const w = arena("hero.iren", { r: "skill.echo_ring" }, ["star.aur_chain_charged"]);
    run(w, 2, { 0: { r: true } });
    run(w, 200);
    t.ok(w.hero.action?.echoCharge, "3.3 秒還在蓄");
    run(w, 2, { 0: { r: true } });
    const z = fxOf(w, "skill.echo_ring", "zone")[0]?.shape;
    t.ok(z && Math.abs(z.r - 5.5 * 1.25) < 1e-6, `放開時已蓄滿：${z?.r}`);
    const p = arena("hero.iren", { r: "skill.echo_ring" }, ["star.aur_chain_charged"]);
    run(p, 2, { 0: { r: true } });
    while ((p.hero.action?.t ?? 999) < 166) run(p, 1); // 蓄了 2.77 秒（> 90%）
    run(p, 2, { 0: { r: true } });
    t.ok(Math.abs(fxOf(p, "skill.echo_ring", "zone")[0]?.shape.r - 5.5 * 1.25) < 1e-6, `90% 以上算滿：${fxOf(p, "skill.echo_ring", "zone")[0]?.shape.r}`);
  },

  "點金印：每次打到敵人 0.8 金幣；斷鏈：迴響圈不再治療"(t) {
    const g = arena("hero.iren", { r: "skill.echo_ring" }, ["star.aur_chain_gold"]);
    run(g, 2, { 0: { r: true } });
    run(g, 380);
    const n = hitsOf(g, "r").length, gold = g.eventLog.filter((e) => e.kind === "gold.gain" && e.star).reduce((s, e) => s + e.amount, 0);
    t.ok(Math.abs(gold - Math.floor(n * 0.8 + 1e-9)) <= 1, `${n} 下 → ${gold} 金幣`);
    const c = arena("hero.iren", { r: "skill.echo_ring" }, ["star.aur_chain_cdr"]);
    c.hero.hp = c.hero.maxHp * 0.3;
    run(c, 2, { 0: { r: true } }, { ax: c.hero.x, ay: c.hero.y - 3 });
    run(c, 200, {}, { ax: c.hero.x, ay: c.hero.y - 3 });
    t.ok(!c.eventLog.some((e) => e.kind === "heal" && e.reason === "echoRing"), "沒有治療");
    const b = arena("hero.iren", { r: "skill.echo_ring" });
    b.hero.hp = b.hero.maxHp * 0.3;
    run(b, 2, { 0: { r: true } }, { ax: b.hero.x, ay: b.hero.y - 3 });
    run(b, 200, {}, { ax: b.hero.x, ay: b.hero.y - 3 });
    t.ok(b.eventLog.some((e) => e.kind === "heal" && e.reason === "echoRing"), "沒裝星有治療");
  },

  "斷鏈：迴響圈存續期間（終極充能鎖住）擊殺也照減充能需求的 15%"(t) {
    const w = arena("hero.iren", { r: "skill.echo_ring" }, ["star.aur_chain_cdr"]);
    const sk = w.hero.skills.r;
    run(w, 30, { 0: { r: true } });
    t.ok(sk.state.activeUntil > w.tick && sk.state.ultLockUntil > w.tick, "圈還在、充能鎖住");
    const left = sk.state.ultLeft, foe = foes(w)[0];
    for (const fn of sk.onSkillHit) fn(w, w.hero, foe, {}, { amount: 100, killed: true });
    t.ok(Math.abs(left - sk.state.ultLeft - sk.state.ultReq * 0.15) < 1e-6, `${left} → ${sk.state.ultLeft}（需求 ${sk.state.ultReq}）`);
  },

  "險論：迫脈強化門檻改 40%、強化治療 ×1.4"(t) {
    const h = arena("hero.iren", { r: "skill.pressing_pulse" }, ["star.aur_theory_low"]).hero;
    t.eq(h.skills.r.params.threshold, 0.4);
    t.ok(Math.abs(h.skills.r.params.healAp - 0.67 * 1.4) < 1e-9);
  },

  "閃金：一次迴避只免費一次暖裂"(t) {
    const w = arena("hero.iren", { q: "skill.warm_rift" }, ["star.aur_burst_dodge"]);
    run(w, 30, { 0: { dodge: true } });
    let hp = w.hero.hp;
    run(w, 20, { 0: { q: true } });
    t.eq(hp - w.hero.hp, 0, "第一次免費");
    hp = w.hero.hp;
    run(w, 20, { 0: { q: true } });
    t.ok(hp - w.hero.hp > 0, "第二次要付");
  },

  "碎金附咒：銅芒每一發只有第一個命中觸發攻擊效果；冷還原：不碰友方"(t) {
    const w = arena("hero.iren", { q: "skill.copper_glint" }, ["star.aur_reduce_effect"], 3);
    for (const [i, e] of foes(w).entries()) { e.x = w.hero.x; e.y = w.hero.y - 3 - i * 1.5; }
    let effects = 0;
    w.hero.hooks.onAttackEffect.push((ww, hh, tt, info) => { if (info.hit?.tags?.slot === "q") effects++; });
    run(w, 40, { 0: { q: true } }, { ax: w.hero.x, ay: w.hero.y - 10 });
    const hits = hitsOf(w, "q").length;
    t.ok(hits > 3, `穿透打到 ${hits} 下`);
    t.ok(effects >= 1 && effects <= 3, `攻擊效果 ${effects} 次（每發最多 1 次）`);
    const c = arena("hero.iren", { q: "skill.copper_glint" }, ["star.aur_reduce_cd"]);
    t.eq(c.hero.skills.q.params.star.noAllyHit, true);
  },

  "富礦：每房預設的夢塵石也有加成"(t) {
    const w = arena("hero.iren", {}, ["star.aur_stone_bonus"]);
    const stone = { type: "prop", kind: "dreamStone", team: "enemy", alive: false, x: w.hero.x, y: w.hero.y, dust: 10, gold: 0 };
    w.entities.push(stone);
    run(w, 3);
    t.ok(w.eventLog.some((e) => e.kind === "dust.gain" && e.amount === 7), "10 × 0.7");
  },

  "敲竹槓：同一位商人的上限記在星的狀態（再訪不重置）"(t) {
    const merchant = (starState) => {
      const w = createWorld({
        content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "merchant", depth: 1, encounter: { kind: "none", scale: { hp: 1, damage: 1 } },
        heroSetup: { heroId: "hero.iren", equipment: newRun(content, { seed: 1, heroId: "hero.iren" }).equipment, hp: null, stars: [{ id: "star.aur_merchant_hit", level: 1 }], starState },
      });
      const body = w.entities.find((e) => e.kind === "merchantBody");
      for (let i = 0; i < 15; i++) dealDamage(w, { source: w.hero, target: body, base: 10, type: "physical", tags: { basic: true } });
      return w;
    };
    const w1 = merchant(null);
    t.eq(w1.flags.runGold, 40, "第一次造訪：上限 40");
    const w2 = merchant(structuredClone(w1.hero.starState));
    t.eq(w2.flags.runGold ?? 0, 0, "再訪同一位商人：已經拿滿");
  },

  "危癒／以傷換癒：給友方的治療也放大，給自己的不重複算"(t) {
    const w = arena("hero.iren", {}, ["star.aur_heal_risk"]);
    const h = w.hero;
    const pet = { type: "summon", team: h.team, alive: true, x: h.x + 1, y: h.y, r: 0.5, hp: 10, maxHp: 1000, statuses: {}, shields: [] };
    w.entities.push(pet);
    heroHeal(w, h, pet, 100, "test");
    t.ok(Math.abs(pet.hp - (10 + 130)) < 1e-6, `友方 +30%：${pet.hp}`);
    h.hp = 10;
    heroHeal(w, h, h, 100, "test");
    t.ok(Math.abs(h.hp - (10 + 130)) < 1e-6, `自己只算受治療 +30%：${h.hp}`);
  },

  "分光：7 格內、滿血的友方也可以、溢補也算"(t) {
    const w = arena("hero.iren", {}, ["star.aur_share_heal"]);
    const h = w.hero;
    const pet = { type: "summon", team: h.team, alive: true, x: h.x + 6.5, y: h.y, r: 0.5, hp: 50, maxHp: 100, statuses: {}, shields: [] };
    w.entities.push(pet);
    h.hp = h.maxHp; // 滿血：溢補也分
    heal(w, h, 50, "test");
    t.ok(Math.abs(pet.hp - (50 + 50 * 0.4)) < 1e-6, `溢補分出 40%：${pet.hp}`);
    pet.x = h.x + 8;
    heal(w, h, 50, "test");
    t.ok(Math.abs(pet.hp - 70) < 1e-6, "8 格外不分");
    t.eq(content.get("star.aur_hurt_speed").params.duration, 1.5, "驚走 1.5 秒");
  },
};
