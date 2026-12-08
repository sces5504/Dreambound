// pixelfx 的通用縮放（不改 vendor 檔案，只在載入時包一層；做法同 pixelfx_guard.js）：
// 大部分 vendor 特效沒有大小選項（dark-explosion、implosion、heavy-cleave…），原始大小常常比打擊範圍大一兩倍。
// 這裡讓 Painter 的「特效座標 ↔ 畫面座標」多乘一個倍率：填色、多邊形、線、遞色都照新大小重新點像素（不是把圖拉伸），
// 光暈（glow）半徑不縮（光層本來就柔和）。配方寫 scale（固定倍率）或 fit: true（沒有大小選項的特效：依判定大小 ÷ 特效事實登記的原始半徑 raw 換算倍率，src/content/fx_facts.js 的 fxFit），stretchY（上下再乘，
// 例：飛刃圓舞的扁橢圓拉成迴刃的橢圓判定），
// 播放器（fx_player.js）算好交給 fx_bridge.spawn 的 extra.scale；畫的時候 fx_bridge 先 setPaintScale(倍率) 再 draw。
// 呼叫者：fx_bridge.js（import 一次就生效）。
import { Painter } from "../vendor/pixelfx/core/painter.js";

let pending = 1, pendingY = 1;
/** 下一個 draw 用的倍率（fx_bridge 每個實例畫之前設定，畫完設回 1）。ky：上下另外的倍率（特效自己的座標，旋轉之前；例：把側視的扁橢圓拉圓）。 */
export function setPaintScale(k, ky = k) { pending = k > 0 && Number.isFinite(k) ? k : 1; pendingY = ky > 0 && Number.isFinite(ky) ? ky : pending; }

/** 給一個 Painter 類別裝上通用縮放（同一個類別只裝一次）。擴充特效庫有自己的 Painter，由 pixelfx_cores.js 載入時再呼叫一次。 */
export function scalePainter(PainterClass) {
  const P = PainterClass.prototype;
  if (P.scaled) return;
  const reset = P.reset, place = P.place;
  P.reset = function () { this.k = 1; this.ky = 1; return reset.call(this); };
  P.place = function (x, y, flip, angle) { this.k = pending; this.ky = pendingY; return place.call(this, x, y, flip, angle); };
  P.toX = function (x, y) { return this.tx + x * this.fx * this.cs * (this.k ?? 1) - y * this.sn * (this.ky ?? 1); };
  P.toY = function (x, y) { return this.ty + x * this.fx * this.sn * (this.k ?? 1) + y * this.cs * (this.ky ?? 1); };
  P.fromX = function (sx, sy) { const dx = sx - this.tx, dy = sy - this.ty; return ((dx * this.cs + dy * this.sn) * this.fx) / (this.k ?? 1); };
  P.fromY = function (sx, sy) { const dx = sx - this.tx, dy = sy - this.ty; return (-dx * this.sn + dy * this.cs) / (this.ky ?? 1); };
  P.scaled = true;
}
scalePainter(Painter);
