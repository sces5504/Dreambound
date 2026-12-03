// 赤鐵 Emberanvil（規格 Hero_Vesper，hero.0008）的技能處理器。資料與數值在 src/content/batches/heroes_more_b.js。
//   普攻：赤鐵錘 maceBasic（attack.0008）　迴避：砧衝 anvilCharge（skill.0065）
//   Q：烈陽砸 scorchSlam（0073）、戒躍擊 vowLeap（0074）　R：聖砧域 anvilSanctum（0116）、浴陽 sunRite（0091）
//   被動：堅砧 steadfastAnvil（0032）、慈光錘 mercyHammer（0030）
// 呼叫者：src/sim/batches/heroes_more_b.js（彙整後由 sim/skills/index.js 登錄）。命中一律用 strike／skillProjectile。

import { emit, ticks, enemiesOf, schedule, DT } from "../world.js";
import { dist, angleTo, clamp, dist2 } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { dealDamage, heal, addShield } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { shapeHits } from "../areas.js";
import { startCooldown, castComplete, growth } from "../skills/skill_common.js";
import { ready, cast, stepCast, strike, emitFx, dashAction, stepDash, victimsIn, holdUnstoppable, releaseUnstoppable } from "../skills/skill_kit.js";
import { isPresentHero } from "../heroes.js";
import { setArmorBonus } from "./essences_epic_legendary_kit.js";
import { passive, lerp, aimAngle, aimPoint, addBuff, attackSpeedOf as currentAttackSpeed, assistedAngle, rollBasicCrit, cutByMaxRatio, dodgeAim, startDodge, stepDodge, dodgeBase, lockCooldown, polyStrike } from "./heroes_more_b_util.js";

/** 赤鐵錘：普通＝前方 circleOffset 處半徑 circleRadius 的圓；暴擊＝前方 critReach 的大扇形。主目標 ×1、其他 ×0.5，1 AD 物理。 */
export const maceBasic = {
  canUse: (world, hero, skill) => world.tick >= skill.cooldownUntil,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const speed = currentAttackSpeed(world, hero);
    const crit = rollBasicCrit(world, hero);
    const dir = assistedAngle(world, hero, p.range + p.circleRadius * 0.5);
    hero.dir = dir;
    const index = hero.combo.index;
    hero.combo.index = (index + 1) % 4;
    hero.combo.lastSwingTick = world.tick;
    hero.action = { kind: "swing", slot, index, dir, t: 0, crit, windup: Math.max(1, Math.round(ticks(crit ? p.critChannel : p.channel) / speed)), hit: false, cancelableByDodge: true, allowMove: true };
    skill.cooldownUntil = world.tick + Math.max(2, Math.round(ticks(p.cooldown) / speed));
    skill.cooldownTotal = skill.cooldownUntil - world.tick;
    const reach = crit ? p.critReach : p.circleOffset + p.circleRadius;
    emit(world, "swing", { heroId: hero.id, index, dir, heavy: crit, range: reach, arcDeg: crit ? p.critArcDeg : 70, x: hero.x, y: hero.y });
    for (const fn of hero.hooks.onBasic) fn(world, hero, { dir, crit, index });
  },
  step(world, hero, skill) {
    const a = hero.action;
    a.t++;
    if (!a.hit && a.t >= a.windup) { a.hit = true; a.hitTick = world.tick; resolveMace(world, hero, skill, a); }
    if (a.hit && world.tick - a.hitTick >= 6) hero.action = null;
  },
};

/** 錘擊的判定形狀（普通圓／暴擊扇形）。 */
export function maceShape(hero, p, dir, crit) {
  return crit ? { kind: "arc", x: hero.x, y: hero.y, r: p.critReach, dir, halfArc: (p.critArcDeg * Math.PI) / 360 }
    : { kind: "circle", x: hero.x + Math.cos(dir) * p.circleOffset, y: hero.y + Math.sin(dir) * p.circleOffset, r: p.circleRadius };
}

