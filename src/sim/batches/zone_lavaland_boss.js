// 熔脊首領「赤燼泰坦」（Mon_LavaLand_BossInfernus，enemy.0033）的 AI（照規格 portable/BOSS_INFERNUS.md、boss_batch8_parameters.json）。
// 兩個招式池（規格 BOSS_POOL_RULES：普通／簡單用 pool 0，困難／夢魘用 pool 1）：
//   pool 0：無敵柱（生命 < 66.7%）→ 噴火（< 33.3%）→ 踐踏 → 跳躍（落地後 25 顆隕石）；普攻＝重拳（扇形＋撞牆擊退）
//   pool 1：火柱爆發（生命 < 60%）→ 橫掃（機率 0）→ 突進（命中接橫掃）→ 跳躍（落地後 50% 咆哮環彈、否則隕石）→ 踐踏；普攻＝強化重拳
// 每 0.25 秒依序掃池：擲骰 ≤ 機率×0.25、冷卻好、（有施放範圍的）在射程、生命條件嚴格在區間內 → 第一個通過的就放。
// 撞牆擊退：被重拳打中會被推開，撞到牆或障礙再受 0.7×AP 並暈眩 0.5 秒（zone_lavaland_common.js wallStun）。
// 運鏡：無敵柱升起時一段 2.6 秒演出（看首領 → 看柱子 → 回英雄，只放一次）；跳躍落地、火柱爆發、護盾破碎用不鎖操作的 camera.cue。

import { passesThrough } from "../uncollidable.js";
import { emit, ticks } from "../world.js";
import { angleTo, dist, clamp, lerp, turnToward, circleHitsCircle } from "../geometry.js";
import { nextFloat, range as randRange, int, shuffle } from "../rng.js";
import { spawnArea, shapeHits, cancelArea } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { hitHeroes, standingOf } from "../heroes.js";
import { startAction, angleToHero, walkToward, inRange, enemySpeed, createEnemy } from "../enemies/common.js";
import { predictHero, clampRoom } from "../enemies/ink_enemies.js";
import { startCutscene } from "../cutscene.js";
import { DEG, later, charges, dmgOf, daze, dazed, specialMult, wallStun, dashPhase, insideCircle } from "./zone_lavaland_common.js";
import { pillarFire } from "./zone_lavaland_enemies.js";

const PILLAR_ID = "enemy.lava_pillar";
const hardPool = (world) => !!world.encounter?.scale?.hardBoss;
const hit = (e, coef, stat, element = null) => ({ damage: dmgOf(e, coef, stat), type: stat === "ad" ? "physical" : "magic", element });
const throttle = (world, kind, target, seconds) => {
  world.lavaThrottle = world.lavaThrottle ?? {};
  const map = (world.lavaThrottle[kind] = world.lavaThrottle[kind] ?? {});
  const last = map[target.id];
  if (last !== undefined && world.enemyClock - last <= ticks(seconds)) return false; // 規格：首擊記時間，之後嚴格超過間隔才通過
  map[target.id] = world.enemyClock;
  return true;
};

// ---------------------------------------------------------------- 初始化、無敵狀態、每 tick 的檢查

function init(world, e) {
  if (e.ai.init) return;
  e.ai.init = true;
  e.ai.inv = { shield: false, jump: false };
  e.ai.jets = [];
  e.ai.pillarIds = [];
}

function syncInvuln(e) {
  const on = e.ai.inv.shield || e.ai.inv.jump;
  if (on) e.invulnUntil = 1e12;
  else if (e.invulnUntil >= 1e12) e.invulnUntil = 0;
  e.ai.phase2 = e.ai.inv.shield; // 顯示層：護盾中首領光暈更亮（lighting.js 讀 ai.phase2）
}

/** 無敵柱：柱子全倒 → 解除無敵與冷卻鎖（之後才開始算 45 秒冷卻）。 */
function checkShield(world, e) {
  if (!e.ai.inv.shield) return;
  const alive = e.ai.pillarIds.map((id) => world.entities.find((x) => x.id === id && x.alive)).filter(Boolean);
  for (const p of alive) pillarFire(world, p, e);
  if (alive.length) return;
  e.ai.inv.shield = false;
  e.ai.pillarIds = [];
  if (e.ai.shieldRing) cancelArea(world, e.ai.shieldRing);
  e.ai.shieldRing = null;
  charges.unlock(world, e, "titanShield", e.moves.titanShield);
  emit(world, "boss.land", { x: e.x, y: e.y, entityId: e.id, shieldBreak: true });
  emit(world, "lava.shieldBreak", { entityId: e.id, x: e.x, y: e.y });
}

