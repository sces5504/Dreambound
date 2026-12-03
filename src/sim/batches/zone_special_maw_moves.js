// 暮顎吞誓者的招式（上）：普攻雙段裂擊、暗羽換位、裂影刺、燼柱飛種、遠近散羽、聚束獵射、連鎖曜爆、交錯裂弧。
// 每個函式＝一次施放（設冷卻、開始動作或時間軸）；誰在什麼時候放由 zone_special_maw.js 的技能表 AI 決定。數值在 content/batches/zone_special_maw.js 的 moves。
// 規格：portable/MAW_ATTACK.md、MAW_SHADOW_WALK.md、MAW_DARK_SPEAR.md、MAW_PILLAR_OF_FLAME.md、MAW_SCATTER_SHOT.md、MAW_PRECISION_SHOT.md、MAW_CHAIN_REACTION.md、MAW_ANNIHILATION_STANCE.md。
// 判定一律先有預警（spawnArea／warnArea 畫出形狀與倒數），保留規格的前搖與命中時刻；衝刺攻擊的離散掃掠以「起點到終點的聯集矩形」近似。

import { emit, enemiesOf } from "../world.js";
import { angleTo, dist } from "../geometry.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage, heal } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { startAction, setCooldown, channelOf, postOf, enemyDamage } from "../enemies/common.js";
import { DEG, easeOutQuad, easeInOutQuad, linear, lerp, clamp, roll, rollRange, insideCircle, inRoom, randomArenaPoint, warnArea, afterEnemy, movePhase, displace, useCharge, addMover, cancel, banner } from "./zone_special_kit.js";
import { hero, face, circle, box, along, intRange, randomDir, predict, zone, lockCooldown, releaseCooldown, setForm, resetForm } from "./zone_special_maw_kit.js";
import { cameraCue } from "../cutscene.js"; // 推鏡（鏡頭離開英雄時給英雄無敵）

// ================================================================ 普攻：雙段裂擊（At_Atk）

