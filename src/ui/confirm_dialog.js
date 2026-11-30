// 確認對話框（DOM）。規格 CONTROL_AND_LOBBY.md：開局時若有可續玩的存檔，先顯示「失去舊進度」確認 Yes／Cancel，預設 Cancel。
// confirmDialog({ title, text, yes, no }) → Promise<boolean>：預設焦點在「取消」；Esc、點背景、在取消上按 Enter＝取消。
// confirmNewRun(actions, start)：actions.hasContinue?.() 為真才問，確定才呼叫 start()。
// 呼叫者：screen_select.js 的「開始」按鈕（之後的大廳畫面開新局也呼叫 confirmNewRun 就好）。
import { t } from "../content/locale.js";
import { el, esc } from "./dom.js";

export function confirmDialog({ title, text, yes, no = t("ui.confirm.cancel") }) {
  return new Promise((resolve) => {
    const node = el(`
      <div class="confirm-overlay" role="dialog" aria-modal="true">
        <div class="confirm-box panel">
          <h3>${esc(title)}</h3>
          <p>${esc(text)}</p>
          <div class="confirm-actions">
            <button class="btn" data-a="no">${esc(no)}</button>
            <button class="btn danger" data-a="yes">${esc(yes)}</button>
          </div>
        </div>
      </div>`);
    const done = (ok) => {
      window.removeEventListener("keydown", onKey, true);
      node.remove();
      resolve(ok);
    };
    const onKey = (ev) => {
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); done(false); }
      else if (ev.key !== "Enter" && ev.key !== "Tab" && ev.key !== " ") ev.stopPropagation(); // 對話框開著時其他按鍵不傳給遊戲
    };
    node.querySelector('[data-a="no"]').onclick = () => done(false);
    node.querySelector('[data-a="yes"]').onclick = () => done(true);
    node.addEventListener("click", (ev) => { if (ev.target === node) done(false); });
    window.addEventListener("keydown", onKey, true);
    document.body.appendChild(node);
    node.querySelector('[data-a="no"]').focus(); // 預設取消（規格 destructiveConfirm）
  });
}

/** 開新局：有續玩存檔時先確認（會覆蓋舊進度），確定或沒有存檔才呼叫 start()。 */
export async function confirmNewRun(actions, start) {
  if (actions.hasContinue?.()) {
    const ok = await confirmDialog({ title: t("ui.confirmNewRun.title"), text: t("ui.confirmNewRun.text"), yes: t("ui.confirmNewRun.yes") });
    if (!ok) return false;
  }
  start();
  return true;
}
