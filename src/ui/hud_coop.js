// 多人的 HUD：隊友框（暱稱、等級、生命、倒地）、房間碼、畫面上方的橫幅（過房提案、等隊友、連線狀態、自己倒地、房主選路中、略過演出的票數）、
// 聊天（按 T 開啟、Enter 送出、Esc 取消；訊息幾秒後淡出；加入、掉線等系統訊息也顯示在這裡）。
// 樣式沿用 HUD 的元件（.hp-bar、.prompt-line、.prompt-keys、.kbd；新增的在 style.css「多人 HUD」一段），文字在 locale.js（mp.*）。
// 資料來源：session.coopInfo()（src/net/mp_session.js 的替身才有；單人沒有 → 整層隱藏）＋ session.world（heroes、party）。
// 呼叫者：src/ui/ui.js updateCoop（每幀）。

import { t } from "../content/locale.js";
import { el, esc, fmt } from "./dom.js";
import { KEY_LABELS } from "../input/input.js";

const CHAT_SHOW_MS = 9000; // 一則訊息顯示多久
const CHAT_KEEP = 8; // 輸入時最多顯示幾則

export function createCoopHud() {
  let root = null, partyKey = "", bannerKey = "";
  let chat = null, chatOpen = false, activeSession = null; // chat＝{ log, input, hint }
  const lines = []; // { node, at }

  /** 聊天的按鍵：T 開啟、Enter 送出、Esc 取消。開著的時候按鍵不會傳到遊戲。 */
  window.addEventListener("keydown", (ev) => {
    if (!activeSession?.chat || !chat) return;
    if (chatOpen) {
      ev.stopPropagation();
      if (ev.code === "Enter" || ev.code === "NumpadEnter") { const text = chat.input.value; chat.input.value = ""; if (text.trim()) activeSession.chat.send(text); closeChat(); ev.preventDefault(); }
      else if (ev.code === "Escape") { chat.input.value = ""; closeChat(); ev.preventDefault(); }
      return;
    }
    const typing = document.activeElement && ["INPUT", "TEXTAREA"].includes(document.activeElement.tagName);
    if (ev.code === "KeyT" && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !typing) { openChat(); ev.preventDefault(); ev.stopPropagation(); }
  }, true);
  window.addEventListener("keyup", (ev) => { if (chatOpen) ev.stopPropagation(); }, true);
  function openChat() { chatOpen = true; chat.input.classList.remove("hidden"); chat.hint.classList.add("hidden"); chat.input.focus(); repaintChat(); }
  function closeChat() { chatOpen = false; chat.input.classList.add("hidden"); chat.hint.classList.remove("hidden"); chat.input.blur(); repaintChat(); }
  function repaintChat() {
    const now = performance.now();
    lines.forEach((l, i) => l.node.classList.toggle("old", chatOpen ? i < lines.length - CHAT_KEEP : now - l.at > CHAT_SHOW_MS || i < lines.length - 3));
  }
  function addChat(msg) {
    const who = msg.name || fmt(t("mp.hud.player"), { n: (msg.seat ?? 0) + 1 });
    const node = msg.system ? el(`<div class="line sys">${esc(fmt(t(`mp.chat.${msg.system}`), { who }))}</div>`) : el(`<div class="line"><b>${esc(who)}</b>${esc(msg.text ?? "")}</div>`);
    chat.log.appendChild(node);
    lines.push({ node, at: performance.now() });
    while (lines.length > 30) lines.shift().node.remove();
  }
  const mates = new Map(); // 座位 → { fill, lv, node, tag }

  function build() {
    root = el(`<div id="hud-coop" class="hud-layer"><div class="coop-party"><div class="coop-room"></div><div class="coop-mates"></div></div><div class="coop-banner hidden"></div>
      <div class="coop-chat"><div class="log"></div><input class="mp-input hidden" maxlength="120" placeholder="${esc(t("mp.chat.placeholder"))}"><div class="hint"><span class="kbd">T</span>${esc(t("mp.chat.hint"))}</div></div></div>`);
    document.body.appendChild(root);
    chat = { log: root.querySelector(".coop-chat .log"), input: root.querySelector(".coop-chat input"), hint: root.querySelector(".coop-chat .hint") };
  }

  /** 隊友框：名單變了才重建，其餘每幀只更新數字與血條。 */
  function paintParty(info, world) {
    const party = world?.party ?? [], heroes = world?.heroes ?? [];
    const others = heroes.map((h, i) => ({ h, i })).filter((x) => x.i !== info.seat && x.h && !x.h.left); // 離開這一局的人不顯示
    const key = `${info.room}|${others.map((x) => `${x.i}:${party[x.i]?.name ?? ""}`).join(",")}`;
    const box = root.querySelector(".coop-mates");
    if (key !== partyKey) {
      partyKey = key;
      root.querySelector(".coop-room").textContent = info.room ? fmt(t("mp.hud.room"), { room: info.room }) : "";
      box.innerHTML = "";
      mates.clear();
      for (const { i } of others) {
        const node = el(`<div class="coop-mate"><div class="who"><b>${esc(party[i]?.name || t("mp.lobby.noName"))}</b><span><em></em><small class="lv"></small></span></div><div class="hp-bar"><div class="fill"></div></div></div>`);
        box.appendChild(node);
        mates.set(i, { node, fill: node.querySelector(".fill"), lv: node.querySelector(".lv"), tag: node.querySelector("em") });
      }
    }
    for (const { h, i } of others) {
      const m = mates.get(i);
      if (!m) continue;
      const down = !!h.knockedOut || h.alive === false;
      m.fill.style.width = `${Math.max(0, Math.min(100, down ? 0 : (h.hp / Math.max(1, h.maxHp)) * 100))}%`;
      m.lv.textContent = fmt(t("mp.hud.level"), { n: h.level ?? 1 });
      m.tag.textContent = h.away ? t("mp.hud.away") : down ? t("mp.hud.down") : "";
      m.node.classList.toggle("down", down || !!h.away);
    }
  }

  /** 橫幅：一次只顯示最重要的一則。回傳 { key, html }；沒有＝null。 */
  function bannerFor(info, session) {
    const line = (text, cls = "") => `<div class="prompt-line ${cls}">${text}</div>`;
    const keys = (pairs) => `<div class="prompt-keys">${pairs.map(([k, label]) => `<span><span class="kbd">${esc(k)}</span>${esc(label)}</span>`).join("")}</div>`;
    if (info.net?.error) return { key: `err${info.net.error}`, html: line(esc(fmt(t("mp.hud.netError"), { why: info.net.error })), "warn") };
    if (info.denied) return { key: "denied", html: line(esc(t("mp.hud.denied")), "warn") };
    if (info.role === "client" && info.status === "connecting") return { key: "conn", html: line(esc(t("mp.hud.connecting"))) };
    if (info.role === "client" && info.silentMs > 3000) return { key: "silent", html: line(esc(t("mp.hud.hostSilent")), "warn") };
    if (info.role === "client" && session.view === "map") return { key: "hostmap", html: line(esc(t("mp.hud.hostChoosing"))) };
    const tr = info.travel;
    if (tr?.waiting?.length) {
      const names = tr.waiting.map((i) => session.world?.party?.[i]?.name || fmt(t("mp.hud.player"), { n: i + 1 })).join("、");
      return { key: `wait${names}`, html: line(esc(fmt(t("mp.hud.travelWaiting"), { who: names }))) };
    }
    if (tr) {
      const mine = tr.ready.includes(info.seat);
      return { key: `tr${tr.seconds}${mine}${tr.ready.length}`, html: line(`${esc(t("mp.hud.travel"))} <b>${tr.seconds}</b>`) + keys(mine ? [[KEY_LABELS.dismantle, t("mp.hud.cancel")]] : [[KEY_LABELS.interact, t("mp.hud.ready")], [KEY_LABELS.dismantle, t("mp.hud.cancel")]]) };
    }
    const cs = session.world?.cutscene;
    if (cs?.votes?.length && !cs.skipped) return { key: `vote${cs.votes.length}/${cs.need}`, html: line(`${esc(t("mp.hud.skipVote"))} <b>${cs.votes.length} / ${cs.need}</b>`) + keys([[KEY_LABELS.interact, t("mp.hud.skip")]]) };
    const me = session.world?.heroes?.[info.seat];
    if (me?.knockedOut) return { key: "down", html: line(esc(t("mp.hud.youDown")), "warn") };
    if (info.role === "host" && info.rate !== null && info.rate < 50) return { key: `slow${Math.round(info.rate / 5)}`, html: line(esc(fmt(t("mp.hud.hostSlow"), { n: Math.round(info.rate) })), "warn") };
    return null;
  }

  return {
    /** 聊天輸入框開著（主程式用來停用遊戲輸入、不要把 Esc 當成暫停）。 */
    get chatOpen() { return chatOpen; },
    /** session：主程式目前的 session（多人時是替身）。active：正在遊戲中（不是標題、大廳）。 */
    update(session, active) {
      const info = active ? session.coopInfo?.() : null;
      activeSession = info ? session : null;
      if (!info) { if (root) root.style.display = "none"; if (chatOpen) closeChat(); return; }
      if (!root) build();
      root.style.display = "";
      for (const msg of session.chat?.take() ?? []) addChat(msg);
      repaintChat();
      const inRoom = session.view === "room" && !!session.world;
      root.querySelector(".coop-party").style.display = inRoom ? "" : "none";
      if (inRoom) paintParty(info, session.world);
      const banner = root.querySelector(".coop-banner"), b = bannerFor(info, session);
      banner.classList.toggle("hidden", !b);
      if (b && b.key !== bannerKey) banner.innerHTML = b.html;
      bannerKey = b?.key ?? "";
    },
  };
}
