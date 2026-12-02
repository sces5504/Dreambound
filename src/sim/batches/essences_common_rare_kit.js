// 批次「essences_common_rare」的共用小工具：定時循環、受傷掛點、限時屬性、專屬堆疊護盾、精華投射物、連鎖傷害、
// 治療／護盾觀察器（目前 heal()/addShield() 不帶技能來源，只能用「此技能施放中或剛施放完」來歸屬，見 docs/batches/essences_common_rare.md）。
// 呼叫者：src/sim/batches/essences_common_rare_a.js、_b.js（精華處理器）。只在函式內使用 ../essences.js 的匯出（避免循環 import 問題）。
import { emit, enemiesOf, schedule, ticks } from "../world.js";
import { dist2 } from "../geometry.js";
import { nextFloat, int } from "../rng.js";
import { dealDamage } from "../combat.js";
import { spawnProjectile } from "../projectiles.js";
import { gemValue } from "../essences.js";
import { withHero } from "../heroes.js";

export const gv = (p, q) => gemValue(p, q);
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
/** 四捨五入、中點取偶（規格 RoundToEven）。 */
export const roundEven = (x) => { const f = Math.floor(x), d = x - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : f % 2 === 0 ? f : f + 1; };
/** 機率進位（規格共用亂數進位）。 */
export const randomRound = (rng, v) => Math.floor(v) + (nextFloat(rng) < v - Math.floor(v) ? 1 : 0);
export const inCombat = (world) => world.entities.some((e) => e.alive && e.type === "enemy" && !e.spawning);
/** 這一下傷害實際的元素（燼脈砂／黯潮鉤會改寫技能的元素）。 */
export const elementOf = (hero, hit, result) => (result && "element" in result ? result.element : hero.skills?.[hit.tags?.slot]?.convertElement ?? hit.element ?? null); // result：dealDamage 結果（結算後元素，含逐擊翻轉）
/** 精華效果的有效等級（規格 max(品質,1)+1，用於「品質越高範圍越大」這類非 GemDefault 的成長）。 */
export const effLevel = (q) => Math.max(q, 1) + 1;
/** 半徑內的敵人。 */
export const enemiesNear = (world, hero, x, y, r) => enemiesOf(world, hero.team).filter((e) => dist2(e.x, e.y, x, y) <= (r + e.r) ** 2);
/** 自動瞄準用：只挑怪物（不挑金礦石之類的道具）。 */
export const monstersNear = (world, hero, x, y, r) => enemiesNear(world, hero, x, y, r).filter((e) => e.type === "enemy");
export const pick = (world, list) => (list.length ? list[int(world.rng, list.length)] : null);

/** 英雄還是這個房間裡的英雄（換配裝會重建英雄，舊的循環要停）。多人：看他還在不在 world.heroes 裡，不看「焦點英雄」（計時器沒有焦點時會認錯人）。 */
export const current = (world, hero) => hero.alive && world.heroes.includes(hero);

/** 每 seconds 秒執行一次 fn(world)，英雄被重建或死亡就停止。fn 以這位英雄為焦點執行（多人：world.hero＝他）。 */
export function loop(world, hero, seconds, fn) {
  const step = (w) => { if (!current(w, hero)) return; withHero(w, hero, () => { fn(w); schedule(w, seconds, step); }); };
  withHero(world, hero, () => schedule(world, seconds, step));
}

/** 持有者受到傷害時（含被護盾吸收）呼叫 fn(world, hero, hit, dealt)。生命尚未扣除，需要看扣血後的結果請 schedule。 */
export function onTakeDamage(hero, fn) {
  (hero.incomingMods ??= []).push((w, target, hit, dealt) => { fn(w, target, hit, dealt); return dealt; });
}

/**
 * 限時屬性（暴擊率、AP、AD）：直接加在 hero.stats，到期移除；同 key 再次套用＝刷新計時（keepAmount 時沿用原數值，否則換成新數值）。
 * 回傳 { end() } 可提前結束。
 */
export function timedStat(world, hero, key, stat, amount, seconds, { keepAmount = false } = {}) {
  const store = (hero.ecrTimed ??= {});
  const cur = store[key];
  const until = world.tick + ticks(seconds);
  if (cur && !cur.ended) {
    cur.until = until;
    if (!keepAmount) { hero.stats[stat] += amount - cur.amount; cur.amount = amount; }
  } else {
    hero.stats[stat] += amount;
    store[key] = { stat, amount, until, ended: false };
  }
  const entry = store[key];
  schedule(world, seconds, (w) => { if (!entry.ended && w.tick >= entry.until) endTimed(hero, key); });
  return entry;
}
export function endTimed(hero, key) {
  const e = hero.ecrTimed?.[key];
  if (!e || e.ended) return;
  e.ended = true;
  hero.stats[e.stat] -= e.amount;
}
export const timedActive = (hero, key) => !!hero.ecrTimed?.[key] && !hero.ecrTimed[key].ended;

