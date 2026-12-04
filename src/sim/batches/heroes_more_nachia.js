// 輕語 Nachia（規格 hero.0007，portable/NACHIA_Q.md、NACHIA_R.md、NACHIA_TRAITS.md）的技能處理器。
//   被動：群心 nachiaPackHeart（skill.0029）、生息環 nachiaLifeCircle（skill.0024）
//   迴避：葉旋步 nachiaLeafWaltz（skill.0066，結尾給召喚物護盾＋攻速）
//   Q：葉犬令 nachiaLeafHoundCall（skill.0085）、月契躍 nachiaMoonPact（skill.0082）
//   R：林息令 nachiaGroveCommand（skill.0108）、蛇紋祝禱 nachiaSerpentBlessing（skill.0118，終極）
//   普攻用 rangedBasic（attack.0007）。召喚物系統在 heroes_more_summons.js（本作設計）。
// 數值在 src/content/batches/heroes_more.js 的 params；傷害係數在 params.dmg。

import { ticks, emit, schedule, findEntity, moveEntity } from "../world.js";
import { dist, angleTo, clamp } from "../geometry.js";
import { killEntity } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { nextFloat } from "../rng.js";
import { aimAngle } from "../hero.js";
import { dodgeDash } from "../skills/dodge_dash.js";
import { startCooldown, castComplete, cutCooldown, cooldownMultiplier, skillReady } from "../skills/skill_common.js";
import { lockUltimateCharge } from "../ultimate_charge.js";
import { ready, cast, stepCast, strike, skillProjectile, emitFx, easeOutQuad } from "../skills/skill_kit.js";
import { aimPoint, walkablePoint, enemiesNear, pointShot, buffAny, heroHeal, heroShield, notifyBenefit } from "./heroes_more_common.js";
import { spawnSummon, summonsOf, ownerSkill } from "./heroes_more_summons.js";
import { matesOf, heroById, withHero } from "../heroes.js";
import { setArmorBonus } from "./essences_epic_legendary_kit.js";

const L = (skill) => skill.level ?? 1;
const isBoss = (t) => !!(t.boss || t.miniBoss);

/** 英雄的攻擊效果也走 actorAttackEffect（每個英雄只掛一次；重建英雄後重新掛）。 */
function ensureHeroAttackEffect(hero) {
  if (hero.hmNachiaAE) return;
  hero.hmNachiaAE = true;
  hero.hooks.onAttackEffect.push((w, h, t, info) => actorAttackEffect(w, h, t, info));
}

/**
 * 「某個友方（英雄或召喚物）觸發了攻擊效果」：群心結契爆發、蛇紋祝禱追擊彈。規格：兩者都略過 Others 類型。
 * info: { strength, type }。
 */
export function actorAttackEffect(world, actor, target, info) {
  if (info.type === "others" || !(info.strength > 0.001)) return;
  if (!world.hero?.alive) return;
  // 多人：結契／祝禱掛在隊友身上時，爆發與追擊彈算在給的人（輕語）身上——以他為焦點執行（狀態上記了 ownerId；單人沒有這個欄位）
  for (const key of ["pack_bond", "serpent_blessing"]) {
    const st = actor.statuses?.[key], owner = st?.ownerId ? heroById(world, st.ownerId) : null;
    if (owner && owner !== world.hero) withHero(world, owner, () => actorEffectOf(world, actor, target, info, key));
    else actorEffectOf(world, actor, target, info, key);
  }
}
/** 多人：隊友的攻擊效果也要走 actorAttackEffect（他身上可能有結契／祝禱）。英雄重建後掛點會不見，所以輕語的被動每 tick 補掛。 */
const linkMates = (world, hero) => { for (const m of matesOf(world, hero)) ensureHeroAttackEffect(m); };
/** 狀態要不要記「是誰給的」：多人才記（單人的狀態資料不變）。 */
const ownerTag = (world, hero) => (world.heroes.length > 1 ? { ownerId: hero.id } : {});

