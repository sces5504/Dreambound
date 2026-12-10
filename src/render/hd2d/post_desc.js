// HD-2D 的後製參數：場景描述的 post（景深、影子強度、環境光、霧、泛光、暈影、白閃、色差、褪色、衝擊波）。純資料，node 裡可以跑。
// 呼叫者：view.js（每幀，接在 scene_desc.js 的描述後面）；three_post.js 照這些參數畫；tests/hd2d_light_post.test.mjs。
// 「腳底」規則（景深、光、影子共用；著色器 three_post.js 照同一個算法）：每個像素先找它站在哪一點地上——
//   從那個像素在世界裡的位置沿著「鏡頭的上方」往下走，第一次碰到地形的地方。角色的立牌（英雄、敵人、首領）的深度一律是腳底的深度，
//   所以整張立牌找到的都是自己的腳底；地形的像素找到的就是自己。
//   地形與樹寫的是「地面深度」（depth_rule.js，issue #52）：著色器先照它還原出地形上那一點（地形的像素）；
//   找到的腳底不在深度說的那一排＝樹的像素 → 改用視線跟樹的立牌平面（後仰 TREE_LEAN、腳底那一排）的交點，找回樹自己的腳底。景深＝腳底離戰鬥範圍（可走的地板）多遠＋低於地面多深：
//   地板上的東西不管多高、離英雄多遠都不糊；土坡深處的樹、斷崖下面才糊。光與影子也照腳底那一點取，一張立牌整張一樣亮。
// 白閃、色差、褪色、衝擊波：fx_layer.js 的 rc.juice（數字跟 1.10 一樣），畫法照 1.10 的 src/render/post.js FINAL。

import { groundToScreen } from "./camera.js";
import { ambientStyle } from "../light_sources.js";
import { sceneOf } from "./scene_theme.js";

/** 景深的參數（世界單位）：腳底離可走格 near 以內清楚、far 以外最糊；低於地面 pitNear 以內清楚、pitFar 以下最糊。step／steps＝找腳底時沿鏡頭上方一步多遠、最多幾步（首領約 13 單位高）。 */
export const DOF = { near: 3, far: 9, pitNear: 0.5, pitFar: 4, step: 1, steps: 16 };
/** 地形像素的容許誤差（單位）：世界位置離地形表面這麼近就算「地形自己」。 */
export const ON_GROUND = 0.06;
/**
 * 光與泛光的手感常數（要調亮暗、泛光多寡只改這裡；three_post.js 的著色器從這裡拿）。數字全部同 1.10 的 src/render/post.js（issue #51 量過：
 * 不受光的地方也拿去泛光才是太亮的原因，常數本身不用改；docs/hd2d/F1_LIGHTING.md）。
 * - shadowDark：影子裡的環境光剩幾成（1.10 的樹冠陰影是 0.35 的深色疊上去，約剩 0.65）。
 * - bloom：泛光加回去的強度；bloomNear／bloomFar：四分之一、八分之一那兩張各乘多少。
 * - bloomThreshold／bloomKnee：亮度從門檻開始泛光、門檻＋knee 全部泛光；bloomBright：很亮的地方取幾成；bloomEmissive：自發光（特效的光那一半、預警的外框）取幾成。
 */
export const LOOK = Object.freeze({ shadowDark: 0.6, bloom: 0.85, bloomNear: 0.65, bloomFar: 0.8, bloomThreshold: 0.72, bloomKnee: 0.35, bloomBright: 0.45, bloomEmissive: 0.75 });
export const SHADOW_DARK = LOOK.shadowDark;
export const BLOOM = LOOK.bloom;

/** 1.10 的柔性上限：光照圖的值（0.5＝原色）→ 乘在顏色上的倍率；疊很多光也只到 1（＝1.45 倍）。 */
const softLight = (raw) => { const r = Math.min(raw, 1); return (r * 2 * 1.6) / (1 + 1.2 * r); };
/**
 * 合成一個像素（著色器 three_post.js COMPOSITE 照同一個算法；測試用）：受光的顏色 × 光＋自發光。
 * color＝場景畫出來的顏色（立牌、地形、特效的顏色那一半）；light＝那一點的光（環境光×影子＋光照圖）；emissive＝自發光那一張（特效的光那一半、預警的外框）。
 */
