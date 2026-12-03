// 無晝引路者的招式（下）：穿域凝視（含轉階用的單條光束）、雙式浮標（含兩種浮標與黑渦之核的裝置 AI）、置域黑渦（含轉階白渦）、逆墜群域。
// 持續型的東西（光束 22 秒、黑渦 9 秒）是首領的「持續物件」（kit addThing，由首領 preUpdate 每 tick 推進）；浮標是裝置實體，自己有 AI。
// 規格：portable/EREBOS_GAZE.md、EREBOS_TORMENTORS.md、EREBOS_BLACKHOLE.md、EREBOS_ANTI_GRAVITY.md（＋behavior/csharp 同名 C#）。數值在 content/batches/zone_special_erebos.js。

import { standingOf } from "../heroes.js";
import { emit, ticks, moveEntity, DT } from "../world.js";
import { angleTo, dist } from "../geometry.js";
import { shapeHits } from "../areas.js";
import { applyStatus } from "../statuses.js";
import { startAction, channelOf, postOf } from "../enemies/common.js";
import { warnArea, afterEnemy, banner, cancel, inRoom, pathable, roll, rollRange } from "./zone_special_kit.js";
import {
  DEG, clamp, hero, face, circle, rect, center, unitCircle, roundEven, curve, predict, useCharge, releaseCharge,
  poissonPoints, areaToRoom, hurt, hostiles, addThing, at, spawnDevice, removeDevice,
} from "./zone_special_erebos_kit.js";
import { cameraCue } from "../cutscene.js"; // 推鏡（鏡頭離開英雄時給英雄無敵）

// ================================================================ 穿域凝視（At_Gaze → Gaze_Spawner → Gaze_Instance）

/**
 * 不佔動作（規格 alwaysCastImmediately、施法／後延遲 0）：3＋RoundToInt(特殊技能難度) 條光束，Poisson 抽點（間距 8、邊長 40、15 次、[r,2r]），
 * 方向＝baseAngle＋Range(0.75,1.25)×(360/條數 整數除)×i；每 0.5 秒一條。生成器結束（末條後再等 0.5）才開始 35 秒冷卻。
 */
export function gaze(world, e) {
  const m = e.moves.gaze;
  useCharge(world, e, "gaze", { lock: true });
  banner(world, "erebosGaze");
  const n = m.count + roundEven(world.encounter?.scale?.specialSkill ?? 0);
  const pts = poissonPoints(world, { radius: m.minDistance, size: m.area, tries: m.tries, distMul: 2 }).slice(0, n);
  const base = rollRange(world, 0, 360), step = Math.floor(360 / n); // 規格 baseAngleValue＝整數除法 360/spawnCount
  const angles = pts.map((_, i) => base + rollRange(world, step * 0.75, step * 1.25) * i); // 每條獨立耗亂數（i＝0 也耗）
  pts.forEach((p, i) => {
    const q = areaToRoom(world, p, m.area / 2), dir = -Math.PI / 2 + angles[i] * DEG; // 規格 forward 繞 up 轉 angle 度
    if (i === 0) gazeLane(world, e, q.x, q.y, dir); else afterEnemy(world, e, i * m.interval, (w) => gazeLane(w, e, q.x, q.y, dir));
  });
  afterEnemy(world, e, n * m.interval, (w) => releaseCharge(w, e, "gaze"));
}

/** 光束矩形：以 (x,y) 為中心、沿 dir 長 60、寬 2×width（SphereCast 半徑＝width；兩端半圓忽略，近似）。 */
export const gazeShape = (m, x, y, dir) => rect(x - Math.cos(dir) * (m.length / 2), y - Math.sin(dir) * (m.length / 2), dir, m.length / 2, m.length, m.width * 2);

/**
 * 一條凝視光束（規格 Gaze_Instance）：預警 castDelay 4 → 首擊 2×AP 光（擊退硬設 3.5／0.15、方向＝目標−光束中心）→ 持續 duration（預設 22）秒，
 * 每嚴格 > 0.35 秒（慢幀不補）0.35×AP 光、沿光束方向擊退 1／0.15。duration 可覆寫（轉階 17.5）。回傳持續物件。
 */
