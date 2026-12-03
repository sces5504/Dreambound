// 霜燧峰首領「凜冬獵王」（規格 Mon_SnowMountain_BossSkoll，portable/BOSS_SKOLL.md＋SKOLL_*.md，behavior/csharp/*BossSkoll*.cs）。
// 決策每 0.25 秒（規格首領 AI）：
//   1. Swipe 特例：普攻後「允許揮擊」0.8 秒內、Swipe 可施放且在射程 → 揮擊（不擲骰）。
//   2. 招式池依序：擲骰 value > 機率×0.25 就跳過 → 冷卻 → AI 射程 → 生命條件（嚴格介於上下限），第一個通過的就放。
//      pool 0（普通）：冰刃陣 0.4、召劍 0.3、空襲 1（生命 < 2/3）、旋風 1（生命 < 1/3）
//      pool 1（困難／夢魘，world.encounter.scale.hardBoss）：斜向冰斬 0.45、冰箭柱 0.35、側向連爆 0.4（< 0.4444）、八相冰刃雨 1（< 0.66667）
//   3. 都沒有 → 追擊，在 8 格內用普攻（衝刺 → 定點扇斬，兩池都用同一個普攻）。
// 登場吼叫：過場中 AI 不跑，AI 恢復的第一刻吼叫（推鏡、震波、恍惚 2.2 秒）；若 encounter 提供 onBossSpawn 掛點，就照規格在 2.55 秒、過場中吼叫。
// 捕捉 Capture：規格兩池都沒有，只匯出 capture() 供外部呼叫與測試。
// 呼叫者：src/sim/batches/zone_snowmountain.js（enemyAi 表）。資料：src/content/batches/zone_snowmountain.js 的 enemy.winterking。
// 假設：多邊形以扇形／矩形近似；冰刃陣的地形高度檢查省略（房間是平的）；兩次 Swipe 施放要求的第二次因為沒有充能而失效，本作只揮一次。

import { emit, ticks, moveEntity, schedule } from "../world.js";
import { angleTo, dist } from "../geometry.js";
import { nextFloat, range as randRange } from "../rng.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { hitHeroes } from "../heroes.js";
import { startAction, ready, setCooldown, cdTicks, walkToward, inRange, enemyDamage, enemySpeed, channelOf, postOf } from "../enemies/common.js";
import { clampRoom, pullTo, predictHero, predictionStrength } from "../enemies/ink_enemies.js";
import { DEG, easeOutQuad, hitOf, ahead, randomRoomPoint, onSphereXZ, area, syncTelegraph, timeline } from "./zone_snowmountain_enemies.js";
import { cameraCue } from "../cutscene.js"; // 推鏡（鏡頭離開英雄時給英雄無敵）

const hardPool = (world) => !!world.encounter?.scale?.hardBoss;
const NORMAL_POOL = ["auraBlade", "summonSword", "deathFromAbove", "whirlwind"];
const HARD_POOL = ["auraSlice", "summonArrow", "auraExplosion", "auraBladeRain"];
const FRAME = 1 / 60; // 規格 yield 0（等一幀）

// ---------------------------------------------------------------- 首領自己的計時器（敵人時鐘，首領死亡即停止＝規格「綁施放者死亡」）

function later(world, e, seconds, fn) {
  e.ai.seq = (e.ai.seq ?? 0) + 1;
  e.ai.timers.push({ at: world.enemyClock + Math.max(0, Math.round(seconds * 60)), seq: e.ai.seq, fn });
}

function runBossTimers(world, e) {
  if (!e.ai.timers.length) return;
  const due = e.ai.timers.filter((t) => t.at <= world.enemyClock).sort((a, b) => a.at - b.at || a.seq - b.seq);
  if (!due.length) return;
  e.ai.timers = e.ai.timers.filter((t) => t.at > world.enemyClock);
  for (const t of due) t.fn(world, e);
}

function initSkoll(world, e) {
  if (e.ai.init) return;
  e.ai.init = true;
  e.ai.allowSwipeAt = -Infinity; // 規格 _allowSwipeTime 初值負無窮
  e.ai.timers = [];
  e.ai.pillars = [];
}

// ---------------------------------------------------------------- AI 入口

