// 風桅群島一般敵人 AI（規格 portable/SKY_*.md；數值在 src/content/batches/zone_sky.js）：
//   折光奔影 skyRunner    — 就緒且在 14 格內 ≤70% 瞬移下砸（預測 1.25 秒後的位置），之後 50% 跑位；平常追擊普攻
//   逐光巨軀／藤縛雲軀 skyHulk — 主技能（藤縛：緩速區 → 光爆定身）優先；近身有機率退避；近戰突刺；遠程光束普攻（前端沿曲線推進、每目標一次）
//   逐風幼影 skyGustling  — 出生召喚 2 隻同型（人口 0）；12 連爆點沿彎折路線追人；射程外就跳到目標另一側
//   墜星核心 skyStarSeed  — 近身爆發；生成時啟用 canSelfDestruct（暮星織者召喚）才會 6 秒後自毀放射 10 道星片
// 共用工具在 zone_sky_kit.js；預測位置沿用 src/sim/enemies/ink_enemies.js 的 predictHero／predictionStrength。

import { emit, ticks } from "../world.js";
import { angleTo, dist, circleHitsCircle, rectHitsCircle, turnToward } from "../geometry.js";
import { nextFloat, range as randRange, int } from "../rng.js";
import { spawnArea } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage, killEntity } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { hitHeroes } from "../heroes.js";
import { startAction, ready, setCooldown, angleToHero, walkToward, inRange, enemyDamage, postOf, channelOf, enemySpeed, createEnemy, thinkSeconds } from "../enemies/common.js";
import { predictHero, predictionStrength } from "../enemies/ink_enemies.js";
import { DEG, kitInit, runTimers, later, setCharges, canCast, useCharge, curve, clampRoom, validPoint, placeAt, movePhase, hitOf, insideCircle } from "./zone_sky_kit.js";


// ================================================================ 折光奔影
export const skyRunner = {
  preUpdate(world, e) {
    if (!e.ai.kit) {
      kitInit(world, e);
      const m = e.moves.teleport, n = e.mods.teleportCharges ?? m.charges;
      setCharges(world, e, "teleport", { max: n, added: n, cooldown: e.mods.teleportCooldown ?? m.cooldown }, { startFull: true });
    }
    runTimers(world, e);
    return false;
  },
  think(world, e) {
    if (running(world, e)) return false;
    const m = e.moves.teleport;
    // 規格：先檢查瞬移就緒與射程，再抽樣（≤0.7 瞬移，其餘追擊）
    if (canCast(world, e, "teleport") && inRange(world, e, m.range) && nextFloat(world.rng) <= m.chance) { runnerTeleport(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    if (runStep(world, e, dt)) return;
    const m = e.moves.attack, h = world.hero;
    if (inRange(world, e, m.range) && ready(world, e, "attack")) {
      const dir = angleToHero(world, e);
      e.dir = dir;
      setCooldown(world, e, "attack", m.cooldown);
      const windup = channelOf(e, m.channel) + m.delay;
      startAction(world, e, "attack", [
        { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.offset, length: m.length, width: m.width }, delay: windup, ...hitOf(self, m), style: "danger", tags: { skill: "skyRunnerAtk" }, knockback: { dist: m.knockback, time: m.kbTime }, hitstop: 0.03, follow: true }) },
        { name: "recover", seconds: postOf(e, m.post) },
      ]);
      return;
    }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 0.3);
  },
};

const running = (world, e) => (e.ai.runUntil ?? 0) > world.enemyClock;

