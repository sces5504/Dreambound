// 選角畫面：角色（目前可玩女武神，其他角色顯示尚未甦醒的剪影）、
// 每個起始槽各選一個技能（規格：技能槽 1、技能槽 4、被動各從候選選一；槽 2、3 開局是空的）、難度（四種）、幻膚開關、種子。
// 「開始」：有續玩存檔時先確認會覆蓋（src/ui/confirm_dialog.js）。
// 多人的客端（state.hostLocked）：難度、幻膚、種子由房主決定 → 照房主的顯示、不能按；房主改了就呼叫 actions.settingsChanged()（src/ui/screen_lobby.js 送給大家）。
// 靈薄獄（大廳選了深度，state.limbo）：難度欄換成「靈薄獄・第 N 層」（不能選），幻膚預設跟著靈薄獄難度（開）；大廳用 node.repaintDifficulty() 重畫。
import { t } from "../content/locale.js";
import { KEY_LABELS as K } from "../input/input.js";
import { paintHeroById } from "../render/sprites/hero_styled.js";
import { HERO_LOOKS, paintHeroFigure } from "../render/sprites/heroes.js";
import { el, esc, fmt, hoverSounds } from "./dom.js";
import { iconImg, descBlock } from "./item_view.js";
import { describe } from "./describe.js";
import { loadProfile, openStarBoard, starsForRun, starsUnlocked } from "./star_board.js";
import { mirageDefaultOn } from "../sim/mirage_skin.js";
import { DIFFICULTIES } from "../run/difficulty.js";
import { confirmNewRun } from "./confirm_dialog.js";

