// 單次致命傷害保護（規格 Se_HeroOneShotProtection；portable/hero_hit_protection_reference.mjs；使用者 2026-12-03 要求實作）。
// 生命 > 80% 時一直把「保護窗」往後推 0.7 秒（預製值 protectionDuration 0.7）；保護窗裡任何一下把生命打到 ≤ 15% → 生命設成 15%，
// 這個房間用掉（換房才再有）。保護窗用到的那一下之後窗口還在（規格只看到期時間）：從 80% 以上 0.7 秒內被連打也不會死。
// 關掉：詛咒「碎身」「易碎」、精華「盾心」（規格 DisableProtection；本作在建英雄時算 hero.oneShotOff，卸下／解除後重建就回來）。
// 規格 IgnoreDamageImmunity 的傷害（心錨錨鍊斷裂）不受保護：hit.tags.ignoreImmunity。
// 呼叫者：src/sim/world.js（每 tick refreshOneShot）、src/sim/combat.js（扣血後 applyOneShot）；hero.oneShot 在 rebuildHero 時保留（hero.js）。
import { emit, ticks } from "./world.js";

export const ONE_SHOT = { activeHpRatio: 0.8, duration: 0.7, floor: 0.15 };

const stateOf = (hero) => (hero.oneShot ??= { eligible: true, expires: -1 });

/** 每 tick：還沒用掉、沒被關掉、生命 > 80% → 保護窗延到 0.7 秒後。 */
export function refreshOneShot(world, hero) {
  if (hero.type !== "hero" || !hero.alive) return;
  const s = stateOf(hero);
  if (!s.eligible || (hero.oneShotOff ?? 0) > 0 || !(hero.hp / Math.max(1, hero.maxHp) > ONE_SHOT.activeHpRatio)) return;
  s.expires = world.tick + ticks(ONE_SHOT.duration);
}

/** combat.js 扣完血之後：保護窗裡被打到 ≤ 15% → 生命＝15%、這個房間用掉。回傳 true＝救了。 */
export function applyOneShot(world, target, hit) {
  if (target.type !== "hero" || !target.oneShot || hit.tags?.ignoreImmunity) return false;
  const s = target.oneShot, floor = target.maxHp * ONE_SHOT.floor;
  if (world.tick > s.expires || !(target.hp <= floor)) return false;
  const wasEligible = s.eligible;
  target.hp = Math.min(target.maxHp, Math.max(0, floor));
  s.eligible = false;
  if (wasEligible) emit(world, "hero.oneShotSave", { heroId: target.id, x: target.x, y: target.y });
  return true;
}
