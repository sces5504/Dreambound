// HD-2D 地形的「高起來的邊緣」（issue #60，docs/HD2D.md 第五輪決定 24–27）：場景主題寫了 relief 的區域，terrain.js 用這裡的規則算高度（純資料，node 裡可以跑）。
// 呼叫者：terrain.js（buildTerrain 的第三個參數 relief；沒有 relief 的區域照 #32 的舊規則，一個位元組都不變）。做法 docs/hd2d/D1_ZONE_RECIPE.md、施工筆記 docs/hd2d/R1_RAISED_TERRAIN.md。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「src/render/hd2d/terrain_relief.js」。

import { fbm, hash2 } from "../pixel.js";
import { SURF } from "./surface_field.js";
import { CLS, dropOf, obstacleHeightOf, faceOffsetOf } from "./surface_codec.js";

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 預設的形狀（單位）：場景主題的 relief 可以只寫要改的那幾個。 */
export const RELIEF_DEFAULTS = Object.freeze({ lip: 2.4, climb: 2.4, step: 0.8, drop: 2.2, shelf: 5, pool: 1.6 });

/**
 * m＝terrain.js 算好的遮罩 { cols, rows, cell, x0, y0, walk, dist, rise, enclosed, cap }；flat＝平的範圍；seed＝房間種子；
 * relief＝場景主題的 relief（形狀數字＋選用的 low(x, y, edge)、dir(x, y)（"up"／"down"／null：逐段覆寫升高或下沉）、stamps：[{ x, y, w, d, a, h?, top? }]，已經照這間房算好；
 *   open＝沒支撐的邊畫成什麼（"pool" 水面、其他＝往下＋霧；issue #63）；flat＝同高不可走畫成什麼（"pool"＝淺的水面／冰面，深 pool，鋪到離邊 flatReach 單位（預設 2.4）；其他＝平的，issue #42））；m.field＝逐邊分類的場（surface_field.js；沒有＝全部照 #60）。
 * 回傳 { heights, low, mat, surf }：low＝1 真的低處（墨池）；mat＝1 壓進地形的大石；surf＝每個頂點的樣子（surface_field.js 的 SURF）。
 */
