// 寒鑄 Rimeforge（規格 hero.0003，docs/spec/HEROES.md）的技能處理器。呼叫者：skills/index.js 登錄。
//   被動：霜脈 frostVein（skill.0137）、蓄雷鰭 stormFin（skill.0134）——規格 CETUS_TRAITS.md
//   Q：霜穹 frostDome（skill.0149）、鑄霜投 forgeThrow（skill.0147）——規格 CETUS_Q.md
//   R：霜擋 frostGuard（skill.0151）、冰拳架式 iceFistStance（skill.0153）——規格 CETUS_R.md
//   迴避「冰跡閃」用 dodgeDash 的路徑傷害（params.dmg.path）。
// 傷害係數在 content/skills_rimeforge.js 的 params.dmg；命中範圍用 skill_kit（自動有特效）。
// 2026-11-30 必做核對（A 組）依規格重做，差異見 docs/batches/required_audit_a.md。
// 使用者規則（普攻與招式不影響移動）優先：規格的蓄力自身緩速（鑄霜投 30、霜擋 50）與 0.2 秒硬直不做。

import { ticks, enemiesOf, schedule } from "../world.js";
import { dist, angleTo, clamp, rectHitsCircle } from "../geometry.js";
import { shuffle } from "../rng.js";
import { applyStatus } from "../statuses.js";
import { addShield, dealDamage } from "../combat.js";
import { aimAngle, currentAttackSpeed } from "../hero.js";
import { startCooldown, castComplete, growth, skillReady, specDamage } from "./skill_common.js";
import { ready, cast, stepCast, strike, skillProjectile, emitFx, dashAction, stepDash, setOwner, holdUnstoppable, releaseUnstoppable } from "./skill_kit.js";
import { rollBasicCrit } from "./melee_basic.js";
import { strengthOf } from "./passives.js";
import { addBuff } from "../essences.js";

const isCold = (hit) => hit.element === "cold";
const bonusHp = (hero) => Math.max(0, hero.maxHp - hero.baseMaxHp);
const lerp = (a, b, t) => a + (b - a) * t;
/** 房間在戰鬥中（同 curses.js inCombat：有活著、出場完的怪物）。星座「長冬」的霜穹看它決定要不要一直存在。 */
const domeInCombat = (world) => world.entities.some((e) => e.alive && e.type === "enemy" && !e.spawning && e.behavior !== "modInert");

/**
 * 星座的自傷（「寒噬」）：一般的寒冷魔法傷害打自己（護甲有效）。無敵中不打（也就不會被當成「迴避」了一下）。
 */
function selfColdHit(world, hero, base) {
  if (!hero.alive || base <= 0 || hero.invulnUntil > world.tick) return;
  dealDamage(world, { source: null, target: hero, base, type: "magic", element: "cold", procs: false, tags: { self: true } });
}

/** 給（或累加到同一來源的）護盾並刷新時間：規格霜穹「同一區域實例建立的盾加值並刷新計時」。holder.shield 記住那份盾。 */
function addOwnShield(world, target, holder, amount, seconds) {
  const s = holder.shield;
  if (s && s.amount > 0 && target.shields.includes(s)) {
    s.amount += amount * (target.shieldAmp ?? 1);
    s.until = world.tick + ticks(seconds);
    return;
  }
  addShield(world, target, amount, seconds);
  holder.shield = target.shields[target.shields.length - 1];
}

/**
 * 霜脈：造成「不是霜脈自己」的寒冷傷害時加 1 層（最多 5，加層刷新 5 秒，到期一次清零）。有層數時普攻必暴擊（AttackCritical）。
 * 攻擊效果命中（強度 > 0、非連鎖；普通法杖彈除外）且有層數 → 消耗全部層數：0.05 秒後在目標處 r2.5 爆發
 * 0.3 AP×層數×強度 魔法寒冷（觸發係數×強度，層數 ≥ floor(5/2)=2 標暴擊），並給自己每層 0.09 AP（g×0.5）護盾 3 秒。
 */
