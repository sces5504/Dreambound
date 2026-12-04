// 標題畫面：標誌、新的夢境／繼續夢境／圖鑑／個人檔案、按鍵說明（按鍵名稱來自 input.js 的 KEY_LABELS）。
import { t } from "../content/locale.js";
import { KEY_LABELS as K } from "../input/input.js";
import { el, esc } from "./dom.js";

export function titleScreen({ audio, actions }, hasSave) {
  const key = (k, label) => `<span><span class="kbd">${esc(K[k])}</span>${esc(label)}</span>`;
  const node = el(`
    <div class="title-screen">
      <div class="title-logo">
        <div class="crest"></div>
        <h1>幻夢深境</h1>
        <div class="en">DREAMBOUND</div>
        <div class="sub">${esc(t("game.subtitle"))}</div>
      </div>
      <div class="title-menu">
        <button class="btn primary" data-a="new">${esc(t("ui.newRun"))}</button>
        <button class="btn" data-a="continue" ${hasSave ? "" : "disabled"}>${esc(t("ui.continue"))}</button>
        <button class="btn" data-a="codex">${esc(t("ui.codex"))}</button>
        <button class="btn" data-a="profile">${esc(t("ui.profile"))}</button>
      </div>
      <div class="title-hint">
        <div class="keys">${["move", "attack", "q", "w", "e", "r", "dodge", "interact", "dismantle", "edit", "pause"].map((k) => key(k, t("key.do." + k))).join("")}</div>
        <div class="tag">${esc(t("ui.title.tagline"))}</div>
      </div>
    </div>`);
  node.querySelector('[data-a="new"]').onclick = () => { audio.ui("click"); actions.toSelect(); };
  node.querySelector('[data-a="continue"]').onclick = () => { audio.ui("click"); actions.continueRun(); };
  node.querySelector('[data-a="codex"]').onclick = () => { audio.ui("click"); actions.toCodex(); };
  node.querySelector('[data-a="profile"]').onclick = () => { audio.ui("click"); actions.toProfile(); };
  return node;
}
