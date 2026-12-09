// HD-2D 景物立牌的「照規格包的擺放資料放」（#39 起；各區的場景主題共用）。純資料，node 裡可以跑。
// 呼叫者：各區場景主題的 plant（src/render/zone_packs/zone_<區>_scene.js）：先放規格包的物件，再用 scenery_fill.js 補滿（補滿時用這裡回傳的 avoid 避開已經放了東西的地方）。
// 擺放資料：src/content/scene_placements/<區>.js（tools/hd2d/scene_placements.mjs 產生：種類、佔地中心、長寬、朝向、頂端／底部多高）。
// 規則（docs/hd2d/D1_ZONE_RECIPE.md）：
//   - 每個物件的「畫法」由主題的 look(物件) 決定（不畫＝null）；1 單位＝16 像素不縮放，所以格的大小照佔地與高度算、再對齊到 8 像素的級距（同樣大小的共用一格，貼圖集的格數有上限）；
//   - 佔地在畫面上的寬＝格寬；格高＝高度＋佔地前後深度 × top（微俯視看到的頂面）；長的物件（牆、柵欄、一排石頭）沿長邊切成幾塊，每塊一個立牌；
//   - 腳底在佔地的南緣（前面），所以站在它北邊的角色排在後面（地面深度，depth_rule.js）；後仰半個俯角（決定 17，跟樹同一套：淡出、影子、後製都照這一份）；
//   - 鏡頭那一側往下掉的斷崖：整個立牌都在地面高度 −0.4 以下才放（決定 18：靠鏡頭那一側不放高的東西）；佔地中心落在可走的地板上的不放（角色會穿過去）。

import { hash2 } from "../pixel.js";
import { SCENERY_LEAN, PIT_SHADE } from "./scenery_fill.js";

/** 格的像素對齊：96 以下每 8 像素一級，以上每 16 像素一級。 */
export const snapPx = (px) => (px <= 96 ? Math.max(8, Math.round(px / 8) * 8) : Math.round(px / 16) * 16);

/** 佔地（中心、長寬 w×d、朝向 a）在世界 x、y 方向的全長。 */
export function extents(w, d, a) {
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return { ex: w * c + d * s, ey: w * s + d * c };
}

/** (x, y) 是不是在可走的地板上（最近的地形頂點是可走格的中心）。 */
export function onFloor(ter, x, y) {
  const c = Math.round((x - ter.x0) / ter.cell), r = Math.round((y - ter.y0) / ter.cell);
  return c >= 0 && r >= 0 && c < ter.cols && r < ter.rows && ter.walk[r * ter.cols + c] === 1;
}

/** 佔地沿長邊切成幾塊（每塊不超過 maxPiece 單位長）：回傳每一塊的 { x, y, w, d, a }。 */
export function pieces(o, maxPiece) {
  const long = Math.max(o.w, o.d), k = Math.max(1, Math.ceil(long / maxPiece - 0.15));
  if (k === 1) return [{ x: o.x, y: o.y, w: o.w, d: o.d, a: o.a }];
  const along = o.w >= o.d ? [Math.cos(o.a), Math.sin(o.a)] : [-Math.sin(o.a), Math.cos(o.a)];
  const len = long / k;
  return Array.from({ length: k }, (_, i) => {
    const t = (i + 0.5) * len - long / 2;
    return o.w >= o.d ? { x: o.x + along[0] * t, y: o.y + along[1] * t, w: len, d: o.d, a: o.a } : { x: o.x + along[0] * t, y: o.y + along[1] * t, w: o.w, d: len, a: o.a };
  });
}

