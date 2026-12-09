// HD-2D 景物立牌的「照地形密密種一層」（#32 暮穗林種樹的做法，#39 起給每區的場景主題共用）。純資料，node 裡可以跑。
// 呼叫者：各區的場景主題的 plant（src/render/zone_packs/zone_<區>_scene.js），例：暮穗林只用這個種樹；靛痕庭先放規格包的物件（placed.js）再用這個補滿。
// 擺法（issue #32、#52；docs/hd2d/S4_DUSKHUSK_TERRAIN.md、F2_TERRAIN_FIXES.md）：每 1.5 單位一個候選位置再抖動，雜湊決定種不種、哪一種、翻不翻（同一間房同一個種子結果一樣）——
//   升高的土坡：離可走格至少「半個立牌寬＋半格」（左右才不會蓋到地板的邊），靠近地板密、深處疏，不種在土坡跟斷崖的交界；
//   被可走範圍包在中間的土丘（terrain.enclosed）：只種窄的（半寬 ≤ narrowHalf）、間距放寬；
//   鏡頭那一側往下掉的斷崖底：整個立牌（含後仰）都在地面高度 −0.4 以下，暗一點（決定 18：靠鏡頭那一側不放高的東西）；
//   逐邊分類的「低一層的地面」（issue #63，terrain.surf＝FLOOR_LOW：往下的崖、非鏡頭那一側）：同土坡的密度，樹從低處長上來。

import { hash2 } from "../pixel.js";
import { PITCH } from "./camera.js";
import { SURF } from "./surface_field.js";

/** 高的景物立牌後仰的角度：俯角的一半（docs/HD2D.md 決定 17）。後製（three_post.js）照這個角度從深度還原樹上的點。 */
export const SCENERY_LEAN = PITCH / 2;
/** 斷崖下的景物比較暗（遠、在陰影裡）。 */
export const PIT_SHADE = 0.62;
/** 中間的土丘用的立牌：半寬（世界單位）不超過這個；離地板至少「半寬 × MID_TRUNK＋半格」。 */
const NARROW_HALF = 2.3, MID_TRUNK = 0.6;

/** 架子上的立牌（issue #60）比土坡暗一點點（在地板下面、陰影裡），但不像斷崖底那麼暗。 */
export const SHELF_SHADE = 0.8;
/** 低一層的森林地面（issue #63：往下的崖、非鏡頭那一側）上的樹：根在地板下面、樹冠高過地板，暗一點點。 */
export const LOW_SHADE = 0.86;

/** 平面上 (x, y) 在不在鏡頭那一側的下沉處（不是可走格、不在平的那一圈、不是升高那一側）。 */
function sunken(ter, x, y) {
  const c = Math.round((x - ter.x0) / ter.cell), r = Math.round((y - ter.y0) / ter.cell);
  if (c < 0 || r < 0 || c >= ter.cols || r >= ter.rows) return true;
  const k = r * ter.cols + c;
  return !ter.walk[k] && !ter.rise[k] && ter.dist[k] > 1.6 && ter.heights[k] < -0.3;
}

/**
 * 架子上這個位置種哪一種（issue #60）：頂端高度（腳底＋後仰後的高度）在 −0.9～−0.08 之間的候選裡，挑最接近 −0.35 的（同樣接近的照雜湊）；
 * 頂端的中間與左右兩角往北推了後仰那一段，平面上都要落在下沉處（不蓋到地板）。都不合＝null。
 */
function shelfPick(ter, variants, x, y, PX, cos, h) {
  const sin = Math.sqrt(1 - cos * cos), footH = ter.heightAt(x, y);
  let best = null, bestScore = 1e9;
  for (const v of variants) {
    const up = v.f.ay / PX, top = footH + up * cos;
    if (top > -0.08 || top < -0.9) continue;
    const ty = y - up * sin, half = (v.f.w / PX) * 0.45;
    if (!sunken(ter, x, ty) || !sunken(ter, x - half, ty + 0.4) || !sunken(ter, x + half, ty + 0.4)) continue;
    const score = Math.abs(top + 0.35) + ((v.f.key.length * 7 + h * 13) % 1) * 0.15;
    if (score < bestScore) { bestScore = score; best = v; }
  }
  return best;
}

/** (x, y) 半徑 r 以內有沒有可走格的中心。 */
export function nearWalk(ter, x, y, r) {
  const { cell, x0, y0, cols, rows, walk } = ter, k = Math.ceil(r / cell) + 1;
  const c0 = Math.round((x - x0) / cell), r0 = Math.round((y - y0) / cell);
  for (let rr = Math.max(0, r0 - k); rr <= Math.min(rows - 1, r0 + k); rr++) for (let cc = Math.max(0, c0 - k); cc <= Math.min(cols - 1, c0 + k); cc++) {
    if (walk[rr * cols + cc] && Math.hypot(x0 + cc * cell - x, y0 + rr * cell - y) < r) return true;
  }
  return false;
}

