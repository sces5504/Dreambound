// 史詩記憶處理器（上半）：規格 St_E_AntiGravity … St_E_LizardlyBlessing（skill.0035–0045）。
// 由 src/sim/batches/memories_epic_legendary.js 匯入合併；資料在 src/content/batches/memories_epic_legendary.js。
// 行為依規格包 behavior/csharp 的 Ai_E_*／Se_E_*；單人遊戲：「友方」效果套在英雄身上。標「本作設計」者為規格沒有或為單人／使用者規則調整。
// 使用者規則：普攻與招式不影響移動 → 非位移類一律 allowMove。

import { emit, ticks, enemiesOf, schedule, moveEntity } from "../world.js";
import { angleTo, dist, clamp, lerp } from "../geometry.js";
import { nextFloat } from "../rng.js";
import { applyStatus } from "../statuses.js";
import { dealDamage, heal, killEntity } from "../combat.js";
import { startCooldown, castComplete, skillDamage, cutCooldownRatio, growth, specDamage, skillReady } from "../skills/skill_common.js";
import { startUltimateCharge } from "../ultimate_charge.js";
import { victimsIn, ready, cast, stepCast, dashAction, stepDash, emitFx, strike, skillProjectile } from "../skills/skill_kit.js";

// ---------------------------------------------------------------- 共用小工具（本批次）
// 注意循環 import：不要 import ../hero.js 或 ../essences.js（批次檔在它們之前載入），需要的小工具在這裡各寫一份。
/** 同 hero.js aimAngle：英雄朝游標的角度。 */
export const aimAngle = (hero) => angleTo(hero.x, hero.y, hero.input.ax, hero.input.ay);
/** 同 essences.js addBuff：角色暫時加成（移速、攻速），由 hero.js 讀取 hero.buffs。 */
export function addBuff(world, hero, stat, amount, seconds, { decay = false, key = null } = {}) {
  if (key) hero.buffs = hero.buffs.filter((b) => b.key !== key);
  hero.buffs.push({ stat, amount, start: world.tick, until: world.tick + ticks(seconds), decay, key });
}
/** 同 hero.js currentAttackSpeed 的主要部分（基礎＋暫時加成＋急速；寒冷 −15%）。 */
export function attackSpeedNow(world, hero) {
  let s = hero.stats.attackSpeed + (hero.attackHaste ?? 0);
  for (const b of hero.buffs) if (b.stat === "attackSpeed" && b.until > world.tick) s += b.decay ? b.amount * ((b.until - world.tick) / Math.max(1, b.until - b.start)) : b.amount;
  if (hero.statuses.el_cold) s *= 1 - 0.25 * 0.6;
  return s;
}
export const ACTIVE = ["q", "w", "e", "r"];
export const lvl = (skill) => skill.level ?? 1;
/** 規格 ScalingValue 的 base + lvlFactor×等級（同 backstep 的 speedBase + speedPerLevel·level）。 */
export const byLevel = (skill, base, per) => base + per * lvl(skill);
/** 指定地點技能：游標方向、最遠 range 格。 */
export function targetPoint(hero, range) {
  const dir = aimAngle(hero);
  const d = Math.min(range, dist(hero.x, hero.y, hero.input.ax, hero.input.ay));
  return { x: hero.x + Math.cos(dir) * d, y: hero.y + Math.sin(dir) * d, dir, d };
}
/** 指定目標技能：離游標最近、且在英雄 range 格內的敵人。 */
export function targetEnemy(world, hero, range) {
  let best = null, bd = Infinity;
  for (const e of enemiesOf(world, hero.team)) {
    if (dist(hero.x, hero.y, e.x, e.y) > range + e.r) continue;
    const d = dist(hero.input.ax, hero.input.ay, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
export const displace = (world, hero, kind) => { for (const fn of hero.hooks.onDisplace) fn(world, hero, { kind }); };
export const isMeleeHero = (hero) => hero.skills.basic?.def.behavior !== "rangedBasic";
/** 傳送（撞牆會停在牆邊）。 */
export function teleport(world, hero, x, y) {
  moveEntity(world, hero, x - hero.x, y - hero.y);
  displace(world, hero, "blink");
}
/**
 * 限時數值加成（護甲、暴擊率）：每 tick 由技能的 tick() 同步，英雄重建（換裝）後自動補上、到期自動移除。
 * 加成記在英雄物件上（重建後是新物件，所以不會重複）。
 */
export function syncBonus(world, hero, skill, key, stat, amount, until) {
  const flag = `_ep_${skill.id}_${key}`;
  const active = world.tick < (until ?? 0);
  const applied = hero[flag] ?? 0;
  if (active && !applied) { addStat(hero, stat, amount); hero[flag] = amount; }
  else if (!active && applied) { addStat(hero, stat, -applied); hero[flag] = 0; }
}
/** 升級時 progression.js 會把 hero.armor 重設成 stats.armor（加成被洗掉）：清掉旗標，下一個 tick 由 syncBonus 重新加上。在 init 呼叫。 */
export function armorBonusSurvivesLevelUp(hero, skill, key = "armor") {
  hero.hooks.onLevelUp.push((w, h) => { h[`_ep_${skill.id}_${key}`] = 0; });
}
/**
 * 規格 lockCooldownUntilKilled：效果存續期間冷卻不開始（圖示顯示鎖住的剩餘時間、不能再施放），效果結束才開始真正冷卻。
 * use() 呼叫 lockCooldown；處理器的 tick() 呼叫 releaseLockedCooldown（到時或 endNow 時開始 params.cooldown 冷卻）。
 */
export function lockCooldown(world, skill, seconds) {
  const n = Math.max(1, ticks(seconds));
  if (skill.ultimate) startUltimateCharge(world, skill, skill.params.cooldown, seconds); // 終極技：鎖住期間不充能（src/sim/ultimate_charge.js）
  else { skill.cooldownUntil = world.tick + n; skill.cooldownTotal = n; }
  skill.state.cdLockUntil = world.tick + n;
  skill.state.activeUntil = world.tick + n;
}
export function releaseLockedCooldown(world, skill, endNow = false) {
  const st = skill.state;
  if (!st.cdLockUntil || (!endNow && world.tick < st.cdLockUntil)) return;
  st.cdLockUntil = 0;
  st.activeUntil = 0;
  startCooldown(world, skill, skill.params.cooldown);
}
function addStat(hero, stat, v) {
  if (stat === "armor") hero.armor += v;
  else if (stat === "crit") hero.stats.critChance += v;
}
/**
 * 對英雄自己造成傷害（規格「也會影響友方」）：不觸發命中效果。
 * 本作設計（單人遊戲死亡即結束）：自己的招式不會致死，最多扣到剩 1 點生命。
 */
export function selfDamage(world, hero, base, o = {}) {
  const prev = hero.onFatal;
  hero.onFatal = () => true;
  try {
    return dealDamage(world, { source: null, target: hero, base, type: o.type ?? "magic", element: o.element, tags: { skill: o.tag ?? "self", unblockable: true }, procs: false });
  } finally {
    hero.onFatal = prev;
  }
}

// ---------------------------------------------------------------- 倒懸 St_E_AntiGravity（skill.0035）
// 目標地點（8 格內、半徑 4.2）：敵人浮空暈眩 1.35+0.2+0.1+0.5 秒；浮空結束 0.08 秒後摔下，4 AP（觸發係數 0.65）。
export const epAntiGravity = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = targetPoint(hero, p.range);
    hero.dir = pt.dir;
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "antiGravity", (w) => {
      const shape = { kind: "circle", x: pt.x, y: pt.y, r: p.radius };
      const bind = p.liftTime + p.descendTime;
      emitFx(w, skill, "zone", { shape, seconds: bind + p.dmgDelay });
      for (const t of victimsIn(w, hero, shape)) applyStatus(w, t, "stun", { duration: bind + p.bindPost, source: hero });
      schedule(w, bind + p.dmgDelay, (w2) => strike(w2, hero, skill, shape, p.dmg.slam, { each: () => ({ hitstop: 0.05 }) }));
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

// ---------------------------------------------------------------- 燼閃 St_E_Blink（skill.0036）
// 0.1 秒後瞬移到游標（最遠 4.75 格），落點半徑 2.5 火焰 2.44 AP；每命中一個敵人，冷卻縮減 13%。（規格資料 enableGoBack=0：沒有返回段）
export const epBlinkBurst = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = targetPoint(hero, p.range);
    hero.dir = pt.dir;
    startCooldown(world, skill, p.cooldown);
    castComplete(world, hero, skill); // 施放完成＝建立實例的當下、傷害之前（規格 channel 0；OnCastComplete → OnCastCompleteBeforePrepare；B3：迴響鉚等才收得到這次的命中）
    cast(world, hero, skill, slot, p.blinkDelay, "blinkBurst", (w) => {
      emitFx(w, skill, "blink", { x: hero.x, y: hero.y, dir: angleTo(hero.x, hero.y, pt.x, pt.y), distance: dist(hero.x, hero.y, pt.x, pt.y) });
      teleport(w, hero, pt.x, pt.y);
      const hits = strike(w, hero, skill, { kind: "circle", x: hero.x, y: hero.y, r: p.radius }, p.dmg.burst, { each: () => ({ hitstop: 0.04 }) });
      if (hits.length) cutCooldownRatio(w, skill, Math.min(1, p.cooldownCutPerEnemy * hits.length));
    });
  },
  step: stepCast,
};

// ---------------------------------------------------------------- 躍光鏈 St_E_ChainLightning（skill.0037）
// 對目標（10 格內）放出閃電：首擊 4 AP 光，之後彈跳最多 5 次、每次 1.85 AP 光（觸發係數 0.5）。
// 彈跳挑選：範圍內「被打次數最少、其中最遠」的敵人（規格分數 −1000×次數＋距離²），可以彈回同一個目標。
export const epChainLightning = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !!targetEnemy(world, hero, skill.params.range),
  use(world, hero, skill, slot) {
    const p = skill.params;
    const first = targetEnemy(world, hero, p.range);
    hero.dir = angleTo(hero.x, hero.y, first.x, first.y);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "chainLightning", (w) => {
      // 規格 Ai_E_ChainLightning：每段「先傷害、再看是否已達 5 次串聯」；未達上限 → 等 0.05 秒、本段目標受擊次數 +1、
      // 從目前位置（目標失效則用最後位置）在半徑 6 內取「−1000×受擊次數＋距離²」最高者（可回打自己），再以速率 140 飛過去。
      const counts = new Map();
      const jump = (w2, from, target, n) => {
        const len = Math.max(0.5, dist(from.x, from.y, target.x, target.y));
        const dir = angleTo(from.x, from.y, target.x, target.y);
        emitFx(w2, skill, "strike", { shape: { kind: "rect", x: from.x, y: from.y, dir, offset: len / 2, length: len, width: 0.6 }, secondary: n > 0 });
        if (target.alive) skillDamage(w2, hero, skill, target, { ...(n === 0 ? p.dmg.first : p.dmg.chain), dir, hitstop: n === 0 ? 0.04 : 0 });
        if (n >= p.maxChains) return;
        const at = { x: target.x, y: target.y };
        schedule(w2, p.chainDelay, (w3) => {
          counts.set(target.id, (counts.get(target.id) ?? 0) + 1);
          if (target.alive) { at.x = target.x; at.y = target.y; }
          let next = null, best = -Infinity;
          for (const e of enemiesOf(w3, hero.team)) {
            if (dist(at.x, at.y, e.x, e.y) > p.chainRadius + e.r) continue;
            const score = -1000 * (counts.get(e.id) ?? 0) + (e.x - at.x) ** 2 + (e.y - at.y) ** 2;
            if (score > best) { best = score; next = e; }
          }
          if (next) schedule(w3, dist(at.x, at.y, next.x, next.y) / p.speed, (w4) => jump(w4, at, next, n + 1));
        });
      };
      const travel = dist(hero.x, hero.y, first.x, first.y) / p.speed;
      const from = { x: hero.x, y: hero.y };
      schedule(w, travel, (w2) => jump(w2, from, first, 0));
      castComplete(w, hero, skill);
    }, { post: ticks(p.post) });
  },
  step: stepCast,
};

