// 既有四位角色的額外特性（規格 Identity 特性 skill.0133–0146，依主題分配；資料在 src/content/batches/heroes_more_b.js）的處理器。
//   女武神：卸鋒式 parryMaster（0138）＋卸鋒 parryGuard（0146）
//   硝徑：爆炎步 blastArtist（0135）、燃拳 burningFist（0133）
//   寒鑄：寒息 iceColdPresence（0136）＋寒衝 iceDash（0145）、痛連 sharedPain（0141）
//   鉚影：四重殞 deathQuartet（0139）
// 呼叫者：src/sim/batches/heroes_more_b.js。換迴避的特性在 init 時把 hero.skills.movement 換成另一個技能實例。

import { emit, ticks, enemiesOf, schedule, moveEntity } from "../world.js";
import { dist, dist2, angleTo } from "../geometry.js";
import { pick } from "../rng.js";
import { dealDamage, heal } from "../combat.js";
import { elementStacks } from "../statuses.js";
import { seatTag } from "../heroes.js";
import { growth } from "../skills/skill_common.js";
import { strike, emitFx, victimsIn, easeOutQuad } from "../skills/skill_kit.js";
import { ACTIVE, passive, aimAngle, attackSpeedOf, startDodge, stepDodge, dodgeBase } from "./heroes_more_b_util.js";

/** 建立一個技能實例（同 hero.js makeSkill，給換迴避的特性用）。 */
function makeSkillInstance(world, skillId, slot, level) {
  const def = world.content.get(skillId);
  const p = structuredClone(def.params);
  return {
    id: skillId, uid: 0, def, params: p, slot, level, state: {}, cooldownUntil: 0, cooldownTotal: 1,
    maxCharges: p.charges ?? 1, charges: p.charges ?? 1, rechargeAt: 0, refillAll: false, haste: 0, hitMods: [], onCast: [], onSkillHit: [],
  };
}

// ---------------------------------------------------------------- 女武神：截擊律／截刃步
/** 截擊結束：身體半徑除回（規格 outerRadius 乘 1.4 再除回、四捨五入兩位）。 */
function endParry(hero, a) {
  if (a && a.baseR != null) { hero.r = a.baseR; a.baseR = null; }
  if (a && hero.action === a) hero.action = null;
  hero.parryAction = null;
}

/**
 * 截刃步（規格 skill.0146）：0.3 秒無敵（可移動，使用者規則）；窗口內任何攻擊被無敵擋下 → 結束截擊、充能直接 +1（不夾上限）並觸發截擊律的強化。
 * 無敵照自己的 0.3 秒結束（不因成功而縮短或延長）。
 */
export const parryGuard = {
  ...dodgeBase,
  init(world, hero, skill) {
    dodgeBase.init(world, hero, skill);
    hero.onEvade = (w, h, hit) => {
      if (h.parryUntil > w.tick) {
        h.parryUntil = 0; // 一次截擊只成功一次（防同一事件返還兩次）
        const m = h.skills.movement;
        if (m) { m.charges += 1; if (m.charges >= m.maxCharges) m.rechargeAt = 0; } // 規格 currentCharges[0]++：沒有最大充能夾值
        if (h.action?.kind === "parry") endParry(h, h.action);
        emitFx(w, h.skills.movement ?? skill, "buff", { x: h.x, y: h.y, seconds: 0.4, success: true });
        h.onParry?.(w, h);
      }
    };
  },
  use(world, hero, skill, slot) {
    const p = skill.params;
    skill.charges--;
    if (!skill.rechargeAt) skill.rechargeAt = world.tick + ticks(p.rechargeTime); // 不受冷卻減免：直接用資料秒數
    skill.cooldownTotal = ticks(p.rechargeTime);
    const duration = ticks(p.duration);
    const baseR = hero.r;
    hero.r = Math.round(baseR * p.radiusMult * 100) / 100;
    hero.action = hero.parryAction = { kind: "parry", slot, t: 0, duration, allowMove: true, baseR };
    hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + duration);
    hero.dodgeInvuln = true;
    hero.parryUntil = world.tick + duration;
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration, r: hero.r, halfArc: Math.PI }); // r：放大後的身體半徑＝截得到攻擊的範圍（畫面 custom/guard-arc 整圈）
    emit(world, "dodge", { heroId: hero.id, x: hero.x, y: hero.y, dir: hero.dir, distance: 0, skillId: skill.id });
    for (const fn of hero.hooks.onDodge) fn(world, hero, { x: hero.x, y: hero.y, dir: hero.dir, distance: 0, parry: true });
  },
  step(world, hero) {
    const a = hero.action;
    a.t++;
    if (a.t >= a.duration) endParry(hero, a);
  },
  tick(world, hero, skill) {
    dodgeBase.tick(world, hero, skill);
    if (hero.parryAction && hero.action !== hero.parryAction) endParry(hero, hero.parryAction); // 截擊動作被其他動作取代：半徑也要除回
  },
};

