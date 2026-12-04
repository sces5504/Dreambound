// 批次 memories_rare_b：獨特記憶的處理器（規格 St_U_*：BeamOfBalance、BigChomp、Burrow、HerWorld、Hysteria、ShoutOfOblivion、WorldCracker）。
// 資料在 src/content/batches/memories_rare_b.js；由 src/sim/batches/memories_rare_b.js 匯出給 SKILL_HANDLERS。
// 使用者規則優先：規格的自身緩速、施放中不能移動，本作都改為照常移動（各處標「本作設計」）。

import { ticks, schedule, moveEntity, enemiesOf, DT } from "../world.js";
import { lockCooldown } from "./memories_common_rare_a_kit.js";
import { angleTo, dist, clamp, turnToward } from "../geometry.js";
import { applyStatus } from "../statuses.js";
import { heal, addShield } from "../combat.js";
import { aimAngle, currentAttackSpeed, consumePress } from "../hero.js";
import { SKILL_HANDLERS } from "../skills/index.js";
import { addBuff } from "../essences.js";
import { startCooldown, castComplete, skillDamage, specDamage, cutCooldown } from "../skills/skill_common.js";
import { ready, cast, stepCast, dashAction, stepDash, strike, emitFx, victimsIn, holdUnstoppable, releaseUnstoppable } from "../skills/skill_kit.js";
import { curHero, byLevel, circle, aimPoint, invuln, chainFatal, polyArea, wallDistance, setBuffOwner, isBuffOwner } from "./memories_rare_b_kit.js";

/** 規格 beamVisit：逐實體 nextHit／lastSeen。首次看見（或離開超過 interval 後重入）立即命中；連續看見時 now>=next 才命中、next+=interval；now 必須 < end。 */
export function beamVisit(record, now, interval, end) {
  if (record && now - record.lastSeen <= interval) {
    const hit = now >= record.next && now < end;
    return { hit, record: { lastSeen: now, next: record.next + (hit ? interval : 0) } };
  }
  return now < end ? { hit: true, record: { lastSeen: now, next: now + interval } } : { hit: false, record };
}

/** Unity Vector2.SmoothDamp（光柱追向期望點）：回傳新位置，vel 原地更新。 */
export function smoothDamp(cx, cy, tx, ty, vel, smoothTime, maxSpeed, dt) {
  const omega = 2 / smoothTime, x = omega * dt, exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  let chx = cx - tx, chy = cy - ty;
  const maxChange = maxSpeed * smoothTime, len = Math.hypot(chx, chy);
  if (len > maxChange) { chx = (chx / len) * maxChange; chy = (chy / len) * maxChange; }
  const gx = cx - chx, gy = cy - chy;
  const tmx = (vel.x + omega * chx) * dt, tmy = (vel.y + omega * chy) * dt;
  vel.x = (vel.x - omega * tmx) * exp; vel.y = (vel.y - omega * tmy) * exp;
  let ox = gx + (chx + tmx) * exp, oy = gy + (chy + tmy) * exp;
  if ((tx - cx) * (ox - tx) + (ty - cy) * (oy - ty) > 0) { ox = tx; oy = ty; vel.x = 0; vel.y = 0; } // 不衝過頭
  return { x: ox, y: oy };
}

/** 衡光（St_U_BeamOfBalance）：讀條 0.65 秒後 6 秒無敵（不能攻擊、施放），操控落點光柱（半徑 3）：光柱以 SmoothDamp（0.5 秒、最高 15 格／秒）追向游標（夾在角色 15 格內）。
 *  每 >0.05 秒檢查一次，逐實體每 0.25 秒一擊：敵人 4.6 AP×0.25（proc 0.25），自己站在光柱內每擊回復 2 AP×0.25（成長 0.75）。冷卻鎖到結束。
 *  本作設計：升空期間仍可移動（使用者規則；規格不能移動、結束自身恍惚 0.4 秒不做）。 */