/** 預覽按鈕的眼睛圖示（使用者 2026-12-03：「用一個眼睛符號就可以，不用寫預覽兩個字」）。 */
const EYE = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/></svg>`;
const DIFFICULTY_ORDER = ["easy", "normal", "hard", "nightmare"]; // 規格大廳難度組四種（使用者：預設全解鎖）
/** 難度說明：數值直接讀 src/run/difficulty.js（敵人生命／傷害、困難首領區域數、夢魘的護甲與治療），不會跟實際行為對不上。 */
const diffText = (d) => {
  const v = DIFFICULTIES[d], sign = (n) => (n > 0 ? `+${n}` : `${n}`.replace("-", "−"));
  return fmt(t("ui.difficulty." + d), { hp: sign(v.hp), power: sign(v.power), zones: v.hardBossZones, armor: v.bossArmor, heal: Math.round((1 - v.healRaw) * 100) });
};

export function selectScreen({ content, audio, actions }, state) {
  const heroes = content.all("hero").filter((h) => !h.unavailable); // 使用者設為拿不到的角色（src/content/unavailable.js）不能選
  const hero = content.get(heroes.some((h) => h.id === state.heroId) ? state.heroId : heroes[0].id);
  state.picks = state.picks ?? {};
  for (const slot of Object.keys(hero.slots)) state.picks[slot] = hero.slots[slot].includes(state.picks[slot]) ? state.picks[slot] : hero.slots[slot][0];
  state.difficulty = state.difficulty ?? "normal";
  const effDifficulty = () => (state.limbo ? "limbo" : state.difficulty); // 靈薄獄取代難度（src/run/limbo.js）
  // 幻膚（本作設計的整局選項）：沒手動切過就跟著難度（困難預設開；靈薄獄開＝假設，深度 4 的幻膚機率才有作用）
  const mirageOn = () => state.mirageSkin ?? mirageDefaultOn(effDifficulty());
  const p = hero.params;
  const slotLabel = { q: `${t("ui.slot")} 1・${K.q}`, r: `${t("ui.slot")} 4・${K.r}`, identity: t("ui.passive") };
  const pickers = ["q", "r", "identity"].map((slot) => `
    <div class="picker" data-slot="${slot}">
      <div class="picker-label">${esc(slotLabel[slot])}</div>
      <div class="picker-options">${hero.slots[slot].map((id) => {
        const d = content.get(id);
        const full = describe(content, d, { stats: { ...hero.params, baseMaxHp: hero.params.maxHp } });
        return `<div class="pick ${state.picks[slot] === id ? "selected" : ""}" data-id="${id}">${iconImg(d, "big")}<div class="pick-text"><b>${esc(t(d.nameKey))}</b>${descBlock(d, full)}</div><button class="btn tiny pick-preview ${state.previewing === id ? "on" : ""}" data-preview="${id}" title="${esc(t("ui.select.previewTip"))}" aria-label="${esc(t("ui.select.previewTip"))}">${EYE}</button></div>`;
      }).join("")}</div>
    </div>`).join("");
  const playable = new Set(heroes.map((h) => h.sourceRef));
  const others = Object.keys(HERO_LOOKS).filter((k) => !playable.has(k)); // 規格裡還沒做的角色
  const node = el(`
    <div class="select-screen">
      <div class="select-inner panel" data-keep-scroll="selectInner">
        <div class="hero-col">
          <div class="portrait"><canvas width="48" height="56"></canvas><div class="halo"></div></div>
          <div class="cx-preview pick-preview-box" hidden><span class="cx-preview-label"></span><button class="btn tiny pick-preview-close" title="${esc(t("ui.select.previewClose"))}">✕</button></div>
          <h2>${esc(t(hero.nameKey))}</h2>
          <div class="role">${esc(t(hero.id + ".title"))}</div>
          <div class="stats">
            <div><small>${esc(t("stat.maxHp"))}</small><b>${p.maxHp}</b></div><div><small>${esc(t("stat.attackDamage"))}</small><b>${p.attackDamage}</b></div>
            <div><small>${esc(t("stat.abilityPower"))}</small><b>${p.abilityPower}</b></div><div><small>${esc(t("stat.armor"))}</small><b>${p.armor}</b></div>
            <div><small>${esc(t("stat.moveSpeed"))}</small><b>${p.moveSpeed}</b></div><div><small>${esc(t("stat.critChance"))}</small><b>${Math.round(p.critChance * 100)}%</b></div>
          </div>
          <div class="roster">${heroes.map((h) => `<div class="hero-tile ${h.id === hero.id ? "selected" : ""}" data-hero="${h.id}" title="${esc(t(h.id + ".title"))}"><canvas width="48" height="56" data-portrait="${h.id}"></canvas><span>${esc(t(h.nameKey))}</span></div>`).join("")}${others.map((k) => `<div class="hero-tile locked" title="${esc(t("ui.locked"))}"><canvas width="32" height="40" data-look="${k}"></canvas></div>`).join("")}</div>
        </div>
        <div class="loadout-col">
          <h3>${esc(t("ui.chooseLoadout"))}</h3>
          <div class="note">${esc(t("ui.select.note"))} <span class="ctrl-hint">${esc(t("ui.select.ctrlHint"))}</span></div>
          ${pickers}
          <div class="picker">
            <div class="picker-label">${esc(t("ui.difficulty"))}${state.hostLocked ? ` <small class="host-only">${esc(t("mp.lobby.hostOnly"))}</small>` : ""}</div>
            <div class="difficulty"></div>
          </div>
          <div class="picker mirage-picker">
            <div class="picker-label">${esc(t("ui.mirage"))}</div>
            <div class="mirage-row"><button class="btn small mirage-toggle ${mirageOn() ? "selected" : ""}" data-a="mirage">${esc(t(mirageOn() ? "ui.mirage.on" : "ui.mirage.off"))}</button><small>${esc(t("ui.mirage.hint"))}</small></div>
          </div>
        </div>
        <div class="select-actions">
          <button class="btn small ghost" data-a="back">${esc(t("ui.back"))}</button>
          ${starsUnlocked(loadProfile())
            ? `<button class="btn small" data-a="stars">${esc(t("ui.stars"))}（<span class="star-count">${starsForRun(content, loadProfile(), hero.id).length}</span>）</button>`
            : `<button class="btn small locked" data-a="stars" title="${esc(t("ui.stars.locked"))}">🔒 ${esc(t("ui.stars"))}</button>`}
          <span class="seed">${esc(t("ui.seed"))} <input data-a="seed" value="${esc(state.seed)}" ${state.hostLocked ? "disabled" : ""}/></span>
          <button class="btn primary" data-a="go">${esc(t("ui.begin"))}</button>
        </div>
      </div>
    </div>`);
  const pose = { facing: "down", walk: 0, moving: false, action: "idle" };
  /** 把角色的站姿畫進頭像畫布（48×56）：左右置中、腳底貼齊下緣（新風格的圖大小不一，不能從左上角貼）。 */
  const drawPortrait = (cv, h) => {
    const fig = paintHeroById(h, pose);
    cv.getContext("2d").drawImage(fig.buf.toCanvas(), Math.round(cv.width / 2 - fig.ax), cv.height - 3 - fig.ay);
  };
  drawPortrait(node.querySelector(".portrait canvas"), hero);
  node.querySelectorAll("canvas[data-portrait]").forEach((cv) => drawPortrait(cv, content.get(cv.dataset.portrait)));
  node.querySelectorAll(".hero-tile[data-hero]").forEach((n) => n.onclick = () => {
    if (state.heroId === n.dataset.hero) return;
    audio.ui("click");
    state.heroId = n.dataset.hero;
    state.picks = {};
    actions.refreshSelect?.();
  });
  node.querySelectorAll("canvas[data-look]").forEach((cv) => {
    const fig = paintHeroFigure({ facing: "down", walk: 0, moving: false, action: "idle" }, HERO_LOOKS[cv.dataset.look]);
    cv.getContext("2d").drawImage(fig.buf.silhouette("#1a2024").toCanvas(), 0, 0);
  });
  node.querySelectorAll(".picker[data-slot]").forEach((pk) => pk.querySelectorAll(".pick").forEach((n) => n.onclick = () => {
    state.picks[pk.dataset.slot] = n.dataset.id;
    audio.ui("click");
    pk.querySelectorAll(".pick").forEach((m) => m.classList.toggle("selected", m === n));
  }));
  // 記憶預覽（使用者 2026-12-03）：按「預覽」→ 頭像的位置換成小框，英雄對著木樁反覆施放這個記憶（main.js previewSkill，跟圖鑑同一個）；再按一次或 ✕ 關掉
  const previewBox = node.querySelector(".pick-preview-box"), portraitBox = node.querySelector(".portrait");
  const showPreview = (id) => {
    state.previewing = id;
    node.querySelectorAll(".pick-preview").forEach((b) => b.classList.toggle("on", b.dataset.preview === id));
    previewBox.hidden = !id; portraitBox.hidden = !!id;
    if (!id) { actions.stopPreview?.(); return; }
    previewBox.querySelector(".cx-preview-label").textContent = `${t("ui.select.preview")}・${t(content.get(id).nameKey)}`;
    actions.previewSkill?.(id, previewBox);
  };
  node.querySelectorAll(".pick-preview").forEach((b) => b.onclick = (ev) => { ev.stopPropagation(); audio.ui("click"); showPreview(state.previewing === b.dataset.preview ? null : b.dataset.preview); });
  previewBox.querySelector(".pick-preview-close").onclick = () => { audio.ui("click"); showPreview(null); };
  if (state.previewing && Object.values(hero.slots).some((l) => l.includes(state.previewing))) queueMicrotask(() => showPreview(state.previewing)); // 大廳重畫：接著播（等節點放進畫面）
  else if (state.previewing) { state.previewing = null; actions.stopPreview?.(); } // 換了角色：上一位的預覽停掉（沒在播就不動，不會關掉既視感視窗的預覽）
  const diffBox = node.querySelector(".difficulty");
  const paintDifficulty = () => {
    if (state.limbo) { // 靈薄獄：取代難度選擇（規格 UI_Lobby_DifficultyGroup.OnLimboGame：只剩 diffLimbo 一個）
      diffBox.innerHTML = `<div class="btn small diff limbo selected">${esc(fmt(t("limbo.badge"), { n: state.limbo }))}<small>${esc(t("limbo.difficultyReplaced"))}・${esc(diffText("limbo"))}</small></div>`;
      return;
    }
    diffBox.innerHTML = DIFFICULTY_ORDER.map((d) => `<button class="btn small diff ${state.difficulty === d ? "selected" : ""}" data-d="${d}">${esc(t("difficulty." + d))}<small>${esc(diffText(d))}</small></button>`).join("");
    diffBox.querySelectorAll(".diff").forEach((b) => {
      b.disabled = !!state.hostLocked && state.difficulty !== b.dataset.d; // 客端：只留房主選的那一個亮著
      b.onclick = () => {
        if (state.hostLocked) return;
        state.difficulty = b.dataset.d;
        audio.ui("click");
        diffBox.querySelectorAll(".diff").forEach((m) => m.classList.toggle("selected", m === b));
        paintMirage();
        actions.settingsChanged?.();
      };
    });
  };
  const mirageBtn = node.querySelector('[data-a="mirage"]');
  const paintMirage = () => { mirageBtn.classList.toggle("selected", mirageOn()); mirageBtn.textContent = t(mirageOn() ? "ui.mirage.on" : "ui.mirage.off"); };
  mirageBtn.disabled = !!state.hostLocked;
  mirageBtn.onclick = () => { audio.ui("click"); state.mirageSkin = !mirageOn(); paintMirage(); actions.settingsChanged?.(); };
  const readSeed = () => { const text = node.querySelector('[data-a="seed"]').value.trim(); return /^\d+$/.test(text) ? Number(text) : text || 1; };
  node.querySelector('[data-a="seed"]').onchange = () => { state.seed = readSeed(); actions.settingsChanged?.(); };
  paintDifficulty();
  node.repaintDifficulty = () => { paintDifficulty(); paintMirage(); }; // 大廳切換靈薄獄時呼叫
  node.querySelector('[data-a="stars"]').onclick = () => {
    const profile = loadProfile();
    if (!starsUnlocked(profile)) { // 第一次玩：開過一局才開放（按下去短暫顯示原因；src/ui/feature_lock.js）
      audio.ui("deny");
      const btn = node.querySelector('[data-a="stars"]');
      btn.textContent = t("ui.stars.locked");
      clearTimeout(btn.lockTimer);
      btn.lockTimer = setTimeout(() => { btn.textContent = `🔒 ${t("ui.stars")}`; }, 1800);
      return;
    }
    audio.ui("open");
    openStarBoard({ content, audio, heroId: hero.id, equipped: Object.values(state.picks) }, profile, () => { node.querySelector(".star-count").textContent = starsForRun(content, loadProfile(), hero.id).length; });
  };
  node.querySelector('[data-a="back"]').onclick = () => { audio.ui("click"); actions.toTitle(); };
  node.querySelector('[data-a="go"]').onclick = () => {
    audio.ui("start");
    const seed = readSeed();
    // 有續玩存檔時先確認（規格：失去舊進度 Yes／Cancel，預設 Cancel；src/ui/confirm_dialog.js）
    confirmNewRun(actions, () => actions.newRun({ seed, heroId: hero.id, picks: { ...state.picks }, difficulty: state.difficulty, mirageSkin: mirageOn(), stars: starsForRun(content, loadProfile(), hero.id) }));
  };
  hoverSounds(node, audio);
  return node;
}
