// 礦潮穴首領「洞燈司祭」（規格 Mon_DarkCave_BossSeeker，portable/BOSS_SEEKER.md、SEEKER_*.md）與「迴聲幻軀」（SPECIAL_SEEKER_CLONE.md）的 AI。
// 呼叫者：src/sim/batches/zone_darkcave.js（合併進 enemyAi）。資料在 src/content/batches/zone_darkcave.js 的 enemy.lampseer／enemy.echoshade。
// 決策每 0.25 秒（PoolAIUpdate）：
//   1. 六燈辨影進行中 → 只追擊；熄燈獵場進行中 → 什麼都不做。
//   2. 上次閃身後生命又掉 ≥10%：生命 < 50% 雙重移燈；否則普通池「移燈閃身」、困難池「受擊替燈」（能放才放）。
//   3. 招式池依序（每項機率 1×dt、生命條件嚴格在範圍內）：熄燈獵場(<40%)、六燈辨影(<75%)、赤燈裂地／五芒燈陣(<75%)、逐影青燈／紫燈湧域。
//   4. 都沒有：普攻「落燈連射」（射程 40）並追擊。
// 規格沒有靛痕庭那種相位無敵；「換相位」＝招式池依生命比例解鎖（e.ai.stage：0 開場、1 <75%、2 <50%、3 <40%）。
// 困難／夢魘（world.encounter.scale.hardBoss）用 pool 1。假設：多邊形判定以矩形／圓近似；預測點的 float32 數值搜尋以運動學解近似。

import { emit, ticks, moveEntity, enemiesOf } from "../world.js";
import { angleTo, dist, clamp } from "../geometry.js";
import { nextFloat, range as randRange, int } from "../rng.js";
import { spawnArea, shapeHits, cancelArea } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage, killEntity } from "../combat.js";
import { applyStatus, applyElement } from "../statuses.js";
import { startCutscene } from "../cutscene.js";
import { startAction, ready, setCooldown, angleToHero, walkToward, inRange, enemyDamage, postOf, channelOf, enemySpeed, createEnemy } from "../enemies/common.js";
import { predictHero, clampRoom } from "../enemies/ink_enemies.js";

const THINK = 0.25;
const DEG = Math.PI / 180;
const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
const frac = (e) => e.hp / e.maxHp;
const hardPool = (world) => !!world.encounter?.scale?.hardBoss;
const specialMult = (world) => world.encounter?.scale?.specialSkill ?? 0.25; // 規格 GetSpecialSkillChanceMultiplier（普通 0.25）
const roomParams = (world) => world.content.get(world.roomId)?.params ?? {};
const roomCenter = (world) => roomParams(world).center ?? { x: world.room.w / 2, y: world.room.h / 2 };
const hitOf = (e, m, coef = m.coef) => ({ damage: enemyDamage(e, coef, m.stat ?? "ap"), type: "magic", element: m.element ?? null });

/** Unity Mathf.RoundToInt：半整數取偶數。 */
export function roundHalfEven(x) {
  const f = Math.floor(x), d = x - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}
/** insideUnitSphere 的水平投影（拒絕取樣）。 */
function insideSphereXY(rng) {
  for (;;) {
    const x = nextFloat(rng) * 2 - 1, y = nextFloat(rng) * 2 - 1, z = nextFloat(rng) * 2 - 1;
    if (x * x + y * y + z * z <= 1) return { x, y };
  }
}
function insideCircle(rng) {
  const a = nextFloat(rng) * Math.PI * 2, r = Math.sqrt(nextFloat(rng));
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}

// ---------------------------------------------------------------- 共用小工具

/** 消失（規格 Disappear）：隱藏模型、不可選取、無碰撞。 */
function vanish(e) { e.hidden = true; e.hittable = false; e.phasing = true; }
function reveal(e) { e.hidden = false; e.hittable = true; e.phasing = false; }

/** 友方位移（不吃移速、跨地形、EaseOutQuad）：preUpdate 每 tick 推進，跟招式階段無關。 */
function slide(world, e, tx, ty, secs) {
  const p = clampRoom(world, tx, ty, 1);
  e.ai.slide = { sx: e.x, sy: e.y, tx: p.x, ty: p.y, start: world.enemyClock, dur: Math.max(1, ticks(secs)) };
}
function stepSlide(world, e) {
  const s = e.ai.slide;
  if (!s) return;
  const k = easeOutQuad(Math.min(1, (world.enemyClock - s.start) / s.dur));
  e.x = s.sx + (s.tx - s.sx) * k; e.y = s.sy + (s.ty - s.sy) * k;
  if (k >= 1) { e.ai.slide = null; moveEntity(world, e, 0, 0); }
}

/** 首領自己的延遲工作（敵方時鐘；首領死亡或過場暫停時一起停）。 */
function later(world, e, secs, fn) { (e.ai.jobs = e.ai.jobs ?? []).push({ at: world.enemyClock + ticks(secs), fn }); }
function runJobs(world, e) {
  const jobs = e.ai.jobs;
  if (!jobs?.length) return;
  const due = jobs.filter((j) => j.at <= world.enemyClock);
  if (!due.length) return;
  e.ai.jobs = jobs.filter((j) => j.at > world.enemyClock);
  for (const j of due) j.fn(world);
}

/**
 * 多塊形狀的單次判定（叉形、外環）：每塊各自畫預警，到時間由「載體」區域統一判定（每個目標最多一次）。
 * 載體是看不見的區域（放在房間外、不顯示預警），用它的 onResolve 在同一個敵方時鐘時間點判定；施放者死了會一起取消。
 */
