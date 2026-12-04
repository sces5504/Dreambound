// Yubar（星屑 hero.cinderloom）星座 star.0277–0305 照規格補充包的行為：光記憶計數含被動與 descTags、化力為思即時、焦土灼場、
// 星爆／廣爆／無縛之觸／以太突進、遠星充能、自爆星冷卻、連星累積、引力星、靜心減精粹冷卻、靜盾、星光餅乾、夢塵癮。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { dustIncome, dismantlePreview, starsOnDismantle } from "../src/run/star_effects.js";
import { countElementSkills } from "../src/sim/batches/stars_more_kit.js";
import { applyElement } from "../src/sim/statuses.js";
import { gemTimer, cutGemCooldowns } from "../src/sim/essences.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const full = (ids) => ids.map((id) => ({ id, level: content.get(id).params.values.length }));
const enemies = (w) => w.entities.filter((e) => e.type === "enemy" && e.alive);

/** 英雄（slots 指定技能、identity 指定被動、帶星座）站在三隻鈕甲前 dist 格（敵人不動、不打人）。 */
function arena({ q, r, identity, qLevel = 1 } = {}, stars = [], { dist = 3, level } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.cinderloom" }).equipment;
  eq.slots.q = q ? { uid: 91, id: q, level: qLevel } : null;
  eq.slots.r = r ? { uid: 92, id: r, level: 1 } : null;
  if (identity) eq.identity = identity;
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 20, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }, { id: "enemy.buttonback" }, { id: "enemy.slatepincer" }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId: "hero.cinderloom", equipment: eq, hp: null, stars: full(stars), ...(level ? { level } : {}) },
  });
  w.eventLog = [];
  for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 }));
  for (let i = 0; i < 90; i++) stepWorld(w, idle());
  pin(w, dist);
  return w;
}
function pin(w, d = 3, spread = 1.2) {
  const h = w.hero;
  enemies(w).forEach((e, i) => { e.x = h.x + (i - 1) * spread; e.y = h.y - d; e.spawning = false; e.action = null; e.hp = Math.max(e.hp, e.maxHp * 0.5); });
}
/** 跑 n tick；press＝{ tick: { q: true, ... } }；敵人每 tick 停在原地、補血。 */
function run(w, n, press = {}, aim = null) {
  for (let i = 0; i < n; i++) {
    const f = enemies(w)[0];
    const a = aim ?? { ax: f?.x ?? w.hero.x, ay: f?.y ?? w.hero.y - 3 };
    stepWorld(w, idle({ ...a, ...(press[i] ?? {}) }));
    for (const e of enemies(w)) { e.action = null; e.vx = 0; e.vy = 0; e.hp = Math.max(e.hp, e.maxHp * 0.5); }
  }
}
const hitsOf = (w, filter = () => true) => w.eventLog.filter((e) => e.kind === "hit" && e.targetTeam === "enemy" && filter(e));

