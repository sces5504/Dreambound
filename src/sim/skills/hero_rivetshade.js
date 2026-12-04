// 鉚影 Rivetshade（規格 hero.0004，docs/spec/HEROES.md）的技能處理器。呼叫者：skills/index.js 登錄。
//   被動：鋒勢 edgeMomentum（skill.0034）、風痕 windScar（skill.0140）——規格 HUSK_TRAITS.md
//   Q：交鋒 crossEdge（skill.0080）、墨釘 inkNail（skill.0148）——規格 HUSK_Q.md
//   R：斷潮架式 tideStance（skill.0090）、霧遁 mistVeil（skill.0152）——規格 HUSK_R.md
//   普攻用 meleeBasic（60° 楔形）；迴避「影步」用 dodgeDash（keepFacing、重置普攻）。
// 傷害係數在 content/skills_rivetshade.js 的 params.dmg；命中範圍用 skill_kit（自動有特效）。
// 2026-11-30 必做核對（A 組）依規格重做，差異見 docs/batches/required_audit_a.md。

import { grantUncollidable } from "../uncollidable.js";
import { ticks, enemiesOf, findEntity, moveEntity, schedule, emit } from "../world.js";
import { dist, angleTo, dist2, rectHitsCircle } from "../geometry.js";
import { heal, dealDamage } from "../combat.js";
import { addBuff } from "../essences.js";
import { aimAngle, currentAttackSpeed } from "../hero.js";
import { startCooldown, castComplete, cutCooldownRatio, cutCooldownMaxRatio, growth, specDamage, skillDamage } from "./skill_common.js";
import { spawnProjectile } from "../projectiles.js";
import { ready, cast, stepCast, strike, skillProjectile, emitFx, dashAction, stepDash, grantUnstoppable, setOwner } from "./skill_kit.js";

const displace = (world, hero, kind) => { for (const fn of hero.hooks.onDisplace) fn(world, hero, { kind }); };
/** 迴避回復 1 次充能（規格 ResetCooldown＝ByRatio(1)：減一整格最大冷卻、剩的帶到下一格 → 等於多 1 充能、正在充的那格進度不變）。 */
function refundDodgeCharge(world, hero) {
  const mv = hero.skills.movement;
  if (!mv || !mv.rechargeAt || mv.charges >= mv.maxCharges) return;
  mv.charges++;
  if (mv.charges >= mv.maxCharges) mv.rechargeAt = 0;
}
/** 迴避冷卻 −seconds 秒（只縮正在充的那一格）。 */
function cutDodgeSeconds(world, hero, seconds) {
  const mv = hero.skills.movement;
  if (!mv?.rechargeAt) return;
  mv.rechargeAt -= Math.min(Math.max(0, mv.rechargeAt - world.tick), ticks(seconds));
}
const easeOutQuart = (t) => 1 - (1 - t) ** 4;

/** 鉚影的「強制暴擊」狀態：建立或刷新 seconds 秒，暴擊普攻發射時消耗（規格 HUSK_TRAITS）。 */
function grantForcedCrit(world, hero, seconds) {
  hero.critWindowUntil = Math.max(hero.critWindowUntil ?? 0, world.tick + ticks(seconds));
  if (!hero.critWindowConsumer) {
    hero.critWindowConsumer = true;
    hero.hooks.onBasic.push((w, h, info) => { if (info.crit && h.critWindowUntil > w.tick) h.critWindowUntil = 0; });
  }
}

/** 鋒勢的攻擊力加成（規格 killingFlowStats）：超額攻速百分點 × 轉換係數 × (1 + 額外 AD%×0.01)。 */
export const edgeMomentumGain = (excessSpeed, ratio, bonusAdPct = 0) => (excessSpeed > 0 ? excessSpeed * 100 * ratio * (1 + bonusAdPct * 0.01) : 0);

