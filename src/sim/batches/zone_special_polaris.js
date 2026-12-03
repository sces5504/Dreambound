// 晝蝕雙相者（無星之徑首領，規格 Mon_Special_BossPolaris）的 AI：晝相（Holy）→ 致死轉形（電影演出）→ 獸相（Monster）→ 死亡與戰後標記。
//   建立（OnCreate）：50% 最大生命的護盾（36000 秒）、首次受傷三份護甲加成、自適應出傷（打英雄多加生命百分比）、適應（記錄戰鬥時間與出傷係數）。
//   轉形（Se_..._Holy_PhaseShifter）：晝相致死 → 生命 1、無敵、移到中心 → 3.5 秒後演出（鎖英雄、停 AI）→ 7 秒後爆發換獸相＋套用適應 →
//     演出結束後定身 0.75、8 跳回滿（Se_GenericHealOverTime），回滿時解除無敵。獸相致死＝真的死亡。
//   死亡：清掉英雄身上的淨焰／流血／迷惘／封語／元素狀態、死亡演出、world.flags.polarisAfterFight（戰後 NPC＋出口裂隙＝主線 session 掛點，見交接文件）。
// 決策每 0.25 秒（首領）；規格的「sample < 機率×dt」用 dt＝0.25，擲骰先於可用檢查（耗亂數順序照 BOSS_POLARIS.md）。
// 招式在 zone_special_polaris_holy.js／_monster.js，共用工具（序列、驅動器、狀態）在 zone_special_polaris_kit.js。

import { standingOf } from "../heroes.js";
import { emit, ticks, schedule } from "../world.js";
import { killEntity, heal } from "../combat.js";
import { startCutscene, cameraCue } from "../cutscene.js";
import { ready, inRange, walkToward, enemySpeed, startAction } from "../enemies/common.js";
import { easeOutQuad, clearTransient, chargeReady, setCharges, banner } from "./zone_special_kit.js";
import {
  clamp, lerp, roll, arenaOf, CAMERA_FACE, hero, frac, shieldBroken, runSeq, cancelSeqs, displaceTo, stopDisplace, startDriver,
  clearFlames, clearHeroStatuses, addArmor, dist, angleTo, shieldOf,
} from "./zone_special_polaris_kit.js";
import * as H from "./zone_special_polaris_holy.js";
import * as M from "./zone_special_polaris_monster.js";

const ACTIVE = ["q", "w", "e", "r"];
/** 18 個招式（測試與除錯直接呼叫）。 */
export const MOVES = {
  holyAtk: H.holyAtk, holyDash: H.holyDash, holyShortGuard: H.holyShortGuard, holyScatter: H.holyScatter, holyCleanse: H.holyCleanse,
  holyCounter: H.holyCounter, holyGoldenSpear: H.holyGoldenSpear, holyPurgatory: H.holyPurgatory, holyRainFire: H.holyRainFire, holySummon: H.holySummon,
  monsterAtk: M.monsterAtk, monsterDash: M.monsterDash, monsterSlashDash: M.monsterSlashDash, monsterCircularSwipe: M.monsterCircularSwipe,
  monsterJumpStomp: M.monsterJumpStomp, monsterPizzaLightning: M.monsterPizzaLightning, monsterScream: M.monsterScream, monsterSmite: M.monsterSmite,
};

/** 形態：e.form（模擬用：holy／transition／monster）＋e.drawFlags.form（繪製器 pose.flags、精靈快取鍵；只有 holy／monster 兩種值）。 */
const setLook = (e, form) => { e.drawFlags = { form }; };

// ---------------------------------------------------------------- 建立（規格 OnCreate）

