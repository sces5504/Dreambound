// 寂鐘原的共用 AI 工具（敵人與首領都用）：傷害包、脫離施放者的判定區、突進攻擊、跳躍、毒與麻痺狀態、殘留圈、
// 環形／扇環預警（引擎的預警只會畫圓、矩形、扇形，所以環用一圈小矩形拼出來）、多邊形判定、「英雄剛放了技能」偵測。
// 呼叫者：src/sim/batches/zone_despair_enemies.js、zone_despair_boss.js、zone_despair_boss_hard.js。

import { emit, ticks, moveEntity, schedule, addEntity } from "../world.js";
import { angleTo, dist, clamp, circleHitsCircle, wrapAngle } from "../geometry.js";
import { spawnArea, shapeHits } from "../areas.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { hitHeroes } from "../heroes.js";
import { enemyDamage, createEnemy } from "../enemies/common.js";
import { nextFloat } from "../rng.js";

export const DEG = Math.PI / 180;
export const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
export const easeInQuad = (t) => t * t;
export const linear = (t) => t;

/** 傷害包：係數 × AD／AP；AD 招式算物理、AP 招式算魔法（規格 Default 類型；護甲兩者都有效）。 */
export const dmgOf = (e, coef, stat = "ap") => ({ damage: enemyDamage(e, coef, stat), type: stat === "ad" ? "physical" : "magic" });

/** 房間內的點（離牆 m 格）。 */
export const inRoom = (world, x, y, m = 1.5) => ({ x: clamp(x, m, world.room.w - m), y: clamp(y, m, world.room.h - m) });

/** 規格「不綁施放者死亡」的判定區（蛋、死亡爆炸、已發射的砲彈與殘留圈）：source 為空，傷害先算好。 */
export const detachedArea = (world, o) => spawnArea(world, { ...o, source: null, team: "enemy" });

/** 只畫預警、不判定（衝刺路線、落點提示、安全區）。 */
export const warnShape = (world, source, shape, seconds, style = "danger") => spawnArea(world, { source, visualOnly: true, style, delay: seconds, shape });

/** 前方矩形（offset＝中心離施放者的距離）。 */
export const frontRect = (x, y, dir, offset, length, width) => ({ kind: "rect", x, y, dir, offset, length, width });
/** 前方的圓（中心在 dir 方向 offset 格）。 */
export const frontCircle = (x, y, dir, offset, r) => ({ kind: "circle", x: x + Math.cos(dir) * offset, y: y + Math.sin(dir) * offset, r });

/** 沒有動作時清掉位移／隱身／跳躍的畫面旗標（被打斷時 onEnd 不會跑）。 */
export function clearMoveFlags(e) {
  if (e.action) return;
  if (e.hidden) e.hidden = false;
  if (e.phasing && !e.ai?.keepPhasing) e.phasing = false;
  if (e.jumpHeight) e.jumpHeight = 0;
}

/**
 * 突進攻擊（規格 DashAttackInstance）：沿 dir 位移 distance（seconds 秒、ease），期間與結束後寬限 grace 秒內，
 * hit(self) 回傳的形狀碰到英雄就結算一次。回傳一個動作階段（phase）。
 */
export function dashStrikePhase(name, seconds, dir, distance, { ease = easeOutQuad, hitShape, damage, type = "physical", knockback = null, grace = 0.075, skill = "despairDash", hitstop = 0.04, onHit = null } = {}) {
  return {
    name, seconds: seconds + grace,
    onStart: (w, self, a) => { a.data.prev = 0; a.data.hitIds = []; emit(w, "enemy.dash", { entityId: self.id, dir }); }, // hitIds＝這次突進碰過的英雄（每位一次）
    onTick: (w, self, a) => {
      const k = ease(Math.min(1, a.t / seconds));
      const step = (k - a.data.prev) * distance;
      a.data.prev = k;
      if (step > 0) moveEntity(w, self, Math.cos(dir) * step, Math.sin(dir) * step);
      for (const h of hitHeroes(w)) { // 路線上的每一位英雄（不是只有牠瞄準的那位）
        if (a.data.hitIds.includes(h.id) || !h.alive || !shapeHits(hitShape(self), h.x, h.y, h.r)) continue;
        a.data.hitIds.push(h.id); // 第一次碰到就算數（迴避無敵中被穿過也不再重判，同靛痕庭 dashPhase）
        const r = dealDamage(w, { source: self, target: h, base: damage, type, tags: { skill }, knockback: knockback ? { ...knockback, dir } : null, hitstop });
        if (r) onHit?.(w, self, h, r);
      }
    },
  };
}