/** 鋒勢：攻速上限 1，超過的百分點 ×0.5（g×0.75）轉成攻擊力；瞬移或友方位移重置普攻並給 5 秒強制暴擊；擊殺首領回復 2 AD（g×0.5）。 */
export const edgeMomentum = {
  init(world, hero, skill) {
    const p = skill.params;
    hero.attackSpeedCap = 1;
    skill.state.applied = 0;
    hero.hooks.onDisplace.push((w, h) => {
      h.skills.basic.cooldownUntil = 0;
      grantForcedCrit(w, h, p.critWindow);
      emitFx(w, skill, "proc", { x: h.x, y: h.y });
    });
    hero.hooks.onKill.push((w, h, target) => { if (target.boss) heal(w, h, specDamage(h, skill, p.bossHeal), "edgeMomentum"); });
  },
  tick(world, hero, skill) {
    const p = skill.params, st = skill.state;
    currentAttackSpeed(world, hero); // 更新 attackSpeedExcess
    const gain = edgeMomentumGain(hero.attackSpeedExcess ?? 0, p.convert * growth(skill, p.convertM), hero.bonusAdPct ?? 0);
    hero.stats.attackDamage += gain - st.applied;
    st.applied = gain;
    hero.edgeMomentumAd = gain;
  },
};

/**
 * 風痕：瞬移或友方位移 → 重置普攻並給 4 秒強制暴擊。使用迴避（Movement 槽）→ 4 秒內下一次普攻換成「前衝斬」（用一次就結束）：
 * 射程 8、冷卻 1.2、零頻道；沿朝向 0.25 秒（EaseOutQuart）衝 8.5 格，0.15 秒不可碰撞＋0.25 秒不可阻擋；
 * 矩形 3×8.5（前移 4.25）：普攻主目標 1 AD（攻擊效果 1）、其他 0.5（0.5），每擊再追加 0.75 AD 物理暗屬性並回復 0.11 AD（g×0.5）。
 */
export const windScar = {
  init(world, hero, skill) {
    const p = skill.params;
    hero.hooks.onDisplace.push((w, h, info) => {
      h.skills.basic.cooldownUntil = 0;
      grantForcedCrit(w, h, p.critWindow);
      if (info.kind === "movement") {
        h.basicOverride = { until: w.tick + ticks(p.duration), handler: windScarBasic(skill) };
        emitFx(w, skill, "buff", { x: h.x, y: h.y, seconds: p.duration });
      }
    });
  },
};
function windScarBasic(skill) {
  const p = skill.params;
  return {
    canUse: (world, hero, basic) => world.tick >= basic.cooldownUntil,
    use(world, hero, basic, slot) {
      const speed = currentAttackSpeed(world, hero);
      const dir = (hero.dir = aimAngle(hero));
      basic.cooldownUntil = world.tick + Math.max(2, Math.round(ticks(p.cooldown) / speed));
      basic.cooldownTotal = basic.cooldownUntil - world.tick;
      const crit = hero.critWindowUntil > world.tick;
      for (const fn of hero.hooks.onBasic) fn(world, hero, { dir, crit, index: hero.combo.index });
      hero.basicOverride = null; // 規格：替換普攻完成後清除（用一次）
      const sx = hero.x, sy = hero.y;
      grantUncollidable(world, hero, ticks(p.uncollidable)); // 規格 Ai_D_ScarOfTheWind_DashAtk：不可碰撞（不是無敵）
      grantUnstoppable(world, hero, p.unstoppable);
      // 判定：零頻道，矩形從起點向前（假設：建立當下判定，角色同時衝過去）
      const shape = { kind: "rect", x: sx, y: sy, dir, offset: p.length / 2, length: p.length, width: p.width };
      emitFx(world, skill, "strike", { shape });
      const victims = enemiesOf(world, hero.team).filter((e) => rectHitsCircle(sx, sy, dir, p.length / 2, p.length, p.width, e.x, e.y, e.r))
        .sort((a, b) => dist2(sx, sy, a.x, a.y) - dist2(sx, sy, b.x, b.y));
      victims.forEach((t, i) => {
        const ratio = i === 0 ? p.mainRatio : p.otherRatio;
        dealDamage(world, { source: hero, target: t, base: hero.stats.attackDamage * ratio, type: "physical", forceCrit: crit, dir, proc: 1, hitstop: 0.04,
          tags: { basic: true, heavy: crit, primary: i === 0, effect: ratio, skill: "windScar" } });
        const r = dealDamage(world, { source: hero, target: t, base: specDamage(hero, skill, p.dmg.slash), type: "physical", element: "dark", dir, proc: p.dmg.slash.proc,
          tags: { skill: "windScar", effect: 0, slot: "identity" } });
        if (r) heal(world, hero, specDamage(hero, skill, p.heal), "windScar");
      });
      dashAction(world, hero, skill, slot, dir, p.length, p.dashTime, { ease: easeOutQuart });
    },
    step: stepDash,
  };
}