function customStrike(world, e, { telegraphs, delay, test, hit, tag }) {
  for (const t of telegraphs) spawnArea(world, { source: e, visualOnly: true, style: t.style, delay, shape: t.shape });
  spawnArea(world, {
    source: e, warn: false, delay, damage: 0, shape: { kind: "circle", x: -999, y: -999, r: 0.01 },
    onResolve: (w) => {
      for (const t of telegraphs) if (t.style !== "safe") emit(w, "area.hit", { areaId: 0, shape: t.shape, style: t.style, team: "enemy", tag });
      for (const target of enemiesOf(w, e.team)) {
        if (!test(target)) continue;
        dealDamage(w, { source: e, target, base: hit.damage, type: "magic", element: hit.element ?? null, tags: { skill: tag }, origin: hit.origin, knockback: hit.knockback ?? null, hitstop: hit.hitstop ?? 0.04 });
      }
    },
  });
}

// ---------------------------------------------------------------- 充能（赤燈裂地 3 充能、紫燈湧域 2 充能）

function canCast(world, e, name) {
  const m = e.moves[name];
  if (!m) return false;
  if (!m.charges) return ready(world, e, name);
  const c = e.charges;
  if (c[name] === undefined) c[name] = m.charges;
  const pending = e.ai.recharge?.[name];
  if (pending !== undefined && world.enemyClock >= pending) { c[name] = m.charges; delete e.ai.recharge[name]; } // 每次補滿（規格每次補 3／2＝上限）
  return c[name] > 0 && world.enemyClock >= (e.ai.minDelay?.[name] ?? 0);
}
function consume(world, e, name) {
  const m = e.moves[name];
  if (!m.charges) { setCooldown(world, e, name, m.cooldown); return; }
  e.charges[name]--;
  e.ai.recharge = e.ai.recharge ?? {};
  if (e.ai.recharge[name] === undefined) e.ai.recharge[name] = world.enemyClock + ticks(m.cooldown);
  if (m.minimumDelay) (e.ai.minDelay = e.ai.minDelay ?? {})[name] = world.enemyClock + ticks(m.minimumDelay);
}

// ================================================================ 落燈連射（首領與幻軀共用的普攻）

/** 每波發數：>半血 4、正好半血 6、<半血 7；幻軀或六燈辨影中固定 1。 */
export function volleyPerWave(e, m) {
  if (e.behavior === "caveEchoshade" || e.ai.hallucinating) return m.perWaveHallucinating;
  const f = frac(e);
  let n = m.perWave;
  if (f < 0.5) n++;
  if (f <= 0.5) n = Math.floor(n * 1.5);
  return n;
}

