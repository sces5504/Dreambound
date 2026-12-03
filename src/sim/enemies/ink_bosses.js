// 靛痕庭首領（照規格，見 docs/spec/INK_ZONE.md §3）：進房時 50% 燧紋守者（A）、50% 折鋒游衛（B）。
// 共同：死亡攔截＋兩段門檻——生命 < 65% 進相位（無敵、推開英雄、解鎖大招），< 35% 進狂暴相位（之後攻速／移速 +20%、護甲 +35、傷害 +20%，才會死）。
// 決策每 0.25 秒：招式池逐項「擲骰 ≤ 機率×0.25、冷卻好、在射程」第一個就放；都沒有就追擊並用普攻。普通難度永遠用 pool 0（規格）。
//   A：封印崩解（大招：安全圈）、裂岩列（狂暴）、聚線重印、刻輪光掃、疊掌印；普攻 踏弧
//   B：折光列陣（大招：幻象列陣）、懸鋒（狂暴）、曲線掠步、束線刺、落礫錘；普攻 斜鋒步
// 「幻象」：純表現（ink.phantom 事件），傷害用幻象自己的強度（B 的 phantomPower）。
// 假設（規格沒有或本作房間較小）：多邊形以扇形／矩形近似；首領房 46×36 比原作小，外圈距離與列陣數量縮小；幾個 0.05 秒的預警加長到可判讀。

import { emit, ticks, moveEntity, schedule } from "../world.js";
import { angleTo, dist, wrapAngle } from "../geometry.js";
import { nextFloat, range as randRange } from "../rng.js";
import { spawnArea, shapeHits, cancelAreasFrom } from "../areas.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { hitHeroes } from "../heroes.js";
import { startAction, setCooldown, ready, angleToHero, walkToward, inRange, enemyDamage, enemySpeed, createEnemy } from "./common.js";
import { predictHero, predictionStrength, clampRoom, pullTo } from "./ink_enemies.js";
import { A_HARD, B_HARD } from "./ink_bosses_hard.js";

const THINK = 0.25;
const DEG = Math.PI / 180;
const easeOutQuart = (t) => 1 - (1 - t) ** 4;
const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

const dmg = (e, m, coef = m.coef, power = 1) => ({ damage: enemyDamage(e, coef, m.stat ?? "ap") * power, type: "magic", element: m.element ?? null });
const center = (world) => ({ x: world.room.w / 2, y: world.room.h / 2 });

/** 困難／夢魘：用 pool 1（規格高難變體區域，本作簡化為整個難度，見 ink_bosses_hard.js）。 */
const hardPool = (world) => !!world.encounter?.scale?.hardBoss;

// ---------------------------------------------------------------- 相位（兩個首領共用）

function initBoss(world, e) {
  if (e.ai.init) return;
  e.ai.init = true;
  e.ai.phase = 0; // 0 一般、1 已解鎖大招、2 狂暴
  e.onFatal = (w, self) => !self.ai.deathOpen; // 死亡攔截：狂暴前不會死
  setCooldown(world, e, "ultimate", 9999);
}

/** 檢查生命門檻；進相位就回傳 true（這次不放別的招）。 */
function checkPhase(world, e) {
  const p = e.params.phases;
  const frac = e.hp / e.maxHp;
  // 雙首領：搭檔倒下 → 立刻狂暴（之後才會死）
  if (e.ai.partnerDied && e.ai.phase < 2) { e.ai.phase = 2; phaseShift(world, e, true); return true; }
  // 雙首領（A 先出場）：生命 < 50% → 相位，3 秒後折鋒游衛進場，兩者生命都設成 72%
  const enc = world.encounter;
  if (enc?.dual && e.behavior === "inkBossA" && !enc.dualSpawned && frac < 0.5) {
    enc.dualSpawned = true; enc.dualPending = true;
    e.hp = Math.round(e.maxHp * 0.5);
    e.ai.phase = 1;
    phaseShift(world, e, false);
    schedule(world, 3, (w) => {
      const b = createEnemy(w, enc.dual, w.room.w / 2, w.room.h * 0.3, { scale: enc.scale, spawnTime: 2 });
      b.hp = Math.round(b.maxHp * 0.72);
      if (e.alive) e.hp = Math.round(e.maxHp * 0.72);
      enc.dualPending = false;
      emit(w, "boss.intro", { entityId: b.id, contentId: enc.dual, x: b.x, y: b.y, dual: true });
    });
    return true;
  }
  if (e.ai.phase === 0 && frac < p.unlock) { e.hp = Math.round(e.maxHp * p.unlock); e.ai.phase = 1; phaseShift(world, e, false); return true; }
  if (e.ai.phase === 1 && frac < p.rage) { e.hp = Math.round(e.maxHp * p.rage); e.ai.phase = 2; phaseShift(world, e, true); return true; }
  return false;
}

