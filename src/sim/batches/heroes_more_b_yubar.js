// 星屑 Cinderloom（規格 Hero_Yubar，hero.0009）的技能處理器。資料與數值在 src/content/batches/heroes_more_b.js。
//   普攻：星屑彈（共用 rangedBasic）　迴避：閃星 starFlicker（skill.0070）
//   Q：迴乙光 etherLoop（0075）、新星爆 novaBurst（0084）　R：墜星劫 starCataclysm（0094）、靜息 stillBreath（0125）
//   被動：異質核 exoticCore（0028）、匯星點 starConvergence（0025）
// 呼叫者：src/sim/batches/heroes_more_b.js（彙整後由 sim/skills/index.js 登錄）。命中一律用 strike／skillProjectile。

import { emit, ticks, enemiesOf, schedule, DT } from "../world.js";
import { dist, dist2, angleTo, segmentHitsCircle } from "../geometry.js";
import { dealDamage, addShield } from "../combat.js";
import { applyStatus, elementStacks, castUnstoppable } from "../statuses.js";
import { nextFloat } from "../rng.js";
import { startCooldown, castComplete, cutCooldown, growth, cooldownMultiplier, skillReady } from "../skills/skill_common.js";
import { ready, cast, stepCast, strike, skillProjectile, emitFx, victimsIn, dashAction, stepDash, holdUnstoppable, releaseUnstoppable, grantUnstoppable } from "../skills/skill_kit.js";
import { cutGemCooldowns } from "../essences.js";
import { ACTIVE, passive, lerp, aimAngle, aimPoint, addBuff, dodgeAim, startDodge, stepDodge, dodgeBase, lockCooldown, releaseCooldownLock, curveAt } from "./heroes_more_b_util.js";

/** 迴避充能全滿（規格 SetChargeAll）。 */
function refillDodge(hero) {
  const m = hero.skills.movement;
  if (!m) return;
  m.charges = m.maxCharges;
  m.rechargeAt = 0;
  m.cooldownUntil = 0;
}

/** 光梭的投射物（state.shuttle 物件 → 投射物實體）。用 WeakMap 記，不放進技能狀態：狀態裡存實體物件，多人同步時會被整份複製（存到英雄自己還會循環參照）。 */
const shuttleProj = new WeakMap();
/** 結束一個投射物（並通知顯示層）。 */
function endProj(world, p) {
  if (!p?.alive) return;
  p.alive = false;
  emit(world, "projectile.end", { projId: p.id, style: p.style, x: p.x, y: p.y, reason: "skill", team: p.team });
}

/** 閃星：瞬移（0.35 秒、無敵、不受碰撞）；方向照迴避規則（移動中＝移動方向，站著＝游標；使用者 2026-12-03，原本一律朝游標）；迴避共用流程（充能、onDodge）。 */
export const starFlicker = {
  ...dodgeBase,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = dodgeAim(world, hero, p);
    emitFx(world, skill, "blink", { x: hero.x, y: hero.y, dir: pt.dir, distance: pt.d });
    startDodge(world, hero, skill, slot, { dir: pt.dir, distance: pt.d }, { duration: ticks(p.time), ease: "outQuad", invuln: true }); // 規格 Se_M_Flicker：無敵＋不可碰撞
    if (skill.charges <= 0) skill.cooldownUntil = skill.rechargeAt;
  },
  step(world, hero) { stepDodge(world, hero); },
};

/**
 * 星絲牽引（規格 skill.0075）：光梭前進後飛回（去、回各自命中一次）。控制實例 state.orb 存爆炸位置與 10 秒再按窗口，光梭 state.shuttle 照自己的生命週期飛。
 * 再按：在光梭目前位置爆炸，光梭不刪除、繼續造成路徑傷害；沒手動引爆而回程結束 → 自動爆炸一次；10 秒到只結束控制（不爆炸）。
 */
