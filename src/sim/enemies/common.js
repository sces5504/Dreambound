// 敵人共用工具：生成（規格屬性、難度、小頭目加成）、AI 決策週期、追擊、出招狀態機（通道 → 命中 → 收招）、被打斷。
// 每種敵人的 AI 在同資料夾的獨立檔案，只需決定「什麼時候出什麼招」。規格見 docs/spec/ENEMIES.md。

import { nextFloat } from "../rng.js";
import { coopMonsterBonus } from "../coop_scaling.js";
import { targetHero, nearestHero, primaryHero } from "../heroes.js"; // 多英雄：敵人的目標
import { addEntity, emit, ticks, moveEntity } from "../world.js";
import { angleTo, dist, wrapAngle } from "../geometry.js";
import { cancelAreasFrom } from "../areas.js";
import { slowFactor } from "../statuses.js";
import { MINIBOSS_RULES } from "../../content/enemies.js";
import { rollMirageSkin } from "../mirage_skin.js";
import { lucidOnEnemySpawn } from "../lucid_dreams.js"; // 清醒夢（宿命沼、狂野、慎水母）
import { limboOnEnemySpawn } from "../limbo.js"; // 靈薄獄（怪物加成、首領裝飾）
import { nextWaypoint } from "../room_path.js";
import { giveMiniBossEffect } from "../miniboss_effects.js"; // 小頭目的隨機特技（血棘、冰環、法球、旋箭、不穩爆裂）

/**
 * 生成敵人。
 * scale: { hp, damage, moveSpeed?, attackSpeed?, cooldownMult?, bossArmor?, miniBossArmor? } —— 生命倍率、AD/AP 倍率、移速／攻速加成、
 *   技能冷卻倍率（難度急速）、首領／小頭目護甲（見 run/difficulty.js）。
 * miniBoss: 小頭目（MINIBOSS_RULES 的通用加成＋個別修改＋隨機一個特技，src/sim/miniboss_effects.js）。
 * mirage: 生成後擲幻膚（src/sim/mirage_skin.js；召喚物、雕像、幻影傳 false）。
 */
