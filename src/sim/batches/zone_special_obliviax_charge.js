// 空殼巡獵者「幻影攻陣」（規格 At_ChargeSequence → Ready → Spawner → MissileAtk／LinearAtk）與黑曜承影（Mon_Special_ObliviaxHallucination）的 AI。
// 規格：主 AI 沒有派送這招（BOSS_OBLIVIAX.md），所以 zone_special_obliviax.js 的決策鏈不會放它；測試直接呼叫 chargeSequence()。
// 流程：通道 1 → 蓄勢 4.5 秒（護盾 15%，被打破就收勢 Daze 2）→ 隱身 12.58 秒：追逐標記 → 3 波幻軀直衝 → 落到英雄身上 → 5 道擴散環。
// 時間軸用世界時鐘 schedule()（開頭 1.4 秒有過場演出，演出中敵人 AI 暫停但時間軸照走）；每一步都檢查首領還活著、還是同一次施放。

import { emit, ticks, schedule } from "../world.js";
import { dist } from "../geometry.js";
import { dealDamage } from "../combat.js";
import { hitHeroes, standingOf } from "../heroes.js";
import { startCutscene, cameraCue } from "../cutscene.js";
import { createEnemy, startAction, setCooldown, channelOf } from "../enemies/common.js";
import { spawnProjectile } from "../projectiles.js";
import { warnArea, afterEnemy, setVanished, banner, arenaOf } from "./zone_special_kit.js";
import { hero, circle, box, unit, yawToDir, unsignedYaw, sweepTo, predict, intRange, rollRange, inRoom, hit, endProjectileNow } from "./zone_special_obliviax_kit.js";
import { setMode } from "./zone_special_obliviax_moves.js";

const PHANTOM = "enemy.obliviax_phantom";

/**
 * 規格 Spawner 的保護期公式（原樣，含兩個時間欄位相乘）：
 * initDelay＋fsDelay＋ssDelay＋ssAtkInterval×ssAtkCountPerWave×ssWaveInterval＋ssWaveInterval×ssWaveCount＋tsDelay＋tsAtkDelay（單人 12.58）。
 */
export const protectSeconds = (m) => m.initDelay + m.fsDelay + m.ssDelay + m.ssInterval * m.ssPerWave * m.ssWaveInterval + m.ssWaveInterval * m.ssWaves + m.tsDelay + m.tsAtkDelay;

/** 實際時間表（同 obliviax_batch27_reference.mjs chargeTimeline）：從 Spawner 建立算起的秒數。 */
export function chargeTimeline(m, players = 1) {
  const perWave = m.ssPerWave + players - 1;
  const missiles = m.initDelay + m.fsDelay, secondStage = missiles + m.ssDelay;
  const waveLen = perWave * m.ssInterval + m.ssWaveInterval;
  const teleport = secondStage + m.ssWaves * waveLen + m.tsDelay, landing = teleport + m.tsAtkDelay;
  const ringTele = landing + m.ringWait, firstRing = ringTele + m.rings * m.ringTelegraphGap + m.ringPause;
  return {
    perWave, snapshot: m.initDelay, missiles, secondStage, waveLen, teleport, landing, ringTele, firstRing,
    lastRing: firstRing + ((m.rings - 1) * m.ringTelegraphGap) / 2, destroy: firstRing + (m.rings * m.ringTelegraphGap) / 2,
    protect: protectSeconds(m), busy: landing + m.tsPostDelay,
  };
}
/** 第 k 道環（0 起）的內外徑：[7＋3k, 10＋3k]。 */
export const ringRadii = (m, k) => [m.firstRadius + m.ringAdd * k, m.firstRadius + m.ringAdd * (k + 1)];

// ---------------------------------------------------------------- 蓄勢（Ready）

