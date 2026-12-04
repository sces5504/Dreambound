// 靛痕庭（墨域）一般敵人 AI（照規格，見 docs/spec/INK_ZONE.md §2）：
//   懸刃侍 inkSword  — 普攻冷卻時「跑位」拉開距離（3–6 秒），之後衝鋒 10 格
//   裂袖刀影 inkBlade — 80% 機率閃步到你面前：斬波＋近身斬；否則近身雙斬
//   鉤矛巡影 inkSpear — 不在範圍就衝刺接近；普攻 65% 掃矛、否則 15 格長突刺
//   墨簷哨 inkArcher  — 遠程：落點箭雨（持續 2.5 秒的地面區域），冷卻中跑位；太近就後撤攻擊
//   燼角伏獸 inkBeast — 霸體重型：入場踏擊、撲咬（抓住拖走連咬）、落火（7 個火圈）
// 共用工具（預測位置、拉人、跑位、持續區域）也給首領（ink_bosses.js）用。

import { passesThrough } from "../uncollidable.js";
import { emit, ticks, moveEntity, schedule } from "../world.js";
import { angleTo, dist, clamp, circleHitsCircle } from "../geometry.js";
import { nextFloat, range as randRange } from "../rng.js";
import { spawnArea, shapeHits } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { hitHeroes, heroById, isActiveHero, withHero } from "../heroes.js";
import { startAction, ready, setCooldown, angleToHero, walkToward, inRange, enemyDamage, postOf, channelOf, enemySpeed } from "./common.js";

const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
const DEG = Math.PI / 180;

// ---------------------------------------------------------------- 共用工具

/** 預測英雄 seconds 秒後的位置（strength 0..1：0＝不預測）。 */
export function predictHero(world, seconds, strength = 1) {
  const h = world.hero;
  if (!h.moving || h.lastMoveTick < world.tick - 3) return { x: h.x, y: h.y };
  const v = (h.stats?.moveSpeed ?? 5) * seconds * strength;
  return { x: h.x + Math.cos(h.lastMoveDir) * v, y: h.y + Math.sin(h.lastMoveDir) * v };
}

/** 規格的難度預測強度曲線（普通：(0,0)(0.33,0)(0.921,0.41)(1,1)，約 1/3 機率完全不預測）。 */
export function predictionStrength(world) {
  const x = nextFloat(world.rng);
  if (world.actingEnemy?.smartPrediction) return x; // 獵人增益的 AI 預判覆寫（規格 predictionStrengthOverride = Random.value；src/sim/hunted.js）
  if (world.lucidFx?.madLife) return world.lucidFx.madLife.base + x * world.lucidFx.madLife.random; // 清醒夢「狂命」（規格 GameManager.predictionStrengthOverride）
  const pts = [[0, 0], [0.33, 0], [0.921, 0.41], [1, 1]];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0); }
  }
  return 1;
}

export const clampRoom = (world, x, y, m = 1.5) => ({ x: clamp(x, m, world.room.w - m), y: clamp(y, m, world.room.h - m) });

/** 把目標拉／拖到某點（seconds 內），不可阻擋的目標不受影響。回傳是否有拉。 */
export function pullTo(world, target, x, y, seconds) {
  if (!target.alive || target.unstoppable) return false;
  const d = dist(target.x, target.y, x, y);
  if (d < 0.05) return true;
  target.knock = { dir: angleTo(target.x, target.y, x, y), remaining: d, speed: d / Math.max(0.05, seconds) };
  return true;
}

/** 傷害基本包（係數 × AD／AP，含元素）。 */
export const hitOf = (e, m, coef = m.coef) => ({ damage: enemyDamage(e, coef, m.stat ?? "ap"), type: "magic", element: m.element ?? null });

/**
 * 持續地面區域（箭雨、落地矛區、追蹤光區）：每 tick 秒判一次，持續 seconds 秒（不隨施放者死亡消失）。
 * follow(t)：回傳新的圓心（會移動的區域），不給就固定。
 */
