// 暮星織者（風桅群島首領，規格 portable/BOSS_NYX.md、NYX_*.md、behavior/csharp/Mon_Sky_BossNyx.cs）：
//   兩個階段欄位——beforeChange：受傷當下（生命 < 2/3 → 1、< 1/3 → 2，一次大傷害可直接跳 2）就建立「轉相」；
//   phase（規格 _currentPhase）：轉相爆發後才 +1，觸發階段 hook（改各招充能／冷卻、星束與射線數量、強化弧紗）。沒有死亡攔截。
//   招式池（決策每 0.25 秒，照規格順序掃描）：pool 0（普通）吞星渦、布種星核、散落星雨、越身移星、星衝掃徑、弧紗橫掃；普攻星柱點名。
//   pool 1（困難／夢魘：world.encounter.scale.hardBoss）吞星渦、披星巡獵、散落星雨、連躍星扇、星躍放射、交織引星；普攻巡行星束（zone_sky_boss_hard.js）。
//   規格覆寫：散落星雨（≤starfallChance）、越身移星、連躍星扇、星衝掃徑不走「chance×dt」抽樣；其他照共用池規則。
// 假設與簡化見 docs/zones/sky.md（多邊形近似、轉相時取消未落下的攻擊、雙閃同一動作連放…）。

import { emit, ticks, moveEntity } from "../world.js";
import { angleTo, dist, clamp, circleHitsCircle, segmentHitsCircle } from "../geometry.js";
import { nextFloat, range as randRange } from "../rng.js";
import { spawnArea, cancelAreasFrom } from "../areas.js";
import { dealDamage, killEntity, addShield } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { hitHeroes } from "../heroes.js";
import { startCutscene, cameraCue } from "../cutscene.js";
import { startAction, ready, setCooldown, angleToHero, walkToward, inRange, enemyDamage, channelOf, enemySpeed, createEnemy } from "../enemies/common.js";
import { predictHero, predictionStrength } from "../enemies/ink_enemies.js";
import { DEG, easeOutQuad, center, kitInit, runTimers, later, setCharges, canCast, useCharge, resetCooldown, curve, clampRoom, validPoint, randomRoomPoint, insideCircle, placeAt, movePhase, hitOf, unionStrike } from "./zone_sky_kit.js";
import { HARD } from "./zone_sky_boss_hard.js";

const THINK = 0.25;
const hardPool = (world) => !!world.encounter?.scale?.hardBoss;

// ---------------------------------------------------------------- 初始化與階段

/** 每招的規格充能（startCharges −1＝開局滿）；之後由 phaseHook 改。 */
const BASE_CHARGES = {
  teleport: { max: 1, added: 1, key: "teleport" }, altTeleport: { max: 1, added: 1 }, swipe: { max: 3, added: 3, minDelay: true }, stellarDash: { max: 1, added: 1 },
  starfall: { max: 1, added: 1 }, createSeeds: { max: 1, added: 1 }, starBuff: { max: 0, added: 1 }, blackhole: { max: 1, added: 1 },
  lineAtk: { max: 2, added: 2, minDelay: true }, pullAtk: { max: 1, added: 1 },
};

function initNyx(world, e) {
  if (e.ai.kit) return;
  const ai = kitInit(world, e);
  ai.beforeChange = 0; ai.phase = 0; ai.altMax = 1;
  e.hover = true; // 浮空：靜止時也輪播影格
  ai.starfallChance = e.params.phases.starfallChance[0];
  ai.lineCount = e.moves.lineAtk.count; ai.laserCount = e.moves.laser.count;
  for (const [key, c] of Object.entries(BASE_CHARGES)) {
    const m = e.moves[key];
    setCharges(world, e, key, { max: c.max, added: c.added, cooldown: m.cooldown, minDelay: c.minDelay ? m.minDelay : 0 }, { startFull: true });
  }
  phaseHook(world, e, 0); // 規格 OnCreate → OnCurrentPhaseChanged(0,0)
}

