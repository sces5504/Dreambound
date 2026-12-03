// 史詩記憶處理器（下半）：規格 St_E_MassCleanse … St_E_WinterDive（skill.0046–0056）。
// 由 src/sim/batches/memories_epic_legendary.js 匯入合併；共用小工具在 memories_epic_legendary_a.js。
// 單人遊戲：「友方」效果套在英雄身上。標「本作設計」者為規格沒有或為單人／使用者規則調整。

import { emit, ticks, enemiesOf, schedule } from "../world.js";
import { angleTo, dist, clamp, lerp } from "../geometry.js";
import { applyStatus, applyElement, elementStacks } from "../statuses.js";
import { addShield, heal } from "../combat.js";
import { startCooldown, castComplete, skillDamage, cutCooldown, cutCooldownRatio, growth, skillReady } from "../skills/skill_common.js";
import { victimsIn, ready, cast, stepCast, dashAction, stepDash, emitFx, strike, skillProjectile, holdUnstoppable, releaseUnstoppable, grantUnstoppable } from "../skills/skill_kit.js";
import { matesOf } from "../heroes.js";
import { ACTIVE, lvl, byLevel, targetPoint, displace, isMeleeHero, teleport, syncBonus, aimAngle, attackSpeedNow, lockCooldown, releaseLockedCooldown } from "./memories_epic_legendary_a.js";

// 規格 Ai_E_MassCleanse：可淨化狀態＋Slow／Cripple／Root／Silence／Stun／Blind／ArmorReduction／HealReduction 類效果＋擾視（迷惘）；元素狀態另計數
const CLEANSABLE = ["stun", "root", "slow", "chill", "silenced", "vulnerable", "bleed", "delusional"]; // delusional：幻膚・迷惘

/** 規格 ApplyCooldownReductionByRatio：減量＝比例 × 完整冷卻（不是剩餘冷卻）。 */
function cutCooldownByFullRatio(world, skill, ratio) {
  if (skill) cutCooldown(world, skill, (Math.max(0, ratio) * Math.max(1, skill.cooldownTotal ?? 1)) / 60);
}

// ---------------------------------------------------------------- 淨域 St_E_MassCleanse（skill.0046）
// 淨化目標地點（9 格內、半徑 3.5）：敵人受到 3 AP 光並被擊飛；範圍內的友方（自己；多人還有圈內的隊友）不可阻擋 1.5 秒、
// 移除大部分負面狀態，每移除一種元素狀態回復 0.8 AP 生命（治療量看施放者的 AP）。
export const epMassCleanse = {
  ...ready,
  use(world, hero, skill) {
    const p = skill.params;
    const pt = targetPoint(hero, p.range);
    hero.dir = pt.dir;
    startCooldown(world, skill, p.cooldown);
    emit(world, "cast", { heroId: hero.id, skill: "massCleanse", x: hero.x, y: hero.y, dir: pt.dir });
    const shape = { kind: "circle", x: pt.x, y: pt.y, r: p.radius };
    // 2026-11-30 使用者指示：傷害在聖光落地那一刻（impactDelay 秒後，對上畫面 holy/smite 的落地），不是按鍵當下。
    //   只有傷害延後：自己的淨化、回血、不可阻擋照原本在按鍵當下（使用者只要求改傷害時機）
    emitFx(world, skill, "fall", { x: pt.x, y: pt.y, seconds: p.impactDelay });
    schedule(world, p.impactDelay, (w) => {
      if (!hero.alive) return;
      strike(w, hero, skill, shape, p.dmg.cleanse, { each: () => ({ knockup: 1, hitstop: 0.04 }) }); // 規格 knockupAmount 1、doKnockback 0（沒有水平擊退）
    });
    /** 淨化一位友方：清負面狀態、每種元素狀態回一次血、解除詛咒。 */
    const cleanse = (who) => {
      let elements = 0;
      for (const key of Object.keys(who.statuses)) {
        if (key.startsWith("el_")) { elements++; delete who.statuses[key]; emit(world, "status", { targetId: who.id, status: key, on: false }); }
        else if (CLEANSABLE.includes(key)) { delete who.statuses[key]; emit(world, "status", { targetId: who.id, status: key, on: false }); }
      }
      if (elements) heal(world, who, hero.stats.abilityPower * p.healAp * growth(skill, 1) * elements, "massCleanse");
      if (world.activeCurses?.length) world.flags.cleanseCurses = true; // 規格 Ai_E_MassCleanse：CurseStatusEffect 全部銷毀（run 層移除：src/run/run_events.js）
      emitFx(world, skill, "buff", { x: who.x, y: who.y, seconds: p.unstoppable });
    };
    if (dist(hero.x, hero.y, pt.x, pt.y) <= p.radius + hero.r) {
      cleanse(hero);
      skill.state.unstoppableUntil = world.tick + ticks(p.unstoppable);
    }
    for (const mate of matesOf(world, hero, pt, p.radius)) { cleanse(mate); grantUnstoppable(world, mate, p.unstoppable); } // 多人：圈內的隊友
    castComplete(world, hero, skill);
  },
  tick(world, hero, skill) {
    const st = skill.state;
    const on = st.unstoppableUntil > world.tick;
    if (on && !hero._epCleanseUnstoppable) { hero._epCleanseUnstoppable = true; holdUnstoppable(hero, skill.def.id); }
    else if (!on && hero._epCleanseUnstoppable) { hero._epCleanseUnstoppable = false; releaseUnstoppable(world, hero, skill.def.id); }
  },
  step() {},
};

