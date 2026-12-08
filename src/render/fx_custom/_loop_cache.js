// 循環特效的畫面快取（自製 pixelfx 模組共用；不是特效，沒有 meta）：
// 「畫面只看時間與選項」的循環特效（毒池、毒霧）每一格都要算很多雜訊，地上同時有好幾個就會卡。
// 這裡把一格畫面錄成一卷「帶子」（Tape：記下對 Painter 的每個呼叫，用特效自己的座標），同樣選項、同一格時間的直接重播；
// 時間切成每秒 FPS 格，所以整個循環只有 duration × FPS 格，全部算過一次之後就不再算（同樣大小與顏色的每一個都共用）。
// 呼叫者：toxic-pool.js、poison-fog.js（用法：loopFrame(名稱, o, t, 循環秒數, (tq) => 錄好的東西)）。

const FPS = 10; // 一秒幾格（焦油與毒氣動得慢，10 格看不出差別）；很大的（一格要記幾十萬個數字）由模組指定少一點
const MAX_SLOTS = 12_000_000; // 快取上限（帶子裡的數字個數，每個 4 bytes，約 48 MB）；超過就丟最久沒用的

const PX = 0, DOT = 1, LIGHT = 2, BLEND = 3, GLOW = 4; // 帶子裡每個呼叫的代號
const STEP = 6; // 每個呼叫佔 6 格：代號、x、y、顏色的編號、兩個數字

/** 一卷帶子：長得像 Painter（只有下面這幾個方法），呼叫都記下來，play(p) 時照順序重播。錄完呼叫 seal() 壓成省記憶體的格式。 */
export class Tape {
  constructor() { this.ops = []; this.colors = []; this.index = new Map(); }
  color(c) {
    let i = this.index.get(c);
    if (i === undefined) { i = this.colors.length; this.colors.push(c); this.index.set(c, i); }
    return i;
  }
  px(x, y, c) { this.ops.push(PX, x, y, this.color(c), 0, 0); }
  dot(x, y, c, a = 1) { if (a > 0) this.ops.push(DOT, x, y, this.color(c), a, 0); }
  light(x, y, c, k = 1) { this.ops.push(LIGHT, x, y, this.color(c), k, 0); }
  blend(x, y, c, a) { this.ops.push(BLEND, x, y, this.color(c), a, 0); }
  glow(x, y, r, c, k = 0.5) { this.ops.push(GLOW, x, y, this.color(c), r, k); }
  /** 同 Painter.each，但走的是特效自己的整數格（不縮放、不旋轉時跟畫面的像素一樣）；fn 裡用 blendPx(sx, sy, …) 畫。 */
  each(x0, y0, x1, y1, fn) {
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) fn(x + 0.5, y + 0.5, x, y);
  }
  blendPx(sx, sy, c, a) { this.blend(sx + 0.5, sy + 0.5, c, a); }
  /** 同 Painter.shade：fn(x, y, out) 回傳顏色或填 out.c／a（顏色）、out.l／k（光）。 */
  shade(x0, y0, x1, y1, fn) {
    const o = { c: 0, a: 1, l: 0, k: 0 };
    this.each(x0, y0, x1, y1, (lx, ly) => {
      o.c = 0; o.a = 1; o.l = 0; o.k = 0;
      const c = fn(lx, ly, o) || o.c;
      if (c) this.dot(lx, ly, c, o.a);
      if (o.k > 0) this.light(lx, ly, o.l || c, o.k);
    });
  }
  seal() { this.ops = Float32Array.from(this.ops); this.index = null; return this; }
  play(p) {
    const ops = this.ops, C = this.colors;
    for (let i = 0; i < ops.length; i += STEP) {
      const m = ops[i], x = ops[i + 1], y = ops[i + 2], c = C[ops[i + 3]], a = ops[i + 4];
      if (m === DOT) p.dot(x, y, c, a);
      else if (m === LIGHT) p.light(x, y, c, a);
      else if (m === BLEND) p.blend(x, y, c, a);
      else if (m === GLOW) p.glow(x, y, a, c, ops[i + 5]);
      else p.px(x, y, c);
    }
  }
}

const frames = new Map(); // 鍵 → { value, slots }（Map 的順序＝最近用到的在最後）
let total = 0;
const SEEDS = 3; // 遊戲每次播放給的 seed 都不一樣：收成 3 種花紋，快取才共用得到

// 選項 → 鍵（每格重算：選項可能在播放中被改，例如跟著判定變大）。不影響畫面的不算進去：light 是播放器調亮度用的；
// x、y 是橋接每幀寫進來的螢幕位置（fx_bridge.js；算進去的話鏡頭一動、或兩個池子在不同位置，每格都重算，快取等於沒有）；
// angle 是播放器給的方向（用快取的都是俯視的圓形地面特效，不看方向）。
const NOT_PICTURE = new Set(["light", "x", "y", "angle"]);
const keyOf = (o, seed) => JSON.stringify(o, (name, v) => (NOT_PICTURE.has(name) ? undefined : name === "seed" ? seed : v));
/** 遊戲給的 seed → 快取實際用來畫的那一種（模組裡沒進快取、但要跟快取的畫面對齊的部分用它）。 */
export const loopSeed = (seed) => Math.abs(seed | 0) % SEEDS;

/**
 * 取這一格的畫面：make(tq, q) 回傳一個陣列的帶子（例：[後層, 前層]），tq＝這一格的時間（格子的正中間）、q＝選項（seed 已收成 3 種之一，要用它畫）。
 * name＝模組名稱、o＝選項、t＝特效的時間、duration＝循環秒數、fps＝一秒幾格（預設 10）。
 */
export const loopStats = { hits: 0, misses: 0 }; // 重播了幾次、重新算了幾次（測試與除錯看快取有沒有用）

export function loopFrame(name, o, t, duration, make, fps = FPS) {
  const n = Math.round(duration * fps), i = ((Math.floor(t * fps) % n) + n) % n, seed = loopSeed(o.seed), key = `${name}|${i}|${keyOf(o, seed)}`;
  let f = frames.get(key);
  if (f) { loopStats.hits++; frames.delete(key); frames.set(key, f); return f.value; }
  loopStats.misses++;
  const value = make((i + 0.5) / fps, { ...o, seed }).map((tape) => tape.seal()), slots = value.reduce((s, tape) => s + tape.ops.length, 0);
  frames.set(key, (f = { value, slots }));
  total += slots;
  for (const [k, old] of frames) {
    if (total <= MAX_SLOTS || k === key) break;
    frames.delete(k); total -= old.slots;
  }
  return value;
}
