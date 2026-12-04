// 伊芮 Aurena（規格 hero.0001，portable/AURENA_Q.md、AURENA_R.md、AURENA_TRAITS.md）的技能處理器。
//   被動：裂甲 aurenaRendClaw（skill.0026）、環羽 aurenaRingFeathers（skill.0023，普攻換成羽刃 attack.0010）
//   Q：暖裂 aurenaWarmRift（skill.0077，付生命的扇形光擊、枯竭層數）、銅芒 aurenaCopperGlint（skill.0083，付生命的三連飛芒）
//   R：迫脈 aurenaPressingPulse（skill.0098，羽步位移＋強化下一次普攻）、迴響圈 aurenaEchoRing（skill.0095，終極：持續傷害並依敵人數治療）
//   普攻用 meleeBasic（attack.0001）；迴避「羽步」用 dodgeDash（skill.0068）。
// 數值在 src/content/batches/heroes_more.js 的 params；傷害係數在 params.dmg。

import { ticks, schedule, enemiesOf } from "../world.js";
import { dist, angleTo, clamp } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { addBuff } from "../essences.js";
import { aimAngle } from "../hero.js";
import { rangedBasic } from "../skills/ranged_basic.js";
import { startCooldown, castComplete, cutCooldownMaxRatio, skillReady, growth } from "../skills/skill_common.js";
import { lockUltimateCharge } from "../ultimate_charge.js";
import { ready, cast, stepCast, strike, skillProjectile, emitFx, dashAction, stepDash, victimsIn } from "../skills/skill_kit.js";
import { aimPoint, heroHeal, payHealth, lifeRatio } from "./heroes_more_common.js";
import { matesOf } from "../heroes.js";

const isBoss = (t) => !!(t.boss || t.miniBoss);
const linear = (x) => x;
/** 只打某一個目標的小範圍命中（被動追加傷害用；仍走 strike 才有統一特效）。 */
const strikeOne = (world, hero, skill, t, dmg, each = {}) =>
  strike(world, hero, skill, { kind: "circle", x: t.x, y: t.y, r: t.r + 0.05 }, dmg, { filter: (x) => x === t, each: () => each });
/** 範圍內的友方（伊芮的治療可給友方）：友方召喚物＋多人的隊友（在場、沒倒地；不含自己）。單人時通常沒有。 */
const alliesIn = (world, hero, test) => [...world.entities.filter((e) => e.alive && e.type === "summon" && e.team === hero.team && test(e)), ...matesOf(world, hero).filter(test)];

// ───────────── 被動 ─────────────

/**
 * 裂甲低血增幅（規格 St_D_DisintegratingClaw）：比例 clamp01((1−生命比例)／(1−門檻))；嚴格高於 0.35 時標暴擊，
 * 傷害與治療另 ×(1＋maxAmp×比例)。正式資料 門檻 −100、maxAmp 0 → 實際不增幅也不暴擊（保留規格配置）。
 */
export function clawLowHp(hero, p) {
  const f = clamp(((1 - lifeRatio(hero)) / (1 - p.maxAmpHpThreshold)), 0, 1);
  return { amp: p.maxAmp * f, crit: f > 0.35 };
}

/** 裂甲：每次攻擊效果依強度回復 0.16 AD，並追加 0.68 AD 物理（觸發係數 0.5×強度）；首領另 +100% 並標記暴擊。先治療再傷害。 */
export const aurenaRendClaw = {
  init(world, hero, skill) {
    hero.hooks.onAttackEffect.push((w, h, t, info) => {
      const p = skill.params, s = info.strength, boss = isBoss(t), low = clawLowHp(h, p);
      const k = s * (boss ? 1 + p.bossAmp : 1) * (1 + low.amp);
      heroHeal(w, h, h, p.healAd * h.stats.attackDamage * growth(skill, p.healM) * k, "rendClaw");
      // ApplyStrength 同時把觸發係數乘上強度（DamageData.ApplyStrength）
      if (t.alive) strikeOne(w, h, skill, t, p.dmg.claw, { amp: k - 1, critFlag: boss || low.crit, proc: p.dmg.claw.proc * s, origin: { x: h.x, y: h.y } });
    });
  },
};

