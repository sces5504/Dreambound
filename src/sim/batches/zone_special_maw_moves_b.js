// 暮顎吞誓者的招式（下）：棘契伴獸（含伴獸 AI）、噬回燼場、落星災陣、暗羽過載，以及規格有配置但主 AI 不派送的追點吞咬、越身連斬。
// 規格：portable/MAW_MOONLIGHT_PACT.md、MAW_PURGATORY.md、MAW_CATACLYSM.md、MAW_SHADOW_OVERDRIVE.md、MAW_CHOMP.md、MAW_SLICE_THROAT.md。
// 只封技能與普攻、可以走路的招（落星災陣、暗羽過載）用「施放鎖＋敵方時鐘時間軸」，不開長動作；移速／護甲／AP／形態的還原走 kit 的到期表（preUpdate 收回）。

import { emit, enemiesOf, ticks } from "../world.js";
import { angleTo, dist } from "../geometry.js";
import { spawnProjectile } from "../projectiles.js";
import { shapeHits } from "../areas.js";
import { dealDamage, heal, addShield } from "../combat.js";
import { hitHeroes, playersOf } from "../heroes.js";
import { startCutscene, cameraCue } from "../cutscene.js";
import { createEnemy, startAction, setCooldown, channelOf, postOf, enemyDamage, inRange, ready, walkToward, enemySpeed } from "../enemies/common.js";
import { DEG, easeOutQuad, easeInOutQuad, lerp, roll, rollRange, insideCircle, arenaOf, inRoom, pathable, warnArea, afterEnemy, movePhase, displace, useCharge, banner, cancel } from "./zone_special_kit.js";
import {
  hero, face, circle, arc, box, along, intRange, randomDir, roundEven, predict, zone, lockCast, lockCooldown, releaseCooldown, setForm, resetForm, timed, addThing, endProjectileNow,
} from "./zone_special_maw_kit.js";

const special = (world) => world.encounter?.scale?.specialSkill ?? 0.25; // 規格 GetSpecialSkillChanceMultiplier（難度表 specialSkill）

// ================================================================ 棘契伴獸（At_MoonlightPact：冷卻與施放都鎖到伴獸死亡）

/** 不可阻擋 2 秒、換「棘契」形態；0.75 秒後在身旁召喚伴獸（AD／AP 同步首領）；1.25 秒後變回。伴獸死亡（preUpdate 偵測）才開始 20 秒冷卻。 */
export function moonlightPact(world, e) {
  const m = e.moves.moonlightPact;
  lockCooldown(world, e, "moonlightPact", 9999); // 解鎖在 preUpdate：伴獸死亡時
  setForm(world, e, "pact", m.summonDelay + m.post);
  banner(world, "mawPact");
  startAction(world, e, "moonlightPact", [
    {
      name: "charge", seconds: m.summonDelay,
      onStart: (w, self, a) => {
        // 規格 GetGoodRewardPosition(caster.agentPosition)：本作取身旁 2–3.5 格的可走點（假設）
        let p = null;
        for (let i = 0; i < 12 && !p; i++) {
          const o = randomDir(w, rollRange(w, m.near[0], m.near[1]));
          const q = inRoom(w, self.x + o.x, self.y + o.y, 1.5);
          if (pathable(w, q.x, q.y, 0.8)) p = q;
        }
        a.data.point = p ?? inRoom(w, self.x, self.y + 2);
        warnArea(w, self, circle(a.data.point.x, a.data.point.y, 1.2), m.summonDelay, "aim");
        emit(w, "boss.charge", { entityId: self.id, seconds: m.summonDelay });
      },
      onEnd: (w, self, a) => summonBeast(w, self, a.data.point),
    },
    { name: "recover", seconds: m.post, onEnd: (w, self) => resetForm(self) },
  ], { unstoppable: true });
}
export function summonBeast(world, e, p) {
  const m = e.moves.moonlightPact;
  const b = createEnemy(world, m.summon, p.x, p.y, { scale: world.encounter?.scale ?? { hp: 1, damage: 1 }, mirage: false });
  b.summonerId = e.id; // 首領倒下時一起倒（不要標 boss）
  b.ad = e.ad; b.ap = e.ap; // 規格 Summon：施放者 AD／AP 同步成平值加成（prefab 是 0）
  b.dir = intRange(world, 0, 360) * DEG;
  b.hover = true; // 懸浮：靜止時也輪播影格（繪製器）
  e.ai.pact = b.id;
  emit(world, "enemy.summon", { entityId: b.id });
  cameraCue(world, { focus: { entityId: b.id }, zoom: 1.35, seconds: 1.1 });
  return b;
}

