// 批次 memories_rare_b：稀有記憶的處理器（規格 St_R_*：LightningDance、OrbOfLight、PhaseShift、PillarOfFlame、RepulsiveShield、
// Scattershot、ShadowOverdrive、Smite、Somersault、StaticDischarge、SummonLittleBaam）。資料在 src/content/batches/memories_rare_b.js。
// 由 src/sim/batches/memories_rare_b.js 匯出給 SKILL_HANDLERS。命中一律 strike／skillProjectile；施放不影響移動（使用者規則）。

import { emit, ticks, schedule, findEntity, moveEntity } from "../world.js";
import { angleTo, dist, clamp } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { applyStatus, applyElement } from "../statuses.js";
import { heal, killEntity } from "../combat.js";
import { aimAngle } from "../hero.js";
import { addBuff } from "../essences.js";
import { startCooldown, castComplete, skillDamage, skillReady, specDamage, cutCooldown } from "../skills/skill_common.js";
import { ready, cast, stepCast, strike, skillProjectile, emitFx, victimsIn, holdUnstoppable, releaseUnstoppable } from "../skills/skill_kit.js";
import { spawnSummon, summonsOf, ownerSkill } from "./heroes_more_summons.js";
import { actorAttackEffect } from "./heroes_more_nachia.js";
import { walkablePoint } from "./heroes_more_common.js";
import { curHero, byLevel, circle, aimPoint, pickTarget, enemiesNear, randomOf, shuffled, cutByMaxRatio, whenGone, invuln, isReaction, REACTION, polyArea, setBuffOwner, isBuffOwner } from "./memories_rare_b_kit.js";
import { lockCooldown } from "./memories_common_rare_a_kit.js";

const targetReady = (world, hero, skill) => skillReady(world, skill) && !!pickTarget(world, hero, skill.params.range);

/** 躍霆（St_R_LightningDance）：化為無敵閃電，在目標與附近敵人間彈跳 4 次，每次 1.2 AP 光；攻擊效果縮減冷卻 5%×強度。 */
export const lightningDance = {
  init(world, hero, skill) {
    // 規格：每個攻擊效果事件都減免「自身最大未縮放冷卻」的 5%×強度（13 秒 × 0.05 × 強度）
    hero.hooks.onAttackEffect.push((w, h, t, info) => cutCooldown(w, skill, skill.params.cooldown * skill.params.cdRatioOnAttack * info.strength));
  },
  canUse: targetReady,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const target = pickTarget(world, hero, p.range);
    startCooldown(world, skill, p.cooldown);
    hero.dir = angleTo(hero.x, hero.y, target.x, target.y);
    emit(world, "cast", { heroId: hero.id, skill: "lightningDance", x: hero.x, y: hero.y, dir: hero.dir });
    emitFx(world, skill, "cast", { x: hero.x, y: hero.y, dir: hero.dir });
    hero.hidden = true; // 化成閃電：英雄不畫，只剩特效
    hero.phasing = true;
    invuln(world, hero, p.channel + p.bounceInterval * (p.bounces + 1) + 0.1);
    hero.action = { kind: "dance", slot, t: 0, allowMove: false, nextAt: ticks(p.channel + p.bounceInterval * 0.7), targetId: target.id, left: p.bounces, move: null };
  },
  step(world, hero, skill) {
    const p = skill.params, a = hero.action;
    a.t++;
    if (!a.castDone && a.t >= ticks(p.channel)) { a.castDone = true; castComplete(world, hero, skill); } // 規格 channel 0.1 秒後施放完成（建立閃電實例），在第一擊之前（B3）
    if (a.move) { // EaseOutQuart 位移到目標身後 0.4 格（規格 DispByDestination）
      const m = a.move, k = 1 - Math.pow(1 - Math.min(1, (a.t - m.t0) / m.dur), 4);
      moveEntity(world, hero, m.fx + (m.tx - m.fx) * k - hero.x, m.fy + (m.ty - m.fy) * k - hero.y);
    }
    if (a.t < a.nextAt) return;
    const target = a.targetId ? findEntity(world, a.targetId) : null;
    if (!target || a.left <= 0) { endDance(world, hero, skill); return; }
    const d = Math.max(0.01, dist(hero.x, hero.y, target.x, target.y));
    const ux = (target.x - hero.x) / d, uy = (target.y - hero.y) / d;
    a.move = { t0: a.t, dur: ticks(p.bounceInterval), fx: hero.x, fy: hero.y, tx: target.x + ux * 0.4, ty: target.y + uy * 0.4 };
    hero.dir = Math.atan2(uy, ux);
    strike(world, hero, skill, circle(target.x, target.y, target.r + 0.3), p.dmg.bolt, { filter: (e) => e === target, dir: hero.dir, fx: { dir: hero.dir } });
    a.left--;
    // 下一個目標：目標周圍 3.5 格內隨機（含自己）；沒有就擴大到 7 格；都沒有就結束（規格）
    const next = randomOf(world, enemiesNear(world, hero, target.x, target.y, p.bounceRadius)) ?? randomOf(world, enemiesNear(world, hero, target.x, target.y, p.bounceRadius * 2));
    a.targetId = next && a.left > 0 ? next.id : 0;
    a.nextAt = a.t + ticks(p.bounceInterval);
  },
};