export function gazeLane(world, e, x, y, dir, { duration } = {}) {
  const m = e.moves.gaze, dur = duration ?? m.duration;
  const shape = gazeShape(m, x, y, dir), sx = shape.x, sy = shape.y;
  const warn = warnArea(world, e, shape, m.castDelay, "holy");
  const thing = {
    kind: "gaze", x, y, dir, hitAt: at(world, m.castDelay), endAt: at(world, m.castDelay + dur), last: 0, started: false, lane: null,
    step(w) {
      const now = w.enemyClock;
      // 首領的招式被打斷時（清醒夢「無害低語」），牠放出去的範圍會一起被取消（enemies/common.js interruptEnemy）。
      // 預警或光道已經被收掉 → 這條光束跟著結束，不然會變成「畫面上沒東西卻一直跳傷害」。
      if (!this.started) {
        if (now < this.hitAt) { if (warn.cancelled) this.done = true; return; }
        this.started = true;
        this.last = now;
        this.lane = warnArea(w, e, shape, dur, "holy", { lasting: true }); // 持續中的光束範圍（只標範圍，不像要爆炸）
        emit(w, "boss.beam", { x: sx, y: sy, dir, length: m.length, seconds: dur, laneId: this.lane.id }); // 畫面：光束亮完整段（laneId：被取消時一起收掉；稽核 B2）
        for (const t of hostiles(w, e)) {
          if (!shapeHits(shape, t.x, t.y, t.r)) continue;
          hurt(w, e, t, { coef: m.initCoef, stat: m.stat, element: m.element, origin: { x: sx, y: sy }, dir, tags: { dot: true }, tag: "erebosGaze",
            knockback: { dist: m.initKnockback, time: m.knockbackTime, dir: angleTo(x, y, t.x, t.y) } });
        }
        return;
      }
      if (now >= this.endAt || this.lane.cancelled) { this.done = true; cancel(w, this.lane); return; }
      if (now - this.last <= ticks(m.tickInterval)) return; // 規格：嚴格 > damageInterval
      this.last = now;
      for (const t of hostiles(w, e)) {
        if (!shapeHits(shape, t.x, t.y, t.r)) continue;
        hurt(w, e, t, { coef: m.tickCoef, stat: m.stat, element: m.element, origin: { x: sx, y: sy }, dir, tags: { dot: true }, tag: "erebosGazeTick", hitstop: 0,
          knockback: { dist: m.tickKnockback, time: m.knockbackTime, dir } });
      }
    },
    cancel(w) { cancel(w, this.lane); },
  };
  return addThing(e, thing);
}

// ================================================================ 雙式浮標（At_SpawnTormentor → Spawner → Slow／Attacker）

/** 施法 1.5（施法開始抽 Random.value > 0.5 → 緩速型，否則攻擊型）→ 9 具浮標（Poisson：間距 7、邊長 35、30 次、[r,3r]）每 0.08 秒一具；收招 1。 */
export function tormentor(world, e) {
  const m = e.moves.tormentor;
  useCharge(world, e, "tormentor", { lock: true });
  const slowType = roll(world) > m.slowChance; // 規格：等號走攻擊型
  e.ai.lastTormentor = slowType ? "slow" : "attacker";
  banner(world, "erebosTormentor");
  startAction(world, e, "tormentor", [
    {
      name: "charge", seconds: channelOf(e, m.channel),
      onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, seconds: m.channel }),
      onEnd: (w, self) => tormentorSpawner(w, self, slowType),
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ], { unstoppable: true });
}
function tormentorSpawner(world, e, slowType) {
  const m = e.moves.tormentor;
  const pts = poissonPoints(world, { radius: m.minDistance, size: m.area, tries: m.tries, distMul: 3, seedTries: m.seedTries }).slice(0, m.count);
  pts.forEach((p, i) => {
    const q = areaToRoom(world, p, m.area / 2);
    const go = (w) => { if (e.alive) { const d = spawnDevice(w, e, slowType ? m.slow : m.attacker, q.x, q.y); if (d) emit(w, "enemy.summon", { entityId: d.id }); } };
    if (i === 0) go(world); else afterEnemy(world, e, i * m.interval, go);
  });
  afterEnemy(world, e, pts.length * m.interval, (w) => releaseCharge(w, e, "tormentor"));
}

