// 個人檔案（標題畫面的「個人檔案」按鈕；使用者 2026-12-05）：玩家檔案（localStorage，src/ui/star_board.js loadProfile）裡已經記下的數字——
//   總覽（開局次數、勝場、擊殺、累計金幣與夢塵…）、最常玩的角色（大張角色形象圖）、每位角色的局數與熟練度、最近 20 局。
//   角色形象圖在 assets/img/heroes/<角色>.jpg（原圖 1024×1536 PNG 壓成 600×900 JPEG）；沒有圖的角色用遊戲裡的像素人形。
//   數字只讀、不改玩家檔案；紀錄由結算畫面寫入（src/run/mastery.js recordResult）、開局次數由 src/ui/feature_lock.js 記。
// 呼叫者：src/ui/ui.js（profile 畫面）、src/main.js（actions.toProfile）。

import { t } from "../content/locale.js";
import { paintHeroById } from "../render/sprites/hero_styled.js";
import { requiredMasteryPoints } from "../run/mastery.js";
import { loadProfile } from "./star_board.js";
import { el, esc, fmt } from "./dom.js";

/** 有新形象圖的角色 → 圖檔（相對網站根目錄）。 */
const PORTRAITS = new Set(["verdedge", "rimeforge", "cinderloom", "flinttrail", "leafstitch", "emberanvil", "mosswhisper", "rivetshade"]);
export const heroPortrait = (heroId) => { const k = heroId?.replace(/^hero\./, ""); return PORTRAITS.has(k) ? `assets/img/heroes/${k}.jpg` : null; };

/** 玩家檔案 → 畫面要的數字（純函式，測試用）。heroDefs：要列出的角色（順序照這裡）。 */
export function profileSummary(profile, heroDefs) {
  const hs = profile?.heroes ?? {};
  const rows = heroDefs.map((def) => {
    const s = hs[def.id] ?? null;
    const m = s?.mastery ?? { level: 0, current: 0, total: 0 };
    return { def, runs: s?.runs ?? 0, wins: s?.wins ?? 0, kills: s?.kills ?? 0, bestLevel: s?.bestLevel ?? 0, bestZone: s?.bestZone ?? 0, limbo: s?.limboDepth ?? 0, mastery: m, need: requiredMasteryPoints(m.level) };
  });
  const sum = (k) => Object.values(hs).reduce((a, s) => a + (s?.[k] ?? 0), 0);
  const max = (k) => Object.values(hs).reduce((a, s) => Math.max(a, s?.[k] ?? 0), 0);
  const runs = sum("runs"), wins = sum("wins");
  const played = rows.filter((r) => r.runs > 0);
  const favorite = played.sort((a, b) => b.runs - a.runs || b.wins - a.wins || b.mastery.total - a.mastery.total)[0] ?? null;
  const history = profile?.history ?? [];
  return {
    started: Math.max(profile?.runsStarted ?? 0, runs), runs, wins, winRate: runs ? wins / runs : 0,
    kills: sum("kills"), gold: sum("gold"), dust: sum("dust"), bestLevel: max("bestLevel"), bestZone: max("bestZone"), limbo: max("limboDepth"),
    masteryLevels: Object.values(hs).reduce((a, s) => a + (s?.mastery?.level ?? 0), 0),
    recentSeconds: history.reduce((a, h) => a + (h.seconds ?? 0), 0),
    favorite, rows, history,
  };
}