function endDance(world, hero, skill) {
  const castDone = !!hero.action?.castDone;
  hero.hidden = false;
  hero.phasing = false;
  hero.action = null;
  emitFx(world, skill, "end", { x: hero.x, y: hero.y });
  if (!castDone) castComplete(world, hero, skill); // 保險：施放完成之前就結束
}

/** 曦珠（St_R_OrbOfLight）：向前射出穿透光球 2 AP 光；有命中時生命之火飛回，每命中一敵回復 0.25 AP（首領算 3）。 */
export const orbOfLight = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "orbOfLight", (w) => {
      const dir = hero.dir;
      let hits = 0;
      const orb = skillProjectile(w, hero, skill, {
        x: hero.x + Math.cos(dir) * p.front, y: hero.y + Math.sin(dir) * p.front, dir, speed: p.speed, accel: -p.decel, r: p.radius, range: p.range, pierce: true,
        dmg: p.dmg.orb, onHit: (t, r) => { if (r) hits += t.boss ? p.bossWeight : 1; },
      });
      whenGone(w, orb, (w2, x, y) => {
        if (!hits) return;
        emitFx(w2, skill, "proc", { x, y }); // 生命之火飛回
        const h = curHero(w2, hero);
        schedule(w2, dist(x, y, h.x, h.y) / p.returnSpeed, (w3) => {
          const h3 = curHero(w3, hero);
          if (!h3.alive) return;
          heal(w3, h3, specDamage(h3, skill, p.heal) * hits, "orbOfLight");
          emitFx(w3, skill, "buff", { x: h3.x, y: h3.y });
        });
      });
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

/** 換影（St_R_PhaseShift）：與目標互換位置，2 AP 並暈眩；0.5 秒後原地衝擊波 1.35 AP，把附近敵人擊飛並拉向中心。 */
export const phaseShift = {
  canUse: targetReady,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const target = pickTarget(world, hero, p.range);
    hero.dir = angleTo(hero.x, hero.y, target.x, target.y);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "phaseShift", (w) => {
      castComplete(w, hero, skill); // 施放完成＝建立實例的當下、傷害之前（規格 OnCastComplete → OnCastCompleteBeforePrepare；B3：迴響鉚等才收得到這次的命中）
      if (target.alive) {
        const ox = hero.x, oy = hero.y, tx = target.x, ty = target.y;
        emitFx(w, skill, "blink", { x: ox, y: oy, dir: angleTo(ox, oy, tx, ty), distance: dist(ox, oy, tx, ty) });
        applyStatus(w, target, "stun", { duration: p.stun, source: hero });
        strike(w, hero, skill, circle(tx, ty, target.r + 0.3), p.dmg.swap, { filter: (e) => e === target, fx: { secondary: true } });
        if (target.alive && !target.unstoppable) { target.x = ox; target.y = oy; } // 不可阻擋的目標不交換（規格）
        hero.x = tx; hero.y = ty;
        for (const fn of hero.hooks.onDisplace) fn(w, hero, { kind: "blink" });
        schedule(w, p.shockDelay, (w2) => {
          const h = curHero(w2, hero);
          strike(w2, h, skill, circle(tx, ty, p.shockRadius), p.dmg.shock, {
            each: () => ({ knockup: p.knockup }),
            onHit: (t) => {
              const d = dist(t.x, t.y, tx, ty);
              if (!t.unstoppable && t.alive && d > 0.6) t.knock = { dir: angleTo(t.x, t.y, tx, ty), remaining: d - 0.5, speed: (d - 0.5) / p.pullTime };
            },
          });
        });
      }
    });
  },
  step: stepCast,
};

