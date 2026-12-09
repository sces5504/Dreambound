// HD-2D 的前後順序規則（寫進深度緩衝的值）：地形、樹、角色的立牌、地面小物（草叢，#58）各寫什麼深度。純函式，node 裡可以跑。
// 呼叫者：occlusion.js（樹擋不擋角色）、tests/hd2d_terrain.test.mjs（立牌不被牆擋住、樹的前後整齊、後製還原位置）；
//   著色器照同一個規則：three_scene.js（立牌）、three_scenery.js（地形、樹）、three_clutter.js（草叢）、three_post.js（從深度還原位置）。
// 規則（issue #52「地面深度」，docs/hd2d/F2_TERRAIN_FIXES.md）：每個東西的深度＝它在地面（高度 0）上那一點的深度——
//   地形的每一點用它正下方（x, 0, y）、立牌用腳底（x, 0, y）。所以前後只看南北（世界 y），跟舊畫面照 y 排序一樣：
//   站在地板上的角色永遠畫在後面（北邊）的土坡、樹牆之上；樹牆照南北一層一層疊（南邊的樹冠蓋住北邊的樹幹）；斷崖下的樹不會被它後面的崖壁切掉。
//   地形自己的遮擋不變：同一條視線上越遠的點一定越北（視線往北走），深度也越大。
//   地板上的東西（高度 0：地板、影子、預警、地面特效）深度跟真的一樣；只有升高、下沉的地形與樹不是真的深度——後製（three_post.js）照這個規則還原位置。

import { pointToScreen } from "./camera.js";

/**
 * 樹的深度往鏡頭拉多少（世界單位，沿鏡頭正前方）：樹根在格裡腳底以下的 3 個像素不會被南邊一點點的地形咬掉
 * （0.1＝南北差約 0.29 單位；#32 原本 0.3 是給「真的深度」的斜坡用的，地面深度下用不到那麼多，太多會讓樹蓋到它南邊一點點的角色）。
 */
export const TREE_PULL = 0.1;
/**
 * 不透明的樹在場景貼圖的 alpha 寫這個值（其他東西寫 1）：後製看 alpha 就知道這個像素是樹，直接用視線跟樹平面的交點找腳底，
 * 不用先沿鏡頭上方往下找（three_scenery.js 寫、three_post.js 讀；半透明的東西疊上去 alpha 會往 1 靠，超過 TREE_MARK_MAX 就當成不是樹）。
 */
export const TREE_MARK = 0.25;
export const TREE_MARK_MAX = 0.9;
/**
 * 構件（橋、階梯、木樁、船：three_structures.js，issue #63）在場景貼圖的 alpha 寫這個值：它們跟地形一樣寫地面深度，
 * 後製（three_post.js）看到這個值就照地形的算法還原位置（同一條視線上世界 y 一樣的點＝構件上那一點）。
 */
export const STRUCT_MARK = 0.6;
/** 角色立牌的腳底離地多高算深度（three_scene.js 的立牌著色器：腳底往上 0.02，跟地板同一點時排在地板前面）。 */
export const CARD_LIFT = 0.02;

/**
 * 地面小物（草叢…，clutter.js）的腳底離地多高算深度：比地板（0）高一點、比角色（CARD_LIFT）低——
 * 畫在地板上面，站在同一點的角色蓋住它；南邊一點點的草叢照樣蓋住北邊角色的腳（地面深度只看南北，issue #58）。
 */
export const CLUTTER_LIFT = 0.01;

/** 地面小物整片的深度：腳底往上 CLUTTER_LIFT 那一點（three_clutter.js 的著色器同一個規則）。 */
export function clutterDepth(pose, x, y) {
  return pointToScreen(pose, x, CLUTTER_LIFT, y).depth;
}

/** 地形上的一點（世界 x、高度 h、世界 y）寫進深度的值（沿鏡頭正前方的距離）：它正下方地面那一點的深度。 */
export function terrainDepth(pose, x, h, y) {
  return pointToScreen(pose, x, 0, y).depth;
}

/** 樹（scenery.js 的景物立牌）整片的深度：腳底正下方地面那一點，再往鏡頭拉 TREE_PULL。 */
export function treeDepth(pose, t) {
  return pointToScreen(pose, t.foot.x, 0, t.foot.y).depth - TREE_PULL;
}

/** 角色立牌（站在地板上）整片的深度：腳底往上 CARD_LIFT 那一點。 */
export function cardDepth(pose, x, y) {
  return pointToScreen(pose, x, CARD_LIFT, y).depth;
}

/**
 * 從深度還原位置（後製 three_post.js 的合成照同一個算法）：螢幕比例 (nx, ny) 那條視線上、「地面深度」＝ depth 的點。
 * 地形的像素：就是地形上那一點（正下方地面的深度＝depth ⇔ 世界 y 一樣）。立牌的像素：同一條視線上、腳底那一排（世界 y＝腳底）的點
 * （不在立牌上；後製對立牌的像素另外找腳底，見 three_post.js）。回傳 [x, 高度, y]。
 */
export function pointFromDepth(pose, nx, ny, depth) {
  const { eye: E, forward: f, right: r, up: u } = pose;
  const ndcX = nx * 2 - 1, ndcY = 1 - ny * 2;
  const d = [0, 1, 2].map((i) => f[i] + r[i] * ndcX * pose.tanX + u[i] * ndcY * pose.tanY); // 視線方向（沿正前方一單位）
  // 地面深度 depth ⇔ 世界 y：f·((x, 0, y) − E) = depth，f 沒有 x 分量
  const y = E[2] + (depth + f[1] * E[1]) / f[2];
  const k = (y - E[2]) / d[2];
  return [E[0] + d[0] * k, E[1] + d[1] * k, y];
}