function resolveMace(world, hero, skill, action) {
  const p = skill.params;
  const shape = maceShape(hero, p, action.dir, action.crit);
  const info = { dir: action.dir, crit: action.crit, index: action.index };
  const mods = {};
  for (const fn of hero.hooks.onBasicFire) fn(world, hero, info, mods); // 規格 OnAttackFired（被動的第 4 擊效果在這裡觸發）
  const cx = shape.kind === "circle" ? shape.x : hero.x, cy = shape.kind === "circle" ? shape.y : hero.y;
  const targets = enemiesOf(world, hero.team).filter((e) => shapeHits(shape, e.x, e.y, e.r)).sort((a, b) => dist2(cx, cy, a.x, a.y) - dist2(cx, cy, b.x, b.y));
  const empower = hero.nextBasicEmpower;
  targets.forEach((target, i) => {
    const ratio = i === 0 ? p.mainRatio : p.otherRatio;
    const r = dealDamage(world, {
      source: hero, target, base: hero.stats.attackDamage * ratio, type: "physical", forceCrit: action.crit,
      tags: { basic: true, heavy: action.crit, comboIndex: action.index, primary: i === 0, effect: ratio },
      knockback: { dist: action.crit ? 0.7 : 0.35, dir: action.dir }, hitstop: action.crit ? 0.08 : 0.04, dir: action.dir, proc: 1,
    });
    if (r) for (const fn of hero.hooks.onBasicHit) fn(world, hero, target, { ...info, mods, result: r, primary: i === 0 });
    if (r && i === 0 && empower) { hero.nextBasicEmpower = null; empower(world, hero, target); }
  });
  hero.lastMaceHit = { tick: world.tick, hits: targets.length }; // 砧心誓：推擊的自療也看這次近戰普攻有沒有命中
  emit(world, "swing.resolve", { heroId: hero.id, index: action.index, hits: targets.length, dir: action.dir });
}

/** 破陣踏（規格 skill.0065）的觸敵圓：角色前方 colOffset、半徑 colRadius 內有敵人。 */
export const chargeTouching = (world, hero, dir, p) => {
  const cx = hero.x + Math.cos(dir) * p.colOffset, cy = hero.y + Math.sin(dir) * p.colOffset;
  return enemiesOf(world, hero.team).some((t) => dist(cx, cy, t.x, t.y) <= p.colRadius + t.r);
};

/** 破陣踏：護盾＋直線衝刺（方向照迴避規則：移動中＝移動方向，站著＝游標；使用者 2026-12-03）（不可碰撞、不是無敵；迴避共用流程的充能與 onDodge）；前方碰到敵人就撞擊一次並停下。 */
export const anvilCharge = {
  ...dodgeBase,
  use(world, hero, skill, slot) {
    const p = skill.params;
    addShield(world, hero, p.shieldRatio * hero.maxHp, p.shieldTime);
    const pt = dodgeAim(world, hero, p); // 站著不動時同規格 Point：射程 3.7、夾點
    const invuln = hero.invulnUntil, dodgeInvuln = hero.dodgeInvuln;
    startDodge(world, hero, skill, slot, { dir: pt.dir, distance: Math.max(p.minDistance, pt.d) }, { ease: "linear" });
    hero.invulnUntil = invuln; hero.dodgeInvuln = dodgeInvuln; // 規格：只有不可碰撞，沒有 Invulnerable
  },
  step(world, hero, skill) {
    const a = hero.action;
    const p = skill.params;
    const ended = stepDodge(world, hero);
    if (a.collided) return;
    // 規格：尚未撞到時每 tick 檢查觸敵圓；結束時若還沒撞過再補檢一次（同一個檢查）
    if (!chargeTouching(world, hero, a.dir, p)) { if (ended) hero.skills.basic.cooldownUntil = 0; return; } // 結束時重置普攻
    a.collided = true;
    if (hero.action === a) { hero.action = null; hero.phasing = false; }
    hero.skills.basic.cooldownUntil = 0;
    // 撞擊圓：以當前位置與保存方向，前方 hitOffset、半徑 hitRadius（和觸敵圓不同）
    const shape = { kind: "circle", x: hero.x + Math.cos(a.dir) * p.hitOffset, y: hero.y + Math.sin(a.dir) * p.hitOffset, r: p.hitRadius };
    emitFx(world, skill, "strike", { shape, dir: a.dir });
    for (const t of victimsIn(world, hero, shape)) {
      // 規格 Default 傷害＝施放者最大生命 × 15%（不吃係數、proc 1）：本作沒有 Default 類型，以物理表示（假設）
      dealDamage(world, {
        source: hero, target: t, base: p.hpRatio * hero.maxHp, type: "physical", dir: hero.dir, knockup: p.knockup, proc: 1,
        knockback: { dist: p.knockback, dir: a.dir, time: p.knockbackTime }, hitstop: 0.06, tags: { slot: "movement", skill: "anvilCharge", effect: 0 },
      });
    }
  },
};

