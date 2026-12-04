// 三誓斷界者的 18 個招式（規格 portable/PRIMUS_*.md，數值在 content/batches/zone_special_primus.js 的 moves）。
// 每個函式＝一次施放：設冷卻、開始動作（通道 → 判定 → 收招）。誰在什麼時候放哪招由 zone_special_primus.js 的三相 AI 決定。
// 判定一律有預警（spawnArea 會畫出形狀與倒數）；沒有傷害的招（鉗刃牽引、映界擾視）也先畫範圍。
// 假設（規格多邊形的完整父鏈縮放沒有重建）：多邊形以扇形／矩形近似，見資料檔註解。

import { passesThrough } from "../uncollidable.js";
import { standingOf, playersOf } from "../heroes.js";
import { emit, ticks, moveEntity, enemiesOf } from "../world.js";
import { angleTo, dist } from "../geometry.js";
import { applyStatus } from "../statuses.js";
import { addShield, dealDamage } from "../combat.js";
import { spawnProjectile } from "../projectiles.js";
import { shapeHits } from "../areas.js";
import { addDelusional } from "../mirage_skin.js";
import { startAction, setCooldown, channelOf, postOf } from "../enemies/common.js";
import {
  DEG, easeOutQuad, linear, clamp, lerp, roll, rollRange, insideCircle, arenaOf, inRoom, randomArenaPoint, pathable,
  pack, strike, warnArea, afterEnemy, sharedStrike, movePhase, displace, useCharge, resetCooldown, setVanished, addMover, cancel, banner,
} from "./zone_special_kit.js";
import { cameraCue } from "../cutscene.js"; // 推鏡（鏡頭離開英雄時給英雄無敵）

const hero = (world) => world.hero;
const alive = (world) => world.hero?.alive;
/** 各相的普攻（斷步、鉗刃會重設它的冷卻）。 */
export const basicOf = (e) => (e.ai.phase === "adapt" ? "adaptAtk" : e.ai.phase === "rage" ? "rageAtk" : "forceAtk");
const face = (e, x, y) => { e.dir = angleTo(e.x, e.y, x, y); };
const arc = (e, r, arcDeg, dir = e.dir, x = e.x, y = e.y) => ({ kind: "arc", x, y, r, dir, halfArc: (arcDeg / 2) * DEG });
const circle = (x, y, r) => ({ kind: "circle", x, y, r });

// ================================================================ 共用：斷步

/** 斷步（At_Dash）：有 point＝衝到該點；否則朝目標偏轉（Force／Rage ±30°、Adapt ±90°）衝 8 格。Rage 時長 ×0.4 且線性。之後重設普攻與橫掃。 */
export function dash(world, e, point = null) {
  const m = e.moves.dash, h = hero(world);
  if (!h) return false;
  useCharge(world, e, "dash", m.cooldown);
  const yaw = (e.ai.phase === "adapt" ? m.yawAdapt : m.yawForce) * DEG;
  let dir, distance = m.distance;
  if (point) { dir = angleTo(e.x, e.y, point.x, point.y); distance = dist(e.x, e.y, point.x, point.y); }
  else dir = angleTo(e.x, e.y, h.x, h.y) + rollRange(world, -yaw, yaw);
  const rage = e.ai.phase === "rage";
  const seconds = m.duration * (rage ? m.rageDuration : 1);
  const dest = inRoom(world, e.x + Math.cos(dir) * distance, e.y + Math.sin(dir) * distance, 1 + e.r);
  emit(world, "boss.jump", { entityId: e.id });
  startAction(world, e, "dash", [
    movePhase("dash", seconds, dest, rage ? linear : easeOutQuad, { phasing: true }),
    { name: "recover", seconds: m.post, onStart: (w, self) => { if (self.ai.phase !== "force" && alive(w)) face(self, hero(w).x, hero(w).y); } },
  ]);
  resetCooldown(e, basicOf(e));
  resetCooldown(e, "swipe"); // 規格：非 Force 也呼叫
  return true;
}

// ================================================================ Force（巨刃）