/** 規格 OnCurrentPhaseChanged：改各招的充能／冷卻（越身移星、連躍星扇的冷卻每次呼叫都 ×2/3，會累乘）。 */
function phaseHook(world, e, v) {
  const ai = e.ai, cfg = ai.cfg;
  const set = (key, patch) => { Object.assign(cfg[key], patch); setCharges(world, e, key, cfg[key]); resetCooldown(world, e, key); };
  if (v >= 2) { ai.laserCount = e.moves.laser.count * 2; ai.lineCount = e.moves.lineAtk.count * 2; }
  set("starfall", { max: v >= 1 ? 1 : 0 });
  set("createSeeds", { max: v >= 1 ? 1 : 0 });
  set("starBuff", { max: v >= 1 ? 1 : 0 });
  set("teleport", { cooldown: v < 1 ? cfg.teleport.cooldown : cfg.teleport.cooldown * (2 / 3), max: v < 1 ? 1 : 2 });
  set("altTeleport", { cooldown: v < 1 ? cfg.altTeleport.cooldown : cfg.altTeleport.cooldown * (2 / 3), max: v < 1 ? 1 : 2 });
  if (v === 1) ai.altMax = 2;
  if (v === 2) ai.altMax = 3;
  set("swipe", { max: v < 1 ? 1 : 2, added: v < 2 ? 1 : 2 });
  set("stellarDash", { max: v < 2 ? 1 : 3, added: v < 2 ? 1 : 3 });
  set("blackhole", { max: v >= 2 ? 1 : 0 });
}

/** 受傷門檻（規格 EntityEventOnTakeDamage）：先判 1/3，否則 2/3。 */
function checkPhase(world, e) {
  const ai = e.ai, f = e.hp / e.maxHp, p = e.params.phases;
  if (ai.beforeChange < 2 && f < p.second) { ai.starfallChance = p.starfallChance[2]; ai.beforeChange = 2; phaseChange(world, e); return true; }
  if (ai.beforeChange < 1 && f < p.first) { ai.starfallChance = p.starfallChance[1]; ai.beforeChange = 1; phaseChange(world, e); return true; }
  return false;
}

/** 收掉進行中的狀態（披星巡獵、黑洞、隱身…）。 */
function cleanup(world, e) {
  const ai = e.ai;
  ai.timers = [];
  cancelAreasFrom(world, e.id);
  e.hidden = false; e.phasing = false;
  ai.hole = null; ai.starBuff = null;
}

/**
 * 轉相（Se_Mon_Sky_BossNyx_PhaseChange）：清掉其他怪、無敵；失衡 2.35 → 移到中心（1.4 秒，與準備 1.75 並行）→ 圓 r8 3×AP 擊退 3
 * → phase +1（hook）、護盾 20%／6 秒、重置星衝掃徑；暈眩共 5.85 秒（爆發後 1.75 只算暈眩）。
 * 本作：失衡期間播 1.5 秒鏡頭演出（落在失衡時間內，不改判定時序）；轉相時取消自己還沒落下的攻擊（規格 CancelOngoingChannels 的延伸，假設）。
 */