/** 交鋒：每次普攻開始切換型態。衝刺型：0.1 秒衝 6 格（0.35 秒不可碰撞＋不可阻擋），沿路 1.5×2 矩形每目標一次，首次命中縮減冷卻 0.35；
 *  旋轉型：0.6 秒無敵準備（速度 +100% 衰減）後 r4.3 旋斬，依命中數縮減冷卻 min(0.15×數量, 0.6)，斬後 −50% 速度 0.5 秒。 */
export const crossEdge = {
  ...ready,
  init(world, hero, skill) {
    skill.state.form = "dash";
    hero.hooks.onBasic.push((w) => {
      if (skill.params.star?.blueOnly) return; // 鎖定藍形態時暫停互換
      skill.state.form = skill.state.form === "dash" ? "spin" : "dash";
      emitFx(w, skill, "form", { x: hero.x, y: hero.y, form: skill.state.form });
    });
  },
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    const dir = (hero.dir = aimAngle(hero));
    if (p.star?.blueOnly) { startBlueCharge(world, hero, skill, slot); return; } // 星座「藍之型」：只有旋轉型，改成蓄力
    if (skill.state.form === "dash") {
      const hitIds = [];
      let refunded = false;
      grantUncollidable(world, hero, ticks(p.dashProtect)); // 規格 Ai_Q_Laceration_Dash：不可碰撞＋不可阻擋 0.35 秒（不是無敵）
      grantUnstoppable(world, hero, p.dashProtect);
      const sweep = (w) => {
        for (const t of enemiesOf(w, hero.team)) {
          if (hitIds.includes(t.id) || !rectHitsCircle(hero.x, hero.y, dir, 0, p.dashLength, p.dashWidth, t.x, t.y, t.r)) continue;
          hitIds.push(t.id);
          const r = strike(w, hero, skill, { kind: "circle", x: t.x, y: t.y, r: t.r + 0.1 }, p.dmg.dash, { filter: (x) => x === t, dir, fx: { quiet: true } });
          if (r.length && !refunded) { refunded = true; cutCooldownMaxRatio(w, skill, p.dashCut); }
        }
      };
      if (p.star?.resetDodgeOnDash) refundDodgeCharge(world, hero); // 星座「交錯閃」：只有衝刺型（紅）才回復迴避（規格 star.0164）
      castComplete(world, hero, skill); // 施放完成＝建立實例的當下、傷害之前（規格 AbilityTrigger.OnCastComplete → OnCastCompleteBeforePrepare；B3：迴響鉚等「施放後」精華才收得到這次的命中）
      sweep(world);
      emitFx(world, skill, "strike", { shape: { kind: "rect", x: hero.x, y: hero.y, dir, offset: (p.dashDistance + p.dashLength) / 2, length: p.dashDistance + p.dashLength, width: p.dashWidth } });
      dashAction(world, hero, skill, slot, dir, p.dashDistance, p.dashTime, { ease: (x) => x, onTick: sweep });
      displace(world, hero, "dash");
    } else {
      addBuff(world, hero, "moveSpeed", p.spinSpeed / 100, p.spinWindup, { decay: true, key: "crossEdgeSpin" });
      cast(world, hero, skill, slot, p.spinWindup, "crossEdgeSpin", (w) => {
        castComplete(w, hero, skill); // 施放完成在傷害之前（B3）
        const hit = strike(w, hero, skill, { kind: "circle", x: hero.x, y: hero.y, r: p.spinRadius }, p.dmg.spin);
        cutCooldownMaxRatio(w, skill, Math.min(p.spinCutPer * hit.length, p.spinCutMax));
        if (!p.star?.noAfterSlow) addBuff(w, hero, "moveSpeed", p.afterSlow / 100, p.afterSlowTime, { decay: true, key: "crossEdgeSpin" }); // 星座「疾交錯」：斬後不減速（selfSlowAmount 0）
        hero.skills.basic.cooldownUntil = Math.max(hero.skills.basic.cooldownUntil, w.tick + ticks(p.afterBasicBlock));
      });
      if (!p.star?.noInvul) { // 星座「疾交錯」：旋斬前搖不再無敵（規格 disableInvul）
        hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + ticks(p.spinWindup));
        hero.dodgeInvuln = false;
      }
    }
  },
  step(world, hero, skill) {
    if (hero.action.crossBlue) { if (++hero.action.t >= hero.action.max) releaseBlue(world, hero, skill); return; }
    (hero.action.kind === "dash" ? stepDash : stepCast)(world, hero, skill);
  },
  recast(world, hero, skill) { releaseBlue(world, hero, skill); }, // 只有「藍之型」會設 recastUntil
};


