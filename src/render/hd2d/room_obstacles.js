// HD-2D 房間自己的障礙物（issue #59）：模擬的碰撞障礙 room.circleObstacles／rectObstacles（地板小洞補的樹與石頭、手做房間的樹、岩石、遺跡柱、斷枝、區域主題的道具）
// 在新畫面變成景物立牌——不畫就是「被看不見的東西擋住」。畫法跟舊畫面同一份（draw_world.js 的 drawProp＋ground_plan.js 給小障礙的樹冠）：
//   區域主題有 theme.props[種類] 就用它，沒有就用 sprites/props.js 的樹幹、岩石、遺跡柱、斷枝；樹（tree、bigTree）＝樹幹＋樹冠拼成一張（1.10 的樹冠另外畫在最上層）。
//   圓形障礙的腳底在障礙的中心（模擬的碰撞圓，不會落在可走格上；前後順序照它），圖往下挪到舊畫面 blit 的位置（樹幹在中心往南 3 像素、岩石往南 0.6 個半徑）；矩形在底邊中點。
// 營火、火盆（起點房）不在這裡：底座是 room_objects.js 每幀的立牌、火焰是 room_fx.js 的 pixelfx（view.js 接在特效層），同商人房的營火。
// 區域主題已經在那裡放了東西（例：樞光庭的小洞與刻度柱 landmarkCards、寂鐘原蓋住小洞的骨刺、靛痕庭照擺放資料放的岩石）就不重複放：
//   圓形障礙＝有景物立牌的腳底落在圓裡（半徑＋0.25），矩形＝腳底落在矩形裡（外擴 0.5）。
// 呼叫者：scenery.js（buildScenery：區域主題種完之後）。純資料、node 裡可以跑。筆記 docs/hd2d/F8_ROOM_OBSTACLES.md。

import { PixelBuffer } from "../pixel.js";
import { ZONE_THEMES } from "../zone_packs/index.js";
import { paintTrunk, paintCanopy, paintRock, paintPillar, paintBrokenBough, INK_LEAF } from "../sprites/props.js";
import { SCENERY_LEAN, PIT_SHADE } from "./scenery_fill.js";

/** 營火、火盆：每幀的房間物件（room_objects.js），不是景物。 */
export const FIRE_OBSTACLES = new Set(["campfire", "brazier"]);

/** 舊畫面的場景物件清單（renderer.js setWorld 的 props）：同一份欄位與變體。 */
export function obstacleProps(room) {
  return [
    ...(room.circleObstacles ?? []).map((c) => ({ kind: c.type, x: c.x, y: c.y, r: c.r, variant: c.variant ?? Math.round(c.x * 7 + c.y * 3), raw: c.variant, circle: true })),
    ...(room.rectObstacles ?? []).map((r) => ({ kind: r.type, x: r.x, y: r.y, w: r.w, h: r.h, variant: Math.round(r.x * 5 + r.y * 11), circle: false })),
  ];
}

/** 幾張像素圖疊成一張（後面的蓋前面的）：layers＝[{ buf, ax, ay, dx, dy }]（dx、dy＝錨點離共同腳底幾像素）。回傳 { buf, ax, ay }。 */
function stack(layers) {
  let x0 = 0, y0 = 0, x1 = 1, y1 = 1;
  for (const l of layers) { x0 = Math.min(x0, l.dx - l.ax); y0 = Math.min(y0, l.dy - l.ay); x1 = Math.max(x1, l.dx - l.ax + l.buf.w); y1 = Math.max(y1, l.dy - l.ay + l.buf.h); }
  const b = new PixelBuffer(x1 - x0, y1 - y0);
  for (const l of layers) {
    const ox = l.dx - l.ax - x0, oy = l.dy - l.ay - y0;
    for (let y = 0; y < l.buf.h; y++) for (let x = 0; x < l.buf.w; x++) { const v = l.buf.data[y * l.buf.w + x]; if (v) b.data[(y + oy) * b.w + x + ox] = v; }
  }
  return { buf: b, ax: -x0, ay: -y0 };
}

/** 小障礙的樹冠（同 ground_plan.js 的 canopies＋draw_world.js drawCanopies 的畫法）：{ size, variant, lift（樹冠中心在障礙中心以北幾單位） }。p.raw＝障礙物自己的變體。 */
function canopyOf(p) {
  if (p.kind === "tree") return { size: 20 + p.r * 12, variant: (p.raw ?? 1) * 37 + 11, lift: 1.5 };
  if (p.kind === "bigTree") return { size: 32 + p.r * 12, variant: Math.round(p.x * 13 + p.y), lift: 2 };
  return null;
}

/**
 * 一個障礙物的像素圖與腳底：回傳 { key, paint, foot: { x, y }, drop（圖的錨點在腳底往南幾像素：舊畫面 blit 的位置） } 或 null（舊畫面也不畫的種類）。
 * p＝obstacleProps 的一筆；theme＝房間的地面主題；PX＝1 單位幾像素。
 */
