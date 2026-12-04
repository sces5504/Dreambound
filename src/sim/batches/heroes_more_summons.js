// 召喚物的最小系統（本作設計：引擎原本沒有召喚系統；輕語的葉犬、月獸，以及記憶「芒童」「熔心龍」的幼龍共用）。
//   實體：type "summon"、team "hero"（英雄的招式打不到它，敵人的範圍／投射物打得到）、contentId＝召喚它的技能 ID（素材綁定用）。
//   行為：有指令目標就追打；否則找附近最近的敵人；沒有敵人就跟在英雄身邊。普攻＝起手 → 矩形判定（傷害用英雄 AP，
//         經 strike() 計算，所以有統一特效、精華與說明卡數值）。被暈眩時不動。存在時間到就消失。
//   驅動：stepWorld 只更新英雄與敵人，所以每個 world 第一次召喚時掛一個每 tick 重新排程的 schedule（hitstop 期間自然暫停）。
//   選項（預設都關，葉犬／月獸不受影響）：stationary（不移動、不聽移動指令、不受英雄距離牽制）、body（是否推擠）、unstoppable、
//   aggro（找敵人範圍）、firstAttack（第一次攻擊前的等待）、attack.resolve（自訂攻擊判定，取代前方矩形）、think（自訂閒置行為，
//   取代追打／跟隨，例如幼龍盤旋）、dieOnUnequip（卸下技能就消失）。
//   林息令、生息環、葉旋步等「所有召喚物」效果透過 summonsOf(world) 一起作用在這些召喚物上。
// 呼叫者：src/sim/batches/heroes_more_nachia.js、src/sim/batches/memories_rare_b_rare.js（芒童）、memories_rare_b_legendary.js（熔心龍）。

import { addEntity, emit, schedule, enemiesOf, moveEntity, ticks, findEntity } from "../world.js";
import { dist, dist2, angleTo } from "../geometry.js";
import { slowFactor } from "../statuses.js";
import { killEntity } from "../combat.js";
import { strike } from "../skills/skill_kit.js";
import { currentAttackSpeed, currentMoveSpeed } from "../hero.js";
import { buffSum } from "./heroes_more_common.js";
import { actorAttackEffect } from "./heroes_more_nachia.js";
import { heroById } from "../heroes.js";
import { reachableSpot } from "../room_path.js";

const TAG = "heroes_more";
const LEASH = 9; // 離英雄超過這個距離就先回來（本作設計）
const AGGRO = 9; // 自己找敵人的範圍（本作設計）
// 卡住救援（使用者 2026-12-04：「輕語的召喚物有時候會被地形太窄卡住，離玩家太遠而且都沒有動，自動傳送到玩家旁邊」）：
// 離主人超過 STUCK_FAR 格、而且 STUCK_TIME 秒內移動不到 STUCK_MOVE 格（攻擊中不算）→ 傳送到主人身後走得到的地方。
const STUCK_FAR = 6, STUCK_TIME = 1.5, STUCK_MOVE = 0.4;

/** 這個系統的召喚物（kind：leafHound／fenrir／littleBaam／moltenDragon）。 */
export const summonsOf = (world, kind = null) => world.entities.filter((e) => e.alive && e.type === "summon" && e.summonTag === TAG && (!kind || e.kind === kind));

/** 召喚物所屬的技能實例：英雄身上同 ID 的技能（換技能會重建英雄，所以每次重新找）；被卸下則用建立時的快照。 */
export function ownerSkill(world, skillId, snap) {
  for (const sk of Object.values(world.hero?.skills ?? {})) if (sk.id === skillId) return sk;
  return snap;
}
export const isEquipped = (world, skillId) => Object.values(world.hero?.skills ?? {}).some((sk) => sk.id === skillId);

/**
 * 建立召喚物。o: { kind, x, y, r, hp, armor, speed, life(秒，0＝無限), attack: { cooldown, channel, range, length, width, offset, dmg, resolve(world, s, target) }, onAttack(world, s),
 *   stationary, body, unstoppable, aggro, firstAttack, think(world, s, share), dieOnUnequip, hover }
 */