// ---------------------------------------------------------------- 血蔓攫 St_E_ClutchesOfMalice（skill.0038）
// 目標地點長出血觸手：抓住生命最高的 3+0.5×等級 個敵人（範圍半徑 4+0.36×等級），定身 2 秒；
// 觸手連上時 0.8 AP，1 秒後把敵人拉到中心並再造成 2 AP（不可阻擋的敵人不被拉、不吃第二段）。
export const epClutches = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = targetPoint(hero, p.range);
    hero.dir = pt.dir;
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "clutches", (w) => {
      const r = p.radiusBase + p.radiusPerLevel * lvl(skill);
      const shape = { kind: "circle", x: pt.x, y: pt.y, r };
      emitFx(w, skill, "strike", { shape, quiet: true });
      const max = Math.round(p.targetsBase + p.targetsPerLevel * lvl(skill));
      const list = victimsIn(w, hero, shape).sort((a, b) => b.hp - a.hp).slice(0, max);
      const interval = Math.min(0.05, p.sustain / Math.max(1, list.length));
      list.forEach((t, i) => {
        applyStatus(w, t, "root", { duration: p.sustain + p.extraRoot, source: hero });
        schedule(w, i * interval + p.lineTime, (w2) => { if (t.alive) skillDamage(w2, hero, skill, t, { ...p.dmg.grab }); });
        schedule(w, p.sustain, (w2) => {
          if (!t.alive || t.unstoppable) return;
          const a = nextFloat(w2.rng) * Math.PI * 2, rr = nextFloat(w2.rng) * p.pullScatter;
          const ex = pt.x + Math.cos(a) * rr, ey = pt.y + Math.sin(a) * rr;
          const d = dist(t.x, t.y, ex, ey);
          if (d > 0.05) t.knock = { dir: angleTo(t.x, t.y, ex, ey), remaining: d, speed: d / p.pullTime };
          schedule(w2, p.pullTime, (w3) => {
            if (!t.alive) return;
            emitFx(w3, skill, "strike", { shape: { kind: "circle", x: t.x, y: t.y, r: t.r + 0.4 }, secondary: true });
            skillDamage(w3, hero, skill, t, { ...p.dmg.pull, hitstop: 0.03 });
          });
        });
      });
      castComplete(w, hero, skill);
    }, { post: ticks(p.post) });
  },
  step: stepCast,
};