function phaseShift(world, e, rage) {
  const p = e.params.phases;
  // 轉相動作標成不可阻擋（假設：規格的轉相是狀態效果、不是可打斷的施放；兩個大招 sealCollapse／refractArray 同理——整段無敵的招式不該被暈掉）。
  // 轉相會直接丟掉正在放的招式（後面階段的 onEnd 不會跑）：把位移招留下的隱身／穿透／騰空清掉，還沒落下的預警一起取消，
  // 不然在瞬移途中被打到門檻，首領會隱形著打完下一階段（2026-12-03 稽核修正）。
  e.action = null;
  e.hidden = false; e.phasing = false; e.airborne = false;
  cancelAreasFrom(world, e.id);
  e.invulnUntil = world.tick + ticks(p.stall);
  emit(world, "boss.phase", { entityId: e.id, x: e.x, y: e.y, rage });
  startAction(world, e, "phase", [
    {
      name: "push", seconds: p.stall,
      onStart: (w, self) => {
        // 相位：無敵、把附近的英雄向外推 5 格
        for (const h of hitHeroes(w)) if (dist(self.x, self.y, h.x, h.y) < 8) { const a = angleTo(self.x, self.y, h.x, h.y); pullTo(w, h, h.x + Math.cos(a) * p.push, h.y + Math.sin(a) * p.push, 1); }
      },
      onEnd: (w, self) => {
        if (!rage) { setCooldown(w, self, "ultimate", 0); return; } // 解鎖大招
        const r = self.params.rage;
        self.ai.deathOpen = true;
        self.attackSpeed += r.attackSpeed;
        self.speed *= 1 + r.moveSpeed;
        self.armor += r.armor;
        self.outgoingAmp = (self.outgoingAmp ?? 0) + r.damage;
        self.raging = true;
        setCooldown(w, self, "rage", 2);
        emit(w, "enemy.rage", { entityId: self.id, x: self.x, y: self.y });
      },
    },
  ], { unstoppable: true });
}

/** 招式池選招。pool：[[名稱, 機率（每秒）, 條件?]]。 */
function choose(world, e, pool, moves) {
  for (const [name, chance, cond] of pool) {
    if (nextFloat(world.rng) > chance * THINK) continue;
    if (!ready(world, e, name === "ultimate" ? "ultimate" : name)) continue;
    if (cond && !cond()) continue;
    const spec = e.moves[name];
    if (spec?.range && !inRange(world, e, spec.range)) continue;
    moves[name](world, e);
    return true;
  }
  return false;
}

