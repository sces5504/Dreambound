// 晝蝕雙相者・獸相（Monster）的 8 個招式（規格 portable/POLARIS_MONSTER_*.md；潛襲 CursedDive 是空條目，不做）。
// 每個函式＝一次施放：設冷卻／充能、開始動作（通道 → 判定 → 收招）；長流程（扇雷、落星、落擊線）用 runSeq 序列。
// 數值在 content/batches/zone_special_polaris.js 的 moves；誰在什麼時候放哪招由 zone_special_polaris.js 的獸相 AI 決定。

import { standingOf } from "../heroes.js";
import { startAction, setCooldown, channelOf, postOf } from "../enemies/common.js";
import { applyElement } from "../statuses.js";
import { easeOutQuad, easeInOutQuad, linear, movePhase, useCharge, addMover, banner, randomArenaPoint } from "./zone_special_kit.js";
import {
  DEG, clamp, lerp, roll, rollRange, arenaOf, inRoom, pathable, warn, hit, hitNow, circle, arc, rect, vec, yawDir, CAMERA_FACE,
  hero, frac, specialMult, onSphereFlat, randomRound, shuffle, predictionStrength, predictPoint, sweep, runSeq, displaceTo, displacing,
  addArmor, applyBleed, lockSlot, activeSlots, targetsIn, shareReady, angleTo, dist, emit, applyStatus,
} from "./zone_special_polaris_kit.js";

const face = (e, x, y) => { e.dir = angleTo(e.x, e.y, x, y); };
/** 有充能＋最短間隔（規格 minimumDelay）的招式記一次使用。 */
function spend(world, e, move) {
  const m = e.moves[move];
  useCharge(world, e, move, m.cooldown);
  if (m.minDelay) (e.ai.minDelay ??= {})[move] = world.enemyClock + Math.round(m.minDelay * 60);
}

// ================================================================ 獸相雙揮（普攻）

const atkShape = (e, m) => arc(e.x, e.y, m.radius, e.dir, (m.arcDeg / 2) * DEG);
/** 每擊判定後往施放方向前移 1.5（0.5 秒÷攻速、EaseOutQuad）。 */
function lunge(world, e, m) {
  const to = sweep(world, e, { x: e.x + Math.cos(e.dir) * m.lunge, y: e.y + Math.sin(e.dir) * m.lunge });
  displaceTo(world, e, to.x, to.y, m.lungeTime / e.attackSpeed, easeOutQuad);
}
export function monsterAtk(world, e) {
  const m = e.moves.monsterAtk, h = hero(world), as = e.attackSpeed;
  setCooldown(world, e, "monsterAtk", m.cooldown);
  if (h) face(e, h.x, h.y);
  startAction(world, e, "monsterAtk", [
    { name: "windup", seconds: m.firstDelay / as, onStart: (w, self) => hit(w, self, { shape: atkShape(self, m), delay: m.firstDelay / as, coef: m.firstCoef, stat: m.stat, type: m.type, follow: true, tag: "polarisClaw1", hitstop: 0.05 }) },
    { name: "strike", seconds: Math.max(1 / 60, (m.firstChannel - m.firstDelay) / as), onStart: (w, self) => lunge(w, self, m) },
    // 本作：接擊的 0.25 秒等待留在動作內（規格的原生協程期間 AI 可能做別的事）
    { name: "gap", seconds: m.secondDelay / as, onEnd: (w, self) => trySecond(w, self) },
  ]);
}
/** 第二擊機率（規格）：2×缺血比例×特殊技能倍率，狂勢再 ×2；Random.value ≥ 機率就不接（等號失敗、不夾）。 */
export const secondChance = (world, e) => e.moves.monsterAtk.chanceScale * (1 - e.hp / e.maxHp) * specialMult(world) * (e.ai.rage ? 2 : 1);
function trySecond(world, e) {
  const m = e.moves.monsterAtk, h = hero(world), as = e.attackSpeed;
  if (!h?.alive || e.statuses.stun || displacing(e)) return;
  if (roll(world) >= secondChance(world, e)) return;
  if (dist(e.x, e.y, h.x, h.y) >= m.maxDistance) return;
  face(e, h.x, h.y);
  setCooldown(world, e, "monsterAtk", m.cooldown); // 規格 restartAttackCooldownOnSecondAtk：冷卻重設為未縮放的最大冷卻
  startAction(world, e, "monsterAtk2", [
    { name: "windup", seconds: m.secondHitDelay / as, onStart: (w, self) => hit(w, self, { shape: atkShape(self, m), delay: m.secondHitDelay / as, coef: m.secondCoef, stat: m.stat, type: m.type, follow: true, tag: "polarisClaw2", hitstop: 0.06 }) },
    { name: "strike", seconds: Math.max(1 / 60, (m.secondChannel - m.secondHitDelay) / as), onStart: (w, self) => lunge(w, self, m) },
    { name: "recover", seconds: m.postDaze / as },
  ]);
}