/** 跑位：每 1 秒選一個「遠離目標 ±45°、5 格」的點跑過去；目標超過 12 格就停下追擊。 */
function runStep(world, e, dt) {
  if (!running(world, e)) return false;
  const m = e.moves.run, h = world.hero, ai = e.ai;
  if (dist(e.x, e.y, h.x, h.y) > m.maxDistance) { ai.runUntil = 0; return false; }
  if (world.enemyClock - (ai.runPick ?? -Infinity) > ticks(m.redirect)) {
    ai.runPick = world.enemyClock;
    let a = angleTo(h.x, h.y, e.x, e.y) + randRange(world.rng, -m.spreadDeg, m.spreadDeg) * DEG;
    let tx = e.x + Math.cos(a) * m.distance, ty = e.y + Math.sin(a) * m.distance;
    // 撞到房間邊：沿牆反射（規格「與世界原點反射」的近似）
    if (tx < 2 || tx > world.room.w - 2) tx = e.x - Math.cos(a) * m.distance;
    if (ty < 2 || ty > world.room.h - 2) ty = e.y - Math.sin(a) * m.distance;
    ai.runTo = validPoint(world, tx, ty);
  }
  const p = ai.runTo;
  if (p && !walkToward(world, e, p.x, p.y, enemySpeed(world, e), dt, 0.3)) e.dir = angleToHero(world, e);
  return true;
}

function startRun(world, e) {
  const [a, b] = e.mods.runDuration ?? e.moves.run.duration;
  e.ai.runUntil = world.enemyClock + Math.round(randRange(world.rng, a, b) * 60);
  e.ai.runPick = -Infinity;
}

/** 瞬移下砸：頻道 1 秒（預警畫在落點）→ 0.25 秒隱身位移（可越地形）→ 落地圓 r2.5 光爆 → 暈眩 1 秒 → 50% 跑位。被打斷＝取消，沒有傷害。 */
function runnerTeleport(world, e) {
  const m = e.moves.teleport;
  useCharge(world, e, "teleport");
  const p = predictHero(world, m.channel + m.appear, predictionStrength(world));
  const dest = validPoint(world, p.x, p.y);
  e.dir = angleTo(e.x, e.y, dest.x, dest.y);
  startAction(world, e, "teleport", [
    {
      name: "windup", seconds: m.channel,
      onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "circle", x: dest.x, y: dest.y, r: m.radius }, delay: m.channel + m.appear, ...hitOf(self, m), style: "holy", tags: { skill: "skyRunnerDrop" }, knockback: { dist: m.knockback, time: m.kbTime }, hitstop: 0.05 }),
    },
    movePhase("dash", m.appear, () => dest, { cross: true, hidden: true, ease: (t) => t, onStart: (w, self) => emit(w, "enemy.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: dest.x, toY: dest.y, style: "ink" }) }),
    {
      name: "recover", seconds: m.finish,
      onStart: (w, self) => emit(w, "enemy.land", { entityId: self.id, x: self.x, y: self.y }),
      onEnd: (w, self) => { if (nextFloat(w.rng) < m.runChance) startRun(w, self); },
    },
  ]);
}

