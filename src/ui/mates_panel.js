// 編輯配裝面板（Tab／Ctrl）右邊的「隊友」欄（多人才有；使用者 2026-12-03）：
//   每位隊友一張卡：頭像、暱稱、角色、等級、金幣／夢塵、Q/W/E/R 的記憶與各自 3 個精華（滑過看說明卡）；
//   每張卡下面可以把自己的金幣／夢塵給他（10／50／100／全部；「全部」要再按一下確認）→ actions.edit({ type: "give", … })。
//   可以摺疊（使用者 2026-12-03：佔太多空間、三位隊友放不下）：卡片預設只有一行（頭像、暱稱、金幣夢塵），點一下才展開配裝與「給」；
//   標題列可以把整欄收成一條。展開狀態記在這個檔案裡（面板重畫、關掉再開都還在）。
// 資料來源：session.world.lootByPlayer（每個座位的配裝、金幣、夢塵；房主與客端都有）、world.party（暱稱）、world.heroes（角色、等級、倒地）。
// 呼叫者：src/ui/edit_panel.js（matesKey＝資料有變才重畫、matesHtml、wireMates）。

import { t } from "../content/locale.js";
import { KEY_LABELS } from "../input/input.js";
import { ACTIVE_SLOTS } from "../run/run.js";
import { paintHeroById } from "../render/sprites/hero_styled.js";
import { esc, fmt } from "./dom.js";
import { iconImg, rarityOf } from "./item_view.js";

const AMOUNTS = [10, 50, 100];
const POSE = { facing: "down", walk: 0, moving: false, action: "idle" };
const openSeats = new Set(); // 展開中的隊友卡（座位）
let folded = false; // 整欄收起來

/** 隊友清單（不含自己）：[{ seat, name, hero, loot }]。單人或還沒有資料＝[]。 */
function matesOf(session) {
  const w = session.world, me = session.seat ?? 0;
  if (!session.isMultiplayer || !w?.lootByPlayer) return [];
  return w.lootByPlayer.map((loot, seat) => ({ seat, loot, hero: w.heroes?.[seat] ?? null, name: w.party?.[seat]?.name || fmt(t("mp.hud.player"), { n: seat + 1 }) }))
    .filter((m) => m.seat !== me && m.loot && m.hero);
}

/** 這一欄畫面用到的資料（變了才重畫）。 */
export const matesKey = (session) => matesOf(session).map((m) => [m.seat, m.name, m.hero.contentId, m.hero.level, !!m.hero.knockedOut, m.loot.gold, m.loot.dust, m.loot.equipment]);