/** 專屬堆疊護盾：同 key 的盾累加數值並刷新期限（cap＝上限）。英雄重建時 shields 會沿用，所以用 key 找回同一塊。 */
export function stackShield(world, hero, key, amount, seconds, cap = Infinity) {
  if (!hero.alive || amount <= 0) return;
  amount *= hero.shieldAmp ?? 1;
  let s = hero.shields.find((x) => x.key === key);
  if (!s) { s = { amount: 0, until: 0, key }; hero.shields.push(s); }
  s.amount = Math.min(cap, s.amount + amount);
  s.until = world.tick + ticks(seconds);
  emit(world, "shield", { targetId: hero.id, amount: Math.round(amount) });
}

/** 連鎖傷害（不再觸發命中類效果，DAMAGE_RULES §8.3）。 */
export function chainDamage(world, hero, target, base, { type = "magic", element = null, proc = 0.5, critFlag = false, tag, origin, dot = false } = {}) {
  if (!target?.alive || base <= 0) return null;
  return dealDamage(world, { source: hero, target, base, type, element, proc, critFlag, origin, tags: { proc: true, skill: tag, ...(dot ? { dot: true } : {}) }, procs: false });
}

/**
 * 精華投射物：從 (x,y) 追蹤 target 飛去，命中呼叫 onHit(world, target)。外觀用 style "skill"＋skillId＝精華 id（顏色取精華特效配方的 color）。
 */
export function essenceProjectile(world, hero, essenceId, target, { x = hero.x, y = hero.y, speed = 20, maxSpeed = speed, accel = 0, r = 0.25, onHit }) {
  const p = spawnProjectile(world, {
    source: hero, team: hero.team, x, y, dir: Math.atan2(target.y - y, target.x - x), speed, maxSpeed, accel, r, maxDist: 24,
    passWalls: true, homingId: target.id, turnRate: 14, damage: 0, style: "skill", tags: { proc: true, skill: essenceId },
    onHitRaw: (w, t) => { if (t.id !== target.id) return false; onHit(w, t); return true; },
  });
  p.skillId = essenceId;
  p.size = r;
  return p;
}

/** 由內往外分輪掃過的圓形爆發（霜展、定光印）：每個目標整次只中一次。 */
export function ringBurst(world, hero, x, y, radius, rings, gap, onTarget) {
  const done = new Set();
  for (let k = 1; k <= rings; k++) {
    schedule(world, (k - 1) * gap, (w) => {
      const r = (radius * k) / rings;
      for (const e of enemiesNear(w, hero, x, y, r)) {
        if (done.has(e.id)) continue;
        done.add(e.id);
        onTarget(w, e);
      }
    });
  }
}

/**
 * 治療／護盾觀察器（本作近似）：每 tick 比對英雄生命增加量與新出現的護盾。fn(world, { heal, shield })。
 * 換配裝重建英雄時自動停止。
 */
export function watchGains(world, hero, fn) {
  const seen = new WeakSet();
  let prevHp = 0, prevMax = 0, ready = false;
  loop(world, hero, 1 / 60, (w) => {
    const h = hero;
    if (!ready) { // 第一次：記下現有的護盾（重建英雄時沿用的舊盾不算新的）
      ready = true;
      for (const s of h.shields) seen.add(s);
      prevHp = h.hp; prevMax = h.maxHp;
      return;
    }
    const heal = h.maxHp === prevMax ? Math.max(0, h.hp - prevHp) : 0;
    let shield = 0;
    for (const s of h.shields) if (!seen.has(s)) { seen.add(s); shield += s.amount; }
    if (heal > 0.01 || shield > 0.01) fn(w, { heal, shield });
    prevHp = h.hp; prevMax = h.maxHp;
  });
}

/** 「此技能的治療／護盾」歸屬（本作近似）：此技能動作進行中、架式／持續效果中（skill.state.activeUntil），或施放完成後 window 秒內。 */
export function trackSkillWindow(skill, window = 1) {
  const st = { until: -1 };
  skill.onCast.push((w) => { st.until = w.tick + ticks(window); });
  return (w, h) => h.action?.slot === skill.slot || w.tick <= st.until || skill.state?.activeUntil > w.tick;
}

/**
 * 「此技能的治療」（2026-11-30 F 組）：heal() 帶 opts.skill＝此技能，或 reason＝此技能的行為名，或在 trackSkillWindow 視窗內（本作近似：
 * 大多數技能呼叫 heal() 不帶來源）。精華自己的治療（reason "essence"／ecr*／el*）不算。回傳 (world, hero, reason, opts) → 是否算。
 */
export function skillHealFilter(skill, window = 1) {
  const mine = trackSkillWindow(skill, window);
  return (w, h, reason, opts) => {
    if (opts?.skill) return opts.skill === skill;
    if (typeof reason === "string" && (reason === "essence" || /^(ecr|el)[A-Z]/.test(reason))) return false;
    return reason === skill.def.behavior || mine(w, h);
  };
}
