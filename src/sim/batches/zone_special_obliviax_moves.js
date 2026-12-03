// 空殼巡獵者的 9 個招式（規格 portable/OBLIVIAX_*.md；數值在 content/batches/zone_special_obliviax.js 的 moves）。幻影攻陣在 zone_special_obliviax_charge.js。
// 每個函式＝一次施放：設冷卻、開始動作（At 通道 → Ai 判定 → 收招 Daze）。誰在什麼時候放哪招由 zone_special_obliviax.js 的主 AI 決定。
// 判定一律有預警（spawnArea 畫形狀與倒數）；沒有傷害的暗隙換位畫一個落點標記。外觀狀態寫在 e.drawFlags.mode（繪製器 pose.flags）。

import { emit, ticks } from "../world.js";
import { dist, angleTo } from "../geometry.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { hitHeroes, standingOf } from "../heroes.js";
import { startAction, setCooldown, channelOf, postOf } from "../enemies/common.js";
import { warnArea, afterEnemy, movePhase, easeOutQuad, banner, lerp, cancel } from "./zone_special_kit.js";
import {
  hero, face, circle, arc, box, unit, yawToDir, sweepTo, predictSelf, predictionStrength, insideCircle, flatDir, hit, visualShot, resetCooldown,
  predict, roundEven, intRange, rollRange, roll, inRoom,
} from "./zone_special_obliviax_kit.js";
import { cameraCue } from "../cutscene.js"; // 推鏡（鏡頭離開英雄時給英雄無敵）

const TICK = 1 / 60;
const special = (world) => world.encounter?.scale?.specialSkill ?? 0.25; // 規格 GetSpecialSkillChanceMultiplier（普通 0.25）
/** 外觀模式（繪製器 pose.flags.mode；離散值，進精靈快取鍵）。 */
export const setMode = (e, mode, extra = {}) => { e.drawFlags = mode ? { mode, ...extra } : null; };
const recover = (e, seconds, onEnd) => ({ name: "recover", seconds: Math.max(TICK, seconds), onStart: (w, self) => setMode(self, null), onEnd });
/** 規格 At OnCastStart「朝 cameraAngle＋N 非立即轉向」（攝影機角 0）：轉身面向鏡頭的姿勢。 */
const faceCamera = (e, yaw) => { e.dir = yawToDir(yaw); };

// ================================================================ 普攻：左右突斬（At_Atk）

/** 通道 0.45 → 前衝 5 格（0.25 秒），grace 0.075 後掃過的整條路徑 1.2×AD、擊退 2（施放方向）；結束時擲「連鎖請求」。 */
export function atk(world, e) {
  const m = e.moves.atk, h = hero(world);
  setCooldown(world, e, "atk", m.cooldown);
  face(e, h.x, h.y);
  const dir = e.dir, side = Math.trunc(roll(world) * 2) === 0 ? "R" : "L"; // 規格 GetEntryIndex(animSelectValue,2)：0＝右
  const ch = channelOf(e, m.channel);
  const length = m.back + m.dash + m.front;
  const shape = box(e.x, e.y, dir, -m.back + length / 2, length, m.width); // 近似：多邊形沿衝刺掃掠的聯集
  setMode(e, "atk", { side });
  startAction(world, e, "atk", [
    { name: "windup", seconds: ch, onStart: (w, self) => hit(w, self, { shape, delay: ch + m.grace, coef: m.coef, stat: m.stat, knockback: { dist: m.knockback, time: m.knockbackTime, dir }, tag: "obliviaxAtk", hitstop: 0.05 }) },
    movePhase("dash", m.dashTime, (w, self) => sweepTo(w, self, { x: self.x + Math.cos(dir) * m.dash, y: self.y + Math.sin(dir) * m.dash }, self.r), easeOutQuad, {
      onEnd: (w, self) => {
        self.dir = dir;
        // 規格 Ai_Atk.OnDestroyActor：random < 特殊技能倍率 → 記連鎖請求（主 AI 1.5 秒內接暗隙換位）
        if (roll(w) < special(w)) self.ai.chainTime = w.enemyClock;
      },
    }),
    recover(e, postOf(e, m.post) - m.dashTime),
  ]);
  return true;
}