function actorEffectOf(world, actor, target, info, which) {
  const h = world.hero;
  if (!h?.alive) return;
  // 群心：結契持有者觸發攻擊效果 → 在受害者位置 0.15 秒後爆發，消耗結契
  const bond = which === "pack_bond" ? actor.statuses?.pack_bond : null;
  if (bond && bond.until > world.tick) {
    delete actor.statuses.pack_bond;
    emit(world, "status", { targetId: actor.id, status: "pack_bond", on: false });
    const sk = ownerSkill(world, bond.skillId, bond.snap);
    const p = sk.params, x = target.x, y = target.y, strength = info.strength;
    emitFx(world, sk, "mark", { targetId: target.id, seconds: p.burstDelay + 0.1 });
    schedule(world, p.burstDelay, (w) => {
      if (!w.hero.alive) return;
      // 子實例繼承攻擊效果強度（ApplyStrength：傷害與觸發係數都乘強度）
      strike(w, w.hero, sk, { kind: "circle", x, y, r: p.burstRadius }, p.dmg.burst, { each: () => ({ amp: strength - 1, proc: p.dmg.burst.proc * strength }) });
    });
  }
  // 蛇紋祝禱：受益者每次攻擊效果，從受益者射出追蹤彈（暈眩 0.5×強度秒、1 AP×強度、治療受益者）
  const bless = which === "serpent_blessing" ? actor.statuses?.serpent_blessing : null;
  if (bless && bless.until > world.tick && target.alive) {
    const sk = ownerSkill(world, bless.skillId, bless.snap);
    const p = sk.params, strength = info.strength;
    skillProjectile(world, h, sk, {
      x: actor.x, y: actor.y, dir: angleTo(actor.x, actor.y, target.x, target.y), speed: p.boltSpeed, accel: p.boltAccel, maxSpeed: p.boltMaxSpeed,
      r: p.boltRadius, range: 30, homingId: target.id, onlyId: target.id, turnRate: 30, pierce: 1, dmg: p.dmg.bolt, // 規格：停用途中碰撞，只打鎖定的受害者
      each: () => ({ amp: strength - 1, proc: p.dmg.bolt.proc * strength }), // 按事件強度縮放（ApplyStrength）
      onHit: (t, r) => {
        if (!t.unstoppable) applyStatus(world, t, "stun", { duration: p.boltStun * strength, source: h });
        if (r && actor.alive) heroHeal(world, world.hero, actor, (p.boltHealBase + p.boltHealPerLevel * L(sk)) * actor.maxHp * strength, "serpentBlessing", { chain: true });
      },
    });
  }
}

// ───────────── 被動 ─────────────

/** 群心：英雄治療、護盾或給有益狀態時，對友方結契（10 秒，每目標新建間隔 0.25 秒）。結契持有者觸發攻擊效果 → 光屬性爆發。 */
export const nachiaPackHeart = {
  init(world, hero, skill) {
    ensureHeroAttackEffect(hero);
    skill.state.lastBond = skill.state.lastBond ?? {};
    (hero.hmOnBenefit ??= []).push((w, h, target) => {
      if (!target?.alive || target.team !== h.team || !target.statuses) return;
      const p = skill.params, st = skill.state;
      const last = st.lastBond[target.id];
      if (last != null && w.tick - last < ticks(p.bondGap)) return;
      const cur = target.statuses.pack_bond;
      if (cur && cur.until > w.tick) { cur.until = w.tick + ticks(p.bondTime); return; }
      st.lastBond[target.id] = w.tick;
      if (target.type === "hero" && target !== h) ensureHeroAttackEffect(target); // 多人：隊友結契 → 他的攻擊效果也要能引爆
      target.statuses.pack_bond = { until: w.tick + ticks(p.bondTime), skillId: skill.id, ...ownerTag(w, h), snap: { id: skill.id, def: skill.def, params: skill.params, level: skill.level, slot: skill.slot, hitMods: [], onSkillHit: [] } };
      emit(w, "status", { targetId: target.id, status: "pack_bond", on: true });
      emitFx(w, skill, "stack", { x: target.x, y: target.y, stacks: 2 });
    });
  },
  tick(world, hero) { linkMates(world, hero); },
};