export const snowSkoll = {
  preUpdate(world, e) {
    initSkoll(world, e);
    if (!e.ai.roared) roar(world, e);
    // 保險：沒有動作卻還隱身（空襲／冰刃雨被意外中斷）→ 立刻現身
    if (!e.action && (e.hidden || !e.hittable)) reappear(world, e);
    runBossTimers(world, e);
    tickPillars(world, e);
    return false;
  },
  think(world, e) {
    initSkoll(world, e);
    if (!world.hero.alive) return false;
    if (swipeGate(world, e)) { MOVES.swipe(world, e); return true; }
    return choose(world, e, hardPool(world) ? HARD_POOL : NORMAL_POOL);
  },
  act(world, e, dt) {
    const m = e.moves.attack, h = world.hero;
    if (inRange(world, e, m.range) && ready(world, e, "attack")) { MOVES.attack(world, e); return; }
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 1.5);
  },
  /** 可選掛點：encounter 生成首領後呼叫（目前共用檔還沒有；有的話吼叫就會在登場過場中、照規格 2.55 秒播放）。 */
  onBossSpawn(world, e) {
    const r = e.params.roar;
    schedule(world, r.at, (w) => {
      if (!e.alive || !w.cutscene || e.ai.roared) return; // 規格：此時仍在過場才吼
      roar(w, e);
      w.cutscene.end = Math.max(w.cutscene.end, w.tick + ticks(1.2));
    });
  },
};

/** 招式池選招（規格 PoolAIUpdate）。 */
function choose(world, e, names) {
  const dt = e.params.thinkInterval ?? 0.25;
  for (const name of names) {
    const m = e.moves[name];
    if (nextFloat(world.rng) > m.chance * dt) continue; // 大於 chance×dt 才拒絕（等號通過）
    if (!(m.charges ? chargeReady(world, e, name) : ready(world, e, name))) continue;
    if (m.range && !inRange(world, e, m.range)) continue; // castMethod None 的招（空襲、旋風、冰刃雨）不檢查射程（資料寫 aiRadius）
    if (m.hp) { const f = e.hp / e.maxHp; if (!(f > m.hp[0] && f < m.hp[1])) continue; }
    MOVES[name](world, e);
    return true;
  }
  return false;
}

/** 充能招（斜向冰斬：2 格、每格冷卻 12、兩次施放至少隔 minDelay 秒）。 */
function chargeState(world, e, name) {
  const m = e.moves[name];
  const c = (e.ai.charges ??= {})[name] ??= { n: m.charges, next: null, minUntil: 0 };
  if (c.n < m.charges && c.next !== null && world.enemyClock >= c.next) { c.n++; c.next = c.n < m.charges ? world.enemyClock + cdTicks(e, m.cooldown) : null; }
  return c;
}
function chargeReady(world, e, name) { const c = chargeState(world, e, name); return c.n > 0 && world.enemyClock >= c.minUntil; }
function useCharge(world, e, name) {
  const m = e.moves[name], c = chargeState(world, e, name);
  c.n--; c.minUntil = world.enemyClock + ticks(m.minDelay ?? 0);
  if (c.next === null) c.next = world.enemyClock + cdTicks(e, m.cooldown);
}

/** Swipe 許可：普攻後 allowSwipeTimeout 秒內、可施放、在 AI 射程。 */
function swipeGate(world, e) {
  const timeout = ticks(e.params.allowSwipeTimeout ?? 0.8);
  return world.enemyClock - e.ai.allowSwipeAt < timeout && ready(world, e, "swipe") && inRange(world, e, e.moves.swipe.range);
}

// ---------------------------------------------------------------- 吼叫、升空／落地（空襲與冰刃雨共用）

function roar(world, e) {
  const r = e.params.roar;
  e.ai.roared = true;
  e.dir = angleTo(e.x, e.y, world.hero.x, world.hero.y);
  cameraCue(world, { focus: { entityId: e.id }, zoom: r.zoom, seconds: r.cue });
  emit(world, "boss.roar", { entityId: e.id, x: e.x, y: e.y });
  emit(world, "boss.land", { x: e.x, y: e.y }); // 共用顯示：衝擊環＋震動（寒氣震波）
  startAction(world, e, "roar", [{ name: "charge", seconds: r.daze }]);
}

/** 隱去（規格保護狀態：無敵、不可選取、不可碰撞、隱身、freeMovement）。 */
function vanish(world, e) {
  e.invulnUntil = Number.MAX_SAFE_INTEGER;
  e.hittable = false;
  e.phasing = true;
}

function reappear(world, e) {
  e.invulnUntil = 0;
  e.hittable = true;
  e.phasing = false;
  e.hidden = false;
  e.jumpHeight = 0;
}

