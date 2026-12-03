// 靛痕庭首領的 pool 1（規格「高難變體區域」用的招式池，docs/spec/INK_ZONE.md §3.3）。
// 規格：普通難度永遠 pool 0；困難／夢魘每輪有 1／2 個區域是高難變體。本作簡化：困難／夢魘難度的靛痕庭首領一律用 pool 1（假設）。
//   A 燧紋守者：燧光步（普攻，光矛）、煙返扇、合紋拳、奔燧
//   B 折鋒游衛：雙鋒迴手（普攻，兩段斬＋隨機後續）、短影移、背切影、返矛印
// 呼叫者：ink_bosses.js（依 world.encounter.scale.hardBoss 選池）。

import { emit, ticks, moveEntity, schedule } from "../world.js";
import { angleTo, dist } from "../geometry.js";
import { nextFloat, range as randRange, int } from "../rng.js";
import { spawnArea, shapeHits } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { hitHeroes } from "../heroes.js";
import { startAction, setCooldown, angleToHero, enemyDamage, enemySpeed } from "./common.js";
import { predictHero, predictionStrength, clampRoom, pullTo, persistentZone } from "./ink_enemies.js";

const DEG = Math.PI / 180;
const dmg = (e, m, coef = m.coef) => ({ damage: enemyDamage(e, coef, m.stat ?? "ad"), type: "magic", element: m.element ?? null });

