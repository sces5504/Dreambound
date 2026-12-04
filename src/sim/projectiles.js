// 投射物：直線飛行（可加速）、可追蹤、撞牆消散、命中後消失（或穿透）。
// 建立時發 projectile.spawn，結束時發 projectile.end；顯示層用實體位置畫彈心與拖尾。

import { passesThrough } from "./uncollidable.js";
import { addEntity, emit, victimsOf, solidRects } from "./world.js";
import { focusOn, pushFocus, popFocus, matesOf } from "./heroes.js";
import { circleRectPush, dist2, angleTo, turnToward } from "./geometry.js";
import { dealDamage } from "./combat.js";
import { isSolidForShots } from "./room_grid.js";

/**
 * @param {object} o { source, team, x, y, dir, speed, maxSpeed, accel, r, maxDist, damage, type, tags,
 *                     homingId, turnRate, pierce, passWalls, onHit, onHitRaw, onEnd, style, knockback, hitstop,
 *                     onAllyHit（多人：英雄的投射物碰到隊友時呼叫一次 fn(world, 隊友)，不擋投射物；伊芮銅芒、淨泡的「命中友方時治療」）}
 *   onEnd(world, p, reason)：投射物結束時呼叫（reason：range 飛完、wall 撞牆、hit 命中消失），例：聚式光彈打空後在終點找下一個目標。
 */
export function spawnProjectile(world, o) {
  const p = addEntity(world, {
    type: "projectile",
    team: o.team ?? o.source?.team ?? "enemy",
    sourceId: o.source?.id ?? 0,
    x: o.x, y: o.y, dir: o.dir,
    speed: o.speed, maxSpeed: o.maxSpeed ?? o.speed, accel: o.accel ?? 0, minSpeed: o.minSpeed ?? 0, // accel 可為負（減速，停在 minSpeed）
    r: o.r ?? 0.3, maxDist: o.maxDist ?? 20, traveled: 0,
    damage: o.damage ?? 0, dmgType: o.type ?? "physical", tags: o.tags ?? {},
    homingId: o.homingId ?? 0, turnRate: o.turnRate ?? 0,
    pierce: !!o.pierce, passWalls: !!o.passWalls, hitIds: [],
    onHit: o.onHit ?? null, onHitRaw: o.onHitRaw ?? null, onEnd: o.onEnd ?? null, onAllyHit: o.onAllyHit ?? null, style: o.style ?? "spit", element: o.element ?? null,
    knockback: o.knockback ?? null, hitstop: o.hitstop ?? 0, canCrit: !!o.canCrit,
  });
  emit(world, "projectile.spawn", { projId: p.id, style: p.style, x: p.x, y: p.y, dir: p.dir, team: p.team });
  return p;
}

/** 這一步走過的線段到目標中心的最短距離²（p.sweep：又快又細的投射物一步會跨過目標，例如星座「收割一槍」縮小的定星射）。 */
function sweptDist2(p, step, t) {
  const dx = Math.cos(p.dir) * step, dy = Math.sin(p.dir) * step, ax = p.x - dx, ay = p.y - dy;
  const k = Math.max(0, Math.min(1, ((t.x - ax) * dx + (t.y - ay) * dy) / (step * step || 1)));
  return dist2(ax + dx * k, ay + dy * k, t.x, t.y);
}

function endProjectile(world, p, reason) {
  p.alive = false;
  emit(world, "projectile.end", { projId: p.id, style: p.style, x: p.x, y: p.y, reason, team: p.team });
  p.onEnd?.(world, p, reason);
}

function hitsWall(world, p) {
  if (world.room.grid && isSolidForShots(world.room.grid, p.x, p.y)) return true; // 原版房間：飛進深處的牆、關上的房門
  for (const rect of solidRects(world)) if (circleRectPush(p.x, p.y, p.r, rect)) return true;
  for (const c of world.room.circleObstacles) if (dist2(p.x, p.y, c.x, c.y) < (p.r + c.r) ** 2) return true;
  return false;
}

export function updateProjectiles(world, heroDt, enemyDt) {
  pushFocus(world, null); // 迴圈裡每個實體用 focusOn 對準焦點
  for (const p of world.entities) {
    if (p.type !== "projectile" || !p.alive) continue;
    const dt = p.team === "hero" ? heroDt : enemyDt;
    if (dt <= 0) continue;
    focusOn(world, p); // 焦點英雄＝發射它的英雄（敵人的投射物＝發射當下的目標）
    if (p.homingId) {
      const target = world.entities.find((e) => e.id === p.homingId && e.alive);
      if (target) p.dir = turnToward(p.dir, angleTo(p.x, p.y, target.x, target.y), p.turnRate * dt);
    }
    p.speed = Math.max(p.minSpeed ?? 0, Math.min(p.maxSpeed, p.speed + p.accel * dt));
    const step = p.speed * dt;
    p.x += Math.cos(p.dir) * step;
    p.y += Math.sin(p.dir) * step;
    p.traveled += step;
    if (p.traveled >= p.maxDist) { endProjectile(world, p, "range"); continue; }
    if (!p.passWalls && hitsWall(world, p)) { endProjectile(world, p, "wall"); continue; }
    for (const target of victimsOf(world, p.team, p.sourceId)) { // 清醒夢「至暗衝動」：怪物的投射物也打其他怪物（world.js victimsOf）
      if (p.hitIds.includes(target.id)) continue;
      if ((p.sweep ? sweptDist2(p, step, target) : dist2(p.x, p.y, target.x, target.y)) > (p.r + target.r) ** 2) continue;
      p.hitIds.push(target.id);
      // 自訂命中（技能自己算傷害，例如穿透上限）：回傳 false 表示不算命中
      if (p.onHitRaw) { if (p.onHitRaw(world, target) === false) continue; if (!p.pierce) { endProjectile(world, p, "hit"); break; } continue; }
      const source = world.entities.find((e) => e.id === p.sourceId) ?? null;
      const result = dealDamage(world, {
        source, target, base: p.damage, type: p.dmgType, tags: p.tags, dir: p.dir,
        origin: { x: p.x, y: p.y }, knockback: p.knockback, hitstop: p.hitstop, canCrit: p.canCrit, element: p.element,
        procs: !p.tags.proc,
      });
      if (result && p.onHit) p.onHit(world, target, result);
      if (!result && passesThrough(world, target)) continue; // 穿過迴避（不可碰撞）／無敵中的目標
      // 被格擋時投射物消失
      if (!p.pierce) { endProjectile(world, p, "hit"); break; }
    }
    // 多人：碰到隊友（每位一次；不算命中、不擋投射物）
    if (p.alive && p.onAllyHit && world.heroes.length > 1) for (const mate of matesOf(world, world.heroes.find((h) => h.id === p.sourceId) ?? world.hero)) {
      if (mate.team !== p.team || p.hitIds.includes(mate.id) || dist2(p.x, p.y, mate.x, mate.y) > (p.r + mate.r) ** 2) continue;
      p.hitIds.push(mate.id);
      p.onAllyHit(world, mate);
    }
  }
  popFocus(world);
}