/** 重刃壓擊（普攻）：通道 0.75 → 扇形 1×AD、擊退 1.25。 */
export function forceAtk(world, e) {
  const m = e.moves.forceAtk, h = hero(world);
  setCooldown(world, e, "forceAtk", m.cooldown);
  face(e, h.x, h.y);
  const ch = channelOf(e, m.channel);
  startAction(world, e, "forceAtk", [
    { name: "windup", seconds: ch + m.delay, onStart: (w, self) => strike(w, self, { shape: arc(self, m.radius, m.arcDeg), delay: ch + m.delay, coef: m.coef, stat: m.stat, knockback: { dist: m.knockback, time: m.knockbackTime }, tag: "trioathAtk", hitstop: 0.06 }) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 橫掃裂陣：通道 1 → 腳下圓 r5.6 1×AD、擊退 2。 */
export function swipe(world, e) {
  const m = e.moves.swipe;
  setCooldown(world, e, "swipe", m.cooldown);
  const ch = channelOf(e, m.channel);
  startAction(world, e, "swipe", [
    { name: "windup", seconds: ch + m.delay, onStart: (w, self) => strike(w, self, { shape: circle(self.x, self.y, m.radius), delay: ch + m.delay, coef: m.coef, stat: m.stat, knockback: { dist: m.knockback, time: m.knockbackTime }, tag: "trioathSwipe", hitstop: 0.07 }) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 鉗刃牽引：通道 0.35（畫出牽引範圍）→ 範圍內的人拉到身前 2–4 格、緩速；沒有傷害。之後重設普攻與橫掃。 */
export function grab(world, e) {
  const m = e.moves.grab, h = hero(world);
  setCooldown(world, e, "grab", m.cooldown);
  face(e, h.x, h.y);
  const ch = channelOf(e, m.channel);
  startAction(world, e, "grab", [
    {
      name: "windup", seconds: ch,
      onStart: (w, self, a) => { a.data.shape = arc(self, m.radius, m.arcDeg); warnArea(w, self, a.data.shape, ch, "boss"); },
      onEnd: (w, self, a) => {
        for (const t of enemiesOf(w, self.team)) {
          if (!shapeHits(a.data.shape, t.x, t.y, t.r)) continue;
          const num = rollRange(w, m.num[0], m.num[1]), seconds = rollRange(w, m.duration[0], m.duration[1]);
          let tx, ty;
          if (dist(self.x, self.y, t.x, t.y) < num) { const o = insideCircle(w, m.near); tx = self.x + o.x; ty = self.y + o.y; }
          else { const d = angleTo(self.x, self.y, t.x, t.y); tx = self.x + Math.cos(d) * num; ty = self.y + Math.sin(d) * num; }
          if (displace(w, t, tx, ty, seconds)) emit(w, "beast.grab", { entityId: self.id, x: t.x, y: t.y });
          applyStatus(w, t, "slow", { duration: m.slowTime, amount: m.slow, source: self }); // 規格 Slow 100 衰減 1.5 秒（本作以平均強度 50% 近似）
        }
        resetCooldown(self, basicOf(self));
        resetCooldown(self, "swipe");
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/**
 * 躍刃震陣：通道 0.35 → 0.75 秒躍向目標點（停在點前 2 格）→ 原目標點圓 r4（1×AD、擊飛 1）＋五道旋轉扇（0.7 秒、共用 0.25 秒命中冷卻）。
 * 預警：起手就標出落點圓與五道扇的「最後角度」（判定用最後角度）。
 */
export function jump(world, e, point = null) {
  const m = e.moves.jump, h = hero(world);
  setCooldown(world, e, "jump", m.cooldown);
  const p = point ?? inRoom(world, h.x, h.y);
  face(e, p.x, p.y);
  const d = dist(e.x, e.y, p.x, p.y);
  const dest = d < m.gap ? { x: p.x, y: p.y } : { x: e.x + Math.cos(e.dir) * (d - m.gap), y: e.y + Math.sin(e.dir) * (d - m.gap) };
  const ch = channelOf(e, m.channel);
  const base = rollRange(world, 0, 360) * DEG;
  const cones = Array.from({ length: m.cones }, (_, i) => ({ kind: "arc", x: p.x, y: p.y, r: m.coneLength, dir: base + (i * 2 * Math.PI) / m.cones + m.coneRotateDeg * DEG, halfArc: m.coneHalfDeg * DEG }));
  startAction(world, e, "jump", [
    { name: "windup", seconds: ch, onStart: (w, self) => { warnArea(w, self, circle(p.x, p.y, m.radius), ch + m.dashTime, "boss"); } },
    movePhase("dash", m.dashTime, dest, easeOutQuad, {
      phasing: true, jump: m.jumpHeight,
      onEnd: (w, self) => {
        emit(w, "boss.land", { x: p.x, y: p.y });
        strike(w, self, { shape: circle(p.x, p.y, m.radius), delay: 0.05, coef: m.coef, stat: m.stat, knockup: m.knockup, knockback: { dist: m.knockback, time: m.knockbackTime }, tag: "trioathJump", warn: false });
        sharedStrike(w, self, cones, m.coneDelay, { key: "trioathCone", cd: m.share, coef: m.coneCoef, stat: m.stat, knockback: { dist: m.coneKnockback, time: m.coneKnockbackTime }, tag: "trioathCone" });
      },
    }),
    { name: "recover", seconds: m.daze }, // 規格 Daze 0.75＋2：落地後再定身 2 秒（At 收招 0.5 包含在內）
  ]);
}

/** 斷域墜刃：在 point 落下巨刃（圓 r4 預警 1.5 秒、1.65×AD）。 */
export function dropSword(world, e, point) {
  const m = e.moves.drop;
  strike(world, e, {
    shape: circle(point.x, point.y, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, tag: "trioathDrop", style: "boss", hitstop: 0.06,
    onResolve: (w) => emit(w, "boss.land", { x: point.x, y: point.y }),
  });
}

/**
 * Force AI 的墜刃分支：落在目標位置。
 * 偏離規格（使用者 2026-11-30「不要有那個破壞地形的機制」）：規格在未破碎片塊 > 4 時改落在離目標最近的片塊中心並在判定後打碎它，本作沒有片塊破碎。
 */
export function castDrop(world, e) {
  const m = e.moves.drop, h = hero(world);
  setCooldown(world, e, "drop", m.cooldown);
  dropSword(world, e, inRoom(world, h.x, h.y));
}

/**
 * 裂空刃雨（Force 生命 < 35%）：消失 3 秒 → (3＋玩家數) 波「場中心外 6 格現身 → 目標處圓 r4＋沿線 7 個圓 r3」，波間消失 0.5 → 最後向場中心施放躍刃震陣。
 * 全程獨立落刃雨（preUpdate 的 tickGoldRain）。轉階時整招取消（e.ai.goldRain 清掉）。
 */
export function goldRain(world, e) {
  const m = e.moves.goldRain;
  setCooldown(world, e, "goldRain", m.cooldown);
  banner(world, "trioathGoldRain");
  const A = arenaOf(world);
  const waves = m.waves + playersOf(world); // 規格 waveCount＋gamePlayers.Count（單人 1）
  const vanish = (seconds) => ({ name: "vanish", seconds, onStart: (w, self) => { setVanished(self, true); self.invulnUntil = Infinity; } });
  const appear = (k) => ({
    name: "strike", seconds: m.wait,
    onStart: (w, self) => {
      const h = hero(w);
      const dir = angleTo(h.x, h.y, A.x, A.y) + rollRange(w, -m.yawDeg, m.yawDeg) * DEG;
      const sp = inRoom(w, A.x + Math.cos(dir) * m.ring, A.y + Math.sin(dir) * m.ring, 1.5);
      emit(w, "enemy.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: sp.x, toY: sp.y });
      self.x = sp.x; self.y = sp.y;
      setVanished(self, false);
      self.invulnUntil = 0;
      face(self, h.x, h.y);
      const ax = h.x, ay = h.y, adir = self.dir;
      strike(w, self, { shape: circle(ax, ay, m.atkRadius), delay: m.atkDelay, coef: m.atkCoef, stat: m.stat, knockup: m.atkKnockup, knockback: { dist: m.atkKnockback, time: 0.25 }, tag: "trioathRain", style: "holy", hitstop: 0.05 });
      // 沿線子判定：每 0.1 秒往前 4 格，走不到就停（規格 GetNavMeshPathStatus 非 Complete 即 break）
      for (let i = 0; i < m.subCount; i++) {
        const px = ax + Math.cos(adir) * (i + 1) * m.subGap, py = ay + Math.sin(adir) * (i + 1) * m.subGap;
        if (!pathable(w, px, py)) break;
        afterEnemy(w, self, m.subStep * (i + 1), (w2) => strike(w2, self, { shape: circle(px, py, m.subRadius), delay: m.atkDelay, coef: m.subCoef, stat: m.stat, knockup: m.subKnockup, knockback: { dist: m.atkKnockback, time: 0.25 }, tag: "trioathRainSub", style: "holy" }));
      }
      if (k === waves - 1) { /* 末波：之後 0.75 秒收尾 */ }
    },
  });
  const phases = [
    { name: "windup", seconds: channelOf(e, m.channel), onEnd: (w, self) => { self.ai.goldRain = { next: w.enemyClock }; } },
    vanish(m.initialDisappear),
  ];
  for (let k = 0; k < waves; k++) { phases.push(appear(k)); if (k < waves - 1) phases.push(vanish(m.disappear)); }
  phases.push({
    name: "recover", seconds: m.end,
    onEnd: (w, self) => {
      self.ai.goldRain = null;
      resetCooldown(self, "jump");
      jump(w, self, { x: A.x, y: A.y }); // 規格：重設躍刃震陣冷卻後向 arena.center 施放
    },
  });
  startAction(world, e, "goldRain", phases, { unstoppable: true });
}

/** 刃雨（每 tick 由 preUpdate 呼叫）：每 0.1–0.2 秒一道，15%×存活英雄數 落在英雄身邊 5 格，其餘隨機。 */
export function tickGoldRain(world, e) {
  const g = e.ai.goldRain, m = e.moves.goldRain;
  if (!g || world.enemyClock < g.next) return;
  g.next = world.enemyClock + ticks(rollRange(world, m.rainInterval[0], m.rainInterval[1]));
  const h = hero(world);
  let p;
  if (h?.alive && roll(world) < m.rainTargeted * standingOf(world)) { const o = insideCircle(world, m.rainSpread); p = inRoom(world, h.x + o.x, h.y + o.y); }
  else p = randomArenaPoint(world);
  strike(world, e, { shape: circle(p.x, p.y, m.rainRadius), delay: m.rainDelay, coef: m.rainCoef, stat: m.stat, tag: "trioathRainDrop", style: "holy", hitstop: 0 });
}

// ================================================================ Adapt（術式）

/**
 * 聚式光彈（普攻）。規格：通道 0.9 → 光彈（速 160、追蹤）抵達就造成 0.5×AP 光，再連鎖到下一個目標，最多 6 次；已打過的人只吃 15%。單人時躲不掉。
 * 偏離規格（使用者指示）：
 *   2026-11-30「目前躲不到，改成能躲掉的」→ 通道中畫瞄準線（跟著英雄轉，最後 lock 秒鎖定），射出直線慢速光彈（boltSpeed、半徑 boltRadius、不追蹤），
 *     **只有真的碰到才算命中**；迴避無敵中穿過去。命中後照規格選下一個目標；下一個還是同一人（單人）時，光彈先彈到命中點後方 rebound 格，
 *     每次彈跳都先畫 relink 秒的瞄準線（鎖定當下位置）再射出。打空就在終點 r2.75 內找目標，沒有就結束。
 *   2026-12-02「改成連續射三發（中間短暫間隔，每發都往玩家方向射）」→ 連射 bolts 發：第一發照上面；之後每發先重新對準英雄當下位置、畫 boltGap 秒的瞄準線再射。
 *   2026-12-03「同一目標第二、三發都用一樣 100% 傷害。而且也要彈跳」→ 三發各算各的：每一發都有自己的命中名單與彈跳次數（最多 hits 次傷害嘗試），
 *     所以每發第一次打到人都是 100%。假設：同一發「彈跳回來」再打到同一人，照規格只吃 repeat（15%）——使用者只說三發本身要 100%。
 *     站著不動全吃＝3 ×（0.5 ＋ 5 × 0.075）＝ 2.625×AP（原本一發 0.875×AP）。
 */
export function adaptAtk(world, e) {
  const m = e.moves.adaptAtk, h = hero(world);
  setCooldown(world, e, "adaptAtk", m.cooldown);
  face(e, h.x, h.y);
  const ch = channelOf(e, m.channel);
  const lock = Math.min(m.lock, ch);
  const muzzle = (self) => ({ x: self.x + Math.cos(self.dir) * 0.5, y: self.y + Math.sin(self.dir) * 0.5 });
  // 每一發各自一份命中名單（new Set）與彈跳計數（done 從 0 開始）
  const fire = (w, self, a) => { cancel(w, a.data.area); const o = muzzle(self); fireBolt(w, self, o.x, o.y, self.dir, m.boltRange, null, 0, new Set()); };
  const phases = [{
    name: "windup", seconds: ch,
    onStart: (w, self, a) => {
      emit(w, "boss.charge", { entityId: self.id, seconds: ch });
      const shape = boltLane(muzzle(self), self.dir, m.boltRange, m.boltRadius);
      a.data.area = warnArea(w, self, shape, ch, "aim");
      a.data.mover = addMover(self, {
        area: a.data.area,
        step: (w2) => {
          if (a.t >= ch - lock || !w2.hero?.alive) return; // 最後 lock 秒鎖定方向（玩家看得到要往哪躲）
          face(self, w2.hero.x, w2.hero.y);
          Object.assign(shape, boltLane(muzzle(self), self.dir, m.boltRange, m.boltRadius));
        },
      });
    },
    onEnd: fire,
  }];
  for (let i = 1; i < m.bolts; i++) {
    phases.push({
      name: "volley", seconds: m.boltGap,
      onStart: (w, self, a) => { // 重新對準英雄當下的位置，瞄準線畫出來就不再動（看得到、躲得掉）
        const t = hero(w);
        if (t?.alive) face(self, t.x, t.y);
        a.data.area = warnArea(w, self, boltLane(muzzle(self), self.dir, m.boltRange, m.boltRadius), m.boltGap, "aim");
      },
      onEnd: fire,
    });
  }
  phases.push({ name: "recover", seconds: postOf(e, m.post) });
  startAction(world, e, "adaptAtk", phases);
}

/** 光彈的瞄準線（從 from 沿 dir 長 length、寬＝光彈直徑）。 */
const boltLane = (from, dir, length, r) => ({ kind: "rect", x: from.x, y: from.y, dir, offset: length / 2, length, width: r * 2 });

/** 射出一發直線光彈；碰到人才算命中（done：這一發已用掉的傷害嘗試次數；last：上一次命中的人；hitList：這一發打過的人，再打到只吃 repeat）。 */
function fireBolt(world, e, x, y, dir, length, last, done, hitList) {
  const m = e.moves.adaptAtk;
  let resolved = false;
  spawnProjectile(world, {
    source: e, x, y, dir, speed: m.boltSpeed, maxDist: length, r: m.boltRadius, passWalls: true, style: "bossBolt",
    onHitRaw: (w, t) => {
      const repeat = hitList.has(t.id);
      const p = pack(e, m.coef * (repeat ? m.repeat : 1), m.stat, m.element);
      const r = dealDamage(w, { source: e, target: t, base: p.damage, type: p.type, element: p.element, tags: { skill: "trioathBolt" }, origin: { x: e.x, y: e.y }, hitstop: 0.02 });
      if (!r && passesThrough(w, t)) return false; // 迴避／無敵中：穿過去
      resolved = true;
      hitList.add(t.id);
      relink(w, e, t.x, t.y, dir, t, m.entityRadius, done + 1, hitList);
      return true;
    },
    onEnd: (w, p, reason) => { if (!resolved && reason !== "hit") relink(w, e, p.x, p.y, dir, null, m.groundRadius, done + 1, hitList); },
  });
}

/** 彈跳：在 (px, py) 的 radius 內照規格分數選下一個目標，畫 relink 秒瞄準線後從彈點射出；同一人時先彈到後方 rebound 格。 */
function relink(world, e, px, py, dir, last, radius, done, hitList) {
  const m = e.moves.adaptAtk;
  if (done >= m.hits || !e.alive) return; // 計數已滿：只消失
  const cands = enemiesOf(world, e.team).filter((t) => dist(px, py, t.x, t.y) <= radius + t.r);
  let next = null, best = -Infinity;
  for (const c of cands) { const s = (c === last ? -1 : 1) + rollRange(world, -0.1, 0.1); if (s > best) { best = s; next = c; } }
  if (!next) return; // 打空且附近沒人：結束（規格會繼續飛向隨機點；本作直接消失）
  const from = next === last || dist(px, py, next.x, next.y) < m.rebound ? inRoom(world, px + Math.cos(dir) * m.rebound, py + Math.sin(dir) * m.rebound, 1) : { x: px, y: py };
  afterEnemy(world, e, m.interval, (w) => {
    if (!next.alive) return;
    const a = angleTo(from.x, from.y, next.x, next.y), length = dist(from.x, from.y, next.x, next.y) + m.overshoot;
    warnArea(w, e, boltLane(from, a, length, m.boltRadius), m.relink, "aim");
    afterEnemy(w, e, m.relink, (w2) => fireBolt(w2, e, from.x, from.y, a, length, next, done, hitList));
  });
}

/**
 * 環軌弩陣：4 輪「瞄準 1.2 秒（瞄準線跟著預測點轉，轉速 60×lerp(3,1,距離/5) 度／秒、再平滑 0.1 秒）→ 穿透光栓 1×AP 暗」。
 */
export function arbalest(world, e) {
  const m = e.moves.arbalest;
  setCooldown(world, e, "arbalest", m.cooldown);
  const h = hero(world);
  e.ai.aim = { desired: angleTo(e.x, e.y, h.x, h.y), current: angleTo(e.x, e.y, h.x, h.y) };
  const round = (k) => ({
    name: "windup", seconds: m.aim,
    onStart: (w, self, a) => {
      const pv = rollRange(w, 0.5, 1);
      const shape = { kind: "rect", x: self.x, y: self.y, dir: self.ai.aim.current, offset: m.front + m.maxDist / 2, length: m.maxDist, width: m.r * 2 };
      a.data.area = warnArea(w, self, shape, m.aim, "aim");
      a.data.mover = addMover(self, {
        area: a.data.area,
        step: (w2, dt) => {
          const t = w2.hero, aim = self.ai.aim;
          const d = dist(self.x, self.y, t.x, t.y);
          const lead = t.moving ? (t.stats?.moveSpeed ?? 5) * (d / m.speed) * pv : 0;
          const px = t.x + Math.cos(t.lastMoveDir ?? 0) * lead, py = t.y + Math.sin(t.lastMoveDir ?? 0) * lead;
          const want = angleTo(self.x, self.y, px, py);
          const speed = m.aimSpeed * lerp(3, 1, d / 5) * DEG * dt;
          let diff = ((want - aim.desired + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          aim.desired += clamp(diff, -speed, speed);
          let d2 = ((aim.desired - aim.current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          aim.current += d2 * Math.min(1, dt / 0.1);
          self.dir = aim.current;
          shape.x = self.x; shape.y = self.y; shape.dir = aim.current;
        },
      });
    },
    onEnd: (w, self, a) => {
      cancel(w, a.data.area);
      const dir = self.ai.aim.current;
      const p = pack(self, m.coef, m.stat, m.element);
      spawnProjectile(w, { source: self, x: self.x + Math.cos(dir) * m.front, y: self.y + Math.sin(dir) * m.front, dir, speed: m.speed, maxDist: m.maxDist, r: m.r, pierce: true, passWalls: true, damage: p.damage, type: p.type, element: p.element, style: "inkBolt", knockback: { dist: m.knockback, time: m.knockbackTime }, tags: { skill: "trioathArbalest" }, hitstop: 0.03 });
    },
  });
  const phases = [{ name: "windup", seconds: channelOf(e, m.channel) }];
  for (let k = 0; k < m.rounds; k++) { phases.push(round(k)); phases.push({ name: "after", seconds: m.after }); }
  phases.push({ name: "recover", seconds: m.postDaze });
  startAction(world, e, "arbalest", phases);
}

/** 折晶冰障：最大生命 5% 的護盾 3 秒；盾破或到期（還活著）時腳下圓 r3.5 1×AD 寒（preUpdate 的 tickIceBlock 判斷）。 */
export function iceBlock(world, e) {
  const m = e.moves.iceBlock;
  setCooldown(world, e, "iceBlock", m.cooldown);
  startAction(world, e, "iceBlock", [{
    name: "windup", seconds: channelOf(e, m.channel),
    onEnd: (w, self) => {
      addShield(w, self, self.maxHp * m.ratio, m.duration);
      const shield = self.shields[self.shields.length - 1];
      const warn = warnAreaFollow(w, self, m.radius, m.duration);
      self.ai.ice = { shield, until: w.tick + ticks(m.duration), warn };
    },
  }]);
}
function warnAreaFollow(world, e, r, seconds) {
  const a = warnArea(world, e, circle(e.x, e.y, r), seconds, "hero");
  a.follow = true;
  return a;
}
export function tickIceBlock(world, e) {
  const ice = e.ai.ice, m = e.moves.iceBlock;
  if (!ice) return;
  const broken = !e.shields.includes(ice.shield) || ice.shield.amount < 0.001;
  if (!broken && world.tick < ice.until) return;
  e.ai.ice = null;
  cancel(world, ice.warn);
  if (!e.alive) return;
  emit(world, "boss.sealStrike", { x: e.x, y: e.y });
  strike(world, e, { shape: circle(e.x, e.y, m.radius), delay: 0.05, coef: m.coef, stat: m.stat, element: m.element, tag: "trioathIce", style: "hero", warn: false, knockback: null });
}

/** 霜爪旋域（主 AI 不派送，見資料檔）：兩段衝刺爪擊，每個被打到的人身上 0.5 秒後再一次霜擊（暈眩 1）。 */
export function iceClaw(world, e) {
  const m = e.moves.iceClaw, h = hero(world);
  setCooldown(world, e, "iceClaw", m.cooldown);
  face(e, h.x, h.y);
  const frosted = new Set();
  const frost = (w, self, t) => {
    if (frosted.has(t.id)) return;
    frosted.add(t.id);
    strike(w, self, { shape: circle(t.x, t.y, 1), delay: m.frostDelay, coef: m.frostCoef, stat: m.stat, stun: m.frostStun, tag: "trioathFrost", style: "hero" }); // 規格 Frost：0.5 秒後打原目標（本作以目標腳下小圓表示，看得到預警）
  };
  const slash = (dashDist, radius, arcDeg, coef) => (w, self) => {
    const dir = self.dir;
    const dest = inRoom(w, self.x + Math.cos(dir) * dashDist, self.y + Math.sin(dir) * dashDist);
    strike(w, self, { shape: arc(self, radius, arcDeg, dir), delay: 0.02, coef, stat: m.stat, element: m.element, knockback: { dist: m.knockback, time: m.knockbackTime }, tag: "trioathClaw", style: "hero", warn: false, onHit: (w2, t) => frost(w2, self, t) });
    moveEntity(w, self, dest.x - self.x, dest.y - self.y);
  };
  startAction(world, e, "iceClaw", [
    { name: "windup", seconds: m.first, onStart: (w, self) => warnArea(w, self, arc(self, m.firstRadius, m.firstArcDeg), m.first, "hero"), onEnd: slash(m.firstDash, m.firstRadius, m.firstArcDeg, m.firstCoef) },
    { name: "recover", seconds: m.firstDaze },
    { name: "windup", seconds: m.second, onStart: (w, self) => warnArea(w, self, arc(self, m.secondRadius, m.secondArcDeg), m.second, "hero"), onEnd: slash(m.secondDash, m.secondRadius, m.secondArcDeg, m.secondCoef) },
    { name: "recover", seconds: m.post },
  ]);
}

/** 巡空落擊：斷步到場中心 → 1.5 秒後 7 波十字落雷（每點圓 r2.5、預警 1 秒、共用 0.5 秒命中冷卻）→ 1 秒＋定身 1。 */
export function smiteStorm(world, e) {
  const m = e.moves.smiteStorm;
  setCooldown(world, e, "smiteStorm", m.cooldown);
  banner(world, "trioathSmite");
  const A = arenaOf(world);
  const travel = Math.min(m.lead, e.moves.dash.duration);
  startAction(world, e, "smiteStorm", [
    movePhase("dash", travel, { x: A.x, y: A.y }, easeOutQuad, { phasing: true }),
    { name: "charge", seconds: m.lead - travel, onStart: (w) => cameraCue(w, { focus: { x: A.x, y: A.y }, zoom: 0.85, seconds: 2.5 }) },
    {
      name: "charge", seconds: m.waves * (m.count * m.gap + m.waveGap),
      onStart: (w, self, a) => {
        // 預先排好每個落點的時間（規格：每波呼叫 SelectRandomAliveHero 但不用回傳值——照樣耗一次亂數）
        const plan = [];
        let t = 0;
        for (let k = 0; k < m.waves; k++) {
          roll(w);
          const base = (k < m.fixed.length ? m.fixed[k] : rollRange(w, 0, 360)) * DEG;
          for (let i = 0; i < m.count; i++) {
            for (let q = 0; q < 4; q++) plan.push({ t, ang: base + q * Math.PI / 2, d: m.step + i * m.step });
            t += m.gap;
          }
          t += m.waveGap;
        }
        a.data.plan = plan; a.data.i = 0;
      },
      onTick: (w, self, a) => {
        const plan = a.data.plan;
        while (a.data.i < plan.length && plan[a.data.i].t <= a.t) {
          const s = plan[a.data.i++];
          const px = self.x + Math.cos(s.ang) * s.d, py = self.y + Math.sin(s.ang) * s.d;
          if (!pathable(w, px, py)) continue; // 規格：不可達只跳過該點
          sharedStrike(w, self, [circle(px, py, m.radius)], m.delay, { key: "trioathSmite", cd: m.share, coef: m.coef, stat: m.stat, element: m.element, knockback: { dist: m.knockback, time: 0.25 }, tag: "trioathSmite", style: "holy" });
        }
      },
    },
    { name: "recover", seconds: m.postDelay + m.daze },
  ]);
}

/** 追跡星落：4＋玩家數×3 顆星，每 0.1 秒一顆落在英雄身邊 6.5 格內，以 3.2 格／秒追著英雄，1.2 秒後圓 r1.5 0.4×AD 光。 */
export function starfall(world, e) {
  const m = e.moves.starfall;
  setCooldown(world, e, "starfall", m.cooldown);
  const count = m.base + m.perPlayer * playersOf(world);
  for (let k = 0; k < count; k++) {
    const make = (w) => {
      const h = w.hero;
      if (!h) return;
      const o = insideCircle(w, m.spread);
      const area = strike(w, e, { shape: circle(h.x + o.x, h.y + o.y, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, element: m.element, tag: "trioathStar", style: "holy", hitstop: 0 });
      addMover(e, { area, step: (w2, dt) => {
        const t = w2.hero;
        if (!t?.alive || !area.alive) return;
        const d = dist(area.shape.x, area.shape.y, t.x, t.y), s = Math.min(d, m.speed * dt);
        if (d > 1e-4) { area.shape.x += ((t.x - area.shape.x) / d) * s; area.shape.y += ((t.y - area.shape.y) / d) * s; area.x = area.shape.x; area.y = area.shape.y; }
      } });
    };
    if (k === 0) make(world); else afterEnemy(world, e, m.interval * k, make);
  }
  startAction(world, e, "starfall", [{ name: "cast", seconds: postOf(e, m.post) }]);
}

/**
 * 墜曜終式（Adapt 生命 < 50%）：無敵、1.5 秒移到場中心 → 2 秒後 4 輪隕星（每輪 2 顆、間隔 0.25、輪後 5 秒）：圓 r5 預警 2 秒 4×AP 火、暈眩 1.5，
 * 命中後 4 波子火球放射（錯開半格）；結束 3 秒＋定身 2。
 */
export function doom(world, e) {
  const m = e.moves.doom;
  setCooldown(world, e, "doom", m.cooldown);
  banner(world, "trioathDoom");
  const A = arenaOf(world);
  const special = world.encounter?.scale?.specialSkill ?? 0.25;
  const subCount = roundHalfEven(m.subCount * lerp(m.subMin, 1, special));
  const ongoing = m.initDelay + m.rounds * (m.perRound * m.gap + m.interval);
  e.invulnUntil = Infinity;
  startAction(world, e, "doom", [
    movePhase("dash", m.move, { x: A.x, y: A.y }, easeOutQuad, { phasing: true, onStart: (w, self) => { self.dir = Math.PI / 2; } }),
    {
      name: "charge", seconds: ongoing,
      onStart: (w, self, a) => {
        cameraCue(w, { focus: { x: A.x, y: A.y }, zoom: 0.8, seconds: 3 });
        const plan = [];
        for (let r = 0; r < m.rounds; r++) for (let k = 0; k < m.perRound; k++) plan.push(m.initDelay + r * (m.perRound * m.gap + m.interval) + k * m.gap);
        a.data.plan = plan; a.data.i = 0;
      },
      onTick: (w, self, a) => {
        while (a.data.i < a.data.plan.length && a.data.plan[a.data.i] <= a.t) {
          a.data.i++;
          const p = randomArenaPoint(w);
          strike(w, self, {
            shape: circle(p.x, p.y, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, element: m.element, stun: m.stun, tag: "trioathMeteor", style: "boss", hitstop: 0.08,
            onResolve: (w2) => {
              for (let wave = 0; wave < m.subWaves; wave++) {
                const fire = (w3) => {
                  for (let i = 0; i < subCount; i++) {
                    const ang = ((2 * Math.PI) / subCount) * (i + wave * 0.5);
                    const sp = pack(self, m.subCoef, m.subStat, m.element);
                    spawnProjectile(w3, { source: self, x: p.x, y: p.y, dir: ang, speed: m.subSpeed, maxDist: m.subRange, r: m.subR, pierce: true, passWalls: true, damage: sp.damage, type: sp.type, element: sp.element, style: "bossBolt", tags: { skill: "trioathFireball" } });
                  }
                };
                if (wave === 0) fire(w2); else afterEnemy(w2, self, m.subGap * wave, fire);
              }
            },
          });
        }
      },
    },
    { name: "recover", seconds: m.postDelay, onStart: (w, self) => { self.invulnUntil = 0; } }, // 規格 Ongoing 的無敵到 postDelay 前（本作：清理點後即解除）
    { name: "recover", seconds: m.daze },
  ], { onInterrupt: (w, self) => { self.invulnUntil = 0; self.phasing = false; } }); // 被打斷：無敵與穿透跟著解除
}
const roundHalfEven = (x) => { const f = Math.floor(x), d = x - f; if (Math.abs(d - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1; return Math.round(x); };

// ================================================================ Rage（雙刃）

/** 雙刃交擊（普攻）：通道 0.65 → 第一斬 0.4×AD → 通道 0.25 → 第二斬 0.8×AD 擊退 1.25 → 收 0.4。 */
export function rageAtk(world, e) {
  const m = e.moves.rageAtk, h = hero(world);
  setCooldown(world, e, "rageAtk", m.cooldown);
  face(e, h.x, h.y);
  const c1 = channelOf(e, m.first), c2 = channelOf(e, m.second);
  startAction(world, e, "rageAtk", [
    { name: "windup", seconds: c1, onStart: (w, self) => strike(w, self, { shape: arc(self, m.radius, m.arcDeg), delay: c1 + m.delay, coef: m.firstCoef, stat: m.stat, tag: "trioathTwin", hitstop: 0.03 }) },
    { name: "windup", seconds: c2, onStart: (w, self) => strike(w, self, { shape: arc(self, m.radius, m.arcDeg, self.dir + 0.25), delay: c2 + m.delay, coef: m.secondCoef, stat: m.stat, knockback: { dist: m.knockback, time: m.knockbackTime, fromCaster: true }, tag: "trioathTwin", hitstop: 0.06 }) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 疾刃追衝：通道 0.65（畫出 5.5×15 的衝刺帶）→ 0.25 秒前衝 15 格；起點的矩形 0.5×AD、擊退 2.5 → 命中者 0.05 秒後被拉回首領身旁並擊飛。 */
export function dashAttack(world, e) {
  const m = e.moves.dashAttack, h = hero(world);
  setCooldown(world, e, "dashAttack", m.cooldown);
  face(e, h.x, h.y);
  const ch = channelOf(e, m.channel);
  startAction(world, e, "dashAttack", [
    { name: "windup", seconds: ch, onStart: (w, self, a) => { a.data.dir = self.dir; warnArea(w, self, { kind: "rect", x: self.x, y: self.y, dir: self.dir, offset: m.length / 2, length: m.length, width: m.width }, ch + m.delay, "boss"); } },
    movePhase("dash", m.duration, (w, self) => inRoom(w, self.x + Math.cos(self.dir) * m.distance, self.y + Math.sin(self.dir) * m.distance, 1 + self.r), easeOutQuad, {
      phasing: true,
      onStart: (w, self) => {
        resetCooldown(self, basicOf(self));
        const victims = [];
        strike(w, self, {
          shape: { kind: "rect", x: self.x, y: self.y, dir: self.dir, offset: m.length / 2, length: m.length, width: m.width }, delay: m.delay, coef: m.coef, stat: m.stat, knockback: { dist: m.knockback, time: m.knockbackTime }, tag: "trioathDashAtk", warn: false, hitstop: 0.06,
          onHit: (w2, t) => victims.push(t),
          onResolve: (w2) => {
            if (!victims.length) return;
            afterEnemy(w2, self, m.pullDelay, (w3) => {
              for (const t of victims) {
                if (!t.alive) continue;
                const back = angleTo(t.x, t.y, self.x, self.y), k = rollRange(w3, m.pullRadius[0], m.pullRadius[1]); // 規格：caster.agent＋(caster−target).normalized×Random(−1,−0.5)
                displace(w3, t, self.x + Math.cos(back) * k, self.y + Math.sin(back) * k, m.pullTime);
                applyStatus(w3, t, "stun", { duration: 0.25 + 0.1 * m.knockup, source: self }); // 擊飛 1.5（同 combat.js 的擊飛換算）
              }
              // 第二包：規格係數全為 0（本作傷害最少 1，故不送出）
            });
          },
        });
      },
    }),
  ]);
}

/** 映界擾視：通道 2（全場範圍）→ 全場擊退 2.5 → 0.2 秒後迷惘 90 層 16 秒（受到治療 −90%）。 */
export function massDelusion(world, e) {
  const m = e.moves.massDelusion;
  setCooldown(world, e, "massDelusion", m.cooldown);
  banner(world, "trioathDelusion");
  const ch = channelOf(e, m.channel);
  startAction(world, e, "massDelusion", [
    {
      name: "charge", seconds: ch,
      onStart: (w, self) => { warnArea(w, self, circle(self.x, self.y, 40), ch, "mirage"); emit(w, "boss.charge", { entityId: self.id, seconds: ch }); },
      onEnd: (w, self) => {
        for (const t of enemiesOf(w, self.team)) {
          if (t.invulnUntil > w.tick) continue; // 規格初篩：沒有免傷
          const a = angleTo(self.x, self.y, t.x, t.y);
          if (!t.unstoppable) t.knock = { dir: a, remaining: m.knockback, speed: m.knockback / m.knockbackTime };
          afterEnemy(w, self, m.delay, (w2) => {
            if (!t.alive || t.type !== "hero") return;
            delete t.statuses.delusional; // 規格：已有就先 Destroy 再新建
            const s = addDelusional(w2, t, m.stacks);
            if (s) s.until = w2.tick + ticks(m.duration); // 規格 prepare 把持續時間覆寫成 16
          });
        }
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 封式脈衝：7 個隨機落點（間隔 0.5–1.5 秒）：圓 r3.5 預警 1.5 秒 0.2×AD、擊飛 1、封式 5 秒（Q/W/E/R 不能施放）。不佔首領動作。 */
export function massSilence(world, e) {
  const m = e.moves.massSilence;
  setCooldown(world, e, "massSilence", m.cooldown);
  banner(world, "trioathSilence");
  const drop = (w) => {
    const p = randomArenaPoint(w);
    strike(w, e, {
      shape: circle(p.x, p.y, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, knockup: m.knockup, tag: "trioathSilence", style: "ink",
      onHit: (w2, t) => { if (t.type !== "hero") return; applyStatus(w2, t, "silenced", { duration: m.silence }); emit(w2, "mirage.silenced", { x: t.x, y: t.y, seconds: m.silence }); },
    });
  };
  let t = 0;
  for (let k = 0; k < m.count; k++) {
    if (k === 0) drop(world); else afterEnemy(world, e, t, drop);
    t += rollRange(world, m.gapScale[0], m.gapScale[1]) * m.interval;
  }
}

/** 登場震擊（Ai_Mon_Primus_SpawnAttack）：前方 3 格圓 r6、1.6×AD、從首領位置擊退 5。 */
export function spawnAttack(world, e) {
  const m = e.moves.spawnAttack;
  const x = e.x + Math.cos(e.dir) * m.offset, y = e.y + Math.sin(e.dir) * m.offset;
  strike(world, e, { shape: circle(x, y, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, knockback: { dist: m.knockback, time: m.knockbackTime, fromCaster: true }, tag: "trioathSpawn", hitstop: 0.08, onResolve: (w) => emit(w, "boss.land", { x, y }) });
}

/** 測試與 AI 用的招式表。 */
export const MOVES = { dash, forceAtk, swipe, grab, jump, castDrop, goldRain, adaptAtk, arbalest, iceBlock, iceClaw, smiteStorm, starfall, doom, rageAtk, dashAttack, massDelusion, massSilence, spawnAttack };