/** 截擊律（規格 skill.0138）：迴避換成同等級的截刃步（額外充能 min(round(0.3334L), 3)）；截擊成功時攻擊力與法力 +1×成長（8 秒、最多 5 層、滿層刷新）。 */
export const parryMaster = {
  ...passive,
  init(world, hero, skill) {
    const p = skill.params;
    const inst = makeSkillInstance(world, "skill.parry_guard", "movement", skill.level);
    inst.params.charges += Math.min(Math.round(p.chargePerLevel * skill.level), p.maxExtraCharges);
    hero.skills.movement = inst;
    parryGuard.init(world, hero, inst);
    hero.onParry = (w, h) => {
      const st = skill.state;
      st.stacks = Math.min(p.maxStacks, (st.stacks ?? 0) + 1);
      st.until = w.tick + ticks(p.duration);
      emitFx(w, skill, "buff", { x: h.x, y: h.y, seconds: p.duration, stacks: st.stacks });
    };
  },
  tick(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    if (st.stacks && world.tick >= st.until) st.stacks = 0;
    const want = (st.stacks ?? 0) * p.bonus * growth(skill, p.bonusM);
    const had = hero.parryBonus ?? 0;
    if (want !== had) { hero.stats.attackDamage += want - had; hero.stats.abilityPower += want - had; hero.parryBonus = want; }
  },
};

// ---------------------------------------------------------------- 寒鑄：寒息／寒衝
/** 霜沿行（規格 skill.0145，由凝域脈 skill.0136 換上）：衝刺期間無敵（凝域脈給的），結束時在角色當下位置霜域爆發；每命中一個敵人最大生命 +(0.9+0.1L)。用完充能就換回原迴避。 */
export const iceDash = {
  ...dodgeBase,
  init() {}, // 充能由寒息設定
  use(world, hero, skill, slot) {
    startDodge(world, hero, skill, slot, null, { invuln: true }); // 規格：凝域脈每次施放給 Invulnerable，直到這次移動結束
    skill.rechargeAt = 0; // 規格：寒衝不自己補充能
  },
  step(world, hero, skill) {
    if (!stepDodge(world, hero)) return;
    const p = skill.params;
    hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + ticks(0.1));
    const owner = hero.skills.identity;
    const hits = strike(world, hero, owner?.def.behavior === "iceColdPresence" ? owner : skill, { kind: "circle", x: hero.x, y: hero.y, r: p.radius }, p.dmg.burst, {
      each: (t) => ({ knockback: { dist: p.knockback, dir: angleTo(hero.x, hero.y, t.x, t.y), time: p.knockbackTime } }),
    });
    const gain = hits.length * (p.hpBase + p.hpPerLevel * skill.level);
    if (gain > 0) { hero.stats.maxHp += gain; hero.maxHp += gain; hero.hp += gain; void owner; (world.flags.essenceEvents ??= []).push({ id: "perm", kind: "statGain", stat: "maxHp", amount: gain, ...seatTag(world, hero) }); } // 永久最大生命：交給 run 層（run.permStats，跨房保留）
    if (skill.charges <= 0) hero.iceRevert?.(world, hero);
  },
};