// ================================================================ 逐光巨軀／藤縛雲軀
export const skyHulk = {
  preUpdate(world, e) {
    if (!e.ai.kit) { kitInit(world, e); e.ai.lastFlee = 0; }
    runTimers(world, e);
    return false;
  },
  think(world, e) {
    const m = e.moves, h = world.hero, ai = e.ai, now = world.enemyClock;
    // 主技能（只有藤縛雲軀）：就緒就優先——射程內施放、射程外追擊（交給 act）
    if (m.root && ready(world, e, "root")) {
      if (inRange(world, e, m.root.range)) castRoot(world, e);
      return !inRange(world, e, m.root.range) ? false : true;
    }
    if (now - ai.lastFlee < ticks(m.flee.disable)) return true; // 退避後暫停決策
    if (now > ai.lastFlee + ticks(m.flee.cooldown) && nextFloat(world.rng) < m.flee.chance * thinkSeconds(e) && dist(e.x, e.y, h.x, h.y) < m.flee.trigger) { flee(world, e); return true; }
    if (ready(world, e, "melee") && inRange(world, e, m.melee.range)) { hulkMelee(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves, h = world.hero, ai = e.ai;
    if (ai.fleeTo) {
      const done = !walkToward(world, e, ai.fleeTo.x, ai.fleeTo.y, enemySpeed(world, e), dt, 0.3);
      if (world.enemyClock - ai.lastFlee < ticks(m.flee.look)) e.dir = angleToHero(world, e); // 退避時轉頭看著目標
      if (done || world.enemyClock - ai.lastFlee > ticks(m.flee.disable)) ai.fleeTo = null;
      return;
    }
    if (world.enemyClock - ai.lastFlee < ticks(m.flee.disable)) { e.dir = angleToHero(world, e); return; }
    if (inRange(world, e, m.beam.range) && ready(world, e, "beam")) { hulkBeam(world, e); return; }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 1); // activelyChase=true
  },
};

/** 退避：遠離目標 ±50° 均分 6 個候選，選「實際位移最接近抽定距離」的點（分數相同保留先到者）。 */
function flee(world, e) {
  const m = e.moves.flee, h = world.hero;
  e.ai.lastFlee = world.enemyClock;
  const want = randRange(world.rng, m.distance[0], m.distance[1]);
  const base = angleTo(h.x, h.y, e.x, e.y);
  let best = null, bestScore = -Infinity;
  for (let i = 0; i < m.candidates; i++) {
    const a = base + (-m.spreadDeg + (2 * m.spreadDeg * i) / (m.candidates - 1)) * DEG;
    const p = validPoint(world, e.x + Math.cos(a) * want, e.y + Math.sin(a) * want);
    const score = 100 - Math.abs(dist(e.x, e.y, p.x, p.y) - want) + nextFloat(world.rng);
    if (score > bestScore) { bestScore = score; best = p; }
  }
  e.ai.fleeTo = best;
}

/** 近戰突刺：前方細長範圍（近似矩形）。 */
function hulkMelee(world, e) {
  const m = e.moves.melee;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "melee", m.cooldown);
  const windup = channelOf(e, m.channel) + m.delay;
  startAction(world, e, "melee", [
    { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.offset + m.length / 2, length: m.length, width: m.width }, delay: windup, ...hitOf(self, m), style: "holy", tags: { skill: "skyHulkMelee" }, knockback: { dist: m.knockback, time: m.kbTime }, hitstop: 0.05 }) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/**
 * 光束普攻：施放 0.55 秒（前方 14×1 預警、胸口聚光）→ 光束 0.8×攻速倍率 秒：前端距離＝曲線（1→15），
 * 判定是前端往回 3 格、半徑 0.35 的膠囊（近似矩形）；每發光束對同一目標只打一次 → 自身暈眩 0.75。小頭目三發（+15°、0、−15°）。
 */
function hulkBeam(world, e) {
  const m = e.moves.beam;
  setCooldown(world, e, "beam", m.cooldown);
  const dir0 = angleToHero(world, e);
  e.dir = dir0;
  const n = e.mods.beamCount ?? 1, spread = (e.mods.beamSpreadDeg ?? 0) * DEG, scale = e.mods.beamDamageScale ?? 1;
  const dirs = n === 1 ? [dir0] : [dir0 + spread, dir0, dir0 - spread];
  const channel = channelOf(e, m.channel);
  const dur = m.duration * e.attackSpeed; // 規格：怪物在 OnPrepare 把光束時間乘上當時攻速倍率
  startAction(world, e, "beam", [
    {
      name: "charge", seconds: channel,
      onStart: (w, self) => {
        for (const dir of dirs) spawnArea(w, { source: self, visualOnly: true, style: "holy", delay: channel, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.startOffset + m.warnLength / 2, length: m.warnLength, width: m.warnWidth } });
        emit(w, "enemy.charge", { entityId: self.id, seconds: channel });
      },
    },
    {
      name: "dash", seconds: dur, // 姿勢 dash＝放光束（繪製器 zone_sky_enemies 畫張口）
      onStart: (w, self, a) => { a.data.hit = dirs.map(() => []); a.data.fx = 0; }, // hit[i]＝第 i 道光束打過的英雄 id（每道光束每位英雄一次）
      onTick: (w, self, a) => {
        const d = curve(m.curve, Math.min(1, a.t / dur));
        const heroes = hitHeroes(w); // 光束掃到的每一位英雄（不是只有牠瞄準的那位）
        const fx = a.data.fx-- <= 0;
        if (fx) a.data.fx = 2;
        dirs.forEach((dir, i) => {
          const sx = self.x + Math.cos(dir) * m.startOffset, sy = self.y + Math.sin(dir) * m.startOffset;
          const a0 = Math.max(d - m.hitLength, 0);
          if (fx) emit(w, "windTrail", { x: sx, y: sy, dir, length: d });
          for (const h of heroes) {
            if (a.data.hit[i].includes(h.id) || !h.alive) continue;
            if (rectHitsCircle(sx, sy, dir, (a0 + d) / 2, Math.max(0.1, d - a0), m.radius * 2, h.x, h.y, h.r)) {
              a.data.hit[i].push(h.id);
              dealDamage(w, { source: self, target: h, base: enemyDamage(self, m.coef, m.stat) * scale, type: "magic", element: m.element, tags: { skill: "skyBeam" }, origin: { x: self.x, y: self.y }, hitstop: 0.03 });
            }
          }
        });
      },
    },
    { name: "recover", seconds: m.endDaze },
  ]);
}