export function reliefHeights(m, flat, seed, relief) {
  const R = { ...RELIEF_DEFAULTS, ...relief };
  const { cols, rows, cell, x0, y0, dist, rise, cap, field } = m, N = cols * rows;
  const heights = new Float32Array(N), low = new Uint8Array(N), mat = new Uint8Array(N), surf = new Uint8Array(N);
  const wallAt = field ? wallStarts(m, flat) : null; // 往上的牆從哪裡開始升高（補充包量到的實際牆面，issue #63／審查修正 R9 #3）
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, d = dist[i];
    if (d <= flat) continue;
    const x = x0 + c * cell, y = y0 + r * cell;
    const n = fbm(c * 0.11, r * 0.11, seed, 3), n2 = fbm(c * 0.31, r * 0.31, seed + 5, 2);
    let kind = field ? classLook(field, i, rise[i], R) : null; // 逐邊表面分類（issue #63）；沒判定、沒資料＝null，照下面 #60 的規則（決定 24–26）
    // 主題的「落差的跡象」（橋、船…：決定 26）蓋過沒判定、低障礙、同高不可走——橋兩邊是水（補充包把橋的欄杆判成低障礙、橋邊判成沒判定）
    if (field && R.low && (!kind || kind.surf === SURF.RIM || kind.surf === SURF.FLAT) && R.low(x, y, !rise[i])) kind = { surf: SURF.POOL };
    if (kind) {
      surf[i] = kind.surf;
      if (kind.surf === SURF.POOL) { low[i] = 1; heights[i] = -R.pool * smooth(flat, flat + 0.45, d); continue; }
      if (kind.surf === SURF.FLAT) continue; // 同高不可走：中性接邊，高度 0（貼圖不是地板）
      if (kind.surf === SURF.RIM) { heights[i] = kind.h; mat[i] = 1; continue; } // 低障礙：一階矮岩緣（岩石的貼圖）
      if (kind.surf === SURF.UP) { heights[i] = upHeight(R, wallAt?.[i] || flat, d, n, n2); continue; } // 格邊到實際牆面之間是平的（SURFACE_RULES：不要直接在可走格的邊上拉一堵牆）
      if (kind.surf === SURF.FLOOR_LOW) { // 低一層的地面（樹從這裡長上來；深度最多到 shelf：再深就落到景深與霧最糊的地方，整片灰掉）；很遠的地方（霧裡）一道牆升回地板以上：畫面上緣的視線才碰得到地形（沒有破洞），中間不會有一圈「跟地板一樣高」的地
        heights[i] = d > flat + FAR_WALL ? FAR_H : -Math.min(kind.depth, R.shelf) * smooth(flat, flat + 0.45, d) + (n - 0.5) * 0.3 * smooth(flat + 1, flat + 3, d);
        continue;
      }
      // 鏡頭那一側往下（SHELF）、沒有水面的沒支撐的邊（FOG）：先照落差往下、過了證據的範圍再一層架子（決定 25：架子上塞頂端接近地板的樹冠／岩塊）
      const S = R.shelf, D = Math.min(kind.depth, S); // 再深的崖，鏡頭那一側一樣塞到架子的高度（決定 25：頂端接近地板的量體）
      heights[i] = -(D * smooth(flat, flat + 0.45, d) + (S - D) * smooth(flat + LEDGE, flat + LEDGE + 2, d)) + (n - 0.5) * 0.9 - smooth(flat + 12, flat + 24, d) * 3;
      continue;
    }
    const dir = R.dir ? R.dir(x, y) : null; // 逐段的方向（"up"／"down"；之後照地圖外觀規格逐房覆寫用）：蓋過「鏡頭那一側往下、其他往上」
    const up = dir === "up" ? 1 : dir === "down" ? 0 : rise[i];
    const isLow = R.low ? R.low(x, y, !up) : false;
    if (isLow) { low[i] = 1; surf[i] = SURF.POOL; heights[i] = -R.pool * smooth(flat, flat + 0.45, d); continue; }
    if (up) {
      surf[i] = SURF.UP;
      heights[i] = upHeight(R, flat, d, n, n2);
    } else {
      surf[i] = SURF.SHELF;
      heights[i] = -(R.drop * smooth(flat, flat + 0.45, d) + (R.shelf - R.drop) * smooth(flat + 0.6, flat + 2.6, d)) + (n - 0.5) * 0.9 - smooth(flat + 12, flat + 24, d) * 3;
    }
  }
  if (field && R.drown) drownIslands(m, R, heights, low, surf); // relief.drown（靛痕庭）：熔溝、冰湖裡的小岩塊、浮冰是故意的，不沉
  for (const s of relief.stamps ?? []) stamp(heights, mat, low, m, flat, s);
  if (field && R.ragged) raggedPoolEdge(m, R, flat, seed, heights, low, surf, mat);
  // 壓在視線下面、切成一階一階（只有高出地板的部分；架子上的石塊頂端本來就在地板以下）
  for (let i = 0; i < N; i++) {
    let h = heights[i];
    if (h <= 0 || dist[i] <= flat) continue;
    h = Math.round(h / R.step) * R.step;
    if (h > cap[i]) h = Math.floor(cap[i] / R.step) * R.step;
    h = Math.max(0.4, h);
    heights[i] = h;
  }
  return { heights, low, mat, surf };
}

/** 往上的高度（#60）：過了平的那一圈 0.45 單位內一道崖面（lip），再往裡慢慢爬高（climb），遠處再高一點。 */
function upHeight(R, flat, d, n, n2) {
  return R.lip * smooth(flat, flat + 0.45, d) * (0.95 + n * 0.3) + R.climb * smooth(flat + 1.5, flat + 7, d) * (0.6 + n2 * 0.8) + smooth(flat + 4, flat + 14, d) * 1.6;
}

/** 實際牆面最遠算到離可走格中心幾單位（再遠就出了往上的牆管的範圍 WALL_REACH，surface_field.js）；平滑的半徑（格）。 */
const WALL_START_MAX = 3.5, WALL_BLUR = 2;

/**
 * 每個「往上的牆」頂點的牆從哪裡開始升高（離最近可走格中心的距離，單位）：可走格的邊（中心外半格）＋補充包量到的實際牆面在邊外多遠（sampledFaceAnchor → p），
 * 至少是平的那一圈 flat（共用規則與視線要它；補充包的牆面比它近的照它開始）、最多 WALL_START_MAX；跟附近的往上的牆平均一下（相鄰兩段量到的牆面差很多時不會一格一格的缺口）。
 * 不是往上的牆＝0（照 flat）。牆面只往外移，所以永遠不會蓋到可走格。
 */
