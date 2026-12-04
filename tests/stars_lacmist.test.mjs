// 燧痕（Lacerta，hero.flinttrail，star.0173–0195）與女武神（Mist，hero.verdedge，star.0196–0221）的星座照規格補充（2026-12-04）：
// 每顆修正過的星裝上後行為照規格；沒裝時技能維持原樣。商人價格的折扣／加價逐顆相乘。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { rebuildHero } from "../src/sim/hero.js";
import { newRun } from "../src/run/run.js";
import { shopPriceMultiplier } from "../src/run/star_effects.js";
import { describe } from "../src/ui/describe.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage, dropRemovedContent } from "../src/run/save.js";
import { autopilot } from "../src/bot/autopilot.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const full = (ids) => ids.map((id) => ({ id, level: content.get(id).params.values.length }));
const LAC = "hero.flinttrail", MIST = "hero.verdedge";

/** 英雄（q／r 指定技能、帶星座）站在三隻敵人前 dist 格（敵人不動、不打人、血很多）。 */
function arena(heroId, { q, r } = {}, stars = [], dist = 3, starState = null) {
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
const foes = (w) => w.entities.filter((e) => e.type === "enemy" && e.alive);
/** 敵人排在英雄前方 d 格（橫向間隔 gap）。 */
function pin(w, d = 3, gap = 1.2) {
  const h = w.hero;
  foes(w).forEach((e, i) => { e.x = h.x + (i - 1) * gap; e.y = h.y - d; e.spawning = false; e.action = null; e.hp = Math.max(e.hp, e.maxHp * 0.5); });
}
/** 跑 n tick；press＝{ tick: { q: true, ... } }；敵人保持不動。 */
function run(w, n, press = {}, aim = null) {
  for (let i = 0; i < n; i++) {
    const f = foes(w)[0];
    const a = aim ?? { ax: f?.x ?? w.hero.x, ay: f?.y ?? w.hero.y - 3 };
    stepWorld(w, idle({ ...a, ...(press[i] ?? {}) }));
    for (const e of foes(w)) { e.action = null; e.vx = 0; e.vy = 0; }
  }
}
const enemySrc = (h) => ({ team: "enemy", stats: { critChance: 0 }, x: h.x, y: h.y - 1 });
const dmgEvents = (w, from = 0) => w.eventLog.slice(from).filter((e) => e.kind === "hit");
const near = (t, a, b, eps, msg = "") => t.ok(Math.abs(a - b) <= eps, `${msg} 實際 ${a}、預期 ${b}`);

export default {
  "掛點：修正過的彈性星把旗標寫進 skill.params.star（數值照規格）"(t) {
    const flags = (heroId, slots, id) => arena(heroId, slots, [id]).hero.skills[slots.q ? "q" : "r"].params.star;
    t.eq(flags(LAC, { q: "skill.fire_load" }, "star.lac_rounds_blast"), { aoe: 2 });
    t.eq(flags(LAC, { q: "skill.fire_load" }, "star.lac_rounds_burn"), { retargetRefill: true });
    t.eq(flags(LAC, { r: "skill.fix_star" }, "star.lac_precision_reset"), { killReset: 0.75, sweep: true });
    t.eq(flags(MIST, { q: "skill.lunge" }, "star.mist_lunge_chain"), { chain: 3, chainWindow: 3, chainRatio: 0.35, chainRadius: 4, chainInterval: 0.15 });
    t.eq(flags(MIST, { q: "skill.lunge" }, "star.mist_lunge_single"), { singleTargetOnly: true, knockDist: 1.25, knockTime: 0.25 });
    t.eq(flags(MIST, { q: "skill.fleche" }, "star.mist_fleche_light"), { lightning: true });
    t.eq(flags(MIST, { q: "skill.fleche" }, "star.mist_fleche_burst"), { explode: 0.8, explodeAt: 0.75, explodeRadius: 4.5 });
    t.eq(flags(MIST, { r: "skill.resolve" }, "star.mist_resolve_common"), { skipOpening: true });
  },

  "數值：速瞄蓄力 ÷1.33、沉星蓄力 ÷0.6、附咒射強度 1、連珠 6 發同 3 個角度、長突只改施放距離"(t) {
    const base = arena(LAC, { q: "skill.ember_muzzle", r: "skill.fix_star" }).hero.skills;
    near(t, arena(LAC, { r: "skill.fix_star" }, ["star.lac_precision_fast"]).hero.skills.r.params.chargeTime, base.r.params.chargeTime / 1.33, 1e-9);
    near(t, arena(LAC, { r: "skill.fix_star" }, ["star.lac_precision_heavy"]).hero.skills.r.params.chargeTime, base.r.params.chargeTime / 0.6, 1e-9);
    t.eq(arena(LAC, { r: "skill.gap_shot" }, ["star.lac_quick_effect"]).hero.skills.r.params.dmg.shot.attackEffect, 1);
    const rapid = arena(LAC, { r: "skill.gap_shot" }, ["star.lac_quick_rapid"]).hero.skills.r.params;
    t.eq(rapid.shotCount, 6);
    t.eq(rapid.angles, [2, 0, -2], "角度表不變");
    const m = arena(MIST, { q: "skill.lunge" }).hero.skills.q.params, reach = arena(MIST, { q: "skill.lunge" }, ["star.mist_lunge_reach"]).hero.skills.q.params;
    near(t, reach.maxDistance, m.maxDistance * 1.33, 1e-9);
    t.eq(reach.thrustLength, m.thrustLength, "刺擊範圍不變");
  },

  "重膛、豐饒之星已刪除（使用者 2026-12-04）：內容裡沒有、舊存檔讀檔時拿掉"(t) {
    t.ok(!content.has("star.lac_cannon_push") && !content.has("star.more_shrine_items"));
    const run = { stars: [{ id: "star.lac_cannon_push", level: 1 }, { id: "star.lac_attack_damage", level: 3 }, { id: "star.more_shrine_items", level: 3 }] };
    dropRemovedContent(content, run);
    t.eq(run.stars.map((s) => s.id), ["star.lac_attack_damage"]);
  },

  "速膛：後座 0 時不位移、不觸發位移事件"(t) {
    const w = arena(LAC, { q: "skill.ember_muzzle" }, ["star.lac_cannon_instant"]);
    let n = 0;
    w.hero.hooks.onDisplace.push(() => n++);
    run(w, 10, { 0: { q: true } });
    t.eq(n, 0);
    t.ok(!w.hero.knock, "沒有後座");
  },

  "爆燃彈：火芯裝填的追加火焰命中時，周圍 2 格內其他敵人吃同樣的傷害（主目標不重複）"(t) {
    const w = arena(LAC, { q: "skill.fire_load" }, ["star.lac_rounds_blast"], 4);
    pin(w, 4, 1.0);
    const main = foes(w)[1];
    const from = w.eventLog.length;
    run(w, 60, { 0: { q: true }, 5: { attack: true }, 6: { attack: true } }, { ax: main.x, ay: main.y });
    const fire = dmgEvents(w, from).filter((e) => e.element === "fire");
    const ids = new Set(fire.map((e) => e.targetId));
    t.ok(ids.size >= 2, `火焰傷害打到 ${ids.size} 個敵人`);
  },

  "灼芯彈：命中與上一個不同的敵人時，裝填多 1 發（上一個目標跨施放保留）"(t) {
    const w = arena(LAC, { q: "skill.fire_load" }, ["star.lac_rounds_burn"]);
    const sk = w.hero.skills.q, [a, b] = foes(w);
    run(w, 1, { 0: { q: true } });
    const hit = (target) => { for (const fn of w.hero.hooks.onBasicHit) fn(w, w.hero, target, { mods: { fireLoad: true } }); };
    hit(a);
    t.eq(sk.state.bonusShots, 1, "第一個目標：多 1 發");
    hit(a);
    t.eq(sk.state.bonusShots, 1, "同一個目標：不加");
    hit(b);
    t.eq(sk.state.bonusShots, 2, "換目標：再多 1 發");
    t.eq(sk.state.starLastVictim, b.id);
    const plain = arena(LAC, { q: "skill.fire_load" });
    run(plain, 1, { 0: { q: true } });
    t.eq(plain.hero.skills.q.state.bonusShots, undefined, "沒裝星：不寫狀態");
    // 實際開火：輪流瞄兩個敵人，強化的普攻比 4 發多
    const loaded = (stars) => {
      const ww = arena(LAC, { q: "skill.fire_load" }, stars, 4);
      pin(ww, 4, 3);
      let n = 0;
      ww.hero.hooks.onBasicFire.push((w2, h2, info, mods) => { if (mods.fireLoad) n++; });
      const [x, y] = foes(ww);
      for (let i = 0; i < 150; i++) { const f = Math.floor(i / 12) % 2 ? y : x; run(ww, 1, { 0: { attack: true, q: i === 0 } }, { ax: f.x, ay: f.y }); }
      return n;
    };
    t.eq(loaded([]), 4, "沒裝星：4 發");
    t.ok(loaded(["star.lac_rounds_burn"]) > 4, "裝星：換目標時多裝填");
  },

  "收割一槍：射中的敵人 0.75 秒內死亡（不論誰殺的）就重置冷卻；超過就不算"(t) {
    const go = (killAfterTicks) => {
      const w = arena(LAC, { r: "skill.fix_star" }, ["star.lac_precision_reset"], 4);
      pin(w, 4, 0.1);
      const sk = w.hero.skills.r;
      run(w, 3, { 0: { r: true } });
      run(w, 1, { 0: { r: true } });
      run(w, 6);
      t.ok(sk.cooldownUntil > w.tick, "放出後進入冷卻");
      run(w, killAfterTicks);
      t.ok(w.eventLog.some((e) => e.kind === "hit" && e.slot === "r"), "這一槍有打到");
      for (const e of foes(w)) dealDamage(w, { source: null, target: e, base: 1e6, type: "true" }); // 別的來源打死
      run(w, 30); // 擊殺的打擊停頓期間計時器暫停
      return sk.cooldownUntil <= w.tick;
    };
    t.ok(go(10), "0.2 秒內死亡：冷卻重置");
    t.ok(!go(70), "1.2 秒後才死：不重置");
  },

  "連珠：一次射出 6 發"(t) {
    const w = arena(LAC, { r: "skill.gap_shot" }, ["star.lac_quick_rapid"]);
    const before = w.entities.filter((e) => e.type === "projectile").length;
    let spawned = 0;
    const seen = new Set(w.entities.filter((e) => e.type === "projectile").map((e) => e.id));
    for (let i = 0; i < 60; i++) {
      run(w, 1, i === 0 ? { 0: { r: true } } : {});
      for (const e of w.entities) if (e.type === "projectile" && e.skillId === "skill.gap_shot" && !seen.has(e.id)) { seen.add(e.id); spawned++; }
    }
    t.eq(spawned, 6, `射出 ${spawned} 發（原本 ${before}）`);
  },

  "懸賞：小頭目也算首領"(t) {
    const w = arena(LAC, {}, ["star.lac_boss_bounty"]);
    const e = foes(w)[0];
    e.miniBoss = true;
    const from = w.eventLog.length;
    for (const fn of w.hero.hooks.onKill) fn(w, w.hero, e);
    t.ok(w.eventLog.slice(from).some((x) => x.kind === "gold.gain" && x.amount === 75), "擊敗小頭目 +75 金幣");
  },

  "商人價格：熟客與挑剔客逐顆相乘（0.75 × 1.3）；單顆星與原本相同"(t) {
    const run1 = newRun(content, { seed: 3, heroId: LAC, stars: full(["star.lac_shop_discount", "star.lac_shop_more"]) });
    const item = { kind: "skill", id: "skill.lunge" };
    near(t, shopPriceMultiplier(content, run1, item, 0), 0.75 * 1.3, 1e-9);
    near(t, shopPriceMultiplier(content, newRun(content, { seed: 3, heroId: LAC, stars: full(["star.lac_shop_discount"]) }), item, 0), 0.75, 1e-9);
    near(t, shopPriceMultiplier(content, newRun(content, { seed: 3, heroId: MIST, stars: full(["star.mist_start_gold"]) }), item, 0), 1.1, 1e-9);
  },

  "連突：迴避後 3 秒內施放的躍刺，第一次命中再連刺附近 3 次（純傷害、0.15 秒間隔）；沒迴避不連刺、施放就用掉"(t) {
    const stabs = (dodgeAgo, twice = false) => {
      const w = arena(MIST, { q: "skill.lunge" }, ["star.mist_lunge_chain"], 2.5);
      if (dodgeAgo !== null) { run(w, 1, { 0: { dodge: true, mx: 1 } }, { ax: w.hero.x, ay: w.hero.y + 5 }); t.ok(w.hero.dodgeStartTick >= w.tick - 1, "迴避有記下時間"); run(w, dodgeAgo); pin(w, 2.5, 1.2); }
      const from = w.eventLog.length;
      run(w, 60, { 0: { q: true } });
      if (twice) { w.hero.skills.q.cooldownUntil = 0; run(w, 60, { 0: { q: true } }); }
      return dmgEvents(w, from).filter((e) => e.dmgType === "true" && e.sourceId === w.hero.id);
    };
    const hits = stabs(60);
    t.eq(hits.length, 3, `連刺 ${hits.length} 次`);
    if (hits.length === 3) t.ok(hits[1].tick - hits[0].tick >= 8 && hits[1].tick - hits[0].tick <= 10, "間隔約 0.15 秒");
    t.eq(stabs(null).length, 0, "沒迴避：不連刺");
    t.eq(stabs(190).length, 0, "迴避超過 3 秒：不連刺");
    t.eq(stabs(60, true).length, 3, "同一次迴避只強化一次躍刺");
  },

  "疾影之鋒：躍刺與斷風進的位移也會觸發"(t) {
    for (const q of ["skill.lunge", "skill.fleche"]) {
      const w = arena(MIST, { q }, ["star.mist_dash_edge"], 4);
      const ad = w.hero.stats.attackDamage;
      run(w, 5, { 0: { q: true } });
      t.eq(w.hero.stats.attackDamage, ad + 11, `${q}：攻擊力 +11`);
    }
  },

  "從容挑王：生命剛好 90% 也算；小頭目也算"(t) {
    const w = arena(MIST, {}, ["star.mist_boss_high_hp"]);
    const h = w.hero, e = foes(w)[0];
    e.miniBoss = true;
    h.hp = h.maxHp * 0.9;
    const amps = h.globalHitMods.map((fn) => fn(w, h, e, {}, null)).filter(Boolean);
    t.ok(amps.some((r) => Math.abs(r.amp - 0.35) < 1e-9), "+35%");
    h.hp = h.maxHp * 0.89;
    t.ok(!h.globalHitMods.map((fn) => fn(w, h, e, {}, null)).some((r) => r?.amp === 0.35), "低於 90%：沒有");
  },

  "逐獵之星：只算帶獵人增益的那一隻；磨劍之星：20 級以後不再增加"(t) {
    const w = arena(MIST, {}, ["star.mist_hunter_bane"]);
    const h = w.hero, [a, b] = foes(w);
    a.hunter = true;
    t.ok(h.globalHitMods.some((fn) => fn(w, h, a, {}, null)?.amp === 0.3), "獵人 +30%");
    t.ok(!h.globalHitMods.some((fn) => fn(w, h, b, {}, null)?.amp === 0.3), "一般敵人沒有");
    const ad = (level) => {
      const eq = newRun(content, { seed: 1, heroId: MIST }).equipment;
      const ww = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1, encounter: { kind: "waves", waves: [] }, heroSetup: { heroId: MIST, equipment: eq, hp: null, level, stars: full(["star.mist_scaling_ad"]) } });
      const base = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1, encounter: { kind: "waves", waves: [] }, heroSetup: { heroId: MIST, equipment: eq, hp: null, level, stars: [] } });
      return ww.hero.stats.attackDamage - base.hero.stats.attackDamage;
    };
    t.eq(ad(10), 10);
    t.eq(ad(25), 20, "最多 4 段");
  },

  "雷刺：斷風進改為瞬移到目標身旁（遠距起手減半、算瞬移事件）"(t) {
    const w = arena(MIST, { q: "skill.fleche" }, ["star.mist_fleche_light"], 7);
    pin(w, 7, 0.1);
    const kinds = [];
    w.hero.hooks.onDisplace.push((ww, hh, info) => kinds.push(info.kind));
    const t0 = w.tick;
    let hitTick = -1;
    for (let i = 0; i < 40 && hitTick < 0; i++) { run(w, 1, i === 0 ? { 0: { q: true } } : {}); if (w.eventLog.some((e) => e.kind === "thrust" && e.tick > t0)) hitTick = w.tick; }
    t.ok(hitTick > 0 && hitTick - t0 <= 9, `${hitTick - t0} tick 就命中（起手 0.1 秒＋瞬移）`);
    t.eq(kinds, ["teleport"]);
    const f = foes(w)[0];
    t.ok(Math.hypot(w.hero.x - f.x, w.hero.y - f.y) < 3, "站在目標身旁");
  },

  "遠刺爆裂：遠距施放必定暴擊、傷害 ×1.8，周圍 4.5 格內其他敵人也吃；近距不爆"(t) {
    const go = (d) => {
      const w = arena(MIST, { q: "skill.fleche" }, ["star.mist_fleche_burst"], d);
      pin(w, d, 1.5);
      const from = w.eventLog.length;
      run(w, 60, { 0: { q: true } });
      return dmgEvents(w, from).filter((e) => e.sourceId === w.hero.id && e.dmgType === "physical" && !e.dot);
    };
    const far = go(8);
    t.ok(far.length >= 3 && far.filter((e) => e.crit).length >= 3, `遠距：${far.length} 下，暴擊 ${far.filter((e) => e.crit).length}`);
    const near = go(3);
    t.eq(near.filter((e) => e.crit).length, 0, "近距：不爆炸、不暴擊");
  },

  "一點突：只刺第一個目標並擊退它"(t) {
    const w = arena(MIST, { q: "skill.lunge" }, ["star.mist_lunge_single"], 2.5);
    pin(w, 2.5, 0.5);
    const from = w.eventLog.length;
    const knocked = new Set();
    for (let i = 0; i < 40; i++) { run(w, 1, i === 0 ? { 0: { q: true } } : {}); for (const e of foes(w)) if (e.knock?.remaining > 0) knocked.add(e.id); }
    const hits = dmgEvents(w, from).filter((e) => e.sourceId === w.hero.id && e.dmgType === "physical" && e.slot === "q");
    t.eq(new Set(hits.map((e) => e.targetId)).size, 1, "只打一個");
    t.ok(hits.length && knocked.has(hits[0].targetId), "被刺的目標被擊退");
  },

  "返勢：持續傷害擋下不給獎勵；真的反擊才給衰減護盾與 10 秒內的必定暴擊"(t) {
    const w = arena(MIST, { r: "skill.riposte" }, ["star.mist_parry_shield"]);
    const h = w.hero;
    run(w, 1, { 0: { r: true } });
    const src = { ...enemySrc(h), type: "enemy", x: h.x, y: h.y - 2 };
    dealDamage(w, { source: src, target: h, base: 20, type: "true", tags: { dot: true } });
    t.ok(!h.shields.some((s) => s.key === "starParryShield") && !(h.forcedCrits > 0), "持續傷害：沒有獎勵");
    dealDamage(w, { source: src, target: h, base: 40, type: "physical" });
    const sh = h.shields.find((s) => s.key === "starParryShield");
    t.ok(sh && Math.abs(sh.amount - 100) < 1, `護盾 ${sh?.amount}（被擋 40 × 2.5）`);
    t.eq(h.forcedCrits, 1);
    run(w, 120);
    const left = h.shields.find((s) => s.key === "starParryShield")?.amount ?? 0;
    t.ok(left > 30 && left < 70, `2 秒後衰減到 ${left}`);
    run(w, 200);
    t.ok(!h.shields.some((s) => s.key === "starParryShield"), "4 秒後消失");
    run(w, 320);
    t.eq(h.forcedCrits, 0, "10 秒沒用掉：收回");
  },

  "決意癒合：已損生命 35% 分 6 次（0.1 秒間隔）回復；日常意志：沒有開場爆發、無敵、施放動作"(t) {
    const w = arena(MIST, { r: "skill.resolve" }, ["star.mist_resolve_mend"]);
    const h = w.hero;
    h.hp = h.maxHp - 100;
    const from = w.eventLog.length;
    run(w, 60, { 0: { r: true } });
    const heals = w.eventLog.slice(from).filter((e) => e.kind === "heal" && e.reason === "star");
    t.eq(heals.length, 6, `${heals.length} 次`);
    const c = arena(MIST, { r: "skill.resolve" }, ["star.mist_resolve_common"]);
    const ch = c.hero, inv = ch.invulnUntil;
    const from2 = c.eventLog.length;
    run(c, 1, { 0: { r: true } });
    t.ok(ch.invulnUntil <= Math.max(inv, c.tick), "沒有無敵");
    t.ok(!ch.action, "沒有施放動作");
    run(c, 30);
    t.ok(!c.eventLog.slice(from2).some((e) => e.kind === "hit" && e.sourceId === ch.id), "沒有開場爆發");
  },

  "藥盾：同一塊不會過期的護盾；剩下的量帶到下一個房間；房內換配裝不重複"(t) {
    const id = "star.mist_potion_shield";
    const eq = newRun(content, { seed: 1, heroId: MIST }).equipment;
    const room = (starState = null) => createWorld({ content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1, encounter: { kind: "waves", waves: [] }, heroSetup: { heroId: MIST, equipment: eq, hp: null, stars: full([id]), starState } });
    const w = room();
    w.eventLog = [];
    const h = w.hero;
    h.regenTicks = [{ at: w.tick + 10, amount: 20 }, { at: w.tick + 12, amount: 20 }]; // 跟回復球一樣排在之後的 tick
    run(w, 20);
    const sh = h.shields.filter((s) => s.key === "starPotionShield");
    t.eq(sh.length, 1, "一塊");
    near(t, sh[0].amount, 60, 1e-6);
    near(t, h.starState[id].amount, 60, 1e-6);
    run(w, 600);
    const kept = h.shields.find((s) => s.key === "starPotionShield")?.amount ?? 0;
    near(t, kept, 60, 1e-6, "10 秒後還在、沒有減少");
    run(w, 4);
    near(t, h.starState[id].amount, kept, 1e-6, "剩下的量記在 state");
    // 房內換配裝：英雄的護盾沿用，不另外放一塊
    const nh = rebuildHero(w, { heroId: MIST, equipment: eq, hp: null, stars: full([id]), starState: { [id]: structuredClone(h.starState[id]) } });
    t.eq(nh.shields.filter((s) => s.key === "starPotionShield").length, 1, "換配裝後仍是一塊");
    // 下一個房間：從 state 放回
    const w2 = room({ [id]: structuredClone(nh.starState[id]) });
    w2.eventLog = [];
    near(t, w2.hero.shields.find((s) => s.key === "starPotionShield")?.amount ?? 0, kept, 1e-6);
    // 破掉後記 0，下個房間沒有
    dealDamage(w2, { source: enemySrc(w2.hero), target: w2.hero, base: 200, type: "true" });
    run(w2, 5);
    t.eq(w2.hero.starState[id].amount, 0);
    t.ok(!room({ [id]: structuredClone(w2.hero.starState[id]) }).hero.shields.some((x) => x.key === "starPotionShield"), "破掉後下個房間沒有");
  },

  "藥盾（經過 session）：清房後才撿的球，離開房間時寫回 run.starState，下一個房間帶著同一塊護盾"(t) {
    const id = "star.mist_potion_shield";
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 16, heroId: MIST, stars: full([id]) });
    s.chooseNode(s.run.map.nodes[s.run.currentNode].edges.find((e) => s.run.map.nodes[e].type === "combat"));
    const node = s.run.currentNode;
    for (let i = 0; i < 60 * 150 && !s.run.cleared.includes(node); i++) s.step(autopilot(s.world));
    t.ok(s.run.cleared.includes(node), "清完房間");
    const h = s.world.hero;
    h.shields = h.shields.filter((x) => x.key !== "starPotionShield");
    h.regenTicks = [{ at: s.world.tick + 5, amount: 30 }];
    for (let i = 0; i < 12; i++) s.step(idle());
    const amount = h.shields.find((x) => x.key === "starPotionShield")?.amount ?? 0;
    near(t, amount, 45, 1e-6, "清房後撿球：30 × 1.5");
    s.world.flags.exitReached = true;
    s.step(idle());
    near(t, s.run.starState?.[id]?.amount ?? 0, 45, 1e-6, "離開房間時寫回");
    s.chooseNode(s.run.map.nodes[s.run.currentNode].edges[0]);
    near(t, s.world.hero.shields.find((x) => x.key === "starPotionShield")?.amount ?? 0, 45, 1e-6, "下一個房間帶著");
  },

  "脆甲：受到敵人傷害的當下就沒有護甲加成；健步：高血時移速是 1.18 / 1.12"(t) {
    const w = arena(MIST, {}, ["star.mist_armor_fragile"]);
    const h = w.hero, armor = h.armor;
    dealDamage(w, { source: enemySrc(h), target: h, base: 5, type: "true" });
    t.eq(h.armor, armor - 45, "立刻 −45");
    const s = arena(MIST, {}, ["star.mist_swift"]);
    const high = s.hero.stats.moveSpeed;
    s.hero.hp = s.hero.maxHp * 0.5;
    run(s, 20);
    near(t, high / s.hero.stats.moveSpeed, 1.18 / 1.12, 1e-9);
  },

  "說明文字：這兩位角色的星都用遊戲裡的技能名、沒有禁用字"(t) {
    const ids = content.all("star").filter((x) => x.heroRef === "hero.0005" || x.heroRef === "hero.0006").map((x) => x.id);
    t.ok(ids.length >= 48, `${ids.length} 顆`); // 49 顆，重膛已刪除
    for (const id of ids) {
      const d = describe(content, content.get(id), {});
      t.ok(!/手炮|燃彈|速射|格擋冷卻|不屈意志|規格|本作|假設|尚未|[{}]|NaN/.test(d), `${id}：${d}`); // 「突刺」拿掉：記憶改名後（2026-12-04）追擊突刺、躍進突刺就是遊戲裡的名字
    }
  },
};
