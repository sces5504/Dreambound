// 批次 essences_epic_legendary 的共用小工具（只給 src/sim/batches/essences_epic_legendary.js 用）：
// 精華成長值、重複計時器、暫時護甲／屬性、施放強化窗口、精華自己的追加傷害、自身扣血、元素判斷。
// 注意：精華處理器每次建英雄（進房、換配裝 rebuildHero）都會重跑，閉包狀態會重置；
//       要跨重建保留的狀態放 skill.state（rebuildHero 會沿用同一個技能的 state）。

import { emit, schedule, ticks, enemiesOf } from "../world.js";
import { dealDamage, killEntity } from "../combat.js";
import { dist2 } from "../geometry.js";

/** GemDefault 成長（同 src/sim/essences.js gemValue；自己寫一份避免循環 import 的初始化順序問題）。 */
export const gv = (p, quality) => (typeof p === "number" ? p : p.base * (1 + 0.00999999 * p.m * Math.max(quality, 1)));
export const clamp01 = (x) => Math.max(0, Math.min(1, x));

/** 每 seconds 秒執行 fn(world)，英雄死亡或被重建（舊英雄 alive=false）就停。fn 回傳 false 也停。 */
export function every(world, hero, seconds, fn) {
  const loop = (w) => {
    if (!hero.alive) return;
    if (fn(w) === false) return;
    schedule(w, seconds, loop);
  };
  schedule(world, seconds, loop);
}

/** 這次命中的元素：有 dealDamage 的結果就用結算後的元素（含逆序法環的逐擊翻轉），否則同 combat.js 的判斷（技能轉換元素優先）。 */
export const elemOf = (skill, hit, result) => (result && "element" in result ? result.element : skill?.convertElement ?? hit?.element ?? null);

/** 在戰鬥中（房內有存活敵人）。 */
export const inCombat = (world) => world.entities.some((e) => e.alive && e.type === "enemy" && !e.spawning);

/** 首領、小頭目、獵人（規格 IsAnyBoss／Hunter）。 */
export const isBossLike = (t) => !!(t.boss || t.miniBoss || t.hunter);

/**
 * 暫時護甲：同一個 key 只算一份（重設數值與計時）。seconds 為 null＝直到下次設定。
 * 升級會把 hero.armor 重設為基礎值，所以在 onLevelUp 補回目前所有加成。
 */
export function setArmorBonus(world, hero, key, amount, seconds = null) {
  if (!hero.elArmor) {
    hero.elArmor = {};
    hero.hooks.onLevelUp.push((w, h) => { for (const b of Object.values(h.elArmor)) h.armor += b.amount; });
  }
  const prev = hero.elArmor[key];
  hero.armor += amount - (prev?.amount ?? 0);
  const token = (prev?.token ?? 0) + 1;
  hero.elArmor[key] = { amount, token };
  if (seconds != null) {
    schedule(world, seconds, () => {
      const cur = hero.elArmor[key];
      if (!cur || cur.token !== token) return;
      hero.armor -= cur.amount;
      delete hero.elArmor[key];
    });
  }
}

/** 暫時屬性（attackDamage／abilityPower／maxHp…）：同 key 重設；到期扣回。最大生命會同步 hero.maxHp。 */
export function setStatBonus(world, hero, key, stats, seconds) {
  if (!hero.elStats) hero.elStats = {};
  const prev = hero.elStats[key];
  const apply = (vals, sign) => {
    for (const [k, v] of Object.entries(vals)) hero.stats[k] += sign * v;
    if (vals.maxHp) {
      hero.maxHp = Math.max(1, Math.round(hero.stats.maxHp));
      hero.hp = Math.min(hero.hp, hero.maxHp);
    }
  };
  if (prev) apply(prev.stats, -1);
  apply(stats, 1);
  const token = (prev?.token ?? 0) + 1;
  hero.elStats[key] = { stats, token };
  schedule(world, seconds, () => {
    const cur = hero.elStats[key];
    if (!cur || cur.token !== token) return;
    apply(cur.stats, -1);
    delete hero.elStats[key];
  });
}

/**
 * 施放強化（規格 OnCastCompleteBeforePrepare：這一次施放造成的傷害被強化）。
 * 本作的施放完成觸發有的在命中前、有的在命中後，所以「施放完成」或「這個技能的命中」哪個先到就消耗一次。
 * 新的一次施放＝冷卻時間戳比上次消耗時「變大」（startCooldown）；冷卻縮短（cutCooldown）只會變小，不算新施放，
 * 所以同一次施放不會被重複消耗。強化持續到下一次施放或 maxSeconds 秒。
 * opts: { ready(w) → 是否可強化, consume(w) → 消耗時呼叫（回傳強化資料）, maxSeconds }
 * 回傳 { active(w) → 強化資料或 null, tryConsume(w) }；請在 skill.onCast 與 skill.hitMods 都呼叫 tryConsume。
 */
export function castEmpower(skill, key, { ready, consume, maxSeconds = 4 }) {
  const S = () => (skill.state[key] ??= { mark: null, until: 0, data: null }); // 每次重新取：rebuildHero 會換成舊的 state
  const isNewCast = (st) => st.mark == null || skill.cooldownUntil > st.mark;
  const active = (w) => { const st = S(); return st.data && !isNewCast(st) && w.tick <= st.until ? st.data : null; };
  const tryConsume = (w) => {
    const st = S();
    if (!isNewCast(st)) return active(w); // 同一次施放：不再消耗
    if (!ready(w)) return null;
    st.data = consume(w) ?? true;
    st.mark = skill.cooldownUntil;
    st.until = w.tick + ticks(maxSeconds);
    return st.data;
  };
  return { active, tryConsume };
}