// ---------------------------------------------------------------- 赤冥槍 St_E_CrimsonLance（skill.0039）
// 0.5 秒後擲出貫穿長槍（11 格、半徑 1.3、速度 40）：4.5 AD 暗。命中英雄級首領：額外 15% 最大生命並暴擊，槍插在首領身上、停止飛行。
// 本作設計：規格「插槍後摧毀這個記憶、擊敗首領得到其獨特記憶」屬於 run 層；模擬先把這個記憶在本房間停用（state.spent），
//   並記錄 world.flags.crimsonLanceLodged（session 之後可據此摧毀記憶並給獎勵，見 docs/batches/memories_epic_legendary.md）。
export const epCrimsonLance = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !skill.state.spent,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "crimsonLance", (w) => {
      const dir = hero.dir;
      const base = Math.max(1, specDamage(hero, skill, p.dmg.lance));
      const proj = skillProjectile(w, hero, skill, {
        x: hero.x + Math.cos(dir) * 0.5, y: hero.y + Math.sin(dir) * 0.5, dir, speed: p.speed, r: p.radius, range: p.length, pierce: true, dmg: p.dmg.lance,
        each: (t) => (t.boss ? { amp: (p.bossHpRatio * t.maxHp) / base, critFlag: true, hitstop: 0.12 } : { hitstop: 0.03 }),
        onHit: (t) => {
          if (!t.boss || skill.state.spent) return;
          // 規格 Ai_E_CrimsonLance：命中首領 → 這個記憶立刻銷毀（run 層移除），首領倒下時掉首領專屬獎勵或赤曜長鋒本身（src/run/run_events.js）
          proj.alive = false;
          skill.state.spent = true;
          if (skill.uid) (w.flags.consumedSkills ??= []).push({ uid: skill.uid, id: skill.id, slot: skill.slot });
          w.flags.crimsonLanceLodged = { uid: skill.uid, skillId: skill.id, level: lvl(skill), bossId: t.id };
          emitFx(w, skill, "mark", { targetId: t.id, x: t.x, y: t.y, seconds: 99 });
        },
      });
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

// ---------------------------------------------------------------- 劫火隕星 St_E_DoomsdayMeteor（skill.0040，終極）
// 引導 3 秒（規格要站著不動；使用者規則：招式不影響移動 → 可移動），之後 2 秒巨大火球砸向目標地點（15 格內、半徑 7）：
// 16 AP 火焰並暈眩 3 秒；再向四周散出 16 顆小火球（各 1.5 AP 火焰，不隨等級成長）。
// 規格「同時影響友方」（目標含自己）：英雄站在巨大火球範圍內也會受到同樣的傷害與暈眩；本作設計：不會致死（剩 1 點生命），小火球只打敵人。
export const epDoomsdayMeteor = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = targetPoint(hero, p.range);
    hero.dir = pt.dir;
    startCooldown(world, skill, p.cooldown);
    const shape = { kind: "circle", x: pt.x, y: pt.y, r: p.radius };
    emitFx(world, skill, "charge", { x: hero.x, y: hero.y, seconds: p.channel });
    emitFx(world, skill, "zone", { shape, seconds: p.channel + p.fallDelay });
    cast(world, hero, skill, slot, p.channel, "doomsdayMeteor", (w) => {
      emitFx(w, skill, "release", { x: hero.x, y: hero.y, dir: hero.dir, power: 1 });
      schedule(w, p.fallDelay, (w2) => {
        strike(w2, hero, skill, shape, p.dmg.meteor, {
          each: () => ({ knockback: { dist: p.knockback, time: 0.25 }, hitstop: 0.2, tags: { unblockable: true } }),
          onHit: (t) => applyStatus(w2, t, "stun", { duration: p.stun, source: hero }),
        });
        if (hero.alive && dist(hero.x, hero.y, pt.x, pt.y) <= p.radius + hero.r) {
          selfDamage(w2, hero, specDamage(hero, skill, p.dmg.meteor), { tag: "doomsdayMeteor" }); // 不加火焰層（避免灼燒在 1 點生命時致死）
          applyStatus(w2, hero, "stun", { duration: p.stun, source: null });
        }
        for (let i = 0; i < p.subCount; i++) {
          const dir = (Math.PI * 2 * i) / p.subCount;
          skillProjectile(w2, hero, skill, { x: pt.x, y: pt.y, dir, speed: p.subSpeed, r: p.subRadius, range: p.subRange, pierce: true, passWalls: false, dmg: p.dmg.ember });
        }
      });
      castComplete(w, hero, skill);
    }, { post: ticks(p.post) });
  },
  step: stepCast,
};

