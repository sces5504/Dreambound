// 暮顎吞誓者（規格 Mon_Special_BossMaw，隱藏首領）的 AI：每場洗牌抽 8 招的技能表、依生命取前 4／6／8 項逐項擲骰（同一步可多次派送）、
//   暗羽換位優先、缺血護盾回復（Se_..._ShieldConversion）、限時效果到期、伴獸鎖、生命門檻的演出（只是畫面：字卡＋推鏡）。
// 招式在 zone_special_maw_moves.js（上）與 zone_special_maw_moves_b.js（下，含棘契伴獸 AI）；小工具在 zone_special_maw_kit.js。
// 由 zone_special.js 合併進 ENEMY_AI。規格：portable/BOSS_MAW.md、behavior/csharp/Mon_Special_BossMaw.cs。交接：docs/zones/special_maw.md。

import { emit, ticks } from "../world.js";
import { dist } from "../geometry.js";
import { ready, inRange, walkToward, enemySpeed } from "../enemies/common.js";
import { roll, chargeReady, setCharges, stepMovers, banner } from "./zone_special_kit.js";
import { hero, intRange, castLocked, releaseCooldown, resetForm, tickTimed, stepThings } from "./zone_special_maw_kit.js";
import { MOVES_A } from "./zone_special_maw_moves.js";
import { MOVES_B, tickOverdrive, mawPactBeast } from "./zone_special_maw_moves_b.js";
import { cameraCue } from "../cutscene.js"; // 推鏡（鏡頭離開英雄時給英雄無敵）

export const MOVES = { ...MOVES_A, ...MOVES_B };
const CHARGED = ["shadowWalk", "sliceThroat"]; // 規格 maxCharges 2

// ---------------------------------------------------------------- 建立

/**
 * 規格 OnCreate：把 totalSkillList 複製到暫存列表，i=0…Count−1 各抽整數 Range(i, Count) 與 i 交換（含最後一次），取前 min(8, Count)。
 * 回傳抽好的列表（同一場戰鬥不重抽）。
 */