/**
 * ctx＝場景主題的 plant 拿到的 { terrain, atlas, trees, frames, px }；objects＝這間房的擺放資料；
 * look(o)＝這個物件怎麼畫（null＝不畫）：{
 *   kind（立牌的種類，例 "rock"）, key（格的鍵的開頭）, paint(wPx, hPx, variant)（畫一格 → { buf, ax, ay }）, variants（幾種變體，預設 3）,
 *   maxPiece（長邊超過幾單位就切塊，預設 6）, minW／maxW（格寬的範圍，單位）, minH／maxH（高度的範圍，單位）, top（頂面佔前後深度的幾成，預設 0.55）,
 *   fixed（{ key, paint }：不照佔地算大小、直接用這一格——樹這種畫法固定的）, center（腳底在佔地中心而不是南緣）, light（會發光：{ r, color, intensity, lift }）
 * }。
 * 回傳 { avoid(x, y, half), count }：avoid＝補滿的時候要不要避開 (x, y)（落在放了東西的佔地裡，含半個立牌寬）。
 */
export function placeObjects(ctx, objects, look, { idPrefix = "prop" } = {}) {
  const { terrain: ter, atlas, trees, frames, px: PX } = ctx;
  const cos = Math.cos((SCENERY_LEAN * Math.PI) / 180);
  const taken = []; // 放了東西的佔地（補滿時避開）
  let n = 0;
  for (const o of objects) {
    const lk = look(o);
    if (!lk) continue;
    if (onFloor(ter, o.x, o.y)) continue; // 佔地中心在可走的地板上（規格的碰撞器沒挖掉導航網格、或本作的可走格比較寬）：角色會穿過它，不放
    taken.push(o);
    for (const p of lk.fixed ? [o] : pieces(o, lk.maxPiece ?? 6)) {
      const { ex, ey } = extents(p.w, p.d, p.a);
      let f, w, h;
      const variant = Math.floor(hash2(Math.round(p.x * 4), Math.round(p.y * 4), 913) * (lk.variants ?? 3));
      if (lk.fixed) {
        f = atlas.cell(lk.fixed.key, lk.fixed.paint);
      } else {
        const wu = Math.min(lk.maxW ?? 10, Math.max(lk.minW ?? 0.5, ex));
        const hu = Math.min(lk.maxH ?? 10, Math.max(lk.minH ?? 0.5, o.h)) + Math.min(ey, lk.maxW ?? 10) * (lk.top ?? 0.55);
        w = snapPx(wu * PX); h = snapPx(hu * PX);
        const key = `${lk.key}|${w}x${h}|${variant}`;
        f = atlas.cell(key, () => lk.paint(w, h, variant));
      }
      frames.set(f.key, { w: f.w, h: f.h, ax: f.ax, ay: f.ay });
      const foot = lk.center || lk.fixed ? { x: p.x, y: p.y } : { x: p.x, y: p.y + ey / 2 * 0.85 };
      if (onFloor(ter, foot.x, foot.y)) continue; // 這一塊的腳底在地板上（長的石堆有一截伸到可走範圍）：這一塊不放
      const footH = ter.heightAt(foot.x, foot.y);
      const k = Math.round((foot.y - ter.y0) / ter.cell) * ter.cols + Math.round((foot.x - ter.x0) / ter.cell);
      const pit = !ter.walk[k] && !ter.rise[k]; // 鏡頭那一側（往下掉的斷崖，含地板外那一圈平地）
      const above = (f.ay / PX) * cos;
      if (pit && footH + above > -0.4) continue; // 決定 18：靠鏡頭那一側不放會冒出地面的東西
      trees.push({
        id: `${idPrefix}:${n++}`, kind: lk.kind, frame: f.key,
        foot, footH,
        size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h },
        flipX: hash2(Math.round(p.x * 4), Math.round(p.y * 4), 917) > 0.5, lean: SCENERY_LEAN, fade: 1, shade: pit ? PIT_SHADE : 1,
        sortY: foot.y,
        ...(lk.light ? { light: lk.light } : {}),
      });
    }
  }
  const avoid = (x, y, half = 0) => taken.some((o) => {
    const ux = Math.cos(o.a), uy = Math.sin(o.a), dx = x - o.x, dy = y - o.y, m = half * 0.6 + 0.5;
    return Math.abs(dx * ux + dy * uy) <= o.w / 2 + m && Math.abs(-dx * uy + dy * ux) <= o.d / 2 + m;
  });
  return { avoid, count: n };
}
