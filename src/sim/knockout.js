// 多人的倒地與復活（規格 portable/HERO_KNOCKOUT.md；摘要 docs/spec/COOP.md 第 6 節）。單人沒有倒地：生命歸零就是死亡（combat.js 照舊）。
//   倒地：不是死亡。不能行動、打不到、敵人不把他當目標；還有人站著房間就繼續；全員倒地＝失敗（world.flags.heroDead，session 等 4 秒結算）。
//   復活的來源：①首領倒下 → 1 秒＋0.3 秒後，每 0.25 秒救起一位，生命 40%；②遺魂（隊友在遺魂旁按 F）→ 滿血；③換區 → 滿血（session 處理）。
//     復活後 4 秒無敵。
//   倒地會帶到下一個房間（建英雄時 setup.knockedOut）。
// 假設（規格的遺魂是「依難度的距離、偏好接近出口」選一個房間放遺魂祭壇，本作先簡化）：遺魂出現在「這個房間清完之後」的祭壇位置旁
//   （非戰鬥房一進來就有；首領房不放——首領倒下本來就會救人）；倒地超過 1 秒才會出現。
// 呼叫者：combat.js（killEntity、首領倒下）、world.js（每 tick tickKnockout、建房時還原倒地）。畫面：事件 hero.down／hero.revive／soul.appear，道具 look "soul"。

import { addEntity, emit, schedule, ticks } from "./world.js";
import { heroesOf, isActiveHero, activeHeroes } from "./heroes.js";
import { dist } from "./geometry.js";

export const KNOCKOUT = {
  bossReviveDelay: 1.3, // 首領倒下後多久開始救人（規格 1 秒＋0.3 秒）
  bossReviveGap: 0.25, // 一位接一位的間隔
  bossReviveRatio: 0.4, // 首領救起：40% 生命
  soulRatio: 1, // 遺魂救起：滿血（規格資源值 1.0）
  invuln: 4, // 復活後無敵秒數
  soulDelay: 1, // 倒地多久之後遺魂才會出現
  soulRange: 2.6, // 在遺魂旁多近按 F
};

/** 讓英雄倒地。silent：建房時還原上一間的倒地狀態（不發事件、不算這一下的擊倒）。 */
export function knockOut(world, hero, killer = null, { silent = false } = {}) {
  if (hero.knockedOut) return;
  hero.knockedOut = true;
  hero.downTick = world.tick;
  hero.hp = 0;
  hero.hittable = false;
  hero.action = null; hero.knock = null; hero.phasing = false;
  hero.statuses = {}; hero.shields = [];
  if (silent) return;
  emit(world, "hero.down", { heroId: hero.id, x: hero.x, y: hero.y, byId: killer?.id ?? 0 });
  if (!heroesOf(world).some(isActiveHero)) { // 全員倒地：失敗（跟單人死亡同一個旗標，session 等 4 秒結算）
    world.flags.heroDead = true;
    emit(world, "hero.death", { x: hero.x, y: hero.y });
    world.hitstop = Math.max(world.hitstop, ticks(0.4));
  }
}

/** 救起倒地的英雄：生命＝最大生命 × ratio（至少 1），無敵幾秒。 */
export function reviveHero(world, hero, ratio = 1) {
  if (!hero.knockedOut) return false;
  hero.knockedOut = false;
  hero.hittable = true;
  hero.hp = Math.max(1, Math.round(hero.maxHp * ratio));
  hero.invulnUntil = Math.max(hero.invulnUntil ?? 0, world.tick + ticks(KNOCKOUT.invuln));
  hero.dodgeInvuln = false;
  world.flags.heroDead = false;
  for (const e of world.entities) if (e.alive && e.type === "prop" && e.kind === "soul" && e.heroId === hero.id) e.alive = false; // 他的遺魂消失
  emit(world, "hero.revive", { heroId: hero.id, x: hero.x, y: hero.y, ratio });
  return true;
}

/** 首領倒下：倒地的英雄一位一位站起來（40% 生命）。 */
export function reviveAfterBoss(world) {
  schedule(world, KNOCKOUT.bossReviveDelay, (w) => {
    heroesOf(w).filter((h) => h.knockedOut).forEach((h, i) => schedule(w, KNOCKOUT.bossReviveGap * i, (w2) => {
      const hero = heroesOf(w2).find((x) => x.id === h.id); // 中途可能換過配裝（重建英雄）
      if (hero) reviveHero(w2, hero, KNOCKOUT.bossReviveRatio);
    }));
  });
}

/** 每 tick：放遺魂、處理「隊友在遺魂旁按 F」。單人或沒有人倒地時什麼都不做。 */
export function tickKnockout(world) {
  if (world.heroes.length <= 1) return;
  const down = world.heroes.filter((h) => h.knockedOut);
  if (!down.length) return;
  const standing = activeHeroes(world);
  if (!standing.length) return;
  const souls = world.entities.filter((e) => e.alive && e.type === "prop" && e.kind === "soul");
  // 放遺魂：房間清完（或本來就不是戰鬥房）、不是首領房、倒地超過 1 秒、還沒有他的遺魂
  if (world.flags.cleared && world.nodeType !== "boss") {
    const at = world.room.altar ?? world.room.heroSpawn ?? { x: world.room.w / 2, y: world.room.h / 2 };
    down.forEach((h, i) => {
      if (souls.some((s) => s.heroId === h.id) || world.tick - (h.downTick ?? 0) <= ticks(KNOCKOUT.soulDelay)) return;
      const soul = addEntity(world, { type: "prop", kind: "soul", look: "soul", team: "neutral", hittable: false, body: false, x: at.x + 1.6 * Math.cos(i * 2.1 + 0.6), y: at.y + 1.6 * Math.sin(i * 2.1 + 0.6), r: 0.5, hp: 1, maxHp: 1, heroId: h.id, statuses: {} });
      souls.push(soul);
      emit(world, "soul.appear", { entityId: soul.id, heroId: h.id, x: soul.x, y: soul.y });
    });
  }
  // 站著的隊友在遺魂旁按 F → 救起那位英雄
  for (const hero of standing) {
    if (!hero.interactRequested) continue;
    const soul = souls.find((s) => s.alive && dist(hero.x, hero.y, s.x, s.y) <= KNOCKOUT.soulRange);
    if (!soul) continue;
    const target = world.heroes.find((h) => h.id === soul.heroId);
    if (target && reviveHero(world, target, KNOCKOUT.soulRatio)) {
      hero.interactRequested = false; // 這一下 F 用掉了（session 不再拿去做別的互動）
      emit(world, "soul.use", { x: soul.x, y: soul.y, heroId: target.id, byId: hero.id });
    }
  }
}