/** 生息環：召喚物分享英雄的攻速／移速加成與護甲（比例 0.35+0.15L）；英雄每次攻擊效果（非 Others）治療所有召喚物並延長有限時長。 */
export const nachiaLifeCircle = {
  init(world, hero, skill) {
    hero.hmSummonShare = skill.params.shareBase + skill.params.sharePerLevel * L(skill);
    hero.hooks.onAttackEffect.push((w, h, t, info) => {
      if (info.type === "others") return;
      const p = skill.params;
      for (const s of summonsOf(w)) {
        heroHeal(w, h, s, (p.healBase + p.healPerLevel * L(skill)) * s.maxHp, "lifeCircle");
        if (s.expireTick !== Infinity) {
          const want = p.addBase + p.addPerLevel * L(skill);
          const age = (w.tick - s.bornTick) / 60;
          const cap = Math.max(0, s.maxLife - (age - s.addedLife));
          const add = Math.min(want, cap);
          s.expireTick += ticks(add);
          s.addedLife += add;
        }
      }
    });
  },
  tick(world, hero, skill) { hero.hmSummonShare = skill.params.shareBase + skill.params.sharePerLevel * L(skill); },
};

// ───────────── 迴避 ─────────────

/** 葉旋步：通用迴避（速度 25、線性、重置普攻）；結束時在落點 4 格內的友方（召喚物 ×2，基礎不含自己）得 3 秒護盾 8% 最大生命與 15 Haste。
 *  規格：對每個對象先銷毀既有同類增益再套新的（護盾用 key "leafWaltz" 取代，Haste 用 buff key 取代，不疊加）。 */
export const nachiaLeafWaltz = {
  init: (world, hero, skill, slot) => dodgeDash.init(world, hero, skill, slot),
  canUse: (world, hero, skill) => dodgeDash.canUse(world, hero, skill),
  use(world, hero, skill, slot) { dodgeDash.use(world, hero, skill, slot); skill.state.dashing = true; },
  step(world, hero, skill) {
    dodgeDash.step(world, hero, skill);
    if (hero.action?.kind === "dash") return;
    skill.state.dashing = false;
    const p = skill.params, st = p.star;
    emitFx(world, skill, "zone", { shape: { kind: "circle", x: hero.x, y: hero.y, r: p.buffRadius }, seconds: 0.4 });
    for (const s of summonsOf(world)) {
      if (dist(s.x, s.y, hero.x, hero.y) > p.buffRadius + s.r) continue;
      heroShield(world, hero, s, p.shieldRatio * s.maxHp * p.summonMul, p.buffTime, "leafWaltz");
      buffAny(world, s, "attackSpeed", (p.haste * p.summonMul) / 100, p.buffTime, "leafWaltz");
      if (st?.armor) buffAny(world, s, "armor", st.armor, p.buffTime, "waltzArmor"); // 星座「鐵步舞」：目標護甲（召喚物系統讀 buffs 的 armor）
    }
    // 多人：圈內的隊友也是友方（規格：每個合格對象先銷毀既有同類增益再套新的；召喚物才 ×2，隊友一倍；護盾看對象自己的最大生命）
    for (const m of matesOf(world, hero, hero, p.buffRadius)) {
      heroShield(world, hero, m, p.shieldRatio * m.maxHp, p.buffTime, "leafWaltz");
      buffAny(world, m, "attackSpeed", p.haste / 100, p.buffTime, "leafWaltz");
      if (st?.armor) setArmorBonus(world, m, "waltzArmor", st.armor, p.buffTime);
    }
    // 星座「獨舞」（Se_Star_Nachia_L_SelfWaltz）：增益也給自己，效果 selfMul 倍（「鐵步舞」的護甲也照比例）
    if (st?.selfMul) {
      const k = st.selfMul;
      heroShield(world, hero, hero, p.shieldRatio * hero.maxHp * k, p.buffTime, "leafWaltz");
      buffAny(world, hero, "attackSpeed", (p.haste * k) / 100, p.buffTime, "leafWaltz");
      if (st.armor) {
        const add = st.armor * k; // 同時改 stats.armor：星座的條件護甲（群護等）會把 armor 重設成 stats.armor
        hero.stats.armor += add; hero.armor += add;
        schedule(world, p.buffTime, (w) => { if (w.hero === hero) { hero.stats.armor -= add; hero.armor -= add; } });
      }
    }
  },
};

