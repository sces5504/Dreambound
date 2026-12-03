// 霜燧峰（區域包）一般敵人 AI（照規格 portable/SNOW_*.md 與 behavior/csharp/*SnowMountain*.cs）：
//   冰棱舞者 snowIceDancer — 普攻；雙揮（兩段前衝斬）；破冰（一路 5 個裂冰爆，命中者往回拖）
//   遊離晶簇 snowShards    — 目標點延遲冰爆；冷卻中跑位
//   裂牙斧客 snowScavenger — 近身劈砍；擲斧；跳躍逼近
//   霜徑獵手 snowWolf      — 距離 6–9 時慢行逼近，結束時重置撲擊、加速並直接撲擊
//   北境鐵誓 snowViking    — 永久不可阻擋＋正面減傷；重擊命中暈眩並重置召劍；召劍落點
// 共用小工具（timeline、傷害包、房間隨機點、同步移動預警）也給首領（zone_snowmountain_boss.js）用。
// 呼叫者：src/sim/batches/zone_snowmountain.js（enemyAi 表）→ src/sim/enemies/index.js。資料在 src/content/batches/zone_snowmountain.js。
// 假設（規格沒寫或本作簡化）：多邊形以扇形／矩形近似；0 延遲的子爆炸改成「施放當下就畫預警、命中時刻不變」以便判讀；地形高度檢查省略（房間是平的）。

import { emit, ticks, moveEntity } from "../world.js";
import { angleTo, dist } from "../geometry.js";
import { nextFloat, range as randRange } from "../rng.js";
import { spawnArea, shapeHits } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { hitHeroes } from "../heroes.js";
import { startAction, ready, setCooldown, angleToHero, walkToward, inRange, enemyDamage, postOf, channelOf, enemySpeed, thinkSeconds } from "../enemies/common.js";
import { clampRoom, pullTo, predictHero, predictionStrength } from "../enemies/ink_enemies.js";

export const DEG = Math.PI / 180;
export const easeOutQuad = (t) => 1 - (1 - t) * (1 - t); // 規格 DewEase 2

// ---------------------------------------------------------------- 共用小工具

/** 傷害包：係數 × AD／AP；element 固定或依 coldChance 擲骰（規格 elementalChance）。 */
export function hitOf(world, e, m, coef = m.coef) {
  const element = m.element ?? (m.coldChance && nextFloat(world.rng) < m.coldChance ? "cold" : null);
  return { damage: enemyDamage(e, coef, m.stat ?? "ap"), type: (m.stat ?? "ap") === "ad" ? "physical" : "magic", element };
}

/** 從 (x, y) 沿 dir 前進 d 格的點。 */
export const ahead = (x, y, dir, d) => ({ x: x + Math.cos(dir) * d, y: y + Math.sin(dir) * d });

/** 房間內隨機點（規格「section 隨機節點」）＋水平散布 scatter（insideUnitSphere 的水平投影，近似圓內均勻）。 */
export function randomRoomPoint(world, scatter = 0, margin = 3) {
  const x = randRange(world.rng, margin, world.room.w - margin), y = randRange(world.rng, margin, world.room.h - margin);
  if (!scatter) return { x, y };
  const a = nextFloat(world.rng) * Math.PI * 2, r = Math.sqrt(nextFloat(world.rng)) * scatter;
  return clampRoom(world, x + Math.cos(a) * r, y + Math.sin(a) * r);
}

/** onUnitSphere × mag 的水平投影（長度 0～mag）。 */
export function onSphereXZ(world, mag) {
  const a = nextFloat(world.rng) * Math.PI * 2, u = nextFloat(world.rng) * 2 - 1;
  const r = Math.sqrt(1 - u * u) * mag;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}

/** 建立預警區域，記下預警起點（移動的預警要重發 telegraph 事件，見 syncTelegraph）。 */
export function area(world, o) {
  const a = spawnArea(world, o);
  a.teleStart = world.enemyClock;
  return a;
}

