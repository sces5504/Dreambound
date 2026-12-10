// HD-2D 的特效頁：每幀把看得到的 pixelfx 特效「照原本的像素畫法」畫進一張共用的頁（記憶體裡的像素），交給 three_scene.js 當貼圖。
// 呼叫者：fx_layer.js（describe：畫一幀的時候）。不碰 three.js、不碰畫布，node 裡可以跑。做法：docs/hd2d/S6_FX_PLACEMENT.md。
//
// - 每個實例先畫進一張 1024² 的草稿（原點在正中間），畫的時候記下真的寫到的範圍（包住草稿那支畫筆的 put／add／blendPx），
//   只把那一塊抄進頁裡（架子擺法，每幀重排），再把草稿那一塊清掉——不整張清、不整張掃。
// - 頁寬 2048：左半是顏色（不透明像素、半透明的煙），右半同一個位置是光（加亮的光層），一個實例一塊、兩半同一個 y。
// - 特效的時間沒前進、實例沒增減、看得到的那幾個沒變 → 不重畫（version 不變，後端就不上傳）。
// - 尺寸：一格 16 像素，跟舊畫面一樣；貼地的特效不套用假斜視：腳下圓環的前後拉開（band）拿掉，自製模組自己畫進去的壓扁（特效事實 tilt）由貼地的那一塊前後拉長拉回來。
// - 拆成兩層（票 #35，特效事實 FX_SPLIT，docs/hd2d/S12_FX_COMPARE.md）：一個實例畫成好幾塊（layersOf），每塊各有擺法；
//   band＝畫兩次，地上那一層前後拉成真的圓、只留原點附近那幾排，立起來那一層照原樣、只留比它高的那幾排；part＝自製模組的選項 part 每次只畫一部分。
// - 循環特效（房門的符文圈、傳送門、營火…）畫好的格記在 fx_loop_cache.js，同一格直接抄回來（時間切成 30 格／秒、花紋收成 2 種；S13 效能優化）。
// - hold（新畫面打開；票 #53，使用者同意的效能選項）：其他特效（一次性的打擊、淡出中的循環特效）也照 30 fps 畫——畫面時間切成 1/30 秒一格，
//   同一格裡第二個畫面幀把上一次畫好的那一塊原樣抄回來、不叫 pixelfx；實例編號單雙錯開半格（不會同一幀全部重畫）；新的實例第一幀一定畫。

import { createFrame, painterFor, Painter } from "../../vendor/pixelfx/core/index.js";
import { setPaintScale } from "../pixelfx_scale.js";
import { fxGround, fxTilt, fxFacts, fxSplit, fxFlatten, fxPaintPlace } from "../../content/fx_facts.js";
import { createLoopCache, loopFrameOf } from "./fx_loop_cache.js";

/** 草稿的大小（像素）：原點在正中間，特效能畫到原點外 ±512 像素（32 格；最大的扇形 20 格、光束也在裡面）。 */
export const SCRATCH = 1024;
const C0 = SCRATCH / 2;
/** 頁的寬（左半顏色、右半光）與高（不夠就長到 MAX_H，再不夠的這幀不畫，記在 stats.dropped）。 */
export const PAGE_W = 2048, HALF = PAGE_W / 2, PAGE_H0 = 512, MAX_H = 2048;
const GAP = 1;
/** 拆兩層（band）的地上那一層畫的時候前後最多拉幾倍（其餘由貼地那一塊拉長）：成本與像素感的折衷，docs/hd2d/S12_FX_COMPARE.md「成本」。 */
export const BAND_PAINT = 3;
/** hold 打開時一次性特效每秒畫幾次（畫面時間切成這麼多格；同一格裡的畫面幀抄上一次畫好的那一塊）。 */
export const HOLD_FPS = 30;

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

/** 貼地的那一塊前後要拉長幾倍：特效自己畫成前後壓扁的橢圓（特效事實 tilt）＝1 ÷ tilt，地上的圓才是真的圓；立起來的＝1。place＝這一塊的擺法（拆兩層時各塊不同）。 */
export const groundStretch = (inst, place = inst.place) => (place === "ground" ? 1 / fxTilt(inst.name) : 1);