// ================================================================ 直線貫衝（At_DashAtk → Spawner）

/** 最多三輪：每輪預測方向、預警 0.8÷速度、Box 5.5×16、衝 13 格；每輪結束重讀生命決定要不要再衝。 */
export function dashAtk(world, e) {
  const m = e.moves.dashAtk;
  setCooldown(world, e, "dashAtk", m.cooldown);
  const phases = wave(world, e, 0);
  startAction(world, e, "dashAtk", phases);
  return true;
}

function wave(world, e, i) {
  const m = e.moves.dashAtk;
  const speed = 1 + i * m.speedStep, tele = m.telegraph / speed;
  const phases = [];
  phases.push({
    name: "windup", seconds: tele,
    onStart: (w, self, a) => {
      const h = hero(w);
      if (!h?.alive) { self.action = null; return; }
      const p = predict(w, h, tele, predictionStrength(w)); // 規格 PredictAngle_Simple（強度 GetPredictionStrength；本作時距＝這輪預警，假設）
      face(self, p.x, p.y);
      const dir = self.dir;
      const dest = sweepTo(w, self, { x: self.x + Math.cos(dir) * (m.length - m.destBack), y: self.y + Math.sin(dir) * (m.length - m.destBack) }, self.r);
      a.data.dash = { dir, dest };
      setMode(self, "dash");
      if (i === 2) banner(w, "obliviaxDash");
      hit(w, self, {
        shape: box(self.x, self.y, dir, m.offset, m.length, m.width), delay: tele, coef: m.coef, stat: m.stat, tag: "obliviaxDash", hitstop: 0.06,
        // 規格：擊退距離每位改成 目標到終點的距離＋3（沿衝刺方向、0.5 秒）
        onHit: (w2, t) => { if (t.unstoppable) return; const d = dist(t.x, t.y, dest.x, dest.y) + m.knockbackExtra; t.knock = { dir, remaining: d, speed: d / m.knockbackTime }; },
      });
    },
  });
  phases.push(movePhase("dash", m.dashTime, (w, self, a) => a.data.dash?.dest ?? { x: self.x, y: self.y }, easeOutQuad, {
    phasing: true,
    onEnd: (w, self, a) => {
      // 規格：等這輪 Ai 結束 → 生命 > 1−(i＋1)×0.3333 就停；否則下一輪（最多 3）
      const f = self.hp / self.maxHp;
      if (i + 1 < m.waves && !(f > 1 - (i + 1) * m.hpStep) && hero(w)?.alive) a.phases.push(...wave(w, self, i + 1));
      else a.phases.push(recover(self, m.aiPost + postOf(self, m.post)));
    },
  }));
  return phases;
}

// ================================================================ 環掃散種（At_TurnAtk）

/** 通道 1（腳下 r6 預警）→ 圓 r6 1.8×AD 擊退 3 → 轉身 → 0.05 秒後散出 ≥8 顆種子，各自落地 1 秒後圓 r3.5 2×AP、緩速。 */
export function turnAtk(world, e) {
  const m = e.moves.turnAtk, h = hero(world);
  setCooldown(world, e, "turnAtk", m.cooldown);
  face(e, h.x, h.y);
  const ch = channelOf(e, m.channel);
  setMode(e, "spin");
  startAction(world, e, "turnAtk", [
    { name: "windup", seconds: ch, onStart: (w, self) => hit(w, self, { shape: circle(self.x, self.y, m.radius), delay: ch, coef: m.coef, stat: m.stat, knockback: { dist: m.knockback, time: m.knockbackTime }, tag: "obliviaxTurn", hitstop: 0.06 }) },
    {
      name: "spin", seconds: m.firstGap,
      onStart: (w, self, a) => {
        faceCamera(self, m.cameraYaw);
        setMode(self, "spin", { turning: true });
        a.data.seeds = scatterSeeds(w, self);
        // 主 Ai 在迴圈後立刻銷毀（不等種子）；At 的收招 1 從 Ai 建立算起
        const spent = m.firstGap + a.data.seeds.filter((s) => s.ok).length * m.gap;
        a.phases.push({ name: "scatter", seconds: Math.max(TICK, spent - m.firstGap) }, recover(self, postOf(self, m.post) - spent));
      },
    },
  ]);
  return true;
}

