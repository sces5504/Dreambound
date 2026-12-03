// 裂冠地龍的 pool 1（強化池，規格「高難變體區域」；本作：困難／夢魘難度使用，同靛痕庭的簡化）：
//   螺旋普攻 altAtk（替換普攻）、生成孵化器 spawnMonsters、雙重踐踏蓄爆 doubleStomp、咆哮安全區 roarAtk、環爆投射物 stompProjectile。
//   翻滾 roll 兩池共用（在 zone_despair_boss.js）。規格 portable/AZURAK_ALT_ATTACK.md、AZURAK_SPAWN_MONSTERS.md、AZURAK_DOUBLE_STOMP.md、AZURAK_ROAR.md、AZURAK_STOMP_PROJECTILE.md。
// 呼叫者：zone_despair_boss.js（MOVES 表）。

import { emit, ticks, schedule, DT } from "../world.js";
import { angleTo, dist, turnToward } from "../geometry.js";
import { nextFloat, range as randRange, int } from "../rng.js";
import { spawnArea, cancelArea } from "../areas.js";
import { spawnProjectile } from "../projectiles.js";
import { dealDamage, killEntity } from "../combat.js";
import { hitHeroes } from "../heroes.js";
import { setCooldown, startAction, angleToHero, channelOf, enemyDamage } from "../enemies/common.js";
import { predictHero, predictionStrength } from "../enemies/ink_enemies.js";
import {
  DEG, dmgOf, inRoom, warnShape, pointInPoly, trapezoidTelegraph, applyVenom, arenaCenter, specialSkill, insideCircle, spawnMinion,
} from "./zone_despair_kit.js";
import { cameraCue } from "../cutscene.js"; // 推鏡（鏡頭離開英雄時給英雄無敵）

const LOCK = 99999; // 規格 lockCooldownUntilKilled
const inside = (world, x, y, m = 0.5) => x > m && y > m && x < world.room.w - m && y < world.room.h - m;

/** 咆哮的安全影：victim 背向首領的六點多邊形（局部往後 2），回傳世界座標的點與畫預警用的梯形。 */
export function safeZoneOf(boss, victim, sz) {
  const f = angleTo(boss.x, boss.y, victim.x, victim.y);
  const fx = Math.cos(f), fy = Math.sin(f), rx = -fy, ry = fx;
  const ox = victim.x - fx * sz.back, oy = victim.y - fy * sz.back;
  const pts = sz.points.map(([lx, lz]) => [ox + rx * lx + fx * lz, oy + ry * lx + fy * lz]);
  const near = Math.min(...sz.points.map((p) => p[1])), far = Math.max(...sz.points.map((p) => p[1]));
  const halfNear = Math.max(...sz.points.filter((p) => p[1] < (near + far) / 2).map((p) => Math.abs(p[0])));
  const halfFar = Math.max(...sz.points.filter((p) => p[1] >= (near + far) / 2).map((p) => Math.abs(p[0])));
  return { pts, x: ox + fx * near, y: oy + fy * near, dir: f, length: far - near, halfNear, halfFar };
}