/** 移動中的預警（跟著首領、追蹤落點）：重發同 areaId 的 telegraph 事件，顯示層會更新形狀、保留填滿進度。 */
export function syncTelegraph(world, a) {
  if (!a?.alive) return;
  emit(world, "telegraph", { areaId: a.id, sourceId: a.sourceId, shape: a.shape, style: a.style, clock: a.clock, startTick: a.teleStart, hitTick: a.hitTick });
}

/**
 * 時間軸階段：seconds 秒內依 at（秒）觸發事件；build(world, self, a) 在階段開始時回傳 [{ at, fn }]（會排序）。
 * 用敵人時鐘；施放者被打斷或死亡時整個階段跟著消失（＝規格「綁施放者死亡」）。
 */
export function timeline(name, seconds, build) {
  const fire = (w, self, a, upTo) => {
    const tl = a.data.tl;
    while (a.data.tli < tl.length && tl[a.data.tli].at <= upTo + 1e-6) tl[a.data.tli++].fn(w, self, a);
  };
  return {
    name, seconds,
    onStart: (w, self, a) => { a.data.tl = (build(w, self, a) ?? []).sort((p, q) => p.at - q.at); a.data.tli = 0; fire(w, self, a, 0); },
    onTick: (w, self, a) => fire(w, self, a, a.t),
    onEnd: (w, self, a) => fire(w, self, a, Infinity),
  };
}

/** 直線位移（ease 進度 × 距離），可撞牆（不越地形）或 phasing（越地形）。 */
export function dashPhase(name, seconds, getDir, distance, { ease = easeOutQuad, phasing = false, onTick, onStart } = {}) {
  return {
    name, seconds,
    onStart: (w, self, a) => { a.data.prev = 0; a.data.dir = getDir(w, self, a); self.phasing = phasing; emit(w, "enemy.dash", { entityId: self.id, dir: a.data.dir }); onStart?.(w, self, a); },
    onTick: (w, self, a, dt) => {
      const k = ease(Math.min(1, a.t / seconds));
      const step = (k - a.data.prev) * distance;
      a.data.prev = k;
      moveEntity(w, self, Math.cos(a.data.dir) * step, Math.sin(a.data.dir) * step);
      onTick?.(w, self, a, dt);
    },
    onEnd: (w, self) => { self.phasing = false; },
  };
}

/** 一般追擊：在射程且普攻好了就出普攻，否則走近。 */
function chase(world, e, dt, range, attack, stopAt = 0.5) {
  const h = world.hero;
  if (inRange(world, e, range) && ready(world, e, "attack")) { attack(world, e); return; }
  walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + stopAt);
}

/** 規格的機率擲骰：AI 每 0.5 秒決策一次，「value < dt × 每秒機率」。 */
const rollPerThink = (world, e, perSecond) => nextFloat(world.rng) < thinkSeconds(e) * perSecond;

// ================================================================ 冰棱舞者
export const snowIceDancer = {
  preUpdate(world, e) { e.hover = true; return false; }, // 浮空旋渦：靜止時也輪播影格（draw_world enemyPose）
  think(world, e) {
    const m = e.moves;
    // 規格：先檢查可施放與 AI 射程，通過才抽 value；雙揮失敗才檢查破冰（兩次取樣獨立）
    if (ready(world, e, "doubleSwipe") && inRange(world, e, m.doubleSwipe.range) && rollPerThink(world, e, m.doubleSwipe.chance)) { doubleSwipe(world, e); return true; }
    if (ready(world, e, "iceBreaker") && inRange(world, e, m.iceBreaker.range) && rollPerThink(world, e, m.iceBreaker.chance)) { iceBreaker(world, e); return true; }
    return false;
  },
  act(world, e, dt) { chase(world, e, dt, e.mods.attackRange ?? e.moves.attack.range, dancerAttack); },
};

