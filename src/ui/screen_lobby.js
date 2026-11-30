// 大廳（標題 → 大廳 → 開局）：規格 CONTROL_AND_LOBBY.md「主選單 → 大廳 → 開局」。
// 中間沿用選角面板（src/ui/screen_select.js：角色、起始配裝、難度、幻膚、星座、種子、出發），這裡只加外框：
//   上方：大廳標題＋隊伍區（多人入口的空位：建立／加入房間先停用，之後多人框架從這裡接，見 docs/MULTIPLAYER_HANDOFF.md）；
//   右側：既視感（開局帶一件記憶或精華，本作免費；清單與規則在 src/run/dejavu.js）、教學按鈕（空位）。
//   右側（既視感下面）：靈薄獄（選深度＝取代難度；卡片 src/ui/limbo_card.js，規則 src/run/limbo.js）、
//   清醒夢（開局前勾選任意數量，全部免費；視窗與小卡在 src/ui/lucid_window.js）。
//   選了靈薄獄：既視感停用並清掉、清醒夢只留「惡」、數量不等於深度時「出發」按鈕停用（規格 GameMod_Limbo 的開局條件）。
// 不做：解鎖、成就、星塵（使用者 2026-11-30 指示）。
// 呼叫者：src/ui/ui.js（lobby）。state＝ui.js 的 selectState（換角色重建畫面時保留選擇）。

import { t } from "../content/locale.js";
import { el, esc, hoverSounds } from "./dom.js";
import { iconImg, itemCard, rarityOf } from "./item_view.js";
import { selectScreen } from "./screen_select.js";
import { dejavuPool, dejavuEntry, isDejavuItem } from "../run/dejavu.js";
import { lucidSummaryHtml, openLucidWindow } from "./lucid_window.js"; // 清醒夢
import { validLucid } from "../run/lucid_run.js";
import { limboCardHtml } from "./limbo_card.js"; // 靈薄獄
import { validLimboDepth, evilLucidOnly, limboStartError, limboRecordOf, LIMBO_DIFFICULTY } from "../run/limbo.js";
import { loadProfile } from "./star_board.js";

