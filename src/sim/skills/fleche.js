// 斷風進／閃刺（規格 skill.0076，contracts/St_Q_Fleche.json、FLECHE_SYSTEM.md）。呼叫者：skills/index.js 登錄。
// 指定目標（游標附近、射程 9、不夾限）、3 充能、冷卻 12、每次冷卻補滿全部充能（addedCharges 999）。
// 目標距離 > 4.5 先 0.2 秒起手；開始突進時重置普攻、在目標身上建立「追蹤」、0.75 秒不可阻擋（不是無敵）。
// 以速度 50（受移速影響）追擊到距離目標邊緣 goalDistance 1（最多 4 秒）→ 1.4 AD 物理（攻擊效果 0），接一次普攻，速度 +30% 1.5 秒（衰減）。
// 追蹤：突進開始到命中後 0.5 秒內，目標死亡（不檢查擊殺者）→ 回復 15（g×0.25）並縮減冷卻（最大冷卻 × 0.15）。同目標再施放會替換舊追蹤（不給獎勵）。

import { emitFx, grantUnstoppable } from "./skill_kit.js";
import { emit, ticks, enemiesOf } from "../world.js";
import { moveEntity } from "../world.js";
import { dist, angleTo, dist2 } from "../geometry.js";
import { startCooldown, castComplete, skillDamage, skillReady, cutCooldownMaxRatio, growth } from "./skill_common.js";
import { currentMoveSpeed } from "../hero.js";
import { addBuff } from "../essences.js";
import { heal } from "../combat.js";
import { reachableSpot } from "../room_path.js";