export function createEnemy(world, contentId, x, y, { scale = { hp: 1, damage: 1 }, miniBoss = false, spawnTime: spawnGiven, spec = {}, mirage = true } = {}) {
  const def = world.content.get(contentId);
  const p = def.params;
  const spawnTime = spawnGiven ?? p.spawnTime ?? 0.75; // 出生演出時長（規格每種敵人不同）
  const mb = miniBoss ? MINIBOSS_RULES : null;
  const own = mb ? (mb.perEnemy[contentId] ?? world.content.get(contentId).params.miniBoss ?? {}) : {}; // 區域包的敵人把小頭目修改寫在自己的 params.miniBoss
  let power = scale.damage * (mb ? 1 + mb.powerBonus : 1);
  const facing = (world.focus || nearestHero(world, x, y)) ?? primaryHero(world); // 出生時面向：召喚牠的敵人的目標，不然就最近的英雄
  // 葉犬群：體型隨機，越大生命越多（規格 RoomMod_LeafPuppies）
  const rolled = spec.sizeRange ? spec.sizeRange[0] + nextFloat(world.rng) * (spec.sizeRange[1] - spec.sizeRange[0]) : 1;
  const hpMod = spec.sizeRange ? 1 + (spec.hpBase + spec.hpPerSize * (rolled - 1)) / 100 : 1;
  const typeHp = (miniBoss ? scale.miniBossHp ?? 1 : 1) * (def.boss ? scale.bossHp ?? 1 : 1);
  let hp = Math.round((p.hp + (mb ? mb.flatHp : 0)) * scale.hp * typeHp * hpMod); // 規格：平值（小頭目 +1300）先加，再乘區域／難度倍率
  const coop = coopMonsterBonus(world, def.boss ? "boss" : miniBoss ? "miniBoss" : "normal"); // 多人：依人數加生命與威力（單人＝null）
  if (coop) { hp = Math.round(hp * coop.hp); power *= coop.power; }
  const size = (mb ? mb.sizeScale : 1) * rolled * (scale.sizeScale ?? 1);
  const e = addEntity(world, {
    type: "enemy", team: "enemy", contentId, behavior: def.behavior, boss: !!def.boss, miniBoss, elite: miniBoss, monsterType: def.monsterType ?? "normal",
    x, y, r: p.radius * size, mass: p.mass * size, body: true, hittable: true,
    hp, maxHp: hp, armor: (def.boss ? scale.bossArmor : miniBoss ? scale.miniBossArmor : 0) ?? 0, // 規格難度 heroicBossArmor／miniBossArmor（夢魘 +25）
    cooldownMult: scale.cooldownMult ?? 1, // 規格難度 enemyAbilityHasteFlat → 冷卻倍率（src/run/difficulty.js）
    ad: p.ad * power, ap: p.ap * power,
    speed: p.speed * (1 + (scale.moveSpeed ?? 0)), speedBonus: 0, speedBonusUntil: 0,
    attackSpeed: 1 + (scale.attackSpeed ?? 0) + (mb ? mb.attackSpeedBonus + (own.attackSpeedBonus ?? 0) : 0),
    postScale: mb ? mb.postScale : 1,
    abilityHaste: mb ? (mb.abilityHaste ?? 0) + (own.abilityHaste ?? 0) : 0, // 小頭目的技能急速（通用 +50，個別再加：燼角伏獸 +100、囊砲重獸 +80；setCooldown）
    basicMove: mb ? p.basicMove ?? Object.keys(p.moves ?? {})[0] ?? "attack" : null, // 牠的普攻是哪一招（預設＝moves 的第一招；不是的話在資料寫 basicMove）：普攻不吃技能急速
    unstoppable: !!p.unstoppable || !!mb?.unstoppable,
    mods: own, moves: p.moves, params: p,
    statuses: {}, shields: [], marks: {},
    dir: angleTo(x, y, facing.x, facing.y),
    action: null, cooldowns: {}, charges: {}, ai: { nextThink: 0 },
    spawning: true, spawnUntil: world.tick + ticks(spawnTime),
    invulnUntil: 0,
  });
  e.interrupt = (w, self) => interruptEnemy(w, self);
  emit(world, "spawn", { entityId: e.id, contentId, x, y, elite: miniBoss, miniBoss, boss: e.boss, spawnTicks: ticks(spawnTime) });
  if (miniBoss) giveMiniBossEffect(world, e, spec.miniBossEffect ?? null); // 規格：小頭目另外抽一個特技（spec.miniBossEffect＝測試／指令指定）
  if (world.lucidFx) lucidOnEnemySpawn(world, e); // 規格 ClientEvent_OnEntityAdd（擲幻膚之前；沒選清醒夢時不呼叫）
  if (world.limbo) limboOnEnemySpawn(world, e, scale); // 規格 GameMod_Limbo.OnActorAdd（沒選靈薄獄時不呼叫）
  if (mirage) rollMirageSkin(world, e); // 規格 GameMod_MirageSkin.OnAfterSpawn（沒開幻膚時什麼都不做）
  return e;
}

/** 規格傷害：係數 × 敵人 AP（或 AD）。 */
export const enemyDamage = (e, coef, stat = "ap") => coef * (stat === "ad" ? e.ad : e.ap);

/** 收招時間（小頭目 ×0.5）。 */
export const postOf = (e, seconds) => seconds * e.postScale;

/** 通道時間（受攻速影響；規格：傷害延遲不受攻速影響）。 */
export const channelOf = (e, seconds) => seconds / e.attackSpeed;

/**
 * AI 決策週期：規格中有目標時每 0.5 秒（首領與小頭目 0.25 秒，EntityAI.cs）決定一次要不要放招。
 * 回傳 true 表示這個 tick 該做決策。
 */
export function thinkDue(world, e) {
  if (world.enemyClock < e.ai.nextThink) return false;
  e.ai.nextThink = world.enemyClock + ticks(thinkSeconds(e));
  return true;
}
/** 這隻敵人幾秒決策一次（「每秒機率」的招式用它換算成「每次決策的機率」）。 */
export const thinkSeconds = (e) => e.params.thinkInterval ?? (e.miniBoss ? 0.25 : 0.5);

