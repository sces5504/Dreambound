// 遊戲畫面的滑鼠游標樣式（設定 → 游標）：每種樣式是一張程式畫的 SVG（data URL），套在 #game 的 CSS cursor。
// 使用者 2026-12-04：「滑鼠游標不明顯，設定裡面多加幾個選項讓玩家選擇」。原本只有系統的細十字（crosshair）。
// 呼叫者：main.js（啟動與改設定時 applyCursor）、src/ui/screen_pause.js（設定畫面的選項與預覽）、src/ui/settings.js（合法值）。

const SIZE = 32, HOT = 16; // 瀏覽器游標圖建議 ≤ 32 像素；熱點在正中央（準星）

/** 外框黑邊＋亮色的線，任何背景都看得到。 */
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 32 32" fill="none" stroke-linecap="round">${body}</svg>`;
const both = (shape, color, w = 2) => shape("#000", w + 2.5) + shape(color, w);

const cross = (gap, len) => (c, w) => `<path d="M16 ${16 - gap - len}V${16 - gap}M16 ${16 + gap}V${16 + gap + len}M${16 - gap - len} 16H${16 - gap}M${16 + gap} 16H${16 + gap + len}" stroke="${c}" stroke-width="${w}"/>`;
const ring = (r) => (c, w) => `<circle cx="16" cy="16" r="${r}" stroke="${c}" stroke-width="${w}"/>`;
const dot = (c) => `<circle cx="16" cy="16" r="2.4" fill="#000"/><circle cx="16" cy="16" r="1.4" fill="${c}"/>`;

/** 樣式表：id → { svg（null＝系統十字）, hot（熱點）}；順序＝設定畫面的順序。 */
export const CURSOR_STYLES = {
  gold: { svg: svg(both(cross(4, 8), "#ffd877") + dot("#fff3c4")) }, // 金色大十字（預設）
  ring: { svg: svg(both(ring(9), "#7ff0ff") + both(cross(10, 4), "#7ff0ff", 1.6) + dot("#ffffff")) }, // 青色圓環準星
  red: { svg: svg(both(ring(6), "#ff5a4a", 2.2) + dot("#ffe0d8")) }, // 紅色小圓
  white: { svg: svg(both(cross(0, 14), "#ffffff", 2.4)) }, // 白色粗十字
  arrow: { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path d="M4 3 L4 26 L10 20 L14 29 L18 27 L14 18 L23 18 Z" fill="#fff6dc" stroke="#000" stroke-width="2" stroke-linejoin="round"/></svg>`, hot: [4, 3] }, // 大箭頭
  system: { svg: null }, // 系統的細十字（原本的）
};
export const DEFAULT_CURSOR = "gold";

/** CSS cursor 值。 */
export function cursorCss(id) {
  const s = CURSOR_STYLES[id] ?? CURSOR_STYLES[DEFAULT_CURSOR];
  if (!s.svg) return "crosshair";
  const [hx, hy] = s.hot ?? [HOT, HOT];
  return `url("data:image/svg+xml,${encodeURIComponent(s.svg)}") ${hx} ${hy}, crosshair`;
}

/** 設定畫面的小預覽圖（img src）。 */
export function cursorPreview(id) {
  const s = CURSOR_STYLES[id];
  return s?.svg ? `data:image/svg+xml,${encodeURIComponent(s.svg)}` : null;
}

/** 套用到遊戲畫面（#game canvas）。 */
export function applyCursor(id) {
  const game = typeof document !== "undefined" ? document.getElementById("game") : null;
  if (game) game.style.cursor = cursorCss(id);
}
