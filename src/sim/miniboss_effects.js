// 小頭目的隨機特技（規格 MiniBossEffect：血棘、冰環、法球、旋箭、不穩爆裂；資料 src/content/miniboss_effects.js）。
//   giveMiniBossEffect  小頭目生成時抽一個掛上去（改最大生命／護甲）——src/sim/enemies/common.js createEnemy 呼叫；
//   onMiniBossDeath     牠死了：還沒落下的招式一起消失——src/sim/combat.js killEntity 呼叫；
//   tickMiniBossEffect  牠活著、出生完、沒有過場演出的每個 tick 跑牠的特技——src/sim/enemies/index.js updateEnemy 呼叫（焦點英雄＝牠的目標）。
// 時間用敵方時鐘（world.enemyClock：打擊停頓時不走）。亂數用自己的一條（world.mbRng，房間種子衍生）：沒有小頭目的房間完全不受影響。
// 特技對牠自己的限制（enemies/index.js runEnemy 看這兩個欄位；小頭目不可阻擋，規格的緩速／暈眩對牠無效）：
//   e.noCastUntil＝不能開始新的招式、照樣走路追人（規格 Channel 擋 Ability｜Attack：血棘蓄力、不穩爆裂蓄力）；
//   e.holdUntil＝完全不動（規格 StartDaze：血棘放完、冰環放冰區）。正在做的招式不會被打斷（規格也不取消）。
// 牠隱形時（unseen：e.hidden，瞬移、閃步、鑽地）計時重來、不放（規格 isRendererOff）。
// 畫面：發 miniboss.cast（蓄力／放出）、miniboss.orb（法球飛行）、miniboss.thornFly（小刺飛行）、miniboss.zone（冰區）、miniboss.bleed（英雄流血）、telegraph.move（預警跟著移動）
//   → src/render/miniboss_fx.js（配方在 src/content/fx_recipes.js EVENT_FX 的 miniboss.*）；命中走一般的 area.hit（tag＝miniboss.<特技>）。
// 多人：目標是「每位還能作戰的英雄」（血棘每人一根、冰環照到誰算誰），不是只有牠正在追的那一位。

import { emit, ticks, schedule, moveEntity, DT } from "./world.js";
import { createRng, hashSeed, nextFloat, int, range } from "./rng.js";
import { spawnArea, cancelAreasFrom } from "./areas.js";
import { spawnProjectile } from "./projectiles.js";
import { dealDamage } from "./combat.js";
import { applyStatus } from "./statuses.js";
import { activeHeroes, nearestHero } from "./heroes.js";
import { curvePrediction } from "./curses.js";
import { angleTo, dist } from "./geometry.js";
import { MINIBOSS_EFFECTS, MINIBOSS_EFFECT_IDS } from "../content/miniboss_effects.js";

const rngOf = (world) => (world.mbRng ??= createRng(hashSeed(`${world.roomSeed}:miniboss`)));
const tagOf = (id) => ({ skill: `miniboss.${id}` });
/** 特技的狀態（e.mbEffect）只放純資料：範圍用 id 記，要用時再找（多人的狀態同步、存檔都只認純資料）。 */
const areaById = (world, id) => world.entities.find((a) => a.id === id && a.alive && a.type === "area") ?? null;
/** 規格 Random.insideUnitCircle × 距離：圓盤裡均勻的一點。 */
function discPoint(rng, x, y, radius) {
  const a = nextFloat(rng) * Math.PI * 2, r = Math.sqrt(nextFloat(rng)) * radius;
  return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
}
/** 推到可以站的地方（規格 GetValidAgentDestination／GetPositionOnGround）。 */
function settle(world, p, r = 0.4) {
  const probe = { x: p.x, y: p.y, r };
  moveEntity(world, probe, 0, 0);
  return { x: probe.x, y: probe.y };
}
/** 英雄 seconds 秒後大概在哪（strength 0..1；站著不動＝現在的位置）。 */
function predict(world, hero, seconds, strength) {
  if (!hero.moving || (hero.lastMoveTick ?? -99) < world.tick - 3) return { x: hero.x, y: hero.y };
  const v = (hero.stats?.moveSpeed ?? 5) * (hero.currentMoveMultiplier?.(world) ?? 1) * seconds * strength;
  return { x: hero.x + Math.cos(hero.lastMoveDir ?? 0) * v, y: hero.y + Math.sin(hero.lastMoveDir ?? 0) * v };
}
/** 持續傷害：不給英雄受擊後的短暫無敵（不然冰區每 0.45 秒一跳會讓別的攻擊幾乎都打不到）。 */
function dot(world, hit) {
  const t = hit.target, inv = t.invulnUntil, dodge = t.dodgeInvuln;
  const r = dealDamage(world, hit);
  if (r && t.type === "hero") { t.invulnUntil = inv; t.dodgeInvuln = dodge; }
  return r;
}