/** 指定目標：射程內離游標最近的敵人。 */
function pickTarget(world, hero, range) {
  let best = null, bestD = Infinity;
  for (const e of enemiesOf(world, hero.team)) {
    if (dist(hero.x, hero.y, e.x, e.y) > range + e.r) continue;
    const d = dist2(hero.input.ax, hero.input.ay, e.x, e.y);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

/** 追蹤回復量（規格 healAmount：基礎 15、等級成長倍率 0.25）。 */
export const flecheTrackerHeal = (skill) => skill.params.killHeal * growth(skill, skill.params.killHealM);

export const fleche = {
  init(world, hero, skill) {
    skill.refillAll = true; // 規格 _addedCharges 999：一次冷卻補滿
    skill.state.trackers = [];
  },
  canUse(world, hero, skill) {
    return skillReady(world, skill) && !!pickTarget(world, hero, skill.params.range);
  },

  use(world, hero, skill, slot) {
    const p = skill.params;
    const target = pickTarget(world, hero, p.range);
    startCooldown(world, skill, p.cooldown);
    const far = dist(hero.x, hero.y, target.x, target.y) > p.farDistance;
    const windup = p.windupIfFar * (p.star?.lightning ? 0.5 : 1); // 星座「雷刺」：遠距起手減半
    hero.action = { kind: "lunge", slot, targetId: target.id, t: 0, windup: far ? ticks(windup) : 0, phase: far ? "windup" : "chase", allowMove: false, dir: angleTo(hero.x, hero.y, target.x, target.y) };
    // 星座「遠刺爆裂」（規格 explodeIfMaxRange）：施放時離目標超過射程 × explodeAt 就必定爆炸；記下起點（命中時再看一次位移距離）
    if (p.star?.explode) Object.assign(hero.action, { startX: hero.x, startY: hero.y, forceExplode: dist(hero.x, hero.y, target.x, target.y) > p.range * p.star.explodeAt });
    if (!far) startDash(world, hero, skill, target);
    emit(world, "cast", { heroId: hero.id, skill: "fleche", x: hero.x, y: hero.y, dir: hero.action.dir, targetId: target.id });
    castComplete(world, hero, skill); // 施放完成＝建立衝刺實例（遠距的 0.2 秒蓄力在實例裡，FLECHE_SYSTEM.md）；B3：在傷害之前
  },

  tick(world, hero, skill) {
    const st = skill.state;
    if (!st.trackers?.length) return;
    st.trackers = st.trackers.filter((tr) => {
      const t = world.entities.find((e) => e.id === tr.targetId);
      if (!t || !t.alive) { trackerReward(world, hero, skill); return false; }
      return world.tick <= tr.until;
    });
  },

  step(world, hero, skill) {
    const p = skill.params;
    const a = hero.action;
    a.t++;
    const target = world.entities.find((e) => e.id === a.targetId && e.alive);
    if (!target) { finish(world, hero, skill, null); return; }
    a.dir = hero.dir = angleTo(hero.x, hero.y, target.x, target.y);
    if (a.phase === "windup") { if (a.t >= a.windup) { a.phase = "chase"; a.t = 0; startDash(world, hero, skill, target); } return; }
    if (a.phase === "blink") { // 雷刺：0.02 秒（1 tick）後瞬移到目標身旁並命中
      const back = angleTo(target.x, target.y, hero.x, hero.y), gap = a.goalDist + target.r + hero.r;
      const spot = reachableSpot(world, hero.x, hero.y, target.x + Math.cos(back) * gap, target.y + Math.sin(back) * gap);
      hero.x = spot.x; hero.y = spot.y;
      for (const fn of hero.hooks.onDisplace) fn(world, hero, { kind: "teleport", friendly: true });
      a.dir = hero.dir = angleTo(hero.x, hero.y, target.x, target.y);
      hitTarget(world, hero, skill, target, a);
      return;
    }
    const reach = hero.r + target.r + p.goalDistance;
    const d = dist(hero.x, hero.y, target.x, target.y);
    const step = Math.min(d - reach, p.speed * (currentMoveSpeed(world, hero) / hero.stats.moveSpeed) / 60);
    if (step > 0) { hero.phasing = true; moveEntity(world, hero, Math.cos(a.dir) * step, Math.sin(a.dir) * step); }
    if (d - step <= reach + 0.01 || a.t >= ticks(p.maxChase)) {
      hero.phasing = false;
      hitTarget(world, hero, skill, target, a);
    }
  },
};

/** 命中目標（追到或瞬移到之後）：1.4 AD 物理，接 finish。星座「遠刺爆裂」的爆炸也在這裡。 */
function hitTarget(world, hero, skill, target, a) {
  const p = skill.params;
  // 遠刺爆裂：施放時夠遠，或這次從起點移動超過射程 × explodeAt → 主目標必定暴擊、傷害 +explode，周圍其他敵人吃同樣的一下
  const boom = p.star?.explode && (a.forceExplode || dist(a.startX, a.startY, target.x, target.y) > p.range * p.star.explodeAt);
  const extra = boom ? { critFlag: true, amp: p.star.explode } : {};
  const r = skillDamage(world, hero, skill, target, { ...p.dmg.strike, dir: a.dir, origin: { x: hero.x, y: hero.y }, hitstop: 0.07, ...extra });
  emitFx(world, skill, "strike", { shape: { kind: "rect", x: hero.x, y: hero.y, dir: a.dir, offset: 1.2, length: 2.4, width: 0.8 } });
  emit(world, "thrust", { heroId: hero.id, x: hero.x, y: hero.y, dir: a.dir, length: 2.4, width: 0.8, hits: r ? 1 : 0 });
  if (boom) {
    const R = p.star.explodeRadius;
    for (const e of enemiesOf(world, hero.team)) {
      if (e === target || dist(e.x, e.y, target.x, target.y) > R + e.r) continue;
      skillDamage(world, hero, skill, e, { ...p.dmg.strike, dir: angleTo(target.x, target.y, e.x, e.y), origin: { x: hero.x, y: hero.y }, ...extra });
    }
    emitFx(world, skill, "strike", { shape: { kind: "circle", x: target.x, y: target.y, r: R } });
  }
  finish(world, hero, skill, target);
}

/** DoDash：重置普攻、替換目標身上的舊追蹤、建立新追蹤、不可阻擋。 */
function startDash(world, hero, skill, target) {
  const p = skill.params, st = skill.state;
  hero.skills.basic.cooldownUntil = 0;
  st.trackers = st.trackers.filter((tr) => tr.targetId !== target.id); // 被替換：不給獎勵
  st.trackers.push({ targetId: target.id, until: Infinity });
  grantUnstoppable(world, hero, p.unstoppable);
  // 星座「雷刺」（規格 empoweredWithLightning）：不衝刺，0.02 秒後瞬移（瞬移時才算位移事件）
  if (p.star?.lightning && hero.action?.kind === "lunge") {
    const surface = dist(hero.x, hero.y, target.x, target.y) - hero.r - target.r;
    Object.assign(hero.action, { phase: "blink", t: 0, goalDist: Math.max(0.1, Math.min(p.goalDistance, surface)) });
    return;
  }
  for (const fn of hero.hooks.onDisplace) fn(world, hero, { kind: "dash", friendly: true }); // 規格：友方位移（疾影之鋒等「衝刺後」效果）
}

function trackerReward(world, hero, skill) {
  const p = skill.params;
  if (!hero.alive) return;
  heal(world, hero, flecheTrackerHeal(skill), "fleche");
  cutCooldownMaxRatio(world, skill, p.killCooldownCut);
  emitFx(world, skill, "proc", { x: hero.x, y: hero.y });
}

function finish(world, hero, skill, target) {
  const p = skill.params;
  hero.phasing = false;
  hero.action = null;
  addBuff(world, hero, "moveSpeed", p.speedBonus, p.speedTime, { decay: true, key: "fleche" });
  hero.skills.basic.cooldownUntil = 0; // 立刻接一次普攻
  hero.buffer.attack = world.tick;
  // 追蹤：命中後再保留 0.5 秒（trackerAttachTime）
  if (target) for (const tr of skill.state.trackers) if (tr.targetId === target.id) tr.until = world.tick + ticks(p.trackerTime);
}
