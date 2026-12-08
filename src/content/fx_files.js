// 特效名稱 → 模組檔案：全專案只有這一份對應。三個來源：自製 "custom/…"（src/render/fx_custom/）、
// 擴充特效庫 "ext/…"（src/vendor/pixelfx_ext/）、其餘是原本的特效庫（src/vendor/pixelfx/）。
// 單獨一個檔（不 import 任何東西）：量測工具 tools/fx_measure.mjs 要在量測資料還沒更新時就能用它。
// 呼叫者：src/content/fx_facts.js（轉手 export，一般從那裡拿）、src/render/pixelfx_cores.js。

/** 這個特效來自擴充特效庫（名稱開頭 "ext/"，例："ext/weapons/…"）。 */
export const fxFromExt = (name) => typeof name === "string" && name.startsWith("ext/");

/** 特效名稱 → 模組檔案（相對於 src/）。 */
export const fxFile = (name) => (name.startsWith("custom/") ? `render/fx_custom/${name.slice(7)}.js` : fxFromExt(name) ? `vendor/pixelfx_ext/fx/${name.slice(4)}.js` : `vendor/pixelfx/fx/${name}.js`);
