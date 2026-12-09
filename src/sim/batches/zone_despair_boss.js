// 裂冠地龍（寂鐘原首領，規格 portable/BOSS_AZURAK.md＋AZURAK_*.md）的 AI：移速 0、永久不可阻擋，只靠翻滾與鑽地移動。
// 決策每 0.25 秒：依選定的招式池原序掃描，每項「擲骰 ≤ 機率×0.25、就緒、在 AI 射程、生命比例嚴格在 (下限, 上限)」第一個通過就放；
//   都沒有就用普攻（池 0：三條地震鏈；池 1：螺旋普攻）。普通難度用 pool 0，困難／夢魘用 pool 1（world.encounter.scale.hardBoss，同靛痕庭的簡化）。
//   pool 0：翻滾、召喚穿行獸、防守踐踏與砲擊、全場環弧踐踏、定點踐踏（本檔）
//   pool 1：翻滾、生成孵化器、雙重踐踏蓄爆、咆哮安全區、環爆投射物（zone_despair_boss_hard.js）
// 場地中心＝房間中心（首領房 52×46）；出場後先鑽地移到中心（規格 Hide 的出土流程，本作設計）。
// 呼叫者：src/sim/batches/zone_despair.js（enemyAi 表）。

import { passesThrough } from "../uncollidable.js";
import { emit, ticks, moveEntity, schedule, DT, solidRects } from "../world.js";
import { angleTo, dist, circleHitsCircle, turnToward, circleRectPush } from "../geometry.js";
import { nextFloat, range as randRange, int } from "../rng.js";
import { spawnArea, cancelArea } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage, addShield, killEntity } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { hitHeroes } from "../heroes.js";
import { startAction, ready, setCooldown, angleToHero, inRange, channelOf, enemyDamage } from "../enemies/common.js";
import { predictHero } from "../enemies/ink_enemies.js";
import {
  DEG, easeInQuad, linear, dmgOf, inRoom, warnShape, frontRect, frontCircle, hitsArcDonut, arcDonutTelegraph, screenAngle, rayToRoomEdge,
  arenaCenter, isHard, specialSkill, flatSphere, insideCircle, spawnMinion,
} from "./zone_despair_kit.js";
import { AZURAK_HARD } from "./zone_despair_boss_hard.js";
import { cameraCue } from "../cutscene.js"; // 推鏡（鏡頭離開英雄時給英雄無敵）

const THINK = 0.25;
const LOCK = 99999; // 規格 lockCooldownUntilKilled：實例存活時冷卻不開始（結束時才設真正的冷卻）
// ================================================================ 主 AI
export const despairAzurak = {
  preUpdate(world, e) {
    const ai = e.ai;
    if (!ai.init) {
      ai.init = true;
      e.hover = true; // 待機時多首輪播探動
      const c = arenaCenter(world);
      if (dist(e.x, e.y, c.x, c.y) > 1) { burrowTo(world, e, c.x, c.y, "burrow", 0); return true; }
    }
    // 生成孵化器：兩座都倒了才開始冷卻（規格 WaitForCondition Count ≤ 0）
    if (ai.spawnersPending && ai.spawners.length >= ai.spawnersExpected && ai.spawners.every((s) => !s.alive)) {
      ai.spawnersPending = false;
      setCooldown(world, e, "spawnMonsters", e.moves.spawnMonsters.cooldown);
    }
    if (!e.action) {
      if (e.hidden) e.hidden = false;
      e.phasing = false; e.jumpHeight = 0;
      if (world.hero.alive) e.dir = turnToward(e.dir, angleToHero(world, e), 2.2 * DT); // 緩轉向（規格 rotationSmoothTime）
    }
    return false;
  },
  think(world, e) {
    const pool = e.params.pools[isHard(world) ? 1 : 0];
    const f = e.hp / e.maxHp;
    for (const name of pool) {
      const m = e.moves[name];
      if (nextFloat(world.rng) > m.chance * THINK) continue; // 規格：大於 chance×dt 才拒絕（等號通過）
      if (!ready(world, e, name)) continue;
      if (m.range && !inRange(world, e, m.range)) continue;
      if (m.hp && !(f > m.hp[0] && f < m.hp[1])) continue; // 生命條件：嚴格在上下限之間
      MOVES[name](world, e);
      return true;
    }
    return false;
  },
  act(world, e) {
    const basic = e.params.basics[isHard(world) ? 1 : 0];
    if (ready(world, e, basic)) MOVES[basic](world, e);
  },
};