/**
 * 星座「藍之型」（Se_Star_Husk_F_LA_BlueFormOnly）：旋轉型的無敵起手 +50%，可移動地蓄力（最多 chargeTime 秒，「疾交錯」再 ×(1−chargeCut)）；
 * 蓄力期間跟一般旋轉型一樣速度 +100%（隨時間衰減）。規格蓄力時另有 30% 自身緩速——使用者規則「招式不影響移動」優先，不做。
 * 再按（＝放開按鍵；輸入層 src/input/input.js 在放開時送出）提早結束無敵並立刻旋斬；蓄越久範圍越大（最多 +20%）。
 */
function startBlueCharge(world, hero, skill, slot) {
  const p = skill.params, st = p.star;
  const chargeSec = (st.chargeTime ?? 1) * (1 - (st.chargeCut ?? 0));
  const max = ticks(chargeSec);
  const invuln = st.noInvul ? 0 : ticks(p.spinWindup * (1 + (st.invulnAdd ?? 0)));
  hero.action = { kind: "charge", slot, t: 0, allowMove: true, max, botRelease: max, crossBlue: true };
  skill.state.recastUntil = world.tick + max + 1;
  skill.state.blueInvulnUntil = world.tick + invuln;
  if (invuln > 0) {
    hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + invuln);
    hero.dodgeInvuln = false;
  }
  addBuff(world, hero, "moveSpeed", p.spinSpeed / 100, chargeSec, { decay: true, key: "crossEdgeSpin" });
  emitFx(world, skill, "charge", { x: hero.x, y: hero.y, seconds: max / 60 });
}
function releaseBlue(world, hero, skill) {
  const p = skill.params;
  const a = hero.action?.crossBlue && hero.action.slot === skill.slot ? hero.action : null;
  const k = a ? Math.min(1, a.t / a.max) : 0;
  if (a) hero.action = null;
  skill.state.recastUntil = 0;
  if (skill.state.blueInvulnUntil > world.tick) hero.invulnUntil = Math.min(hero.invulnUntil, world.tick); // 提早放開：無敵提早結束
  skill.state.blueInvulnUntil = 0;
  hero.buffs = hero.buffs.filter((b) => b.key !== "crossEdgeSpin"); // 蓄力的加速跟著結束
  castComplete(world, hero, skill); // 施放完成在傷害之前（同一般旋轉型，B3）
  const hit = strike(world, hero, skill, { kind: "circle", x: hero.x, y: hero.y, r: p.spinRadius * (1 + (p.star?.chargeRange ?? 0) * k) }, p.dmg.spin);
  cutCooldownMaxRatio(world, skill, Math.min(p.spinCutPer * hit.length, p.spinCutMax)); // 規格 ByRatio：最大冷卻 × 比例
  // 規格斬後 −50% 速度 0.5 秒：使用者規則「招式不影響移動」優先，藍之型不做（一般旋轉型沿用原本的處理）
  hero.skills.basic.cooldownUntil = Math.max(hero.skills.basic.cooldownUntil, world.tick + ticks(p.afterBasicBlock));
  emitFx(world, skill, "release", { x: hero.x, y: hero.y, dir: hero.dir, power: k });
}