function dancerAttack(world, e) {
  const m = e.moves.attack;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "attack", m.cooldown);
  const windup = channelOf(e, m.channel);
  startAction(world, e, "attack", [
    {
      name: "windup", seconds: windup,
      onStart: (w, self) => {
        const p = ahead(self.x, self.y, dir, m.reach);
        area(w, { source: self, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: windup + m.delay, ...hitOf(w, self, m), style: "danger", tags: { skill: "snowDancerAtk" }, hitstop: 0.03 });
        // 小頭目：每次普攻在普攻位置再加一串子爆炸（MiniBossAtkFlavour：距離 5+2.3i、初延遲與間隔 0.15）
        if (self.miniBoss) breakerChain(w, self, dir, windup + (self.mods.flavourDelay ?? 0.15), self.mods.flavourInterval ?? 0.15);
      },
    },
    { name: "recover", seconds: m.delay + postOf(e, m.post) },
  ]);
}

/** 破冰的 5 個子爆炸：施放當下畫預警，第 i 個在 start + i×interval 秒命中；命中者往施放者方向拖 3.5 格。 */
function breakerChain(world, e, dir, start, interval) {
  const m = e.moves.iceBreaker;
  const pullDir = dir + Math.PI;
  for (let i = 0; i < m.count; i++) {
    const p = ahead(e.x, e.y, dir, m.start + m.step * i);
    if (p.x < 0.5 || p.y < 0.5 || p.x > world.room.w - 0.5 || p.y > world.room.h - 0.5) continue; // 房間外不爆（假設）
    area(world, {
      source: e, shape: { kind: "circle", x: p.x, y: p.y, r: m.subRadius }, delay: start + i * interval, ...hitOf(world, e, m, m.subCoef), style: "danger",
      tags: { skill: "snowIceBreakerSub", unblockable: true }, knockup: m.subKnockup, hitstop: 0.02,
      onHit: (w, t) => pullTo(w, t, t.x + Math.cos(pullDir) * m.pull, t.y + Math.sin(pullDir) * m.pull, m.pullTime),
    });
  }
}

function doubleSwipe(world, e) {
  const m = e.moves.doubleSwipe;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "doubleSwipe", m.cooldown);
  const windup = channelOf(e, m.channel);
  const arc = (self) => ({ kind: "arc", x: self.x, y: self.y, r: m.radius, dir, halfArc: (m.arcDeg / 2) * DEG });
  const swipeHit = (w, self, delay, follow) => area(w, { source: self, shape: arc(self), delay, ...hitOf(w, self, m), style: "danger", tags: { skill: "snowDoubleSwipe" }, knockback: { dist: m.knockback, dir, time: 0.25 }, hitstop: 0.04, follow });
  startAction(world, e, "doubleSwipe", [
    // 引導 0.7：第一揮的預警（揮擊在前衝開始的瞬間判定，位置＝施放者當下位置）
    { name: "windup", seconds: windup, onStart: (w, self) => swipeHit(w, self, windup, false) },
    // 第一揮前衝 4 格（0.15 秒）；第二揮的預警跟著施放者，0.6 秒後在前衝後的位置判定
    dashPhase("dash", m.intervals[0], () => dir, m.dashes[0][0], {
      onStart: (w, self, a) => { a.data.swipe2 = swipeHit(w, self, m.intervals[0], true); },
      onTick: (w, self, a) => { const s2 = a.data.swipe2; if (s2?.alive && a.t <= m.dashes[0][1] + 0.1) { s2.shape.x = self.x; s2.shape.y = self.y; if (w.tick % 4 === 0) syncTelegraph(w, s2); } }, // 預警跟著前衝移動
      ease: (t) => easeOutQuad(Math.min(1, t * m.intervals[0] / m.dashes[0][1])),
    }),
    dashPhase("dash", m.intervals[1], () => dir, m.dashes[1][0], { ease: (t) => easeOutQuad(Math.min(1, t * m.intervals[1] / m.dashes[1][1])) }),
    { name: "recover", seconds: Math.max(0.05, postOf(e, m.post)) },
  ]);
}

