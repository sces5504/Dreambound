// 過場演出（運鏡）的模擬部分：首領登場、相位轉換等。模擬只管「時間」與「鎖定」，鏡頭怎麼動由顯示層決定
// （src/render/camera_director.js 讀 cutscene.start 事件裡的 shots）。
// 規格（FOREST_ROOM_ENCOUNTERS「略過演出與出生時序」、BOSS_POOL_RULES）：演出期間停止英雄指令與頻道、停用全域 AI；
//   可略過（距結尾 0.1＋淡出 0.4 秒內不能再略過）；結束後再等約 0.7 秒才恢復 AI。
// 呼叫者：sim/encounter.js（首領登場）、各首領 AI（相位轉換可呼叫 startCutscene）；world.js stepWorld 每 tick 呼叫 cutsceneCommand。

import { emit, ticks } from "./world.js";

export const CUTSCENE_FADE = 0.4; // 規格 CameraManager.cutsceneFadeTime
const SKIP_CUTOFF = 0.1; // 規格：time >= duration − 0.1 − fadeTime 時拒絕略過

/**
 * 開始一段演出。
 *   id：名稱（例 "boss.intro"）；seconds：長度；skippable：可否略過；aiResumeDelay：結束後幾秒恢復 AI（規格 reenableAiDelay≈0.7）；
 *   shots：鏡頭腳本（只給顯示層）[{ t 秒, focus: "hero" | { entityId } | { x, y }, zoom, ease? }]；
 *   title：{ nameKey, subKey? } 首領名稱字卡（顯示層）；letterbox：上下黑邊（預設 true）。
 * 演出中英雄無敵（cutsceneInvuln），敵人 AI 暫停（出生動畫照常）。
 */
export function startCutscene(world, { id, seconds, skippable = true, aiResumeDelay = 0.7, shots = [], title = null, letterbox = true }) {
  const end = world.tick + ticks(seconds);
  world.cutscene = { id, start: world.tick, end, skippable, aiResumeDelay, skipped: false };
  world.cutsceneAiResume = Infinity;
  emit(world, "cutscene.start", { id, seconds, skippable, shots, title, letterbox });
  return world.cutscene;
}

/** 演出中（英雄被鎖住、敵人 AI 暫停）。 */
export const inCutscene = (world) => !!world.cutscene;
/** 敵人 AI 暫停中：演出中，或演出結束後還沒到恢復時間。 */
export const aiPaused = (world) => !!world.cutscene || world.tick < (world.cutsceneAiResume ?? -Infinity);

/**
 * 每 tick 在英雄處理之前呼叫：演出中把玩家指令換成「不動」；按迴避或互動＝略過。回傳要交給英雄的指令。
 */
export function cutsceneCommand(world, command) {
  const cs = world.cutscene;
  if (!cs) return command;
  if (command && (command.dodge || command.interact) && cs.skippable && !cs.skipped && world.tick < cs.end - ticks(SKIP_CUTOFF + CUTSCENE_FADE)) {
    cs.skipped = true;
    cs.end = Math.min(cs.end, world.tick + ticks(CUTSCENE_FADE)); // 淡出一次就結束
    emit(world, "cutscene.skip", { id: cs.id });
  }
  if (world.tick >= cs.end) {
    world.cutscene = null;
    world.cutsceneAiResume = world.tick + ticks(cs.aiResumeDelay);
    emit(world, "cutscene.end", { id: cs.id, skipped: cs.skipped });
  }
  if (!command) return command;
  return { ...command, mx: 0, my: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
}