export const etherLoop = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    hero.dir = aimAngle(hero);
    skill.state.autoHit = []; // 星座「星爆」：這次施放已經自動爆炸過的敵人 id（純資料，多人同步會複製）
    if (p.star?.dash) { etherDash(world, hero, skill, slot); return; } // 星座「以太突進」：不發射乙太，改為衝刺
    cast(world, hero, skill, slot, p.channel, "etherLoop", (w) => {
      const dir = (hero.dir = aimAngle(hero));
      const x = hero.x + Math.cos(dir) * p.startFront, y = hero.y + Math.sin(dir) * p.startFront;
      let proj = null;
      proj = skillProjectile(w, hero, skill, { x, y, dir, speed: p.speed, r: p.radius, range: p.length, pierce: true, passWalls: true, dmg: p.dmg.path, fx: { quiet: true }, ...autoBlastHooks(w, hero, skill, () => proj ?? hero) });
      const st = skill.state;
      if (st.shuttle) endProj(w, shuttleProj.get(st.shuttle));
      st.shuttle = { phase: "forward" };
      shuttleProj.set(st.shuttle, proj);
      st.orb = { phase: "control", x, y, until: w.tick + ticks(p.window) };
      st.recastUntil = st.orb.until;
      castComplete(w, hero, skill);
    });
  },
  step(world, hero, skill) { (hero.action.kind === "dash" ? stepDash : stepCast)(world, hero, skill); },
  tick(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    const orb = st.orb;
    if (orb?.phase === "dash") { // 星座「以太突進」：1.5 秒再按窗口，到期在角色當下位置爆炸
      if (hero.action?.kind === "dash" && hero.action.slot === skill.slot) { orb.x = hero.x; orb.y = hero.y; }
      if (world.tick >= orb.until) { orb.x = hero.x; orb.y = hero.y; this.explode(world, hero, skill); }
      return;
    }
    if (orb && world.tick >= orb.until) { st.orb = null; st.recastUntil = 0; } // 普通模式逾時：只銷毀控制實例
    const sh = st.shuttle;
    if (!sh) return;
    const pr = shuttleProj.get(sh);
    if (!pr) { st.shuttle = null; return; } // 狀態的複本（客端的技能預演沙盒）沒有投射物實體：不處理
    if (pr?.alive && st.orb) { st.orb.x = pr.x; st.orb.y = pr.y; } // 控制實例每畫格保存光梭位置
    if (sh.phase === "forward") {
      if (pr?.alive) { pr.speed = Math.max(p.endSpeed, pr.speed - p.decel * DT); return; }
      // 去程完成：從當下位置建立追蹤施放者的回程（新的投射物＝新的命中去重）
      sh.phase = "back";
      let back = null;
      back = skillProjectile(world, hero, skill, {
        x: pr.x, y: pr.y, dir: angleTo(pr.x, pr.y, hero.x, hero.y), speed: p.backSpeed, maxSpeed: p.backMaxSpeed, accel: p.backAccel,
        r: p.radius, range: 80, pierce: true, passWalls: true, homingId: hero.id, turnRate: 25, dmg: p.dmg.path,
        ...autoBlastHooks(world, hero, skill, () => back ?? hero),
      });
      shuttleProj.set(sh, back);
      return;
    }
    if (pr?.alive && dist(pr.x, pr.y, hero.x, hero.y) > hero.r + 0.5) return;
    // 回程碰到施放者（或失效）→ 銷毀；控制還在（沒手動引爆過）就走同一個引爆流程
    if (pr?.alive) { st.orb && (st.orb.x = pr.x, st.orb.y = pr.y); endProj(world, pr); }
    st.shuttle = null;
    if (st.orb) this.explode(world, hero, skill);
  },
  recast(world, hero, skill) {
    const orb = skill.state.orb;
    if (orb?.phase === "dash") { orb.x = hero.x; orb.y = hero.y; } // 以太突進：再按在角色「當下」位置爆炸（規格 OnUse 設成施放者位置）
    this.explode(world, hero, skill);
  },
  explode(world, hero, skill) {
    const st = skill.state;
    const orb = st.orb;
    st.orb = null;
    st.recastUntil = 0;
    if (!orb) return;
    etherBlast(world, hero, skill, orb.x, orb.y, 1);
  },
};

