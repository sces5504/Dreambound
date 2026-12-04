// 硝徑 Flinttrail（規格 hero.0005，docs/spec/HEROES.md）的技能處理器。呼叫者：skills/index.js 登錄。
//   被動：炮芯 cannonCore（skill.0033）、回響連發 echoBurst（skill.0027）——規格 LACERTA_TRAITS.md
//   Q：燼口砲 emberMuzzle（skill.0078）、火芯裝填 fireLoad（skill.0079）——規格 LACERTA_Q.md
//   R：逐隙射 gapShot（skill.0114）、定星射 fixStar（skill.0113）——規格 LACERTA_R.md
// 傷害係數在 content/skills_flinttrail.js 的 params.dmg；命中範圍用 skill_kit 的 strike／skillProjectile（自動有特效）。
// 2026-11-30 必做核對（A 組）依規格重做，差異見 docs/batches/required_audit_a.md。

import { ticks, enemiesOf, schedule } from "../world.js";
import { dist, angleTo, clamp, wrapAngle, dist2 } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { elementStacks, applyStatus } from "../statuses.js";
import { addBuff } from "../essences.js";
import { aimAngle, currentAttackSpeed } from "../hero.js";
import { startCooldown, castComplete, cutCooldownMaxRatio } from "./skill_common.js";
import { ready, cast, stepCast, strike, skillProjectile, emitFx } from "./skill_kit.js";
import { fireBasicShot, rollShotCrit } from "./ranged_basic.js";

const ACTIVE = ["q", "w", "e", "r"];

/** 炮芯：攻速 +(10+5L)%；四連第 4 發必暴擊；第 4 發命中時，從命中者身上向 r5 內所有敵人（含命中者）射出鎖定火彈。 */
export const cannonCore = {
  init(world, hero, skill) {
    const p = skill.params;
    hero.attackHaste = (hero.attackHaste ?? 0) + (p.attackSpeedBase + p.attackSpeedPerLevel * skill.level) / 100;
    hero.basicCritEvery = 4;
    hero.hooks.onBasicHit.push((w, h, target, info) => {
      if (info.index !== 3 || info.extra) return;
      emitFx(w, skill, "proc", { x: target.x, y: target.y });
      const ox = target.x, oy = target.y; // 規格：從主命中者的視覺中心發出
      for (const t of enemiesOf(w, h.team)) {
        if (t.excludeFromAutoTargeting && t !== target) continue;
        if (dist(t.x, t.y, ox, oy) > p.radius + t.r) continue;
        // 規格：沿途加 sin(進度×π)×隨機向量 1.5 的弧線；本作以隨機起飛角＋追蹤表示（純外觀差異）
        const a = angleTo(ox, oy, t.x, t.y) + (nextFloat(w.rng) - 0.5) * 2 * Math.atan(p.deviate / 2);
        skillProjectile(w, h, skill, {
          x: ox, y: oy, dir: a, speed: p.startSpeed, accel: p.accel, maxSpeed: p.maxSpeed, r: p.boltRadius, range: 30,
          homingId: t.id, onlyId: t.id, turnRate: 14, dmg: p.dmg.bolt,
          each: (x) => (elementStacks(x, "fire") > 0 ? { critFlag: true, amp: p.onFireAmp } : {}),
        });
      }
    });
  },
};

/** 回響連發：第一次需要重選目標的條件（規格 doubleTapNeedsRetarget）：原目標無效，或生命＋護盾嚴格小於角色 AD。 */
export const echoNeedsRetarget = (target, attackDamage) => !target?.alive || (target.hp + (target.shields ?? []).reduce((s, x) => s + x.amount, 0)) < attackDamage;

/** 普攻瞄準的原目標：射程內、離射擊方向 50° 內角度最小的敵人。 */
function aimedTarget(world, hero, dir, range) {
  let best = null, bestOff = 0.87;
  for (const e of enemiesOf(world, hero.team)) {
    if (dist(hero.x, hero.y, e.x, e.y) > range + e.r + 0.8) continue;
    const off = Math.abs(wrapAngle(angleTo(hero.x, hero.y, e.x, e.y) - dir));
    if (off < bestOff) { bestOff = off; best = e; }
  }
  return best;
}

