// 狀態效果：暈眩、定身、緩速、流血、元素層數（火焰／寒冷／光／暗），以及護盾過期。
// 狀態存在 entity.statuses[name] = { until, ... }，時間用 tick 計。元素規則見 docs/spec/SKILLS_ESSENCES.md「元素與元素狀態」。

import { emit, ticks } from "./world.js";
import { focusOn, pushFocus, popFocus } from "./heroes.js";
import { dealDamage } from "./combat.js";
import { nextFloat } from "./rng.js";
import { cameraProtected } from "./cutscene.js"; // 首領推鏡拉走鏡頭時的英雄無敵
import { limboElementDecay } from "./limbo.js"; // 靈薄獄深度 4

/** 元素層數規格：上限與衰減秒數（到時間一次清空，每次施加刷新）。 */
export const ELEMENTS = {
  fire: { max: 1000, decay: 5 },
  cold: { max: 1, decay: 5 },
  light: { max: 5, decay: 10 },
  dark: { max: 5, decay: 10 },
};

const TENACITY_STATUSES = new Set(["stun", "root", "slow", "silenced", "cripple"]);

/**
 * 敵人正在放「不會被打斷的招式」：整個招式（enemies/common.js startAction 的 opts.unstoppable；規格 unstoppableWhileCasting）
 * 或只有目前這個階段（階段表裡寫 unstoppable: true）。這段時間當成不可阻擋。寫在招式上而不是改 e.unstoppable，就不用記得改回來。
 */
export const castUnstoppable = (t) => t.type === "enemy" && !!t.action && (!!t.action.unstoppable || !!t.action.phases?.[t.action.index]?.unstoppable);

/** 套用或刷新狀態。cripple＝攻速降低 amount（詛咒「痛滯」，hero.js currentAttackSpeed）。 */
export function applyStatus(world, target, name, { duration, amount = 0, dps = 0, source = null }) {
  if (!target.alive || !target.statuses) return;
  if ((name === "stun" || name === "root") && (target.unstoppable || castUnstoppable(target))) return; // 不可阻擋：免疫控場（規格：首領、榆槌、小頭目；敵人放「不會被打斷的招式」時也是，enemies/common.js startAction）
  if (source && source.team !== target.team && cameraProtected(world, target)) return; // 首領推鏡拉走鏡頭：敵方控場也擋（src/sim/cutscene.js）
  if (target.tenacity && TENACITY_STATUSES.has(name)) { duration /= 1 + target.tenacity / 100; if (name === "slow") amount *= Math.max(0, 1 - target.tenacity / 100); } // 韌性（清醒夢「無害低語」；規格：控場計時 ×(1+韌性/100) 倍速、緩速強度 ×(1−韌性/100)）
  const until = world.tick + ticks(duration);
  const current = target.statuses[name];
  if (current) {
    current.until = Math.max(current.until, until);
    current.amount = Math.max(current.amount, amount);
    current.dps = Math.max(current.dps, dps);
  } else {
    target.statuses[name] = { until, amount, dps, sourceId: source?.id ?? 0, nextTick: world.tick + ticks(0.5) };
    emit(world, "status", { targetId: target.id, status: name, on: true });
  }
  if (name === "stun" && target.type === "enemy") target.interrupt?.(world, target);
}

/**
 * 施加元素層數（規格）：寒冷／光／暗每次命中 +1；火焰第一層必加，之後擲骰 < proc 才加（失敗只刷新計時）。
 */
