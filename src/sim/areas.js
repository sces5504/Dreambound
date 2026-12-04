// 「區域判定」：先預警、到時間才命中的地面區域（圓、矩形、扇形）。
// 敵人的近戰、首領的落點／直線、英雄的爆裂都用它。建立時發 telegraph 事件，
// 顯示層據此畫出「形狀＋倒數填滿」，玩家才能判讀危險。

import { addEntity, emit, ticks, victimsOf } from "./world.js";
import { focusOn, pushFocus, popFocus } from "./heroes.js";
import { arcHitsCircle, circleHitsCircle, ellipseHitsCircle, rectHitsCircle } from "./geometry.js";
import { dealDamage } from "./combat.js";

/** 預警用哪個時鐘：敵方用 enemyClock（打擊停頓時不走），我方用 world.tick。 */
export const clockNow = (world, clock) => (clock === "enemy" ? world.enemyClock : world.tick);

/** 形狀是否碰到目標圓。shape: {kind:'circle',x,y,r} | {kind:'rect',x,y,dir,offset,length,width} | {kind:'arc',x,y,r,dir,halfArc} | {kind:'ellipse',x,y,r,rx,ry} */
export function shapeHits(shape, tx, ty, tr) {
  switch (shape.kind) {
    case "circle": return circleHitsCircle(shape.x, shape.y, shape.r, tx, ty, tr);
    case "rect": return rectHitsCircle(shape.x, shape.y, shape.dir, shape.offset ?? 0, shape.length, shape.width, tx, ty, tr);
    case "arc": return arcHitsCircle(shape.x, shape.y, shape.r, shape.dir, shape.halfArc, tx, ty, tr);
    case "ellipse": return ellipseHitsCircle(shape.x, shape.y, shape.rx ?? shape.r, shape.ry ?? shape.r, tx, ty, tr); // r＝rx（畫面與其他讀 r 的地方照用）
    default: return false;
  }
}

/**
 * 建立延遲命中區域。
 * @param {object} o { source, team, shape, delay(秒), damage, type, tags, knockback, hitstop, onHit, follow, style, warn }
 *   follow：跟著出手者移動（例如敵人揮擊時位置）
 *   style：給顯示層的外觀提示（"danger" 紅、"heavy" 橘、"boss" 金紅、"hero" 青白）
 *   warn：是否顯示預警（英雄自己的招式不顯示預警）
 */
export function spawnArea(world, o) {
  const delayTicks = o.delay > 0 ? ticks(o.delay) : 0;
  const team = o.team ?? o.source?.team ?? "enemy";
  const clock = team === "enemy" ? "enemy" : "world";
  const area = addEntity(world, {
    type: "area",
    team,
    clock,
    sourceId: o.source?.id ?? 0,
    shape: { ...o.shape },
    hitTick: clockNow(world, clock) + delayTicks,
    damage: o.damage ?? 0,
    dmgType: o.type ?? "physical",
    element: o.element ?? null, // 元素（dark／light／fire…；黑雨修飾器與元素層數用）
    tags: o.tags ?? {},
    knockback: o.knockback ?? null,
    knockup: o.knockup ?? 0,
    hitstop: o.hitstop ?? 0,
    canCrit: !!o.canCrit,
    onHit: o.onHit ?? null,
    onResolve: o.onResolve ?? null,
    follow: !!o.follow,
    visualOnly: !!o.visualOnly,
    style: o.style ?? "danger",
    x: o.shape.x, y: o.shape.y,
  });
  if (o.warn !== false && delayTicks > 0) {
    emit(world, "telegraph", {
      areaId: area.id, sourceId: area.sourceId, shape: area.shape, style: area.style, team, element: area.element,
      clock, startTick: clockNow(world, clock), hitTick: area.hitTick, ...(o.lasting ? { zone: true } : {}), // lasting：持續中的危險範圍（畫面不填滿、不閃白、到期不播命中）
    });
  }
  if (delayTicks === 0) resolveArea(world, area);
  return area;
}

/** 取消（出手者被打斷或死亡）。 */
export function cancelArea(world, area) {
  if (!area.alive) return;
  area.alive = false;
  area.cancelled = true; // 「被取消」跟「時間到自己結束」分得出來（例：幽渦術者的光道被打斷收掉 → 光束跟著停）
  emit(world, "telegraph.cancel", { areaId: area.id });
}

export function cancelAreasFrom(world, sourceId) {
  for (const e of world.entities) if (e.type === "area" && e.alive && e.sourceId === sourceId) cancelArea(world, e);
}

function resolveArea(world, area) {
  const source = world.entities.find((e) => e.id === area.sourceId) ?? null;
  // 敵人死了，它還沒落下的攻擊一起取消（公平）
  if (area.team === "enemy" && area.sourceId && (!source || !source.alive)) {
    cancelArea(world, area);
    return;
  }
  area.alive = false;
  if (area.visualOnly) {
    // 只是預警（例如衝鋒路線），傷害由出手者自己判定；通知顯示層收起預警
    emit(world, "telegraph.cancel", { areaId: area.id, expired: true });
    return;
  }
  emit(world, "area.hit", { areaId: area.id, shape: area.shape, style: area.style, team: area.team, tag: area.tags.skill ?? "", element: area.element }); // element：顯示層配色
  const victims = victimsOf(world, area.team, area.sourceId).filter((t) => shapeHits(area.shape, t.x, t.y, t.r));
  for (const target of victims) {
    const result = dealDamage(world, {
      source, target, base: area.damage, type: area.dmgType, element: area.element, tags: area.tags, canCrit: area.canCrit,
      knockback: area.knockback, knockup: area.knockup, hitstop: area.hitstop,
      origin: { x: area.shape.x, y: area.shape.y },
      procs: area.tags.procs ?? !area.tags.proc,
    });
    if (result && area.onHit) area.onHit(world, target, result);
  }
  area.onResolve?.(world, victims);
}

export function updateAreas(world) {
  pushFocus(world, null); // 迴圈裡每個實體用 focusOn 對準焦點
  for (const area of world.entities) {
    if (area.type !== "area" || !area.alive) continue;
    focusOn(world, area); // 焦點英雄＝放出它的英雄（敵人的範圍＝放出當下的目標）
    if (area.follow) {
      const src = world.entities.find((e) => e.id === area.sourceId);
      if (!src || !src.alive) { cancelArea(world, area); continue; }
      area.shape.x = src.x; area.shape.y = src.y;
    }
    if (clockNow(world, area.clock) >= area.hitTick) resolveArea(world, area);
  }
  popFocus(world);
}