/**
 * 一個實例要畫成哪幾塊：[{ key, place, part?, layer, stretch?, paint? }]。key＝特效頁裡那一塊的鍵（沒拆＝實例 id）；layer＝"back"／"front"；stretch＝貼地那一塊前後拉幾倍（不給＝groundStretch）。
 * 拆兩層（fxSplit）：band＝[地上 ground、往上 rise]，part＝[地上 ground、身後 back、身前 front]。sq＝立起來那幾層把地上的位置壓成多扁（＝sin 俯角：立牌面向鏡頭，地上往北 1 格在畫面上是 sin 俯角 格）。
 * 有旋轉的實例（angle）不拆：band 照「原點上下幾排」切，轉過的圖樣切不準，照暫時的擺法整張擺。
 * 貼地時模組自己壓平的（fxFlatten）：一塊、stretch 1、畫的時候給 part "ground"＋sq 1。
 */
export function layersOf(inst, sq = 1) {
  // 貼地時模組自己壓平（票 #53，fxFlatten）：畫的時候直接畫成真的圓、往上的東西不往上畫，貼地那一塊不再拉長
  if (inst.place === "ground" && fxFlatten(inst.name)) return [{ key: inst.id, place: "ground", layer: inst.layer, stretch: 1, paint: { opts: { part: "ground", sq: 1 } } }];
  const sp = fxSplit(inst.name);
  const whole = fxPaintPlace(inst.name);
  if (whole === "stand") return [{ key: inst.id, place: "stand", layer: inst.layer, paint: { k: inst.scale, ky: inst.scaleY, band: inst.band ?? 0 } }]; // 照高度切不乾淨的混合型（雷鳴）：整張立起來，畫法同 1.10（fx_bridge.js：腳下的圓環照 band 前後拉開）
  if (!sp || (sp.how === "band" && inst.fx.options.angle)) return [{ key: inst.id, place: whole ?? inst.place, layer: inst.layer }];
  if (sp.how === "part") return [
    { key: `${inst.id}:ground`, place: "ground", part: "ground", layer: inst.layer, stretch: 1, paint: { opts: { part: "ground", sq: 1 } } }, // 地上那一層模組直接畫成真的圓（sq 1），不再拉
    { key: `${inst.id}:back`, place: "stand", part: "back", layer: "back", paint: { opts: { part: "back", sq } } },
    { key: `${inst.id}:front`, place: "stand", part: "front", layer: "front", paint: { opts: { part: "front", sq } } },
  ];
  // band：地上那一層的厚度（特效自己的像素）＝fxGround 的 band（圓環最大的時候剛好在裡面）；前後拉 1 ÷ flat 成真的圓——
  // 畫的時候最多拉 BAND_PAINT 倍（拉越多畫越久：全拉 5.5–6 倍時這一層要畫平常的 1.6–2.3 倍久），剩下的由貼地那一塊前後拉長（像素變高）
  const flat = fxFacts(inst.name).flat, band = fxGround(inst.name, inst.fx.options)?.band ?? 0;
  const { k, ky } = paintScaleOf(inst), pky = Math.min(1 / flat, BAND_PAINT);
  return [
    { key: `${inst.id}:ground`, place: "ground", part: "ground", layer: inst.layer, stretch: 1 / flat / pky, paint: { k, ky: ky * pky, band, rows: [-band * ky * pky, Infinity], blend: "skip", fill: Math.ceil(pky) } },
    { key: `${inst.id}:rise`, place: "stand", part: "rise", layer: inst.layer, paint: { k, ky, band: 0, rows: [-Infinity, -band * ky], blend: "all" } }, // 煙、塵（半透明的混色）一律立起來：攤平會拉成一長條
  ];
}