export function applyElement(world, target, element, proc = 1, source = null) {
  const spec = ELEMENTS[element];
  if (!spec || !target.alive || !target.statuses) return;
  const key = `el_${element}`;
  const cur = target.statuses[key];
  const resist = element !== "fire" ? (target.elementDecayMult ?? 1) : 1; // 星座「澄心之星」：寒冷／光／暗的持續時間 ×(1−v)（每次刷新都算，規格 decayTime *= 0.45）
  const until = world.tick + ticks(spec.decay * resist * (element === "fire" && target.type === "hero" ? 0.7 : 1) * (world.limbo ? limboElementDecay(world) : 1)); // ×靈薄獄深度 4
  if (!cur) {
    target.statuses[key] = { until, stacks: 1, sourceId: source?.id ?? 0, nextTick: world.tick + ticks(0.25), element };
    emit(world, "status", { targetId: target.id, status: key, on: true, stacks: 1 });
    return;
  }
  cur.until = until;
  if (element === "fire" && nextFloat(world.rng) >= proc) return;
  if (cur.stacks < spec.max) cur.stacks++;
}

export const elementStacks = (target, element) => target.statuses?.[`el_${element}`]?.stacks ?? 0;

export function hasStatus(target, name) {
  return !!target.statuses?.[name];
}

/** 移速倍率：寒冷（規格 −35%，英雄 ×0.6、首領 ×0.35 的效果強度）、緩速。 */
export function slowFactor(target) {
  let k = 1;
  if (target.statuses?.el_cold && !target.coldSlowImmune) { // coldSlowImmune：星座「寒中自在」（規格 StopAllBasicEffects）
    const strength = target.type === "hero" ? 0.6 : target.boss ? 0.35 : 1;
    k *= 1 - 0.35 * strength;
  }
  if (target.statuses?.slow) k *= 1 - (target.statuses.slow.amount || 0.3);
  if (target.statuses?.chill) k *= 1 - (target.statuses.chill.amount || 0.4);
  if (target.statuses?.root) k = 0;
  return k;
}

export function updateStatuses(world) {
  pushFocus(world, null); // 迴圈裡每個實體用 focusOn 對準焦點
  for (const e of world.entities) {
    if (!e.alive) continue;
    if (e.statuses) focusOn(world, e); // 焦點英雄＝帶著狀態的英雄（敵人身上的＝牠的目標；傷害歸屬另外由 combat.js 看來源）
    if (e.shields?.length) e.shields = e.shields.filter((s) => s.until > world.tick);
    if (!e.statuses) continue;
    for (const [name, s] of Object.entries(e.statuses)) {
      // 火焰：每 0.25 秒 3.5 × 生命倍率 × (1+(層數−1)·0.3)（對英雄 ×0.25、首領 ×0.2）；建立時第一跳為 0
      if (name === "el_fire" && world.tick >= s.nextTick) {
        s.nextTick = world.tick + ticks(0.25);
        if (s.ticked) {
          const source = world.entities.find((x) => x.id === s.sourceId) ?? null;
          let dmg = 3.5 * (e.hpScale ?? 1) * (1 + (s.stacks - 1) * 0.3) * (1 + (source?.fireAmp ?? 0));
          if (e.type === "hero") dmg *= 0.25;
          if (e.boss) dmg *= 0.2;
          dealDamage(world, { source, target: e, base: dmg, type: "magic", tags: { proc: true, skill: "burn", dot: true, statusTick: true }, procs: false, quiet: true }); // statusTick：身上狀態的跳傷害，不給受擊無敵（combat.js）
          if (!e.alive) break;
        }
        s.ticked = true;
      }
      // 流血（緋痕）：每段固定傷害
      if (name === "bleed" && world.tick >= s.nextTick && s.ticksLeft > 0) {
        s.nextTick = world.tick + ticks(s.gap);
        s.ticksLeft--;
        const source = world.entities.find((x) => x.id === s.sourceId) ?? null;
        dealDamage(world, { source, target: e, base: s.perTick, type: "magic", tags: { proc: true, skill: s.skillTag ?? "bleed", dot: true, statusTick: true }, procs: false });
        if (!e.alive) break;
      }
      if (world.tick >= s.until) {
        delete e.statuses[name];
        emit(world, "status", { targetId: e.id, status: name, on: false });
      }
    }
  }
  popFocus(world);
}
