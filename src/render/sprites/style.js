// 全遊戲角色與敵人的「風格設定」（樣板 A｜精修現行，使用者 2026-12-02 選定）。
// 新風格的繪製器只寫「部件形狀＋底色」，色階、外框、人形骨架的比例都讀這裡 → 所有內容長得像同一套。
// 呼叫者：style_kit.js（Sheet、motion）與 src/render/sprites/ 的新繪製器。欄位說明：docs/VISUAL_STYLE.md。
import { mix } from "../pixel.js";

/** 顏色的亮度 0..1。深色的亮面不能提太亮（黑甲、黑披風會變灰），所以提亮量跟著亮度走。 */
const lum = (c) => { const n = parseInt(c.slice(1), 16); return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

export const STYLE = {
  // 色階：由一個底色產生「暗、中、亮」3 階；光從左上
  ramp: (c) => [mix(c, "#0e141c", 0.5), c, mix(c, "#fff0cc", 0.42 * (0.35 + 0.65 * lum(c)))],
  bands: [-0.3, 0.42], // 受光程度的分界（哪裡換下一階）
  // 外框：整圈深色，裡面不描線
  outline: "dark", outlineColor: "#0d1216", partOutline: null, rim: 0, rimColor: "#ffffff",
  // 動作：每秒 8 格（量化在 src/render/enemy_anim.js）、不衝過頭、布料落後 1 倍
  fps: 8, overshoot: 0, lag: 1,
  // 人形骨架（角色用）：身體框 40×48、腳底 y＝45、頭半徑 4.5…（約 3 頭身）
  human: { W: 40, H: 48, ax: 20, footY: 45, headR: 4.5, headY: 14, shoulderY: 20, hipY: 28, hemY: 42, shoulderHalf: 6, hipHalf: 4.5, limb: 2.2, arm1: 5, arm2: 5, flare: 5, blade: 14, bobPx: 1, crouchPx: 1.5, lagPx: 2, stepPx: 2 },
  detail: 1, eye: 1,
};
