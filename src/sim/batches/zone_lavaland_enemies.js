// 熔脊（Zone_LavaLand）一般敵人 AI（照規格 portable/LAVA_*.md 與 lava_enemy_parameters.json）：
//   燎痕追跡者 lavaWolf      — 近身咬；受傷後 20% 機率自爆（2 秒後原地爆炸，爆前 6 格內同伴跟著自爆）
//   赤縫伏蛛   lavaSpider    — 不在近身範圍就吐熔彈；25% 機率跳到你背後；近身前衝咬
//   赤爐重拳   lavaMagmadon  — 五發落彈＋扇形重拳；6 格內環爆並向四方拋出熔岩落彈（落地留火池）
//   裂焰行者   lavaElemental — 10 格直線火痕＋末端爆燃；地點爆炸（留火池）；太近就後撤；低血移形到你身後自爆
//   熔脈立柱   lavaPillar    — 首領赤燼泰坦的無敵柱：不動、不可阻擋，每 0.6 秒朝首領射出能量彈（純表現）
// 每種敵人：think() 依規格決策週期（0.5 秒）決定放特殊招；act() 每 tick 追擊與普攻。dazed＝規格 Daze（不行動）。

import { emit, ticks, moveEntity } from "../world.js";
import { angleTo, dist, clamp } from "../geometry.js";
import { nextFloat, range as randRange } from "../rng.js";
import { spawnArea } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage, killEntity, addShield } from "../combat.js";
import { startAction, ready, setCooldown, angleToHero, walkToward, inRange, postOf, channelOf, enemySpeed } from "../enemies/common.js";
import { predictHero, predictionStrength, clampRoom } from "../enemies/ink_enemies.js";
import { DEG, easeOutCubic, later, charges, dmgOf, slowHero, daze, dazed, fireGround, dashPhase, insideCircle } from "./zone_lavaland_common.js";

const hit = (e, coef, stat, element = null) => ({ damage: dmgOf(e, coef, stat), type: stat === "ad" ? "physical" : "magic", element });

/** 追擊；在射程內且冷卻好就出普攻。 */
function chase(world, e, dt, range, stopPad = 0.2) {
  const h = world.hero;
  if (!inRange(world, e, range * 0.85)) walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + stopPad);
  else e.dir = angleToHero(world, e);
}

/** 小頭目的額外移速（規格：燎痕追跡者 +30%）：生成後第一次更新時套用一次。 */
function initOnce(e) {
  if (e.ai.lavaInit) return;
  e.ai.lavaInit = true;
  if (e.miniBoss && e.mods.moveSpeedBonus) e.speed *= 1 + e.mods.moveSpeedBonus;
}

/**
 * 被打斷的保護：暈眩或幻膚（mirage_skin.js 的 interruptEnemy）會直接清掉 e.action、不跑 onEnd。
 * 沒有動作時把位移招的暫時狀態（隱身、穿透、跳躍高度、不可選取、後撤的不可阻擋）復原，避免卡成隱形或浮空。每 tick 由 preUpdate 呼叫。
 */
function restoreIfInterrupted(e) {
  // 自爆預警被取消（幻膚破盾會 cancelAreasFrom）而自己還活著：結束自爆流程，回到一般行為（冷卻已用掉，不會再自爆）
  if (e.ai.blastArea && !e.ai.blastArea.alive && e.alive) { e.ai.blastArea = null; e.ai.sd = false; e.ai.shiftDone = false; e.ai.dazedUntil = 0; e.hidden = false; }
  if (e.action) return false;
  if (e.ai.sd || e.ai.shiftDone) return false; // 自爆流程中（最後才隱身並死亡）
  if (e.hidden) e.hidden = false;
  if (e.phasing) e.phasing = false;
  if (e.jumpHeight) e.jumpHeight = 0;
  if (!e.hittable && e.alive) e.hittable = true;
  if (e.ai.wasUnstoppable !== undefined) { e.unstoppable = e.ai.wasUnstoppable; e.ai.wasUnstoppable = undefined; }
  return false;
}