// ================================================================ 獸相移衝

/** 移衝的位移本體（規格 Monster_Dash：時長 clamp(距離/20, 0.2, 0.5)×0.75、EaseInOutQuad、無傷害）。回傳秒數。 */
export function dashTo(world, e, p) {
  const m = e.moves.monsterDash;
  const dest = inRoom(world, p.x, p.y, 1 + e.r);
  const d = dist(e.x, e.y, dest.x, dest.y), seconds = clamp(d / m.perSpeed, m.clampTime[0], m.clampTime[1]) * m.timeScale;
  emit(world, "boss.jump", { entityId: e.id });
  warn(world, e, rect(e.x, e.y, angleTo(e.x, e.y, dest.x, dest.y), Math.max(0.5, d), 1.4), seconds, "aim");
  e.dir = angleTo(e.x, e.y, dest.x, dest.y);
  displaceTo(world, e, dest.x, dest.y, seconds, easeInOutQuad);
  return seconds;
}
export function monsterDash(world, e, point = null) {
  const m = e.moves.monsterDash, h = hero(world);
  spend(world, e, "monsterDash");
  let p = point ?? (h ? predictPoint(world, h, m.predictDelay, predictionStrength(world)) : { x: e.x, y: e.y });
  const d = dist(e.x, e.y, p.x, p.y);
  if (d > m.range) p = { x: e.x + ((p.x - e.x) / d) * m.range, y: e.y + ((p.y - e.y) / d) * m.range }; // range 12 夾住
  const seconds = dashTo(world, e, p);
  startAction(world, e, "monsterDash", [{ name: "dash", seconds }]);
}

// ================================================================ 帶傷斬衝