/**
 * 星絲牽引的爆炸（規格 Explode(ratio)）：半徑 explodeRadius、1.8 AP × ratio 光、定身；範圍內恰好一個敵人時傷害 +75% 並暴擊。
 * 參數在呼叫當下讀：星座的爆炸範圍（廣爆）、爆炸傷害（無縛之觸）一起生效。命中標 part "explode"（廣爆的減冷卻只算爆炸）。
 */
function etherBlast(world, hero, skill, x, y, ratio) {
  const p = skill.params;
  const shape = { kind: "circle", x, y, r: p.explodeRadius };
  const single = victimsIn(world, hero, shape).length === 1; // 範圍查詢恰好只有一個合格敵人
  strike(world, hero, skill, shape, { ...p.dmg.explode, ap: p.dmg.explode.ap * ratio, amp: single ? p.singleAmp : 0, critFlag: single }, {
    each: () => ({ tags: { part: "explode" } }),
    // 先結束既有束縛再建立（持續時間重新算 3 秒）；無縛之觸（root 0）：既不解除也不施加定身
    onHit: p.root ? (t) => { if (t.statuses?.root) t.statuses.root.until = world.tick; applyStatus(world, t, "root", { duration: p.root, source: hero }); } : undefined,
  });
}

/**
 * 星座「星爆」（Se_Star_Yubar_F_EI_AutoExplosion）：路徑傷害（光梭、以太突進的衝刺）打中光層數 ≥ autoNeed 的敵人時，
 * 每次施放每個敵人一次，在光梭（衝刺模式＝角色）當下位置引發 autoRatio 倍的爆炸（不消耗再按）。
 * 回傳給 skillProjectile／strike 的 each／onHit：each 在這一下加光層之前判斷層數，onHit 命中後才引爆。沒裝星＝空物件。
 */
function autoBlastHooks(world, hero, skill, posOf) {
  const st = skill.params.star;
  if (!st?.autoExplode) return {};
  let armed = null;
  return {
    each: (t) => {
      const list = (skill.state.autoHit ??= []);
      if (!list.includes(t.id) && elementStacks(t, "light") >= st.autoNeed) { list.push(t.id); armed = t.id; }
      return undefined;
    },
    onHit: (t) => {
      if (armed !== t.id) return;
      armed = null;
      const at = posOf();
      if (hero.alive) etherBlast(world, hero, skill, at.x, at.y, st.autoRatio);
    },
  };
}

/**
 * 星座「以太突進」（Se_Star_Yubar_F_EI_DashNoProjectile → Ai_Star_Yubar_F_EI_DashNoProjectile_Dash：9 格、0.4 秒、不可阻擋）：
 * 往游標方向衝刺，碰到的敵人受乙太路徑傷害（光）；1.5 秒內再按（或逾時）在衝刺終點引爆，爆炸照原本規則。
 * 衝刺判定寬度＝乙太碰撞半徑×2（本作假設）。
 */