export function lobbyScreen(ctx, state) {
  const { content, audio, actions } = ctx;
  if (state.dejavu && !isDejavuItem(content, state.dejavu)) state.dejavu = null;
  // 選角面板的「出發」照舊呼叫 actions.newRun；這裡補上既視感（不改 screen_select.js）
  state.lucid = validLucid(state.lucid);
  state.limbo = validLimboDepth(state.limbo);
  if (state.limbo) { state.dejavu = null; state.lucid = evilLucidOnly(state.lucid); } // 規格 EnforceGameRules
  // 靈薄獄：難度換成 diffLimbo、帶深度（既視感與非惡清醒夢上面已清掉）；沒選＝不帶欄位（開局完全不變）
  const withLobby = (opts) => ({ ...opts, ...(state.dejavu ? { dejavu: state.dejavu } : {}), ...(state.lucid.length ? { lucidDreams: state.lucid.slice() } : {}), ...(state.limbo ? { difficulty: LIMBO_DIFFICULTY, limbo: state.limbo } : {}) });
  const startBlocked = () => !!limboStartError(state.limbo, state.lucid);
  const select = selectScreen({ ...ctx, actions: { ...actions, newRun: (opts) => { if (!startBlocked()) actions.newRun(withLobby(opts)); } } }, state);
  const canTutorial = typeof actions.startTutorial === "function"; // TODO(教學)：session 有教學入口後由 main.js 提供 actions.startTutorial，按鈕就會自動啟用
  const node = el(`
    <div class="lobby-screen">
      <div class="lobby-top">
        <div class="lobby-title"><h1>${esc(t("ui.lobby"))}</h1><small>${esc(t("ui.lobby.sub"))}</small></div>
        <div class="lobby-party panel">
          <div class="party-label">${esc(t("ui.lobby.party"))} <b>1 / 4</b></div>
          <div class="party-seats">
            <div class="seat you"><span class="seat-dot"></span>${esc(t("ui.lobby.you"))}<em>${esc(t("ui.lobby.host"))}</em></div>
            ${[1, 2, 3].map(() => `<div class="seat empty">${esc(t("ui.lobby.emptySeat"))}</div>`).join("")}
          </div>
          <div class="party-actions">
            <!-- TODO(多人)：建立房間／加入房間（房間碼）、準備、房主開始；見 docs/MULTIPLAYER_HANDOFF.md 第 4 階段 -->
            <button class="btn small" data-mp="create" disabled>${esc(t("ui.lobby.mpCreate"))}</button>
            <button class="btn small" data-mp="join" disabled>${esc(t("ui.lobby.mpJoin"))}</button>
            <small>${esc(t("ui.lobby.mpSoon"))}</small>
          </div>
        </div>
      </div>
      <div class="lobby-body">
        <div class="lobby-main"></div>
        <div class="lobby-side panel">
          <h3>${esc(t("ui.dejavu"))} <em class="free-tag">${esc(t("ui.dejavu.free"))}</em></h3>
          <div class="note">${esc(t("ui.dejavu.hint"))}</div>
          <div class="dejavu-current"></div>
          <div class="dejavu-buttons">
            <button class="btn small" data-a="dejavu">${esc(t("ui.dejavu.pick"))}</button>
            <button class="btn small ghost" data-a="dejavuClear">${esc(t("ui.dejavu.clear"))}</button>
          </div>
          <div class="lobby-sep"></div>
          <h3 class="limbo-h">${esc(t("limbo.title"))}</h3>
          <div class="note">${esc(t("limbo.hint"))}</div>
          <div class="limbo-box"></div>
          <div class="lobby-sep"></div>
          <h3>${esc(t("ui.lucid"))}</h3>
          <div class="lucid-summary"></div>
          <div class="dejavu-buttons">
            <button class="btn small" data-a="lucid">${esc(t("ui.lucid.pick"))}</button>
            <button class="btn small ghost" data-a="lucidClear">${esc(t("ui.lucid.clear"))}</button>
          </div>
          <div class="lobby-sep"></div>
          <button class="btn small ghost" data-a="tutorial" ${canTutorial ? "" : `disabled title="${esc(t("ui.lobby.tutorialSoon"))}"`}>${esc(t("ui.lobby.tutorial"))}</button>
        </div>
      </div>
    </div>`);
  node.querySelector(".lobby-main").appendChild(select); // 整個選角節點搬進來（它的按鈕在點擊時才查自己的子元素，不能拆開）；全螢幕外框由 CSS 取消

  const current = node.querySelector(".dejavu-current");
  const paintCurrent = () => {
    const def = state.dejavu ? content.get(state.dejavu) : null;
    current.innerHTML = def
      ? `<div class="dejavu-chip r-${rarityOf(def)}">${iconImg(def, "big")}<div><b>${esc(t(def.nameKey))}</b><small>${esc(t(def.kind === "skill" ? "item.skill" : "item.essence"))}・${esc(t("rarity." + rarityOf(def)))}</small></div></div>`
      : `<div class="dejavu-chip empty">${iconImg(null, "big")}<div><b>${esc(t("ui.dejavu.none"))}</b></div></div>`;
    node.querySelector('[data-a="dejavuClear"]').disabled = !def;
    node.querySelector('[data-a="dejavu"]').disabled = !!state.limbo; // 規格：靈薄獄不能用既視感
    node.querySelector('[data-a="dejavu"]').title = state.limbo ? t("limbo.dejavuOff") : "";
  };
  paintCurrent();
  node.querySelector('[data-a="dejavu"]').onclick = () => { audio.ui("open"); openDejavuWindow(ctx, state, paintCurrent); };
  node.querySelector('[data-a="dejavuClear"]').onclick = () => { audio.ui("click"); state.dejavu = null; paintCurrent(); };
  const lucidBox = node.querySelector(".lucid-summary");
  const paintLucid = () => { lucidBox.innerHTML = lucidSummaryHtml(state); node.querySelector('[data-a="lucidClear"]').disabled = !state.lucid.length; paintLimbo(); };
  // 靈薄獄小卡：深度按鈕、紀錄、懲罰、開局條件；「出發」在條件不合時停用
  const limboBox = node.querySelector(".limbo-box");
  const goBtn = select.querySelector('[data-a="go"]');
  const paintLimbo = () => {
    const heroId = state.heroId ?? content.all("hero").find((h) => !h.unavailable).id;
    limboBox.innerHTML = limboCardHtml(state, { heroName: t(content.get(heroId).nameKey), record: limboRecordOf(loadProfile(), heroId) });
    limboBox.querySelectorAll(".limbo-depth").forEach((b) => b.onclick = () => {
      audio.ui("click");
      state.limbo = validLimboDepth(Number(b.dataset.depth));
      if (state.limbo) { state.dejavu = null; state.lucid = evilLucidOnly(state.lucid); }
      paintCurrent(); paintLucid();
      select.repaintDifficulty?.(); // 難度欄換成靈薄獄（src/ui/screen_select.js）
    });
    const err = limboStartError(state.limbo, state.lucid);
    if (goBtn) { goBtn.disabled = !!err; goBtn.title = err ? limboBox.querySelector(".limbo-need")?.textContent ?? "" : ""; }
  };
  paintLucid();
  node.querySelector('[data-a="lucid"]').onclick = () => { audio.ui("open"); openLucidWindow(ctx, state, paintLucid, { evilOnly: !!state.limbo }); };
  node.querySelector('[data-a="lucidClear"]').onclick = () => { audio.ui("click"); state.lucid = []; paintLucid(); };
  if (canTutorial) node.querySelector('[data-a="tutorial"]').onclick = () => { audio.ui("start"); actions.startTutorial(); };
  hoverSounds(node.querySelector(".lobby-side"), audio);
  return node;
}

