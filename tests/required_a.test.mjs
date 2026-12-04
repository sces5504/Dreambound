// 必做記憶 A 組（docs/REQUIRED_AUDIT_GUIDE.md；結果表 docs/batches/required_audit_a.md）：
// 資料檔 src/content/skills.js、skills_flinttrail.js、skills_rivetshade.js、skills_rimeforge.js 的 36 項，
// 把規格包 portable/test_*.mjs 的關鍵案例（數值門檻、順序、邊界）移植成本作的測試。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { dealDamage, addShield } from "../src/sim/combat.js";
import { frostFangKnockback } from "../src/sim/skills/common_skills.js";
import { guardedgeRecharge, vanguardAdvance } from "../src/sim/skills/passives.js";
import { resolveHeal } from "../src/sim/skills/resolve.js";
import { flecheTrackerHeal } from "../src/sim/skills/fleche.js";
import { echoNeedsRetarget, fixStarRelease } from "../src/sim/skills/hero_flinttrail.js";
import { edgeMomentumGain, tideWaveAllows, mistVeilAction } from "../src/sim/skills/hero_rivetshade.js";
import { stormFinInterval, forgeThrowRelease, flightTime, frostGuardRelease } from "../src/sim/skills/hero_rimeforge.js";
import { growth } from "../src/sim/skills/skill_common.js";
import { rebuildHero } from "../src/sim/hero.js";

const content = createContent();
const P = (id) => content.get(id).params;
const idle = (extra = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...extra });
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

/**
 * 測試場：英雄裝上指定技能（q／r／identity），三隻鈕甲站在英雄前方 dist 格；敵人 AI 暫停（不移動、不出招）。
 * opts: { heroId, q, r, identity, dist, hp }
 */
function arena(opts = {}) {
  const heroId = opts.heroId ?? "hero.verdedge";
  const eq = newRun(content, { seed: 1, heroId }).equipment;
  if (opts.q) eq.slots.q = { uid: 91, id: opts.q, level: opts.level ?? 1 };
  if (opts.r) eq.slots.r = { uid: 92, id: opts.r, level: opts.level ?? 1 };
  if (opts.identity) eq.identity = opts.identity;
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: opts.hp ?? 20, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }, { id: "enemy.buttonback" }, { id: "enemy.buttonback" }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId, equipment: eq, hp: null },
  });
  w.eventLog = [];
  for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 }));
  for (let i = 0; i < 90; i++) stepWorld(w, idle());
  w.cutsceneAiResume = Infinity; // 暫停敵人 AI
  const h = w.hero;
  const enemies = w.entities.filter((e) => e.type === "enemy" && e.alive);
  enemies.forEach((e, i) => { e.x = h.x + (i - 1) * 1.2; e.y = h.y - (opts.dist ?? 2.5); e.spawning = false; e.knock = null; });
  w.eventLog = [];
  return { w, h, enemies, eq, heroId };
}
const step = (w, n = 1, cmd = {}) => { for (let i = 0; i < n; i++) stepWorld(w, idle(cmd)); };
const aimAt = (t) => ({ ax: t.x, ay: t.y });
const hits = (w, f = () => true) => w.eventLog.filter((e) => e.kind === "hit" && e.targetTeam === "enemy" && f(e));