/** 精華自己的追加傷害：連鎖（不再觸發命中效果，防無限循環；DAMAGE_RULES §8.3）。 */
export function gemDamage(world, hero, target, base, o = {}) {
  if (!target?.alive || base <= 0) return null;
  return dealDamage(world, {
    source: hero, target, base, type: o.type ?? "magic", element: o.element ?? null, proc: o.proc ?? 1,
    canCrit: false, forceCrit: !!o.crit, critFlag: !!o.critFlag, knockback: o.knockback, knockup: o.knockup, origin: o.origin, dir: o.dir,
    tags: { proc: true, skill: o.tag ?? "essence", ...(o.dot ? { dot: true } : {}) }, procs: false,
  });
}

/** 圓形範圍內的敵人（近到遠）。 */
export function enemiesNear(world, hero, x, y, r) {
  return enemiesOf(world, hero.team).filter((e) => dist2(e.x, e.y, x, y) <= (r + e.r) ** 2)
    .sort((a, b) => dist2(a.x, a.y, x, y) - dist2(b.x, b.y, x, y));
}

/** 自身扣血（施放代價、分攤的傷害）：不經過 dealDamage（避免受擊無敵與格擋）。canKill＝可致死（分攤傷害）。 */
export function selfDamage(world, hero, amount, { canKill = false } = {}) {
  if (!hero.alive || amount <= 0) return 0;
  const before = hero.hp;
  hero.hp = canKill ? hero.hp - amount : Math.max(1, hero.hp - amount);
  if (hero.hp <= 0) {
    if (hero.onFatal?.(world, hero)) hero.hp = 1;
    else { killEntity(world, hero, null); return before; }
  }
  emit(world, "hit", { targetId: hero.id, sourceId: hero.id, amount: Math.round(before - hero.hp), absorbed: 0, crit: false, dmgType: "true", x: hero.x, y: hero.y, dir: 0, heavy: false, tag: "essenceCost", targetTeam: hero.team, element: null, slot: null, dot: true });
  return before - hero.hp;
}

/** 給 run 層處理的精華事件（品質成長、破損、消耗…）：session 之後可讀 world.flags.essenceEvents 套用。 */
export function essenceEvent(world, ev) {
  (world.flags.essenceEvents ??= []).push({ tick: world.tick, ...ev });
}

/** 所有可替換技能槽（Q/W/E/R）的技能實例。 */
export const activeSkills = (hero) => ["q", "w", "e", "r"].map((s) => hero.skills[s]).filter(Boolean);

/** 規格的獨立冷卻倍率（SkillBonus 的 cooldown multiplier）：與急速、其他倍率相乘（src/sim/skills/skill_common.js cooldownMultiplier 讀 skill.cdMults）。 */
export function setCdMult(skill, key, mult) {
  (skill.cdMults ??= {})[key] = mult;
}

/** 持有者正處於「傷害免疫」（迴避、保命無敵…）；不算受擊後 0.3 秒的本作防連段無敵（combat.js）。 */
export const immune = (world, hero) => hero.invulnUntil > world.tick && hero.invulnUntil !== hero.hurtTick + ticks(0.3);

/**
 * 給自己的持續傷害（規格 Default／Pure DoT，2026-11-30）：Default 過護甲、Pure 不過；護盾先吸收；傷害免疫中無效；可致死（走 onFatal）。
 * 不經過 dealDamage（避免受擊無敵、格擋與其他受傷觸發）。回傳實際扣的生命。
 */
export function selfDot(world, hero, amount, { pure = false } = {}) {
  if (!hero.alive || amount <= 0 || immune(world, hero)) return 0;
  let a = pure ? amount : amount * Math.max(100 / (100 + (hero.armor ?? 0)), 0);
  let absorbed = 0;
  for (const s of hero.shields) {
    const take = Math.min(s.amount, a - absorbed);
    s.amount -= take;
    absorbed += take;
    if (absorbed >= a) break;
  }
  if (absorbed > 0) hero.shields = hero.shields.filter((s) => s.amount > 0.5);
  const before = hero.hp;
  hero.hp -= a - absorbed;
  if (hero.hp <= 0) {
    if (hero.onFatal?.(world, hero) || world.devGod) hero.hp = 1;
    else { killEntity(world, hero, null); return before; }
  }
  emit(world, "hit", { targetId: hero.id, sourceId: hero.id, amount: Math.round(a), absorbed: Math.round(absorbed), crit: false, dmgType: pure ? "true" : "default", x: hero.x, y: hero.y, dir: 0, heavy: false, tag: "essenceCost", targetTeam: hero.team, element: null, slot: null, dot: true });
  return before - hero.hp;
}

/** Unity AnimationCurve（非加權 Hermite；兩端外側夾值）。keys：[[time, value, inSlope, outSlope], ...]。 */
export function evalCurve(keys, x) {
  if (x <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < keys.length; i++) {
    const [t0, v0, , m0] = keys[i - 1], [t1, v1, m1] = keys[i];
    if (x > t1) continue;
    const dt = t1 - t0, t = (x - t0) / dt, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * dt * m0 + (-2 * t3 + 3 * t2) * v1 + (t3 - t2) * dt * m1;
  }
  return last[1];
}