function phaseChange(world, e) {
  const m = e.moves.phaseChange;
  for (const x of world.entities) if (x.alive && x.type === "enemy" && !x.boss) killEntity(world, x, null); // killOtherMonsters
  cleanup(world, e);
  e.action = null;
  e.ai.inPhaseChange = true;
  e.invulnUntil = world.tick + ticks(m.stagger + m.prepare); // 無敵到爆發（狀態銷毀即解除）
  emit(world, "boss.ultimate", { entityId: e.id, kind: "nyxPhase" });
  startCutscene(world, { id: "duskweaver.phase", seconds: 1.5, shots: [{ t: 0, focus: { entityId: e.id }, zoom: 1.45, ease: 0.35 }, { t: 1.05, focus: "hero", zoom: 1, ease: 0.4 }] });
  const c = center(world);
  // 轉相標成不可阻擋（假設，同靛痕庭：轉相不是可打斷的施放；被暈掉的話 inPhaseChange 永遠不會解除）
  startAction(world, e, "phaseChange", [
    { name: "stagger", seconds: m.stagger },
    {
      name: "charge", seconds: m.prepare,
      onStart: (w, self, a) => {
        a.data.sx = self.x; a.data.sy = self.y; self.phasing = true;
        spawnArea(w, { source: self, shape: { kind: "circle", x: self.x, y: self.y, r: m.radius }, delay: m.prepare, ...hitOf(self, m), style: "ink", tags: { skill: "nyxPhase" }, knockback: { dist: m.knockback, time: m.kbTime }, hitstop: 0.12, follow: true,
          onResolve: (w2) => { emit(w2, "boss.land", { x: self.x, y: self.y }); cameraCue(w2, { focus: { entityId: self.id }, zoom: 1.2, seconds: 0.7 }); } });
        emit(w, "boss.charge", { entityId: self.id, seconds: m.prepare });
      },
      onTick: (w, self, a) => { const k = easeOutQuad(Math.min(1, a.t / m.displace)); self.x = a.data.sx + (c.x - a.data.sx) * k; self.y = a.data.sy + (c.y - a.data.sy) * k; self.dir = Math.PI / 2; },
      onEnd: (w, self) => {
        self.phasing = false; placeAt(w, self, c.x, c.y);
        self.ai.phase++;
        phaseHook(w, self, self.ai.phase);
        addShield(w, self, self.maxHp * m.shieldRatio, m.shieldTime);
        emit(w, "shield", { x: self.x, y: self.y });
        resetCooldown(w, self, "stellarDash");
        self.ai.inPhaseChange = false;
      },
    },
    { name: "recover", seconds: m.after },
  ], { unstoppable: true });
}

// ---------------------------------------------------------------- AI

export const skyNyx = {
  preUpdate(world, e) {
    initNyx(world, e);
    runTimers(world, e);
    if (e.ai.hole) holeTick(world, e);
    checkPhase(world, e);
    return false;
  },
  think(world, e) {
    const ai = e.ai;
    if (ai.inPhaseChange) return true;
    if (ai.beforeChange === 2 && canCast(world, e, "blackhole")) { MOVES.blackhole(world, e); return true; }
    const pool = hardPool(world) ? e.params.pools.hard : e.params.pools.normal;
    for (const [name, chance] of pool) if (scan(world, e, name, chance)) return true;
    return false;
  },
  act(world, e, dt) {
    const ai = e.ai, h = world.hero;
    // 規格 AIUpdate：等著放披星巡獵／吞星渦時站著不追
    if ((ai.beforeChange === 1 && hardPool(world) && canCast(world, e, "starBuff")) || (ai.beforeChange === 2 && canCast(world, e, "blackhole"))) { e.dir = angleToHero(world, e); return; }
    const basic = hardPool(world) ? e.params.pools.basic.hard : e.params.pools.basic.normal;
    const m = e.moves[basic];
    if (inRange(world, e, m.range) && ready(world, e, basic)) { (basic === "laser" ? HARD.laser : MOVES.pillar)(world, e); return; }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 1.5);
  },
};