// ---------------------------------------------------------------- 祕匕 St_E_MysticDagger（skill.0047）
// 0.1 秒後擲出匕首（10 格、半徑 0.75、速度 30）：第一個命中的敵人受到 3.5 AP 並觸發攻擊效果；
// 命中時所有記憶（Q/W/E/R 與被動）冷卻減少 0.9+0.1×等級 秒。
export const epMysticDagger = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "mysticDagger", (w) => {
      const dir = hero.dir;
      skillProjectile(w, hero, skill, {
        x: hero.x + Math.cos(dir), y: hero.y + Math.sin(dir), dir, speed: p.speed, r: p.radius, range: p.length, pierce: 1, dmg: p.dmg.dagger,
        each: () => ({ hitstop: 0.04 }),
        onHit: () => {
          const amount = Math.max(0, byLevel(skill, p.cutBase, p.cutPerLevel));
          for (const s of [...ACTIVE, "identity"]) cutCooldown(w, hero.skills[s], amount);
          emitFx(w, skill, "proc", { x: hero.x, y: hero.y });
        },
      });
      castComplete(w, hero, skill);
    });
  },
  step: stepCast,
};

// ---------------------------------------------------------------- 永霜境 St_E_Permafrost（skill.0048，終極）
// 英雄得到 3 AP 護盾與 +100 護甲 10 秒；0.5 秒後釋放極寒（以英雄為中心半徑 25）：5 AP 寒冷（觸發係數 0.35），
// 已寒冷的敵人傷害 ×2；並冰凍暈眩 15 秒（期間持續寒冷；不可阻擋的敵人免疫暈眩）。施放期間不可阻擋。
export const epPermafrost = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params, st = skill.state;
    lockCooldown(world, skill, p.castDelay + p.postDelay); // 規格 lockCooldownUntilKilled：主實例（0.5＋0.75 秒）結束才開始冷卻
    // 規格 Se_E_Permafrost_Shield：同來源已有護盾狀態 → 刷新 10 秒、護甲層 +1（最多 3 層＝300），盾量低於第一次保存量才補回該量；
    // 沒有才新建（100 護甲、3 AP 護盾並保存初始盾量）。規格沒有給英雄不可阻擋（只有 Daze）。
    const active = st.armorUntil > world.tick;
    const mine = active ? hero.shields.find((sh) => sh.epPermafrost && sh.until > world.tick) : null;
    st.layers = active ? Math.min(p.maxLayers, (st.layers ?? 1) + 1) : 1;
    if (mine) {
      if (mine.amount < st.savedShield) mine.amount = st.savedShield;
      mine.until = world.tick + ticks(p.shieldTime);
    } else {
      const before = hero.shields.length;
      addShield(world, hero, hero.stats.abilityPower * p.shieldAp * growth(skill, 1), p.shieldTime);
      const sh = hero.shields[before];
      if (sh) { sh.epPermafrost = true; if (!active) st.savedShield = sh.amount; }
    }
    st.armorUntil = world.tick + ticks(p.shieldTime);
    cast(world, hero, skill, slot, p.castDelay, "permafrost", (w) => {
      const shape = { kind: "circle", x: hero.x, y: hero.y, r: p.radius };
      strike(w, hero, skill, shape, p.dmg.freeze, {
        each: (t) => ({ amp: elementStacks(t, "cold") > 0 ? p.chilledAmp : 0, hitstop: 0.12 }),
        onHit: (t) => {
          if (!t.alive || t.unstoppable || t.statuses?.stun?.permafrost) return; // 已有封凍不刷新
          applyStatus(w, t, "stun", { duration: p.stun, source: hero });
          if (t.statuses?.stun) t.statuses.stun.permafrost = true;
          for (let s = 1; s < p.stun; s += 2) schedule(w, s, (w2) => { if (t.alive && t.statuses?.stun) applyElement(w2, t, "cold", 1, hero); });
        },
      });
      castComplete(w, hero, skill);
    }, { post: ticks(p.postDelay) });
  },
  tick(world, hero, skill) {
    const st = skill.state;
    // 護甲層數變了：先移除舊加成再加新值（syncBonus 在數值改變時重加）
    const want = skill.params.armor * (st.layers ?? 1);
    if (hero[`_ep_${skill.id}_armor`] && hero[`_ep_${skill.id}_armor`] !== want) { hero.armor -= hero[`_ep_${skill.id}_armor`]; hero[`_ep_${skill.id}_armor`] = 0; }
    syncBonus(world, hero, skill, "armor", "armor", want, st.armorUntil);
    releaseLockedCooldown(world, skill);
  },
  step: stepCast,
};