function wallStarts(m, flat) {
  const { cols, rows, cell, field, walk } = m, { far, farP } = field, N = cols * rows;
  const raw = new Float32Array(N), out = new Float32Array(N);
  for (let i = 0; i < N; i++) if (!walk[i] && far[i] - 1 === CLS.upward_wall) raw[i] = Math.min(WALL_START_MAX, Math.max(flat, cell / 2 + faceOffsetOf(farP[i])));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (!raw[i]) continue;
    let sum = 0, n = 0;
    for (let dr = -WALL_BLUR; dr <= WALL_BLUR; dr++) for (let dc = -WALL_BLUR; dc <= WALL_BLUR; dc++) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
      const v = raw[rr * cols + cc];
      if (v) { sum += v; n++; }
    }
    out[i] = sum / n;
  }
  return out;
}

/**
 * relief.ragged（{ reach（單位）, far（離地板多遠以外才改）}）：離地板遠的地方，比水面（熔溝）高的地形（岩脊、架子、架子上的岩塊）跟水面的交界是兩段邊的分類換手的線，
 * 常常是一條長的直線（熔脊 0053 右邊架子的底；審查修正 R9 #9）。交界外 reach 單位內的水面照雜訊長出參差的岩塊（高度照旁邊的、越遠越接近水面；大石的材質也跟著），直線就斷掉。
 * 在壓大石（stamps）之後做：架子上的岩塊也是照那條線切的。
 */
function raggedPoolEdge(m, R, flat, seed, heights, low, surf, mat) {
  const { cols, rows, cell, dist, walk } = m, { reach: reachU = 2.5, far = 3.5 } = R.ragged, reach = Math.round(reachU / cell);
  const h0 = heights.slice(), low0 = low.slice(), surf0 = surf.slice(), mat0 = mat.slice(), above = 0.6 - R.pool;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (!low0[i] || dist[i] <= flat + far) continue;
    let best = Infinity, hn = 0, sn = 0, mn = 0;
    for (let dr = -reach; dr <= reach; dr++) for (let dc = -reach; dc <= reach; dc++) {
      const rr = r + dr, cc = c + dc, j = rr * cols + cc, dd = Math.hypot(dr, dc);
      if (rr < 0 || cc < 0 || rr >= rows || cc >= cols || dd > reach || dd >= best) continue;
      if (low0[j] || walk[j] || h0[j] <= above) continue;
      best = dd; hn = h0[j]; sn = surf0[j]; mn = mat0[j];
    }
    if (best === Infinity) continue;
    const k = best / reach, n = fbm(c * 0.5, r * 0.5, seed + 71, 2);
    if (n < 0.36 + 0.5 * k) continue;
    low[i] = 0; surf[i] = sn; mat[i] = mn; heights[i] = hn - (hn + R.pool) * 0.55 * k;
  }
}

/** relief.drown：四周全是水面（low）的一小塊高起來的地形（頂點數 < ISLAND_MAX）沉進水裡：相鄰幾段邊的分類不同時（往上的牆夾在沒支撐的邊中間）會長出浮在墨池裡的石板（審查修正 R9 #13）。 */
const ISLAND_MAX = 80;
function drownIslands(m, R, heights, low, surf) {
  const { cols, rows, walk } = m, seen = new Uint8Array(cols * rows);
  const raised = (j) => heights[j] > 0.05 && !walk[j] && !low[j];
  for (let s = 0; s < seen.length; s++) {
    if (seen[s] || !raised(s)) continue;
    const comp = [s];
    let wet = true;
    seen[s] = 1;
    for (let q = 0; q < comp.length; q++) {
      const i = comp[q], c = i % cols, r = (i / cols) | 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dc, rr = r + dr, j = rr * cols + cc;
        if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
        if (raised(j)) { if (!seen[j]) { seen[j] = 1; comp.push(j); } } else if (!low[j]) wet = false;
      }
    }
    if (!wet || comp.length >= ISLAND_MAX) continue;
    for (const i of comp) { low[i] = 1; surf[i] = SURF.POOL; heights[i] = -R.pool; }
  }
}

/** 低一層的地面離平的那一圈多遠（單位）升回地板以上、升到多高。 */
const FAR_WALL = 12, FAR_H = 2.4;
/** 鏡頭那一側往下的崖：第一道崖面照補充包量到的落差，再往外這麼遠開始往下到架子（同 #60 的形狀：落差＝relief.drop 時一模一樣）。 */
const LEDGE = 0.6;
/** 畫出來的落差的範圍（單位）：太淺看不出是崖、太深的（暮穗林量到 13、17）沒進霧裡就好。 */
const DEPTH_MIN = 0.8, DEPTH_MAX = 9;
/** 低障礙、同高不可走只管靠近邊的這一圈（單位，從邊外面那一格算；平的那一圈 1.5 之外大約再 1.4 單位）。 */
const BAND_W = 2.4;