/** hold＝一次性特效照 HOLD_FPS 畫（新畫面打開；測試與預設關掉＝每幀都畫）。 */
export function createFxPage({ hold = false } = {}) {
  let H = PAGE_H0;
  let data = new Uint8Array(PAGE_W * H * 4), words = new Uint32Array(data.buffer);
  const slots = new Map(); // 實例 id → { x, y, w, h, ox, oy }（顏色那一塊在頁裡的位置；光在 x + HALF；ox、oy＝原點在那一塊裡的位置）
  const scratch = createFrame(SCRATCH, SCRATCH, 0, 0);
  const box = { x0: SCRATCH, y0: SCRATCH, x1: -1, y1: -1 };
  const rows = { lo: -Infinity, hi: Infinity, blend: null };
  // 包住草稿這張畫布的畫筆（painterFor 每張畫布一支、重複使用）：記下真的寫到的範圍。只改這一支畫筆，舊畫面與其他畫布不受影響
  const tracked = new WeakSet();
  function track(p) {
    if (tracked.has(p)) return;
    tracked.add(p);
    const note = (sx, sy) => { if (sx < box.x0) box.x0 = sx; if (sx > box.x1) box.x1 = sx; if (sy < box.y0) box.y0 = sy; if (sy > box.y1) box.y1 = sy; };
    const { put, add, blendPx } = Object.getPrototypeOf(p);
    // rows（拆兩層的那一塊只留的幾排，草稿的 y）以外不寫：不用清、也不算進範圍。半透明的混色（blendPx：煙、塵、霧）照 rows.blend：skip＝不寫、all＝每一排都寫
    p.put = function (sx, sy, c, a) { if (sy < rows.lo || sy > rows.hi) return; if (c) note(sx, sy); return put.call(this, sx, sy, c, a); };
    p.add = function (sx, sy, c, k) { if (sy < rows.lo || sy > rows.hi) return; note(sx, sy); return add.call(this, sx, sy, c, k); };
    p.blendPx = function (sx, sy, c, a) { if (rows.blend === "skip" || (rows.blend !== "all" && (sy < rows.lo || sy > rows.hi))) return; if (c) note(sx, sy); return blendPx.call(this, sx, sy, c, a); };
  }
  track(painterFor(scratch));
  const fullScan = () => { // 擴充特效庫的畫筆是另一個類別（另一支畫筆、也有直接寫像素的地方）：用不到包住的範圍時整張掃一次（目前沒有配方用擴充特效庫）
    const C = scratch.color, L = scratch.light;
    for (let i = 0; i < C.length; i++) if (C[i] || L[i]) { const x = i % SCRATCH, y = (i / SCRATCH) | 0; if (x < box.x0) box.x0 = x; if (x > box.x1) box.x1 = x; if (y < box.y0) box.y0 = y; if (y > box.y1) box.y1 = y; }
  };

  /** 前後拉開畫的那一塊（band 的地上那一層）：一點一點畫的圓環拉開後中間會斷成虛線，同一直行裡相隔 n 排以內的兩點之間補上上面那一點的顏色。 */
  function fillGaps(x0, y0, w, h, n) {
    for (let i = 0; i < w; i++) {
      let last = -1;
      for (let j = 0; j < h; j++) {
        const at = (y0 + j) * PAGE_W + x0 + i, c = words[at];
        if (!c) continue;
        if (last >= 0 && j - last > 1 && j - last <= n + 1) { const lc = words[(y0 + last) * PAGE_W + x0 + i]; for (let k = last + 1; k < j; k++) words[(y0 + k) * PAGE_W + x0 + i] = lc; }
        last = j;
      }
    }
  }
  const clearRows = (ya, yb, xa, xb) => { const C = scratch.color, L = scratch.light; for (let y = ya; y <= yb; y++) { const s = y * SCRATCH + xa; C.fill(0, s, s + xb - xa + 1); L.fill(0, s, s + xb - xa + 1); } };
  const stats = { painted: 0, pixels: 0, dropped: 0, ms: 0, cached: 0, held: 0, stashed: 0 };
  // hold：每一塊（layersOf 的 key）上一次畫好的像素原樣記一份（顏色、光兩半各 w×h）＋畫的時候是第幾格；這一幀沒畫到的塊（播完、看不到）丟掉
  const stash = new Map(), used = new Set();
  function keep(key, at, w, h, ox, oy, slot) {
    let e = stash.get(key);
    if (!e || e.color.length < w * h) e = { color: new Uint32Array(w * h), light: new Uint32Array(w * h) };
    Object.assign(e, { w, h, ox, oy, slot });
    for (let r = 0; r < h; r++) { const row = (at.y + r) * PAGE_W + at.x; e.color.set(words.subarray(row, row + w), r * w); e.light.set(words.subarray(row + HALF, row + HALF + w), r * w); }
    stash.set(key, e);
  }
  function putBack(e, at) {
    const { w, h } = e;
    for (let r = 0; r < h; r++) { const row = (at.y + r) * PAGE_W + at.x; words.set(e.color.subarray(r * w, r * w + w), row); words.set(e.light.subarray(r * w, r * w + w), row + HALF); }
  }
  const loops = createLoopCache(); // 循環特效畫好的格（fx_loop_cache.js）：同一格不再叫 pixelfx 畫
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

  /**
   * 畫一個實例（的一塊）進草稿、抄進頁、清掉草稿；回傳那一塊（沒畫到任何像素＝null）。
   * how（拆兩層的那一塊，layersOf 的 paint）：k、ky、band＝畫的倍率（不給＝paintScaleOf）；rows＝只留原點上下這個範圍的幾排（草稿像素，往上是負的）；
   * blend＝半透明的混色（煙、塵）怎麼辦：skip 不畫、all 不管 rows 都畫；fill＝前後拉開畫留下的縫補幾排（fillGaps）；opts＝畫的時候暫時加的特效選項（自製模組的 part、sq）。
   */
  function paintOne(inst, how = null, key = inst.id, time = null) {
    const base = how?.k !== undefined ? how : paintScaleOf(inst), k = base.k, ky = base.ky, band = how?.band ?? 0;
    // 循環特效（沒拆兩層的）：這一格畫過就直接抄回來；沒畫過照「這一格的正中間、收過的種子」畫，畫完記下來（淡出中的照樣畫、不記）
    const loop = how ? null : loopFrameOf(inst, `${k},${ky},${band}`);
    // hold：其他的照 HOLD_FPS 畫——同一格（編號單雙錯開半格）已經畫過就把那一塊原樣抄回來
    const slot = hold && time !== null && !(loop && !inst.stopped) ? Math.floor(time * HOLD_FPS + (inst.id % 2) * 0.5 + 0.25) : null; // +0.25：60 Hz 的畫面時間每幀走半格，落在 .25／.75 才不會被浮點誤差推過格線（變成連畫兩幀或連抄兩幀）
    if (slot !== null) {
      used.add(key);
      const e = stash.get(key);
      if (e && e.slot === slot) {
        const at = place(e.w, e.h);
        if (!at) { stats.dropped++; return null; }
        putBack(e, at);
        stats.pixels += e.w * e.h; stats.held++;
        return { x: at.x, y: at.y, w: e.w, h: e.h, ox: e.ox, oy: e.oy };
      }
    }
    if (loop && !inst.stopped) {
      const hit = loops.get(loop.key);
      if (hit) {
        const at = place(hit.w, hit.h);
        if (!at) { stats.dropped++; return null; }
        loops.replay(hit, words, PAGE_W, HALF, at);
        stats.pixels += hit.w * hit.h; stats.cached++;
        return { x: at.x, y: at.y, w: hit.w, h: hit.h, ox: hit.ox, oy: hit.oy };
      }
    }
    box.x0 = SCRATCH; box.y0 = SCRATCH; box.x1 = -1; box.y1 = -1;
    const o = inst.fx.options, ox0 = o.x, oy0 = o.y, seed0 = o.seed;
    o.x = C0; o.y = C0;
    if (loop) { o.seed = loop.seed; inst.fx.update(loop.shift); } // 循環特效沒有自己的狀態：推時間只是改 t
    const extra = how?.opts ?? null;
    if (extra) Object.assign(o, extra);
    const scaled = k !== 1 || ky !== 1 || band > 0;
    if (scaled) setPaintScale(k, ky, band);
    if (how?.rows) { rows.lo = Math.ceil(C0 + how.rows[0]); rows.hi = Math.ceil(C0 + how.rows[1]) - 1; rows.blend = how.blend ?? null; }
    const p = painterFor(scratch);
    const ownPainter = p instanceof Painter; // 原本特效庫的畫筆＝包住的那一支；擴充特效庫用它自己的畫筆
    inst.fx.draw(scratch);
    rows.lo = -Infinity; rows.hi = Infinity; rows.blend = null;
    if (scaled) setPaintScale(1);
    o.x = ox0; o.y = oy0;
    if (loop) { o.seed = seed0; inst.fx.update(-loop.shift); }
    if (extra) for (const key of Object.keys(extra)) delete o[key];
    if (!ownPainter || inst.name.startsWith("ext/")) fullScan();
    if (box.x1 < box.x0) { if (slot !== null) stash.delete(key); return null; }
    const x0 = Math.max(0, box.x0), y0 = Math.max(0, box.y0), x1 = Math.min(SCRATCH - 1, box.x1), y1 = Math.min(SCRATCH - 1, box.y1);
    const drawn0 = y0, drawn1 = y1;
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
    clearRows(drawn0, drawn1, x0, x1);
    if (!at) { stats.dropped++; return null; }
    if (how?.fill > 0) { fillGaps(at.x, at.y, w, h, how.fill); fillGaps(at.x + HALF, at.y, w, h, how.fill); }
    if (loop && !inst.stopped) loops.put(loop.key, words, PAGE_W, HALF, at, w, h, C0 - x0, C0 - y0);
    if (slot !== null) keep(key, at, w, h, C0 - x0, C0 - y0, slot);
    stats.pixels += w * h;
    return { x: at.x, y: at.y, w, h, ox: C0 - x0, oy: C0 - y0 };
  }

  return {
    /**
     * 把這些實例畫進頁（list＝要畫的，順序＝擺放順序）。key＝「特效的時間與實例的組合」：跟上一次一樣就不重畫（version 不變）。
     * 回傳這一幀每一塊（slots，鍵＝layersOf 的 key：沒拆的＝實例 id；沒畫到的不在裡面）。sq＝立起來的那幾層地上位置的壓扁（layersOf）。
     * time＝畫面時間（秒；hold 打開時拿來切 1/30 秒的格，不給＝每塊都畫）。
     */
    paint(list, key, sq = 1, time = null) {
      if (key === paintedKey) return slots;
      paintedKey = key;
      const t0 = typeof performance !== "undefined" ? performance.now() : 0;
      slots.clear(); shelves = []; bottom = 0;
      stats.painted = 0; stats.pixels = 0; stats.dropped = 0; stats.cached = 0; stats.held = 0;
      used.clear();
      for (const inst of list) for (const ly of layersOf(inst, sq)) { const s = paintOne(inst, ly.paint ?? null, ly.key, time); if (s) { slots.set(ly.key, s); stats.painted++; } }
      for (const k of stash.keys()) if (!used.has(k)) stash.delete(k);
      stats.stashed = stash.size;
      // 用過的那幾排之下、上一次畫過的部分不用清：沒有任何一塊指向那裡
      usedH = bottom;
      usedW = shelves.reduce((m, sh) => Math.max(m, sh.x), 0);
      version++;
      if (t0) stats.ms = performance.now() - t0;
      return slots;
    },
    /** 換房間：下一幀一定重畫。 */
    reset() { paintedKey = null; slots.clear(); stash.clear(); },
    get data() { return data; },
    get width() { return PAGE_W; },
    get height() { return H; },
    /** 這一次用到頁的前幾排、每半邊用到的寬（後端只上傳兩半各左上角這一塊）。 */
    get usedH() { return usedH; },
    get usedW() { return Math.min(HALF, usedW); },
    /** 每重畫一次加一：後端看它決定要不要上傳。 */
    get version() { return version; },
    slots, stats,
    /** 循環特效的畫面快取（測試、量測頁看命中幾次）。 */
    loops,
  };
}