// ---------------------------------------------------------------- 回溯 St_E_Rewind（skill.0049）
// 上一個使用的記憶（Q/W/E/R，不含回溯本身）冷卻減少 4+1.5×等級 秒；8 秒內施放的下一個記憶被強化：
// 該次施放第一次打到每個敵人時，0.25 秒後再造成 1.6 AP。
// 本作設計：還沒有用過其他記憶時也能施放（只給強化）；這時若 8 秒內沒有施放其他記憶，強化改給下一次普攻命中。
// 本作設計：「該次施放」以施放後 3 秒內、該技能槽造成的傷害判定（規格是那次施放產生的實例存活期間）。
export const epRewind = {
  // 規格 St_E_Rewind：要有「記錄的槽」且該槽目前有技能；已有回溯狀態時要它已被消耗。
  canUse: (world, hero, skill) => {
    const st = skill.state;
    return skillReady(world, skill) && !!st.lastSlot && !!hero.skills[st.lastSlot] && !(st.empowerUntil > world.tick && !st.armedSlot);
  },
  init(world, hero, skill) {
    const p = skill.params, st = skill.state;
    hero.hooks.onCast.push((w, h, sk) => {
      if (!ACTIVE.includes(sk.slot) || sk.def.behavior === "epRewind") return; // 不記錄任何回溯技能
      // 強化等待中：下一個合格的 Q/W/E/R 施放消耗它（不要求是剛才減冷卻的那個）
      if (st.empowerUntil > w.tick && !st.armedSlot) { st.armedSlot = sk.slot; st.armedUntil = w.tick + ticks(p.armedTime); st.damaged = []; }
      st.lastSlot = sk.slot;
    });
    hero.hooks.onHit.push((w, h, t, hit) => {
      if (!st.armedSlot || t.team === h.team) return;
      if (hit.tags?.slot !== st.armedSlot || w.tick > st.armedUntil || st.damaged.includes(t.id)) return;
      st.damaged.push(t.id);
      schedule(w, p.echoDelay, (w2) => {
        if (!t.alive) return;
        emitFx(w2, skill, "strike", { shape: { kind: "circle", x: t.x, y: t.y, r: t.r + 0.5 } });
        skillDamage(w2, h, skill, t, { ...p.dmg.echo, origin: { x: h.x, y: h.y } });
      });
    });
  },
  use(world, hero, skill) {
    const p = skill.params, st = skill.state;
    startCooldown(world, skill, p.cooldown);
    const target = hero.skills[st.lastSlot];
    st.armedSlot = null;
    st.empowerUntil = 0;
    if (target && target.def.behavior !== "epRewind") { // 目標是回溯技能 → 狀態自毀（不做自我回溯）
      cutCooldown(world, target, byLevel(skill, p.cutBase, p.cutPerLevel));
      st.empowerUntil = world.tick + ticks(p.duration);
    }
    emit(world, "cast", { heroId: hero.id, skill: "rewind", x: hero.x, y: hero.y });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: 0.6 });
    castComplete(world, hero, skill);
  },
  step() {},
};