// ───────────── Q ─────────────

/** 葉犬令：點選 14 格內落點，0.05 秒後 r2 衝擊（2 AP 魔法、擊飛、暈眩 0.4 秒）並召喚一隻葉犬（最多 5 隻，超過殺最舊的）。2 充能。 */
export const nachiaLeafHoundCall = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    const pt = walkablePoint(world, hero, aimPoint(hero, p.range), p.houndRadius); // 落點修正到房間內可走的位置
    cast(world, hero, skill, slot, p.channel, "leafHoundCall", (w) => {
      const h = w.hero;
      const mine = summonsOf(w, "leafHound").sort((a, b) => a.bornTick - b.bornTick || a.id - b.id);
      while (mine.length >= p.maxCount) killEntity(w, mine.shift(), null);
      const hound = spawnSummon(w, h, skill, {
        kind: "leafHound", x: pt.x, y: pt.y, r: p.houndRadius, hp: p.houndHp, armor: p.houndArmorBase + p.houndArmorPerLevel * L(skill), speed: p.houndSpeed,
        life: p.houndLife, dir: Math.floor(nextFloat(w.rng) * 360) * (Math.PI / 180),
        attack: { cooldown: p.biteCooldown, channel: p.biteChannel, range: p.biteRange, length: p.biteLength, width: p.biteWidth, offset: p.biteOffset, dmg: p.dmg.bite, selfEffect: 1 },
      });
      // 星座「葉犬狂奔」：規格的時間＝hasteDuration＋出生動畫＋出生後的呆滯；本作召喚物出生後呆 0.3 秒（假設：出生動畫算在這 0.3 秒裡）
      if (p.star?.spawnHaste) buffAny(w, hound, "attackSpeed", p.star.spawnHaste / 100, (p.star.spawnHasteTime ?? 5) + 0.3, "houndFrenzy");
      emitFx(w, skill, "zone", { shape: { kind: "circle", x: pt.x, y: pt.y, r: p.landRadius }, seconds: 0.3 });
      schedule(w, p.landDelay, (w2) => {
        if (!w2.hero.alive) return;
        strike(w2, w2.hero, skill, { kind: "circle", x: pt.x, y: pt.y, r: p.landRadius }, p.dmg.land, {
          each: () => ({ knockup: p.knockup }),
          onHit: (t) => applyStatus(w2, t, "stun", { duration: p.landStun, source: w2.hero }),
        });
      });
      castComplete(w, w.hero, skill);
    });
  },
  step: stepCast,
};

/** 月獸跳躍的動作（召喚物系統逐 tick 呼叫 step）：準備 0.2 秒 → EaseOutQuad 位移 → 0.3 秒硬直、找 r8 目標 → 5 幀後建立落地實例，再 0.05 秒判定。 */
function leapAction(world, skill, f, to) {
  const p = skill.params;
  const from = { x: f.x, y: f.y };
  const d = dist(from.x, from.y, to.x, to.y);
  const dur = Math.max(1, ticks(clamp(d / p.leapSpeed, p.leapMin, p.leapMax)));
  const prep = ticks(p.leapPrep);
  f.invulnUntil = world.tick + prep + dur + 6;
  f.phasing = true;
  f.dir = angleTo(from.x, from.y, to.x, to.y);
  return {
    kind: "leap", phaseName: "windup", t: 0,
    step(w, s) {
      const a = s.action;
      a.t++;
      if (a.t <= prep) return;
      const k = easeOutQuad(Math.min(1, (a.t - prep) / dur));
      a.phaseName = "dash";
      s.x = from.x + (to.x - from.x) * k;
      s.y = from.y + (to.y - from.y) * k;
      s.jumpHeight = Math.sin(Math.PI * k) * 1.6;
      if (a.t < prep + dur) return;
      s.jumpHeight = 0;
      s.phasing = false;
      moveEntity(w, s, 0, 0); // 落在障礙裡就推出來
      s.action = null;
      s.staggerUntil = w.tick + ticks(p.landStagger);
      const near = enemiesNear(w, s.team, s.x, s.y, p.aggroRadius)[0];
      if (near) { s.commandTargetId = near.id; s.commandUntil = w.tick + ticks(4); s.dir = angleTo(s.x, s.y, near.x, near.y); }
      landStrike(w, skill, s, p.landRadius);
    },
  };
}

