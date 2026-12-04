// 晝蝕雙相者・晝相（Holy）的 10 個招式（規格 portable/POLARIS_HOLY_*.md，數值在 content/batches/zone_special_polaris.js 的 moves）。
// 每個函式＝一次施放：設冷卻、開始動作（通道 → 判定 → 收招）；多段的生成器（火雨、群槍、召喚、灼地）用 runSeq 序列。
// 判定一律先有預警（spawnArea 會畫形狀與倒數）；不傷害的招（位移、護甲、自淨、反制、召喚）也先畫範圍（aim／holy 樣式）。
// 誰在什麼時候放哪招由 zone_special_polaris.js 的晝相 AI 決定（BOSS_POLARIS.md「Holy AI」）。

import { passesThrough } from "../uncollidable.js";
import { startAction, setCooldown, channelOf, postOf, createEnemy } from "../enemies/common.js";
import { spawnProjectile } from "../projectiles.js";
import { heal, dealDamage } from "../combat.js";
import { easeOutQuad, easeInOutQuad, useCharge, addMover, banner } from "./zone_special_kit.js";
import {
  DEG, clamp, lerp, roll, rollRange, arenaOf, inRoom, pathable, afterEnemy, warn, hit, hitNow, circle, arc, rect, vec, yawDir, CAMERA_FACE,
  hero, frac, shieldBroken, onSphereFlat, inSphereFlat, randomRound, shuffle, predictionStrength, predictPoint, sweep, runSeq, cancelSeqs, displaceTo,
  addArmor, applyFlame, lockSlot, targetsIn, shareReady, angleTo, dist, emit, applyStatus, ticks,
} from "./zone_special_polaris_kit.js";
import { randomArenaPoint } from "./zone_special_kit.js";

const face = (e, x, y) => { e.dir = angleTo(e.x, e.y, x, y); };

/** 群槍圖陣的四個圖案（規格 patternTrees[0]：motif 的 world TRS × 節點；[序號, 右, 前]，單位格）。 */
export const SPEAR_PATTERNS = [
  // V（14 點，序號 0–3）
  [[0, -3.09, 0.05], [0, 0.06, -0.99], [0, 2.82, 0.05], [1, 0.03, 1.33], [1, -2.76, 1.77], [1, 2.37, 1.91], [2, 5.55, 3.39], [2, 5.07, 1.53], [2, -5.28, 1.37], [2, -5.46, 3.57], [3, 7.71, 5.19], [3, 7.5, 3.53], [3, -8.34, 5.23], [3, -7.95, 3.35]],
  // Polaris（13 點，序號 0–2）
  [[0, -0.1, 0.05], [1, -2.5, 0.05], [1, 2.48, 0.05], [1, -0.02, -2.3], [1, -0.02, 2.16], [2, -5.44, 0.05], [2, 4.94, 0.05], [2, -0.02, -4.25], [2, -0.02, 4.34], [2, 1.94, 1.75], [2, -2.06, 1.71], [2, -2.21, -2.16], [2, 1.81, -2.3]],
  // Spiral（17 點，序號 0–16）
  [[0, 0.65, -0.57], [1, 1.57, 0.1], [2, 1.1, 1.62], [3, -0.43, 1.49], [4, -2.0, 0.09], [5, -1.91, -1.76], [6, -0.66, -3.07], [7, 1.27, -3.2], [8, 2.8, -2.2], [9, 3.81, -0.74], [10, 3.44, 1.34], [11, 2.13, 3.05], [12, -0.14, 3.79], [13, -2.44, 2.86], [14, -4.03, 0.91], [15, -3.7, -1.29], [16, -3.5, -2.93]],
  // Flames（21 點，序號 0–4）
  [[0, -0.09, -3.52], [0, -1.22, -2.8], [0, 1.03, -2.76], [1, -2.3, -1.8], [1, 1.86, -1.47], [1, 2.77, -0.11], [1, 0.05, -1.47], [1, -0.39, -0.16], [1, -3.16, -0.24], [2, 2.86, 1.86], [2, 1.98, 3.12], [2, -0.92, 1.21], [2, -0.51, 3.13], [2, -3.21, 1.79], [2, -2.86, 3.16], [2, -2.86, 3.16], [3, 2.0, 4.74], [3, 0.13, 5.11], [4, 2.87, 6.42], [4, -0.34, 6.94], [4, -0.81, 8.67]],
];