function init(world, e) {
  if (e.ai.init) return;
  e.ai.init = true;
  e.form = "holy";
  setLook(e, "holy");
  const p = e.params;
  e.ai.speedScale = e.speed / p.speed; // 難度移速加成（createEnemy 已乘進 e.speed）
  e.ai.base = { maxHp: e.maxHp, ad: e.ad, ap: e.ap, attackSpeed: e.attackSpeed };
  e.ai.baseArmor = 0;
  e.ai.combatTime = 0; e.ai.factor = 0; e.ai.lastHurt = -Infinity;
  e.ai.armorArmed = true; // 首次受傷回呼（訂閱中）
  e.ai.minDelay = {};
  e.ai.abilityLockUntil = 0;
  setCharges(world, e, "holyDash", e.moves.holyDash.charges, e.moves.holyDash.cooldown);
  setCharges(world, e, "holyPurgatory", e.moves.holyPurgatory.charges, e.moves.holyPurgatory.cooldown);
  e.shields.push({ amount: e.maxHp * p.initialShield.ratio, until: world.tick + ticks(p.initialShield.seconds) }); // 規格 CallDelayed：GiveShield(maxHealth×0.5, 36000)
  e.onFatal = (w, self) => onFatal(w, self);
  e.onDeath = (w, self) => onDeath(w, self);
  e.incomingMods = [...(e.incomingMods ?? []), (w, t, hitInfo, dealt) => { onDamaged(w, e, hitInfo); return dealt; }];
  installAdaptiveDamage(world, e);
  startDriver(world, e);
  e.dir = angleTo(e.x, e.y, world.hero.x, world.hero.y);
}

/** 受傷事件（含被護盾吸收的命中；無敵時不會進來）：適應的最後受傷時間、首次受傷護甲、受擊反制。 */
function onDamaged(world, e, hitInfo) {
  e.ai.lastHurt = world.tick;
  if (e.ai.armorArmed) {
    e.ai.armorArmed = false; // 規格：回呼先解除自己的訂閱
    const B = e.params.armorBoost, amount = e.form === "holy" ? B.holy : B.other;
    for (const d of B.durations) addArmor(world, e, amount, d);
  }
  if (e.ai.counter?.active && hitInfo.source === world.hero && ACTIVE.includes(hitInfo.tags?.slot) && !hitInfo.tags?.proc) H.triggerCounter(world, e, hitInfo.tags.slot);
}

/**
 * 自適應出傷（規格 dealtDamageProcessor）＋適應的出傷係數統計（規格 Adaptation processor）：只認首領本體打出的傷害（召喚物不算，規格如此）；
 * 元素狀態（燃燒＝proc）、淨焰、流血（polarisNoAdapt）不加 flat。係數＝originalAmount ÷ 首領 AP ÷ 存活英雄數（單人 1）。轉場中傷害 ×0。
 */
function installAdaptiveDamage(world, e) {
  if (!world.hero) return;
  const A = e.params.adaptiveDamage;
  const mod = (w, target, hitInfo, dealt) => {
    if (!e.alive || hitInfo.source !== e) return dealt;
    if (hitInfo.tags?.proc) return dealt;
    const n = (hitInfo.base ?? 0) / Math.max(1e-6, e.ap) / standingOf(w); // ÷ 首領 AP ÷ 存活英雄數（單人 1）
    if (!hitInfo.tags?.polarisNoAdapt || hitInfo.tags?.skill === "polarisBleed") e.ai.factor += n; // 規格：淨焰不統計，首領本體（流血）仍統計
    if (e.ai.inTransition) return 0;
    if (hitInfo.tags?.polarisNoAdapt) return dealt;
    return dealt + (target.maxHp * A.maxHp + Math.max(0, target.hp) * A.currentHp + shieldOf(target) * A.currentShield) * n;
  };
  for (const h of world.heroes) h.incomingMods = [...(h.incomingMods ?? []), mod]; // 每一位英雄都裝（首領打到誰都照同一套算，不是只有牠瞄準的那位）
}

/** 適應的有效戰鬥時間（規格：晝相、沒有免傷、不在演出、距上次受傷嚴格 < 8 秒才累加）。 */
function trackCombat(world, e) {
  const A = e.params.adaptation;
  if (e.form === "holy" && e.invulnUntil <= world.tick && !world.cutscene && world.tick - e.ai.lastHurt < ticks(A.hurtWindow)) e.ai.combatTime += 1 / 60;
}

/**
 * 規格 ApplyAdaptationStats（純函式，測試用）：
 *   HP%＝clamp(desired/elapsed×100−100, min, max)×0.8（elapsed 0 → +Infinity 夾到上限）；
 *   速度%＝Lerp(max, min, clamp01((factor−低門檻min)/(max−min)))；傷害%＝Lerp(min, max, clamp01((factor−高門檻min)/(max−min)))。
 */