/** 焚柱（St_R_PillarOfFlame）：目標地點 0.2 秒後火柱，立即 2.5 AP 火並擊飛，之後 2.2 秒共 2.75 AP 火（11 跳）。 */
export const pillarOfFlame = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = aimPoint(hero, p.range);
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "pillarOfFlame", (w) => {
      emitFx(w, skill, "mark", { x: pt.x, y: pt.y, shape: circle(pt.x, pt.y, p.radius), seconds: p.delay });
      schedule(w, p.delay, (w2) => {
        const shape = circle(pt.x, pt.y, p.radius);
        strike(w2, curHero(w2, hero), skill, shape, p.dmg.burst, { each: () => ({ knockup: p.knockup, hitstop: 0.04 }) });
        emitFx(w2, skill, "zone", { x: pt.x, y: pt.y, shape, seconds: (p.ticks - 1) * p.tickInterval });
        for (let i = 1; i < p.ticks; i++) schedule(w2, p.tickInterval * i, (w3) => {
          const h = curHero(w3, hero);
          for (const t of victimsIn(w3, h, shape)) skillDamage(w3, h, skill, t, { ...p.dmg.burn, ap: p.dmg.burn.ap / (p.ticks - 1), tags: { dot: true } });
        });
      });
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

/** 斥盾（St_R_RepulsiveShield）：舉盾擋下正面傷害 1.6+0.25L 秒；每次擋下對前方最多 4 個敵人射出斥力彈 2.4 AP（速率上限：0.75 秒回滿 4 發）。 */
export const repulsiveShield = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const dir = (hero.dir = aimAngle(hero));
    const seconds = byLevel(skill, p.durationBase, p.durationPerLevel);
    lockCooldown(world, skill, seconds); // 規格 lockCooldownUntilKilled：冷卻鎖到屏障結束
    skill.state.rate = 0;
    skill.state.recastUntil = world.tick + ticks(seconds); // 規格 cancelable：0.5 秒不可取消窗之後再按可收盾
    hero.action = { kind: "guard", slot, t: 0, duration: ticks(seconds), open: ticks(p.uncancellable), allowMove: true }; // 本作設計：規格自身緩速 30%，使用者規則不減速
    hero.guard = { until: world.tick + ticks(seconds), dir, halfArc: Math.PI / 2, onBlock: (w, h, hit) => repel(w, h, skill, hit) };
    holdUnstoppable(hero, skill.def.id);
    emit(world, "cast", { heroId: hero.id, skill: "repulsiveShield", x: hero.x, y: hero.y, dir });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, dir, seconds, halfArc: hero.guard.halfArc }); // halfArc：畫面照真正的格擋角度畫扇形（custom/guard-arc）
    castComplete(world, hero, skill);
  },
  step(world, hero, skill) {
    const p = skill.params, a = hero.action;
    a.t++;
    skill.state.rate = Math.min(p.rateCount, (skill.state.rate ?? 0) + p.rateCount / (p.rateTime * 60));
    if (a.t >= a.duration) endShield(world, hero, skill);
  },
  // 再按要等多久（只給 HUD 看，src/ui/hud.js；回傳 { at：可以再按的 tick, total：這段等待的總 tick }）
  recastWait: (world, hero, skill) => { const a = hero.action; return a?.kind === "guard" && a.slot === skill.slot ? { at: world.tick + Math.max(0, a.open - a.t), total: a.open } : null; },
  recast(world, hero, skill) {
    const a = hero.action;
    if (a?.kind === "guard" && a.slot === skill.slot && a.t >= a.open) endShield(world, hero, skill);
  },
};

