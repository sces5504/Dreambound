// 大廳（標題 → 大廳 → 開局）：規格 CONTROL_AND_LOBBY.md「主選單 → 大廳 → 開局」。
// 中間沿用選角面板（src/ui/screen_select.js：角色、起始配裝、難度、幻膚、星座、種子、出發），這裡只加外框：
//   上方：大廳標題＋隊伍區（多人入口的空位：建立／加入房間先停用，之後多人框架從這裡接，見 docs/MULTIPLAYER_HANDOFF.md）；
//   右側：既視感（開局帶一件記憶或精華，本作免費；清單與規則在 src/run/dejavu.js）、教學按鈕。標題旁的「？」＝大廳說明（src/ui/lobby_help.js）。
//   右側（既視感下面）：靈薄獄（選深度＝取代難度；卡片 src/ui/limbo_card.js，規則 src/run/limbo.js）、
//   清醒夢（開局前勾選任意數量，全部免費；視窗與小卡在 src/ui/lucid_window.js）。
//   選了靈薄獄：既視感停用並清掉、清醒夢只留「惡」、數量不等於深度時「出發」按鈕停用（規格 GameMod_Limbo 的開局條件）。
// 多人：難度、幻膚、種子、靈薄獄、清醒夢只有房主能選（使用者 2026-12-01；規格 CONTROL_AND_LOBBY）。房主一改就送給大家（hostSettings → mp.setSettings）；
//   客端的畫面照房主的設定顯示、這些控制項停用（state.hostLocked；自己原本的選擇先收在 state.ownSettings，離開房間時還原）。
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
import { featuresUnlocked } from "./feature_lock.js"; // 第一次玩：既視感、靈薄獄、清醒夢鎖住（開過一局就解鎖）
import { validLimboDepth, evilLucidOnly, limboStartError, limboRecordOf, LIMBO_DIFFICULTY } from "../run/limbo.js";
import { loadProfile, starsForRun } from "./star_board.js";
import { fmt } from "./dom.js";
import { mirageDefaultOn } from "../sim/mirage_skin.js";
import { helpButtonHtml, wireLobbyHelp } from "./lobby_help.js"; // 標題旁的「？」說明

/** 隊伍區：沒有房間時＝暱稱＋建立／加入；在房間裡＝座位（暱稱、角色、準備）＋房間碼＋邀請連結。 */
function partyHtml(content, mp, room) {
  if (!mp) return `<div class="party-label">${esc(t("ui.lobby.party"))} <b>1 / 4</b></div>`;
  // 空位：房主（或還沒有房間的人）點一下＝加入一位電腦隊友
  const addBot = `<button class="seat empty add-bot" data-mp="addBot" title="${esc(t("mp.lobby.addBotHint"))}">${esc(t("mp.lobby.addBot"))}</button>`;
  if (!room) {
    return `
      <div class="party-label">${esc(t("ui.lobby.party"))}</div>
      <div class="party-seats">${addBot}</div>
      <div class="party-actions">
        <input class="mp-input" data-mp="name" maxlength="12" placeholder="${esc(t("mp.lobby.name"))}" value="${esc(mp.name)}">
        <button class="btn small" data-mp="create">${esc(t("ui.lobby.mpCreate"))}</button>
        ${mp.saved() ? `<button class="btn small" data-mp="resume" title="${esc(t("mp.lobby.resumeHint"))}">${esc(fmt(t("mp.lobby.resume"), { n: mp.saved().players.length }))}</button>` : ""}
        <input class="mp-input code" data-mp="code" maxlength="4" inputmode="numeric" placeholder="${esc(t("mp.lobby.code"))}" value="${esc(mp.invitedCode ?? "")}">
        <button class="btn small" data-mp="join">${esc(t("ui.lobby.mpJoin"))}</button>
        <small>${esc(t("ui.lobby.mpSoon"))}</small>
      </div>`;
  }
  const seat = (s, i) => {
    const hero = s.heroId && content.has(s.heroId) ? t(content.get(s.heroId).nameKey) : t("mp.lobby.picking");
    if (s.bot) { // 電腦隊友：房主點座位換角色、按 × 移除；其他人只能看
      const body = `<span class="seat-dot"></span><span class="seat-name">${esc(s.name)}<small>${esc(hero)}</small></span><em>${esc(t("mp.lobby.botMark"))}</em>`;
      return room.role === "host" && !room.resuming
        ? `<div class="seat bot mine" data-bot="${i}" title="${esc(t("mp.lobby.botHint"))}">${body}<button class="seat-x" data-bot-remove="${i}" title="${esc(t("mp.lobby.botRemove"))}">×</button></div>`
        : `<div class="seat bot">${body}</div>`;
    }
    const mark = s.host ? `<em>${esc(t("ui.lobby.host"))}</em>` : s.absent ? `<em class="wait">${esc(t("mp.lobby.absent"))}</em>` : `<em class="${s.ready ? "ok" : "wait"}">${esc(t(s.ready ? "mp.lobby.readyMark" : "mp.lobby.notReady"))}</em>`;
    return `<div class="seat ${i === room.you ? "you" : ""}"><span class="seat-dot"></span><span class="seat-name">${esc(s.name || t("mp.lobby.noName"))}<small>${esc(hero)}</small></span>${mark}</div>`;
  };
  const canAdd = room.role === "host" && !room.resuming;
  const empty = Array.from({ length: Math.max(0, room.max - room.seats.length) }, (_, k) => (canAdd && k === 0 ? addBot : `<div class="seat empty">${esc(t("ui.lobby.emptySeat"))}</div>`)).join("");
  const status = room.error ? `✕ ${room.error}` : room.denied ? t(`mp.lobby.denied.${room.denied}`) : room.net !== "connected" && room.net !== "waiting" ? t(`mp.net.${room.net}`)
    : room.role === "client" ? (room.you < 0 ? t("mp.lobby.joining") : room.ready ? t("mp.lobby.waitHost") : t("mp.lobby.hostSets"))
    : room.resuming ? t("mp.lobby.resuming") : room.seats.length < 2 ? t("mp.lobby.needTwo") : room.canStart ? "" : t("mp.lobby.waitAll");
  return `
    <div class="party-label">${esc(t("ui.lobby.party"))} <b>${room.seats.length} / ${room.max}</b></div>
    <div class="party-seats">${room.seats.map(seat).join("")}${empty}</div>
    <div class="party-actions">
      <span class="mp-code">${esc(t("mp.lobby.code"))} <b>${esc(room.code)}</b></span>
      <button class="btn small" data-mp="copy">${esc(t("mp.lobby.copy"))}</button>
      <button class="btn small ghost" data-mp="leave">${esc(t("mp.lobby.leave"))}</button>
      <small class="mp-status">${esc(status)}</small>
    </div>`;
}