// ---------------------------------------------------------------- 焰刃突 St_E_SearingCharge（skill.0050）
// 0.125 秒後以火焰劍向前突進（7.5 格 × 移速倍率，0.15 秒）：路徑上（半徑 1.5）的敵人受到 0.6 AP 火焰並被擊退，
// 0.35 秒後再受 2.4 AP 火焰；兩段傷害都依移速倍率增加（倍率 −1）。命中的敵人在之後 0.5 秒內死亡則重置冷卻。
export const epSearingCharge = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const dir = (hero.dir = aimAngle(hero));
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel + p.windup, "searingCharge", (w) => {
      const mult = Math.max(1, hero.currentMoveMultiplier(w));
      const hitList = [];
      dashAction(w, hero, skill, slot, dir, p.length * mult, p.dashTime, {
        onTick: (w2) => {
          for (const t of victimsIn(w2, hero, { kind: "circle", x: hero.x, y: hero.y, r: p.radius })) {
            if (hitList.includes(t)) continue;
            hitList.push(t);
            emitFx(w2, skill, "strike", { shape: { kind: "arc", x: hero.x, y: hero.y, r: p.radius + 0.5, dir, halfArc: Math.PI / 2 } });
            skillDamage(w2, hero, skill, t, { ...p.dmg.slash, amp: mult - 1, dir, knockback: { dist: p.knockback, time: 0.15 }, hitstop: 0.03 });
          }
        },
        onEnd: (w2) => {
          // 規格 Ai_E_SearingCharge：衝刺結束就開始擊殺檢查（第二擊前也算），持續到第二擊後 0.5 秒；名單中有人死亡 → 重設冷卻一次
          const until = w2.tick + ticks(p.secondDelay + p.killGrace);
          const check = (w4) => {
            if (hitList.some((t) => !t.alive)) { const sk = hero.skills[skill.slot] ?? skill; sk.cooldownUntil = w4.tick; sk.rechargeAt = 0; emitFx(w4, skill, "proc", { x: hero.x, y: hero.y }); return; }
            if (w4.tick < until) schedule(w4, 1 / 60, check);
          };
          check(w2);
          schedule(w2, p.secondDelay, (w3) => {
            for (const t of hitList) {
              if (!t.alive) continue;
              emitFx(w3, skill, "strike", { shape: { kind: "circle", x: t.x, y: t.y, r: t.r + 0.5 }, secondary: true });
              skillDamage(w3, hero, skill, t, { ...p.dmg.sear, amp: mult - 1, dir, hitstop: 0.04 });
            }
          });
        },
      });
      displace(w, hero, "dash");
    });
    // 規格 channel 0.125 秒結束＝施放完成（建立衝鋒實例；之後的 windup 在實例裡），在傷害之前（B3）
    const castAct = hero.action;
    schedule(world, p.channel, (w) => { if (hero.action === castAct) castComplete(w, hero, skill); });
  },
  step(world, hero, skill) { if (hero.action.kind === "dash") stepDash(world, hero); else stepCast(world, hero); },
};

