// 星座批次「stars_more」：綴頁（Bismuth，hero.leafstitch）三顆有自己機制的星的處理器（簽名同 src/sim/stars.js 的 STAR_HANDLERS）。
//   starAutoCast＝自鳴（Se_Star_Bismuth_D_SkillHasteAndAutoCast）、starRampSpeed＝越走越快（Se_Star_Bismuth_L_ContinuousSpeed）、
//   starSecondWind＝破碎重生（Se_Star_Bismuth_L_SecondWindWithPenalty）。
// 呼叫者：src/sim/batches/stars_more.js（合併進 STAR_MORE_HANDLERS）。破碎重生摧毀記憶的部分在 run 層：world.flags.destroySkills → src/run/run_events.js。

import { ticks, emit } from "../world.js";
import { nextFloat } from "../rng.js";
import { addBuff } from "../essences.js";
import { SKILL_HANDLERS } from "../skills/index.js";
import { inCombat, slotLocked } from "../curses.js";
import { seatTag } from "../heroes.js";
import { val, applyMods, every } from "./stars_more_kit.js";
import { hasSameTravelerMemory } from "./heroes_more_common.js";

const ACTIVE = ["q", "w", "e", "r"];

/**
 * 自鳴的一次嘗試：這一格的記憶能放、射程內有「出現夠久」的敵人 → 瞄準最近的那隻直接施放（跟一般施放一樣的封鎖：沉默、詛咒封槽、架式鎖）。
 * 規格：目標型記憶找 effectiveRange 內最近的有效目標（出生未滿 lerp(0.25, 0.75, netId×0.25) 秒的不算），無目標型直接放。
 * 本作的記憶沒有「施放方式」資料 → 一律要射程內有敵人；射程讀 targetRange／range／outer／radius，都沒有用 6 格（假設）。預判提前量沒做（假設）。
 */
function autoCastSlot(world, hero, slot) {
  const skill = hero.skills[slot];
  if (!skill || hero.statuses.silenced || slotLocked(world, slot, hero)) return false;
  if (hero.stanceSkillLock?.until > world.tick && slot !== hero.stanceSkillLock.except) return false;
  if (skill.state.recastUntil > world.tick) return false; // 再按中的記憶（暮雨蓄力、奔火衝刺）不要替玩家按
  const handler = SKILL_HANDLERS[skill.def.behavior];
  if (!handler?.canUse(world, hero, skill)) return false;
  const p = skill.params, reach = p.targetRange ?? p.range ?? p.outer ?? p.radius ?? 6;
  let target = null, best = Infinity;
  for (const e of world.entities) {
    if (!e.alive || e.type !== "enemy" || e.spawning || e.team === hero.team) continue;
    const d = Math.hypot(e.x - hero.x, e.y - hero.y);
    if (d > reach + (e.r ?? 0) || d >= best) continue;
    if (world.tick - (e.bornTick ?? 0) < ticks(0.25 + 0.5 * Math.min(1, e.id * 0.25))) continue;
    target = e;
    best = d;
  }
  if (!target) return false;
  const saved = hero.input;
  hero.input = { ...saved, ax: target.x, ay: target.y };
  handler.use(world, hero, skill, slot);
  hero.input = { ...hero.input, ax: saved.ax, ay: saved.ay };
  return true;
}

export const STAR_BISMUTH_HANDLERS = {
  /**
   * 自鳴：技能急速 +v（mods），並且戰鬥中自動施放 Q→W→E→R（每 tick 換下一格；放出一個之後隔 castMinInterval 秒才再放：單人 0.05、多人 0.2）。
   * 規格在有引導中的技能時不放（本作：英雄有動作時）。
   */
  starAutoCast(world, hero, def, v, { level }) {
    applyMods(world, hero, def, level, def.params.mods ?? []);
    let index = -1, lastCast = -1e9; // 第一次試 Q
    every(world, hero, 1 / 60, (w, h) => {
      if (w.cutscene || !inCombat(w) || h.action || h.statuses.stun || h.castLock || h.knockedOut) return;
      if (w.tick - lastCast < ticks(w.heroes.length > 1 ? def.params.coopInterval : def.params.soloInterval)) return;
      index = (index + 1) % 4;
      if (autoCastSlot(w, h, ACTIVE[index])) lastCast = w.tick;
    });
  },

  /**
   * 越走越快：移動中（走路或衝刺之類的位移）或停下後 grace 秒內，移速加成以 max/ramp 每秒的速度升到 max（%）；之後以 max/decay 每秒降回 0。
   * max＝v，Q、R 沒有裝同一個記憶時 ×(1+nonDupAmp)（規格 HasSameTravelerMemory）。只有一個加成（不疊層），每 tick 以同一個 key 刷新。
   */
  starRampSpeed(world, hero, def, v, { level }) {
    const max = v * (hasSameTravelerMemory(world, hero) ? 1 : 1 + val(def, level, "nonDupAmp"));
    const up = max / val(def, level, "ramp") / 60, down = max / val(def, level, "decay") / 60, grace = ticks(val(def, level, "grace"));
    let s = 0, lastMove = -1e9;
    every(world, hero, 1 / 60, (w, h) => {
      if (Math.hypot(h.input.mx, h.input.my) > 0.1 || h.action?.kind === "dash") lastMove = w.tick;
      s = w.tick - lastMove <= grace ? Math.min(max, s + up) : Math.max(0, s - down);
      if (s > 0) addBuff(w, h, "moveSpeed", s / 100, 2 / 60, { key: "starRampSpeed" });
    });
  },

  /**
   * 破碎重生：受到致命傷時生命改為 hpRatio×最大生命、無敵 v 秒，並隨機摧毀一個裝著的記憶（Q/W/E/R 與被動）；之後這顆星就沒了（每局一次，state.used 跨房保留）。
   * 摧毀交給 run 層（world.flags.destroySkills → src/run/run_events.js）。
   */
  starSecondWind(world, hero, def, v, { level, state }) {
    if (state.used) return;
    const prev = hero.onFatal;
    hero.onFatal = (w, h) => {
      if (state.used) return prev ? prev(w, h) : false;
      state.used = true;
      h.hp = Math.max(1, Math.round(h.maxHp * val(def, level, "hpRatio")));
      h.invulnUntil = Math.max(h.invulnUntil, w.tick + ticks(v));
      h.dodgeInvuln = false;
      const slots = [...ACTIVE, "identity"].filter((s) => h.skills[s]);
      if (slots.length) {
        const slot = slots[Math.floor(nextFloat(w.rng) * slots.length)], sk = h.skills[slot];
        (w.flags.destroySkills ??= []).push({ slot, uid: sk.uid ?? 0, id: sk.id, seat: seatTag(w, h).seat ?? 0 });
      }
      emit(w, "status", { targetId: h.id, status: "fatalProtect", on: true });
      return true;
    };
  },
};