/** 位移階段（線性；hidden＝隱身，可穿過敵我）。 */
function moveTo(name, seconds, tx, ty, { hidden = false } = {}) {
  return {
    name, seconds,
    onStart: (w, self, a) => { a.data.sx = self.x; a.data.sy = self.y; self.phasing = true; if (hidden) { self.hidden = true; emit(w, "enemy.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: tx, toY: ty, style: "ink" }); } },
    onTick: (w, self, a) => { const k = Math.min(1, a.t / seconds); moveEntity(w, self, a.data.sx + (tx - a.data.sx) * k - self.x, a.data.sy + (ty - a.data.sy) * k - self.y); },
    onEnd: (w, self) => { self.phasing = false; self.hidden = false; },
  };
}

/** 光矛投射物（燧光步）：初速 30 減速到 7，穿透，每目標一次。 */
function lightSpearShot(world, e, x, y, dir, m, power = 1) {
  spawnProjectile(world, {
    source: e, x, y, dir, speed: m.speed, maxSpeed: m.speed, accel: m.accel, minSpeed: m.minSpeed, r: m.radius, maxDist: m.maxDist,
    damage: enemyDamage(e, m.coef, m.stat) * power, type: "magic", element: "light", pierce: true, passWalls: true, style: "inkWave",
    knockback: { dist: m.knockback, time: 0.25 }, tags: { skill: "lightSpear" },
  });
}

// ================================================================ A
export const A_HARD = {
  /** 燧光步（pool 1 普攻）：側移 → 朝預測點擲光矛；狂暴時另有 3 個幻象同時擲矛。 */
  lightSpear(world, e) {
    const m = e.moves.lightSpear;
    setCooldown(world, e, "lightSpear", m.cooldown);
    const a = nextFloat(world.rng) * Math.PI * 2;
    const dest = clampRoom(world, e.x + Math.cos(a) * m.move, e.y + Math.sin(a) * m.move, 2);
    const moveT = Math.max(m.moveTime / e.attackSpeed, 0.4);
    const p0 = predictHero(world, moveT + 0.3, predictionStrength(world));
    startAction(world, e, "lightSpear", [
      moveTo("step", moveT, dest.x, dest.y),
      {
        name: "throw", seconds: 0.25,
        onStart: (w, self) => {
          const dir = angleTo(self.x, self.y, p0.x, p0.y);
          self.dir = dir;
          spawnArea(w, { source: self, visualOnly: true, style: "holy", delay: 0.25, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.maxDist / 2, length: m.maxDist, width: m.radius * 2 } });
          schedule(w, 0.25, (w2) => self.alive && lightSpearShot(w2, self, self.x + Math.cos(dir), self.y + Math.sin(dir), dir, m));
          if (self.raging) for (let i = 0; i < m.phantoms; i++) {
            const h = w.hero, pa = nextFloat(w.rng) * Math.PI * 2;
            const q = clampRoom(w, h.x + Math.cos(pa) * 8, h.y + Math.sin(pa) * 8, 1);
            const aim = predictHero(w, 1.5), oa = nextFloat(w.rng) * Math.PI * 2, od = nextFloat(w.rng) * 3;
            const pdir = angleTo(q.x, q.y, aim.x + Math.cos(oa) * od, aim.y + Math.sin(oa) * od);
            emit(w, "ink.phantom", { x: q.x, y: q.y, dir: pdir, seconds: 1.75, sourceId: self.id });
            spawnArea(w, { source: self, visualOnly: true, style: "holy", delay: 1.5, shape: { kind: "rect", x: q.x, y: q.y, dir: pdir, offset: m.maxDist / 2, length: m.maxDist, width: m.radius * 2 } });
            schedule(w, 1.5, (w2) => self.alive && lightSpearShot(w2, self, q.x, q.y, pdir, m, (self.params.phantomPower ?? 60 / 45)));
          }
        },
      },
      { name: "recover", seconds: 0.55 + m.post * 0.5 },
    ]);
  },

  /** 煙返扇：瞬移到目標身後 → 扇形預警 → 連續 4 段暗傷。 */
  smokeFan(world, e) {
    const m = e.moves.smokeFan, h = world.hero;
    setCooldown(world, e, "smokeFan", m.cooldown);
    const a0 = angleTo(e.x, e.y, h.x, h.y);
    const dest = clampRoom(world, h.x + Math.cos(a0) * 3, h.y + Math.sin(a0) * 3, 2);
    const warn = e.raging ? 0.8 : m.warn;
    const r = m.radius * (e.raging ? 1.2 : 1);
    startAction(world, e, "smokeFan", [
      moveTo("blink", m.blink, dest.x, dest.y, { hidden: true }),
      {
        name: "aim", seconds: m.stand,
        onStart: (w, self) => {
          const dir = angleToHero(w, self); self.dir = dir;
          for (let i = 0; i < m.ticks; i++) spawnArea(w, { source: self, shape: { kind: "arc", x: self.x, y: self.y, r, dir, halfArc: (m.arcDeg / 2) * DEG }, delay: m.stand + warn + i * m.tick, ...dmg(self, m), style: "ink", warn: i === 0, tags: { skill: "smokeFan" }, knockback: { dist: 0.75, time: 0.05 } });
        },
      },
      { name: "fan", seconds: warn + m.ticks * m.tick },
      { name: "recover", seconds: m.post },
    ]);
  },

  /** 合紋拳：扇形拉引把人拉到面前 → 長矩形重拳。 */
  unionFist(world, e) {
    const m = e.moves.unionFist;
    setCooldown(world, e, "unionFist", m.cooldown);
    const dir = angleToHero(world, e);
    e.dir = dir;
    startAction(world, e, "unionFist", [
      {
        name: "channel", seconds: m.channel,
        onStart: (w, self) => spawnArea(w, {
          source: self, shape: { kind: "arc", x: self.x, y: self.y, r: m.pullRadius, dir, halfArc: (m.pullArcDeg / 2) * DEG }, delay: m.channel, ...dmg(self, m, m.pullCoef), style: "holy", tags: { skill: "unionFistPull" },
          onHit: (w2, t) => {
            const px = self.x + Math.cos(dir) * 2.5, py = self.y + Math.sin(dir) * 2.5;
            const pullT = dist(t.x, t.y, px, py) / 23;
            if (pullTo(w2, t, px, py, pullT)) applyStatus(w2, t, "stun", { duration: Math.max(0.1, 1 - pullT), source: self });
            spawnArea(w2, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.length / 2, length: m.length, width: m.width }, delay: m.punchDelay, ...dmg(self, m, m.punchCoef), style: "boss", tags: { skill: "unionFist" }, knockback: { dist: m.knockback, dir, time: 0.25 }, hitstop: 0.1 });
          },
        }),
      },
      { name: "recover", seconds: m.punchDelay + m.post },
    ]);
  },

  /** 奔燧：6 秒霸體衝撞，週期性重新瞄準英雄，身前方盒連續判定。 */
  flintRush(world, e) {
    const m = e.moves.flintRush;
    setCooldown(world, e, "flintRush", m.cooldown);
    const bonus = m.speedBonus * (e.raging ? 1.25 : 1);
    startAction(world, e, "flintRush", [
      { name: "channel", seconds: m.channel, onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, x: self.x, y: self.y, seconds: m.channel }) }, // 畫面：引導光（稽核 B1）
      {
        name: "rush", seconds: m.duration,
        onStart: (w, self, a) => {
          a.data.next = 0; a.data.hit = 0; a.data.dir = angleToHero(w, self);
          // 畫面：整段衝撞期間跟著首領、標出身前判定區的灼燒地面（r＝方框半邊、往前 1.5＝方框中心）
          emit(w, "enemy.rush", { entityId: self.id, x: self.x, y: self.y, dir: a.data.dir, r: m.box / 2, ahead: 1.5, seconds: m.duration });
        },
        onTick: (w, self, a, dt) => {
          if (a.t >= a.data.next) {
            a.data.next = a.t + m.redirect; a.data.dir = angleToHero(w, self);
            self.dir = a.data.dir;
            emit(w, "enemy.dash", { entityId: self.id, x: self.x, y: self.y, dir: a.data.dir, boss: true }); // 畫面：每次重新瞄準的蹬地塵土與殘影
            if (self.raging) for (const t of hitHeroes(w)) if (dist(self.x, self.y, t.x, t.y) < 6.5) applyStatus(w, t, "slow", { duration: 0.5, amount: 0.35 });
          }
          const sp = enemySpeed(w, self) * (1 + bonus) * dt;
          moveEntity(w, self, Math.cos(a.data.dir) * sp, Math.sin(a.data.dir) * sp);
          self.dir = a.data.dir; self.moving = true;
          // 身前方盒碰到的每一位英雄都受傷（a.data.hit＝下一次可以判定的時間，整個方盒共用）
          const struck = a.t >= a.data.hit ? hitHeroes(w).filter((t) => shapeHits({ kind: "rect", x: self.x, y: self.y, dir: a.data.dir, offset: 1.5, length: m.box, width: m.box }, t.x, t.y, t.r)) : [];
          if (struck.length) a.data.hit = a.t + m.tick;
          for (const t of struck) dealDamage(w, { source: self, target: t, base: enemyDamage(self, m.coef, m.stat), type: "magic", tags: { skill: "flintRush" }, knockback: { dist: m.knockback, dir: a.data.dir, time: 0.05 } });
        },
      },
      { name: "recover", seconds: m.post },
    ]);
  },
};

