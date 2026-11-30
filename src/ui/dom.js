// 介面共用的小工具：由 HTML 字串建元素、跳脫、字串填空、滑過音效。
// 呼叫者：src/ui/ 底下所有畫面與 HUD。

export const el = (html) => { const d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstElementChild; };
export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/** "第 {a} 波" + { a: 2 } → "第 2 波" */
export const fmt = (str, vars = {}) => String(str).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");

/** 讓元素裡的按鈕／卡片滑過時發出輕微音效。 */
export function hoverSounds(root, audio, selector = "button, .pick, .hero-tile, .map-node.reachable, .slot-card, .gem") {
  root.querySelectorAll(selector).forEach((b) => b.addEventListener("mouseenter", () => audio.ui("hover")));
}