/** 散種落點（規格順序：起始角 → 每顆偏角、距離 → LinearSweep → 平方差 < 0.5 才生成；生成的每顆再等 0.05）。回傳 [{ x, y, ok, at }]。 */
export function scatterSeeds(world, e) {
  const m = e.moves.turnAtk;
  const count = Math.max(m.minCount, Math.ceil(m.count * special(world))); // 規格直接改欄位（可能跨池化累乘）；本作每次施放用區域變數（假設）
  const step = Math.trunc(360 / count);
  const init = rollRange(world, 0, 360);
  const out = [];
  let t = m.firstGap;
  for (let i = 0; i < count; i++) {
    const yaw = init + i * step + rollRange(world, -m.deviation, m.deviation);
    const d = rollRange(world, m.distMin, m.distMax), dir = yawToDir(yaw);
    const end = { x: e.x + Math.cos(dir) * d, y: e.y + Math.sin(dir) * d };
    const valid = sweepTo(world, e, end, 0.4);
    // 規格原樣：end.sqrMagnitude − valid.sqrMagnitude 嚴格 < allowMarginDistance（座標平方差，跟世界原點有關）
    const ok = end.x * end.x + end.y * end.y - (valid.x * valid.x + valid.y * valid.y) < m.margin;
    out.push({ x: valid.x, y: valid.y, ok, at: t });
    if (!ok) continue;
    const at = t;
    afterEnemy(world, e, at, (w) => launchSeed(w, e, valid)); // 從 Ai 建立（spin 開始）算起
    t += m.gap;
  }
  return out;
}

function launchSeed(world, e, p) {
  const m = e.moves.turnAtk;
  const from = { x: e.x + Math.cos(angleTo(e.x, e.y, p.x, p.y)) * 0.1, y: e.y + Math.sin(angleTo(e.x, e.y, p.x, p.y)) * 0.1 };
  const { seconds } = visualShot(world, e, from, p, m.speed, m.endSpeed, "inkBolt");
  // 規格：Projectile.OnComplete 才在落點建立 DelayedAtk（預警 1 秒）；本作預警從發射就畫，命中時刻不變（飛行時間＋1）
  hit(world, e, {
    shape: circle(p.x, p.y, m.seedRadius), delay: seconds + m.seedDelay, coef: m.seedCoef, stat: m.seedStat, style: "ink", tag: "obliviaxSeed",
    knockback: { dist: m.seedKnockback, time: m.seedKnockbackTime }, slow: { amount: m.slow, time: m.slowTime },
  });
}

// ================================================================ 定點獵射（At_TurretMode）