function ascendPhase(m, kind) {
  return {
    name: "rise", seconds: m.ascend,
    onStart: (w, self) => {
      vanish(w, self);
      emit(w, "boss.jump", { entityId: self.id, toX: self.x, toY: self.y });
      emit(w, "boss.ultimate", { entityId: self.id, kind });
      cameraCue(w, { focus: "hero", zoom: 0.88, seconds: 1.4 }); // 拉遠看劍雨（本作運鏡）
    },
    onTick: (w, self, a) => { self.jumpHeight = (a.t / m.ascend) * 4; },
    onEnd: (w, self) => { self.hidden = true; self.jumpHeight = 0; },
  };
}

/** 最近的存活英雄（單人＝英雄本身）。 */
const nearestHero = (world) => world.hero;

/**
 * 追蹤落點 → 下降 → 落地（規格 DeathFromAbove 的 Land；冰刃雨也建立同一個 Land）。
 * 落點＝英雄附近（球面 ×5），之後 1.85 秒每步以速 4 往最近英雄移動；預警跟著落點。
 */
function landingPhases(e, m, postDaze, onDone) {
  const land = e.moves.deathFromAbove;
  return [
    {
      name: "track", seconds: m.follow + m.descend,
      onStart: (w, self, a) => {
        const h = nearestHero(w), o = onSphereXZ(w, m.followMag);
        const p = clampRoom(w, h.x + o.x, h.y + o.y, 2);
        moveEntity(w, self, p.x - self.x, p.y - self.y);
        emit(w, "boss.mark", { targetId: self.id, seconds: m.follow + m.descend }); // 落點準星跟著（隱身的）首領移動
        a.data.area = area(w, {
          source: self, shape: { kind: "circle", x: self.x, y: self.y, r: land.landRadius }, delay: m.follow + m.descend + land.landDelay,
          ...hitOf(w, self, land, land.landCoef), style: "boss", tags: { skill: "skollLand", unblockable: true }, knockup: land.landKnockup, hitstop: 0.1, follow: true,
          onHit: (w2, t) => applyStatus(w2, t, "stun", { duration: land.landStun, source: self }), // skoll_landstun
        });
      },
      onTick: (w, self, a, dt) => {
        if (a.t <= m.follow) {
          const h = nearestHero(w), d = dist(self.x, self.y, h.x, h.y);
          if (d > 1e-3) { const step = Math.min(d, m.followSpeed * dt), ang = angleTo(self.x, self.y, h.x, h.y); moveEntity(w, self, Math.cos(ang) * step, Math.sin(ang) * step); }
        } else if (self.hidden) { self.hidden = false; self.jumpHeight = 4; }
        if (!self.hidden) self.jumpHeight = Math.max(0, 4 * (1 - (a.t - m.follow) / Math.max(FRAME, m.descend)));
        const ar = a.data.area;
        if (ar?.alive) { ar.shape.x = self.x; ar.shape.y = self.y; if (w.tick % 15 === 0) syncTelegraph(w, ar); } // 每 0.25 秒更新預警位置（每次重發會有一聲預警音）
      },
      onEnd: (w, self) => { self.hidden = false; self.jumpHeight = 0; self.dir = angleTo(self.x, self.y, w.hero.x, w.hero.y); },
    },
    {
      name: "dash", seconds: land.landDelay,
      onStart: (w, self) => {
        reappear(w, self);
        emit(w, "boss.land", { x: self.x, y: self.y });
        cameraCue(w, { focus: { x: self.x, y: self.y }, zoom: 1.22, seconds: 0.5 });
      },
    },
    { name: "recover", seconds: postDaze, onStart: (w, self) => { reappear(w, self); onDone?.(w, self); } },
  ];
}

// ---------------------------------------------------------------- 召劍（主技能與空襲共用 Sword：1 秒後圓 r3.3 1.65×AD 寒冷）

function dropSword(world, e, x, y) {
  const m = e.moves.summonSword;
  const p = clampRoom(world, x, y, 0.5);
  area(world, { source: e, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: m.delay, ...hitOf(world, e, m), style: "boss", tags: { skill: "skollSword", unblockable: true }, hitstop: 0.03 });
}

// ---------------------------------------------------------------- 冰箭柱的持續冰圈（所有柱共用每個目標 0.5 秒限流）