/** 緩流浮標（規格 SpawnTormentor_Slow）：存活 20 秒；每步半徑 4 內的敵人（CC 免疫除外）緩速 50%，離開後殘留 0.85 秒自然到期。 */
export const erebosSlowBuoy = {
  preUpdate(world, d) {
    const p = d.params;
    if (!d.ai.started) {
      d.ai.started = true;
      d.ai.endAt = at(world, p.duration);
      d.ai.zone = warnArea(world, d, circle(d.x, d.y, p.field), p.duration, "ink"); // 緩速範圍（持續顯示）
    }
    if (world.enemyClock >= d.ai.endAt) { cancel(world, d.ai.zone); removeDevice(world, d); return true; }
    for (const t of hostiles(world, d)) {
      if (t.unstoppable || dist(d.x, d.y, t.x, t.y) > p.field + t.r) continue;
      applyStatus(world, t, "slow", { duration: p.slowTimer, amount: p.slow, source: d });
      if (t.statuses?.slow) t.statuses.slow.until = world.tick + ticks(p.slowTimer); // 規格：已有就 ResetTimer
    }
    return true;
  },
  think: () => false,
  act: () => {},
};

/**
 * 聚光浮標（規格 SpawnTormentor_Attacker）：1.5 秒後啟用、共 20 秒；距上次射擊嚴格 > 4 秒才找 4 格內最近的敵人（排除無碰撞），
 * 找到就以 1 秒預測定向，射出 3 道光束（間距 15°、置中）。光束：預警 1 秒 → 0.8 秒內長度 1→9.5，每人每道一次 0.75×AP 光。
 */