function etherDash(world, hero, skill, slot) {
  const p = skill.params, st = p.star;
  const dir = hero.dir, hit = new Set();
  holdUnstoppable(hero, skill.def.id);
  const auto = autoBlastHooks(world, hero, skill, () => hero); // 星爆：衝刺模式在角色位置爆炸
  const sweep = (w) => {
    const shape = { kind: "circle", x: hero.x, y: hero.y, r: p.radius + hero.r };
    strike(w, hero, skill, shape, p.dmg.path, { filter: (t) => !hit.has(t.id), each: auto.each, onHit: (t) => { hit.add(t.id); auto.onHit?.(t); }, fx: { quiet: true } });
  };
  dashAction(world, hero, skill, slot, dir, st.dash, st.dashTime ?? 0.4, {
    ease: (x) => x, onTick: sweep,
    onEnd: (w) => { sweep(w); releaseUnstoppable(w, hero, skill.def.id); castComplete(w, hero, skill); },
  });
  for (const fn of hero.hooks.onDisplace) fn(world, hero, { kind: "dash", dir, distance: st.dash });
  const s = skill.state;
  if (s.shuttle) { endProj(world, shuttleProj.get(s.shuttle)); s.shuttle = null; }
  s.orb = { phase: "dash", proj: null, x: hero.x, y: hero.y, until: world.tick + ticks(st.window ?? 1.5) };
  s.recastUntil = s.orb.until;
}

/** 星體目前半徑（規格：基礎半徑 × scaleCurve(q)，非線性）。 */
export const novaRadius = (p, q) => p.baseRadius * curveAt(p.scaleCurve, q);

/** 碎穹耀（規格 skill.0084）：在游標處生成星體並吟唱（可移動、可迴避，不能普攻與施放）；再按或 3 秒到引爆。冷卻鎖到引爆。 */
export const novaBurst = {
  // 星體還在就不能再放（規格 lockCastUntilKilled；遠星多了充能、自爆星不鎖冷卻時也一樣：同時只有一顆星體，假設）
  canUse: (world, hero, skill) => skillReady(world, skill) && !skill.state.star,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const st = skill.state;
    if (p.star?.autoBurst) startCooldown(world, skill, p.cooldown); // 自爆星：規格 lockCooldownUntilKilled＝false，冷卻從施放開始算
    else if (skill.maxCharges > 1) st.chargeLock = true; // 遠星的額外充能：引爆時才扣一格充能、開始補充（lockCooldown 不處理充能）
    else lockCooldown(world, skill, p.maxChannel);
    const pt = aimPoint(hero, p.range);
    st.star = { x: pt.x, y: pt.y, charge: 0, until: world.tick + ticks(p.maxChannel), nextZone: 0, amp: 0 };
    if (p.star?.nextAmp) { st.star.amp = st.starNextAmp ?? 0; st.starNextAmp = 0; } // 連星：上一次累積的傷害加成，這次用掉
    if (p.star?.pull) novaPull(world, hero, skill, pt); // 引力星
    // 星座「自爆星」（SN_AutoExplosion）：沒有吟唱、不能再按引爆，蓄滿自動爆炸
    if (!p.star?.autoBurst) {
      st.recastUntil = st.star.until;
      hero.action = { kind: "charge", slot, t: 0, allowMove: true, cancelableByDodge: true, nova: true, botRelease: ticks(p.chargeFull) };
    }
    refillDodge(hero);
    emitFx(world, skill, "cast", { x: pt.x, y: pt.y, dir: pt.dir });
    castComplete(world, hero, skill);
  },
  step(world, hero, skill) {
    const a = hero.action;
    a.t++;
    if (!skill.state.star) hero.action = null;
  },
  tick(world, hero, skill) {
    const p = skill.params;
    const s = skill.state.star;
    if (!s) return;
    // 蓄力速度隨技能急速提升（規格：Memory Haste）
    s.charge = Math.min(1, s.charge + DT / p.chargeFull / cooldownMultiplier(skill));
    const r = novaRadius(p, s.charge);
    for (const t of enemiesOf(world, hero.team)) if (!t.unstoppable && dist(t.x, t.y, s.x, s.y) <= r + t.r) applyStatus(world, t, "slow", { duration: p.slowTime, amount: p.slow, source: hero });
    if (world.tick >= s.nextZone) { s.nextZone = world.tick + 20; emitFx(world, skill, "zone", { shape: { kind: "circle", x: s.x, y: s.y, r }, seconds: 0.4 }); }
    if (world.tick >= s.until || (p.star?.autoBurst && s.charge >= 1)) this.explode(world, hero, skill);
  },
  recast(world, hero, skill) {
    if (skill.state.star) refillDodge(hero); // 規格：主動再按時補滿迴避充能（到期引爆不補）
    this.explode(world, hero, skill);
  },
  explode(world, hero, skill) {
    const p = skill.params;
    const s = skill.state.star;
    skill.state.star = null;
    skill.state.recastUntil = 0;
    if (hero.action?.nova) hero.action = null;
    if (skill.state.chargeLock) { skill.state.chargeLock = false; if (s) startCooldown(world, skill, p.cooldown); } // 多充能：扣一格、開始補充
    else releaseCooldownLock(world, skill); // 實例銷毀：開始算冷卻
    if (!s) return;
    const k = s.charge > p.grace ? 1 : s.charge; // q 嚴格大於 0.92 補成 1（只影響傷害與暴擊）
    const r = novaRadius(p, s.charge); // 規格：範圍用當下實際大小，補滿 q 不會先放大場地
    strike(world, hero, skill, { kind: "circle", x: s.x, y: s.y, r }, { ...p.dmg.burst, ap: p.dmg.burst.ap * lerp(1, p.maxMult, k) * (1 + (s.amp ?? 0)), critFlag: k > 0.99 }, { each: () => ({ hitstop: 0.04 + 0.06 * k }) });
  },
};