/** 回響連發：暴擊率 +(0.1+0.1L)、AD +5L；施放 Q/W/E/R 或迴避時未滿才加 1 層並重置普攻；帶層開火時消耗 1 層，0.15/攻速 秒後追加一發。 */
export const echoBurst = {
  init(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    st.stacks = 0;
    hero.stats.critChance += p.critBase + p.critPerLevel * skill.level;
    hero.stats.attackDamage += p.adPerLevel * skill.level;
    const gain = (w, h) => {
      if (skill.state.stacks >= p.maxStacks) return; // 規格：滿層時不加層、也不重置普攻
      skill.state.stacks += 1;
      h.skills.basic.cooldownUntil = 0;
      emitFx(w, skill, "stack", { x: h.x, y: h.y, stacks: skill.state.stacks });
    };
    hero.hooks.onCast.push((w, h, sk) => { if (ACTIVE.includes(sk.slot)) gain(w, h); });
    hero.hooks.onDodge.push((w, h) => gain(w, h));
    hero.hooks.onBasicFire.push((w, h, info) => {
      if (info.extra || skill.state.stacks <= 0) return;
      skill.state.stacks--;
      const basic = h.skills.basic;
      const original = aimedTarget(w, h, info.dir, basic.params.range);
      const ox = original?.x ?? h.input.ax, oy = original?.y ?? h.input.ay;
      // 規格：等待 0.15 × 普攻冷卻倍率（＝1/攻速）
      const delay = p.shootDelay / currentAttackSpeed(w, h);
      schedule(w, delay, (w2) => {
        if (!h.alive || w2.hero !== h || h.skills.basic.def.behavior !== "rangedBasic") return;
        let target = original;
        if (echoNeedsRetarget(original, h.stats.attackDamage)) {
          const range = basic.params.range + 1.5;
          const cands = enemiesOf(w2, h.team).filter((e) => dist(h.x, h.y, e.x, e.y) <= range + e.r)
            .sort((a, b) => dist2(a.x, a.y, ox, oy) - dist2(b.x, b.y, ox, oy));
          if (cands.length) target = cands[0];
        }
        const dir = target?.alive ? angleTo(h.x, h.y, target.x, target.y) : info.dir;
        h.skills.basic.cooldownUntil = 0;
        fireBasicShot(w2, h, h.skills.basic, { dir, crit: rollShotCrit(w2, h), index: info.index, extra: true });
      });
    });
  },
};

/** 燼口砲：後座退 2.75；近區 1.8 AP 魔法火焰（標暴擊、擊退 4），遠區 0.8 AP 魔法火焰（略過近區已命中、無擊退）。 */
export const emberMuzzle = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "emberMuzzle", (w) => {
      castComplete(w, hero, skill); // 施放完成＝建立實例的當下、傷害之前（規格 AbilityTrigger.OnCastComplete → OnCastCompleteBeforePrepare；B3：迴響鉚等「施放後」精華才收得到這次的命中）
      const dir = hero.dir;
      const ox = hero.x, oy = hero.y;
      // 規格：先啟動後座，再擷取近區與遠區清單（以施放位置為準）。星座「速膛」把後座設成 0：不位移、也不算位移事件
      if (p.recoil > 0) {
        hero.knock = { dir: dir + Math.PI, remaining: p.recoil, speed: p.recoil / p.recoilTime };
        for (const fn of hero.hooks.onDisplace) fn(w, hero, { kind: "recoil", friendly: true });
      }
      const near = strike(w, hero, skill, { kind: "arc", x: ox, y: oy, r: p.nearLength, dir, halfArc: Math.atan2(p.nearHalfWidth, p.nearLength) }, p.dmg.near, {
        each: () => ({ knockback: { dist: p.knockback, dir, time: p.knockbackTime }, hitstop: 0.06 }),
      });
      strike(w, hero, skill, { kind: "arc", x: ox, y: oy, r: p.farLength, dir, halfArc: Math.atan2(p.farHalfWidth, p.farLength) }, p.dmg.far, {
        filter: (t) => !near.includes(t), fx: { secondary: true },
        // 星座「重膛」（規格 alwaysKnockback）：遠區命中的敵人也擊退
        ...(p.star?.alwaysKnockback ? { each: () => ({ knockback: { dist: p.knockback, dir, time: p.knockbackTime } }) } : {}),
      });
    });
  },
  step: stepCast,
};

/**
 * 火芯裝填：重置普攻；狀態 4 秒（每次普攻發射刷新），期間攻速 +(50+10L)%。每次發射：計數 +1、給 20% 移速 0.75 秒（非衰減），
 * 這發命中時追加 1 AP 魔法火焰。第 4 發仍綁定後銷毀狀態（攻速加成一起移除）。
 */
