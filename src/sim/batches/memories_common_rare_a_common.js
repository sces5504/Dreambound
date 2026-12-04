// 批次 memories_common_rare_a：常見掉落記憶的處理器（曙線、蝕霧行、冰殼、連環壁、熾弦、回焰井、霆息、淨泡、墜星雨、影行）。
// 數值在 src/content/batches/memories_common_rare_a.js 的 params；規格來源 behavior/csharp/Ai_C_*.cs、Se_C_*.cs。
// 使用者規則：招式不影響移動 → 規格的自身緩速（selfSlow）與施放後硬直（postDaze）不做；非位移類技能 allowMove。
// 規格「友軍」的治療／護盾：自己的部分作用在英雄自己（本作設計）；多人的隊友照各招式自己的條件（淨泡＝水彈碰到）。呼叫者：memories_common_rare_a.js（登錄表）。

import { ticks, schedule, emit } from "../world.js";
import { angleTo, dist, wrapAngle } from "../geometry.js";
import { nextFloat, pickWeighted, int } from "../rng.js";
import { applyStatus } from "../statuses.js";
import { heal, addShield } from "../combat.js";
import { aimAngle } from "../hero.js";
import { addBuff } from "../essences.js";
import { startCooldown, castComplete, skillDamage, skillReady, cutCooldownRatio, growth } from "../skills/skill_common.js";
import { ready, cast, stepCast, strike, skillProjectile, emitFx, dashAction, stepDash } from "../skills/skill_kit.js";
import { aimTarget, aimPoint, enemiesNear, inCombat, lockCooldown, lerp01 } from "./memories_common_rare_a_kit.js";

const roundEven = (x) => { const f = Math.floor(x), d = x - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : f % 2 === 0 ? f : f + 1; };
const apHeal = (hero, skill, ap, m) => hero.stats.abilityPower * ap * growth(skill, m);

/** 曙線（St_C_BeamOfLight）：對目標引導光束，每 0.15 秒造成光傷害並治療自己；目標死亡時轉向附近方向最接近的敵人。0.5 秒後可再按停止（規格 uncancellableTime）。 */
export const beamOfLight = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !!aimTarget(world, hero, skill.params.range),
  use(world, hero, skill, slot) {
    const p = skill.params;
    const target = aimTarget(world, hero, p.range);
    const total = roundEven(p.ticks * growth(skill, p.ticksM));
    lockCooldown(world, skill, p.channel + p.tickInterval * total);
    hero.dir = angleTo(hero.x, hero.y, target.x, target.y);
    hero.action = { kind: "beam", slot, t: 0, allowMove: true, targetId: target.id, done: 0, total, next: ticks(p.channel) };
    skill.state.recastUntil = world.tick + ticks(p.channel + p.tickInterval * total + 1);
    skill.state.cancelAfter = world.tick + ticks(p.uncancellable);
    emit(world, "cast", { heroId: hero.id, skill: "beamOfLight", x: hero.x, y: hero.y, dir: hero.dir });
    emitFx(world, skill, "release", { x: hero.x, y: hero.y, dir: hero.dir, length: dist(hero.x, hero.y, target.x, target.y), seconds: p.tickInterval * (total - 1) });
    castComplete(world, hero, skill);
  },
  // 再按要等多久（只給 HUD 看，src/ui/hud.js；回傳 { at：可以再按的 tick, total：這段等待的總 tick }）
  recastWait: (world, hero, skill) => ({ at: skill.state.cancelAfter ?? 0, total: ticks(skill.params.uncancellable) }),
  recast(world, hero, skill) {
    if (world.tick < skill.state.cancelAfter) return;
    if (hero.action?.kind === "beam" && hero.action.slot === skill.slot) endBeam(world, hero, skill);
    else skill.state.recastUntil = 0;
  },
  step(world, hero, skill) {
    const p = skill.params;
    const a = hero.action;
    a.t++;
    if (a.t < a.next) return;
    a.next += ticks(p.tickInterval);
    a.done++;
    let target = world.entities.find((e) => e.id === a.targetId && e.alive);
    if (!target) { // 規格：轉向 8 格內方向最接近的敵人；沒有就結束
      const near = enemiesNear(world, hero, hero.x, hero.y, p.retargetRadius);
      target = near.sort((x, y) => Math.abs(wrapAngle(angleTo(hero.x, hero.y, x.x, x.y) - hero.dir)) - Math.abs(wrapAngle(angleTo(hero.x, hero.y, y.x, y.y) - hero.dir)))[0];
      if (!target) return endBeam(world, hero, skill);
      a.targetId = target.id;
    }
    hero.dir = angleTo(hero.x, hero.y, target.x, target.y);
    strike(world, hero, skill, { kind: "circle", x: target.x, y: target.y, r: 0.3 }, p.dmg.tick, { filter: (e) => e === target, dir: hero.dir, fx: { length: dist(hero.x, hero.y, target.x, target.y) } }); // fx.length：畫面的光束長度（英雄到目標）
    heal(world, hero, apHeal(hero, skill, p.healAp, p.healM), "beamOfLight");
    if (a.done >= a.total || dist(hero.x, hero.y, target.x, target.y) > p.maxDistance) endBeam(world, hero, skill);
  },
};
function endBeam(world, hero, skill) {
  hero.action = null;
  skill.state.recastUntil = 0;
  emitFx(world, skill, "end", { x: hero.x, y: hero.y });
  startCooldown(world, skill, skill.params.cooldown);
}

