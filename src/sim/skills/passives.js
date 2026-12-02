// 女武神的兩種被動（identity 槽，規格 MIST_TRAITS.md）。被動沒有按鍵：canUse 永遠 false，靠 tick 與命中掛鉤運作。
// 呼叫者：src/sim/skills/index.js（登錄）、hero.js（init／tick）；迎刃（riposte.js）與凜決（resolve.js）呼叫 hero.refillMarks／refillMarkOn／resetMark。
//
// 守鋒：每 >0.25 秒掃描 r9，沒有破綻的敵人（略過出生中、無敵）給 3 格。攻擊效果命中有破綻的敵人 → 先扣 1 格，再追加
//       0.4 AP 魔法（g×1.3，×強度，觸發係數＝強度，標暴擊）、自身 0.47 AP 護盾 1.5 秒（g×1.2，×強度）、躍刺冷卻 −0.5 秒×強度。
//       用完後才累積重充時間，嚴格超過 max(0.5, 6−0.7(等級−1)) 秒補滿（每 tick 檢查）。
// 先鋒權：同時一個標記（r10 內查詢順序最後一個合格敵人：非出生中、非無敵、最大生命 > 0），進度 −1 起。每次攻擊效果命中進度 +1：
//       進度 0–4：0.45 AD 物理 ×(1+0.5×進度)；進度 5：銷毀標記，2 AD 物理並標暴擊（皆 g×1.3，×強度、觸發係數＝強度）。
//       每次觸發 (5+5·等級)×強度 % 速度 1.5 秒＋躍刺減冷卻。距離每 >1 秒檢查，嚴格 >15 掉標記。

import { emit, ticks, enemiesOf, findEntity } from "../world.js";
import { dist2 } from "../geometry.js";
import { dealDamage, addShield } from "../combat.js";
import { cutCooldown, growth, specDamage } from "./skill_common.js";
import { addBuff } from "../essences.js";

/** 攻擊效果強度：普攻用 tags.effect（主目標 1、其他 0.5），技能用資料的 attackEffect。 */
export const strengthOf = (hit) => (hit.tags?.basic ? hit.tags.effect ?? 1 : hit.tags?.effect ?? 0);

/** 縮短所有裝著「躍刺」的槽的冷卻。 */
function cutLunge(world, hero, seconds) {
  for (const slot of ["q", "w", "e", "r"]) if (hero.skills[slot]?.def.behavior === "lunge") cutCooldown(world, hero.skills[slot], seconds);
}
const passiveProc = (world, hero) => { for (const fn of hero.hooks.onPassiveProc ?? []) fn(world, hero); };
const eligible = (world, e) => !e.spawning && !(e.invulnUntil > world.tick) && e.alive;

const passiveBase = { canUse: () => false, use() {}, step() {} };

/** 守鋒重充門檻（秒）：max(0.5, 6 − 0.7 × (技能等級 − 1))。 */
export const guardedgeRecharge = (p, level) => Math.max(0.5, p.rechargeTime - 0.7 * (level - 1));

export const guardedge = {
  ...passiveBase,
  init(world, hero, skill) {
    const p = skill.params;
    skill.state.nextScan = 0;
    const refill = (w, e) => { const m = e.marks?.guardedge; if (m) { m.pips = p.pips; m.emptySince = 0; emit(w, "pip", { targetId: e.id, pips: m.pips, x: e.x, y: e.y }); } };
    hero.refillMarks = (w) => { for (const e of enemiesOf(w, hero.team)) refill(w, e); emit(w, "marks.refill", { heroId: hero.id }); };
    hero.refillMarkOn = (w, e) => refill(w, e); // 迎刃：只補反擊選中的目標
    hero.hooks.onHit.push((w, h, target, hit) => {
      const k = strengthOf(hit);
      if (!(k > 0.001) || hit.tags?.proc || !target.marks?.guardedge) return;
      const mark = target.marks.guardedge;
      if (mark.pips <= 0) return;
      mark.pips--;
      if (mark.pips === 0) mark.emptySince = w.tick;
      emit(w, "pip", { targetId: target.id, pips: mark.pips, x: target.x, y: target.y });
      dealDamage(w, { source: h, target, base: specDamage(h, skill, p.dmg.pip) * k, type: "magic", proc: k, critFlag: true, origin: { x: h.x, y: h.y }, tags: { skill: "guardedge", proc: true }, procs: false });
      addShield(w, h, h.stats.abilityPower * p.shieldApRatio * growth(skill, 1.2) * k, p.shieldTime);
      cutLunge(w, h, p.lungeCooldownCut * k);
      passiveProc(w, h);
    });
  },
  tick(world, hero, skill) {
    const p = skill.params;
    // 重充：每 tick 檢查（充能耗盡後才累積；嚴格超過門檻才補滿）
    const recharge = ticks(guardedgeRecharge(p, skill.level));
    for (const e of enemiesOf(world, hero.team)) {
      const mark = e.marks?.guardedge;
      if (mark && mark.pips === 0 && world.tick - mark.emptySince > recharge) {
        mark.pips = p.pips;
        emit(world, "pip", { targetId: e.id, pips: p.pips, x: e.x, y: e.y });
      }
    }
    if (world.tick < skill.state.nextScan) return;
    skill.state.nextScan = world.tick + ticks(p.scanInterval) + 1; // 嚴格超過 0.25 秒
    for (const e of enemiesOf(world, hero.team)) {
      if (!e.marks || e.marks.guardedge || !eligible(world, e)) continue;
      if (dist2(e.x, e.y, hero.x, hero.y) <= (p.scanRadius + e.r) ** 2) {
        e.marks.guardedge = { pips: p.pips, emptySince: 0 };
        emit(world, "pip", { targetId: e.id, pips: p.pips, x: e.x, y: e.y });
      }
    }
  },
};