/** 噴火的火流半徑隨飛行距離由 0.4 長到 1.8（規格 collisionRadiusRange 依 normalizedPosition 插值）。 */
function growJets(e) {
  if (!e.ai.jets.length) return;
  const m = e.moves.titanBreath;
  e.ai.jets = e.ai.jets.filter((p) => p.alive);
  for (const p of e.ai.jets) p.r = lerp(m.jetRadius[0], m.jetRadius[1], clamp(p.traveled / m.maxDist, 0, 1));
}

// ---------------------------------------------------------------- 招式池

/** 規格池判定。pool：[[招式名, 每秒機率, 生命區間?]]。 */
function choose(world, e, pool) {
  const frac = e.hp / e.maxHp;
  for (const [name, chance, hpRange] of pool) {
    if (nextFloat(world.rng) > chance * (e.params.thinkInterval ?? 0.25)) continue; // 等號可以通過（含機率 0 且取樣恰為 0）
    const m = e.moves[name];
    if (!charges.ready(world, e, name, m)) continue;
    if (m.range && !inRange(world, e, m.range)) continue;
    if (hpRange && !(frac > hpRange[0] && frac < hpRange[1])) continue;
    MOVES[name](world, e);
    return true;
  }
  return false;
}

const POOL_NORMAL = [["titanShield", 1, [0, 0.66667]], ["titanBreath", 1, [0, 0.33334]], ["titanStomp", 1], ["titanJump", 1]];
const POOL_HARD = [["titanBomb", 1, [0, 0.6]], ["titanSwipe", 0], ["titanDash", 0.6], ["titanJump", 1], ["titanStomp", 1]];

export const lavaInfernus = {
  preUpdate(world, e) {
    init(world, e);
    if (!e.action && e.ai.inv.jump) { e.ai.inv.jump = false; e.hidden = false; e.hittable = true; e.phasing = false; e.jumpHeight = 0; } // 保險：跳躍被打斷時復原（首領不可阻擋、不會有幻膚，理論上不會發生）
    checkShield(world, e);
    growJets(e);
    syncInvuln(e);
    return false;
  },
  think(world, e) {
    init(world, e);
    if (dazed(world, e)) return true;
    return choose(world, e, hardPool(world) ? POOL_HARD : POOL_NORMAL);
  },
  act(world, e, dt) {
    init(world, e);
    if (dazed(world, e)) { e.moving = false; return; }
    const h = world.hero;
    const basic = hardPool(world) ? "titanAltPunch" : "titanPunch", m = e.moves[basic];
    if (inRange(world, e, m.range) && charges.ready(world, e, basic, m)) { MOVES[basic](world, e); return; }
    if (dist(e.x, e.y, h.x, h.y) - h.r - e.r > 1.2) walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 1);
    else e.dir = angleToHero(world, e);
  },
};

// ---------------------------------------------------------------- 招式