/** 通道 1（鎖定標記）→ 20 發、每 0.125 秒：預測落點 → 彈抵達後 0.75 秒圓 r1.5 1.3×AP。總 Daze 3.5。 */
export function turretMode(world, e, target = hero(world)) {
  const m = e.moves.turretMode;
  setCooldown(world, e, "turretMode", m.cooldown);
  face(e, target.x, target.y);
  const ch = channelOf(e, m.channel);
  banner(world, "obliviaxTurret");
  emit(world, "boss.mark", { targetId: target.id, seconds: ch + m.shots * m.interval });
  setMode(e, "turret");
  startAction(world, e, "turretMode", [
    { name: "windup", seconds: ch },
    {
      name: "turret", seconds: m.shots * m.interval,
      onStart: (w, self, a) => { a.data.next = 0; a.data.i = 0; cameraCue(w, { focus: { entityId: self.id }, zoom: 1.25, seconds: 1 }); },
      onTick: (w, self, a) => {
        while (a.data.i < m.shots && a.t >= a.data.next - 1e-9) {
          const tgt = target?.alive ? target : hero(w)?.alive ? hero(w) : null;
          if (!tgt) { a.data.i = m.shots; break; }
          fireTurret(w, self, tgt, a.data.i);
          a.data.i++;
          a.data.next += m.interval;
        }
      },
    },
    recover(e, m.daze - m.shots * m.interval),
  ]);
  return true;
}

/** 一發：落點＝預測（強度 i/20＋0.1、時距 1）＋隨機方向×(Random.value×5)；夾到 4…25（上限等號重抽）。 */
export function turretPoint(world, e, t, i) {
  const m = e.moves.turretMode;
  const p = predict(world, t, m.predictDelay, i / m.shots + m.predictBase);
  const fd = flatDir(world), k = roll(world) * m.deviation;
  let vx = p.x + fd.x * k - e.x, vy = p.y + fd.y * k - e.y;
  const len = Math.hypot(vx, vy);
  if (len > 0 && len < m.minDist) { vx = (vx / len) * m.minDist; vy = (vy / len) * m.minDist; }
  else if (len >= m.maxDist) { const r = rollRange(world, m.maxDist / 1.5, m.maxDist); vx = (vx / len) * r; vy = (vy / len) * r; }
  return inRoom(world, e.x + vx, e.y + vy, 0.8);
}

function fireTurret(world, e, t, i) {
  const m = e.moves.turretMode;
  const dir = angleTo(e.x, e.y, t.x, t.y);
  e.dir = dir;
  const p = turretPoint(world, e, t, i);
  const from = { x: e.x + Math.cos(dir) * m.front, y: e.y + Math.sin(dir) * m.front };
  const { seconds } = visualShot(world, e, from, p, m.speed, m.endSpeed, "bossBolt");
  hit(world, e, { shape: circle(p.x, p.y, m.radius), delay: seconds + m.delay, coef: m.coef, stat: m.stat, style: "aim", tag: "obliviaxTurret" }); // 規格：配置有擊退但沒呼叫
}

// ================================================================ 陣針反擊（At_NeedleAtk）

/** 通道 1 → 蓄勢 4.5 秒（護甲 +200、受擊計數）：打滿 4 次 → 反擊（全場）；沒打滿 → Daze 1。 */
export function needleAtk(world, e) {
  const m = e.moves.needleAtk;
  setCooldown(world, e, "needleAtk", m.cooldown);
  const ch = channelOf(e, m.channel);
  faceCamera(e, m.cameraYaw);
  setMode(e, "needle");
  startAction(world, e, "needleAtk", [
    { name: "windup", seconds: ch },
    {
      name: "charge", seconds: m.stance,
      onStart: (w, self) => {
        // 規格：maxDamageTakeCount += (存活英雄數−1)×2（直接改欄位，本作用區域變數，假設）
        self.ai.needle = { count: 0, max: m.count + (standingOf(w) - 1) * m.perExtraHero, start: w.enemyClock, last: -Infinity };
        self.ai.needleArmor = (self.ai.needleArmor ?? 0) + m.armor;
        self.armor = (self.armor ?? 0) + m.armor;
        emit(w, "boss.charge", { entityId: self.id, seconds: m.stance });
        banner(w, "obliviaxNeedle");
        // 蓄勢範圍提示：施法半徑 8 的地面紋（規格「不描出未提供的半徑」：只畫 At 的施法半徑當威脅提示，反擊本身是全場）
        self.ai.needleWarn = warnArea(w, self, circle(self.x, self.y, m.range), m.stance, "ink");
      },
      onTick: (w, self) => {
        const n = self.ai.needle;
        if (n && n.count >= n.max) { endStance(w, self); needleBurst(w, self); }
      },
      onEnd: (w, self) => endStance(w, self),
    },
    recover(e, m.failDaze),
  ]);
  return true;
}

