// 選角畫面：角色（目前可玩青鋒，其他角色顯示尚未甦醒的剪影）、
// 每個起始槽各選一個技能（規格：技能槽 1、技能槽 4、被動各從候選選一；槽 2、3 開局是空的）、難度、幻膚開關、種子。
import { t } from "../content/locale.js";
import { KEY_LABELS as K } from "../input/input.js";
import { paintHero } from "../render/sprites/characters.js";
import { HERO_LOOKS, paintHeroFigure } from "../render/sprites/heroes.js";
import { el, esc, hoverSounds } from "./dom.js";
import { iconImg } from "./item_view.js";
import { describe } from "./describe.js";
import { loadProfile, openStarBoard, starsForRun } from "./star_board.js";
import { mirageDefaultOn } from "../sim/mirage_skin.js";

const DIFFICULTIES = ["easy", "normal", "hard"];

export function selectScreen({ content, audio, actions }, state) {
  const heroes = content.all("hero");
  const hero = content.get(state.heroId ?? heroes[0].id);
  state.picks = state.picks ?? {};
  for (const slot of Object.keys(hero.slots)) state.picks[slot] = hero.slots[slot].includes(state.picks[slot]) ? state.picks[slot] : hero.slots[slot][0];
  state.difficulty = state.difficulty ?? "normal";
  // 幻膚（本作設計的整局選項）：沒手動切過就跟著難度（困難預設開）
  const mirageOn = () => state.mirageSkin ?? mirageDefaultOn(state.difficulty);
  const p = hero.params;
  const slotLabel = { q: `${t("ui.slot")} 1・${K.q}`, r: `${t("ui.slot")} 4・${K.r}`, identity: t("ui.passive") };
  const pickers = ["q", "r", "identity"].map((slot) => `
    <div class="picker" data-slot="${slot}">
      <div class="picker-label">${esc(slotLabel[slot])}</div>
      <div class="picker-options">${hero.slots[slot].map((id) => {
        const d = content.get(id);
        return `<div class="pick ${state.picks[slot] === id ? "selected" : ""}" data-id="${id}">${iconImg(d, "big")}<div><b>${esc(t(d.nameKey))}</b><small>${describe(content, d, { stats: { ...hero.params, baseMaxHp: hero.params.maxHp } })}</small></div></div>`;
      }).join("")}</div>
    </div>`).join("");
  const playable = new Set(heroes.map((h) => h.sourceRef));
  const others = Object.keys(HERO_LOOKS).filter((k) => !playable.has(k)); // 規格裡還沒做的角色
  const node = el(`
    <div class="select-screen">
      <div class="select-inner panel">
        <div class="hero-col">
          <div class="portrait"><canvas width="32" height="40"></canvas><div class="halo"></div></div>
          <h2>${esc(t(hero.nameKey))}</h2>
          <div class="role">${esc(t(hero.id + ".title"))}</div>
          <div class="stats">
            <div><small>${esc(t("stat.maxHp"))}</small><b>${p.maxHp}</b></div><div><small>${esc(t("stat.attackDamage"))}</small><b>${p.attackDamage}</b></div>
            <div><small>${esc(t("stat.abilityPower"))}</small><b>${p.abilityPower}</b></div><div><small>${esc(t("stat.armor"))}</small><b>${p.armor}</b></div>
            <div><small>${esc(t("stat.moveSpeed"))}</small><b>${p.moveSpeed}</b></div><div><small>${esc(t("stat.critChance"))}</small><b>${Math.round(p.critChance * 100)}%</b></div>
          </div>
          <div class="roster">${heroes.map((h) => `<div class="hero-tile ${h.id === hero.id ? "selected" : ""}" data-hero="${h.id}" title="${esc(t(h.id + ".title"))}"><canvas width="32" height="40" data-portrait="${h.id}"></canvas><span>${esc(t(h.nameKey))}</span></div>`).join("")}${others.map((k) => `<div class="hero-tile locked" title="${esc(t("ui.locked"))}"><canvas width="32" height="40" data-look="${k}"></canvas></div>`).join("")}</div>
        </div>
        <div class="loadout-col">
          <h3>${esc(t("ui.chooseLoadout"))}</h3>
          <div class="note">${esc(t("ui.select.note"))}</div>
          ${pickers}
          <div class="picker">
            <div class="picker-label">${esc(t("ui.difficulty"))}</div>
            <div class="difficulty">${DIFFICULTIES.map((d) => `<button class="btn small diff ${state.difficulty === d ? "selected" : ""}" data-d="${d}">${esc(t("difficulty." + d))}<small>${esc(t("ui.difficulty." + d))}</small></button>`).join("")}</div>
          </div>
          <div class="picker mirage-picker">
            <div class="picker-label">${esc(t("ui.mirage"))}</div>
            <div class="mirage-row"><button class="btn small mirage-toggle ${mirageOn() ? "selected" : ""}" data-a="mirage">${esc(t(mirageOn() ? "ui.mirage.on" : "ui.mirage.off"))}</button><small>${esc(t("ui.mirage.hint"))}</small></div>
          </div>
        </div>
        <div class="select-actions">
          <button class="btn small ghost" data-a="back">${esc(t("ui.back"))}</button>
          <button class="btn small" data-a="stars">${esc(t("ui.stars"))}（<span class="star-count">${starsForRun(content, loadProfile(), hero.id).length}</span>）</button>
          <span class="seed">${esc(t("ui.seed"))} <input data-a="seed" value="${esc(state.seed)}"/></span>
          <button class="btn primary" data-a="go">${esc(t("ui.begin"))}</button>
        </div>
      </div>
    </div>`);
  const pose = { facing: "down", walk: 0, moving: false, action: "idle" };
  const paintOf = (h) => (h.sourceRef === "hero.0006" ? paintHero(pose) : paintHeroFigure(pose, HERO_LOOKS[h.sourceRef] ?? HERO_LOOKS["hero.0006"]));
  node.querySelector(".portrait canvas").getContext("2d").drawImage(paintOf(hero).buf.toCanvas(), 0, 0);
  node.querySelectorAll("canvas[data-portrait]").forEach((cv) => cv.getContext("2d").drawImage(paintOf(content.get(cv.dataset.portrait)).buf.toCanvas(), 0, 0));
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
  node.querySelectorAll(".diff").forEach((b) => b.onclick = () => {
    state.difficulty = b.dataset.d;
    audio.ui("click");
    node.querySelectorAll(".diff").forEach((m) => m.classList.toggle("selected", m === b));
    paintMirage();
  });
  const mirageBtn = node.querySelector('[data-a="mirage"]');
  const paintMirage = () => { mirageBtn.classList.toggle("selected", mirageOn()); mirageBtn.textContent = t(mirageOn() ? "ui.mirage.on" : "ui.mirage.off"); };
  mirageBtn.onclick = () => { audio.ui("click"); state.mirageSkin = !mirageOn(); paintMirage(); };
  node.querySelector('[data-a="stars"]').onclick = () => {
    audio.ui("open");
    const profile = loadProfile();
    openStarBoard({ content, audio, heroId: hero.id }, profile, () => { node.querySelector(".star-count").textContent = starsForRun(content, loadProfile(), hero.id).length; });
  };
  node.querySelector('[data-a="back"]').onclick = () => { audio.ui("click"); actions.toTitle(); };
  node.querySelector('[data-a="go"]').onclick = () => {
    audio.ui("start");
    const seedText = node.querySelector('[data-a="seed"]').value.trim();
    const seed = /^\d+$/.test(seedText) ? Number(seedText) : seedText || 1;
    actions.newRun({ seed, heroId: hero.id, picks: { ...state.picks }, difficulty: state.difficulty, mirageSkin: mirageOn(), stars: starsForRun(content, loadProfile(), hero.id) });
  };
  hoverSounds(node, audio);
  return node;
}