/** 掃描池中一項；放了招就回傳 true。 */
function scan(world, e, name, chance) {
  const ai = e.ai, h = world.hero, m = e.moves;
  switch (name) {
    case "starfall":
      if (canCast(world, e, "starfall") && nextFloat(world.rng) <= ai.starfallChance) { MOVES.starfall(world, e); return true; }
      return false;
    case "teleport":
      if (canCast(world, e, "teleport")) {
        const special = world.encounter?.scale?.specialSkill ?? 0.25;
        if (!(nextFloat(world.rng) <= m.teleport.doubleChance * special) || ai.phase < 1) {
          MOVES.teleport(world, e);
          if (nextFloat(world.rng) <= m.teleport.swipeResetChance) resetCooldown(world, e, "swipe");
          return true;
        }
        MOVES.teleport(world, e, { double: true }); // 規格：施放、重置冷卻、再施放（之後回傳 false；本作兩次寫成同一動作，回傳 true）
        return true;
      }
      if (dist(e.x, e.y, h.x, h.y) >= m.teleport.forceDistance) { resetCooldown(world, e, "teleport"); MOVES.teleport(world, e); return true; }
      return false;
    case "altTeleport":
      if (canCast(world, e, "altTeleport")) { HARD.altTeleport(world, e); return true; }
      if (dist(e.x, e.y, h.x, h.y) >= m.teleport.forceDistance) { resetCooldown(world, e, "altTeleport"); if (canCast(world, e, "teleport")) { MOVES.teleport(world, e); return true; } } // 規格：重置的是連躍，派送的是普通越身
      return false;
    case "stellarDash": {
      const s = m.stellarDash;
      if (!canCast(world, e, "stellarDash") || !inRange(world, e, s.range)) return false;
      const a = angleTo(e.x, e.y, h.x, h.y), d = Math.min(dist(e.x, e.y, h.x, h.y), s.range);
      const point = { x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d };
      if (d > s.minDistance) { MOVES.stellarDash(world, e, point); return true; }
      const p = validPoint(world, e.x + Math.cos(a) * s.minDistance, e.y + Math.sin(a) * s.minDistance);
      if (dist(e.x, e.y, p.x, p.y) > s.minDistance - 2) { MOVES.stellarDash(world, e, p); return true; }
      return false;
    }
    default: {
      // 共用池規則：抽樣 > chance×dt 就略過 → 可施放 → 有射程的招檢查射程
      if (nextFloat(world.rng) > chance * THINK) return false;
      if (!canCast(world, e, name)) return false;
      if (m[name]?.range && !inRange(world, e, m[name].range)) return false;
      (MOVES[name] ?? HARD[name])(world, e);
      return true;
    }
  }
}

// ---------------------------------------------------------------- pool 0 招式