// ================================================================ 燎痕追跡者（enemy.0038）
export const lavaWolf = {
  preUpdate: (world, e) => restoreIfInterrupted(e),
  think(world, e) {
    initOnce(e);
    const m = e.moves.wolfBlast;
    // 規格：有立即要求就略過機率、血量與射程；否則 value < 0.2、生命 < 0.99、在 AI 射程 8 內。都要自爆就緒。
    const wants = e.ai.immediate || (nextFloat(world.rng) < m.chance && e.hp / e.maxHp < m.hpBelow && inRange(world, e, m.range));
    if (wants && !e.ai.sd && !e.ai.blastUsed) { // 規格：冷卻＝無窮 → 一生只能自爆一次
      e.ai.blastUsed = true;
      wolfSelfDestruct(world, e);
      if (!e.ai.propagated) {
        e.ai.propagated = true;
        // 傳播：0.1–0.35 秒後，以當下位置查半徑 6 的同型狼（含自己），全部設立即自爆要求（沒有陣營、血量過濾）
        later(world, randRange(world.rng, m.propagateDelay[0], m.propagateDelay[1]), (w) => {
          for (const o of w.entities) if (o.alive && o.contentId === e.contentId && dist(o.x, o.y, e.x, e.y) <= m.propagateRadius) { o.ai.immediate = true; emit(w, "lava.chain", { fromId: e.id, toId: o.id, x: o.x, y: o.y }); }
        });
      }
    }
    return false; // 規格：施放後仍要求追擊
  },
  act(world, e, dt) {
    initOnce(e);
    if (dazed(world, e)) { e.moving = false; return; }
    const m = e.moves.wolfBite;
    if (!e.ai.sd && inRange(world, e, m.range) && ready(world, e, "wolfBite")) {
      const dir = angleToHero(world, e);
      e.dir = dir;
      setCooldown(world, e, "wolfBite", m.cooldown);
      const windup = channelOf(e, m.channel) + m.delay;
      startAction(world, e, "wolfBite", [
        { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.offset, length: m.length, width: m.width }, delay: windup, ...hit(self, m.coef, m.stat), style: "danger", tags: { skill: "lavaWolfBite" }, knockback: { dist: m.knockback, time: 0.15 }, hitstop: 0.03 }) },
        { name: "recover", seconds: postOf(e, m.post) },
      ]);
      return;
    }
    chase(world, e, dt, m.range);
  },
};

/** 自爆：跟著狼移動的預警圈，explodeDelay−0.2 秒後自己發呆，再 0.2 秒爆炸（3×AP 火、擊退），然後自己死亡。 */
function wolfSelfDestruct(world, e) {
  const m = e.moves.wolfBlast;
  e.ai.sd = true;
  e.unstoppable = true; // 規格：永久不可阻擋（暈眩不會打斷）
  emit(world, "enemy.charge", { entityId: e.id, seconds: m.explodeDelay });
  e.ai.blastArea = spawnArea(world, {
    source: e, shape: { kind: "circle", x: e.x, y: e.y, r: m.radius }, delay: m.explodeDelay, follow: true,
    ...hit(e, m.coef, m.stat, "fire"), style: "heavy", tags: { skill: "lavaWolfBlast" }, knockback: { dist: m.knockback, time: 0.25 }, hitstop: 0.05,
    onResolve: (w) => { if (e.alive) { e.hidden = true; killEntity(w, e, null); } }, // 先結算傷害，再呼叫 Kill（自爆前被打死＝跟著取消）
  });
  later(world, m.explodeDelay - 0.2, (w) => { if (e.alive) daze(w, e, 10); });
}