/** 通道 1 → 蓄勢 4.5 秒：護盾＝最大生命 15%；盾被打掉（本作：combat 移除了它）就取消、Daze 2；撐滿就開始幻影攻陣。 */
export function chargeSequence(world, e) {
  const m = e.moves.chargeSequence;
  setCooldown(world, e, "chargeSequence", m.cooldown);
  const ch = channelOf(e, m.channel);
  setMode(e, "charge");
  startAction(world, e, "chargeSequence", [
    { name: "windup", seconds: ch },
    {
      name: "charge", seconds: m.charge,
      onStart: (w, self, a) => {
        const shield = { amount: self.maxHp * m.shieldRatio, until: w.tick + ticks(m.charge), obliviaxCharge: true };
        self.shields.push(shield);
        a.data.shield = shield;
        emit(w, "shield", { targetId: self.id, amount: Math.round(shield.amount) });
        emit(w, "boss.charge", { entityId: self.id, seconds: m.charge });
        cameraCue(w, { focus: { entityId: self.id }, zoom: 1.3, seconds: 1.2 });
        banner(w, "obliviaxPhantom");
      },
      onTick: (w, self, a) => {
        // 規格：盾剩餘 < 0.001 → CancelOngoingChannels（本作：combat.js 把 ≤0.5 的盾移除，看到盾不見了就算破）
        if (!self.shields.includes(a.data.shield) && w.tick < a.data.shield.until) {
          banner(w, "obliviaxShieldBroken");
          emit(w, "enemy.interrupt", { entityId: self.id, action: "chargeSequence" });
          startAction(w, self, "chargeBroken", [{ name: "recover", seconds: m.cancelDaze, onStart: (w2, s) => setMode(s, null), onEnd: (w2, s) => setMode(s, null) }]);
        }
      },
      onEnd: (w, self) => startSpawner(w, self),
    },
  ]);
  return true;
}

// ---------------------------------------------------------------- 隱身與時間表（Spawner）

