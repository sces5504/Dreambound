// 風桅群島敵人共用的小工具（只給 zone_sky*.js 用）：
//   敵人自己的計時器（跟著敵方時鐘走、演出中暫停、被打斷可一起取消）、規格的充能制冷卻（maxCharges／addedCharges／minimumDelay）、
//   Unity AnimationCurve 的 Hermite 取值、聯集範圍的一次性命中（規格多邊形以多個圓／矩形／扇形近似，同一目標只算一次）、
//   房間內找落點（貼地／導航校正的近似）、隱身瞬移、直線位移階段。
// 呼叫者：src/sim/batches/zone_sky_enemies.js、zone_sky_boss.js、zone_sky_boss_hard.js。

import { emit, ticks, moveEntity } from "../world.js";
import { moveCdTicks } from "../enemies/common.js"; // 難度的敵人技能急速＋小頭目的技能急速（普攻除外）
import { angleTo, dist } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { spawnArea, shapeHits } from "../areas.js";
import { dealDamage } from "../combat.js";
import { hitHeroes } from "../heroes.js";
import { clampRoom } from "../enemies/ink_enemies.js";

export const DEG = Math.PI / 180;
export const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
export const center = (world) => ({ x: world.room.w / 2, y: world.room.h / 2 }); // 規格 Sky_BossRoomCenter：本作用房間中心

// ---------------------------------------------------------------- 初始化與計時器

/** 第一次更新時呼叫：計時器、被打斷時的清理。回傳 e.ai。 */
export function kitInit(world, e) {
  const ai = e.ai;
  if (ai.kit) return ai;
  ai.kit = true;
  ai.timers = [];
  ai.cfg = {};
  ai.ch = {};
  const base = e.interrupt;
  // 被暈眩打斷：取消預警（common.js）＋取消綁在招式上的計時器、恢復顯示
  e.interrupt = (w, self) => { cancelBound(self); self.hidden = false; self.phasing = false; self.jumpHeight = 0; base?.(w, self); };
  return ai;
}

/** 取消「綁在招式上」的計時器（被打斷、轉相）。 */
export function cancelBound(e) { if (e.ai.timers) e.ai.timers = e.ai.timers.filter((t) => !t.bound); }

/**
 * seconds 秒（敵方時鐘）後執行 fn(world)。bound：被打斷時一起取消（預設 true；持續型的地面區域／召喚設 false）。
 * 計時器由敵人自己的 preUpdate 推進：演出（cutscene）中暫停，施放者死亡就不再執行（＝規格 destroyOnCasterDeath／cancelIfCasterDead）。
 */
export function later(e, seconds, fn, { bound = true } = {}) {
  e.ai.timers.push({ left: seconds <= 0 ? 0 : ticks(seconds), fn, bound });
}

/** 每個敵方 tick 推進計時器（在 preUpdate 最前面呼叫）。 */
export function runTimers(world, e) {
  const list = e.ai.timers;
  if (!list?.length) return;
  e.ai.timers = [];
  const due = [];
  for (const t of list) { if (--t.left <= 0) due.push(t); else e.ai.timers.push(t); }
  for (const t of due) { if (!e.alive) return; t.fn(world); }
}

// ---------------------------------------------------------------- 充能制冷卻（規格 AbilityTrigger configs[0]）

/** 設定（或改）一個招式的充能：max 上限、added 每次補幾格、cooldown 冷卻、minDelay 兩次施放的最短間隔。startFull：開局滿充能（規格 startCharges −1）。 */
export function setCharges(world, e, key, { max, added = 1, cooldown, minDelay = 0 }, { startFull = false } = {}) {
  const ai = e.ai;
  ai.cfg[key] = { max, added, cooldown, minDelay };
  if (!ai.ch[key]) ai.ch[key] = { n: startFull ? max : 0, readyAt: null, lastUse: -Infinity };
  const s = ai.ch[key];
  if (s.n > max) s.n = max;
}

