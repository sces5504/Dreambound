// 三誓斷界者的終局流程契約（規格 portable/OATH_*.md，案例移植自 portable/test_oath_flow.mjs）：
//   五組流程參數、致死轉階、適應球數（向上取整）、適應附加傷害、衰減護盾、拋離武器、結局時間點與完成訊號、整局勝利結算、三相招式可達性。
// 案例都對遊戲程式跑（世界、AI、dealDamage、session），不是重算參考函式。交接見 docs/zones/special_primus.md。
import { createContent } from "../src/content/index.js";
import { newRun } from "../src/run/run.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { adaptationPlan, guardStep, onFatal } from "../src/sim/batches/zone_special_primus_phase.js";
import { usePillar } from "../src/sim/batches/zone_special_primus_ending.js";
import { curveAt } from "../src/render/zone_packs/zone_special_primus.js";
import { findEnemyMoves } from "../src/run/codex_preview.js";

const content = createContent();
const P = content.get("enemy.trioath").params;
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });
const near = (a, b, eps = 1e-5) => Math.abs(a - b) < eps * Math.max(1, Math.abs(b));

function ring({ damage = 0.3 } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const encounter = { kind: "boss", boss: "enemy.trioath", scale: { hp: 1, damage, specialSkill: 0.25 }, initialDelay: 0.1, difficulty: "normal" };
  const w = createWorld({ content, roomId: "room.pivot_ring", roomSeed: 11, nodeType: "boss", depth: 1, encounter, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
  w.eventLog = [];
  return w;
}
const bossOf = (w) => w.entities.find((e) => e.contentId === "enemy.trioath");
function ready(w) {
  for (let i = 0; i < 60 * 8; i++) { stepWorld(w, idle({ my: i < 50 ? -1 : 0 })); const b = bossOf(w); if (b?.ai.init) return b; }
  throw new Error("首領沒有開始");
}
const steps = (w, n, cmd = idle()) => { for (let i = 0; i < n; i++) { stepWorld(w, cmd); if (w.hero.alive) w.hero.hp = w.hero.maxHp; } };
const shield = (b) => b.shields.reduce((s, x) => s + x.amount, 0);
const fatal = (w, b) => { b.invulnUntil = 0; dealDamage(w, { source: w.hero, target: b, base: b.hp + shield(b) + 99999, type: "true" }); };
const toAdapt = (w, b) => { fatal(w, b); steps(w, 60 * 16); };
const toRage = (w, b) => { toAdapt(w, b); fatal(w, b); steps(w, 60 * 12); };

export default {
  "參數：五組流程（轉換、適應、適應球、兩種拋離武器、衰減護盾）與結局場景記錄照 oath_flow_parameters.json"(t) {
    const S = P.phaseSwitch, A = P.adaptation, R = P.rageShield, B = P.droppedBlades, E = P.ending;
    t.eq([S.afterExplode, S.downEnd, S.postDaze, S.stun], [2, 1, 2.5, 1]);
    t.eq([S.prepare[0], S.prepare[1], S.knockback, S.knockbackTime, S.explodeRadius], [0.65, 1.5, 1.25, 0.25, 7]);
    t.eq([A.desiredCombatTime, A.hpPctMin, A.hpPctMax, A.hpPerOrb, A.damagePerOrb, A.speedPerOrb, A.orbDelay], [90, 5, 300, 15, 8, 2, 1]);
    t.eq([A.lowFactor, A.speedPct, A.highFactor, A.damagePct], [[1, 6], [5, 20], [12, 20], [5, 150]]);
    t.eq([A.maxHp, A.currentHp, A.currentShield], [0.02, 0.04, 0.1]);
    t.eq([R.bonusHp, R.duration], [0.8, 70]);
    t.eq([B.radius, B.flight, B.curve.map((k) => k.v)], [0.25, 1.5, [0, 6, 0]]);
    t.ok(near(curveAt(B.curve, 0.5), 6) && near(curveAt(B.curve, 0), 0) && near(curveAt(B.curve, 1), 0), "垂直曲線 0→6→0");
    t.eq([E.whiteFade, E.whiteFade + E.recover, E.whiteFade + E.recover + E.walkArea, E.beforeCutsceneDelay], [4.5, 9, 12, 2.5], "結局時間點 4.5／9／12");
  },
  "致死轉階：重刃→術式、術式→雙刃設生命 1；轉換中致死只設 1 不再轉；雙刃相是真正死亡"(t) {
    const w = ring();
    const b = ready(w);
    fatal(w, b);
    t.ok(b.alive && b.hp === 1 && b.ai.pending === "adapt", "重刃：生命 1、轉術式");
    stepWorld(w, idle());
    t.eq(b.ai.phase, "transition");
    const token = b.ai.transitionToken;
    t.ok(onFatal(w, b) === true, "轉換中：攔截");
    t.ok(!b.ai.pending && b.ai.transitionToken === token, "轉換中不再啟動轉階");
    steps(w, 60 * 16);
    t.eq(b.ai.phase, "adapt");
    fatal(w, b);
    t.ok(b.alive && b.hp === 1 && b.ai.pending === "rage", "術式：生命 1、轉雙刃");
    steps(w, 60 * 12);
    t.eq(b.ai.phase, "rage");
    b.shields = [];
    fatal(w, b);
    t.ok(!b.alive, "雙刃：真正死亡");
    t.ok(w.primusEnding?.stage === "death", "交給結局");
  },
  "轉換序列：新相位寫入後 postDaze 2.5 秒仍鎖著（不出招、無敵）；斷步改 2 充能但不補滿；沒有墜刃、場地不破（使用者指示拿掉片塊）"(t) {
    const w = ring();
    const b = ready(w);
    b.x = 23 + 14; b.y = 23;
    w.eventLog.length = 0;
    b.cooldowns.dash = w.enemyClock + 9999; // 斷步冷卻中
    fatal(w, b); stepWorld(w, idle());
    let revealed = -1;
    for (let i = 0; i < 60 * 16; i++) {
      stepWorld(w, idle()); w.hero.hp = w.hero.maxHp;
      if (revealed < 0 && b.ai.phase === "adapt") { revealed = w.tick; t.ok(b.ai.locked && b.invulnUntil > w.tick, "寫入新相位時仍鎖著、無敵"); t.eq(b.charges.dash?.max, 2); t.eq(b.charges.dash.count, 0, "不補滿"); }
      if (revealed >= 0 && w.tick - revealed < 60 * 2.4) { t.ok(!b.action, "postDaze 中不行動"); t.ok(!b.ai.used.adaptAtk, "postDaze 中沒有普攻"); }
    }
    t.ok(revealed > 0 && !b.ai.locked && b.invulnUntil <= w.tick, "postDaze 後解鎖");
    t.ok(!w.primusArena, "沒有片塊狀態");
    t.eq(w.eventLog.filter((ev) => ev.kind === "boss.land").length, 0, "轉換中沒有落下墜刃");
  },
  "適應球數：ceil(請求÷每球量)，末球不縮水（T=45/F=0、T=0/F=20、T=90/F=6）"(t) {
    const plan = (T, F) => adaptationPlan({ params: P, ai: { combatTime: T, dealtFactor: F } });
    const low = plan(45, 0), high = plan(0, 20);
    t.ok(near(low.request.hp, 80), `生命請求 ${low.request.hp}`);
    t.eq([low.orbs.filter((o) => o.type === "hp").length, low.actual.hp], [6, 90]);
    t.eq([low.request.speed, low.orbs.filter((o) => o.type === "speed").length, low.actual.speed], [20, 10, 20]);
    t.eq([low.request.damage, low.orbs.filter((o) => o.type === "damage").length, low.actual.damage], [5, 1, 8]);
    t.eq([high.orbs.filter((o) => o.type === "hp").length, high.actual.hp, high.orbs.filter((o) => o.type === "damage").length, high.actual.damage], [16, 240, 19, 152]);
    t.eq(plan(90, 6).actual.speed, 6);
    t.eq(low.orbs.map((o) => o.type).join("").replace(/(\w+?)\1+/g, "$1"), "hpdamagespeed", "生命→傷害→速度");
  },
  "適應球在世界裡：轉術式時依序生成、每球 1 秒後才生效，生命加成＝球數×15%"(t) {
    const w = ring();
    const b = ready(w);
    b.ai.combatTime = 45; b.ai.dealtFactor = 0;
    fatal(w, b);
    steps(w, 60 * 16);
    t.eq(b.ai.phase, "adapt");
    const orbs = w.primusOrbs ?? [];
    t.eq(orbs.length, 6 + 1 + 10, "6 生命＋1 傷害＋10 速度");
    t.ok(orbs.every((o) => o.arrived && o.arrive - o.born === 60), "每球 1 秒後生效");
    t.eq([b.ai.bonus.hp, b.ai.bonus.damage, b.ai.bonus.speed], [90, 8, 20]);
  },
  "適應附加傷害：(最大生命×0.02＋目前×0.04＋護盾×0.1)×(原始÷AP)；轉換中 ×0（護盾不被吃）"(t) {
    const w = ring();
    const b = ready(w);
    const mod = b.globalHitMods[0];
    b.ap = 50;
    const target = { team: "hero", maxHp: 1000, hp: 400, shields: [{ amount: 200 }] };
    t.ok(near(mod(w, b, target, { base: 100 }).flat, 112), "112");
    t.eq(mod(w, b, target, { base: 100, tags: { dot: true } }), null, "元素狀態來源不加值");
    // 轉換中：首領的傷害一律 0
    fatal(w, b); steps(w, 60 * 2.8); // 過場（英雄無敵）結束後，仍在轉換中
    t.eq(b.ai.phase, "transition");
    const h = w.hero;
    h.invulnUntil = 0; h.hp = h.maxHp; h.shields = [{ amount: 50, until: Infinity }];
    const r = dealDamage(w, { source: b, target: h, base: 500, type: "physical" });
    t.eq([r.amount, h.hp, h.shields[0]?.amount], [0, h.maxHp, 50]);
  },
  "衰減護盾：init＝加成後缺血，1 秒長滿；每秒扣 init/70，無敵中不扣，不會變負"(t) {
    t.ok(near(guardStep(1400, 1400, 1, 70, false), 1380));
    t.eq(guardStep(1400, 1400, 1, 70, true), 1400);
    t.eq(guardStep(1400, 10, 1, 70, false), 0);
    const w = ring();
    const b = ready(w);
    toAdapt(w, b);
    fatal(w, b);
    for (let i = 0; i < 60 * 12 && b.ai.phase !== "rage"; i++) stepWorld(w, idle());
    steps(w, 66); // 1/30 秒×30 次長滿（還在 postDaze 無敵中）
    const g = b.ai.rageShield;
    const startHp = 0.05 * b.ai.base.maxHp * (1 + b.ai.bonus.hp / 100); // SetHealth(加成前 maxHealth×0.05)
    t.ok(near(g.init, b.maxHp - startHp, 1e-3), `init ${g.init} ≈ ${b.maxHp - startHp}`);
    t.ok(near(g.shield.amount, g.init, 1e-3), "1 秒內長滿 init");
    const sLocked = g.shield.amount;
    steps(w, 30);
    t.eq(g.shield.amount, sLocked, "轉換無敵中不扣");
    while (b.ai.locked) stepWorld(w, idle());
    const s0 = g.shield.amount;
    for (let i = 0; i < 60; i++) { b.action = null; b.invulnUntil = 0; w.hero.invulnUntil = Infinity; stepWorld(w, idle()); } // 不讓招式自己的無敵與命中停頓（hitstop 時不跑 preUpdate）混進來
    t.ok(near(s0 - g.shield.amount, g.init / 70, 0.02), `一秒扣 ${(s0 - g.shield.amount).toFixed(1)}≈${(g.init / 70).toFixed(1)}`);
    b.invulnUntil = Infinity;
    const s1 = g.shield.amount;
    steps(w, 60);
    t.eq(g.shield.amount, s1, "無敵中不扣");
  },
  "拋離巨刃：轉階時拋一把（無傷害、初速＝平面距離÷1.5、落點 >5 或第 10 次）；雙刃：死亡時左右各一，間隔 0.2 秒"(t) {
    const w = ring();
    const b = ready(w);
    fatal(w, b); stepWorld(w, idle());
    const great = w.entities.filter((e) => e.type === "projectile" && e.style === "trioathGreatBlade");
    t.eq(great.length, 1);
    const g = great[0];
    t.ok(near(g.speed, g.maxDist / 1.5), "初速＝距離÷1.5");
    t.ok(g.r === 0.25 && g.damage === 0, "半徑 0.25、沒有傷害");
    steps(w, 60 * 12);
    fatal(w, b); steps(w, 60 * 12);
    t.eq(w.entities.filter((e) => e.type === "projectile" && e.style === "trioathGreatBlade" && e.alive).length, 0, "術式→雙刃不再拋巨刃");
    b.shields = []; w.eventLog.length = 0;
    fatal(w, b);
    const spawns = () => w.eventLog.filter((ev) => ev.kind === "projectile.spawn" && ev.style === "trioathTwinBlade");
    const t0 = w.tick;
    t.eq(spawns().length, 1, "第一把立刻");
    const first = w.entities.find((e) => e.type === "projectile" && e.style === "trioathTwinBlade");
    for (let i = 0; i < 12 + 60; i++) stepWorld(w, idle()); // 0.2 秒（首領死亡的 0.8 秒打擊停頓期間世界時鐘不走）
    const s = spawns();
    t.eq(s.length, 2, "第二把");
    t.ok(first.land.x < b.x && w.entities.filter((e) => e.style === "trioathTwinBlade").some((p) => p.land.x > b.x), "左、右");
    void t0;
  },
  "結局時間點：4.5 秒白幕、9 秒傳送到門檻（回滿、Daze 4、無限緩速）、12 秒可用光柱；光柱 2.5 秒後演出、演出完成才寫 ending"(t) {
    const w = ring();
    const b = ready(w);
    toRage(w, b);
    b.shields = [];
    fatal(w, b);
    const st = w.primusEnding, t0 = st.start;
    t.ok(w.encounter.state === "done" && !w.flags.exitOpen, "不走一般清房、出口不開");
    t.ok(w.hero.castLock && w.flags.editLocked, "技能與編輯鎖");
    const at = (sec) => { while (w.tick < t0 + Math.round(sec * 60)) stepWorld(w, idle()); };
    at(4.49); t.eq(st.stage, "death");
    at(4.52); t.eq(st.stage, "fade");
    w.hero.hp = 5;
    at(9.02);
    t.eq(st.stage, "threshold");
    t.eq(w.hero.hp, w.hero.maxHp, "回滿");
    t.ok(Math.hypot(w.hero.x - st.threshold.x, w.hero.y - st.threshold.y) <= 1.5 + 1e-6, "門檻 1.5 內");
    t.ok(w.hero.statuses.stun && w.hero.statuses.slow?.amount === 0.25, "Daze＋25% 緩速");
    t.ok(!usePillar(w, b), "12 秒前不能用光柱");
    at(12.02);
    t.eq(st.stage, "walk");
    t.ok(st.pillar.ready && !w.flags.ending, "光柱可用、還沒結算");
    steps(w, 60 * 3);
    t.ok(!w.flags.ending, "不用光柱就不會結算");
    t.ok(usePillar(w, b), "光柱沒有距離或人數門檻");
    t.ok(!usePillar(w, b), "不能重複使用");
    const used = w.tick;
    while (!w.cutscene && w.tick < used + 400) stepWorld(w, idle());
    t.ok(near((w.tick - used) / 60, 2.5, 0.02), `演出在 ${(w.tick - used) / 60} 秒後開始`);
    t.eq(w.cutscene.id, "trioath.ending");
    t.ok(!w.flags.ending, "演出中還沒結算");
    while (w.cutscene && w.tick < used + 60 * 30) stepWorld(w, idle());
    stepWorld(w, idle()); stepWorld(w, idle());
    t.eq(w.flags.ending, "pureWhiteDream", "完成回呼才結算");
  },
  "整局：樞光庭 → 三相 → 光柱 → 結算勝利（只提交一次，沒有清房／出口）"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 3, heroId: "hero.verdedge" });
    t.ok(s.dev({ type: "zone", id: "zone.pivotlight" }).ok && s.dev({ type: "boss" }).ok);
    const w = s.world;
    t.eq(w.roomId, "room.spec_0054", "原版首領房（規格 room.0054）");
    let b;
    for (let i = 0; i < 600 && !(b = bossOf(w))?.ai?.init; i++) s.step(idle({ my: i < 50 ? -1 : 0 }));
    const run = (n, cmd = idle()) => { for (let i = 0; i < n; i++) { s.step(cmd); w.hero.hp = Math.max(w.hero.hp, w.hero.maxHp * 0.5); } };
    fatal(w, b); run(60 * 16);
    fatal(w, b); run(60 * 12);
    b.shields = []; fatal(w, b);
    run(60 * 12.1);
    const dust0 = w.stats.dustGained ?? 0;
    t.ok(dust0 >= Math.round(18 * 0.4), `星塵換夢塵 ${dust0}`);
    t.ok(s.edit({ type: "dropHeld" }).reason === "locked", "編輯鎖");
    const p = w.primusEnding.pillar;
    const E = content.get("room.spec_0054").params.ending;
    t.eq([p.x, p.y], [E.pillar.x, E.pillar.y], "光柱用房間的終局區位置");
    t.ok(Math.hypot(w.hero.x - E.threshold.x, w.hero.y - E.threshold.y) <= 1.6, "傳送到門檻旁（終局區）");
    for (let i = 0; i < 60 * 20 && Math.hypot(w.hero.x - p.x, w.hero.y - p.y) > 2; i++) { const dx = p.x - w.hero.x, dy = p.y - w.hero.y, d = Math.hypot(dx, dy); s.step(idle({ mx: dx / d, my: dy / d })); }
    s.step(idle({ interact: true }));
    t.ok(w.primusEnding.pillarUsed, "按 F 用光柱");
    for (let i = 0; i < 60 * 20 && s.view === "room"; i++) s.step(idle());
    t.eq(s.view, "results");
    t.eq([s.run.result.outcome, s.run.result.ending], ["victory", "pureWhiteDream"]);
    const log = s.log.map((l) => l.type);
    t.eq(log.filter((x) => x === "ending").length, 1, "只提交一次");
    t.ok(!log.includes("cleared") && !log.includes("exit"), "沒有一般清房與出口");
  },
  "多人的終局：每位英雄都鎖技能、回滿、傳送到門檻；第二位在光柱旁按 F 也能啟動；演出完成標記結局（嚴格模式：沒有漏讀 world.hero）"(t) {
    const eq = (heroId) => ({ heroId, equipment: newRun(content, { seed: 1, heroId }).equipment, hp: null });
    const encounter = { kind: "boss", boss: "enemy.trioath", scale: { hp: 1, damage: 0.3, specialSkill: 0.25 }, initialDelay: 0.1, difficulty: "normal" };
    const w = createWorld({ content, roomId: "room.pivot_ring", roomSeed: 11, nodeType: "boss", depth: 1, encounter, heroSetups: [eq("hero.verdedge"), eq("hero.flinttrail")] });
    w.strictHero = true;
    const [a, guest] = w.heroes;
    const run = (n, cmd = idle()) => { for (let i = 0; i < n; i++) { stepWorld(w, [idle(), cmd]); for (const h of w.heroes) if (h.alive && !h.knockedOut) h.hp = Math.max(h.hp, 1); } };
    let b = null;
    for (let i = 0; i < 60 * 8 && !b?.ai.init; i++) { stepWorld(w, [idle({ my: i < 50 ? -1 : 0 }), idle({ my: i < 50 ? -1 : 0 })]); b = bossOf(w); }
    t.ok(b?.ai.init, "首領開始");
    const kill = () => { b.invulnUntil = 0; dealDamage(w, { source: guest, target: b, base: b.hp + shield(b) + 99999, type: "true" }); };
    for (const h of w.heroes) h.invulnUntil = Infinity; // 這個案例只看終局流程，不讓英雄在三相途中倒下
    kill(); run(60 * 16); kill(); run(60 * 12);
    t.eq(b.ai.phase, "rage");
    b.shields = []; kill();
    t.ok(!b.alive && w.primusEnding?.stage === "death", "真正死亡 → 終局開始");
    t.eq(w.heroes.map((h) => !!h.castLock), [true, true], "兩位都鎖技能");
    guest.hp = 5;
    run(60 * 13.2);
    const th = w.primusEnding.threshold, E = P.ending;
    t.ok(w.heroes.every((h) => Math.hypot(h.x - th.x, h.y - th.y) <= E.jitter + 3), `兩位都被傳送到門檻附近：${w.heroes.map((h) => `${h.x.toFixed(1)},${h.y.toFixed(1)}`)}`);
    t.eq(guest.hp, guest.maxHp, "第二位也回滿");
    t.ok(!w.primusEnding.pillarUsed && !w.flags.ending, "還沒用光柱");
    guest.x = w.primusEnding.pillar.x; guest.y = w.primusEnding.pillar.y + 1;
    stepWorld(w, [idle(), idle({ interact: true })]);
    t.ok(w.primusEnding.pillarUsed, "第二位按 F 用光柱");
    run(60 * 12);
    t.eq(w.flags.ending, "pureWhiteDream");
    t.ok(w.heroes.every((h) => h.endingAction === "walkIn"), "兩位都走進光裡");
  },
  "可達性：三相的 AI 鏈都派得出各自的招式（霜爪旋域規格不派送，除外）"(t) {
    const w = ring({ damage: 0.05 });
    const b = ready(w);
    const seen = new Set();
    const play = (seconds, hpFrac) => {
      for (let i = 0; i < 60 * seconds; i++) {
        // 英雄繞著場地跑（拉開距離才會斷步／弩陣），首領的生命壓在門檻下
        const a = i / 90;
        stepWorld(w, idle({ mx: Math.cos(a), my: Math.sin(a) * 0.8 }));
        w.hero.hp = w.hero.maxHp;
        if (b.ai.phase !== "transition" && !b.ai.locked) { const cap = b.maxHp * hpFrac; if (b.hp > cap) b.hp = cap; if (b.ai.phase === "rage") b.shields = []; }
        for (const k of Object.keys(b.ai.used)) seen.add(k);
      }
    };
    play(60, 0.3);
    t.eq(b.ai.phase, "force");
    toAdapt(w, b); play(150, 0.45);
    t.eq(b.ai.phase, "adapt");
    fatal(w, b); steps(w, 60 * 12); play(120, 0.3);
    t.ok(b.alive && b.ai.phase === "rage", "雙刃相");
    const want = ["forceAtk", "swipe", "dash", "grab", "jump", "castDrop", "goldRain", "adaptAtk", "arbalest", "iceBlock", "smiteStorm", "starfall", "doom", "rageAtk", "dashAttack", "massDelusion", "massSilence"];
    const missing = want.filter((m) => !seen.has(m));
    t.eq(missing, [], `沒看到：${missing.join("、")}（看到：${[...seen].join("、")}）`);
  },
  "圖鑑：預覽依 codexPhases 走完轉階，第二誓、第三誓的招式找得到且標上階段"(t) {
    const moves = findEnemyMoves(content, content.get("enemy.trioath"), { seconds: 60 });
    const phase = Object.fromEntries(moves.map((m) => [m.key, m.phase]));
    t.eq([phase.forceAtk, phase.adaptAtk, phase.rageAtk], ["force", "adapt", "rage"]);
  },
};