const MOVES = {
  /** 重拳（普攻）：0.8 秒前搖 → 扇形（規格 8 點多邊形，近似扇形 r7.2、半角 62°）0.92×AD 火 → 命中者沿施放方向撞牆擊退。 */
  titanPunch(world, e) {
    const m = e.moves.titanPunch;
    charges.use(world, e, "titanPunch", m);
    const dir = angleToHero(world, e);
    e.dir = dir;
    startAction(world, e, "titanPunch", [
      { name: "windup", seconds: m.channel, onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "arc", x: self.x, y: self.y, r: m.radius, dir, halfArc: m.halfArcDeg * DEG }, delay: m.channel, ...hit(self, m.coef, m.stat, "fire"), style: "boss", tags: { skill: "infernusPunch" }, hitstop: 0.06, onHit: (w2, t) => wallStun(w2, self, t, dir, self.moves.titanWallStun) }) },
      { name: "recover", seconds: m.post },
    ]);
  },

  /** 強化重拳（pool 1 普攻）：0.6 秒前搖 → 前方扇環（規格多邊形 r3.1–8.1、±25°，近似矩形 6.4×5 前移 5.6）1×AD 火、擊飛 → 撞牆擊退（施放者→受害者方向，額外 +2 格）。 */
  titanAltPunch(world, e) {
    const m = e.moves.titanAltPunch;
    charges.use(world, e, "titanAltPunch", m);
    const dir = angleToHero(world, e);
    e.dir = dir;
    startAction(world, e, "titanAltPunch", [
      { name: "windup", seconds: m.channel + m.damageDelay, onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.offset, length: m.length, width: m.width }, delay: m.channel + m.damageDelay, ...hit(self, m.coef, m.stat, "fire"), knockup: m.knockup, style: "boss", tags: { skill: "infernusAltPunch" }, hitstop: 0.06, onHit: (w2, t) => wallStun(w2, self, t, angleTo(self.x, self.y, t.x, t.y), self.moves.titanWallStun, { addDist: m.addDist }) }) },
      { name: "recover", seconds: m.post },
    ]);
  },

  /**
   * 踐踏：0.85 秒前搖（腳下 r4.75 預警）→ 0.8×AD、擊飛、暈眩 0.75 → 抽一種噴發圖樣（9 向全周／前方 5 向），
   * 6 波由內往外（半徑 3＋2.5×波），每波間隔 0.035 秒；每個噴發點 0.7 秒預警後 1.5×AP 火、擊飛、擊退 4.25。
   * 同一目標被噴發打中後 1.5 秒內不會再被噴發打中（規格 Ad_EruptionHit，跨實例共用）。
   * 假設：規格「貼地高度差 > 2 就停用該方向」改為「出房間或撞進障礙就停用」。
   */
  titanStomp(world, e) {
    const m = e.moves.titanStomp;
    charges.use(world, e, "titanStomp", m);
    const p = predictHero(world, m.predict, randRange(world.rng, 0.4, 1));
    const dir = angleTo(e.x, e.y, p.x, p.y);
    e.dir = dir;
    startAction(world, e, "titanStomp", [
      {
        name: "windup", seconds: m.channel + m.damageDelay,
        onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "circle", x: self.x, y: self.y, r: m.radius }, delay: m.channel + m.damageDelay, ...hit(self, m.coef, m.stat), knockup: m.knockup, style: "boss", tags: { skill: "infernusStomp" }, hitstop: 0.08, onHit: (w2, t) => applyStatus(w2, t, "stun", { duration: m.stun, source: self }) }),
        onEnd: (w, self) => eruptions(w, self, dir),
      },
      { name: "recover", seconds: m.post },
    ]);
  },

  /**
   * 跳躍：升空（無敵、不可選取、隱身）0.2＋0.1 秒 → 選英雄位置＋隨機 3 格內的落點，顯示 r4 預警並瞬移過去
   * → 1 秒後 0.1 秒落下 → 2×AP、擊飛、暈眩 1 秒 → 25 顆隕石（困難池 50% 改成咆哮）→ 發呆 0.7 秒。
   */
  titanJump(world, e) {
    const m = e.moves.titanJump;
    charges.use(world, e, "titanJump", m);
    startAction(world, e, "titanJump", [
      { name: "charge", seconds: m.channel },
      {
        name: "rise", seconds: m.ascend,
        onStart: (w, self) => { self.ai.inv.jump = true; syncInvuln(self); self.hittable = false; self.phasing = true; emit(w, "boss.jump", { entityId: self.id }); },
        onTick: (w, self, a) => { self.jumpHeight = 3 * Math.min(1, a.t / m.ascend); },
        onEnd: (w, self) => { self.hidden = true; },
      },
      {
        name: "air", seconds: m.beforeTelegraph + m.telegraph,
        onStart: (w, self, a) => {
          // 規格：選隨機英雄（單人＝英雄），AI 位置＋onUnitSphere×3（水平分量），貼地後瞬移
          const h = w.hero;
          const z = randRange(w.rng, -1, 1), phi = nextFloat(w.rng) * Math.PI * 2, mag = Math.sqrt(1 - z * z) * m.landRandom;
          a.data.land = clampRoom(w, h.x + Math.cos(phi) * mag, h.y + Math.sin(phi) * mag, 2);
          later(w, m.beforeTelegraph, (w2) => {
            if (!self.alive || self.action !== a) return; // 招式已經被打斷：不落地、不瞬移
            const p = a.data.land;
            spawnArea(w2, { source: self, shape: { kind: "circle", x: p.x, y: p.y, r: m.landRadius }, delay: m.telegraph + m.descend + m.landDelay, ...hit(self, m.landCoef, m.landStat), knockup: m.landKnockup, style: "boss", tags: { skill: "infernusLand" }, hitstop: 0.1, onHit: (w3, t) => applyStatus(w3, t, "stun", { duration: m.landStun, source: self }) });
            self.x = p.x; self.y = p.y; // 瞬移（不被障礙擋住，落點已在房間內）
          });
        },
      },
      {
        name: "dash", seconds: m.descend,
        onStart: (w, self) => { self.hidden = false; },
        onTick: (w, self, a) => { self.jumpHeight = 3 * (1 - Math.min(1, a.t / m.descend)); },
        onEnd: (w, self, a) => {
          self.jumpHeight = 0; self.hittable = true; self.phasing = false;
          self.ai.inv.jump = false; syncInvuln(self);
          emit(w, "boss.land", { x: self.x, y: self.y, entityId: self.id });
          // 困難池：value < 0.5 接咆哮，否則隕石（規格 Jump 結尾分支）
          if (hardPool(w) && nextFloat(w.rng) < 0.5) {
            a.phases.splice(a.index + 1, a.phases.length, ...roarPhases(self));
          } else {
            meteors(w, self, m.meteorCount);
          }
        },
      },
      { name: "recover", seconds: m.postDaze + m.landDelay },
    ], { onInterrupt: (w, self) => { self.ai.inv.jump = false; syncInvuln(self); } }); // 跳躍途中被打斷（清醒夢「無害低語」拿掉不可阻擋後才會發生）：跳躍的無敵要解除，不然會留到下一次跳
  },

  /**
   * 噴火：1.3 秒前搖（前方火焰扇預警）→ 4.8 秒持續噴出 32 道火流（每 0.15 秒一道），一邊轉向追蹤你
   * （轉速依已噴比例 60→120 °/秒）；火流速 50 減到 5、最遠 15、半徑 0.4→1.8，1×AP 火 DoT（同一目標每 0.125 秒最多一次）→ 發呆 1 秒。
   * 規格：開噴前讓英雄現形 8 秒。
   */
  titanBreath(world, e) {
    const m = e.moves.titanBreath;
    charges.use(world, e, "titanBreath", m);
    const dir0 = angleToHero(world, e);
    e.dir = dir0;
    startAction(world, e, "titanBreath", [
      { name: "windup", seconds: m.channel, onStart: (w, self) => spawnArea(w, { source: self, visualOnly: true, style: "boss", delay: m.channel, follow: true, shape: { kind: "arc", x: self.x, y: self.y, r: m.maxDist, dir: dir0, halfArc: m.warnHalfArcDeg * DEG } }) },
      {
        name: "charge", seconds: m.spawns * m.interval,
        onStart: (w, self, a) => {
          a.data.shots = 0;
          const h = w.hero;
          if (h.stealthUntil > w.tick) h.stealthUntil = w.tick; // 規格：Reveal 英雄（解除隱身）
          emit(w, "lava.breath", { entityId: self.id, seconds: m.spawns * m.interval });
        },
        onTick: (w, self, a, dt) => {
          const h = w.hero;
          const speed = lerp(m.rotate[0], m.rotate[1], a.data.shots / m.spawns) * DEG;
          if (h.alive) self.dir = turnToward(self.dir, angleTo(self.x, self.y, h.x, h.y), speed * dt);
          while (a.data.shots < m.spawns && a.t >= a.data.shots * m.interval) { a.data.shots++; jet(w, self); }
        },
      },
      { name: "recover", seconds: m.endDaze },
    ]);
  },

  /**
   * 無敵柱：1 秒前搖 → 首領無敵、不可阻擋；在柱位隨機升起熔脈立柱（2＋英雄數，限 3–5；特殊技能倍率 < 0.9 再 −1）。
   * 柱子全倒才解除無敵，之後才開始算冷卻（規格 lockCooldownUntilKilled）。
   */
  titanShield(world, e) {
    const m = e.moves.titanShield;
    charges.use(world, e, "titanShield", m);
    startAction(world, e, "titanShield", [
      { name: "charge", seconds: m.channel, onStart: (w, self) => { emit(w, "enemy.charge", { entityId: self.id, seconds: m.channel }); },
        onInterrupt: (w, self) => charges.unlock(w, self, "titanShield", m) }, // 還沒召出柱子就被打斷：冷卻鎖要解開（柱子全倒才會解，沒有柱子就永遠鎖住）
      {
        name: "call", seconds: m.post,
        onStart: (w, self) => {
          self.ai.inv.shield = true; syncInvuln(self);
          const count = clamp(2 + standingOf(w), 3, 5) - (specialMult(w) < 0.9 ? 1 : 0); // 2＋存活英雄數（單人 1）
          const spots = shuffle(w.rng, pillarSpots(w).slice()).slice(0, count);
          self.ai.pillarIds = spots.map((s) => {
            const p = createEnemy(w, PILLAR_ID, s.x, s.y, { scale: w.encounter.scale, spawnTime: self.moves.titanShield.pillarSpawn, mirage: false });
            p.summonerId = self.id; // 首領倒下時一起倒
            return p.id;
          });
          self.ai.shieldRing = spawnArea(w, { source: self, visualOnly: true, follow: true, style: "holy", delay: 9999, shape: { kind: "circle", x: self.x, y: self.y, r: self.r + 1.4 } });
          emit(w, "lava.shield", { entityId: self.id, pillars: self.ai.pillarIds });
          if (!self.ai.shieldCutscene) {
            self.ai.shieldCutscene = true;
            const shots = [{ t: 0, focus: { entityId: self.id }, zoom: 1.3, ease: 0.4 }];
            spots.forEach((s, i) => shots.push({ t: 0.7 + i * 0.55, focus: { x: s.x, y: s.y }, zoom: 1.2, ease: 0.35 }));
            shots.push({ t: 0.7 + spots.length * 0.55 + 0.2, focus: "hero", zoom: 1, ease: 0.4 });
            startCutscene(w, { id: "lavaInfernus.shield", seconds: 0.7 + spots.length * 0.55 + 0.7, shots, title: { nameKey: "fx.lava.shield", subKey: "fx.lava.shieldSub" } });
          }
        },
      },
    ]);
  },

  /**
   * 突進（pool 1）：0.75 秒前搖（前方 4×12 預警）→ 先在原地判定矩形 2×AD 火，命中者撞牆擊退（速度 ×1.5、撞牆傷害 ×1.5、額外 +4 格）
   * → 0.25 秒衝 10 格 → 有打中：0.75 秒蓄力接橫掃（r6 2×AD 火）並發呆 1.5 秒；沒打中：發呆 1 秒。
   */
  titanDash(world, e) {
    const m = e.moves.titanDash;
    charges.use(world, e, "titanDash", m);
    const dir = angleToHero(world, e);
    e.dir = dir;
    const shape = () => ({ kind: "rect", x: e.x, y: e.y, dir, offset: m.offset, length: m.length, width: m.width });
    startAction(world, e, "titanDash", [
      { name: "windup", seconds: m.channel, onStart: (w, self) => spawnArea(w, { source: self, visualOnly: true, style: "boss", delay: m.channel, shape: shape() }) },
      dashPhase("dash", m.duration, dir, m.distance, {
        phasing: true,
        onStart: (w, self, a) => {
          a.data.hit = false;
          const s = shape();
          emit(w, "area.hit", { areaId: 0, shape: s, style: "boss", team: "enemy", tag: "infernusDash" });
          for (const h of hitHeroes(w)) { // 矩形裡的每一位英雄都中、各自撞牆擊退（a.data.hit＝有打中任何人）
            if (h.alive && shapeHits(s, h.x, h.y, h.r)) {
              const r = dealDamage(w, { source: self, target: h, base: dmgOf(self, m.coef, m.stat), type: "physical", element: "fire", tags: { skill: "infernusDash" }, hitstop: 0.08 });
              if (r) { a.data.hit = true; wallStun(w, self, h, dir, self.moves.titanWallStun, { speedMul: 1.5, dmgMul: 1.5, addDist: m.addDist }); }
            }
          }
        },
        onEnd: (w, self, a) => {
          const rest = a.data.hit
            ? [{ name: "charge", seconds: m.delay, onStart: (w2, s2) => spawnArea(w2, swipeArea(s2, m.delay + s2.moves.titanSwipe.damageDelay)) }, { name: "recover", seconds: m.postDelay * 1.5 }]
            : [{ name: "recover", seconds: m.postDelay }];
          a.phases.splice(a.index + 1, a.phases.length, ...rest);
        },
      }),
      { name: "recover", seconds: m.postDelay },
    ], { unstoppable: true });
  },

  /** 橫掃（pool 1，機率 0：實際只在突進命中後出現）：0.75 秒前搖 → r6 2×AD 火 → 撞牆擊退（施放者→受害者）。 */
  titanSwipe(world, e) {
    const m = e.moves.titanSwipe;
    charges.use(world, e, "titanSwipe", m);
    startAction(world, e, "titanSwipe", [
      { name: "windup", seconds: m.channel + m.damageDelay, onStart: (w, self) => spawnArea(w, swipeArea(self, m.channel + m.damageDelay)) },
      { name: "recover", seconds: m.post },
    ]);
  },

  /**
   * 火柱爆發（pool 1，生命 < 60%）：1.75 秒前搖（r7 預警）→ 3.5×AD 火、擊退，撞牆擊退加倍（距離 ×2、速度 ×1.5、傷害 ×2）
   * → 0.55 秒後每 0.2 秒在場上升起一根火柱（12＋round(特殊技能倍率×3) 根，彼此 > 2.5 格）：
   *   每根 2 秒預警 → 2.3×AP 火、大擊飛 → 之後 20 秒每 0.4 秒 0.4×AP 火。首領全程不行動；冷卻在招式結束後才開始算。
   */
  titanBomb(world, e) {
    const m = e.moves.titanBomb;
    charges.use(world, e, "titanBomb", m);
    const count = m.spawnCount + Math.round(specialMult(world) * 3);
    startAction(world, e, "titanBomb", [
      {
        name: "charge", seconds: m.channel + m.damageDelay,
        onStart: (w, self) => {
          emit(w, "enemy.charge", { entityId: self.id, seconds: m.channel });
          spawnArea(w, { source: self, shape: { kind: "circle", x: self.x, y: self.y, r: m.radius }, delay: m.channel + m.damageDelay, follow: true, ...hit(self, m.coef, m.stat, "fire"), style: "boss", tags: { skill: "infernusPowerBomb" }, hitstop: 0.12, onHit: (w2, t) => wallStun(w2, self, t, angleTo(self.x, self.y, t.x, t.y), self.moves.titanWallStun, { distMul: 2, speedMul: 1.5, dmgMul: 2 }) });
        },
      },
      {
        name: "call", seconds: m.spawnStartDelay + count * m.spawnInterval + m.instPost / 2,
        onStart: (w, self) => {
          const pts = [];
          for (let i = 0; i < count; i++) later(w, m.spawnStartDelay + i * m.spawnInterval, (w2) => { if (self.alive) flamePillar(w2, self, pickPillarPoint(w2, pts)); });
        },
      },
      { name: "recover", seconds: m.instPost / 2, onEnd: (w, self) => charges.unlock(w, self, "titanBomb", m) },
    ], { onInterrupt: (w, self) => charges.unlock(w, self, "titanBomb", m) }); // 被打斷也要解開冷卻鎖
  },
};