export function adaptationStats(A, elapsed, factor) {
  const raw = elapsed > 0 ? (A.desiredCombatTime / elapsed) * 100 - 100 : Infinity;
  const hp = clamp(raw, A.hpPctMin, A.hpPctMax) * A.hpScale;
  const low = clamp((factor - A.lowFactor[0]) / (A.lowFactor[1] - A.lowFactor[0]), 0, 1);
  const high = clamp((factor - A.highFactor[0]) / (A.highFactor[1] - A.highFactor[0]), 0, 1);
  return { hp, speed: lerp(A.speedPct[1], A.speedPct[0], low), damage: lerp(A.damagePct[0], A.damagePct[1], high) };
}
function applyAdaptation(world, e) {
  const s = adaptationStats(e.params.adaptation, e.ai.combatTime, e.ai.factor), b = e.ai.base;
  e.ai.adaptationResult = { ...s, elapsed: e.ai.combatTime, factor: e.ai.factor };
  e.maxHp = Math.round(b.maxHp * (1 + s.hp / 100));
  e.ad = b.ad * (1 + s.damage / 100);
  e.ap = b.ap * (1 + s.damage / 100);
  e.speed *= 1 + s.speed / 100;
  e.attackSpeed = b.attackSpeed + s.speed / 100;
}

// ---------------------------------------------------------------- 致死轉形（規格 Holy_PhaseShifter）

/** 死亡攔截：獸相不保命；其他形態生命鎖 1，尚未轉場才排轉形（實際開始在 preUpdate）。 */
function onFatal(world, e) {
  if (e.form === "monster") return false;
  e.invulnUntil = Infinity;
  if (e.form !== "transition") e.ai.pending = true;
  return true;
}

/** 規格 CleanupBattlefield：殺掉同陣營非首領的怪物、清掉所有淨焰、灼地與灼域實例。 */
function cleanupBattlefield(world, e) {
  for (const x of world.entities.slice()) if (x.alive && x.type === "enemy" && x !== e && !x.boss) killEntity(world, x, null);
  clearFlames(world, e);
  cancelSeqs(e, "purgatory");
}
/** 停下一切（Stop／CancelChannels／CancelDisplacement）：動作、預警、序列、位移、反制狀態。 */
function stopAll(world, e) {
  clearTransient(world, e);
  cancelSeqs(e);
  stopDisplace(e);
  e.ai.counter = null;
}

function startPhaseChange(world, e) {
  const P = e.params.phaseChange, A = arenaOf(world);
  e.form = "transition";
  e.ai.inTransition = true;
  stopAll(world, e);
  cleanupBattlefield(world, e);
  emit(world, "boss.charge", { entityId: e.id, seconds: P.initialDelay }); // 二次呼吸（secondWind）
  emit(world, "enemy.rage", { entityId: e.id, x: e.x, y: e.y });
  if (dist(A.x, A.y, e.x, e.y) < P.nearCenter) displaceTo(world, e, A.x, A.y, P.nearCenterTime, easeOutQuad); // 規格：距中心嚴格 < 4 才先移（照原始碼）
  e.dir = CAMERA_FACE;
  e.invulnUntil = Infinity; // 60 秒無敵（本作：到回滿為止）
  schedule(world, (P.initialDelay * 2) / 3, () => {
    if (!e.alive || e.form !== "transition") return;
    const d = dist(A.x, A.y, e.x, e.y);
    if (d > P.dashMin) { // 規格：距中心嚴格 > 1 才晝隙位移到中心（速度 20、隱去身形）
      emit(world, "enemy.blink", { entityId: e.id, fromX: e.x, fromY: e.y, toX: A.x, toY: A.y });
      displaceTo(world, e, A.x, A.y, d / e.moves.holyDash.speed, easeOutQuad, { hide: true });
    }
  });
  schedule(world, P.initialDelay, () => startPhaseCutscene(world, e));
}