/**
 * 月獸的落地實例：5 幀後建在月獸當下位置，延遲 landDelay 後判定（Ai_Q_MoonlightPact_Land damageDelay 0.05）：傷害、擊退、暈眩、治療月獸。
 * 星座「同契」（selfHealMul）：每命中一個敵人，輕語也回復（月獸的回復比例 × selfHealMul）× 自己的最大生命（規格：月獸還在才治療）。
 */
function landStrike(world, skill, s, r, fx = null, squash = 1) { // fx：判定事件多帶的畫面資料（迴斬契：variant spin）；squash＜1＝上下較扁的橢圓判定
  const p = skill.params;
  schedule(world, 5 / 60, (w1) => {
    if (!s.alive || !w1.hero.alive) return;
    const lx = s.x, ly = s.y;
    schedule(w1, p.landDelay, (w2) => {
      if (!w2.hero.alive) return;
      const sk = ownerSkill(w2, s.skillId, s.skillSnap);
      const ratio = () => p.landHealBase + p.landHealPerLevel * L(sk);
      const shape = squash < 1 ? { kind: "ellipse", x: lx, y: ly, r, rx: r, ry: r * squash } : { kind: "circle", x: lx, y: ly, r };
      strike(w2, w2.hero, sk, shape, p.dmg.land, {
        ...(fx ? { fx } : {}),
        each: (t) => ({ origin: { x: lx, y: ly }, knockback: { dist: p.landKnockback, dir: angleTo(lx, ly, t.x, t.y), time: 0.25 } }),
        onHit: (t) => {
          applyStatus(w2, t, "stun", { duration: p.landStun, source: w2.hero });
          if (s.alive) heroHeal(w2, w2.hero, s, ratio() * s.maxHp, "moonPact");
          if (s.alive && sk.params.star?.selfHealMul) heroHeal(w2, w2.hero, w2.hero, ratio() * w2.hero.maxHp * sk.params.star.selfHealMul, "moonPact");
        },
      });
    });
  });
}

function fenrirOf(world, skill) {
  const id = skill.state.fenrirId;
  const f = id ? findEntity(world, id) : null;
  return f && f.type === "summon" ? f : null;
}