/**
 * 小頭目生成時：抽一個特技掛上去。forceId＝指定哪一個（測試、清醒夢）；指定了也照抽一次（規格：兩次抽樣做完才採用呼叫方指定的）。
 */
export function giveMiniBossEffect(world, e, forceId = null) {
  const rolled = MINIBOSS_EFFECT_IDS[int(rngOf(world), MINIBOSS_EFFECT_IDS.length)];
  const id = forceId && MINIBOSS_EFFECTS[forceId] ? forceId : rolled;
  const def = MINIBOSS_EFFECTS[id];
  e.mbEffect = { id, born: null };
  if (def.maxHpBonus) { e.maxHp = Math.max(1, Math.round(e.maxHp * (1 + def.maxHpBonus))); e.hp = e.maxHp; }
  if (def.armor) e.armor = (e.armor ?? 0) + def.armor;
  return id;
}

/** 牠死了：還沒落下的刺、法球、爆炸、冰區的圈，以及飛行中的箭一起消失（規格各個子能力的 DestroyOnDeath(caster)）。combat.js killEntity 呼叫。 */
export function onMiniBossDeath(world, e) {
  cancelAreasFrom(world, e.id);
  for (const p of world.entities) if (p.alive && p.type === "projectile" && p.sourceId === e.id && p.tags?.skill === "miniboss.spinning_arrow") { p.alive = false; emit(world, "projectile.end", { projId: p.id, style: p.style, x: p.x, y: p.y, reason: "range", team: p.team }); }
}

/** 每 tick（牠出生完之後）。 */
export function tickMiniBossEffect(world, e) {
  const st = e.mbEffect;
  if (!st || !e.alive || e.spawning) return;
  const def = MINIBOSS_EFFECTS[st.id], t = world.enemyClock;
  if (st.born === null) { st.born = t; INIT[st.id]?.(world, e, st, def, t); }
  TICK[st.id](world, e, st, def, t);
  st.wasBusy = !!e.action;
}

/** 牠的模型關掉了嗎（規格 Visual.isRendererOff：閃步、瞬移、鑽地）。折光奔影的瞬移在規格沒有關模型 → 資料標 effectsWhileHidden。 */
const unseen = (e) => !!e.hidden && !e.params?.miniBoss?.effectsWhileHidden;
/** 規格 Mathf.RoundToInt：剛好 .5 時取偶數（0.5 → 0、1.5 → 2）。 */
const roundHalfEven = (x) => { const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r; };
/** 完全不動（呆滯）。 */
const hold = (e, t, seconds) => { e.holdUntil = Math.max(e.holdUntil ?? 0, t + ticks(seconds)); e.moving = false; };
/** 不能開始新的招式，照樣走路。 */
const noCast = (e, t, seconds) => { e.noCastUntil = Math.max(e.noCastUntil ?? 0, t + ticks(seconds)); };

// ───────────────────────── 血棘 ─────────────────────────