export function persistentZone(world, source, { x, y, r, seconds, tick, damage, element = null, style = "ink", tags = {}, follow = null, knockback = null }) {
  const n = Math.max(1, Math.round(seconds / tick));
  const zone = { x, y };
  // 記在 world.hazards（持續中的危險地面：機器人會避開；只讀資訊，不影響判定）
  world.hazards = (world.hazards ?? []).filter((z) => z.until > world.tick);
  const hz = { x, y, r, until: world.tick + ticks(seconds) };
  world.hazards.push(hz);
  emit(world, "ink.zone", { x, y, r, seconds, style, sourceId: source.id });
  for (let i = 0; i < n; i++) {
    schedule(world, i * tick, (w) => {
      if (follow) { Object.assign(zone, follow(w, i * tick)); hz.x = zone.x; hz.y = zone.y; }
      for (const h of hitHeroes(w)) { // 站在區域裡的每一位英雄都受傷（不是只有敵人瞄準的那一位）
        if (h.alive && circleHitsCircle(zone.x, zone.y, r, h.x, h.y, h.r)) {
          dealDamage(w, { source: null, target: h, base: damage, type: "magic", element, tags: { skill: tags.skill ?? "zone", dot: true }, origin: { x: zone.x, y: zone.y }, knockback });
        }
      }
    });
  }
}

/**
 * 跑位（規格 Kite）：往「遠離目標 ± spread」的方向跑；到期或目標太遠就停。
 * 回傳 true 表示這個 tick 在跑位。
 */
function kiteStep(world, e, dt, k) {
  const ai = e.ai;
  if (!ai.kiteUntil || world.enemyClock >= ai.kiteUntil) return false;
  const h = world.hero;
  if (dist(e.x, e.y, h.x, h.y) > k.giveUpDistance) { ai.kiteUntil = 0; return false; }
  if (!ai.kiteDir || world.enemyClock >= (ai.kiteRedirect ?? 0)) {
    ai.kiteDir = angleTo(h.x, h.y, e.x, e.y) + randRange(world.rng, -k.spreadDeg, k.spreadDeg) * DEG;
    ai.kiteRedirect = world.enemyClock + ticks(k.redirect ?? 0.5);
    // 靠牆時反射回房間中央（規格的反射修正，近似）
    const px = e.x + Math.cos(ai.kiteDir) * 5, py = e.y + Math.sin(ai.kiteDir) * 5;
    if (px < 2 || py < 2 || px > world.room.w - 2 || py > world.room.h - 2) ai.kiteDir = angleTo(e.x, e.y, world.room.w / 2, world.room.h / 2) + randRange(world.rng, -0.6, 0.6);
  }
  const step = enemySpeed(world, e) * dt;
  moveEntity(world, e, Math.cos(ai.kiteDir) * step, Math.sin(ai.kiteDir) * step);
  e.dir = angleToHero(world, e);
  e.moving = true;
  return true;
}
const startKite = (world, e, k) => { e.ai.kiteUntil = world.enemyClock + ticks(randRange(world.rng, k.minTime, k.maxTime)); e.ai.kiteDir = null; };

/** 直線位移階段（衝鋒、後撤、衝刺）。 */
function dashPhase(name, seconds, dir, distance, { ease = easeOutQuad, phasing = true, onTick } = {}) {
  return {
    name, seconds,
    onStart: (w, self, a) => { a.data.prev = 0; self.phasing = phasing; emit(w, "enemy.dash", { entityId: self.id, dir }); },
    onTick: (w, self, a, dt) => {
      const k = ease(Math.min(1, a.t / seconds));
      const step = (k - a.data.prev) * distance;
      a.data.prev = k;
      moveEntity(w, self, Math.cos(dir) * step, Math.sin(dir) * step);
      onTick?.(w, self, a, dt);
    },
    onEnd: (w, self) => { self.phasing = false; },
  };
}