// ---------------------------------------------------------------- 影連矢 St_E_ShadowVolley（skill.0051）
// 引導 (1.2+0.1×等級)÷攻速 秒（可移動），期間平均射出 (6+0.5×等級)×(1+暴擊率) 發暗影彈（四捨五入；16 格、速度 40），
// 每發對第一個命中的敵人造成 0.6 AD 暗。
export const epShadowVolley = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    startCooldown(world, skill, p.cooldown);
    const total = Math.max(1, Math.round(byLevel(skill, p.shotsBase, p.shotsPerLevel) * (1 + hero.stats.critChance)));
    const duration = byLevel(skill, p.durationBase, p.durationPerLevel) / Math.max(1, attackSpeedNow(world, hero));
    hero.action = { kind: "cast", slot, t: 0, allowMove: true, total, shot: 0, gap: (duration * 60) / total, next: 0 };
    emit(world, "cast", { heroId: hero.id, skill: "shadowVolley", x: hero.x, y: hero.y, dir: aimAngle(hero) });
    emitFx(world, skill, "cast", { x: hero.x, y: hero.y, dir: aimAngle(hero) });
    castComplete(world, hero, skill);
  },
  step(world, hero, skill) {
    const p = skill.params, a = hero.action;
    hero.dir = aimAngle(hero);
    while (a.shot < a.total && a.t >= a.next) {
      a.shot++;
      a.next += a.gap;
      const dir = hero.dir;
      skillProjectile(world, hero, skill, { x: hero.x + Math.cos(dir) * p.startFront, y: hero.y + Math.sin(dir) * p.startFront, dir, speed: p.speed, r: p.radius, range: p.length, pierce: 1, passWalls: false, dmg: p.dmg.bolt, each: () => ({ hitstop: 0.02 }) });
    }
    a.t++;
    if (a.shot >= a.total && hero.action === a) hero.action = null;
  },
};

// ---------------------------------------------------------------- 暗弧刃 St_E_SliceThroat（skill.0052）
// 0.5 秒後向前揮出 120° 暗影刃（半徑 5）：0.65 AD 暗；被外緣（距離 ≥3.5 格，本作假設：規格碰撞體沒有給尺寸）打到的敵人改受 2.5 AD 暗
// 並暴擊、觸發 0.5 攻擊效果；每個外緣命中回復 8% 已失去生命、冷卻縮減 20%。
export const epSliceThroat = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    startCooldown(world, skill, p.cooldown);
    castComplete(world, hero, skill); // 規格 channel 0：施放完成＝建立實例，0.5 秒的揮刃延遲在實例裡；在傷害之前（B3）
    cast(world, hero, skill, slot, p.channel, "sliceThroat", (w) => {
      const dir = hero.dir;
      // 規格 Ai_E_SliceThroat：強化區＝前方 120°、半徑 4～5 的前緣帶（14 頂點）；普通區＝前方 120°、半徑 4.5 的扇形（8 頂點）。
      // 先打強化區（暴擊旗標、0.5 攻擊效果），比例減冷卻 0.2×N（完整冷卻的比例）、回復 快照缺血×0.08×N；再打普通區中不在強化區名單的目標。
      const halfArc = (p.arcDeg * Math.PI) / 360;
      const outerShape = { kind: "arc", x: hero.x, y: hero.y, r: p.radius, dir, halfArc };
      const innerShape = { kind: "arc", x: hero.x, y: hero.y, r: p.innerRadius, dir, halfArc };
      const inBand = (t) => dist(hero.x, hero.y, t.x, t.y) + t.r >= p.outerFrom;
      const missing = Math.max(0, hero.maxHp - hero.hp);
      const outerHits = strike(w, hero, skill, outerShape, p.dmg.outer, { filter: inBand, each: () => ({ critFlag: true, dir, hitstop: 0.05 }) });
      const outerSet = new Set(outerHits.map((x) => x.id));
      if (outerHits.length) cutCooldownByFullRatio(w, hero.skills[skill.slot] ?? skill, p.cooldownCutPerHit * outerHits.length);
      heal(w, hero, missing * p.healMissingPerHit * outerHits.length, "sliceThroat");
      strike(w, hero, skill, innerShape, p.dmg.inner, { filter: (t) => !outerSet.has(t.id), fx: { secondary: true }, each: () => ({ dir }) });
    });
  },
  step: stepCast,
};