/**
 * 墨釘：通道 0.15 秒；穿透釘（前方 0.5 起步、長 17、半徑 0.5、速度 130、穿地形）3.4 AP 魔法暗屬性、攻擊效果 1。
 * 首次命中縮減冷卻（最大冷卻 × 0.5）；每枚第一次命中「非傷害免疫」目標 → 技能增幅 +0.05（該筆傷害之後寫入）。
 * 投射物結束時標記最後一個仍有效的命中目標 3 秒，再按：0.25 秒不可碰撞＋不可阻擋，瞬移到它身後 1.5 格（速度 60）。
 * 假設：規格的增幅在同一區域內跨房保留、旅行到新區域歸零；本作每個房間重建英雄時歸零（星座「宿印」另有跨房保留）。
 */
export const inkNail = {
  ...ready,
  init(world, hero, skill) {
    const st = skill.params.star;
    if (!st?.markAmp && !st?.markDodge) return;
    // 星座「印步」（規格 star.0162）：標記中的敵人（再施放的期限內）——受到你的暗屬性傷害 +markAmp 並視為暴擊；你對它觸發攻擊效果時迴避冷卻 −markDodge 秒
    const marked = (w, t) => t.id === skill.state.markId && skill.state.recastUntil > w.tick;
    if (st.markAmp) hero.globalHitMods.push((w, h, t, hit, element) => (element === "dark" && marked(w, t) ? { amp: st.markAmp, critFlag: true } : null));
    if (st.markDodge) hero.hooks.onAttackEffect.push((w, h, t) => { if (marked(w, t)) cutDodgeSeconds(w, h, st.markDodge); });
  },
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    hero.dir = aimAngle(hero);
    cast(world, hero, skill, slot, p.channel, "inkNail", (w) => {
      const dir = hero.dir;
      let anyHit = false, gaveAmp = false;
      const hitList = [];
      // 星座「宿印」（HighAmpMissReset）：增幅記在 starAmp（persistKeys 跨房跨區保留），完全落空就歸零。沒裝星時用原本的 amp
      const key = p.star?.persistAmp ? "starAmp" : "amp";
      skillProjectile(w, hero, skill, {
        x: hero.x + Math.cos(dir) * p.startOffset, y: hero.y + Math.sin(dir) * p.startOffset, dir, speed: p.speed, r: p.radius, range: p.length, pierce: true,
        dmg: p.dmg.nail, each: () => ({ amp: skill.state[key] ?? 0 }),
        onHit: (t, r) => {
          if (!anyHit) { anyHit = true; cutCooldownMaxRatio(w, skill, p.firstHitCut); }
          if (!gaveAmp && r) { gaveAmp = true; skill.state[key] = (skill.state[key] ?? 0) + p.ampPerHit; }
          hitList.push(t.id);
        },
      });
      // 投射物飛完：從命中記錄倒序找第一個仍有效的目標做標記
      schedule(w, p.length / p.speed + 0.02, (w2) => {
        if (p.star?.missReset && !anyHit) skill.state[key] = 0; // 飛完全程都沒打到
        // 星座「噬印」（規格 star.0161）：完全落空 → 失去最大生命 missPenalty 的純傷害（無視護盾）。無敵中不扣（也不會被當成迴避）
        if (p.star?.missPenalty && !anyHit && hero.alive && !(hero.invulnUntil > w2.tick)) {
          dealDamage(w2, { source: null, target: hero, base: hero.maxHp * p.star.missPenalty, type: "true", ignoreShield: true, procs: false, tags: { self: true } });
        }
        for (let i = hitList.length - 1; i >= 0; i--) {
          const t = findEntity(w2, hitList[i]);
          if (!t?.alive) continue;
          skill.state.markId = t.id;
          skill.state.recastUntil = w2.tick + ticks(p.markTime);
          emitFx(w2, skill, "mark", { targetId: t.id, seconds: p.markTime });
          break;
        }
      });
      castComplete(w, hero, skill);
    });
  },
  step(world, hero, skill) { (hero.action.kind === "dash" ? stepDash : stepCast)(world, hero, skill); },
  recast(world, hero, skill) {
    const p = skill.params;
    const t = findEntity(world, skill.state.markId);
    skill.state.recastUntil = 0;
    if (!t?.alive) return;
    const a = angleTo(hero.x, hero.y, t.x, t.y);
    const tx = t.x + Math.cos(a) * (t.r + p.behind), ty = t.y + Math.sin(a) * (t.r + p.behind);
    const d = dist(hero.x, hero.y, tx, ty);
    grantUncollidable(world, hero, ticks(p.blinkProtect)); // 規格：不可碰撞＋不可阻擋（不是無敵）
    grantUnstoppable(world, hero, p.blinkProtect);
    dashAction(world, hero, skill, skill.slot, a, d, Math.max(0.01, d / p.blinkSpeed), { ease: (x) => x, onEnd: () => { hero.dir = a + Math.PI; } });
    displace(world, hero, "blink");
  },
};