// ---------------------------------------------------------------- 懸刃侍
export const inkSword = {
  think() { return false; },
  act(world, e, dt) {
    const m = e.moves.charge, k = e.moves.kite;
    if (kiteStep(world, e, dt, k)) return;
    if (!ready(world, e, "charge")) { startKite(world, e, k); return; }
    const h = world.hero;
    if (!inRange(world, e, m.range)) { walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, 1); return; }
    const dir = angleToHero(world, e);
    e.dir = dir;
    setCooldown(world, e, "charge", m.cooldown);
    const windup = channelOf(e, m.channel);
    startAction(world, e, "charge", [
      { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, visualOnly: true, style: "ink", delay: windup, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.distance / 2, length: m.distance, width: m.hitRadius * 2 } }) },
      dashPhase("dash", m.duration, dir, m.distance, {
        onTick: (w, self, a) => {
          a.data.hitIds = a.data.hitIds ?? []; // 撞過的英雄（每位一次；路線上的隊友也會被撞到）
          if (a.t < m.hitStart) return;
          for (const t of hitHeroes(w)) {
            if (a.data.hitIds.includes(t.id) || !circleHitsCircle(self.x, self.y, m.hitRadius + self.r, t.x, t.y, t.r)) continue;
            a.data.hitIds.push(t.id);
            dealDamage(w, { source: self, target: t, base: enemyDamage(self, m.coef, m.stat), type: "magic", tags: { skill: "inkCharge" }, hitstop: 0.04 });
          }
        },
      }),
      { name: "recover", seconds: Math.max(0.1, postOf(e, m.post)) },
    ]);
  },
};

// ---------------------------------------------------------------- 裂袖刀影
export const inkBlade = {
  think(world, e) {
    const m = e.moves.blink;
    if (ready(world, e, "blink") && dist(e.x, e.y, world.hero.x, world.hero.y) < m.range + 3 && nextFloat(world.rng) < m.chance) { bladeBlink(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.double, h = world.hero;
    if (inRange(world, e, m.range) && ready(world, e, "double")) {
      const dir = angleToHero(world, e);
      e.dir = dir;
      setCooldown(world, e, "double", m.cooldown);
      const windup = channelOf(e, m.channel);
      const shape = (self) => ({ kind: "arc", x: self.x, y: self.y, r: m.radius, dir, halfArc: (m.arcDeg / 2) * DEG });
      startAction(world, e, "double", [
        { name: "windup", seconds: windup + 0.05, onStart: (w, self) => spawnArea(w, { source: self, shape: shape(self), delay: windup + 0.05, ...hitOf(self, m), style: "ink", tags: { skill: "inkDouble" }, follow: true, hitstop: 0.03 }) },
        { name: "second", seconds: m.gap, onStart: (w, self) => spawnArea(w, { source: self, shape: shape(self), delay: m.gap, ...hitOf(self, m), style: "ink", tags: { skill: "inkDouble" }, follow: true, warn: false, hitstop: 0.03 }) },
        { name: "recover", seconds: postOf(e, m.post) },
      ]);
      return;
    }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 0.3);
  },
};

function bladeBlink(world, e) {
  const m = e.moves.blink;
  setCooldown(world, e, "blink", m.cooldown);
  const h = world.hero;
  const a0 = angleTo(e.x, e.y, h.x, h.y);
  const dest = clampRoom(world, h.x + Math.cos(a0) * m.behind, h.y + Math.sin(a0) * m.behind);
  const sx = e.x, sy = e.y;
  const wait = m.wait / e.attackSpeed;
  startAction(world, e, "blink", [
    { name: "channel", seconds: channelOf(e, m.channel) },
    {
      name: "blink", seconds: m.travel,
      onStart: (w, self) => { self.phasing = true; self.hidden = true; emit(w, "enemy.blink", { entityId: self.id, fromX: sx, fromY: sy, toX: dest.x, toY: dest.y, style: "ink" }); },
      onTick: (w, self, a) => { const k = Math.min(1, a.t / m.travel); moveEntity(w, self, sx + (dest.x - sx) * k - self.x, sy + (dest.y - sy) * k - self.y); },
      onEnd: (w, self) => { self.phasing = false; self.hidden = false; },
    },
    {
      name: "aim", seconds: wait,
      onStart: (w, self, a) => {
        a.data.dir = angleToHero(w, self); self.dir = a.data.dir;
        spawnArea(w, { source: self, shape: { kind: "arc", x: self.x, y: self.y, r: m.slashRadius, dir: a.data.dir, halfArc: (m.slashArcDeg / 2) * DEG }, delay: wait, ...hitOf(self, m, m.slashCoef), style: "ink", tags: { skill: "inkBladeSlash" }, knockback: { dist: m.knockback, time: 0.25 }, hitstop: 0.06 });
      },
      onEnd: (w, self, a) => {
        const n = self.mods.waveCount ?? 1, spread = (self.mods.waveSpreadDeg ?? 0) * DEG;
        for (let i = 0; i < n; i++) {
          const dir = a.data.dir + (i - (n - 1) / 2) * spread;
          spawnProjectile(w, {
            source: self, x: self.x + Math.cos(dir), y: self.y + Math.sin(dir), dir, speed: m.waveSpeed, r: m.waveRadius, maxDist: m.waveRange,
            damage: enemyDamage(self, m.waveCoef, m.stat), type: "magic", element: "dark", pierce: true, passWalls: true, style: "inkWave",
            knockback: { dist: m.waveKnockback, time: 0.25 }, tags: { skill: "inkBladeWave" },
          });
        }
      },
    },
    { name: "recover", seconds: postOf(e, m.recover) },
  ]);
}

// ---------------------------------------------------------------- 鉤矛巡影
export const inkSpear = {
  think(world, e) {
    const m = e.moves;
    if (!inRange(world, e, m.attack.range) && ready(world, e, "dash") && inRange(world, e, m.dash.range + 4)) { spearDash(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.attack, h = world.hero;
    if (inRange(world, e, m.range) && ready(world, e, "attack")) {
      const dir = angleToHero(world, e);
      e.dir = dir;
      setCooldown(world, e, "attack", m.cooldown);
      const sweep = nextFloat(world.rng) < m.sweepChance;
      const windup = (sweep ? m.sweepWindup : m.thrustWindup) / e.attackSpeed + m.extraWindup;
      const shape = sweep
        ? { kind: "arc", x: e.x, y: e.y, r: m.sweepRadius, dir, halfArc: (m.sweepArcDeg / 2) * DEG }
        : { kind: "rect", x: e.x, y: e.y, dir, offset: m.thrustOffset, length: m.thrustLength, width: m.thrustWidth };
      startAction(world, e, sweep ? "sweep" : "thrust", [
        { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, shape, delay: windup, ...hitOf(self, m, sweep ? m.sweepCoef : m.thrustCoef), style: "ink", tags: { skill: sweep ? "inkSweep" : "inkThrust" }, knockback: { dist: m.knockback, time: 0.25 }, hitstop: 0.05 }) },
        { name: "recover", seconds: postOf(e, m.post) + 0.35 },
      ]);
      return;
    }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 1);
  },
};

