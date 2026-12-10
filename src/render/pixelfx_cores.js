// 兩套特效庫核心的入口：原本的 pixelfx（src/vendor/pixelfx/）與擴充版（src/vendor/pixelfx_ext/，名稱開頭 "ext/"）各有自己的核心程式，
// 特效要用自己那一套的 createFx 才畫得對。這裡負責：照名稱載入特效模組（擴充版的核心第一次用到才載入，沒用到就不下載）、
// 用對的核心建立特效實例、給擴充版的 Painter 裝上同樣的護欄與通用縮放。不碰畫布，瀏覽器與 node 工具都能用。
// 呼叫者：src/render/hd2d/fx_store.js（遊戲）、tools/fx_compare/render.mjs 與 recorder.mjs、tools/fx_measure.mjs（離線）。
import { createFx } from "../vendor/pixelfx/core/index.js";
import { guardPainter } from "./pixelfx_guard.js";
import { scalePainter } from "./pixelfx_scale.js";
import { fxFromExt, fxFile } from "../content/fx_files.js";

let extCore = null, extLoading = null;
/** 載入擴充版的核心（只載一次），並給它的 Painter 裝上護欄與通用縮放。 */
function loadExtCore() {
  extLoading ??= import("../vendor/pixelfx_ext/core/index.js").then((core) => { guardPainter(core.Painter); scalePainter(core.Painter); extCore = core; });
  return extLoading;
}

/** 照名稱載入一個特效模組（擴充版的會先把它的核心準備好）。 */
export async function loadFxModule(name) {
  if (fxFromExt(name)) await loadExtCore();
  return import(`../${fxFile(name)}`);
}

/** 用這個特效自己那一套核心建立實例（mod＝loadFxModule 載到的模組）。 */
export const createFxFor = (name, mod, opts) => (fxFromExt(name) ? extCore.createFx : createFx)(mod, opts);