export function monsterSlashDash(world, e) {
  const m = e.moves.monsterSlashDash, h = hero(world);
  spend(world, e, "monsterSlashDash");
  if (h) face(e, h.x, h.y);
  const dir = e.dir, ch = channelOf(e, m.channel);
  startAction(world, e, "monsterSlashDash", [
    {
      name: "windup", seconds: ch,
      onStart: (w, self) => { warn(w, self, rect(self.x, self.y, dir, m.distance + m.length, m.width), ch + m.duration, "boss"); emit(w, "boss.charge", { entityId: self.id, seconds: ch }); },
    },
    {
      name: "dash", seconds: m.duration,
      onStart: (w, self) => {
        const end = sweep(w, self, { x: self.x + Math.cos(dir) * m.distance, y: self.y + Math.sin(dir) * m.distance }, 24);
        const st = { last: { x: self.x, y: self.y }, hit: new Set(), t: 0 };
        const sweepHit = (w2, s) => {
          if (st.t < m.grace) { st.last = { x: s.x, y: s.y }; return; } // 寬限期內不判定（規格 age ≥ grace 才掃）
          const len = dist(st.last.x, st.last.y, s.x, s.y) + m.length;
          for (const t of targetsIn(w2, s, rect(st.last.x, st.last.y, dir, len, m.width))) {
            if (st.hit.has(t.id)) continue;
            st.hit.add(t.id);
            const r = hitNow(w2, s, t, { coef: m.coef, stat: m.stat, type: m.type, tag: "polarisSlash", knockback: { dist: m.knockback, time: m.knockbackTime, dir }, hitstop: 0.06 });
            if (r) applyBleed(w2, s, t, m.bleedRatio, m.bleedCount, m.bleedInterval); // 規格：命中無條件附流血
          }
          st.last = { x: s.x, y: s.y };
        };
        displaceTo(w, self, end.x, end.y, m.duration, easeOutQuad, { onStep: (w2, s, d) => { st.t = d.t; sweepHit(w2, s); }, onEnd: (w2, s) => { st.t = Infinity; sweepHit(w2, s); } });
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

// ================================================================ 獸相環掃

export function monsterCircularSwipe(world, e) {
  const m = e.moves.monsterCircularSwipe;
  setCooldown(world, e, "monsterCircularSwipe", m.cooldown);
  const ch = channelOf(e, m.channel);
  startAction(world, e, "monsterCircularSwipe", [
    { name: "windup", seconds: ch + m.delay, onStart: (w, self) => hit(w, self, { shape: circle(self.x, self.y, m.radius), delay: ch + m.delay, coef: m.coef, stat: m.stat, type: m.type, follow: true, tag: "polarisSwipe", hitstop: 0.06 }) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

// ================================================================ 跳躍重踏

export function monsterJumpStomp(world, e) {
  const m = e.moves.monsterJumpStomp, h = hero(world);
  setCooldown(world, e, "monsterJumpStomp", m.cooldown);
  const p = inRoom(world, h?.x ?? e.x, h?.y ?? e.y, 1 + e.r);
  face(e, p.x, p.y);
  banner(world, "polarisJump");
  const ch = channelOf(e, m.channel);
  startAction(world, e, "monsterJumpStomp", [
    {
      name: "windup", seconds: ch,
      onStart: (w, self) => { warn(w, self, circle(p.x, p.y, m.radius), ch + m.jump + m.delay, "boss"); warn(w, self, circle(p.x, p.y, m.bigRadius), ch + m.jump + m.delay, "aim"); },
    },
    movePhase("dash", m.jump, p, linear, {
      phasing: true, jump: m.jumpHeight,
      onEnd: (w, self) => {
        emit(w, "boss.land", { x: p.x, y: p.y });
        self.dir = CAMERA_FACE;
        hit(w, self, {
          shape: circle(p.x, p.y, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, type: m.type, knockup: m.knockup, knockback: { dist: m.knockback, time: m.knockbackTime }, tag: "polarisStomp", warn: false, hitstop: 0.06,
          onResolve: (w2) => hit(w2, self, {
            shape: circle(p.x, p.y, m.bigRadius), delay: m.bigDelay, coef: m.bigCoef, stat: m.stat, type: m.type, stun: m.stun, knockback: { dist: m.bigKnockback, time: m.bigKnockbackTime }, style: "heavy", tag: "polarisStompBig", hitstop: 0.08,
            onResolve: (w3) => { emit(w3, "boss.sealStrike", { x: p.x, y: p.y }); runSeq(w3, self, starfall(w3, self), "starfall"); },
          }),
        });
      },
    }),
    { name: "recover", seconds: m.postDaze },
  ]);
}
/** 擴爆後的落雨：120 顆、每 0.05 秒；Random.value < 0.2×存活英雄數 → 英雄身旁 5.5 內，否則場地隨機點。 */
function* starfall(world, e) {
  const m = e.moves.monsterJumpStomp;
  const alive = world.heroes.length > 1 ? standingOf(world) : hero(world)?.alive ? 1 : 0; // 存活英雄數（多人：站著的人數）
  for (let k = 0; k < m.starCount; k++) {
    const h = hero(world);
    let p;
    if (roll(world) < m.targeted * alive && h) { const o = onSphereFlat(world, m.starSpread); p = sweep(world, h, { x: h.x + o.x, y: h.y + o.y }); }
    else p = randomArenaPoint(world);
    hit(world, e, { shape: circle(p.x, p.y, m.starRadius), delay: m.starDelay, coef: m.starCoef, stat: m.stat, type: m.type, element: "light", style: "holy", tag: "polarisStar" });
    yield m.starGap;
  }
}

// ================================================================ 移衝扇雷

/** 狂勢（Se PizzaLightning_Rage）：移速 +40%、攻速 +35%、不可阻擋（本作永久，規格沒有計時）。 */
function applyRage(world, e) {
  const m = e.moves.monsterPizzaLightning;
  e.ai.rage = true;
  e.speed *= 1 + m.rageSpeed;
  e.attackSpeed += m.rageHaste;
  emit(world, "enemy.rage", { entityId: e.id, x: e.x, y: e.y });
  banner(world, "polarisRage");
}
export function monsterPizzaLightning(world, e) {
  const m = e.moves.monsterPizzaLightning;
  setCooldown(world, e, "monsterPizzaLightning", m.cooldown);
  banner(world, "polarisPizza");
  e.invulnUntil = Infinity; // 規格：施法起 5 秒無敵、生成器再給綁定的無敵 → 整段無敵
  const ch = channelOf(e, m.channel);
  emit(world, "boss.charge", { entityId: e.id, seconds: ch });
  warn(world, e, circle(e.x, e.y, 3.2), ch, "boss");
  startAction(world, e, "monsterPizzaLightning", [{ name: "charge", seconds: 999 }]);
  const act = e.action;
  runSeq(world, e, pizzaSeq(world, e, ch, act), "pizza");
}
function* pizzaSeq(world, e, ch, act) {
  const m = e.moves.monsterPizzaLightning, A = arenaOf(world);
  yield ch;
  let first = false;
  if (!e.ai.rage) { applyRage(world, e); first = true; }
  yield m.initDelay;
  const skipped = randomRound(world, m.maxSkipped * (1 - specialMult(world))); // 規格：沒有夾 0..max，難度 > 1 會增加波數
  const waves = m.waves - skipped;
  let angle = rollRange(world, 0, 360);
  for (let w = 0; w < waves; w++) {
    angle += rollRange(world, m.turn[0], m.turn[1]) * (roll(world) < 0.5 ? -1 : 1);
    const dest = { x: A.x + Math.cos(yawDir(angle)) * (A.radius - m.inset), y: A.y + Math.sin(yawDir(angle)) * (A.radius - m.inset) };
    dashTo(world, e, dest);
    yield 0;
    yield { while: () => displacing(e) };
    const h = hero(world);
    let main = angleTo(e.x, e.y, A.x, A.y);
    if (h?.alive) { const p = predictPoint(world, h, m.delay, predictionStrength(world)); main = angleTo(e.x, e.y, p.x, p.y); }
    const count = clamp(1 + w, 1, m.maxCount);
    yield* shoot(world, e, count, main, w);
    if (roll(world) < 0.5 * specialMult(world)) yield* shoot(world, e, count + 1, main, w); // 第二組最多 6 道（不再夾 5）
  }
  yield m.endWait;
  dashTo(world, e, { x: A.x, y: A.y });
  if (first) for (const d of m.rageArmorDurations) addArmor(world, e, m.rageArmor, d);
  e.invulnUntil = 0;
  if (e.action === act) e.action = null;
}
/** 一組扇雷：count 道長三角（近似窄扇），從偏 15–60° 在 0.75 秒內 EaseOutQuad 轉回；0.8 秒後命中。之後等 Lerp(0.7, 0, 波/5)。 */
function* shoot(world, e, count, main, w) {
  const m = e.moves.monsterPizzaLightning;
  for (let i = 0; i < count; i++) {
    const yaw = main - m.angleDiff * DEG * ((count - 1) / 2) + m.angleDiff * DEG * i;
    const dev = rollRange(world, m.deviate[0], m.deviate[1]) * DEG * (roll(world) < 0.5 ? -1 : 1);
    const area = hit(world, e, { shape: arc(e.x, e.y, m.radius, yaw + dev, m.halfDeg * DEG), delay: m.delay, coef: m.coef, stat: m.stat, type: m.type, element: "light", knockback: { dist: m.knockback, time: m.knockbackTime }, style: "boss", tag: "polarisPizza" });
    let t = 0;
    addMover(e, { area, step(wd, dt) { t += dt; const k = easeOutQuad(Math.min(1, t / (m.delay - 0.05))); area.shape.dir = yaw + dev * (1 - k); } });
  }
  yield m.delay;
  emit(world, "boss.sealStrike", { x: e.x, y: e.y });
  yield lerp(m.after[0], m.after[1], w / (m.waves - 3));
}

// ================================================================ 全域咆哮

export function monsterScream(world, e) {
  const m = e.moves.monsterScream;
  setCooldown(world, e, "monsterScream", m.cooldown);
  const ch = channelOf(e, m.channel);
  banner(world, "polarisScream");
  startAction(world, e, "monsterScream", [
    { name: "windup", seconds: ch, onStart: (w, self) => { warn(w, self, circle(self.x, self.y, m.radius), ch, "boss"); emit(w, "boss.charge", { entityId: self.id, seconds: ch }); } },
    { name: "roar", seconds: 1 / 60, onStart: (w, self) => roar(w, self) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}
/** 規格：全場（不分隊伍）排除自己、死亡、不可碰撞、不可選取者；每個人緩速＋技能封鎖（暈 1、英雄迴避冷卻歸零、Q/W/E/R 隨機鎖 2 槽）。 */
function roar(world, e) {
  const m = e.moves.monsterScream;
  emit(world, "boss.sealStrike", { x: e.x, y: e.y });
  for (const t of world.entities.slice()) {
    if (t === e || !t.alive || !t.hittable || (t.type !== "hero" && t.type !== "enemy") || (t.type === "enemy" && t.phasing)) continue;
    applyStatus(world, t, "stun", { duration: m.stun, source: e });
    if (t.type === "hero") {
      const mv = t.skills?.movement;
      if (mv) { mv.cooldownUntil = world.tick; if (mv.maxCharges > 1) { mv.charges = mv.maxCharges; mv.rechargeAt = 0; } }
      const slots = shuffle(world, activeSlots(world, t).slice()).slice(0, m.lockSlots); // 鎖的是被吼到的這位英雄自己的槽
      for (const s of slots) lockSlot(world, e, s, m.lock, "scream", t);
      emit(world, "mirage.silenced", { x: t.x, y: t.y, seconds: m.lock }); // 顯示層：封鎖提示（既有的封語特效）
    }
    applyStatus(world, t, "slow", { duration: m.slowTime, amount: m.slow, source: e }); // 規格 Slow 100 衰減 3 秒（本作以平均 50% 近似）
  }
}

// ================================================================ 連續落擊

/** 三種圖案（規格）：offsetPosition（右, 前）、offsetAngle（度）、線與線的啟動間隔。 */
const SMITE_PATTERNS = [
  { lines: [{ off: [-9, 5], ang: 0 }, { off: [0, 0], ang: 0 }, { off: [9, 5], ang: 0 }], gap: true },
  { lines: [{ off: [0, 0], ang: 0 }, { off: [4, 4], ang: 45 }, { off: [-4, 4], ang: -45 }], gap: true },
  { lines: [{ off: [0, 0], ang: 0 }, { off: [0, 0], ang: 90 }, { off: [0, 0], ang: -90 }, { off: [0, 0], ang: 180 }], gap: false },
];
export function monsterSmite(world, e, patternIndex = null) {
  const m = e.moves.monsterSmite, h = hero(world);
  setCooldown(world, e, "monsterSmite", m.cooldown);
  const p = h ? predictPoint(world, h, m.predictDelay, predictionStrength(world)) : { x: e.x + Math.cos(e.dir), y: e.y + Math.sin(e.dir) };
  face(e, p.x, p.y);
  const dir = e.dir, base = { x: e.x, y: e.y };
  const pat = SMITE_PATTERNS[patternIndex ?? Math.min(2, Math.floor(rollRange(world, 0, 3)))];
  startAction(world, e, "monsterSmite", [{ name: "recover", seconds: postOf(e, m.post), onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, seconds: 0.35 }) }]);
  runSeq(world, e, (function* () {
    for (let k = 0; k < pat.lines.length; k++) {
      runSeq(world, e, smiteLine(world, e, base, dir, pat.lines[k]), "smite");
      if (pat.gap && k < pat.lines.length - 1) yield m.interval / 3;
    }
  })(), "smite");
}
function* smiteLine(world, e, base, dir, line) {
  const m = e.moves.monsterSmite, right = dir + Math.PI / 2, a = dir + line.ang * DEG;
  const ox = base.x + Math.cos(right) * line.off[0] + Math.cos(dir) * line.off[1];
  const oy = base.y + Math.sin(right) * line.off[0] + Math.sin(dir) * line.off[1];
  for (let i = 0; i < m.count; i++) {
    if (i > 0) yield m.interval;
    const d = m.start + m.step * i, x = ox + Math.cos(a) * d, y = oy + Math.sin(a) * d;
    if (!pathable(world, x, y)) continue;
    hit(world, e, {
      shape: circle(x, y, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, type: m.type, stun: m.stun, style: "boss", tag: "polarisSmite",
      onHit: (w, t) => applyElement(w, t, "fire", 1, e),
      onResolve: (w) => smiteResidue(w, e, x, y),
    });
  }
}
/** 殘留：0.05 秒後 27 跳／0.3 秒，0.25 AP 光；所有殘留共用 0.58 秒命中冷卻（規格 CooldownSharedByInstanceType）。 */
function smiteResidue(world, e, x, y) {
  const m = e.moves.monsterSmite;
  emit(world, "ink.zone", { x, y, r: m.radius, seconds: m.tickDelay + m.ticks * m.tickInterval, style: "light", sourceId: e.id }); // style：畫面配色（光；稽核 B5）
  runSeq(world, e, (function* () {
    yield m.tickDelay;
    for (let k = 0; k < m.ticks; k++) {
      for (const t of targetsIn(world, e, circle(x, y, m.radius))) {
        if (!shareReady(world, e, "polarisSmiteTick", t.id, m.tickShare)) continue;
        hitNow(world, e, t, { coef: m.tickCoef, stat: m.stat, type: m.type, element: "light", tag: "polarisSmiteTick", origin: { x, y }, knockback: { dist: m.tickKnockback, time: m.tickKnockbackTime } });
      }
      yield m.tickInterval;
    }
  })(), "smiteTick");
}