/** 鑽地 → 移到 (x, y) → 出土（規格 Se_Mon_Despair_BossAzurak_Hide：burrow 1 秒、1.1 秒後傳送、出土 1 秒）。 */
function burrowTo(world, e, x, y, name, post) {
  const m = e.moves.roll;
  startAction(world, e, name, burrowPhases(m, x, y, post));
}
export function burrowPhases(m, x, y, post = 0) {
  return [
    {
      name: "burrow", seconds: m.burrow,
      onStart: (w, self) => { self.invulnUntil = w.tick + ticks(m.burrow + 0.2); emit(w, "boss.jump", { entityId: self.id }); emit(w, "enemy.land", { x: self.x, y: self.y }); }, // 本作簡化：鑽地中無敵（看不到也打不到）
      onTick: (w, self, a) => { if (a.t > m.burrow * 0.45) self.hidden = true; },
    },
    {
      name: "rise", seconds: m.emerge,
      onStart: (w, self) => {
        self.x = x; self.y = y; self.hidden = false;
        self.dir = Math.PI / 2; // 規格：轉向鏡頭（entityCamAngle＋180＝朝畫面下方）
        emit(w, "boss.land", { x, y });
      },
    },
    ...(post > 0 ? [{ name: "recover", seconds: post }] : []),
  ];
}

