// 森林普通敵人 AI（照規格，見 docs/spec/ENEMIES.md）：
//   棘足 hound    — 衝鋒可用且在射程內就衝鋒，否則追擊撲咬
//   鈕甲 scarab   — 追擊近咬
//   苔囊 spitter  — 隨機後跳；貼身時近戰（或原地不動）；否則追擊並在 6 格內吐彈
//   磐鉗 warrior  — 45% 機率跳近；否則追擊突進
//   榆槌 treant   — 永久不可阻擋；近身重錘、遠距狂怒，否則追擊橫擊
// 每種敵人：think() 依規格決策週期（0.5 秒）決定要不要放特殊招；act() 每 tick 處理追擊與普攻。

import { emit, ticks, moveEntity } from "../world.js";
import { angleTo, dist, rectHitsCircle, circleHitsCircle } from "../geometry.js";
import { nextFloat, range as randRange } from "../rng.js";
import { spawnArea } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage, killEntity } from "../combat.js";
import { hitHeroes } from "../heroes.js";
import {
  startAction, ready, setCooldown, angleToHero, walkToward, inRange, enemyDamage, postOf, channelOf, enemySpeed, createEnemy, thinkSeconds } from "./common.js";

const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);

/** 標準近戰招：通道（地面預警）→ 命中 → 收招。shape 由 build(dir) 產生。 */
function meleeMove(world, e, name, m, shapeOf, extra = {}) {
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, name, m.cooldown);
  const windup = channelOf(e, m.channel) + (m.delay ?? 0);
  startAction(world, e, name, [
    {
      name: "windup", seconds: windup,
      onStart: (w, self) => spawnArea(w, {
        source: self, shape: shapeOf(self, dir), delay: windup, damage: enemyDamage(self, m.coef), type: "magic",
        tags: { skill: name }, style: extra.style ?? "danger", knockback: extra.knockback ?? null, knockup: extra.knockup ?? 0,
        follow: !!extra.follow, hitstop: extra.hitstop ?? 0.03,
      }),
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 追擊；在射程內且冷卻好就用普攻。回傳是否已出招。 */
function chaseAndAttack(world, e, dt, move, startMove) {
  const h = world.hero;
  if (inRange(world, e, move.range) && ready(world, e, startMove.key)) { startMove.fn(); return true; }
  if (!inRange(world, e, move.range * 0.8)) walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 0.2);
  else e.dir = angleToHero(world, e);
  return false;
}

// ---------------------------------------------------------------- 棘足
export const hound = {
  think(world, e) {
    const m = e.moves.charge;
    if (chargeAvailable(world, e) && inRange(world, e, m.range)) { charge(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.bite;
    chaseAndAttack(world, e, dt, m, { key: "bite", fn: () => meleeMove(world, e, "bite", m, (s, dir) => ({ kind: "rect", x: s.x, y: s.y, dir, offset: m.offset, length: m.length, width: m.width })) });
  },
};

function chargeAvailable(world, e) {
  const max = e.mods.chargeCharges ?? 1;
  if (e.charges.charge === undefined) e.charges.charge = max;
  if (e.charges.charge < max && ready(world, e, "charge")) e.charges.charge = max; // 冷卻走完一次補滿（規格：小頭目 addedCharges 3）
  return e.charges.charge > 0;
}

function charge(world, e) {
  const m = e.moves.charge;
  const dir = angleToHero(world, e);
  e.dir = dir;
  if (e.charges.charge >= (e.mods.chargeCharges ?? 1)) setCooldown(world, e, "charge", m.cooldown); // 用掉第一格就開始冷卻（規格 AbilityTrigger 的充能）
  e.charges.charge--;
  const duration = m.duration * (e.mods.chargeDurationScale ?? 1) * (e.params.speed / enemySpeed(world, e));
  const speed = m.distance / duration;
  startAction(world, e, "charge", [
    {
      name: "windup", seconds: channelOf(e, m.channel),
      onStart: (w, self) => spawnArea(w, {
        source: self, visualOnly: true, style: "heavy", delay: channelOf(e, m.channel),
        shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.distance / 2, length: m.distance + m.hitRadius * 2, width: m.hitRadius * 2 },
      }),
    },
    {
      name: "dash", seconds: duration,
      onStart: (w, self, a) => { a.data.hitIds = []; self.phasing = true; emit(w, "enemy.dash", { entityId: self.id, dir }); },
      onTick: (w, self, a, dt) => {
        moveEntity(w, self, Math.cos(dir) * speed * dt, Math.sin(dir) * speed * dt); // 沿牆夾限，不提早停
        for (const h of hitHeroes(w)) { // 衝撞路線上的每一位英雄各撞一次
          if (!a.data.hitIds.includes(h.id) && circleHitsCircle(self.x, self.y, m.hitRadius, h.x, h.y, h.r)) {
            a.data.hitIds.push(h.id);
            dealDamage(w, { source: self, target: h, base: enemyDamage(self, m.coef), type: "magic", tags: { skill: "charge" }, knockback: { dist: m.knockback, dir, time: m.knockbackTime }, hitstop: 0.06 });
          }
        }
      },
      onEnd: (w, self) => { self.phasing = false; },
    },
    { name: "recover", seconds: Math.max(0.05, postOf(e, m.post)) },
  ]);
}

// ---------------------------------------------------------------- 鈕甲
export const scarab = {
  think() { return false; },
  act(world, e, dt) {
    const m = e.moves.nip;
    chaseAndAttack(world, e, dt, m, {
      key: "nip",
      fn: () => meleeMove(world, e, "nip", m, (s, dir) => ({ kind: "circle", x: s.x + Math.cos(dir) * (s.r + m.offset * 0.5), y: s.y + Math.sin(dir) * (s.r + m.offset * 0.5), r: m.radius })),
    });
  },
};

// ---------------------------------------------------------------- 苔囊
export const spitter = {
  think(world, e) {
    const m = e.moves;
    const h = world.hero;
    const d3 = dist(e.x, e.y, h.x, h.y);
    if (nextFloat(world.rng) < m.backdash.chancePerSecond * thinkSeconds(e) && ready(world, e, "backdash") && d3 < m.backdash.triggerDistance) { backdash(world, e); return true; }
    e.ai.holdStill = false;
    if (inRange(world, e, m.melee.range)) {
      if (!e.mods.meleeDisabled && ready(world, e, "melee")) {
        meleeMove(world, e, "melee", m.melee, (s, dir) => ({ kind: "rect", x: s.x, y: s.y, dir, offset: m.melee.offset, length: m.melee.length, width: m.melee.width }));
        return true;
      }
      e.ai.holdStill = !e.mods.meleeDisabled; // 規格：近戰冷卻中就原地不動
    }
    return false;
  },
  act(world, e, dt) {
    if (e.ai.holdStill) { e.dir = angleToHero(world, e); return; }
    const m = e.moves.spit;
    const range = m.range + (e.mods.rangeBonus ?? 0);
    const h = world.hero;
    if (inRange(world, e, range) && ready(world, e, "spit")) return spit(world, e);
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 0.2);
  },
};

function spit(world, e) {
  const m = e.moves.spit;
  const count = e.mods.spitCount ?? 1;
  const spread = ((e.mods.spitSpreadDeg ?? 0) * Math.PI) / 180;
  setCooldown(world, e, "spit", m.cooldown);
  startAction(world, e, "spit", [
    {
      name: "windup", seconds: channelOf(e, m.channel),
      onStart: (w, self, a) => {
        a.data.dir = self.dir = angleToHero(w, self);
        spawnArea(w, { source: self, visualOnly: true, style: "aim", delay: channelOf(e, m.channel), shape: { kind: "rect", x: self.x, y: self.y, dir: a.data.dir, offset: 4.5, length: 9, width: 0.3 } });
      },
      onEnd: (w, self, a) => {
        for (let i = 0; i < count; i++) {
          const dir = a.data.dir + (i - (count - 1) / 2) * spread;
          spawnProjectile(w, {
            source: self, x: self.x + Math.cos(dir) * m.muzzle, y: self.y + Math.sin(dir) * m.muzzle, dir,
            speed: m.speed, r: m.projRadius, maxDist: m.maxDistance, damage: enemyDamage(self, m.coef), type: "magic",
            tags: { skill: "spit" }, style: "spit",
          });
        }
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function backdash(world, e) {
  const m = e.moves.backdash;
  setCooldown(world, e, "backdash", m.cooldown);
  const h = world.hero;
  let bestDir = angleToHero(world, e) + Math.PI, best = -Infinity;
  for (let i = 0; i < m.samples; i++) {
    const a = (i * 15 * Math.PI) / 180;
    const probe = { x: e.x, y: e.y, r: e.r };
    moveEntity(world, probe, Math.cos(a) * m.length, Math.sin(a) * m.length);
    const d = dist(probe.x, probe.y, h.x, h.y);
    if (d > best) { best = d; bestDir = a; }
  }
  startAction(world, e, "backdash", [
    {
      name: "dash", seconds: m.duration,
      onStart: (w) => emit(w, "enemy.dash", { entityId: e.id, dir: bestDir }),
      onTick: (w, self, a, dt) => moveEntity(w, self, Math.cos(bestDir) * (m.length / m.duration) * dt, Math.sin(bestDir) * (m.length / m.duration) * dt),
    },
    { name: "daze", seconds: m.dazeAfter },
  ]);
}

// ---------------------------------------------------------------- 磐鉗
export const warrior = {
  think(world, e) {
    const m = e.moves;
    if (e.ai.age < m.jump.minimumDelay) return false;
    if (nextFloat(world.rng) < m.jump.chancePerThink && !inRange(world, e, m.lunge.range) && ready(world, e, "jump")) { jump(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.lunge;
    chaseAndAttack(world, e, dt, m, { key: "lunge", fn: () => lunge(world, e) });
  },
};

function jump(world, e) {
  const m = e.moves.jump;
  setCooldown(world, e, "jump", m.cooldown);
  const h = world.hero;
  const d = dist(e.x, e.y, h.x, h.y);
  const a = angleTo(e.x, e.y, h.x, h.y);
  const ra = nextFloat(world.rng) * Math.PI * 2, rr = Math.sqrt(nextFloat(world.rng)) * m.scatter;
  let tx = e.x + Math.cos(a) * (d - 1) + Math.cos(ra) * rr, ty = e.y + Math.sin(a) * (d - 1) + Math.sin(ra) * rr;
  let jd = dist(e.x, e.y, tx, ty);
  const ja = angleTo(e.x, e.y, tx, ty);
  jd = Math.min(m.range, Math.max(m.minDistance, jd));
  tx = e.x + Math.cos(ja) * jd; ty = e.y + Math.sin(ja) * jd;
  const sx = e.x, sy = e.y;
  e.dir = ja;
  startAction(world, e, "jump", [
    {
      name: "jump", seconds: m.duration,
      onStart: (w, self) => { self.phasing = true; emit(w, "enemy.jump", { entityId: self.id, fromX: sx, fromY: sy, toX: tx, toY: ty, seconds: m.duration }); },
      onTick: (w, self, act) => {
        const k = Math.min(1, act.t / m.duration);
        const px = sx + (tx - sx) * k, py = sy + (ty - sy) * k;
        moveEntity(w, self, px - self.x, py - self.y);
        self.jumpHeight = Math.sin(k * Math.PI);
      },
      onEnd: (w, self) => { self.phasing = false; self.jumpHeight = 0; emit(w, "enemy.land", { entityId: self.id, x: self.x, y: self.y }); },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function lunge(world, e) {
  const m = e.moves.lunge;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "lunge", m.cooldown);
  const ch = channelOf(e, m.channel);
  startAction(world, e, "lunge", [
    {
      name: "windup", seconds: ch,
      onStart: (w, self) => spawnArea(w, {
        source: self, style: "danger", delay: ch + m.duration, damage: enemyDamage(self, m.coef), type: "magic", tags: { skill: "lunge" },
        shape: { kind: "rect", x: self.x, y: self.y, dir, offset: (m.distance + m.boxOffset + m.boxLength / 2) / 2, length: m.distance + m.boxOffset + m.boxLength / 2, width: m.boxWidth },
        hitstop: 0.04,
      }),
    },
    {
      name: "dash", seconds: m.duration,
      onStart: (w, self, a) => { a.data.prev = 0; emit(w, "enemy.dash", { entityId: self.id, dir }); },
      onTick: (w, self, a) => {
        const k = easeOutQuad(Math.min(1, a.t / m.duration));
        const step = (k - a.data.prev) * m.distance;
        a.data.prev = k;
        moveEntity(w, self, Math.cos(dir) * step, Math.sin(dir) * step);
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 小頭目磐鉗：生命跨過 75/50/25% 時召喚 5 隻鈕甲（隨它一起死）。由 enemies/index.js 每 tick 檢查。 */
export function warriorMiniBossSummons(world, e) {
  const mods = e.mods;
  if (!mods.summonAt) return;
  e.ai.summoned = e.ai.summoned ?? 0;
  while (e.ai.summoned < mods.summonAt.length && e.hp / e.maxHp <= mods.summonAt[e.ai.summoned]) {
    e.ai.summoned++;
    for (let i = 0; i < mods.summonCount; i++) {
      const a = nextFloat(world.rng) * Math.PI * 2, r = randRange(world.rng, 2, mods.summonRadius);
      const probe = { x: e.x, y: e.y, r: 0.45 };
      moveEntity(world, probe, Math.cos(a) * r, Math.sin(a) * r);
      const s = createEnemy(world, mods.summonId, probe.x, probe.y, { scale: { hp: 1, damage: e.ad / e.params.ad }, spawnTime: 0.4 + i * mods.summonGap, mirage: false });
      s.summonerId = e.id;
    }
    emit(world, "enemy.summon", { entityId: e.id });
  }
}

/** 召喚者死亡時，牠的召喚物一起死。 */
export function killSummons(world, summoner) {
  for (const x of world.entities) if (x.alive && x.summonerId === summoner.id) killEntity(world, x, null);
}

// ---------------------------------------------------------------- 榆槌
export const treant = {
  think(world, e) {
    const m = e.moves;
    const h = world.hero;
    const d = dist(e.x, e.y, h.x, h.y); // 規格：3D 距離，不扣半徑
    if (d < m.powerBomb.triggerDistance && ready(world, e, "powerBomb")) { powerBomb(world, e); return true; }
    if (d >= m.powerBomb.triggerDistance && ready(world, e, "rage")) { rage(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.swipe;
    chaseAndAttack(world, e, dt, m, {
      key: "swipe",
      fn: () => meleeMove(world, e, "swipe", m, (s, dir) => ({ kind: "arc", x: s.x, y: s.y, r: m.radius, dir, halfArc: (m.arcDeg * Math.PI) / 360 }), { style: "heavy" }),
    });
  },
};

function powerBomb(world, e) {
  const m = e.moves.powerBomb;
  setCooldown(world, e, "powerBomb", m.cooldown);
  const windup = channelOf(e, m.channel) + m.delay;
  startAction(world, e, "powerBomb", [
    {
      name: "charge", seconds: windup,
      onStart: (w, self) => {
        spawnArea(w, {
          source: self, shape: { kind: "circle", x: self.x, y: self.y, r: m.radius }, follow: true, delay: windup,
          damage: enemyDamage(self, m.coef), type: "magic", tags: { skill: "powerBomb" }, style: "heavy",
          knockup: m.knockup, knockback: { dist: m.knockback, time: m.knockbackTime }, hitstop: 0.1,
        });
        emit(w, "enemy.charge", { entityId: self.id, seconds: windup });
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function rage(world, e) {
  const m = e.moves.rage;
  setCooldown(world, e, "rage", m.cooldown);
  startAction(world, e, "rage", [
    {
      name: "charge", seconds: channelOf(e, m.channel),
      onStart: (w, self) => emit(w, "enemy.charge", { entityId: self.id, seconds: channelOf(e, m.channel), rage: true }),
      onEnd: (w, self) => {
        self.speedBonus = m.speedBonus;
        self.speedBonusUntil = w.enemyClock + ticks(m.duration);
        emit(w, "enemy.rage", { entityId: self.id, seconds: m.duration });
      },
    },
  ]);
}