const MOVES = {
  /** 星柱點名（普攻）：預測 0.6 秒後的位置立柱；預警 0.6 → 10 輪、每 0.2 秒：首次碰到 1.3×AP、之後每輪 0.4×AP。 */
  pillar(world, e) {
    const m = e.moves.pillar;
    setCooldown(world, e, "pillar", m.cooldown);
    const p = clampRoom(world, ...Object.values(predictHero(world, m.delay, predictionStrength(world))));
    e.dir = angleTo(e.x, e.y, p.x, p.y);
    startAction(world, e, "pillar", [
      { name: "windup", seconds: m.delay, onStart: (w, self) => makePillar(w, self, p) },
      { name: "recover", seconds: Math.max(0.1, m.post - m.delay) }, // 外層收招 1.25 與內層頻道 0.6 並行
    ]);
  },

  /** 越身移星：施放 0.75 → 瞬移到英雄另一側 4 格（隱身 0.05 秒）、面向英雄。double：連放兩次（階段 ≥1 的雙閃）。 */
  teleport(world, e, { double = false } = {}) {
    const m = e.moves.teleport;
    useCharge(world, e, "teleport");
    const blink = () => ({
      name: "blink", seconds: m.travel,
      onStart: (w, self) => {
        const h = w.hero, a = angleTo(self.x, self.y, h.x, h.y);
        const dest = validPoint(w, h.x + Math.cos(a) * m.away, h.y + Math.sin(a) * m.away);
        emit(w, "enemy.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: dest.x, toY: dest.y, style: "ink" });
        self.hidden = true;
        placeAt(w, self, dest.x, dest.y);
        self.dir = angleTo(self.x, self.y, h.x, h.y);
      },
      onEnd: (w, self) => { self.hidden = false; emit(w, "rmm.stardust", { x: self.x, y: self.y }); },
    });
    const phases = [{ name: "charge", seconds: m.channel }, blink()];
    if (double) { resetCooldown(world, e, "teleport"); useCharge(world, e, "teleport"); phases.push({ name: "charge", seconds: m.channel }, blink()); }
    phases.push({ name: "recover", seconds: m.post });
    startAction(world, e, "teleport", phases);
  },

  /** 弧紗橫掃：施放 0.7 → 0.1 秒後判定。普通：前方大弧（r4.9、半角 108°）＋前方長條；強化（階段 ≥1）：前半圓＋十字四條長條。 */
  swipe(world, e) {
    const m = e.moves.swipe;
    useCharge(world, e, "swipe");
    const dir = angleToHero(world, e);
    e.dir = dir;
    const improved = e.ai.phase >= 1;
    const windup = channelOf(e, m.channel);
    const lane = (d) => ({ kind: "rect", x: e.x, y: e.y, dir: d, offset: m.laneLength / 2, length: m.laneLength, width: m.laneWidth });
    const shapes = improved
      ? [{ kind: "arc", x: e.x, y: e.y, r: m.coreRadius, dir, halfArc: 90 * DEG }, lane(dir), lane(dir + Math.PI / 2), lane(dir - Math.PI / 2), lane(dir + Math.PI)]
      : [{ kind: "arc", x: e.x, y: e.y, r: m.coreRadius, dir, halfArc: 108 * DEG }, lane(dir)];
    startAction(world, e, "swipe", [
      { name: "windup", seconds: windup + m.delay, onStart: (w, self) => unionStrike(w, self, { shapes, delay: windup + m.delay, ...hitOf(self, m), style: "ink", tags: { skill: "nyxSwipe" }, knockback: m.knockback, kbTime: m.kbTime, hitstop: 0.06 }) },
      { name: "recover", seconds: m.post },
    ]);
  },

  /** 星衝掃徑：施放 0.6（預警路線）→ 以速度 25 衝到點（EaseOutQuad），路上 r1 每目標一次 0.9×AP＋緩速 50%；結束重置弧紗橫掃。 */
  stellarDash(world, e, point) {
    const m = e.moves.stellarDash;
    useCharge(world, e, "stellarDash");
    const dest = validPoint(world, point.x, point.y);
    const len = dist(e.x, e.y, dest.x, dest.y), dir = angleTo(e.x, e.y, dest.x, dest.y);
    const dur = Math.max(0.1, len / m.speed);
    const windup = channelOf(e, m.channel);
    e.dir = dir;
    startAction(world, e, "stellarDash", [
      { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, visualOnly: true, style: "ink", delay: windup + dur, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: len / 2, length: len + 1, width: m.radius * 2 } }) },
      movePhase("dash", dur, () => dest, {
        onStart: (w, self, a) => { a.data.lx = self.x; a.data.ly = self.y; a.data.hitIds = []; emit(w, "windTrail", { x: self.x, y: self.y, dir, length: len }); }, // hitIds＝撞過的英雄（每位一次）
        onTick: (w, self, a) => {
          for (const h of hitHeroes(w)) { // 衝刺路線上的每一位英雄
            if (a.data.hitIds.includes(h.id) || !h.alive || !segmentHitsCircle(a.data.lx, a.data.ly, self.x, self.y, h.x, h.y, h.r + m.radius)) continue;
            a.data.hitIds.push(h.id);
            dealDamage(w, { source: self, target: h, base: enemyDamage(self, m.coef, m.stat), type: "magic", tags: { skill: "nyxDash" }, dir, hitstop: 0.04 });
            applyStatus(w, h, "slow", { duration: m.slowTime, amount: m.slow, source: self }); // 規格：零傷也照樣緩速（遞減緩速，本作固定）
          }
          a.data.lx = self.x; a.data.ly = self.y;
        },
      }),
      { name: "recover", seconds: 0.15, onStart: (w, self) => resetCooldown(w, self, "swipe") },
    ]);
  },

  /** 散落星雨：3 波 × 15 顆、每 0.066 秒一顆；每波第 1 顆落在英雄 4.5 內、中間落在房間隨機點 1.5 內、最後 1 顆落在預測位置 4.5 內；1 秒後圓 r2.35 0.8×AP 光。 */
  starfall(world, e, { waves, count, cast = true } = {}) {
    const m = e.moves.starfall;
    waves = waves ?? m.waves; count = count ?? m.count;
    if (cast) {
      useCharge(world, e, "starfall");
      startAction(world, e, "starfall", [{ name: "charge", seconds: 0.4 }, { name: "recover", seconds: Math.max(0.1, m.post - 0.4) }]); // 施放 0、收招 1.5（前 0.4 秒舉手姿勢）
    }
    let k = 0;
    for (let wv = 0; wv < waves; wv++) {
      for (let j = 0; j < count; j++) {
        later(e, k * m.interval, (w) => {
          const h = w.hero;
          let p;
          if (j < 1 && h.alive) { const o = insideCircle(w, m.heroSpread); p = { x: h.x + o.x, y: h.y + o.y }; }
          else if (j < count - 1 || !h.alive) { const r = randomRoomPoint(w), o = insideCircle(w, m.nodeSpread); p = { x: r.x + o.x, y: r.y + o.y }; }
          else { const q = predictHero(w, m.predictDelay, randRange(w.rng, 0.7, 1)), o = insideCircle(w, m.heroSpread); p = { x: q.x + o.x, y: q.y + o.y }; }
          p = clampRoom(w, p.x, p.y, 0.5);
          spawnArea(w, { source: e, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: m.delay, ...hitOf(e, m), style: "holy", tags: { skill: "nyxStar" }, hitstop: 0.02, onResolve: (w2) => emit(w2, "rmm.starfall", { x: p.x, y: p.y, r: m.radius }) });
        }, { bound: false });
        k++;
      }
    }
  },

  /** 布種星核：3 顆墜星核心（起角隨機、每顆 +120°、距離 6、間隔 0.3）；生成的核心會在 6 秒後自毀。 */
  createSeeds(world, e) {
    const m = e.moves.createSeeds;
    useCharge(world, e, "createSeeds");
    let angle = nextFloat(world.rng) * 360;
    for (let i = 0; i < m.count; i++) {
      later(e, i * m.interval, (w) => {
        angle += 360 / 3; // 規格：分母固定序列化 3
        const p = clampRoom(w, e.x + Math.cos(angle * DEG) * m.distance, e.y + Math.sin(angle * DEG) * m.distance);
        const s = createEnemy(w, "enemy.starseed", p.x, p.y, { scale: w.encounter?.scale ?? { hp: 1, damage: 1 }, mirage: false });
        s.ai.canSelfDestruct = true;
        s.summonerId = e.id;
        s.dir = nextFloat(w.rng) * Math.PI * 2;
        emit(w, "enemy.summon", { entityId: e.id });
        emit(w, "rmm.starfall", { x: p.x, y: p.y, r: 1 });
      });
    }
    startAction(world, e, "createSeeds", [{ name: "charge", seconds: m.interval * m.count }, { name: "recover", seconds: 1 }]); // 規格頻道 0.3×數量＋1
  },

  /** 吞星渦（階段 2）：1 秒移到中心 → 7 秒黑洞（隱身；吸引、3.5 格內每 0.1 秒百分比傷害；0、7/3、14/3 秒各 30 顆星雨）→ 4 格爆炸最大生命 55% → 2 秒。 */
  blackhole(world, e) {
    const m = e.moves.blackhole;
    useCharge(world, e, "blackhole");
    const c = center(world);
    emit(world, "boss.ultimate", { entityId: e.id, kind: "nyxBlackhole" });
    startAction(world, e, "blackhole", [
      movePhase("charge", m.displace, () => c, { cross: true, onStart: (w, self) => cameraCue(w, { focus: { x: c.x, y: c.y }, zoom: 0.9, seconds: 1.6 }) }),
      {
        name: "hole", seconds: m.duration,
        onStart: (w, self) => {
          self.hidden = true;
          self.ai.hole = { start: w.enemyClock, lastTick: -Infinity };
          emit(w, "ink.zone", { x: self.x, y: self.y, r: m.tickRadius, seconds: m.duration, style: "hole", sourceId: self.id });
          spawnArea(w, { source: self, visualOnly: true, lasting: true, style: "ink", delay: m.duration, shape: { kind: "circle", x: self.x, y: self.y, r: m.tickRadius } }); // lasting：7 秒的持續範圍（不填滿、不閃白；稽核 B7）
          const h = w.hero;
          spawnArea(w, { source: self, shape: { kind: "circle", x: self.x, y: self.y, r: m.explodeRadius }, delay: m.duration, damage: h.maxHp * m.explodeRatio, type: "magic", style: "boss", tags: { skill: "nyxHoleBurst" }, hitstop: 0.12,
            onResolve: (w2) => { emit(w2, "boss.land", { x: self.x, y: self.y }); cameraCue(w2, { focus: { entityId: self.id }, zoom: 1.2, seconds: 0.6 }); } });
          for (let i = 0; i < m.starfalls; i++) later(self, (i * m.duration) / m.starfalls, (w2) => MOVES.starfall(w2, self, { waves: 1, count: m.starfallCount, cast: false }));
        },
        onEnd: (w, self) => { self.hidden = false; self.ai.hole = null; },
        onInterrupt: (w, self) => { self.hidden = false; self.ai.hole = null; }, // 被打斷也要停止吸引（不然 holeTick 會一直拉）
      },
      { name: "recover", seconds: m.after },
    ]);
  },
};

