// HD-2D 房間自己的障礙物（issue #59）：模擬的碰撞障礙 room.circleObstacles／rectObstacles 在新畫面變成景物立牌（不畫就是「被看不見的東西擋住」）。
// 畫法、腳底、樹冠跟舊畫面同一份（draw_world.js drawProp、ground_plan.js obstacleProps／obstacleCanopy、canopy_look.js）；營火、火盆不在這裡（room_objects.js）；區域主題已經放了東西的不重複放。
// 呼叫者：scenery.js（buildScenery：區域主題種完之後）。純資料、node 裡可以跑。細節與錨點的換算：docs/hd2d/F8_ROOM_OBSTACLES.md。

import { PixelBuffer } from "../pixel.js";
import { ZONE_THEMES } from "../zone_packs/index.js";
import { paintTrunk, paintRock, paintPillar, paintBrokenBough } from "../sprites/props.js";
import { PIT_SHADE, billboard, useCell } from "./scenery_fill.js";
import { vertexAt } from "./relief_kit.js";
import { obstacleProps, obstacleCanopy } from "../ground_plan.js";
import { canopyLook } from "../canopy_look.js";

/** 營火、火盆：每幀的房間物件（room_objects.js），不是景物。 */
export const FIRE_OBSTACLES = new Set(["campfire", "brazier"]);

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
  const can = obstacleCanopy(p.kind, p.r, p.x, p.y, p.raw);
  if (!can) return { key, paint: body, foot, drop };
  const look = canopyLook(theme, can.size, can.variant);
  return {
    key: `${key}|canopy|${Math.round(can.size)}|${can.variant}|${look.tag}`,
    paint: () => { // 樹冠中心在障礙中心以北 lift 單位（同 ground_plan.js），樹幹的錨點在腳底
      const b = body(), c = look.paint();
      return stack([{ ...b, dx: 0, dy: 0 }, { ...c, dx: 0, dy: Math.round((p.y - can.lift - foot.y) * PX - drop) }]);
    },
    foot, drop,
  };
}

/** 已經有景物立牌站在這個障礙物上（區域主題放的；minH＝至少多高才算）。 */
function covered(p, trees, minH = 0) {
  trees = trees.filter((b) => b.size.h >= minH); // 量測的房間：小草、灌木不算（第六輪量測的實例會長在障礙物上；只有草＝看不見的牆）
  if (p.circle) return trees.some((b) => Math.hypot(b.foot.x - p.x, b.foot.y - p.y) <= p.r + 0.25);
  return trees.some((b) => b.foot.x >= p.x - 0.5 && b.foot.x <= p.x + p.w + 0.5 && b.foot.y >= p.y - 0.5 && b.foot.y <= p.y + p.h + 0.5);
}

/**
 * 把這間房的障礙物種進景物（ctx＝scenery.js 給區域主題 plant 的那一份：{ room, terrain, atlas, trees, frames, px }）。
 * 立牌的欄位同其他景物（id＝"obstacle:序號"、kind＝障礙物的種類）。回傳放了幾個。
 */
export function plantObstacles(ctx) {
  const { room, terrain: ter, trees, px: PX } = ctx;
  const theme = room.theme ?? "forest", already = trees.slice();
  let n = 0;
  for (const p of obstacleProps(room)) {
    if (FIRE_OBSTACLES.has(p.kind) || covered(p, already, ter.measured ? 2 : 0)) continue;
    const look = obstacleLook(p, theme, PX);
    if (!look) continue;
    const f = useCell(ctx, look.key, look.paint);
    const k = vertexAt(ter, look.foot.x, look.foot.y);
    const pit = k >= 0 && k < ter.walk.length && !ter.walk[k] && !ter.rise[k];
    trees.push(billboard(f, { id: `obstacle:${n++}`, kind: p.kind, foot: look.foot, footH: ter.heightAt(look.foot.x, look.foot.y), px: PX, shade: pit ? PIT_SHADE : 1, dropPx: look.drop }));
  }
  return n;
}