export function spawnSummon(world, hero, skill, o) {
  const snap = { id: skill.id, def: skill.def, params: skill.params, level: skill.level, slot: skill.slot, hitMods: [], onSkillHit: [], state: {} };
  const s = addEntity(world, {
    type: "summon", team: hero.team, summonTag: TAG, kind: o.kind, contentId: skill.id, skillId: skill.id, skillSnap: snap, ownerId: hero.id,
    x: o.x, y: o.y, r: o.r, mass: o.mass ?? 1, body: o.body ?? true, hittable: true, unstoppable: !!o.unstoppable,
    stationary: !!o.stationary, aggro: o.aggro ?? AGGRO, think: o.think ?? null, dieOnUnequip: !!o.dieOnUnequip, hover: !!o.hover,
    hp: o.hp, maxHp: o.hp, baseMaxHp: o.hp, armor: o.armor, baseArmor: o.armor,
    stats: { attackDamage: 0, abilityPower: 0, critChance: 0, critMultiplier: 2 },
    statuses: {}, shields: [], buffs: [], invulnUntil: 0,
    dir: o.dir ?? angleTo(hero.x, hero.y, o.x, o.y), moving: false, speed: o.speed,
    attack: o.attack ?? null, attackReadyAt: world.tick + ticks(o.firstAttack ?? 0.3), onAttack: o.onAttack ?? null,
    action: null, ai: {}, commandTargetId: 0, commandPoint: null, commandUntil: 0, staggerUntil: world.tick + ticks(0.3),
    expireTick: o.life ? world.tick + ticks(o.life) : Infinity, maxLife: o.life ?? 0, addedLife: 0,
  });
  emit(world, "summon.spawn", { entityId: s.id, contentId: s.contentId, x: s.x, y: s.y, kind: s.kind });
  ensureDriver(world);
  return s;
}

function ensureDriver(world) {
  if (world.hmSummonDriver) return;
  world.hmSummonDriver = true;
  const loop = (w) => { updateSummons(w); schedule(w, 1 / 60, loop); };
  schedule(world, 1 / 60, loop);
}

/** 召喚物目前的攻速倍率／移速（林息令、蛇紋祝禱、葉旋步的增益與生息環的分享）。 */
function shareOf(world) {
  const h = world.hero;
  const ratio = h?.alive ? h.hmSummonShare ?? 0 : 0;
  if (!ratio) return { attackSpeed: 0, moveSpeed: 0, armor: 0 };
  return {
    attackSpeed: Math.max(0, currentAttackSpeed(world, h) - 1) * ratio,
    moveSpeed: Math.max(0, currentMoveSpeed(world, h) / h.stats.moveSpeed - 1) * ratio,
    armor: Math.max(0, h.armor * ratio),
  };
}

export function updateSummons(world) {
  const list = summonsOf(world);
  if (!list.length) return;
  const share = shareOf(world);
  for (const s of list) {
    if (world.tick >= s.expireTick) { killEntity(world, s, null); continue; }
    if ((s.kind === "fenrir" || s.dieOnUnequip) && !isEquipped(world, s.skillId)) { killEntity(world, s, null); continue; } // 規格：卸下月契躍／熔心龍時召喚物消失
    s.armor = s.baseArmor + share.armor + (s.statuses.serpent_blessing?.until > world.tick ? s.statuses.serpent_blessing.armor : 0) + buffSum(world, s, "armor"); // buffs 的 armor：星座「鐵步舞」
    stepSummon(world, s, share);
  }
}

function pickTarget(world, s) {
  const h = world.hero;
  if (s.commandUntil > world.tick && s.commandTargetId) {
    const t = findEntity(world, s.commandTargetId);
    if (t && t.hittable && !t.spawning && (!s.stationary || dist(s.x, s.y, t.x, t.y) <= s.aggro)) return t; // 不動的召喚物只聽射程內的集火指令
  }
  if (!s.stationary && h?.alive && dist(s.x, s.y, h.x, h.y) > LEASH + 4) return null; // 離太遠先回英雄身邊
  let best = null, bestD = s.aggro * s.aggro;
  for (const e of enemiesOf(world, s.team)) {
    if (e.type === "prop") continue;
    const d = dist2(s.x, s.y, e.x, e.y);
    if (d < bestD) { best = e; bestD = d; }
  }
  return best;
}

function walk(world, s, tx, ty, speed, stopAt) {
  const d = dist(s.x, s.y, tx, ty);
  if (d <= stopAt) return;
  const step = Math.min(d - stopAt, speed / 60);
  const a = angleTo(s.x, s.y, tx, ty);
  moveEntity(world, s, Math.cos(a) * step, Math.sin(a) * step);
  s.dir = a;
  s.moving = true;
}

