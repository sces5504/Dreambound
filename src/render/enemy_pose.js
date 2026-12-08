// 敵人與召喚物的畫面姿勢（只給畫面用，兩套畫面共用）：模擬狀態 → 繪製器要的姿勢，以及「同一個姿勢」的快取鍵。
// 呼叫者：舊畫面 draw_world.js（update 算姿勢、drawEnemy 組精靈快取鍵）、HD-2D hd2d/view.js（update 算姿勢）與 hd2d/frames.js（格的鍵）。
// 從 draw_world.js 原樣搬出來（HD-2D #31）；time＝畫面時間（秒，舊畫面的 juice.time）。新風格的會記「最後一次出手」（enemy_anim.js），所以只在更新步驟呼叫。

import { STYLED } from "./sprite_registry.js";
import { enemyAnim, summonAnim } from "./enemy_anim.js";

/** painterName＝這隻用的繪製器；新風格的才多算動畫姿勢（state／t／cycle／move）。 */
export function enemyPose(e, world, painterName, time) {
  const ph = e.action?.phaseName ?? "";
  let action = "idle";
  if (ph === "windup" || ph === "lane" || ph === "mark" || ph.startsWith("track")) action = "windup";
  if (ph === "charge" || ph === "rise" || ph === "call") action = "charge";
  if (ph === "dash") action = "dash";
  // hover：浮空的召喚物（芒童、幼龍）靜止時也輪播影格；armorBroken／drawFlags：模擬給繪製器的外觀狀態（破甲裂殼、區域包自訂旗標）
  const pose = { action, moving: !!e.moving, hover: !!e.hover, frame: Math.floor(time * 8 + e.id) % 4, facingLeft: Math.cos(e.dir) < 0, armorBroken: !!e.armorBroken, flags: e.drawFlags ?? null };
  const st = STYLED[painterName];
  if (!st) return pose;
  return Object.assign(pose, e.type === "summon" ? summonAnim(e, time) : enemyAnim(e, world, time, st.moves, st.phases)); // 召喚物的動作資料跟敵人不一樣
}

/** 姿勢裡會改變圖的部分（快取鍵用）：舊繪製器看 action＋走路影格；新風格看 state＋進度＋循環格＋招式樣式（都已切格）。 */
export const poseFrameKey = (pose) => (pose.state ? `${pose.state}:${pose.t}:${pose.cycle}:${pose.move}` : `${pose.action}|${pose.moving || pose.hover ? pose.frame : 0}`);