// ---------------------------------------------------------------- 殉光 St_E_FinalExplosion（skill.0041）
// 蓄力 2 秒：移速 +(20+5×等級)%、護甲 +(60+15×等級)；結束時犧牲 40% 最大生命引發爆炸（半徑 6.5，0.125 秒後）：
// 8.5 AP＋1×額外生命 光，暈眩 2.5 秒；自己移速 −100%（1 秒內恢復）。
// 本作設計（單人遊戲死亡即結束）：犧牲最多扣到剩 1 點生命；若這次犧牲原本會致命，爆炸傷害 +150%（規格：已死或被犧牲殺死時）。
export const epFinalExplosion = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !(skill.state.chargeUntil > world.tick),
  use(world, hero, skill) {
    const p = skill.params, st = skill.state;
    lockCooldown(world, skill, p.duration); // 規格 lockCooldownUntilKilled：2 秒狀態結束（爆發）才開始 3 秒冷卻
    st.chargeUntil = world.tick + ticks(p.duration);
    st.armor = byLevel(skill, p.armorBase, p.armorPerLevel);
    addBuff(world, hero, "moveSpeed", byLevel(skill, p.speedBase, p.speedPerLevel) / 100, p.duration, { key: "finalExplosion" });
    emit(world, "cast", { heroId: hero.id, skill: "finalExplosion", x: hero.x, y: hero.y });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
    schedule(world, p.duration, (w) => {
      const h = w.hero;
      if (!h?.alive || !h.skills[skill.slot] || h.skills[skill.slot].id !== skill.id) return;
      // 規格 Ai_E_FinalExplosion_Explosion：先自傷 min(0.4, 0.8)×最大生命（純粹傷害，無視護甲、護盾與傷害免疫，可以致死），
      // 再給自己 1 秒強度 100 的衰減緩速；0.125 秒後在爆發位置（施放者當時位置）半徑 6.5：每個目標派傷前施放者已倒下 → 再放大 1.5（×2.5）。
      // 規格 doKnockback=0：沒有擊退。致命保護類星座（onFatal）仍可救命（假設：那是「免死」不是傷害免疫）。
      const sacrifice = Math.min(p.selfDamageRatio, p.selfDamageMax) * h.maxHp;
      const bx = h.x, by = h.y;
      selfSacrifice(w, h, sacrifice);
      if (h.alive) addBuff(w, h, "moveSpeed", -1, p.selfSlowTime, { decay: true, key: "finalExplosionSlow" });
      const shape = { kind: "circle", x: bx, y: by, r: p.radius };
      schedule(w, p.blastDelay, (w2) => strike(w2, h, skill, shape, p.dmg.blast, {
        each: () => ({ amp: h.alive ? 0 : p.deadAmp, hitstop: 0.15 }),
        onHit: (t) => applyStatus(w2, t, "stun", { duration: p.stun, source: h }),
      }));
    });
    castComplete(world, hero, skill);
  },
  init(world, hero, skill) { armorBonusSurvivesLevelUp(hero, skill); },
  tick(world, hero, skill) {
    syncBonus(world, hero, skill, "armor", "armor", skill.state.armor ?? 0, skill.state.chargeUntil);
    releaseLockedCooldown(world, skill);
  },
  step() {},
};
/** 終局爆燃的自傷：直接扣生命（不經過護盾、無敵與護甲），可致死。 */
function selfSacrifice(world, hero, amount) {
  amount = Math.max(1, Math.round(amount));
  hero.hp -= amount;
  world.stats.damageTaken += amount;
  emit(world, "hit", { targetId: hero.id, targetType: "hero", sourceId: hero.id, amount, absorbed: 0, crit: false, dmgType: "true", x: hero.x, y: hero.y, dir: 0, heavy: false, tag: "finalExplosion", targetTeam: hero.team, element: null, slot: null, dot: false });
  if (hero.hp <= 0 && hero.onFatal?.(world, hero)) hero.hp = 1;
  if (hero.hp < 1 && world.devGod) hero.hp = 1;
  if (hero.hp <= 0) killEntity(world, hero, hero);
}

