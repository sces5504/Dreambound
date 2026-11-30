// 暫停選單（Esc）：繼續、設定、重打此房（從進房節點）、回到標題。
// 「設定」切到同一個面板裡的設定頁：鏡頭震動（輕／正常／重）、音效音量（src/ui/settings.js 存檔；actions.setSetting 套用）。
import { t } from "../content/locale.js";
import { el, esc, hoverSounds } from "./dom.js";
import { SHAKE_LEVELS } from "./settings.js";

export function pauseScreen({ audio, actions }, canRestart) {
  const settings = actions.settings();
  const shakeBtns = Object.keys(SHAKE_LEVELS).map((k) => `<button class="btn small ${settings.shake === k ? "primary" : "ghost"}" data-shake="${k}">${esc(t("ui.settings.shake." + k))}</button>`).join("");
  const node = el(`
    <div class="pause-screen">
      <div class="pause-inner panel" data-page="main">
        <h2>${esc(t("ui.pause"))}</h2>
        <button class="btn" data-a="resume">${esc(t("ui.resume"))}</button>
        <button class="btn" data-a="settings">${esc(t("ui.settings"))}</button>
        <button class="btn" data-a="restart" ${canRestart ? "" : "disabled"}>${esc(t("ui.restartRoom"))}</button>
        <button class="btn" data-a="title">${esc(t("ui.toTitle"))}</button>
      </div>
      <div class="pause-inner panel settings hidden" data-page="settings">
        <h2>${esc(t("ui.settings"))}</h2>
        <div class="set-row"><span>${esc(t("ui.settings.shake"))}</span><div class="set-choices">${shakeBtns}</div></div>
        <div class="set-row"><span>${esc(t("ui.volume"))}</span><input type="range" min="0" max="1" step="0.05" value="${settings.volume}" data-a="vol"/><b class="set-val" data-a="volText">${Math.round(settings.volume * 100)}</b></div>
        <button class="btn" data-a="back">${esc(t("ui.back"))}</button>
      </div>
    </div>`);
  const page = (name) => node.querySelectorAll("[data-page]").forEach((p) => p.classList.toggle("hidden", p.dataset.page !== name));
  node.querySelector('[data-a="resume"]').onclick = () => actions.resume();
  node.querySelector('[data-a="settings"]').onclick = () => { audio.ui("open"); page("settings"); };
  node.querySelector('[data-a="back"]').onclick = () => { audio.ui("close"); page("main"); };
  node.querySelector('[data-a="restart"]').onclick = () => actions.restartRoom();
  node.querySelector('[data-a="title"]').onclick = () => actions.toTitle();
  node.querySelectorAll("[data-shake]").forEach((b) => b.onclick = () => {
    audio.ui("click");
    actions.setSetting("shake", b.dataset.shake);
    node.querySelectorAll("[data-shake]").forEach((x) => { x.classList.toggle("primary", x === b); x.classList.toggle("ghost", x !== b); });
  });
  node.querySelector('[data-a="vol"]').oninput = (e) => {
    const v = Number(e.target.value);
    actions.setSetting("volume", v);
    node.querySelector('[data-a="volText"]').textContent = Math.round(v * 100);
  };
  node.querySelector('[data-a="vol"]').onchange = () => audio.ui("click"); // 放開時用新音量響一下
  hoverSounds(node, audio);
  return node;
}