/** 凝域脈（規格 skill.0136）：被動冷卻 10 秒（開場先等一輪）後把迴避換成同等級霜沿行（充能＝原迴避上限、全滿）；用完換回原迴避（充能 0）並重新計時。 */
export const iceColdPresence = {
  ...passive,
  init(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    if (st.readyAt == null) st.readyAt = world.tick + ticks(p.cooldown); // 規格 startCharges 0：開場先等一輪
    const original = hero.skills.movement;
    hero.iceOriginal = original;
    const swapIn = (w, h, charges) => {
      const dash = makeSkillInstance(w, "skill.ice_dash", "movement", skill.level);
      dash.maxCharges = h.iceOriginal.maxCharges;
      dash.charges = charges;
      h.skills.movement = dash;
      st.active = true;
    };
    hero.iceSwapIn = swapIn;
    hero.iceRevert = (w, h) => {
      const orig = h.iceOriginal;
      orig.charges = 0;
      orig.rechargeAt = w.tick + ticks(orig.params.rechargeTime ?? 3);
      orig.cooldownTotal = ticks(orig.params.rechargeTime ?? 3);
      h.skills.movement = orig;
      st.active = false;
      st.readyAt = w.tick + ticks(p.cooldown);
    };
    if (st.active) swapIn(world, hero, original.maxCharges); // 重建英雄：維持寒衝（充能由 rebuildHero 依技能 ID 帶回）
  },
  tick(world, hero, skill) {
    const st = skill.state;
    if (st.active || world.tick < st.readyAt || !hero.iceOriginal || hero.action?.slot === "movement") return;
    hero.iceSwapIn(world, hero, hero.iceOriginal.maxCharges);
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: 0.6 });
  },
};

/** 共傷契的下一跳（規格 skill.0141）：6.5 格內的敵人，排除目前目標（第一跳另排除原受害者）；優先沒碰過的，沒有才重訪；都沒有且自己在範圍內 → 自己中繼。 */
export function sharedPainNext(world, hero, from, visited, { radius, exclude = null }) {
  const cands = enemiesOf(world, hero.team).filter((e) => e !== from && e !== exclude && dist2(from.x, from.y, e.x, e.y) <= radius * radius);
  const fresh = cands.filter((e) => !visited.has(e.id));
  const pool = fresh.length ? fresh : cands;
  if (pool.length) return pick(world.rng, pool);
  if (from !== hero && hero.alive && dist(hero.x, hero.y, from.x, from.y) <= radius) return hero;
  return null;
}

/**
 * 共傷契（規格 skill.0141）：每次施放主動技能，該次施放第一次傷到敵人時（只有這一次機會），把原傷害的 (35%+15%L) 依序傳下去。
 * 一次施放的判定：技能冷卻結束時間比上次看到的大（施放會往後推；冷卻縮減只會往前），同一次施放的後續命中不再觸發。
 * 每跳等連線飛到（距離／30 秒）才結算並決定下一跳；每跳都用最初的傷害量（不是上一跳的鏈傷），沿用原類型（再算護甲）、元素與暴擊旗標。
 */
