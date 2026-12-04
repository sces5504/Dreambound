// 大廳的「？」手把手導覽（使用者 2026-12-03：「不要用那麼多字，用手把手教學的那種方式」）：
// 一步把大廳的一個地方圈亮（其他變暗），旁邊一句話；下一步／上一步／略過，最後一步圈「教學」按鈕並附「前往教學關」。
// 第一次進大廳時，「？」旁邊冒一個小泡泡提示去按它（看過導覽或按「不用了」就不再出現）。
// 呼叫者：src/ui/screen_lobby.js（helpButtonHtml 放在標題旁、wireLobbyHelp 接按鈕）。文字在 locale.js 的 ui.help.*；要圈的地方用選擇器找（大廳的區塊有 data-tour）。
import { t } from "../content/locale.js";
import { el, esc } from "./dom.js";
import { featuresUnlocked } from "./feature_lock.js";

const LOCKABLE = new Set(["stars", "dejavu", "limbo", "lucid"]); // 第一次玩鎖住的功能：還沒解鎖時導覽多一句「開過一場冒險後解鎖」，解鎖後不顯示

const SEEN_KEY = "dreambound.lobbyHelpSeen"; // localStorage：看過導覽（或關掉提示）＝"1"
/** 導覽的每一步：文字鍵（ui.help.<key>）＋要圈的元素（大廳裡第一個符合的；找不到或看不見就跳過這步）。 */
const STEPS = [
  { key: "hero", sel: ".lobby-screen .roster" },
  { key: "loadout", sel: ".lobby-screen .picker[data-slot]" },
  { key: "difficulty", sel: ".lobby-screen .difficulty", up: ".picker" },
  { key: "mirage", sel: ".lobby-screen .mirage-picker" },
  { key: "stars", sel: '.lobby-screen [data-a="stars"]' },
  { key: "seed", sel: ".lobby-screen .seed" },
  { key: "dejavu", sel: '.lobby-screen [data-tour="dejavu"]' },
  { key: "limbo", sel: '.lobby-screen [data-tour="limbo"]' },
  { key: "lucid", sel: '.lobby-screen [data-tour="lucid"]' },
  { key: "party", sel: '.lobby-screen [data-tour="party"]' },
  { key: "go", sel: '.lobby-screen [data-a="go"]' },
  { key: "tutorial", sel: '.lobby-screen [data-a="tutorial"]', last: true },
];

const seen = () => { try { return localStorage.getItem(SEEN_KEY) === "1"; } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(SEEN_KEY, "1"); } catch { /* 無法存就算了 */ } };

/** 標題旁的「？」按鈕；第一次來（沒看過導覽）多一個提示泡泡。 */
export function helpButtonHtml() {
  const tip = seen() ? "" : `<div class="lobby-help-tip"><span>${esc(t("ui.help.first"))}</span><button class="btn small ghost" data-a="helpTipClose">${esc(t("ui.help.firstClose"))}</button></div>`;
  return `<span class="lobby-help-wrap"><button class="lobby-help-btn" data-a="help" title="${esc(t("ui.help.button"))}">?</button>${tip}</span>`;
}

/** 接上「？」按鈕與提示泡泡。startTutorial：有教學入口時的函式（沒有＝最後一步不放按鈕）。 */
export function wireLobbyHelp(node, { audio }, startTutorial) {
  const btn = node.querySelector('[data-a="help"]');
  if (!btn) return;
  const tip = node.querySelector(".lobby-help-tip");
  const hideTip = () => { markSeen(); tip?.remove(); };
  btn.onclick = () => { audio.ui("open"); hideTip(); startLobbyTour(audio, startTutorial); };
  const close = node.querySelector('[data-a="helpTipClose"]');
  if (close) close.onclick = () => { audio.ui("click"); hideTip(); };
}

/** 找這一步要圈的元素（看不見的不算）。 */
function targetOf(step) {
  let n = document.querySelector(step.sel);
  if (n && step.up) n = n.closest(step.up) ?? n;
  if (!n) return null;
  const r = n.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? n : null;
}

