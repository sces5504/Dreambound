// 曙核守望者（規格 Mon_Special_BossLightElemental，隱藏首領）的 AI：不會走（baseAgentSpeed 0）、永久不可阻擋；
//   召喚優先 → 主技能（每 35−12×M 秒一次：掃射光陣／追跡雷落，有生命門檻）→ 定向光束。四組招式在 zone_special_light_moves.js。
// 驅動器：首領生成時開一個 schedule 迴圈，每個敵方時鐘 tick 推進招式實例（光束、雷落、召喚）與召喚冷卻——首領 AI 被過場暫停時照樣走。
// 演出：掃射光陣放招前 1.6 秒鎖定過場（之後才開始第一段預警）；雷落、召喚是字卡＋推鏡；死亡＝光牢消融（推鏡＋world.flags.lightJailFade）。
// 由 zone_special.js 合併進 ENEMY_AI。規格：portable/BOSS_LIGHT_ELEMENTAL.md、behavior/csharp/Mon_Special_BossLightElemental.cs。交接：docs/zones/special_light.md。

import { emit, ticks, schedule } from "../world.js";
import { cancelAreasFrom } from "../areas.js";
import { startCutscene, cameraCue } from "../cutscene.js";
import { ready, inRange } from "../enemies/common.js";
import { roll, arenaOf, banner, angleDiff } from "./zone_special_kit.js";
import { MOVES, DT, stepInstances, endInstances, tickSummonCooldown, summonReady, setMode, lightMote } from "./zone_special_light_moves.js";

export { MOVES };
const special = (world) => world.encounter?.scale?.specialSkill ?? 0.25; // 規格 GetSpecialSkillChanceMultiplier（難度表 specialSkill）

// ---------------------------------------------------------------- 建立（規格 OnStartServer）

/**
 * 建立時一次：快取特殊技能倍率 M、lastMain＝建立時刻 − 35 ＋ 12（敵方時鐘）、召喚初始可用（startCharges −1＝滿）、懸浮、死亡演出、驅動器。
 * 正常流程由 onBossSpawn 呼叫（＝規格 OnStartServer 的時刻）；測試自己建首領時由 preUpdate 補叫。
 */
export function init(world, e) {
  if (e.ai.init) return;
  e.ai.init = true;
  const p = e.params;
  e.hover = true; // 懸浮光核：靜止時也輪播影格
  setMode(e, "idle");
  e.ai.M = special(world);
  const since = world.tick - (e.bornTick ?? world.tick);
  e.ai.lastMain = world.enemyClock - since - ticks(p.mainSkillIntervalTime) + ticks(p.startMainSkillDelayTime);
  e.ai.summonCd = 0;
  e.ai.clock = world.enemyClock;
  e.ai.home = { x: e.x, y: e.y }; // 不會走（baseAgentSpeed 0）：擊退與推擠後由驅動器釘回原地
  e.onDeath = (w, self) => killBehavior(w, self);
  drive(world, e);
}

/** 驅動器：每 tick 看敵方時鐘走了幾步，就推進幾步實例與召喚冷卻（見切慢動作時跟著變慢；首領死了就停）。 */
function drive(world, e) {
  if (!e.alive) return;
  const n = world.enemyClock - e.ai.clock;
  e.ai.clock = world.enemyClock;
  if (e.ai.home && (e.x !== e.ai.home.x || e.y !== e.ai.home.y)) { e.x = e.ai.home.x; e.y = e.ai.home.y; e.knock = null; }
  for (let i = 0; i < n; i++) { stepInstances(world, e, DT); tickSummonCooldown(world, e, DT); }
  schedule(world, DT, (w) => drive(w, e));
}

/** 規格 BossLightElementalKillBehavior（本作在首領倒下時就開始：清房只晚 2.2 秒）：收掉所有判定與實例、推鏡、字卡、留下光牢淡出的旗標給畫面。 */
export function killBehavior(world, e) {
  endInstances(world, e);
  cancelAreasFrom(world, e.id);
  const K = e.params.killFade;
  world.flags.lightJailFade = { startTick: world.tick, x: e.x, y: e.y, fadeDuration: K.fadeDuration, alphaLoop: K.alphaLoop, decalTarget: K.decalTarget };
  banner(world, "lightDawn");
  cameraCue(world, { focus: { x: e.x, y: e.y }, zoom: 1.3, seconds: K.fadeDuration });
}

// ---------------------------------------------------------------- 決策（規格 AIUpdate）

/** 規格 Helper_CanBeCast：沒有被定住（動作中）、冷卻好了。召喚的冷卻另算（人口倍率）。 */
export function canCast(world, e, move) {
  if (e.action || e.ai.pending) return false;
  if (move === "summon") return summonReady(e);
  return ready(world, e, move);
}