// ---------------------------------------------------------------- 焰流 St_E_FlameJet（skill.0042）
// 0.125 秒後噴出火焰 2.5 秒（每 0.125 秒一波，共 20 波，長 10、寬 2.7），方向以每秒 70° 追向游標；每個敵人每 0.125 秒最多受 0.42 AP 火焰（觸發係數 0.375）。
// 使用者規則：招式不影響移動（規格噴火時自身緩速 40%，本作不套用）。本作簡化：火焰波以長方形範圍即時判定（規格是減速飛行的火焰彈）。
export const epFlameJet = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    lockCooldown(world, skill, p.channel + p.waves * p.waveGap); // 規格 lockCooldownUntilKilled：噴射結束（或被取消）才開始冷卻
    const dir = aimAngle(hero);
    hero.dir = dir;
    hero.action = { kind: "cast", slot, t: 0, allowMove: true, jet: true, jetDir: dir, start: ticks(p.channel), duration: ticks(p.channel + p.waves * p.waveGap), next: ticks(p.channel), lastHit: {} };
    emit(world, "cast", { heroId: hero.id, skill: "flameJet", x: hero.x, y: hero.y, dir });
    emitFx(world, skill, "cast", { x: hero.x, y: hero.y, dir });
    castComplete(world, hero, skill);
  },
  step(world, hero, skill) {
    const p = skill.params, a = hero.action;
    a.t++;
    a.cancelableByDodge = a.t >= a.start + ticks(p.uncancellable); // 規格：噴火 0.5 秒後可取消（本作：迴避可中斷）
    const want = aimAngle(hero);
    const diff = Math.atan2(Math.sin(want - a.jetDir), Math.cos(want - a.jetDir));
    const maxTurn = (p.turnDegPerSec * Math.PI / 180) / 60;
    a.jetDir += clamp(diff, -maxTurn, maxTurn);
    hero.dir = a.jetDir;
    if (a.t >= a.next && a.t < a.duration) {
      a.next += ticks(p.waveGap);
      const wave = Math.round((a.t - a.start) / ticks(p.waveGap));
      const shape = { kind: "rect", x: hero.x, y: hero.y, dir: a.jetDir, offset: p.startFront + p.length / 2, length: p.length, width: p.width };
      if (wave % 3 === 0) emitFx(world, skill, "zone", { x: hero.x, y: hero.y, dir: a.jetDir, shape, seconds: 0.45 });
      const gap = ticks(p.minHitInterval);
      strike(world, hero, skill, shape, p.dmg.jet, {
        fx: { quiet: true },
        filter: (t) => !(world.tick - (a.lastHit[t.id] ?? -999) < gap),
        onHit: (t) => { a.lastHit[t.id] = world.tick; },
      });
    }
    if (a.t >= a.duration && hero.action === a) hero.action = null;
  },
  tick(world, hero, skill) { releaseLockedCooldown(world, skill, !(hero.action?.jet && hero.action.slot === skill.slot)); },
};

