// 無晝引路者的招式（上）：普攻弧列落星、灼隕、遞進波紋、折境移位、退步星瀑。
// 每個函式＝一次施放（用掉充能、開始動作或時間軸）；誰在什麼時候放由 zone_special_erebos.js 的 AI 決定。數值在 content/batches/zone_special_erebos.js 的 moves。
// 規格：portable/EREBOS_ATTACK.md、EREBOS_METEOR.md、EREBOS_RIPPLE.md、EREBOS_TELEPORT.md、EREBOS_STAR_RAIN.md（＋behavior/csharp 同名 C#）。
// 判定一律先有預警（strike／warnArea／ringStrike 畫出形狀與倒數），保留規格的前搖與命中時刻。時間用敵方時鐘（afterEnemy）。

import { emit } from "../world.js";
import { angleTo, dist } from "../geometry.js";
import { spawnProjectile } from "../projectiles.js";
import { startAction, channelOf, postOf } from "../enemies/common.js";
import { strike, warnArea, afterEnemy, banner, inRoom, pathable, rollRange, roll } from "./zone_special_kit.js";
import {
  DEG, hero, face, circle, center, unitCircle, intRange, predict, clampToRange, useCharge, releaseCharge,
  hurt, hostiles, ringStrike,
} from "./zone_special_erebos_kit.js";
import { cameraCue } from "../cutscene.js"; // 推鏡（鏡頭離開英雄時給英雄無敵）

// ================================================================ 普攻：弧列落星（At_Atk → AtkSpawner → AtkInstance）