export const frostVein = {
  init(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    st.stacks = 0; st.until = 0;
    hero.hooks.onHit.push((w, h, target, hit) => {
      const s = skill.state;
      const own = hit.tags?.skill === "frostVein";
      const k = strengthOf(hit);
      const plainStaff = hit.tags?.basic && !hit.forceCrit; // 規格：普通法杖投射物 Ai_Atk_CetusStaff 一律跳過
      if (!own && k > 0.001 && !hit.tags?.proc && !plainStaff && s.stacks > 0) {
        const n = s.stacks;
        s.stacks = 0; s.until = 0;
        h.critWindowUntil = 0;
        const x = target.x, y = target.y;
        schedule(w, p.burstDelay, (w2) => {
          if (!h.alive) return;
          strike(w2, h, skill, { kind: "circle", x, y, r: p.burstRadius }, { ...p.dmg.burst, ap: p.dmg.burst.ap * n * k, proc: p.dmg.burst.proc * k, critFlag: n >= Math.floor(p.maxStacks / 2) });
        });
        addShield(w, h, p.shieldAp * n * h.stats.abilityPower * growth(skill, 0.5), p.shieldTime);
      }
      if (isCold(hit) && !own) {
        s.stacks = Math.min(p.maxStacks, s.stacks + 1);
        s.until = w.tick + ticks(p.decay);
        h.critWindowUntil = s.until; // AttackCritical：有層數時普攻必暴擊
      }
    });
  },
  tick(world, hero, skill) {
    const s = skill.state;
    if (s.stacks > 0 && world.tick >= s.until) { s.stacks = 0; hero.critWindowUntil = 0; }
  },
};

/** 蓄雷鰭的放電間隔（規格 chargedLightningReady）：max(0.5, 1.5 − 0.1 × (等級 − 1)) 秒。 */
export const stormFinInterval = (p, level) => Math.max(0.5, p.interval - 0.1 * (level - 1));

/** 蓄雷鰭：受傷或造成寒冷傷害時疊層（最多 12、5 秒一次清零）；額外 AP＝(4+4L)(1+0.05·層數)；滿層時每間隔對 r5.5 內隨機最多 3 個敵人射鎖定光彈（不消耗層數）。 */
export const stormFin = {
  init(world, hero, skill) {
    const st = skill.state;
    st.stacks = 0; st.until = 0; st.applied = 0; st.lastShot = -9999; st.lastHurt = hero.hurtTick;
    hero.hooks.onHit.push((w, h, t, hit) => { if (isCold(hit) && t !== h) gain(w, skill); });
  },
  tick(world, hero, skill) {
    const p = skill.params, s = skill.state;
    if (hero.hurtTick !== s.lastHurt) { s.lastHurt = hero.hurtTick; gain(world, skill); }
    if (s.stacks > 0 && world.tick >= s.until) s.stacks = 0;
    const bonus = (p.apBase + p.apPerLevel * skill.level) * (1 + p.apPerStack * s.stacks);
    hero.stats.abilityPower += bonus - s.applied;
    s.applied = bonus;
    if (s.stacks >= p.maxStacks && world.tick - s.lastShot >= ticks(stormFinInterval(p, skill.level))) {
      s.lastShot = world.tick; // 空清單也更新放電時間
      const targets = shuffle(world.rng, enemiesOf(world, hero.team).filter((e) => dist(e.x, e.y, hero.x, hero.y) <= p.shotRange + e.r)).slice(0, p.shots);
      for (const t of targets) {
        skillProjectile(world, hero, skill, { dir: angleTo(hero.x, hero.y, t.x, t.y), speed: p.shotSpeed, r: p.shotRadius, range: 40, homingId: t.id, onlyId: t.id, turnRate: 30, dmg: p.dmg.shot });
      }
    }
  },
};
function gain(world, skill) {
  const s = skill.state;
  s.stacks = Math.min(skill.params.maxStacks, s.stacks + 1);
  s.until = world.tick + ticks(skill.params.decay);
}

/**
 * 霜穹：點選位置（射程 8.5）立刻放下寒霜區域：30 拍、間隔 0.1 秒、半徑 2.5 隨時間 ×1→1.5；同一目標每 0.5 秒最多一次
 * （第 0、5、10…拍）。敵人受 0.4 AP 魔法寒冷持續傷害；施放者在區域內得到 0.25 AP（g×0.5）護盾 3 秒（同一區域的盾累加並刷新）。
 * 區域結束時在當下位置、最後尺寸（半徑 2.5×1.5）0.05 秒後爆發 2 AP 魔法（無元素）並暈眩 1.5 秒。
 */