export const sharedPain = {
  ...passive,
  init(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    st.seen = st.seen ?? {};
    hero.hooks.onHit.push((w, h, target, hit, result) => {
      const slot = hit.tags?.slot;
      if (!ACTIVE.includes(slot) || hit.tags?.proc || hit.procs === false || !result) return;
      const sk = h.skills[slot];
      if (!sk || sk === skill) return;
      const fresh = sk.cooldownUntil > (st.seen[slot] ?? -Infinity);
      st.seen[slot] = sk.cooldownUntil;
      if (!fresh) return;
      const amount = result.amount * (p.ratioBase + p.ratioPerLevel * skill.level); // NoScaling；result.amount＝護甲後、護盾吸收前的原傷害
      let left = Math.min(Math.round(p.countBase + p.countPerLevel * skill.level), p.maxCount);
      const visited = new Set(); // 規格 hitEntities：抵達過的（含自己中繼）；原受害者沒有預先加入
      const hop = (w1, from, first) => {
        if (left <= 0 || !h.alive) return;
        const next = sharedPainNext(w1, h, from, visited, { radius: p.radius, exclude: first ? target : null });
        if (!next) return;
        const fx = { x: from.x, y: from.y, dir: angleTo(from.x, from.y, next.x, next.y), distance: dist(from.x, from.y, next.x, next.y) };
        emitFx(w1, skill, "proc", fx);
        schedule(w1, fx.distance / p.beamSpeed, (w2) => {
          if (!h.alive) return;
          if (next !== h && !next.alive) return; // 目標在連線抵達前死了：鏈結束（假設）
          left--;
          visited.add(next.id);
          if (next !== h) {
            dealDamage(w2, {
              source: h, target: next, base: amount, type: hit.type ?? "physical", element: hit.element ?? null, critFlag: !!result.crit,
              origin: { x: next.x, y: next.y }, tags: { skill: "sharedPain", proc: true, slot: "identity" }, procs: false,
            });
          }
          hop(w2, next, false);
        });
      };
      hop(w, target, true);
    });
  },
};

// ---------------------------------------------------------------- 硝徑：爆炎步／燃拳
/**
 * 裂響匠（規格 skill.0135）：每次迴避位移完成時，0.05 秒後在落點小爆；小爆／大爆的每個命中交給 handleHit：
 * 該敵人沒有紀錄或距上次大爆 ≥3 秒才開始判斷（等待前檢查），等一個 tick 後「已死亡 或 火焰 ≥3 層」就記下時間（等待後寫入、不再二次檢查）並在牠的位置大爆。
 * 規格配置的 4 秒冷卻不是觸發限制（被動配置欄位），不使用。
 */
export const blastArtist = {
  ...passive,
  init(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    st.last = st.last ?? {};
    const handleHit = (w, h, t) => {
      if (w.tick - (st.last[t.id] ?? -1e9) < ticks(p.perTarget)) return;
      schedule(w, 0, (w2) => { // 先等一個 frame（傷害與元素層數結算之後）
        if (t.alive && elementStacks(t, "fire") < p.requiredStacks) return;
        st.last[t.id] = w2.tick;
        const x = t.x, y = t.y;
        schedule(w2, p.delay, (w3) => {
          if (!h.alive) return;
          strike(w3, h, skill, { kind: "circle", x, y, r: p.largeRadius }, p.dmg.large, { onHit: (v) => handleHit(w3, h, v) });
        });
      });
    };
    hero.hooks.onDodge.push((w, h, info) => {
      if (info?.parry) return; // 只有位移型迴避（isDodging＋DispByDestination）；截刃步不是位移
      const a = h.action?.slot === "movement" ? h.action : null;
      const wait = (a ? Math.max(0, a.duration - a.t) : 0) / 60;
      schedule(w, wait + p.delay, (w2) => {
        if (!h.alive) return;
        // 落點：位移完成時的位置（＝已被牆擋過的計畫終點；本作位移不會中途取消，假設）
        strike(w2, h, skill, { kind: "circle", x: h.x, y: h.y, r: p.radius }, p.dmg.small, { fx: { secondary: true }, onHit: (v) => handleHit(w2, h, v) });
      });
    });
  },
};

/**
 * 焰節拳的普攻替換（規格 skill.0133）：保存出發點與方向，衝 min(2.5, 目標距離)（0.15 秒），前方長方形火焰拳擊（主 1／副 0.5 普攻＋0.25 AD）；
 * 出拳前任一受害者已在燃燒 → 拳結束後在「出發點」沿保存方向餘震一次，之後回復一次生命。
 */