function swipeArea(e, delay) {
  const m = e.moves.titanSwipe;
  return { source: e, shape: { kind: "circle", x: e.x, y: e.y, r: m.radius }, delay, follow: true, ...hit(e, m.coef, m.stat, "fire"), style: "boss", tags: { skill: "infernusSwipe" }, hitstop: 0.08, onHit: (w, t) => wallStun(w, e, t, angleTo(e.x, e.y, t.x, t.y), e.moves.titanWallStun) };
}

/** 踐踏噴發（見 stomp）。 */
function eruptions(world, e, facing) {
  const m = e.moves.titanStomp;
  const pat = m.patterns[int(world.rng, m.patterns.length)];
  const cx = e.x, cy = e.y;
  const dirs = pat.angles.map((deg) => ({ a: (pat.local ? facing : 0) + deg * DEG, on: true }));
  const fire = (wave) => (w) => {
    if (!e.alive) return;
    const r = m.startDistance + m.stepDistance * wave;
    let any = false;
    for (const d of dirs) {
      if (!d.on) continue;
      const x = cx + Math.cos(d.a) * r, y = cy + Math.sin(d.a) * r;
      if (x < 0.5 || y < 0.5 || x > w.room.w - 0.5 || y > w.room.h - 0.5 || blocked(w, x, y)) { d.on = false; continue; }
      any = true;
      const shape = { kind: "circle", x, y, r: m.eruptRadius };
      spawnArea(w, { source: e, visualOnly: true, style: "heavy", delay: m.eruptDelay, shape });
      later(w, m.eruptDelay, (w2) => {
        if (!e.alive) return;
        emit(w2, "area.hit", { areaId: 0, shape, style: "heavy", team: "enemy", tag: "infernusEruption" });
        for (const h of hitHeroes(w2)) { // 噴發圈裡的每一位英雄（限流記在各自身上）
          if (!h.alive || !shapeHits(shape, h.x, h.y, h.r) || passesThrough(w2, h) || w2.cutscene) continue;
          if (!throttle(w2, "erupt", h, m.eruptHitCooldown)) continue;
          dealDamage(w2, { source: e, target: h, base: dmgOf(e, m.eruptCoef, m.eruptStat), type: "magic", element: "fire", knockup: m.eruptKnockup, knockback: { dist: m.eruptKnockback, time: 0.65 }, origin: { x, y }, tags: { skill: "infernusEruption" }, hitstop: 0.04 });
        }
      });
    }
    if (any && wave + 1 < m.waves) later(w, m.waveInterval, fire(wave + 1));
  };
  fire(0)(world);
}