export const fireLoad = {
  ...ready,
  init(world, hero, skill) {
    const p = skill.params;
    skill.state.shots = 0;
    hero.hooks.onBasicFire.push((w, h, info, mods) => {
      const st = skill.state;
      if (!(st.until > w.tick) || info.extra) return;
      st.shots++;
      mods.fireLoad = true;
      st.until = w.tick + ticks(p.hasteTime);
      addBuff(w, h, "attackSpeed", (p.hasteBase + p.hastePerLevel * skill.level) / 100, p.hasteTime, { key: "fireLoad" });
      addBuff(w, h, "moveSpeed", p.speedBonus / 100, p.speedTime, { key: "fireLoadSpeed" });
      if (st.shots >= p.shots + (p.star?.retargetRefill ? st.bonusShots ?? 0 : 0)) endFireLoad(w, h, skill);
    });
    hero.hooks.onBasicHit.push((w, h, t, info) => {
      if (!info.mods?.fireLoad) return;
      strike(w, h, skill, { kind: "circle", x: t.x, y: t.y, r: 0.1 + t.r }, p.dmg.load, { filter: (x) => x === t });
      // 星座「爆燃彈」（規格 doAreaOfEffectDamage）：周圍 aoe 格內的其他敵人吃同樣的火焰傷害（主目標不重複）
      if (p.star?.aoe) strike(w, h, skill, { kind: "circle", x: t.x, y: t.y, r: p.star.aoe }, p.dmg.load, { filter: (x) => x !== t });
      // 星座「灼芯彈」：命中和上一個不同的敵人時，裝填多 1 發（上一個目標跨施放保留；裝填已結束時只記目標）
      if (p.star?.retargetRefill && t.id !== skill.state.starLastVictim) {
        skill.state.starLastVictim = t.id;
        if (skill.state.until > w.tick) skill.state.bonusShots = (skill.state.bonusShots ?? 0) + 1;
      }
    });
  },
  tick(world, hero, skill) {
    if (skill.state.until && world.tick >= skill.state.until) endFireLoad(world, hero, skill);
  },
  use(world, hero, skill) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    skill.state.shots = 0;
    if (p.star?.retargetRefill) skill.state.bonusShots = 0;
    skill.state.until = world.tick + ticks(p.hasteTime);
    hero.skills.basic.cooldownUntil = 0;
    addBuff(world, hero, "attackSpeed", (p.hasteBase + p.hastePerLevel * skill.level) / 100, p.hasteTime, { key: "fireLoad" });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.hasteTime });
    castComplete(world, hero, skill);
  },
};
function endFireLoad(world, hero, skill) {
  skill.state.until = 0;
  skill.state.shots = 0;
  if (skill.params.star?.retargetRefill) skill.state.bonusShots = 0;
  hero.buffs = hero.buffs.filter((b) => b.key !== "fireLoad");
}

/**
 * 逐隙射：3 充能；序列開始立刻射第 1 發，之後每發等 0.125/攻速 秒；角度偏移 {2,0,−2}° 不放回抽樣，以「原始施放角度」為準、
 * 每發重讀角色位置。投射物長 12、半徑 0.675、速度 50、穿地形，各自命中 3 次後消失；1.2 AD 物理（基礎版無攻擊效果）。
 * 連射期間封鎖技能與普攻（使用者規則：仍可移動）。
 */
export const gapShot = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const dir = (hero.dir = aimAngle(hero));
    startCooldown(world, skill, p.cooldown);
    emitFx(world, skill, "cast", { x: hero.x, y: hero.y, dir });
    const bag = [];
    const draw = () => { if (!bag.length) bag.push(...p.angles.keys()); return p.angles[bag.splice(Math.floor(nextFloat(world.rng) * bag.length), 1)[0]]; };
    const speed = Math.max(0.1, currentAttackSpeed(world, hero));
    const count = Math.max(p.shotCount, p.angles.length); // 星座「連珠」把發數改成 6：同樣 3 個角度，抽完再放回（每個角度用兩次）
    hero.action = { kind: "cast", slot, t: 0, duration: Math.max(1, ticks((count * p.gap) / speed)), allowMove: true, fired: true, fire() {} };
    const fire = (w, i) => {
      if (!hero.alive) return;
      const a = dir + (draw() * Math.PI) / 180;
      skillProjectile(w, hero, skill, { x: hero.x + Math.cos(a) * 0.6, y: hero.y + Math.sin(a) * 0.6, dir: a, speed: p.speed, r: p.radius, range: p.length, pierce: p.pierce, passWalls: true, dmg: p.dmg.shot });
      if (i + 1 < count) schedule(w, p.gap / Math.max(0.1, currentAttackSpeed(w, hero)), (w2) => fire(w2, i + 1));
    };
    fire(world, 0);
    castComplete(world, hero, skill);
  },
  step: stepCast,
};