/** 跳躍位移（甲蟲前跳／後跳、首領起跳）：直線移到 (tx, ty)，畫面高度 height（draw_world 的 jumpHeight）。 */
export function jumpPhase(name, seconds, tx, ty, height, { passWalls = false } = {}) {
  return {
    name, seconds,
    onStart: (w, self, a) => { a.data.sx = self.x; a.data.sy = self.y; a.data.px = self.x; a.data.py = self.y; emit(w, "boss.jump", { entityId: self.id }); },
    onTick: (w, self, a) => {
      const k = Math.min(1, a.t / seconds);
      const nx = a.data.sx + (tx - a.data.sx) * k, ny = a.data.sy + (ty - a.data.sy) * k;
      if (passWalls) { self.x = nx; self.y = ny; } else moveEntity(w, self, nx - self.x, ny - self.y);
      self.jumpHeight = Math.sin(Math.PI * k) * height;
    },
    onEnd: (w, self) => { self.jumpHeight = 0; emit(w, "enemy.land", { x: self.x, y: self.y }); },
  };
}

// ---------------------------------------------------------------- 狀態

/**
 * 灰針翅獸的毒（Se_Mon_Despair_ParalyticFly_Atk_Instance）：緩速 30%、2 秒；每 > 0.5 秒結算 tick 傷害（建立當下就跳第一下）。
 * 已有同型狀態：只重設計時（ResetTimer），保留原本的來源與倍率（規格：地龍的環爆彈也走這裡）。
 */
export function applyVenom(world, target, caster, v) {
  if (!target.alive || !target.statuses) return;
  const until = world.tick + ticks(v.seconds);
  applyStatus(world, target, "slow", { duration: v.seconds, amount: v.slow, source: caster }); // 假設：與其他緩速共用同一個 slow 狀態（取最大值）
  const cur = target.statuses.despairVenom;
  if (cur) { cur.until = Math.max(cur.until, until); return; }
  const st = { until, amount: 0, dps: 0, sourceId: caster?.id ?? 0, tickDmg: enemyDamage(caster, v.coef, "ap"), gap: v.tick };
  target.statuses.despairVenom = st;
  emit(world, "status", { targetId: target.id, status: "despairVenom", on: true });
  const tickOnce = (w) => {
    if (!target.alive || target.statuses.despairVenom !== st || w.tick >= st.until) return;
    dealDamage(w, { source: null, target, base: st.tickDmg, type: "magic", tags: { skill: "despairVenom", dot: true, statusTick: true }, procs: false });
    schedule(w, st.gap + 1 / 60, tickOnce); // 規格：scaledTime − _time 嚴格大於 0.5 才跳
  };
  tickOnce(world);
}

/** 麻痺（Se_Mon_Despair_ParalyticFly_Paralyze）：緩速 35%，每 0.5 秒 tick 傷害共 3 次；不可阻擋（控場免疫）的目標不受影響。 */
export function applyParalysis(world, target, caster, p) {
  if (!target.alive || !target.statuses || target.unstoppable) return;
  applyStatus(world, target, "slow", { duration: p.gap * p.ticks, amount: p.slow, source: caster });
  const dmg = enemyDamage(caster, p.coef, "ap");
  for (let i = 1; i <= p.ticks; i++) {
    schedule(world, p.gap * i, (w) => {
      if (!target.alive || target.unstoppable) return;
      dealDamage(w, { source: null, target, base: dmg, type: "magic", tags: { skill: "despairParalysis", dot: true, statusTick: true }, procs: false });
    });
  }
}

/**
 * 殘留圈（囊砲重獸的砲擊 AoE）：每圈自己的「上次命中時間」表；共 ticks 次、每 tick 秒（第一次建立即判），
 * 對同一目標間隔 ≥ hitInterval 才再打：傷害＋衰減緩速。不綁施放者（施放者死了也照樣存在）。
 */
export function lingerPool(world, x, y, pool, damage) {
  const last = new Map();
  const seconds = pool.ticks * pool.tick;
  warnShape(world, null, { kind: "circle", x, y, r: pool.radius }, seconds, "heavy");
  world.hazards = (world.hazards ?? []).filter((z) => z.until > world.tick);
  world.hazards.push({ x, y, r: pool.radius, until: world.tick + ticks(seconds) }); // 機器人會避開
  for (let i = 0; i < pool.ticks; i++) {
    schedule(world, i * pool.tick, (w) => {
      for (const h of hitHeroes(w)) { // 站在殘留圈裡的每一位英雄
        if (!h.alive || !circleHitsCircle(x, y, pool.radius, h.x, h.y, h.r)) continue;
        const prev = last.get(h.id);
        if (prev !== undefined && w.tick - prev < ticks(pool.hitInterval)) continue;
        last.set(h.id, w.tick);
        const r = dealDamage(w, { source: null, target: h, base: damage, type: "magic", tags: { skill: "despairPool" }, origin: { x, y } });
        if (r) applyStatus(w, h, "slow", { duration: pool.slowTime, amount: pool.slow });
      }
    });
  }
}