/** 羽刃普攻（環羽啟用時替換普攻）：借用 rangedBasic，執行時暫時換上羽刃的參數。 */
function featherBasic(feather) {
  const withFeather = (basic, fn) => { const saved = basic.params; basic.params = feather; try { fn(); } finally { basic.params = saved; } };
  return {
    canUse: (world, hero, basic) => world.tick >= basic.cooldownUntil,
    use: (world, hero, basic, slot) => withFeather(basic, () => rangedBasic.use(world, hero, basic, slot)),
    step: (world, hero, basic) => withFeather(basic, () => rangedBasic.step(world, hero, basic)),
  };
}

/** 環羽：最多 6 羽；每次用技能（含迴避）+2 羽；有羽時 +20 Haste、普攻改為羽刃。攻擊效果與治療事件各射出一羽（同目標間隔 0.05 秒）。 */
export const aurenaRingFeathers = {
  init(world, hero, skill) {
    const p = skill.params, st = skill.state;
    st.stacks = st.stacks ?? 0;
    st.hitTimes = st.hitTimes ?? {};
    const feather = world.content.has(p.featherAttack) ? world.content.get(p.featherAttack).params : null;
    st.featherHandler = feather ? featherBasic(structuredClone(feather)) : null;
    if (st.featherHandler) hero.basicOverride = { until: Infinity, handler: st.featherHandler };
    const gain = (w) => {
      if (st.stacks >= p.maxStacks) return;
      st.stacks = Math.min(p.maxStacks, st.stacks + p.stacksPerCast);
      emitFx(w, skill, "stack", { x: hero.x, y: hero.y, stacks: st.stacks });
    };
    hero.hooks.onCast.push((w) => gain(w));
    hero.hooks.onDodge.push((w) => gain(w));
    // 攻擊效果：延後一幀再檢查羽數與目標（規格）
    hero.hooks.onAttackEffect.push((w, h, t) => schedule(w, 1 / 60, (w2) => shootFeather(w2, skill, t)));
    (hero.hmOnHeal ??= []).push((w, h, target) => shootFeather(w, skill, target));
  },
  tick(world, hero, skill) {
    const fh = skill.state.featherHandler;
    if (fh && !(hero.basicOverride?.until > world.tick)) hero.basicOverride = { until: Infinity, handler: fh }; // 別的效果暫時替換普攻後，恢復羽刃
    if (skill.state.stacks > 0) addBuff(world, hero, "attackSpeed", skill.params.haste / 100, 0.1, { key: "ringFeathers" });
  },
};

function shootFeather(world, skill, target) {
  const p = skill.params, st = skill.state, hero = world.hero;
  if (!hero.alive || st.stacks <= 0 || !target?.alive) return;
  const last = st.hitTimes[target.id];
  if (last != null && world.tick - last < ticks(p.hitCooldown)) return;
  const friendly = target.team === hero.team;
  if (friendly && lifeRatio(target) > 0.999) return;
  st.hitTimes[target.id] = world.tick;
  st.stacks--;
  if (friendly) {
    // 友方（含自己）：羽片飛向目標後治療（不再引發治療事件，防循環）
    emitFx(world, skill, "proc", { x: target.x, y: target.y });
    schedule(world, 0.12, (w) => { if (target.alive) heroHeal(w, w.hero, target, p.allyHealAp * w.hero.stats.abilityPower * growth(skill, p.allyHealM), "ringFeathers", { chain: true }); });
    return;
  }
  skillProjectile(world, hero, skill, {
    x: hero.x, y: hero.y, dir: angleTo(hero.x, hero.y, target.x, target.y), speed: p.featherSpeed, accel: p.featherAccel, maxSpeed: p.featherMaxSpeed,
    r: p.featherRadius, range: 30, homingId: target.id, onlyId: target.id, turnRate: 30, pierce: 1, dmg: p.dmg.feather, // 規格：停用途中碰撞，只打鎖定目標
    onHit: (t, r) => { if (r) heroHeal(world, world.hero, world.hero, p.selfHealAp * world.hero.stats.abilityPower * growth(skill, p.selfHealM), "ringFeathers", { chain: true }); },
  });
}