/** 蓄勢受擊計數（首領 incomingMods 呼叫）：非元素、建立 ≥0.2 秒後、距上次 ≥0.175 秒才算一次（等號通過）。 */
export function countNeedleHit(world, e, hitInfo) {
  const n = e.ai.needle, m = e.moves.needleAtk;
  if (!n || hitInfo.tags?.dot || hitInfo.tags?.skill === "burn") return;
  const now = world.enemyClock;
  if (now - n.start < ticks(m.startGrace) || now - n.last < ticks(m.hitGrace)) return;
  n.last = now;
  n.count++;
}

/** 結束蓄勢：還原護甲、收起計數（所有出口都要呼叫）。 */
export function endStance(world, e) {
  if (e.ai.needleArmor) { e.armor -= e.ai.needleArmor; e.ai.needleArmor = 0; }
  if (e.ai.needleWarn) { cancel(world, e.ai.needleWarn); e.ai.needleWarn = null; }
  e.ai.needle = null;
}

/** 反擊：Daze 0.75（全場預警）→ 0.05 秒後每位英雄 min(2.5×AP, 生命×0.5)、擊退 3、暈眩 2 → 重設其他招式冷卻 → 收 0.55。 */
export function needleBurst(world, e) {
  const m = e.moves.needleAtk;
  setMode(e, "needle", { burst: true });
  banner(world, "obliviaxNeedleBurst");
  cameraCue(world, { focus: { entityId: e.id }, zoom: 1.4, seconds: 1.1 });
  warnArea(world, e, circle(e.x, e.y, 40), m.startDelay + m.delay, "ink"); // 全場（不看距離）
  startAction(world, e, "needleBurst", [
    { name: "windup", seconds: m.startDelay },
    {
      name: "strike", seconds: m.delay,
      onEnd: (w, self) => {
        emit(w, "inkStrike.hit", { x: self.x, y: self.y, r: 6 });
        for (const h of hitHeroes(w)) { // 全場：每一位英雄
          if (!(h?.alive && h.hittable && !h.phasing)) continue;
          const raw = Math.min(self.ap * m.coef, Math.max(0, h.hp) * m.hpCap); // 規格：送進傷害管線之前的上限
          const r = dealDamage(w, { source: self, target: h, base: raw, type: "magic", tags: { skill: "obliviaxNeedle" }, origin: { x: self.x, y: self.y }, knockback: { dist: m.knockback, time: m.knockbackTime }, hitstop: 0.08 });
          if (r) applyStatus(w, h, "stun", { duration: m.stun, source: self });
        }
      },
    },
    {
      name: "recover", seconds: postOf(e, m.postDelay),
      onStart: (w, self) => { for (const mv of Object.keys(self.moves)) if (mv !== "needleAtk") resetCooldown(self, mv); setMode(self, null); },
    },
  ]);
}

// ================================================================ 追跡落砲（At_Artillery）

/** 通道 0.65 → 3 秒內 40 發（RoundToInt 取偶補發）：落點預警 0.75 → 0.05 秒後圓 r1.5 0.8×AP、緩速。 */
export function artillery(world, e) {
  const m = e.moves.artillery;
  setCooldown(world, e, "artillery", m.cooldown);
  const ch = channelOf(e, m.channel);
  faceCamera(e, m.cameraYaw);
  setMode(e, "artillery");
  banner(world, "obliviaxArtillery");
  const total = m.interval * m.count;
  startAction(world, e, "artillery", [
    { name: "windup", seconds: ch },
    {
      name: "barrage", seconds: total + 2 * TICK, // 規格：經過時間嚴格 > total 才退出（多等一步）
      onStart: (w, self, a) => { a.data.done = 0; },
      onTick: (w, self, a) => {
        const n2 = roundEven(lerp(0, m.count, a.t / total));
        const shots = n2 - a.data.done;
        a.data.done = n2;
        for (let i = 0; i < shots; i++) fireArtillery(w, self);
      },
    },
    recover(e, postOf(e, m.post)),
  ]);
  return true;
}