function tickPillars(world, e) {
  const list = e.ai.pillars;
  if (!list.length) return;
  const now = world.enemyClock, heroes = hitHeroes(world); // 冰圈裡的每一位英雄都受傷（限流記在各自身上）
  e.ai.pillars = list.filter((p) => p.until > now);
  const m = e.moves.summonArrow;
  for (const p of e.ai.pillars) for (const h of heroes) {
    if (now < p.from || !h.alive) continue;
    if (dist(p.x, p.y, h.x, h.y) > m.zoneRadius + h.r) continue;
    if (h.skollArrowAt !== undefined && now - h.skollArrowAt < ticks(m.tickGap)) continue; // 首次加入即可命中，之後距上次 ≥ 0.5 秒
    h.skollArrowAt = now;
    dealDamage(world, { source: e, target: h, base: enemyDamage(e, m.tickCoef, m.stat), type: "magic", element: m.element, tags: { skill: "skollArrowZone", dot: true }, origin: { x: p.x, y: p.y } });
  }
  if (!e.ai.pillars.length) for (const h of world.heroes) delete h.skollArrowAt; // 最後一柱結束：清非怪物身上的限流記錄
}

// ================================================================ 招式

export const MOVES = {
  /** 普攻：衝刺到目標前 → 準備 0.5（預測轉向、固定預警）→ 定點扇斬；之後擲骰允許 Swipe。 */
  attack(world, e) {
    const m = e.moves.attack, h = world.hero;
    setCooldown(world, e, "attack", m.cooldown);
    const d = dist(e.x, e.y, h.x, h.y), a0 = angleTo(e.x, e.y, h.x, h.y);
    // 規格：方向 ×（原距離 −2.5）；長度 < 5 時沿結果方向延長到 5（原距離不足 2.5 會反向；零向量保持零）
    let vx = Math.cos(a0) * (d + m.dashOffset), vy = Math.sin(a0) * (d + m.dashOffset);
    const len = Math.hypot(vx, vy);
    if (len < m.dashMin && len > 1e-6) { vx *= m.dashMin / len; vy *= m.dashMin / len; }
    const dest = clampRoom(world, e.x + vx, e.y + vy, 1.5);
    const dashT = Math.max(FRAME, dist(e.x, e.y, dest.x, dest.y) / m.dashSpeed / e.attackSpeed);
    const prepT = m.prepare / e.attackSpeed;
    startAction(world, e, "attack", [
      {
        name: "dash", seconds: dashT,
        onStart: (w, self, a) => { a.data.sx = self.x; a.data.sy = self.y; a.data.prev = 0; self.phasing = true; if (len > 1e-6) self.dir = Math.atan2(vy, vx); emit(w, "enemy.dash", { entityId: self.id, dir: self.dir, boss: true }); },
        onTick: (w, self, a) => { const k = easeOutQuad(Math.min(1, a.t / dashT)); moveEntity(w, self, a.data.sx + (dest.x - a.data.sx) * k - self.x, a.data.sy + (dest.y - a.data.sy) * k - self.y); },
        onEnd: (w, self) => { self.phasing = false; },
      },
      {
        name: "windup", seconds: prepT + m.delay,
        onStart: (w, self, a) => {
          const p = predictHero(w, m.prepare / self.attackSpeed, predictionStrength(w));
          const rot = angleTo(self.x, self.y, p.x, p.y);
          self.dir = rot;
          area(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir: rot, offset: m.reach + m.length / 2, length: m.length, width: m.width }, delay: prepT + m.delay, ...hitOf(w, self, m), style: "boss", tags: { skill: "skollAtk" }, knockup: m.knockup, knockback: { dist: m.knockback, dir: rot, time: m.knockTime }, hitstop: 0.06 });
        },
        onEnd: (w, self, a) => {
          // 接續：value < 0.7×(0.5＋特殊招式倍率×0.5) → 恍惚 0.25 並允許 Swipe；否則恍惚 0.6/攻速
          const mult = w.encounter?.scale?.specialSkill ?? 0.25; // 測試房沒有難度倍率時用普通難度 0.25
          a.data.allow = nextFloat(w.rng) < m.swipeChance * (0.5 + mult * 0.5);
          if (a.data.allow) self.ai.allowSwipeAt = w.enemyClock;
        },
      },
      { name: "recover", seconds: m.postDaze, onStart: (w, self, a) => { a.until = w.enemyClock + ticks(a.data.allow ? m.beforeSwipeDaze : m.postDaze / self.attackSpeed); } },
    ]);
  },

  /** 揮擊（Swipe）：Arrow 長 12，引導 0.7 → 大扇面。 */
  swipe(world, e) {
    const m = e.moves.swipe;
    setCooldown(world, e, "swipe", m.cooldown);
    e.ai.allowSwipeAt = -Infinity;
    const dir = angleTo(e.x, e.y, world.hero.x, world.hero.y);
    e.dir = dir;
    const windup = channelOf(e, m.channel) + m.delay;
    startAction(world, e, "swipe", [
      { name: "windup", seconds: windup, onStart: (w, self) => area(w, { source: self, shape: { kind: "arc", x: self.x, y: self.y, r: m.radius, dir, halfArc: (m.arcDeg / 2) * DEG }, delay: windup, ...hitOf(w, self, m), style: "boss", tags: { skill: "skollSwipe" }, knockback: { dist: m.knockback, dir, time: m.knockTime }, hitstop: 0.07 }) },
      { name: "recover", seconds: postOf(e, m.post) },
    ]);
  },

  /** 冰刃陣：8 道地面橫刃（第 1 道在目標、第 8 道在預測點、其餘隨機），每道 0.05 秒、1 秒後判定。 */
  auraBlade(world, e) {
    const m = e.moves.auraBlade;
    setCooldown(world, e, "auraBlade", m.cooldown);
    e.dir = angleTo(e.x, e.y, world.hero.x, world.hero.y);
    startAction(world, e, "auraBlade", [
      { name: "windup", seconds: channelOf(e, m.channel) },
      timeline("recover", Math.max(m.post, m.count * m.interval), () => Array.from({ length: m.count }, (_, i) => ({
        at: i * m.interval,
        fn: (w, self) => {
          const h = w.hero;
          const p = i === 0 ? { x: h.x, y: h.y } : i === m.count - 1 ? predictHero(w, m.delay, randRange(w.rng, 0.7, 1)) : randomRoomPoint(w, m.scatter);
          const yaw = randRange(w.rng, 0, 360) * DEG;
          area(w, { source: self, shape: { kind: "rect", x: p.x, y: p.y, dir: yaw, offset: 0, length: m.width, width: m.thick }, delay: m.delay, ...hitOf(w, self, m), style: "boss", tags: { skill: "skollAuraBlade", unblockable: true }, knockup: m.knockup, hitstop: 0.03 });
        },
      }))),
    ]);
  },

  /** 召劍：預測 1.2 秒後的目標點，1 秒後落劍。 */
  summonSword(world, e) {
    const m = e.moves.summonSword;
    setCooldown(world, e, "summonSword", m.cooldown);
    const p = predictHero(world, m.predict, predictionStrength(world));
    const a0 = angleTo(e.x, e.y, p.x, p.y), d = Math.min(dist(e.x, e.y, p.x, p.y), m.range);
    e.dir = a0;
    startAction(world, e, "summonSword", [
      { name: "call", seconds: postOf(e, m.post), onStart: (w, self) => { emit(w, "enemy.summon", { entityId: self.id }); dropSword(w, self, self.x + Math.cos(a0) * d, self.y + Math.sin(a0) * d); } },
    ]);
  },

  /** 空襲：升空 → 3 波圖案劍＋2 波追人劍 → 追蹤落點 → 落地暈眩；完成後重置旋風。 */
  deathFromAbove(world, e) {
    const m = e.moves.deathFromAbove;
    setCooldown(world, e, "deathFromAbove", m.cooldown);
    const waveTime = m.perWave * m.swordGap + m.waveGap;
    const swordsTime = m.delay0 + (m.patternWaves + m.heroWaves) * waveTime;
    startAction(world, e, "deathFromAbove", [
      { name: "charge", seconds: channelOf(e, m.channel) },
      ascendPhase(m, "skollDeathFromAbove"),
      timeline("air", swordsTime + m.delay1, (w) => {
        const ev = [];
        const start = Math.floor(nextFloat(w.rng) * m.patterns.length); // 圖案起始索引
        const state = {};
        let t = m.delay0;
        for (let wave = 0; wave < m.patternWaves; wave++) {
          for (let j = 0; j < m.perWave; j++) {
            ev.push({ at: t, fn: (w2, self) => {
              if (j === 0) {
                state.pattern = m.patterns[(start + wave) % m.patterns.length];
                nextFloat(w2.rng); // 規格：抽了 Range(0,360) 旋轉但位置沒用（保留亂數消耗）
                state.pivot = { x: w2.hero.x, y: w2.hero.y };
              }
              const off = state.pattern[j % state.pattern.length];
              dropSword(w2, self, state.pivot.x + off[0], state.pivot.y - off[1]); // 規格 (x, z)：z 朝畫面上方
            } });
            t += m.swordGap;
          }
          t += m.waveGap;
        }
        for (let wave = 0; wave < m.heroWaves; wave++) {
          for (let j = 0; j < m.perWave; j++) {
            ev.push({ at: t, fn: (w2, self) => { const o = onSphereXZ(w2, m.heroMag); dropSword(w2, self, w2.hero.x + o.x, w2.hero.y + o.y); } });
            t += m.swordGap;
          }
          t += m.waveGap;
        }
        return ev;
      }),
      ...landingPhases(e, m, m.postDaze, (w, self) => setCooldown(w, self, "whirlwind", 0)), // resetWhirlwind
    ]);
  },

  /** 旋風：引導 0.95 → 4 秒追著最近英雄旋轉，每 > 0.25 秒判定一次（可重複命中）→ 恍惚 1。 */
  whirlwind(world, e) {
    const m = e.moves.whirlwind;
    setCooldown(world, e, "whirlwind", m.cooldown);
    const windup = channelOf(e, m.channel);
    startAction(world, e, "whirlwind", [
      { name: "charge", seconds: windup, onStart: (w, self) => { area(w, { source: self, visualOnly: true, style: "boss", follow: true, delay: windup, shape: { kind: "circle", x: self.x, y: self.y, r: m.radius } }); emit(w, "boss.charge", { entityId: self.id, seconds: windup }); } },
      {
        name: "dash", seconds: m.duration,
        onStart: (w, self, a) => {
          a.data.last = -Infinity; // 規格 _lastTickTime 預設 0：第一次更新就判定
          emit(w, "boss.ultimate", { entityId: self.id, kind: "skollWhirlwind" });
          emit(w, "enemy.whirl", { entityId: self.id, x: self.x, y: self.y, r: m.radius, seconds: m.duration, element: m.element }); // 畫面：整段旋風都跟著首領（打擊範圍）
        },
        onTick: (w, self, a, dt) => {
          const h = nearestHero(w);
          if (h.alive) walkToward(w, self, h.x, h.y, enemySpeed(w, self), dt, 0); // 規格：selfSlowAmount 0，照常速追
          self.moving = true;
          if (a.t - a.data.last > m.tick) { // 嚴格大於 0.25 秒才判定
            a.data.last = a.t;
            emit(w, "enemy.whirlTick", { entityId: self.id, x: self.x, y: self.y, r: m.radius, element: m.element }); // 畫面：每次判定一道繞身斬（看得出範圍與節奏）
            for (const t of hitHeroes(w)) if (t.alive && dist(self.x, self.y, t.x, t.y) <= m.radius + t.r) dealDamage(w, { source: self, target: t, base: enemyDamage(self, m.coef, m.stat), type: "magic", element: m.element, tags: { skill: "skollWhirlwind" }, proc: 0.5, hitstop: 0.02 });
          }
        },
      },
      { name: "recover", seconds: m.post, onStart: (w, self) => { self.dir = angleTo(self.x, self.y, w.hero.x, w.hero.y); } },
    ]);
  },

  // ---------------------------------------------------------------- 強化池

  /** 斜向冰斬：在目標點以「面向 ±45°」的 23×2.5 寬斬預警 0.7 秒；擊退沿首領→落點方向。 */
  auraSlice(world, e) {
    const m = e.moves.auraSlice, h = world.hero;
    useCharge(world, e, "auraSlice");
    const a0 = angleTo(e.x, e.y, h.x, h.y), d = Math.min(dist(e.x, e.y, h.x, h.y), m.range);
    const p = clampRoom(world, e.x + Math.cos(a0) * d, e.y + Math.sin(a0) * d, 0.5);
    const rot = a0 + randRange(world.rng, m.spreadDeg, -m.spreadDeg) * DEG; // 規格 Random.Range(45f, −45f)（保持參數順序）
    const kdir = angleTo(e.x, e.y, p.x, p.y);
    e.dir = a0;
    startAction(world, e, "auraSlice", [
      { name: "windup", seconds: m.delay, onStart: (w, self) => area(w, { source: self, shape: { kind: "rect", x: p.x, y: p.y, dir: rot + Math.PI / 2, offset: 0, length: m.width, width: m.thick }, delay: m.delay, ...hitOf(w, self, m), style: "boss", tags: { skill: "skollAuraSlice", unblockable: true }, knockback: { dist: m.knockback, dir: kdir, time: m.knockTime }, hitstop: 0.06 }) },
      { name: "recover", seconds: m.post },
    ]);
  },

  /** 冰箭柱：5 柱（第 1 根預測點），首擊 r5.5，之後 8 秒 r4.5 冰圈（共用限流）。 */
  summonArrow(world, e) {
    const m = e.moves.summonArrow;
    setCooldown(world, e, "summonArrow", m.cooldown);
    e.dir = angleTo(e.x, e.y, world.hero.x, world.hero.y);
    startAction(world, e, "summonArrow", [
      {
        name: "charge", seconds: channelOf(e, m.channel),
        onEnd: (w, self) => {
          for (let i = 0; i < m.count; i++) later(w, self, i * m.gap, (w2, s2) => {
            const h = w2.hero;
            const p0 = i === 0 && h.alive ? predictHero(w2, m.delay, randRange(w2.rng, 0.7, 1)) : randomRoomPoint(w2, 1.5);
            const p = clampRoom(w2, p0.x, p0.y, 1);
            area(w2, {
              source: s2, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: m.delay + m.after, ...hitOf(w2, s2, m), style: "boss",
              tags: { skill: "skollArrow", unblockable: true }, knockup: m.knockup, knockback: { dist: m.knockback, time: m.knockTime }, hitstop: 0.05,
              onResolve: (w3) => {
                if (!s2.alive) return;
                s2.ai.pillars.push({ x: p.x, y: p.y, from: w3.enemyClock + 1, until: w3.enemyClock + ticks(m.duration) }); // 首擊後等一幀才開 tick
                // 畫面：持續的冰地面＋外框（原本是 8 秒的預警圈，慢慢填滿、最後閃白像會爆炸，到期還播一次命中；稽核 B4）
                emit(w3, "ink.zone", { x: p.x, y: p.y, r: m.zoneRadius, seconds: m.duration, style: "frost", sourceId: s2.id });
                w3.hazards = (w3.hazards ?? []).filter((z) => z.until > w3.tick);
                w3.hazards.push({ x: p.x, y: p.y, r: m.zoneRadius, until: w3.tick + ticks(m.duration) });
              },
            });
          });
        },
      },
      { name: "recover", seconds: m.post },
    ]);
  },

  /** 側向連爆：中線長條首擊 → 0.55 秒後 5 組左右對稱側刃（距 3、6、9、12、15）→ 恍惚 1.75。 */
  auraExplosion(world, e) {
    const m = e.moves.auraExplosion;
    setCooldown(world, e, "auraExplosion", m.cooldown);
    const dir = angleTo(e.x, e.y, world.hero.x, world.hero.y);
    e.dir = dir;
    const windup = channelOf(e, m.channel);
    startAction(world, e, "auraExplosion", [
      { name: "windup", seconds: windup, onStart: (w, self) => area(w, { source: self, shape: { kind: "rect", x: self.x, y: self.y, dir, offset: 0, length: m.length, width: m.width }, delay: windup + m.delay, ...hitOf(w, self, m), style: "boss", tags: { skill: "skollAuraExplosion", unblockable: true }, knockup: m.knockup, knockback: { dist: m.knockback, time: 0.25 }, hitstop: 0.07 }) },
      timeline("recover", m.delay + m.firstDelay + m.groups * m.interval + m.endDelay, () => Array.from({ length: m.groups }, (_, g) => ({
        at: m.delay + m.firstDelay + g * m.interval,
        fn: (w, self) => {
          const right = self.dir + Math.PI / 2; // 每組重新讀施放者 right
          for (const sgn of [1, -1]) {
            const p = ahead(self.x, self.y, right, sgn * m.step * (g + 1));
            area(w, { source: self, shape: { kind: "rect", x: p.x, y: p.y, dir, offset: 0, length: m.sideLength, width: m.sideWidth }, delay: m.sideDelay, ...hitOf(w, self, m, m.sideCoef), style: "boss", tags: { skill: "skollAuraExplosionSide", unblockable: true }, knockup: m.knockup, hitstop: 0.03 });
          }
        },
      }))),
      { name: "recover", seconds: m.daze },
    ]);
  },

  /** 八相冰刃雨：隱去 → 8 相圖案（直線、直角、斜交、環形、末相散射）→ 追蹤落點 → 空襲落地；冷卻在結束後才開始。 */
  auraBladeRain(world, e) {
    const m = e.moves.auraBladeRain;
    setCooldown(world, e, "auraBladeRain", 9999); // lockCooldownUntilKilled：施放結束才開始算冷卻
    let total = m.start;
    for (let p = 0; p < m.counts.length; p++) total += m.intervals[p] + m.counts[p] * FRAME;
    startAction(world, e, "auraBladeRain", [
      { name: "charge", seconds: channelOf(e, m.channel) },
      ascendPhase(m, "skollBladeRain"),
      timeline("air", total + m.descendDelay, () => {
        const ev = [];
        let t = m.start;
        for (let p = 0; p < m.counts.length; p++) {
          t += m.intervals[p];
          const n = m.counts[p], last = p === m.counts.length - 1, state = {};
          for (let j = 0; j < n; j++) ev.push({ at: t + j * FRAME, fn: (w, self) => bladeRainBlade(w, self, m, p, j, n, last, state) });
          t += n * FRAME;
        }
        return ev;
      }),
      ...landingPhases(e, m, m.post, (w, self) => setCooldown(w, self, "auraBladeRain", m.cooldown)),
    ], { unstoppable: true });
  },
};

