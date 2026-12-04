// 綴頁 Bismuth（規格 hero.0002，portable/BISMUTH_BOOK.md、BISMUTH_BURST_RING.md、BISMUTH_SLASH_CHARGE.md）的技能處理器。
//   被動：稜瞳 bismuthPrismEyes（skill.0031，自動普攻：鎖住手動普攻，射程內有敵人就自動射出追蹤稜彈＋0.7 AP 追加）
//   迴避：躍頁 bismuthSprint（skill.0072，EaseInQuad 短衝刺＋1 秒移速 +75%、Haste +100）
//   Q／R（同一組四個候選，兩槽各自選）：落頁 bismuthFallingPages（0088）、燼環 bismuthEmberRing（0087）、
//         開卷斬 bismuthOpenSlash（0089）、暮雨 bismuthDuskRain（0086）
//   普攻用 rangedBasic（attack.0002）；有稜瞳時由稜瞳自動施放。每個 Q／R 施放時「花費一次普攻」（spendAttack）。
// 數值在 src/content/batches/heroes_more.js 的 params；傷害係數在 params.dmg。

import { ticks, emit, schedule } from "../world.js";
import { dist, angleTo, clamp } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { addBuff } from "../essences.js";
import { spawnProjectile } from "../projectiles.js";
import { aimAngle, currentAttackSpeed } from "../hero.js";
import { dodgeDash } from "../skills/dodge_dash.js";
import { rollBasicCrit } from "../skills/melee_basic.js";
import { startCooldown, castComplete, skillReady, skillDamage, cutCooldownMaxRatio } from "../skills/skill_common.js";
import { ready, strike, emitFx, dashAction, stepDash, holdUnstoppable, releaseUnstoppable, victimsIn } from "../skills/skill_kit.js";
import { aimPoint, enemiesNear, pointShot, spendAttack, basicCooldownTicks, roundEven, hasSameTravelerMemory } from "./heroes_more_common.js";

const L = (skill) => skill.level ?? 1;
const ELEMENTS = ["fire", "cold", "light", "dark"]; // 星座「百色魂」的隨機元素（規格 Random.Range(0,4)；元素順序規格沒寫，均勻抽所以不影響）
const LOCKED_BASIC = { canUse: () => false, use() {}, step(world, hero) { hero.action = null; } };
const scatter = (world, x, y, radius) => {
  const a = nextFloat(world.rng) * Math.PI * 2, r = Math.sqrt(nextFloat(world.rng)) * radius;
  return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
};
/** 書本位置：朝 10 格內最近的敵人偏移最多 2 格（規格 targetPosClamped）；沒有目標就在英雄身上。 */
function bookPoint(world, hero, p) {
  const t = enemiesNear(world, hero.team, hero.x, hero.y, p.bookRange)[0];
  if (!t) return { x: hero.x, y: hero.y };
  const d = dist(hero.x, hero.y, t.x, t.y), k = d > p.bookClamp ? p.bookClamp / d : 1;
  return { x: hero.x + (t.x - hero.x) * k, y: hero.y + (t.y - hero.y) * k };
}

// ───────────── 被動 ─────────────