/** 定星射放鍵時的數值（規格 precisionShotRelease／Impact）：射程用取樣進度，傷害／暈眩／暴擊用頻道進度（>0.95 寫成 1）。 */
export function fixStarRelease(p, charge) {
  const k = clamp(charge, 0, 1);
  const dmgK = k > p.fullGrace ? 1 : k;
  return {
    range: p.rangeMin + (p.rangeMax - p.rangeMin) * k,
    ap: p.dmg.shot.ap + (p.dmg.shot.apFull - p.dmg.shot.ap) * dmgK,
    stun: p.stunMin + (p.stunMax - p.stunMin) * dmgK,
    crit: dmgK > p.critAfter,
    charge: dmgK,
  };
}

/**
 * 定星射：按下開始蓄力（使用者規則：蓄力中可走），再按發射；1 秒蓄滿、5.5 秒逾時取消（冷卻縮減最大冷卻 × 0.7）。
 * 冷卻在放出或取消時才開始（規格 lockCooldownUntilKilled）。投射物前方 1 格起步、半徑 1.25、速度 160、穿地形、穿透所有目標；
 * 傷害 1.5→8 AP 魔法（無視護甲）、蓄力 >0.75 暴擊、擊退 1.25、暈眩 0.5→2.5 秒；每擊累加放大（基礎 0）。
 */
export const fixStar = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    hero.action = { kind: "charge", slot, t: 0, allowMove: true, max: ticks(p.timeout), full: ticks(p.chargeTime), botRelease: ticks(p.chargeTime) };
    skill.state.recastUntil = world.tick + ticks(p.timeout);
    emitFx(world, skill, "charge", { x: hero.x, y: hero.y, seconds: p.chargeTime });
  },
  step(world, hero, skill) {
    const a = hero.action;
    a.t++;
    hero.dir = aimAngle(hero);
    if (a.t >= a.max) { // 逾時：取消並縮減冷卻
      hero.action = null;
      skill.state.recastUntil = 0;
      startCooldown(world, skill, skill.params.cooldown);
      cutCooldownMaxRatio(world, skill, skill.params.cancelCut);
    }
  },
  recast(world, hero, skill) {
    const p = skill.params;
    const a = hero.action?.kind === "charge" && hero.action.slot === skill.slot ? hero.action : null;
    const held = a ? a.t / 60 : 0;
    const rel = fixStarRelease(p, held / p.chargeTime);
    hero.action = null;
    skill.state.recastUntil = 0;
    startCooldown(world, skill, p.cooldown);
    const dir = (hero.dir = aimAngle(hero));
    let amp = 0;
    const hitAt = p.star?.killReset ? new Map() : null; // 星座「收割一槍」：這一槍打到的目標 → 最後一次打到的 tick
    // 規格起點在前方 1 格；本作投射物只在移動後檢查碰撞，所以往回退一步（速度/60）生成，讓第一次檢查落在起點附近（不早於角色位置）
    const back = Math.max(0, p.startOffset - p.speed / 60);
    const shot = skillProjectile(world, hero, skill, {
      x: hero.x + Math.cos(dir) * back, y: hero.y + Math.sin(dir) * back, dir, speed: p.speed, r: p.radius,
      range: rel.range, pierce: true, passWalls: true, dmg: { ...p.dmg.shot, ap: rel.ap },
      each: () => ({ critFlag: rel.crit || amp > 0.01, amp, knockback: { dist: p.knockback, dir, time: 0.25 }, hitstop: 0.06 + 0.06 * rel.charge }),
      onHit: (t, r) => { applyStatus(world, t, "stun", { duration: rel.stun, source: hero }); amp += p.ampPerHit; if (r && hitAt) hitAt.set(t, world.tick); },
    });
    if (p.star?.sweep) shot.sweep = true; // 收割一槍把寬度縮成 0.4 倍：一步 2.7 格會跨過敵人，改用線段判定
    if (hitAt) watchKillReset(world, skill, hitAt, rel.range / p.speed);
    emitFx(world, skill, "release", { x: hero.x, y: hero.y, dir, power: rel.charge, length: rel.range });
    castComplete(world, hero, skill);
  },
};

/**
 * 星座「收割一槍」（規格 star.0185）：這一槍打過的目標在最後一次被打到後 killReset 秒內死亡（不論誰殺的）→ 重置冷卻，每一槍一次。
 * 投射物飛完後再看 killReset 秒。
 */
function watchKillReset(world, skill, hitAt, flySeconds) {
  const grace = ticks(skill.params.star.killReset);
  const until = world.tick + ticks(flySeconds) + grace + 1;
  const poll = (w) => {
    for (const [t, at] of hitAt) {
      if (!t.alive && w.tick - at <= grace + 1) { skill.cooldownUntil = w.tick; return; }
    }
    if (w.tick < until) schedule(w, 1 / 60, poll);
  };
  schedule(world, 1 / 60, poll);
}