export const beamOfBalance = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = aimPoint(hero, p.range);
    hero.dir = aimAngle(hero);
    lockCooldown(world, skill, p.channel + p.duration); // 規格 lockCooldownUntilKilled
    cast(world, hero, skill, slot, p.channel, "beamOfBalance", (w) => {
      invuln(w, hero, p.duration + 0.1);
      hero.action = { kind: "beam", slot, t: 0, duration: ticks(p.duration), allowMove: true, bx: pt.x, by: pt.y, vel: { x: 0, y: 0 }, nextCheck: 0, seen: {} };
      emitFx(w, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
      castComplete(w, hero, skill);
    });
  },
  step(world, hero, skill) {
    const p = skill.params, a = hero.action;
    if (a.kind !== "beam") { stepCast(world, hero); return; }
    a.t++;
    const goal = aimPoint(hero, p.range);
    const np = smoothDamp(a.bx, a.by, goal.x, goal.y, a.vel, p.smoothTime, p.beamSpeed, DT);
    a.bx = np.x; a.by = np.y;
    hero.dir = angleTo(hero.x, hero.y, a.bx, a.by);
    if (a.t >= a.nextCheck) {
      a.nextCheck = a.t + Math.floor(p.checkInterval * 60) + 1; // 規格：嚴格大於 0.05 秒
      const now = a.t / 60, end = a.duration / 60, shape = circle(a.bx, a.by, p.radius);
      emitFx(world, skill, "zone", { x: a.bx, y: a.by, shape });
      const due = [];
      for (const t of victimsIn(world, hero, shape)) {
        const r = beamVisit(a.seen[t.id], now, p.hitInterval, end);
        a.seen[t.id] = r.record;
        if (r.hit) due.push(t);
      }
      if (due.length) strike(world, hero, skill, shape, { ...p.dmg.beam, ap: p.dmg.beam.ap * p.hitInterval }, { filter: (e) => due.includes(e), dir: Math.PI / 2, fx: { quiet: true } });
      if (dist(hero.x, hero.y, a.bx, a.by) <= p.radius + hero.r) {
        const r = beamVisit(a.seen.hero, now, p.hitInterval, end);
        a.seen.hero = r.record;
        if (r.hit) heal(world, hero, specDamage(hero, skill, p.heal) * p.hitInterval, "beamOfBalance");
      }
    }
    if (a.t >= a.duration) { hero.action = null; emitFx(world, skill, "end", { x: hero.x, y: hero.y }); startCooldown(world, skill, p.cooldown); }
  },
};

/** 規格 countsForMaw：受害者沒有傷害免疫、有效、活著、沒倒下才算數（派傷之前判定）。 */
export const countsForMaw = (t, world) => !!t && t.alive && !(t.invulnUntil > world.tick) && !t.spawning && t.hittable !== false;
/** 規格收益：w＝一般命中數＋首領數×(1+2.5)；治療 0.25 AD×w、護盾 0.3 AD×w、冷卻 −w 秒（w ≤ 0.0001 什麼都沒有）。 */
export const mawWeight = (normal, bosses, bossMult) => normal + bosses * (1 + bossMult);

/** 巨噬（St_U_BigChomp）：讀條 0.5 秒後 0.05 秒咬向前方十一點前半圓（半徑 4）：3.7 AD 物理；也咬到自己的召喚物（傷害減免 80%，只減一次）。
 *  整次咬完只結算一次收益：權重 w（首領 3.5）× 回復 0.25 AD、護盾 0.3 AD（3 秒）、冷卻 −w 秒。 */