/** 卡住救援：記下「上次有在動」的位置與時間，離主人太遠又太久沒動就傳送回主人身後。回傳 true＝這 tick 傳送了。 */
function rescueStuck(world, s, owner) {
  const st = s.stuck ?? (s.stuck = { x: s.x, y: s.y, since: world.tick });
  const busy = s.action || s.statuses.stun || s.commandUntil > world.tick // 攻擊中、暈眩、聽集火／移動指令（站在指定點等）都不算卡住
    || enemiesOf(world, s.team).some((e) => e.type !== "prop" && e.hittable && dist(s.x, s.y, e.x, e.y) - e.r - s.r <= (s.attack?.range ?? 1) + 0.6); // 貼著敵人等攻擊冷卻
  if (busy || dist(s.x, s.y, st.x, st.y) > STUCK_MOVE || !owner?.alive || dist(s.x, s.y, owner.x, owner.y) <= STUCK_FAR) {
    st.x = s.x; st.y = s.y; st.since = world.tick;
    return false;
  }
  if (world.tick - st.since < ticks(STUCK_TIME)) return false;
  const back = owner.dir ?? 0;
  const spot = reachableSpot(world, owner.x, owner.y, owner.x - Math.cos(back) * 1.6, owner.y - Math.sin(back) * 1.6);
  s.x = spot.x; s.y = spot.y; s.dir = back;
  st.x = s.x; st.y = s.y; st.since = world.tick;
  emit(world, "summon.spawn", { entityId: s.id, contentId: s.contentId, x: s.x, y: s.y, kind: s.kind, teleport: true }); // 畫面：原地冒出來的煙（同召喚）
  return true;
}

function stepSummon(world, s, share) {
  s.moving = false;
  if (!s.stationary && !s.think && rescueStuck(world, s, heroById(world, s.ownerId) ?? world.hero)) return;
  if (s.statuses.stun) { if (s.action?.kind === "attack") s.action = null; return; }
  if (s.action) { stepAction(world, s, share); return; }
  if (world.tick < s.staggerUntil) return;
  if (s.think) { s.think(world, s, share); return; } // 自訂閒置行為（熔心龍的幼龍：盤旋，不自己攻擊）
  const h = world.hero;
  const owner = heroById(world, s.ownerId) ?? h;
  const attackSpeed = 1 + buffSum(world, s, "attackSpeed") + share.attackSpeed + (owner?.summonAttackSpeedBonus ?? 0); // 星座「群獵」：主人的召喚物攻速加成
  const speed = s.speed * (1 + buffSum(world, s, "moveSpeed") + share.moveSpeed) * slowFactor(s);
  const target = pickTarget(world, s);
  if (target) {
    const gap = dist(s.x, s.y, target.x, target.y) - target.r - s.r;
    if (gap <= s.attack.range && world.tick >= s.attackReadyAt) {
      s.dir = angleTo(s.x, s.y, target.x, target.y);
      s.action = { kind: "attack", phaseName: "windup", t: 0, windup: Math.max(1, Math.round(ticks(s.attack.channel) / attackSpeed)), dir: s.dir, targetId: target.id };
      s.attackReadyAt = world.tick + Math.max(2, Math.round(ticks(s.attack.cooldown) / attackSpeed));
      s.onAttack?.(world, s);
      return;
    }
    if (!s.stationary) walk(world, s, target.x, target.y, speed, target.r + s.r + s.attack.range * 0.7);
    return;
  }
  if (s.stationary) return;
  const goal = s.commandUntil > world.tick && s.commandPoint ? s.commandPoint : h?.alive ? { x: h.x, y: h.y } : null;
  if (goal) walk(world, s, goal.x, goal.y, speed, goal === s.commandPoint ? 0.3 : 2.2);
}

function stepAction(world, s, share) {
  const a = s.action;
  if (a.kind !== "attack") { a.step(world, s, share); return; }
  a.t++;
  if (a.t < a.windup) return;
  s.action = null;
  if (s.attack.resolve) { // 自訂判定（芒童的光束）：起手時鎖定的目標還在才打
    const t = findEntity(world, a.targetId);
    if (t && t.hittable && world.hero?.alive) s.attack.resolve(world, s, t);
    return;
  }
  resolveAttack(world, s);
}

/** 召喚物普攻判定：前方矩形（規格碰撞尺寸），傷害走 strike（英雄為來源，原點在召喚物）。命中後觸發召喚物自己的攻擊效果（群心結契、蛇紋祝禱）。 */
function resolveAttack(world, s) {
  const h = world.hero;
  if (!h?.alive) return;
  const sk = ownerSkill(world, s.skillId, s.skillSnap);
  const at = s.attack;
  const shape = { kind: "rect", x: s.x, y: s.y, dir: s.dir, offset: at.offset, length: at.length, width: at.width };
  strike(world, h, sk, shape, at.dmg, {
    dir: s.dir,
    each: () => ({ origin: { x: s.x, y: s.y }, tags: { summon: true } }),
    onHit: (t, r) => { if (r) actorAttackEffect(world, s, t, { strength: at.selfEffect ?? 1, type: "basicMain" }); },
    fx: { summonId: s.id },
  });
}