/** 蝕霧行（St_C_CorrosiveTrails）：4 秒內在走過的路上留下毒氣（間隔 1.8 格），踩到的敵人中毒 3 秒、每 0.5 秒受傷；自己移速提升。 */
export const corrosiveTrail = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !(skill.state.trailUntil > world.tick),
  use(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    lockCooldown(world, skill, p.duration);
    st.trailUntil = world.tick + ticks(p.duration);
    st.lastSpawn = -999;
    st.gas ??= [];
    st.poisoned ??= {};
    addBuff(world, hero, "moveSpeed", (p.speedBase + p.speedPerLevel * skill.level) / 100, p.duration, { key: "corrosiveTrail" });
    emit(world, "cast", { heroId: hero.id, skill: "corrosiveTrail", x: hero.x, y: hero.y });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
    castComplete(world, hero, skill);
  },
  tick(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    if (st.trailUntil) {
      if (world.tick >= st.trailUntil) { st.trailUntil = 0; startCooldown(world, skill, p.cooldown); }
      else if (world.tick - st.lastSpawn >= 3 && !st.gas.some((g) => dist(g.x, g.y, hero.x, hero.y) < p.gasGap)) { // 規格：每 0.05 秒檢查一次
        st.lastSpawn = world.tick;
        st.gas.push({ x: hero.x, y: hero.y, until: world.tick + ticks(p.gasLinger), next: world.tick });
        emitFx(world, skill, "zone", { x: hero.x, y: hero.y, shape: { kind: "circle", x: hero.x, y: hero.y, r: p.gasRadius }, seconds: p.gasLinger });
      }
    }
    if (st.gas?.length) {
      st.gas = st.gas.filter((g) => g.until > world.tick);
      for (const g of st.gas) {
        if (world.tick < g.next) continue;
        g.next = world.tick + ticks(p.gasTick);
        for (const e of enemiesNear(world, hero, g.x, g.y, p.gasRadius)) {
          const cur = st.poisoned[e.id];
          st.poisoned[e.id] = { until: world.tick + ticks(p.poisonDuration + 0.1), next: cur?.next ?? world.tick };
        }
      }
    }
    const ids = st.poisoned ? Object.keys(st.poisoned) : [];
    for (const id of ids) {
      const ps = st.poisoned[id];
      const e = world.entities.find((x) => x.id === Number(id) && x.alive);
      if (!e || world.tick >= ps.until) { delete st.poisoned[id]; continue; }
      if (world.tick < ps.next) continue;
      ps.next = world.tick + ticks(p.poisonTick);
      skillDamage(world, hero, skill, e, { ...p.dmg.poison, tags: { dot: true } });
    }
  },
  step() {},
};

