// 首領「裂冠」（照規格，見 docs/spec/ENEMIES.md）。沒有血量階段。
// 每 0.25 秒決策一次：招式池中第一個「擲骰 ≤ 機率×dt、冷卻好、目標在射程內」的招式就施放；否則追擊並用普攻（衝刺斬）。
//   普通難度池：瞬移、延遲突刺、主招（放射飛彈／踩踏落點 輪替）
//   困難難度池：瞬移、召喚、替代招（直線波／追蹤踩踏 輪替）、特殊攻擊（生命 < 60%）
// 困難難度使用困難池是本作假設（規格：困難變體區域才用）。

import { emit, moveEntity } from "../world.js";
import { angleTo, dist, clamp, turnToward } from "../geometry.js";
import { nextFloat, range as randRange } from "../rng.js";
import { spawnArea } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { startAction, setCooldown, ready, angleToHero, walkToward, createEnemy, inRange, enemyDamage, enemySpeed } from "./common.js";

const THINK = 0.25;
const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);

export const riftcrown = {
  think(world, e) {
    const m = e.moves;
    if (e.ai.mainInit === undefined) { e.ai.mainInit = true; setCooldown(world, e, "mainSkill", m.mainSkill.initialCooldown); }
    const hard = !!world.encounter.scale?.hardBoss; // 困難招式池（pool 1）：只在被選為困難首領的區域（規格 isCurrentZoneHardVariant，src/run/loop.js）
    const pool = hard
      ? [["blink", m.blink], ["spawn", m.spawn], ["altSkill", m.altSkill], ["specialAttack", m.specialAttack]]
      : [["blink", m.blink], ["delayedAttack", m.delayedAttack], ["mainSkill", m.mainSkill]];
    for (const [name, spec] of pool) {
      // 延遲突刺的機率乘難度的「特殊技能倍率」（規格：0.35 × 倍率，普通 0.25）
      const chance = spec.baseChance !== undefined ? spec.baseChance * (world.encounter.scale?.specialSkill ?? 0.25) : spec.chancePerSecond;
      if (chance !== undefined && nextFloat(world.rng) > chance * THINK) continue;
      if (!ready(world, e, name)) continue;
      if (spec.range && !inRange(world, e, spec.range)) continue;
      if (name === "specialAttack" && e.hp / e.maxHp >= spec.hpBelow) continue;
      if (name === "spawn" && countAdds(world, e) > 0) continue; // 召喚物死光前冷卻凍結
      MOVES[name](world, e);
      return true;
    }
    return false;
  },
  act(world, e, dt) {
    const m = e.moves.dashAttack;
    const h = world.hero;
    if (inRange(world, e, m.range) && ready(world, e, "dashAttack")) return dashAttack(world, e, angleToHero(world, e));
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 1);
  },
};

const countAdds = (world, boss) => world.entities.filter((x) => x.alive && x.summonerId === boss.id).length;

/** 普攻：衝刺斬（矩形沿衝刺路徑，衝刺結束時判定）。extraPhases 會插在起手之前（延遲突刺用）。 */
function dashAttack(world, e, dir, extraPhases = [], windup = null, endPhase = null) {
  const m = e.moves.dashAttack;
  setCooldown(world, e, "dashAttack", m.cooldown);
  e.dir = dir;
  const w0 = windup ?? m.channel;
  const total = m.distance + m.boxOffset + m.boxLength / 2;
  startAction(world, e, "dashAttack", [
    ...extraPhases,
    {
      name: "windup", seconds: w0,
      onStart: (w, self) => {
        self.ai.dashDir = self.dir;
        spawnArea(w, {
          source: self, style: "boss", delay: w0 + m.duration, damage: enemyDamage(self, m.coef, m.stat), type: "physical",
          tags: { skill: "dashAttack" }, knockback: { dist: m.knockback, dir: self.dir, time: m.knockbackTime }, hitstop: 0.06,
          shape: { kind: "rect", x: self.x, y: self.y, dir: self.dir, offset: total / 2, length: total, width: m.boxWidth },
        });
      },
    },
    {
      name: "dash", seconds: m.duration,
      onStart: (w, self, a) => { a.data.prev = 0; self.phasing = true; emit(w, "enemy.dash", { entityId: self.id, dir: self.ai.dashDir, boss: true }); },
      onTick: (w, self, a) => {
        const k = easeOutQuad(Math.min(1, a.t / m.duration));
        const step = (k - a.data.prev) * m.distance;
        a.data.prev = k;
        moveEntity(w, self, Math.cos(self.ai.dashDir) * step, Math.sin(self.ai.dashDir) * step);
      },
      onEnd: (w, self) => { self.phasing = false; },
    },
    endPhase ?? { name: "recover", seconds: m.post },
  ]);
}