/** 烈陽砸：按下蓄力（可移動、不可阻擋、加護甲），再按或逾時砸地；長方形與傷害依蓄力放大。 */
export const scorchSlam = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    const full = Math.max(1, ticks(p.chargeTime / Math.max(1, currentAttackSpeed(world, hero))));
    hero.action = { kind: "charge", slot, t: 0, allowMove: true, max: ticks(p.timeout), full, botRelease: full };
    skill.state.recastUntil = world.tick + ticks(p.timeout) + 1;
    const armor = p.armorBase + p.armorPerLevel * skill.level;
    hero.armor += armor;
    hero.scorchArmor = armor; // 記在英雄身上：重建英雄後不會扣到沒加過的護甲
    holdUnstoppable(hero, skill.def.id);
    hero.skills.basic.cooldownUntil = 0; // 規格：施放時重置普攻
    emitFx(world, skill, "charge", { x: hero.x, y: hero.y, seconds: p.chargeTime });
  },
  step(world, hero, skill) {
    const a = hero.action;
    a.t++;
    hero.dir = aimAngle(hero);
    if (a.t >= a.max) this.recast(world, hero, skill);
  },
  recast(world, hero, skill) {
    const p = skill.params;
    const a = hero.action?.kind === "charge" && hero.action.slot === skill.slot ? hero.action : null;
    let k = a ? clamp(a.t / a.full, 0, 1) : 0;
    if (k > p.grace) k = 1;
    if (a) hero.action = null;
    skill.state.recastUntil = 0;
    hero.armor -= hero.scorchArmor ?? 0;
    hero.scorchArmor = 0;
    releaseUnstoppable(world, hero, skill.def.id);
    startCooldown(world, skill, p.cooldown);
    const dir = (hero.dir = aimAngle(hero));
    // 規格：滿蓄 length 7.3125／width 3.375 是縮放係數；判定盒寬＝width、深＝boxDepth×length、中心前移 boxOffset×length（後緣在 −0.25×length）
    const length = p.length * lerp(1, p.lengthMult, k), width = p.width * lerp(1, p.widthMult, k);
    const lo = p.dmg.min, hi = p.dmg.max;
    const dmg = { ...hi, ap: lerp(lo.ap ?? 0, hi.ap ?? 0, k), bonusHp: lerp(lo.bonusHp ?? 0, hi.bonusHp ?? 0, k), critFlag: k > 0.99 };
    emitFx(world, skill, "release", { x: hero.x, y: hero.y, dir, power: k });
    const ox = hero.x, oy = hero.y;
    schedule(world, p.delay, (w) => {
      if (!hero.alive) return;
      strike(w, hero, skill, { kind: "rect", x: ox, y: oy, dir, offset: p.boxOffset * length, length: p.boxDepth * length, width }, dmg, {
        each: () => ({ knockup: p.knockup * lerp(0.2, 1, k), hitstop: 0.05 + 0.07 * k }),
        onHit: (t) => applyStatus(w, t, "stun", { duration: lerp(p.stunMin, p.stunMax, k), source: hero }),
      });
    });
    castComplete(world, hero, skill);
  },
};