function endShield(world, hero, skill) {
  hero.action = null;
  hero.guard = null;
  releaseUnstoppable(world, hero, skill.def.id);
  skill.state.recastUntil = 0;
  emitFx(world, skill, "end", { x: hero.x, y: hero.y });
  startCooldown(world, skill, skill.params.cooldown);
}

function repel(world, hero, skill, hit) {
  const p = skill.params, st = skill.state, g = hero.guard;
  emit(world, "block", { heroId: hero.id, entityId: hero.id, x: hero.x, y: hero.y, dir: g.dir, first: false }); // entityId：格擋閃光跟著英雄
  emitFx(world, skill, "proc", { x: hero.x, y: hero.y, dir: g.dir });
  if ((st.rate ?? 0) < 1) return;
  st.rate -= 1;
  const area = polyArea(hero.x, hero.y, g.dir, p.poly); // 規格：七點多邊形、按距中心排序、最多 4 個
  for (const t of victimsIn(world, hero, area.shape).filter(area.filter).slice(0, p.targetLimit)) {
    skillProjectile(world, hero, skill, {
      x: hero.x + Math.cos(g.dir) * 0.5, y: hero.y + Math.sin(g.dir) * 0.5, dir: angleTo(hero.x, hero.y, t.x, t.y), speed: p.projSpeed, r: p.projRadius, range: p.projRange,
      homingId: t.id, turnRate: 12, dmg: p.dmg.repel,
      // 規格：只有受害者當下正在衝刺才擊退 1.5 格（方向取屏障角色當下的前方）
      each: (v) => (v.action?.kind === "dash" || v.dashing ? { knockback: { dist: p.dashKnockback, time: p.dashKnockTime, dir: curHero(world, hero).guard?.dir ?? g.dir } } : {}),
    });
  }
  void hit;
}

/** 散影彈（St_R_Scattershot）：前方 ±17° 扇形 5 發暗彈，各 1 AD 暗、攻擊效果 0.5；暴擊率擲骰成功時多 4 發並 +20% 暴擊。 */
export const scattershot = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "scattershot", (w) => {
      const empower = nextFloat(w.rng) < hero.stats.critChance;
      const n = p.count + (empower ? p.empowerCount : 0);
      const dir = hero.dir, half = (p.spreadDeg * Math.PI) / 180;
      emitFx(w, skill, "release", { x: hero.x, y: hero.y, dir, power: empower ? 1 : 0 });
      for (let i = 0; i < n; i++) {
        const a = dir - half + (2 * half * i) / Math.max(1, n - 1);
        skillProjectile(w, hero, skill, {
          x: hero.x + Math.cos(dir) * p.front, y: hero.y + Math.sin(dir) * p.front, dir: a, speed: p.speed, r: p.radius, range: p.range,
          dmg: p.dmg.bullet, each: () => (empower ? { amp: p.empowerAmp, critFlag: true } : {}),
        });
      }
      castComplete(w, hero, skill);
    }, { post: ticks(p.post) });
  },
  step: stepCast,
};