// ================================================================ pool 0 招式
const POOL0 = {
  /** 普攻：前方圓 r3.5 ＋ 三條地震鏈（每段 0.275 秒、沿起手方向直線前進 3 格；使用者指示不追蹤）。 */
  atk(world, e) {
    const m = e.moves.atk;
    setCooldown(world, e, "atk", m.cooldown / e.attackSpeed);
    const dir = angleToHero(world, e);
    e.dir = dir;
    const windup = channelOf(e, m.channel);
    const c = frontCircle(e.x, e.y, dir, m.offset, m.radius);
    startAction(world, e, "atk", [
      {
        name: "windup", seconds: windup,
        onStart: (w, self) => {
          spawnArea(w, { source: self, shape: c, delay: windup + m.delay, ...dmgOf(self, m.coef, m.stat), style: "boss", tags: { skill: "azurakStomp" }, knockup: m.knockup, knockback: { ...m.knockback, dir }, hitstop: 0.06 });
          for (const ang of m.chainAngles) warnShape(w, self, frontRect(c.x, c.y, dir + ang * DEG, (m.chainCount * m.chainGap) / 2, m.chainCount * m.chainGap, m.subRadius * 2), windup + 0.4, "aim");
        },
        onEnd: (w, self) => { for (const ang of m.chainAngles) quakeChain(w, self, c.x, c.y, dir + ang * DEG, m); },
      },
      { name: "recover", seconds: m.post },
    ]);
  },

  /** 召喚穿行獸：通道後半徑 20 內全體暈眩 1.7 秒（迴避無敵中躲得掉，本作設計），之後兩波各 3 隻。 */
  summonDisplacers(world, e) {
    const m = e.moves.summonDisplacers;
    setCooldown(world, e, "summonDisplacers", m.cooldown);
    const windup = channelOf(e, m.channel);
    startAction(world, e, "summonDisplacers", [
      { name: "call", seconds: windup, onStart: (w, self) => { emit(w, "boss.charge", { entityId: self.id, seconds: windup + m.stunDelay }); warnShape(w, self, { kind: "circle", x: self.x, y: self.y, r: m.stunRadius }, windup + m.stunDelay, "boss"); } },
      {
        name: "stun", seconds: m.stunDelay,
        onEnd: (w, self) => {
          emit(w, "boss.land", { x: self.x, y: self.y });
          for (const t of w.entities) {
            if (!t.alive || t === self || !(t.type === "hero" || t.type === "enemy") || !circleHitsCircle(self.x, self.y, m.stunRadius, t.x, t.y, t.r)) continue;
            if (t.type === "hero" && passesThrough(w, t)) continue;
            applyStatus(w, t, "stun", { duration: m.stun, source: self }); // 不可阻擋的單位由共用規則免疫
          }
          // 1.4 秒後兩波生成（生成器綁首領死亡；已生成的不綁）
          let t0 = m.spawnDelay;
          for (let wave = 0; wave < m.waves; wave++) {
            for (let i = 0; i < m.count; i++) {
              const at = t0;
              schedule(w, at, (w2) => {
                if (!self.alive || !w2.hero.alive) return;
                const h = w2.hero, o = flatSphere(w2);
                const d = spawnMinion(w2, self, m.summon, h.x + o.x * m.offset, h.y + o.y * m.offset, 0.8);
                d.dir = nextFloat(w2.rng) * Math.PI * 2;
                emit(w2, "enemy.summon", { entityId: d.id });
              });
              t0 += randRange(w.rng, m.gap[0], m.gap[1]);
            }
            if (wave === 0) t0 += m.waveGap;
          }
        },
      },
      { name: "recover", seconds: m.post },
    ]);
  },

  /** 防守踐踏與砲擊：4 輪（護盾 → 準備 → 踐踏 → 正面格擋＋連續砲擊 → 休息）。 */
  stompBlock(world, e) {
    const m = e.moves.stompBlock;
    setCooldown(world, e, "stompBlock", m.cooldown);
    const phases = [{ name: "call", seconds: m.channel, onStart: (w) => emit(w, "boss.ultimate", { kind: "despairBlock" }) }];
    for (let wave = 0; wave < m.waves; wave++) {
      phases.push({
        name: "windup", seconds: m.prepare,
        onStart: (w, self) => {
          addShield(w, self, self.maxHp * m.shieldRatio, m.waveDuration); // 盾計時在準備前就開始
          self.dir = angleToHero(w, self);
          spawnArea(w, { source: self, shape: frontCircle(self.x, self.y, self.dir, m.stompOffset, m.stompRadius), delay: m.prepare, ...dmgOf(self, m.stompCoef, m.stompStat), style: "boss", tags: { skill: "azurakGuardStomp", unblockable: true }, knockup: m.stompKnockup, hitstop: 0.06 });
        },
      });
      phases.push({
        name: "block", seconds: m.waveDuration,
        onStart: (w, self, a) => {
          a.data.nextShot = w.enemyClock;
          // 正面 ±90°（等號也擋）免疫：combat.js 的 guard 依傷害來源位置判定
          self.guard = { until: w.tick + ticks(m.waveDuration), dir: self.dir, halfArc: (m.blockHalfArcDeg * DEG) + 1e-6, lastFx: -999,
            onBlock: (w2, t, hit) => { const g = t.guard; if (w2.tick - g.lastFx > ticks(0.1)) { g.lastFx = w2.tick; const o = hit.origin ?? hit.source ?? t; emit(w2, "block", { x: t.x, y: t.y, dir: angleTo(t.x, t.y, o.x, o.y) }); } } };
        },
        onTick: (w, self, a) => {
          if (w.hero.alive) self.dir = turnToward(self.dir, angleToHero(w, self), 1.2 * DT); // 格擋中慢慢轉向（繞到背後就打得到）
          if (self.guard) { self.guard.dir = self.dir; self.guard.until = w.tick + 2; } // 格擋跟著階段（敵方時鐘）走，不會提早失效
          if (w.enemyClock > a.data.nextShot) { a.data.nextShot = w.enemyClock + ticks(randRange(w.rng, m.shootInterval[0], m.shootInterval[1])); guardShell(w, self, m); }
        },
        onEnd: (w, self) => { self.guard = null; },
      });
      phases.push({ name: "rest", seconds: m.rest, onStart: (w, self) => { self.guard = null; } });
    }
    phases.push({ name: "recover", seconds: m.post });
    startAction(world, e, "stompBlock", phases);
  },

  /** 全場環弧踐踏：4–7 波，每波一種圖案（不重複上一波），預警 1.2 秒後合併命中（含場上怪物）。 */
  stompGlobal(world, e) {
    const m = e.moves.stompGlobal;
    setCooldown(world, e, "stompGlobal", LOCK);
    const waves = m.waveCount + (int(world.rng, m.waveCountMagnitude * 2) - m.waveCountMagnitude); // 整數 Range(−2, 2) → −2…1
    let prev = 0;
    const windup = channelOf(e, m.channel);
    const phases = [{ name: "call", seconds: windup, onStart: (w, self) => { emit(w, "boss.ultimate", { kind: "despairGlobal" }); emit(w, "boss.charge", { entityId: self.id, seconds: windup }); cameraCue(w, { focus: { x: self.x, y: self.y }, zoom: 0.86, seconds: 2.4 }); } }];
    for (let i = 0; i < waves; i++) {
      let idx;
      do { idx = int(world.rng, m.patterns.length); } while (idx === prev); // 第一波也排除圖案 0（waveIndex 初值 0）
      prev = idx;
      const pats = m.patterns[idx];
      phases.push({
        name: "windup", seconds: m.telegraph,
        onStart: (w, self) => {
          self.dir = Math.PI / 2; // 轉向鏡頭
          for (const [base, arc, inner, outer] of pats) arcDonutTelegraph(w, self, self.x, self.y, inner, outer, screenAngle(base), arc, m.telegraph, "boss");
        },
        onEnd: (w, self) => globalStompHit(w, self, m, pats),
      });
      phases.push({ name: "rest", seconds: m.perWavePost });
    }
    phases.push({ name: "recover", seconds: m.postDelay, onEnd: (w, self) => setCooldown(w, self, "stompGlobal", m.cooldown) });
    startAction(world, e, "stompGlobal", phases);
  },

  /** 定點踐踏：你所在點的大圓（r6.5），通道後 1 秒命中。 */
  stompTarget(world, e) {
    const m = e.moves.stompTarget, h = world.hero;
    setCooldown(world, e, "stompTarget", m.cooldown);
    const dir = angleToHero(world, e);
    e.dir = dir;
    const p = inRoom(world, h.x, h.y, 0.5);
    const windup = channelOf(e, m.channel);
    startAction(world, e, "stompTarget", [
      { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: windup + m.delay, ...dmgOf(self, m.coef, m.stat), style: "boss", tags: { skill: "azurakTargetStomp", unblockable: true }, knockup: m.knockup, knockback: { ...m.knockback, dir }, hitstop: 0.08, onResolve: (w2) => emit(w2, "boss.land", { x: p.x, y: p.y }) }) },
      { name: "recover", seconds: m.post },
    ]);
  },

  /** 翻滾（兩池共用）：立柱 → 起身 → 一趟趟穿越全場，直到自己的 5 根柱全倒 → 鑽地回中央。 */
  roll(world, e) { rollMove(world, e); },
};

