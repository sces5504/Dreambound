// 無晝引路者（規格 Mon_Special_BossErebos，隱藏首領）的 AI：獨立的凝視擲骰＋if／else-if 招式鏈（chance×dt、血量門檻、短路順序照 C#）、
//   轉階前的死亡中斷（Se_Mon_Ink_BossDeathInterrupt：致死鎖 1 血）、40% 轉階（白渦轉階：電影開場＋八道凝視＋白渦＋六顆星核）、第二階段解鎖黑渦與逆墜群域。
// 招式在 zone_special_erebos_moves.js（上）與 _moves_b.js（下，含浮標與黑渦之核的裝置 AI）；小工具在 zone_special_erebos_kit.js。
// 由 zone_special.js 合併進 ENEMY_AI。規格：portable/BOSS_EREBOS.md、EREBOS_PHASE_CHANGE.md、behavior/csharp/Mon_Special_BossErebos.cs、Se_Mon_Special_BossErebos_PhaseChange.cs。

import { emit, ticks, schedule } from "../world.js";
import { startCutscene, cameraCue } from "../cutscene.js";
import { createEnemy, inRange, walkToward, enemySpeed } from "../enemies/common.js";
import { applyStatus } from "../statuses.js";
import { applyMirageSkin } from "../mirage_skin.js";
import { cancelAreasFrom } from "../areas.js";
import { roll, clearTransient, banner } from "./zone_special_kit.js";
import { DEG, hero, frac, center, setupCharge, chargeReady, releaseCharge, stepThings, clearThings, devicesOf, removeDevice } from "./zone_special_erebos_kit.js";
import { MOVES_A } from "./zone_special_erebos_moves.js";
import { MOVES_B, gazeLane, vortex, erebosSlowBuoy, erebosBeamBuoy, erebosVortex } from "./zone_special_erebos_moves_b.js";

export const MOVES = { ...MOVES_A, ...MOVES_B };
const SEED = "enemy.starseed"; // 規格 Mon_Sky_StarSeed（墜星核心，風桅群島區域包的敵人；沒有載入時轉階只是不生成星核）

// ---------------------------------------------------------------- 建立

function init(world, e) {
  if (e.ai.init) return;
  e.ai.init = true;
  e.ai.phase = 1;
  e.ai.phaseChanged = false; // 規格 _isPhaseChanged
  e.ai.haste = 0;
  e.ai.nextDecision = 0;
  const mv = e.moves;
  // 規格 configs[0]：startCharges −1＝初始滿；灼隕、遞進波紋、折境移位沒有寫 startCharges＝初始 0（先走冷卻）
  for (const name of Object.keys(mv)) setupCharge(world, e, name, { cooldown: mv[name].cooldown, startEmpty: !!mv[name].startEmpty, minDelay: mv[name].minDelay ?? 0 });
  e.drawFlags = { phase: 1 };
  e.hover = true; // 袍擺與星軌一直輪播影格（畫面用）
  // 死亡中斷（轉階前）：致死時生命設 1，轉階在 preUpdate 開始（onFatal 裡只設旗標）
  e.onFatal = (w, self) => !self.ai.phaseChanged;
  // 死亡：收掉持續物件與裝置（先收：killEntity 接著會把 summonerId 的實體一起殺掉並給經驗）；留下獨特獎勵需求給 session（見交接文件）
  e.onDeath = (w, self) => {
    clearThings(w, self);
    cancelAreasFrom(w, self.id); // 還沒落下的預警（灼隕、逆墜…）立刻收起，不留在清空的房間
    for (const d of devicesOf(w, self)) removeDevice(w, d);
    const D = self.params.death;
    w.flags.uniqueBossReward = { contentId: self.contentId, reward: D.uniqueReward, chance: D.uniqueChance, x: self.x, y: self.y };
  };
}

// ---------------------------------------------------------------- 決策（規格 AIUpdate）