export const PHASE_CUTSCENE = "polaris.phase";
function startPhaseCutscene(world, e) {
  if (!e.alive || e.form !== "transition") return;
  const P = e.params.phaseChange, A = arenaOf(world);
  e.hittable = false; e.ai.uncollidable = true; e.phasing = true; // 60 秒不可選取＋無碰撞
  const boom = P.fadeLead + P.explodeDelay;
  startCutscene(world, {
    id: PHASE_CUTSCENE, seconds: P.cutsceneSeconds, skippable: true,
    shots: [
      { t: 0, focus: { entityId: e.id }, zoom: 1.25, ease: 0.35 },
      { t: P.fadeLead, focus: { x: A.x, y: A.y }, zoom: 1.5, ease: 0.6 },
      { t: P.fadeLead + 3.5, focus: { x: A.x, y: A.y }, zoom: 1.95, ease: 3 }, // 蓄力：緩慢推近
      { t: boom, focus: { x: A.x, y: A.y }, zoom: 1.1, ease: 0.25 }, // 爆發：一口氣拉遠
      { t: P.cutsceneSeconds - 0.7, focus: "hero", zoom: 1, ease: 0.6 },
    ],
    title: { nameKey: "enemy.polaris.form.monster", subKey: "enemy.polaris.name" },
  });
  schedule(world, P.fadeLead, () => prepare(world, e));
  schedule(world, boom, () => explode(world, e));
  whenCutsceneEnds(world, PHASE_CUTSCENE, () => finishPhase(world, e));
}
/** 淡入後：傳送到中心、轉向鏡頭、播蓄力（冪等：被略過演出時由結束流程補做）。 */
function prepare(world, e) {
  if (!e.alive || e.ai.prepared) return;
  e.ai.prepared = true;
  const A = arenaOf(world), P = e.params.phaseChange;
  stopDisplace(e);
  e.phasing = true;
  e.x = A.x; e.y = A.y;
  e.dir = CAMERA_FACE;
  emit(world, "boss.charge", { entityId: e.id, seconds: P.explodeDelay });
}
/** 爆發：再清場、換獸相（SetMonsterPhase）、套用適應（冪等）。 */
function explode(world, e) {
  if (!e.alive || e.ai.exploded) return;
  prepare(world, e);
  e.ai.exploded = true;
  cleanupBattlefield(world, e);
  emit(world, "boss.sealStrike", { x: e.x, y: e.y });
  emit(world, "boss.land", { x: e.x, y: e.y });
  emit(world, "enemy.rage", { entityId: e.id, x: e.x, y: e.y });
  banner(world, "polarisMonster");
  setMonsterPhase(world, e);
  applyAdaptation(world, e);
}
/** 規格 SetMonsterPhase：換模型、baseAgentSpeed 7.5、mainPhase=Monster、普攻換獸相雙揮、重新訂閱首次受傷回呼。 */
function setMonsterPhase(world, e) {
  e.form = "monster";
  setLook(e, "monster");
  e.ai.inTransition = false;
  e.speed = e.params.monsterSpeed * (e.ai.speedScale ?? 1);
  e.ai.armorArmed = true;
  setCharges(world, e, "monsterDash", e.moves.monsterDash.charges, e.moves.monsterDash.cooldown);
  setCharges(world, e, "monsterSlashDash", e.moves.monsterSlashDash.charges, e.moves.monsterSlashDash.cooldown);
  e.ai.abilityLockUntil = 0;
}
/** 演出結束：清場、定身 0.75、恢復可選取／碰撞、8 跳回滿（第一跳立即；回滿那一跳解除無敵）。 */
function finishPhase(world, e) {
  if (!e.alive) return;
  explode(world, e);
  const P = e.params.phaseChange;
  cleanupBattlefield(world, e);
  stopDisplace(e);
  e.action = null;
  startAction(world, e, "daze", [{ name: "recover", seconds: P.postDaze }]);
  e.hittable = true; e.ai.uncollidable = false; e.phasing = false;
  cameraCue(world, { focus: { entityId: e.id }, zoom: 1.35, seconds: 1.2 });
  const total = e.maxHp, n = P.healTicks, gap = P.postDaze / n;
  const tick = (i) => {
    if (!e.alive) return;
    if (!(e.hp >= e.maxHp && n > 1)) heal(world, e, total / n, "polarisPhase");
    if (i === n - 1) { e.invulnUntil = 0; e.ai.nextThink = 0; }
  };
  tick(0); // 規格 OnCreate 立即 ProcessTicks
  for (let i = 1; i < n; i++) schedule(world, i * gap, () => tick(i));
}
function whenCutsceneEnds(world, id, fn) {
  const poll = () => { if (world.cutscene?.id === id) schedule(world, 0, poll); else fn(); };
  schedule(world, 0, poll);
}

