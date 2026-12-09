// 建立畫面的唯一入口：網址 ?view=hd2d 拿到 HD-2D 畫面（src/render/hd2d/view.js），其他拿到舊的 2D 畫面（src/render/renderer.js）。
// 兩套對外的函式一樣（setWorld、render、handleEvents、screenToWorld、worldToScreen、tickCamera…），呼叫端不用知道是哪一套。
// 呼叫者：src/main.js（主畫面、圖鑑／大廳的小框預覽）、demos/perf/bench.js（量測頁）。
// 一張畫布只能有一種 context：在任何東西碰 #game 之前就決定好用哪一套。

import { createRenderer } from "./renderer.js";
import { createHd2dView } from "./hd2d/view.js";
import { createOverlayCanvas } from "./hd2d/overlay_canvas.js";

/** 要用哪一套畫面。param＝網址的 view 參數；box＝小框預覽（圖鑑、大廳）：到 #48 之前一律用舊畫面。 */
export const viewKind = (param, { box = false } = {}) => (!box && param === "hd2d" ? "hd2d" : "2d");

let three = null; // HD-2D 的 three.js 後端模組（src/render/hd2d/three_scene.js）：用到才載入，舊畫面不用下載 three.js

/** 先把這一套畫面要的東西載好（HD-2D 要載 three.js）。createView 之前 await 一次。 */
export async function loadView(param) {
  if (viewKind(param) === "hd2d") three ??= await import("./hd2d/three_scene.js");
}

/**
 * 建立畫面。view＝網址的 view 參數（"hd2d"＝新畫面）；其餘選項照 renderer.js 的 createRenderer。
 * renderW＝HD-2D 的內部解析度寬（不給＝hd2d/view.js 的 RENDER_W；Infinity＝裝置的全解析度，量測頁 &res=full 比較用）。
 * quality＝HD-2D 的畫面品質 { dof, shadows }（玩家設定的景深、影子；不給＝都開；之後用 renderer.setQuality 改）。舊畫面沒有這兩項。
 */
export function createView(canvas, { assets, content = null, box = false, view = null, renderW, quality, fxHold }) {
  if (viewKind(view, { box }) === "hd2d") {
    if (!three) throw new Error("HD-2D 畫面要先 await loadView(\"hd2d\")");
    return createHd2dView(canvas, { assets, content, backend: three.createThreeBackend(canvas), overlayLayer: createOverlayCanvas(canvas), /* 覆蓋層：疊在 #game 上面的 2D 畫布（後製之後） */ ...(renderW ? { renderW } : {}), ...(quality ? { quality } : {}), ...(fxHold === false ? { fxHold } : {}) }); // fxHold: false＝一次性特效每幀都畫（量測頁 &fxhold=0）
  }
  return createRenderer(canvas, { assets, content, box });
}
