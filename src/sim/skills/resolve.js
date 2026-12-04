// 凜決（規格 skill.0126，MIST_DETERMINATION.md，終極）：冷卻 70、架式 12 秒（狀態存續時鎖施放與冷卻：架式結束才開始冷卻）。
// 呼叫者：skills/index.js 登錄。
// 施放：攻速急速 (20+5·等級)/100、補滿守鋒破綻並重置先鋒權、迴避充能補滿；0.63 秒無敵（含不可碰撞）、速度 +150% 0.45 秒；
//       0.5 秒頻道 → 0.1 秒後在角色當下位置 r4 爆發 4 AP 魔法（無元素）。
// 架式中：每次攻擊效果命中 → 目標處子爆發 r2、延遲 0.05、0.9 AP 魔法 ×強度（觸發係數 0.4×強度、停用元素、連鎖）；
//         被動（守鋒／先鋒權）造成傷害時回復 max(10, 4% 已損生命)。
// 假設：規格的「終極技能由戰鬥事件充能」是全角色共用的冷卻系統，本作仍用時間冷卻（見 docs/batches/required_audit_a.md）。

import { emitFx, strike, setOwner } from "./skill_kit.js";
import { emit, ticks, schedule } from "../world.js";
import { heal } from "../combat.js";
import { startCooldown, castComplete, skillReady } from "./skill_common.js";
import { addBuff } from "../essences.js";
import { strengthOf } from "./passives.js";

/** 凜決的回血量（規格 determinationHeal）。 */
export const resolveHeal = (p, missing) => Math.max(p.healMinimum, missing * p.healMissingRatio);

export const resolve = {
  init(world, hero, skill) {
    const p = skill.params;
    hero.hooks.onHit.push((w, h, target, hit) => {
      const st = skill.state;
      if (!(st.activeUntil > w.tick)) return;
      const strength = strengthOf(hit);
      if (!(strength > 0.001) || hit.tags?.proc) return;
      const x = target.x, y = target.y;
      schedule(w, p.echoDelay, (w2) => {
        if (!h.alive) return;
        strike(w2, h, skill, { kind: "circle", x, y, r: p.echoRadius }, { ...p.dmg.echo, ap: p.dmg.echo.ap * strength, proc: p.dmg.echo.proc * strength, element: null }, { fx: { quiet: true } });
      });
    });
    // 被動（守鋒／先鋒權）造成傷害時回血
    hero.hooks.onPassiveProc = hero.hooks.onPassiveProc ?? [];
    hero.hooks.onPassiveProc.push((w, h) => {
      if (!(skill.state.activeUntil > w.tick)) return;
      heal(w, h, resolveHeal(p, h.maxHp - h.hp), "resolve");
    });
  },

  tick(world, hero, skill) {
    const st = skill.state;
    if (st.activeUntil && world.tick >= st.activeUntil) {
      st.activeUntil = 0;
      if (st.ownerRef === hero) hero.attackHaste = Math.max(0, (hero.attackHaste ?? 0) - st.haste); // 換裝重建後的新英雄沒有這份急速
      setOwner(st, null);
      startCooldown(world, skill, skill.params.cooldown); // 規格 lockCooldownUntilKilled
      emit(world, "resolve.end", { heroId: hero.id });
    }
  },

  canUse(world, hero, skill) {
    return skillReady(world, skill) && !(skill.state.activeUntil > world.tick);
  },

  use(world, hero, skill, slot) {
    const p = skill.params;
    const st = skill.state;
    st.activeUntil = world.tick + ticks(p.duration);
    setOwner(st, hero);
    st.haste = (p.hasteBase + p.hastePerLevel * skill.level) / 100;
    hero.attackHaste = (hero.attackHaste ?? 0) + st.haste;
    hero.refillMarks?.(world);
    hero.resetMark?.(world);
    const move = hero.skills.movement;
    move.charges = move.maxCharges;
    move.rechargeAt = 0;
    if (!p.star?.skipOpening) { // 日常意志：沒有無敵、開場加速與施放動作（規格 invulnerableDuration 0、停用速度效果與兩段頻道）
      hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + ticks(p.invulnerable));
      hero.dodgeInvuln = false;
      addBuff(world, hero, "moveSpeed", p.openingSpeed, p.openingSpeedTime, { key: "resolveOpen" });
      hero.action = { kind: "cast", slot, t: 0, duration: ticks(p.channel), allowMove: true };
    }
    emit(world, "cast", { heroId: hero.id, skill: "resolve", x: hero.x, y: hero.y, duration: p.duration });
    emitFx(world, skill, "buff", { x: hero.x, y: hero.y, seconds: p.duration });
    // 開場爆發：頻道 0.5 秒 → 0 秒等待 → 0.1 秒後判定，位置跟著角色（星座「日常意志」：沒有開場爆發，規格 skipExplosion）
    if (!p.star?.skipOpening) schedule(world, p.channel + p.openingDelay, (w) => {
      if (!hero.alive) return;
      strike(w, hero, skill, { kind: "circle", x: hero.x, y: hero.y, r: p.openingRadius }, p.dmg.opening, { each: () => ({ hitstop: 0.14, tags: { heavy: true } }) });
    });
    castComplete(world, hero, skill);
  },

  step(world, hero) {
    const a = hero.action;
    if (++a.t >= a.duration) hero.action = null;
  },
};