/**
 * 星座「引力星」（Se_Star_Yubar_F_SN_PullEnemy → aux_0008）：施放 pullDelay 秒後，落點 pullRadius 內不是不可阻擋的敵人
 * 被擊飛並在 pullTime 秒內拉到中心附近（半徑 pullJitter 內的隨機點）。用模擬亂數。
 */
function novaPull(world, hero, skill, pt) {
  const st = skill.params.star;
  schedule(world, st.pullDelay, (w) => {
    if (!hero.alive) return;
    emitFx(w, skill, "proc", { x: pt.x, y: pt.y, shape: { kind: "circle", x: pt.x, y: pt.y, r: st.pullRadius }, seconds: st.pullTime }); // 拉近的內爆特效（配方 proc）
    for (const t of enemiesOf(w, hero.team)) {
      // 不可阻擋、免控（本作用 mass ≥ 50 表示，同 combat.js 擊退）的不受影響
      if (!t.alive || t.unstoppable || castUnstoppable(t) || (t.mass ?? 1) >= 50 || dist(t.x, t.y, pt.x, pt.y) > st.pullRadius + t.r) continue;
      const a = nextFloat(w.rng) * Math.PI * 2, rr = Math.sqrt(nextFloat(w.rng)) * st.pullJitter;
      const tx = pt.x + Math.cos(a) * rr, ty = pt.y + Math.sin(a) * rr, d = dist(t.x, t.y, tx, ty);
      applyStatus(w, t, "stun", { duration: st.pullTime, source: hero }); // 擊飛期間不能行動（本作以暈眩表示擊飛）
      if (d > 0.01) t.knock = { dir: angleTo(t.x, t.y, tx, ty), remaining: d, speed: d / st.pullTime };
    }
  });
}