// ---------------------------------------------------------------- 刈印 St_E_Harvest（skill.0043）
// 裝備時：每次攻擊效果在敵人身上留下印記（可無限疊加，記錄強度總和）。施放：引爆所有印記，1 AD，
// 每多 1 點強度 +25%（強度 ≥3 標為暴擊），緩速 60% 1.5 秒；目標 0.3 秒內死亡則回復 0.2 AD 生命。沒有印記時不能施放。
export const epHarvest = {
  canUse: (world, hero, skill) => skillReady(world, skill) && liveMarks(world, skill).length > 0,
  init(world, hero, skill) {
    skill.state.marks = skill.state.marks ?? {};
    hero.hooks.onAttackEffect.push((w, h, t, info) => {
      if (!t.alive || t.team === h.team) return;
      const m = skill.state.marks[t.id] ?? (skill.state.marks[t.id] = { count: 0, strength: 0 });
      if (m.count === 0) emitFx(w, skill, "mark", { targetId: t.id, x: t.x, y: t.y, seconds: 3 });
      m.count++;
      m.strength += info.strength;
    });
  },
  use(world, hero, skill) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    emit(world, "cast", { heroId: hero.id, skill: "harvest", x: hero.x, y: hero.y });
    for (const t of liveMarks(world, skill)) {
      const m = skill.state.marks[t.id];
      strike(world, hero, skill, { kind: "circle", x: t.x, y: t.y, r: t.r + 0.4 }, p.dmg.detonate, {
        filter: (v) => v === t,
        each: () => ({ amp: p.ampPerStrength * Math.max(m.strength - 1, 0), critFlag: m.strength >= 2.99, origin: { x: hero.x, y: hero.y } }),
        onHit: (v) => {
          if (v.alive && !v.unstoppable) applyStatus(world, v, "slow", { duration: p.slowTime, amount: p.slow, source: hero });
          schedule(world, 0.3, (w) => { if (!v.alive && w.hero?.alive) heal(w, w.hero, w.hero.stats.attackDamage * p.healAd * growth(skill, p.healM), "harvest"); });
        },
      });
    }
    skill.state.marks = {};
    castComplete(world, hero, skill);
  },
  step() {},
};
function liveMarks(world, skill) {
  const marks = skill.state.marks ?? {};
  return enemiesOf(world, "hero").filter((e) => marks[e.id]?.count > 0);
}

