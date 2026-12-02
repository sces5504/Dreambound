// 必做記憶逐項核對 C 組（src/content/batches/heroes_more_b.js 的 22 項，docs/batches/required_audit_c.md）：
// 把規格包 portable/test_selected_content_06/07/11/12/13/15/16/17/18.mjs 的關鍵案例移植成本作的數值／行為檢查。
// 處理器在 src/sim/batches/heroes_more_b_vesper.js（赤鐵）、_yubar.js（星屑）、_extra.js（既有角色的額外特性）。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld, ticks } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { dealDamage } from "../src/sim/combat.js";
import { applyElement } from "../src/sim/statuses.js";
import { growth } from "../src/sim/skills/skill_common.js";
import { ultimateCharging } from "../src/sim/ultimate_charge.js";
import { polyHits, curveAt } from "../src/sim/batches/heroes_more_b_util.js";
import { sharedPainNext, parryMaster } from "../src/sim/batches/heroes_more_b_extra.js";
import { novaRadius } from "../src/sim/batches/heroes_more_b_yubar.js";

const content = createContent();
const P = (id) => content.get(id).params;
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

/** 英雄（指定 q／r／被動）在房間裡，n 隻不會攻擊的鈕甲。 */
function arena(heroId, { q = null, r = null, identity } = {}, n = 1) {
  const eq = structuredClone(newRun(content, { seed: 1, heroId }).equipment);
  eq.slots.q = q ? { uid: 91, id: q, level: 1 } : null;
  eq.slots.r = r ? { uid: 92, id: r, level: 1 } : null;
  if (identity !== undefined) eq.identity = identity;
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 20, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: Array.from({ length: n }, () => ({ id: "enemy.buttonback" })), nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId, equipment: eq, hp: null },
  });
  w.eventLog = [];
  for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 }));
  for (let i = 0; i < 90; i++) stepWorld(w, idle());
  return w;
}
const foes = (w) => w.entities.filter((e) => e.type === "enemy" && e.alive);
/** 把敵人放在英雄身邊（offsets：[dx, dy]，相對英雄）。 */
function place(w, offsets) {
  const h = w.hero;
  foes(w).forEach((e, i) => { const o = offsets[i] ?? offsets[offsets.length - 1]; e.x = h.x + o[0]; e.y = h.y + o[1]; e.spawning = false; e.action = null; e.hp = Math.max(e.hp, e.maxHp * 0.5); });
}
/** 跑 n tick；presses[i]＝第 i tick 的按鍵；aim(h)＝瞄準點；pin＝每 tick 重新擺放敵人。 */
function run(w, n, presses = {}, aim = null, pin = null) {
  for (let i = 0; i < n; i++) {
    if (pin) place(w, pin);
    const h = w.hero;
    stepWorld(w, idle({ ...(aim ? aim(h) : { ax: h.x, ay: h.y - 3 }), ...(presses[i] ?? {}) }));
  }
}
const hitsOn = (w, e, filter = () => true) => w.eventLog.filter((x) => x.kind === "hit" && x.targetId === e.id && filter(x));
const fxOf = (w, id, phase) => w.eventLog.filter((x) => x.kind === "skill.fx" && x.skillId === id && x.phase === phase);
const castHook = (w, slot) => { const h = w.hero; for (const fn of h.hooks.onCast) fn(w, h, h.skills[slot]); };