/** 戒躍擊：躍向游標附近的敵人並擊地；攻擊效果命中時縮減冷卻（最長冷卻的 10%×強度）。 */
export const vowLeap = {
  ...ready,
  init(world, hero, skill) {
    const p = skill.params;
    hero.hooks.onAttackEffect.push((w, h, target, info) => cutByMaxRatio(w, skill, info.strength * p.cooldownCut));
  },
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    hero.skills.basic.cooldownUntil = 0;
    const pt = aimPoint(hero, p.range);
    // 目標：游標附近（2.5 格）的敵人，否則游標點（本作設計：沒有點選目標的操作）
    let target = null, best = 2.5 ** 2;
    for (const t of enemiesOf(world, hero.team)) { const d2 = dist2(t.x, t.y, pt.x, pt.y); if (d2 < best && dist(hero.x, hero.y, t.x, t.y) <= p.range + t.r) { best = d2; target = t; } }
    const sx = target ? target.x : pt.x, sy = target ? target.y : pt.y;
    const d = dist(hero.x, hero.y, sx, sy);
    const dir = (hero.dir = angleTo(hero.x, hero.y, sx, sy));
    const stomp = (w) => {
      if (!hero.alive) return;
      releaseUnstoppable(w, hero, skill.def.id);
      // 2026-11-30 使用者指示：總傷害不變、分 2 下對上畫面——落地踏擊（ground-slam）＋ secondDelay 秒後聖光落下（holy/smite）；
      //   只有第一下觸發攻擊效果與觸發係數（第二下 attackEffect 0、proc 0）。
      const shape = { kind: "circle", x: sx, y: sy, r: p.radius }, half = { ...p.dmg.stomp, ad: p.dmg.stomp.ad / 2 };
      strike(w, hero, skill, shape, half, { each: () => ({ hitstop: 0.07 }) }); // 規格：踏擊中心＝保存的落點、不擊退
      schedule(w, p.secondDelay, (w2) => { if (hero.alive) strike(w2, hero, skill, shape, { ...half, attackEffect: 0, proc: 0 }, { fx: { secondary: true }, each: () => ({ hitstop: 0.04 }) }); });
    };
    castComplete(world, hero, skill); // 施放完成＝建立躍擊實例、在踏擊傷害之前（規格 OnCastComplete；B3：迴響鉚等才收得到這次的命中）
    if (d < p.nearDistance) {
      cast(world, hero, skill, slot, p.nearDelay, "vowLeap", stomp);
      return;
    }
    holdUnstoppable(hero, skill.def.id);
    const seconds = clamp(d / (p.speed * (hero.currentMoveMultiplier?.(world) ?? 1)), p.minTime, p.maxTime); // 規格：移速已算進時長
    dashAction(world, hero, skill, slot, dir, Math.max(0, d - p.gap), seconds, { onEnd: stomp });
    for (const fn of hero.hooks.onDisplace) fn(world, hero, { kind: "skill", dir, distance: d });
  },
  step(world, hero, skill) {
    if (hero.action?.kind === "dash") stepDash(world, hero); else stepCast(world, hero);
  },
};

/** 護爐境：場內的隊友（多人；不含施放者、倒地或不在場的人）。單人回傳空陣列。 */
const sanctumMates = (world, hero, g, p) => world.heroes.filter((m) => m !== hero && isPresentHero(m) && dist(m.x, m.y, g.x, g.y) <= p.radius + m.r);

/**
 * 護爐境（規格 skill.0116，終極）：自身施放，在腳下祝福地面 10 秒；先給自己護盾、再給場內的自己與友方各一份（自己在場內所以兩份），
 * 0.3 秒後場內敵人光傷；場內每 >0.125 秒刷新 0.4 秒增益（自己 ×2＋不可阻擋）；開場 1 秒後可再按，把場地平滑移到自己當下位置。
 * 偏離規格（使用者指示 2026-12-02「原本只能再按一次回到身邊，改成可以按很多次」）：規格的第二配置只能用一次；本作場地還在就能一直再按。
 * 冷卻鎖到場地結束才開始算（lockCooldownUntilKilled）。
 */