/** 流血：最大生命 × 比例 分 count 次、每 interval 秒一次的純傷害；再被刺到＝從頭算（規格 ResetTimer）。牠死了流血照樣跑完。 */
function applyBleed(world, source, hero, b) {
  const gen = (hero.mbBleedGen = (hero.mbBleedGen ?? 0) + 1), perTick = (hero.maxHp * b.maxHpRatio) / b.count;
  emit(world, "miniboss.bleed", { targetId: hero.id, x: hero.x, y: hero.y, seconds: b.count * b.interval });
  for (let i = 1; i <= b.count; i++) {
    schedule(world, i * b.interval, (w) => {
      if (hero.mbBleedGen !== gen || !hero.alive || hero.knockedOut) return;
      dot(w, { source: source.alive ? source : null, target: hero, base: perTick, type: "true", tags: { skill: "miniboss.blood_thorn", dot: true }, procs: false });
    });
  }
}

function thornArea(world, e, def, at, mode) {
  const m = def.main;
  const area = spawnArea(world, {
    source: e, shape: { kind: "circle", x: at.x, y: at.y, r: m.radius }, delay: m.delay, damage: m.coef * e.ap, type: "magic", tags: tagOf("blood_thorn"), knockup: m.knockup, style: "heavy",
    onHit: (w, target) => { if (target.type === "hero") applyBleed(w, e, target, def.bleed); },
    onResolve: (w) => { // 主刺爆開後向四周彈出小刺
      const rng = rngOf(w), s = def.sub, n = m.subMin + roundHalfEven(w.encounter?.scale?.specialSkill ?? 0.25);
      for (let i = 0; i < n && e.alive; i++) {
        const p = settle(w, discPoint(rng, area.shape.x, area.shape.y, range(rng, m.radius + 1.5, m.subRange)));
        emit(w, "miniboss.thornFly", { x: area.shape.x, y: area.shape.y, tx: p.x, ty: p.y, seconds: s.flight });
        spawnArea(w, {
          source: e, shape: { kind: "circle", x: p.x, y: p.y, r: s.radius }, delay: s.flight + s.delay, damage: s.coef * e.ap, type: "magic", tags: tagOf("blood_thorn"), knockup: s.knockup, style: "danger",
          onHit: (w2, target) => { if (target.type === "hero") applyBleed(w2, e, target, def.bleed); },
        });
      }
    },
  });
  return { areaId: area.id, ...mode };
}

function tickBloodThorn(world, e, st, def, t) {
  const rng = rngOf(world);
  // 追人的主刺：預警期間以固定速度靠近目標（或隨機落點）
  for (const th of (st.thorns ?? [])) {
    const area = areaById(world, th.areaId);
    if (!area) { th.gone = true; continue; }
    const hero = th.heroId ? world.heroes.find((h) => h.id === th.heroId) : null;
    const goal = hero ? (hero.alive && !hero.knockedOut ? hero : null) : th.point;
    if (!goal) continue;
    const s = area.shape, d = dist(s.x, s.y, goal.x, goal.y), step = Math.min(d, def.main.speed * DT);
    if (d > 0.001) { s.x += ((goal.x - s.x) / d) * step; s.y += ((goal.y - s.y) / d) * step; area.x = s.x; area.y = s.y; }
    if (t % 2 === 0) emit(world, "telegraph.move", { areaId: area.id, x: s.x, y: s.y });
  }
  if (st.thorns) st.thorns = st.thorns.filter((th) => !th.gone);
  // 蓄完力：長出主刺
  if (st.spawnAt != null && t >= st.spawnAt) {
    st.spawnAt = null;
    const heroes = activeHeroes(world), sp = def.spawner, count = Math.max(sp.minCount, heroes.length);
    st.thorns = st.thorns ?? [];
    for (let i = 0; i < count; i++) {
      if (i < heroes.length) { // 每位英雄一根：從牠身邊朝那位英雄的方向 0.5 格處冒出來，追他
        const h = heroes[i], a = angleTo(e.x, e.y, h.x, h.y);
        st.thorns.push(thornArea(world, e, def, { x: e.x + Math.cos(a) * sp.pointDistance, y: e.y + Math.sin(a) * sp.pointDistance }, { heroId: h.id }));
      } else { // 不足三根：往隨機落點爬過去
        const end = settle(world, discPoint(rng, e.x, e.y, range(rng, sp.randomRange[0], sp.randomRange[1])));
        const a = angleTo(e.x, e.y, end.x, end.y);
        st.thorns.push(thornArea(world, e, def, { x: e.x + Math.cos(a) * sp.pointDistance, y: e.y + Math.sin(a) * sp.pointDistance }, { point: end }));
      }
    }
    hold(e, t, sp.postDelay); // 放完呆 1.5 秒
    emit(world, "miniboss.cast", { entityId: e.id, effect: st.id, phase: "release", x: e.x, y: e.y });
  }
  // 到時間：蓄力 1.5 秒（不能出招、可以走）
  if (unseen(e)) st.nextAt = t + st.gap;
  else if (t >= st.nextAt && st.spawnAt == null) {
    st.gap = ticks(def.interval + range(rng, -def.randomMag, def.randomMag));
    st.nextAt = t + st.gap;
    st.spawnAt = t + ticks(def.spawner.delay);
    noCast(e, t, def.spawner.delay);
    emit(world, "miniboss.cast", { entityId: e.id, effect: st.id, phase: "charge", x: e.x, y: e.y, seconds: def.spawner.delay });
  }
}

