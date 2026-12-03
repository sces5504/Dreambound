// 曙核守望者的四組技能與「施放實例」：定向光束（BeamAtk）、掃射光陣（BeamBarrage）、追跡雷落（Lightning）、環衛召集（Summon），
//   以及兩者共用的光束子體（Beam：沿角度對旋轉、每 0.025 秒查一次、同一光束對同一人間隔 0.25）。
// 規格的生成器／子體是獨立於首領 AI 的協程（綁施放者死亡）→ 本作用「實例」：每個敵方時鐘 tick 由 zone_special_light.js 的驅動器（schedule 迴圈）推進，
//   所以首領 AI 被過場暫停時，已放出的光束照樣照時間轉動、判定。首領被定住（規格 StartDaze）＝startAction 一個只為了擋住 AI 的動作。
// 呼叫者：zone_special_light.js（AI）、tests/zone_special_light.test.mjs。規格：portable/LIGHT_ELEMENTAL_BEAMS.md、_LIGHTNING.md、_SUMMON.md。

import { isActiveHero } from "../heroes.js";
import { emit, enemiesOf } from "../world.js";
import { angleTo, dist } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { spawnArea, shapeHits, cancelArea } from "../areas.js";
import { dealDamage, addShield } from "../combat.js";
import { createEnemy, startAction, setCooldown, ready, inRange, enemyDamage, walkToward, enemySpeed } from "../enemies/common.js";
import { DEG, clamp, lerp, roll, rollRange, inRoom, pathable, warnArea, strike, banner } from "./zone_special_kit.js";
import { cameraCue } from "../cutscene.js"; // 推鏡（鏡頭離開英雄時給英雄無敵）

export const DT = 1 / 60;
export const easeInQuad = (t) => t * t; // 規格 DewEase 1（EaseInQuad）
const circle = (x, y, r) => ({ kind: "circle", x, y, r });

// ================================================================ 小工具

/**
 * 規格 GameManager.GetPredictionStrength（普通難度曲線；同 src/sim/mirage_skin.js 的 predictionStrength）：抽 x → 分段線性。
 * 本作用模擬主亂數（mirage_skin 用自己的亂數流）。
 */
export function predictionStrength(world) {
  const x = nextFloat(world.rng);
  if (world.lucidFx?.madLife) return world.lucidFx.madLife.base + x * world.lucidFx.madLife.random; // 清醒夢「狂命」
  const pts = [[0, 0], [0.33, 0], [0.921, 0.41], [1, 1]];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0); }
  return 1;
}

/** 規格 PredictPoint_Simple(強度, 時距)：英雄正在移動時往移動方向推 移速×時距×強度；其他目標（召喚物）用原位。 */
export function predictPoint(world, t, delay, strength) {
  if (t.type !== "hero" || !t.moving) return { x: t.x, y: t.y };
  const k = (t.stats?.moveSpeed ?? 5) * (t.currentMoveMultiplier?.(world) ?? 1) * delay * strength, a = t.lastMoveDir ?? 0;
  return { x: t.x + Math.cos(a) * k, y: t.y + Math.sin(a) * k };
}
/** 規格 PredictAngle_Simple：從 (fx, fy) 看預測點的角度（弧度）。 */
export const predictAngle = (world, from, t, delay, strength) => { const p = predictPoint(world, t, delay, strength); return angleTo(from.x, from.y, p.x, p.y); };

/** 規格 Random.insideUnitSphere.Flattened()：單位球內均勻取點後丟掉高度（拒絕取樣，亂數次數不固定）。 */
export function insideSphereFlat(world, mag) {
  for (let i = 0; i < 32; i++) {
    const x = nextFloat(world.rng) * 2 - 1, y = nextFloat(world.rng) * 2 - 1, z = nextFloat(world.rng) * 2 - 1;
    if (x * x + y * y + z * z <= 1) return { x: x * mag, y: z * mag };
  }
  return { x: 0, y: 0 };
}

