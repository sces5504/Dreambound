// 多人的 HUD：隊友框（暱稱、等級、生命、倒地）、房間碼、畫面上方的橫幅（過房提案、等隊友、連線狀態、自己倒地、房主選路中）。
// 樣式沿用 HUD 的元件（.hp-bar、.prompt-line、.prompt-keys、.kbd；新增的在 style.css「多人 HUD」一段），文字在 locale.js（mp.*）。
// 資料來源：session.coopInfo()（src/net/mp_session.js 的替身才有；單人沒有 → 整層隱藏）＋ session.world（heroes、party）。
// 呼叫者：src/ui/ui.js updateCoop（每幀）。

import { t } from "../content/locale.js";
import { el, esc, fmt } from "./dom.js";
import { KEY_LABELS } from "../input/input.js";

export function createCoopHud() {
  let root = null, partyKey = "", bannerKey = "";
  const mates = new Map(); // 座位 → { fill, lv, node, tag }

  function build() {
    root = el(`<div id="hud-coop" class="hud-layer"><div class="coop-party"><div class="coop-room"></div><div class="coop-mates"></div></div><div class="coop-banner hidden"></div></div>`);
    document.body.appendChild(root);
  }

  /** 隊友框：名單變了才重建，其餘每幀只更新數字與血條。 */
  function paintParty(info, world) {
    const party = world?.party ?? [], heroes = world?.heroes ?? [];
    const others = heroes.map((h, i) => ({ h, i })).filter((x) => x.i !== info.seat && x.h);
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
      m.tag.textContent = down ? t("mp.hud.down") : "";
      m.node.classList.toggle("down", down);
    }
  }

  /** 橫幅：一次只顯示最重要的一則。回傳 { key, html }；沒有＝null。 */
  function bannerFor(info, session) {
    const line = (text, cls = "") => `<div class="prompt-line ${cls}">${text}</div>`;
    const keys = (pairs) => `<div class="prompt-keys">${pairs.map(([k, label]) => `<span><span class="kbd">${esc(k)}</span>${esc(label)}</span>`).join("")}</div>`;
    if (info.net?.error) return { key: `err${info.net.error}`, html: line(esc(fmt(t("mp.hud.netError"), { why: info.net.error })), "warn") };
    if (info.role === "client" && info.status === "connecting") return { key: "conn", html: line(esc(t("mp.hud.connecting"))) };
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
    const me = session.world?.heroes?.[info.seat];
    if (me?.knockedOut) return { key: "down", html: line(esc(t("mp.hud.youDown")), "warn") };
    if (info.role === "host" && info.rate !== null && info.rate < 50) return { key: `slow${Math.round(info.rate / 5)}`, html: line(esc(fmt(t("mp.hud.hostSlow"), { n: Math.round(info.rate) })), "warn") };
    return null;
  }

  return {
    /** session：主程式目前的 session（多人時是替身）。active：正在遊戲中（不是標題、大廳）。 */
    update(session, active) {
      const info = active ? session.coopInfo?.() : null;
      if (!info) { if (root) root.style.display = "none"; return; }
      if (!root) build();
      root.style.display = "";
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