/** 隱身位移（刀影閃步、刻輪光掃、斜鋒步）：隱藏、可穿過敵我，seconds 秒內移到 (tx, ty)。 */
function hiddenMove(name, seconds, tx, ty, ease = (t) => t) {
  return {
    name, seconds,
    onStart: (w, self, a) => { a.data.sx = self.x; a.data.sy = self.y; self.phasing = true; self.hidden = true; emit(w, "enemy.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: tx, toY: ty, style: "ink" }); },
    onTick: (w, self, a) => { const k = ease(Math.min(1, a.t / seconds)); moveEntity(w, self, a.data.sx + (tx - a.data.sx) * k - self.x, a.data.sy + (ty - a.data.sy) * k - self.y); },
    onEnd: (w, self) => { self.phasing = false; self.hidden = false; },
  };
}

/** 光柱落雷（A 狂暴的踏弧、刻輪光掃）：圓預警後打一下光屬性。 */
function bolt(world, e, x, y, r, warn, coef, stat = "ap") {
  const p = clampRoom(world, x, y, 0.5);
  spawnArea(world, { source: e, shape: { kind: "circle", x: p.x, y: p.y, r }, delay: warn, damage: enemyDamage(e, coef, stat), type: "magic", element: "light", style: "holy", tags: { skill: "inkBolt" }, hitstop: 0.02 });
}

// ================================================================ A 燧紋守者
export const inkBossA = {
  preUpdate(world, e) { initBoss(world, e); return checkPhase(world, e) && false; },
  think(world, e) {
    if (hardPool(world)) return choose(world, e, [["ultimate", 1], ["rockLines", 1, () => e.raging], ["smokeFan", 0.3], ["unionFist", 0.3], ["flintRush", 0.7]], { ...A, ...A_HARD });
    return choose(world, e, [
      ["ultimate", 1],
      ["rockLines", 1, () => e.raging],
      ["gatherSeal", 0.3],
      ["wheelSweep", 0.3],
      ["palms", 0.7],
    ], A);
  },
  act(world, e, dt) {
    initBoss(world, e);
    const h = world.hero;
    const basic = hardPool(world) ? "lightSpear" : "stepArc", m = e.moves[basic];
    if (inRange(world, e, m.range) && ready(world, e, basic)) return (hardPool(world) ? A_HARD : A)[basic](world, e);
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 1.5);
  },
};

const A = {
  ultimate: (world, e) => A.sealCollapse(world, e),

  /** 踏弧（普攻）：衝到目標前 → 引導 → 矩形斬；狂暴時沿瞄準方向落雷。 */
  stepArc(world, e) {
    const m = e.moves.stepArc, h = world.hero;
    setCooldown(world, e, "stepArc", m.cooldown);
    const a0 = angleTo(e.x, e.y, h.x, h.y);
    const d = Math.min(m.range, Math.max(0, dist(e.x, e.y, h.x, h.y) - 1.5 - e.r));
    const dest = clampRoom(world, e.x + Math.cos(a0) * d, e.y + Math.sin(a0) * d);
    const dashT = Math.max(0.1, d / m.dashSpeed);
    const windup = Math.max(m.windup / e.attackSpeed, 0.45);
    startAction(world, e, "stepArc", [
      { name: "dash", seconds: dashT, onStart: (w, self, a) => { a.data.sx = self.x; a.data.sy = self.y; self.phasing = true; emit(w, "enemy.dash", { entityId: self.id, dir: a0, boss: true }); },
        onTick: (w, self, a) => { const k = easeOutQuart(Math.min(1, a.t / dashT)); moveEntity(w, self, a.data.sx + (dest.x - a.data.sx) * k - self.x, a.data.sy + (dest.y - a.data.sy) * k - self.y); },
        onEnd: (w, self) => { self.phasing = false; } },
      {
        name: "windup", seconds: windup + 0.05,
        onStart: (w, self) => {
          const p = predictHero(w, windup, predictionStrength(w));
          const dir = angleTo(self.x, self.y, p.x, p.y);
          self.dir = dir;
          spawnArea(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.offset, length: m.length, width: m.width }, delay: windup + 0.05, ...dmg(self, m), style: "ink", tags: { skill: "stepArc" }, knockback: { dist: m.knockback, dir, time: 0.25 }, hitstop: 0.06 });
          if (self.raging) m.rageBolts.forEach((r, i) => bolt(w, self, self.x + Math.cos(dir) * r, self.y + Math.sin(dir) * r, m.rageBoltRadius, windup + m.rageBoltDelay + i * m.rageBoltGap, m.rageBoltCoef));
        },
      },
      { name: "recover", seconds: m.recover + 0.45 },
    ]);
  },

  /** 聚線重印：施放點的長矩形，命中後把人拉到軸線上並暈眩。 */
  gatherSeal(world, e) {
    const m = e.moves.gatherSeal, h = world.hero;
    setCooldown(world, e, "gatherSeal", m.cooldown);
    const p = clampRoom(world, h.x, h.y);
    const dir = angleTo(e.x, e.y, p.x, p.y);
    const channel = m.channel * (e.raging ? 0.85 : 1);
    const shape = { kind: "rect", x: p.x - Math.cos(dir) * m.length / 2, y: p.y - Math.sin(dir) * m.length / 2, dir, offset: m.length / 2, length: m.length, width: m.width };
    startAction(world, e, "gatherSeal", [
      {
        name: "channel", seconds: channel + 0.1,
        onStart: (w, self) => {
          self.dir = dir;
          spawnArea(w, {
            source: self, shape, delay: channel + 0.1, ...dmg(self, m), style: "boss", tags: { skill: "gatherSeal" }, hitstop: 0.08,
            onHit: (w2, t) => {
              // 拉到「A→施放點」軸線上的投影點並暈眩
              const px = t.x - self.x, py = t.y - self.y, along = px * Math.cos(dir) + py * Math.sin(dir);
              pullTo(w2, t, self.x + Math.cos(dir) * along, self.y + Math.sin(dir) * along, 0.15);
              applyStatus(w2, t, "stun", { duration: m.stun, source: self });
            },
          });
          if (self.raging) schedule(w, 0.45, (w2) => { for (const t of hitHeroes(w2)) if (dist(t.x, t.y, p.x, p.y) < 8) pullTo(w2, t, p.x + randRange(w2.rng, -0.5, 0.5), p.y + randRange(w2.rng, -0.5, 0.5), 0.25); });
        },
      },
      { name: "recover", seconds: m.post },
    ]);
  },

  /** 刻輪光掃：瞬移到目標身後 → 預警 → 長楔掃 180°（狂暴 360°＋周圍落雷）。 */
  wheelSweep(world, e) {
    const m = e.moves.wheelSweep, h = world.hero;
    setCooldown(world, e, "wheelSweep", m.cooldown);
    const a0 = angleTo(e.x, e.y, h.x, h.y);
    const dest = clampRoom(world, h.x + Math.cos(a0) * 2, h.y + Math.sin(a0) * 2, 3);
    const rage = e.raging;
    const sweepT = rage ? m.rageSweepTime : m.sweepTime, sweep = (rage ? m.rageSweepDeg : m.sweepDeg) * DEG;
    const len = m.length * (rage ? 1.6 : 1), width = m.width * (rage ? 1.5 : 1);
    startAction(world, e, "wheelSweep", [
      { name: "channel", seconds: m.channel },
      hiddenMove("blink", m.blink, dest.x, dest.y),
      {
        name: "warn", seconds: m.stand + m.warn,
        onStart: (w, self, a) => {
          const toHero = angleTo(self.x, self.y, w.hero.x, w.hero.y);
          a.data.start = toHero - sweep / 2;
          self.ai.sweepStart = a.data.start;
          self.dir = a.data.start;
          spawnArea(w, { source: self, visualOnly: true, style: "holy", delay: m.stand + m.warn, shape: { kind: "arc", x: self.x, y: self.y, r: len, dir: toHero, halfArc: Math.min(Math.PI, sweep / 2 + 0.15) } });
        },
      },
      {
        name: "sweep", seconds: sweepT,
        onStart: (w, self, a) => { a.data.hits = 0; a.data.nextHit = 0; a.data.nextBolt = 0; emit(w, "boss.sweep", { entityId: self.id, x: self.x, y: self.y, start: self.ai.sweepStart, sweep, seconds: sweepT, length: len, width }); },
        onTick: (w, self, a) => {
          const dir = self.ai.sweepStart + sweep * easeInOutQuad(Math.min(1, a.t / sweepT));
          self.dir = dir;
          // 光束掃到的每一位英雄都受傷（同一跳一起算：hits／nextHit 是這道光束的，不是每人一份）
          const swept = a.t >= a.data.nextHit ? hitHeroes(w).filter((t) => shapeHits({ kind: "rect", x: self.x, y: self.y, dir, offset: len / 2, length: len, width }, t.x, t.y, t.r)) : [];
          for (const t of swept) dealDamage(w, { source: self, target: t, base: enemyDamage(self, a.data.hits ? m.tickCoef : m.firstCoef, m.stat), type: "magic", element: m.element, tags: { skill: "wheelSweep" }, knockback: { dist: 0.35, time: 0.08 }, hitstop: a.data.hits ? 0 : 0.05 });
          if (swept.length) {
            a.data.hits++;
            a.data.nextHit = a.t + m.tick;
          }
          if (rage && a.t >= a.data.nextBolt) { a.data.nextBolt = a.t + 0.33; const ang = nextFloat(w.rng) * Math.PI * 2, r = nextFloat(w.rng) * 4.5; bolt(w, self, self.x + Math.cos(ang) * r, self.y + Math.sin(ang) * r, 1.5, 0.8, 0.8, "ad"); }
        },
      },
      { name: "recover", seconds: m.post },
    ]);
  },

  /** 疊掌印：蓄力後一掌落在預測位置（狂暴 5 掌，連續跳動）。 */
  palms(world, e) {
    const m = e.moves.palms;
    setCooldown(world, e, "palms", m.cooldown);
    const charge = m.charge * (e.raging ? 0.95 : 1);
    const n = e.raging ? m.ragePalms : 1;
    startAction(world, e, "palms", [
      {
        name: "charge", seconds: charge + 0.1,
        onStart: (w, self) => {
          let p = clampRoom(w, ...Object.values(predictHero(w, charge, predictionStrength(w))));
          for (let i = 0; i < n; i++) {
            const at = p;
            spawnArea(w, { source: self, shape: { kind: "circle", x: at.x, y: at.y, r: m.radius }, delay: charge + 0.1 + i * m.rageGap, ...dmg(self, m), style: "boss", tags: { skill: "palms" }, knockup: m.knockup, hitstop: 0.06 });
            const a = nextFloat(w.rng) * Math.PI * 2, r = randRange(w.rng, m.rageStep[0], m.rageStep[1]);
            p = clampRoom(w, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
          }
        },
      },
      { name: "recover", seconds: 0.6 + (n - 1) * m.rageGap },
    ]);
  },

  /** 裂岩列（只在狂暴）：不佔動作，接下來幾秒在英雄周圍落下 12 道長矩形。 */
  rockLines(world, e) {
    const m = e.moves.rockLines;
    setCooldown(world, e, "rockLines", m.cooldown);
    let t = 0;
    for (let i = 0; i < m.count; i++) {
      t += randRange(world.rng, m.gap[0], m.gap[1]);
      schedule(world, t, (w) => {
        if (!e.alive) return;
        const h = w.hero;
        const a = nextFloat(w.rng) * Math.PI * 2, r = randRange(w.rng, m.ring[0], m.ring[1]);
        const c = clampRoom(w, h.x + Math.cos(a) * r, h.y + Math.sin(a) * r);
        const p = predictHero(w, 2);
        const dir = nextFloat(w.rng) < 0.5 ? nextFloat(w.rng) * Math.PI * 2 : angleTo(c.x, c.y, p.x, p.y);
        spawnArea(w, { source: e, shape: { kind: "rect", x: c.x, y: c.y, dir, offset: m.length / 2, length: m.length, width: m.width }, delay: m.warn, ...dmg(e, m), style: "heavy", tags: { skill: "rockLines" }, knockback: { dist: m.knockback, dir, time: 0.25 }, hitstop: 0.04 });
      });
    }
  },

  /** 封印崩解（大招）：傳送到房間中央，4 波——不在任何安全圈裡就受傷、擊退、暈眩。 */
  sealCollapse(world, e) {
    const m = e.moves.sealCollapse;
    setCooldown(world, e, "ultimate", m.cooldown);
    const c = center(world);
    const waveT = m.charge + 0.3 + (e.raging ? m.rageGap : m.gapAfter);
    const total = 1 + 0.9 + m.waves * waveT + 1.5;
    e.invulnUntil = world.tick + ticks(total);
    const phases = [
      { name: "rise", seconds: 0.5, onStart: (w, self) => emit(w, "boss.ultimate", { entityId: self.id, kind: "sealCollapse" }) },
      hiddenMove("teleport", 0.5, c.x, c.y),
      { name: "settle", seconds: 0.9 },
    ];
    for (let wv = 0; wv < m.waves; wv++) {
      const r = m.radii[wv];
      phases.push({
        name: "wave", seconds: waveT,
        onStart: (w, self) => {
          const h = w.hero, circles = [];
          const near = nextFloat(w.rng) * Math.PI * 2, nd = randRange(w.rng, m.nearRange[0], m.nearRange[1]);
          circles.push(clampRoom(w, h.x + Math.cos(near) * nd, h.y + Math.sin(near) * nd, r + 0.5));
          for (let i = 0; i < m.extraCircles; i++) {
            const a = (i / m.extraCircles) * Math.PI * 2 + nextFloat(w.rng) * 0.6, d = randRange(w.rng, m.farRange[0], m.farRange[1]);
            circles.push(clampRoom(w, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, r + 0.5));
          }
          for (const p of circles) spawnArea(w, { source: self, visualOnly: true, style: "safe", delay: m.charge + 0.3, shape: { kind: "circle", x: p.x, y: p.y, r } });
          emit(w, "boss.sealWave", { entityId: self.id, seconds: m.charge + 0.3, circles: circles.map((p) => ({ ...p, r })) });
          schedule(w, m.charge + 0.3, (w2) => {
            const standing = hitHeroes(w2).filter((t) => t.alive); // 全場判定：每一位不在安全圈裡的英雄都中
            if (!self.alive || !standing.length) return;
            emit(w2, "boss.sealStrike", { x: self.x, y: self.y });
            for (const t of standing) {
              if (circles.some((p) => dist(p.x, p.y, t.x, t.y) <= r)) continue;
              dealDamage(w2, { source: self, target: t, base: enemyDamage(self, m.coef, m.stat), type: "magic", tags: { skill: "sealCollapse" }, knockback: { dist: m.knockback, dir: angleTo(self.x, self.y, t.x, t.y), time: 0.5 }, hitstop: 0.1 });
              applyStatus(w2, t, "stun", { duration: m.stun, source: self });
            }
          });
        },
      });
    }
    phases.push({ name: "end", seconds: 1.5 }, { name: "recover", seconds: 1 });
    startAction(world, e, "sealCollapse", phases, { unstoppable: true });
  },
};