/** 崩星幕（規格 skill.0094，終極）：12 秒護盾＋法力加成；期間再按 3 次降下落擊（用完不提早結束增益）。冷卻鎖到增益結束。 */
export const starCataclysm = {
  ...ready,
  use(world, hero, skill) {
    const p = skill.params;
    lockCooldown(world, skill, p.duration);
    const st = skill.state;
    st.until = world.tick + ticks(p.duration);
    st.uses = 0;
    st.nextUse = world.tick + ticks(p.reuseGap);
    st.recastUntil = st.until;
    addShield(world, hero, p.shieldAp * hero.stats.abilityPower * growth(skill, 1), p.duration);
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
    castComplete(world, hero, skill);
  },
  // 再按要等多久（只給 HUD 看，src/ui/hud.js；回傳 { at：可以再按的 tick, total：這段等待的總 tick }）
  recastWait: (world, hero, skill) => ({ at: skill.state.nextUse ?? 0, total: ticks(skill.params.reuseGap) }),
  recast(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    if (world.tick < (st.nextUse ?? 0) || st.uses >= p.reuses) return;
    st.uses++;
    st.nextUse = world.tick + ticks(p.reuseGap);
    if (st.uses >= p.reuses) st.recastUntil = 0;
    const pt = aimPoint(hero, p.range);
    const n = p.meteors, last = p.delay + (n - 1) * p.meteorGap;
    // 預警不是範圍實體發的，要自己收（原本寫 areaId 0、沒有人收 → 圈圈永久留在地上）。編號：每個 tick、每位英雄各一個，不跟別的預警撞。
    const teleId = -500000000 - world.tick * 4 - Math.max(0, world.heroes?.indexOf(hero) ?? 0);
    emit(world, "telegraph", { areaId: teleId, sourceId: hero.id, shape: { kind: "circle", x: pt.x, y: pt.y, r: p.radius }, style: "hero", clock: "world", startTick: world.tick, hitTick: world.tick + ticks(last) });
    // 使用者指示（2026-11-30）：總傷害不變、分 3 下，每一下對上一顆落星（fall＝那顆星開始落下，meteorLead 秒後著地＝strike）
    for (let i = 0; i < n; i++) {
      const at = p.delay + i * p.meteorGap;
      schedule(world, Math.max(0, at - p.meteorLead), (w) => { if (hero.alive) emitFx(w, skill, "fall", { x: pt.x, y: pt.y, seconds: p.meteorLead }); });
      schedule(world, at, (w) => {
        if (!hero.alive) return;
        // 每下 1/n 的係數；觸發係數只給第一下（規格是一次命中，觸發次數不變；假設）
        strike(w, hero, skill, { kind: "circle", x: pt.x, y: pt.y, r: p.radius }, { ...p.dmg.meteor, ap: p.dmg.meteor.ap / n, proc: i === 0 ? p.dmg.meteor.proc : 0 }, {
          each: () => ({ hitstop: 0.06, tags: { unblockable: true } }), // 規格：不擊退、不派額外攻擊效果
          onHit: (t) => applyStatus(w, t, "stun", { duration: p.stun, source: hero }),
        });
      });
    }
    if (p.star?.burnField && p.dmg.burn) meteorBurn(world, hero, skill, pt, p.delay); // 星座「焦土」：第一顆落地時留下灼場
    schedule(world, last, (w) => emit(w, "telegraph.cancel", { areaId: teleId })); // 最後一顆落地後收掉（英雄中途倒下也收）
  },
  tick(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    // 星座「星墜之力」（CC_IncreaseAD）：改加攻擊力百分比，並給同樣百分比的攻擊速度（規格 DoHaste(bonusApPercent)）
    const stat = p.star?.adInstead ? "attackDamage" : "abilityPower", key = p.star?.adInstead ? "cataclysmAd" : "cataclysmAp";
    const raw = p.apBase + p.apPerLevel * skill.level;
    const had = hero[key] ?? 0;
    const want = st.until > world.tick ? ((hero.stats[stat] - had) * raw) / 100 : 0;
    if (Math.abs(want - had) > 1e-6) { hero.stats[stat] += want - had; hero[key] = want; }
    if (p.star?.adInstead && st.until > world.tick) addBuff(world, hero, "attackSpeed", raw / 100, 0.1, { key: "cataclysmHaste" });
  },
};

/**
 * 星座「焦土」（Se_Star_Yubar_F_CC_DamageOverTime → Ai_R_Cataclysm_Meteor_Burn）：落點留下灼場，
 * 落地後每 burnInterval 秒一次、共 burnTicks 次，對半徑 burnRadius 內所有敵人造成 p.dmg.burn（光、持續傷害、不暈眩）。
 * 規格每顆落星各留一個；本作一次再按＝分 3 顆的同一擊（總係數不變），所以一次再按只留一個灼場（假設）。
 */
