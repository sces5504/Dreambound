// 寒鑄（Cetus，star.cet_*）與鉚影（Husk，star.husk_*）星座照規格補充包（star_spec_supplement 2026-12-04）修正後的行為：
// 每顆有改的星一個（或一組）測試；沒裝星時同一個技能維持原樣的部分也順便檢查。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld, ticks } from "../src/sim/world.js";
import { dealDamage, addShield } from "../src/sim/combat.js";
import { slowFactor } from "../src/sim/statuses.js";
import { currentAttackSpeed, currentMoveSpeed } from "../src/sim/hero.js";
import { heroShield } from "../src/sim/batches/heroes_more_common.js";
import { newRun, enterNode, heroMaxHp, LOOT_RARITY } from "../src/run/run.js";
import { shopPriceMultiplier } from "../src/run/star_effects.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const full = (ids) => ids.map((id) => ({ id, level: content.get(id).params.values.length }));

/** 英雄（q／r 指定技能、帶星座）站在三隻敵人前 dist 格（敵人不動、不打人；生命很多）。 */
function arena(heroId, { q, r } = {}, stars = [], dist = 3, setup = {}) {
  const eq = newRun(content, { seed: 1, heroId }).equipment;
  if (q) eq.slots.q = { uid: 91, id: q, level: 1 };
  if (r) eq.slots.r = { uid: 92, id: r, level: 1 };
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 20, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }, { id: "enemy.buttonback" }, { id: "enemy.slatepincer" }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId, equipment: eq, hp: null, stars: full(stars), ...setup },
  });
  w.eventLog = [];
  for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 }));
  for (let i = 0; i < 90; i++) stepWorld(w, idle());
  pin(w, dist);
  return w;
}
function pin(w, d = 3) {
  const h = w.hero;
  foes(w).forEach((e, i) => { e.x = h.x + (i - 1) * 1.2; e.y = h.y - d; e.spawning = false; e.action = null; e.hp = Math.max(e.hp, e.maxHp * 0.5); });
}
const foes = (w) => w.entities.filter((e) => e.type === "enemy" && e.alive);
const foe = (w) => foes(w)[0];
/** 跑 n tick；press＝{ tick: { q: true, ... } }；敵人每 tick 停住、補血。 */
function run(w, n, press = {}, aim = null, keepAlive = true) {
  for (let i = 0; i < n; i++) {
    const a = aim ?? { ax: foe(w)?.x ?? w.hero.x, ay: foe(w)?.y ?? w.hero.y - 3 };
    stepWorld(w, idle({ ...a, ...(press[i] ?? {}) }));
    for (const e of foes(w)) { e.action = null; if (keepAlive) e.hp = Math.max(e.hp, e.maxHp * 0.5); }
  }
}
const hitEvents = (w, f = () => true) => w.eventLog.filter((e) => e.kind === "hit" && f(e));
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

