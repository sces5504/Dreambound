// 空殼巡獵者（規格 Mon_Special_BossObliviax，隱藏首領）的主 AI：每次決策的招式順序（BOSS_OBLIVIAX.md「每次AIUpdate的順序」）、
//   連鎖暗隙換位（普攻結束擲到的 1.5 秒窗口）、週期暗隙換位（[1.5,6] 秒）、追擊與普攻、出生定身 3.5 秒、英雄倒下時的收尾笑。
// 招式在 zone_special_obliviax_moves.js，幻影攻陣與黑曜承影在 zone_special_obliviax_charge.js（主 AI 不派送，見規格）。
// 由 zone_special.js 合併進 ENEMY_AI。交接：docs/zones/special_obliviax.md。

import { ticks } from "../world.js";
import { dist } from "../geometry.js";
import { ready, inRange, walkToward, enemySpeed } from "../enemies/common.js";
import { roll, rollRange } from "./zone_special_kit.js";
import { hero } from "./zone_special_obliviax_kit.js";
import * as M from "./zone_special_obliviax_moves.js";
import { chargeSequence, stepMissiles, obliviaxPhantom } from "./zone_special_obliviax_charge.js";

/** 全部 10 個 At 配置（測試直接呼叫用）。 */
export const MOVES = {
  atk: M.atk, dashAtk: M.dashAtk, turnAtk: M.turnAtk, turretMode: M.turretMode, needleAtk: M.needleAtk,
  artillery: M.artillery, backStep: M.backStep, shadowWalk: M.shadowWalk, chargeSequence, laugh: M.laugh,
};

// ---------------------------------------------------------------- 建立

function init(world, e) {
  if (e.ai.init) return;
  e.ai.init = true;
  e.ai.chainTime = -Infinity; // 規格 _chainAttackRequestTime
  // 規格 OnStartServer：lastShadowWalkTime＝現在、間隔 Random.Range(1.5, 6)
  e.ai.lastShadowWalk = world.enemyClock;
  e.ai.shadowInterval = rollRange(world, e.params.shadowWalkInterval[0], e.params.shadowWalkInterval[1]);
  // 規格 EntityVisual.dazeAfterSpawnDuration 3.5：出生完成後定身（登場演出吃掉的部分不重複算）
  const dazeEnd = e.spawnUntil + ticks(e.params.spawnDaze);
  e.ai.dazeUntil = world.enemyClock + Math.max(0, dazeEnd - world.tick);
  // 陣針反擊的受擊計數：combat.js 對任何目標都會呼叫 incomingMods（扣血前、護甲之後），這裡只數不改傷害
  e.incomingMods = [...(e.incomingMods ?? []), (w, t, hitInfo, dealt) => { M.countNeedleHit(w, t, hitInfo); return dealt; }];
  e.onDeath = (w, self) => M.endStance(w, self);
}

// ---------------------------------------------------------------- 決策（規格 AIUpdate）

/** 規格 Helper_CanBeCast：沒有在出招、冷卻好了。 */
const can = (world, e, move) => !e.action && ready(world, e, move);
const reach = (world, e, move) => inRange(world, e, e.moves[move].range);

/**
 * 一次決策。回傳 { cast: 招式名 | null, consumed: true＝這輪不追擊 }。條件短路與亂數耗用順序照規格：
 *   未解鎖（生命門檻）的段落不抽亂數；先抽 random < p 再看可否施放／射程；前段成功就不往下抽。
 */