/** 一發落砲的落點（規格亂數順序：備用點 → 鎖定擲骰 → 選目標 → 預測強度 → 偏移）。 */
export function artilleryPoint(world, e) {
  const m = e.moves.artillery;
  const o = insideCircle(world, 1), r = rollRange(world, m.spread[0], m.spread[1]);
  let p = { x: e.x + o.x * r, y: e.y + o.y * r };
  const h = hero(world);
  const list = h?.alive && h.hittable && dist(e.x, e.y, h.x, h.y) <= m.search ? [h] : [];
  if (roll(world) < m.targeting && list.length) {
    const t = list[intRange(world, 0, list.length)];
    const q = predict(world, t, m.delay, rollRange(world, m.predict[0], m.predict[1]));
    const j = insideCircle(world, m.jitter);
    p = { x: q.x + j.x, y: q.y + j.y };
  }
  return inRoom(world, p.x, p.y, 0.8);
}

function fireArtillery(world, e) {
  const m = e.moves.artillery;
  const p = artilleryPoint(world, e);
  hit(world, e, { shape: circle(p.x, p.y, m.radius), delay: m.delay + m.dmgDelay, coef: m.coef, stat: m.stat, style: "aim", tag: "obliviaxArtillery", slow: { amount: m.slow, time: m.slowTime } });
}

// ================================================================ 退步暗震（At_BackStep）

/** 一步後：目標 < 8 格就後退 9 格（0.5 秒）再施法，否則原地；子效果 0.2 秒後預警扇形 r24、再 1 秒 2.8×AP 暗、擊退 5、暈眩 1.25。 */
export function backStep(world, e) {
  const m = e.moves.backStep;
  e.cooldowns.backStep = Infinity; // 規格 lockCooldownUntilKilled：父 Ai 銷毀（0.5 秒）後才開始冷卻
  const h = hero(world);
  face(e, h.x, h.y);
  setMode(e, "backstep");
  startAction(world, e, "backStep", [
    {
      name: "windup", seconds: TICK, // 規格 startDelay 0：也要等下一次序列處理
      onEnd: (w, self, a) => {
        afterEnemy(w, self, m.post, (w2) => setCooldown(w2, self, "backStep", m.cooldown));
        const t = hero(w);
        if (t?.alive && dist(self.x, self.y, t.x, t.y) < m.near) {
          const u = unit(self.x - t.x, self.y - t.y);
          const dest = sweepTo(w, self, { x: self.x + u.x * m.distance, y: self.y + u.y * m.distance }, self.r);
          const keep = self.dir; // 規格：位移不轉向
          a.phases.push(movePhase("dash", m.moveTime, dest, easeOutQuad, { onStart: (w2, s) => { s.dir = keep; }, onEnd: (w2, s) => { const tt = hero(w2); if (tt) face(s, tt.x, tt.y); } }));
        }
        a.phases.push(...backStepInstance(w, self));
      },
    },
  ], { onInterrupt: (w, self) => setCooldown(w, self, "backStep", m.cooldown) });
  return true;
}