/** 隊伍區的按鈕，與「出發」按鈕在多人時的文字與可不可以按。 */
function wireParty(node, ctx, mp, room, state) {
  if (!mp) return;
  const { content, audio } = ctx;
  const q = (name) => node.querySelector(`[data-mp="${name}"]`);
  const saveName = () => { const input = q("name"); if (input) mp.setName(input.value); };
  if (q("name")) q("name").onchange = saveName;
  if (q("create")) q("create").onclick = () => { audio.ui("click"); saveName(); mp.create(); };
  if (q("resume")) q("resume").onclick = () => { audio.ui("click"); saveName(); mp.create({ resume: true }); };
  if (q("join")) q("join").onclick = () => { audio.ui("click"); saveName(); mp.join(q("code").value); };
  if (q("leave")) q("leave").onclick = () => { audio.ui("click"); mp.leave(); };
  // 電腦隊友：點空位加入、點座位換角色、× 移除
  if (q("addBot")) q("addBot").onclick = () => { audio.ui("click"); saveName(); mp.addBot(); };
  node.querySelectorAll("[data-bot]").forEach((n) => { n.onclick = (ev) => { if (ev.target.closest("[data-bot-remove]")) return; audio.ui("click"); mp.cycleBot(Number(n.dataset.bot)); }; });
  node.querySelectorAll("[data-bot-remove]").forEach((n) => { n.onclick = () => { audio.ui("click"); mp.removeBot(Number(n.dataset.botRemove)); }; });
  if (q("copy")) q("copy").onclick = () => { audio.ui("click"); navigator.clipboard?.writeText(room.link).then(() => { q("copy").textContent = t("mp.lobby.copied"); }).catch(() => { window.prompt(t("mp.lobby.copy"), room.link); }); };
  if (!room) return;
  // 回報自己現在選的角色（起始配裝、星座在按準備／出發時再帶最新的）；房主另外回報全隊的設定
  const heroId = state.heroId ?? content.all("hero").find((h) => !h.unavailable)?.id;
  mp.setPick({ heroId, picks: { ...(state.picks ?? {}) }, stars: starsForRun(content, loadProfile(), heroId), dejavu: state.limbo ? null : state.dejavu ?? null });
}