export const bigChomp = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "bigChomp", (w) => {
      schedule(w, p.hitDelay, (w2) => {
        const h = curHero(w2, hero);
        if (!h.alive) return; // 規格：施放者死亡取消
        const area = polyArea(h.x, h.y, h.dir, p.poly);
        let normal = 0, bosses = 0;
        const count = (t) => { if (countsForMaw(t, w2)) { if (t.boss) bosses++; else normal++; } };
        strike(w2, h, skill, area.shape, p.dmg.bite, {
          filter: (t) => { if (!area.filter(t)) return false; count(t); return true; }, // 計數在派傷之前
          fx: { shape: { kind: "arc", x: h.x, y: h.y, r: p.radius, dir: h.dir, halfArc: (p.arcDeg * Math.PI) / 360 } },
          each: () => ({ hitstop: 0.07 }),
        });
        // 規格 hittable 14：友方（自己的召喚物）也會被咬，ApplyReduction 0.8（剩 20%），一樣算命中數
        for (const ally of w2.entities.filter((e) => e.type === "summon" && e.team === h.team && e.alive && area.filter(e))) {
          count(ally);
          skillDamage(w2, h, skill, ally, { ...p.dmg.bite, amp: -p.allyReduction, chain: true, tags: { friendly: true } }); // 友傷不觸發命中類效果（本作假設）
        }
        const wgt = mawWeight(normal, bosses, p.bossMult);
        if (wgt > 0.0001) {
          heal(w2, h, specDamage(h, skill, p.heal) * wgt, "bigChomp");
          addShield(w2, h, specDamage(h, skill, p.shield) * wgt, p.shieldTime);
          cutCooldown(w2, h.skills[skill.slot]?.id === skill.id ? h.skills[skill.slot] : skill, wgt * p.cdPerHit);
          emitFx(w2, skill, "buff", { x: h.x, y: h.y });
        }
      });
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

/** 遁土（St_U_Burrow）：鑽入地下 2.5 秒：無敵、可穿過敵人、速度 +(25+5L)%，不能施放其他記憶；再按提早鑽出。
 *  鑽出時把 4 格內敵人擊飛、暈眩 1 秒並造成 5.5 AP。 */
export const burrow = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "burrow", (w) => {
      invuln(w, hero, p.duration + 0.05);
      hero.phasing = true;
      hero.hidden = true;
      addBuff(w, hero, "moveSpeed", byLevel(skill, p.speedBase, p.speedPerLevel) / 100, p.duration, { key: "burrow" });
      hero.action = { kind: "burrow", slot, t: 0, duration: ticks(p.duration), allowMove: true };
      skill.state.recastUntil = w.tick + ticks(p.duration);
      emitFx(w, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
      castComplete(w, hero, skill);
    });
  },
  step(world, hero, skill) {
    const a = hero.action;
    if (a.kind !== "burrow") { stepCast(world, hero); return; }
    a.t++;
    if (a.t % 20 === 0) emitFx(world, skill, "zone", { x: hero.x, y: hero.y }); // 地面隆起的痕跡
    if (a.t >= a.duration) emerge(world, hero, skill);
  },
  recast(world, hero, skill) {
    if (hero.action?.kind === "burrow" && hero.action.slot === skill.slot) emerge(world, hero, skill);
  },
};

function emerge(world, hero, skill) {
  const p = skill.params;
  hero.action = null;
  hero.hidden = false;
  hero.phasing = false;
  hero.invulnUntil = Math.min(hero.invulnUntil, world.tick + ticks(0.1));
  hero.buffs = hero.buffs.filter((b) => b.key !== "burrow");
  skill.state.recastUntil = 0;
  strike(world, hero, skill, circle(hero.x, hero.y, p.radius), p.dmg.emerge, {
    each: () => ({ knockup: p.knockup, hitstop: 0.06 }),
    onHit: (t) => applyStatus(world, t, "stun", { duration: p.stun, source: hero }),
  });
}

/** 規格 attractStrengthByDist：兩個關鍵影格的 Hermite 曲線（時間 t0、值 v0、斜率 m0、時間 t1、值 v1、斜率 m1），t 夾在 [0,1]。 */
export function attractStrength(curve, t) {
  const [t0, v0, m0, t1, v1, m1] = curve;
  if (t <= t0) return v0;
  if (t >= t1) return v1;
  const dt = t1 - t0, u = (t - t0) / dt, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * dt * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * dt * m1;
}

/** 淵核（St_U_HerWorld）：讀條 0.7 秒後化為黑洞 7 秒：護甲 +(100+20L)、不可阻擋、不會死（生命留 1）、不能施放其他記憶；
 *  所有敵人（不限距離）以 attractStrengthByDist((距離−5)/15) 格／秒拉向自己（近約 6.5、遠約 12）；每 >0.25 秒 2.5 格內 1.25 AP 光；
 *  結束時 0.05 秒後在角色位置半徑 4.5 爆炸 12 AP 光並暈眩 2.5 秒（不擊退）。冷卻鎖到結束。本作設計：黑洞期間照常移動（規格 −30% 速度、結束自身恍惚與緩速不做）。 */