export const frostDome = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const aim = aimAngle(hero);
    const d = Math.min(p.range, dist(hero.x, hero.y, hero.input.ax, hero.input.ay));
    const cx = hero.x + Math.cos(aim) * d, cy = hero.y + Math.sin(aim) * d;
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "frostDome", (w) => {
      const zone = { last: new Map(), shieldAt: -999, holder: { shield: null } };
      const c = { x: cx, y: cy, target: null }; // 圓頂中心（星座「追霜」會移動它）
      if (p.star?.infinite) infiniteDome(w, hero, skill, c, zone);
      else {
        for (let i = 0; i < p.ticks; i++) {
          schedule(w, i * p.tickInterval, (w2) => {
            if (!hero.alive) return; // 規格：施放者死亡檢查
            domePulse(w2, hero, skill, c, zone, i, p.radius * (1 + (p.growTo - 1) * (i / (p.ticks - 1))));
          });
        }
        schedule(w, (p.ticks - 1) * p.tickInterval + p.burstDelay, (w2) => { if (hero.alive) domeBurst(w2, hero, skill, c); });
      }
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

/** 霜穹的一拍（第 i 拍、半徑 r）：區域內的敵人（同一目標每 hitEvery 秒一次）受傷；施放者在區域內得到護盾（星座「寒噬」：改成自傷）。 */
function domePulse(w2, hero, skill, c, zone, i, r) {
  const p = skill.params;
  if (p.star?.chaseSpeed) chaseDome(w2, hero, c, p.star.chaseSpeed * p.tickInterval, p.star.chaseRadius ?? 15);
  if (i % 5 === 0 || p.star?.chaseSpeed) emitFx(w2, skill, "zone", { shape: { kind: "circle", x: c.x, y: c.y, r }, seconds: p.star?.chaseSpeed ? p.tickInterval + 0.02 : 0.5 });
  for (const t of enemiesOf(w2, hero.team)) {
    if (dist(t.x, t.y, c.x, c.y) > r + t.r || (zone.last.get(t.id) ?? -999) > w2.tick - ticks(p.hitEvery) + 1) continue;
    zone.last.set(t.id, w2.tick);
    strike(w2, hero, skill, { kind: "circle", x: t.x, y: t.y, r: 0.1 + t.r }, { ...p.dmg.tick, tags: { dot: true } }, { filter: (x) => x === t, fx: { quiet: true } });
  }
  if (dist(hero.x, hero.y, c.x, c.y) <= r + hero.r && zone.shieldAt <= w2.tick - ticks(p.hitEvery) + 1) {
    zone.shieldAt = w2.tick;
    // 星座「寒噬」（規格 ref_00872 ApplySelfDamage）：區域打到施放者時不給盾，改為「放大後的每跳傷害 × self」的寒冷傷害
    if (p.star?.selfDamage) selfColdHit(w2, hero, specDamage(hero, skill, p.dmg.tick) * (1 + (p.star.selfAmp ?? 0)) * p.star.selfDamage);
    else addOwnShield(w2, hero, zone.holder, p.shieldAp * hero.stats.abilityPower * growth(skill, 0.5), p.shieldTime);
  }
}

/** 霜穹結束的爆發（在當下中心、最後尺寸）：傷害並暈眩；星座「寒噬」：施放者在範圍內也受到 self 比例的寒冷傷害（不暈）。 */
function domeBurst(w2, hero, skill, c) {
  const p = skill.params;
  const r = p.radius * p.growTo;
  strike(w2, hero, skill, { kind: "circle", x: c.x, y: c.y, r }, p.dmg.burst, {
    onHit: (t) => applyStatus(w2, t, "stun", { duration: p.stun, source: hero }),
  });
  if (p.star?.selfDamage && dist(hero.x, hero.y, c.x, c.y) <= r + hero.r) selfColdHit(w2, hero, specDamage(hero, skill, p.dmg.burst) * (1 + (p.star.selfAmp ?? 0)) * p.star.selfDamage);
}

/**
 * 星座「長冬」（Se_Star_Cetus_F_EM_InfiniteDuration，規格 ref_00872 ActiveLogicUpdate／CheckInCombat）：再次施放時舊的霜穹直接消失（不爆炸）；
 * 戰鬥中一直存在，尺寸照原本的成長曲線長到 1.5 倍後停住（假設：曲線超過終點維持最後的值）。戰鬥結束時：已經跳滿原本的拍數就馬上收尾爆炸，
 * 否則跳完原本的拍數再爆炸。每拍重新找英雄（同一個 id：房內換配裝重建後照樣跟著新英雄）。
 */
function infiniteDome(world, hero, skill, c, zone) {
  const p = skill.params, st = skill.state, id = hero.id;
  const gen = (st.domeGen = (st.domeGen ?? 0) + 1);
  let i = 0;
  const pulse = (w2) => {
    const h = w2.heroes.find((x) => x.id === id);
    if (st.domeGen !== gen || !h?.alive) return; // 被新的霜穹取代／施放者死亡
    domePulse(w2, h, skill, c, zone, i, p.radius * (1 + (p.growTo - 1) * Math.min(1, i / (p.ticks - 1))));
    i++;
    if (domeInCombat(w2) || i < p.ticks) { schedule(w2, p.tickInterval, pulse); return; }
    schedule(w2, p.burstDelay, (w3) => { const hh = w3.heroes.find((x) => x.id === id); if (st.domeGen === gen && hh?.alive) domeBurst(w3, hh, skill, c); });
  };
  pulse(world);
}

/**
 * 星座「追霜」（Se_Star_Cetus_F_EM_ChaseTarget → Ai_Q_EmbracingTheChill_AreaDoT.ChaseTarget）：圓頂中心以 chasingSpeed 追向
 * 中心 15 格內最近的敵人（沒有就追寒鑄自己）；目標死亡後重找。step＝這一次移動的距離。
 */
function chaseDome(world, hero, c, step, radius) {
  if (!c.target?.alive) {
    let best = null, bestD = radius;
    for (const t of enemiesOf(world, hero.team)) { if (t.type === "prop") continue; const d = dist(t.x, t.y, c.x, c.y); if (d <= bestD) { best = t; bestD = d; } }
    c.target = best ?? hero;
  }
  const t = c.target;
  if (!t?.alive) return;
  const d = dist(c.x, c.y, t.x, t.y);
  if (d <= step) { c.x = t.x; c.y = t.y; return; }
  c.x += ((t.x - c.x) / d) * step;
  c.y += ((t.y - c.y) / d) * step;
}

/** 鑄霜投放出時的數值（規格 borealRelease）：取樣蓄力秒數 t → 放大 t×1、t > 0.6 暴擊、爆發半徑 1 × 曲線(t)。 */
export function forgeThrowRelease(p, held) {
  const t = Math.min(held * p.chargeSpeed, p.chargeMax * p.chargeSpeed);
  // 爆發半徑曲線 explodeRadiusCurve（0 秒 1.5、30 秒 10）；假設線性插值（規格未給切線）
  const curve = p.radiusCurve[0][1] + (p.radiusCurve[1][1] - p.radiusCurve[0][1]) * clamp(t / p.radiusCurve[1][0], 0, 1);
  return { t, amp: t * p.ampPerSecond, crit: t > p.critAfter, radius: p.radius * curve };
}

/** 等加速投射物（初速 v0、加速度 a、最高 vmax）飛 d 格所需秒數。 */
export function flightTime(v0, a, vmax, d) {
  const tAcc = (vmax - v0) / a, dAcc = v0 * tAcc + 0.5 * a * tAcc * tAcc;
  if (d <= dAcc) return (-v0 + Math.sqrt(v0 * v0 + 2 * a * d)) / a;
  return tAcc + (d - dAcc) / vmax;
}

/**
 * 鑄霜投：按下進入蓄力（可移動；不可阻擋＋護甲 (5+15L)，蓄力結束解除），再按或滿 4 秒放出（頻道完整結束 3600 秒，等於不會自己結束；
 * 本作 4 秒滿蓄就自動投出，假設）。冰塊投向游標點（射程 12 夾限），初速 5、每秒 +60 到 30、途中不碰撞；落地 0.05 秒後
 * 半徑 1×曲線(蓄力) 爆發：1.2 AP 魔法寒冷 ×(1+蓄力秒數)，蓄力 > 0.6 秒標暴擊；每個命中擊退 1.25（0.25 秒）並暈眩 1 秒。
 */
export const forgeThrow = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.action = { kind: "charge", slot, t: 0, allowMove: true, max: ticks(p.chargeMax / p.chargeSpeed), botRelease: ticks(1.2) };
    skill.state.recastUntil = world.tick + hero.action.max + 1;
    skill.state.armor = p.armorBase + p.armorPerLevel * skill.level;
    hero.armor += skill.state.armor;
    holdUnstoppable(hero, skill.def.id);
    emitFx(world, skill, "charge", { x: hero.x, y: hero.y, seconds: p.chargeMax });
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
    const rel = forgeThrowRelease(p, a ? a.t / 60 : 0);
    hero.action = null;
    skill.state.recastUntil = 0;
    hero.armor -= skill.state.armor ?? 0;
    skill.state.armor = 0;
    releaseUnstoppable(world, hero, skill.def.id);
    startCooldown(world, skill, p.cooldown);
    const dir = (hero.dir = aimAngle(hero));
    const d = clamp(dist(hero.x, hero.y, hero.input.ax, hero.input.ay), 0, p.range);
    const tx = hero.x + Math.cos(dir) * d, ty = hero.y + Math.sin(dir) * d;
    const sx = hero.x + Math.cos(dir) * p.startOffset, sy = hero.y + Math.sin(dir) * p.startOffset;
    const fly = Math.max(0, d - p.startOffset);
    // 外觀用的投射物（途中不碰撞：onlyId 指向不存在的目標）
    skillProjectile(world, hero, skill, { x: sx, y: sy, dir, speed: p.speed, accel: p.accel, maxSpeed: p.maxSpeed, r: 0.25, range: Math.max(0.1, fly), onlyId: -1, dmg: p.dmg.throw });
    const shape = { kind: "circle", x: tx, y: ty, r: rel.radius };
    schedule(world, flightTime(p.speed, p.accel, p.maxSpeed, fly) + p.burstDelay, (w) => {
      if (!hero.alive) return; // 規格：施放者死亡檢查
      strike(w, hero, skill, shape, { ...p.dmg.throw, ap: p.dmg.throw.ap * (1 + rel.amp), critFlag: rel.crit }, {
        each: (t) => ({ knockback: { dist: p.knockback, dir: angleTo(tx, ty, t.x, t.y), time: p.knockbackTime }, hitstop: 0.05 }),
        onHit: (t, r) => { if (r) applyStatus(w, t, "stun", { duration: p.stun, source: hero }); },
      });
    });
    emitFx(world, skill, "release", { x: hero.x, y: hero.y, dir, power: clamp(rel.t / p.chargeMax, 0, 1) });
    castComplete(world, hero, skill);
  },
};

