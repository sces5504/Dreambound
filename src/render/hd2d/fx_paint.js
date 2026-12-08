// HD-2D 的特效頁：每幀把看得到的 pixelfx 特效「照原本的像素畫法」畫進一張共用的頁（記憶體裡的像素），交給 three_scene.js 當貼圖。
// 呼叫者：fx_layer.js（describe：畫一幀的時候）。不碰 three.js、不碰畫布，node 裡可以跑。做法：docs/hd2d/S6_FX_PLACEMENT.md。
//
// - 每個實例先畫進一張 1024² 的草稿（原點在正中間），畫的時候記下真的寫到的範圍（包住草稿那支畫筆的 put／add／blendPx），
//   只把那一塊抄進頁裡（架子擺法，每幀重排），再把草稿那一塊清掉——不整張清、不整張掃。
// - 頁寬 2048：左半是顏色（不透明像素、半透明的煙），右半同一個位置是光（加亮的光層），一個實例一塊、兩半同一個 y。
// - 特效的時間沒前進、實例沒增減、看得到的那幾個沒變 → 不重畫（version 不變，後端就不上傳）。
// - 尺寸：一格 16 像素，跟舊畫面一樣；貼地的特效不套用假斜視：腳下圓環的前後拉開（band）拿掉，自製模組自己畫進去的壓扁（特效事實 tilt）由貼地的那一塊前後拉長拉回來。

import { createFrame, painterFor, Painter } from "../../vendor/pixelfx/core/index.js";
import { setPaintScale } from "../pixelfx_scale.js";
import { fxGround, fxTilt } from "../../content/fx_facts.js";

/** 草稿的大小（像素）：原點在正中間，特效能畫到原點外 ±512 像素（32 格；最大的扇形 20 格、光束也在裡面）。 */
export const SCRATCH = 1024;
const C0 = SCRATCH / 2;
/** 頁的寬（左半顏色、右半光）與高（不夠就長到 MAX_H，再不夠的這幀不畫，記在 stats.dropped）。 */
export const PAGE_W = 2048, HALF = PAGE_W / 2, PAGE_H0 = 512, MAX_H = 2048;
const GAP = 1;

/**
 * 這個實例畫的時候用的倍率：{ k, ky }（交給 pixelfx_scale.js 的 setPaintScale；band 一律 0）。
 * 播放器為了舊畫面乘上去的「腳下圓環前後拉開」（特效事實 flat → fxGround 的 ky）除回來，其他照舊畫面的倍率。
 * 特效自己畫進去的壓扁（tilt）不在這裡拉：前後放大重畫會在一排一排畫的特效中間留下空行（池面變成掃描線），改由貼地的那一塊前後拉長（groundStretch）。
 */
export function paintScaleOf(inst) {
  let ky = inst.scaleY;
  if (inst.band > 0) { const g = fxGround(inst.name, inst.fx.options); if (g) ky /= g.ky; }
  return { k: inst.scale, ky };
}

/** 貼地的那一塊前後要拉長幾倍：特效自己畫成前後壓扁的橢圓（特效事實 tilt）＝1 ÷ tilt，地上的圓才是真的圓；立起來的＝1。 */
export const groundStretch = (inst) => (inst.place === "ground" ? 1 / fxTilt(inst.name) : 1);

