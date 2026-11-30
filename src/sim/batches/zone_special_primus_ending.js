// 三誓斷界者的死亡、終局光柱與成功結局（規格 portable/OATH_ENDING_FLOW.md、BOSS_PRIMUS.md「死亡、獎勵與清理」，數值 content params.death／ending）。
//   真正死亡（只有雙刃相會發生）→ onDeath：朝鏡頭、拋雙刃、星塵（本作換夢塵）、清掉迷惘／封語／元素狀態、開始終局：
//     t=0 清掉敵方角色、鎖技能與編輯 → 4.5 白幕 → 9 傳送到門檻（回滿、清狀態、Daze 4、無限 25% 緩速、死亡攔截）→ 12 白幕退、鏡頭 5 秒回原、光柱可用
//     → 英雄在光柱旁按 F：全體 Daze 3.5、2.5 秒後結局演出（cutscene）→ 演出結束（完成回呼）才寫 world.flags.ending＝"pureWhiteDream"。
//   world.flags.ending 由 src/run/session.js 交給 run.js concludeEnding 結算為勝利（只提交一次）。
//   終局區不換房：原版首領房（room.spec_0054）的門檻與光柱在場地右邊的走廊（規格同房遠處的終局區，轉換器平移過來；房間 params.ending），
//   舊的手做開口環沒有 params.ending，用首領資料的位置（同一個開口環裡）。流程狀態放在 world.primusEnding（畫面讀它畫白幕、門檻與光柱）。
// 呼叫者：zone_special_primus.js（e.onDeath）。

import { emit, schedule } from "../world.js";
import { dist } from "../geometry.js";
import { killEntity } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { startCutscene } from "../cutscene.js";
import { cancelAreasFrom } from "../areas.js";
import { rollRange, inRoom, displace } from "./zone_special_kit.js";
import { restoreSlices } from "./zone_special_primus_arena.js";
import { throwTwinBlades } from "./zone_special_primus_blades.js";

const sec = (ticks) => ticks / 60;

/** 首領真正死亡（combat.js killEntity → e.onDeath；在 bossDefeated 之前呼叫）。 */
export function onTrioathDeath(world, e) {
  if (world.primusEnding) return; // 外層防重：同一個房間只開一次終局
  e.dir = Math.PI / 2; // 朝鏡頭角＋180
  e.ai.phase = "dead";
  e.ai.rageShield = null; // 停掉雙刃效果
  cancelAreasFrom(world, e.id); // 本作：首領的判定隨死亡取消（規格多數招式實例 DestroyOnDeath）
  if (e.form === "dual") throwTwinBlades(world, e); // 只有雙刃才拋；結局不等它
  giveStardust(world, e);
  clearMindStatuses(world); // 規格 OnDestroy：所有 actor 的迷惘、封語、元素狀態（不按施放者篩）
  // 本作：首領房不走一般清房（清房會開出口、出首領靈魂祭壇）；結局完成才由 session 結算
  if (world.encounter) world.encounter.state = "done";
  startPrimusDeath(world, e);
}

/** 星塵＝整數 Range(x, y＋1)＋難度加成（＋Evil 清醒夢×3＝0）；只抽一次。本作換成夢塵（×0.4，同「星塵遍地」）。 */
function giveStardust(world, e) {
  const D = e.params.death;
  const [lo, hi] = D.stardust;
  const stardust = Math.floor(rollRange(world, lo, hi + 1)) + (D.difficultyStardust[world.encounter?.difficulty ?? "normal"] ?? 0);
  const dust = Math.round(stardust * D.dustPerStardust);
  world.stats.dustGained = (world.stats.dustGained ?? 0) + dust;
  emit(world, "dust.gain", { x: e.x, y: e.y, amount: dust });
  return stardust;
}

function clearMindStatuses(world) {
  for (const x of world.entities) {
    if (!x.alive || !x.statuses) continue;
    for (const k of Object.keys(x.statuses)) if (k === "delusional" || k === "silenced" || k.startsWith("el_")) { delete x.statuses[k]; emit(world, "status", { targetId: x.id, status: k, on: false }); }
  }
}