/** 冰刃雨的一刃。非末相：固定本相目標點、依 phase % 4 取圖案；末相：首刃在英雄、末刃在預測點、其餘隨機，延遲 ×2。 */
function bladeRainBlade(world, e, m, p, j, n, last, state) {
  const h = world.hero;
  let pos, yaw;
  if (!last) {
    if (j === 0) state.target = { x: h.x, y: h.y };
    const pattern = p % 4;
    yaw = pattern === 0 ? 0 : pattern === 1 ? 90 * DEG : pattern === 2 ? (nextFloat(world.rng) < 0.5 ? -45 : 45) * DEG : (j * 360 / n) * DEG;
    const off = pattern === 3 ? 3 : 4 * (n * 0.5 - j);
    const f = yaw + Math.PI / 2; // 規格「前向」：刃的長邊（local X）垂直於前向
    pos = { x: state.target.x + Math.cos(f) * off, y: state.target.y + Math.sin(f) * off };
  } else {
    if (j === 0) cameraCue(world, { focus: "hero", zoom: 0.9, seconds: 1.2 });
    pos = j === 0 ? { x: h.x, y: h.y } : j === n - 1 ? predictHero(world, 0, randRange(world.rng, 0.7, 1)) : randomRoomPoint(world, m.scatter);
    yaw = nextFloat(world.rng) * Math.PI * 2;
  }
  area(world, { source: e, shape: { kind: "rect", x: pos.x, y: pos.y, dir: yaw, offset: 0, length: m.width, width: m.thick }, delay: m.delay * (last ? m.lastDelayScale : 1), ...hitOf(world, e, m), style: "boss", tags: { skill: "skollBladeRain", unblockable: true }, knockup: m.knockup, hitstop: 0.02 });
}