/** 月契躍：裝備時自動召喚月獸（無時限）；死亡後 15 秒（受冷卻縮減）重生。按下：月獸跳到點選位置（12 格內），落地 r3.3 傷害、暈眩並治療月獸。月獸每次普攻縮減本技能冷卻 1 秒。 */
export const nachiaMoonPact = {
  init(world, hero, skill) { skill.state.config = skill.state.config ?? 0; },
  tick(world, hero, skill) {
    const p = skill.params, st = skill.state;
    const alive = fenrirOf(world, skill);
    // 規格：技能等級改變時銷毀月獸並清引用，下一次更新照目前配置（0）重建（護甲等屬性在召喚時決定）
    if (alive && st.fenrirLevel != null && st.fenrirLevel !== L(skill)) { killEntity(world, alive, null); st.fenrirId = 0; st.config = 0; }
    else if (alive) return;
    if (st.fenrirId) { // 剛死：切到「重生」配置
      st.fenrirId = 0;
      st.config = 1;
      st.respawnAt = world.tick + Math.round(ticks(p.respawnCooldown) * cooldownMultiplier(skill));
      skill.cooldownUntil = Math.max(skill.cooldownUntil, st.respawnAt);
      skill.cooldownTotal = Math.max(1, st.respawnAt - world.tick);
      return;
    }
    if (st.config === 1 && world.tick < (st.respawnAt ?? 0)) return;
    const a = nextFloat(world.rng) * Math.PI * 2;
    const f = spawnSummon(world, hero, skill, {
      kind: "fenrir", x: hero.x + Math.cos(a) * 1.6, y: hero.y + Math.sin(a) * 1.6, r: p.fenrirRadius, mass: 3, hp: p.fenrirHp,
      armor: p.fenrirArmorBase + p.fenrirArmorPerLevel * L(skill), speed: p.fenrirSpeed, life: 0, dir: nextFloat(world.rng) * Math.PI * 2,
      attack: { cooldown: p.clawCooldown, channel: p.clawChannel, range: p.clawRange, length: p.clawLength, width: p.clawWidth, offset: p.clawOffset, dmg: p.dmg.claw, selfEffect: 1 },
      onAttack: (w) => { const sk = ownerSkill(w, skill.id, null); if (sk) cutCooldown(w, sk, p.cutPerAttack); },
    });
    moveEntity(world, f, 0, 0);
    st.fenrirId = f.id;
    st.fenrirLevel = L(skill);
    st.config = 0;
    emitFx(world, skill, "zone", { shape: { kind: "circle", x: f.x, y: f.y, r: 1.2 }, seconds: 0.4 });
  },
  canUse(world, hero, skill) {
    if (skill.params.star?.noCast) return false; // 星座「芬里爾之誓」：不能再施放（月獸照常召喚、變強）
    const f = fenrirOf(world, skill);
    return !!f && skillReady(world, skill) && f.action?.kind !== "leap";
  },
  use(world, hero, skill) {
    const p = skill.params;
    const f = fenrirOf(world, skill);
    startCooldown(world, skill, p.cooldown);
    if (p.star?.noJump) { // 星座「迴斬契」（MP_NoJump）：不跳躍，落地實例直接建在月獸當下位置（月獸硬直 0.15 秒、範圍 ×(1＋landRadiusMul)）
      f.staggerUntil = world.tick + ticks(0.15);
      if (f.action?.kind === "attack") f.action = null;
      const r = p.landRadius * (1 + (p.star.landRadiusMul ?? 0));
      landStrike(world, skill, f, r, { variant: "spin", entityId: f.id, seconds: 0.4, squash: 0.75 }, 0.75); // 判定與爪痕都是上下 0.75 的橢圓（使用者 2026-12-04） // 畫面：月獸原地撕裂轉一圈（strike.spin，使用者 2026-12-04「像沃維克那樣撕裂轉一圈」）
      emitFx(world, skill, "cast", { x: f.x, y: f.y, dir: f.dir });
      castComplete(world, hero, skill);
      return;
    }
    const pt = walkablePoint(world, f, aimPoint(hero, p.range), f.r); // 規格：從月獸位置以 Closest 修正落點
    f.action = leapAction(world, skill, f, { x: pt.x, y: pt.y });
    emitFx(world, skill, "cast", { x: f.x, y: f.y, dir: f.dir });
    emitFx(world, skill, "zone", { shape: { kind: "circle", x: pt.x, y: pt.y, r: p.landRadius }, seconds: 0.5 });
    castComplete(world, hero, skill);
  },
};

// ───────────── R ─────────────