// ---------------------------------------------------------------- 冥衝 St_E_StygianRush（skill.0053）
// 按下開始在手中蓄積黑暗（可移動，最多 3.5 秒，逾時取消並返還 70% 冷卻），再按一次放出：衝刺 lerp(3, 8.5, 蓄力) 格，
// 撞到第一個敵人就停，對它與周圍（半徑 2.5，本作假設）的敵人造成 lerp(1, 6, 蓄力) AD 暗（物理、觸發攻擊效果），暈眩 1 秒並擊退；
// 每命中一個敵人得到 0.6 AD 護盾 3 秒（首領 ×3）。蓄力 1.2 秒達到最大（≥95% 視為滿）。
// 使用者規則：招式不影響移動（規格蓄力時自身緩速 15%，本作不套用）。
export const epStygianRush = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    hero.dir = aimAngle(hero);
    hero.action = { kind: "charge", slot, t: 0, allowMove: true, max: ticks(p.timeout), full: ticks(p.chargeTime), botRelease: ticks(p.chargeTime) };
    skill.state.recastUntil = world.tick + ticks(p.timeout);
    emitFx(world, skill, "charge", { x: hero.x, y: hero.y, seconds: p.chargeTime });
    castComplete(world, hero, skill); // 規格 Ai_E_StygianRush：按下就建立實例（蓄力在實例的 ChargingChannel 裡），衝刺傷害在之後（B3）
  },
  step(world, hero, skill) {
    const a = hero.action;
    if (a.kind === "dash") return stepDash(world, hero);
    if (a.kind !== "charge") return stepCast(world, hero);
    a.t++;
    hero.dir = aimAngle(hero);
    if (a.t >= a.max) {
      hero.action = null;
      skill.state.recastUntil = 0;
      startCooldown(world, skill, skill.params.cooldown);
      cutCooldownRatio(world, skill, skill.params.cancelRefund);
    }
  },
  recast(world, hero, skill) {
    const p = skill.params;
    const a = hero.action?.kind === "charge" && hero.action.slot === skill.slot ? hero.action : null;
    let k = clamp((a ? a.t / 60 : 0) / p.chargeTime, 0, 1);
    if (k > p.fullGrace) k = 1;
    hero.action = null;
    skill.state.recastUntil = 0;
    startCooldown(world, skill, p.cooldown);
    const dir = (hero.dir = aimAngle(hero));
    const length = lerp(p.lengthMin, p.lengthMax, k);
    const speed = p.dashSpeed * lerp(0.4, 0.7, k);
    const dmg = { ...p.dmg.max, ad: lerp(p.dmg.min.ad, p.dmg.max.ad, k) };
    let done = false;
    const finish = (w) => {
      if (done) return;
      done = true;
      hero.phasing = false;
      const shape = { kind: "circle", x: hero.x + Math.cos(dir) * 0.8, y: hero.y + Math.sin(dir) * 0.8, r: p.radius };
      let shield = 0;
      strike(w, hero, skill, shape, dmg, {
        each: () => ({ dir, knockback: { dist: p.knockback * lerp(0.5, 2, k), dir, time: 0.25 * lerp(1, 1.5, k) }, hitstop: 0.05 + 0.08 * k }),
        onHit: (t) => {
          applyStatus(w, t, "stun", { duration: p.stun, source: hero });
          shield += hero.stats.attackDamage * p.shieldAd * growth(skill, p.shieldM) * (t.boss ? 1 + p.shieldBossAmp : 1);
        },
      });
      if (shield > 0) addShield(w, hero, shield, p.shieldTime);
    };
    emitFx(world, skill, "release", { x: hero.x, y: hero.y, dir, power: k });
    dashAction(world, hero, skill, skill.slot, dir, length, length / speed, {
      ease: (x) => x,
      onTick: (w) => {
        if (done) return;
        const fx = hero.x + Math.cos(dir) * 0.5, fy = hero.y + Math.sin(dir) * 0.5;
        if (enemiesOf(w, hero.team).some((t) => dist(fx, fy, t.x, t.y) <= 0.75 + t.r)) { if (hero.action?.kind === "dash") hero.action = null; finish(w); }
      },
      onEnd: finish,
    });
    displace(world, hero, "dash");
  },
};