export default {
  // ---------------------------------------------------------------- 寒鑄
  "厚積：攻擊力與法力跟著額外生命即時重算（不是套星當下的快照）"(t) {
    const w = arena("hero.rimeforge", {}, ["star.cet_hp_power"]);
    const h = w.hero, base = { ad: h.stats.attackDamage, ap: h.stats.abilityPower };
    h.stats.maxHp += 200; h.maxHp += 200; // 例：房內拿到 +200 最大生命
    run(w, 20);
    t.ok(near(h.stats.attackDamage - base.ad, 200 * 0.02, 1e-6), `攻擊力 +${(h.stats.attackDamage - base.ad).toFixed(3)}`);
    t.ok(near(h.stats.abilityPower - base.ap, 200 * 0.02, 1e-6), `法力 +${(h.stats.abilityPower - base.ap).toFixed(3)}`);
  },

  "寒識：被動「霜脈」（寒冷）也算進寒冷記憶數"(t) {
    const noStar = arena("hero.rimeforge", { q: "skill.frost_dome" }).hero.stats.abilityPower;
    const h = arena("hero.rimeforge", { q: "skill.frost_dome" }, ["star.cet_cold_mind"]).hero;
    t.eq(h.skills.identity.def.id, "skill.frost_vein");
    const coldActive = ["q", "w", "e", "r"].filter((s) => h.skills[s] && Object.values(h.skills[s].params.dmg ?? {}).some((d) => d?.element === "cold")).length;
    t.ok(near(h.stats.abilityPower - noStar, 7 + 2.5 * (coldActive + 1), 1e-6), `法力 +${h.stats.abilityPower - noStar}（主動寒冷 ${coldActive} 個＋被動）`);
  },

  "愈挫愈堅：層數共用一個 5 秒到期（零星受傷也能疊到上限）；持續傷害也算；5 秒沒受傷全清"(t) {
    const w = arena("hero.rimeforge", {}, ["star.cet_hurt_power"]);
    const h = w.hero, base = h.stats.abilityPower;
    for (const e of foes(w)) dealDamage(w, { source: h, target: e, base: 1e9, type: "true" }); // 清掉敵人（牠們的攻擊最少也有 1 點傷害）
    for (let i = 0; i < 8; i++) { dealDamage(w, { source: null, target: h, base: 1, type: "true", tags: i % 2 ? { dot: true } : {} }); h.hp = h.maxHp; run(w, 120); } // 非怪物來源也算
    t.eq(Math.round(h.stats.abilityPower - base), 8, "每 2 秒受傷一次，8 次 → 8 層");
    run(w, ticks(5.2));
    t.eq(Math.round(h.stats.abilityPower - base), 0, "5 秒沒受傷 → 全清");
  },

  "退散：被霜擋打中的敵人 3 秒內被別的方式殺死，霜擋冷卻 −0.7 秒"(t) {
    const w = arena("hero.rimeforge", { r: "skill.frost_guard" }, ["star.cet_guard_kill"], 2);
    const sk = w.hero.skills.r;
    run(w, 2, { 0: { r: true } });
    run(w, 30, { 25: { r: true } });
    const victim = foes(w).find((e) => hitEvents(w, (x) => x.targetId === e.id && x.slot === "r").length);
    t.ok(victim, "霜擋打中了敵人");
    const before = sk.cooldownUntil;
    run(w, 60);
    dealDamage(w, { source: w.hero, target: victim, base: 1e7, type: "true" }); // 普通的一下打死（不是霜擋）
    run(w, 10, {}, null, false);
    t.eq(before - sk.cooldownUntil, ticks(0.7), "冷卻少 0.7 秒");
  },

  "衝陣：霜擋蓄力期間移速 +30%，放出就沒有"(t) {
    const w = arena("hero.rimeforge", { r: "skill.frost_guard" }, ["star.cet_guard_run"]);
    const h = w.hero, base = currentMoveSpeed(w, h);
    run(w, 5, { 0: { r: true } });
    t.ok(near(currentMoveSpeed(w, h) / base, 1.3, 1e-6), `蓄力中 ×${(currentMoveSpeed(w, h) / base).toFixed(3)}`);
    run(w, 2, { 0: { r: true } });
    t.ok(near(currentMoveSpeed(w, h), base, 1e-6), "放出後恢復");
  },

  "雷鳴回響：雷擊用命中前的公式傷害 × 0.4（不吃暴擊），同一下打中的依序 0.05 秒"(t) {
    const w = arena("hero.rimeforge", { r: "skill.frost_guard" }, ["star.cet_guard_echo"], 2);
    run(w, 2, { 0: { r: true } });
    run(w, 160, { 70: { r: true } });
    const echoes = hitEvents(w, (e) => e.element === "light" && e.sourceId === w.hero.id && !e.slot);
    t.ok(echoes.length >= 2, `雷擊 ${echoes.length} 次`);
    const evTicks = w.eventLog.filter((e) => e.kind === "hit" && e.element === "light" && !e.slot).map((e) => e.tick);
    t.ok(evTicks.length < 2 || evTicks[1] - evTicks[0] === ticks(0.05), `間隔 ${evTicks[1] - evTicks[0]} tick`);
  },

  "急鍛：蓄力速度 ×1.4（4/1.4 秒蓄滿，最大放大不變）"(t) {
    const w = arena("hero.rimeforge", { q: "skill.forge_throw" }, ["star.cet_throw_fast"]);
    const sk = w.hero.skills.q;
    t.ok(near(sk.params.chargeSpeed, 1.4), `chargeSpeed ${sk.params.chargeSpeed}`);
    t.eq(sk.params.chargeMax, 4, "最長蓄力不變");
    run(w, 2, { 0: { q: true } });
    t.eq(w.hero.action.max, ticks(4 / 1.4));
  },

  "寒焰鍛：半徑 3.75，寒氣傷害隨蓄力變大、觸發係數 1"(t) {
    const w = arena("hero.rimeforge", { q: "skill.forge_throw" }, ["star.cet_throw_aura"], 3);
    run(w, 2, { 0: { q: true } });
    run(w, 200);
    const aura = hitEvents(w, (e) => e.element === "cold" && e.targetTeam === "enemy" && !e.slot).map((e) => e.amount);
    t.ok(aura.length >= 3, `寒氣 ${aura.length} 次`);
    t.ok(aura.at(-1) > aura[0] * 1.5, `越蓄越痛：${aura[0]} → ${aura.at(-1)}`);
    t.eq(content.get("star.cet_throw_aura").params.radius, 3.75);
  },

  "寒噬：站在霜穹裡不給盾、改成寒冷自傷；站在外面不受傷"(t) {
    const hurt = (inside) => {
      const w = arena("hero.rimeforge", { q: "skill.frost_dome" }, ["star.cet_dome_power"], 5);
      const h = w.hero;
      const at = inside ? { ax: h.x, ay: h.y } : { ax: h.x + 8, ay: h.y };
      h.armor = 0;
      run(w, 2, { 0: { q: true } }, at);
      run(w, 220, {}, at);
      return { self: hitEvents(w, (e) => e.targetId === h.id && e.element === "cold").length, shields: h.shields.length };
    };
    const inside = hurt(true), outside = hurt(false);
    t.ok(inside.self >= 6, `在裡面：自傷 ${inside.self} 次（含爆炸）`);
    t.eq(inside.shields, 0, "沒有護盾");
    t.eq(outside.self, 0, "在外面不受傷");
  },

  "長冬：戰鬥中一直存在、再施放取代舊的（不爆炸）；戰鬥結束才收尾爆炸"(t) {
    const w = arena("hero.rimeforge", { q: "skill.frost_dome" }, ["star.cet_dome_infinite"], 4);
    const sk = w.hero.skills.q, h = w.hero;
    run(w, 2, { 0: { q: true } }, { ax: h.x, ay: h.y - 4 });
    run(w, ticks(6));
    const zones = () => w.eventLog.filter((e) => e.kind === "skill.fx" && e.skillId === "skill.frost_dome" && e.phase === "zone");
    const z6 = zones().filter((e) => e.tick > w.tick - 60).length;
    t.ok(z6 > 0, "6 秒後還在（原本 3 秒就結束）");
    const r = zones().at(-1).shape.r;
    t.ok(near(r, sk.params.radius * sk.params.growTo, 1e-6), `長到 1.5 倍就停：${r}`);
    const strikes = () => w.eventLog.filter((e) => e.kind === "skill.fx" && e.skillId === "skill.frost_dome" && e.phase === "strike" && e.shape?.r > 1).length;
    t.eq(strikes(), 0, "戰鬥中不爆炸");
    sk.cooldownUntil = 0;
    run(w, 2, { 0: { q: true } }, { ax: h.x + 3, ay: h.y });
    run(w, 30);
    t.eq(strikes(), 0, "再施放：舊的直接消失、不爆炸");
    t.eq(sk.state.domeGen, 2);
    for (const e of foes(w)) dealDamage(w, { source: h, target: e, base: 1e8, type: "true" });
    run(w, 60, {}, { ax: h.x, ay: h.y }, false);
    t.eq(strikes(), 0, "原本的 30 拍還沒跳完：繼續");
    run(w, 150, {}, { ax: h.x, ay: h.y }, false);
    t.eq(strikes(), 1, "跳完 30 拍 → 收尾爆炸一次");
  },

  "挨揍有理：每 0.1 秒最多一次、最大冷卻 × 4%；冰拳是終極技時再 ×0.3"(t) {
    const w = arena("hero.rimeforge", { r: "skill.ice_fist" }, ["star.cet_fist_hurt"]);
    const sk = w.hero.skills.r, h = w.hero, src = foe(w);
    sk.cooldownTotal = 600; sk.cooldownUntil = w.tick + 600;
    const before = sk.cooldownUntil;
    dealDamage(w, { source: src, target: h, base: 1, type: "true" });
    dealDamage(w, { source: null, target: h, base: 1, type: "true", tags: { self: true } }); // 同一 tick 第二下：被節流
    t.eq(before - sk.cooldownUntil, 24, "600 × 0.04 = 24 tick（只算一次）");
    const charged = (stars) => { // 受傷本身也會充能：跟沒裝「挨揍有理」的比
      const ult = arena("hero.rimeforge", { r: "skill.ice_fist" }, stars);
      const u = ult.hero.skills.r;
      t.ok(u.ultimate, "拳意終章：終極技");
      u.state.ultReq = 50; u.state.ultLeft = 40; u.cooldownUntil = ult.tick + 9999;
      dealDamage(ult, { source: foe(ult), target: ult.hero, base: 1, type: "true" });
      return 40 - u.state.ultLeft;
    };
    const gain = charged(["star.cet_fist_hurt", "star.cet_fist_ult"]) - charged(["star.cet_fist_ult"]);
    t.ok(near(gain, 50 * 0.04 * 0.3, 0.02), `終極充能 +${gain.toFixed(3)}（需求 50 × 1.2%）`);
  },

  "拳意終章：架式期間不可阻擋；冰拳每命中 +0.3 秒（剩餘時間最多回到 7 秒），擊殺 +1.5 秒"(t) {
    const w = arena("hero.rimeforge", { r: "skill.ice_fist" }, ["star.cet_fist_ult"], 1.5);
    const sk = w.hero.skills.r, h = w.hero;
    sk.state.ultLeft = 0; sk.cooldownUntil = 0;
    run(w, 2, { 0: { r: true } });
    t.ok(sk.state.activeUntil > w.tick, "架式開始");
    t.ok(h.unstoppable, "不可阻擋");
    run(w, 120); // 先過 2 秒，剩 5 秒
    const left0 = sk.state.activeUntil - w.tick;
    run(w, 40, { 0: { attack: true } });
    const gained = sk.state.activeUntil - w.tick - (left0 - 40);
    t.ok(gained >= ticks(0.3) - 1, `命中後延長 ${gained} tick`);
    t.ok(sk.state.activeUntil - w.tick <= ticks(7), "剩餘時間不超過 7 秒");
    t.eq(h.basicOverride?.until, sk.state.activeUntil, "冰拳普攻跟著延長");
    run(w, sk.state.activeUntil - w.tick + 2);
    t.ok(!h.unstoppable, "架式結束：不可阻擋解除");
    t.eq(content.get("star.cet_fist_ult").params.values[0], 50, "需求維持 50（使用者調整）");
  },

  "連拳：拳衝不再推開敵人（沒裝星時會推）"(t) {
    const moved = (stars) => {
      const w = arena("hero.rimeforge", { r: "skill.ice_fist" }, stars, 2);
      const e = foe(w);
      let pushed = false;
      run(w, 2, { 0: { r: true } });
      pin(w, 4); // 拳衝有 0.075 秒的起手空檔：敵人要在 4 格外才撞得到
      const aim = { ax: w.hero.x, ay: w.hero.y - 4 };
      for (let i = 0; i < 30; i++) { run(w, 1, { 0: { r: i === 0 } }, aim); if (e.knock) pushed = true; }
      return pushed;
    };
    t.ok(moved([]), "沒裝星：被推開");
    t.ok(!moved(["star.cet_fist_recast"]), "裝星：不推");
  },

  "寒客：寒冷精華 −60%、火焰精華 +100%（精華沒有 params.element 也認得）"(t) {
    const run0 = newRun(content, { seed: 3, heroId: "hero.rimeforge", stars: full(["star.cet_cold_discount"]) });
    const bySrc = (ref) => content.all("essence").find((d) => d.sourceRef === ref);
    const cold = bySrc("essence.0070"), fire = bySrc("essence.0002");
    t.ok(cold && fire, "找得到精華");
    t.ok(near(shopPriceMultiplier(content, run0, { id: cold.id }, 1), 0.4), "寒冷精華 ×0.4");
    t.ok(near(shopPriceMultiplier(content, run0, { id: fire.id }, 1), 2), "火焰精華 ×2");
  },

  "霜禮：進區域抽一個隨機稀有度的寒冷記憶，下一個房間掉在出生點旁（不是塞進手上）"(t) {
    const r = newRun(content, { seed: 7, heroId: "hero.rimeforge", stars: full(["star.cet_cold_gift"]) });
    t.eq(r.held, null, "手上沒有");
    const pending = r.starState?.["star.cet_cold_gift"]?.pending;
    t.ok(pending && pending.level === 3, `記下 ${JSON.stringify(pending)}`);
    const def = content.get(pending.id);
    t.ok(Object.values(def.params.dmg ?? {}).some((d) => d?.element === "cold") && def.slot === "any", "寒冷的通用記憶");
    t.ok(LOOT_RARITY.skill.normal.rare > 0, "用一般掉落的稀有度表");
    const node = r.map.nodes[r.currentNode].edges[0];
    enterNode(content, r, node);
    const item = (r.items[node] ?? []).find((i) => i.id === pending.id);
    t.ok(item && item.level === 3, "掉在地上");
    t.eq(r.starState["star.cet_cold_gift"].pending, undefined, "只掉一次");
  },

  "王之殘夢：小頭目也給夢塵"(t) {
    const w = arena("hero.rimeforge", {}, ["star.cet_boss_dust"]);
    const e = foe(w);
    e.miniBoss = true;
    dealDamage(w, { source: w.hero, target: e, base: 1e8, type: "true" });
    t.ok(w.eventLog.some((x) => x.kind === "dust.gain" && x.amount === 60), "+60 夢塵");
  },

  "寒中自在：身上的寒冷不再減移速與攻速（沒裝星時會）"(t) {
    const chilled = (stars) => {
      const w = arena("hero.rimeforge", {}, stars);
      const h = w.hero;
      const ms = currentMoveSpeed(w, h), as = currentAttackSpeed(w, h);
      h.statuses.el_cold = { stacks: 1, until: w.tick + 9999 };
      return { k: slowFactor(h), as: currentAttackSpeed(w, h) / as, ms: currentMoveSpeed(w, h) / ms };
    };
    t.ok(chilled([]).k < 1, "沒裝星：被減速");
    const s = chilled(["star.cet_frost_resist"]);
    t.eq(s.k, 1, "裝星：不減移速");
    t.eq(s.as, 1, "裝星：不減攻速");
  },

  "汲寒：不觸發命中效果的魔法傷害（連鎖、持續）也回血"(t) {
    const w = arena("hero.rimeforge", {}, ["star.cet_ap_leech"]);
    const h = w.hero;
    h.hp = h.maxHp / 2;
    const hp0 = h.hp;
    const r = dealDamage(w, { source: h, target: foe(w), base: 500, type: "magic", procs: false, tags: { dot: true } });
    t.ok(near(h.hp - hp0, r.amount * 0.014, 1e-6), `回 ${(h.hp - hp0).toFixed(2)}`);
  },

  "厚盾：給隊友的護盾 +20%（給自己的照舊 +20%）"(t) {
    const w = arena("hero.rimeforge", {}, ["star.cet_shield_amp"]);
    const h = w.hero;
    t.ok(near(h.shieldDealtAmp, 1.2), "shieldDealtAmp 1.2");
    const mate = { id: 999, type: "hero", alive: true, shields: [], hp: 10, maxHp: 10 };
    heroShield(w, h, mate, 100, 3);
    t.ok(near(mate.shields[0].amount, 120), `隊友拿到 ${mate.shields[0].amount}`);
    addShield(w, h, 100, 3);
    t.ok(near(h.shields.at(-1).amount, 120), "自己拿到 120");
  },

  "鍛甲：給隊友護盾時，隊友護甲 +20、3 秒"(t) {
    const w = arena("hero.rimeforge", {}, ["star.cet_shield_armor"]);
    const mate = { id: 998, type: "hero", alive: true, shields: [], hp: 10, maxHp: 10, armor: 5, stats: { armor: 5, maxHp: 10 } };
    heroShield(w, w.hero, mate, 50, 3);
    t.eq(mate.armor, 25);
    run(w, ticks(3) + 2);
    t.eq(mate.armor, 5, "3 秒後還原");
  },

  "漸壯：1 級不加、之後每級 +20（規格 (等級−1)×20）"(t) {
    const r = newRun(content, { seed: 3, heroId: "hero.rimeforge" });
    const base = heroMaxHp(content, r);
    const s = newRun(content, { seed: 3, heroId: "hero.rimeforge", stars: full(["star.cet_scaling_hp"]) });
    t.eq(heroMaxHp(content, s), base, "1 級：+0");
  },

  // ---------------------------------------------------------------- 鉚影
  "斬殘：生命剛好 35% 也算，並視為暴擊"(t) {
    const w = arena("hero.rivetshade", {}, ["star.husk_execute"]);
    const e = foe(w);
    e.hp = e.maxHp * 0.35; e.armor = 0;
    const r = dealDamage(w, { source: w.hero, target: e, base: 100, type: "physical" });
    t.ok(r.crit, "視為暴擊");
    t.eq(r.amount, 124);
  },

  "裂傷：只有普攻暴擊那一刀觸發，5 次、1.5 秒內，算進溢出、沿用傷害類型"(t) {
    const w = arena("hero.rivetshade", {}, ["star.husk_crit_dot"]);
    const h = w.hero, e = foe(w);
    e.armor = 0;
    dealDamage(w, { source: h, target: e, base: 100, type: "physical", forceCrit: true, tags: { slot: "q", skill: "x" } }); // 技能暴擊：不觸發
    run(w, 100);
    t.eq(hitEvents(w, (x) => x.dot && x.targetId === e.id).length, 0, "技能暴擊不觸發");
    const r = dealDamage(w, { source: h, target: e, base: 100, type: "physical", forceCrit: true, tags: { basic: true, heavy: true } });
    run(w, 100);
    const dots = hitEvents(w, (x) => x.dot && x.targetId === e.id);
    t.eq(dots.length, 5, "5 次");
    t.ok(dots.every((x) => x.dmgType === "physical"), "物理");
    t.ok(near(dots.reduce((s, x) => s + x.amount, 0), r.amount * 0.3, 3), `合計約 ${r.amount * 0.3}`);
  },

  "墨刃：普攻變成暗屬性（套到目標上的元素也是暗）"(t) {
    const w = arena("hero.rivetshade", {}, ["star.husk_dark_blade"]);
    const r = dealDamage(w, { source: w.hero, target: foe(w), base: 10, type: "physical", tags: { basic: true } });
    t.eq(r.element, "dark");
    t.ok(foe(w).statuses.el_dark, "目標帶暗層");
  },

  "影步：墨釘（規格 Mobility）也縮冷卻"(t) {
    const base = arena("hero.rivetshade", { q: "skill.ink_nail" }).hero.skills.q.params.cooldown;
    const cut = arena("hero.rivetshade", { q: "skill.ink_nail" }, ["star.husk_dash_haste"]).hero.skills.q.params.cooldown;
    t.ok(near(cut, base * 0.7), `${base} → ${cut}`);
  },

  "百鍊：30 級也只算 4 段（5、10、15、20）"(t) {
    const w = arena("hero.rivetshade", {}, ["star.husk_scaling"], 3, { level: 30 });
    const b = arena("hero.rivetshade", {}, [], 3, { level: 30 });
    const ad = (x) => x.hero.stats.attackDamage - (x.hero.edgeMomentumAd ?? 0); // 扣掉鋒勢把超額攻速轉成的攻擊力
    t.ok(near(ad(w) - ad(b), 12, 1e-6), `攻擊力 +${ad(w) - ad(b)}`);
    t.ok(near(w.hero.stats.attackSpeed - b.hero.stats.attackSpeed, 0.24, 1e-9), "攻擊速度 +24%");
  },

  "戰意不止：架式期間普攻命中一次 +0.2 秒（不設上限），並為其他終極技充能"(t) {
    const w = arena("hero.rivetshade", { r: "skill.tide_stance" }, ["star.husk_stance_extend"], 2);
    const sk = w.hero.skills.r, h = w.hero;
    sk.state.ultLeft = 0; sk.cooldownUntil = 0;
    run(w, 2, { 0: { r: true } });
    const until0 = sk.state.activeUntil;
    dealDamage(w, { source: h, target: foe(w), base: 1, type: "physical", tags: { basic: true } });
    t.eq(sk.state.activeUntil - until0, ticks(0.2));
    for (let i = 0; i < 30; i++) dealDamage(w, { source: h, target: foe(w), base: 1, type: "physical", tags: { basic: true } });
    t.ok(sk.state.activeUntil - w.tick > ticks(10), "超過原本的 10 秒");
  },

  "影舞架式：架式期間迴避 +2 充能、冷卻 ×1/1.3；擊敗首領（含小頭目）後急速 +12 並跨房保留"(t) {
    const w = arena("hero.rivetshade", { r: "skill.tide_stance" }, ["star.husk_stance_dodge"], 2);
    const sk = w.hero.skills.r, h = w.hero, mv = h.skills.movement;
    const charges = mv.maxCharges, recharge = mv.params.rechargeTime;
    sk.state.ultLeft = 0; sk.cooldownUntil = 0;
    run(w, 3, { 0: { r: true } });
    t.eq(mv.maxCharges, charges + 2, "+2 充能");
    t.eq(mv.charges, charges + 2, "補滿");
    t.ok(near(mv.params.rechargeTime, recharge / 1.3, 1e-9), "冷卻 ÷1.3");
    t.ok(near(sk.params.waveSpeed, content.get("skill.tide_stance").params.waveSpeed * 0.35, 1e-9), "暗潮波速度 ×0.35");
    t.eq(sk.params.waveOffset, 0);
    const e = foe(w); e.miniBoss = true;
    dealDamage(w, { source: h, target: e, base: 1e9, type: "true" });
    t.eq(h.starState["star.husk_stance_dodge"].bossKills, 1, "記下 1 次");
    run(w, sk.state.activeUntil - w.tick + 3);
    t.eq(mv.maxCharges, charges, "架式結束還原充能");
    t.ok(near(mv.params.rechargeTime, recharge, 1e-9), "還原冷卻");
    // 下一個房間：帶著 1 次擊殺 → 急速 30+12
    const w2 = arena("hero.rivetshade", { r: "skill.tide_stance" }, ["star.husk_stance_dodge"], 2, { starState: { "star.husk_stance_dodge": { bossKills: 1 } } });
    const s2 = w2.hero.skills.r; s2.state.ultLeft = 0; s2.cooldownUntil = 0;
    run(w2, 3, { 0: { r: true } });
    t.ok(near(w2.hero.skills.movement.params.rechargeTime, recharge / 1.42, 1e-9), "冷卻 ÷1.42");
  },

  "影散疾攻：潛行提早結束（施放技能）也馬上得到攻速"(t) {
    const w = arena("hero.rivetshade", { r: "skill.mist_veil" }, ["star.husk_veil_haste"], 6);
    const h = w.hero;
    run(w, 2, { 0: { r: true } }, { ax: h.x, ay: h.y + 3 });
    t.ok(h.stealthUntil > w.tick, "潛行中");
    w.hero.skills.r.state.stealthUntil = w.tick; // 讓潛行立刻結束（模擬提早顯形）
    run(w, 2);
    const b = h.buffs.find((x) => x.key === "mistVeilStar");
    t.ok(b && near(b.amount, 0.2) && b.until - w.tick > ticks(2.9), "結束就有攻速 +20%、3 秒");
  },

  "霧中療傷：第一次馬上回；潛行提早結束就停；用過清空紀錄"(t) {
    const w = arena("hero.rivetshade", { r: "skill.mist_veil" }, ["star.husk_veil_mend"], 6);
    const h = w.hero;
    dealDamage(w, { source: null, target: h, base: 120, type: "true", tags: { self: true } }); // 非怪物來源也算
    const hp0 = h.hp;
    run(w, 1, { 0: { r: true } }, { ax: h.x, ay: h.y + 3 });
    t.ok(h.hp > hp0, "施放當下就回");
    const hp1 = h.hp;
    h.skills.r.state.stealthUntil = w.tick + 1; // 下一 tick 潛行結束
    run(w, 120);
    t.ok(h.hp - hp1 < 120 / 12 * 2, `提早結束後幾乎不再回（+${(h.hp - hp1).toFixed(1)}）`);
  },

  "噬印：墨釘完全落空 → 失去最大生命 30%（無視護盾）"(t) {
    const w = arena("hero.rivetshade", { q: "skill.ink_nail" }, ["star.husk_mark_heal"], 4);
    const h = w.hero;
    addShield(w, h, 9999, 30);
    const hp0 = h.hp;
    run(w, 60, { 0: { q: true } }, { ax: h.x, ay: h.y + 8 }); // 往背後射
    t.eq(Math.round(hp0 - h.hp), Math.round(h.maxHp * 0.3));
    t.ok(h.shields[0].amount > 9000, "護盾沒被扣");
  },

  "印步：對標記中的敵人的暗屬性傷害 +25% 並暴擊；觸發攻擊效果時迴避冷卻 −1 秒"(t) {
    const w = arena("hero.rivetshade", { q: "skill.ink_nail" }, ["star.husk_mark_dodge", "star.husk_dark_blade"], 4);
    const h = w.hero, sk = h.skills.q;
    run(w, 30, { 0: { q: true } });
    const e = foes(w).find((x) => x.id === sk.state.markId);
    t.ok(e && sk.state.recastUntil > w.tick, "有標記");
    e.armor = 0;
    const r = dealDamage(w, { source: h, target: e, base: 100, type: "physical", tags: { basic: true, effect: 1 } }); // 墨刃：普攻是暗屬性
    t.ok(r.crit, "視為暴擊");
    t.ok(r.amount >= 125, `+25%：${r.amount}`);
    const mv = h.skills.movement;
    mv.charges = 0; mv.rechargeAt = w.tick + 180;
    dealDamage(w, { source: h, target: e, base: 1, type: "physical", tags: { basic: true, effect: 1 } });
    t.eq(mv.rechargeAt, w.tick + 120, "迴避冷卻 −1 秒");
  },

  "藍之型：蓄力期間速度 +100%（衰減）、放開後冷卻縮減用最大冷卻 × 比例"(t) {
    const w = arena("hero.rivetshade", { q: "skill.cross_edge" }, ["star.husk_cross_blue"], 2);
    const h = w.hero, sk = h.skills.q, base = currentMoveSpeed(w, h);
    run(w, 2, { 0: { q: true } });
    t.ok(currentMoveSpeed(w, h) > base * 1.5, "蓄力加速");
    run(w, 10, { 5: { q: true } });
    const total = sk.cooldownTotal, hits = 3;
    t.ok(sk.cooldownUntil - w.tick <= total - Math.round(total * Math.min(0.15 * hits, 0.6)) + 2, "最大冷卻 × 比例");
    t.ok(near(currentMoveSpeed(w, h), base, 1e-6), "放開後沒有斬後減速（招式不影響移動）");
  },

  "交錯閃：只有衝刺型回復 1 次迴避充能（旋轉型不會），進度不變"(t) {
    const w = arena("hero.rivetshade", { q: "skill.cross_edge" }, ["star.husk_cross_reset"], 3);
    const h = w.hero, sk = h.skills.q, mv = h.skills.movement;
    mv.charges = 0; mv.rechargeAt = w.tick + 100;
    const at = mv.rechargeAt;
    run(w, 2, { 0: { q: true } });
    t.eq(mv.charges, 1, "衝刺型：+1");
    t.eq(mv.rechargeAt, at, "正在充的那格不變");
    sk.state.form = "spin"; sk.cooldownUntil = 0;
    run(w, 60, { 0: { q: true } });
    t.eq(mv.charges, 1, "旋轉型：不加");
  },

  "疾交錯：旋斬前搖不再無敵、斬後不減速"(t) {
    const w = arena("hero.rivetshade", { q: "skill.cross_edge" }, ["star.husk_cross_quick"], 2);
    const h = w.hero, sk = h.skills.q;
    sk.state.form = "spin";
    run(w, 2, { 0: { q: true } });
    t.ok(!(h.invulnUntil > w.tick), "前搖沒有無敵");
    run(w, 40);
    t.ok(!h.buffs.some((b) => b.key === "crossEdgeSpin" && b.amount < 0 && b.until > w.tick), "沒有斬後減速");
  },

  "殺中步：普攻命中小頭目也縮迴避冷卻（最大冷卻 × 25%）"(t) {
    const w = arena("hero.rivetshade", {}, ["star.husk_dodge_kill"]);
    const h = w.hero, mv = h.skills.movement, e = foe(w);
    e.miniBoss = true;
    mv.charges = 0; mv.cooldownTotal = 180; mv.rechargeAt = w.tick + 180;
    dealDamage(w, { source: h, target: e, base: 1, type: "physical", tags: { basic: true } });
    t.eq(mv.rechargeAt, w.tick + 135);
  },

  "殘影求生：每局一次，生命回到 25%、無敵；之後最大生命 −15%（建房與 run 層一致）"(t) {
    const w = arena("hero.rivetshade", {}, ["star.husk_fatal"]);
    const h = w.hero, max0 = h.maxHp;
    h.hp = max0 * 0.5; run(w, 60); // 避開單次致命傷害保護（0.7 秒內從 80% 以上被打到 15% 以下會留 15%）
    dealDamage(w, { source: foe(w), target: h, base: 1e7, type: "true" });
    t.ok(h.alive, "沒死");
    t.eq(h.hp, Math.round(max0 * 0.25));
    t.ok(h.invulnUntil > w.tick, "無敵");
    t.eq(h.maxHp, Math.round(max0 * 0.85), "之後最大生命 −15%");
    t.ok(h.starState["star.husk_fatal"].used, "記下用過");
    h.invulnUntil = 0; h.hp = h.maxHp * 0.5;
    dealDamage(w, { source: foe(w), target: h, base: 1e7, type: "true" });
    t.ok(!h.alive, "第二次就死了");
    // 下一個房間：用過 → 一開始就 −15%、不再保護；run 層算一樣的值
    const w2 = arena("hero.rivetshade", {}, ["star.husk_fatal"], 3, { starState: { "star.husk_fatal": { used: true } } });
    t.eq(w2.hero.maxHp, Math.round(max0 * 0.85));
    const r = newRun(content, { seed: 3, heroId: "hero.rivetshade", stars: full(["star.husk_fatal"]) });
    const fresh = heroMaxHp(content, r);
    r.starState = { "star.husk_fatal": { used: true } };
    t.eq(heroMaxHp(content, r), Math.round(fresh * 0.85));
  },
};