/**
 * ctx＝場景主題的 plant 拿到的 { terrain, seed, atlas, trees, frames, px }；
 * cells＝可以種的立牌 [{ key, paint（() → { buf, ax, ay }）, kind }]（照順序畫進貼圖集；種的時候用雜湊挑一個）；
 * avoid(x, y)＝這個候選位置不要種（例：規格包的物件已經放在那裡）；pit＝斷崖底下要不要種（預設要）；
 * shelf＝鏡頭那一側照「架子」種（issue #60，暮穗林・戰鬥 7 的樣子；地形要是 relief 的架子）：每個候選位置挑頂端最接近地板（−0.9～−0.08）的那一種、密密種，
 *   頂端（含後仰往北的那一段、左右兩角）在平面上一定落在鏡頭那一側的下沉處——從上面看像一片接到地板邊的樹冠，又不蓋到地板；
 * idPrefix＝立牌的 id 開頭（預設 "tree"；暮穗林的快照靠它）。種的立牌推進 ctx.trees，用到的格記進 ctx.frames。
 */
export function fillScenery(ctx, cells, { avoid = null, pit = true, shelf = false, idPrefix = "tree", start = 0 } = {}) {
  const { terrain: ter, seed, atlas, trees, frames, px: PX } = ctx;
  const variants = [];
  for (const c of cells) {
    const f = atlas.cell(c.key, c.paint);
    variants.push({ f, kind: c.kind ?? "tree" });
    frames.set(f.key, { w: f.w, h: f.h, ax: f.ax, ay: f.ay });
  }
  const narrow = variants.filter((v) => v.f.w / PX / 2 <= NARROW_HALF); // 中間的小土丘只種窄的
  const cos = Math.cos((SCENERY_LEAN * Math.PI) / 180);
  const { cell, x0, y0, cols, rows } = ter;
  const lo = { x: x0 + 3, y: y0 + 3 }, hi = { x: x0 + (cols - 1) * cell - 3, y: y0 + (rows - 1) * cell - 3 };
  const STEP = 1.5; // 每 1.5 單位一個候選位置（再抖動）
  let n = start;
  for (let gy = lo.y, j = 0; gy <= hi.y; gy += STEP, j++) for (let gx = lo.x, i = 0; gx <= hi.x; gx += STEP, i++) {
    const x = gx + (hash2(i, j, seed + 2) - 0.5) * STEP * 0.8, y = gy + (hash2(i, j, seed + 3) - 0.5) * STEP * 0.8;
    const c = Math.round((x - x0) / cell), r = Math.round((y - y0) / cell), k = r * cols + c;
    const d = ter.dist[k];
    const mid = ter.enclosed[k] === 1; // 被可走範圍包在中間的土丘（issue #52）
    const pool = mid ? narrow : variants;
    if (!pool.length) continue;
    const pitShelf = shelf && !mid && !ter.rise[k];
    const pick = pitShelf ? shelfPick(ter, variants, x, y, PX, cos, hash2(i, j, seed + 9)) : pool[Math.floor(hash2(i, j, seed + 9) * pool.length)];
    if (!pick) continue;
    const { f, kind } = pick;
    const w = f.w / PX, h = f.h / PX, half = w * Math.max(f.ax / f.w, 1 - f.ax / f.w);
    const above = (f.ay / PX) * cos; // 腳底以上的高度（後仰之後）
    let shade = 1;
    if (ter.surf?.[k] === SURF.FLOOR_LOW) {
      // 低一層的地面（issue #63，往下的崖、非鏡頭那一側）：樹從低處長上來、樹冠高過地板（決定 24 的森林）；離崖面一點、靠近地板密、深處疏
      if (d < Math.max(half + 0.5, 2.6) || hash2(i, j, seed + 5) > (d < half + 4 ? 0.62 : 0.42)) continue;
      if (nearWalk(ter, x, y, Math.max(half + 0.5, 2.6))) continue;
      shade = LOW_SHADE;
    } else if (mid) {
      // 中間的土丘：離地板夠遠就種（可以伸出土丘一點；蓋到角色時照 #46 淡出）
      const reach = half * MID_TRUNK + 0.5;
      if (d < reach || hash2(i, j, seed + 5) > 0.8) continue;
      if (ter.heightAt(x, y) < 0.3) continue;
      if (nearWalk(ter, x, y, reach)) continue;
    } else if (ter.rise[k]) {
      // 土坡：靠近地板密、深處疏
      if (d < half + 0.5 || hash2(i, j, seed + 5) > (d < half + 4 ? 0.62 : 0.42)) continue;
      if (ter.heightAt(x, y) < 0.3) continue; // 土坡跟斷崖的交界：不種
      if (nearWalk(ter, x, y, half + 0.5)) continue; // 近似距離不夠準：最後用真的距離再確認一次
    } else if (pitShelf) {
      // 架子（issue #60）：shelfPick 已經挑好頂端接近地板、又不蓋到地板的那一種；密密種
      if (hash2(i, j, seed + 41) > 0.9) continue;
      shade = SHELF_SHADE;
    } else {
      // 斷崖底下：整個立牌（含後仰）都要在地面高度以下
      if (!pit || ter.dist[k] < 2 || hash2(i, j, seed + 41) > 0.5) continue;
      if (ter.heightAt(x, y) + above > -0.4) continue;
      shade = PIT_SHADE;
    }
    if (avoid?.(x, y, half)) continue;
    const footH = ter.heightAt(x, y);
    trees.push({
      id: `${idPrefix}:${n++}`, kind, frame: f.key,
      foot: { x, y }, footH,
      size: { w, h }, anchor: { x: f.ax / f.w, y: f.ay / f.h },
      flipX: hash2(i, j, seed + 17) > 0.5, lean: SCENERY_LEAN, fade: 1, shade,
      sortY: y,
    });
  }
  return n;
}