export const anvilSanctum = {
  ...ready,
  use(world, hero, skill) {
    const p = skill.params;
    lockCooldown(world, skill, p.duration);
    const st = skill.state;
    st.ground = { x: hero.x, y: hero.y, tx: hero.x, ty: hero.y, vx: 0, vy: 0, until: world.tick + ticks(p.duration), movableAt: world.tick + ticks(p.moveAfter), nextZone: 0, lastCheck: -Infinity };
    st.recastUntil = st.ground.until;
    const amount = p.shieldAp * hero.stats.abilityPower * growth(skill, p.shieldM);
    addShield(world, hero, amount, p.shieldTime); // 規格：先給施放者
    if (dist(hero.x, hero.y, st.ground.x, st.ground.y) <= p.radius + hero.r) addShield(world, hero, amount, p.shieldTime); // 再查場內 Self|Ally：施放者也在結果裡，來源會再給一次
    for (const mate of sanctumMates(world, hero, st.ground, p)) addShield(world, mate, amount, p.shieldTime); // 多人：場內的隊友各一份（同量）
    emitFx(world, skill, "cast", { x: hero.x, y: hero.y, dir: hero.dir });
    schedule(world, p.delay, (w) => { if (hero.alive && st.ground) strike(w, hero, skill, { kind: "circle", x: st.ground.x, y: st.ground.y, r: p.radius }, p.dmg.burst); });
    castComplete(world, hero, skill);
  },
  recast(world, hero, skill) {
    const g = skill.state.ground;
    if (!g || world.tick < g.movableAt) return; // 可以按很多次（使用者指示）；場地壽命仍從最初建立算
    g.tx = hero.x; g.ty = hero.y; // 自身模式：沒有指定點 → 角色當下位置
    g.nextZone = Math.min(g.nextZone, world.tick + ticks(0.25)); // 場地移到定位後，地面特效馬上在新位置重播（不等原本每秒一次）
    emitFx(world, skill, "blink", { x: g.x, y: g.y, dir: angleTo(g.x, g.y, g.tx, g.ty), distance: dist(g.x, g.y, g.tx, g.ty) });
  },
  tick(world, hero, skill) {
    const p = skill.params;
    const g = skill.state.ground;
    const active = g && world.tick < g.until;
    if (active) {
      // 規格 SmoothDamp（smoothTime 0.125）：臨界阻尼彈簧
      const omega = 2 / p.follow, x = omega * DT, k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
      for (const [pos, vel, target] of [["x", "vx", "tx"], ["y", "vy", "ty"]]) {
        const change = g[pos] - g[target], temp = (g[vel] + omega * change) * DT;
        g[vel] = (g[vel] - omega * temp) * k;
        g[pos] = g[target] + (change + temp) * k;
      }
      if (world.tick >= g.nextZone) { g.nextZone = world.tick + 60; emitFx(world, skill, "zone", { shape: { kind: "circle", x: g.x, y: g.y, r: p.radius }, seconds: 1 }); }
      // 規格：嚴格 elapsedSinceCheck > 0.125 才查一次；在場內就刷新 0.4 秒增益
      if ((world.tick - g.lastCheck) * DT > p.checkInterval) {
        g.lastCheck = world.tick;
        if (dist(hero.x, hero.y, g.x, g.y) <= p.radius + hero.r) skill.state.buffUntil = world.tick + ticks(p.linger);
        // 多人：場內的隊友得到一般份量（施放者的一半）的護甲與攻速，沒有不可阻擋；每次查到就刷新 0.4 秒，離場後自己消退。
        // 增益的鍵＝這塊場地（施放者）＋受益者：兩位赤鐵各開一塊時，站在兩塊裡的人兩份都有（規格：不同場地不合併）。
        for (const mate of sanctumMates(world, hero, g, p)) {
          const key = `sanctum:${hero.id}`;
          setArmorBonus(world, mate, key, p.armorBase + p.armorPerLevel * skill.level, p.linger);
          addBuff(world, mate, "attackSpeed", (p.hasteBase + p.hastePerLevel * skill.level) / 100, p.linger, { key });
        }
      }
    } else if (g) skill.state.ground = null;
    const on = world.tick < (skill.state.buffUntil ?? -1); // 場地消失後，短增益照自己的剩餘時間消退
    const want = on ? { armor: (p.armorBase + p.armorPerLevel * skill.level) * p.selfMult, haste: ((p.hasteBase + p.hastePerLevel * skill.level) * p.selfMult) / 100 } : { armor: 0, haste: 0 };
    const had = hero.sanctumBuff ?? { armor: 0, haste: 0 };
    if (want.armor !== had.armor || want.haste !== had.haste) {
      hero.armor += want.armor - had.armor;
      hero.attackHaste = (hero.attackHaste ?? 0) + want.haste - had.haste;
      hero.sanctumBuff = want;
    }
    if (on) { holdUnstoppable(hero, skill.def.id); hero.sanctumUnstoppable = true; } else if (hero.sanctumUnstoppable) { releaseUnstoppable(world, hero, skill.def.id); hero.sanctumUnstoppable = false; }
  },
};