function lanternVolley(world, e) {
  const m = e.moves.attack;
  setCooldown(world, e, "attack", m.cooldown);
  const waves = roundHalfEven(randRange(world.rng, m.waves[0], m.waves[1]));
  const per = volleyPerWave(e, m);
  const dur = waves * m.waveGap + m.postDaze;
  const cast = channelOf(e, m.channel);
  e.dir = angleToHero(world, e);
  startAction(world, e, "attack", [
    { name: "windup", seconds: cast, onStart: (w, self) => emit(w, "enemy.charge", { entityId: self.id, seconds: cast }) },
    {
      name: "charge", seconds: dur,
      onStart: (w, self, a) => { a.data.wave = 0; a.data.unst = self.unstoppable; self.unstoppable = true; },
      onTick: (w, self, a) => {
        while (a.data.wave < waves && a.t >= a.data.wave * m.waveGap) {
          a.data.wave++;
          if (!w.hero.alive) { a.data.wave = waves; break; } // 目標失效：跳出
          for (let i = 0; i < per; i++) lanternShot(w, self, m);
        }
      },
      onEnd: (w, self, a) => { self.unstoppable = a.data.unst; },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 一發落燈：預測落點＋5.5 散布 → 拋射（初速 5、加速 150、上限 300）→ 落地 0.9 秒後爆炸 r2.4。 */
function lanternShot(world, e, m) {
  const h = world.hero;
  const d0 = dist(e.x, e.y, h.x, h.y);
  // 規格以數值搜尋估計命中時間；本作用運動學解 d = 5u + 75u²（u＝t − 0.25）近似
  const u = (-m.speed + Math.sqrt(m.speed * m.speed + 2 * m.accel * Math.max(0, d0 - m.front))) / m.accel;
  const p0 = predictHero(world, m.predictDelay + u, 1);
  const off = insideSphereXY(world.rng);
  const p = clampRoom(world, p0.x + off.x * m.scatter, p0.y + off.y * m.scatter, 0.8);
  const dir = angleTo(e.x, e.y, p.x, p.y);
  const sx = e.x + Math.cos(dir) * Math.min(m.front, dist(e.x, e.y, p.x, p.y) * 0.5), sy = e.y + Math.sin(dir) * Math.min(m.front, dist(e.x, e.y, p.x, p.y) * 0.5);
  const fd = dist(sx, sy, p.x, p.y);
  const flight = (-m.speed + Math.sqrt(m.speed * m.speed + 2 * m.accel * fd)) / m.accel;
  // 燈彈外觀（不判定）
  spawnProjectile(world, { source: e, x: sx, y: sy, dir, speed: m.speed, maxSpeed: m.maxSpeed, accel: m.accel, r: 0.2, maxDist: fd, passWalls: true, style: "bossBolt", onHitRaw: () => false });
  // 落點預警（空中亮點連成落點）→ 延遲爆炸
  spawnArea(world, { source: e, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: flight + m.explodeDelay, ...hitOf(e, m), style: "ink", tags: { skill: "lanternVolley" }, knockback: { dist: m.knockback, time: m.knockbackTime }, hitstop: 0.02 });
}

// ================================================================ 移燈閃身（含雙重移燈、替燈、辨影結束的回中央）

/** 選閃身落點：房間節點 > 1 個時排除最近的、從其餘均勻抽；否則原地。 */
function blinkDest(world, e) {
  const pts = roomParams(world).blinkPoints ?? [];
  if (pts.length <= 1) return { x: e.x, y: e.y };
  let nearest = 0;
  pts.forEach((p, i) => { if (dist(p.x, p.y, e.x, e.y) < dist(pts[nearest].x, pts[nearest].y, e.x, e.y)) nearest = i; });
  const others = pts.filter((_, i) => i !== nearest);
  return others[int(world.rng, others.length)];
}

/** 一次閃身的階段：隱形、不可選取，secs 秒 EaseOutQuad 移到落點；結束重置普攻冷卻。 */
function blinkPhase(world, e, dest, secs, total = secs) {
  return {
    name: "blink", seconds: total,
    onStart: (w, self, a) => {
      const d = dest ?? blinkDest(w, self);
      a.data.sx = self.x; a.data.sy = self.y; a.data.d = d;
      if (self.behavior === "caveSeeker") self.ai.lastBlinkHp = frac(self); // UpdateBlinkHealth
      vanish(self);
      emit(w, "enemy.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: d.x, toY: d.y, style: "ink" });
    },
    onTick: (w, self, a) => {
      const k = easeOutQuad(Math.min(1, a.t / secs));
      self.x = a.data.sx + (a.data.d.x - a.data.sx) * k; self.y = a.data.sy + (a.data.d.y - a.data.sy) * k;
      if (k >= 1 && self.hidden) { reveal(self); moveEntity(w, self, 0, 0); setCooldown(w, self, "attack", 0); }
    },
    onEnd: (w, self) => { if (self.hidden) { reveal(self); moveEntity(w, self, 0, 0); setCooldown(w, self, "attack", 0); } },
  };
}

const MOVES = {
  blink(world, e) {
    const m = e.moves.blink;
    consume(world, e, "blink");
    startAction(world, e, "blink", [{ name: "windup", seconds: m.channel }, blinkPhase(world, e, null, m.duration)]);
  },

  blinkBarrage(world, e) {
    const m = e.moves.blinkBarrage, b = e.moves.blink;
    consume(world, e, "blinkBarrage");
    const phases = [{ name: "windup", seconds: m.channel }];
    for (let i = 0; i < m.count; i++) phases.push(blinkPhase(world, e, null, b.duration, m.interval));
    startAction(world, e, "blinkBarrage", phases);
  },

  /** 受擊替燈（pool 1）：武裝後每次受傷 10% 觸發（沒有時限）。 */
  substitution(world, e) {
    const m = e.moves.substitution;
    consume(world, e, "substitution");
    e.ai.subArmed = true;
    startAction(world, e, "substitution", [{ name: "windup", seconds: m.channel, onStart: (w, self) => emit(w, "enemy.charge", { entityId: self.id, seconds: 0.4 }) }]);
  },

  // ---------------------------------------------------------------- pool 0
  /** 赤燈裂地：施放點（目標當下位置）圓 r6，暗＋火、暈眩 1 秒。3 充能會連放。 */
  redFissure(world, e) {
    const m = e.moves.redFissure;
    consume(world, e, "redFissure");
    const h = world.hero, p = clampRoom(world, h.x, h.y, 0.5);
    const cast = channelOf(e, m.channel);
    e.dir = angleTo(e.x, e.y, p.x, p.y);
    startAction(world, e, "redFissure", [
      {
        name: "windup", seconds: cast,
        onStart: (w, self) => spawnArea(w, {
          source: self, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: cast + m.delay, ...hitOf(self, m), style: "boss", tags: { skill: "redFissure" }, hitstop: 0.08,
          onHit: (w2, t) => { applyElement(w2, t, "fire", 1, self); applyStatus(w2, t, "stun", { duration: m.stun, source: self }); },
          onResolve: (w2) => emit(w2, "camera.cue", { focus: { x: p.x, y: p.y }, zoom: 1.08, seconds: 0.35 }),
        }),
      },
      { name: "recover", seconds: postOf(e, m.post) },
    ]);
  },

  /** 逐影青燈：慢速追蹤光球，碰到或 4 秒後爆炸（越晚爆越大）。 */
  greenOrb(world, e) {
    const m = e.moves.greenOrb;
    consume(world, e, "greenOrb");
    const cast = channelOf(e, m.channel);
    startAction(world, e, "greenOrb", [
      {
        name: "windup", seconds: cast,
        onStart: (w, self) => { self.dir = angleToHero(w, self); emit(w, "enemy.charge", { entityId: self.id, seconds: cast }); },
        onEnd: (w, self) => {
          const dir = angleToHero(w, self);
          const orb = spawnProjectile(w, {
            source: self, x: self.x + Math.cos(dir) * 1.2, y: self.y + Math.sin(dir) * 1.2, dir, speed: m.speed, maxSpeed: m.speed, accel: m.accel, minSpeed: m.minSpeed,
            r: m.r, maxDist: m.speed * m.life + 1, passWalls: true, homingId: w.hero.id, turnRate: 12, style: "spit",
            onHitRaw: (w2) => { orbExplode(w2, self, orbRef.p, m); return false; }, // 自己結束投射物（避免重複 projectile.end）
          });
          const orbRef = { p: orb };
          orb.bornClock = w.enemyClock;
          // 預警：跟著光球的爆炸範圍（最大 r5）
          orb.warnArea = spawnArea(w, { source: orb, visualOnly: true, follow: true, style: "heavy", delay: m.life + 0.05, shape: { kind: "circle", x: orb.x, y: orb.y, r: m.radius } });
          (self.ai.orbs = self.ai.orbs ?? []).push(orb);
        },
      },
      { name: "recover", seconds: postOf(e, m.post) },
    ]);
  },

  // ---------------------------------------------------------------- pool 1
  /** 五芒燈陣：5 道主段（每 72°）→ 從末端延伸的叉形子段。預警從施法開始就畫出來（命中時間照規格）。 */
  yellowDiagram(world, e) {
    const m = e.moves.yellowDiagram;
    consume(world, e, "yellowDiagram");
    const h = world.hero, p = clampRoom(world, h.x, h.y, 0.5);
    const cast = channelOf(e, m.channel);
    const start = int(world.rng, 360);
    e.dir = angleTo(e.x, e.y, p.x, p.y);
    startAction(world, e, "yellowDiagram", [
      {
        name: "windup", seconds: cast,
        onStart: (w, self) => {
          for (let i = 0; i < m.count; i++) {
            const dir = (start + 72 * i) * DEG;
            const kb = { dist: m.knockback, dir, time: m.knockbackTime };
            // 主段：矩形 1.5×7，中心前移 3
            spawnArea(w, { source: self, shape: { kind: "rect", x: p.x, y: p.y, dir, offset: m.mainOffset, length: m.mainLength, width: m.mainWidth }, delay: cast + m.delay, ...hitOf(self, m), style: "holy", tags: { skill: "yellowDiagram" }, knockback: kb, hitstop: 0.03 });
            // 子段：十頂點叉形（中叉＋左右斜叉，近似成三個矩形，同一目標只算一次）
            const bx = p.x + Math.cos(dir) * m.forward, by = p.y + Math.sin(dir) * m.forward;
            forkStrike(w, self, bx, by, dir, cast + m.delay * 2, { ...hitOf(self, m), knockback: kb });
          }
        },
      },
      { name: "recover", seconds: postOf(e, m.post) },
    ]);
  },

  /** 紫燈湧域：施放點大圓 → 3.5 秒內一波波小圓落點（偶爾瞄準預測位置）。 */
  purpleOrb(world, e) {
    const m = e.moves.purpleOrb;
    consume(world, e, "purpleOrb");
    const h = world.hero, c = clampRoom(world, h.x, h.y, 0.5);
    const cast = channelOf(e, m.channel);
    e.dir = angleTo(e.x, e.y, c.x, c.y);
    startAction(world, e, "purpleOrb", [
      {
        name: "windup", seconds: cast,
        onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "circle", x: c.x, y: c.y, r: m.radius }, delay: cast, damage: enemyDamage(self, m.coef, m.stat), type: "magic", style: "ink", tags: { skill: "purpleOrb" }, knockback: { dist: m.knockback, time: m.knockbackTime }, hitstop: 0.06 }),
        onEnd: (w, self) => {
          // 迴圈：先等 0.5；每波抽浮點 Range(1, 3) 取 ceil 發（2 或 3），每發後等 0.075，波後等 0.15–0.45；只在每波開始檢查 timer < 3.5
          let t = m.firstDelay, timer = 0;
          while (timer < m.duration) {
            const v = randRange(w.rng, m.count[0], m.count[1] + 1);
            for (let i = 0; i < v; i++) { later(w, self, t, (w2) => purpleChild(w2, self, c, m)); t += m.shotGap; timer += m.shotGap; }
            const gap = randRange(w.rng, m.waveGap[0], m.waveGap[1]);
            t += gap; timer += gap;
          }
        },
      },
      { name: "recover", seconds: postOf(e, m.post) },
    ]);
  },

  /** 六燈辨影：消失 → 中央半徑 8 依序現身 6 席（1 真 5 幻）→ 等到幻軀全滅或真身被打掉 >12%。 */
  hallucination(world, e) {
    const m = e.moves.hallucination;
    setCooldown(world, e, "hallucination", 9999); // 實例存活鎖冷卻（結束時才開始算 50 秒）
    const c = roomCenter(world);
    const phases = [
      { name: "windup", seconds: m.channel, onStart: (w, self) => emit(w, "enemy.charge", { entityId: self.id, seconds: m.channel }) },
      {
        name: "vanish", seconds: m.disappear - 0.25,
        onStart: (w, self) => {
          vanish(self);
          emit(w, "boss.ultimate", { entityId: self.id, kind: "hallucination" });
          emit(w, "enemy.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: c.x, toY: c.y, style: "ink" });
          emit(w, "camera.cue", { focus: { x: c.x, y: c.y }, zoom: 0.88, seconds: 3 });
        },
        onEnd: (w, self, a) => {
          // 本體傳送到中央半徑 8 的隨機角度，朝向中央
          const ang = nextFloat(w.rng) * 360 * DEG;
          self.ai.seatAngle = ang;
          self.x = c.x + Math.cos(ang) * m.ring; self.y = c.y + Math.sin(ang) * m.ring;
          self.dir = angleTo(self.x, self.y, c.x, c.y);
        },
      },
      { name: "gather", seconds: 0.25, onEnd: (w, self) => { self.ai.realSeat = int(w.rng, m.seats); self.ai.clones = []; self.ai.seatAng = self.ai.seatAngle; } },
    ];
    for (let i = 0; i < m.seats; i++) {
      phases.push({
        name: "rise", seconds: m.seatGap,
        onStart: (w, self) => {
          if (i === self.ai.realSeat) {
            // 本體現身（保持剛剛傳送的角度），向外 4 格位移
            reveal(self);
            const a = self.ai.seatAngle;
            slide(w, self, c.x + Math.cos(a) * (m.ring + m.push), c.y + Math.sin(a) * (m.ring + m.push), m.disp);
            emit(w, "ink.phantom", { x: self.x, y: self.y, dir: self.dir, seconds: 0.6, sourceId: self.id });
            return;
          }
          self.ai.seatAng += (2 * Math.PI) / m.seats;
          const a = self.ai.seatAng;
          const cl = spawnClone(w, self, c.x + Math.cos(a) * m.ring, c.y + Math.sin(a) * m.ring, m.cloneThreshold, m.disp + 1);
          slide(w, cl, c.x + Math.cos(a) * (m.ring + m.push), c.y + Math.sin(a) * (m.ring + m.push), m.disp);
          cl.dir = angleTo(cl.x, cl.y, c.x, c.y);
          self.ai.clones.push(cl.id);
          emit(w, "ink.phantom", { x: cl.x, y: cl.y, dir: cl.dir, seconds: 0.6, sourceId: self.id });
        },
      });
    }
    phases.push({
      // 六席都出現後才記錄基準生命；之後由 preUpdate 每 0.25 秒檢查
      name: "daze", seconds: 0.6,
      onStart: (w, self) => { self.ai.hallucinating = true; self.ai.realStart = frac(self); self.ai.nextCheck = w.enemyClock + ticks(m.checkGap); },
    });
    startAction(world, e, "hallucination", phases);
  },

  /** 熄燈獵場：隱身 2.5 秒 → 4 輪（傳送到目標身後 → 假動作 → 真攻擊）→ 回房間中央。 */
  tunnelVision(world, e) {
    const m = e.moves.tunnelVision;
    setCooldown(world, e, "tunnelVision", 9999); // 實例存活鎖冷卻
    const hard = hardPool(world);
    const rounds = m.baseCount + m.perPlayer * 1; // 單人：2＋2×1＝4 輪
    const phases = [
      { name: "windup", seconds: m.channel, onStart: (w, self) => { self.ai.tunnel = true; emit(w, "enemy.charge", { entityId: self.id, seconds: m.channel }); } },
      {
        name: "vanish", seconds: m.initDelay,
        onStart: (w, self) => {
          vanish(self);
          w.flags.darkness = 1; // 規格：全場變暗、只剩玩家身邊的光（顯示層 lighting.js 讀 world.flags.darkness）
          emit(w, "boss.ultimate", { entityId: self.id, kind: "tunnelVision" });
          emit(w, "camera.cue", { focus: "hero", zoom: 1.22, seconds: 2.4 });
        },
      },
    ];
    // 每輪的階段在上一輪進行時才補上（假動作次數、等待都在當下抽）
    const pushRound = (a, round) => {
      const P = a.phases;
      P.push(seekPhase(world, e, m), { name: "appear", seconds: 0.01, onStart: (w, self, a2) => {
        reveal(self);
        const fakes = specialMult(w) < m.specialBelow && nextFloat(w.rng) < m.fakeChance ? int(w.rng, m.maxFake + 1) : 0;
        const ins = [];
        for (let f = 0; f < fakes; f++) {
          if (f > 0) ins.push({ name: "hide", seconds: 0.01, onStart: (_w, s) => vanish(s) }, seekPhase(w, self, m), { name: "appear", seconds: 0.01, onStart: (_w, s) => reveal(s) });
          ins.push(
            { name: "windup", seconds: randRange(w.rng, m.fakeWait[0], m.fakeWait[1]), onStart: (w3, s) => { s.dir = angleToHero(w3, s); emit(w3, "enemy.charge", { entityId: s.id, seconds: 0.4 }); } },
            { name: "hide", seconds: randRange(w.rng, m.fakeHide[0], m.fakeHide[1]), onStart: (_w, s) => vanish(s), onEnd: (_w, s) => reveal(s) },
          );
        }
        ins.push(realAttackPhase(w, self, m, round, hard));
        if (round < rounds - 1) {
          ins.push({ name: "linger", seconds: randRange(w.rng, m.disappearDelay[0], m.disappearDelay[1]) + (hard ? m.hardExtraDelay : 0) });
          ins.push({ name: "hide", seconds: randRange(w.rng, m.appearDelay[0], m.appearDelay[1]), onStart: (_w, s) => vanish(s), onEnd: (w3, s, a3) => pushRound(a3, round + 1) });
        } else {
          ins.push({ name: "linger", seconds: m.endDelay });
          ins.push(blinkPhase(w, self, roomCenter(w), e.moves.blink.duration));
          ins.push({ name: "daze", seconds: m.postDaze, onStart: (w3, s) => endTunnel(w3, s) });
        }
        a2.phases.splice(a2.index + 1, 0, ...ins);
      } });
      return P;
    };
    phases[1].onEnd = (w, self, a) => pushRound(a, 0);
    startAction(world, e, "tunnelVision", phases);
  },
};

function endTunnel(world, e) {
  e.ai.tunnel = false;
  world.flags.darkness = 0;
  reveal(e);
  setCooldown(world, e, "tunnelVision", e.moves.tunnelVision.cooldown);
}

/** 熄燈獵場：選目標並傳送到「目標 1 秒預測點 × 隨機強度 ＋ 目標面向旋轉 120–240° × 3」（仍隱身），0.15 秒後現身。 */
function seekPhase(world, e, m) {
  return {
    name: "seek", seconds: m.appear,
    onStart: (w, self) => {
      const h = w.hero;
      if (!h.alive) return;
      const yaw = randRange(w.rng, m.yaw[0], m.yaw[1]) * DEG;
      const strength = nextFloat(w.rng);
      const p = predictHero(w, 1, strength);
      const f = (h.dir ?? 0) + yaw;
      const q = clampRoom(w, p.x + Math.cos(f) * m.behind, p.y + Math.sin(f) * m.behind, 1);
      self.x = q.x; self.y = q.y;
      moveEntity(w, self, 0, 0);
      self.dir = angleToHero(w, self);
    },
  };
}

/** 熄燈獵場的真攻擊：普通池爪擊；困難池在前方 6 格放內圈（r7.5）或外環（5–40）。 */
function realAttackPhase(world, e, m, round, hard) {
  if (!hard) {
    return {
      name: "windup", seconds: m.clawDelay + 0.2,
      onStart: (w, self) => {
        const dir = (self.dir = angleToHero(w, self));
        // 六頂點爪形（y −1.1～5、寬約 ±3）近似成矩形 4.6×6.1
        spawnArea(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: 1.95, length: 6.1, width: 4.6 }, delay: m.clawDelay, damage: enemyDamage(self, m.clawCoef, m.stat), type: "magic", element: m.element, style: "ink", tags: { skill: "tunnelClaw" }, knockback: { dist: m.clawKnockback, dir, time: m.clawKnockbackTime }, hitstop: 0.08 });
      },
    };
  }
  const s = m.second;
  return {
    name: "windup", seconds: s.outerDelay + 0.2,
    onStart: (w, self) => {
      const dir = (self.dir = angleToHero(w, self));
      const inner = nextFloat(w.rng) < 0.5; // 每次先消耗亂數，再強制首輪內圈、次輪外環
      const useInner = round === 0 ? true : round === 1 ? false : inner;
      const px = self.x + Math.cos(dir) * s.distance, py = self.y + Math.sin(dir) * s.distance;
      const p = { x: px, y: py };
      const hit = hitOf(self, { ...s, stat: m.stat, element: m.element });
      if (useInner) {
        spawnArea(w, { source: self, shape: { kind: "circle", x: p.x, y: p.y, r: s.innerRadius }, delay: s.innerDelay, ...hit, style: "ink", tags: { skill: "tunnelInner" }, hitstop: 0.08 }); // 規格：沒有傷害來源點，擊退不生效
      } else {
        outerRingStrike(w, self, p, s, hit);
      }
    },
  };
}

/** 熄燈獵場 pool 1 外環：半徑 5–40 的環（預警＝大圓＋安全圈 r5），碰到環的目標受傷。 */
export function outerRingStrike(world, e, p, s, hit) {
  customStrike(world, e, {
    telegraphs: [{ shape: { kind: "circle", x: p.x, y: p.y, r: s.outerOuter }, style: "ink" }, { shape: { kind: "circle", x: p.x, y: p.y, r: s.outerInner }, style: "safe" }],
    delay: s.outerDelay, hit, tag: "tunnelOuter",
    test: (t) => { const d = dist(t.x, t.y, p.x, p.y); return d + t.r > s.outerInner && d - t.r < s.outerOuter; },
  });
}

/** 五芒燈陣的一份叉形子段（三塊矩形、同一目標一次）。 */
export function forkStrike(world, e, bx, by, dir, delay, hit) {
  const parts = forkParts(bx, by, dir);
  customStrike(world, e, { telegraphs: parts.map((shape) => ({ shape, style: "holy" })), delay, test: (t) => parts.some((sh) => shapeHits(sh, t.x, t.y, t.r)), hit, tag: "yellowDiagramFork" });
}

/** 叉形子段的三塊（局部座標：中叉 x±0.75、y −0.5～9.5；左右斜叉從 (±0.75, 1.62) 斜出約 50° 到 (±7.3, 7.1)）。 */
function forkParts(bx, by, dir) {
  const side = dir + Math.PI / 2;
  const at = (lx, ly) => ({ x: bx + Math.cos(dir) * ly + Math.cos(side) * lx, y: by + Math.sin(dir) * ly + Math.sin(side) * lx });
  const parts = [{ kind: "rect", x: bx, y: by, dir, offset: 4.5, length: 10, width: 1.5 }];
  for (const s of [-1, 1]) {
    const o = at(s * 0.75, 1.62);
    const ang = dir + s * Math.atan2(6.55, 5.48);
    parts.push({ kind: "rect", x: o.x, y: o.y, dir: ang, offset: 4.3, length: 8.6, width: 1.5 });
  }
  return parts;
}

function purpleChild(world, e, c, m) {
  const off = insideCircle(world.rng);
  let p = { x: c.x + off.x * m.scatter, y: c.y + off.y * m.scatter };
  const h = world.hero;
  if (h.alive && dist(h.x, h.y, c.x, c.y) <= m.scatter && nextFloat(world.rng) <= m.targetChance) {
    const q = predictHero(world, m.predict, 1);
    const dq = dist(q.x, q.y, c.x, c.y);
    // 規格原式：超過半徑時是 center＋normalize(center−prediction)×8（落在相反側）
    p = dq <= m.scatter ? q : { x: c.x + ((c.x - q.x) / dq) * m.scatter, y: c.y + ((c.y - q.y) / dq) * m.scatter };
  }
  const j = insideCircle(world.rng);
  p = clampRoom(world, p.x + j.x * m.jitter, p.y + j.y * m.jitter, 0.3);
  spawnArea(world, { source: e, shape: { kind: "circle", x: p.x, y: p.y, r: m.childRadius }, delay: m.childDelay, damage: enemyDamage(e, m.childCoef, m.stat), type: "magic", element: m.element, style: "ink", tags: { skill: "purpleOrbChild" }, hitstop: 0.02 });
}

function orbExplode(world, e, orb, m) {
  if (!orb || orb.exploded) return;
  orb.exploded = true;
  const age = (world.enemyClock - orb.bornClock) / 60;
  const strength = 0.5 + 0.5 * clamp(age / m.life, 0, 1);
  if (orb.warnArea) cancelArea(world, orb.warnArea);
  if (orb.alive) { orb.alive = false; emit(world, "projectile.end", { projId: orb.id, style: orb.style, x: orb.x, y: orb.y, reason: "hit", team: orb.team }); }
  spawnArea(world, { source: e, shape: { kind: "circle", x: orb.x, y: orb.y, r: m.radius * strength }, delay: m.delay, damage: enemyDamage(e, m.coef, m.stat) * strength, type: "magic", style: "heavy", tags: { skill: "greenOrb" }, knockback: { dist: m.knockback, time: m.knockbackTime }, hitstop: 0.06 });
  emit(world, "camera.cue", { focus: { x: orb.x, y: orb.y }, zoom: 1.06, seconds: 0.3 });
}

/** 生成迴聲幻軀：生命＝首領當下生命比例 × 幻軀上限；退場門檻＝設血後比例 − threshold。 */
function spawnClone(world, boss, x, y, threshold, daze) {
  const p = clampRoom(world, x, y, 1);
  const cl = createEnemy(world, "enemy.echoshade", p.x, p.y, { scale: world.encounter?.scale ?? { hp: 1, damage: 1 }, spawnTime: 0, mirage: false });
  cl.spawning = false;
  cl.hp = Math.max(1, Math.round(cl.maxHp * frac(boss)));
  cl.ai.threshold = cl.hp / cl.maxHp - threshold;
  cl.ai.dazeUntil = world.enemyClock + ticks(daze);
  cl.summonerId = boss.id; // 首領倒下時一起消失
  cl.noDrops = true;
  cl.dir = boss.dir;
  return cl;
}

/** 六燈辨影的等待迴圈：幻軀全滅 → 正常結束；真身從基準掉 >12% → 硬直 1.5 秒。之後回中央閃身。 */
function checkHallucination(world, e) {
  const m = e.moves.hallucination;
  if (world.enemyClock < e.ai.nextCheck) return;
  e.ai.nextCheck = world.enemyClock + ticks(m.checkGap);
  const staggered = e.ai.realStart - frac(e) > m.realThreshold;
  const alive = world.entities.filter((x) => x.alive && e.ai.clones.includes(x.id));
  if (!staggered && alive.length) return;
  for (const cl of alive) killEntity(world, cl, null);
  e.ai.hallucinating = false;
  e.action = null;
  const phases = [];
  if (staggered) {
    emit(world, "stagger", { entityId: e.id, x: e.x, y: e.y });
    e.staggerUntil = world.tick + ticks(m.stagger);
    phases.push({ name: "stagger", seconds: m.stagger });
  }
  phases.push(blinkPhase(world, e, roomCenter(world), e.moves.blink.duration), { name: "settle", seconds: 0.1, onStart: (w, self) => setCooldown(w, self, "hallucination", m.cooldown) });
  startAction(world, e, staggered ? "hallucinationBreak" : "hallucinationEnd", phases);
}

/** 受擊替燈觸發：1 秒移燈到房間對側，原地留下幻軀（向後退 4 格、暈眩 2.5 秒、退場門檻 −25%）。 */
function triggerSubstitution(world, e) {
  const m = e.moves.substitution;
  e.ai.subArmed = false;
  const c = roomCenter(world);
  const ox = e.x, oy = e.y, fwd = e.dir;
  const dest = clampRoom(world, c.x * 2 - ox, c.y * 2 - oy, 1.5);
  const cl = spawnClone(world, e, ox, oy, m.cloneThreshold, m.cloneDaze);
  slide(world, cl, ox - Math.cos(fwd) * m.cloneBack, oy - Math.sin(fwd) * m.cloneBack, m.cloneMove);
  emit(world, "ink.phantom", { x: ox, y: oy, dir: fwd, seconds: 0.8, sourceId: e.id });
  e.action = null; // 不取消已放出的預警（規格：實例各自的生命週期）
  startAction(world, e, "substitutionBlink", [blinkPhase(world, e, dest, m.blinkTime)]);
}

// ================================================================ 決策

function initSeeker(world, e) {
  if (e.ai.init) return;
  e.ai.init = true;
  e.ai.lastBlinkHp = 1;
  e.ai.stage = 0;
  for (const [name, m] of Object.entries(e.moves)) if (m.startEmpty) setCooldown(world, e, name, m.cooldown);
  onHurt(e, (w, self) => { if (self.ai.subArmed && nextFloat(w.rng) < self.moves.substitution.chance) self.ai.subTrigger = true; });
  // 死亡（規格 BossSeekerKillBehavior：燈火熄滅、天光照下）：短暫運鏡
  e.onFatal = (w, self) => {
    if (!self.ai.deathCue) {
      self.ai.deathCue = true;
      emit(w, "camera.cue", { focus: { x: self.x, y: self.y }, zoom: 1.3, seconds: 1.6 });
    }
    return false;
  };
}

function onHurt(e, fn) {
  e.incomingMods = e.incomingMods ?? [];
  e.incomingMods.push((world, target, hit, dealt) => { fn(world, target, hit, dealt); return dealt; });
}

/** 生命門檻（只記錄與提示，招式池本身用生命條件判斷）。 */
function trackStage(world, e) {
  const f = frac(e), t = e.params.thresholds;
  const stage = f < t.tunnelVision ? 3 : f < t.barrage ? 2 : f < t.hallucination ? 1 : 0;
  if (stage <= e.ai.stage) return;
  e.ai.stage = stage;
  emit(world, "lampseer.stage", { entityId: e.id, stage, x: e.x, y: e.y });
  if (stage === 1 && !e.ai.stageCut) {
    // 第一次跌破 75%：短暫運鏡提示新招式解鎖（不鎖操作、不改判定）
    e.ai.stageCut = true;
    emit(world, "camera.cue", { focus: { entityId: e.id }, zoom: 1.2, seconds: 0.9 });
  }
}

const inHpRange = (f, max) => f > 0 && f < max;

const caveSeeker = {
  preUpdate(world, e) {
    initSeeker(world, e);
    if (e.spawning) return false;
    trackStage(world, e);
    stepSlide(world, e);
    runJobs(world, e);
    // 光球超過 4 秒：在當前位置爆炸
    if (e.ai.orbs?.length) {
      const m = e.moves.greenOrb;
      for (const orb of e.ai.orbs) if (orb.alive && !orb.exploded && world.enemyClock - orb.bornClock > ticks(m.life)) orbExplode(world, e, orb, m);
      e.ai.orbs = e.ai.orbs.filter((o) => o.alive && !o.exploded);
    }
    if (e.ai.hallucinating) checkHallucination(world, e);
    if (e.ai.subTrigger) { e.ai.subTrigger = false; const busy = e.ai.hallucinating || e.ai.tunnel || e.action?.name === "hallucination" || e.action?.name === "tunnelVision"; if (!busy) triggerSubstitution(world, e); else e.ai.subArmed = true; }
    return false;
  },
  think(world, e) {
    if (!world.hero.alive) return false;
    if (e.ai.hallucinating) return false; // 只追擊（act 處理）
    if (e.ai.tunnel) return true;
    const f = frac(e), hard = hardPool(world);
    if (e.ai.lastBlinkHp - f >= e.params.thresholds.blinkStep) {
      if (f < e.params.thresholds.barrage) { if (canCast(world, e, "blinkBarrage")) { MOVES.blinkBarrage(world, e); return true; } }
      else if (hard) { if (!e.ai.subArmed && canCast(world, e, "substitution")) { MOVES.substitution(world, e); return true; } }
      else if (canCast(world, e, "blink")) { MOVES.blink(world, e); return true; }
    }
    const t = e.params.thresholds;
    const pool = hard
      ? [["tunnelVision", t.tunnelVision], ["hallucination", t.hallucination], ["yellowDiagram", t.fissure], ["purpleOrb", null]]
      : [["tunnelVision", t.tunnelVision], ["hallucination", t.hallucination], ["redFissure", t.fissure], ["greenOrb", null]];
    for (const [name, max] of pool) {
      if (nextFloat(world.rng) > 1 * THINK) continue; // chance(1) × dt；等號通過
      if (!canCast(world, e, name)) continue;
      const m = e.moves[name];
      if (m.range && !inRange(world, e, m.range)) continue;
      if (max !== null && !inHpRange(f, max)) continue;
      MOVES[name](world, e);
      return true;
    }
    return false;
  },
  act(world, e, dt) {
    const h = world.hero;
    if (e.ai.tunnel) return;
    if (!e.ai.hallucinating) {
      const m = e.moves.attack;
      if (ready(world, e, "attack") && inRange(world, e, m.range)) { lanternVolley(world, e); return; }
    }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 2.5);
  },
};

// ================================================================ 迴聲幻軀
const caveEchoshade = {
  preUpdate(world, e) {
    stepSlide(world, e);
    // 規格：持有目標時，生命比例嚴格低於門檻就自毀（等號繼續）
    if (world.hero.alive && e.hp / e.maxHp < (e.ai.threshold ?? 0)) { killEntity(world, e, null); return true; }
    if (world.enemyClock < (e.ai.dazeUntil ?? 0)) return true; // 出現後的暈眩（不能行動）
    return false;
  },
  think() { return false; },
  act(world, e, dt) {
    const h = world.hero, m = e.moves.attack;
    if (ready(world, e, "attack") && inRange(world, e, m.range)) { lanternVolley(world, e); return; }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 2.5);
  },
};

export const BOSS_AI = { caveSeeker, caveEchoshade };