function backStepInstance(world, e) {
  const m = e.moves.backStep;
  return [
    { name: "charge", seconds: m.telegraphDelay, onStart: (w, self) => { setMode(self, "backstep", { cast: true }); emit(w, "boss.charge", { entityId: self.id, seconds: m.telegraphDelay + m.cast }); } },
    {
      name: "windup", seconds: m.cast,
      onStart: (w, self) => {
        banner(w, "obliviaxBackStep");
        cameraCue(w, { focus: { entityId: self.id }, zoom: 1.15, seconds: 1.2 });
        // 規格：命中時把範圍重設到首領位置／朝向（首領 Daze 中不會動，預警形狀＝命中形狀）
        hit(w, self, {
          shape: arc(self.x, self.y, m.radius, self.dir, m.arcDeg), delay: m.cast, coef: m.coef, stat: m.stat, element: m.element, style: "ink", tag: "obliviaxBackStep",
          knockback: { dist: m.knockback, time: m.knockbackTime }, stun: m.stun, hitstop: 0.08,
        });
      },
    },
    recover(e, m.cast + m.castPost - (m.telegraphDelay + m.cast)), // Daze(castDuration＋postDelay)＝2.25 從子效果建立算起，已過 1.2
  ];
}

// ================================================================ 暗隙換位（At_ShadowWalk）

/** 起手定目的地（目標＋(目標−首領預測位置) 方向×4）→ 消失（只藏模型）→ 一步 → 0.35 秒越地形位移 → 現身 → 0.1 秒（＋postDelay 0 或 0.35）。 */
export function shadowWalk(world, e) {
  const m = e.moves.shadowWalk, h = hero(world);
  if (!h) return false;
  const post = roll(world) <= m.zeroPostChance ? 0 : m.post; // 規格直接改欄位（可能留到下次），本作每次施放重擲（假設）
  const self = predictSelf(world, e, m.disappear + m.appear); // 規格 PredictPoint_Simple(caster, 1, caster, 0.45)
  let u = unit(h.x - self.x, h.y - self.y);
  if (!u.x && !u.y) u = { x: Math.cos(e.dir), y: Math.sin(e.dir) }; // 規格：零向量 normalized 仍是零 → 落在目標身上；本作改用面向（假設）
  const dest = sweepTo(world, e, { x: h.x + u.x * m.appearDistance, y: h.y + u.y * m.appearDistance }, e.r);
  warnArea(world, e, circle(dest.x, dest.y, 1.2), m.start + TICK * 2 + m.disappear, "ink"); // 現身落點標記（沒有傷害）
  setMode(e, "shadow");
  const from = { x: e.x, y: e.y };
  startAction(world, e, "shadowWalk", [
    { name: "vanish", seconds: Math.max(TICK, m.start), onStart: (w, s) => { emit(w, "enemy.blink", { entityId: s.id, fromX: s.x, fromY: s.y, toX: s.x, toY: s.y }); s.hidden = true; } },
    { name: "vanish", seconds: TICK }, // 規格 yield null 一個邏輯步
    {
      name: "glide", seconds: m.disappear,
      onStart: (w, s) => { s.phasing = true; const t = hero(w); if (t) s.dir = angleTo(dest.x, dest.y, t.x, t.y); },
      onTick: (w, s, a) => { const k = Math.min(1, a.t / m.disappear); s.x = from.x + (dest.x - from.x) * k; s.y = from.y + (dest.y - from.y) * k; }, // 越地形、線性
      onEnd: (w, s) => { s.x = dest.x; s.y = dest.y; s.phasing = false; },
    },
    { name: "appear", seconds: m.appear, onStart: (w, s) => { s.hidden = false; emit(w, "enemy.blink", { entityId: s.id, fromX: dest.x, fromY: dest.y, toX: dest.x, toY: dest.y }); setMode(s, "shadow", { appear: true }); } },
    recover(e, post),
  ]);
  return true;
}

// ================================================================ 收尾：笑（At_Laugh）

/** 遊戲結束時（英雄倒下）自動施放：通道 0.5 → Daze 3，沒有傷害。 */
export function laugh(world, e) {
  const m = e.moves.laugh;
  setCooldown(world, e, "laugh", m.cooldown);
  setMode(e, "laugh");
  banner(world, "obliviaxLaugh");
  startAction(world, e, "laugh", [{ name: "windup", seconds: m.channel }, { name: "laugh", seconds: m.duration }, recover(e, TICK)]);
  return true;
}