// ───────────────────────── 冰環 ─────────────────────────

function chill(world, e, hero, def) {
  applyStatus(world, hero, "slow", { duration: def.slowDuration, amount: def.slow, source: e });
  applyStatus(world, hero, "cripple", { duration: def.slowDuration, amount: def.attackSlow, source: e });
}

function tickIceAura(world, e, st, def, t) {
  const heroes = activeHeroes(world);
  for (const h of heroes) if (dist(e.x, e.y, h.x, h.y) <= def.range + h.r) chill(world, e, h, def); // 靠近就變慢（每 tick 重設 0.5 秒）
  if (st.ringId && t % 3 === 0) emit(world, "telegraph.move", { areaId: st.ringId, x: e.x, y: e.y });
  // 冰區：開始 → 持續傷害
  const z = def.zone;
  for (const zone of (st.zones ?? [])) {
    if (t < zone.from) continue;
    if (!zone.started) {
      zone.started = true;
      // 冰區的範圍＝一個只有外框的持續區域（牠死了跟著消失，規格 DestroyOnDeath）；地面特效跟著這個外框存在
      const ring = spawnArea(world, { source: e, shape: { kind: "circle", x: zone.x, y: zone.y, r: z.radius }, delay: z.duration, visualOnly: true, lasting: true, style: "frost" });
      emit(world, "miniboss.zone", { areaId: ring.id, x: zone.x, y: zone.y, r: z.radius, seconds: z.duration });
    }
    for (const h of heroes) {
      if (dist(zone.x, zone.y, h.x, h.y) > z.radius + h.r || t - (zone.last[h.id] ?? -1e9) < ticks(z.tick)) continue;
      zone.last[h.id] = t;
      dot(world, { source: e, target: h, base: z.coef * e.ap, type: "magic", element: z.element, tags: { ...tagOf("ice_aura"), dot: true }, origin: { x: zone.x, y: zone.y } });
      if (h.alive) chill(world, e, h, def);
    }
  }
  if (st.zones) st.zones = st.zones.filter((zone) => t < zone.until);
  // 到時間：自己呆 1 秒，在最近的英雄「會走到的地方」放冰區
  if (unseen(e)) st.nextAt = t + ticks(def.interval);
  else if (t >= st.nextAt) {
    st.nextAt = t + ticks(def.interval);
    hold(e, t, def.aoeDelay);
    const h = nearestHero(world, e.x, e.y);
    const p = settle(world, h ? predict(world, h, def.aoeDelay, curvePrediction(world, rngOf(world))) : { x: e.x, y: e.y });
    spawnArea(world, { source: e, shape: { kind: "circle", x: p.x, y: p.y, r: z.radius }, delay: def.aoeDelay, visualOnly: true, style: "frost" });
    (st.zones ??= []).push({ x: p.x, y: p.y, from: t + ticks(def.aoeDelay), until: t + ticks(def.aoeDelay + z.duration), last: {}, started: false });
    emit(world, "miniboss.cast", { entityId: e.id, effect: st.id, phase: "charge", x: e.x, y: e.y, seconds: def.aoeDelay });
  }
}