/** 施法 0.5 → 沿弧線依序 4 個落點（每 0.1 秒一份）：每份預警 1 秒 → 圓 r3.5 1×AP 光、向外擊退 2.25；收招 0.5。 */
export function atk(world, e) {
  const m = e.moves.atk, h = hero(world);
  useCharge(world, e, "atk");
  const point = clampToRange(e, { x: h.x, y: h.y }, m.range);
  face(e, point.x, point.y);
  startAction(world, e, "atk", [
    { name: "windup", seconds: channelOf(e, m.channel), onEnd: (w, self) => atkSpawner(w, self, point) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}
/** 規格 AtkSpawner：一次算好全部點——弧心＝落點−dir×8，第 j 點＝弧心＋Yaw(50−25j)×(dir×8)。回傳點陣列（測試用）。 */
export function atkPoints(e, point) {
  const m = e.moves.atk;
  const d = dist(e.x, e.y, point.x, point.y);
  const dir = d > 1e-4 ? angleTo(e.x, e.y, point.x, point.y) : e.dir;
  const cx = point.x - Math.cos(dir) * m.curveRadius, cy = point.y - Math.sin(dir) * m.curveRadius;
  const out = [];
  for (let j = 0; j < m.count; j++) {
    const a = dir + (m.arcDeg / 2 - (m.arcDeg / m.count) * j) * DEG;
    out.push({ x: cx + Math.cos(a) * m.curveRadius, y: cy + Math.sin(a) * m.curveRadius });
  }
  return out;
}
function atkSpawner(world, e, point) {
  const m = e.moves.atk;
  atkPoints(e, point).forEach((p, j) => {
    const fire = (w) => strike(w, e, { shape: circle(p.x, p.y, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, element: m.element, style: "holy", tag: "erebosAtk", knockback: { dist: m.knockback, time: m.knockbackTime }, unblockable: true });
    if (j === 0) fire(world); else afterEnemy(world, e, j * m.interval, fire);
  });
}

// ================================================================ 灼隕（At_Meteor → Ai_Meteor）

/** 施法 1（選點：英雄 8 秒預測，夾到射程 20）→ 落點預警 12 秒 → 圓 r11.5：3×AP＋目標最大生命 15% 火、擊飛 3；收招 1.35。冷卻等隕石落下才開始算。 */
export function meteor(world, e) {
  const m = e.moves.meteor, h = hero(world);
  useCharge(world, e, "meteor", { lock: true });
  const p0 = clampToRange(e, predict(world, h, m.predict), m.range);
  const point = inRoom(world, p0.x, p0.y, 1);
  face(e, point.x, point.y);
  banner(world, "erebosMeteor");
  startAction(world, e, "meteor", [
    { name: "charge", seconds: channelOf(e, m.channel), onEnd: (w, self) => meteorFall(w, self, point), onInterrupt: (w, self) => releaseCharge(w, self, "meteor") }, // 還沒放出隕石就被打斷：把鎖放掉，冷卻照算
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}
function meteorFall(world, e, p) {
  const m = e.moves.meteor;
  warnArea(world, e, circle(p.x, p.y, m.radius), m.delay, "heavy");
  // 11.75 秒停隕體：最後 0.25 秒一顆燃星從高空砸下（外觀）
  afterEnemy(world, e, m.fallAt, (w) => {
    const sx = p.x + 3, sy = p.y - 14, d = Math.hypot(p.x - sx, p.y - sy);
    spawnProjectile(w, { source: e, x: sx, y: sy, dir: angleTo(sx, sy, p.x, p.y), speed: d / (m.delay - m.fallAt), maxDist: d, r: 0.4, passWalls: true, style: "bossBolt", onHitRaw: () => false });
  });
  afterEnemy(world, e, m.delay, (w) => {
    emit(w, "area.hit", { areaId: 0, shape: circle(p.x, p.y, m.radius), style: "heavy", team: e.team, tag: "erebosMeteor" });
    cameraCue(w, { focus: { x: p.x, y: p.y }, zoom: 1.2, seconds: 0.8 });
    for (const t of hostiles(w, e)) {
      if (dist(p.x, p.y, t.x, t.y) > m.radius + t.r) continue;
      // 規格：GetValue(dmgFactor)＋目標最大生命×0.15（相加，不是二選一）
      hurt(w, e, t, { amount: m.coef * e.ap + t.maxHp * m.maxHpRatio, element: m.element, origin: p, knockup: t.unstoppable ? 0 : m.knockup, tag: "erebosMeteor", hitstop: 0.08 });
    }
    releaseCharge(w, e, "meteor");
  });
}

// ================================================================ 遞進波紋（At_Ripple → Ai_Ripple）

/** 施法 0.5（落點＝英雄 1.25 秒預測，夾到射程 13）→ 四圈依序：預警 → 命中（1、2.25、3.75、5.5 秒）；1.5×AP×(1＋0.25i)、向外擊退 2.5。 */
export function ripple(world, e) {
  const m = e.moves.ripple, h = hero(world);
  useCharge(world, e, "ripple");
  const p0 = clampToRange(e, predict(world, h, m.predict), m.range);
  const point = inRoom(world, p0.x, p0.y, 1);
  face(e, point.x, point.y);
  startAction(world, e, "ripple", [
    { name: "windup", seconds: channelOf(e, m.channel), onEnd: (w, self) => rippleRing(w, self, point, 0) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}
/** 第 i 圈：前一圈命中後才開始預警與等待（規格：不是同時爆發）。 */
function rippleRing(world, e, p, i) {
  const m = e.moves.ripple, ring = m.rings[i];
  if (!ring) return;
  ringStrike(world, e, {
    x: p.x, y: p.y, inner: ring.inner, outer: ring.outer, seconds: m.delay + m.addedDelay * i, style: "ink", tag: "erebosRipple",
    onHit: (w, t) => hurt(w, e, t, { coef: m.coef * (1 + m.coefStep * i), stat: m.stat, origin: p, knockback: { dist: m.knockback, time: m.knockbackTime }, tag: "erebosRipple" }),
    then: (w) => rippleRing(w, e, p, i + 1),
  });
}

// ================================================================ 折境移位（At_Teleport → Ai_Teleport → Teleport_Instance）

/**
 * 規格 FindTeleportDestination：先耗預設點的亂數（中心＋單位圓×Range(1, 10＋4)）；四角依序 (−22,+22)、(−22,−22)、(+22,+22)、(+22,−22)（規格 x／z，本作 y＝−z），
 * 第一個距離 ≤ 18 的角 → 中心＋normalize(自己−角)×Range(0,5)＋單位圓×Range(0,10)；否則 8 格內最近的敵人 → 自己＋normalize(自己−敵人)×10；都沒有用預設點。
 */
export function teleportDestination(world, e) {
  const m = e.moves.teleport, C = center(world);
  const u0 = unitCircle(world), r0 = rollRange(world, 1, m.distance + 4);
  let dest = { x: C.x + u0.x * r0, y: C.y + u0.y * r0 };
  const corners = [[-1, 1], [-1, -1], [1, 1], [1, -1]].map(([sx, sz]) => ({ x: C.x + sx * m.corner, y: C.y - sz * m.corner }));
  let hit = false;
  for (const k of corners) {
    if (dist(e.x, e.y, k.x, k.y) > m.minCornerDistance) continue;
    const d = Math.max(1e-6, dist(e.x, e.y, k.x, k.y)), a = rollRange(world, 0, m.cornerJitter);
    const u = unitCircle(world), s = rollRange(world, 0, m.cornerSpread);
    dest = { x: C.x + ((e.x - k.x) / d) * a + u.x * s, y: C.y + ((e.y - k.y) / d) * a + u.y * s };
    hit = true;
    break;
  }
  if (!hit) {
    const near = hostiles(world, e).filter((t) => dist(e.x, e.y, t.x, t.y) <= m.searchRange + t.r).sort((a, b) => dist(e.x, e.y, a.x, a.y) - dist(e.x, e.y, b.x, b.y))[0];
    if (near) {
      const d = Math.max(1e-6, dist(e.x, e.y, near.x, near.y));
      dest = { x: e.x + ((e.x - near.x) / d) * m.distance, y: e.y + ((e.y - near.y) / d) * m.distance };
    }
  }
  // 規格 GetValidAgentDestination_Closest：夾在房間內；落在障礙裡就退回中心（近似）
  const p = inRoom(world, dest.x, dest.y, e.r + 0.6);
  return pathable(world, p.x, p.y, e.r) ? p : { x: C.x, y: C.y };
}

/** 施法 0.65 → 隱藏、瞬移（無碰撞 0.65）→ 0.66 秒後落點預警 → 1.25 秒後現身爆發 r4.5；已轉階再加環帶 6.5–10（預警 1 秒）。Daze 共 2.4 秒。 */
export function teleport(world, e) {
  const m = e.moves.teleport;
  useCharge(world, e, "teleport");
  let dest = null;
  startAction(world, e, "teleport", [
    {
      name: "windup", seconds: channelOf(e, m.channel),
      onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, seconds: m.channel }),
      onEnd: (w, self) => {
        dest = teleportDestination(w, self);
        emit(w, "enemy.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: dest.x, toY: dest.y, style: "ink" });
        self.hidden = true; self.phasing = true; // 規格：隱藏模型、無碰撞 0.65（不是整段無敵／不可選取）
        self.x = dest.x; self.y = dest.y;
      },
    },
    { name: "vanish", seconds: 0.01 + m.teleportDuration, onEnd: (w, self) => {
      self.phasing = false;
      const h = hero(w);
      if (h?.alive) face(self, h.x, h.y); // 規格 Aggro 最近存活英雄
      strike(w, self, { shape: circle(dest.x, dest.y, m.radius), delay: m.endDelay, coef: m.coef, stat: m.stat, style: "ink", tag: "erebosTeleport", knockback: { dist: m.knockback, time: m.knockbackTime }, unblockable: true });
    } },
    { name: "lurk", seconds: m.endDelay, onEnd: (w, self) => {
      self.hidden = false;
      emit(w, "boss.land", { x: dest.x, y: dest.y });
      if (self.ai.phaseChanged) {
        ringStrike(w, self, { x: dest.x, y: dest.y, inner: m.enhancedInner, outer: m.enhancedOuter, seconds: m.enhancedDelay, style: "ink", tag: "erebosTeleport2",
          onHit: (w2, t) => hurt(w2, self, t, { coef: m.coef, stat: m.stat, dir: angleTo(dest.x, dest.y, t.x, t.y), origin: { x: t.x, y: t.y }, knockback: { dist: m.knockback, time: m.knockbackTime, dir: angleTo(dest.x, dest.y, t.x, t.y) }, tag: "erebosTeleport2" }) });
      }
    } },
    { name: "recover", seconds: Math.max(1 / 60, m.extraDaze - 0.01) },
  ], { unstoppable: true });
}

// ================================================================ 退步星瀑（At_StarRain → StarRain_Spawner → StarRain_Instance）

const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2; // 規格 ease＝15（EaseInOutSine）

/** 從 (x,y) 沿方向最多走 d 格、撞到障礙或房間邊就停（規格 LinearSweep 的近似：每 0.25 格試一次）。 */
function sweep(world, x, y, dir, d, r) {
  let best = { x, y };
  for (let s = 0.25; s <= d + 1e-6; s += 0.25) {
    const px = x + Math.cos(dir) * s, py = y + Math.sin(dir) * s;
    if (!pathable(world, px, py, r)) break;
    best = { x: px, y: py };
  }
  return best;
}

/**
 * 規格退步：away＝normalize(自己−目標)×10；Yaw −90 起到 < 90、每 15° 掃一次，選平方距離最遠的（等距保留後面的）；
 * Random.value > 0.5 且所選角 ≠ 0 → 走曲線（橫偏 3.5，方向依角度正負）；否則比較 away 與反向，前者平方距離 − 後者 ≤ −2 改走反向（直線）。
 */
export function backStepPlan(world, e, t) {
  const m = e.moves.starRain, away = angleTo(t.x, t.y, e.x, e.y);
  let best = null, bestD = -1, bestYaw = 0;
  for (let yaw = -90; yaw < 90; yaw += 15) {
    const p = sweep(world, e.x, e.y, away + yaw * DEG, m.backStep, e.r);
    const d2 = (p.x - e.x) ** 2 + (p.y - e.y) ** 2;
    if (d2 >= bestD) { best = p; bestD = d2; bestYaw = yaw; }
  }
  const r = roll(world);
  if (r > 0.5 && bestYaw !== 0) return { to: best, curve: bestYaw < 0 ? -1 : 1 };
  const fwd = sweep(world, e.x, e.y, away, m.backStep, e.r), back = sweep(world, e.x, e.y, away + Math.PI, m.backStep, e.r);
  const fd = (fwd.x - e.x) ** 2 + (fwd.y - e.y) ** 2, bd = (back.x - e.x) ** 2 + (back.y - e.y) ** 2;
  return { to: fd - bd <= -2 ? back : fwd, curve: 0 };
}

/** 施法 0.6 → 星瀑（5 發／0.2 秒；轉階 8 發／0.125 秒）：每發預警 1 秒 → 圓 r1.8 1×AP、向外擊退 1.25；太近（≤ 8）會同時退步 10 格。頻道收尾 0.8。 */
export function starRain(world, e) {
  const m = e.moves.starRain, h = hero(world);
  useCharge(world, e, "starRain");
  face(e, h.x, h.y);
  // 規格：轉階後 間隔＝N×I/(N＋added)、發數＋added（生成窗 N×I 不變）
  const n = e.ai.phaseChanged ? m.count + m.enhancedAdded : m.count;
  const interval = e.ai.phaseChanged ? (m.count * m.interval) / n : m.interval;
  const windowSec = n * interval;
  startAction(world, e, "starRain", [
    { name: "windup", seconds: channelOf(e, m.channel) },
    {
      name: "volley", seconds: windowSec,
      onStart: (w, self, a) => {
        const t = hero(w);
        if (t?.alive && (t.x - self.x) ** 2 + (t.y - self.y) ** 2 <= m.minDistance ** 2) {
          const plan = backStepPlan(w, self, t);
          a.data.step = { sx: self.x, sy: self.y, ...plan, seconds: Math.max(0.05, windowSec - 0.1) };
          emit(w, "boss.jump", { entityId: self.id });
        }
        for (let i = 0; i < n; i++) {
          if (i === 0) starShot(w, self); else afterEnemy(w, self, i * interval, (w2) => starShot(w2, self));
        }
      },
      onTick: (w, self, a) => {
        const s = a.data.step, h2 = hero(w);
        if (h2?.alive) face(self, h2.x, h2.y); // 規格 ActiveLogic 持續朝目標
        if (!s) return;
        const k = easeInOutSine(Math.min(1, a.t / s.seconds));
        const dx = s.to.x - s.sx, dy = s.to.y - s.sy, len = Math.hypot(dx, dy) || 1;
        const side = s.curve * m.curveSize * Math.sin(Math.PI * k); // 規格 Bezier 橫偏曲線（近似：正弦弧）
        const px = s.sx + dx * k + (-dy / len) * side, py = s.sy + dy * k + (dx / len) * side;
        if (pathable(w, px, py, self.r)) { self.x = px; self.y = py; } // 規格位移跨地形、不吃移速；本作仍不穿進障礙
      },
    },
    { name: "recover", seconds: postOf(e, m.innerPost) },
  ]);
}
/** 一發星彈：落點＝目標簡單預測（整數強度 0／1、delay＝飛行 1 秒）＋單位圓×Range(0,5)；從首領飛過去 1 秒落地。 */
function starShot(world, e) {
  const m = e.moves.starRain, h = hero(world);
  if (!h?.alive || !e.alive) return;
  const strength = intRange(world, 0, 2);
  const p0 = predict(world, h, m.flight, strength), u = unitCircle(world), dev = rollRange(world, 0, m.deviation);
  const p = inRoom(world, p0.x + u.x * dev, p0.y + u.y * dev, 0.8);
  strike(world, e, { shape: circle(p.x, p.y, m.radius), delay: m.flight, coef: m.coef, stat: m.stat, style: "ink", tag: "erebosStarRain", knockback: { dist: m.knockback, time: m.knockbackTime }, unblockable: true });
  const sx = e.x, sy = e.y - 1.2, d = Math.hypot(p.x - sx, p.y - sy);
  if (d > 0.1) spawnProjectile(world, { source: e, x: sx, y: sy, dir: angleTo(sx, sy, p.x, p.y), speed: d / m.flight, maxDist: d, r: 0.25, passWalls: true, style: "inkBolt", onHitRaw: () => false });
}

export const MOVES_A = { atk, meteor, ripple, teleport, starRain };
