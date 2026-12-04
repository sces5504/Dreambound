// 一局的「狀態徽章」：靈薄獄深度、清醒夢與詛咒的小圖示＋滑過說明（tooltip），以及它們的說明文字。
// 呼叫者：src/ui/hud.js（房間 HUD 左上）、src/ui/screen_map.js（地圖上方）、src/ui/screen_pause.js（暫停選單）、
//         src/ui/lucid_window.js（大廳清醒夢視窗）、hud.js 的選項珠提示（宿命沼的苦難之種）。
// 資料：src/content/batches/curses.js、src/content/batches/lucid_dreams.js；文字在各自的 locale。

import { t } from "../content/locale.js";
import { esc, fmt } from "./dom.js";
import { iconImg } from "./item_view.js";
import { CURSES } from "../content/batches/curses.js";
import { LUCID_BY_ID, LUCID_TYPES } from "../content/batches/lucid_dreams.js";
import { curseValues } from "../sim/curses.js";
import { limboPenaltyLines } from "./limbo_card.js"; // 靈薄獄的懲罰清單（徽章說明）

const pctText = (v) => `${Math.round(v * 1000) / 10}%`;
/** 說明模板填值：{欄位}＝數值、{pct.欄位}＝百分比。 */
export function fillValues(template, values) {
  return String(template).replace(/\{(pct\.)?(\w+)\}/g, (all, pct, k) => (values[k] === undefined ? all : pct ? pctText(values[k]) : String(values[k])));
}

const CURSE_ICON = { shape: "eye", hue: "#f57162" }; // 規格 Sprites/texCurse 的紅色（Chat_PlayerCursed #f57162）

/** 詛咒的顯示資料：名稱（含強度）、說明、解除條件。 */
export function curseInfo(curse) {
  const name = t(`rmm.curse.${curse.id}`);
  const strength = CURSES[curse.id]?.strengths?.length === 1 ? "" : t(`rmm.curse.strength.${curse.strength}`);
  const desc = fillValues(t(`rmm.curse.${curse.id}.desc`), curseValues(curse.id, curse.strength));
  const left = Math.max(0, (curse.need ?? 0) - (curse.progress ?? 0));
  const until = curse.id === "crippling_anxiety" ? t("rmm.curse.untilCompass") : fmt(t(`rmm.curse.${curse.type}`), { n: left });
  return { name, strength, desc, until, label: strength ? `${name}（${strength}）` : name };
}

/** 清醒夢的顯示資料。 */
export function lucidInfo(id) {
  const def = LUCID_BY_ID[id];
  return def ? { def, name: t(def.nameKey), desc: fillValues(t(def.descKey), def.params), type: t(`lucid.type.${def.type}`) } : null;
}

/** 依類型分組（善／惡／混沌）。 */
export const lucidGroups = (defs) => LUCID_TYPES.map((type) => ({ type, list: defs.filter((d) => d.type === type) }));

/**
 * 徽章列 HTML：靈薄獄（第 N 層，規格 UI_InGame_Difficulty 換成深度圖示）＋清醒夢（小圖示）＋詛咒（圖示＋名稱＋剩餘條件）。run 沒有就回傳空字串。
 * opts.curseText：詛咒要不要顯示文字（HUD 要、地圖頭也要）。
 */
export function badgesHtml(run, { curseText = true } = {}) {
  const lucid = (run?.lucidDreams ?? []).map((id) => {
    const info = lucidInfo(id);
    if (!info) return "";
    const tip = `${t("ui.lucid.active")}・${info.type}「${info.name}」\n${info.desc}`;
    return `<span class="rb-chip lucid t-${info.def.type}" data-tip="${esc(tip)}">${iconImg(info.def, "rb-icon")}</span>`;
  }).join("");
  const curses = (run?.curses ?? []).map((c) => {
    const info = curseInfo(c);
    const tip = `${t("ui.curses")}「${info.label}」\n${info.desc}\n${info.until}`;
    return `<span class="rb-chip curse" data-tip="${esc(tip)}">${iconImg({ icon: CURSE_ICON }, "rb-icon")}${curseText ? `<b>${esc(info.label)}</b><small>${esc(info.until)}</small>` : ""}</span>`;
  }).join("");
  const depth = run?.limbo?.depth ?? 0;
  const limbo = depth ? `<span class="rb-chip limbo" data-tip="${esc(`${fmt(t("limbo.badge"), { n: depth })}\n${limboPenaltyLines(depth).join("\n")}`)}"><i class="limbo-gem">${depth}</i><b>${esc(t("limbo.title"))}</b></span>` : "";
  return limbo || lucid || curses ? `<div class="run-badges">${limbo}${lucid}${curses}</div>` : "";
}

/**
 * 徽章的滑過說明：滑鼠移到任何有 data-tip 的徽章上，立刻在旁邊顯示說明框（第一行是標題）。
 * 原本用瀏覽器的 title，要停一秒才出現、遊戲中常常看不到（使用者 2026-12-04：「滑鼠移到詛咒上面要能顯示效果」）。
 * 全頁只裝一次（document 的事件委派），HUD、地圖、暫停選單、大廳的徽章都適用。
 */
let tipEl = null;
export function installBadgeTips() {
  if (tipEl || typeof document === "undefined") return;
  tipEl = document.createElement("div");
  tipEl.className = "rb-tip hidden";
  document.body.appendChild(tipEl);
  let cur = null;
  const place = (x, y) => {
    const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    tipEl.style.left = `${Math.min(x + 14, innerWidth - w - 8)}px`;
    tipEl.style.top = `${y + 18 + h > innerHeight - 8 ? y - h - 10 : y + 18}px`;
  };
  document.addEventListener("mouseover", (ev) => {
    const chip = ev.target.closest?.("[data-tip]");
    if (chip === cur) return;
    cur = chip;
    if (!chip) { tipEl.classList.add("hidden"); return; }
    const [head, ...rest] = chip.dataset.tip.split("\n");
    tipEl.innerHTML = `<b>${esc(head)}</b>${rest.map((l) => `<p>${esc(l)}</p>`).join("")}`;
    tipEl.classList.remove("hidden");
    place(ev.clientX, ev.clientY);
  });
  document.addEventListener("mousemove", (ev) => { if (cur) { if (!cur.isConnected) { cur = null; tipEl.classList.add("hidden"); return; } place(ev.clientX, ev.clientY); } });
}

/** 宿命沼的苦難之種：選項珠的文字「懲罰 → 獎勵」（src/run/lucid_run.js marshChoices 的選項）。 */
export function marshChoiceText(content, o) {
  let pen;
  if (o.penalty === "mirageSpecific") pen = fmt(t("lucid.marsh.p.mirageSpecific"), { n: o.n, skin: content.has(o.skin) ? t(content.get(o.skin).nameKey) : o.skin });
  else if (o.penalty === "curseZone") pen = fmt(t("lucid.marsh.p.curseZone"), { curse: t(`rmm.curse.${o.curse}`), strength: t(`rmm.curse.strength.${o.strength}`) });
  else pen = fmt(t(`lucid.marsh.p.${o.penalty}`), { n: o.n });
  if (o.temp) pen = `${t("lucid.marsh.temp")}${pen}`;
  const r = o.rewardValue ?? {};
  const rew = fmt(t(`lucid.marsh.r.${o.reward}`), { n: r.n ?? "", rarity: r.rarity ? t(`rarity.${r.rarity}`) : "" });
  return `${pen}${t("lucid.marsh.arrow")}${rew}`;
}
