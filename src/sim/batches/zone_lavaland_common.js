// 熔脊（Zone_LavaLand）敵人與首領共用的模擬工具：敵方時鐘延遲（later）、充能式冷卻（charges）、火焰地面範圍（fireGround）、
// 撞牆擊退（wallStun）、直線位移階段（dashPhase）、緩速。
// 呼叫者：zone_lavaland_enemies.js（一般敵人）、zone_lavaland_boss.js（首領赤燼泰坦）。規格見 docs/zones/lavaland.md。
// 注意：這個檔案被 world.js → enemies/index.js → batches 的循環 import 載入，模組頂層不要呼叫任何 import 進來的函式。

import { emit, ticks, schedule, moveEntity } from "../world.js";
import { moveCdTicks } from "../enemies/common.js"; // 難度的敵人技能急速＋小頭目的技能急速（普攻除外）
import { circleHitsCircle, clamp } from "../geometry.js";
import { spawnArea } from "../areas.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { hitHeroes } from "../heroes.js";

export const DEG = Math.PI / 180;
export const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
export const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/**
 * 依「敵方時鐘」延遲 seconds 秒執行 fn（預警圈也用敵方時鐘，兩者才會對得上）。
 * 每 tick 用 world.schedule 輪詢一次，重播一致。
 */
export function later(world, seconds, fn) {
  const at = world.enemyClock + (seconds > 0 ? ticks(seconds) : 0);
  const poll = (w) => { if (w.enemyClock >= at) fn(w); else schedule(w, 0, poll); };
  if (seconds <= 0) { fn(world); return; }
  schedule(world, 0, poll);
}

// ---------------------------------------------------------------- 充能式冷卻（規格 TriggerConfig）

/**
 * 規格的技能槽：maxCharges 充能、每 cooldown 秒補一格、兩次施放至少隔 minDelay 秒；
 * startCharges = 0 → 開場就在冷卻（規格 AbilityTrigger：currentCharges < max 時從完整冷卻開始）。
 * lockCooldownUntilKilled → 施放後冷卻凍結，直到 unlock()（招式實例結束）才開始算。
 */
function slot(world, e, key, cfg) {
  e.ai.slots = e.ai.slots ?? {};
  let s = e.ai.slots[key];
  if (!s) {
    const max = cfg.charges ?? 1;
    const start = cfg.startCharges === undefined || cfg.startCharges < 0 ? max : clamp(cfg.startCharges, 0, max);
    s = e.ai.slots[key] = { n: start, next: start < max ? world.enemyClock + moveCdTicks(e, key, cfg.cooldown) : Infinity, minUntil: 0, locked: false };
  }
  const max = cfg.charges ?? 1;
  while (!s.locked && s.n < max && world.enemyClock >= s.next) {
    s.n++;
    s.next = s.n < max ? s.next + moveCdTicks(e, key, cfg.cooldown) : Infinity;
  }
  return s;
}

export const charges = {
  ready(world, e, key, cfg) {
    if (!Number.isFinite(cfg.cooldown) && e.ai.slots?.[key]?.used) return false; // 冷卻＝無窮：只能用一次（燎痕追跡者自爆）
    const s = slot(world, e, key, cfg);
    return s.n > 0 && !s.locked && world.enemyClock >= s.minUntil;
  },
  use(world, e, key, cfg) {
    const s = slot(world, e, key, cfg);
    const max = cfg.charges ?? 1;
    if (s.n >= max && Number.isFinite(cfg.cooldown)) s.next = world.enemyClock + moveCdTicks(e, key, cfg.cooldown);
    s.n = Math.max(0, s.n - 1);
    s.used = true;
    s.minUntil = world.enemyClock + (cfg.minDelay ? ticks(cfg.minDelay) : 0);
    if (cfg.lockCooldown) { s.locked = true; s.next = Infinity; }
  },
  /** 招式實例結束：解除冷卻鎖，從現在開始完整冷卻。 */
  unlock(world, e, key, cfg) {
    const s = slot(world, e, key, cfg);
    if (!s.locked) return;
    s.locked = false;
    s.next = world.enemyClock + moveCdTicks(e, key, cfg.cooldown);
  },
};

// ---------------------------------------------------------------- 傷害與狀態

/** 敵人傷害：係數 × AD／AP（stat）；element "fire" 或 null（規格 applyElemental=0 → 無元素）。 */
export const dmgOf = (e, coef, stat = "ap") => coef * (stat === "ad" ? e.ad : e.ap);

/** 緩速（規格 Slow 強度 30 → 0.3）。 */
export const slowHero = (world, target, amount, duration, source = null) => applyStatus(world, target, "slow", { duration, amount, source });

/** 自身發呆（規格 Daze：不能行動也不移動）：用 ai.dazedUntil 表示，AI 檢查。 */
export const daze = (world, e, seconds) => { e.ai.dazedUntil = Math.max(e.ai.dazedUntil ?? 0, world.enemyClock + ticks(seconds)); };
export const dazed = (world, e) => world.enemyClock < (e.ai.dazedUntil ?? 0);

/** 規格「特殊技能機率倍率」（難度 specialSkill：簡單 0.1、普通 0.25、困難 0.5、夢魘 1）。測試的 scale 沒給時當普通。 */
export const specialMult = (world) => world.encounter?.scale?.specialSkill ?? 0.25;

