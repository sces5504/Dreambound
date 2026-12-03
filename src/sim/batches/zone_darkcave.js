// 區域包：礦潮穴（Zone_DarkCave，tier 1）的敵人與首領 AI（behavior 名稱 → { think, act, preUpdate? }，合併進 src/sim/enemies/index.js 的 ENEMY_AI）。
// 資料在 src/content/batches/zone_darkcave.js；首領（洞燈司祭）與幻軀在 zone_darkcave_boss.js。規則見 docs/ZONE_PACK_GUIDE.md。
// 一般敵人（照規格 portable/DARK_CAVE_*.md）：
//   灰絨掠翼 caveBat       — 追擊近咬；每次決策擲骰 < 0.4×dt 時直線衝刺 7 格（路上撞到就傷）
//   裂岩伏爪 caveSpider    — +35 護甲，生命 ≤35% 破甲硬直；30% 跳近；突進斬；小頭目跨血線召喚掠翼
//   幽晶碎核 caveElemental — 暗彈普攻；隨機落點彈幕（10 發）；剛受傷且 <80% 生命時傳送拉開
//   霧尾潛行者 caveOlm     — 偽裝；普攻冷卻時跑位；不可打斷的 15 發暗流
//   沉鐘守衛 caveOppressor — 永久不可阻擋；重擊；催眠（暗層滿 5 暈眩，否則緩速）
// 多段招式（暗流、彈幕）寫成動作階段的 onTick 計數，施放者被打斷或死亡就停（不要用 schedule）。

import { emit, ticks, moveEntity, schedule } from "../world.js";
import { angleTo, dist, clamp, circleHitsCircle } from "../geometry.js";
import { nextFloat, range as randRange } from "../rng.js";
import { spawnArea } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage } from "../combat.js";
import { applyStatus, elementStacks } from "../statuses.js";
import { hitHeroes } from "../heroes.js";
import { startAction, ready, setCooldown, angleToHero, walkToward, inRange, enemyDamage, postOf, channelOf, enemySpeed, thinkSeconds } from "../enemies/common.js";
import { clampRoom } from "../enemies/ink_enemies.js";
import { reachableSpot } from "../room_path.js";
import { BOSS_AI } from "./zone_darkcave_boss.js";

const DEG = Math.PI / 180;
const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
/** 規格「每秒機率 × dt」：本作 AI 每 thinkInterval 秒決策一次，dt＝決策間隔。 */
const perThink = (e, perSecond) => perSecond * thinkSeconds(e);
const hitOf = (e, m, coef = m.coef) => ({ damage: enemyDamage(e, coef, m.stat ?? "ap"), type: "magic", element: m.element ?? null });
const seconds = (world) => world.enemyClock / 60;

/** 受傷掛點（規格 EntityEvent_OnTakeDamage）：用 combat.js 的 incomingMods（原樣回傳傷害，只記錄）。 */
export function onTakeDamage(e, fn) {
  e.incomingMods = e.incomingMods ?? [];
  e.incomingMods.push((world, target, hit, dealt) => { fn(world, target, hit, dealt); return dealt; });
}
/** 元素持續傷害（燃燒等）不算「受傷」（規格：傷害 actor 是 ElementalStatusEffect 的略過）。 */
const isDot = (hit) => !!hit.tags?.dot || !!hit.tags?.proc;

/** 直線位移階段（衝刺、突進）。onTick 可以做沿路判定。 */
function dashPhase(name, secs, dir, distance, { ease = easeOutQuad, phasing = true, onTick } = {}) {
  return {
    name, seconds: secs,
    onStart: (w, self, a) => { a.data.prev = 0; self.phasing = phasing; emit(w, "enemy.dash", { entityId: self.id, dir }); },
    onTick: (w, self, a, dt) => {
      const k = ease(Math.min(1, a.t / secs));
      const step = (k - a.data.prev) * distance;
      a.data.prev = k;
      moveEntity(w, self, Math.cos(dir) * step, Math.sin(dir) * step);
      onTick?.(w, self, a, dt);
    },
    onEnd: (w, self) => { self.phasing = false; },
  };
}