/**
 * 逐邊分類 → 這個頂點的樣子（issue #63，SURFACE_RULES.md 的表＋使用者的決定 32）：{ surf, depth?, h? }；沒判定、沒資料＝null（照 #60 的規則）。
 *   往上的牆＝UP；往下的崖＝鏡頭那一側 SHELF、其他 FLOOR_LOW（深度＝量到的落差）；沒支撐的邊＝主題的 open（"pool" 水面／"fog" 往下＋霧）；
 *   低障礙＝RIM（一階）、同高不可走＝FLAT，只在靠近邊的那一圈，再往外照最近的「決定遠處」的邊。
 */
function classLook(field, i, notCamera, R) {
  const { far, farP, farD, band, bandP, bandD } = field;
  const lowBand = band[i] - 1 === CLS.low_obstacle, reach = !lowBand && R.flat === "pool" ? (R.flatReach ?? BAND_W) : BAND_W; // 主題的 flat: "pool" 可以把冰面鋪遠一點（flatReach）
  if (band[i] && bandD[i] <= reach && bandD[i] <= farD[i]) { // 低障礙／同高不可走比任何「決定遠處」的邊都近才算
    if (lowBand) return { surf: SURF.RIM, h: Math.min(1.6, Math.max(R.step, Math.round(obstacleHeightOf(bandP[i]) / R.step) * R.step)) };
    return R.flat === "pool" ? { surf: SURF.POOL } : { surf: SURF.FLAT }; // 主題的 flat: "pool"＝同高不可走畫成淺淺的一片水面／冰面（霜燧峰的冰湖，issue #42）
  }
  const cls = far[i] - 1;
  if (cls === CLS.upward_wall) return { surf: SURF.UP };
  if (cls === CLS.downward_cliff) {
    const depth = Math.min(DEPTH_MAX, Math.max(DEPTH_MIN, dropOf(farP[i])));
    return notCamera ? { surf: SURF.FLOOR_LOW, depth } : { surf: SURF.SHELF, depth };
  }
  if (cls === CLS.unsupported_edge) return R.open === "pool" ? { surf: SURF.POOL } : { surf: SURF.FOG, depth: R.drop };
  return null;
}

/** 一塊大石壓進地形：佔地（中心 x, y、長寬 w×d、朝向 a）裡照「超橢圓＋粗塊的雜訊」分三階升高到 top（絕對高度）或 所在地形＋h。 */
function stamp(heights, mat, low, m, flat, s) {
  const { cols, rows, cell, x0, y0, dist } = m;
  const ca = Math.cos(s.a ?? 0), sa = Math.sin(s.a ?? 0), hw = s.w / 2, hd = s.d / 2;
  const ext = Math.hypot(hw, hd) + cell;
  const cc = Math.round((s.x - x0) / cell), cr = Math.round((s.y - y0) / cell);
  if (cc < 0 || cr < 0 || cc >= cols || cr >= rows) return;
  const base = heights[cr * cols + cc];
  const top = s.top ?? base + (s.h ?? 2);
  if (top <= base + 0.2) return;
  const seed = Math.round(s.x * 7 + s.y * 13);
  for (let r = Math.max(0, Math.floor((s.y - ext - y0) / cell)); r <= Math.min(rows - 1, Math.ceil((s.y + ext - y0) / cell)); r++) {
    for (let c = Math.max(0, Math.floor((s.x - ext - x0) / cell)); c <= Math.min(cols - 1, Math.ceil((s.x + ext - x0) / cell)); c++) {
      const i = r * cols + c;
      if (dist[i] <= flat + 0.3 || low[i]) continue; // 地板與它外面那一圈永遠是平的；墨池裡不壓
      const dx = x0 + c * cell - s.x, dy = y0 + r * cell - s.y;
      const u = (dx * ca + dy * sa) / hw, v = (-dx * sa + dy * ca) / hd;
      const k0 = Math.cbrt(Math.abs(u) ** 3 + Math.abs(v) ** 3) + (hash2(c >> 1, r >> 1, seed) - 0.5) * 0.3; // 粗塊的邊
      if (k0 >= 1) continue;
      const k = k0 < 0.5 ? 1 : k0 < 0.78 ? 0.7 : 0.38; // 三階：頂、肩、腳
      let h = base + (top - base) * k;
      if (!m.rise[i]) h = Math.min(h, -0.12); // 鏡頭那一側：頂端一定在地板以下（決定 25：不擋地板與角色）
      if (h > heights[i]) { heights[i] = h; mat[i] = 1; }
    }
  }
}