/** 藤縛：施放 0.1 → 在施放點建立 r3.8 範圍：0.4 秒起每 0.2 秒緩速；1.8 秒光爆＋定身；命中就重置光束冷卻（接著普攻）。 */
function castRoot(world, e) {
  const m = e.moves.root, h = world.hero;
  setCooldown(world, e, "root", m.cooldown * (e.mods.rootCooldownScale ?? 1));
  const a = angleTo(e.x, e.y, h.x, h.y), d = Math.min(dist(e.x, e.y, h.x, h.y), m.range);
  const p = clampRoom(world, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d);
  e.dir = a;
  startAction(world, e, "root", [
    { name: "windup", seconds: Math.max(channelOf(e, m.channel), 0.1), onEnd: (w, self) => rootZone(w, self, p) },
    { name: "recover", seconds: 0.25 }, // 規格後延遲 0；本作留 0.25 秒讓根鬚動作看得到（假設）
  ]);
}

function rootZone(world, e, p) {
  const m = e.moves.root;
  spawnArea(world, {
    source: e, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: m.explode, ...hitOf(e, m), style: "holy", tags: { skill: "skyRoot" }, hitstop: 0.05,
    onHit: (w, t) => { if (t.statuses?.slow) t.statuses.slow.until = w.tick; applyStatus(w, t, "root", { duration: m.root, source: e }); },
    onResolve: (w, victims) => { emit(w, "enemy.land", { entityId: e.id, x: p.x, y: p.y }); if (victims.length && e.alive && !e.statuses.stun) setCooldown(w, e, "beam", 0); },
  });
  for (let t = m.slowDelay; t < m.explode - 1e-6; t += m.slowInterval) {
    later(e, t, (w) => {
      for (const h of hitHeroes(w)) if (h.alive && circleHitsCircle(p.x, p.y, m.radius, h.x, h.y, h.r)) applyStatus(w, h, "slow", { duration: m.slowTime, amount: m.slow, source: e });
    }, { bound: false });
  }
}