function burningFistBasic(skill) {
  return {
    canUse: (world, hero, basic) => world.tick >= basic.cooldownUntil,
    use(world, hero, basic, slot) {
      const p = skill.params;
      let target = null, best = Infinity;
      const aim = aimAngle(hero);
      for (const e of enemiesOf(world, hero.team)) { const d = dist(hero.x, hero.y, e.x, e.y); if (d <= p.range + e.r && d < best) { best = d; target = e; } }
      const dir = target ? angleTo(hero.x, hero.y, target.x, target.y) : aim;
      hero.dir = dir;
      hero.basicOverride = null; // 只換一次
      skill.state.until = 0;
      basic.cooldownUntil = world.tick + Math.max(2, Math.round(ticks(p.cooldown) / Math.max(0.1, attackSpeedOf(world, hero))));
      basic.cooldownTotal = basic.cooldownUntil - world.tick;
      const distance = target ? Math.min(p.dashDistance, Math.max(0, best - target.r - hero.r)) : p.dashDistance;
      hero.action = { kind: "swing", slot, t: 0, duration: Math.max(1, ticks(p.dashTime)), distance, dir, prev: 0, allowMove: false, hit: false, targetId: target?.id ?? 0, index: hero.combo.index, sx: hero.x, sy: hero.y };
      hero.combo.index = (hero.combo.index + 1) % 4;
      emit(world, "swing", { heroId: hero.id, index: hero.action.index, dir, heavy: true, range: p.fistLength - p.fistOffset, arcDeg: 90, x: hero.x, y: hero.y });
      for (const fn of hero.hooks.onBasic) fn(world, hero, { dir, crit: false, index: hero.action.index });
    },
    step(world, hero) {
      const p = skill.params;
      const a = hero.action;
      a.t++;
      const k = easeOutQuad(Math.min(1, a.t / a.duration));
      const step = (k - a.prev) * a.distance;
      a.prev = k;
      moveEntity(world, hero, Math.cos(a.dir) * step, Math.sin(a.dir) * step);
      if (a.t < a.duration || a.hit) return;
      a.hit = true;
      hero.action = null;
      // 近戰範圍（不隨普攻射程縮放）：角色前方長方形，寬 fistWidth、深 fistLength、中心前移 fistOffset
      const shape = { kind: "rect", x: hero.x, y: hero.y, dir: a.dir, offset: p.fistOffset, length: p.fistLength, width: p.fistWidth };
      emitFx(world, skill, "strike", { shape, dir: a.dir });
      const main = enemiesOf(world, hero.team).find((e) => e.id === a.targetId) ?? null;
      const victims = victimsIn(world, hero, shape);
      if (main) { const i = victims.indexOf(main); if (i > 0) victims.splice(i, 1); if (i !== 0 && dist(hero.x, hero.y, main.x, main.y) <= p.range + main.r) victims.unshift(main); } // 主目標規則優先
      const burning = victims.some((t) => elementStacks(t, "fire") > 0); // 規格：任一受害者在這次派傷「之前」已有火焰
      victims.forEach((t, i) => {
        const ratio = i === 0 ? 1 : 0.5;
        dealDamage(world, {
          source: hero, target: t, base: hero.stats.attackDamage * (ratio + p.bonusAd), type: "physical", element: "fire",
          tags: { basic: true, heavy: true, comboIndex: a.index, primary: i === 0, effect: ratio }, dir: a.dir, proc: 1,
          knockback: { dist: p.fistKnockback, dir: a.dir, time: p.fistKnockbackTime }, hitstop: 0.06,
        });
      });
      if (!burning) return;
      const sx = a.sx, sy = a.sy, dir = a.dir; // 規格：餘震只在保存的出發點、保存方向建立一次
      schedule(world, p.delay, (w) => {
        if (!hero.alive) return;
        strike(w, hero, skill, { kind: "rect", x: sx, y: sy, dir, offset: p.shockOffset, length: p.fistLength, width: p.fistWidth }, p.dmg.again, {
          dir, each: () => ({ knockback: { dist: p.shockKnockback, dir, time: p.shockKnockbackTime } }),
        });
        heal(w, hero, p.healAd * hero.stats.attackDamage * growth(skill, p.healM), "passive"); // 傷害序列後治療一次（成長 m 0.5）
      });
    },
  };
}