/** 追擊；在射程內且冷卻好就出普攻。 */
function chaseOr(world, e, dt, m, key, fn, stopAt) {
  const h = world.hero;
  if (inRange(world, e, m.range) && ready(world, e, key)) { fn(); return; }
  walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, stopAt ?? h.r + e.r + 0.2);
}

/** 標準近戰：通道（地面預警）→ 命中 → 收招。 */
function melee(world, e, key, m, shape, extra = {}) {
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, key, m.cooldown);
  const windup = channelOf(e, m.channel) + (m.delay ?? 0);
  startAction(world, e, key, [
    { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, shape: shape(self, dir), delay: windup, ...hitOf(self, m), style: extra.style ?? "danger", tags: { skill: key }, knockback: extra.knockback ?? null, hitstop: extra.hitstop ?? 0.03 }) },
    { name: "recover", seconds: Math.max(0.05, postOf(e, m.post)) },
  ]);
}

// ================================================================ 灰絨掠翼
const caveBat = {
  preUpdate(world, e) { e.hover = true; return false; }, // 浮空：靜止時也輪播拍翼影格（draw_world enemyPose）
  think(world, e) {
    const m = e.moves.dash;
    // 規格：亂數在就緒與射程檢查之前消耗
    if (nextFloat(world.rng) < perThink(e, m.chancePerSecond) && ready(world, e, "dash") && inRange(world, e, m.range)) { batDash(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.bite;
    chaseOr(world, e, dt, m, "bite", () => melee(world, e, "bite", m, (s, dir) => ({ kind: "rect", x: s.x, y: s.y, dir, offset: m.offset, length: m.length, width: m.width })));
  },
};

function batDash(world, e) {
  const m = e.moves.dash;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "dash", m.cooldown);
  const windup = channelOf(e, m.channel);
  startAction(world, e, "dash", [
    // 預警：雙翼後張、胸口紅光（windup 姿勢）＋一條方向提示線（長度＝衝刺距離）
    { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, visualOnly: true, style: "aim", delay: windup, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.distance / 2, length: m.distance, width: m.hitRadius * 2 } }) },
    dashPhase("dash", m.duration, dir, m.distance, {
      onTick: (w, self, a) => {
        // 規格：每次只查當下圓形 r0.6，每個目標一次
        a.data.hit = a.data.hit ?? new Set();
        for (const t of hitHeroes(w)) { // 路線上的每一位英雄（不是只有牠瞄準的那位）
          if (t.alive && !a.data.hit.has(t.id) && circleHitsCircle(self.x, self.y, m.hitRadius, t.x, t.y, t.r)) {
            a.data.hit.add(t.id);
            dealDamage(w, { source: self, target: t, base: enemyDamage(self, m.coef, m.stat), type: "magic", tags: { skill: "caveBatDash" }, hitstop: 0.03 });
          }
        }
      },
    }),
    { name: "recover", seconds: Math.max(0.1, postOf(e, m.post)) },
  ]);
}

