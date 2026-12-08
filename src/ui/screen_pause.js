// 暫停選單（Esc）：繼續、設定、回到標題（三個按鈕一樣寬）；上方列出這一局的清醒夢與詛咒（src/ui/run_badges.js）。「重打此房」已移除（使用者 2026-11-30）；session.restartRoom 仍保留給測試用。
// 「設定」切到同一個面板裡的設定頁：鏡頭震動（輕／正常／重）、游標、HD-2D 的景深與影子（開／關，立刻生效）、音效音量、音樂音量（src/ui/settings.js 存檔；actions.setSetting 套用）。
import { t } from "../content/locale.js";
import { el, esc, hoverSounds } from "./dom.js";
import { SHAKE_LEVELS, QUALITY_KEYS } from "./settings.js";
import { CURSOR_STYLES, cursorPreview } from "./cursors.js";
import { badgesHtml } from "./run_badges.js"; // 這一局的清醒夢與詛咒（滑過看說明）

export function pauseScreen({ audio, actions }) {
  const settings = actions.settings();
  const shakeBtns = Object.keys(SHAKE_LEVELS).map((k) => `<button class="btn small ${settings.shake === k ? "primary" : "ghost"}" data-shake="${k}">${esc(t("ui.settings.shake." + k))}</button>`).join("");
  const cursorBtns = Object.keys(CURSOR_STYLES).map((k) => { const src = cursorPreview(k); return `<button class="btn small cursor-opt ${settings.cursor === k ? "primary" : "ghost"}" data-cursor="${k}" title="${esc(t("ui.settings.cursor." + k))}">${src ? `<img src="${src}" alt=""/>` : `<span class="cursor-sys">+</span>`}</button>`; }).join("");
  const onOff = (key) => [true, false].map((v) => `<button class="btn small ${settings[key] === v ? "primary" : "ghost"}" data-quality="${key}" data-v="${v ? 1 : 0}">${esc(t(v ? "ui.settings.on" : "ui.settings.off"))}</button>`).join("");
  const qualityRows = QUALITY_KEYS.map((k) => `<div class="set-row"><span>${esc(t("ui.settings." + k))}</span><div class="set-choices">${onOff(k)}</div></div>`).join("");
  const node = el(`
    <div class="pause-screen">
      <div class="pause-inner panel main" data-page="main">
        <h2>${esc(t("ui.pause"))}</h2>
        ${badgesHtml(actions.currentRun?.())}
        <button class="btn" data-a="resume">${esc(t("ui.resume"))}</button>
        <button class="btn" data-a="settings">${esc(t("ui.settings"))}</button>
        <button class="btn" data-a="title">${esc(t("ui.toTitle"))}</button>
      </div>
      <div class="pause-inner panel settings hidden" data-page="settings">
        <h2>${esc(t("ui.settings"))}</h2>
        <div class="set-row"><span>${esc(t("ui.settings.shake"))}</span><div class="set-choices">${shakeBtns}</div></div>
        <div class="set-row"><span>${esc(t("ui.settings.cursor"))}</span><div class="set-choices">${cursorBtns}</div></div>
        ${qualityRows}
        <div class="set-row"><span>${esc(t("ui.volume"))}</span><input type="range" min="0" max="1" step="0.05" value="${settings.volume}" data-a="vol"/><b class="set-val" data-a="volText">${Math.round(settings.volume * 100)}</b></div>
        <div class="set-row"><span>${esc(t("ui.musicVolume"))}</span><input type="range" min="0" max="1" step="0.05" value="${settings.music}" data-a="music"/><b class="set-val" data-a="musicText">${Math.round(settings.music * 100)}</b></div>
        <button class="btn" data-a="back">${esc(t("ui.back"))}</button>
      </div>
    </div>`);
  const page = (name) => node.querySelectorAll("[data-page]").forEach((p) => p.classList.toggle("hidden", p.dataset.page !== name));
  node.querySelector('[data-a="resume"]').onclick = () => actions.resume();
  node.querySelector('[data-a="settings"]').onclick = () => { audio.ui("open"); page("settings"); };
  node.querySelector('[data-a="back"]').onclick = () => { audio.ui("close"); page("main"); };
  node.querySelector('[data-a="title"]').onclick = () => actions.toTitle();
  node.querySelectorAll("[data-shake]").forEach((b) => b.onclick = () => {
    audio.ui("click");
    actions.setSetting("shake", b.dataset.shake);
    node.querySelectorAll("[data-shake]").forEach((x) => { x.classList.toggle("primary", x === b); x.classList.toggle("ghost", x !== b); });
  });
  node.querySelectorAll("[data-cursor]").forEach((b) => b.onclick = () => {
    audio.ui("click");
    actions.setSetting("cursor", b.dataset.cursor);
    node.querySelectorAll("[data-cursor]").forEach((x) => { x.classList.toggle("primary", x === b); x.classList.toggle("ghost", x !== b); });
  });
  node.querySelectorAll("[data-quality]").forEach((b) => b.onclick = () => { // 景深、影子：開／關（HD-2D；舊畫面存著不影響）
    audio.ui("click");
    const key = b.dataset.quality;
    actions.setSetting(key, b.dataset.v === "1");
    node.querySelectorAll(`[data-quality="${key}"]`).forEach((x) => { x.classList.toggle("primary", x === b); x.classList.toggle("ghost", x !== b); });
  });
  node.querySelector('[data-a="vol"]').oninput = (e) => {
    const v = Number(e.target.value);
    actions.setSetting("volume", v);
    node.querySelector('[data-a="volText"]').textContent = Math.round(v * 100);
  };
  node.querySelector('[data-a="vol"]').onchange = () => audio.ui("click"); // 放開時用新音量響一下
  node.querySelector('[data-a="music"]').oninput = (e) => {
    const v = Number(e.target.value);
    actions.setSetting("music", v);
    node.querySelector('[data-a="musicText"]').textContent = Math.round(v * 100);
  };
  hoverSounds(node, audio);
  return node;
}