/** 英雄與其召喚物（倒地不排除）。 */
const party = (world) => [world.hero, ...world.entities.filter((x) => x.alive && x.type === "summon" && x.ownerId === world.hero?.id)].filter((x) => x?.alive);

/** 規格 Primus_Ending.StartPrimusDeath：清掉敵方角色、停用技能／迴避／編輯，之後的時間點都用世界時鐘（scaled）。 */
function startPrimusDeath(world, e) {
  const E = e.params.ending;
  const place = world.content.get(world.roomId)?.params?.ending ?? E; // 房間的終局區（原版首領房）優先
  const state = world.primusEnding = {
    stage: "death", start: world.tick, bossId: e.id,
    fade: null, // { on: tick, off: tick|null }：白幕（畫面讀）
    threshold: { ...place.threshold }, pillarAt: { ...place.pillar }, pillar: null, pillarUsed: false, director: null, done: false,
  };
  for (const x of world.entities.slice()) if (x.alive && x !== e && x.team === "enemy" && (x.type === "enemy" || x.type === "summon")) killEntity(world, x, null);
  const h = world.hero;
  if (h) h.castLock = true; // 全能力施放鎖（普攻、迴避、Q/W/E/R）；走路可以
  world.flags.editLocked = true; // 技能編輯鎖（session.edit 讀）
  emit(world, "trioath.ending", { stage: "death" });
  emit(world, "camera.cue", { focus: { entityId: e.id }, zoom: 1.3, seconds: E.whiteFade });
  schedule(world, E.whiteFade, (w) => {
    state.stage = "fade";
    state.fade = { on: w.tick, off: null };
    emit(w, "trioath.ending", { stage: "fade" });
    schedule(w, E.recover, (w2) => recover(w2, e, state));
  });
}

/** t=9：放大鏡頭、放下手持物、英雄與召喚物回滿＋清狀態、傳送到門檻、Daze 4＋無限緩速、死亡攔截 3600 秒。 */
function recover(world, e, state) {
  const E = e.params.ending;
  state.stage = "threshold";
  emit(world, "camera.cue", { focus: "hero", zoom: E.cameraZoom, seconds: E.walkArea, shape: "hold" });
  world.flags.dropHeldRequested = true; // session：放下手上的記憶／精華
  restoreSlices(world); // 本作：終局區＝復原後的開口環
  const until = world.tick + Math.round(E.deathGuard * 60);
  for (const x of party(world)) {
    if (x.type === "hero") { const prev = x.onFatal; x.onFatal = (w, self) => w.tick < until || !!prev?.(w, self); }
    for (const k of Object.keys(x.statuses ?? {})) if (k === "delusional" || k.startsWith("el_")) { delete x.statuses[k]; emit(world, "status", { targetId: x.id, status: k, on: false }); }
    x.hp = x.maxHp;
    x.moving = false; x.knock = null; x.action = null; // 停止行走、取消通道與位移
    if (x.type === "hero") x.castLock = true;
    // 門檻錨點＋Random.onUnitSphere.Flattened()×1.5（三維單位球取樣後壓平：長度 0..1）
    const up = rollRange(world, -1, 1), a = rollRange(world, 0, Math.PI * 2), r = Math.sqrt(Math.max(0, 1 - up * up)) * E.jitter;
    const p = inRoom(world, state.threshold.x + Math.cos(a) * r, state.threshold.y + Math.sin(a) * r);
    x.x = p.x; x.y = p.y;
    x.dir = state.threshold.dir;
    applyStatus(world, x, "stun", { duration: E.daze, source: null });
    applyStatus(world, x, "slow", { duration: E.deathGuard, amount: E.slow, source: null });
    if (x.type === "summon") x.expireTick = Infinity; // 召喚物存續無限
  }
  state.pillar = { ...state.pillarAt, ready: false };
  emit(world, "trioath.ending", { stage: "threshold" });
  schedule(world, E.walkArea, (w) => {
    state.stage = "walk";
    state.fade.off = w.tick;
    state.pillar.ready = true;
    emit(w, "camera.cue", { focus: "hero", zoom: E.cameraZoom, seconds: E.cameraBack, shape: "out" }); // 5 秒 EaseInOutQuad 回原
    emit(w, "trioath.ending", { stage: "walk" });
    watchPillar(w, e, state);
  });
}