/** 影馳（St_R_ShadowOverdrive）：0.7 秒加速 (26+4L)%（期間不能攻擊與施放），結束後攻速 +(16+4L)% 3 秒並向 8.5 格內隨機敵人射 5 枚追蹤暗彈（暴擊擲骰成功 +5 枚、暴擊）。 */
export const shadowOverdrive = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    lockCooldown(world, skill, p.speedTime); // 規格：冷卻鎖到初始 0.7 秒狀態結束
    addBuff(world, hero, "moveSpeed", byLevel(skill, p.speedBase, p.speedPerLevel) / 100, p.speedTime, { key: "shadowOverdrive" });
    const empower = nextFloat(world.rng) < hero.stats.critChance;
    cast(world, hero, skill, slot, p.speedTime, "shadowOverdrive", (w) => {
      startCooldown(w, skill, p.cooldown);
      addBuff(w, hero, "attackSpeed", byLevel(skill, p.hasteBase, p.hastePerLevel) / 100, p.hasteTime, { key: "shadowOverdriveHaste" });
      const targets = shuffled(w, enemiesNear(w, hero, hero.x, hero.y, p.missileRange));
      if (targets.length) {
        const n = p.missiles + (empower ? p.empowerMissiles : 0);
        for (let i = 0; i < n; i++) schedule(w, p.missileGap * i, (w2) => {
          const t = targets[i % targets.length], h = curHero(w2, hero);
          if (!t.alive || !h.alive) return;
          skillProjectile(w2, h, skill, {
            x: h.x, y: h.y, dir: angleTo(h.x, h.y, t.x, t.y) + (nextFloat(w2.rng) - 0.5) * 2.4, speed: p.missileSpeed, accel: p.missileAccel, maxSpeed: p.missileMaxSpeed,
            r: 0.25, range: 16, homingId: t.id, turnRate: 9, dmg: p.dmg.missile, each: () => (empower ? { critFlag: true } : {}),
          });
        });
      }
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

/** 霆罰（St_R_Smite）：目標地點 0.5 秒後落雷 r2.5：4 AP 光、暈眩 1 秒，50% 機率點燃。 */
export const smite = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = aimPoint(hero, p.range);
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "smite", (w) => {
      emitFx(w, skill, "mark", { x: pt.x, y: pt.y, shape: circle(pt.x, pt.y, p.radius), seconds: p.delay });
      schedule(w, p.delay, (w2) => {
        const h = curHero(w2, hero);
        strike(w2, h, skill, circle(pt.x, pt.y, p.radius), p.dmg.bolt, {
          each: () => ({ hitstop: 0.05 }),
          onHit: (t) => {
            if (nextFloat(w2.rng) < p.fireChance) applyElement(w2, t, "fire", 1, h);
            applyStatus(w2, t, "stun", { duration: p.stun, source: h });
          },
        });
      });
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

/** 騰翻（St_R_Somersault）：躍起 0.5 秒無敵、穿過敵人；速度 +70%（1 秒衰減）；暴擊率 +(0.2+0.1L) 4 秒；攻擊效果每次縮減冷卻 0.3 秒。 */
export const somersault = {
  init(world, hero, skill) {
    hero.hooks.onAttackEffect.push((w, h, t, info) => { if (!isReaction(info)) cutCooldown(w, skill, skill.params.cdCutOnAttack); });
  },
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params, st = skill.state;
    startCooldown(world, skill, p.cooldown);
    invuln(world, hero, p.jump);
    hero.phasing = true;
    hero.action = { kind: "somersault", slot, t: 0, duration: ticks(p.jump + p.post), land: ticks(p.jump), allowMove: true };
    addBuff(world, hero, "moveSpeed", p.speed / 100, p.speedTime, { decay: true, key: "somersault" });
    // 暴擊加成：重施放時先移除舊的（規格：找到同來源的狀態就銷毀）
    if (st.critAmt && isBuffOwner(st, hero)) hero.stats.critChance -= st.critAmt;
    const v = byLevel(skill, p.critBase, p.critPerLevel), token = (st.critToken ?? 0) + 1;
    Object.assign(st, { critAmt: v, critToken: token });
    setBuffOwner(st, hero); // 加在哪個英雄物件上（不存進狀態：見 memories_rare_b_kit.js setBuffOwner）
    hero.stats.critChance += v;
    schedule(world, p.critTime, (w) => { if (st.critToken === token && w.hero === hero) { hero.stats.critChance -= v; st.critAmt = 0; } });
    emit(world, "cast", { heroId: hero.id, skill: "somersault", x: hero.x, y: hero.y, dir: hero.dir });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.jump });
    castComplete(world, hero, skill);
  },
  step(world, hero, skill) {
    const a = hero.action;
    a.t++;
    if (a.t === a.land) { hero.phasing = false; emitFx(world, skill, "end", { x: hero.x, y: hero.y }); }
    if (a.t >= a.duration) { hero.phasing = false; hero.action = null; }
  },
};