/** 開始幻影攻陣的時間表（也可以直接呼叫：測試）。回傳 chargeTimeline。 */
export function startSpawner(world, e) {
  const m = e.moves.chargeSequence;
  const T = chargeTimeline(m, standingOf(world)); // 每波 4＋人數−1 道（單人 1）
  const id = (e.ai.chargeSeq = (e.ai.chargeSeq ?? 0) + 1);
  const live = () => e.alive && e.ai.charge?.id === id;
  const center = arenaOf(world); // 規格 Obliviax_BossRoomCenter（沒有就用房間中心）
  e.action = null;
  e.ai.charge = { id, center, start: world.tick, until: world.tick + ticks(T.busy) };
  e.ai.missiles = [];
  // 保護期：不可選取、隱身、無敵、無碰撞、關模型、Daze（到期不延長到最後一環，見規格）
  setVanished(e, true);
  e.invulnUntil = world.tick + ticks(T.protect);
  setMode(e, "vanish");
  emit(world, "enemy.blink", { entityId: e.id, fromX: e.x, fromY: e.y, toX: e.x, toY: e.y });
  // 過場演出（本作設計）：initDelay 1.5 秒內沒有任何判定 → 鎖住英雄 1.4 秒看空殼淡出、看整個獵巢
  startCutscene(world, {
    id: "obliviax.phantom", seconds: 1.4,
    shots: [
      { t: 0, focus: { entityId: e.id }, zoom: 1.45, ease: 0.3 },
      { t: 0.6, focus: { x: center.x, y: center.y }, zoom: 0.8, ease: 0.6 },
      { t: 1.15, focus: "hero", zoom: 1, ease: 0.3 },
    ],
    title: { nameKey: "enemy.obliviax_hunter.phantomTitle", subKey: "enemy.obliviax_hunter.name" },
  });

  // 一段：快照英雄位置（預警）→ 1 秒後在快照處放追逐標記
  let snap = null;
  schedule(world, T.snapshot, (w) => {
    if (!live()) return;
    const h = hero(w);
    if (!h?.alive) return;
    snap = { x: h.x, y: h.y };
    warnArea(w, e, circle(snap.x, snap.y, 1.2), m.fsDelay, "ink");
    emit(w, "boss.mark", { targetId: h.id, seconds: m.fsDelay });
  });
  schedule(world, T.missiles, (w) => { if (live() && snap && hero(w)?.alive) spawnMissile(w, e, snap); });

  // 二段：幻軀直衝（每波 4＋人數−1 道，規格直接改欄位；本作用區域變數）
  schedule(world, T.secondStage, (w) => {
    if (!live()) return;
    const list = [];
    for (let k = 0; k < m.ssWaves; k++) {
      for (let l = 0; l < T.perWave; l++) {
        schedule(w, k * T.waveLen + l * m.ssInterval, (w2) => {
          if (!live()) return;
          if (l === 0) { list.length = 0; for (let i = 0; i < m.ssPoints; i++) list.push(i); } // 每波重填 0…15
          spawnPhantom(w2, e, center, list, l);
        });
      }
    }
  });

  // 三段：落到隨機英雄位置（預警 1.5）→ 圓 r7 2.5×AP
  let target = null;
  schedule(world, T.teleport, (w) => {
    if (!live()) return;
    const h = hero(w); // 規格 SelectRandomAliveHero(fallbackToDead)：單人＝這位英雄
    target = inRoom(w, h.x, h.y, e.r + 0.5);
    emit(w, "enemy.blink", { entityId: e.id, fromX: e.x, fromY: e.y, toX: target.x, toY: target.y });
    e.x = target.x; e.y = target.y;
    hit(w, e, { shape: circle(target.x, target.y, m.firstRadius), delay: m.tsAtkDelay, coef: m.firstCoef, stat: m.firstStat, style: "ink", tag: "obliviaxLanding", hitstop: 0.1 });
  });
  schedule(world, T.protect, (w) => {
    if (!live()) return;
    e.hittable = true; e.phasing = false; e.invulnUntil = 0; // 保護期到：可以被打，但模型要到落地才打開
  });
  schedule(world, T.landing, (w) => {
    if (!live()) return;
    e.hidden = false;
    setMode(e, "land");
    banner(w, "obliviaxLanding");
    emit(w, "boss.land", { x: e.x, y: e.y });
    cameraCue(w, { focus: { entityId: e.id }, zoom: 1.35, seconds: 1.2 });
  });
  // 擴散環：預警每 0.2 秒一道，全部預警後 1 秒，每 0.1 秒一道環判定
  for (let k = 0; k < m.rings; k++) {
    const teleAt = T.ringTele + k * m.ringTelegraphGap, hitAt = T.firstRing + (k * m.ringTelegraphGap) / 2;
    // 預警與命中用同一個敵方時鐘（afterEnemy）：打擊停頓時命中不會比預警填滿早
    schedule(world, teleAt, (w) => {
      if (!live() || !target) return;
      ringWarn(w, e, target, k, hitAt - teleAt);
      afterEnemy(w, e, hitAt - teleAt, (w2) => { if (live()) ringHit(w2, e, target, center, k); });
    });
  }
  schedule(world, T.busy, (w) => {
    if (!live()) return;
    e.ai.charge = null;
    setMode(e, null);
  });
  return T;
}

// ---------------------------------------------------------------- 追逐標記（MissileAtk）

/** 在 initPoint 建立 8 秒的追逐標記：每步朝英雄移動 3 格／秒（外觀用投射物，追蹤＋射程＝8 秒）。 */
function spawnMissile(world, e, at) {
  const m = e.moves.chargeSequence, h = hero(world);
  const proj = spawnProjectile(world, {
    source: e, x: at.x, y: at.y, dir: Math.atan2(h.y - at.y, h.x - at.x), speed: m.missileSpeed, r: m.missileRadius,
    maxDist: m.missileSpeed * m.fsDuration, damage: 0, passWalls: true, pierce: true, style: "inkBolt",
    homingId: h.id, turnRate: 1e6, onHitRaw: () => false,
  });
  // 規格 OnCreate：target.AddData(Ad_ObliviaxMissile{time=now})；同型資料已存在時不覆寫（TryGetData 讀最早那份）
  const book = (e.ai.missileData ??= {});
  if (!book[h.id]) book[h.id] = { time: world.enemyClock };
  e.ai.missiles.push({ proj, targetId: h.id, end: world.enemyClock + ticks(m.fsDuration) });
}