/** 房主決定、全隊共用的設定（送給客端顯示；開局時用的也是房主這一份）。 */
const hostSettings = (state) => {
  const limbo = state.limbo ?? 0, difficulty = state.difficulty ?? "normal";
  return { difficulty, limbo, lucid: (state.lucid ?? []).slice(), mirageSkin: state.mirageSkin ?? mirageDefaultOn(limbo ? LIMBO_DIFFICULTY : difficulty), seed: state.seed };
};

/** 客端：畫面上的全隊設定換成房主的（自己原本選的先收起來，離開房間時還原）。 */
function followHost(state, room) {
  const guest = room?.role === "client";
  const KEYS = ["difficulty", "limbo", "lucid", "mirageSkin", "seed"];
  if (guest && !state.ownSettings) state.ownSettings = Object.fromEntries(KEYS.map((k) => [k, state[k]]));
  if (!guest && state.ownSettings) { Object.assign(state, state.ownSettings); delete state.ownSettings; }
  state.hostLocked = guest;
  if (!guest || !room.settings || room.settings.difficulty === undefined) return;
  for (const k of KEYS) state[k] = Array.isArray(room.settings[k]) ? room.settings[k].slice() : room.settings[k];
}

export function lobbyScreen(ctx, state) {
  const { content, audio, actions } = ctx;
  // 多人（actions.mp＝大廳控制器 src/net/mp_boot.js；room＝目前所在的房間，null＝沒有）：「出發」按鈕變成房主的「全隊出發」或客端的「準備」
  const mp = actions.mp ?? null, room = mp?.info() ?? null;
  const guest = room?.role === "client"; // 客端：全隊的設定跟著房主，不能自己改
  followHost(state, room);
  if (state.dejavu && !isDejavuItem(content, state.dejavu)) state.dejavu = null;
  // 第一次玩（還沒開過任何一局）：既視感、靈薄獄、清醒夢鎖住並清空（客端的靈薄獄／清醒夢是房主的設定，照房主）
  const locked = !featuresUnlocked();
  if (locked) { state.dejavu = null; if (!guest) { state.lucid = []; state.limbo = 0; } }
  const lockNote = locked ? `<div class="note feature-lock">🔒 ${esc(t("ui.feature.locked"))}</div>` : "";
  // 選角面板的「出發」照舊呼叫 actions.newRun；這裡補上既視感（不改 screen_select.js）
  state.lucid = validLucid(state.lucid);
  state.limbo = validLimboDepth(state.limbo);
  if (state.limbo) { state.dejavu = null; state.lucid = evilLucidOnly(state.lucid); } // 規格 EnforceGameRules
  // 靈薄獄：難度換成 diffLimbo、帶深度（既視感與非惡清醒夢上面已清掉）；沒選＝不帶欄位（開局完全不變）
  const withLobby = (opts) => ({ ...opts, ...(state.dejavu ? { dejavu: state.dejavu } : {}), ...(state.lucid.length ? { lucidDreams: state.lucid.slice() } : {}), ...(state.limbo ? { difficulty: LIMBO_DIFFICULTY, limbo: state.limbo } : {}) });
  const startBlocked = () => !!limboStartError(state.limbo, state.lucid);
  const pushSettings = () => { if (room?.role === "host") mp.setSettings(hostSettings(state)); }; // 房主：設定一改就送給大家（其他人的準備會被清掉）
  const pickOf = (opts) => ({ heroId: opts.heroId, picks: opts.picks, stars: opts.stars, dejavu: state.limbo ? null : state.dejavu ?? null });
  const go = (opts) => {
    if (!room) { if (!startBlocked()) actions.newRun(withLobby(opts)); return; }
    if (room.role === "client") mp.toggleReady(pickOf(opts));
    else if (!startBlocked()) mp.start(withLobby(opts));
  };
  const select = selectScreen({ ...ctx, actions: { ...actions, hasContinue: room ? () => false : actions.hasContinue, newRun: go, settingsChanged: pushSettings } }, state);
  const canTutorial = typeof actions.startTutorial === "function"; // TODO(教學)：session 有教學入口後由 main.js 提供 actions.startTutorial，按鈕就會自動啟用
  const node = el(`
    <div class="lobby-screen">
      <div class="lobby-top">
        <div class="lobby-title"><div class="lobby-title-row"><h1>${esc(t("ui.lobby"))}</h1>${helpButtonHtml()}</div><small>${esc(t("ui.lobby.sub"))}</small></div>
        <div class="lobby-party panel" data-tour="party">${partyHtml(content, mp, room)}</div>
      </div>
      <div class="lobby-body">
        <div class="lobby-main"></div>
        <div class="lobby-side panel"><div class="lobby-side-scroll" data-keep-scroll="lobbySide">
          <div data-tour="dejavu" class="${locked ? "is-locked" : ""}"><h3>${esc(t("ui.dejavu"))}</h3>
          <div class="note">${esc(t("ui.dejavu.hint"))}</div>${lockNote}
          <div class="dejavu-current"></div>
          <div class="dejavu-buttons">
            <button class="btn small" data-a="dejavu">${esc(t("ui.dejavu.pick"))}</button>
            <button class="btn small ghost" data-a="dejavuClear">${esc(t("ui.dejavu.clear"))}</button>
          </div></div>
          <div class="lobby-sep"></div>
          ${guest ? `<div class="note host-only">${esc(t("mp.lobby.hostOnly"))}</div>` : ""}
          <div data-tour="limbo" class="${locked && !guest ? "is-locked" : ""}"><h3 class="limbo-h">${esc(t("limbo.title"))}</h3>
          <div class="note">${esc(t("limbo.hint"))}</div>${guest ? "" : lockNote}
          <div class="limbo-box"></div></div>
          <div class="lobby-sep"></div>
          <div data-tour="lucid" class="${locked && !guest ? "is-locked" : ""}"><h3>${esc(t("ui.lucid"))}</h3>${guest ? "" : lockNote}
          <div class="lucid-summary"></div>
          <div class="dejavu-buttons">
            <button class="btn small" data-a="lucid">${esc(t("ui.lucid.pick"))}</button>
            <button class="btn small ghost" data-a="lucidClear">${esc(t("ui.lucid.clear"))}</button>
          </div></div>
          <div class="lobby-sep"></div>
          <button class="btn small ghost" data-a="tutorial" ${canTutorial ? "" : `disabled title="${esc(t("ui.lobby.tutorialSoon"))}"`}>${esc(t("ui.lobby.tutorial"))}</button>
        </div></div>
      </div>
    </div>`);
  wireParty(node, ctx, mp, room, state);
  node.querySelector(".lobby-main").appendChild(select); // 整個選角節點搬進來（它的按鈕在點擊時才查自己的子元素，不能拆開）；全螢幕外框由 CSS 取消

  const current = node.querySelector(".dejavu-current");
  const paintCurrent = () => {
    const def = state.dejavu ? content.get(state.dejavu) : null;
    current.innerHTML = def
      ? `<div class="dejavu-chip r-${rarityOf(def)}">${iconImg(def, "big")}<div><b>${esc(t(def.nameKey))}</b><small>${esc(t(def.kind === "skill" ? "item.skill" : "item.essence"))}・${esc(t("rarity." + rarityOf(def)))}</small></div></div>`
      : `<div class="dejavu-chip empty">${iconImg(null, "big")}<div><b>${esc(t("ui.dejavu.none"))}</b></div></div>`;
    node.querySelector('[data-a="dejavuClear"]').disabled = !def;
    node.querySelector('[data-a="dejavu"]').disabled = !!state.limbo || locked; // 規格：靈薄獄不能用既視感；第一次玩鎖住
    node.querySelector('[data-a="dejavu"]').title = state.limbo ? t("limbo.dejavuOff") : "";
  };
  paintCurrent();
  node.querySelector('[data-a="dejavu"]').onclick = () => { audio.ui("open"); openDejavuWindow(ctx, state, paintCurrent); };
  node.querySelector('[data-a="dejavuClear"]').onclick = () => { audio.ui("click"); state.dejavu = null; paintCurrent(); };
  const lucidBox = node.querySelector(".lucid-summary");
  const paintLucid = () => { lucidBox.innerHTML = lucidSummaryHtml(state); node.querySelector('[data-a="lucidClear"]').disabled = guest || !state.lucid.length; paintLimbo(); };
  // 靈薄獄小卡：深度按鈕、紀錄、懲罰、開局條件；「出發」在條件不合時停用
  const limboBox = node.querySelector(".limbo-box");
  const goBtn = select.querySelector('[data-a="go"]');
  const paintLimbo = () => {
    const heroId = state.heroId ?? content.all("hero").find((h) => !h.unavailable).id;
    limboBox.innerHTML = limboCardHtml(state, { heroName: t(content.get(heroId).nameKey), record: limboRecordOf(loadProfile(), heroId) });
    limboBox.querySelectorAll(".limbo-depth").forEach((b) => {
      b.disabled = guest || locked; // 多人：只有房主能選；第一次玩鎖住
      b.onclick = () => {
        audio.ui("click");
        state.limbo = validLimboDepth(Number(b.dataset.depth));
        if (state.limbo) { state.dejavu = null; state.lucid = evilLucidOnly(state.lucid); }
        paintCurrent(); paintLucid();
        select.repaintDifficulty?.(); // 難度欄換成靈薄獄（src/ui/screen_select.js）
        pushSettings();
      };
    });
    paintGo();
  };
  /** 「出發」按鈕的文字與可不可以按：單人／房主要過靈薄獄的開局條件；房主另外要全員準備；客端的「準備」只看入座了沒。 */
  const paintGo = () => {
    if (!goBtn) return;
    const err = guest ? null : limboStartError(state.limbo, state.lucid);
    if (room) goBtn.textContent = room.role === "host" ? t(room.resuming ? "mp.lobby.resumeGo" : "mp.lobby.start") : t(room.ready ? "mp.lobby.unready" : "mp.lobby.ready");
    goBtn.disabled = guest ? room.you < 0 : !!err || (!!room && !room.canStart);
    goBtn.title = err ? limboBox.querySelector(".limbo-need")?.textContent ?? "" : "";
  };
  paintLucid();
  const lucidBtn = node.querySelector('[data-a="lucid"]'), lucidClear = node.querySelector('[data-a="lucidClear"]');
  lucidBtn.onclick = () => { audio.ui("open"); openLucidWindow(ctx, state, () => { paintLucid(); pushSettings(); }, { evilOnly: !!state.limbo }); };
  lucidClear.onclick = () => { audio.ui("click"); state.lucid = []; paintLucid(); pushSettings(); };
  if (guest || locked) { lucidBtn.disabled = lucidClear.disabled = true; } // 多人：清醒夢只有房主能選（已選的圖示滑過去看得到說明）
  pushSettings(); // 房主：剛建立房間／重畫時也報一次目前的設定
  if (canTutorial) node.querySelector('[data-a="tutorial"]').onclick = () => { audio.ui("start"); actions.startTutorial(); };
  wireLobbyHelp(node, ctx, canTutorial ? () => actions.startTutorial() : null);
  hoverSounds(node.querySelector(".lobby-side"), audio);
  return node;
}