/** 黑洞每 tick：把英雄往中心拉（距離曲線 × 生命曲線，不可阻擋者不受影響），每 0.1 秒 3.5 格內扣最大生命 7.5%×曲線。 */
function holeTick(world, e) {
  const m = e.moves.blackhole, hole = e.ai.hole;
  const heroes = hitHeroes(world).filter((h) => h.alive); // 黑洞吸、傷每一位英雄（不是只有首領瞄準的那位）
  if (!heroes.length) return;
  const u = clamp((world.enemyClock - hole.start) / ticks(m.duration), 0, 1);
  for (const h of heroes) {
    const d = dist(e.x, e.y, h.x, h.y);
    if (!h.unstoppable && !h.knock && d > 0.05) {
      const q = clamp((d - m.distanceBounds[0]) / (m.distanceBounds[1] - m.distanceBounds[0]), 0, 1);
      const pull = curve(m.pullByDist, q) * curve(m.pullOverLife, u) / 60;
      const step = Math.min(pull, d); // 本作：不越過中心（規格沒有截斷）
      const a = angleTo(h.x, h.y, e.x, e.y);
      moveEntity(world, h, Math.cos(a) * step, Math.sin(a) * step);
    }
  }
  // 持續傷害一直跳到結束（規格；原本最後 0.35 秒不跳是為了避開英雄的受擊無敵，2026-12-03 拿掉受擊無敵後還原）
  if (world.enemyClock - hole.lastTick > ticks(m.tick) && world.enemyClock - hole.start < ticks(m.duration)) {
    hole.lastTick = world.enemyClock;
    for (const h of heroes) {
      if (circleHitsCircle(e.x, e.y, m.tickRadius, h.x, h.y, h.r)) {
        dealDamage(world, { source: e, target: h, base: h.maxHp * m.tickRatio * curve(m.tickCurve, u), type: "magic", tags: { skill: "nyxHole", dot: true }, origin: { x: e.x, y: e.y } });
      }
    }
  }
}