/** 目前移速（含狂怒加速、冰緩）。 */
export function enemySpeed(world, e) {
  const bonus = e.speedBonusUntil > world.enemyClock ? e.speedBonus : 0;
  return e.speed * (1 + bonus);
}

/** AI 射程檢查（規格）：距離 − 目標外半徑 < 射程。 */
export function inRange(world, e, range) {
  const h = targetHero(world, e);
  return dist(e.x, e.y, h.x, h.y) - h.r < range;
}

/**
 * 被暈眩或打斷：取消預警與動作。招式跑到一半被清掉時，後面階段的 onEnd 不會跑，所以這裡負責善後（2026-12-03 稽核修正）：
 *   1. 這個階段、這個招式自己寫的 onInterrupt（還冷卻、放掉鎖…）。
 *   2. 小怪：隱身／穿透／騰空／跳躍高度／可否被打，回到牠第一次出招前的樣子（restFlags），不然會卡成隱形或浮空。
 *      首領有長時間隱身、不可選取的流程，所以只還原「這個招式開始時還正常」的旗標（startFlags）；
 *      其餘用招式的 unstoppable（不會被打斷）或 onInterrupt 處理。
 */
export function interruptEnemy(world, e) {
  const a = e.action;
  if (a) emit(world, "enemy.interrupt", { entityId: e.id, action: a.name });
  cancelAreasFrom(world, e.id);
  e.action = null;
  if (!a) return;
  a.phases[a.index]?.onInterrupt?.(world, e, a);
  a.onInterrupt?.(world, e, a);
  if (e.restFlags) Object.assign(e, e.restFlags);
  else if (a.startFlags) {
    // 首領：只把「這個招式開始時還正常、途中才改掉」的旗標改回來（招式開始時就隱身的流程不動它）
    const s = a.startFlags;
    if (!s.hidden) e.hidden = false;
    if (!s.phasing) e.phasing = false;
    if (!s.airborne) e.airborne = false;
    if (!s.jumpHeight) e.jumpHeight = 0;
    if (s.hittable) e.hittable = true;
  }
}

// 敵人用自己的時鐘 world.enemyClock（打擊停頓時不走）
export const ready = (world, e, move) => world.enemyClock >= (e.cooldowns[move] ?? 0) && !(e.noCastUntil > world.enemyClock); // noCastUntil：小頭目特技蓄力中不能出招（src/sim/miniboss_effects.js）
/** 技能冷卻秒數 → tick（乘難度的敵人技能急速 e.cooldownMult；各區域包自己的充能系統也用這個）。 */
// cdFloor：清醒夢「慎水母」的急速下限（規格 Lerp(floor, 1, 1/(1+急速/100))；cooldownMult 就是 1/(1+急速/100)）
export const cdTicks = (e, seconds) => ticks(seconds * (e.cdFloor ? e.cdFloor + (1 - e.cdFloor) * Math.min(1, e.cooldownMult ?? 1) : e.cooldownMult ?? 1));
/** 設定招式冷卻。小頭目的技能急速（e.abilityHaste，規格通用 +50）只縮短普攻以外的招式（規格 AbilityTrigger：冷卻 ÷(1＋急速/100)；普攻是 AttackTrigger，不吃急速）；哪一招是普攻＝e.basicMove。 */
export const setCooldown = (world, e, move, seconds) => { e.cooldowns[move] = world.enemyClock + moveCdTicks(e, move, seconds); };
/** 某一招的冷卻秒數 → tick，含小頭目的技能急速（普攻除外）。自己管充能的系統（熔脊、風桅、寂鐘原的充能）也要用這個，不然急速算不到。 */
export const moveCdTicks = (e, move, seconds) => cdTicks(e, e.abilityHaste && move !== e.basicMove ? seconds / (1 + e.abilityHaste / 100) : seconds);

export function distToHero(world, e) {
  const h = targetHero(world, e);
  return dist(e.x, e.y, h.x, h.y) - h.r - e.r;
}

export const angleToHero = (world, e) => { const h = targetHero(world, e); return angleTo(e.x, e.y, h.x, h.y); };