export const herWorld = {
  init(world, hero, skill) {
    chainFatal(hero, (w, h) => h.action?.kind === "blackhole" && h.action.slot === skill.slot);
  },
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params, st = skill.state;
    lockCooldown(world, skill, p.channel + p.duration); // 規格 lockCooldownUntilKilled
    cast(world, hero, skill, slot, p.channel, "herWorld", (w) => {
      st.armor = byLevel(skill, p.armorBase, p.armorPerLevel);
      setBuffOwner(st, hero);
      hero.armor += st.armor;
      holdUnstoppable(hero, skill.def.id);
      hero.action = { kind: "blackhole", slot, t: 0, duration: ticks(p.duration), allowMove: true, nextTick: ticks(p.tickInterval) + 1 };
      emitFx(w, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
      castComplete(w, hero, skill);
    });
  },
  step(world, hero, skill) {
    const p = skill.params, a = hero.action;
    if (a.kind !== "blackhole") { stepCast(world, hero); return; }
    a.t++;
    for (const e of enemiesOf(world, hero.team)) { // 規格：跳過位移中與控制免疫者；20 只是曲線正規化上界，不是搜尋半徑
      if (e.unstoppable || e.knock || e.type !== "enemy") continue;
      const d = dist(hero.x, hero.y, e.x, e.y);
      if (d < hero.r + e.r + 0.2) continue;
      const k = clamp((d - p.pullNear) / (p.pullFar - p.pullNear), 0, 1);
      const s = Math.min(d - hero.r - e.r, attractStrength(p.pullCurve, k) * DT);
      moveEntity(world, e, ((hero.x - e.x) / d) * s, ((hero.y - e.y) / d) * s);
    }
    if (a.t >= a.nextTick) {
      a.nextTick = a.t + ticks(p.tickInterval) + 1; // 規格：嚴格 now−lastTick > 0.25
      for (const t of victimsIn(world, hero, circle(hero.x, hero.y, p.touchRadius))) skillDamage(world, hero, skill, t, { ...p.dmg.touch, origin: { x: hero.x, y: hero.y }, tags: { dot: true } });
    }
    if (a.t >= a.duration) {
      const st = skill.state;
      hero.action = null;
      releaseUnstoppable(world, hero, skill.def.id);
      if (isBuffOwner(st, hero) && st.armor) { hero.armor -= st.armor; st.armor = 0; }
      startCooldown(world, skill, p.cooldown);
      const bx = hero.x, by = hero.y;
      schedule(world, p.blastDelay, (w) => {
        const h = curHero(w, hero);
        if (!h.alive) return; // 規格：子實例的施放者死亡取消
        strike(w, h, skill, circle(bx, by, p.blastRadius), p.dmg.blast, {
          each: () => ({ hitstop: 0.1 }),
          onHit: (t) => applyStatus(w, t, "stun", { duration: p.stun, source: h }),
        });
      });
    }
  },
};

/** 規格 clawCadence：出爪間隔 0.55 / max(攻速, 1)。 */
export const clawCadence = (interval, attackSpeed) => interval / Math.max(attackSpeed, 1);

/** 狂爪（St_U_Hysteria）：讀條 0.5 秒後狂暴 6 秒（不可阻擋；Q/W/E/R 與普攻都鎖住，但仍能用移動槽）：距上次出爪嚴格大於 0.55/攻速 秒才出一爪（第一爪也要等），
 *  左右交替（首爪右）朝游標短衝 1.6 格並以六點多邊形爪擊 1 AD 魔法暗；每爪第一個派傷目標帶攻擊效果；每個 OnHit 回復 0.125 AD（成長 0.35），生命 < 40% 時 +150% 並暴擊。
 *  冷卻鎖到狂暴結束。本作設計：規格自身 −50% 速度與自動朝游標移動不做（使用者規則）。 */