export function decide(world, e) {
  const h = hero(world), mv = e.moves, now = world.enemyClock;
  const p = e.params.skillChance * (e.params.thinkInterval ?? 0.25); // 規格 skillChance × deltaTime（不 clamp）
  const f = e.hp / e.maxHp;
  // 1. 連鎖請求：1.5 秒內（嚴格 <）、暗隙換位可放、在射程 → 重設普攻冷卻、換位、清請求
  if (now - e.ai.chainTime < ticks(mv.atk.chainWindow) && can(world, e, "shadowWalk") && reach(world, e, "shadowWalk")) {
    e.cooldowns.atk = 0;
    e.ai.chainTime = -Infinity;
    return { cast: "shadowWalk", consumed: true };
  }
  // 2. 直線貫衝、3. 環掃散種（永遠解鎖）
  if (roll(world) < p && can(world, e, "dashAtk") && reach(world, e, "dashAtk")) return { cast: "dashAtk", consumed: true };
  if (roll(world) < p && can(world, e, "turnAtk") && reach(world, e, "turnAtk")) return { cast: "turnAtk", consumed: true };
  // 4. 定點獵射：選最遠的有效英雄（單人＝這位）；有沒有人可選都 return
  if (roll(world) < p && can(world, e, "turretMode")) return { cast: h?.alive ? "turretMode" : null, consumed: true };
  // 5. 陣針反擊（0.125 < 生命 < 0.6666，上下界都不含）
  if (f < mv.needleAtk.hpMax && roll(world) < p && can(world, e, "needleAtk") && reach(world, e, "needleAtk") && f > mv.needleAtk.hpMin) return { cast: "needleAtk", consumed: true };
  // 6. 追跡落砲（生命 < 0.7111）
  if (f < mv.artillery.hp && roll(world) < p && can(world, e, "artillery") && reach(world, e, "artillery")) return { cast: "artillery", consumed: true };
  // 7. 退步暗震（生命 < 0.4555，機率 2p）
  if (f < mv.backStep.hp && roll(world) < p * mv.backStep.chanceMul && can(world, e, "backStep") && reach(world, e, "backStep")) return { cast: "backStep", consumed: true };
  // 週期暗隙換位：到期就重設時鐘與間隔（就算機率失敗也這輪不追擊）；門檻＝普攻射程 5＋1，用中心距離（三維 Vector3.Distance）
  if (now - e.ai.lastShadowWalk > ticks(e.ai.shadowInterval)) {
    e.ai.lastShadowWalk = now;
    e.ai.shadowInterval = rollRange(world, e.params.shadowWalkInterval[0], e.params.shadowWalkInterval[1]);
    const threshold = mv.atk.range + e.params.shadowWalkThresholdOffset;
    const close = dist(e.x, e.y, h.x, h.y) < threshold;
    const chance = close ? e.params.shadowWalkCloseChance : e.params.shadowWalkFarChance;
    if (roll(world) > chance) return { cast: null, consumed: true }; // 等號通過
    return { cast: "shadowWalk", consumed: true }; // 這段沒有額外的可施放／射程檢查
  }
  return { cast: null, consumed: false }; // 追擊
}

export const obliviaxHunter = {
  preUpdate(world, e) {
    init(world, e);
    stepMissiles(world, e);
    if (e.ai.charge) return true; // 幻影攻陣（隱身與時間表由 schedule 驅動）
    if (!e.action) { // 保險：動作被外力清掉時（例：clearTransient）把換位的隱藏、外觀模式收回
      if (e.hidden) { e.hidden = false; e.phasing = false; }
      if (e.drawFlags) e.drawFlags = null;
      if (e.ai.needle) M.endStance(world, e);
    }
    // 收尾：遊戲結束（英雄倒下）且笑可用 → 自動施放（不需要目標）；updateEnemy 在英雄死後不會呼叫 think，所以放在這裡
    if (!hero(world)?.alive && !e.action && ready(world, e, "laugh")) { M.laugh(world, e); return false; }
    if (world.enemyClock < e.ai.dazeUntil) return true; // 出生定身
    return false;
  },
  think(world, e) {
    init(world, e);
    if (!hero(world)?.alive) return false;
    const d = decide(world, e);
    if (d.cast) MOVES[d.cast](world, e);
    return d.consumed;
  },
  act(world, e, dt) {
    init(world, e);
    if (e.action) return;
    const h = hero(world), m = e.moves.atk;
    if (!h?.alive) return;
    // 規格 Helper_ChaseTarget：普攻在射程內就出手，否則追
    if (inRange(world, e, m.range) && ready(world, e, "atk")) return M.atk(world, e);
    if (walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 1.5)) e.ai.chasedTick = world.tick; // 暗隙換位的自身預測用
  },
};

export default { enemyAi: { obliviaxHunter, obliviaxPhantom } };