// ================================================================ 裂岩伏爪
const caveSpider = {
  preUpdate(world, e) {
    const ar = e.params.armor;
    if (!e.ai.armorInit) { e.ai.armorInit = true; e.armor += ar.amount; e.ai.armored = true; }
    // 破甲：生命 ≤ 35%（一次；之後回血也不會重裝）
    if (e.ai.armored && e.hp / e.maxHp <= ar.breakAt) {
      e.ai.armored = false;
      e.armor -= ar.amount;
      e.armorBroken = true; // 顯示層可依此畫裂開的甲殼（目前繪製器拿不到實體狀態，見交接文件）
      emit(world, "stagger", { entityId: e.id, x: e.x, y: e.y });
      e.interrupt(world, e);
      startAction(world, e, "stagger", [{ name: "stagger", seconds: 0.6 }]);
      return true;
    }
    return false;
  },
  think(world, e) {
    const m = e.moves;
    if (e.ai.age < m.jump.minimumDelay) return false;
    if (nextFloat(world.rng) < m.jump.chancePerThink && !inRange(world, e, m.lunge.range) && ready(world, e, "jump")) { spiderJump(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.lunge;
    chaseOr(world, e, dt, m, "lunge", () => spiderLunge(world, e), e.r + world.hero.r + 0.4);
  },
};

function spiderLunge(world, e) {
  const m = e.moves.lunge;
  const dir = angleToHero(world, e);
  e.dir = dir;
  setCooldown(world, e, "lunge", m.cooldown);
  const ch = channelOf(e, m.channel);
  const total = m.distance + m.boxOffset + m.boxLength / 2;
  startAction(world, e, "lunge", [
    {
      name: "windup", seconds: ch,
      onStart: (w, self) => spawnArea(w, {
        source: self, style: "danger", delay: ch + m.duration, ...hitOf(self, m), tags: { skill: "caveSpiderLunge" },
        shape: { kind: "rect", x: self.x, y: self.y, dir, offset: total / 2, length: total, width: m.boxWidth },
        knockback: { dist: m.knockback, dir, time: m.knockbackTime }, hitstop: 0.04,
      }),
    },
    dashPhase("dash", m.duration, dir, m.distance, { ease: (t) => t, phasing: false }),
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function spiderJump(world, e) {
  const m = e.moves.jump;
  setCooldown(world, e, "jump", m.cooldown);
  const h = world.hero;
  const d = dist(e.x, e.y, h.x, h.y);
  const a = angleTo(e.x, e.y, h.x, h.y);
  // 規格：自身＋朝目標單位方向 ×（距離 − 0.5）＋ insideUnitCircle × 1.5；跳躍距離夾在 5.5–10
  const ra = nextFloat(world.rng) * Math.PI * 2, rr = Math.sqrt(nextFloat(world.rng)) * m.scatter;
  let tx = e.x + Math.cos(a) * (d - m.approach) + Math.cos(ra) * rr, ty = e.y + Math.sin(a) * (d - m.approach) + Math.sin(ra) * rr;
  const ja = angleTo(e.x, e.y, tx, ty);
  const jd = clamp(dist(e.x, e.y, tx, ty), m.minDistance, m.range);
  const p = clampRoom(world, e.x + Math.cos(ja) * jd, e.y + Math.sin(ja) * jd);
  tx = p.x; ty = p.y;
  const sx = e.x, sy = e.y;
  e.dir = ja;
  startAction(world, e, "jump", [
    {
      name: "jump", seconds: m.duration,
      onStart: (w, self) => { self.phasing = true; emit(w, "enemy.jump", { entityId: self.id, fromX: sx, fromY: sy, toX: tx, toY: ty, seconds: m.duration }); },
      onTick: (w, self, act) => {
        const k = Math.min(1, act.t / m.duration);
        moveEntity(w, self, sx + (tx - sx) * k - self.x, sy + (ty - sy) * k - self.y);
        self.jumpHeight = Math.sin(k * Math.PI);
      },
      onEnd: (w, self) => { self.phasing = false; self.jumpHeight = 0; emit(w, "enemy.land", { entityId: self.id, x: self.x, y: self.y }); },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

// ================================================================ 幽晶碎核
const caveElemental = {
  preUpdate(world, e) {
    e.hover = true; // 浮空：碎片靜止時也環繞
    if (!e.ai.hurtHook) {
      e.ai.hurtHook = true;
      e.ai.lastHurt = 0; // 規格：初值 0（開局早期就可能通過「最近 2 秒受傷」）
      onTakeDamage(e, (w, self, hit) => { if (!isDot(hit)) self.ai.lastHurt = w.enemyClock; });
    }
    return false;
  },
  think(world, e) {
    const m = e.moves;
    // 1. 傳送優先（不抽彈幕亂數）
    const recent = world.enemyClock - e.ai.lastHurt < ticks(m.teleport.recentHurt);
    if (recent && e.hp / e.maxHp < m.teleport.hpBelow && ready(world, e, "teleport") && inRange(world, e, m.teleport.range)) { elementalTeleport(world, e); return true; }
    // 2. 彈幕：先抽亂數
    if (nextFloat(world.rng) < perThink(e, m.barrage.chancePerSecond) && ready(world, e, "barrage") && inRange(world, e, m.barrage.range)) { elementalBarrage(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.bolt;
    const range = m.range + (e.mods.rangeBonus ?? 0);
    chaseOr(world, e, dt, { ...m, range }, "bolt", () => elementalBolt(world, e), range * 0.7);
  },
};

function elementalBolt(world, e) {
  const m = e.moves.bolt;
  setCooldown(world, e, "bolt", m.cooldown);
  const windup = channelOf(e, m.channel);
  const count = e.mods.boltCount ?? 1, spread = (e.mods.boltSpreadDeg ?? 0) * DEG;
  startAction(world, e, "bolt", [
    {
      name: "windup", seconds: windup,
      onStart: (w, self, a) => {
        a.data.dir = self.dir = angleToHero(w, self);
        spawnArea(w, { source: self, visualOnly: true, style: "aim", delay: windup, shape: { kind: "rect", x: self.x, y: self.y, dir: a.data.dir, offset: 4, length: 8, width: 0.3 } });
      },
      onEnd: (w, self, a) => {
        // 小頭目：依 +12°、原角、−12° 的順序各一發
        const dirs = count === 1 ? [a.data.dir] : [a.data.dir + spread, a.data.dir, a.data.dir - spread];
        for (const dir of dirs) {
          spawnProjectile(w, {
            source: self, x: self.x + Math.cos(dir) * m.muzzle, y: self.y + Math.sin(dir) * m.muzzle, dir,
            speed: m.speed, maxSpeed: m.speed, accel: m.accel, minSpeed: m.minSpeed, r: m.r, maxDist: m.maxDist, passWalls: true,
            ...hitOf(self, m), style: "inkBolt", tags: { skill: "caveElementalBolt" },
          });
        }
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function elementalBarrage(world, e) {
  const m = e.moves.barrage;
  setCooldown(world, e, "barrage", m.cooldown);
  const count = Math.round(m.count * (e.mods.barrageCountScale ?? 1));
  const spread = m.spread * (e.mods.barrageSpreadScale ?? 1);
  const gap = m.gap * (e.mods.barrageGapScale ?? 1);
  e.dir = angleToHero(world, e);
  startAction(world, e, "barrage", [
    {
      // 核心脈衝連射：每 gap 秒一發（末發後也等）
      name: "charge", seconds: count * gap,
      onStart: (w, self, a) => { a.data.fired = 0; a.data.last = { x: w.hero.x, y: w.hero.y }; emit(w, "enemy.charge", { entityId: self.id, seconds: count * gap }); },
      onTick: (w, self, a) => {
        while (a.data.fired < count && a.t >= a.data.fired * gap) {
          a.data.fired++;
          const h = w.hero;
          if (h.alive) a.data.last = { x: h.x, y: h.y }; // 目標失效就沿用上次位置
          const ang = nextFloat(w.rng) * Math.PI * 2, r = nextFloat(w.rng) * spread;
          let px = a.data.last.x + Math.cos(ang) * r, py = a.data.last.y + Math.sin(ang) * r;
          const dd = dist(self.x, self.y, px, py);
          if (dd < m.minDist && dd > 1e-4) { const k = m.minDist / dd; px = self.x + (px - self.x) * k; py = self.y + (py - self.y) * k; }
          const p = clampRoom(w, px, py, 0.5);
          spawnArea(w, { source: self, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: m.land, ...hitOf(self, m), style: "ink", tags: { skill: "caveElementalBarrage" }, hitstop: 0.02 });
          // 落彈的飛行外觀（不判定；傷害由上面的地面區域處理）
          const fd = dist(self.x, self.y, p.x, p.y);
          spawnProjectile(w, { source: self, x: self.x, y: self.y, dir: angleTo(self.x, self.y, p.x, p.y), speed: fd / m.land, r: 0.2, maxDist: fd, passWalls: true, style: "inkBolt", onHitRaw: () => false });
        }
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function elementalTeleport(world, e) {
  const m = e.moves.teleport;
  setCooldown(world, e, "teleport", m.cooldown);
  const h = world.hero;
  const tx = h.x, ty = h.y; // 固定取目標當下位置
  let best = { x: e.x, y: e.y }, bestScore = -Infinity;
  for (let i = 0; i < m.samples; i++) {
    const a = nextFloat(world.rng) * Math.PI * 2, d = randRange(world.rng, m.minDist, m.maxDist);
    const c = clampRoom(world, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d);
    const dt = dist(c.x, c.y, tx, ty), ds = dist(c.x, c.y, e.x, e.y);
    let score = dt >= m.minDist && dt <= m.maxDist ? 1 : -Math.min(Math.abs(dt - m.minDist), Math.abs(dt - m.maxDist));
    score += ds >= m.awayDist ? 1 : -2 * (m.awayDist - ds);
    if (score > bestScore) { bestScore = score; best = c; } // 嚴格更高才換
  }
  best = reachableSpot(world, e.x, e.y, best.x, best.y); // 本作：落點不能在關著的門或牆的另一邊（不然牠被關在戰鬥區外、房間清不了）
  const sx = e.x, sy = e.y;
  startAction(world, e, "teleport", [{
    name: "teleport", seconds: m.duration,
    unstoppable: true,
    onStart: (w, self) => { self.hidden = true; self.phasing = true; emit(w, "enemy.blink", { entityId: self.id, fromX: sx, fromY: sy, toX: best.x, toY: best.y, style: "ink" }); },
    onTick: (w, self, a) => { const k = easeOutQuad(Math.min(1, a.t / m.duration)); self.x = sx + (best.x - sx) * k; self.y = sy + (best.y - sy) * k; },
    onEnd: (w, self) => { self.hidden = false; self.phasing = false; moveEntity(w, self, 0, 0); },
  }]);
}

// ================================================================ 霧尾潛行者
const caveOlm = {
  preUpdate(world, e) {
    const c = e.moves.camo;
    if (!e.ai.camoInit) {
      e.ai.camoInit = true;
      e.ai.baseSpeed = e.speed;
      e.ai.camoOffAt = -Infinity;
      e.camouflaged = false;
      e.alpha = c.alpha; // 規格：初始透明度約 0.2
      onTakeDamage(e, (w, self) => { self.ai.camoOffAt = seconds(w); if (self.camouflaged) setCamo(w, self, false); });
    }
    if (!e.camouflaged && seconds(world) - e.ai.camoOffAt > c.back) setCamo(world, e, true);
    return false;
  },
  think(world, e) {
    const k = e.moves.kite, h = world.hero;
    const d = dist(e.x, e.y, h.x, h.y);
    // 距離 < 11 略過亂數；否則擲骰 > 0.3 才通過
    const pass = d < k.forceDistance || nextFloat(world.rng) > k.forceChance;
    let started = false;
    if (pass && !ready(world, e, "stream") && !e.ai.running) {
      e.ai.running = true; e.ai.runStart = world.enemyClock; e.ai.runFor = ticks(randRange(world.rng, k.minTime, k.maxTime));
      e.speed = e.ai.baseSpeed; // 恢復原移速
      started = true;
    }
    if (!started && e.ai.running) {
      if (world.enemyClock - e.ai.runStart < e.ai.runFor) {
        if (!h.alive || dist(e.x, e.y, h.x, h.y) > k.giveUpDistance) { e.ai.running = false; e.speed = k.slowSpeed * (e.ai.baseSpeed / e.params.speed); } // StopRunning：之後慢慢追（移速 2.5）
      } else e.ai.running = false; // 跑位到期：只清旗標（不套用 2.5）
    }
    return false;
  },
  act(world, e, dt) {
    const k = e.moves.kite, m = e.moves.stream, h = world.hero;
    if (e.ai.running) {
      if (!e.ai.dest || world.enemyClock - (e.ai.lastRedirect ?? -999) > ticks(k.redirect)) {
        e.ai.lastRedirect = world.enemyClock;
        const a = angleTo(h.x, h.y, e.x, e.y) + randRange(world.rng, -k.spreadDeg, k.spreadDeg) * DEG;
        let p = { x: e.x + Math.cos(a) * k.step, y: e.y + Math.sin(a) * k.step };
        // 規格的反射分支（以世界原點計算）本作改成：候選出界就朝房間中央反射（假設）
        if (p.x < 2 || p.y < 2 || p.x > world.room.w - 2 || p.y > world.room.h - 2) p = { x: e.x - Math.cos(a) * k.step, y: e.y - Math.sin(a) * k.step };
        e.ai.dest = clampRoom(world, p.x, p.y, 2);
      }
      walkToward(world, e, e.ai.dest.x, e.ai.dest.y, enemySpeed(world, e), dt, 0.2);
      return;
    }
    chaseOr(world, e, dt, m, "stream", () => olmStream(world, e), m.range * 0.7);
  },
};

function setCamo(world, e, on) {
  e.camouflaged = on;
  e.alpha = on ? e.moves.camo.alpha : 1; // 顯示層透明度（模擬不讀；偽裝時仍可被選取）
  emit(world, "enemy.camo", { entityId: e.id, on });
}

function olmStream(world, e) {
  const m = e.moves.stream;
  setCooldown(world, e, "stream", m.cooldown); // 通道被打斷時照一般冷卻；進入頻道後鎖住，頻道結束才重新開始算（lockCooldownUntilKilled）
  e.ai.camoOffAt = seconds(world) + e.moves.camo.attackOff;
  if (e.camouflaged) setCamo(world, e, false);
  const windup = channelOf(e, m.channel);
  const dir = angleToHero(world, e);
  e.dir = dir;
  const streamTime = m.shots * m.gap + m.extra; // 15 × 0.125 + 1 = 2.875 秒
  startAction(world, e, "stream", [
    // 預警：抬頭、喉部亮起＋吐流方向（長 13）
    { name: "windup", seconds: windup, onStart: (w, self) => spawnArea(w, { source: self, visualOnly: true, style: "ink", delay: windup, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: m.length / 2, length: m.length, width: m.r * 2 } }) },
    {
      name: "charge", seconds: streamTime,
      unstoppable: true, // 吐流期間不可阻擋（寫在階段上：幻膚破盾打斷時不會留著關不掉）
      onStart: (w, self, a) => { a.data.fired = 0; setCooldown(w, self, "stream", 999); },
      onTick: (w, self, a) => {
        while (a.data.fired < m.shots && a.t >= a.data.fired * m.gap) {
          a.data.fired++;
          const wob = -m.wobbleDeg + (m.wobbleDeg * 2) * ((Math.sin(seconds(w) * m.wobbleFreq) + 1) / 2);
          const d = dir + wob * DEG;
          spawnProjectile(w, {
            source: self, x: self.x + Math.cos(d) * m.muzzle, y: self.y + Math.sin(d) * m.muzzle, dir: d,
            speed: m.speed, maxSpeed: m.speed, accel: m.accel, minSpeed: m.minSpeed, r: m.r, maxDist: m.length, pierce: true, passWalls: true, style: "inkBolt",
            onHitRaw: (w2, t) => olmStreamHit(w2, self, t, m, dir),
          });
        }
      },
      onEnd: (w, self) => setCooldown(w, self, "stream", m.cooldown),
      onInterrupt: (w, self) => setCooldown(w, self, "stream", m.cooldown), // 幻膚破盾打斷：不然冷卻停在 999、再也不吐
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 暗流命中：同一施放者對同一目標每 0.125 秒最多一次（不同發共用）。 */
function olmStreamHit(world, olm, target, m, dir) {
  target.marks = target.marks ?? {};
  const key = `olmStream${olm.id}`;
  if (world.enemyClock - (target.marks[key] ?? -Infinity) < ticks(m.hitGap)) return false;
  target.marks[key] = world.enemyClock;
  dealDamage(world, { source: olm, target, base: enemyDamage(olm, m.coef, m.stat), type: "magic", element: m.element, tags: { skill: "caveOlmStream", dot: true }, origin: { x: olm.x, y: olm.y }, knockback: { dist: m.knockback, dir, time: m.knockbackTime } });
  return true;
}

// ================================================================ 沉鐘守衛
const caveOppressor = {
  think(world, e) {
    const m = e.moves.hypnotize;
    if (ready(world, e, "hypnotize") && inRange(world, e, m.range)) { hypnotize(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.slam;
    chaseOr(world, e, dt, m, "slam", () => melee(world, e, "slam", m, (s, dir) => ({ kind: "rect", x: s.x, y: s.y, dir, offset: m.offset, length: m.length, width: m.width }), { style: "heavy", hitstop: 0.05 }), e.r + world.hero.r + 0.6);
  },
};

function hypnotize(world, e) {
  const m = e.moves.hypnotize;
  setCooldown(world, e, "hypnotize", m.cooldown);
  const windup = channelOf(e, m.channel) + m.delay;
  const r = m.radius * (e.mods.hypnoScale ?? 1);
  startAction(world, e, "hypnotize", [
    {
      // 預警：全身下沉、暗光聚集＋實際判定圓（r5，比 AI 射程 4 大）
      name: "charge", seconds: windup,
      onStart: (w, self) => {
        emit(w, "enemy.charge", { entityId: self.id, seconds: windup });
        spawnArea(w, { source: self, shape: { kind: "circle", x: self.x, y: self.y, r }, delay: windup, ...hitOf(self, m), style: "ink", tags: { skill: "caveHypnotize" }, hitstop: 0.04, onHit: (w2, t) => hypnoEffect(w2, self, t, m) });
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 催眠的控場分支：傷害（含這一下的暗層）先結算，再看目標暗層數。 */
function hypnoEffect(world, src, t, m) {
  if (!t.alive) return;
  if (elementStacks(t, "dark") >= m.stunAt) {
    // 暈眩限流記在受害者身上（所有鎮壓獸共用）；已達 5 層但限流沒過時不退回緩速
    t.marks = t.marks ?? {};
    const last = t.marks.oppressorHypnoStun ?? 0;
    if (seconds(world) - last > m.stunGap) {
      if (t.unstoppable) return; // 有控場免疫：不消耗限流
      applyStatus(world, t, "stun", { duration: m.stun, source: src });
      t.marks.oppressorHypnoStun = seconds(world);
    }
    return;
  }
  // 緩速 60%，2 秒內線性衰減（本作分 8 階遞減，近似）
  applyStatus(world, t, "slow", { duration: m.slowTime, amount: m.slow, source: src });
  const s = t.statuses?.slow;
  if (!s) return;
  const stamp = (s.hypnoStamp = (s.hypnoStamp ?? 0) + 1);
  s.amount = m.slow;
  const steps = 8;
  for (let i = 1; i < steps; i++) {
    // 衰減只改數值、不影響判定時序；用 schedule（施放者死了也照常衰減）
    const amount = m.slow * (1 - i / steps);
    schedule(world, (m.slowTime / steps) * i, () => { const cur = t.statuses?.slow; if (cur && cur.hypnoStamp === stamp) cur.amount = amount; });
  }
}

export default {
  enemyAi: { caveBat, caveSpider, caveElemental, caveOlm, caveOppressor, ...BOSS_AI },
};