/** 光束判定矩形：從施放者前方 front 起、長 length、寬 width（規格 Box 1.35×40、offset 20、frontDistance 1.25）。 */
export function beamShape(e, dir) {
  const B = e.params.beam;
  return { kind: "rect", x: e.x, y: e.y, dir, offset: B.front + B.length / 2, length: B.length, width: B.width };
}

/** 「定住」首領（規格 Control.StartDaze）：一個只擋住 AI 的動作；phases 的名稱給繪製器（windup／charge／call → 姿勢）。 */
function daze(world, e, name, phases) {
  startAction(world, e, name, phases.filter((p) => p.seconds > 0));
}
/** 繪製器旗標（drawFlags 進精靈快取鍵：只放少數幾種字串）。 */
export const setMode = (e, mode) => { if (e.drawFlags?.mode !== mode) e.drawFlags = { mode }; };

// ================================================================ 實例（獨立於 AI 的協程，綁施放者死亡）

/**
 * 建立實例：events [{ at 秒, fn(world, inst) }]（依時間觸發；at 0 的當下就觸發）、step(world, dt, inst)（每 tick）、end 秒（到了就結束）。
 * 由 stepInstances 推進；首領死亡時 endInstances 全部丟掉。
 */
export function addInstance(world, e, inst) {
  inst.t = 0; inst.i = 0; inst.done = false;
  inst.events = (inst.events ?? []).slice().sort((a, b) => a.at - b.at);
  (e.ai.instances ??= []).push(inst);
  fire(world, inst);
  return inst;
}
function fire(world, inst) {
  while (!inst.done && inst.i < inst.events.length && inst.events[inst.i].at <= inst.t + 1e-9) inst.events[inst.i++].fn(world, inst);
}
export function stepInstances(world, e, dt = DT) {
  const list = e.ai.instances;
  if (!list?.length) return;
  for (const inst of list.slice()) {
    if (inst.done) continue;
    inst.t += dt;
    fire(world, inst);
    if (!inst.done) inst.step?.(world, dt, inst);
    if (inst.end !== undefined && inst.t >= inst.end - 1e-9 && inst.i >= inst.events.length) finish(world, inst);
  }
  e.ai.instances = e.ai.instances.filter((x) => !x.done);
}
function finish(world, inst) {
  if (inst.done) return;
  inst.done = true;
  inst.onEnd?.(world, inst);
}
export function endInstances(world, e) {
  for (const inst of e.ai.instances ?? []) finish(world, inst);
  e.ai.instances = [];
}

// ================================================================ 光束子體（Ai_Mon_Special_BossLightElemental_Beam）

/**
 * 放一道光束：角度從 fromDeg 依 EaseInQuad 轉到 toDeg（度；直接 Lerp，不取最短弧），持續 duration 秒，傷害 0.85×AP×mult。
 * 畫面：一個不造成傷害、填滿發亮的 holy 判定區，形狀每 tick 跟著角度改（顯示層每幀讀 area.shape）。
 * 判定：建立當下先查一次；之後 age 嚴格 > duration 就銷毀，否則距上次查 ≥ 0.025 秒才查；同一光束對同一目標間隔 ≥ 0.25 才再打（每道光束各自記錄）。
 */