// ---------------------------------------------------------------- 死亡（規格 OnDeath／OnDestroy、StartPolarisDeath）

export const DEATH_CUTSCENE = "polaris.defeat";
function onDeath(world, e) {
  e.dir = CAMERA_FACE;
  cancelSeqs(e);
  clearHeroStatuses(world, e); // 規格 OnDestroy：清掉所有迷惘、封語、淨焰、流血、元素狀態
  const D = e.params.death, room = world.content.get(world.roomId)?.params ?? {};
  // 主線 session 掛點：戰後狀態（NPC 互動、出口裂隙、確認離開 → 結局 StarlessPath；見 docs/zones/special_polaris.md）
  world.flags.polarisAfterFight = {
    ending: "starlessPath", bossId: e.id, tick: world.tick, afterFightTick: world.tick + ticks(D.afterFight),
    npc: room.anchors?.polaris ?? null, rift: room.anchors?.rift ?? null, heroes: room.anchors?.afterFight ?? null,
  };
  banner(world, "polarisDefeated");
  emit(world, "boss.sealStrike", { x: e.x, y: e.y });
  startCutscene(world, {
    id: DEATH_CUTSCENE, seconds: D.cutsceneSeconds, skippable: true,
    shots: [
      { t: 0, focus: { x: e.x, y: e.y }, zoom: 1.35, ease: 0.4 },
      { t: 2, focus: { x: e.x, y: e.y }, zoom: 1.8, ease: 2.5 }, // 死亡光（規格 4.5 秒）
      { t: 5.5, focus: { x: e.x, y: e.y }, zoom: 2.1, ease: 1.5 }, // 白光
      { t: D.cutsceneSeconds - 1, focus: "hero", zoom: 1, ease: 0.8 },
    ],
    title: { nameKey: "enemy.polaris.defeated", subKey: "enemy.polaris.name" },
  });
  // 規格 StartPolarisDeath 9 秒：英雄回滿、清狀態（技能鎖定與傳送交給 session，見交接文件）
  schedule(world, D.cutsceneSeconds, () => {
    const h = world.hero;
    if (!h?.alive) return;
    h.hp = h.maxHp;
    for (const k of Object.keys(h.statuses)) if (k === "delusional" || k === "silenced" || k === "bleed" || k.startsWith("el_")) { delete h.statuses[k]; emit(world, "status", { targetId: h.id, status: k, on: false }); }
  });
}

// ---------------------------------------------------------------- 決策

const can = (world, e, move) => ready(world, e, move);
const reach = (world, e, range) => inRange(world, e, range);
/** 有充能＋最短間隔的招式能不能放。 */
const charged = (world, e, move) => chargeReady(world, e, move) && world.enemyClock >= (e.ai.minDelay?.[move] ?? 0);

/** 晝相（BOSS_POLARIS.md「Holy AI」）：if／return 鏈；護盾嚴格 < 0.0001 才解鎖召喚、反制、群槍、自淨。 */
function thinkHoly(world, e) {
  const mv = e.moves, dt = e.params.thinkInterval;
  if (roll(world) < mv.holyDash.chance * dt && charged(world, e, "holyDash")) { H.holyDash(world, e, H.goodDashPosition(world, e)); return true; }
  if (frac(e) < mv.holyRainFire.hp && can(world, e, "holyRainFire")) { H.holyRainFire(world, e); return true; }
  if (shieldBroken(e)) {
    if (can(world, e, "holySummon")) { H.holySummon(world, e); return true; }
    if (roll(world) < mv.holyCounter.chance * dt && can(world, e, "holyCounter") && reach(world, e, mv.holyCounter.range)) { H.holyCounter(world, e); return true; }
    if (roll(world) < mv.holyGoldenSpear.chance * dt && can(world, e, "holyGoldenSpear") && reach(world, e, mv.holyGoldenSpear.range)) { H.holyGoldenSpear(world, e); return true; }
    if (can(world, e, "holyCleanse") && H.cleanseScore(e) > mv.holyCleanse.threshold) { H.holyCleanse(world, e); return true; }
  }
  if (roll(world) < mv.holyPurgatory.chance * dt && charged(world, e, "holyPurgatory") && reach(world, e, mv.holyPurgatory.range)) { H.holyPurgatory(world, e); return true; }
  if (roll(world) < mv.holyScatter.chance * dt && can(world, e, "holyScatter") && reach(world, e, mv.holyScatter.range)) { H.holyScatter(world, e); return true; }
  return false;
}