/** 霜擋放出（規格 backOffRelease）：進度 > 0.9 寫成 1；半徑 2.5→5、扇角 120→216、傷害 2 AD+0.08→4.5 AD+0.22 額外生命、進度 > 0.5 標暴擊。 */
export function frostGuardRelease(p, progress) {
  const k = progress > p.fullGrace ? 1 : clamp(progress, 0, 1);
  const c = p.dmg.cone;
  return { k, radius: lerp(p.radiusMin, p.radius, k), arcDeg: lerp(p.arcMin, p.arcDeg, k), ad: lerp(c.ad, c.adFull, k), bonusHp: lerp(c.bonusHp, c.bonusHpFull, k), crit: k > p.critAt };
}

/**
 * 霜擋：自己（×1.5）得到護甲 +(5+3L) 與 1.35 AP（g×0.5）護盾 2 秒；蓄力期間不可阻擋、重置普攻。
 * 滿蓄 1/max(1,攻速) 秒，3 秒到期自動放出；再按提早放出。放出 0.05 秒後寒冷扇形：擊退 1.7（2.5 格內 ×2，0.5 秒）、暈眩 1 秒。
 */
export const frostGuard = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    const armor = (p.armorBase + p.armorPerLevel * skill.level) * p.selfShieldMult;
    hero.armor += armor;
    schedule(world, p.buffTime, (w) => { if (w.hero === hero) hero.armor -= armor; });
    addShield(world, hero, p.shieldAp * hero.stats.abilityPower * growth(skill, 0.5) * p.selfShieldMult, p.buffTime);
    holdUnstoppable(hero, skill.def.id);
    hero.skills.basic.cooldownUntil = 0;
    hero.dir = aimAngle(hero);
    const full = ticks(p.chargeTime / Math.max(1, currentAttackSpeed(world, hero)));
    hero.action = { kind: "charge", slot, t: 0, allowMove: true, max: ticks(p.timeout), full, botRelease: full };
    skill.state.recastUntil = world.tick + hero.action.max + 1;
    if (p.star?.chargeSpeed) addBuff(world, hero, "moveSpeed", p.star.chargeSpeed / 100, p.timeout, { key: "frostGuardStar" }); // 星座「衝陣」：蓄力期間移速（放出時移除）
    emitFx(world, skill, "cast", { x: hero.x, y: hero.y, dir: hero.dir });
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
    const rel = frostGuardRelease(p, a ? a.t / a.full : 0);
    hero.action = null;
    skill.state.recastUntil = 0;
    releaseUnstoppable(world, hero, skill.def.id);
    if (p.star?.chargeSpeed) hero.buffs = hero.buffs.filter((b) => b.key !== "frostGuardStar");
    const dir = (hero.dir = aimAngle(hero));
    schedule(world, p.delay, (w) => {
      if (!hero.alive) return;
      strike(w, hero, skill, { kind: "arc", x: hero.x, y: hero.y, r: rel.radius, dir, halfArc: (rel.arcDeg * Math.PI) / 360 }, { ...p.dmg.cone, ad: rel.ad, bonusHp: rel.bonusHp, critFlag: rel.crit }, {
        each: (t) => ({ knockback: { dist: p.knockback * (dist(t.x, t.y, hero.x, hero.y) < p.closeRange ? 2 : 1), dir, time: p.knockbackTime }, hitstop: 0.07 }),
        onHit: (t) => applyStatus(w, t, "stun", { duration: p.stun, source: hero }),
      });
    });
    castComplete(world, hero, skill);
  },
};

