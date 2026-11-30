// 三誓斷界者（樞光庭首領，規格 Mon_Primus_BossPrimusAeron）的 AI 入口：建立、三相（Force 巨刃 → Adapt 術式 → Rage 雙刃）的招式鏈、每 tick 的更新。
//   轉階與適應在 zone_special_primus_phase.js（OATH_PHASE_TRANSITIONS／OATH_ADAPTATION）；死亡與結局在 zone_special_primus_ending.js（OATH_ENDING_FLOW）；
//   拋離的巨刃／雙刃在 zone_special_primus_blades.js；18 招在 zone_special_primus_moves.js；場地片塊在 zone_special_primus_arena.js。
// 決策每 0.25 秒（首領）：每次決策的擲骰不乘 dt（規格），條件順序與短路照 BOSS_PRIMUS.md。招式 AI 裡的血量門檻不是轉階條件（轉階只靠致死攔截）。

import { dist, angleTo } from "../geometry.js";
import { ready, inRange, walkToward, enemySpeed } from "../enemies/common.js";
import { roll, chargeReady, shieldOf, stepMovers } from "./zone_special_kit.js";
import { createArena, tickArena } from "./zone_special_primus_arena.js";
import { onFatal, installAdaptation, trackCombat, tickGuard, startPhaseChange, setForm } from "./zone_special_primus_phase.js";
import { onTrioathDeath } from "./zone_special_primus_ending.js";
import * as M from "./zone_special_primus_moves.js";

export { adaptationPlan } from "./zone_special_primus_phase.js";

// ---------------------------------------------------------------- 建立（規格 OnCreate）

function init(world, e) {
  if (e.ai.init) return;
  e.ai.init = true;
  e.ai.phase = "force";
  setForm(e, "greatsword"); // 顯示層讀（武器模組：greatsword／spells／dual／none）
  e.armorBroken = false;
  e.ai.used = {}; // 每招施放次數（測試與除錯看 AI 鏈是否走得到）
  e.onFatal = (w, self) => onFatal(w, self);
  e.onDeath = (w, self) => onTrioathDeath(w, self);
  createArena(world, e);
  installAdaptation(world, e);
  e.dir = angleTo(e.x, e.y, world.hero.x, world.hero.y);
  M.spawnAttack(world, e); // 登場震擊
}

/** 放招並記次數。 */
function cast(world, e, name, ...args) {
  e.ai.used[name] = (e.ai.used[name] ?? 0) + 1;
  return M[name](world, e, ...args);
}

// ---------------------------------------------------------------- 每 tick

export const primusTrioath = {
  preUpdate(world, e) {
    init(world, e);
    stepMovers(world, e, 1 / 60);
    tickArena(world, e);
    trackCombat(world, e);
    tickGuard(world, e);
    M.tickGoldRain(world, e);
    M.tickIceBlock(world, e);
    const pending = e.ai.pending;
    if (pending) {
      e.ai.pending = null;
      startPhaseChange(world, e, pending);
      return true;
    }
    return e.ai.locked || e.ai.phase === "transition" || e.ai.phase === "dead"; // 轉換中（含新相位寫入後的 postDaze）不行動
  },
  think(world, e) {
    const ph = e.ai.phase;
    if (ph === "force") return thinkForce(world, e);
    if (ph === "adapt") return thinkAdapt(world, e);
    if (ph === "rage") return thinkRage(world, e);
    return false;
  },
  act(world, e, dt) {
    init(world, e);
    const h = world.hero, basic = M.basicOf(e), m = e.moves[basic];
    if (inRange(world, e, m.range) && ready(world, e, basic)) return cast(world, e, basic);
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 1.5);
  },
};

const frac = (e) => e.hp / e.maxHp;
const can = (world, e, move) => ready(world, e, move);
const reach = (world, e, move) => inRange(world, e, e.moves[move].range);

/** Force（巨刃）：BOSS_PRIMUS.md「Force：巨刃」的三段。 */
function thinkForce(world, e) {
  const hp = frac(e), mv = e.moves;
  if (hp < mv.goldRain.hp && can(world, e, "goldRain")) { cast(world, e, "goldRain"); return true; }
  // 墜刃：沒有 return（同一步可以再出下面的招）
  if (hp < mv.drop.hp && roll(world) < mv.drop.chance && can(world, e, "drop")) cast(world, e, "castDrop");
  if (hp < mv.jump.hp && roll(world) < mv.jump.chance && can(world, e, "jump") && reach(world, e, "jump")) { cast(world, e, "jump"); return true; }
  if (roll(world) < mv.swipe.chance && can(world, e, "swipe") && reach(world, e, "swipe")) { cast(world, e, "swipe"); return true; }
  if (chargeReady(world, e, "dash") && dist(e.x, e.y, world.hero.x, world.hero.y) > mv.dash.minDistance) { cast(world, e, "dash"); return true; }
  if (hp < mv.grab.hp && roll(world) < mv.grab.chance && can(world, e, "grab") && reach(world, e, "grab")) { cast(world, e, "grab"); return true; }
  return false;
}

/** Adapt（術式）：互斥依序 Doom → SmiteStorm → Starfall → IceBlock → Arbalest → Dash → 追擊。 */
function thinkAdapt(world, e) {
  const hp = frac(e), mv = e.moves;
  if (hp < mv.doom.hp && can(world, e, "doom")) { cast(world, e, "doom"); return true; }
  if (hp < mv.smiteStorm.hp && roll(world) < mv.smiteStorm.chance && can(world, e, "smiteStorm")) { cast(world, e, "smiteStorm"); return true; }
  if (roll(world) < mv.starfall.chance && can(world, e, "starfall")) { cast(world, e, "starfall"); return true; }
  if (hp < mv.iceBlock.hp && roll(world) < mv.iceBlock.chance && can(world, e, "iceBlock")) { cast(world, e, "iceBlock"); return true; }
  if (hp < mv.arbalest.hp && roll(world) < mv.arbalest.chance && can(world, e, "arbalest") && reach(world, e, "arbalest")) { cast(world, e, "arbalest"); return true; }
  if (roll(world) < mv.dash.chance && chargeReady(world, e, "dash")) { cast(world, e, "dash"); return true; }
  return false;
}

/** Rage（雙刃）：比例＝(生命＋護盾)/最大生命（不夾）；Silence → Delusion → DashAttack → Dash → 追擊。 */
function thinkRage(world, e) {
  const ratio = (e.hp + shieldOf(e)) / e.maxHp, mv = e.moves;
  if (ratio < mv.massSilence.ratio && can(world, e, "massSilence")) { cast(world, e, "massSilence"); return true; }
  if (ratio < mv.massDelusion.ratio && can(world, e, "massDelusion")) { cast(world, e, "massDelusion"); return true; }
  if (ratio < mv.dashAttack.ratio && roll(world) < mv.dashAttack.chance && can(world, e, "dashAttack")) { cast(world, e, "dashAttack"); return true; }
  if (roll(world) < mv.dash.chance && chargeReady(world, e, "dash")) { cast(world, e, "dash"); return true; }
  return false;
}

export default { enemyAi: { primusTrioath } };
