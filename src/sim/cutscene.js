// 過場演出（運鏡）的模擬部分：首領登場、相位轉換等。模擬只管「時間」與「鎖定」，鏡頭怎麼動由顯示層決定
// （src/render/camera_director.js 讀 cutscene.start 事件裡的 shots）。
// 規格（FOREST_ROOM_ENCOUNTERS「略過演出與出生時序」、BOSS_POOL_RULES）：演出期間停止英雄指令與頻道、停用全域 AI；
//   可略過（距結尾 0.1＋淡出 0.4 秒內不能再略過）；結束後再等約 0.7 秒才恢復 AI。
// 呼叫者：sim/encounter.js（首領登場）、各首領 AI（相位轉換可呼叫 startCutscene、推鏡 cameraCue）；world.js stepWorld 每 tick 呼叫 cutsceneCommand。
// 鏡頭離開英雄時的無敵（使用者指示 2026-11-30）：「boss 放招式導致玩家鏡頭被拉走的時候，給玩家一個無敵時間（持續到鏡頭回來玩家身上＋0.2 秒）」。
//   推鏡（cameraCue）或演出（startCutscene）的鏡頭看的不是英雄 → hero.cameraInvulnFrom／Until（cameraProtected；combat.js 擋傷害、statuses.js 擋敵方控場）
//   ＝從鏡頭真的離開（CAMERA_LEAVE）到鏡頭回到英雄（推鏡秒數或演出結束＋CAMERA_RETURN）再＋CAMERA_GRACE 0.2 秒。在模擬裡決定（可重播）。
//   不擋：沒有傷害的位移（拉人、擊退）——那些不經過傷害與狀態。

import { emit, ticks } from "./world.js";
import { heroById, heroesOf, isActiveHero } from "./heroes.js";

export const CUTSCENE_FADE = 0.4; // 規格 CameraManager.cutsceneFadeTime
const SKIP_CUTOFF = 0.1; // 規格：time >= duration − 0.1 − fadeTime 時拒絕略過
/** 鏡頭從別處追回英雄要多久（秒）：renderer.js tickCamera 每 tick 追上 14%，35 格內約 0.38 秒回到 1 格內（假設取 0.4）。 */
export const CAMERA_RETURN = 0.4;
/** 推鏡開始後鏡頭多久才算離開英雄（秒）：camera_director 每 tick 追上約 25%，6 tick 後移動了八成（假設 0.1）。 */
export const CAMERA_LEAVE = 0.1;
/** 鏡頭回到英雄之後再多給的無敵（秒，使用者指示）。 */
export const CAMERA_GRACE = 0.2;

/** 鏡頭會不會離開英雄：focus 是 "hero"／沒寫／英雄自己 → 不會；其他（首領 { entityId }、座標 { x, y }）→ 會（鏡頭每 tick 跟著它，就算一開始很近也可能被拖走）。 */
const focusAway = (world, focus) => !!focus && focus !== "hero" && !(focus.entityId !== undefined && !!heroById(world, focus.entityId));

/** 英雄現在是不是在鏡頭無敵中（combat.js、statuses.js 呼叫）。 */
export const cameraProtected = (world, t) => t?.type === "hero" && t.cameraInvulnUntil > world.tick && world.tick >= (t.cameraInvulnFrom ?? 0);

/**
 * 英雄因為鏡頭被拉走而無敵：從 delay 秒後到 seconds 秒後（取較晚的結束時間；不動迴避的無敵，所以不會觸發「迴避成功」類效果）。
 * delay：推鏡要 CAMERA_LEAVE 秒鏡頭才真的離開；同一刻落下的判定是在鏡頭還看著英雄時預警的，照常命中。
 */
export function protectHeroFromCamera(world, seconds, delay = 0) {
  const start = world.tick + (delay > 0 ? ticks(delay) : 0);
  for (const h of heroesOf(world)) { // 每位玩家的鏡頭都會被拉走 → 每位英雄都保護
    h.cameraInvulnFrom = (h.cameraInvulnUntil ?? 0) > world.tick ? Math.min(h.cameraInvulnFrom ?? 0, start) : start; // 已經在保護中（或快開始）就不延後
    h.cameraInvulnUntil = Math.max(h.cameraInvulnUntil ?? 0, world.tick + ticks(seconds));
  }
}