export const AZURAK_HARD = {
  /** 螺旋普攻：你所在點立即圓 r4 → 0.5 秒後 4 條螺旋（各 8 個爆點，每 0.15 秒一個，預警 0.85 秒）。 */
  altAtk(world, e) {
    const m = e.moves.altAtk, h = world.hero;
    setCooldown(world, e, "altAtk", LOCK);
    e.dir = angleToHero(world, e);
    const p = inRoom(world, h.x, h.y, 0.5);
    const windup = channelOf(e, m.channel);
    startAction(world, e, "altAtk", [
      {
        name: "windup", seconds: windup,
        onInterrupt: (w, self) => setCooldown(w, self, "altAtk", m.cooldown / self.attackSpeed), // 前搖被打斷：冷卻照常開始（不然鎖在 LOCK，這招再也不出）
        onStart: (w, self) => spawnArea(w, { source: self, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: windup, ...dmgOf(self, m.coef, m.stat), style: "boss", tags: { skill: "azurakSpiralCore", unblockable: true }, knockup: m.knockup, knockback: m.knockback, hitstop: 0.05 }),
        onEnd: (w, self) => {
          emit(w, "boss.land", { x: p.x, y: p.y });
          schedule(w, m.startDelay, (w2) => {
            if (!self.alive) return;
            const start = int(w2.rng, 360);
            for (let d = 0; d < m.dirCount; d++) {
              const base = start + d * (360 / m.dirCount);
              for (let k = 0; k < m.perDir; k++) {
                // 第 k 份：角度＝方向角＋k×12、距離＝(k+1)×2.5（cos 作 X、sin 作 Z；Z 朝畫面上方）
                const a = (base + k * m.angleStep) * DEG, r = (k + 1) * m.distanceStep;
                const x = p.x + Math.cos(a) * r, y = p.y - Math.sin(a) * r;
                if (!inside(w2, x, y)) continue; // 本作：房間外的爆點略過
                schedule(w2, k * m.interval, (w3) => {
                  if (!self.alive) return; // 假設：32 份是協程完整存活的上限；首領死亡時未生成的取消
                  spawnArea(w3, { source: self, shape: { kind: "circle", x, y, r: m.burstRadius }, delay: m.burstDelay, ...dmgOf(self, m.burstCoef, m.stat), style: "boss", tags: { skill: "azurakSpiral", unblockable: true }, knockup: m.burstKnockup, knockback: m.burstKnockback, hitstop: 0.02 });
                });
              }
            }
            setCooldown(w2, self, "altAtk", m.cooldown / self.attackSpeed); // 外層生成器啟動協程後立即銷毀 → 冷卻開始
          });
        },
      },
      { name: "recover", seconds: m.post },
    ]);
  },

  /** 生成孵化器：場地中央 10–15 格放 2 座（間隔 2 秒）；兩座都倒才開始冷卻（見 zone_despair_boss.js preUpdate）。 */
  spawnMonsters(world, e) {
    const m = e.moves.spawnMonsters;
    setCooldown(world, e, "spawnMonsters", LOCK);
    const c = arenaCenter(world);
    e.ai.spawners = []; e.ai.spawnersExpected = m.count; e.ai.spawnersPending = true;
    startAction(world, e, "spawnMonsters", [
      {
        name: "call", seconds: Math.max(0.05, m.channel),
        onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, seconds: m.count * m.interval }),
        onEnd: (w, self) => {
          for (let i = 0; i < m.count; i++) {
            schedule(w, i * m.interval, (w2) => {
              if (!self.alive) return;
              const a = nextFloat(w2.rng) * Math.PI * 2, r = randRange(w2.rng, m.radius[0], m.radius[1]);
              const s = spawnMinion(w2, self, m.spawner, c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, 1);
              s.dir = int(w2.rng, 360) * DEG;
              s.ai.bossId = self.id; // 孵化器的子怪也在首領死亡時清掉
              self.ai.spawners.push(s);
              emit(w2, "enemy.summon", { entityId: s.id });
            });
          }
        },
      },
      { name: "recover", seconds: Math.max(0.05, m.post) },
    ]);
  },

  /** 雙重踐踏蓄爆：4 波 × 2 次標記（只預警），最後按建立順序每 0.01 秒逐個引爆。 */
  doubleStomp(world, e) {
    const m = e.moves.doubleStomp;
    setCooldown(world, e, "doubleStomp", LOCK);
    const windup = channelOf(e, m.channel);
    const detonate = m.startDelay + m.waves * (2 * m.pairGap + m.waveGap) + m.finalDelay; // 單人：5.5 秒
    const total = detonate + m.waves * 2 * m.detonateGap;
    startAction(world, e, "doubleStomp", [
      { name: "call", seconds: windup, onStart: (w, self) => emit(w, "boss.charge", { entityId: self.id, seconds: windup }) },
      {
        name: "mark", seconds: total,
        onStart: (w, self) => {
          let i = 0;
          for (let wave = 0; wave < m.waves; wave++) {
            for (let s = 0; s < 2; s++) {
              const at = m.startDelay + wave * (2 * m.pairGap + m.waveGap) + s * m.pairGap, order = i++;
              schedule(w, at, (w2) => {
                if (!self.alive || !w2.hero.alive) return;
                const h = w2.hero;
                const base = nextFloat(w2.rng) < m.predictChance ? predictHero(w2, m.predictTime, predictionStrength(w2)) : { x: h.x, y: h.y };
                const ic = insideCircle(w2);
                const p = inRoom(w2, base.x + ic.x * m.scatter, base.y + ic.y * m.scatter, 0.5);
                spawnArea(w2, {
                  source: self, shape: { kind: "circle", x: p.x, y: p.y, r: m.radius }, delay: detonate + order * m.detonateGap - at, ...dmgOf(self, m.coef, m.stat), style: "boss",
                  tags: { skill: "azurakDoubleStomp", unblockable: true }, knockup: m.knockup, knockback: m.knockback, hitstop: 0.03,
                  onResolve: (w3) => emit(w3, "bomb.explode", { x: p.x, y: p.y, r: m.radius }),
                });
              });
            }
          }
          schedule(w, detonate - 0.6, (w2) => { if (self.alive) emit(w2, "boss.charge", { entityId: self.id, seconds: 0.6 }); }); // 終段蓄力
        },
        onTick: (w, self) => { if (w.hero.alive) self.dir = turnToward(self.dir, angleToHero(w, self), 2 * DT); },
      },
      { name: "recover", seconds: m.postDelay + m.post, onEnd: (w, self) => setCooldown(w, self, "doubleStomp", m.cooldown) },
    ]);
  },

  /** 咆哮安全區：立柱（與孵化器）背後的影子是安全區，其餘全場 12 次咆哮。 */
  roarAtk(world, e) {
    const m = e.moves.roarAtk;
    setCooldown(world, e, "roarAtk", LOCK);
    const c = arenaCenter(world);
    const count = m.pillarCount * (specialSkill(world) >= 0.5 ? 2 : 1); // 規格：特殊技能倍率 ≥ 0.5（或 3 人以上）×2
    const st = { zones: [], pillars: [], lastSafe: new Map() }; // lastSafe：英雄 id → 最後一次站在安全影裡的 tick（每位英雄各看各的）
    const windup = channelOf(e, m.channel);
    const markHero = (w, self) => {
      dropDeadZones(w);
      for (const h of hitHeroes(w)) {
        if (h.alive && st.zones.some((z) => z.src.alive && pointInPoly(h.x, h.y, safeZoneOf(self, z.src, m.safeZone).pts))) st.lastSafe.set(h.id, w.tick);
      }
    };
    // 怪物與孵化器在任何安全影裡就受保護（孵化器站在自己的影子裡，所以咆哮打不到它；只有石柱不受保護）
    const protectedNow = (w, self, t) => st.zones.some((z) => z.src.alive && pointInPoly(t.x, t.y, safeZoneOf(self, z.src, m.safeZone).pts));
    // 來源倒下（柱被打碎、孵化器被打倒）時，那片綠色安全影的預警也收起來
    const dropDeadZones = (w) => { for (const z of st.zones) if (!z.src.alive && z.areas) { for (const a of z.areas) cancelArea(w, a); z.areas = null; } };
    startAction(world, e, "roarAtk", [
      { name: "call", seconds: windup, onStart: (w, self) => { emit(w, "boss.ultimate", { kind: "despairRoar" }); emit(w, "boss.charge", { entityId: self.id, seconds: windup }); } },
      {
        name: "rise", seconds: m.pillarSpawnDelay,
        onStart: (w, self) => { for (const s of w.entities) if (s.alive && s.contentId === "enemy.despair_spawner") st.zones.push({ src: s }); }, // 每座孵化器背後也有安全影
      },
      {
        name: "rise", seconds: count * m.pillarGap,
        onStart: (w, self) => {
          for (let i = 0; i < count; i++) {
            schedule(w, i * m.pillarGap, (w2) => {
              if (!self.alive) return;
              let yaw = int(w2.rng, 360) * DEG, x = c.x + Math.cos(yaw) * m.pillarRadius, y = c.y + Math.sin(yaw) * m.pillarRadius;
              for (let k = 0; k < m.checks; k++) { // 固定 10 次檢查：太靠近任何單位（≤4）就重抽
                const clash = w2.entities.some((t) => t.alive && (t.type === "enemy" || t.type === "hero") && dist(t.x, t.y, x, y) <= m.conflictRadius);
                if (clash) { yaw = int(w2.rng, 360) * DEG; x = c.x + Math.cos(yaw) * m.pillarRadius; y = c.y + Math.sin(yaw) * m.pillarRadius; }
              }
              const p = spawnMinion(w2, self, "enemy.despair_pillar", x, y, 0.5);
              p.team = "hero"; // 規格：用距柱最近英雄的 owner 生成——英雄打不到它（不會從掩體後誤打碎），敵方的攻擊與咆哮打得到
              st.pillars.push(p);
              st.zones.push({ src: p });
            });
          }
        },
      },
      {
        name: "mark", seconds: m.jumpDelay,
        onStart: (w, self) => {
          // 全場預警（咆哮開始時填滿），再疊上綠色的安全影（之後才畫，蓋在上面）
          const all = m.jumpDelay + (m.atkDelay - m.jumpDelay);
          warnShape(w, self, { kind: "circle", x: self.x, y: self.y, r: Math.hypot(w.room.w, w.room.h) }, all, "boss");
          for (const z of st.zones) { if (!z.src.alive) continue; const g = safeZoneOf(self, z.src, m.safeZone); z.areas = trapezoidTelegraph(w, self, g.x, g.y, g.dir, g.length, g.halfNear, g.halfFar, all + m.pulses * m.pulseGap, "safe"); }
          cameraCue(w, { focus: { x: self.x, y: self.y }, zoom: 0.82, seconds: 4 });
        },
        onTick: (w, self) => markHero(w, self),
      },
      {
        name: "charge", seconds: m.atkDelay - m.jumpDelay, // 起跳
        onTick: (w, self, a) => { markHero(w, self); self.jumpHeight = Math.sin(Math.PI * Math.min(1, a.t / (m.atkDelay - m.jumpDelay))) * 2.5; },
        onEnd: (w, self) => { self.jumpHeight = 0; },
      },
      {
        name: "roar", seconds: m.pulses * m.pulseGap,
        onStart: (w, self) => {
          // 畫面：咆哮的 3 秒內全房都是危險色（持續範圍：不填滿、不閃白；綠色安全影畫在上面）（稽核 B3）
          spawnArea(w, { source: self, visualOnly: true, lasting: true, style: "boss", delay: m.pulses * m.pulseGap, shape: { kind: "circle", x: self.x, y: self.y, r: Math.hypot(w.room.w, w.room.h) } });
          for (let i = 0; i < m.pulses; i++) {
            schedule(w, i * m.pulseGap, (w2) => {
              if (!self.alive) return;
              markHero(w2, self);
              emit(w2, i % 4 === 0 ? "boss.land" : "enemy.land", { x: self.x, y: self.y });
              emit(w2, "enemy.roarPulse", { entityId: self.id, x: self.x, y: self.y }); // 畫面：每一下的震波
              for (const t of w2.entities.slice()) {
                if (!t.alive || t === self || !t.hittable || t.spawning || !(t.type === "hero" || t.type === "enemy") || dist(t.x, t.y, self.x, self.y) > m.radius) continue;
                if (t.type === "hero") {
                  if (w2.tick - (st.lastSafe.get(t.id) ?? -Infinity) <= ticks(m.markerTime)) continue; // 有 SafeZone 標記（離開後 0.15 秒內仍算）
                  dealDamage(w2, { source: self, target: t, base: enemyDamage(self, m.coef, m.stat), type: "magic", tags: { skill: "azurakRoar", unblockable: true }, knockback: { ...m.knockback, dir: angleTo(self.x, self.y, t.x, t.y) } });
                  continue;
                }
                const structure = t.contentId === "enemy.despair_pillar" || t.contentId === "enemy.despair_spawner";
                if (t.contentId !== "enemy.despair_pillar" && protectedNow(w2, self, t)) continue; // 石柱不會受安全影保護
                if (structure) dealDamage(w2, { source: self, target: t, base: t.maxHp / m.pulses, type: "true", tags: { skill: "azurakRoar" } });
                else dealDamage(w2, { source: self, target: t, base: enemyDamage(self, m.coef, m.stat) * (1 + m.monsterAmp), type: "magic", tags: { skill: "azurakRoar" }, knockback: { ...m.knockback, dir: angleTo(self.x, self.y, t.x, t.y) } });
              }
            });
          }
        },
        onTick: (w, self) => markHero(w, self),
      },
      { name: "recover", seconds: m.postDelay, onEnd: (w) => { for (const p of st.pillars) if (p.alive) killEntity(w, p, null); } }, // 清理：殺掉還在的柱
      { name: "recover", seconds: m.post, onEnd: (w, self) => setCooldown(w, self, "roarAtk", m.cooldown) },
    ]);
  },

  /** 環爆投射物：3 圈（半血以下 5 圈），每圈兩段踐踏，第二段放 12 發帶毒的放射彈。 */
  stompProjectile(world, e) {
    const m = e.moves.stompProjectile, h = world.hero;
    setCooldown(world, e, "stompProjectile", m.cooldown);
    e.dir = angleToHero(world, e);
    const p0 = inRoom(world, h.x, h.y, 0.5);
    const rings = m.rings + (e.hp / e.maxHp < m.lowHp ? m.lowHpExtra : 0); // 嚴格小於 0.5 才 +2
    const windup = channelOf(e, m.channel);
    startAction(world, e, "stompProjectile", [
      {
        name: "windup", seconds: windup,
        onEnd: (w, self) => {
          for (let i = 0; i < rings; i++) {
            schedule(w, i * m.ringGap, (w2) => {
              if (!self.alive) return;
              let p = p0;
              if (i > 0) { const a = nextFloat(w2.rng) * Math.PI * 2, r = randRange(w2.rng, m.ringDist[0], m.ringDist[1]); p = inRoom(w2, p0.x + Math.cos(a) * r, p0.y + Math.sin(a) * r, 1); }
              spawnArea(w2, {
                source: self, shape: { kind: "circle", x: p.x, y: p.y, r: m.firstRadius }, delay: m.firstDelay, ...dmgOf(self, m.firstCoef, m.stat), style: "boss", tags: { skill: "azurakRingFirst", unblockable: true }, knockup: m.firstKnockup, knockback: m.firstKnockback, hitstop: 0.03,
                onResolve: (w3) => ringSecond(w3, self, p, m),
              });
            });
          }
        },
      },
      { name: "recover", seconds: m.post },
    ]);
  },
};