export default {
  "聚光：被動（異質星塵）與 descTags（寂星定）也算光記憶；不給 opts 的舊算法不變（Cetus 寒冷計數）"(t) {
    const ap = (stars, o) => arena(o, stars).hero.stats.abilityPower;
    const base = ap([], { q: "skill.ether_loop", r: "skill.still_breath", identity: "skill.exotic_core" });
    const withStar = ap(["star.yub_light_mind"], { q: "skill.ether_loop", r: "skill.still_breath", identity: "skill.exotic_core" });
    t.ok(Math.abs(withStar - base - 3.5 * 3) < 1e-6, `迴乙光＋寂星定＋異質星塵＝3 個：+${withStar - base}`);
    const conv = ap(["star.yub_light_mind"], { q: "skill.ether_loop", identity: "skill.star_convergence" }) - ap([], { q: "skill.ether_loop", identity: "skill.star_convergence" });
    t.ok(Math.abs(conv - 3.5) < 1e-6, `匯星點不是光：只算迴乙光 +${conv}`);
    const w = arena({ q: "skill.ether_loop", r: "skill.still_breath", identity: "skill.exotic_core" });
    t.eq(countElementSkills(w.hero, "light"), 1, "舊算法只看 Q/W/E/R 的傷害元素");
    t.eq(countElementSkills(w.hero, "light", { identity: true }), 3);
  },

  "群星天災：其他光記憶含被動 → 崩星幕可再按次數 +1／個"(t) {
    const w = arena({ q: "skill.ether_loop", r: "skill.star_cataclysm", identity: "skill.exotic_core" }, ["star.yub_meteor_more"]);
    t.eq(w.hero.skills.r.params.reuses, 3 + 2, "迴乙光＋異質星塵（不含自己）");
  },

  "灼目：5 層光的敵人增傷並標記暴擊"(t) {
    const w = arena({ q: "skill.ether_loop" }, ["star.yub_light_bane"]);
    const e = enemies(w)[0];
    for (let i = 0; i < 5; i++) applyElement(w, e, "light", 1, w.hero);
    const mods = w.hero.globalHitMods.map((fn) => fn(w, w.hero, e, {}, "fire")).filter(Boolean);
    t.ok(mods.some((m) => Math.abs(m.amp - 0.2) < 1e-9 && m.critFlag === true), JSON.stringify(mods));
  },

  "化力為思：跟著攻擊力即時變化（不是建英雄時的快照）"(t) {
    const w = arena({ q: "skill.ether_loop" }, ["star.yub_ad_to_ap"]);
    const before = w.hero.stats.abilityPower;
    w.hero.stats.attackDamage += 20;
    run(w, 10);
    t.ok(Math.abs(w.hero.stats.abilityPower - before - 20 * 0.45) < 1e-6, `法力 ${before} → ${w.hero.stats.abilityPower}`);
    w.hero.stats.attackDamage -= 20;
    run(w, 10);
    t.ok(Math.abs(w.hero.stats.abilityPower - before) < 1e-6, "攻擊力回來，法力也回來");
  },

  "星移：只數 5／10／15／20 級（30 級也只有 +24）"(t) {
    const ap = (stars) => arena({ q: "skill.ether_loop" }, stars, { level: 30 }).hero.stats.abilityPower;
    t.ok(Math.abs(ap(["star.yub_scaling_ap"]) - ap([]) - 24) < 1e-6);
  },

  "焦土：落擊後在落點留下 8 次光屬性的持續傷害（不是跟著目標的火焰）"(t) {
    const w = arena({ r: "skill.star_cataclysm" }, ["star.yub_meteor_burn"]);
    const sk = w.hero.skills.r;
    t.ok(sk.params.dmg.burn && sk.params.dmg.burn.ap === 0.3125, "新增傷害段 burn");
    run(w, 30, { 0: { r: true } });
    run(w, 200, { 0: { r: true } });
    const dots = hitsOf(w, (e) => e.dot && e.slot === "r");
    const targets = new Set(dots.map((e) => e.targetId));
    t.eq(dots.length, 8 * targets.size, `每個敵人 8 次：${dots.length}／${targets.size}`);
    t.ok(dots.every((e) => e.element === "light"), "光屬性");
    t.eq(arena({ r: "skill.star_cataclysm" }).hero.skills.r.params.dmg.burn, undefined, "沒裝星沒有灼場");
  },

  "星爆：光梭打中有 2 層光的敵人，每次施放每個敵人只引爆一次（0.5 倍爆炸、在光梭處）；沒有光層不引爆"(t) {
    const blasts = (stacks) => {
      const w = arena({ q: "skill.ether_loop" }, ["star.yub_ether_auto"], { dist: 4 });
      for (const e of enemies(w)) for (let i = 0; i < stacks; i++) applyElement(w, e, "light", 1, w.hero);
      const h = w.hero;
      run(w, 25, { 0: { q: true } }, { ax: h.x, ay: h.y - 10 }); // 去程還沒結束、沒有再按
      const r = h.skills.q.params.explodeRadius;
      const list = w.eventLog.filter((e) => e.kind === "skill.fx" && e.phase === "strike" && e.skillId === "skill.ether_loop" && Math.abs((e.shape?.r ?? 0) - r) < 1e-9);
      return { list, st: h.skills.q.state, orb: !!h.skills.q.state.orb };
    };
    const on = blasts(2);
    t.ok(on.list.length >= 1 && on.orb, `去程中自動爆炸 ${on.list.length} 次，控制實例還在（不消耗再按）`);
    t.eq(on.list.length, on.st.autoHit.length, "每個目標一次");
    t.eq(new Set(on.st.autoHit).size, on.st.autoHit.length, "不重複");
    t.ok(on.st.autoHit.every((x) => typeof x === "number"), "純資料（多人同步）");
    t.eq(blasts(0).list.length, 0, "沒有光層不引爆");
  },

  "廣爆：只有爆炸命中減冷卻（路徑傷害不算）；無縛之觸：只放大爆炸、不定身"(t) {
    const w = arena({ q: "skill.ether_loop" }, ["star.yub_ether_big"], { dist: 4 });
    const h = w.hero, sk = h.skills.q;
    run(w, 20, { 0: { q: true } }, { ax: h.x, ay: h.y - 10 });
    const afterPath = sk.cooldownUntil;
    t.ok(hitsOf(w, (e) => e.slot === "q").length > 0, "路徑打到了");
    t.ok(afterPath > w.tick + 100, "路徑命中不減冷卻");
    run(w, 2, { 0: { q: true } }); // 再按引爆
    t.ok(sk.cooldownUntil < afterPath, `爆炸命中減冷卻：${afterPath} → ${sk.cooldownUntil}`);
    const free = arena({ q: "skill.ether_loop" }, ["star.yub_ether_free"]).hero.skills.q.params;
    t.ok(Math.abs(free.dmg.explode.ap - 2.7) < 1e-9 && free.dmg.path.ap === 1.6 && free.root === 0, "爆炸 1.8→2.7、路徑不變、不定身");
    t.eq(free.star, undefined, "不再用整個技能的 dmgAmp");
  },

  "以太突進：衝刺後移動再按，在角色當下位置爆炸"(t) {
    const w = arena({ q: "skill.ether_loop" }, ["star.yub_ether_dash"], { dist: 4 });
    const h = w.hero;
    run(w, 30, { 0: { q: true } }, { ax: h.x, ay: h.y - 10 });
    for (let i = 0; i < 20; i++) stepWorld(w, idle({ mx: 1, ax: h.x, ay: h.y }));
    w.eventLog = [];
    const x = h.x, y = h.y;
    stepWorld(w, idle({ q: true, ax: h.x, ay: h.y }));
    const strike = w.eventLog.find((e) => e.kind === "skill.fx" && e.phase === "strike" && e.skillId === "skill.ether_loop");
    t.ok(strike && Math.hypot(strike.shape.x - x, strike.shape.y - y) < 0.3, `爆炸在角色處：${strike && [strike.shape.x, strike.shape.y]} vs ${[x, y]}`);
  },

  "遠星：技能等級 4 → 2 次充能；星體在時不能再放，引爆後才扣充能"(t) {
    const w = arena({ q: "skill.nova_burst", qLevel: 4 }, ["star.yub_nova_far"]);
    const sk = w.hero.skills.q;
    t.eq(sk.maxCharges, 2);
    t.eq(arena({ q: "skill.nova_burst", qLevel: 3 }, ["star.yub_nova_far"]).hero.skills.q.maxCharges, 1, "等級 3 還沒有");
    run(w, 5, { 0: { q: true } });
    t.ok(sk.state.star, "星體出現");
    t.eq(sk.charges, 2, "還沒扣");
    run(w, 5, { 0: { q: true } }); // 再按引爆
    t.eq(sk.state.star, null);
    t.eq(sk.charges, 1, "引爆後扣一格");
    run(w, 10, { 0: { q: true } });
    t.ok(sk.state.star, "還有一格可以再放");
  },

  "自爆星：冷卻從施放就開始算"(t) {
    const w = arena({ q: "skill.nova_burst" }, ["star.yub_nova_auto"]);
    const sk = w.hero.skills.q;
    run(w, 2, { 0: { q: true } });
    const total = sk.cooldownTotal;
    t.ok(sk.cooldownUntil - w.tick <= total && sk.cooldownUntil - w.tick > total - 5, `冷卻已開始：剩 ${sk.cooldownUntil - w.tick}／${total}`);
  },

  "連星：每命中一個敵人，下一次碎穹耀傷害 +10%（施放時用掉）；跨房保留"(t) {
    const w = arena({ q: "skill.nova_burst" }, ["star.yub_nova_chain"], { dist: 4 });
    const sk = w.hero.skills.q;
    t.eq(sk.params.persistKeys, ["starNextAmp"]);
    pin(w, 4, 0.4);
    run(w, 5, { 0: { q: true } }, { ax: w.hero.x, ay: w.hero.y - 4 });
    run(w, 3, { 0: { q: true } }, { ax: w.hero.x, ay: w.hero.y - 4 });
    const n = hitsOf(w, (e) => e.slot === "q").length;
    t.ok(n > 0 && Math.abs(sk.state.starNextAmp - 0.1 * n) < 1e-9, `命中 ${n} → ${sk.state.starNextAmp}`);
    sk.cooldownUntil = 0;
    run(w, 2, { 0: { q: true } }, { ax: w.hero.x, ay: w.hero.y - 4 });
    t.ok(Math.abs(sk.state.star.amp - 0.1 * n) < 1e-9 && sk.state.starNextAmp === 0, "施放時讀走並歸零");
    // 傷害真的放大：同樣的蓄力時間引爆，比較第一下的傷害
    const burst = (amp) => {
      const a = arena({ q: "skill.nova_burst" }, ["star.yub_nova_chain"], { dist: 4 });
      a.hero.skills.q.state.starNextAmp = amp;
      run(a, 5, { 0: { q: true } }, { ax: a.hero.x, ay: a.hero.y - 4 });
      a.eventLog = [];
      run(a, 2, { 0: { q: true } }, { ax: a.hero.x, ay: a.hero.y - 4 });
      return hitsOf(a, (e) => e.slot === "q")[0]?.amount ?? 0;
    };
    const b0 = burst(0), b1 = burst(0.5);
    t.ok(b0 > 0 && Math.abs(b1 / b0 - 1.5) < 0.02, `傷害 ×1.5：${b0} → ${b1}`);
  },

  "引力星：0.75 秒後把落點 4 格內的敵人拉到中心附近（範圍外的不受影響）"(t) {
    const w = arena({ q: "skill.nova_burst" }, ["star.yub_nova_pull"], { dist: 6 });
    const h = w.hero, cx = h.x, cy = h.y - 6;
    const [a, b, c] = enemies(w);
    const spots = [[a, cx + 3, cy], [b, cx + 7, cy], [c, cx - 7, cy]]; // 只有 a 在 4 格內
    const hold = (list) => { for (const [e, x, y] of list) { e.x = x; e.y = y; e.action = null; } };
    hold(spots);
    let touched = false;
    for (let i = 0; i < 95; i++) {
      stepWorld(w, idle({ q: i === 0, ax: cx, ay: cy }));
      if (b.knock || c.knock || b.statuses.stun || c.statuses.stun) touched = true;
      hold(i < 44 ? spots : spots.slice(1)); // a 在拉之前固定在 3 格處，之後放開；b、c 一直固定在範圍外
    }
    const d = Math.hypot(a.x - cx, a.y - cy);
    t.ok(d <= 0.6, `拉到中心 0.5 格內：${d.toFixed(2)}`);
    t.ok(!touched, "範圍外的不受影響");
    t.ok(Math.abs(w.hero.skills.q.params.slow - 0.54) < 1e-9, "緩速 45%→54%");
  },

  "靜心：寂星定減冷卻時也減精粹冷卻（沒裝星不減）"(t) {
    for (const [stars, expectCut] of [[["star.yub_calm_essence"], true], [[], false]]) {
      const w = arena({ r: "skill.still_breath" }, stars);
      const start = w.tick + 600, timer = { readyAt: start };
      gemTimer(w.hero, () => timer);
      run(w, 70, { 0: { r: true } });
      const cut = start - timer.readyAt; // 寂星定 1 級：共減 3.5 秒＝210 tick
      if (expectCut) t.ok(Math.abs(cut - 210) <= 2, `精粹冷卻減少 ${cut} tick`);
      else t.eq(cut, 0, "沒裝星不減");
    }
    const w = arena({ r: "skill.still_breath" });
    const lazy = {};
    gemTimer(w.hero, () => lazy.st);
    cutGemCooldowns(w, w.hero, 1); // 延遲建立：還沒有狀態也不出錯
    lazy.st = { readyAt: w.tick + 120 };
    cutGemCooldowns(w, w.hero, 1);
    t.eq(lazy.st.readyAt, w.tick + 60);
  },

  "靜盾：不無敵、改不可阻擋，護盾 100% 最大生命、持續狀態時間"(t) {
    const w = arena({ r: "skill.still_breath" }, ["star.yub_calm_shield"]);
    const h = w.hero;
    run(w, 2, { 0: { r: true } });
    t.ok(!(h.invulnUntil > w.tick), "沒有無敵");
    t.ok(!h.phasing, "不穿身");
    t.ok(h.unstoppable || (h.unstoppableSources && Object.keys(h.unstoppableSources).length > 0), "不可阻擋");
    const sh = (h.shields ?? []).reduce((s, x) => s + x.amount, 0);
    t.ok(Math.abs(sh - h.maxHp) < 1, `護盾 ${sh} ≈ ${h.maxHp}`);
    run(w, 70);
    t.ok((h.shields ?? []).reduce((s, x) => s + x.amount, 0) < 1, "1 秒後護盾消失");
  },

  "星光餅乾：首領與小頭目必定；回復 50%、金幣夢塵 round(4＋8×區域索引)"(t) {
    const w = arena({ q: "skill.ether_loop" }, ["star.yub_star_cookie"]);
    const h = w.hero;
    w.encounter.zoneIndex = 2;
    h.hp = 1;
    const g0 = w.stats.goldGained ?? 0, d0 = w.stats.dustGained ?? 0;
    for (const fn of h.hooks.onKill) fn(w, h, { miniBoss: true, x: h.x, y: h.y, type: "enemy" });
    t.ok(h.hp >= h.maxHp * 0.5, `回復到 ${h.hp}/${h.maxHp}`);
    t.eq((w.stats.goldGained ?? 0) - g0, 20);
    t.eq((w.stats.dustGained ?? 0) - d0, 20);
  },

  "夢塵癮：所有夢塵收入 +20%（沒有這顆星原樣、拆解預覽＝實際）"(t) {
    const star = (id) => ({ id, level: content.get(id).params.values.length });
    const plain = newRun(content, { seed: 3, heroId: "hero.cinderloom" });
    t.eq(dustIncome(content, plain, 50, "room"), 50);
    const r = newRun(content, { seed: 3, heroId: "hero.cinderloom", stars: [star("star.yub_dust_risk")] });
    t.eq(dustIncome(content, r, 50, "room"), 60);
    const v = dustIncome(content, r, 7, "room");
    t.ok(v === 8 || v === 9, `7×0.2＝1.4 隨機取整：${v}`);
    const item = { kind: "skill", id: "skill.ether_loop", level: 1 };
    const pre = dismantlePreview(content, r, item, 33);
    const d0 = r.dust;
    const got = starsOnDismantle(content, r, item, 33);
    t.eq(got, pre);
    t.eq(r.dust - d0, got);
  },
};
