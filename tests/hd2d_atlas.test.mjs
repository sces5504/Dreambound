// HD-2D 的精靈貼圖集（src/render/hd2d/atlas.js，issue #31）：每個姿勢只畫一次、只排一次上傳；格不重疊；滿了開新的一頁；換素材清單整個清掉。
// 「穩定狀態下沒有每幀的貼圖重傳」在場景層面的證明在 tests/hd2d_scene.test.mjs（暖好的貼圖集再跑一次同一個場景：一格都不用再上傳）；
// 瀏覽器裡 three.js 真正呼叫幾次上傳，由繪製後端數（three_scene.js 的 uploads），量測頁顯示。

import { PixelBuffer } from "../src/render/pixel.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";

/** 畫一張 w×h、每個像素都是 color 的圖（腳底在下緣中間）。 */
const solid = (w, h, color = "#ff0000") => () => { const b = new PixelBuffer(w, h); b.rect(0, 0, w, h, color); return { buf: b, ax: w >> 1, ay: h - 1, top: h - 2, hand: { x: 3, y: -5 } }; };
const overlaps = (a, b) => a.page === b.page && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export default {
  "同一個鍵只畫一次、只排一次上傳；格記得腳底錨點與繪製器回傳的其他資料（手、身高）": (t) => {
    const atlas = createAtlas({ pageSize: 256 });
    let painted = 0;
    const paint = () => { painted++; return solid(10, 20)(); };
    const a = atlas.cell("a", paint), again = atlas.cell("a", paint);
    t.eq(painted, 1, "第二次拿同一個鍵不再畫");
    t.ok(a === again, "拿到同一格");
    t.eq([a.w, a.h, a.ax, a.ay], [10, 20, 5, 19]);
    t.eq(a.meta.top, 18); t.eq(a.meta.hand, { x: 3, y: -5 });
    t.eq(atlas.takeUploads().map((u) => [u.page, u.x, u.y, u.w, u.h]), [[0, a.x, a.y, 10, 20]], "新格排一次上傳（只上傳那一格的範圍）");
    atlas.cell("a", paint);
    t.eq(atlas.takeUploads(), [], "已經上傳過的格不再排上傳");
  },

  "格的像素真的寫進那一頁的那個位置；格之間至少隔一格透明": (t) => {
    const atlas = createAtlas({ pageSize: 64 });
    const a = atlas.cell("a", solid(5, 4, "#ff0000")), b = atlas.cell("b", solid(6, 3, "#00ff00"));
    const page = atlas.pages[0], px = (x, y) => [...page.data.subarray((y * 64 + x) * 4, (y * 64 + x) * 4 + 4)];
    t.eq(px(a.x, a.y), [255, 0, 0, 255]); t.eq(px(a.x + 4, a.y + 3), [255, 0, 0, 255]);
    t.eq(px(b.x + 5, b.y + 2), [0, 255, 0, 255]);
    t.eq(px(a.x + 5, a.y)[3], 0, "a 的右邊一格是透明的（放大取樣不會吃到鄰格）");
    t.ok(b.x >= a.x + a.w + 1 || b.y >= a.y + a.h + 1, "b 跟 a 中間有空隙");
  },

  "很多大小不一的格：互不重疊、都在頁裡；一頁放不下就開新的一頁": (t) => {
    const atlas = createAtlas({ pageSize: 128 });
    const cells = [];
    for (let i = 0; i < 60; i++) cells.push(atlas.cell(`c${i}`, solid(8 + (i * 7) % 30, 6 + (i * 11) % 40)));
    t.ok(atlas.pages.length > 1, `應該不只一頁（現在 ${atlas.pages.length}）`);
    for (const c of cells) t.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= 128 && c.y + c.h <= 128, `${c.key} 在頁裡`);
    for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) t.ok(!overlaps(cells[i], cells[j]), `${cells[i].key} 跟 ${cells[j].key} 不重疊`);
    t.eq(atlas.takeUploads().length, 60, "每一格各排一次上傳");
    t.eq(atlas.stats.cells, 60);
  },

  "比一頁還大的圖直接報錯（不要默默畫壞）": (t) => {
    const atlas = createAtlas({ pageSize: 64 });
    let err = null;
    try { atlas.cell("big", solid(80, 10)); } catch (e) { err = e; }
    t.ok(err && /big/.test(err.message), "錯誤訊息要說是哪一格");
  },

  "clear：全部清掉（換素材清單時），頁數歸零、再拿要重畫": (t) => {
    const atlas = createAtlas({ pageSize: 64 });
    atlas.cell("a", solid(4, 4));
    atlas.clear();
    t.eq(atlas.pages.length, 0); t.eq(atlas.size, 0);
    t.eq(atlas.peek("a"), undefined);
    t.eq(atlas.generation, 1, "清過一次：後端看到世代變了就丟掉顯示卡上的頁");
  },
};