/** 星柱：地面先出預警，0.6 秒後升起，每 0.2 秒判定一次（每輪重新畫一圈預警，看得出還在燒）。 */
function makePillar(world, e, p) {
  const m = e.moves.pillar;
  spawnArea(world, { source: e, visualOnly: true, style: "ink", delay: m.delay, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius } });
  const touched = []; // 規格：每柱的 hitEnts（碰過的英雄 id）——每位英雄第一次碰到 1.3、之後 0.4（離開再進也不重置）
  for (let i = 0; i < m.ticks; i++) {
    later(e, m.delay + i * m.tick, (w) => {
      if (i === 0) emit(w, "rmm.starfall", { x: p.x, y: p.y, r: m.radius });
      if (i < m.ticks - 1) spawnArea(w, { source: e, visualOnly: true, style: "ink", delay: m.tick, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius } });
      else emit(w, "rmm.stardust", { x: p.x, y: p.y });
      for (const h of hitHeroes(w)) { // 星柱裡的每一位英雄
        if (!h.alive || !circleHitsCircle(p.x, p.y, m.radius, h.x, h.y, h.r)) continue;
        const coef = touched.includes(h.id) ? m.tickCoef : m.firstCoef;
        if (!touched.includes(h.id)) touched.push(h.id);
        dealDamage(w, { source: e, target: h, base: enemyDamage(e, coef, m.stat), type: "magic", tags: { skill: "nyxPillar" }, origin: p, hitstop: coef > 1 ? 0.04 : 0 });
      }
    }, { bound: false });
  }
}

export { MOVES as NYX_MOVES };