// ================================================================ 逐風幼影
export const skyGustling = {
  preUpdate(world, e) {
    if (!e.ai.kit) {
      kitInit(world, e);
      e.hover = true;
      if (!e.ai.isSummoned) gustSummon(world, e);
    }
    runTimers(world, e);
    return false;
  },
  think(world, e) {
    const m = e.moves;
    if (!inRange(world, e, m.attack.range) && ready(world, e, "reposition")) { gustReposition(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.attack, h = world.hero;
    if (inRange(world, e, m.range) && ready(world, e, "attack")) { gustChain(world, e); return; }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 0.5);
  },
};

/** 出生召喚：0.3 秒後開始，依序 2 隻同型（人口 0、isSummoned），每隻間隔 0.3 秒；房間清空就停。 */
function gustSummon(world, e) {
  const m = e.moves.summon;
  const list = [{ x: e.x, y: e.y }];
  let num = 0, made = 0;
  const one = (w) => {
    if (made >= m.count || w.flags.cleared) return;
    let cand = null, loop = 0;
    for (;;) {
      loop++;
      const o = insideCircle(w, m.scatter);
      cand = validPoint(w, list[num].x + o.x, list[num].y + o.y, 0.5);
      if (loop > m.tries) break; // 第 6 次放行
      if (list.every((q) => dist(q.x, q.y, cand.x, cand.y) >= m.minDist)) break;
    }
    list.push(cand); num++; made++;
    const c = createEnemy(w, e.contentId, cand.x, cand.y, { scale: w.encounter?.scale ?? { hp: 1, damage: 1 }, mirage: false });
    c.params = { ...c.params, cost: 0 }; // 規格：召喚出的同型人口成本 0
    c.ai.isSummoned = true;
    c.dir = angleTo(c.x, c.y, w.hero.x, w.hero.y);
    emit(w, "enemy.summon", { entityId: e.id });
    later(e, m.gap, one, { bound: false });
  };
  later(e, m.delay, one, { bound: false });
}

/** 連爆：施放 0.4 → 12 個爆點，每點沿「朝已知目標點 ±45°、最多轉 75°」走曲線步長；每點預警 0.2 秒（本作：把規格的 0.2 秒間隔用來預警）。 */
function gustChain(world, e) {
  const m = e.moves.attack;
  setCooldown(world, e, "attack", m.cooldown);
  e.dir = angleToHero(world, e);
  startAction(world, e, "attack", [
    { name: "windup", seconds: channelOf(e, m.channel), onEnd: (w, self) => chainStart(w, self) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function chainStart(world, e) {
  const m = e.moves.attack, h = world.hero;
  const st = { known: { x: h.x, y: h.y }, angle: angleTo(e.x, e.y, h.x, h.y), pos: { x: e.x, y: e.y }, i: 0 };
  const step = (w) => {
    if (st.i >= m.count) return;
    const want = angleTo(st.pos.x, st.pos.y, st.known.x, st.known.y) + m.deviationDeg * DEG * (nextFloat(w.rng) * 2 - 1);
    st.angle = turnToward(st.angle, want, m.maxTurnDeg * DEG);
    const len = curve(m.stepCurve, dist(st.known.x, st.known.y, st.pos.x, st.pos.y));
    st.pos = clampRoom(w, st.pos.x + Math.cos(st.angle) * len, st.pos.y + Math.sin(st.angle) * len, 0.5);
    const p = { ...st.pos };
    spawnArea(w, { source: e, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: m.interval, ...hitOf(e, m), style: "holy", tags: { skill: "skyGust" }, hitstop: 0.01 }); // 爆點的畫面由 area.hit 的配方負責（ENEMY_FX["enemy.gustling"]），不另外發事件
    st.i++;
    later(e, m.interval, (w2) => { const t = w2.hero; if (t.alive) st.known = { x: t.x, y: t.y }; step(w2); }, { bound: false });
  };
  step(world);
}

/** 重新定位：施放 0.25 → 隱身 0.1–0.3 秒 → 出現在「目標點再往外 5–9 格＋隨機 2.5」→ 0.4 秒後落地；自身共暈眩 1.5 秒。 */
function gustReposition(world, e) {
  const m = e.moves.reposition, h = world.hero;
  setCooldown(world, e, "reposition", m.cooldown);
  const a = angleTo(e.x, e.y, h.x, h.y), d = Math.min(dist(e.x, e.y, h.x, h.y), m.range);
  const point = { x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d };
  const hide = randRange(world.rng, m.hide[0], m.hide[1]);
  startAction(world, e, "reposition", [
    { name: "windup", seconds: channelOf(e, m.channel) },
    {
      name: "hide", seconds: hide,
      onStart: (w, self, ac) => {
        const out = angleTo(self.x, self.y, point.x, point.y), far = randRange(w.rng, m.distance[0], m.distance[1]), o = insideCircle(w, m.jitter);
        ac.data.dest = validPoint(w, point.x + Math.cos(out) * far + o.x, point.y + Math.sin(out) * far + o.y);
        self.hidden = true; self.phasing = true;
        emit(w, "enemy.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: ac.data.dest.x, toY: ac.data.dest.y, style: "ink" });
      },
      onEnd: (w, self, ac) => { placeAt(w, self, ac.data.dest.x, ac.data.dest.y); self.hidden = false; self.phasing = false; self.dir = angleTo(self.x, self.y, point.x, point.y); self.jumpHeight = 1.2; },
    },
    { name: "land", seconds: m.land, onTick: (w, self, ac) => { self.jumpHeight = 1.2 * Math.max(0, 1 - ac.t / m.land); }, onEnd: (w, self) => { self.jumpHeight = 0; emit(w, "enemy.land", { entityId: self.id, x: self.x, y: self.y }); } },
    { name: "recover", seconds: Math.max(0.1, m.daze - hide - m.land) },
  ]);
}

// ================================================================ 墜星核心
export const skyStarSeed = {
  preUpdate(world, e) {
    if (!e.ai.kit) {
      kitInit(world, e);
      e.hover = true;
      if (e.miniBoss) e.speed *= 1 + (e.mods.moveSpeedBonus ?? 0);
      e.ai.canSelfDestruct = e.ai.canSelfDestruct ?? !!e.params.canSelfDestruct;
    }
    runTimers(world, e);
    return false;
  },
  think(world, e) {
    const m = e.moves.selfDestruct;
    // 規格：canSelfDestruct＝true、建立後嚴格超過 6 秒、自毀可施放（不需要目標）
    if (e.ai.canSelfDestruct && e.ai.age > m.after && ready(world, e, "selfDestruct")) { selfDestruct(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.attack, h = world.hero;
    if (inRange(world, e, m.range) && ready(world, e, "attack")) { seedBurst(world, e); return; }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 0.2);
  },
};

/** 近身爆發：施放 0.85（小頭目 ×1.55）→ 0.05 秒後圓 r3（小頭目超級爆發 ×1.5）。 */
function seedBurst(world, e) {
  const m = e.moves.attack;
  setCooldown(world, e, "attack", m.cooldown);
  const windup = channelOf(e, m.channel) * (e.miniBoss ? e.mods.attackChannelScale ?? 1 : 1) + m.delay;
  const r = m.radius * (e.miniBoss ? e.mods.megaScale ?? 1 : 1);
  startAction(world, e, "attack", [
    { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "circle", x: self.x, y: self.y, r }, delay: windup, ...hitOf(self, m), style: "holy", tags: { skill: "skySeedBurst" }, knockback: { dist: m.knockback, time: m.kbTime }, hitstop: 0.04, follow: true, onResolve: (w2) => emit(w2, "rmm.starfall", { x: self.x, y: self.y, r }) }) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 自毀：施放 1.4（不可阻擋；預警畫出 10 道射線）→ 起角整數 0–359、每 36° 一道星片 → 自己死亡。 */
function selfDestruct(world, e) {
  const m = e.moves.selfDestruct;
  setCooldown(world, e, "selfDestruct", m.cooldown);
  const a0 = int(world.rng, 360); // 規格整數 Range(0,360)；本作在施放開始就抽（預警才畫得出方向）
  const step = Math.floor(360 / m.count);
  const dirs = Array.from({ length: m.count }, (_, i) => (a0 + step * i) * DEG);
  const wasUnstoppable = e.unstoppable;
  startAction(world, e, "selfDestruct", [
    {
      name: "charge", seconds: m.channel,
      onStart: (w, self) => {
        self.unstoppable = true;
        emit(w, "enemy.charge", { entityId: self.id, seconds: m.channel });
        for (const dir of dirs) spawnArea(w, { source: self, visualOnly: true, style: "holy", delay: m.channel, follow: true, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.front + 7, length: 14, width: m.radius * 2 } });
      },
      onEnd: (w, self) => {
        self.unstoppable = wasUnstoppable;
        for (const dir of dirs) {
          spawnProjectile(w, {
            source: self, x: self.x + Math.cos(dir) * m.front, y: self.y + Math.sin(dir) * m.front, dir, speed: m.speed, maxSpeed: m.maxSpeed, accel: m.accel,
            r: m.radius, maxDist: m.length, damage: enemyDamage(self, m.coef, m.stat), type: "magic", element: m.element, passWalls: true, style: "blade", tags: { skill: "skySeedShard" },
          });
        }
        emit(w, "rmm.starfall", { x: self.x, y: self.y, r: 1.5 });
        killEntity(w, self, null);
      },
    },
  ]);
}
