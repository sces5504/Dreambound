// HD-2D 地形的「逐邊表面分類 → 每個地形頂點用哪一種樣子」（issue #63，地形補充包 V2）。純資料，node 裡可以跑。
// 呼叫者：terrain.js（場景主題的 relief 有 surfaces＝這間房的逐邊分類時）；結果交給 terrain_relief.js 算高度。
// 做法（docs/hd2d/R2_SURFACE_CLASSES.md）：
//   - 每一段邊在「外面那一格」的地形頂點種一個標記，再用兩趟掃描（同 terrain.js 的距離）把最近的標記往外帶——每個不可走的頂點知道離它最近的是哪一種邊；
//   - 決定遠處樣子的邊（往上的牆、往下的崖、沒支撐的邊、沒判定）帶一份 far；低障礙、同高不可走只管靠近邊的一圈（band，帶距離）；
//   - 獨立障礙物、地圖淨空／門、懸挑不種標記：樣子照旁邊的邊（物件本身由擺放資料畫，補充包說不要擴成整面牆或補實牆）。

import { CLS, DIRS, FLAG_BASE, decodeRuns } from "./surface_codec.js";

/** 每個頂點的樣子（terrain.surf 的值；scenery_fill.js 照它決定種什麼）。 */
export const SURF = Object.freeze({
  NONE: 0, // 可走格、平的那一圈、沒有資料
  UP: 1, // 往上的牆／台地（upward_wall；沒判定的非鏡頭側）
  FLOOR_LOW: 2, // 往下的崖、非鏡頭那一側：低一層的地面（樹從這裡長上來，高過地板＝決定 24 的「森林」）
  SHELF: 3, // 鏡頭那一側往下：先照落差、再一層架子塞頂端接近地板的樹冠／岩塊（決定 25）
  POOL: 4, // 沒支撐的邊照區域特色＝一片平的水面（靛痕庭墨池）
  RIM: 5, // 低障礙：一階矮岩緣
  FLAT: 6, // 同高不可走：中性接邊（高度 0、不是地板的貼圖）
  FOG: 7, // 沒支撐的邊、沒有水面的區域：往下的邊＋霧（深度未知，不做落地處）
});

/** 決定遠處樣子的分類（其他的只管靠近邊的一圈，或照旁邊）。 */
const FAR = new Set([CLS.upward_wall, CLS.downward_cliff, CLS.unsupported_edge, CLS.unresolved]);
const BAND = new Set([CLS.low_obstacle, CLS.flat_nonwalkable]);
/** 往上的牆、沒判定管多遠（單位，從邊外面那一格算）：大約一道崖面＋一段台地。 */
export const WALL_REACH = 4;
/** 再往外，量到落差的邊沒比它遠這麼多就換成那一種（單位）。 */
const SWITCH = 6;
/** 量到落差的分類（往下的崖、沒支撐的邊）。 */
const STRONG = new Set([CLS.downward_cliff, CLS.unsupported_edge]);
/** 同一個頂點有好幾段邊時，誰說了算（數字大的優先）。 */
const RANK = { [CLS.upward_wall]: 5, [CLS.downward_cliff]: 4, [CLS.unsupported_edge]: 3, [CLS.low_obstacle]: 2, [CLS.flat_nonwalkable]: 1, [CLS.unresolved]: 0 };

/**
 * m＝terrain.js 的遮罩 { cols, rows, cell, walk }；pad＝地形比房間多出的格數（房間格 (c, r) ＝ 地形頂點 (c+pad, r+pad)）；
 * runs＝這間房的逐邊分類（src/content/scene_surfaces/<區>.js 的 rooms[id].runs）；
 * opts.basePlane＝"down"（預設：照補充包當往下的崖）或 "unresolved"（「內側也量到同一個低的面」的崖照沒判定處理）。
 * 回傳 { far, farP, farD, band, bandP, bandD }：far＝每個頂點最近的「決定遠處」的分類＋1（0＝沒有）、farP＝那一段的參數、farD＝離它幾單位；band＝最近的低障礙／同高不可走＋1、bandD＝離它幾單位。
 */
