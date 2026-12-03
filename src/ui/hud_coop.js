// 多人的 HUD：隊友框（暱稱、等級、生命、倒地）、房間碼、畫面上方的橫幅（過房提案、等隊友、連線狀態、自己倒地、房主選路中、略過演出的票數）、
// 聊天（按 T 開啟、Enter 送出、Esc 取消；訊息幾秒後淡出；加入、掉線等系統訊息也顯示在這裡）。
// 樣式沿用 HUD 的元件（.hp-bar、.prompt-line、.prompt-keys、.kbd；新增的在 style.css「多人 HUD」一段），文字在 locale.js（mp.*）。
// 資料來源：session.coopInfo()（src/net/mp_session.js 的替身才有；單人沒有 → 整層隱藏）＋ session.world（heroes、party）。
// 呼叫者：src/ui/ui.js updateCoop（每幀）。

import { nodeRevealed } from "../run/map_fog.js";
import { t } from "../content/locale.js";
import { el, esc, fmt } from "./dom.js";
import { KEY_LABELS } from "../input/input.js";
import { fishScalesOf } from "../sim/lucid_dreams.js";

const CHAT_SHOW_MS = 9000; // 一則訊息顯示多久
const CHAT_KEEP = 8; // 輸入時最多顯示幾則

/** actions.toTitle：連不上房主、房主不見了的時候，橫幅上的「回到主畫面」按鈕用。 */
export function createCoopHud({ actions = null } = {}) {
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
    const node = msg.system ? el(`<div class="line sys">${esc(fmt(t(`mp.chat.${msg.system}`), { who, to: msg.to || fmt(t("mp.hud.player"), { n: (msg.toSeat ?? 0) + 1 }), amount: msg.amount ?? "", what: msg.currency ? t(msg.currency === "gold" ? "ui.gold" : "ui.dust") : "" }))}</div>`) : el(`<div class="line"><b>${esc(who)}</b>${esc(msg.text ?? "")}</div>`);
    chat.log.appendChild(node);
    lines.push({ node, at: performance.now() });
    while (lines.length > 30) lines.shift().node.remove();
  }
  const mates = new Map(); // 座位 → { fill, lv, node, tag }

  function build() {
    root = el(`<div id="hud-coop" class="hud-layer"><div class="coop-party"><div class="coop-room"></div><div class="coop-mates"></div></div><div class="coop-banner hidden"></div><div class="coop-tags"></div>
      <div class="coop-chat"><div class="log"></div><input class="mp-input hidden" maxlength="120" placeholder="${esc(t("mp.chat.placeholder"))}"><div class="hint"><span class="kbd">T</span>${esc(t("mp.chat.hint"))}</div></div></div>`);
    document.body.appendChild(root);
    root.querySelector(".coop-banner").addEventListener("click", (ev) => { if (ev.target.closest('[data-a="leave"]')) actions?.toTitle?.(); });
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
        const node = el(`<div class="coop-mate"><div class="who"><b>${esc(party[i]?.name || t("mp.lobby.noName"))}</b><span><em></em><small class="lv"></small></span></div><div class="hp-bar"><div class="fill"></div><div class="lost"></div></div></div>`);
        box.appendChild(node);
        mates.set(i, { node, fill: node.querySelector(".fill"), lost: node.querySelector(".lost"), lv: node.querySelector(".lv"), tag: node.querySelector("em") });
      }
    }
    for (const { h, i } of others) {
      const m = mates.get(i);
      if (!m) continue;
      const down = !!h.knockedOut || h.alive === false;
      const lost = fishScalesOf(world, h), full = Math.max(1, h.maxHp + lost); // 清醒夢「魚鱗」扣掉的最大生命：灰色段（同自己的血條）
      m.fill.style.width = `${Math.max(0, Math.min(100, down ? 0 : (h.hp / full) * 100))}%`;
      m.lost.style.width = `${(lost / full) * 100}%`;
      m.lv.textContent = fmt(t("mp.hud.level"), { n: h.level ?? 1 });
      m.tag.textContent = h.away ? t("mp.hud.away") : down ? t("mp.hud.down") : "";
      m.node.classList.toggle("down", down || !!h.away);
    }
  }

  /**
   * 名牌：隊友頭上的暱稱（倒地／失聯會註明）；隊友在畫面外時貼在畫面邊緣並加一個指向他的箭頭；別人保留的地上物品標「某某的」。
   * project(x, y)：世界座標 → 螢幕座標（renderer.worldToScreen）。
   */
  const tags = new Map(); // key → 節點
  function paintTags(info, world, project) {
    const layer = root.querySelector(".coop-tags"), seen = new Set();
    const place = (key, cls, html, sx, sy) => {
      let node = tags.get(key);
      if (!node) { node = el(`<div class="coop-tag"></div>`); layer.appendChild(node); tags.set(key, node); }
      if (node.dataset.h !== html) { node.innerHTML = html; node.dataset.h = html; }
      node.className = `coop-tag ${cls}`;
      node.style.left = `${Math.round(sx)}px`; node.style.top = `${Math.round(sy)}px`;
      seen.add(key);
    };
    if (project && world) {
      const party = world.party ?? [];
      world.heroes.forEach((h, i) => {
        if (i === info.seat || !h || h.left) return;
        const p = project(h.x, h.y - 1.5), name = esc(party[i]?.name || fmt(t("mp.hud.player"), { n: i + 1 }));
        const note = h.knockedOut ? `<small>${esc(t("mp.hud.down"))}</small>` : h.away ? `<small>${esc(t("mp.hud.away"))}</small>` : "";
        const m = 46, inside = p.x > p.left + m && p.x < p.right - m && p.y > p.top + m && p.y < p.bottom - m;
        if (inside) return place(`h${i}`, h.knockedOut || h.away ? "down" : "", `${name}${note}`, p.x, p.y);
        const cx = (p.left + p.right) / 2, cy = (p.top + p.bottom) / 2, ang = Math.atan2(p.y - cy, p.x - cx);
        const ex = Math.max(p.left + m, Math.min(p.right - m, p.x)), ey = Math.max(p.top + m + 30, Math.min(p.bottom - m, p.y));
        place(`h${i}`, "edge", `<i style="transform: rotate(${Math.round((ang * 180) / Math.PI) + 90}deg)">▲</i>${name}${note}`, ex, ey);
      });
      const myId = party[info.seat]?.id;
      for (const item of world.loot?.items ?? []) {
        if (!item.claim || item.claim === myId) continue;
        const owner = party.findIndex((x) => x.id === item.claim);
        if (owner < 0 || !world.heroes[owner] || world.heroes[owner].knockedOut || world.heroes[owner].away || world.heroes[owner].left) continue; // 保留的人不在了＝已經放開
        const p = project(item.x, item.y - 0.9);
        place(`i${item.uid}`, "item", esc(fmt(t("mp.hud.claimed"), { who: party[owner].name || fmt(t("mp.hud.player"), { n: owner + 1 }) })), p.x, p.y);
      }
    }
    for (const [key, node] of tags) if (!seen.has(key)) { node.remove(); tags.delete(key); }
  }

  /** 橫幅：一次只顯示最重要的一則。回傳 { key, html }；沒有＝null。 */
  function bannerFor(info, session, extra = null) {
    const line = (text, cls = "") => `<div class="prompt-line ${cls}">${text}</div>`;
    const keys = (pairs) => `<div class="prompt-keys">${pairs.map(([k, label]) => `<span><span class="kbd">${esc(k)}</span>${esc(label)}</span>`).join("")}</div>`;
    // 連不上／房主不見了：給一顆「回到主畫面」（不然會一直卡在這裡；使用者 2026-12-01）
    const leave = `<div class="prompt-keys"><button class="btn small" data-a="leave">${esc(t("mp.hud.leave"))}</button></div>`;
    if (info.net?.error) return { key: `err${info.net.error}`, html: line(esc(fmt(t("mp.hud.netError"), { why: info.net.error })), "warn") + leave };
    if (info.denied) return { key: "denied", html: line(esc(t("mp.hud.denied")), "warn") + leave };
    if (info.role === "client" && info.status === "connecting") return { key: "conn", html: line(esc(t("mp.hud.connecting"))) + leave };
    if (info.role === "client" && info.silentMs > 3000) return { key: "silent", html: line(esc(t("mp.hud.hostSilent")), "warn") + leave };
    if (info.role === "client" && session.view === "map") return { key: "hostmap", html: line(esc(t("mp.hud.hostChoosing"))) };
    const tr = info.travel;
    if (tr?.waiting?.length) {
      const names = tr.waiting.map((i) => session.world?.party?.[i]?.name || fmt(t("mp.hud.player"), { n: i + 1 })).join("、");
      return { key: `wait${names}`, html: line(esc(fmt(t("mp.hud.travelWaiting"), { who: names }))) };
    }
    if (tr) {
      const mine = tr.ready.includes(info.seat);
      // 提案帶目的地：「某某要帶全隊前往『戰鬥』」（還沒揭露的節點＝未知）；出口沒有得選（下一區、裂隙）＝「即將全隊離開房間」
      const run = session.run, dest = Number.isInteger(tr.dest) ? run?.map?.nodes?.[tr.dest] : null;
      const where = dest ? t(nodeRevealed(run, tr.dest) ? `node.${dest.type}` : "node.unknown") : null;
      const who = session.world?.party?.[tr.by]?.name || fmt(t("mp.hud.player"), { n: tr.by + 1 });
      const title = where ? fmt(t("mp.hud.travelTo"), { who, where }) : t("mp.hud.travel");
      const count = fmt(t("mp.hud.readyCount"), { n: tr.ready.length, m: (tr.need ?? tr.ready).length }); // 「x／y 人準備」
      return { key: `tr${tr.seconds}${mine}${tr.ready.length}${tr.dest}`, html: line(`${esc(title)} <b>${tr.seconds}</b>　${esc(count)}`) + keys(mine ? [[KEY_LABELS.dismantle, t("mp.hud.cancel")]] : [[KEY_LABELS.interact, t("mp.hud.ready")], [KEY_LABELS.dismantle, t("mp.hud.cancel")]]) };
    }
    const cs = session.world?.cutscene;
    if (cs?.votes?.length && !cs.skipped) return { key: `vote${cs.votes.length}/${cs.need}`, html: line(`${esc(t("mp.hud.skipVote"))} <b>${cs.votes.length} / ${cs.need}</b>`) + keys([[KEY_LABELS.interact, t("mp.hud.skip")]]) };
    const me = session.world?.heroes?.[info.seat];
    if (me?.knockedOut) { // 倒地：鏡頭跟著隊友（主程式算好 extra.spectating）；多位隊友時提示可以切換
      const sp = extra?.spectating;
      const watch = sp ? line(esc(fmt(t("mp.hud.spectating"), { who: sp.name || t("mp.lobby.noName") }))) + (sp.count > 1 ? keys([["A / D", t("mp.hud.spectateSwitch")]]) : "") : "";
      return { key: `down${sp?.name ?? ""}${sp?.count ?? 0}`, html: line(esc(t("mp.hud.youDown")), "warn") + watch };
    }
    if (info.role === "host" && info.rate !== null && info.rate < 50) return { key: `slow${Math.round(info.rate / 5)}`, html: line(esc(fmt(t("mp.hud.hostSlow"), { n: Math.round(info.rate) })), "warn") };
    return null;
  }

  return {
    /** 聊天輸入框開著（主程式用來停用遊戲輸入、不要把 Esc 當成暫停）。 */
    get chatOpen() { return chatOpen; },
    /** session：主程式目前的 session（多人時是替身）。active：正在遊戲中（不是標題、大廳）。 */
    update(session, active, project = null, extra = null) {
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
      paintTags(info, inRoom ? session.world : null, project);
      const banner = root.querySelector(".coop-banner"), b = bannerFor(info, session, extra);
      banner.classList.toggle("hidden", !b);
      if (b && b.key !== bannerKey) banner.innerHTML = b.html;
      bannerKey = b?.key ?? "";
    },
  };
}
