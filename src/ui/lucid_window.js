// 大廳的「清醒夢」：側欄的小卡（目前勾選的圖示＋按鈕）與勾選視窗（善／惡／混沌三組，點一下切換、再點取消；右邊是說明）。
// 規格 CONTROL_AND_LOBBY.md「清醒夢 Click」：在可用清單內才可切換 active 集合（原有→移除、沒有→加入）。本作全部可用、免費。
// state.lucid＝勾選的 id 陣列（ui.js 的 selectState，換角色重建大廳時保留）；開局時由 screen_lobby.js 交給 newRun（opts.lucidDreams）。
// 呼叫者：src/ui/screen_lobby.js。資料：src/content/batches/lucid_dreams.js；文字：同檔 locale。

import { t } from "../content/locale.js";
import { el, esc, fmt, hoverSounds } from "./dom.js";
import { iconImg } from "./item_view.js";
import { LUCID_DREAMS } from "../content/batches/lucid_dreams.js";
import { lucidInfo, lucidGroups } from "./run_badges.js";

/** 側欄小卡的內容：已選的清醒夢圖示（滑過看說明）。 */
export function lucidSummaryHtml(state) {
  const ids = state.lucid ?? [];
  if (!ids.length) return `<div class="lucid-current empty">${esc(t("ui.lucid.none"))}</div>`;
  return `<div class="lucid-current"><span class="lucid-count">${esc(fmt(t("ui.lucid.count"), { n: ids.length }))}</span>${ids.map((id) => {
    const info = lucidInfo(id);
    return info ? `<span class="rb-chip lucid t-${info.def.type}" data-tip="${esc(`${info.type}「${info.name}」\n${info.desc}`)}">${iconImg(info.def, "rb-icon")}</span>` : "";
  }).join("")}</div>`;
}

/** 勾選視窗。onChange：每次切換後呼叫（側欄重畫）。evilOnly：靈薄獄（規格 EnforceGameRules：只能開「惡」清醒夢，其他的停用）。 */
export function openLucidWindow({ audio }, state, onChange, { evilOnly = false } = {}) {
  state.lucid = state.lucid ?? [];
  const off = (d) => evilOnly && d.type !== "evil";
  const tile = (d) => `<div class="lucid-item t-${d.type} ${state.lucid.includes(d.id) ? "on" : ""} ${off(d) ? "disabled" : ""}" data-id="${d.id}" ${off(d) ? `title="${esc(t("limbo.lucidEvilOnly"))}"` : ""}>${iconImg(d)}<span>${esc(t(d.nameKey))}</span></div>`;
  const group = ({ type, list }) => `<div class="dv-group"><div class="sb-head t-${type}">${esc(t(`lucid.type.${type}`))}<span>${list.length}</span></div><div class="lucid-grid">${list.map(tile).join("")}</div></div>`;
  const host = el(`
    <div class="star-board-host lucid-host">
      <div class="dejavu-window lucid-window panel">
        <div class="sb-top"><h2>${esc(t("ui.lucid"))}</h2><span class="sb-hint">${esc(t("ui.lucid.hint"))}</span>
          <button class="btn small ghost" data-a="clear">${esc(t("ui.lucid.clear"))}</button><button class="btn small primary" data-a="done">${esc(t("ui.lucid.done"))}</button></div>
        <div class="dv-body">
          <div class="dv-lists" data-keep-scroll="lucid">${lucidGroups(LUCID_DREAMS).map(group).join("")}</div>
          <div class="dv-detail lucid-detail"></div>
        </div>
      </div>
    </div>`);
  document.body.appendChild(host);
  const detail = host.querySelector(".lucid-detail");
  const paintDetail = (id) => {
    const info = id ? lucidInfo(id) : null;
    if (!info) {
      const chosen = state.lucid.map(lucidInfo).filter(Boolean);
      detail.innerHTML = chosen.length ? chosen.map((c) => `<div class="lucid-card t-${c.def.type}"><div class="lc-head">${iconImg(c.def, "big")}<div><b>${esc(c.name)}</b><small>${esc(c.type)}</small></div></div><p>${esc(c.desc)}</p></div>`).join("") : `<div class="note">${esc(t("ui.lucid.none"))}</div>`;
      return;
    }
    detail.innerHTML = `<div class="lucid-card t-${info.def.type}"><div class="lc-head">${iconImg(info.def, "big")}<div><b>${esc(info.name)}</b><small>${esc(info.type)}</small></div></div><p>${esc(info.desc)}</p></div>`;
  };
  paintDetail(null);
  const refresh = () => { host.querySelectorAll(".lucid-item").forEach((m) => m.classList.toggle("on", state.lucid.includes(m.dataset.id))); onChange(); };
  host.querySelectorAll(".lucid-item").forEach((n) => {
    n.onclick = () => {
      if (n.classList.contains("disabled")) return; // 靈薄獄：非「惡」清醒夢不能開
      audio.ui("click");
      const id = n.dataset.id;
      state.lucid = state.lucid.includes(id) ? state.lucid.filter((x) => x !== id) : [...state.lucid, id]; // 規格：原有→移除、沒有→加入
      refresh();
      paintDetail(id);
    };
    n.onmouseenter = () => paintDetail(n.dataset.id);
  });
  host.querySelector(".dv-lists").onmouseleave = () => paintDetail(null);
  const close = () => { audio.ui("close"); host.remove(); window.removeEventListener("keydown", onKey, true); onChange(); };
  const onKey = (ev) => { if (ev.code === "Escape") { ev.stopPropagation(); close(); } };
  window.addEventListener("keydown", onKey, true);
  host.querySelector('[data-a="done"]').onclick = close;
  host.querySelector('[data-a="clear"]').onclick = () => { audio.ui("click"); state.lucid = []; refresh(); paintDetail(null); };
  host.onclick = (ev) => { if (ev.target === host) close(); };
  hoverSounds(host, audio, ".lucid-item, button");
}