export const erebosBeamBuoy = {
  preUpdate(world, d) {
    const p = d.params, now = world.enemyClock;
    if (!d.ai.started) { d.ai.started = true; d.ai.enableAt = at(world, p.firstDelay); d.ai.endAt = at(world, p.duration); d.ai.last = -Infinity; d.ai.charged = false; d.ai.beams = []; }
    if (now >= d.ai.endAt) { for (const b of d.ai.beams) cancel(world, b.warn); removeDevice(world, d); return true; }
    for (const b of d.ai.beams.slice()) { stepBeam(world, d, b); if (b.done) d.ai.beams.splice(d.ai.beams.indexOf(b), 1); }
    if (now < d.ai.enableAt || now - d.ai.last <= ticks(p.cooldown)) return true;
    if (!d.ai.charged) { d.ai.charged = true; emit(world, "boss.charge", { entityId: d.id, seconds: 0.6 }); }
    const target = hostiles(world, d).filter((t) => !t.phasing && dist(d.x, d.y, t.x, t.y) <= p.searchRadius + t.r).sort((a, b) => dist(d.x, d.y, a.x, a.y) - dist(d.x, d.y, b.x, b.y))[0];
    if (!target) return true; // 沒有目標不重置冷卻
    d.ai.charged = false;
    d.ai.last = now;
    const aim = predict(world, target, p.predict, 1), base = angleTo(d.x, d.y, aim.x, aim.y);
    d.dir = base;
    for (let k = 0; k < p.beamCount; k++) d.ai.beams.push(startBeam(world, d, base + (k - (p.beamCount - 1) / 2) * p.spreadDeg * DEG));
    return true;
  },
  think: () => false,
  act: () => {},
};
/** 光束的掃描矩形：起點＝max(長度−hitBoxLength, 0)、終點＝長度（規格的判定長度仍是整段，見 EREBOS_TORMENTORS.md）。 */
export function beamShape(d, dir, length) {
  const B = d.params.beam, s = Math.max(length - B.hitBoxLength, 0);
  return rect(d.x, d.y, dir, (s + length) / 2, Math.max(0.05, length - s), B.radius * 2);
}
function startBeam(world, d, dir) {
  const B = d.params.beam;
  const full = curve(B.lengthCurve, 1);
  const warn = warnArea(world, d, beamShape(d, dir, full), B.castDelay, "holy");
  return { dir, warn, startAt: at(world, B.castDelay), endAt: at(world, B.castDelay + B.duration), lastCheck: -Infinity, hit: new Set(), fired: false };
}
function stepBeam(world, d, b) {
  const B = d.params.beam, now = world.enemyClock;
  if (now < b.startAt) return;
  if (!b.fired) {
    b.fired = true;
    // 畫面：從浮標伸出的光束，duration 秒內從 lengthCurve(0) 長到 lengthCurve(1)（原本只有一顆往前飛的小飛盤，光束本身沒畫；稽核 B8）
    emit(world, "enemy.beamGrow", { entityId: d.id, x: d.x, y: d.y, dir: b.dir, from: curve(B.lengthCurve, 0), to: curve(B.lengthCurve, 1), seconds: B.duration });
  }
  if (now >= b.endAt) { b.done = true; return; }
  if (now - b.lastCheck < ticks(B.interval)) return; // 規格：≥ damageInterval（等號通過）
  b.lastCheck = now;
  const u = clamp((now - b.startAt) / Math.max(1, b.endAt - b.startAt), 0, 1);
  const shape = beamShape(d, b.dir, curve(B.lengthCurve, u));
  for (const t of hostiles(world, d)) {
    if (b.hit.has(t.id) || !shapeHits(shape, t.x, t.y, t.r)) continue;
    b.hit.add(t.id);
    hurt(world, d, t, { coef: B.coef, stat: B.stat, element: B.element, origin: { x: d.x, y: d.y }, tag: "erebosBeam" });
  }
}

/** 黑渦之核：外觀用的裝置；邏輯在首領的持續物件（vortexThing），自己什麼都不做。 */
export const erebosVortex = { preUpdate: () => true, think: () => false, act: () => {} };

// ================================================================ 置域黑渦（At_SpawnBlackhole → Ai_SpawnBlackhole → SpawnBlackhole_Instance）

/** 已轉階：生成點＝中心＋單位圓×Range(3,20)（從中心掃到可走處）；頻道 2＋1.5（不可阻擋）；2 秒後黑渦 9 秒。黑渦結束才開始 45 秒冷卻。 */
export function blackhole(world, e) {
  const m = e.moves.blackhole, C = center(world);
  useCharge(world, e, "blackhole", { lock: true });
  const u = unitCircle(world), r = rollRange(world, m.spawnRange[0], m.spawnRange[1]);
  const p = sweepFrom(world, C, { x: C.x + u.x * r, y: C.y + u.y * r });
  face(e, p.x, p.y);
  banner(world, "erebosBlackhole");
  warnArea(world, e, circle(p.x, p.y, m.tickRadius), m.castDelay, "ink");
  startAction(world, e, "blackhole", [
    { name: "charge", seconds: channelOf(e, m.channel) + m.castDelay, onEnd: (w, self) => vortex(w, self, p.x, p.y, { onEnd: (w2) => releaseCharge(w2, self, "blackhole") }) },
    { name: "recover", seconds: postOf(e, m.postDelay) },
  ], { unstoppable: true });
}
/** 規格 LinearSweep(C → 目標)：從中心沿線走到撞到障礙前（近似）。 */
function sweepFrom(world, from, to) {
  const d = dist(from.x, from.y, to.x, to.y), a = angleTo(from.x, from.y, to.x, to.y);
  let best = { x: from.x, y: from.y };
  for (let s = 0.25; s <= d; s += 0.25) {
    const q = inRoom(world, from.x + Math.cos(a) * s, from.y + Math.sin(a) * s, 1);
    if (!pathable(world, q.x, q.y, 0.6)) break;
    best = q;
  }
  return best;
}