/** 每 tick（首領 preUpdate）：標記碰到目標（半徑 0.25）且距上次傷害 > 0.5 秒 → 0.3×AD；到 8 秒就收掉。 */
export function stepMissiles(world, e) {
  const list = e.ai.missiles;
  if (!list?.length) return;
  const m = e.moves.chargeSequence;
  for (const ms of list.slice()) {
    const h = world.entities.find((x) => x.id === ms.targetId && x.alive);
    if (h && ms.proj.alive && dist(ms.proj.x, ms.proj.y, h.x, h.y) < m.missileRadius + h.r) {
      const book = (e.ai.missileData ??= {});
      const data = book[h.id];
      if (!data) book[h.id] = { time: world.enemyClock }; // 沒有資料的首次接觸只記時間
      else if (world.enemyClock - data.time > ticks(m.missileInterval)) {
        dealDamage(world, { source: e, target: h, base: e.ad * m.missileCoef, type: "physical", tags: { skill: "obliviaxMissile" }, origin: { x: ms.proj.x, y: ms.proj.y }, hitstop: 0 });
        data.time = world.enemyClock;
      }
    }
    if (world.enemyClock >= ms.end || !ms.proj.alive) { endProjectileNow(world, ms.proj); list.splice(list.indexOf(ms), 1); } // 規格：到期當步仍先判定
  }
}

// ---------------------------------------------------------------- 幻軀直衝（黑曜承影＋LinearAtk）

/**
 * 一道幻軀：抽 num＝Range(0, 剩餘數)、RemoveAt(num)，但角度用 num 本身×22.5°（規格原樣，不保證起點不重複）；
 * 起點＝場中心＋方向×20（LinearSweep）。第 l 道對應第 l 位英雄（單人只有 l=0）：預測目標（強度 0.7–1、時距 2.2），
 *   旋轉＝AngleAxis(Vector3.Angle(forward, 方向))——沒有正負號，英雄在左半邊時會鏡像（規格原樣保留）；其他道：往中心 ±20°、LookRotation（正確）。
 * 2.2 秒後 Box 4×40（起點往旋轉方向）2×AD，擊退 1.25 沿 CastInfo 角度（同樣沒有正負號）；幻軀接著往前衝 40 格（0.35 秒）後消失。
 */
export function spawnPhantom(world, e, center, list, l) {
  const m = e.moves.chargeSequence;
  const num = intRange(world, 0, list.length);
  list.splice(num, 1);
  const outDir = yawToDir(num * (360 / m.ssPoints));
  const start = sweepTo(world, center, { x: center.x + Math.cos(outDir) * m.ssRadius, y: center.y + Math.sin(outDir) * m.ssRadius }, 0.45);
  const h = hero(world);
  let lineDir, castYaw;
  if (l < 1 && h?.alive) {
    const p = predict(world, h, m.ssAtkDelay, rollRange(world, m.ssPredict[0], m.ssPredict[1]));
    const u = unit(p.x - start.x, p.y - start.y);
    castYaw = unsignedYaw(Math.atan2(u.y, u.x));
    lineDir = yawToDir(castYaw); // AngleAxis(finalAngle)：鏡像
  } else {
    const back = outDir + Math.PI + rollRange(world, -m.ssYaw, m.ssYaw) * (Math.PI / 180);
    castYaw = unsignedYaw(back);
    lineDir = back; // LookRotation：正確方向
  }
  const knockDir = yawToDir(castYaw);
  // 規格 Visual.spawnDuration＝ssAtkDelay 2.2；本作出生演出只用 0.75 秒（draw_world 的長出動畫只顯示最後 45 tick），之後站著等到 2.2 秒才衝（本作設計）
  const c = createEnemy(world, PHANTOM, start.x, start.y, { scale: { hp: 1, damage: 1 }, mirage: false });
  c.summonerId = e.id; // 首領死了一起消失；不是 boss（不會讓戰鬥結束）
  c.hittable = false; c.phasing = true; c.noDrops = true; c.unstoppable = true; // 規格：不可選取、無敵、無碰撞、不可阻擋
  c.dir = lineDir;
  c.drawFlags = { mode: "rise" };
  c.ai.phantom = { dashAt: world.enemyClock + ticks(m.ssAtkDelay), dir: lineDir, dist: m.lineLength, seconds: m.cloneDash };
  // LinearAtk：以首領為來源（首領的 AD），預警＝實際判定範圍（規格的預警圖位置用未鏡像方向，本作畫實際範圍，假設）
  hit(world, e, {
    shape: box(start.x, start.y, lineDir, m.lineLength / 2, m.lineLength, m.lineWidth), delay: m.ssAtkDelay + m.lineDelay, coef: m.lineCoef, stat: m.lineStat, style: "ink", tag: "obliviaxPhantomLine",
    knockback: { dist: m.lineKnockback, time: m.lineKnockbackTime, dir: knockDir }, hitstop: 0.04,
  });
  return c;
}