/** 預測英雄 seconds 秒後的位置。 */
function predictHero(world, seconds, strength = 1) {
  const h = world.hero;
  if (!h.moving || h.lastMoveTick < world.tick - 3) return { x: h.x, y: h.y };
  const v = h.stats.moveSpeed * seconds * strength;
  return { x: h.x + Math.cos(h.lastMoveDir) * v, y: h.y + Math.sin(h.lastMoveDir) * v };
}

const clampRoom = (world, x, y) => ({ x: clamp(x, 2, world.room.w - 2), y: clamp(y, 2, world.room.h - 2) });

/** 落點選擇（規格）：第一個在英雄、最後一個在預測位置、其餘在隨機區段節點 ±1.5（區段以英雄周圍 8 格近似）。 */
function markerPoint(world, index, count, delay) {
  const h = world.hero;
  if (index === 0) return { x: h.x, y: h.y };
  if (index === count - 1) { const p = predictHero(world, delay, randRange(world.rng, 0.7, 1)); return clampRoom(world, p.x, p.y); }
  const a = nextFloat(world.rng) * Math.PI * 2, r = Math.sqrt(nextFloat(world.rng)) * 8;
  return clampRoom(world, h.x + Math.cos(a) * r + randRange(world.rng, -1.5, 1.5), h.y + Math.sin(a) * r + randRange(world.rng, -1.5, 1.5));
}

const MOVES = {
  blink(world, e) {
    const m = e.moves.blink;
    setCooldown(world, e, "blink", m.cooldown);
    const p = predictHero(world, m.predict);
    let tx = p.x, ty = p.y;
    if (dist(e.x, e.y, tx, ty) > m.range) { const a = angleTo(e.x, e.y, tx, ty); tx = e.x + Math.cos(a) * m.range; ty = e.y + Math.sin(a) * m.range; }
    const sx = e.x, sy = e.y;
    startAction(world, e, "blink", [
      {
        name: "blink", seconds: m.duration,
        onStart: (w, self) => { self.phasing = true; emit(w, "boss.blink", { entityId: self.id, fromX: sx, fromY: sy, toX: tx, toY: ty }); },
        onTick: (w, self, a) => {
          const k = easeOutQuad(Math.min(1, a.t / m.duration));
          moveEntity(w, self, sx + (tx - sx) * k - self.x, sy + (ty - sy) * k - self.y); // 不穿地形
        },
        onEnd: (w, self) => { self.phasing = false; },
      },
      { name: "recover", seconds: m.post },
    ]);
  },

  delayedAttack(world, e) {
    const m = e.moves.delayedAttack;
    setCooldown(world, e, "delayedAttack", m.cooldown);
    // 標記英雄並持續轉身（起手 1.6 秒），最後 0.45 秒鎖定方向畫出路線，衝刺斬後暈眩 0.7 秒
    const mark = {
      name: "mark", seconds: m.windup - 0.45,
      onStart: (w, self) => emit(w, "boss.mark", { entityId: self.id, targetId: w.hero.id, seconds: m.mark }),
      onTick: (w, self, a, dt) => { self.dir = turnToward(self.dir, angleToHero(w, self), 4 * dt); },
    };
    dashAttack(world, e, e.dir, [mark], 0.45, { name: "daze", seconds: m.daze });
  },

  mainSkill(world, e) {
    setCooldown(world, e, "mainSkill", e.moves.mainSkill.cooldown);
    e.ai.mainVariant = (e.ai.mainVariant ?? 1) ^ 1; // 兩種變體輪替，第一次是飛彈
    if (e.ai.mainVariant === 0) missiles(world, e); else stomp(world, e);
  },

  spawn(world, e) {
    const m = e.moves.spawn;
    setCooldown(world, e, "spawn", m.cooldown);
    const count = m.baseCount + Math.round(3 * 0.5); // 假設：困難的特殊技能倍率 0.5 → 4+round(1.5)=6
    const phases = [{ name: "call", seconds: m.channel, onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, move: "spawn", seconds: m.channel }) }];
    for (let i = 0; i < count; i++) {
      phases.push({
        name: `seed${i}`, seconds: m.interval,
        onStart: (w, self) => {
          const a = nextFloat(w.rng) * Math.PI * 2;
          const probe = { x: self.x, y: self.y, r: 0.6 };
          moveEntity(w, probe, Math.cos(a) * 4, Math.sin(a) * 4);
          const add = createEnemy(w, m.order[i % m.order.length], probe.x, probe.y, { scale: { hp: 1, damage: self.ad / self.params.ad }, spawnTime: 0.9, mirage: false });
          add.summonerId = self.id;
          add.noDrops = true;
        },
      });
    }
    phases.push({ name: "recover", seconds: m.post });
    startAction(world, e, "spawn", phases);
  },

  altSkill(world, e) {
    setCooldown(world, e, "altSkill", e.moves.altSkill.cooldown);
    e.ai.altVariant = (e.ai.altVariant ?? 1) ^ 1;
    if (e.ai.altVariant === 0) lines(world, e); else trackingStomp(world, e);
  },

  specialAttack(world, e) {
    const m = e.moves.specialAttack;
    setCooldown(world, e, "specialAttack", m.cooldown);
    startAction(world, e, "specialAttack", [
      {
        name: "charge", seconds: m.channel,
        onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, move: "specialAttack", seconds: m.channel }),
        onTick: (w, self, a, dt) => {
          const k = clamp(a.t / m.channel, 0, 1);
          const rate = ((m.turnStart + (m.turnEnd - m.turnStart) * k) * Math.PI) / 180;
          self.dir = turnToward(self.dir, angleToHero(w, self), rate * dt);
        },
        onEnd: (w, self) => {
          const dir = self.dir;
          for (let i = 0; i < m.steps; i++) {
            const d = m.spacing * i;
            spawnArea(w, {
              source: self, style: "boss", delay: 0.4 + i * m.stepGap, damage: enemyDamage(self, m.coef), type: "magic",
              tags: { skill: "specialAttack", unblockable: true }, knockup: m.knockup,
              shape: { kind: "circle", x: self.x + Math.cos(dir) * d, y: self.y + Math.sin(dir) * d, r: m.stepRadius },
            });
          }
          emit(w, "boss.beam", { entityId: self.id, dir, x: self.x, y: self.y, length: m.spacing * m.steps });
        },
      },
      { name: "daze", seconds: m.daze },
    ]);
  },
};