export function spawnBeam(world, e, baseRad, fromDeg, toDeg, duration, mult = 1, tag = "lightBeam") {
  const B = e.params.beam;
  const yaw = (age) => baseRad + lerp(fromDeg, toDeg, easeInQuad(clamp(age / duration, 0, 1))) * DEG;
  const vis = spawnArea(world, { source: e, shape: beamShape(e, yaw(0)), delay: duration + 0.5, damage: 0, visualOnly: true, warn: false, style: "holy" });
  // 填滿的預警（startTick 在過去）＝正在照射的光束
  emit(world, "telegraph", { areaId: vis.id, sourceId: e.id, shape: vis.shape, style: "holy", clock: "enemy", startTick: world.enemyClock - 60, hitTick: world.enemyClock, beam: true });
  const hits = new Map();
  const beam = {
    kind: "beam", age: 0, lastCheck: -Infinity, duration, vis, hits,
    dir: () => yaw(beam.age),
    check(w) {
      beam.lastCheck = beam.age;
      const shape = vis.shape;
      for (const t of enemiesOf(w, e.team)) {
        if (t.type === "area" || !shapeHits(shape, t.x, t.y, t.r)) continue;
        const last = hits.get(t.id);
        if (last !== undefined && beam.age - last < B.hitInterval - 1e-9) continue;
        hits.set(t.id, beam.age);
        dealDamage(w, { source: e, target: t, base: enemyDamage(e, B.coef * mult, B.stat), type: B.stat === "ad" ? "physical" : "magic", element: B.element, tags: { skill: tag }, origin: { x: e.x, y: e.y }, hitstop: 0.02 });
      }
    },
  };
  const solve = () => { const s = vis.shape, d = yaw(beam.age); s.x = e.x; s.y = e.y; s.dir = d; };
  beam.check(world);
  return addInstance(world, e, {
    beam,
    step(w, dt, inst) {
      beam.age += dt;
      if (beam.age > duration + 1e-9) { finish(w, inst); return; }
      solve();
      if (beam.age - beam.lastCheck >= B.checkInterval - 1e-9) beam.check(w);
    },
    onEnd(w) { cancelArea(w, vis); },
  });
}

// ================================================================ 定向光束（At_BeamAtk → BeamAtk_Spawner）

/** 依生命選偏角組：從第一項起，第一個「生命 ≤ 門檻」的（等號通過）；都沒有用最後一項。 */
export function beamAtkAngles(e) {
  const list = e.moves.beamAtk.attacks, f = e.hp / e.maxHp;
  for (const a of list) if (!(f > a.hp)) return a.angles;
  return list[list.length - 1].angles;
}

/** 定向光束：對 40 內每位英雄算預測角＋每個偏角（不去重）；Daze 1.65、預警 0.75 → 每角一道 0.15 秒、×1.35 的光束。 */
export function beamAtk(world, e) {
  const m = e.moves.beamAtk;
  setCooldown(world, e, "beamAtk", m.cooldown);
  const offsets = beamAtkAngles(e);
  const heroes = [world.hero].filter((h) => h?.alive && !h.knockedOut && dist(e.x, e.y, h.x, h.y) <= m.range + h.r);
  const angles = [];
  for (const h of heroes) {
    const a = predictAngle(world, e, h, m.predictDelay, predictionStrength(world));
    for (const o of offsets) angles.push({ base: a, off: o });
  }
  if (!angles.length) return false; // 沒有角度：生成器直接銷毀
  const first = angles[0].base + angles[0].off * DEG;
  e.dir = first; // 規格 Control.Rotate(angles[0])
  daze(world, e, "beamAtk", [{ name: "windup", seconds: m.telegraph }, { name: "cast", seconds: m.daze - m.telegraph }]);
  setMode(e, "aim");
  for (const a of angles) warnArea(world, e, beamShape(e, a.base + a.off * DEG), m.telegraph, "holy");
  addInstance(world, e, {
    events: [{
      at: m.telegraph,
      fn: (w) => {
        setMode(e, "fire");
        for (const a of angles) {
          spawnBeam(w, e, a.base, a.off, a.off, m.duration, m.mult, "lightBeamAtk");
          // 正中那道再補一道白金光柱（boss.sweep 以 0 度掃角＝固定光柱；只放一道，避免震動疊加）
          if (a.off === 0) emit(w, "boss.sweep", { entityId: e.id, x: e.x, y: e.y, start: a.base, sweep: 0, seconds: m.duration + 0.1, length: e.params.beam.length, width: e.params.beam.width });
        }
      },
    }],
    end: m.daze,
  });
  return true;
}