// ---------------------------------------------------------------- 斷罪巨劍 St_E_JusticeGuillotine（skill.0044，終極）
// 對目標敵人（7.5 格內）衝去（0.6 秒、停在前方 2.5 格、不可阻擋），0.08 秒後在目標位置砸下巨劍（半徑 3）：8 AD 物理（觸發係數 0.5），擊飛。
// 傷害倍率＝lerp(1, 2, 目標失去生命比例) × lerp(1, 2, 自己失去生命比例)，最多 4 倍；倍率 >1.2 標為暴擊。
// 註：規格說明寫「生命 ≤30% 時達到最大」，但行為程式是線性插值、沒用到門檻值；本作照行為程式（最準）。
export const epJusticeGuillotine = {
  canUse: (world, hero, skill) => skillReady(world, skill) && !!targetEnemy(world, hero, skill.params.range),
  use(world, hero, skill, slot) {
    const p = skill.params;
    const t = targetEnemy(world, hero, p.range);
    lockCooldown(world, skill, p.dashTime + p.descendTime + p.postDelay); // 規格 lockCooldownUntilKilled
    const mult = lerp(1, p.dmgAmplitude, clamp(1 - t.hp / t.maxHp, 0, 1)) * lerp(1, p.dmgAmplitude, clamp(1 - hero.hp / hero.maxHp, 0, 1));
    const dir = angleTo(hero.x, hero.y, t.x, t.y);
    const d = dist(hero.x, hero.y, t.x, t.y);
    // 規格 Ai_E_JusticeGuillotine：終點停在目標前 destGap；初距離 < destGap 時直接取目標點。範圍中心先取目標初始位置，
    // 位移完成時目標仍活著才改成它當下位置；傷害來源位置固定在初始位置。
    const travel = d < p.destGap ? d : d - p.destGap;
    const start = { x: t.x, y: t.y };
    const wasUnstoppable = !!hero.unstoppable;
    hero.unstoppable = true;
    emit(world, "cast", { heroId: hero.id, skill: "justiceGuillotine", x: hero.x, y: hero.y, dir });
    castComplete(world, hero, skill); // 施放完成＝建立實例的當下、傷害之前（規格 channel 0；OnCastComplete → OnCastCompleteBeforePrepare；B3：迴響鉚等才收得到這次的命中）
    dashAction(world, hero, skill, slot, dir, travel, p.dashTime, {
      onEnd: (w) => {
        const at = t.alive ? { x: t.x, y: t.y } : start;
        hero.action = { kind: "cast", slot, t: 0, duration: ticks(p.descendTime + p.postDelay), allowMove: false, fire() {}, fired: true };
        schedule(w, p.descendTime, (w2) => {
          strike(w2, hero, skill, { kind: "circle", x: at.x, y: at.y, r: p.radius, dir }, p.dmg.slam, {
            each: () => ({ amp: mult - 1, critFlag: mult > p.critThreshold, knockup: 3, hitstop: 0.18, origin: start }),
          });
        });
        schedule(w, p.descendTime + p.postDelay, (w2) => { if (w2.hero === hero && !wasUnstoppable) hero.unstoppable = false; });
      },
    });
    displace(world, hero, "dash");
  },
  step(world, hero, skill) { if (hero.action.kind === "dash") stepDash(world, hero); else stepCast(world, hero); },
  tick(world, hero, skill) { releaseLockedCooldown(world, skill); },
};