/** 冰殼（St_C_IceBlock）：自己獲得 3 秒護盾；護盾被打破或到期時，對周圍造成寒冷傷害並擊退，每命中一個敵人回復生命。 */
export const iceBlockShield = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !skill.state.shield,
  use(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    lockCooldown(world, skill, p.duration);
    const before = hero.shields.length;
    addShield(world, hero, apHeal(hero, skill, p.shieldAp, p.shieldM), p.duration);
    st.shield = hero.shields.length > before ? hero.shields[hero.shields.length - 1] : { amount: 0, until: world.tick };
    st.until = world.tick + ticks(p.duration);
    emit(world, "cast", { heroId: hero.id, skill: "iceBlockShield", x: hero.x, y: hero.y });
    emitFx(world, skill, "cast", { x: hero.x, y: hero.y, seconds: p.duration });
    castComplete(world, hero, skill);
  },
  tick(world, hero, skill) {
    const st = skill.state;
    if (!st.shield) return;
    const s = st.shield;
    if (hero.shields.includes(s) && !(s.amount < skill.params.breakBelow) && world.tick < st.until) return; // 規格 shouldBreakIceShield：剩餘 < 0.001 才破
    // 規格 OnDestroyActor：護盾消失（打破或到期）時爆開
    const p = skill.params;
    st.shield = null;
    if (hero.shields.includes(s)) hero.shields = hero.shields.filter((x) => x !== s);
    const hits = strike(world, hero, skill, { kind: "circle", x: hero.x, y: hero.y, r: p.radius }, p.dmg.burst, {
      each: (t) => ({ knockback: { dist: p.knockback, time: p.knockbackTime, dir: angleTo(hero.x, hero.y, t.x, t.y) } }),
    });
    if (hits.length) heal(world, hero, apHeal(hero, skill, p.healAp, p.healM) * hits.length, "iceBlockShield");
    startCooldown(world, skill, p.cooldown);
  },
  step() {},
};

/** 連環壁（St_C_MassProtection）：給自己一層 1.5 秒內逐漸消散的護盾。 */
export const massProtection = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    const amount = apHeal(hero, skill, p.shieldAp, p.shieldM);
    const before = hero.shields.length;
    addShield(world, hero, amount, p.shieldDuration);
    if (hero.shields.length > before) skill.state.decay = { ref: hero.shields[hero.shields.length - 1], total: hero.shields[hero.shields.length - 1].amount, start: world.tick, until: world.tick + ticks(p.shieldDuration) };
    cast(world, hero, skill, slot, p.postDaze, "massProtection", () => {});
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, r: p.radius, seconds: p.shieldDuration });
    castComplete(world, hero, skill);
  },
  tick(world, hero, skill) {
    const d = skill.state.decay;
    if (!d) return;
    if (world.tick >= d.until || !hero.shields.includes(d.ref)) { skill.state.decay = null; return; }
    d.ref.amount = Math.min(d.ref.amount, d.total * ((d.until - world.tick) / Math.max(1, d.until - d.start))); // 規格 isDecay
  },
  step: stepCast,
};

/** 熾弦（St_C_Pew）：按下蓄力、再按發射（2 秒自動發射）；蓄越久火彈越寬、傷害越高，蓄力不滿返還部分冷卻。 */
export const pewShot = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    hero.action = { kind: "charge", slot, t: 0, allowMove: true, max: ticks(p.chargeMax), full: ticks(p.chargeFull), botRelease: ticks(p.chargeFull) };
    skill.state.recastUntil = world.tick + ticks(p.chargeMax);
    emitFx(world, skill, "charge", { x: hero.x, y: hero.y, seconds: p.chargeFull });
  },
  step(world, hero, skill) {
    const a = hero.action;
    a.t++;
    hero.dir = aimAngle(hero);
    if (a.t >= a.max) firePew(world, hero, skill, 1);
  },
  recast(world, hero, skill) {
    const a = hero.action?.kind === "charge" && hero.action.slot === skill.slot ? hero.action : null;
    if (!a) { skill.state.recastUntil = 0; return; }
    firePew(world, hero, skill, a.t / a.full);
  },
};
function firePew(world, hero, skill, charge) {
  const p = skill.params;
  let c = Math.min(1, charge);
  const width = lerp01(p.widthMin, p.widthMax, c);
  if (c > p.fullGrace) c = 1;
  hero.action = null;
  skill.state.recastUntil = 0;
  const dir = aimAngle(hero);
  hero.dir = dir;
  startCooldown(world, skill, p.cooldown);
  cutCooldownRatio(world, skill, Math.min(p.refundMax, Math.max(0, 1 - c)));
  emitFx(world, skill, "release", { x: hero.x, y: hero.y, dir, charge: c });
  const dmg = { ...p.dmg.max, ap: lerp01(p.dmg.min.ap, p.dmg.max.ap, c), critFlag: c > p.critThreshold };
  skillProjectile(world, hero, skill, { x: hero.x, y: hero.y, dir, speed: p.speed, r: width / 2, range: p.length, pierce: true, dmg });
  castComplete(world, hero, skill);
}