/** 斷潮波的前方判定（規格 stanceWaveAllowsHit）：發射方向與（目標−施放者）點積為負就跳過，零仍結算。 */
export const tideWaveAllows = (dir, hero, t) => !(Math.cos(dir) * (t.x - hero.x) + Math.sin(dir) * (t.y - hero.y) < 0);

/**
 * 斷潮架式 10 秒（終極；狀態存續時鎖施放與冷卻：架式結束才開始冷卻）：AD +(30+5L)%、普攻射程 +50%、攻速 +(20+10L)%（在鋒勢轉換之後，不受上限）、
 * 開始時迴避充能補滿並重置普攻；劍擊寬度 ×2。每次普攻射出一道暗潮波（左右交替顯示）：前方 0.5 起步、長 13、半徑 2.89、初速 50 以每秒 110 減到 5，
 * 穿透、穿地形；只打前方（點積 ≥ 0），4 AP 魔法暗屬性，不沿用普攻暴擊。
 */
export const tideStance = {
  canUse: (world, hero, skill) => world.tick >= skill.cooldownUntil && !(skill.state.activeUntil > world.tick),
  init(world, hero, skill) {
    skill.state.side = 1;
    const star = skill.params.star;
    if (star?.hitExtend) {
      // 星座「戰意不止」（規格 star.0154）：架式期間普攻（含暴擊與風痕突進斬）或暗潮波每造成一次傷害，架式 +hitExtend 秒（不設上限），
      // 並為裝著的每個終極技充能 ultGain（最大充能 × 比例；架式本身還沒開始充能，略過）
      hero.hooks.onHit.push((w, h, t, hit) => {
        if (!(skill.state.activeUntil > w.tick) || t.team === h.team) return;
        const wave = hit.tags?.slot === skill.slot && hit.tags?.skill === skill.def.behavior;
        if (!hit.tags?.basic && !wave && hit.tags?.skill !== "windScar") return;
        skill.state.activeUntil += ticks(star.hitExtend);
        for (const sk of Object.values(h.skills)) if (sk?.ultimate && !(sk === skill)) cutCooldownMaxRatio(w, sk, star.ultGain ?? 0);
      });
    }
    hero.hooks.onBasic.push((w, h, info) => {
      if (!(skill.state.activeUntil > w.tick)) return;
      const p = skill.params;
      skill.state.side = -skill.state.side;
      const dir = info.dir;
      const proj = spawnProjectile(w, {
        source: h, team: h.team, x: h.x + Math.cos(dir) * p.waveOffset, y: h.y + Math.sin(dir) * p.waveOffset, dir,
        speed: p.waveSpeed, maxSpeed: p.waveSpeed, accel: -p.waveDecel, minSpeed: p.waveEndSpeed, r: p.waveRadius, maxDist: p.waveLength,
        pierce: true, passWalls: true, damage: 0, style: "skill", tags: { slot: skill.slot },
        onHitRaw: (w2, t) => {
          if (!tideWaveAllows(dir, h, t)) return false; // 負值跳過這次命中回呼
          skillDamage(w2, h, skill, t, { ...p.dmg.wave, dir, origin: { x: proj.x, y: proj.y } });
          return true;
        },
      });
      proj.skillId = skill.id;
      proj.size = p.waveRadius;
      proj.waveSide = skill.state.side; // 左右交替只影響顯示
    });
  },
  use(world, hero, skill) {
    const p = skill.params, st = skill.state;
    st.activeUntil = world.tick + ticks(p.duration);
    setOwner(st, hero); // 換裝重建英雄後，新英雄沒有這些加成 → 結束時不要扣
    st.adPct = p.adBase + p.adPerLevel * skill.level;
    st.adBonus = (hero.stats.attackDamage - (hero.edgeMomentumAd ?? 0)) * st.adPct / 100;
    st.haste = (p.hasteBase + p.hastePerLevel * skill.level) / 100;
    st.rangeBonus = hero.skills.basic.params.range * p.rangeBonus;
    st.arcBonus = hero.skills.basic.params.arcDeg ?? 0; // 劍擊碰撞寬度 ×2（以扇角加倍表示）
    hero.stats.attackDamage += st.adBonus;
    hero.bonusAdPct = (hero.bonusAdPct ?? 0) + st.adPct;
    hero.uncappedHaste = (hero.uncappedHaste ?? 0) + st.haste;
    hero.skills.basic.params.range += st.rangeBonus;
    if (hero.skills.basic.params.arcDeg) hero.skills.basic.params.arcDeg += st.arcBonus;
    hero.skills.basic.cooldownUntil = 0;
    const mv = hero.skills.movement;
    mv.charges = mv.maxCharges; mv.rechargeAt = 0; mv.cooldownUntil = 0;
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
    castComplete(world, hero, skill);
  },
  tick(world, hero, skill) {
    const st = skill.state;
    if (!st.activeUntil || world.tick < st.activeUntil) return;
    if (st.ownerRef === hero) {
    hero.stats.attackDamage -= st.adBonus;
    hero.bonusAdPct = (hero.bonusAdPct ?? 0) - st.adPct;
    hero.uncappedHaste = Math.max(0, (hero.uncappedHaste ?? 0) - st.haste);
    hero.skills.basic.params.range -= st.rangeBonus;
    if (st.arcBonus) hero.skills.basic.params.arcDeg -= st.arcBonus;
    }
    st.activeUntil = 0; setOwner(st, null);
    startCooldown(world, skill, skill.params.cooldown); // 規格 lockCooldownUntilKilled
    emitFx(world, skill, "end", { x: hero.x, y: hero.y });
  },
};