function missiles(world, e) {
  const m = e.moves.missiles;
  const phases = [
    { name: "charge", seconds: m.channel, onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, move: "missiles", seconds: m.channel + m.start }) },
    { name: "rise", seconds: m.start },
  ];
  m.waves.forEach((count, i) => {
    phases.push({
      name: `wave${i}`, seconds: m.interval,
      onStart: (w, self) => {
        const start = nextFloat(w.rng) * Math.PI * 2;
        emit(w, "boss.burst", { entityId: self.id, count });
        for (let k = 0; k < count; k++) {
          const dir = start + (k * Math.PI * 2) / count;
          spawnProjectile(w, {
            source: self, x: self.x + Math.cos(dir) * 0.5, y: self.y + Math.sin(dir) * 0.5, dir,
            speed: m.startSpeed, maxSpeed: m.maxSpeed, accel: m.accel, r: m.radius, maxDist: m.maxDistance, passWalls: true,
            damage: enemyDamage(self, m.coef), type: "magic", tags: { skill: "missile" }, style: "bossBolt",
          });
        }
      },
    });
  });
  // 首領在整段期間暈眩（總長 5.9 秒），其餘時間補在最後
  const used = m.channel + m.start + m.waves.length * m.interval;
  phases.push({ name: "daze", seconds: Math.max(m.post, m.daze - used) });
  startAction(world, e, "missiles", phases);
}

function stomp(world, e) {
  const m = e.moves.stomp;
  const phases = [{
    name: "windup", seconds: m.channel,
    onStart: (w, self) => spawnArea(w, {
      source: self, style: "boss", delay: m.channel, damage: enemyDamage(self, m.nearCoef), type: "magic", tags: { skill: "stomp" },
      shape: { kind: "circle", x: self.x, y: self.y, r: m.nearRadius }, knockup: m.nearKnockup, knockback: { dist: m.nearKnockback, time: 0.6 }, hitstop: 0.08,
    }),
  }];
  for (let wave = 0; wave < m.waves; wave++) {
    phases.push({
      name: `fall${wave}`, seconds: m.perWave * m.spacing + m.wavePause,
      onStart: (w, self, a) => { a.data.placed = 0; },
      onTick: (w, self, a) => {
        const due = Math.min(m.perWave, Math.floor(a.t / m.spacing) + 1);
        while (a.data.placed < due) {
          const p = markerPoint(w, a.data.placed, m.perWave, m.markerDelay);
          spawnArea(w, {
            source: self, style: "boss", delay: m.markerDelay, damage: enemyDamage(self, m.markerCoef), type: "magic",
            tags: { skill: "fallMarker", unblockable: true }, knockup: m.markerKnockup, knockback: { dist: m.markerKnockback, time: 0.2 },
            shape: { kind: "circle", x: p.x, y: p.y, r: m.markerRadius },
          });
          a.data.placed++;
        }
      },
    });
  }
  phases.push({ name: "recover", seconds: m.post });
  startAction(world, e, "stomp", phases);
}