/** 每 tick 看英雄有沒有在光柱旁按 F（hero.js 設 world.flags.interactRequested；這裡在 session 之前消化掉）。 */
function watchPillar(world, e, state) {
  const poll = (w) => {
    if (state.pillarUsed || w.primusEnding !== state) return;
    const h = w.hero;
    if (w.flags.interactRequested && h?.alive && dist(h.x, h.y, state.pillar.x, state.pillar.y) <= e.params.ending.pillarRange) {
      w.flags.interactRequested = false;
      usePillar(w, e, state);
      return;
    }
    schedule(w, 1 / 60, poll);
  };
  schedule(world, 1 / 60, poll);
}

/**
 * 光柱 OnUse：算未倒地英雄數與 7 格內人數（不擋流程），直接要求啟動結局。
 * 啟動結局：全體 Daze beforeCutsceneDelay＋1；等 beforeCutsceneDelay 後播結局演出並準備角色；演出完成才寫 world.flags.ending。
 */
export function usePillar(world, e, state = world.primusEnding) {
  if (!state || state.pillarUsed || !state.pillar?.ready) return false;
  const E = e.params.ending;
  state.pillarUsed = true;
  state.stage = "pillar";
  const heroes = [world.hero].filter((x) => x?.alive);
  state.counts = { standing: heroes.length, near: heroes.filter((x) => dist(x.x, x.y, state.pillar.x, state.pillar.y) <= 7).length }; // 規格有算、沒有用
  for (const x of world.entities) if (x.alive && (x.type === "hero" || x.type === "summon" || x.type === "enemy")) applyStatus(world, x, "stun", { duration: E.beforeCutsceneDelay + 1, source: null });
  emit(world, "trioath.ending", { stage: "pillar", x: state.pillar.x, y: state.pillar.y });
  schedule(world, E.beforeCutsceneDelay, (w) => playDirector(w, e, state));
  return true;
}

function playDirector(world, e, state) {
  const E = e.params.ending, D = E.director, h = world.hero;
  state.stage = "director";
  const id = "trioath.ending";
  state.director = { id, start: world.tick, seconds: D.seconds };
  startCutscene(world, {
    id, seconds: D.seconds, skippable: true, aiResumeDelay: 0,
    shots: [
      { t: 0, focus: "hero", zoom: 1.25, ease: 0.6 },
      { t: 1.5, focus: { x: state.pillar.x, y: state.pillar.y }, zoom: 1.55, ease: 2.2 },
      { t: D.seconds - 1.6, focus: { x: state.pillar.x, y: state.pillar.y }, zoom: 2.1, ease: 1.2 },
    ],
    title: { nameKey: "enemy.trioath.ending", subKey: "zone.pivotlight.name" },
  });
  // 準備角色：本地英雄以外的模型隱藏；英雄換成結局動作（依角色 id 對應，找不到用第一個）
  for (const x of world.entities) if (x.alive && x !== h && (x.type === "summon" || x.type === "enemy")) x.hidden = true;
  const action = D.byHero[h?.contentId ?? h?.heroId] ?? D.actions[0];
  if (h?.alive && action.kind === "walkIn") {
    h.endingAction = action.kind; // 畫面：收起武器（本作只記旗標）
    displace(world, h, state.pillar.x, state.pillar.y + 0.6, action.seconds, { force: true });
  }
  // 完成回呼：只有演出結束（含略過）才結算；world.flags.ending 由 session 經共用結局守門提交一次
  const poll = (w) => {
    if (w.cutscene?.id === id) return schedule(w, 1 / 60, poll);
    if (state.done) return;
    state.done = true;
    state.stage = "done";
    w.flags.ending = E.flag;
    emit(w, "trioath.ending", { stage: "done", seconds: sec(w.tick - state.start) });
  };
  schedule(world, 1 / 60, poll);
}