/** 開始導覽：圈亮 → 一句話 → 下一步。Esc＝略過、→／Enter＝下一步、←＝上一步。大廳重畫時每幀重新找位置。 */
export function startLobbyTour(audio, startTutorial) {
  document.querySelector(".lobby-tour")?.remove();
  const steps = STEPS.filter((s) => targetOf(s));
  if (!steps.length) return null;
  const host = el(`
    <div class="lobby-tour">
      <div class="tour-block"></div>
      <div class="tour-spot"></div>
      <div class="tour-bubble panel"><p></p><div class="tour-buttons"></div></div>
    </div>`);
  document.body.appendChild(host);
  const spot = host.querySelector(".tour-spot"), bubble = host.querySelector(".tour-bubble"), text = bubble.querySelector("p"), buttons = bubble.querySelector(".tour-buttons");
  let i = 0, raf = 0, alive = true;

  const end = (sound = true) => {
    if (!alive) return;
    alive = false;
    if (sound) audio.ui("close");
    cancelAnimationFrame(raf); window.removeEventListener("keydown", onKey, true); host.remove();
  };
  const go = (k) => { if (k < 0 || k >= steps.length) return; i = k; audio.ui("click"); paint(); };
  const paint = () => {
    const step = steps[i], last = i === steps.length - 1;
    targetOf(step)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    text.textContent = t(`ui.help.${step.key}`) + (LOCKABLE.has(step.key) && !featuresUnlocked() ? t("ui.help.locked") : "");
    const btn = (a, label, cls = "") => `<button class="btn small ${cls}" data-t="${a}">${esc(label)}</button>`;
    buttons.innerHTML = `<span class="tour-count">${i + 1} / ${steps.length}</span>`
      + (last ? "" : btn("skip", t("ui.help.skip"), "ghost"))
      + (i > 0 ? btn("prev", t("ui.help.prev"), "ghost") : "")
      + (last && step.key === "tutorial" && startTutorial ? btn("tutorial", t("ui.help.tutorialGo"), "primary") + btn("done", t("ui.help.done"), "ghost") : btn(last ? "done" : "next", t(last ? "ui.help.done" : "ui.help.next"), "primary"));
    buttons.querySelectorAll("[data-t]").forEach((b) => b.onclick = () => {
      const a = b.dataset.t;
      if (a === "next") go(i + 1);
      else if (a === "prev") go(i - 1);
      else if (a === "tutorial") { audio.ui("start"); end(false); startTutorial(); }
      else end();
    });
    place();
  };
  /** 把圈圈與說明泡泡放到目標旁邊（泡泡優先放下面，放不下改上面，再不行放旁邊）。 */
  const place = () => {
    const n = targetOf(steps[i]);
    if (!n) { spot.style.opacity = "0"; return; }
    const r = n.getBoundingClientRect(), pad = 6, vw = innerWidth, vh = innerHeight;
    Object.assign(spot.style, { opacity: "1", left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight, gap = 14;
    let x = r.left + r.width / 2 - bw / 2, y = r.bottom + pad + gap;
    if (y + bh > vh - 8) y = r.top - pad - gap - bh; // 下面放不下 → 上面
    if (y < 8) { y = Math.min(vh - bh - 8, Math.max(8, r.top + r.height / 2 - bh / 2)); x = r.right + pad + gap + bw < vw ? r.right + pad + gap : r.left - pad - gap - bw; } // 上下都放不下 → 旁邊
    Object.assign(bubble.style, { left: `${Math.max(8, Math.min(vw - bw - 8, x))}px`, top: `${Math.max(8, y)}px` });
  };
  const loop = () => { if (!alive) return; place(); raf = requestAnimationFrame(loop); };
  const onKey = (ev) => {
    if (ev.code === "Escape") end();
    else if (ev.code === "ArrowRight" || ev.code === "Enter") go(i + 1);
    else if (ev.code === "ArrowLeft") go(i - 1);
    else return;
    ev.stopPropagation(); ev.preventDefault();
  };
  window.addEventListener("keydown", onKey, true);
  host.querySelector(".tour-block").onclick = () => go(i + 1); // 點旁邊的暗處＝下一步
  paint();
  loop();
  return host;
}