/** 稜瞳：+(10+10L) Haste、鎖住手動普攻；普攻就緒且「射程＋2」內有敵人時自動射出鎖定稜彈（速度 60）：普攻傷害＋0.7 AP 魔法追加。 */
export const bismuthPrismEyes = {
  init(world, hero, skill) {
    const p = skill.params;
    hero.hmPrismEyes = true;
    hero.attackHaste = (hero.attackHaste ?? 0) + (p.hasteBase + p.hastePerLevel * L(skill)) / 100;
    hero.basicOverride = { until: Infinity, handler: LOCKED_BASIC };
  },
  tick(world, hero, skill) {
    const p = skill.params, basic = hero.skills.basic, bp = basic.params;
    if (!(hero.basicOverride?.until > world.tick)) hero.basicOverride = { until: Infinity, handler: LOCKED_BASIC }; // 別的效果暫時替換普攻後，恢復鎖定
    if (world.tick < basic.cooldownUntil || hero.statuses.stun || hero.action?.kind === "charge") return;
    const target = enemiesNear(world, hero.team, hero.x, hero.y, bp.range + p.extraRange).find((e) => e.type !== "prop");
    if (!target) return; // 沒有目標：保留充能
    const crit = rollBasicCrit(world, hero);
    const index = hero.combo.index;
    hero.combo.index = (index + 1) % 4;
    hero.combo.lastSwingTick = world.tick;
    basic.cooldownUntil = world.tick + basicCooldownTicks(world, hero);
    basic.cooldownTotal = basic.cooldownUntil - world.tick;
    const dir = angleTo(hero.x, hero.y, target.x, target.y);
    const info = { dir, crit, index }, mods = {};
    for (const fn of hero.hooks.onBasic) fn(world, hero, info);
    for (const fn of hero.hooks.onBasicFire) fn(world, hero, info, mods);
    const bx = hero.x + Math.cos(dir) * bp.muzzle, by = hero.y + Math.sin(dir) * bp.muzzle;
    const proj = spawnProjectile(world, {
      source: hero, team: hero.team, x: bx, y: by, dir, speed: p.shotSpeed, r: p.shotRadius, maxDist: bp.range + p.extraRange + 6,
      passWalls: true, damage: 0, style: "skill", homingId: target.id, turnRate: 40, tags: { basic: true },
      onHitRaw: (w, t) => {
        if (t.id !== target.id) return false; // 規格：停用途中碰撞，只打鎖定目標
        const r = dealDamage(w, {
          source: hero, target: t, base: hero.stats.attackDamage * (bp.ratio ?? 1), type: "physical", forceCrit: crit,
          tags: { basic: true, heavy: crit, comboIndex: index, primary: true, effect: 1 },
          dir, knockback: { dist: crit ? 0.35 : 0.15, dir }, hitstop: crit ? 0.05 : 0.02, proc: 1,
        });
        if (r) for (const fn of hero.hooks.onBasicHit) fn(w, hero, t, { ...info, mods, result: r });
        if (t.alive || r) skillDamage(w, hero, skill, t, { ...p.dmg.bonus, origin: { x: hero.x, y: hero.y } }); // 追加不繼承暴擊
        return true;
      },
    });
    proj.skillId = skill.id;
    proj.size = p.shotRadius;
    emit(world, "shot", { heroId: hero.id, x: bx, y: by, dir, crit, style: "skill", extra: false, empowered: false });
    emitFx(world, skill, "cast", { x: bx, y: by, dir });
  },
};

/**
 * 疾頁行：EaseInQuad 短衝刺 2.75 格（速度 20、2 充能、每 3.5 秒補 1），之後 1 秒移速 +75%、Haste +100（不衰減；再用時換新狀態、不累加）。
 * 規格：位移基類 doAttackReset=false，但新建的速度狀態（Se_M_Sprint.OnCreate）會重設普攻冷卻。
 */
export const bismuthSprint = {
  init: (world, hero, skill, slot) => dodgeDash.init(world, hero, skill, slot),
  canUse: (world, hero, skill) => dodgeDash.canUse(world, hero, skill),
  use(world, hero, skill, slot) {
    const p = skill.params;
    dodgeDash.use(world, hero, skill, slot);
    if (hero.action?.kind === "dash") hero.action.ease = (t) => t * t; // EaseInQuad
    addBuff(world, hero, "moveSpeed", p.speedBonus / 100, p.buffTime, { key: "bismuthSprint" });
    addBuff(world, hero, "attackSpeed", p.hasteBonus / 100, p.buffTime, { key: "bismuthSprintHaste" });
    hero.skills.basic.cooldownUntil = 0; // 速度狀態建立時 ResetCooldown(attackAbility)（有稜瞳時下一 tick 就自動射出）
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.buffTime });
  },
  step: (world, hero, skill) => dodgeDash.step(world, hero, skill),
};

// ───────────── Q／R ─────────────

