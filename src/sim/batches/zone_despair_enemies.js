// 寂鐘原的一般敵人 AI（照規格 portable/DESPAIR_*.md）與首領衍生物（孵化器、石柱、蛋）：
//   裂隙穿行獸 despairDisplacer — 衝刺（就緒且在射程就放）；不在近身範圍時每秒擲骰「產蛋」或「瞬移」（瞬移成功在落點產蛋）；蛋不綁施放者
//   躍棘甲蟲 despairDreadBug   — 距離平方 > 3 就前跳接近；你放技能（非普攻、非位移）時有機率向後跳開（反應後跳，0.3 秒回避鎖）
//   灰針翅獸 despairFly        — 近戰就緒且在範圍先近戰；否則每秒 0.1 機率麻痺射擊；平時遠程毒彈（緩速＋持續傷害）
//   裂囊奔鼠 despairRat        — 普攻冷卻中跑位（遠離 ±45°），就緒就衝刺咬；死後延遲爆炸（施放者已死也照爆）
//   囊砲重獸 despairArtillery  — 近戰就緒且在範圍就重擊；否則追擊並用砲擊（3 波 × 4 發，每發留下獨立殘留圈）
//   裂巢孵化器 despairSpawner、碎輪石柱 despairPillar、蛋 despairEgg — 地龍招式的衍生物
// 呼叫者：src/sim/batches/zone_despair.js（enemyAi 表）。共用工具在 zone_despair_kit.js。

import { emit, ticks, schedule } from "../world.js";
import { angleTo, dist } from "../geometry.js";
import { nextFloat, range as randRange, int } from "../rng.js";
import { spawnArea } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { applyStatus } from "../statuses.js";
import { startAction, ready, setCooldown, cdTicks, angleToHero, walkToward, inRange, enemySpeed, channelOf, postOf, createEnemy, interruptEnemy, enemyDamage, thinkSeconds } from "../enemies/common.js";
import { predictHero, predictionStrength } from "../enemies/ink_enemies.js";
import {
  DEG, easeOutQuad, linear, dmgOf, inRoom, detachedArea, warnShape, frontRect, frontCircle, clearMoveFlags, dashStrikePhase, jumpPhase,
  applyVenom, applyParalysis, lingerPool, heroCastThisTick, spawnDecor,
} from "./zone_despair_kit.js";

// 「每秒機率」× 決策週期（thinkSeconds：一般 0.5 秒、小頭目 0.25 秒）。技能急速由共用的 setCooldown 處理（囊砲重獸小頭目另外 +80，寫在資料的 miniBoss.abilityHaste）。

/** 有充能的招式（穿行獸小頭目的衝刺 3 充能）：回傳是否可用。 */
function chargeReady(world, e, move, cooldown, max) {
  if (!(max > 1)) return ready(world, e, move);
  const c = e.charges[move] ?? (e.charges[move] = { n: max, at: 0 });
  if (c.n < max && c.at && world.enemyClock >= c.at) { c.n = max; c.at = 0; } // 冷卻走完一次補滿（規格 addedCharges＝3；有冷卻在跑時不重設）
  return c.n > 0 && ready(world, e, move);
}
function spendCharge(world, e, move, cooldown, max) {
  if (!(max > 1)) { setCooldown(world, e, move, cooldown); return; }
  const c = e.charges[move];
  if (!c.at) c.at = world.enemyClock + cdTicks(e, cooldown / (1 + (e.abilityHaste ?? 0) / 100)); // 用掉第一格就開始冷卻（小頭目的技能急速照算）
  c.n--;
  setCooldown(world, e, move, 0.5); // 假設：連續充能之間至少 0.5 秒
}

/** 平面上的隨機單位方向。 */
const randomDir = (world) => nextFloat(world.rng) * Math.PI * 2;

