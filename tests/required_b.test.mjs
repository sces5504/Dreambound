// 必做記憶逐項核對（第 B 組：src/content/batches/heroes_more.js 的 20 項＝伊芮、綴頁、輕語的角色技能）。
// 每項至少一個測試：用真的模擬（英雄站在鈕甲前、敵人不動也不打人）驗證規格的核心數值或核心行為。
// 規格：game_spec_pack/portable/AURENA_*.md、BISMUTH_*.md、NACHIA_*.md、SELECTED_MEMORIES_11.md（疾頁行）。
// 核對結果與證據：docs/batches/required_audit_b.md。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld, ticks } from "../src/sim/world.js";
import { killEntity } from "../src/sim/combat.js";
import { newRun } from "../src/run/run.js";
import { notifyBenefit, heroHeal } from "../src/sim/batches/heroes_more_common.js";
import { summonsOf } from "../src/sim/batches/heroes_more_summons.js";
import { clawLowHp } from "../src/sim/batches/heroes_more_aurena.js";
import { ringStamp } from "../src/sim/batches/heroes_more_bismuth.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });

/** 英雄（指定 q／r／被動）站在三隻敵人前 d 格（敵人不動、不打人）。 */
function arena(heroId, { q, r, identity } = {}, d = 3) {
  const eq = newRun(content, { seed: 1, heroId }).equipment;
  if (q) eq.slots.q = { uid: 91, id: q, level: 1 };
  if (r) eq.slots.r = { uid: 92, id: r, level: 1 };
  if (identity) eq.identity = identity;
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 20, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }, { id: "enemy.buttonback" }, { id: "enemy.slatepincer" }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId, equipment: eq, hp: null, stars: [] },
  });
  w.eventLog = [];
  for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 }));
  for (let i = 0; i < 90; i++) stepWorld(w, idle());
  w.pinAt = (i) => ({ x: w.hero.x + (i - 1) * 1.2, y: w.hero.y - d });
  pin(w);
  return w;
}
const foes = (w) => w.entities.filter((e) => e.type === "enemy" && e.alive);
const foe = (w) => foes(w)[0];
/** 把敵人固定在指定位置（預設英雄前方一排）。 */
function pin(w) {
  foes(w).forEach((e, i) => { const p = w.pinAt(i); e.x = p.x; e.y = p.y; e.spawning = false; e.action = null; e.hp = Math.max(e.hp, e.maxHp * 0.5); });
}
/** 跑 n tick；press＝{ tick: { q: true, ... } }；aim 預設第一隻敵人。敵人每 tick 釘回原位、不出招、不會死。 */
function run(w, n, press = {}, aim = null) {
  for (let i = 0; i < n; i++) {
    const a = aim ?? { ax: foe(w)?.x ?? w.hero.x, ay: foe(w)?.y ?? w.hero.y - 3 };
    stepWorld(w, idle({ ...a, ...(press[i] ?? {}) }));
    pin(w);
  }
}
/** 只留一隻敵人（擊殺的打擊停頓／升級演出過後再繼續）。 */
const keepOne = (w) => { for (const e of foes(w).slice(1)) killEntity(w, e, null); run(w, 40); };
const fxOf = (w, skillId, phase) => w.eventLog.filter((e) => e.kind === "skill.fx" && e.skillId === skillId && (!phase || e.phase === phase));
const hitsOf = (w, tag) => w.eventLog.filter((e) => e.kind === "hit" && e.tag === tag);
/** 模擬「英雄觸發一次攻擊效果」（規格 OnAttackEffectTriggered）。 */
const attackEffect = (w, t, type = "basicMain", strength = 1) => {
  for (const fn of w.hero.hooks.onAttackEffect) fn(w, w.hero, t, { strength, type, hit: { tags: { basic: type !== "others", comboIndex: 0 } } });
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const buffOf = (h, key) => h.buffs.filter((b) => b.key === key);
/** 輕語在英雄旁召喚一隻葉犬（點英雄右邊 2 格）。 */
function callHound(w) {
  const h = w.hero;
  h.skills.q.charges = h.skills.q.maxCharges; h.skills.q.cooldownUntil = 0;
  run(w, 12, { 0: { q: true } }, { ax: h.x + 2, ay: h.y });
  return summonsOf(w, "leafHound").at(-1);
}

export default {
  // ───────────── 伊芮 ─────────────
  "skill.0023 環羽：每次用技能 +2 羽、上限 6；有羽 Haste 20；普攻換成羽刃"(t) {
    const w = arena("hero.iren", { identity: "skill.ring_feathers", q: "skill.warm_rift" });
    const h = w.hero, st = h.skills.identity.state;
    t.eq(st.stacks, 0, "開局 0 羽");
    t.ok(h.basicOverride?.handler?.use, "普攻換成羽刃（At_Atk_AurenaFeather）");
    for (let i = 0; i < 4; i++) { h.hp = h.maxHp; run(w, 20, { 0: { q: true } }); }
    t.eq(st.stacks, 6, "三次施放到 6 羽，第四次不再加");
    t.eq(buffOf(h, "ringFeathers")[0]?.amount, 0.2, "有羽時 Haste 20");
  },
  "skill.0023 環羽：攻擊效果延後一幀射羽、同目標 0.05 秒內不再射；滿血友方（自己）不射，受傷時治療"(t) {
    const w = arena("hero.iren", { identity: "skill.ring_feathers" });
    const h = w.hero, st = h.skills.identity.state, f = foe(w);
    st.stacks = 6;
    attackEffect(w, f); attackEffect(w, f);
    t.eq(st.stacks, 6, "同一幀還沒射（延後一幀檢查）");
    run(w, 1);
    t.eq(st.stacks, 5, "同一目標同時兩次只射一羽");
    run(w, 1); attackEffect(w, f); run(w, 1);
    t.eq(st.stacks, 5, "0.05 秒內（嚴格小於）同目標不再射");
    run(w, 3); attackEffect(w, f); run(w, 1);
    t.eq(st.stacks, 4, "過了 0.05 秒可以再射");
    run(w, 60);
    t.ok(hitsOf(w, "aurenaRingFeathers").length >= 2, "羽片命中敵人");
    h.hp = h.maxHp;
    heroHeal(w, h, h, 1, "test");
    t.eq(st.stacks, 4, "滿血（> 0.999）友方不射");
    h.hp = h.maxHp * 0.5;
    const before = h.hp;
    heroHeal(w, h, h, 1, "test");
    t.eq(st.stacks, 3, "治療受傷的自己 → 送出一羽");
    run(w, 20);
    t.ok(h.hp - before > 1 + 0.2, "羽片治療友方 0.22 AP");
  },
  "skill.0026 裂甲：攻擊效果依強度自療 0.16 AD＋追加 0.68 AD；首領 ×2 並暴擊；低血增幅照正式配置不生效"(t) {
    const w = arena("hero.iren", { identity: "skill.rending_claw" });
    keepOne(w);
    const h = w.hero, f = foe(w), p = h.skills.identity.params;
    t.eq([p.dmg.claw.ad, p.dmg.claw.m, p.dmg.claw.proc, p.healAd, p.healM, p.bossAmp, p.maxAmpHpThreshold, p.maxAmp], [0.68, 1.2, 0.5, 0.16, 1.1, 1, -100, 0]);
    h.hp = h.maxHp * 0.5;
    let before = h.hp;
    attackEffect(w, f, "basicMain", 1);
    t.ok(near(h.hp - before, 0.16 * h.stats.attackDamage, 1e-6), "自療 0.16 AD × 強度");
    const normal = hitsOf(w, "aurenaRendClaw").at(-1);
    t.ok(normal && !normal.crit, "一般目標不暴擊");
    f.boss = true;
    before = h.hp;
    attackEffect(w, f, "basicMain", 1);
    t.ok(near(h.hp - before, 0.32 * h.stats.attackDamage, 1e-6), "首領：治療 ×(1+bossAmp)");
    const boss = hitsOf(w, "aurenaRendClaw").at(-1);
    t.ok(boss.crit, "首領：標記暴擊");
    t.ok(Math.abs(boss.amount / normal.amount - 2) < 0.15, `首領傷害 ×2（${normal.amount} → ${boss.amount}）`);
    h.hp = h.maxHp * 0.1;
    t.eq(clawLowHp(h, p), { amp: 0, crit: false }, "生命 10%：門檻 −100、maxAmp 0 → 不增幅、不暴擊");
    t.eq(clawLowHp(h, { maxAmpHpThreshold: 0.3, maxAmp: 2 }).crit, true, "（非正式配置）低血比例 > 0.35 才暴擊");
  },
  "skill.0068 羽步：冷卻 3.25、2 充能、點選 4、速度 18、最短 2、線性、重置普攻"(t) {
    const w = arena("hero.iren");
    const h = w.hero, sk = h.skills.movement, p = sk.params;
    t.eq([sk.id, p.rechargeTime, sk.maxCharges, p.distance, p.speed, p.minDistance, p.ease, p.resetsBasic], ["skill.feather_step", 3.25, 2, 4, 18, 2, "linear", true]);
    h.skills.basic.cooldownUntil = w.tick + 600;
    const x0 = h.x;
    run(w, 1, { 0: { dodge: true, mx: 1 } });
    t.eq(h.skills.basic.cooldownUntil, 0, "重置普攻");
    t.eq(h.action?.duration, Math.round(ticks(4 / 18)), "時長＝距離／速度");
    run(w, 20);
    t.ok(Math.abs(h.x - x0 - 4) < 0.3, `位移 4 格（實際 ${(h.x - x0).toFixed(2)}）`);
    t.eq(sk.charges, 1, "用掉一格充能");
  },
  "skill.0077 暖裂：付 (5%+7%×枯竭) 最大生命；單目標暴擊；枯竭每次 +1（空揮也加）最多 3；生命不高於代價不能放"(t) {
    const w = arena("hero.iren", { q: "skill.warm_rift" });
    keepOne(w);
    const h = w.hero, sk = h.skills.q;
    h.hp = h.maxHp;
    run(w, 1, { 0: { q: true } });
    run(w, 2);
    t.ok(near(h.maxHp - h.hp, 0.05 * h.maxHp, 1e-6), "第一次付 5% 最大生命");
    t.eq(sk.state.wither, 1);
    const hit1 = hitsOf(w, "aurenaWarmRift").at(-1);
    t.ok(hit1?.crit, "單一目標：暴擊");
    t.eq(hit1.element, "light", "光元素");
    let before = h.hp;
    run(w, 20, { 0: { q: true } });
    t.ok(near(before - h.hp, 0.12 * h.maxHp, 1e-6), "枯竭 1 層：付 12%");
    t.eq(sk.state.wither, 2);
    run(w, 20, { 0: { q: true } }, { ax: h.x, ay: h.y + 5 }); // 朝後空揮
    t.eq(sk.state.wither, 3, "空揮也加枯竭");
    h.hp = h.maxHp;
    run(w, 20, { 0: { q: true } });
    t.eq(sk.state.wither, 3, "最多 3 層");
    run(w, 220);
    t.eq(sk.state.witherUntil <= w.tick, true, "3.5 秒後一次清空");
    h.hp = 0.05 * h.maxHp;
    run(w, 20, { 0: { q: true } });
    t.eq(h.hp, 0.05 * h.maxHp, "生命＝代價（不是嚴格大於）不能施放");
  },
  "skill.0083 銅芒：生命比例要嚴格高於 8%；付 8%；三發穿透飛芒（碰撞半徑 0.85）"(t) {
    const w = arena("hero.iren", { q: "skill.copper_glint" });
    const h = w.hero;
    // 三隻敵人排成一直線（每隻相隔 3 格），飛芒直直穿過去
    w.pinAt = (i) => ({ x: h.x, y: h.y - 3 - i * 3 });
    pin(w);
    t.eq(h.skills.q.params.radius, 0.85);
    h.hp = h.maxHp * 0.08;
    run(w, 10, { 0: { q: true } }, { ax: h.x, ay: h.y - 8 });
    t.eq(hitsOf(w, "aurenaCopperGlint").length, 0, "生命比例 8%（不是嚴格大於）不能施放");
    h.hp = h.maxHp;
    run(w, 40, { 0: { q: true } }, { ax: h.x, ay: h.y - 8 });
    t.ok(near(h.maxHp - h.hp, 0.08 * h.maxHp, 1e-6), "付 8% 最大生命");
    const hits = hitsOf(w, "aurenaCopperGlint");
    t.eq(hits.length, 3 * foes(w).length, `三發都穿透，直線上每隻各中 3 次（${hits.map((x) => x.targetId)}）`);
  },
  "skill.0098 迫脈：狀態以「生命比例 − 0.02」判強化（61% 強化、63% 不強化）；強化減冷卻 25%，下一次普攻追加暴擊並回血"(t) {
    const w = arena("hero.iren", { r: "skill.pressing_pulse" });
    const h = w.hero, sk = h.skills.r;
    h.hp = h.maxHp * 0.61;
    run(w, 1, { 0: { r: true } });
    t.eq(sk.state.empowered, true, "61%：61−2＜60 → 強化");
    t.ok(Math.abs(sk.cooldownUntil - w.tick - (ticks(7.5) - Math.round(ticks(7.5) * 0.25))) <= 1, `強化減冷卻 25%（剩 ${sk.cooldownUntil - w.tick} tick）`);
    t.eq(h.forcedCrits, 1, "給一次普攻暴擊");
    const hp0 = h.hp;
    run(w, 60, Object.fromEntries(Array.from({ length: 50 }, (_, i) => [i + 15, { attack: true }])));
    const pulse = hitsOf(w, "aurenaPressingPulse");
    t.ok(pulse.length >= 1 && pulse.every((x) => x.crit), "下一次普攻的攻擊效果：追加傷害並標記暴擊");
    t.ok(h.hp > hp0, "強化時回復生命");
    const w2 = arena("hero.iren", { r: "skill.pressing_pulse" });
    w2.hero.hp = w2.hero.maxHp * 0.63;
    run(w2, 1, { 0: { r: true } });
    t.eq(w2.hero.skills.r.state.empowered, false, "63%：不強化");
    t.ok(Math.abs(w2.hero.skills.r.cooldownUntil - w2.tick - ticks(7.5)) <= 1, "不減冷卻");
  },
  "skill.0095 迴響圈：15 次 × 0.4 秒；治療依圈內敵人數（首領權重 3）；冷卻在持續期間鎖住"(t) {
    const w = arena("hero.iren", { r: "skill.echo_ring" });
    const h = w.hero, sk = h.skills.r;
    foe(w).boss = true;
    h.hp = h.maxHp * 0.3;
    run(w, 1, { 0: { r: true } });
    t.ok(sk.cooldownUntil - w.tick >= ticks(100) + ticks(6), "冷卻 100 秒＋持續 6 秒（鎖住）");
    run(w, 400);
    t.eq(fxOf(w, "skill.echo_ring", "strike").length, 15, "15 次判定");
    const heals = w.eventLog.filter((e) => e.kind === "heal" && e.reason === "echoRing");
    t.eq(heals.length > 0, true, "圈內的英雄被治療");
    const expect = 0.175 * h.stats.abilityPower * (1 + 1 + 3);
    t.ok(Math.abs(heals[0].amount - expect) <= 1, `每次治療 0.175 AP × 權重 5（${heals[0].amount} ≈ ${expect.toFixed(1)}）`);
  },

  // ───────────── 綴頁 ─────────────
  "skill.0031 稜瞳：Haste 10+10L；鎖住手動普攻；射程＋2 內有敵人才自動射出（追加 0.7 AP 魔法、不繼承暴擊）"(t) {
    const w = arena("hero.leafstitch", {}, 7);
    const h = w.hero, p = h.skills.identity.params;
    t.eq(h.skills.identity.id, "skill.prism_eyes");
    t.ok(near(h.attackHaste, (p.hasteBase + p.hastePerLevel * 1) / 100), "Haste 10+10×等級");
    run(w, 120);
    t.ok(hitsOf(w, "bismuthPrismEyes").length >= 1, "距離 7（射程 5.5+2 內）：自動射出並追加傷害");
    t.ok(hitsOf(w, "bismuthPrismEyes").every((x) => x.dmgType === "magic" && !x.crit), "追加傷害是魔法、不繼承暴擊");
    const far = arena("hero.leafstitch", {}, 9);
    far.hero.skills.basic.cooldownUntil = 0;
    run(far, 120, Object.fromEntries(Array.from({ length: 120 }, (_, i) => [i, { attack: true }])));
    t.eq(far.eventLog.filter((e) => e.kind === "shot" && e.heroId === far.hero.id).length, 0, "距離 9：沒有目標、手動普攻也被鎖住");
  },
  "skill.0072 疾頁行：冷卻 3.5、2 充能、點選 2.75、速度 20、EaseInQuad；1 秒移速 +75、Haste +100（換新不累加）；速度狀態重置普攻"(t) {
    const w = arena("hero.leafstitch", {}, 3);
    const h = w.hero, sk = h.skills.movement, p = sk.params;
    t.eq([sk.id, p.rechargeTime, sk.maxCharges, p.distance, p.speed, p.minDistance, p.resetsBasic, p.speedBonus, p.hasteBonus, p.buffTime], ["skill.page_sprint", 3.5, 2, 2.75, 20, 2, false, 75, 100, 1]);
    run(w, 1, { 0: { dodge: true, mx: 1 } });
    t.ok(near(h.action.ease(0.5), 0.25), "EaseInQuad");
    t.eq(h.skills.basic.cooldownUntil <= w.tick || w.eventLog.some((e) => e.kind === "shot" && e.tick >= w.tick - 1), true, "重置普攻");
    run(w, 30);
    h.skills.basic.cooldownUntil = w.tick + 600;
    run(w, 1, { 0: { dodge: true, mx: -1 } });
    t.eq(buffOf(h, "bismuthSprint").length, 1, "再用一次是換新狀態、不疊兩層");
    t.eq(buffOf(h, "bismuthSprint")[0].amount, 0.75);
    t.eq(buffOf(h, "bismuthSprintHaste")[0].amount, 1);
    t.ok(h.skills.basic.cooldownUntil < w.tick + 600, "速度狀態建立時重置普攻（原本冷卻還有 10 秒）");
  },
  "skill.0088 落頁：發數 roundEven(2.51+0.4L) ≤ 8；0.4 秒內輪流射完；落點 r2.5 光屬性爆炸並緩速 60% 1 秒；每發花費一次普攻"(t) {
    const w = arena("hero.leafstitch", { q: "skill.falling_pages" });
    const h = w.hero;
    run(w, 1, { 0: { q: true } });
    run(w, 1);
    t.ok(h.skills.basic.cooldownUntil > w.tick, "有稜瞳時每發都把普攻冷卻寫滿");
    let slowed = false;
    for (let i = 0; i < 90; i++) { run(w, 1); slowed ||= foes(w).some((e) => e.statuses.slow?.amount === 0.6); }
    const strikes = fxOf(w, "skill.falling_pages", "strike");
    t.eq(strikes.length, 3, "等級 1：roundEven(2.91)＝3 發");
    t.eq(strikes[0].shape.r, 2.5);
    t.ok(hitsOf(w, "bismuthFallingPages").every((x) => x.element === "light"), "光元素");
    t.ok(slowed, "緩速 60%");
  },
  "skill.0087 燼環：空心環（內 4 外 5.5）跟著英雄；30 次 × 0.1 秒、同目標 0.2 秒（bookRingStamp）；環在時鎖冷卻"(t) {
    t.eq([6, 24, 30].reduce((acc, now) => { const last = acc.last; if (!(now - (last ?? -1e9) < 12)) { acc.hits.push(now); acc.last = ringStamp(last, now, 12); } return acc; }, { hits: [], last: undefined }).hits, [6, 24, 30],
      "間歇重疊（第 1、4、5 次判定）：第 5 次也命中（紀錄記成排定時刻）");
    const w = arena("hero.leafstitch", { q: "skill.ember_ring" });
    const h = w.hero;
    const [inner, band] = foes(w);
    w.pinAt = (i) => (i === 0 ? { x: h.x, y: h.y - 2 } : i === 1 ? { x: h.x, y: h.y + 4.7 } : { x: h.x + 9, y: h.y });
    pin(w);
    run(w, 1, { 0: { q: true } }, { ax: h.x, ay: h.y - 3 });
    t.ok(h.skills.q.cooldownUntil - w.tick >= ticks(5) + ticks(3) - 2, "冷卻在環存在時鎖住");
    run(w, 200, {}, { ax: h.x, ay: h.y - 3 });
    const hits = hitsOf(w, "bismuthEmberRing");
    t.eq(hits.filter((x) => x.targetId === inner.id).length, 0, "環內 2 格的敵人打不到");
    t.eq(hits.filter((x) => x.targetId === band.id).length, 15, "環上的敵人：30 次判定命中 15 次");
    t.ok(hits.every((x) => x.element === "fire"), "火元素");
  },
  "skill.0087 燼環：間歇重疊（只在第 1、4、5 次判定時站在環上）三次都命中（規格 bookRingStamp；只記「現在」會漏掉第 5 次）"(t) {
    const w = arena("hero.leafstitch", { q: "skill.ember_ring" });
    const h = w.hero, hx = h.x, hy = h.y;
    const band = foes(w)[0];
    const strikes = () => fxOf(w, "skill.ember_ring", "strike").length;
    const onBand = new Set([1, 4, 5]); // 判定索引（從 0 起算）
    w.pinAt = (i) => (i === 0 && onBand.has(strikes()) ? { x: hx, y: hy + 4.7 } : { x: hx + 12 + i, y: hy });
    pin(w);
    for (let i = 0; i < 200; i++) run(w, 1, i === 0 ? { 0: { q: true } } : {}, { ax: hx, ay: hy - 3 });
    t.eq(strikes(), 30, "30 次判定");
    t.eq(hitsOf(w, "bismuthEmberRing").filter((x) => x.targetId === band.id).length, 3, "第 1、4、5 次判定都命中");
  },
  "skill.0118／0023 追蹤彈與追蹤羽停用途中碰撞：中間擋著別的敵人也只打鎖定目標"(t) {
    for (const [heroId, identity, r, tag] of [["hero.mosswhisper", undefined, "skill.serpent_blessing", "nachiaSerpentBlessing"], ["hero.iren", "skill.ring_feathers", undefined, "aurenaRingFeathers"]]) {
      const w = arena(heroId, { identity, r });
      const h = w.hero;
      w.pinAt = (i) => ({ x: h.x, y: h.y - 3 - i * 3 }); // 第 0 隻擋在前面，鎖定第 2 隻（最後面）
      pin(w);
      if (r) run(w, 2, { 0: { r: true } }, { ax: h.x, ay: h.y + 4 });
      else h.skills.identity.state.stacks = 6;
      const target = foes(w)[2];
      attackEffect(w, target, "basicMain", 1);
      run(w, 60, {}, { ax: h.x, ay: h.y + 4 });
      const hits = hitsOf(w, tag);
      t.ok(hits.length >= 1 && hits.every((x) => x.targetId === target.id), `${tag}：只打鎖定目標（${hits.map((x) => x.targetId)}，目標 ${target.id}）`);
    }
  },
  "skill.0086 暮雨：逐發才讀目標位置（目標移動後，下一發落在新位置）"(t) {
    const w = arena("hero.leafstitch", { q: "skill.dusk_rain" });
    keepOne(w);
    const h = w.hero, f = foe(w);
    const a = { x: h.x, y: h.y - 4 }, b = { x: h.x + 5, y: h.y - 4 };
    w.pinAt = () => (fxOf(w, "skill.dusk_rain", "zone").length >= 1 ? b : a);
    pin(w);
    run(w, 1, { 0: { q: true } }, { ax: a.x, ay: a.y });
    run(w, 200, {}, { ax: a.x, ay: a.y });
    const zones = fxOf(w, "skill.dusk_rain", "zone");
    t.ok(zones.length >= 2, "至少兩發");
    const d = (z, p) => Math.hypot(z.shape.x - p.x, z.shape.y - p.y);
    t.ok(d(zones[0], a) <= 1.01, "第一發落在目標原位置附近（散射 1 格）");
    t.ok(zones.slice(1).every((z) => d(z, b) <= 1.01), "之後的落點跟著目標的新位置");
    t.ok(f.alive);
  },
  "skill.0089 開卷斬：2 充能；0.1 秒後前方 4.5×2.5 矩形 2.4 AD 物理；首個命中移速 +(13+2L)% 1 秒"(t) {
    const w = arena("hero.leafstitch", { q: "skill.open_slash" });
    const h = w.hero, sk = h.skills.q;
    t.eq(sk.maxCharges, 2);
    run(w, 1, { 0: { q: true } });
    const cast = w.tick;
    run(w, 10);
    const strike = fxOf(w, "skill.open_slash", "strike")[0];
    t.ok(strike && strike.tick - cast >= ticks(0.1) - 1, "0.1 秒後判定");
    t.eq([strike.shape.kind, strike.shape.length, strike.shape.width, strike.shape.offset], ["rect", 4.5, 2.5, 2.25]);
    t.ok(hitsOf(w, "bismuthOpenSlash").every((x) => x.dmgType === "physical"), "物理");
    t.eq(buffOf(h, "openSlash")[0]?.amount, 0.15, "首個命中：移速 +15%（等級 1）");
    t.eq(sk.charges, 1, "用掉一格充能");
  },
  "skill.0086 暮雨：按下就開始冷卻；發數 floor(lerp(1, 上限, 蓄力)+0.01)；逐發間隔 0.1 秒；落點 r1、0.1 秒後 1.7 AD 暗屬性"(t) {
    const w = arena("hero.leafstitch", { q: "skill.dusk_rain" });
    const h = w.hero, sk = h.skills.q;
    run(w, 1, { 0: { q: true } });
    t.ok(sk.cooldownUntil > w.tick + ticks(7), "按下時開始冷卻（配置沒有鎖冷卻）");
    run(w, 85);
    t.eq(h.action?.kind, "charge", "1.5 秒內還在蓄力（可移動）");
    run(w, 10);
    t.eq(h.action, null, "1.5 秒自動放出");
    run(w, 120);
    const zones = fxOf(w, "skill.dusk_rain", "zone");
    t.eq(zones.length, 4, "滿蓄：min(roundEven(3+0.6667), 12)＝4 發");
    t.eq(zones.slice(1).map((z, i) => z.tick - zones[i].tick), [6, 6, 6], "有建立落點才等 0.1 秒");
    const strikes = fxOf(w, "skill.dusk_rain", "strike");
    t.eq(strikes.length, 4);
    t.eq(strikes[0].tick - zones[0].tick, ticks(0.1), "落點 0.1 秒後判定");
    t.ok(hitsOf(w, "bismuthDuskRain").every((x) => x.element === "dark" && x.dmgType === "physical"), "暗元素、AD 係數＝物理");
    // 一按一放（蓄力 0）→ 1 發
    const w2 = arena("hero.leafstitch", { q: "skill.dusk_rain" });
    run(w2, 3, { 0: { q: true }, 1: { q: true } });
    run(w2, 60);
    t.eq(fxOf(w2, "skill.dusk_rain", "zone").length, 1, "沒蓄力：1 發");
  },

  // ───────────── 輕語 ─────────────
  "skill.0085 葉犬令：落點 r2 2 AP、擊飛並暈眩 0.4 秒；葉犬 生命 140、護甲 23+7L、25 秒；最多 5 隻（淘汰最舊）"(t) {
    const w = arena("hero.mosswhisper", { q: "skill.leaf_hound_call" });
    const h = w.hero;
    h.skills.q.charges = 2;
    run(w, 1, { 0: { q: true } });
    run(w, 10);
    const hound = summonsOf(w, "leafHound")[0];
    t.eq([hound.maxHp, hound.baseArmor, hound.expireTick - hound.bornTick], [140, 30, ticks(25)]);
    t.ok(hitsOf(w, "nachiaLeafHoundCall").some((x) => x.dmgType === "magic"), "落點 2 AP 魔法");
    t.ok(foes(w).some((e) => e.statuses.stun), "落點暈眩");
    for (let i = 0; i < 5; i++) callHound(w);
    const all = summonsOf(w, "leafHound");
    t.eq(all.length, 5, "最多 5 隻");
    t.ok(!all.includes(hound), "第六隻出生時最舊的那隻消失");
  },
  "召喚物卡住救援：離主人超過 6 格又 1.5 秒沒移動 → 傳送到主人身邊（使用者 2026-12-04）"(t) {
    const w = arena("hero.mosswhisper", { q: "skill.leaf_hound_call" });
    for (const e of foes(w)) killEntity(w, e, null);
    run(w, 40);
    const hound = callHound(w), h = w.hero;
    hound.x = h.x + 8; hound.y = h.y; hound.speed = 0; // 卡住：走不動
    const before = w.eventLog.length;
    for (let i = 0; i < ticks(1.2); i++) stepWorld(w, idle());
    t.ok(Math.hypot(hound.x - h.x, hound.y - h.y) > 6, "1.2 秒還不傳送");
    for (let i = 0; i < ticks(0.5); i++) stepWorld(w, idle());
    t.ok(Math.hypot(hound.x - h.x, hound.y - h.y) < 2.5, `傳送到主人身邊（距離 ${Math.hypot(hound.x - h.x, hound.y - h.y).toFixed(2)}）`);
    t.ok(w.eventLog.slice(before).some((e) => e.kind === "summon.spawn" && e.teleport && e.entityId === hound.id), "冒出來的煙");
    // 聽指令站在遠處的點：不算卡住
    hound.x = h.x + 8; hound.y = h.y; hound.commandUntil = w.tick + ticks(5); hound.commandPoint = { x: hound.x, y: hound.y };
    for (let i = 0; i < ticks(2.5); i++) stepWorld(w, idle());
    t.ok(Math.hypot(hound.x - h.x, hound.y - h.y) > 6, "聽指令站在遠處：不傳送");
  },
  "skill.0024 生息環：非 Others 攻擊效果 → 召喚物回復 (0.02+0.01L) 最大生命、有時限的延長 0.2+0.1L 秒；分享比例 0.35+0.15L"(t) {
    const w = arena("hero.mosswhisper", { q: "skill.leaf_hound_call", identity: "skill.life_circle" });
    const h = w.hero;
    t.ok(near(h.hmSummonShare, 0.5), "分享比例 0.35+0.15×1");
    const hound = callHound(w);
    hound.hp = 50;
    const exp = hound.expireTick;
    attackEffect(w, foe(w), "basicMain");
    t.ok(near(hound.hp - 50, 0.03 * hound.maxHp, 1e-6), "回復 3% 最大生命");
    t.eq(hound.expireTick - exp, ticks(0.3), "延長 0.3 秒");
    attackEffect(w, foe(w), "others");
    t.ok(near(hound.hp - 50, 0.03 * hound.maxHp, 1e-6), "Others 類型不觸發");
  },
  "skill.0029 群心：給自己或友方有益效果 → 結契 10 秒（新建間隔 0.25 秒、已有就只刷新）；結契者攻擊效果 → 0.15 秒後 r2 光爆並消耗"(t) {
    const w = arena("hero.mosswhisper");
    const h = w.hero;
    t.eq(h.skills.identity.id, "skill.pack_heart");
    notifyBenefit(w, h, h);
    const bond = h.statuses.pack_bond;
    t.ok(bond && bond.until - w.tick === ticks(10), "結契 10 秒");
    attackEffect(w, foe(w), "others");
    t.ok(h.statuses.pack_bond, "Others 類型不消耗結契");
    run(w, 5);
    notifyBenefit(w, h, h);
    t.eq(h.statuses.pack_bond.until, bond.until, "0.25 秒內不刷新");
    run(w, 12);
    notifyBenefit(w, h, h);
    t.eq(h.statuses.pack_bond.until, w.tick + ticks(10), "過了 0.25 秒：已有結契只刷新時間");
    const t0 = w.tick;
    attackEffect(w, foe(w), "basicMain");
    t.eq(h.statuses.pack_bond, undefined, "攻擊效果消耗結契");
    run(w, 12);
    const burst = fxOf(w, "skill.pack_heart", "strike")[0];
    t.ok(burst && burst.tick - t0 >= ticks(0.15) - 1 && burst.shape.r === 2, "0.15 秒後 r2 爆發");
    t.ok(hitsOf(w, "nachiaPackHeart").every((x) => x.element === "light"), "光元素");
  },
  "skill.0066 葉旋步：結束時 4 格內召喚物得 3 秒護盾 8%×2 最大生命與 Haste 15×2；自己不受益；重複使用換新不疊加"(t) {
    const w = arena("hero.mosswhisper", { q: "skill.leaf_hound_call" });
    const h = w.hero;
    t.eq(h.skills.movement.id, "skill.leaf_waltz");
    const hound = callHound(w);
    const pt = () => ({ ax: hound.x, ay: hound.y });
    run(w, 1, { 0: { dodge: true } }, pt());
    run(w, 25, {}, pt());
    const sh = hound.shields.filter((s) => s.key === "leafWaltz");
    t.eq(sh.length, 1, "召喚物得到護盾");
    t.ok(near(sh[0].amount, 0.16 * hound.maxHp, 1e-6), "護盾＝最大生命 8%×2");
    t.ok(near(hound.buffs.find((b) => b.key === "leafWaltz").amount, 0.3), "Haste 15×2");
    t.eq(h.shields.filter((s) => s.key === "leafWaltz").length, 0, "基礎版自己不受益");
    run(w, 1, { 0: { dodge: true } }, pt());
    run(w, 25, {}, pt());
    t.eq(hound.shields.filter((s) => s.key === "leafWaltz").length, 1, "先銷毀既有同類增益再套新的（護盾不疊）");
  },
  "skill.0082 月契躍：月獸 生命 350、護甲 20+20L；跳躍 clamp(距離/15, 0.3, 0.6)；落地硬直 5 幀後再 0.05 秒判定；技能升級時重建月獸"(t) {
    const w = arena("hero.mosswhisper", { q: "skill.moon_pact_leap" }, 6);
    const h = w.hero;
    run(w, 2);
    const f = summonsOf(w, "fenrir")[0];
    t.eq([f.maxHp, f.baseArmor], [350, 40], "生命 350、護甲 20+20×1");
    run(w, 1, { 0: { q: true } });
    t.eq(f.action?.kind, "leap");
    let landTick = -1;
    for (let i = 0; i < 80 && landTick < 0; i++) { run(w, 1); if (!f.action) landTick = w.tick; }
    run(w, 20);
    const land = fxOf(w, "skill.moon_pact_leap", "strike").find((e) => e.shape.r === 3.3);
    t.ok(land, "落地 r3.3 判定");
    t.eq(land.tick - landTick, 5 + ticks(0.05), "落地後 5 幀建立落地實例，再 0.05 秒判定");
    t.ok(hitsOf(w, "nachiaMoonPact").length >= 1, "落地 2 AP 傷害");
    h.skills.q.level = 2;
    run(w, 3);
    const f2 = summonsOf(w, "fenrir")[0];
    t.ok(f2 && f2 !== f && !f.alive, "技能等級改變：舊月獸銷毀、立刻重建");
    t.eq(f2.baseArmor, 60, "新月獸護甲 20+20×2");
  },
  "skill.0108 林息令：點選處 3 格內有敵人 → 召喚物集中攻擊；否則移動到該點；你與召喚物 3 秒 Haste 12+6L"(t) {
    const w = arena("hero.mosswhisper", { q: "skill.leaf_hound_call", r: "skill.grove_command" });
    const h = w.hero;
    const hound = callHound(w);
    const target = foe(w);
    run(w, 1, { 0: { r: true } }, { ax: target.x, ay: target.y });
    t.eq(hound.commandTargetId, target.id, "集中攻擊點選處最近的敵人");
    t.ok(near(buffOf(h, "groveCommand")[0].amount, 0.18), "英雄 Haste 12+6×1");
    t.ok(near(hound.buffs.find((b) => b.key === "groveCommand").amount, 0.18), "召喚物 Haste 同值");
    t.ok(Math.abs(buffOf(h, "groveCommand")[0].until - w.tick - ticks(3)) <= 1, "3 秒");
    h.skills.r.cooldownUntil = 0;
    const empty = { ax: h.x + 8, ay: h.y + 6 };
    run(w, 1, { 0: { r: true } }, empty);
    t.eq(hound.commandTargetId, 0);
    t.ok(hound.commandPoint && Math.hypot(hound.commandPoint.x - empty.ax, hound.commandPoint.y - empty.ay) < 0.01, "沒有敵人：移動到施放點");
  },
  "skill.0118 蛇紋祝禱：對自己施放 → 10 格內最近的召喚物為第二目標；12 秒護甲 50+5L、Haste 20+5L、召喚物回 25%；攻擊效果（非 Others）射追蹤彈"(t) {
    const w = arena("hero.mosswhisper", { q: "skill.leaf_hound_call", r: "skill.serpent_blessing" });
    const h = w.hero;
    const hound = callHound(w);
    hound.hp = 40;
    const armor0 = h.armor;
    run(w, 2, { 0: { r: true } }, { ax: h.x, ay: h.y + 4 });
    t.ok(h.statuses.serpent_blessing && hound.statuses.serpent_blessing, "自己＋最近的召喚物");
    t.eq(h.armor - armor0, 55, "英雄護甲 +50+5×1");
    t.eq(hound.statuses.serpent_blessing.armor, 55);
    t.ok(near(buffOf(h, "serpentBlessing")[0].amount, 0.25), "Haste 20+5×1");
    t.ok(hound.hp >= 40 + 0.25 * hound.maxHp - 1e-6, "召喚物立即回復 25%");
    t.ok(h.skills.r.cooldownUntil - w.tick >= ticks(80) + ticks(12) - 3, "冷卻在祝禱存續時鎖住");
    killEntity(w, hound, null); // 葉犬也受祝福、會自己射彈；移除牠，只看英雄的攻擊效果
    const f = foe(w);
    attackEffect(w, f, "others");
    run(w, 30);
    t.eq(hitsOf(w, "nachiaSerpentBlessing").length, 0, "Others 類型不射");
    h.hp = h.maxHp * 0.5;
    attackEffect(w, f, "basicMain", 1);
    run(w, 40);
    const bolts = hitsOf(w, "nachiaSerpentBlessing");
    t.ok(bolts.length === 1 && bolts[0].targetId === f.id && bolts[0].dmgType === "magic", "追蹤彈只打攻擊效果的受害者（1 AP 魔法）");
    const heal = w.eventLog.filter((e) => e.kind === "heal" && e.reason === "serpentBlessing" && e.targetId === h.id).at(-1);
    t.ok(heal && Math.abs(heal.amount - 0.025 * h.maxHp) <= 1, `治療受益者 (0.02+0.005L) 最大生命 × 強度（${heal?.amount}）`);
  },
};