/** 積霆（St_R_StaticDischarge）：蓄電（再按放出，最長 2.25 秒）期間護甲 +(37+3L)；放出依蓄力 1.5–7.8 AP 光、擊退、緩速 60% 2 秒；護甲在放出 1 秒後消失。 */
export const staticDischarge = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params, st = skill.state;
    hero.action = { kind: "charge", slot, t: 0, allowMove: true, max: ticks(p.maxCharge), full: ticks(p.chargeTime), botRelease: ticks(p.chargeTime) }; // 本作設計：規格蓄力自身緩速 30%，使用者規則不減速
    st.recastUntil = world.tick + ticks(p.maxCharge);
    st.armor = byLevel(skill, p.armorBase, p.armorPerLevel);
    setBuffOwner(st, hero);
    hero.armor += st.armor;
    emit(world, "cast", { heroId: hero.id, skill: "staticDischarge", x: hero.x, y: hero.y });
    emitFx(world, skill, "charge", { x: hero.x, y: hero.y, seconds: p.chargeTime });
    castComplete(world, hero, skill); // 規格 channel 0：按下就施放完成（蓄力是實例本身），放電傷害在之後（B3）
  },
  step(world, hero, skill) {
    const a = hero.action;
    a.t++;
    if (a.t >= a.max) discharge(world, hero, skill);
  },
  recast(world, hero, skill) { discharge(world, hero, skill); },
};

/** 規格 staticPush：擊退距離 Lerp(3, 0.15, Clamp01(距爆心/5.5)) × (0.35+0.65q)（近處退得遠）。 */
export const staticPush = (d, q, p) => (p.knockNear + (p.knockEnd - p.knockNear) * clamp(d / p.knockFar, 0, 1)) * (0.35 + 0.65 * q);

function discharge(world, hero, skill) {
  const p = skill.params, st = skill.state;
  const a = hero.action?.kind === "charge" && hero.action.slot === skill.slot ? hero.action : null;
  let k = a ? clamp(a.t / a.full, 0, 1) : 0;
  if (k > 0.9) k = 1; // 規格：蓄力 > 0.9 視為滿
  if (a) hero.action = null;
  st.recastUntil = 0;
  startCooldown(world, skill, p.cooldown);
  if (isBuffOwner(st, hero) && st.armor) {
    const armor = st.armor;
    st.armor = 0;
    schedule(world, p.armorLinger, (w) => { if (w.hero === hero) hero.armor -= armor; });
  }
  const r = p.radius * (p.minScale + (1 - p.minScale) * k); // 規格 scaleMultiplier(q)＝0.5＋0.5q（實際範圍只縮放一次）
  const dmg = { ...p.dmg.min, ap: p.dmg.min.ap + (p.dmg.max.ap - p.dmg.min.ap) * k };
  emitFx(world, skill, "release", { x: hero.x, y: hero.y, power: k });
  strike(world, hero, skill, circle(hero.x, hero.y, r), dmg, {
    each: (t) => ({ knockback: { dist: staticPush(dist(hero.x, hero.y, t.x, t.y), k, p), time: p.knockTime, dir: angleTo(hero.x, hero.y, t.x, t.y) }, hitstop: 0.04 + 0.05 * k }), // 從爆心往外
    onHit: (t) => applyStatus(world, t, "slow", { duration: p.slowTime, amount: p.slow / 100, source: hero }),
  });
}