/** 獸相（BOSS_POLARIS.md「Monster AI」）：互斥 else-if 鏈；狂勢只跳過機率結果，左邊的擲骰照樣耗。 */
function thinkMonster(world, e) {
  const mv = e.moves, dt = e.params.thinkInterval, hp = frac(e), rage = !!e.ai.rage, h = world.hero;
  if (hp < mv.monsterScream.hp && can(world, e, "monsterScream")) M.monsterScream(world, e);
  else if (hp < mv.monsterPizzaLightning.hp && can(world, e, "monsterPizzaLightning")) M.monsterPizzaLightning(world, e);
  else if (hp < mv.monsterJumpStomp.hp && roll(world) < mv.monsterJumpStomp.chance * dt && can(world, e, "monsterJumpStomp") && reach(world, e, mv.monsterJumpStomp.range)) M.monsterJumpStomp(world, e);
  else if (hp < mv.monsterSlashDash.hp && (roll(world) < mv.monsterSlashDash.chance * dt || rage) && charged(world, e, "monsterSlashDash") && reach(world, e, mv.monsterSlashDash.range)) M.monsterSlashDash(world, e);
  else if ((roll(world) < mv.monsterDash.chance * dt || rage) && charged(world, e, "monsterDash") && reach(world, e, mv.monsterDash.range) && dist(e.x, e.y, h.x, h.y) > mv.monsterDash.minDistance) M.monsterDash(world, e);
  else if (roll(world) < mv.monsterSmite.chance * dt && can(world, e, "monsterSmite") && reach(world, e, mv.monsterSmite.range)) M.monsterSmite(world, e);
  else if (can(world, e, "monsterCircularSwipe") && reach(world, e, mv.monsterCircularSwipe.range)) M.monsterCircularSwipe(world, e);
  else return false;
  return true;
}

export const polarisBoss = {
  /** 登場掛點（encounter.js spawnBoss）：出生當下就建立護盾、死亡攔截等（演出中英雄也可能打到）。 */
  onBossSpawn(world, e) { init(world, e); },
  preUpdate(world, e) {
    init(world, e);
    if (e.ai.pending) { e.ai.pending = false; startPhaseChange(world, e); return true; }
    if (e.form === "transition") return true;
    trackCombat(world, e);
    return false;
  },
  think(world, e) {
    if (world.enemyClock < (e.ai.abilityLockUntil ?? 0)) return false; // 裂隙召集後 10 秒只擋技能（普攻照常）
    if (e.form === "holy") return thinkHoly(world, e);
    if (e.form === "monster") return thinkMonster(world, e);
    return false;
  },
  /** 追擊＋普攻（規格基底 AI 的 attackAbilityPreset）：晝相投焰（range 18，保持中距離）、獸相雙揮（range 6，貼身）。 */
  act(world, e, dt) {
    init(world, e);
    const h = world.hero;
    if (e.form === "holy") {
      const m = e.moves.holyAtk;
      if (reach(world, e, m.range) && can(world, e, "holyAtk")) return H.holyAtk(world, e);
      if (dist(e.x, e.y, h.x, h.y) > 9) walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, 8);
      else e.dir = angleTo(e.x, e.y, h.x, h.y);
      return;
    }
    if (e.form === "monster") {
      const m = e.moves.monsterAtk;
      if (reach(world, e, m.range) && can(world, e, "monsterAtk")) return M.monsterAtk(world, e);
      walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 1.2);
    }
  },
};

/** 銀輝信標（Mon_Polaris NPC）：不可選取、不可碰撞、不攻擊；只轉向英雄。由主線流程擺放（見交接文件）。 */
export const polarisBeacon = {
  preUpdate(world, e) { e.hittable = false; e.phasing = true; e.body = false; return false; },
  think() { return false; },
  act(world, e) { const h = world.hero; if (h) e.dir = angleTo(e.x, e.y, h.x, h.y); },
};

export default { enemyAi: { polarisBoss, polarisBeacon } };