/** 主技能到期：Time.time − lastMain 嚴格 > mainSkillIntervalTime − 12×M。 */
export const mainDue = (world, e) => world.enemyClock - e.ai.lastMain > ticks(e.params.mainSkillIntervalTime - e.params.mainSkillSpecialScale * e.ai.M);

/**
 * 一次決策（照 C# 的順序與短路）。回傳施放的招式名稱或 null。
 * 1. 召喚可用且在射程 → 召喚、return。
 * 2. 主技能到期：先抽 Random.value；< 0.75 且生命 < 0.66＋0.1×M 且可施放 → 掃射光陣；否則生命 < 0.85 且可施放 → 追跡雷落；成功才記 lastMain 並 return。
 * 3. 定向光束可用且在普攻射程 → 定向光束。
 */
export function decide(world, e) {
  const p = e.params, mv = e.moves, on = p.enabled;
  if (on.summon && canCast(world, e, "summon") && inRange(world, e, mv.summon.range)) { MOVES.summon(world, e); return "summon"; }
  if (mainDue(world, e)) {
    const f = e.hp / e.maxHp;
    if (roll(world) < p.barrageChance && on.beamBarrage && f < p.beamBarrageHpThreshold + p.barrageSpecialBonus * e.ai.M && canCast(world, e, "beamBarrage") && inRange(world, e, mv.beamBarrage.range)) {
      e.ai.lastMain = world.enemyClock;
      leadIn(world, e);
      return "beamBarrage";
    }
    if (on.lightning && f < p.lightningHpThreshold && canCast(world, e, "lightning") && inRange(world, e, mv.lightning.range)) {
      MOVES.lightning(world, e);
      e.ai.lastMain = world.enemyClock;
      return "lightning";
    }
  }
  if (on.beamAtk && canCast(world, e, "beamAtk") && inRange(world, e, mv.beamAtk.range)) return MOVES.beamAtk(world, e) ? "beamAtk" : null;
  return null;
}

/**
 * 掃射光陣的放招演出（本作設計）：先開 1.6 秒的鎖定過場（英雄不能動也不會受傷、全域 AI 暫停），等 AI 恢復後的第一次決策才真的施放，
 * 所以每段的預警→照射時間照規格、英雄拿回操作後才開始第一段預警。已經在過場中（例如登場演出）就直接施放。
 */
function leadIn(world, e) {
  const m = e.moves.beamBarrage;
  if (world.cutscene || !(m.cinematic > 0)) { MOVES.beamBarrage(world, e); return; }
  e.ai.pending = "beamBarrage";
  setMode(e, "aim");
  emit(world, "boss.charge", { entityId: e.id, seconds: m.cinematic });
  startCutscene(world, {
    id: "lightWarden.barrage", seconds: m.cinematic, letterbox: true,
    shots: [
      { t: 0, focus: { entityId: e.id }, zoom: 1.6, ease: 0.35 },
      { t: 0.9, focus: { entityId: e.id }, zoom: 0.8, ease: 0.6 },
    ],
  });
}

/** 轉向英雄（規格 rotateSpeed 720°/秒；不會走）。 */
function face(world, e, dt) {
  const h = world.hero;
  if (!h) return;
  const want = Math.atan2(h.y - e.y, h.x - e.x), d = angleDiff(want, e.dir), step = (e.params.rotateSpeed ?? 720) * (Math.PI / 180) * dt;
  e.dir += Math.abs(d) <= step ? d : Math.sign(d) * step;
}

export const lightWarden = {
  /** encounter.spawnBoss 生成後呼叫（＝規格 OnStartServer）：移到場地中心、建立。 */
  onBossSpawn(world, e) {
    const a = arenaOf(world);
    e.x = a.x; e.y = a.y;
    init(world, e);
    e.ai.home = { x: a.x, y: a.y };
  },
  preUpdate(world, e) {
    init(world, e);
    e.ai.started = true;
    if (!e.action && !e.ai.pending && e.drawFlags?.mode !== "idle") setMode(e, "idle");
    return false;
  },
  think(world, e) {
    init(world, e);
    const h = world.hero;
    if (!h?.alive) return false; // 規格：沒有目標直接 return
    if (e.ai.pending) { // 放招演出結束後的第一次決策：真的施放
      const mv = e.ai.pending;
      e.ai.pending = null;
      MOVES[mv](world, e);
      return true;
    }
    return !!decide(world, e);
  },
  act(world, e, dt) {
    if (e.action) return;
    face(world, e, dt);
  },
};

export default { enemyAi: { lightWarden, lightMote } };