function meteorBurn(world, hero, skill, pt, impactAt) {
  const st = skill.params.star, n = Math.round(st.burnTicks), gap = st.burnInterval, r = st.burnRadius;
  schedule(world, impactAt, (w) => { if (hero.alive) emitFx(w, skill, "zone", { shape: { kind: "circle", x: pt.x, y: pt.y, r }, seconds: n * gap }); });
  for (let k = 1; k <= n; k++) {
    schedule(world, impactAt + k * gap, (w) => {
      if (!hero.alive) return;
      strike(w, hero, skill, { kind: "circle", x: pt.x, y: pt.y, r }, skill.params.dmg.burn, { each: () => ({ tags: { dot: true } }), fx: { quiet: true } });
    });
  }
}

/** 減冷卻（cutCooldown）；單充能迴避（折光躍等）的補充計時在 rechargeAt，也一起減。 */
function cutSkillCooldown(world, sk, seconds) {
  cutCooldown(world, sk, seconds);
  if (sk.maxCharges <= 1 && sk.rechargeAt > world.tick) sk.rechargeAt = Math.max(world.tick, sk.rechargeAt - ticks(seconds));
}

/** 寂星定（規格 skill.0125）：1 秒（可移動、不能普攻與施放）：無敵、不受碰撞、移速 +40%；其他技能（含迴避、不含普攻）冷卻分 4 次共減 (3+0.5L) 秒。冷卻鎖到狀態結束。 */
export const stillBreath = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    lockCooldown(world, skill, p.duration);
    const duration = ticks(p.duration);
    if (p.star?.noInvul) { // 星座「靜盾」：不無敵、不穿身，改為不可阻擋，並得到持續整段狀態的最大生命護盾
      grantUnstoppable(world, hero, p.duration);
      addShield(world, hero, hero.maxHp * p.star.shieldRatio, p.duration);
    } else {
      hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + duration);
      hero.dodgeInvuln = false;
      hero.phasing = true;
    }
    addBuff(world, hero, "moveSpeed", p.speedBonus, p.duration, { key: "stillBreath" });
    hero.action = { kind: "channel", slot, t: 0, duration, allowMove: true };
    const total = p.cutBase + p.cutPerLevel * skill.level;
    for (let i = 0; i < p.ticks; i++) {
      schedule(world, (i * p.duration) / p.ticks, (w) => {
        const h = w.hero ?? hero; // 規格：每輪對除本技能以外的 SkillTrigger（Q/W/E/R＋迴避；普攻不是）各減 total/ticks 秒
        for (const s of [...ACTIVE, "movement"]) if (s !== skill.slot && h.skills[s]) cutSkillCooldown(w, h.skills[s], total / p.ticks);
        if (p.star?.cutEssences) cutGemCooldowns(w, h, total / p.ticks); // 星座「靜心」：所有精粹的冷卻也減同樣秒數
      });
    }
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
    castComplete(world, hero, skill);
  },
  step(world, hero) {
    const a = hero.action;
    a.t++;
    if (a.t >= a.duration) { hero.action = null; hero.phasing = false; }
  },
};

