// DOM 介面的總管：決定現在顯示哪個畫面（標題、大廳、地圖、結算、暫停），並每幀更新 HUD 與編輯配裝面板。
// 各畫面在 screen_*.js；HUD 在 hud.js；編輯面板在 edit_panel.js；技能／精華的圖示與說明卡在 item_view.js。
// 只讀 session 的狀態，按鈕呼叫 actions（由 main.js 提供）。文字一律從 locale 取。

import { titleScreen } from "./screen_title.js";
import { createCoopHud } from "./hud_coop.js";
import { lobbyScreen } from "./screen_lobby.js";
import { mapScreen } from "./screen_map.js";
import { resultsScreen } from "./screen_results.js";
import { pauseScreen } from "./screen_pause.js";
import { codexScreen, previewBar } from "./screen_codex.js";
import { profileScreen } from "./screen_profile.js";
import { createHud } from "./hud.js";
import { createEditPanel } from "./edit_panel.js";
import { setStatSource } from "./item_view.js";
import { installBadgeTips } from "./run_badges.js"; // 詛咒／清醒夢／靈薄獄徽章的滑過說明

export function createUi({ content, audio, actions }) {
  const root = document.getElementById("ui");
  const ctx = { content, audio, actions };
  installBadgeTips();
  const hud = createHud(ctx);
  const editPanel = createEditPanel(ctx);
  const coopHud = createCoopHud({ actions });
  const rollSeed = () => Math.floor(Math.random() * 99999); // 顯示層亂數（不影響模擬）
  const selectState = { seed: rollSeed() };
  const codexState = {};
  const profileState = {}; // 個人檔案選到的角色
  let screenKey = "";
  const scroll = {}; // 捲動區（data-keep-scroll 名稱）→ 上次的位置；離開圖鑑去看技能預覽再回來也保留

  /** 換畫面（同一個 key 不重建 DOM）。重建時保留各捲動區的位置（data-keep-scroll；例：圖鑑換選取不會跳回最上面）。 */
  function show(key, make) {
    if (screenKey === key) return;
    for (const el of root.querySelectorAll("[data-keep-scroll]")) scroll[el.dataset.keepScroll] = el.scrollTop;
    screenKey = key;
    root.innerHTML = "";
    const node = make?.();
    if (node) root.appendChild(node);
    for (const el of root.querySelectorAll("[data-keep-scroll]")) if (scroll[el.dataset.keepScroll] !== undefined) el.scrollTop = scroll[el.dataset.keepScroll];
  }

  return {
    title: (hasSave) => show(`title${hasSave}`, () => titleScreen(ctx, hasSave)),
    codex: () => show(`codex${codexState.tab}${codexState.sel}`, () => codexScreen({ ...ctx, actions: { ...actions, refresh: () => {} } }, codexState)),
    /** 個人檔案（screen_profile.js）：點角色換大張形象圖。 */
    profile: () => {
      const again = screenKey.startsWith("profile"); // 已經在個人檔案裡、只是換了角色：不重播進場動畫
      if (!again) profileState.heroId = undefined; // 從標題進來：先顯示最常玩的角色
      show(`profile${profileState.heroId ?? ""}`, () => { const node = profileScreen(ctx, profileState); node.classList.toggle("no-rise", again); return node; });
      screenKey = `profile${profileState.heroId ?? ""}`; // 建好才知道預設的角色：鍵對上，不再重建一次（點別的角色＝鍵變了＝重建）
    },
    /** 大廳（screen_lobby.js：選角面板＋既視感＋多人／教學空位）。 */
    lobby: () => {
      if (!screenKey.startsWith("lobby")) selectState.seed = rollSeed(); // 每次進大廳都重新骰種子（同一次開網頁連玩好幾局不會一直是同一張地圖、同樣的掉落）
      const again = screenKey.startsWith("lobby"); // 已經在大廳裡、只是重畫（換角色、多人的座位／準備／設定變了）：不要再播一次進場動畫
      show(`lobby${selectState.heroId ?? ""}${actions.mp?.key() ?? ""}`, () => { const node = lobbyScreen(ctx, selectState); node.classList.toggle("no-rise", again); return node; }); // 多人：房間狀態變了也重畫（座位、準備、連線狀態）
    },
    /** opts.picking：多人在出口選全隊的下一個房間（房間還在跑，地圖蓋在上面；src/ui/screen_map.js）。 */
    map: (run, opts) => show(`map${run.zoneId}${run.currentNode}${run.phase}${run.devFreeTravel ? 1 : 0}${run.devScout ? 1 : 0}${opts?.picking ? "pick" : ""}`, () => mapScreen(ctx, run, opts)),
    results: (run) => show("results", () => resultsScreen(ctx, run)),
    pause: (canRestart) => show(`pause${canRestart}`, () => pauseScreen(ctx, canRestart)),
    clearScreen: () => show("none", null),
    /** 狀態被外部改了（測試控制台），下一幀重建目前畫面。 */
    invalidate: () => { screenKey = ""; },
    /** 技能特效預覽時的頂部條（名稱＋返回圖鑑）。 */
    preview: (def) => show(`preview${def.id}`, () => previewBar(ctx, def)),
    /** 本 tick 的模擬事件給 HUD（精華觸發、持續性記憶觸發時圖示閃一下）。 */
    hudEvents: (events, world) => hud.handleEvents(events, world),
    updateHud(session, visible) {
      setStatSource(session.world?.hero ? { ...session.world.hero.stats, maxHp: session.world.hero.maxHp, baseMaxHp: session.world.hero.baseMaxHp } : null);
      hud.update(session, visible);
      if (session.requestEdit) { session.requestEdit = false; if (visible && !editPanel.isOpen) editPanel.toggle(true); } // 首領之魂：打開編輯面板選升級
      editPanel.update(session, visible);
    },
    /** 多人的 HUD（隊友框、橫幅；src/ui/hud_coop.js）。單人時 session 沒有 coopInfo → 不顯示。 */
    updateCoop: (session, active, project, extra) => coopHud.update(session, active, project, extra),
    get chatOpen() { return coopHud.chatOpen; },
    toggleEdit: (v) => editPanel.toggle(v),
    get editing() { return editPanel.isOpen; },
    get screenKey() { return screenKey; },
  };
}