/** 既視感視窗：記憶、精華兩組（各依稀有度排序），點選＝選取，再點同一件＝取消（規格）。右邊是選中物品的說明卡。 */
function openDejavuWindow({ content, audio }, state, onChange) {
  const pool = dejavuPool(content);
  const tile = (def) => `<div class="dv-item r-${rarityOf(def)} ${state.dejavu === def.id ? "on" : ""}" data-id="${def.id}" title="${esc(t(def.nameKey))}">${iconImg(def)}<span>${esc(t(def.nameKey))}</span></div>`;
  const group = (key, list) => `<div class="dv-group"><div class="sb-head">${esc(t(key))}<span>${list.length}</span></div><div class="dv-grid">${list.map(tile).join("")}</div></div>`;
  const host = el(`
    <div class="star-board-host dejavu-host">
      <div class="dejavu-window panel">
        <div class="sb-top"><h2>${esc(t("ui.dejavu"))}</h2><span class="sb-hint">${esc(t("ui.dejavu.hint"))}</span><button class="btn small primary" data-a="done">${esc(t("ui.dejavu.done"))}</button></div>
        <div class="dv-body">
          <div class="dv-lists" data-keep-scroll="dejavu">${group("ui.dejavu.skills", pool.skills)}${group("ui.dejavu.essences", pool.essences)}</div>
          <div class="dv-detail"></div>
        </div>
      </div>
    </div>`);
  document.body.appendChild(host);
  const detail = host.querySelector(".dv-detail");
  const paintDetail = () => { detail.innerHTML = state.dejavu ? itemCard(content, dejavuEntry(content, state.dejavu)) : `<div class="note">${esc(t("ui.dejavu.detailEmpty"))}</div>`; };
  paintDetail();
  host.querySelectorAll(".dv-item").forEach((n) => n.onclick = () => {
    audio.ui("click");
    state.dejavu = state.dejavu === n.dataset.id ? null : n.dataset.id; // 規格：同一項點兩次＝取消
    host.querySelectorAll(".dv-item").forEach((m) => m.classList.toggle("on", m.dataset.id === state.dejavu));
    paintDetail();
    onChange();
  });
  const close = () => { audio.ui("close"); host.remove(); window.removeEventListener("keydown", onKey, true); onChange(); };
  const onKey = (ev) => { if (ev.code === "Escape") { ev.stopPropagation(); close(); } };
  window.addEventListener("keydown", onKey, true);
  host.querySelector('[data-a="done"]').onclick = close;
  host.onclick = (ev) => { if (ev.target === host) close(); };
  hoverSounds(host, audio, ".dv-item, button");
}
