// HD-2D 的精靈貼圖集：立牌的每一格（一個姿勢）畫一次，擠進幾張大的「頁」（預設 2048×2048），之後只換格子、不重畫不重傳。
// 呼叫者：frames.js（照鍵拿格，第一次才呼叫繪製器）、three_scene.js（每幀 takeUploads 把新格那一小塊傳上顯示卡；頁的像素就是 pages[i].data）。
// node 裡也能跑（只用 PixelBuffer 與陣列，不碰畫布、不碰 three.js）：tests/hd2d_atlas.test.mjs、場景描述快照用它數「有沒有新格要上傳」。
// 擺法：架子（shelf）——一頁由上往下開一排一排的架子，同一排放高度差不多的格，由左往右放；放不下就開新的一排，整頁滿了開新的一頁。格與格之間留 GUTTER 格透明。

const GUTTER = 1;

/**
 * pageSize＝一頁幾個像素見方。回傳的格：{ key, page, x, y, w, h（在頁裡的位置與大小）, ax, ay（腳底在格裡的位置）, meta（繪製器回傳的其他資料：top、hand、lights…）}。
 * 第 0 列是圖的最上面（three.js 的 DataTexture 第 0 列在貼圖下緣，取樣時要翻：three_scene.js 處理）。
 */
export function createAtlas({ pageSize = 2048 } = {}) {
  const cells = new Map();
  let pages = [], uploads = [], generation = 0;
  const stats = { cells: 0, uploads: 0, bytes: 0, paintMs: 0 };

  function newPage() {
    const data = new Uint8Array(pageSize * pageSize * 4);
    const page = { index: pages.length, size: pageSize, data, words: new Uint32Array(data.buffer), shelves: [], bottom: 0 };
    pages.push(page);
    return page;
  }

  /** 找一個放得下 w×h（含間隔）的位置；回傳 { page, x, y }。 */
  function place(w, h, key) {
    const W = w + GUTTER, H = h + GUTTER;
    if (W > pageSize || H > pageSize) throw new Error(`貼圖集：「${key}」${w}×${h} 比一頁（${pageSize}）還大`);
    for (const page of pages) {
      // 先找高度合適（不浪費太多）的現有架子
      for (const s of page.shelves) {
        if (H <= s.h && H >= s.h * 0.6 && s.x + W <= pageSize) { const at = { page, x: s.x, y: s.y }; s.x += W; return at; }
      }
      if (page.bottom + H <= pageSize) { // 開新的一排
        const s = { y: page.bottom, h: H, x: W };
        page.shelves.push(s); page.bottom += H;
        return { page, x: 0, y: s.y };
      }
      // 這頁的架子都不合適：退一步，接受比較浪費的架子
      for (const s of page.shelves) if (H <= s.h && s.x + W <= pageSize) { const at = { page, x: s.x, y: s.y }; s.x += W; return at; }
    }
    newPage();
    return place(w, h, key);
  }

  /** 把 PixelBuffer 的像素抄進頁裡的 (x, y)。 */
  function blit(page, buf, x, y) {
    for (let row = 0; row < buf.h; row++) page.words.set(buf.data.subarray(row * buf.w, row * buf.w + buf.w), (y + row) * pageSize + x);
  }

  /** 照鍵拿格；沒畫過才呼叫 paint()（回傳 { buf: PixelBuffer, ax, ay, ... }），畫好放進頁裡並排一次上傳。 */
  function cell(key, paint) {
    let c = cells.get(key);
    if (c) return c;
    const t0 = typeof performance !== "undefined" ? performance.now() : 0;
    const { buf, ax, ay, ...meta } = paint();
    const { page, x, y } = place(buf.w, buf.h, key);
    blit(page, buf, x, y);
    c = { key, page: page.index, x, y, w: buf.w, h: buf.h, ax, ay, meta };
    cells.set(key, c);
    uploads.push({ page: page.index, x, y, w: buf.w, h: buf.h });
    stats.cells++; stats.uploads++; stats.bytes += buf.w * buf.h * 4;
    if (t0) stats.paintMs += performance.now() - t0;
    return c;
  }

  return {
    cell,
    /** 鍵 → 已經畫好的格（沒畫過＝undefined）。 */
    peek: (key) => cells.get(key),
    /** 拿走「還沒上傳的新格」清單（每格一筆 { page, x, y, w, h }）；後端每幀拿一次，只上傳這些小塊。 */
    takeUploads() { const u = uploads; uploads = []; return u; },
    /** 全部清掉（換素材清單時；換房時超過 view.js 的 ATLAS_KEEP_PAGES 頁也清，#49）；generation 加一，後端看到就丟掉顯示卡上的頁。 */
    clear() { cells.clear(); pages = []; uploads = []; generation++; },
    get pages() { return pages; },
    get size() { return cells.size; },
    get generation() { return generation; },
    get pageSize() { return pageSize; },
    /** 累計：格數、排過幾次上傳、幾個位元組、畫格花了幾毫秒（量測頁看）。 */
    stats,
  };
}