/** 異質核：施放記憶／迴避／終極疊層，下一次普攻消耗全部層數在目標處爆炸。 */
export const exoticCore = {
  ...passive,
  init(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    st.stacks = st.stacks ?? 0;
    const add = (w, h, n) => {
      if (st.stacks >= p.maxStacks) return;
      st.stacks = Math.min(p.maxStacks, st.stacks + n); // 規格 autoDecay 0：不會自動消失
      emitFx(w, skill, "stack", { x: h.x, y: h.y, stacks: st.stacks });
    };
    hero.hooks.onCast.push((w, h, sk) => { if (ACTIVE.includes(sk.slot)) add(w, h, sk.ultimate ? p.ultStacks : 1); });
    hero.hooks.onDodge.push((w, h) => add(w, h, p.dodgeStacks));
    hero.hooks.onBasicFire.push((w, h, info) => {
      if (info.extra || st.stacks <= 0) return;
      const n = st.stacks;
      st.stacks = 0;
      // 落點：普攻方向上 aimRadius 寬、到游標距離內的第一個敵人，否則游標點（規格 SphereCast）
      const range = Math.min(dist(h.x, h.y, h.input.ax, h.input.ay), h.skills.basic.params.range ?? 7);
      const ex = h.x + Math.cos(info.dir) * range, ey = h.y + Math.sin(info.dir) * range;
      let pt = { x: ex, y: ey }, best = Infinity;
      for (const t of enemiesOf(w, h.team)) {
        if (!segmentHitsCircle(h.x, h.y, ex, ey, t.x, t.y, t.r + p.aimRadius)) continue;
        const d2 = dist2(h.x, h.y, t.x, t.y);
        if (d2 < best) { best = d2; pt = { x: t.x, y: t.y }; }
      }
      const scale = lerp(p.scaleMin, 1, n / p.maxStacks) * (1 + Math.min((skill.level - 1) * p.scaleAmpPerLevel, p.scaleAmpMax));
      h.skills.basic.cooldownUntil = w.tick + ticks(p.attackCooldown);
      h.skills.basic.cooldownTotal = ticks(p.attackCooldown);
      schedule(w, dist(h.x, h.y, pt.x, pt.y) / 200, (w2) => { // 規格投射物 200 格／秒
        if (!h.alive) return;
        strike(w2, h, skill, { kind: "circle", x: pt.x, y: pt.y, r: p.baseRadius * scale }, { ...p.dmg.blast, ap: p.dmg.blast.ap * n });
      });
    });
  },
};

/** 聚界心（規格 skill.0025）：施放記憶或移動技能後 3 秒（重設）加攻擊力 10L 並重置普攻；普攻命中主目標後串到半徑 5.5 內最多 2 個敵人（強度 0.5 的普攻命中）。 */
export const starConvergence = {
  ...passive,
  init(world, hero, skill) {
    const p = skill.params;
    const st = skill.state;
    const empower = (w, h) => { st.until = w.tick + ticks(p.duration); h.skills.basic.cooldownUntil = 0; emitFx(w, skill, "buff", { x: h.x, y: h.y, seconds: p.duration }); };
    hero.hooks.onCast.push((w, h, sk) => { if (ACTIVE.includes(sk.slot)) empower(w, h); });
    hero.hooks.onDodge.push((w, h) => empower(w, h));
    hero.hooks.onBasicHit.push((w, h, target, info) => {
      if (!(st.until > w.tick) || info.extra || info.chained) return;
      const used = [target];
      let from = target;
      for (let i = 0; i < p.chains; i++) {
        let next = null, best = p.chainRange ** 2;
        for (const e of enemiesOf(w, h.team)) { if (used.includes(e)) continue; const d2 = dist2(from.x, from.y, e.x, e.y); if (d2 <= best) { best = d2; next = e; } }
        if (!next) break;
        used.push(next);
        emitFx(w, skill, "proc", { x: from.x, y: from.y, dir: angleTo(from.x, from.y, next.x, next.y), distance: Math.sqrt(best) });
        dealDamage(w, {
          source: h, target: next, base: h.stats.attackDamage * p.chainStrength, type: "physical", forceCrit: !!info.crit,
          tags: { basic: true, primary: false, effect: p.chainStrength, chained: true }, dir: angleTo(from.x, from.y, next.x, next.y), proc: p.chainStrength,
        });
        from = next;
      }
    });
  },
  tick(world, hero, skill) {
    const p = skill.params;
    const want = skill.state.until > world.tick ? p.adPerLevel * skill.level : 0;
    const had = hero.convergenceAd ?? 0;
    if (want !== had) { hero.stats.attackDamage += want - had; hero.convergenceAd = want; }
  },
};