/**
 * 冰拳架式 7 秒（狀態存續時鎖施放與冷卻：架式結束才開始冷卻）：Haste +(20+5.714L)、護甲 +(15+3L)；架式中其他主要技能不能施放（拳衝除外）。
 * 普攻換成冰拳（射程 2.5、冷卻 0.8、頻道 0.125、半徑 2.2）：普攻主目標 1 AD／其他 0.5（攻擊效果同），每擊再追加 1.7 AD＋0.08 額外生命 物理 ×強度。
 * 架式中再按：拳衝（冷卻 3.5）5 格 0.25 秒 EaseOutQuad，0.075 秒後沿路 2.5×3 矩形每目標一次：1 AD＋0.03 額外生命 物理寒冷、浮空 1，
 * 首領標暴擊並放大 2；每擊護盾 0.6 AD＋0.022 額外生命（g×0.5，首領 ×3）3 秒；把目標沿前方推 max(0, 剩餘終點投影)＋1.5 格。
 */
export const iceFistStance = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !(skill.state.activeUntil > world.tick),
  init(world, hero, skill) {
    // 星座「拳意終章」：架式期間任何擊殺（含助攻；本作只算擊殺）剩餘時間 +perKill 秒
    if (skill.params.star?.ultStance) hero.hooks.onKill.push((w, h) => extendFistStance(w, h, skill, skill.params.star.perKill ?? 0));
  },
  use(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    st.activeUntil = world.tick + ticks(p.duration);
    setOwner(st, hero); // 換裝重建英雄後，新英雄沒有這些加成 → 結束時不要扣
    st.recastUntil = st.activeUntil;
    st.dashReady = 0;
    st.haste = (p.hasteBase + p.hastePerLevel * skill.level) / 100;
    st.armor = p.armorBase + p.armorPerLevel * skill.level;
    hero.attackHaste = (hero.attackHaste ?? 0) + st.haste;
    hero.armor += st.armor;
    hero.basicOverride = { until: st.activeUntil, handler: iceFistBasic(skill) };
    hero.stanceSkillLock = { until: st.activeUntil, except: skill.slot }; // 鎖住主要技能施放（拳衝有 ignoreAbilityLock）
    hero.skills.basic.cooldownUntil = 0;
    if (p.star?.ultStance) holdUnstoppable(hero, "iceFistStar"); // 星座「拳意終章」：整個架式期間不可阻擋
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
    castComplete(world, hero, skill);
  },
  tick(world, hero, skill) {
    const st = skill.state;
    if (st.activeUntil && world.tick >= st.activeUntil) {
      if (skill.params.star?.ultStance) releaseUnstoppable(world, hero, "iceFistStar");
      if (st.ownerRef === hero) { hero.attackHaste = Math.max(0, (hero.attackHaste ?? 0) - st.haste); hero.armor -= st.armor; }
      st.activeUntil = 0; st.haste = 0; st.armor = 0; setOwner(st, null);
      if (hero.stanceSkillLock?.except === skill.slot) hero.stanceSkillLock = null;
      startCooldown(world, skill, skill.params.cooldown); // 規格 lockCooldownUntilKilled
      emitFx(world, skill, "end", { x: hero.x, y: hero.y });
    }
  },
  // 再按要等多久（只給 HUD 看，src/ui/hud.js；回傳 { at：可以再按的 tick, total：這段等待的總 tick }）
  recastWait: (world, hero, skill) => ({ at: skill.state.dashReady ?? 0, total: ticks(skill.params.dashCooldown) }),
  recast(world, hero, skill, slot) {
    const p = skill.params, st = skill.state;
    if (world.tick < st.dashReady) return;
    st.dashReady = world.tick + ticks(p.dashCooldown);
    const dir = aimAngle(hero);
    const ex = hero.x + Math.cos(dir) * p.dashDistance, ey = hero.y + Math.sin(dir) * p.dashDistance;
    const hitIds = [];
    const grace = ticks(p.dashGrace);
    let age = 0;
    emitFx(world, skill, "strike", { shape: { kind: "rect", x: hero.x, y: hero.y, dir, offset: (p.dashDistance + p.dashLength) / 2, length: p.dashDistance + p.dashLength, width: p.dashWidth } });
    dashAction(world, hero, skill, slot ?? skill.slot, dir, p.dashDistance, p.dashTime, {
      onTick: (w) => {
        if (++age < grace) return;
        for (const t of enemiesOf(w, hero.team)) {
          if (hitIds.includes(t.id) || !rectHitsCircle(hero.x, hero.y, dir, p.dashLength / 2, p.dashLength, p.dashWidth, t.x, t.y, t.r)) continue;
          hitIds.push(t.id);
          const boss = !!t.boss;
          strike(w, hero, skill, { kind: "circle", x: t.x, y: t.y, r: t.r + 0.1 }, p.dmg.dash, {
            filter: (x) => x === t, dir, fx: { quiet: true },
            each: () => ({ knockup: p.knockup, ...(boss ? { critFlag: true, amp: p.bossAmp } : {}) }),
            onHit: (x, r) => {
              if (r) addShield(w, hero, (p.shieldAd * hero.stats.attackDamage + p.shieldBonusHp * bonusHp(hero)) * growth(skill, 0.5) * (boss ? 1 + p.bossAmp : 1), p.shieldTime);
              if (!x.unstoppable && x.alive && !p.star?.noPush) { // 星座「連拳」：不再推開（規格 disableKnockback）
                const push = Math.max(0, (ex - x.x) * Math.cos(dir) + (ey - x.y) * Math.sin(dir)) + p.pushExtra;
                x.knock = { dir, remaining: push, speed: push / p.dashTime };
              }
            },
          });
        }
      },
    });
    for (const fn of hero.hooks.onDisplace) fn(world, hero, { kind: "dash" });
  },
  step: stepDash,
};