// ================================================================ 掃射光陣（At_BeamBarrage → BeamBarrage）

/** 掃射光陣的時間表：每段 [預警開始, 照射開始, 照射結束, 段後結束]（秒，從生成器開始算），與外層 Daze 長度。 */
export function barrageSchedule(m) {
  let t = 0;
  const phases = m.phases.map((ph) => { const s = { tele: t, beam: t + ph.telegraph, stop: t + ph.telegraph + ph.duration, end: t + ph.telegraph + ph.duration + ph.post }; t = s.end; return s; });
  return { phases, nominal: t, daze: t + m.postDelay };
}

/**
 * 掃射光陣：baseRad＝施放角（規格 info.angle，Cone 施放的預測角）。每段：預警（只畫角度對的起始角）→ 光束依角度對旋轉 → 段後；最後一段也等完才結束。
 * 光束不覆寫 damageMultiplier（＝1）。Daze＝外層 postDelay＋Σ(預警＋持續＋段後)＝19.05 秒。
 */
export function beamBarrage(world, e, baseRad = null) {
  const m = e.moves.beamBarrage, h = world.hero;
  setCooldown(world, e, "beamBarrage", m.cooldown);
  const base = baseRad ?? (h ? predictAngle(world, e, h, m.predictDelay, predictionStrength(world)) : e.dir);
  e.dir = base;
  const plan = barrageSchedule(m);
  daze(world, e, "beamBarrage", [{ name: "barrage", seconds: plan.daze }]);
  banner(world, "lightBarrage");
  cameraCue(world, { focus: "hero", zoom: 0.8, seconds: plan.nominal }); // 跟著英雄、拉遠看整個光陣（本作設計，不鎖操作；鏡頭不離開英雄）
  const events = [];
  m.phases.forEach((ph, k) => {
    const s = plan.phases[k];
    events.push({ at: s.tele, fn: (w) => {
      setMode(e, "aim");
      emit(w, "boss.charge", { entityId: e.id, seconds: ph.telegraph });
      for (const [x] of ph.angles) warnArea(w, e, beamShape(e, base + x * DEG), ph.telegraph, "holy");
    } });
    events.push({ at: s.beam, fn: (w) => {
      setMode(e, "barrage");
      for (const [x, y] of ph.angles) spawnBeam(w, e, base, x, y, ph.duration, 1, "lightBarrage");
    } });
    events.push({ at: s.stop, fn: () => setMode(e, "idle") });
  });
  return addInstance(world, e, { kind: "barrage", base, events, end: plan.nominal });
}

// ================================================================ 追跡雷落（At_Lightning → Lightning_Spawner → Lightning）

/**
 * 追跡雷落：施法 0.25 → 生成器（揭露隱形、Daze 11）：10 發、每 1 秒；每發從 40 內的敵對目標均勻抽一個（整數 Range）、
 * 預測（強度 Random.value、時距 0.8）＋平面化單位球×3；沒有目標沿用上一發（初值＝前方 3）。每發：預警 1.25 秒圓 r3、1.2×AP 魔法光。
 */