export const hysteria = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    lockCooldown(world, skill, p.channel + p.duration); // 規格 lockCooldownUntilKilled
    cast(world, hero, skill, slot, p.channel, "hysteria", (w) => {
      const gap = () => Math.floor(clawCadence(p.clawInterval, currentAttackSpeed(w, hero)) * 60) + 1;
      skill.state.frenzy = { kind: "hysteria", slot, t: 0, endTick: w.tick + ticks(p.duration), allowMove: true, nextClaw: gap(), right: false, dash: null };
      hero.action = skill.state.frenzy;
      holdUnstoppable(hero, skill.def.id);
      emitFx(w, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
      castComplete(w, hero, skill);
    });
  },
  tick(world, hero, skill) { // 用完移動槽（迴避）後回到狂暴
    const f = skill.state.frenzy;
    if (!f) return;
    if (world.tick >= f.endTick) { if (hero.action === f || !hero.action) endFrenzy(world, hero, skill); return; }
    if (!hero.action) hero.action = f;
  },
  step(world, hero, skill) {
    const p = skill.params, a = hero.action;
    if (a.kind !== "hysteria") { stepCast(world, hero); return; }
    a.t++;
    // 規格：全能力施放鎖但解鎖移動技能 → 按迴避就先放移動槽，結束後由 tick 接回狂暴（位移中不出爪）
    const move = hero.skills.movement, mh = move && SKILL_HANDLERS[move.def.behavior];
    if (mh && !hero.statuses.stun && world.tick - hero.buffer.dodge <= 12 && mh.canUse(world, hero, move)) {
      consumePress(world, hero, "dodge");
      a.dash = null;
      hero.action = null;
      mh.use(world, hero, move, "movement");
      return;
    }
    if (a.dash) { moveEntity(world, hero, a.dash.dx, a.dash.dy); if (--a.dash.left <= 0) a.dash = null; }
    if (a.t >= a.nextClaw && !a.dash) {
      a.nextClaw = a.t + Math.floor(clawCadence(p.clawInterval, currentAttackSpeed(world, hero)) * 60) + 1; // 規格：嚴格大於，不用 while 追補
      a.right = !a.right; // 初旗標 false、出爪前翻轉 → 第一爪是右爪
      const dir = (hero.dir = aimAngle(hero)), n = ticks(p.dashTime), stage = a.right ? 1 : 0;
      a.dash = { dx: (Math.cos(dir) * p.dashDistance) / n, dy: (Math.sin(dir) * p.dashDistance) / n, left: n };
      schedule(world, p.hitDelay, (w) => {
        const h = curHero(w, hero);
        if (!h.alive) return;
        const area = polyArea(h.x, h.y, dir, p.poly);
        let first = true;
        strike(w, h, skill, area.shape, p.dmg.claw, {
          filter: area.filter, fx: { stage, shape: { kind: "arc", x: h.x, y: h.y, r: p.radius, dir, halfArc: (p.arcDeg * Math.PI) / 360 } },
          each: (t) => {
            const effect = first ? p.dmg.claw.attackEffect : 0; // 規格：只有第一個實際派傷目標帶攻擊效果
            first = false;
            const near = dist(h.x, h.y, t.x, t.y) < p.closeDist;
            return { attackEffect: effect, knockback: { dist: p.knockback * (near ? p.closeMult : 1), dir, time: 0.25 }, hitstop: 0.03 };
          },
          onHit: (t, r) => {
            if (!r) return;
            const low = h.hp / h.maxHp < p.healThreshold; // 每筆重查
            heal(w, h, specDamage(h, skill, p.heal) * (low ? 1 + p.healAmp : 1), "hysteria");
          },
        });
      });
    }
    if (world.tick >= a.endTick) endFrenzy(world, hero, skill);
  },
};
function endFrenzy(world, hero, skill) {
  if (hero.action === skill.state.frenzy) hero.action = null;
  skill.state.frenzy = null;
  releaseUnstoppable(world, hero, skill.def.id);
  emitFx(world, skill, "end", { x: hero.x, y: hero.y });
  startCooldown(world, skill, skill.params.cooldown);
}

/** 規格 threatAmp：0.25 × Clamp(狩獵等級, 0, 5)。 */
export const threatAmp = (level, perLevel, max = 5) => Math.min(max, Math.max(0, level ?? 0)) * perLevel;

/** 忘咆（St_U_ShoutOfOblivion）：讀條 1 秒（期間無敵，完成後再留 1 秒）後向後退 4 格，0.05 秒後以九點多邊形（前 20、左右 10）
 *  派 13 AD 魔法暗並暈眩 3 秒；擊退 2.5 格（8 格內 ×2）。每一級獵殺威脅 +25%（最多 5 級）並暴擊。 */
export const shoutOfOblivion = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    invuln(world, hero, p.channel + p.afterInvuln);
    cast(world, hero, skill, slot, p.channel, "shoutOfOblivion", (w) => {
      const dir = hero.dir, ox = hero.x, oy = hero.y, amp = threatAmp(w.huntLevel, p.ampPerThreat, p.maxThreat);
      dashAction(w, hero, skill, slot, dir + Math.PI, p.recoil, p.recoilTime, {});
      hero.dir = dir;
      schedule(w, p.hitDelay, (w2) => {
        const h = curHero(w2, hero);
        if (!h.alive) return;
        const area = polyArea(ox, oy, dir, p.poly);
        strike(w2, h, skill, area.shape, p.dmg.shout, {
          filter: area.filter, fx: { shape: { kind: "arc", x: ox, y: oy, r: p.radius, dir, halfArc: (p.arcDeg * Math.PI) / 360 } },
          each: (t) => ({
            origin: { x: h.x, y: h.y }, // 規格：來源位置取派傷時角色位置
            knockback: { dist: p.knockback * (dist(h.x, h.y, t.x, t.y) < p.closeDist ? p.closeMult : 1), dir: angleTo(h.x, h.y, t.x, t.y), time: p.knockTime },
            hitstop: 0.08, ...(amp > 0.001 ? { amp, critFlag: true } : {}),
          }),
          onHit: (t) => applyStatus(w2, t, "stun", { duration: p.stun, source: h }),
        });
      });
      castComplete(w, hero, skill);
    });
  },
  step(world, hero) {
    if (hero.action?.kind === "dash") stepDash(world, hero);
    else stepCast(world, hero);
  },
};