const blocked = (world, x, y) => world.room.rectObstacles.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) || world.room.circleObstacles.some((c) => dist(x, y, c.x, c.y) < c.r);

/** 一道火流（見 breath）。 */
function jet(world, e) {
  const m = e.moves.titanBreath;
  const dir = e.dir;
  const p = spawnProjectile(world, {
    source: e, x: e.x + Math.cos(dir) * m.front, y: e.y + Math.sin(dir) * m.front, dir, speed: m.speed, maxSpeed: m.speed, minSpeed: m.targetSpeed, accel: -m.accel,
    r: m.jetRadius[0], maxDist: m.maxDist, damage: 0, pierce: true, style: "bossBolt", element: "fire",
    onHitRaw: (w, t) => {
      p.hitIds.length = 0; // 可以再打（限流改用受害者共用記錄）
      if (passesThrough(w, t) || !throttle(w, "jet", t, m.minHitInterval)) return false;
      dealDamage(w, { source: e, target: t, base: dmgOf(e, m.coef, m.stat), type: "magic", element: "fire", proc: m.proc, tags: { skill: "infernusBreath", dot: true }, origin: { x: e.x, y: e.y } });
      return false;
    },
  });
  e.ai.jets.push(p);
}

/** 隕石（MeteorSpawner）：count 顆，每顆 15% 瞄準你（預測 0.7 秒、強度 0.25–1），否則落在場上隨機處；各 ±1.5 散布、0.7 秒預警、r1.5 1×AD。 */
function meteors(world, e, count) {
  const m = e.moves.titanMeteor;
  for (let i = 0; i < count; i++) {
    later(world, i * m.interval, (w) => {
      if (!e.alive) return;
      let base;
      if (nextFloat(w.rng) < m.targetedChance) base = predictHero(w, m.delay, randRange(w.rng, 0.25, 1));
      else base = { x: randRange(w.rng, 2, w.room.w - 2), y: randRange(w.rng, 2, w.room.h - 2) };
      const off = insideCircle(w.rng, nextFloat, m.scatter);
      const p = clampRoom(w, base.x + off.x, base.y + off.y, 0.8);
      spawnArea(w, { source: e, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: m.delay, ...hit(e, m.coef, m.stat), style: "heavy", tags: { skill: "infernusMeteor", unblockable: true }, hitstop: 0.02 });
    });
  }
}