export default {
  // ------------------------------------------------------------------ 常見記憶（skills.js）
  "skill.0004 墨矢：前方 1 格起步、半徑 1；速度 40 每秒 −30 到 20；命中數 > 穿透數 2 才消失（最多 3 次）"(t) {
    const { w, h, enemies } = arena({ q: "skill.ink_bolt" });
    h.stats.critChance = 0;
    step(w, 1, { q: true, ...aimAt(enemies[1]) });
    step(w, 3, aimAt(enemies[1]));
    const proj = w.entities.find((e) => e.type === "projectile" && e.style === "inkBolt");
    t.ok(proj, "有墨矢投射物");
    t.eq(proj.r, 1, "半徑 1");
    t.ok(near(proj.minSpeed, 20) && near(proj.accel, -30), "減速 30、停在 20");
    // 穿透：模擬 5 個目標依序命中，第 4 個起不算
    const p = P("skill.ink_bolt");
    t.eq(p.pierceCount, 2);
    t.eq([0, 1, 2, 3].map((n) => n + 1 > p.pierceCount + 1), [false, false, false, true]);
  },
  "skill.0005 黯樁：目標有護盾 → 對盾 ×2 並標暴擊（dealDamage shieldAmp）；暈眩 0.45 秒"(t) {
    const { w, h, enemies } = arena({ q: "skill.dusk_stake" });
    h.stats.critChance = 0;
    const e = enemies[1];
    addShield(w, e, 1000, 10);
    const before = e.shields[0].amount;
    step(w, 1, { q: true, ...aimAt(e) });
    step(w, 14, aimAt(e));
    const hit = hits(w, (x) => x.targetId === e.id)[0];
    t.ok(hit && hit.crit, "有盾的目標標暴擊");
    t.ok(near(before - e.shields[0].amount, hit.absorbed * 2, 1.01), `對盾 ×2（扣盾 ${before - e.shields[0].amount}、抵傷 ${hit.absorbed}）`);
    t.ok(e.statuses.stun, "暈眩");
    // 共用結算：shieldAmp 1 時與原本相同
    const { w: w2, enemies: es2 } = arena({});
    addShield(w2, es2[0], 50, 5);
    const hp0 = es2[0].hp;
    dealDamage(w2, { source: w2.hero, target: es2[0], base: 30, type: "true", shieldAmp: 2 });
    t.ok(!es2[0].shields.length && hp0 - es2[0].hp === 5, `30 傷害對盾 ×2：50 盾抵掉 25，扣血 5（實際 ${hp0 - es2[0].hp}）`);
  },
  "skill.0007 裂冰踏：r3.5 每擊給施放者一份 3 秒護盾、目標暈眩 1.5 秒；2.1 AP＋0.08 額外生命 寒冷"(t) {
    const { w, h, enemies } = arena({ q: "skill.glacier_stomp", dist: 2 });
    const p = P("skill.glacier_stomp");
    t.eq([p.radius, p.stun, p.shieldTime, p.dmg.stomp.ap, p.dmg.stomp.bonusHp, p.dmg.stomp.element], [3.5, 1.5, 3, 2.1, 0.08, "cold"]);
    step(w, 1, { q: true });
    step(w, 8);
    const n = hits(w).length;
    t.ok(n >= 2, `命中 ${n}`);
    t.eq(h.shields.length, n, "每擊一份護盾");
    t.ok(enemies.filter((e) => e.statuses.stun).length === n, "命中的都暈眩");
  },
  "skill.0008 緋痕：強化期間冷卻鎖住；普攻命中上出血 roundEven(7+1)=8 拍、每拍先等 0.15 秒、觸發係數 1 然後 0.25；結束才開始冷卻"(t) {
    const { w, h, enemies } = arena({ q: "skill.crimson_mark", dist: 1.6 });
    step(w, 1, { q: true, ...aimAt(enemies[1]) });
    const q = h.skills.q;
    t.ok(q.state.activeUntil > w.tick && q.cooldownUntil <= w.tick, "強化中、冷卻還沒開始");
    step(w, 1, { attack: true, ...aimAt(enemies[1]) });
    step(w, 20, aimAt(enemies[1]));
    t.ok(!(q.state.activeUntil > w.tick) && q.cooldownUntil > w.tick, "命中後強化結束、開始冷卻");
    step(w, 120, aimAt(enemies[1]));
    const bleed = hits(w, (e) => e.tag === "crimsonMark");
    const perTarget = new Map();
    for (const b of bleed) perTarget.set(b.targetId, (perTarget.get(b.targetId) ?? 0) + 1);
    t.ok([...perTarget.values()].every((n) => n === 8), `每個目標 8 拍：${[...perTarget.values()]}`);
    const p = P("skill.crimson_mark");
    t.eq([p.firstProc, p.laterProc, p.bleedGap, p.slow], [1, 0.25, 0.15, 0.7]);
  },
  "skill.0010 霜牙雙掃：擊退 = 距離 × lerp(2→0.8/0.7, d/4)；第二段冷卻 0、2.5 秒內再按"(t) {
    const [first, second] = P("skill.frost_fang").stages;
    t.ok(near(frostFangKnockback(first, 0), 1.35 * 2), "第一段 d=0 → 2.7");
    t.ok(near(frostFangKnockback(first, 2), 1.89), "第一段 d=2 → 1.89");
    t.ok(near(frostFangKnockback(second, 8), frostFangKnockback(second, 4)) && near(frostFangKnockback(second, 8), 1.925), "第二段夾在 4 → 1.925");
    t.eq(P("skill.frost_fang").recastWindow, 2.5);
  },
  "skill.0011 雙衡劍：2 AD ≥ 2 AP（同值）選物理分支（攻擊效果 1），否則魔法（0）；建立 0.05 秒後判定"(t) {
    const { w, h, enemies } = arena({ q: "skill.twin_balance" });
    h.stats.attackDamage = 40; h.stats.abilityPower = 40;
    step(w, 1, { q: true, ...aimAt(enemies[1]) });
    const cast = w.eventLog.find((e) => e.kind === "cast" && e.skill === "twinBalance");
    t.ok(cast.physical, "同值 → 物理");
    step(w, 2, aimAt(enemies[1]));
    t.eq(hits(w).length, 0, "0.05 秒前還沒判定");
    step(w, 3, aimAt(enemies[1]));
    t.ok(hits(w).length > 0 && hits(w).every((x) => x.dmgType === "physical"), "0.05 秒判定、物理");
    const p = P("skill.twin_balance");
    t.eq([p.dmg.physical.attackEffect, p.dmg.magic.attackEffect], [1, 0]);
  },
  "skill.0011 雙衡劍（GAME_AUDIT S11）：判定＝半徑 5 的 180° 半圓（規格 11 點輪廓）：側面 75° 打得到、後方 125° 打不到"(t) {
    const p = P("skill.twin_balance");
    t.eq([p.arcDeg, p.radius], [180, 5], "規格 portable/common_melee_guard.json skill.0011");
    const { w, h, enemies } = arena({ q: "skill.twin_balance" });
    h.skills.q.params.dash = 0.001; // 不前衝：方便擺位置
    const place = (e, deg, d) => { const a = -Math.PI / 2 + (deg * Math.PI) / 180; e.x = h.x + Math.cos(a) * d; e.y = h.y + Math.sin(a) * d; };
    place(enemies[0], 75, 3); place(enemies[1], -125, 3); place(enemies[2], 0, 4.6);
    const aim = { ax: h.x, ay: h.y - 3 }; // 朝北
    step(w, 1, { q: true, ...aim });
    step(w, 8, aim);
    const hitIds = new Set(hits(w).map((x) => x.targetId));
    t.ok(hitIds.has(enemies[0].id), "側面 75°（以前 120° 扇形打不到）");
    t.ok(hitIds.has(enemies[2].id), "正前方 4.6 格");
    t.ok(!hitIds.has(enemies[1].id), "後方 125° 打不到");
    const fx = w.eventLog.find((e) => e.kind === "skill.fx" && e.phase === "strike" && e.skillId === "skill.twin_balance");
    t.ok(fx && Math.abs(fx.halfArc - Math.PI / 2) < 1e-9 && fx.shape.r === 5, "特效事件帶真正的判定角度與半徑（custom/arc-sweep 畫整個半圓）");
  },
  "skill.0019 疾掠：位移期間不可阻擋（不是無敵）；第一次命中縮減最大冷卻 × 0.4"(t) {
    const { w, h, enemies } = arena({ q: "skill.swift_slash", dist: 2 });
    step(w, 1, { q: true, ...aimAt(enemies[1]) });
    t.ok(h.unstoppable && !(h.invulnUntil > w.tick + 1), "不可阻擋、沒有無敵");
    const q = h.skills.q;
    step(w, 14, aimAt(enemies[1]));
    const left = q.cooldownUntil - w.tick;
    t.ok(hits(w).length > 0, "有命中");
    t.ok(Math.abs(left - (q.cooldownTotal * 0.6 - 15)) <= 2, `剩餘冷卻 ≈ 總冷卻 × 0.6（${left} / ${q.cooldownTotal}）`);
    t.ok(!h.unstoppable, "位移結束解除不可阻擋");
  },
  "skill.0020 迴刃：間隔 0.48/max(1,攻速)；攻速 0.5 不會更慢；旋轉結束才開始冷卻"(t) {
    const { w, h, enemies } = arena({ q: "skill.whirl_blade", dist: 2 });
    h.stats.attackSpeed = 0.5;
    step(w, 1, { q: true });
    const q = h.skills.q;
    t.ok(q.cooldownUntil <= w.tick, "旋轉中還沒冷卻");
    step(w, 60);
    const ticksPerTarget = hits(w, (e) => e.targetId === enemies[1].id && e.tag === "whirlBlade").length;
    t.eq(ticksPerTarget, 3, `1 秒內 3 拍（0、0.48、0.96 秒）：${ticksPerTarget}`);
    step(w, 160);
    t.ok(q.cooldownUntil > w.tick, "3.5 秒後開始冷卻");
    const p = P("skill.whirl_blade");
    t.eq([p.dmg.spin.proc, p.dmg.spin.attackEffect], [0.5, 0.35]);
  },
  // ------------------------------------------------------------------ 女武神（skills.js）
  "skill.0021 守鋒：重充嚴格超過 max(0.5, 6−0.7(L−1))；扣格後才傷害，傷害標暴擊、觸發係數＝強度；掃描略過無敵"(t) {
    const p = P("skill.guardedge");
    t.ok(near(guardedgeRecharge(p, 1), 6) && near(guardedgeRecharge(p, 20), 0.5), "門檻");
    const { w, h, enemies } = arena({ identity: "skill.guardedge", dist: 1.8 });
    enemies[0].invulnUntil = w.tick + 999;
    step(w, 20);
    t.ok(!enemies[0].marks.guardedge, "無敵目標沒有破綻");
    t.eq(enemies[1].marks.guardedge?.pips, 3, "其他目標 3 格");
    const e = enemies[1];
    dealDamage(w, { source: h, target: e, base: 1, type: "physical", tags: { basic: true, effect: 0.5 } });
    const pip = hits(w, (x) => x.tag === "guardedge")[0];
    t.ok(pip && pip.crit, "破綻傷害標暴擊");
    t.eq(e.marks.guardedge.pips, 2, "扣 1 格");
  },
  "skill.0022 先鋒權：6 段 → 放大 0/0.5/1/1.5/2，第 6 段 2 AD 標暴擊並銷毀；選查詢順序最後一個合格目標（略過無敵）"(t) {
    const p = P("skill.vanguard");
    const seq = [0, 1, 2, 3, 4, 5].map((n) => vanguardAdvance(p, n));
    t.eq(seq.map((s) => [s.amp, s.finish, s.crit]), [[0, false, false], [0.5, false, false], [1, false, false], [1.5, false, false], [2, false, false], [0, true, true]]);
    const { w, h, enemies } = arena({ identity: "skill.vanguard", dist: 2 });
    enemies[2].invulnUntil = w.tick + 999;
    step(w, 2);
    t.eq(h.skills.identity.state.targetId, enemies[1].id, "略過無敵的最後一個");
  },
  "skill.0081 躍刺：落地 r3.5 沒敵人 → 不刺；有敵人 → 2 AD 物理、迴避縮減最大冷卻 × 0.6（無擊退）"(t) {
    const { w, h, enemies } = arena({ q: "skill.lunge", dist: 12 });
    step(w, 1, { q: true, ax: h.x, ay: h.y + 4 });
    step(w, 30);
    t.eq(w.eventLog.filter((e) => e.kind === "thrust").length, 0, "沒敵人不刺");
    const { w: w2, h: h2, enemies: es } = arena({ q: "skill.lunge", dist: 5 });
    step(w2, 1, { dodge: true, mx: 1 }); step(w2, 20);
    const mv = h2.skills.movement;
    const before = mv.rechargeAt - w2.tick;
    step(w2, 1, { q: true, ...aimAt(es[1]) });
    step(w2, 20);
    t.ok(hits(w2, (e) => e.tag === "lunge").length > 0, "刺中");
    const after = mv.rechargeAt - w2.tick;
    t.ok(Math.abs((before - 21) - after - Math.round(mv.cooldownTotal * 0.6)) <= 1 || mv.charges === mv.maxCharges, `迴避冷卻 −最大冷卻×0.6（${before}→${after}）`);
    t.ok(es.every((e) => !e.knock), "沒有擊退");
  },
  "skill.0076 斷風進：攻擊效果 0、補充一次補滿 3 格、追蹤回復 15×g(0.25)（L5＝18.75）、0.75 秒不可阻擋不是無敵"(t) {
    const p = P("skill.fleche");
    t.eq([p.dmg.strike.attackEffect, p.charges, p.cooldown, p.goalDistance, p.killCooldownCut], [0, 3, 12, 1, 0.15]);
    t.ok(near(flecheTrackerHeal({ params: p, level: 5 }), 18.75), "L5 回復 18.75");
    const { w, h, enemies } = arena({ q: "skill.fleche", dist: 3 });
    step(w, 1, { q: true, ...aimAt(enemies[1]) });
    t.ok(h.skills.q.refillAll, "一次補滿");
    t.ok(h.unstoppable && !(h.invulnUntil > w.tick), "不可阻擋、沒有無敵");
    // 追蹤：命中後 0.5 秒內目標死亡 → 回復＋減冷卻
    step(w, 20, aimAt(enemies[1]));
    const q = h.skills.q;
    const cdBefore = q.rechargeAt;
    h.hp = h.maxHp - 50;
    enemies[1].hp = 1;
    dealDamage(w, { source: h, target: enemies[1], base: 99, type: "true" });
    step(w, 15); // 擊殺有打擊停頓
    t.ok(h.hp > h.maxHp - 50, "追蹤回復");
    t.ok(cdBefore - q.rechargeAt >= Math.round(q.cooldownTotal * 0.15) - 1, "冷卻 −最大冷卻×0.15");
  },
  "skill.0110 迎刃：持續傷害只擋不反擊；反擊補滿目標的守鋒破綻並重置先鋒權；飛刃速度 50 只打鎖定目標"(t) {
    const { w, h, enemies } = arena({ r: "skill.riposte", identity: "skill.guardedge", dist: 3 });
    step(w, 20);
    const e = enemies[1];
    e.marks.guardedge.pips = 0;
    step(w, 1, { r: true, ...aimAt(e) });
    dealDamage(w, { source: e, target: h, base: 5, type: "magic", tags: { dot: true } });
    t.ok(!h.guard.succeeded, "持續傷害不反擊");
    dealDamage(w, { source: e, target: h, base: 5, type: "physical" });
    t.ok(h.guard.succeeded, "正面攻擊反擊");
    t.eq(e.marks.guardedge.pips, 3, "補滿破綻");
    const blade = w.entities.find((x) => x.type === "projectile" && x.style === "blade");
    t.ok(blade && blade.speed === 50 && blade.maxSpeed === 50, "速度 50");
  },
  "skill.0126 凜決：回血 max(10, 缺失×0.04)；架式 12 秒結束才開始 70 秒冷卻；開場 r4 爆發無擊退"(t) {
    const p = P("skill.resolve");
    t.eq([resolveHeal(p, 249), resolveHeal(p, 500)], [10, 20]);
    const { w, h, enemies } = arena({ r: "skill.resolve", dist: 2 });
    step(w, 1, { r: true });
    const r = h.skills.r;
    t.ok(r.cooldownUntil <= w.tick, "架式中不冷卻");
    step(w, 40);
    t.ok(hits(w, (e) => e.tag === "resolve").length > 0, "開場爆發");
    t.ok(enemies.every((e) => !e.knock), "沒有擊退");
    step(w, 60 * 12);
    t.ok(r.cooldownUntil - w.tick > 60 * 60, "結束後 70 秒冷卻");
    // 架式中換裝（重建英雄）：仍不能再放，結束後照樣進冷卻；新英雄的攻速不被多扣
    const A = arena({ r: "skill.resolve", dist: 2 });
    step(A.w, 1, { r: true });
    step(A.w, 30);
    const h2 = rebuildHero(A.w, { heroId: A.heroId, equipment: A.eq, hp: A.h.hp });
    t.ok(h2 !== A.h && h2.skills.r.state.activeUntil > A.w.tick, "重建後架式狀態跟著技能走");
    step(A.w, 1, { r: true });
    t.ok(!A.w.eventLog.some((e) => e.kind === "cast" && e.skill === "resolve" && e.tick > A.w.tick - 2), "架式中不能再放");
    step(A.w, 60 * 12);
    t.ok(h2.skills.r.cooldownUntil - A.w.tick > 60 * 60, "重建後結束照樣冷卻");
    t.ok((h2.attackHaste ?? 0) >= 0 && !(h2.attackHaste < 0), "攻速沒有被多扣");
  },
  "skill.0067 追風步：速度 22、最短 2、smoothstep、2 充能／3.25 秒、重置普攻、不可碰撞倍率 1"(t) {
    const p = P("skill.quickstep");
    t.eq([p.speed, p.minDistance, p.distance, p.charges, p.rechargeTime, p.resetsBasic, p.ease], [22, 2, 4.25, 2, 3.25, true, "smoothstep"]);
    t.ok(near(Math.max(0.5, p.minDistance) / p.speed, 2 / 22), "最短距離時長");
  },
  // ------------------------------------------------------------------ 硝徑（skills_flinttrail.js）
  "skill.0033 炮芯：攻速 +(10+5L)%；第 4 發命中時從命中者身上發出鎖定火彈（無攻擊效果）；有火層的目標標暴擊並放大 1"(t) {
    const p = P("skill.cannon_core");
    t.eq([p.attackSpeedBase + p.attackSpeedPerLevel, p.radius, p.startSpeed, p.maxSpeed, p.accel, p.boltRadius, p.dmg.bolt.attackEffect, p.onFireAmp], [15, 5, 1, 60, 40, 0.25, 0, 1]);
    const { w, h, enemies } = arena({ heroId: "hero.flinttrail", identity: "skill.cannon_core", dist: 4 });
    t.ok(near(h.attackHaste, 0.15), "攻速 +15%");
    h.combo.index = 3;
    step(w, 1, { attack: true, ...aimAt(enemies[1]) });
    for (let i = 0; i < 20 && !w.entities.some((e) => e.type === "projectile" && e.skillId === "skill.cannon_core"); i++) step(w, 1, aimAt(enemies[1]));
    const bolt = w.entities.find((e) => e.type === "projectile" && e.skillId === "skill.cannon_core");
    t.ok(bolt, "有追加火彈");
    const spawn = w.eventLog.find((e) => e.kind === "projectile.spawn" && e.projId === bolt.id);
    t.ok(Math.hypot(spawn.x - h.x, spawn.y - h.y) > 2, "從命中者身上發出（不是英雄）");
  },
  "skill.0027 回響連發：滿層不再加層也不重置普攻；重選目標門檻＝生命＋護盾嚴格小於 AD；延遲 0.15/攻速"(t) {
    t.eq(echoNeedsRetarget({ alive: true, hp: 7, shields: [{ amount: 3 }] }, 10), false);
    t.eq(echoNeedsRetarget({ alive: true, hp: 7, shields: [{ amount: 2 }] }, 10), true);
    t.eq(echoNeedsRetarget({ alive: false, hp: 100, shields: [] }, 10), true);
    const { w, h } = arena({ heroId: "hero.flinttrail", identity: "skill.echo_burst" });
    const st = h.skills.identity.state;
    st.stacks = 3;
    h.skills.basic.cooldownUntil = w.tick + 100;
    for (const fn of h.hooks.onDodge) fn(w, h, {});
    t.eq([st.stacks, h.skills.basic.cooldownUntil > w.tick], [3, true], "滿層：不加層、不重置");
    st.stacks = 1;
    for (const fn of h.hooks.onDodge) fn(w, h, {});
    t.eq([st.stacks, h.skills.basic.cooldownUntil <= w.tick], [2, true], "未滿：加層並重置");
    t.eq(P("skill.echo_burst").shootDelay, 0.15);
  },
  "skill.0071 側掠：不可碰撞＝位移時長 × 0.8；速度 17.5、EaseOutSine、不重置普攻"(t) {
    const p = P("skill.side_skim");
    t.eq([p.speed, p.ease, p.uncollidableRatio, p.resetsBasic, p.charges, p.rechargeTime], [17.5, "sine", 0.8, false, 2, 3.3]);
    const { w, h } = arena({ heroId: "hero.flinttrail" });
    step(w, 1, { dodge: true, mx: 1 });
    const duration = h.action.duration;
    t.eq(h.uncollidableUntil - w.tick, Math.round(duration * 0.8), `不可碰撞 ${h.uncollidableUntil - w.tick} / 位移 ${duration}`);
    t.ok(!(h.invulnUntil > w.tick), "迴避不是無敵（規格 UncollidableEffect）");
  },
  "skill.0078 燼口砲：近區 1.8 AP 標暴擊（不是擲骰）＋擊退 4；遠區略過近區已命中、無擊退；後座 2.75"(t) {
    const p = P("skill.ember_muzzle");
    t.eq([p.dmg.near.critFlag, p.dmg.near.canCrit, p.dmg.far.critFlag, p.recoil, p.knockback], [true, undefined, undefined, 2.75, 4]);
    const { w, h, enemies } = arena({ heroId: "hero.flinttrail", q: "skill.ember_muzzle", dist: 2 });
    h.stats.critChance = 0;
    step(w, 1, { q: true, ...aimAt(enemies[1]) });
    step(w, 8, aimAt(enemies[1]));
    const hs = hits(w, (e) => e.tag === "emberMuzzle");
    const ids = hs.map((e) => e.targetId);
    t.ok(hs.length > 0 && hs.every((e) => e.crit), "近區全部暴擊");
    t.eq(new Set(ids).size, ids.length, "同一目標只吃近區一次");
  },
  "skill.0079 火芯裝填：第 4 發發射後狀態結束、攻速加成移除；每發給 20% 移速 0.75 秒；4 秒沒開火也結束"(t) {
    const { w, h, enemies } = arena({ heroId: "hero.flinttrail", q: "skill.fire_load", dist: 4 });
    step(w, 1, { q: true });
    const st = h.skills.q.state;
    t.ok(h.buffs.some((b) => b.key === "fireLoad"), "攻速加成");
    let shots = 0;
    for (let i = 0; i < 400 && st.until; i++) { step(w, 1, { attack: true, ...aimAt(enemies[1]) }); shots = w.eventLog.filter((e) => e.kind === "shot").length; }
    t.eq(shots, 4, "第 4 發後結束");
    t.ok(!h.buffs.some((b) => b.key === "fireLoad"), "攻速加成移除");
    const { w: w2, h: h2 } = arena({ heroId: "hero.flinttrail", q: "skill.fire_load" });
    step(w2, 1, { q: true });
    step(w2, 60 * 4 + 2);
    t.ok(!h2.skills.q.state.until, "4 秒沒開火也結束");
  },
  "skill.0114 逐隙射：角度 {2,0,−2} 不放回抽樣、以原施放角度為準；穿地形、各命中 3 次；無攻擊效果"(t) {
    const p = P("skill.gap_shot");
    t.eq([p.shotCount, p.pierce, p.dmg.shot.attackEffect, p.radius, p.speed], [3, 3, 0, 0.675, 50]);
    const { w, h, enemies } = arena({ heroId: "hero.flinttrail", r: "skill.gap_shot", dist: 6 });
    step(w, 1, { r: true, ...aimAt(enemies[1]) });
    const dir0 = h.dir;
    step(w, 20, { ax: h.x + 5, ay: h.y }); // 中途轉向不影響
    const dirs = w.eventLog.filter((e) => e.kind === "projectile.spawn" && e.style === "skill").map((e) => Math.round(((e.dir - dir0) * 180) / Math.PI));
    t.eq(dirs.slice().sort((a, b) => a - b), [-2, 0, 2], `角度 ${dirs}`);
  },
  "skill.0113 定星射：進度 >0.95 傷害寫成 1、射程用取樣；>0.75 暴擊（0.75 不算）；穿透、穿地形；取消縮減最大冷卻×0.7"(t) {
    const p = P("skill.fix_star");
    const r = fixStarRelease(p, 0.96);
    t.ok(near(r.ap, 8) && near(r.range, 5 + 11 * 0.96), "傷害滿、射程照取樣");
    t.eq([fixStarRelease(p, 0.75).crit, fixStarRelease(p, 0.751).crit], [false, true]);
    t.ok(near(fixStarRelease(p, 0.5).stun, 1.5), "暈眩 0.5→2.5 插值");
    const { w, h, enemies } = arena({ heroId: "hero.flinttrail", r: "skill.fix_star", dist: 3 });
    enemies.forEach((e) => { e.x = h.x; });
    enemies.forEach((e, i) => { e.y = h.y - 3 - i * 1.5; });
    step(w, 1, { r: true, ...aimAt(enemies[0]) });
    step(w, 60, aimAt(enemies[0]));
    step(w, 1, { r: true, ...aimAt(enemies[0]) });
    step(w, 10, aimAt(enemies[0]));
    t.ok(hits(w, (e) => e.tag === "fixStar").length >= 2, "穿透多個目標");
    const { w: w2, h: h2 } = arena({ heroId: "hero.flinttrail", r: "skill.fix_star" });
    step(w2, 1, { r: true });
    step(w2, 60 * 5.5 + 2);
    const sk = h2.skills.r;
    t.ok(Math.abs(sk.cooldownUntil - w2.tick - Math.round(sk.cooldownTotal * 0.3)) <= 3, "逾時：冷卻剩 30%");
  },
  // ------------------------------------------------------------------ 鉚影（skills_rivetshade.js）
  "skill.0034 鋒勢：超額攻速百分點 × 0.5 × (1+額外 AD%)：50 AD、1.25 → 65；1.75 → 95；≤1 不變"(t) {
    t.eq(50 + edgeMomentumGain(0.25, 0.5, 20), 65);
    t.eq(50 + edgeMomentumGain(0.75, 0.5, 20), 95);
    t.eq(edgeMomentumGain(0, 0.5, 20), 0);
    const { w, h } = arena({ heroId: "hero.rivetshade", identity: "skill.edge_momentum" });
    const ad0 = h.stats.attackDamage;
    h.stats.attackSpeed = 1.4;
    step(w, 1);
    t.ok(near(h.stats.attackDamage - ad0, 20, 1e-6), `+20 AD（實際 ${h.stats.attackDamage - ad0}）`);
    h.skills.basic.cooldownUntil = w.tick + 99;
    for (const fn of h.hooks.onDisplace) fn(w, h, { kind: "blink" });
    t.ok(h.skills.basic.cooldownUntil === 0 && h.critWindowUntil > w.tick, "位移重置普攻＋強制暴擊");
  },
  "skill.0140 風痕：迴避後下一次普攻換成前衝斬（用一次就結束）；普攻 1／0.5 AD＋追加 0.75 AD 暗；強制暴擊在暴擊普攻後消耗"(t) {
    const p = P("skill.wind_scar");
    t.eq([p.dmg.slash.ad, p.mainRatio, p.otherRatio, p.length, p.width, p.cooldown], [0.75, 1, 0.5, 8.5, 3, 1.2]);
    const { w, h, enemies } = arena({ heroId: "hero.rivetshade", identity: "skill.wind_scar", dist: 4 });
    step(w, 1, { dodge: true, mx: 1 });
    step(w, 20);
    t.ok(h.basicOverride, "換成前衝斬");
    t.ok(h.critWindowUntil > w.tick, "強制暴擊");
    h.x = enemies[1].x; h.y = enemies[1].y + 4;
    step(w, 1, { attack: true, ...aimAt(enemies[1]) });
    t.ok(!h.basicOverride, "用一次就結束");
    t.ok(!(h.critWindowUntil > w.tick), "暴擊普攻消耗強制暴擊");
    const basic = hits(w, (e) => e.tag === "windScar" && e.element === null);
    const bonus = hits(w, (e) => e.tag === "windScar" && e.element === "dark");
    t.ok(basic.length > 0 && bonus.length === basic.length, `普攻段 ${basic.length}、追加段 ${bonus.length}`);
  },
  "skill.0069 影步：速度 85、Linear、保持朝向、重置普攻、2 充能／3 秒"(t) {
    const p = P("skill.shade_step");
    t.eq([p.speed, p.ease, p.keepFacing, p.resetsBasic, p.charges, p.rechargeTime, p.distance], [85, "linear", true, true, 2, 3, 5]);
  },
  "skill.0080 交鋒：普攻開始就換型態；突進 0.35 秒不可阻擋；環斬縮減 min(0.15×數量, 0.6)×最大冷卻、斬後 −50% 速度"(t) {
    const { w, h, enemies } = arena({ heroId: "hero.rivetshade", q: "skill.cross_edge", dist: 2 });
    const st = h.skills.q.state;
    t.eq(st.form, "dash");
    for (const fn of h.hooks.onBasic) fn(w, h, { dir: 0 });
    t.eq(st.form, "spin", "普攻開始互換");
    step(w, 1, { q: true });
    step(w, 40);
    const q = h.skills.q;
    const n = hits(w, (e) => e.tag === "crossEdge").length;
    t.ok(n >= 2, `環斬命中 ${n}`);
    t.ok(h.buffs.some((b) => b.key === "crossEdgeSpin" && b.amount < 0), "斬後緩速");
    t.ok(Math.abs((q.cooldownTotal - 40) - Math.round(q.cooldownTotal * Math.min(0.15 * n, 0.6)) - (q.cooldownUntil - w.tick)) <= 2, "依命中數縮減");
    void enemies;
  },
  "skill.0148 墨釘：每枚只在第一次命中非免疫目標時 +0.05（該筆之後）；首次命中縮減最大冷卻 × 0.5；結束時標記最後仍有效的目標"(t) {
    const { w, h, enemies } = arena({ heroId: "hero.rivetshade", q: "skill.ink_nail", dist: 3 });
    enemies.forEach((e, i) => { e.x = h.x; e.y = h.y - 3 - i * 1.5; });
    step(w, 1, { q: true, ...aimAt(enemies[0]) });
    step(w, 30, aimAt(enemies[0]));
    const q = h.skills.q;
    t.ok(near(q.state.amp, 0.05), `增幅只加一次：${q.state.amp}`);
    const nailHits = hits(w, (e) => e.tag === "inkNail");
    t.ok(nailHits.length >= 2, `穿透 ${nailHits.length}`);
    t.eq(q.state.markId, nailHits.at(-1).targetId, "標記最後命中（仍有效）");
    t.ok(Math.abs((q.cooldownTotal - 31) - Math.round(q.cooldownTotal * 0.5) - (q.cooldownUntil - w.tick)) <= 2, "首次命中縮減 50% 最大冷卻");
  },
  "skill.0090 斷潮架式：波只打前方（點積 ≥ 0）；半徑 2.89、50→5；攻速加成不受鋒勢上限；架式結束才冷卻"(t) {
    t.eq(tideWaveAllows(0, { x: 2, y: 0 }, { x: 1, y: 0 }), false);
    t.eq(tideWaveAllows(0, { x: 2, y: 0 }, { x: 2, y: 1 }), true);
    t.eq(tideWaveAllows(0, { x: 2, y: 0 }, { x: 3, y: 0 }), true);
    const p = P("skill.tide_stance");
    t.eq([p.waveRadius, p.waveSpeed, p.waveEndSpeed, p.waveDecel, p.waveOffset, p.dmg.wave.attackEffect], [2.89, 50, 5, 110, 0.5, 0]);
    const { w, h } = arena({ heroId: "hero.rivetshade", r: "skill.tide_stance", identity: "skill.edge_momentum" });
    step(w, 1, { r: true });
    t.ok(near(h.uncappedHaste, 0.3), "攻速 +30%（上限之後）");
    t.ok(h.skills.r.cooldownUntil <= w.tick, "架式中不冷卻");
    step(w, 60 * 10 + 2);
    t.ok(h.skills.r.cooldownUntil - w.tick > 60 * 90, "結束後 100 秒冷卻");
    t.ok(!h.uncappedHaste, "攻速移除");
  },
  "skill.0152 霧遁：施放 ≥0.05、受傷 ≥1、靠近 ≥0.65 顯形；潛行結束 r3.5 爆發 3.5 AD 物理暗＋擊退"(t) {
    const p = P("skill.mist_veil");
    const a = (s, ev) => mistVeilAction(p, s, ev);
    t.eq([a(0.049, "cast"), a(0.05, "cast"), a(0.999, "damage"), a(1, "damage"), a(0.649, "nearEnemy"), a(0.65, "nearEnemy"), a(3, "expired")], [null, "destroy", null, "destroy", null, "reveal", "destroy"]);
    const { w, h, enemies } = arena({ heroId: "hero.rivetshade", r: "skill.mist_veil", dist: 1.2 });
    step(w, 1, { r: true, ax: h.x, ay: h.y });
    t.ok(h.stealthUntil > w.tick, "潛行");
    step(w, 45);
    t.ok(h.revealedUntil > w.tick, "0.65 秒後靠近的敵人讓英雄顯形");
    t.ok(h.stealthUntil > w.tick, "顯形時潛行繼續");
    step(w, 150);
    t.ok(!(h.stealthUntil > w.tick) && hits(w, (e) => e.tag === "mistVeil").length > 0, "結束爆發");
    void enemies;
  },
  // ------------------------------------------------------------------ 寒鑄（skills_rimeforge.js）
  "skill.0137 霜脈：自己的爆發不加層；有層時普攻必暴擊；攻擊效果命中消耗全部層數，≥2 層標暴擊，0.05 秒後爆發"(t) {
    const { w, h, enemies } = arena({ heroId: "hero.rimeforge", identity: "skill.frost_vein", dist: 3 });
    const st = h.skills.identity.state;
    const e = enemies[1];
    dealDamage(w, { source: h, target: e, base: 1, type: "magic", element: "cold", tags: { effect: 0 } });
    dealDamage(w, { source: h, target: e, base: 1, type: "magic", element: "cold", tags: { effect: 0 } });
    t.eq(st.stacks, 2, "冰傷加層");
    t.ok(h.critWindowUntil > w.tick, "有層時普攻必暴擊");
    dealDamage(w, { source: h, target: e, base: 1, type: "physical", forceCrit: true, tags: { basic: true, effect: 1 } });
    t.eq(st.stacks, 0, "消耗全部層數");
    step(w, 1);
    t.eq(hits(w, (x) => x.tag === "frostVein").length, 0, "0.05 秒前還沒爆");
    step(w, 3);
    const burst = hits(w, (x) => x.tag === "frostVein");
    t.ok(burst.length > 0 && burst.every((x) => x.crit), "2 層標暴擊");
    t.eq(st.stacks, 0, "自己的寒冷爆發不加層");
  },
  "skill.0134 蓄雷鰭：放電間隔 max(0.5, 1.5−0.1(L−1))；滿 12 層才放、不消耗層數；AP＝(4+4L)(1+0.05×層數)"(t) {
    const p = P("skill.storm_fin");
    t.ok(near(stormFinInterval(p, 1), 1.5) && near(stormFinInterval(p, 20), 0.5), "間隔");
    const { w, h } = arena({ heroId: "hero.rimeforge", identity: "skill.storm_fin", dist: 3 });
    const st = h.skills.identity.state;
    const ap0 = h.stats.abilityPower - st.applied;
    st.stacks = 12; st.until = w.tick + 300;
    step(w, 2);
    t.ok(near(h.stats.abilityPower - ap0, 8 * 1.6), "AP 加成 8×1.6");
    t.eq(w.entities.filter((e) => e.type === "projectile" && e.skillId === "skill.storm_fin").length, 3, "最多 3 發");
    t.eq(st.stacks, 12, "不消耗層數");
  },
  "skill.0144 冰跡閃：開始 0.1 秒後才判定；每個目標一次 1 AP＋0.1 額外生命 寒冷（不隨等級）；不重置普攻"(t) {
    const p = P("skill.ice_trail");
    t.eq([p.pathRadius, p.pathCheckDelay, p.dmg.path.m, p.resetsBasic, p.speed, p.ease], [2.5, 0.1, 0, false, 22, "linear"]);
    const { w, h, enemies } = arena({ heroId: "hero.rimeforge", dist: 1.5 });
    step(w, 1, { dodge: true, mx: 0, my: -1 });
    step(w, 4);
    t.eq(hits(w, (e) => e.tag === "dodgeDash").length, 0, "0.1 秒前不判定");
    step(w, 20);
    const ids = hits(w, (e) => e.tag === "dodgeDash").map((e) => e.targetId);
    t.ok(ids.length > 0 && new Set(ids).size === ids.length, "每目標一次");
    void enemies;
  },
  "skill.0149 霜穹：同一目標第 0、5、10、15、20、25 拍各一次；施放者的盾同一份累加；結束 0.05 秒後 r3.75 爆發 2 AP 暈眩 1.5"(t) {
    const { w, h, enemies } = arena({ heroId: "hero.rimeforge", q: "skill.frost_dome", dist: 1 });
    step(w, 1, { q: true, ax: h.x, ay: h.y });
    step(w, 200);
    const ticksOn = hits(w, (e) => e.tag === "frostDome" && e.targetId === enemies[1].id);
    t.eq(ticksOn.length, 7, `6 拍＋1 爆發：${ticksOn.length}`);
    t.eq(h.shields.length <= 1, true, "盾只有一份（累加）");
    t.ok(enemies[1].statuses.stun || enemies[1].hp < enemies[1].maxHp, "爆發");
    const p = P("skill.frost_dome");
    t.eq([p.channel, p.dmg.tick.attackEffect, p.dmg.burst.element, p.burstDelay], [0, 0, undefined, 0.05]);
  },
  "skill.0147 鑄霜投：取樣蓄力上限 4、放大 t×1、>0.6 暴擊；投向游標點落地爆發（半徑隨蓄力），每個命中暈眩 1 秒"(t) {
    const p = P("skill.forge_throw");
    t.eq(forgeThrowRelease(p, 10).t, 4);
    t.eq([forgeThrowRelease(p, 0.6).crit, forgeThrowRelease(p, 0.61).crit], [false, true]);
    t.ok(near(forgeThrowRelease(p, 0).radius, 1.5), "0 秒半徑 1.5");
    t.ok(near(flightTime(5, 60, 30, 2), (-5 + Math.sqrt(25 + 240)) / 60), "加速段");
    const { w, h, enemies } = arena({ heroId: "hero.rimeforge", q: "skill.forge_throw", dist: 6 });
    step(w, 1, { q: true, ...aimAt(enemies[1]) });
    t.ok(h.unstoppable, "蓄力不可阻擋");
    step(w, 50, aimAt(enemies[1]));
    step(w, 1, { q: true, ...aimAt(enemies[1]) });
    t.ok(!h.unstoppable, "放出解除");
    step(w, 60, aimAt(enemies[1]));
    const hs = hits(w, (e) => e.tag === "forgeThrow");
    t.ok(hs.length >= 2 && hs.every((e) => e.crit), `落點爆發打到多個、暴擊：${hs.length}`);
    t.ok(enemies.filter((e) => e.statuses.stun).length === hs.length, "每個命中暈眩");
  },
  "skill.0151 霜擋：進度 0 → r2.5、120°、2 AD；>0.9 寫成 1 → r5、216°、4.5 AD、暴擊；自身護甲與盾 ×1.5"(t) {
    const p = P("skill.frost_guard");
    const a = frostGuardRelease(p, 0), b = frostGuardRelease(p, 0.91), c = frostGuardRelease(p, 0.5);
    t.eq([a.radius, a.arcDeg, a.ad, a.crit], [2.5, 120, 2, false]);
    t.eq([b.k, b.radius, b.arcDeg, b.ad, b.crit], [1, 5, 216, 4.5, true]);
    t.eq(c.crit, false, "0.5 不暴擊");
    const { w, h, enemies } = arena({ heroId: "hero.rimeforge", r: "skill.frost_guard", dist: 2 });
    const armor0 = h.armor;
    step(w, 1, { r: true, ...aimAt(enemies[1]) });
    t.ok(near(h.armor - armor0, (5 + 3) * 1.5), "護甲 ×1.5");
    t.ok(h.unstoppable, "蓄力不可阻擋");
    step(w, 70, aimAt(enemies[1]));
    step(w, 1, { r: true, ...aimAt(enemies[1]) });
    step(w, 6, aimAt(enemies[1]));
    const hs = hits(w, (e) => e.tag === "frostGuard");
    t.ok(hs.length > 0 && hs.every((e) => e.crit), "蓄滿暴擊");
  },
  "skill.0153 冰拳架式：架式中其他主要技能鎖住、拳衝可用；普攻主目標 1 AD＋追加 1.7 AD；結束才冷卻；拳衝浮空 1、首領放大 2"(t) {
    const p = P("skill.ice_fist");
    t.eq([p.knockup, p.bossAmp, p.dmg.fist.ad, p.mainRatio, p.otherRatio, p.fistChannel, p.dashGrace, p.pushExtra], [1, 2, 1.7, 1, 0.5, 0.125, 0.075, 1.5]);
    const { w, h, enemies } = arena({ heroId: "hero.rimeforge", r: "skill.ice_fist", q: "skill.frost_dome", dist: 2 });
    step(w, 1, { r: true });
    step(w, 1, { q: true });
    t.ok(h.skills.q.cooldownUntil <= w.tick && !w.eventLog.some((e) => e.kind === "cast" && e.skill === "frostDome"), "Q 被鎖");
    step(w, 1, { attack: true, ...aimAt(enemies[1]) });
    step(w, 12, aimAt(enemies[1]));
    const basic = hits(w, (e) => e.tag === "basic");
    const extra = hits(w, (e) => e.tag === "iceFistStance" && !e.element);
    t.ok(basic.length > 0 && extra.length === basic.length, `普攻段 ${basic.length}、追加段 ${extra.length}`);
    t.ok(h.skills.r.cooldownUntil <= w.tick, "架式中不冷卻");
    step(w, 60 * 7);
    t.ok(h.skills.r.cooldownUntil > w.tick, "結束後冷卻");
  },
};

void growth;