function refill(world, e, key) {
  const s = e.ai.ch[key], c = e.ai.cfg[key];
  if (!s || !c) return;
  while (s.readyAt !== null && world.enemyClock >= s.readyAt) {
    s.n = Math.min(c.max, s.n + c.added);
    s.readyAt = s.n < c.max ? s.readyAt + moveCdTicks(e, key, c.cooldown) : null;
  }
  if (s.n < c.max && s.readyAt === null) s.readyAt = world.enemyClock + moveCdTicks(e, key, c.cooldown);
}

/** 招式能放嗎（有充能、過了最短間隔）。 */
export function canCast(world, e, key) {
  refill(world, e, key);
  const s = e.ai.ch[key], c = e.ai.cfg[key];
  return !!s && !!c && c.max > 0 && s.n > 0 && (!c.minDelay || world.enemyClock >= s.lastUse + ticks(c.minDelay));
}

/** 消耗一格充能。 */
export function useCharge(world, e, key) {
  refill(world, e, key);
  const s = e.ai.ch[key];
  s.n = Math.max(0, s.n - 1);
  s.lastUse = world.enemyClock;
  refill(world, e, key);
}

/** 規格 ResetCooldown：冷卻歸零、充能補滿（假設：規格 AbilityTrigger.ResetCooldown 的實作未提取，照「重置冷卻」解讀為補滿）。 */
export function resetCooldown(world, e, key) {
  const s = e.ai.ch[key], c = e.ai.cfg[key];
  if (!s || !c) return;
  s.n = c.max;
  s.readyAt = null;
}

/** 把冷卻設成 seconds 秒後才補（規格 SetCooldownTime，取消時用）。 */
export function setCooldownTime(world, e, key, seconds) {
  const s = e.ai.ch[key];
  if (s) s.readyAt = world.enemyClock + ticks(seconds);
}

// ---------------------------------------------------------------- 曲線