/**
 * 地震鏈：每段先等 0.275 秒，沿施放當下決定的方向前進 3 格，圓 r1.65（延遲 0.05）。綁首領死亡。
 * 使用者指示（2026-11-30，偏離規格）：「裂地震鏈不要追蹤玩家位置」——規格每段朝最近英雄最多轉 20°（資料 chainTurnDeg 保留未用），
 * 本作整條鏈照起手的方向直線前進，落點和通道中畫的三條瞄準線一致。
 */
function quakeChain(world, e, x, y, ang, m) {
  const cur = { x, y, ang };
  const step = (k) => (w) => {
    if (!e.alive) return;
    cur.x += Math.cos(cur.ang) * m.chainGap; cur.y += Math.sin(cur.ang) * m.chainGap;
    spawnArea(w, { source: e, shape: { kind: "circle", x: cur.x, y: cur.y, r: m.subRadius }, delay: m.subDelay, ...dmgOf(e, m.subCoef, m.stat), style: "boss", tags: { skill: "azurakQuake" }, knockup: m.subKnockup, knockback: { ...m.subKnockback, dir: cur.ang }, hitstop: 0.02 });
    emit(w, "enemy.land", { x: cur.x, y: cur.y });
    if (k < m.chainCount) schedule(w, m.chainInterval, step(k + 1));
  };
  schedule(world, m.chainInterval, step(1));
}