// ---------------------------------------------------------------- 形狀判定

/** 規格的螢幕角度（0° 朝畫面上方、順時針，DewCollider 的 sin/cos 寫法）→ 本作的方向角（x 右、y 下）。 */
export const screenAngle = (deg) => -Math.PI / 2 + deg * DEG;

/**
 * 扇環（DewCollider.GeneratePolygonPoints_ArcDonut）：內外半徑 inner／outer（inner > outer 時兩者互換，等同原資料的多邊形）、
 * 中心角 dir、全角 arcDeg（≥ 359 為整圈）。目標圓（tx, ty, tr）碰到就算。
 */
export function hitsArcDonut(cx, cy, inner, outer, dir, arcDeg, tx, ty, tr) {
  const lo = Math.min(inner, outer), hi = Math.max(inner, outer);
  const d = dist(cx, cy, tx, ty);
  if (d > hi + tr || d < lo - tr) return false;
  if (arcDeg >= 359) return true;
  const half = (arcDeg / 2) * DEG;
  const off = Math.abs(wrapAngle(angleTo(cx, cy, tx, ty) - dir));
  return off <= half + (d > 0 ? Math.asin(Math.min(1, tr / d)) : Math.PI);
}

/** 點在多邊形內（偶奇規則）。pts：[[x, y], …]。 */
export function pointInPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * 扇環的預警：沒有傷害，只畫圖（visualOnly）。圓心內的實心圓／扇形用原生預警；有內半徑的環用一圈小矩形拼。
 * 小矩形照真正的判定（hitsArcDonut）擺：拼起來的環＝真正打得到的環（票 #57，使用者決定 2026-12-09：以前照舊畫面的假斜視壓扁 0.8，
 * 南北向比真正的判定小一圈）。舊畫面畫圓形預警時自己壓扁 0.8、矩形不壓，所以舊畫面這一招看起來是真的圓（跟其他圓形預警的扁度不同）。
 */
export function arcDonutTelegraph(world, source, cx, cy, inner, outer, dir, arcDeg, seconds, style = "boss") {
  const lo = Math.min(inner, outer), hi = Math.max(inner, outer);
  if (lo <= 0.01) {
    const shape = arcDeg >= 359 ? { kind: "circle", x: cx, y: cy, r: hi } : { kind: "arc", x: cx, y: cy, r: hi, dir, halfArc: (arcDeg / 2) * DEG };
    warnShape(world, source, shape, seconds, style);
    return 1;
  }
  const bands = Math.max(1, Math.ceil((hi - lo) / 4));
  const span = Math.min(360, arcDeg) * DEG;
  let n = 0;
  for (let b = 0; b < bands; b++) {
    const r0 = lo + ((hi - lo) * b) / bands, r1 = lo + ((hi - lo) * (b + 1)) / bands, rm = (r0 + r1) / 2;
    const segs = Math.max(1, Math.ceil((span * rm) / 3.6));
    const step = span / segs;
    // 每一塊：中心角 th，長邊沿切線（往角度變大的方向），徑向從 a0 到 r1。
    // 第二層起往內多蓋 0.25 格：矩形的內緣在接縫處離圓心比 r0 遠一點，不多蓋的話兩層之間會有細縫。
    // 長度：跟鄰塊的接縫那一側照外緣算（外緣的接縫也蓋住，多 2%）；扇環兩端的那一側照中間的半徑算（直的邊對斜的扇邊，內外各差一點點，不會整段超出扇邊）。
    const a0 = b > 0 ? r0 - 0.25 : r0, ra = (a0 + r1) / 2;
    const seam = r1 * Math.tan(step / 2) * 1.02, edge = ra * Math.tan(step / 2);
    const ring = arcDeg >= 359;
    for (let i = 0; i < segs; i++) {
      const th = dir - span / 2 + step * (i + 0.5);
      const back = !ring && i === 0 ? edge : seam, front = !ring && i === segs - 1 ? edge : seam; // 角度變小那側、變大那側
      warnShape(world, source, { kind: "rect", x: cx + Math.cos(th) * ra, y: cy + Math.sin(th) * ra, dir: Math.atan2(Math.cos(th), -Math.sin(th)), offset: (front - back) / 2, length: back + front, width: r1 - a0 }, seconds, style);
      n++;
    }
  }
  return n;
}

/** 多邊形（凸梯形）的預警：沿長軸切成幾段矩形（安全影用 "safe" 綠色）。axis：起點、方向、長度、起訖半寬。 */
export function trapezoidTelegraph(world, source, x, y, dir, length, halfNear, halfFar, seconds, style = "safe", pieces = 6) {
  const areas = [];
  for (let i = 0; i < pieces; i++) {
    const t0 = i / pieces, t1 = (i + 1) / pieces, tm = (t0 + t1) / 2;
    const half = halfNear + (halfFar - halfNear) * tm;
    areas.push(warnShape(world, source, frontRect(x, y, dir, length * tm, (length / pieces) * 1.02, half * 2), seconds, style));
  }
  return areas;
}