// ───────────── Q ─────────────

const witherOf = (world, skill) => (skill.state.witherUntil > world.tick ? skill.state.wither ?? 0 : 0);
const burstCost = (world, hero, skill) => (freeBurst(world, hero, skill) ? 0 : (skill.params.costBase + skill.params.costPerStack * witherOf(world, skill)) * hero.maxHp);
/**
 * 星座讓暖裂不付生命（只在戰鬥中＝房裡還有活著的敵人）：「閃金」迴避後 freeAfterDodge 秒內的「下一次」（Se_Star_Aurena_F_GB_NoSacrificeAfterDodge：
 * 每次施放都把迴避時間清掉，一次迴避只免費一次）、「淨金」沒有枯竭層數時（Se_Star_Aurena_F_GB_NoWitherNoSacrifice）。沒裝星時 params.star 是 undefined。
 * 假設：規格在「迴避當下」檢查是否在戰鬥中，本作在施放時檢查（差別只在迴避後敵人才出現的那 3 秒）。
 */
function freeBurst(world, hero, skill) {
  const st = skill.params.star;
  if (!st || !enemiesOf(world, hero.team).some((e) => e.alive && e.type !== "prop")) return false;
  if (st.freeNoWither && witherOf(world, skill) === 0) return true;
  const at = hero.dodgeStartTick ?? -1e9;
  return !!st.freeAfterDodge && at !== skill.state.dodgeUsedAt && world.tick - at <= ticks(st.freeAfterDodge);
}

/** 暖裂：付出 (5%+7%×枯竭) 最大生命，前方 65° 扇形光擊（範圍 ×(1+0.1×枯竭)）。單一目標 +100% 並暴擊；有枯竭時再 +100%×層數並暴擊。之後枯竭 +1（最多 3，3.5 秒一次清空）。 */
export const aurenaWarmRift = {
  canUse: (world, hero, skill) => skillReady(world, skill) && hero.hp > burstCost(world, hero, skill),
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    const dir = (hero.dir = aimAngle(hero));
    cast(world, hero, skill, slot, p.channel, "warmRift", (w) => {
      const h = w.hero, st = skill.state;
      castComplete(w, h, skill); // 施放完成在傷害之前（規格 OnCastComplete；B3：迴響鉚等才收得到這次的命中）
      const wither = witherOf(w, skill);
      payHealth(w, h, burstCost(w, h, skill), 1e-5); // 規格：最多付到「當前生命 − 0.00001」
      if (skill.params.star?.freeAfterDodge) skill.state.dodgeUsedAt = h.dodgeStartTick; // 「閃金」：每次施放都用掉這次迴避（規格 _lastDodgeTime＝−∞）
      const shape = { kind: "arc", x: h.x, y: h.y, r: p.radius * (1 + p.rangePerStack * wither), dir, halfArc: (p.arcDeg * Math.PI) / 360 };
      const foes = victimsIn(w, h, shape);
      const allies = alliesIn(w, h, (e) => e !== h && dist(h.x, h.y, e.x, e.y) <= shape.r + e.r);
      const single = foes.length + allies.length <= 1;
      const amp = (single ? 1 + p.singleAmp : 1) * (wither > 0 ? 1 + p.perStackAmp * wither : 1);
      strike(w, h, skill, shape, { ...p.dmg.burst, proc: single ? p.dmg.burst.proc : p.multiProc }, { dir, each: () => ({ amp: amp - 1, critFlag: single || wither > 0 }) });
      for (const a of allies) heroHeal(w, h, a, p.healAp * h.stats.abilityPower * growth(skill, p.healM) * (single ? 1 + p.singleAmp : 1), "warmRift");
      st.wither = Math.min(p.maxStacks, wither + 1);
      st.witherUntil = w.tick + ticks(p.witherTime);
      emitFx(w, skill, "stack", { x: h.x, y: h.y, stacks: st.wither });
    });
  },
  step: stepCast,
};