/** 芒童（St_R_SummonLittleBaam）：在目標地點召喚不動的芒童（實體召喚物，92 生命、40 護甲，最多 10 隻、20 秒），
 *  每 1.5 秒以光束攻擊 5.5 格內最近的敵人 0.85 AP 光（規格 Ai_R_SummonLittleBaam_Baam_Atk：瞬間光束，芒童自己的普攻攻擊效果）；3 充能一次補滿。
 *  用 heroes_more_summons 的召喚物系統（stationary、unstoppable：規格 UnstoppableEffect）。敵人的範圍與投射物打得到它。
 *  本作設計：芒童浮在空中、不推擠（body false）；起手 0.35 秒、第一次攻擊等 0.5 秒（假設，規格未提供）。 */
export const summonLittleBaam = {
  init(world, hero, skill) { skill.refillAll = true; },
  ...ready,
  use(world, hero, skill) {
    const p = skill.params;
    const pt = walkablePoint(world, hero, aimPoint(hero, p.range), p.baamRadius); // 規格 GetValidAgentDestination_Closest
    startCooldown(world, skill, p.cooldown);
    const mine = summonsOf(world, "littleBaam").sort((a, b) => a.bornTick - b.bornTick || a.id - b.id);
    while (mine.length >= p.maxCount) killEntity(world, mine.shift(), null); // 超過上限：最舊的消失（規格）
    spawnSummon(world, hero, skill, {
      kind: "littleBaam", x: pt.x, y: pt.y, r: p.baamRadius, hp: p.baamHp, armor: p.baamArmor, speed: 0, life: p.duration,
      stationary: true, unstoppable: true, body: false, hover: true, aggro: p.attackRange + 1, firstAttack: p.firstAttack, dir: nextFloat(world.rng) * Math.PI * 2,
      attack: { cooldown: p.attackCooldown, channel: p.attackWindup, range: p.attackRange, resolve: baamZap },
    });
    emit(world, "cast", { heroId: hero.id, skill: "summonLittleBaam", x: hero.x, y: hero.y, dir: aimAngle(hero) });
    emitFx(world, skill, "zone", { x: pt.x, y: pt.y, shape: circle(pt.x, pt.y, 0.8), seconds: 1 });
    castComplete(world, hero, skill);
  },
  step() {},
};

/** 芒童的光束：芒童 → 目標的細長判定（只打鎖定的目標），英雄為傷害來源（吃英雄 AP）；命中後觸發芒童自己的攻擊效果（群心結契、蛇紋祝禱）。 */
function baamZap(world, s, target) {
  const h = world.hero, sk = ownerSkill(world, s.skillId, s.skillSnap), p = sk.params;
  const dir = angleTo(s.x, s.y, target.x, target.y), len = Math.max(0.3, dist(s.x, s.y, target.x, target.y));
  s.dir = dir;
  strike(world, h, sk, { kind: "rect", x: s.x, y: s.y, dir, offset: len / 2, length: len, width: 0.3 }, p.dmg.zap, {
    filter: (e) => e === target, dir,
    each: () => ({ origin: { x: s.x, y: s.y }, tags: { ...REACTION, summon: true } }),
    onHit: (t, r) => { if (r) actorAttackEffect(world, s, t, { strength: 1, type: "basicMain" }); },
    fx: { secondary: true, summonId: s.id },
  });
}
