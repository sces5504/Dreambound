// pixelfx 的安全護欄（不改 vendor 檔案，只在載入時包一層）：
// vendor 的 Painter.line 是 Bresenham 的 for(;;) 迴圈，只要座標是 NaN／Infinity 就永遠不會走到終點 → 整個遊戲當掉。
// 已知例子：shadow/shadow-tendrils 某些隨機種子下觸手只露出尖端，尖端寬度 Math.pow(1 − u, 0.75) 的 u 略大於 1 → NaN，
// 畫池面邊線時 line(NaN…) 卡死（圖鑑看「影連矢」當掉，2026-11-30）。這裡讓座標不合理的線直接跳過（少畫一條線，不會當）。
// 呼叫者：hd2d/fx_store.js、pixelfx_cores.js（import 一次就生效，所有 pixelfx 與 fx_custom 模組共用同一個 Painter）。

import { Painter } from "../vendor/pixelfx/core/painter.js";

const LIMIT = 1e5; // 畫布像素座標合理範圍（遠超過任何畫面）

/** 給一個 Painter 類別裝上護欄（同一個類別只裝一次）。擴充特效庫有自己的 Painter，由 pixelfx_cores.js 載入時再呼叫一次。 */
export function guardPainter(PainterClass) {
  const line = PainterClass.prototype.line;
  if (line.guarded) return;
  const safe = function (x0, y0, x1, y1, c, a) {
    if (!(Math.abs(x0) < LIMIT && Math.abs(y0) < LIMIT && Math.abs(x1) < LIMIT && Math.abs(y1) < LIMIT)) return; // NaN 也會在這裡被擋下
    return line.call(this, x0, y0, x1, y1, c, a);
  };
  safe.guarded = true;
  PainterClass.prototype.line = safe;
}
guardPainter(Painter);