// ================================================================ 裂隙穿行獸
/** 蛋：0.3 秒後顯示預警，再 2 秒爆炸（不綁施放者；傷害用建立當下的 AP）。 */
export function spawnDisplacerEgg(world, e, x, y) {
  const m = e.moves.egg;
  const p = inRoom(world, x, y, 1);
  const egg = spawnDecor(world, "enemy.despair_egg", p.x, p.y);
  const hit = dmgOf(e, m.coef, m.stat);
  emit(world, "enemy.summon", { entityId: egg.id });
  schedule(world, m.delay, (w) => {
    egg.action = { phaseName: "windup" }; // 畫面：蛋殼裂紋亮起
    detachedArea(w, {
      shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: m.fuse, ...hit, style: "heavy", tags: { skill: "despairEgg" },
      knockback: m.knockback, knockup: m.knockup, hitstop: 0.04,
      onResolve: (w2) => { egg.alive = false; emit(w2, "bomb.explode", { x: p.x, y: p.y, r: m.radius }); },
    });
  });
  schedule(world, m.delay + m.fuse + 0.1, () => { egg.alive = false; });
  return egg;
}

export const despairDisplacer = {
  preUpdate(world, e) { clearMoveFlags(e); return false; },
  think(world, e) {
    const m = e.moves, mods = e.mods;
    const dashCd = m.dash.cooldown * (mods.dashCooldownScale ?? 1);
    // 規格：衝刺就緒且在 AI 射程就先要求衝刺
    if (chargeReady(world, e, "dash", dashCd, mods.dashCharges ?? 1) && inRange(world, e, m.dash.range)) { displacerDash(world, e, dashCd); return true; }
    if (inRange(world, e, m.attack.range)) return false; // 已在普攻範圍：追擊（不擲蛋／瞬移機率）
    const eggChance = mods.eggChance ?? m.egg.chance;
    if (nextFloat(world.rng) < eggChance * thinkSeconds(e) && ready(world, e, "egg")) {
      setCooldown(world, e, "egg", mods.eggCooldown ?? m.egg.cooldown);
      spawnDisplacerEgg(world, e, e.x, e.y);
      emit(world, "enemy.action", { entityId: e.id, action: "egg" });
      return true;
    }
    const h = world.hero;
    if (nextFloat(world.rng) < m.blink.chance * thinkSeconds(e) && ready(world, e, "blink") && inRange(world, e, m.blink.range) && dist(e.x, e.y, h.x, h.y) > m.blink.minDistance) { displacerBlink(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.attack, h = world.hero;
    if (inRange(world, e, m.range) && ready(world, e, "attack")) {
      const dir = angleToHero(world, e);
      e.dir = dir;
      setCooldown(world, e, "attack", m.cooldown / e.attackSpeed);
      const windup = channelOf(e, m.channel);
      startAction(world, e, "attack", [
        { name: "windup", seconds: windup + m.delay, onStart: (w, self) => spawnArea(w, { source: self, shape: frontRect(self.x, self.y, dir, m.offset, m.length, m.width), delay: windup + m.delay, ...dmgOf(self, m.coef, m.stat), style: "danger", tags: { skill: "displacerClaw" }, knockback: { ...m.knockback, dir }, follow: true, hitstop: 0.03 }) },
        { name: "recover", seconds: postOf(e, m.post) },
      ]);
      return;
    }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 0.4);
  },
};

function displacerDash(world, e, cooldown) {
  const m = e.moves.dash;
  spendCharge(world, e, "dash", cooldown, e.mods.dashCharges ?? 1);
  const dir = angleToHero(world, e);
  e.dir = dir;
  const windup = channelOf(e, m.channel) * (e.mods.dashChannelScale ?? 1);
  const distance = m.distance * (enemySpeed(world, e) / e.params.speed); // 規格：受移速影響
  startAction(world, e, "dash", [
    { name: "windup", seconds: windup, onStart: (w, self) => warnShape(w, self, frontRect(self.x, self.y, dir, distance / 2, distance + m.length, m.width), windup, "danger") },
    dashStrikePhase("dash", m.duration, dir, distance, {
      ease: easeOutQuad, hitShape: (self) => frontRect(self.x, self.y, dir, m.offset, m.length, m.width), ...dmgOf(e, m.coef, m.stat),
      knockback: m.knockback, grace: m.grace, skill: "displacerDash", hitstop: 0.05,
    }),
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function displacerBlink(world, e) {
  const m = e.moves.blink, h = world.hero;
  setCooldown(world, e, "blink", m.cooldown);
  e.dir = angleToHero(world, e);
  startAction(world, e, "blink", [
    { name: "windup", seconds: channelOf(e, m.channel) },
    {
      name: "blink", seconds: 0.05,
      onStart: (w, self, a) => {
        // 預測目標（速度 20、隨機預測強度）＋隨機方向 2–3 格；時長＝距離／20（假設：不做規格「距世界原點 ≥ 6」的限制，那是原作座標系的特例）
        const p = predictHero(w, dist(self.x, self.y, h.x, h.y) / m.speed, nextFloat(w.rng));
        const a0 = randomDir(w), off = randRange(w.rng, m.offset[0], m.offset[1]);
        const dest = inRoom(w, p.x + Math.cos(a0) * off, p.y + Math.sin(a0) * off, 1.2);
        a.data.sx = self.x; a.data.sy = self.y; a.data.dest = dest;
        a.data.travel = Math.max(0.05, dist(self.x, self.y, dest.x, dest.y) / m.speed);
        a.until = w.enemyClock + ticks(a.data.travel);
        self.hidden = true; self.phasing = true;
        emit(w, "enemy.blink", { entityId: self.id, fromX: self.x, fromY: self.y, toX: dest.x, toY: dest.y });
      },
      onTick: (w, self, a) => {
        const k = easeOutQuad(Math.min(1, a.t / a.data.travel));
        self.x = a.data.sx + (a.data.dest.x - a.data.sx) * k; // 可越地形
        self.y = a.data.sy + (a.data.dest.y - a.data.sy) * k;
      },
      onEnd: (w, self, a) => {
        self.hidden = false; self.phasing = false;
        self.x = a.data.dest.x; self.y = a.data.dest.y;
        if (w.hero.alive) self.dir = angleToHero(w, self);
        spawnDisplacerEgg(w, self, self.x, self.y); // 成功完成：在目的地建立蛋（被打斷＝取消，不產蛋）
      },
    },
  ]);
}

// ================================================================ 躍棘甲蟲
export const despairDreadBug = {
  preUpdate(world, e) {
    clearMoveFlags(e);
    const ai = e.ai, m = e.moves.jumpBack, h = world.hero;
    if (ai.dodging && world.enemyClock > ai.dodgeAt + ticks(m.lock)) ai.dodging = false; // 規格：嚴格超過 timer＋0.3 秒才解除
    // 反應後跳：英雄這個 tick 放了技能（非普攻、非位移）
    if (heroCastThisTick(world) && !ai.dodging && h.alive && !e.statuses.stun) {
      const chance = m.chance * (world.encounter?.scale?.specialSkill ?? 1);
      if (!(nextFloat(world.rng) >= chance)) {
        ai.dodgeAt = world.enemyClock; // 機率通過就記錄（就算沒就緒也更新）
        if (ready(world, e, "jumpBack")) { interruptEnemy(world, e); dreadBugJumpBack(world, e); ai.dodging = true; return true; }
      }
    }
    return false;
  },
  think(world, e) {
    const m = e.moves.jump, h = world.hero;
    const d2 = (h.x - e.x) ** 2 + (h.y - e.y) ** 2;
    if (d2 > m.minDistanceSq && ready(world, e, "jump")) { dreadBugJump(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.attack, h = world.hero;
    if (inRange(world, e, m.range) && ready(world, e, "attack")) {
      const dir = angleToHero(world, e);
      e.dir = dir;
      setCooldown(world, e, "attack", m.cooldown / e.attackSpeed);
      const windup = channelOf(e, m.channel);
      startAction(world, e, "attack", [
        // 預警：突進 2.25 格途中掃過的範圍（矩形中心 2.1 → 4.35）
        { name: "windup", seconds: windup, onStart: (w, self) => warnShape(w, self, frontRect(self.x, self.y, dir, m.offset + m.distance / 2, m.length + m.distance, m.width), windup, "danger") },
        dashStrikePhase("dash", m.duration, dir, m.distance, {
          ease: easeOutQuad, hitShape: (self) => frontRect(self.x, self.y, dir, m.offset, m.length, m.width), ...dmgOf(e, m.coef, m.stat),
          knockback: m.knockback, grace: m.grace, skill: "dreadBugLunge", hitstop: 0.05,
        }),
        { name: "recover", seconds: postOf(e, m.post) },
      ]);
      return;
    }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 1);
  },
};

function dreadBugJump(world, e) {
  const m = e.moves.jump, h = world.hero;
  setCooldown(world, e, "jump", m.cooldown);
  const dir = angleToHero(world, e);
  e.dir = dir;
  // 落點：你的位置（Point range 9 內），距自身 < 3 時延長到 3
  const d = Math.min(m.range, Math.max(m.minRange, dist(e.x, e.y, h.x, h.y)));
  const dest = inRoom(world, e.x + Math.cos(dir) * d, e.y + Math.sin(dir) * d, 1);
  const windup = channelOf(e, m.channel);
  startAction(world, e, "jump", [
    { name: "windup", seconds: windup, onStart: (w, self) => warnShape(w, self, { kind: "circle", x: dest.x, y: dest.y, r: 1.2 }, windup + m.duration, "aim") },
    jumpPhase("dash", m.duration, dest.x, dest.y, m.height),
    { name: "land", seconds: m.land }, // 落地 Daze
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function dreadBugJumpBack(world, e) {
  const m = e.moves.jumpBack, h = world.hero;
  setCooldown(world, e, "jumpBack", m.cooldown);
  const away = angleTo(h.x, h.y, e.x, e.y);
  const dest = inRoom(world, e.x + Math.cos(away) * m.distance, e.y + Math.sin(away) * m.distance, 1);
  e.dir = away + Math.PI; // 立即轉向目標
  startAction(world, e, "jumpBack", [
    jumpPhase("dash", m.duration, dest.x, dest.y, m.height),
    { name: "land", seconds: m.land },
  ]);
}

// ================================================================ 灰針翅獸
export const despairFly = {
  preUpdate(world, e) { e.hover = true; clearMoveFlags(e); return false; },
  think(world, e) {
    const m = e.moves, mods = e.mods;
    if (ready(world, e, "melee") && inRange(world, e, m.melee.range)) { flyMelee(world, e); return true; }
    const chance = mods.paralyzeChance ?? m.paralyze.chance;
    if (nextFloat(world.rng) < chance * thinkSeconds(e) && ready(world, e, "paralyze") && inRange(world, e, m.paralyze.range)) { flyParalyze(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.attack, h = world.hero;
    if (inRange(world, e, m.range) && ready(world, e, "attack")) { flyShoot(world, e); return; }
    if (!inRange(world, e, m.range - 1.5)) walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, 2);
  },
};

function flyShoot(world, e) {
  const m = e.moves.attack;
  setCooldown(world, e, "attack", m.cooldown / e.attackSpeed);
  const dir = angleToHero(world, e);
  e.dir = dir;
  const windup = channelOf(e, m.channel);
  const spread = e.mods.spreadDeg ?? 0;
  const dirs = spread ? [dir + spread * DEG, dir, dir - spread * DEG] : [dir];
  startAction(world, e, "attack", [
    { name: "windup", seconds: windup, onStart: (w, self) => { for (const d of dirs) warnShape(w, self, frontRect(self.x, self.y, d, m.maxDist / 2, m.maxDist, m.radius * 2), windup, "aim"); } },
    {
      name: "shoot", seconds: 0.05,
      onStart: (w, self) => {
        for (const d of dirs) {
          spawnProjectile(w, {
            source: self, x: self.x + Math.cos(d) * m.front, y: self.y + Math.sin(d) * m.front, dir: d, speed: m.speed, r: m.radius, maxDist: m.maxDist,
            damage: enemyDamage(self, m.coef, m.stat), type: "physical", passWalls: true, style: "spit", tags: { skill: "flyVenom" },
            onHit: (w2, target) => applyVenom(w2, target, self, m.venom),
          });
        }
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function flyMelee(world, e) {
  const m = e.moves.melee;
  setCooldown(world, e, "melee", m.cooldown);
  const dir = angleToHero(world, e);
  e.dir = dir;
  const windup = channelOf(e, m.channel);
  startAction(world, e, "melee", [
    { name: "windup", seconds: windup + m.delay, onStart: (w, self) => spawnArea(w, { source: self, shape: frontRect(self.x, self.y, dir, m.offset, m.length, m.width), delay: windup + m.delay, ...dmgOf(self, m.coef, m.stat), style: "danger", tags: { skill: "flySting" }, knockback: { ...m.knockback, dir }, follow: true, hitstop: 0.03 }) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function flyParalyze(world, e) {
  const m = e.moves.paralyze;
  setCooldown(world, e, "paralyze", m.cooldown * (e.mods.paralyzeCooldownScale ?? 1));
  const dir = angleToHero(world, e);
  e.dir = dir;
  const windup = channelOf(e, m.channel) * (e.mods.paralyzeChannelScale ?? 1);
  startAction(world, e, "paralyze", [
    { name: "charge", seconds: windup, onStart: (w, self) => { warnShape(w, self, frontRect(self.x, self.y, dir, m.maxDist / 2, m.maxDist, 1), windup, "danger"); emit(w, "enemy.charge", { entityId: self.id, seconds: windup }); } },
    {
      name: "shoot", seconds: 0.05,
      onStart: (w, self) => spawnProjectile(w, {
        source: self, x: self.x + Math.cos(dir) * m.front, y: self.y + Math.sin(dir) * m.front, dir, speed: m.speed, r: m.radius, maxDist: m.maxDist,
        damage: enemyDamage(self, m.coef, m.stat), type: "magic", passWalls: true, style: "bullet", tags: { skill: "flyParalyze" }, knockback: m.knockback, hitstop: 0.05,
        onHit: (w2, target) => { applyStatus(w2, target, "stun", { duration: m.stun, source: self }); applyParalysis(w2, target, self, m.paralysis); },
      }),
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

// ================================================================ 裂囊奔鼠
export const despairRat = {
  preUpdate(world, e) {
    clearMoveFlags(e);
    // 死亡爆炸（規格 OnDeath）：killEntity 的死亡鉤子，任何死法（含首領倒下時的清場）都會爆
    if (!e.onDeath) e.onDeath = (w, self) => ratExplode(w, self);
    return false;
  },
  think() { return false; },
  act(world, e, dt) {
    const m = e.moves, k = m.kite, ai = e.ai, h = world.hero, now = world.enemyClock;
    if (!ready(world, e, "attack") && !ai.running) {
      ai.running = true; ai.runStart = now; ai.runFor = ticks(randRange(world.rng, k.minTime, k.maxTime)); ai.dirAt = now; ai.dest = null; // 這次不立即選方向
      return;
    }
    if (ai.running) {
      if (now - ai.runStart < ai.runFor) {
        if (!h.alive || dist(e.x, e.y, h.x, h.y) > k.giveUpDistance) { ai.running = false; ai.runStart = -Infinity; return ratChase(world, e, dt); }
        if (now - ai.dirAt > ticks(k.redirect)) { ai.dirAt = now; ai.dest = ratKiteDest(world, e, k); }
        if (ai.dest) walkToward(world, e, ai.dest.x, ai.dest.y, enemySpeed(world, e), dt, 0.2);
        return;
      }
      ai.running = false; // 跑位到期：清旗標並追擊
    }
    ratChase(world, e, dt);
  },
};

/** 跑位目的地：遠離你 ±45°、5 格；超出房間就沿牆反射（規格的 Reflect 修正，近似）。 */
function ratKiteDest(world, e, k) {
  const h = world.hero;
  const a = angleTo(h.x, h.y, e.x, e.y) + randRange(world.rng, -k.spreadDeg, k.spreadDeg) * DEG;
  let dx = Math.cos(a) * k.step, dy = Math.sin(a) * k.step;
  if (e.x + dx < 1.5 || e.x + dx > world.room.w - 1.5) dx = -dx;
  if (e.y + dy < 1.5 || e.y + dy > world.room.h - 1.5) dy = -dy;
  return inRoom(world, e.x + dx, e.y + dy, 1.2);
}

function ratChase(world, e, dt) {
  const m = e.moves.attack, h = world.hero;
  if (inRange(world, e, m.range) && ready(world, e, "attack")) {
    const dir = angleToHero(world, e);
    e.dir = dir;
    setCooldown(world, e, "attack", m.cooldown / e.attackSpeed);
    const windup = channelOf(e, m.channel);
    startAction(world, e, "attack", [
      { name: "windup", seconds: windup, onStart: (w, self) => warnShape(w, self, frontRect(self.x, self.y, dir, (m.distance + m.offset) / 2, m.distance + m.offset + m.radius * 2, m.radius * 2), windup, "danger") },
      dashStrikePhase("dash", m.duration, dir, m.distance, {
        ease: linear, hitShape: (self) => frontCircle(self.x, self.y, dir, m.offset, m.radius), ...dmgOf(e, m.coef, m.stat),
        knockback: null, grace: m.grace, skill: "ratBite", hitstop: 0.03,
      }),
      { name: "recover", seconds: postOf(e, m.post) },
    ]);
    return;
  }
  walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 0.3);
}

function ratExplode(world, e) {
  const m = e.moves.explosion;
  const delay = m.delay * randRange(world.rng, m.delayScale[0], m.delayScale[1]);
  const x = e.x, y = e.y;
  detachedArea(world, {
    shape: { kind: "circle", x, y, r: m.radius }, delay, ...dmgOf(e, m.coef, m.stat), style: "heavy", tags: { skill: "ratBlast" }, hitstop: 0.04,
    onResolve: (w) => emit(w, "bomb.explode", { x, y, r: m.radius }),
  });
}

// ================================================================ 囊砲重獸
export const despairArtillery = {
  preUpdate(world, e) { clearMoveFlags(e); return false; },
  think(world, e) {
    const m = e.moves.melee;
    if (ready(world, e, "melee") && inRange(world, e, m.range)) { artilleryMelee(world, e); return true; }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.barrage, h = world.hero;
    if (inRange(world, e, m.range) && ready(world, e, "barrage")) { artilleryBarrage(world, e); return; }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 1);
  },
};

function artilleryMelee(world, e) {
  const m = e.moves.melee;
  setCooldown(world, e, "melee", m.cooldown);
  const dir = angleToHero(world, e);
  e.dir = dir;
  const windup = channelOf(e, m.channel);
  startAction(world, e, "melee", [
    { name: "windup", seconds: windup + m.delay, onStart: (w, self) => spawnArea(w, { source: self, shape: frontCircle(self.x, self.y, dir, m.offset, m.radius), delay: windup + m.delay, ...dmgOf(self, m.coef, m.stat), style: "heavy", tags: { skill: "artillerySlam" }, knockup: m.knockup, knockback: m.knockback, hitstop: 0.07 }) },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

function artilleryBarrage(world, e) {
  const m = e.moves.barrage, h = world.hero;
  setCooldown(world, e, "barrage", m.cooldown / e.attackSpeed); // 砲擊是普攻：冷卻只看攻速，不吃技能急速（規格 AttackTrigger）
  e.dir = angleToHero(world, e);
  const point = predictHero(world, m.predict, predictionStrength(world)); // 規格 predictionSettings.delay 1.3
  const windup = channelOf(e, m.channel);
  startAction(world, e, "barrage", [
    { name: "windup", seconds: windup, onStart: (w, self) => emit(w, "enemy.charge", { entityId: self.id, seconds: windup }) },
    {
      name: "fire", seconds: 0.05,
      onStart: (w, self) => {
        // 生成器綁施放者死亡：還沒發射的波次跟著取消；已發射的砲彈與殘留圈照常（不綁施放者）
        for (let wave = 0; wave < m.waves; wave++) {
          schedule(w, wave * m.waveGap, (w2) => {
            if (!self.alive) return;
            for (let i = 0; i < m.perWave; i++) fireShell(w2, self, point, m);
          });
        }
      },
    },
    { name: "recover", seconds: postOf(e, m.post) },
  ]);
}

/** 一發砲彈：落點＝原施放點＋隨機方向×(value×5)，距自身 < 3 推到 3；從自身上方飛 Range(1, 1.3) 秒。 */
function fireShell(world, e, point, m) {
  const a = randomDir(world), r = nextFloat(world.rng) * m.scatter;
  let x = point.x + Math.cos(a) * r, y = point.y + Math.sin(a) * r;
  const d = dist(e.x, e.y, x, y);
  if (d < m.minFromSelf && d > 1e-6) { const k = m.minFromSelf / d; x = e.x + (x - e.x) * k; y = e.y + (y - e.y) * k; }
  const p = inRoom(world, x, y, 0.8);
  const landT = randRange(world.rng, m.landTime[0], m.landTime[1]);
  const flight = Math.max(0.5, dist(e.x, e.y, p.x, p.y));
  spawnProjectile(world, { source: e, x: e.x, y: e.y, dir: angleTo(e.x, e.y, p.x, p.y), speed: flight / landT, r: 0.25, maxDist: flight, passWalls: true, style: "bossBolt", onHitRaw: () => false });
  const shell = dmgOf(e, m.shellCoef, m.stat), poolDmg = enemyDamage(e, m.pool.coef, m.stat);
  detachedArea(world, {
    shape: { kind: "circle", x: p.x, y: p.y, r: m.shellRadius }, delay: landT, ...shell, type: "magic", style: "heavy", tags: { skill: "artilleryShell" },
    onResolve: (w) => { emit(w, "bomb.explode", { x: p.x, y: p.y, r: m.shellRadius }); lingerPool(w, p.x, p.y, m.pool, poolDmg); },
  });
}

// ================================================================ 首領衍生物
/** 裂巢孵化器：已追蹤子怪 < 5 且距上次生成 > 間隔（Range(1.5, 10)）就生 1 隻（四種等機率），子怪 Daze 0.65。 */
export const despairSpawner = {
  preUpdate(world, e) {
    const ai = e.ai, m = e.moves.spawn, now = world.enemyClock;
    if (!ai.init) { ai.init = true; ai.last = now; ai.interval = ticks(randRange(world.rng, m.interval[0], m.interval[1])); ai.children = []; }
    ai.children = ai.children.filter((c) => c.alive);
    if (ai.children.length < m.max && now - ai.last > ai.interval) {
      ai.last = now;
      ai.interval = ticks(randRange(world.rng, m.interval[0], m.interval[1]));
      const id = m.entries[int(world.rng, m.entries.length)];
      const a = randomDir(world), r = randRange(world.rng, m.radius[0], m.radius[1]);
      const p = inRoom(world, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, 1.5);
      const child = createEnemy(world, id, p.x, p.y, { scale: world.encounter?.scale ?? { hp: 1, damage: 1 }, spawnTime: m.daze, mirage: false });
      child.noDrops = true; // 規格 disableLoot
      if (ai.bossId) child.summonerId = ai.bossId; // 首領死亡時一起清掉（孵化器自己被打倒時子怪留下）
      ai.children.push(child);
      emit(world, "enemy.summon", { entityId: e.id });
    }
    return true; // 不移動、沒有招式
  },
  think() { return false; },
  act() {},
};

/** 碎輪石柱：純障礙（招式槽為空）。 */
export const despairPillar = { preUpdate() { return true; }, think() { return false; }, act() {} };
/** 蛋（type "summon" 的裝飾實體，模擬不會呼叫；保留空 AI 以防萬一）。 */
export const despairEgg = { preUpdate() { return true; }, think() { return false; }, act() {} };