/** 咆哮（困難池跳躍後）：1 秒封鎖 → 7 顆慢速環彈（速 2.5、半徑 2.25、穿牆），每 0.2 秒（受害者共用）0.7×AP、小擊退 → 發呆 2 秒。 */
function roarPhases(e) {
  const m = e.moves.titanRoar;
  return [
    { name: "charge", seconds: m.delay, onStart: (w, self) => emit(w, "enemy.charge", { entityId: self.id, seconds: m.delay }) },
    {
      name: "recover", seconds: m.post,
      onStart: (w, self) => {
        emit(w, "lava.roar", { entityId: self.id, x: self.x, y: self.y });
        const start = nextFloat(w.rng) * 360, step = Math.floor(360 / m.count); // 規格：整數 360/count 增角
        for (let i = 0; i < m.count; i++) {
          const dir = (start + step * i) * DEG;
          const p = spawnProjectile(w, {
            source: self, x: self.x + Math.cos(dir) * m.front, y: self.y + Math.sin(dir) * m.front, dir, speed: m.speed, r: m.radius, maxDist: m.maxDist, damage: 0, pierce: true, passWalls: true, style: "bossBolt",
            onHitRaw: (w2, t) => {
              p.hitIds.length = 0;
              if (passesThrough(w2, t) || !throttle(w2, "titanRoar", t, m.interval)) return false;
              dealDamage(w2, { source: self.alive ? self : null, target: t, base: dmgOf(self, m.coef, m.stat), type: "magic", knockback: { dist: m.knockback, time: m.knockbackTime }, origin: { x: p.x, y: p.y }, tags: { skill: "infernusRoar" } });
              return false;
            },
          });
          spawnArea(w, { source: p, visualOnly: true, follow: true, style: "boss", delay: m.maxDist / m.speed, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius } }); // 跟著環彈移動的危險圈
        }
      },
    },
  ];
}