export function shuffleSkills(world, list, max) {
  const out = list.slice();
  for (let i = 0; i < out.length; i++) {
    const j = intRange(world, i, out.length);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.slice(0, Math.min(max, out.length));
}

/** 依目前生命取用技能表的前幾項：嚴格 < 0.35 → 8、嚴格 < 0.75 → 6、其餘 4（可回升，沒有單向旗標）。 */
export function skillCount(e) {
  const p = e.params, f = e.hp / e.maxHp;
  const n = f < p.tiers.phase2 ? p.maxSkills : f < p.tiers.phase1 ? p.tiers.counts[1] : p.tiers.counts[0];
  return Math.min(n, e.ai.skills?.length ?? n);
}
const tierOf = (e) => { const f = e.hp / e.maxHp, t = e.params.tiers; return f < t.phase2 ? 2 : f < t.phase1 ? 1 : 0; };

function init(world, e) {
  if (e.ai.init) return;
  e.ai.init = true;
  e.ai.skills = shuffleSkills(world, e.params.skillList, e.params.maxSkills);
  e.ai.baseSpeed = e.speed; e.ai.baseArmor = e.armor ?? 0;
  e.ai.topTier = 0;
  e.ai.castLock = 0;
  resetForm(e);
  for (const mv of CHARGED) setCharges(world, e, mv, e.moves[mv].charges, e.moves[mv].cooldown);
  // 缺血護盾：Stacking 初始 0、計時欄位初值 0（規格沒有在建立時設成當下）
  e.ai.sc = { shield: { amount: 0, until: Infinity, mawConversion: true }, max: 0, lastUpdate: 0, lastDamage: 0, lastHp: e.hp, seen: new Map() };
  // 規格 OnCreate 4 秒吼叫＋Daze 1.5（只在演出中）：登場演出 5 秒、AI 在演出後才開始，Daze 已被演出吃掉；保險起見把 5.5 秒前的施放鎖住
  const roarEnd = e.bornTick + ticks(e.params.roar.at + e.params.roar.daze);
  if (world.tick < roarEnd) e.ai.castLock = world.enemyClock + (roarEnd - world.tick);
  // 規格 OnDeath：3.5 秒後在倒下處建立「噬願餘核」（skipBossSoulFlow）。onFatal 不攔截死亡，只把祭壇需求留給 session（見交接文件）。
  e.onFatal = (w, self) => {
    const D = self.params.death;
    w.flags.specialBossShrine = { kind: D.shrine, contentId: self.contentId, x: self.x, y: self.y, at: w.tick + ticks(D.shrineDelay), uniqueReward: D.uniqueReward, uniqueChance: D.uniqueChance, skillCount: D.skillCount, skillBonusLevel: D.skillBonusLevel, restoredSkillBonusLevel: D.restoredSkillBonusLevel, skipBossSoul: !!self.params.skipBossSoul };
    return false;
  };
}

// ---------------------------------------------------------------- 缺血護盾（規格 Se_Mon_Special_BossMaw_ShieldConversion）

/** 每 tick：記錄受傷時刻；每 > 0.25 秒更新上限＝缺少生命×0.15；距上次受傷 > 6 秒且盾 < 上限 → 每秒補 最大生命×0.01，超過上限才夾回。 */
export function tickShieldConversion(world, e, dt = 1 / 60) {
  const P = e.params.shieldConversion, sc = e.ai.sc, now = world.enemyClock;
  // 受傷偵測：生命下降，或任何一面護盾被打掉（到期消失不算）
  let hurt = e.hp < sc.lastHp - 1e-9;
  const next = new Map();
  for (const s of e.shields) {
    const before = sc.seen.get(s);
    if (before !== undefined && s.amount < before - 1e-9) hurt = true;
    next.set(s, s.amount);
  }
  for (const [s, before] of sc.seen) if (!next.has(s) && before > 0.5 && s.until > world.tick) hurt = true;
  if (hurt) sc.lastDamage = now;
  if (now - sc.lastUpdate > ticks(P.update)) { sc.max = Math.max(0, e.maxHp - e.hp) * P.ratio; sc.lastUpdate = now; }
  const shield = sc.shield;
  if (now - sc.lastDamage > ticks(P.recharge) && shield.amount < sc.max) {
    shield.amount += e.maxHp * P.perSecond * dt;
    if (shield.amount > sc.max) shield.amount = sc.max;
    if (shield.amount > 0.5 && !e.shields.includes(shield)) e.shields.unshift(shield); // 被打光後（combat 移除了）重新掛上
  }
  if (!e.shields.includes(shield) && shield.amount <= 0.5) shield.amount = 0;
  sc.lastHp = e.hp;
  sc.seen = new Map(e.shields.map((s) => [s, s.amount]));
}

// ---------------------------------------------------------------- 每 tick

function tickLocks(world, e) {
  // 冷卻鎖保險（規格 lockCooldownUntilKilled 的實例異常結束時）
  for (const [mv, lock] of Object.entries(e.ai.cdLocks ?? {})) if (mv !== "moonlightPact" && world.enemyClock >= lock.until) releaseCooldown(world, e, mv);
  // 棘契伴獸：冷卻與施放鎖到伴獸死亡
  if (e.ai.pact) {
    const b = world.entities.find((x) => x.id === e.ai.pact);
    if (!b || !b.alive) { e.ai.pact = null; releaseCooldown(world, e, "moonlightPact"); }
  }
  if (world.enemyClock >= (e.ai.formUntil ?? Infinity)) resetForm(e);
  if (!e.action && e.alpha !== undefined && !e.ai.keepAlpha) e.alpha = undefined;
}

/** 生命門檻的演出（本作設計，只是畫面）：第一次跌破 75%／35% 時打字卡、推鏡、怒氣環。技能數本身每步依當下生命重算。 */
function tickTier(world, e) {
  const t = tierOf(e);
  if (t <= e.ai.topTier) return;
  e.ai.topTier = t;
  banner(world, t === 2 ? "mawTier2" : "mawTier1");
  emit(world, "enemy.rage", { entityId: e.id, x: e.x, y: e.y });
  cameraCue(world, { focus: { entityId: e.id }, zoom: 1.45, seconds: 1.2 });
}

/** 規格 Helper_CanBeCast：沒有在出招、沒有被只封技能的通道鎖住、冷卻／充能好了；棘契伴獸還在時不能再召喚。 */
export function canCast(world, e, move) {
  if (e.action || castLocked(world, e)) return false;
  if (move === "moonlightPact" && e.ai.pact) return false;
  return CHARGED.includes(move) ? chargeReady(world, e, move) : ready(world, e, move);
}

export const mawDevourer = {
  preUpdate(world, e) {
    init(world, e);
    stepMovers(world, e, 1 / 60);
    stepThings(world, e, 1 / 60);
    tickShieldConversion(world, e);
    tickTimed(world, e);
    tickOverdrive(world, e);
    tickLocks(world, e);
    tickTier(world, e);
    return false;
  },
  think(world, e) {
    init(world, e);
    const h = hero(world);
    if (!h?.alive) return false;
    const dt = e.params.thinkInterval ?? 0.25, mv = e.moves;
    // 暗羽換位：可施放 → 在射程 → random < 0.4×dt（短路順序照 C#），成功就 return（這一步不再看技能表）
    if (canCast(world, e, "shadowWalk") && inRange(world, e, mv.shadowWalk.range) && roll(world) < e.params.shadowWalkChance * dt) { MOVES.shadowWalk(world, e); return true; }
    const n = skillCount(e);
    for (let i = 0; i < n; i++) {
      const s = e.ai.skills[i];
      if (roll(world) >= s.chance * dt) continue; // 先擲骰（一定耗亂數），再看可否施放
      if (!canCast(world, e, s.move)) continue;
      if (s.checkRange && !inRange(world, e, mv[s.move].range)) continue;
      if (s.customRange > 0 && dist(e.x, e.y, h.x, h.y) > s.customRange) continue;
      MOVES[s.move](world, e); // 成功也不 break：下一項重新看當時狀態（出招中 → 不能再施放，只耗掉擲骰）
    }
    return false; // 最後總會追擊（act）
  },
  act(world, e, dt) {
    init(world, e);
    if (e.action) return;
    const h = hero(world), m = e.moves.atk;
    if (!h?.alive) return;
    if (!castLocked(world, e) && inRange(world, e, m.range) && ready(world, e, "atk")) return MOVES.atk(world, e);
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 1.2);
  },
};

export default { enemyAi: { mawDevourer, mawPactBeast } };