/** 朝目標走；原版房間看不到目標就沿流場繞路；撞到障礙就沿切線滑開，避免卡樹。 */
export function walkToward(world, e, tx, ty, speed, dt, stopAt = 0) {
  const d = dist(e.x, e.y, tx, ty);
  if (d <= stopAt) return false;
  // 原版房間：看不到目標時沿 BFS 流場繞牆（src/sim/room_path.js）
  const wp = world.room.grid ? nextWaypoint(world, e.x, e.y, tx, ty) : null;
  const a = wp && (wp.x !== tx || wp.y !== ty) ? angleTo(e.x, e.y, wp.x, wp.y) : angleTo(e.x, e.y, tx, ty);
  const step = Math.min(d - stopAt, speed * slowFactor(e) * dt);
  const sx = e.x, sy = e.y;
  moveEntity(world, e, Math.cos(a) * step, Math.sin(a) * step);
  const moved = dist(sx, sy, e.x, e.y);
  if (moved < step * 0.4) {
    // 卡住：往側邊繞
    e.ai.sideSign = e.ai.sideSign ?? (e.id % 2 ? 1 : -1);
    const side = a + (Math.PI / 2) * e.ai.sideSign;
    moveEntity(world, e, Math.cos(side) * step, Math.sin(side) * step);
    if (dist(sx, sy, e.x, e.y) < step * 0.3) e.ai.sideSign *= -1;
  }
  e.dir = turnDir(e.dir, a, 10 * dt);
  e.moving = true;
  return true;
}

export function walkAway(world, e, speed, dt) {
  const a = angleToHero(world, e) + Math.PI;
  moveEntity(world, e, Math.cos(a) * speed * slowFactor(e) * dt, Math.sin(a) * speed * slowFactor(e) * dt);
  e.dir = turnDir(e.dir, a + Math.PI, 10 * dt);
  e.moving = true;
}

function turnDir(from, to, maxStep) {
  const d = wrapAngle(to - from);
  return Math.abs(d) <= maxStep ? to : from + Math.sign(d) * maxStep;
}

/**
 * 開始一個招式。phases：[{ name, seconds, onStart?, onTick?, onEnd?, onInterrupt?, unstoppable? }]，依序執行（unstoppable＝只有這個階段不可阻擋）。
 * 這讓每個招式都能寫成「起手 → 判定 → 收招」的清楚階段表。
 * opts（選用）：
 *   unstoppable：這個招式施放期間不可阻擋（規格 unstoppableWhileCasting；轉階段也用）——暈眩、定身、擊退都無效，所以一定會跑完。
 *   onInterrupt(world, e, action)：招式被打斷（interruptEnemy）時的善後；某個階段專用的寫在那個階段的 onInterrupt。
 */
export function startAction(world, e, name, phases, opts = null) {
  const flags = { hidden: !!e.hidden, phasing: !!e.phasing, airborne: !!e.airborne, jumpHeight: e.jumpHeight ?? 0, hittable: e.hittable };
  if (!e.boss && !e.restFlags) e.restFlags = flags; // 小怪：第一次出招前的樣子（interruptEnemy 還原用）
  e.action = { name, phases, index: -1, t: 0, until: 0, data: {}, unstoppable: !!opts?.unstoppable, onInterrupt: opts?.onInterrupt ?? null, startFlags: e.boss ? flags : null };
  e.moving = false;
  advancePhase(world, e);
  emit(world, "enemy.action", { entityId: e.id, action: name });
}

function advancePhase(world, e) {
  const a = e.action;
  if (!a) return;
  a.phases[a.index]?.onEnd?.(world, e, a);
  if (e.action !== a) return;
  a.index++;
  const phase = a.phases[a.index];
  if (!phase) { e.action = null; return; }
  a.t = 0;
  a.until = world.enemyClock + ticks(phase.seconds);
  a.phaseName = phase.name;
  phase.onStart?.(world, e, a);
}

/** 每 tick 推進動作。回傳 true 表示仍在動作中（AI 不要做別的事）。 */
export function stepAction(world, e, dt) {
  const a = e.action;
  if (!a) return false;
  a.t += dt;
  a.phases[a.index]?.onTick?.(world, e, a, dt);
  if (e.action === a && world.enemyClock >= a.until) advancePhase(world, e);
  return true;
}
