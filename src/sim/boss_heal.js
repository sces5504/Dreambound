// 打倒首領後的回滿血：一朵療癒之花在英雄腳下綻放，3 秒內把生命慢慢補到滿（使用者指示）。
// 規格沒有這個機制（假設）：規格只有「首領必掉一顆回復球」（regenOrbDropChance 首領 1.0）與換區時把倒地的隊友設成滿血
// （ZoneManager.cs：isTravelingZone 且 isKnockedOut 才 SetHealth(maxHealth)），單人遊戲等於沒有。
// 狀態放在 world（不是英雄身上）：撿首領之魂等提交會重建英雄，補血要接著補到新的英雄。直接加生命、不經 combat.heal
// （不吃治療減少、不觸發「受到治療」類精華／星座，最後一 tick 一定補滿），結束時發一次 heal 事件顯示總量。
// 呼叫者：encounter.js（首領被打倒時 startBossHeal）。畫面：事件 hero.bossHeal（fx_recipes.js EVENT_FX，nature/healing-bloom 跟著英雄）。

// 多人：每位站著的英雄都補；狀態與結束時的 heal 事件以第一位英雄為準（單人完全照舊）。
import { emit, schedule, ticks, DT } from "./world.js";
import { primaryHero, heroesOf, isActiveHero } from "./heroes.js";

export const BOSS_HEAL_SECONDS = 3; // 假設：配合花的綻放（healing-bloom 約 3.3 秒）

/** 開始回滿血（同一個房間只會開始一次）。 */
export function startBossHeal(world) {
  if (world.bossHeal) return;
  const hero = primaryHero(world);
  if (!hero?.alive) return;
  world.bossHeal = { left: Math.max(1, ticks(BOSS_HEAL_SECONDS)), gained: 0 };
  emit(world, "hero.bossHeal", { heroId: hero.id, x: hero.x, y: hero.y, seconds: BOSS_HEAL_SECONDS });
  for (const h of heroesOf(world)) if (h !== hero && h.alive) emit(world, "hero.bossHeal", { heroId: h.id, x: h.x, y: h.y, seconds: BOSS_HEAL_SECONDS }); // 多人：每位都有一朵花
  schedule(world, DT, stepBossHeal);
}

/** 每 tick 補「缺少的生命 ÷ 剩下的 tick 數」，最後一 tick 補滿。 */
function stepBossHeal(world) {
  const st = world.bossHeal, hero = primaryHero(world);
  if (!st || st.left <= 0 || !hero?.alive) return;
  const before = hero.hp;
  hero.hp = st.left <= 1 ? hero.maxHp : Math.min(hero.maxHp, hero.hp + (hero.maxHp - hero.hp) / st.left);
  st.gained += Math.max(0, hero.hp - before);
  // 多人：其他站著的英雄一起補（被首領救起的人站起來之後也補到滿；使用者決定 Q15）
  for (const h of heroesOf(world)) if (h !== hero && isActiveHero(h)) h.hp = st.left <= 1 ? h.maxHp : Math.min(h.maxHp, h.hp + (h.maxHp - h.hp) / st.left);
  st.left--;
  if (st.left > 0) { schedule(world, DT, stepBossHeal); return; }
  if (st.gained >= 1) emit(world, "heal", { targetId: hero.id, amount: Math.round(st.gained), x: hero.x, y: hero.y, reason: "bossHeal" });
}