export function createFxPage() {
  let H = PAGE_H0;
  let data = new Uint8Array(PAGE_W * H * 4), words = new Uint32Array(data.buffer);
  const slots = new Map(); // 實例 id → { x, y, w, h, ox, oy }（顏色那一塊在頁裡的位置；光在 x + HALF；ox、oy＝原點在那一塊裡的位置）
  const scratch = createFrame(SCRATCH, SCRATCH, 0, 0);
  const box = { x0: SCRATCH, y0: SCRATCH, x1: -1, y1: -1 };
  // 包住草稿這張畫布的畫筆（painterFor 每張畫布一支、重複使用）：記下真的寫到的範圍。只改這一支畫筆，舊畫面與其他畫布不受影響
  const tracked = new WeakSet();
  function track(p) {
    if (tracked.has(p)) return;
    tracked.add(p);
    const note = (sx, sy) => { if (sx < box.x0) box.x0 = sx; if (sx > box.x1) box.x1 = sx; if (sy < box.y0) box.y0 = sy; if (sy > box.y1) box.y1 = sy; };
    const { put, add, blendPx } = Object.getPrototypeOf(p);
    p.put = function (sx, sy, c, a) { if (c) note(sx, sy); return put.call(this, sx, sy, c, a); };
    p.add = function (sx, sy, c, k) { note(sx, sy); return add.call(this, sx, sy, c, k); };
    p.blendPx = function (sx, sy, c, a) { if (c) note(sx, sy); return blendPx.call(this, sx, sy, c, a); };
  }
  track(painterFor(scratch));
  const fullScan = () => { // 擴充特效庫的畫筆是另一個類別（另一支畫筆、也有直接寫像素的地方）：用不到包住的範圍時整張掃一次（目前沒有配方用擴充特效庫）
    const C = scratch.color, L = scratch.light;
    for (let i = 0; i < C.length; i++) if (C[i] || L[i]) { const x = i % SCRATCH, y = (i / SCRATCH) | 0; if (x < box.x0) box.x0 = x; if (x > box.x1) box.x1 = x; if (y < box.y0) box.y0 = y; if (y > box.y1) box.y1 = y; }
  };

  const stats = { painted: 0, pixels: 0, dropped: 0, ms: 0 };
  let version = 0, usedH = 0, usedW = 0, paintedKey = null;
  let shelves = [], bottom = 0;

  function grow() {
    if (H >= MAX_H) return false;
    const old = data;
    H *= 2; data = new Uint8Array(PAGE_W * H * 4); data.set(old); words = new Uint32Array(data.buffer);
    return true;
  }
  /** 架子擺法（同一排放高度差不多的）：回傳左上角，放不下＝null。 */
  function place(w, h) {
    for (const s of shelves) if (h <= s.h && h >= s.h * 0.5 && s.x + w <= HALF) { const at = { x: s.x, y: s.y }; s.x += w + GAP; return at; }
    while (bottom + h > H) if (!grow()) return null;
    shelves.push({ x: w + GAP, y: bottom, h });
    const at = { x: 0, y: bottom };
    bottom += h + GAP;
    return at;
  }

  /** 畫一個實例進草稿、抄進頁、清掉草稿；回傳那一塊（沒畫到任何像素＝null）。 */
  function paintOne(inst) {
    box.x0 = SCRATCH; box.y0 = SCRATCH; box.x1 = -1; box.y1 = -1;
    const o = inst.fx.options, ox0 = o.x, oy0 = o.y;
    o.x = C0; o.y = C0;
    const { k, ky } = paintScaleOf(inst);
    const scaled = k !== 1 || ky !== 1;
    if (scaled) setPaintScale(k, ky, 0);
    const p = painterFor(scratch);
    const ownPainter = p instanceof Painter; // 原本特效庫的畫筆＝包住的那一支；擴充特效庫用它自己的畫筆
    inst.fx.draw(scratch);
    if (scaled) setPaintScale(1);
    o.x = ox0; o.y = oy0;
    if (!ownPainter || inst.name.startsWith("ext/")) fullScan();
    if (box.x1 < box.x0) return null;
    const x0 = Math.max(0, box.x0), y0 = Math.max(0, box.y0), x1 = Math.min(SCRATCH - 1, box.x1), y1 = Math.min(SCRATCH - 1, box.y1);
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const at = place(w, h);
    const C = scratch.color, L = scratch.light;
    if (at) {
      for (let row = 0; row < h; row++) {
        const src = (y0 + row) * SCRATCH + x0, dst = (at.y + row) * PAGE_W + at.x;
        words.set(C.subarray(src, src + w), dst);
        for (let i = 0; i < w; i++) { const l = L[src + i]; words[dst + HALF + i] = l & 0xffffff ? (l | 0xff000000) >>> 0 : 0; }
      }
    }
    for (let row = 0; row < h; row++) { const s = (y0 + row) * SCRATCH + x0; C.fill(0, s, s + w); L.fill(0, s, s + w); }
    if (!at) { stats.dropped++; return null; }
    stats.pixels += w * h;
    return { x: at.x, y: at.y, w, h, ox: C0 - x0, oy: C0 - y0 };
  }

  return {
    /**
     * 把這些實例畫進頁（list＝要畫的，順序＝擺放順序）。key＝「特效的時間與實例的組合」：跟上一次一樣就不重畫（version 不變）。
     * 回傳這一幀每個實例那一塊（slots；沒畫到的不在裡面）。
     */
    paint(list, key) {
      if (key === paintedKey) return slots;
      paintedKey = key;
      const t0 = typeof performance !== "undefined" ? performance.now() : 0;
      slots.clear(); shelves = []; bottom = 0;
      stats.painted = 0; stats.pixels = 0; stats.dropped = 0;
      for (const inst of list) { const s = paintOne(inst); if (s) { slots.set(inst.id, s); stats.painted++; } }
      // 用過的那幾排之下、上一次畫過的部分不用清：沒有任何一塊指向那裡
      usedH = bottom;
      usedW = shelves.reduce((m, sh) => Math.max(m, sh.x), 0);
      version++;
      if (t0) stats.ms = performance.now() - t0;
      return slots;
    },
    /** 換房間：下一幀一定重畫。 */
    reset() { paintedKey = null; slots.clear(); },
    get data() { return data; },
    get width() { return PAGE_W; },
    get height() { return H; },
    /** 這一次用到頁的前幾排、每半邊用到的寬（後端只上傳兩半各左上角這一塊）。 */
    get usedH() { return usedH; },
    get usedW() { return Math.min(HALF, usedW); },
    /** 每重畫一次加一：後端看它決定要不要上傳。 */
    get version() { return version; },
    slots, stats,
  };
}