/** 規格 Helper_CanBeCast：沒有在出招（凝視 alwaysCastImmediately 例外）、有充能、不在轉階。 */
export function canCast(world, e, move) {
  if (e.ai.phase === "change") return false;
  if (move !== "gaze" && e.action) return false;
  return chargeReady(world, e, move);
}

/**
 * 每 0.25 秒一次（出招中也會擲骰，規格的 AI 每次更新都跑；只是 Helper_CanBeCast 不過）：
 *   凝視（獨立 if）：Random.value < 0.25×dt → 生命 < 0.75 → 可施放。之後照樣進下面的鏈。
 *   鏈：已轉階＆黑渦 → 折境移位 → 退步星瀑（在範圍）→ 遞進波紋（在範圍）→ 雙式浮標（生命 < 0.9）→ 灼隕 → 已轉階＆逆墜群域（生命 < 0.4）→ 追擊。
 *   每個機率都是嚴格 <、短路順序保留（亂數在血量／可施放之前就耗掉）。回傳放了哪一招（沒有＝null）。
 */
export function decide(world, e) {
  const h = hero(world);
  if (!h?.alive) return null;
  const dt = e.params.thinkInterval ?? 0.25, C = e.params.chances, G = e.params.gates, hp = frac(e);
  let cast = null;
  if (roll(world) < C.gaze * dt && hp < G.gaze && canCast(world, e, "gaze")) { MOVES.gaze(world, e); cast = "gaze"; }
  const pick = () => {
    if (e.ai.phaseChanged && roll(world) < C.blackhole * dt && canCast(world, e, "blackhole")) return "blackhole";
    if (roll(world) < C.teleport * dt && canCast(world, e, "teleport")) return "teleport";
    if (roll(world) < C.starRain * dt && canCast(world, e, "starRain") && inRange(world, e, e.moves.starRain.range)) return "starRain";
    if (roll(world) < C.ripple * dt && canCast(world, e, "ripple") && inRange(world, e, e.moves.ripple.range)) return "ripple";
    if (roll(world) < C.tormentor * dt && hp < G.tormentor && canCast(world, e, "tormentor")) return "tormentor";
    if (roll(world) < C.meteor * dt && canCast(world, e, "meteor")) return "meteor";
    if (e.ai.phaseChanged && roll(world) < C.antiGravity * dt && hp < G.antiGravity && canCast(world, e, "antiGravity")) return "antiGravity";
    return null;
  };
  const move = pick();
  if (move) { MOVES[move](world, e); cast = move; }
  return cast;
}

// ---------------------------------------------------------------- 白渦轉階（規格 EntityEventOnTakeDamage ＋ Se_Mon_Special_BossErebos_PhaseChange）

const DIRS = [[1, 0], [0, -1], [-1, 0], [0, 1]]; // 規格 right、forward、left、back（本作 y＝−z）

/**
 * 轉階：入口（設旗標、下一 tick 生命設 40%、波紋 3 充能、護甲 +50、急速 15%）＋序列（全部用 world 時鐘 schedule 排好）：
 *   0 銷毀所有子實例、無敵／不可選取／無碰撞 → 2.5 隱藏 → 3.5 移到中心、八道凝視（每 0.2）→ 7.6 白渦 14 秒 → 10.6 六顆星核（每 0.35，同步在 12.6 解除 Daze）
 *   → 21.6 現形 → 26.6 結束。開場 3.5 秒是電影運鏡（英雄鎖住無敵、全域 AI 暫停）；之後是可閃躲的實戰（本作設計，見資料註解）。
 */