export function lightning(world, e) {
  const m = e.moves.lightning;
  setCooldown(world, e, "lightning", m.cooldown);
  daze(world, e, "lightning", [{ name: "charge", seconds: m.channel }, { name: "storm", seconds: m.postDelay + m.count * m.interval }]);
  setMode(e, "storm");
  banner(world, "lightStorm");
  cameraCue(world, { focus: { entityId: e.id }, zoom: 0.9, seconds: 1.4 });
  emit(world, "boss.charge", { entityId: e.id, seconds: m.channel });
  let fall = null;
  const events = [{ at: m.channel, fn: (w) => {
    const h = w.hero;
    if (h && h.stealthUntil > w.tick) h.stealthUntil = w.tick; // 規格 BossMonster.RevealStealthedBeforeSpecialAttack
    fall = inRoom(w, e.x + Math.cos(e.dir) * m.front, e.y + Math.sin(e.dir) * m.front);
  } }];
  for (let i = 0; i < m.count; i++) {
    events.push({ at: m.channel + i * m.interval, fn: (w) => {
      const targets = enemiesOf(w, e.team).filter((t) => t.type !== "area" && dist(e.x, e.y, t.x, t.y) <= m.range + (t.r ?? 0));
      if (targets.length) {
        const t = targets[Math.min(targets.length - 1, Math.floor(nextFloat(w.rng) * targets.length))];
        const p = predictPoint(w, t, m.predictDelay, roll(w)), o = insideSphereFlat(w, m.spread);
        fall = inRoom(w, p.x + o.x, p.y + o.y, 0.5);
      }
      const last = i === m.count - 1;
      strike(w, e, { shape: circle(fall.x, fall.y, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, element: m.element, style: "holy", tag: "lightStorm", unblockable: true,
        onResolve: last ? (w2) => emit(w2, "boss.sealStrike", { x: fall.x, y: fall.y }) : undefined });
    } });
  }
  return addInstance(world, e, { kind: "storm", events, end: m.channel + m.count * m.interval, onEnd: () => setMode(e, "idle") });
}

// ================================================================ 環衛召集（At_Summon → Summon）

/** 規格 entries[i % Length]：找不到的內容 id 改用備援（本作的曙塵）。 */
export const resolveSummon = (world, id, fallback) => (world.content.has(id) ? id : fallback);

/** 場上人口（規格 GameManager.spawnedPopulation：含首領自己）。 */
export const fieldPopulation = (world) => world.entities.filter((x) => x.alive && x.type === "enemy").reduce((s, x) => s + (x.params?.cost ?? 1), 0);

/** 規格 At_Summon.ActiveLogicUpdate：冷卻倍率＝Lerp(0.7, 4, (人口−自身)÷(6×難度人口倍率−自身))（Mathf.Lerp 有 clamp；分母 ≤ 0 時當作滿）。 */
export function summonCooldownMult(world, e) {
  const m = e.moves.summon, P = e.params.cost ?? 2;
  const denom = m.maxPopulation * (m.populationMultiplier ?? 1) * (world.encounter?.scale?.maxPopulation ?? 1) - P; // 規格 difficulty.maxPopulationMultiplier（src/run/difficulty.js）
  const t = denom > 0 ? (fieldPopulation(world) - P) / denom : 1;
  return lerp(m.cdMultEmpty, m.cdMultFull, t);
}
/** 每 tick 推進召喚冷卻：剩餘秒數 −= dt ÷ 倍率（近似：規格 GetCooldownTimeMultiplier 隨時乘在冷卻上）。 */
export function tickSummonCooldown(world, e, dt = DT) {
  if ((e.ai.summonCd ?? 0) <= 0) return;
  e.ai.summonCd = Math.max(0, e.ai.summonCd - dt / summonCooldownMult(world, e));
}
export const summonReady = (e) => (e.ai.summonCd ?? 0) <= 0;

/** 召喚數＝entries 數＋英雄數（excludeDeadPlayers＝false：倒地的英雄也算）。 */
export function summonCount(world, e) {
  const m = e.moves.summon, h = world.hero;
  const heroes = world.heroes.length > 1 ? world.heroes.filter((x) => !x.left && (!m.excludeDead || isActiveHero(x))).length : h && (!m.excludeDead || h.alive) ? 1 : 0; // 多人：每位英雄都算（倒地的也算，除非 excludeDead）
  return m.entries.length + heroes;
}

/** 規格 GetValidAgentDestination_LinearSweep：從英雄往候選點走，停在最後一個可走的位置。 */
function linearSweep(world, from, to, r) {
  let best = pathable(world, from.x, from.y, r) ? { x: from.x, y: from.y } : null;
  const d = dist(from.x, from.y, to.x, to.y), n = Math.max(1, Math.ceil(d / 0.25));
  for (let i = 1; i <= n; i++) {
    const x = from.x + ((to.x - from.x) * i) / n, y = from.y + ((to.y - from.y) * i) / n;
    if (!pathable(world, x, y, r)) break;
    best = { x, y };
  }
  return best ?? inRoom(world, from.x, from.y, 1.5);
}

/**
 * 環衛召集：Daze＝數量×0.35＋6.5；每 0.35 秒一隻（entries 依序循環），出現在英雄身旁 3–5.5 格、面向英雄；
 * 每隻給召喚物護盾（0）與首領自盾 0.075×最大生命（3 秒，各自一面）。召喚物 summonerId＝首領（首領倒下一起倒、不算 boss）、不擲幻膚。
 */
export function summon(world, e) {
  const m = e.moves.summon;
  e.ai.summonCd = m.cooldown;
  const n = summonCount(world, e);
  daze(world, e, "summon", [{ name: "call", seconds: n * m.interval }, { name: "rest", seconds: m.post }]);
  setMode(e, "summon");
  banner(world, "lightSummon");
  emit(world, "boss.charge", { entityId: e.id, seconds: n * m.interval });
  const events = [];
  for (let i = 0; i < n; i++) events.push({ at: i * m.interval, fn: (w) => summonOne(w, e, i) });
  return addInstance(world, e, { kind: "summon", events, end: n * m.interval, onEnd: () => setMode(e, "idle") });
}
export function summonOne(world, e, i) {
  const m = e.moves.summon, h = world.hero;
  const id = resolveSummon(world, m.entries[i % m.entries.length], m.fallback);
  const def = world.content.get(id);
  const r = def.params.radius ?? 0.5;
  const d = rollRange(world, m.distance[0], m.distance[1]); // 規格先算 Random.Range(spawnDistanceRange)
  const a = rollRange(world, 0, Math.PI * 2); // 再取 onUnitSphere.Flattened().normalized（水平方向均勻）
  const anchor = h ? { x: h.x, y: h.y } : { x: e.x, y: e.y };
  const p = linearSweep(world, anchor, inRoom(world, anchor.x + Math.cos(a) * d, anchor.y + Math.sin(a) * d, r + 0.6), r);
  const s = createEnemy(world, id, p.x, p.y, { scale: world.encounter?.scale ?? { hp: 1, damage: 1 }, mirage: false });
  s.summonerId = e.id; // 首領倒下時一起倒（不要標 boss）
  s.dir = angleTo(p.x, p.y, anchor.x, anchor.y);
  emit(world, "enemy.summon", { entityId: s.id });
  warnArea(world, e, circle(p.x, p.y, r + 0.9), def.params.spawnTime ?? 0.75, "holy"); // 落地光環（規格 spawnEffectOnGround；只是畫面，召喚物出生期間）
  if (m.summonShield > 0) addShield(world, s, s.maxHp * m.summonShield, m.summonShieldTime);
  addShield(world, e, e.maxHp * m.selfShield, m.selfShieldTime);
  return s;
}

// ================================================================ 召喚備援：曙塵（本作設計）

export const lightMote = {
  preUpdate() { return false; },
  think() { return false; },
  act(world, e, dt) {
    if (e.action) return;
    const h = world.hero, m = e.moves.pulse;
    e.hover = true;
    if (!h?.alive) return;
    if (inRange(world, e, m.range) && ready(world, e, "pulse")) {
      setCooldown(world, e, "pulse", m.cooldown);
      startAction(world, e, "pulse", [{ name: "windup", seconds: m.delay, onStart: (w, self) => strike(w, self, { shape: circle(self.x, self.y, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, element: m.element, style: "holy", tag: "lightMote" }) }, { name: "recover", seconds: m.post }]);
      return;
    }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 0.8);
  },
};

export const MOVES = { beamAtk, beamBarrage, lightning, summon };