// ---------------------------------------------------------------- 幽鋒 St_E_UmbralEdge（skill.0054）
// 重置普攻；7 秒內暴擊率 +(20+5×等級)%，每次攻擊效果觸發時 0.15 秒後追加 0.3 AD 暗（× 攻擊效果強度；近戰角色 +25%；觸發係數 0.66）。
// 使用者規則：招式不影響移動（規格開場自身緩速 30% 0.3 秒，本作不套用）。
export const epUmbralEdge = {
  ...ready,
  init(world, hero, skill) {
    const p = skill.params;
    hero.hooks.onAttackEffect.push((w, h, t, info) => {
      if (!(skill.state.until > w.tick) || t.team === h.team) return;
      // 規格 Se_E_UmbralEdge：事件強度同時縮放原始傷害與觸發係數；近戰再把原始傷害 ×1.25（觸發係數不乘）
      const mult = info.strength * (isMeleeHero(h) ? 1 + p.meleeAmp : 1);
      const until = skill.state.until;
      schedule(w, p.hitDelay, (w2) => {
        if (!t.alive || skill.state.until !== until || !(until > w2.tick) || w2.hero !== h) return; // 狀態換了（重新施放／結束）就不出手
        emitFx(w2, skill, "strike", { shape: { kind: "circle", x: t.x, y: t.y, r: t.r + 0.3 }, quiet: true });
        skillDamage(w2, h, skill, t, { ...p.dmg.edge, amp: mult - 1, proc: p.dmg.edge.proc * info.strength, origin: { x: h.x, y: h.y } });
      });
    });
  },
  use(world, hero, skill) {
    const p = skill.params;
    lockCooldown(world, skill, p.duration); // 規格 lockCooldownUntilKilled：7 秒狀態結束才開始 10 秒冷卻
    skill.state.until = world.tick + ticks(p.duration);
    skill.state.crit = byLevel(skill, p.critBase, p.critPerLevel);
    if (hero.skills.basic) hero.skills.basic.cooldownUntil = 0;
    emit(world, "cast", { heroId: hero.id, skill: "umbralEdge", x: hero.x, y: hero.y });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
    castComplete(world, hero, skill);
  },
  tick(world, hero, skill) {
    syncBonus(world, hero, skill, "crit", "crit", skill.state.crit ?? 0, skill.state.until);
    releaseLockedCooldown(world, skill);
  },
  step() {},
};