/** 先鋒權第 n 次（進度）結算：{ finish, amp, crit }（規格 prioriteAdvance）。 */
export const vanguardAdvance = (p, progress) => (progress >= p.finisherAt ? { finish: true, amp: 0, crit: true } : { finish: false, amp: p.stackAmpPerProgress * progress, crit: false });

export const vanguard = {
  ...passiveBase,
  init(world, hero, skill) {
    const p = skill.params;
    skill.state.targetId = 0;
    skill.state.stacks = 0;
    skill.state.distCheckAt = 0;
    hero.resetMark = (w) => { skill.state.targetId = 0; skill.state.stacks = 0; emit(w, "mark", { targetId: 0 }); };
    hero.hooks.onHit.push((w, h, target, hit) => {
      const st = skill.state;
      const k = strengthOf(hit);
      if (!(k > 0.001) || hit.tags?.proc || target.id !== st.targetId) return;
      const step = vanguardAdvance(p, st.stacks);
      addBuff(w, h, "moveSpeed", ((p.speedBase + p.speedPerLevel * skill.level) / 100) * k, p.speedTime, { decay: true, key: "vanguard" });
      cutLunge(w, h, p.lungeCooldownCut * k);
      passiveProc(w, h);
      const origin = { x: h.x, y: h.y };
      if (step.finish) {
        emit(w, "vanguard.finish", { targetId: target.id, x: target.x, y: target.y });
        st.targetId = 0;
        st.stacks = 0;
        dealDamage(w, { source: h, target, base: specDamage(h, skill, p.dmg.finisher) * k, type: "physical", critFlag: true, proc: k, origin, tags: { skill: "vanguard", proc: true, heavy: true }, procs: false, hitstop: 0.14 });
        return;
      }
      st.stacks += 1;
      emit(w, "mark", { targetId: target.id, stacks: st.stacks });
      dealDamage(w, { source: h, target, base: specDamage(h, skill, p.dmg.stack) * k, amp: step.amp, type: "physical", proc: k, origin, tags: { skill: "vanguardStack", proc: true }, procs: false });
    });
  },
  tick(world, hero, skill) {
    const st = skill.state;
    const p = skill.params;
    const current = st.targetId ? findEntity(world, st.targetId) : null;
    // 距離檢查：每嚴格超過 1 秒一次，平面距離嚴格大於 15 才移除
    if (current && world.tick > st.distCheckAt) {
      st.distCheckAt = world.tick + ticks(1);
      if (dist2(current.x, current.y, hero.x, hero.y) > p.dropDistance ** 2) { st.targetId = 0; st.stacks = 0; emit(world, "mark", { targetId: 0 }); }
    }
    if (st.targetId && current?.alive) return;
    // 沒有有效標記：每 tick 查 r10，取查詢順序最後一個合格目標
    let pick = null;
    for (const e of enemiesOf(world, hero.team)) if (eligible(world, e) && e.maxHp > 0 && dist2(e.x, e.y, hero.x, hero.y) <= (p.scanRadius + e.r) ** 2) pick = e;
    if (pick) { st.targetId = pick.id; st.stacks = 0; st.distCheckAt = world.tick + ticks(1); emit(world, "mark", { targetId: pick.id, stacks: 0 }); }
    else if (st.targetId) st.targetId = 0;
  },
};
