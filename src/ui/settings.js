// 玩家設定（存在 localStorage 的 dreambound.settings）：鏡頭震動強度、音效音量、音樂音量、游標樣式（src/ui/cursors.js）、
// HD-2D 畫面的「景深」「影子」開關（dof、shadows；預設都開，只有存成 false 才是關；renderer.setQuality 套用，舊畫面沒有這兩項）。
// 呼叫者：main.js（啟動時套用、actions.setSetting）、screen_pause.js（Esc → 設定 的畫面）。
// 只影響顯示與聲音，不影響模擬（回放結果不變）。

import { CURSOR_STYLES, DEFAULT_CURSOR } from "./cursors.js";

const SETTINGS_KEY = "dreambound.settings";
/** 鏡頭震動強度 → 震動幅度倍率。 */
export const SHAKE_LEVELS = { light: 0.4, normal: 1, heavy: 1.6 };
const DEFAULTS = { shake: "normal", volume: 0.55, music: 0.5, cursor: DEFAULT_CURSOR, dof: true, shadows: true };
/** 畫面品質的開關（HD-2D）：設定裡的鍵。 */
export const QUALITY_KEYS = ["dof", "shadows"];

export function loadSettings() {
  try {
    const s = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") };
    if (!(s.shake in SHAKE_LEVELS)) s.shake = DEFAULTS.shake;
    if (!(s.cursor in CURSOR_STYLES)) s.cursor = DEFAULTS.cursor;
    s.volume = Math.max(0, Math.min(1, Number(s.volume) || 0));
    s.music = Math.max(0, Math.min(1, Number(s.music ?? DEFAULTS.music) || 0));
    for (const k of QUALITY_KEYS) s[k] = s[k] !== false; // 只有明確存成 false 才關（舊存檔沒有這一項＝開）
    return s;
  } catch { return { ...DEFAULTS }; }
}

export function saveSettings(settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* 無法存就算了 */ }
}
