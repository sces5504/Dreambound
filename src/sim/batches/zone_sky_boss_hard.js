// 暮星織者 pool 1（困難／夢魘，規格 abilityPools[1]）的招式：巡行星束（普攻）、星躍放射、交織引星、連躍星扇、披星巡獵。
// 規格：portable/NYX_LASER_ATTACK.md、NYX_LINE_ATTACK.md、NYX_PULL_ATTACK.md、NYX_ALT_TELEPORT.md、NYX_STAR_BUFF.md。
// 由 zone_sky_boss.js 的招式池呼叫（HARD[name]）。星躍線、星束、餘波也會被連躍星扇／披星巡獵直接建立。

import { emit } from "../world.js";
import { angleTo, dist } from "../geometry.js";
import { nextFloat, range as randRange, int } from "../rng.js";
import { spawnArea } from "../areas.js";
import { addShield } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { startAction, setCooldown, angleToHero, walkToward, enemySpeed, channelOf } from "../enemies/common.js";
import { predictHero, predictionStrength, pullTo } from "../enemies/ink_enemies.js";
import { DEG, later, useCharge, clampRoom, validPoint, insideCircle, placeAt, movePhase, hitOf, unionStrike } from "./zone_sky_kit.js";
import { cameraCue } from "../cutscene.js"; // 推鏡（鏡頭離開英雄時給英雄無敵）

/** normalize(insideUnitCircle)：隨機單位向量。 */
const unit = (world) => { const a = nextFloat(world.rng) * Math.PI * 2; return { x: Math.cos(a), y: Math.sin(a) }; };

// ---------------------------------------------------------------- 子招（給其他招直接建立）

/** 一條星躍線：從 (x,y) 沿 yaw 的細長尖刺（近似矩形 1.4×18）；0.55 秒後 2×AP 光、從施放者位置往外擊退 3.5。 */
export function lineInstance(world, e, x, y, yaw) {
  const m = e.moves.lineAtk;
  unionStrike(world, e, {
    shapes: [{ kind: "rect", x, y, dir: yaw, offset: m.length / 2, length: m.length, width: m.width }], delay: m.delay, ...hitOf(e, m),
    style: "holy", tags: { skill: "nyxLine" }, knockback: m.knockback, kbTime: 0.25, origin: () => ({ x: e.x, y: e.y }), hitstop: 0.05,
  });
}

/** 星束一顆：落點預警 0.75 秒 → 圓 r1.5 1×AP、擊退 0.75。 */
export function laserShot(world, e, x, y) {
  const m = e.moves.laser;
  const p = clampRoom(world, x, y, 0.5);
  spawnArea(world, { source: e, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: m.delay, ...hitOf(e, m), style: "ink", tags: { skill: "nyxLaser" }, knockback: { dist: m.knockback, time: m.kbTime }, hitstop: 0.02, onResolve: (w) => emit(w, "rmm.stardust", { x: p.x, y: p.y }) });
}

/** 交織引星的餘波：自身暈眩 1.75 秒；預警 0.75＋0.25 秒後圓 r8 2.3×AP 光、擊飛 2。 */
export function afterAtk(world, e, x, y) {
  const m = e.moves.pullAtk;
  const delay = m.afterTelegraph + m.afterDelay;
  spawnArea(world, { source: e, shape: { kind: "circle", x, y, r: m.afterRadius }, delay, ...hitOf(e, m, m.afterCoef), style: "holy", tags: { skill: "nyxPullBurst" }, knockup: m.knockup, hitstop: 0.1, onResolve: (w) => { emit(w, "boss.land", { x, y }); cameraCue(w, { focus: { x, y }, zoom: 1.15, seconds: 0.5 }); } });
  startAction(world, e, "pullAfter", [{ name: "charge", seconds: delay }, { name: "recover", seconds: m.afterPost }]);
}

// ---------------------------------------------------------------- pool 1 招式