export function startPhaseChange(world, e) {
  const P = e.params.phaseChange;
  e.ai.phaseChanged = true;
  e.ai.phase = "change";
  // 規格 enableDestroyOtherInstance：首領的所有子實例（預警、持續物件、浮標、星彈外觀）都收掉；實例存活鎖冷卻跟著解開
  clearTransient(world, e);
  clearThings(world, e);
  for (const d of devicesOf(world, e)) removeDevice(world, d);
  for (const p of world.entities) if (p.type === "projectile" && p.alive && p.sourceId === e.id) p.alive = false;
  for (const name of Object.keys(e.ai.ch)) releaseCharge(world, e, name);
  e.ai.floatMarks = new Set();
  // 入口：CallDelayed 設血、波紋充能改 3（不重設冷卻）、AddStatBonus
  schedule(world, 1 / 60, () => { if (e.alive) e.hp = e.maxHp * P.threshold; });
  const rp = e.ai.ch.ripple;
  rp.max = P.rippleCharges; rp.added = P.rippleCharges;
  if (rp.count < rp.max && rp.readyAt === Infinity) rp.readyAt = world.enemyClock + ticks(rp.cooldown * (e.cooldownMult ?? 1) / (1 + P.hastePct / 100)); // cooldownMult：難度的敵人技能急速
  e.armor = (e.armor ?? 0) + P.armorFlat;
  e.ai.haste = P.hastePct / 100;
  // 轉階狀態：無敵、不可選取、無碰撞（隱身在 2.5 秒隱藏模型時）
  e.invulnUntil = Infinity;
  e.hittable = false;
  e.phasing = true;
  e.drawFlags = { phase: 2, stagger: true };
  const C = center(world);
  emit(world, "boss.sealStrike", { x: e.x, y: e.y });
  startCutscene(world, {
    id: "erebos.phase", seconds: P.cutscene,
    shots: [
      { t: 0, focus: { entityId: e.id }, zoom: 1.5, ease: 0.3 },
      { t: 1.2, focus: { entityId: e.id }, zoom: 1.9, ease: 1.0 }, // 失衡、袖擺星軌崩散
      { t: P.stagger, focus: { x: C.x, y: C.y }, zoom: 0.8, ease: 0.7 }, // 消失 → 拉遠看整座星庭
    ],
    title: { nameKey: "enemy.erebos.phase", subKey: "enemy.erebos.name" },
  });
  const later = (s, fn) => schedule(world, s, (w) => { if (e.alive && e.ai.phase === "change") fn(w); });
  let t = P.stagger;
  later(t, () => { e.hidden = true; }); // 規格 DisableRenderers
  t += P.spawnGazeDelay;
  later(t, (w) => {
    emit(w, "enemy.blink", { entityId: e.id, fromX: e.x, fromY: e.y, toX: C.x, toY: C.y, style: "ink" });
    e.x = C.x; e.y = C.y; // 規格 Teleport(center)
  });
  // 八道凝視：外圈（中心＋方向×22，指向下一個外圈點）→ 0.2 → 內圈（中心＋方向×18.5，偶數縱向、奇數橫向）→ 0.2
  DIRS.forEach(([dx, dy], j) => {
    const [nx, ny] = DIRS[(j + 1) % 4];
    const ox = C.x + dx * P.mapRadius, oy = C.y + dy * P.mapRadius;
    const outerDir = Math.atan2(C.y + ny * P.mapRadius - oy, C.x + nx * P.mapRadius - ox);
    const ix = C.x + dx * P.secondGazeDistance, iy = C.y + dy * P.secondGazeDistance;
    const innerDir = j % 2 === 0 ? -Math.PI / 2 : 0;
    later(t, (w) => gazeLane(w, e, ox, oy, outerDir, { duration: P.gazeDuration }));
    t += P.gazeSpawnInterval;
    later(t, (w) => gazeLane(w, e, ix, iy, innerDir, { duration: P.gazeDuration }));
    t += P.gazeSpawnInterval;
  });
  t += P.spawnWhiteholeDelay;
  const whiteAt = t;
  later(t, (w) => {
    banner(w, "erebosWhitehole");
    cameraCue(w, { focus: { x: C.x, y: C.y }, zoom: 1.1, seconds: 1.4 });
    vortex(w, e, C.x, C.y, { white: true, duration: P.whiteholeDuration, attractByDist: P.repelByDist, attractOverLife: P.repelOverLife });
  });
  t += P.spawnSeedDelay;
  const seedActive = t + P.seedDaze; // 規格 entActiveTime：所有星核同一刻解除 Daze
  for (let j = 0; j < P.seedCount; j++) {
    const at = t + j * P.seedInterval;
    later(at, (w) => spawnSeed(w, e, j, seedActive - at));
  }
  const back = whiteAt + P.whiteholeDuration;
  later(back, (w) => {
    e.hidden = false;
    e.drawFlags = { phase: 2, stagger: false };
    banner(w, "erebosReturn");
    cameraCue(w, { focus: { entityId: e.id }, zoom: 1.4, seconds: 1.6 });
    emit(w, "boss.land", { x: e.x, y: e.y });
  });
  later(back + P.postDelay, () => {
    e.ai.phase = 2;
    e.invulnUntil = 0;
    e.hittable = true;
    e.phasing = false;
    e.ai.nextDecision = 0;
  });
  e.ai.phaseTimeline = { stagger: P.stagger, gazeAt: P.stagger + P.spawnGazeDelay, whiteAt, seedAt: whiteAt + P.spawnSeedDelay, back, end: back + P.postDelay };
}