/** 焰節拳（規格 skill.0133）：施放非移動技能後 6 秒內（重新施放就換一份新的），下一次普攻換成焰節拳。 */
export const burningFist = {
  ...passive,
  init(world, hero, skill) {
    const p = skill.params;
    const handler = burningFistBasic(skill);
    hero.hooks.onCast.push((w, h, sk) => {
      if (!ACTIVE.includes(sk.slot)) return;
      skill.state.until = w.tick + ticks(p.duration);
      h.basicOverride = { until: skill.state.until, handler };
      emitFx(w, skill, "buff", { x: h.x, y: h.y, seconds: 1 });
    });
    if (skill.state.until > world.tick) hero.basicOverride = { until: skill.state.until, handler }; // 重建英雄後維持
  },
};

// ---------------------------------------------------------------- 鉚影：四重殞
/**
 * 四拍葬歌（規格 skill.0139）：普攻命中疊死印（沒有上限）；第 4 次普攻：若上一輪還在等，先引爆；記下這次普攻動作，等它結束（自己的命中先疊印）才引爆。
 * 引爆：每個仍存活目標受「層數×0.7 AD」暗傷並清除死印；有引爆就攻速 +10% 一層（5 秒、刷新、沒有上限）。
 */
export const deathQuartet = {
  ...passive,
  init(world, hero, skill) {
    const st = skill.state;
    st.marks = st.marks ?? {};
    hero.hooks.onHit.push((w, h, target, hit) => {
      if (!hit.tags?.basic || hit.tags.chained) return;
      st.marks[target.id] = (st.marks[target.id] ?? 0) + 1;
      emitFx(w, skill, "mark", { x: target.x, y: target.y, targetId: target.id, stacks: st.marks[target.id] });
    });
    hero.hooks.onBasic.push((w, h, info) => {
      if (info.index !== 3 || info.extra) return; // 共用第四擊進度（combo.index 3＝第 4 擊）
      if (st.pending) deathQuartet.explode(w, h, skill); // 上一輪還沒引爆：先引爆既有列表
      st.pending = { action: h.action, until: w.tick + ticks(skill.params.explodeAfter) };
      if (!h.action) deathQuartet.explode(w, h, skill); // 沒有有效的普攻實例：直接引爆
    });
  },
  explode(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    st.pending = null;
    let any = false;
    for (const [id, n] of Object.entries(st.marks)) {
      const t = enemiesOf(world, hero.team).find((e) => e.id === Number(id));
      if (!t) continue;
      any = true;
      strike(world, hero, skill, { kind: "circle", x: t.x, y: t.y, r: t.r + 0.1 }, { ...p.dmg.mark, ad: p.dmg.mark.ad * n }, { filter: (x) => x === t });
    }
    st.marks = {};
    if (any && hero.alive) { st.haste = (st.until > world.tick ? st.haste ?? 0 : 0) + 1; st.until = world.tick + ticks(p.duration); }
  },
  tick(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    // 第 4 擊的普攻動作結束（＝規格普攻實例銷毀）才引爆；explodeAfter 秒是保險
    if (st.pending && (hero.action !== st.pending.action || world.tick >= st.pending.until)) deathQuartet.explode(world, hero, skill);
    if (st.haste && world.tick >= st.until) st.haste = 0;
    const want = ((st.haste ?? 0) * p.hastePerStack) / 100;
    const had = hero.quartetHaste ?? 0;
    if (want !== had) { hero.attackHaste = (hero.attackHaste ?? 0) + want - had; hero.quartetHaste = want; }
  },
};