/**
 * 一個黑渦（規格 SpawnBlackhole_Instance）；轉階的白渦用 white＋排斥曲線＋duration 覆寫。
 * 吸引：每 tick 對敵對目標（排除已在位移、CC 免疫）SetAgentPosition(位置＋normalize(中心−位置)×距離曲線(q)×生命曲線(u)×dt)，q＝clamp01((距離−4)/6)，沒有半徑截斷；負值＝推開。
 * 傷害：嚴格 > 0.1 秒才 tick，r3.5 內 最大生命×7.5%×傷害曲線(u)；結束 r4 內 最大生命×55%（白渦一樣有傷害）。
 */
export function vortex(world, e, x, y, { white = false, duration, attractByDist, attractOverLife, onEnd } = {}) {
  const m = e.moves.blackhole, dur = duration ?? m.duration;
  const distCurve = attractByDist ?? m.attractByDist, lifeCurve = attractOverLife ?? m.attractOverLife;
  const device = spawnDevice(world, e, m.vortex, x, y, { flags: { white } });
  const style = white ? "holy" : "ink";
  const thing = {
    kind: white ? "whitehole" : "blackhole", x, y, white, startAt: world.enemyClock, endAt: at(world, dur), lastTick: 0,
    warn: warnArea(world, e, circle(x, y, m.explodeRadius), dur, style), device,
    step(w) {
      const now = w.enemyClock;
      if (now >= this.endAt) { this.done = true; explode(w); onEnd?.(w); return; }
      const u = clamp((now - this.startAt) / Math.max(1, this.endAt - this.startAt), 0, 1);
      const [b0, b1] = m.distanceBounds;
      for (const t of hostiles(w, e)) {
        if (t.knock || t.unstoppable) continue;
        const d = dist(x, y, t.x, t.y);
        if (d < 1e-3) continue;
        const q = clamp((d - b0) / (b1 - b0), 0, 1), s = curve(distCurve, q) * curve(lifeCurve, u) * DT;
        moveEntity(w, t, ((x - t.x) / d) * s, ((y - t.y) / d) * s);
      }
      if (now - this.lastTick > ticks(m.tickInterval)) {
        this.lastTick = now;
        const k = curve(m.dmgOverLife, u);
        for (const t of hostiles(w, e)) if (dist(x, y, t.x, t.y) <= m.tickRadius + t.r) hurt(w, e, t, { amount: t.maxHp * m.tickRatio * k, origin: { x, y }, tag: "erebosVortexTick", hitstop: 0 });
      }
    },
    cancel(w) { cancel(w, this.warn); removeDevice(w, this.device); },
  };
  const explode = (w) => {
    cancel(w, thing.warn);
    emit(w, "area.hit", { areaId: 0, shape: circle(x, y, m.explodeRadius), style: white ? "holy" : "ink", team: e.team, tag: "erebosVortex" });
    for (const t of hostiles(w, e)) if (dist(x, y, t.x, t.y) <= m.explodeRadius + t.r) hurt(w, e, t, { amount: t.maxHp * m.explodeRatio, origin: { x, y }, tag: "erebosVortexBurst", hitstop: 0.06 });
    removeDevice(w, device);
  };
  return addThing(e, thing);
}

// ================================================================ 逆墜群域（At_AntiGravity → AntiGravity_Spawner → AntiGravity_Instance）

/**
 * 規格 initialPoints：英雄 4.2 秒預測點 − 中心 ＋ (20, 0, 20)，但取 Vector2(result.x, result.y)——y 是高度（≈0）不是 z，
 * 所以第一圈落在「英雄的 x、場地南緣 z＝−20」。規格明說要保留這個軸向差異當整合驗證項，本作照做（區域座標 (x＋20, 0)）。
 */