// ---------------------------------------------------------------- 「英雄剛放了技能」偵測（躍棘甲蟲的反應後跳）

/**
 * 規格：ActorManager 的 actor add 事件——英雄（firstEntity＝目標）用非普攻、非位移（St_M_）技能建立了實體。
 * 本作沒有 actor 事件匯流排：改看英雄 Q/W/E/R 技能的冷卻或充能在這個 tick 有沒有被扣（一 tick 算一次，結果快取在 world）。
 */
export function heroCastThisTick(world) {
  const memo = world.despairCastMemo ?? (world.despairCastMemo = { tick: -1, cast: false, snap: {} });
  if (memo.tick === world.tick) return memo.cast;
  const fresh = memo.tick === world.tick - 1; // 上一次取樣不是前一個 tick（剛出生、暫停過）就只重新取樣、不比較
  memo.tick = world.tick;
  memo.cast = false;
  const h = world.hero;
  for (const slot of ["q", "w", "e", "r"]) {
    const s = h?.skills?.[slot];
    if (!s) continue;
    const prev = memo.snap[slot];
    const now = { id: s.id ?? s.def?.id, cd: s.cooldownUntil ?? 0, ch: s.charges ?? 0 };
    if (fresh && prev && prev.id === now.id && (now.cd > prev.cd + 1 || now.ch < prev.ch)) memo.cast = true;
    memo.snap[slot] = now;
  }
  return memo.cast;
}

// ---------------------------------------------------------------- 衍生物

/**
 * 地面裝飾實體（穿行獸的蛋）：type "summon"、team "enemy"，不可被打、沒有碰撞，不算進房間人口；畫面用 contentId 的繪製器。
 * 回傳實體，呼叫者負責時間到時 alive = false。
 */
export function spawnDecor(world, contentId, x, y, extra = {}) {
  return addEntity(world, {
    type: "summon", team: "enemy", kind: "despairDecor", contentId, behavior: "despairEgg",
    x, y, r: 0.5, mass: 1, body: false, hittable: false, hp: 1, maxHp: 1, armor: 0, ad: 0, ap: 0,
    statuses: {}, shields: [], marks: {}, dir: 0, action: null, cooldowns: {}, ai: {}, params: { cost: 0 }, moves: {},
    spawning: false, spawnUntil: 0, invulnUntil: 0, unstoppable: true, noDrops: true, ...extra,
  });
}

/** 離開房間的射線：從 (x, y) 沿 dir 走到房間內框（離牆 m）為止的點。 */
export function rayToRoomEdge(world, x, y, dir, m) {
  const dx = Math.cos(dir), dy = Math.sin(dir);
  let t = Infinity;
  if (dx > 1e-6) t = Math.min(t, (world.room.w - m - x) / dx);
  if (dx < -1e-6) t = Math.min(t, (m - x) / dx);
  if (dy > 1e-6) t = Math.min(t, (world.room.h - m - y) / dy);
  if (dy < -1e-6) t = Math.min(t, (m - y) / dy);
  if (!Number.isFinite(t) || t < 0) t = 0;
  return { x: x + dx * t, y: y + dy * t, length: t };
}

// ---------------------------------------------------------------- 首領共用（zone_despair_boss.js、zone_despair_boss_hard.js）

export const arenaCenter = (world) => ({ x: world.room.w / 2, y: world.room.h / 2 });
export const isHard = (world) => !!world.encounter?.scale?.hardBoss;
export const specialSkill = (world) => world.encounter?.scale?.specialSkill ?? 0.25;
/** 地上平面的「onUnitSphere.Flattened()」：長度 0–1（沒有重新正規化）。 */
export function flatSphere(world) {
  const z = nextFloat(world.rng) * 2 - 1, a = nextFloat(world.rng) * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - z * z));
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}
/** insideUnitCircle：單位圓內均勻分布。 */
export function insideCircle(world) {
  const a = nextFloat(world.rng) * Math.PI * 2, r = Math.sqrt(nextFloat(world.rng));
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}
/** 首領衍生物（穿行獸、孵化器、石柱）：沿用首領房的強度、不掉落、首領死亡時一起清掉。 */
export function spawnMinion(world, boss, id, x, y, spawnTime = 0.8) {
  const p = inRoom(world, x, y, 1.5);
  const m = createEnemy(world, id, p.x, p.y, { scale: world.encounter?.scale ?? { hp: 1, damage: 1 }, spawnTime, mirage: false });
  m.noDrops = true;
  m.summonerId = boss.id;
  return m;
}