/** 落頁：對 11 格內的目標輪流投下 3+ 枚光頁（發數 roundEven(2.51+0.4L)，最多 8；0.4 秒內射完）；每枚落點 r2.5 爆炸 1.08 AP 光屬性魔法並緩速 60% 1 秒。 */
export const bismuthFallingPages = {
  ...ready,
  use(world, hero, skill) {
    const p = skill.params;
    const st = p.star ?? {};
    // 星座「疾魂」：Q、R 裝同一個記憶時冷卻 +dupCooldown（規格 HasSameTravelerMemory）
    startCooldown(world, skill, p.cooldown + (st.dupCooldown && hasSameTravelerMemory(world, hero) ? st.dupCooldown : 0));
    // 星座「疾魂」：多射出「每秒普攻次數」（四捨五入）枚，加在上限 8 之後（規格 spawnCountOffset）
    const n = Math.min(p.maxCount, roundEven(p.countBase + p.countPerLevel * L(skill))) + (st.extraByAtkSpd ? roundEven(currentAttackSpeed(world, hero) / hero.skills.basic.params.cooldown) : 0);
    const cursor = aimPoint(hero, p.targetRange);
    const targets = enemiesNear(world, hero.team, hero.x, hero.y, p.targetRange).filter((e) => e.type !== "prop");
    let last = { x: cursor.x, y: cursor.y };
    hero.dir = aimAngle(hero);
    emitFx(world, skill, "cast", { x: hero.x, y: hero.y, dir: hero.dir });
    for (let i = 0; i < n; i++) {
      schedule(world, (i * p.window) / n, (w) => {
        const h = w.hero;
        if (!h.alive) return;
        spendAttack(w, h);
        const t = targets.length ? targets[i % targets.length] : null;
        if (t && t.alive) last = { x: t.x, y: t.y };
        const at = scatter(w, last.x, last.y, p.scatter);
        // 星座「百色魂」：每一頁擲一次元素，這一頁的爆炸改成那個元素（規格 elementalOverride；沒裝星時不抽亂數）
        const blast = st.randomElement ? { ...p.dmg.blast, element: ELEMENTS[Math.floor(nextFloat(w.rng) * 4)] } : p.dmg.blast;
        const time = pointShot(w, h, skill, h.x, h.y, at.x, at.y, { speed: p.shotSpeed, accel: p.shotAccel, maxSpeed: p.shotMaxSpeed, r: 0.3 });
        schedule(w, time, (w2) => {
          if (!w2.hero.alive) return;
          strike(w2, w2.hero, skill, { kind: "circle", x: at.x, y: at.y, r: p.radius }, blast, {
            onHit: (v) => { if (!v.unstoppable) applyStatus(w2, v, "slow", { duration: p.slowTime, amount: p.slowAmount / 100, source: w2.hero }); },
          });
        });
      });
    }
    castComplete(world, hero, skill);
  },
};

/**
 * 燼環：以自己為中心的火環（內緣 4、外緣 5.5）持續 3 秒（30 次判定），同一目標每 0.2 秒最多一次：0.7 AP 火焰魔法（觸發係數 0.375）。環存在時鎖定冷卻。
 * 同目標間隔照規格 bookRingStamp：命中時若距上次「排定時刻」（上次＋0.2 秒）不到 0.2 秒，紀錄記成排定時刻，否則記成現在。
 */