// ───────────────────────── 法球 ─────────────────────────

function shootOrb(world, e, st, def, t) {
  if (unseen(e)) return; // 規格：牠隱形時（例：閃步中）不拋
  const rng = rngOf(world);
  st.lastShot = t;
  let pos = discPoint(rng, e.x, e.y, range(rng, def.range[0], def.range[1]));
  const landT = range(rng, def.landTime[0], def.landTime[1]);
  if (nextFloat(rng) < def.targetedChance) { // 瞄準：範圍內隨機一位英雄的預判位置，再加一點誤差
    const near = activeHeroes(world).filter((h) => dist(e.x, e.y, h.x, h.y) <= def.range[1]);
    if (near.length) {
      const target = near[int(rng, near.length)];
      const aim = predict(world, target, landT, nextFloat(rng));
      pos = discPoint(rng, aim.x, aim.y, def.targetedMag);
    }
  }
  const d = dist(e.x, e.y, pos.x, pos.y);
  if (d < def.range[0]) { const a = d > 0.001 ? angleTo(e.x, e.y, pos.x, pos.y) : nextFloat(rng) * Math.PI * 2; pos = { x: e.x + Math.cos(a) * def.range[0], y: e.y + Math.sin(a) * def.range[0] }; } // 不會落在腳邊
  pos = settle(world, pos);
  emit(world, "miniboss.orb", { entityId: e.id, x: e.x, y: e.y, tx: pos.x, ty: pos.y, seconds: landT });
  spawnArea(world, { source: e, shape: { kind: "circle", x: pos.x, y: pos.y, r: def.radius }, delay: landT, damage: def.coef * e.ap, type: "magic", element: def.element, tags: tagOf("orb_spitter"), style: "ink" });
}

function tickOrbSpitter(world, e, st, def, t) {
  // 每放完一招：連拋 5 顆（新的一招放完會重來）
  if (st.wasBusy && !e.action) st.burst = { left: def.perCast, nextAt: t };
  if (st.burst && t >= st.burst.nextAt) {
    shootOrb(world, e, st, def, t);
    st.burst.left--;
    st.burst.nextAt = t + ticks(def.perCastInterval);
    if (st.burst.left <= 0) st.burst = null;
  }
  if (t - st.born >= ticks(def.startDelay) && t - (st.lastShot ?? -1e9) > ticks(def.interval)) shootOrb(world, e, st, def, t);
}

// ───────────────────────── 旋箭 ─────────────────────────