const clock = (sec) => { const s = Math.max(0, Math.round(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`; };

export function profileScreen({ content, audio, actions }, state) {
  const profile = loadProfile();
  const all = content.all("hero");
  const heroes = all.filter((h) => !h.unavailable || profile.heroes?.[h.id]); // 拿不到的角色（伊芮）沒玩過就不列
  const sum = profileSummary(profile, heroes);
  state.heroId = heroes.some((h) => h.id === state.heroId) ? state.heroId : sum.favorite?.def.id ?? heroes[0]?.id;
  const sel = sum.rows.find((r) => r.def.id === state.heroId) ?? sum.rows[0];
  const isFav = sum.favorite && sel && sum.favorite.def.id === sel.def.id;

  const tile = (label, value, sub = "") => `<div class="pf-tile"><span>${esc(label)}</span><b>${esc(String(value))}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
  const art = (def, cls) => { const src = heroPortrait(def.id); return src ? `<img class="${cls}" src="${src}" alt="" draggable="false">` : `<canvas class="${cls} pixel" data-sprite="${esc(def.id)}"></canvas>`; };
  const pct = (r) => Math.max(0, Math.min(1, r.mastery.current / Math.max(1, r.need)));
  const heroName = (id) => (content.has(id) ? t(content.get(id).nameKey) : id);

  const node = el(`
    <div class="profile-screen">
      <div class="profile-inner panel">
        <div class="pf-head">
          <h2>${esc(t("ui.profile"))}</h2>
          <span class="pf-sub">${esc(sum.runs ? fmt(t("ui.profile.sub"), { n: sum.started }) : t("ui.profile.empty"))}</span>
          <button class="btn small ghost" data-a="back">${esc(t("ui.back"))}</button>
        </div>
        <div class="pf-body">
          <div class="pf-hero">
            <div class="pf-card">${sel ? art(sel.def, "pf-portrait") : ""}<div class="pf-card-glow"></div></div>
            ${sel ? `<div class="pf-caption">
              <div class="pf-tag">${esc(t(isFav ? "ui.profile.favorite" : "ui.profile.hero"))}</div>
              <div class="pf-name">${esc(t(sel.def.nameKey))}<small>${esc(t(sel.def.nameKey.replace(/\.name$/, ".title")))}</small></div>
              <div class="pf-mastery"><span>${esc(fmt(t("ui.profile.masteryLv"), { n: sel.mastery.level }))}</span><i style="--m:${pct(sel).toFixed(3)}"></i><small>${sel.mastery.current} / ${sel.need}</small></div>
              <div class="pf-line">${[
                [t("ui.profile.runs"), sel.runs], [t("ui.profile.wins"), sel.wins], [t("ui.profile.kills"), sel.kills],
                [t("ui.profile.bestLevel"), sel.bestLevel || "—"], [t("ui.profile.bestZone"), sel.bestZone || "—"], [t("ui.profile.limbo"), sel.limbo || "—"],
              ].map(([k, v]) => `<span>${esc(k)}<b>${esc(String(v))}</b></span>`).join("")}</div>
            </div>` : ""}
          </div>
          <div class="pf-main" data-keep-scroll="profile">
            <div class="pf-tiles">
              ${tile(t("ui.profile.started"), sum.started)}
              ${tile(t("ui.profile.wins"), sum.wins, sum.runs ? fmt(t("ui.profile.rate"), { p: Math.round(sum.winRate * 100) }) : "")}
              ${tile(t("ui.profile.kills"), sum.kills.toLocaleString())}
              ${tile(t("ui.profile.gold"), sum.gold.toLocaleString())}
              ${tile(t("ui.profile.dust"), sum.dust.toLocaleString())}
              ${tile(t("ui.profile.bestLevel"), sum.bestLevel || "—")}
              ${tile(t("ui.profile.bestZone"), sum.bestZone || "—")}
              ${tile(t("ui.profile.masteryTotal"), sum.masteryLevels)}
              ${tile(t("ui.profile.limbo"), sum.limbo || "—")}
              ${tile(t("ui.profile.recentTime"), sum.recentSeconds ? clock(sum.recentSeconds) : "—", sum.history.length ? fmt(t("ui.profile.recentN"), { n: sum.history.length }) : "")}
            </div>
            <h3 class="pf-h">${esc(t("ui.profile.heroes"))}</h3>
            <div class="pf-roster">
              ${sum.rows.map((r) => `<button class="pf-mate ${r.def.id === sel?.def.id ? "on" : ""} ${r.runs ? "" : "fresh"}" data-hero="${esc(r.def.id)}">
                <span class="pf-thumb">${art(r.def, "pf-face")}</span>
                <span class="pf-mate-name">${esc(t(r.def.nameKey))}${sum.favorite?.def.id === r.def.id ? `<em>${esc(t("ui.profile.favShort"))}</em>` : ""}</span>
                <span class="pf-mate-stats">${esc(fmt(t("ui.profile.mateLine"), { lv: r.mastery.level, runs: r.runs, wins: r.wins }))}</span>
                <i style="--m:${pct(r).toFixed(3)}"></i>
              </button>`).join("")}
            </div>
            <h3 class="pf-h">${esc(t("ui.profile.history"))}</h3>
            ${sum.history.length ? `<div class="pf-history">${sum.history.map((h) => `
              <div class="pf-run ${h.outcome === "victory" ? "win" : "loss"}">
                <span class="pf-run-face">${content.has(h.heroId) ? art(content.get(h.heroId), "pf-face") : ""}</span>
                <span class="pf-run-hero">${esc(heroName(h.heroId))}</span>
                <span class="pf-run-out">${esc(t(h.outcome === "victory" ? "ui.profile.victory" : "ui.profile.defeat"))}</span>
                <span>${esc(t("difficulty." + (h.difficulty ?? "normal")))}${h.limbo ? `・${esc(fmt(t("ui.profile.limboN"), { n: h.limbo }))}` : ""}</span>
                <span>${esc(fmt(t("ui.profile.zoneN"), { n: h.zone ?? 0 }))}</span>
                <span>${esc(fmt(t("ui.profile.levelN"), { n: h.level ?? 1 }))}</span>
                <span>${esc(fmt(t("ui.profile.killN"), { n: h.kills ?? 0 }))}</span>
                <span class="pf-run-time">${esc(clock(h.seconds ?? 0))}</span>
              </div>`).join("")}</div>` : `<div class="pf-none">${esc(t("ui.profile.noHistory"))}</div>`}
          </div>
        </div>
      </div>
    </div>`);
  node.querySelector('[data-a="back"]').onclick = () => { audio.ui("click"); actions.toTitle(); };
  node.querySelectorAll("[data-hero]").forEach((b) => (b.onclick = () => { if (state.heroId === b.dataset.hero) return; audio.ui("click"); state.heroId = b.dataset.hero; }));
  // 沒有形象圖的角色：畫遊戲裡的像素人形
  const pose = { facing: "down", walk: 0, moving: false, action: "idle" };
  node.querySelectorAll("canvas[data-sprite]").forEach((cv) => {
    try {
      const img = paintHeroById(content.get(cv.dataset.sprite), pose);
      const c = img?.buf.toCanvas();
      if (!c) return;
      cv.width = c.width; cv.height = c.height;
      cv.getContext("2d").drawImage(c, 0, 0);
    } catch { /* 畫不出來就留空 */ }
  });
  return node;
}