/**
 * 星座「拳意終章」（規格 star.0133 ExtendDuration）：架式剩餘時間 +sec 秒，但剩餘時間最多回到完整持續時間（總長可以超過）。
 * 普攻替換、技能鎖與再施放的期限一起延長。
 */
function extendFistStance(world, hero, skill, sec) {
  const st = skill.state;
  if (!(st.activeUntil > world.tick) || !(sec > 0)) return;
  const next = Math.min(st.activeUntil + ticks(sec), world.tick + ticks(skill.params.duration));
  if (next <= st.activeUntil) return;
  if (hero.basicOverride?.until === st.activeUntil) hero.basicOverride.until = next;
  if (hero.stanceSkillLock?.until === st.activeUntil) hero.stanceSkillLock.until = next;
  if (st.recastUntil === st.activeUntil) st.recastUntil = next;
  st.activeUntil = next;
}

/** 冰拳架式的普攻：前方半徑 2.2 範圍拳。普攻部分（主 1、其他 0.5 AD）＋攻擊強化追加 1.7 AD＋0.08 額外生命 ×強度（連鎖）。 */
function iceFistBasic(skill) {
  const p = skill.params;
  return {
    canUse: (world, hero, basic) => world.tick >= basic.cooldownUntil,
    use(world, hero, basic, slot) {
      const speed = currentAttackSpeed(world, hero);
      const dir = (hero.dir = aimAngle(hero));
      const crit = rollBasicCrit(world, hero);
      hero.action = { kind: "swing", slot, index: hero.combo.index, dir, t: 0, crit, windup: Math.max(1, Math.round(ticks(p.fistChannel) / speed)), hit: false, allowMove: true, cancelableByDodge: true };
      hero.combo.index = (hero.combo.index + 1) % 4;
      basic.cooldownUntil = world.tick + Math.max(2, Math.round(ticks(p.fistCooldown) / speed));
      basic.cooldownTotal = basic.cooldownUntil - world.tick;
      for (const fn of hero.hooks.onBasic) fn(world, hero, { dir, crit, index: hero.action.index });
    },
    step(world, hero) {
      const a = hero.action;
      a.t++;
      if (!a.hit && a.t >= a.windup) {
        a.hit = true; a.hitTick = world.tick;
        const cx = hero.x + Math.cos(a.dir) * (p.fistRange - p.fistRadius * 0.5), cy = hero.y + Math.sin(a.dir) * (p.fistRange - p.fistRadius * 0.5);
        const shape = { kind: "circle", x: cx, y: cy, r: p.fistRadius };
        emitFx(world, skill, "strike", { shape, dir: a.dir, heavy: true, crit: !!a.crit }); // heavy：畫面回饋加重（重拳）
        const victims = enemiesOf(world, hero.team).filter((e) => dist(e.x, e.y, cx, cy) <= p.fistRadius + e.r)
          .sort((x, y) => dist(hero.x, hero.y, x.x, x.y) - dist(hero.x, hero.y, y.x, y.y));
        victims.forEach((t, i) => {
          const ratio = i === 0 ? p.mainRatio : p.otherRatio;
          const hitRes = dealDamage(world, { source: hero, target: t, base: hero.stats.attackDamage * ratio, type: "physical", forceCrit: a.crit, dir: a.dir, proc: 1, hitstop: 0.05,
            tags: { basic: true, heavy: a.crit, comboIndex: a.index, primary: i === 0, effect: ratio } });
          if (hitRes && p.star?.ultStance) extendFistStance(world, hero, skill, p.star.perHit ?? 0); // 星座「拳意終章」：每命中一次 +perHit 秒
          dealDamage(world, { source: hero, target: t, base: specDamage(hero, skill, p.dmg.fist) * ratio, type: "physical", dir: a.dir, proc: p.dmg.fist.proc * ratio,
            origin: { x: hero.x, y: hero.y }, tags: { skill: "iceFistStance", slot: skill.slot, proc: true, effect: 0 }, procs: false });
        });
      }
      if (a.hit && world.tick - a.hitTick >= 6) hero.action = null;
    },
  };
}