export function ringStamp(previous, now, cooldown) {
  if (previous === undefined) return now;
  const scheduled = previous + cooldown;
  return now - scheduled >= cooldown ? now : scheduled;
}
export const bismuthEmberRing = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !(skill.state.activeUntil > world.tick),
  use(world, hero, skill) {
    const p = skill.params;
    const total = ticks(p.ticks * p.interval);
    startCooldown(world, skill, p.cooldown);
    skill.cooldownUntil += total;
    skill.state.activeUntil = world.tick + total;
    if (p.star?.dashes) { skill.state.dashesLeft = p.star.dashes; skill.state.recastUntil = skill.state.activeUntil; } // 星座「奔火」：環存在時可再按衝刺
    spendAttack(world, hero);
    const last = {}, cd = ticks(p.hitCooldown);
    // 星座「長篇」（IT_AddedDurationOnHit）：每命中一次，環多 durPerHit 秒（最多加 durMax 秒）——在原本 30 次判定後面接著排
    const grow = { added: 0, extra: 0 };
    const extend = (w, i) => {
      const st = p.star;
      if (!st?.durPerHit || grow.added >= st.durMax - 1e-9) return;
      const n = Math.round(Math.min(st.durPerHit, st.durMax - grow.added) / p.interval);
      if (n <= 0) return;
      grow.added += n * p.interval;
      const more = ticks(n * p.interval);
      skill.state.activeUntil += more;
      skill.cooldownUntil += more;
      if (skill.state.recastUntil > w.tick) skill.state.recastUntil += more;
      for (let j = 0; j < n; j++, grow.extra++) { const idx = p.ticks + grow.extra; schedule(w, (idx - i) * p.interval, (w2) => ringTick(w2, idx)); }
    };
    const ringTick = (w, i) => {
      const h = w.hero;
      if (!h.alive) return;
      // grow＞0 時前幾次判定由內向外擴張（目前資料 grow 0＝照規格固定空心環）
      const k = i < p.grow ? (i + 1) / (p.grow + 1) : 1;
      const shape = { kind: "circle", x: h.x, y: h.y, r: p.outer * k };
      if (i % 5 === 0) emitFx(w, skill, "zone", { shape, inner: p.inner * k, seconds: 0.5 });
      strike(w, h, skill, shape, p.dmg.ring, {
        filter: (t) => (p.hitsInside || dist(h.x, h.y, t.x, t.y) + t.r >= p.inner * k) && !(w.tick - (last[t.id] ?? -1e9) < cd),
        onHit: (t) => { last[t.id] = ringStamp(last[t.id], w.tick, cd); extend(w, i); },
        fx: { quiet: i > 0 },
      });
    };
    for (let i = 0; i < p.ticks; i++) schedule(world, i * p.interval, (w) => ringTick(w, i));
    castComplete(world, hero, skill);
  },
  // 星座「奔火」（Se_Star_Bismuth_F_IT_SmallerRingAddDisplacement → _Dash：4 格、速度 25、線性、不可阻擋）：再按往游標方向衝刺，最多 dashes 次
  recast(world, hero, skill) {
    const st = skill.state, d = skill.params.star?.dashDistance ?? 4, dir = aimAngle(hero);
    if (!(st.dashesLeft > 0)) { st.recastUntil = 0; return; }
    if (--st.dashesLeft <= 0) st.recastUntil = 0;
    holdUnstoppable(hero, skill.def.id);
    dashAction(world, hero, skill, skill.slot, dir, d, d / (skill.params.star?.dashSpeed ?? 25), { ease: (x) => x, onEnd: (w) => releaseUnstoppable(w, hero, skill.def.id) });
    for (const fn of hero.hooks.onDisplace) fn(world, hero, { kind: "dash", dir, distance: d });
  },
  step: stepDash, // 只有「奔火」的衝刺會用到
};

/** 開卷斬：從書本位置朝 6.5 格內最近的敵人（沒有就朝游標）展開書頁斬，0.1 秒後 4.5×2.5 矩形 2.4 AD 物理、擊退；第一個命中給 1 秒移速 +(13+2L)%。2 充能。 */
export const bismuthOpenSlash = {
  ...ready,
  use(world, hero, skill) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    const origin = bookPoint(world, hero, p);
    const tgt = enemiesNear(world, hero.team, hero.x, hero.y, p.targetRange).find((e) => e.type !== "prop");
    const dir = tgt ? angleTo(origin.x, origin.y, tgt.x, tgt.y) : aimAngle(hero);
    hero.dir = dir;
    spendAttack(world, hero);
    emitFx(world, skill, "cast", { x: origin.x, y: origin.y, dir });
    schedule(world, p.delay, (w) => {
      const h = w.hero;
      if (!h.alive) return;
      let first = true;
      const shape = { kind: "rect", x: origin.x, y: origin.y, dir, offset: p.length / 2, length: p.length, width: p.width };
      // 星座「閃心」（VH_ResetOnDodge）：只打離矩形中心最近的 targetLimit 個（規格 ref_00865.targetLimitCount）
      const limit = p.star?.targetLimit;
      let only = null;
      if (limit) {
        const cx = origin.x + Math.cos(dir) * (p.length / 2), cy = origin.y + Math.sin(dir) * (p.length / 2);
        only = new Set(victimsIn(w, h, shape).sort((a, b) => dist(cx, cy, a.x, a.y) - dist(cx, cy, b.x, b.y)).slice(0, limit).map((t) => t.id));
      }
      strike(w, h, skill, shape, p.dmg.slash, {
        dir,
        ...(only ? { filter: (t) => only.has(t.id) } : {}),
        each: (t) => ({ origin: { x: h.x, y: h.y }, knockback: { dist: p.knockback, dir: angleTo(h.x, h.y, t.x, t.y), time: p.knockbackTime } }),
        onHit: () => {
          if (!first) return;
          first = false;
          addBuff(w, h, "moveSpeed", (p.speedBase + p.speedPerLevel * L(skill)) / 100, p.speedTime, { key: "openSlash" });
        },
      });
    });
    castComplete(world, hero, skill);
  },
};