/** 回焰井（St_C_Purgatory）：0.65 秒後在指定地點造成傷害並擊飛；每命中一個敵人回復生命（首領 ×3）。 */
export const purgatoryStrike = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = aimPoint(hero, p.range);
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "purgatoryStrike", (w) => {
      emitFx(w, skill, "zone", { x: pt.x, y: pt.y, shape: { kind: "circle", x: pt.x, y: pt.y, r: p.radius }, seconds: p.delay });
      schedule(w, p.delay, (w2) => {
        const h = w2.hero;
        if (!h?.alive) return;
        const hits = strike(w2, h, skill, { kind: "circle", x: pt.x, y: pt.y, r: p.radius }, p.dmg.blast, { each: () => ({ knockup: p.knockup }) });
        for (const t of hits) {
          const n = t.boss ? p.bossHealMultiplier : 1;
          const flight = Math.min(1, Math.max(0.3, dist(t.x, t.y, h.x, h.y) / p.healOrbSpeed));
          for (let i = 0; i < n; i++) schedule(w2, flight + i * 0.08, (w3) => {
            const hh = w3.hero;
            if (!hh?.alive) return;
            heal(w3, hh, apHeal(hh, skill, p.healAp, p.healM), "purgatoryStrike");
            emitFx(w3, skill, "proc", { x: hh.x, y: hh.y });
          });
        }
      });
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

/** 霆息（St_C_Sneeze）：向前打一個大噴嚏——規格明說「完全沒用」（原作只有天空區域才會噴出光束），本作只有特效。 */
export const sneezeBlast = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "sneezeBlast", (w) => {
      emitFx(w, skill, "release", { x: hero.x, y: hero.y, dir: hero.dir, shape: { kind: "rect", x: hero.x, y: hero.y, dir: hero.dir, offset: p.length / 2, length: p.length, width: p.width } });
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

/** 淨泡（St_C_SparklingWaterGun）：射出穿透水柱，敵人受 1 點純粹傷害並暈眩；自己回復生命並清除火焰層數。冷卻只在戰鬥中減少。 */
export const sparklingWaterGun = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "sparklingWaterGun", (w) => {
      const dir = hero.dir;
      skillProjectile(w, hero, skill, {
        x: hero.x + Math.cos(dir) * p.startFront, y: hero.y + Math.sin(dir) * p.startFront, dir, speed: p.speed, r: p.radius, range: p.length, pierce: true,
        dmg: { type: "true", attackEffect: 0, proc: 1 }, // 規格 PureDamage(1)：沒有係數，基礎 0 → 結算最少 1 點
        onHit: (t) => applyStatus(w, t, "stun", { duration: p.stun, source: hero }),
        onAllyHit: (w2, mate) => { // 多人：水彈碰到隊友＝治療他並清掉他身上的火（規格 Ai_C_SparklingWaterGun：不是敵對／中立的命中）
          heal(w2, mate, apHeal(hero, skill, p.healAp, p.healM), "sparklingWaterGun");
          if (mate.statuses.el_fire) { delete mate.statuses.el_fire; emit(w2, "status", { targetId: mate.id, status: "el_fire", on: false }); }
          emitFx(w2, skill, "buff", { x: mate.x, y: mate.y });
        },
      });
      // 規格「命中友軍時治療並清除火焰」：自己的部分改為施放時作用於自己（本作設計；隊友要被水彈碰到）
      heal(w, hero, apHeal(hero, skill, p.healAp, p.healM), "sparklingWaterGun");
      if (hero.statuses.el_fire) { delete hero.statuses.el_fire; emit(w, "status", { targetId: hero.id, status: "el_fire", on: false }); }
      emitFx(w, skill, "buff", { x: hero.x, y: hero.y });
      castComplete(w, hero, skill);
    });
  },
  tick(world, hero, skill) { // 規格 ShouldTickCooldown：不在戰鬥中時冷卻與充能暫停
    if (inCombat(world)) return;
    if (skill.rechargeAt) skill.rechargeAt++;
    if (skill.cooldownUntil > world.tick) skill.cooldownUntil++;
  },
  step: stepCast,
};