/**
 * 燼泉禮（規格 skill.0091）：周圍爆炸＋嘲諷；6 秒增益（攻速），期間每次攻擊效果 0.1 秒後追加火焰（每份增益各一次，最多 6 份、各自計時）。
 * 追加傷害與觸發係數都乘事件強度。冷卻鎖到增益結束才開始算（傷害實例隨增益銷毀）。
 */
export const sunRite = {
  ...ready,
  init(world, hero, skill) {
    const p = skill.params;
    skill.state.buffs = skill.state.buffs ?? [];
    hero.hooks.onAttackEffect.push((w, h, target, info) => {
      const live = (skill.state.buffs ?? []).filter((b) => b.until > w.tick);
      for (let i = 0; i < live.length; i++) {
        schedule(w, p.hitDelay, (w2) => {
          if (!h.alive || !target.alive) return;
          strike(w2, h, skill, { kind: "circle", x: target.x, y: target.y, r: target.r + 0.1 }, p.dmg.bonus, { filter: (x) => x === target, each: () => ({ amp: info.strength - 1, proc: p.dmg.bonus.proc * info.strength }), fx: { quiet: true } });
        });
      }
    });
  },
  use(world, hero, skill, slot) {
    const p = skill.params;
    lockCooldown(world, skill, p.channel + p.duration);
    hero.skills.basic.cooldownUntil = 0;
    holdUnstoppable(hero, skill.def.id); // 規格：施放期間不可阻擋
    cast(world, hero, skill, slot, p.channel, "sunRite", (w) => {
      releaseUnstoppable(w, hero, skill.def.id);
      schedule(w, p.delay, (w2) => {
        if (!hero.alive) return;
        strike(w2, hero, skill, { kind: "circle", x: hero.x, y: hero.y, r: p.radius }, p.dmg.blast, {
          each: (t) => ({ knockback: { dist: p.knockback, dir: angleTo(hero.x, hero.y, t.x, t.y), time: 0.1 } }),
          onHit: (t) => { t.tauntUntil = w2.tick + ticks(p.duration); if (w2.heroes.length > 1) t.tauntHeroId = hero.id; }, // 嘲諷：單人敵人本來就以英雄為目標，僅記錄；多人＝期間內改打施放者（src/sim/heroes.js targetHero）
        });
      });
      const st = skill.state;
      st.seq = (st.seq ?? 0) + 1;
      st.buffs = (st.buffs ?? []).filter((b) => b.until > w.tick);
      const key = `sunRite:${st.seq}`;
      st.buffs.push({ until: w.tick + ticks(p.duration), key });
      while (st.buffs.length > p.maxBuffs) { const old = st.buffs.shift(); hero.buffs = hero.buffs.filter((b) => b.key !== old.key); }
      addBuff(w, hero, "attackSpeed", (p.hasteBase + p.hastePerLevel * skill.level) / 100, p.duration, { key });
      emitFx(w, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

/** 每第 4 擊：hero.basicCritEvery＝4 讓普攻擲骰必暴（rollBasicCrit）；onBasicFire 的 index 3 是第 4 擊。 */
const isFourth = (info) => info.index === 3 && !info.extra;

/** 砧心誓（規格 skill.0032）：最大生命加成；第 4 擊以前方七頂點多邊形推開敵人並暈眩（不造成傷害）；範圍內有人或這次近戰普攻有命中時回復一次生命。 */
export const steadfastAnvil = {
  ...passive,
  init(world, hero, skill) {
    const p = skill.params;
    hero.stats.maxHp += p.hpBase + p.hpPerLevel * skill.level;
    hero.basicCritEvery = 4;
    hero.hooks.onBasicFire.push((w, h, info) => {
      if (!isFourth(info)) return;
      schedule(w, 0, (w2) => { // 普攻傷害結算之後
        if (!h.alive) return;
        const { shape, filter } = polyStrike(p.points, h.x, h.y, info.dir);
        const victims = victimsIn(w2, h, shape).filter(filter);
        emitFx(w2, skill, "strike", { shape, dir: info.dir });
        const meleeHit = (h.lastMaceHit?.tick ?? -1) >= w2.tick - 1 && h.lastMaceHit.hits > 0;
        if (victims.length || meleeHit) heal(w2, h, Math.max(p.minHeal, (p.healBase + p.healPerLevel * skill.level) * h.maxHp), "passive");
        for (const t of victims) {
          if (!t.unstoppable && (t.mass ?? 1) < 50) t.knock = { dir: info.dir, remaining: p.knockback, speed: p.knockback / p.knockbackTime };
          applyStatus(w2, t, "stun", { duration: p.stun, source: h });
        }
      });
    });
  },
};

/** 餘燼庇護（規格 skill.0030）：攻擊力加成；第 4 擊 0.05 秒後揮出前方七頂點多邊形光弧（不擊退）；攻擊效果疊攻速層（有加層才刷新 4 秒），加層後滿 6 層就回復已損生命。 */
export const mercyHammer = {
  ...passive,
  init(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    st.stacks = st.stacks ?? 0;
    hero.stats.attackDamage += p.adBase + p.adPerLevel * skill.level;
    hero.basicCritEvery = 4;
    hero.hooks.onBasicFire.push((w, h, info) => {
      if (!isFourth(info)) return;
      schedule(w, p.delay, (w2) => {
        if (!h.alive) return;
        const { shape, filter } = polyStrike(p.points, h.x, h.y, info.dir);
        strike(w2, h, skill, shape, p.dmg.swipe, { filter, dir: info.dir });
      });
    });
    hero.hooks.onAttackEffect.push((w, h, target, info) => {
      const s = skill.state;
      // 規格：原層數 0 或已滿直接加一；其他須擲骰嚴格小於強度。有加層（含滿層再加）才刷新衰減計時
      if (!(s.stacks === 0 || s.stacks === p.maxStacks || nextFloat(w.rng) < info.strength)) return;
      s.stacks = Math.min(p.maxStacks, s.stacks + 1);
      s.until = w.tick + ticks(p.decay);
      emitFx(w, skill, "stack", { x: h.x, y: h.y, stacks: s.stacks });
      if (s.stacks >= p.maxStacks) heal(w, h, (h.maxHp - h.hp) * (p.healBase + p.healPerLevel * skill.level) * info.strength, "passive");
    });
  },
  tick(world, hero, skill) {
    const p = skill.params;
    const s = skill.state;
    if (s.stacks > 0 && world.tick >= (s.until ?? 0)) s.stacks = 0;
    const want = (s.stacks * (p.hasteBase + p.hastePerLevel * skill.level)) / 100;
    const had = hero.mercyHaste ?? 0;
    if (want !== had) { hero.attackHaste = (hero.attackHaste ?? 0) + want - had; hero.mercyHaste = want; }
  },
};