// ---------------------------------------------------------------- 鱗雷祝 St_E_LizardlyBlessing（skill.0045）
// 6 秒：移速 +25%、攻速 +(20+5×等級)%、受到敵人的傷害 +(7+3×等級)%；期間第一次傷害每個敵人時放出電擊 1.25 AP 光；
// 每擊殺一個敵人得到 1.5+0.5×等級 金幣（隨機取整）。
export const epLizardly = {
  ...ready,
  init(world, hero, skill) {
    const p = skill.params;
    const active = (w) => skill.state.until > w.tick;
    hero.hooks.onHit.push((w, h, t, hit) => {
      if (!active(w) || !t.alive || t.team === h.team || hit.tags?.dot || hit.tags?.skill === "burn") return;
      const ids = skill.state.hitIds ?? (skill.state.hitIds = []);
      if (ids.includes(t.id)) return;
      ids.push(t.id);
      emitFx(w, skill, "strike", { shape: { kind: "circle", x: t.x, y: t.y, r: t.r + 0.3 }, secondary: true });
      skillDamage(w, h, skill, t, { ...p.dmg.shock, origin: { x: h.x, y: h.y } });
    });
    hero.hooks.onKill.push((w, h, t) => {
      if (!active(w)) return;
      const amount = byLevel(skill, p.goldBase, p.goldPerLevel);
      const gold = Math.floor(amount) + (nextFloat(w.rng) < amount - Math.floor(amount) ? 1 : 0);
      if (gold > 0) { w.stats.goldGained = (w.stats.goldGained ?? 0) + gold; emit(w, "gold.gain", { x: t.x, y: t.y, amount: gold }); }
    });
    hero.incomingMods = hero.incomingMods ?? [];
    hero.incomingMods.push((w, h, hit, amount) => (active(w) && hit.source?.team === "enemy" ? amount * (1 + byLevel(skill, p.takenBase, p.takenPerLevel)) : amount));
  },
  use(world, hero, skill) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    skill.state.until = world.tick + ticks(p.duration);
    skill.state.hitIds = [];
    addBuff(world, hero, "moveSpeed", p.speed / 100, p.duration, { key: "lizardly" });
    addBuff(world, hero, "attackSpeed", byLevel(skill, p.hasteBase, p.hastePerLevel) / 100, p.duration, { key: "lizardlyHaste" });
    emit(world, "cast", { heroId: hero.id, skill: "lizardly", x: hero.x, y: hero.y });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
    castComplete(world, hero, skill);
  },
  step() {},
};