/** 格擋中的砲擊：目標型（23 格內有你）＝預測落點＋隨機 ≤4，否則 3–23 格隨機點；距首領 < 3 推到 3。 */
function guardShell(world, e, m) {
  const ic = insideCircle(world), rr = randRange(world.rng, m.shootRange[0], m.shootRange[1]);
  let x = e.x + ic.x * rr, y = e.y + ic.y * rr;
  const landT = randRange(world.rng, m.landTime[0], m.landTime[1]);
  const h = world.hero;
  if (nextFloat(world.rng) < m.targetedChance && h.alive && dist(e.x, e.y, h.x, h.y) <= m.targetRange) {
    const p = predictHero(world, landT, nextFloat(world.rng)), s = insideCircle(world);
    x = p.x + s.x * m.targetScatter; y = p.y + s.y * m.targetScatter;
  }
  const d = dist(e.x, e.y, x, y);
  if (d < m.minFromSelf && d > 1e-6) { const k = m.minFromSelf / d; x = e.x + (x - e.x) * k; y = e.y + (y - e.y) * k; }
  const p = inRoom(world, x, y, 0.8);
  const flight = Math.max(0.5, dist(e.x, e.y, p.x, p.y));
  spawnProjectile(world, { source: e, x: e.x, y: e.y, dir: angleTo(e.x, e.y, p.x, p.y), speed: flight / landT, r: 0.25, maxDist: flight, passWalls: true, style: "bossBolt", onHitRaw: () => false });
  spawnArea(world, { source: e, shape: { kind: "circle", x: p.x, y: p.y, r: m.shellRadius }, delay: landT + m.shellDelay, ...dmgOf(e, m.shellCoef, m.shellStat), style: "heavy", tags: { skill: "azurakShell", unblockable: true }, knockback: m.shellKnockback, onResolve: (w) => emit(w, "bomb.explode", { x: p.x, y: p.y, r: m.shellRadius }) });
}

/**
 * 環弧踐踏的命中：所有圖案的聯集，每個單位每波一次（英雄 2 AP＋緩速＋暈眩；怪物＝最大生命 25–50%）。
 * m.heroAsPoint（使用者決定 2026-12-09，跟規格不同；票 #57）：英雄當成一個點（腳在環裡才算）；怪物照規格算自己的半徑。
 */
function globalStompHit(world, e, m, pats) {
  emit(world, "boss.land", { x: e.x, y: e.y });
  emit(world, "area.hit", { areaId: 0, shape: { kind: "circle", x: e.x, y: e.y, r: 8 }, style: "boss", team: "enemy", tag: "azurakGlobal" });
  for (const t of world.entities.slice()) {
    if (!t.alive || t === e || !t.hittable || t.spawning || !(t.type === "hero" || t.type === "enemy")) continue;
    const tr = t.type === "hero" && m.heroAsPoint ? 0 : t.r;
    if (!pats.some(([base, arc, inner, outer]) => hitsArcDonut(e.x, e.y, inner, outer, screenAngle(base), arc, t.x, t.y, tr))) continue;
    if (t.type === "hero") {
      const r = dealDamage(world, { source: e, target: t, base: enemyDamage(e, m.coef, m.stat), type: "magic", tags: { skill: "azurakGlobal", unblockable: true }, knockup: m.knockup, origin: { x: e.x, y: e.y }, hitstop: 0.05 });
      if (r) { applyStatus(world, t, "slow", { duration: m.slowTime, amount: m.slow, source: e }); applyStatus(world, t, "stun", { duration: m.heroStun, source: e }); }
    } else {
      const r = dealDamage(world, { source: e, target: t, base: t.maxHp * randRange(world.rng, m.monsterHpPct[0], m.monsterHpPct[1]), type: "true", tags: { skill: "azurakGlobal" }, origin: { x: e.x, y: e.y } });
      if (r) applyStatus(world, t, "stun", { duration: m.monsterStun, source: e });
    }
  }
}