/** 暮雨：按下開始蓄力（可移動、自身緩速 15%；1 秒蓄滿、1.5 秒自動放出），再按放出。發數 lerp(1, 上限, 蓄力)，上限 min(roundEven(3+0.6667L),12)。
 *  0.25 秒後對 13 格內的目標輪流落下墨點：每點 r1、0.1 秒後 1.7 AD 暗屬性物理。
 *  冷卻在按下時開始（規格：配置沒有 lockCooldownUntilKilled）。放開按鍵＝再按一次（本作輸入沒有放開事件；假設）。 */
export const bismuthDuskRain = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    hero.dir = aimAngle(hero);
    hero.action = { kind: "charge", slot, t: 0, allowMove: true, max: ticks(p.chargeMax), full: ticks(p.chargeFull) };
    skill.state.recastUntil = world.tick + ticks(p.chargeMax);
    addBuff(world, hero, "moveSpeed", -p.selfSlow / 100, p.chargeMax, { key: "duskRain" });
    emitFx(world, skill, "charge", { x: hero.x, y: hero.y, seconds: p.chargeFull });
  },
  step(world, hero, skill) {
    const a = hero.action;
    a.t++;
    if (a.t >= a.max) release(world, hero, skill, a.t);
  },
  recast(world, hero, skill) {
    const a = hero.action?.kind === "charge" && hero.action.slot === skill.slot ? hero.action : null;
    release(world, hero, skill, a ? a.t : 0);
  },
};

function release(world, hero, skill, heldTicks) {
  const p = skill.params;
  if (hero.action?.kind === "charge" && hero.action.slot === skill.slot) hero.action = null;
  skill.state.recastUntil = 0;
  hero.buffs = hero.buffs.filter((b) => b.key !== "duskRain");
  const k = clamp(heldTicks / ticks(p.chargeFull), 0, 1);
  const st = p.star ?? {};
  // 星座「定弦」：上限 12 之後再 +countOffset（規格 clampedCount＝min(round(數量),12)＋countOffset，蓄力的內插也用它）
  const maxN = Math.min(roundEven(p.countBase + p.countPerLevel * L(skill)), p.countCap) + (st.countOffset ?? 0);
  let n = Math.floor(1 + (maxN - 1) * k + 0.01);
  if (n < maxN && st.partialCdr) cutCooldownMaxRatio(world, skill, st.partialCdr); // 星座「急弦」：沒蓄滿就放出，冷卻減少最大冷卻的 partialCdr
  if (n === maxN) n += st.fullChargeBonus ?? 0; // 星座「滿弦」：蓄滿時多 fullChargeBonus 發（沒蓄滿不加）
  spendAttack(world, hero);
  emitFx(world, skill, "release", { x: hero.x, y: hero.y, dir: hero.dir, power: k, count: n });
  const cursor = aimPoint(hero, p.targetRange);
  schedule(world, p.startDelay, (w) => {
    const h = w.hero;
    if (!h.alive) return;
    const targets = (enemiesNear(w, h.team, h.x, h.y, p.targetRange)).filter((e) => e.type !== "prop");
    duskRainShot(w, skill, targets, cursor, 0, n);
  });
  castComplete(world, hero, skill);
}

/**
 * 暮雨的逐發序列（規格 bookChargeStrike）：輪到第 i 發時才讀目標當下位置；目標已遺失就直接略過這一發（不等待、不抽亂數），
 * 有建立落點才等 0.1 秒再下一發。沒有目標時沿用游標落點。預測目標速度（0.1×強度）沒做：敵人沒有速度向量（假設）。
 */
function duskRainShot(world, skill, targets, cursor, i, n) {
  const p = skill.params;
  for (; i < n; i++) {
    if (!world.hero.alive) return;
    const t = targets.length ? targets[i % targets.length] : null;
    if (t && !t.alive) continue;
    const base = t ?? cursor;
    const at = scatter(world, base.x, base.y, p.scatter);
    emitFx(world, skill, "zone", { shape: { kind: "circle", x: at.x, y: at.y, r: p.radius }, seconds: p.hitDelay });
    schedule(world, p.hitDelay, (w3) => {
      if (w3.hero.alive) strike(w3, w3.hero, skill, { kind: "circle", x: at.x, y: at.y, r: p.radius }, p.dmg.drop);
    });
    if (i + 1 < n) schedule(world, p.gap, (w2) => duskRainShot(w2, skill, targets, cursor, i + 1, n));
    return;
  }
}