/** 一顆星核（規格：半徑 13、角度 360/6×j，從 forward 繞 up 轉；Daze 到同一刻；依 j%幻膚數 套幻膚）。 */
function spawnSeed(world, e, j, daze) {
  const P = e.params.phaseChange, C = center(world);
  if (!world.content.has(SEED)) return;
  const a = -Math.PI / 2 + ((360 / P.seedCount) * j) * DEG;
  const s = createEnemy(world, SEED, C.x + Math.cos(a) * P.seedRadius, C.y + Math.sin(a) * P.seedRadius, { scale: world.encounter?.scale ?? { hp: 1, damage: 1 }, mirage: false, spawnTime: 0.35 });
  s.summonerId = e.id;
  applyStatus(world, s, "stun", { duration: Math.max(0.05, daze), source: e }); // 規格 StartDaze(entActiveTime − 現在)（先暈，再套幻膚的不可阻擋）
  const skins = world.content.all().filter((d) => d.kind === "mirage").map((d) => d.id);
  if (skins.length) applyMirageSkin(world, s, skins[j % skins.length]);
  emit(world, "enemy.summon", { entityId: s.id });
}

// ---------------------------------------------------------------- 每 tick

export const erebosGuide = {
  preUpdate(world, e) {
    init(world, e);
    stepThings(world, e);
    if (e.ai.phase === "change") return true;
    // 規格：受傷時生命嚴格 < 0.4 且還沒轉階 → 轉階（死亡中斷保證這裡一定先到）
    if (!e.ai.phaseChanged && e.hp < e.maxHp * e.params.phaseChange.threshold) { startPhaseChange(world, e); return true; }
    if (world.enemyClock >= e.ai.nextDecision) {
      e.ai.nextDecision = world.enemyClock + ticks(e.params.thinkInterval ?? 0.25);
      decide(world, e);
    }
    return false;
  },
  think: () => false, // 決策在 preUpdate（出招中也要擲骰，凝視可以插在其他招中間放）
  act(world, e, dt) {
    init(world, e);
    if (e.action || e.ai.phase === "change") return;
    const h = hero(world), m = e.moves.atk;
    if (!h?.alive) return;
    // 規格 Helper_ChaseTarget＋EntityAbility 普攻：射程 9 內且普攻可用 → 弧列落星；否則追擊
    if (inRange(world, e, m.range) && chargeReady(world, e, "atk")) return MOVES.atk(world, e);
    walkToward(world, e, h.x, h.y, enemySpeed(world, e), dt, h.r + e.r + 5);
  },
};

export default { enemyAi: { erebosGuide, erebosSlowBuoy, erebosBeamBuoy, erebosVortex } };