/** 環爆第二段：同點預警 1 秒 → 圓 r4.8，接著 12 發（0°、30°…330°）放射彈。 */
function ringSecond(world, e, p, m) {
  if (!e.alive) return;
  emit(world, "boss.land", { x: p.x, y: p.y });
  spawnArea(world, {
    source: e, shape: { kind: "circle", x: p.x, y: p.y, r: m.secondRadius }, delay: m.secondDelay, ...dmgOf(e, m.secondCoef, m.stat), style: "boss", tags: { skill: "azurakRingSecond", unblockable: true }, knockback: m.secondKnockback, hitstop: 0.04,
    onResolve: (w) => {
      emit(w, "bomb.explode", { x: p.x, y: p.y, r: m.secondRadius });
      const step = Math.trunc(360 / m.shots); // 整數除法
      for (let i = 0; i < m.shots; i++) {
        const dir = step * i * DEG;
        spawnProjectile(w, {
          source: e, x: p.x, y: p.y, dir, speed: m.shotSpeed, r: m.shotRadius, maxDist: m.shotRange, passWalls: true, style: "spit",
          damage: enemyDamage(e, m.shotCoef, m.stat), type: "magic", knockback: m.shotKnockback, tags: { skill: "azurakRingShot" },
          onHit: (w2, target) => applyVenom(w2, target, e, m.venom), // 已有同型毒：只重設計時（保留原來源與倍率）
        });
      }
    },
  });
}