export function surfaceField(m, runs, pad, { basePlane = "down" } = {}) {
  const { cols, rows, cell, walk } = m, N = cols * rows;
  const far = new Uint8Array(N), farP = new Float32Array(N), farR = new Int8Array(N).fill(-1);
  const band = new Uint8Array(N), bandP = new Float32Array(N), bandR = new Int8Array(N).fill(-1);
  const rest = new Uint8Array(N), restP = new Float32Array(N), restR = new Int8Array(N).fill(-1); // 只算量到落差的邊（往下的崖、沒支撐的邊）的那一份：牆與沒判定只管靠近自己的地方
  for (const e of decodeRuns(runs)) {
    const c = e.c + DIRS[e.dir][0] + pad, r = e.r + DIRS[e.dir][1] + pad;
    if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
    const i = r * cols + c;
    if (walk[i]) continue;
    const cls = e.cls === CLS.downward_cliff && e.f & FLAG_BASE && basePlane === "unresolved" ? CLS.unresolved : e.cls;
    const rank = RANK[cls] ?? -1;
    if (FAR.has(cls) && rank > farR[i]) { far[i] = cls + 1; farP[i] = e.p; farR[i] = rank; }
    if (BAND.has(cls) && rank > bandR[i]) { band[i] = cls + 1; bandP[i] = e.p; bandR[i] = rank; }
    if (STRONG.has(cls) && rank > restR[i]) { rest[i] = cls + 1; restP[i] = e.p; restR[i] = rank; }
  }
  const bandD = spread(band, bandP, cols, rows, cell);
  const farD = spread(far, farP, cols, rows, cell);
  const restD = spread(rest, restP, cols, rows, cell);
  // 往上的牆、沒判定只管離它 WALL_REACH 以內（補充包只量到邊外 3 單位，再往外是什麼不知道）：再往外、而且附近（沒比它遠 SWITCH 以上）有量到落差的邊，就照那一種
  // （例：靛痕庭 0005 橋北邊的「沒判定」不能把兩片墨池中間整片長成台地；離墨池很遠的北邊外緣照樣高起來＝決定 24）
  for (let i = 0; i < N; i++) {
    const c = far[i] - 1;
    if ((c === CLS.upward_wall || c === CLS.unresolved) && farD[i] > WALL_REACH && rest[i] && restD[i] - farD[i] < SWITCH) { far[i] = rest[i]; farP[i] = restP[i]; }
  }
  return { far, farP, farD, band, bandP, bandD };
}

/** 把標記往外帶（兩趟掃描、直 1 斜 √2，同 terrain.js 的 chamferDistance）：label／param 原地填滿，回傳每個頂點離它的標記多遠（單位；沒有標記＝很大）。 */
function spread(label, param, cols, rows, cell) {
  const d = new Float32Array(cols * rows).fill(1e9);
  for (let i = 0; i < d.length; i++) if (label[i]) d[i] = 0;
  const S = Math.SQRT2;
  const relax = (i, j, k) => { if (d[j] + k < d[i]) { d[i] = d[j] + k; label[i] = label[j]; param[i] = param[j]; } };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (c > 0) relax(i, i - 1, 1);
    if (r > 0) { relax(i, i - cols, 1); if (c > 0) relax(i, i - cols - 1, S); if (c < cols - 1) relax(i, i - cols + 1, S); }
  }
  for (let r = rows - 1; r >= 0; r--) for (let c = cols - 1; c >= 0; c--) {
    const i = r * cols + c;
    if (c < cols - 1) relax(i, i + 1, 1);
    if (r < rows - 1) { relax(i, i + cols, 1); if (c < cols - 1) relax(i, i + cols + 1, S); if (c > 0) relax(i, i + cols - 1, S); }
  }
  for (let i = 0; i < d.length; i++) d[i] *= cell;
  return d;
}