// ================================================================ 赤縫伏蛛（enemy.0035）
export const lavaSpider = {
  preUpdate: (world, e) => restoreIfInterrupted(e),
  think(world, e) {
    const m = e.moves;
    if (!inRange(world, e, m.spiderBite.range) && ready(world, e, "spiderShot")) { e.ai.wantLava = true; return false; }
    if (e.ai.age >= m.spiderJump.minimumDelay && nextFloat(world.rng) < m.spiderJump.chance && !inRange(world, e, m.spiderBite.range) && ready(world, e, "spiderJump")) { spiderJump(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves, h = world.hero;
    const lavaRange = m.spiderShot.range + (e.mods.lavaRangeBonus ?? 0);
    if (e.ai.wantLava && ready(world, e, "spiderShot")) {
      if (inRange(world, e, lavaRange)) { e.ai.wantLava = false; spiderLava(world, e); return; }
      walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, 1);
      return;
    }
    e.ai.wantLava = false;
    if (inRange(world, e, m.spiderBite.range) && ready(world, e, "spiderBite")) { spiderBite(world, e); return; }
    chase(world, e, dt, m.spiderBite.range);
  },
};

/** 前衝咬：0.75 秒前搖（地面預警＝整段衝刺路線）→ 0.25 秒衝 4 格（受移速影響）→ 1×AP。 */
function spiderBite(world, e) {
  const m = e.moves.spiderBite;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "spiderBite", m.cooldown);
  const ch = channelOf(e, m.channel);
  const reach = m.distance + m.boxOffset + m.boxLength / 2;
  startAction(world, e, "spiderBite", [
    {
      name: "windup", seconds: ch,
      onStart: (w, self) => spawnArea(w, { source: self, style: "danger", delay: ch + m.duration, ...hit(self, m.coef, m.stat), tags: { skill: "lavaSpiderBite" }, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: reach / 2, length: reach, width: m.boxWidth }, hitstop: 0.04 }),
    },
    dashPhase("dash", m.duration, dir, m.distance),
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 熔彈：0.55 秒前搖（口器亮起＋瞄準線）→ 熔彈（速 13.5、半徑 0.25、最遠 20、撞牆消散）1×AP 火。小頭目三發 ±15°。 */
function spiderLava(world, e) {
  const m = e.moves.spiderShot;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "spiderShot", m.cooldown);
  const ch = channelOf(e, m.channel);
  const n = e.mods.lavaCount ?? 1, spread = (e.mods.lavaSpreadDeg ?? 0) * DEG;
  startAction(world, e, "spiderShot", [
    {
      name: "windup", seconds: ch,
      onStart: (w, self) => { for (let i = 0; i < n; i++) spawnArea(w, { source: self, visualOnly: true, style: "aim", delay: ch, shape: { kind: "rect", x: self.x, y: self.y, dir: dir + (i - (n - 1) / 2) * spread, offset: 4, length: 8, width: 0.5 } }); },
      onEnd: (w, self) => {
        for (let i = 0; i < n; i++) {
          const d = dir + (i - (n - 1) / 2) * spread;
          spawnProjectile(w, {
            source: self, x: self.x + Math.cos(d) * m.startFront, y: self.y + Math.sin(d) * m.startFront, dir: d, speed: m.speed, maxSpeed: m.speed, r: m.radius, maxDist: m.maxDist,
            damage: dmgOf(self, m.coef, m.stat), type: "magic", element: "fire", style: "bossBolt", tags: { skill: "lavaSpiderShot" }, hitstop: 0.02,
          });
        }
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 跳躍（森林共用跳躍，規格 Ai_Mon_Forest_SpiderWarrior_Jump）：落點＝沿目標方向延伸到「目標距離＋1」再加半徑 3 的隨機偏移。 */
function spiderJump(world, e) {
  const m = e.moves.spiderJump;
  setCooldown(world, e, "spiderJump", m.cooldown);
  const h = world.hero;
  const d = dist(e.x, e.y, h.x, h.y), a = angleTo(e.x, e.y, h.x, h.y);
  const off = insideCircle(world.rng, nextFloat, m.scatter);
  let tx = e.x + Math.cos(a) * (d + m.behind) + off.x, ty = e.y + Math.sin(a) * (d + m.behind) + off.y;
  const ja = angleTo(e.x, e.y, tx, ty);
  const jd = clamp(dist(e.x, e.y, tx, ty), m.minDistance, m.range);
  const p = clampRoom(world, e.x + Math.cos(ja) * jd, e.y + Math.sin(ja) * jd);
  tx = p.x; ty = p.y;
  const sx = e.x, sy = e.y;
  e.dir = ja;
  startAction(world, e, "spiderJump", [
    {
      name: "charge", seconds: m.duration,
      onStart: (w, self) => { self.phasing = true; emit(w, "enemy.jump", { entityId: self.id, fromX: sx, fromY: sy, toX: tx, toY: ty, seconds: m.duration }); },
      onTick: (w, self, act) => {
        const k = Math.min(1, act.t / m.duration);
        moveEntity(w, self, sx + (tx - sx) * k - self.x, sy + (ty - sy) * k - self.y);
        self.jumpHeight = Math.sin(k * Math.PI) * m.height;
      },
      onEnd: (w, self) => { self.phasing = false; self.jumpHeight = 0; emit(w, "enemy.land", { entityId: self.id, x: self.x, y: self.y }); },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

// ================================================================ 赤爐重拳（enemy.0037）
export const lavaMagmadon = {
  preUpdate: (world, e) => restoreIfInterrupted(e),
  think(world, e) {
    const m = e.moves.forgeRing;
    if (ready(world, e, "forgeRing") && inRange(world, e, m.range)) { magmaRing(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.forgeVolley;
    if (inRange(world, e, m.range) && ready(world, e, "forgeVolley")) { magmaVolley(world, e); return; }
    chase(world, e, dt, m.range, 0.5);
  },
};

/**
 * 普攻：1.35 秒前搖 → 朝 −30°…+30° 五發落彈（規格 maxAngle 120 先減半成 60，再以 60/4 步進；純表現）
 * → 0.1 秒後在當下位置、原施放角打出扇形重拳 1×AP 火（4 格內 ×1.5）、沿施放方向擊退 2.5。
 * 判定多邊形（扇環 r≈2.5–7、±60°）近似為扇形 r7、半角 60°。
 */
function magmaVolley(world, e) {
  const m = e.moves.forgeVolley;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "forgeVolley", m.cooldown);
  const ch = channelOf(e, m.channel);
  startAction(world, e, "forgeVolley", [
    {
      name: "windup", seconds: ch,
      onStart: (w, self) => spawnArea(w, { source: self, visualOnly: true, style: "heavy", delay: ch + m.atkDelay + m.damageDelay, shape: { kind: "arc", x: self.x, y: self.y, r: m.radius, dir, halfArc: m.halfArcDeg * DEG } }),
      onEnd: (w, self) => {
        const reduced = m.maxAngle / 2, step = reduced / (m.count - 1);
        for (let i = 0; i < m.count; i++) {
          const end = (-reduced / 2 + step * i) * DEG;
          spawnProjectile(w, {
            source: self, x: self.x + Math.cos(dir + end / 2) * m.startDist, y: self.y + Math.sin(dir + end / 2) * m.startDist, dir: dir + end, speed: m.shotSpeed, r: 0.25,
            maxDist: m.endDist - m.startDist, damage: 0, passWalls: true, style: "bossBolt", onHitRaw: () => false, // 規格：五發落彈沒有傷害（只是演出）
          });
        }
      },
    },
    {
      name: "punch", seconds: m.atkDelay,
      onEnd: (w, self) => {
        const h = w.hero;
        const near = dist(self.x, self.y, h.x, h.y) - h.r < m.closeDist;
        spawnArea(w, { source: self, shape: { kind: "arc", x: self.x, y: self.y, r: m.radius, dir, halfArc: m.halfArcDeg * DEG }, delay: m.damageDelay, warn: false, ...hit(self, m.coef * (near ? m.closeMul : 1), m.stat, "fire"), style: "heavy", tags: { skill: "magmaPunch" }, knockback: { dist: m.knockback, dir, time: 0.4 }, hitstop: 0.06 });
      },
    },
    { name: "recover", seconds: Math.max(0, postOf(e, m.post) - m.atkDelay) }, // 收招從實例建立（前搖結束）起算
  ]);
}

/**
 * 環爆：1.6 秒前搖（腳下圓 r5.5 預警）→ 1.6×AP 火、向外擊退 → 隨機起角，每 0.1 秒朝 起角＋0／90／180／270° 拋一發落彈到 7 格外
 * （速 5，飛 1.4 秒，落點預警）→ 落地 1×AP 火、擊退，留下 4 秒火池（每 0.5 秒 0.05×AP、緩速 35%）。
 */
function magmaRing(world, e) {
  const m = e.moves.forgeRing;
  setCooldown(world, e, "forgeRing", m.cooldown);
  const ch = channelOf(e, m.channel);
  e.dir = angleToHero(world, e);
  startAction(world, e, "forgeRing", [
    {
      name: "forgeRing", seconds: ch,
      onStart: (w, self) => { emit(w, "enemy.charge", { entityId: self.id, seconds: ch }); spawnArea(w, { source: self, shape: { kind: "circle", x: self.x, y: self.y, r: m.radius }, delay: ch, follow: true, ...hit(self, m.coef, m.stat, "fire"), style: "heavy", tags: { skill: "magmaRing" }, knockback: { dist: m.knockback, time: 0.4 }, hitstop: 0.08 }); },
      onEnd: (w, self) => {
        const start = nextFloat(w.rng) * 360;
        const forward = self.dir;
        for (let i = 0; i < m.bombCount; i++) {
          later(w, i * m.bombGap, (w2) => {
            if (!self.alive) return; // 綁施放者死亡
            const a = forward + (start + (360 / m.bombCount) * i) * DEG;
            const p = clampRoom(w2, self.x + Math.cos(a) * m.bombDistance, self.y + Math.sin(a) * m.bombDistance, 0.8);
            const flight = dist(self.x, self.y, p.x, p.y) / m.bombSpeed;
            spawnProjectile(w2, { source: self, x: self.x, y: self.y, dir: angleTo(self.x, self.y, p.x, p.y), speed: m.bombSpeed, r: 0.3, maxDist: dist(self.x, self.y, p.x, p.y), damage: 0, passWalls: true, style: "bossBolt", onHitRaw: () => false });
            spawnArea(w2, {
              source: null, team: "enemy", shape: { kind: "circle", x: p.x, y: p.y, r: m.bombRadius }, delay: flight, ...hit(self, m.bombCoef, m.stat, "fire"), style: "heavy", tags: { skill: "magmaBomb" }, knockback: { dist: m.bombKnockback, time: 0.25 }, hitstop: 0.03,
              onResolve: (w3) => fireGround(w3, self, { x: p.x, y: p.y, r: m.poolRadius, seconds: m.poolTime, interval: m.poolTick, damage: dmgOf(self, m.poolCoef, m.stat), slow: { amount: m.poolSlow, duration: m.poolSlowTime }, skill: "magmaPool" }),
            });
          });
        }
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

// ================================================================ 裂焰行者（enemy.0034）
export const lavaElemental = {
  preUpdate: (world, e) => restoreIfInterrupted(e),
  think(world, e) {
    const m = e.moves, h = world.hero;
    if (dazed(world, e)) return true;
    // 規格：熔岩分支（自己在熔岩上、目標不在 → 直接走向目標）——本作沒有可走的熔岩地形，略過（假設）。
    const roll = nextFloat(world.rng);
    if (roll < m.cinderBackstep.chance && charges.ready(world, e, "cinderBackstep", m.cinderBackstep) && dist(e.x, e.y, h.x, h.y) < m.cinderBackstep.trigger) { elementalBackdash(world, e); return true; }
    if (!e.mods.noDestruct && e.hp / e.maxHp <= m.cinderShift.hpAt && ready(world, e, "cinderShift")) { elementalDestruct(world, e); return true; }
    if (ready(world, e, "cinderBlast") && inRange(world, e, m.cinderBlast.range)) { elementalExplosion(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    if (dazed(world, e)) { e.moving = false; return; }
    const m = e.moves.cinderLine;
    if (inRange(world, e, m.range) && ready(world, e, "cinderLine")) { elementalLaser(world, e); return; }
    chase(world, e, dt, m.range * 0.8);
  },
};

/**
 * 線形普攻：1.7 秒前搖（10 格火痕預警）→ 矩形 1.5×13 每目標 0.84×AP 火＋緩速 30% 1.5 秒；自己發呆 1 秒
 * → 末端顯示爆燃預警，1 秒後圓 r2.5 再一次同傷害＋緩速＋擊退。兩段判定獨立，同一目標可各中一次。
 */
function elementalLaser(world, e) {
  const m = e.moves.cinderLine;
  const p = predictHero(world, channelOf(e, m.channel), predictionStrength(world) * 0.5);
  const dir = angleTo(e.x, e.y, p.x, p.y);
  e.dir = dir;
  setCooldown(world, e, "cinderLine", m.cooldown);
  const ch = channelOf(e, m.channel);
  const onHit = (w, t) => slowHero(w, t, m.slow, m.slowTime, e);
  startAction(world, e, "cinderLine", [
    { name: "windup", seconds: ch, onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.offset, length: m.length, width: m.width }, delay: ch, ...hit(self, m.coef, m.stat, "fire"), style: "heavy", tags: { skill: "lavaLaser" }, onHit, hitstop: 0.03 }) },
    {
      name: "burn", seconds: m.explosionDelay,
      onStart: (w, self) => {
        const cx = self.x + Math.cos(dir) * m.explosionAt, cy = self.y + Math.sin(dir) * m.explosionAt;
        spawnArea(w, { source: self, shape: { kind: "circle", x: cx, y: cy, r: m.explosionRadius }, delay: m.explosionDelay, ...hit(self, m.coef, m.stat, "fire"), style: "heavy", tags: { skill: "lavaLaserBurst" }, knockback: { dist: m.explosionKnockback, time: 0.25 }, onHit, hitstop: 0.04 });
      },
    },
    { name: "recover", seconds: Math.max(0, postOf(e, e.mods.laserPost ?? m.post) - m.explosionDelay) }, // 規格：收招發呆從實例建立時開始，與自身 1 秒發呆重疊
  ]);
}

/** 爆炸殘留（Ai_Mon_LavaLand_FireElemental_ExplosionSub）：r3、3.6 秒、每 0.5 秒 0.1×AP 火 DoT、緩速 50% 0.5 秒。 */
function residue(world, e, x, y) {
  const r = e.moves.cinderResidue;
  fireGround(world, e, { x, y, r: r.r, seconds: r.seconds, interval: r.interval, damage: dmgOf(e, r.coef, "ap"), slow: { amount: r.slow, duration: r.slowTime }, skill: "lavaResidue" });
}

/** 地點爆炸：1.25 秒前搖（預測點圓 r3 預警）→ 0.1 秒後 1×AP 火＋緩速 30% 3 秒＋擊飛 → 留下 3.6 秒火池（每 0.5 秒 0.1×AP、緩速 50%）。 */
function elementalExplosion(world, e) {
  const m = e.moves.cinderBlast;
  setCooldown(world, e, "cinderBlast", m.cooldown * (e.mods.explosionCooldownScale ?? 1));
  const ch = channelOf(e, m.channel);
  const pr = predictHero(world, ch + m.damageDelay, predictionStrength(world));
  const p = clampRoom(world, pr.x, pr.y, 0.8);
  e.dir = angleTo(e.x, e.y, p.x, p.y);
  startAction(world, e, "cinderBlast", [
    {
      name: "charge", seconds: ch,
      onStart: (w, self) => spawnArea(w, {
        source: null, team: "enemy", shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: ch + m.damageDelay, ...hit(self, m.coef, m.stat, "fire"), style: "heavy", tags: { skill: "lavaBlast" }, knockup: m.knockup, hitstop: 0.05,
        onHit: (w2, t) => slowHero(w2, t, m.slow, m.slowTime, self),
        onResolve: (w2) => residue(w2, self, p.x, p.y),
      }),
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 後撤：0.25 秒前搖 → 0.5 秒往遠離目標方向滑 6.5 格（不可阻擋）→ 發呆 0.25 秒。 */
function elementalBackdash(world, e) {
  const m = e.moves.cinderBackstep;
  charges.use(world, e, "cinderBackstep", m);
  const dir = angleToHero(world, e) + Math.PI;
  startAction(world, e, "cinderBackstep", [
    { name: "windup", seconds: channelOf(e, m.channel) },
    dashPhase("dash", m.duration, dir, m.distance, { onStart: (w, self) => { self.ai.wasUnstoppable = self.unstoppable; self.unstoppable = true; }, onEnd: (w, self) => { self.unstoppable = self.ai.wasUnstoppable; self.ai.wasUnstoppable = undefined; self.dir = dir + Math.PI; } }),
    { name: "recover", seconds: m.finish },
  ]);
}

/**
 * 低血移形自爆：1.15 秒前搖 → 得到「缺失生命 × 0.3」的永久護盾 → 隱身 0.65 秒移到目標身後 1.5 格
 * → 自己發呆 5 秒，腳下 0.1 秒後顯示 r5 預警，3 秒後爆炸 1.5×AP 火、擊退 1 → 留火池、自己死亡（爆炸前被打死＝取消）。
 */
function elementalDestruct(world, e) {
  const m = e.moves.cinderShift;
  setCooldown(world, e, "cinderShift", m.cooldown);
  const ch = channelOf(e, m.channel);
  startAction(world, e, "cinderShift", [
    { name: "charge", seconds: ch, onStart: (w, self) => emit(w, "enemy.charge", { entityId: self.id, seconds: ch }) },
    {
      name: "shift", seconds: m.appear,
      onStart: (w, self, a) => {
        addShield(w, self, (self.maxHp - self.hp) * m.shieldRatio, 9999);
        const h = w.hero;
        const away = angleTo(self.x, self.y, h.x, h.y);
        const dest = clampRoom(w, h.x + Math.cos(away) * m.behind, h.y + Math.sin(away) * m.behind);
        a.data.sx = self.x; a.data.sy = self.y; a.data.dest = dest;
        self.hidden = true; self.phasing = true; self.hittable = false; // 規格：隱形、不可選取、不被控場取消
        self.unstoppable = true;
        emit(w, "enemy.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: dest.x, toY: dest.y, style: "fire" });
      },
      onTick: (w, self, a) => {
        const k = easeOutCubic(Math.min(1, a.t / m.appear));
        moveEntity(w, self, a.data.sx + (a.data.dest.x - a.data.sx) * k - self.x, a.data.sy + (a.data.dest.y - a.data.sy) * k - self.y);
      },
      onEnd: (w, self) => {
        self.hidden = false; self.phasing = false; self.hittable = true;
        self.unstoppable = true; // 規格：自爆子實例給永久不可阻擋
        self.ai.shiftDone = true;
        daze(w, self, m.finish);
        later(w, m.subDelay, (w2) => {
          if (!self.alive) return;
          emit(w2, "enemy.charge", { entityId: self.id, seconds: m.explodeDelay });
          self.ai.blastArea = spawnArea(w2, {
            source: self, shape: { kind: "circle", x: self.x, y: self.y, r: m.radius }, delay: m.explodeDelay, follow: true, ...hit(self, m.coef, m.stat, "fire"), style: "boss", tags: { skill: "lavaSelfBlast" },
            knockback: { dist: m.knockback, time: 0.25 }, knockup: m.knockup, hitstop: 0.08,
            onResolve: (w3) => {
              if (!self.alive) return;
              residue(w3, self, self.x, self.y);
              self.hidden = true;
              killEntity(w3, self, null);
            },
          });
        });
      },
    },
  ]);
}

// ================================================================ 熔脈立柱（enemy.0036）
export const lavaPillar = {
  preUpdate(world, e) {
    // 不可移動的障礙：每 tick 釘回原位（推擠不會移動它）
    e.ai.home = e.ai.home ?? { x: e.x, y: e.y };
    e.x = e.ai.home.x; e.y = e.ai.home.y;
    e.knock = null;
    return true; // 不跑一般 AI（沒有普攻與技能槽）
  },
  think() { return false; },
  act() {},
};

/**
 * 立柱發射（每 tick 由首領呼叫，見 zone_lavaland_boss.js）：距上次嚴格超過 0.6 秒且首領存活 → 從柱身朝首領射出追蹤能量彈
 * （速 30、不做途中碰撞、純表現；規格衍生類沒有傷害函式）。出生演出中不射。
 */
export function pillarFire(world, pillar, boss) {
  if (!pillar.alive || pillar.spawning || !boss?.alive) return;
  const m = pillar.moves.pillarBolt;
  const now = world.enemyClock;
  if (now - (pillar.ai.lastShot ?? 0) <= ticks(m.interval)) return;
  pillar.ai.lastShot = now;
  const d = dist(pillar.x, pillar.y, boss.x, boss.y);
  spawnProjectile(world, {
    source: pillar, x: pillar.x, y: pillar.y - 0.4, dir: angleTo(pillar.x, pillar.y, boss.x, boss.y), speed: m.speed, r: m.radius, maxDist: Math.max(0.5, d - boss.r * 0.5),
    damage: 0, passWalls: true, homingId: boss.id, turnRate: 12, style: "bossBolt", onHitRaw: () => false,
  });
}