function lines(world, e) {
  const m = e.moves.lines;
  const phases = [{ name: "rise", seconds: m.start, onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, move: "lines", seconds: m.start }) }];
  for (let wave = 0; wave < m.waves; wave++) {
    phases.push({
      name: `lines${wave}`, seconds: m.wavePause,
      onStart: (w, self) => {
        for (let i = 0; i < m.perWave; i++) {
          const p = markerPoint(w, i, m.perWave, m.warn);
          // 前 5 條各自抽 ±90°，後 5 條沿首領朝向
          const angle = i < 5 ? self.dir + (nextFloat(w.rng) < 0.5 ? 1 : -1) * (Math.PI / 2) : self.dir;
          spawnArea(w, {
            source: self, style: "boss", delay: m.warn, damage: enemyDamage(self, m.coef), type: "magic", tags: { skill: "lineWave", unblockable: true },
            knockback: { dist: m.knockback, dir: angle, time: 0.3 },
            shape: { kind: "rect", x: p.x - Math.cos(angle) * m.length / 2, y: p.y - Math.sin(angle) * m.length / 2, dir: angle, offset: m.length / 2, length: m.length, width: m.width },
          });
        }
      },
    });
  }
  phases.push({ name: "recover", seconds: 1.25 });
  startAction(world, e, "lines", phases);
}

function trackingStomp(world, e) {
  const m = e.moves.trackingStomp;
  const phases = [];
  for (let s = 0; s < m.stomps; s++) {
    phases.push({
      name: `track${s}`, seconds: m.warn,
      onStart: (w, self, a) => {
        a.data.area = spawnArea(w, {
          source: self, style: "boss", delay: m.warn, damage: enemyDamage(self, m.coef), type: "magic", tags: { skill: "trackingStomp", unblockable: true },
          shape: { kind: "circle", x: self.x, y: self.y, r: m.radius }, follow: true, knockup: 2.5, hitstop: 0.09,
          onResolve: (w2) => trees(w2, self, m),
        });
        emit(w, "boss.mark", { entityId: self.id, targetId: w.hero.id, seconds: m.warn });
      },
      onTick: (w, self, a, dt) => {
        const h = w.hero;
        const d = dist(self.x, self.y, h.x, h.y);
        const rate = ((120 * (5 + (1 - 5) * clamp(d / 4, 0, 1))) * Math.PI) / 180;
        self.dir = turnToward(self.dir, angleToHero(w, self), rate * dt);
      },
    });
    phases.push({ name: `gap${s}`, seconds: m.gap });
  }
  phases.push({ name: "recover", seconds: 0.8 });
  startAction(world, e, "trackingStomp", phases);
}

/** 沿二次貝茲曲線長出樹（長 18、側彎 8、寬度 1.5→10、每棵預警 0.75 秒）。 */
function trees(world, boss, m) {
  emit(world, "boss.land", { entityId: boss.id, x: boss.x, y: boss.y });
  const h = world.hero;
  const a = h.alive ? angleTo(boss.x, boss.y, h.x, h.y) : boss.dir;
  const ex = boss.x + Math.cos(a) * m.curveLength, ey = boss.y + Math.sin(a) * m.curveLength;
  const side = nextFloat(world.rng) < 0.5 ? 1 : -1;
  const cx = (boss.x + ex) / 2 - Math.sin(a) * m.curveBend * side, cy = (boss.y + ey) / 2 + Math.cos(a) * m.curveBend * side;
  const placed = [];
  for (let i = 0; i < m.trees; i++) {
    const t = clamp(i / (m.trees - 1) + randRange(world.rng, -0.05, 0.05), 0, 1);
    for (let attempt = 0; attempt < 30; attempt++) {
      const px = (1 - t) * (1 - t) * boss.x + 2 * (1 - t) * t * cx + t * t * ex;
      const py = (1 - t) * (1 - t) * boss.y + 2 * (1 - t) * t * cy + t * t * ey;
      const width = 1.5 + (10 - 1.5) * Math.pow(t, 0.8);
      const off = randRange(world.rng, -width / 2, width / 2);
      const x = px - Math.sin(a) * off, y = py + Math.cos(a) * off;
      if (placed.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 4)) continue;
      placed.push({ x, y });
      spawnArea(world, {
        source: boss, style: "boss", delay: m.treeWarn + i * 0.01, damage: enemyDamage(boss, m.treeCoef), type: "magic",
        tags: { skill: "stompTree", unblockable: true }, knockup: m.treeKnockup,
        shape: { kind: "circle", x, y, r: m.treeRadius },
      });
      break;
    }
  }
}