/** 伴獸 AI：5 格內有英雄（或自己受過傷）就追擊並用棘契爪擊；否則跟著首領走。AD／AP 每 tick 同步首領（落星災陣的 AP 加成會帶過來）。 */
export const mawPactBeast = {
  preUpdate(world, e) {
    const boss = world.entities.find((x) => x.id === e.summonerId && x.alive);
    if (boss) { e.ad = boss.ad; e.ap = boss.ap; }
    const h = hero(world);
    if (!e.ai.aggro && h?.alive && (dist(e.x, e.y, h.x, h.y) <= e.params.aggroRange + h.r || e.hp < e.maxHp)) e.ai.aggro = true;
    return false;
  },
  think() { return false; },
  act(world, e, dt) {
    const h = hero(world), m = e.moves.atk;
    if (e.ai.aggro && h?.alive) {
      if (inRange(world, e, m.range) && ready(world, e, "atk")) return beastAtk(world, e);
      return walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 0.6);
    }
    const boss = world.entities.find((x) => x.id === e.summonerId && x.alive);
    if (boss) walkToward(world, e, boss.x, boss.y, enemySpeed(world, e), dt, e.params.followDistance);
  },
};
/** 棘契爪擊（At_MoonlightPact_Atk）：通道 0.75 → 0.05 秒後 Box 4×3（offset 1.5）1×AP（伴獸自己的 AP）；收 0.5。 */
export function beastAtk(world, e) {
  const m = e.moves.atk, h = hero(world);
  setCooldown(world, e, "atk", m.cooldown);
  face(e, h.x, h.y);
  const ch = channelOf(e, m.channel);
  zone(world, e, { shape: box(e.x, e.y, e.dir, m.offset, m.length, m.width), delay: ch + m.delay, coef: m.coef, stat: m.stat, style: "danger", tag: "mawBeastAtk", hitstop: 0.03 });
  startAction(world, e, "atk", [{ name: "windup", seconds: ch + m.delay }, { name: "recover", seconds: postOf(e, m.post) }]);
}

// ================================================================ 噬回燼場（At_Purgatory）