function tickSpinningArrow(world, e, st, def, t) {
  if (t - st.born < ticks(def.startDelay)) return;
  if (st.angle == null) { // 從「背對最近英雄」的方向開始轉
    const h = nearestHero(world, e.x, e.y);
    st.angle = h ? angleTo(h.x, h.y, e.x, e.y) : e.dir;
    st.lastShot = -1e9;
    emit(world, "miniboss.cast", { entityId: e.id, effect: st.id, phase: "release", x: e.x, y: e.y });
  }
  if (t - st.lastShot < ticks(def.interval)) return;
  st.angle += (def.angleStepDeg * Math.PI) / 180; // 不射的時候角度照樣轉
  st.lastShot = t;
  if (unseen(e)) { st.pauseUntil = t + ticks(def.disableTime); return; }
  if (t < (st.pauseUntil ?? 0)) return;
  const a = def.arrow, dir = st.angle;
  spawnProjectile(world, {
    source: e, x: e.x + Math.cos(dir) * a.startInFront, y: e.y + Math.sin(dir) * a.startInFront, dir, speed: a.speed, r: a.radius, maxDist: a.maxDist, style: "mbArrow", tags: tagOf("spinning_arrow"),
    // 同一位英雄 2 秒內第一次被射到比較痛，之後的很輕（規格 Ad_SpinningArrowHit）
    onHitRaw: (w, target) => {
      const first = w.tick - (target.mbArrowTick ?? -1e9) > ticks(a.repeatWindow);
      const r = dealDamage(w, { source: e.alive ? e : null, target, base: a.coef * e.ap * (first ? a.firstMult : a.repeatMult), type: "magic", tags: tagOf("spinning_arrow"), dir, origin: { x: target.x - Math.cos(dir), y: target.y - Math.sin(dir) } });
      if (!r) return target.invulnUntil > w.tick ? false : true; // 迴避／無敵中：箭穿過去
      if (first) target.mbArrowTick = w.tick;
      return true;
    },
  });
}

// ───────────────────────── 不穩爆裂 ─────────────────────────

function tickUnstableExplosive(world, e, st, def, t) {
  if (st.boomId && t % 2 === 0) { if (areaById(world, st.boomId)) emit(world, "telegraph.move", { areaId: st.boomId, x: e.x, y: e.y }); else st.boomId = 0; } // 預警跟著牠走
  if (unseen(e)) { st.nextAt = t + ticks(def.interval); return; }
  if (t < st.nextAt) return;
  st.nextAt = t + ticks(def.interval);
  noCast(e, t, def.explodeDelay); // 蓄力：不能出招，照樣追人（規格的緩速被不可阻擋遮掉）
  emit(world, "miniboss.cast", { entityId: e.id, effect: st.id, phase: "charge", x: e.x, y: e.y, seconds: def.explodeDelay });
  st.boomId = spawnArea(world, {
    source: e, follow: true, shape: { kind: "circle", x: e.x, y: e.y, r: def.radius }, delay: def.explodeDelay, damage: def.coef * e.ap, type: "magic", tags: tagOf("unstable_explosive"),
    knockback: { dist: def.knockback, time: def.knockbackTime }, style: "boss",
    onResolve: (w) => { // 爆完：自己也受傷（目前生命 10%＋最大生命 10%；可能把自己炸死）。規格接著的 1.5 秒暈眩被不可阻擋遮掉，所以沒有。
      if (!e.alive) return;
      emit(w, "miniboss.cast", { entityId: e.id, effect: st.id, phase: "release", x: e.x, y: e.y, r: def.radius });
      dealDamage(w, { source: e, target: e, base: def.selfCurrentHp * e.hp + def.selfMaxHp * e.maxHp, type: "magic", tags: { ...tagOf("unstable_explosive"), self: true }, procs: false });
    },
  }).id;
}

const INIT = {
  blood_thorn: (world, e, st, def, t) => { st.nextAt = t + ticks(def.startDelay); st.gap = ticks(def.interval); st.spawnAt = null; },
  ice_aura: (world, e, st, def, t) => {
    st.nextAt = t + ticks(def.startDelay);
    st.ringId = spawnArea(world, { source: e, follow: true, shape: { kind: "circle", x: e.x, y: e.y, r: def.range }, delay: 36000, visualOnly: true, lasting: true, style: "frost" }).id; // 緩速範圍的圈（跟著牠走，牠死了就消失）
  },
  unstable_explosive: (world, e, st, def, t) => { st.nextAt = t + ticks(def.startDelay); },
};
const TICK = { blood_thorn: tickBloodThorn, ice_aura: tickIceAura, orb_spitter: tickOrbSpitter, spinning_arrow: tickSpinningArrow, unstable_explosive: tickUnstableExplosive };