/** 銅芒：生命比例要高於 8%；付出 8% 最大生命，朝游標連射 3 發飛芒（間隔 1/13 秒）：每發 0.95 AP 魔法，穿透（規格 OnEntity 不銷毀投射物）。射擊期間暫停普攻。 */
export const aurenaCopperGlint = {
  canUse: (world, hero, skill) => skillReady(world, skill) && lifeRatio(hero) > skill.params.minHpRatio,
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    const dir = (hero.dir = aimAngle(hero));
    const basic = hero.skills.basic;
    basic.cooldownUntil = Math.max(basic.cooldownUntil, world.tick + ticks(p.shots * p.interval));
    cast(world, hero, skill, slot, p.channel, "copperGlint", (w) => {
      const h = w.hero;
      payHealth(w, h, h.maxHp * p.sacrifice, 1); // 規格：min(最大生命 × 比率, 當前生命 − 1)
      const st = p.star ?? {};
      for (let i = 0; i < p.shots; i++) {
        schedule(w, i * p.interval, (w2) => {
          const hh = w2.hero;
          if (!hh.alive) return;
          let did = false; // 星座「碎金附咒」：每一發只有第一個命中的敵人觸發攻擊效果
          // 起點＝施放者中心＋球內亂數 ×0.5（平面圓盤近似 insideUnitSphere）
          const ja = nextFloat(w2.rng) * Math.PI * 2, jr = Math.sqrt(nextFloat(w2.rng)) * p.jitter;
          skillProjectile(w2, hh, skill, {
            x: hh.x + Math.cos(ja) * jr, y: hh.y + Math.sin(ja) * jr, dir,
            speed: p.speed, r: p.radius, range: p.length, pierce: true, dmg: p.dmg.shot,
            ...(st.firstHitEffect ? { each: () => (did ? {} : ((did = true), { attackEffect: 1 })) } : {}),
            // 規格：命中友方＝治療（0.18 AP，成長 ×0.75）；星座「冷還原」不再碰撞友方（collisionTargets 拿掉 Ally）
            onAllyHit: st.noAllyHit ? null : (w3, mate) => heroHeal(w3, hh, mate, p.allyHealAp * hh.stats.abilityPower * growth(skill, p.allyHealM), "copperGlint"),
          });
        });
      }
      castComplete(w, h, skill);
    });
  },
  step: stepCast,
};

// ───────────── R ─────────────