/** Unity AnimationCurve 取值（keys：[時間, 值, 入切線, 出切線]；區間內三次 Hermite，超出端點夾住）。 */
export function curve(keys, x) {
  if (x <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (x >= last[0]) return last[1];
  let i = 1;
  while (x > keys[i][0]) i++;
  const [t0, v0, , o0] = keys[i - 1], [t1, v1, i1] = keys[i];
  const dt = t1 - t0, s = (x - t0) / dt, s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * v0 + (s3 - 2 * s2 + s) * o0 * dt + (-2 * s3 + 3 * s2) * v1 + (s3 - s2) * i1 * dt;
}

// ---------------------------------------------------------------- 位置

// 夾在房間內、傷害基本包：沿用靛痕庭的共用工具（src/sim/enemies/ink_enemies.js）
export { clampRoom, hitOf } from "../enemies/ink_enemies.js";

/** 這個點有沒有障礙（圓或矩形，含 pad）。 */
export function blockedAt(world, x, y, pad = 0.5) {
  const room = world.room;
  return room.circleObstacles.some((c) => dist(x, y, c.x, c.y) < c.r + pad)
    || room.rectObstacles.some((r) => x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad);
}

/** 導航校正（規格 GetValidAgentDestination_Closest 的近似）：夾進房間，落在障礙裡就往外繞圈找最近的空地。 */
export function validPoint(world, x, y, pad = 0.8) {
  const p = clampRoom(world, x, y);
  if (!blockedAt(world, p.x, p.y, pad)) return p;
  for (let r = 0.75; r <= 6; r += 0.75) {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const q = clampRoom(world, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
      if (!blockedAt(world, q.x, q.y, pad)) return q;
    }
  }
  return p;
}

/** 房間裡隨機一個可走的點（規格 section.GetAnyRandomNode 的近似）。 */
export function randomRoomPoint(world, m = 2) {
  for (let i = 0; i < 12; i++) {
    const x = m + nextFloat(world.rng) * (world.room.w - m * 2), y = m + nextFloat(world.rng) * (world.room.h - m * 2);
    if (!blockedAt(world, x, y)) return { x, y };
  }
  return center(world);
}

/** 單位圓內隨機一點（規格 insideUnitCircle）。 */
export function insideCircle(world, r = 1) {
  const a = nextFloat(world.rng) * Math.PI * 2, k = Math.sqrt(nextFloat(world.rng)) * r;
  return { x: Math.cos(a) * k, y: Math.sin(a) * k };
}

/** 瞬間移到某點（可越地形），再推出障礙。 */
export function placeAt(world, e, x, y) {
  const p = clampRoom(world, x, y, e.r + 0.6);
  e.x = p.x; e.y = p.y;
  moveEntity(world, e, 0, 0);
}

/** 直線位移階段（seconds 內從目前位置移到 (tx,ty)；cross：可越地形）。ease 預設 EaseOutQuad。 */
export function movePhase(name, seconds, getTarget, { ease = easeOutQuad, cross = false, hidden = false, onStart, onTick, onEnd } = {}) {
  return {
    name, seconds,
    onStart: (w, self, a) => {
      const t = getTarget(w, self, a);
      a.data.sx = self.x; a.data.sy = self.y; a.data.tx = t.x; a.data.ty = t.y; a.data.prev = 0;
      if (cross) self.phasing = true;
      if (hidden) self.hidden = true;
      self.dir = angleTo(self.x, self.y, t.x, t.y);
      onStart?.(w, self, a);
    },
    onTick: (w, self, a, dt) => {
      const k = ease(Math.min(1, a.t / seconds));
      const d = a.data;
      if (cross) { self.x = d.sx + (d.tx - d.sx) * k; self.y = d.sy + (d.ty - d.sy) * k; }
      else { moveEntity(w, self, d.sx + (d.tx - d.sx) * k - self.x, d.sy + (d.ty - d.sy) * k - self.y); }
      onTick?.(w, self, a, dt);
    },
    onEnd: (w, self, a) => {
      if (cross) { placeAt(w, self, a.data.tx, a.data.ty); self.phasing = false; }
      if (hidden) self.hidden = false;
      onEnd?.(w, self, a);
    },
  };
}

// ---------------------------------------------------------------- 命中

/**
 * 聯集範圍（規格多邊形以多個形狀近似）：每個形狀各畫一個預警，delay 秒後英雄碰到任一個就受一次傷害。
 * o: { shapes, delay, damage, element, style, tags, knockback(外推距離), kbTime, knockup, hitstop, origin(w)→{x,y}, onHit(w,target,res), onDone(w), bound }
 */
export function unionStrike(world, e, o) {
  for (const shape of o.shapes) spawnArea(world, { source: e, visualOnly: true, style: o.style ?? "ink", delay: o.delay, shape });
  later(e, o.delay, (w) => {
    for (const shape of o.shapes) emit(w, "area.hit", { areaId: 0, shape, style: o.style ?? "ink", team: "enemy", tag: o.tags?.skill ?? "" });
    for (const h of hitHeroes(w)) { // 碰到任一個形狀的每一位英雄各受一次傷害
      if (!h.alive || !o.shapes.some((s) => shapeHits(s, h.x, h.y, h.r))) continue;
      const org = o.origin ? o.origin(w) : { x: e.x, y: e.y };
      const res = dealDamage(w, {
        source: e, target: h, base: o.damage, type: "magic", element: o.element ?? null, tags: o.tags ?? {}, origin: org,
        knockback: o.knockback ? { dist: o.knockback, dir: angleTo(org.x, org.y, h.x, h.y), time: o.kbTime ?? 0.25 } : null,
        knockup: o.knockup ?? 0, hitstop: o.hitstop ?? 0.04,
      });
      if (res) o.onHit?.(w, h, res);
    }
  }, { bound: o.bound ?? true });
  if (o.onDone) later(e, o.delay, (w) => o.onDone(w), { bound: o.bound ?? true }); // 判定完之後（同一 tick）
}