/** 黑曜承影的 AI：出生（淡入 2.2 秒）後往前衝 40 格（越地形、0.35 秒）→ 消失。其餘時間什麼都不做。 */
export const obliviaxPhantom = {
  preUpdate(world, c) {
    const P = c.ai.phantom;
    if (!P) return true;
    if (!P.from && world.enemyClock >= P.dashAt) {
      P.from = { x: c.x, y: c.y };
      P.to = inRoom(world, c.x + Math.cos(P.dir) * P.dist, c.y + Math.sin(P.dir) * P.dist, 0.6);
      P.t = 0;
      c.drawFlags = { mode: "dash" };
      emit(world, "ink.phantom", { x: c.x, y: c.y, seconds: P.seconds });
    }
    if (P.from) {
      P.t += 1 / 60;
      const k = Math.min(1, P.t / P.seconds);
      c.x = P.from.x + (P.to.x - P.from.x) * k; c.y = P.from.y + (P.to.y - P.from.y) * k;
      c.moving = true;
      if (k >= 1) despawnPhantom(world, c);
    }
    return true;
  },
  think: () => false,
  act: () => {},
};

/** 幻軀消失（規格 Destroy：不是死亡，不給經驗、不算擊殺）。 */
export function despawnPhantom(world, c) {
  if (!c.alive) return;
  c.alive = false;
  emit(world, "enemy.blink", { entityId: c.id, fromX: c.x, fromY: c.y, toX: c.x, toY: c.y });
}

// ---------------------------------------------------------------- 擴散環

/** 第 k 道環的預警：沿環中線排一圈 r1.5 的小圓（區域判定沒有環形；環寬 3＝直徑），實際命中由 ringHit 精確判斷。 */
function ringWarn(world, e, at, k, seconds) {
  const m = e.moves.chargeSequence;
  const [inner, outer] = ringRadii(m, k), mid = (inner + outer) / 2;
  const n = Math.ceil((2 * Math.PI * mid) / 2.2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    warnArea(world, e, circle(at.x + Math.cos(a) * mid, at.y + Math.sin(a) * mid, (outer - inner) / 2), seconds, "ink");
  }
}

/** 第 k 道環的判定：目標圓與 [內徑, 外徑] 環相交就吃 2×AP（origin＝場中心，規格；沒有跨環去重）。 */
function ringHit(world, e, at, center, k) {
  const m = e.moves.chargeSequence;
  const [inner, outer] = ringRadii(m, k), mid = (inner + outer) / 2;
  const n = Math.ceil((2 * Math.PI * mid) / 6.6);
  for (let i = 0; i < n; i++) { // 外觀：沿環一圈爆點（每 3 顆預警一個）
    const a = (i / n) * Math.PI * 2;
    emit(world, "area.hit", { areaId: 0, shape: circle(at.x + Math.cos(a) * mid, at.y + Math.sin(a) * mid, 1.5), style: "ink", team: e.team, tag: "obliviaxRing" });
  }
  for (const h of hitHeroes(world)) { // 站在這道環上的每一位英雄
    if (!h?.alive) continue;
    const d = dist(at.x, at.y, h.x, h.y);
    if (d + h.r < inner || d - h.r > outer) continue;
    dealDamage(world, { source: e, target: h, base: e.ap * m.ringCoef, type: "magic", tags: { skill: "obliviaxRing" }, origin: { x: center.x, y: center.y }, hitstop: 0.04 });
  }
}