/** 墜星雨（St_C_Starfall）：8 格內有敵人才能施放；每顆重新在 9.5 格內挑隨機敵人（依最大生命加權）降下數顆星星，各造成光傷害。周圍沒有敵人不能施放。 */
export const starfallRain = {
  canUse: (world, hero, skill) => skillReady(world, skill) && enemiesNear(world, hero, hero.x, hero.y, skill.params.radius).length > 0,
  use(world, hero, skill) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    const count = roundEven(p.countBase + p.countPerLevel * skill.level); // 規格：最近整數、同距取偶
    emit(world, "cast", { heroId: hero.id, skill: "starfallRain", x: hero.x, y: hero.y });
    emitFx(world, skill, "cast", { x: hero.x, y: hero.y });
    for (let i = 0; i < count; i++) {
      schedule(world, p.interval * i, (w) => {
        const h = w.hero;
        if (!h?.alive) return;
        const list = enemiesNear(w, h, h.x, h.y, p.searchRadius);
        if (!list.length) return;
        const target = pickWeighted(w.rng, list, (e) => e.maxHp);
        emitFx(w, skill, "mark", { x: target.x, y: target.y });
        schedule(w, p.fallTime, (w2) => {
          const hh = w2.hero;
          if (!hh?.alive || !target.alive) return;
          strike(w2, hh, skill, { kind: "circle", x: target.x, y: target.y, r: p.starRadius }, p.dmg.star, { filter: (e) => e === target, dir: Math.PI / 2 });
        });
      });
    }
    castComplete(world, hero, skill);
  },
  step() {},
};

/** 影行（St_R_ShadowWalk，掉落表列為常見）：快速前衝並短暫消失，之後朝附近敵人射出暗影碎片；暴擊率機率強化（+3 片、更快、標為暴擊）。 */
export const shadowWalkDash = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    const empowered = nextFloat(world.rng) < hero.stats.critChance;
    const count = p.shards + (empowered ? p.empoweredShards : 0);
    const gap = p.shardInterval * (empowered ? 0.6 : 1);
    emit(world, "cast", { heroId: hero.id, skill: "shadowWalkDash", x: hero.x, y: hero.y, dir });
    dashAction(world, hero, skill, slot, dir, p.distance, p.dashTime);
    hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + ticks(p.disappear)); // 規格：無敵＋不可碰撞只有消失的 0.25 秒（衝刺本身 0.3 秒）
    hero.dodgeInvuln = false;
    for (let i = 0; i < count; i++) {
      schedule(world, p.initDelay + gap * i, (w) => {
        const h = w.hero;
        if (!h?.alive) return;
        const list = enemiesNear(w, h, h.x, h.y, p.seekRadius);
        if (!list.length) return;
        const t = list[int(w.rng, list.length)];
        const a = angleTo(h.x, h.y, t.x, t.y) + (nextFloat(w.rng) - 0.5) * 1.2; // 規格：飛行路徑隨機偏折
        skillProjectile(w, h, skill, { x: h.x, y: h.y, dir: a, speed: p.shardSpeed, r: p.shardRadius, range: p.seekRadius + 4, homingId: t.id, turnRate: 14, dmg: { ...p.dmg.shard, critFlag: empowered } });
      });
    }
    castComplete(world, hero, skill);
  },
  step: stepDash,
};

export const COMMON_HANDLERS = { beamOfLight, corrosiveTrail, iceBlockShield, massProtection, pewShot, purgatoryStrike, sneezeBlast, sparklingWaterGun, starfallRain, shadowWalkDash };
