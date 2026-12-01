// 敵人更新入口：出生動畫、暈眩、動作推進；有空時依規格決策週期 think()（放特殊招），否則 act()（追擊與普攻）。
// behavior 名稱 → AI 模組的對照表也在這裡。

import { emit } from "../world.js";
import { targetHero, pushFocus, popFocus } from "../heroes.js";
import { stepAction, thinkDue } from "./common.js";
import { aiPaused } from "../cutscene.js";
import { hound, scarab, spitter, warrior, treant, warriorMiniBossSummons } from "./basic_enemies.js";
import { riftcrown } from "./riftcrown.js";
import { inkSword, inkBlade, inkSpear, inkArcher, inkBeast } from "./ink_enemies.js";
import { inkBossA, inkBossB } from "./ink_bosses.js";
import { BATCH_ENEMY_AI } from "../batches/index.js";
import { handlerTable } from "../handler_table.js";
import { tickMiniBossEffect } from "../miniboss_effects.js";

// 區域包（src/sim/batches/zone_*.js 的 enemyAi）查的時候才合併，跟載入順序無關（見 handler_table.js）
export const ENEMY_AI = handlerTable({ hound, scarab, spitter, warrior, treant, riftcrown, inkSword, inkBlade, inkSpear, inkArcher, inkBeast, inkBossA, inkBossB }, () => BATCH_ENEMY_AI);

/** 更新一隻敵人。期間 world.hero＝牠的目標（heroes.js）；不管是 world.js 的步進還是房間修飾器自己叫的（夢魘幻影）都一樣。 */
export function updateEnemy(world, e, dt) {
  pushFocus(world, targetHero(world, e), e);
  runEnemy(world, e, dt);
  if (e.mbEffect && e.alive && !aiPaused(world)) tickMiniBossEffect(world, e); // 小頭目的隨機特技（跟牠原本的招式同時運作）
  popFocus(world);
}

function runEnemy(world, e, dt) {
  if (e.spawning) {
    if (world.tick < e.spawnUntil) return;
    e.spawning = false;
    e.ai.age = 0;
    emit(world, "spawn.done", { entityId: e.id });
  }
  e.moving = false;
  if (aiPaused(world)) return; // 過場演出：全域 AI 停用（規格 FOREST_ROOM_ENCOUNTERS）
  e.ai.age = (e.ai.age ?? 0) + dt;
  if (e.miniBoss) warriorMiniBossSummons(world, e);
  if (ENEMY_AI[e.behavior].preUpdate?.(world, e)) return; // 每 tick 的檢查（靛痕庭首領的生命門檻：受傷當下就進相位，會打斷目前的招式）
  if (e.statuses.stun) return;
  if (stepAction(world, e, dt)) return;
  if (e.holdUntil > world.enemyClock) return; // 小頭目的特技放完的呆滯：站著不動、不出招（src/sim/miniboss_effects.js）
  const h = targetHero(world, e); // 這隻敵人的目標（world.js 更新敵人時 world.hero 也是他）
  if (!h.alive) return;
  // 英雄隱身（鉚影「霧遁」）：不出招也不追
  // 2026-11-30 A 組：照規格改成「潛行中看不見，顯形（hero.revealedUntil：潛行 ≥0.65 秒後有敵人在 1.65 格內，顯形 1.45 秒）才看得見」
  if (h.stealthUntil > world.tick && !(h.revealedUntil > world.tick)) return;
  const ai = ENEMY_AI[e.behavior];
  const noCast = e.noCastUntil > world.enemyClock; // 小頭目的特技蓄力中：不能開始新的招式，照樣走路追人
  if (!noCast && thinkDue(world, e) && ai.think(world, e)) return;
  ai.act(world, e, dt);
}