// ---------------------------------------------------------------- 翻滾
function rollMove(world, e) {
  const m = e.moves.roll;
  setCooldown(world, e, "roll", LOCK);
  const center = arenaCenter(world);
  const st = { speed: m.initSpeed, hitAt: new Map(), seg: null, state: "roll", timer: 0, own: [], started: 0 };
  const margin = e.r + 0.3;
  const pillarRatio = specialSkill(world) > 0.8 ? m.pillarHitHard : m.pillarHit; // 夢魘三撞、其他兩撞破柱
  const canHit = (w, id) => { const last = st.hitAt.get(id); return last === undefined || !(w.tick - last < ticks(m.hitInterval)); };
  const startSeg = (w, self, dir, speed, ease) => {
    const end = rayToRoomEdge(w, self.x, self.y, dir, margin);
    const len = Math.max(0.5, end.length);
    st.seg = { sx: self.x, sy: self.y, dir, len, dur: Math.max(0.1, len / speed), t: 0, ease, prev: 0 };
    self.dir = dir;
    // 顯示路線（規格「顯示路線」）：這一趟會滾過的長條，寬＝滾動判定直徑
    if (st.lane) cancelArea(w, st.lane);
    st.lane = warnShape(w, self, frontRect(self.x, self.y, dir, len / 2, len + m.hitRadius, m.hitRadius * 2), st.seg.dur, "boss");
    emit(w, "enemy.dash", { entityId: self.id, dir, boss: true });
  };
  /** 重新滾進的入口若卡在地標裡，往場地中心挪到不重疊為止。 */
  const clearSpot = (w, p) => {
    for (let i = 0; i < 40; i++) {
      const hit = solidRects(w).some((r) => circleRectPush(p.x, p.y, e.r, r)) || w.room.circleObstacles.some((c) => dist(p.x, p.y, c.x, c.y) < e.r + c.r);
      if (!hit) break;
      const a = angleTo(p.x, p.y, center.x, center.y);
      p.x += Math.cos(a) * 0.5; p.y += Math.sin(a) * 0.5;
    }
    return p;
  };
  const restart = (w, self) => startSeg(w, self, st.seg.dir, st.speed * m.restartScale, easeInQuad); // 撞到後以現速×0.8 重新加速（不覆寫儲存的現速）
  startAction(world, e, "roll", [
    {
      name: "call", seconds: m.channel,
      onStart: (w, self) => {
        emit(w, "boss.ultimate", { kind: "despairRoll" });
        cameraCue(w, { focus: { x: center.x, y: center.y }, zoom: 0.84, seconds: 2.2 });
        self.armor += m.armorBonus; // 死亡中斷狀態：不可阻擋＋護甲 +100（規格；保命 1 血只在路徑不可達時，本作房間全可達所以沒有）
        self.phasing = true; self.ai.keepPhasing = true;
        const a0 = nextFloat(w.rng) * 360;
        for (let k = 0; k < m.pillarCount; k++) {
          const a = (a0 + (360 / m.pillarCount) * (k + 1)) * DEG;
          const p = spawnMinion(w, self, "enemy.despair_pillar", self.x + Math.cos(a) * m.pillarRadius, self.y + Math.sin(a) * m.pillarRadius, 0.6);
          p.dir = nextFloat(w.rng) * Math.PI * 2;
          st.own.push(p);
        }
      },
    },
    { name: "windup", seconds: m.curl },
    { name: "charge", seconds: m.spin },
    {
      name: "dash", seconds: m.maxDuration,
      onStart: (w, self) => { st.started = w.tick; startSeg(w, self, angleToHero(w, self), st.speed, easeInQuad); },
      onTick: (w, self, a, dt) => {
        if (st.own.every((p) => !p.alive)) { a.until = w.enemyClock; return; } // 自己的柱全倒 → 停
        if (st.state === "shrink") {
          st.timer -= dt;
          if (st.timer < m.rest * 0.4) self.hidden = true; // 縮身後隱藏模型
          if (st.timer > 0) return;
          // 從場外另一側重新滾進來：目標＝隨機英雄＋平面偏移 ≤5；方向＝(中心−目標) 再偏 ±60°；位置＝中心沿該方向到房間邊
          const h = w.hero, o = flatSphere(w);
          const tx = h.x + o.x * m.targetScatter, ty = h.y + o.y * m.targetScatter;
          const back = angleTo(tx, ty, center.x, center.y) + randRange(w.rng, -m.yawDeg, m.yawDeg) * DEG;
          const entry = clearSpot(w, rayToRoomEdge(w, center.x, center.y, back, margin));
          emit(w, "boss.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: entry.x, toY: entry.y });
          self.x = entry.x; self.y = entry.y; self.hidden = false;
          st.speed = Math.min(m.maxSpeed, st.speed + m.speedStep); // MoveTowards(現速, 40, 3)
          startSeg(w, self, angleTo(self.x, self.y, h.x, h.y), st.speed, linear); // 後續正常段用 Linear
          st.state = "roll";
          return;
        }
        // 滾動
        const s = st.seg;
        s.t += dt;
        const k = Math.min(1, s.t / s.dur);
        const want = (s.ease(k) - s.prev) * s.len;
        s.prev = s.ease(k);
        const bx = self.x, by = self.y;
        if (want > 0) moveEntity(w, self, Math.cos(s.dir) * want, Math.sin(s.dir) * want);
        const stuck = want > 0.05 && dist(bx, by, self.x, self.y) < want * 0.3;
        // 命中英雄（每個單位 1.5 秒一次，等號可命中）
        for (const h of hitHeroes(w)) { // 滾過的每一位英雄（不是只有首領瞄準的那位）
          if (h.alive && circleHitsCircle(self.x, self.y, m.hitRadius, h.x, h.y, h.r) && canHit(w, h.id)) {
            st.hitAt.set(h.id, w.tick);
            const r = dealDamage(w, { source: self, target: h, base: enemyDamage(self, m.coef, m.stat), type: "magic", tags: { skill: "azurakRoll", unblockable: true }, knockback: m.knockback, hitstop: 0.06 });
            if (r && h.unstoppable) { restart(w, self); return; }
          }
        }
        // 撞柱（所有碎輪石柱，含其他來源的柱）：扣最大生命比例，並減速重啟
        for (const p of w.entities) {
          if (!p.alive || p.contentId !== "enemy.despair_pillar" || p.spawning || !circleHitsCircle(self.x, self.y, m.hitRadius, p.x, p.y, p.r) || !canHit(w, p.id)) continue;
          st.hitAt.set(p.id, w.tick);
          dealDamage(w, { source: self, target: p, base: p.maxHp * pillarRatio, type: "true", tags: { skill: "azurakRollPillar" } });
          emit(w, "boss.land", { x: p.x, y: p.y });
          restart(w, self);
          return;
        }
        if (k >= 1 || stuck) { st.state = "shrink"; st.timer = m.rest * randRange(w.rng, m.restJitter[0], m.restJitter[1]); emit(w, "enemy.land", { x: self.x, y: self.y }); }
      },
      onEnd: (w) => { if (st.lane) cancelArea(w, st.lane); for (const p of st.own) if (p.alive) killEntity(w, p, null); }, // Roll 銷毀：殺掉還在的自有柱（安全上限到期時也會走這裡）
    },
    {
      name: "rest", seconds: m.afterStop,
      onStart: (w, self) => { self.armor -= m.armorBonus; self.ai.keepPhasing = false; self.phasing = false; self.hidden = false; },
    },
    ...burrowPhases(m, center.x, center.y),
    { name: "recover", seconds: m.post, onEnd: (w, self) => setCooldown(w, self, "roll", m.cooldown) },
  ]);
}

const MOVES = { ...POOL0, ...AZURAK_HARD };
/** 測試用：直接呼叫某一招（tests/zone_despair.test.mjs）。 */
export const AZURAK_MOVES = MOVES;