/** 既視感視窗：記憶、精華兩組（各依稀有度排序），點選＝選取，再點同一件＝取消（規格）。右邊是選中物品的說明卡。 */
function openDejavuWindow({ content, audio, actions }, state, onChange) {
  if (state.previewing) document.querySelector(".pick-preview-close")?.click(); // 選配裝那邊正在播的預覽先關掉（同一個小框畫面）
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
  // 說明卡；選的是記憶就在下面（原本空著的地方）播預覽（使用者 2026-12-03；跟圖鑑同一個小框，main.js previewSkill）
  const paintDetail = () => {
    const def = state.dejavu ? content.get(state.dejavu) : null;
    const canPreview = def?.kind === "skill" && typeof actions?.previewSkill === "function";
    detail.innerHTML = def ? itemCard(content, dejavuEntry(content, state.dejavu)) + (canPreview ? `<div class="cx-preview"><span class="cx-preview-label">${esc(t("ui.select.preview"))}</span></div>` : "") : `<div class="note">${esc(t("ui.dejavu.detailEmpty"))}</div>`;
    if (canPreview) actions.previewSkill(def.id, detail.querySelector(".cx-preview")); else actions?.stopPreview?.();
  };
  paintDetail();
  host.querySelectorAll(".dv-item").forEach((n) => n.onclick = () => {
    audio.ui("click");
    state.dejavu = state.dejavu === n.dataset.id ? null : n.dataset.id; // 規格：同一項點兩次＝取消
    host.querySelectorAll(".dv-item").forEach((m) => m.classList.toggle("on", m.dataset.id === state.dejavu));
    paintDetail();
    onChange();
  });
  const close = () => { audio.ui("close"); actions?.stopPreview?.(); host.remove(); window.removeEventListener("keydown", onKey, true); onChange(); };
  const onKey = (ev) => { if (ev.code === "Escape") { ev.stopPropagation(); close(); } };
  window.addEventListener("keydown", onKey, true);
  host.querySelector('[data-a="done"]').onclick = close;
  host.onclick = (ev) => { if (ev.target === host) close(); };
  hoverSounds(host, audio, ".dv-item, button");
}
