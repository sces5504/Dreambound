// 特殊首領共用工具（樞光庭三誓斷界者、晝蝕雙相者、暮顎吞誓者…都用）：傷害包、預警判定、敵方時鐘計時、共享命中冷卻、
// 位移（有緩動）、充能、可移動的預警、清理暫態（相位轉換／死亡時）、自適應傷害（規格 Adaptation 的出傷 flat）。
// 呼叫者：src/sim/batches/zone_special_*.js。規則見 docs/ZONE_PACK_GUIDE.md，交接見 docs/zones/special.md。

import { emit, ticks, moveEntity, enemiesOf } from "../world.js";
import { angleTo, dist, wrapAngle } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { spawnArea, shapeHits, cancelAreasFrom, cancelArea } from "../areas.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { enemyDamage, ready, setCooldown, cdTicks } from "../enemies/common.js";
import { isWalkable, nearestOpen } from "../room_grid.js";

export const DEG = Math.PI / 180;
export const easeOutQuad = (t) => 1 - (1 - t) ** 2;
export const easeOutQuart = (t) => 1 - (1 - t) ** 4;
export const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const linear = (t) => t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1);

/** 規格 Random.value（0..1）。 */
export const roll = (world) => nextFloat(world.rng);
/** 規格 Random.Range(a, b)（浮點）。 */
export const rollRange = (world, a, b) => a + nextFloat(world.rng) * (b - a);
/** 規格 Random.insideUnitCircle × r（均勻落在圓內）。 */
export function insideCircle(world, r) {
  const a = nextFloat(world.rng) * Math.PI * 2, k = Math.sqrt(nextFloat(world.rng)) * r;
  return { x: Math.cos(a) * k, y: Math.sin(a) * k };
}

/** 房間的競技場中心（房間資料 params.arena.center；沒寫就用房間中心）。 */
export function arenaOf(world) {
  const def = world.content.get(world.roomId);
  const a = def?.params?.arena ?? {};
  return { x: a.center?.x ?? world.room.w / 2, y: a.center?.y ?? world.room.h / 2, radius: a.radius ?? Math.min(world.room.w, world.room.h) / 2 - 2 };
}

/** 夾在房間可走範圍內（原版房間 room.grid：落在牆或虛空裡就改成最近的可走格；矩形房照舊）。 */
export const inRoom = (world, x, y, m = 1.2) => {
  const p = { x: clamp(x, m, world.room.w - m), y: clamp(y, m, world.room.h - m) };
  const g = world.room.grid;
  return g && !isWalkable(g, p.x, p.y) ? nearestOpen(g, p.x, p.y) ?? p : p;
};
/** 規格 arena.GetRandomPathablePosition：競技場半徑內的隨機點（本作：均勻落在圓內、夾在房間裡）。 */
export function randomArenaPoint(world, margin = 1.5) {
  const a = arenaOf(world), o = insideCircle(world, a.radius - margin);
  return inRoom(world, a.x + o.x, a.y + o.y);
}
/** 規格 NavMeshPathStatus.PathComplete 的近似：點在房間內、不在障礙裡。 */
export function pathable(world, x, y, r = 0.4) {
  if (x < r || y < r || x > world.room.w - r || y > world.room.h - r) return false;
  if (world.room.grid && !isWalkable(world.room.grid, x, y)) return false; // 原版房間：可走格（導航網格已扣掉角色半徑）
  for (const c of world.room.circleObstacles) if (dist(x, y, c.x, c.y) < c.r + r) return false;
  for (const o of world.room.rectObstacles) if (x > o.x - r && x < o.x + o.w + r && y > o.y - r && y < o.y + o.h + r) return false;
  return true;
}

/** 傷害包：係數 × AD／AP。AD 招式算物理、AP 招式算魔法（規格 Default／Physical 來源與 Magic 來源）。 */
export const pack = (e, coef, stat = "ad", element = null) => ({ damage: enemyDamage(e, coef, stat), type: stat === "ad" ? "physical" : "magic", element });

/**
 * 一般預警判定（包一層 spawnArea）：o = { shape, delay, coef, stat, element, style, knockback:{dist,time,fromCaster}, knockup, stun, tag, follow, hitstop, onHit, onResolve }
 * fromCaster：擊退方向從施放者算（規格 origin=Caster），否則從判定中心算（origin=Instance）。
 */
