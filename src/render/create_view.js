// 建立畫面的唯一入口：HD-2D 畫面（src/render/hd2d/view.js＋three.js 後端 hd2d/three_scene.js＋疊在上面的覆蓋層畫布）。
// 對外的函式：setWorld、render、handleEvents、screenToWorld、worldToScreen、tickCamera…（見 hd2d/view.js）。
// 呼叫者：src/main.js（主畫面、圖鑑／大廳的小框預覽：box）、demos/perf/bench.js（量測頁）、demos/hd2d_zones/frame.js（區域場景頁）。
// 1.10 的舊 2D 畫面（renderer.js）在 G 段（#50）刪掉了，沒有切換參數。

import { createHd2dView } from "./hd2d/view.js";
import { createOverlayCanvas } from "./hd2d/overlay_canvas.js";

let three = null; // three.js 後端模組（src/render/hd2d/three_scene.js）：loadView 載入（讀取畫面還在的時候下載）

/** 先把 three.js 後端載好。createView 之前 await 一次。 */
export async function loadView() {
  three ??= await import("./hd2d/three_scene.js");
}

/**
 * 建立畫面。assets、content＝素材清單與內容；box＝圖鑑／大廳的小框預覽（#48）。
 * renderW＝內部解析度寬（不給＝hd2d/view.js 的預設；Infinity＝裝置的全解析度，量測頁 &res=full 比較用）。
 * quality＝畫面品質 { dof, shadows }（玩家設定的景深、影子；不給＝都開；之後用 renderer.setQuality 改）。
 * fxHold: false＝一次性特效每幀都畫（量測頁 &fxhold=0）。
 */
export function createView(canvas, { assets, content = null, box = false, renderW, quality, fxHold }) {
  if (!three) throw new Error("要先 await loadView()");
  return createHd2dView(canvas, {
    assets, content, box,
    backend: three.createThreeBackend(canvas),
    overlayLayer: createOverlayCanvas(canvas, { box }), // 覆蓋層：疊在 #game 上面的 2D 畫布（後製之後）
    ...(renderW ? { renderW } : {}), ...(quality ? { quality } : {}), ...(fxHold === false ? { fxHold } : {}),
  });
}