function spearDash(world, e) {
  const m = e.moves.dash;
  setCooldown(world, e, "dash", m.cooldown);
  if (nextFloat(world.rng) < m.resetChance) setCooldown(world, e, "dash", 0);
  const dir = angleToHero(world, e);
  e.dir = dir;
  startAction(world, e, "dash", [
    { name: "channel", seconds: channelOf(e, m.channel) },
    dashPhase("dash", m.duration, dir, m.distance, { ease: (t) => t, phasing: false }),
    { name: "recover", seconds: postOf(e, m.post), onStart: (w, self) => setCooldown(w, self, "attack", 0) },
  ]);
}

// ---------------------------------------------------------------- 墨簷哨
export const inkArcher = {
  think(world, e) {
    const m = e.moves;
    if (ready(world, e, "retreat") && inRange(world, e, m.retreat.range)) { archerRetreat(world, e); return true; }
    if (ready(world, e, "rain") && inRange(world, e, m.rain.range)) { arrowRain(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const k = e.moves.kite, h = world.hero;
    if (kiteStep(world, e, dt, { ...k, redirect: randRange(world.rng, 1, 2) })) return;
    if (!ready(world, e, "rain")) { startKite(world, e, k); return; }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, 8);
  },
};

function arrowRain(world, e) {
  const m = e.moves.rain;
  setCooldown(world, e, "rain", m.cooldown);
  const h = world.hero;
  const p = clampRoom(world, h.x, h.y);
  const r = e.mods.rainRadius ?? m.radius, warn = e.mods.rainWarn ?? m.warn;
  e.dir = angleToHero(world, e);
  startAction(world, e, "rain", [
    {
      name: "channel", seconds: channelOf(e, m.channel),
      onStart: (w, self) => spawnArea(w, { source: self, visualOnly: true, style: "ink", delay: channelOf(e, m.channel) + warn, shape: { kind: "circle", x: p.x, y: p.y, r } }),
      onEnd: (w, self) => {
        emit(w, "ink.volley", { x: self.x, y: self.y, tx: p.x, ty: p.y });
        schedule(w, warn, (w2) => persistentZone(w2, self, { x: p.x, y: p.y, r, seconds: m.duration, tick: m.tick, damage: enemyDamage(self, m.coef, m.stat), element: m.element, style: "rain", tags: { skill: "inkRain" } }));
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function archerRetreat(world, e) {
  const m = e.moves.retreat;
  setCooldown(world, e, "retreat", m.cooldown);
  const dir = angleToHero(world, e);
  e.dir = dir;
  const windup = channelOf(e, m.channel);
  startAction(world, e, "retreat", [
    { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "arc", x: self.x, y: self.y, r: m.radius, dir, halfArc: (m.arcDeg / 2) * DEG }, delay: windup, ...hitOf(self, m), style: "ink", tags: { skill: "inkRetreat" }, knockback: { dist: m.knockback, time: 0.25 }, hitstop: 0.05 }) },
    dashPhase("back", m.duration, dir + Math.PI, m.distance, { phasing: false }),
    { name: "recover", seconds: postOf(e, m.post) * 0.5 },
  ]);
}

// ---------------------------------------------------------------- 燼角伏獸
export const inkBeast = {
  think(world, e) {
    const m = e.moves;
    if (!e.ai.entered) { e.ai.entered = true; beastEntry(world, e); return true; }
    if (ready(world, e, "pounce") && inRange(world, e, m.pounce.range)) { pounce(world, e); return true; }
    if (ready(world, e, "fireRain") && inRange(world, e, m.fireRain.range)) { fireRain(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.swipe, h = world.hero;
    if (inRange(world, e, m.range) && ready(world, e, "swipe")) {
      const dir = angleToHero(world, e);
      e.dir = dir;
      setCooldown(world, e, "swipe", m.cooldown);
      const windup = channelOf(e, m.channel) + m.delay;
      startAction(world, e, "swipe", [
        { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "arc", x: self.x, y: self.y, r: m.radius, dir, halfArc: (m.arcDeg / 2) * DEG }, delay: windup, ...hitOf(self, m), style: "heavy", tags: { skill: "beastSwipe" }, knockback: { dist: m.knockback, time: 0.15 }, hitstop: 0.06 }) },
        { name: "recover", seconds: postOf(e, m.post) },
      ]);
      return;
    }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 0.5);
  },
};

function beastEntry(world, e) {
  const m = e.moves.entry;
  startAction(world, e, "entry", [
    { name: "stomp", seconds: m.warn, onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "circle", x: self.x, y: self.y, r: m.radius }, delay: m.warn, ...hitOf(self, m), style: "heavy", tags: { skill: "beastEntry" }, knockback: { dist: m.knockback, time: 0.5 }, knockup: m.knockup, hitstop: 0.08 }) },
    { name: "recover", seconds: 0.4 },
  ]);
}