export function composePixel(color, light, emissive) {
  return color.map((c, i) => c * softLight(light[i]) + emissive[i]);
}
/** 泛光取哪些亮（著色器 three_post.js BRIGHT 照同一個算法）：c＝合成後的顏色、e＝自發光。真的很亮的地方 × bloomBright＋自發光 × bloomEmissive（同 1.10）。 */
export function bloomSource(c, e) {
  const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  return c.map((v, i) => v * smooth(LOOK.bloomThreshold, LOOK.bloomThreshold + LOOK.bloomKnee, lum) * LOOK.bloomBright + e[i] * LOOK.bloomEmissive);
}

const r4 = (n) => Math.round(n * 1e4) / 1e4;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rgbOf = (css) => (css.match(/\d+(\.\d+)?/g) ?? [0, 0, 0]).slice(0, 3).map((v) => r4(Number(v) / 255));

/**
 * world＝房間；pose＝這一幀畫出來的鏡頭（camera.js）；focus＝景深的焦點（鏡頭跟的英雄）；juice＝畫面回饋（fx_layer.js 的 rc.juice）；
 * quality＝{ dof, shadows }（玩家設定）；darkness＝暗場（0–1）。
 */
export function describePost(world, { pose, focus, juice, quality, darkness = 0 }) {
  const L = sceneOf(world.room.theme).light, lit = (typeof L === "function" ? L(world.room) : L) ?? {}; // 區域場景主題的光與霧（scene_theme.js；沒寫＝1.10 的環境光、照環境光算的霧；也可以是 (room) → 那樣的物件：同一區量測地形的房間另一組）
  const ambCss = (world.room.type === "boss" ? lit.ambientBoss ?? lit.ambient : lit.ambient) ?? ambientStyle(world);
  const amb = rgbOf(ambCss).map((v) => r4(v * (1 - 0.78 * (darkness > 0.01 ? darkness : 0)))); // 同 1.10：暗場把環境光壓暗
  const w = juice.wave;
  const wave = w ? (() => { const s = groundToScreen(pose, w.x, w.y); return [r4(s.nx), r4(1 - s.ny), r4(w.t * 0.9), r4(w.strength * (1 - w.t / 0.6))]; })() : null;
  return {
    dof: { on: quality.dof !== false, focus: { x: r4(focus.x), y: r4(focus.y) }, ...DOF, ...(lit.dof ?? {}) }, // 場景主題可以改景深的數字（issue #60：架子上的樹冠不要糊）
    shadows: quality.shadows !== false ? 1 : 0,
    ambient: amb,
    // 霧（假設：規格的森林霧 35→59.7 是給它自己鏡頭距離 22 的；這裡照鏡頭距離比例＋低於地面的高度霧，讓斷崖下面朦朧）
    fog: { color: lit.fog?.color?.map(r4) ?? amb.map((v) => r4(v * 0.5 + 0.05)), near: r4(pose.dist * 1.1), far: r4(pose.dist * 1.6), max: lit.fog?.max ?? 0.45, below: 1.5, deep: 12, belowMax: lit.fog?.belowMax ?? 0.7 },
    bloom: BLOOM, shadowDark: SHADOW_DARK,
    flash: r4(juice.flash), flashColor: juice.flashColor.map(r4), aberration: r4(juice.aberration), desat: r4(juice.desat), wave,
  };
}

/** 地形的雙線性取樣（terrain.js 的頂點格子；field＝heights 或 dist）。 */
export function sampleTerrain(t, field, x, y) {
  const fx = (x - t.x0) / t.cell, fy = (y - t.y0) / t.cell;
  const c0 = Math.max(0, Math.min(t.cols - 2, Math.floor(fx))), r0 = Math.max(0, Math.min(t.rows - 2, Math.floor(fy)));
  const ax = Math.max(0, Math.min(1, fx - c0)), ay = Math.max(0, Math.min(1, fy - r0));
  const a = t[field], i = r0 * t.cols + c0;
  return (a[i] * (1 - ax) + a[i + 1] * ax) * (1 - ay) + (a[i + t.cols] * (1 - ax) + a[i + t.cols + 1] * ax) * ay;
}