/** 霧遁潛行的結束條件（規格 deceptionStealthAction）。age＝潛行已經過的秒數。 */
export function mistVeilAction(p, age, event) {
  if (event === "cast") return age >= p.castGrace ? "destroy" : null;
  if (event === "damage") return age >= p.hurtGrace ? "destroy" : null;
  if (event === "nearEnemy") return age >= p.revealGrace ? "reveal" : null;
  return "destroy";
}

/**
 * 霧遁：朝施放點瞬移（最多 3.5，夾限）並潛行 3 秒、速度 +20%（潛行結束一起移除）。建立後 ≥0.05 秒完成任何施放、≥1 秒後受傷、
 * 死亡都結束潛行；≥0.65 秒起 1.65 格內有敵人 → 顯形 1.45 秒（潛行繼續）。潛行結束時在當下位置 r3.5 爆發：3.5 AD 物理暗屬性、擊退 1.25。
 */
export const mistVeil = {
  ...ready,
  init(world, hero, skill) {
    hero.hooks.onCast.push((w, h, sk) => {
      const st = skill.state;
      if (sk !== skill && st.stealthUntil > w.tick && mistVeilAction(skill.params, (w.tick - st.start) / 60, "cast") === "destroy") reveal(w, h, skill);
    });
  },
  use(world, hero, skill) {
    const p = skill.params, st = skill.state;
    startCooldown(world, skill, p.cooldown);
    const a = aimAngle(hero);
    const d = Math.min(p.blink, dist(hero.x, hero.y, hero.input.ax, hero.input.ay));
    st.start = world.tick;
    st.stealthUntil = world.tick + ticks(p.stealth);
    st.hurtAt = hero.hurtTick;
    hero.stealthUntil = st.stealthUntil;
    hero.revealedUntil = 0;
    addBuff(world, hero, "moveSpeed", p.speed / 100, p.stealth, { key: "mistVeil" });
    emitFx(world, skill, "blink", { x: hero.x, y: hero.y, dir: a, distance: d });
    moveEntity(world, hero, Math.cos(a) * d, Math.sin(a) * d);
    displace(world, hero, "blink");
    castComplete(world, hero, skill);
  },
  tick(world, hero, skill) {
    const p = skill.params, st = skill.state;
    if (!(st.stealthUntil > 0)) return;
    const age = (world.tick - st.start) / 60;
    const hurt = hero.hurtTick !== st.hurtAt && hero.hurtTick > st.start && mistVeilAction(p, (hero.hurtTick - st.start) / 60, "damage") === "destroy";
    if (world.tick >= st.stealthUntil || hurt || !hero.alive) { reveal(world, hero, skill); return; }
    if (!(hero.revealedUntil > world.tick) && mistVeilAction(p, age, "nearEnemy") === "reveal"
      && enemiesOf(world, hero.team).some((e) => dist(e.x, e.y, hero.x, hero.y) <= p.revealRadius + e.r)) {
      hero.revealedUntil = world.tick + ticks(p.revealTime);
      emitFx(world, skill, "proc", { x: hero.x, y: hero.y, reveal: true });
    }
  },
};
function reveal(world, hero, skill) {
  const p = skill.params;
  skill.state.stealthUntil = 0;
  hero.stealthUntil = 0;
  hero.revealedUntil = 0;
  hero.buffs = hero.buffs.filter((b) => b.key !== "mistVeil");
  if (!hero.alive) return;
  // 星座「影散疾攻」（規格 star.0157）：潛行一結束（不論怎麼結束）就得到攻擊速度 + 霧遁的移動速度加成，endHaste 秒
  if (p.star?.endHaste) addBuff(world, hero, "attackSpeed", p.speed / 100, p.star.endHaste, { key: "mistVeilStar" });
  strike(world, hero, skill, { kind: "circle", x: hero.x, y: hero.y, r: p.burstRadius }, p.dmg.burst, {
    each: (t) => ({ knockback: { dist: p.knockback, dir: angleTo(hero.x, hero.y, t.x, t.y), time: p.knockbackTime }, hitstop: 0.06 }),
  });
}

void emit; void cutCooldownRatio;