/** 迫脈：以羽步（速度 ×1.1）衝向點選位置（3.5 格內）；重置普攻並給一次暴擊。4 秒內下一次普攻的攻擊效果：擊退、追加 1.25 AD。生命低於 60% 時強化：本招冷卻 −25%、追加傷害 +100% 暴擊並回復 0.67 AP。 */
export const aurenaPressingPulse = {
  // 星座「雙重理論」（DT_TwiceWithPenalty）：只能在強化狀態（生命低於門檻）施放
  canUse: (world, hero, skill) => ready.canUse(world, hero, skill) && (!skill.params.star?.empoweredOnly || lifeRatio(hero) < skill.params.threshold),
  init(world, hero, skill) {
    const st = skill.state;
    hero.hooks.onBasic.push((w, h, info) => {
      if (!(st.armedUntil > w.tick) || !(st.count > 0)) return;
      st.count--;
      st.swing = { index: info.index, tick: w.tick, empowered: st.empowered };
      if (st.count <= 0) st.armedUntil = 0;
    });
    hero.hooks.onAttackEffect.push((w, h, t, info) => {
      const sw = st.swing, p = skill.params;
      if (!sw || info.type === "others" || !info.hit?.tags?.basic || info.hit.tags.comboIndex !== sw.index || w.tick - sw.tick > ticks(2)) return;
      const s = info.strength, boss = isBoss(t);
      const k = s * (boss ? 1 + p.bossAmp : 1) * (sw.empowered ? 1 + p.lowAmp : 1);
      if (t.alive) strikeOne(w, h, skill, t, p.dmg.pulse, {
        amp: k - 1, critFlag: boss || sw.empowered, origin: { x: h.x, y: h.y },
        knockback: { dist: p.knockback, dir: angleTo(h.x, h.y, t.x, t.y), time: p.knockbackTime },
      });
      if (sw.empowered) heroHeal(w, h, h, p.healAp * h.stats.abilityPower * growth(skill, p.healM) * s * (boss ? 1 + p.bossAmp : 1), "pressingPulse");
    });
  },
  use(world, hero, skill, slot) {
    const p = skill.params, st = skill.state;
    // 規格 Se_R_DangerousTheory.OnCreate：狀態建立時以「生命比例 − 0.02」比較門檻（起手與顯示用原比例，見 canUse）
    const empowered = lifeRatio(hero) - 0.02 < p.threshold;
    startCooldown(world, skill, p.cooldown);
    if (empowered) cutCooldownMaxRatio(world, skill, p.cutRatio); // 規格 ref_00857：最大冷卻 × 比例
    const pt = aimPoint(hero, p.range);
    const d = Math.max(p.minDistance, pt.d);
    dashAction(world, hero, skill, slot, pt.a, d, d / (p.dashSpeed * p.dashMul), { ease: linear });
    for (const fn of hero.hooks.onDisplace) fn(world, hero, { kind: "dash", dir: pt.a, distance: d });
    hero.skills.basic.cooldownUntil = 0;
    hero.forcedCrits = Math.max(hero.forcedCrits ?? 0, 1);
    st.armedUntil = world.tick + ticks(p.duration);
    st.count = p.empowerCount;
    st.empowered = empowered;
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration, empowered });
    castComplete(world, hero, skill);
  },
  step: stepDash,
};

/** 迴響圈（終極）：點選 12 格內、0.25 秒通道後展開 r5.5 圓環，15 次 × 0.4 秒各 0.6 AP 魔法（首領 ×3 並暴擊）；每次依圈內敵人（首領權重 3）治療圈內友方 0.175 AP×權重。持續期間鎖定冷卻。 */
export const aurenaEchoRing = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !(skill.state.activeUntil > world.tick),
  use(world, hero, skill, slot) {
    const p = skill.params;
    if (p.star?.chargeMax) { // 星座「蓄印」（CR_ChargedCast／aux_0001）：可移動地蓄力，chargeFull 秒蓄滿、chargeMax 秒自動放出，再按就在自己腳下展開
      const max = ticks(p.star.chargeMax), full = ticks(p.star.chargeFull ?? p.star.chargeMax);
      hero.action = { kind: "charge", slot, t: 0, allowMove: true, max, full, botRelease: ticks(1), echoCharge: true };
      skill.state.recastUntil = world.tick + max + 1;
      emitFx(world, skill, "charge", { x: hero.x, y: hero.y, seconds: p.star.chargeFull ?? p.star.chargeMax });
      return;
    }
    const pt = aimPoint(hero, p.range);
    lockEchoCooldown(world, skill, p.channel);
    hero.dir = aimAngle(hero);
    cast(world, hero, skill, slot, p.channel, "echoRing", (w) => {
      echoRingTicks(w, skill, pt, 0);
      castComplete(w, w.hero, skill);
    });
  },
  step(world, hero, skill) {
    if (hero.action.echoCharge) { if (++hero.action.t >= hero.action.max) this.recast(world, hero, skill); return; }
    stepCast(world, hero, skill);
  },
  recast(world, hero, skill) { // 只有「蓄印」會設 recastUntil
    const a = hero.action?.echoCharge && hero.action.slot === skill.slot ? hero.action : null;
    const k = a ? echoChargeRatio(a) : 0;
    if (a) hero.action = null;
    skill.state.recastUntil = 0;
    lockEchoCooldown(world, skill, 0);
    echoRingTicks(world, skill, { x: hero.x, y: hero.y }, k);
    castComplete(world, hero, skill);
  },
};