/** 林息令：點選 20 格內，3 格內有敵人 → 所有召喚物集中攻擊它；否則移動到該點。英雄與召喚物 3 秒 Haste 12+6L。 */
export const nachiaGroveCommand = {
  ...ready,
  use(world, hero, skill) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    const pt = aimPoint(hero, p.range);
    const target = enemiesNear(world, hero.team, pt.x, pt.y, p.searchRadius)[0] ?? null;
    const haste = (p.hasteBase + p.hastePerLevel * L(skill)) / 100;
    buffAny(world, hero, "attackSpeed", haste, p.buffTime, "groveCommand");
    const speed = p.star?.speedMul ? haste * p.star.speedMul : 0; // 星座「風語」（NW_MovSpeed）：攻速加成的 speedMul 倍也加到移動速度（英雄與召喚物）
    if (speed) buffAny(world, hero, "moveSpeed", speed, p.buffTime, "groveCommandSpeed");
    notifyBenefit(world, hero, hero);
    let tp = 0;
    for (const s of summonsOf(world)) {
      if (p.star?.teleport && !s.stationary && s.action?.kind !== "leap") { // 星座「召返」（NW_Teleport）：召喚物瞬移到施放點（排成小圈，避免疊在一起）
        const a = (tp++ * 2.4) % (Math.PI * 2), d = tp > 1 ? 0.9 : 0;
        const to = walkablePoint(world, { x: pt.x, y: pt.y }, { x: pt.x + Math.cos(a) * d, y: pt.y + Math.sin(a) * d }, s.r);
        emitFx(world, skill, "zone", { shape: { kind: "circle", x: s.x, y: s.y, r: 0.8 }, seconds: 0.25 });
        s.x = to.x; s.y = to.y; s.action = null;
        moveEntity(world, s, 0, 0);
      }
      buffAny(world, s, "attackSpeed", haste, p.buffTime, "groveCommand");
      if (speed) buffAny(world, s, "moveSpeed", speed, p.buffTime, "groveCommandSpeed");
      notifyBenefit(world, hero, s);
      if (target) { s.commandTargetId = target.id; s.commandPoint = null; } else { s.commandTargetId = 0; s.commandPoint = { x: pt.x, y: pt.y }; }
      s.commandUntil = world.tick + ticks(target ? p.focusTime : p.moveTime);
      emitFx(world, skill, "buff", { x: s.x, y: s.y, seconds: 0.4 });
    }
    // 指令投射物只是呈現（規格：抵達時沒有額外效果）
    const end = target ?? pt;
    pointShot(world, hero, skill, hero.x, hero.y, end.x, end.y, { speed: p.markSpeed, accel: p.markAccel, maxSpeed: p.markMaxSpeed, r: 0.25 });
    if (target) emitFx(world, skill, "mark", { targetId: target.id, seconds: p.focusTime });
    else emitFx(world, skill, "zone", { shape: { kind: "circle", x: pt.x, y: pt.y, r: 1 }, seconds: 0.5 });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: 0.4 });
    castComplete(world, hero, skill);
  },
};

function blessTarget(world, hero, skill, target) {
  const p = skill.params;
  const until = world.tick + ticks(p.duration);
  if (target.type === "hero" && target !== hero) { // 多人：祝禱隊友 → 他的攻擊效果也射蛇紋彈；護甲在到期時對一次帳（平常由 tick 逐 tick 對）
    ensureHeroAttackEffect(target);
    const id = target.id;
    schedule(world, p.duration + 0.05, (w) => { const m = heroById(w, id); if (m) syncSerpentArmor(w, m); });
  }
  target.statuses.serpent_blessing = {
    until, skillId: skill.id, armor: p.armorBase + p.armorPerLevel * L(skill), ...ownerTag(world, hero),
    snap: { id: skill.id, def: skill.def, params: skill.params, level: skill.level, slot: skill.slot, hitMods: [], onSkillHit: [] },
  };
  if (p.star?.secondWind) { target.statuses.serpent_blessing.secondWind = p.star.secondWind; hookSecondWind(target); } // 星座「蛇蛻」
  emit(world, "status", { targetId: target.id, status: "serpent_blessing", on: true });
  buffAny(world, target, "attackSpeed", (p.hasteBase + p.hastePerLevel * L(skill)) / 100, p.duration, "serpentBlessing");
  if (target.type === "summon") heroHeal(world, hero, target, p.summonHeal * target.maxHp, "serpentBlessing");
  notifyBenefit(world, hero, target);
  emitFx(world, skill, "buff", { x: target.x, y: target.y, seconds: 0.6, targetId: target.id });
}