/** 隊友欄的 HTML（沒有隊友＝空字串）。run＝自己的一局（按鈕要不要亮看自己有多少）。 */
export function matesHtml(content, session) {
  const mates = matesOf(session), run = session.run;
  if (!mates.length) return "";
  const give = (seat, currency) => {
    const have = run[currency] ?? 0;
    const btn = (label, amount) => `<button class="btn tiny" data-give="${seat}:${currency}:${amount}" ${have >= amount && amount > 0 ? "" : "disabled"}>${esc(String(label))}</button>`;
    return `<div class="mc-give ${currency}"><span>${esc(t(currency === "gold" ? "mp.mates.giveGold" : "mp.mates.giveDust"))}</span>${AMOUNTS.map((n) => btn(n, n)).join("")}<button class="btn tiny all" data-give="${seat}:${currency}:all" ${have > 0 ? "" : "disabled"}>${esc(t("mp.mates.all"))}</button></div>`;
  };
  const card = (m) => {
    const eq = m.loot.equipment ?? { slots: {}, gems: {} }, def = content.get(m.hero.contentId);
    const slots = ACTIVE_SLOTS.map((slot) => {
      const s = eq.slots?.[slot], sd = s ? content.get(s.id) : null;
      const gems = (eq.gems?.[slot] ?? [null, null, null]).map((g, i) => `<span class="mc-gem ${g ? "r-" + rarityOf(content.get(g.id)) : "empty"}" ${g ? `data-mtip="${m.seat}:gem:${slot}:${i}"` : ""}>${g ? iconImg(content.get(g.id)) : ""}</span>`).join("");
      return `<div class="mc-slot ${s ? "r-" + rarityOf(sd) : "empty"}"><span class="kbd">${esc(KEY_LABELS[slot])}</span><span class="mc-skill" ${s ? `data-mtip="${m.seat}:skill:${slot}"` : ""}>${iconImg(sd)}${s ? `<small>${s.level ?? 1}</small>` : ""}</span><span class="mc-gems">${gems}</span></div>`;
    }).join("");
    return `<div class="mate-card ${m.hero.knockedOut ? "down" : ""} ${openSeats.has(m.seat) ? "open" : ""}" data-seat="${m.seat}">
      <div class="mc-head" data-fold-card="${m.seat}"><i class="mc-arrow"></i><canvas class="mc-portrait" width="48" height="56" data-hero="${esc(def.id)}"></canvas>
        <div class="mc-who"><b>${esc(m.name)}</b><small>${esc(t(def.nameKey))}・${esc(fmt(t("mp.hud.level"), { n: m.hero.level ?? 1 }))}${m.hero.knockedOut ? `・<em>${esc(t("mp.mates.down"))}</em>` : ""}</small>
          <span class="mc-money"><span class="gold"><i></i>${m.loot.gold ?? 0}</span><span class="dust"><i></i>${m.loot.dust ?? 0}</span></span></div></div>
      <div class="mc-body"><div class="mc-slots">${slots}</div>
      ${give(m.seat, "gold")}${give(m.seat, "dust")}</div>
    </div>`;
  };
  return `<div class="mates-panel panel ${folded ? "folded" : ""}"><h3 data-fold-all><i class="mc-arrow"></i>${esc(t("mp.mates.title"))}<small>${mates.length}</small></h3><div class="mp-list">${mates.map(card).join("")}</div></div>`;
}

/** 接上互動。edit(op)＝送出操作；showTip(entry, ev)／hideTip＝說明卡（編輯面板的那一張）。 */
export function wireMates(node, { content, session, audio, edit, showTip, hideTip }) {
  if (!node) return;
  const mates = new Map(matesOf(session).map((m) => [m.seat, m]));
  node.querySelectorAll("canvas[data-hero]").forEach((cv) => { // 頭像：左右置中、腳底貼齊下緣（同選角畫面）
    const fig = paintHeroById(content.get(cv.dataset.hero), POSE);
    cv.getContext("2d").drawImage(fig.buf.toCanvas(), Math.round(cv.width / 2 - fig.ax), cv.height - 3 - fig.ay);
  });
  // 摺疊：直接切換樣式（不用重畫），狀態記下來給下次重畫用
  node.querySelector("[data-fold-all]").addEventListener("click", () => { folded = !folded; node.classList.toggle("folded", folded); audio.ui("click"); });
  node.querySelectorAll("[data-fold-card]").forEach((h) => h.addEventListener("click", () => {
    const seat = Number(h.dataset.foldCard), on = !openSeats.has(seat);
    if (on) openSeats.add(seat); else openSeats.delete(seat);
    h.parentElement.classList.toggle("open", on);
    audio.ui("click");
  }));
  node.querySelectorAll("[data-give]").forEach((b) => b.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const [seat, currency, amt] = b.dataset.give.split(":");
    const all = amt === "all", amount = all ? session.run[currency] ?? 0 : Number(amt);
    if (all && !b.classList.contains("confirm")) { b.dataset.label = b.textContent; b.classList.add("confirm"); b.textContent = `${t("ui.act.confirm")} ${amount}`; audio.ui("hover"); return; } // 全部：第一下只問
    edit({ type: "give", to: Number(seat), currency, amount });
  }));
  node.querySelectorAll("[data-mtip]").forEach((n) => {
    n.addEventListener("mouseenter", (ev) => {
      const [seat, kind, slot, i] = n.dataset.mtip.split(":"), eq = mates.get(Number(seat))?.loot.equipment;
      const item = kind === "skill" ? eq?.slots?.[slot] : eq?.gems?.[slot]?.[Number(i)];
      if (item) showTip({ kind: kind === "skill" ? "skill" : "essence", ...item }, ev, "");
    });
    n.addEventListener("mouseleave", hideTip);
  });
  node.addEventListener("contextmenu", (ev) => ev.preventDefault());
}