/** 一個地面點的模糊程度（0 清楚 … 1 最糊）：低於地面多深、離可走格多遠，取大的。 */
const blurAt = (dof, t, x, y, h) => Math.max(smooth(dof.pitNear, dof.pitFar, -h), smooth(dof.near, dof.far, sampleTerrain(t, "dist", x, y)));

/**
 * 「腳底」規則：世界位置 p（[x, 高度, y]）→ 它站在地上的哪一點 { x, y, h, coc }（說明見檔頭）。up＝鏡頭的上方（camera.js pose.up）。
 * 沿鏡頭上方往下走，路上每一次「從地形上面碰到地形」都是候選；取最清楚的那一個（首領的頭可能先碰到後面的土坡、再碰到地板上真正的腳底；
 * 立牌的深度是腳底的深度，所以整張立牌的候選一定包含真正的腳底；位置剛好在地形表面上的，地形自己也是候選）。一個都沒有＝當成地形自己。
 * 著色器 three_post.js 的 footOf 照同一個算法。
 */
export function footOf(t, up, p, dof = DOF) {
  const H = (x, y) => sampleTerrain(t, "heights", x, y);
  const h0 = H(p[0], p[2]);
  const self = { x: p[0], y: p[2], h: h0, coc: blurAt(dof, t, p[0], p[2], h0) };
  let best = Math.abs(p[1] - h0) < ON_GROUND ? self : null, prev = { q: p, d: p[1] - h0 }; // 就在地形表面上：地形自己也是候選
  for (let k = 1; k <= dof.steps; k++) {
    const q = [p[0] - up[0] * dof.step * k, p[1] - up[1] * dof.step * k, p[2] - up[2] * dof.step * k];
    const d = q[1] - H(q[0], q[2]);
    if ((prev.d >= 0) !== (d >= 0)) { // 穿過地形表面（從上面碰到；或一開始在北邊升高的地形裡面、從它的南面出來——地板北緣很高的立牌，第六輪的量測地形）：兩步之間內插
      const f = prev.d / (prev.d - d), x = prev.q[0] + (q[0] - prev.q[0]) * f, y = prev.q[2] + (q[2] - prev.q[2]) * f, h = H(x, y);
      const coc = blurAt(dof, t, x, y, h);
      if (!best || coc < best.coc) best = { x, y, h, coc };
    }
    prev = { q, d };
  }
  return best ?? self; // 找不到：當成地形自己（著色器取樣的地形跟網格的三角形有一點點差）
}

/**
 * 光與影子取哪一點（著色器 three_post.js 照同一個規則）：地形自己的像素（onTerrain）＝自己那一點；立牌＝footOf 的腳底（整張一樣亮）。
 * 景深可以去找更清楚的地板（footOf 取最清楚的候選），光不行：高的大石頂往下走會碰到南邊很遠的地板，拿到那裡的光（寂鐘原商人房 0150 的大石被出口的青光照到；審查修正 R9 #12）。
 */
export function lightSpot(t, up, p, dof = DOF, onTerrain = false) {
  if (onTerrain) return { x: p[0], y: p[2], h: sampleTerrain(t, "heights", p[0], p[2]) };
  return footOf(t, up, p, dof);
}

/**
 * 景深的模糊程度（0 清楚 … 1 最糊）。sample＝{ foot: { x, y }, footH?, height }（立牌上離腳底 height 單位高的像素）或 { ground: { x, y, h } }（地形的像素）；structure: true＝構件的像素（一律 0）。
 * dof＝describePost 的 dof；t＝這間房的地形（terrain.js）；pose＝鏡頭。
 */
export function cocAt(dof, t, pose, sample) {
  if (!dof.on || sample.structure) return 0; // 構件（橋、階梯、木樁…）不糊：墨池上離地板很遠的拱橋要看得出是橋（著色器同；審查修正 R9 #7）
  const up = pose.up;
  if (sample.footH) return r4(blurAt(dof, t, sample.foot.x, sample.foot.y, sample.footH)); // 樹（站在土坡上或斷崖下）：著色器用視線跟樹的立牌平面的交點找回自己的腳底（three_post.js）
  const p = sample.ground ? [sample.ground.x, sample.ground.h, sample.ground.y]
    : [sample.foot.x + up[0] * sample.height, (sample.footH ?? 0) + up[1] * sample.height, sample.foot.y + up[2] * sample.height];
  return r4(footOf(t, up, p, dof).coc);
}