/** 通道 0.7 → 第一段衝 2 格（1×AD 暗、不擊退）；第一段通道結束就開始第二段通道 0.3 → 衝 3 格（1.5×AD 暗、沿施放方向擊退 2.5）；Daze 0.4。 */
export function atk(world, e) {
  const m = e.moves.atk, h = hero(world);
  setCooldown(world, e, "atk", m.cooldown);
  face(e, h.x, h.y);
  const dir = e.dir, c1 = channelOf(e, m.first), c2 = channelOf(e, m.second);
  const sweep = (x, y, dash) => box(x, y, dir, m.offset + dash / 2, m.length + dash, m.width);
  zone(world, e, { shape: sweep(e.x, e.y, m.firstDash), delay: c1 + m.grace, coef: m.firstCoef, stat: m.stat, element: m.element, style: "ink", tag: "mawAtk1", hitstop: 0.04 });
  startAction(world, e, "atk", [
    { name: "windup", seconds: c1 },
    movePhase("dash", m.dashTime, (w, self) => along(w, self.x, self.y, dir, m.firstDash), linear, {
      onStart: (w, self) => {
        // 第二段預警：從第一段的名目終點量（規格：第二段通道在第一段通道完成時就開始，不等衝刺結束）
        const p = along(w, self.x, self.y, dir, m.firstDash);
        zone(w, self, { shape: sweep(p.x, p.y, m.secondDash), delay: c2 + m.grace, coef: m.secondCoef, stat: m.stat, element: m.element, style: "ink", tag: "mawAtk2", knockback: { dist: m.knockback, time: m.knockbackTime, dir }, hitstop: 0.06 });
      },
    }),
    { name: "windup", seconds: Math.max(1 / 60, c2 - m.dashTime) },
    movePhase("dash", m.dashTime, (w, self) => along(w, self.x, self.y, dir, m.secondDash), linear),
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

// ================================================================ 暗羽換位（At_ShadowWalk，主 AI 在技能表之前判定）

/** 通道 0.3：不可碰撞（沒有無敵）、朝目標偏轉 −29…30° 位移 4.5 格；之後每 0.075 秒落一根暗羽（共 7）：預警 0.35 → 0.12 秒後圓 r1.5 0.8×AP 物理暗。 */
export function shadowWalk(world, e) {
  const m = e.moves.shadowWalk, h = hero(world);
  useCharge(world, e, "shadowWalk", m.cooldown);
  const yaw = intRange(world, m.yawMin, m.yawMax + 1) * DEG; // 規格 Random.Range(30, −30) 整數重載＝−29…30
  const dir = angleTo(e.x, e.y, h.x, h.y) + yaw;
  const dest = along(world, e.x, e.y, dir, m.dashDis, 1 + e.r);
  emit(world, "enemy.blink", { entityId: e.id, fromX: e.x, fromY: e.y, toX: dest.x, toY: dest.y, style: "ink" });
  startAction(world, e, "shadowWalk", [
    movePhase("dash", m.initDelay, dest, easeInOutQuad, { phasing: true, onStart: (w, self) => { self.alpha = 0.45; }, onEnd: (w, self) => { self.alpha = undefined; } }),
    {
      name: "volley", seconds: m.count * m.interval,
      onStart: (w, self) => { for (let i = 0; i < m.count; i++) { if (i === 0) featherDrop(w, self); else afterEnemy(w, self, i * m.interval, (w2) => featherDrop(w2, self)); } },
    },
  ], { unstoppable: true });
}
function featherDrop(world, e) {
  const m = e.moves.shadowWalk, h = hero(world);
  // 規格：先抽備用點（場地隨機點＋平面單位球×2），有目標才換成預測點＋單位球×6（備用點的亂數照樣耗掉）
  const fb = randomArenaPoint(world), o = insideCircle(world, m.fallbackSpread);
  let p = inRoom(world, fb.x + o.x, fb.y + o.y);
  if (h?.alive && enemiesOf(world, e.team).length) {
    const q = predict(world, h, m.delay, rollRange(world, m.predict[0], m.predict[1])), s = insideCircle(world, m.spread);
    p = inRoom(world, q.x + s.x, q.y + s.y);
  }
  zone(world, e, { shape: circle(p.x, p.y, m.radius), delay: m.delay + m.dmgDelay, coef: m.coef, stat: m.stat, type: m.type, element: m.element, style: "ink", tag: "mawFeather", hitstop: 0 });
}

// ================================================================ 裂影刺（At_DarkSpear）

/** 通道 0.65 → 衝 5 格（0.2 秒）掃 Box 2.5×10：1.8×AD 暗、暈眩 0.55，命中者被拉到刺擊軸線上（名目終點的前方投影＋0.35 隨機）；收 0.5。 */
export function darkSpear(world, e) {
  const m = e.moves.darkSpear, h = hero(world);
  setCooldown(world, e, "darkSpear", m.cooldown);
  face(e, h.x, h.y);
  const dir = e.dir, ch = channelOf(e, m.channel), fx = Math.cos(dir), fy = Math.sin(dir);
  const dashDest = { x: e.x + fx * m.dash, y: e.y + fy * m.dash }; // 規格：名目終點（未經導航校正）
  zone(world, e, {
    shape: box(e.x, e.y, dir, m.offset + m.dash / 2, m.length + m.dash, m.width), delay: ch + m.grace, coef: m.coef, stat: m.stat, element: m.element, style: "ink", tag: "mawSpear", hitstop: 0.06,
    onHit: (w, t) => {
      if (t.unstoppable) return; // 規格：CC 免疫只略過暈眩與位移
      applyStatus(w, t, "stun", { duration: m.stun, source: e });
      const num = (t.x - dashDest.x) * fx + (t.y - dashDest.y) * fy, j = insideCircle(w, m.jitter);
      const end = inRoom(w, dashDest.x + fx * num + j.x, dashDest.y + fy * num + j.y);
      displace(w, t, end.x, end.y, m.displace);
    },
  });
  startAction(world, e, "darkSpear", [
    { name: "windup", seconds: ch },
    movePhase("dash", m.dashTime, inRoom(world, dashDest.x, dashDest.y, 1 + e.r), easeOutQuad), // 規格 ease 2（假設 EaseOutQuad）
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

// ================================================================ 燼柱飛種（At_PillarOfFlame）

/** 通道 0.5 → 5 顆種火同時飛出（飛行 0.5＋0.2×i 秒），落點圓 r3.125：抵達 0.05 秒後 2.25×AP 火、擊飛 1；收 1。 */
export function pillarOfFlame(world, e) {
  const m = e.moves.pillarOfFlame, h = hero(world);
  setCooldown(world, e, "pillarOfFlame", m.cooldown);
  const aim = predict(world, h, m.channel); // At predictionSettings.type 2：朝預測位置施放（強度 1，假設）
  face(e, aim.x, aim.y);
  const ch = channelOf(e, m.channel);
  startAction(world, e, "pillarOfFlame", [
    { name: "windup", seconds: ch, onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, seconds: ch }), onEnd: (w, self) => seeds(w, self) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}
function seeds(world, e) {
  const m = e.moves.pillarOfFlame;
  const dir = e.dir, fx = Math.cos(dir), fy = Math.sin(dir), rx = -fy, ry = fx; // right＝前方轉 90°
  const bx = e.x + fx * (m.step + 1), by = e.y + fy * (m.step + 1);
  const hand = { x: e.x + rx * 0.7, y: e.y + ry * 0.7 }; // 規格起點 Visual.RightHand（本作：身體右側 0.7 格）
  let side = 1;
  for (let i = 0; i < m.count; i++) {
    let px = bx + fx * m.step * i, py = by + fy * m.step * i;
    if (i > 0) { const dev = rollRange(world, 0, m.deviation) * side; px += rx * dev; py += ry * dev; }
    side = -side;
    const p = inRoom(world, px, py);
    const dur = m.duration + m.interval * i, d = Math.max(0.1, dist(hand.x, hand.y, p.x, p.y));
    spawnProjectile(world, { source: e, x: hand.x, y: hand.y, dir: angleTo(hand.x, hand.y, p.x, p.y), speed: d / dur, maxDist: d, r: 0.2, passWalls: true, style: "bossBolt", onHitRaw: () => false }); // 飛行中不碰撞（canCollideMidFlight=0），只是外觀
    zone(world, e, { shape: circle(p.x, p.y, m.radius), delay: dur + m.delay, coef: m.coef, stat: m.stat, element: m.element, knockup: m.knockup, style: "danger", tag: "mawPillar", hitstop: 0.04 });
  }
}

// ================================================================ 遠近散羽（At_ScatterShot）

/** random < 0.5 遠射（通道 1.1、±40.5°、射程 18、2×AD）否則近射（通道 0.65、±30°、射程 8、1.5×AD、冷卻改 8.5）；五發首撞即毀；收 1.15。 */
export function scatterShot(world, e) {
  const m = e.moves.scatterShot, h = hero(world);
  lockCooldown(world, e, "scatterShot", 4);
  const long = roll(world) < m.longChance;
  const spec = long ? m.long : m.short, cast = channelOf(e, long ? m.castLong : m.castShort);
  const maxA = m.maxAngle * (long ? m.longAngleMul : 1); // 規格：maxAngle *= 1.35（本作每次從資料讀，不累乘：假設沒有池化重用）
  face(e, h.x, h.y);
  const dir = e.dir, sx = e.x + Math.cos(dir) * m.front, sy = e.y + Math.sin(dir) * m.front;
  const angles = Array.from({ length: m.shots }, (_, j) => dir + lerp(-maxA, maxA, j / (m.shots - 1)) * DEG);
  for (const a of angles) warnArea(world, e, box(sx, sy, a, spec.dist / 2, spec.dist, spec.r * 2), cast, "ink");
  startAction(world, e, "scatterShot", [
    {
      name: "windup", seconds: cast,
      onEnd: (w, self) => {
        const dmg = enemyDamage(self, spec.coef, m.stat);
        for (const a of angles) spawnProjectile(w, { source: self, x: sx, y: sy, dir: a, speed: spec.speed, maxDist: spec.dist, r: spec.r, passWalls: true, damage: dmg, type: "physical", element: m.element, knockback: { dist: spec.knockback, time: m.knockbackTime }, style: "blade", tags: { skill: long ? "mawScatterLong" : "mawScatter" }, hitstop: 0.03 });
      },
    },
    { name: "recover", seconds: postOf(e, m.post), onEnd: (w, self) => releaseCooldown(w, self, "scatterShot", long ? m.cooldown : m.shortCooldown) },
  ], { onInterrupt: (w, self) => releaseCooldown(w, self, "scatterShot", long ? m.cooldown : m.shortCooldown) }); // 被打斷：冷卻馬上開始算（不等保險計時）
}

// ================================================================ 聚束獵射（At_PrecisionShot）

/**
 * 換「聚束」形態瞄準 2.5 秒：瞄準線追著預測點轉（轉速 80×Lerp(5,1,距離/4) 度／秒，自身再平滑 0.1 秒）→ Daze 0.5，沿平滑後角度射出穿透光栓：
 * 2.5×AP 魔法、擊退 3、暈眩 1。判定：射出瞬間沿線矩形（寬 2×r1）0.05 秒後一次結算（彈速 200，本作的離散彈體會跳過目標）。
 */
export function precisionShot(world, e) {
  const m = e.moves.precisionShot, h = hero(world);
  lockCooldown(world, e, "precisionShot", m.aim + m.post + 2);
  setForm(world, e, "hunter", m.aim + m.post);
  banner(world, "mawPrecision");
  const start = angleTo(e.x, e.y, h.x, h.y);
  e.ai.aim = { desired: start, current: start, pv: rollRange(world, m.predict[0], m.predict[1]) };
  e.dir = start;
  startAction(world, e, "precisionShot", [
    {
      name: "track", seconds: m.aim,
      onStart: (w, self, a) => {
        const shape = box(self.x, self.y, start, m.front + m.dist / 2, m.dist, m.r * 2);
        a.data.area = warnArea(w, self, shape, m.aim, "aim");
        addMover(self, { area: a.data.area, step: (w2, dt) => trackAim(w2, self, shape, dt) });
      },
      onEnd: (w, self, a) => {
        cancel(w, a.data.area);
        const dir = self.ai.aim.current;
        self.dir = dir;
        zone(w, self, { shape: box(self.x, self.y, dir, m.front + m.dist / 2, m.dist, m.r * 2), delay: 0.05, warn: false, coef: m.coef, stat: m.stat, stun: m.stun, knockback: { dist: m.knockback, time: m.knockbackTime, dir }, style: "aim", tag: "mawPrecision", hitstop: 0.08 });
        spawnProjectile(w, { source: self, x: self.x + Math.cos(dir) * m.front, y: self.y + Math.sin(dir) * m.front, dir, speed: m.speed, maxDist: m.dist, r: m.r, passWalls: true, pierce: true, style: "bossBolt", onHitRaw: () => false });
        cameraCue(w, { focus: { entityId: self.id }, zoom: 1.2, seconds: 0.5 });
      },
    },
    { name: "recover", seconds: postOf(e, m.post), onEnd: (w, self) => { resetForm(self); releaseCooldown(w, self, "precisionShot"); } },
  ], { unstoppable: true });
}
/** 瞄準一步：目標預測角 → MoveTowardsAngle（距離越近轉越快）→ 自身 SmoothDamp（以指數平滑近似）。 */
function trackAim(world, e, shape, dt) {
  const m = e.moves.precisionShot, t = hero(world), aim = e.ai.aim;
  if (t?.alive) {
    const d = dist(e.x, e.y, t.x, t.y);
    const p = predict(world, t, Math.max(0, d - m.front) / m.speed, aim.pv);
    const want = angleTo(e.x, e.y, p.x, p.y);
    const speed = m.rotSpeed * lerp(m.maxMult, m.minMult, d / m.threshold) * DEG * dt;
    const diff = Math.atan2(Math.sin(want - aim.desired), Math.cos(want - aim.desired));
    aim.desired += clamp(diff, -speed, speed);
  }
  const d2 = Math.atan2(Math.sin(aim.desired - aim.current), Math.cos(aim.desired - aim.current));
  aim.current += d2 * Math.min(1, dt / m.smooth);
  e.dir = aim.current;
  shape.x = e.x; shape.y = e.y; shape.dir = aim.current;
}

// ================================================================ 連鎖曜爆（At_ChainReaction）

/** 等 0.5 → 定點（18 內目標預測 1 秒＋隨機方向×0–4）→ 預警 1 秒 → Daze 1.5 同時建立 r5.5 的 15 跳光爆（每 0.4 秒 0.35×AP）；首領在圈內時每跳回血。 */
export function chainReaction(world, e) {
  const m = e.moves.chainReaction;
  lockCooldown(world, e, "chainReaction", m.startDelay + m.cast + m.post + 2);
  setForm(world, e, "radiant", m.startDelay + m.cast + m.post);
  banner(world, "mawChain");
  startAction(world, e, "chainReaction", [
    {
      name: "windup", seconds: m.startDelay,
      onEnd: (w, self, a) => {
        const h = hero(w);
        let p = { x: self.x, y: self.y };
        if (h?.alive && dist(self.x, self.y, h.x, h.y) <= m.maxRange) p = predict(w, h, m.cast);
        const o = randomDir(w, rollRange(w, 0, m.deviation));
        a.data.point = inRoom(w, p.x + o.x, p.y + o.y);
        face(self, a.data.point.x, a.data.point.y);
        warnArea(w, self, circle(a.data.point.x, a.data.point.y, m.radius), m.cast, "ink");
      },
    },
    { name: "charge", seconds: m.cast, onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, seconds: m.cast }) },
    {
      name: "recover", seconds: postOf(e, m.post),
      onStart: (w, self, a) => chainField(w, self, a.data.point),
      onEnd: (w, self) => { resetForm(self); releaseCooldown(w, self, "chainReaction"); },
    },
  ]);
}
/** 光爆場：第 0 跳立刻、之後每 0.4 秒（共 15 跳，0–5.6 秒）；每跳獨立查圈內敵人數，首領也在圈內才回 缺少生命×0.02×人數。 */
export function chainField(world, e, p) {
  const m = e.moves.chainReaction, life = m.interval * (m.ticks - 1) + 0.2;
  e.ai.fieldUntil = Math.max(e.ai.fieldUntil ?? 0, world.enemyClock + Math.round(life * 60)); // 落星災陣的電影運鏡會避開這段時間
  emit(world, "ink.zone", { x: p.x, y: p.y, r: m.radius, seconds: life });
  warnArea(world, e, circle(p.x, p.y, m.radius), life, "ink"); // 持續範圍（倒數＝剩餘時間）
  const tick = (w) => {
    const shape = circle(p.x, p.y, m.radius);
    zone(w, e, {
      shape, delay: 0, coef: m.coef, stat: m.stat, element: m.element, style: "ink", tag: "mawChain", tags: { dot: true }, hitstop: 0,
      onResolve: (w2, victims) => {
        const num = victims.filter((t) => t.alive).length;
        if (num > 0 && dist(e.x, e.y, p.x, p.y) <= m.radius + e.r) heal(w2, e, (e.maxHp - e.hp) * m.heal * num, "mawChain");
      },
    });
  };
  tick(world);
  for (let k = 1; k < m.ticks; k++) afterEnemy(world, e, k * m.interval, tick);
}

// ================================================================ 交錯裂弧（At_AnnihilationStance）

/**
 * 換「裂弧」形態，通道 2.2：等 0.5 後 6 輪每 0.15 秒定一個角度（random > 0.5 隨機方向，否則預測；再偏 ±15°）並畫出整條裂弧路徑；
 * 通道完成 → Daze 1.5，每 0.15 秒左右交替射出裂弧（速 80 減速到 5、r2.8、穿透）2×AP 暗，只打首領前方半空間；最後再等 0.6。
 */
export function annihilation(world, e) {
  const m = e.moves.annihilation;
  lockCooldown(world, e, "annihilation", m.channel + m.post + 2);
  setForm(world, e, "stance", m.channel + m.post);
  banner(world, "mawAnnihilation");
  cameraCue(world, { focus: { entityId: e.id }, zoom: 1.35, seconds: m.channel });
  const angles = [];
  const pick = (w, self, i) => {
    const h = hero(w);
    if (!h?.alive) return; // 規格：沒有目標就不加角度
    let a;
    if (roll(w) > m.randomChance) a = rollRange(w, 0, Math.PI * 2); // 等號 0.5 走預測
    else {
      const delay = Math.max(0, m.channel - (m.startDelay + m.interval * i) - m.interval * i); // 規格：castDuration − 已過時間 − interval×i
      const travel = Math.max(0, dist(self.x, self.y, h.x, h.y) - m.front) / m.speed;
      const p = predict(w, h, delay + travel, rollRange(w, m.predict[0], m.predict[1]));
      a = angleTo(self.x, self.y, p.x, p.y);
    }
    a += rollRange(w, -m.yawJitter, m.yawJitter) * DEG;
    angles[i] = a;
    const until = m.channel - (m.startDelay + m.interval * i) + m.interval * i; // 到這一發射出為止
    warnArea(w, self, box(self.x, self.y, a, m.front + m.dist / 2, m.dist, m.r * 2), until, "ink");
  };
  startAction(world, e, "annihilation", [
    { name: "windup", seconds: m.channel, onStart: (w, self) => { for (let i = 0; i < m.count; i++) afterEnemy(w, self, m.startDelay + m.interval * i, (w2) => pick(w2, self, i)); } },
    {
      name: "volley", seconds: m.interval * m.count,
      onStart: (w, self) => { for (let j = 0; j < m.count; j++) { if (j === 0) fireArc(w, self, angles, j); else afterEnemy(w, self, m.interval * j, (w2) => fireArc(w2, self, angles, j)); } },
    },
    { name: "recover", seconds: Math.max(0.05, m.post - m.interval * m.count), onEnd: (w, self) => { resetForm(self); releaseCooldown(w, self, "annihilation"); } },
  ], { onInterrupt: (w, self) => { resetForm(self); releaseCooldown(w, self, "annihilation"); } }); // 被打斷：變回原形、冷卻馬上開始算
}
function fireArc(world, e, angles, j) {
  const m = e.moves.annihilation, a = angles[j];
  if (a === undefined) return; // 規格：角度沒填滿時不補方向
  e.dir = a;
  e.drawFlags = { form: "stance", side: j % 2 ? "right" : "left" }; // 左右交替（只影響外觀鏡像）
  const fx = Math.cos(a), fy = Math.sin(a), ox = e.x, oy = e.y;
  const base = enemyDamage(e, m.coef, m.stat);
  let proj = null;
  proj = spawnProjectile(world, {
    source: e, x: e.x + fx * m.front, y: e.y + fy * m.front, dir: a, speed: m.speed, maxSpeed: m.speed, accel: -m.accel, minSpeed: m.minSpeed, maxDist: m.dist, r: m.r, pierce: true, passWalls: true, style: "inkBolt",
    onHitRaw: (w, t) => {
      // 規格：Dot(施放方向, 目標−首領當時位置) ≥ 0 才算（背後直接略過，之後轉到前方也不會再被這枚打到）
      if ((t.x - (e.alive ? e.x : ox)) * fx + (t.y - (e.alive ? e.y : oy)) * fy < 0) return false;
      dealDamage(w, { source: e, target: t, base, type: "magic", element: m.element, tags: { skill: "mawAnnihilation" }, origin: { x: proj.x, y: proj.y }, dir: a, hitstop: 0.04 });
      return true;
    },
  });
}

export const MOVES_A = { atk, shadowWalk, darkSpear, pillarOfFlame, scatterShot, precisionShot, chainReaction, annihilation };
