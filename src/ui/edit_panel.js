// 編輯配裝面板（規格「編輯模式」，按 Ctrl 開／關；戰鬥中也能用，遊戲不暫停）：
//   拖曳技能到另一個技能槽＝交換（精華留在原槽）；拖曳精華到另一個插槽＝交換（可跨技能）；
//   右鍵技能或精華、或把它拖到面板外面（地板上）＝卸下丟到地上；手上有東西時點一個技能槽＝放進去。
//   每個物品有「拆解」（換夢塵，隨時）與「賣出」（換金幣，只在商人房）按鈕。
//   多人：右邊多一欄隊友資訊（src/ui/mates_panel.js）。
// 所有變更都呼叫 actions.edit(op) → session.edit（一次提交＋存檔）。呼叫者：src/ui/ui.js。

import { t } from "../content/locale.js";
import { KEY_LABELS } from "../input/input.js";
import { ACTIVE_SLOTS, upgradeCost, dustValue, wellRefund, sellValue, hasMerchant, identityLevel } from "../run/run.js";
import { dismantlePreview } from "../run/star_effects.js";
import { editShrineCost } from "../run/room_props.js";
import { el, esc, fmt, hoverSounds } from "./dom.js";
import { iconImg, itemCard, rarityOf } from "./item_view.js";
import { describe } from "./describe.js";
import { matesKey, matesHtml, wireMates } from "./mates_panel.js"; // 多人：右邊的隊友欄