/** 柱位（規格「柱位置管理器」）：首領房資料 params.pillarSpots，沒有就以房間中心為圓心排 6 個。 */
function pillarSpots(world) {
  const spots = world.content.get(world.roomId)?.params?.pillarSpots;
  if (spots?.length) return spots;
  const cx = world.room.w / 2, cy = world.room.h / 2;
  return Array.from({ length: 6 }, (_, i) => ({ x: cx + Math.cos((i / 6) * Math.PI * 2) * 10, y: cy + Math.sin((i / 6) * Math.PI * 2) * 8 }));
}

/** 火柱落點：先抽一個備用點，再最多試 8 次「在場地半徑內、與已接受點距離 > 2.5」；失敗就用備用點但不記錄（規格）。 */
function pickPillarPoint(world, accepted) {
  const cx = world.room.w / 2, cy = world.room.h / 2, R = Math.min(world.room.w, world.room.h) / 2 - 1.5;
  const sample = () => ({ x: randRange(world.rng, 2, world.room.w - 2), y: randRange(world.rng, 2, world.room.h - 2) });
  const fallback = sample();
  for (let i = 0; i < 8; i++) {
    const p = sample();
    if (dist(p.x, p.y, cx, cy) >= R) continue;
    if (accepted.some((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 <= 6.25)) continue;
    accepted.push(p);
    return p;
  }
  return fallback;
}

/** 一根火柱（PowerBomb_FlamePillar）。 */
function flamePillar(world, e, p) {
  const m = e.moves.titanBomb;
  const shape = { kind: "circle", x: p.x, y: p.y, r: m.pillarRadius };
  spawnArea(world, {
    source: null, team: "enemy", shape, delay: m.initDelay, ...hit(e, m.firstCoef, "ap", "fire"), knockup: 2.5, style: "boss", tags: { skill: "infernusFlamePillar", unblockable: true }, hitstop: 0.04,
    onResolve: (w) => {
      const total = m.tickCount * m.tickInterval;
      spawnArea(w, { source: null, team: "enemy", visualOnly: true, style: "heavy", delay: total, shape });
      w.hazards = (w.hazards ?? []).filter((z) => z.until > w.tick);
      w.hazards.push({ x: p.x, y: p.y, r: m.pillarRadius, until: w.tick + ticks(total) });
      emit(w, "lava.ground", { x: p.x, y: p.y, r: m.pillarRadius, seconds: total, skill: "infernusFlamePillar" });
      const tick = (i) => (w2) => {
        for (const h of hitHeroes(w2)) if (h.alive && circleHitsCircle(p.x, p.y, m.pillarRadius, h.x, h.y, h.r)) dealDamage(w2, { source: e.alive ? e : null, target: h, base: dmgOf(e, m.tickCoef, "ap"), type: "magic", element: "fire", proc: m.tickProc, tags: { skill: "infernusFlamePillar", dot: true }, origin: p, quiet: true });
        if (i + 1 < m.tickCount) later(w2, m.tickInterval, tick(i + 1));
      };
      later(w, 1 / 60, tick(0)); // 規格：等一幀後開始逐跳
    },
  });
}