/**
 * 捕捉（Capture）：引導 0.25 → 0.05 秒後六點弧（近似扇形 r7 半角 40°）1×AD 寒冷、擊飛 3；
 * 命中後抽拉回距離 0.5–1、時間 0.75–1：已在距離內 → 首領身旁 0.5 內散布；否則拖到首領→目標方向的該距離處。
 * 規格：兩個 AI 池都沒有這招，只供外部呼叫。
 */
export function capture(world, e) {
  const m = e.moves.capture;
  setCooldown(world, e, "capture", m.cooldown);
  const dir = angleTo(e.x, e.y, world.hero.x, world.hero.y);
  e.dir = dir;
  const windup = channelOf(e, m.channel) + m.delay;
  startAction(world, e, "capture", [
    {
      name: "windup", seconds: windup,
      onStart: (w, self) => area(w, {
        source: self, shape: { kind: "arc", x: self.x, y: self.y, r: m.radius, dir, halfArc: (m.arcDeg / 2) * DEG }, delay: windup, ...hitOf(w, self, m), style: "boss", tags: { skill: "skollCapture" }, knockup: m.knockup, hitstop: 0.05,
        onHit: (w2, t) => {
          const goal = randRange(w2.rng, m.pullGoal[0], m.pullGoal[1]);
          const dur = randRange(w2.rng, m.pullTime[0], m.pullTime[1]);
          let end;
          if (dist(t.x, t.y, self.x, self.y) < goal) { const o = onSphereXZ(w2, 0.5); end = { x: self.x + o.x, y: self.y + o.y }; }
          else { const a = angleTo(self.x, self.y, t.x, t.y); end = ahead(self.x, self.y, a, goal); }
          pullTo(w2, t, end.x, end.y, dur);
        },
      }),
    },
    { name: "recover", seconds: 0.2 },
  ]);
}