// ================================================================ B 折鋒游衛
export const inkBossB = {
  preUpdate(world, e) { initBoss(world, e); return checkPhase(world, e) && false; },
  think(world, e) {
    if (hardPool(world)) return choose(world, e, [["hangingBlades", 1, () => e.raging], ["ultimate", 1], ["shadowShift", 0.5], ["backCut", 0.2], ["spearMark", 0.4]], { ...B, ...B_HARD });
    return choose(world, e, [
      ["hangingBlades", 1, () => e.raging],
      ["ultimate", 1],
      ["curveStep", 0.7],
      ["lineThrust", 0.3],
      ["rockHammer", 0.5, () => dist(e.x, e.y, world.hero.x, world.hero.y) > e.moves.rockHammer.minDistance],
    ], B);
  },
  act(world, e, dt) {
    initBoss(world, e);
    const h = world.hero;
    if (hardPool(world)) { const m = e.moves.twinReturn; if (inRange(world, e, m.range) && ready(world, e, "twinReturn")) return B_HARD.twinReturn(world, e); walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 2); return; }
    const m = slantSpec(e);
    if (inRange(world, e, m.range) && ready(world, e, "slantStep")) return B.slantStep(world, e);
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 2);
  },
};

const slantSpec = (e) => (e.raging ? { ...e.moves.slantStep, ...e.moves.slantStep.rage } : e.moves.slantStep);
const phantomPower = (e) => e.params.phantomPower ?? 0.5;