/** 通道 1.5 移到場地中心 → 陷阱環列（每 0.15 秒一個）→ 收 1.75。陷阱繞中心轉、感應到人（或 12 秒到）後預警 0.7 爆炸，被炸到的人各放出一顆飛向首領的回復球。 */
export function purgatory(world, e) {
  const m = e.moves.purgatory, A = arenaOf(world);
  lockCooldown(world, e, "purgatory", m.channel + m.post + 3);
  banner(world, "mawPurgatory");
  cameraCue(world, { focus: { x: A.x, y: A.y }, zoom: 0.82, seconds: m.channel + 1.5 });
  const ch = channelOf(e, m.channel);
  startAction(world, e, "purgatory", [
    movePhase("charge", ch, { x: A.x, y: A.y }, easeInOutQuad, { phasing: true }),
    { name: "recover", seconds: postOf(e, m.post), onStart: (w, self) => trapRing(w, self) },
  ], { unstoppable: true });
}
/** 規格 Spawner：數量 5＋ceil(玩家數×0.5)＋RoundToInt(特殊技能倍率×2)；第 i 個角度 360/數量×i、半徑 [0.25R, 0.8R]。回傳數量。 */
export function trapCount(world, e) {
  const m = e.moves.purgatory;
  return m.base + Math.ceil(playersOf(world) * 0.5) + roundEven(special(world) * 2);
}
export function trapRing(world, e) {
  const m = e.moves.purgatory, A = arenaOf(world), n = trapCount(world, e);
  for (let i = 0; i < n; i++) {
    const make = (w) => {
      const ang = ((360 / n) * i) * DEG, r = rollRange(w, A.radius * m.rMin, A.radius * m.rMax);
      spawnTrap(w, e, A, ang, r);
    };
    if (i === 0) make(world); else afterEnemy(world, e, m.interval * i, make);
  }
  afterEnemy(world, e, m.interval * n, (w) => releaseCooldown(w, e, "purgatory")); // 規格：含末個後再等一次間隔才銷毀 Spawner
  return n;
}
function spawnTrap(world, e, A, ang, r) {
  const m = e.moves.purgatory;
  const trap = { a: ang, r, x: A.x + Math.cos(ang) * r, y: A.y + Math.sin(ang) * r, elapsed: 0, triggered: false };
  trap.marker = warnArea(world, e, circle(trap.x, trap.y, 0.7), m.duration + m.delay, "danger"); // 燼核（倒數＝最晚爆炸時間）
  const thing = addThing(e, {
    step: (w, dt) => {
      const t = trap;
      if (!e.alive) { thing.done = true; return; }
      if (!t.triggered) {
        t.a += m.rotation * DEG * dt; // 理想軌道繞場中心
        t.elapsed += dt;
        const near = hitHeroes(w).some((h) => h?.alive && dist(t.x, t.y, h.x, h.y) <= m.senseRadius + h.r); // 任何一位英雄靠近都會引爆
        if (t.elapsed > m.duration || (t.elapsed >= m.sense && near)) {
          t.triggered = true;
          cancel(w, t.marker); // 燼核的倒數收起，換成爆炸預警
          t.blast = zone(w, e, {
            shape: circle(t.x, t.y, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, knockup: m.knockup, style: "danger", tag: "mawPurgatory", hitstop: 0.04,
            onResolve: (w2, victims) => { thing.done = true; for (const v of victims) healOrb(w2, e, v); },
          });
        }
      }
      // 實際位置以 SmoothDamp(0.25) 追理想位置（本作：指數平滑近似）；觸發後理想位置停住、實際位置仍在收斂，爆點讀實際位置
      const dx = A.x + Math.cos(t.a) * t.r, dy = A.y + Math.sin(t.a) * t.r, k = 1 - Math.exp((-2 * dt) / m.smooth);
      t.x += (dx - t.x) * k; t.y += (dy - t.y) * k;
      if (t.marker?.alive) { t.marker.shape.x = t.x; t.marker.shape.y = t.y; }
      if (t.blast) { t.blast.shape.x = t.x; t.blast.shape.y = t.y; if (!t.blast.alive) thing.done = true; }
    },
  });
}
/** 回復球：從受擊者飛向首領（4→30、加速 30、會轉彎）；抵達時回復 首領「當下」缺少生命×0.05（多顆依到達順序重算）。 */
export function healOrb(world, e, from) {
  const m = e.moves.purgatory;
  const p = spawnProjectile(world, { source: e, x: from.x, y: from.y, dir: angleTo(from.x, from.y, e.x, e.y) + rollRange(world, -1.2, 1.2), speed: m.orbSpeed, maxSpeed: m.orbMax, accel: m.orbAccel, maxDist: 80, r: 0.15, passWalls: true, homingId: e.id, turnRate: 8, style: "iceShard", onHitRaw: () => false });
  const thing = addThing(e, {
    step: (w) => {
      if (!p.alive) { thing.done = true; return; }
      if (!e.alive) { endProjectileNow(w, p); thing.done = true; return; }
      if (dist(p.x, p.y, e.x, e.y) <= e.r + 0.4) {
        heal(w, e, (e.maxHp - e.hp) * m.heal, "mawPurgatory");
        endProjectileNow(w, p);
        thing.done = true;
      }
    },
  });
  return p;
}

// ================================================================ 落星災陣（At_Catacylsm）

/**
 * 換「星災」形態：5.5 秒封技能與普攻（可走、基礎移速 ×0.75）；護盾 最大生命×0.15、AP +20%（6 秒）；
 * 0.75 秒後每 0.75 秒落一顆星（預警 2 秒、圓 r4 2.5×AP 光、擊飛 1），最後 0.75 秒＋Daze 1。
 * 電影運鏡：第一次施放、且場上沒有待判定的傷害時，變身 0.75 秒用 startCutscene（不改判定時序：第一顆星在演出結束時才生成）；否則用 camera.cue。
 */
export function cataclysm(world, e) {
  const m = e.moves.cataclysm;
  const main = m.transform + m.count * m.interval + m.afterMeteor; // 5.25
  lockCooldown(world, e, "cataclysm", main + 2);
  lockCast(world, e, m.cast + m.transform + m.afterMeteor); // Channel 5.5（只封 Ability|Attack）
  setForm(world, e, "star", main);
  const base = e.ai.baseSpeed ?? e.speed;
  timed(world, e, "cataclysmSpeed", main, () => { e.speed = base * (1 - m.slow); }, () => { e.speed = base; }); // 規格：從 Light 主體讀基速（5）→ 3.75，結束還原 5
  addShield(world, e, e.maxHp * m.shield, m.buffTime);
  const apBase = e.ap;
  timed(world, e, "cataclysmAp", m.buffTime, () => { e.ap = apBase * (1 + m.apBonus); }, () => { e.ap = apBase; });
  banner(world, "mawCataclysm");
  emit(world, "enemy.rage", { entityId: e.id, x: e.x, y: e.y });
  // 有待判定的傷害、持續中的光爆場或燼場陷阱時不鎖鏡頭（演出中英雄無敵，會吃掉那些判定）
  const pending = world.entities.some((x) => x.type === "area" && x.alive && !x.visualOnly && x.damage > 0 && x.team === "enemy")
    || world.enemyClock < (e.ai.fieldUntil ?? 0) || (e.ai.things?.length ?? 0) > 0;
  if (!e.ai.cataclysmCinematic && !pending && !world.cutscene) {
    e.ai.cataclysmCinematic = true;
    startCutscene(world, {
      id: "maw.cataclysm", seconds: m.transform, aiResumeDelay: 0.2,
      shots: [{ t: 0, focus: { entityId: e.id }, zoom: 1.7, ease: 0.25 }, { t: m.transform * 0.6, focus: { entityId: e.id }, zoom: 0.85, ease: 0.3 }],
    });
  } else cameraCue(world, { focus: { entityId: e.id }, zoom: 0.85, seconds: 3 });
  for (let k = 0; k < m.count; k++) afterEnemy(world, e, m.transform + m.interval * k, (w) => meteor(w, e));
  afterEnemy(world, e, main, (w) => {
    releaseCooldown(w, e, "cataclysm");
    if (!e.action) startAction(w, e, "cataclysmEnd", [{ name: "recover", seconds: postOf(e, m.post) }]); // Daze 1
  });
}
export function meteor(world, e) {
  const m = e.moves.cataclysm, h = hero(world);
  // 規格：先抽備用點（身邊 Range(0,15)），15 內有目標才改成預測 1.5 秒＋隨機方向×Range(0,4.5)；生成朝向抽整數 0…359
  const fb = randomDir(world, rollRange(world, 0, m.maxRange));
  let p = inRoom(world, e.x + fb.x, e.y + fb.y);
  if (h?.alive && dist(e.x, e.y, h.x, h.y) <= m.maxRange) {
    const q = predict(world, h, m.predictDelay), o = randomDir(world, rollRange(world, 0, m.deviation));
    p = inRoom(world, q.x + o.x, q.y + o.y);
  }
  intRange(world, 0, 360);
  zone(world, e, { shape: circle(p.x, p.y, m.radius), delay: m.delay, coef: m.coef, stat: m.stat, element: m.element, knockup: m.knockup, style: "holy", tag: "mawMeteor", hitstop: 0.06, onResolve: (w) => emit(w, "boss.land", { x: p.x, y: p.y }) });
  const fall = 12; // 星體從上方落下（外觀：速度＝高度÷傷害延遲）
  spawnProjectile(world, { source: e, x: p.x + 2, y: p.y - fall, dir: angleTo(p.x + 2, p.y - fall, p.x, p.y), speed: Math.hypot(2, fall) / m.delay, maxDist: Math.hypot(2, fall), r: 0.3, passWalls: true, style: "bossBolt", onHitRaw: () => false });
}

// ================================================================ 暗羽過載（At_ShadowOverdrive → Se_..._Initial）

/** 0.85 秒：護甲 +100、移速由基速線性降到 10%、封技能與普攻；結束後（首領還活著）再封 1.01 秒，每 0.066 秒一枚暗羽飛彈（飛 1 秒、落點 r1.25 1×AP 暗、擊退 1.25）。 */
export function shadowOverdrive(world, e) {
  const m = e.moves.shadowOverdrive;
  lockCooldown(world, e, "shadowOverdrive", m.slowTime + 1);
  lockCast(world, e, m.slowTime);
  setForm(world, e, "overdrive", m.slowTime + m.post + m.count * m.interval);
  banner(world, "mawOverdrive");
  const base = e.ai.baseSpeed ?? e.speed, armor = e.ai.baseArmor ?? e.armor ?? 0;
  e.ai.overdrive = { start: world.enemyClock, end: world.enemyClock + ticks(m.slowTime), base };
  timed(world, e, "overdriveArmor", m.slowTime, () => { e.armor = armor + m.armor; }, () => { e.armor = armor; e.speed = base; e.ai.overdrive = null; });
  afterEnemy(world, e, m.slowTime, (w) => {
    releaseCooldown(w, e, "shadowOverdrive");
    lockCast(w, e, m.post + m.interval * m.count);
    for (let i = 0; i < m.count; i++) { if (i === 0) missile(w, e); else afterEnemy(w, e, m.interval * i, (w2) => missile(w2, e)); }
  });
}
/** 每 tick（preUpdate）：normalizedDuration＝剩餘/總長，t＝1−剩餘 → 移速 Lerp(基速, 基速×0.1, t)。 */
export function tickOverdrive(world, e) {
  const o = e.ai.overdrive;
  if (!o) return;
  const t = Math.min(1, (world.enemyClock - o.start) / Math.max(1, o.end - o.start));
  e.speed = lerp(o.base, o.base * (1 - e.moves.shadowOverdrive.maxSlow), t);
}
export function missile(world, e) {
  const m = e.moves.shadowOverdrive, h = hero(world);
  const fb = randomDir(world, rollRange(world, m.fallbackMin, m.rangeMax));
  let p = { x: e.x + fb.x, y: e.y + fb.y }; // 規格：備用點沒有 Closest／貼地校正（本作仍夾在房間內）
  if (h?.alive && dist(e.x, e.y, h.x, h.y) <= m.targetRange + h.r && roll(world) < m.targetChance) {
    const q = predict(world, h, m.predictDelay, rollRange(world, m.predict[0], m.predict[1])), o = randomDir(world, rollRange(world, 0, m.spread));
    p = { x: q.x + o.x, y: q.y + o.y };
    const d = dist(e.x, e.y, p.x, p.y);
    if (d < m.rangeMin && d > 1e-6) { p = { x: e.x + ((p.x - e.x) / d) * m.rangeMin, y: e.y + ((p.y - e.y) / d) * m.rangeMin }; }
  }
  p = inRoom(world, p.x, p.y);
  const d = Math.max(0.1, dist(e.x, e.y, p.x, p.y));
  spawnProjectile(world, { source: e, x: e.x, y: e.y, dir: angleTo(e.x, e.y, p.x, p.y), speed: d / m.flight, maxDist: d, r: 0.25, passWalls: true, style: "inkBolt", onHitRaw: () => false });
  zone(world, e, { shape: circle(p.x, p.y, m.radius), delay: m.flight, coef: m.coef, stat: m.stat, element: m.element, knockback: { dist: m.knockback, time: m.knockbackTime }, style: "ink", tag: "mawOverdrive", hitstop: 0 });
}

// ================================================================ 追點吞咬（At_Chomp；主 AI 不派送）

/** 起手擊退 5 格內的人 → 落點指示追目標 2.5 秒 → 固定 → 0.15＋0.25 秒後衝到落點（衝刺中無敵）→ 0.15 秒後前後兩口：2.5×AD、擊退 3；以前方命中數回血。 */
export function chomp(world, e) {
  const m = e.moves.chomp;
  setCooldown(world, e, "chomp", m.cooldown);
  banner(world, "mawChomp");
  let pushed = false; // 起手擊退範圍裡的每一位英雄（震波特效只播一次）
  for (const h of hitHeroes(world)) {
    if (!(h?.alive && dist(e.x, e.y, h.x, h.y) <= m.pushRadius + h.r)) continue;
    const a = angleTo(e.x, e.y, h.x, h.y);
    displace(world, h, h.x + Math.cos(a) * m.push, h.y + Math.sin(a) * m.push, m.pushTime);
    pushed = true;
  }
  if (pushed) emit(world, "boss.sealStrike", { x: e.x, y: e.y });
  const mark = { x: e.x, y: e.y, elapsed: 0 };
  startAction(world, e, "chomp", [
    {
      name: "track", seconds: m.track,
      onStart: (w, self, a) => { a.data.area = warnArea(w, self, circle(mark.x, mark.y, 1.5), m.track, "aim"); },
      onTick: (w, self, a, dt) => {
        const t = hero(w);
        if (!t?.alive) return;
        mark.elapsed += dt;
        const speed = lerp(m.speed[0], m.speed[1], mark.elapsed / m.track), d = dist(mark.x, mark.y, t.x, t.y), step = Math.min(d, speed * dt);
        if (d > 1e-6) { mark.x += ((t.x - mark.x) / d) * step; mark.y += ((t.y - mark.y) / d) * step; }
        const r = dist(self.x, self.y, mark.x, mark.y);
        if (r > m.maxRange) { mark.x = self.x + ((mark.x - self.x) / r) * m.maxRange; mark.y = self.y + ((mark.y - self.y) / r) * m.maxRange; }
        const q = inRoom(w, mark.x, mark.y); mark.x = q.x; mark.y = q.y;
        a.data.area.shape.x = mark.x; a.data.area.shape.y = mark.y;
      },
      onEnd: (w, self) => {
        // 固定落點：前方扇形 r7 140°、身後 r3.5 220°（旋轉 180°）；判定在 0.15＋0.25＋0.3＋0.15 秒後
        const dir = angleTo(self.x, self.y, mark.x, mark.y);
        self.dir = dir;
        const front = arc(mark.x, mark.y, m.frontRadius, dir, m.frontArcDeg), back = arc(mark.x, mark.y, m.backRadius, dir + Math.PI, m.backArcDeg);
        const total = m.fixDelay + m.delay + m.dashTime + m.atkDelay;
        warnArea(w, self, front, total, "danger"); warnArea(w, self, back, total, "danger");
        afterEnemy(w, self, total, (w2) => chompBite(w2, self, front, back));
      },
    },
    { name: "windup", seconds: m.fixDelay + m.delay },
    movePhase("dash", m.dashTime, () => ({ x: mark.x, y: mark.y }), easeOutQuad, { phasing: true, onStart: (w, self) => { self.invulnUntil = w.tick + ticks(m.dashTime); emit(w, "boss.jump", { entityId: self.id }); } }),
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}
function chompBite(world, e, front, back) {
  const m = e.moves.chomp;
  emit(world, "area.hit", { areaId: 0, shape: front, style: "danger", team: e.team, tag: "mawChomp" });
  emit(world, "boss.land", { x: front.x, y: front.y });
  const missing = e.maxHp - e.hp, base = enemyDamage(e, m.coef, m.stat);
  const fronts = enemiesOf(world, e.team).filter((t) => shapeHits(front, t.x, t.y, t.r));
  const backs = enemiesOf(world, e.team).filter((t) => !fronts.includes(t) && shapeHits(back, t.x, t.y, t.r));
  for (const t of fronts) dealDamage(world, { source: e, target: t, base, type: "physical", tags: { skill: "mawChomp" }, origin: { x: e.x, y: e.y }, knockback: { dist: m.knockback, time: m.knockbackTime, dir: front.dir }, hitstop: 0.08 });
  for (const t of backs) dealDamage(world, { source: e, target: t, base, type: "physical", tags: { skill: "mawChomp" }, origin: { x: e.x, y: e.y }, knockback: { dist: m.knockback, time: m.knockbackTime }, hitstop: 0.06 });
  if (fronts.length) heal(world, e, missing * m.heal * fronts.length, "mawChomp");
}

// ================================================================ 越身連斬（At_SliceThroat；主 AI 不派送）

/** 越身衝刺（長＝距離−2.5，|長|<5 改 5）→ 通道 1（預測定向）→ 外圈 1.5×1.35×AD 暗＋回血、內圈 1.5×AD → Daze 1.75；0.5 秒後機率續斬（外圈 3×AD 暗）。 */
export function sliceThroat(world, e) {
  const m = e.moves.sliceThroat, h = hero(world);
  useCharge(world, e, "sliceThroat", m.cooldown);
  banner(world, "mawSlice");
  const d = dist(e.x, e.y, h.x, h.y), dir0 = angleTo(e.x, e.y, h.x, h.y);
  let len = d + m.lengthOffset; // 規格：normalized×(距離＋dashLengthOffset)，近距會變負（反向）
  if (Math.abs(len) < m.minDash && len !== 0) len = Math.sign(len) * m.minDash;
  const dest = along(world, e.x, e.y, dir0, len, 1 + e.r), seconds = Math.max(1 / 60, dist(e.x, e.y, dest.x, dest.y) / m.dashSpeed);
  const ch = channelOf(e, m.channel);
  startAction(world, e, "sliceThroat", [
    movePhase("dash", seconds, dest, easeOutQuad, { phasing: true }),
    {
      name: "windup", seconds: ch,
      onStart: (w, self, a) => {
        const t = hero(w), p = predict(w, t, m.channel);
        a.data.pos = { x: self.x, y: self.y };
        a.data.rot = angleTo(self.x, self.y, p.x, p.y);
        self.dir = a.data.rot;
        warnArea(w, self, arc(self.x, self.y, m.outerMax, a.data.rot, m.arcDeg), ch + m.dmgDelay, "ink");
        warnArea(w, self, arc(self.x, self.y, m.innerRadius, a.data.rot, m.arcDeg), ch + m.dmgDelay, "danger");
      },
      onEnd: (w, self, a) => afterEnemy(w, self, m.dmgDelay, (w2) => sliceHit(w2, self, a.data.pos, a.data.rot, false)),
    },
    {
      name: "recover", seconds: m.rollDelay,
      onEnd: (w, self, a) => {
        a.data.second = roll(w) < m.secondChance * (0.5 + special(w) * 0.5); // 不夾；續斬本身的機率 0 也照樣耗一次亂數（見 sliceHit）
        if (a.data.second) {
          const t = hero(w), p = predict(w, t, m.secondDelay);
          a.data.rot2 = angleTo(self.x, self.y, p.x, p.y);
          self.dir = a.data.rot2;
          warnArea(w, self, arc(self.x, self.y, m.second.radius, a.data.rot2, m.second.arcDeg), m.secondDelay + m.dmgDelay, "ink");
        }
      },
    },
    {
      name: "windup", seconds: m.secondDelay,
      onStart: (w, self, a) => { if (!a.data.second) a.until = w.enemyClock + Math.max(1, ticks(m.daze - m.rollDelay - m.secondDelay)); },
      onEnd: (w, self, a) => { if (a.data.second) { const pos = { x: self.x, y: self.y }; afterEnemy(w, self, m.dmgDelay, (w2) => sliceHit(w2, self, pos, a.data.rot2, true)); } },
    },
    { name: "recover", seconds: 0.05, onStart: (w, self, a) => { if (a.data.second) a.until = w.enemyClock + ticks(m.second.post); } },
  ]);
}
function sliceHit(world, e, pos, rot, second) {
  const m = e.moves.sliceThroat;
  const missing = e.maxHp - e.hp; // 回血量在這一輪開始前取快照
  const outerR = second ? m.second.radius : m.outerMax, outerDeg = second ? m.second.arcDeg : m.arcDeg;
  const outer = arc(pos.x, pos.y, outerR, rot, outerDeg), inner = second ? null : arc(pos.x, pos.y, m.innerRadius, rot, m.arcDeg);
  emit(world, "area.hit", { areaId: 0, shape: outer, style: "ink", team: e.team, tag: "mawSlice" });
  const kb = second ? { dist: m.second.knockback, time: m.second.knockbackTime, dir: rot } : { dist: m.knockback, time: m.knockbackTime, dir: rot };
  const targets = enemiesOf(world, e.team);
  // 首段外圈＝r4–5 的扇環（近似 18 點多邊形）；續斬外圈＝整片扇形（16 點）
  const inOuter = targets.filter((t) => shapeHits(outer, t.x, t.y, t.r) && (second || dist(pos.x, pos.y, t.x, t.y) + t.r >= m.outerMin));
  let num = 0;
  for (const t of inOuter) {
    if (!(t.invulnUntil > world.tick)) num++; // 規格：沒有傷害免疫才計入回血數
    dealDamage(world, { source: e, target: t, base: enemyDamage(e, m.coef * (second ? m.second.amp : m.outerAmp), m.stat), type: "physical", element: m.element, tags: { skill: "mawSlice" }, origin: { x: pos.x, y: pos.y }, knockback: kb, hitstop: 0.06 });
  }
  if (inner) for (const t of targets) {
    if (inOuter.includes(t) || !shapeHits(inner, t.x, t.y, t.r)) continue;
    dealDamage(world, { source: e, target: t, base: enemyDamage(e, m.coef, m.stat), type: "physical", tags: { skill: "mawSlice" }, origin: { x: pos.x, y: pos.y }, knockback: kb, hitstop: 0.04 });
  }
  if (num > 0) heal(world, e, missing * m.heal * num, "mawSlice");
  if (second) roll(world); // SecondAtk 仍跑 0.5 秒等待與抽樣（secondAtkChance 0：耗亂數、不會成功）
}

export const MOVES_B = { moonlightPact, purgatory, cataclysm, shadowOverdrive, chomp, sliceThroat };