/** 裂界光（St_U_WorldCracker）：讀條 0.6 秒後持續放出光束（0.5 秒後再按停止；沒有固定時長，內部上限 3600 秒），光束以每秒 60° 轉向游標。
 *  每 0.05 秒檢查：長度＝到牆距離＋2（沒牆 100），半徑 0.8；每個目標各自至少隔 0.2 秒受 1.15 AP 光（proc 0.5）。冷卻鎖到光束結束。
 *  本作設計：規格放光束時不能移動，本作照常移動（使用者規則）。 */
export const worldCracker = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    lockCooldown(world, skill, p.channel + 1); // 規格 lockCooldownUntilKilled：光束結束時 startCooldown
    cast(world, hero, skill, slot, p.channel, "worldCracker", (w) => {
      hero.action = { kind: "charge", beam: true, slot, t: 0, allowMove: true, max: ticks(p.maxTime), botRelease: ticks(p.botTime), open: ticks(p.uncancellable), angle: hero.dir, nextCheck: 0, lastHit: {} };
      skill.state.recastUntil = w.tick + ticks(p.maxTime);
      emitFx(w, skill, "buff", { x: hero.x, y: hero.y, dir: hero.dir, seconds: p.botTime });
      castComplete(w, hero, skill); // 讀條 0.6 秒結束＝施放完成（建立光束實例），在光束傷害之前（規格 OnCastComplete；B3）
    });
  },
  step(world, hero, skill) {
    const p = skill.params, a = hero.action;
    if (!a.beam) { stepCast(world, hero); return; }
    a.t++;
    a.angle = turnToward(a.angle, aimAngle(hero), ((p.angleSpeed * Math.PI) / 180) * DT);
    hero.dir = a.angle;
    if (a.t >= a.nextCheck) {
      a.nextCheck = a.t + ticks(p.checkInterval);
      const sx = hero.x + Math.cos(a.angle) * p.front, sy = hero.y + Math.sin(a.angle) * p.front;
      const wall = wallDistance(world, sx, sy, a.angle, p.maxDistance);
      const len = wall < p.maxDistance ? wall + p.wallExtra : p.maxDistance; // 規格：命中距離＋2，否則 100
      const shape = { kind: "rect", x: sx, y: sy, dir: a.angle, offset: len / 2, length: len, width: p.width };
      const gap = ticks(p.damageInterval);
      const due = (t) => dist(hero.x, hero.y, t.x, t.y) <= len + p.front && !(world.tick - (a.lastHit[t.id] ?? -Infinity) < gap); // 等於間隔可以命中
      strike(world, hero, skill, shape, p.dmg.beam, { filter: due, each: (t) => { a.lastHit[t.id] = world.tick; return { origin: { x: hero.x, y: hero.y } }; }, fx: { length: len } });
    }
    if (a.t >= a.max) endBeam(world, hero, skill);
  },
  // 再按要等多久（只給 HUD 看，src/ui/hud.js；回傳 { at：可以再按的 tick, total：這段等待的總 tick }）
  recastWait: (world, hero, skill) => { const a = hero.action; return a?.beam && a.slot === skill.slot ? { at: world.tick + Math.max(0, a.open - a.t), total: a.open } : null; },
  recast(world, hero, skill) {
    const a = hero.action;
    if (a?.beam && a.slot === skill.slot && a.t >= a.open) endBeam(world, hero, skill);
  },
};

function endBeam(world, hero, skill) {
  hero.action = null;
  skill.state.recastUntil = 0;
  emitFx(world, skill, "end", { x: hero.x, y: hero.y });
  startCooldown(world, skill, skill.params.cooldown);
}

