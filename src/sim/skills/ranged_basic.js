// 遠程普攻（規格 attack.0005 硝徑火槍、attack.0003 寒鑄長杖）：起手通道後射出一發投射物，1 AD 物理、強度 1。
// 暴擊在觸發時擲骰（rollBasicCrit），暴擊可用不同的冷卻／通道／彈速（params.crit*）。普攻不影響移動（使用者指示）。
// 被動掛點：hooks.onBasic（開始）、hooks.onBasicFire(world, hero, info, mods)（射出前，可改 mods）、hooks.onBasicHit（命中）。
// fireBasicShot 也給「免費多射一發」（硝徑回響連發）用。

import { emit, ticks } from "../world.js";
import { nextFloat } from "../rng.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage } from "../combat.js";
import { currentAttackSpeed } from "../hero.js";
import { assistedAngle, rollBasicCrit } from "./melee_basic.js";

export const rangedBasic = {
  canUse: (world, hero, skill) => world.tick >= skill.cooldownUntil,

  use(world, hero, skill, slot) {
    const p = skill.params;
    const speed = currentAttackSpeed(world, hero);
    const crit = rollBasicCrit(world, hero);
    const index = hero.combo.index;
    hero.combo.index = (index + 1) % 4;
    hero.combo.lastSwingTick = world.tick;
    const dir = assistedAngle(world, hero, p.range);
    hero.dir = dir;
    hero.action = {
      kind: "shoot", slot, index, dir, t: 0, crit, fired: false, cancelableByDodge: true, allowMove: true,
      windup: Math.max(1, Math.round(ticks(crit ? p.critChannel ?? p.channel : p.channel) / speed)),
    };
    const cd = crit ? p.critCooldown ?? p.cooldown : p.cooldown;
    skill.cooldownUntil = world.tick + Math.max(2, Math.round(ticks(cd) / speed));
    skill.cooldownTotal = skill.cooldownUntil - world.tick;
    for (const fn of hero.hooks.onBasic) fn(world, hero, { dir, crit, index });
  },

  step(world, hero, skill) {
    const a = hero.action;
    a.t++;
    if (!a.fired && a.t >= a.windup) {
      a.fired = true;
      fireBasicShot(world, hero, skill, { dir: hero.input ? assistedAngle(world, hero, skill.params.range) : a.dir, crit: a.crit, index: a.index });
    }
    if (a.fired && a.t >= a.windup + 4) hero.action = null;
  },
};

/** 射出一發普攻彈。info: { dir, crit, index, extra }（extra＝被動的免費追加射擊）。 */
export function fireBasicShot(world, hero, skill, info) {
  const p = skill.params;
  const mods = {};
  for (const fn of hero.hooks.onBasicFire) fn(world, hero, info, mods);
  const dir = info.dir;
  const mx = hero.x + Math.cos(dir) * (p.muzzle ?? 0.6), my = hero.y + Math.sin(dir) * (p.muzzle ?? 0.6);
  spawnProjectile(world, {
    source: hero, team: hero.team, x: mx, y: my, dir,
    speed: info.crit ? p.critSpeed ?? p.speed : p.speed, r: p.radius, maxDist: p.endDistance ?? p.range,
    passWalls: false, damage: 0, style: p.style ?? "bullet", tags: { basic: true },
    onHitRaw: (w, t) => {
      const r = dealDamage(w, {
        source: hero, target: t, base: hero.stats.attackDamage * (p.ratio ?? 1), type: "physical", forceCrit: info.crit,
        tags: { basic: true, heavy: info.crit, comboIndex: info.index, primary: true, effect: 1 },
        dir, knockback: { dist: info.crit ? 0.35 : 0.15, dir }, hitstop: info.crit ? 0.05 : 0.02, proc: 1,
      });
      if (r) for (const fn of hero.hooks.onBasicHit) fn(w, hero, t, { ...info, mods, result: r });
      return true;
    },
  });
  emit(world, "shot", { heroId: hero.id, x: mx, y: my, dir, crit: info.crit, style: p.style ?? "bullet", extra: !!info.extra, empowered: Object.keys(mods).length > 0 });
}

/** 普攻暴擊擲骰（免費追加射擊用；不消耗強制暴擊）。 */
export const rollShotCrit = (world, hero) => hero.critWindowUntil > world.tick || nextFloat(world.rng) < hero.stats.critChance;