function iceBreaker(world, e) {
  const m = e.moves.iceBreaker;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "iceBreaker", m.cooldown);
  const windup = channelOf(e, m.channel);
  startAction(world, e, "iceBreaker", [
    {
      name: "windup", seconds: windup,
      onStart: (w, self) => {
        // 引導期間：整條裂冰路線一起預警（主擊 r2.75 在前方 2.5；子爆炸 5–14.2）
        const p = ahead(self.x, self.y, dir, m.reach);
        area(w, { source: self, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: windup, ...hitOf(w, self, m), style: "heavy", tags: { skill: "snowIceBreaker" }, knockup: m.knockup, hitstop: 0.05 });
        breakerChain(w, self, dir, windup + m.initDelay, m.interval);
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

// ================================================================ 遊離晶簇
export const snowShards = {
  preUpdate(world, e) { e.hover = true; return false; }, // 浮空碎片：靜止時也旋轉
  think() { return false; },
  act(world, e, dt) {
    const m = e.moves.attack, k = e.moves.kite, h = world.hero, ai = e.ai;
    // 規格：普攻不可施放且未在跑位 → 記開始時間、抽 2–4 秒跑位時長（這次不立即改目的地）
    if (!ready(world, e, "attack") && !ai.kiting) { ai.kiting = true; ai.kiteUntil = world.enemyClock + ticks(randRange(world.rng, k.minTime, k.maxTime)); ai.kiteRefresh = -Infinity; ai.kiteDest = null; }
    if (ai.kiting) {
      if (world.enemyClock >= ai.kiteUntil || !h.alive || dist(e.x, e.y, h.x, h.y) > k.giveUpDistance) ai.kiting = false; // 到期或目標太遠：停止跑位、改追擊
      else {
        if (world.enemyClock - ai.kiteRefresh > ticks(k.refresh)) { ai.kiteRefresh = world.enemyClock; ai.kiteDest = kiteDestination(world, e, k); }
        if (ai.kiteDest) { walkToward(world, e, ai.kiteDest.x, ai.kiteDest.y, enemySpeed(world, e), dt, 0.2); e.dir = angleToHero(world, e); }
        return;
      }
    }
    chase(world, e, dt, m.range, shardsAttack, 2);
  },
};

/** 跑位目的地：遠離目標 ±45°、距離 5；出界就朝房間中央反射（規格以世界原點反射，本作房間座標改用中央）。 */
function kiteDestination(world, e, k) {
  const h = world.hero;
  const a = angleTo(h.x, h.y, e.x, e.y) + randRange(world.rng, -k.spreadDeg, k.spreadDeg) * DEG;
  let p = ahead(e.x, e.y, a, k.distance);
  if (p.x < 1.5 || p.y < 1.5 || p.x > world.room.w - 1.5 || p.y > world.room.h - 1.5) {
    const c = angleTo(e.x, e.y, world.room.w / 2, world.room.h / 2);
    p = ahead(e.x, e.y, c + (a - c) * -0.5, k.distance);
  }
  return clampRoom(world, p.x, p.y);
}

function shardsAttack(world, e) {
  const m = e.moves.attack, h = world.hero;
  setCooldown(world, e, "attack", m.cooldown);
  // Point 射程 5：落點＝目標位置（超出就夾到 5）
  const a0 = angleTo(e.x, e.y, h.x, h.y), d = Math.min(dist(e.x, e.y, h.x, h.y), m.range);
  const p = clampRoom(world, e.x + Math.cos(a0) * d, e.y + Math.sin(a0) * d, 0.5);
  e.dir = a0;
  startAction(world, e, "attack", [
    // 零引導、收招 1 秒（碎片加速旋轉＝windup 姿勢）；1 秒後在原落點冰爆
    { name: "windup", seconds: Math.max(m.delay, postOf(e, m.post)), onStart: (w, self) => area(w, { source: self, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: m.delay, ...hitOf(w, self, m), style: "danger", tags: { skill: "snowShardsAtk", unblockable: true }, hitstop: 0.02 }) },
  ]);
}

// ================================================================ 裂牙斧客
export const snowScavenger = {
  preUpdate(world, e) { if (!e.action && e.jumpHeight) e.jumpHeight = 0; return false; }, // 跳到一半被暈眩：落回地面
  think(world, e) {
    const m = e.moves;
    const inAtk = inRange(world, e, m.attack.range);
    // 規格：機率按 AI 次數（不乘 dt）；先抽投擲，前項失敗再抽跳躍
    if (nextFloat(world.rng) < m.throw.chance && ready(world, e, "throw") && inRange(world, e, m.throw.range) && !inAtk) { throwAxe(world, e); return true; }
    if (nextFloat(world.rng) < (e.mods.jumpChance ?? m.jump.chance) && !inAtk && ready(world, e, "jump")) { scavengerJump(world, e); return true; }
    return false;
  },
  act(world, e, dt) { chase(world, e, dt, e.moves.attack.range, scavengerAttack); },
};

function scavengerAttack(world, e) {
  const m = e.moves.attack;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "attack", m.cooldown);
  const windup = channelOf(e, m.channel) + m.delay;
  startAction(world, e, "attack", [
    { name: "windup", seconds: windup, onStart: (w, self) => area(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.length / 2, length: m.length, width: m.width }, delay: windup, ...hitOf(w, self, m), style: "danger", tags: { skill: "snowAxeChop" }, hitstop: 0.03 }) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function throwAxe(world, e) {
  const m = e.moves.throw;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "throw", m.cooldown);
  const windup = channelOf(e, m.channel);
  startAction(world, e, "throw", [
    {
      name: "windup", seconds: windup,
      onStart: (w, self) => area(w, { source: self, visualOnly: true, style: "aim", delay: windup, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: 10, length: 20, width: m.radius * 2 } }),
      onEnd: (w, self) => {
        const p = ahead(self.x, self.y, dir, 0.75); // 規格 startInFrontDistance 0.75
        spawnProjectile(w, { source: self, x: p.x, y: p.y, dir, speed: m.speed, r: m.radius, maxDist: m.maxDist, damage: enemyDamage(self, m.coef, m.stat), type: "magic", style: "blade", tags: { skill: "snowAxeThrow" } });
        self.ai.axeOut = w.enemyClock + ticks(1.15); // 畫面：武器暫時隱藏（規格 HideWeaponTemporarilyLocal：0.1＋0.75＋0.3 秒）
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function scavengerJump(world, e) {
  const m = e.moves.jump, h = world.hero;
  setCooldown(world, e, "jump", e.mods.jumpCooldown ?? m.cooldown);
  // 落點：自身朝目標方向 ×（距離＋2）＋圓內散布 ×3 → Point 射程夾到 5.4；不足 5 沿方向延長到 5
  const a0 = angleTo(e.x, e.y, h.x, h.y), d = dist(e.x, e.y, h.x, h.y) + m.extra;
  const s = onSphereXZ(world, m.scatter);
  let vx = Math.cos(a0) * d + s.x, vy = Math.sin(a0) * d + s.y;
  let len = Math.hypot(vx, vy);
  if (len > m.range) { vx *= m.range / len; vy *= m.range / len; len = m.range; }
  if (len < m.minRange && len > 1e-6) { vx *= m.minRange / len; vy *= m.minRange / len; }
  const dir = Math.atan2(vy, vx), distance = Math.hypot(vx, vy);
  e.dir = dir;
  startAction(world, e, "jump", [
    dashPhase("dash", m.duration, () => dir, distance, {
      ease: (t) => t,
      onTick: (w, self, a) => { self.jumpHeight = Math.sin(Math.PI * Math.min(1, a.t / m.duration)) * 0.5; }, // 規格 jumpStrength 0.5（視覺）
    }),
    { name: "recover", seconds: m.daze, onStart: (w, self) => { self.jumpHeight = 0; emit(w, "enemy.land", { x: self.x, y: self.y }); } },
  ]);
}

// ================================================================ 霜徑獵手
export const snowWolf = {
  think(world, e) {
    if (e.ai.stalking) return false; // 自身已有慢行狀態：本型 AI 不另下指令
    const m = e.moves, h = world.hero;
    const d = dist(e.x, e.y, h.x, h.y);
    if (ready(world, e, "stalk") && inRange(world, e, m.stalk.range) && d >= m.stalk.minDistance && d <= m.stalk.maxDistance) { startStalk(world, e); return true; }
    if (ready(world, e, "pounce") && inRange(world, e, pounceRange(e))) { pounce(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const h = world.hero, ai = e.ai, s = e.moves.stalk;
    if (ai.stalking) {
      const d = dist(e.x, e.y, h.x, h.y);
      // 結束條件（規格 ActiveLogicUpdate）：目標倒下、自己在引導、距離 < 6 或 > 9（邊界保留）、時間到
      if (!h.alive || e.action || d < s.minDistance || d > s.maxDistance || world.enemyClock >= ai.stalkUntil) { endStalk(world, e); return; }
      walkToward(world, e, h.x, h.y, wolfSpeed(world, e) * (1 - s.slow), dt, 0);
      return;
    }
    const m = e.moves.attack;
    if (inRange(world, e, m.range) && ready(world, e, "attack")) { wolfAttack(world, e); return; }
    walkToward(world, e, h.x, h.y, wolfSpeed(world, e), dt, h.r + e.r + 0.3);
  },
};

const pounceRange = (e) => e.moves.pounce.range * (e.mods.pounceRange ?? 1);
/** 移速：慢行結束的 40% 加速 3 秒（規格 isSpeedDecay：線性衰減）。 */
function wolfSpeed(world, e) {
  const left = (e.ai.boostUntil ?? 0) - world.enemyClock;
  const boost = left > 0 ? e.moves.stalk.speedOnEnd * (left / ticks(e.moves.stalk.speedTime)) : 0;
  return enemySpeed(world, e) * (1 + boost);
}

function startStalk(world, e) {
  const s = e.moves.stalk;
  setCooldown(world, e, "stalk", s.cooldown);
  e.ai.stalking = true;
  e.ai.stalkUntil = world.enemyClock + ticks(s.duration);
  emit(world, "enemy.stalk", { entityId: e.id, seconds: s.duration });
}

function endStalk(world, e) {
  const s = e.moves.stalk;
  e.ai.stalking = false;
  setCooldown(world, e, "pounce", 0); // resetPounceOnEnd
  e.ai.boostUntil = world.enemyClock + ticks(s.speedTime);
  // castPounceAtEnd：撲擊可施放、目標在射程 → 以預測方向直接撲擊
  if (!e.action && world.hero.alive && inRange(world, e, pounceRange(e))) pounce(world, e, true);
}

function pounce(world, e, predicted = false) {
  const m = e.moves.pounce;
  setCooldown(world, e, "pounce", m.cooldown * (e.mods.pounceCooldown ?? 1));
  const distance = m.distance * (e.mods.pounceDistance ?? 1);
  const windup = channelOf(e, m.channel);
  const aim = predicted ? predictHero(world, windup, predictionStrength(world)) : world.hero;
  const dir = angleTo(e.x, e.y, aim.x, aim.y);
  e.dir = dir;
  const reachLen = distance + m.reach + m.length / 2;
  startAction(world, e, "pounce", [
    { name: "windup", seconds: windup, onStart: (w, self) => area(w, { source: self, visualOnly: true, style: "heavy", delay: windup + m.duration, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: reachLen / 2, length: reachLen, width: m.width + 0.4 } }) },
    dashPhase("dash", m.duration, () => dir, distance, {
      onTick: (w, self, a) => {
        a.data.hitIds = a.data.hitIds ?? [];
        for (const h of hitHeroes(w)) { // 身前矩形沿路判定，每個目標一次（路線上的每一位英雄）
          if (a.data.hitIds.includes(h.id) || !shapeHits({ kind: "rect", x: self.x, y: self.y, dir, offset: m.reach, length: m.length, width: m.width }, h.x, h.y, h.r)) continue;
          a.data.hitIds.push(h.id);
          dealDamage(w, { source: self, target: h, base: enemyDamage(self, m.coef, m.stat), type: "magic", tags: { skill: "snowPounce" }, hitstop: 0.05 });
        }
      },
    }),
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function wolfAttack(world, e) {
  const m = e.moves.attack;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "attack", m.cooldown);
  const windup = channelOf(e, m.channel) + m.delay;
  startAction(world, e, "attack", [
    { name: "windup", seconds: windup, onStart: (w, self) => area(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.length / 2, length: m.length, width: m.width }, delay: windup, ...hitOf(w, self, m), style: "danger", tags: { skill: "snowWolfBite" }, hitstop: 0.03 }) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

// ================================================================ 北境鐵誓
export const snowViking = {
  preUpdate(world, e) {
    if (!e.ai.guardInit) { e.ai.guardInit = true; e.incomingMods = [...(e.incomingMods ?? []), vikingGuard]; } // 規格 DmgReducer：建立時註冊受傷處理器
    return false;
  },
  think(world, e) {
    const m = e.moves.sword;
    if (inRange(world, e, m.range) && ready(world, e, "sword")) { spawnSword(world, e); return true; } // 規格：先查 AI 射程再查可施放
    return false;
  },
  act(world, e, dt) { chase(world, e, dt, e.moves.attack.range, vikingAttack, 0.8); },
};

/**
 * 正面減傷 60%（規格 Se_…_DmgReducer）：來源是英雄方、受害者沒有在引導，且下列任一點積 > 0（嚴格，側面等號不成立）：
 *   英雄位置 − 自身位置、傷害方向的反向、傷害來源位置 − 自身位置（與自身面向比較）。元素狀態傷害（燃燒等持續傷害）不減。
 */
export function vikingGuard(world, t, hit, dealt) {
  const s = hit.source;
  if (!s || s.team !== "hero" || !s.alive || hit.tags?.dot || dealt <= 0) return dealt;
  if (t.action?.phaseName === "windup") return dealt; // 引導中（ongoingChannels > 0）不減傷
  const fx = Math.cos(t.dir), fy = Math.sin(t.dir);
  const hero = world.hero;
  const front = (vx, vy) => vx * fx + vy * fy > 0;
  const origin = hit.origin ?? { x: s.x, y: s.y };
  const ok = front(hero.x - t.x, hero.y - t.y)
    || (hit.dir !== undefined && front(-Math.cos(hit.dir), -Math.sin(hit.dir)))
    || front(origin.x - t.x, origin.y - t.y);
  if (!ok) return dealt;
  emit(world, "block", { x: t.x, y: t.y, dir: t.dir, entityId: t.id });
  return dealt * (1 - t.moves.guard.reduction);
}

function vikingAttack(world, e) {
  const m = e.moves.attack;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "attack", m.cooldown);
  const windup = channelOf(e, m.channel) + m.delay;
  startAction(world, e, "attack", [
    {
      name: "windup", seconds: windup,
      onStart: (w, self, a) => area(w, {
        source: self, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.offset, length: m.length, width: m.width }, delay: windup, ...hitOf(w, self, m), style: "heavy",
        tags: { skill: "snowVikingSmash" }, knockback: { dist: m.knockback, dir, time: 0.25 }, hitstop: 0.07,
        // 命中：收招改 0.5、目標暈眩 0.8（viking_stun）、重置其他技能（召劍）冷卻
        onHit: (w2, t) => { a.data.hitPost = true; applyStatus(w2, t, "stun", { duration: m.stun, source: self }); setCooldown(w2, self, "sword", 0); },
      }),
    },
    { name: "recover", seconds: postOf(e, m.post), onStart: (w, self, a) => { if (a.data.hitPost) a.until = w.enemyClock + ticks(postOf(self, m.hitPost)); } },
  ]);
}

function spawnSword(world, e) {
  const m = e.moves.sword, h = world.hero;
  setCooldown(world, e, "sword", m.cooldown);
  const a0 = angleTo(e.x, e.y, h.x, h.y), d = Math.min(dist(e.x, e.y, h.x, h.y), m.range);
  const p = clampRoom(world, e.x + Math.cos(a0) * d, e.y + Math.sin(a0) * d, 0.5);
  e.dir = a0;
  startAction(world, e, "sword", [
    // 抬手聚霜（恍惚 1.5）；落點預警 1.5 秒，劍落下後 0.1 秒判定
    { name: "call", seconds: postOf(e, m.post), onStart: (w, self) => { emit(w, "enemy.summon", { entityId: self.id }); area(w, { source: self, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: m.delay + m.hitDelay, ...hitOf(w, self, m), style: "heavy", tags: { skill: "snowVikingSword", unblockable: true }, hitstop: 0.04 }); } },
  ]);
}