const B = {
  ultimate: (world, e) => B.refractArray(world, e),

  /** 斜鋒步（普攻）：隱身衝到距目標 3.5 → 寬刀弧；狂暴時 80% 另一個幻象在旁邊補一刀。 */
  slantStep(world, e) {
    const m = slantSpec(e), h = world.hero;
    setCooldown(world, e, "slantStep", m.cooldown);
    const a0 = angleTo(e.x, e.y, h.x, h.y);
    const d = Math.max(4, dist(e.x, e.y, h.x, h.y) - m.standOff);
    const dest = clampRoom(world, e.x + Math.cos(a0) * d, e.y + Math.sin(a0) * d);
    const windup = m.windup / e.attackSpeed;
    startAction(world, e, "slantStep", [
      { name: "channel", seconds: m.channel },
      hiddenMove("dash", Math.max(0.1, d / 60), dest.x, dest.y),
      {
        name: "windup", seconds: windup,
        onStart: (w, self) => {
          const dir = angleToHero(w, self);
          self.dir = dir;
          spawnArea(w, { source: self, shape: { kind: "arc", x: self.x, y: self.y, r: m.radius, dir, halfArc: (m.arcDeg / 2) * DEG }, delay: windup, ...dmg(self, m), style: "ink", tags: { skill: "slantStep" }, knockback: { dist: m.knockback, time: 0.25 }, hitstop: 0.06 });
          if (self.raging && nextFloat(w.rng) < m.phantomChance) {
            const t = w.hero, side = a0 + Math.PI + randRange(w.rng, -45, 45) * DEG;
            const p = clampRoom(w, t.x + Math.cos(side) * 3, t.y + Math.sin(side) * 3);
            const pdir = angleTo(p.x, p.y, t.x, t.y);
            emit(w, "ink.phantom", { x: p.x, y: p.y, dir: pdir, seconds: m.phantomWarn + 0.3, sourceId: self.id });
            spawnArea(w, { source: self, shape: { kind: "arc", x: p.x, y: p.y, r: m.phantomRadius, dir: pdir, halfArc: (m.phantomArcDeg / 2) * DEG }, delay: m.phantomWarn, ...dmg(self, m, m.coef, phantomPower(self)), style: "ink", tags: { skill: "phantomSlash" }, knockback: { dist: m.knockback, time: 0.25 } });
          }
        },
      },
      { name: "recover", seconds: m.recover },
    ]);
  },

  /** 曲線掠步：側向曲線靠近 → 前衝尖刺。 */
  curveStep(world, e) {
    const m = e.moves.curveStep, h = world.hero;
    setCooldown(world, e, "curveStep", m.cooldown);
    const a0 = angleTo(e.x, e.y, h.x, h.y);
    const side = nextFloat(world.rng) < 0.5 ? 1 : -1;
    const step = Math.min(6, Math.max(2, dist(e.x, e.y, h.x, h.y) + 3 - 6));
    const dest = clampRoom(world, e.x + Math.cos(a0 + side * 0.9) * step, e.y + Math.sin(a0 + side * 0.9) * step);
    const moveT = Math.max(0.2, step / m.curveSpeed);
    startAction(world, e, "curveStep", [
      { name: "channel", seconds: m.channel },
      { name: "curve", seconds: moveT, onStart: (w, self, a) => { a.data.sx = self.x; a.data.sy = self.y; self.phasing = true; },
        onTick: (w, self, a) => { const k = 1 - (1 - Math.min(1, a.t / moveT)) ** 5; moveEntity(w, self, a.data.sx + (dest.x - a.data.sx) * k - self.x, a.data.sy + (dest.y - a.data.sy) * k - self.y); },
        onEnd: (w, self) => { self.phasing = false; } },
      {
        name: "aim", seconds: Math.max(0.2, m.wait - moveT) + 0.3,
        onStart: (w, self, a) => {
          a.data.dir = angleToHero(w, self); self.dir = a.data.dir;
          spawnArea(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir: a.data.dir, offset: m.length / 2, length: m.length, width: m.width }, delay: Math.max(0.2, m.wait - moveT) + 0.3 + m.dashTime, ...dmg(self, m), style: "ink", tags: { skill: "curveStep" }, knockback: { dist: m.knockback, dir: a.data.dir, time: 0.25 }, hitstop: 0.06 });
          self.ai.curveDir = a.data.dir;
        },
      },
      { name: "dash", seconds: m.dashTime, onStart: (w, self, a) => { a.data.prev = 0; emit(w, "enemy.dash", { entityId: self.id, dir: self.ai.curveDir, boss: true }); },
        onTick: (w, self, a) => { const k = Math.min(1, a.t / m.dashTime), s = (k - a.data.prev) * m.dash; a.data.prev = k; moveEntity(w, self, Math.cos(self.ai.curveDir) * s, Math.sin(self.ai.curveDir) * s); } },
      { name: "recover", seconds: m.post + 0.3 },
    ]);
  },

  /** 束線刺：追蹤瞄準 → 長突刺，命中拖到終點並暈眩；狂暴另有 4 個幻象補刺。 */
  lineThrust(world, e) {
    const m = e.moves.lineThrust, h = world.hero;
    setCooldown(world, e, "lineThrust", m.cooldown);
    emit(world, "boss.mark", { targetId: h.id, seconds: m.track });
    const thrust = (w, self, x, y, dir, power, phantom) => {
      const len = Math.min(m.length, 60);
      spawnArea(w, {
        source: self, shape: { kind: "rect", x, y, dir, offset: len / 2, length: len, width: m.width }, delay: m.lock, ...dmg(self, m, m.coef, power), style: "boss", tags: { skill: phantom ? "phantomThrust" : "lineThrust" }, hitstop: 0.08,
        onHit: (w2, t) => { const end = clampRoom(w2, x + Math.cos(dir) * Math.min(m.dash, len), y + Math.sin(dir) * Math.min(m.dash, len)); pullTo(w2, t, end.x, end.y, 0.15); applyStatus(w2, t, "stun", { duration: m.stun, source: self }); },
      });
    };
    startAction(world, e, "lineThrust", [
      {
        name: "track", seconds: m.track - m.lock,
        onTick: (w, self) => { self.dir = angleToHero(w, self); },
        onStart: (w, self) => {
          if (!self.raging) return;
          for (let i = 0; i < m.ragePhantoms; i++) schedule(w, 0.5 + i * m.rageGap, (w2) => {
            if (!self.alive) return;
            const p = predictHero(w2, 0.35), a = nextFloat(w2.rng) * Math.PI * 2, d = randRange(w2.rng, 7, 12);
            const q = clampRoom(w2, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 1);
            const dir = angleTo(q.x, q.y, p.x, p.y);
            emit(w2, "ink.phantom", { x: q.x, y: q.y, dir, seconds: 1.35, sourceId: self.id });
            schedule(w2, 1, (w3) => thrust(w3, self, q.x, q.y, dir, phantomPower(self), true));
          });
        },
      },
      {
        name: "lock", seconds: m.lock,
        onStart: (w, self, a) => { const p = predictHero(w, 0.35, predictionStrength(w)); a.data.dir = angleTo(self.x, self.y, p.x, p.y); self.dir = a.data.dir; thrust(w, self, self.x, self.y, a.data.dir, 1, false); },
        onEnd: (w, self, a) => { self.ai.thrustDir = a.data.dir; },
      },
      { name: "dash", seconds: 0.14, onStart: (w, self, a) => { a.data.prev = 0; self.phasing = true; emit(w, "enemy.dash", { entityId: self.id, dir: self.ai.thrustDir, boss: true }); },
        onTick: (w, self, a) => { const k = Math.min(1, a.t / 0.14), s = (k - a.data.prev) * (m.dash - 2); a.data.prev = k; moveEntity(w, self, Math.cos(self.ai.thrustDir) * s, Math.sin(self.ai.thrustDir) * s); },
        onEnd: (w, self) => { self.phasing = false; } },
      { name: "recover", seconds: 1 },
    ]);
  },

  /** 落礫錘：躍起，落在預測點附近，大圓擊飛；狂暴時落地後十字地裂往外擴散。 */
  rockHammer(world, e) {
    const m = e.moves.rockHammer;
    setCooldown(world, e, "rockHammer", m.cooldown);
    const p = clampRoom(world, ...Object.values(predictHero(world, 1.2, predictionStrength(world))), 2);
    const back = angleTo(p.x, p.y, e.x, e.y);
    const land = clampRoom(world, p.x + Math.cos(back) * 2.5, p.y + Math.sin(back) * 2.5, 2);
    const landAt = m.jumpAt + m.airTime;
    spawnArea(world, { source: e, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: landAt, ...dmg(e, m), style: "boss", tags: { skill: "rockHammer" }, knockup: m.knockup, hitstop: 0.1 });
    if (e.raging) {
      m.rageWaves.forEach((d, i) => {
        for (let k = 0; k < 4; k++) {
          const a = back + Math.PI + (k * Math.PI) / 2;
          const q = clampRoom(world, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 0.5);
          spawnArea(world, { source: e, shape: { kind: "circle", x: q.x, y: q.y, r: m.rageRadius }, delay: landAt + 0.3 + i * 0.1, ...dmg(e, m, m.rageCoef), style: "heavy", tags: { skill: "rockCrack" }, knockback: { dist: 3, time: 0.25 }, knockup: 1 });
        }
      });
    }
    startAction(world, e, "rockHammer", [
      { name: "crouch", seconds: m.jumpAt },
      { name: "air", seconds: m.airTime, onStart: (w, self, a) => { a.data.sx = self.x; a.data.sy = self.y; self.invulnUntil = w.tick + ticks(m.airTime); self.phasing = true; self.airborne = true; emit(w, "boss.jump", { entityId: self.id, toX: land.x, toY: land.y }); },
        onTick: (w, self, a) => { const k = Math.min(1, a.t / m.airTime); moveEntity(w, self, a.data.sx + (land.x - a.data.sx) * k - self.x, a.data.sy + (land.y - a.data.sy) * k - self.y); },
        onEnd: (w, self) => { self.phasing = false; self.airborne = false; emit(w, "boss.land", { x: p.x, y: p.y }); } },
      { name: "recover", seconds: m.post + Math.max(0, m.total - landAt - m.post) },
    ]);
  },

  /** 懸鋒（只在狂暴）：不佔動作，5 把浮劍依序落在你附近。 */
  hangingBlades(world, e) {
    const m = e.moves.hangingBlades;
    setCooldown(world, e, "hangingBlades", m.cooldown);
    emit(world, "boss.blades", { entityId: e.id, count: m.count });
    for (let i = 0; i < m.count; i++) {
      schedule(world, m.first + i * m.gap - m.warn * 0.4, (w) => {
        if (!e.alive) return;
        const p = predictHero(w, 1), a = nextFloat(w.rng) * Math.PI * 2, d = nextFloat(w.rng) * 3;
        const q = clampRoom(w, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 0.5);
        spawnArea(w, { source: e, shape: { kind: "circle", x: q.x, y: q.y, r: m.radius }, delay: m.warn, ...dmg(e, m), style: "ink", tags: { skill: "hangingBlade" }, knockback: { dist: m.knockback, time: 0.25 }, hitstop: 0.03 });
      });
    }
  },

  /** 折光列陣（大招）：飛到房間中央，5 波幻象從外圈射出長條。 */
  refractArray(world, e) {
    const m = e.moves.refractArray;
    setCooldown(world, e, "ultimate", m.cooldown);
    const c = center(world);
    const perWave = 6; // 規格 10（外圈 15–29）；本作房間較小，6 道已覆蓋全場（假設）
    const waveT = m.warn + m.gap + 0.4;
    e.invulnUntil = world.tick + ticks(3.5 + m.waves * waveT + 2);
    const phases = [
      { name: "rise", seconds: 0.75, onStart: (w, self) => emit(w, "boss.ultimate", { entityId: self.id, kind: "refractArray" }) },
      hiddenMove("fly", 1.5, c.x, c.y - 2),
      { name: "descend", seconds: 1.25 },
    ];
    for (let wv = 0; wv < m.waves; wv++) {
      phases.push({
        name: "wave", seconds: waveT,
        onStart: (w, self) => {
          const base = nextFloat(w.rng) * Math.PI * 2;
          for (let i = 0; i < perWave; i++) {
            const a = base + (i / perWave) * Math.PI * 2 + randRange(w.rng, -0.2, 0.2);
            const rr = randRange(w.rng, m.ring[0], m.ring[1]);
            const q = clampRoom(w, c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr, 0.8);
            const h = w.hero;
            let tx, ty;
            if (nextFloat(w.rng) < 0.6) { const p = predictHero(w, m.warn, 0.7); const oa = nextFloat(w.rng) * Math.PI * 2, od = nextFloat(w.rng) * 4; tx = p.x + Math.cos(oa) * od; ty = p.y + Math.sin(oa) * od; }
            else { tx = randRange(w.rng, 3, w.room.w - 3); ty = randRange(w.rng, 3, w.room.h - 3); }
            void h;
            const dir = angleTo(q.x, q.y, tx, ty);
            emit(w, "ink.phantom", { x: q.x, y: q.y, dir, seconds: m.warn + 0.3, sourceId: self.id });
            spawnArea(w, {
              source: self, shape: { kind: "rect", x: q.x, y: q.y, dir, offset: m.length / 2 - 0.5, length: m.length, width: m.width }, delay: m.warn, ...dmg(self, m, m.coef, phantomPower(self)), style: "ink", tags: { skill: "refractArray" },
              knockback: { dist: m.knockback, dir, time: 0.5 }, hitstop: 0.05, onHit: (w2, t) => applyStatus(w2, t, "stun", { duration: m.stun, source: self }),
            });
          }
        },
      });
    }
    phases.push({ name: "land", seconds: 2 }, { name: "recover", seconds: 0.75 });
    startAction(world, e, "refractArray", phases, { unstoppable: true });
  },
};

void wrapAngle;