export function obstacleLook(p, theme, PX) {
  const zt = ZONE_THEMES[theme], themeProp = zt?.props?.[p.kind];
  const size = p.r ?? p.w;
  let body = null, key = null, drop = 0, foot = p.circle ? { x: p.x, y: p.y } : null;
  if (themeProp) { // 同 drawProp：圓形＝中心往南 3 像素，矩形＝底邊中點
    key = `obstacle|${theme}|${p.kind}|${size}|${p.h ?? ""}|${p.variant}`;
    body = () => themeProp(p);
    if (p.circle) drop = 3; else foot = { x: p.x + p.w / 2, y: p.y + p.h };
  } else if (p.kind === "tree" || p.kind === "bigTree") {
    key = `obstacle|trunk|${p.r}|${p.variant}`; body = () => paintTrunk(p.r, p.variant); drop = 3;
  } else if (p.kind === "rock") {
    key = `obstacle|rock|${p.r}|${p.variant}`; body = () => paintRock(p.r, p.variant); drop = p.r * PX * 0.6;
  } else if (p.kind === "brokenBough") {
    key = `obstacle|bough|${p.r}|${p.variant}`; body = () => paintBrokenBough(p.r, p.variant); drop = 4;
  } else if ((p.kind === "ruinPillar" || p.kind === "ruinWall") && !p.circle) { // 舊畫面左上角在 (x − 3 像素, 底邊 − ay)：腳底＝(x + (ax − 3) 像素, 底邊)
    const s = paintPillar(p.w, p.h, p.variant);
    key = `obstacle|pillar|${p.w}|${p.h}|${p.variant}`; body = () => s; foot = { x: p.x + (s.ax - 3) / PX, y: p.y + p.h };
  } else return null;
  const can = canopyOf(p);
  if (!can) return { key, paint: body, foot, drop };
  const leaf = theme === "ink" ? INK_LEAF : zt?.canopy;
  const paintCan = () => (zt?.paintCanopy ? zt.paintCanopy(can.size, can.variant) : paintCanopy(can.size, can.variant, leaf));
  return {
    key: `${key}|canopy|${Math.round(can.size)}|${can.variant}|${leaf || zt?.paintCanopy ? theme : ""}`,
    paint: () => { // 樹冠中心在障礙中心以北 lift 單位（同 ground_plan.js），樹幹的錨點在腳底
      const b = body(), c = paintCan();
      return stack([{ ...b, dx: 0, dy: 0 }, { ...c, dx: 0, dy: Math.round((p.y - can.lift - foot.y) * PX - drop) }]);
    },
    foot, drop,
  };
}

/** 已經有景物立牌站在這個障礙物上（區域主題放的）。 */
function covered(p, trees) {
  if (p.circle) return trees.some((b) => Math.hypot(b.foot.x - p.x, b.foot.y - p.y) <= p.r + 0.25);
  return trees.some((b) => b.foot.x >= p.x - 0.5 && b.foot.x <= p.x + p.w + 0.5 && b.foot.y >= p.y - 0.5 && b.foot.y <= p.y + p.h + 0.5);
}

/**
 * 把這間房的障礙物種進景物（ctx＝scenery.js 給區域主題 plant 的那一份：{ room, terrain, atlas, trees, frames, px }）。
 * 立牌的欄位同其他景物（id＝"obstacle:序號"、kind＝障礙物的種類）。回傳放了幾個。
 */
export function plantObstacles(ctx) {
  const { room, terrain: ter, atlas, trees, frames, px: PX } = ctx;
  const theme = room.theme ?? "forest", already = trees.slice();
  let n = 0;
  for (const p of obstacleProps(room)) {
    if (FIRE_OBSTACLES.has(p.kind) || covered(p, already)) continue;
    const look = obstacleLook(p, theme, PX);
    if (!look) continue;
    const f = atlas.cell(look.key, look.paint);
    frames.set(f.key, { w: f.w, h: f.h, ax: f.ax, ay: f.ay });
    const c = Math.round((look.foot.x - ter.x0) / ter.cell), r = Math.round((look.foot.y - ter.y0) / ter.cell), k = r * ter.cols + c;
    const pit = k >= 0 && k < ter.walk.length && !ter.walk[k] && !ter.rise[k];
    trees.push({
      id: `obstacle:${n++}`, kind: p.kind, frame: f.key, foot: look.foot, footH: ter.heightAt(look.foot.x, look.foot.y),
      size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: (f.ay - look.drop) / f.h },
      flipX: false, lean: SCENERY_LEAN, fade: 1, shade: pit ? PIT_SHADE : 1, sortY: look.foot.y,
    });
  }
  return n;
}