export function antiGravityInitial(world, e) {
  const m = e.moves.antiGravity, C = center(world), h = hero(world);
  const p = h?.alive ? predict(world, h, m.minCastDuration, 1) : C;
  const half = m.area / 2;
  return { x: p.x - C.x + half, y: 0 };
}

/** 已轉階且生命 < 0.4：等 1 秒 → 11 個落點（每 0.08 秒）→ 至少 4.2 秒 → 收 2.5（整段頻道，首領不動）。落點：預警 2.5 → 浮空暈眩 3.15 → 下降判定 2×AP、暈眩 1。 */
export function antiGravity(world, e) {
  const m = e.moves.antiGravity;
  useCharge(world, e, "antiGravity", { lock: true });
  banner(world, "erebosAntiGravity");
  const count = m.base + standingOf(world); // 規格 spawnCount＋存活英雄數（單人 1）
  e.ai.floatMarks = new Set();
  startAction(world, e, "antiGravity", [
    { name: "charge", seconds: channelOf(e, m.channel) + m.startDelay, onEnd: (w, self) => {
      const pts = poissonPoints(w, { radius: m.minDistance, size: m.area, tries: m.tries, distMul: 3, initial: [antiGravityInitial(w, self)] }).slice(0, count);
      pts.forEach((p, i) => {
        const q = areaToRoom(w, p, m.area / 2);
        if (i === 0) antiGravityChild(w, self, q); else afterEnemy(w, self, i * m.interval, (w2) => antiGravityChild(w2, self, q));
      });
      cameraCue(w, { focus: { entityId: self.id }, zoom: 0.9, seconds: 1.2 });
    } },
    { name: "call", seconds: count * m.interval + m.minCastDuration },
    { name: "recover", seconds: postOf(e, m.postDelay), onEnd: (w, self) => releaseCharge(w, self, "antiGravity") },
  ], { unstoppable: true });
}
/** 一個逆墜子體：預警 2.5 → 圈內（非 CC 免疫、沒有浮空標記）暈眩 1.5＋1.5＋0.15 並標記 → 下降 → 重新查範圍：2×AP、擊飛、暈眩 1 → 清掉全場標記。 */
export function antiGravityChild(world, e, p) {
  const m = e.moves.antiGravity, total = m.up + m.float + m.down;
  warnArea(world, e, circle(p.x, p.y, m.radius), m.childDelay, "ink");
  afterEnemy(world, e, m.childDelay, (w) => {
    const marks = (e.ai.floatMarks ??= new Set());
    for (const t of hostiles(w, e)) {
      if (t.unstoppable || marks.has(t.id) || dist(p.x, p.y, t.x, t.y) > m.radius + t.r) continue;
      applyStatus(w, t, "stun", { duration: total, source: e });
      marks.add(t.id);
      emit(w, "boss.mark", { targetId: t.id, seconds: total });
    }
    warnArea(w, e, circle(p.x, p.y, m.radius), total, "heavy"); // 下降的落地判定
    afterEnemy(w, e, total, (w2) => {
      emit(w2, "area.hit", { areaId: 0, shape: circle(p.x, p.y, m.radius), style: "heavy", team: e.team, tag: "erebosAntiGravity" });
      for (const t of hostiles(w2, e)) {
        if (dist(p.x, p.y, t.x, t.y) > m.radius + t.r) continue;
        hurt(w2, e, t, { coef: m.coef, stat: m.stat, origin: p, knockup: t.unstoppable ? 0 : 1, tag: "erebosAntiGravity" });
        if (!t.unstoppable) applyStatus(w2, t, "stun", { duration: m.endStun, source: e });
      }
      e.ai.floatMarks = new Set(); // 規格：任何一個子體結束都清掉「全場」的浮空標記
    });
  });
}

export const MOVES_B = { gaze, tormentor, blackhole, antiGravity };