// ================================================================ B
export const B_HARD = {
  /** 雙鋒迴手（pool 1 普攻）：兩段前進斬，之後隨機：結束／後撤突刺／橫掃／躍擊。 */
  twinReturn(world, e) {
    const m = e.moves.twinReturn;
    setCooldown(world, e, "twinReturn", m.cooldown);
    const dir = angleToHero(world, e);
    e.dir = dir;
    const slash = (w, self) => spawnArea(w, { source: self, shape: { kind: "arc", x: self.x, y: self.y, r: m.radius, dir, halfArc: (m.arcDeg / 2) * DEG }, delay: 0.25, ...dmg(self, m), style: "ink", tags: { skill: "twinReturn" }, knockback: { dist: m.knockback, time: 0.25 }, follow: true, hitstop: 0.04 });
    const step = { name: "step", seconds: 0.25, onStart: (w, self, a) => { a.data.prev = 0; slash(w, self); }, onTick: (w, self, a) => { const k = Math.min(1, a.t / 0.25), s = (k - a.data.prev) * m.step; a.data.prev = k; moveEntity(w, self, Math.cos(dir) * s, Math.sin(dir) * s); } };
    const branch = int(world.rng, e.raging ? 5 : 4);
    const tail = [];
    if (branch === 1) {
      // 後撤 7.5 → 追蹤 → 一記長突刺
      const back = clampRoom(world, e.x - Math.cos(dir) * 7.5, e.y - Math.sin(dir) * 7.5, 2);
      tail.push(moveTo("back", 0.75, back.x, back.y), { name: "aim", seconds: 0.75, onTick: (w, self) => { self.dir = angleToHero(w, self); },
        onEnd: (w, self) => spawnArea(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir: self.dir, offset: 10, length: 20, width: 1.5 }, delay: 0.55, ...dmg(self, m, 2), style: "boss", tags: { skill: "twinThrust" }, hitstop: 0.06 }) }, { name: "thrust", seconds: 0.6 });
    } else if (branch === 2) {
      // 預測點橫掃 18×3
      tail.push({ name: "sweep", seconds: 0.8, onStart: (w, self) => {
        const p = predictHero(w, 0.75), sd = dir + Math.PI / 2;
        spawnArea(w, { source: self, shape: { kind: "rect", x: p.x - Math.cos(sd) * m.sweepLength / 2, y: p.y - Math.sin(sd) * m.sweepLength / 2, dir: sd, offset: m.sweepLength / 2, length: m.sweepLength, width: m.sweepWidth }, delay: 0.75, ...dmg(self, m), style: "ink", tags: { skill: "twinSweep" }, knockback: { dist: 2, time: 0.25 } });
        if (self.raging) for (let i = 0; i < 3; i++) { const q = clampRoom(w, p.x + randRange(w.rng, -6, 6), p.y + randRange(w.rng, -6, 6)), qd = nextFloat(w.rng) * Math.PI; spawnArea(w, { source: self, shape: { kind: "rect", x: q.x - Math.cos(qd) * 9, y: q.y - Math.sin(qd) * 9, dir: qd, offset: 9, length: 18, width: 3 }, delay: 0.88, ...dmg(self, m), style: "ink", tags: { skill: "twinSweep" } }); }
      } });
    } else if (branch === 3 || branch === 4) {
      // 躍進 6 格，圓形擊飛
      const a = dir + randRange(world.rng, -45, 45) * DEG;
      const land = clampRoom(world, e.x + Math.cos(a) * 6, e.y + Math.sin(a) * 6, 2);
      const r = m.leapRadius * (e.raging ? 1.4 : 1);
      tail.push({ name: "leapWarn", seconds: 0.01, onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "circle", x: land.x, y: land.y, r }, delay: 0.56, ...dmg(self, m, m.leapCoef), style: "boss", tags: { skill: "twinLeap" }, knockup: 1.5, hitstop: 0.06 }) }, moveTo("leap", 0.55, land.x, land.y));
    }
    startAction(world, e, "twinReturn", [{ name: "channel", seconds: m.channel / e.attackSpeed }, step, { ...step, name: "step2" }, ...tail, { name: "recover", seconds: m.post }]);
  },

  /** 短影移：拉開／接近 → 瞬移到英雄預測點旁（無傷害，重新站位）。 */
  shadowShift(world, e) {
    const m = e.moves.shadowShift, h = world.hero;
    setCooldown(world, e, "shadowShift", m.cooldown);
    const d = dist(e.x, e.y, h.x, h.y), a0 = angleTo(e.x, e.y, h.x, h.y);
    const k = e.raging ? 1.5 : 1;
    const len = randRange(world.rng, m.first[0], m.first[1]) * k;
    const a1 = d >= 9 ? a0 : d < 6 ? a0 + Math.PI : nextFloat(world.rng) * Math.PI * 2;
    const p1 = clampRoom(world, e.x + Math.cos(a1) * len, e.y + Math.sin(a1) * len, 2);
    const p2 = predictHero(world, 0.3), oa = nextFloat(world.rng) * Math.PI * 2;
    const q = clampRoom(world, p2.x + Math.cos(oa) * 1.5, p2.y + Math.sin(oa) * 1.5, 2);
    startAction(world, e, "shadowShift", [
      { name: "channel", seconds: m.channel },
      moveTo("first", len / (m.firstSpeed * (e.raging ? 2 : 1)), p1.x, p1.y),
      moveTo("second", m.second / (e.raging ? 2 : 1), q.x, q.y, { hidden: true }),
      { name: "recover", seconds: 0.25 / (e.raging ? 2 : 1) },
    ]);
  },

  /** 背切影：穿過目標到身後 8 格 → 弧形斬（狂暴另有兩個幻象同步出手）。 */
  backCut(world, e) {
    const m = e.moves.backCut, h = world.hero;
    setCooldown(world, e, "backCut", m.cooldown);
    const a0 = angleTo(e.x, e.y, h.x, h.y);
    const dest = clampRoom(world, h.x + Math.cos(a0) * m.behind, h.y + Math.sin(a0) * m.behind, 2);
    const target = { x: h.x, y: h.y };
    startAction(world, e, "backCut", [
      moveTo("blink", m.blink, dest.x, dest.y, { hidden: true }),
      {
        name: "strike", seconds: m.warn,
        onStart: (w, self) => {
          const dir = angleTo(self.x, self.y, target.x, target.y); self.dir = dir;
          spawnArea(w, { source: self, shape: { kind: "arc", x: self.x, y: self.y, r: m.radius, dir, halfArc: (m.arcDeg / 2) * DEG }, delay: m.warn, ...dmg(self, m), style: "ink", tags: { skill: "backCut" }, knockback: { dist: m.knockback, time: 0.25 }, hitstop: 0.06 });
          if (self.raging) for (const side of [-1, 1]) {
            const pa = dir + Math.PI + side * 120 * DEG;
            const q = clampRoom(w, target.x + Math.cos(pa) * 8, target.y + Math.sin(pa) * 8, 1);
            const pdir = angleTo(q.x, q.y, target.x, target.y);
            emit(w, "ink.phantom", { x: q.x, y: q.y, dir: pdir, seconds: m.warn + 0.3, sourceId: self.id });
            spawnArea(w, { source: self, shape: { kind: "arc", x: q.x, y: q.y, r: m.radius, dir: pdir, halfArc: (m.arcDeg / 2) * DEG }, delay: m.warn, damage: enemyDamage(self, m.coef, m.stat) * (self.params.phantomPower ?? 0.5), type: "magic", style: "ink", tags: { skill: "backCutPhantom" }, knockback: { dist: m.knockback, time: 0.25 } });
          }
        },
      },
      { name: "recover", seconds: 0.55 + m.post * 0.5 },
    ]);
  },

  /** 返矛印：擲矛 → 落地區持續傷害 → 60% 瞬移到矛旁重擊，否則收回。 */
  spearMark(world, e) {
    const m = e.moves.spearMark;
    setCooldown(world, e, "spearMark", m.cooldown);
    const dir = angleToHero(world, e);
    e.dir = dir;
    const end = clampRoom(world, e.x + Math.cos(dir) * m.distance, e.y + Math.sin(dir) * m.distance, 1);
    const r = m.zoneRadius * (e.raging ? 1.5 : 1);
    startAction(world, e, "spearMark", [
      {
        name: "throw", seconds: m.channel,
        onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.distance / 2, length: m.distance, width: m.flyRadius * 2 }, delay: m.channel, ...dmg(self, m, m.flyCoef), style: "ink", tags: { skill: "spearFly" }, knockback: { dist: 1.25, time: 0.15 } }),
        onEnd: (w, self) => {
          emit(w, "ink.spear", { x: end.x, y: end.y });
          const teleport = nextFloat(w.rng) < m.teleportChance;
          persistentZone(w, self, { x: end.x, y: end.y, r, seconds: (teleport ? 2 : m.zoneTicks) * m.zoneTick, tick: m.zoneTick, damage: enemyDamage(self, m.zoneCoef, m.stat), style: "ink", tags: { skill: "spearZone" } });
          self.ai.spearTeleport = teleport;
        },
      },
      {
        name: "decide", seconds: 0.35,
        onEnd: (w, self) => {
          if (!self.ai.spearTeleport) return;
          const land = clampRoom(w, end.x - Math.cos(dir) * 1.2, end.y - Math.sin(dir) * 1.2, 1.5);
          self.action.phases.splice(self.action.index + 1, 0, moveTo("toSpear", 0.3, land.x, land.y, { hidden: true }),
            { name: "slam", seconds: m.slamWarn + 0.4, onStart: (w2, s2) => spawnArea(w2, { source: s2, shape: { kind: "circle", x: land.x, y: land.y, r: m.slamRadius }, delay: m.slamWarn + 0.4, ...dmg(s2, m, m.slamCoef), style: "boss", tags: { skill: "spearSlam" }, knockup: m.knockup, hitstop: 0.1,
              onHit: (w3, t) => applyStatus(w3, t, "slow", { duration: 1.5, amount: 0.3 }) }) });
        },
      },
      { name: "recover", seconds: m.post },
    ]);
  },
};