export function strike(world, e, o) {
  const p = pack(e, o.coef ?? 0, o.stat ?? "ad", o.element ?? null);
  const kb = o.knockback ? { dist: o.knockback.dist, time: o.knockback.time ?? 0.25 } : null;
  return spawnArea(world, {
    source: e, shape: o.shape, delay: Math.max(0, o.delay ?? 0), ...p, style: o.style ?? "boss", tags: { skill: o.tag ?? "specialBoss", unblockable: !!o.unblockable },
    knockback: kb, knockup: o.knockup ?? 0, hitstop: o.hitstop ?? 0.04, follow: !!o.follow, warn: o.warn,
    onHit: (w, t, r) => {
      if (kb && o.knockback.fromCaster && t.knock) t.knock.dir = angleTo(e.x, e.y, t.x, t.y);
      if (o.stun) applyStatus(w, t, "stun", { duration: o.stun, source: e });
      o.onHit?.(w, t, r);
    },
    onResolve: o.onResolve,
  });
}

/** 純預警（不造成傷害，到時間收起）：給「傷害由別處判定」的招式畫出範圍。可以之後改 area.shape 的位置／方向（預警會跟著畫）。 */
export function warnArea(world, e, shape, seconds, style = "boss", { lasting = false } = {}) {
  return spawnArea(world, { source: e, team: e?.team ?? "enemy", shape, delay: Math.max(0.05, seconds), damage: 0, visualOnly: true, style, lasting }); // lasting：持續範圍（畫面只標範圍，見 areas.js）
}

/**
 * 用敵方時鐘延遲執行（見切慢動作時跟敵人的預警一起變慢；出手者死掉就不執行）。
 * 作法：一個看不到、打不到人的判定區，到時間時呼叫 fn。
 */
export function afterEnemy(world, e, seconds, fn) {
  return spawnArea(world, {
    source: e, shape: { kind: "circle", x: -999, y: -999, r: 0 }, delay: Math.max(0.001, seconds), damage: 0, warn: false, style: "aim",
    onResolve: (w) => { if (!e || e.alive) fn(w); },
  });
}

/**
 * 多個範圍共用一次命中（規格 duplicateCheck=CooldownSharedByInstanceType）：shapes 全部畫預警，到時間時目標只要在任一範圍內就吃一次；
 * 同一個 key 的命中在 cd 秒內不重複（例：躍刃震陣五道扇、巡空落擊的重疊落點）。
 */
export function sharedStrike(world, e, shapes, delay, o) {
  const style = o.style ?? "boss";
  const warns = shapes.map((s) => warnArea(world, e, s, delay, style));
  afterEnemy(world, e, delay, (w) => {
    for (const s of shapes) emit(w, "area.hit", { areaId: 0, shape: s, style, team: e.team, tag: o.tag ?? "specialBoss" });
    const book = (e.ai.shared ??= {});
    const stamp = (book[o.key] ??= {});
    for (const t of enemiesOf(w, e.team)) {
      if (!shapes.some((s) => shapeHits(s, t.x, t.y, t.r))) continue;
      if (o.cd && (stamp[t.id] ?? -Infinity) > w.enemyClock - ticks(o.cd)) continue;
      stamp[t.id] = w.enemyClock;
      const s = shapes.find((sh) => shapeHits(sh, t.x, t.y, t.r));
      const p = pack(e, o.coef, o.stat ?? "ad", o.element ?? null);
      const r = dealDamage(w, { source: e, target: t, base: p.damage, type: p.type, element: p.element, tags: { skill: o.tag ?? "specialBoss" }, origin: { x: s.x, y: s.y }, knockback: o.knockback ? { dist: o.knockback.dist, time: o.knockback.time ?? 0.25 } : null, knockup: o.knockup ?? 0, hitstop: o.hitstop ?? 0.04 });
      if (r) o.onHit?.(w, t, r);
    }
    void warns;
  });
}

/** 讓實體在 seconds 秒內依緩動移到 (tx, ty)（用 onTick 驅動，撞牆會停住）。回傳 startAction 用的階段。 */
export function movePhase(name, seconds, getDest, ease = easeOutQuad, opts = {}) {
  return {
    name, seconds,
    onStart: (w, self, a) => {
      const d = typeof getDest === "function" ? getDest(w, self, a) : getDest;
      a.data.mv = { sx: self.x, sy: self.y, tx: d.x, ty: d.y };
      if (opts.phasing) self.phasing = true;
      if (opts.jump) self.jumpHeight = 0;
      self.dir = angleTo(self.x, self.y, d.x, d.y);
      opts.onStart?.(w, self, a);
    },
    onTick: (w, self, a) => {
      const m = a.data.mv, k = ease(Math.min(1, a.t / seconds));
      moveEntity(w, self, m.sx + (m.tx - m.sx) * k - self.x, m.sy + (m.ty - m.sy) * k - self.y);
      if (opts.jump) self.jumpHeight = Math.sin(Math.min(1, a.t / seconds) * Math.PI) * opts.jump;
    },
    onEnd: (w, self, a) => {
      if (opts.phasing) self.phasing = false;
      if (opts.jump) self.jumpHeight = 0;
      opts.onEnd?.(w, self, a);
    },
  };
}