// ================================================================ 投焰普攻

/**
 * 投焰普攻（Holy_Atk）：3／5／7 個預測落點逐一亮出 → 0.55 秒起依序丟出光彈 → 落地爆炸（r1.6×尺寸、0.4 AP 物理、附淨焰）。
 * 近似：每點的預測在施放當下一次算完（規格每點等 0.065 秒才取樣）。
 */
export function holyAtk(world, e) {
  const m = e.moves.holyAtk, h = hero(world);
  setCooldown(world, e, "holyAtk", m.cooldown);
  if (!h) return;
  face(e, h.x, h.y);
  const as = e.attackSpeed, prep = m.prepare / as, iv = m.interval / as, after = m.afterThrow / as;
  const n = m.count + (shieldBroken(e) ? m.shieldBonus : 0) + (frac(e) < 0.5 ? m.hpBonus : 0);
  const sx = e.x + Math.cos(e.dir) * m.front, sy = e.y + Math.sin(e.dir) * m.front;
  const throwStart = Math.max(prep, n * iv + 1 / 60); // 規格 SI：prepare − interval×n 為零或負時仍先等一格
  for (let j = 0; j < n; j++) {
    const p = predictPoint(world, h, prep + iv * j, predictionStrength(world));
    const o = onSphereFlat(world, n * m.spread);
    const end = sweep(world, h, { x: p.x + o.x, y: p.y + o.y });
    const size = lerp(m.sizeMin, m.sizeMax, dist(e.x, e.y, end.x, end.y) / m.sizeDist);
    const T = throwStart + j * iv, travel = dist(sx, sy, end.x, end.y) / m.speed;
    const make = (w) => hit(w, e, { shape: circle(end.x, end.y, m.radius * size), delay: T + travel - j * iv, coef: m.coef, stat: m.stat, type: m.type, style: "holy", tag: "polarisAtk", onHit: (w2, t) => applyFlame(w2, e, t) });
    if (j === 0) make(world); else afterEnemy(world, e, j * iv, make);
    afterEnemy(world, e, T, (w) => spawnProjectile(w, { source: e, x: sx, y: sy, dir: angleTo(sx, sy, end.x, end.y), speed: m.speed, maxDist: Math.max(0.1, dist(sx, sy, end.x, end.y)), r: 0.25, damage: 0, passWalls: true, style: "bossBolt", onHitRaw: () => false }));
  }
  const total = throwStart + n * iv + Math.max(1 / 60, after - n * iv);
  startAction(world, e, "holyAtk", [
    { name: "windup", seconds: throwStart },
    { name: "throw", seconds: total - throwStart },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

// ================================================================ 晝隙位移

/** 規格 Holy_GetGoodDashPosition：場中心每 25° 一個候選（半徑 Range(0.1,0.7)×場地半徑、離自己最多 8.5），人越少越好、太近自己扣分。 */
export function goodDashPosition(world, e) {
  const m = e.moves.holyDash, A = arenaOf(world);
  let best = null, bestScore = -Infinity;
  for (let deg = 0; deg < 360; deg += m.candStep) {
    const r = A.radius * rollRange(world, m.candRadius[0], m.candRadius[1]);
    let c = { x: A.x + Math.cos(yawDir(deg)) * r, y: A.y + Math.sin(yawDir(deg)) * r };
    const dx = c.x - e.x, dy = c.y - e.y, len = Math.hypot(dx, dy);
    if (len > m.clamp) c = { x: e.x + (dx / len) * m.clamp, y: e.y + (dy / len) * m.clamp };
    let score = 10;
    for (const x of world.entities) if (x.alive && (x.type === "hero" || x.type === "enemy") && dist(x.x, x.y, c.x, c.y) < m.crowdRadius) score--;
    if (dist(c.x, c.y, e.x, e.y) < m.nearSelf) score -= 5;
    score *= rollRange(world, m.jitter[0], m.jitter[1]);
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best;
}

/** 晝隙位移（Holy_Dash）：施法 0.25 → 隱去身形、以速度 20 EaseOutQuad 移到點（仍可被打）。consume=false：反制落空等流程直接建立狀態、不耗充能。 */
export function holyDash(world, e, point = null, consume = true) {
  const m = e.moves.holyDash;
  if (consume) useCharge(world, e, "holyDash", m.cooldown);
  const p = point ?? goodDashPosition(world, e);
  const dest = inRoom(world, p.x, p.y, 1 + e.r);
  const ch = channelOf(e, m.channel), seconds = Math.max(1 / 60, dist(e.x, e.y, dest.x, dest.y) / m.speed);
  startAction(world, e, "holyDash", [
    { name: "windup", seconds: ch, onStart: (w, self) => warn(w, self, circle(dest.x, dest.y, 1.4), ch + seconds, "aim") },
    {
      name: "dash", seconds,
      onStart: (w, self) => {
        emit(w, "enemy.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: dest.x, toY: dest.y });
        displaceTo(w, self, dest.x, dest.y, seconds, easeOutQuad, { hide: true });
      },
    },
  ]);
  return true;
}

// ================================================================ 瞬護甲幕（AI 不派送）

export function holyShortGuard(world, e) {
  const m = e.moves.holyShortGuard;
  setCooldown(world, e, "holyShortGuard", m.cooldown);
  const ch = channelOf(e, m.channel);
  startAction(world, e, "holyShortGuard", [
    { name: "windup", seconds: ch, onStart: (w, self) => { warn(w, self, circle(self.x, self.y, 1.8), ch, "holy"); emit(w, "boss.charge", { entityId: self.id, seconds: ch }); } },
    { name: "guard", seconds: 1 / 60, onStart: (w, self) => { addArmor(w, self, m.armor, m.duration); banner(w, "polarisGuard"); } },
  ]);
}

// ================================================================ 散焰

export function holyScatter(world, e) {
  const m = e.moves.holyScatter, h = hero(world);
  setCooldown(world, e, "holyScatter", m.cooldown);
  if (h) face(e, h.x, h.y);
  const ch = channelOf(e, m.channel);
  startAction(world, e, "holyScatter", [
    {
      name: "windup", seconds: ch + m.delay,
      onStart: (w, self) => hit(w, self, { shape: arc(self.x, self.y, m.radius, self.dir, (m.arcDeg / 2) * DEG), delay: ch + m.delay, coef: m.coef, stat: m.stat, type: m.type, style: "holy", tag: "polarisScatter", knockback: { dist: m.knockback, time: m.knockbackTime }, onHit: (w2, t) => applyFlame(w2, self, t) }),
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

// ================================================================ 自淨

/** 自淨的分數（規格）：火＋光＋暗層數＋(寒冷 ? 2 : 0)。 */
export function cleanseScore(e) {
  const s = (k) => e.statuses?.[`el_${k}`]?.stacks ?? 0;
  return s("fire") + s("light") + s("dark") + (e.statuses?.el_cold ? e.moves.holyCleanse.coldScore : 0);
}
export function holyCleanse(world, e) {
  const m = e.moves.holyCleanse;
  setCooldown(world, e, "holyCleanse", m.cooldown);
  e.dir = CAMERA_FACE; // 規格：1 秒轉向鏡頭（本作直接轉）
  const ch = channelOf(e, m.channel);
  startAction(world, e, "holyCleanse", [
    {
      name: "windup", seconds: ch,
      onStart: (w, self) => { warn(w, self, circle(self.x, self.y, 2.2), ch, "holy"); emit(w, "boss.charge", { entityId: self.id, seconds: ch }); },
      onEnd: (w, self) => {
        for (const k of Object.keys(self.statuses)) if (k.startsWith("el_")) { delete self.statuses[k]; emit(w, "status", { targetId: self.id, status: k, on: false }); }
        banner(w, "polarisCleanse");
        // 規格 DefaultDamage(目前生命×0.05).Dispatch(自己)：走傷害管線（護甲、護盾、事件），不是直接設生命
        dealDamage(w, { source: self, target: self, base: self.hp * m.selfDamage, type: "physical", tags: { skill: "polarisCleanse", self: true }, procs: false });
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

// ================================================================ 受擊反制

export function holyCounter(world, e) {
  const m = e.moves.holyCounter;
  setCooldown(world, e, "holyCounter", m.cooldown);
  const ch = channelOf(e, m.channel);
  startAction(world, e, "holyCounter", [
    { name: "windup", seconds: ch, onStart: (w, self) => { warn(w, self, circle(self.x, self.y, 2.4), ch + m.duration, "holy"); emit(w, "boss.charge", { entityId: self.id, seconds: ch + m.duration }); } },
    {
      name: "charge", seconds: m.duration,
      onStart: (w, self) => {
        addArmor(w, self, m.armor, m.duration);
        self.ai.counter = { active: true, did: false, armor: self.ai.armor[self.ai.armor.length - 1] };
        banner(w, "polarisCounter");
      },
      onEnd: (w, self) => endCounter(w, self),
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}
/** 反制狀態結束（時間到）：沒反制到就晝隙位移到好位置（規格：沒有另加存活條件）。 */
function endCounter(world, e) {
  const c = e.ai.counter;
  if (!c?.active) return;
  c.active = false;
  if (c.armor) c.armor.until = world.tick;
  if (!c.did) holyDash(world, e, null, false);
}
/** 被英雄的技能打到（zone_special_polaris.js 的受傷掛點呼叫）：射出拆解彈、首領定身 1 秒、狀態結束。 */
export function triggerCounter(world, e, slot) {
  const m = e.moves.holyCounter, c = e.ai.counter, h = hero(world);
  if (!c?.active || !h?.alive) return;
  c.active = false; c.did = true;
  if (c.armor) c.armor.until = world.tick;
  emit(world, "boss.sealStrike", { x: e.x, y: e.y });
  spawnProjectile(world, {
    source: e, x: e.x, y: e.y, dir: angleTo(e.x, e.y, h.x, h.y), speed: m.speed, maxSpeed: m.maxSpeed, accel: m.accel, r: 0.3, maxDist: 80, homingId: h.id, turnRate: 14, passWalls: true, style: "bossBolt", damage: 0,
    onHitRaw: (w, t) => {
      if (t.type !== "hero" || passesThrough(w, t)) return false; // 迴避／無敵中穿過
      applyStatus(w, t, "stun", { duration: m.stun, source: e }); // 規格：先暈，再驗技能
      disarm(w, e, t, slot);
      return true;
    },
  });
  startAction(world, e, "daze", [{ name: "recover", seconds: m.daze }]);
}
/**
 * 拆解：卸下被反制的技能，丟到 12 格外（最多 30 次找點；都不行用最後一個）。
 * 本作近似：技能不真的卸裝（run 層的裝備不動），改成「鎖住該槽，直到英雄走到落點撿回」（最多 20 秒）；同時留 world.flags.polarisDisarm 給 session 做真的卸裝。
 */
function disarm(world, e, h, slot) {
  const m = e.moves.holyCounter;
  if (!h.skills?.[slot]) return;
  let dest = null;
  for (let i = 0; i < m.tries; i++) {
    const o = onSphereFlat(world, 1), len = Math.hypot(o.x, o.y) || 1;
    dest = sweep(world, h, { x: h.x + (o.x / len) * m.dropDist, y: h.y + (o.y / len) * m.dropDist });
    if (dist(dest.x, dest.y, h.x, h.y) > m.dropMin) break;
  }
  const lock = lockSlot(world, e, slot, m.lockMax, "disarm", h);
  const travel = dist(h.x, h.y, dest.x, dest.y) / m.tokenSpeed;
  const d = { slot, x: dest.x, y: dest.y, lock, landed: false, marker: null };
  (e.ai.disarms ??= []).push(d);
  (world.flags.polarisDisarm ??= []).push({ slot, x: dest.x, y: dest.y, tick: world.tick });
  banner(world, "polarisDisarm");
  spawnProjectile(world, { source: e, x: h.x, y: h.y, dir: angleTo(h.x, h.y, dest.x, dest.y), speed: m.tokenSpeed, maxDist: Math.max(0.1, dist(h.x, h.y, dest.x, dest.y)), r: 0.2, damage: 0, passWalls: true, style: "iceShard", onHitRaw: () => false });
  afterEnemy(world, e, travel, (w) => { d.landed = true; d.marker = warn(w, e, circle(d.x, d.y, 0.9), Math.max(0.1, (lock.until - w.tick) / 60), "safe"); });
}

// ================================================================ 群槍圖陣

/** 長槍從 start 加速飛到 pos 要幾秒（初速 0、加速 150、上限 100）。 */
function spearTime(m, d) {
  const tCap = m.maxSpeed / m.accel, dCap = 0.5 * m.accel * tCap * tCap;
  return d <= dCap ? Math.sqrt((2 * d) / m.accel) : tCap + (d - dCap) / m.maxSpeed;
}
export function holyGoldenSpear(world, e, patternIndex = null) {
  const m = e.moves.holyGoldenSpear, h = hero(world);
  setCooldown(world, e, "holyGoldenSpear", m.cooldown);
  if (!h) return;
  const point = { x: h.x, y: h.y };
  face(e, point.x, point.y);
  banner(world, "polarisGoldenSpear");
  // 側移：左右各延 13（LinearSweep），距離 × Range(0.9,1.1)，第一邊嚴格較大才選第一（右）
  const n = angleTo(e.x, e.y, point.x, point.y);
  const s1 = sweep(world, e, { x: e.x + Math.cos(n + Math.PI / 2) * m.side, y: e.y + Math.sin(n + Math.PI / 2) * m.side });
  const s2 = sweep(world, e, { x: e.x + Math.cos(n - Math.PI / 2) * m.side, y: e.y + Math.sin(n - Math.PI / 2) * m.side });
  const d1 = dist(e.x, e.y, s1.x, s1.y) * rollRange(world, 0.9, 1.1), d2 = dist(e.x, e.y, s2.x, s2.y) * rollRange(world, 0.9, 1.1);
  const side = d1 > d2 ? s1 : s2;
  const sx = e.x, sy = e.y;
  displaceTo(world, e, side.x, side.y, m.sideTime, easeInOutQuad);
  const ch = channelOf(e, m.channel);
  // 生成器建立時首領的位置（照位移曲線預先算，好讓預警與真正的落點一致；有障礙時略有誤差，近似）
  const k = easeInOutQuad(Math.min(1, ch / m.sideTime));
  const C = { x: sx + (side.x - sx) * k, y: sy + (side.y - sy) * k };
  let P = point;
  const dd = dist(C.x, C.y, P.x, P.y);
  if (dd < m.minDist && dd > 1e-6) P = { x: C.x + ((P.x - C.x) / dd) * m.minDist, y: C.y + ((P.y - C.y) / dd) * m.minDist };
  const fwd = angleTo(C.x, C.y, P.x, P.y), right = fwd + Math.PI / 2;
  // 本作：施放當下就選圖案（規格在生成器建立時才抽），通道期間先用 aim 樣式標出全部落點
  const pattern = SPEAR_PATTERNS[patternIndex ?? Math.min(3, Math.floor(rollRange(world, 0, 4)))];
  const M = Math.max(...pattern.map((p) => p[0]));
  const gap = m.sequence / Math.max(1, M);
  const nodes = pattern.map(([seq, x, z]) => ({ seq, x: P.x + Math.cos(right) * x + Math.cos(fwd) * z, y: P.y + Math.sin(right) * x + Math.sin(fwd) * z }));
  for (const nd of nodes) warn(world, e, circle(nd.x, nd.y, 0.7), ch + nd.seq * gap + 0.25, "aim");
  startAction(world, e, "holyGoldenSpear", [
    { name: "windup", seconds: ch, onEnd: (w, self) => runSeq(w, self, spearSeq(w, self, nodes, M, gap, C), "spear") },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}
function* spearSeq(world, e, nodes, M, gap, C) {
  const m = e.moves.holyGoldenSpear;
  for (let i = 0; i <= M; i++) {
    for (const nd of nodes) if (nd.seq === i) afterEnemy(world, e, rollRange(world, 0, m.jitter), (w) => fireSpear(w, e, nd, C));
    yield gap; // 規格：每序列後等 0.55/M，含最後一組
  }
}
function fireSpear(world, e, nd, C) {
  const m = e.moves.holyGoldenSpear;
  const dx = nd.x - C.x, dy = nd.y - C.y, len = Math.hypot(dx, dy) || 1;
  const o = onSphereFlat(world, m.scatter);
  const start = { x: e.x - (dx / len) * m.back + o.x, y: e.y - (dy / len) * m.back + o.y };
  const d = Math.max(0.2, dist(start.x, start.y, nd.x, nd.y)), dir = angleTo(start.x, start.y, nd.x, nd.y);
  warn(world, e, rect(start.x, start.y, dir, d, 0.9), spearTime(m, d), "holy");
  spawnProjectile(world, {
    source: e, x: start.x, y: start.y, dir, speed: 0, accel: m.accel, maxSpeed: m.maxSpeed, maxDist: d, r: m.r, passWalls: true, style: "blade",
    damage: e[m.stat] * m.coef, type: m.type, tags: { skill: "polarisSpear" },
  });
}

// ================================================================ 灼域回流

export function holyPurgatory(world, e) {
  const m = e.moves.holyPurgatory;
  useCharge(world, e, "holyPurgatory", m.cooldown);
  const ch = channelOf(e, m.channel);
  banner(world, "polarisPurgatory");
  startAction(world, e, "holyPurgatory", [
    { name: "windup", seconds: ch, onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, seconds: ch }), onEnd: (w, self) => spawnPurgatory(w, self) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}
/** 規格 Holy_Purgatory_Spawner：灼域點（預測＋隨機補足）、十輪排斥修正後各建一個灼域。回傳點列表（測試用）。 */
export function purgatoryPoints(world, e) {
  const m = e.moves.holyPurgatory, h = hero(world);
  const count = 1 + (shieldBroken(e) ? 2 : 0) + (frac(e) < 0.5 ? 3 : 0);
  const pts = h?.alive ? [predictPoint(world, h, m.predictDelay, predictionStrength(world))] : [];
  shuffle(world, pts);
  while (pts.length > count) pts.shift();
  while (pts.length < count) pts.push(randomArenaPoint(world));
  for (let round = 0; round < m.rounds; round++) {
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      let ref = { x: e.x, y: e.y }, best = dist(p.x, p.y, e.x, e.y);
      for (let j = 0; j < pts.length; j++) if (j !== i) { const d = dist(p.x, p.y, pts[j].x, pts[j].y); if (d < best) { best = d; ref = pts[j]; } }
      if (best <= m.repel && best > 1e-9) pts[i] = inRoom(world, p.x + ((p.x - ref.x) / best) * m.push, p.y + ((p.y - ref.y) / best) * m.push);
    }
  }
  return pts;
}
function spawnPurgatory(world, e) {
  const m = e.moves.holyPurgatory;
  for (const p of purgatoryPoints(world, e)) {
    hit(world, e, {
      shape: circle(p.x, p.y, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, type: m.type, knockup: m.knockup, style: "holy", tag: "polarisPurgatory",
      onHit: (w, t) => purgatoryTouch(w, e, t),
      onResolve: (w) => burningFloor(w, e, p),
    });
  }
}
/** 灼域／灼地命中：附淨焰＋從受擊者身上飛一顆治療球回首領（命中時回首領最大生命 1%）。 */
function purgatoryTouch(world, e, t) {
  const m = e.moves.holyPurgatory;
  applyFlame(world, e, t);
  spawnProjectile(world, {
    source: e, team: "hero", x: t.x, y: t.y, dir: angleTo(t.x, t.y, e.x, e.y), speed: m.orbSpeed, r: 0.3, maxDist: 90, homingId: e.id, turnRate: 10, passWalls: true, style: "bossBolt", damage: 0,
    onHitRaw: (w, x) => { if (x !== e) return false; heal(w, e, e.maxHp * m.orbHeal, "polarisOrb"); return true; },
  });
}
function burningFloor(world, e, p) {
  const m = e.moves.holyPurgatory;
  const key = `polarisFloor${(e.ai.floorSeq = (e.ai.floorSeq ?? 0) + 1)}`;
  emit(world, "ink.zone", { x: p.x, y: p.y, r: m.radius, seconds: m.floorTicks * m.floorInterval, style: "fire", sourceId: e.id }); // style：畫面配色（燃燒地面；稽核 B6）
  runSeq(world, e, (function* () {
    for (let k = 0; k < m.floorTicks; k++) {
      for (const t of targetsIn(world, e, circle(p.x, p.y, m.radius))) {
        if (!shareReady(world, e, key, t.id, m.floorCd)) continue;
        if (hitNow(world, e, t, { coef: m.floorCoef, stat: m.stat, type: m.type, tag: "polarisFloor", origin: p })) purgatoryTouch(world, e, t);
      }
      yield m.floorInterval;
    }
  })(), "purgatory");
}

// ================================================================ 環軌火雨

export function holyRainFire(world, e) {
  const m = e.moves.holyRainFire, A = arenaOf(world);
  setCooldown(world, e, "holyRainFire", m.cooldown);
  banner(world, "polarisRainFire");
  e.invulnUntil = Infinity; // 規格：3600 秒無敵綁在本招
  displaceTo(world, e, A.x, A.y, m.move, easeInOutQuad);
  e.dir = CAMERA_FACE;
  let total = m.move + m.afterMove + m.postLastWave;
  for (let w = 0; w < m.waves; w++) total += lerp(m.intervals[0], m.intervals[1], w / (m.waves - 1));
  startAction(world, e, "holyRainFire", [
    { name: "charge", seconds: total, onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, seconds: m.move + m.afterMove }), onEnd: (w, self) => { self.invulnUntil = 0; } },
    { name: "recover", seconds: m.daze },
  ], { onInterrupt: (w, self) => { self.invulnUntil = 0; cancelSeqs(self, "rainFire"); } }); // 被打斷：無敵跟著解除（不然會無敵到下一次火雨），還沒落的幾波也不落了
  runSeq(world, e, (function* () {
    yield m.move + m.afterMove;
    for (let w = 0; w < m.waves; w++) {
      const offset = w < m.firstOffsets.length ? m.firstOffsets[w] : rollRange(world, 0, 360);
      runSeq(world, e, rainWave(world, e, w, offset), "rainFire");
      yield lerp(m.intervals[0], m.intervals[1], w / (m.waves - 1));
    }
  })(), "rainFire");
}
/** 一波火雨：8 層 × 8 方向；每個點圓 r1.5、0.7 秒後命中，期間繞著首領轉（角速度依波次）。 */
function* rainWave(world, e, w, offset) {
  const m = e.moves.holyRainFire;
  for (let layer = 0; layer < m.layers; layer++) {
    for (let a = 0; a < m.angles; a++) {
      const ang = yawDir((360 / m.angles) * a + offset), r = m.step * 0.7 + layer * m.step;
      const cx = e.x + Math.cos(ang) * r, cy = e.y + Math.sin(ang) * r;
      if (!pathable(world, cx, cy)) continue; // 規格：導航 PathComplete 才建，也不耗角速度亂數
      const omega = (w % 3 === 0 ? m.spin : w % 3 === 1 ? -m.spin : rollRange(world, -m.spinRandom, m.spinRandom)) * DEG;
      const area = hit(world, e, { shape: circle(cx, cy, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, type: m.type, style: "holy", tag: "polarisRain", onHit: (w2, t) => applyFlame(w2, e, t) });
      addMover(e, {
        area,
        step(wd, dt) {
          const s = area.shape, d = dist(e.x, e.y, s.x, s.y), yaw = angleTo(e.x, e.y, s.x, s.y) + omega * dt;
          s.x = e.x + Math.cos(yaw) * d; s.y = e.y + Math.sin(yaw) * d;
          area.x = s.x; area.y = s.y;
        },
      });
    }
    yield m.layerGap;
  }
}

// ================================================================ 裂隙召集

/** 召喚池（缺的 id 換成備援）。 */
export function summonPool(world, e, index) {
  const pick = (ids) => ids.filter((id) => world.content.get(id));
  const pool = pick(e.params.summonPools[index] ?? []);
  return pool.length >= 2 ? pool : pick(e.params.summonFallback);
}
export function holySummon(world, e, poolIndex = null) {
  const m = e.moves.holySummon, A = arenaOf(world);
  setCooldown(world, e, "holySummon", m.cooldown);
  banner(world, "polarisSummon");
  e.dir = CAMERA_FACE;
  displaceTo(world, e, A.x, A.y - m.offset, m.move, easeInOutQuad); // 中心＋鏡頭前方（畫面上方）1.5
  const center = inRoom(world, A.x, A.y + m.offset); // 出生點：中心＋鏡頭後方（畫面下方）1.5
  const total = m.move + m.riftDelay + m.batches * m.batchGap;
  startAction(world, e, "holySummon", [
    { name: "call", seconds: total },
    { name: "recover", seconds: m.endDaze, onStart: (w, self) => { self.ai.abilityLockUntil = w.enemyClock + ticks(m.abilityLock); } },
  ]);
  const act = e.action;
  runSeq(world, e, (function* () {
    yield m.move;
    emit(world, "boss.charge", { entityId: e.id, seconds: m.riftDelay });
    warn(world, e, circle(center.x, center.y, 2.6), m.riftDelay + m.batches * m.batchGap, "holy"); // 裂隙
    yield m.riftDelay;
    const pool = summonPool(world, e, poolIndex ?? Math.min(2, Math.floor(rollRange(world, 0, 3))));
    const state = { iteration: 0 };
    for (let b = 0; b < m.batches; b++) {
      if (!e.alive || e.action !== act) return; // 規格：每批前檢查原頻道還活著
      const id = b < m.firstBatches ? pool[0] : pool[Math.min(pool.length - 1, Math.floor(rollRange(world, 1, pool.length)))]; // 規格整數 Range(1, Count)
      spawnBatch(world, e, id, center, state);
      yield m.batchGap;
    }
  })(), "summon");
}
/** 一批：人口 RandomRound(1×人口倍率)；第一隻在出生點，之後世界座標左右交錯（偶數往左）floor(i/2)×2＋隨機 1.5。 */
function spawnBatch(world, e, id, center, state) {
  const m = e.moves.holySummon;
  const count = randomRound(world, 1 * (world.encounter?.scale?.population ?? 1)); // 假設：單人人口倍率 1
  for (let k = 0; k < count; k++) {
    state.iteration++;
    let p = center;
    if (state.iteration > 1) {
      const o = inSphereFlat(world, m.jitter), side = state.iteration % 2 === 0 ? -1 : 1;
      p = inRoom(world, center.x + side * Math.floor(state.iteration / 2) * m.spread + o.x, center.y + o.y);
    }
    const yaw = CAMERA_FACE + rollRange(world, -30, 30) * DEG;
    const s = createEnemy(world, id, p.x, p.y, { scale: world.encounter?.scale ?? { hp: 1, damage: 1 }, mirage: false, spawnTime: m.spawnTime });
    s.summonerId = e.id; // 召喚者死亡時一起倒下；不是 boss（不會擋住勝利）
    s.dir = yaw;
    emit(world, "enemy.summon", { entityId: s.id });
  }
}