/** 「蓄印」的蓄力比例：t／蓄滿時間（最多 1），超過 0.9 算滿（規格 aux_0001 DoCharge）。charge_preview.js 也用。 */
export const echoChargeRatio = (a) => { const k = Math.min(1, a.t / (a.full ?? a.max)); return k > 0.9 ? 1 : k; };

/** 開始冷卻；規格：實例存續時鎖定冷卻（delay＝之後還有幾秒通道）。 */
function lockEchoCooldown(world, skill, delay) {
  const p = skill.params, total = ticks(p.ticks * p.interval);
  startCooldown(world, skill, p.cooldown);
  if (skill.ultimate) lockUltimateCharge(world, skill, p.ticks * p.interval + delay); // 終極技：圈存續期間不充能
  else skill.cooldownUntil += total;
  skill.state.activeUntil = world.tick + total + ticks(delay);
}

/** 迴響圈的 15 次判定。k＝「蓄印」的蓄力比例 0–1：範圍 ×(1+rangeAmp·k)、傷害與治療 ×(1+effectAmp·k)（沒裝星時 k＝0，與原本相同）。 */
function echoRingTicks(w, skill, pt, k) {
  const p = skill.params, st = p.star ?? {};
  const r = p.radius * (1 + (st.rangeAmp ?? 0) * k), effect = 1 + (st.effectAmp ?? 0) * k;
  const global = st.globalHeal ?? 0; // 星座「遍照」（CR_GlobalHeal）：不在圈內的旅人（自己、召喚物）也得到 global 倍治療
  const shape = { kind: "circle", x: pt.x, y: pt.y, r };
  for (let i = 0; i < p.ticks; i++) {
    schedule(w, i * p.interval, (w2) => {
      const h = w2.hero;
      if (!h.alive) return;
      emitFx(w2, skill, "zone", { shape, seconds: p.interval });
      strike(w2, h, skill, shape, effect === 1 ? p.dmg.tick : { ...p.dmg.tick, amp: effect - 1 }, { each: (t) => (isBoss(t) ? { amp: (1 + p.bossAmp) * effect - 1, critFlag: true } : {}), fx: { quiet: i > 0 } });
      if (st.noHeal) return; // 星座「斷鏈」（CR_NoHealCooldownReduction）：迴響圈不再治療
      let weight = 0;
      for (const e of enemiesOf(w2, h.team)) if (e.type !== "prop" && dist(e.x, e.y, pt.x, pt.y) <= r + e.r) weight += isBoss(e) ? 1 + p.bossAmp : 1;
      if (weight <= 0) return;
      const amount = p.healAp * h.stats.abilityPower * growth(skill, 1) * weight * effect;
      const inside = (e) => dist(e.x, e.y, pt.x, pt.y) <= r + e.r;
      if (inside(h)) heroHeal(w2, h, h, amount, "echoRing");
      else if (global > 0) heroHeal(w2, h, h, amount * global, "echoRing");
      for (const a of alliesIn(w2, h, (e) => global > 0 || inside(e))) heroHeal(w2, h, a, inside(a) ? amount : amount * global, "echoRing");
    });
  }
}