/**
 * 撞牆擊退（規格 Ai_Mon_LavaLand_BossInfernus_WallStunKnockback）：
 *   距離＝knockbackMaxDist × max(0.25, 特殊技能機率倍率) × distMul ＋ addDist；速度＝knockbackSpeed × speedMul。
 *   撞到邊界（牆、障礙）就停在那裡，再受 wallStunDmg × dmgMul 與暈眩 wallStunDuration；沒撞到就只是擊退。
 * 控場免疫（不可阻擋）的目標不受影響。
 * 注意：命中時英雄剛拿到 0.3 秒受擊無敵，撞牆傷害會被吞掉——撞牆時若不是迴避中的無敵就先清掉受擊無敵（本作處理）。
 */
export function wallStun(world, source, target, dir, ws, { distMul = 1, speedMul = 1, dmgMul = 1, addDist = 0 } = {}) {
  if (!target?.alive || target.unstoppable) return;
  const distance = ws.maxDist * Math.max(0.25, specialMult(world)) * distMul + addDist;
  if (distance <= 0.01) return;
  const wallDmg = dmgOf(source, ws.wallCoef * dmgMul, ws.wallStat ?? "ap");
  target.knock = {
    dir, remaining: distance, speed: ws.speed * speedMul,
    onWall: (w) => {
      if (target.knock) target.knock.remaining = 0; // 停在撞到的位置
      if (!target.alive) return;
      if (target.type === "hero" && !target.dodgeInvuln) target.invulnUntil = Math.min(target.invulnUntil, w.tick);
      emit(w, "boss.land", { x: target.x, y: target.y, entityId: target.id, wallStun: true }); // 撞牆的衝擊（借用首領落地特效）
      const r = dealDamage(w, { source, target, base: wallDmg, type: "magic", tags: { skill: "infernusWallStun" }, hitstop: 0.08 });
      if (r) applyStatus(w, target, "stun", { duration: ws.stunTime, source });
    },
  };
}

// ---------------------------------------------------------------- 火焰地面範圍（規格 LAVA_GROUND_EFFECTS.md）

/**
 * 火焰地面（裂焰行者爆炸殘留、赤爐重拳落彈殘留、首領火柱）：存在 seconds 秒，每 interval 秒（共同時鐘）對範圍內的英雄
 * 結算一次 DoT 火焰傷害＋緩速。建立後第一跳在 interval 秒後（規格：建立時把最近傷害時間設為現在）。
 * 不隨施放者死亡消失（source 只用來算傷害的出手者）。畫面：地面上一圈橘色危險區（預警圈樣式，visualOnly）。
 * 假設：本作沒有可走的熔岩地形，規格「落在熔岩上就銷毀」與「貼地高度校正」不適用。
 */
export function fireGround(world, source, { x, y, r, seconds, interval, damage, slow = null, skill = "lavaGround", proc = 1, style = "heavy" }) {
  spawnArea(world, { source: null, team: "enemy", visualOnly: true, style, delay: seconds, shape: { kind: "circle", x, y, r } });
  world.hazards = (world.hazards ?? []).filter((z) => z.until > world.tick);
  world.hazards.push({ x, y, r, until: world.tick + ticks(seconds) });
  emit(world, "lava.ground", { x, y, r, seconds, skill });
  const n = Math.max(0, Math.ceil(seconds / interval - 1e-6) - 1); // 嚴格小於存在時間的跳數（3.6 秒／0.5 → 7 跳）
  for (let i = 1; i <= n; i++) {
    later(world, i * interval, (w) => {
      for (const h of hitHeroes(w)) { // 站在火焰地面上的每一位英雄
        if (!h.alive || !circleHitsCircle(x, y, r, h.x, h.y, h.r)) continue;
        const src = source?.alive ? source : null;
        const res = dealDamage(w, { source: src, target: h, base: damage, type: "magic", element: "fire", proc, tags: { skill, dot: true }, origin: { x, y }, quiet: true });
        if (res && slow) slowHero(w, h, slow.amount, slow.duration, src);
      }
    });
  }
}

// ---------------------------------------------------------------- 位移

/** 直線位移階段（衝刺、後撤、撲擊）。phasing：穿過角色。ease 預設 easeOutQuad。 */
export function dashPhase(name, seconds, dir, distance, { ease = easeOutQuad, phasing = false, onStart, onTick, onEnd } = {}) {
  return {
    name, seconds,
    onStart: (w, self, a) => { a.data.prev = 0; if (phasing) self.phasing = true; emit(w, "enemy.dash", { entityId: self.id, dir }); onStart?.(w, self, a); },
    onTick: (w, self, a, dt) => {
      const k = ease(Math.min(1, a.t / seconds));
      const step = (k - a.data.prev) * distance;
      a.data.prev = k;
      moveEntity(w, self, Math.cos(dir) * step, Math.sin(dir) * step);
      onTick?.(w, self, a, dt);
    },
    onEnd: (w, self, a) => { if (phasing) self.phasing = false; onEnd?.(w, self, a); },
  };
}

/** 單位圓內均勻取樣（規格 insideUnitCircle）。 */
export function insideCircle(rng, nextFloat, radius) {
  const a = nextFloat(rng) * Math.PI * 2, rr = Math.sqrt(nextFloat(rng)) * radius;
  return { x: Math.cos(a) * rr, y: Math.sin(a) * rr };
}