export function createEditPanel({ content, audio, actions }) {
  const host = document.createElement("div");
  host.className = "edit-host hidden";
  document.body.appendChild(host);
  let open = false, key = "", tipEl = null;
  let dragging = null; // 正在拖的配裝（{ kind:"skill", slot } | { kind:"gem", slot, index }）：放到面板外＝丟到地上

  // 拖到面板外面（遊戲畫面上）放開＝卸下丟到地上（使用者 2026-11-30）
  const onPanel = (ev) => !!ev.target.closest?.(".edit-panel, .mates-panel, .shop-panel"); // 隊友欄也算面板（拖到上面不會丟到地上）
  document.addEventListener("dragover", (ev) => { if (open && dragging && !onPanel(ev)) { ev.preventDefault(); ev.dataTransfer.dropEffect = "move"; } });
  document.addEventListener("drop", (ev) => {
    if (!open || !dragging || onPanel(ev)) return;
    ev.preventDefault();
    const d = dragging; dragging = null;
    edit({ type: "unequip", target: d.kind === "skill" ? { kind: "skill", slot: d.slot } : { kind: "essence", slot: d.slot, index: d.index } });
  });
  document.addEventListener("dragend", () => { dragging = null; });

  function toggle(v = !open) {
    open = v;
    host.classList.toggle("hidden", !open);
    key = "";
    audio.ui(open ? "open" : "close");
  }

  function render(session) {
    shopSession = session;
    const run = session.run;
    const well = session.nearWell?.(); // 站在升級之井（或末日之口、昇華、命運祭壇）旁才顯示按鈕
    const shrine = session.editShrine?.() ?? null;
    const kind = shrine?.kind ?? "well";
    // 按鈕文字與價格：井＝夢塵升級、末日之口＝金幣（可能被吞）、昇華＝金幣升稀有度、命運＝扣品質重抽
    const upBtn = (attr, entry) => {
      if (kind === "bossSoul") return `<button class="btn small up soul" ${attr} title="${esc(t("ui.edit.bossSoulHint"))}">${esc(t("ui.edit.shrine.bossSoul"))} ${entry.kind === "skill" ? "+1" : "+80"}</button>`; // 首領之魂：免費
      const cost = kind === "well" ? upgradeCost(content, entry) : editShrineCost(content, shrine, entry);
      if (cost === null || cost === undefined) return "";
      return `<button class="btn small up" ${attr}>${esc(t("ui.edit.shrine." + kind))} ${cost}${esc(t("ui.edit.unit." + kind))}</button>`;
    };
    const eq = run.equipment;
    const shop = hasMerchant(content, run); // 這裡有商人（商人房沒撤離，或無人商店）：可以賣出
    // 拆解（夢塵）／賣出（金幣）按鈕；target 寫成 data-t="skill:q" / "essence:q:1" / "held"
    const acts = (item, tgt) => `<span class="item-acts"><button class="btn tiny act-dis" data-dis="${tgt}" title="${esc(t("ui.held.dismantle"))}">${esc(t("ui.act.dismantle"))} +${dismantlePreview(content, run, item, dustValue(content, item)) + wellRefund(item)}</button>${shop ? `<button class="btn tiny act-sell" data-sell="${tgt}" title="${esc(t("ui.act.sell"))}">${esc(t("ui.act.sell"))} +${sellValue(content, item)}</button>` : ""}</span>`;
    const skillCard = (slot) => {
      const s = eq.slots[slot];
      const def = s ? content.get(s.id) : null;
      const gems = eq.gems[slot].map((g, i) => {
        const gd = g ? content.get(g.id) : null;
        const up = g && well ? upBtn(`data-up-gem="${slot}:${i}"`, { kind: "essence", ...g }) : "";
        return `<div class="gem ${g ? "filled r-" + rarityOf(gd) : ""}" draggable="${!!g}" data-slot="${slot}" data-i="${i}">${iconImg(gd)}<div class="gem-text">${g ? `<b>${esc(t(gd.nameKey))}</b><small>${esc(t("ui.quality"))} ${g.quality}</small>${acts({ kind: "essence", ...g }, `essence:${slot}:${i}`)}` : `<small>${esc(t("ui.socketEmpty"))}</small>`}</div>${up}</div>`;
      }).join("");
      return `<div class="slot-card ${s ? "r-" + rarityOf(def) : "empty"} ${run.held ? "can-place" : ""}" data-slot="${slot}">
        <div class="sc-skill" draggable="${!!s}" data-slot="${slot}">
          <span class="kbd">${esc(KEY_LABELS[slot])}</span>${iconImg(def, "big")}
          <div class="sc-text"><b>${def ? esc(t(def.nameKey)) : esc(t("ui.empty"))}${s ? ` <small class="lv">${esc(t("ui.level"))} ${s.level ?? 1}</small>` : ""}</b><small>${def ? describe(content, def, { stats: session.world?.hero ? { ...session.world.hero.stats, maxHp: session.world.hero.maxHp, baseMaxHp: session.world.hero.baseMaxHp } : undefined, level: s.level ?? 1 }) : ""}</small>${s ? acts({ kind: "skill", ...s }, `skill:${slot}`) : ""}</div>
          ${s && well ? upBtn(`data-up-skill="${slot}"`, { kind: "skill", ...s }) : ""}
        </div>
        <div class="sc-gems">${gems}</div>
      </div>`;
    };
    const held = run.held ? `<div class="edit-held"><div class="held-title">${esc(t("ui.held"))}</div>${itemCard(content, run.held, esc(t(run.held.kind === "skill" ? "ui.held.skillHint" : "ui.held.essenceHint")))}
      <div class="row">${ACTIVE_SLOTS.map((s) => `<button class="btn small" data-place="${s}">${esc(KEY_LABELS[s])}</button>`).join("")}<button class="btn small ghost" data-a="drop">${esc(t("ui.held.drop"))}</button>${acts(run.held, "held")}</div></div>` : "";
    // 迴避、被動：不能換；被動有等級，站在升級之井／末日之口／首領之魂旁可以升級（昇華、命運祭壇不行）
    const fixed = ["movement", "identity"].map((k) => {
      if (!eq[k]) return "";
      const d = content.get(eq[k]);
      const lv = k === "identity" ? identityLevel(eq) : null;
      const up = lv && well && kind !== "ascension" && kind !== "destiny" ? upBtn(`data-up-skill="identity"`, { kind: "skill", id: d.id, level: lv }) : ""; // 升級之井、末日之口、首領之魂可以升被動（規格）
      return `<div class="fixed-skill" data-id="${d.id}" data-lv="${lv ?? ""}">${iconImg(d)}<div><small>${esc(t(k === "movement" ? "ui.movement" : "ui.passive"))}</small><b>${esc(t(d.nameKey))}${lv ? ` <small class="lv">${esc(t("ui.level"))} ${lv}</small>` : ""}</b></div>${up}</div>`;
    }).join("");
    const node = el(`
      <div class="edit-panel panel">
        <div class="ep-head"><h2>${esc(t("ui.edit"))}</h2><span class="dust"><i></i>${run.dust} ${esc(t("ui.dust"))}</span><span class="gold-count"><i></i>${run.gold ?? 0} ${esc(t("ui.gold"))}</span>${shop ? `<span class="ep-shop">${esc(t("ui.edit.shopHint"))}</span>` : ""}<button class="btn small ghost" data-a="close">${esc(KEY_LABELS.edit)}・${esc(t("ui.edit.close"))}</button></div>
        <div class="ep-hint">${esc(t(kind === "bossSoul" && well ? "ui.edit.bossSoulHint" : "ui.edit.hint"))}</div>
        <div class="ep-slots">${ACTIVE_SLOTS.map(skillCard).join("")}</div>
        <div class="ep-fixed">${fixed}</div>
        ${held}
      </div>`);
    host.innerHTML = "";
    host.appendChild(node);
    const matesNode = el(matesHtml(content, session) || "<i hidden></i>");
    host.appendChild(matesNode);
    const shopNode = shop ? el(shopHtml(run, matesNode.classList.contains("mates-panel"))) : null; // 商人在旁：右邊的商店（使用者 2026-12-04：購買改成 Ctrl 選單）
    if (shopNode) host.appendChild(shopNode);
    tipEl = document.createElement("div");
    tipEl.className = "tooltip hidden";
    host.appendChild(tipEl);
    hoverSounds(node, audio);
    hoverSounds(matesNode, audio);
    const tips = wire(node, session);
    if (shopNode) { hoverSounds(shopNode, audio); wireShop(shopNode, run, tips); }
    if (matesNode.classList.contains("mates-panel")) wireMates(matesNode, { content, session, audio, edit, ...tips });
  }

  function edit(op) {
    const r = actions.edit(op);
    audio.ui(r?.ok ? "equip" : "deny");
    key = "";
  }

  function wire(node, session) {
    const run = session.run;
    node.querySelector('[data-a="close"]').onclick = () => toggle(false);
    node.querySelector('[data-a="drop"]')?.addEventListener("click", () => edit({ type: "dropHeld" }));
    const target = (str) => { const [kind, slot, i] = str.split(":"); return kind === "held" ? { kind } : kind === "skill" ? { kind, slot } : { kind, slot, index: Number(i) }; };
    // 拆解／賣出是不可逆的：第一下變成「確定？」，再按一下才執行
    const confirmThen = (b, fn) => b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (!b.classList.contains("confirm")) { node.querySelectorAll(".item-acts .confirm").forEach((o) => { o.classList.remove("confirm"); o.textContent = o.dataset.label; }); b.dataset.label = b.textContent; b.classList.add("confirm"); b.textContent = t("ui.act.confirm"); audio.ui("hover"); return; }
      fn();
    });
    node.querySelectorAll("[data-dis]").forEach((b) => confirmThen(b, () => edit({ type: "dismantle", target: target(b.dataset.dis) })));
    node.querySelectorAll("[data-sell]").forEach((b) => confirmThen(b, () => edit({ type: "sell", target: target(b.dataset.sell) })));
    node.querySelectorAll("[data-up-skill]").forEach((b) => b.addEventListener("click", (ev) => { ev.stopPropagation(); edit({ type: "upgrade", target: { kind: "skill", slot: b.dataset.upSkill } }); }));
    node.querySelectorAll("[data-up-gem]").forEach((b) => b.addEventListener("click", (ev) => { ev.stopPropagation(); const [slot, i] = b.dataset.upGem.split(":"); edit({ type: "upgrade", target: { kind: "essence", slot, index: Number(i) } }); }));
    node.querySelectorAll("[data-place]").forEach((b) => b.addEventListener("click", () => edit({ type: "place", slot: b.dataset.place })));
    node.querySelectorAll(".slot-card").forEach((card) => card.addEventListener("click", (ev) => {
      if (run.held && !ev.target.closest(".gem.filled")) edit({ type: "place", slot: card.dataset.slot });
    }));
    // 拖曳：技能 ↔ 技能、精華 ↔ 插槽
    let drag = null;
    node.querySelectorAll(".sc-skill[draggable=true]").forEach((n) => n.addEventListener("dragstart", (ev) => { drag = dragging = { kind: "skill", slot: n.dataset.slot }; ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", "skill"); }));
    node.querySelectorAll(".gem[draggable=true]").forEach((n) => n.addEventListener("dragstart", (ev) => { drag = dragging = { kind: "gem", slot: n.dataset.slot, index: Number(n.dataset.i) }; ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", "gem"); ev.stopPropagation(); }));
    node.querySelectorAll(".sc-skill").forEach((n) => {
      n.addEventListener("dragover", (ev) => { if (drag?.kind === "skill") { ev.preventDefault(); n.classList.add("drop"); } });
      n.addEventListener("dragleave", () => n.classList.remove("drop"));
      n.addEventListener("drop", (ev) => { ev.preventDefault(); n.classList.remove("drop"); if (drag?.kind === "skill" && drag.slot !== n.dataset.slot) edit({ type: "swapSkills", a: drag.slot, b: n.dataset.slot }); drag = dragging = null; });
    });
    node.querySelectorAll(".gem").forEach((n) => {
      n.addEventListener("dragover", (ev) => { if (drag?.kind === "gem") { ev.preventDefault(); n.classList.add("drop"); } });
      n.addEventListener("dragleave", () => n.classList.remove("drop"));
      n.addEventListener("drop", (ev) => {
        ev.preventDefault(); ev.stopPropagation(); n.classList.remove("drop");
        const to = { slot: n.dataset.slot, index: Number(n.dataset.i) };
        if (drag?.kind === "gem" && (drag.slot !== to.slot || drag.index !== to.index)) edit({ type: "swapGems", from: { slot: drag.slot, index: drag.index }, to });
        drag = null;
      });
    });
    // 右鍵卸下
    node.querySelectorAll(".sc-skill[draggable=true]").forEach((n) => n.addEventListener("contextmenu", (ev) => { ev.preventDefault(); edit({ type: "unequip", target: { kind: "skill", slot: n.dataset.slot } }); }));
    node.querySelectorAll(".gem.filled").forEach((n) => n.addEventListener("contextmenu", (ev) => { ev.preventDefault(); ev.stopPropagation(); edit({ type: "unequip", target: { kind: "essence", slot: n.dataset.slot, index: Number(n.dataset.i) } }); }));
    node.addEventListener("contextmenu", (ev) => ev.preventDefault());
    // 說明卡
    const showTip = (entry, ev, extra = esc(t("ui.edit.rightClick"))) => {
      tipEl.innerHTML = itemCard(content, entry, extra);
      tipEl.classList.remove("hidden");
      const r = ev.currentTarget.getBoundingClientRect();
      tipEl.style.left = `${r.right + 350 > window.innerWidth ? Math.max(10, r.left - 340) : r.right + 10}px`; // 右邊放不下（隊友欄）就放左邊
      tipEl.style.top = `${Math.max(10, Math.min(window.innerHeight - 260, r.top))}px`;
    };
    const hideTip = () => tipEl.classList.add("hidden");
    node.querySelectorAll(".sc-skill[draggable=true]").forEach((n) => { n.addEventListener("mouseenter", (ev) => showTip({ kind: "skill", ...run.equipment.slots[n.dataset.slot] }, ev)); n.addEventListener("mouseleave", hideTip); });
    node.querySelectorAll(".gem.filled").forEach((n) => { n.addEventListener("mouseenter", (ev) => showTip({ kind: "essence", ...run.equipment.gems[n.dataset.slot][Number(n.dataset.i)] }, ev)); n.addEventListener("mouseleave", hideTip); });
    // 迴避、被動：滑過去也顯示詳細說明（使用者 2026-12-03；不能卸下，所以不寫「右鍵卸下」）；被動照目前等級
    node.querySelectorAll(".fixed-skill").forEach((n) => { n.addEventListener("mouseenter", (ev) => showTip({ kind: "skill", id: n.dataset.id, level: Number(n.dataset.lv) || undefined }, ev, "")); n.addEventListener("mouseleave", hideTip); });
    return { showTip, hideTip };
  }

  /** 每幀呼叫：不在房間就關掉；資料有變才重畫。 */
  function update(session, inRoom) {
    if (!inRoom && open) toggle(false);
    if (!open) return;
    const run = session.run;
    shopSession = session;
    const k = JSON.stringify([run.equipment, run.held, run.dust, run.gold, session.nearWell?.(), matesKey(session), hasMerchant(content, run) ? [shopGoods(run).map((g) => g.uid), run.platinum ?? 0] : 0]);
    if (k !== key) { key = k; render(session); }
  }

  /** 這位玩家在這個房間還沒賣掉的貨（多人：每人各自的貨架）。先看房間裡即時的貨架（world.loot.shop：已賣掉的不在裡面；多人客端只有這份是即時的），沒有才看 run。 */
  let shopSession = null;
  function shopGoods(run) {
    const live = shopSession?.world?.loot?.shop;
    return live ? live.filter((g) => !g.sold) : (run.shops?.[run.currentNode] ?? []).filter((g) => !g.sold);
  }

  /** 商店：每件貨一列（圖示、名稱、等級／品質、價格、「買」）；滑過看說明卡。withMates＝多人時隊友欄在最右邊，商店往左排。 */
  function shopHtml(run, withMates) {
    const goods = shopGoods(run), gold = run.gold ?? 0, plat = run.platinum ?? 0;
    const rows = goods.map((g) => {
      const def = content.get(g.id);
      const sub = g.kind === "skill" ? `${t("ui.level")} ${g.level ?? 1}` : `${t("ui.quality")} ${g.quality}`;
      return `<div class="shop-row r-${rarityOf(def)}" data-uid="${g.uid}">${iconImg(def)}<div class="shop-text"><b>${esc(t(def.nameKey))}</b><small>${esc(t(g.kind === "skill" ? "ui.codex.skills" : "ui.codex.essences"))}・${esc(sub)}</small></div>
        <button class="btn small ${gold >= g.price ? "primary" : "ghost"}" data-buy="${g.uid}" ${gold >= g.price ? "" : "disabled"}><i class="coin"></i>${g.price}</button></div>`;
    }).join("");
    return `<div class="shop-panel panel ${withMates ? "beside-mates" : ""}">
      <div class="ep-head"><h2>${esc(t("ui.shop.title"))}</h2><span class="gold-count"><i></i>${gold} ${esc(t("ui.gold"))}</span></div>
      <div class="shop-refresh"><button class="btn small ${plat > 0 ? "primary" : "ghost"}" data-refresh ${plat > 0 && goods.length ? "" : "disabled"} data-tip="${esc(t("ui.shop.refreshTip"))}"><i class="plat"></i>${esc(t("ui.shop.refresh"))}</button><span>${esc(fmt(t("ui.shop.platinum"), { n: plat }))}</span></div>
      ${run.held ? `<div class="ep-hint">${esc(t("ui.shop.handsFull"))}</div>` : ""}
      <div class="shop-list">${rows || `<div class="ep-hint">${esc(t("ui.shop.empty"))}</div>`}</div>
    </div>`;
  }

  function wireShop(node, run, { showTip, hideTip }) {
    node.querySelector("[data-refresh]")?.addEventListener("click", (ev) => { ev.stopPropagation(); hideTip(); edit({ type: "refreshShop" }); });
    node.querySelectorAll("[data-buy]").forEach((b) => b.addEventListener("click", (ev) => { ev.stopPropagation(); hideTip(); edit({ type: "buy", uid: Number(b.dataset.buy) }); }));
    node.querySelectorAll(".shop-row").forEach((n) => {
      const g = shopGoods(run).find((x) => x.uid === Number(n.dataset.uid));
      if (!g) return;
      n.addEventListener("mouseenter", (ev) => showTip(g, ev, ""));
      n.addEventListener("mouseleave", hideTip);
    });
  }

  return { toggle, update, get isOpen() { return open; } };
}