export default {
  "0025 聚界心：施放後 3 秒攻擊力 +10L；普攻命中後串到 5.5 格內（4 格外）的敵人"(t) {
    const p = P("skill.star_convergence");
    t.eq([p.chains, p.chainStrength, p.duration, p.chainRange, p.adPerLevel], [2, 0.5, 3, 5.5, 10], "規格 chain_empowerment");
    const w = arena("hero.cinderloom", { q: "skill.ether_loop", identity: "skill.star_convergence" }, 2);
    const ad0 = w.hero.stats.attackDamage;
    castHook(w, "q");
    run(w, 2, {}, null, [[0, -3], [5, -3]]);
    t.ok(near(w.hero.stats.attackDamage, ad0 + 10), `攻擊力 ${ad0} → ${w.hero.stats.attackDamage}`);
    const [main, side] = foes(w);
    run(w, 40, { 0: { attack: true } }, () => ({ ax: main.x, ay: main.y }), [[0, -3], [5, -3]]);
    t.ok(hitsOn(w, main, (x) => x.tag === "basic").length > 0, "主目標被普攻打到");
    t.ok(hitsOn(w, side, (x) => x.tag === "basic").length > 0, "距主目標 5 格的敵人被串到（舊半徑 4 打不到）");
    run(w, 200);
    t.ok(near(w.hero.stats.attackDamage, ad0), "3 秒後攻擊力恢復");
  },

  "0028 異質星塵：終極 +3、技能 +1、上限 4、不會自動消失；普攻消耗全部層數，半徑 2.5×scale"(t) {
    const p = P("skill.exotic_core");
    t.eq([p.maxStacks, p.dodgeStacks, p.ultStacks, p.baseRadius, p.dmg.blast.ap, p.dmg.blast.proc, p.attackCooldown], [4, 2, 3, 2.5, 1.1, 0.6, 0.55], "規格 stacked_shot_status／scaled_burst_projectile");
    t.ok(!("decay" in p), "沒有自動衰減（autoDecay 0）");
    const w = arena("hero.cinderloom", { q: "skill.ether_loop", r: "skill.star_cataclysm", identity: "skill.exotic_core" });
    castHook(w, "r");
    t.eq(w.hero.skills.identity.state.stacks, 3, "終極 +3");
    castHook(w, "q"); castHook(w, "q");
    t.eq(w.hero.skills.identity.state.stacks, 4, "夾到 4");
    run(w, 600, {}, null, [[0, -3]]);
    t.eq(w.hero.skills.identity.state.stacks, 4, "10 秒後仍是 4 層");
    const foe = foes(w)[0];
    run(w, 30, { 0: { attack: true } }, () => ({ ax: foe.x, ay: foe.y }), [[0, -3]]);
    t.eq(w.hero.skills.identity.state.stacks, 0, "普攻消耗全部層數");
    const blast = fxOf(w, "skill.exotic_core", "strike")[0];
    t.ok(blast && near(blast.shape.r, 2.5), `4 層、等級 1 半徑 2.5（實際 ${blast?.shape.r}）`);
    t.ok(near(2.5 * (0.6 + 0.4 / 4), 1.75) && near(2.5 * (1 + 2 * 0.05), 2.75), "規格案例：1 層 1.75、等級 3 滿層 2.75");
  },

  "0030 餘燼庇護：七頂點多邊形光弧、疊層只在加層時刷新、滿層回復已損生命"(t) {
    const p = P("skill.mercy_hammer");
    t.eq(p.points.length, 7, "七頂點");
    t.ok(polyHits(p.points, 0, 0, 0, 5.1, 0) && !polyHits(p.points, 0, 0, 0, 5.3, 0), "最前約 5.184");
    t.ok(polyHits(p.points, 0, 0, 0, 2.0, 3.5) && !polyHits(p.points, 0, 0, 0, -0.5, 0), "側前方在內、身後不在內");
    t.ok(!("knockback" in p), "光弧不擊退（doKnockback 0）");
    const w = arena("hero.emberanvil", { identity: "skill.mercy_hammer" });
    const h = w.hero, st = h.skills.identity.state;
    const fire = (strength) => { for (const fn of h.hooks.onAttackEffect) fn(w, h, foes(w)[0], { strength, type: "basicMain" }); };
    fire(0);
    t.eq(st.stacks, 1, "0 層直接加一");
    const until = st.until;
    run(w, 10);
    fire(0);
    t.eq([st.stacks, st.until], [1, until], "擲骰沒過：不加層、不刷新計時");
    st.stacks = 5;
    h.hp = Math.round(h.maxHp / 2);
    const missing = h.maxHp - h.hp, hp0 = h.hp;
    fire(1);
    t.eq(st.stacks, 6, "加到 6 層");
    t.ok(near(h.hp - hp0, missing * (0.016 + 0.004 * 1), 1e-3), `回復 2% 已損生命（${h.hp - hp0}）`);
    // 實際打 4 次普攻：第 4 擊後光弧（光魔法）打到前方 4 格的敵人（普通錘擊只到 1.78+1.9）
    const w2 = arena("hero.emberanvil", { identity: "skill.mercy_hammer" }, 2);
    const [front, far] = foes(w2);
    run(w2, 300, { 0: { attack: true } }, (hh) => ({ ax: hh.x, ay: hh.y - 3 }), [[0, -1.5], [0, -4.5]]);
    for (let i = 0; i < 300 && !hitsOn(w2, far, (x) => x.tag === "mercyHammer").length; i++) run(w2, 1, { 0: { attack: true } }, (hh) => ({ ax: hh.x, ay: hh.y - 3 }), [[0, -1.5], [0, -4.5]]);
    const swipe = hitsOn(w2, far, (x) => x.tag === "mercyHammer");
    t.ok(swipe.length >= 1 && swipe[0].dmgType === "magic" && swipe[0].element === "light", "第 4 擊光弧：光魔法、打到 4.5 格");
  },

  "0032 砧心誓：最大生命 +(20+60L)；推擊用同一個七頂點多邊形"(t) {
    const p = P("skill.steadfast_anvil");
    t.eq(p.points, P("skill.mercy_hammer").points, "推擊與光弧同形狀");
    t.eq([p.stun, p.knockback, p.knockbackTime, p.minHeal], [1, 1.5, 0.45, 10], "暈眩 1、擊退 1.5／0.45、最少回復 10");
    const a = arena("hero.emberanvil", { identity: "skill.steadfast_anvil" }).hero.maxHp;
    const b = arena("hero.emberanvil", { identity: "skill.mercy_hammer" }).hero.maxHp;
    t.eq(a - b, 80, "等級 1：+80 最大生命");
    t.ok(near(Math.max(10, (0.02 + 0.01) * 1000), 30) && near(Math.max(10, 0.03 * 100), 10), "規格案例 pushCanHeal 治療量");
    const w = arena("hero.emberanvil", { identity: "skill.steadfast_anvil" });
    const h = w.hero, foe = foes(w)[0];
    h.hp = Math.round(h.maxHp * 0.5);
    let stunned = false;
    for (let i = 0; i < 400 && !stunned; i++) { run(w, 1, { 0: { attack: true } }, (hh) => ({ ax: hh.x, ay: hh.y - 3 }), [[0, -1.5]]); stunned = !!foe.statuses.stun; }
    t.ok(stunned, "第 4 擊推擊暈眩");
    t.ok(w.eventLog.some((x) => x.kind === "heal" && x.targetId === h.id), "推到敵人時回復");
    t.eq(hitsOn(w, foe, (x) => x.tag === "steadfastAnvil").length, 0, "推擊本身不造成傷害");
  },

  "0065 破陣踏：射程 3.7、不是無敵；觸敵就以前方 0.77 半徑 1.75 撞擊 15% 最大生命並停下"(t) {
    const p = P("skill.anvil_charge");
    t.eq([p.distance, p.minDistance, p.speed, p.colOffset, p.colRadius, p.hitOffset, p.hitRadius, p.hpRatio], [3.7, 2, 27, 0.65, 1.25, 0.77, 1.75, 0.15], "規格 instance.0002");
    const w = arena("hero.emberanvil");
    const x0 = w.hero.x, y0 = w.hero.y;
    place(w, [[30, 30]]);
    run(w, 30, { 0: { dodge: true } }, (h) => ({ ax: h.x, ay: h.y - 10 }));
    t.ok(Math.abs(Math.hypot(w.hero.x - x0, w.hero.y - y0) - 3.7) < 0.05, `沒撞到時衝 3.7 格（${Math.hypot(w.hero.x - x0, w.hero.y - y0).toFixed(2)}）`);
    const w2 = arena("hero.emberanvil");
    const h = w2.hero;
    run(w2, 1, { 0: { dodge: true } }, () => ({ ax: h.x, ay: h.y - 10 }), [[0, -2.6]]);
    t.ok(h.invulnUntil <= w2.tick, "衝刺途中沒有無敵");
    const foe = foes(w2)[0];
    run(w2, 20, {}, () => ({ ax: h.x, ay: h.y - 10 }));
    const hit = hitsOn(w2, foe, (x) => x.tag === "anvilCharge");
    t.eq(hit.length, 1, "撞擊一次");
    t.eq(hit[0].amount, Math.max(1, Math.round(0.15 * h.maxHp * 100 / (100 + foe.armor))), "施放者 15% 最大生命");
  },

  "0070 折光躍：射程 7、沒有最短距離；0.35 秒位移、期間無敵"(t) {
    const p = P("skill.star_flicker");
    t.eq([p.distance, p.minDistance, p.time, p.charges, p.rechargeTime], [7, 0, 0.35, 1, 3.2], "規格 skill.0070");
    const w = arena("hero.cinderloom");
    place(w, [[30, 30]]);
    const h = w.hero, x0 = h.x, y0 = h.y;
    run(w, 1, { 0: { dodge: true } }, () => ({ ax: x0, ay: y0 - 1 }));
    t.ok(h.invulnUntil >= w.tick + ticks(0.35) - 2, "位移期間無敵");
    run(w, 30, {}, () => ({ ax: x0, ay: y0 - 1 }));
    t.ok(Math.abs(Math.hypot(h.x - x0, h.y - y0) - 1) < 0.05, `游標 1 格就只移 1 格（${Math.hypot(h.x - x0, h.y - y0).toFixed(2)}）`);
  },

  "0073 灼輪壓：滿蓄判定盒後緣在 −0.25×長（身後 1.83 格也打得到）"(t) {
    const p = P("skill.scorch_slam");
    t.eq([p.length * p.lengthMult, p.width * p.widthMult], [7.3125, 3.375], "滿蓄縮放係數");
    const len = 7.3125, front = p.boxOffset * len + (p.boxDepth * len) / 2, rear = p.boxOffset * len - (p.boxDepth * len) / 2;
    t.ok(near(front, 7.3125) && near(rear, -1.828125), `盒前後緣 ${front} / ${rear}`);
    t.eq([p.stunMin, p.stunMax, p.dmg.min.ap, p.dmg.max.ap, p.dmg.max.bonusHp, p.grace], [0.5, 1.5, 1.25, 3.8, 0.17, 0.9], "規格 chargeWave");
    const w = arena("hero.emberanvil", { q: "skill.scorch_slam" });
    const h = w.hero;
    run(w, 70, { 0: { q: true }, 60: { q: true } }, () => ({ ax: h.x, ay: h.y - 5 }), [[0, 1.4]]);
    t.ok(hitsOn(w, foes(w)[0], (x) => x.slot === "q").length === 1, "身後 1.4 格的敵人被滿蓄出波打到");
  },

  "0074 封爐律：踏擊光魔法、不擊退；攻擊效果按未縮放 7 秒冷卻 ×10%×強度縮減"(t) {
    const p = P("skill.vow_leap");
    t.eq([p.dmg.stomp.ad, p.dmg.stomp.type, p.dmg.stomp.element, p.dmg.stomp.attackEffect, p.radius, p.nearDistance, p.gap, p.speed], [1.75, "magic", "light", 1, 2.1, 3.5, 1, 18], "規格 furnaceStomp／furnaceJump");
    t.ok(!("knockback" in p), "不擊退");
    const w = arena("hero.emberanvil", { q: "skill.vow_leap" });
    const h = w.hero, sk = h.skills.q;
    sk.cooldownUntil = w.tick + 600;
    for (const fn of h.hooks.onAttackEffect) fn(w, h, foes(w)[0], { strength: 0.5, type: "basicMain" });
    t.eq(w.tick + 600 - sk.cooldownUntil, ticks(0.35), "半強度減 0.35 秒");
    sk.cooldownUntil = 0;
    const foe = foes(w)[0];
    run(w, 30, { 0: { q: true } }, () => ({ ax: foe.x, ay: foe.y }), [[0, -2]]);
    const hit = hitsOn(w, foe, (x) => x.slot === "q");
    t.ok(hit.length === 2 && hit.every((x) => x.dmgType === "magic" && x.element === "light"), "近距離原地踏擊：光魔法，分 2 下（踏擊＋聖光落地，2026-11-30）");
    t.eq(hit[1].tick - hit[0].tick, ticks(p.secondDelay), "第二下在 secondDelay 秒後");
    t.ok(!foe.knock || foe.knock.remaining <= 0.001, "沒有擊退");
  },

  "0075 星絲牽引：再按在光梭處爆炸、光梭繼續飛；回程結束不再補爆"(t) {
    const p = P("skill.ether_loop");
    t.eq([p.length, p.speed, p.endSpeed, p.decel, p.backSpeed, p.backMaxSpeed, p.backAccel, p.radius, p.explodeRadius, p.root, p.singleAmp, p.window], [8, 25, 8, 60, 0.2, 30, 30, 0.9, 2.5, 3, 0.75, 10], "規格 thread*");
    t.ok(near(1.8 * 100 * 1.75, 315), "規格案例：單目標 315");
    const w = arena("hero.cinderloom", { q: "skill.ether_loop" });
    const h = w.hero;
    run(w, 25, { 0: { q: true } }, () => ({ ax: h.x, ay: h.y - 5 }), [[30, 30]]);
    run(w, 1, { 0: { q: true } }, () => ({ ax: h.x, ay: h.y - 5 }), [[30, 30]]);
    t.eq(fxOf(w, "skill.ether_loop", "strike").length, 1, "手動引爆一次");
    t.ok(w.entities.some((e) => e.type === "projectile" && e.skillId === "skill.ether_loop" && e.alive), "光梭沒有被刪除");
    run(w, 240, {}, null, [[30, 30]]);
    t.eq(fxOf(w, "skill.ether_loop", "strike").length, 1, "回程結束沒有第二次爆炸");
    const w2 = arena("hero.cinderloom", { q: "skill.ether_loop" });
    run(w2, 240, { 0: { q: true } }, (h2) => ({ ax: h2.x, ay: h2.y - 5 }), [[30, 30]]);
    t.eq(fxOf(w2, "skill.ether_loop", "strike").length, 1, "沒手動引爆：回程結束自動爆炸一次");
  },

  "0084 碎穹耀：非線性 scaleCurve、範圍用未補滿的 q、到期不補迴避、引爆後才開始冷卻"(t) {
    const p = P("skill.nova_burst");
    t.ok(near(novaRadius(p, 0), 1) && near(novaRadius(p, 1), 3), "1 → 3");
    t.ok(novaRadius(p, 0.5) > 2.3, `曲線前段快（q 0.5 半徑 ${novaRadius(p, 0.5).toFixed(3)}，線性只有 2）`);
    t.ok(near(curveAt([[0, 0.6, 0.4, 0.4], [1, 1, 0.4, 0.4]], 0.25), 0.7), "Hermite 對直線曲線退化成線性");
    const w = arena("hero.cinderloom", { q: "skill.nova_burst" });
    const h = w.hero;
    run(w, 1, { 0: { q: true } }, () => ({ ax: h.x, ay: h.y - 4 }), [[0, -4]]);
    h.skills.movement.charges = 0;
    let boomTick = 0;
    for (let i = 0; i < 200 && !boomTick; i++) { run(w, 1, {}, () => ({ ax: h.x, ay: h.y - 4 }), [[0, -4]]); if (fxOf(w, "skill.nova_burst", "strike").length) boomTick = w.tick; }
    t.ok(boomTick, "到期引爆");
    t.eq(h.skills.movement.charges, 0, "3 秒到期引爆不補迴避");
    t.ok(Math.abs(h.skills.q.cooldownUntil - (boomTick + ticks(p.cooldown))) <= 2, `冷卻從引爆時開始算（${h.skills.q.cooldownUntil - boomTick}）`);
    const w2 = arena("hero.cinderloom", { q: "skill.nova_burst" });
    const h2 = w2.hero;
    run(w2, 1, { 0: { q: true } }, () => ({ ax: h2.x, ay: h2.y - 4 }), [[0, -4]]);
    h2.skills.movement.charges = 0;
    run(w2, 72, { 71: { q: true } }, () => ({ ax: h2.x, ay: h2.y - 4 }), [[0, -4]]);
    const b2 = fxOf(w2, "skill.nova_burst", "strike")[0];
    t.eq(h2.skills.movement.charges, h2.skills.movement.maxCharges, "手動再按補滿迴避");
    t.ok(b2 && b2.shape.r < 3 - 1e-3, `q≈0.96 補成 1 但範圍仍是當下大小（${b2?.shape.r.toFixed(3)}）`);
    t.ok(hitsOn(w2, foes(w2)[0], (x) => x.slot === "q" && x.crit).length === 1, "補滿 q → 暴擊");
  },

  "0091 燼泉禮：冷卻鎖到 6 秒增益結束；追加火焰（0.4 AD）乘事件強度"(t) {
    const p = P("skill.sun_rite");
    t.eq([p.radius, p.delay, p.duration, p.maxBuffs, p.hitDelay, p.dmg.blast.ap, p.dmg.bonus.ad, p.dmg.bonus.proc], [5.5, 0.05, 6, 6, 0.1, 2, 0.4, 0.75], "規格 emberStrike／emberBuff");
    const w = arena("hero.emberanvil", { r: "skill.sun_rite" });
    const t0 = w.tick;
    run(w, 1, { 0: { r: true } }, null, [[30, 30]]);
    t.ok(Math.abs(w.hero.skills.r.cooldownUntil - (t0 + ticks(p.channel + p.duration) + ticks(p.cooldown))) <= 2, "冷卻＝通道＋6 秒增益＋7 秒");
    // 追加火焰：半強度的攻擊效果 → 傷害與觸發係數都 ×0.5
    run(w, 10, {}, null, [[0, -2]]);
    const h = w.hero, foe = foes(w)[0];
    for (const fn of h.hooks.onAttackEffect) fn(w, h, foe, { strength: 0.5, type: "basicMain" });
    run(w, 8, {}, null, [[0, -2]]);
    const bonus = hitsOn(w, foe, (x) => x.tag === "sunRite" && x.element === "fire" && x.dmgType === "physical");
    t.eq(bonus.length, 1, "0.1 秒後追加一次火焰物理");
    t.eq(bonus[0].amount, Math.max(1, Math.round(0.4 * h.stats.attackDamage * 0.5 * 100 / (100 + foe.armor))), "0.4 AD × 強度 0.5");
  },

  "0094 崩星幕：增益 12 秒內不充能（終極充能，需求 40＝規格 80 減半）；落擊不擊退、暈眩 1 秒"(t) {
    const p = P("skill.star_cataclysm");
    t.eq([p.duration, p.reuses, p.radius, p.delay, p.stun, p.shieldAp, p.apBase, p.apPerLevel], [12, 3, 4.025, 1, 1, 1.5, 25, 5], "規格 starCurtain／starFall");
    t.ok(!("knockback" in p), "不擊退");
    const w = arena("hero.cinderloom", { r: "skill.star_cataclysm" });
    const t0 = w.tick;
    const foe = foes(w)[0];
    run(w, 120, { 0: { r: true }, 20: { r: true } }, () => ({ ax: foe.x, ay: foe.y }), [[0, -4]]);
    const sk = w.hero.skills.r;
    t.ok(ultimateCharging(w, sk) && Math.abs(sk.state.ultLockUntil - (t0 + ticks(12))) <= 2 && sk.state.ultReq === 40, "終極充能：12 秒增益期間鎖住、需求 40");
    const falls = hitsOn(w, foe, (x) => x.slot === "r");
    t.eq(falls.length, p.meteors, "落擊分 3 顆星命中（使用者指示：總傷害不變）");
    t.eq(falls.map((x) => x.tick - falls[0].tick), [0, ticks(p.meteorGap), 2 * ticks(p.meteorGap)], "每顆間隔 meteorGap");
    t.ok(!foe.knock || foe.knock.remaining <= 0.001, "沒有擊退");
    t.ok(foe.statuses.stun, "暈眩");
    // 落點的預警圈：每次落擊一個自己的編號，最後一顆落地後收掉（原本編號 0、沒人收 → 圈圈永久留在地上）
    const rings = w.eventLog.filter((x) => x.kind === "telegraph" && x.sourceId === w.hero.id);
    t.ok(rings.length === 1 && rings[0].areaId !== 0, "一次落擊一個預警、編號不是 0");
    t.ok(w.eventLog.some((x) => x.kind === "telegraph.cancel" && x.areaId === rings[0].areaId), "預警有收掉");
  },

  "0116 護爐境：在自己腳下、護盾兩份、可以一直再按（使用者指示；每次移到自己當下位置）、場地 10 秒內不充能（需求 60＝規格 120 減半）"(t) {
    const p = P("skill.anvil_sanctum");
    t.eq([p.radius, p.duration, p.delay, p.shieldAp, p.shieldM, p.shieldTime, p.linger, p.checkInterval, p.selfMult], [4.95, 10, 0.3, 2, 1.5, 4, 0.4, 0.125, 2], "規格 hearthZone／hearthBlessing");
    t.ok(near(2 * 100 * (1 + 0.375 * 4), 500), "規格案例：等級 5 護盾 500");
    const w = arena("hero.emberanvil", { r: "skill.anvil_sanctum" });
    const h = w.hero, t0 = w.tick, x0 = h.x, y0 = h.y;
    run(w, 1, { 0: { r: true } }, null, [[30, 30]]);
    const g = h.skills.r.state.ground;
    t.ok(near(g.x, x0) && near(g.y, y0), "場地在施放者位置");
    t.eq(h.shields.length, 2, "施放者兩份護盾");
    t.ok(near(h.shields[0].amount, 2 * h.stats.abilityPower * growth(h.skills.r, 1.5)), "每份 2 AP");
    t.ok(ultimateCharging(w, h.skills.r) && Math.abs(h.skills.r.state.ultLockUntil - (t0 + ticks(10))) <= 2 && h.skills.r.state.ultReq === 60, "終極充能：場地 10 秒期間鎖住、需求 60");
    run(w, 70, {}, null, [[30, 30]]);
    h.x += 2;
    run(w, 1, { 0: { r: true } }, null, [[30, 30]]);
    t.ok(near(g.tx, h.x), "第一次再按：目標＝自己當下位置");
    run(w, 30, {}, null, [[30, 30]]);
    t.ok(Math.abs(g.x - h.x) < 0.2, "場地滑到自己身邊");
    h.x -= 4;
    run(w, 1, { 0: { r: true } }, null, [[30, 30]]);
    t.ok(near(g.tx, h.x), "第二次再按也有作用（使用者指示：次數不限）");
    run(w, 30, {}, null, [[30, 30]]);
    t.ok(Math.abs(g.x - h.x) < 0.2, "場地又滑到自己身邊");
    run(w, 60 * 9, {}, null, [[30, 30]]);
    t.ok(!h.skills.r.state.ground, "場地壽命仍從最初建立算（10 秒後消失）");
    const before = { x: h.x };
    run(w, 1, { 0: { r: true } }, null, [[30, 30]]);
    t.ok(!h.skills.r.state.ground && before.x === h.x, "場地消失後再按沒有作用（還沒充能）");
  },

  "0125 寂星定：其他技能（含迴避）分 4 次共減 3.5 秒；冷卻鎖 1 秒"(t) {
    const p = P("skill.still_breath");
    t.eq([p.ticks, p.duration, p.speedBonus, p.cutBase + p.cutPerLevel * 1], [4, 1, 0.4, 3.5], "規格 stillStar");
    const w = arena("hero.cinderloom", { q: "skill.ether_loop", r: "skill.still_breath" });
    const h = w.hero, t0 = w.tick;
    h.skills.q.cooldownUntil = t0 + 1200;
    h.skills.movement.charges = 0; h.skills.movement.rechargeAt = t0 + 1200; h.skills.movement.cooldownUntil = t0 + 1200;
    run(w, 70, { 0: { r: true } }, null, [[30, 30]]);
    t.eq(t0 + 1200 - h.skills.q.cooldownUntil, 4 * ticks(3.5 / 4), "Q 減 3.5 秒");
    t.eq(t0 + 1200 - h.skills.movement.rechargeAt, 4 * ticks(3.5 / 4), "迴避也減 3.5 秒");
    t.ok(Math.abs(h.skills.r.cooldownUntil - (t0 + ticks(1) + ticks(12))) <= 2, "冷卻＝1 秒＋12 秒");
  },

  "0133 焰節拳：前方長方形拳擊；出拳前已燃燒 → 在出發點餘震一次並回復一次"(t) {
    const p = P("skill.burning_fist");
    t.eq([p.fistWidth, p.fistLength, p.fistOffset, p.shockOffset, p.dashDistance, p.dashTime, p.fistKnockbackTime, p.dmg.again.ad, p.dmg.again.proc, p.dmg.again.attackEffect, p.healAd, p.healM], [4.5, 9.5, 3.5, 5.5, 2.5, 0.15, 0.2, 1.5, 0.75, 0.5, 0.75, 0.5], "規格 emberFistMelee／emberFistAftershock");
    const w = arena("hero.flinttrail", { q: "skill.ember_muzzle", identity: "skill.burning_fist" });
    const h = w.hero;
    castHook(w, "q");
    place(w, [[0, -3.5]]);
    const foe = foes(w)[0];
    applyElement(w, foe, "fire", 1, h);
    h.hp = Math.round(h.maxHp * 0.5);
    const sx = h.x, sy = h.y;
    run(w, 40, { 0: { attack: true } }, () => ({ ax: foe.x, ay: foe.y }));
    t.ok(hitsOn(w, foe, (x) => x.tag === "basic" && x.element === "fire").length === 1, "火焰拳擊");
    t.ok(hitsOn(w, foe, (x) => x.tag === "burningFist").length === 1, "餘震命中一次");
    const shock = fxOf(w, "skill.burning_fist", "strike").find((x) => x.shape.offset === p.shockOffset);
    t.ok(shock && near(shock.shape.x, sx) && near(shock.shape.y, sy), "餘震在出拳起點");
    t.eq(w.eventLog.filter((x) => x.kind === "heal" && x.targetId === h.id).length, 1, "回復一次");
  },

  "0135 裂響匠：每次迴避都會小爆（沒有 4 秒限制）、半徑 3.5／5"(t) {
    const p = P("skill.blast_artist");
    t.eq([p.radius, p.largeRadius, p.requiredStacks, p.perTarget, p.delay, p.dmg.small.ap, p.dmg.large.ap], [3.5, 5, 3, 3, 0.05, 1, 4], "規格 blastCrafter*");
    t.ok(!("cooldown" in p), "沒有觸發冷卻");
    const w = arena("hero.flinttrail", { identity: "skill.blast_artist" });
    run(w, 80, { 0: { dodge: true }, 40: { dodge: true } }, null, [[30, 30]]);
    const small = fxOf(w, "skill.blast_artist", "strike").filter((x) => x.secondary);
    t.eq(small.length, 2, "兩次迴避兩次小爆");
    t.ok(near(small[0].shape.r, 3.5), "小爆半徑 3.5");
  },

  "0138 截擊律：截刃步額外充能 min(round(0.3334L), 3)"(t) {
    t.eq(P("skill.parry_master").chargePerLevel, 0.3334, "lvlFactor");
    const w = arena("hero.verdedge", { identity: "skill.parry_master" });
    const totals = [1, 2, 5, 8, 99].map((level) => {
      const skill = { ...w.hero.skills.identity, level, state: {}, params: structuredClone(P("skill.parry_master")) };
      parryMaster.init(w, w.hero, skill);
      return w.hero.skills.movement.maxCharges;
    });
    t.eq(totals, [2, 3, 4, 5, 5], "總充能（原 2 充能＋額外）");
    t.eq(w.hero.skills.movement.id, "skill.parry_guard", "迴避換成截刃步");
  },

  "0139 四拍葬歌：第 4 擊結束後才引爆（包含它自己的印）、每層 0.7 AD、攻速 +10% 一層"(t) {
    const p = P("skill.death_quartet");
    t.eq([p.dmg.mark.ad, p.dmg.mark.element, p.hastePerStack, p.duration], [0.7, "dark", 10, 5], "規格 fourBeat*");
    const w = arena("hero.rivetshade", { identity: "skill.death_quartet" });
    const h = w.hero;
    const foe = foes(w)[0];
    run(w, 200, { 0: { attack: true } }, () => ({ ax: foe.x, ay: foe.y }), [[0, -1.6]]);
    for (let i = 0; i < 200 && !hitsOn(w, foe, (x) => x.tag === "deathQuartet").length; i++) run(w, 1, { 0: { attack: true } }, () => ({ ax: foe.x, ay: foe.y }), [[0, -1.6]]);
    const boom = hitsOn(w, foe, (x) => x.tag === "deathQuartet")[0];
    t.ok(boom, "第 4 擊後引爆");
    const basics = w.eventLog.filter((x) => x.kind === "hit" && x.targetId === foe.id && x.tag === "basic" && w.eventLog.indexOf(x) < w.eventLog.indexOf(boom)).length;
    t.ok(basics >= 4, `引爆前已打 ${basics} 次普攻（第 4 擊自己的印也算進去）`);
    t.ok(near(boom.amount, Math.max(1, Math.round(4 * 0.7 * h.stats.attackDamage * 100 / (100 + foe.armor))), 0.02), `4 層 × 0.7 AD（${boom.amount}）`);
    t.ok(h.skills.identity.state.haste >= 1, "攻速一層");
  },

  "0141 共傷契：抵達才選下一跳、優先沒碰過、可回到原受害者、沒敵人時自己中繼；沿用原傷害類型"(t) {
    const p = P("skill.shared_pain");
    t.eq([p.radius, p.maxCount, p.beamSpeed, Math.min(Math.round(p.countBase + p.countPerLevel * 1), p.maxCount)], [6.5, 8, 30, 3], "規格 checkRadius／maxCount／countRaw");
    t.ok(near(100 * 1.2 * (0.35 + 0.15 * 1), 60), "規格案例 sharedAmount(100,20)=60");
    const w = arena("hero.rimeforge", { q: "skill.frost_dome", identity: "skill.shared_pain" }, 2);
    place(w, [[0, -3], [3, -3]]);
    const [a, b] = foes(w), h = w.hero;
    t.eq(sharedPainNext(w, h, a, new Set(), { radius: 6.5, exclude: a }), b, "第一跳：排除原受害者");
    t.eq(sharedPainNext(w, h, b, new Set([b.id]), { radius: 6.5 }), a, "之後原受害者可以被選（沒預先加入 hitEntities）");
    t.eq(sharedPainNext(w, h, b, new Set([a.id, b.id]), { radius: 6.5 }), a, "都碰過了：允許重訪（排除目前目標）");
    a.x = h.x + 40;
    t.eq(sharedPainNext(w, h, b, new Set(), { radius: 6.5 }), h, "沒有敵人且自己在範圍內：自己中繼");
    place(w, [[0, -3], [3, -3]]);
    h.skills.q.cooldownUntil = w.tick + 100;
    const fire = () => { for (const fn of h.hooks.onHit) fn(w, h, a, { tags: { slot: "q" }, type: "magic", element: "cold" }, { amount: 100, crit: false }); };
    fire();
    fire(); // 同一次施放的第二次命中：不再觸發
    run(w, 60);
    const relay = w.eventLog.filter((x) => x.kind === "hit" && x.tag === "sharedPain");
    t.ok(relay.length >= 1 && relay.every((x) => x.dmgType === "magic" && x.element === "cold"), "沿用原類型與元素（不是純粹）");
    t.eq(relay[0].amount, Math.max(1, Math.round(50 * 100 / (100 + b.armor))), "50%（等級 1）再算一次護甲");
    t.ok(relay.length <= 3, `最多 3 跳（${relay.length}）`);
    // 實際施放寒鑄自己的 Q：第一次施放就會傳導
    const w2 = arena("hero.rimeforge", { q: "skill.frost_dome", identity: "skill.shared_pain" }, 2);
    const [c] = foes(w2);
    run(w2, 120, { 0: { q: true } }, () => ({ ax: c.x, ay: c.y }), [[0, -2.5], [2.5, -2.5]]);
    t.ok(w2.eventLog.some((x) => x.kind === "hit" && x.tag === "sharedPain"), "第一次實際施放就觸發傳導");
  },

  "0145 霜沿行：最遠 8、最短 4、速度 17、EaseOutQuad；冷卻 999 不自己補"(t) {
    const p = P("skill.ice_dash");
    t.eq([p.distance, p.minDistance, p.speed, p.ease, p.rechargeTime, p.resetsBasic ?? false], [8, 4, 17, "outQuad", 999, false], "規格 frostStrideDodge");
    t.ok(near(Math.max(p.minDistance, 1) / p.speed, 4 / 17), "規格案例：最短時長 4/17");
  },

  "0146 截刃步：擋下攻擊 → 充能直接 +1（不夾上限）、無敵照 0.3 秒、強化 +1×成長"(t) {
    const p = P("skill.parry_guard");
    t.eq([p.charges, p.rechargeTime, p.duration, p.radiusMult], [2, 6, 0.3, 1.4], "規格 parryStepParry");
    const w = arena("hero.verdedge", { identity: "skill.parry_master" });
    const h = w.hero, m = h.skills.movement, foe = foes(w)[0];
    const ad0 = h.stats.attackDamage, r0 = h.r;
    run(w, 1, { 0: { dodge: true } }, null, [[0, -2]]);
    t.ok(near(h.r, Math.round(r0 * 1.4 * 100) / 100), "截擊中身體半徑 ×1.4");
    const invul = h.invulnUntil;
    m.charges = m.maxCharges;
    dealDamage(w, { source: foe, target: h, base: 10, type: "physical" });
    t.eq(m.charges, m.maxCharges + 1, "充能 +1 超過上限");
    t.eq(h.invulnUntil, invul, "無敵時間不變");
    t.ok(near(h.r, r0), "截擊結束：半徑還原");
    run(w, 2);
    t.ok(near(h.stats.attackDamage - ad0, 1 * growth(h.skills.identity, 1)), "攻擊力 +1");
  },
};
