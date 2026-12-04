// 不可碰撞（規格 UncollidableEffect；迴避、衝刺類位移用）。跟「無敵」（invulnUntil）是兩件事：
//   規格的不可碰撞只讓這個實體「不會被碰撞查詢選到」——敵人的範圍／近戰判定（DewCollider.GetEntities、DewPhysics.Overlap*）、
//   投射物（Projectile.cs 的 !hasUncollidable）、熔岩地都跳過它；身上已有狀態的跳傷害（燃燒、流血、毒…）照樣會吃到。
//   規格明寫「不能把 Uncollidable 改成一般 Invulnerable」（portable/MOVEMENT_SYSTEM.md）；使用者 2026-12-04：迴避改成跟規格一樣。
//   不可碰撞是獨立計時的效果：取消位移不會把它刪掉。設了 includeUncollidable 的五個敵人招式都只用在「選目標／瞄準」，不是傷害判定，所以傷害一律跳過。
// 本作做法：hero.uncollidableUntil（tick）。傷害結算（combat.js）擋下「敵方來的、不是身上狀態跳傷害」的命中；
//   自己算碰撞的地方（投射物、抓取、首領的自訂判定）用 passesThrough 讓迴避中的英雄穿過去。
// 呼叫者：combat.js、projectiles.js、迴避／位移技能（dodge_dash.js、heroes_more_b_util.js startDodge、hero_rivetshade.js、lunge.js、common_skills.js…）、
//   各敵人自訂判定（miniboss_effects.js、mirage_skin.js、zone_* …）。

/**
 * 給 durationTicks 個 tick 的不可碰撞（跟現有的取較長者）。dodge：這段是迴避給的（被擋下的攻擊算「閃過」，觸發 onEvade）；
 * 不是迴避給的（衝刺類技能）就把「閃過」的旗標清掉（跟技能給無敵時清掉 dodgeInvuln 同一個規則）。
 */
export function grantUncollidable(world, entity, durationTicks, { dodge = false } = {}) {
  entity.uncollidableUntil = Math.max(entity.uncollidableUntil ?? 0, world.tick + Math.max(1, Math.round(durationTicks)));
  entity.dodgeInvuln = dodge;
}

/** 現在是不是不可碰撞。 */
export const isUncollidable = (world, e) => (e?.uncollidableUntil ?? 0) > world.tick;

/** 自己算碰撞的敵方攻擊要不要跳過這個目標：無敵中或不可碰撞中（迴避穿過去）。 */
export const passesThrough = (world, e) => e.invulnUntil > world.tick || isUncollidable(world, e);

/**
 * 這一下傷害會不會因為不可碰撞而沒打到（combat.js 呼叫）：目標是英雄、不可碰撞中，而且這一下是「碰撞判定」來的——
 * 不是身上狀態的跳傷害（statusTick）、不是自己付出的代價（self）、不是無視免疫的效果（ignoreImmunity），來源也不是自己這一隊。
 */
export function missesUncollidable(world, target, hit) {
  if (target.type !== "hero" || !isUncollidable(world, target)) return false;
  const tags = hit.tags ?? {};
  if (tags.statusTick || tags.self || tags.ignoreImmunity) return false;
  return !(hit.source && hit.source.team === target.team);
}