function pounce(world, e) {
  const m = e.moves.pounce;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "pounce", m.cooldown * (e.mods.pounceCooldown ?? 1));
  const windup = channelOf(e, m.channel) * (e.mods.pounceChannelScale ?? 1);
  const shape = () => ({ kind: "rect", x: e.x, y: e.y, dir, offset: m.offset, length: m.length, width: m.width });
  startAction(world, e, "pounce", [
    { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, visualOnly: true, style: "heavy", delay: windup + m.duration, shape: shape() }) },
    dashPhase("leap", m.duration, dir, m.distance, {
      phasing: false,
      onTick: (w, self, a) => {
        const box = { kind: "rect", x: self.x, y: self.y, dir, offset: self.r + 1.2, length: 3, width: m.width };
        if (w.heroes.length > 1) { // 多人：矩形碰到的每一位都抓（規格：咬擊序列「全部被抓目標共享計數」）；抓到誰記在 a.data.ids
          for (const h of hitHeroes(w)) {
            if (a.data.ids?.includes(h.id) || passesThrough(w, h) || !shapeHits(box, h.x, h.y, h.r)) continue;
            a.data.grabbed = true; (a.data.ids ??= []).push(h.id);
          }
          return;
        }
        if (a.data.grabbed) return;
        const h = w.hero; // 撲咬判定：身體前方的矩形碰到英雄就抓住（迴避無敵中抓不到）
        if (!passesThrough(w, h) && shapeHits(box, h.x, h.y, h.r)) a.data.grabbed = true;
      },
    }),
    {
      name: "bite", seconds: 1.2,
      onStart: (w, self, a) => {
        const h = w.hero;
        if (!a.data.grabbed) { setCooldown(w, self, "pounce", m.cooldown * m.missRefund * (self.mods.pounceCooldown ?? 1)); return; }
        const tx = self.x + Math.cos(dir) * (self.r + 1), ty = self.y + Math.sin(dir) * (self.r + 1);
        if (w.heroes.length > 1) { // 多人：被抓到的每一位都拖過來、暈眩、一起被咬
          const ids = a.data.ids ?? [];
          const caught = () => ids.map((id) => heroById(w, id)).filter(isActiveHero);
          for (const v of caught()) { pullTo(w, v, tx, ty, 0.1); applyStatus(w, v, "stun", { duration: m.stun, source: self }); }
          emit(w, "beast.grab", { entityId: self.id, x: tx, y: ty });
          for (const [at, coef] of m.bites) schedule(w, at, (w2) => {
            if (!self.alive) return;
            for (const v of caught()) withHero(w2, v, () => {
              emit(w2, "beast.bite", { entityId: self.id, x: v.x, y: v.y, dir: angleTo(self.x, self.y, v.x, v.y), big: coef >= 1 });
              dealDamage(w2, { source: self, target: v, base: enemyDamage(self, coef, m.stat), type: "magic", tags: { skill: "beastBite" }, hitstop: coef >= 1 ? 0.08 : 0.03 });
            });
          });
          return;
        }
        pullTo(w, h, tx, ty, 0.1);
        applyStatus(w, h, "stun", { duration: m.stun, source: self });
        emit(w, "beast.grab", { entityId: self.id, x: tx, y: ty });
        for (const [at, coef] of m.bites) schedule(w, at, (w2) => {
          if (!self.alive) return;
          emit(w2, "beast.bite", { entityId: self.id, x: w2.hero.x, y: w2.hero.y, dir: angleTo(self.x, self.y, w2.hero.x, w2.hero.y), big: coef >= 1 }); // 畫面：每一口都有咬痕（原本只有抓住那一下，稽核 B9）
          dealDamage(w2, { source: self, target: w2.hero, base: enemyDamage(self, coef, m.stat), type: "magic", tags: { skill: "beastBite" }, hitstop: coef >= 1 ? 0.08 : 0.03 });
        });
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function fireRain(world, e) {
  const m = e.moves.fireRain;
  setCooldown(world, e, "fireRain", m.cooldown);
  const count = e.mods.fireCount ?? m.count;
  startAction(world, e, "fireRain", [
    {
      name: "channel", seconds: channelOf(e, m.channel),
      onEnd: (w, self) => {
        const pts = [];
        for (let i = 0; i < count; i++) {
          let p = null;
          for (let tries = 0; tries < 4; tries++) {
            const a = nextFloat(w.rng) * Math.PI * 2, r = randRange(w.rng, m.minDist, m.maxDist);
            const c = clampRoom(w, self.x + Math.cos(a) * r, self.y + Math.sin(a) * r);
            if (pts.every((q) => dist(q.x, q.y, c.x, c.y) >= m.spacing)) { p = c; break; }
          }
          p = p ?? pts.at(-1) ?? clampRoom(w, self.x, self.y);
          pts.push(p);
          schedule(w, i * m.gap, (w2) => spawnArea(w2, { source: self, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: m.warn, ...hitOf(self, m), style: "heavy", tags: { skill: "beastFire" }, hitstop: 0.02 }));
        }
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}