/** 把目標（英雄）在 seconds 秒內移到 (x, y)（擊退通道，線性）；force：連不可阻擋也移（規格「可越地形、不被 CC 取消」的強制位移）。 */
export function displace(world, target, x, y, seconds, { force = false } = {}) {
  if (!target.alive || (target.unstoppable && !force)) return false;
  const d = dist(target.x, target.y, x, y);
  if (d < 0.05) return true;
  target.knock = { dir: angleTo(target.x, target.y, x, y), remaining: d, speed: d / Math.max(0.05, seconds) };
  return true;
}

/** 充能（規格 maxCharges）：沒有充能資料時等同一般冷卻。 */
export function chargeReady(world, e, move) {
  const c = e.charges[move];
  if (!c) return ready(world, e, move);
  refill(world, e, move);
  return c.count > 0;
}
export function useCharge(world, e, move, cooldown) {
  const c = e.charges[move];
  if (!c) return setCooldown(world, e, move, cooldown);
  refill(world, e, move);
  if (c.count === c.max) c.next = world.enemyClock + cdTicks(e, cooldown);
  c.count--;
  c.cooldown = cooldown;
}
function refill(world, e, move) {
  const c = e.charges[move];
  while (c.count < c.max && world.enemyClock >= c.next) { c.count = Math.min(c.max, c.count + (c.added ?? 1)); c.next += cdTicks(e, c.cooldown); } // added：規格 addedCharges（預設 1）
}
/** 設定充能上限（規格 PhaseSwitcher：Adapt／Rage 的斷步 maxCharges=2、addedCharges=2）。 */
export function setCharges(world, e, move, max, cooldown) {
  e.charges[move] = { max, count: max, next: world.enemyClock + cdTicks(e, cooldown), cooldown };
}
/** 重設冷卻（規格 ResetCooldown）。 */
export const resetCooldown = (e, move) => { e.cooldowns[move] = 0; if (e.charges[move]) e.charges[move].count = e.charges[move].max; };

/** 護盾總量。 */
export const shieldOf = (e) => (e.shields ?? []).reduce((s, x) => s + x.amount, 0);

/** 隱身／不可選取／無碰撞（規格 Disappear：Untargetable、Invulnerable、Uncollidable、Invisible）。 */
export function setVanished(e, on) {
  e.hidden = on;
  e.hittable = !on;
  e.phasing = on;
}

/**
 * 暫態清理（相位轉換、死亡、大招被打斷時）：停動作、收預警、現形、可打、可碰撞、落地。
 * keepAreas：保留已放出的判定（規格：子判定不一定跟著父招消失）。
 */
export function clearTransient(world, e, { keepAreas = false } = {}) {
  e.action = null;
  if (!keepAreas) cancelAreasFrom(world, e.id);
  setVanished(e, false);
  e.jumpHeight = 0;
  e.moving = false;
  if (e.ai.movers) e.ai.movers.length = 0;
}

/** 可移動的預警／判定：每 tick 由首領的 preUpdate 呼叫 stepMovers 推進（追跡星落、瞄準線）。 */
export function addMover(e, mover) { (e.ai.movers ??= []).push(mover); return mover; }
export function stepMovers(world, e, dt) {
  const list = e.ai.movers;
  if (!list?.length) return;
  for (const m of list.slice()) {
    if (m.area && !m.area.alive) { list.splice(list.indexOf(m), 1); continue; }
    m.step(world, dt);
  }
}

/** 取消一個判定（包一層，避免呼叫端 import areas.js）。 */
export const cancel = (world, area) => area && cancelArea(world, area);

// （自適應傷害原本的共用 installAdaptive 已移除：三誓斷界者改在 zone_special_primus_phase.js 用首領的 globalHitMods，在護甲前加值；晝蝕雙相者有自己的。）

/** 在預警與命中事件之外，額外打一下「大招字卡」（event_fx 的 boss.ultimate 讀 locale fx.ult.<kind>）。 */
export const banner = (world, kind) => emit(world, "boss.ultimate", { kind });

/** 角度差（弧度，−π..π）。 */
export const angleDiff = (a, b) => wrapAngle(a - b);