// ---------------------------------------------------------------- 隱斬 St_E_VileStrike（skill.0055）
// 隱身（無敵）0.25 秒移動到目標地點（最遠 11 格），0.1 秒後斬擊周圍（半徑 2.5）：2 AD 暗、觸發攻擊效果、暈眩 1 秒；
// 生命低於 50% 的敵人傷害 +50% 並暴擊。
export const epVileStrike = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = targetPoint(hero, p.range);
    startCooldown(world, skill, p.cooldown);
    emitFx(world, skill, "blink", { x: hero.x, y: hero.y, dir: pt.dir, distance: pt.d });
    emit(world, "cast", { heroId: hero.id, skill: "vileStrike", x: hero.x, y: hero.y, dir: pt.dir });
    // 規格 Se_E_VileStrike／Ai_E_VileStrike_Damage：只有位移期間無敵；到點後在保存的終點建立傷害（0.1 秒後判定、doKnockback=0 沒有擊退），
    // 每個目標生命比例嚴格 < 0.5 才暴擊並 ×1.5；所有命中者暈眩 1 秒。施放者死亡則取消。
    hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + ticks(p.dashTime));
    hero.dodgeInvuln = false;
    castComplete(world, hero, skill); // 施放完成＝建立實例的當下、傷害之前（規格 OnCastComplete → OnCastCompleteBeforePrepare；B3：迴響鉚等才收得到這次的命中）
    dashAction(world, hero, skill, slot, pt.dir, pt.d, p.dashTime, {
      onEnd: (w) => {
        const at = { x: hero.x, y: hero.y };
        hero.action = { kind: "cast", slot, t: 0, duration: ticks(p.strikeDelay), allowMove: true, fire() {}, fired: true };
        schedule(w, p.strikeDelay, (w2) => {
          if (!hero.alive) return;
          strike(w2, hero, skill, { kind: "circle", x: at.x, y: at.y, r: p.radius }, p.dmg.slash, {
            each: (t) => ({ ...(t.hp / t.maxHp < p.lowHp ? { amp: p.lowHpAmp, critFlag: true } : {}), hitstop: 0.05 }),
            onHit: (t) => applyStatus(w2, t, "stun", { duration: p.stun, source: hero }),
          });
        });
      },
    });
    displace(world, hero, "blink");
  },
  step(world, hero, skill) { if (hero.action.kind === "dash") stepDash(world, hero); else stepCast(world, hero); },
};

// ---------------------------------------------------------------- 凜墜 St_E_WinterDive（skill.0056）
// 0.1 秒後躍向高空（無敵 0.75 秒），0.175 秒後移到目標地點（最遠 10 格）、0.4 秒時落地：半徑 4.5 寒冷 3.4 AP，擊飛並暈眩 1.5 秒。
export const epWinterDive = {
  ...ready,
  use(world, hero, skill, slot) {
    const p = skill.params;
    const pt = targetPoint(hero, p.range);
    hero.dir = pt.dir;
    startCooldown(world, skill, p.cooldown);
    cast(world, hero, skill, slot, p.channel, "winterDive", (w) => {
      castComplete(w, hero, skill); // 規格 channel 0.1 秒結束＝施放完成（建立躍起實例），落地傷害在之後（B3）
      hero.invulnUntil = Math.max(hero.invulnUntil, w.tick + ticks(p.airTime * 2 + p.descendTime));
      hero.dodgeInvuln = false;
      hero.action = { kind: "cast", slot, t: 0, duration: ticks(p.airTime + p.descendTime), allowMove: false, fire() {}, fired: true };
      emitFx(w, skill, "dash", { x: hero.x, y: hero.y, dir: pt.dir, distance: 0, seconds: p.airTime });
      schedule(w, p.airTime / 2, (w2) => {
        emitFx(w2, skill, "blink", { x: hero.x, y: hero.y, dir: angleTo(hero.x, hero.y, pt.x, pt.y), distance: dist(hero.x, hero.y, pt.x, pt.y) });
        teleport(w2, hero, pt.x, pt.y);
      });
      schedule(w, p.airTime + p.descendTime, (w2) => {
        strike(w2, hero, skill, { kind: "circle", x: hero.x, y: hero.y, r: p.radius }, p.dmg.dive, {
          each: () => ({ knockup: 2, hitstop: 0.08 }),
          onHit: (t) => applyStatus(w2, t, "stun", { duration: p.stun, source: hero }),
        });
      });
    });
  },
  step: stepCast,
};

void lvl;