export const HARD = {
  /**
   * 巡行星束（普攻）：施放 0.5 → 6（階段 2：12）顆星束，間隔 0.05/攻速，期間分三段移到 5–10 格外（移速 ×0.65）。
   * 落點：35% 目標旁 1.5、否則 25% 預測 0.75 秒後＋1.5、否則固定基準點（開始時自身前方 15 格）半徑 4 內。
   */
  laser(world, e) {
    const m = e.moves.laser;
    setCooldown(world, e, "laser", m.cooldown);
    const A = e.attackSpeed, gap = m.interval / A, endDelay = m.post / A;
    const count = e.ai.laserCount;
    const T = count * gap + endDelay;
    e.dir = angleToHero(world, e);
    const base = clampRoom(world, e.x + Math.cos(e.dir) * m.range, e.y + Math.sin(e.dir) * m.range);
    startAction(world, e, "laser", [
      { name: "windup", seconds: channelOf(e, m.channel) },
      {
        name: "charge", seconds: T,
        onStart: (w, self, a) => {
          a.data.step = -1; a.data.to = null;
          for (let i = 0; i < count; i++) later(self, i * gap, (w2) => {
            const h = w2.hero;
            let p;
            if (nextFloat(w2.rng) < m.nearChance && h.alive) { const u = unit(w2); p = { x: h.x + u.x * m.spread, y: h.y + u.y * m.spread }; }
            else if (nextFloat(w2.rng) < m.predictChance && h.alive) { const q = predictHero(w2, m.delay, randRange(w2.rng, 0.7, 1)), u = unit(w2); p = { x: q.x + u.x * m.spread, y: q.y + u.y * m.spread }; }
            else { const u = unit(w2), r = randRange(w2.rng, 0, m.maxRadius); p = { x: base.x + u.x * r, y: base.y + u.y * r }; }
            laserShot(w2, self, p.x, p.y);
          });
        },
        onTick: (w, self, a, dt) => {
          const step = Math.floor(a.t / (T * 0.33333));
          if (step > a.data.step) { // 規格：跳幀跨多步只移動一次
            a.data.step = step;
            const u = unit(w), r = randRange(w.rng, m.move[0], m.move[1]);
            a.data.to = validPoint(w, self.x + u.x * r, self.y + u.y * r);
          }
          if (a.data.to) walkToward(w, self, a.data.to.x, a.data.to.y, enemySpeed(w, self) * m.speedMult, dt, 0.3);
          self.dir = angleToHero(w, self);
        },
      },
    ]);
  },

  /** 星躍放射：預測位移（0.45 秒、最長 15）→ 放射 6／12 條星躍線（每條轉 105°）＋自身圓 r4；建立 1 秒後自身暈眩 1 秒。 */
  lineAtk(world, e) {
    const m = e.moves.lineAtk;
    useCharge(world, e, "lineAtk");
    const count = e.ai.lineCount;
    const q = predictHero(world, m.dash, Math.min(1, predictionStrength(world) * 2));
    const u = unit(world), j = randRange(world.rng, 0, m.jitter);
    let tx = q.x + u.x * j, ty = q.y + u.y * j;
    const d = dist(e.x, e.y, tx, ty);
    if (d > m.maxDistance) { const a = angleTo(e.x, e.y, tx, ty); tx = e.x + Math.cos(a) * m.maxDistance; ty = e.y + Math.sin(a) * m.maxDistance; }
    const dest = validPoint(world, tx, ty);
    const windup = Math.max(0.05, channelOf(e, m.channel));
    startAction(world, e, "lineAtk", [
      { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, visualOnly: true, style: "holy", delay: windup + m.dash, shape: { kind: "circle", x: dest.x, y: dest.y, r: m.ringRadius } }) },
      movePhase("dash", m.dash, () => dest, {
        onEnd: (w, self) => {
          const yaw0 = nextFloat(w.rng) * 360;
          for (let i = 0; i < count; i++) {
            const yaw = (yaw0 + (360 / count) * i) * DEG;
            lineInstance(w, self, self.x + Math.cos(yaw) * m.forward, self.y + Math.sin(yaw) * m.forward, yaw + m.angleDeg * DEG);
          }
          spawnArea(w, { source: self, shape: { kind: "circle", x: self.x, y: self.y, r: m.ringRadius }, delay: m.delay, ...hitOf(self, m, m.ringCoef), style: "holy", tags: { skill: "nyxLineRing" }, knockback: { dist: m.ringKnockback, time: 0.25 }, hitstop: 0.05, follow: true });
        },
      }),
      { name: "charge", seconds: m.delay }, // 規格：建立後 0.45＋0.55≈1 秒才給自己暈眩 1 秒
      { name: "recover", seconds: m.daze },
    ]);
  },

  /**
   * 交織引星：預測 0.75 秒定方向（目標偏側面就把範圍轉 90°）；兩片相向的長扇形預警 0.75 秒 → 1×AP、把非不可阻擋者拉到身前 2 格並暈眩，
   * 有拉到 → 餘波（r8 光爆）；沒拉到 → 收招 0.75。
   */
  pullAtk(world, e, { direct = false } = {}) {
    const m = e.moves.pullAtk, h = world.hero;
    if (!h.alive) return;
    if (!direct) useCharge(world, e, "pullAtk"); // 連躍星扇直接建立時不動招式充能
    const q = predictHero(world, m.delay, predictionStrength(world));
    const fwd = e.dir, lx = Math.cos(fwd) * (q.x - e.x) + Math.sin(fwd) * (q.y - e.y), ly = -Math.sin(fwd) * (q.x - e.x) + Math.cos(fwd) * (q.y - e.y);
    const axis = Math.abs(ly) > Math.abs(lx) ? fwd + Math.PI / 2 : fwd; // 規格：abs(local.x) > abs(local.z) 轉 90°，等號走 0
    const cx = e.x, cy = e.y, half = m.wedgeHalfDeg * DEG;
    const shapes = [
      { kind: "arc", x: cx - Math.cos(axis) * m.wedgeOffset, y: cy - Math.sin(axis) * m.wedgeOffset, r: m.wedgeRadius, dir: axis, halfArc: half },
      { kind: "arc", x: cx + Math.cos(axis) * m.wedgeOffset, y: cy + Math.sin(axis) * m.wedgeOffset, r: m.wedgeRadius, dir: axis + Math.PI, halfArc: half },
    ];
    let pulled = false;
    const windup = Math.max(0.05, channelOf(e, m.channel));
    startAction(world, e, "pullAtk", [
      { name: "windup", seconds: windup },
      {
        name: "charge", seconds: m.delay + 0.2,
        onStart: (w, self) => unionStrike(w, self, {
          shapes, delay: m.delay, ...hitOf(self, m), element: null, style: "ink", tags: { skill: "nyxPull" }, hitstop: 0.05, origin: () => ({ x: self.x, y: self.y }),
          onHit: (w2, t) => {
            if (t.unstoppable) return; // CC 免疫：只受傷不被拉
            const a = angleTo(self.x, self.y, t.x, t.y);
            const to = validPoint(w2, self.x + Math.cos(a) * m.away, self.y + Math.sin(a) * m.away, 0.4);
            const dur = Math.max(m.total - dist(t.x, t.y, to.x, to.y) / m.pullSpeed, 0.1);
            pullTo(w2, t, to.x, to.y, dur);
            applyStatus(w2, t, "stun", { duration: dur, source: self });
            pulled = true;
          },
          onDone: (w2) => {
            if (pulled) afterAtk(w2, self, self.x, self.y);
            else startAction(w2, self, "pullFail", [{ name: "recover", seconds: m.failPost }]);
          },
        }),
      },
    ]);
  },

  /** 連躍星扇：施放 0.45 → 連躍 1–max 次（每次 0.15 秒隱身＋間隔 0.25）→ 35% 扇形 4 條星躍線、否則 35% 交織引星、否則直接餘波。 */
  altTeleport(world, e) {
    const m = e.moves.altTeleport;
    useCharge(world, e, "altTeleport");
    const n = 1 + int(world.rng, e.ai.altMax); // 規格整數 Range(1, max+1)
    const phases = [{ name: "charge", seconds: channelOf(e, m.channel) }];
    for (let k = 0; k < n; k++) {
      phases.push({
        name: "blink", seconds: m.travel,
        onStart: (w, self) => {
          const h = w.hero, a = angleTo(self.x, self.y, h.x, h.y);
          const dest = validPoint(w, h.x + Math.cos(a) * m.away, h.y + Math.sin(a) * m.away);
          emit(w, "enemy.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: dest.x, toY: dest.y, style: "ink" });
          self.hidden = true; placeAt(w, self, dest.x, dest.y); self.dir = angleTo(self.x, self.y, h.x, h.y);
        },
        onEnd: (w, self) => { self.hidden = false; emit(w, "rmm.stardust", { x: self.x, y: self.y }); },
      });
      if (k < n - 1) phases.push({ name: "windup", seconds: m.gap });
    }
    phases.push({
      name: "recover", seconds: m.post,
      onStart: (w, self) => {
        if (nextFloat(w.rng) < m.lineChance) {
          const step = m.lineAngleDeg / m.lineCount; // −30、−15、0、+15（不含 +30）
          for (let i = 0; i < m.lineCount; i++) lineInstance(w, self, self.x, self.y, self.dir + (-m.lineAngleDeg / 2 + step * i) * DEG);
        } else if (nextFloat(w.rng) < m.pullChance) HARD.pullAtk(w, self, { direct: true });
        else afterAtk(w, self, self.x, self.y);
      },
    });
    startAction(world, e, "altTeleport", phases);
  },

  /**
   * 披星巡獵：施放 1.5 → 護盾 20%、移速 −30%、不可阻擋；1 秒後走向英雄（到約 7.65 秒）、期間不停落星束雨；
   * 0.5 秒起 3 波 × 4 條星躍線（每條 0.35、每波後 1 秒；落點：英雄、預測、或自身 5–15 格，再沿線往回退 10）。
   */
  starBuff(world, e) {
    const m = e.moves.starBuff;
    useCharge(world, e, "starBuff");
    emit(world, "boss.ultimate", { entityId: e.id, kind: "nyxStarBuff" });
    const walkTotal = m.startDelay + m.waves * (m.waveGap + m.waves * m.lineGap) + 0.5; // 規格公式（內項再次用 waveCount）≈7.65
    const seqTotal = 0.5 + m.waves * (m.perWave * m.lineGap + m.waveGap) + m.seqPost; // ≈9.2
    startAction(world, e, "starBuff", [
      { name: "charge", seconds: channelOf(e, m.channel) },
      {
        name: "walk", seconds: seqTotal,
        onStart: (w, self, a) => {
          addShield(w, self, self.maxHp * m.shieldRatio, seqTotal);
          emit(w, "shield", { x: self.x, y: self.y });
          a.data.nextRain = 0;
          let t = 0.5;
          for (let wv = 0; wv < m.waves; wv++) {
            for (let i = 0; i < m.perWave; i++) {
              later(self, t, (w2) => {
                const h = w2.hero;
                const pick = int(w2.rng, 3);
                let p;
                if (pick === 0) p = { x: h.x, y: h.y };
                else if (pick === 1) p = predictHero(w2, 1.5, randRange(w2.rng, 0.7, 1));
                else { const u = unit(w2), r = randRange(w2.rng, 5, 15); p = { x: self.x + u.x * r, y: self.y + u.y * r }; }
                p = validPoint(w2, p.x, p.y);
                const yaw = nextFloat(w2.rng) * Math.PI * 2;
                lineInstance(w2, self, p.x - Math.cos(yaw) * m.lineOffset, p.y - Math.sin(yaw) * m.lineOffset, yaw);
              });
              t += m.lineGap;
            }
            t += m.waveGap;
          }
        },
        onTick: (w, self, a, dt) => {
          if (a.t < m.startDelay || a.t > walkTotal) return;
          const h = w.hero;
          walkToward(w, self, h.x, h.y, enemySpeed(w, self) * (1 + m.speed), dt, self.r + h.r + 0.5);
          if (a.t >= a.data.nextRain) {
            a.data.nextRain = a.t + randRange(w.rng, m.rainInterval[0], m.rainInterval[1]);
            let p;
            if (nextFloat(w.rng) < m.rainChance * 1 && h.alive) { const o = insideCircle(w, m.rainSpread); p = validPoint(w, h.x + o.x, h.y + o.y); }
            else { const o = insideCircle(w, m.rainRange); p = { x: self.x + o.x, y: self.y + o.y }; }
            laserShot(w, self, p.x, p.y);
          }
        },
      },
      { name: "recover", seconds: m.post },
    ]);
  },
};