/**
 * 推鏡（不鎖操作）：發 camera.cue 給顯示層（camera_director.js）。cue：{ focus: "hero" | { entityId } | { x, y }, zoom, seconds, shape? }。
 * 使用者指示（2026-12-02）：**只有「有字幕的招式」（boss.ultimate／banner）、轉階、登場、結局才推鏡**；一般招式不要把鏡頭拉過去（已拿掉 11 處）。
 * 鏡頭被拉走（focusAway）→ 英雄從 CAMERA_LEAVE 秒後無敵到 推鏡秒數＋CAMERA_RETURN＋CAMERA_GRACE（所有首領招式的推鏡都經過這裡，不要直接 emit "camera.cue"）。
 */
export function cameraCue(world, cue) {
  emit(world, "camera.cue", cue);
  if (focusAway(world, cue.focus)) protectHeroFromCamera(world, (cue.seconds ?? 0.6) + CAMERA_RETURN + CAMERA_GRACE, CAMERA_LEAVE);
}

/**
 * 開始一段演出。
 *   id：名稱（例 "boss.intro"）；seconds：長度；skippable：可否略過；aiResumeDelay：結束後幾秒恢復 AI（規格 reenableAiDelay≈0.7）；
 *   shots：鏡頭腳本（只給顯示層）[{ t 秒, focus: "hero" | { entityId } | { x, y }, zoom, ease? }]；
 *   title：{ nameKey, subKey? } 首領名稱字卡（顯示層）；letterbox：上下黑邊（預設 true）。
 * 演出中英雄無敵（cutsceneInvuln），敵人 AI 暫停（出生動畫照常）。
 */
export function startCutscene(world, { id, seconds, skippable = true, aiResumeDelay = 0.7, shots = [], title = null, letterbox = true }) {
  const end = world.tick + ticks(seconds);
  const away = shots.some((s) => focusAway(world, s.focus)); // 鏡頭會離開英雄：結束時補無敵（演出中本來就無敵，combat.js）
  world.cutscene = { id, start: world.tick, end, skippable, aiResumeDelay, skipped: false, away };
  world.cutsceneAiResume = Infinity;
  emit(world, "cutscene.start", { id, seconds, skippable, shots, title, letterbox });
  return world.cutscene;
}

/** 演出中（英雄被鎖住、敵人 AI 暫停）。 */
export const inCutscene = (world) => !!world.cutscene;
/** 敵人 AI 暫停中：演出中，或演出結束後還沒到恢復時間。 */
export const aiPaused = (world) => !!world.cutscene || world.tick < (world.cutsceneAiResume ?? -Infinity);

/**
 * 多人：每位還能作戰的英雄都按了略過才略過（使用者決定 R4；第一次看的人不會被別人跳掉）。單人：按了就略過。
 * world.js 每位英雄各呼叫一次 cutsceneCommand，world.hero＝正在處理的那位。票數記在 cs.votes（HUD 顯示「略過 n/N」）。
 */
function skipAgreed(world, cs) {
  if (world.heroes.length <= 1) return true;
  const voters = world.heroes.filter(isActiveHero);
  const id = world.focus?.id;
  cs.votes = cs.votes ?? [];
  if (id && !cs.votes.includes(id)) { cs.votes.push(id); cs.need = voters.length; emit(world, "cutscene.vote", { id: cs.id, votes: cs.votes.length, need: voters.length }); }
  return voters.every((h) => cs.votes.includes(h.id));
}

/**
 * 每 tick 在英雄處理之前呼叫：演出中把玩家指令換成「不動」；按迴避或互動＝略過。回傳要交給英雄的指令。
 */
export function cutsceneCommand(world, command) {
  const cs = world.cutscene;
  if (!cs) return command;
  if (command && (command.dodge || command.interact) && cs.skippable && !cs.skipped && world.tick < cs.end - ticks(SKIP_CUTOFF + CUTSCENE_FADE) && skipAgreed(world, cs)) {
    cs.skipped = true;
    cs.end = Math.min(cs.end, world.tick + ticks(CUTSCENE_FADE)); // 淡出一次就結束
    emit(world, "cutscene.skip", { id: cs.id });
  }
  if (world.tick >= cs.end) {
    world.cutscene = null;
    world.cutsceneAiResume = world.tick + ticks(cs.aiResumeDelay);
    emit(world, "cutscene.end", { id: cs.id, skipped: cs.skipped });
    if (cs.away) protectHeroFromCamera(world, CAMERA_RETURN + CAMERA_GRACE); // 含略過：鏡頭從演出最後的位置追回英雄
  }
  if (!command) return command;
  return { ...command, mx: 0, my: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
}