/**
 * 星座「蛇蛻」（SB_SecondWind）：帶祝禱的對象（英雄、召喚物、隊友）受到致命傷 → 生命留 1、移除祝禱（含攻速），
 * 再用輕語的治療回復 secondWind × 最大生命。接在對象原本的 onFatal 前面；英雄重建後 onFatal 會不見，所以祝禱的 tick 每次補掛。
 */
function hookSecondWind(t) {
  if (t.hmSecondWindHooked) return;
  t.hmSecondWindHooked = true;
  const prev = t.onFatal;
  t.onFatal = (w, x) => {
    const b = x.statuses?.serpent_blessing;
    if (!(b && b.until > w.tick && b.secondWind)) return prev ? prev(w, x) : false;
    delete x.statuses.serpent_blessing;
    emit(w, "status", { targetId: x.id, status: "serpent_blessing", on: false });
    x.buffs = (x.buffs ?? []).filter((buff) => buff.key !== "serpentBlessing");
    x.hp = 1;
    const owner = (b.ownerId && heroById(w, b.ownerId)) || w.hero;
    heroHeal(w, owner, x, x.maxHp * b.secondWind, "serpentBlessing");
    return true;
  };
}

/** 英雄身上的祝禱護甲（重建英雄時 armor 會重算，所以記在英雄身上對帳）。 */
function syncSerpentArmor(world, hero) {
  const b = hero.statuses.serpent_blessing;
  const want = b && b.until > world.tick ? b.armor : 0;
  const had = hero.hmSerpentArmor ?? 0;
  if (want !== had) { hero.armor += want - had; hero.hmSerpentArmor = want; }
}

/** 蛇紋祝禱（終極）：對游標附近的友方（召喚物；多人還有隊友）或自己施放；自己為主目標時，10 格內最近的友方為第二目標，否則第二目標＝自己。12 秒護甲 50+5L、Haste 20+5L；受益者每次攻擊效果射出追蹤彈。 */
export const nachiaSerpentBlessing = {
  init(world, hero) { ensureHeroAttackEffect(hero); },
  canUse: (world, hero, skill) => skillReady(world, skill) && !(skill.state.activeUntil > world.tick),
  use(world, hero, skill) {
    const p = skill.params;
    const summons = [...summonsOf(world), ...matesOf(world, hero)]; // 規格：目標遮罩＝自身與盟友（多人的隊友排在召喚物後面，單人的選擇不變）
    const atCursor = summons.filter((s) => dist(s.x, s.y, hero.input.ax, hero.input.ay) <= p.pickRadius + s.r && dist(s.x, s.y, hero.x, hero.y) <= p.range)
      .sort((a, b) => dist(a.x, a.y, hero.input.ax, hero.input.ay) - dist(b.x, b.y, hero.input.ax, hero.input.ay))[0];
    const primary = atCursor ?? hero;
    const second = primary === hero
      ? summons.filter((s) => dist(s.x, s.y, hero.x, hero.y) <= p.secondRadius).sort((a, b) => dist(a.x, a.y, hero.x, hero.y) - dist(b.x, b.y, hero.x, hero.y))[0] ?? null
      : hero;
    blessTarget(world, hero, skill, primary);
    if (second && !p.star?.noSecond) blessTarget(world, hero, skill, second); // 星座「獻佑」（SB_StrongerBuffNoSelf）：只祝禱主目標
    startCooldown(world, skill, p.cooldown);
    if (skill.ultimate) lockUltimateCharge(world, skill, p.duration); // 規格：冷卻在祝禱存續時鎖定（終極技＝不充能）
    else skill.cooldownUntil += ticks(p.duration);
    skill.state.activeUntil = world.tick + ticks(p.duration);
    hero.dir = aimAngle(hero);
    castComplete(world, hero, skill);
  },
  tick(world, hero, skill) {
    if (skill.params.star?.secondWind) for (const t of [hero, ...summonsOf(world), ...matesOf(world, hero)]) if (t.statuses?.serpent_blessing?.secondWind) hookSecondWind(t);
    syncSerpentArmor(world, hero);
    for (const m of matesOf(world, hero)) syncSerpentArmor(world, m); // 多人：被祝禱的隊友
    linkMates(world, hero);
  },
};

